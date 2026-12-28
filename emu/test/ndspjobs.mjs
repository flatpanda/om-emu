// What the tests of the image engine's DSP core run (test_ndsp.mjs; docs/hle-gaps/4.6.md 4.6.41): the jobs 9, 19, 18 and 2 on
// frames made up here, packed as the camera packs them, with the parameters where the jobs' setters write them
// (src/lab/dspeng.mjs ndWindow, mergeWindow; gndsum.mjs compWindow, blendWindow) and the program of the user's own
// firmware; and what each is to give, by formulas written here from the reading of the programs.
import fs from 'node:fs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { loadNand, ORIGINAL } from '../checks/lib/env.mjs';
import { dspItems, dspProgram } from '../src/fw/dspprog.mjs';
import { BYTES, NdspCore } from '../src/dev/ndsp/core.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';

let items;
// item n of the body's programs, or null where it has none
export function program(n) {
  const nand = loadNand();
  items ??= nand && dspItems(nand, new Uint8Array(fs.readFileSync(ORIGINAL)), MODEL_INFO);
  return items?.[n] ? dspProgram(nand, items[n]) : null;
}
export const itemCount = () => { program(0); return items?.length ?? 0; };
// a memory of areas, each its own bytes; anything else is refused
export class Memory {
  constructor() { this.areas = []; }
  add(address, bytes) { this.areas.push({ address, bytes }); return bytes; }
  at(address, n) {
    const a = this.areas.find((x) => address >= x.address && address + n <= x.address + x.bytes.length);
    if (!a) throw new Error(`the program reaches ${n} bytes at 0x${address.toString(16)}, outside the frames`);
    return a.bytes.subarray(address - a.address, address - a.address + n);
  }
  read(address, n) { return this.at(address, n).slice(); }
  write(address, b) { this.at(address, b.length).set(b); }
}
// a frame of w x h (w a multiple of 10) whose pixel is f(x, y), packed; and back
export function packed(w, h, f) {
  const row = w / 10 * 16, out = new Uint8Array(row * h), v = new Uint16Array(w);
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) v[x] = f(x, y); packRow(v, out, y * row); }
  return out;
}
export function pixels(b, w, h) {
  const row = w / 10 * 16, out = new Uint16Array(w * h);
  for (let y = 0; y < h; y++) unpackRow(b.subarray(y * row, (y + 1) * row), out.subarray(y * w, (y + 1) * w));
  return out;
}
// one run: {core, cycles}
export function run(code, memory, window, options) {
  const core = new NdspCore(code, memory, window, options);
  return { core, cycles: core.run(5e7) };
}
// numbers of a fixed sequence, 0 to n - 1
export function sequence(seed = 1) { let s = seed; return (n) => { s = Math.imul(s, 1103515245) + 12345 >>> 0; return Math.floor(s / 2 ** 32 * n); }; }

const FRAMES = 0x90000000, STEP = 0x1000000, TARGET = FRAMES + 0x40 * STEP, SECOND = 0x800000;
const site = (x, y) => (y & 1) * 2 + (x & 1), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// frames of w x h pixels in a memory, and a target of a value no job gives; `more` rows after each, which a program may read
function setUp(frames, w, h, more = 0) {
  const memory = new Memory();
  frames.forEach((v, k) => memory.add(FRAMES + k * STEP, packed(w, h + more, (x, y) => v[y * w + x] ?? 0)));
  return { memory, target: memory.add(TARGET, new Uint8Array(w / 10 * 16 * h)) };
}
// both channels of a job: window(view, channel) writes the parameters
function channels(code, memory, window, options) {
  let cycles = 0;
  for (const c of [0, 1]) { const w = new Uint8Array(BYTES); window(new DataView(w.buffer), c); cycles += run(code, memory, w, options).cycles; }
  return cycles;
}

