// Multiple Exposure (settings 266 the frames, 267 Auto Gain; docs/hle-gaps/4.3.md 4.3.80, 4.3.89): which shots are its
// frames and what each weighs, read from the shot's record and the firmware's own combine step, and the record's fields
// that step reads. The step itself runs natively in REC_IMAGE (rec.mjs multi_sum) on the frames' Bayer buffers
// (rawscene.mjs S-RAWSCENE); the requests are camapp.mjs's (S-TAKEPIC).
//
// The application's requests to REC (REC_EXEC_MAIN), two frames (X, E143):
//   a frame's shot      command 19, Mode 8194 (its display image); no command 16, so no file
//   the last one's end  command 16, Mode 4098: the parameter block's +8 the target shot, +12.. the source shots, +124
//                       their count, +86 (no take-free event) 0. The application then gives the first source's record to
//                       the target (CapBuf's swap: the two shots' entries trade their record handles, X)
//                       command 19, Mode 8193 of the target (its display image)
//                       command 16, Mode 4097 of the target: a still's file, +86 1
//   a frame alone       command 16, Mode 4097 of the frame's own shot, where the application wants it as a picture (X:
//                       with setting 266 written without the menu the first shot of the pair is one)
// REC's combine step (0x5054ccb5, D) adds the sources in the RAW frame one by one: the running sum with the gain 2048
// (0x5054ce3a), each source with the gain function's 0x5054d2bd: 256 / the record's frame count where the record's Auto
// Gain byte is 1, else 256, in both cases times 8 (2048: 1.0, D: src/dev/imgraw.mjs).
// For each source (0x5054cd44..0x5054cf66, D) it has unit 11 take the noise out of the frame first (0x5054d997, the library's
// kind 18: src/dev/rawnr.mjs S-RAWNR) into a buffer of its own, unless the record's +7477 is 1, then the library's composite 0x5049001b, which brings each source to the black
// 1024 and the white balance 1.0 (kind 1, from the record's four black levels at +37912 and four gains at +37810, its
// clip level +6724 x 4) and adds the two (kind 11). At its end it takes the record of a source for the packet's (the
// first, or the second where +37982 has bit 4: 0x5054d302), makes its +7477 1 and its clip level the least of the
// sources' (0x5054cf6d, 0x5054d32a). A source with that bit is a RAW file's frame, Overlay's (setting 268): the play
// module's fill of its record sets it (3092 at 0x518ad624, D). REC_PREPRO's step 0x5054ef23, which runs on the packet
// before REC_IMAGE has it (0x5054edbc, 0x5054ee26), gives such a source the white balance its file has (0x5054f09a..
// 0x5054f0f7), and the others the white-balance step's (docs/hle-gaps/4.8.md 4.8.60). The mode's step 0x5054cab9 then has the thumbnail (0x5053c999, not where the
// record's +38204 is set) and the statistics for the display (0x5053ced5) made from the sum.
import { runtime } from './hle.mjs';
import { A, isUnmapped } from '../fw/model.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { light, shown } from './rawscene.mjs';

export const COMBINE = { mode: 4098, still: 4097, mode_at: 72, count_at: 124, max: 4 };
export const GAIN_ONE = 2048;

// The gain function's two reads of the record, by their form: movbu (auto,a0),d1; mov 256,d0; cmp 1,d1; bne; movbu
// (frames,a0),d0; mov 256,d1; ext d1; div d0,d1; mov d1,d0; asl 3,d0 (E143 0x5054d2e0..0x5054d2fb; one place on each
// body with the function, D). Returns {at, auto, frames} or {skip}
const TAIL = [0x2d, 0x00, 0x01, 0xf2, 0xd1, 0xf2, 0x61, 0x84, 0xf8, 0xc0, 0x03], MID = [0x2c, 0x00, 0x01, 0xa5, 0x01, 0xc9];
export function gainFields(img) {
  const is = (p, pat) => pat.every((v, k) => img[p + k] === v), found = [];
  // movbu (disp16 or disp32,a0),dN that ends at p: its displacement, or null
  const load = (p, d16, d32) => (img[p - 6] === 0xfc && img[p - 5] === d32 && img[p - 1] === 0 && img[p - 2] === 0 ? [img[p - 4] | img[p - 3] << 8, 6]
    : img[p - 4] === 0xfa && img[p - 3] === d16 ? [img[p - 2] | img[p - 1] << 8, 4] : null);
  for (let p = img.indexOf(0x2d); p >= 0; p = img.indexOf(0x2d, p + 1)) {
    if (img[p + 3] !== 0xf2 || !is(p, TAIL)) continue;
    const frames = load(p, 0x40, 0x40), q = frames && p - frames[1] - MID.length - 1;
    const auto = frames && is(q, MID) ? load(q, 0x44, 0x44) : null;
    if (auto) found.push({ at: 0x50000000 + q - auto[1], auto: auto[0], frames: frames[0] });
  }
  return found.length === 1 ? found[0] : { skip: `${found.length} places of the combine step's gain function, want one` };
}
// A frame's gain as the gain function gives it (2048: 1.0)
export const sourceGain = ({ frames, auto }) => (auto === 1 ? Math.trunc(256 / frames) : 256) << 3;

