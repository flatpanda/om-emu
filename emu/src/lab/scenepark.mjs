// The park of S-SCENE's presets static and moving (scene.mjs PRESETS), drawn by rule: no picture file, no table of
// pixels. Harness's own, no firmware evidence. Each pattern gives reflectance r, g, b (linear light) and opacity at
// X, Y (m) on its layer's plane, as scene.mjs PATTERNS says.
//
//   sky     200 m  the sky with clouds, two ridges in haze, a lake with a boathouse and trees on its far shore, the
//                  meadow with a path from there to the camera
//   trees   8 m    trees of four kinds, bushes, a bench, and their shadows on the ground (under half opaque, so that S1
//                  and the picture see the meadow through them)
//   post    1.5 m  a signpost: two boards with lettering, the lower one across the frame's middle, so that the start
//                  AF point and a long lens find it; birch and boathouse stand clear of it on the left
//   rider   8 m    a cyclist and the path under the wheels (the same all along, for it moves with the rider)
//   ball    1.5 m  a beach ball, crossing the frame's middle
//
// The eye is EYE m above level ground, the horizon at Y = 0: ground at distance d shows on the plane of a layer at z at
// Y = -EYE z / d. So the background's plane holds everything farther away than its trees' feet at the right place and
// size, and the shadows of the trees lie on its meadow. The sun is on the left, above and behind the camera.
//
// A pattern draws a strip: n points of one Y, their X in the buffer X, the result in R, G, B and A. s is the distance
// between two pixels there (m; 0: points without a size): detail finer than a pixel fades to its mean, and an edge is
// one pixel wide instead of a stair. The parts of a strip are laid from the front to the back: R, G, B gather light
// times opacity, A the opacity, and a point that is full takes nothing more. A point's result depends on its own X, Y
// and s alone, not on the strip it is asked in (PATTERNS asks single points, test/test_scene.mjs compares the two).

