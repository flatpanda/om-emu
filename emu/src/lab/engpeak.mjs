// S-ENGPEAK: the peaking's outline in the live view of the kind-3 VSC (E118, E120, E122; docs/hle-gaps/4.2.md 4.2.26).
// Those VSCs have no peaking unit. MVR_IMG hands the picture's buffer to the image engine as job 14 (E122 0x50550f94,
// through 0x505330f2 and 0x5054bce1 to the job's wrapper 0x50478817; D), whose setter 0x504793bc puts the buffer, the
// threshold, the offset and the colour in program 15's window; the program draws the outline into the buffer. MVR does
// not run here, and the engine's program takes seconds of the host for one picture, so the lab draws the same outline
// into S-SCENE's frame before it goes to the buffer.
//
// What is drawn is the program's, byte for byte (X, test/test_peaking3.mjs, which runs the camera's own program 15 in
// the emulated engine; four pairings the emulator has not measured are allowed there, by name):
//   Y goes through a curve, c(y) = y x 78 / 128 up to 209 and 127 + (y - 209) x 22 / 128 above, to the nearest, a half
//   to the even one. sum = 36 c - 6 (the four beside) - 2 (the four two away) - (the four diagonal ones), the picture's
//   edge pixels repeated outside it. |sum| past the threshold: the pixel's Y is the colour's, and where its x is even
//   the pair's Cb and Cr are too. Every other pixel's Y has the offset added, within 0..255.
// The threshold by the Sv and the level, the offset by the colour and 'Image Brightness Adj.' and the colour are the
// firmware's tables, found by facts-system.mjs enginePeaking and read from its memory.
// Assumed (I): the picture has the size it is shown at when the program draws in it.
import { enginePeaking } from '../fw/facts-system.mjs';

// (up: a half rounded up, for the test's control)
const nearest = (x, up) => { const q = x >> 7, r = x & 127; return q + (r > 64 || (r === 64 && (up || q & 1)) ? 1 : 0); };
export const curveOf = (up = false) => Int32Array.from({ length: 256 }, (_, y) => (y <= 209 ? nearest(y * 78, up) : 127 + nearest((y - 209) * 22, up)));
const CURVE = curveOf();
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const rules = new WeakMap();
const tablesOf = (img) => { if (!rules.has(img)) rules.set(img, enginePeaking(img)); return rules.get(img); };

// The setter's part (E122 0x504793e8..0x50479492): { threshold, offset, colour: [Y, Cb, Cr] } of { sv, level, colour, highlight }
export function engineParams({ image, sim }, { sv, level, colour, highlight }) {
  const F = tablesOf(image), u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
  const c = clamp(colour - 1, 0, 3), l = clamp(level - 1, 0, 2), h = clamp(highlight, 0, 1);
  let i = 0;
  while (i < F.steps && (sv & 0xFFFF) >= u16(F.limits + 2 * i)) i++;
  return { threshold: u16(F.thresholds + F.row * l + 2 * i), offset: u16(F.offsets + 4 * c + 2 * h) << 16 >> 16, colour: [...sim.read(F.colours + 4 * c, 3)] };
}

// The program's part: a frame [w, h, rows of YC422] with the outline drawn in, new rows
export function engineOutline([w, h, rows], { threshold, offset, colour }, curve = CURVE) {
  const c = rows.map((r) => { const o = new Int32Array(w + 4); for (let x = -2; x < w + 2; x++) o[x + 2] = curve[r[2 * clamp(x, 0, w - 1)]]; return o; });
  const row = (y) => c[clamp(y, 0, h - 1)];
  return [w, h, rows.map((r, y) => {
    const out = r.slice(0, 2 * w), a = row(y - 2), b = row(y - 1), m = c[y], d = row(y + 1), e = row(y + 2);
    for (let x = 0, p = 2; x < w; x++, p++) {
      const sum = 36 * m[p] - 6 * (m[p - 1] + m[p + 1] + b[p] + d[p]) - 2 * (m[p - 2] + m[p + 2] + a[p] + e[p]) - (b[p - 1] + b[p + 1] + d[p - 1] + d[p + 1]);
      if (sum > threshold || -sum > threshold) {
        out[2 * x] = colour[0];
        if (!(x & 1)) { out[2 * x + 1] = colour[1]; if (x + 1 < w) out[2 * x + 3] = colour[2]; }
      } else if (offset) out[2 * x] = clamp(r[2 * x] + offset, 0, 255);
    }
    return out;
  })];
}

// The part of a frame at `from` of the size `src`, made `size` large: the mean of the pixels under each one
export function shownPart([, , rows], [fx, fy], [sw, sh], [w, h]) {
  const spans = (n, m) => Array.from({ length: m }, (_, i) => { const a = Math.floor(i * n / m); return [a, Math.max(a + 1, Math.floor((i + 1) * n / m))]; });
  const xs = spans(sw, w), cs = spans(sw, w >> 1).map(([a, b]) => [a >> 1, Math.max((a >> 1) + 1, b >> 1)]), ys = spans(sh, h);
  return [w, h, ys.map(([y0, y1]) => {
    const n = y1 - y0, luma = new Float64Array(sw), cb = new Float64Array(sw >> 1), cr = new Float64Array(sw >> 1), out = new Uint8Array(2 * w);
    for (let y = y0; y < y1; y++) {
      const r = rows[fy + y];
      for (let x = 0, p = 2 * fx; x < sw; x++, p += 2) luma[x] += r[p];
      for (let x = 0, p = 2 * fx; x < sw >> 1; x++, p += 4) { cb[x] += r[p + 1]; cr[x] += r[p + 3]; }
    }
    const mean = (v, [a, b]) => { let s = 0; for (let i = a; i < b; i++) s += v[i]; return Math.round(s / (n * (b - a))); };
    xs.forEach((s, x) => { out[2 * x] = mean(luma, s); });
    cs.forEach((s, x) => { out[4 * x + 1] = mean(cb, s); out[4 * x + 3] = mean(cr, s); });
    return out;
  })];
}
