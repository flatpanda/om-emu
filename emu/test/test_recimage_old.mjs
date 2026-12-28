// REC_IMAGE's own task on the 16 bodies before the OM-1 (src/fw/facts.mjs recImageQueue, src/lab/rec.mjs image_queue;
// docs/model-survey.md findings 177, 186 and 196): S2's picture made in the task, a bracketed shot's frames by its
// loop.
//   recImageOldSession (the process's model, one of the 16) a press of S2 with no bracket, with the ISO bracket
//               3F 0.3EV (MODE_BRACKET_ISO, 216) and with the white-balance one, A-B 3F 4Step (MODE_BRACKET_WB, 90):
//               one file, then three each, encoded in REC_IMAGE's task and read back from the card (refs/volume.mjs,
//               refs/exif.mjs): the Exif ISO the base, a third of a stop less and a third more (E145's not below its
//               least, 100), the maker note's WhiteBalanceBracket 0 0, -4 0 and 4 0; the camera's count of pictures
//               follows and PLAY steps through the last three; REC_FILE's replies are one a shot, on E129, E132, E130,
//               E133 and the E118 family one a frame (Dst 0). Controls: the frame count forced to 1 under a bracket
//               stops the session (S-RECREQ's check); the shot record's Sv left out gives another ISO; with the task's
//               facts taken away S-RECIMAGE makes one file, and either bracket stops by name. No picture
//               divides by 0 (A-CPU-DIV0; E118's record time aside): ImageParam makes the effective area from the shot
//               record's crop area, on the bodies where it reads one. Control: without that rule's area it divides by 0
//               twice
//   node emu/test/test_recimage_old.mjs          (OM_EMU_MODEL=E144 or another of the 16)
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';

