// The RAW codec's stream (src/dev/ciccodec.mjs; docs/hle-gaps/4.3.md 4.3.91):
//   ciccodecUnits  (firmware-free) three strips written out by hand from the stream's rules (the header, the bits of a
//                  flat row, the escape, the filling with 1 bits); round trips of a flat, a noisy and a stepped frame,
//                  12 and 14 bits. Refused by name: each of the 14 parameters changed, another depth, a pixel past the
//                  depth, a header, an end or a tail that is not the encoder's. Controls: one changed pixel changes the
//                  strip, one flipped bit does not decode to the frame
//   cameraFile     (--file PATH..., the user's own camera .ORF: none is in the repository) the strip decoded and
//                  encoded again is the file's, byte for byte. Control: with one pixel changed it is not
//   node emu/test/test_ciccodec.mjs [--file PATH...]
import { CicError, PACK12, PARAMS, decode, encode, packRow, paramsOf, unpackRow } from '../src/dev/ciccodec.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join(' ');
const stopped = (f) => { try { f(); return null; } catch (e) { if (e instanceof CicError) return e.message; throw e; } };
// a fixed sequence of 32-bit numbers
const noise = (seed) => () => { seed = Math.imul(seed ^ seed >>> 15, 0x2C1B3C6D) + 0x9E3779B9 | 0; return (seed ^ seed >>> 13) >>> 0; };

