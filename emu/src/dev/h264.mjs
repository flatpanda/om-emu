// The pictures of an H.264 stream (ITU-T H.264, the clauses in brackets) as the movie decoder's stand-in reads them
// (src/dev/vdec.mjs S-VDEC): the NAL units of an Annex B stream up to a picture's first slice, and of those the
// sequence and picture parameter sets, the slice's header and its macroblocks, by the format's public definition. Only
// the forms the lab writes are read, its movie file's (src/lab/movfile.mjs) and the movie encoder's stand-in's
// (src/dev/h264enc.mjs): Baseline or Main profile, frames, CAVLC, one slice group, one slice a picture, its macroblocks
// Intra_16x16, I_PCM or skipped. Anything else ends in a StreamError that names it. Pure: imports only the residual's
// tables and transforms.
import { BLOCK_X, BLOCK_Y, CHROMA_MODE, COEFF_TOKEN, COEFF_TOKEN_DC, PRED_DC, PRED_H, PRED_V, RUN_BEFORE, SCALE, TOTAL_ZEROS, TOTAL_ZEROS_DC, ZIGZAG,
  addDc, addResidual, chromaDc, chromaQp, lumaDc, predict } from './cavlc.mjs';
export class StreamError extends Error { constructor(m) { super(m); this.name = 'StreamError'; } }
export const NAL_NAMES = new Map([[1, 'a slice of a picture'], [2, 'data partition A'], [3, 'data partition B'], [4, 'data partition C'], [5, 'a slice of an intra picture'],
  [6, 'SEI'], [7, 'a sequence parameter set'], [8, 'a picture parameter set'], [9, 'an access unit delimiter'], [10, 'the end of a sequence'], [11, 'the end of the stream'], [12, 'filler data'],
  [19, 'a slice of an auxiliary picture'], [20, 'a slice extension']]);
const refuse = (why) => { throw new StreamError(why); };

