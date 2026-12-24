// The histogram of the picture shown in playback, where S-PLAYSEQ answers the play module's getHistogram (control
// camapp 1; docs/hle-gaps/4.2.md 4.2.15). With the play module native (camapp 3) CapPlh runs the VSC's histogram unit
// over the picture on the display (src/dev/vsccompose.mjs histMeasure), whose count and scale these share.
//   the request   OlyHfwOpePlyCom::getHistogram's parameters (D, E143 and E122), in the request the RSB points at
//                 (+188, its id first, the parameters from +16): the box the picture is shown in {u16 its middle's x
//                 and y, its width and height} (X: 474 x 338 on E143, 344 x 258 on E118, E122, E125 and E144), a second
//                 one, u16 the bin count at +16 and u32 at +20 whether the luminance is asked alone (1: 64 or 128
//                 bins) or with R, G and B (0: 32)
//   the bins      CapPlh's divisions (D, E143): 32 bins with N 256 and at most 32 a bin, 64 with 1024 and 64, 128 with
//                 3072 and 128; the driver scales a picture's bins to a sum of N / 2 (4.2.7)
//   the picture   the file on the card, decoded, at the size it has in the box (X, E143 camapp 3: 1600 x 1200 counted
//                 over 450 x 338), each pixel the file's nearest (I: the camera's decode and the display's resizer
//                 filter, so a few of its bins differ by some counts); turned as its Exif Orientation asks (X, E143
//                 camapp 3: 960 x 640 counted over 474 x 316 at 1 and 3, over 224 x 338 at 6 and 8; at 0, 2, 4, 5, 7
//                 and 9 the module shows No Picture and counts none, so the answer is empty)
import { histTally, histBins, histFactor } from '../dev/vsccompose.mjs';
import { decodeJpeg } from './jpeg.mjs';
import { cardFile, CardFsError } from './cardfs.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const RSB_SYNC_REQUEST = 188, PARAMS = 16, BOX = 4, COUNT = 16, LUMINANCE = 20;
const SOS = 0xFFDA, APP1 = 0xFFE1, EXIF = [0x4578, 0x6966], LITTLE = 0x4949, ORIENTATION = 0x112;
export const PLAY_BINS = new Map([
  [32, { n: 256, clip: 32 }], [64, { n: 1024, clip: 64 }], [128, { n: 3072, clip: 128 }]]);

// getHistogram's parameters in the synchronous request of the RSB (its id: the caller's, checked):
// { box: [w, h], bins, luminance }
export function histogram_request(sim, rsb, id) {
  const req = sim.u32(rsb + RSB_SYNC_REQUEST) >>> 0, got = req ? sim.u32(req) >>> 0 : 0;
  if (!req || got !== id) {
    throw new FirmwareError(`S-PLAYSEQ: getHistogram's request at ${h8(req)} has the id ${got}, not ${id}`);
  }
  const b = sim.read(req + PARAMS, COUNT + 2), u16 = (o) => b[o] | b[o + 1] << 8;
  const box = [u16(BOX), u16(BOX + 2)], bins = u16(COUNT), luminance = sim.u32(req + PARAMS + LUMINANCE) >>> 0;
  if (!box[0] || !box[1] || !PLAY_BINS.has(bins) || luminance !== (bins === 32 ? 0 : 1)) {
    const form = `${bins} bins, luminance alone ${luminance}, of ${box.join(' x ')}`;
    throw new FirmwareError(`S-PLAYSEQ: getHistogram asks ${form}: not a form read`);
  }
  return { box, bins, luminance: luminance === 1 };
}

// the size of a w x h picture as large as fits in the box, its width even
export function fit(w, h, [bw, bh]) {
  return [Math.max(2, Math.min(bw, Math.floor(bh * w / h)) & ~1), Math.max(1, Math.min(bh, Math.floor(bw * h / w)))];
}

