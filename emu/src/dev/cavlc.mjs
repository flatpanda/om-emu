// The parts of H.264's residual coding (ITU-T H.264, the clauses in brackets) that a movie's decoder
// (src/dev/h264.mjs) and the lab's encoder (src/lab/h264enc.mjs) share: the code tables of CAVLC [9.2], the zig-zag
// scan, the quantizer's scales and the inverse transform [8.5]. The tables are the standard's, checked against ffmpeg
// through the pictures coded with them (test/test_h264.mjs). Pure: no import
// A code is [its length in bits, its value].
const pairs = (lengths, codes) => lengths.map((n, i) => [n, codes[i]]);
// coeff_token [Table 9-5]: [nC 0 and 1, 2 and 3, 4 to 7][4 * total_coeff + trailing_ones]; from nC 8 on 6 bits
// (fixedToken); chroma DC (nC -1) has its own. A length of 0: no such pair
export const COEFF_TOKEN = [
  pairs([1, 0, 0, 0, 6, 2, 0, 0, 8, 6, 3, 0, 9, 8, 7, 5, 10, 9, 8, 6, 11, 10, 9, 7, 13, 11, 10, 8, 13, 13, 11, 9, 13, 13, 13, 10, 14, 14, 13, 11, 14, 14, 14, 13, 15, 15, 14, 14, 15, 15, 15, 14, 16, 15, 15, 15, 16, 16, 16, 15, 16, 16, 16, 16, 16, 16, 16, 16],
    [1, 0, 0, 0, 5, 1, 0, 0, 7, 4, 1, 0, 7, 6, 5, 3, 7, 6, 5, 3, 7, 6, 5, 4, 15, 6, 5, 4, 11, 14, 5, 4, 8, 10, 13, 4, 15, 14, 9, 4, 11, 10, 13, 12, 15, 14, 9, 12, 11, 10, 13, 8, 15, 1, 9, 12, 11, 14, 13, 8, 7, 10, 9, 12, 4, 6, 5, 8]),
  pairs([2, 0, 0, 0, 6, 2, 0, 0, 6, 5, 3, 0, 7, 6, 6, 4, 8, 6, 6, 4, 8, 7, 7, 5, 9, 8, 8, 6, 11, 9, 9, 6, 11, 11, 11, 7, 12, 11, 11, 9, 12, 12, 12, 11, 12, 12, 12, 11, 13, 13, 13, 12, 13, 13, 13, 13, 13, 14, 13, 13, 14, 14, 14, 13, 14, 14, 14, 14],
    [3, 0, 0, 0, 11, 2, 0, 0, 7, 7, 3, 0, 7, 10, 9, 5, 7, 6, 5, 4, 4, 6, 5, 6, 7, 6, 5, 8, 15, 6, 5, 4, 11, 14, 13, 4, 15, 10, 9, 4, 11, 14, 13, 12, 8, 10, 9, 8, 15, 14, 13, 12, 11, 10, 9, 12, 7, 11, 6, 8, 9, 8, 10, 1, 7, 6, 5, 4]),
  pairs([4, 0, 0, 0, 6, 4, 0, 0, 6, 5, 4, 0, 6, 5, 5, 4, 7, 5, 5, 4, 7, 5, 5, 4, 7, 6, 6, 4, 7, 6, 6, 4, 8, 7, 7, 5, 8, 8, 7, 6, 9, 8, 8, 7, 9, 9, 8, 8, 9, 9, 9, 8, 10, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
    [15, 0, 0, 0, 15, 14, 0, 0, 11, 15, 13, 0, 8, 12, 14, 12, 15, 10, 11, 11, 11, 8, 9, 10, 9, 14, 13, 9, 8, 10, 9, 8, 15, 14, 13, 13, 11, 14, 10, 12, 15, 10, 13, 12, 11, 14, 9, 12, 8, 10, 13, 8, 13, 7, 9, 12, 9, 12, 11, 10, 5, 8, 7, 6, 1, 4, 3, 2]),
];
export const fixedToken = (total, ones) => [6, total ? 4 * (total - 1) + ones : 3];
export const COEFF_TOKEN_DC = pairs([2, 0, 0, 0, 6, 1, 0, 0, 6, 6, 3, 0, 6, 7, 7, 6, 6, 8, 8, 7], [1, 0, 0, 0, 7, 1, 0, 0, 4, 6, 1, 0, 3, 3, 2, 5, 2, 3, 2, 0]);
// total_zeros [Tables 9-7, 9-8]: [total_coeff - 1][total_zeros]; of the chroma DC's four [Table 9-9 (a)]
export const TOTAL_ZEROS = [
  pairs([1, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9], [1, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 1]),
  pairs([3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 6, 6, 6, 6], [7, 6, 5, 4, 3, 5, 4, 3, 2, 3, 2, 3, 2, 1, 0]),
  pairs([4, 3, 3, 3, 4, 4, 3, 3, 4, 5, 5, 6, 5, 6], [5, 7, 6, 5, 4, 3, 4, 3, 2, 3, 2, 1, 1, 0]),
  pairs([5, 3, 4, 4, 3, 3, 3, 4, 3, 4, 5, 5, 5], [3, 7, 5, 4, 6, 5, 4, 3, 3, 2, 2, 1, 0]),
  pairs([4, 4, 4, 3, 3, 3, 3, 3, 4, 5, 4, 5], [5, 4, 3, 7, 6, 5, 4, 3, 2, 1, 1, 0]),
  pairs([6, 5, 3, 3, 3, 3, 3, 3, 4, 3, 6], [1, 1, 7, 6, 5, 4, 3, 2, 1, 1, 0]),
  pairs([6, 5, 3, 3, 3, 2, 3, 4, 3, 6], [1, 1, 5, 4, 3, 3, 2, 1, 1, 0]),
  pairs([6, 4, 5, 3, 2, 2, 3, 3, 6], [1, 1, 1, 3, 3, 2, 2, 1, 0]),
  pairs([6, 6, 4, 2, 2, 3, 2, 5], [1, 0, 1, 3, 2, 1, 1, 1]),
  pairs([5, 5, 3, 2, 2, 2, 4], [1, 0, 1, 3, 2, 1, 1]),
  pairs([4, 4, 3, 3, 1, 3], [0, 1, 1, 2, 1, 3]),
  pairs([4, 4, 2, 1, 3], [0, 1, 1, 1, 1]),
  pairs([3, 3, 1, 2], [0, 1, 1, 1]),
  pairs([2, 2, 1], [0, 1, 1]),
  pairs([1, 1], [0, 1]),
];
export const TOTAL_ZEROS_DC = [pairs([1, 2, 3, 3], [1, 1, 1, 0]), pairs([1, 2, 2], [1, 1, 0]), pairs([1, 1], [1, 0])];
// run_before [Table 9-10]: [zerosLeft - 1, 6 for more][run_before]
export const RUN_BEFORE = [
  pairs([1, 1], [1, 0]), pairs([1, 2, 2], [1, 1, 0]), pairs([2, 2, 2, 2], [3, 2, 1, 0]), pairs([2, 2, 2, 3, 3], [3, 2, 1, 1, 0]), pairs([2, 2, 3, 3, 3, 3], [3, 2, 3, 2, 1, 0]),
  pairs([2, 3, 3, 3, 3, 3, 3], [3, 0, 1, 3, 2, 5, 4]), pairs([3, 3, 3, 3, 3, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11], [7, 6, 5, 4, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
];
// the zig-zag scan of a 4 x 4 block's coefficients, row * 4 + column [8.5.6]
export const ZIGZAG = Uint8Array.of(0, 1, 4, 8, 5, 2, 3, 6, 9, 12, 13, 10, 7, 11, 14, 15);
// the 4 x 4 luma blocks of a macroblock in coding order [6.4.3]: their column and row
export const BLOCK_X = Uint8Array.of(0, 1, 0, 1, 2, 3, 2, 3, 0, 1, 0, 1, 2, 3, 2, 3), BLOCK_Y = Uint8Array.of(0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3);
// normAdjust [8.5.9] at a quantizer's remainder by 6, by the coefficient's place: [both even, both odd, the others]
const NORM = [[10, 16, 13], [11, 18, 14], [13, 20, 16], [14, 23, 18], [16, 25, 20], [18, 29, 23]];
export const placeOf = (i) => (i & 1 ? (i & 4 ? 1 : 2) : i & 4 ? 2 : 0);      // (i: row * 4 + column)
export const SCALE = NORM.map((n) => Int32Array.from({ length: 16 }, (_, i) => n[placeOf(i)]));
// QPc of a luma quantizer (chroma_qp_index_offset 0) [Table 8-15]
export const chromaQp = (qp) => (qp < 30 ? qp : [29, 30, 31, 32, 32, 33, 34, 34, 35, 35, 36, 36, 37, 37, 37, 38, 38, 38, 39, 39, 39, 39][qp - 30]);
// The scaled DC values of an Intra_16x16 macroblock [8.5.10]: c the 16 levels by row and column, replaced
export function lumaDc(c, qp) {
  const v = SCALE[qp % 6][0], q = Math.floor(qp / 6);
  hadamard(c);
  for (let i = 0; i < 16; i++) c[i] = q >= 2 ? c[i] * v << q - 2 : c[i] * v + (1 << 1 - q) >> 2 - q;
}
// The 4 x 4 Hadamard transform in place, its own inverse but for the scale
export function hadamard(c) {
  for (let i = 0; i < 16; i += 4) { const a = c[i] + c[i + 1], b = c[i + 2] + c[i + 3], d = c[i] - c[i + 1], e = c[i + 2] - c[i + 3]; c[i] = a + b; c[i + 1] = a - b; c[i + 2] = d - e; c[i + 3] = d + e; }
  for (let i = 0; i < 4; i++) { const a = c[i] + c[i + 4], b = c[i + 8] + c[i + 12], d = c[i] - c[i + 4], e = c[i + 8] - c[i + 12]; c[i] = a + b; c[i + 4] = a - b; c[i + 8] = d - e; c[i + 12] = d + e; }
}
// The scaled DC values of a chroma block's four [8.5.11], qp its own (chromaQp)
export function chromaDc(c, qp) {
  const v = SCALE[qp % 6][0], q = Math.floor(qp / 6), [a, b, d, e] = c;
  c[0] = (a + b + d + e) * v << q >> 1; c[1] = (a - b + d - e) * v << q >> 1; c[2] = (a + b - d - e) * v << q >> 1; c[3] = (a - b - d + e) * v << q >> 1;
}
// The inverse transform [8.5.12] of d, 16 scaled coefficients by row and column from `at` on, added to the prediction in
// p (a plane of `pitch` bytes a row, its samples `step` apart) from o on. d is left changed
export function addResidual(d, at, p, o, pitch, step) {
  for (let i = at; i < at + 16; i += 4) {
    const a = d[i] + d[i + 2], b = d[i] - d[i + 2], c = (d[i + 1] >> 1) - d[i + 3], e = d[i + 1] + (d[i + 3] >> 1);
    d[i] = a + e; d[i + 1] = b + c; d[i + 2] = b - c; d[i + 3] = a - e;
  }
  for (let i = at; i < at + 4; i++, o += step) {
    const a = d[i] + d[i + 8] + 32, b = d[i] - d[i + 8] + 32, c = (d[i + 4] >> 1) - d[i + 12], e = d[i + 4] + (d[i + 12] >> 1), o2 = o + 2 * pitch;
    p[o] = clamp(p[o] + (a + e >> 6)); p[o + pitch] = clamp(p[o + pitch] + (b + c >> 6)); p[o2] = clamp(p[o2] + (b - c >> 6)); p[o2 + pitch] = clamp(p[o2 + pitch] + (a - e >> 6));
  }
}
// The same for a block that has the DC value alone
export function addDc(dc, p, o, pitch, step) {
  const v = dc + 32 >> 6;
  if (v) for (let y = 0; y < 4; y++, o += pitch) for (let x = 0, q = o; x < 4; x++, q += step) p[q] = clamp(p[q] + v);
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
// The prediction of a macroblock's samples from the ones above and to the left of it [8.3.3, 8.3.4], in place in p at o
// (16 x 16 luma, step 1; 8 x 8 chroma, step 2). up, left: whether the macroblock there exists
export const PRED_V = 0, PRED_H = 1, PRED_DC = 2;             // Intra16x16PredMode; chroma's numbers are CHROMA_MODE's
export const CHROMA_MODE = [2, 1, 0];                         // intra_chroma_pred_mode of the three
export function predict(p, o, pitch, step, mode, up, left) {
  const n = step === 1 ? 16 : 8, w = n * step;
  if (mode === PRED_V) { for (let y = 0, q = o; y < n; y++, q += pitch) for (let x = 0; x < w; x += step) p[q + x] = p[o - pitch + x]; return; }
  if (mode === PRED_H) { for (let y = 0, q = o; y < n; y++, q += pitch) for (let x = 0, v = p[q - step]; x < w; x += step) p[q + x] = v; return; }
  const sum = (at, by, count) => { let s = 0; for (let i = 0; i < count; i++) s += p[at + i * by]; return s; };
  const fill = (at, size, v) => { for (let y = 0, q = at; y < size; y++, q += pitch) for (let x = 0; x < size * step; x += step) p[q + x] = v; };
  if (n === 16) { fill(o, 16, up && left ? sum(o - pitch, 1, 16) + sum(o - 1, pitch, 16) + 16 >> 5 : up ? sum(o - pitch, 1, 16) + 8 >> 4 : left ? sum(o - 1, pitch, 16) + 8 >> 4 : 128); return; }
  // (each 4 x 4 chroma block by its own neighbours; the two off the diagonal take one side's alone where it is there)
  for (let by = 0; by < 2; by++) for (let bx = 0; bx < 2; bx++) {
    const at = o + 4 * by * pitch + 4 * bx * step, a = up ? sum(o - pitch + 4 * bx * step, step, 4) : -1, b = left ? sum(o + 4 * by * pitch - step, pitch, 4) : -1;
    fill(at, 4, bx === by && up && left ? a + b + 4 >> 3 : up && (bx >= by || !left) ? a + 2 >> 2 : left ? b + 2 >> 2 : 128);
  }
}
