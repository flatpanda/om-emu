// S-IMGPIPE's raw programs (src/dev/imgpipe.mjs; docs/hle-gaps/4.3.md 4.3.89, 4.3.108): the image library's request
// kinds 1, 11 and 2 on the pipeline block, which bring one Bayer frame to a common black and white balance, add two of
// them and take a dark frame off an exposure (kind 2, TAKE's, below). REC's
// composite 0x5049001b runs both for a multiple exposure (kind 1 a source where its record's black or gains are not the
// common ones, kind 11 for each sum), kind 11 alone for a gain above 8191 (0x5049159e). Evidence D unless tagged;
// addresses E143's.
//
// The kinds' set-ups (the library's kind table, run-time 0x6065aae8): kind 1 0x504795a1 the input, 0x50474c2a the
// black and white-balance unit, 0x5047519e the output, 0x504743cd and 0x50479d90 the rest; kind 11 0x50473e32: the
// input twice, 0x504e944c the sum unit, the output. The words as they reach the block (X, E143, a pair's three runs):
//   masks A       0x80001 for kind 1 (the input unit; bit 19 as in every program), 0x80003 for kind 11: bit 1 the sum
//                 unit, page +0x292c..+0x295c (its 13 words from the job's +1740, 0x504825ae). B 0x100001, C 0
//   the go        the memory program's (0x5048198b: +0x0f4 = 0 last), the end +0x120 bit 20 and +0xb47c bit 0
//   +0x470..+0x484  the input unit: 0, 0x76543210, 0, +0x47c = 0x700 (the image format 1031's code 7) with bit 24 for
//                 two sources, +0x480 their number, +0x484 0x10000 or 0x20001; +0x488..+0x4d8 0
//   +0x46c        the source's pitch, bits 16..3 in 128 bytes (0x218: 8576), +0x8ac the destination's alike
//   +0xb550       the first source >> 4, +0xb554 the second's less the first's >> 4 (0 for one), +0xb560 the
//                 destination's; +0xb548 and +0xb5a0 width | height << 16, 5360 x 3912: the whole stride, so the unit
//                 works the columns past the frame too; +0xb5ac the last pixel, +0xb598 / +0xb59c its centre
//   +0x8b8 = 1, +0x8c0 = 7  the output's format, 1031 again; +0x8b4, +0x8bc and +0x8c4 0
//   +0xccc..+0xd04  the chain: +0xcd0 = 0x10000 and +0xcf0 = 0x106 with the black and white-balance unit, +0xcd0 =
//                 0x100 and +0xcf0 = 0x105 with the sum unit, the others 0
//   the black and white-balance unit (+0xd60..+0xefc, the job's +160 on, 0x50482444):
//     +0xd88, +0xd8c  the four sites' black levels, OB1 << 16 | OB0 and OB3 << 16 | OB2, from the request's +140.. (the
//                 record's four in their order; 0x504efd1d)
//     +0xd90, +0xd94  the four sites' gains in the same places, 128 for 1.0 (0x504efcd5 writes 0x800080 where the unit
//                 passes its input), halved together while the largest is above 1023, +0xd84 the count (0x504efbd3). The
//                 request has them as R, B, G, G (+148..: the limit's 0x504efb8b takes the smaller of the last two with
//                 the black levels 1 and 2, the greens'), and 0x504efbd3 writes W2 << 16 | W0 and W1 << 16 | W3
//     +0xd98      what is added after the gain, the request's +158 (1024, 0x504843c1)
//     +0xd9c      the limit << 16 (the clip level's gain 0x5050a124 + the +0xd98, at most 16383), the low half 0
//     +0xda0      3, the Bayer phase (the image's +28 bits 1..0, which REC's 0x50549017 sets always); +0xd7c 0x10000,
//                 +0xd80 0x400040, every other word 0
//   the sum unit  +0x292c = 0x10 (0x504e9464), +0x2940 0; +0x2944 and +0x2948 the two gains x 8 (0x504e9494:
//                 asl 3), 2048 for 1.0 in the request: 0x5049159e makes a gain above 8191 of a run of the image on
//                 itself with 4096 and 0 and half the gain, which is the same picture only if 4096 is 2.0 (D);
//                 +0x294c, +0x2950 the first source's black in each halfword (the request's +264), +0x2954, +0x2958
//                 the second's (+266), +0x295c what is added (+268). The library keeps the unit's 13 words from run to run
//                 and sets bit 4 of the first and those of its kind: +0x2930..+0x293c are what kind 2 last left there
//                 (0x504e946f..0x504e94d4, D; after a dark frame's run X), 0 before one. As the library does not mind
//                 them, they are taken to have no part with bit 4 set (I)
// The arithmetic is on a 14-bit scale: the common black is 1024 and REC's clip level, 12-bit in the shot's record
// (+6724), goes in times 4 (0x5054ce26), where a pixel of the format 1031 has 12 bits.
// A-IMGRAW-1 (I): a pixel is taken x 4. Kind 1 writes (v - OB) x W / 128 x 2^count + offset, at least 0 (the low half of
//   +0xd9c) and at most the limit, OB and W by the site (x & 1) + 2 (y & 1); kind 11 writes (a - black) x gain / 2048
//   + (b - black) x gain / 2048 + offset, 0 to 16383; both / 4, rounded to nearest, at most 4095. What the unit rounds,
//   and where, is not in the code
// Kind 2, an exposure less its dark frame (TAKE's 0x5049076d; the unit's set-up 0x504e94f7, chosen by the kind at
// 0x504e944c; D, the words X on E143): kind 11's masks, input, output and chain, the exposure the first source and the
// dark frame the second, with the unit's page used in another way:
//     +0x292c     0: kind 11's bit 4 clear; +0x2938 1; +0x2940 0; +0x2944..+0x295c what kind 11 last left (0x504e9504..
//                 0x504e95db, D), taken to have no part here as kind 2's words have none there (I)
//     +0x2930     a level in the low 14 bits, 15800 (0x504e9515), and another in bits 29..16; +0x2934 a third in the
//                 low 14 bits. The last two are a pair by the request's mode (0x606c8ddc and the three after it: a pair
//                 for a time below 1000 ms and one from there; 2000 and 2000 in the modes 0 and 1, 1600 and 1600 in 2
//                 and 3)
//     +0x293c     the gain in bits 25..16, 256 for 1.0 (0x504e94da: 269, or 256 from ISO 200 with the request's +270 at
//                 9, TAKE's), and a base in the low 14 bits: (the mean of the exposure's four black levels x 256 +
//                 gain / 2) / gain (0x504e95c4.., D), so that the base times the gain is that black again
// A-IMGRAW-2 (I): with the pixels x 4 as above, (a - b + base) x gain / 256, 0 to 16383, / 4 rounded to nearest: the
//   form that the base's own division gives. What the three levels do is not read (15800 is near the full scale of 14
//   bits, the pair 976 or 576 above the common black): the model leaves them out, and counts in the run's record the
//   pixels they could concern (over: the exposure's at the first or above, the dark frame's at the second or above)
// A-RAWFRAME-1 (src/lab/rawframe.mjs) is the packing: ten pixels in 16 bytes, five pairs of three bytes and a 0.
// Two outputs (LIVE TIME's sum of a readout and those before it, 0x5049041c; docs/hle-gaps/4.3.md 4.3.107; X, E143): kind
// 11 with the mask B 0x100003, which the go's +0x034 repeats, and both units in one run:
//   the chain     +0xcd0 = 0x50100, +0xcf0 = 0x1060106: the sum unit from the input, the black and white-balance unit from
//                 the sum (its code 5), both outputs from that one (6)
//   the figures   the sum's two gains 0x1000, a quarter each, its black levels and offset 0; then the balance unit's gains
//                 512, which is 4, its black levels a quarter of the frames' and its offset 0: a + b less one black
//   the second    page +0x803c..+0x80d0, laid out as the first's +0x83c..+0x8d0: +0x80ac the pitch, +0x80b8 1, +0x80c0 7;
//                 +0xb564 its address >> 4, +0xb5b0 and +0xb5b4 its centre, +0xb5b8 its size
//   the end       the first output's, as in the other kinds (+0xb47c bit 0: the handler 0x5048bcb5 asks for no other)
// A-IMGRAW-1 for it: the first unit's result goes to the second as it is, without a rounding between.
// After a still that the library's own run developed (OM_EMU_REC_WB=run or develop) its copy of the page keeps the
// words of that run's last conversion, stage 23's +0xdac..+0xdc4 and its output's +0x8bc, and writes them for these
// kinds too (X, kinds 1, 11 and 2 on E143 and E146: docs/hle-gaps/4.3.md 4.3.126; I for two outputs). Stage 23 is not on
// their chain, and their output's set-up leaves +0x8bc as it is (0x504751b9: nothing for the format 1031, D). What
// +0x8bc does is not read. All six are taken to have no part in the result (I, a part of A-IMGRAW-1 and A-IMGRAW-2):
// those values alone are let through, as AFTER_STILL has them.
// The words above are required as they are; another chain, format, phase or a word of the units with another value is
// refused, as are +0xda0 other than 3 and black levels of the sum that differ between the sites (none seen). Words the
// runs write that say nothing the model uses are storage: +0xb4b4, +0xb4dc, +0xb544, +0xb54c, +0xb558, +0xb5a4, +0xb5a8,
// +0xb6c4.
import { hex8 } from '../util/hex.mjs';