// A picture is { w, h, at(x, y): its pixel's YC word Cr << 16 | Cb << 8 | Y }. A JPEG's (each chroma the sample over
// the pixel, not interpolated) and a frame's [w, h, rows of YC 4:2:2]
export function jpeg_picture(bytes) {
  const d = decodeJpeg(bytes), { width: w, height: h, components: [Y, Cb, Cr] } = d;
  const of = (c, x, y) => c.samples[Math.floor(y * c.height / h) * c.width + Math.floor(x * c.width / w)];
  const colour = (x, y) => of(Y, x, y) | of(Cb, x, y) << 8 | of(Cr, x, y) << 16;
  return turned({ w, h, at: Cb && Cr ? colour : (x, y) => of(Y, x, y) | 0x808000 }, orientation(bytes));
}
// a picture as an Orientation shows it (CP-3451: 3 its first row at the bottom, 6 at the right, 8 at the left)
export function turned({ w, h, at }, code) {
  switch (code) {
    case 1: return { w, h, at };
    case 3: return { w, h, at: (x, y) => at(w - 1 - x, h - 1 - y) };
    case 6: return { w: h, h: w, at: (x, y) => at(y, h - 1 - x) };
    case 8: return { w: h, h: w, at: (x, y) => at(w - 1 - y, x) };
    default: throw new RangeError(`Orientation ${code}: the play module shows no such picture`);
  }
}
// the Orientation in a JPEG's Exif APP1 (its IFD0's tag 0x112, a SHORT), 1 without one; a RangeError past its end
export function orientation(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 2; v.getUint16(at) !== SOS; at += 2 + v.getUint16(at + 2)) {
    if (v.getUint16(at) !== APP1 || EXIF.some((x, k) => v.getUint16(at + 4 + 2 * k) !== x)) continue;
    const tiff = at + 10, le = v.getUint16(tiff) === LITTLE, ifd = tiff + v.getUint32(tiff + 4, le);
    for (let k = 0; k < v.getUint16(ifd, le); k++) {
      const e = ifd + 2 + 12 * k;
      if (v.getUint16(e, le) === ORIENTATION) return v.getUint16(e + 8, le);
    }
    return 1;
  }
  return 1;
}
export const frame_picture = ([w, h, rows]) =>
  ({ w, h, at: (x, y) => { const r = rows[y], p = 4 * (x >> 1); return r[2 * x] | r[p + 1] << 8 | r[p + 3] << 16; } });

// the series of a picture shown in the box, Y alone or Y, R, G and B
export function picture_series(pic, { box, bins, luminance }) {
  const [w, h] = fit(pic.w, pic.h, box), { n, clip } = PLAY_BINS.get(bins), row = new Uint32Array(w);
  const comps = luminance ? [0] : [0, 1, 2, 3], counts = comps.map(() => new Uint32Array(bins));
  for (let y = 0; y < h; y++) {
    const sy = Math.floor((y + 0.5) * pic.h / h);
    for (let x = 0; x < w; x++) row[x] = pic.at(Math.floor((x + 0.5) * pic.w / w), sy);
    comps.forEach((c, k) => histTally(counts[k], row, 0, w, c));
  }
  return counts.map((c) => histBins(c, histFactor(n / 2, w, h), clip));
}

export class PlayHist {
  constructor(session) { this.s = session; this.kept = null; this.last = null; this.answers = 0; this.refused = 0; }
  // the picture img (camapp.mjs shown()): its file's where the lab reads it from the card, else, for a capture of the
  // session, the one the lab made for it (view: its S-SCENE capture, false for none). Null for another picture without
  // a file read, and for a file that is no JPEG the lab decodes
  picture(img, view) {
    const card = this.s.storage?.card, path = img.path ?? img.file?.path;
    let bytes = null;
    try {
      if (card && path) bytes = cardFile(card, path.replace(/^[A-Z]:/i, ''));
    } catch (e) { if (!(e instanceof CardFsError)) throw e; }
    if (bytes === null) {
      if (img.release !== undefined) return frame_picture(this.s.picture_frame(view, img.size));
      this.refused += 1;
      return null;
    }
    const k = this.kept;
    if (k && k.bytes.length === bytes.length && k.bytes.every((v, i) => v === bytes[i])) return k.picture;
    let picture = null;
    try { picture = jpeg_picture(bytes); } catch (e) { if (!(e instanceof RangeError)) throw e; this.refused += 1; }
    this.kept = { bytes, picture };
    return picture;
  }
  // the answer to a request (histogram_request) for the picture img, null for none: its series, or null
  series(img, view, ask) {
    const picture = img && this.s.opts.mutant !== 'hist-unfilled' ? this.picture(img, view) : null;
    this.last = picture && picture_series(picture, ask);
    if (this.last) this.answers += 1;
    return this.last;
  }
}
