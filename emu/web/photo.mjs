// A plain JPEG made a picture the camera's playback shows (bin/card.mjs put --photo, a session's card-photo: token and
// the pages' Add pictures, web/addphotos.mjs; docs/hle-gaps/4.8.md 4.8.43). The play module answers a file without an
// Exif APP1 with ID_ST_NO_PICTURE, and shows one whose APP1 is no more than Exif asks for, with no maker note (X, E143):
// so what goes in front of the picture is written here from the Exif standard (JEITA CP-3451, DCF's APP1 right after
// SOI), not copied from a camera's file. Node-free.
//   cameraPhoto(bytes, { date }) -> { bytes, width, height, sampling: '4:2:2' or '4:2:0', had_exif }
// bytes: SOI, the APP1 (the picture's own width and height, the date where one is given, 'YYYY:MM:DD HH:MM:SS', and a
// thumbnail of 160 x 120, the picture fitted into it on black: the index view shows the thumbnail alone, and an empty
// cell without one, X), then the file's segments from the first that is not a JFIF APP0 on, its scan untouched. A file
// that has an Exif APP1 is returned as it is. Refused with a RangeError that says why, whichever header it has:
//   what the lab's codec does not decode (src/lab/jpeg.mjs decodeJpeg: a progressive JPEG, a restart interval) and a
//   sampling other than 4:2:2 and 4:2:0 (src/dev/imgpipe.mjs);
//   Huffman tables the camera's own parse refuses (E143 0x50429055: a DC table of other than 12 codes, an AC table of
//   other than 162, 0x5042928a and 0x504292c0; and all four tables have to be there, since the scan's check of an AC
//   selector tests the DC table's bit, 0x504292d8..f3 against 0x50429734..56): of such a file it shows the thumbnail
//   alone, at 400 x 300 (X). A file with optimized tables is one; jpegtran without -optimize writes the standard ones;
//   segments before the scan that do not fit the header area of 66560 bytes with the APP1 (4.8.11): of a file with a
//   longer header of its own (a phone's, with a large colour profile or gain map) it shows the thumbnail alone (X, E143)
import { decodeJpeg, encodeJpeg, dhtTables } from '../src/lab/jpeg.mjs';

const TRAN = '(jpegtran in.jpg > out.jpg writes it without loss as a file the camera shows)';
const THUMB = [160, 120], APP1_MAX = 65533, HEADER_AREA = 66560, SHORT = 3, LONG = 4, ASCII = 2, RATIONAL = 5, UNDEFINED = 7;
// the thumbnail's Huffman tables: every DC category in 4 bits, every AC symbol in 8
const AC_SYMBOLS = [0x00, 0xf0, ...Array.from({ length: 160 }, (_, i) => (Math.floor(i / 10) << 4) | (i % 10 + 1))];
const flat = (len, vals) => [Array.from({ length: 16 }, (_, i) => (i === len - 1 ? vals.length : 0)), vals];
const DC = flat(4, Array.from({ length: 12 }, (_, i) => i)), AC = flat(8, AC_SYMBOLS);
const HUFF = new Map([[0x00, DC], [0x01, DC], [0x10, AC], [0x11, AC]]);

