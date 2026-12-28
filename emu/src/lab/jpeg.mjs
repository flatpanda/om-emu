// A baseline JPEG (ITU-T T.81, JFIF) of a frame in the lab's live-view format (YCbCr 4:2:2: two bytes per pixel, Y
// then Cb for an even pixel, Y then Cr for an odd one), with each 8 x 8 block reduced to its mean: every block's DCT
// coefficients but the DC one are 0. It is the lab's picture file content (src/lab/storage.mjs S-RECFILE), not the
// camera's development: the image processing does not run in the lab. Pure JS.
//   jpegOfFrame([w, h, rows], { dht }) -> Uint8Array
// dht (optional): a DHT segment (ff c4, its length, then the tables) holding the four tables the stream uses (DC and
// AC, ids 0 and 1), written in place of the lab's own four and used for the coding (the firmware's own tables with the
// play module native, src/lab/playmod.mjs A-JPEGDHT-1; docs/hle-gaps/4.8.md 4.8.11). Without it the output is as before.

// T.81 Annex K.3's DC tables (code lengths 1..16 and the categories), and an AC table with its one symbol, EOB
export const DC_LUMA = [[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]];
export const DC_CHROMA = [[0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]];
const AC_EOB = [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0]];
const Q = 8;                                     // every entry of the quantization table: a DC of 8 x (mean - 128)

// T.81 Annex C: the codes of a table, symbol -> [code, length]
export function codes([bits, vals]) {
  const out = new Map();
  let code = 0, k = 0;
  for (let len = 1; len <= 16; len++) {
    for (let i = 0; i < bits[len - 1]; i++) out.set(vals[k++], [code++, len]);
    code <<= 1;
  }
  return out;
}

class Bits {
  constructor() { this.out = []; this.acc = 0; this.n = 0; }
  put(code, len) {
    for (let i = len - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((code >> i) & 1); this.n += 1;
      if (this.n === 8) { this.out.push(this.acc); if (this.acc === 0xff) this.out.push(0); this.acc = 0; this.n = 0; }
    }
  }
  flush() { while (this.n) this.put(1, 1); return this.out; }
}

export const seg = (marker, body) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const dht = (cls, id, [bits, vals]) => seg(0xc4, [cls << 4 | id, ...bits, ...vals]);
// a DHT segment's tables: (class << 4 | id) -> [bits, vals]; throws on anything but one segment of whole tables
export function dhtTables(segment) {
  const b = segment, out = new Map();
  if (b[0] !== 0xff || b[1] !== 0xc4 || (b[2] << 8 | b[3]) !== b.length - 2) {
    throw new RangeError('dhtTables: not one DHT segment');
  }
  for (let k = 4; k < b.length;) {
    const tc = b[k], bits = [...b.subarray(k + 1, k + 17)], n = bits.reduce((x, y) => x + y, 0);
    if (k + 17 + n > b.length || out.has(tc)) throw new RangeError(`dhtTables: table 0x${tc.toString(16)} at ${k}`);
    out.set(tc, [bits, [...b.subarray(k + 17, k + 17 + n)]]);
    k += 17 + n;
  }
  return out;
}

