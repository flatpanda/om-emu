// Live GND's still on E146 and E147 (src/lab/gndsum.mjs S-GNDSUM; src/lab/take.mjs nd_request, gnd_frame, gnd_handed,
// iseq_cam; src/lab/dspeng.mjs gnd_hooks; docs/hle-gaps/4.3.md 4.3.106): the camera takes 2, 4 or 8 frames and ISEQ's tasks
// have the DSP make one Bayer frame of them behind a graduated filter (jobs 19 and 18), from which the picture is developed
//   gndUnits    (firmware-free) the two jobs' windows; the filter's gain far from its line, on it and between; the sum of
//               frames behind a filter as a packed Bayer frame (rawscene.mjs gainedRaw), with controls; the bus's pool
//   gndRules    (the blocks of E143, E146 and E147) facts-system.mjs dspJob18, dspJob19 and liveGnd, none on E143, with
//               controls on a changed copy; the board's gnd_pool against the pool's construction
//   gndSession  a grey scene, one picture without the filter, then Live GND by the function key: GND8 soft, GND2 hard
//               and GND4 medium turned by the dial and moved. Each file against the first: as bright on the clear side, darker by
//               the filter's stops on the other, half of them along the line, which lies where the live view draws it
//               (4.2.19), and the change as wide as the type says; the maker note, the exposure times and the stand-ins
//   gndControls the mutants gndsum-flat (a filter of gain 1: nothing is darker), gndsum-hang (a run without an end) and
//               gndsum-refused (the driver takes no request): TAKE_MAIN ends the shot all the same, and it is refused by name
//   node emu/test/test_livegnd.mjs [units|rules|session|controls]...     (OM_EMU_MODEL=E146 or E147 for the last two)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { sceneRaw, gainedRaw, COMMON_BLACK } from '../src/lab/rawscene.mjs';
import { GAIN_ONE, COEF_ONE, compWindow, blendWindow, filterGain } from '../src/lab/gndsum.mjs';
import { unpackRow } from '../src/dev/imgraw.mjs';
import { busRanges } from '../src/dev/bus.mjs';
import { settingNames } from '../host/setnames.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { open } from './test_takeproxy.mjs';
import { stackedImage } from './test_hdrshot.mjs';
import { notRun } from './testrun.mjs';

// the function key Live GND is assigned to (test_lvgnd.mjs): the key's setting, the body's value MODE_DIGITAL_GND, the button
const KEYS = { E146: [571, 2138, 'front1'], E147: [49, 2166, 'ael'] };
const HARD = 0, MEDIUM = 1, SOFT = 2, MAKER_NOTE = 0x927C, EXPOSURE_TIME = 0x829A, GAMMA = 2.2, STACKED_GND = 13;
const NAMES = ['S-GNDSUM', 'A-GNDSUM-1', 'A-GNDSUM-2', 'S-UHSCAP', 'H-ISEQ', 'H-DSPINIT', 'S-DSPLOAD', 'S-DSPENG', 'A-DSPENG-1', 'A-RAWSCENE-1'];
// (41216: the driver's status without memory for a request, which ISEQ_PROC logs)
const REFUSED = 41216, NO_PICTURE = /S-GNDSUM: TAKE_MAIN tells the application of Live GND's picture, the shot \d+, with no frame made of its frames by the DSP/;
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const near = (a, b, d) => Math.abs(a - b) <= d;

