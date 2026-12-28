// The image library's request call on the E118 family (E118, E120, E122), for S-IMGLIB (src/lab/imglib.mjs;
// docs/model-survey.md finding 216). The addresses in the comments are E122's, D; X: both
// builders are read once on each of the three images; of the other 16 E143 alone has one, the fill's.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, imageBase } from './facts-scan.mjs';
import { LIB_DISPATCH } from './facts-system.mjs';

// The library's copy and fill of memory build a request of kind 12 or 13 and hand it to the one function that runs a
// request and returns when it is done: `mov KIND,d0; movbu d0,(20,sp); mov a3,(24,sp); mov d2,(28,sp); mov d3,(32,sp);
// mov 0,a1; mov a2,a0; call RUN` (0x5049e76d, 0x5049e794: RUN 0x504a1d69), the request at sp + 4: +16 the kind, then
// the fill's destination (+20), byte count (+24) and 32-bit value (+28). An image's fill (0x504a0447) gives the same
// kind +20 the first row, +24 the pitch * the rows in bytes, and in halves of a pixel's two bytes +32 the column, +34
// the width and +36 the pitch (movhu, `asr 1` each)
// {run}, or null on a body without both
const REQUEST = (kind) => [0x80, kind, 0xf8, 0x92, 0x14, 0x4f, 0x18, 0x4a, 0x1c, 0x4e, 0x20, 0x95, 0x00, 0x98];
export const IMGLIB_FILL = { kind: 13, kind_at: 16, dst: 20, count: 24, value: 28, column: 32, width: 34, pitch: 36, bytes: 40, unit: 4 };
export function imageRequest(img) {
  const rule = 'imageRequest', to = [12, IMGLIB_FILL.kind].map((kind) => {
    const form = REQUEST(kind), at = [];
    for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) { const c = callAt(img, o + form.length); if (c) at.push(c.to); }
    if (at.length > 1) throw new Error(`${rule}: ${at.length} builders of a request of kind ${kind}, want one`);
    return at[0] ?? null;
  });
  if (to.includes(null)) return null;
  if (to[0] !== to[1]) throw new Error(`${rule}: the copy's and the fill's requests do not go to one function`);
  return { run: 0x50000000 + to[0] };
}

// The rules of facts.mjs for the image library's requests (docs/hle-gaps/4.3.md 4.3.121): the table of their kinds and
// the function that asks for one of kind 18. A request's kind is the byte at its +16 (src/dev/imgreq.mjs).

const D = (o) => h8(0x50000000 + o);
const places = (img, form) => {
  const r = [];
  for (let p = img.indexOf(form[0]); p >= 0; p = img.indexOf(form[0], p + 1)) if (img[p + 1] === form[1] && bytesAt(img, p, form)) r.push(p);
  return r;
};

// The dispatch's table of handlers, one word a kind (D; E143 0x6065a834 at run time, read at 0x5046d814). Two numberings
// exist. E143, E146 and E147 have 22 kinds; the 13 bodies from E125 to E148 with an older library have 19, whose kinds
// from 6 on are E143's one lower (E144's 6 is E143's 5) and whose 5 is the pipeline's, a kind E143 has not. E118, E120
// and E122 have no dispatch of this form. A kind's handler is one of ROUTES: the pipeline's for most, unit 7's copies
// for 13, 14, 16 and 17, one of its own for the others. The handlers' code lies in ROUTES' order on all 16 bodies (D),
// so two entries exchanged are found out even where each handler has one kind.
const PIPE = 'pipeline', COPY = 'copy';
const ROUTES = [PIPE, COPY, 5, 7, 6, 8, 9, 18, 19, 20, 21];
const route = (k) => (k === null || k < 5 || k === 10 || k === 11 || k === 12 || k === 15 ? PIPE : k === 13 || k === 14 || k === 16 || k === 17 ? COPY : k);
const KINDS_22 = Array.from({ length: 22 }, (_, k) => k), KINDS_19 = Array.from({ length: 19 }, (_, k) => (k < 5 ? k : k === 5 ? null : k - 1));
// Returns {dispatch, kind_at, table, count, handlers, names}: table at run time, dispatch and handlers in the disassembly
// notation, names[k] the E143 number of the body's kind k (null: E143 has none). Undefined where there is no dispatch;
// throws on two dispatches, on another count of kinds and on a handler that is not where the kind's should be
export function imageKinds(img) {
  const rule = 'imageKinds', at = places(img, LIB_DISPATCH);
  if (!at.length) return undefined;
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} dispatches (${at.map(D).join(', ')}), want one`);
  const { base } = imageBase(img), table = u32(img, at[0] + 5), t = table - base, handlers = [];
  if (t < 0 || t + 4 * 23 > img.length) throw new Error(`${rule}: the table ${h8(table)} is outside the block`);
  // (a word 0 ends the table on every body)
  for (let v = u32(img, t); v !== 0; v = u32(img, t + 4 * handlers.length)) {
    if (v < base || v - base >= img.length || handlers.length > 22) throw new Error(`${rule}: the table's entry ${handlers.length} is ${h8(v)}, no code of the block`);
    handlers.push(0x50000000 + v - base);
  }
  const names = handlers.length === 22 ? KINDS_22 : handlers.length === 19 ? KINDS_19 : null;
  if (!names) throw new Error(`${rule}: ${handlers.length} kinds, want 22 or 19`);
  const by = new Map();
  handlers.forEach((h, k) => {
    const r = route(names[k]);
    if (!by.has(r)) by.set(r, h);
    else if (by.get(r) !== h) throw new Error(`${rule}: kind ${k}'s handler ${h8(h)} is not the ${r}'s ${h8(by.get(r))}`);
  });
  const order = ROUTES.filter((r) => by.has(r));
  order.forEach((r, i) => { if (i && by.get(r) <= by.get(order[i - 1])) throw new Error(`${rule}: the handler of ${r} (${h8(by.get(r))}) is not after that of ${order[i - 1]} (${h8(by.get(order[i - 1]))})`); });
  return { dispatch: 0x50000000 + at[0], kind_at: img[at[0] + 2], table, count: handlers.length, handlers, names };
}

// The library's function that asks for the noise reduction on a mosaic, a request of kind 18 (D; E143 0x504905fe, E146
// 0x50482c95, E147 0x5049158b; none on the bodies whose library has no such kind): `add -FRAME,sp; mov a0,a2; clr d3; mov
// sp,a3; add OFF,a3; mov a3,a0; clr d0; mov SIZE,d1; call <the clear>; mov 18,d0; movbu d0,(OFF + 16,sp)`, a0 the caller's
// record. SIZE is the request's: 272 bytes on E143 and 296 on E146 and E147, whose fields lie elsewhere (imgreq.mjs).
// FRAME = SIZE + OFF. Returns {at, bytes}; undefined where there is none; throws on two
const NOISE = [0xfa, 0xfe, null, null, 0x92, 0x0c, 0x3f, 0x23, null, 0x9c, 0x00, 0x2d, null, null, null, null, null, null, null, null, null, 0x80, 0x12, 0xf8, 0x92, null];
export function rawNoise(img) {
  const half = (p) => img[p] | img[p + 1] << 8;
  const r = places(img, NOISE).filter((p) => 0x10000 - half(p + 2) === half(p + 12) + img[p + 8] && img[p + 25] === img[p + 8] + 16);
  if (r.length > 1) throw new Error(`rawNoise: ${r.length} places (${r.map(D).join(', ')}), want one`);
  return r.length ? { at: 0x50000000 + r[0], bytes: half(r[0] + 12) } : undefined;
}
