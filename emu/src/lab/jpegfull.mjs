// A still's JPEG with all its detail, as the image library asks its codec for one (S-JPEGENC with --jpeg full;
// docs/hle-gaps/4.3.md 4.3.113). The DCT is made once and kept; the quantization, which is what the firmware changes
// between its tries, and the Huffman coding are made for each. No firmware and no session: plain arrays.
//   coefficients([w, h], next) -> {w, h, k, last}: every 8 x 8 block's DCT, MCU after MCU (4:2:2: Y Y Cb Cr), eight times
//       the value, in the zigzag order; last: each block's last one not 0. next(y, cb, cr) as jpeg.mjs jpegOfRows'
//   jpegOf(C, [luma, chroma], dht) -> a baseline JPEG, SOI to EOI, the tables in the zigzag order
//   scaled(table, scale) -> the table of a scale, as the library makes it
//   nextScale(...), underLimit(...) -> the library's tries for a stream of the length asked for
import { NATURAL, DC_LUMA, ROW_AC, codes, dhtTables, fdct8, seg } from './jpeg.mjs';

const FINE = 8;                                  // (a block's values reach 8 x 1024 so: 16 bits hold them)
const AC_MAX = 1023, DC_MIN = -1024, DC_MAX = 1023;   // T.81 F.1.2: what a baseline stream's codes hold

export function coefficients([w, h], next) {
  if (!(w > 0 && h > 0 && w < 65536 && h < 65536)) throw new RangeError(`coefficients: ${w} x ${h}`);
  const W = Math.ceil(w / 16) * 16, cw = (w + 1) >> 1, lines = Math.ceil(h / 8), pitch = [W, W / 2, W / 2], full = [w, cw, cw];
  const planes = pitch.map((n) => new Uint8Array(8 * n)), k = new Int16Array(W * 2 * 8 * lines), last = new Uint8Array(k.length / 64), t = new Float64Array(64);
  let b = 0;
  const block = (s, p, x) => {
    const first = s[x], o = 64 * b;
    let flat = true;
    for (let y = 0, i = 0; y < 8; y++) for (let q = x + y * p, e = q + 8; q < e; q++) { const v = s[q]; if (v !== first) flat = false; t[i++] = v - 128; }
    if (flat) k[o] = FINE * 8 * (first - 128);
    else {
      for (let y = 0; y < 64; y += 8) fdct8(t, y, 1);
      for (let c = 0; c < 8; c++) fdct8(t, c, 8);
      let end = 0;
      for (let i = 0; i < 64; i++) if ((k[o + i] = Math.round(FINE * t[NATURAL[i]])) !== 0) end = i;
      last[b] = end;
    }
    b += 1;
  };
  const row = (y) => planes.map((s, c) => s.subarray(y * pitch[c], (y + 1) * pitch[c]));
  for (let y = 0; b < last.length;) {
    for (let r = 0; r < 8; r++, y++) {
      const to = row(r);
      if (y < h) { next(...to); to.forEach((q, c) => q.fill(q[full[c] - 1], full[c])); }
      else row(r - 1).forEach((q, c) => to[c].set(q));                             // (the edges repeated to whole MCUs)
    }
    for (let x = 0; x < W; x += 16) { block(planes[0], W, x); block(planes[0], W, x + 8); block(planes[1], W / 2, x >> 1); block(planes[2], W / 2, x >> 1); }
  }
  return { w, h, k, last };
}

// The library's table of a scale (E143 0x5050a43a..0x5050a47b, D): scale 0 as 1, each entry (q * scale + 128) >> 8, at
// most 255. A-JPEGQ-1: an entry that comes out 0, as a small scale leaves the first ones, is 1: a baseline stream's table
// holds no 0 (T.81 B.2.4.1), and what the codec makes of one is not read (I)
export const scaled = (table, scale) => Uint8Array.from(table, (q) => Math.max(1, Math.min(255, (q * (scale || 1) + 128) >> 8)));

