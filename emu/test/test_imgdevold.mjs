#!/usr/bin/env node
// S-IMGDEV on the bodies before the OM-1: a still's picture computed from its Bayer frame by the stages the image library
// set up in the block at 0x9f000000 (src/dev/imgdevold.mjs, OM_EMU_REC_WB=develop; docs/model-survey.md finding 224).
//   imgdevOldUnits (no firmware) stage 4's levels with a still's words (X, E144) and with the full limit; a picture of
//                  64 x 32 through ImgDevOld: an even field as this file's own arithmetic has it, the measure and the write
//                  of one picture, the interrupts' order; a neutral lens record and neutral lens data give the same picture,
//                  a scale of 0.75 moves a column away from the middle; refused by name: a record that bends, one that
//                  shrinks, lens data, the edge stage without the record's scale, no clip level, a stage that is not
//                  modelled, the noise filter's level mode 3 without the runs before it and without their kind 4
//   session        (E144, E139, E130, E148) the rule for the levels' places; a shot of patches under camapp 3, the library's
//                  whole still native: each patch of the .JPG against this test's own reading of the frame's sites and of
//                  the tables the firmware wrote, and (control) against the patches of the row below; the screen picture
//                  and the thumbnail against the .JPG. On E144, E139 and E130 lens records put into the still's request at
//                  the packer: a neutral one gives the same stream, a scale of 0.98 another, and one that bends stops
//   after          (E144, E139, E130, E148) playback after such a still (A-IMGPIPEOLD-12): PLAY's picture against the
//                  file's screen picture, scaled here, the index view, the enlarged view, INFO, a second still, MENU, PLAY. The
//                  computed picture is let go at the shot's end. At 3:2 the lab's picture is recorded and the log says
//                  why. Control: without the note of the still's words the next PLAY is refused
//   other          (E129, E145) the option refused by name
//   node emu/test/test_imgdevold.mjs [units|session|after]...                     (OM_EMU_MODEL)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { ImgDevOld } from '../src/dev/imgdevold.mjs';
import { ImgPipeOld } from '../src/dev/imgpipeold.mjs';
import { FORMS } from '../src/dev/pipeform.mjs';
import { stage6 } from '../src/dev/imgdev.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { DC_CHROMA, DC_LUMA } from '../src/lab/jpeg.mjs';
import * as SC from '../src/lab/scene.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { expectedView } from './test_imgpipe.mjs';
import { INDEX_KEYS } from './test_playold.mjs';
import { readExif } from '../refs/exif.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (c, what) => { t.checks++; if (!c) t.bad.push(what); return !!c; } }; return t; };
const J = (v) => JSON.stringify(v);
const LEVELS = [[0x56c, 0x40], [0x574, 0x4000400], [0x578, 0x4000400], [0x57c, 0x800108], [0x580, 0xe10080], [0x588, 0x3bfcc404]];

// ---- a small still on a block of its own
const WIDE = 64, HIGH = 32, STREAM = 0x1000, MATRIX = [198, -56, -14, -24, 182, -30, 5, -36, 159], GAINS = [264, 128, 128, 225];
const curve = (i) => Math.round(4095 * (i / 255) ** 0.5), half = (a, b) => (b << 16 | a & 0xffff) >>> 0, centre = (n) => -(n - 1) * 2048 >>> 0;
const MAIN = [[0x4d4, 1], [0x4d8, 0x1040000], [0x4dc, 7]], PLAIN = [[0x4, 0x3019], [0xc, 0x1e04], ...MAIN, [0x504, 8]];
const MAP = [...[0x8ac, 0x8b0, 0x8bc, 0x8c0].map((o) => [o, 0x1000]), [0x8d8, 0x4000], [0x8dc, 0x4000], [0x8e0, 0x3fff], [0x8e4, 0x3fff], [0x8e8, 0x4000], [0x8ec, 0x4000], [0x8f0, 0x3fff], [0x8f4, 0x3fff], [0x964, 1],
  [0x89c, (WIDE - 1) * 8], [0x8a4, (WIDE - 1) * 8], [0x8a0, (HIGH - 1) * 8], [0x8a8, (HIGH - 1) * 8], [0x9c70, centre(WIDE)], [0x9c74, centre(HIGH)]];
