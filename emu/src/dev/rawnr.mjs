// S-RAWNR: a run of the image library's unit 11 (src/dev/imgpro11.mjs) that the library asks for by itself, a request of
// kind 18, RAWNR: the noise reduction on a mosaic, a Bayer frame in and one of the same size out (docs/hle-gaps/4.3.md
// 4.3.121). What the unit's filter does cannot be read: the model gives the frame without it, which is right for a frame
// without noise. What the driver tells the unit beside the filter is done: the black levels. Evidence D unless tagged;
// addresses E143's (the set-ups 0x5050b762 and 0x504e98c0..), the words the same on E146 and E147 (X). The parameter
// block's words, by their offset from +0x080:
//   +0x00   bits 2..0 the mode: 1 and 2 one pass of a weak and a strong filter, 4 the first of two passes, whose second
//           is a run of mode 2 (0x504e9920..0x504e9953; 3 is a level no caller of a lone run gives); bits 9..8 the Bayer
//           phase; bit 28 the run is a step of the kind 21's chain and hands its rows to the next unit (0x5050b79a..
//           0x5050b7d4), which S-IMGPRO11 leaves uncomputed as before
//   +0x04, +0x08  width and height; +0x1c the source >> 4, +0x2c the output >> 4
//   +0x34, +0x44  the source's and the output's row, bits 14..3 in 128 bytes; +0x38 the row of a plane of two bytes a
//           pixel, the same way
//   +0x5c   bits 3..0 the source's format: 7 a frame of 12 bits a pixel (the format 1031), 10 one of 14 (1034), 12 what
//           the first of two passes left; bits 11..8 the output's; bits 7..4 13
//   +0x80, +0x84  the four sites' black levels, 1 << 16 | 0 and 3 << 16 | 2 (0x504e9a6e..0x504e9a8f)
//   +0xa0   low half: the black level the first of two passes gives its output (0x504e9a46, 0x504e9a99)
//   +0xb4   high half: the one a single pass gives (0x504e9a23, 0x504e9b15), both the largest of the four, which the
//           library reports as the output's (the request's +268, 0x504e9b63..0x504e9b75)
// A-RAWNR-1 (I): a pixel keeps its value but for the black levels: on the 14-bit scale of the levels, a pixel of 12 bits
//   times 4, (v - the site's level) + the output's, 0 to 16383. Where the four levels are the output's, the frame's bytes
//   are copied as they are, in either format.
// A-RAWNR-2 (I): between two passes the plane holds the 14-bit value of each pixel in a halfword. The unit alone writes
//   and reads it. The first pass has moved the levels, the second's are 0 (0x504e9a0f..0x504e9a1b).
// Refused by name: mode 0 or 3, another phase than 3, another format, unequal levels in a frame of 14 bits, two passes over
// one, a second output, and memory that is not the bus's or overlaps.
import { hex8 } from '../util/hex.mjs';
import { unpackRow, packRow, RAW_MAX, SCALE_MAX } from './imgraw.mjs';

const MODE = 0x00, W = 0x04, H = 0x08, SRC = 0x1c, DST = 0x2c, DST2 = 0x30, PITCH_IN = 0x34, PITCH_PLANE = 0x38, PITCH_OUT = 0x44, FORMAT = 0x5c;
const OB = [0x80, 0x84], BLACK_FIRST = 0xa0, BLACK_ONE = 0xb4;
export const CHAINED = 0x10000000;
const F12 = 7, F14 = 10, PLANE = 12;                    // the formats' codes
// the bytes of a row of w pixels: ten in 16 bytes, and the plane's
const ROW = { [F12]: (w) => w / 10 * 16, [PLANE]: (w) => 2 * w };
const half = (v) => [v & 0xffff, v >>> 16];

