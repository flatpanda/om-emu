// The C3D vector core's command lists (docs/c3d-spec.md sections 3 to 6): the list format, the registers the lists
// write with the values they are accepted at, and what a draw, a path query and a sprite do. No machine here: memory is
// the reader and the writer given (src/dev/c3d.mjs gives the bus; the tests an array).
//
// A register, a byte mask or a value outside REGS throws Refused with its name: the chip does something there that no
// evidence describes. Nothing is ignored silently; a register whose meaning is not known has a row that says so
// (UNEXPLAINED) and is accepted at the value the camera's library writes, only.
import { hexDigits } from '../util/hex.mjs';

export class Refused extends Error {}
const refuse = (what) => { throw new Refused(what); };
const h = (v, n = 3) => `0x${hexDigits(v >>> 0, n)}`;

const F32 = new DataView(new ArrayBuffer(4));
export const f32 = (w) => { F32.setUint32(0, w >>> 0); return F32.getFloat32(0); };
export const wordOf = (x) => { F32.setFloat32(0, x); return F32.getUint32(0); };
// The texture matrix's numbers: 1 sign, 7 exponent (bias 63), 16 fraction bits (spec 5.3)
export function f24(w) {
  if (!(w & 0x7fffff)) return 0;
  const e = (w >>> 16) & 0x7f;
  if (e === 0x7f || e === 0) refuse(`the float24 ${h(w, 6)} (an exponent of all zeros or ones)`);
  return (w & 0x800000 ? -1 : 1) * (1 + (w & 0xffff) / 65536) * 2 ** (e - 63);
}
export const wordOf24 = (x) => {
  if (x === 0) return 0;
  const a = Math.abs(x), e = Math.floor(Math.log2(a));
  return (x < 0 ? 0x800000 : 0) + (e + 63) * 65536 + Math.trunc((a / 2 ** e - 1) * 65536);
};

// The model's bounds: more than the library's lists hold (512 is above the 480 of its largest known surface), so that
// no list can make the work endless. Above them a list is refused.
export const BOUNDS = { surface: 512, image: 1024, segments: 8, draws: 64, number: 65536, work: 2 ** 26 };
const within = (v, what) => { if (!(Math.abs(v) <= BOUNDS.number)) refuse(`${what} ${v}, not a number up to ${BOUNDS.number}`); return v; };