export function jpegOfFrame([w, h, rows], { dht: given = null } = {}) {
  if (!(w > 0 && h > 0 && w < 65536 && h < 65536)) throw new RangeError(`jpegOfFrame: ${w} x ${h}`);
  const own = given ? dhtTables(given) : null;
  if (own && ![0x00, 0x01, 0x10, 0x11].every((tc) => own.has(tc))) {
    throw new RangeError('jpegOfFrame: the DHT lacks a DC or AC table 0 or 1');
  }
  const row = (y) => rows[Math.min(y, h - 1)];
  // the samples of a block's 8 x 8 area, edges replicated: Y at a pixel; Cb or Cr at a chroma column (half width)
  const mean = (x0, y0, pick) => {
    let s = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s += pick(x0 + x, y0 + y);
    return s / 64;
  };
  const Y = (x, y) => row(y)[2 * Math.min(x, w - 1)];
  const C = (cx, y, odd) => { const x = Math.min(2 * cx + odd, w - 1 - ((w - 1 - odd) & 1)); return row(y)[2 * x + 1]; };
  const tables = own ? [codes(own.get(0x00)), codes(own.get(0x01))] : [codes(DC_LUMA), codes(DC_CHROMA)];
  const eobs = own ? [codes(own.get(0x10)).get(0), codes(own.get(0x11)).get(0)]
    : [codes(AC_EOB).get(0), codes(AC_EOB).get(0)];
  if (eobs.some((e) => !e)) throw new RangeError('jpegOfFrame: an AC table without EOB');
  const bits = new Bits(), pred = [0, 0, 0];
  const block = (comp, m) => {
    const dc = Math.round(m) - 128, diff = dc - pred[comp];
    pred[comp] = dc;
    const mag = Math.abs(diff), cat = mag === 0 ? 0 : 32 - Math.clz32(mag);
    const [code, len] = tables[comp === 0 ? 0 : 1].get(cat);
    bits.put(code, len);
    if (cat) bits.put(diff < 0 ? diff + (1 << cat) - 1 : diff, cat);
    const eob = eobs[comp === 0 ? 0 : 1];
    bits.put(eob[0], eob[1]);
  };
  for (let my = 0; my < Math.ceil(h / 8); my++) for (let mx = 0; mx < Math.ceil(w / 16); mx++) {
    const x0 = 16 * mx, y0 = 8 * my;
    block(0, mean(x0, y0, Y)); block(0, mean(x0 + 8, y0, Y));
    block(1, mean(x0 >> 1, y0, (cx, y) => C(cx, y, 0)));
    block(2, mean(x0 >> 1, y0, (cx, y) => C(cx, y, 1)));
  }
  const out = [0xff, 0xd8,
    ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...seg(0xdb, [0, ...new Array(64).fill(Q)]),
    ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x21, 0, 2, 0x11, 0, 3, 0x11, 0]),
    ...(given ? given : [...dht(0, 0, DC_LUMA), ...dht(1, 0, AC_EOB), ...dht(0, 1, DC_CHROMA), ...dht(1, 1, AC_EOB)]),
    ...seg(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0]),
    ...bits.flush(), 0xff, 0xd9];
  return Uint8Array.from(out);
}

// The lab's decoder of a baseline JPEG (T.81: sequential DCT, Huffman coding, 8-bit samples, one interleaved scan),
// for the device that stands at the camera's JPEG codec (src/dev/imgpipe.mjs). Written apart from refs/jpeg.mjs, the
// independent reference the tests check it against (test/test_imgpipe.mjs).
//   decodeJpeg(bytes) -> { width, height, bytes (SOI to EOI), components: [{ id, h, v, width, height, samples }] }
// Each component's samples are at its own resolution (no upsampling, no colour conversion). What it does not decode
// is refused with a RangeError: no SOI, another frame type than SOF0, a sample precision other than 8, 16-bit
// quantization tables, restart intervals, sampling factors outside 1..4 (T.81 B.2.2), a scan that is not of all the
// frame's components, a missing table, a code the tables do not hold, data that ends before EOI (the message then says
// "the data ends before"). Fill bytes before a marker (B.1.1.2) are passed over.
//   new JpegStream().push(bytes) -> the picture, or null while the data ends before EOI (short: that message)
// takes the same stream in pieces, each once: a segment or a block that a piece cuts is read again with the next one,
// and nothing before it, so a file in many parts costs what it does in one. The first piece is kept, not copied.
export const NATURAL = (() => {                         // zigzag index -> natural (row-major) index, T.81 Figure A.6
  const out = new Uint8Array(64);
  let k = 0;
  for (let s = 0; s < 15; s++) {
    for (let i = 0; i <= s; i++) {
      const y = s & 1 ? i : s - i, x = s - y;
      if (x < 8 && y < 8) out[k++] = 8 * y + x;
    }
  }
  return out;
})();
// T.81 Annex F.2.2.3's decode tables of one Huffman table: per code length the smallest code, the largest and the
// index of its first value
function decodeTable(bits, vals) {
  const min = new Int32Array(17), max = new Int32Array(17).fill(-1), first = new Int32Array(17);
  let code = 0, k = 0;
  for (let len = 1; len <= 16; len++) {
    if (bits[len - 1]) { first[len] = k; min[len] = code; code += bits[len - 1]; k += bits[len - 1]; max[len] = code - 1; }
    code <<= 1;
  }
  return { min, max, first, vals };
}
// A.3.3's inverse DCT of a row or column of 8, in place
const IDCT_C = Float64Array.from({ length: 64 }, (_, i) => ((i & 7) === 0 ? Math.SQRT1_2 : 1) * Math.cos(((2 * (i >> 3) + 1) * (i & 7) * Math.PI) / 16) / 2);
function idct8(v, o, step, t) {
  for (let x = 0; x < 8; x++) {
    let s = 0;
    for (let u = 0; u < 8; u++) s += IDCT_C[8 * x + u] * v[o + u * step];
    t[x] = s;
  }
  for (let x = 0; x < 8; x++) v[o + x * step] = t[x];
}
const u8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