const EYE = 1.6, FULL = 0.996, INF = Infinity;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x) => { let h = Math.imul(x | 0, 0x9E3779B1) ^ 0x85EBCA6B; h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const hash2 = (x, y) => hash(Math.imul(x, 0x1F123BB5) ^ Math.imul(y, 0x5F356495));
const cover = (d, s) => (s > 0 ? clamp01(d / s + 0.5) : d > 0 ? 1 : 0);      // of a pixel d m inside an edge

// ---- the strip's buffers. H: a height or a shade for each point; K: the light and opacity a reflection is laid under
let size = 0, X = null, R = null, G = null, B = null, A = null, H = null, K = null;
function room(n) {
  if (lattice === null) makeLattice();
  if (n <= size) return;
  size = n;
  [X, R, G, B, A, H] = Array.from({ length: 6 }, () => new Float64Array(n));
  K = new Float64Array(5 * n);
}
// The points of a strip of n that lie between two X: from FROM up to TO, some outside perhaps, none left out. rising: the
// strip's own X go up (a moving layer's wrap round); a reflection's lie within `slack` m of them, which K keeps then
let FROM = 0, TO = 0, rising = false, slack = 0;
function search(n, x) {
  const V = slack > 0 ? K : X, at = slack > 0 ? 4 * n : 0;
  let a = 0, b = n;
  while (a < b) { const m = (a + b) >> 1; if (V[at + m] < x) a = m + 1; else b = m; }
  return a;
}
function span(n, lo, hi) {
  if (!rising) { FROM = 0; TO = n; return; }
  FROM = search(n, lo - slack); TO = Math.min(n, search(n, hi + slack) + 1);
}
const clear = (n) => { R.fill(0, 0, n); G.fill(0, 0, n); B.fill(0, 0, n); A.fill(0, 0, n); };
const lay = (i, r, g, b, a) => { const k = a * (1 - A[i]); R[i] += r * k; G[i] += g * k; B[i] += b * k; A[i] += k; };

// ---- noise: smooth, 0..1, over a lattice of 256 x 256 hashed values, repeated. A place's two values and the two below
// them lie side by side, a pair for each of the 257 columns
let lattice = null;
function makeLattice() {
  lattice = new Float32Array(514 * 256);
  for (let j = 0, o = 0; j < 256; j++) for (let i = 0; i < 257; i++) { lattice[o++] = hash(j * 256 + (i & 255) + 9973); lattice[o++] = hash(((j + 1) & 255) * 256 + (i & 255) + 9973); }
}
function noise(x, y) {
  const N = lattice, xi = Math.floor(x), yi = Math.floor(y), o = (yi & 255) * 514 + 2 * (xi & 255);
  let u = x - xi, v = y - yi;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
  const p = N[o], q = N[o + 1], t = p + (N[o + 2] - p) * u;
  return t + (q + (N[o + 3] - q) * u - t) * v;
}
// the same noise along a strip: row k of ROWS holds the lattice blended at one y, on(k, x) reads it there
const ROWS = 25, rowY = new Float64Array(ROWS).fill(NaN), rows = new Float32Array(ROWS * 257);
function row(k, y) {
  if (rowY[k] === y) return;
  const N = lattice, yi = Math.floor(y), e = k * 257;
  let v = y - yi, o = (yi & 255) * 514;
  v *= v * (3 - 2 * v);
  for (let i = 0; i < 257; i++, o += 2) rows[e + i] = N[o] + (N[o + 1] - N[o]) * v;
  rowY[k] = y;
}
// the same where on(k, x) is asked between a and b alone, a few places of the 257 mostly; not kept for the next strip
function part(k, y, a, b) {
  const N = lattice, yi = Math.floor(y), e = k * 257, g = (yi & 255) * 514, i0 = Math.floor(a), i1 = Math.min(Math.floor(b) + 1, i0 + 255);
  let v = y - yi;
  v *= v * (3 - 2 * v);
  for (let i = i0; i <= i1; i++) { const c = i & 255, o = g + 2 * c; rows[e + c] = N[o] + (N[o + 1] - N[o]) * v; }
  rows[e + 256] = rows[e];
  rowY[k] = NaN;
}
const on = (k, x) => { const xi = Math.floor(x), o = k * 257 + (xi & 255), p = rows[o]; let u = x - xi; u *= u * (3 - 2 * u); return p + (rows[o + 1] - p) * u; };
// how much of a noise is left where a pixel covers f of its cells: none from 0.8 cells on
const left = (f) => (f >= 0.8 ? 0 : f <= 0.3 ? 1 : 1.6 - 2 * f);
const fine = (x, y, f) => (f >= 0.8 ? 0.5 : 0.5 + (noise(x, y) - 0.5) * left(f));

// ---- trees. A tree is made once, in metres from its foot: blobs [x, y, r] of leaves for the crown (a spruce has
// tiers instead) and a trunk. Every shape lies inside x0..x1, 0..y1.
const LEAVES = {      // shade and light of the leaves; the size of a leaf (m); how ragged the crown's edge is
  lime: { dark: [0.03, 0.075, 0.014], light: [0.27, 0.45, 0.07], leaf: 0.055, ragged: 0.9 },
  oak: { dark: [0.03, 0.062, 0.012], light: [0.24, 0.36, 0.06], leaf: 0.06, ragged: 1.1 },
  birch: { dark: [0.07, 0.13, 0.025], light: [0.42, 0.55, 0.11], leaf: 0.036, ragged: 1.7 },
  bush: { dark: [0.025, 0.06, 0.018], light: [0.22, 0.37, 0.08], leaf: 0.04, ragged: 0.9 },
  spruce: { dark: [0.012, 0.035, 0.018], light: [0.12, 0.22, 0.1], leaf: 0.034, ragged: 0.6 },
};
// how far inside its crown a place is (1: a blob's middle, 0: an edge) and which way its leaves face (two numbers of
// about -1 to 1), on a grid of GRID x GRID over the tree's box: the blobs are asked once and not at each pixel
const GRID = 36;
function bakeCrown(t, blobs) {
  const dx = (t.x1 - t.x0) / (GRID - 1), dy = t.y1 / (GRID - 1), field = new Float32Array(3 * GRID * GRID);
  for (let j = 0, o = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, o += 3) {
    let edge = -1, nx = 0, ny = 0, sum = 1e-9;
    for (const [bx, by, r] of blobs) {
      const x = (t.x0 + i * dx - bx) / r, y = (j * dy - by) / r, e = 1 - x * x - y * y;
      edge = Math.max(edge, e);
      if (e > -0.6) { const w = (e + 0.6) * (e + 0.6) * (e + 0.6) * (e + 0.6); nx += w * x; ny += w * y; sum += w; }
    }
    field[o] = edge; field[o + 1] = 1.5 * nx / sum; field[o + 2] = 1.5 * ny / sum;
  }
  return field;
}
function makeTree(kind, x, h, seed) {
  const r = (k) => hash(seed * 131 + k), blobs = [], t = { kind, x, h, seed, ...LEAVES[kind], field: null, trunk: 0.035 * h, top: 0.6 * h, x0: 0, x1: 0, y1: 0, front: hash(seed) };
  const ring = (n, cy, rx, ry, size) => {
    for (let k = 0; k < n; k++) {
      const a = (k + 0.7 * r(k)) / n * 2 * Math.PI, d = 0.62 + 0.18 * r(k + 40);
      blobs.push([Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, size * (0.85 + 0.4 * r(k + 80))]);
    }
  };
  if (kind === 'spruce') { Object.assign(t, { trunk: 0.025 * h, top: 0.2 * h, x0: -0.26 * h, x1: 0.26 * h, y1: h }); return t; }
  if (kind === 'lime') { ring(12, 0.65 * h, 0.33 * h, 0.33 * h, 0.115 * h); ring(6, 0.67 * h, 0.16 * h, 0.18 * h, 0.14 * h); }
  if (kind === 'oak') { ring(13, 0.62 * h, 0.44 * h, 0.29 * h, 0.12 * h); ring(6, 0.65 * h, 0.22 * h, 0.15 * h, 0.16 * h); t.trunk = 0.045 * h; }
  if (kind === 'birch') {
    ring(11, 0.63 * h, 0.2 * h, 0.35 * h, 0.075 * h);
    for (let k = 0; k < 9; k++) blobs.push([(r(k + 20) - 0.5) * 0.16 * h, (0.36 + 0.075 * k) * h, (0.115 - 0.006 * k) * h]);
    t.trunk = 0.02 * h; t.top = 0.88 * h;
  }
  if (kind === 'bush') { ring(7, 0.42 * h, 0.7 * h, 0.3 * h, 0.3 * h); blobs.push([0, 0.45 * h, 0.45 * h]); t.trunk = 0; }
  const reach = (c, sign) => Math.max(...blobs.map((b) => sign * b[c] + b[2])) * sign, out = 0.06 * h;      // out: what the ragged edge adds
  t.x0 = reach(0, -1) - out; t.x1 = reach(0, 1) + out; t.y1 = reach(1, 1) + out;
  t.field = bakeCrown(t, blobs);
  return t;
}
// leaves: one in each cell of a grid of size g, inside its cell, turned by chance (hang: pointing down); 0 between them,
// else a leaf's light
const TURN = Float64Array.from({ length: 128 }, (_, i) => (i & 1 ? Math.sin : Math.cos)((i >> 1) / 64 * 2 * Math.PI));
function leafAt(u, v, seed, hang) {
  const i = Math.floor(u), j = Math.floor(v), h = hash2(i + seed, j), m = h * 65536, k = m - Math.floor(m), bits = (h * 1024) | 0, turn = hang ? 18 + 2 * (bits & 15) : 2 * (bits & 63);
  const dx = u - i - 0.4 - 0.2 * k, dy = v - j - 0.4 - 0.2 * ((bits >> 6) / 15), c = TURN[turn], n = TURN[turn + 1], p = dx * c + dy * n, q = dy * c - dx * n;
  return p * p * 5.4 + q * q * 13.5 > 1 ? 0 : 0.35 + 0.5 * k + (q > 0 ? 0.15 : 0) - (q < 0.02 && q > -0.02 ? 0.15 : 0);
}
// a tree with its foot at px, k times its size, y m (its own) above the foot; haze: the share of the air's light
const AIR = [0.71, 0.8, 0.91], AIR_R = AIR[0], AIR_G = AIR[1], AIR_B = AIR[2];
function layTree(n, t, px, k, y, spacing, haze) {
  if (y < 0 || y >= t.y1) return;
  span(n, px + t.x0 * k, px + t.x1 * k);
  let from = FROM, to = TO;
  while (from < to && !(X[from] > px + t.x0 * k && X[from] < px + t.x1 * k && A[from] <= FULL)) from++;
  while (to > from && !(X[to - 1] > px + t.x0 * k && X[to - 1] < px + t.x1 * k && A[to - 1] <= FULL)) to--;
  if (from === to) return;
  const s = spacing / k, clear1 = 1 - haze, { x0, x1, h, seed, leaf, ragged, field, trunk } = t, [r0, g0, b0] = t.dark, dr = t.light[0] - r0, dg = t.light[1] - g0, db = t.light[2] - b0;
  const hr = AIR_R * haze, hg = AIR_G * haze, hb = AIR_B * haze, spruce = field === null, birch = t.kind === 'birch';
  // the leaves are drawn one by one while a pixel is smaller than most of a leaf; else their mean
  const near = s / leaf < 0.7 ? 1 - smooth(0.35, 0.7, s / leaf) : 0, soft = h * 0.07 / (s + 1e-6), e1 = 14.4 / h, high = 0.7 * (y / t.y1 - 0.6);
  part(3, y * 5, x0 * 5, x1 * 5);
  if (spruce) { part(0, y * e1, x0 * 6 / h + seed, x1 * 6 / h + seed); part(2, y * 4.3 * e1 + 9.4, x0 * 22 / h + seed, x1 * 22 / h + seed); part(4, y * 14 + 2.5, x0 * 9, x1 * 9); } else {
    part(0, y * e1, x0 * e1 + seed, x1 * e1 + seed); part(1, y * 2.1 * e1 + 5.1, x0 * 2.1 * e1 + 0.8 * y * e1, x1 * 2.1 * e1 + 0.8 * y * e1); part(2, y * 4.3 * e1 + 9.4, x0 * 4.3 * e1 - y * e1, x1 * 4.3 * e1 - y * e1);
    if (birch) part(24, y * 8, x0 * 11 + 2 * y + seed, x1 * 11 + 2 * y + seed);
  }
  const f1 = ragged * 1.1 * 0.5 * left(s * e1), f2 = ragged * 1.1 * 0.25 * left(2.1 * s * e1), f3 = ragged * 1.1 * 0.125 * left(4.3 * s * e1), f4 = 0.35 * left(5 * s), f5 = left(14 * s);
  const gx = (GRID - 1) / (x1 - x0), gv = Math.min(y * (GRID - 1) / t.y1, GRID - 1.001), gj = gv | 0, q = gv - gj, line = 3 * gj * GRID;
  const foot = trunk * (1 - 0.55 * y / t.top + 0.8 * Math.exp(-y / (0.035 * h))), bow = 0.4 * trunk * Math.sin(y * 7 / h + seed), stem = trunk > 0 && y < t.top ? foot : -1, dim = (y > 0.32 * h ? 0.6 : 1) * clear1;
  for (let i = from; i < to; i++) {
    const x = (X[i] - px) / k;
    if (!(x > x0 && x < x1) || A[i] > FULL) continue;
    let edge = -1, nx = 0, ny = 0;
    if (spruce) {
      const ax = Math.abs(x), v = (y - 0.1 * h + 0.3 * ax) / (0.9 * h) + 0.03 * (on(2, x * 22 / h + seed) - 0.5), tier = v * 11 + 0.35 * on(0, x * 6 / h + seed), up = tier - Math.floor(tier), w = 0.24 * h * (1 - v) * (1 - 0.42 * up);
      if (v > 0 && v < 1) { edge = (w - ax) / (0.12 * h) + Math.min(0.35, 3 * (1 - v)) * (on(4, x * 9) - 0.5) * f5; nx = x / (w + 0.02); ny = 0.75 - 1.1 * up; }
    } else {
      const u = Math.min((x - x0) * gx, GRID - 1.001), gi = u | 0, p = u - gi, o = line + 3 * gi, w3 = p * q, w1 = p - w3, w2 = q - w3, w0 = 1 - p - w2;
      edge = field[o] * w0 + field[o + 3] * w1 + field[o + 3 * GRID] * w2 + field[o + 3 * GRID + 3] * w3;
      if (edge > -0.6) {
        if (birch) edge -= 1.05 * smooth(0.5, 0.85, on(24, x * 11 + 2 * y + seed));     // (a birch lets the sky through)
        if (edge < 0.8) edge += (on(0, x * e1 + seed) - 0.5) * f1 + (on(1, x * 2.1 * e1 + 0.8 * y * e1) - 0.5) * f2 + (on(2, x * 4.3 * e1 - y * e1) - 0.5) * f3;
        if (edge > -0.3) {
          nx = field[o + 1] * w0 + field[o + 4] * w1 + field[o + 3 * GRID + 1] * w2 + field[o + 3 * GRID + 4] * w3;
          ny = field[o + 2] * w0 + field[o + 5] * w1 + field[o + 3 * GRID + 2] * w2 + field[o + 3 * GRID + 5] * w3;
        }
      }
    }
    if (edge > -0.3) {
      const wind = on(3, x * 5) - 0.5;
      let tone = 0.5, a = near < 1 ? clamp01(edge * soft + 0.5) : 0;
      if (near > 0) {
        const g = 1 / (1.9 * leaf), bend = 2.4 * wind;      // (bent, or the grids' lines show as a weave)
        let one = leafAt((0.93 * x + 0.37 * y) * g + bend, (0.93 * y - 0.37 * x) * g - bend, seed, birch);
        if (one === 0) one = leafAt((x - 0.61 * y) * 0.95 * g - bend, (y + 0.61 * x) * 0.95 * g - bend, seed + 7, birch);
        if (one === 0 && edge < 0.3) one = 0.72 * leafAt((0.8 * x + 0.6 * y) * 1.2 * g, (0.8 * y - 0.6 * x) * 1.2 * g, seed + 13, birch);
        const there = edge > 0.3 || (edge > -0.05 && one > 0) ? 1 : 0;
        tone = 0.5 + ((one > 0 ? one : 0.12) - 0.5) * near;
        a = there * near + a * (1 - near);
      }
      if (a > 0) {
        // the light: of the clump of leaves and of the whole crown, from the left and above
        const lit = clamp01(0.5 - 0.34 * nx + 0.42 * ny) * 0.62 + 0.38 * clamp01(0.55 - x * 2 * 0.5 / (x1 - x0) + high);
        const l = clamp01(lit * 1.25 - 0.12) * (0.4 + 1.2 * tone) + wind * f4 * lit;
        lay(i, (r0 + dr * l) * clear1 + hr, (g0 + dg * l) * clear1 + hg, (b0 + db * l) * clear1 + hb, a);
        if (A[i] > FULL) continue;
      }
    }
    const e = foot - Math.abs(x - bow);
    if (stem > 0 && e > -s) {
      const m = (x - bow) / foot, round = clamp01(0.62 - 0.5 * m - 0.25 * m * m);
      let r = 0, g = 0, b = 0;
      if (birch) {
        const v = (0.3 + 0.8 * round) * (1 - 0.85 * smooth(0.62, 0.7, fine(x * 9 + seed, y * 26, 26 * s)));
        r = 0.72 * v + 0.03; g = 0.69 * v + 0.03; b = 0.62 * v + 0.03;
      } else {
        const v = (0.45 + 0.6 * fine(x * 42 + 3 * noise(y * 5, 1), y * 6, 42 * s) + 0.3 * (fine(x * 90, y * 24, 90 * s) - 0.5)) * (0.25 + 1.1 * round);
        r = 0.27 * v; g = 0.19 * v; b = 0.12 * v;
      }
      lay(i, r * dim + hr, g * dim + hg, b * dim + hb, cover(e, s));
    }
  }
}

// ---- the background
const DEPTH = 200, SHORE = -EYE;
// outlines along the far shore, a height every 1 / PER m over PROFILE entries, then again
const PER = 16, PROFILE = 8192, HALF = PROFILE / 2;
const profile = (f) => Float32Array.from({ length: PROFILE + 1 }, (_, i) => f((i % PROFILE - HALF) / PER));
const heightAt = (p, x) => { const u = x * PER + HALF, i = Math.floor(u), k = i & (PROFILE - 1); return p[k] + (p[k + 1] - p[k]) * (u - i); };
let bankOf = null, woodOf = null, hillOf = null, slopeOf = null, ridgeOf = null, nearOf = null, farTrees = null, midTrees = null;
const NEAR = [-10.4, -7.6];                                    // between them lies the near shore
function plant() {
  bankOf = profile((x) => SHORE + 0.35 + 0.5 * noise(x / 2.2, 9.5) + 0.3 * noise(x * 1.7, 3.5));
  woodOf = profile((x) => 2.6 + 3 * noise(x / 7, 4.5) + 1.6 * noise(x / 1.7, 8.5) + 0.5 * noise(x * 2, 2.5));
  hillOf = profile((x) => 2.6 + 7 * noise(x / 47 + 2.6, 0.5) + 1.8 * noise(x / 11, 6.5) + 0.8 * noise(x / 1.4, 5.5));
  slopeOf = profile((x) => 1.6 * (noise((x + 5) / 47 + 2.6, 0.5) - noise((x - 5) / 47 + 2.6, 0.5)));
  ridgeOf = profile((x) => 4.5 + 11 * noise((x + 4) / 58 + 0.35, 7.5) + 3 * noise((x + 4) / 15, 1.5) + 0.8 * noise((x + 4) / 4, 3.5));
  nearOf = profile((x) => -8.6 - 1.7 * noise(x / 17, 2.2) + 0.9 * noise(x * 0.9, 5.2) * noise(x / 6, 7.1));
  const shapes = {}, stand = (t, x, k, y, haze) => ({ t, x, k, y, haze, left: x + t.x0 * k, right: x + t.x1 * k, top: y + t.y1 * k });
  farTrees = []; midTrees = [];
  // the far shore, open where the boathouse stands: a few shapes, used again
  for (let k = -80; k < 80; k++) {
    const x = (k + 0.7 * hash(k + 500)) * 4.4, u = hash(k + 700), kind = u < 0.3 ? 'spruce' : u < 0.62 ? 'lime' : u < 0.8 ? 'birch' : 'oak', n = (k + 80) % 5;
    if (x > HOUSE_X - 2.6 && x < HOUSE_X + HOUSE_W + 3) continue;
    farTrees.push(stand(shapes[kind + n] ??= makeTree(kind, 0, (kind === 'spruce' ? 8 : 6) + 0.9 * n, n + 300), x, 1, SHORE, 0.15));
  }
  farTrees.sort((a, b) => a.t.h - b.t.h);                      // (trees of one height ask the same rows of noise)
  // on the near side of the lake: [place on the plane, distance, kind, height]
  for (const [x, d, kind, h] of [[-58, 46, 'oak', 8.5], [-84, 60, 'lime', 11], [55, 52, 'lime', 9], [66, 40, 'birch', 8], [104, 47, 'oak', 9], [-128, 44, 'spruce', 10], [-150, 50, 'lime', 9], [142, 58, 'spruce', 13], [-206, 50, 'oak', 9], [196, 46, 'lime', 9]])
    midTrees.push(stand(makeTree(kind, x, h, 60 + Math.round(x)), x, DEPTH / d, -EYE * DEPTH / d, 0.05));
}
function layStand(n, list, lo, hi, Y, s) {
  for (const q of list) if (Y > q.y && Y < q.top && q.right > lo && q.left < hi) layTree(n, q.t, q.x, q.k, (Y - q.y) / q.k, s, q.haze);
}
function layHeaven(n, lo, hi, Y) {
  const k = clamp01(Y / 125), h = (1 - k) * (1 - k), r0 = 0.15 + 0.6 * h, g0 = 0.33 + 0.5 * h, b0 = 0.72 + 0.21 * h;
  // four octaves of noise in bands that flatten toward the horizon; the first two say where the sky is clear, whatever
  // the others add (0.094 at most); two more, a step toward the sun, say which side of a cloud is lit
  const q = 60 / (Y + 26), v = q * 6.2, m = q / 27, a = lo * m + 11.4, e = hi * m + 11.4;
  part(5, v, a, e); part(6, 1.5 * v + 5.1, 2.03 * a + 7.3 + 0.15 * v, 2.03 * e + 7.3 + 0.15 * v); part(7, 2.5 * v + 9.2, 4.1 * a + 1.7 - 0.3 * v, 4.1 * e + 1.7 - 0.3 * v);
  part(8, 4.7 * v + 2.4, 8.3 * a + 3.9 + 0.6 * v, 8.3 * e + 3.9 + 0.6 * v); part(9, v - 0.3, a - 0.16, e - 0.16); part(10, 1.5 * v + 4.65, 2.03 * a + 6.93 + 0.15 * v, 2.03 * e + 6.93 + 0.15 * v);
  for (let i = 0; i < n; i++) {
    if (A[i] > FULL) continue;
    const u = X[i] * m + 11.4, rough = 0.125 + 0.5 * on(5, u) + 0.25 * on(6, 2.03 * u + 7.3 + 0.15 * v);
    let r = r0, g = g0, b = b0;
    if (rough > 0.375) {
      const d = rough - 0.09375 + 0.125 * on(7, 4.1 * u + 1.7 - 0.3 * v) + 0.0625 * on(8, 8.3 * u + 3.9 + 0.6 * v), c = 0.94 * smooth(0.47, 0.66, d);
      if (c > 0) {
        const lit = clamp01(0.62 + 3.2 * (d - 0.125 - 0.5 * on(9, u - 0.16) - 0.25 * on(10, 2.03 * u + 6.93 + 0.15 * v)) - 0.5 * smooth(0.6, 0.85, d));
        r += (0.5 + 0.46 * lit - r) * c; g += (0.55 + 0.4 * lit - g) * c; b += (0.64 + 0.3 * lit - b) * c;
      }
    }
    lay(i, r, g, b, 1);
  }
}
const mix = (i, r, g, b, k, a) => lay(i, r * (1 - k) + AIR_R * k, g * (1 - k) + AIR_G * k, b * (1 - k) + AIR_B * k, a);
// the boathouse, x from its left wall, y from its floor: 7.4 m of boards on stones, a tiled roof, two windows, a door
const HOUSE_X = -24.5, HOUSE_W = 7.4, EAVES = 2.5, ROOF = 4.4;
const box = (x, y, x0, x1, y0, y1) => Math.min(x - x0, x1 - x, y - y0, y1 - y);
function layHouse(i, x, y, s) {
  if (y > EAVES - 0.12) {
    const rake = 0.45 * (y - EAVES), a = Math.min(cover(x + 0.55 - rake, s), cover(HOUSE_W + 0.55 - rake - x, s), cover(ROOF - y, s), cover(y - EAVES + 0.12, s));
    const tile = fine(Math.floor(x / 0.24) * 3.7, Math.floor(y / 0.2) * 1.9, 4 * s), down = y / 0.2 - Math.floor(y / 0.2), across = x / 0.24 - Math.floor(x / 0.24), near = 1 - smooth(0.06, 0.2, s);
    const v = 0.85 + 0.5 * (tile - 0.5) - near * ((down < 0.2 ? 0.35 : 0) + (across < 0.15 ? 0.2 : 0));
    if (a > 0) mix(i, 0.3 * v, 0.125 * v, 0.085 * v, 0.06, a);
    const c = Math.min(cover(x - 5.3, s), cover(6 - x, s), cover(5.2 - y, s));
    if (c > 0) { const m = 0.8 + 0.3 * ((Math.floor(y / 0.12) + Math.floor(x / 0.25)) & 1) * near; mix(i, 0.3 * m, 0.14 * m, 0.1 * m, 0.06, c); }
    if (y > EAVES) return;
  }
  const a = Math.min(cover(x, s), cover(HOUSE_W - x, s));
  if (a === 0) return;
  if (y < 0.05) { const v = 0.6 + 0.6 * noise(x * 3.1, y * 5 + 2.5); return mix(i, 0.3 * v, 0.29 * v, 0.27 * v, 0.06, a); }
  const one = box(x, y, 0.9, 2.2, 0.95, 2), two = box(x, y, 5.2, 6.5, 0.95, 2), win = Math.max(one, two), door = box(x, y, 3, 4.4, 0, 2.05), shade = y > EAVES - 0.45 ? 0.55 : 1;
  if (win > -0.12) {
    const m = one > two ? x - 1.55 : x - 5.85;
    if (win < 0.05 || Math.abs(m) < 0.035 || Math.abs(y - 1.6) < 0.03) return mix(i, 0.8 * shade, 0.8 * shade, 0.76 * shade, 0.06, a);
    const g = 0.1 + 0.35 * smooth(-0.5, 0.6, m + 0.6 * (y - 1.4));
    return mix(i, 0.5 * g, 0.65 * g, 0.8 * g, 0.06, a);
  }
  if (door > -0.1) {
    const m = (x - 3) / 0.35, v = door < 0 ? 0.75 : m - Math.floor(m) < 0.1 ? 0.11 : 0.18;
    return mix(i, door < 0 ? v : v * 0.5, v, v * (door < 0 ? 0.95 : 0.7), 0.06, a);
  }
  if (x < 0.16 || x > HOUSE_W - 0.16) return mix(i, 0.78 * shade, 0.78 * shade, 0.74 * shade, 0.06, a);
  const board = Math.floor(x / 0.2), near = 1 - smooth(0.04, 0.12, s), v = shade * (0.85 + 0.35 * (hash(board) - 0.5) - (x / 0.2 - board < 0.12 ? 0.45 * near : 0) + 0.3 * (fine(x * 16, y * 1.3, 16 * s) - 0.5));
  mix(i, 0.5 * v, 0.1 * v, 0.065 * v, 0.06, a);
}
// everything beyond the lake: the bank with the boathouse and the trees, the wood behind them, a hill, a ridge, the sky
function layFar(n, lo, hi, Y, s) {
  if (Y < 11) {
    if (Y < 3.9 && lo < HOUSE_X + HOUSE_W + 0.7 && hi > HOUSE_X - 0.7) { span(n, HOUSE_X - 0.7, HOUSE_X + HOUSE_W + 0.7); for (let i = FROM; i < TO; i++) { const x = X[i] - HOUSE_X; if (x > -0.7 && x < HOUSE_W + 0.7 && A[i] <= FULL) layHouse(i, x, Y - SHORE - 0.25, s); } }
    if (Y < SHORE + 1.16) {
      part(11, Y * 6, lo * 2, hi * 2);
      const f = 0.6 * left(6 * s);
      for (let i = 0; i < n; i++) if (A[i] <= FULL && Y < heightAt(bankOf, X[i])) { const v = 1 + (on(11, X[i] * 2) - 0.5) * f; mix(i, 0.25 * v, 0.37 * v, 0.09 * v, 0.1, 1); }
    }
    layStand(n, farTrees, lo, hi, Y, s);
    if (Y < 7.8 + s) {
      part(12, Y / 1.2, lo / 1.5, hi / 1.5); part(13, Y * 1.6, lo * 1.33 + 5.5, hi * 1.33 + 5.5); part(14, Y * 3.3, lo * 2.7 + 1.5, hi * 2.7 + 1.5); part(15, Y * 6.7, lo * 5.6, hi * 5.6);
      const up = clamp01(0.45 + 0.15 * (Y + 2)), f3 = 0.125 * left(3 * s), f4 = 0.0625 * left(6 * s);
      for (let i = 0; i < n; i++) {
        if (A[i] > FULL) continue;
        const x = X[i], a = cover(heightAt(woodOf, x) - Y, s);
        if (a === 0) continue;
        const v = 0.25 + (0.6 + 2.6 * (0.5 * on(12, x / 1.5) + 0.25 * on(13, x * 1.33 + 5.5) - 0.375 + f3 * (on(14, x * 2.7 + 1.5) - 0.5) + f4 * (on(15, x * 5.6) - 0.5))) * up;
        mix(i, 0.155 * v, 0.285 * v, 0.077 * v, 0.22, a);
      }
    }
  }
  if (Y < 12.3 + s) {
    part(16, Y / 1.7, lo / 2.6, hi / 2.6); part(17, Y / 0.8, lo / 1.27 + 3.3, hi / 1.27 + 3.3); part(18, Y * 2.4, lo * 1.6 + 7.1, hi * 1.6 + 7.1); part(19, Y / 5 + 1.5, lo / 21 + 7, hi / 21 + 7);
    const f3 = 0.125 * left(2.4 * s), air = Math.max(0.33, 0.36 + 0.004 * Y);
    for (let i = 0; i < n; i++) {
      if (A[i] > FULL) continue;
      const x = X[i], a = cover(heightAt(hillOf, x) - Y, s);
      if (a === 0) continue;
      const v = 0.75 + 0.9 * (0.5 * on(16, x / 2.6) + 0.25 * on(17, x / 1.27 + 3.3) - 0.375 + f3 * (on(18, x * 1.6 + 7.1) - 0.5)) + heightAt(slopeOf, x), field = smooth(0.6, 0.66, on(19, x / 21 + 7));
      mix(i, (0.15 + 0.2 * field) * v, (0.27 + 0.17 * field) * v, 0.09 * v, air, a);
    }
  }
  if (Y < 19.4 + s) {
    part(20, Y / 8, lo / 9 + Y / 7, hi / 9 + Y / 7); part(21, Y / 4, lo / 4.3 - Y / 3, hi / 4.3 - Y / 3);
    for (let i = 0; i < n; i++) {
      if (A[i] > FULL) continue;
      const x = X[i], a = cover(heightAt(ridgeOf, x) - Y, s);
      if (a > 0) { const v = 0.8 + 0.7 * (0.5 * on(20, x / 9 + Y / 7) + 0.25 * on(21, x / 4.3 - Y / 3) - 0.375); mix(i, 0.12 * v, 0.2 * v, 0.2 * v, 0.68, a); }
    }
  }
  layHeaven(n, lo, hi, Y);
}
// the lake: the far side upside down, shaken by ripples that grow toward the camera, and darker. What is laid already
// (K) stays in front
function layLake(n, lo, hi, Y, s) {
  const k = (SHORE - Y) / 7, bank = Y > -1.64 ? 0.5 : 1;
  row(22, Y * 5); row(23, Y * 11);
  const f = left(5 * s), f2 = left(11 * s), stir = (noise(3.7, Y * 7) - 0.5) * left(7 * s);
  K.set(R.subarray(0, n), 0); K.set(G.subarray(0, n), n); K.set(B.subarray(0, n), 2 * n); K.set(A.subarray(0, n), 3 * n); K.set(X.subarray(0, n), 4 * n);
  for (let i = 0; i < n; i++) {
    const x = X[i];
    H[i] = 0.35 * f * (on(22, x / 2.4 * (0.4 + k)) - 0.5) + 0.2 * f2 * (on(23, x * 0.8) - 0.5);
    X[i] = x + 5 * H[i] * k;
    if (A[i] <= FULL) R[i] = G[i] = B[i] = A[i] = 0;
  }
  slack = 2;                                             // (the ripples move a point by 1.8 m at most)
  layFar(n, lo - 2, hi + 2, Math.max(SHORE + 0.3, 2 * SHORE - Y + 1.6 * stir * k + 9 * k * k), s + 0.12 * k);
  slack = 0;
  for (let i = 0; i < n; i++) {
    const a = K[3 * n + i];
    X[i] = K[4 * n + i];
    if (a > FULL) continue;
    const v = (0.9 + H[i]) * bank, r = R[i] * v + 0.01, g = G[i] * v + 0.025, b = B[i] * v + 0.035;
    R[i] = K[i]; G[i] = K[n + i]; B[i] = K[2 * n + i]; A[i] = a;
    lay(i, r, g, b, 1);
  }
}
// the meadow at the distance d that the strip shows, gx to the side of the camera
const pathAt = (d) => -0.32 + 0.066 * (d - 5) + 1.5 * Math.sin((d - 5) / 6.2) * smooth(4, 12, d);
function layMeadow(n, Y, s) {
  const d = EYE * DEPTH / -Y, m = d / DEPTH, f = s * m, shore = Y > NEAR[0];
  // the blades of grass stand up: a texture upright in the picture, of the size the distance gives, between two of its
  // sizes (p and 2 p)
  const z = Math.log2(26 * m), oct = Math.floor(z), p = 2 ** oct, w = z - oct, w1 = (1 - w) * left(p * s), w2 = w * left(2 * p * s), off1 = 31.7 * oct, off2 = off1 + 31.7;
  row(0, d / 6); row(1, d / 1.6 + 8.2); row(2, Y * p * 0.24); row(3, Y * p * 0.48); row(4, d * 1.4); row(5, d * 20); row(6, d / 3);
  const middle = pathAt(d), grit = 0.5 * left(38 * f), wide = 0.08 + f, bed = Math.log(d) * 9, seen = d < 30;
  let col = NaN, j = 0, dy = 0;                          // the flowers' cell: a column's cells are moved by chance
  for (let i = 0; i < n; i++) {
    const x = X[i];
    if (A[i] > FULL || (shore && Y >= heightAt(nearOf, x))) continue;
    const gx = x * m, mean = on(1, gx / 0.9) - 0.5, blades = (on(2, x * p + off1) - 0.5) * w1 + (on(3, x * 2 * p + off2) - 0.5) * w2;
    const dry = smooth(0.35, 0.8, on(0, gx / 4.2 + 3.7)), tall = 1.5 * (0.72 + 0.86 * blades + 0.42 * mean);
    let r = (0.15 + 0.17 * dry) * tall, g = (0.3 + 0.07 * dry) * tall, b = (0.055 + 0.03 * dry) * tall, off = Math.abs(gx - middle) - 0.62;
    if (off < 0.5 + f) off += 0.5 * (on(4, gx * 2.3) - 0.5) + 0.3 * blades;
    const path = cover(-off, wide);
    if (path > 0) {
      const v = 0.85 + grit * (on(5, gx * 38) - 0.5) + 0.35 * mean;
      r += (0.5 * v - r) * path; g += (0.41 * v - g) * path; b += (0.29 * v - b) * path;
    } else if (seen && off > 0.15) {
      // flowers: one in some of the cells of the ground, in patches; the heads are round in the picture
      const c = gx / 0.16, k = Math.floor(c);
      if (k !== col) { const z = bed + hash(k + 5000); col = k; j = Math.floor(z); dy = 1.3 * (z - j - 0.5) * EYE / 9; }
      const h = hash2(k, j);
      if (h < 0.34 && h < 0.34 * smooth(0.42, 0.62, on(6, gx / 2.1 + 20))) {
        const e = 0.02 + 0.012 * hash(k * 7 + j), dx = (c - k - 0.5) * 0.16, q = Math.sqrt(dx * dx + dy * dy), a = cover(e - q, f + 0.003), t = (h * 977) % 1;
        if (a > 0) {
          let r1 = 0.85, g1 = 0.85, b1 = 0.82;
          if (q < 0.35 * e) { r1 = 0.8; g1 = 0.55; b1 = 0.05; } else if (t > 0.8) { r1 = 0.62; g1 = 0.12; b1 = 0.3; } else if (t > 0.5) { g1 = 0.66; b1 = 0.06; }
          r += (r1 - r) * a; g += (g1 - g) * a; b += (b1 - b) * a;
        }
      }
    }
    lay(i, r, g, b, 1);
  }
}
const least = (n) => { if (rising) return X[0]; let v = INF; for (let i = 0; i < n; i++) if (X[i] < v) v = X[i]; return v; };
const most = (n) => { if (rising) return X[n - 1]; let v = -INF; for (let i = 0; i < n; i++) if (X[i] > v) v = X[i]; return v; };
function skyStrip(n, Y, s) {
  clear(n);
  if (farTrees === null) plant();
  const lo = least(n), hi = most(n);
  if (Y < 52) layStand(n, midTrees, lo, hi, Y, s);
  if (Y < NEAR[1]) layMeadow(n, Y, s);
  if (Y >= SHORE) layFar(n, lo, hi, Y, s);
  else if (Y > NEAR[0]) layLake(n, lo, hi, Y, s);
}

// ---- the middle distance: a tree in each CELL m, the ones a picture at 25 mm shows at places of their own
const CELL = 2.6, MID = 8, PLANTED = {
  '-3': ['lime', -6.7, 3.9], '-2': ['spruce', -4.3, 4.7], '-1': ['birch', -1.76, 4.5], 0: null, 1: ['oak', 3.05, 3.9], 2: ['bush', 5.75, 1.1], 3: ['lime', 8.2, 4.4],
};
const grown = new Map();
function treeOf(k) {
  let t = grown.get(k);
  if (t === undefined) {
    const u = hash(k + 77), kind = u < 0.34 ? 'lime' : u < 0.52 ? 'birch' : u < 0.7 ? 'spruce' : u < 0.85 ? 'oak' : 'bush';
    const at = Object.hasOwn(PLANTED, k) ? PLANTED[k] : u < 0.12 ? null : [kind, (k + 0.5 + 0.5 * (hash(k) - 0.5)) * CELL, kind === 'bush' ? 1.2 : 3.3 + 1.2 * hash(k + 13)];
    t = at && makeTree(...at, k + 21);
    if (grown.size > 1024) grown.clear();
    grown.set(k, t);
  }
  return t;
}
let here = [], hereLo = NaN, hereHi = NaN;            // the trees that the last strip's cells can show, the front ones first
function treesHere(lo, hi) {
  if (lo !== hereLo || hi !== hereHi) {
    here = [];
    for (let k = lo - 2; k <= hi + 1; k++) { const t = treeOf(k); if (t) here.push(t); }
    here.sort((a, b) => b.front - a.front); hereLo = lo; hereHi = hi;
  }
  return here;
}
// a bench beside the path: two planks for the back, the seat, two legs; its left end at BENCH m
const BENCH = 0.98, PLANKS = [[0.7, 0.81, 1.05], [0.55, 0.66, 1], [0.42, 0.455, 1.5], [0.385, 0.418, 0.55]];
function layBench(n, y, s) {
  for (let i = 0; i < n; i++) {
    const x = X[i] - BENCH;
    if (x < -0.02 || x > 1.32) continue;
    const ends = Math.min(cover(x, s), cover(1.3 - x, s));
    for (const [y0, y1, light] of PLANKS) {
      const a = Math.min(ends, cover(y - y0, s), cover(y1 - y, s));
      if (a > 0) { const v = light * (0.75 + 0.5 * fine(x * 5, y * 130, 130 * s)); lay(i, 0.36 * v, 0.22 * v, 0.11 * v, a); }
    }
    const a = Math.min(cover(Math.max(Math.min(x - 0.12, 0.17 - x), Math.min(x - 1.13, 1.18 - x)), s), cover(0.78 - y, s));
    if (a > 0) lay(i, 0.05, 0.055, 0.055, a);
  }
}
// the shadows: each tree's crown and trunk on the ground, to the right and away from the sun
function layShadows(n, list, y) {
  const d = EYE * MID / (EYE - y), m = d / MID, back = d - MID;
  H.fill(0, 0, n); row(8, d * 3.5); row(9, d * 8);
  for (const t of list) {
    const h = (t.kind === 'bush' ? 0.45 : 0.62) * t.h, w = (t.x1 - t.x0) * 0.46, v = (back - 0.42 * h) / (0.8 * w), v1 = 1.4 - v * v, along = back / (0.42 * h), stem = t.trunk > 0 && along < 1, half = t.trunk * (1 - 0.4 * along);
    if (v1 <= 0 && !stem) continue;
    span(n, (t.x + Math.min(-w, 0.62 * h - 1.2 * w, -t.trunk)) / m, (t.x + 0.62 * h + 1.2 * w) / m);
    for (let i = FROM; i < TO; i++) {
      const gx = X[i] * m, x = gx - t.x, u = (x - 0.62 * h) / w, e = v1 - u * u;
      if (e > 0) {
        const c = e - 0.8 + 0.8 * on(8, gx * 3.5);
        if (c > 0) H[i] = Math.max(H[i], smooth(0, 0.35, c) * (0.75 + 0.25 * smooth(0.3, 0.6, on(9, gx * 9))));
      }
      if (stem) H[i] = Math.max(H[i], cover(half - Math.abs(x - 0.62 * h * along), 0.03));
    }
  }
  for (let i = 0; i < n; i++) {
    const x = X[i] * m - BENCH - 0.35 * back, a = 0.48 * Math.max(H[i], back < 0.36 && x > 0 && x < 1.3 ? 0.88 : 0);
    if (a > 0) lay(i, 0.012, 0.03, 0.012, a);
  }
}
function treesStrip(n, Y, spacing) {
  clear(n);
  const y = Y + EYE, s = Math.min(spacing, 0.03);
  if (y < -0.12) return;
  const list = treesHere(Math.floor(least(n) / CELL), Math.floor(most(n) / CELL));
  if (y < 0.25) {
    // grass at the feet
    row(6, 1.5); row(7, y * 9); row(8, 3.5);
    const f = 0.9 * left(60 * s);
    for (const t of list) {
      const w = t.trunk * 3.2 + (t.kind === 'bush' ? 0.7 : 0);
      span(n, t.x - 1.6 * w, t.x + 1.6 * w);
      for (let i = FROM; i < TO; i++) {
        const x = X[i], u = (x - t.x) / w;
        if (u > 1.6 || u < -1.6) continue;
        const top = 0.2 * Math.exp(-u * u) * (0.3 + 1.2 * on(6, x * 34)) - 0.02;
        if (top <= 0 || y >= top) continue;
        const v = 0.95 + f * (on(7, x * 60) - 0.5);
        lay(i, 0.15 * v, 0.27 * v, 0.05 * v, cover(top - y, s) * cover(y + 0.02 + 0.08 * on(8, x * 25), s + 0.02));
      }
    }
  }
  if (y < 0) return;
  if (y < 0.84) layBench(n, y, s);
  for (const t of list) layTree(n, t, t.x, 1, y, s, 0);
  if (y > 0 && y < 0.62) layShadows(n, list, y);
}

// ---- the signpost: letters are strokes on a grid 4 wide and 6 high, [x, y, x, y, ...] each a line of joined pieces
const GLYPHS = {
  A: [[0, 0, 2, 6, 4, 0], [0.7, 2, 3.3, 2]], D: [[0, 0, 0, 6, 2.2, 6, 4, 4.4, 4, 1.6, 2.2, 0, 0, 0]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3.1, 3.2, 3.1]],
  I: [[2, 0, 2, 6]], K: [[0, 0, 0, 6], [4, 6, 0, 2.6], [1.3, 3.7, 4, 0]], L: [[0, 6, 0, 0, 3.7, 0]], M: [[0, 0, 0, 6, 2, 2.4, 4, 6, 4, 0]],
  O: [[1.4, 0, 0, 1.6, 0, 4.4, 1.4, 6, 2.6, 6, 4, 4.4, 4, 1.6, 2.6, 0, 1.4, 0]], 4: [[3, 0, 3, 6, 0, 1.8, 4, 1.8]], 0: [[1.4, 0, 0, 1.6, 0, 4.4, 1.4, 6, 2.6, 6, 4, 4.4, 4, 1.6, 2.6, 0, 1.4, 0]],
  m: [[0, 0, 0, 4], [0, 3.2, 1, 4, 2, 3.2, 2, 0], [2, 3.2, 3, 4, 4, 3.2, 4, 0]], ' ': [],
};
// a text at x, y with letters h m high: its strokes [ax, ay, bx, by] (m), half their width w
const text = (string, x, y, h) => ({ y0: y - 0.14 * h, y1: y + 1.14 * h, w: 0.07 * h,
  strokes: [...string].flatMap((c, n) => GLYPHS[c].flatMap((p) => p.slice(2).flatMap((_, i) => (i % 2 ? [] : [p.slice(i, i + 4).map((v, k) => v * h / 6 + (k & 1 ? y : x + n * h * 0.92))])))) });
