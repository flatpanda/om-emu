// The RAW codec's stream ("CIC", src/dev/cic.mjs S-CIC; docs/hle-gaps/4.3.md 4.3.91): Olympus' lossless adaptive Rice
// code of a Bayer frame, the strip of a compressed .ORF. The firmware has no software coder to read it from; the driver
// writes its 14 parameters (E143 0x510170da..0x51017110, D). What is here is the published algorithm of the public
// decoders with those parameters, held to camera files: the strips of an OM-1, an OM-1 Mark II (12 and 14 bits) and an
// OM-3 decode and encode again byte for byte (X, test/test_ciccodec.mjs --file).
//
//   the strip   RstLength bytes holding 1, the high byte first, two 0 bytes, one bit stream (high bit first) of all rows
//               from the top, not aligned at a row's end; the last byte filled with 1 bits
//   a row       two contexts {mag, bias, run}, one for the even and one for the odd columns, 0 at the row's start
//   a pixel     (T, K) = (ThKparaSm, KparaSm) where run >= ThRunSm, else (ThKparaRo, KparaRo);
//               k = min(K + max(bits(mag) - T, -1) + 1, KparaMax), bits(v) the length of v in binary. In the stream: a
//               sign s, two low bits lo, q zeros and a 1, k bits low; from q = MaxPrefix on MaxPrefix zeros, q in 15 - k
//               bits, a 1 and the k bits. m = q << k | low, d = (s ? ~m : m) + bias, the pixel is the prediction +
//               (d << 2 | lo). Then bias = (3 d + bias) >> RestCut, run = m > 1 << ThDiff ? 0 : run + 1, mag = m
//   prediction  of the same colour, W two columns to the left, N two rows up, NW both: ImaginVal in the first two columns
//               of the first two rows, W in their others, N in the first two columns of the other rows; elsewhere, with
//               NW strictly between W and N, W + N - NW where |W - NW| or |N - NW| is above 1 << ThPred, else
//               (W + N) >> 1; with NW outside, W where |W - NW| > |N - NW|, else N
// Every other parameter value is refused by name: no camera file at hand has one, and the USB RAW edit takes them from
// the user's file (0x5086d861, D). So is a stream the encoder cannot have made.

// The driver's parameters, by the firmware's own names (its dump 0x51a1463f, D)
export const PARAMS = { SepBitNum: 0, ThPred: 5, ImaginVal: 0, Equation: 2, RestCut: 5, ThDiff: 4, ThRunSm: 3, KparaSm: 2, ThKparaSm: 3, KparaRo: 4, ThKparaRo: 7, KparaMax: 15, MaxPrefix: 12, RstLength: 5 };
// RstLength by the depth: 5 (E143 0x510170da..0x51017110), 6 at 14 bits (E146, E147, D; X, a camera file)
const RST = { 12: 5, 14: 6 };
export const paramsOf = (depth) => ({ ...PARAMS, RstLength: RST[depth] });
const { ThPred, ImaginVal, RestCut, ThDiff, ThRunSm, KparaSm, ThKparaSm, KparaRo, ThKparaRo, KparaMax, MaxPrefix } = PARAMS;

export class CicError extends Error {}

// why a coding is refused, or null
export function refusal({ width, height, depth }, params) {
  if (!Object.hasOwn(RST, depth)) return `a depth of ${depth} bits, known are ${Object.keys(RST).join(' and ')}`;
  if (!(width >= 2 && height >= 1 && width % 2 === 0)) return `a frame of ${width} x ${height}`;
  const bad = Object.entries(paramsOf(depth)).filter(([k, v]) => params[k] !== v);
  return bad.length ? `${bad.map(([k, v]) => `${k} ${params[k]} (known is ${v})`).join(', ')} at ${depth} bits` : null;
}
const check = (frame, params) => { const why = refusal(frame, params); if (why) throw new CicError(`the RAW codec: ${why}`); };

