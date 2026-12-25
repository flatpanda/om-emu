// The user's own picture files made ready for the running camera's card (the pages' Add pictures and their drop:
// web/ui.mjs; the files then go to POST /api/card/file). A JPEG the camera's playback shows goes as it is, behind the
// header of web/photo.mjs where it has none. Any other picture the browser reads (a PNG, a progressive or 4:4:4 JPEG, one
// with a restart interval, with Huffman tables of its own or of an odd size) is decoded by the browser, drawn on white at a size of whole
// MCUs and encoded here, and `converted` says why. Node-free; the browser's part is drawFile alone.
//   cardPicture(name, bytes, { modified, draw }) -> { bytes, date, width, height, converted (null or the reason) }
//     modified: the file's time in ms, its date where the picture has none; draw: async (fit) -> { width, height, rgba }
//     of the size fit(w, h) gives, or an error where the browser cannot read the file. An Error with the reason for the
//     user, the file's name before it, for a file that is no picture
import { cameraPhoto } from './photo.mjs';
import { encodeJpeg } from '../src/lab/jpeg.mjs';

// H: the larger side of a converted picture; the one file's bytes the lab takes (src/lab/player.mjs PUT_FILE_MAX)
export const SIDE_MAX = 4096, BYTES_MAX = 16 << 20;
const SIDE_MIN = 32;

// T.81 Annex K: the quantization tables K.1 and K.2, row by row as it prints them and put in zigzag order (Figure A.6),
// and the four Huffman tables K.3 to K.6, whose numbers of codes the camera's parse asks for (web/photo.mjs)
const ZIGZAG = Array.from({ length: 64 }, (_, i) => i).sort((a, b) => {
  const s = (a >> 3) + (a & 7), t = (b >> 3) + (b & 7);
  return s - t || (s & 1 ? a - b : b - a);
});
const K1 = [
  [16, 11, 10, 16, 24, 40, 51, 61], [12, 12, 14, 19, 26, 58, 60, 55], [14, 13, 16, 24, 40, 57, 69, 56],
  [14, 17, 22, 29, 51, 87, 80, 62], [18, 22, 37, 56, 68, 109, 103, 77], [24, 35, 55, 64, 81, 104, 113, 92],
  [49, 64, 78, 87, 103, 121, 120, 101], [72, 92, 95, 98, 112, 100, 103, 99]].flat();
const K2 = [[17, 18, 24, 47], [18, 21, 26, 66], [24, 26, 56, 99], [47, 66, 99, 99], [], [], [], []]
  .flatMap((r) => [...r, ...new Array(8 - r.length).fill(99)]);
// a Huffman table [the numbers of codes of 1 to 16 bits, the values] from its [value, length] pairs: the values in the
// order of their lengths, those of one length rising
const table = (codes) => [Array.from({ length: 16 }, (_, i) => codes.filter(([, n]) => n === i + 1).length),
  codes.sort(([a, m], [b, n]) => m - n || a - b).map(([v]) => v)];
const dc = (lengths) => table(lengths.map((n, v) => [v, n]));
// K.5 and K.6 as they print them, a code's length by run (a row) and size (from 1), those of 16 bits left out; the
// value is run << 4 | size; eob and zrl: the lengths of 0x00 and 0xF0
const ac = (eob, zrl, rows) => table([[0x00, eob], [0xF0, zrl],
  ...rows.flatMap((row, run) => Array.from({ length: 10 }, (_, i) => [run << 4 | i + 1, row[i] ?? 16]))]);
export const HUFF = new Map([
  [0x00, dc([2, 3, 3, 3, 3, 3, 4, 5, 6, 7, 8, 9])],
  [0x01, dc([2, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])],
  [0x10, ac(4, 11, [[2, 2, 3, 4, 5, 7, 8, 10], [4, 5, 7, 9, 11], [5, 8, 10, 12], [6, 9, 12], [6, 10], [7, 11], [7, 12],
    [8, 12], [9, 15], [9], [9], [10], [10], [11], [], []])],
  [0x11, ac(2, 10, [[2, 3, 4, 5, 5, 6, 7, 9, 10, 12], [4, 6, 8, 9, 11, 12], [5, 8, 10, 12, 15], [5, 8, 10, 12], [6, 9],
    [6, 10], [7, 11], [7, 11], [8], [9], [9], [9], [9], [11], [14], [15]])]]);
// the tables at a quality of 50 to 100, scaled as the IJG's library does
const quant = (q) => [K1, K2].map((t) =>
  ZIGZAG.map((i) => Math.min(255, Math.max(1, Math.floor((t[i] * (200 - 2 * q) + 50) / 100)))));

// The size a picture of w x h is converted at: its own, or with SIDE_MAX as its larger side, to whole MCUs of 16 x 8 (a
// side changes by half an MCU at most, but for a side below SIDE_MIN)
export function fitted(w, h) {
  const s = Math.min(1, SIDE_MAX / Math.max(w, h)), to = (n, m) => Math.max(SIDE_MIN, m * Math.round(n * s / m));
  return [to(w, 16), to(h, 8)];
}

