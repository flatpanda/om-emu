// The subject network the DML engine (dml.mjs, S-DML) runs, computed from a run's own registers, the kind's learning
// item and the picture offered (docs/hle-gaps/4.6.md 4.6.42; --dml net, src/lab/mdet.mjs). It is a Tiny YOLOv2 with fewer
// channels: 480 x 480 x 3 in, nine convolutions, 15 x 15 cells out with ten anchors of 5 + 20 values. Every size, shift,
// address, curve and anchor comes from the registers and every weight from the item, so nothing of the firmware is here;
// what the registers' meanings are is said below (D: from the image and the driver, E143 0x5080cada..0x5080cb91; the
// arithmetic X (net): it finds what the pictures show and stops doing so when changed, which is evidence about the data,
// not about a camera's engine). A form that is not one of these is refused by name.
//
// Stage n's registers, +0x400 + 0x100 n:
//   +0x00  0x01000000 the first (its input is the picture unit's), 0x01000001 the next ones, 0x202 the end
//   +0x08  which outputs of each group of 32 are used; +0x0c the groups of 32 out << 16, in
//   +0x14  the size after the pool, +0x60 the input's: h << 16, w; +0x5c the input channels / 16, rounded up
//   +0x34, +0x38  the weights' and the biases' addresses >> 4
//   +0x84  the pool: bit 0 on (2 x 2), bit 16 stride 2; +0x94 the kernel, 0x10033 or 0x10011
//   +0x98  bits 0..4 the shift s
//   +0x9c..+0xd8  the activation, eight pairs {y << 16 | x; slope Q16}: a slope of 0x1999 (0.1) below 0 and 1 above, or
//          1 everywhere (the last stage)
// The weights are int16, the word of output o, input i and tap t of T (9 or 1) at
//   (((o >> 5) G + (i >> 4)) T + t) 512 + (o & 31) 16 + (i & 15),  G the inputs / 16;
// tap t is the input cell (x + t % 3 - 1, y + (t / 3 | 0) - 1), zeros outside the map. A stage is
//   y = clamp16(floor(sum(weight input) 2^(s - 37)) + bias),  then the activation, then the pool.
// Maps and biases are Q10. The 37 is in no register: with 36 or 38 nothing is found, and only 37 makes the biases cancel
// the sums' means (X (net)). The sums are exact in float64 (4608 products of int16 stay below 2^53), so the result does
// not depend on the host. The assumptions, each a row of its own (src/lab/playui.mjs):
//   A-DMLNET-1  duplicates: a record that overlaps a better one of its class by 0.4 of their union or more is dropped;
//               the 32 best of a class stay
//   A-DMLNET-2  a box's side above its anchor is the true exponential: the registers' curve ends at 0
//   A-DMLNET-3  every shift rounds down; the picture is resized linearly; its lanes are R, G, B, 0..255, unscaled
//   A-DMLNET-4  at the pool of stride 1 a neighbour past the last row or column does not count
// The head's registers, +0x1100..+0x12bc: classes, anchors, cells, the frame and the output (HEAD below); two curves twice,
// a sigmoid of eight pairs {y << 16 | x; slope} and an exponential of eight triples {x; y; slope}, x Q10, slopes Q18, y Q9
// for the boxes and Q12 for the scores; the anchors' widths, then heights, in Q9 pixels of the frame; the score's
// threshold in the low half of +0x1218 (0.2 in Q12; I, strong: 50 of 255, the least MDET takes, 0x50813ea0..0x50813eb2).

import { giveBack } from '../util/bytes.mjs';

export class DmlNetError extends Error {}
const refuse = (what) => { throw new DmlNetError(`--dml net: ${what}`); };
const hex = (v) => `0x${(v >>> 0).toString(16)}`;
const s16 = (v) => v << 16 >> 16;

const STAGES = 0x400, STAGE = 0x100, FIRST = 0x01000000, NEXT = 0x01000001, END = 0x202;
const HEAD = { classes: 0x1100, anchors: 0x1110, cells: 0x1114, count: 0x111c, frame: 0x11c4, widths: 0x11c8, limits: 0x1218 };
const CURVES = { place: [0x1120, 2, 16], side: [0x1160, 3, 16], sure: [0x121c, 2, 16], share: [0x125c, 3, 17] }, SHIFTS = [0x12bc, 0x12121212];
const LEAK = 0x1999, ONE = 0x10000, SUM_SHIFT = 37;
export const PIC_ROWS = 0x078;
// The picture unit: its frame, its resize and what else must stand as it does in every run (X)
const PIC = { width: 0x074, rows: PIC_ROWS, gain: 0x088, across: 0x104, cols: 0x10c, down: 0x114, lines: 0x11c };
const UNITY = 0x100;
export const OVERLAP = 0.4;                       // A-DMLNET-1

