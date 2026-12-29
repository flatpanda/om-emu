// The image pipeline's three register forms as tables, and the route a program's words describe (docs/model-survey.md
// finding 224). One block with three generations of registers: `om1`, E143's at 0x9c200000; `e144`, at 0x9f000000 on the
// 13 bodies E125, E129, E130, E132, E133, E134, E137, E139, E140, E142, E144, E145 and E148; `e118`, at 0x9e000000 on
// E118, E120 and E122. The rule is one: a stage is on by a bit of the masks A or B, and a field of its own holds the
// number of the stage it reads; an output's halfword holds the stage it is taken from. The numbers, bits, pages and
// field widths differ, and the same number is not the same stage: e118's 16 is e144's 20. So a route is read as names.
//
// Evidence D unless tagged. e144 (E144's addresses): the masks and pages 0x503562e3, the fields the stages' builders
// named below; e118 (E118's): 0x5047bb5f. om1: src/dev/imgdev.mjs. X: the packers' own words for requests made by hand
// (E144 0x50349b97, E139 0x5034584c, E130 0x503421b9, E118 0x504717bd; test/test_pipeform.mjs). The names of the
// operations are I from what each builder writes; `knee`, `sum`, `compand`, `ycc4`, `art`, `artycc`, `texture`,
// `siting`, `arttable` are short for: the 12-bit code to linear, the sum with a second source or the dark frame, the
// companding for a Bayer writer, YC to class 4, the art texture and overlay, the art step's YC, grain or local tone,
// the chroma siting, the art step with a table.
import { hex8 } from '../util/hex.mjs';

class Refused extends Error {}
const no = (why) => { throw new Refused(why); };
const said = (f) => { try { return f(); } catch (e) { if (e instanceof Refused) return e.message; throw e; } };
const reg = (o) => `+0x${o.toString(16)}`, one = (n) => 2 ** n;

// ---- om1: the bits known of the masks (the others have none found), the fields a byte each -------------------------
const OM1_ON = new Map([[1, ['a', 0x1]], [2, ['b', 0x10000]], [5, ['a', 0x2]], [7, ['a', 0xc]], [9, ['a', 0x10]], [11, ['a', 0x40]], [12, ['a', 0x80]], [13, ['a', 0x100]], [14, ['a', 0x200]], [16, ['a', 0x1000]],
  [18, ['a', 0x6000]], [20, ['a', 0x10000]], [21, ['a', 0x8000]], [26, ['b', 0x1000]], [27, ['b', 0x2000]], [28, ['b', 0x4000]], [29, ['b', 0x8000]]]);
const OM1_OPS = { 1: 'reader', 2: 'reader', 4: 'knee', 5: 'sum', 6: 'levels', 7: 'lens', 9: 'demosaic', 11: 'colour', 12: 'noise', 13: 'prefilter', 14: 'map', 23: 'matrix', 26: 'reduce', 27: 'reduce', 28: 'reduce', 29: 'reduce', 30: 'resizer', 31: 'resizer', 32: 'resizer', 33: 'resizer' };
const om1Field = (n) => (n >= 4 && n <= 25 ? 0xccc + n : n >= 26 && n <= 29 ? 0xce8 + n - 26 : n >= 30 && n <= 33 ? 0xcec + n - 30 : null);
const om1Stages = Array.from({ length: 33 }, (_, i) => i + 1).filter((n) => n <= 2 || om1Field(n) !== null)
  .map((n) => ({ n, op: OM1_OPS[n] ?? `stage ${n}`, on: OM1_ON.get(n) ?? null, field: n <= 2 ? null : [om1Field(n) & ~3, 8 * (om1Field(n) & 3), 8] }));

// ---- e144 and e118: [number, name, mask, bit on the first pipeline, on the second (null: none), the word n of the main
// block with its field's shift and width, the stage's page (null: the main one), the page on the second pipeline]
// A stage with no bit of its own hangs on the main page's, `main`.
const MAIN = 0x4cc;                                              // the main block's word n is the register +0x4cc + n
const stage = ([n, op, mask, bit, bit2, word, shift, width, page = null, page2 = null]) =>
  ({ n, op, on: mask && [mask, one(bit)], on2: mask && bit2 !== null ? [mask, one(bit2)] : null, field: word === null ? null : [MAIN + word, shift, width], page, page2 });
