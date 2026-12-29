// The Handheld High Res Shot's jobs of the image engine's DSP as functions (docs/hle-gaps/4.6.md 4.6.43): 11, a frame's samples to
// their places in four full planes, and 13, those planes to red, green and blue. As jobs.mjs's: the memory, the first channel's
// window, the whole job; of the work buffer only what job 11 keeps from one frame to the next is written.
// X: the bytes the user's own programs give on the interpreter, every pass at work, the edges too (test_dspjobs.mjs); no
// camera's file was compared. Pn:x is byte x of job n's program, E143's. `wide`: E146's and E147's programs, whose planes
// keep 14 bits. The planes are held whole (hires.mjs).
import { GROUP, PACKING, pack, unpack } from './pack.mjs';
import { JobRefused, bytesOf, lanes16, rowBytes, viewOf } from './jobs.mjs';
import { EDGE, Plane, distance, greenCurve, held, mixed, patternSums, windowed } from './hires.mjs';

// a plane's places beyond its edge: copies of the nearest one
function extended(p) {
  for (let y = 0; y < p.h; y++) { const at = p.at(0, y); p.v.fill(p.v[at], at - EDGE, at); p.v.fill(p.v[at + p.w - 1], at + p.w, at + p.w + EDGE); }
  for (let y = -EDGE; y < p.h + EDGE; y++) if (y < 0 || y >= p.h) { const from = p.at(-EDGE, y < 0 ? 0 : p.h - 1); p.v.copyWithin(p.at(-EDGE, y), from, from + p.pitch); }
  return p;
}
// Along one line of a green plane (step: 1 a row, the pitch a column): how much a place's neighbours differ beyond what the
// places four away do, a pattern of that period. The nearer of the two sides counts (P13:0x3d60)
function alternation(v, at, step) {
  const s = Math.abs(v[at] - v[at + 4 * step]) < Math.abs(v[at] - v[at - 4 * step]) ? step : -step, q = (i) => v[at + i * s];
  const act = Math.abs(q(0) - q(-1)) + Math.abs(q(0) - q(1)) + Math.abs(q(4) - q(3)) + Math.abs(q(4) - q(5));
  const per = Math.abs(q(-2) - q(2)) + Math.abs(q(-1) - q(3)) + Math.abs(q(0) - q(4)) + Math.abs(q(1) - q(5));
  return Math.max(0, (act >> 2) - (per >> 2));
}

const word = (x) => x << 16 >> 16;                         // (what the program keeps in 16 bits without a limit wraps)

