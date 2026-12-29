// The image engine's jobs 3 to 7 as functions: Focus Stacking's warp, its pyramid, the choice between two frames and
// the way back (E143, E146 and E147, whose programs of these jobs are the same bytes; docs/hle-gaps/4.3.md 4.3.123).
// Planes are bytes, a row of `pitch` each; the sizes are the picture's. Byte for byte what the programs give within the
// picture's width, in a stack of three frames of a session and on planes of noise (X, on the lab's DSP core:
// test/test_focusdsp.mjs programs). Pure: no firmware, no session.
//
//   job 3  warp    a frame of 4736 x 3616 moved onto the picture so far, 4480 x 3360, by whole pixels a block
//   job 4  split   a level of the pyramid: the picture halved, and what the halved one lacks (the detail, 128 none)
//   job 5  weigh   where the frame's detail is larger than the largest so far, as weights of 0 to 128
//   job 6  blend   the stack's level and the frame's by those weights, in place
//   job 7  join    a level put back on the picture below it
const clampAt = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);

// The plane of w x h halved both ways into out: 5 x 5 of 1 4 6 4 1 round (2x, 2y), the edges repeated, rounded once
export function halve(src, pitch, w, h, out, outPitch) {
  const hw = w >> 1, hh = h >> 1, ring = Array.from({ length: 5 }, () => new Int32Array(hw)), held = new Int32Array(5).fill(-1);
  const row = (y) => {
    const r = ring[y % 5];
    if (held[y % 5] === y) return r;
    held[y % 5] = y;
    const o = y * pitch;
    for (let x = 0; x < hw; x++) {
      const i = 2 * x;
      if (i >= 2 && i + 2 < w) r[x] = src[o + i - 2] + src[o + i + 2] + 4 * (src[o + i - 1] + src[o + i + 1]) + 6 * src[o + i];
      else r[x] = src[o + clampAt(i - 2, w)] + src[o + clampAt(i + 2, w)] + 4 * (src[o + clampAt(i - 1, w)] + src[o + clampAt(i + 1, w)]) + 6 * src[o + i];
    }
    return r;
  };
  for (let y = 0; y < hh; y++) {
    const [a, b, c, d, e] = [-2, -1, 0, 1, 2].map((k) => row(clampAt(2 * y + k, h))), o = y * outPitch;
    for (let x = 0; x < hw; x++) out[o + x] = (a[x] + e[x] + 4 * (b[x] + d[x]) + 6 * c[x] + 128) >> 8;
  }
}

// The rows of a plane of (w / 2) x (h / 2) enlarged by two, one after the other from the first: an even place takes 1 6
// 1 eighths of its neighbours, an odd one the mean of two, both ways in one rounding, the edges repeated. next() is the
// row y as values of 0..255
export function enlarged(small, pitch, w, h) {
  const hw = w >> 1, hh = h >> 1, ring = [0, 1, 2].map(() => new Int32Array(w)), held = [-1, -1, -1], out = new Int32Array(w);
  const row = (y) => {
    const r = ring[y % 3];
    if (held[y % 3] === y) return r;
    held[y % 3] = y;
    const o = y * pitch;
    for (let x = 0; x < hw; x++) {
      const v = small[o + x], n = small[o + (x + 1 < hw ? x + 1 : x)];
      r[2 * x] = small[o + (x ? x - 1 : 0)] + 6 * v + n;
      r[2 * x + 1] = 4 * (v + n);
    }
    return r;
  };
  let y = 0;
  return () => {
    const i = y >> 1, c = row(i), n = row(clampAt(i + 1, hh));
    if (y & 1) for (let x = 0; x < w; x++) out[x] = (4 * (c[x] + n[x]) + 32) >> 6;
    else { const p = row(clampAt(i - 1, hh)); for (let x = 0; x < w; x++) out[x] = (p[x] + 6 * c[x] + n[x] + 32) >> 6; }
    y++;
    return out;
  };
}

// Job 4 on one plane: the halved picture into `half`, and detail = 128 + picture - the halved one enlarged, held to
// 0..255
export function split(src, pitch, w, h, { detail, half, outPitch, halfPitch }) {
  halve(src, pitch, w, h, half, halfPitch);
  const next = enlarged(half, halfPitch, w, h);
  for (let y = 0; y < h; y++) {
    const e = next(), i = y * pitch, o = y * outPitch;
    for (let x = 0; x < w; x++) { const v = 128 + src[i + x] - e[x]; detail[o + x] = v < 0 ? 0 : v > 255 ? 255 : v; }
  }
}

