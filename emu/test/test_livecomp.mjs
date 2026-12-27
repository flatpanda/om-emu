// LIVE COMP and LIVE TIME with readouts, in the mode dial's B (src/lab/take.mjs STILL.live, STILL.comp; src/lab/camapp.mjs
// takepic_live_*; src/lab/dspeng.mjs S-LIVECOMP; src/lab/rec.mjs live_*; docs/hle-gaps/4.3.md 4.3.107): the camera takes
// frames while the exposure is open and makes one picture of them, shown as it grows
//   compUnits   (firmware-free) the brightest of packed Bayer frames, pixel by pixel (rawscene.mjs brightestRaw), and job 2's
//               parameters in the window as its setter leaves them (mergeWindow)
//   compRules   (the blocks of E143, E146 and E147) facts-system.mjs dspJob2, with controls on changed copies of E143's
//   compSession LIVE COMP in 1/2 s frames, a lit window that moves over a dark scene: the count on the screen grows, and with
//               it the picture shown; one file, whose every place has the brightest of the frames put in (the trail), from
//               the DSP's merges; the live view is back after it. Then a series stopped in its first frames: no picture,
//               as TAKE_MAIN's own status says. The control, the mutant livecomp-last: the merge gives the new frame alone,
//               and the file has no trail
//   stepSession the frame times that are no whole half seconds (MODE_COMPOSITE_TIME's 0.6, 0.8 and 1.6 s): a file each, of
//               frames of that time one after the other, and the running time on the screen by half seconds all the same
//   timeSession LIVE TIME with two half presses, and the end's own readout: each reads the exposure out, the count on the
//               screen goes on and the picture shown grows brighter; the frames' times follow one another over the whole
//               exposure; the file has the light of all of them. The control: without any one of them it is not the file's
//   node emu/test/test_livecomp.mjs [units|rules|comp|steps|time]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { brightestRaw } from '../src/lab/rawscene.mjs';
import { mergeWindow } from '../src/lab/dspeng.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { settingNames } from '../host/setnames.mjs';
import { open } from './test_takeproxy.mjs';
import { notRun } from './testrun.mjs';

const EXPOSURE_TIME = 0x829A, COUNT = /^(\d+)\/\d+$/, FRAME_MS = 500, NOISE = 14;   // (NOISE: the scene's own at this ISO, in the dark)
// (the test's own light: a dark room with a lit window, moving 0.3 m/s past the lens)
const SCENE = { liveview: true, preset: 'window', ev: 2, layer: { index: 0, speed: 0.3 } };
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

