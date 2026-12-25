// A picture file of the user's as S-SCENE's scene (src/lab/scenephoto.mjs), read on this machine: a session's token
// scene:photo=FILE.jpg (host/session.mjs) and play.mjs --replay's --scene-photo FILE. The pages decode with the
// browser instead (web/ui.mjs). Node-only.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { photoOfJpeg } from '../src/lab/scenephoto.mjs';

// The Orientation of a JPEG's Exif (tag 0x0112 of IFD0, a SHORT), 1 where it has none
export function orientation(b) {
  for (let i = 2; i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda;) {
    if (b[i + 1] === 0xff) { i += 1; continue; }                        // T.81 B.1.1.2: a fill byte before the marker
    const len = b[i + 2] << 8 | b[i + 3], t = i + 10;
    if (len < 2) return 1;
    if (b[i + 1] === 0xe1 && String.fromCharCode(...b.subarray(i + 4, i + 10)) === 'Exif\0\0') {
      const end = Math.min(b.length, i + 2 + len), le = b[t] === 0x49, u16 = (o) => (o + 2 > end ? 0 : le ? b[o] | b[o + 1] << 8 : b[o] << 8 | b[o + 1]);
      const ifd = t + (le ? u16(t + 4) + 65536 * u16(t + 6) : 65536 * u16(t + 4) + u16(t + 6));
      for (let k = 0; k < u16(ifd); k++) {
        if (u16(ifd + 2 + 12 * k) === 0x0112) { const v = u16(ifd + 10 + 12 * k); return v >= 1 && v <= 8 ? v : 1; }
      }
      return 1;
    }
    i += 2 + len;
  }
  return 1;
}
// { w, h, rgb, file_sha256 }, or a RangeError that says why the file is not read
export function readScenePhoto(file) {
  let b;
  try { b = new Uint8Array(fs.readFileSync(file)); } catch (e) { throw new RangeError(`${file}: cannot read it (${e.code ?? e.message})`); }
  try { return { ...photoOfJpeg(b, orientation(b)), file_sha256: createHash('sha256').update(b).digest('hex') }; } catch (e) {
    if (!(e instanceof RangeError)) throw e;
    throw new RangeError(`${file}: not a picture the lab reads: ${e.message} (a baseline JPEG; jpegtran in.jpg > out.jpg writes one without loss)`);
  }
}
