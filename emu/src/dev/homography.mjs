// The A53's program `hhhr` as a function (S-HHHR, src/lab/hireshand.mjs; docs/hle-gaps/4.3.md 4.3.123): where a frame
// of a handheld High Res Shot lies against the first, as up to three planes, from the blocks EMS1 found
// (src/dev/ems1match.mjs). CPU 0 asks by 48 bytes on port 30 (E143 0x504a2607..0x504a2687) and takes 112 on port 31.
// The program's own addresses are written h:, those of E143's binary; D unless tagged, by its disassembly alone: the
// program was not run beside this.
//   frame 1        two maps of its luma: which blocks have texture, and which are sky. The answer is 112 bytes of 0
//   a later frame  the blocks that count, as pairs (the block's middle, the place it was found at) from the picture's
//                  middle; then for each plane RANSAC, a least-squares fit, ten Levenberg-Marquardt steps, and limits
//   A-HHHR-1 (I)   the draws of RANSAC: the generator, its seed for each shot, the 55 draws of four pairs from four
//                  quarters and the count that wins are the program's; how a draw picks its pair in a quarter, and the
//                  first fit (by normal equations here, by an eigenvalue routine there, h:147b8), are the lab's. Where
//                  the pairs agree on a plane both end at it; where they do not, the planes can differ
// The matrix takes a place in the frame to the first frame's, in the sensor's pixels from the middle.
// Pure: no firmware, no session.
export const REQUEST_BYTES = 48, ANSWER_BYTES = 112, PLANES = 3;
const SEED = 0x19750113, DRAWS = 55, TRIES = 20, STEPS = 10;
const COUNTS = 0x00f09fff;                                                   // a record's word 0 has none of these (h:11250)
const TEXTURE = 0.3, SKY_MEDIAN = 120, SKY_OVER = 30;                        // h:13f50, h:13e2c, h:140a4
const TILT = 1.0965e-5, SHIFT = [-256, 255], SCALE = [0.98, 1.02], TURN = 0.0436, MEMBER = 0.25;   // luma pixels
const HEAD = 64, RECORD = 64;

// the request's fields, from its bytes; skip: why it is not one of the form read
export function requestOf(b) {
  const v = new DataView(b.buffer, b.byteOffset, REQUEST_BYTES), half = (o) => v.getUint16(o, true), s16 = (o) => v.getInt16(o, true);
  // (a later frame's pitch is 0: its luma is not read)
  const Q = { luma: v.getUint32(0, true), records: v.getUint32(4, true), frame: half(8) + 1, side: { 3: 2, 6: 1, 8: 3 }[half(10) & 15] ?? 0, pitch: half(12), width: half(14), height: half(16), scale: half(18),
    block: half(22), x: s16(24), y: s16(26), across: s16(28), below: s16(30), cols: half(32), rows: half(34), answer: v.getUint32(44, true) };
  const last = [Q.x + (Q.cols - 1) * Q.across + Q.block, Q.y + (Q.rows - 1) * Q.below + Q.block];
  Q.skip = !Q.answer || !(Q.frame === 1 ? Q.luma : Q.records) ? 'an address of it is 0' : !Q.scale || half(20) !== Q.scale ? `the scales ${Q.scale} and ${half(20)}`
    : !Q.cols || !Q.rows || !Q.block || Q.x < 0 || Q.y < 0 || last[0] > Q.width || last[1] > Q.height || (Q.frame === 1 && Q.pitch < Q.width) ? `${Q.cols} x ${Q.rows} blocks of ${Q.block} up to (${last}) of ${Q.width} x ${Q.height}, ${Q.pitch} bytes a row`
      : half(36) || half(38) || half(40) !== Q.cols || half(42) !== Q.rows ? `a window of (${[36, 38, 40, 42].map(half)}), not the whole grid` : null;
  return Q;
}

const median = (a) => (a.length ? Float64Array.from(a).sort()[a.length >> 1] : 0);

// 1 where a block or two that lie over against each other beside it are 1 (left and right, above and below, a diagonal)
function closed(map, cols, rows) {
  const at = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows ? 0 : map[r * cols + c]);
  return map.map((v, i) => { const c = i % cols, r = Math.floor(i / cols); return v || [[1, 0], [0, 1], [1, 1], [1, -1]].some(([x, y]) => at(c - x, r - y) && at(c + x, r + y)) ? 1 : 0; });
}

