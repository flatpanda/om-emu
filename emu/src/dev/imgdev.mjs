// S-IMGDEV: a still's picture computed from its Bayer frame by the stages the image library set up
// (docs/hle-gaps/4.3.md 4.3.122, 4.3.126; opt-in, OM_EMU_REC_WB=develop, E143, E146, E147). The units themselves
// compute nothing (S-IMGPRO11, S-PIPESTILL, S-IMGPRO12): each gives this file its registers at its go, and the first go
// of the still's encode computes the picture they describe, in one pass over the rows. Every number is one the firmware wrote.
// Evidence D unless tagged, E143's.
//
// The four programs of a kind 21 request (handler 0x5046dfaa) and the links between them, all checked:
//   unit 11      the Bayer frame at U11+28 << 4 to a Bayer ring at U11+44; above Sv 3584 a pass before it, to U11+32
//                (X)
//   development  stage 6 from 1, 9 from 6, 11 from 9, on the third resizer's page (X): source +0xb950, the picture
//                +0xb960 and a side map +0xb964
//   unit 12      +76 (the picture), +80 (the side map) to +164, a whole picture
//   encode       stages 12 from 2, 20 from 12, 21 from 20, 23 from 21, from +0xb550. The pass that writes the file is
//                another go of this one alone, over the same picture (the request's +2156)
// Without unit 11 (4.3.126, X): E146's and E147's still, whose frame REC_RAWNR has cleaned before the request
// (S-RAWNR), and a multiple exposure's sum on all three, its frames cleaned one by one. The development's source
// +0xb950 is then the Bayer frame itself, its pitch at +0x46c (bits 16..3, of 128 bytes), and stage 6 takes the four
// blacks off. A request without unit 12, which the library can also build (R+2158 = 0, D), is refused: no session has
// one
// The route (routeOf): each stage's builder writes the number of the stage that feeds it into a field of its own.
//   stages 4..25 the byte +0xccc + n, 26..29 +0xce8 + n - 26, 30..33 +0xcec + n - 30; the outputs, each enabled by a
//   bit of the mask B +0x014 (0x5047e85b..0x5047eba1): 1..6, bits 0..5, a halfword from +0xcf0; 8 and 9, bits 18 and
//   19, the halves of +0xcfc. A halfword: bits 5..0 the stage, bit 8 a chroma sample for each pixel, bits 13..12 the
//   select
//
// What is computed, in this order:
//   unit 11   out = in - U11[+128, +132] + (U11+180 >> 16) + (U11+160 & 0xffff): the sites' blacks replaced by one
//             A-IMGDEV-6: the unit's noise filter passes the frame (it keeps an even field, I)
//   stage 6   v = clamp((((raw * 4 - black) * gain) << n) >> 7, low, high) + add, signed: +0xd84 n, +0xd88 the blacks,
//             +0xd90 the gains (128 for 1.0; R, Gr, Gb, B from the low half), +0xd98 add, +0xd9c high << 16 | low
//   stage 9   A-DEMOSAIC-1: which interpolation it is cannot be read (it has no kernel's weights among its words). The
//             lab's is the 5 x 5 linear one of Malvar, He and Cutler, within the stage's 7 x 7, on the signed values
//   stage 11  the matrix +0x10d8 (128 for 1.0), held to 0..16383; the tone tables at +0xd000, +0xd800, +0xe000 (or one
//             at +0xc800 for all three, 0x50482f2e), 256 nodes 64 levels apart, of 12 bits; YC of 10 bits, 512 for no
//             chroma, by BT.601 (I: 0x504751f9's other matrices are its); the luminance table +0xf000, 256 nodes 4
//             apart
//   unit 12   A-YCNR-1: its noise filter and sharpness pass the picture (they keep an even field, I)
//   stage 12  after unit 12 its bits 2 and 24 of +0x2098 set and its mode bits 5..4 clear (0x50479444..0x504794e4):
//             passes (I)
//   stage 23  the identity with 2 added: (v + 2) >> 2, held to 0..255 (0x504751f9)
// A-IMGDEV-1: each stage rounds to nearest once, and lies between a table's nodes on a line; past the last one level
// A-IMGDEV-2: stage 11's other parts pass the picture: the six axes O+128..+156, the 12 hue records O+836 with their
//             tables, which the default picture mode has on (O+1124, X), the coring O+8..+60 and the tone step
//             O+64..+68, O+188..+192
// A-IMGDEV-3: a chroma sample of the 4:2:2 picture is the mean of its two pixels'
// A-IMGDEV-4: stages 20 (an edge function, I) and 21 (seeded noise, 0x504e0dea) pass the picture
// A-IMGDEV-5: past its limit the codec writes no more bytes and counts on (src/dev/imgpipe.mjs startStillEncode)
// The encode's second output (PlayPic's source): a resizer's page has centres and no step, so its map is the one that
// lays the picture's middle on the source's (secondMap); under half the size stage 26 first takes means of blocks (I)
// Anything else is refused by name: another stage on the route, another format, first site or geometry, side tables, a
// changed word of a stage between the passes, a source that is not the picture kept.
import { hex8 } from '../util/hex.mjs';
import { FORMS, routeOf as formRoute } from './pipeform.mjs';
import { unpackRow, RAW_CODE, RAW_MAX, SCALE_MAX, WB_ONE } from './imgraw.mjs';

