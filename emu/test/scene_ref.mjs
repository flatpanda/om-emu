// S-SCENE's renderFrame in its plain form: every layer drawn and blurred over the whole frame, every value through
// Math.pow, nothing kept between frames. It is the renderer src/lab/scene.mjs had until 2026-12-23, unchanged but for
// its imports; test_scene.mjs holds the fast one to its bytes and times the two. Not used by the lab.
import { PATTERNS, exposureOf, cocMm } from '../src/lab/scene.mjs';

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
  for (const layer of scene.layers) {
    const pat = PATTERNS[layer.pattern];
    const z = layer.depth_m, shift = layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s;
    // world metres per pixel at this layer's distance (pinhole projection)
    const mPerPx = mmPerPx * z / f;
    // wrap moving layers so they keep crossing the frame
    const span = w * mPerPx * 1.25;
    for (let y = 0; y < h; y++) {
      const Y = (h / 2 - y) * mPerPx;
      for (let x = 0; x < w; x++) {
        let X = (x - w / 2) * mPerPx - shift;
        if (layer.speed) X = ((X % span) + span * 1.5) % span - span / 2;
        pat(X, Y, px);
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
  // exposure, noise, transfer curve (gamma 1/2.2), full-range BT.601
  let seed = (frame * 2654435761) >>> 0 || 1;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const sigma = 0.002 + 0.004 * Math.sqrt(exp.iso / 100);
  const gain = exp.exposure;
  const enc = (v) => 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2);
  const Yp = new Uint8Array(np), Cb = new Float32Array(np), Cr = new Float32Array(np);
  for (let i = 0; i < np; i++) {
    const n = (rnd() + rnd() + rnd() - 1.5) * sigma;
    const r = enc(R[i] * gain + n), g = enc(G[i] * gain + n), b = enc(B[i] * gain + n);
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
