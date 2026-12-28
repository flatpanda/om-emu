// The frames of a mechanical sequential and of an AE bracket after the first, on TAKE_MAIN's still states (src/lab/take.mjs
// S-THRFRAME, STILL.capture's order, CONT_END; src/lab/camapp.mjs takepic_still_reply; docs/hle-gaps/4.6.md 4.6.29)
//   CASES, one session each, --case NAME:
//     sequential   drive 11 (group 3265), S2 held: a file a frame with consecutive numbers and the same exposure, the
//                  commands 12 the application asked ahead and TAKE_MAIN did not take answered with no picture,
//                  TAKE_MAIN through ContEnd back to Idle; then PLAY opens on the last picture, and the single drive
//                  takes one more
//     bracket      MODE_BRACKET_AE 4 (3 frames): S2 held past them: three files whose Exif exposures differ, Idle, then
//                  PLAY and a single picture as above
//     short        drive 11, S2 up at once: one file, and Idle again
//     first, third  drive 11, S2 up while TAKE_MAIN is in StlTake for that frame: its last reply and the take-complete event
//                  leave in one run, the event behind the reply (take.mjs post_behind)
//     single       (control) the single drive, S2 held: one file, no state between two pictures, S-THRFRAME not in use
//     thrsrc       sequential with the through image's own frames (the Player's through_frames, take.mjs S-THRSRC, 4.2.18):
//                  they answer shown and idle, S-THRFRAME seen alone; the two states may pass inside one step then
//     no-shown, no-seen, no-idle  (controls, E143) one of S-THRFRAME's three answers left out: the wait it is for keeps
//                  the series at its first or second picture, with no stop: TAKE_MAIN in that wait's state as S2 goes up,
//                  the other answers as far as they come
//     next-late    (control, E143) the capture's event 0x100 bit 0x10000 after its event 0xb00, the lab's order until
//                  4.6.29: TAKE_MAIN ends the first frame as a single's and waits in state 22 before the third
//     overtake     (control, E143) third with the event ahead of the reply that waits for the picture: the application
//                  asks for no file of the last frame
//   Of each but the controls: one record request of the application's (REC_EXEC_MAIN 16) a file, and every shot freed
//   node emu/test/test_seqframes.mjs [--case NAME]      (OM_EMU_MODEL=E146 or E147: all but the controls of E143)
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
const MAIN_STATE = A(0x62A3F018);
const EXPOSURE_TIME = 0x829A, F_NUMBER = 0x829D;
export const DRIVE = 3265, AEBKT = 475;
const IDLE = 0, STL_TAKE = 14, CONT_WAIT = 23, CONT_END = 24;
export const PLAY_SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', VIEW = [900, 600];           // playback's one picture on the TFT
const TFT = 2, VIEW_IMG = 1, VIEW_ALL = 0x3f, PICTURE = [1620, 1080], BLOCK = 8;

export const CASES = {
  sequential: { set: [DRIVE, 11], hold: 600 }, bracket: { set: [AEBKT, 4], hold: 1500, frames: 3 }, short: { set: [DRIVE, 11], hold: 20, frames: 1 },
  first: { set: [DRIVE, 11], taking: 1, frames: 1 }, third: { set: [DRIVE, 11], taking: 3, frames: 3 },
  single: { set: [DRIVE, 0], hold: 600, frames: 1 }, thrsrc: { set: [DRIVE, 11], hold: 600, through: true },
  'no-shown': { set: [DRIVE, 11], hold: 600, mutant: 'no-thrframe-shown' }, 'no-seen': { set: [DRIVE, 11], hold: 600, mutant: 'no-thrframe-seen' },
  'no-idle': { set: [DRIVE, 11], hold: 600, mutant: 'no-thrframe-idle' }, 'next-late': { set: [DRIVE, 11], hold: 600, mutant: 'seqnext-late', quick: true },
  overtake: { set: [DRIVE, 11], taking: 3, frames: 3, mutant: 'posts-overtake', quick: true },
};
export const casesOf = (model) => Object.keys(CASES).filter((c) => model === 'E143' || !CASES[c].mutant);

