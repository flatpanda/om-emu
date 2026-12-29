#!/usr/bin/env node
// The image pipeline's three register forms and the route its words describe (src/dev/pipeform.mjs, docs/model-survey.md
// finding 224).
//   pipeformUnits  (no firmware) the words that E144's and E118's packers gave for requests made by hand (X, recorded with
//                  the part below), each to its route by names; finding 193's decode; what is refused by name: a stage that
//                  is off, a loop, a stage that is on and on no route, an unknown bit, a stage of the first pipeline alone
//   packers        (E144, E139, E130, E118) the body's own packer called with each request: its masks and its words are the
//                  table's. A control: the same words with a field moved to another stage
//   node emu/test/test_pipeform.mjs [units|packers|print]       (OM_EMU_MODEL; print: the words of each request)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { FORMS, codecOn, registerOf, routeOf } from '../src/dev/pipeform.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (c, what) => { t.checks++; if (!c) t.bad.push(what); return !!c; } }; return t; };
const hex = (v) => `0x${(v >>> 0).toString(16)}`, regs = (list) => { const m = new Map(list); return (o) => (m.get(o) ?? 0) >>> 0; };
// a route in short: the outputs in order, each with its stages by name and its level where it is not 0
export const told = (form, r, pipe = 0) => { const got = routeOf(form, r, pipe); return typeof got === 'string' ? got : got.map((o) => `${o.output}: ${o.ops.join(' < ')}${o.select ? ` (${o.select})` : ''}`).join('; '); };