// ---- job 9, Live ND: blacks a frame's four sites, clip the four sites', black the target's four
export function job9(code, { frames, w, h, blacks, clip, black }, options) {
  const { memory, target } = setUp(frames, w, h, 1), [head, entry, at] = MODEL === 'E143' ? [0x300, 12, 4] : [0x800, 16, 8];
  const cycles = channels(code, memory, (v, c) => {
    const part = (o, address, b) => { v.setUint32(o, address, true); b.forEach((x, i) => v.setUint16(o + at + 2 * i, x, true)); };
    frames.forEach((_, k) => part(k * entry, FRAMES + k * STEP, blacks[k]));
    part(head, TARGET, black);
    [w / 10 * 16, w, h, frames.length, c, 2].forEach((x, i) => v.setUint32(head + entry + 4 * i, x, true));
    clip.forEach((x, i) => v.setUint16(head + entry + 24 + 2 * i, x, true));
  }, options);
  return { got: pixels(target, w, h), cycles };
}
export function want9({ frames, w, h, blacks, clip, black }, { half = false, late = false } = {}) {
  const n = frames.length, factor = Math.ceil(2 ** 19 / n);
  return Uint16Array.from({ length: w * h }, (_, i) => {
    const s = site(i % w, Math.floor(i / w));
    let sum = 0;
    for (let k = 0; k < n; k++) { const v = frames[k][i] - blacks[k][s]; sum += late ? v : Math.min(v, clip[s]); }
    return clamp(Math.floor(sum * factor / 2 ** 19 + (half ? 0.5 : 0)) + black[s], 0, 4095);
  });
}

// ---- jobs 19 and 18, Live GND: filter {gain, width, a, b, c}; levels of 14 bits
const fourth = (u) => (u <= -3 ? 0 : u >= 3 ? 1 : u <= 0 ? (1 + u / 3) ** 4 / 2 : 1 - (1 - u / 3) ** 4 / 2);
const share = ({ width, a, b, c }, x, y) => fourth((2 * (a * x + b * y) / 16384 + c) / width);
const line = (v, at, { width, a, b, c }) => [width, a, b, c].forEach((x, i) => v.setInt16(at + 2 * i, x, true));
export function job19(code, { frames, w, h, blacks, clip, black, filter }, options) {
  const { memory, target } = setUp(frames, w, h);
  const cycles = channels(code, memory, (v, c) => {
    v.setUint32(0, frames.length, true);
    frames.forEach((_, k) => { v.setUint32(4 + 4 * k, FRAMES + k * STEP, true); blacks[k].forEach((x, i) => v.setInt16(152 + 8 * k + 2 * i, x, true)); });
    [TARGET, w, w, c * h / 2, (c + 1) * h / 2].forEach((x, i) => v.setUint32(132 + 4 * i, x, true));
    clip.forEach((x, i) => v.setInt16(408 + 2 * i, x, true));
    v.setUint32(416, filter.gain, true); line(v, 420, filter); v.setInt16(428, black, true);
  }, options);
  return { got: pixels(target, w, h), cycles };
}
// (not rounded: the program works with fixed numbers and cuts at the end)
export function want19({ frames, w, h, blacks, clip, black, filter }, { late = false } = {}) {
  const least = filter.gain / 2 ** 31;
  return Float64Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = Math.floor(i / w), s = site(x, y);
    let sum = 0;
    for (const [k, f] of frames.entries()) { const v = 4 * f[i] - blacks[k][s]; sum += late ? v : Math.min(v, clip[s]); }
    return clamp(sum * (least + (1 - least) * share(filter, x, y)) + black, 0, 16383) / 4;
  });
}
export function job18(code, { frames, w, h, filter }, options) {
  const { memory, target } = setUp(frames, w, h);
  const cycles = channels(code, memory, (v, c) => {
    [FRAMES, FRAMES + STEP, TARGET, w, w, c * h / 2, (c + 1) * h / 2].forEach((x, i) => v.setUint32(4 * i, x, true)); line(v, 28, filter);
  }, options);
  return { got: pixels(target, w, h), cycles };
}
export function want18({ frames: [dark, clear], w, h, filter }) {
  return Float64Array.from({ length: w * h }, (_, i) => { const p = share(filter, i % w, Math.floor(i / w)); return dark[i] * (1 - p) + clear[i] * p; });
}