export function compUnits() {
  const t = tester(), { ok } = t;
  // three frames of 2 rows of 10 pixels; each site's largest value by hand
  const rows = [[[1, 0xfff, 0x100, 0x0ff, 7, 7, 0, 0, 0x800, 0x7ff], [5, 4, 3, 2, 1, 0, 0xabc, 0xabd, 9, 9]],
    [[2, 0, 0x0ff, 0x100, 7, 8, 0xfff, 0, 0x7ff, 0x800], [4, 5, 3, 3, 0, 1, 0xabd, 0xabc, 9, 8]],
    [[0, 1, 0x101, 0x001, 6, 9, 1, 1, 0, 0], [0, 0, 4, 0, 0, 0, 0, 0, 10, 0]]];
  const packed = (f) => { const b = new Uint8Array(32); f.forEach((r, y) => packRow(r, b.subarray(16 * y, 16 * y + 16))); return b; };
  const back = (b) => [0, 1].map((y) => { const r = new Uint16Array(10); unpackRow(b.subarray(16 * y, 16 * y + 16), r); return [...r]; });
  const want = (list) => [0, 1].map((y) => list[0][y].map((_, x) => Math.max(...list.map((f) => f[y][x]))));
  for (const list of [rows.slice(0, 1), rows.slice(0, 2), rows, [...rows].reverse()]) {
    const got = back(brightestRaw(list.map(packed)));
    ok(JSON.stringify(got) === JSON.stringify(want(list)), `the brightest of ${list.length} frames: ${JSON.stringify(got)}, want ${JSON.stringify(want(list))}`);
  }
  ok(/S-LIVECOMP: frames of 32, 16 bytes/.test(thrown(() => brightestRaw([new Uint8Array(32), new Uint8Array(16)]))), 'frames of two sizes: refused');
  const w = new Uint8Array(0x4000), v = new DataView(w.buffer);
  [0x5BFCB800, 0x6800B700, 0x5DFD6280, 0x6803B680, 0, 0, 0x5FFE0D00, 0x6806B600].forEach((x, k) => v.setUint32(0x5E0 + 4 * k, x, true));
  [[44, 5360], [46, 5280], [52, 3912], [54, 12]].forEach(([o, x]) => v.setUint16(0x5E0 + o, x, true));
  [56, 60, 64, 68].forEach((o, k) => v.setUint32(0x5E0 + o, 0x1000100 + k, true));
  const j = mergeWindow(w);
  ok(JSON.stringify(j) === JSON.stringify({ frames: [0x5BFCB800, 0x5DFD6280, 0], second: [0x6800B700, 0x6803B680, 0, 0x6806B600], target: 0x5FFE0D00, mode: 0, stride: 5360, width: 5280, height: 3912, bits: 12,
    black: [[0x1000100, 0x1000101], [0x1000102, 0x1000103]] }), `the job's window: ${JSON.stringify(j)}`);
  return { checks: t.checks, bad: t.bad };
}

export async function compRules() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), path = await import('node:path');
  const { dspJob2 } = await import('../src/fw/facts-system.mjs'), { MODELS, romPath } = await import('../src/fw/models.mjs');
  const hs = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? (v >>> 0).toString(16) : v)), off = (a) => a - 0x50000000;
  const WANT = { E143: { at: 0x504262fc, load: 0x5042631b, program: 0xa5113e80 }, E146: { at: 0x50421cf9, load: 0x50421d18, program: 0xa5113e80 }, E147: { at: 0x5042ffce, load: 0x5042ffed, program: 0xa520de00 } };
  for (const [m, want] of Object.entries(WANT)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`LIVE COMP's rule on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file));
    ok(hs(dspJob2(img)) === hs(want), `${m}: the DSP driver's job 2 ${hs(dspJob2(img))}, want ${hs(want)}`);
    if (m !== 'E143') continue;
    const other = img.slice(); other[off(want.load) - 8] = 3;
    ok(dspJob2(other) === undefined, `control: no function of job 2 where its number is another: ${hs(dspJob2(other))}`);
    const two = img.slice(); two.set(img.subarray(off(want.at), off(want.at) + 0x50), off(want.at) - 0x100);
    ok(/dspJob2: 2 places/.test(thrown(() => dspJob2(two))), 'control: two functions of job 2 are refused');
  }
  return { checks: t.checks, bad: t.bad };
}