const UNEXPLAINED = 'meaning unknown';
const ANY = null;
// [list, first id, ids, byte mask, the values accepted (ANY: used or checked where it acts), what it is]
const ROWS = [
  // list 0, the geometry stage
  [0, 0x002, 1, 15, ANY, 'the path\'s segment bytes, address'],
  [0, 0x003, 1, 15, ANY, 'the path\'s place (bit 28: in memory) and its count of segments'],
  [0, 0x004, 1, 15, ANY, 'the path\'s coordinates, address'],
  [0, 0x005, 1, 15, ANY, 'the coordinates\' type and count'],
  [0, 0x006, 1, 15, [1], 'start a path'],
  [0, 0x040, 1, 15, ANY, 'the coverage\'s size in samples'],
  [0, 0x041, 9, 15, ANY, 'the path matrix'],
  [0, 0x04a, 2, 15, ANY, 'a query\'s distance and limit'],
  [0, 0x05a, 4, 15, ANY, 'the stroke'],
  [0, 0x05e, 1, 15, [0x3f800000], 'the coordinates\' scale'],
  [0, 0x05f, 1, 15, [0], 'the coordinates\' bias'],
  [0, 0x063, 1, 15, ANY, 'a count of segments again'],
  [0, 0x065, 1, 3, [0x2100, 0x2000, 1, 2], 'what to make of the path'],
  [0, 0x065, 1, 4, [0, 0x200000], 'caps and joins'],
  [0, 0x066, 1, 15, [0x6004], UNEXPLAINED],
  [0, 0x06a, 1, 1, [1], 'run a query'],
  [0, 0x06c, 1, 15, [0xffffffff], UNEXPLAINED],
  [0, 0x080, 5, 15, ANY, 'the coverage buffer, or a query\'s result'],
  [0, 0x085, 1, 15, ANY, 'the tag of the draw just made'],
  [0, 0x086, 1, 15, [0x05000000], UNEXPLAINED],
  [0, 0x087, 1, 15, [0], UNEXPLAINED],
  // list 1, the pixel stage
  [1, 0x0a0, 6, 15, ANY, 'the coverage buffer to read'],
  [1, 0x0a6, 1, 15, ANY, 'the tag to wait for'],
  [1, 0x100, 1, 1, [0], 'the scissor (off)'],
  [1, 0x10c, 9, 7, ANY, 'the texture matrix'],
  [1, 0x115, 1, 1, [0], 'the texture unit\'s projection (off)'],
  [1, 0x115, 1, 8, [0x01000000], 'the texture unit\'s use'],
  [1, 0x115, 1, 12, [0x01000000, 0], 'the texture unit\'s use'],
  [1, 0x11c, 1, 15, ANY, 'the surface\'s height again'],
  [1, 0x11c, 1, 8, [0], UNEXPLAINED],
  [1, 0x140, 1, 1, [2, 0], 'the texture sources (bit 1 the image, bit 0 a pattern)'],
  [1, 0x140, 1, 2, [0], UNEXPLAINED],
  [1, 0x140, 1, 4, [0x210000], UNEXPLAINED],
  [1, 0x140, 1, 8, [0], UNEXPLAINED],
  [1, 0x143, 1, 1, [6], 'the pattern\'s filter'],
  [1, 0x147, 1, 1, [1], UNEXPLAINED],
  [1, 0x14d, 1, 15, [0], UNEXPLAINED],
  [1, 0x14e, 1, 14, [0x1b0000], 'the pattern\'s format'],
  [1, 0x152, 1, 15, ANY, 'the image\'s size'],
  [1, 0x153, 1, 1, [6], 'the image\'s filter'],
  [1, 0x155, 1, 15, ANY, 'the image\'s address'],
  [1, 0x156, 1, 14, [0x1b0000], 'the image\'s format'],
  [1, 0x156, 1, 7, [0x1b0000], 'the image\'s format'],
  [1, 0x157, 1, 1, [1], UNEXPLAINED],
  [1, 0x158, 1, 15, ANY, 'the image\'s size again'],
  [1, 0x184, 1, 1, [0, 2, 8], 'the colour\'s source'],
  [1, 0x184, 1, 2, [0], 'the mask layers (off)'],
  [1, 0x184, 1, 4, [0], UNEXPLAINED],
  [1, 0x184, 1, 8, [0], UNEXPLAINED],
  [1, 0x185, 1, 15, ANY, 'the paint\'s colour'],
  [1, 0x186, 1, 15, [0x07000000], UNEXPLAINED],
  [1, 0x186, 1, 3, [0x100], 'the colour space conversion (bit 0, off)'],
  [1, 0x187, 1, 15, [0], UNEXPLAINED],
  [1, 0x188, 1, 15, ANY, 'the conversion\'s table: 256 words in one write, ignored with the conversion off'],
  [1, 0x190, 1, 1, [0], UNEXPLAINED],
  [1, 0x1a0, 1, 2, [0], 'the alpha mask (off)'],
  [1, 0x1a0, 1, 4, [0x10000], 'the blend mode'],
  [1, 0x1a0, 1, 8, [0], UNEXPLAINED],
  [1, 0x1a1, 1, 1, [0], UNEXPLAINED],
  [1, 0x1a2, 1, 1, [0], 'the surface\'s format'],
  [1, 0x1a3, 1, 15, ANY, 'the surface\'s size'],
  [1, 0x1a4, 1, 15, ANY, 'the surface\'s address'],
  [1, 0x1a5, 1, 1, [1], 'blending'],
  [1, 0x1a6, 1, 1, [1], 'draw'],
  [1, 0x1a7, 1, 11, [0x101], 'the surface\'s alpha and colour space'],
  [1, 0x1a7, 1, 4, [0], 'the mask layers (off)'],
  [1, 0x1aa, 1, 1, [0], UNEXPLAINED],
  [1, 0x1b0, 1, 1, [0xb], UNEXPLAINED],
  [1, 0x1b3, 1, 1, [0], UNEXPLAINED],
  [1, 0x1c0, 1, 1, [0], UNEXPLAINED],
  [1, 0x1d2, 1, 1, [0xf], UNEXPLAINED],
  // both
  [0, 0x008, 1, 1, [1], 'the end of the work'],
  [1, 0x008, 1, 1, [1], 'the end of the work'],
];
const key = (list, id, mask) => list << 16 | id << 4 | mask;
export const REGS = new Map(), KNOWN = [new Set(), new Set()];
for (const [list, id, n, mask, values, name] of ROWS) for (let i = 0; i < n; i++) {
  REGS.set(key(list, id + i, mask), { id: id + i, mask, values, name });
  KNOWN[list].add(id + i);
}
const TABLE = 0x188, TABLE_WORDS = 256;
// What the recorded lists have set by any draw, by an image's, by a stroke's start and by a query's run, beyond what the
// model uses there: [id, the bytes, their value (none: the row above has the one value)]. Lists that draw a colour before
// any image leave out 0x143 and byte 2 of 0x140, so only an image's draw needs those. A set-up that lacks a part, or ends at
// another value because its writes came in another order, is refused: what the chip makes of it is not known
const DRAW_SETUP = [[0x100, 1], [0x140, 11], [0x147, 1], [0x14d, 15], [0x14e, 14], [0x156, 14], [0x157, 1], [0x184, 14], [0x186, 15, 0x07000100], [0x187, 15], [0x188, 15], [0x190, 1], [0x1a0, 14],
  [0x1a1, 1], [0x1a2, 1], [0x1a5, 1], [0x1a7, 15], [0x1aa, 1], [0x1b0, 1], [0x1b3, 1], [0x1c0, 1], [0x1d2, 1]];
const IMAGE_SETUP = [[0x140, 15], [0x143, 1], [0x153, 1], [0x156, 15]], STROKE_SETUP = [[0x066, 15]], QUERY_SETUP = [[0x066, 15], [0x06c, 15], [0x086, 15], [0x087, 15]];
const BYTES = Array.from({ length: 16 }, (_, m) => [0, 1, 2, 3].reduce((a, b) => (m >> b & 1 ? a + 0xff * 2 ** (8 * b) : a), 0) >>> 0);

// The writes of a list, in order: fn(id, mask, value), and fn(null, 0, words) for the packet after a start (spec 3)
export function parse(words, fn) {
  for (let i = 0; i < words.length;) {
    const w = words[i] >>> 0;
    if (w === 0) {                                  // the pad to an even count of words: nothing but zeros may follow
      if (i !== words.length - 1) refuse(`a zero word at ${i} of the list's ${words.length}, not the pad at its end`);
      return;
    }
    if (!(w & 4)) refuse(`the word ${h(w, 8)} at ${i}, not a register header`);
    const id = w >>> 16, mask = w >>> 12 & 15, n = (w >>> 3 & 0x1ff) + 1, step = w >>> 1 & 1;
    if (w & 1) refuse(`the header ${h(w, 8)} at ${i}: bit 0 set`);
    // whole ranges: a write that starts below the table and reaches it is no table write either
    if (id <= TABLE && id + (step ? n - 1 : 0) >= TABLE && (id !== TABLE || n !== TABLE_WORDS || step)) refuse(`the header ${h(w, 8)} at ${i}: ${n} words of the colour table, not ${TABLE_WORDS} in one write`);
    if (i + n >= words.length) refuse(`the header ${h(w, 8)} at ${i}: its ${n} words pass the list's end`);
    for (let j = 0; j < n; j++) {
      // a path in the list itself: the packet right after the start, its first word the count of words with itself
      const next = words[i + 2] >>> 0;
      if (id === 0x006 && n === 1 && next !== 0 && !(next & 4) && next < 0x1000) {
        if (i + 2 + next > words.length) refuse(`the packet at ${i + 2}: its ${next} words pass the list's end`);
        fn(null, 0, words.slice(i + 3, i + 2 + next));
        fn(id, mask, words[i + 1] >>> 0);
        i += next;
      } else fn(id + (step ? j : 0), mask, words[i + 1 + j] >>> 0);
    }
    i += 1 + n;
  }
}

