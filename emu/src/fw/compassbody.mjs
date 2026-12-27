// The correction table of the TG bodies' compass library (docs/model-survey.md finding 202): what the camera's own iron
// does to the field at the chip, undone. The library multiplies each measurement by a 3 x 3 matrix before it looks for
// the magnet's offset. The matrix is a packed record of 27 bytes in the image, the same packing on E129, E132 and E145
// (D: E129 0x50178500..0x5017866d, E145 0x5018639d): nine signed halves in units of 1/16384, row by row, each made of
// two bytes with a constant added or inverted, and three check bytes, the low bytes of the sum of all nine, of the
// third row and of the second column. No byte of a body's record is here: the rule compassPin (facts-controls.mjs)
// finds its address by the checks, and the lab reads it from the running firmware (src/lab/tgsensors.mjs).
export const BODY_BYTES = 27, BODY_ONE = 16384;
// each half's [high byte's place, what is added to it, low byte's place, what is added]; null: the byte inverted
const HALVES = [[20, null, 5, null], [21, 4, 17, null], [9, -55, 19, 102], [1, -82, 12, -38], [8, 106, 0, -32], [6, null, 22, null],
  [14, null, 4, -49], [16, null, 18, -127], [24, 55, 11, -85]];
const CHECKS = [[23, null, [0, 1, 2, 3, 4, 5, 6, 7, 8]], [2, 70, [6, 7, 8]], [26, null, [1, 4, 7]]];
const plain = (b, at, add) => (add === null ? ~b[at] : b[at] + add) & 0xff;

// the matrix, three rows of three numbers, or null where a check byte differs
export function bodyMatrix(b) {
  if (b.length < BODY_BYTES) return null;
  const m = HALVES.map(([h, ha, l, la]) => (plain(b, h, ha) << 8 | plain(b, l, la)) << 16 >> 16);
  if (!CHECKS.every(([at, add, of]) => plain(b, at, add) === (of.reduce((n, i) => n + m[i], 0) & 0xff))) return null;
  return [0, 3, 6].map((r) => m.slice(r, r + 3).map((v) => v / BODY_ONE));
}

// the inverse of a 3 x 3 matrix by its cofactors, or null where it has none
export function inverse3([[a, b, c], [d, e, f], [g, h, i]]) {
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!det) return null;
  return [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]]
    .map((r) => r.map((v) => v / det));
}
