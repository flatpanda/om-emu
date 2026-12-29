// Job 8 of the image engine's DSP as a function (docs/hle-gaps/4.6.md 4.6.43): the Tripod High Res Shot's eight Bayer frames to
// one of twice their size each way, less 32 columns and rows. As jobs.mjs's: the memory, the first channel's window
// (E143's setter 0x50427acd), the whole job; the work planes are not written. X: the bytes the user's own program gives on
// the interpreter, every pass at work (test_dspjobs.mjs); no camera's file was compared. Pn:x is byte x of job n's program,
// E143's. `wide`: E146's and E147's programs, whose planes keep 14 bits.
// The planes are held whole, 32 bits a place: frames of the camera's size take some gigabytes. A caller in a session would
// go by strips.
// Places are on the grid, twice as dense as a frame, a plane a colour: 0 R, 1 Gr, 2 Gb, 3 B, the site (y & 1) * 2 + (x & 1).
import { GROUP, PACKING, pack, unpack } from './pack.mjs';
import { JobRefused, rowBytes, viewOf } from './jobs.mjs';

export const held = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
// a plane of numbers over the places -EDGE to w + EDGE - 1, -EDGE to h + EDGE - 1
export const EDGE = 16;
export class Plane {
  constructor(w, h) { this.w = w; this.h = h; this.pitch = w + 2 * EDGE; this.v = new Int32Array(this.pitch * (h + 2 * EDGE)); }
  at(x, y) { return (y + EDGE) * this.pitch + x + EDGE; }
}
// the greatest (or the sum) of the n x n places from (x, y) on, for each place whose window is on the plane
export function windowed(p, n, sum = false) {
  const across = new Plane(p.w, p.h), out = new Plane(p.w, p.h), { v, pitch } = p, size = v.length;
  for (const [from, to, step] of [[v, across.v, 1], [across.v, out.v, pitch]]) {
    for (let i = 0, end = size - (n - 1) * step; i < end; i++) {
      let t = from[i];
      for (let k = 1; k < n; k++) { const x = from[i + k * step]; if (sum) t += x; else if (x > t) t = x; }
      to[i] = t;
    }
  }
  return out;
}
export function distance(a, b, of = (v) => v) {
  const d = new Plane(a.w, a.h);
  for (let i = 0; i < d.v.length; i++) d.v[i] = Math.abs(of(a.v[i]) - of(b.v[i]));
  return d;
}
// The curve on the greens before their pattern is looked for (P8:0x54a0), of 12 or, times 4, of 14 bits
export const greenCurve = (u) => (q) => (q < 256 * u ? 0 : q < 512 * u ? 4 * (q - 256 * u) : q < 1024 * u ? 1024 * u + (3 * (q - 512 * u) >> 1) : q < 2048 * u ? q + 768 * u : Math.min(4096 * u - 1, 2816 * u + (5 * (q - 2048 * u) >> 3)));
// the sums of |g1 - g2| over the 8 places with odd i + j of 4 x 4 from (x, y) on (odd: job 8), or over all 16, as it is and with
// g2 read 2 places away on each diagonal; the least and the greatest of the five
const ASIDE = [[0, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]];
export function patternSums(g1, g2, x, y, odd, shift) {
  let least = Infinity, most = -Infinity, own = 0;
  const at = g1.at(x, y), { pitch } = g1;
  for (let k = 0; k < 5; k++) {
    const aside = ASIDE[k][1] * pitch + ASIDE[k][0];
    let s = 0;
    for (let j = 0; j < 4; j++) for (let i = odd ? ~j & 1 : 0; i < 4; i += odd ? 2 : 1) { const p = at + j * pitch + i; s += Math.abs(g1.v[p] - g2.v[p + aside]); }
    s >>= shift;
    if (k === 0) own = s;
    if (s < least) least = s;
    if (s > most) most = s;
  }
  return [own, least, most];
}
// The last pass of the jobs 8 and 13 (P8:0x17660, P13:0x1d60): a plane at (gx, gy) sharp (4 x 4), against the pattern (8 x 8) and
// as the plain mean (4 x 4), mixed by w, the motion, and u, the pattern, 0 to 256. The order of the roundings counts.
// `limited`: job 8's program holds the sharp and the pattern sum to 0 to `most` before it mixes them (P8:0x12060, 0x12100, 0x125c0,
// 0x12620; E146's P8:0x13600, 0x136c0, 0x13b40, 0x13be0); job 13's mixes them as they are and holds the result alone (X)
const SHARP = [-3, -1, -1, 21], SMOOTH = [18, 9, 3, -6, 9, 4, 2, -3, 3, 2, 0, -1, -6, -3, -1, 2];     // (a quarter; SHARP's outermost first)
const FOUR = Int32Array.from({ length: 16 }, (_, k) => { const f = (i) => (i === 1 || i === 2 ? 1 : 0); return SHARP[f(k >> 2) * 2 + f(k & 3)]; });
const EIGHT = Int32Array.from({ length: 64 }, (_, k) => { const f = (i) => (i < 4 ? 3 - i : i - 4); return SMOOTH[f(k >> 3) * 4 + f(k & 7)]; });
const byte = (z) => (z + 128) >> 8;
export function mixed(p, gx, gy, w, u, most, limited = false) {
  const { v, pitch } = p, at = p.at(gx, gy);
  let s = 32, n = 8, t = 64;
  for (let j = 0, k = 0; j < 4; j++) for (let i = 0; i < 4; i++, k++) { const x = v[at + j * pitch + i]; s += FOUR[k] * x; n += x; }
  if (u) for (let j = 0, k = 0; j < 8; j++) for (let i = 0; i < 8; i++, k++) t += EIGHT[k] * v[at + (j - 2) * pitch + i - 2];
  s >>= 6; t >>= 7;
  if (limited) { s = held(s, 0, most); t = held(t, 0, most); }
  return held(byte(byte(s * (256 - w)) * (256 - u)) + byte(byte(t * (256 - w)) * u) + byte((n >> 4) * w), 0, most);
}

