// S-RELSEQ's LIVE TIME and LIVE COMP on the bodies before the OM-1 (src/lab/liveshot.mjs, src/fw/facts-live.mjs,
// src/lab/drive.mjs openExposure; docs/model-survey.md findings 208 and 217), under control camapp 1:
//   liveshotUnits  (firmware-free) which settings make an exposure one that the keys end; the frame time; the presses,
//                  the updates and the limit of an open one; the prepared state given up, its shutter's close; the
//                  shutter keys a release does not take, which S-SCENE does not take either
//   timeSession    (firmware) M or B at MODE_SHUTTER 32767: S2 going up ends nothing, the GUI draws a new running time
//                  each half second, a half press counts a readout, PLAY and the dial change nothing, the second press
//                  ends it: one file whose ExposureTime is the time it was open; the bulb limit ends one too. Each
//                  half press shows a brighter picture on the live view, and the file has the light of all the readouts.
//                  Through the player, the scene on: one capture for the picture, the focus kept at the half press, and
//                  none for an S2 in playback. Controls: the mutants no-livetime (the stop by name before this) and
//                  no-liveupdate (no time on the screen); without any one readout it is not the file's light
//   compSession    (firmware) -32767, or the scene mode on the bodies without M: the first press gives no file and the
//                  screen "Ready for composite shooting" (E145's scene mode has no text there, X); PLAY and MENU give the
//                  preparation up, INFO does not; the next press starts the series: a lit window that moves over a dark
//                  scene leaves its trail in the picture on the screen, whose count goes on with it, and in the one file,
//                  whose ExposureTime is one frame's; one stopped before its second frame gives none. With MODE_NR off
//                  the first press starts it, with nothing prepared and no dark frame. PLAY in the series or its dark
//                  frame changes nothing. Controls: the mutants livecomp-last (the new frame alone: no trail), comp-menu,
//                  comp-prepare, live-phase (PLAY opens the playback at the series' end), and in the scene mode
//                  comp-setting (the frame time of the setting)
//   liveRule       (firmware) the rule's places on the body, and that a changed byte in each form refuses it
//   heldSession    (firmware; E143, E146 and E147 under --camapp 1, whose EXIF set the lab runs) the ExposureTime of LIVE
//                  COMP, LIVE TIME and BULB. Control: the mutant no-heldtime (0/0 or 0/100)
//   node emu/test/test_liveshot.mjs [--units] [--time] [--comp] [--rule] [--held]   (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
import { FRAME_MS, checker, openRelease as openPlain } from './test_relseq.mjs';

// one body of each GUI, and E145 (TG-7), which has LIVE COMP alone, as a scene mode
export const LIVE_BODIES = ['E144', 'E130', 'E118', 'E145'];
const J = JSON.stringify, MODE_SHUTTER = 4, MODE_EXPOSE = 24, MODE_NR = 35, MODE_RECVIEW = 19, TIME = 32767, COMP = -32767, BULB = -32768, READY = 'Ready for composite shooting';
// the dial's B on E134, E137 and E142, whose string tables do not name it (X)
const B_CODE = 62;
const s16 = (v) => (v << 16) >> 16;
const NOISE = 14;   // the scene's own noise at this ISO, in the dark, as test_livecomp.mjs has it

// a session whose S2 takes the scene with it, as the player's does; the light is the test's own: a dark room with a lit
// window that moves past the lens at `speed` m/s, taken at F5.6 and `iso` whatever the body meters. more: the player's
async function openRelease(mutant, { speed = 0.15, iso = 800, ...more } = {}) {
  const { rawView } = await import('../src/lab/scene.mjs');
  const x = await openPlain(mutant, more), { s, cam } = x;
  x.edge = (k, a, ms) => { s.key(k, a); s.scene_key(k, a); cam.pump(); x.idle(ms); };
  x.press = (k, ms = 1000) => { x.edge(k, 'down', 100); x.edge(k, 'up', ms); };
  s.scene_input({ liveview: true, preset: 'window', ev: 0, mode: 'manual', aperture: 5.6, iso, layer: { index: 0, speed } });
  x.idle(200);
  // the parts of the exposure the frames are of, each frame's middle row without noise, and the pictures shown (null: the
  // live view back)
  x.spans = []; x.put = []; x.shown = [];
  const span = s.scene_span, show = s.scene_liveexp;
  s.scene_span = function scene_span(from, to, ...rest) {
    const view = span.call(this, from, to, ...rest);
    x.spans.push([from / 1e6, to / 1e6]);
    x.put.push(middle(s.picture_frame(rawView(view).view, s.picture_frame(null))));
    return view;
  };
  s.scene_liveexp = function scene_liveexp(picture) { x.shown.push(picture); return show.call(this, picture); };
  // the live picture's place on the panel, between the information rows: its luminance
  x.plane = () => { const [w, h, words] = s.frame('boundary'); let light = 0; for (let y = h * 0.3 | 0; y < h * 0.6; y += 3) for (let q = w * 0.2 | 0; q < w * 0.8; q += 3) light += words[y * w + q] & 0xFF; return light; };
  return x;
}
// each 16th column of the middle row, in the middle of a block of the JPEG
const columns = (w) => Array.from({ length: w >> 4 }, (_, k) => 16 * k + 8);
const middle = ([w, h, rows]) => columns(w).map((q) => rows[h >> 1][2 * q]), lit = (row) => row.filter((v) => v > 60).length;
const most = (a, b) => a.reduce((m, v, k) => Math.max(m, Math.abs(v - b[k])), 0);
const brightest = (rows) => rows[0].map((_, k) => Math.max(...rows.map((r) => r[k])));
// the newest file: its middle row and its ExposureTime in ms
async function newest(x) {
  const { openVolume } = await import('../refs/volume.mjs'), { readExif } = await import('../refs/exif.mjs'), { decodeJpeg } = await import('../refs/jpeg.mjs');
  const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)), b = v.data(v.find(x.cam.images.at(-1).file.path.split('\\').slice(1).join('/')));
  const y = decodeJpeg(b).components[0].samples, [w, h] = x.s.picture_frame(null), at = y.length / h, [n, d] = readExif(b).exif.get(0x829A);
  return { middle: columns(w).map((q) => y[(h >> 1) * at + q]), ms: 1000 * n / d };
}