// ---- paths
export const SAMPLES = 4;                            // the coverage's samples per pixel along x and y (spec 4.3)
const CURVE_STEPS = 128;                             // A-C3D-CURVE: a cubic is this many chords
const CLOSE = 0, MOVE = 2, LINE = 4, HLINE = 6, VLINE = 8, CUBIC = 12;
const COORDS = { [CLOSE]: 0, [MOVE]: 2, [LINE]: 2, [HLINE]: 1, [VLINE]: 1, [CUBIC]: 6 };

const turnOf = (u, v) => Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
// the direction between the first two of the points that differ, null where none do
const heading = (from, ...to) => { for (const p of to) if (p[0] !== from[0] || p[1] !== from[1]) return [p[0] - from[0], p[1] - from[1]]; return null; };

// The path as subpaths {pts: [[x, y]...], closed, curved: it has a cubic, turn: the largest angle between two of its
// segments, taken from the segments themselves and not from the chords; a segment of no length has no direction; bend:
// the largest angle between a cubic's direction at one of its ends and the chord there}
export function pathOf(segs, coords) {
  if (!segs.length || segs.length > BOUNDS.segments) refuse(`a path of ${segs.length} segments (1 to ${BOUNDS.segments} are taken)`);
  for (const v of coords) within(v, 'a path\'s coordinate');
  const out = [];
  let at = 0, x = 0, y = 0, sub = null;
  for (const s of segs) {
    const cmd = s & 0x1e, rel = s & 1;
    if (s > 0x1f || !(cmd in COORDS)) refuse(`the path segment ${h(s, 2)}`);
    const c = coords.slice(at, at += COORDS[cmd]);
    if (c.length !== COORDS[cmd]) refuse('a path with fewer coordinates than its segments take');
    if (cmd === MOVE) {
      x = c[0] + (rel ? x : 0); y = c[1] + (rel ? y : 0);
      sub = { pts: [[x, y]], closed: false, curved: false, turn: 0, bend: 0, dir: null }; out.push(sub);
      continue;
    }
    if (!sub || sub.closed) refuse('a path segment with no MOVE_TO before it');
    if (cmd === CLOSE) { sub.closed = true; [x, y] = sub.pts[0]; continue; }
    const from = [x, y];
    let start, end;
    if (cmd === CUBIC) {
      const [x1, y1, x2, y2, x3, y3] = c.map((v, i) => v + (rel ? (i & 1 ? y : x) : 0));
      for (let i = 1; i <= CURVE_STEPS; i++) {
        const t = i / CURVE_STEPS, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        sub.pts.push([b[0] * x + b[1] * x1 + b[2] * x2 + b[3] * x3, b[0] * y + b[1] * y1 + b[2] * y2 + b[3] * y3]);
      }
      sub.curved = true;
      start = heading(from, [x1, y1], [x2, y2], [x3, y3]);
      end = heading([-x3, -y3], [-x2, -y2], [-x1, -y1], [-x, -y]);
      const chords = [from, ...sub.pts.slice(-CURVE_STEPS)], back = chords.map((p) => [-p[0], -p[1]]).reverse();
      if (start) sub.bend = Math.max(sub.bend, turnOf(start, heading(...chords) ?? start), turnOf(end, heading(...back) ?? end));
      [x, y] = [x3, y3];
    } else {
      if (cmd !== VLINE) x = c[0] + (rel ? x : 0);
      if (cmd !== HLINE) y = c[cmd === VLINE ? 0 : 1] + (rel ? y : 0);
      sub.pts.push([x, y]);
      start = end = heading(from, [x, y]);
    }
    if (!start) continue;
    if (sub.dir) sub.turn = Math.max(sub.turn, turnOf(sub.dir, start));
    sub.dir = end;
  }
  if (at !== coords.length) refuse('a path with more coordinates than its segments take');
  return out;
}

// The box clipped to a surface of w x hh pixels: [x0, y0, its width, its height]
function clip(box, w, hh) {
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1]));
  return [x0, y0, Math.max(0, Math.min(w, Math.ceil(box[2])) - x0), Math.max(0, Math.min(hh, Math.ceil(box[3])) - y0)];
}
// A coverage: {x0, y0, x1, y1 (exclusive), n: samples in the shape per pixel} of a clipped box
function sample([x0, y0, cw, ch], inside) {
  const n = new Uint8Array(cw * ch);
  for (let j = 0; j < ch * SAMPLES; j++) for (let i = 0; i < cw * SAMPLES; i++)
    if (inside(x0 + (i + 0.5) / SAMPLES, y0 + (j + 0.5) / SAMPLES)) n[Math.floor(j / SAMPLES) * cw + Math.floor(i / SAMPLES)] += 1;
  return { x0, y0, x1: x0 + cw, y1: y0 + ch, n };
}
const boxOf = (pts, r = 0) => pts.reduce((b, [x, y]) => [Math.min(b[0], x - r), Math.min(b[1], y - r), Math.max(b[2], x + r), Math.max(b[3], y + r)], [Infinity, Infinity, -Infinity, -Infinity]);