export class Refused extends Error {}
export const no = (why) => { throw new Refused(why); };
export const said = (f) => { try { return f(); } catch (e) { if (e instanceof Refused) return e.message; throw e; } };
const reg = (o) => `+0x${o.toString(16)}`;
const half = (v, k) => (k & 1 ? v >>> 16 : v & 0xffff), signed = (v) => v << 16 >> 16;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---- the route -----------------------------------------------------------------------------------------------------
// (pipeform.mjs: E143's form; the text of a refusal is its)
export const routeOf = (r) => formRoute(FORMS.om1, r);
const route = (r) => { const got = routeOf(r); return typeof got === 'string' ? no(got) : got; };

// ---- the stages, each as a table or a row's function ---------------------------------------------------------------
const PHASE = 3;                                 // the first site is R, then Gr, Gb, B (the one code any request has, X)
const need = (r, list) => { const bad = list.filter(([o, v, m = 0xffffffff]) => ((r(o) & m) >>> 0) !== v >>> 0); if (bad.length) no(`${bad.map(([o]) => `${reg(o)} ${hex8(r(o))}`).join(', ')}: not the still's words`); };

// unit 11 (u: its registers, its block from +0x080) as what it adds to each site, on the 14-bit scale
export const rawnrShift = (u) => said(() => shiftOf(u));
function shiftOf(u) {
  const w = (n) => u(0x80 + n), mode = w(0) & 7;
  if (mode === 3 || mode > 4) no(`unit 11's mode ${mode}: not read`);
  if ((w(0) >>> 8 & 3) !== PHASE) no(`unit 11's first site ${w(0) >>> 8 & 3}: only ${PHASE} (R) is read`);
  if (w(48) || w(72)) no(`unit 11's second output ${hex8(w(48))}: not modelled`);
  return [w(128), w(128) >>> 16, w(132), w(132) >>> 16].map((ob) => (w(180) >>> 16) + (w(160) & 0xffff) - (ob & 0xffff));
}
// a frame's 12-bit value after unit 11's passes with these shifts, by site
export const rawnrTables = (shifts) => [0, 1, 2, 3].map((s) => Uint16Array.from({ length: RAW_MAX + 1 }, (_, v) => shifts.reduce((x, add) => Math.min(RAW_MAX, (clamp(x * 4 + add[s], 0, SCALE_MAX) + 2) >> 2), v)));

