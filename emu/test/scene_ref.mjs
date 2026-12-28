// S-SCENE's renderFrame in its plain form: every layer drawn and blurred over the whole frame, every value through
// Math.pow, nothing kept between frames. It is the renderer src/lab/scene.mjs had until 2026-12-23, but for its imports
// and the noise, a sensor's since 2026-12-27 (A-SCENENOISE-1); test_scene.mjs holds the fast one to its bytes and times the two. Not used by the lab.
import { PATTERNS, LEVELS, exposureOf, cocMm, layersByDepth, roundOf } from '../src/lab/scene.mjs';
import { NORMAL, BLOTCH, UNIT, GREEN_OF_RED, GREEN_OF_BLUE, rootNoise } from '../src/lab/scenenoise.mjs';

const SENSOR_MM = [17.4, 13.0];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Separable box blur of radius r (pixels, fractional by blending) along x or y of a float plane, in place.
function boxBlur(src, w, h, r, axis, tmp) {
  if (r < 0.5) return;
  const ri = Math.floor(r), frac = r - ri, n = axis === 0 ? w : h, lines = axis === 0 ? h : w;
  const step = axis === 0 ? 1 : w, lstep = axis === 0 ? w : 1;
  const norm = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = l * lstep;
    for (let i = 0; i < n; i++) tmp[i] = src[base + i * step];
    // running sum over [i - ri, i + ri] with the edge pixels repeated, plus frac of the two next ones
    const at = (i) => tmp[i < 0 ? 0 : i >= n ? n - 1 : i];
    let sum = 0;
    for (let k = -ri; k <= ri; k++) sum += at(k);
    for (let i = 0; i < n; i++) {
      src[base + i * step] = (sum + frac * (at(i - ri - 1) + at(i + ri + 1))) * norm;
      sum += at(i + ri + 1) - at(i - ri);
    }
  }
}