// ---- the requests: a source, destinations and what else R has, and what the packer makes of each: A, B, the route on
// e144 and on e118
const BAYER = 263, YC = 770, JPEG = 1794, STILL = 'noise < colour < levels < reader', SMALL = 'map < prefilter < reader';
const LENS = `noise < colour < lens < levels < reader`;
const NEUTRAL = [0, 0, 0, 1, 0, 0, 0];
export const REQUESTS = {
  'a still to a JPEG': { to: [JPEG], e144: [0x3019, 0x1e04, `1: ${STILL}`], e118: [0x80003019, 0x103c00, `1: ${STILL}`] },
  'and a 770': { to: [JPEG, YC], e144: [0x40003019, 0x1e0c, `1: ${STILL}; 2: resizer < ${STILL}`], e118: [0x88003019, 0x103c01, `1: ${STILL}; 2: resizer < ${STILL}`] },
  'a still to a 770 of its size': { to: [YC], full: true, e144: [0x3019, 0x4, `1: ${STILL}`] },
  'a still to a smaller 770': { to: [YC], e144: [0x3079, 0x100004, `1: map < prefilter < ${STILL}`], e118: [0x80003079, 0, `1: map < prefilter < ${STILL}`] },
  'the same on the second pipeline': { to: [YC], pipe: 1, e144: [0x183d0000, 0x200080, `6: map < prefilter < ${STILL}`], e118: [0x060f4000, 0x8, `5: map < prefilter < ${STILL}`] },
  'the still with the neutral distortion record': { to: [JPEG, YC], record: NEUTRAL, e144: [0x400031d9, 0x101e0c, `1: map < ${STILL}; 2: resizer < map < ${STILL}`], e118: [0x880031d9, 0x103c01, `1: map < ${STILL}; 2: resizer < map < ${STILL}`] },
  'with its scale 0.98': { to: [JPEG, YC], record: [0, 0, 0, 0.98, 0, 0, 0], e144: [0x400071d9, 0x101e0c, `1: edge < map < ${STILL}; 2: resizer < edge < map < ${STILL}`], e118: [0x880031d9, 0x103c01, `1: map < ${STILL}; 2: resizer < map < ${STILL}`] },
  'with the lens stage\'s data': { to: [JPEG, YC], lens: true, e144: [0x400031dd, 0x101e0c, `1: map < ${LENS}; 2: resizer < map < ${LENS}`], e118: [0x880031dd, 0x103c01, `1: map < ${LENS}; 2: resizer < map < ${LENS}`] },
  'a still whose JPEG\'s pitch is no multiple of 64': { to: [JPEG], pitch: 16, e144: [0x3019, 0x1704, `1: ${STILL}`], e118: [0x80003019, 0x102e00, `1: ${STILL}`] },
  'the stage word 0x9000': { to: [JPEG], word: 0x9000, e144: [0x3009, 0x1e04, '1: colour < levels < reader'], e118: [0x80003009, 0x103c00, '1: colour < levels < reader'] },
  'a kind 3 to a smaller 770': { kind: 3, to: [YC], e144: [0x3061, 0x100004, `1: ${SMALL}`], e118: [0x80003061, 0, `1: ${SMALL}`] },
  'a kind 3 to under half': { kind: 3, to: [YC], sizes: [[640, 480]], e144: [0x3061, 0x108004, '1: map < prefilter < reduce < reader'], e118: [0x80003061, 0x10000, '1: map < prefilter < reduce < reader'] },
  'a kind 3 to two': { kind: 3, to: [YC, YC], e144: [0x40003061, 0x10000c, `1: ${SMALL}; 2: resizer < ${SMALL}`], e118: [0x88003061, 1, `1: ${SMALL}; 2: resizer < ${SMALL}`] },
  'a kind 3 with R+658': { kind: 3, to: [YC], more: { e144: [[658, 1]], e118: [[578, 1]] }, e144: [0x3069, 0x100004, '1: map < prefilter < colour < reader'], e118: [0x80003069, 0, '1: map < prefilter < colour < reader'] },
  'a kind 3 with R+656 261': { kind: 3, to: [YC], more: { e144: [[656, 261]], e118: [[576, 261]] }, e144: [0x3061, 0x100004, '1: map < prefilter < artycc < reader'], e118: [0x80003061, 0, '1: map < prefilter < artycc < reader'] },
};
const PLACES = {      // R's and J's places by form (D: E144 0x50354d9a, 0x503c377f; E118 0x5047aaf1, 0x504bf8c0)
  e144: { percent: 678, still: 916, scale: 340, record: 112, lens: 1492, blacks: 1536, clips: 1552, rb: 1560, g: 1568, matrix: 1592, sv: 1610, white: 1614, colour: 12, colour_at: 1692, blocks: [[16, 5372], [20, 6080]], source: 24, dest: 32, step: 52, pipe: 196, main: 208, size: 0x4000 },
  e118: { percent: 598, still: 532, scale: 276, record: 104, lens: 932, blacks: 964, clips: 980, rb: 988, g: 996, matrix: 1012, sv: 1038, white: 1042, colour: 12, colour_at: 524, blocks: [[16, 5736]], source: 20, dest: 28, step: 48, pipe: 189, main: 164, size: 0x4000 },
};
const PACKERS = { E144: 0x50349B97, E139: 0x5034584C, E130: 0x503421B9, E118: 0x504717BD };