const kOf = (mag, run) => {
  const sm = run >= ThRunSm, over = 32 - Math.clz32(mag) - (sm ? ThKparaSm : ThKparaRo);
  return Math.min((sm ? KparaSm : KparaRo) + (over < -1 ? -1 : over) + 1, KparaMax);
};
// the prediction of pixel i, column x of row y, in rows of w pixels
function predict(px, i, x, y, w) {
  if (y < 2) return x < 2 ? ImaginVal : px[i - 2];
  const N = px[i - 2 * w];
  if (x < 2) return N;
  const W = px[i - 2], NW = px[i - 2 * w - 2], a = Math.abs(W - NW), b = Math.abs(N - NW);
  if ((W < NW && NW < N) || (N < NW && NW < W)) return a > 1 << ThPred || b > 1 << ThPred ? W + N - NW : (W + N) >> 1;
  return a > b ? W : N;
}

// The strip of a frame {width, height, depth} of 16-bit pixels, row after row
export function encode(px, frame, params) {
  check(frame, params);
  const { width: w, height: h, depth } = frame, top = 1 << depth;
  if (px.length !== w * h) throw new CicError(`the RAW codec: ${px.length} pixels for ${w} x ${h}`);
  let out = new Uint8Array(1024 + (w * h * depth >> 3)), n = params.RstLength + 2, acc = 0, have = 0;
  out[params.RstLength - 1] = 1;
  const put = (v, bits) => {                                  // bits <= 16
    acc = (acc << bits | v) & 0xFFFFFF; have += bits;
    while (have >= 8) { have -= 8; out[n++] = acc >>> have; }
  };
  const mag = [0, 0], bias = [0, 0], run = [0, 0];
  for (let y = 0, i = 0; y < h; y++) {
    if (out.length - n < w * 8) { const b = new Uint8Array(out.length * 2 + w * 8); b.set(out); out = b; }   // (a pixel takes 31 bits at most)
    mag.fill(0); bias.fill(0); run.fill(0);
    for (let x = 0; x < w; x++, i++) {
      const v = px[i], c = x & 1;
      if (v >= top) throw new CicError(`the RAW codec: the pixel ${v} at ${x}, ${y} does not fit ${depth} bits`);
      const e = v - predict(px, i, x, y, w), t = (e >> 2) - bias[c], s = t < 0 ? 1 : 0, m = s ? ~t : t, k = kOf(mag[c], run[c]), q = m >> k;
      put(s << 2 | (e & 3), 3);
      if (q < MaxPrefix) put(1, q + 1);
      else {
        if (q >> 15 - k) throw new CicError(`the RAW codec: the residual ${e} at ${x}, ${y} does not fit the escape`);
        put(0, MaxPrefix); put(q, 15 - k); put(1, 1);
      }
      put(m & (1 << k) - 1, k);
      const d = e >> 2;
      bias[c] = (3 * d + bias[c]) >> RestCut;
      run[c] = m > 1 << ThDiff ? 0 : run[c] + 1;
      mag[c] = m;
    }
  }
  if (have) put((1 << 8 - have) - 1, 8 - have);
  return out.slice(0, n);
}

// The frame's 16-bit pixels from its strip
export function decode(strip, frame, params) {
  check(frame, params);
  const { width: w, height: h, depth } = frame, top = 1 << depth, head = params.RstLength + 2, px = new Uint16Array(w * h);
  const bad = (what) => { throw new CicError(`the RAW codec's stream: ${what}`); };
  if (strip.length < head) bad(`${strip.length} bytes, less than its header`);
  for (let i = 0; i < head; i++) if (strip[i] !== (i === params.RstLength - 1 ? 1 : 0)) bad(`its header's byte ${i} is ${strip[i]}`);
  let n = head, acc = 0, have = 0, x = 0, y = 0;
  const get = (bits) => {                                     // bits <= 16
    while (have < bits) {
      if (n >= strip.length) bad(`it runs out after ${strip.length} bytes, at the pixel ${x}, ${y} of ${w} x ${h}`);
      acc = (acc << 8 | strip[n++]) & 0xFFFFFF; have += 8;
    }
    have -= bits;
    return acc >>> have & (1 << bits) - 1;
  };
  const mag = [0, 0], bias = [0, 0], run = [0, 0];
  for (let i = 0; y < h; y++) {
    mag.fill(0); bias.fill(0); run.fill(0);
    for (x = 0; x < w; x++, i++) {
      const c = x & 1, k = kOf(mag[c], run[c]), sl = get(3);
      let q = 0;
      while (q < MaxPrefix && !get(1)) q++;
      if (q === MaxPrefix) {
        q = get(15 - k);
        if (!get(1) || q < MaxPrefix) bad(`an escape no encoder makes at the pixel ${x}, ${y}`);
      }
      const m = q << k | get(k), d = (sl & 4 ? ~m : m) + bias[c], v = predict(px, i, x, y, w) + (d << 2 | sl & 3);
      if (v < 0 || v >= top) bad(`the pixel ${v} at ${x}, ${y} is outside ${depth} bits`);
      px[i] = v;
      bias[c] = (3 * d + bias[c]) >> RestCut;
      run[c] = m > 1 << ThDiff ? 0 : run[c] + 1;
      mag[c] = m;
    }
  }
  if (n !== strip.length) bad(`${strip.length - n} bytes behind its last pixel's`);
  return px;
}

