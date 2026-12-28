// S-FOCUSMERGE: Focus Stacking's one picture of its frames, in the place of the image library's merge
// (docs/hle-gaps/4.3.md 4.3.105; E143, D unless tagged). REC_IMAGE hands the library all the frames of a record request
// of Mode 4108 whose shots' records have the kind 19, as the library's kind 5 (0x50547c5c). Its stages (0x5049e976)
// develop the reference, the first shot, to 4480 x 3360 and each other frame to 4736 x 3616, 128 more a side for the
// alignment (0x5049ea98..0x5049eaa3), each from an area of the Bayer frame of that very size (0x5049eec5..0x5049eed9)
// in the middle of the 5184 x 3888 a still has; warp each onto the reference (0x504a02ce); and merge it into the
// picture so far by a map of weights. The last stage makes the file's size of the 4480 x 3360 (0x504a145d): the merged
// picture shows the middle 4480 / 5184 of its frames, at their size.
// The DSP's jobs do the pixels, which no DSP model of the lab runs. Here (the lab's own arithmetic, no evidence of the
// camera's weights) a frame's local contrast is measured from its pixels alone, a block at a time, and where it is
// higher than the picture's so far the block is taken from the frame, with weights that run linearly from one block's
// middle to the next. Neither the frames' focus distances nor the scene's layers are read. No alignment: the lab's lens
// has the same magnification at each focus, so its frames lie on each other already (a subject that moves is taken as
// it stands in the frame each block comes from). No firmware, no session: plain arrays.
export const STACK = { frame: [5184, 3888], merged: [4480, 3360] };
export const BLOCK = 8;                  // pixels of the planes merged, a side (of a drawing at the live view's size)
const MARGIN = 1.02;                     // a frame is taken where its contrast is this much higher: a flat block stays

// The part of the frame a merged picture shows, as a window of scene.mjs: the middle STACK.merged of the part `window`
// the frames were taken with (the Digital Tele-converter's; null: all)
export function stackWindow(window = null) {
  const { at, part } = window ?? { at: [0.5, 0.5], part: 1 };
  return { at: [...at], part: part * STACK.merged[0] / STACK.frame[0] };
}
// The local contrast of the planes [R, G, B] (w x h) by blocks: the mean of |4 p - its four neighbours| of the light
// (its square root, near to what the file shows), over each block and its eight neighbours. {cols, rows, map}
export function contrast([R, G, B], w, h, block = BLOCK) {
  const cols = Math.ceil(w / block), rows = Math.ceil(h / block);
  const sum = new Float64Array(cols * rows), count = new Float64Array(cols * rows);
  const line = (y, out) => {
    for (let x = 0, i = y * w; x < w; x++, i++) {
      out[x] = Math.sqrt(Math.max(0, 0.299 * R[i] + 0.587 * G[i] + 0.114 * B[i]));
    }
    return out;
  };
  let [up, at, down] = [new Float32Array(w), line(0, new Float32Array(w)), h > 1 ? line(1, new Float32Array(w)) : null];
  for (let y = 1; y < h - 1; y++) {
    [up, at, down] = [at, down, line(y + 1, up)];
    const row = Math.floor(y / block) * cols;
    for (let x = 1; x < w - 1; x++) {
      const b = row + Math.floor(x / block);
      sum[b] += Math.abs(4 * at[x] - at[x - 1] - at[x + 1] - up[x] - down[x]); count[b]++;
    }
  }
  const map = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let s = 0, n = 0;
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) {
      for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) {
        s += sum[y * cols + x]; n += count[y * cols + x];
      }
    }
    map[r * cols + c] = n ? s / n : 0;
  }
  return { cols, rows, map };
}
// The merge, a frame at a time: add([R, G, B], gain) takes a frame's planes (w x h, times gain) into the picture,
// `planes`; taken[k]: the share of the blocks frame k was the sharpest in when it was added
export class FocusMerge {
  constructor(w, h, block = BLOCK) {
    Object.assign(this, { w, h, block, planes: [0, 1, 2].map(() => new Float32Array(w * h)), best: null, taken: [] });
  }
  add(frame, gain = 1) {
    const { w, h, block, planes } = this, lit = gain === 1 ? frame : frame.map((p) => p.map((v) => v * gain));
    const { cols, rows, map } = contrast(lit, w, h, block);
    if (this.best === null) {
      planes.forEach((p, c) => { for (let i = 0; i < p.length; i++) p[i] = frame[c][i] * gain; });
      this.best = map;
      this.taken.push(1);
      return;
    }
    const mask = new Float32Array(cols * rows);
    let n = 0;
    for (let b = 0; b < map.length; b++) {
      if (map[b] > this.best[b] * MARGIN && map[b] > 0) { mask[b] = 1; this.best[b] = map[b]; n++; }
    }
    this.taken.push(n / map.length);
    if (!n) return;
    // each pixel's place between the blocks' middles
    const place = (v, last) => {
      const q = Math.min(last, Math.max(0, (v + 0.5) / block - 0.5));
      const i = Math.min(Math.floor(q), Math.max(0, last - 1));
      return [i, q - i];
    };
    const xs = Array.from({ length: w }, (_, x) => place(x, cols - 1));
    const xi = Int32Array.from(xs, ([i]) => i), xf = Float32Array.from(xs, ([, f]) => f);
    const right = cols > 1 ? 1 : 0, below = rows > 1 ? cols : 0;
    for (let y = 0; y < h; y++) {
      const [r, f] = place(y, rows - 1), o = r * cols;
      for (let x = 0, i = y * w; x < w; x++, i++) {
        const a = o + xi[x], g = xf[x];
        const k = (mask[a] * (1 - g) + mask[a + right] * g) * (1 - f)
          + (mask[a + below] * (1 - g) + mask[a + below + right] * g) * f;
        if (k > 0) for (let c = 0; c < 3; c++) planes[c][i] += (frame[c][i] * gain - planes[c][i]) * k;
      }
    }
  }
}
