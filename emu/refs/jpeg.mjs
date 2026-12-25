// An independent decoder of baseline JPEG (ITU-T T.81: sequential DCT, Huffman, 8-bit samples), written from the
// standard's text, for checking the picture files on the lab's card (refs/fat.mjs reads them). It imports only refs/
// (test_pure.mjs). It returns each component's samples at its own resolution (no colour conversion, no upsampling):
// {width, height, components: [{id, h, v, width, height, samples}]}, and refuses with a ValueError what it does not
// decode (progressive, arithmetic, 12-bit, restart intervals, a height given after the scan) and what is no whole file:
// a table or component the headers do not give, data that ends before EOI, bytes left over after a scan.
import { ValueError } from './errors.mjs';

const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14,
  21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55,
  62, 63];

// Annex C: a table's codes, as a map from (length << 16 | code) to the symbol
function huffman(bits, vals) {
  const map = new Map();
  let code = 0, k = 0;
  for (let len = 1; len <= 16; len++) {
    for (let i = 0; i < bits[len - 1]; i++) map.set(len << 16 | code++, vals[k++]);
    code <<= 1;
  }
  return map;
}

// A.3.3's IDCT of one block (coefficients in natural order), level-shifted and clamped to 0..255
const COS = Float64Array.from({ length: 64 }, (_, i) => (i % 8 === 0 ? Math.SQRT1_2 : 1) * Math.cos((2 * (i >> 3) + 1) * (i % 8) * Math.PI / 16));
function idct(F) {
  const out = new Uint8Array(64), nz = [];
  for (let i = 0; i < 64; i++) if (F[i]) nz.push(i);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    let s = 0;
    for (const i of nz) s += F[i] * COS[x * 8 + (i & 7)] * COS[y * 8 + (i >> 3)];
    out[y * 8 + x] = Math.min(255, Math.max(0, Math.round(s / 4 + 128)));
  }
  return out;
}

export function decodeJpeg(bytes) {
  const u16 = (o) => bytes[o] << 8 | bytes[o + 1], no = (why) => { throw new ValueError(`decodeJpeg: ${why}`); };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) no('no SOI');
  const qt = [], dc = [], ac = [];
  let frame = null, o = 2;
  for (;;) {
    while (bytes[o] === 0xff && bytes[o + 1] === 0xff) o += 1;           // B.1.1.2: fill bytes before a marker
    const left = frame?.components.filter((c) => !c.samples) ?? [null];  // the components no scan has given yet
    const wanted = left.length ? 'a scan' : 'EOI';
    if (o + 2 > bytes.length) no(`the data ends before ${wanted}`);
    if (bytes[o] !== 0xff) no(`no marker at ${o}`);
    const m = bytes[o + 1];
    if (m === 0xd9) {
      if (left.length) no(frame?.components.some((c) => c.samples) ? `EOI before the scan of component ${left[0].id}` : 'EOI before a scan');
      return picture(frame);
    }
    if (o + 4 > bytes.length) no(`the data ends before ${wanted}`);
    const len = u16(o + 2), body = o + 4, end = o + 2 + len, name = `segment 0x${m.toString(16)} at ${o}`;
    // the length field counts itself, so below 2 the segment is corrupt (it would end inside its own head)
    if (len < 2) no(`${name} has length ${len}`);
    if (end > bytes.length) no(`the data ends inside ${name}`);
    const within = (p) => { if (p > end) no(`${name} is shorter than what it holds`); };
    if (m === 0xdb) {
      for (let p = body; p < end;) {
        const pq = bytes[p] >> 4, tq = bytes[p] & 15;
        if (pq) no('16-bit quantization table');
        within(p + 65);
        qt[tq] = Array.from(bytes.subarray(p + 1, p + 65)); p += 65;
      }
    } else if (m === 0xc4) {
      for (let p = body; p < end;) {
        within(p + 17);
        const tc = bytes[p] >> 4, th = bytes[p] & 15, bits = Array.from(bytes.subarray(p + 1, p + 17));
        const n = bits.reduce((a, b) => a + b, 0), vals = Array.from(bytes.subarray(p + 17, p + 17 + n));
        within(p + 17 + n);
        if (tc > 1) no(`Huffman table class ${tc}`);
        (tc === 0 ? dc : ac)[th] = huffman(bits, vals); p += 17 + n;
      }
    } else if (m === 0xc0) {
      if (frame) no('a second frame');
      within(body + 6); within(body + 6 + 3 * bytes[body + 5]);
      if (bytes[body] !== 8) no(`${bytes[body]}-bit samples`);
      const height = u16(body + 1), width = u16(body + 3), n = bytes[body + 5], components = [];
      for (let i = 0; i < n; i++) { const p = body + 6 + 3 * i; components.push({ id: bytes[p], h: bytes[p + 1] >> 4, v: bytes[p + 1] & 15, tq: bytes[p + 2] }); }
      if (!width || !height || !n) no(`a frame of ${width} x ${height}, ${n} components`);
      const odd = components.find((c) => !(c.h >= 1 && c.h <= 4 && c.v >= 1 && c.v <= 4));       // B.2.2
      if (odd) no(`component ${odd.id} has the sampling factors ${odd.h}x${odd.v}, not 1 to 4`);
      const hmax = Math.max(...components.map((c) => c.h)), vmax = Math.max(...components.map((c) => c.v));
      for (const c of components) { c.width = Math.ceil(width * c.h / hmax); c.height = Math.ceil(height * c.v / vmax); }
      frame = { width, height, components, mx: Math.ceil(width / (8 * hmax)), my: Math.ceil(height / (8 * vmax)) };
    } else if (m === 0xdd) {
      within(body + 2);
      if (u16(body)) no('restart intervals are not decoded here');
    } else if (m >= 0xc1 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      no(`SOF${m - 0xc0} is not baseline`);
    } else if (m === 0xda) {
      if (!frame) no('SOS before SOF');
      const ns = bytes[body], scomp = [];
      within(body + 1); within(body + 4 + 2 * ns);
      if (!ns) no('a scan of no component');
      for (let i = 0; i < ns; i++) {
        const p = body + 1 + 2 * i, c = frame.components.find((x) => x.id === bytes[p]), td = bytes[p + 1] >> 4, ta = bytes[p + 1] & 15;
        if (!c) no(`the scan's component ${bytes[p]} is not in the frame`);
        if (c.samples || scomp.some((x) => x.c === c)) no(`component ${c.id} is scanned twice`);
        if (!qt[c.tq] || !dc[td] || !ac[ta]) no(`component ${c.id} names a table the headers do not give (${!qt[c.tq] ? `quantization ${c.tq}` : !dc[td] ? `DC ${td}` : `AC ${ta}`})`);
        scomp.push({ c, q: qt[c.tq], dcT: dc[td], acT: ac[ta] });
      }
      if (bytes[body + 1 + 2 * ns] !== 0 || bytes[body + 2 + 2 * ns] !== 63 || bytes[body + 3 + 2 * ns] !== 0) no('not a sequential scan');
      o = scan(bytes, end, frame, scomp, no);
      continue;
    }
    o = end;
  }
}