const record = (scale, more = []) => [[0x4, 0x31d9], [0xc, 0x101e04], ...MAIN, [0x4e0, 8], [0x504, 10], ...MAP, [0x8d0, 0x80003311], [0x908, 0x100000], [0x954, scale], [0x958, scale], ...more];
const EDGE = [[0x4, 0x71d9], [0x4f0, 10], [0x504, 18]];
const LENS = [[0x4, 0x31dd], [0x4d4, 0x40001], [0x4d8, 0x1050000], [0xc3c, 2], [0xc40, 0x270027], [0x1e64, 3], [0x1e68, 0xc0013fff], [0x1eb0, 0x80800000], [0x1eb4, 0x1000], [0x1eb8, 0x1000], [0x1ebc, (WIDE - 1) * 8], [0x1ec0, (HIGH - 1) * 8],
  [0x1ec8, 0x7e8000], [0x1ecc, 0x100000], [0x1ed4, 0x7e8000], [0x1ed8, 0x100000], [0x1edc, 0x4000800], [0x1ee0, 0x2000100], [0x1ee8, 1]];
const PAGE = [[0x26c, 128], [0x27c, 0x700], [0x1040, 0x1003], [0x18c8, 0x121102], [0x9cd8, half(WIDE + 8, HIGH + 8)], [0x9d20, centre(WIDE)], [0x9d24, centre(HIGH)], [0x9d28, half(WIDE, HIGH)], [0x9d34, half(WIDE - 1, HIGH - 1)],
  [0x28c8, 0x10005], [0x2994, STREAM], [0x2a10, 0xffff], [0x7c, 0x1002000], ...MATRIX.reduce((l, v, k) => { if (k & 1) l.at(-1)[1] = half(l.at(-1)[1], v); else l.push([0x1090 + 2 * k, v & 0xffff]); return l; }, []),
  ...[0xa800, 0xac00, 0xb000].flatMap((at) => Array.from({ length: 256 }, (_, i) => [at + 4 * i, curve(i)])), ...Array.from({ length: 256 }, (_, i) => [0xb400 + 4 * i, 4 * i])];
// (every run and size of an AC table with a code of 8 bits)
const AC = [Array.from({ length: 16 }, (_, i) => (i === 7 ? 162 : 0)), [0, 0xf0, ...Array.from({ length: 160 }, (_, i) => Math.floor(i / 10) << 4 | i % 10 + 1)]], HUFF = [DC_LUMA, DC_CHROMA, AC, AC];
const CODEC = [[0x1014, 0xe0], [0x1058, WIDE / 16 * HIGH / 8 - 1], [0x105c, 0], [0x1060, WIDE], [0x1064, HIGH], [0x100c, 0x8200], [0x1068, 2], [0x1070, 0x10], [0x1074, 0], [0x1078, 4], [0x10a0, 0x100], [0x10a4, 1], [0x10b8, 0x1100], [0x10bc, 0x11],
  ...Array.from({ length: 64 }, (_, i) => [0x1c00 + 4 * i, 0x101]), ...HUFF.flatMap(([bits, vals], k) => [...bits.map((v, i) => [[0x1200, 0x1240, 0x1280, 0x12c0][k] + 4 * i, v]), ...vals.map((v, i) => [[0x1300, 0x1340, 0x1400, 0x1800][k] + 4 * i, v])])];
const REFUSED = Symbol('refused');
function small(value) {
  const mem = new Uint8Array(0x10000), lines = [], row = new Uint16Array(80), raw = new Uint8Array(128 * HIGH);
  for (let y = 0; y < HIGH; y++) { for (let x = 0; x < 80; x++) row[x] = value((x & 1) + 2 * (y & 1), x); packRow(row, raw, y * 128); }
  const pipe = { cfg: { base: 0x9f000000, codec: 0x99900000, irq: 148, irq_work: 149, irq_codec: 146 }, regs: new Map(), clock: { t: 0 }, due: Infinity, touched: false, many_runs: 0, others: ImgPipeOld.prototype.others,
    bus: { read: (a, out) => { out.set(mem.subarray(a, a + out.length)); }, write: (a, b, at = 0, n = b.length) => mem.set(b.subarray(at, at + n), a), span: (a, n) => a + n <= mem.length }, r(o) { return this.regs.get(o) ?? 0; },
    intc: { setLine: (n, on) => { if (on) lines.push(n); } }, unknown: (...a) => { throw Object.assign(new Error(String(a[5])), { [REFUSED]: true }); } };
  const d = new ImgDevOld(pipe, (G) => { if (G.stride !== 80 || G.width !== WIDE) throw new Error(J(G)); return raw; });
  const go = (words, { mode = 0x8008, last = 0xc800, codec = CODEC } = {}) => {
    lines.length = 0;
    try {
      for (const [o, v] of [...PAGE, ...LEVELS, ...words]) d.write(o, v >>> 0, 4, false);
      if (last !== 0x800) { for (const [o, v] of codec) d.jwrite(o, v, 4, false); d.jwrite(0x1000, mode, 4, false); d.jwrite(0x1000, mode | 1, 4, false); }
      d.write(0x58, last, 4, false);
    } catch (e) { if (!e[REFUSED]) throw e; return e.message; }
    while (pipe.due < Infinity) { pipe.clock.t = pipe.due; d.complete(); }
    d.write(0x70, d.read(0x70, 4, false), 4, false);
    return d.picture;
  };
  return { d, go, lines, mem };
}