const E144 = [
  [1, 'reader', 'a', 0, 16, null, 0, 0, 0x200, 0x804200],
  [2, 'knee', null, 0, null, 4, 0, 1],                           // 0x5034b129
  [3, 'sum', 'a', 1, null, 4, 16, 2, 0x2200],                    // 0x50350bd5
  [4, 'levels', null, 0, null, 8, 0, 2],                         // 0x5034af07
  [5, 'lens', 'a', 2, 17, 8, 16, 3, 0x1e00, 0x805e00],           // 0x5034b52e
  [6, 'compand', null, 0, null, 12, 0, 3],                       // 0x5034b328
  [7, 'colour', 'a', 3, 18, 12, 16, 5, 0x1000, 0x805000],        // 0x50353f48, the demosaic in its front
  [8, 'noise', 'a', 4, 19, 16, 0, 5, 0x1800, 0x805800],          // 0x503508d1
  [9, 'prefilter', 'a', 5, 20, 16, 16, 5, 0x1c00, 0x805c00],     // 0x5034e511
  [10, 'map', 'a', 6, 21, 20, 0, 5, 0x800, 0x804800],            // 0x5034e64c
  [11, 'ycc4', null, 0, null, 20, 16, 5],                        // 0x5034b276
  [12, 'art', 'a', 9, 24, 24, 0, 5, 0xe00, 0x804e00],            // 0x5034d575
  [13, 'artycc', null, 0, null, 24, 16, 5],                      // 0x5034b2a7
  [14, 'texture', 'a', 10, 25, 28, 0, 5, 0x2000, 0x806000],      // 0x5034c523
  [15, 'siting', null, 0, null, 28, 16, 5],                      // 0x5034b2d8
  [16, 'matrix', null, 0, null, 32, 0, 5],                       // 0x5034b387
  [17, 'arttable', null, 0, null, 32, 16, 5],                    // 0x5034b4fd
  [18, 'edge', 'a', 14, 29, 36, 0, 5, 0x2300, 0x806300],         // 0x50353318
  [19, 'rawnoise', 'a', 15, null, 36, 16, 5, 0x2400],            // 0x5034c252; left out on the second pipeline (0x5034a04d)
  ...[0, 1, 2, 3].map((k) => [20 + k, 'reduce', 'b', 15 + k, null, 40 + 4 * (k >> 1), 16 * (k & 1), 5]),    // 0x5034ada8..0x5034af3f
  ...[['a', 30, 0x2c00], ['a', 31, 0x9400], ['b', 0, 0x9600], ['b', 1, 0x9800]].map(([m, bit, page], k) => [24 + k, 'resizer', m, bit, bit, 48 + 4 * (k >> 1), 16 * (k & 1), 5, page, page + 0x800000]),   // 0x5034bec5
].map(stage);
const E118 = [
  [1, 'reader', 'a', 0, 14, null, 0, 0, 0x200, 0x4200],
  [2, 'knee', null, 0, null, 4, 0, 1],                           // 0x50472a6e
  [3, 'sum', 'a', 1, null, 4, 16, 2, 0x2480],                    // 0x50476eb0
  [4, 'levels', null, 0, null, 8, 0, 2],                         // 0x50472833
  [5, 'lens', 'a', 2, 15, 8, 16, 3, 0x2000, 0x6000],             // 0x50472c81
  [6, 'compand', null, 0, null, 12, 0, 3],                       // 0x50472c22
  [7, 'colour', 'a', 3, 16, 12, 16, 4, 0x1800, 0x5800],          // 0x50479ab7
  [8, 'noise', 'a', 4, 17, 16, 0, 4, 0x1400, 0x5400],            // 0x50476d0b
  [9, 'prefilter', 'a', 5, 18, 16, 16, 5, 0x1600, 0x5600],       // 0x504753f6
  [10, 'map', 'a', 6, 19, 20, 0, 5, 0xc00, 0x4c00],              // 0x504755e9
  [11, 'ycc4', null, 0, null, 20, 16, 5],                        // 0x50472b56
  [12, 'art', 'a', 9, 22, 24, 0, 5, 0x800, 0x4800],              // 0x5047476d
  [13, 'artycc', null, 0, null, 24, 16, 5],                      // 0x50472b87
  [14, 'texture', 'a', 10, 23, 28, 0, 5, 0x2200, 0x6200],        // 0x50473a1d
  [15, 'siting', null, 0, null, 28, 16, 5],                      // 0x50472bb8
  ...[0, 1, 2, 3].map((k) => [16 + k, 'reduce', 'b', 16 + k, null, 32 + 4 * (k >> 1), 16 * (k & 1), 5]),    // 0x5047265c..0x5047282f
  ...[[27, 0x2800, 0x6800], [28, 0x9400, 0x9400], [29, 0x9600, 0x9600], [30, 0x9800, 0x9800]].map(([bit, page, page2], k) => [20 + k, 'resizer', 'a', bit, bit, 40 + 4 * (k >> 1), 16 * (k & 1), 5, page, page2]),   // 0x5047358d..0x50473670
].map(stage);
// the writers, whose halfwords have the stage in their low bits, the chroma form in bit 8 (a chroma sample for each
// pixel) and the select in bits 13..12: which level of a stage with several
const writers = (word, bits) => bits.map(([mask, bit, page], k) => ({ n: k + 1, on: [mask, one(bit)], field: [MAIN + word + 4 * (k >> 1), 16 * (k & 1)], page }));
const om1Outs = [...[1, 2, 3, 4, 5, 6].map((n) => ({ n, on: ['b', one(n - 1)], field: [0xcf0 + 4 * (n - 1 >> 1), 16 * (n - 1 & 1)], page: null })), { n: 8, on: ['b', one(18)], field: [0xcfc, 0], page: null }, { n: 9, on: ['b', one(19)], field: [0xcfc, 16], page: null }];