const no = (why) => { throw new RangeError(`decodeJpeg: ${why}`); };
const SHORT = Symbol('the data ends');           // thrown inside a block that the bytes given so far cut
export function decodeJpeg(bytes) {
  const stream = new JpegStream(), pic = stream.push(bytes);
  if (pic === null) throw new RangeError(stream.short);
  return pic;
}
export class JpegStream {
  constructor() {
    this.buf = null; this.length = 0; this.own = false;    // the bytes given so far: the first length of buf
    this.at = 2; this.quant = []; this.huff = [[], []]; this.frame = null;     // the headers up to at
    this.scan = null; this.short = '';
  }
  push(bytes) {
    const length = this.length + bytes.length;
    if (!this.length) this.buf = bytes;
    else if (bytes.length) {
      if (length > this.buf.length || !this.own) {
        const buf = new Uint8Array(2 * length);
        buf.set(this.buf.subarray(0, this.length)); this.buf = buf; this.own = true;
      }
      this.buf.set(bytes, this.length);
    }
    this.length = length;
    const data = this.buf.subarray(0, length), why = (this.scan === null ? this.headers(data) : '') || this.scan(data);
    if (typeof why !== 'string') return why;
    this.short = `decodeJpeg: the data ends before ${why}`;
    return null;
  }
  // the segments up to the scan's: '' with the scan set, or what the data ends before
  headers(bytes) {
    const be16 = (o) => (bytes[o] << 8) | bytes[o + 1], { quant, huff } = this;
    if ((bytes.length > 0 && bytes[0] !== 0xff) || (bytes.length > 1 && bytes[1] !== 0xd8)) no('no SOI');
    for (;;) {
      let { at, frame } = this;
      while (bytes[at] === 0xff && bytes[at + 1] === 0xff) at += 1;
      if (at + 4 > bytes.length) return 'a scan';
      if (bytes[at] !== 0xff) no(`no marker at ${at}`);
      const marker = bytes[at + 1], len = be16(at + 2), body = at + 4, end = at + 2 + len;
      if (len < 2) no(`segment 0x${marker.toString(16)} at ${at} has length ${len}`);
      if (end > bytes.length) return `the end of segment 0x${marker.toString(16)} at ${at}`;
      if (marker === 0xdb) {
        for (let p = body; p < end; p += 65) {
          if (p + 65 > end) no('a truncated quantization table');
          if (bytes[p] >> 4) no('a 16-bit quantization table');
          quant[bytes[p] & 15] = bytes.subarray(p + 1, p + 65);
        }
      } else if (marker === 0xc4) {
        for (let p = body; p < end;) {
          if (p + 17 > end) no('a truncated Huffman table');
          const bits = bytes.subarray(p + 1, p + 17);
          let n = 0;
          for (const b of bits) n += b;
          if (p + 17 + n > end) no('a truncated Huffman table');
          if ((bytes[p] >> 4) > 1) no(`Huffman table class ${bytes[p] >> 4}`);
          huff[bytes[p] >> 4][bytes[p] & 15] = decodeTable(bits, bytes.subarray(p + 17, p + 17 + n));
          p += 17 + n;
        }
      } else if (marker === 0xc0) {
        if (frame) no('a second frame');
        if (body + 6 > end || body + 6 + 3 * bytes[body + 5] > end) no('a truncated frame header');
        if (bytes[body] !== 8) no(`${bytes[body]}-bit samples`);
        this.frame = frame = { height: be16(body + 1), width: be16(body + 3), components: [] };
        for (let i = 0, p = body + 6; i < bytes[body + 5]; i++, p += 3) {
          frame.components.push({ id: bytes[p], h: bytes[p + 1] >> 4, v: bytes[p + 1] & 15, tq: bytes[p + 2] });
        }
        if (!frame.width || !frame.height || !frame.components.length) no('an empty frame');
        const odd = frame.components.find((c) => !(c.h >= 1 && c.h <= 4 && c.v >= 1 && c.v <= 4));
        if (odd) no(`component ${odd.id} has the sampling factors ${odd.h}x${odd.v}, not 1 to 4`);
      } else if (marker >= 0xc1 && marker <= 0xcf && marker !== 0xc8 && marker !== 0xcc) {
        no(`frame type SOF${marker - 0xc0}: only the baseline SOF0 is decoded`);
      } else if (marker === 0xdd) {
        if (body + 2 > end) no('a truncated DRI segment');
        if (be16(body)) no('a restart interval');
      } else if (marker === 0xda) {
        if (!frame) no('a scan before the frame');
        if (body + 1 > end) no('a truncated scan header');
        const n = bytes[body];
        if (body + 4 + 2 * n > end) no('a truncated scan header');
        if (n !== frame.components.length) no(`a scan of ${n} of the frame's ${frame.components.length} components`);
        for (let i = 0; i < n; i++) {
          const c = frame.components[i], p = body + 1 + 2 * i;
          if (bytes[p] !== c.id) no('the scan\'s components are not in the frame\'s order');
          c.dc = huff[0][bytes[p + 1] >> 4]; c.ac = huff[1][bytes[p + 1] & 15]; c.q = quant[c.tq];
          if (!c.dc || !c.ac || !c.q) no(`component ${c.id} names a table the headers do not give`);
        }
        if (bytes[body + 1 + 2 * n] !== 0 || bytes[body + 2 + 2 * n] !== 63 || bytes[body + 3 + 2 * n] !== 0) no('not a sequential scan');
        this.scan = scanOf(end, frame);
        return '';
      } else if (marker === 0xd9) no('EOI before a scan');
      this.at = end;
    }
  }
}