export const RAW_INPUT = 0x47c, RAW_CODE = 0x700, SUM_A = 0x80003, SUM_PAGE = [0x2900, 0x2a00], SUM_MODE = 0x292c, PAIR_B = 0x100003, OUT2_PAGE = [0x803c, 0x80d4];
const PITCH_IN = 0x46c, PITCH_OUT = 0x8ac, PITCH_BYTES = 128, SRC = 0xb550, SRC2 = 0xb554, DST = 0xb560, SRC_SIZE = 0xb548, DST_SIZE = 0xb5a0, DST_LAST = 0xb5ac;
const CENTRE = [0xb598, 0xb59c], DST_X = 0xb588;
const words = (from, to) => Array.from({ length: (to - from) / 4 + 1 }, (_, i) => from + 4 * i);
const zeros = (from, to, but = []) => words(from, to).filter((o) => !but.includes(o)).map((o) => [o, 0]);
const INPUT = (n) => [[0x470, 0], [0x474, 0x76543210], [0x478, 0], [RAW_INPUT, n === 2 ? RAW_CODE | 0x1000000 : RAW_CODE], [0x480, n], [0x484, n === 2 ? 0x20001 : 0x10000], ...zeros(0x488, 0x4d8)];
const FORMAT = (page) => [[page + 0xb4, 0], [page + 0xb8, 1], [page + 0xbc, 0], [page + 0xc0, 7], [page + 0xc4, 0]];
const OUTPUT = [...FORMAT(0x800), [DST_X, 0]];
const OUT2 = { pitch: 0x80ac, dst: 0xb564, centre: [0xb5b0, 0xb5b4], size: 0xb5b8 };
const CHAIN = (a, b) => [[0xcd0, a], [0xcf0, b], ...zeros(0xccc, 0xd00, [0xcd0, 0xcf0])];
export const WB = { count: 0xd84, ob: [0xd88, 0xd8c], w: [0xd90, 0xd94], add: 0xd98, limit: 0xd9c, phase: 0xda0 };
export const SUM = { gain: [0x2944, 0x2948], black: [[0x294c, 0x2950], [0x2954, 0x2958]], add: 0x295c };
const WB_FREE = [WB.count, ...WB.ob, ...WB.w, WB.add, WB.limit];
const WB_FIXED = [[0xd7c, 0x10000], [0xd80, 0x400040], [WB.phase, 3], ...zeros(0xd60, 0xefc, [0xd7c, 0xd80, WB.phase, ...WB_FREE])];
const SUM_FIXED = [[SUM_MODE, 0x10], [0x2940, 0]];
export const DARK = { levels: 0x2930, level: 0x2934, gain: 0x293c };
const DARK_FIXED = [[SUM_MODE, 0], [0x2938, 1], [0x2940, 0]], LEVEL = 0x3fff;
const SUM_LEFT = words(0x2944, 0x295c), DARK_LEFT = words(0x2930, 0x293c);      // (each the other kind's own words)
export const WB_ONE = 128, SUM_ONE = 2048 << 3, DARK_ONE = 256, RAW_MAX = 4095, SCALE_MAX = 16383;
const KINDS = {
  1: { fixed: [...INPUT(1), ...OUTPUT, ...CHAIN(0x10000, 0x106), ...WB_FIXED], free: WB_FREE },
  2: { fixed: [...INPUT(2), ...OUTPUT, ...CHAIN(0x100, 0x105), ...DARK_FIXED], free: Object.values(DARK), left: SUM_LEFT },
  11: { fixed: [...INPUT(2), ...OUTPUT, ...CHAIN(0x100, 0x105), ...SUM_FIXED], free: [...SUM.gain, ...SUM.black.flat(), SUM.add], left: DARK_LEFT },
};
const PAIR = { fixed: [...INPUT(2), ...OUTPUT, ...FORMAT(0x8000), ...CHAIN(0x50100, 0x1060106), ...SUM_FIXED, ...WB_FIXED],
  free: [...KINDS[11].free, ...WB_FREE, OUT2.pitch, OUT2.dst, ...OUT2.centre, OUT2.size], left: DARK_LEFT };