// how much of each point of a strip a text's strokes cover, into H
function layText(n, Y, s, { strokes, w }) {
  const e = Math.max(s, 0.0004), r = w + e / 2;
  for (const [ax, ay, bx, by] of strokes) {
    if (Y > Math.max(ay, by) + r || Y < Math.min(ay, by) - r) continue;
    const dx = bx - ax, dy = by - ay, q = 1 / (dx * dx + dy * dy), lo = Math.min(ax, bx) - r, hi = Math.max(ax, bx) + r;
    span(n, lo, hi);
    for (let i = FROM; i < TO; i++) {
      const x = X[i];
      if (!(x > lo && x < hi)) continue;
      const k = clamp01(((x - ax) * dx + (Y - ay) * dy) * q), ex = x - ax - k * dx, ey = Y - ay - k * dy, d = ex * ex + ey * ey;
      if (d < r * r) H[i] = Math.max(H[i], cover(w - Math.sqrt(d), e));
    }
  }
}
// the boards: from x0 to x1 and y0 to y1, one end cut to a point (tip -1: the left)
const POST_X = 0.123, BOARDS = [
  { x0: -0.097, x1: 0.338, y0: 0.0725, y1: 0.1675, tip: -1, seed: 3, texts: [text('LAKE', -0.031, 0.098, 0.044), text('400 m', 0.191, 0.1, 0.02)] },
  { x0: -0.09, x1: 0.343, y0: -0.0475, y1: 0.0475, tip: 1, seed: 11, texts: [text('OLD MILL', -0.055, -0.022, 0.044)] },
];
// wood: u along the grain, v across it (m)
const grain = (u, v, s, seed) => {
  const w = v + 0.012 * noise(u * 9 + seed, v * 14);
  return 0.5 * (fine(u * 3 + seed, w * 170, 170 * s) - 0.5) + 0.45 * (fine(u * 9, w * 420 + seed, 420 * s) - 0.5) + 0.35 * (fine(u * 4, w * 45 + seed, 45 * s) - 0.5);
};
const STEP = 0.002;                                      // the grain changes slowly along a board: asked every STEP m
function layBoard(n, Y, s, { x0, x1, y0, y1, tip, seed, texts }) {
  const mid = (y0 + y1) / 2, half = (y1 - y0) / 2, e = Math.abs(Y - mid), a0 = x0 + (tip < 0 ? 0.8 * e : 0), a1 = x1 - (tip > 0 ? 0.8 * e : 0), depth = half - e;
  if (e > half + s) return;
  H.fill(0, 0, n);
  for (const t of texts) if (Y > t.y0 && Y < t.y1) layText(n, Y, s, t);
  // pores and fibres, for a long lens: from about 40 mm on
  const pores = 0.3 * left(1300 * s), fibres = 0.16 * left(2600 * s), lamp = 1 + 0.12 * (Y - mid) / half, edge = Y > mid ? 1.15 : 0.62, dy = Y - (y0 + 0.0165), screws = Math.abs(dy) < 0.005;
  if (fibres > 0) row(1, Y * 2600);
  if (pores > 0) row(0, Y * 1300 + seed);
  let at = NaN, g0 = 0, g1 = 0;
  span(n, a0 - s, a1 + s);
  for (let i = FROM; i < TO; i++) {
    const x = X[i], inside = Math.min(depth, x - a0, a1 - x), a = cover(inside, s);
    if (a === 0) continue;
    const u = x / STEP, k = Math.floor(u);
    if (k !== at) { g0 = k === at + 1 ? g1 : grain(k * STEP, Y, s, seed); g1 = grain((k + 1) * STEP, Y, s, seed); at = k; }
    let g = g0 + (g1 - g0) * (u - k);
    if (pores > 0) { const p = on(0, x * 24); if (p > 0.6) g -= pores * smooth(0.6, 0.85, p); }
    if (fibres > 0) g += fibres * (on(1, x * 70 + seed) - 0.5);
    let v = lamp + g;
    if (inside < 0.0118) {
      if (inside < 0.004) v *= inside < depth ? (x < POST_X ? 1.12 : 0.75) : edge;     // the worn edge, lit from above and the left
      else if (inside > 0.009) v *= 0.42;                                              // a line cut around it
    }
    let r = 0.6 * v, c = 0.46 * v, b = 0.29 * v;
    const ink = H[i];
    if (ink > 0) { const p = ink * (0.97 + 0.5 * Math.min(0, g)); r += (0.03 - r) * p; c += (0.075 - c) * p; b += (0.055 - b) * p; }
    if (screws) { const dx = Math.abs(x - POST_X) - 0.016; if (dx * dx + dy * dy < 0.000023) { r = c = Math.abs(dy) < 0.0008 ? 0.07 : 0.3 + 28 * dy; b = r * 1.03; } }
    lay(i, r, c, b, a);
  }
}
function postStrip(n, Y, spacing) {
  clear(n);
  const s = Math.min(spacing, 0.008);
  for (const b of BOARDS) layBoard(n, Y, s, b);
  if (Y > 0.2085) return;
  const half = 0.036 - Math.max(0, Y - 0.1855) * 1.3, top = cover(0.2035 - Y, s), split = 0.008 + 0.006 * noise(Y * 12, 4.5), gap = Y < -0.0825 ? 0.0022 * noise(Y * 5, 8.5) : -1, damp = smooth(-0.1, -0.9, Y);
  for (let i = 0; i < n; i++) {
    const dx = X[i] - POST_X, a = Math.min(cover(half - Math.abs(dx), s), top);
    if (a === 0 || A[i] > FULL) continue;
    const m = dx / 0.036, under = (Y < -0.0475 && Y > -0.1075 - 0.03 * m) || (Y < 0.0725 && Y > 0.0475) ? 0.5 : 1;     // the boards' shadow
    const v = (1 + 1.2 * grain(Y, dx, s, 27)) * (m < -0.72 ? 1.25 : 0.95 - 0.33 * m) * (Math.abs(dx - split) < gap ? 0.35 : 1) * under, moss = damp > 0 ? smooth(0.5, 0.75, noise(X[i] * 60, Y * 14)) * damp : 0;
    lay(i, (0.36 - 0.2 * moss) * v, (0.285 - 0.04 * moss) * v, (0.2 - 0.13 * moss) * v, a);
  }
}