// stage 6: a table of the 4096 values for each site, signed
// L: the places of its words (pipeform.mjs levels); the older boards have the stage as 4 and one scale for the black, 64
export const stage6 = (r, L = FORMS.om1.levels) => said(() => levels(r, L));
export function levels(r, L = FORMS.om1.levels) {
  const old = L !== FORMS.om1.levels, who = `stage ${old ? 4 : 6}'s`;
  need(r, [[L.kind, 0], [L.scale, old ? 0x40 : 0x400040], ...(L.site === null ? [] : [[L.site, PHASE]])]);
  const n = r(L.exp), hi = signed(r(L.limit) >>> 16), lo = signed(r(L.limit)), add = signed(r(L.add));
  if (n > 7) no(`${who} exponent ${reg(L.exp)} ${hex8(n)}`);
  if (hi <= 0 || lo >= 0) no(`${who} limits ${reg(L.limit)} ${hex8(r(L.limit))}: every level would be 0 (the shot's clip level is missing)`);
  return [0, 1, 2, 3].map((s) => {
    const o = 4 * (s >> 1), black = half(r(L.black + o), s), gain = half(r(L.gain + o), s) * 2 ** n;
    return Int16Array.from({ length: RAW_MAX + 1 }, (_, v) => clamp(Math.floor((v * 4 - black) * gain / WB_ONE + 0.5), lo, hi) + add);
  });
}

// stage 9 (A-DEMOSAIC-1). rows: five rows of levels, y - 2 to y + 2, each with two more on both sides of [0, w) (at:
// the index of column 0); red: whether the row is one of R's; even: whether its first site is R's or B's own. Into R, G
// and B
export function demosaicRow(rows, at, w, red, even, R, G, B) {
  const [u2, u1, c, d1, d2] = rows, P = red ? R : B, Q = red ? B : R;
  for (let x = 0, i = at, own = even; x < w; x++, i++, own = !own) {
    const v = c[i], far = u2[i] + d2[i] + c[i - 2] + c[i + 2];
    if (own) {
      P[x] = v;
      G[x] = (8 * v + 4 * (u1[i] + d1[i] + c[i - 1] + c[i + 1]) - 2 * far + 8) >> 4;
      Q[x] = (12 * v + 4 * (u1[i - 1] + u1[i + 1] + d1[i - 1] + d1[i + 1]) - 3 * far + 8) >> 4;
    } else {
      const diag = u1[i - 1] + u1[i + 1] + d1[i - 1] + d1[i + 1], wide = c[i - 2] + c[i + 2], tall = u2[i] + d2[i];
      G[x] = v;
      P[x] = (10 * v + 8 * (c[i - 1] + c[i + 1]) - 2 * (diag + wide) + tall + 8) >> 4;
      Q[x] = (10 * v + 8 * (u1[i] + d1[i]) - 2 * (diag + tall) + wide + 8) >> 4;
    }
  }
}
// the mirror at an edge, which keeps the colours' places
const mirror = (i, n) => (i < 0 ? -i : i >= n ? 2 * (n - 1) - i : i);
// a whole mosaic for the pure tests: v(x, y) its levels, [rx, ry] a site of R; [R, G, B] planes
export function demosaic(w, h, v, [rx, ry] = [0, 0]) {
  const planes = [0, 1, 2].map(() => new Int32Array(w * h)), line = (y) => Int32Array.from({ length: w + 4 }, (_, i) => v(mirror(i - 2, w), mirror(y, h)));
  for (let y = 0; y < h; y++) {
    const red = ((y ^ ry) & 1) === 0;
    demosaicRow([-2, -1, 0, 1, 2].map((k) => line(y + k)), 2, w, red, ((rx & 1) === 0) === red, ...planes.map((p) => p.subarray(y * w, (y + 1) * w)));
  }
  return planes;
}

