// A picture file of the user's as S-SCENE's scene (src/lab/scenephoto.mjs), read on this machine: a session's token
// scene:photo=FILE.jpg (host/session.mjs) and play.mjs --replay's --scene-photo FILE. The pages decode with the
// browser instead (web/ui.mjs). Node-only.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { exifOrientation } from '../src/lab/playpic.mjs';
import { photoOfJpeg } from '../src/lab/scenephoto.mjs';

// The Orientation of a JPEG's Exif (tag 0x0112 of IFD0, a SHORT), 1 where it has none
export function orientation(b) {
  const v = exifOrientation(b);
  return v >= 1 && v <= 8 ? v : 1;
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