// ---- the cyclist, riding to the right
// a limb from one joint to the next with a radius at each: the cloth's light by its roundness; a light band across it
// from the share `band` of its length on (2: none)
function limb(n, Y, s, x0, y0, r0, x1, y1, r1, c, light = 1, band = 2) {
  const m = Math.max(r0, r1) + s, lo = Math.min(x0, x1) - m, hi = Math.max(x0, x1) + m, dx = x1 - x0, dy = y1 - y0, q = 1 / (dx * dx + dy * dy), f1 = 0.22 * left(20 * s), f2 = 0.12 * left(190 * s), [cr, cg, cb] = c;
  if (Y > Math.max(y0, y1) + m || Y < Math.min(y0, y1) - m) return;
  for (let i = 0; i < n; i++) {
    const x = X[i];
    if (!(x > lo && x < hi) || A[i] > FULL) continue;
    const k = clamp01(((x - x0) * dx + (Y - y0) * dy) * q), ex = x - x0 - k * dx, ey = Y - y0 - k * dy, r = r0 + (r1 - r0) * k, e = ex * ex + ey * ey;
    if (e > (r + s) * (r + s)) continue;
    const a = cover(r - Math.sqrt(e), s), v = light * (0.86 - 0.36 * ex / r + 0.3 * ey / r + f1 * (noise(x * 14 + 9 * ey, Y * 20) - 0.5) + (f2 > 0 ? f2 * (noise(x * 190, Y * 190) - 0.5) : 0));
    if (k > band && k < band + 0.12) lay(i, 0.8 * v, 0.8 * v, 0.76 * v, a);
    else if (a > 0) lay(i, cr * v, cg * v, cb * v, a);
  }
}
function tube(n, Y, s, x0, y0, x1, y1, r, c) {
  const m = r + s, lo = Math.min(x0, x1) - m, hi = Math.max(x0, x1) + m, dx = x1 - x0, dy = y1 - y0, q = 1 / (dx * dx + dy * dy), [cr, cg, cb] = c;
  if (Y > Math.max(y0, y1) + m || Y < Math.min(y0, y1) - m) return;
  for (let i = 0; i < n; i++) {
    const x = X[i];
    if (!(x > lo && x < hi) || A[i] > FULL) continue;
    const k = clamp01(((x - x0) * dx + (Y - y0) * dy) * q), ex = x - x0 - k * dx, ey = Y - y0 - k * dy, e = ex * ex + ey * ey;
    if (e > m * m) continue;
    const v = 0.8 + 0.7 * smooth(-0.2, 0.7, (ey - 0.4 * ex) / r);
    lay(i, cr * v, cg * v, cb * v, cover(r - Math.sqrt(e), s));
  }
}
const HUB = -1.25, WHEEL = 0.35, SKIN = [0.62, 0.38, 0.26], JERSEY = [0.09, 0.26, 0.66], SHORTS = [0.05, 0.055, 0.075], SHOE = [0.75, 0.75, 0.72], RED = [0.66, 0.07, 0.05], METAL = [0.5, 0.51, 0.53], BLACK = [0.06, 0.06, 0.06];
function wheel(n, Y, s, cx) {
  const dy = Y - HUB;
  if (Math.abs(dy) > WHEEL + s) return;
  for (let i = 0; i < n; i++) {
    const dx = X[i] - cx;
    if (dx > WHEEL + s || dx < -WHEEL - s || A[i] > FULL) continue;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r > WHEEL + s) continue;
    const tyre = Math.min(cover(WHEEL - r, s), cover(r - 0.312, s)), rim = Math.min(cover(0.312 - r, s), cover(r - 0.29, s));
    if (tyre > 0) { const v = 0.075 + 0.05 * smooth(0.326, 0.34, r) * (dy > 0 ? 1 : 0.4) + (r < 0.318 ? 0.03 : 0); lay(i, v, v, v * 1.03, tyre); }
    if (rim > 0) { const v = 0.42 + 0.3 * dy / r - 0.2 * dx / r; lay(i, v, v, v * 1.03, rim); }
    if (r > 0.29) continue;
    if (r < 0.03) { lay(i, 0.3, 0.3, 0.32, cover(0.026 - r, s)); continue; }
    // the spokes, thinner than a pixel at most focal lengths: the share of the pixel they cover
    const a = Math.atan2(dy, dx) * 14 / Math.PI, e = Math.abs(a - Math.round(a)) * Math.PI / 14 * r, w = 0.0016, p = Math.max(s, 1e-6);
    const c = clamp01((Math.min(w, e + p / 2) - Math.max(-w, e - p / 2)) / p);
    if (c > 0) lay(i, 0.5, 0.5, 0.52, c);
  }
}
// the head: a helmet with slots, a face with glasses and a strap
function layHead(n, Y, s) {
  const hy = (Y - 0.165) / 0.122, fy = (Y - 0.135) / 0.118;
  for (let i = 0; i < n; i++) {
    const x = X[i];
    if (!(x > -0.1 && x < 0.25) || A[i] > FULL) continue;
    const hx = (x - 0.075) / 0.145, h = 1 - Math.sqrt(hx * hx + hy * hy), a = Math.min(cover(h * 0.122, s), cover(Y - 0.165 - 0.12 * (0.075 - x), s));
    if (a > 0) {
      const u = (hx * 0.8 + 0.25 * hy) * 2.6 + 20, v = (Math.abs(u - Math.floor(u) - 0.5) < 0.13 && hy > 0.25 && h > 0.14 ? 0.15 : 1) * (0.8 - 0.25 * hx + 0.3 * hy);
      lay(i, 0.9 * v, 0.88 * v, 0.84 * v, a);
    }
    const fx = (x - 0.09) / 0.092, nx = x - 0.183, ny = Y - 0.125, b = cover(Math.max((1 - Math.sqrt(fx * fx + fy * fy)) * 0.095, 0.022 - Math.sqrt(nx * nx + ny * ny)), s), v = 0.95 - 0.25 * fx + 0.15 * fy;
    if (b === 0) continue;
    if (Math.abs(x - 0.07 + 0.35 * (Y - 0.13)) < 0.006 || (x > 0.1 && Y > 0.135 && Y < 0.163)) lay(i, 0.04, 0.04, 0.05, b);
    else if (x < 0.045 && Y > 0.09) lay(i, 0.12 * v, 0.07 * v, 0.04 * v, b);
    else lay(i, SKIN[0] * v, SKIN[1] * v, SKIN[2] * v, b);
  }
}
const PATH_END = -2.42;
function riderStrip(n, Y, spacing) {
  clear(n);
  const s = Math.min(spacing, 0.012);
  if (Y <= -EYE) {
    if (Y < PATH_END) return;
    // the path: ruts and gravel along it, the same at every place; the rider's shadow; its near edge fades into grass
    const d = EYE * MID / -Y, v0 = 0.86 + 0.12 * (noise(3.3, d * 2.2) - 0.5) + 0.16 * (fine(7.7, Y * 38, 38 * s) - 0.5) + 0.1 * (fine(1.7, Y * 90, 90 * s) - 0.5), edge = 1 - smooth(-1.6, -1.66, Y);
    const dark = 0.6 * smooth(-1.74, -1.64, Y), a = smooth(PATH_END, PATH_END + 0.16, Y);
    for (let i = 0; i < n; i++) { const x = Math.abs(X[i] - 0.1), v = v0 * (1 - (x < 1.05 ? dark * smooth(1, 0.45, x / 1.05) : 0)); lay(i, (0.42 - 0.2 * edge) * v, (0.35 - 0.05 * edge) * v, (0.25 - 0.16 * edge) * v, a); }
    return;
  }
  if (Y > 0.3) return;
  if (Y > -0.8) {
    // the arm and the hand, the head, the back (the jersey has a light band across the chest), the handlebar
    limb(n, Y, s, 0.2, -0.33, 0.038, 0.38, -0.46, 0.03, SKIN); limb(n, Y, s, 0.02, -0.1, 0.062, 0.2, -0.33, 0.046, JERSEY, 1.12);
    if (Y > -0.03) layHead(n, Y, s);
    limb(n, Y, s, 0.03, -0.02, 0.05, 0.08, 0.08, 0.045, SKIN, 0.7);
    limb(n, Y, s, -0.19, -0.56, 0.135, 0, -0.09, 0.15, JERSEY, 1, 0.64);
    tube(n, Y, s, 0.36, -0.62, 0.385, -0.47, 0.014, METAL); tube(n, Y, s, 0.385, -0.47, 0.3, -0.475, 0.013, BLACK);
  }
  if (Y > -0.4) return;
  // the near leg and the shoe, the saddle, the crank, the frame, the chain, the far leg, the wheels
  limb(n, Y, s, -0.04, -1.405, 0.032, 0.11, -1.425, 0.024, SHOE); limb(n, Y, s, 0.175, -0.93, 0.055, 0, -1.36, 0.036, SKIN); limb(n, Y, s, -0.18, -0.6, 0.115, 0.16, -0.9, 0.07, SHORTS, 1.2);
  limb(n, Y, s, -0.32, -0.7, 0.026, -0.1, -0.71, 0.018, BLACK); tube(n, Y, s, -0.05, -1.27, 0.04, -1.43, 0.011, METAL);
  const cy = Y + 1.27;
  if (Math.abs(cy) < 0.1) for (let i = 0; i < n; i++) {
    const cx = X[i] + 0.05, r = Math.sqrt(cx * cx + cy * cy);
    if (r < 0.1) lay(i, 0.32, 0.32, 0.34, Math.min(cover(0.092 - r, s), Math.max(cover(r - 0.07, s), cover(0.03 - r, s))));
  }
  tube(n, Y, s, -0.05, -1.27, -0.22, -0.72, 0.017, RED); tube(n, Y, s, -0.05, -1.27, 0.385, -0.76, 0.02, RED); tube(n, Y, s, -0.2, -0.79, 0.37, -0.68, 0.016, RED);
  tube(n, Y, s, 0.36, -0.62, 0.4, -0.8, 0.02, RED); tube(n, Y, s, 0.4, -0.8, 0.55, HUB, 0.014, METAL);
  tube(n, Y, s, -0.05, -1.27, -0.55, HUB, 0.012, RED); tube(n, Y, s, -0.2, -0.8, -0.55, HUB, 0.01, RED);
  tube(n, Y, s, -0.05, -1.185, -0.55, HUB + 0.03, 0.004, BLACK); tube(n, Y, s, -0.05, -1.355, -0.55, HUB - 0.03, 0.004, BLACK);
  limb(n, Y, s, 0.2, -0.76, 0.05, -0.1, -1.06, 0.034, SKIN, 0.55); limb(n, Y, s, -0.15, -0.62, 0.1, 0.19, -0.74, 0.065, SHORTS, 0.7); limb(n, Y, s, -0.13, -1.1, 0.03, 0.02, -1.125, 0.022, SHOE, 0.6);
  wheel(n, Y, s, -0.55); wheel(n, Y, s, 0.55);
}