class Bits {
  constructor(bytes, what) { this.b = bytes; this.what = what; this.i = 0; }
  u(n) {
    let v = 0;
    for (; n; n--, this.i++) {
      if (this.i >= 8 * this.b.length) refuse(`${this.what} ends inside a field`);
      v = v * 2 + (this.b[this.i >> 3] >> 7 - (this.i & 7) & 1);
    }
    return v;
  }
  ue() { let n = 0; while (!this.u(1)) if (++n > 31) refuse(`${this.what} has an Exp-Golomb code of over 31 zeros`); return 2 ** n - 1 + this.u(n); }      // [9.1]
  bytes() { return Math.ceil(this.i / 8); }
  se() { const k = this.ue(); return k % 2 ? (k + 1) / 2 : -k / 2; }                                                                     // [9.1.1]
}
// a NAL unit's payload without its header byte and its emulation prevention bytes [7.3.1]; at most `most` bytes of it
function payload(b, at, end, most) {
  const out = [];
  for (let i = at + 1, z = 0; i < end && out.length < most; i++) {
    if (z >= 2 && b[i] === 3) { z = 0; continue; }
    out.push(b[i]);
    z = b[i] ? 0 : z + 1;
  }
  return out;
}
// The NAL units that start in b [B.1.1]: {type, at (the header byte's index), end}; the last one's end is b's
export function nalUnits(b) {
  const out = [];
  let at = -1;
  for (let i = 0; i + 3 < b.length; i++) {
    if (b[i] || b[i + 1] || b[i + 2] !== 1) { if (at < 0 && b[i]) refuse(`the stream starts with the byte 0x${b[i].toString(16)}, not with a start code`); continue; }
    if (at >= 0) { let e = i; while (e > at + 1 && !b[e - 1]) e--; out.at(-1).end = e; }                       // (trailing zero bytes are not the unit's)
    at = i + 3; out.push({ type: b[at] & 31, at, end: b.length }); i += 2;
  }
  return out;
}
// seq_parameter_set_rbsp [7.3.2.1.1], as far as the frame's size and its crop
export function readSps(bytes) {
  const r = new Bits(bytes, 'the sequence parameter set'), profile = r.u(8);
  if (profile !== 66 && profile !== 77) refuse(`profile_idc ${profile}: only a Baseline (66) or Main (77) stream is read`);
  r.u(8);                                                                                      // (the constraint flags)
  const level = r.u(8), id = r.ue(), frame_num_bits = r.ue() + 4, poc = r.ue();
  if (id > 31) refuse(`seq_parameter_set_id ${id}`);
  if (frame_num_bits > 16) refuse(`log2_max_frame_num ${frame_num_bits}`);
  let poc_bits = 0;
  if (poc === 0) poc_bits = r.ue() + 4;
  else if (poc === 1) { r.u(1); r.se(); r.se(); for (let n = r.ue(); n > 0; n--) r.se(); }
  else if (poc !== 2) refuse(`pic_order_cnt_type ${poc}`);
  const refs = r.ue();
  r.u(1);                                                                                      // (gaps in frame_num)
  const mbs = [r.ue() + 1, r.ue() + 1];
  if (!r.u(1)) refuse('frame_mbs_only_flag 0: a stream of fields is not read');
  if (mbs[0] > 256 || mbs[1] > 256) refuse(`a picture of ${mbs.join(' x ')} macroblocks`);
  r.u(1);                                                                                      // (direct_8x8_inference_flag)
  const crop = r.u(1) ? [r.ue(), r.ue(), r.ue(), r.ue()] : null;                                // left, right, top, bottom in units of 2 samples
  return { id, profile, level, frame_num_bits, poc, poc_bits, refs, mbs, crop };
}
// pic_parameter_set_rbsp [7.3.2.2]
export function readPps(bytes) {
  const r = new Bits(bytes, 'the picture parameter set'), id = r.ue(), sps = r.ue(), cabac = r.u(1);
  if (id > 255 || sps > 31) refuse(`pic_parameter_set_id ${id}, seq_parameter_set_id ${sps}`);
  if (cabac) refuse('entropy_coding_mode_flag 1: a CABAC stream\'s slices go through the entropy unit, whose output is not known');
  const poc_pair = r.u(1);
  if (r.ue()) refuse('more than one slice group');
  const refs = [r.ue(), r.ue()];
  if (refs[0] || refs[1]) refuse(`num_ref_idx_active_minus1 ${refs}: only one reference is read`);
  const weighted = r.u(1);
  const weighted_b = r.u(2), quant = 26 + r.se();
  r.se();                                                                                      // (pic_init_qs)
  const chroma_offset = r.se();
  return { id, sps, poc_pair, weighted, weighted_b, quant, chroma_offset, deblocking: r.u(1), constrained: r.u(1), redundant: r.u(1) };
}
export const SLICE_P = 0, SLICE_B = 1, SLICE_I = 2;
// The stream's first picture: the parameter sets on the way are put into held ({sps: Map, pps: Map}), which keeps those
// of the pictures before (an SPS comes with an intra picture only). Returns {types (the NAL units met), slice: {nal,
// type, frame_num}, sps, pps, at (the slice's index), end (the index after the header's part that was read, less its
// emulation prevention bytes)}. bytes: the stream's beginning; every unit before the slice has to end in it
export function readPicture(bytes, held) {
  const types = [];
  for (const { type, at, end } of nalUnits(bytes)) {
    types.push(type);
    if (bytes[at] & 0x80) refuse(`NAL unit ${types.length} has its forbidden bit set`);
    if (type === 1 || type === 5) {
      const r = new Bits(payload(bytes, at, end, 32), 'the slice header'), first = r.ue(), kind = r.ue(), id = r.ue(), pps = held.pps.get(id);
      if (first) refuse(`the first slice starts at macroblock ${first}`);
      if (kind > 9 || ![SLICE_P, SLICE_B, SLICE_I].includes(kind % 5)) refuse(`slice_type ${kind}: only P, B and I slices are read`);
      if (!pps) refuse(`the slice names picture parameter set ${id}, which has not come`);
      const sps = held.sps.get(pps.sps);
      if (!sps) refuse(`picture parameter set ${id} names sequence parameter set ${pps.sps}, which has not come`);
      return { types, slice: { nal: type, type: kind % 5, frame_num: r.u(sps.frame_num_bits) }, sps, pps, at, end: Math.min(end, at + 1 + r.bytes()) };
    }
    if (type === 7 || type === 8) {
      if (end === bytes.length) refuse(`${NAL_NAMES.get(type)} runs past the first ${bytes.length} bytes`);
      const p = payload(bytes, at, end, Infinity), set = type === 7 ? readSps(p) : readPps(p);
      (type === 7 ? held.sps : held.pps).set(set.id, set);
    } else if (type !== 6 && type !== 9) refuse(`NAL unit type ${type} (${NAL_NAMES.get(type) ?? 'not one of a picture'})`);
  }
  return refuse(`no slice in the first ${bytes.length} bytes, NAL unit types ${types.join(' ') || 'none'}`);
}