// A form: base; masks a and b, the registers of A and B; stages by number; outs; low: the stage number's bits in an
// output's halfword; strict: every bit of the masks is known, so that a stage that is on and on no route is refused.
// extra: the bits with no stage behind them, [name, mask, bit on the first pipeline, on the second]: the main page and
// the output block, on with any route; the map's distortion, A7, with the map, and A8 with the map or the
// lens' stage (X, E144's second noise pass of a still, A 0xb105, has it with that stage alone); the codec's side; `e144` B20 and B21, which
// come with the map or the noise on the mosaic (X); `e118` B20 with the codec (0x50475370, 0x50474a63), not a
// resizer's bit. second: what the second pipeline adds to a register of the main block, and its tone tables, which on
// e144 lie in the first half of the block (0x503563db), not at the first's + 0x800000
export const FORMS = {
  om1: { name: 'om1', base: 0x9c200000, masks: { a: 0x004, b: 0x014 }, stages: new Map(om1Stages.map((s) => [s.n, s])), outs: om1Outs, low: 0x3f, readers: [1, 2], strict: false },
  e144: { name: 'e144', base: 0x9f000000, masks: { a: 0x004, b: 0x00c }, stages: new Map(E144.map((s) => [s.n, s])), low: 0x1f, readers: [1], strict: true,
    outs: writers(56, [['b', 2, 0x3000], ['b', 3, 0x8000], ['b', 4, 0x8400], ['b', 5, 0x8800], ['b', 6, 0x8c00], ['b', 7, 0x9000]]),   // 0x503562e3
    extra: [['main', 'a', 13, 28], ['output', 'a', 12, 27], ['distortion', 'a', 7, 22], ['record', 'a', 8, 23], ['side', 'b', 20, 21], ...[8, 9, 10, 11, 12].map((b) => ['codec', 'b', b, b])],
    tables: { tone: 0xa400, luma: 0xb400 }, second: { main: 0x804000, tone: 0xd000 },
    blocks: { main: [MAIN, 0], colour: [0x1040, 0], noise: [0x1880, 0], noise64: [0x1884, 0] }, program: [0x10000, 0x18000] },
  e118: { name: 'e118', base: 0x9e000000, masks: { a: 0x004, b: 0x00c }, stages: new Map(E118.map((s) => [s.n, s])), low: 0x1f, readers: [1], strict: true,
    outs: writers(48, [['a', 31, 0x3800], ['b', 0, 0x8000], ['b', 1, 0x8400], ['b', 2, 0x8800], ['b', 3, 0x8c00], ['b', 4, 0x9000]]),   // 0x5047bb5f
    extra: [['main', 'a', 13, 26], ['output', 'a', 12, 25], ['distortion', 'a', 7, 20], ['record', 'a', 8, 21], ['codec', 'b', 20, 20], ...[9, 10, 11, 12, 13].map((b) => ['codec', 'b', b, b])],
    tables: { tone: 0xa400 }, second: { main: 0x4000, tone: 0xcc00 },
    blocks: { main: [MAIN, 0], colour: [0x1834, 0], noise: [0x142c, 0] }, program: [0x10000, 0x18000] },
};
// The levels stage's words, one builder on the three (E144 0x503bd4b1, E118 0x504b9cd1, E143 0x504efd1d): source kind,
// the black's scale, the gains' exponent, two words of blacks, two of gains, what is added, the limits; site: the word
// of the first site (e144 and e118 have it in the colour stage's word, colour + 0 bits 1..0)
const nine = (at, site = null) => ({ kind: at, scale: at + 4, exp: at + 8, black: at + 0xc, gain: at + 0x14, add: at + 0x1c, limit: at + 0x20, site });
FORMS.om1.levels = nine(0xd7c, 0xda0); FORMS.e144.levels = nine(0x568); FORMS.e118.levels = nine(0x560);