// ---- the picture: yc, `width` x `rows` of YCbCr 4:2:2 (Y0 Cb Y1 Cr, as the live view's bank), taken through full-range
// BT.601 (+0x0f0..+0x0fc hold its factors, D) to R, G, B and resized by the registers' Q12 steps: Float32Array of
// cols x lines x 3
export function pictureOf(reg, yc) {
  const w = reg(PIC.width), rows = reg(PIC.rows), cols = reg(PIC.cols), lines = reg(PIC.lines), across = reg(PIC.across), down = reg(PIC.down);
  if (yc.length !== 2 * w * rows) refuse(`a picture of ${yc.length} bytes for a frame of ${w} x ${rows}`);
  if (reg(PIC.gain) !== UNITY) refuse(`the picture's gain ${hex(reg(PIC.gain))} (+0x088): only ${hex(UNITY)} is modelled`);
  if (!cols || !lines || Math.abs(cols * across - w * 4096) > 2 * cols || Math.abs(lines * down - rows * 4096) > 2 * lines) refuse(`a resize of ${w} x ${rows} to ${cols} x ${lines} by ${hex(across)}, ${hex(down)}`);
  const line = (y) => {
    const out = new Float64Array(3 * w);
    for (let x = 0, o = 2 * w * y; x < w; x++) {
      const p = o + 4 * (x >> 1), l = yc[o + 2 * x], u = yc[p + 1] - 128, v = yc[p + 3] - 128;
      [l + 1.402 * v, l - 0.344136 * u - 0.714136 * v, l + 1.772 * u].forEach((c, k) => { out[3 * x + k] = Math.min(255, Math.max(0, c)); });
    }
    return out;
  };
  const out = new Float32Array(3 * cols * lines), held = new Map();
  const at = (y) => { if (!held.has(y)) { if (held.size > 3) held.delete(held.keys().next().value); held.set(y, line(y)); } return held.get(y); };
  for (let j = 0, o = 0; j < lines; j++) {
    const v = j * down / 4096, y = Math.floor(v), f = v - y, a = at(Math.min(y, rows - 1)), b = at(Math.min(y + 1, rows - 1));
    for (let i = 0; i < cols; i++) {
      const u = i * across / 4096, x = Math.floor(u), g = u - x, p = 3 * Math.min(x, w - 1), q = 3 * Math.min(x + 1, w - 1);
      for (let c = 0; c < 3; c++) out[o++] = Math.round((1 - f) * ((1 - g) * a[p + c] + g * a[q + c]) + f * ((1 - g) * b[p + c] + g * b[q + c]));
    }
  }
  return out;
}

