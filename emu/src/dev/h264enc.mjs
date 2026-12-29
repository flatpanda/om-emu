// What the lab writes of H.264 (ITU-T H.264; clauses in brackets), by the format's public definition: the bit writer
// its movie file uses too (src/lab/movfile.mjs), and the units of the movie encoder's stand-in (src/dev/venc.mjs
// S-VENC). src/dev/h264.mjs reads both back. Pure: no import.
// The stand-in's stream shows one grey (Y, Cb and Cr 128) at every picture, or at an intra picture the job's own
// planes where the lab made them (src/lab/h264enc.mjs codes that one), in the order and with the types the
// firmware asks for: Main profile (B pictures), CAVLC, frames, one slice a picture, the loop filter off,
// - an intra picture (IDR) of I_16x16 macroblocks with the DC prediction and no residual [7.3.5, 8.3.3.3]: without a
//   neighbour that is 128, and beside grey ones it is grey again, so a macroblock is one byte
// - every macroblock of a P or a B picture skipped: with nothing coded beside it a skipped one does not move [8.4.1.1,
//   8.4.1.2.2] and shows what it refers to: the last intra picture (a B picture ahead of one the mean of it and the one
//   before)
export class Bits {
  constructor() { this.out = []; this.acc = 0; this.n = 0; }
  u(v, n) {
    for (let i = n - 1; i >= 0; i--) {
      this.acc = this.acc << 1 | Math.floor(v / 2 ** i) % 2;
      if (++this.n === 8) { this.out.push(this.acc); this.acc = 0; this.n = 0; }
    }
    return this;
  }
  ue(v) { const n = 31 - Math.clz32(v + 1); return this.u(0, n).u(v + 1, n + 1); }            // [9.1]
  zero_align() { while (this.n) this.u(0, 1); return this; }
  trail() { return this.u(1, 1).zero_align(); }                                                // [7.3.2.11]
  bytes() { if (this.n) throw new Error('h264enc: the bits do not end on a byte'); return Uint8Array.from(this.out); }
}
// emulation prevention [7.4.1.1]: a 3 before a byte 0..3 that follows two zeros
export const escaped = (b) => {
  const o = [];
  let z = 0;
  for (const v of b) { if (z >= 2 && v <= 3) { o.push(3); z = 0; } o.push(v); z = v ? 0 : z + 1; }
  return Uint8Array.from(o);
};

export const LEVEL = 52, FRAME_NUM_BITS = 16;                     // level 5.2 [A.3.1]: 4096 x 2160 at 60 a second
const PROFILE_MAIN = 77, REFS = 2, REORDER = 1;
// The picture order counts two a frame [8.2.1], in 16 bits
export const POC_BITS = 16;
const order = (n) => (2 * n) & 0xFFFF;
const mbs = ([w, h]) => [Math.ceil(w / 16), Math.ceil(h / 16)];
// The sequence parameter set [7.3.2.1.1] of the stand-in's stream
export function mainSps([w, h]) {
  if (w % 16 || h % 2) throw new Error(`h264enc: a picture of ${w} x ${h}`);
  const [mw, mh] = mbs([w, h]), below = mh * 16 - h, b = new Bits();
  b.u(0x67, 8).u(PROFILE_MAIN, 8).u(0, 8).u(LEVEL, 8).ue(0);
  b.ue(FRAME_NUM_BITS - 4).ue(0).ue(POC_BITS - 4).ue(REFS).u(0, 1);
  b.ue(mw - 1).ue(mh - 1).u(1, 1).u(1, 1);
  if (below) b.u(1, 1).ue(0).ue(0).ue(0).ue(below / 2); else b.u(0, 1);
  b.u(1, 1).u(0, 4).u(0, 1).u(0, 2).u(0, 1);                    // VUI [E.1.1]: nothing said of the samples or the rate
  b.u(1, 1).u(1, 1).ue(0).ue(0).ue(10).ue(10).ue(REORDER).ue(REFS);           // how far a B picture comes ahead
  return escaped(b.trail().bytes());
}
// The picture parameter set [7.3.2.2]: CAVLC, one reference, the loop filter's control in the slices
export const mainPps = () => new Bits().u(0x68, 8).ue(0).ue(0).u(0, 2).ue(0).ue(0).ue(0).u(0, 3).ue(0).ue(0).ue(0)
  .u(1, 1).u(0, 2).trail().bytes();
// The access unit's delimiter [7.3.2.4]; kind 0 I, 1 P, 2 B
export const delimiter = (kind) => Uint8Array.of(9, kind << 5 | 0x10);
const GREY_MB = 0x27;              // mb_type ue(3) I_16x16_2_0_0, chroma DC ue(0), mb_qp_delta 0, an empty DC block
// A picture's slice [7.3.3]: kind as above, frame_num, its place n in the order (frames from the last IDR picture,
// which may be negative), id the idr_pic_id
export function greySlice(kind, size, { frame_num, n, id = 0 }) {
  const [mw, mh] = mbs(size), b = new Bits();
  b.u([0x65, 0x41, 0x01][kind], 8).ue(0).ue([7, 5, 6][kind]).ue(0).u(frame_num, FRAME_NUM_BITS);
  if (kind === 0) b.ue(id);
  b.u(order(n), POC_BITS);
  if (kind === 2) b.u(1, 1);                                       // the spatial direct prediction
  if (kind) b.u(0, kind + 1);                                      // no override, no list changed
  if (kind === 0) b.u(0, 2); else if (kind === 1) b.u(0, 1);       // the reference marking, not a B picture's
  b.ue(0).ue(1);                                                   // slice_qp_delta 0, no loop filter
  if (kind) b.ue(mw * mh); else for (let k = mw * mh; k; k--) b.u(GREY_MB, 8);
  return escaped(b.trail().bytes());
}