// stage 11: {m: the matrix, tone: for R, G and B the 16384 levels in 64ths of its 12 bits (whole numbers), luma: the
// 1024 luma values}. written(off): the word is this program's, which of the tables' two places is in use
export const stage11 = (r, written) => said(() => colour(r, written));
const O = 0x1080, TONE = [0xd000, 0xd800, 0xe000], TONE_ALL = 0xc800, LUMA = 0xf000;
function colour(r, written) {
  if ((r(O) >>> 12 & 3) !== 3) no(`stage 11's side tables on (${reg(O)} ${hex8(r(O))} bits 13..12): not read`);
  if (r(O + 452) >>> 24 & 7) no(`stage 11's tone table with its fine part (${reg(O + 452)} ${hex8(r(O + 452))}): its scale is not read`);
  if (r(O + 72)) no(`stage 11's chroma control ${reg(O + 72)} ${hex8(r(O + 72))}: not modelled here`);
  need(r, [[O + 108, 0x2000], [O + 112, 0], [O + 116, 0x2000], [O + 120, 0], [O + 124, 0x2000]]);
  return curves(r, written, { stage: 11, matrix: O + 88, three: TONE, all: TONE_ALL, luma: LUMA });
}
// its matrix and tables at the places given: three tables' or the one for all, whichever is this program's
export function curves(r, written, { stage, matrix, three: at, all, luma: last }) {
  const m = Array.from({ length: 9 }, (_, k) => signed(half(r(matrix + 4 * (k >> 1)), k))), nodes = (o) => Array.from({ length: 256 }, (_, i) => r(o + 4 * i));
  const three = at.map((o) => written(o)), one = written(all);
  if (one === three[0] || three.some((v) => v !== three[0])) no(`stage ${stage}'s tone tables: ${reg(all)} ${one ? '' : 'not '}written, ${at.map(reg).join(', ')} ${three.map((v) => (v ? 'written' : 'not')).join(', ')}`);
  if (!written(last)) no(`stage ${stage}'s luminance table ${reg(last)} not written`);
  const made = new Map(), tone = (one ? [all, all, all] : at).map((o) => {
    if (!made.has(o)) { const t = nodes(o); made.set(o, Int32Array.from({ length: SCALE_MAX + 1 }, (_, v) => { const i = v >> 6, a = t[i]; return 64 * a + (v & 63) * ((i < 255 ? t[i + 1] : a) - a); })); }
    return made.get(o);
  });
  const l = nodes(last), luma = Int16Array.from({ length: 1024 }, (_, y) => { const i = y >> 2, a = l[i]; return Math.floor(a + (y & 3) * ((i < 255 ? l[i + 1] : a) - a) / 4 + 0.5); });
  return { m, tone, luma };
}
// a row of levels through stage 11 and, with unit 12 and the stages after it passing it on, stage 23: 8-bit Y, and Cb
// and Cr one for two pixels
const K = 1 / 256, CB = [-0.299 / 1.772, -0.587 / 1.772], CR = [-0.587 / 1.402, -0.114 / 1.402];
export function yccRow({ m, tone, luma }, w, R, G, B, Y, Cb, Cr) {
  const [a, b, c, d, e, f, g, h, i] = m, [tr, tg, tb] = tone;
  let cb = 0, cr = 0;
  for (let x = 0; x < w; x++) {
    const r0 = R[x], g0 = G[x], b0 = B[x];
    let p = (a * r0 + b * g0 + c * b0 + 64) >> 7, q = (d * r0 + e * g0 + f * b0 + 64) >> 7, s = (g * r0 + h * g0 + i * b0 + 64) >> 7;
    p = tr[p < 0 ? 0 : p > 16383 ? 16383 : p]; q = tg[q < 0 ? 0 : q > 16383 ? 16383 : q]; s = tb[s < 0 ? 0 : s > 16383 ? 16383 : s];
    let y = ((0.299 * p + 0.587 * q + 0.114 * s) * K + 0.5) | 0;
    y = (luma[y > 1023 ? 1023 : y] + 2) >> 2;
    Y[x] = y > 255 ? 255 : y;
    let u = (512.5 + (CB[0] * p + CB[1] * q + 0.5 * s) * K) | 0, v = (512.5 + (0.5 * p + CR[0] * q + CR[1] * s) * K) | 0;
    if (u > 1023) u = 1023;
    if (v > 1023) v = 1023;
    if (x & 1) { u = (cb + u + 4) >> 3; v = (cr + v + 4) >> 3; Cb[x >> 1] = u > 255 ? 255 : u; Cr[x >> 1] = v > 255 ? 255 : v; } else { cb = u; cr = v; }
  }
}
// stage 23 in the still's form
const LAST = [[0xda4, 0], [0xda8, 0], [0xdac, 0x20002], [0xdb0, 2], [0xdb4, 0x80], [0xdb8, 0], [0xdbc, 0x80], [0xdc0, 0], [0xdc4, 0x80]];

