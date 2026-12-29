// Jobs of the image engine's DSP on E143, E146 and E147 as functions (docs/hle-gaps/4.6.md 4.6.43): what their programs give,
// without the programs. Each takes the memory ({read(address, bytes), write(address, Uint8Array)}, as NdspCore) and the
// window its setter wrote for the first channel, and does the whole job, the other channels' share too. The buffers a program
// keeps for itself are not written. X: each agrees with the user's own program on the interpreter, bit for bit
// (test_dspjobs.mjs), on the sizes and values there; no camera's file was compared. Pn:x is byte x of job n's program, E143's
// unless named; window addresses are the core's.
// Here: 10 (Live ND's live view), 15 and 16 (the factory's mean frame), 12 and 14 (the handheld High Res Shot's planes
// filled, and its picture at the file's size). hires.mjs has job 8, handhires.mjs the jobs 11 and 13.
// `wide`: E146's and E147's programs of the jobs 12 and 14, which keep 14 bits; the others are the same on the three.
import { GROUP, PACKING, pack, unpack } from './pack.mjs';

export const viewOf = (window) => new DataView(window.buffer, window.byteOffset, window.byteLength);
export class JobRefused extends Error { constructor(what) { super(`unported: the DSP's ${what}`); this.name = 'JobRefused'; } }
// (a memory's bytes may lie at an odd place of their buffer)
export const lanes16 = (b) => (b.byteOffset % 2 ? new Uint16Array(b.slice().buffer) : new Uint16Array(b.buffer, b.byteOffset, b.length >> 1));
export const bytesOf = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
// the bytes of a row of w packed pixels
export const rowBytes = (mode, w) => Math.ceil(w / PACKING[mode].per) * GROUP;

// ---- job 15: sum32 = source16 + (first ? 0 : sum32)        (setter 0x50426c5d)
export function job15(memory, window) {
  const v = viewOf(window), [source, sum, pitch, sumPitch, w, h, first] = [0, 4, 8, 12, 16, 20, 24].map((o) => v.getUint32(o, true));
  if (w % 32) throw new JobRefused(`job 15: a width of ${w}`);
  for (let y = 0; y < h; y++) {
    const s = lanes16(memory.read(source + y * pitch, 2 * w)), out = new Uint16Array(2 * w), old = first ? null : lanes16(memory.read(sum + y * sumPitch, 4 * w));
    for (let x = 0; x < w; x++) {
      const at = split(x), t = s[x] + (old ? old[at] + old[at + 32] * 65536 : 0);
      out[at] = t; out[at + 32] = t / 65536;
    }
    memory.write(sum + y * sumPitch, bytesOf(out));
  }
}
// the place of element x of a line of 32-bit numbers: 32 low halves, then their 32 high ones
const split = (x) => (x >> 5) * 64 + (x & 31);

// ---- job 16: the mean, sum / count in 16 bits, or sum / (count << 8) in 8, cut off        (setter 0x50426cbe)
export function job16(memory, window) {
  const v = viewOf(window), [out, sum, pitch, sumPitch, w, h, count, wide16] = [0, 4, 8, 12, 16, 20, 24, 28].map((o) => v.getUint32(o, true));
  if (w % 32) throw new JobRefused(`job 16: a width of ${w}`);
  const by = wide16 ? count : count * 256;
  for (let y = 0; y < h; y++) {
    const s = lanes16(memory.read(sum + y * sumPitch, 4 * w)), row = wide16 ? new Uint16Array(w) : new Uint8Array(w);
    for (let x = 0; x < w; x++) { const at = split(x); row[x] = Math.floor((s[at] + s[at + 32] * 65536) / by); }
    memory.write(out + y * pitch, bytesOf(row));
  }
}