const le = (v, n) => Array.from({ length: n }, (_, i) => Math.floor(v / 256 ** i) & 0xff);
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const SIZE = { [ASCII]: 1, [SHORT]: 2, [LONG]: 4, [RATIONAL]: 8, [UNDEFINED]: 1 };
// one IFD at `at` in the TIFF data: entries [tag, type, value bytes], the values above 4 bytes after it
function ifd(at, entries, next) {
  const head = [...le(entries.length, 2)], data = [];
  let to = at + 2 + 12 * entries.length + 4;
  for (const [tag, type, v] of entries) {
    head.push(...le(tag, 2), ...le(type, 2), ...le(v.length / SIZE[type], 4));
    if (v.length <= 4) { head.push(...v, ...new Array(4 - v.length).fill(0)); continue; }
    head.push(...le(to, 4));
    const even = v.length % 2 ? [...v, 0] : v;
    data.push(...even); to += even.length;
  }
  return [...head, ...le(next, 4), ...data];
}
// the APP1 segment for a picture of w x h, with the thumbnail's stream
function exifApp1(w, h, date, thumb) {
  const resolution = [[0x11a, RATIONAL, [...le(72, 4), ...le(1, 4)]], [0x11b, RATIONAL, [...le(72, 4), ...le(1, 4)]], [0x128, SHORT, le(2, 2)]];
  const stamp = date ? [...text(date), 0] : null, dated = (tag) => (stamp ? [[tag, ASCII, stamp]] : []);
  const ifd0 = (exif, next) => ifd(8, [[0x112, SHORT, le(1, 2)], ...resolution, ...dated(0x132), [0x213, SHORT, le(1, 2)], [0x8769, LONG, le(exif, 4)]], next);
  const exif = (at) => ifd(at, [[0x9000, UNDEFINED, text('0230')], ...dated(0x9003), ...dated(0x9004), [0x9101, UNDEFINED, [1, 2, 3, 0]],
    [0xa000, UNDEFINED, text('0100')], [0xa001, SHORT, le(1, 2)], [0xa002, LONG, le(w, 4)], [0xa003, LONG, le(h, 4)]], 0);
  const ifd1 = (at, data) => ifd(at, [[0x103, SHORT, le(6, 2)], ...resolution, [0x201, LONG, le(data, 4)], [0x202, LONG, le(thumb.length, 4)]], 0);
  const at1 = 8 + ifd0(0, 0).length, at2 = at1 + exif(at1).length, at3 = at2 + ifd1(at2, 0).length;
  const body = [...text('Exif\0\0'), ...text('II'), ...le(42, 2), ...le(8, 4), ...ifd0(at1, at2), ...exif(at1), ...ifd1(at2, at3), ...thumb];
  return [0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
}
// the picture fitted into the thumbnail, each sample the mean of the picture's under it; black beside it
function thumbnail(pic) {
  const [tw, th] = THUMB, s = Math.min(tw / pic.width, th / pic.height);
  const fw = Math.max(2, 2 * Math.round(pic.width * s / 2)), fh = Math.max(1, Math.round(pic.height * s)), x0 = 2 * Math.floor((tw - fw) / 4), y0 = Math.floor((th - fh) / 2);
  const planes = pic.components.map((c, i) => {
    const k = i ? 2 : 1, pw = tw / k, w = fw / k, out = new Uint8Array(pw * th).fill(i ? 128 : 0);
    for (let y = 0; y < fh; y++) for (let x = 0; x < w; x++) {
      const xa = Math.floor(x * c.width / w), xb = Math.max(xa + 1, Math.floor((x + 1) * c.width / w)), ya = Math.floor(y * c.height / fh), yb = Math.max(ya + 1, Math.floor((y + 1) * c.height / fh));
      let sum = 0;
      for (let v = ya; v < yb; v++) for (let u = xa; u < xb; u++) sum += c.samples[v * c.width + u];
      out[(y0 + y) * pw + x0 / k + x] = Math.round(sum / ((xb - xa) * (yb - ya)));
    }
    return out;
  });
  return (q) => encodeJpeg(tw, th, planes, { quant: [new Array(64).fill(q), new Array(64).fill(q)], huff: HUFF });
}

export function cameraPhoto(bytes, { date = null } = {}) {
  if (date !== null && !/^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/.test(date)) throw new RangeError(`cameraPhoto: the date ${date}: YYYY:MM:DD HH:MM:SS`);
  let pic;
  try { pic = decodeJpeg(bytes); } catch (e) { if (e instanceof RangeError && /SOF|restart/.test(e.message)) e.message += ` ${TRAN}`; throw e; }
  const kinds = pic.components.map((c) => `${c.h}x${c.v}`).join(',');
  const sampling = { '2x1,1x1,1x1': '4:2:2', '2x2,1x1,1x1': '4:2:0' }[kinds];
  if (!sampling) throw new RangeError(`cameraPhoto: the sampling ${kinds}: the lab's codec plays 4:2:2 (2x1,1x1,1x1) and 4:2:0 (2x2,1x1,1x1) alone`);
  const out = { width: pic.width, height: pic.height, sampling };
  // the segments up to the scan: Exif's APP1 anywhere among them, the JFIF APP0s at the start left out
  let from = 2, exif = false, at = 2;
  const codes = new Map();
  for (let lead = true; bytes[at + 1] !== 0xda; at += 2 + (bytes[at + 2] << 8 | bytes[at + 3])) {
    // T.81 B.1.1.2 allows fill bytes before a marker; the camera's parse takes the second 0xff for the marker's code and
    // refuses the file (E143 0x5042918a, 0x504297ce, D)
    if (bytes[at + 1] === 0xff) throw new RangeError(`cameraPhoto: a fill byte before the segment at ${at}, which the camera's parse refuses ${TRAN}`);
    if (bytes[at + 1] === 0xc4) for (const [id, [, vals]] of dhtTables(bytes.subarray(at, at + 2 + (bytes[at + 2] << 8 | bytes[at + 3])))) codes.set(id, vals.length);
    if (bytes[at + 1] === 0xe1 && text('Exif\0').every((v, i) => bytes[at + 4 + i] === v)) exif = true;
    lead = lead && bytes[at + 1] === 0xe0;
    if (lead) from = at + 2 + (bytes[at + 2] << 8 | bytes[at + 3]);
  }
  const odd = [[0x00, 12], [0x01, 12], [0x10, 162], [0x11, 162]].filter(([id, n]) => codes.get(id) !== n);
  if (odd.length) throw new RangeError(`cameraPhoto: the Huffman tables are not the four the camera takes (${odd.map(([id, n]) => `${id >> 4 ? 'AC' : 'DC'} ${id & 1}: ${codes.has(id) ? `${codes.get(id)} codes, not ${n}` : 'none'}`).join('; ')}): it would show the thumbnail alone ${TRAN}`);
  const scan = at + 2 + (bytes[at + 2] << 8 | bytes[at + 3]);
  if (exif) {
    if (scan > HEADER_AREA) throw new RangeError(`cameraPhoto: the file's scan starts at byte ${scan}, past the header area of ${HEADER_AREA} bytes: the camera would show the thumbnail alone`);
    return { ...out, bytes, had_exif: true };
  }
  // the thumbnail as fine as the APP1 and the header area take it
  const encode = thumbnail(pic), room = Math.min(APP1_MAX, HEADER_AREA - 2 - (scan - from));
  let app1 = null;
  for (let q = 8; q <= 128 && !(app1?.length <= room); q *= 2) app1 = exifApp1(pic.width, pic.height, date, encode(q));
  if (app1.length > room) throw new RangeError(`cameraPhoto: the file's segments before its scan leave ${Math.max(0, room)} bytes for the Exif header, which takes ${app1.length}`);
  const whole = new Uint8Array(2 + app1.length + bytes.length - from);
  whole.set([0xff, 0xd8]); whole.set(app1, 2); whole.set(bytes.subarray(from), 2 + app1.length);
  return { ...out, bytes: whole, had_exif: false };
}
