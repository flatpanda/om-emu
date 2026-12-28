// LIVE COMP and LIVE TIME with readouts, in the mode dial's B (src/lab/take.mjs STILL.live, STILL.comp; src/lab/camapp.mjs
// takepic_live_*; src/lab/dspeng.mjs S-LIVECOMP; src/lab/rec.mjs live_*; docs/hle-gaps/4.3.md 4.3.107): the camera takes
// frames while the exposure is open and makes one picture of them, shown as it grows
//   compUnits   (firmware-free) job 2's merge of packed Bayer frames (rawscene.mjs mergeRaw; docs/hle-gaps/4.3.md 4.3.119): the
//               sum of two frames' light, its limits and the frames' black levels; a later merge's test of the neighbours,
//               also at the edges, with a control without it; the second buffers and the four levels (mergeSecond); and the
//               job's parameters in the window as its setter leaves them (mergeWindow), with refusals
//   compRules   (the blocks of E143, E146 and E147) facts-system.mjs dspJob2, with controls on changed copies of E143's
//   compSession LIVE COMP at the composite time 1/2 s, a lit window that moves over a dark scene: frames of half that time;
//               the count on the screen grows, and with it the picture shown; one file, whose every place has the brightest
//               two neighbouring frames' light together (the trail), from the DSP's merges; the live view is back after
//               it, and the release's capture has the file's time. Then a series stopped in its first frames: no picture, as
//               TAKE_MAIN's own status says. The control, the mutant livecomp-last: the merge gives the new frame alone, and the file has no trail
//   stillSession a scene that stands still has the brightness of one exposure of the composite time; the control, the mutant
//               livecomp-whole (each frame has the whole time): twice the light
//   stepSession the frame times that are no whole half seconds (MODE_COMPOSITE_TIME's 0.6, 0.8 and 1.6 s): a file each, of
//               frames of half that time one after the other, and the running time on the screen by half seconds all the same
//   timeSession LIVE TIME with two half presses, and the end's own readout: each reads the exposure out, the count on the
//               screen goes on and the picture shown grows brighter; the frames' times follow one another over the whole
//               exposure; the file has the light of all of them. The control: without any one of them it is not the file's
//   node emu/test/test_livecomp.mjs [units|rules|comp|still|steps|time]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { mergeRaw, mergeSecond, secondOf } from '../src/lab/rawscene.mjs';
import { DspLab, mergeWindow } from '../src/lab/dspeng.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { settingNames } from '../host/setnames.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';
import * as SC from '../src/lab/scene.mjs';
import { open } from './test_takeproxy.mjs';
import { notRun } from './testrun.mjs';

const EXPOSURE_TIME = 0x829A, COUNT = /^(\d+)\/\d+$/, COMP_MS = 500, FRAME_MS = COMP_MS / 2, NOISE = 14;   // (NOISE: the scene's own at this ISO, in the dark)
// (the test's own light: a dark room with a lit window, moving 0.3 m/s past the lens)
const SCENE = { liveview: true, preset: 'window', ev: 2, layer: { index: 0, speed: 0.3 } };
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