// ---- the slice's data [7.3.4, 7.3.5], in the lab's forms: an I picture's macroblocks Intra_16x16 (vertical, horizontal
// or DC prediction) or I_PCM, as the files of v2026.12.27 and before have them; every one of a P or a B picture skipped; no
// loop filter. Another macroblock would need the other predictions or the filter: refused
// The bits of a NAL unit, b from its header byte on, without its emulation prevention bytes [7.3.1]. Nothing tells the
// decoder the unit's length: it ends at the latest where three bytes come that a unit cannot hold, or where b ends
const STEP = 1 << 16;
class UnitBits {
  constructor(b, what) { this.b = b; this.what = what; this.o = new Uint8Array(STEP + 16); this.n = 0; this.raw = 1; this.z = 0; this.cuts = []; this.over = false; this.p = 0; this.limit = 0; this.more(); }
  // (limit: the bits that can be passed before more has to come; a look ahead reads up to 4 bytes behind them)
  more() {
    while (this.p > this.limit || !this.limit) {
      if (this.over) refuse(`${this.what} runs past the ${this.b.length} bytes read`);
      if (this.n + STEP + 16 > this.o.length) { const o = new Uint8Array(2 * this.o.length); o.set(this.o.subarray(0, this.n)); this.o = o; }
      const { b, o } = this, end = Math.min(b.length, this.raw + STEP);
      let { n, raw, z } = this;
      for (; raw < end; raw++) {
        const v = b[raw];
        if (z >= 2 && v <= 3) { if (v < 3) break; this.cuts.push(n); z = 0; continue; }
        o[n++] = v; z = v ? 0 : z + 1;
      }
      this.over = raw < end || raw === b.length;
      this.n = n; this.raw = raw; this.z = z; this.limit = Math.max(1, 8 * (this.over ? n : n - 4));
    }
  }
  // the next 25 bits at most, as the top ones of 32
  top() { const { o, p } = this, i = p >> 3; return (o[i] << 24 | o[i + 1] << 16 | o[i + 2] << 8 | o[i + 3]) << (p & 7); }
  skip(n) { if ((this.p += n) > this.limit) this.more(); }
  bit() { const v = this.o[this.p >> 3] >> 7 - (this.p & 7) & 1; this.skip(1); return v; }
  u(n) { let v = 0; for (; n > 16; n -= 16) v = v * 65536 + this.u(16); if (n) { v = v * 2 ** n + (this.top() >>> 32 - n); this.skip(n); } return v; }
  ue() { let n = 0; while (!this.bit()) if (++n > 31) refuse(`${this.what} has an Exp-Golomb code of over 31 zeros`); return 2 ** n - 1 + this.u(n); }
  se() { const k = this.ue(); return k % 2 ? (k + 1) / 2 : -k / 2; }
  align(name) { while (this.p & 7) if (this.bit()) refuse(`${this.what}: ${name} is not 0`); }
  bytes(out) { const at = this.p >> 3; this.skip(8 * out.length); out.set(this.o.subarray(at, at + out.length)); }
  // the bytes of b up to the last one read
  get used() { const n = Math.ceil(this.p / 8); return 1 + n + this.cuts.filter((c) => c < n).length; }
}
const MB_I_PCM = 25;
// A table of codes as one entry for each `bits` ahead: the code's length << 8 | its index in the table; 0: no code
const looked = (codes, bits) => { const t = new Uint16Array(1 << bits); codes.forEach(([n, v], i) => { if (n) t.fill(n << 8 | i, v << bits - n, v + 1 << bits - n); }); return t; };
let tables = null;
const made = () => (tables ??= { token: COEFF_TOKEN.map((c) => looked(c, 16)), dc: looked(COEFF_TOKEN_DC, 8), zeros: TOTAL_ZEROS.map((c) => looked(c, 9)), zeros_dc: TOTAL_ZEROS_DC.map((c) => looked(c, 3)), run: RUN_BEFORE.map((c) => looked(c, 11)) });
const levels = new Int32Array(16), DC_SCAN = Uint8Array.of(0, 1, 2, 3);
// residual_block_cavlc [7.3.5.3.2, 9.2]: the block's coefficients into out at at + scan[..], each times scale[scan[..]]
// << q where a scale is given. nC: the neighbours' count, -1 for a chroma DC block; first and most: the first one's
// place in the scan and how many there may be. Returns how many are not 0
function residual(r, T, nC, first, most, scan, out, at, scale, q) {
  const code = (t, bits, what) => { const e = t[r.top() >>> 32 - bits]; if (!e) refuse(`${r.what} has bits that are no ${what}`); r.skip(e >> 8); return e & 255; };
  let e;
  if (nC < 0) e = code(T.dc, 8, 'coeff_token');
  else if (nC < 8) e = code(T.token[nC < 2 ? 0 : nC < 4 ? 1 : 2], 16, 'coeff_token');
  else { e = r.u(6); e = e === 3 ? 0 : e + 4; }                                                // (fixedToken)
  const total = e >> 2, ones = e & 3;
  if (!total) return 0;
  if (total > most || ones > total) refuse(`${r.what} has ${total} coefficients with ${ones} trailing ones in a block of ${most}`);
  let size = total > 10 && ones < 3 ? 1 : 0;
  for (let i = 0; i < total; i++) {
    if (i < ones) { levels[i] = r.bit() ? -1 : 1; continue; }
    let prefix = 0;
    while (!r.bit()) if (++prefix > 15) refuse(`${r.what} has a level_prefix above 15, which a Baseline stream has not`);
    let v = (prefix << size) + (prefix < 14 || (prefix === 14 && size) ? r.u(size) : r.u(prefix === 14 ? 4 : 12));
    if (prefix === 15 && !size) v += 15;
    if (i === ones && ones < 3) v += 2;
    levels[i] = v & 1 ? -(v + 1 >> 1) : v + 2 >> 1;
    if (!size) size = 1;
    if (Math.abs(levels[i]) > 3 << size - 1 && size < 6) size += 1;
  }
  let left = total === most ? 0 : nC < 0 ? code(T.zeros_dc[total - 1], 3, 'total_zeros') : code(T.zeros[total - 1], 9, 'total_zeros');
  if (left + total > most) refuse(`${r.what} has ${left} zeros and ${total} coefficients in a block of ${most}`);
  for (let i = 0, k = first + left + total - 1; i < total; i++, k--) {
    const z = scan[k];
    out[at + z] = scale ? levels[i] * scale[z] << q : levels[i];
    if (left && i < total - 1) { const run = code(T.run[Math.min(left, 7) - 1], 11, 'run_before'); if (run > left) refuse(`${r.what} has a run of ${run} zeros of ${left}`); left -= run; k -= run; }
  }
  return total;
}
// The planes [Y, C] of an I picture's macroblocks, r behind the slice's header
function intraPlanes(r, [mw, mh], quant, offset, no) {
  const T = made(), w = 16 * mw, y = new Uint8Array(w * 16 * mh), c = new Uint8Array(w * 8 * mh), pcm = new Uint8Array(384), dc = new Int32Array(16), d = new Int32Array(256), cdc = [new Int32Array(4), new Int32Array(4)];
  // (count: the coefficients of each 4 x 4 block, luma's, then Cb's and Cr's of 4 x 4 chroma samples)
  const lw = 4 * mw, cw = 2 * mw, luma = new Uint8Array(lw * 4 * mh), chroma = [new Uint8Array(cw * 2 * mh), new Uint8Array(cw * 2 * mh)];
  const near = (t, width, x, y) => { const a = x ? t[y * width + x - 1] : -1, b = y ? t[(y - 1) * width + x] : -1; return a < 0 ? Math.max(b, 0) : b < 0 ? a : a + b + 1 >> 1; };
  let qp = quant;
  for (let n = 0; n < mw * mh; n++) {
    const type = r.ue(), mx = n % mw, my = Math.floor(n / mw), oy = 16 * (my * w + mx), oc = 8 * my * w + 16 * mx;
    if (type === MB_I_PCM) {
      r.align('pcm_alignment_zero_bit'); r.bytes(pcm);
      for (let k = 0; k < 16; k++) y.set(pcm.subarray(16 * k, 16 * k + 16), oy + k * w);
      for (let k = 0; k < 8; k++) for (let i = 0, o = oc + k * w; i < 8; i++) { c[o + 2 * i] = pcm[256 + 8 * k + i]; c[o + 2 * i + 1] = pcm[320 + 8 * k + i]; }
      for (let k = 0; k < 4; k++) luma.fill(16, (4 * my + k) * lw + 4 * mx, (4 * my + k) * lw + 4 * mx + 4);
      for (const t of chroma) for (let k = 0; k < 2; k++) t.fill(16, (2 * my + k) * cw + 2 * mx, (2 * my + k) * cw + 2 * mx + 2);
      continue;
    }
    if (type < 1 || type > MB_I_PCM) no(type, n);
    const mode = type - 1 & 3, coded = Math.floor((type - 1) / 4) % 3, ac = type > 12, cmode = CHROMA_MODE.indexOf(r.ue());
    if (mode > PRED_DC || cmode < 0) refuse(`macroblock ${n} has the plane prediction, which is not decoded`);
    if ([mode, cmode].some((m) => (m === PRED_V && !my) || (m === PRED_H && !mx))) refuse(`macroblock ${n} is predicted from outside the picture`);
    qp = (qp + r.se() + 52) % 52;
    const q = Math.floor(qp / 6), scale = SCALE[qp % 6];
    predict(y, oy, w, 1, mode, my > 0, mx > 0);
    dc.fill(0);
    residual(r, T, near(luma, lw, 4 * mx, 4 * my), 0, 16, ZIGZAG, dc, 0, null, 0);
    lumaDc(dc, qp);
    for (let k = 0; k < 16; k++) {
      const bx = BLOCK_X[k], by = BLOCK_Y[k], x4 = 4 * mx + bx, y4 = 4 * my + by, o = oy + 4 * by * w + 4 * bx, v = dc[4 * by + bx];
      const got = ac ? luma[y4 * lw + x4] = residual(r, T, near(luma, lw, x4, y4), 1, 15, ZIGZAG, d, 0, scale, q) : 0;
      if (got) { d[0] = v; addResidual(d, 0, y, o, w, 1); d.fill(0, 0, 16); } else if (v) addDc(v, y, o, w, 1);
    }
    const qc = chromaQp(Math.max(0, Math.min(51, qp + offset))), cq = Math.floor(qc / 6), cscale = SCALE[qc % 6];
    for (let j = 0; j < 2; j++) {
      predict(c, oc + j, w, 2, cmode, my > 0, mx > 0);
      cdc[j].fill(0);
      if (coded) { residual(r, T, -1, 0, 4, DC_SCAN, cdc[j], 0, null, 0); chromaDc(cdc[j], qc); }
    }
    for (let j = 0; j < 2; j++) for (let k = 0; k < 4; k++) {
      const bx = k & 1, by = k >> 1, x4 = 2 * mx + bx, y4 = 2 * my + by, o = oc + j + 4 * by * w + 8 * bx, v = cdc[j][k];
      const got = coded === 2 ? chroma[j][y4 * cw + x4] = residual(r, T, near(chroma[j], cw, x4, y4), 1, 15, ZIGZAG, d, 0, cscale, cq) : 0;
      if (got) { d[0] = v; addResidual(d, 0, c, o, w, 2); d.fill(0, 0, 16); } else if (v) addDc(v, c, o, w, 2);
    }
  }
  return [y, c];
}
// The picture whose slice starts at b[0] (its NAL header byte), by its parameter sets: {used (its bytes), ref (whether
// later pictures refer to it), idr, planes: [Y, C] for an intra picture, C as Cb Cr pairs, each row as wide as the
// coded picture; null for a P picture, which is its reference again, and for a B picture, which is the mean of the two
// it refers to: b says so}
export function readSliceData(b, { sps, pps }) {
  const r = new UnitBits(b, 'the slice'), nal = b[0] & 31, ref = (b[0] >> 5 & 3) !== 0, idr = nal === 5, [mw, mh] = sps.mbs;
  r.ue(); const kind = r.ue() % 5, p = kind !== SLICE_I, bi = kind === SLICE_B; r.ue();   // (read by readPicture: the first macroblock, the type, the PPS)
  r.u(sps.frame_num_bits);
  if (idr) r.ue();                                                                             // (idr_pic_id)
  if (sps.poc === 1) refuse('pic_order_cnt_type 1');
  if (sps.poc === 0) { r.u(sps.poc_bits); if (pps.poc_pair) refuse('bottom_field_pic_order_in_frame_present_flag 1'); }
  if (bi && sps.poc === 2) refuse('a B picture in a stream whose pictures are in their decoding order');
  if (pps.redundant && r.ue()) refuse('a redundant picture');
  if (bi && !r.u(1)) refuse('direct_spatial_mv_pred_flag 0');
  if (bi && ref) refuse('a B picture later ones refer to');
  if (p) {
    if (r.u(1) && (r.ue() || (bi && r.ue()))) refuse('num_ref_idx_active_override_flag 1: only one reference is decoded');
    if (r.u(1) || (bi && r.u(1))) refuse('ref_pic_list_modification_flag 1');
    if (bi ? pps.weighted_b : pps.weighted) refuse(`${bi ? 'weighted_bipred_idc' : 'weighted_pred_flag'} is not 0`);
  }
  if (ref && idr) { r.u(1); if (r.u(1)) refuse('long_term_reference_flag 1'); } else if (ref && r.u(1)) refuse('adaptive_ref_pic_marking_mode_flag 1');
  const quant = pps.quant + r.se();                                                            // (slice_qp_delta)
  if (quant < 0 || quant > 51) refuse(`the slice's quantizer is ${quant}`);
  const filter = pps.deblocking ? r.ue() : 0;
  if (filter !== 1) refuse(`disable_deblocking_filter_idc ${filter}: the loop filter is not modelled`);
  const no = (type, mb) => refuse(`macroblock ${mb} has mb_type ${type}: only Intra_16x16 (1 to 24) and I_PCM (${MB_I_PCM}) in an I picture and skipped ones in a P or B picture are decoded`);
  let planes = null;
  if (p) {
    const run = r.ue();
    if (run > mw * mh) refuse(`mb_skip_run ${run} of ${mw * mh} macroblocks`);
    if (run < mw * mh) no(r.ue(), run);
  } else planes = intraPlanes(r, sps.mbs, quant, pps.chroma_offset, no);
  if (!r.u(1)) refuse('the slice goes on after its last macroblock');
  r.align('rbsp_alignment_zero_bit');
  return { used: r.used, ref, idr, b: bi, planes };
}