// frame 1's maps (h:13c38): luma its bytes. {texture, sky (null where it is not used)}
export function mapsOf(luma, Q) {
  const { cols, rows, side } = Q, n = cols * rows, texture = new Uint8Array(n), sky = new Uint8Array(n), medians = new Uint8Array(n), upper = [], rest = [];
  const one = new Uint8Array((Q.block + 1 >> 1) ** 2);
  for (let b = 0; b < n; b++) {
    const c = b % cols, r = Math.floor(b / cols), x = Q.x + c * Q.across, y = Q.y + r * Q.below;
    let k = 0;
    for (let j = 0; j < Q.block; j += 2) for (let i = 0; i < Q.block; i += 2) one[k++] = luma[(y + j) * Q.pitch + x + i];
    one.sort();
    const min = one[0], max = one[k - 1], mid = medians[b] = one[k >> 1];
    texture[b] = max && (max - min) / (max + min) >= TEXTURE ? 1 : 0;
    sky[b] = !texture[b] && mid > SKY_MEDIAN && [r <= 7, c > 10, r > 7, c <= 10][side] ? 1 : 0;
    ([r < 5, c >= cols - 7, r >= rows - 5, c < 7][side] ? upper : rest).push(mid);
  }
  return { texture: closed(texture, cols, rows), sky: median(upper) - median(rest) > SKY_OVER ? closed(sky, cols, rows) : null };
}

// a later frame's pairs (h:111c0): word(b, k) the word k of the block b's record. [{c, r, x, y (the block's middle), u,
// v (where it was found), mx, my}]
export function pairsOf(word, Q, maps) {
  const { cols, rows } = Q, found = new Array(cols * rows).fill(null), s17 = (v) => (v << 15 >> 15) / 256;
  for (let b = 0; b < found.length; b++) {
    if (word(b, 0) & COUNTS || maps.sky?.[b]) continue;
    const mx = s17(word(b, 1)), my = s17(word(b, 2));
    found[b] = { b, c: b % cols, r: Math.floor(b / cols), mx, my, angle: mx ? Math.atan(Math.abs(my) / Math.abs(mx)) * 180 / Math.PI : 90 };
  }
  const good = found.filter(Boolean);
  if (good.length < 4) return [];
  const quarter = quarters(good), parts = [0, 1, 2, 3].map((q) => good.filter((g) => quarter(g) === q)).map((p) => (p.length ? ['mx', 'my', 'angle'].map((k) => median(p.map((g) => g[k]))) : null));
  const spread = [1, 1, 5].map((least, k) => { const v = parts.filter(Boolean).map((p) => p[k]); return Math.max(least, Math.max(...v) - Math.min(...v)); });
  const reach = spread.map((s, k) => Math.max(k < 2 ? 6 : 15, 3 * s));
  const kept = found.map((g) => {
    if (!g) return null;
    const off = ['mx', 'my', 'angle'].map((k, i) => Math.abs(g[k] - parts[quarter(g)][i]));
    return off.every((d, i) => d <= reach[i]) && (maps.texture[g.b] || (off[0] <= spread[0] && off[1] <= spread[1])) ? g : null;
  });
  const beside = (g) => [-1, 0, 1].some((j) => [-1, 0, 1].some((i) => (i || j) && g.c + i >= 0 && g.c + i < cols && g.r + j >= 0 && g.r + j < rows && kept[(g.r + j) * cols + g.c + i]));
  return kept.filter((g) => g && beside(g)).map((g) => {
    const x = Q.x + g.c * Q.across + Q.block / 2 - (Q.width - 1) / 2, y = Q.y + g.r * Q.below + Q.block / 2 - (Q.height - 1) / 2;
    return { ...g, x, y, u: x + g.mx, v: y + g.my };
  });
}
// the quarter of a block round the blocks' middle
function quarters(list) {
  const mid = ['c', 'r'].map((k) => list.reduce((a, g) => a + g[k], 0) / list.length);
  return (g) => (g.c > mid[0] ? 1 : 0) + (g.r > mid[1] ? 2 : 0);
}

const to = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
const missed = (H, p) => { const [x, y] = to(H, p.u, p.v); return (x - p.x) ** 2 + (y - p.y) ** 2; };
const times = (A, B) => Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((s, k) => s + A[3 * Math.floor(i / 3) + k] * B[3 * k + i % 3], 0));
const determinant = (H) => H[0] * (H[4] * H[8] - H[5] * H[7]) - H[1] * (H[3] * H[8] - H[5] * H[6]) + H[2] * (H[3] * H[7] - H[4] * H[6]);
function inverse(H) {
  const [a, b, c, d, e, f, g, h, i] = H, t = determinant(H);
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v / t);
}

