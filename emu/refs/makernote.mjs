// An independent reader of the numbers a camera leaves in a picture's maker note (docs/owner-evidence.md; docs/hle-gaps/
// 4.3.md 4.3.120): of a .JPG its Exif APP1, of an .ORF or .ORI its TIFF header. Tag names are ExifTool's (I); which of the
// camera's values is behind each was read in the firmware (D, 4.3.120).
//   cameraNumbers(bytes) -> {file, model, firmware, iso, seconds, fnumber, focal_mm, lens, note}: note {directory:
//                      {tag name: a number, or an array of them}}, of the tags in NOTE that the file has. An allow-list:
//                      no other field is read out, so neither a serial number nor a name nor a place can be in the result
// The note: "OM SYSTEM", three 0 bytes, "II", a version word, its directory at 16; its offsets count from the note's own
// start. The header "OLYMPUS" of the bodies before the OM-1 has another start: refused by name until a file is at hand.

import { jpegSegments } from './exif.mjs';

const EXIF_IFD = 0x8769, MAKER_NOTE = 0x927C, HEADER = 'OM SYSTEM\0\0\0II', FIRST_IFD = 16;
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
// {directory: {tag: name}}
export const NOTE = {
  0x2020: { 0x0903: 'RollAngle', 0x0904: 'PitchAngle' },
  0x2040: { 0x0600: 'BlackLevel2', 0x0654: 'CodecWord', 0x0805: 'SensorCalibration' },
  0x2050: { 0x0301: 'FocusStepCount', 0x0303: 'FocusStepInfinity', 0x0304: 'FocusStepNear', 0x0305: 'FocusDistance', 0x0313: 'FocusStepStart', 0x1500: 'SensorTemperature' },
};
const DIRECTORY = { 0x2020: 'CameraSettings', 0x2040: 'ImageProcessing', 0x2050: 'FocusInfo' };

// the values of a file's directory at `at`, offsets from `base`: value(tag), null for one it does not have
function directory(b, base, at) {
  const dv = new DataView(b.buffer, b.byteOffset, b.length), need = (o, n, what) => { if (o < 0 || o + n > b.length) throw new RangeError(`makernote: ${what} at ${o} is past the file's ${b.length} bytes`); };
  need(base + at, 2, 'a directory');
  const n = dv.getUint16(base + at, true), entries = new Map();
  need(base + at + 2, 12 * n, `a directory of ${n} entries`);
  for (let k = 0; k < n; k++) { const e = base + at + 2 + 12 * k; entries.set(dv.getUint16(e, true), e); }
  const value = (tag) => {
    const e = entries.get(tag);
    if (e === undefined) return null;
    const type = dv.getUint16(e + 2, true), count = dv.getUint32(e + 4, true), bytes = (SIZE[type] ?? 0) * count, name = `the tag 0x${tag.toString(16).padStart(4, '0')}`;
    if (!bytes) throw new RangeError(`makernote: ${name} has the type ${type} and ${count} values`);
    const p = bytes <= 4 ? e + 8 : base + dv.getUint32(e + 8, true);
    need(p, bytes, name);
    if (type === 2) return String.fromCharCode(...b.subarray(p, p + count)).replace(/\0[\s\S]*$/, '').trim();
    if (type === 1 || type === 7) return { at: p, bytes: b.subarray(p, p + count) };
    const one = (i) => {
      const o = p + SIZE[type] * i;
      switch (type) {
        case 3: return dv.getUint16(o, true);
        case 6: return dv.getInt8(o);
        case 8: return dv.getInt16(o, true);
        case 4: case 13: return dv.getUint32(o, true);
        case 9: return dv.getInt32(o, true);
        case 5: return [dv.getUint32(o, true), dv.getUint32(o + 4, true)];
        case 10: return [dv.getInt32(o, true), dv.getInt32(o + 4, true)];
        default: throw new RangeError(`makernote: ${name} has the type ${type}`);
      }
    };
    return count === 1 ? one(0) : Array.from({ length: count }, (_, i) => one(i));
  };
  return { value };
}
const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

// where the TIFF header of the file begins: {file: 'JPG' or 'ORF', base}
function header(b) {
  if (b[0] === 0xFF && b[1] === 0xD8) {
    const s = jpegSegments(b).find((x) => x.marker === 0xE1 && ascii(b, x.at + 4, 6) === 'Exif\0\0');
    if (!s) throw new RangeError('makernote: the JPEG has no Exif part: a program saved it again without it');
    if (ascii(b, s.at + 10, 4) !== 'II*\0') throw new RangeError(`makernote: the Exif part begins ${JSON.stringify(ascii(b, s.at + 10, 4))}, not as a camera's`);
    return { file: 'JPG', base: s.at + 10 };
  }
  if (['IIRO', 'IIRS'].includes(ascii(b, 0, 4))) return { file: 'ORF', base: 0 };
  throw new RangeError(`makernote: the file begins ${Array.from(b.subarray(0, 4), (v) => v.toString(16).padStart(2, '0')).join(' ')}: neither a .JPG nor an .ORF`);
}

export function cameraNumbers(b) {
  const { file, base } = header(b), dv = new DataView(b.buffer, b.byteOffset, b.length), i0 = directory(b, base, dv.getUint32(base + 4, true)), at = i0.value(EXIF_IFD);
  if (at === null) throw new RangeError('makernote: the file has no Exif directory');
  const exif = directory(b, base, at), n = exif.value(MAKER_NOTE), ratio = (v) => v && v[1] ? v[0] / v[1] : null;
  if (!n) throw new RangeError('makernote: the file has no maker note: a program saved it again without it');
  if (ascii(b, n.at, HEADER.length) !== HEADER) throw new RangeError(`makernote: the maker note's header ${JSON.stringify(ascii(b, n.at, 10).replace(/[^ -~]+/g, ' ').trim())} is not known: only ${JSON.stringify('OM SYSTEM')}'s is read (the OM-1 and later)`);
  const main = directory(b, n.at, FIRST_IFD), note = {};
  for (const [dir, tags] of Object.entries(NOTE)) {
    const to = main.value(Number(dir));
    if (to === null) continue;
    const D = directory(b, n.at, to), out = note[DIRECTORY[dir]] = {};
    for (const [tag, name] of Object.entries(tags)) { const v = D.value(Number(tag)); if (v !== null) out[name] = v; }
  }
  return { file, model: i0.value(0x0110), firmware: i0.value(0x0131), iso: exif.value(0x8827), seconds: ratio(exif.value(0x829A)), fnumber: ratio(exif.value(0x829D)), focal_mm: ratio(exif.value(0x920A)), lens: exif.value(0xA434), note };
}