export function imgdevOldUnits() {
  const t = tester(), { ok } = t, regs = (l) => { const m = new Map(l); return (o) => (m.get(o) ?? 0) >>> 0; }, L = FORMS.e144.levels;
  // stage 4: the level is (value * 4 - black) * gain / 128, held at the limit
  const six = stage6(regs(LEVELS), L), sites = (s, top) => typeof s !== 'string' && s.every((tab, k) => [0, 256, 300, 700, 2000].every((v) => Math.abs(tab[v] - Math.max(-top - 1, Math.min(top, (v * 4 - 1024) * GAINS[k] / 128))) <= 1));
  ok(sites(six, 15356), `the still's levels: ${typeof six === 'string' ? six : J([...six].map((s) => s[700]))}`);
  const full = stage6(regs([...LEVELS, [0x588, 0x3fffc001]]), L);
  ok(sites(full, 16383) && full[0][4095] === 16383 && six[0][4095] === 15356, `with the full limit: ${typeof full === 'string' ? full : full[0][4095]}`);
  ok(/clip level is missing/.test(stage6(regs(LEVELS.slice(0, 5)), L)), `with none: ${stage6(regs(LEVELS.slice(0, 5)), L)}`);
  // an even field by hand
  const EVEN = [500, 700, 700, 600], a = small((s) => EVEN[s]), p = a.go(PLAIN, { mode: 0x8028 }), measured = a.d.measures;
  const lv = EVEN.map((v, s) => (v * 4 - 1024) * GAINS[s] / 128), [R, G, B] = [0, 1, 2].map((k) => { const v = (MATRIX[3 * k] * lv[0] + MATRIX[3 * k + 1] * lv[1] + MATRIX[3 * k + 2] * lv[3]) / 128 / 64, i = Math.floor(v); return curve(i) + (v - i) * (curve(i + 1) - curve(i)); });
  const Y = 0.299 * R + 0.587 * G + 0.114 * B, want = [Y / 16, 128 + (B - Y) / 1.772 / 16, 128 + (R - Y) / 1.402 / 16];
  if (!ok(typeof p !== 'string' && [p.y, p.cb, p.cr].every((c, k) => c.every((v) => v === c[0]) && Math.abs(c[0] - want[k]) <= 0.8), `an even field: ${typeof p === 'string' ? p : [p.y[0], p.cb[0], p.cr[0]]} for ${want.map((v) => v.toFixed(2))}`)) return t;
  ok(a.lines[0] === 146 && a.lines.includes(148) && !a.lines.includes(149) && a.mem.every((v) => v === 0), `a measure: the codec's end, then the pipeline's, nothing written: ${a.lines}`);
  a.go(PLAIN);
  const s = a.d.streams[0], file = s && decodeJpeg(s.stream);
  ok(measured === 1 && a.d.computed === 1 && a.d.repeats === 1 && s && s.stream.every((v, i) => a.mem[STREAM + i] === v) && Math.abs(file.components[0].samples[70] - p.y[0]) <= 1, `then written from the same picture, ${s?.bytes} bytes at the join's address`);
  // the lens
  const col = (x, w, y = 9) => { const b = small((q, i) => (i === x || i === x + 1 ? 2000 : 400)), g = b.go(w); if (typeof g === 'string') return g; const l = Array.from(g.y.subarray(y * WIDE, (y + 1) * WIDE)); return l.indexOf(Math.max(...l)); };
  const same = (w) => { const f = (q, i) => 400 + 40 * i, u = small(f).go(PLAIN), v = small(f).go(w); return typeof v === 'string' ? v : u.y.every((z, i) => z === v.y[i]) && u.cr.every((z, i) => z === v.cr[i]); };
  ok(same(record(0x10000)) === true, `a neutral record: ${same(record(0x10000))}`);
  ok(same(record(0x10000, LENS)) === true, `neutral data for the lens' stage: ${same(record(0x10000, LENS))}`);
  const from = col(44, PLAIN), to = col(44, record(0xc000, EDGE)), far = (WIDE - 1) / 2 + (44.5 - (WIDE - 1) / 2) / 0.75;
  ok(Math.abs(from - 44) <= 1 && Math.abs(to - far) <= 1.5, `a scale of 0.75: the column ${from} at ${to}, want ${far.toFixed(1)}`);
  // refused by name
  const why = (w, more) => { const g = small(() => 700).go(w, more); return typeof g === 'string' ? g : 'taken'; };
  for (const [what, got, re] of [['a record that bends', why(record(0x10000, [[0x8fc, 0x1d82fb]])), /distortion record is not neutral: \+0x8fc/], ['one that shrinks', why(record(0x1051e)), /past the frame/], ['the lens\' stage with data', why(record(0x10000, [...LENS, [0x1e10, 7]])), /stage 5 \(lens\).*\+0x1e10/],
    ['the edge stage at scale 1', why(record(0x10000, EDGE)), /stage 18 \(edge\) on/], ['a scale without it', why(record(0xc000)), /stage 18 \(edge\) off/], ['no clip level', why([...PLAIN, [0x588, 0]]), /clip level is missing/], ['another first site', why([...PLAIN, [0x1040, 0x1002]]), /first site/],
    ['stage 11 behind the colour', why([[0x4, 0x3009], [0xc, 0x1e04], [0x4, 0x3819], ...MAIN, [0x4e4, 8], [0x504, 11]]), /stage|bits/], ['the wrong last word', why(PLAIN, { last: 0x6800 }), /with the go/], ['another codec word', why(PLAIN, { codec: [...CODEC, [0x10a4, 2]] }), /\+0x10a4/],
    ['the filter\'s level mode 3 alone', why([...PLAIN, [0x18c8, 0x121132], [0x1880, 0x100]]), /which no pass before it/], ['OM_EMU_REC_WB is named', why([...PLAIN, [0x588, 0]]), /OM_EMU_REC_WB=develop/]]) ok(re.test(got), `${what}: ${got}`);
  // the runs before a last one with mode 3: with every place noted, the picture; with no kind 4 (mode 2) among them, not
  const chain = (modes) => { const b = small((q) => EVEN[q]); for (const [i, m] of modes.entries()) { const g = b.go([...PLAIN, [0xc, 4], [0x18c8, 0x121102 | m << 4], [0x9cf0, 0x100 * (i + 1)]], { last: 0x800 }); if (typeof g === 'string') return g; } return b.go([...PLAIN, [0x18c8, 0x121132], ...[0, 1, 2, 3].map((i) => [0x1880 + 4 * i, 0x100 * (i % modes.length + 1)])]); };
  const four = chain([1, 1, 2]), three = chain([1, 1]);
  ok(typeof four !== 'string' && four.y[0] === p.y[0], `the last run after three others: ${typeof four === 'string' ? four : 'the picture'}`);
  ok(typeof three === 'string' && /no kind 4/.test(three), `(control) without their kind 4: ${typeof three === 'string' ? three : 'taken'}`);
  return t;
}