// The packed frame in memory at 12 bits: ten pixels in 16 bytes, five pairs of three bytes and a 0 byte (the 16 bytes by
// the driver's unit, 20 pixels in 32 bytes, 0x5101729e..0x510172bc, D; the order inside them A-RAWFRAME-1's, I)
export const PACK12 = { pixels: 10, bytes: 16 };
// a row of width pixels (a multiple of 10) from data[at], to px[to]
export function unpackRow(data, at, px, to, width) {
  for (let x = 0; x < width; x += PACK12.pixels, at += PACK12.bytes) {
    for (let q = at; q < at + 15; q += 3) { px[to++] = data[q] | (data[q + 1] & 0xF) << 8; px[to++] = data[q + 1] >> 4 | data[q + 2] << 4; }
  }
}
export function packRow(px, from, data, at, width) {
  for (let x = 0; x < width; x += PACK12.pixels, at += PACK12.bytes) {
    for (let q = at; q < at + 15; q += 3) { const a = px[from++], b = px[from++]; data[q] = a; data[q + 1] = a >> 8 | (b & 0xF) << 4; data[q + 2] = b >> 4; }
    data[at + 15] = 0;
  }
}
// The same at 14 bits: nine pixels in 16 bytes, two bits unused (the unit's 18 pixels in 32 bytes, E146 0x51021063, D;
// nine a 16-byte line by REC's own division 128 / 14, E146 0x5052eb08..0x5052eb0d, D), from bit 0 on, the first pixel
// lowest.
//   A-RAWFRAME-2 (I) that order: the 12-bit frame's (A-RAWFRAME-1) with nine for ten, and what the image engine of the
//                body before takes as its format of nine a line, as atx measured it on a camera (fenykl/tables.mjs
//                LOAD_FORMATS 9). Who writes and who reads such a frame are the DSP and this unit, both the lab's: no CPU
//                code unpacks one, and no file shows the order (docs/hle-gaps/4.3.md 4.3.118)
export const PACK14 = { pixels: 9, bytes: 16 };
export function unpackRow14(data, at, px, to, width) {
  for (let x = 0; x < width; at += PACK14.bytes) {
    for (let k = 0, o = at, acc = 0, have = 0; k < 9; k++, x++) {
      while (have < 14) { acc |= data[o++] << have; have += 8; }
      px[to++] = acc & 0x3FFF; acc >>>= 14; have -= 14;
    }
  }
}
export function packRow14(px, from, data, at, width) {
  for (let x = 0; x < width; at += PACK14.bytes) {
    let o = at, acc = 0, have = 0;
    for (let k = 0; k < 9; k++, x++) {
      acc |= px[from++] << have; have += 14;
      while (have >= 8) { data[o++] = acc; acc >>>= 8; have -= 8; }
    }
    data[o] = acc;
  }
}
// a frame's packing by its depth, of whole rows: {pixels and bytes of a line, unpack(data, px), pack(px, data)}
export const packing = (bits) => bits === 14
  ? { ...PACK14, unpack: (data, px) => unpackRow14(data, 0, px, 0, px.length), pack: (px, data) => packRow14(px, 0, data, 0, px.length) }
  : { ...PACK12, unpack: (data, px) => unpackRow(data, 0, px, 0, px.length), pack: (px, data) => packRow(px, 0, data, 0, px.length) };
export const rowBytes = ({ stride, bits = 12 }) => { const P = bits === 14 ? PACK14 : PACK12; return stride / P.pixels * P.bytes; };