// A fill: one closed convex outline of straight lines, the only fill the library's lists hold. The lists carry no
// fill rule, so an outline where the rule matters is refused. spend(n) takes the work before it is done, in tests of a
// sample against an edge or a chord, and refuses too much
export function fill(subs, w, hh, spend) {
  if (subs.length !== 1 || !subs[0].closed) refuse('a fill of a path that is not one closed outline');
  if (subs[0].curved) refuse('a fill of a path with curves');
  const p = subs[0].pts, edges = p.map((a, i) => [a, p[(i + 1) % p.length]]).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
  if (edges.length < 3) refuse('a fill with no area');
  let sign = 0, turn = 0;
  edges.forEach(([a, b], i) => {
    const [, c] = edges[(i + 1) % edges.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const z = ux * vy - uy * vx;
    if (z && sign && Math.sign(z) !== sign) refuse('a fill of an outline that is not convex (the lists give no fill rule)');
    sign ||= Math.sign(z);
    if (!z && ux * vx + uy * vy < 0) refuse('a fill of an outline with an edge that goes back over the one before it');
    turn += Math.atan2(z, ux * vx + uy * vy);
  });
  if (!sign) refuse('a fill with no area');
  if (Math.abs(Math.abs(turn) - 2 * Math.PI) > 1e-3) refuse('a fill of an outline that crosses itself (the lists give no fill rule)');
  // a sample on an edge belongs to the shape on its right or above it, so shapes that share an edge do not overlap
  const box = clip(boxOf(p), w, hh);
  spend(SAMPLES * SAMPLES * box[2] * box[3] * edges.length);
  return sample(box, (x, y) => edges.every(([a, b]) => {
    const z = sign * ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
    const dy = sign * (b[1] - a[1]), dx = sign * (b[0] - a[0]);
    return z > 0 || (z === 0 && (dy < 0 || (dy === 0 && dx > 0)));
  }));
}

// A stroke of one open line without corners, butt caps: the points within half its width (A-C3D-CURVE), measured at
// right angles to a chord, or from the point where two chords meet for a sample in the wedge between them. A sample
// behind an end is nearest to that end and in neither, however short the chord there is
const CHORD_TURN = 0.1;                              // the largest angle between two chords; the library's circles have 0.017
export function stroke(subs, half, w, hh, spend) {
  if (subs.length !== 1 || subs[0].closed) refuse('a stroke of a path that is not one open line');
  // the library's own circle turns by less than this where its cubics meet, in float32
  if (!(subs[0].turn <= 1e-3)) refuse('a stroke with a corner (a join)');
  if (!(half > 0 && half <= BOUNDS.surface)) refuse(`a stroke of half width ${half}`);
  const p = subs[0].pts;
  const segs = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l2 = dx * dx + dy * dy;
    if (l2) segs.push([p[i][0], p[i][1], dx, dy, l2]);
  }
  if (!segs.length) refuse('a stroke of no length');
  if (subs[0].bend > CHORD_TURN) refuse('a stroke of a curve that turns back or too sharply at its end');
  segs.forEach((s, i) => { if (i && !(turnOf(segs[i - 1].slice(2), s.slice(2)) <= CHORD_TURN)) refuse('a stroke of a curve that turns back or too sharply for its chords'); });
  // by rows of pixels, so that a sample is measured only against the chords near it
  const rows = new Map(), box = clip(boxOf(p, half), w, hh);
  const span = segs.map((s) => [Math.max(0, Math.floor(Math.min(s[1], s[1] + s[3]) - half)), Math.min(hh - 1, Math.floor(Math.max(s[1], s[1] + s[3]) + half))]);
  // a sample is measured against every chord of its row at most, and once where the row has none
  spend(SAMPLES * SAMPLES * box[2] * span.reduce((n, [a, b]) => n + Math.max(0, b - a + 1), box[3]));
  span.forEach(([a, b], i) => {
    for (let y = a; y <= b; y++) {
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push(i);
    }
  });
  const r2 = half * half;
  const along = ([ax, ay, dx, dy, l2], x, y) => ((x - ax) * dx + (y - ay) * dy) / l2;
  return sample(box, (x, y) => (rows.get(Math.floor(y)) ?? []).some((i) => {
    const [ax, ay, dx, dy] = segs[i], t = along(segs[i], x, y);
    if (t > 1 || (t < 0 && !(i && along(segs[i - 1], x, y) > 1))) return false;
    const u = Math.max(0, t), ex = x - ax - u * dx, ey = y - ay - u * dy;
    return ex * ex + ey * ey <= r2;
  }));
}

// ---- pixels: bytes A, B, G, R; the surface's alpha is not multiplied in
const MORTON = Array.from({ length: 64 }, (_, i) => { const x = i & 7, y = i >> 3; let m = 0; for (let b = 0; b < 3; b++) m |= (x >> b & 1) << 2 * b | (y >> b & 1) << 2 * b + 1; return m; });
export const texelAt = (w, x, y) => 4 * (((y >> 3) * (w >> 3) + (x >> 3)) * 64 + MORTON[(y & 7) * 8 + (x & 7)]);
const byte = (v) => Math.min(255, Math.max(0, Math.round(v)));     // A-C3D-ROUND

// The image at u, v in texels (0, 0 the corner of texel 0, 0): the four nearest weighted by distance, the edge's
// texel past the edge (A-C3D-FILTER). [b, g, r, a], the colours multiplied by alpha, 0..1
function bilinear(img, u, v) {
  const x = Math.floor(u - 0.5), y = Math.floor(v - 0.5), fx = u - 0.5 - x, fy = v - 0.5 - y, out = [0, 0, 0, 0];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const k = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
    if (!k) continue;
    const o = texelAt(img.w, Math.min(img.w - 1, Math.max(0, x + i)), Math.min(img.h - 1, Math.max(0, y + j)));
    const a = img.bytes[o] / 255;
    out[3] += k * a;
    for (let c = 0; c < 3; c++) out[c] += k * a * img.bytes[o + 1 + c] / 255;
  }
  return out;
}

