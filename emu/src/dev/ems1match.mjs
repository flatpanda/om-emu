// The EMS1 engine's block search as a function (S-FOCUSVEC, src/lab/focusrun.mjs; S-HANDVEC, src/lab/hireshand.mjs;
// docs/hle-gaps/4.3.md 4.3.123): where the blocks of one luma lie in another, as MDET's frame-vector task (E143
// 0x507fc402) has the engine find it. What the task writes and reads is D, E143's addresses; how the engine compares
// two blocks is not known (?), so that part is the lab's:
//   A-EMS1-2  a displacement's cost is the sum of the absolute differences of the block's pixels (the cost has 23 bits
//             in a candidate, 0x501a8b2b, which such a sum of 32 x 32 bytes fits), over 31 pixels each way; of equal
//             costs the first in the order of the rows and columns stands first
//   A-EMS1-3  every block counts as matched (its record's word 0 is 0), however dear its best place is: the two
//             thresholds the task gives the engine (0x2e8, 0x2fc) are not applied, and the task's own tests are left to
//             refuse it
//   A-EMS1-4  the fraction of a pixel is the lowest point of the parabola through the best cost and its two neighbours,
//             across and down each for itself, held to half a pixel
//   A-EMS1-5  (a handheld High Res Shot's alone, whose reader leaves out the blocks its word 0 marks) of the places no
//             more than a quarter, or half a level a pixel, dearer than the best, the nearest stands: along an edge,
//             and in a block without detail, the best is the noise's. A block does not count where that place is over
//             16 levels a pixel off, nor where it has no detail (the places beside it are as good), unless fewer than
//             16 have any: a frame without detail has not moved
// Pure: no firmware, no session.
export const REACH = 31, BLOCK = 32, KEPT = 80;
export const HEAD_BYTES = 64, RECORD_BYTES = 64, CANDIDATE_BYTES = 8;

// The search a channel's registers name (word(offset): the register, src/dev/ems1.mjs): the two planes, the grid and
// where the results go; skip: the reason another form is refused. The task's set-up gives the grid in 1/2048 of a pixel
// (the steps, 0x507fd956, 0x507fd976) and in 1/64, counted from 1 (the first block, 0x507fd8f1..0x507fd92b); the
// addresses are in units of 16 bytes
export function searchOf(word) {
  const size = word(0xc0), J = { ref: word(0x260) * 16, cur: word(0x264) * 16, pitch: (word(0x270) & 0xffff) * 64, w: size & 0xffff, h: size >>> 16,
    cols: word(0x90) & 0xff, rows: word(0x90) >>> 8 & 0xff, x: (word(0x78) >>> 6) - 1, y: (word(0x7c) >>> 6) - 1, across: word(0x68) / 2048, below: word(0x6c) / 2048,
    candidates: word(0x280) * 16, records: word(0x284) * 16 };
  const whole = [J.across, J.below].every((v) => Number.isInteger(v) && v > 0), last = [J.x + (J.cols - 1) * J.across + BLOCK, J.y + (J.rows - 1) * J.below + BLOCK];
  J.skip = !J.cols || !J.rows || !whole ? `a grid of ${J.cols} x ${J.rows} blocks ${J.across} and ${J.below} pixels apart`
    : J.x < REACH || J.y < REACH || last[0] + REACH > J.w || last[1] + REACH > J.h || J.pitch < J.w ? `blocks from (${J.x}, ${J.y}) to (${last}) of a plane of ${J.w} x ${J.h}, ${J.pitch} bytes a row` : null;
  return J;
}

// the displacements in the order they are tried, the nearest first (the sooner a low cost is known, the sooner the
// others are given up), each with its place in the order of the rows and columns
const SIDE = 2 * REACH + 1;
const TRIED = Array.from({ length: SIDE * SIDE }, (_, k) => ({ k, x: k % SIDE - REACH, y: Math.floor(k / SIDE) - REACH })).sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y || a.k - b.k);
const below = (a, b, c) => { const d = a - 2 * b + c; return d > 0 ? Math.max(-128, Math.min(128, Math.round(128 * (a - c) / d))) : 0; };

// the cost of the block at (bx, by) moved by (dx, dy); Infinity once it is over `most`
const costOf = (ref, cur, pitch, bx, by) => (dx, dy, most) => {
  let sum = 0;
  for (let y = 0; y < BLOCK; y++) {
    let i = (by + y) * pitch + bx, j = (by + y + dy) * pitch + bx + dx;
    for (const end = i + BLOCK; i < end; i++, j++) { const d = ref[i] - cur[j]; sum += d < 0 ? -d : d; }
    if (sum > most) return Infinity;
  }
  return sum;
};