// ---- job 10: the mean of the last N live view frames, by the sum so far, the new frame and the one that leaves (setter
// 0x50427d34). The frames have 9 bits, closed above 341: one step there is four
const KNEE = 341, open = (p) => (p > KNEE ? KNEE + 4 * (p - KNEE) : p), LIVE = 6;
export function job10(memory, window) {
  const v = viewOf(window), u = (o) => v.getUint32(o, true), [from, fresh, old, to, out, sumPitch, pitch, w, h, factor, shift] = [0x14, 0x18, 0x1c, 0x20, 0x24, 0x28, 0x2c, 0x30, 0x34, 0x38, 0x3c].map(u);
  const clip = (o) => [0, 1, 2, 3].map((k) => v.getUint16(o + 2 * k, true)), clipNew = clip(0x40), clipOld = clip(0x48);
  const size = rowBytes(LIVE, w), n = size / GROUP * PACKING[LIVE].per, a = new Uint16Array(n), b = new Uint16Array(n), half = shift > 16 ? 2 ** (shift - 17) : 0;
  for (let y = 0; y < h; y++) {
    const line = memory.read(fresh + y * pitch, size), row = new Uint16Array(2 * Math.ceil(w / 32) * 32), prev = from ? lanes16(memory.read(from + y * sumPitch, row.byteLength)) : null, site = (y & 1) * 2;
    unpack(LIVE, line, a);
    if (old) unpack(LIVE, memory.read(old + y * pitch, size), b);
    for (let x = 0; x < w; x++) {
      const at = split(x), c = site + (x & 1), t = (prev ? prev[at] + prev[at + 32] * 65536 : 0) + Math.min(open(a[x]), clipNew[c]) - (old && prev ? Math.min(open(b[x]), clipOld[c]) : 0);
      row[at] = t; row[at + 32] = Math.floor(t / 65536);
      if (!prev) continue;                                  // (the first frame goes out as it came)
      const m = Math.floor((Math.floor(t * factor / 65536) + half) / 2 ** (shift - 16));
      a[x] = m > KNEE ? Math.min(m, KNEE + (m - KNEE >> 2)) : m;
    }
    memory.write(to + y * sumPitch, bytesOf(row));
    if (prev) pack(LIVE, a, line);
    memory.write(out + y * pitch, line);
  }
}

// ---- job 12: a plane of sums over its counts, both smoothed by 1 4 6 4 1 each way first, so that a place no frame fell on takes
// its neighbours' (setter 0x504277c4). The result lies two places up and left of its middle. A hole of 5 x 5 gives 0.
// Of a width that is no multiple of 32 the program fills the row to the next one; that is not done here.
// wide: a count with bit 7 set stands for twice as many samples and its sum for 16 times as much; 14 bits
const BINOMIAL = [1, 4, 6, 4, 1];
export function job12(memory, window, { wide = false } = {}) {
  const v = viewOf(window), [sums, counts, out, sumPitch, countPitch, w, h, outPitch] = [0x18, 0x20, 0x28, 0x2c, 0x30, 0x34, 0x38, 0x40].map((o) => v.getUint32(o, true));
  const limit = wide ? 16383 : 4095, up = wide ? 4 : 1, rows = [], columnS = new Float64Array(w + 4), columnN = new Float64Array(w + 4);
  const load = (y) => {
    const s = Float64Array.from(lanes16(memory.read(sums + y * sumPitch, 2 * (w + 4)))), n = Float64Array.from(memory.read(counts + y * countPitch, w + 4));
    if (wide) for (let x = 0; x < w + 4; x++) if (n[x] > 127) { n[x] = 2 * (n[x] - 128); s[x] *= 16; }
    return { s, n };
  };
  for (let y = 0; y < 4; y++) rows.push(load(y));
  for (let y = 0; y < h - 4; y++) {
    rows.push(load(y + 4));
    for (let x = 0; x < w + 4; x++) {
      let s = 0, n = 0;
      for (let k = 0; k < 5; k++) { s += BINOMIAL[k] * rows[k].s[x]; n += BINOMIAL[k] * rows[k].n[x]; }
      columnS[x] = s; columnN[x] = n;
    }
    const row = new Uint16Array(w);
    for (let x = 0; x < w; x++) {
      const s = columnS[x] + columnS[x + 4] + 4 * (columnS[x + 1] + columnS[x + 3]) + 6 * columnS[x + 2], n = columnN[x] + columnN[x + 4] + 4 * (columnN[x + 1] + columnN[x + 3]) + 6 * columnN[x + 2];
      // (the quotient is 16 bits with a sign when it is cut: P12:0x12a0)
      row[x] = n ? Math.max(0, Math.min(limit, Math.floor(up * s / n) << 16 >> 16)) : 0;
    }
    memory.write(out + y * outPitch, bytesOf(row));
    rows.shift();
  }
}