// One scan's entropy data from start on into its components' samples; returns where the data ends (a marker's place)
function scan(bytes, start, frame, scomp, no) {
  let p = start, acc = 0, nbits = 0;
  const bit = () => {
    if (nbits === 0) {
      if (p >= bytes.length) no('the data ends inside a scan');
      acc = bytes[p++]; nbits = 8;
      if (acc === 0xff && bytes[p++] !== 0) no('the entropy data ends early');           // a marker, or the data's end
    }
    nbits -= 1;
    return (acc >> nbits) & 1;
  };
  const decode = (t) => {
    let code = 0;
    for (let len = 1; len <= 16; len++) { code = code << 1 | bit(); const s = t.get(len << 16 | code); if (s !== undefined) return s; }
    return no('no Huffman code');
  };
  const receive = (s) => { let v = 0; for (let i = 0; i < s; i++) v = v << 1 | bit(); return v; };
  const extend = (v, s) => (s && v < 1 << (s - 1) ? v - (1 << s) + 1 : v);
  // A.2.2: a scan of one component is not interleaved, whatever its sampling factors: its MCU is one block, in rows
  // over the component's own size. A.2.3: one of more goes by the frame's MCUs, h x v blocks of each component
  const alone = scomp.length === 1, [first] = scomp;
  const mx = alone ? Math.ceil(first.c.width / 8) : frame.mx, my = alone ? Math.ceil(first.c.height / 8) : frame.my;
  const per = alone ? 1 : scomp.reduce((n, { c }) => n + c.h * c.v, 0);
  // a block takes two codes, so two bits at least: a damaged size asks for no memory the data cannot fill
  if (mx * my * per > 4 * (bytes.length - start)) no('the entropy data ends early');
  for (const { c } of scomp) { c.bw = frame.mx * c.h * 8; c.samples = new Uint8Array(c.bw * frame.my * c.v * 8); c.pred = 0; }
  for (let y = 0; y < my; y++) for (let x = 0; x < mx; x++) {
    for (const { c, q, dcT, acT } of scomp) {
      const h = alone ? 1 : c.h, v = alone ? 1 : c.v;
      for (let by = 0; by < v; by++) for (let bx = 0; bx < h; bx++) {
        const F = new Float64Array(64);
        const t = decode(dcT);
        c.pred += extend(receive(t), t);
        F[0] = c.pred * q[0];
        for (let k = 1; k < 64;) {
          const rs = decode(acT), r = rs >> 4, s = rs & 15;
          if (s === 0) { if (r === 15) { k += 16; continue; } break; }
          k += r;
          if (k > 63) no('a run past the block\'s end');
          F[ZIGZAG[k]] = extend(receive(s), s) * q[k];
          k += 1;
        }
        const px = idct(F), ox = (x * h + bx) * 8, oy = (y * v + by) * 8;
        for (let i = 0; i < 8; i++) c.samples.set(px.subarray(i * 8, i * 8 + 8), (oy + i) * c.bw + ox);
      }
    }
  }
  return p;
}

// the components cut to their own sizes, out of whole MCUs
const picture = ({ width, height, components }) => ({ width, height,
  components: components.map((c) => {
    const s = new Uint8Array(c.width * c.height);
    for (let y = 0; y < c.height; y++) s.set(c.samples.subarray(y * c.bw, y * c.bw + c.width), y * c.width);
    return { id: c.id, h: c.h, v: c.v, width: c.width, height: c.height, samples: s };
  }) });