export function renderFrame(scene, width, height, t_s, frame, scale = 2) {
  const w = Math.ceil(width / scale), h = Math.ceil(height / scale), np = w * h;
  const R = new Float32Array(np), G = new Float32Array(np), B = new Float32Array(np);
  const lr = new Float32Array(np), lg = new Float32Array(np), lb = new Float32Array(np), la = new Float32Array(np);
  const tmp = new Float32Array(Math.max(w, h)), px = new Float64Array(4);
  const { focal_mm: f } = scene.lens, exp = exposureOf(scene), lens = { ...scene.lens, aperture: exp.aperture };
  const mmPerPx = SENSOR_MM[0] / w;
  for (const layer of layersByDepth(scene)) {
    const pat = PATTERNS[layer.pattern];
    const z = layer.depth_m, shift = layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s;
    // world metres per pixel at this layer's distance (pinhole projection)
    const mPerPx = mmPerPx * z / f;
    // wrap moving layers so they keep crossing the frame
    const span = roundOf(layer, w * mPerPx);
    for (let y = 0; y < h; y++) {
      const Y = (h / 2 - y) * mPerPx;
      for (let x = 0; x < w; x++) {
        let X = (x - w / 2) * mPerPx - shift;
        if (layer.speed) X = ((X % span) + span * 1.5) % span - span / 2;
        pat(X, Y, px, mPerPx);
        const a = px[3], i = y * w + x;
        lr[i] = px[0] * a; lg[i] = px[1] * a; lb[i] = px[2] * a; la[i] = a;
      }
    }
    // defocus (box blur x3 ~ a Gaussian of the circle of confusion's radius) and motion smear over the exposure
    const blurPx = cocMm(lens, z) / mmPerPx / 2;
    const smearPx = Math.abs(layer.speed * exp.shutter_s) / mPerPx;
    for (const plane of [lr, lg, lb, la]) {
      for (let k = 0; k < 3; k++) { boxBlur(plane, w, h, blurPx / Math.sqrt(3), 0, tmp); boxBlur(plane, w, h, blurPx / Math.sqrt(3), 1, tmp); }
      boxBlur(plane, w, h, smearPx / 2, 0, tmp);
    }
    for (let i = 0; i < np; i++) { const k = 1 - la[i]; R[i] = R[i] * k + lr[i]; G[i] = G[i] * k + lg[i]; B[i] = B[i] * k + lb[i]; }
  }
  // exposure, noise (A-SCENENOISE-1, src/lab/scenenoise.mjs: its numbers and its table of the normal distribution are
  // shared, the rest is written out), transfer curve (gamma 1/2.2), full-range BT.601
  const draws = (start) => { let seed = start >>> 0 || 1; return () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed; }; };
  const normal = (draw, k) => NORMAL[Math.floor(draw / 1024 ** k) % 1024];
  // the blotches: white noise on a lattice of 4 pixels, one node more on each side, smoothed by 1 2 1 each way; two
  // pixels each way share a value, at a node or half way to the next
  const node = draws(frame * 2246822507), nw = Math.floor((w - 1) / 4) + 4, nh = Math.floor((h - 1) / 4) + 4, white = Array.from({ length: nw * nh }, () => { const d = node(); return [normal(d, 0), normal(d, 1)]; });
  const smooth = (c, i, j) => { let sum = 0; for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) sum += (2 - Math.abs(dx)) * (2 - Math.abs(dy)) * white[(j + 1 + dy) * nw + i + 1 + dx][c]; return sum; };
  const nodes = [0, 1].map((c) => Array.from({ length: (nw - 2) * (nh - 2) }, (_, k) => smooth(c, k % (nw - 2), Math.floor(k / (nw - 2)))));
  const blotch = (c, x, y) => {                                                    // (64 times it)
    const i = Math.floor(x / 4), j = Math.floor(y / 4), di = x % 4 > 1 ? 1 : 0, dj = y % 4 > 1 ? 1 : 0, at = (q, r) => nodes[c][r * (nw - 2) + q];
    return at(i, j) + at(i + di, j) + at(i, j + dj) + at(i + di, j + dj);
  };
  const grain = draws(frame * 2654435761), noise = rootNoise(scene.exposure.noise === 'off' ? null : exp.iso), gain = exp.exposure;
  const enc = (v) => Math.fround(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2));
  // light with the noise n on its root, the root in whole LEVELS
  const shown = (v, c, n) => { const s = Math.max(0, Math.floor((Math.sqrt(Math.max(0, v) + noise[c].floor) + n) * LEVELS + 0.5)) / LEVELS; return enc(s ** 2 - noise[c].lift); };
  const Yp = new Uint8Array(np), Cb = new Float64Array(np), Cr = new Float64Array(np);
  for (let i = 0; i < np; i++) {
    const d = grain(), x = i % w, y = Math.floor(i / w);
    const slowR = blotch(0, x, y) * (noise[0].root * (BLOTCH * UNIT / 64)), slowB = blotch(1, x, y) * (noise[2].root * (BLOTCH * UNIT / 64));
    const r = shown(R[i] * gain, 0, noise[0].root * normal(d, 0) + slowR);
    const g = shown(G[i] * gain, 1, noise[1].root * normal(d, 1) - (GREEN_OF_RED * slowR + GREEN_OF_BLUE * slowB));
    const b = shown(B[i] * gain, 2, noise[2].root * normal(d, 2) + slowB);
    Yp[i] = clamp(Math.round(0.299 * r + 0.587 * g + 0.114 * b), 0, 255);
    Cb[i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    Cr[i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  }
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = new Uint8Array(2 * width), sy = Math.min(h - 1, Math.floor(y / scale));
    for (let x = 0; x < width; x += 2) {
      const i0 = sy * w + Math.min(w - 1, Math.floor(x / scale)), i1 = sy * w + Math.min(w - 1, Math.floor((x + 1) / scale));
      row[2 * x] = Yp[i0];
      row[2 * x + 1] = clamp(Math.round((Cb[i0] + Cb[i1]) / 2), 0, 255);
      row[2 * x + 2] = Yp[i1];
      row[2 * x + 3] = clamp(Math.round((Cr[i0] + Cr[i1]) / 2), 0, 255);
    }
    rows.push(row);
  }
  return [width, height, rows];
}