// the n equations M x = b with M's rows as arrays; null where it has no one answer
function solve(M, b) {
  const n = b.length, A = M.map((row, i) => [...row, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (!(Math.abs(A[p][k]) > 1e-12)) return null;
    [A[k], A[p]] = [A[p], A[k]];
    for (let i = k + 1; i < n; i++) { const f = A[i][k] / A[k][k]; if (f) for (let j = k; j <= n; j++) A[i][j] -= f * A[k][j]; }
  }
  const x = new Array(n).fill(0);
  for (let k = n - 1; k >= 0; k--) { let v = A[k][n]; for (let j = k + 1; j < n; j++) v -= A[k][j] * x[j]; x[k] = v / A[k][k]; }
  return x;
}
// the normal equations of rows [the eight factors, the value]
function gather(rows) {
  const N = Array.from({ length: 8 }, () => new Array(8).fill(0)), b = new Array(8).fill(0);
  for (const [f, v] of rows) for (let i = 0; i < 8; i++) { if (!f[i]) continue; b[i] += f[i] * v; for (let j = 0; j < 8; j++) N[i][j] += f[i] * f[j]; }
  return [N, b];
}
// the linear fit of (u, v) to (x, y), both brought round their middle to a mean distance of 1 on each axis (h:16050)
export function fit(pairs) {
  const norm = (a, b) => {
    const m = [a, b].map((k) => pairs.reduce((s, p) => s + p[k], 0) / pairs.length), d = [a, b].map((k, i) => pairs.reduce((s, p) => s + Math.abs(p[k] - m[i]), 0) / pairs.length);
    return d[0] && d[1] ? { m, d } : null;
  };
  const P = norm('u', 'v'), Q = norm('x', 'y');
  if (!P || !Q) return null;
  const rows = [];
  for (const p of pairs) {
    const u = (p.u - P.m[0]) / P.d[0], v = (p.v - P.m[1]) / P.d[1], x = (p.x - Q.m[0]) / Q.d[0], y = (p.y - Q.m[1]) / Q.d[1];
    rows.push([[u, v, 1, 0, 0, 0, -u * x, -v * x], x], [[0, 0, 0, u, v, 1, -u * y, -v * y], y]);
  }
  const h = solve(...gather(rows));
  if (!h) return null;
  const H = times(times([Q.d[0], 0, Q.m[0], 0, Q.d[1], Q.m[1], 0, 0, 1], [...h, 1]), [1 / P.d[0], 0, -P.m[0] / P.d[0], 0, 1 / P.d[1], -P.m[1] / P.d[1], 0, 0, 1]);
  return Math.abs(H[8]) > 1e-12 ? H.map((v) => v / H[8]) : null;
}
// Levenberg-Marquardt on the distance in the first frame (h:1674c, h:10e90): lambda 10^k, k from -3 within -16..16
export function refine(H, pairs, steps = STEPS) {
  const error = (h) => pairs.reduce((s, p) => s + missed(h, p), 0);
  let best = H, e = error(H), k = -3;
  for (let n = 0; n < steps; n++) {
    const rows = [];
    for (const p of pairs) {
      const w = best[6] * p.u + best[7] * p.v + 1, [x, y] = to(best, p.u, p.v), u = p.u / w, v = p.v / w;
      rows.push([[u, v, 1 / w, 0, 0, 0, -u * x, -v * x], p.x - x], [[0, 0, 0, u, v, 1 / w, -u * y, -v * y], p.y - y]);
    }
    const [N, b] = gather(rows), own = N.map((row, i) => Math.sqrt(row[i]) || 1);
    // (each unknown on its own scale: the tilts' are 10^5 times the shifts')
    const s = solve(N.map((row, i) => row.map((v, j) => v / own[i] / own[j] * (i === j ? 1 + 10 ** k : 1))), b.map((v, i) => v / own[i]));
    if (!s) break;
    const next = best.map((v, i) => (i < 8 ? v + s[i] / own[i] : 1)), f = error(next);
    if (f < e) { best = next; e = f; k = Math.max(-16, k - 1); } else k = Math.min(16, k + 1);
  }
  return best;
}

const within = (H) => Math.abs(H[6]) < TILT && Math.abs(H[7]) < TILT && [H[2], H[5]].every((v) => v >= SHIFT[0] && v <= SHIFT[1]) && [H[0], H[4]].every((v) => v >= SCALE[0] && v <= SCALE[1])
  && Math.abs(H[1]) <= TURN && Math.abs(H[3]) <= TURN && determinant(H) !== 0;

// the shot's state: frame 1's maps and the draws' generator, from frame to frame
export class Homographies {
  constructor() { this.maps = null; this.state = SEED; }
  draw(n) {                                                                  // xorshift 13, 17, 15
    let s = this.state;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 15;
    this.state = s >>> 0;
    return this.state % n;
  }
  // the largest set of the pairs that one homography of four of them brings within a luma pixel (h:134f8)
  agreed(pairs) {
    const quarter = quarters(pairs), parts = [0, 1, 2, 3].map((q) => pairs.filter((p) => quarter(p) === q)), seen = new Set();
    let best = [];
    for (let n = 0; n < DRAWS; n++) {
      let four = null;
      for (let t = 0; t < TRIES && !four; t++) {
        const s = new Set();
        for (const part of parts) for (let k = 0; k < TRIES; k++) { const from = part.length ? part : pairs, p = from[this.draw(from.length)]; if (!s.has(p)) { s.add(p); break; } }
        const name = [...s].map((p) => p.b).sort((a, b) => a - b).join();
        if (s.size === 4 && !seen.has(name)) { seen.add(name); four = [...s]; }
      }
      const H = four && fit(four), set = H ? pairs.filter((p) => missed(H, p) <= 1) : [];
      if (set.length > best.length) best = set;
      if (best.length === pairs.length) break;                              // (no larger set is left to find)
    }
    return best;
  }
  // the planes of the pairs, each {H (luma pixels), members} (h:1237c)
  planes(pairs, Q) {
    const out = [], least = Math.floor(Q.cols * Q.rows * 9 / 256);
    let free = pairs;
    while (out.length < PLANES && free.length >= 4) {
      const set = this.agreed(free);
      if (set.length < 4) break;
      const first = fit(set), H = first && refine(first, set);
      if (!H || !within(H)) break;
      const back = inverse(H), far = (p) => { const [u, v] = to(back, p.x, p.y); return (u - p.u) ** 2 + (v - p.v) ** 2; };
      const members = free.filter((p) => far(p) < MEMBER * MEMBER);
      if (out.length && members.length < least) break;
      out.push({ H, members: members.length });
      const left = free.filter((p) => far(p) >= MEMBER * MEMBER);
      if (left.length < least) break;
      const mean = ['mx', 'my'].reduce((s, k) => s + Math.abs(left.reduce((a, p) => a + p[k], 0) / left.length), 0);
      if (!(median(left.map(far)) * Q.scale * Q.scale / mean >= 0.5)) break;
      free = left;
    }
    return out;
  }
  // the answer to the request Q. read(address, n): the memory's bytes
  answer(Q, read) {
    if (Q.skip) throw new RangeError(`S-HHHR: ${Q.skip}`);
    const out = new Uint8Array(ANSWER_BYTES), v = new DataView(out.buffer);
    this.last = [];
    if (Q.frame === 1) { this.maps = mapsOf(read(Q.luma, Q.pitch * Q.height), Q); this.state = SEED; return out; }
    if (!this.maps) throw new RangeError(`S-HHHR: the frame ${Q.frame} before the first`);
    const records = read(Q.records, HEAD + Q.cols * Q.rows * RECORD), r = new DataView(records.buffer, records.byteOffset);
    const pairs = pairsOf((b, k) => r.getUint32(HEAD + b * RECORD + 4 * k, true), Q, this.maps), planes = this.last = this.planes(pairs, Q);
    v.setUint32(0, planes.length, true);
    planes.forEach(({ H }, k) => wordsOf(H, Q.scale).forEach((w, i) => v.setInt32(4 + 36 * k + 4 * i, w, true)));
    return out;
  }
}
// a plane's nine words, the matrix's rows on the sensor's pixels: the shifts h13 and h23 by 16, h31 and h32 by 2^30,
// the others by 2^14
export function wordsOf(H, scale) {
  const word = (v, by) => Math.floor(v * by + 0.5);
  return [word(H[0], 16384), word(H[1], 16384), word(H[2] * scale, 16), word(H[3], 16384), word(H[4], 16384), word(H[5] * scale, 16), word(H[6] / scale, 2 ** 30), word(H[7] / scale, 2 ** 30), word(H[8], 16384)];
}