export function gndUnits() {
  const t = tester(), { ok } = t;
  // the windows, by the offsets their setters write
  const w = new Uint8Array(432), v = new DataView(w.buffer), u32 = (o, x) => v.setUint32(o, x, true), u16 = (o, ...x) => x.forEach((y, k) => v.setUint16(o + 2 * k, y, true));
  u32(0, 2); u32(4, 0xB8000000); u32(8, 0xB9FFEC00); u32(132, 0xD1FEFC00); u32(136, 5360); u32(140, 5208); u32(144, 1956); u32(148, 3912);
  u16(152, 1024, 1025, 1026, 1027); u16(160, 1, 2, 3, 4); u16(408, 7559, 15356, 15357, 8472); u32(416, 2 ** 28); u16(420, 2073, -200, 16000, -4841); u16(428, 1024);
  const j = compWindow(w), got = JSON.stringify(j);
  ok(got === JSON.stringify({ count: 2, target: 0xD1FEFC00, pitch: 5360, width: 5208, rows: [1956, 3912], clip: [7559, 15356, 15357, 8472], filter: { gain: 2 ** 28, width: 2073, a: -200, b: 16000, c: -4841 }, black: 1024,
    frames: [{ address: 0xB8000000, black: [1024, 1025, 1026, 1027] }, { address: 0xB9FFEC00, black: [1, 2, 3, 4] }] }), `job 19's window: ${got}`);
  u32(0, 33);
  ok(compWindow(w).frames === null, 'more frames than the window has places for: none read');
  const b = new Uint8Array(36), bv = new DataView(b.buffer);
  [1, 2, 3, 5360, 5208, 0, 1956].forEach((x, k) => bv.setUint32(4 * k, x, true)); [518, -9, 16384, -77].forEach((x, k) => bv.setInt16(28 + 2 * k, x, true));
  ok(JSON.stringify(blendWindow(b)) === JSON.stringify({ weak: 1, strong: 2, target: 3, pitch: 5360, width: 5208, rows: [0, 1956], filter: { width: 518, a: -9, b: 16384, c: -77 } }), `job 18's window: ${JSON.stringify(blendWindow(b))}`);
  // the gain: a level line at y = 100, dark above it
  const F = { gain: GAIN_ONE / 8, width: 40, a: 0, b: COEF_ONE, c: -200 }, g = filterGain(F), rows = Array.from({ length: 201 }, (_, y) => g(7, y));
  ok(g(0, 0) === 1 / 8 && g(0, 40) === 1 / 8 && g(0, 160) === 1 && g(0, 200) === 1 && g(5, 100) === g(500, 100), `far above ${g(0, 0)}, far below ${g(0, 200)}`);
  ok(rows.every((x, y) => y === 0 || x >= rows[y - 1]) && near(g(0, 100), (1 + 1 / 8) / 2, 1e-12), `it never falls, and is half way where d is 0: ${g(0, 100)}`);
  const across = (f) => { const h = filterGain(f), at = (s) => Array.from({ length: 401 }, (_, y) => (h(0, y) - 1 / 8) / (7 / 8)).findIndex((x) => x >= s); return at(0.9) - at(0.1); };
  ok(near(across({ ...F, width: 80, c: -400 }) / across(F), 2, 0.1), `twice the width: ${across({ ...F, width: 80, c: -400 })}, ${across(F)}`);
  const turned = filterGain({ ...F, a: -COEF_ONE / 2, b: COEF_ONE * Math.sqrt(3) / 2, c: 0 });
  ok(near(turned(100 * Math.sqrt(3), 100), turned(0, 0), 1e-9) && turned(100, 0) < turned(0, 100), 'turned: the same along a line that falls to the right by 30 degrees, darker above it');
  // the sum (test_livend.mjs's frame: 60 x 44 pixels for a picture of 8 x 6, 24 x 18 quads from the quad (3, 2))
  const G = { stride: 60, width: 60, height: 44, crop: [48, 36] }, P = { black: 256, white: 4000, wb: [256, 128, 128, 192] }, BYTES = 96;
  const grey = (l) => [8, 6, Array.from({ length: 6 }, () => Uint8Array.from(Array.from({ length: 16 }, (_, i) => (i & 1 ? 128 : l))))];
  const at = (d, x, y) => { const r = new Uint16Array(60); unpackRow(d.subarray(y * BYTES, (y + 1) * BYTES), r); return r[x]; };
  const one = sceneRaw(grey(100), G, P), same = (p, q) => p.length === q.length && p.every((x, i) => x === q[i]), asked = [];
  ok(same(gainedRaw(1, () => grey(100), G, P, () => 1), one) && same(gainedRaw(4, (k) => { asked.push(k); return grey(100); }, G, P, () => 1 / 4), one) && asked.join() === '0,1,2,3', `one frame at 1 and four at a quarter: the frame; asked for ${asked}`);
  const all = gainedRaw(4, () => grey(100), G, P, (x, y) => (y < 20 ? 1 / 4 : 1)), light = at(one, 6, 4) - 256;
  ok(at(all, 6, 4) === 256 + light && at(all, 6, 34) === 256 + 4 * light && at(all, 4, 4) === 256, `four frames, a quarter above: ${at(all, 6, 4)} and ${at(all, 6, 34)}, one ${at(one, 6, 4)}, around them ${at(all, 4, 4)}`);
  ok(at(gainedRaw(4, () => grey(240), G, P, () => 1), 7, 4) === 4095, 'cut at the full scale');
  let threw = '';
  try { gainedRaw(2, (k) => (k ? [4, 6, grey(1)[2]] : grey(1)), G, P, () => 1); } catch (e) { threw = e.message; }
  ok(/S-GNDSUM: the frame 1 is 4 x 6, the first 8 x 6/.test(threw), `a frame of another size: ${threw}`);
  const pool = [0x75FBB400, 0x79FBB400], ranges = busRanges(0x20000000, { gnd_pool: pool });
  ok(ranges.some(([lo, hi]) => lo === 0x75FBB000 && hi === 0x79FBC000) && !busRanges(0x20000000).some(([, , n]) => n === 'Live GND pool'), 'the bus has the pool in whole pages, and only where the board gives it');
  return { checks: t.checks, bad: t.bad };
}