// RGBA (opaque) as a 4:2:2 baseline JPEG: JFIF's YCbCr, a pair of pixels' mean for the chroma
export function jpegOfRgba(w, h, rgba, q = 92) {
  const y = new Uint8Array(w * h), cb = new Uint8Array(w * h / 2), cr = new Uint8Array(w * h / 2);
  for (let i = 0; i < w * h; i += 2) {
    const o = 4 * i, r0 = rgba[o], g0 = rgba[o + 1], b0 = rgba[o + 2], r1 = rgba[o + 4], g1 = rgba[o + 5], b1 = rgba[o + 6];
    y[i] = 0.299 * r0 + 0.587 * g0 + 0.114 * b0 + 0.5;
    y[i + 1] = 0.299 * r1 + 0.587 * g1 + 0.114 * b1 + 0.5;
    const r = (r0 + r1) / 2, g = (g0 + g1) / 2, b = (b0 + b1) / 2;
    cb[i >> 1] = Math.min(255, 128.5 - 0.168736 * r - 0.331264 * g + 0.5 * b);
    cr[i >> 1] = Math.min(255, 128.5 + 0.5 * r - 0.418688 * g - 0.081312 * b);
  }
  return encodeJpeg(w, h, [y, cb, cr], { quant: quant(q), huff: HUFF });
}

const DATE = /^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/;
const okDate = (d) => (d && DATE.test(d) && d >= '1980' && d < '2108' ? d : null);        // what a FAT entry can hold
// The date a JPEG's Exif header has for the picture (DateTimeOriginal, else DateTime), or null: no header, no date, or
// a header that does not hold together
export function exifDate(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let at = 2; at + 4 <= b.length && b[at] === 0xff && b[at + 1] !== 0xda; at += b[at + 1] === 0xff ? 1 : 2 + (b[at + 2] << 8 | b[at + 3])) {    // (a fill byte before a marker: T.81 B.1.1.2)
    if (b[at + 1] !== 0xe1 || String.fromCharCode(...b.subarray(at + 4, at + 8)) !== 'Exif') continue;
    try {
      const v = new DataView(b.buffer, b.byteOffset + at + 10, Math.max(0, Math.min((b[at + 2] << 8 | b[at + 3]) - 8, b.length - at - 10)));
      const le = v.getUint16(0) === 0x4949;
      const entries = (ifd) => new Map(Array.from({ length: v.getUint16(ifd, le) }, (_, i) => [v.getUint16(ifd + 2 + 12 * i, le), ifd + 2 + 12 * i]));
      const text = (e) => (e === undefined || v.getUint32(e + 4, le) < 19 ? null : String.fromCharCode(...Array.from({ length: 19 }, (_, i) => v.getUint8(v.getUint32(e + 8, le) + i))));
      const ifd0 = entries(v.getUint32(4, le)), sub = ifd0.get(0x8769);
      return okDate(sub === undefined ? null : text(entries(v.getUint32(sub + 8, le)).get(0x9003))) ?? okDate(text(ifd0.get(0x132)));
    } catch (e) { if (e instanceof RangeError) return null; throw e; }             // past the header's end
  }
  return null;
}
// a time in ms as Exif writes it, in the host's zone; null for one a FAT entry cannot hold
export function fileDate(ms) {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return okDate(`${d.getFullYear()}:${p(d.getMonth() + 1)}:${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`);
}

export async function cardPicture(name, bytes, { modified = null, draw }) {
  const date = exifDate(bytes) ?? (modified === null ? null : fileDate(modified));
  let why;
  try {
    const p = cameraPhoto(bytes, { date });
    const odd = p.width % 2 || p.height % 2;         // (playback of odd sizes has stops left: hle-gaps/4.8.md 4.8.43)
    if (!odd && p.bytes.length <= BYTES_MAX) return { bytes: p.bytes, date, width: p.width, height: p.height, converted: null };
    why = odd ? `an odd size, ${p.width} x ${p.height}` : `${p.bytes.length} bytes, past the ${BYTES_MAX} of one file`;
  } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    why = bytes[0] === 0xff && bytes[1] === 0xd8 ? e.message.replace(/^\w+: /, '').replace(/ \(jpegtran .*\)$/, '') : 'not a JPEG';
  }
  let pic;
  try { pic = await draw(fitted); } catch (e) { throw new Error(`${name}: this browser does not read it as a picture (${e.message || e.name})`); }
  const p = cameraPhoto(jpegOfRgba(pic.width, pic.height, pic.rgba), { date });
  if (p.bytes.length > BYTES_MAX) throw new Error(`${name}: converted, it is ${p.bytes.length} bytes, past the ${BYTES_MAX} of one file`);
  return { bytes: p.bytes, date, width: p.width, height: p.height, converted: why };
}

// The browser's part: a File drawn at the size fit gives (an Exif orientation applied), its pixels
export const drawFile = (file) => async (fit) => {
  const bm = await createImageBitmap(file), [width, height] = fit(bm.width, bm.height), cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, width, height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bm, 0, 0, width, height);
  bm.close();
  return { width, height, rgba: g.getImageData(0, 0, width, height).data };
};
