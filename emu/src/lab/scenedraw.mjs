// Drawings of things by rule, for S-SCENE's race and its subjects (scenerace.mjs, scenesubjects.mjs): no picture file,
// no table of pixels, no firmware evidence. A drawing is a list of shapes, back to front, in metres, x to the right and
// y up. A shape is a closed outline and what fills it: a colour under one sun, as if the outline were filled with a body
// that is round towards its edges.
//
//   area(points, more)    an outline through points [x, y], smooth; [x, y, 1] is a corner
//   oval(x, y, rx, ry, more)   an ellipse; more.deg turns it anticlockwise
//   rod(points, more)     a body along a smooth line of [x, y, radius], round at both ends
//   ring(x, y, r1, r0, more)   a disc of radius r1 with a hole of r0
//   lettering(string, x, y, h, more)   letters h m high from x, y on, as thin rods
//   more: { c: its colour (reflectance r, g, b), gloss: how much of the sky it mirrors (0: none), k: a factor on its
//     light, a: its opacity (1), soft: how wide its edge fades (m, 0; not for a point without a size), round: how far
//     in from the edge it curves (m; without it to its middle; 0: flat), like: the shape whose curve it follows (paint
//     on a panel), within: the shape it does not reach out of, tex(x, y, s): a factor on its light, part: the name of
//     the part of a subject it belongs to, off: true: no part of the thing itself (its shadow) }
//   boundsOf(shapes)      [x0, y0, x1, y1] of them all, without those that are `off`
//   patternOf(shapes, ...)   the drawing as a pattern of scene.mjs PATTERNS, with a `strip` for a row of points
//
// The light comes from the left, above and behind the camera, as in the park (scenepark.mjs).
//
// A pattern with a pixel's size s (m) draws a whole row of itself at once, at places s times GRAIN apart that are the same
// for every frame, and keeps it: a drawing that moves is read from its rows between two such places, and shaded again only
// at a new size. So a point's colour depends on its own x, y and s alone (test/test_scene.mjs holds a row of points
// against single ones), and a moving drawing costs no more than a flat one. Without a size (s 0) a point is asked by itself.
import { noise, clamp01, smooth, GLYPHS } from './scenepark.mjs';

const SUN = [-0.46, 0.62, 0.635], HALF = (() => { const v = [SUN[0], SUN[1], SUN[2] + 1], l = Math.hypot(...v); return v.map((c) => c / l); })();