// SRC_OVER of colour(x, y) -> [b, g, r, a] multiplied, through the coverage, on the surface's rows (OpenVG 1.1)
export function composite(surface, w, cover, colour) {
  const cw = cover.x1 - cover.x0;
  for (let y = cover.y0; y < cover.y1; y++) for (let x = cover.x0; x < cover.x1; x++) {
    const n = cover.n[(y - cover.y0) * cw + x - cover.x0];
    if (!n) continue;
    const s = colour(x, y), k = n / (SAMPLES * SAMPLES), o = 4 * (y * w + x), a = s[3] * k;
    if (!a) continue;
    const da = surface[o] / 255 * (1 - a), out = a + da;
    surface[o] = byte(out * 255);
    for (let c = 0; c < 3; c++) surface[o + 1 + c] = byte((s[c] * k + da * surface[o + 1 + c] / 255) / out * 255);
  }
}

// ---- the core
// the words of a length query's start and of a point query's limit: 10000 and 1000000
const QUERY_FROM = 0x461c4000, QUERY_LIMIT = 0x49742400;
const affine = (m, what) => { if (m[2] !== 0 || m[5] !== 0 || m[8] !== 1) refuse(`${what} that is not affine`); return m; };

export class Core {
  // mem: {span(address, bytes): it is all memory, read(address, bytes) -> Uint8Array, write(address, bytes)}; the last
  // two throw where it is not. The machine lists the core among its devices, so that its snapshot has this state
  constructor(mem) {
    this.mem = mem;
    this.regs = [new Map(), new Map()];              // per list, since its start: id -> [value, the bytes written]
    this.cover = new Map();                          // tag -> {cover, set-up words}
    this.made = null;                                // the coverage no tag names yet
    this.height = null;                              // register 0x11c's last whole write in the list
    this.open = false;                               // a geometry list has run and its pixel list has not
    this.claims = [];                                // the memory the work reads and writes: {at, n, what, writes}
    this.now = null;                                 // of the list that runs: writes, begun, armed, queried, drawn, ended, bank, work
    this.draws = 0; this.queries = 0; this.images = 0; this.paths = 0; this.strokes = 0;   // done so far; paths: coverages made, strokes among them
  }
  reg(list, id, mask = 15) {
    const r = this.regs[list].get(id);
    if (!r || (r[1] & mask) !== mask) refuse(`list ${list}: register ${h(id)} used before the list wrote it`);
    return r[0];
  }
  floats(list, id, n) { return Array.from({ length: n }, (_, i) => f32(this.reg(list, id + i))); }
  // Each of rows in full and at its value, or refused by name for `what`
  setUp(list, rows, what) {
    for (const [id, mask, value] of rows) {
      const v = this.reg(list, id, mask);
      if (value !== undefined && v !== value) refuse(`list ${list}: ${what} with register ${h(id)} (${this.nameOf(list, id)}) ${h(v, 8)}: known at ${h(value, 8)} only`);
    }
  }
  // Memory the work reads or writes. The chip's order between the two is not known, so what one part writes no other
  // part may read or write; the same thing at the same place again (the surface of the next draw) is the same part
  claim(at, n, what, writes = false) {
    for (const c of this.claims) {
      if (c.what === what && c.at === at && c.n === n) return;
      if ((writes || c.writes) && at < c.at + c.n && c.at < at + n) refuse(`${what}, ${n} bytes at ${h(at, 8)}, overlaps ${c.what}, ${c.n} bytes at ${h(c.at, 8)}`);
    }
    this.claims.push({ at, n, what, writes });
  }
  // Run a list (0 geometry, 1 pixels) of words, which are in memory at `at`. True when it ended the work (register 0x008)
  run(list, words, at = null) {
    if (list === 1 && !this.open) refuse('list 1: a pixel list with no geometry list before it');
    if (list === 0 && this.open) refuse('list 0: a list while the last geometry list waits for its pixel list');
    if (list === 0) this.claims = [];
    // every recorded list writes all it uses, so one that counts on what an earlier list left is not known to work
    this.regs[list] = new Map();
    if (list === 1) this.height = null;
    if (at !== null) this.claim(at, 4 * words.length, `list ${list}`);
    const now = this.now = { writes: 0, begun: false, armed: 0, queried: false, drawn: 0, ended: false, bank: null, work: 0 };
    let packet = null;
    parse(words, (id, mask, value) => {
      if (now.ended) refuse(`list ${list}: a write after its end`);
      now.writes += 1;
      if (now.armed && id !== 0x06a) refuse(`list 0: ${id === null ? 'a packet' : `a write of register ${h(id)}`} between a query's start and its run`);
      if (id === null) { packet = value; return; }
      if (!KNOWN[list].has(id)) refuse(`list ${list}: register ${h(id)}, not one the model knows (value ${h(value, 8)})`);
      const row = REGS.get(key(list, id, mask));
      if (!row) refuse(`list ${list}: register ${h(id)} (${this.nameOf(list, id)}) written with byte mask ${h(mask, 1)} (value ${h(value, 8)})`);
      const v = (value & BYTES[mask]) >>> 0;
      if (row.values && !row.values.includes(v)) refuse(`list ${list}: register ${h(id)} (${row.name}), byte mask ${h(mask, 1)}, value ${h(v, 8)}: known at ${row.values.map((x) => h(x, 8)).join(', ')} only`);
      const old = this.regs[list].get(id) ?? [0, 0];
      this.regs[list].set(id, [(old[0] & ~BYTES[mask] | v) >>> 0, old[1] | mask]);
      this.act(list, id, v, packet, mask);
      packet = null;
    });
    if (now.armed) refuse('list 0: a query started and not run');
    if (list === 1) {
      if (!now.ended) refuse('list 1: a pixel list with no end');
      if (now.drawn !== this.cover.size) refuse(`list 1: ${now.drawn} draws for ${this.cover.size} tags`);
      this.cover.clear();                            // the work is done: no later list can use its tags
      this.open = false;
    } else if (now.begun) {
      if (now.ended) refuse('list 0: an end in a geometry list');
      if (this.made) refuse('list 0: a draw with no tag after it');
      if (!this.cover.size) refuse('list 0: a geometry list with no draw');
      this.open = true;
    } else if (!now.queried || !now.ended) refuse('list 0: neither a geometry list nor a query with its end');
    return now.ended;
  }
  // Take n of the list's work before it is done: list 0's in tests of a sample against an edge or a chord, list 1's in
  // pixels of coverage and texels of images
  spend(list, n) {
    this.now.work += n;
    if (!(this.now.work <= BOUNDS.work)) refuse(`list ${list}: a list of ${this.now.work} steps of work, above ${BOUNDS.work}`);
  }
  nameOf(list, id) { return [...REGS.values()].find((r) => r.id === id && REGS.get(key(list, id, r.mask)) === r)?.name ?? '?'; }
  act(list, id, v, packet, mask) {
    const now = this.now;
    if (id === 0x008) now.ended = true;
    else if (list === 0) {
      if (id === 0x006) this.path(packet);
      else if (id === 0x06a) this.query();
      else if (id === 0x085) {
        if (v === 0xffff) {
          if (now.writes !== 1) refuse('list 0: the tags\' reset after the list\'s start');
          now.begun = true;
          return;
        }
        if (!this.made) refuse(`list 0: the tag ${h(v, 8)} with no draw before it`);
        if (v !== 0x10001 + this.cover.size) refuse(`list 0: the tag ${h(v, 8)}, not the next one`);
        this.cover.set(v, this.made); this.made = null;
      }
    } else if (id === 0x11c && mask === 15) this.height = v;
    else if (id === 0x1a6) this.pixels();
  }
  // The path of registers 0x002..0x005, or of the packet after the start (spec 4.1)
  segments(packet) {
    const place = this.reg(0, 0x003), form = this.reg(0, 0x005), n = place & 0xffff, count = form & 0xffff;
    if (this.reg(0, 0x05e) !== 0x3f800000 || this.reg(0, 0x05f) !== 0) refuse('a path with a scale or a bias');
    // the counts before anything is read for them: a segment has six coordinates at most
    if (!n || n > BOUNDS.segments || count > 6 * n) refuse(`a path of ${n} segments and ${count} coordinates (1 to ${BOUNDS.segments} segments are taken)`);
    if (packet) {
      if (place >>> 16 !== 0 || form >>> 16 !== 0x8000) refuse(`a path in the list with registers 0x003 ${h(place, 8)}, 0x005 ${h(form, 8)}`);
      const sw = Math.ceil(n / 4);
      if (packet.length !== sw + 1 + count) refuse(`a path in the list of ${packet.length} words for ${n} segments and ${count} coordinates`);
      if (packet[sw] !== 0x22) refuse(`a path in the list with the word ${h(packet[sw], 8)} between its segments and its coordinates: known at 0x22 only`);   // UNEXPLAINED
      if (n & 3 && packet[sw - 1] >>> 8 * (n & 3)) refuse(`a path in the list with the word ${h(packet[sw - 1], 8)} for its last ${n & 3} segments`);
      const segs = Array.from({ length: n }, (_, i) => packet[i >> 2] >>> 8 * (i & 3) & 0xff);
      return { segs, coords: packet.slice(sw + 1).map((x) => x | 0) };
    }
    if (place >>> 16 !== 0x1000 || form >>> 16 !== 0xd000) refuse(`a path in memory with registers 0x003 ${h(place, 8)}, 0x005 ${h(form, 8)}`);
    this.claim(this.reg(0, 0x002), n, 'a path\'s segments');
    if (count) this.span(this.reg(0, 0x004), 4 * count, 'a path\'s coordinates');
    this.claim(this.reg(0, 0x004), 4 * count, 'a path\'s coordinates');
    const b = this.mem.read(this.reg(0, 0x004), 4 * count), dv = new DataView(b.buffer, b.byteOffset, b.length);
    return { segs: [...this.mem.read(this.reg(0, 0x002), n)], coords: Array.from({ length: count }, (_, i) => dv.getFloat32(4 * i, true)) };
  }
  path(packet) {
    const now = this.now, op = this.reg(0, 0x065, 3) & 0xffff;
    if (op === 1 || op === 2) {                      // a query: register 0x06a runs it, and nothing comes between
      if (packet) refuse('a query of a path in the list');
      if (now.begun || now.queried) refuse('list 0: a query in a list that has other work');
      now.armed = op;
      return;
    }
    if (!now.begun) refuse('list 0: a draw before the tags\' reset');
    if (this.cover.size >= BOUNDS.draws) refuse(`list 0: more than ${BOUNDS.draws} draws`);
    if (this.made) refuse('list 0: a start while the last draw has no tag');
    if (op === 0x2000) this.setUp(0, STROKE_SETUP, 'a stroke');
    const { segs, coords } = this.segments(packet), n = this.reg(0, 0x040), sw = n & 0xffff, sh = n >>> 16;
    if (this.reg(0, 0x063) !== segs.length) refuse(`list 0: register 0x063 ${h(this.reg(0, 0x063), 8)} for a path of ${segs.length} segments`);
    if (!sw || sw !== sh || sw % SAMPLES) refuse(`list 0: a coverage of ${sw} x ${sh} samples (only a square one is known)`);
    if (sw > SAMPLES * BOUNDS.surface) refuse(`list 0: a coverage of ${sw} samples, above ${SAMPLES * BOUNDS.surface}`);
    const setup = Array.from({ length: 5 }, (_, i) => this.reg(0, 0x080 + i));
    this.setup(setup, n, op === 0x2000);
    const m = affine(this.floats(0, 0x041, 9), 'a path matrix'), w = sw / SAMPLES, hh = sh / SAMPLES;
    const subs = pathOf(segs, coords);
    for (const s of subs) s.pts = s.pts.map(([x, y]) => [m[0] * x + m[3] * y + m[6], m[1] * x + m[4] * y + m[7]]);
    for (const s of subs) for (const p of s.pts) for (const v of p) within(v, 'a point of the path on the surface');
    let cover;
    if (op === 0x2100) cover = fill(subs, w, hh, (k) => this.spend(0, k));
    else if (op === 0x2000) {
      if (this.reg(0, 0x065, 4) & 0xff0000) refuse('a stroke with a cap or a join that is not the default');
      if (this.reg(0, 0x05a) !== 0 || this.reg(0, 0x05b) !== 0) refuse(`a stroke with registers 0x05a ${h(this.reg(0, 0x05a), 8)}, 0x05b ${h(this.reg(0, 0x05b), 8)} (dashes)`);
      if (m[0] !== m[4] || m[1] !== -m[3] || !(Math.abs(m[0] * m[4] - m[1] * m[3] - 1) <= 1e-5)) refuse('a stroke through a matrix that scales or shears');
      const half = f32(this.reg(0, 0x05c)), miter = f32(this.reg(0, 0x05d));
      if (!Number.isFinite(miter) || !(Math.abs(miter - half * Math.sqrt(15)) <= 1e-6 * miter)) refuse(`a stroke with register 0x05d ${h(this.reg(0, 0x05d), 8)}: only the miter limit 4 is known`);
      cover = stroke(subs, half, w, hh, (k) => this.spend(0, k));
    } else refuse(`list 0: a start with register 0x065 ${h(op, 4)}`);
    this.made = { cover, setup, size: [w, hh], stroked: op === 0x2000 };
    this.paths += 1;
    if (op === 0x2000) this.strokes += 1;
  }
  // the coverage buffer's words, the same on both sides (their meaning beyond the size is not known: spec 4.4)
  setup(s, size, stroked) {
    if (s[0] !== 0xe0000000 && s[0] !== 0xe0008000) refuse(`the coverage buffer's word 0 ${h(s[0], 8)}`);
    // every list the library builds turns bit 15 over from draw to draw, from either value
    if (s[0] === this.now.bank) refuse(`the coverage buffer's word 0 ${h(s[0], 8)} twice in a row`);
    this.now.bank = s[0];
    if (stroked ? !s[1] || s[1] & 63 : s[1]) refuse(`the coverage buffer's word 1 ${h(s[1], 8)} for a ${stroked ? 'stroke' : 'fill'}`);
    if (stroked && !this.mem.span(s[1], 1)) refuse(`the coverage buffer's word 1 ${h(s[1], 8)}: not memory`);
    if (stroked) this.claim(s[1], 1, 'a stroke\'s work memory', true);   // how much of it the chip uses is not known
    if (s[2] !== (stroked ? 0x00f00010 : 0x10)) refuse(`the coverage buffer's word 2 ${h(s[2], 8)} for a ${stroked ? 'stroke' : 'fill'}`);
    if (s[3] !== size || s[4] !== 0) refuse(`the coverage buffer's words 3 and 4 ${h(s[3], 8)} ${h(s[4], 8)} for a size of ${h(size, 8)}`);
  }
  // A path query (vgPointAlongPath and its length): register 0x065 is 1 or 2, the result goes to memory (spec 4.5)
  query() {
    const op = this.now.armed;
    if (!op) refuse('list 0: a query with no start before it');
    this.now.armed = 0;
    this.now.queried = true;
    this.setUp(0, QUERY_SETUP, 'a query');
    if ((this.reg(0, 0x065, 4) & 0xff0000) !== 0x200000) refuse('list 0: a query with register 0x065 byte 2 not 0x20');
    for (const [id, v] of [[0x040, 0x01000100], [0x04b, op === 1 ? QUERY_FROM : QUERY_LIMIT], [0x05a, 1], [0x05b, this.reg(0, 0x04a)], [0x05c, 0x3d4ccccd], [0x05d, 0x3efeb77f],
      [0x081, 0], [0x082, 0x100], [0x083, 0x80100], [0x084, 0]]) if (this.reg(0, id) !== v) refuse(`list 0: a query with register ${h(id)} ${h(this.reg(0, id), 8)}`);
    if (op === 1 && this.reg(0, 0x04a) !== QUERY_FROM) refuse(`list 0: a length query with register 0x04a ${h(this.reg(0, 0x04a), 8)}`);
    const { segs, coords } = this.segments(null);
    if (this.reg(0, 0x063) !== segs.length) refuse(`list 0: register 0x063 ${h(this.reg(0, 0x063), 8)} for a query of ${segs.length} segments`);
    const subs = pathOf(segs, coords), m = affine(this.floats(0, 0x041, 9), 'a query\'s matrix');
    if ([1, 0, 0, 0, 1, 0, 0, 0, 1].some((v, i) => m[i] !== v)) refuse('a query through a matrix');
    if (subs.some((s) => s.curved)) refuse('a query of a path with curves');
    if (subs.length !== 1) refuse('a query of a path that is not one line');
    const p = subs[0].closed ? [...subs[0].pts, subs[0].pts[0]] : subs[0].pts, legs = [];
    let total = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const d = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
      if (d) legs.push([p[i], p[i + 1], d, total]);
      total += d;
    }
    if (!legs.length) refuse('a query of a path of no length');
    const from = f32(this.reg(0, 0x04a));
    let out;
    if (op === 1) out = [from - total];
    else {
      if (!(from >= 0 && from <= total * (1 + 1e-6))) refuse(`a query of the point at ${from} of a path of ${total}`);
      const found = legs.findIndex((l) => from <= l[3] + l[2]), i = found < 0 ? legs.length - 1 : found, [a, b, d, at] = legs[i], t = Math.min(1, (from - at) / d);
      // where two legs meet, as near as a float32 of the distance tells, the direction is one or the other's; which is
      // not known. A closed path's last leg meets its first
      const n = legs.length, near = total * 1e-6, round = subs[0].closed, corner = (l, k) => turnOf([l[1][0] - l[0][0], l[1][1] - l[0][1]], [k[1][0] - k[0][0], k[1][1] - k[0][1]]) > 0;
      if ((from - at <= near && (i || round) && corner(legs[(i + n - 1) % n], legs[i])) || (at + d - from <= near && (i < n - 1 || round) && corner(legs[i], legs[(i + 1) % n]))) refuse(`a query of the point at ${from}, a corner of the path`);
      out = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), (b[0] - a[0]) / d, (b[1] - a[1]) / d];
    }
    const bytes = new Uint8Array(8 * out.length);
    out.forEach((v, i) => { const w = wordOf(v); for (let k = 0; k < 4; k++) bytes[8 * i + 2 * k] = w >>> 8 * k; });
    this.span(this.reg(0, 0x080), bytes.length, 'the query\'s result');
    this.claim(this.reg(0, 0x080), bytes.length, 'the query\'s result', true);
    this.mem.write(this.reg(0, 0x080), bytes);
    this.queries += 1;
  }
  // The whole of a thing in memory, before any of it is read or drawn
  span(at, n, what) { if (at & 3 || !this.mem.span(at, n)) refuse(`${what}, ${n} bytes at ${h(at, 8)}: not whole words of memory`); }
  // The pixel stage: the coverage of the tag asked for, coloured and blended onto the surface (spec 5)
  pixels() {
    const R = (id, mask) => this.reg(1, id, mask), tag = R(0x0a6), made = this.cover.get(tag);
    if (!made) refuse(`list 1: a draw with the tag ${h(tag, 8)}, which no path of list 0 has`);
    if (tag !== 0x10001 + this.now.drawn) refuse(`list 1: a draw with the tag ${h(tag, 8)}, not the next one`);
    const size = R(0x1a3), w = size & 0xffff, hh = size >>> 16, words = Array.from({ length: 5 }, (_, i) => R(0x0a0 + i));
    if (words.some((v, i) => v !== made.setup[i])) refuse(`list 1: the coverage buffer's words differ from the path's (tag ${h(tag, 8)})`);
    if (w !== made.size[0] || hh !== made.size[1]) refuse(`list 1: a surface of ${w} x ${hh} for a coverage of ${made.size.join(' x ')} pixels`);
    if (this.height !== hh * 65536) refuse(`list 1: register 0x11c ${h(this.height ?? 0, 8)} for a surface ${hh} high`);
    const source = R(0x184, 1) & 0xff, w5 = R(0x0a5), stroked = w5 === 0x01040102;
    if (w5 !== 0x01000002 && !stroked) refuse(`list 1: register 0x0a5 ${h(w5, 8)}`);
    if (stroked !== made.stroked) refuse(`list 1: register 0x0a5 ${h(w5, 8)} for the coverage of a ${made.stroked ? 'stroke' : 'fill'}`);
    this.span(R(0x1a4), 4 * w * hh, 'the surface');
    this.claim(R(0x1a4), 4 * w * hh, 'the surface', true);
    this.setUp(1, DRAW_SETUP, 'a draw');
    let colour;
    if (source === 2) {
      if ((R(0x140, 1) & 0xff) !== 2 || R(0x115, 13) !== 0x01000000) refuse('list 1: an image draw with the image unit off');
      this.setUp(1, IMAGE_SETUP, 'an image draw');
      const dim = R(0x152), img = { w: dim >>> 16, h: dim & 0xffff };
      if (R(0x158) !== dim) refuse(`list 1: the image's sizes ${h(dim, 8)} and ${h(R(0x158), 8)} differ`);
      if (!img.w || !img.h || img.w % 8 || img.h % 8) refuse(`list 1: an image of ${img.w} x ${img.h}, not whole tiles of 8 x 8`);
      if (Math.max(img.w, img.h) > BOUNDS.image) refuse(`list 1: an image of ${img.w} x ${img.h}, above ${BOUNDS.image}`);
      this.span(R(0x155), 4 * img.w * img.h, 'the image');
      this.claim(R(0x155), 4 * img.w * img.h, 'the image');
      this.spend(1, img.w * img.h);
      img.bytes = this.mem.read(R(0x155), 4 * img.w * img.h);
      const m = Array.from({ length: 9 }, (_, i) => f24(R(0x10c + i, 7)));
      if (m[6] !== 0 || m[7] !== 0 || m[8] !== 1) refuse('a texture matrix that is not affine');
      colour = (x, y) => bilinear(img, (m[0] * (x + 0.5) + m[1] * (y + 0.5) + m[2]) * img.w, (m[3] * (x + 0.5) + m[4] * (y + 0.5) + m[5]) * img.h);
    } else if (source === 8) {
      if ((R(0x140, 1) & 0xff) !== 0 || R(0x115, 13) !== 0) refuse('list 1: a paint draw with the image unit on');
      const v = R(0x185), a = (v >>> 24) / 255, c = [(v >>> 16 & 255) / 255 * a, (v >>> 8 & 255) / 255 * a, (v & 255) / 255 * a, a];
      colour = () => c;
    } else refuse(`list 1: a draw with register 0x184 ${h(source, 2)}`);
    const { cover } = made, y0 = cover.y0, rows = cover.y1 - y0;
    this.spend(1, cover.n.length);
    this.now.drawn += 1; this.draws += 1;
    if (source === 2) this.images += 1;
    if (!rows || cover.x1 === cover.x0) return;
    const at = R(0x1a4) + 4 * w * y0, part = this.mem.read(at, 4 * w * rows);
    composite(part, w, { ...cover, y0: 0, y1: rows }, (x, y) => colour(x, y + y0));
    this.mem.write(at, part);
  }
}
