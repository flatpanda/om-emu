// The pipeline block's raw programs (src/dev/imgraw.mjs, S-IMGPIPE; docs/hle-gaps/4.3.md 4.3.89) on a bare machine: the
// words the image library writes for its request kinds 1 and 11 (X, E143, a pair of a multiple exposure) and 2 (X,
// E143, a still of 8 s less its dark frame; 4.3.108), on a Bayer
// frame of 40 x 6 pixels, against the results worked out here by hand from A-IMGRAW-1's formula:
//   kind 1    each site's black level and gain, the added 1024, the limit and the lower end; in place of its source too
//   kind 11   two frames with their gains, black levels and the added offset, clipped at both ends; the sum of a frame
//             and itself, two halves of it; with two outputs, both units in one run (docs/hle-gaps/4.3.md 4.3.107)
//   kind 2    an exposure less its dark frame by A-IMGRAW-2's formula, the black level kept, clipped at both ends
//   control   the sum with 4096 for 1.0 (each gain half of what it is) fails the same comparison, and so does one
//             without the black level
//   refusals  a word not written since the last run, another input format, Bayer phase, chain or go word, blacks that
//             differ between the sites, a buffer off the bus's memory, the sum's page outside its program
//   node emu/test/test_imgraw.mjs
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { RUN_NS } from '../src/dev/imgpipe.mjs';
import { AFTER_STILL, packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';

const W = 40, H = 6, PITCH = 128, BYTES = 64;
const throwsAs = (fn, what) => { try { fn(); return false; } catch (e) { if (e !== what) throw e; return true; } };
const span = (from, to) => Array.from({ length: (to - from) / 4 + 1 }, (_, i) => from + 4 * i);

export function imgrawUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { imgpipe: u, bus, clock, intc } = m.devices, irq = BOARD.imgpipe.irq;
  let said = '';
  m.stderr = (s) => { said = s; };
  const wr = (o, v) => u.write(o, v >>> 0, 4, false), rd = (o) => u.read(o, 4, false);
  // the packing: ten pixels in 16 bytes, by hand
  const ten = [0x123, 0x456, 0x789, 0xabc, 0xdef, 0, 0xfff, 1, 0x800, 0x7ff], b16 = new Uint8Array(16), back = new Uint16Array(10);
  packRow(ten, b16); unpackRow(b16, back);
  ok([...b16].map((v) => v.toString(16).padStart(2, '0')).join('') === '23614589c7abef0d00ff1f0000f87f00' && back.every((v, i) => v === ten[i]), `ten pixels in 16 bytes and back: ${[...b16].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
  // a frame f(x, y) at a bus address, its rows PITCH bytes apart, and one read back
  const put = (a, f) => { const row = new Uint8Array(BYTES); for (let y = 0; y < H; y++) { packRow(Array.from({ length: W }, (_, x) => f(x, y)), row); bus.write(a + y * PITCH, row, 0, BYTES); } };
  const get = (a) => Array.from({ length: H }, (_, y) => { const row = new Uint8Array(BYTES), v = new Uint16Array(W); bus.read(a + y * PITCH, row); unpackRow(row, v); return [...v]; });
  // (A in the DRAM, the results in the board's work pool)
  const A = 0xA0100000, B = 0xA0110000, OUT = BOARD.work_pool[0], OUT2 = OUT + 0x10000;
  // the words of a run as the library writes them. q: {kind, a, b, dst, ob, w, limit, ga, gb, oa, ob11, add}
  const set = (q, over = {}, skip = []) => {
    const two = q.kind !== 1, dark = q.kind === 2, size = H << 16 | W, zero = (from, to) => Object.fromEntries(span(from, to).map((o) => [o, 0]));
    const masks = [two ? 0x80003 : 0x80001, q.dst2 ? 0x100003 : 0x100001, 0];
    const words = { 0x2d8: 0x400001, 0x2f8: 0x2611, 0x004: masks[0], 0x014: masks[1], 0x01c: 0,
      ...zero(0x470, 0x4d8), 0x46c: PITCH / 128 << 3, 0x474: 0x76543210, 0x47c: two ? 0x1000700 : 0x700, 0x480: two ? 2 : 1, 0x484: two ? 0x20001 : 0x10000,
      0x8ac: PITCH / 128 << 3, 0x8b4: 0, 0x8b8: 1, 0x8bc: 0, 0x8c0: 7, 0x8c4: 0, ...zero(0xccc, 0xd00), 0xcd0: two ? 0x100 : 0x10000, 0xcf0: two ? 0x105 : 0x106, ...zero(0xd60, 0xefc), 0xd7c: 0x10000, 0xd80: 0x400040, 0xda0: 3,
      ...(dark ? { 0x292c: 0, 0x2930: 2000 << 16 | 15800, 0x2934: 2000, 0x2938: 1, 0x293c: q.gain << 16 | q.base, ...zero(0x2940, 0x295c) }
        : two ? { 0x292c: 0x10, ...zero(0x2930, 0x2940), 0x2944: q.ga * 8, 0x2948: q.gb * 8, 0x294c: q.oa * 0x10001, 0x2950: q.oa * 0x10001, 0x2954: q.oy * 0x10001, 0x2958: q.oy * 0x10001, 0x295c: q.add }
        : {}),
      ...(q.ob ? { 0xd88: q.ob[1] << 16 | q.ob[0], 0xd8c: q.ob[3] << 16 | q.ob[2], 0xd90: q.w[1] << 16 | q.w[0], 0xd94: q.w[3] << 16 | q.w[2], 0xd98: q.add, 0xd9c: q.limit << 16 } : {}),
      ...(q.dst2 ? { 0xcd0: 0x50100, 0xcf0: 0x1060106, 0x80b4: 0, 0x80b8: 1, 0x80bc: 0, 0x80c0: 7, 0x80c4: 0, 0x80ac: PITCH / 128 << 3, 0xb564: q.dst2 >>> 4, 0xb5b0: -((W - 1) << 11), 0xb5b4: -((H - 1) << 11), 0xb5b8: size } : {}),
      0xb470: 0x47f, 0xb478: 0x1a40003, 0xb47c: 0, 0xb548: size, 0xb550: q.a >>> 4, 0xb554: two ? (q.b - q.a) >> 4 : 0, 0xb560: q.dst >>> 4, 0xb588: 0, 0xb598: -((W - 1) << 11), 0xb59c: -((H - 1) << 11), 0xb5a0: size, 0xb5ac: (H - 1) << 16 | (W - 1),
      0x034: masks[1], 0x03c: 0, 0x0cc: 0, 0x024: 0x80000, 0x220: 1, 0x13c: 0x100000, 0x0e8: 0x100000 };
    // (the masks before the units' pages, as the set-up writes them)
    for (const k of [0x004, 0x014, 0x01c]) wr(k, words[k]);
    for (const [k, v] of Object.entries({ ...words, ...over })) if (!skip.includes(+k)) wr(+k, v);
  };
  const run = (q, over = {}) => {
    set(q, over); wr(0x0f4, 0);
    const busy = u.busy() && !intc.high(irq);
    clock.advance(clock.t + RUN_NS);
    const end = !u.busy() && intc.high(irq) && rd(0x120) === 0x100000 && rd(0xb47c) === 1;
    wr(0x120, 0x100000); wr(0x13c, 0);
    return busy && end && !intc.high(irq) ? get(q.dst) : null;
  };
  const wrong = (got, want) => { let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (got?.[y][x] !== want(x, y)) n++; return n; };
  // kind 1: black levels 1020, 1024, 1028, 1040 (255, 256, 257, 260 pixels), gains 2, 1, 1.5 and 1.25; row 0 and 1 have
  // the site's value 400, 500, 600, 700 and the rows below other levels, by hand:
  //   (400 x 4 - 1020) x 2 + 1024 = 2184: 546; (500 x 4 - 1024) + 1024: 500; (600 x 4 - 1028) x 1.5 + 1024 = 3082: 770.5,
  //   771; (700 x 4 - 1040) x 1.25 + 1024 = 3224: 806. A black pixel (0) is below: (0 - 1020) x 2 + 1024 < 0: 0, 0 - 1024 +
  //   1024 = 0, (0 - 1028) x 1.5 + 1024 < 0, (0 - 1040) x 1.25 + 1024 < 0. White, 4095: over the limit 12000 on the
  //   first, third and fourth site, 3000; 4095 x 4 = 16380 on the second too
  const site = (x, y) => 2 * (y & 1) + (x & 1), k1 = { kind: 1, a: A, dst: OUT, ob: [1020, 1024, 1028, 1040], w: [256, 128, 192, 160], add: 1024, limit: 12000 };
  const levels = (x, y) => (y < 2 ? [400, 500, 600, 700][site(x, y)] : y < 4 ? 0 : 4095), levelled = (x, y) => (y < 2 ? [546, 500, 771, 806][site(x, y)] : y < 4 ? 0 : 3000);
  put(A, levels);
  const n0 = u.raw_runs, one = run(k1);
  ok(wrong(one, levelled) === 0 && u.raw_runs === n0 + 1, `kind 1: black, gain, offset and limit by the site: ${wrong(one, levelled)} of ${W * H} pixels are not the hand-worked ones: ${one?.[0].slice(0, 2)} ${one?.[1].slice(0, 2)} ${one?.[4].slice(0, 2)}`);
  const last = u.last();
  ok(last.raw && last.kind === 1 && last.src === A && last.dst === OUT && last.w.join() === '256,128,192,160' && last.ob.join() === '1020,1024,1028,1040' && last.limit === 12000, `the run's record: ${JSON.stringify(last)}`);
  ok(wrong(get(A), levels) === 0, 'the source keeps its bytes');
  ok(wrong(run({ ...k1, dst: A }), levelled) === 0, 'kind 1 into its own source');
  // kind 11: a ramp and a second frame. By hand, gains 1.0 and 0.5 (2048, 1024), black 1024 each, 1024 added:
  // (4a - 1024) + (4b - 1024) / 2 + 1024 = 4a + 2b - 512, so a + b / 2 - 128 pixels, a half rounded up
  const fa = (x, y) => 256 + 40 * x + y, fb = (x, y) => 256 + (x * 37 + y * 11) % 1500, half = (v) => Math.floor(v + 0.5), cut = (v) => Math.max(0, Math.min(4095, half(v)));
  put(A, fa); put(B, fb);
  const sum = { kind: 11, a: A, b: B, dst: OUT2, ga: 2048, gb: 1024, oa: 1024, oy: 1024, add: 1024 }, want = (x, y) => cut(fa(x, y) + fb(x, y) / 2 - 128);
  const s1 = run(sum);
  ok(wrong(s1, want) === 0 && s1[0][0] === 256 && s1[0][1] === 256 + 40 + 19 && s1[5][39] === half(256 + 1565 + (1443 + 55) / 2), `kind 11: gains 1.0 and 0.5 over the black: ${wrong(s1, want)} pixels off; ${s1?.[0].slice(0, 3)} ... ${s1?.[5][39]}`);
  // the control: 4096 for 1.0, a gain of half its weight; and the black level left out
  const mutant = run({ ...sum, ga: sum.ga / 2, gb: sum.gb / 2 }), noblack = run({ ...sum, oa: 0, oy: 0, add: 0 });
  ok(wrong(mutant, want) > W * H * 0.9, `control: the sum with 4096 for 1.0 differs: ${wrong(mutant, want)} of ${W * H} pixels`);
  ok(wrong(noblack, want) > W * H * 0.9, `control: the sum without the black levels differs: ${wrong(noblack, want)} of ${W * H} pixels`);
  // own black levels and another offset: (4a - 1100) + (4b - 900) + 64, that is a + b - 484
  const own = run({ ...sum, gb: 2048, oa: 1100, oy: 900, add: 64 });
  ok(wrong(own, (x, y) => cut(fa(x, y) + fb(x, y) - 484)) === 0, `kind 11: each source's own black and the offset: ${own?.[0].slice(0, 3)}`);
  // the clip at white and at 0: 3000 and 2000 over 256; 100 and 50 below it
  put(A, (x) => (x < 20 ? 3000 : 100)); put(B, (x) => (x < 20 ? 2000 : 50));
  const ends = run({ ...sum, gb: 2048 });
  ok(wrong(ends, (x) => (x < 20 ? 4095 : 0)) === 0, `kind 11: clipped at 4095 and at 0: ${ends?.[0][0]} ${ends?.[0][20]}`);
  // two halves of one frame are the frame (Auto Gain's 1024 each), a frame on itself twice its light
  put(A, fa);
  const halves = run({ ...sum, b: A, ga: 1024, gb: 1024 }), twice = run({ ...sum, b: A, gb: 2048 });
  ok(wrong(halves, fa) === 0 && wrong(twice, (x, y) => cut(2 * (fa(x, y) - 256) + 256)) === 0, `kind 11: two halves of a frame, and twice it: ${halves?.[1].slice(0, 2)}; ${twice?.[1].slice(0, 2)}`);
  // with two outputs (LIVE TIME's sum, 4.3.107): gains of a quarter, then the balance unit's 4 less a black of 256 each:
  // a + b - 256 in both places, clipped at white; the control: one output with the same figures leaves the second alone
  const OUT3 = OUT2 + 0x10000, pair = { kind: 11, a: A, b: B, dst: OUT2, dst2: OUT3, ga: 512, gb: 512, oa: 0, oy: 0, add: 0, ob: [256, 256, 256, 256], w: [512, 512, 512, 512], limit: 16380 };
  const both = (x, y) => cut(fa(x, y) + fb(x, y) - 256);
  put(B, fb); put(OUT3, () => 9);
  const alone = run({ ...sum, gb: 2048 });
  ok(alone !== null && wrong(get(OUT3), () => 9) === 0, 'control: the sum with one output writes one');
  const p1 = run(pair);
  ok(wrong(p1, both) === 0 && wrong(get(OUT3), both) === 0 && u.last().second?.dst === OUT3, `kind 11 with two outputs: ${wrong(p1, both)} and ${wrong(get(OUT3), both)} pixels off; ${p1?.[0].slice(0, 3)}`);
  put(B, (x) => (x < 20 ? 2000 : 50));
  // kind 2, by hand: at the gain 269 and the base 975 (the words of a black level of 1024: 1024 x 256 / 269), (4a - 4b
  // + 975) x 269 / 256 / 4, so 256 (1024.5 / 4) where the two are alike; at 256 and 1024 a - b + 256
  const less = { kind: 2, a: A, b: B, dst: OUT2, gain: 256, base: 1024 }, d = (x, y) => 256 + (x * 7 + y) % 90;
  put(A, (x, y) => fa(x, y) + d(x, y) - 256); put(B, d);
  const n2 = [u.raw_runs, u.dark_runs], plain = run(less), rec2 = u.last();
  ok(wrong(plain, fa) === 0 && rec2.kind === 2 && rec2.src === A && rec2.src2 === B && rec2.levels.join() === '15800,2000,2000' && rec2.over.join() === '0,0' && u.dark_runs === n2[1] + 1 && u.raw_runs === n2[0], `kind 2: what the dark frame had is gone, the black level kept: ${wrong(plain, fa)} pixels off; ${JSON.stringify(rec2)}`);
  ok(wrong(run({ ...less, gain: 269, base: 975 }), (x, y) => cut((4 * (fa(x, y) - 256) + 975) * 269 / 1024)) === 0 && wrong(run({ ...less, gain: 269, base: 975, a: B }), () => 256) === 0, 'kind 2: the gain 269, and two frames alike the black level');
  ok(wrong(run({ ...less, a: B, b: A }), (x, y) => cut(512 - fa(x, y))) === 0 && wrong(run({ ...less, base: 0x3fff }), (x, y) => cut(fa(x, y) - 256 + 0x3fff / 4)) === 0, 'kind 2: clipped at 0 and at 4095');
  put(A, () => 3950); put(B, (x) => (x ? 499 : 500)); run(less);
  ok(u.last().over.join() === `${W * H},${H}`, `kind 2: the pixels at the levels are counted: ${u.last().over}, want ${W * H},${H}`);
  // the words of the other kind, as a run of it left them (the library keeps the unit's 13 words from run to run)
  const dark = { 0x2930: 2000 << 16 | 15800, 0x2934: 2000, 0x2938: 1, 0x293c: 256 << 16 | 1024 }, sums = { 0x2944: 0x4000, 0x2948: 0x2000, 0x294c: 1024 * 0x10001, 0x2950: 1024 * 0x10001, 0x2954: 1024 * 0x10001, 0x2958: 1024 * 0x10001, 0x295c: 1024 };
  put(A, fa); put(B, fb);
  ok(wrong(run(sum, dark), want) === 0 && wrong(run(pair, dark), both) === 0, 'kind 11 with the words of a dark frame\'s job left in the unit: the same sum');
  put(A, (x, y) => fa(x, y) + d(x, y) - 256); put(B, d);
  ok(wrong(run(less, sums), fa) === 0, 'kind 2 with the words of a sum left in the unit: the same difference');
  put(A, fa); put(B, (x) => (x < 20 ? 2000 : 50));
  // the words a developed still leaves in the page (4.3.126): stage 23's and its output's, which none of these kinds
  // uses
  const left = { 0x8bc: 0x80, 0xdac: 0x20002, 0xdb0: 2, 0xdb4: 0x80, 0xdbc: 0x80, 0xdc4: 0x80 }, clean = JSON.stringify(run(k1));
  ok(JSON.stringify(run(k1, left)) === clean && JSON.stringify(run(sum)) === JSON.stringify(run(sum, { 0x8bc: 0x80 })), 'kinds 1 and 11 with the words of a still\'s last conversion left: the same frames');
  put(B, d);
  ok(JSON.stringify(run(less)) === JSON.stringify(run(less, left)), 'kind 2 too');
  put(B, fb);
  ok(wrong(run(pair, left), both) === 0 && wrong(get(OUT3), both) === 0, 'and kind 11 with two outputs');
  put(B, (x) => (x < 20 ? 2000 : 50));
  // that they have no part is an assumption, and a session's list says so with the run
  const told = (n) => /\+0x8bc = 0x80 of the output and \+0xdac\.\.\+0xdc4 of stage 23.*no part in the result \(I; what \+0x8bc does is not read/.test(STAND_INS[n]);
  ok(told('A-IMGRAW-1') && told('A-IMGRAW-2') && [...AFTER_STILL.keys()].every((o) => o === 0x8bc || (o >= 0xdac && o <= 0xdc4)), `the words let through are named: ${[...AFTER_STILL.keys()].map((o) => o.toString(16))}`);
  // the refusals: each a bus error with its reason, no run started
  const refused = (re, q, over, skip) => { said = ''; const n = u.raw_runs, r = throwsAs(() => { set(q, over, skip); wr(0x0f4, 0); }, BUS); const yes = r && re.test(said) && u.raw_runs === n && !u.busy(); u.written.clear(); return yes; };
  for (const [what, re, q, over, skip] of [
    ['a black level not written', /\+0xd88 not written since the last run/, k1, {}, [0xd88]],
    ['a sum gain not written', /\+0x2948 not written since the last run/, sum, {}, [0x2948]],
    ['the sum on one source\'s input words', /\+0x47c 0x00000700/, sum, { 0x47c: 0x700 }],
    ['another output format', /\+0x8b8 0x01000002/, sum, { 0x8b8: 0x1000002 }],
    ['another Bayer phase', /\+0xda0 0x00000001/, k1, { 0xda0: 1 }],
    ['the sum through the black unit\'s chain', /\+0xcd0 0x00010000/, sum, { 0xcd0: 0x10000 }],
    ['blacks that differ between the sites', /the sum unit's/, sum, { 0x294c: 1024 << 16 | 1000 }],
    ['a lower limit', /the black and white-balance unit's/, k1, { 0xd9c: 12000 << 16 | 1 }],
    ['a scale', /is not its source's 40 x 6/, k1, { 0xb5a0: 3 << 16 | 20 }],
    ['a source off the bus\'s memory', /the source's 6 rows of 64 bytes from 0x01000000/, k1, { 0xb550: 0x100000 }],
    ['a level not written', /\+0x2934 not written since the last run/, less, {}, [0x2934]],
    ['another word of the dark frame\'s unit', /\+0x2938 0x00000002/, less, { 0x2938: 2 }],
    ['a word of neither kind', /\+0x2940 0x00300000/, sum, { 0x2940: 0x300000 }],
    ['no gain', /the unit's/, less, { 0x293c: 1024 }],
    ['another +0x8bc than a still leaves', /\+0x8bc 0x00000040/, k1, { 0x8bc: 0x40 }],
    ['another word of stage 23 than a still leaves', /\+0xdac 0x00020003/, k1, { 0xdac: 0x20003 }],
    ['a go word', /the raw program's go \+0x24/, sum, { 0x024: 0 }],
    ['a second output of another size', /the second output's \+0xb5b8/, pair, { 0xb5b8: 3 << 16 | 20 }],
    ['a second output off the bus\'s memory', /the second destination's 6 rows of 64 bytes from 0x01000000/, pair, { 0xb564: 0x100000 }],
    ['a second output without its address', /\+0xb564 not written since the last run/, pair, {}, [0xb564]],
  ]) ok(refused(re, q, over, skip), `refused: ${what}: ${said}`);
  ok(throwsAs(() => { wr(0x004, 0x80001); wr(0x2944, 0x4000); }, BUS), 'the sum unit\'s page outside its program is a bus error');
  u.written.clear();
  ok(wrong(run(sum), (x, y) => cut(fa(x, y) + (x < 20 ? 2000 : 50) / 2 - 128)) === 0, 'a run after the refusals');
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = imgrawUnits();
  console.log(`the pipeline block's raw programs: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