// ---- outlines: polygons [x, y, x, y, ...], a smooth line cut into STEPS pieces between two of its points
const STEPS = 7;
function along(points, closed) {
  const n = points.length, out = [], at = (i) => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))], width = points[0].length > 2 && !closed ? 3 : 2;
  // the direction at a point: from the one before to the one after; at a corner (or an end) towards the other end of the piece
  const way = (i, from, to) => {
    const p = at(i), a = at(i - 1), b = at(i + 1), l = Math.hypot(to[0] - from[0], to[1] - from[1]), sharp = closed ? p[2] : i === 0 || i === n - 1;
    const dx = sharp ? to[0] - from[0] : b[0] - a[0], dy = sharp ? to[1] - from[1] : b[1] - a[1], k = l / (Math.hypot(dx, dy) || 1);
    return [dx * k, dy * k];
  };
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = at(i), q = at(i + 1), u = way(i, p, q), v = way((i + 1) % (closed ? n : Infinity), p, q), pieces = closed && p[2] && q[2] ? 1 : STEPS;
    for (let k = 0; k < pieces; k++) {
      const t = k / pieces, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = 3 * t2 - 2 * t3, d = t3 - t2;
      out.push(a * p[0] + b * u[0] + c * q[0] + d * v[0], a * p[1] + b * u[1] + c * q[1] + d * v[1]);
      if (width === 3) out.push(p[2] + (q[2] - p[2]) * t);
    }
  }
  if (!closed) out.push(...at(n - 1));
  return out;
}
const SLOTS = 24;                                        // an outline's edges by the heights they cross, in SLOTS bands
// loops: closed lines of [x, y, ...]; a place is inside where they go round it (a hole: a second line the other way
// round)
function shape(loops, more) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, o = 0;
  const edges = new Float64Array(2 * loops.reduce((n, line) => n + line.length, 0));
  for (const line of loops) for (let i = 0; i < line.length; i += 2) {
    const j = (i + 2) % line.length, x = line[i], y = line[i + 1];
    edges[o++] = x; edges[o++] = y; edges[o++] = line[j]; edges[o++] = line[j + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { c: [0.5, 0.5, 0.5], gloss: 0, k: 1, a: 1, soft: 0, round: null, like: null, within: null, tex: null, part: null, off: false, ...more, edges, box: [x0, y0, x1, y1], slots: null, curve: null };
}
// a shape's edges by the bands they cross, made when it is first drawn: each its lower and upper end, its x at the
// lower one, its slope, and 1 where the outline goes up
function slotsOf({ edges, box: [, y0, , y1] }) {
  const slots = Array.from({ length: SLOTS }, () => []), k = SLOTS / (y1 - y0 || 1);
  for (let i = 0; i < edges.length; i += 4) {
    const ax = edges[i], ay = edges[i + 1], bx = edges[i + 2], by = edges[i + 3];
    if (ay === by) continue;
    const edge = ay < by ? [ay, by, ax, (bx - ax) / (by - ay), 1] : [by, ay, bx, (bx - ax) / (by - ay), -1];
    for (let n = Math.max(0, Math.floor((edge[0] - y0) * k)); n <= Math.min(SLOTS - 1, Math.floor((edge[1] - y0) * k)); n++) slots[n].push(...edge);
  }
  return slots.map((e) => Float64Array.from(e));
}
export const area = (points, more) => shape([along(points, true)], more);
const circle = (cx, cy, rx, ry, deg = 0, n = 40) => {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  return Array.from({ length: 2 * n }, (_, i) => { const t = (i >> 1) / n * 2 * Math.PI, u = rx * Math.cos(t), v = ry * Math.sin(t); return i & 1 ? cy + u * s + v * c : cx + u * c - v * s; });
};
export const oval = (cx, cy, rx, ry, { deg = 0, ...more } = {}) => shape([circle(cx, cy, rx, ry, deg)], more);
// (the hole's line goes the other way round)
export const ring = (cx, cy, r1, r0, more) => shape([circle(cx, cy, r1, r1), circle(cx, cy, r0, -r0)], more);
export function rod(points, more) {
  const p = points.length > 2 ? along(points, false) : points.flat(), n = p.length / 3, left = [], right = [];
  const way = (i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return Math.atan2(p[3 * b + 1] - p[3 * a + 1], p[3 * b] - p[3 * a]); };
  for (let i = 0; i < n; i++) {
    const [x, y, r] = p.slice(3 * i, 3 * i + 3), t = way(i), end = i === 0 ? 1 : i === n - 1 ? -1 : 0;
    // (the round ends: half a turn in steps, from the right side round the start to the left one, and back at the end)
    if (end === 1) for (let k = 1; k < 8; k++) left.push(x + r * Math.cos(t - Math.PI / 2 - k * Math.PI / 8), y + r * Math.sin(t - Math.PI / 2 - k * Math.PI / 8));
    left.push(x - r * Math.sin(t), y + r * Math.cos(t));
    if (end === -1) for (let k = 1; k < 8; k++) left.push(x + r * Math.cos(t + Math.PI / 2 - k * Math.PI / 8), y + r * Math.sin(t + Math.PI / 2 - k * Math.PI / 8));
    right.push([x + r * Math.sin(t), y - r * Math.cos(t)]);
  }
  return shape([[...left, ...right.reverse().flat()]], more);
}
const SIGNS = {
  ...GLYPHS,
  1: [[1, 4.8, 2.4, 6, 2.4, 0]], 2: [[0, 4.6, 0.9, 6, 3.1, 6, 4, 4.7, 3.7, 3.3, 0, 0, 4, 0]], 5: [[3.8, 6, 0.4, 6, 0.1, 3.5, 2.8, 3.8, 4, 2.7, 3.9, 1, 2.8, 0, 0.8, 0, 0, 0.9]],
  7: [[0, 6, 4, 6, 1.4, 0]], 8: [[1.2, 3.2, 0.2, 4.2, 0.4, 5.4, 1.4, 6, 2.6, 6, 3.6, 5.4, 3.8, 4.2, 2.8, 3.2, 1.2, 3.2, 0, 1.9, 0.2, 0.6, 1.4, 0, 2.6, 0, 3.8, 0.6, 4, 1.9, 2.8, 3.2]],
  C: [[4, 5, 2.8, 6, 1.2, 6, 0, 4.6, 0, 1.4, 1.2, 0, 2.8, 0, 4, 1]], G: [[4, 5, 2.8, 6, 1.2, 6, 0, 4.6, 0, 1.4, 1.2, 0, 2.8, 0, 4, 1, 4, 2.8, 2.4, 2.8]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], P: [[0, 0, 0, 6, 2.8, 6, 4, 5.2, 4, 3.7, 2.8, 2.9, 0, 2.9]],
  R: [[0, 0, 0, 6, 2.8, 6, 4, 5.2, 4, 3.8, 2.8, 3, 0, 3], [2.2, 3, 4, 0]], S: [[4, 5.1, 2.8, 6, 1, 6, 0, 4.9, 0.3, 3.6, 3.6, 2.5, 4, 1.2, 3, 0, 1, 0, 0, 0.9]], T: [[0, 6, 4, 6], [2, 6, 2, 0]],
};
export const lettering = (string, x, y, h, { wide = 0.075, slant = 0, ...more }) => [...string].flatMap((c, n) => SIGNS[c].flatMap((p) => Array.from({ length: p.length / 2 - 1 }, (_, i) => rod(
  [i, i + 1].map((k) => [x + (n * 0.92 + (p[2 * k] + slant * p[2 * k + 1]) / 6) * h, y + p[2 * k + 1] * h / 6, wide * h]), { round: 0, ...more }))));

export const boundsOf = (shapes) => shapes.filter((s) => !s.off).reduce((b, { box }) => [Math.min(b[0], box[0]), Math.min(b[1], box[1]), Math.max(b[2], box[2]), Math.max(b[3], box[3])], [Infinity, Infinity, -Infinity, -Infinity]);

// ---- the curve of a shape: which way its surface leans (two numbers of -1 to 1, to the right and up), on a grid over
// its box, made when it is first drawn. At the edge it faces outwards, `round` further in (or in its middle) the camera
function curveOf(q) {
  const [x0, y0, x1, y1] = q.box, w = x1 - x0, h = y1 - y0, cell = Math.max(Math.max(w, h) / 64, Math.min(w, h) / 24), nx = Math.max(4, Math.ceil(w / cell) + 1), ny = Math.max(4, Math.ceil(h / cell) + 1);
  const dx = w / (nx - 1), dy = h / (ny - 1), { edges } = q, m = edges.length, deep = new Float64Array(nx * ny);
  let most = 1e-9;
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) {
    const x = x0 + i * dx, y = y0 + j * dy;
    let best = Infinity, turns = 0;
    for (let e = 0; e < m; e += 4) {
      const ax = edges[e], ay = edges[e + 1], ex = edges[e + 2] - ax, ey = edges[e + 3] - ay, t = clamp01(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)), u = x - ax - t * ex, v = y - ay - t * ey;
      best = Math.min(best, u * u + v * v);
      if ((ay > y) !== (ay + ey > y) && x < ex * (y - ay) / ey + ax) turns += ey > 0 ? 1 : -1;
    }
    deep[o] = turns ? Math.sqrt(best) : 0;
    most = Math.max(most, deep[o]);
  }
  const R = Math.min(q.round ?? Infinity, most), up = (d) => { const t = 1 - Math.min(1, d / R); return R * Math.sqrt(1 - t * t); };
  let H = deep.map(up);
  for (let pass = 0; pass < 2; pass++) {
    const from = H, at = (i, j) => from[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    H = from.map((v, o) => { const i = o % nx, j = Math.floor(o / nx); return (4 * v + 2 * (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) + at(i - 1, j - 1) + at(i + 1, j - 1) + at(i - 1, j + 1) + at(i + 1, j + 1)) / 16; });
  }
  const lean = new Float32Array(2 * nx * ny), H0 = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? 0 : H[j * nx + i]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = (H0(i - 1, j) - H0(i + 1, j)) / (2 * dx), b = (H0(i, j - 1) - H0(i, j + 1)) / (2 * dy), l = Math.sqrt(1 + a * a + b * b);
    lean[2 * (j * nx + i)] = a / l; lean[2 * (j * nx + i) + 1] = b / l;
  }
  return { x0, y0, nx, ny, kx: 1 / dx, ky: 1 / dy, lean };
}