export const AFTER_STILL = new Map([[0x8bc, 0x80], [0xdac, 0x20002], [0xdb0, 2], [0xdb4, 0x80], [0xdbc, 0x80], [0xdc4, 0x80]]);
const PLACES = [PITCH_IN, PITCH_OUT, SRC, SRC2, DST, SRC_SIZE, DST_SIZE, DST_LAST, ...CENTRE];

// A row of `w` 12-bit pixels (whole tens) between its packed bytes and halfwords (A-RAWFRAME-1)
export function unpackRow(b, out, w = out.length) {
  for (let x = 0, o = 0; x < w; o++) for (let k = 0; k < 5; k++, o += 3, x += 2) {
    out[x] = b[o] | (b[o + 1] & 0xF) << 8; out[x + 1] = b[o + 1] >> 4 | b[o + 2] << 4;
  }
}
export function packRow(v, out, at = 0, w = v.length) {
  for (let x = 0, o = at; x < w; out[o++] = 0) for (let k = 0; k < 5; k++, x += 2) {
    const p = v[x], q = v[x + 1];
    out[o++] = p; out[o++] = p >> 8 | (q & 0xF) << 4; out[o++] = q >> 4;
  }
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const store = (v) => Math.min(RAW_MAX, Math.floor(v / 4 + 0.5));
// A-IMGRAW-1's two programs as tables of the 4096 pixel values: kind 1's result by the site, and the two addends of
// kind 11's sum in pixels (the offset and the rounding's half in the first)
export const levelTables = ({ ob, w, count = 0, add, limit }) => ob.map((o, i) =>
  Uint16Array.from({ length: RAW_MAX + 1 }, (_, v) => store(clamp((v * 4 - o) * w[i] * 2 ** count / WB_ONE + add, 0, limit))));
export const sumTables = ({ gain, black, add }) => gain.map((g, k) =>
  Float64Array.from({ length: RAW_MAX + 1 }, (_, v) => ((v * 4 - black[k]) * g / SUM_ONE + (k ? 0 : add)) / 4 + (k ? 0 : 0.5)));

// The raw program the words of the unit u (ImgPipe: r, written, bus) describe: {rec, out, row}, or the reason it is
// refused. kind: 1, 2 or 11, by the mask A and the sum unit's first word; pair: 11 with two outputs, by the mask B: then
// also second, {dst, pitch}
export function rawProgram(u, kind, pair = false) {
  const r = (o) => u.r(o), at = (o) => `+0x${o.toString(16)} ${hex8(r(o))}`, K = pair ? PAIR : KINDS[kind], who = `the raw program of kind ${kind}${pair ? ' with two outputs' : ''}`;
  const need = [...K.fixed.map(([o]) => o), ...K.free, ...K.left ?? [], ...PLACES].filter((o) => !u.written.has(o));
  if (need.length) return `${who}: ${need.slice(0, 8).map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
  const bad = K.fixed.filter(([o, v]) => r(o) !== v && r(o) !== AFTER_STILL.get(o));
  if (bad.length) return `${who}: ${bad.slice(0, 8).map(([o]) => at(o)).join(', ')}: only the words of the library's request kinds 1, 2 and 11 on the image format 1031 are modelled`;
  const w = r(SRC_SIZE) & 0xffff, h = r(SRC_SIZE) >>> 16, bytes = w / 10 * 16, pitch = (o) => ((r(o) >>> 3) & 0x3fff) * PITCH_BYTES, sp = pitch(PITCH_IN), dp = pitch(PITCH_OUT);
  if (!w || !h || w % 10 || sp < bytes || dp < bytes) return `${who}: ${w} x ${h} pixels in rows of ${sp} and ${dp} bytes`;
  if (r(DST_SIZE) !== r(SRC_SIZE) || r(DST_LAST) !== (((h - 1) << 16) | (w - 1)) >>> 0) return `${who}: the destination ${hex8(r(DST_SIZE))} / ${hex8(r(DST_LAST))} is not its source's ${w} x ${h}`;
  if ((r(CENTRE[0]) | 0) !== -((w - 1) << 11) || (r(CENTRE[1]) | 0) !== -((h - 1) << 11)) return `${who}: the centres ${CENTRE.map(at).join(', ')} are not the destination's`;
  const src = [(r(SRC) << 4) >>> 0], dst = (r(DST) << 4) >>> 0;
  if (kind !== 1) src.push(((r(SRC) + r(SRC2)) << 4) >>> 0);
  else if (r(SRC2)) return `${who}: a second source ${at(SRC2)}`;
  for (const [a, p, what] of [...src.map((a) => [a, sp, 'source']), [dst, dp, 'destination']]) {
    if (!u.bus.span(a, (h - 1) * p + bytes)) return `${who}: the ${what}'s ${h} rows of ${bytes} bytes from ${hex8(a)} (pitch ${p}) are not on the bus's memory`;
  }
  const second = pair ? { dst: (r(OUT2.dst) << 4) >>> 0, pitch: pitch(OUT2.pitch) } : null;
  if (pair && (r(OUT2.size) !== r(DST_SIZE) || OUT2.centre.some((o, k) => r(o) !== r(CENTRE[k])) || second.pitch < bytes)) return `${who}: the second output's ${[OUT2.size, ...OUT2.centre, OUT2.pitch].map(at).join(', ')} are not the first's`;
  if (pair && !u.bus.span(second.dst, (h - 1) * second.pitch + bytes)) return `${who}: the second destination's ${h} rows of ${bytes} bytes from ${hex8(second.dst)} (pitch ${second.pitch}) are not on the bus's memory`;
  const half = (o) => [r(o) & 0xffff, r(o) >>> 16], out = new Uint8Array(bytes * h), row = new Uint8Array(bytes), a = new Uint16Array(w), v = new Uint16Array(w);
  const rec = { raw: true, kind, src: src[0], src2: src[1] ?? null, src_pitch: sp, width: w, height: h, work: null, dst, pitch: dp, dst_width: w, dst_height: h };
  // the sum unit's figures, or the reason they are refused
  const sumFigures = () => {
    const blacks = SUM.black.map((os) => os.flatMap(half)), S = { gain: SUM.gain.map(r), black: blacks.map((b) => b[0]), add: r(SUM.add) };
    if (blacks.some((b) => b.some((x) => x !== b[0] || x > SCALE_MAX)) || S.gain.some((g) => g > 0xffff) || S.add > SCALE_MAX) return `${who}: the sum unit's ${KINDS[11].free.map(at).join(', ')}`;
    return S;
  };
  if (kind === 1 || pair) {
    const limit = half(WB.limit), S = { ob: WB.ob.flatMap(half), w: WB.w.flatMap(half), count: r(WB.count), add: r(WB.add), limit: limit[1] };
    if (S.ob.some((x) => x > SCALE_MAX) || S.w.some((x) => !x || x > 1023) || S.count > 6 || S.add > SCALE_MAX || limit[0] || S.limit > SCALE_MAX) return `${who}: the black and white-balance unit's ${WB_FREE.map(at).join(', ')}`;
    if (pair) {
      const sum = sumFigures();
      if (typeof sum === 'string') return sum;
      const [A, B] = sum.gain.map((g, k) => Float64Array.from({ length: RAW_MAX + 1 }, (_, x) => (x * 4 - sum.black[k]) * g / SUM_ONE + (k ? 0 : sum.add)));
      const b = new Uint16Array(w), by = S.w.map((x) => x * 2 ** S.count / WB_ONE);
      for (let y = 0; y < h; y++) {
        u.bus.read(src[0] + y * sp, row); unpackRow(row, a);
        u.bus.read(src[1] + y * sp, row); unpackRow(row, b);
        for (let x = 0; x < w; x++) { const i = (x & 1) + 2 * (y & 1); v[x] = store(clamp((A[a[x]] + B[b[x]] - S.ob[i]) * by[i] + S.add, 0, S.limit)); }
        packRow(v, out, y * bytes);
      }
      return { rec: { ...rec, sum, ...S, second }, out, row: bytes, second };
    }
    const T = levelTables(S);
    for (let y = 0; y < h; y++) {
      u.bus.read(src[0] + y * sp, row); unpackRow(row, a);
      const t0 = T[2 * (y & 1)], t1 = T[2 * (y & 1) + 1];
      for (let x = 0; x < w; x += 2) { v[x] = t0[a[x]]; v[x + 1] = t1[a[x + 1]]; }
      packRow(v, out, y * bytes);
    }
    return { rec: { ...rec, ...S }, out, row: bytes };
  }
  if (kind === 2) {
    const [lo, hi] = half(DARK.levels), [base, gain] = half(DARK.gain), S = { gain, base, levels: [lo, hi, r(DARK.level)] };
    if (!gain || gain > 0x3ff || base > LEVEL || S.levels.some((x) => x > LEVEL)) return `${who}: the unit's ${K.free.map(at).join(', ')}`;
    // (by the difference of the two pixels, -4095 to 4095)
    const D = Uint16Array.from({ length: 2 * RAW_MAX + 1 }, (_, i) => store(clamp(((i - RAW_MAX) * 4 + base) * gain / DARK_ONE, 0, SCALE_MAX)));
    const b = new Uint16Array(w), over = [0, 0];
    for (let y = 0; y < h; y++) {
      u.bus.read(src[0] + y * sp, row); unpackRow(row, a);
      u.bus.read(src[1] + y * sp, row); unpackRow(row, b);
      for (let x = 0; x < w; x++) {
        v[x] = D[a[x] - b[x] + RAW_MAX];
        if (a[x] * 4 >= lo) over[0]++;
        if (b[x] * 4 >= hi) over[1]++;
      }
      packRow(v, out, y * bytes);
    }
    return { rec: { ...rec, ...S, over }, out, row: bytes };
  }
  const S = sumFigures();
  if (typeof S === 'string') return S;
  const [A, B] = sumTables(S), b = new Uint16Array(w);
  for (let y = 0; y < h; y++) {
    u.bus.read(src[0] + y * sp, row); unpackRow(row, a);
    u.bus.read(src[1] + y * sp, row); unpackRow(row, b);
    for (let x = 0; x < w; x++) { const s = A[a[x]] + B[b[x]]; v[x] = s <= 0 ? 0 : s >= RAW_MAX ? RAW_MAX : s | 0; }
    packRow(v, out, y * bytes);
  }
  return { rec: { ...rec, ...S }, out, row: bytes };
}
