// An independent reader of a camera's .ORF, written from the format as the public decoders have it (TIFF 6.0 directories,
// Olympus' maker note, the 12-bit adaptive Rice code), not from the firmware nor from src/dev/ciccodec.mjs, to check the RAW
// files on the lab's card. It imports only refs/ (test_pure.mjs).
//   readOrf(bytes) -> {width, height, pixels: a Uint16Array of the sites, black: the four sites' levels in the pixels'
//                      own steps, rb: the gains of red and blue over green, crop: {x, y, w, h}}
//   decodeStrip(strip, width, height) -> its pixels
//   quadsOf(orf)   -> {w, h, r, g, b}: the cropped picture's quads of 2 x 2 RGGB sites as linear light, 0 at the black
//                      level, 1 at 4095, the gains on red and blue: a demosaic with no interpolation
// What it does not know it refuses with a ValueError.
import { ValueError } from './errors.mjs';

const SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];
const FULL = 4095;

// a directory at `off`, its offsets counted from `base`: a tag's values
function directory(b, off, base) {
  const dv = new DataView(b.buffer, b.byteOffset, b.length), at = new Map(), n = dv.getUint16(off, true);
  for (let i = 0; i < n; i++) {
    const e = off + 2 + 12 * i, type = dv.getUint16(e + 2, true), count = dv.getUint32(e + 4, true), size = SIZE[type];
    if (!size) throw new ValueError(`orf: a tag of type ${type}`);
    at.set(dv.getUint16(e, true), { type, count, at: size * count <= 4 ? e + 8 : base + dv.getUint32(e + 8, true) });
  }
  return (tag, want = 1) => {
    const v = at.get(tag);
    if (!v || v.count < want) throw new ValueError(`orf: the tag 0x${tag.toString(16)} is ${v ? `${v.count} values` : 'missing'}, want ${want}`);
    return Array.from({ length: want }, (_, i) => SIZE[v.type] === 2 ? dv.getUint16(v.at + 2 * i, true) : SIZE[v.type] === 4 ? dv.getUint32(v.at + 4 * i, true) : b[v.at + i]);
  };
}

// The strip: seven bytes of header, then for each site, by its row and column's colour, a difference from a neighbour of
// the same colour two sites away. Three adaptive numbers for each of a row's two colours choose the length of its low part
export function decodeStrip(b, width, height) {
  const px = new Uint16Array(width * height);
  let at = 7, hold = 0, held = 0;
  const bits = (n) => {
    while (held < n) { hold = (hold << 8 | (b[at++] ?? 0)) >>> 0; held += 8; if (at > b.length + 4) throw new ValueError('orf: the strip ends early'); }
    held -= n;
    const v = hold >>> held & (1 << n) - 1;
    hold &= (1 << held) - 1;
    return v;
  };
  for (let y = 0; y < height; y++) {
    const state = [[0, 0, 0], [0, 0, 0]];
    for (let x = 0; x < width; x++) {
      const s = state[x & 1], more = s[2] < 3 ? 2 : 0;
      let low = 2 + more;
      while ((s[0] & 0xFFFF) >> low + more) low++;
      const sign = bits(1), two = bits(2);
      let high = 0;
      while (high < 12 && !bits(1)) high++;
      if (high === 12) high = bits(16 - low) >> 1;
      s[0] = high << low | bits(low);
      const diff = (sign ? ~s[0] : s[0]) + s[1];
      s[1] = diff * 3 + s[1] >> 5;
      s[2] = s[0] > 16 ? 0 : s[2] + 1;
      const p = y * width + x, w = x > 1 ? px[p - 2] : 0, n = y > 1 ? px[p - 2 * width] : 0;
      let from = x > 1 ? w : n;
      if (x > 1 && y > 1) {
        const nw = px[p - 2 * width - 2], dw = Math.abs(w - nw), dn = Math.abs(n - nw);
        if ((w < nw && nw < n) || (n < nw && nw < w)) from = dw > 32 || dn > 32 ? w + n - nw : w + n >> 1;
        else from = dw > dn ? w : n;
      }
      const v = from + (diff * 4 | two);
      if (v < 0 || v > FULL) throw new ValueError(`orf: the site ${x}, ${y} decodes to ${v}`);
      px[p] = v;
    }
  }
  return px;
}

export function readOrf(b) {
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'IIRO') throw new ValueError('orf: no IIRO at the start');
  const dv = new DataView(b.buffer, b.byteOffset, b.length), i0 = directory(b, dv.getUint32(4, true), 0), exif = directory(b, i0(0x8769)[0], 0);
  // the maker note, whose offsets count from its own start; its image-processing directory
  const e = i0(0x8769)[0], n = dv.getUint16(e, true);
  exif(0x927C, 4);
  let note = 0;
  for (let i = 0; i < n; i++) if (dv.getUint16(e + 2 + 12 * i, true) === 0x927C) note = dv.getUint32(e + 2 + 12 * i + 8, true);
  const ip = directory(b, note + directory(b, note + 16, note)(0x2040)[0], note);
  const [width] = i0(0x100), [height] = i0(0x101), [from] = i0(0x111), [size] = i0(0x117);
  if (ip(0x620)[0] !== 3) throw new ValueError(`orf: the form ${ip(0x620)[0]} of the strip, want 3 (compressed)`);
  const pixels = decodeStrip(b.subarray(from, from + size), width, height), [r, bl, g] = ip(0x100, 3);
  return { width, height, pixels, black: ip(0x600, 4), rb: [r / g, bl / g], crop: { x: ip(0x612)[0], y: ip(0x613)[0], w: ip(0x614)[0], h: ip(0x615)[0] } };
}

export function quadsOf({ width, pixels, black, rb, crop }) {
  const w = crop.w >> 1, h = crop.h >> 1, [r, g, b] = [0, 1, 2].map(() => new Float32Array(w * h));
  if (crop.x & 1 || crop.y & 1) throw new ValueError(`orf: the crop starts at ${crop.x}, ${crop.y}`);
  const light = (p, s) => (pixels[p] - black[s]) / (FULL - black[s]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (crop.y + 2 * y) * width + crop.x + 2 * x, o = y * w + x;
    r[o] = light(p, 0) * rb[0]; g[o] = (light(p + 1, 1) + light(p + width, 2)) / 2; b[o] = light(p + width + 1, 3) * rb[1];
  }
  return { w, h, r, g, b };
}