// a setting group (a drive, a bracket) set to one of its values, the record by the value read from the body's descriptor
export function setGroup(s, g, v) {
  const sim = s.lab.sim, d = s.lab.descriptor(g).address, u32 = (a) => sim.u32(a) >>> 0, size = sim.read(d + 12, 4), row = size[2] | size[3] << 8, n = (size[0] | size[1] << 8) / row;
  const k = Array.from({ length: n }, (_, j) => u32(u32(d + 8) + 4 * j)).indexOf(v);
  if (k < 0) throw new Error(`the setting ${g} has no value ${v}`);
  const S = s.constructor, budget = S.SET_HOOKS;                                   // (the application redraws the panel for it)
  S.SET_HOOKS = 1e6;
  try { s.set_group(g, Array.from({ length: row / 4 }, (_, j) => u32(u32(d + 4) + row * k + 4 * j))); } finally { S.SET_HOOKS = budget; }
}
// a session of its own with an empty card in memory, the group set to value; group(id, value) sets another; slice: the
// lab time of an idle turn, ms (the Player's own is 50)
export async function open([id, value], mutant = null, slice = 10, through = false) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.through_frames = through;
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take, sim = lab.sim, seen = [];
  const state = () => { const b = sim.read(MAIN_STATE, 2); return b[0] | b[1] << 8; };
  // the application's still record requests (REC_EXEC_MAIN 16), the shot each names at +8
  const asked = [], take_free = ca.take_free.bind(ca);
  ca.take_free = (q, w, ...rest) => { if (/^REC_EXEC_MAIN/.test(ca.queue_name(q)) && w[2] === 16) asked.push(sim.u32((w[3] >>> 0) + 8) >>> 0); return take_free(q, w, ...rest); };
  // (a slice at a time, the states passed through noted)
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + slice * 1e6)); if (seen.at(-1) !== state()) seen.push(state()); } };
  const key = (k, d) => { s.key(k, d); ca.pump(); };
  const group = (g, v) => {
    setGroup(s, g, v);
    ca.pump(); idle(500);
    if (lab.get(g) !== v) throw new Error(`the setting ${g} reads ${lab.get(g)}, not ${v}`);
  };
  // (taking: S2 up while TAKE_MAIN is in StlTake for that frame, in place of a hold in ms)
  const taking = (frame) => {
    const entries = () => seen.filter((v) => v === STL_TAKE).length;
    if (seen.at(-1) !== state()) seen.push(state());
    for (let k = 0; k < 200 && entries() < frame; k++) idle(5);
    if (state() !== STL_TAKE || entries() !== frame) throw new Error(`TAKE_MAIN in ${state()} (${seen.join(' ')}), not in StlTake for the frame ${frame}`);
  };
  const shoot = (hold, after = 2500, s1 = 600) => { key('s1', 'down'); idle(s1); key('s2', 'down'); if (hold.taking) taking(hold.taking); else idle(hold); x.at_s2_up = state(); key('s2', 'up'); idle(50); key('s1', 'up'); idle(after); };
  const gui = () => { pl.publish_status(); return pl.status_doc.gui_name; };
  // the card's pictures through refs/'s reader: the name's number and the Exif exposure
  const files = () => {
    const v = openVolume((lba, n) => card.read(lba, n));
    let dir = null;
    try { dir = v.find('DCIM/100OMSYS'); } catch { return []; }
    return v.list(dir).filter((e) => /\.JPG$/.test(e.name)).map((e) => {
      const exif = readExif(v.data(v.find(`DCIM/100OMSYS/${e.name}`)))?.exif, [t, N] = [EXPOSURE_TIME, F_NUMBER].map((k) => { const q = exif?.get(k); return q ? q[0] / q[1] : null; });
      return { number: Number(/(\d{4})\.JPG$/.exec(e.name)[1]), t, N };
    });
  };
  idle(1500);
  group(id, value);
  // (at_s2_up: TAKE_MAIN's state as the last shoot let S2 go)
  const x = { pl, s, lab, ca, take, sim, idle, key, group, shoot, gui, files, state, seen, asked, at_s2_up: null };
  return x;
}
// H-TESTFRAME: frame k, each 8 x 8 block's Y, Cb and Cr from its place and k (the lab's stream keeps block means)
function testFrame(k) {
  const [w, h] = PICTURE;
  return [w, h, Array.from({ length: h }, (_, y) => {
    const r = new Uint8Array(2 * w), v = Math.floor(y / BLOCK);
    for (let x = 0; x < w; x++) {
      const u = Math.floor(x / BLOCK), c = u >> 1;
      r[2 * x] = 30 + ((u * (37 + 6 * k) + v * 59) % 190); r[2 * x + 1] = x & 1 ? 70 + ((c * 13 + v * (29 + 4 * k)) % 110) : 70 + ((c * (31 + 2 * k) + v * 17) % 110);
    }
    return r;
  })];
}
// each picture a frame of its own, by which playback's view tells the files apart: a still scene's are the same picture
export function ownFrames(x) { let shots = 0; x.s.picture_frame = () => testFrame(shots++); }
// what the display shows in playback, against the card's files: read(address, pitch, w, h) and differ(a, b) of 16-bit
// pixels, picture(n) the file n decoded by refs/'s decoder, compose() IMG1's plane alone, views(n).ok: it is the file n
export async function viewer({ s, lab, sim }) {
  const { decodeJpeg } = await import('../refs/jpeg.mjs'), { expectedView } = await import('./test_imgpipe.mjs');
  const { imgpipe, bus } = sim.m.devices;
  const read = (at, pitch, w, h) => { const o = new Uint8Array(2 * w * h); for (let y = 0; y < h; y++) bus.read(at + y * pitch, o, 2 * w * y, 2 * w); return o; };
  const differ = (a, b) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0);
  // the card's pictures, each decoded by the independent decoder
  const picture = (n) => {
    const card = s.storage.card, vol = openVolume((lba, k) => card.read(lba, k)), dir = vol.find('DCIM/100OMSYS');
    const e = vol.list(dir).find((f) => new RegExp(`${String(n).padStart(4, '0')}\\.JPG$`).test(f.name));
    return decodeJpeg(vol.data(vol.find(`DCIM/100OMSYS/${e.name}`)));
  };
  // the picture IMG1 shows: the decode into its bank, over the whole view or with a bar at each side (a 4:3 file, 800 x
  // 600 from column 50, X), against the test's scale of the file n, and the composite's rows (the plane alone, the lab's
  // view mask) against that bank
  const compose = () => {
    lab.vsc.set_view(TFT, VIEW_IMG);
    const e = lab.compose('tft', false, false);
    lab.vsc.set_view(TFT, VIEW_ALL);
    return e;
  };
  const views = (n) => {
    const e = compose(), img1 = e.planes?.IMG1 ?? {}, run = imgpipe.log.findLast((r) => r.dst >= img1.base && r.dst + 2 * r.dst_width <= img1.base + 2 * VIEW[0]);
    if (!run) return { ok: false, status: e.status, errors: e.errors, img1 };
    const w = run.dst_width, h = run.dst_height, left = (run.dst - img1.base) / 2, whole = h === VIEW[1] && 2 * left + w === VIEW[0];
    const bank = read(run.dst, run.pitch, w, h), want = expectedView(picture(n), w, h, run.taps[0], run.reduction ?? null).out, top = img1.y0 ?? 0;
    let off = 0;
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) if ((e.words[(y + top) * e.header.width + left + q] & 0xff) !== bank[2 * (y * w + q)]) off++;
    const wrong = differ(bank, want);
    return { ok: e.status === 'NONE' && whole && wrong === 0 && off === 0, status: e.status, size: [w, h], left, wrong, off, work: run.work };
  };
  return { read, differ, picture, compose, views };
}
// S-SHUTTERSND fitted to the session as a host that plays sound has it: its counts (open and close clicks, silent, unread)
export async function shutterSound({ lab, s, ca, sim }) {
  const { ShutterSound, shutterModeSite } = await import('../src/lab/shuttersnd.mjs');
  const snd = ca.shutter_sound = new ShutterSound({ emit() {} }, null, { site: shutterModeSite(s.tables.v), read: (w) => sim.read(w, 1)[0] });
  snd.attach(lab);
  return () => [snd.opened, snd.closed, snd.silent, snd.unread];
}
// a record request a file, and no shot left with the application (S-TAKEFREE)
export function allTaken(x, ok, tag, n) {
  ok(x.asked.length === n && x.ca.takepic_shots.size === 0, `${tag}: a record request a file, every shot freed: ${n} files, requests for ${x.asked.join(' ')}, not freed ${[...x.ca.takepic_shots].join(' ') || 'none'}`);
}
export const consecutive = (files) => files.every((f, k) => f.number === files[0].number + k);
// after a series (of ownFrames): PLAY opens on its last picture and leaves, and a single picture is taken
export async function afterwards(x, ok, tag, id) {
  const files = x.files(), n = files.length, last = files.at(-1).number, { views } = await viewer(x);
  for (const d of ['down', 'up']) { x.key('play', d); x.idle(d === 'down' ? 150 : 1500); }
  const v = views(last);
  ok(x.gui() === PLAY_SINGLE && v.ok, `${tag}: PLAY opens on the last picture, ${last}: ${x.gui()}, ${JSON.stringify(v)}`);
  if (n > 1) ok(!views(files[0].number).ok, `${tag} (control): the view is not the first picture's, ${files[0].number}`);
  for (const d of ['down', 'up']) { x.key('play', d); x.idle(d === 'down' ? 150 : 1500); }
  x.group(id, 0);
  x.shoot(60);
  ok(x.files().length === n + 1 && x.state() === IDLE, `${tag}: a single picture after it: ${n} files, then ${x.files().length}, TAKE_MAIN in ${x.state()}`);
}