const ISO = 216, WB = 90;
const BODIES = ['E144', 'E148', 'E139', 'E145', 'E129', 'E132', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E118', 'E120', 'E122'];
// the Exif ISO of the ISO bracket's three frames; the first is the plain shot's (the exposure plan's). E145's second
// frame is its least Sv, 1280 (`cmp 1280,d0; bge; mov 1280,d0`, 0x503cc58b), which is ISO 100; E129's and E132's 1109
// (0x503a6dc5, 0x503a9e19)
const ISOS = { E145: [100, 100, 125], E129: [100, 80, 125], E132: [100, 80, 125] }, ISOS_E144 = [200, 160, 250];
const EACH = ['E129', 'E132', 'E130', 'E133', 'E118', 'E120', 'E122'];   // REC_FILE answers every frame's packet

// {iso: the Exif ISO, wb: the maker note's CameraSettings WhiteBalanceBracket (0x0502, two signed halfwords)} of a
// JPEG; the notes' own header is 'OM SYSTEM' (16 bytes) or 'OLYMPUS' (12), their offsets from it
export function tags(jpeg) {
  const x = readExif(jpeg), mn = x?.exif?.get(0x927C), iso = x?.exif?.get(0x8827);
  const head = !mn ? null : { 'OM SYSTEM': 16, 'OLYMPUS\0I': 12 }[String.fromCharCode(...mn.subarray(0, 9))] ?? null;
  if (head === null) return null;
  const u16 = (o) => mn[o] | mn[o + 1] << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0, s16 = (o) => u16(o) << 16 >> 16;
  const entry = (ifd, tag) => { for (let k = 0, n = u16(ifd); k < n; k++) { const e = ifd + 2 + 12 * k; if (u16(e) === tag) return e; } return null; };
  const cs = entry(head, 0x2020), b = cs === null ? null : entry(u32(cs + 8), 0x0502);
  return { iso: Array.isArray(iso) ? iso[0] : iso, wb: b === null ? null : [s16(b + 8), s16(b + 10)].join(' ') };
}

export async function recImageOldSession() {
  const bad = [], J = JSON.stringify;
  let checks = 0, pl = null;
  const ok = (c, what) => { checks++; if (!c) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PlaySession } = await import('../src/lab/play.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { START_PROMPT } = await import('./test_storage.mjs');
  const { MODEL, fact, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { div0Sites } = await import('../src/core/cpufaults.mjs');
  if (!BODIES.includes(MODEL)) return { checks: 1, bad: [`${MODEL}: not one of ${BODIES.join(', ')}`] };
  const isos = ISOS[MODEL] ?? ISOS_E144, base = isos[0];
  const hooks = PlaySession.SET_HOOKS;
  PlaySession.SET_HOOKS = 20000;                  // (a bracket group's setter reads more properties than play's budget)
  const card = new SdCard();
  try {
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp, rec = s.storage.rec, id = rec.image?.task.id;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, ms) => { s.key(k, 'down'); cam.pump(); idle(150); s.key(k, 'up'); cam.pump(); idle(ms); };
    const shoot = () => { const n = s.storage.files.length; s.key('s1', 'down'); cam.pump(); idle(600); press('s2', 1200); s.key('s1', 'up'); cam.pump(); idle(500); return s.storage.files.slice(n); };
    const read = (f) => { const v = openVolume((lba, n) => card.read(lba, n)), e = v.find(f.path.slice(3).replaceAll('\\', '/')); return e ? v.data(e).subarray(0, e.size) : null; };
    const group = (g, v) => { s.set_group(g, v); idle(300); };
    const at = (iso, wb) => ({ iso, wb });
    // the divides by 0 so far, but the movie record time's (docs/model-survey.md finding 59)
    const rate = fact('card.movie_rate', null)?.div, zeros = () => div0Sites().map(([pc, n]) => [pc - IMAGE_BASE + 0x50000000, n]).filter(([pc]) => pc !== rate);
    // a press of S2: want's files, one after the other, each encoded in REC_IMAGE's task
    const shot = (what, want) => {
      const n = cam.card_images(), files = shoot(), run = rec.images.at(-1);
      const got = files.map((f) => { const b = read(f); return b && b.length === f.size ? tags(b) : null; });
      ok(files.length === want.length && files.every((f, i) => f.number === n + 1 + i) && J(got) === J(want), `${MODEL}: ${what}: ${files.map((f) => f.path)}: ${J(got)}, want ${J(want)}`);
      ok(run?.frames === want.length && run.encoded === want.length && run.encodes.every((e) => e.task === id) && run.reply.status === 0 && run.reply.free === 1 && run.replies === (EACH.includes(MODEL) ? want.length : 1) && run.alive === 0 && rec.waiting(id),
        `${MODEL}: ${what}: ${run?.encoded} images in REC_IMAGE's task (${id}): ${J(run && { encodes: run.encodes, reply: run.reply, replies: run.replies, alive: run.alive })}`);
      ok(cam.card_images() === n + want.length && cam.images.length === n + want.length, `${MODEL}: ${what}: the camera counted ${n} pictures, then ${cam.card_images()} (the lab ${cam.images.length})`);
      ok(!zeros().length, `${MODEL}: ${what}: divides by 0 at ${zeros().map(([pc, k]) => `0x${pc.toString(16)} ${k} x`)}`);
      return files;
    };
    idle(1500);
    // (START_PROMPT's bodies start in the date and time setting: its keys, then S1 past the clock warning)
    const prompt = START_PROMPT[MODEL];
    if (prompt) {
      ok(lab.state() === 0x1103, `${MODEL}: the start's GUI state 0x${lab.state().toString(16)}, want the date and time setting 0x1103`);
      for (const k of prompt) press(k, 600);
      press('s1', 1600);
    }
    ok(id !== undefined, `${MODEL}: fact rec_image gives REC_IMAGE's task`);
    shot('no bracket', [at(base, '0 0')]);
    const used = pl.stand_ins_in_use();
    ok(['H-RECFILE', 'H-RECIMAGE', 'S-RECREQ', 'S-EXIFPRM', 'S-JPEGENC'].every((n) => used.includes(n)) && !['S-RECIMAGE', 'H-RECSHARED', 'H-RECIMGPRO', 'H-SHOTALLOC'].some((n) => used.includes(n)),
      `${MODEL}: REC_IMAGE natively, S-RECIMAGE not in use: ${used.filter((n) => /REC|JPEG|EXIF|SHOT/.test(n)).join(' ')}`);
    group(ISO, [3, 85]);
    shot('ISO 3F 0.3EV', isos.map((v) => at(v, '0 0')));
    group(ISO, [1, 0]); group(WB, [1, 3, 4]);
    const last = shot('WB A-B 3F 4Step', ['0 0', '-4 0', '4 0'].map((wb) => at(base, wb)));
    // PLAY shows the newest, LEFT the ones before it
    const seen = [], shown = () => { seen.push(cam.shown()?.number ?? null); };
    press('play', 1200); shown(); press('left', 1200); shown(); press('left', 1200); shown();
    ok(J(seen) === J(last.map((f) => f.number).reverse()), `${MODEL}: PLAY, LEFT, LEFT show the pictures ${J(seen)}`);
    press('play', 1200);
    // controls
    const image = rec.image, whole = rec.whole;
    group(WB, [0, 1, 0]);
    rec.whole = false; rec.image = null;
    group(ISO, [3, 85]);
    let refused = null;
    try { cam.release_refused(); } catch (e) { refused = e.message; }
    ok(/MODE_BRACKET_ISO \(setting \d+\) at 1: its pictures are not modelled/.test(refused ?? ''), `${MODEL}: (control) the ISO bracket without the task: ${refused ?? 'not refused'}`);
    group(ISO, [1, 0]); group(WB, [1, 3, 4]);
    refused = null;
    try { cam.release_refused(); } catch (e) { refused = e.message; }
    ok(/MODE_BRACKET_WB \(setting \d+\) at 2: its pictures are not modelled/.test(refused ?? ''), `${MODEL}: (control) the white-balance bracket without the task: ${refused ?? 'not refused'}`);
    group(WB, [0, 1, 0]);
    const one = shoot();
    ok(one.length === 1 && pl.stand_ins_in_use().includes('S-RECIMAGE'), `${MODEL}: (control) S-RECIMAGE in the task's place: ${one.length} file(s)`);
    // (the Sv written to the ISO step's field, which a shot without the bracket does not read)
    // (on the E118 family TAKE's own fills write both fields too: taken away for the two controls)
    const fills = rec.fills_old;
    if (fills) rec.fills_old = { skip: 'taken away by the test' };
    rec.whole = whole; rec.image = { ...image, sv: image.take.find(([k]) => k === 40426)[1] };
    const points = rec.points_at, own = points.area !== null && !rec.R.exif.crop.includes(points.area);
    rec.points_at = { ...points, area: null };
    const iso = tags(read(shoot()[0]))?.iso;
    ok(Number.isInteger(iso) && iso !== base, `${MODEL}: (control) without the record's Sv: ISO ${iso}`);
    ok(J(zeros().map(([, n]) => n)) === (own ? '[1,1]' : '[]'), `${MODEL}: (control) without the crop area ImageParam reads (${points.area}): divides by 0 at ${zeros().map(([pc, k]) => `0x${pc.toString(16)} ${k} x`)}`);
    rec.fills_old = fills;
    rec.image = image; rec.points_at = points; rec.frames = () => 1;
    group(ISO, [3, 85]);
    let stop = null;
    try { shoot(); } catch (e) { stop = e.message; }
    ok(/S-RECREQ: REC_IMAGE made the images .*want 1 in its task/.test(stop ?? ''), `${MODEL}: (control) the count forced to 1 under a bracket: ${(stop ?? 'no stop').slice(0, 160)}`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally {
    PlaySession.SET_HOOKS = hooks;
    try { pl?.close_session(); } catch { /* closed */ }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await recImageOldSession();
  console.log(`REC_IMAGE's task before the OM-1: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