export async function liveshotUnits() {
  const u = checker(), { ok } = u;
  const { openExposure } = await import('../src/lab/drive.mjs');
  const { LiveShot, frameTime } = await import('../src/lab/liveshot.mjs');
  const { CAMAPP_STAND_INS } = await import('../src/lab/camapp.mjs'), text = CAMAPP_STAND_INS['S-RELSEQ'];
  ok(/END_NR_EXPOSE after one of its frame times, a dark frame: .* I on the other bodies/.test(text) && !/two of its frame times/.test(text), `S-RELSEQ's text has LIVE COMP's preparation of one frame time: ${/END_NR_EXPOSE after.{60}/.exec(text)?.[0]}`);
  const kind = (mode, tv) => openExposure((id) => ({ [MODE_EXPOSE]: mode, [MODE_SHUTTER]: tv & 0xffff })[id])?.kind ?? null;
  const by_tv = [-32768, TIME, COMP, 2048].map((tv) => kind(6, tv)), by_mode = [58, 210, 200, 204, 209, 3].map((m) => kind(m, 2048));
  ok(by_tv.join() === 'BULB,LIVE TIME,LIVE COMP,' && by_mode.join() === 'BULB,LIVE TIME,LIVE COMP,LIVE COMP,LIVE COMP,', `the kinds by MODE_SHUTTER in M ${J(by_tv)}, by MODE_EXPOSE ${J(by_mode)}`);
  ok(kind(3, -32768) === null, `MODE_SHUTTER's BULB left over in P is none: ${kind(3, -32768)}`);
  ok(frameTime(256) === 500 && frameTime(0) === 1000 && frameTime(-1536) === 64000, `the frame time: ${[256, 0, -1536].map(frameTime)}`);
  // an open exposure over a made-up memory and settings
  const make = (settings = {}) => {
    const words = new Map(), posts = [], ended = [], get = { [MODE_EXPOSE]: 6, [MODE_SHUTTER]: TIME, [MODE_NR]: 16, ...settings };
    const x = Object.create(LiveShot.prototype), t = { ns: 0 };
    const sim = { u32: (a) => words.get(a) ?? 0, write: (a, b) => words.set(a, new DataView(b.buffer, b.byteOffset).getUint32(0, true)) };
    const ca = { s: { opts: {} }, log: [], bulb: null, post_all: (l, picture) => posts.push(...l.map(([n]) => (picture ? `${n}!` : n))), open_exposure: () => openExposure((id) => get[id]), bulb_end: () => { ended.push(t.ns / 1e6); x.finish(); }, views: new Map(), release: 0 };
    Object.assign(x, { ca, lab: { lab_time: () => t.ns, sim, get: (id) => get[id] }, f: { attrs: 0x100, funcs: 0x200, ready: 19 }, ids: (p) => ({ 55073: 90, 60874: 91, 39586: 92, 36306: 93, 33857: MODE_NR })[p], open: null, left: false });
    const to = (ms) => { t.ns = ms * 1e6; x.tick(); };
    return { x, ca, posts, ended, words, get, to };
  };
  const LIMITS = { 90: 2, 91: 256, 92: 1, 93: 1 };
  {
    const a = make(LIMITS);
    a.words.set(0x100, 1);
    a.x.start('LIVE TIME');
    const open = [0, 1, 2, 3].map((k) => (a.words.get(0x100 + 4 * k) ?? 0).toString(16)).join();
    a.to(499); a.to(500); a.to(1700);
    const steps = a.x.open.steps, n = a.posts.length;
    a.x.key([]); a.x.key(['s1']); a.x.key(['s1']); a.x.key(['s1']);
    const count = a.x.open.count;
    a.x.key(['s2']);
    ok(open === '10004f,6,0,4' && steps === 3 && n === 2 && count === 2 && J(a.ended) === '[1700]' && a.words.get(0x100) === 1 && a.x.open === null,
      `LIVE TIME: the words ${open}, ${steps} steps, ${n} updates, the count ${count} (at most 2), ended ${J(a.ended)}, word 0 after it ${a.words.get(0x100)}`);
    const b = make(LIMITS);
    b.x.start('LIVE TIME');
    b.to(59999); const before = b.ended.length;
    b.to(60000);
    ok(before === 0 && J(b.ended) === '[60000]', `the bulb limit of 1 min: ${before}, ${J(b.ended)}`);
    let e = null;
    try { make({ ...LIMITS, 92: 0 }).x.start('LIVE TIME'); } catch (err) { e = err.message; }
    ok(/bulb limit 0/.test(e ?? ''), `a limit of 0 is refused: ${e}`);
  }
  {
    const a = make({ ...LIMITS, [MODE_SHUTTER]: COMP }), closes = [];
    a.ca.shutter_sound = { close: (ns) => closes.push(ns / 1e6) };
    a.x.start('LIVE COMP');
    a.to(499); const early = closes.length;
    a.to(510); a.to(900); a.to(1000);
    ok(early === 0 && J(closes) === '[500]', `LIVE COMP's preparation closes the shutter once, at its one frame's end: ${early}, ${J(closes)}`);
    const b = make({ ...LIMITS, [MODE_SHUTTER]: COMP }), late = [];
    b.ca.shutter_sound = { close: (ns) => late.push(ns / 1e6) };
    b.x.start('LIVE COMP'); b.to(1200);
    ok(J(late) === '[500]' && b.x.ready, `and where a late tick ends it: ${J(late)}`);
  }
  {
    // the keys the release does not take (camapp.mjs key), and what S-SCENE makes of them (play.mjs scene_key)
    const { CamApp } = await import('../src/lab/camapp.mjs'), { PlaySession } = await import('../src/lab/play.mjs');
    const after = (key, o = {}, shooting = true) => {
      const did = [], none = () => {}, cam = Object.assign(Object.create(CamApp.prototype), { takepic_auto_wait: none, af_lock: none, af_upload: none, procap_end: none, procap_start: none, release_start: none, post: none, half_af: () => true, focus_ok: () => true, relseq_retired: () => false,
        live: null, bulb: null, series: null, timer: null, in_recview: false, afresult_step: null, s1_af: null, native_cbs_step: new Set(), funcs: [], log: [], recording: null, keys_refused: [], card_view: none, s: { lab: { lab_time: () => 0 }, opts: {} }, ...o });
      cam.key([key], false, [], shooting);
      PlaySession.prototype.scene_key.call({ scene: { liveview: true }, camapp: cam, scene_focus: () => did.push('focus'), scene_capture: () => { did.push('capture'); return {}; } }, key, 'down');
      return did.join() || 'none';
    };
    const live = { live: { open: {}, key: () => {} } }, ends = { live: { open: {}, key() { this.open = null; } } }, series = { series: { shut: false, up: null } }, timer = { timer: {} };
    const got = [['s1', live], ['s2', live], ['s2', ends], ['s1', series], ['s2', series], ['s1', timer], ['s2', timer], ['s2', {}, false], ['s2', series, false]].map((a) => after(...a));
    ok(got.every((x) => x === 'none'), `a press in an open exposure, in a sequential drive's release, under the self timer, S2 in playback: no focus and no capture: ${got}`);
    const taken = [['s1', {}], ['s2', {}], ['s1', {}, false]].map((a) => after(...a));
    ok(taken.join() === 'focus,capture,focus', `control: a press the release takes, and S1 in playback: ${taken}`);
  }
  {
    const a = make({ ...LIMITS, [MODE_SHUTTER]: COMP }), refused = (f) => { try { f(); return null; } catch (e) { return e.message; } };
    a.x.start('LIVE COMP');
    a.x.key(['s2']);
    a.to(499);
    const early = a.x.ready;
    a.to(500);
    ok(!early && a.x.ready && a.x.open === null && a.posts.join() === 'NR_EXPOSE,NR_UPDATE,END_NR_EXPOSE,END_EXPOSE,START_THROUGH_IMAGE_PROCESS,END_SHOOTING_PICTURE', `LIVE COMP's preparation: ready ${early}, ${a.x.ready}; ${a.posts.join()}`);
    a.to(1500);
    const kept = a.x.ready;
    a.get[MODE_SHUTTER] = TIME; a.to(1600);
    const other = a.x.ready;
    a.get[MODE_SHUTTER] = COMP; a.x.ready = true; a.x.left = true; a.to(1700);
    ok(kept && !other && !a.x.ready, `the prepared state: kept ${kept}, at LIVE TIME ${other}, at the service's end ${a.x.ready}`);
    a.x.ready = true;
    // the series: every second merge counted, the frame under way dropped, the dark frame, and the release's picture
    const series = (k, stop) => { k.posts.length = 0; const t0 = k.x.lab.lab_time() / 1e6; k.x.start('LIVE COMP'); const counts = [500, 1000, 1500, 2000, 2500].filter((ms) => ms < stop).map((ms) => { k.to(t0 + ms); return k.x.open.count; }); k.to(t0 + stop); return [t0, counts]; };
    const [t0, counts] = series(a, 2700), frames = a.x.open.frames;
    a.x.key(['s2']);
    const dark = [a.x.open?.kind, a.posts.filter((n) => n !== 'UPDATE_LIVEBULB').join()];
    a.to(t0 + 3199); const waits = a.x.open?.kind;
    a.to(t0 + 3200);
    ok(counts.join() === '0,1,1,2,2' && frames === 5 && dark.join() === 'dark,NR_EXPOSE' && waits === 'dark' && a.x.open === null && !a.x.ready && a.posts.slice(-6).join() === 'NR_EXPOSE,NR_UPDATE!,END_NR_EXPOSE!,END_EXPOSE!,START_THROUGH_IMAGE_PROCESS!,END_SHOOTING_PICTURE!',
      `the series: counts ${counts}, ${frames} frames, ${dark}, ${waits}, ready ${a.x.ready}; ${a.posts.join()}`);
    a.x.ready = true;
    series(a, 900);
    a.x.key(['s2']);
    ok(a.x.open === null && !a.x.ready && a.posts.slice(-4).join() === 'NR_UPDATE,END_EXPOSE,START_THROUGH_IMAGE_PROCESS,END_SHOOTING_PICTURE', `a series of one frame: no picture: ${a.posts.join()}`);
    a.x.ready = true;
    const [t1] = series(a, 2700);
    a.to(t1 + 59999); const held = a.x.open.kind;
    a.to(t1 + 60000);
    ok(held === 'series' && a.x.open.kind === 'dark' && a.x.open.frames === 120, `the limit of 1 min: ${held}, ${a.x.open.kind} after ${a.x.open.frames} frames`);
    ok(/composite limit 0/.test(refused(() => make({ ...LIMITS, [MODE_SHUTTER]: COMP, 93: 0 }).x.start('LIVE COMP')) ?? ''), 'a composite limit of 0 is refused');
    const off = make({ ...LIMITS, [MODE_SHUTTER]: COMP, [MODE_NR]: 0 }), DARK = 0x40000;
    off.x.start('LIVE COMP');
    ok(off.x.open.kind === 'series' && off.posts.length === 0 && !(off.words.get(0x100) & DARK), `LIVE COMP with MODE_NR off: ${off.x.open.kind}, ${off.posts.join()}, word 0 ${off.words.get(0x100)}`);
    off.ca.s.opts.mutant = 'comp-prepare'; off.x.start('LIVE COMP');
    ok(off.x.open.kind === 'prepare', `the mutant comp-prepare: ${off.x.open.kind}`);
  }
  return u;
}