// ---- a row of a drawing: n points at x0 + i step, all of one y, into R, G, B, A (light times opacity, opacity)
let room = 0, R = null, G = null, B = null, A = null, C = null, D = null;
function rooms(n) { if (n > room) { room = n; [R, G, B, A, C, D] = Array.from({ length: 6 }, () => new Float64Array(n)); } }
const cross = new Float64Array(256);                    // where a height crosses an outline, and which way it goes there
const FULL = 0.998;
function drawRow(shapes, n, X0, step, y, s) {
  R.fill(0, 0, n); G.fill(0, 0, n); B.fill(0, 0, n); A.fill(0, 0, n);
  const at = (x) => (x - X0) / step;
  for (let k = shapes.length - 1; k >= 0; k--) {
    const q = shapes[k], [x0, y0, x1, y1] = q.box, e = s > 0 ? Math.max(s, q.soft) : 0, half = e / 2;
    if (y < y0 - half || y > y1 + half) continue;
    let from = Math.max(0, Math.ceil(at(x0 - half))), to = Math.min(n, Math.floor(at(x1 + half)) + 1);
    while (from < to && A[from] > FULL) from++;
    while (to > from && A[to - 1] > FULL) to--;
    if (from >= to) continue;
    if (!inside(q, C, from, to, X0, step, y, s)) continue;
    if (q.within !== null) { if (!inside(q.within, D, from, to, X0, step, y, s)) continue; for (let p = from; p < to; p++) C[p] *= D[p]; }
    shade(q, from, to, X0, step, y, s);
  }
}
// how much of the square of each point from..to lies inside a shape, into `into`; false: of none
function inside(q, into, from, to, X0, step, y, s) {
  const [, y0, , y1] = q.box, e = s > 0 ? Math.max(s, q.soft) : 0, half = e / 2, at = (x) => (x - X0) / step, slots = q.slots ??= slotsOf(q);
  // how much of each point's square lies inside: exact along x, at a few heights along y
  const lines = e === 0 ? 1 : q.soft > s ? 9 : 4;
  into.fill(0, from, to);
  let some = false;
  for (let l = 0; l < lines; l++) {
    const v = y + e * ((l + 0.5) / lines - 0.5), slot = slots[Math.min(SLOTS - 1, Math.floor((v - y0) * SLOTS / (y1 - y0)))];
    if (v < y0 || v >= y1 || slot === undefined) continue;
    let m = 0;
    for (let i = 0; i < slot.length; i += 5) {
      if (v < slot[i] || v >= slot[i + 1]) continue;
      const x = slot[i + 2] + (v - slot[i]) * slot[i + 3];
      let j = m;
      while (j > 0 && cross[2 * j - 2] > x) { cross[2 * j] = cross[2 * j - 2]; cross[2 * j + 1] = cross[2 * j - 1]; j--; }
      cross[2 * j] = x; cross[2 * j + 1] = slot[i + 4]; m++;
    }
    for (let i = 0, turns = 0, a = 0; i < m; i++) {
      if (turns === 0) a = cross[2 * i];
      turns += cross[2 * i + 1];
      if (turns !== 0) continue;
      const b = cross[2 * i], i0 = Math.max(from, Math.ceil(at(a - half))), i1 = Math.min(to, Math.floor(at(b + half)) + 1);
      some = true;
      if (e === 0) { for (let p = i0; p < i1; p++) { const x = X0 + p * step; if (x >= a && x < b) into[p] = 1; } continue; }
      // (between the two edges it is all of the square, without asking)
      const one = 1 / lines, m0 = Math.min(i1, Math.max(i0, Math.ceil(at(a + half)) + 1)), m1 = Math.max(m0, Math.min(i1, Math.floor(at(b - half)) - 1));
      for (let p = i0; p < i1; p++) { if (p === m0) { for (; p < m1; p++) into[p] += one; if (p >= i1) break; } const x = X0 + p * step; into[p] += (clamp01((x - a) / e + 0.5) - clamp01((x - b) / e + 0.5)) * one; }
    }
  }
  return some;
}
function shade(q, from, to, X0, step, y, s) {
  const [cr, cg, cb] = q.c, { gloss, k: light, a: opacity, tex } = q, flat = q.like === null && q.round === 0;
  const { x0, y0, nx, ny, kx, ky, lean } = flat ? { nx: 2, ny: 2 } : (q.like ?? q).curve ??= curveOf(q.like ?? q);
  const v = flat ? 0 : Math.min(ny - 1.001, Math.max(0, (y - y0) * ky)), j = v | 0, fv = v - j, row = 2 * j * nx;
  for (let p = from; p < to; p++) {
    const in1 = C[p];
    if (in1 <= 0 || A[p] > FULL) continue;
    const x = X0 + p * step;
    let nX = 0, nY = 0;
    if (!flat) {
      const u = Math.min(nx - 1.001, Math.max(0, (x - x0) * kx)), i = u | 0, fu = u - i, o = row + 2 * i, b = o + 2 * nx;
      const top = (1 - fu) * (1 - fv), t1 = fu * (1 - fv), t2 = (1 - fu) * fv, t3 = fu * fv;
      nX = lean[o] * top + lean[o + 2] * t1 + lean[b] * t2 + lean[b + 2] * t3; nY = lean[o + 1] * top + lean[o + 3] * t1 + lean[b + 1] * t2 + lean[b + 3] * t3;
    }
    const nZ = Math.sqrt(Math.max(0, 1 - nX * nX - nY * nY)), sun = SUN[0] * nX + SUN[1] * nY + SUN[2] * nZ;
    let l = 0.33 + 0.17 * nY + (sun > 0 ? 0.8 * sun : 0), shine = 0;
    if (tex !== null) l *= tex(x, y, s);
    if (gloss > 0) {
      // what a lacquered surface mirrors: the sky above, a dark band where the ground begins; and the sun
      const up = 2 * nZ * nY, edge = 1 - nZ, h = HALF[0] * nX + HALF[1] * nY + HALF[2] * nZ;
      shine = gloss * ((0.07 + 0.42 * edge * edge) * smooth(0.02, 0.5, up) + 0.13 * smooth(0.3, 0.42, up) * (1 - 0.6 * smooth(0.5, 0.9, up)) + 0.6 * smooth(0.984, 0.998, h));
      l *= 1 - 0.22 * gloss * smooth(-0.02, -0.4, up);
    }
    l *= light;
    const w = Math.min(1, in1) * opacity * (1 - A[p]);
    R[p] += Math.min(1, cr * l + 0.92 * shine) * w; G[p] += Math.min(1, cg * l + 0.97 * shine) * w; B[p] += Math.min(1, cb * l + shine) * w; A[p] += w;
  }
}