// Where the frame's pixel (0, 0) falls on the grid, frame by frame (P8:0x5ca0): the sensor's steps are half a pixel and one
const STEPS = [[4, 3], [7, 2], [8, 5], [5, 6], [2, 5], [2, 7], [5, 8], [7, 8]];
const TOP = 7, IN = 4;                                             // (the packing: 12 bits)
// Sizes with which the program gives an edge of the picture otherwise (X; why was not read), so that they are refused. It goes by tiles
// of TILE columns of a frame: with a last one of 12 columns or of whole vectors (16, 32, 48 ...) the last two to four columns differ,
// of frames narrower than NARROWEST up to 30; with an odd height, on E146 and E147 with one that is no multiple of 4, some
// of the last rows. The camera's 5208 x 3912 are none of these. The columns beyond the picture's 2 w - 32, which fill a row's last
// 16 bytes, are not the program's at some widths (262, for one)
const TILE = 100, NARROWEST = 118;
export function job8(memory, window, { wide = false } = {}) {
  const v = viewOf(window), base = wide ? 0x354 : 0x2d0, u16 = (o) => v.getUint16(o, true), s16 = (o) => v.getInt16(o, true), list = (o, n, f) => Array.from({ length: n }, (_, k) => f(o + 2 * k));
  const frames = Array.from({ length: 8 }, (_, f) => v.getUint32(base + 4 * f, true)), target = v.getUint32(base + 0x20, true), pitch = u16(base + 0x44), outPitch = u16(base + 0x46), w = u16(base + 0x48), h = u16(base + 0x4a), deep = wide && v.getUint32(base + 0xdc, true) !== 0;
  const b = base + 0x4c, black = frames.map((_, f) => list(b + 8 * f, 4, u16)), white = list(b + 64, 4, u16), gain = list(b + 72, 8, u16), [T, o, g, back] = list(b + 88, 4, s16);
  const curves = [b + 96, b + 116].map((at) => ({ x: list(at, 4, u16), b: Array.from(window.subarray(at + 8, at + 12)), s: list(at + 12, 4, s16) })), o2 = s16(b + 136), g2 = s16(b + 138);
  const tile = (w - 1) % TILE + 1;
  if (w < NARROWEST || w % 2 || h < 32 || h % (wide ? 4 : 2) || tile === 12 || tile % 16 === 0) throw new JobRefused(`job 8: frames of ${w} x ${h}`);
  const W = 2 * w, H = 2 * h, up = wide ? 4 : 1, most = 4096 * up - 1, down = wide ? 7 : 5, half = 1 << (down - 1);
  // 1: the samples on the grid, a place each second one, the others from their four neighbours, along the direction in which Gb
  // changes less where the two differ by the threshold
  const raw = [0, 1, 2, 3].map(() => new Plane(W, H)), full = raw.map(() => new Plane(W, H)), MORE = 10, line = new Uint16Array(w + 2 * MORE);
  const last = H - 4, right = W - 4;                                      // (the grid's last row, TOP its first; beyond them each second row is a copy of the last two)
  frames.forEach((frame, f) => {
    const [a, c] = STEPS[f];
    for (let y = Math.ceil((TOP - c) / 2), gy; (gy = 2 * y + c) <= last; y++) {
      unpack(IN, memory.read(frame + y * pitch - MORE / PACKING[IN].per * GROUP, rowBytes(IN, w + 2 * MORE)), line);
      for (let x = -MORE; x < w + MORE; x++) {
        const gx = 2 * x + a, s = (y & 1) * 2 + (x & 1);
        if (gx >= -EDGE && gx < W + EDGE) raw[s].v[raw[s].at(gx, gy)] = held(((line[x + MORE] - black[f][s]) * gain[f] + 64 >> 7) + back, 0, 4095);
      }
    }
  });
  for (const q of raw) {
    for (let y = -EDGE; y < H + EDGE; y++) if (y < TOP || y > last) { const from = y < TOP ? TOP + (y + TOP & 1) : last - (y + last & 1); q.v.copyWithin(q.at(-EDGE, y), q.at(-EDGE, from), q.at(-EDGE, from + 1)); }
    for (let y = -EDGE; y < H + EDGE; y++) for (let x = -EDGE; x < W + EDGE; x++) if (x < TOP || x > right) q.v[q.at(x, y)] = q.v[q.at(x < TOP ? TOP + (x + TOP & 1) : right - (x + right & 1), y)];
  }
  const P = raw[0].pitch, gb = raw[2].v, over = wide ? T + 1 : T;       // (E143 "at least", E146 and E147 "more than")
  for (let y = 1 - EDGE; y < H + EDGE - 1; y++) {
    for (let x = 1 - EDGE; x < W + EDGE - 1; x++) {
      const at = raw[0].at(x, y);
      if (x + y & 1) { for (let s = 0; s < 4; s++) full[s].v[at] = up * Math.min(raw[s].v[at], white[s]); continue; }
      const dh = Math.abs(gb[at - 1] - gb[at + 1]), dv = Math.abs(gb[at - P] - gb[at + P]), way = dv - dh >= over ? 1 : dh - dv >= over ? 2 : 0;
      for (let s = 0; s < 4; s++) {
        const q = raw[s].v, l = white[s], level = Math.min(q[at - 1], l) + Math.min(q[at + 1], l), upright = Math.min(q[at - P], l) + Math.min(q[at + P], l);
        full[s].v[at] = way === 1 ? (wide ? 2 * level : level + 1 >> 1) : way === 2 ? (wide ? 2 * upright : upright + 1 >> 1) : wide ? level + upright : level + upright + 2 >> 2;
      }
    }
  }
  // 2: motion, where the two greens, of different frames, differ
  const moved = windowed(distance(full[1], full[2]), 5), motion = (x, y) => held(((moved.v[moved.at(x, y)] - o * up) * g + half) >> down, 0, 256);
  // 3: the pattern of the colour filter, at half the grid: where the greens agree better a step aside
  const [g1, g2nd] = [1, 2].map((s) => { const c = new Plane(W, H); c.v = full[s].v.map(greenCurve(up)); return c; }), apart = windowed(distance(g1, g2nd), 5);
  const curve = ({ x, b: at, s }, q) => { let k = 3; while (k && q < x[k] * up) k--; return held(at[k] + ((q - x[k] * up) * s[k] >> (wide ? 8 : 6)), 0, 255); };
  const pattern = new Plane(w, h);
  for (let y = 0; y < h + 3; y++) {
    for (let x = 0; x < w + 3; x++) {
      const [own, least, top] = patternSums(g1, g2nd, 2 * x + 2, 2 * y + 2, true, 3), k = curve(curves[0], own - least) * curve(curves[1], top - own);
      pattern.v[pattern.at(x, y)] = held(((Math.min(most, Math.floor((apart.v[apart.at(2 * x + 2, 2 * y + 2)] * k + 2048) / 4096)) - o2 * up) * g2 + half) >> down, 0, 256);
    }
  }
  // 4: widened and smoothed (both windows centred)
  const smooth = windowed(windowed(pattern, 7), 7, true), spread = (x, y) => (smooth.v[smooth.at(x - 6, y - 6)] * 167 + 4096) >> 13;
  // 5: the target
  const wOut = Math.ceil((W - 32) / PACKING[deep ? 3 : IN].per) * PACKING[deep ? 3 : IN].per, mode = deep ? 3 : IN, size = rowBytes(mode, wOut), row = new Uint16Array(size / GROUP * PACKING[mode].per), out = new Uint8Array(size);
  for (let Y = 0; Y < H - 32; Y++) {
    for (let X = 0; X < wOut; X++) {
      const x = X + 16, y = Y + 16, m = motion(x, y), u = spread((X + 2 >> 1) + 6, Y + 14 >> 1), of = (s) => mixed(full[s], x, y, m, u, most, true);
      const p = (X ^ Y) & 1 ? of(1) + of(2) >> 1 : of(X & 1 ? 3 : 0);
      row[X] = wide && !deep ? p >> 2 : p;
    }
    pack(mode, row, out);
    memory.write(target + Y * outPitch, out);
  }
}