// The lab's encoder of a 4:2:2 baseline JPEG (T.81) with every coefficient, for the device that stands at the camera's
// JPEG codec (src/dev/imgpipe.mjs, its encode; docs/hle-gaps/4.3.md 4.3.62):
//   encodeJpeg(w, h, [y, cb, cr], { quant: [q0, q1], huff: Map }) -> Uint8Array, SOI to EOI
// y is w x h samples, cb and cr w / 2 x h; w a multiple of 16 and h of 8 (whole MCUs, no padding). quant: two tables of
// 64 in zigzag order (Y's, then Cb's and Cr's), every entry 1..255; huff: the tables by class << 4 | id, each [bits,
// vals] (as dhtTables gives them). The segments in the order of the firmware's own header maker (E143 0x50428ee6 op 0):
// DQT, DHT, SOF0, SOS
const FDCT_C = Float64Array.from({ length: 64 }, (_, i) => ((i >> 3) === 0 ? Math.SQRT1_2 : 1) * Math.cos(((2 * (i & 7) + 1) * (i >> 3) * Math.PI) / 16) / 2);
export function encodeJpeg(w, h, [ys, cbs, crs], { quant, huff }) {
  if (!(w > 0 && h > 0 && w < 65536 && h < 65536) || w % 16 || h % 8) throw new RangeError(`encodeJpeg: ${w} x ${h} is not whole 16 x 8 MCUs`);
  if (quant.length !== 2 || quant.some((q) => q.length !== 64 || [...q].some((v) => !(v >= 1 && v <= 255)))) throw new RangeError('encodeJpeg: a quantization table entry outside 1..255');
  const order = [0x00, 0x10, 0x01, 0x11], cw = w >> 1;
  const table = (tc) => {                        // symbol -> code and length, by the symbol
    if (!huff.has(tc)) throw new RangeError(`encodeJpeg: no Huffman table 0x${tc.toString(16)}`);
    const out = new Array(256).fill(null);
    for (const [sym, c] of codes(huff.get(tc))) out[sym] = c;
    return out;
  };
  const dc = [table(0x00), table(0x01)], ac = [table(0x10), table(0x11)];
  const bits = new Bits(), pred = [0, 0, 0], t = new Float64Array(64), z = new Int32Array(64);
  const symbol = (tab, sym) => { const c = tab[sym]; if (!c) throw new RangeError(`encodeJpeg: no code for the symbol 0x${sym.toString(16)}`); bits.put(c[0], c[1]); };
  const value = (v, size) => { if (size) bits.put(v < 0 ? v + (1 << size) - 1 : v, size); };
  const sizeOf = (v) => 32 - Math.clz32(Math.abs(v));
  const block = (s, pitch, o, comp) => {
    const k1 = comp ? 1 : 0, q = quant[k1];
    // A.3.3's forward DCT, rows then columns; each coefficient over its quantizer, rounded to nearest (A.3.4)
    for (let y = 0; y < 8; y++) for (let u = 0; u < 8; u++) {
      let a = 0;
      for (let x = 0; x < 8; x++) a += FDCT_C[8 * u + x] * (s[o + y * pitch + x] - 128);
      t[8 * y + u] = a;
    }
    for (let k = 0; k < 64; k++) {
      const n = NATURAL[k], u = n & 7, v = n >> 3;
      let a = 0;
      for (let y = 0; y < 8; y++) a += FDCT_C[8 * v + y] * t[8 * y + u];
      const r = Math.round(Math.abs(a) / q[k]);
      z[k] = a < 0 ? -(k ? Math.min(r, 1023) : r) : k ? Math.min(r, 1023) : r;
    }
    const diff = z[0] - pred[comp], size = sizeOf(diff);
    pred[comp] = z[0];
    symbol(dc[k1], size); value(diff, size);
    let run = 0;
    for (let k = 1; k < 64; k++) {
      if (z[k] === 0) { run += 1; continue; }
      for (; run > 15; run -= 16) symbol(ac[k1], 0xf0);
      const n = sizeOf(z[k]);
      symbol(ac[k1], run << 4 | n); value(z[k], n);
      run = 0;
    }
    if (run) symbol(ac[k1], 0);
  };
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 16) {
    block(ys, w, y * w + x, 0); block(ys, w, y * w + x + 8, 0);
    block(cbs, cw, y * cw + (x >> 1), 1); block(crs, cw, y * cw + (x >> 1), 2);
  }
  const head = [0xff, 0xd8,
    ...seg(0xdb, [0, ...quant[0], 1, ...quant[1]]),
    ...seg(0xc4, order.flatMap((tc) => [tc, ...huff.get(tc)[0], ...huff.get(tc)[1]])),
    ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x21, 0, 2, 0x11, 1, 3, 0x11, 1]),
    ...seg(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0])];
  const data = bits.flush(), out = new Uint8Array(head.length + data.length + 2);
  out.set(head); out.set(data, head.length); out.set([0xff, 0xd9], head.length + data.length);
  return out;
}