const shutter = (x) => s16(x.s.lab.get(MODE_SHUTTER));
const turn = (x, n) => { x.s.dial_input('main', n); x.cam.pump(); x.idle(300); };
const press = (x, ms) => { x.edge('s1', 'down', 200); const t = x.s.lab.lab_time(); x.edge('s2', 'down', ms); x.edge('s2', 'up', 0); x.edge('s1', 'up', 0); return t; };
// the texts on the screen, on the GUI's canvas (E145's is 720 wide behind a frame of 1440, X); it throws where
// nothing cleared the canvas whole, so that a screen that cannot be read is not taken for one without a text
export async function reader(x) {
  const { screenTexts, canvasOf } = await import('../src/lab/menuwalk.mjs');
  return () => screenTexts(x.s.lab.draw_log, canvasOf(x.s.frame('boundary'), x.s.osd_steps()).size).map((t) => t.text.trim().replace(/\s+/g, ' ')).join('|');
}
// the running time in them, drawn as one text or in its parts
export const clock = (text) => /\d\d:\d\d\.\d/.exec(text.replace(/\|/g, ''))?.[0] ?? null;

// the camera's own way to the value: the dial's B, or M and on past 60 s (E118 with its lever at 1, where the dials do it)
export async function openAt(value, mutant, more = {}) {
  const x = await openRelease(mutant, more), { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL === 'E118') { x.s.switch_input('lever', 1); x.idle(1500); }
  const at = x.s.status().mode_dial_positions, names = at.map((p) => p.name), unnamed = at.findIndex((p) => p.code === B_CODE && p.name === null);
  x.s.set(MODE_RECVIEW, 0);
  x.s.switch_input('mode_dial', unnamed >= 0 ? unnamed : names.indexOf(names.includes('B') ? 'B' : 'M'));
  x.cam.pump();
  x.idle(1000);
  for (let n = 0; n < 80 && shutter(x) !== value; n++) turn(x, -1);
  return x;
}