// ---- a beach ball in the air: six coloured fields between its poles, a cap on each, seams, the sun's spot
const BALL_Y = -0.04, BALL_R = 0.11, WHITE = [0.82, 0.8, 0.74], FIELDS = [WHITE, [0.78, 0.1, 0.07], WHITE, [0.86, 0.6, 0.05], WHITE, [0.06, 0.3, 0.62]];
// the field between two seams by the sides of the three planes through the poles that a place lies on
const SIDES = Array.from({ length: 8 }, (_, k) => { for (let f = 0; f < 6; f++) { const a = (f + 0.5 - 3) * Math.PI / 3, on1 = (d) => (Math.sin(a - d * Math.PI / 3) > 0 ? 1 : 0); if (on1(0) + 2 * on1(1) + 4 * on1(2) === k) return FIELDS[f]; } return WHITE; });
function ballStrip(n, Y, spacing) {
  clear(n);
  const s = Math.min(spacing, 0.006), y = (Y - BALL_Y) / BALL_R, S3 = Math.sqrt(3) / 2;
  if (y * y > 1.12) return;
  for (let i = 0; i < n; i++) {
    const x = X[i] / BALL_R, q = x * x + y * y;
    if (q > 1.12) continue;
    const a = q < 0.85 ? 1 : cover((1 - Math.sqrt(q)) * BALL_R, s), z = Math.sqrt(Math.max(0, 1 - q));
    if (a === 0) continue;
    // the ball's own axes: its pole tilted to the right and toward the camera
    const p = 0.42 * x + 0.68 * y + 0.6 * z, u = 0.85 * x - 0.53 * y, w = -0.32 * x - 0.51 * y + 0.8 * z;
    const d0 = u, d1 = 0.5 * u - S3 * w, d2 = -0.5 * u - S3 * w, seam = Math.min(Math.abs(d0), Math.abs(d1), Math.abs(d2), Math.abs(p - 0.93) * 2.5);
    const c = p > 0.93 ? WHITE : SIDES[(d0 > 0 ? 1 : 0) + (d1 > 0 ? 2 : 0) + (d2 > 0 ? 4 : 0)], lit = clamp01(0.36 - 0.42 * x + 0.5 * y + 0.52 * z), v = (0.22 + 0.86 * lit) * (seam < 0.012 ? 0.72 : 1);
    const h = -0.45 * x + 0.55 * y + 0.7 * z, spot = h > 0.85 ? 0.75 * smooth(0.972, 0.995, h) + 0.12 * smooth(0.85, 0.99, h) : 0, under = 0.05 * clamp01(-y);
    lay(i, c[0] * v + spot + under * 0.6, c[1] * v + spot + under, c[2] * v + spot + under * 0.3, a);
  }
}