// The lab's encoder of a 4:2:2 baseline JPEG too large to hold as planes, every coefficient kept (a High Res Shot's
// file, src/lab/hiresfile.mjs; docs/hle-gaps/4.3.md 4.3.102), quantized by 8 as jpegOfFrame's:
//   jpegOfRows([w, h], next, dht) -> { bytes: SOI to EOI, no JFIF APP0; means: [y, cb, cr], each block's level;
//                                      columns, lines: the blocks of y (cb's and cr's columns are half) }
// next(y, cb, cr) puts the next row's samples (w, and half of w) into the arrays it is given, h times in order; the
// edges are repeated to whole MCUs. dht: a DHT segment as jpegOfFrame's, which must have a code for every run and size
// of a baseline JPEG; without it the DC tables are T.81 K.3's and both AC tables ROW_AC, a plain one of its own
export const ROW_AC = (() => {                          // the end of a block in 2 bits, its commonest values in 3 and 4, the rest in 9
  const all = [0xf0, ...Array.from({ length: 160 }, (_, i) => (i / 10 << 4) | (i % 10 + 1))], short = [0x01, 0x11, 0x02], rest = all.filter((v) => !short.includes(v));
  return [[0, 1, 1, 2, 0, 0, 0, 0, rest.length, 0, 0, 0, 0, 0, 0, 0], [0x00, ...short, ...rest]];
})();
const COS = Array.from({ length: 8 }, (_, k) => Math.cos(k * Math.PI / 16) / 2);
// A.3.3's forward DCT of 8 values of v, step apart from o on, in place, by its even and odd halves
export function fdct8(v, o, step) {
  const a0 = v[o], a1 = v[o + step], a2 = v[o + 2 * step], a3 = v[o + 3 * step], a4 = v[o + 4 * step], a5 = v[o + 5 * step], a6 = v[o + 6 * step], a7 = v[o + 7 * step];
  const s0 = a0 + a7, s1 = a1 + a6, s2 = a2 + a5, s3 = a3 + a4, d0 = a0 - a7, d1 = a1 - a6, d2 = a2 - a5, d3 = a3 - a4;
  const e0 = s0 + s3, e1 = s1 + s2, f0 = s0 - s3, f1 = s1 - s2;
  v[o] = COS[4] * (e0 + e1); v[o + 4 * step] = COS[4] * (e0 - e1);
  v[o + 2 * step] = COS[2] * f0 + COS[6] * f1; v[o + 6 * step] = COS[6] * f0 - COS[2] * f1;
  v[o + step] = COS[1] * d0 + COS[3] * d1 + COS[5] * d2 + COS[7] * d3;
  v[o + 3 * step] = COS[3] * d0 - COS[7] * d1 - COS[1] * d2 - COS[5] * d3;
  v[o + 5 * step] = COS[5] * d0 - COS[1] * d1 + COS[7] * d2 + COS[3] * d3;
  v[o + 7 * step] = COS[7] * d0 - COS[5] * d1 + COS[3] * d2 - COS[1] * d3;
}
const nearest = (v) => (v < 0 ? -Math.floor(0.5 - v) : Math.floor(v + 0.5));     // (A.3.4: a half away from 0)
export function jpegOfRows([w, h], next, dhtSegment = null) {
  if (!(w > 0 && h > 0 && w < 65536 && h < 65536)) throw new RangeError(`jpegOfRows: ${w} x ${h}`);
  const own = new Map([[0x00, DC_LUMA], [0x01, DC_CHROMA], [0x10, ROW_AC], [0x11, ROW_AC]]), tables = dhtSegment ? dhtTables(dhtSegment) : own;
  const table = (tc) => {                        // symbol -> its code and its length
    const c = codes(tables.get(tc) ?? [[], []]), of = [new Uint16Array(256), new Uint8Array(256)];
    for (const [v, [code, len]] of c) { of[0][v] = code; of[1][v] = len; }
    const need = tc >> 4 ? ROW_AC[1] : DC_LUMA[1], none = need.filter((v) => !of[1][v]);
    if (none.length) throw new RangeError(`jpegOfRows: the Huffman table 0x${tc.toString(16)} has no code for ${none.length} symbols, 0x${none[0].toString(16)} the first`);
    return of;
  };
  const dc = [table(0x00), table(0x01)], ac = [table(0x10), table(0x11)];
  const W = Math.ceil(w / 16) * 16, cw = (w + 1) >> 1, columns = W / 8, lines = Math.ceil(h / 8);
  const pitch = [W, W / 2, W / 2], full = [w, cw, cw], planes = pitch.map((n) => new Uint8Array(8 * n)), means = [columns, columns / 2, columns / 2].map((n) => new Uint8Array(n * lines));
  let out = new Uint8Array(1 << 20), at = 0, acc = 0, n = 0;
  const put = (v, len) => {
    acc = acc << len | v; n += len;
    while (n >= 8) { n -= 8; const b = acc >>> n & 0xff; out[at++] = b; if (b === 0xff) out[at++] = 0; }
    acc &= (1 << n) - 1;
  };
  const pred = [0, 0, 0], t = new Float64Array(64), z = new Int32Array(64);
  const block = (comp, x, bx, by) => {
    const s = planes[comp], p = pitch[comp], first = s[x], k1 = comp ? 1 : 0;
    let flat = true;
    for (let y = 0, i = 0; y < 8; y++) for (let k = x + y * p, e = k + 8; k < e; k++) { const v = s[k]; if (v !== first) flat = false; t[i++] = v - 128; }
    let last = 0, level = first - 128;
    if (!flat) {
      for (let y = 0; y < 64; y += 8) fdct8(t, y, 1);
      for (let c = 0; c < 8; c++) fdct8(t, c, 8);
      level = nearest(t[0] / Q);
      for (let k = 1; k < 64; k++) if ((z[k] = nearest(t[NATURAL[k]] / Q)) !== 0) last = k;
    }
    means[comp][by * (pitch[comp] >> 3) + bx] = level < -128 ? 0 : level > 127 ? 255 : level + 128;
    const diff = level - pred[comp], size = 32 - Math.clz32(Math.abs(diff)), [dcode, dlen] = dc[k1], [code, len] = ac[k1];
    pred[comp] = level;
    put(dcode[size], dlen[size]);
    if (size) put(diff < 0 ? diff + (1 << size) - 1 : diff, size);
    let run = 0;
    for (let k = 1; k <= last; k++) {
      const v = z[k];
      if (v === 0) { run += 1; continue; }
      for (; run > 15; run -= 16) put(code[0xf0], len[0xf0]);
      const m = 32 - Math.clz32(Math.abs(v)), sym = run << 4 | m;
      put(code[sym], len[sym]); put(v < 0 ? v + (1 << m) - 1 : v, m);
      run = 0;
    }
    if (last < 63) put(code[0], len[0]);
  };
  const row = (y) => planes.map((s, c) => s.subarray(y * pitch[c], (y + 1) * pitch[c]));
  for (let by = 0, y = 0; by < lines; by++) {
    for (let k = 0; k < 8; k++, y++) {
      const to = row(k);
      if (y < h) { next(...to); to.forEach((r, c) => r.fill(r[full[c] - 1], full[c])); }
      else row(k - 1).forEach((r, c) => to[c].set(r));
    }
    // (a coefficient takes 16 + 10 bits at most, and a byte 0xff another one)
    if (out.length < at + columns * 2 * 64 * 8) { const more = new Uint8Array(2 * out.length + columns * 2 * 64 * 8); more.set(out.subarray(0, at)); out = more; }
    for (let x = 0; x < W; x += 16) { block(0, x, x >> 3, by); block(0, x + 8, (x >> 3) + 1, by); block(1, x >> 1, x >> 4, by); block(2, x >> 1, x >> 4, by); }
  }
  if (n) put((1 << (8 - n)) - 1, 8 - n);
  const head = [0xff, 0xd8, ...seg(0xdb, [0, ...new Array(64).fill(Q)]), ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x21, 0, 2, 0x11, 0, 3, 0x11, 0]),
    ...(dhtSegment ?? [...own].flatMap(([tc, v]) => dht(tc >> 4, tc & 15, v))), ...seg(0xda, [3, 1, 0x00, 2, 0x11, 3, 0x11, 0, 63, 0])];
  const bytes = new Uint8Array(head.length + at + 2);
  bytes.set(head); bytes.set(out.subarray(0, at), head.length); bytes.set([0xff, 0xd9], head.length + at);
  return { bytes, means, columns, lines };
}

