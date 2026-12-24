// Multiple Exposure (settings 266 the frames, 267 Auto Gain; docs/hle-gaps/4.3.md 4.3.80): which shots are its frames
// and what each weighs, read from the shot's record and the firmware's own combine step; and the lab's picture of the
// combination. The recording of it is camapp.mjs's (S-TAKEPIC, S-MULTIEXP).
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
// Gain byte is 1, else 256, in both cases times 8 (2048: 1.0, I from the running sum's own).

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

// A-MULTIEXP-1: the frames [w, h, rows of YCbCr 4:2:2 bytes] (scene.mjs renderFrame's form) added in linear light with
// their gains: each back through BT.601 and the renderer's transfer curve (gamma 1/2.2), the sum clipped at white, and
// through both again. The chroma of a pixel pair is the mean of the two pixels', as the renderer makes it
const clip = (v) => (v < 0 ? 0 : v > 255 ? 255 : v), byte = (v) => clip(Math.round(v));
export function combineFrames(frames, gains) {
  const [w, h] = frames[0], lin = Float64Array.from({ length: 256 * 16 + 1 }, (_, i) => (i / 4080) ** 2.2);
  if (frames.some(([a, b]) => a !== w || b !== h)) throw new Error(`the frames of a multiple exposure of different sizes: ${frames.map(([a, b]) => `${a} x ${b}`).join(', ')}`);
  const enc = Float64Array.from({ length: 4098 }, (_, i) => 255 * (Math.min(i, 4096) / 4096) ** (2 / 2.2));    // over the square root
  const curve = (v) => { const s = v >= 1 ? 4096 : Math.sqrt(v) * 4096, i = s | 0; return enc[i] + (enc[i + 1] - enc[i]) * (s - i); };
  const g = gains.map((v) => v / GAIN_ONE), sum = new Float64Array(6);
  const rows = Array.from({ length: h }, (_, y) => {
    const out = new Uint8Array(2 * w);
    for (let x = 0; x < 2 * w; x += 4) {
      sum.fill(0);
      for (let k = 0; k < frames.length; k++) {
        const r = frames[k][2][y], cb = r[x + 1] - 128, cr = r[x + 3] - 128;
        for (let p = 0; p < 2; p++) {
          const l = r[x + 2 * p];
          sum[3 * p] += g[k] * lin[(clip(l + 1.402 * cr) * 16 + 0.5) | 0];
          sum[3 * p + 1] += g[k] * lin[(clip(l - 0.344136 * cb - 0.714136 * cr) * 16 + 0.5) | 0];
          sum[3 * p + 2] += g[k] * lin[(clip(l + 1.772 * cb) * 16 + 0.5) | 0];
        }
      }
      let cb = 0, cr = 0;
      for (let p = 0; p < 2; p++) {
        const R = curve(sum[3 * p]), G = curve(sum[3 * p + 1]), B = curve(sum[3 * p + 2]);
        out[x + 2 * p] = byte(0.299 * R + 0.587 * G + 0.114 * B);
        cb += -0.168736 * R - 0.331264 * G + 0.5 * B; cr += 0.5 * R - 0.418688 * G - 0.081312 * B;
      }
      out[x + 1] = byte(128 + cb / 2); out[x + 3] = byte(128 + cr / 2);
    }
    return out;
  });
  return [w, h, rows];
}