// The sums of the squares of 4, 8 and 16 pixels a side whose first pixel is each one of a plane (`pitch` bytes a row); a
// square that would reach over the right or lower edge has the sum 0 or a part's
export function squareSums(plane, pitch) {
  const rows = Math.floor(plane.length / pitch), by4 = new Uint16Array(pitch * rows), column = new Int32Array(pitch);
  for (let y = 0; y < rows; y++) {
    const add = y * pitch, take = (y - 4) * pitch;
    for (let x = 0; x < pitch; x++) column[x] += plane[add + x] - (y < 4 ? 0 : plane[take + x]);
    if (y >= 3) for (let x = 0, o = (y - 3) * pitch; x + 4 <= pitch; x++) by4[o + x] = column[x] + column[x + 1] + column[x + 2] + column[x + 3];
  }
  const twice = (from, side) => {
    const to = new Uint16Array(pitch * rows);
    for (let y = 0; y + side < rows; y++) for (let x = 0, o = y * pitch, u = o + side * pitch; x + side < pitch; x++, o++, u++) to[o] = from[o] + from[o + side] + from[u] + from[u + side];
    return to;
  };
  const by8 = twice(by4, 4);
  return { by4, by8, by16: twice(by8, 8) };
}
// Whether the block's cost moved by (dx, dy) is over `most` for sure: the differences of the sums of its squares of 16
// pixels, of 8 or of 4 are never more than those of the pixels. No answer changes by it, only the time
const overFor = (ref, { by4, by8, by16 }, pitch, bx, by) => {
  const [S, T, U] = [16, 8, 4].map((side) => {
    const n = BLOCK / side, sums = new Int32Array(n * n);
    for (let y = 0; y < BLOCK; y++) for (let x = 0, i = (by + y) * pitch + bx, r = Math.floor(y / side) * n; x < BLOCK; x++, i++) sums[r + Math.floor(x / side)] += ref[i];
    return sums;
  });
  return (dx, dy, most) => {
    const i = (by + dy) * pitch + bx + dx, j = i + 16 * pitch;
    if (Math.abs(by16[i] - S[0]) + Math.abs(by16[i + 16] - S[1]) + Math.abs(by16[j] - S[2]) + Math.abs(by16[j + 16] - S[3]) > most) return true;
    let sum = 0;
    for (let k = 0, o = i; k < 16; k += 4, o += 8 * pitch) sum += Math.abs(by8[o] - T[k]) + Math.abs(by8[o + 8] - T[k + 1]) + Math.abs(by8[o + 16] - T[k + 2]) + Math.abs(by8[o + 24] - T[k + 3]);
    if (sum > most) return true;
    sum = 0;
    for (let k = 0, o = i; k < 64; o += 4 * pitch) {
      for (let x = 0; x < BLOCK; x += 4, k++) { const d = by4[o + x] - U[k]; sum += d < 0 ? -d : d; }
      if (sum > most) return true;
    }
    return false;
  };
};

// The block of ref at (bx, by) in cur, two planes of `pitch` bytes a row: {x, y} in 1/256 pixel, the place in cur less
// the one in ref, and list, the KEPT best places [cost, dx, dy], the lowest cost first; compared, how
// many places' pixels were gone over. sums: squareSums of cur; near: the place [dx, dy] tried first with those around
// it, for a low cost early (the list goes by the cost and the place, not by the order they are tried in)
const AROUND = 4;
export function matchBlock(ref, cur, pitch, bx, by, sums = squareSums(cur, pitch), near = [0, 0]) {
  const cost = costOf(ref, cur, pitch, bx, by), over = overFor(ref, sums, pitch, bx, by), [nx, ny] = near.map((v) => Math.max(AROUND - REACH, Math.min(REACH - AROUND, v)));
  let compared = 0;
  const costs = new Float64Array(KEPT).fill(Infinity), places = new Int32Array(KEPT);
  const one = (k, x, y) => {
    let n = KEPT - 1;
    if (over(x, y, costs[n])) return;
    const c = cost(x, y, costs[n]);
    compared++;
    if (c > costs[n] || (c === costs[n] && k > places[n])) return;
    for (; n > 0 && (costs[n - 1] > c || (costs[n - 1] === c && places[n - 1] > k)); n--) { costs[n] = costs[n - 1]; places[n] = places[n - 1]; }
    costs[n] = c; places[n] = k;
  };
  for (let y = ny - AROUND; y <= ny + AROUND; y++) for (let x = nx - AROUND; x <= nx + AROUND; x++) one((y + REACH) * SIDE + x + REACH, x, y);
  for (const { k, x, y } of TRIED) if (Math.abs(x - nx) > AROUND || Math.abs(y - ny) > AROUND) one(k, x, y);
  const list = Array.from(costs, (c, n) => [c, places[n] % SIDE - REACH, Math.floor(places[n] / SIDE) - REACH]), [best, x, y] = list[0];
  const beside = (dx, dy) => (Math.abs(x + dx) > REACH || Math.abs(y + dy) > REACH ? null : cost(x + dx, y + dy, Infinity));
  const part = (a, c) => (a === null || c === null ? 0 : below(a, best, c));
  return { x: 256 * x + part(beside(-1, 0), beside(1, 0)), y: 256 * y + part(beside(0, -1), beside(0, 1)), list, compared };
}