const NAMES = { side: 'the bit that comes with the map', distortion: 'the map\'s distortion', record: 'the distortion\'s record' };
// the first pipeline's or, with pipe 1, the second's
const bitOf = (s, pipe) => (pipe ? s.on2 : s.on);
// r(off): a word of the block. The outputs, [{output, stages: [the one it is taken from, ..., the reader], ops: their
// names, full, select}], or the reason the words are no route: a stage that is off or that there is none of, a loop
// and, on a form whose bits are all known, a stage or a bit that is on and on no route. pipe: 1 for the second pipeline
export const routeOf = (form, r, pipe = 0) => said(() => route(form, r, pipe));
export function route(form, r, pipe = 0) {
  const { masks, stages, outs: all, low } = form, on = ([m, bit]) => (r(masks[m]) & bit) !== 0, to = pipe ? form.second.main : 0;
  const field = ([word, shift, width]) => (r(word + to) >>> shift) & (one(width) - 1), at = ([word, shift]) => reg(word + to + (shift >> 3));
  const outs = all.filter((o) => on(o.on));
  if (!outs.length) no(`${reg(masks.b)} ${hex8(r(masks.b))}: no output`);
  const got = outs.map((o) => {
    const v = r(o.field[0] + to) >>> o.field[1] & 0xffff, seen = [];
    for (let n = v & low; ; n = field(stages.get(n).field)) {
      const s = stages.get(n), from = seen.length ? `stage ${seen.at(-1)}'s field ${at(stages.get(seen.at(-1)).field)}` : `the output ${o.n}'s field ${at(o.field)}`;
      if (!s) no(`${from}: no stage ${n}`);
      if (seen.includes(n)) no(`${from}: stage ${n} again`);
      const bit = bitOf(s, pipe);
      if (s.on && !bit) no(`${from}: stage ${n} (${s.op}), which the second pipeline has not`);
      if (bit && !on(bit)) no(`${from}: stage ${n}, which ${reg(masks[bit[0]])} ${hex8(r(masks[bit[0]]))} has off`);
      seen.push(n);
      if (form.readers.includes(n)) break;
    }
    return { output: o.n, stages: seen, ops: seen.map((n) => stages.get(n).op), full: (v & 0x100) !== 0, select: v >>> 12 & 3 };
  });
  if (form.strict) idle(form, r, pipe, got);
  return got;
}
// what is on in the masks and on no route
function idle(form, r, pipe, outs) {
  const { masks, stages, extra } = form, used = new Set(outs.flatMap((o) => o.stages)), ops = new Set(outs.flatMap((o) => o.ops)), left = { a: r(masks.a), b: r(masks.b) };
  const take = ([m, bit]) => { const was = left[m] & bit; left[m] = (left[m] & ~bit) >>> 0; return was !== 0; };
  for (const o of form.outs) take(o.on);
  for (const s of stages.values()) {
    const bit = bitOf(s, pipe);
    if (bit && take(bit) && !used.has(s.n)) no(`stage ${s.n} (${s.op}) is on and on no output's route`);
  }
  for (const [what, m, b1, b2] of extra) {
    const was = take([m, one(pipe ? b2 : b1)]);
    if (what === 'main' || what === 'output') { if (!was) no(`${reg(masks[m])} ${hex8(r(masks[m]))}: the ${what} block off under a route`); }
    else if (was && what === 'record' && !ops.has('map') && !ops.has('lens')) no(`${NAMES.record} (${reg(masks[m])} ${hex8(r(masks[m]))}) without the map or the lens' stage`);
    else if (was && what === 'distortion' && !ops.has('map') || was && what === 'side' && !ops.has('map') && !ops.has('rawnoise')) no(`${NAMES[what]} (${reg(masks[m])} ${hex8(r(masks[m]))}) without ${what === 'side' ? 'the map or the noise on the mosaic' : 'the map'}`);
  }
  for (const m of ['a', 'b']) if (left[m]) no(`${reg(masks[m])} ${hex8(r(masks[m]))}: the bits ${hex8(left[m])}, which no stage of ${form.name}'s ${pipe ? 'second' : 'first'} pipeline has`);
}
// whether the codec's side is on
export const codecOn = (form, r) => form.extra.some(([what, m, bit]) => what === 'codec' && r(form.masks[m]) & one(bit));
// the register that a word n of a block of the library's image goes to (its copies: E144 0x503569ef, 0x50356aa3,
// 0x50356ba0; E118 0x5047c184, 0x5047c232, 0x5047c40a); e144's noise stage leaves a word out after its 60
export const registerOf = (form, block, n) => (form.blocks[block === 'noise' && n >= 64 && form.blocks.noise64 ? 'noise64' : block][0] + n);
