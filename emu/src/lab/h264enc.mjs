// The intra picture of the lab's movie file (A-MOVPIC; src/lab/movfile.mjs, docs/hle-gaps/4.8.md 4.8.59): an H.264
// slice (ITU-T H.264, the clauses in brackets) of Intra_16x16 macroblocks, 4:2:0, CAVLC, one quantizer, no loop filter.
// Each macroblock takes of the vertical, the horizontal and the DC prediction the one nearest to the frame; its
// residual goes through the standard's transform, and the encoder keeps the picture a decoder makes of it, from which
// the next macroblocks are predicted. Pure: the tables and the inverse transforms are the decoder's (src/dev/cavlc.mjs)
import { BLOCK_X, BLOCK_Y, CHROMA_MODE, COEFF_TOKEN, COEFF_TOKEN_DC, PRED_DC, PRED_H, PRED_V, RUN_BEFORE, SCALE, TOTAL_ZEROS, TOTAL_ZEROS_DC, ZIGZAG,
  addDc, addResidual, chromaDc, chromaQp, fixedToken, hadamard, lumaDc, placeOf, predict } from '../dev/cavlc.mjs';

// A NAL unit's bits as they are written, the emulation prevention bytes put in [7.4.1.1]
class Out {
  constructor(size) { this.b = new Uint8Array(size); this.n = 0; this.acc = 0; this.k = 0; this.z = 0; }
  // the low n bits of v, 24 at most
  put(v, n) {
    this.acc = this.acc << n | v; this.k += n;
    while (this.k >= 8) { this.k -= 8; this.byte(this.acc >>> this.k & 255); }
    this.acc &= (1 << this.k) - 1;
  }
  byte(v) {
    if (this.n + 2 > this.b.length) { const b = new Uint8Array(2 * this.b.length); b.set(this.b); this.b = b; }
    if (this.z >= 2 && v <= 3) { this.b[this.n++] = 3; this.z = 0; }
    this.b[this.n++] = v; this.z = v ? 0 : this.z + 1;
  }
  ue(v) { const n = 31 - Math.clz32(v + 1); this.put(0, n); this.put(v + 1, n + 1); }             // [9.1]
  se(v) { this.ue(v > 0 ? 2 * v - 1 : -2 * v); }
}
// The levels of a block in scan order, lv[from..from + most), as residual_block_cavlc [7.3.5.3.2, 9.2.4]; nC: the
// neighbours' count, -1 for a chroma DC block. Returns how many are not 0
const at = new Uint8Array(16);
function residual(w, lv, from, most, nC) {
  let total = 0;
  for (let i = most - 1; i >= 0; i--) if (lv[from + i]) at[total++] = i;                             // (the highest first)
  let ones = 0;
  while (ones < 3 && ones < total && Math.abs(lv[from + at[ones]]) === 1) ones += 1;
  const token = nC < 0 ? COEFF_TOKEN_DC[4 * total + ones] : nC < 8 ? COEFF_TOKEN[nC < 2 ? 0 : nC < 4 ? 1 : 2][4 * total + ones] : fixedToken(total, ones);
  w.put(token[1], token[0]);
  if (!total) return 0;
  for (let i = 0; i < ones; i++) w.put(lv[from + at[i]] < 0 ? 1 : 0, 1);
  for (let i = ones, size = total > 10 && ones < 3 ? 1 : 0; i < total; i++) {
    const v = lv[from + at[i]], a = Math.abs(v);
    let code = 2 * a - (v < 0 ? 1 : 2);
    if (i === ones && ones < 3) code -= 2;
    // (level_prefix: zeros and a 1; from 15 << size on, or 30 without a suffix, a suffix of 12 bits)
    if (!size && code < 14) w.put(1, code + 1);
    else if (!size && code < 30) { w.put(1, 15); w.put(code - 14, 4); } else if (size && code < 15 << size) { w.put(1, (code >> size) + 1); w.put(code & (1 << size) - 1, size); } else {
      const rest = code - (size ? 15 << size : 30);
      if (rest > 4095) throw new Error(`h264enc: a level of ${v} does not fit a Baseline stream`);
      w.put(1, 16); w.put(rest, 12);
    }
    if (!size) size = 1;
    if (a > 3 << size - 1 && size < 6) size += 1;
  }
  let left = at[0] + 1 - total;
  if (total < most) { const c = (nC < 0 ? TOTAL_ZEROS_DC : TOTAL_ZEROS)[total - 1][left]; w.put(c[1], c[0]); }
  for (let i = 0; i < total - 1 && left; i++) { const run = at[i] - at[i + 1] - 1, c = RUN_BEFORE[Math.min(left, 7) - 1][run]; w.put(c[1], c[0]); left -= run; }
  return total;
}
// The forward transform of src less pred, a 4 x 4 block at o, into f (row * 4 + column)
function forward(f, src, pred, o, pitch, step) {
  for (let i = 0, p = o; i < 16; i += 4, p += pitch) {
    const a = src[p] - pred[p], b = src[p + step] - pred[p + step], c = src[p + 2 * step] - pred[p + 2 * step], d = src[p + 3 * step] - pred[p + 3 * step];
    const s = a + d, t = b + c, u = b - c, v = a - d;
    f[i] = s + t; f[i + 1] = 2 * v + u; f[i + 2] = s - t; f[i + 3] = v - 2 * u;
  }
  for (let i = 0; i < 4; i++) {
    const s = f[i] + f[i + 12], t = f[i + 4] + f[i + 8], u = f[i + 4] - f[i + 8], v = f[i] - f[i + 12];
    f[i] = s + t; f[i + 4] = 2 * v + u; f[i + 8] = s - t; f[i + 12] = v - 2 * u;
  }
}
// the quantizer's factors for the three places of a coefficient (cavlc.mjs placeOf), at a remainder by 6: 2^21 over the
// place's gain and the decoder's scale
const FACTOR = [[13107, 5243, 8066], [11916, 4660, 7490], [10082, 4194, 6554], [9362, 3647, 5825], [8192, 3355, 5243], [7282, 2893, 4559]];
const quantizer = (qp) => { const bits = 15 + Math.floor(qp / 6), third = Math.floor(2 ** bits / 3); return { f: Int32Array.from({ length: 16 }, (_, i) => FACTOR[qp % 6][placeOf(i)]), bits, third }; };
// (up to 2^15 times 2^14 and the rounding: below 2^30)
const level = (v, f, round, bits) => (v < 0 ? -(-v * f + round >> bits) : v * f + round >> bits);
export const LEAST_QP = 12;                      // (below it a level may be too large for a Baseline stream)