// The same by A-EMS1-5: {x, y, plain: it has no detail, lost: its place is too dear}
const NEAR = 1.25, LEVEL = BLOCK * BLOCK / 2, LOST = 16 * BLOCK * BLOCK, FEW = 16;
const NOT = 1 << 20;                                                         // the lowest of the four count bits (0x501a89a4)
export function nearestPlace(ref, cur, pitch, bx, by, sums = squareSums(cur, pitch)) {
  const cost = costOf(ref, cur, pitch, bx, by), dearer = overFor(ref, sums, pitch, bx, by), over = (c) => Math.max(NEAR * c, c + LEVEL);
  let best = cost(0, 0, Infinity), x = 0, y = 0, own = best;
  if (best > LEVEL) {
    const costs = TRIED.map((t) => { const most = over(best), c = dearer(t.x, t.y, most) ? Infinity : cost(t.x, t.y, most); if (c < best) best = c; return c; }), k = costs.findIndex((c) => c <= over(best));
    ({ x, y } = TRIED[k]); own = costs[k];
  }
  const beside = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([i, j]) => (Math.abs(x + i) > REACH || Math.abs(y + j) > REACH ? null : cost(x + i, y + j, Infinity)));
  const part = (a, c) => (a === null || c === null || Math.max(a, c) <= over(own) ? 0 : below(a, own, c));
  return { x: 256 * x + part(beside[0], beside[1]), y: 256 * y + part(beside[2], beside[3]), plain: beside.every((c) => (c ?? 0) <= over(own)), lost: own > LOST };
}
// ... and its run: the records alone, a head and one a block
export function nearestBlocks(ref, cur, J) {
  const n = J.cols * J.rows, records = new Uint8Array(HEAD_BYTES + n * RECORD_BYTES), rec = new DataView(records.buffer), sums = squareSums(cur, J.pitch);
  const found = Array.from({ length: n }, (_, b) => nearestPlace(ref, cur, J.pitch, J.x + (b % J.cols) * J.across, J.y + Math.floor(b / J.cols) * J.below, sums));
  const few = found.filter((m) => !m.plain && !m.lost).length < FEW;
  found.forEach((m, b) => [m.lost || (m.plain && !few) ? NOT : 0, m.x & 0x1ffff, m.y & 0x1ffff].forEach((v, k) => rec.setUint32(HEAD_BYTES + b * RECORD_BYTES + 4 * k, v, true)));
  return records;
}

// The run: {records, candidates}, the bytes the engine leaves, and compared, matchBlock's of all blocks. A head of 64
// bytes and 64 a block (0x501a8a51): +0 the flags, +4 and +8 the displacement (17 bits, 0x501a8a91, 0x501a8abd); 80
// candidates a block (0x501a8b2b): x in the bits 0 to 6, y in 7 to 13, the cost in 14 to 36. The head's fields stay 0:
// the search of Focus Stacking reads none (the request's mode 2, 0x507fd25b; HDR's, mode 1, does, 0x501a89c5)
export function matchBlocks(ref, cur, J) {
  const n = J.cols * J.rows, records = new Uint8Array(HEAD_BYTES + n * RECORD_BYTES), candidates = new Uint8Array(n * KEPT * CANDIDATE_BYTES);
  const rec = new DataView(records.buffer), can = new DataView(candidates.buffer), sums = squareSums(cur, J.pitch);
  let near = [0, 0], compared = 0;
  for (let b = 0; b < n; b++) {
    const m = matchBlock(ref, cur, J.pitch, J.x + (b % J.cols) * J.across, J.y + Math.floor(b / J.cols) * J.below, sums, near), at = HEAD_BYTES + b * RECORD_BYTES;
    near = m.list[0].slice(1);
    compared += m.compared;
    rec.setUint32(at + 4, m.x & 0x1ffff, true);
    rec.setUint32(at + 8, m.y & 0x1ffff, true);
    m.list.forEach(([c, x, y], k) => {
      const o = CANDIDATE_BYTES * (b * KEPT + k);
      can.setUint32(o, (x & 0x7f | (y & 0x7f) << 7 | c << 14) >>> 0, true);
      can.setUint32(o + 4, c >>> 18, true);
    });
  }
  return { records, candidates, compared };
}
