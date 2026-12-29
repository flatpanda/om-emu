// The colour program of the older boards' pipeline block (src/dev/imgpipeold.mjs, S-IMGPIPEOLD), as the preview of
// playback's Black & White, Sepia and Saturation runs it on the whole decoded picture (docs/model-survey.md finding 223):
// the memory program without the map (masks A 0x3009, B 4) with the page of the stages' unit, +0x1000.. (bit 3 of A; D:
// its loader E144 0x50356aa3). The counterpart of src/dev/imgpipe.mjs's colour program. Two things of the page vary:
//   +0x108c          the chroma control: 0 off, or 1 | Cb << 8 | Cr << 16 (X: 0x808001 Black & White, 0x8d7501 Sepia)
//   +0x1090..+0x10a0 nine signed halfwords, a row after another, 128 for 1 (X: 128 0 0 0 128 0 0 0 128 but for a
//                    Saturation level, whose rows the library makes add up to 128: E144 0x503bf2d8, D)
// Every other word of the page is a constant (X), the stages off.
//
// A-IMGCOLOLD-1 (I; A-IMGPIPE-18): with those constants the stages pass the picture unchanged, and the chroma control
//   puts its pair in the place of every chroma sample.
// A-IMGCOLOLD-2 (I; A-IMGPIPE-19): the matrix is applied to R, G, B of the full-range BT.601 the JPEG has, with one
//   rounding at the end.
// Refused by name: a matrix whose rows do not add up to 128, one together with the chroma control.
import { chromaMatrix, nearest } from './imgpipe.mjs';
import { hex8 } from '../util/hex.mjs';

export const COLOUR_MASKS = [0x3009, 4], TINT = 0x108c, MATRIX = [0x1090, 0x1094, 0x1098, 0x109c, 0x10a0], ONE = 128;
const span = (a, b) => Array.from({ length: (b - a) / 4 + 1 }, (_, i) => a + 4 * i);
// the words that are not the memory program's without the map, and the page's
const PAGE = [0x1024, 0x1028, ...span(0x1040, 0x10bc), ...span(0x1180, 0x122c), 0x1410, 0x1450, 0x1458, 0x145c];
export const COLOUR_FIXED = [...PAGE.filter((o) => o !== TINT && !MATRIX.includes(o)).map((o) => [o, 0]), [0x1040, 0x1020], [0x1044, 0x1111], [0x1048, 0x1000], [0x10bc, 0xb60090], [0x1450, 0x7f0000],
  [0x4d8, 0x10000], [0x504, 7], [0x9c28, 0x10011], [0x9c30, 9], [0x9c40, 0x200001], [0x9cd4, 0x2200070]];
export const COLOUR_NEED = [TINT, ...MATRIX];

// What the page asks for, r its words: {tint: [Cb, Cr] or null, m: the matrix or null where it is 1}, or why it is refused
export function colourOf(r) {
  const v = r(TINT), m = MATRIX.flatMap((o) => [(r(o) << 16) >> 16, r(o) >> 16]), pad = m.pop(), plain = m.every((x, i) => x === (i % 4 ? 0 : ONE));
  if (v & 1 ? v >>> 24 || v & 0xfe : v) return `the chroma control +0x108c ${hex8(v)}: only 0 and 1 | Cb << 8 | Cr << 16 are known`;
  if (pad || [0, 3, 6].some((i) => m[i] + m[i + 1] + m[i + 2] !== ONE)) return `the colour matrix ${m.join(', ')}${pad ? ` and ${pad}` : ''}: its rows do not add up to ${ONE}`;
  if (v && !plain) return `the colour matrix ${m.join(', ')} together with the chroma control: which comes first is not known`;
  return { tint: v ? [(v >>> 8) & 0xff, (v >>> 16) & 0xff] : null, m: plain ? null : m };
}
// ... done to 770 rows in place
export function colour({ tint, m }, rows) {
  const k = m && chromaMatrix(m);
  for (let o = 0; o < rows.length; o += 4) {
    if (tint) { [rows[o + 1], rows[o + 3]] = tint; continue; }
    if (!k) continue;
    const b = rows[o + 1] - 128, c = rows[o + 3] - 128, dy = k.yb * b + k.yr * c;
    rows[o] = nearest(rows[o] + dy); rows[o + 2] = nearest(rows[o + 2] + dy);
    rows[o + 1] = nearest(128 + k.bb * b + k.br * c); rows[o + 3] = nearest(128 + k.rb * b + k.rr * c);
  }
  return rows;
}