// The planes [Y, C] of a frame [w, h, rows] as its picture has them: rows as S-SCENE's (a line's bytes Y Cb Y Cr ...),
// whole macroblocks high, the last line repeated; the chroma of two lines is their mean
export function planesOf([w, h, rows]) {
  const high = 16 * Math.ceil(h / 16), y = new Uint8Array(w * high), c = new Uint8Array(w * high / 2);
  for (let j = 0; j < high; j++) { const r = rows[Math.min(j, h - 1)]; for (let x = 0, o = j * w; x < w; x++) y[o + x] = r[2 * x]; }
  for (let j = 0; j < high; j += 2) { const a = rows[Math.min(j, h - 1)], b = rows[Math.min(j + 1, h - 1)]; for (let x = 0, o = j / 2 * w; x < w; x++) c[o + x] = a[2 * x + 1] + b[2 * x + 1] + 1 >> 1; }
  return [y, c];
}
// The IDR picture of a frame w wide (whole macroblocks) at the quantizer qp: {unit: its NAL unit with idr_pic_id 1,
// made: the planes a decoder makes of it}. frame_num_bits: the sequence's; the parameter sets' quantizer 26, deblocking
// control present. planes: the frame's own [Y, C] in whole macroblocks, for a frame without rows; order: the bits of
// a picture order count of 0, where the sequence has them [7.3.3]. withId(unit, 2) is the same picture for the next
// IDR, whose id has to be another one [7.4.3]
export function intraPicture(frame, qp, frame_num_bits, { planes = planesOf(frame), order = 0 } = {}) {
  const [w] = frame, [sy, sc] = planes, mw = w / 16, mh = sy.length / w / 16, out = new Out(1 << 20);
  if (!(qp >= LEAST_QP && qp <= 51)) throw new Error(`h264enc: the quantizer ${qp}`);
  out.put(0x65, 8); out.ue(0); out.ue(7); out.ue(0); out.put(0, frame_num_bits); out.ue(1);         // slice header [7.3.3]
  out.put(0, order + 2); out.se(qp - 26); out.ue(1);
  const y = new Uint8Array(sy.length), c = new Uint8Array(sc.length), Q = quantizer(qp), qc = chromaQp(qp), C = quantizer(qc);
  const scale = SCALE[qp % 6], q = Math.floor(qp / 6), cscale = SCALE[qc % 6], cq = Math.floor(qc / 6);
  const lw = 4 * mw, cw = 2 * mw, luma = new Uint8Array(lw * 4 * mh), chroma = [new Uint8Array(cw * 2 * mh), new Uint8Array(cw * 2 * mh)];
  const near = (t, width, x, y) => { const a = x ? t[y * width + x - 1] : -1, b = y ? t[(y - 1) * width + x] : -1; return a < 0 ? Math.max(b, 0) : b < 0 ? a : a + b + 1 >> 1; };
  // f: a macroblock's coefficients, 16 for each block in coding order (luma), 4 and 4 blocks (chroma); lv: their levels
  // in scan order, 15 for each from 1 on; dc by row and column
  const one = new Int32Array(16), lv = new Int32Array(24 * 16), dc = new Int32Array(16), dcl = new Int32Array(16), cdc = [new Int32Array(4), new Int32Array(4)], cl = [new Int32Array(4), new Int32Array(4)], some = new Uint8Array(24), d = new Int32Array(16);
  // the AC levels of the block transformed into `one`: whether there are any
  const levels = (k, { f, bits, third }) => { let any = 0; for (let i = 1; i < 16; i++) { const z = ZIGZAG[i], v = level(one[z], f[z], third, bits); lv[16 * k + i] = v; any |= v; } some[k] = any ? 1 : 0; return any !== 0; };
  const back = (k, s, q, v, p, o, step) => {
    if (some[k]) { for (let i = 1; i < 16; i++) { const z = ZIGZAG[i]; d[z] = lv[16 * k + i] * s[z] << q; } d[0] = v; addResidual(d, 0, p, o, w, step); } else if (v) addDc(v, p, o, w, step);
  };
  const off = (src, p, o, rows, width, most) => { let s = 0; for (let j = 0; j < rows && s < most; j++, o += w) for (let x = 0; x < width; x++) s += Math.abs(src[o + x] - p[o + x]); return s; };
  // the best prediction, left in p; step 1 luma, 2 both chroma planes (o is Cb's)
  const choose = (src, p, o, step, up, left) => {
    const rows = 16 / step, put = (m) => { predict(p, o, w, step, m, up, left); if (step === 2) predict(p, o + 1, w, step, m, up, left); };
    let best = -1, least = Infinity, last = -1;
    for (const m of [PRED_DC, ...(up ? [PRED_V] : []), ...(left ? [PRED_H] : [])]) { put(m); last = m; const s = off(src, p, o, rows, 16, least); if (s < least) { least = s; best = m; } }
    if (last !== best) put(best);
    return best;
  };
  for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) {
    const oy = 16 * (my * w + mx), oc = 8 * my * w + 16 * mx, mode = choose(sy, y, oy, 1, my > 0, mx > 0), cmode = choose(sc, c, oc, 2, my > 0, mx > 0);
    let ac = false, cac = false;
    for (let k = 0; k < 16; k++) { forward(one, sy, y, oy + 4 * BLOCK_Y[k] * w + 4 * BLOCK_X[k], w, 1); dc[4 * BLOCK_Y[k] + BLOCK_X[k]] = one[0]; if (levels(k, Q)) ac = true; }
    hadamard(dc);
    for (let i = 0; i < 16; i++) { const z = ZIGZAG[i]; dcl[i] = level(dc[z] / 2 | 0, Q.f[0], 2 * Q.third, Q.bits + 1); }
    for (let i = 0; i < 16; i++) dc[ZIGZAG[i]] = dcl[i];
    lumaDc(dc, qp);
    for (let k = 0; k < 16; k++) back(k, scale, q, dc[4 * BLOCK_Y[k] + BLOCK_X[k]], y, oy + 4 * BLOCK_Y[k] * w + 4 * BLOCK_X[k], 1);
    let cany = 0;
    for (let j = 0; j < 2; j++) {
      const e = cdc[j];
      for (let k = 0; k < 4; k++) { forward(one, sc, c, oc + j + 4 * (k >> 1) * w + 8 * (k & 1), w, 2); e[k] = one[0]; if (levels(16 + 4 * j + k, C)) cac = true; }
      const [a, b, g, h] = e, v = [a + b + g + h, a - b + g - h, a + b - g - h, a - b - g + h];
      for (let k = 0; k < 4; k++) { cl[j][k] = e[k] = level(v[k], C.f[0], 2 * C.third, C.bits + 1); cany |= e[k]; }
      chromaDc(e, qc);
      for (let k = 0; k < 4; k++) back(16 + 4 * j + k, cscale, cq, e[k], c, oc + j + 4 * (k >> 1) * w + 8 * (k & 1), 2);
    }
    // the macroblock [7.3.5]: its type, the chroma's prediction, no change of the quantizer, the residual
    const coded = cac ? 2 : cany ? 1 : 0;
    out.ue(1 + mode + 4 * coded + (ac ? 12 : 0)); out.ue(CHROMA_MODE[cmode]); out.se(0);
    residual(out, dcl, 0, 16, near(luma, lw, 4 * mx, 4 * my));
    if (ac) for (let k = 0; k < 16; k++) { const x = 4 * mx + BLOCK_X[k], v = 4 * my + BLOCK_Y[k]; luma[v * lw + x] = residual(out, lv, 16 * k + 1, 15, near(luma, lw, x, v)); }
    if (coded) for (const l of cl) residual(out, l, 0, 4, -1);
    if (coded === 2) for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) { const x = 2 * mx + (k & 1), v = 2 * my + (k >> 1); chroma[j][v * cw + x] = residual(out, lv, 16 * (16 + 4 * j + k) + 1, 15, near(chroma[j], cw, x, v)); }
  }
  out.put(1, 1); if (out.k) out.put(0, 8 - out.k);                                              // rbsp_trailing_bits
  return { unit: out.b.slice(0, out.n), made: [y, c] };
}
// idr_pic_id is ue(1) = 010 or ue(2) = 011: the bit after the type's byte, 9 bits, frame_num and 2 bits. (The byte it
// lies in is never 0 to 3: no emulation prevention byte comes or goes.)
export function withId(unit, id, frame_num_bits) {
  const b = unit.slice(), n = 8 + 9 + frame_num_bits + 2, k = n >> 3, bit = 128 >> (n & 7);
  if (id === 2) b[k] |= bit; else b[k] &= ~bit;
  return b;
}