export async function timeSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL === 'E145') return u;
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const exposure = (x) => {
    const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)), [a, b] = readExif(v.data(v.find(x.cam.images.at(-1).file.path.split('\\').slice(1).join('/')))).exif.get(0x829A);
    return 1000 * a / b;
  };
  {
    const x = await openAt(TIME);
    try {
      const text = await reader(x);
      ok(shutter(x) === TIME, `${MODEL}: MODE_SHUTTER ${shutter(x)}`);
      x.shown.length = 0; x.put.length = 0; x.spans.length = 0;
      const n = x.files().length, t0 = press(x, 200), seen = [], planes = [x.plane()];
      for (let k = 0; k < 4; k++) { x.idle(500); seen.push(clock(text())); }
      const count = /\b(\d+)\/24/.exec(text())?.[1];
      ok(x.files().length === n && new Set(seen).size === 4 && !seen.includes(null) && count === '0', `${MODEL}: LIVE TIME open: ${x.files().length - n} file(s), the times ${J(seen)}, the count ${count}`);
      const focus = x.posts.filter(([, k]) => k === 'START_FOCUS').length;
      x.edge('s1', 'down', 100); x.edge('s1', 'up', 700);
      ok(/\b1\/24/.test(text()) && x.posts.filter(([, k]) => k === 'START_FOCUS').length === focus, `${MODEL}: a half press while it is open: ${text()}`);
      planes.push(x.plane());
      x.edge('s1', 'down', 100); x.edge('s1', 'up', 700);
      planes.push(x.plane());
      const pictures = x.shown.filter(Boolean), light = (p) => middle(p).reduce((m, v) => m + v, 0);
      ok(pictures.length === 2 && light(pictures[1]) > light(pictures[0]) && planes[1] !== planes[0] && planes[2] > planes[1], `${MODEL}: the picture shown is brighter at each half press: ${pictures.map(light)}, on the panel ${planes}`);
      x.press('play', 300);
      turn(x, 1);
      ok(shutter(x) === TIME && x.files().length === n && x.cam.bulb !== null, `${MODEL}: PLAY and the dial while it is open: MODE_SHUTTER ${shutter(x)}, ${x.files().length - n} file(s)`);
      const t1 = press(x, 200);
      x.idle(600);
      // (the tag's step is 10 ms)
      const ms = exposure(x), at = (name) => x.posts.find(([, k]) => k === name)?.[0], open = at('END_EXPOSE') - at('START_EXPOSE');
      ok(x.files().length === n + 1 && Math.abs(ms - open) <= FRAME_MS + 10 && Math.abs(open - (t1 - t0) / 1e6) <= 2 * FRAME_MS && x.posts.at(-1)[1] === 'START_THROUGH_IMAGE_PROCESS',
        `${MODEL}: the second press: ${x.files().length - n} file(s), ExposureTime ${ms} ms, open ${open} ms, ${(t1 - t0) / 1e6} ms between the presses, ${x.posts.at(-1)[1]}`);
      const f = await newest(x), rows = x.put.slice(), used = x.pl.stand_ins_in_use();
      const sum = (list) => list[0].map((_, k) => Math.min(255, 255 * list.reduce((m, q) => m + (q[k] / 255) ** 2.2, 0) ** (1 / 2.2)));
      // (the last one is short: S1 goes down 200 ms before the S2 that ends it)
      const without = rows.map((_, k) => most(f.middle, sum(rows.filter((_q, i) => i !== k))));
      ok(rows.length === 4 && x.spans.every(([a, b], k) => b > a && (k === 0 || a === x.spans[k - 1][1])) && Math.abs(x.spans.at(-1)[1] - x.spans[0][0] - ms) <= FRAME_MS + 10, `${MODEL}: the readouts follow one another over the exposure: ${J(x.spans)}`);
      ok(most(f.middle, sum(rows)) <= NOISE && without.every((v, k) => v > (k < 3 ? NOISE : 2 * most(f.middle, sum(rows)))), `${MODEL}: the file has the light of all four: at most ${most(f.middle, sum(rows)).toFixed(1)} off; without one of them ${without.map((v) => v.toFixed(0))}`);
      ok(x.shown.at(-1) === null && x.s.live_frame === null && ['S-LIVEEXP', 'A-LIVEEXP-1', 'A-RAWSCENE-1'].every((k) => used.includes(k)) && !used.includes('S-LIVECOMP'), `${MODEL}: the live view back, the stand-ins ${used.filter((k) => /LIVE|RAW/.test(k))}`);
      // the limit, 1 minute, ends one that no press does
      const { settingIds } = await import('../src/lab/drive.mjs');
      x.s.set(settingIds(x.s.lab.image)(39586), 1);
      press(x, 200);
      x.idle(59000);
      const before = x.files().length;
      x.idle(2000);
      ok(before === n + 1 && x.files().length === n + 2 && Math.abs(exposure(x) - 60000) <= FRAME_MS, `${MODEL}: the bulb limit of 1 min: ${before - n}, ${x.files().length - n} file(s), ExposureTime ${exposure(x)} ms`);
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    // the player's own way of a press, the key and then S-SCENE's part of it
    const x = await openAt(TIME);
    try {
      const input = (i) => { x.pl.submit(i); x.pl.tick(); }, key = (id, action, ms) => { input({ type: 'key', id, action }); x.idle(ms); }, full = () => { key('s1', 'down', 300); key('s2', 'down', 200); key('s2', 'up', 0); key('s1', 'up', 300); };
      input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      x.idle(500);
      const sc = x.s.scene, n = x.files().length;
      full();
      const first = sc.captures.length, focus = 1.234;
      sc.lens.focus_m = focus;                                                     // (not where S1 would focus)
      key('s1', 'down', 200); key('s1', 'up', 300);
      const kept = sc.lens.focus_m;
      full();
      x.idle(600);
      ok(first === 1 && kept === focus && sc.captures.length === 1 && x.files().length === n + 1, `${MODEL}: LIVE TIME through the player: ${first} capture(s) at the first press, the focus ${kept} after a half press, ${sc.captures.length} and ${x.files().length - n} file(s) at the end`);
      key('play', 'down', 100); key('play', 'up', 1500);
      key('s2', 'down', 200); key('s2', 'up', 500);
      ok(sc.captures.length === 1, `${MODEL}: S2 in playback: ${sc.captures.length} capture(s)`);
    } catch (e) { ok(false, `${MODEL}, through the player: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await openAt(TIME, 'no-livetime');
    let e = null;
    try { press(x, 200); } catch (err) { e = err.message; }
    ok(/^S-RELSEQ: a LIVE TIME shot \(MODE_SHUTTER, setting 4, 32767\) is not modelled/.test(e ?? '') && x.files().length === 0, `${MODEL}, the mutant no-livetime: ${e}`);
    x.close();
  }
  {
    const x = await openAt(TIME, 'no-liveupdate');
    try {
      const text = await reader(x);
      press(x, 200);
      x.idle(1500);
      const without = text();
      // the callback it leaves out, given once: the time is there, so the screen was read and nothing else kept it away
      x.cam.post_all([['UPDATE_LIVEBULB', 0]], false);
      x.idle(300);
      ok(clock(without) === null && clock(text()) !== null && x.cam.bulb !== null, `${MODEL}, the mutant no-liveupdate: ${J(without)}, and after one UPDATE_LIVEBULB ${J(text())}`);
    } catch (e) { ok(false, `${MODEL}, the mutant no-liveupdate: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

// LIVE COMP: MODE_SHUTTER's, or on E145 the scene menu's Nightscapes, then the dial to Live Composite
export async function openComp(mutant, more = {}) {
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E145') return openAt(COMP, mutant, more);
  const x = await openRelease(mutant, more);
  x.s.switch_input('mode_dial', x.s.status().mode_dial_positions.map((p) => p.name).indexOf('SCENE_NAVIGATION'));
  x.cam.pump();
  x.idle(700);
  for (const k of ['down', 'right', 'ok']) x.press(k, 700);
  for (let n = 0; n < 8 && x.s.lab.get(MODE_EXPOSE) !== 200; n++) { turn(x, 1); x.idle(400); }
  return x;
}

export async function compSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const scene = MODEL === 'E145', open = (mutant) => openComp(mutant, scene ? { speed: 0.1, iso: 200 } : {});
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const count = (text) => +(/sec x (\d+)/.exec(text)?.[1] ?? NaN);
  // the series of n frames and half a frame more, and its end: the count and the panel at the middle of each frame
  const series = (x, n, text) => {
    const counts = [], planes = [];
    x.shown.length = 0; x.put.length = 0; x.spans.length = 0; x.posts.length = 0;
    press(x, 60);
    const { t0, frame_ms } = x.cam.live.open;
    for (let k = 1; k <= n; k++) { const to = t0 + (k + 0.5) * frame_ms * 1e6; while (x.s.lab.lab_time() < to) x.idle(20); counts.push(scene ? x.cam.live.open.count : count(text())); planes.push(x.plane()); }
    const frames = x.cam.live.open.frames, before = x.files().length;
    press(x, 60);
    const early = x.files().length - before;
    x.idle(frame_ms + 1500);
    return { counts, planes, frames, frame_ms, early };
  };
  const prepare = (x) => { press(x, 200); while (x.cam.live.open) x.idle(100); x.idle(200); };
  const x = await open();
  try {
    const text = await reader(x), ready = () => x.cam.live.ready && text() === (scene ? '' : READY), n = x.files().length;
    ok(scene ? x.s.lab.get(MODE_EXPOSE) === 200 : shutter(x) === COMP, `${MODEL}: MODE_EXPOSE ${x.s.lab.get(MODE_EXPOSE)}, MODE_SHUTTER ${shutter(x)}`);
    prepare(x);
    ok(x.files().length === n && ready() && x.cam.bulb === null, `${MODEL}: LIVE COMP's first press: ${x.files().length - n} file(s), ${text()}`);
    x.press('info', 700);
    ok(x.cam.live.ready, `${MODEL}: INFO keeps the preparation`);
    x.press('play', 1000);
    x.press('s1', 1000);
    ok(!x.cam.live.ready, `${MODEL}: PLAY gives it up`);
    prepare(x);
    ok(x.files().length === n && ready(), `${MODEL}: prepared again: ${x.files().length - n} file(s), ${text()}`);
    x.press('menu', 800);
    ok(/^SS_MENU/.test(x.state()) && !x.cam.live.ready, `${MODEL}: MENU gives it up: ${x.state()}`);
    x.press('menu', 800);
    prepare(x);
    const back = x.plane(), r = series(x, 5, text), f = await newest(x), want = brightest(x.put), last = x.put.at(-1), used = x.pl.stand_ins_in_use(), pictures = x.shown.filter(Boolean);
    const names = x.posts.map(([, k]) => k).filter((k) => k !== 'UPDATE_LIVEBULB'), plan = 1000 * x.s.scene.exposure.camera.shutter_s;
    ok(r.counts.join() === '0,1,1,2,2' && r.frames === 5 && clock(text()) === null, `${MODEL}: the series' count on the screen ${r.counts}, ${r.frames} frames`);
    ok(Math.abs(r.frame_ms - (scene ? plan : 1000)) < 0.1 * r.frame_ms && x.spans.every(([a, b], k) => Math.abs(b - a - r.frame_ms) < 1e-3 && (k === 0 || a === x.spans[k - 1][1])), `${MODEL}: frames of ${r.frame_ms} ms, one after the other (the plan ${plan} ms): ${J(x.spans)}`);
    ok(pictures.length === 2 && lit(middle(pictures[1])) > lit(middle(pictures[0])) && r.planes[1] !== back && r.planes[3] > r.planes[1], `${MODEL}: the picture shown grows: ${pictures.map((p) => lit(middle(p)))} columns lit, on the panel ${r.planes}`);
    ok(r.early === 0 && x.files().length === n + 1 && Math.abs(f.ms - r.frame_ms) <= 10 && names.slice(-6).join() === 'NR_EXPOSE,NR_UPDATE,END_NR_EXPOSE,END_EXPOSE,START_THROUGH_IMAGE_PROCESS,END_SHOOTING_PICTURE' && !x.cam.live.ready,
      `${MODEL}: ${x.files().length - n} file(s) after the dark frame, ${r.early} before it, ExposureTime ${f.ms} ms; ${names}`);
    ok(most(f.middle, want) <= NOISE && lit(f.middle) > 1.3 * lit(last) && lit(f.middle) < 0.95 * f.middle.length, `${MODEL}: the window's trail in the file: at most ${most(f.middle, want)} off the brightest of the frames, ${lit(f.middle)} of ${f.middle.length} columns lit, ${lit(last)} in the last frame`);
    ok(x.shown.at(-1) === null && x.s.live_frame === null && ['S-LIVECOMP', 'A-LIVECOMP-1', 'S-LIVEEXP', 'A-LIVEEXP-1'].every((k) => used.includes(k)), `${MODEL}: the live view back, the stand-ins ${used.filter((k) => /LIVE/.test(k))}`);
    // stopped before its second frame ends: nothing is merged, no picture
    prepare(x);
    const held = x.cam.live.ready;
    press(x, 60); x.idle(0.3 * r.frame_ms); press(x, 60); x.idle(1500);
    ok(held && x.files().length === n + 1 && x.cam.live.open === null && !x.cam.live.ready, `${MODEL}: a series stopped before its second frame: ${x.files().length - n - 1} file(s), ${x.cam.live.open?.kind}`);
  } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
  x.close();
  // the controls, with the same light: the new frame alone; MENU without its part; the setting's frame time
  const c = await open('livecomp-last');
  try {
    const text = await reader(c);
    prepare(c);
    series(c, 5, text);
    const f = await newest(c), all = brightest(c.put);
    ok(Math.abs(lit(f.middle) - lit(c.put.at(-1))) <= 2 && most(f.middle, all) > 3 * NOISE, `${MODEL}, the mutant livecomp-last: ${lit(f.middle)} columns lit, ${lit(c.put.at(-1))} in the last frame, ${lit(all)} in all`);
    c.s.opts.mutant = 'comp-menu';
    prepare(c);
    c.press('menu', 800);
    ok(/^SS_MENU/.test(c.state()) && c.cam.live.ready, `${MODEL}, the mutant comp-menu: ${c.state()}, ready ${c.cam.live.ready}`);
    if (scene) {
      const { compTime } = await import('../src/lab/liveshot.mjs');
      const plan = compTime(c.cam.live, true);
      c.s.opts.mutant = 'comp-setting';
      ok(compTime(c.cam.live, true) !== plan, `${MODEL}, the mutant comp-setting: ${compTime(c.cam.live, true)} ms, the plan ${plan} ms`);
    }
  } catch (e) { ok(false, `${MODEL}, the controls: ${e.message.slice(0, 400)}`); }
  c.close();
  // PLAY in the series and in its dark frame changes nothing, as under E143's own sequence; the next one shows the new
  // picture. The control, the mutant live-phase: the application keeps it and opens the playback at the series' end
  const p = await open();
  try {
    const n = p.files().length, still = () => !/^SS_PLAY/.test(p.state()) && p.cam.shooting;
    const run = (dark) => {
      prepare(p);
      press(p, 60);
      const { frame_ms } = p.cam.live.open;
      p.idle(Math.round(2.2 * frame_ms));
      if (dark) press(p, 60);
      const { kind } = p.cam.live.open;
      p.press('play', 300);
      const kept = p.cam.live.open?.kind;
      if (!dark) press(p, 60);
      p.idle(Math.round(frame_ms) + 1500);
      return [kind, kept, p.files().length - n, still()].join();
    };
    const got = [run(false), run(true)];
    ok(J(got) === J(['series,series,1,true', 'dark,dark,2,true']), `${MODEL}: PLAY in the series and in its dark frame: ${J(got)}, ${p.state()}`);
    p.press('play', 1000);
    const shown = p.state();
    ok(/^SS_PLAY_SINGLE/.test(shown) && !/NO_PICTURE/.test(shown), `${MODEL}: PLAY after them: ${shown}`);
    // (E145's application keeps no PLAY there with the mutant either, X; why is not read)
    p.press('s1', 1000);
    p.s.opts.mutant = 'live-phase';
    const back = still(), bad = scene ? null : run(false);
    if (!scene) ok(back && bad === 'series,series,3,false' && /^SS_PLAY_SINGLE/.test(p.state()), `${MODEL}, the mutant live-phase: ${back}, ${bad}, ${p.state()}`);
  } catch (e) { ok(false, `${MODEL}, PLAY in a series: ${e.message.slice(0, 400)}`); }
  p.close();
  // noise reduction off: the application holds the series open at the first press (facts-live.mjs), as E143's own does
  for (const mutant of [undefined, 'comp-prepare']) {
    const y = await open(mutant), who = `${MODEL}, MODE_NR off${mutant ? `, the mutant ${mutant}` : ''}`;
    try {
      const text = await reader(y);
      y.s.set(MODE_NR, 0);
      y.cam.pump();
      y.idle(500);
      const n = y.files().length, e = thrown(() => { press(y, 200); y.idle(700); }), time = mutant ? null : clock(text()), dark = y.posts.filter(([, k]) => /NR_/.test(k)).length;
      if (mutant) ok(e === null && y.cam.live.open?.kind !== 'series' && dark > 0, `${who}: ${e}, ${y.cam.live.open?.kind}, ${dark} callbacks of the noise reduction`);
      else {
        ok(e === null && y.cam.live.open?.kind === 'series' && !y.cam.live.ready && dark === 0 && time === '00:00.5', `${who}: the first press: ${e}, ${y.cam.live.open?.kind}, the running time ${time}, ${dark} callbacks of the noise reduction`);
        const { frame_ms } = y.cam.live.open;
        y.idle(2.2 * frame_ms - 700);
        press(y, 60);
        y.idle(300);
        const late = y.posts.filter(([, k]) => /NR_/.test(k)).length;
        ok(y.files().length === n + 1 && y.cam.live.open === null && late === 2, `${who}: its end: ${y.files().length - n} file(s) at once, ${late} callbacks of the noise reduction`);
      }
    } catch (e) { ok(false, `${who}: ${e.message.slice(0, 400)}`); }
    y.close();
  }
  return u;
}

// The bodies whose EXIF set the lab runs (E143, E146, E147), under control camapp 1: the time of a shot held open is in
// its file, though TAKE measured none. The control, the mutant no-heldtime: what the set makes of the record's 0
export async function heldSession() {
  const u = checker(), { ok } = u;
  const { MODEL, MODEL_INFO, IMAGE_BASE } = await import('../src/fw/model.mjs');
  if (!['E143', 'E146', 'E147'].includes(MODEL)) return u;
  const { loadImage } = await import('../checks/lib/env.mjs'), { expandImage } = await import('../src/fw/expand.mjs'), { exifTimeAt } = await import('../src/fw/facts-controls.mjs');
  const { openVolume } = await import('../refs/volume.mjs'), { readExif } = await import('../refs/exif.mjs');
  const img = expandImage(new Uint8Array(loadImage()), { base: IMAGE_BASE, preload: MODEL_INFO.preload ?? [] });
  ok(exifTimeAt(img) === 4152, `${MODEL}: ExposureTime at +${exifTimeAt(img)} of the record`);
  let e = null;
  try { exifTimeAt(img.map((b, k) => (k > 2 && b === 0x74 && img[k - 1] === 0xf2 && img[k + 1] === 0x60 && img[k + 2] === 0x80 && img[k + 3] === 0x64 ? 0x75 : b))); } catch (err) { e = err.message; }
  ok(/^exifTimeAt: no bulb store/.test(e ?? ''), `${MODEL}: another division in the bulb store: ${e}`);
  const tag = (x) => { const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)); return readExif(v.data(v.find(x.cam.images.at(-1).file.path.split('\\').slice(1).join('/')))).exif.get(0x829A).join('/'); };
  for (const [value, none] of [[COMP, '0/0'], [TIME, '0/100'], [BULB, '0/100']]) {
    const x = await openAt(value, undefined, { camapp: '1' });
    try {
      // one shot: the time it should have, in 10 ms, and its ExposureTime
      const shot = () => {
        const n = x.files().length;
        let want;
        if (value === BULB) { x.edge('s1', 'down', 200); x.edge('s2', 'down', 700); x.edge('s2', 'up', 0); x.edge('s1', 'up', 0); }
        else if (value === TIME) { press(x, 1200); press(x, 60); }
        else { press(x, 60); while (x.cam.live.open) x.idle(100); press(x, 60); want = x.cam.live.open.frame_ms / 10; x.idle(Math.round(25 * want)); press(x, 60); }
        const at = (name) => x.posts.findLast(([, k]) => k === name)?.[0];
        want ??= (at('END_EXPOSE') - at('START_EXPOSE')) / 10;
        x.idle(Math.round(want * 10) + 1500);
        return [x.files().length - n, tag(x), want];
      };
      const [n, got, want] = shot(), [a, b] = got.split('/').map(Number);
      ok(n === 1 && b === 100 && want > 10 && Math.abs(a - want) <= FRAME_MS / 10 + 1, `${MODEL}, MODE_SHUTTER ${value}: ${n} file(s), ExposureTime ${got}, ${want} / 100 s`);
      x.s.opts.mutant = 'no-heldtime';
      const off = shot();
      ok(off[0] === 1 && off[1] === none, `${MODEL}, MODE_SHUTTER ${value}, the mutant no-heldtime: ${off}`);
    } catch (err) { ok(false, `${MODEL}, MODE_SHUTTER ${value}: ${err.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

export async function liveRule() {
  const u = checker(), { ok } = u;
  const { MODEL, MODEL_INFO, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { liveBulb } = await import('../src/fw/facts-live.mjs');
  const img = expandImage(new Uint8Array(loadImage()), { base: IMAGE_BASE, preload: MODEL_INFO.preload ?? [] }), f = liveBulb(img), rt = (a) => a >= IMAGE_BASE && a < 0x70000000;
  ok(rt(f.attrs) && rt(f.funcs) && [18, 19].includes(f.ready) && f.count - f.time > 0x20 && f.count - f.time < 0x40 && f.cbs.UPDATE_LIVEBULB === 253, `${MODEL}: ${J(f)}`);
  // a byte changed in each form: the live bits' test, the ready state's compare, the getter after the time's
  const at = (pat) => { for (let o = 0; o < img.length; o++) { let k = 0; while (k < pat.length && (pat[k] === null || img[o + k] === pat[k])) k++; if (k === pat.length) return o; } return -1; };
  const six = Array(6).fill(null);
  for (const [what, o] of [['the live bits', at([0x80, 1, 0xdd, ...six, 0xfc, 0xec, 4, 0, 0, 0x10, 0xc8, null, 0x88, 0xdd, ...six, 0xfa, 0xec, 0, 1, 0xc9]) + 11], ['the ready test', at([0x80, null, 0xdd, ...six, 0xa0, 1, 0xc8, 3, 0, null, 0xfc, 0xcc]) + 12], ['the count getter', f.count - 0x50000000 + 1]]) {
    const was = img[o];
    img[o] ^= 0x40;
    let e = null;
    try { liveBulb(img); } catch (err) { e = err.message; }
    img[o] = was;
    ok(/^liveBulb: /.test(e ?? ''), `${MODEL}: a changed byte in ${what} (${(0x50000000 + o).toString(16)}): ${e}`);
  }
  return u;
}

export const LIVE_PARTS = [['--units', 'LIVE TIME and LIVE COMP, units', liveshotUnits], ['--time', 'LIVE TIME', timeSession], ['--comp', 'LIVE COMP', compSession], ['--rule', 'the rule', liveRule], ['--held', 'the time of a shot held open', heldSession]];
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  let n = 0;
  for (const [flag, name, fn] of LIVE_PARTS) {
    if (argv.length && !argv.includes(flag)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