// Job 7 on one plane: detail - 128 + the smaller picture enlarged, held to 0..255. put(at, v): where the byte goes
export function join(detail, pitch, small, smallPitch, w, h, out, outPitch, step = 1) {
  const next = enlarged(small, smallPitch, w, h);
  for (let y = 0; y < h; y++) {
    const e = next(), i = y * pitch, o = y * outPitch;
    for (let x = 0; x < w; x++) { const v = detail[i + x] - 128 + e[x]; out[o + x * step] = v < 0 ? 0 : v > 255 ? 255 : v; }
  }
}
// Job 7's last run: the chroma of the level below, [Cb, Cr], enlarged alone (it has no detail of this level) into the
// odd bytes of the 16-bit samples, Cb at an even x and Cr at the odd one after it, both from the even place
export function joinChroma([cb, cr], smallPitch, w, h, out, outPitch) {
  const a = enlarged(cb, smallPitch, w, h), b = enlarged(cr, smallPitch, w, h);
  for (let y = 0; y < h; y++) {
    const u = a(), v = b(), o = y * outPitch;
    for (let x = 0; x < w; x += 2) { out[o + 2 * x + 1] = u[x]; out[o + 2 * x + 3] = v[x]; }
  }
}

// the sum over 3 x 3 places of a w x h map of small numbers, the edges repeated
function around(map, w, h) {
  const out = new Uint8Array(w * h), rows = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) rows[i] = map[x ? i - 1 : i] + map[i] + map[x + 1 < w ? i + 1 : i];
  }
  for (let y = 0, i = 0; y < h; y++) {
    const up = y ? w : 0, down = y + 1 < h ? w : 0;
    for (let x = 0; x < w; x++, i++) out[i] = rows[i - up] + rows[i] + rows[i + down];
  }
  return out;
}
// Job 5, on the luma alone: detail the frame's, best the largest contrast so far (read and written), mask 0..128 of the
// frame's place (0: not covered). weight becomes 0..128 a place, half.weight (the last level, for the remainder) the
// same at half size by half.mask, whose last row the program takes from two rows above it (X, for 48 and for 210 rows)
export function weigh(detail, pitch, w, h, { best, mask, maskPitch, weight, half = null }) {
  const n = new Uint8Array(w * h);
  for (let y = 0, k = 0; y < h; y++) {
    const o = y * pitch;
    for (let x = 0; x < w; x++, k++) {
      const v = detail[o + x], c = v < 128 ? 128 - v : v - 128;
      if (c > best[o + x]) { n[k] = 1; best[o + x] = c; }
    }
  }
  const m = around(n, w, h);
  for (let i = 0; i < m.length; i++) m[i] = m[i] > 4 ? 1 : 0;
  const k = around(m, w, h);
  for (let y = 0, i = 0; y < h; y++) {
    const o = y * maskPitch;
    for (let x = 0; x < w; x++, i++) weight[o + x] = (((k[i] * 1820 + 64) >> 7) * mask[o + x] + 64) >> 7;
  }
  if (!half) return;
  const hw = w >> 1, hh = h >> 1, q = new Uint8Array(hw * hh);
  for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < hw; x++, i++) { const a = 2 * y * w + 2 * x; q[i] = m[a] + m[a + 1] + m[a + w] + m[a + w + 1]; }
  const K = around(q, hw, hh);
  for (let y = 0, i = 0; y < hh; y++) {
    const o = y * half.pitch, m2 = (y < hh - 1 ? y : hh - 3) * half.pitch;
    for (let x = 0; x < hw; x++, i++) half.weight[o + x] = (((K[i] * 1820 + 256) >> 9) * half.mask[m2 + x] + 64) >> 7;
  }
}

// Job 6 on one plane, in place: 128 replaces the stack's value wholly, 0 keeps it
export function blend(stack, frame, weight, pitch, w, h, weightPitch = pitch) {
  for (let y = 0; y < h; y++) {
    const o = y * pitch, q = y * weightPitch;
    for (let x = 0; x < w; x++) { const g = weight[q + x]; if (g) stack[o + x] = (frame[o + x] * g + stack[o + x] * (128 - g) + 64) >> 7; }
  }
}