export async function gndRules() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), path = await import('node:path');
  const { dspJob18, dspJob19, liveGnd } = await import('../src/fw/facts-system.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const hs = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? (v >>> 0).toString(16) : v)), thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
  // job 18, job 19, TAKE_MAIN's two functions' places (the 0x500 slot's end and the slot end), the pool's construction
  const WANT = { E143: null,
    E146: [{ at: 0x504220f7, load: 0x50422119, program: 0xa51b6680 }, { at: 0x50422140, load: 0x50422162, program: 0xa51bb680 }, 0x503aa7f6, 0x50512fe8],
    E147: [{ at: 0x504303cc, load: 0x504303ee, program: 0xa52b0600 }, { at: 0x50430415, load: 0x50430437, program: 0xa52b5600 }, 0x503b4a10, 0x5052216c] };
  for (const [m, want] of Object.entries(WANT)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`Live GND's rules on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), off = (a) => a - 0x50000000, pool = (m === MODEL ? BOARD : MODELS[m].board ?? {}).gnd_pool;
    if (!want) { ok(liveGnd(img) === undefined && dspJob18(img) === undefined && dspJob19(img) === undefined && !pool, `${m}: no Live GND: ${hs([liveGnd(img), dspJob18(img), dspJob19(img), pool])}`); continue; }
    const [j18, j19, plane, built] = want, dv = new DataView(img.buffer, img.byteOffset + off(built), 12);
    ok(hs(dspJob18(img)) === hs(j18) && hs(dspJob19(img)) === hs(j19), `${m}: the DSP driver's jobs 18 and 19 ${hs([dspJob18(img), dspJob19(img)])}`);
    ok(hs(liveGnd(img)) === hs({ state: 35, black: 224, list: 368 }), `${m}: TAKE_MAIN's DigitalGnd ${JSON.stringify(liveGnd(img))}`);
    ok(dv.getUint16(0) === 0xfccc && dv.getUint16(6) === 0xfccd && dv.getUint32(2, true) === pool?.[0] && dv.getUint32(8, true) === pool[1] - pool[0], `${m}: the board's gnd_pool ${hs(pool)}, the construction's ${hs([dv.getUint32(2, true), dv.getUint32(8, true)])}`);
    const none = img.slice(); none[off(plane)] ^= 1;
    ok(/liveGnd: the frame's black levels: 0 places/.test(thrown(() => liveGnd(none))), `control: ${m} with another function at the plane's end: ${thrown(() => liveGnd(none)).slice(0, 120)}`);
    const twice = img.slice(); twice.set(img.subarray(off(plane), off(plane) + 40), 0x1000);
    ok(/liveGnd: the frame's black levels: 2 places/.test(thrown(() => liveGnd(twice))), `control: ${m} with two of them`);
    const other = img.slice(); other.set(img.subarray(off(j19.at), off(j19.at) + 0x49), 0x1000);
    ok(/2 places/.test(thrown(() => dspJob19(other))), `control: ${m} with two functions of job 19: ${thrown(() => dspJob19(other)).slice(0, 120)}`);
  }
  return { checks: t.checks, bad: t.bad };
}

// a session on a grey scene with the function key assigned
async function start(extra = {}) {
  const x = await open(extra), { s, ca, idle, pl, lab } = x, names = settingNames(MODEL), [id, value, button] = KEYS[MODEL];
  const { PlaySession } = await import('../src/lab/play.mjs');
  pl.run_input({ type: 'scene', change: { preset: 'grey', liveview: true } }); ca.pump(); idle(300);
  x.set = (name, v) => { const hooks = PlaySession.SET_HOOKS; PlaySession.SET_HOOKS = 20000; try { s.step(`SET:${typeof name === 'number' ? name : names.id(name)}=${v}`); } finally { PlaySession.SET_HOOKS = hooks; } ca.pump(); idle(500); };
  x.key = (k, rest = 800) => { s.key(k, 'down'); ca.pump(); idle(120); s.key(k, 'up'); ca.pump(); idle(rest); };
  x.dial = (dial, detents) => { pl.run_input({ type: 'dial', id: dial, detents }); idle(300); };
  x.turn_on = () => { x.key('s1'); x.key(button, 1500); return lab.get(names.id('MODE_DIGITAL_GND')); };
  x.set(id, value);
  x.press = (ms = 0) => { try { x.release(400); if (ms) idle(ms); return null; } catch (e) { return e.message; } };
  x.gnd = () => s.cpu1.dsp.gnd_jobs;
  x.used = () => pl.stand_ins_in_use();
  // the line as the live view has it: {the centre in 60ths of half the picture, the angle in degrees}
  x.line = () => { const p = lab.sim.read(s.camapp.c3d.last.param, 4), s8 = (b) => (b << 24) >> 24; return { x: s8(p[0]), y: s8(p[1]), angle: p[2] | p[3] << 8 }; };
  x.picture = () => {
    const im = ca.images.at(-1), vol = openVolume((lba, n) => s.storage.card.read(lba, n)), file = vol.data(vol.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/')));
    const d = decodeJpeg(file), exif = readExif(file)?.exif, [n, m] = exif?.get(EXPOSURE_TIME) ?? [0, 1], { width: w, height: h } = d, luma = d.components[0].samples, stride = luma.length / (d.components[0].height ?? h);
    // the picture in cells of 1/64 of its width: each one's mean
    const cell = w >> 6, cw = Math.floor(w / cell), ch = Math.floor(h / cell), cells = Array.from({ length: ch }, (_, r) => Float64Array.from({ length: cw }, (_, c) => { let sum = 0; for (let y = r * cell; y < (r + 1) * cell; y += 8) for (let q = c * cell; q < (c + 1) * cell; q += 8) sum += luma[y * stride + q]; return sum / Math.ceil(cell / 8) ** 2; }));
    return { w, h, cell, cells, seconds: n / m, stacked: stackedImage(exif?.get(MAKER_NOTE) ?? []) };
  };
  return x;
}
// The filter by the two files alone: each cell's light against the plain picture's, in stops. {clear, dark: the ends;
// angle, x, y: the line of half the stops, its fall to the right in degrees and its distance from the picture's middle at the
// middle, in 60ths of half the height; across: from a tenth to nine tenths of the change of light, over the picture's height}
function measured(plain, p, n) {
  const stops = p.cells.map((r, y) => r.map((v, x) => GAMMA * Math.log2(v / plain.cells[y][x]))), flat = stops.flatMap((r) => [...r]).sort((a, b) => a - b), few = Math.ceil(flat.length / 50);
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, dark = mean(flat.slice(0, few)), clear = mean(flat.slice(-few));
  const cross = (x, level) => { for (let y = 1; y < stops.length; y++) { const a = stops[y - 1][x], b = stops[y][x]; if (a < level && b >= level) return y - 0.5 + (level - a) / (b - a); } return null; };
  const g = 2 ** -n, pts = [], wide = [], tenth = (s) => Math.log2(g + (1 - g) * s);
  for (let x = 2; x < stops[0].length - 2; x += 2) {
    const y = cross(x, -n / 2), lo = cross(x, tenth(0.1)), hi = cross(x, tenth(0.9));
    if (y !== null) pts.push([x + 0.5, y]);
    if (lo !== null && hi !== null) wide.push(hi - lo);
  }
  const mx = mean(pts.map((q) => q[0])), my = mean(pts.map((q) => q[1])), slope = pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  const cx = p.w / p.cell / 2, cy = p.h / p.cell / 2, angle = Math.atan(slope);
  return { dark, clear, angle: angle * 180 / Math.PI, middle: 60 * (my + slope * (cx - mx) - cy) / cy, across: wide.length ? mean(wide) * Math.cos(angle) / (p.h / p.cell) : null, slope };
}
const close = (x) => { try { x?.pl.close_session(); } catch { /* the session has stopped */ } };
const part = async (what, run) => { const t = tester(); try { await run(t.ok); } catch (e) { t.ok(false, `${what}: ${String(e?.stack ?? e).slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };

export const gndSession = () => part('Live GND', async (ok) => {
  const x = await start(), runs = () => x.lab.sim.m.devices.dspeng.runs, first = x.press(), plain = x.picture();
  const level = plain.cells.flatMap((r) => [...r]), mid = level.reduce((a, b) => a + b, 0) / level.length;
  ok(first === null && x.files().length === 1 && runs() === 0 && !x.gnd().length && !x.used().some((n) => /GNDSUM|NDSUM/.test(n)), `control: the filter off: one picture, no DSP run, none of the stand-ins: ${first?.slice(0, 300) ?? ''} ${runs()} ${x.used().filter((n) => /ND|DSP/.test(n))}`);
  ok(mid > 60 && mid < 200 && level.every((v) => near(v, mid, 3)), `control: its picture is an even grey: ${mid.toFixed(1)}`);
  ok(x.turn_on() === 1, 'the function key turns Live GND on');
  const widths = {};
  for (const [step, type, name, move] of [[3, SOFT, 'soft'], [1, HARD, 'hard'], [2, MEDIUM, 'medium', () => { x.dial('main', 4); x.key('up'); x.key('up'); x.key('right'); }]]) {
    const what = `GND${1 << step} ${name}`, files = x.files().length, captures = x.s.scene.captures.length, frames = x.take.uhs_frames;
    x.set('MODE_DIGITAL_GND_NUMBER', step); x.set('MODE_DIGITAL_GND_FILTER', type);
    x.key('s1');
    if (x.lab.get(settingNames(MODEL).id('MODE_DIGITAL_GND')) !== 1) x.turn_on();
    move?.();
    const line = x.line(), stop = x.press();
    ok(stop === null && x.main().every((v) => v === 0) && x.files().length === files + 1, `${what}: one file more, TAKE_MAIN in state 0 with nothing pending: ${stop?.slice(0, 600) ?? ''} ${x.main()} ${x.files()}`);
    if (stop !== null) break;
    const p = x.picture(), m = measured(plain, p, step), made = x.gnd().at(-1), said = JSON.stringify({ ...m, line });
    ok(x.take.uhs_frames - frames === 1 << step && x.s.scene.captures.length - captures === 1 << step && made.job.count === 1 << step && made.passes.length === 2 && made.blend, `${what}: ${x.take.uhs_frames - frames} frames, a composition of ${made.job.count}, two passes and the blend`);
    ok(p.stacked?.join() === `${STACKED_GND},${1 << step}`, `${what}: its StackedImage: ${p.stacked}, want ${STACKED_GND},${1 << step}`);
    ok(near(m.clear, 0, 0.1), `${what}: as bright as without it on the clear side: ${said}`);
    ok(near(m.dark, -step, 0.15), `${what}: darker by ${step} stops on the other: ${said}`);
    ok(near(m.angle, line.angle > 180 ? line.angle - 360 : line.angle, 1), `${what}: the line of half the stops falls to the right as the live view's: ${said}`);
    // (the live view's centre is a point of the line: its height at the picture's middle; 4 : 3)
    ok(near(m.middle, line.y - line.x * m.slope * 4 / 3, 1.5), `${what}: it goes through the live view's centre: ${said}`);
    widths[name] = m.across;
    const frame_s = x.s.scene.captures.at(-1).shutter_s;
    ok(near(Math.log2(p.seconds / ((1 << step) * frame_s)), 0, 0.1), `${what}: the file's time is the frames' together: ${p.seconds} s, ${1 << step} of ${frame_s} s`);
  }
  ok(near(widths.medium / widths.hard, 2, 0.2) && near(widths.soft / widths.medium, 2, 0.2), `soft is twice as wide as medium, medium as hard: ${JSON.stringify(widths)}`);
  ok(NAMES.every((n) => x.used().includes(n)), `the stand-ins in use: ${NAMES.filter((n) => !x.used().includes(n))} missing`);
  close(x);
});

export const gndControls = () => part('Live GND\'s controls', async (ok) => {
  const flat = await start({ x_mutant: 'gndsum-flat' });
  flat.press();
  const plain = flat.picture();
  flat.turn_on();
  const f = flat.press(), m = measured(plain, flat.picture(), 3);
  ok(f === null && flat.files().length === 2 && near(m.dark, 0, 0.1) && near(m.clear, 0, 0.1), `gndsum-flat: a file with no filter in it: ${f?.slice(0, 300) ?? ''} ${JSON.stringify(m)}`);
  close(flat);
  const h = await start({ x_mutant: 'gndsum-hang' });
  h.turn_on();
  const stop = h.press(6000), at = h.main();
  ok(NO_PICTURE.test(stop ?? '') && h.files().length === 0, `gndsum-hang: no picture: ${stop?.slice(0, 400)} ${h.files()} ${at}`);
  close(h);
  const r = await start({ x_mutant: 'gndsum-refused' });
  r.turn_on();
  const none = r.press(3000);
  ok(NO_PICTURE.test(none ?? '') && r.files().length === 0 && r.gnd().length === 0 && r.lab.kernel.errors.some(([, , v]) => v.includes(REFUSED)), `gndsum-refused: no picture: ${none?.slice(0, 400)} ${r.files()} ${r.main()}`);
  close(r);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: gndUnits, rules: gndRules, session: gndSession, controls: gndControls }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_livegnd.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`Live GND on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