// ---- job 13 (setter 0x50427859, E146's 0x50423762): w x h to w - 32 by h - 28. The offsets p and k are in
// the planes' own numbers on every body, unlike job 8's (X). Of its cleaned planes the program has no column from w - 11 on
const MARGIN = 12, ACROSS = 32, DOWN = 28;
export function job13(memory, window, { wide = false } = {}) {
  const v = viewOf(window), u16 = (o) => v.getUint16(o, true), s16 = (o) => v.getInt16(o, true), [p0, p1, p2, p3, ...out] = Array.from({ length: 7 }, (_, k) => v.getUint32(4 * k, true));
  const [pitch, w, h, outPitch] = [0x20, 0x22, 0x24, 0x26].map(u16), p = Array.from({ length: 8 }, (_, k) => u16(0x28 + 2 * k)), b = window.subarray(0x38, 0x3c), q = [0x3c, 0x3e, 0x40, 0x42].map(s16), k = v.getUint32(0x44, true), m = v.getInt32(0x48, true), z = v.getInt32(0x4c, true);
  // The program goes by tiles of 480 columns. One of whole vectors puts a number into a lane that is not there (P13:0xabc0); with a last
  // tile of less than 126 a loop has no turn to do or some columns differ, with an odd height some of the last rows (X; why was not
  // read). The camera's 10384 x 7792 are none of these
  const tile = w % 480;
  if (h < 64 || h % 2 || tile < 126 || tile % 32 === 0) throw new JobRefused(`job 13: planes of ${w} x ${h}`);
  const up = wide ? 4 : 1, most = 4096 * up - 1, down = wide ? 7 : 5, half = 1 << (down - 1), fine = wide ? 8 : 6;
  const planes = [p0, p1, p2, p3].map((from) => { const t = new Plane(w, h); for (let y = 0; y < h; y++) t.v.set(lanes16(memory.read(from + y * pitch, 2 * w)), t.at(0, y)); return extended(t); });
  // 1 (0x4e60): a pattern of period 4 is smoothed out along the row and the column where it is found; the two greens joined
  const P = planes[0].pitch, clean = [0, 1, 2].map(() => new Plane(w, h)), [LOW, MIDDLE, HIGH] = wide ? [19, 79, 200] : [4, 19, 50];
  const share = (x) => (x <= LOW ? 0 : x <= MIDDLE ? 4 : 8), whole = (x) => (x < HIGH ? 1 : -1);
  for (let y = MARGIN - 2; y < h - 10; y++) {
    for (let x = MARGIN - 2; x < w - 11; x++) {
      const at = planes[0].at(x, y), [r1, r2] = [1, 2].map((s) => alternation(planes[s].v, at, 1)), [c1, c2] = [1, 2].map((s) => alternation(planes[s].v, at, P));
      const part = (s, row, column) => {
        const l = planes[s].v, tr = share(row), tc = share(column), c = Math.max(0, whole(row) + whole(column));
        return (c * l[at] + tr * (l[at - 1] + l[at + 1] >> 1) + tc * (l[at - P] + l[at + P] >> 1)) * Math.floor(32768 / (c + tr + tc));
      };
      const row = Math.max(r1, r2), column = Math.max(c1, c2);
      clean[0].v[at] = Math.floor(part(0, row, column) / 32768);
      clean[1].v[at] = Math.floor((part(1, r1, c1) + part(2, r2, c2)) / 65536);
      clean[2].v[at] = Math.floor(part(3, row, column) / 32768);
    }
  }
  // 2 (0x6ba0): motion, where the greens differ
  const moved = windowed(distance(planes[1], planes[2]), 5), motion = (x, y) => held(((moved.v[moved.at(x, y)] - p[0]) * p[1] + half) >> down, 0, 256);
  // 3 (0xda60): the colour filter's pattern at half the size, as job 8's
  const [g1, g2] = [1, 2].map((s) => { const c = new Plane(w, h); c.v = planes[s].v.map(greenCurve(up)); return c; }), apart = windowed(distance(g1, g2), 5);
  const pw = w >> 1, ph = h >> 1, pattern = new Plane(pw, ph);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const [own, least, top] = patternSums(g1, g2, 2 * x + 1, 2 * y + 1, false, 4), t = top - own;
      const near = held((own - least - k) * z >> fine, 0, m), far = held(t < p[6] ? b[1] + ((t - p[5]) * q[1] >> fine) : b[2] + ((t - p[6]) * q[2] >> fine), 0, b[0]);
      pattern.v[pattern.at(x, y)] = held((word(word(Math.floor((near * far * apart.v[apart.at(2 * x, 2 * y)] + 2048) / 4096)) - p[2]) * p[3] + half) >> down, 0, 256);
    }
  }
  // 4 (0x9880): widened and smoothed, both windows centred
  const smooth = windowed(windowed(extended(pattern), 7), 7, true), spread = (x, y) => smooth.v[smooth.at(x - 6, y - 6)] * 1337 >> 16;
  // 5 (0x1d60)
  const size = wide ? 2 * (w - ACROSS) : rowBytes(4, w - ACROSS), line = new Uint16Array(wide ? w - ACROSS : size / GROUP * PACKING[4].per), packed = new Uint8Array(size);
  for (let s = 0; s < 3; s++) {
    for (let y = 0; y < h - DOWN; y++) {
      for (let x = 0; x < line.length; x++) line[x] = mixed(clean[s], x + MARGIN, y + MARGIN, motion(x + MARGIN, y + MARGIN), spread((x >> 1) + 6, (y >> 1) + 6), most);
      if (!wide) pack(4, line, packed);
      memory.write(out[s] + y * outPitch, wide ? bytesOf(line) : packed);
    }
  }
}