// Job 3. The field: COLS x ROWS vectors {down, right, ...} of 8 bytes, in 1/16 pixel, at nodes `across` and `below`
// pixels apart, the first at (x, y) of the source (warpGrid, the setter's arithmetic, 0x50426f41..0x50426fc2)
export const COLS = 22, ROWS = 16;
export function warpGrid({ sw, sh, w, h }) {
  const across = Math.trunc((w / 4 - 96) / (COLS - 1)) * 4, below = Math.trunc((h / 4 - 96) / (ROWS - 1)) * 4;
  const first = (v, n, step, s) => Math.trunc((Math.trunc(v / 4) - 96 - step / 4 * (n - 1)) / 2) * 4 + Math.trunc((s - v) / 2) + 192;
  return { across, below, x: first(w, COLS, across, sw), y: first(h, ROWS, below, sh) };
}
const PLACE = 32, SHARED = 16, MARGIN = 128, MIDDLE = 120;    // (a block's side is PLACE + SHARED, its middle MIDDLE + 32 k)
// the whole-pixel displacement of each block, {rows, cols, down, right}
export function warpBlocks(field, size) {
  const G = warpGrid(size), cols = Math.ceil(size.w / PLACE) + 1, rows = Math.ceil(size.h / PLACE) + 1;
  const down = new Int16Array(rows * cols), right = new Int16Array(rows * cols), v = new DataView(field.buffer, field.byteOffset);
  const inX = Math.floor((32768 + G.across / 2) / G.across), inY = Math.floor((32768 + G.below / 2) / G.below);
  const place = (k, at, step, n) => {
    const d = MIDDLE + PLACE * k - at, i = Math.floor(d / step);
    return i < 0 ? [0, 0, 0] : i >= n - 1 ? [n - 1, n - 1, 0] : [i, i + 1, d - i * step];
  };
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
    const [r0, r1, fy] = place(j, G.y, G.below, ROWS), [c0, c1, fx] = place(k, G.x, G.across, COLS);
    // (the shares in 1/32768 by the setter's 32768 / spacing; each product is rounded by itself, in the program's
    // order: the upper node's value moved across, the step down moved across, and that step's share)
    const mean = (q) => {
      const at = (r, c) => v.getInt16(8 * (r * COLS + c) + 2 * q, true), share = (d, w) => d * w + 16384 >> 15;
      const a = at(r0, c0), b = at(r0, c1), left = at(r1, c0) - a, right = at(r1, c1) - b;
      return a + share(b - a, fx * inX) + share(left + share(right - left, fx * inX), fy * inY);
    };
    down[j * cols + k] = (mean(0) + 8) >> 4;
    right[j * cols + k] = (mean(1) + 8) >> 4;
  }
  return { rows, cols, down, right };
}
// a plane warped by the blocks B: unit 1 for the luma, 2 for a chroma plane of half the size, whose samples lie `step`
// bytes apart from `from` in the source (the two chroma of a pair)
export function warpPlane(src, { from = 0, step = 1, pitch, sw, sh }, B, w, h, out, outPitch, unit = 1) {
  const P = PLACE / unit, S = SHARED / unit, M = MARGIN / unit, half = (d) => (unit === 1 ? d : Math.max(-64, Math.min(64, d < 0 ? -((1 - d) >> 1) : (d + 1) >> 1)));
  const line = new Int32Array(w), other = new Int32Array(w);
  // the row y of the blocks' row j, each block's pixels; the shared columns mixed, times S
  const fill = (j, y, to) => {
    for (let k = 1, x0 = 0; x0 < w; k++, x0 += P) {
      const at = (q) => {
        const b = j * B.cols + q, sy = clampAt(y + M + half(B.down[b]), sh), dx = M + half(B.right[b]);
        return [from + sy * pitch, dx];
      };
      const [o, dx] = at(k), [p, px] = at(k - 1), end = Math.min(w, x0 + P);
      for (let x = x0, i = 0; x < end; x++, i++) {
        const v = src[o + clampAt(x + dx, sw) * step];
        to[x] = i < S ? src[p + clampAt(x + px, sw) * step] * (S - i) + v * i : v * S;
      }
    }
  };
  const bits = unit === 1 ? 8 : 6, round = 1 << bits - 1;
  for (let y = 0; y < h; y++) {
    const j = Math.floor(y / P) + 1, i = y % P, o = y * outPitch;
    fill(j, y, line);
    if (i < S) {
      fill(j - 1, y, other);
      for (let x = 0; x < w; x++) out[o + x] = (other[x] * (S - i) + line[x] * i + round) >> bits;
    } else for (let x = 0; x < w; x++) out[o + x] = (line[x] + S / 2) >> bits / 2;
  }
}
