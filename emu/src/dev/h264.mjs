// The headers of an H.264 stream (ITU-T H.264, the clauses in brackets) as the movie decoder's stand-in reads them
// (src/dev/vdec.mjs S-VDEC): the NAL units of an Annex B stream up to a picture's first slice, and of those the sequence
// and picture parameter sets and the slice's header, by the format's public definition. Only the form the lab's movie
// files have (src/lab/movfile.mjs) is read: Baseline profile, frames, CAVLC, one slice group, one slice a picture.
// Anything else ends in a StreamError that names it. Pure: no import.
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
// seq_parameter_set_rbsp [7.3.2.1.1], as far as the frame's size
export function readSps(bytes) {
  const r = new Bits(bytes, 'the sequence parameter set'), profile = r.u(8);
  if (profile !== 66) refuse(`profile_idc ${profile}: only a Baseline stream (66) is read`);
  r.u(8);                                                                                      // (the constraint flags)
  const level = r.u(8), id = r.ue(), frame_num_bits = r.ue() + 4, poc = r.ue();
  if (id > 31) refuse(`seq_parameter_set_id ${id}`);
  if (frame_num_bits > 16) refuse(`log2_max_frame_num ${frame_num_bits}`);
  if (poc === 0) r.ue();
  else if (poc === 1) { r.u(1); r.se(); r.se(); for (let n = r.ue(); n > 0; n--) r.se(); }
  else if (poc !== 2) refuse(`pic_order_cnt_type ${poc}`);
  r.ue(); r.u(1);                                                                              // (the reference frames, gaps in frame_num)
  const mbs = [r.ue() + 1, r.ue() + 1];
  if (!r.u(1)) refuse('frame_mbs_only_flag 0: a stream of fields is not read');
  if (mbs[0] > 256 || mbs[1] > 256) refuse(`a picture of ${mbs.join(' x ')} macroblocks`);
  return { id, profile, level, frame_num_bits, mbs };
}
// pic_parameter_set_rbsp [7.3.2.2], as far as the default numbers of references
export function readPps(bytes) {
  const r = new Bits(bytes, 'the picture parameter set'), id = r.ue(), sps = r.ue(), cabac = r.u(1);
  if (id > 255 || sps > 31) refuse(`pic_parameter_set_id ${id}, seq_parameter_set_id ${sps}`);
  if (cabac) refuse('entropy_coding_mode_flag 1: a CABAC stream\'s slices go through the entropy unit, whose output is not known');
  r.u(1);
  if (r.ue()) refuse('more than one slice group');
  const refs = [r.ue(), r.ue()];
  if (refs[0] || refs[1]) refuse(`num_ref_idx_active_minus1 ${refs}: only one reference is read`);
  return { id, sps };
}
export const SLICE_P = 0, SLICE_I = 2;
// The stream's first picture: the parameter sets on the way are put into held ({sps: Map, pps: Map}), which keeps those of
// the pictures before (an SPS comes with an intra picture only). Returns {types (the NAL units met), slice: {nal, type,
// frame_num}, sps, pps, end (the index after the header's part that was read, less its emulation prevention bytes)}. bytes: the stream's beginning; every unit before the slice has to end in it
export function readPicture(bytes, held) {
  const types = [];
  for (const { type, at, end } of nalUnits(bytes)) {
    types.push(type);
    if (bytes[at] & 0x80) refuse(`NAL unit ${types.length} has its forbidden bit set`);
    if (type === 1 || type === 5) {
      const r = new Bits(payload(bytes, at, end, 32), 'the slice header'), first = r.ue(), kind = r.ue(), id = r.ue(), pps = held.pps.get(id);
      if (first) refuse(`the first slice starts at macroblock ${first}`);
      if (kind > 9 || ![SLICE_P, SLICE_I].includes(kind % 5)) refuse(`slice_type ${kind}: only P and I slices are read`);
      if (!pps) refuse(`the slice names picture parameter set ${id}, which has not come`);
      const sps = held.sps.get(pps.sps);
      if (!sps) refuse(`picture parameter set ${id} names sequence parameter set ${pps.sps}, which has not come`);
      return { types, slice: { nal: type, type: kind % 5, frame_num: r.u(sps.frame_num_bits) }, sps, pps, end: Math.min(end, at + 1 + r.bytes()) };
    }
    if (type === 7 || type === 8) {
      if (end === bytes.length) refuse(`${NAL_NAMES.get(type)} runs past the first ${bytes.length} bytes`);
      const p = payload(bytes, at, end, Infinity), set = type === 7 ? readSps(p) : readPps(p);
      (type === 7 ? held.sps : held.pps).set(set.id, set);
    } else if (type !== 6 && type !== 9) refuse(`NAL unit type ${type} (${NAL_NAMES.get(type) ?? 'not one of a picture'})`);
  }
  return refuse(`no slice in the first ${bytes.length} bytes, NAL unit types ${types.join(' ') || 'none'}`);
}