// one request through the packer: {status, r: the registers its image goes to}
function packed(lab, form, q) {
  const { sim } = lab, P = PLACES[form.name], put = (a, v) => sim.write(a, Uint8Array.from({ length: 4 }, (_, i) => v >>> 8 * i & 255)), half = (a, v) => sim.write(a, Uint8Array.of(v & 255, v >> 8 & 255));
  const [J, G, R, X] = [0x400, P.size, 0x1000, 0x400].map((n) => lab.alloc(new Uint8Array(n), 16)), [w, h] = form.name === 'e118' ? [4608, 3456] : [5184, 3888];
  const picture = (at, format, pitch, pw, ph, address) => { put(at, address); half(at + 8, format); half(at + 10, pitch); half(at + 12, pw); half(at + 14, ph); };
  const kind = q.kind ?? 0, dest = R + (kind ? P.scale : P.still);
  half(R + 8, 0x0101); half(R + 12, q.word ?? 0); sim.write(R + 16, Uint8Array.of(kind));
  if (kind) picture(R + 20, YC, 2 * w, w, h, 0xa4000000); else picture(R + 20, BAYER, w + 16, w + 16, h + 16, 0xa4000000);
  half(R + 36, w); half(R + 38, h); half(R + 44, w / 2); half(R + 46, h / 2);
  q.to.forEach((f, k) => {
    const [dw, dh] = f === JPEG || q.full ? [w, h] : kind ? (q.sizes ?? [[1600, 1200], [800, 600]])[k] : [1600, 1200];
    picture(dest + 56 * k, f, dw + (q.pitch ?? 0), dw, dh, 0xa6000000 + 0x1000000 * k); put(J + P.dest + 4 * k, dest + 56 * k);
  });
  for (let i = 0; i < 4; i++) { half(R + P.blacks + 2 * i, 1024); half(R + P.clips + 2 * i, 1024); }
  half(R + P.rb, 264); half(R + P.rb + 2, 225); half(R + P.g, 128); half(R + P.g + 2, 128);
  half(R + P.white, 16380); half(R + P.sv, 1280);
  [198, -56, -14, -24, 182, -30, 5, -36, 159].forEach((v, i) => half(R + P.matrix + 2 * i, v));
  if (form.name === 'e144') { const d = MODEL === 'E130' ? 6 : 0; half(R + 1840 - d, 100); half(R + 1842 - d, 1024); for (let i = 0; i < 64; i++) half(R + 1660 + 2 * i, 8192); } else half(R + 1094, 100);
  if (kind) half(R + P.percent, 100);                                     // the output's share of its scale (E144 0x5034e7c0)
  const float = (v) => new Uint8Array(new Float32Array(v).buffer);
  if (q.record) { sim.write(X, float(q.record)); put(J + P.record, X); }
  if (q.lens) put(R + P.lens, X + 0x100);
  for (const [o, v] of q.more?.[form.name] ?? []) half(R + o, v);
  put(J + 4, R); put(J + 8, G); put(J + P.colour, G + P.colour_at);
  for (const [o, at] of P.blocks) put(J + o, G + at);
  put(J + P.source, R + 20); put(J + P.step, 0x01010000);
  if (q.pipe) sim.write(J + P.pipe, Uint8Array.of(1));
  const status = lab.call(PACKERS[MODEL], { a0: J }, null, null, 4000000).d0 & 0xffff, main = form.blocks.main[0] + (q.pipe ? form.second.main : 0);
  return { status, r: (o) => (o === form.masks.a ? sim.u32(G) : o === form.masks.b ? sim.u32(G + 4) : o >= main && o < main + 256 ? sim.u32(G + P.main + o - main) : 0) >>> 0, main };
}
async function lab() {
  const [{ OsdLab }, { loadImage, loadBlock, loadNand, createHash }] = await Promise.all([import('../src/lab/osd.mjs'), import('../checks/lib/env.mjs')]);
  return new OsdLab({ rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash }, 0, 'native');
}
const formHere = () => (['E118', 'E120', 'E122'].includes(MODEL) ? FORMS.e118 : FORMS.e144);

export async function packers(print = false) {
  const t = tester(), { ok } = t, L = await lab(), form = formHere();
  for (const [what, q] of Object.entries(REQUESTS)) {
    const want = q[form.name];
    if (!want) continue;
    const { status, r, main } = packed(L, form, q), a = r(form.masks.a), b = r(form.masks.b), got = told(form, r, q.pipe ?? 0);
    if (print) { console.log(`  [${hex(a)}, ${hex(b)}, ${JSON.stringify(Array.from({ length: 18 }, (_, i) => r(main + 4 * i)).map((v, i) => [i, v]).filter(([, v]) => v).flat())}],   // ${what}`); }
    ok(status === 0 && a === want[0] >>> 0 && b === want[1] >>> 0, `${what}: status ${status}, A ${hex(a)} B ${hex(b)}, want ${hex(want[0])} ${hex(want[1])}`);
    ok(got === want[2], `${what}: ${got}, want ${want[2]}`);
  }
  // (control) the still's words with the colour stage's field on a stage that is off
  const still = packed(L, form, REQUESTS['a still to a JPEG']), at = FORMS[form.name].stages.get(7).field[0], other = (o) => (o === at ? 5 << 16 : still.r(o));
  ok(/stage 5, which .* has off/.test(told(form, other)), `(control) colour from the lens stage: ${told(form, other)}`);
  return t;
}