export function compUnits() {
  const t = tester(), { ok } = t, [W, H] = [20, 9], B = [0x1000100, 0x1000100], BLACKS = [B, B];
  // a packed frame of a value at each place, and its values back
  const packed = (f, w = W, h = H) => { const b = new Uint8Array(w / 10 * 16 * h), r = new Uint16Array(w); for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) r[x] = f(x, y); packRow(r, b, y * w / 10 * 16); } return b; };
  const back = (b, w = W) => Array.from({ length: b.length / (w / 10 * 16) }, (_, y) => { const r = new Uint16Array(w); unpackRow(b.subarray(y * w / 10 * 16, (y + 1) * w / 10 * 16), r); return [...r]; });
  const all = (rows, f) => rows.every((r, y) => r.every((v, x) => v === f(x, y)));
  // the first merge: the light of both; the second one: 256 is the black level
  const first = (p, q, blacks = BLACKS) => back(mergeRaw({ before: packed(p), now: packed(q), blacks, width: W }));
  ok(all(first((x) => 300 + x, (x, y) => 256 + 10 * y), (x, y) => 300 + x + 10 * y), 'the first merge: the sum of the two frames\' light');
  ok(all(first(() => 2200, () => 2151), () => 4095) && all(first(() => 2200, () => 2150), () => 4094) && all(first(() => 250, () => 255), () => 249) && all(first(() => 0, () => 0), () => 0), 'it stops at 4095, and at 0');
  ok(all(first(() => 350, () => 462, [[0xFA00FA, 0xFA00FA], [0x1060106, 0x1060106]]), () => 256 + 100 + 200), 'frames of the black levels 250 and 262: 256 and their light');
  // (the lines' padding is 0 in both frames, and its sum -256: held at 0 in both passes, which the assumption names)
  const under = mergeSecond({ before: new Uint16Array(192), now: new Uint16Array(192), blacks: BLACKS, width: 32 });
  ok(under.out.every((v) => v === 0) && under.levels.join() === '0,0,0,0' && /a sum under 0 .* is held at 0/.test(STAND_INS['A-LIVECOMP-2']), `a sum under 0 is held at 0, in the second buffers too, by A-LIVECOMP-2: ${under.levels}`);
  const own = [[250, 251], [252, 253]], words = own.map(([a, b]) => (b << 16 | a) >>> 0);
  ok(all(first((x, y) => own[y & 1][x & 1] + 10, (x, y) => own[y & 1][x & 1] + 20, [words, words]), () => 286), 'a black level for each site, by the row and the column');
  // later merges, on a picture so far of 344: the frames give 344, and 400 more at the places of a list
  const later = (list, { w = W, h = H, near = true, more = 400, sofar = 344 } = {}) => {
    const at = new Set(list.map(([x, y]) => y * w + x));
    const out = back(mergeRaw({ before: packed(() => 300, w, h), now: packed((x, y) => (at.has(y * w + x) ? 300 + more : 300), w, h), sofar: packed(() => sofar, w, h), blacks: BLACKS, width: w, near }), w);
    return { taken: out.flatMap((r, y) => r.flatMap((v, x) => (v === 344 + more ? [y * w + x] : []))), rest: out.flat().filter((v) => v !== 344 + more), places: [...at].sort((a, b) => a - b) };
  };
  const whole = (r) => r.taken.join() === r.places.join() && r.rest.every((v) => v === 344), none = (r) => r.taken.length === 0 && r.rest.every((v) => v === 344);
  const patch = Array.from({ length: 9 }, (_, k) => [8 + k % 3, 3 + (k / 3 | 0)]);
  ok(whole(later(patch)) && whole(later(patch.slice(0, 4))), 'a patch of 9 brighter pixels, and one of 4, are taken over');
  ok(none(later(patch.slice(0, 1))) && none(later(patch.slice(0, 3))), 'one alone and 3 together are left out');
  ok(whole(later(patch.slice(0, 1), { near: false })) && whole(later(patch.slice(0, 3), { near: false })), 'control: without the test of the neighbours they are taken over');
  ok(none(later([[4, 4], [9, 4], [14, 4], [4, 0], [9, 0], [14, 0]])) && whole(later([[4, 4], [6, 4], [4, 6], [6, 6]])) && none(later([[4, 4], [7, 4], [4, 7], [7, 7]])), 'the neighbours are those 2 places away at the most, of any colour');
  ok(none(later(patch, { more: -100 })) && none(later([], {})), 'what is darker, or as bright, stays as it was');
  // past the edges the places inside count again (4.6.41, by the program's runs): one at a corner four times, one in
  // the edge row alone twice
  const corner = (w, h) => [[[0, 0], [1, 0], [0, 1]], [[w - 1, h - 1], [w - 2, h - 1], [w - 1, h - 2]], [[w - 1, 0], [w - 2, 0], [w - 1, 1]]];
  ok(corner(W, H).every((l) => whole(later(l)) && whole(later(l.slice(0, 1)))) && [[2, 0], [W - 3, 0], [2, H - 1]].every((p) => none(later([p]))), 'three pixels at a corner are taken over, and one there; one in the third column of an edge is not');
  ok(whole(later([[1, 4], [1, 6]])) && none(later([[0, 4], [0, 9]])) && whole(later([[W - 1, 4], [W - 1, 5]])) && none(later([[W - 3, 4], [W - 3, 5]])), 'two in the second column, or in the last one, count twice each');
  ok(corner(5360, 6).every((l) => whole(later(l, { w: 5360, h: 6 }))), 'the same on a line of 5360 pixels, its last one the pixel 5359');
  ok(/S-LIVECOMP: frames of 288, 32 bytes/.test(thrown(() => mergeRaw({ before: new Uint8Array(288), now: new Uint8Array(32), blacks: BLACKS, width: W }))), 'frames of two sizes: refused');
  // the second buffers: 16 bits, 16 times the scale; the levels' shift comes after the sum over 16 of a site's values
  const S = 32, R = 6, second = secondOf([0x1000100, 0x1000100], S, R), flat = mergeSecond({ before: second.slice(), now: second.slice(), blacks: BLACKS, width: S });
  ok(second.every((v) => v === 4096) && flat.out.every((v) => v === 4096) && flat.levels.join() === '1024,1024,1024,1024', `the black alone: ${flat.out[0]}, the levels ${flat.levels}`);
  const uneven = mergeSecond({ before: second.slice(), now: Uint16Array.from(second, (_, i) => (i & 2 ? 4103 : 4097)), blacks: BLACKS, width: S });
  ok(uneven.levels.join() === '1025,1025,1025,1025', `values of 4097 and 4103: the levels ${uneven.levels}, want 1025 (each value's shift alone would give 1024)`);
  const up = mergeSecond({ before: second.slice(), now: Uint16Array.from(second, (v, i) => (i === 40 ? 0x7000 : v)), sofar: second.slice(), blacks: BLACKS, width: S });
  ok(up.out[40] === 0x7000 && up.out.filter((v) => v !== 4096).length === 1, 'and no test of the neighbours');
  // the window as the setter leaves it
  const w = new Uint8Array(0x4000), v = new DataView(w.buffer);
  [0x5BFCB800, 0x6800B700, 0x5DFD6280, 0x6803B680, 0, 0, 0x5FFE0D00, 0x6806B600].forEach((x, k) => v.setUint32(0x5E0 + 4 * k, x, true));
  [[44, 5360], [46, 5280], [48, 5360], [50, 5280], [52, 3912], [54, 12]].forEach(([o, x]) => v.setUint16(0x5E0 + o, x, true));
  [56, 60, 64, 68].forEach((o, k) => v.setUint32(0x5E0 + o, 0x1000100 + k, true));
  const j = mergeWindow(w);
  ok(JSON.stringify(j) === JSON.stringify({ frames: [0x5BFCB800, 0x5DFD6280, 0], second: [0x6800B700, 0x6803B680, 0, 0x6806B600], target: 0x5FFE0D00, mode: 0, stride: 5360, stride2: 5280, width: 5360, width2: 5280, height: 3912, rows2: 12,
    black: [[0x1000100, 0x1000101], [0x1000102, 0x1000103]], no_test: 0 }), `the job's window: ${JSON.stringify(j)}`);
  const refused = (o, x) => { const b = w.slice(); b[o] = x; return thrown(() => DspLab.prototype.comp_output.call({ lab: { sim: { m: { devices: { bus: { span: () => false } } } } }, opts: {} }, 4, mergeWindow(b))); };
  ok(/without the test of the neighbours \(the byte 1 at \+0x631\), is not modelled/.test(refused(0x631, 1)) && /merge of kind 2/.test(refused(0x608, 1)) && /is not the form read/.test(refused(0x616, 11)) && /are not in the bus's memory/.test(refused(0x631, 0)),
    `a merge without the test, of the other kind, of another form: refused by name: ${[[0x631, 1], [0x608, 1], [0x616, 11], [0x631, 0]].map(([o, x]) => refused(o, x).slice(0, 160)).join(' | ')}`);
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
  // the frames put in, the parts of the exposure they are of, the pictures shown (null: the live view back), and of each
  // merge of LIVE COMP's how many frames were in (it is of the last two)
  x.put = []; x.spans = []; x.shown = []; x.noise = []; x.merged = [];
  const fill = rec.live_fill, span = s.scene_span, show = s.scene_liveexp, merge = ca.takepic_live_merged;
  ca.takepic_live_merged = function takepic_live_merged(job) { x.merged.push(x.put.length); return merge.call(this, job); };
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
// rows of luminance added as light, and the brighter of rows at each place
const added = (list) => list[0].map((_, k) => Math.min(255, 255 * list.reduce((s, r) => s + (r[k] / 255) ** 2.2, 0) ** (1 / 2.2)));
const brighter = (list) => list[0].map((_, k) => Math.max(...list.map((r) => r[k])));
// LIVE COMP's picture of its frames: the brightest of each two neighbours' light together, at the merges asked for, up to
// the last one of an even frame: TAKE_MAIN shows and keeps no other (0x503ac6bb), so the file has whole composite times
const merges = (frames, at) => brighter(at.slice(0, 1 + at.findLastIndex((n) => n % 2 === 0)).map((n) => added(frames.slice(n - 2, n))));
const most = (a, b) => a.reduce((m, v, k) => Math.max(m, Math.abs(v - b[k])), 0);
const close = (x) => { try { x?.pl.close_session(); } catch { /* the session has stopped */ } };
const part = async (what, run) => { const t = tester(); try { await run(t.ok); } catch (e) { t.ok(false, `${what}: ${String(e?.stack ?? e).slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };

// the preparation, then a series of n frames and its end: the count and the screen while it is open
const series = (x, n) => {
  const counts = [], planes = [];
  x.tap(); x.idle(3000); x.tap();
  for (let k = 0; k < n; k++) { x.idle(COMP_MS); counts.push(+x.texts().join('|').match(/(?:^|\|)(\d+)\|x\|/)?.[1]); planes.push(x.plane()); }
  x.tap(); x.idle(5000);
  return { counts, planes };
};
export const compSession = () => part('LIVE COMP', async (ok) => {
  const x = await start(2), before = x.plane(), { counts, planes } = series(x, 5);
  const merged = x.put.map(middle), want = merges(merged, x.merged), last = merged.at(-1), used = x.pl.stand_ins_in_use();
  ok(counts.every((v, k) => k === 0 || v >= counts[k - 1]) && new Set(counts).size >= 3 && counts.at(-1) >= 2, `the count on the screen grows: ${counts}`);
  const pictures = x.shown.filter(Boolean);
  ok(pictures.length >= 2 && new Set(planes.map((p) => p.sum)).size >= 2 && pictures.every((p, k) => k === 0 || lit(middle(p)) > lit(middle(pictures[k - 1]))), `and the picture shown with it: ${pictures.length} pictures, ${pictures.map((p) => lit(middle(p)))} columns lit, ${planes.map((p) => p.sum)}`);
  ok(x.files().length === 1 && x.main().every((v) => v === 0), `one file, TAKE_MAIN in state 0 with nothing pending: ${x.files()} ${x.main()}`);
  const evens = x.merged.filter((n) => n % 2 === 0).length;
  ok(pictures.length === evens, `each second merge is shown, once in ${COMP_MS} ms: ${pictures.length} pictures, ${evens} merges of an even frame`);
  const f = x.file();
  ok(x.merged.length === merged.length - 1 && x.merged.every((n, k) => n === k + 2), `each frame from the second on is merged with the one before it: ${x.merged} of ${merged.length}`);
  ok(merged.length >= 4 && most(f.middle, want) <= NOISE, `the file has the brightest two neighbours together of the ${merged.length} frames, to the last even one: at most ${most(f.middle, want)} off`);
  // (the window covers more columns in each frame as it moves: 46 and 34, or 45 and 35 a start of two frames later, as E147's
  // with the eye sensor's own driver)
  ok(lit(f.middle) > 1.25 * lit(last) && lit(f.middle) < 0.95 * f.middle.length && lit(f.dark) === 0, `the window's trail over the dark: ${lit(f.middle)} of ${f.middle.length} columns lit, ${lit(last)} in the last frame; above it ${lit(f.dark)}`);
  ok(x.noise.every((n) => n?.iso > 0) && new Set(x.noise.map((n) => n?.seed)).size === merged.length, `each frame has the sensor's noise, of its own: ${JSON.stringify(x.noise)}`);
  ok(x.spans.every(([a, b], k) => Math.abs(b - a - FRAME_MS) < 1e-3 && (k === 0 || a === x.spans[k - 1][1])), `the frames are of ${FRAME_MS} ms, one after the other: ${JSON.stringify(x.spans)}`);
  ok(x.shown.at(-1) === null && x.s.live_frame === null && x.plane().sum !== planes.at(-1).sum && before.sum !== planes.at(-1).sum, 'after the picture the live view is back');
  ok(['S-LIVECOMP', 'A-LIVECOMP-2', 'S-LIVEEXP', 'A-LIVEEXP-1', 'S-DSPENG', 'H-DSPINIT', 'A-RAWSCENE-1'].every((n) => used.includes(n)), `the stand-ins in use: ${used.filter((n) => /LIVE|DSP|RAW/.test(n))}`);
  // the release's capture, which the Scene panel lists and playback's still information is made from: the file's time
  const capture = x.ca.views.get(x.ca.images.at(-1).release)?.capture;
  ok(capture?.shutter_s === COMP_MS / 1000 && f.ms === COMP_MS && x.s.scene.captures.at(-1).shutter_s === COMP_MS / 1000, `the capture has the composite time, as the file: ${JSON.stringify(capture)}, the file ${f.ms} ms`);
  // stopped while its second frame is open: nothing is merged, and TAKE_MAIN's reply says so
  x.tap(); x.idle(3000); x.key('s1', 'down'); x.idle(500);
  for (let k = 0; k < 2; k++) { x.key('s2', 'down'); x.idle(100); x.key('s2', 'up'); x.idle(50); }
  x.key('s1', 'up'); x.idle(5000);
  ok(x.files().length === 1 && x.main().every((v) => v === 0) && x.ca.takepic_live === null, `a series stopped before a second frame: no picture: ${x.files()} ${x.main()}`);
  close(x);
  const c = await start(2, { x_mutant: 'livecomp-last' });
  series(c, 5);
  const frames = c.put.map(middle), g = c.file();
  const all = merges(frames, c.merged);
  ok(Math.abs(lit(g.middle) - lit(frames.at(-1))) <= 2 && most(g.middle, all) > 3 * NOISE, `control: with the new frame alone the file has no trail: ${lit(g.middle)} columns lit, ${lit(frames.at(-1))} in the last frame, ${lit(all)} in all; ${most(g.middle, all)} off the brightest`);
  close(c);
});

// A scene that stands still: as bright in the file as the same scene exposed once for the composite time at the camera's
// aperture and ISO, drawn without noise. The control: with frames of the whole composite time it has twice the light
export const stillSession = () => part('LIVE COMP of a still scene', async (ok) => {
  for (const mutant of [null, 'livecomp-whole']) {
    const x = await start(2, mutant ? { x_mutant: mutant } : {});
    x.s.scene_input({ liveview: true, preset: 'grey', ev: 4 }); x.idle(300);
    const span = x.s.scene_span;
    let camera = null;
    x.s.scene_span = function scene_span(...a) { camera = a[2]; return span.apply(this, a); };
    series(x, 6);
    const f = x.file(), level = (row) => row.reduce((s, v) => s + v, 0) / row.length, n = x.put.length, frames = x.spans.map(([a, b]) => b - a);
    const once = middle(x.s.picture_frame(SC.rawView(span.call(x.s, 0, COMP_MS * 1e6, camera, 1)).view, [x.put[0][0], x.put[0][1]]));
    const stops = 2.2 * Math.log2(level(f.middle) / level(once)), said = `${n} frames of ${frames[0]} ms, the level ${level(f.middle).toFixed(2)}, one exposure's ${level(once).toFixed(2)}: ${stops.toFixed(3)} stops`;
    if (mutant) ok(Math.abs(stops - 1) < 0.1, `control: frames of the whole composite time: twice the light: ${said}`);
    else ok(n >= 8 && Math.abs(stops) < 0.05, `a still scene is as bright as in one exposure of ${COMP_MS} ms: ${said}`);
    close(x);
  }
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
    ok(x.spans.length >= 4 && x.spans.every(([a, b], k) => Math.abs(b - a - ms / 2) < 1e-3 && (k === 0 || a === x.spans[k - 1][1])), `the frames are of ${ms / 2} ms, one after the other: ${JSON.stringify(x.spans)}`);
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
  // (the last press of S2 has S1 down before it: a third readout, then the end's)
  ok(rows.length === 4 && x.spans.every(([a, b], k) => b > a && (k === 0 || a === x.spans[k - 1][1])) && Math.abs(total - f.ms) < 0.15 * f.ms, `four frames, one after the other, over the file's time: ${JSON.stringify(x.spans)}, ${total} ms, ${f.ms} ms`);
  ok(most(f.middle, added(rows)) <= NOISE, `the file has the light of all four: at most ${most(f.middle, added(rows)).toFixed(1)} off`);
  ok(rows.every((_, k) => most(f.middle, added(rows.filter((r, i) => i !== k))) > NOISE), `control: without one of them it is off by ${rows.map((_, k) => most(f.middle, added(rows.filter((r, i) => i !== k))).toFixed(0))}`);
  const used = x.pl.stand_ins_in_use();
  ok(['S-LIVEEXP', 'A-LIVEEXP-1', 'S-DARKSUB', 'S-IMGPIPE'].every((n) => used.includes(n)) && !used.includes('S-LIVECOMP'), `the stand-ins in use: ${used.filter((n) => /LIVE|DARK|IMGPIPE/.test(n))}`);
  close(x);
});

export { start as compStart };          // (test_ndsp.mjs's sessions)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: compUnits, rules: compRules, comp: compSession, still: stillSession, steps: stepSession, time: timeSession }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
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