// ---- job 11 (setter 0x504275fe, E146's 0x5042342d): one Bayer frame of w x h into four planes of sums and four of counts, one of
// each a site, of 2 w x 2 h places. The first frame's half-size picture stays at the start of the work area, as the program leaves it
// there; every later frame is compared with it.
const TABLE = 0x4c0, ONE = 16384, NONE = 3, MISSING = -1, SPAN = 10, WIDEST = 67, LIMIT = 294, COSTMOST = 4095, FIRST = 1, EMPTY = 2, FRAME = 4;
const word16 = (x) => x << 16 >> 16;
// 16384 / d in 1/16384 by three steps from 17203 (P11:0x1d180)
function inverse(d) {
  let r = 17203;
  for (let k = 0; k < 3; k++) { const e = Math.max(0, ONE - ((d * r + 0x4000) >>> 15)); r = (r * e + 0x1000) >>> 13; }
  return r;
}
// How far a transform moves the place (x, y) of a picture of w x h, in eighths of a pixel (P11:0x1d180 for the half-size picture,
// whose two shifts are halved and two last words doubled before, P11:0x24840; P11:0x3900 for the frame, which takes the last word as 1)
function mover(m, w, h, half) {
  const shift = (x) => (half ? Math.trunc(x / 2) : x) * 2048, tilt = (x) => word16(half ? 2 * x : x), [m2, m5, m6, m7] = [shift(m[2]), shift(m[5]), tilt(m[6]), tilt(m[7])], one = half ? m[8] : ONE;
  const product = (a, b) => (a < 0 !== b < 0 ? -1 : 1) * Math.floor(Math.abs(a * b) / 2);
  return (x, y) => {
    const X = 2 * x - (w - 1), Y = 2 * y - (h - 1), r = inverse(one + Math.floor((product(m6, X) + product(m7, Y)) / 65536) & 0xffff), of = (t) => word16(word16(Math.floor(t / ONE)) * r >> 12);
    return [of(m[0] * X + m[1] * Y + m2) - 4 * X, of(m[3] * X + m[4] * Y + m5) - 4 * Y];
  };
}
// the half-size picture: (2 R + 5 G + B) / 8 of each four samples, then 1 2 1 each way (P11:0x1ae20)
function halved(f, w, h) {
  const gw = w >> 1, gh = h >> 1, light = new Plane(gw, gh), out = new Plane(gw, gh), P = light.pitch;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const a = 2 * (y * w + x); light.v[light.at(x, y)] = 2 * f[a] + 5 * (f[a + 1] + f[a + w] + 1 >> 1) + f[a + w + 1] + 4 >> 3; }
  extended(light);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const at = light.at(x, y), row = (k) => light.v[k - 1] + 2 * light.v[k] + light.v[k + 1]; out.v[at] = row(at - P) + 2 * row(at) + row(at + P) >> 4; }
  return out;
}
// What a difference counts by the picture's level, in 1/128: eight straight pieces of 512 levels in 32 steps (P11:0xb3c0)
const PIECES = [[224, 192], [192, 155], [155, 128], [128, 96], [96, 56], [56, 32], [32, 24], [24, 18]];
const weight = (level) => { const [a, b] = PIECES[level >> 9 & 7], t = level >> 4 & 31; return a * (32 - t) + b * t >> 5; };
const mean = (sum, n) => (n === 1 ? sum : Math.floor(sum * Math.floor(65536 / n) / 65536));
// The transform of each place of the half-size picture (P11:0x14120): the least of the differences' means over the 7 x 7 places that the
// transforms bring from inside the first picture, weighed by the level; above 294 none of them, which is NONE: the transforms' mean shift alone (common, below). Then what most of 5 x 5
// places have, the first of equals, if fewer than that have no answer
function chosen(first, own, matrices) {
  const { w, h, pitch: P } = own, votes = new Plane(w, h), AROUND = 3;
  const level = windowed(own, 2 * AROUND + 1, true);
  const cost = matrices.map((m) => {
    const move = mover(m, w, h, true), apart = new Plane(w, h), here = new Plane(w, h);
    // the program holds SPAN rows of the first picture for a block of 64 x 8 places. How many columns depends on where the block
    // lies: an enlargement by a tenth came out right in a picture 408 wide and wrong in one of 344 (X); WIDEST keeps well inside
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 64) {
      const ends = [x, Math.min(x + 63, w - 1)].flatMap((i) => [y, Math.min(y + 7, h - 1)].map((j) => move(i, j).map((d, k) => (k ? j : i) + (d + 4 >> 3)))), span = (k) => Math.max(...ends.map((e) => e[k])) - Math.min(...ends.map((e) => e[k])) + 1;
      if (span(1) > SPAN || span(0) > WIDEST) throw new JobRefused(`job 11: a transform that brings ${span(0)} x ${span(1)} places into one block; the program holds ${SPAN} rows, and beyond ${WIDEST} columns its own window ends`);
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [a, b] = move(x, y), px = x + (a + 4 >> 3), py = y + (b + 4 >> 3), at = own.at(x, y);
        if (px >= 0 && py >= 0 && px < w && py < h) { here.v[at] = 1; apart.v[at] = Math.abs(own.v[at] - first.v[first.at(px, py)]); }
      }
    }
    return { here, sum: windowed(apart, 2 * AROUND + 1, true), count: windowed(here, 2 * AROUND + 1, true) };
  });
  const inside = (i, n) => Math.min(i + AROUND, n - 1) - Math.max(i - AROUND, 0) + 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = own.at(x, y), corner = at - AROUND * (P + 1), by = weight(mean(level.v[corner], inside(x, w) * inside(y, h)));
      let vote = MISSING, least = Infinity;
      cost.forEach(({ here, sum, count }, k) => {
        const c = here.v[at] ? Math.min(COSTMOST, mean(sum.v[corner], count.v[corner]) * by >> 7) : COSTMOST;
        if (here.v[at] && vote < 0) vote = NONE;
        if (c < least) { least = c; if (vote >= 0 && c <= LIMIT) vote = k; }
      });
      votes.v[at] = vote;
    }
  }
  extended(votes);
  const out = new Plane(w, h), n = new Int32Array(4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = own.at(x, y);
      let missing = 0, most = 0;
      n.fill(0);
      for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const v = votes.v[at + j * P + i]; if (v < 0) missing++; else n[v]++; }
      for (let k = 1; k < 4; k++) if (n[k] > n[most]) most = k;
      out.v[at] = missing < n[most] ? most : MISSING;
    }
  }
  return out;
}
// The fourth transform: no turn and no tilt, and the mean of the others' shifts, in whole sixteenths of a pixel (P11:0x7840)
function common(matrices) {
  const n = matrices.length, of = (k) => { const t = matrices.reduce((a, m) => a + m[k], 0); return Math.trunc((2 * t + (t >= 0 ? 1 : 0)) / (2 * n)); };
  return [ONE, 0, of(2), 0, ONE, of(5), 0, 0, ONE];
}
// E146's other way to keep a sum (its window's word 0x5b8): sixteenths, and 16 a sample in the count, until the sum or the count is
// full; from there whole levels, and 8 a sample below the count's top bit (P11:0x5d40). Kept so, the last row gets nothing: the first
// frame's is not stored (P11:0x3c00..0x3f60 beside 0x3a60), and a later one's places end two rows sooner (P11:0x43a0)
function added(sum, count, v) {
  if (count & 0x80) { if (count > 0xf7) throw new JobRefused('job 11: 16 samples in one place, where the program lets the count begin again at 0'); return [Math.min(65535, sum + v), count + 8]; }
  return sum + 16 * v > 65535 || count + 16 > 127 ? [(sum >> 4) + v, 0x80 | count + 16 >> 1] : [sum + 16 * v, count + 16];
}
export function job11(memory, window, { wide = false } = {}) {
  const v = viewOf(window), u = (o) => v.getUint32(TABLE + o, true), list = (o, n) => Array.from({ length: n }, (_, k) => u(o + 4 * k));
  const [kind, w, h, pitch, sumPitch, countPitch] = list(0, 6), [frame, work] = list(0x20, 2), sums = list(0x28, 4).reverse(), counts = list(0x38, 4).reverse(), number = u(0x48), white = list(0xc8, 4);
  const matrices = Array.from({ length: number }, (_, i) => Array.from({ length: 9 }, (_, j) => v.getInt16(TABLE + 0x4c + 4 * (9 * i + j), true))), black = wide ? list(0xd8, 4).map((own, k) => own - u(0xe8 + 4 * k)) : [0, 0, 0, 0], flag = wide ? u(0xf8) : 0, fine = flag === 1;
  // (with a width a little above a multiple of 160, or no multiple of 4, some places differ at the right edge, X; why was not read. The
  // camera's 5208 is neither)
  if (w % 4 || h % 4 || flag > 1 || w < 172 || w % 160 < 12 || h < 64 || number > 3 || sumPitch % 64 || countPitch % 64 || kind > EMPTY) throw new JobRefused(`job 11: a frame of ${w} x ${h}, kind ${kind}, ${number} transforms, pitches ${sumPitch} and ${countPitch}`);
  if (!kind && !number) return;
  const f = new Uint16Array(w * h), line = new Uint16Array(Math.ceil(w / PACKING[FRAME].per) * PACKING[FRAME].per);
  for (let y = 0; y < h; y++) { unpack(FRAME, memory.read(frame + y * pitch / PACKING[FRAME].per * GROUP, rowBytes(FRAME, w)), line); f.set(line.subarray(0, w), y * w); }
  const own = halved(f, w, h), gw = own.w, gh = own.h, gPitch = 2 * Math.ceil(gw / 64) * 64;
  const S = sums.map(() => new Uint16Array(4 * w * h)), N = sums.map(() => new Uint8Array(4 * w * h)), site = (x, y) => (y & 1) * 2 + (x & 1);
  if (kind) {
    for (let y = 0; y < gh; y++) memory.write(work + y * gPitch, bytesOf(Uint16Array.from(own.v.subarray(own.at(0, y), own.at(gw, y)))));
    if (kind === FIRST) for (let y = 0; y < h - flag; y++) for (let x = 0; x < w; x++) { const at = 4 * y * w + 2 * x, c = site(x, y); S[c][at] = Math.min(f[y * w + x], white[c]) * (fine ? 16 : 1); N[c][at] = fine ? 16 : 1; }
  } else {
    const first = new Plane(gw, gh);
    for (let y = 0; y < gh; y++) first.v.set(lanes16(memory.read(work + y * gPitch, 2 * gw)), first.at(0, y));
    for (let c = 0; c < 4; c++) for (let y = 0; y < 2 * h; y++) { S[c].set(lanes16(memory.read(sums[c] + 2 * y * sumPitch, 4 * w)), 2 * y * w); N[c].set(memory.read(counts[c] + y * countPitch, 2 * w), 2 * y * w); }
    const which = chosen(first, own, matrices), move = [0, 1, 2, NONE].map((k) => mover(matrices[k] ?? common(matrices), w, h, false));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = which.v[which.at(x >> 1, y >> 1)];
        if (k < 0) continue;
        const [a, b] = move[k](x, y), px = 2 * x + (a + 1 >> 2), py = 2 * y + (b + 1 >> 2), c = site(x, y), at = 2 * py * w + px;
        if (px < 0 || py < 0 || px >= 2 * w || py >= 2 * (h - flag)) continue;
        const add = Math.min(white[c], Math.max(0, f[y * w + x] - black[c]));
        [S[c][at], N[c][at]] = fine ? added(S[c][at], N[c][at], add) : [Math.min(65535, S[c][at] + add), Math.min(255, N[c][at] + 1)];
      }
    }
  }
  for (let c = 0; c < 4; c++) for (let y = 0; y < 2 * h; y++) { memory.write(sums[c] + 2 * y * sumPitch, bytesOf(S[c].subarray(2 * y * w, 2 * (y + 1) * w))); memory.write(counts[c] + y * countPitch, N[c].subarray(2 * y * w, 2 * (y + 1) * w)); }
}
