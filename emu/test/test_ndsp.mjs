// The image engine's DSP core and its programs on E143, E146 and E147 (src/dev/ndsp/, src/fw/dspprog.mjs;
// docs/hle-gaps/4.6.md 4.6.41)
//   ndspUnits    (firmware-free) bundles made here: each slot's fields, what the decoder refuses by name, when a result can be
//                read by its own slot and by another, a loop, a call and the two jumps with the bundles that still run, a
//                sum of 32 bits in halves, a chain of accumulating multiplies, the transfers, and what a run refuses
//   ndspPrograms (the user's firmware) the items: how many, and every bundle of the items 2 to 16 and 18 to 20 is known, and
//                what is not in the items 0, 1 and 17; a
//                changed bundle is refused
//   ndspJobs     (the user's firmware) the programs run on small frames made up here against ndspjobs.mjs's formulas: job 9
//                bit for bit; jobs 19 and 18 to the last bit of their fixed numbers; job 2 bit for bit, first merge and
//                later ones, with and without the test of the neighbours, two tiles, the four orders of the sites, its levels.
//                The controls are formulas that differ in one thing each, which must not agree, and a program with one
//                operation changed
//   ndspModel    (--dsp model, src/lab/dspmodel.mjs) Live ND's still on E143 and E147, LIVE COMP on E143 and Live GND's still
//                on E146, each beside the same shot with the stand-in: the programs' runs, the picture, the stand-ins named, also
//                after a power cycle; the scene's hot pixels in Live ND's frames and not in Live GND's; LIVE COMP refused where
//                each frame has the whole composite time, and a session without a native CPU 2 or TAKE. The controls: the
//                default session has no such run, and a changed program stops the session by its name
//   node emu/test/test_ndsp.mjs [units|programs|jobs|session]...     (OM_EMU_MODEL=E143, E146 or E147 for the last three)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { BUNDLE, NdspRefused, codeLength, decodeBundle, text } from '../src/dev/ndsp/decode.mjs';
import { BYTES, LANES, NdspCore } from '../src/dev/ndsp/core.mjs';
import { PACKING, pack, unpack } from '../src/dev/ndsp/pack.mjs';
import { hexDigits } from '../src/util/hex.mjs';
import { DspModel, dspRead, dspRefusal, pixelsOff } from '../src/lab/dspmodel.mjs';
import { RecFile } from '../src/lab/rec.mjs';
import { Memory, itemCount, job2, job9, job18, job19, packed, pixels, program, sequence, want2, want9, want18, want19 } from './ndspjobs.mjs';
import { notRun } from './testrun.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const refused = (f) => { try { f(); return ''; } catch (e) { if (!(e instanceof NdspRefused)) throw e; return e.message; } };

// ---- bundles by hand: a slot's operation as [slot, op, m or q, destination, the bits under it]
const PLACE = { A: [0, 40, 39, 32], B: [48, 40, 39, 32], C: [96, 36, 0, 29], D: [140, 28, 0, 21], E: [176, 32, 30, 23], F: [216, 32, 30, 23] };
export function assemble(...bundles) {
  const out = new Uint8Array(bundles.length * BUNDLE);
  bundles.forEach((list, n) => {
    let w = 0n;
    for (const slot of 'ABCDEF') {
      const [at, op, mode, dst] = PLACE[slot], [, code = 0x40, m = 0, d = 0, v = 0] = list.find(([s]) => s === slot) ?? [];
      w |= (BigInt(code) << BigInt(op) | BigInt(m) << BigInt(mode) | BigInt(d) << BigInt(dst) | BigInt(v)) << BigInt(at);
    }
    for (let i = 0; i < BUNDLE; i++) out[n * BUNDLE + i] = Number(w >> BigInt(8 * i) & 255n);
  });
  return out;
}
const HALT = ['F', 0x40, 2], k = (slot, d, v) => (slot === 'E' || slot === 'F' ? [slot, 0x90, 0, d, v & 0xffff] : [slot, 0x02, 0, d, v >>> 0]);
const sr = (n, v) => ['F', 0x5c, 1, 0, v << 9 | n];
const ran = (bundles, memory = new Memory()) => { const c = new NdspCore(assemble(...bundles, [], [], [], [], [], [], [], [HALT]), memory); c.run(1000); return c; };