// ---- job 14: R, G and B at the file's size as one Bayer frame, each pixel its own colour between four places, in 1/16 (setter
// 0x504279d8, E146 0x504238d7, whose window has a word more and other places). wide: the planes are 16-bit words
// of 14 bits, and the frame has 12 or, by the last word, 14
export function job14(memory, window, { wide = false } = {}) {
  const v = viewOf(window), u = (o) => v.getUint32(o, true), i32 = (o) => v.getInt32(o, true), base = wide ? 0x28 : 0x1c;
  const planes = [0, 4, 8].map((o) => u(base + o)), [out, pitch, sourceRows, outPitch, w, h, sx, sy] = [12, 16, 20, 24, 28, 32, 36, 40].map((o) => u(base + o)), x0 = i32(base + 44), y0 = i32(base + 48);
  const deep = wide && u(0x64) !== 0, mode = deep ? 3 : 4, shift = wide && !deep ? 10 : 8, size = rowBytes(mode, w), line = new Uint16Array(size / GROUP * PACKING[mode].per), cache = new Map();
  // (the program starts from the source's first three rows, P14:0x1480..0x1980)
  if (x0 < 0 || y0 < 0 || y0 >= 65536 || size > outPitch) throw new JobRefused(`job 14: a start of ${x0}, ${y0}, or a pitch of ${outPitch}`);
  const last = Math.floor((x0 + (w - 1) * sx) / 65536) + 2, bytes = wide ? 2 * last : rowBytes(4, last);
  const at = new Int32Array(w), part = new Uint8Array(w);
  for (let x = 0; x < w; x++) { const X = x0 + x * sx; at[x] = Math.floor(X / 65536); part[x] = Math.floor(X / 4096) & 15; }
  const row = (p, y) => {
    const key = p * 2 ** 20 + y;
    let r = cache.get(key);
    if (!r) {
      if (y >= sourceRows) throw new JobRefused(`job 14: the source's row ${y} of ${sourceRows}`);
      const b = memory.read(planes[p] + y * pitch, bytes);
      if (wide) r = lanes16(b).slice(); else { r = new Uint16Array(bytes / GROUP * PACKING[4].per); unpack(4, b, r); }
      if (cache.size > 7) cache.delete(cache.keys().next().value);
      cache.set(key, r);
    }
    return r;
  };
  for (let y = 0; y < h; y++) {
    const Y = y0 + y * sy, b = Math.floor(Y / 65536), fy = Math.floor(Y / 4096) & 15;
    line.fill(0);
    for (const odd of [0, 1]) {
      const p = (y & 1) + odd, r0 = row(p, b), r1 = row(p, b + 1);
      for (let x = odd; x < w; x += 2) {
        const a = at[x], fx = part[x];
        line[x] = (r0[a] * (16 - fx) + r0[a + 1] * fx) * (16 - fy) + (r1[a] * (16 - fx) + r1[a + 1] * fx) * fy >> shift;
      }
    }
    const o = new Uint8Array(outPitch);                       // (the program writes 0 to the pitch's end)
    pack(mode, line, o.subarray(0, size));
    memory.write(out + y * outPitch, o);
  }
}