// ---- the geometry --------------------------------------------------------------------------------------------------
// a resizer's page in a 1:1 program (at: its base, E143's third +0xb800, its first +0xb400): the source and the part of
// it that the destination is, about the same middle (X)
function windowOf(r, at) {
  const size = r(at + 0x148), w = size & 0xffff, h = size >>> 16, dst = r(at + 0x1a0), dw = dst & 0xffff, dh = dst >>> 16;
  need(r, [[at + 0x1ac, ((h - 1) << 16 | (w - 1)) >>> 0], [at + 0x198, -(dw - 1) << 11], [at + 0x19c, -(dh - 1) << 11]]);
  const x = (w - dw) / 2, y = (h - dh) / 2;
  if (!w || !h || !dw || !dh || dw & 1 || x < 0 || y < 0 || x & 1 || x % 1 || y & 1 || y % 1) no(`${w} x ${h} to ${dw} x ${dh} at ${reg(at)}: not a part of it in whole pairs`);
  return { src: (r(at + 0x150) << 4) >>> 0, w, h, dw, dh, x, y };
}
// the steps and the first position of a second output of [dw, dh] on the resizer 1's page, in 1/4096 of a pixel of the
// source, whose part the first output is 1:1 (+0xb5a0 its size, +0xb5ac the source's last pixel). The words hold no
// step, only the centres: about the source's middle, half of what the d - 1 steps cover (+0xb5b0, +0xb5b4; X). From the
// picture it is stage 14's step ((n - 1) << 12) / (d - 1); behind the reduction unit a few pixels less
const SHORT = 8;
export const secondMap = (r, [dw, dh]) => said(() => {
  const size = r(0xb5a0), last = r(0xb5ac), one = (n, d, end, o) => {
    const mid = -(r(o) | 0), less = n - 1 - mid / 2048;
    if (d < 2 || less < 0 || less > SHORT) no(`the second output's centre ${reg(o)} ${hex8(r(o))}: not that of ${n} to ${d}`);
    return { step: Math.round(2 * mid / (d - 1)), first: end * 2048 - mid };
  };
  const x = one(size & 0xffff, dw, last & 0xffff, 0xb5b0), y = one(size >>> 16, dh, last >>> 16, 0xb5b4);
  return { dw, dh, ax: x.step, ay: y.step, x0: x.first, y0: y.first, bytes: 2 * dw };
});
// the blocks [x, y] the reduction unit (stage 26, +0xf00: its codes, each less 1) means before a second output that
// stage 30 makes, [1, 1] without it; or the reason its route is refused
export const secondBlocks = (r) => said(() => {
  const out = route(r).find((o) => o.stages[0] === 30), codes = r(0xf00);
  if (!out) no('the second output is not stage 30\'s');
  if (!out.stages.includes(26)) return [1, 1];
  if (codes & ~0x707 || out.stages[1] !== 26) no(`the second output's reduction ${reg(0xf00)} ${hex8(codes)} on the route ${out.stages.join(' < ')}`);
  return [(codes & 7) + 1, (codes >>> 8) + 1];
});

// ---- the chain -----------------------------------------------------------------------------------------------------
const PIXELS = 10, PACKED = 16;                  // (A-RAWFRAME-1's packing)
const KEPT = [[0xda4, 0xdc8], [0x2000, 0x2400], [0x2a00, 0x2b00], [0x3200, 0x3300]];   // the encode's stages' words
const PITCH = 0x46c;                             // the development's source's, where that is the frame itself
// stage 21's seed +0x325c among them: 1, or with bit 31 a count of the jobs, another at each go (D, 0x504e1022
// ..0x504e105d; X on E147, every still). It is the noise's, which passes here (A-IMGDEV-4)
const SEED = KEPT.slice(0, -1).reduce((n, [a, b]) => n + (b - a) / 4, 0) + 0x5c / 4;
// The picture of one Bayer frame as the registers say: read(y, bytes) its rows
export function developed({ window: { w, h, dw, dh, x, y }, sites, colour: C }, read) {
  const out = { w: dw, h: dh, y: new Uint8Array(dw * dh), cb: new Uint8Array(dw * dh / 2), cr: new Uint8Array(dw * dh / 2) };
  const wide = Math.ceil(w / PIXELS) * PIXELS, bytes = new Uint8Array(wide / PIXELS * PACKED), px = new Uint16Array(wide), kept = new Map(), [R, G, B] = [0, 1, 2].map(() => new Int32Array(dw));
  const line = (n) => {
    let l = kept.get(n);
    if (l) return l;
    if (kept.size >= 5) { const old = Math.min(...kept.keys()); l = kept.get(old); kept.delete(old); } else l = new Int32Array(w + 4);
    const row = mirror(n, h), [one, two] = [sites[2 * (row & 1)], sites[2 * (row & 1) + 1]];
    read(row, bytes); unpackRow(bytes, px);
    for (let i = 0; i < w; i += 2) { l[i + 2] = one[px[i]]; l[i + 3] = two[px[i + 1]]; }
    l[1] = l[3]; l[0] = l[4]; l[w + 2] = l[w]; l[w + 3] = l[w - 1];
    kept.set(n, l);
    return l;
  };
  for (let j = 0; j < dh; j++) {
    const red = ((y + j) & 1) === 0;
    demosaicRow([-2, -1, 0, 1, 2].map((k) => line(y + j + k)), x + 2, dw, red, red, R, G, B);
    yccRow(C, dw, R, G, B, out.y.subarray(j * dw, (j + 1) * dw), out.cb.subarray(j * dw / 2, (j + 1) * dw / 2), out.cr.subarray(j * dw / 2, (j + 1) * dw / 2));
  }
  return out;
}