// The strips by pattern, as scene.mjs drawLayer asks them: the colour and opacity of points x[from..to) at Y, s apart,
// times their opacity into the planes at o + from and on. same: the points are the last call's, at another Y
const STRIPS = { sky: skyStrip, trees: treesStrip, post: postStrip, rider: riderStrip, ball: ballStrip };
export function parkStrip(pattern, x, from, to, Y, s, [lr, lg, lb, la], o, same = false) {
  const n = to - from;
  if (!same) {
    room(n);
    rising = true;
    for (let i = 0; i < n; i++) { X[i] = x[from + i]; if (i > 0 && X[i] < X[i - 1]) rising = false; }
  }
  STRIPS[pattern](n, Y, s);
  for (let i = 0, j = o + from; i < n; i++, j++) { const full = A[i] > FULL; lr[j] = R[i]; lg[j] = G[i]; lb[j] = B[i]; la[j] = full ? 1 : A[i]; }
}
// ... and as PATTERNS has them: one point, its colour not yet times its opacity; `strip`: parkStrip for it
const point = (name, strip) => Object.assign((x, y, o, s = 0) => {
  room(1);
  X[0] = x; rising = false;
  strip(1, y, s);
  const a = A[0] > FULL ? 1 : A[0], k = a > 0 ? 1 / a : 0;
  o[0] = R[0] * k; o[1] = G[0] * k; o[2] = B[0] * k; o[3] = a;
}, { strip: parkStrip.bind(null, name) });
export const PARK = Object.fromEntries(Object.entries(STRIPS).map(([name, strip]) => [name, point(name, strip)]));

// Where each can be opaque (scene.mjs EXTENTS): rectangles [X0, Y0, X1, Y1] (m), a pixel's edge at the widest s included
export const PARK_EXTENTS = {
  trees: [[-INF, -EYE - 0.13, INF, 3.75]],
  post: [[-0.107, -0.0575, 0.353, 0.1775], [0.078, -INF, 0.168, 0.2125]],
  rider: [[-0.91, -1.61, 0.91, 0.3], [-INF, PATH_END - 0.01, INF, -EYE]],
  ball: [[-0.12, -0.16, 0.12, 0.08]],
};

// for the other drawings (scenedraw.mjs, scenerace.mjs)
// lane: the noise at x, y by the row k of ROWS, for points asked along a strip
const noiseAt = (x, y) => { if (lattice === null) makeLattice(); return noise(x, y); };
const lane = (k, x, y) => { if (rowY[k] !== y) { if (lattice === null) makeLattice(); row(k, y); } return on(k, x); };
export { noiseAt as noise, lane, clamp01, smooth, hash, cover, left, GLYPHS, EYE };