// ---- the session ---------------------------------------------------------------------------------------------------
const COLS = 8, ROWS = 6, FAR = 3, SENSOR_MM = 17.4, STEPS = [0.03, 0.08, 0.18, 0.4];
const patch = (i, j, c) => STEPS[j === 2 ? i & 3 : (i * (c + 1) + j * (3 - c) + (i * j >> 1) * c) & 3];
// the shot's record's places (stillLevels), by body: D, X on E144, E139 and E130
const PLACES = { E144: [28612, 6708, 28518], E148: [28620, 6708, 28526], E139: [25972, 4344, 25878], E134: [25972, 4344, 25878], E130: [22812, 4280, 22718], E143: null };
const PACKER = { E144: 0x50349B97, E139: 0x5034584C, E130: 0x503421B9 };
async function opened() {
  process.env.OM_EMU_REC_WB = 'develop';
  const [{ loadImage, loadBlock, loadNand, createHash }, { Player }, { PLAYER_PARSER }, { openVolume }] = await Promise.all([import('../checks/lib/env.mjs'), import('../src/lab/player.mjs'), import('../scenarios/session_replay.mjs'), import('../refs/volume.mjs')]);
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, nvram: 'off', camapp: '3' }, { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, d, ms) => { s.key(k, d); ca.pump(); idle(ms); };
  const file = () => { const at = s.storage.files.at(-1)?.path.replace(/^C:\\/, '').replaceAll('\\', '/'), v = openVolume((lba, n) => s.storage.card.read(lba, n)), e = at && v.find(at); return e ? v.data(e).slice(0, e.size) : null; };
  const change = (c) => { pl.run_input({ type: 'scene', change: c }); ca.pump(); idle(300); };
  // (the newest still's reader of the block's goes, which rec lets go at the shot's end)
  const pipe = lab.sim.m.devices.imgpipeold, x = { still: null };
  let still = pipe.still;
  Object.defineProperty(pipe, 'still', { configurable: true, get: () => still, set: (v) => { still = v; if (v) x.still = v; } });
  return Object.assign(x, { pl, s, lab, key, rec: s.storage.rec, pipe, change, idle, file, shoot: () => { key('s1', 'down', 600); key('s2', 'down', 200); key('s2', 'up', 100); key('s1', 'up', 2500); return file(); } });
}
function patches(scene) {
  const side = SENSOR_MM / scene.lens.focal_mm * FAR / COLS;
  SC.PATTERNS['test-imgdevold'] = (X, Y, o) => {
    const i = Math.min(COLS - 1, Math.max(0, Math.floor(X / side + COLS / 2))), j = Math.min(ROWS - 1, Math.max(0, Math.floor(ROWS / 2 - Y / side)));
    for (let c = 0; c < 3; c++) o[c] = patch(i, j, c);
    o[3] = 1;
  };
  scene.layers = [{ name: 'patches', depth_m: FAR, speed: 0, pattern: 'test-imgdevold' }];
  SC.touchScene(scene);
}
// the mean of each component about [u, v] of the picture, over the share of its width
const cell = ({ width, components }, u, v, share) => components.map((c) => { const k = components[0].h / c.h, n = Math.max(2, Math.round(share * width / k / 2) * 2), m = Math.max(2, Math.round(share * width / 2) * 2), x0 = Math.round(u * c.width - n / 2), y0 = Math.round(v * c.height - m / 2); let a = 0; for (let y = y0; y < y0 + m; y++) for (let x = x0; x < x0 + n; x++) a += c.samples[y * c.width + x]; return a / m / n; });
const middles = [...Array(ROWS * COLS).keys()].map((n) => [n % COLS, Math.floor(n / COLS)]).map(([i, j]) => [i, j, (i + 0.5) / COLS, (j + 0.5) / ROWS]);