export class ImgDev {
  constructor(bus) {
    this.bus = bus;
    this.raw = []; this.dev = null; this.yc = null;     // the registers at the goes of unit 11, the development and unit 12
    this.picture = null;                                // {src: unit 12's output, w, h, y, cb, cr, of: the encode's stage words}
    this.computed = 0; this.repeats = 0; this.refused = null;
    this.wall = null;                                   // the first access that the units' own model refused (imgpipe.mjs, imgpro11.mjs unknown)
    this.stream = null;                                 // the newest stream written (imgpipe.mjs)
    this.dct = null;                                    // the picture's, for the codec's next pass
  }
  // a unit's go: its registers
  unit(n, regs) {
    const kept = regs.slice(), r = (o) => kept[o >> 2];
    if (n === 12) { this.yc = r; return; }
    if (this.dev) { this.raw = []; this.dev = this.yc = null; }                // (another request's)
    this.raw.push(r);
  }
  // the development's go (+0x0f4 = 0), and which words were written for it
  development(regs, written) {
    const kept = regs.slice(), own = new Set(written);
    this.dev = { r: (o) => kept[o >> 2], written: (o) => own.has(o) };
  }
  // the encode's go: the picture its source is, {w, h, y, cb, cr, x0, y0: where the encoded part begins}; first: the go
  // waits for unit 12's end. Or the reason it is refused
  encode(r, first) {
    const got = said(() => this.source(r, first));
    if (typeof got === 'string') this.refused = got;
    return got;
  }
  source(r, first) {
    const outs = route(r), main = outs.find((o) => o.output === 1), at = windowOf(r, 0xb400);
    if (!main || main.stages[0] !== 23 || main.stages.at(-1) !== 2 || !main.stages.includes(12) || main.full || main.select || outs.some((o) => o.stages.some((n) => ![2, 12, 20, 21, 23, 30].includes(n)))) {
      no(`the encode's route ${outs.map((o) => `${o.output}: ${o.stages.join(' < ')}`).join('; ')}: only stage 23 from 21, 20 and 12 of a picture in memory is modelled`);
    }
    need(r, [...LAST, [0x2098, 0x01000004, 0x01000034]]);
    const of = KEPT.flatMap(([a, b]) => Array.from({ length: (b - a) / 4 }, (_, i) => r(a + 4 * i)));
    if (first) this.compute(at, of);
    else {
      const p = this.picture;
      if (!p) no('a pass of the encode alone, with no picture kept');
      if (p.src !== at.src) no(`a pass of the encode alone over ${hex8(at.src)}, not the picture kept, ${hex8(p.src)}`);
      const k = of.findIndex((v, i) => v !== p.of[i] && !(i === SEED && v >>> 31 && p.of[i] >>> 31));
      if (k >= 0) no(`a pass of the encode alone with another word of its stages (the ${k}th, ${hex8(of[k])} for ${hex8(p.of[k])})`);
      this.repeats += 1;
    }
    const p = this.picture;
    if (p.w !== at.w || p.h !== at.h) no(`the encode's source of ${at.w} x ${at.h}, unit 12's picture ${p.w} x ${p.h}`);
    return { ...p, x0: at.x, y0: at.y };
  }
  compute(at, of) {
    this.picture = this.dct = null;
    const { raw, dev, yc } = this;
    if (!dev || !yc) no(`the encode's go with no go of ${[[dev, 'the development'], [yc, 'unit 12']].filter(([v]) => !v).map(([, n]) => n).join(', ')} before it (${raw.length || 'no'} of unit 11)`);
    const d = dev.r, outs = route(d), addr = (r, o) => (r(o) << 4) >>> 0;
    if (outs.some((o) => o.stages.join() !== '11,9,6,1' || o.full !== (o.output === 2)) || outs.map((o) => o.output).join() !== '2,8') no(`the development's route ${outs.map((o) => `${o.output}: ${o.stages.join(' < ')}`).join('; ')}: only 11 from 9, 6 and 1 is modelled`);
    // the format 1031, the phase and the demosaic's mode 0 (bits 17..16, 0x504759cb)
    need(d, [[0x47c, RAW_CODE], [0x3440, PHASE, 0x30003]]);
    const win = windowOf(d, 0xb800), first = raw[0], last = raw.at(-1), U = (n) => 0x80 + n;
    const link = (what, a, b) => { if (a !== b) no(`${what}: ${hex8(a)} and ${hex8(b)}, not one place`); };
    const out = (u) => addr(u, (u(U(0)) & 7) === 4 ? U(32) : U(44));
    raw.slice(1).forEach((u, i) => link(`unit 11's pass ${i + 2} reads what the one before it wrote`, addr(u, U(28)), out(raw[i])));
    if (first) {
      if ((last(U(0)) & 7) === 4) no('unit 11\'s first pass alone');
      link('the development reads unit 11\'s output', win.src, out(last));
    } else if (!d(PITCH) || d(PITCH) & ~0x1fff8) no(`the development's own source with ${reg(PITCH)} ${hex8(d(PITCH))}: no pitch in whole 128 bytes`);
    link('unit 12 reads the development\'s picture', addr(yc, U(76)), addr(d, 0xb960));
    link('unit 12 reads the development\'s side map', addr(yc, U(80)), addr(d, 0xb964));
    link('the encode reads unit 12\'s picture', at.src, addr(yc, U(164)));
    if ([addr(d, 0xb960), addr(d, 0xb964), win.src].includes(at.src)) no(`unit 12's picture ${hex8(at.src)} is one of the rings before it`);
    for (const u of raw) if (u(U(4)) !== win.w || u(U(8)) !== win.h) no(`unit 11's ${u(U(4))} x ${u(U(8))}, the development's source ${win.w} x ${win.h}`);
    if (yc(U(12)) !== win.dw || yc(U(16)) !== win.dh || at.w !== win.dw || at.h !== win.dh) no(`the development's picture of ${win.dw} x ${win.dh}, unit 12's ${yc(U(12))} x ${yc(U(16))}, the encode's source ${at.w} x ${at.h}`);
    const src = first ? addr(first, U(28)) : win.src, pitch = ((first ? first(U(52)) : d(PITCH)) >>> 3 & 0x3fff) * 128, row = Math.ceil(win.w / PIXELS) * PACKED;
    if (pitch < row || !this.bus.span(src, (win.h - 1) * pitch + row)) no(`the Bayer frame's ${win.h} rows of ${row} bytes at ${hex8(src)} (pitch ${pitch}) are not on the bus's memory`);
    const shifts = rawnrTables(first ? raw.map(shiftOf) : [[0, 0, 0, 0]]), six = levels(d), sites = six.map((t, s) => Int16Array.from(shifts[s], (v) => t[v]));
    const pic = developed({ window: win, sites, colour: colour(d, dev.written) }, (y, b) => this.bus.read(src + y * pitch, b));
    this.picture = { src: at.src, ...pic, of, passes: raw.length };
    this.raw = []; this.dev = this.yc = null;
    this.computed += 1;
  }
}
