// The rules of the JPEG a picture's file holds: the tables the codec's driver keeps for a still and the way the image
// library brings a stream's length under the limit it was asked for (src/lab/rec.mjs S-JPEGENC with --jpeg full;
// docs/hle-gaps/4.3.md 4.3.113). Asked through ruleOf (src/fw/rules.mjs), so no table of bin/port.mjs holds them. The
// addresses in the comments are E143's, D unless tagged; both forms are the same on all 19 bodies.
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt, callAt } from './facts-scan.mjs';

const D = (o) => h8(0x50000000 + o), ANY = null;
const places = (img, pat) => {
  const at = [];
  for (let o = img.indexOf(pat[0]); o >= 0; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
  return at;
};
// T.81 K.1's table for the luma, row by row: what tells in which order a firmware keeps its own
const K1 = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const ZIGZAG = Array.from({ length: 64 }, (_, i) => i).sort((a, b) => {            // T.81 Figure A.6: place in the scan -> row * 8 + column
  const [ya, xa, yb, xb] = [a >> 3, a & 7, b >> 3, b & 7], s = ya + xa, t = yb + xb;
  return s - t || (s & 1 ? ya - yb : xa - xb);
});
const ORDERS = { zigzag: (k) => ZIGZAG[k], columns: (k) => (k & 7) << 3 | k >> 3, rows: (k) => k };
const NEAR = 60;                                 // of 64 entries alike: the firmware's own differ from K.1 in one (61 for 62)

// The still codec's constants (0x506b3bc0): the addresses of its two registers for the quantization tables, then the two
// tables (luma, chroma; 64 bytes each), then the counts of its four Huffman tables (DC luma, DC chroma, AC luma, AC
// chroma; 16 bytes each), then their symbols in the same order.
const TABLE_REGS = [0x00, 0x1c, 0x90, 0x99, 0x80, 0x1c, 0x90, 0x99], SYMBOLS = [12, 12, 162, 162], CLASSES = [0x00, 0x01, 0x10, 0x11];
// {at, order: the order the tables are kept in, quant: [luma, chroma] in the zigzag order a DQT has, dht: one DHT segment
// of the four Huffman tables}. Throws where the image has not this form exactly once or its tables' order is not told
export function stillTables(img) {
  const at = places(img, TABLE_REGS), rule = 'stillTables';
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} places name the codec's registers for its quantization tables, want 1`);
  let p = at[0] + TABLE_REGS.length;
  const kept = [0, 1].map((k) => img.subarray(p + 64 * k, p + 64 * k + 64)), alike = (f) => kept[0].reduce((n, v, k) => n + (v === K1[f(k)]), 0);
  const orders = Object.keys(ORDERS).filter((n) => alike(ORDERS[n]) >= NEAR);
  if (orders.length !== 1 || kept.some((t) => t.length < 64 || t.includes(0))) throw new Error(`${rule}: the table for the luma at ${D(p)} is not told to be T.81 K.1's in one order (${orders.join(', ') || 'none'})`);
  const placeOf = ORDERS[orders[0]], quant = kept.map((t) => { const flat = new Uint8Array(64); t.forEach((v, k) => { flat[placeOf(k)] = v; }); return Uint8Array.from(ZIGZAG, (n) => flat[n]); });
  p += 128;
  const counts = SYMBOLS.map((_, k) => img.subarray(p + 16 * k, p + 16 * k + 16));
  p += 64;
  const body = [];
  for (const [k, n] of SYMBOLS.entries()) {
    const values = img.subarray(p, p + n);
    if (counts[k].reduce((a, b) => a + b, 0) !== n || new Set(values).size !== n) throw new Error(`${rule}: the Huffman table ${k} behind ${D(at[0])} has not ${n} symbols, each once`);
    body.push([CLASSES[k], ...counts[k], ...values]);
    p += n;
  }
  const flat = [0, 2, 1, 3].flatMap((k) => body[k]), size = flat.length + 2;       // (each component's two together, as the header maker has them)
  return { at: 0x50000000 + at[0], order: orders[0], quant, dht: Uint8Array.from([0xff, 0xc4, size >> 8, size & 0xff, ...flat]) };
}