export async function developSession() {
  const t = tester(), { ok } = t, x = await opened(), { pl, s, lab, rec, pipe, change, idle, shoot } = x;
  try {
    const { stillLevels } = await import('../src/fw/facts-jpeg.mjs'), at = stillLevels(lab.image);
    if (PLACES[MODEL]) ok(J([at.black, at.clip, at.gains]) === J(PLACES[MODEL]), `the levels' places in the record: ${J(at)}, want ${PLACES[MODEL]}`);
    idle(1500);
    let words = null, frame = null;
    const write = pipe.write.bind(pipe), sensor = rec.sensor_frame.bind(rec);
    pipe.write = (o, v, n, dbg) => { if (o === 0x58 && v === 0xc800 && !dbg) words = new Map(pipe.regs); return write(o, v, n, dbg); };
    rec.sensor_frame = (view, G, ...a) => { const b = sensor(view, G, ...a); frame = { G, b: b.slice() }; return b; };
    change({ liveview: true, preset: 'grey', focus_m: FAR }); patches(s.scene); idle(300);
    const file = shoot(), D = x.still;
    if (!ok(file && frame && words && D && D.refused === null, `a still recorded: ${file?.length}, ${D?.refused}`)) return t;
    const jpg = decodeJpeg(file), exif = readExif(file).exif, [w, h] = [frame.G.width, frame.G.height], last = (what) => D.streams.filter((q) => q.what === what).at(-1);
    ok(jpg.width === w && jpg.height === h && exif.get(0xA002) === w && exif.get(0xA003) === h, `the file's size ${jpg.width} x ${jpg.height}, the EXIF's ${exif.get(0xA002)} x ${exif.get(0xA003)}`);
    ok(D.computed === 1 && D.repeats >= 1 && D.passes === (['E144', 'E148'].includes(MODEL) ? 3 : 0), `${D.computed} picture for the measures and the writes, ${D.repeats} runs over it, ${D.passes} before it`);
    const r = (o) => words.get(o) ?? 0, h16 = (o, k) => (r(o + 4 * (k >> 1)) >>> 16 * (k & 1)) << 16 >> 16, node = (o, v, step) => { const i = Math.min(255, Math.floor(v / step)); return r(o + 4 * i) + (v / step - i) * (r(o + 4 * Math.min(255, i + 1)) - r(o + 4 * i)); };
    ok(r(0x574) === 0x4000400 && r(0x578) === 0x4000400 && r(0x57c) === 0x800108 && r(0x580) === 0xe10080 && r(0x588) === 0x3bfcc404, `the levels' words: ${[0x574, 0x578, 0x57c, 0x580, 0x588].map((o) => r(o).toString(16))}`);
    // each patch: the sites' means in the frame, through this test's own arithmetic with the words the firmware wrote
    const row = new Uint16Array(frame.G.stride), bytes = frame.G.stride / 10 * 16, three = words.has(0xa800), off = [0, 0, 0], control = [0, 0, 0], N = 60;
    const wants = middles.map(([, , u, v]) => {
      const cx = 2 * Math.round(u * w / 2), cy = 2 * Math.round(v * h / 2), sum = [0, 0, 0, 0];
      for (let y = cy - N; y < cy + N; y++) { unpackRow(frame.b.subarray(y * bytes, (y + 1) * bytes), row); for (let q = cx - N; q < cx + N; q++) sum[(q & 1) + 2 * (y & 1)] += row[q]; }
      const lv = sum.map((q, k) => (q / N / N * 4 - 1024) * h16(0x57c, k) / 128), rgb = [lv[0], (lv[1] + lv[2]) / 2, lv[3]];
      const [R, G, B] = [0, 1, 2].map((k) => node(three ? 0xa800 + 0x400 * k : 0xa400, Math.max(0, [0, 1, 2].reduce((z, c) => z + h16(0x1090, 3 * k + c) * rgb[c], 0) / 128), 64)), Y = 0.299 * R + 0.587 * G + 0.114 * B;
      return [node(0xb400, Y / 4, 4) / 4, 128 + (B - Y) / 1.772 / 16, 128 + (R - Y) / 1.402 / 16];
    });
    middles.forEach(([, , u, v], n) => cell(jpg, u, v, 0.02).forEach((z, k) => { off[k] = Math.max(off[k], Math.abs(z - wants[n][k])); control[k] = Math.max(control[k], Math.abs(z - wants[(n + COLS) % wants.length][k])); }));
    ok(off.every((v) => v < 1.5), `the 48 patches against the frame's sites through the firmware's tables: ${off.map((v) => v.toFixed(2))} off at most`);
    ok(control.every((v) => v > 10), `(control) against the row below: ${control.map((v) => v.toFixed(1))}`);
    // the screen picture and the thumbnail are the same picture
    for (const [what, size, share, near] of [['view', [1024, 768], 0.03, 3], ['thumbnail', [160, 120], 0.04, 6]]) {
      const q = last(what), small = q && decodeJpeg(q.stream), far = small ? Math.max(...middles.map(([, , u, v]) => Math.abs(cell(small, u, v, share)[0] - cell(jpg, u, v, 0.02)[0]))) : NaN;
      ok(small && small.width === size[0] && small.height === size[1] && far < near, `the ${what} of ${small?.width} x ${small?.height}: ${far.toFixed(2)} off at most`);
    }
    const used = pl.stand_ins_in_use(), has = (n) => used.includes(n);
    ok(['S-IMGDEV', 'A-DEMOSAIC-1', 'A-IMGDEV-1', 'A-IMGDEV-2', 'A-IMGDEV-3', 'A-STAGE8-1', 'A-JPEGJOIN-1', 'A-OLDFRAME-1', 'A-OLDENDS-1', 'A-OLDLEVELS-1', 'A-IMGPIPEOLD-11', 'S-ORFSCENE', 'A-RAWSCENE-1'].every(has) && !has('A-LENSDATA-1') && !has('A-IMGDEV-4') && has('A-NOISECHAIN-1') === D.passes > 0,
      `the stand-ins: ${used.filter((n) => /IMG|STAGE8|CHAIN|LENS|JOIN|OLD|SCENE|DEMOSAIC/.test(n)).join(' ')}`);
    if (!PACKER[MODEL]) return t;
    // lens records in the still's request (J +112), put there by the test at the packer's entry
    let lens = null;
    const mem = lab.alloc(new Uint8Array(0x100), 16), first = last('primary').stream, equal = (b) => b?.length === first.length && b.every((v, i) => v === first[i]);
    lab.observe(PACKER[MODEL], (l, g) => { const job = g.a0 >>> 0, R = lab.sim.u32(job + 4) >>> 0; if (!lens || lab.sim.read(R + 16, 1)[0]) return; lab.sim.write(mem, new Uint8Array(new Float32Array(lens).buffer)); lab.sim.write(job + 112, Uint8Array.from({ length: 4 }, (_, i) => mem >>> 8 * i & 255)); }, 'test-lens');
    const next = (l) => { lens = l; shoot(); return x.still.streams.filter((q) => q.what === 'primary').at(-1)?.stream; };
    // (each shot has noise of its own: the later ones are given the first's frame)
    rec.sensor_frame = () => frame.b.slice();
    ok(equal(next(null)), 'a second still from the same frame is the same stream');
    ok(equal(next([0, 0, 0, 1, 0, 0, 0])) && pl.stand_ins_in_use().includes('A-LENSDATA-1'), 'with a neutral record too, which A-LENSDATA-1 passes');
    const bigger = next([0, 0, 0, 0.98, 0, 0, 0]);
    ok(bigger && !equal(bigger) && pl.stand_ins_in_use().includes('A-IMGDEV-4'), 'a scale of 0.98 gives another, with the edge stage on');
    let said = '';
    try { next([0.01, -0.02, 0.03, 1, 0, 0, 0]); } catch (e) { said = String(e?.message ?? e); }
    ok(/S-IMGDEV.*distortion record is not neutral.*without it the lab's/.test(said), `one that bends stops the session by name: ${said.slice(-400) || 'recorded'}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 1500)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}
export async function afterSession() {
  const t = tester(), { ok } = t, x = await opened(), { pl, s, lab, rec, pipe, change, shoot, key, idle, file } = x;
  const press = (k, ms = 1500) => { key(k, 'down', 100); key(k, 'up', ms); }, gui = () => s.status().gui_name, reach = (re) => { for (let i = 0; i < 40 && !re.test(gui()); i++) idle(100); return re.test(gui()); };
  const keys = INDEX_KEYS[MODEL], turn = (d) => { if (keys) press(keys[d < 0 ? 0 : 1]); else { s.dial_input('main', d); idle(1500); } }, SINGLE = /^SS_PLAY_SINGLE\/ID_ST_DISP/, used = () => pl.stand_ins_in_use().includes('A-IMGPIPEOLD-12');
  // PLAY's own decode, of the still's screen picture (X): it lies in the file, and the run's destination has it as the
  // independent decoder reads it, scaled here
  const shown = (whole, what) => {
    const bytes = x.still.streams.filter((q) => q.what === 'view').at(-1).stream;
    ok(Buffer.from(whole).includes(bytes), `${what}: the screen picture is in the file`);
    const r = pipe.log.findLast((q) => !q.memory && !q.alone && q.dst_width > 160), pic = decodeJpeg(bytes), out = new Uint8Array(2 * (r?.dst_width ?? 0));
    if (!ok(SINGLE.test(gui()) && r && r.bytes === bytes.length && r.width === pic.width && r.height === pic.height, `${what}: ${gui()}, ${J(r)}, a picture of ${bytes.length} bytes`)) return;
    const want = expectedView(pic, r.dst_width, r.dst_height, r.taps, r.reduction ?? null).out;
    let off = 0;
    for (let y = 0; y < r.dst_height; y++) { lab.sim.m.devices.bus.read(r.dst + y * r.pitch, out); for (let i = 0; i < out.length; i++) off += out[i] !== want[y * out.length + i]; }
    ok(off === 0, `${what}: the screen picture on the display's plane: ${off} bytes differ`);
  };
  try {
    idle(1500);
    change({ liveview: true, preset: 'chart' });
    const one = shoot();
    ok(one && x.still?.computed === 1 && rec.result.developed === 1 && !used(), `a still computed: ${one?.length} bytes, ${rec.result?.developed}`);
    ok(rec.develop === null && x.still.picture === null && pipe.still === null, 'its picture is let go at the shot\'s end');
    press('play'); shown(one, 'PLAY after it');
    ok(used(), 'A-IMGPIPEOLD-12 is listed');
    turn(-1); ok(reach(/^SS_PLAY_INDEX/), `the index view: ${gui()}`);
    turn(1); ok(reach(SINGLE), `and back: ${gui()}`);
    const n = pipe.runs;
    turn(1); ok(reach(/ZOOM/) && pipe.runs > n && pipe.log.some((r) => r.n > n && r.memory && r.part), `the enlarged view: ${gui()}, ${pipe.runs - n} runs`);
    turn(-1); ok(reach(SINGLE), `and back: ${gui()}`);
    press('info'); ok(reach(/DISP_DETAIL/), `INFO: ${gui()}`);
    for (let i = 0; i < 4 && !/DISP_SIMPLE/.test(gui()); i++) press('info');
    ok(reach(/DISP_SIMPLE/), `INFO round: ${gui()}`);
    press('play');
    const first = x.still, two = shoot();
    ok(two && x.still !== first && x.still.computed === 1 && s.storage.files.length === 2, `a second still after playback: ${two?.length} bytes, ${s.storage.files.length} files`);
    press('menu'); ok(/^SS_MENU/.test(gui()), `MENU after it: ${gui()}`);
    press('menu'); press('play'); shown(two, 'PLAY after MENU');
    press('play');
    // another aspect: the lab's picture, by its reason
    const { settingNames } = await import('../host/setnames.mjs'), id = settingNames(MODEL).names.indexOf('MODE_ASPECT_RATIO'), last = x.still;
    s.set(id, 2); idle(300);
    const wide = shoot(), pic = wide && decodeJpeg(wide);
    ok(pic && Math.abs(pic.width / pic.height - 1.5) < 0.03 && x.still === last && rec.result.developed === undefined && s.storage.log.some((l) => /S-IMGDEV: the picture is the lab's: an aspect ratio other than 4:3/.test(l[1])), `at 3:2 the lab's picture: ${pic?.width} x ${pic?.height}, ${rec.result?.developed}`);
    s.set(id, 1); idle(300);
    const four = shoot();
    ok(four && x.still !== last && rec.result.developed === 1, 'at 4:3 again a computed one');
    // the control
    let said = '';
    pipe.kept.left.clear();
    try { press('play'); } catch (e) { said = String(e?.message ?? e); }
    ok(/\+0x580 0x00e10080 \(0x00000000\).*not this program's/.test(said), `(control) without the note of the still's words PLAY is refused: ${said.slice(0, 300) || 'taken'}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 1500)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}
export async function otherSession() {
  const t = tester(), { ok } = t, x = await opened();
  let said = '';
  try { x.idle(1500); x.change({ liveview: true, preset: 'grey' }); x.shoot(); } catch (e) { said = String(e?.message ?? e); } finally { try { x.pl.close_session(); } catch { /* closed */ } }
  ok(/S-IMGDEV.*first site/.test(said), `refused by name: ${said.slice(-400) || 'recorded'}`);
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { units: ['a still on the older pipeline block', imgdevOldUnits], session: [`${MODEL}: a still computed from its frame on the older block`, ['E129', 'E145'].includes(MODEL) ? otherSession : developSession], ...(['E129', 'E145'].includes(MODEL) ? {} : { after: [`${MODEL}: playback after a computed still`, afterSession] }) }, asked = process.argv.slice(2);
  let bad = 0;
  for (const [k, [what, f]] of Object.entries(parts)) {
    if (asked.length && !asked.includes(k)) continue;
    const r = await f();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((l) => console.log('  ', l)); bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
