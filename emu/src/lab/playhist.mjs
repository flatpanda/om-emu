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
//   the picture   the one S-PLAYVIEW shows (playpic.mjs: the file on the card, decoded and turned), at the size it has
//                 in the box (X, E143 camapp 3: 1600 x 1200 counted over 450 x 338; turned: 960 x 640 counted over
//                 474 x 316 at Orientation 1 and 3, over 224 x 338 at 6 and 8; at 0, 2, 4, 5, 7 and 9 the module shows
//                 No Picture and counts none, so the answer is empty), each pixel the file's nearest (I: the camera's
//                 decode and the display's resizer filter, so a few of its bins differ by some counts)
import { histTally, histBins, histFactor } from '../dev/vsccompose.mjs';
import { PlayPictures } from './playpic.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const RSB_SYNC_REQUEST = 188, PARAMS = 16, BOX = 4, COUNT = 16, LUMINANCE = 20;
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

// A picture is { w, h, at(x, y): its pixel's YC word Cr << 16 | Cb << 8 | Y }. A frame's, [w, h, rows of YC 4:2:2]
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
  constructor(session, pictures = new PlayPictures(session)) { this.s = session; this.pictures = pictures; this.last = null; this.answers = 0; this.refused = 0; }
  // the answer to a request (histogram_request) for the picture img (camapp.mjs shown()), null for none: the series of
  // what S-PLAYVIEW shows for it (view, pose: PlayPictures.shown), or null where that is no picture
  series(img, view, ask, pose = null) {
    const p = img && this.s.opts.mutant !== 'hist-unfilled' ? this.pictures.shown(img, view, pose) : null;
    if (p && !p.frame) this.refused += 1;
    this.last = p?.frame ? picture_series(frame_picture(p.frame), ask) : null;
    if (this.last) this.answers += 1;
    return this.last;
  }
}