// ---- the stages
function activation(r, n) {
  const pairs = Array.from({ length: 8 }, (_, k) => [s16(r(0x9c + 8 * k)), r(0xa0 + 8 * k)]);
  if (pairs.every(([, slope]) => slope === ONE)) return false;
  if (pairs.every(([x, slope]) => slope === (x < 0 ? LEAK : ONE))) return true;
  return refuse(`stage ${n}'s activation ${pairs.map(([x, s]) => `${x}: ${hex(s)}`).join(', ')}`);
}
// The stages of a run's registers with their weights, from item (an Int16Array, the learning item at the bus address
// base): [{w, h, ci, co, taps, k, leaky, pool, W, B}]. W: the kernels of four outputs at a time, one word of each in turn
export function stagesOf(reg, item, base) {
  const out = [];
  let was = null;
  for (let n = 0; ; n++) {
    const r = (o) => reg(STAGES + STAGE * n + o), kind = r(0);
    if (kind === END && n > 0) return out;
    if (n > 12 || kind !== (n === 0 ? FIRST : NEXT)) refuse(`stage ${n} is of the kind ${hex(kind)}`);
    const w = r(0x60) & 0xffff, h = r(0x60) >>> 16, G = r(0x5c), ci = n === 0 ? 3 : 16 * G, mask = r(0x08), groups = r(0x0c) >>> 16;
    if (n === 0 ? G !== 1 : w !== was.w || h !== was.h || ci !== was.co) refuse(`stage ${n} takes ${w} x ${h} x ${ci}${was ? `, the one before gives ${was.w} x ${was.h} x ${was.co}` : ' (one group of inputs is known)'}`);
    // (outputs out of use: half a group at the first stage, which the next one's inputs leave out; at the last the seven
    // after each anchor's 25 values, which stay in the map as zeros)
    const co = mask === 0xffff && groups === 1 ? 16 : 32 * groups;
    const kernel = r(0x94), taps = kernel === 0x10033 ? 9 : kernel === 0x10011 ? 1 : refuse(`stage ${n}'s kernel ${hex(kernel)}`);
    const pw = r(0x84), pool = { 0: 0, 0x1: 1, 0x10001: 2 }[pw] ?? refuse(`stage ${n}'s pool ${hex(pw)}`);
    const size = [pool === 2 ? w >> 1 : w, pool === 2 ? h >> 1 : h];
    if (!w || !h || !co || (pool === 2 && (w | h) & 1) || r(0x14) !== ((size[1] << 16) | size[0]) >>> 0) refuse(`stage ${n} makes ${hex(r(0x14))} of ${w} x ${h} with the pool ${hex(pw)}`);
    const W0 = (r(0x34) * 16 - base) / 2, B0 = (r(0x38) * 16 - base) / 2, words = groups * G * taps * 512;
    if (!(W0 >= 0 && B0 >= 0 && W0 + words <= item.length && B0 + 32 * groups <= item.length)) refuse(`stage ${n}'s weights ${hex(r(0x34) * 16)} or biases ${hex(r(0x38) * 16)} are not in the item (${2 * item.length} bytes at ${hex(base)})`);
    const quads = co >> 2, run = taps * ci, W = new Float32Array(co * run), B = new Int32Array(co), used = (o) => mask >>> (o & 31) & 1;
    for (let o = 0; o < co; o++) {
      if (!used(o)) continue;
      B[o] = item[B0 + o];
      const at = (o >> 2) * run * 4 + (o & 3);
      for (let t = 0; t < taps; t++) for (let i = 0; i < ci; i++) W[at + 4 * (t * ci + i)] = item[W0 + (((o >> 5) * G + (i >> 4)) * taps + t) * 512 + (o & 31) * 16 + (i & 15)];
    }
    out.push({ w, h, ci, co, quads, taps, k: 2 ** ((r(0x98) & 31) - SUM_SHIFT), leaky: activation(r, n), pool, W, B });
    was = { w: size[0], h: size[1], co };
  }
}
// One stage on a map [row][column][channel]
function stage({ w, h, ci, co, quads, taps, k, leaky, pool, W, B }, map) {
  // the input with a border of one cell of zeros, so that each row of taps is one run of 3 ci values
  const pw = w + 2, X = new Float32Array(pw * (h + 2) * ci), out = new Float32Array(w * h * co);
  for (let y = 0; y < h; y++) X.set(map.subarray(y * w * ci, (y + 1) * w * ci), ((y + 1) * pw + 1) * ci);
  const lines = taps === 9 ? 3 : 1, run = taps / lines * ci, corner = taps === 9 ? 0 : pw + 1, sums = new Float64Array(4);
  for (let y = 0, at = 0; y < h; y++) for (let x = 0; x < w; x++) for (let q = 0, m = 0; q < quads; q++) {
    let a = 0, b = 0, c = 0, d = 0;
    for (let l = 0; l < lines; l++) for (let p = (corner + (y + l) * pw + x) * ci, end = p + run; p < end; p++, m += 4) {
      const v = X[p];
      a += v * W[m]; b += v * W[m + 1]; c += v * W[m + 2]; d += v * W[m + 3];
    }
    sums[0] = a; sums[1] = b; sums[2] = c; sums[3] = d;
    for (let j = 0; j < 4; j++, at++) {
      const s = Math.floor(sums[j] * k) + B[4 * q + j], v = s > 32767 ? 32767 : s < -32768 ? -32768 : s;
      out[at] = v < 0 && leaky ? Math.floor(v * LEAK / ONE) : v;
    }
  }
  giveBack(X);                                       // (a run's maps are some 60 MB, which a phone's tab would count until a collection)
  if (!pool) return out;
  const small = pooled(out, w, h, co, pool);
  giveBack(out);
  return small;
}
// 2 x 2 maxima; at the stride 1 a neighbour past the edge does not count (A-DMLNET-4)
function pooled(map, w, h, c, stride) {
  const W = w / stride, H = h / stride, out = new Float32Array(W * H * c);
  for (let y = 0, at = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = (stride * y * w + stride * x) * c, right = stride * x + 1 < w ? c : 0, low = stride * y + 1 < h ? w * c : 0;
    for (let i = p; i < p + c; i++) out[at++] = Math.max(map[i], map[i + right], map[i + low], map[i + right + low]);
  }
  return out;
}
// the last stage's map for a picture (pictureOf)
export const forward = (stages, picture) => stages.reduce((map, s) => stage(s, map), picture);

