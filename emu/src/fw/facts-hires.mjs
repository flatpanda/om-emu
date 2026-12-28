// High Res Shot on the bodies before the OM-1 (docs/model-survey.md finding 218; src/lab/rec.mjs hires_shot): what its
// file takes of REC, the shot's record and MM beside what a still's does. Asked at the first such shot, so no table of
// bin/port.mjs holds them. The addresses in the comments are E144's, D.
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt } from './facts-scan.mjs';

const N = null, any = (n) => Array(n).fill(null), u16 = (b, o) => b[o] | b[o + 1] << 8, u32 = (b, o) => (u16(b, o) | u16(b, o + 2) << 16) >>> 0;
// - REC's test for one (0x50401aa3): the packet's Mode 4108 or one of its siblings, then `movbu (KIND,a1),d1;
//   cmp 20,d1; bne; bra; mov (BKT,a1),d1; cmp 8,d1; bne; mov 1,d0`: KIND the record's byte that TAKE's fill sets by the
//   mode (20 here, 22 the handheld form: 0x502a7ee0, 0x502a7ee4)
const KIND_TRIPOD = 20, KIND_TEST = [0xfa, 0x45, N, N, 0xa5, KIND_TRIPOD, 0xc9, 0x0e, 0xca, 0x0a, 0xfa, 0x05, N, N, 0xa5, 0x08, 0xc9, 0x04, 0x80, 0x01];
// - TAKE's fill of the picture's size and compression (0x502a7309): `mov 33089,d0; mov 0,a0; clr d1; call Q;
//   [mov d0,d1; extbu d1;] mov QUALITY,a2; add d3,a2; movhu d1,(a2); [clr d1;] mov 33121,d0; mov 0,a0; call;
//   [extbu d0;] mov 0,a0; mov SIZE,a3; add d3,a3; movhu d0,(a3); movhu (a2),d1; mov 33105,d0; call; ..;
//   movhu d0,(COMPRESSION,a0)`: the settings' second argument is the quality, so MODE_QUALITY 8, 9 and 10 have High Res
//   Shot's sizes (20, 22 and 21)
const CALL = [0xdd, ...any(6)], READ = (id) => [0xfc, 0xcc, id & 0xff, id >> 8, 0, 0], QUALITY = 33089, SIZE = 33121, COMPRESSION = 33105;
const FILL_A = [...READ(QUALITY), 0x90, 0x00, 0x04, ...CALL, 0x81], FILL_B = [0x26, N, N, 0xf1, N, 0xf0, 0x76], FILL_C = [...READ(SIZE), 0x90, 0x00, ...CALL];
const FILL_D = [0x90, 0x00, 0x27, N, N, 0xf1, N, 0xf0, 0x73, 0xf0, 0x66, ...READ(COMPRESSION), ...CALL], FILL_E = [0xfa, 0x70, N, N];
// - the packet's shots as the image library gets them (0x503fea72): `mov COUNT,a0; add a2,a0; mov a0,(4,sp);
//   movhu (a0),d0; mov d2,d3; cmp d0,d3; bcc; mov (16,sp),d2; mov d3,d0; asl2 d0; mov SHOTS,d1; add a2,d1; add d0,d1;
//   mov d1,a3; mov d3,d0; clr d0; udfu01 ENTRY,d0`: the shots' ids from +SHOTS of the packet, COUNT of them, ENTRY
//   bytes a frame in the library's request
const SHOTS = [0x90, N, 0xf1, 0x78, 0x43, 0x04, 0xf0, 0x60, 0x8b, 0xa3, 0xc6, N, 0x5a, 0x10, 0x8c, 0x54, 0x85, N, 0xf1, 0x59, 0xe1, 0xf1, 0xe7, 0x8c, 0x00, 0xfb, 0x14, N, N];