export function ndspUnits() {
  const t = tester(), { ok } = t, says = (l) => decodeBundle(assemble(l), 0).map((o) => `${o.slot} ${text(o)}`).join(' | ');
  // each slot, first to last bits
  for (const [list, want] of [
    [[k('A', 127, 0xfffffff0)], 'A const s127, #4294967280'], [[['B', 0x24, 1, 5, 3 << 20 | 15 << 16]], 'B or s5, s99, s111'],
    [[['C', 0xc7, 0, 112, 8 << 25 | 2 << 17 | 97 << 6]], 'C vmuluu v112:v97, v88, s82'], [[['D', 0xb8, 0, 77, 13 << 17 | 2 << 13 | 31]], 'D vshift v77, v77, v66, #31'],
    [[['E', 0xa4, 0, 6, 4 << 18 | 0xfffe]], 'E addi s6, s36, #-2'], [[['F', 0x1c, 0, 0, 5 << 25 | 114 << 11 | 1]], 'F vld v114, [s5], +1'],
    [[['A', 0xbd, 0, 116, 4 << 28 | 1 << 20], sr(0xf4, 40)], 'F sr f4, 40 | A vmed v116, v116, s113, #0'], [[], ''],
  ]) ok(says(list) === want, `${want}: ${says(list)}`);
  // the accumulating multiply's own split: its three results, three accumulators and two operands
  const mac = (lo, hi, up, al, ah, au, a, b) => { const v = (lo - 64) * 2 ** 30 + (hi - 64) * 2 ** 24 + (up - 64) * 2 ** 18 + (al - 80) * 2 ** 15 + (ah - 80) * 2 ** 12 + (au - 80) * 2 ** 9 + (a - 80) * 32 + (b - 80) * 2; return ['C', 0xeb, 0, Math.floor(v / 2 ** 29), v % 2 ** 29]; };
  ok(says([mac(84, 83, 82, 81, 80, 87, 89, 95)]) === 'C vmacuu v84:v83:v82, v81:v80:v87 + v89 * v95', says([mac(84, 83, 82, 81, 80, 87, 89, 95)]));
  // refusals: an operation, a bit outside its form, an empty slot's bits, a special register's bit 8, a jump's target
  for (const [list, why] of [
    [[['A', 0xff]], /program at 0x00000: A ff\.0 .*no operation known/], [[['B', 0x20, 0, 5, 1]], /B 20\.0 .*the bits 00000001 are not of its form/],
    [[['D', 0x40, 0, 1]], /an empty slot with bits set/], [[['F', 0x5c, 1, 0, 0x104]], /F 5c\.1/], [[['F', 0x50, 0, 0, 2 << 8]], /the target 0x00020 is not a bundle/], [[['F', 0x50, 0, 0, 1 << 8]], /the target 0x00010 is not a bundle/],
    [[['A', 0xc4, 0, 1, 1]], /A c4\.0/],
  ]) { const e = refused(() => says(list)); ok(why.test(e), `${why}: ${e}`); }

  // latency: s112 is A's, and read by A one bundle after it is written, by no other; s96 is B's
  const early = ran([[k('A', 112, 1), k('B', 96, 1)], [], [k('A', 112, 2), k('A', 96, 2)], [['A', 0, 0, 1, 0], ['B', 0, 0, 2, 0]], [['B', 0, 0, 3, 0]]]);
  ok(early.s[1] === 2 && early.s[2] === 1 && early.s[3] === 1, `a result is there for its slot in the next bundle: ${early.s.slice(1, 4)}`);
  const cross = ran([[k('B', 96, 1)], [], [k('A', 96, 2)], [['B', 0, 0, 2, 0]], [['B', 0, 0, 3, 0]]]);
  ok(cross.s[2] === 1 && cross.s[3] === 2, `and for another slot in the second: ${cross.s.slice(2, 4)}`);
  // a loop of 3 turns over one bundle, three bundles on; a plain jump runs one more bundle, one on a condition two, a
  // call one and comes back to the second after it, a return two
  const inc = (r) => ['E', 0xa4, 0, r, (r - 32) << 18 | 1], at = (n) => n * 2 << 8, F0 = [k('E', 40, 0), k('F', 9, 3)];
  const loop = ran([F0, [], [['F', 0x54, 0, 0, 9 << 25 | at(5)]], [], [], [inc(40)]]);
  ok(loop.s[40] === 3, `a loop of 3: ${loop.s[40]}`);
  const jump = ran([F0, [], [['F', 0x50, 0, 0, at(7)]], [inc(40)], [inc(40)], [inc(40)], [inc(40)]]);
  ok(jump.s[40] === 1, `one bundle after a jump: ${jump.s[40]}`);
  const jumpnz = ran([F0, [], [['F', 0x50, 1, 0, 9 << 25 | at(7)]], [inc(40)], [inc(40)], [inc(40)], [inc(40)]]);
  ok(jumpnz.s[40] === 2, `two after one on a condition: ${jumpnz.s[40]}`);
  const call = new NdspCore(assemble(F0, [], [['F', 0x58, 0, 0, at(8)]], [inc(40)], [inc(40)], [], [HALT], [], [['F', 0x54, 1]], [inc(40)], [inc(40)], [inc(40)]), new Memory());
  call.run(100);
  ok(call.s[40] === 4 && call.cycle === 10, `a call with one bundle, its return with two: ${call.s[40]} after ${call.cycle}`);
  ok(/a loop of 0 turns/.test(refused(() => ran([[k('F', 9, 0)], [], [['F', 0x54, 0, 0, 9 << 25 | at(5)]], [], [], []]))) && /a jump in the bundles after another/.test(refused(() => ran([[], [['F', 0x50, 0, 0, at(5)]], [['F', 0x50, 0, 0, at(5)]], [], [], []]))) && /a return without a call/.test(refused(() => ran([[['F', 0x54, 1]]]))), 'a loop of no turns, a jump after a jump and a return without a call: refused');

  // 0x0001ffff + 1 in halves: the carry goes over s113. A field of 0 is s64, no "none"
  const vec = (slot, r, v) => (slot === 'B' ? ['B', 0x84, 0, r, v << 16 >>> 0] : ['E', 0xc8, 0, r, v]);
  const sum = ran([[vec('B', 96, 0xffff), k('A', 99, 0)], [vec('B', 97, 1)], [vec('B', 113, 1)], [vec('B', 114, 0)], [], [['B', 0xc8, 0, 1, 0 << 28 | 1 << 24 | 3 << 20 | (113 - 64) << 9]], [], [['A', 0xe0, 0, 2, 1 << 28 | 2 << 24 | 1 << 20 | 1 << 9]]]);
  ok(sum.v[1][31] === 0 && sum.v[2][31] === 2 && sum.s[113] === -1 && sum.s[65] === 0, `a carry: ${sum.v[2][31]}:${sum.v[1][31]}, ${sum.s[113]}`);
  const s64 = (a) => ran([[vec('B', 96, a), k('A', 99, 0)], [vec('B', 97, 1)], [k('B', 64, 5)], [], [], [['B', 0xc8, 0, 1, 1 << 24 | 3 << 20]], [], [], []]).s[64];
  ok(s64(0xffff) === -1 && s64(7) === 0, `a carry to s64: ${s64(0xffff)}, ${s64(7)}`);
  // two accumulating multiplies in neighbouring bundles: 3 x 5 + 7, and the next takes its sum
  const chain = ran([[vec('E', 81, 3), k('F', 1, 0)], [vec('E', 82, 5)], [vec('E', 80, 7)], [vec('E', 83, 0)], [], [mac(84, 85, 86, 80, 83, 83, 81, 82)], [mac(87, 88, 89, 84, 85, 86, 81, 82)]]);
  ok(chain.v[84][0] === 22 && chain.v[87][5] === 37 && chain.v[88][5] === 0, `a chain: ${chain.v[84][0]}, ${chain.v[87][5]}`);

  operations(ok);
  chains(ok);

  // a run's refusals: a register no operation wrote, a result without a known meaning, a division by 0,
  // a line past the memory, a store past the parameters; a program that does not end
  const need = (re, ...b) => { const e = refused(() => ran(b)); ok(re.test(e), `${re}: ${e || 'ran'}`); };
  need(/s112 is read, which no operation has written/, [['A', 0, 0, 1, 0]]);
  need(/s80 is read, whose value is a result with no known meaning/, [vec('E', 112, 1)], [], [], [['A', 0xc4, 0, 1, 1 << 16 | 16 << 9]], [], [], [['C', 0, 0, 1, 0]]);
  need(/a division by 0/, [k('A', 80, 1)], [k('A', 81, 0)], [], [['C', 0x24, 0, 1, 1 << 13]]);
  need(/line 1024 of slot F's memory/, [k('F', 5, 1024)], [], [['F', 0x18, 0, 0, 5 << 25]]);
  need(/4 bytes at 16384 of the parameters' memory/, [k('F', 5, BYTES)], [], [['F', 0x10, 0, 0, 5 << 25]]);
  ok(/10 bundles run without an end/.test(refused(() => new NdspCore(assemble([['F', 0x50, 0, 0, 0]], [], []), new Memory()).run(10))), 'a program without an end');

  // the transfers: two packed rows of 40 pixels in to F's lines 2 and 4, one row out of them from E's; what is not known
  const memory = new Memory(), rnd = sequence(5), src = Uint16Array.from({ length: 80 }, () => rnd(4096));
  memory.add(0x1000, packed(40, 2, (x, y) => src[y * 40 + x]));
  const dst = memory.add(0x2000, new Uint8Array(64)), into = (more = []) => [[sr(2, 0x14)], [sr(3, 4)], [sr(4, 2)], [sr(6, 128)], [sr(7, 64)], [sr(8, 128)], [sr(9, 64)], [sr(10, 2)], [sr(5, 0x1000)], ...more, [sr(0, 0)]];
  const inn = ran(into(), memory), lanes = (y) => inn.lines.F.subarray((2 + 2 * y) * LANES, (2 + 2 * y) * LANES + 40);
  ok([0, 1].every((y) => lanes(y).every((x, i) => x === src[y * 40 + i])), `rows in: ${lanes(1)}`);
  const cut = ran(into([[sr(13, 8)]]), memory);
  ok(cut.lines.F[2 * LANES] === src[8] && cut.lines.F[4 * LANES] === src[48], 'eight pixels left out at each row\'s start');
  const out = (form) => ran([[vec('E', 32, 7), k('A', 33, 3)], [], [], [['E', 0x08, 0, 0, 1 << 25]], [sr(0x12, form)], [sr(0x13, 4)], [sr(0x14, 3)], [sr(0x16, 0)], [sr(0x17, 0)], [sr(0x18, 64)], [sr(0x19, 48)], [sr(0x1a, 1)], [sr(0x15, 0x2000)], [sr(0x10, 1)]], memory);
  out(0x23);
  ok(pixels(dst, 40, 1).slice(0, 30).every((x) => x === 7) && dst[48] === 0, 'a row out of E\'s lines');
  ok(/channel 1: the form 0x24/.test(refused(() => out(0x24))) && /channel 0: the word 40 in its register d/.test(refused(() => ran(into([[sr(13, 40)]]), memory))) && /channel 0: the mode 8/.test(refused(() => ran(into([[sr(3, 8)]]), memory))) && /the special register 0b/.test(refused(() => ran([[sr(11, 0)]]))), 'a form, a word, a mode and a register that are not known: refused');

  // --dsp model's own: the pixels that differ, the values it takes, more frames than are held
  const a = packed(20, 1, (x) => 100 + x), b = packed(20, 1, (x) => 100 + x + (x === 3 || x === 18 ? 0x800 : 0));
  ok(pixelsOff(a, a) === 0 && pixelsOff(a, b) === 2, `the pixels of two frames that differ: ${pixelsOff(a, b)}`);
  ok(dspRefusal('stand-in', 'stand-in') === null && /^dsp .*other.*: stand-in or model$/.test(dspRefusal('other') ?? '') && dspRefusal('model', 'stand-in') !== null && dspRefusal('model', 'auto', 'stand-in') !== null && dspRefusal('model', 'auto', 'auto', 'stand-in') !== null, `what --dsp takes: ${dspRefusal('other')}; ${dspRefusal('model', 'stand-in')}`);
  const many = new DspModel(null, null), w = new Uint8Array(BYTES), why = (f) => { try { f(); return ''; } catch (e) { return `${e.name}: ${e.message}`; } };
  w[0] = 17;
  ok(/job 19: the lab has taken no frame/.test(why(() => many.series(19, w, null))), 'a series with no frame is refused');
  many.frame = () => new Uint8Array(16);
  ok(/FirmwareError: --dsp model: job 19: 17 frames, which are not held at once/.test(why(() => many.series(19, w, null))), `17 frames: ${why(() => many.series(19, w, null))}`);
  w[0] = 16;
  ok(why(() => many.series(19, w, null)) === '', 'and 16 are taken');
  modelUnits(ok);
  return { checks: t.checks, bad: t.bad };
}

// each operation that the jobs 3 to 8, 10 to 16 and 20 have beside those of 2, 9, 18 and 19 (4.6.43), on vectors loaded from a
// memory: op [slot, code, m] of the vectors x, y, z and the scalars s, t gives `want` in each lane, or as a scalar
function operations(ok) {
  const S16 = (v) => v << 16 >> 16, lanes = (f) => Uint16Array.from({ length: LANES }, (_, i) => f(i)), X = lanes((i) => [0, 1, 5, 0x7fff, 0x8000, 0xffff, 300, 0xff00][i % 8] + (i > 7 ? i : 0)), Y = lanes((i) => [3, 0xffff, 5, 2, 0x8000, 1, 0x7fff, 40][i % 8]), Z = lanes((i) => i % 7);
  const sat = (v) => Math.max(-32768, Math.min(32767, v)), bank = { A: 112, B: 96, C: 80, D: 64, E: 32, F: 0 };
  // x, y, z in the slot's vectors 1, 2, 3 (three lines of F's memory, moved in by a DMA of whole lines), s and t its scalars 4 and 5
  const go = (slot, code, m, bits, s = 0, t = 0) => {
    const memory = new Memory(), b = bank[slot], in3 = new Uint16Array(3 * LANES); [X, Y, Z].forEach((v, i) => in3.set(v, i * LANES)); memory.add(0x1000, new Uint8Array(in3.buffer));
    const load = [sr(2, 0x14), sr(3, 0), sr(4, 2), sr(6, 64), sr(7, 64), sr(8, 64), sr(9, 64), sr(10, 3), sr(5, 0x1000), sr(0, 0), k('F', 6, 2)].map((o) => [o]);
    const vld = [1, 2, 3].map((r) => [['F', 0x1c, 0, 0, 6 << 25 | (b + r) << 11 | 1]]), scalar = [[k('A', b + 4, s), k('B', b + 5, t)], []];
    return ran([...load, [], ...vld, [], [], [], [], ...scalar, [[slot, code, m, 7, bits]]], memory);
  };
  const v = (slot, a, b = null) => (slot === 'D' ? a << 17 | (b ?? 0) << 13 : slot === 'C' ? a << 25 | (b ?? 0) << 21 : (a << 28 | (b ?? 0) << 24) >>> 0), s3 = { A: 4 << 20, B: 4 << 20, C: 4 << 17, D: 4 << 9 };
  const each = (name, slots, code, m, extra, want, s = 0, t = 0) => { for (const slot of slots) { const c = go(slot, code, m, (v(slot, 1, extra.y ? 2 : null) + (extra.s ? s3[slot] : 0) + (extra.more ?? 0)) >>> 0, s, t), got = c.v[7], w = lanes((i) => want(X[i], Y[i], i, Z[i])); ok(got.every((g, i) => g === w[i]), `${slot} ${code.toString(16)}.${m} ${name}: ${got.slice(0, 8)}, want ${w.slice(0, 8)}`); } };
  const y = { y: 1 }, s = { s: 1 };
  each('sum without sign, held', 'AB', 0xa1, 1, y, (a, b) => Math.min(a + b, 65535)); each('difference without sign, held', 'AB', 0xa5, 1, y, (a, b) => Math.max(a - b, 0)); each('the same with a scalar', 'AB', 0xa7, 1, s, (a) => Math.max(a - 200, 0), 200);
  each('the distance', 'AB', 0xa4, 1, y, (a, b) => Math.abs(S16(a) - S16(b))); each('to a scalar', 'AB', 0xa6, 1, s, (a) => Math.abs(S16(a) - 7), 7); each('size', 'AB', 0x86, 0, {}, (a) => Math.abs(S16(a))); each('negative', 'AB', 0x86, 1, {}, (a) => -a);
  each('and', 'AB', 0xa8, 0, y, (a, b) => a & b); each('or', 'AB', 0xa8, 1, y, (a, b) => a | b); each('and with a scalar', 'AB', 0xaa, 0, s, (a) => a & 0xff0, 0xff0); each('or with a scalar', 'AB', 0xaa, 1, s, (a) => a | 0xff0, 0xff0);
  for (const [i, f] of [Math.max, Math.min].entries()) {
    each('of two, signed', 'AB', 0xac + i, 0, y, (a, b) => f(S16(a), S16(b))); each('of two, unsigned', 'AB', 0xac + i, 1, y, (a, b) => f(a, b)); each('with a scalar, signed', 'AB', 0xae + i, 0, s, (a) => f(S16(a), -3), -3); each('with a scalar, unsigned', 'AB', 0xae + i, 1, s, (a) => f(a, 0xfffd), -3);
    each('C, unsigned', 'C', 0xa1 + 2 * i, 0, y, (a, b) => f(a, b)); each('C with a scalar', 'C', 0xa4 + 2 * i, 0, s, (a) => f(S16(a), 9), 9); each('C with a scalar, unsigned', 'C', 0xa5 + 2 * i, 0, s, (a) => f(a, 0x9000), 0x9000);
  }
  const median = (...l) => l.map(S16).sort((a, b) => a - b)[1];
  each('median of vectors', 'A', 0xb8, 0, { y: 1, more: 3 << 5 }, (a, b, i, c) => median(a, b, c)); each('with a scalar', 'A', 0xb9, 0, { y: 1, more: 4 << 16 }, (a, b) => median(a, b, 6), 6); each('with a number', 'A', 0xba, 0, { y: 1, more: 0xfff }, (a, b) => median(a, b, 4095));
  each('of two scalars', 'A', 0xbc, 0, { s: 1, more: 5 << 16 }, (a) => median(a, 90, -90), 90, -90); each('of a scalar and 0', 'A', 0xbd, 0, s, (a) => median(a, 77, 0), 77); each('of two numbers', 'A', 0xbe, 0, { more: (0x3ffb * 2 ** 14 + 255) }, (a) => median(a, -5, 255));
  for (const [on, name] of [[1, 'the first'], [0, 'the second']]) {
    each(`${name} vector whole`, 'AB', 0xb1, 0, { y: 1, more: 4 << 16 }, (a, b) => (on ? a : b), on); each(`${name}, the other a scalar`, 'AB', 0xb3, 0, { s: 0, more: 5 << 20 | 4 << 16 }, (a) => (on ? a : 9), on, 9);
    each(`D, ${name}`, 'D', 0x9a, 0, { y: 1, more: 4 << 5 }, (a, b) => (on ? a : b), on); each(`D, ${name}, a scalar`, 'D', 0x9e, 0, { more: 5 << 9 | 4 << 5 }, (a) => (on ? a : 9), on, 9);
  }
  // shifts by a scalar, a number and lanes; the rounded ones of a value between two
  const shifts = [[0, 0, (a, n) => S16(a) >> n], [0, 1, (a, n) => a >>> n], [1, 0, (a, n) => a << n], [2, 0, (a, n) => Math.floor(S16(a) / 2 ** n + 0.5)], [2, 1, (a, n) => Math.floor(a / 2 ** n + 0.5)], [3, 0, (a, n) => sat(S16(a) * 2 ** n)]];
  for (const [i, m, f] of shifts) { each('shift by a scalar', 'AB', 0xc0 + i, m, s, (a) => f(a, 3), 3); each('by a number', 'AB', 0xc4 + i, m, { more: 5 << 16 }, (a) => f(a, 5)); each('by lanes', 'A', 0xc8 + i, m, { y: 0, more: 3 * 2 ** 24 }, (a, b, j, n) => f(a, n)); }
  // 32 bits, x the low halves and y the high: rounded and held, cut and held, rounded, cut
  for (const [i, half, held] of [[0, 1, 1], [1, 0, 1], [2, 1, 0], [3, 0, 0]]) for (const m of [0, 1]) {
    const f = (a, b, n) => { const t = m ? b * 65536 + a : S16(b) * 65536 + a, q = Math.floor(t / 2 ** n + (half ? 0.5 : 0)); return held ? (m ? Math.min(q, 65535) : sat(q)) : q; };
    each('narrowed by a scalar', 'A', 0xd0 + i, m, { y: 1, s: 1 }, (a, b) => f(a, b, 6), 6); each('by a number', 'A', 0xd4 + i, m, { y: 1, more: 19 << 1 }, (a, b) => f(a, b, 19)); each('by lanes', 'A', 0xd8 + i, m, { y: 1, more: 3 << 5 }, (a, b, j, n) => f(a, b, n));
  }
  each('sum with a carry a lane, held', 'A', 0xe1, 0, { y: 1, s: 1 }, (a, b, i) => sat(S16(a) + S16(b) + (0x5555 >>> i & 1)), 0x5555);
  each('high halves in turn', 'CD', 0xa9, 0, y, (a, b, i) => (i & 1 ? Y : X)[16 + (i >> 1)]); each('even lanes', 'CD', 0xaa, 0, y, (a, b, i) => (i < 16 ? X : Y)[2 * i % 32]); each('odd lanes', 'CD', 0xab, 0, y, (a, b, i) => (i < 16 ? X : Y)[2 * i % 32 + 1]);
  each('a scalar into lane 9', 'C', 0x94, 0, { s: 1, more: 9 << 8 }, (a, b, i) => (i === 9 ? 1234 : a), 1234); each('D, lane 9', 'D', 0xb0, 0, { s: 1, more: 9 }, (a, b, i) => (i === 9 ? 1234 : a), 1234);
  each('into the lane of a scalar', 'C', 0x90, 0, { s: 1, more: 5 << 13 }, (a, b, i) => (i === 11 ? 1234 : a), 1234, 11); each('D, the same', 'D', 0xac, 0, { s: 1, more: 5 << 5 }, (a, b, i) => (i === 11 ? 1234 : a), 1234, 11);
  each('lanes by a vector of numbers', 'D', 0x90, 0, { more: 3 << 13 }, (a, b, i, c) => X[c]); each('a mask to 0 and -1', 'D', 0x86, 0, { s: 0, more: (4 << 9) - (1 << 17) }, (a, b, i) => -(0x80000005 >>> i & 1), 0x80000005); each('to 0 and 1', 'D', 0x87, 0, { more: (4 << 9) - (1 << 17) }, (a, b, i) => 0x80000005 >>> i & 1, 0x80000005);
  for (const by of [0, 5, 32]) each(`two vectors from lane ${by}`, 'D', 0xb4, 0, { y: 1, s: 1 }, (a, b, i) => [...X, ...Y][i + by % 32], by);
  for (const [q, f] of [[2, (i) => -(5 >>> i & 1)], [3, (i) => 5 >>> i & 1]]) for (const slot of 'EF') { const c = go(slot, 0xc0, q, 4 << 18, 5); ok(c.v[7].every((g, i) => g === (f(i) & 0xffff)), `${slot} c0.${q} a mask in lanes: ${c.v[7].slice(0, 4)}`); }
  // scalars
  const one = (name, slot, code, m, bits, s0, t0, want) => { const c = go(slot, code, m, bits >>> 0, s0, t0); ok(c.s[7] === (want | 0), `${slot} ${code.toString(16)}.${m} ${name} of ${s0}, ${t0}: ${c.s[7]}, want ${want | 0}`); };
  const B2 = 4 << 20 | 5 << 16, B1 = 4 << 20, I = (n) => n & 0xffff, U = (a) => a >>> 0;
  for (const [a, b] of [[-7, 3], [100, 9], [-1, 31]]) {
    for (const [name, code, m, want] of [['max', 0x28, 0, Math.max(a, b)], ['min', 0x28, 1, Math.min(a, b)], ['asr', 0x2c, 0, a >> b], ['lsr', 0x2c, 1, a >>> b], ['shl', 0x2d, 0, a << b], ['eq', 0x30, 0, +(a === b)], ['ne', 0x30, 1, +(a !== b)]]) one(name, 'B', code, m, B2, a, b, want);
    for (const [name, code, m, want] of [['size', 4, 0, Math.abs(a)], ['not', 4, 1, ~a]]) one(name, 'B', code, m, B1, a, b, want);
    for (const [name, code, m, want] of [['or', 0x26, 1, a | -8], ['xor', 0x27, 0, a ^ -8], ['max', 0x2a, 0, Math.max(a, -8)]]) one(`${name} with a number`, 'B', code, m, B1 | I(-8), a, b, want);
    one('division without sign', 'C', 0x25, 0, 4 << 17 | 5 << 13, a, b, U(a) / b); one('its rest', 'C', 0x27, 0, 4 << 17 | 5 << 13, a, b, U(a) % b);
    for (const slot of 'EF') {
      for (const [name, code, q, want] of [['asr', 0xa0, 2, a >> b], ['lsr', 0xa0, 3, a >>> b], ['shl', 0xa1, 0, a << b], ['below without sign', 0xa9, 0, +(U(a) < b)], ['not above', 0xa9, 2, +(U(a) <= b)]]) one(name, slot, code, q, 4 << 18 | 5 << 13, a, b, want);
      for (const [name, code, q, want] of [['or with a number', 0xa5, 2, a | 24], ['below a number', 0xad, 0, +(U(a) < 100)], ['not above one', 0xad, 2, +(U(a) <= 100)]]) one(name, slot, code, q, 4 << 18 | (code === 0xa5 ? 24 : 100), a, b, want);
      for (const [name, q, want] of [['size', 1, Math.abs(a)], ['not', 2, ~a], ['negative', 3, -a]]) one(name, slot, 0x80, q, 4 << 18, a, b, want);
    }
  }
  for (const slot of 'EF') { one('sum modulo a number', slot, 0xb2, 0, 4 << 18 | 5 << 13 | 12, 10, 7, 5); one('the next modulo one', slot, 0xb6, 0, 4 << 18 | 12, 11, 0, 0); one('sum modulo a scalar', slot, 0xb0, 0, 4 << 18 | 5 << 13 | 5 << 8, 10, 7, 3); }
  for (const [slot, code, wide] of [['C', 0x2c, S16], ['C', 0x2d, (x) => x], ['D', 0x0c, S16], ['D', 0x0d, (x) => x]]) one(`lane 4`, slot, code, 0, v(slot, 1) + (slot === 'C' ? 4 << 8 : 4), 0, 0, wide(X[4]));
  for (const [slot, code, wide] of [['C', 0x28, S16], ['C', 0x29, (x) => x], ['D', 0x08, S16], ['D', 0x09, (x) => x]]) one('the lane of a scalar, modulo 32', slot, code, 0, v(slot, 1) + s3[slot], 36, 0, wide(X[4]));
  one('the greatest lane', 'D', 0x18, 0, v('D', 1), 0, 0, Math.max(...Array.from(X, S16))); one('the least', 'D', 0x1a, 0, v('D', 1), 0, 0, Math.min(...Array.from(X, S16))); one('the sum of lanes', 'D', 0x10, 0, v('D', 3), 0, 0, Z.reduce((a, b) => a + b, 0));
  { const put = go('C', 0x90, 0, v('C', 1) + (5 << 17) + (4 << 13), 36, 9).v[7], perm = go('D', 0x90, 0, v('D', 1, 2)).v[7];
    ok(put.every((x, i) => x === (i === 4 ? 9 : X[i])), `a scalar into lane 36, which is lane 4: ${put}`);
    ok(perm.every((x, i) => x === (Y[i] < LANES ? X[Y[i]] : 0)), `lanes in another order, 0 for a number beyond 31: ${perm}`); }
  // one line into two registers; slot E's bytes are its own; an odd shift and a quotient by 0 are the run's `odd`
  const two = ran([[k('F', 5, 3), vec7('E', 32)], [], [k('E', 33, 3)], [], [['E', 0x08, 0, 0, 1 << 25]], [], [['E', 0x1e, 0, 0, 1 << 25 | 91 << 18 | 90 << 11 | 1]]]);
  ok(two.v[90][31] === 7 && two.v[91][0] === 7 && two.s[33] === 4, `one line into v90 and v91: ${two.v[90][31]}, ${two.v[91][0]}, the base ${two.s[33]}`);
  const own = ran([[k('E', 33, 64), k('F', 1, 64)], [k('F', 2, 9)], [k('E', 34, 5)], [], [['F', 0, 0, 0, 1 << 25 | 2 << 18], ['E', 0, 0, 0, 1 << 25 | 2 << 18]], [], [['F', 0x10, 0, 0, 1 << 25 | 3 << 18], ['E', 0x10, 0, 0, 1 << 25 | 40 << 18]]]);
  ok(own.s[3] === 9 && own.s[40] === 5, `the scalars' memories of F and E: ${own.s[3]}, ${own.s[40]}`);
  for (const odd of [0, 77]) { const c = new NdspCore(assemble([vec7('E', 113), k('A', 114, 40)], [], [], [['A', 0xc0, 0, 7, (1 << 28 | 2 << 20) >>> 0]], [], [], [HALT]), new Memory(), undefined, { odd }); c.run(100); ok(c.v[7][0] === odd, `a shift by 40: ${c.v[7][0]}, want ${odd}`); }
}
const vec7 = (slot, r) => [slot, 0xc8, 0, r, 7];
// the accumulating multiply's sums: in their registers after three bundles, for a vmac of the two bundles before by their
// place and not by their number; the fills and the packings, there and back
function chains(ok) {
  const mac = (lo, hi, up, al, ah, au, a, b) => { const v = (lo - 64) * 2 ** 30 + (hi - 64) * 2 ** 24 + (up - 64) * 2 ** 18 + (al - 80) * 2 ** 15 + (ah - 80) * 2 ** 12 + (au - 80) * 2 ** 9 + (a - 80) * 32 + (b - 80) * 2; return ['C', 0xeb, 0, Math.floor(v / 2 ** 29), v % 2 ** 29]; };
  const e = (r, v) => [['E', 0xc8, 0, r, v]], start = [e(80, 0), e(88, 3), e(89, 5), e(81, 100), e(85, 7), []], move = (d) => [['C', 0x80, 0, d, 5 << 25]];
  // v85 the low sum 15; two bundles on a vmac has v85 as its middle result; the third takes the first's for its low one
  const c = ran([...start, [mac(85, 83, 82, 80, 80, 80, 88, 89)], [mac(87, 85, 84, 81, 80, 80, 88, 89)], [], [mac(96, 97, 98, 85, 80, 80, 88, 89)]]);
  ok(c.v[96][0] === 30, `by the place, not the number: ${c.v[96][0]}`);
  const late = ran([...start, [mac(85, 83, 82, 80, 80, 80, 88, 89)], move(1), move(2), move(3)]);
  ok(late.v[1][0] === 7 && late.v[2][0] === 7 && late.v[3][0] === 15, `its own slot has the sum after three bundles: ${[1, 2, 3].map((r) => late.v[r][0])}`);
  const over = ran([...start, [mac(85, 83, 82, 80, 80, 80, 88, 89)], move(83), [], [], []]), beside = ran([...start, [mac(85, 83, 82, 80, 80, 80, 88, 89)], [], move(83), [], []]);
  ok(over.v[83][0] === 7 && over.v[85][0] === 15 && beside.v[83][0] === 7, `a register that slot C writes the bundle after keeps what it wrote: ${over.v[83][0]}, the low sum ${over.v[85][0]}`);
  const memory = new Memory(), rnd = sequence(9), regs = (n, list) => list.map(([r, v]) => [sr(16 * n + r, v)]);
  const out = memory.add(0x3000, new Uint8Array(128));
  ran([[['E', 0xc8, 0, 32, 9], k('A', 33, 3)], [], [], [['E', 0x08, 0, 0, 1 << 25]], ...regs(1, [[2, 0x63], [3, 0], [4, 3], [6, 0], [7, 64], [8, 64], [9, 40], [10, 2], [5, 0x3000], [0, 1]])], memory);
  ok(new Uint16Array(out.buffer, 0, 20).every((x) => x === 9) && out[40] === 0 && out[64] === 9 && out[104] === 0, 'a line of E filled over two rows of 40 bytes');
  for (const [mode, { bits, per }] of Object.entries(PACKING)) {
    const v = Uint16Array.from({ length: 4 * per }, () => rnd(2 ** bits)), b = new Uint8Array(64), back = new Uint16Array(4 * per);
    pack(Number(mode), v, b); unpack(Number(mode), b, back);
    // (the first pixel lowest, by a number of 128 bits)
    const first = b.subarray(0, 16).reduceRight((n, x) => n << 8n | BigInt(x), 0n), want = Array.from(v.subarray(0, per)).reduceRight((n, x) => n << BigInt(bits) | BigInt(x), 0n);
    ok(back.every((x, i) => x === v[i]) && first === want, `the packing ${mode}, ${per} of ${bits} bits`);
  }
}

// the items of this body, which of them are to be known, and the jobs the DSP has here
const E143 = MODEL === 'E143', JOBS = E143 ? [2, 9] : [2, 9, 18, 19], ITEMS = E143 ? 18 : 21;
const KNOWN = { 2: 1572, 3: 998, 4: 627, 5: 1151, 6: 489, 7: 956, 8: E143 ? 3378 : 3683, 9: E143 ? 205 : 206, 10: 702, 11: E143 ? 4804 : 5571, 12: E143 ? 395 : 400, 13: E143 ? 2130 : 2248, 14: E143 ? 393 : 480, 15: 154, 16: 288, ...(E143 ? {} : { 18: 559, 19: 674, 20: 1724 }) };
const none = () => { if (['E143', 'E146', 'E147'].includes(MODEL)) return false; notRun('the DSP\'s programs', `${MODEL} has no such engine in the lab`); return true; };
export function ndspPrograms() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  ok(itemCount() === ITEMS, `${itemCount()} programs, want ${ITEMS}`);
  for (const n of Object.keys(KNOWN).map(Number)) {
    const p = program(n), size = codeLength(p), bad = [];
    for (let at = 0; at < size; at += BUNDLE) { const e = refused(() => decodeBundle(p, at)); if (e) bad.push(e); }
    ok(!bad.length && size / BUNDLE === KNOWN[n], `item ${n}: ${size / BUNDLE} bundles, ${bad.length} not known: ${bad.slice(0, 3)}`);
  }
  // the operations left without a meaning, all in these three (4.6.43)
  for (const [n, want] of [[0, 'B 87.1, B c9.1, C 82.0, C cc.0, C cd.0, D 1c.0, D 1e.0, E 81.1, E 81.2, F 81.2, F 81.3'], [1, 'B 36.0, C c8.0, C cc.0, C cd.0, D 19.0, D 1b.0, D 1d.0, D 1f.0, D a0.0, E 81.1, F 81.1'], [17, 'B 32.0, B 33.0, B 36.0, B 37.0']]) {
    const p = program(n), codes = new Set();
    for (let at = 0, size = codeLength(p); at < size; at += BUNDLE) { const e = refused(() => decodeBundle(p, at)); if (e) codes.add(/: ([A-F] \w\w\.\d) .*no operation known/.exec(e)?.[1] ?? e); }
    ok([...codes].sort().join(', ') === want, `item ${n}, what is not known: ${[...codes].sort().join(', ')}`);
  }
  const p = program(9).slice(); p[5] = 0xff;           // slot A's operation in the first bundle
  ok(/program at 0x00000: A ff\./.test(refused(() => decodeBundle(p, 0))), 'a changed bundle is refused');
  return { checks: t.checks, bad: t.bad };
}

const differ = (a, b, most = 0) => { let n = 0; a.forEach((x, i) => { n += !(Math.abs(x - b[i]) <= most); }); return n; };
export function ndspJobs() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  const rnd = sequence(11), noise = (n, lo, span) => Uint16Array.from({ length: n }, () => lo + rnd(span));
  // job 9: 2, 3 and 8 frames with blacks of their own, a width that is no whole number of vectors
  for (const [n, w] of [[2, 640], [3, 640], [8, 330]]) {
    const h = 8, J = { frames: Array.from({ length: n }, () => noise(w * h, 0, 4096)), w, h, blacks: Array.from({ length: n }, (_, f) => [250 + f, 256, 260, 249 - f]), clip: [3839, 3000, 3500, 3839], black: [256, 200, 300, 256] };
    const { got } = job9(program(9), J), wrong = differ(got, want9(J));
    ok(wrong === 0, `job 9 of ${n} frames of ${w}: ${wrong} of ${got.length} pixels differ`);
    ok(differ(got, want9(J, { half: false })) > 100 && differ(got, want9(J, { late: true })) > 100, `job 9's controls: the half cut off, no clip: ${differ(got, want9(J, { half: false }))}, ${differ(got, want9(J, { late: true }))}`);
    if (n === 2) {                                      // the clip's minimum (P9: C a2) made a maximum (a0)
      const p = program(9).slice(), at = Array.from({ length: codeLength(p) / BUNDLE }, (_, i) => i * BUNDLE).filter((a) => decodeBundle(p, a).some((o) => o.slot === 'C' && o.name === 'vmin'));
      for (const a of at) { p[a + 16] = p[a + 16] & 15 | 0x00; p[a + 17] = 0xa0 >> 4 | p[a + 17] & 0xf0; }
      ok(at.length > 0 && differ(job9(p, J).got, want9(J)) > 1000, `a program with ${at.length} operations changed gives another picture`);
    }
  }
  if (JOBS.includes(19)) {
    const w = 640, h = 8, steep = { gain: 2 ** 30, width: 60, a: -8192, b: 14189, c: 330 };
    for (const [n, filter] of [[2, steep], [8, { gain: 2 ** 28, width: 1036, a: 200, b: 16383, c: -900 }], [4, { ...steep, a: 8192, c: -330 }]]) {
      const J = { frames: Array.from({ length: n }, () => noise(w * h, 200, Math.floor(14000 / n))), w, h, blacks: Array.from({ length: n }, (_, f) => [1024, 1020 + f, 1030, 1024 - f]), clip: [15356, 2500, 15356, 9000], black: 1024, filter };
      for (const f of J.frames) f.forEach((x, i) => { f[i] = Math.min(x, 4095); });
      // the program cuts the last two bits: between its value and one below, or its fixed numbers' last bit off that
      const { got } = job19(program(19), J), want = want19(J), wrong = got.reduce((k, x, i) => k + !(x <= want[i] + 0.27 && x >= want[i] - 1.02), 0);
      ok(wrong === 0, `job 19 of ${n} frames: ${wrong} of ${got.length} pixels differ`);
      ok(differ(got, want19(J, { late: true }), 1.1) > 100 && differ(got, want19({ ...J, filter: { ...filter, width: filter.width * 1.1 } }), 1.1) > 100, `job 19's controls: no clip, a line a tenth wider: ${differ(got, want19(J, { late: true }), 1.1)}, ${differ(got, want19({ ...J, filter: { ...filter, width: filter.width * 1.1 } }), 1.1)}`);
    }
    const B = { frames: [noise(w * h, 0, 4096), noise(w * h, 0, 4096)], w, h, filter: steep }, { got } = job18(program(18), B), want = want18(B);
    ok(differ(got, want, 0.6) === 0, `job 18: ${differ(got, want, 0.6)} of ${got.length} pixels differ`);
    ok(differ(got, want18({ ...B, frames: [B.frames[1], B.frames[0]] }), 0.6) > 1000, 'job 18\'s control: its two frames the other way round');
  }
  // job 2: a first merge, a later one with few pixels brighter, so that the count decides, over two tiles
  const w = 1520, h = 24, w2 = 640, h2 = 12, blacks = [[256, 250, 260, 256], [257, 256, 255, 200]];
  const M = { frames: [noise(w * h, 200, 1900), noise(w * h, 200, 1900), noise(w * h, 3000, 1000)], second: [0, 1, 2].map(() => noise(w2 * h2, 4070, 60)), w, h, w2, h2, blacks };
  const same = (J, name) => {
    const r = job2(program(2), J), q = want2(J), n = [differ(r.got, q.out), differ(r.got2, q.out2)];
    ok(n[0] === 0 && n[1] === 0 && r.levels.join() === q.levels.join(), `job 2, ${name}: ${n[0]} of ${r.got.length} pixels and ${n[1]} of ${r.got2.length} differ; the levels ${r.levels}, want ${q.levels}`);
    return r;
  };
  const first = (J) => ({ ...J, frames: J.frames.slice(0, 2), second: J.second.slice(0, 2) });
  same(first(M), 'the first merge');
  const later = same(M, 'a later merge');
  // frames under their black levels: the sum is held at 0 (P2:0x3260 is a median with 0, no minimum)
  const dark = first({ ...M, frames: [0, 1].map(() => noise(w * h, 0, 300)), second: [0, 1].map(() => noise(w2 * h2, 0, 4000)) }), below = want2(dark).out.reduce((n, v) => n + (v === 0), 0);
  same(dark, 'a first merge of dark frames'); ok(below > 1000, `with sums below 0: ${below}`);
  for (const [name, change] of [['3 of the 25', { least: 3 }], ['5 of the 25', { least: 5 }], ['rows mirrored at the edges', { mirror: true }]]) ok(differ(later.got, want2(M, change).out) > 0, `job 2's control: ${name}`);
  ok(differ(later.got, want2({ ...M, no_test: 1 }).out) > 1000, 'job 2\'s control: without the test of the neighbours');
  same({ ...M, no_test: 1 }, 'without the test of the neighbours');
  const small = { ...M, w: 640, h: 8, frames: M.frames.map((f) => f.subarray(0, 640 * 8)) };
  for (const order of [0, 1, 2]) same({ ...small, order }, `the sites' order ${order}`);
  return { checks: t.checks, bad: t.bad };
}