// The scan's data from start on: a function of all the bytes given so far that decodes on from the block it stopped at,
// and returns the picture, or what the data ends before
function scanOf(start, frame) {
  let bytes = null, p = start, acc = 0, left = 0;
  const bit = () => {
    if (left === 0) {
      if (p >= bytes.length) throw SHORT;
      acc = bytes[p++];
      if (acc === 0xff) {
        if (p >= bytes.length) throw SHORT;      // a cut between 0xff and its stuffed 0
        if (bytes[p] !== 0) no(`marker 0x${bytes[p].toString(16)} inside the entropy data at ${p - 1}`);
        p += 1;
      }
      left = 8;
    }
    left -= 1;
    return (acc >> left) & 1;
  };
  const symbol = (t) => {
    let code = 0;
    for (let len = 1; len <= 16; len++) {
      code = (code << 1) | bit();
      if (code <= t.max[len]) return t.vals[t.first[len] + code - t.min[len]];
    }
    return no('a code no Huffman table holds');
  };
  const value = (size) => {                      // F.2.2.1's RECEIVE and EXTEND
    if (!size) return 0;
    let v = 0;
    for (let i = 0; i < size; i++) v = (v << 1) | bit();
    return v < (1 << (size - 1)) ? v - (1 << size) + 1 : v;
  };
  const hmax = Math.max(...frame.components.map((c) => c.h)), vmax = Math.max(...frame.components.map((c) => c.v));
  // the MCU: each component's h x v blocks, or one block where the scan has one component, whatever its factors are
  // (A.2.2: such a scan is not interleaved)
  const alone = frame.components.length === 1, mh = alone ? 1 : hmax, mv = alone ? 1 : vmax;
  const cols = Math.ceil(frame.width / (8 * mh)), rows = Math.ceil(frame.height / (8 * mv));
  for (const c of frame.components) {
    c.width = Math.ceil((frame.width * c.h) / hmax); c.height = Math.ceil((frame.height * c.v) / vmax);
    c.bh = alone ? 1 : c.h; c.bv = alone ? 1 : c.v;
    c.pitch = cols * c.bh * 8; c.plane = null; c.pred = 0;
  }
  // the MCU's blocks in order: [component, column, row]
  const mcu = frame.components.flatMap((c) => Array.from({ length: c.bh * c.bv }, (_, i) => [c, i % c.bh, Math.floor(i / c.bh)]));
  const block = new Float64Array(64), t = new Float64Array(8);
  const decode = (c, column, row) => {
    c.pred += value(symbol(c.dc));
    let last = 0;                                // the highest zigzag index that holds a coefficient
    for (let k = 1; k < 64; k++) {
      const rs = symbol(c.ac), run = rs >> 4, size = rs & 15;
      if (!size) { if (run !== 15) break; k += 15; continue; }
      k += run;
      if (k > 63) no('a run past the block\'s end');
      if (!last) block.fill(0);
      block[NATURAL[k]] = value(size) * c.q[k];
      last = k;
    }
    const o = row * 8 * c.pitch + column * 8, dc = c.pred * c.q[0];
    if (!last) {                                 // the DC coefficient alone: every sample its level
      const s = u8(Math.round(dc / 8 + 128));
      for (let y = 0; y < 8; y++) c.plane.fill(s, o + y * c.pitch, o + y * c.pitch + 8);
      return;
    }
    block[0] = dc;
    for (let y = 0; y < 8; y++) idct8(block, 8 * y, 1, t);
    for (let x = 0; x < 8; x++) idct8(block, x, 8, t);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) c.plane[o + y * c.pitch + x] = u8(Math.round(block[8 * y + x] + 128));
  };
  let my = 0, mx = 0, n = 0;                     // the next block: its MCU and its place there
  // a block takes two codes, so two bits at least: until the data could hold them all, nothing is read, and a damaged
  // size asks for no memory
  const least = start + Math.ceil((rows * cols * mcu.length) / 4);
  return (data) => {
    bytes = data;
    if (bytes.length < least) return 'the last block';
    for (const c of frame.components) c.plane ??= new Uint8Array(c.pitch * rows * c.bv * 8);
    for (; my < rows; my++, mx = 0) for (; mx < cols; mx++, n = 0) for (; n < mcu.length; n++) {
      const [c, bx, by] = mcu[n], from = p, bits = acc, some = left, pred = c.pred;
      try { decode(c, mx * c.bh + bx, my * c.bv + by); } catch (e) {
        if (e !== SHORT) throw e;
        p = from; acc = bits; left = some; c.pred = pred;
        return 'the last block';
      }
    }
    return ended();
  };
  function ended() {
    // the bytes the scan's last bits came from, then EOI (a fill byte or two before it is passed over)
    while (p < bytes.length && bytes[p] === 0xff && bytes[p + 1] === 0xff) p += 1;
    if (p + 2 > bytes.length) return 'EOI';
    if (bytes[p] !== 0xff || bytes[p + 1] !== 0xd9) no(`no EOI after the last block (at ${p})`);
    return { width: frame.width, height: frame.height, bytes: p + 2,
      components: frame.components.map((c) => {
        const samples = new Uint8Array(c.width * c.height);
        for (let y = 0; y < c.height; y++) samples.set(c.plane.subarray(y * c.pitch, y * c.pitch + c.width), y * c.width);
        return { id: c.id, h: c.h, v: c.v, width: c.width, height: c.height, samples };
      }) };
  }
}