export function jpegOf({ w, h, k, last }, quant, dht) {
  const tables = dhtTables(dht), table = (tc) => {
    const code = new Uint16Array(256), len = new Uint8Array(256), none = [];
    for (const [v, [c, n]] of codes(tables.get(tc) ?? [[], []])) { code[v] = c; len[v] = n; }
    for (const v of tc >> 4 ? ROW_AC[1] : DC_LUMA[1]) if (!len[v]) none.push(v);
    if (none.length) throw new RangeError(`jpegOf: the Huffman table 0x${tc.toString(16)} has no code for ${none.length} symbols, 0x${none[0].toString(16)} the first`);
    return { code, len };
  };
  const dc = [table(0x00), table(0x01)], ac = [table(0x10), table(0x11)], pred = [0, 0, 0], blocks = last.length, MARGIN = 1024;
  const steps = quant.map((q) => { if (q.length !== 64 || q.some((v) => !(v >= 1 && v <= 255))) throw new RangeError('jpegOf: a quantization table of other than 64 entries of 1..255'); return Int32Array.from(q, (v) => v * FINE); }), by = steps.map((q) => Float64Array.from(q, (s) => 1 / s));
  const head = [0xff, 0xd8, ...seg(0xdb, [0, ...quant[0], 1, ...quant[1]]), ...dht,
    ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x21, 0, 2, 0x11, 1, 3, 0x11, 1]), ...seg(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0])];
  let out = new Uint8Array(Math.max(1 << 16, blocks * 8)), at = head.length, acc = 0, n = 0;
  out.set(head);
  const put = (v, len) => {                      // (n < 8 and len <= 16 here: 24 bits at most)
    acc = acc << len | v; n += len;
    while (n >= 8) { n -= 8; const b = acc >>> n & 0xff; out[at++] = b; if (b === 0xff) out[at++] = 0; }
    acc &= (1 << n) - 1;
  };
  for (let b = 0, o = 0; b < blocks; b++, o += 64) {
    if (out.length < at + MARGIN) { const more = new Uint8Array(2 * out.length); more.set(out.subarray(0, at)); out = more; }
    const m = b & 3, comp = m < 2 ? 0 : m - 1, t = comp ? 1 : 0, q = steps[t], inv = by[t], { code, len } = ac[t], end = last[b];
    let v = k[o], s = q[0], a = v < 0 ? -v : v, level = ((a + (s >> 1) + 0.25) * inv[0]) | 0;   // (the quarter: a product just below a whole number)
    if (v < 0) level = -level;
    if (level < DC_MIN) level = DC_MIN; else if (level > DC_MAX) level = DC_MAX;
    const diff = level - pred[comp], size = 32 - Math.clz32(diff < 0 ? -diff : diff);
    pred[comp] = level;
    put(dc[t].code[size], dc[t].len[size]);
    if (size) put(diff < 0 ? diff + (1 << size) - 1 : diff, size);
    let run = 0;
    for (let i = 1; i <= end; i++) {
      v = k[o + i]; s = q[i]; a = v < 0 ? -v : v;
      if (2 * a < s) { run += 1; continue; }
      a = ((a + (s >> 1) + 0.25) * inv[i]) | 0;
      if (a > AC_MAX) a = AC_MAX;
      for (; run > 15; run -= 16) put(code[0xf0], len[0xf0]);
      const bits = 32 - Math.clz32(a), sym = run << 4 | bits;
      put(code[sym], len[sym]); put(v < 0 ? (1 << bits) - 1 - a : a, bits);
      run = 0;
    }
    if (run || end < 63) put(code[0], len[0]);
  }
  if (n) put((1 << (8 - n)) - 1, 8 - n);
  out[at++] = 0xff; out[at++] = 0xd9;
  return out.subarray(0, at);
}

// The library's rate control, its numbers single precision as its own (E143, D; the same on all 19 bodies,
// src/fw/facts-jpeg.mjs stillRate). The check 0x5048c9d1: a stream is taken where it is not longer than the limit and at
// least 0.7 of it, or its scale is below 3, or it is the third try or a later one
const f = Math.fround;
const taken = (length, { limit }, scale, tries) => length <= limit && (length >= Math.trunc(f(f(limit) * f(0.7))) || scale < 3 || tries >= 3);
// The next scale (0x5048ca0f) of a stream of `length` made with rate.scale, {limit, scale, bounds: [b0, b1], powers: [p0,
// p1, p2]}: the scale over the pth power of 0.95 of the limit by the length, p by where 256 times that lies. tries: those
// before this call. {scale, tries}; the same scale: the stream is taken. Past 20 tries null (the library's error 40544)
export function nextScale(length, { limit, scale, bounds, powers }, tries) {
  tries += 1;
  if (tries > 20) return null;
  if (taken(length, { limit }, scale, tries)) return { scale, tries };
  const r = f(f(f(limit) * f(0.95)) / f(Math.max(1, length))), at = Math.trunc(f(r * 256));
  const e = at < bounds[0] ? powers[0] : at < bounds[1] ? powers[1] : powers[2];
  const p = r > 1 ? f(Math.min(r, 100) ** Math.min(e, 8)) : f(r ** e);
  if (p <= 2 ** -16) return { scale: 65535, tries };
  const by = f(f(scale) / p);
  if (by >= 65535) return { scale: 65535, tries };
  let to = Math.trunc(by);
  if (length > limit) { if (tries >= 3) to += 3; else if (to === scale) to += 1; }
  return { scale: Math.max(1, Math.min(65535, to)), tries };
}
// The stream the library ends with (its loop 0x504946fa..0x504947f6, D): made with the record's scale, and again with
// the next one until it is taken. {stream, scale, passes}, or null where it gives up. first: a scale tried before the
// record's, whose stream is the answer unless it is too long (a series: the picture before ended with it)
export function underLimit(C, { quant, dht }, rate, first = null) {
  if (first !== null) {
    const stream = jpegOf(C, quant.map((t) => scaled(t, first)), dht);
    if (taken(stream.length, rate, first, 3)) return { stream, scale: first, passes: 1 };
  }
  for (let scale = rate.scale, tries = 0, passes = 1; ; passes++) {
    const stream = jpegOf(C, quant.map((t) => scaled(t, scale)), dht), next = nextScale(stream.length, { ...rate, scale }, tries);
    if (next === null) return null;
    if (next.scale === scale && taken(stream.length, rate, scale, next.tries)) return { stream, scale, passes };
    ({ scale, tries } = next);
  }
}