// The run the words r(offset from +0x080) ask for: {rec, run}, or the reason it is refused. bus: src/dev/bus.mjs; rec what
// the run is, run() does it
export function noiseRun(r, bus) {
  const mode = r(MODE) & 7, w = r(W), h = r(H), from = r(FORMAT) & 15, to = r(FORMAT) >>> 8 & 15, at = (o) => `+0x${(0x80 + o).toString(16)} ${hex8(r(o))}`;
  const pitch = (o) => (r(o) >>> 3 & 0xfff) * 128, first = mode === 4, second = mode === 2 && from === PLANE;
  if (mode !== 1 && mode !== 2 && mode !== 4) return `the mode ${mode} (${at(MODE)}): only 1, 2 and 4 are read`;
  if ((r(MODE) >>> 8 & 3) !== 3) return `the Bayer phase ${r(MODE) >>> 8 & 3} (${at(MODE)}), not 3`;
  if (from !== F12 && from !== F14 && !second) return `a source of the format code ${from} (${at(FORMAT)})`;
  if (first && from !== F12) return `the first of two passes over a source of the format code ${from} (${at(FORMAT)}): only ${F12} is read`;
  if (!second && to !== from) return `an output of the format code ${to} from ${from} (${at(FORMAT)})`;
  if (second && to !== F12) return `the second of two passes into the format code ${to} (${at(FORMAT)}): only ${F12} is read`;
  if (r(DST2)) return `a second output at ${hex8(r(DST2) * 16)} (${at(DST2)})`;
  const S = { src: r(SRC) * 16, dst: r(DST) * 16, sp: pitch(PITCH_IN), dp: pitch(first ? PITCH_PLANE : PITCH_OUT) };
  const ob = OB.flatMap((o) => half(r(o))), black = first ? half(r(BLACK_FIRST))[0] : half(r(BLACK_ONE))[1], same = ob.every((v) => v === black);
  if (!w || !h || w > 0x4000 || h > 0x4000 || w % 2 || h % 2) return `${w} x ${h} pixels`;
  if ([...ob, black].some((v) => v > SCALE_MAX)) return `the black levels ${ob.join(' ')} into ${black}`;
  if (from === F14 && !same) return `the black levels ${ob.join(' ')} into ${black} in a frame of 14 bits, whose packing is not read`;
  const copy = same && !first && !second;
  // (whole rows: the stride's, as the frame's rows are packed over it; the unit's own width is less)
  const rowIn = copy ? S.sp : second ? ROW[PLANE](w) : ROW[F12](Math.ceil(w / 10) * 10), rowOut = copy ? S.dp : first ? ROW[PLANE](w) : ROW[F12](Math.ceil(w / 10) * 10);
  if (rowIn > S.sp || rowOut > S.dp || (copy && S.sp !== S.dp)) return `rows of ${S.sp} and ${S.dp} bytes for ${w} pixels`;
  const inside = (a, n) => a > 0 && a + n <= 0x100000000 && !!bus?.span(a, n), nIn = (h - 1) * S.sp + rowIn, nOut = (h - 1) * S.dp + rowOut;
  if (!inside(S.src, nIn)) return `the source's ${h} rows of ${S.sp} bytes from ${hex8(S.src)} are not on the bus's memory`;
  if (!inside(S.dst, nOut)) return `the output's ${h} rows of ${S.dp} bytes from ${hex8(S.dst)} are not on the bus's memory`;
  if (S.src < S.dst + nOut && S.dst < S.src + nIn) return `the output at ${hex8(S.dst)} lies over the source at ${hex8(S.src)}`;
  const rec = { mode, pass: first ? 1 : second ? 2 : 0, src: S.src, dst: S.dst, src_pitch: S.sp, pitch: S.dp, width: w, height: h, format: from, ob, black, copy };
  const run = () => {
    if (copy) {
      const part = new Uint8Array(Math.max(1, Math.floor(0x100000 / S.sp)) * S.sp);
      for (let o = 0; o < nIn; o += part.length) { const b = part.subarray(0, Math.min(part.length, nIn - o)); bus.read(S.src + o, b); bus.write(S.dst + o, b); }
      return;
    }
    const n = Math.ceil(w / 10) * 10, a = new Uint16Array(n), bytes = new Uint8Array(rowIn), out = new Uint8Array(rowOut);
    const wide = new Uint16Array((first ? out : bytes).buffer, 0, first || second ? w : 0);
    const T = second ? null : ob.map((o) => Uint16Array.from({ length: RAW_MAX + 1 }, (_, v) => Math.min(SCALE_MAX, Math.max(0, v * 4 - o + black))));
    for (let y = 0; y < h; y++) {
      bus.read(S.src + y * S.sp, bytes);
      if (second) for (let x = 0; x < w; x++) { const i = x & 1 | (y & 1) << 1; a[x] = Math.min(SCALE_MAX, Math.max(0, wide[x] - ob[i] + black)); }
      else { unpackRow(bytes, a); const p = T[2 * (y & 1)], q = T[2 * (y & 1) + 1]; for (let x = 0; x < n; x += 2) { a[x] = p[a[x]]; a[x + 1] = q[a[x + 1]]; } }
      if (first) wide.set(a.subarray(0, w));
      else { for (let x = 0; x < n; x++) a[x] = x < w ? Math.min(RAW_MAX, a[x] + 2 >> 2) : 0; packRow(a, out); }
      bus.write(S.dst + y * S.dp, out);
    }
  };
  return { rec, run };
}