// what E144's and E118's packers wrote for some of the requests (X, 2026-12-28; `print`): A, B, and the main block's words
// as [index from +0x4cc, value]. Those of E139 and E130 are E144's
const WORDS = {
  e144: [
    ['a still to a JPEG', 0x3019, 0x1e04, [[2, 1], [3, 0x1040000], [4, 7], [14, 8]]],
    ['and a 770', 0x40003019, 0x1e0c, [[2, 1], [3, 0x1040000], [4, 7], [12, 8], [14, 0x180008], [17, 16]]],
    ['a still to a smaller 770', 0x3079, 0x100004, [[2, 1], [3, 0x1040000], [4, 0x80007], [5, 9], [14, 10]]],
    ['the same on the second pipeline', 0x183d0000, 0x200080, [[2, 1], [3, 0x1040000], [4, 0x80007], [5, 9], [16, 0xa0000]]],
    ['with its scale 0.98', 0x400071d9, 0x101e0c, [[2, 1], [3, 0x1040000], [4, 7], [5, 8], [9, 10], [12, 18], [14, 0x180012], [17, 16]]],
    ['with the lens stage\'s data', 0x400031dd, 0x101e0c, [[2, 0x40001], [3, 0x1050000], [4, 7], [5, 8], [12, 10], [14, 0x18000a], [17, 16]]],
    ['the stage word 0x9000', 0x3009, 0x1e04, [[2, 1], [3, 0x1040000], [14, 7]]],
    ['a kind 3 to under half', 0x3061, 0x108004, [[4, 0x140000], [5, 9], [10, 1], [14, 10], [17, 1]]],
    ['a kind 3 to two', 0x40003061, 0x10000c, [[4, 0x10000], [5, 9], [12, 10], [14, 0x18000a], [17, 16]]],
    ['a kind 3 with R+658', 0x3069, 0x100004, [[3, 0x10000], [4, 0x70000], [5, 9], [14, 10]]],
    ['a kind 3 with R+656 261', 0x3061, 0x100004, [[4, 0xd0000], [5, 9], [6, 0x10000], [14, 10]]],
  ],
  e118: [
    ['and a 770', 0x88003019, 0x103c01, [[2, 1], [3, 0x1040000], [4, 7], [10, 8], [12, 0x140008], [15, 16]]],
    ['the same on the second pipeline', 0x60f4000, 0x8, [[2, 1], [3, 0x1040000], [4, 0x80007], [5, 9], [14, 10]]],
    ['with the lens stage\'s data', 0x880031dd, 0x103c01, [[2, 0x40001], [3, 0x1050000], [4, 7], [5, 8], [10, 10], [12, 0x14000a], [15, 16]]],
    ['a kind 3 to under half', 0x80003061, 0x10000, [[4, 0x100000], [5, 9], [8, 1], [12, 10], [15, 1]]],
    ['a kind 3 with R+576 261', 0x80003061, 0, [[4, 0xd0000], [5, 9], [6, 0x10000], [12, 10]]],
  ],
};
export function pipeformUnits() {
  const t = tester(), { ok } = t;
  const words = (form, [, a, b, main], pipe = 0, more = []) => regs([[form.masks.a, a], [form.masks.b, b], ...main.map(([i, v]) => [0x4cc + 4 * i + (pipe ? form.second.main : 0), v]), ...more]);
  for (const [name, list] of Object.entries(WORDS)) for (const w of list) {
    const q = REQUESTS[w[0]] ?? REQUESTS['a kind 3 with R+656 261'], got = told(FORMS[name], words(FORMS[name], w, q.pipe), q.pipe ?? 0);
    ok(got === q[name][2], `${name}, ${w[0]}: ${got}, want ${q[name][2]}`);
  }
  // finding 193's decode and a noise split's four outputs with their levels (X, E144's first pass at mode 3)
  const F = FORMS.e144, [still, two] = WORDS.e144, small = WORDS.e144[8];
  const view = regs([[4, 0x3061], [0xc, 0x101704], [0x4dc, 0x10000], [0x4e0, 9], [0x504, 10]]);
  ok(told(F, view) === `1: ${SMALL}` && codecOn(F, view) && !codecOn(F, words(F, small)), `the view's decode, with the codec on: ${told(F, view)}`);
  const split = regs([[4, 0xb019], [0xc, 0x10003c], [0x4d4, 1], [0x4d8, 0x40000], [0x4dc, 7], [0x4f0, 0x40000], [0x504, 0x1130008], [0x508, 0x21131113]]);
  ok(told(F, split) === `1: ${STILL}; 2: rawnoise < levels < reader; 3: rawnoise < levels < reader (1); 4: rawnoise < levels < reader (2)`, `a noise split: ${told(F, split)}`);
  // ---- refused by name
  const why = (w, more, pipe = 0, form = F) => told(form, words(form, w, pipe, more), pipe);
  for (const [what, got, re] of [
    ['a stage on the route that is off', why(still, [[4, 0x3009]]), /stage 8, which \+0x4 0x00003009 has off/], ['a loop', why(still, [[0x4dc, 8]]), /stage 8's field \+0x4dc: stage 8 again/], ['no such stage', why(still, [[0x504, 31]]), /no stage 31/],
    ['no output', why(still, [[0xc, 0x1e00]]), /no output/], ['a stage on no route', why(still, [[4, 0x3039]]), /stage 9 \(prefilter\) is on and on no output's route/], ['a resizer on no route', why(still, [[4, 0x40003019]]), /stage 24 \(resizer\) is on/],
    ['the distortion without the map', why(still, [[4, 0x3199]]), /distortion .* without the map/], ['a bit with no stage', why(still, [[4, 0x3819]]), /0x00000800, which no stage/], ['e144\'s B20 without the map', why(still, [[0xc, 0x101e04]]), /comes with the map .* without/],
    ['the main page off', why(still, [[4, 0x1019]]), /the main block off/], ['the reader off', why(still, [[4, 0x3018]]), /stage 1, which .* has off/], ['the noise on the mosaic on the second pipeline', told(F, regs([[4, 0x18010000], [0xc, 0x80], [0x8044cc, 0], [0x80450c, 0x130000]]), 1), /stage 19 \(rawnoise\), which the second pipeline has not/],
    ['the first pipeline\'s bits in the second\'s program', told(F, words(F, two), 1), /no output|no stage 0/],
    ['e118\'s stage 24, which is e144\'s', why(WORDS.e118[0], [[0x4fc, 0x180008]], 0, FORMS.e118), /no stage 24/]]) ok(re.test(got), `${what}: ${got}`);
  // e118's B20 comes with the codec and needs no map; the two forms read the same words differently
  ok(told(FORMS.e118, words(FORMS.e118, WORDS.e118[0])) !== told(F, words(FORMS.e118, WORDS.e118[0])), '(control) one form\'s words read by the other\'s table');
  // where a word of the image goes
  ok(registerOf(F, 'noise', 60) === 0x18bc && registerOf(F, 'noise', 68) === 0x18c8 && registerOf(FORMS.e118, 'noise', 0) === 0x142c && registerOf(F, 'colour', 80) === 0x1090, 'the blocks\' places');
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const what = process.argv.slice(2), all = [['units', 'the pipeline\'s forms', pipeformUnits], ['packers', `the forms against the packer (${MODEL})`, packers], ['print', `the packer's words (${MODEL})`, () => packers(true)]];
  let bad = 0;
  for (const [n, name, f] of all) {
    if (!(what.length ? what : ['units']).includes(n)) continue;
    const t = await f();
    console.log(`${name}: ${t.checks - t.bad.length}/${t.checks}`);
    t.bad.forEach((x) => console.log('  ', x)); bad += t.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