// a session in B at LIVE TIME (turns 1) or LIVE COMP (2): what the lab puts in the frames and shows, what the screen has
async function start(turns, extra = {}) {
  const { screenTexts } = await import('../src/lab/menuwalk.mjs');
  const x = await open(extra), { s, ca, idle } = x, rec = s.storage.rec;
  idle(1000); s.scene_input(SCENE); idle(200);
  s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((p) => p.name === 'B')); ca.pump(); idle(1000);
  for (let k = 0; k < turns; k++) { s.dial_input('main', -1); ca.pump(); idle(1000); }
  x.key = (k, a) => { s.key(k, a); ca.pump(); };
  x.tap = () => { x.key('s1', 'down'); idle(500); x.key('s2', 'down'); idle(200); x.key('s2', 'up'); x.key('s1', 'up'); };
  x.texts = () => screenTexts(x.lab.draw_log, s.frame('boundary')).map((v) => v.text.trim());
  // the frames put in, the parts of the exposure they are of, and the pictures shown (null: the live view back)
  x.put = []; x.spans = []; x.shown = []; x.noise = [];
  const fill = rec.live_fill, span = s.scene_span, show = s.scene_liveexp;
  rec.live_fill = function live_fill(handle, frame, ...rest) { x.put.push(frame); x.noise.push(rest[1]); return fill.call(this, handle, frame, ...rest); };
  s.scene_span = function scene_span(from, to, ...rest) { x.spans.push([from / 1e6, to / 1e6]); return span.call(this, from, to, ...rest); };
  s.scene_liveexp = function scene_liveexp(picture) { x.shown.push(picture); return show.call(this, picture); };
  // the live picture's place on the panel, between the information rows: a hash of the screen's words and their luminance
  x.plane = () => { const [w, h, words] = s.frame('boundary'); let sum = 0, light = 0; for (let y = h * 0.3 | 0; y < h * 0.6; y += 3) for (let q = w * 0.2 | 0; q < w * 0.8; q += 3) { const c = words[y * w + q] >>> 0; sum = Math.imul(sum, 31) + c | 0; light += c & 0xFF; } return { sum, light }; };
  // the newest file: the luminance along the middle row and along the row at 1/8 of the height, and its time
  x.file = () => {
    const v = openVolume((lba, n) => s.storage.card.read(lba, n)), b = v.data(v.find(ca.images.at(-1).file.path.replace(/^C:\\/, '').replaceAll('\\', '/'))), y = decodeJpeg(b).components[0].samples;
    const [w, h] = x.put[0], at = y.length / h, [n, d] = readExif(b).exif.get(EXPOSURE_TIME);
    return { w, middle: columns(w).map((q) => y[(h >> 1) * at + q]), dark: columns(w).map((q) => y[(h >> 3) * at + q]), ms: 1000 * n / d };
  };
  return x;
}
// (each 16th column, in the middle of a block of the JPEG)
const columns = (w) => Array.from({ length: w >> 4 }, (_, k) => 16 * k + 8);
const middle = ([w, h, rows]) => columns(w).map((q) => rows[h >> 1][2 * q]), lit = (row) => row.filter((v) => v > 60).length;
const most = (a, b) => a.reduce((m, v, k) => Math.max(m, Math.abs(v - b[k])), 0);
const close = (x) => { try { x?.pl.close_session(); } catch { /* the session has stopped */ } };
const part = async (what, run) => { const t = tester(); try { await run(t.ok); } catch (e) { t.ok(false, `${what}: ${String(e?.stack ?? e).slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };

// the preparation, then a series of n frames and its end: the count and the screen while it is open
const series = (x, n) => {
  const counts = [], planes = [];
  x.tap(); x.idle(3000); x.tap();
  for (let k = 0; k < n; k++) { x.idle(FRAME_MS); counts.push(+x.texts().join('|').match(/(?:^|\|)(\d+)\|x\|/)?.[1]); planes.push(x.plane()); }
  x.tap(); x.idle(5000);
  return { counts, planes };
};
export const compSession = () => part('LIVE COMP', async (ok) => {
  const x = await start(2), before = x.plane(), { counts, planes } = series(x, 5);
  const merged = x.put.map(middle), want = merged[0].map((_, k) => Math.max(...merged.map((r) => r[k]))), last = merged.at(-1), used = x.pl.stand_ins_in_use();
  ok(counts.every((v, k) => k === 0 || v >= counts[k - 1]) && new Set(counts).size >= 3 && counts.at(-1) >= 2, `the count on the screen grows: ${counts}`);
  const pictures = x.shown.filter(Boolean);
  ok(pictures.length >= 2 && new Set(planes.map((p) => p.sum)).size >= 2 && pictures.every((p, k) => k === 0 || lit(middle(p)) > lit(middle(pictures[k - 1]))), `and the picture shown with it: ${pictures.length} pictures, ${pictures.map((p) => lit(middle(p)))} columns lit, ${planes.map((p) => p.sum)}`);
  ok(x.files().length === 1 && x.main().every((v) => v === 0), `one file, TAKE_MAIN in state 0 with nothing pending: ${x.files()} ${x.main()}`);
  const f = x.file();
  ok(merged.length >= 4 && most(f.middle, want) <= NOISE, `the file has the brightest of the ${merged.length} frames: at most ${most(f.middle, want)} off`);
  ok(lit(f.middle) > 1.3 * lit(last) && lit(f.middle) < 0.95 * f.middle.length && lit(f.dark) === 0, `the window's trail over the dark: ${lit(f.middle)} of ${f.middle.length} columns lit, ${lit(last)} in the last frame; above it ${lit(f.dark)}`);
  ok(x.noise.every((n) => n?.iso > 0) && new Set(x.noise.map((n) => n?.seed)).size === merged.length, `each frame has the sensor's noise, of its own: ${JSON.stringify(x.noise)}`);
  ok(x.spans.every(([a, b], k) => Math.abs(b - a - FRAME_MS) < 1e-3 && (k === 0 || a === x.spans[k - 1][1])), `the frames are of ${FRAME_MS} ms, one after the other: ${JSON.stringify(x.spans)}`);
  ok(x.shown.at(-1) === null && x.s.live_frame === null && x.plane().sum !== planes.at(-1).sum && before.sum !== planes.at(-1).sum, 'after the picture the live view is back');
  ok(['S-LIVECOMP', 'A-LIVECOMP-1', 'S-LIVEEXP', 'A-LIVEEXP-1', 'S-DSPENG', 'H-DSPINIT', 'A-RAWSCENE-1'].every((n) => used.includes(n)), `the stand-ins in use: ${used.filter((n) => /LIVE|DSP|RAW/.test(n))}`);
  // stopped while its second frame is open: nothing is merged, and TAKE_MAIN's reply says so
  x.tap(); x.idle(3000); x.tap(); x.idle(100); x.tap(); x.idle(5000);
  ok(x.files().length === 1 && x.main().every((v) => v === 0) && x.ca.takepic_live === null, `a series stopped before a second frame: no picture: ${x.files()} ${x.main()}`);
  close(x);
  const c = await start(2, { x_mutant: 'livecomp-last' });
  series(c, 5);
  const frames = c.put.map(middle), g = c.file();
  const all = frames[0].map((_, k) => Math.max(...frames.map((r) => r[k])));
  ok(Math.abs(lit(g.middle) - lit(frames.at(-1))) <= 2 && most(g.middle, all) > 3 * NOISE, `control: with the new frame alone the file has no trail: ${lit(g.middle)} columns lit, ${lit(frames.at(-1))} in the last frame, ${lit(all)} in all; ${most(g.middle, all)} off the brightest`);
  close(c);
});

// MODE_COMPOSITE_TIME's value: the frame's time in ms, 1000 x 2^(-value / 256) as TAKE_MAIN's request has it
const STEPS = [[170, 625], [85, 769], [-170, 1600]];
export const stepSession = () => part('LIVE COMP by other frame times', async (ok) => {
  const x = await start(2);
  for (const [n, [value, ms]] of STEPS.entries()) {
    const hooks = x.s.constructor.SET_HOOKS;
    x.s.constructor.SET_HOOKS = 20000;
    try { x.s.step(`SET:${settingNames(MODEL).id('MODE_COMPOSITE_TIME')}=${value & 0xFFFF}`); } finally { x.s.constructor.SET_HOOKS = hooks; }
    x.ca.pump(); x.idle(300);
    x.spans.length = 0;
    let stop = null;
    const times = [];
    try {
      x.tap(); x.idle(4000); x.tap();
      for (const end = x.lab.lab_time() + 4.5 * ms * 1e6; x.lab.lab_time() < end;) { x.idle(100); const t = x.texts().find((v) => /^\d\d:\d\d\.\d$/.test(v)); if (t && t !== times.at(-1)) times.push(t); }
      x.tap(); x.idle(5000);
    } catch (e) { stop = e.message; }
    ok(stop === null && x.files().length === n + 1 && x.main().every((v) => v === 0), `${ms} ms: one file, TAKE_MAIN in state 0: ${x.files()} ${x.main()} ${stop?.slice(0, 300)}`);
    if (stop !== null) break;
    ok(x.spans.length >= 4 && x.spans.every(([a, b], k) => Math.abs(b - a - ms) < 1e-3 && (k === 0 || a === x.spans[k - 1][1])), `the frames are of ${ms} ms, one after the other: ${JSON.stringify(x.spans)}`);
    ok(times.length >= 4 && times.every((t) => /\.[05]$/.test(t)), `the running time goes on by half seconds: ${times}`);
  }
  close(x);
});

export const timeSession = () => part('LIVE TIME', async (ok) => {
  const x = await start(1), count = () => +(x.texts().find((v) => COUNT.test(v))?.match(COUNT)[1] ?? -1), counts = [], planes = [];
  const at = x.lab.lab_time() / 1e6; x.tap(); x.idle(1000);
  counts.push(count()); planes.push(x.plane());
  for (let k = 0; k < 2; k++) { x.key('s1', 'down'); x.idle(800); x.key('s1', 'up'); x.idle(700); counts.push(count()); planes.push(x.plane()); }
  const open_ms = x.lab.lab_time() / 1e6 - at;
  x.tap(); x.idle(open_ms + 6000);
  ok(counts.join() === '0,1,2', `each half press reads the exposure out: the count on the screen ${counts}`);
  const pictures = x.shown.filter(Boolean), light = (p) => middle(p).reduce((s, v) => s + v, 0);
  ok(pictures.length === 3 && pictures.every((p, k) => k === 0 || light(p) > light(pictures[k - 1])) && planes[1].sum !== planes[0].sum && planes[2].light > planes[1].light, `and updates the picture on it, brighter each time: ${pictures.map(light)}, ${planes.map((p) => p.light)}`);
  ok(x.files().length === 1 && x.main().every((v) => v === 0), `one file, TAKE_MAIN in state 0 with nothing pending: ${x.files()} ${x.main()}`);
  const f = x.file(), rows = x.put.map(middle), total = x.spans.at(-1)[1] - x.spans[0][0];
  const sum = (list) => list[0].map((_, k) => Math.min(255, 255 * list.reduce((s, r) => s + (r[k] / 255) ** 2.2, 0) ** (1 / 2.2)));
  // (the last press of S2 has S1 down before it: a third readout, then the end's)
  ok(rows.length === 4 && x.spans.every(([a, b], k) => b > a && (k === 0 || a === x.spans[k - 1][1])) && Math.abs(total - f.ms) < 0.15 * f.ms, `four frames, one after the other, over the file's time: ${JSON.stringify(x.spans)}, ${total} ms, ${f.ms} ms`);
  ok(most(f.middle, sum(rows)) <= NOISE, `the file has the light of all four: at most ${most(f.middle, sum(rows)).toFixed(1)} off`);
  ok(rows.every((_, k) => most(f.middle, sum(rows.filter((r, i) => i !== k))) > NOISE), `control: without one of them it is off by ${rows.map((_, k) => most(f.middle, sum(rows.filter((r, i) => i !== k))).toFixed(0))}`);
  const used = x.pl.stand_ins_in_use();
  ok(['S-LIVEEXP', 'A-LIVEEXP-1', 'S-DARKSUB', 'S-IMGPIPE'].every((n) => used.includes(n)) && !used.includes('S-LIVECOMP'), `the stand-ins in use: ${used.filter((n) => /LIVE|DARK|IMGPIPE/.test(n))}`);
  close(x);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: compUnits, rules: compRules, comp: compSession, steps: stepSession, time: timeSession }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_livecomp.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`LIVE COMP and LIVE TIME on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