// ---- the head
// a curve of the registers as a function of an integer x: the last segment whose start x reaches
function curve(reg, [at, words, bits]) {
  const sign = (v) => v << 32 - bits >> 32 - bits, segs = Array.from({ length: 8 }, (_, k) => {
    const r = (j) => reg(at + 4 * (words * k + j));
    return words === 2 ? { x: s16(r(0)), y: r(0) >>> 16, slope: r(1) } : { x: sign(r(0)), y: r(1), slope: r(2) };
  });
  if (segs.some((s, k) => k && s.x < segs[k - 1].x)) refuse(`the curve at ${hex(at)} does not rise: ${segs.map((s) => s.x)}`);
  return (x) => {
    let k = 7;
    while (k > 0 && segs[k].x > x) k--;
    const { x: x0, y, slope } = segs[k];
    return y + Math.floor((x - x0) * slope / 0x40000);
  };
}
// exp(x), x > 0, by +, * and / alone (A-DMLNET-2): Math.exp's last bit is the host's, and a replay's may not be
function grow(x) {
  const u = x / 16;
  let sum = 1, term = 1;
  for (let n = 1; n < 24; n++) { term = term * u / n; sum += term; }
  for (let n = 0; n < 4; n++) sum *= sum;
  return sum;
}
const TOP = 0x3ff, held = (v) => Math.min(TOP, Math.round(v));
// The boxes of the last map over the threshold, before the duplicates go: [{cls, score (Q12), h, w, cy, cx}], in the
// order of their cells, anchors and classes
export function boxesOf(reg, map) {
  const classes = reg(HEAD.classes), anchors = reg(HEAD.anchors), cells = reg(HEAD.cells) & 0xffff, [fw, fh] = [reg(HEAD.frame) & 0xffff, reg(HEAD.frame) >>> 16];
  if (!classes || classes > 27 || !anchors || anchors > 10 || reg(HEAD.cells) >>> 16 !== cells * cells * anchors || map.length !== cells * cells * anchors * 32) refuse(`a head of ${classes} classes, ${anchors} anchors and ${hex(reg(HEAD.cells))} cells for a map of ${map.length} values`);
  if (reg(SHIFTS[0]) !== SHIFTS[1]) refuse(`the curves' shifts ${hex(reg(SHIFTS[0]))}`);
  const [place, side, sure, share] = [CURVES.place, CURVES.side, CURVES.sure, CURVES.share].map((c) => curve(reg, c)), least = reg(HEAD.limits) & 0xffff;
  const size = (v) => (v > 0 ? grow(v / 1024) : side(v) / 512), out = [];
  for (let row = 0, at = 0; row < cells; row++) for (let col = 0; col < cells; col++) for (let a = 0; a < anchors; a++, at += 32) {
    const conf = sure(map[at + 4]);
    if (conf < least) continue;                                    // (no class can reach it)
    let most = -Infinity, sum = 0;
    for (let c = 0; c < classes; c++) most = Math.max(most, map[at + 5 + c]);
    const e = Array.from({ length: classes }, (_, c) => share(map[at + 5 + c] - most));
    for (const v of e) sum += v;
    e.forEach((v, cls) => {
      const score = Math.floor(conf * v / sum);
      if (score < least) return;
      out.push({ cls, score: Math.max(1, score), h: held(reg(HEAD.widths + 4 * (anchors + a)) / 512 * size(map[at + 3])), w: held(reg(HEAD.widths + 4 * a) / 512 * size(map[at + 2])),
        cy: held((row + place(map[at + 1]) / 512) * fh / cells), cx: held((col + place(map[at]) / 512) * fw / cells) });
    });
  }
  return out;
}
const overlap = (a, b) => {
  const w = Math.min(a.cx + a.w / 2, b.cx + b.w / 2) - Math.max(a.cx - a.w / 2, b.cx - b.w / 2), h = Math.min(a.cy + a.h / 2, b.cy + b.h / 2) - Math.max(a.cy - a.h / 2, b.cy - b.h / 2);
  const both = w > 0 && h > 0 ? w * h : 0;
  return both / (a.w * a.h + b.w * b.h - both);
};
// The records a run writes (A-DMLNET-1): the best first, each only where no better one of its class overlaps it
export function thinned(boxes, count) {
  const kept = [];
  for (const b of [...boxes].sort((p, q) => q.score - p.score || p.cls - q.cls)) {
    const same = kept.filter((k) => k.cls === b.cls);
    if (same.length < count && same.every((k) => overlap(k, b) < OVERLAP)) kept.push(b);
  }
  return kept;
}
// A whole run: the records for a picture (yc) through the stages (stagesOf, which a caller keeps from run to run)
export const runNet = (reg, stages, yc) => thinned(boxesOf(reg, forward(stages, pictureOf(reg, yc))), reg(HEAD.count));
// the registers a run's result depends on beside the picture, as a key: the ones read above and the stages', without the
// output's address and the maps' (+0x024 and +0x030 go round three buffers from run to run, X)
export function netKey(reg) {
  const out = Object.values(PIC).map((o) => reg(o).toString(36));
  for (const [a, b] of [[STAGES, 0x1118], [0x111c, 0x12c0]]) for (let o = a; o < b; o += 4) out.push(reg(o).toString(36));
  return out.join();
}