export async function seqSession(name) {
  const bad = [], c = CASES[name], tag = `${MODEL} ${name}`;
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    x = await open(c.set, c.mutant ?? null, 10, !!c.through);
    // (the two controls of an order need TAKE_MAIN at its queue in time: not in the AF maker-note fill, whose copy takes
    // 1 ms, A-IMGPRO-1; docs/hle-gaps/4.3.md 4.3.94)
    if (c.quick) x.lab.hook(A(0x509B08F0), (h, r) => h.finish(r, {}), 'test: the AF maker-note fill at once', true);
    const { take, ca, seen } = x, sets = () => ['shown', 'seen', 'idle'].map((k) => take.thr_frame_sets.filter((q) => q.k === k).length);
    const sound = name === 'sequential' ? await shutterSound(x) : null;
    if (!c.mutant) ownFrames(x);
    seen.length = 0;
    x.shoot(c.taking ? { taking: c.taking } : c.hold);
    const shots = x.files(), [shown, begun, idles] = sets(), e = shots.map((f) => `${f.number}: ${f.t?.toPrecision(3)} s F${f.N}`).join(', ');
    if (name === 'overtake') { ok(shots.length === 3 && x.asked.length === 2 && ca.takepic_shots.size === 1, `${tag} (control): a request too few: ${shots.length} files, ${x.asked.length} requests, not freed ${[...ca.takepic_shots].join(' ')}`); return { checks, bad }; }
    if (c.mutant) {
      const [n, at] = { 'no-shown': [1, CONT_WAIT], 'no-seen': [1, 22], 'no-idle': [1, 14], 'next-late': [2, 22] }[name];
      const want = { 'no-shown': '0,1,0', 'no-seen': '0,0,0', 'no-idle': '1,1,0' }[name] ?? String(sets());
      ok(shots.length === n && x.at_s2_up === at && String(sets()) === want, `${tag} (control): ${n} files with S2 held for more, TAKE_MAIN waiting in state ${at} as it goes up: ${shots.length}, state ${x.at_s2_up}, then ${x.state()} (${seen.join(' ')}), answers ${sets()}, want ${want}`);
      return { checks, bad };
    }
    ok(c.frames ? shots.length === c.frames : shots.length > 2, `${tag}: ${c.frames ?? 'more than two'} files: ${e}`);
    if (sound) ok(String(sound()) === `${shots.length},${shots.length},0,0`, `${tag}: the mechanical shutter's clicks at each frame, its mode read: ${sound()} (open, close, silent, unread), ${shots.length} files`);
    ok(consecutive(shots) && shots.length === ca.images.length, `${tag}: numbered one after the other, a picture a file: ${e}; ${ca.images.length}`);
    ok(x.state() === IDLE && seen.at(-1) === IDLE && ca.takepic_held === null && ca.takepic_series.length === 0, `${tag}: TAKE_MAIN back in Idle, no request left open: ${seen.join(' ')}; ${ca.takepic_series.length}`);
    allTaken(x, ok, tag, shots.length);
    if (name === 'single') ok(!seen.includes(CONT_WAIT) && !seen.includes(CONT_END) && take.thr_frame_sets.length === 0 && !x.pl.stand_ins_in_use().includes('S-THRFRAME'), `${tag} (control): no state between two pictures and no answer for one: ${seen.join(' ')}; ${sets()}`);
    if (shots.length > 1 && !c.taking) {
      ok((c.through || seen.filter((v) => v === CONT_WAIT).length >= shots.length - 1) && (c.through || seen.includes(CONT_END)), `${tag}: through ContWait before each further frame, and ContEnd at the end: ${seen.join(' ')}`);
      ok(begun >= shots.length - 1 && (c.through ? shown === 0 && idles === 0 && take.thr_run.frames > 100 : shown >= shots.length - 1 && idles === 1), `${tag}: S-THRFRAME's answers: shown ${shown}, seen ${begun}, idle ${idles}${c.through ? `; ${take.thr_run.frames} frames of the through image` : ''}`);
      ok(x.pl.stand_ins_in_use().includes('S-THRFRAME'), `${tag}: S-THRFRAME listed`);
      const of = (f) => f.t / (f.N * f.N), all = new Set(shots.map((f) => of(f).toPrecision(3)));
      ok(shots.every((f) => f.t > 0 && f.N > 0) && all.size === (name === 'bracket' ? shots.length : 1), `${tag}: ${name === 'bracket' ? 'each frame its own exposure' : 'one exposure for all'}: ${e}`);
    }
    if (name !== 'single') await afterwards(x, ok, tag, c.set[0]);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null;
  if (only && !CASES[only]) { console.error(`test_seqframes.mjs: no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  let failed = 0;
  for (const name of only ? [only] : casesOf(MODEL)) {
    const r = await seqSession(name);
    console.log(`the sequential's frames, ${MODEL} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