// The names a picture by the programs has in the recorder, which outlive its session (rec.mjs dsp_ran), and LIVE COMP's
// frame times (dspmodel.mjs comp_start), without firmware
function modelUnits(ok) {
  const rec = { ran: new Set() }; RecFile.prototype.dsp_ran.call(rec);
  ok([...rec.ran].join() === OWN.join(), `the names of a job's run: ${[...rec.ran]}`);
  ok(dspRead('model').includes('A-NDSUM-1') && dspRead('stand-in').length === 0 && dspRead(undefined).length === 0, 'the stand-in\'s reading of the programs is left out with --dsp model alone');
  const start = (rq) => { try { DspModel.prototype.comp_start(rq); return ''; } catch (e) { return e.message; } };
  ok(/LIVE COMP: the lab's frames have 500 ms/.test(start({ frame_ms: 500 })) && /have 500 ms/.test(start({ frame_ms: 500, span_ms: 500 })) && start({ frame_ms: 500, span_ms: 250 }) === '' && start({ frame_ms: 625, span_ms: 312.5 }) === '', `LIVE COMP's frames have half the composite time, or are refused: ${start({ frame_ms: 500 })}`);
}

// ---- a session with --dsp model beside one with the stand-in
const OWN = ['H-DSPMODEL', 'A-NDSP-1', 'A-NDSPDMA-1'], used = (x) => x.pl.stand_ins_in_use(), runs = (x) => x.s.cpu1.dsp.model?.runs ?? null;
const said = (x) => JSON.stringify(runs(x)), names = (x, own, other) => own.every((n) => used(x).includes(n)) && !other.some((n) => used(x).includes(n));
const close = (x) => { try { x?.pl.close_session(); } catch { /* the session has stopped */ } };
// the hot pixels each frame made for a program gets (rec.mjs nd_raw), from here on
const hots = (x) => { const list = [], { rec } = x.s.storage, raw = rec.nd_raw; rec.nd_raw = function nd_raw(...a) { list.push(a[3] ?? null); return raw.apply(this, a); }; return list; };
const hot = (x) => { x.pl.run_input({ type: 'scene', change: { hot_pixels: 'on' } }); x.ca.pump(); x.idle(300); };
export async function ndspModel() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  try {
    // where no program could run the session does not start (before 2026-12-28 it did, without a word)
    const { open } = await import('./test_takeproxy.mjs');
    for (const [extra, want] of [[{ cpu2: 'stand-in', cpu3: 'auto' }, /--dsp model: .* needs CPU 2 native/], [{ take: 'stand-in' }, /--dsp model: needs TAKE native/], [{ take: 'auto', cpu3: 'stand-in' }, /--dsp model: needs TAKE native.*--camapp 3/]]) {
      let threw = '';
      try { close(await open({ dsp: 'model', ...extra })); } catch (e) { threw = String(e?.message ?? e); }
      ok(want.test(threw), `--dsp model with ${JSON.stringify(extra)}: refused by name: ${threw.slice(0, 300)}`);
    }
    if (MODEL !== 'E146') {
      const { ndStart } = await import('./test_livend.mjs'), shots = [];
      for (const dsp of ['stand-in', 'model']) {
        const x = await ndStart(3, { dsp });
        if (MODEL === 'E147') hot(x);
        const seen = hots(x), stop = x.press(), [p] = x.pictures();
        ok(stop === null && x.files().length === 1 && p?.stacked?.[1] === 8, `Live ND, --dsp ${dsp}: one file of eight frames: ${stop?.slice(0, 400) ?? x.files()}`);
        shots.push(p?.luma);
        if (dsp === 'stand-in') ok(runs(x) === null && names(x, ['S-NDSUM', 'A-NDSUM-1'], OWN), `control: the default runs no program: ${said(x)}`);
        else ok(runs(x).map((r) => `${r.job}.${r.channel}`).join() === '9.0,9.1' && runs(x).every((r) => r.bundles > 1e6 && r.pixels > 1e7 && r.off > 0) && names(x, [...OWN, 'S-NDSUM'], ['A-NDSUM-1', 'A-LIVECOMP-2']), `job 9's program ran on both channels, each frame with its own noise: ${said(x)}`);
        if (dsp === 'model') {
          ok(seen.length === 8 && seen.every((h) => (MODEL === 'E147' ? h?.seconds > 0 : h === null)) && used(x).includes('A-HOTPIX-1') === (MODEL === 'E147'), `the eight frames have the scene's hot pixels, where it has them: ${JSON.stringify(seen)}`);
          // the card keeps the picture over a power cycle, and the list what made it
          x.pl.power('off'); x.pl.control({ type: 'control', op: 'power', value: 1 });
          ok(x.pl.session && x.pl.session !== x.s && x.pl.session.cpu1.dsp.model.runs.length === 0 && names(x, [...OWN, 'S-NDSUM'], ['A-NDSUM-1', 'A-LIVECOMP-2']), `after a power cycle the stand-ins are the same: ${used(x).filter((n) => /DSP|NDS/.test(n))}`);
        }
        close(x);
      }
      ok(shots[0] > 50 && Math.abs(shots[0] - shots[1]) < 2, `the program's picture is as bright as the stand-in's: ${shots}`);
      const x = await ndStart(3, { dsp: 'model' }), { model } = x.s.cpu1.dsp, own = model.program;
      model.program = function program(n) { const p = own.call(this, n).slice(); p[5] = 0xff; return p; };
      const stop = x.press();
      ok(/--dsp model: job 9 on channel 0: .*program at 0x00000: A ff\./.test(stop ?? '') && x.files().length === 0, `control: a program with an unknown operation stops the session by its name: ${stop?.slice(0, 300)}`);
      close(x);
    }
    // LIVE COMP: job 2 adds the light of two neighbouring frames. With frames of the whole composite time (the
    // mutant) the series is refused by name as it starts
    if (MODEL === 'E143') {
      const { compStart } = await import('./test_livecomp.mjs'), x = await compStart(2, { dsp: 'model', x_mutant: 'livecomp-whole' });
      let stop = '';
      try { x.tap(); x.idle(3000); x.tap(); x.idle(1500); } catch (e) { stop = e.message; }
      ok(/--dsp model: LIVE COMP: the lab's frames have 500 ms each of the composite time of 500 ms/.test(stop) && x.files().length === 0 && runs(x).length === 0, `frames of the whole composite time are refused by name: ${stop.slice(0, 300)} ${said(x)}`);
      close(x);
    }
    if (MODEL === 'E143') {
      // a scene that stands still, not so bright that it clips: the program's file is as bright as the stand-in's, whose
      // light test_livecomp.mjs measures against one exposure
      const { compStart } = await import('./test_livecomp.mjs'), light = [];
      for (const dsp of ['stand-in', 'model']) {
        const x = await compStart(2, { dsp });
        x.s.scene_input({ liveview: true, preset: 'grey', ev: 4 }); x.idle(300);
        x.tap(); x.idle(3000); x.tap(); x.idle(700); x.tap(); x.idle(5000);
        light.push(x.file().middle.reduce((n, v, k, l) => n + v / l.length, 0));
        // (the list does not go by the newest runs, of which the model keeps a few)
        if (dsp === 'model') { runs(x).length = 0; ok(names(x, [...OWN, 'S-LIVECOMP'], ['A-NDSUM-1']), `with the runs dropped the stand-ins are the same: ${used(x).filter((n) => /DSP|LIVE/.test(n))}`); }
        close(x);
      }
      ok(light[0] > 30 && light[0] < 230 && Math.abs(light[0] - light[1]) < 2, `LIVE COMP of a still scene is as bright by the program as by the stand-in: ${light}`);
    }
    if (MODEL === 'E143') {
      const { compStart } = await import('./test_livecomp.mjs'), x = await compStart(2, { dsp: 'model' }), lit = (r) => r.filter((v) => v > 60).length;
      x.tap(); x.idle(3000); x.tap(); x.idle(1500); x.tap(); x.idle(5000);
      const f = x.file(), at = (rows) => Array.from({ length: f.w >> 4 }, (_, k) => rows[2 * (16 * k + 8)]), last = at(x.put.at(-1)[2][x.put.at(-1)[1] >> 1]);
      // (each merge is the stand-in's bit for bit, also the first one's 152 pixels past the picture on each line, which the
      // lab's frames leave 0, under the black level: the program holds a sum below 0 at 0, P2:0x3260)
      ok(x.files().length === 1 && runs(x).length >= 2 && runs(x).every((r) => r.job === 2 && r.pixels === 5360 * 3912 && r.off === 0) && runs(x)[1].bundles > 5 * runs(x)[0].bundles, `LIVE COMP: one file, its merges by job 2's program: ${said(x)}`);
      ok(lit(f.middle) > lit(last) && lit(f.middle) < f.middle.length && lit(f.dark) === 0, `the moving window's trail is in it: ${lit(f.middle)} of ${f.middle.length} columns lit, ${lit(last)} in the last frame, ${lit(f.dark)} above it`);
      ok(names(x, [...OWN, 'A-LIVECOMP-2', 'S-LIVECOMP'], ['A-NDSUM-1']), `the stand-ins: ${used(x).filter((n) => /DSP|LIVE/.test(n))}`);
      close(x);
    }
    if (MODEL === 'E146') {
      const { gndStart } = await import('./test_livegnd.mjs'), cells = [];
      for (const dsp of ['stand-in', 'model']) {
        const x = await gndStart({ dsp }); hot(x); x.turn_on();
        const seen = hots(x), stop = x.press();
        ok(stop === null && x.files().length === 1, `Live GND, --dsp ${dsp}: one file: ${stop?.slice(0, 400) ?? x.files()}`);
        // (each of its frames has the scene's hot pixels, A-HOTPIX-1, as the stand-in's sum has)
        ok(seen.length === (dsp === 'model' ? 8 : 0) && seen.every((h) => h?.seconds > 0) && used(x).includes('A-HOTPIX-1'), `Live GND's frames have the scene's hot pixels, with either: ${JSON.stringify(seen)}`);
        cells.push(x.picture().cells.flatMap((r) => [...r]));
        if (dsp === 'model') ok(runs(x).map((r) => `${r.job}.${r.channel}`).join() === '19.0,19.1,18.0,18.1' && runs(x).slice(2).every((r) => r.off === 0) && names(x, [...OWN, 'S-GNDSUM', 'S-RAWNR', 'A-RAWNR-1'], ['A-GNDSUM-1']), `the programs of the jobs 19 and 18 ran, and 18's blend of two equal frames is that frame: ${said(x)}`);
        close(x);
      }
      const most = cells[0].reduce((m, v, i) => Math.max(m, Math.abs(v - cells[1][i])), 0);
      ok(Math.max(...cells[0]) > 2 * Math.min(...cells[0]) && most < 1.5, `the filter in the program's picture is the stand-in's: at most ${most.toFixed(2)} levels off, of ${Math.min(...cells[0]).toFixed(0)} to ${Math.max(...cells[0]).toFixed(0)}`);
    }
  } catch (e) { ok(false, String(e?.stack ?? e).slice(0, 900)); }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: ndspUnits, programs: ndspPrograms, jobs: ndspJobs, session: ndspModel }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const unknown = which.find((x) => !parts[x]);
  if (unknown) { console.error(`test_ndsp.mjs: ${unknown}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const x of which) {
    const r = await parts[x]();
    console.log(`the DSP's core on ${MODEL}, ${x}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