const all = (img, pat, from = 0, to = img.length) => { const r = []; for (let p = img.indexOf(pat[0], from); p >= 0 && p < to; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) r.push(p); return r; };
function one(img, pat, rule, what) {
  const r = all(img, pat);
  if (r.length !== 1) throw new Error(`${rule}: ${r.length} ${what}${r.length ? ` (${r.slice(0, 4).map((o) => h8(0x50000000 + o)).join(', ')})` : ''}, want one`);
  return r[0];
}
// Returns {kind: {at, tripod}, quality, size, compression: {id, at} each, shots, count, entry}; throws where a form is
// not there once
export function hiresRecord(img) {
  const rule = 'hiresRecord', kind = one(img, KIND_TEST, rule, 'tests of the record\'s kind for High Res Shot');
  const fills = all(img, FILL_A).flatMap((p) => {
    const b = p + FILL_A.length + (img[p + FILL_A.length] === 0x15 ? 1 : 0), c = b + FILL_B.length + (img[b + FILL_B.length] === 0x1d || img[b + FILL_B.length] === 0x04 ? 1 : 0);
    const d = c + FILL_C.length + (img[c + FILL_C.length] === 0x14 ? 1 : 0), e = d + FILL_D.length;
    if (!bytesAt(img, b, FILL_B) || !bytesAt(img, c, FILL_C) || !bytesAt(img, d, FILL_D)) return [];
    const to = [e, e + 2, e + 3].find((o) => bytesAt(img, o, FILL_E));             // (after `mov d3,a0` and `extbu d0`)
    return to === undefined ? [] : [{ quality: { id: QUALITY, at: u16(img, b + 1) }, size: { id: SIZE, at: u16(img, d + 3) }, compression: { id: COMPRESSION, at: u16(img, to + 2) } }];
  });
  if (fills.length !== 1) throw new Error(`${rule}: ${fills.length} fills of the record's size and compression, want one`);
  const s = one(img, SHOTS, rule, 'walks over the packet\'s shots');
  return { kind: { at: u16(img, kind + 2), tripod: KIND_TRIPOD }, ...fills[0], count: img[s + 1], shots: img[s + 17], entry: u16(img, s + 27) };
}

// MM's pool of a High Res Shot's two buffers, [base, end) on the bus. MM keeps {type, pool} pairs in the types' order
// (0x60576140), of which REC asks for the type 20 (0x5040172e: `mov 20,a1` where the test above holds), and constructs
// each pool by `mov 4096,d0; mov d0,(4,sp); mov POOL,a0; mov BASE,d0; mov SIZE,d1` (0x503ee036). E143, E146 and E147
// have both forms: their boards' hires_pool is this one's
const POOL_TYPE = 20, POOL_NEW = [0x2c, 0x00, 0x10, 0x42, 0x04, 0xfc, 0xdc, N, N, N, N, 0xfc, 0xcc, N, N, N, N, 0xfc, 0xcd];
export function hiresPool(img) {
  const rule = 'hiresPool', pools = new Map(all(img, POOL_NEW).map((p) => [u32(img, p + 7), { base: u32(img, p + 13), size: u32(img, p + 19) }]));
  const is = (o, k) => u32(img, o) === k && u32(img, o + 4) >>> 28 === 0xa;
  const found = all(img, [POOL_TYPE, 0, 0, 0]).filter((o) => is(o, POOL_TYPE) && is(o - 8, POOL_TYPE - 1) && is(o + 8, POOL_TYPE + 1) && pools.has(u32(img, o + 4)));
  if (found.length !== 1) throw new Error(`${rule}: ${found.length} entries of MM's pool of the type ${POOL_TYPE}, want one`);
  const { base, size } = pools.get(u32(img, found[0] + 4));
  if (base + size > 2 ** 32) throw new Error(`${rule}: the pool ${h8(base)} + 0x${size.toString(16)} does not end on the bus`);
  return [base, base + size];
}

// The form of the bus window's registers (src/dev/bus.mjs): the bodies before the OM-1 or one halfword to both words,
// here the one for 0xd0000000 (E144 0x500484c6: `or 0xba00,d3; or 0xba00,d1`), where the OM-1's store a byte 3. True
// where the first is there, else false
const HALVES = [0xfa, 0xe7, 0x00, 0xba, 0xfa, 0xe5, 0x00, 0xba];
export function windowHalves(img) { return all(img, HALVES).length > 0; }