// The library's next scale of a destination record (0x5048ca0f(a0: inside the record, a1: the count of the tries, d0: the
// length its stream had) -> d0), read by its form up to the choice of the exponent: `mov (LIMIT,a2),d0`, the count and
// its end at 20, `mov SCALE,a1`, the check, 0.95 of the limit over the length, 256 times that against the two bounds
// `movhu (BOUND,a2)`, and one of three exponents `movbu (POWER,a2)`. src/lab/jpegfull.mjs nextScale has the arithmetic, which
// test_jpegfull.mjs compares with the function's own run
const RATE = [0x92, 0x42, 0x08, 0xf8, 0x02, ANY, 0x97, 0x42, 0x10, 0xf0, 0x43, 0x40, 0xf0, 0x53, 0x14, 0xa0, 0x14, 0xc3, 0x10, 0x2c, 0xff, 0x00, 0xf0, 0x53,
  0xfc, 0xcc, 0xff, 0xff, 0x00, 0x00, 0xdf, 0xf0, 0x24, 0xf0, 0x43, 0x95, ANY, 0xf1, 0x79, 0x47, 0x0c, 0xf1, 0xe0, 0xf0, 0x61, 0x59, 0x10, 0xf1, 0xe1, 0x58, 0x08,
  0xcd, ANY, ANY, 0xc0, 0x10, 0x14, 0xa0, 0x00, 0xc8, 0x09, 0x5c, 0x0c, 0xf0, 0x60, 0xdf, 0xf0, 0x24, 0x5a, 0x08, 0xaa, 0x01, 0xc5, 0x04, 0x8a, 0x01, 0x58, 0x10,
  0xdd, ANY, ANY, ANY, ANY, 0x00, 0x00, 0x83, 0x88, 0xdd, ANY, ANY, ANY, ANY, 0x00, 0x00, 0x82, 0x8c, 0xfc, 0xcd, 0x33, 0x33, 0x73, 0x3f,
  0xdd, ANY, ANY, ANY, ANY, 0x00, 0x00, 0x89, 0xdd, ANY, ANY, ANY, ANY, 0x00, 0x00, 0x42, 0x04, 0xfc, 0xcd, 0x00, 0x00, 0x80, 0x43,
  0xdd, ANY, ANY, ANY, ANY, 0x00, 0x00, 0xdd, ANY, ANY, ANY, ANY, 0x50, 0x0c,
  0xf8, 0x66, ANY, 0xa4, 0xc6, 0x07, 0xf8, 0x4a, ANY, 0xca, 0x10, 0xf8, 0x66, ANY, 0xa4, 0xc6, 0x07, 0xf8, 0x4a, ANY, 0xca, 0x05, 0xf8, 0x4a, ANY, 0x16];
const RATE_AT = { limit: 5, scale: 36, check: 51, bounds: [141, 152], powers: [147, 158, 163] };
// the check before it (0x5048c9d1): the length above the limit, or below 0.7 of it with a scale of 3 or more and fewer than 3 tries
const CHECK_07 = [0xfc, 0xcd, 0x33, 0x33, 0x33, 0x3f];
// {at: the function, in: its a0 from the record's length word, limit, scale, bounds, powers: the fields from the length
// word}: the limit is the word right before the length (E143's record +32 and +36, which the callers fill and the run
// writes, X). Throws where the image has not this form exactly once
export function stillRate(img) {
  const at = places(img, RATE), rule = 'stillRate';
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} functions of the next scale by its form, want 1`);
  const [p] = at, limit = img[p + RATE_AT.limit], field = (k) => img[p + k] - limit - 4, check = callAt(img, p + RATE_AT.check)?.to;
  if (check === undefined || !places(img.subarray(check, check + 0x20), CHECK_07).length) throw new Error(`${rule}: the function at ${D(p)} calls no check with 0.7 of the limit`);
  return { at: 0x50000000 + p, check: 0x50000000 + check, in: -limit - 4, limit: -4, scale: field(RATE_AT.scale), bounds: RATE_AT.bounds.map(field), powers: RATE_AT.powers.map(field) };
}

// The levels a still's development takes from the shot's record on the bodies before the OM-1 (src/lab/rec.mjs
// encode_old; docs/model-survey.md finding 224): the image library's parameter set describes the source frame with the
// four black levels, `movhu (BLACK + 2 k,aN),d0`, k 0..3 (E144 0x503febde, 28612), and with the full level, the
// record's 12 bits times 4: `movhu (CLIP,aN),d0; mov (n,sp),a0; asl2 d0; movhu d0,(274,a0)` (E144 0x503fed16, 6708; an
// instruction of its own between them on some, the description 4 bytes further on the older of them). The four gains, R,
// Gr, Gb and B with 128 for 1.0, lie 94 bytes before the blacks on each body: the set adds that offset to the record too,
// `add GAINS,aN` (E144 0x503f92d0, 28518). D; X on E144, E139 and E130: the values reach the block's levels words
// (+0x574..+0x588). Returns {black, clip, gains}; {skip: why} where the image has none (E143, E146, E147: another
// description) or where the places do not agree
const LEVEL_AT = [274, 278], LEVEL_GAINS = 94, LEVEL_BACK = 0x240;
export function stillLevels(img) {
  const u16 = (p) => img[p] | img[p + 1] << 8, load = (p) => img[p] === 0xfa && (img[p + 1] & 0xfc) === 0x60, found = new Map();
  for (let p = img.indexOf(0x54); p >= 0; p = img.indexOf(0x54, p + 1)) {
    if (img[p + 1] !== 0xfa || img[p + 2] !== 0x70 || !LEVEL_AT.includes(u16(p + 3))) continue;
    const at = [1, 2, 3].map((n) => p - n - 4).find(load);
    if (at === undefined) continue;
    const reads = [];
    for (let q = at - LEVEL_BACK; q < at; q++) if (load(q)) reads.push(u16(q + 2));
    const black = reads.find((v, i) => [1, 2, 3].every((k) => reads[i + k] === v + 2 * k));
    if (black !== undefined) found.set(`${u16(at + 2)} ${black}`, { black, clip: u16(at + 2), gains: black - LEVEL_GAINS });
  }
  if (found.size !== 1) return { skip: `${found.size} descriptions of a still's source frame, want one` };
  const [F] = found.values(), adds = (p) => img[p] === 0xfa && (img[p + 1] & 0xfc) === 0xd0 && u16(p + 2) === F.gains;
  for (let p = img.indexOf(0xfa); p >= 0; p = img.indexOf(0xfa, p + 1)) if (adds(p)) return F;
  return { skip: `no add of the gains' place ${F.gains} to a record` };
}