// ---- job 2, LIVE COMP: frames the one before, the new one and, after the first merge, the picture so far; second the same
// of the 16-bit buffers of w2 x h2; blacks the two frames' four levels by the setter's order (`order` 3: the sites');
// no_test the byte +0x631, kind the word +0x608. The 32 words at 0 are the setter's own, the bits from n + 1 on (X)
export function job2(code, { frames, second, w, h, w2, h2, blacks, order = 3, no_test = 0, kind = 0 }, options) {
  // the first merge reads 64 pixels past the last tile, and the last row's lie past the frame
  const { memory, target } = setUp(frames, w, h, 1), window = new Uint8Array(BYTES), v = new DataView(window.buffer), at = 0x5e0;
  second.forEach((x, k) => { const b = new Uint16Array(x.length + w2); b.set(x); memory.add(FRAMES + k * STEP + SECOND, new Uint8Array(b.buffer)); });
  const target2 = memory.add(TARGET + SECOND, new Uint8Array(2 * w2 * h2));
  for (let i = 0; i < 31; i++) v.setUint32(4 * i, -2 << i, true);
  [0, 1, 2, 3].forEach((k) => { const a = k === 3 ? TARGET : k < frames.length ? FRAMES + k * STEP : 0; v.setUint32(at + 8 * k, a, true); v.setUint32(at + 8 * k + 4, a && a + SECOND, true); });
  v.setUint32(at + 40, kind, true); [w, w2, w, w2, h, h2].forEach((x, i) => v.setUint16(at + 44 + 2 * i, x, true));
  blacks.flat().forEach((x, i) => v.setInt16(at + 56 + 2 * i, x, true)); v.setUint8(at + 80, order); v.setUint8(at + 81, no_test);
  const { core, cycles } = run(code, memory, window, options);
  return { got: pixels(target, w, h), got2: new Uint16Array(target2.buffer), levels: [0, 1, 2, 3].map((i) => core.view.getInt16(0x628 + 2 * i, true)), cycles };
}
// The neighbours past an edge (X, by the programs' results on sparse frames): the place two rows or two columns in, but at the
// right edge the last two columns turned round
const above = (i, n) => (i < 0 ? i + 2 : i >= n ? i - 2 : i), beside = (i, n) => (i < 0 ? i + 2 : i >= n ? 2 * n - 1 - i : i);
export function want2({ frames, second, w, h, w2, h2, blacks, order = 3, no_test = 0 }, { least = 4, mirror = false } = {}) {
  const one = ([a, b, c], W, H, scale, pedestal, limit, test) => {
    const black = (i) => { const k = site(i % W, Math.floor(i / W)) ^ (3 - order); return scale * (blacks[0][k] + blacks[1][k]); };
    const sum = Uint16Array.from({ length: W * H }, (_, i) => clamp(a[i] + b[i] - black(i) + pedestal, 0, limit));
    if (!c) return sum;
    const row = mirror ? (i, n) => (i < 0 ? -i : i >= n ? 2 * n - 2 - i : i) : above, up = sum.map((v, i) => +(v > c[i]));
    return sum.map((v, i) => {
      if (!up[i]) return c[i];
      let n = 0;
      if (test) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) n += up[row(Math.floor(i / W) + y, H) * W + beside(i % W + x, W)];
      return !test || n >= least ? v : c[i];
    });
  };
  const out = one(frames, w, h, 1, 256, 4095, !no_test), out2 = one(second, w2, h2, 16, 4096, 32767, false), levels = [0, 0, 0, 0];
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x += 32) for (const s of [0, 1]) {
    let t = 0;
    for (let k = s; k < 32; k += 2) t += out2[y * w2 + x + k];
    levels[(2 * (y & 1) + s) ^ (3 - order)] += t >> 2;
  }
  return { out, out2, levels: levels.map((v) => Math.floor(v / Math.floor(w2 * h2 / 4))) };
}