// ---- the rows kept. GRAIN: how far apart a row's places are, in pixels; no row has more than MOST of them (a longer
// drawing's: `most`), and a drawing's rows no more than about KEPT bytes. Beyond that a new row takes the place of those
// not asked for in the last STALE rows (more than a frame has, or a tile of one: hiresscene.mjs), so that a view that
// moved is kept again soon; where there are none, as in a frame with more rows than fit, it is drawn, read and dropped.
// Rows of several sizes are kept side by side: a scene may have two of a kind at different distances
const GRAIN = 0.75, MOST = 4096, KEPT = 24e6, STALE = 4096, ONE = 65535;
// shapes: a list, or a function that gives it when it is first drawn. (mx, my): where the pattern's 0, 0 is on the
// drawing. widest: the largest pixel its edges are drawn for (m), beyond which it reaches no further out: `reach` past
// its bounds, half a pixel and the next place of the row. partAt(X, Y): the part the front shape there belongs to, or
// null
export function patternOf(shapes, [bx0, by0, bx1, by1], [mx, my], widest, most = MOST) {
  let list = null, size = NaN, rows = null, bytes = 0, asked = 0, last = NaN, lastRow = null;
  const lo = bx0 - widest / 2, hi = bx1 + widest / 2, own = () => (list ??= typeof shapes === 'function' ? shapes() : shapes);
  const sizes = new Map(), room = (r) => 64 + (r ? r.v.byteLength : 0);        // sizes: s -> its rows
  // the row at y for pixels of s: { i0, n, step, v }, its n places from i0 on, four numbers each; null: nothing there
  function rowAt(y, s) {
    if (s !== size) { size = s; last = NaN; rows = sizes.get(s); if (rows === undefined) sizes.set(s, rows = new Map()); }
    if (y === last) return lastRow;
    // (rows: y -> { r, at: when it was last asked for }, the one asked for longest ago first)
    const had = rows.get(y);
    let r;
    asked++;
    if (had !== undefined) { r = had.r; had.at = asked; rows.delete(y); rows.set(y, had); } else {
      const e = Math.min(s, widest), step = Math.max(GRAIN * e, (hi - lo) / most), first = Math.floor(lo / step) - 1, n = Math.ceil(hi / step) + 2 - first;
      r = null;
      if (y > by0 - e / 2 && y < by1 + e / 2) {
        rooms(n);
        drawRow(own(), n, first * step, step, y, e);
        let a = 0, b = n;
        while (a < b && A[a] === 0) a++;
        while (b > a && A[b - 1] === 0) b--;
        if (a < b) {
          // (one place more on each side, empty: the edge's other neighbour)
          const v = new Uint16Array(4 * (b - a + 2));
          for (let i = a, o = 4; i < b; i++, o += 4) { const full = A[i] > FULL; v[o] = R[i] * ONE + 0.5; v[o + 1] = G[i] * ONE + 0.5; v[o + 2] = B[i] * ONE + 0.5; v[o + 3] = full ? ONE : A[i] * ONE + 0.5; }
          r = { i0: first + a - 1, n: b - a + 2, step, v };
        }
      }
      if (bytes >= KEPT) for (const [z, of] of sizes) {
        for (const [k, old] of of) { if (bytes < KEPT || asked - old.at <= STALE) break; of.delete(k); bytes -= room(old.r); }
        if (of.size === 0 && of !== rows) sizes.delete(z);
        if (bytes < KEPT) break;
      }
      if (bytes < KEPT) { rows.set(y, { r, at: asked }); bytes += room(r); }
    }
    last = y; lastRow = r;
    return r;
  }
  const px = new Float64Array(4);
  function one(x, y, s) {
    px[0] = px[1] = px[2] = px[3] = 0;
    if (s > 0) {
      const r = rowAt(y, s);
      if (r === null) return;
      const u = x / r.step - r.i0, i = Math.floor(u), f = u - i;
      if (i < 0 || i >= r.n - 1) return;
      for (let c = 0, o = 4 * i, { v } = r; c < 4; c++, o++) px[c] = (v[o] + (v[o + 4] - v[o]) * f) / ONE;
    } else if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1) {
      rooms(1); drawRow(own(), 1, x, 1, y, 0);
      px[0] = R[0]; px[1] = G[0]; px[2] = B[0]; px[3] = A[0] > FULL ? 1 : A[0];
    }
  }
  function pattern(X, Y, o, s = 0) {
    one(X + mx, Y + my, s);
    const a = px[3], k = a > 0 ? 1 / a : 0;
    o[0] = px[0] * k; o[1] = px[1] * k; o[2] = px[2] * k; o[3] = a;
  }
  pattern.reach = (0.5 + GRAIN) * widest + 1e-6;
  pattern.partAt = (X, Y) => {
    for (const q of [...own()].reverse()) { rooms(1); drawRow([q], 1, X + mx, 1, Y + my, 0); if (A[0] > 0.5) return q.part; }
    return null;
  };
  // scene.mjs drawLayer's and sceneLight's row: the points x[from..to) of one Y, the light times the opacity into the
  // planes at o + from and on
  pattern.strip = (x, from, to, Y, s, [lr, lg, lb, la], o) => {
    const y = Y + my;
    if (!(s > 0)) { for (let i = from; i < to; i++) { one(x[i] + mx, y, 0); lr[o + i] = px[0]; lg[o + i] = px[1]; lb[o + i] = px[2]; la[o + i] = px[3]; } return; }
    const r = rowAt(y, s), end = r ? r.n - 1 : 0;
    for (let i = from; i < to; i++) {
      const j = o + i;
      if (r !== null) {
        const u = (x[i] + mx) / r.step - r.i0, k = Math.floor(u);
        if (k >= 0 && k < end) {
          const f = u - k, { v } = r, p = 4 * k;
          lr[j] = (v[p] + (v[p + 4] - v[p]) * f) / ONE; lg[j] = (v[p + 1] + (v[p + 5] - v[p + 1]) * f) / ONE; lb[j] = (v[p + 2] + (v[p + 6] - v[p + 2]) * f) / ONE; la[j] = (v[p + 3] + (v[p + 7] - v[p + 3]) * f) / ONE;
          continue;
        }
      }
      lr[j] = lg[j] = lb[j] = la[j] = 0;
    }
  };
  return pattern;
}

// ---- textures: a factor on the light at x, y for pixels of s, gone where they are finer than a pixel
const seen = (f) => 1 - smooth(0.35, 0.9, f);            // f: how many of its cells a pixel covers
export const mottle = (cells, depth) => (x, y, s) => 1 + depth * seen(cells * s) * 2 * (noise(x * cells + 40, y * cells + 40) - 0.5);
// hair or feathers that lie along deg (anticlockwise from the right), `cells` of them to a metre across; they show from
// far as locks a few times as wide
export const hair = (deg, cells, depth) => {
  const c = Math.cos(deg * Math.PI / 180), n = Math.sin(deg * Math.PI / 180);
  return (x, y, s) => {
    const u = x * c + y * n + 50, v = y * c - x * n + 50, bend = 0.5 * noise(u * cells * 0.05, v * cells * 0.05);
    return 1 + 2 * depth * (seen(cells * s) * (noise(u * cells * 0.12, v * cells + bend * 6) - 0.5) + 0.7 * seen(cells * 0.3 * s) * (noise(u * cells * 0.045 + 9, v * cells * 0.3 + bend * 3) - 0.5));
  };
};