// A-OLDSUM-1 (docs/model-survey.md finding 219; I): the picture of a multiple exposure on a body before the OM-1, where
// REC's combine step does not run: the frames' pictures [w, h, rows of Y Cb Y Cr], each in linear light by the
// renderer's own curve (rawscene.mjs), times its gain (GAIN_ONE: 1.0), added and held to white
export function sumPictures(pictures, gains) {
  const [w, h] = pictures[0], g = gains.map((v) => v / GAIN_ONE), byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  if (pictures.some((p) => p[0] !== w || p[1] !== h)) throw new RangeError(`A-OLDSUM-1: pictures of ${pictures.map((p) => `${p[0]} x ${p[1]}`).join(', ')}`);
  const rows = Array.from({ length: h }, (_, y) => {
    const row = new Uint8Array(2 * w), sum = new Float64Array(6);
    for (let x = 0; x < 2 * w; x += 4) {
      sum.fill(0);
      pictures.forEach(([, , r], k) => {
        const cb = r[y][x + 1] - 128, cr = r[y][x + 3] - 128;
        for (let p = 0; p < 2; p++) {
          const Y = r[y][x + 2 * p];
          sum[3 * p] += g[k] * light(Y + 1.402 * cr); sum[3 * p + 1] += g[k] * light(Y - 0.344136 * cb - 0.714136 * cr); sum[3 * p + 2] += g[k] * light(Y + 1.772 * cb);
        }
      });
      let cb = 0, cr = 0;
      for (let p = 0; p < 2; p++) {
        const R = shown(sum[3 * p]), G = shown(sum[3 * p + 1]), B = shown(sum[3 * p + 2]);
        row[x + 2 * p] = byte(0.299 * R + 0.587 * G + 0.114 * B);
        cb += -0.168736 * R - 0.331264 * G + 0.5 * B; cr += 0.5 * R - 0.418688 * G - 0.081312 * B;
      }
      row[x + 1] = byte(128 + cb / 2); row[x + 3] = byte(128 + cr / 2);
    }
    return row;
  });
  return [w, h, rows];
}

// The record's fields the combine step reads and writes, from its own instructions on this body (E143's addresses): the
// first black level's load `movhu (d32,a0),d0`, the first gain's, the clip level's `movhu (d16,a0),d0` and the store
// `movbu d0,(d16,a0)` of the flag that a frame has been cleaned; the function that makes the clip level from the record (0x5054ee7a, which REC's
// preparation of a Mode 4098 request calls for the sources, 0x5054f80d, a0 the record); and the two steps after the sum. Returns {black, gain, clip,
// corrected, source: the offsets, level, thumb, stats, prepare: the functions, saturation: a pointer} or {skip}
// source: the word whose bit FROM_FILE says the frame is a RAW file's; prepare: REC_PREPRO's step on a packet
// saturation: where the sensor driver keeps its table of saturation levels, SATURATION_STEPS halfwords by sensitivity,
// which level reads for the still read-out (0x5016eaf2: mode 29 alone, another gives 0; D). The driver's init 0x5016b584
// takes it from the property object 0x7192 (0x5016b5b5..0x5016b5bf, D), one of the table at 0x500f4074 (its row at
// 0x500f40b4: 29 elements, D), a camera's own calibration (I). The lab's store has no such object (0x500417b0 gives 0 and
// logs 0x1c005002, X) and the driver's init does not run, so the pointer is 0 and level would read from address 0
export const SATURATION_STEPS = 29, FROM_FILE = 16;
const SUM_E143 = { black: 0x5054CD7A, gain: 0x5054CDAD, clip: 0x5054CE21, corrected: 0x5054CF6D, level: 0x5054EE7A, thumb: 0x5053C999, stats: 0x5053CED5, saturation: 0xA32DB178,
  source: 0x5054F09A, prepare: 0x5054EF23 };
const LOADS = { black: [0xfc, 0x60], gain: [0xfc, 0x60], clip: [0xfa, 0x60], corrected: [0xfa, 0x50], source: [0xfc, 0x60] };
export function sumFields(sim) {
  const F = {};
  for (const [k, a] of Object.entries(SUM_E143)) {
    const at = A(a);
    if (isUnmapped(at)) return { skip: `the port places no ${k} (E143 ${h8(a)})` };
    F[k] = at;
    if (!LOADS[k]) continue;
    const b = sim.read(runtime(at), 6), wide = LOADS[k][0] === 0xfc;
    if (b[0] !== LOADS[k][0] || b[1] !== LOADS[k][1] || (wide && (b[4] || b[5]))) return { skip: `the combine step's ${k} ${h8(at)} has another form on this body` };
    F[k] = b[2] | b[3] << 8;
  }
  return F;
}