export function ciccodecUnits() {
  const t = tester(), { ok } = t, P = paramsOf(12);
  const code = (px, width, height, depth = 12) => encode(Uint16Array.from(px), { width, height, depth }, paramsOf(depth));
  // by hand. A pixel equal to its prediction is s 0, lo 00, q 0 (a 1) and k zeros: k 4 at a row's start, 2 from the
  // context's fourth pixel on
  const HEAD = '00 00 00 00 01 00 00';
  const flat = code(new Array(10).fill(0), 10, 1);
  ok(hex(flat) === `${HEAD} 10 10 10 10 10 10 10 41 04`, `a flat row, the header and no filling: ${hex(flat)}`);
  const fill = code(new Array(8).fill(0), 8, 1);
  ok(hex(fill) === `${HEAD} 10 10 10 10 10 10 10 4f`, `60 bits filled with 1 bits: ${hex(fill)}`);
  // 4095 on the prediction 0: d 1023, m 1023 = 63 << 4 | 15: 0 11, twelve 0, 63 in 11 bits, 1, 1111; then a 0 pixel
  const esc = code([4095, 0], 2, 1);
  ok(hex(esc) === `${HEAD} 60 00 0f fe 21`, `the escape: ${hex(esc)}`);
  const h14 = code([0, 0], 2, 1, 14);
  ok(hex(h14) === '00 00 00 00 00 01 00 00 10 10', `14 bits: a header of six bytes: ${hex(h14)}`);

  const W = 60, H = 24, rnd = noise(7), frames = {
    flat: () => 2048, noise: () => rnd() & 0xFFF, 'low noise': (x, y) => 900 + 8 * x + 5 * y + (rnd() & 15), steps: (x, y) => ((x >> 2) + (y >> 1)) & 1 ? 4095 : 0,
  };
  const frame = { width: W, height: H, depth: 12 };
  for (const [name, f] of Object.entries(frames)) {
    const px = Uint16Array.from({ length: W * H }, (_, i) => f(i % W, Math.floor(i / W))), s = encode(px, frame, P);
    ok(same(decode(s, frame, P), px), `${name}: ${s.length} bytes decode to the frame`);
    if (name !== 'low noise') continue;
    ok(s.length < W * H * 1.5, `${name}: ${s.length} bytes for ${W * H * 1.5}`);
    const px2 = px.slice(); px2[W * 5 + 7] ^= 1;
    ok(!same(encode(px2, frame, P), s), '(control) one changed pixel changes the strip');
    const flip = s.slice(); flip[200] ^= 0x10;
    let got = null;
    stopped(() => { got = decode(flip, frame, P); });
    ok(got === null || !same(got, px), '(control) one flipped bit does not decode to the frame');
    for (const [k, v] of Object.entries(PARAMS)) {
      const q = { ...P, [k]: v + 1 }, a = stopped(() => encode(px, frame, q)), b = stopped(() => decode(s, frame, q));
      ok(a !== null && a === b && a.includes(`${k} ${v + 1} (known is ${v})`), `${k} changed: ${a}; ${b}`);
    }
    const stops = [['a byte less', s.subarray(0, s.length - 1), /it runs out after/], ['a byte more', Uint8Array.from([...s, 0xff]), /1 bytes behind its last pixel/],
      ['another header', Uint8Array.from([...s.subarray(0, 4), 2, ...s.subarray(5)]), /its header's byte 4 is 2/], ['no stream', s.subarray(0, 3), /less than its header/]];
    for (const [what, b, why] of stops) { const w = stopped(() => decode(b, frame, P)); ok(why.test(w ?? ''), `${what}: ${w}`); }
  }
  const noEnd = esc.slice(); noEnd[10] &= ~0x20;                                // (the escape's 1 bit: bit 26 of the stream)
  ok(/an escape no encoder makes at the pixel 0, 0/.test(stopped(() => decode(noEnd, { width: 2, height: 1, depth: 12 }, P)) ?? ''), 'an escape without its 1 bit is refused');
  const px14 = Uint16Array.from({ length: W * H }, () => rnd() & 0x3FFF), f14 = { ...frame, depth: 14 }, s14 = encode(px14, f14, paramsOf(14));
  ok(same(decode(s14, f14, paramsOf(14)), px14) && /RstLength 5 \(known is 6\) at 14 bits/.test(stopped(() => encode(px14, f14, P)) ?? ''), '14 bits: a round trip; RstLength 5 is refused');
  ok(/does not fit 12 bits/.test(stopped(() => code([4096, 0], 2, 1)) ?? '') && /a depth of 10 bits/.test(stopped(() => encode(new Uint16Array(2), { width: 2, height: 1, depth: 10 }, P)) ?? ''), 'a pixel of 13 bits and a depth of 10 are refused');
  // the packing: ten pixels in 16 bytes
  const data = new Uint8Array(32), row = Uint16Array.from({ length: 20 }, (_, i) => 0x123 + 0x111 * (i % 10)), back = new Uint16Array(20);
  packRow(row, 0, data, 0, 20); unpackRow(data, 0, back, 0, 20);
  ok(same(back, row) && hex(data.subarray(0, 6)) === '23 41 23 45 63 45' && data[15] === 0 && data[PACK12.bytes] === 0x23, `the packing: ${hex(data.subarray(0, 16))}`);
  return t;
}

// A camera's .ORF: the first directory's size and strip (this file's own reader: the TIFF tags 0x100, 0x101, 0x111, 0x117)
export function cameraFile(b, name) {
  const t = tester(), { ok } = t, dv = new DataView(b.buffer, b.byteOffset, b.length), at = dv.getUint32(4, true), tag = {};
  for (let i = 0; i < dv.getUint16(at, true); i++) { const e = at + 2 + 12 * i; tag[dv.getUint16(e, true)] = dv.getUint16(e + 2, true) === 3 ? dv.getUint16(e + 8, true) : dv.getUint32(e + 8, true); }
  const s = b.subarray(tag[0x111], tag[0x111] + tag[0x117]), depth = s[4] === 1 ? 12 : 14, frame = { width: tag[0x100], height: tag[0x101], depth };
  const what = `${name}: ${frame.width} x ${frame.height}, ${depth} bits, ${s.length} bytes`;
  let px = null, e = null;
  const why = stopped(() => { px = decode(s, frame, paramsOf(depth)); e = encode(px, frame, paramsOf(depth)); });
  const eq = (x) => x !== null && Buffer.compare(x, s) === 0;
  ok(eq(e), `${what}: ${why ?? `encoded again ${e.length} bytes, not the file's`}`);
  if (px) { px[frame.width * 9 + 9] ^= 1; ok(!eq(encode(px, frame, paramsOf(depth))), `${what}: (control) with one pixel changed it is the file's too`); }
  console.log(what);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rs = [['the RAW codec\'s stream', ciccodecUnits()]], at = process.argv.indexOf('--file');
  if (at > 0) {
    const { readFileSync } = await import('node:fs');
    for (const p of process.argv.slice(at + 1)) rs.push([`the strip of ${p}`, cameraFile(readFileSync(p), p)]);
  }
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
