// The C3D vector core's model (src/dev/c3d.mjs S-SMAPHF, src/dev/c3dcore.mjs; docs/c3d-spec.md) on a bare machine,
// with command lists made here: the list format, a paint fill, a stroke, an image through its matrix, partly covered
// and partly transparent pixels, the path queries, the fill, the copy with its rows turned over, the three interrupts,
// and the refusals: an unknown register, byte mask, value, blend mode, copy flag, path segment and query, each by name.
// Then the machine's own device through its registers (c3dBoardUnits, per model): what is at 0x9c200000 on E137, E144,
// E148 and E143, the interrupts' lines, a machine snapshot restored twice at each stage of a frame, the stop after a
// refusal. No list, table or image of a camera is in here, and no firmware runs in those two.
// Then a play session (c3dSession, E137, E144, E148; the model's .BIN is needed, for the drawing's pictures): --c3d
// model (src/lab/c3dnative.mjs), Color Creator opened by the camera's keys and drawn by the firmware's own tasks and
// library on the model, in the frame the display shows, over the live view and over none. Controls, each of which must
// lose what the check looks for: the drawing's tasks not started, its pictures not read, and the default session. And what
// the option refuses, on another body (E143) that alone.
//   [OM_EMU_MODEL=E137] node emu/test/test_c3dcore.mjs [--default | --session | --again | --repeat] [--frames DIR]
//   (--default: a default session with the menu, playback, a picture and the mode dial, which writes nothing to the model)
import { createMachine } from '../src/machine.mjs';
import { BUS, ld32, st32 } from '../src/core/mem.mjs';
import { BOARD, boardKnows } from '../src/fw/board.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { Player } from '../src/lab/player.mjs';
import { PLAYER_PARSER } from '../scenarios/session_replay.mjs';
import { C3d, RUN_NS } from '../src/dev/c3d.mjs';
import { hex8 as h8 } from '../src/util/hex.mjs';
import { Core, f24, wordOf24, wordOf, texelAt } from '../src/dev/c3dcore.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
// a board of its own, at an address no board has a device at
const CFG = { base: 0x94000000, clock: 0x94004000, irqs: { vg: 159, copy: 160, fill: 161 }, level: 5 };
const MEM = 0xA1000000, LIST0 = MEM, LIST1 = MEM + 0x4000, SEGS = MEM + 0x8000, COORDS = MEM + 0x8100, RESULT = MEM + 0x8200, WORK = MEM + 0x8800, IMAGE = MEM + 0x9000, SURFACE = MEM + 0x10000, TARGET = MEM + 0x20000, SHEET = MEM + 0x100000;
const N = 16;                                        // the surface is N x N pixels
const ONE = 0x3f800000;

// ---- lists
const w = (id, mask, ...v) => [(id << 16 | mask << 12 | v.length - 1 << 3 | 4) >>> 0, ...v];                // one register, repeated
const inc = (id, mask, ...v) => [(id << 16 | mask << 12 | v.length - 1 << 3 | 6) >>> 0, ...v];              // registers from id on
const matrix = (a, b, c, d, e, f) => inc(0x041, 15, ...[a, b, 0, c, d, 0, e, f, 1].map(wordOf));
const pad = (l) => (l.length & 1 ? [...l, 0] : l);
const size = (n) => (n << 16 | n) >>> 0;
const cover = (k = 0) => [k ? 0xe0008000 : 0xe0000000, 0, 0x10, size(4 * N), 0];
const strokeCover = (k = 0) => [k ? 0xe0008000 : 0xe0000000, WORK, 0x00f00010, size(4 * N), 0];
const bank = (tag) => 1 - (tag & 1);                 // the buffer's bit 15 turns over from draw to draw
// a rectangle in the list itself, w x h from 0, 0
const packet = (rw, rh) => [9, 0x07090702, 0, 0x22, 0, 0, rw, rh, -rw >>> 0];
const rect = (rw, rh, tag, m = [1, 0, 0, 1, 0, 0], k = bank(tag)) => [...w(0x003, 15, 5), ...w(0x005, 15, 0x80000005), ...w(0x05e, 15, ONE), ...w(0x05f, 15, 0),
  ...w(0x063, 15, 5), ...w(0x040, 15, size(4 * N)), ...matrix(...m), ...w(0x065, 3, 0x2100), ...w(0x065, 4, 0), ...w(0x066, 15, 0x6004),
  ...inc(0x080, 15, ...cover(k)), ...w(0x006, 15, 1), ...packet(rw, rh), ...w(0x085, 15, tag)];
const inMemory = (nseg, ncoord) => [...w(0x002, 15, SEGS), ...w(0x004, 15, COORDS), ...w(0x003, 15, 0x10000000 | nseg), ...w(0x005, 15, (0xd0000000 | ncoord) >>> 0),
  ...w(0x05e, 15, ONE), ...w(0x05f, 15, 0), ...w(0x063, 15, nseg)];
const line = (half, tag, nseg, ncoord, m = [1, 0, 0, 1, 0, 0]) => [...inMemory(nseg, ncoord), ...w(0x040, 15, size(4 * N)), ...matrix(...m),
  ...inc(0x05a, 15, 0, 0, wordOf(half), wordOf(half * Math.sqrt(15))), ...w(0x065, 3, 0x2000), ...w(0x065, 4, 0), ...w(0x066, 15, 0x6004), ...inc(0x080, 15, ...strokeCover(bank(tag))), ...w(0x006, 15, 1), ...w(0x085, 15, tag)];
const query = (op, at, nseg, ncoord) => [...inMemory(nseg, ncoord), ...w(0x040, 15, 0x01000100), ...matrix(1, 0, 0, 1, 0, 0), ...inc(0x04a, 15, wordOf(at), wordOf(op === 1 ? 1e4 : 1e6)),
  ...inc(0x05a, 15, 1, wordOf(at), 0x3d4ccccd, 0x3efeb77f),
  ...w(0x065, 3, op), ...w(0x065, 4, 0x200000), ...w(0x066, 15, 0x6004), ...w(0x06c, 15, 0xffffffff), ...w(0x086, 15, 0x05000000), ...w(0x087, 15, 0), ...w(0x080, 15, RESULT), ...w(0x081, 15, 0), ...w(0x082, 15, 0x100), ...w(0x083, 15, 0x80100), ...w(0x084, 15, 0),
  ...w(0x006, 15, 1), ...w(0x06a, 1, 1), ...w(0x008, 1, 1)];
const target = [...w(0x1a3, 15, size(N)), ...w(0x1a4, 15, SURFACE), ...w(0x11c, 15, N << 16), ...w(0x140, 8, 0), ...w(0x140, 4, 0x210000), ...w(0x1a0, 8, 0), ...w(0x1a0, 2, 0),
  ...w(0x1a0, 4, 0x10000), ...w(0x1a2, 1, 0), ...w(0x1a5, 1, 1), ...w(0x1a7, 11, 0x101), ...w(0x1a7, 4, 0), ...w(0x100, 1, 0), ...w(0x186, 15, 0x07000000), ...w(0x186, 3, 0x100), ...w(0x1b0, 1, 11),
  ...w(0x143, 1, 6), ...w(0x147, 1, 1), ...w(0x14d, 15, 0), ...w(0x14e, 14, 0x1b0000), ...w(0x156, 14, 0x1b0000), ...w(0x157, 1, 1), ...w(0x184, 2, 0), ...w(0x184, 4, 0), ...w(0x184, 8, 0), ...w(0x187, 15, 0), ...w(0x188, 15, ...Array(256).fill(0)), ...w(0x190, 1, 0), ...w(0x1a1, 1, 0), ...w(0x1aa, 1, 0), ...w(0x1b3, 1, 0),
  ...w(0x1c0, 1, 0), ...w(0x1d2, 1, 15)];
const shade = (tag, kind = 0x01000002, k = bank(tag)) => [...inc(0x0a0, 15, ...(kind === 0x01040102 ? strokeCover : cover)(k), kind), ...w(0x0a6, 15, tag), ...w(0x1a6, 1, 1)];
const paint = (abgr) => [...w(0x140, 1, 0), ...w(0x140, 2, 0), ...w(0x115, 1, 0), ...w(0x115, 12, 0), ...w(0x184, 1, 8), ...w(0x185, 15, abgr)];
const image = (n, tx, ty, s = 1, high = n) => [...w(0x140, 1, 2), ...w(0x140, 2, 0), ...w(0x115, 1, 0), ...w(0x115, 8, 0x01000000), ...w(0x115, 12, 0x01000000), ...w(0x184, 1, 2), ...w(0x155, 15, IMAGE), ...w(0x152, 15, (n << 16 | high) >>> 0), ...w(0x158, 15, (n << 16 | high) >>> 0),
  ...w(0x153, 1, 6), ...w(0x156, 7, 0x1b0000), ...inc(0x10c, 7, ...[s / n, 0, tx / n, 0, s / high, ty / high, 0, 0, 1].map(wordOf24))];
const end = w(0x008, 1, 1), first = w(0x085, 15, 0xffff);
// `list` with the value of the first write of register id with the mask replaced, or its header's id or mask
const edit = (list, id, mask, to) => {
  const out = [...list], i = out.findIndex((x) => x >>> 16 === id && (x >>> 12 & 15) === mask && (x & 4));
  if (i < 0) throw new Error(`no write of 0x${id.toString(16)}`);
  if ('value' in to) out[i + 1] = to.value;
  if ('id' in to) out[i] = (out[i] & 0xffff | to.id << 16) >>> 0;
  if ('mask' in to) out[i] = (out[i] & ~0xf000 | to.mask << 12) >>> 0;
  return out;
};

// `list` without its write number k of register id with the mask, one word long; and with two such writes exchanged
const isWrite = (id, mask) => (x) => x >>> 16 === id && (x >>> 12 & 15) === mask && (x & 0xfff) === 4;
const places = (list, id, mask) => list.flatMap((x, i) => (isWrite(id, mask)(x) ? [i] : []));
const without = (list, id, mask) => { const [i] = places(list, id, mask); if (i === undefined) throw new Error(`no write of 0x${id.toString(16)}`); return [...list.slice(0, i), ...list.slice(i + 2)]; };
const exchanged = (list, id, a, b) => { const out = [...list], [i] = places(list, id, a), [j] = places(list, id, b); [out[i], out[i + 1], out[j], out[j + 1]] = [out[j], out[j + 1], out[i], out[i + 1]]; return out; };

// a stroke's list as a fill's of the same path
const asFill = (l) => [...first, ...edit(l, 0x065, 3, { value: 0x2100 })].map((v) => (v === WORK ? 0 : v === 0x00f00010 ? 0x10 : v));

export function c3dUnits() {
  const t = tester(), { ok } = t;
  const own = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  ok((own.devices.c3d !== undefined) === boardKnows('c3d'), 'the machine has the core exactly on a board that gives c3d');
  if (own.devices.c3d) ok(own.devices.c3d.cfg === BOARD.c3d, 'the machine\'s core has the board\'s addresses');

  // a core of its own beside the machine's devices, driven by its register functions; make() gives it back empty
  const { clock, bus } = own.devices, errors = [], lines = {};
  const c = new C3d({ stderr: (e) => errors.push(e) }, clock, { drive: () => {}, setLine: (q, on) => { lines[q] = on; } }, bus, CFG);
  const make = () => {
    if (c.busy()) clock.advance(clock.t + RUN_NS, false);
    errors.length = 0;
    c.regs.clear(); c.clockRegs.clear(); c.core = new Core(c.core.mem); c.refused = null; c.counts = { lists: 0, ends: 0, copies: 0, fills: 0 };
    for (const u of Object.keys(c.line)) c.set(u, false);
    return { c, errors, lines, bus, clock };
  };
  const put = (bus, a, words) => { const b = new Uint8Array(4 * words.length), dv = new DataView(b.buffer); words.forEach((x, i) => dv.setUint32(4 * i, x >>> 0, true)); bus.write(a, b); };
  const get = (bus, a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
  const kick = (x, l0, l1) => {
    const { c, bus } = x;
    c.write(0x1214, 0x100ffff, 4, false); c.write(0x1298, 0, 4, false);
    for (const [l, at, r] of [[l0, LIST0, 0x10d0], [l1, LIST1, 0x10e0]]) {
      if (!l) continue;
      put(bus, at, pad(l)); c.write(r + 4, at, 4, false); c.write(r + 12, pad(l).length / 2, 4, false); c.write(r, 1, 4, false);
    }
  };
  const finish = (x) => { x.clock.advance(x.clock.t + RUN_NS, false); x.c.write(0x1020, 0, 4, false); };
  const clear = (x) => x.bus.write(SURFACE, new Uint8Array(4 * N * N));
  const px = (x, X, Y, a = SURFACE) => [...get(x.bus, a + 4 * (Y * N + X), 4)].join(' ');       // A B G R
  const count = (x) => { const s = get(x.bus, SURFACE, 4 * N * N); let n = 0; for (let i = 0; i < s.length; i += 4) if (s[i]) n++; return n; };
  const path = (x, segs, coords) => { x.bus.write(SEGS, new Uint8Array(segs)); put(x.bus, COORDS, coords.map(wordOf)); };
  // the refusal's text of a kick or a write, '' when it is taken
  const refusal = (x, fn) => { x.errors.length = 0; try { fn(); return ''; } catch (e) { if (e !== BUS) throw e; return x.errors.join(''); } };
  const says = (x, fn, ...parts) => { const s = refusal(x, fn); return s !== '' && parts.every((p) => s.includes(p)); };

  // the texture matrix's numbers
  ok(f24(0x3f0000) === 1 && f24(0x360000) === 1 / 512 && f24(0) === 0 && f24(0xbe8000) === -0.75, 'float24: 1, 1/512, 0, -0.75');
  ok([1, -1, 0.5, 1 / 512, 3.25, -0.0078125].every((v) => f24(wordOf24(v)) === v), 'float24 back and forth');
  // the tiles: 8 x 8 texels in Morton order, x the lower bit, the tiles in rows
  ok(texelAt(16, 1, 0) === 4 && texelAt(16, 0, 1) === 8 && texelAt(16, 7, 7) === 252 && texelAt(16, 8, 0) === 256 && texelAt(16, 0, 8) === 512, 'the image\'s texel addresses');

  // a paint fill: whole pixels, the colour's bytes A, B, G, R in memory
  let x = make();
  clear(x);
  kick(x, [...first, ...rect(4, 2, 0x10001, [1, 0, 0, 1, 3, 5])], [...target, ...paint(0xff112233), ...shade(0x10001), ...end]);
  ok(px(x, 3, 5) === '255 17 34 51' && px(x, 6, 6) === '255 17 34 51' && count(x) === 8, `a 4 x 2 fill at 3, 5: ${px(x, 3, 5)}, ${count(x)} pixels`);
  ok(x.c.read(0x58, 4, false) === 0x04000000 && x.lines[159] === false, 'the work runs: status bit 26, IRQ 159 low');
  const t0 = x.clock.t;
  x.clock.advance(t0 + RUN_NS - 1, false);
  ok(x.lines[159] === false, 'IRQ 159 still low 1 ns before RUN_NS');
  x.clock.advance(t0 + RUN_NS, false);
  ok(x.lines[159] === true && x.c.read(0x58, 4, false) === 0, 'after RUN_NS IRQ 159 is high, the status 0');
  x.c.write(0x1020, 0, 4, false);
  ok(x.lines[159] === false, '+0x1020 = 0 drops it');

  // the last matrix written wins; half a pixel covered is half the paint's alpha, on nothing and on a colour
  clear(x);
  kick(x, [...first, ...matrix(1, 0, 0, 1, 9, 9), ...rect(4, 2, 0x10001, [1, 0, 0, 1, 3.5, 5])], [...target, ...paint(0xffffffff), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 3, 5) === '128 255 255 255' && px(x, 4, 5) === '255 255 255 255' && px(x, 7, 5) === '128 255 255 255' && count(x) === 10, `half-covered ends: ${px(x, 3, 5)}, ${count(x)} pixels`);
  clear(x);
  kick(x, [...first, ...rect(N, N, 0x10001), ...rect(4, 2, 0x10002, [1, 0, 0, 1, 3.5, 5])],
    [...target, ...paint(0xff000000), ...shade(0x10001), ...paint(0xffffffff), ...shade(0x10002), ...end]); finish(x);
  ok(px(x, 3, 5) === '255 128 128 128' && px(x, 5, 5) === '255 255 255 255' && px(x, 0, 0) === '255 0 0 0', `half white on black: ${px(x, 3, 5)}`);
  clear(x);
  kick(x, [...first, ...rect(2, 2, 0x10001)], [...target, ...paint(0x800000ff), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 1, 1) === '128 0 0 255', `a paint of half alpha on nothing keeps its colour: ${px(x, 1, 1)}`);

  // an image: identity, bottom-up tiles, a transparent texel, and halfway between two texels
  const img = new Uint8Array(4 * 16 * 16);
  const texel = (X, Y, a, b, g, r) => img.set([a, b, g, r], texelAt(16, X, Y));
  texel(0, 0, 255, 10, 20, 30); texel(1, 0, 255, 50, 60, 70); texel(0, 1, 255, 1, 2, 3); texel(9, 0, 128, 200, 100, 0);
  x.bus.write(IMAGE, img); clear(x);
  kick(x, [...first, ...rect(N, N, 0x10001)], [...target, ...image(16, 0, 0), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 0, 0) === '255 10 20 30' && px(x, 1, 0) === '255 50 60 70' && px(x, 0, 1) === '255 1 2 3' && px(x, 9, 0) === '128 200 100 0' && count(x) === 4, `an image texel for pixel: ${px(x, 1, 0)}, ${px(x, 9, 0)}`);
  clear(x);
  kick(x, [...first, ...rect(1, 1, 0x10001)], [...target, ...image(16, 0.5, 0), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 0, 0) === '255 30 40 50', `halfway between two texels: ${px(x, 0, 0)}`);
  clear(x);
  kick(x, [...first, ...rect(1, 1, 0x10001, [1, 0, 0, 1, 2, 2])], [...target, ...image(16, -2, -2), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 2, 2) === '255 10 20 30' && count(x) === 1, 'the matrix acts on the surface\'s pixels');

  // an image that is not square: its size's high half is the width, so its second row of tiles starts one tile on
  const tall = new Uint8Array(4 * 8 * 16);
  tall.set([255, 9, 8, 7], 4 * 64); tall.set([255, 6, 5, 4], 4);
  x.bus.write(IMAGE, tall); clear(x);
  kick(x, [...first, ...rect(8, 16, 0x10001)], [...target, ...image(8, 0, 0, 1, 16), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 0, 8) === '255 9 8 7' && px(x, 1, 0) === '255 6 5 4' && count(x) === 2, `an image of 8 x 16: ${px(x, 0, 8)}, ${count(x)} pixels`);

  // a sheet of 256 x 768, its tiles in rows of 32: texel 5, 760 is in tile 0 of tile row 95, at 5 + 0 rows, Morton 17;
  // texel 255, 767 is the last of all; the offsets are worked out here, not by the model
  x.bus.write(SHEET, new Uint8Array(4 * 256 * 768));
  x.bus.write(SHEET + 4 * (95 * 32 * 64 + 17), new Uint8Array([255, 1, 2, 3])); x.bus.write(SHEET + 256 * 768 * 4 - 4, new Uint8Array([128, 4, 5, 6]));
  clear(x);
  const sheet = (tx, ty) => { const l = image(256, tx, ty, 1, 768); l[l.findIndex((v) => v >>> 16 === 0x155) + 1] = SHEET; return l; };
  kick(x, [...first, ...rect(8, 8, 0x10001), ...rect(8, 8, 0x10002, [1, 0, 0, 1, 8, 8])], [...target, ...sheet(0, 760), ...shade(0x10001), ...sheet(240, 752), ...shade(0x10002), ...end]); finish(x);
  // 1 / 768 is not exact in 16 fraction bits: up to one level of alpha moves to the next row
  const strong = get(x.bus, SURFACE, 4 * N * N).filter((v, i) => i % 4 === 0 && v > 1).length;
  ok(['255 1 2 3', '254 1 2 3'].includes(px(x, 5, 0)) && px(x, 15, 15) === '128 4 5 6' && strong === 2, `a sheet of 256 x 768 near its last rows: ${px(x, 5, 0)}, ${px(x, 15, 15)}, ${strong} pixels`);
  // halfway between an opaque and a clear texel: half the alpha, the opaque one's colour
  texel(0, 0, 255, 10, 20, 30); texel(1, 0, 0, 200, 200, 200); x.bus.write(IMAGE, img); clear(x);
  kick(x, [...first, ...rect(1, 1, 0x10001)], [...target, ...image(16, 0.5, 0), ...shade(0x10001), ...end]); finish(x);
  ok(px(x, 0, 0) === '128 10 20 30', `halfway to a clear texel: ${px(x, 0, 0)}`);

  // a stroke: a straight line of width 2 with butt ends, and a circle's ring
  path(x, [2, 4], [2, 8, 10, 8]); clear(x);
  kick(x, [...first, ...line(1, 0x10001, 2, 4)], [...target, ...paint(0xffffffff), ...shade(0x10001, 0x01040102), ...end]); finish(x);
  ok(count(x) === 16 && px(x, 2, 7) === '255 255 255 255' && px(x, 9, 8) === '255 255 255 255' && px(x, 1, 7) === '0 0 0 0', `a line of 8 x 2 pixels: ${count(x)}`);
  // the same line with a point on it a short way from an end, or from both: the same pixels, whichever way it runs
  const lineIs = (pts, half = 1) => {
    path(x, [2, ...Array(pts.length - 1).fill(4)], pts.flat()); clear(x);
    kick(x, [...first, ...line(half, 0x10001, pts.length, 2 * pts.length)], [...target, ...paint(0xffffffff), ...shade(0x10001, 0x01040102), ...end]); finish(x);
    return get(x.bus, SURFACE, 4 * N * N).join();
  };
  for (const [name, a, b] of [['level', [2, 8], [10, 8]], ['upright', [8, 3], [8, 12]], ['at 3 in 4', [3, 3], [11, 9]]]) for (const half of [1, 2.5]) for (const near of [1 / 64, 1 / 32, 1 / 4]) {
    const on = (t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], whole = lineIs([a, b], half);
    ok([[a, on(near), b], [a, on(1 - near), b], [a, on(near), on(1 - near), b], [b, on(near), a]].every((pts) => lineIs(pts, half) === whole), `a ${name} line of half width ${half} with a point ${near} from an end must stay the line it is`);
  }
  ok(lineIs([[2, 8], [2.25, 8], [6, 8]]).split(',').filter((v, i) => i % 4 === 0 && v !== '0').length === 8 && px(x, 1, 7) === '0 0 0 0' && px(x, 1, 8) === '0 0 0 0' && px(x, 6, 8) === '0 0 0 0', 'a short first chord: 4 x 2 pixels, nothing behind the butt ends');
  const K = 5 * 0.5522847498;
  path(x, [2, 12, 12, 12, 12], [-5, 0, -5, K, -K, 5, 0, 5, K, 5, 5, K, 5, 0, 5, -K, K, -5, 0, -5, -K, -5, -5, -K, -5, 0]); clear(x);
  kick(x, [...first, ...line(0.5, 0x10001, 5, 26, [1, 0, 0, 1, 8, 8])], [...target, ...paint(0xffffffff), ...shade(0x10001, 0x01040102), ...end]); finish(x);
  const s = get(x.bus, SURFACE, 4 * N * N);
  let area = 0, sym = true;
  for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) { area += s[4 * (Y * N + X)] / 255; sym &&= s[4 * (Y * N + X)] === s[4 * ((N - 1 - Y) * N + X)] && s[4 * (Y * N + X)] === s[4 * (Y * N + N - 1 - X)]; }
  ok(sym && Math.abs(area - 10 * Math.PI) < 1 && px(x, 8, 8) === '0 0 0 0', `a ring of radius 5, width 1: area ${area.toFixed(2)} of ${(10 * Math.PI).toFixed(2)}, ${sym ? '' : 'not '}symmetric`);

  // three cubics of 120 degrees with handles a little short, as a library may draw a circle: at the middle of the second
  // the curve is at x = (2 x 0.5 + 6 x hx) / 8 of the radius, inside it, and so is the ring's pixel there
  const R6 = 6, hx = 0.5 + 0.625 * Math.sin(Math.PI / 3), hy = Math.sin(Math.PI / 3) - 0.625 * 0.5, mid = R6 * (1 + 6 * hx) / 8;
  const at3 = (a, u, v) => { const c = Math.cos(a), d = Math.sin(a); return [R6 * (u * c - v * d), R6 * (u * d + v * c)]; };
  const arc = (k) => { const a = k * 2 * Math.PI / 3; return [...at3(a, hx, -hy), ...at3(a, hx, hy), ...at3(a, 0.5, Math.sin(Math.PI / 3))]; };
  path(x, [2, 12, 12, 12], [...at3(0, 0.5, -Math.sin(Math.PI / 3)), ...arc(0), ...arc(1), ...arc(2)]); clear(x);
  kick(x, [...first, ...line(0.25, 0x10001, 4, 20, [1, 0, 0, 1, 8, 8])], [...target, ...paint(0xffffffff), ...shade(0x10001, 0x01040102), ...end]); finish(x);
  const seen = [0, 1, 2, 3].map((i) => (x0) => Math.abs(x0 + (i + 0.5) / 4 - 8 - mid) <= 0.25), column = (X) => seen.filter((f) => f(X)).length * 4;
  const alpha = (X) => get(x.bus, SURFACE + 4 * (8 * N + X), 1)[0], ringAt = [12, 13, 14].map(column);
  ok(ringAt.some((v) => v) && [12, 13, 14].every((X, i) => Math.abs(alpha(X) / 255 * 16 - ringAt[i]) <= 2), `a ring of three cubics, at ${mid.toFixed(3)}: ${[12, 13, 14].map(alpha)} for ${ringAt} of 16 samples`);

  // the queries: the length as the list's word minus it, a point and its direction; a byte per halfword
  path(x, [2, 4, 4], [1, 1, 4, 5, 4, 9]);
  const result = (n) => { const b = get(x.bus, RESULT, 8 * n), dv = new DataView(new ArrayBuffer(4)); return Array.from({ length: n }, (_, i) => { for (let k = 0; k < 4; k++) dv.setUint8(k, b[8 * i + 2 * k]); return dv.getFloat32(0, true); }); };
  kick(x, query(1, 10000, 3, 6)); finish(x);
  ok(result(1)[0] === 10000 - 9, `the length query: ${result(1)[0]}`);
  ok([1, 3, 5, 7].every((i) => get(x.bus, RESULT, 8)[i] === 0), 'the result\'s odd bytes are 0');
  kick(x, query(2, 7, 3, 6)); finish(x);
  ok(result(4).join() === '4,7,0,1', `the point 7 along: ${result(4)}`);

  // the fill and the copy
  x.bus.write(SURFACE, new Uint8Array(64).fill(7));
  x.c.write(0x10, SURFACE, 4, false); x.c.write(0x14, SURFACE + 32, 4, false); x.c.write(0x18, 0, 4, false); x.c.write(0x1c, 0x0f100201, 4, false);
  ok(get(x.bus, SURFACE, 64).join('') === '0'.repeat(32) + '7'.repeat(32) && x.lines[161] === false, 'the fill clears up to its end address');
  x.clock.advance(x.clock.t + RUN_NS, false);
  ok(x.lines[161] === true, 'the fill raises IRQ 161'); x.c.write(0x1c, 0, 4, false); ok(x.lines[161] === false, '+0x1c = 0 drops it');
  const rows = new Uint8Array(4 * N * N).map((_, i) => Math.floor(i / (4 * N)));
  x.bus.write(SURFACE, rows);
  const copy = (flag = 1) => { x.c.write(0xc00, SURFACE, 4, false); x.c.write(0xc04, TARGET, 4, false); x.c.write(0xc08, size(N), 4, false); x.c.write(0xc0c, size(N), 4, false); x.c.write(0xc10, flag, 4, false); x.c.write(0xc18, 1, 4, false); };
  copy();
  ok(px(x, 0, 0, TARGET) === '15 15 15 15' && px(x, 3, 15, TARGET) === '0 0 0 0', 'the copy turns the rows over');
  x.clock.advance(x.clock.t + RUN_NS, false);
  ok(x.lines[160] === true && x.lines[159] === false, 'the copy raises IRQ 160 alone'); x.c.write(0xc18, 0, 4, false); ok(x.lines[160] === false, '+0xc18 = 0 drops it');

  // a coverage off the surface draws nothing, and the core is ready for the next frame
  x = make(); clear(x);
  kick(x, [...first, ...rect(2, 2, 0x10001, [1, 0, 0, 1, -40, 0])], [...target, ...paint(0xffffffff), ...shade(0x10001), ...end]); finish(x);
  ok(count(x) === 0 && !x.c.core.open && x.c.core.cover.size === 0, 'a path off the surface draws nothing; the tags are gone with the work');

  // an image, a surface and a query's result that only touch what the work reads are taken
  const placed = (l, id, to) => { const out = [...l], i = out.findIndex((v) => v >>> 16 === id && (v & 4)); out[i + 1] = to; return out; }, S = 4 * N * N;
  const imageAt = (at) => [...target, ...placed(image(16, 0, 0), 0x155, at), ...shade(0x10001), ...end];
  const overSurface = (at) => { x = make(); clear(x); x.bus.write(at, new Uint8Array(S).fill(255)); return refusal(x, () => kick(x, [...first, ...rect(N, N, 0x10001)], imageAt(at))); };
  for (const at of [SURFACE - S, SURFACE + S]) ok(overSurface(at) === '' && count(x) === N * N, `an image beside the surface at ${at.toString(16)} is taken: "${x.errors.join('')}"`);

  // ---- the refusals, each with what it names; a fresh core each time
  const geo = [...first, ...rect(4, 2, 0x10001)], pix = [...target, ...paint(0xffffffff), ...shade(0x10001), ...end];
  const refuses = (what, l0, l1, ...parts) => { x = make(); clear(x); ok(says(x, () => kick(x, l0, l1), ...parts), `${what} must refuse by name: "${x.errors.join('') || 'taken'}"`); };
  x = make(); clear(x); ok(refusal(x, () => kick(x, geo, pix)) === '' && count(x) === 8, 'the lists the refusals are made from are taken');
  refuses('an unknown register', geo, [...w(0x1ff, 15, 1), ...pix], 'register 0x1ff', 'not one the model knows');
  refuses('an unknown register of list 0', [...w(0x030, 15, 1), ...geo], pix, 'list 0', 'register 0x030');
  refuses('an unknown byte mask', geo, edit(pix, 0x1a0, 4, { mask: 5 }), 'register 0x1a0', 'byte mask 0x5');
  for (const v of [0, 0x20000, 0x120000]) refuses('another blend mode', geo, edit(pix, 0x1a0, 4, { value: v }), 'register 0x1a0', 'the blend mode', `0x${v.toString(16).padStart(8, '0')}`);
  refuses('blending off', geo, edit(pix, 0x1a5, 1, { value: 0 }), 'register 0x1a5', 'blending');
  refuses('the colour space conversion', geo, edit(pix, 0x186, 3, { value: 0x101 }), 'register 0x186', 'the colour space conversion');
  refuses('the scissor', geo, edit(pix, 0x100, 1, { value: 1 }), 'register 0x100', 'the scissor');
  refuses('an unexplained constant at another value', edit(geo, 0x066, 15, { value: 0x6005 }), pix, 'register 0x066', 'meaning unknown', '0x00006004 only');
  refuses('a gradient or pattern paint', geo, edit(pix, 0x184, 1, { value: 4 }), 'register 0x184', 'the colour\'s source');
  refuses('a cap', edit(geo, 0x065, 4, { value: 0x10000 }), pix, 'register 0x065', 'caps and joins');
  refuses('an image of broken tiles', geo, [...target, ...image(12, 0, 0), ...shade(0x10001), ...end], 'not whole tiles');
  refuses('a tag no path has', geo, edit(pix, 0x0a6, 15, { value: 0x10002 }), 'the tag 0x00010002');
  refuses('a register never written', geo, pix.slice(2), 'register 0x1a3', 'before the list wrote it');
  refuses('a coverage buffer that differs', geo, edit(pix, 0x0a0, 15, { value: 0xe0008000 }), 'the coverage buffer\'s words differ');
  refuses('a list cut short', geo, [...pix.slice(0, -2), 0x00081024, 1], 'pass the list\'s end');
  refuses('a word that is no header', geo, [0x12345671, 0], 'not a register header');
  const cutTail = (l) => l.slice(0, -2);
  refuses('a pixel list alone', null, end, 'no geometry list before it');
  refuses('a pixel list with no end', geo, cutTail(pix), 'a pixel list with no end');
  refuses('a pixel list that leaves a tag', [...geo, ...rect(1, 1, 0x10002)], pix, '1 draws for 2 tags');
  refuses('an end in a geometry list', [...geo, ...end], null, 'an end in a geometry list');
  refuses('a list with no work', end, null, 'neither a geometry list nor a query');
  refuses('a geometry list with no draw', first, null, 'no draw');
  refuses('a draw with no tag', cutTail(geo), null, 'no tag after it');
  refuses('a tag twice', [...geo, ...rect(1, 1, 0x10001, undefined, 1)], null, 'the tag 0x00010001, not the next one');
  for (const [what, l] of [['a register', w(0x066, 15, 0x6004)], ['two registers', [...w(0x066, 15, 0x6004), ...w(0x063, 15, 5)]], ['another reset', first]]) refuses(`${what} before the tags' reset`, [...l, ...geo], null, 'the tags\' reset after the list\'s start');
  refuses('the tags\' reset twice', [...geo, ...first], null, 'the tags\' reset');
  refuses('a draw before the tags\' reset', geo.slice(2), null, 'before the tags\' reset');
  refuses('a stroke\'s word for a fill', geo, [...target, ...paint(0xffffffff), ...inc(0x0a0, 15, ...cover(), 0x01040102), ...w(0x0a6, 15, 0x10001), ...w(0x1a6, 1, 1), ...end], 'for the coverage of a fill');
  refuses('a draw twice', geo, [...pix.slice(0, -2), ...w(0x1a6, 1, 1), ...end], 'not the next one');
  x = make(); clear(x); kick(x, geo, null);
  ok(says(x, () => kick(x, geo, null), 'waits for its pixel list'), 'a second geometry list before the first one\'s pixels refuses');
  x = make(); clear(x); kick(x, geo, pix); finish(x);
  ok(says(x, () => kick(x, null, pix), 'no geometry list before it'), 'a pixel list again after its work is done refuses');
  x = make(); clear(x); kick(x, geo, pix);
  ok(says(x, () => x.c.write(0x10d0, 1, 4, false), 'a start while the vg work runs'), 'a second start while the work runs refuses');
  // a set-up of several writes with one left out, and one that ends at another value because its writes came turned round
  const none = (l0, l1, ...parts) => { refuses(`the set-up with ${parts.join(' ')}`, l0, l1, ...parts); ok(count(x) === 0, `nothing is drawn: ${parts.join(' ')}`); };
  none(geo, without(pix, 0x186, 3), 'register 0x186', '0x07000000: known at 0x07000100 only');
  none(geo, exchanged(pix, 0x186, 15, 3), 'register 0x186', '0x07000000: known at 0x07000100 only');
  none(geo, without(pix, 0x186, 15), 'register 0x186', 'before the list wrote it');
  const pixImage = [...target, ...image(16, 0, 0), ...shade(0x10001), ...end];
  for (const [id, mask] of [[0x100, 1], [0x115, 1], [0x115, 12], [0x11c, 15], [0x140, 1], [0x140, 2], [0x140, 8], [0x147, 1], [0x14d, 15], [0x14e, 14], [0x156, 14], [0x157, 1], [0x184, 2], [0x184, 4], [0x184, 8], [0x187, 15], [0x190, 1], [0x1a0, 2], [0x1a0, 4], [0x1a0, 8], [0x1a1, 1], [0x1a2, 1],
    [0x1a5, 1], [0x1a7, 4], [0x1a7, 11], [0x1aa, 1], [0x1b0, 1], [0x1b3, 1], [0x1c0, 1], [0x1d2, 1]]) none(geo, without(pix, id, mask), `register 0x${id.toString(16)}`);
  for (const [id, mask] of [[0x115, 1], [0x140, 4], [0x143, 1], [0x153, 1], [0x156, 7], [0x156, 14], [0x157, 1], [0x158, 15]]) none(geo, without(pixImage, id, mask), `register 0x${id.toString(16)}`);
  // a colour drawn before any image needs neither 0x143 nor byte 2 of 0x140, as in the firmware's lists; an image after it does
  const plain = without(without(pix, 0x140, 4), 0x143, 1), two = [...geo, ...rect(4, 2, 0x10002, [1, 0, 0, 1, 8, 8])];
  x = make(); clear(x); ok(refusal(x, () => kick(x, geo, plain)) === '' && count(x) === 8 && px(x, 0, 0) === '255 255 255 255', `a colour with no image before it: ${count(x)} pixels, "${x.errors.join('')}"`);
  x.bus.write(IMAGE, new Uint8Array(4 * 16 * 16).fill(255));
  const imageAfter = (l) => [...plain.slice(0, -2), ...l, ...image(16, 0, 0), ...shade(0x10002), ...end], pattern = [...w(0x140, 4, 0x210000), ...w(0x143, 1, 6)];
  x = make(); clear(x); ok(refusal(x, () => kick(x, two, imageAfter(pattern))) === '' && count(x) === 16, `a colour, then an image: ${count(x)} pixels, "${x.errors.join('')}"`);
  refuses('an image after a colour with no 0x140 byte 2', two, imageAfter(pattern.slice(2)), 'register 0x140', 'before the list wrote it');
  refuses('an image after a colour with no 0x143', two, imageAfter(pattern.slice(0, 2)), 'register 0x143', 'before the list wrote it');
  // the same after a whole frame on the core: nothing an earlier list wrote counts
  const later = (what, lists, l0, l1, ...parts) => {
    x = make(); clear(x); for (const [a, b] of lists) { kick(x, a, b); finish(x); } clear(x); x.bus.write(RESULT, new Uint8Array(64).fill(0xa5));
    ok(says(x, () => kick(x, l0, l1), ...parts) && count(x) === 0 && get(x.bus, RESULT, 64).every((v) => v === 0xa5), `after whole lists, ${what} must refuse by name: "${x.errors.join('') || 'taken'}"`);
  };
  const name = (id) => `register 0x${id.toString(16).padStart(3, '0')}`, missing = 'before the list wrote it';
  for (const [id, mask] of [[0x100, 1], [0x115, 1], [0x11c, 15], [0x140, 2], [0x147, 1], [0x14d, 15], [0x184, 2], [0x186, 15], [0x187, 15], [0x1a0, 4], [0x1a3, 15], [0x1a4, 15], [0x1a7, 4], [0x1d2, 1], [0x185, 15]]) later(`a draw without ${name(id)}`, [[geo, pix]], geo, without(pix, id, mask), id === 0x11c ? 'register 0x11c' : name(id));
  for (const [id, mask] of [[0x140, 4], [0x143, 1], [0x153, 1], [0x155, 15], [0x156, 7], [0x157, 1]]) later(`an image draw without ${name(id)}`, [[geo, pixImage]], geo, without(pixImage, id, mask), name(id), missing);
  later('a draw with half of 0x186', [[geo, pix]], geo, without(pix, 0x186, 3), 'register 0x186', '0x07000000: known at 0x07000100 only');
  later('a fill without its size', [[geo, pix]], without(geo, 0x040, 15), null, name(0x040), missing);
  path(x, [2, 4], [2, 8, 10, 8]);
  const strokeGeo = [...first, ...line(1, 0x10001, 2, 4)], strokeOf = [...target, ...paint(0xffffffff), ...shade(0x10001, 0x01040102), ...end], ask = query(1, 10000, 2, 4);
  for (const [id, mask] of [[0x002, 15], [0x063, 15], [0x065, 4], [0x066, 15]]) later(`a stroke without ${name(id)}`, [[ask, null], [strokeGeo, strokeOf]], without(strokeGeo, id, mask), null, name(id), missing);
  for (const [id, mask] of [[0x004, 15], [0x066, 15], [0x06c, 15], [0x080, 15], [0x086, 15], [0x087, 15]]) later(`a query without ${name(id)}`, [[strokeGeo, strokeOf], [ask, null]], without(ask, id, mask), null, name(id), missing);
  x = make(); clear(x); kick(x, ask, null); finish(x); kick(x, strokeGeo, strokeOf); finish(x); kick(x, ask, null); finish(x); clear(x); kick(x, geo, pix); finish(x); ok(count(x) === 8, 'whole lists of each kind, one after another, are taken');
  none(geo, pix.filter((v, i, l) => { const k = l.findIndex((u) => u >>> 16 === 0x188); return i < k || i > k + 256; }), 'register 0x188');
  // sizes, places and numbers, all before anything is drawn
  refuses('a surface that is not all memory', geo, edit(pix, 0x1a4, 15, { value: 0xffffff00 }), 'the surface', 'not whole words of memory');
  refuses('an empty draw on no surface', [...first, ...rect(2, 2, 0x10001, [1, 0, 0, 1, -40, 0])], edit(pix, 0x1a4, 15, { value: 0x10 }), 'the surface');
  refuses('a surface off a word', geo, edit(pix, 0x1a4, 15, { value: SURFACE + 2 }), 'the surface');
  refuses('a coverage too large', edit(geo, 0x040, 15, { value: size(65532) }), null, 'above 2048');
  refuses('an image too large', geo, [...target, ...image(2048, 0, 0), ...shade(0x10001), ...end], 'above 1024');
  refuses('a colour table of another length', geo, [...w(0x188, 15, 1, 2, 3), ...pix], '3 words of the colour table');
  // a write from a register below the table that reaches it, one word or many
  refuses('a colour table reached from the register before it', geo, [...inc(0x187, 15, 0, 0xabcdef01), ...pix], '2 words of the colour table');
  refuses('a colour table run over', geo, [...inc(0x180, 15, ...Array(300).fill(0)), ...pix], '300 words of the colour table');
  x = make(); clear(x); ok(refusal(x, () => kick(x, geo, [...w(0x188, 15, ...Array(256).fill(0xabcdef01)), ...pix])) === '' && px(x, 0, 0) === '255 255 255 255' && count(x) === 8, 'the colour table in its one write is taken and changes nothing');
  // the coverage buffer's bit 15 turns over within a list, from either value
  x = make(); clear(x); ok(refusal(x, () => kick(x, [...first, ...rect(4, 2, 0x10001, undefined, 1), ...rect(1, 1, 0x10002, undefined, 0)], [...target, ...paint(0xffffffff), ...shade(0x10001, undefined, 1), ...shade(0x10002, undefined, 0), ...end])) === '' && count(x) === 8, 'two draws whose buffer starts at the other value are taken');
  for (const k of [0, 1]) refuses(`the same coverage buffer twice (${k})`, [...first, ...rect(1, 1, 0x10001, undefined, k), ...rect(1, 1, 0x10002, undefined, k)], null, 'word 0', 'twice in a row');
  refuses('segments past the packet\'s count', geo.map((v, i, l) => (l[i - 1] === 0x07090702 ? 0x200 : v)), null, 'for its last 1 segments');
  path(x, [2, 4], [2, 8, 10, 8]);
  refuses('a stroke\'s work address that is no memory', [...first, ...line(1, 0x10001, 2, 4)].map((v) => (v === WORK ? 0x40 : v)), null, 'word 1', 'not memory');
  refuses('an infinite miter limit', [...first, ...line(1, 0x10001, 2, 4)].map((v) => (v === wordOf(Math.sqrt(15)) ? 0x7f800000 : v)), null, 'register 0x05d', '0x7f800000');
  refuses('more coordinates than the segments can take', [...first, ...line(1, 0x10001, 2, 60000)], null, '2 segments and 60000 coordinates');
  // too much work, counted before it is done: half a width of 512 on 512 x 512 pixels, first against the chords of six
  // short cubics and a long leg, then little enough in one draw but not in nine
  const large = (l) => l.map((v) => (v === size(4 * N) ? size(2048) : v)), row = Array.from({ length: 6 }, (_, i) => [1, 2, 3].flatMap((j) => [i + j / 3 - 8, 256])).flat();
  path(x, [2, 12, 12, 12, 12, 12, 12, 4], [-8, 256, ...row, 520, 256]);
  const t1 = performance.now();
  refuses('a wide stroke of many chords', large([...first, ...line(512, 0x10001, 8, 40)]), null, `a list of ${16 * 512 * 512 * (1 + 6 * 128 + 1)} steps of work`, 'above 67108864');
  ok(performance.now() - t1 < 1000 && x.c.core.paths === 0, 'it refuses before the samples are taken');
  path(x, [2, 4], [0, 256, 512, 256]);
  const wide = large([...first, ...Array.from({ length: 9 }, (_, i) => line(512, 0x10001 + i, 2, 4)).flat()]);
  refuses('too much work over many draws', wide, null, `a list of ${9 * 2 ** 23} steps of work`);
  ok(x.c.core.paths === 8, `the draws before it were made: ${x.c.core.paths}`);
  path(x, [2, 4], [2, 8, 10, 8]);
  for (const [what, m] of [['far away', [1, 0, 0, 1, 0, 2 ** 54]], ['at infinity', [1, 0, 0, 1, 0, Infinity]], ['at no number', [1, 0, 0, 1, NaN, 0]]]) refuses(`a stroke ${what}`, [...first, ...line(1, 0x10001, 2, 4, m)], null, 'not a number up to');
  for (const half of [Infinity, 1e9, 0, -1]) refuses(`a stroke of half width ${half}`, [...first, ...line(half, 0x10001, 2, 4)], null, half > 0 && half < Infinity ? 'half width' : '');
  refuses('another miter limit', edit([...first, ...line(1, 0x10001, 2, 4)], 0x05a, 15, { id: 0x05a }).map((v) => (v === wordOf(Math.sqrt(15)) ? wordOf(3) : v)), null, 'register 0x05d', 'miter limit');
  refuses('a stroke with a fill\'s buffer', [...first, ...line(1, 0x10001, 2, 4)].map((v) => (v === WORK ? 0 : v)), null, 'word 1');
  refuses('a path of many segments', [...first, ...line(1, 0x10001, 9, 4)], null, '9 segments');
  path(x, [2, 4], [2, NaN, 10, 8]);
  refuses('a coordinate that is no number', [...first, ...line(1, 0x10001, 2, 4)], null, 'a path\'s coordinate');
  path(x, [2, 12, 0], [-K, 5, 9, 9, 9, -9, -K, -5]);
  refuses('a fill of a convex curve', asFill(line(1, 0x10001, 3, 8)), null, 'a fill of a path with curves');
  path(x, [2, 4, 4, 4], [1, 1, 9, 1, 9, 1, 9, 9]);
  // memory one part of the work writes and another part reads or writes, whole, in part and by one word
  for (const [what, at] of [['on', SURFACE], ['a word before', SURFACE - 4], ['a word after', SURFACE + 4], ['by its first word on', SURFACE + S - 4], ['by its last word on', SURFACE - S + 4]]) {
    const said = overSurface(at);
    ok(['the image', 'overlaps the surface'].every((p) => said.includes(p)) && get(x.bus, SURFACE, S).join() === (() => { const b = new Uint8Array(3 * S); b.fill(255, S + at - SURFACE, 2 * S + at - SURFACE); return b.slice(S, 2 * S).join(); })(), `an image ${what} the surface must refuse before a pixel is written: "${said}"`);
  }
  path(x, [2, 4], [2, 8, 10, 8]);
  const strokePix = (at) => edit([...target, ...paint(0xffffffff), ...shade(0x10001, 0x01040102), ...end], 0x1a4, 15, { value: at }), ln = [...first, ...line(1, 0x10001, 2, 4)];
  refuses('a surface on the path\'s coordinates', ln, strokePix(COORDS), 'the surface', 'overlaps a path\'s coordinates');
  refuses('a surface on the path\'s segments', ln, strokePix(SEGS - S + 4), 'the surface', 'overlaps a path\'s segments');
  refuses('a surface on the stroke\'s work memory', ln, strokePix(WORK), 'the surface', 'overlaps a stroke\'s work memory');
  refuses('a surface on the geometry list', geo, edit(pix, 0x1a4, 15, { value: LIST0 }), 'the surface', 'overlaps list 0');
  refuses('a surface on the pixel list', geo, edit(pix, 0x1a4, 15, { value: LIST1 + 64 }), 'the surface', 'overlaps list 1');
  refuses('an image on the stroke\'s work memory', ln, [...target, ...placed(image(16, 0, 0), 0x155, WORK), ...shade(0x10001, 0x01040102), ...end], 'the image', 'overlaps a stroke\'s work memory');
  refuses('a stroke\'s work memory on its path', ln.map((v) => (v === WORK ? COORDS : v)), null, 'work memory');
  path(x, [2, 4], [1, 1, 4, 5]);
  const resultAt = (at) => query(1, 10000, 2, 4).map((v) => (v === RESULT ? at : v));
  refuses('a query\'s result on its path', resultAt(COORDS + 12), null, 'the query\'s result', 'overlaps a path\'s coordinates');
  refuses('a query\'s result on its list', resultAt(LIST0), null, 'the query\'s result', 'overlaps list 0');
  refuses('a query\'s result off a word', resultAt(RESULT + 2), null, 'the query\'s result', 'not whole words of memory');
  refuses('a path\'s coordinates off a word', resultAt(RESULT).map((v) => (v === COORDS ? COORDS + 2 : v)), null, 'a path\'s coordinates', 'not whole words of memory');
  x = make(); ok(refusal(x, () => kick(x, resultAt(COORDS + 16), null)) === '', 'a query\'s result just past its path is taken');
  // an edge back over the one before it: anywhere, across the closing edge, turned either way round, and all the way
  const outline = (pts) => { path(x, [2, ...Array(pts.length - 1).fill(4), 0], pts.flat()); return asFill(line(1, 0x10001, pts.length + 1, 2 * pts.length)); };
  const box4 = [[0, 0], [4, 0], [4, 4], [0, 4]], back = [[0, 0], [4, 0], [2, 0], [4, 0], [4, 4], [0, 4]];
  const turned = (l, k) => [...l.slice(k), ...l.slice(0, k)];
  for (let k = 0; k < 6; k++) for (const l of [turned(back, k), turned(back, k).reverse()]) refuses(`an edge back over itself, from point ${k}`, outline(l), null, 'goes back over the one before it');
  refuses('a last point past the first', outline([[0, 0], [4, 0], [4, 4], [0, 4], [0, -2]]), null, 'goes back over the one before it');
  refuses('a line there and back', outline([[0, 0], [4, 0], [2, 0]]), null, 'goes back over');
  // points on an edge and points given twice are not that
  for (const l of [box4, [[0, 0], [2, 0], [4, 0], [4, 4], [0, 4], [0, 2]], [[0, 0], [4, 0], [4, 0], [4, 4], [0, 4], [0, 0]]]) { x = make(); clear(x); const g = outline(l); ok(refusal(x, () => kick(x, g, pix)) === '' && count(x) === 16, `a square of ${l.length} points: ${count(x)} pixels, "${x.errors.join('')}"`); }
  // a curve that turns back within itself has a corner no segment shows
  path(x, [2, 12], [2, 8, 14, 8, 14, 8, 4, 8]);
  refuses('a stroke of a curve that turns back', [...first, ...line(1, 0x10001, 2, 8)], null, 'turns back or too sharply');
  path(x, [2, 12], [2, 2, 12, 12, 2.01, 12, 12, 2]);
  // turned back before the first chord's end, and after the last one's start
  for (const c of [[2, 2, 1.999, 2, 5, 2, 6, 2], [6, 2, 5, 2, 1.999, 2, 2, 2]]) { path(x, [2, 12], c); refuses('a stroke of a curve that turns back at its end', [...first, ...line(1, 0x10001, 2, 8)], null, 'too sharply at its end'); }
  path(x, [2, 12], [2, 2, 12, 12, 2.01, 12, 12, 2]);
  refuses('a stroke of a curve with a cusp', [...first, ...line(1, 0x10001, 2, 8)], null, 'turns back or too sharply');
  path(x, [2, 4, 4], [1, 1, 4, 5, 4, 9]);
  refuses('a query of the point at a corner', query(2, 5, 3, 6), null, 'a corner of the path');
  // the closing corner of 0, 0 - 4, 0 - 4, 3 at both ends of the way round, and the two others; open, its ends are no corner
  const queryAt = (d, segs, coords) => { path(x, segs, coords); return query(2, d, segs.length, coords.length); }, tri = [0, 0, 4, 0, 4, 3], ring = [2, 4, 4, 0];
  for (const d of [0, 4, 7, 12]) refuses(`a query of the closed triangle's corner at ${d}`, queryAt(d, ring, tri), null, 'a corner of the path');
  refuses('the same with the first point given again', queryAt(12, [2, 4, 4, 4, 0], [...tri, 0, 0]), null, 'a corner of the path');
  for (const [d, segs, c, want] of [[2, ring, tri, '2,0,1,0'], [9.5, ring, tri, '2,1.5,-0.800000011920929,-0.6000000238418579'], [0, [2, 4, 4], tri, '0,0,1,0'], [7, [2, 4, 4], tri, '4,3,0,1'], [4, [2, 4, 4], [0, 0, 4, 0, 8, 0], '4,0,1,0']]) {
    const l = queryAt(d, segs, c); x = make(); ok(refusal(x, () => kick(x, l, null)) === '' && result(4).join() === want, `the point ${d} along ${c}: ${result(4)}, "${x.errors.join('')}"`);
  }
  for (const [id, mask] of [[0x066, 15], [0x06c, 15], [0x086, 15], [0x087, 15]]) refuses('a query\'s set-up with a part left out', without(query(1, 10000, 3, 6), id, mask), null, `register 0x${id.toString(16).padStart(3, '0')}`, 'before the list wrote it');
  refuses('a stroke\'s set-up with a part left out', without([...first, ...line(1, 0x10001, 3, 6)], 0x066, 15), null, 'register 0x066', 'before the list wrote it');
  path(x, [2, 4, 4, 4], [1, 1, 9, 1, 9, 1, 9, 9]);
  refuses('a corner behind a segment of no length', [...first, ...line(1, 0x10001, 4, 8)], null, 'a join');
  // a query keeps what it was started with; the words past its result are untouched
  path(x, [2, 4, 4], [1, 1, 4, 5, 4, 9]);
  const q1 = query(1, 10000, 3, 6), run = q1.length - 4, between = (...l) => [...q1.slice(0, run), ...l, ...q1.slice(run)];
  x.bus.write(RESULT, new Uint8Array(64).fill(0xa5));
  refuses('another kind of query once started', between(...w(0x065, 3, 2)), null, 'register 0x065 between a query\'s start and its run');
  refuses('a fill\'s word once a query started', between(...w(0x065, 3, 0x2100)), null, 'between a query\'s start');
  refuses('a second start of a query', between(...w(0x006, 15, 1)), null, 'register 0x006 between');
  ok(get(x.bus, RESULT, 64).every((v) => v === 0xa5), 'a refused query writes no result');
  kick(make(), q1, null);
  ok(get(x.bus, RESULT, 64).subarray(8).every((v) => v === 0xa5), 'a length query writes 8 bytes and no more');
  refuses('a query with another limit', q1.map((v, i) => (i && q1[i - 1] === wordOf(1e4) && v === wordOf(1e4) ? wordOf(5) : v)), null, 'a query with register');
  refuses('a query with no caps word', edit(q1, 0x065, 4, { value: 0 }), null, 'byte 2 not 0x20');
  refuses('a query in a geometry list', [...geo, ...q1], null, 'a query in a list that has other work');
  // a refusal late in a list stops the unit: what was drawn stays, nothing more is taken
  x = make(); clear(x);
  ok(says(x, () => kick(x, geo, [...pix.slice(0, -2), 0x12345671, 0]), 'not a register header') && count(x) === 8 && x.c.counts.lists === 1, 'a bad word after a draw refuses the list; the draw is in memory, the list not counted');
  ok(says(x, () => x.c.write(0x1020, 0, 4, false), 'the unit stopped at its first refusal', 'not a register header') && says(x, () => x.c.read(0x58, 4, false), 'stopped') && says(x, () => x.c.clockAccess('read', 0x40, 4, 0, false), 'stopped')
    && says(x, () => kick(x, geo, pix), 'stopped') && !x.c.busy(), 'after it every access of the unit and its clock page refuses, with the first text');
  // a debugger's write: a bus error, no text, and the register as it was, written before or not, stopped or not
  const debugWrite = (off, v) => { const was = [x.c.regs.has(off), x.c.regs.get(off), x.c.refused, x.errors.length]; let e = null; try { x.c.write(off, v, 4, true); } catch (err) { e = err; } return e === BUS && [x.c.regs.has(off), x.c.regs.get(off), x.c.refused, x.errors.length].every((u, i) => u === was[i]); };
  ok(!x.c.regs.has(0x10) && debugWrite(0x10, 0) && x.c.regs.has(0x10d4) && debugWrite(0x10d4, 0) && x.c.refused.includes('not a register header'), 'a debugger\'s write to the stopped unit is a bus error and changes nothing');
  x = make(); x.c.write(0x10, SURFACE, 4, false);
  ok(debugWrite(0x10, 0) && debugWrite(0x14, 0) && x.c.read(0x58, 4, false) === 0 && x.c.regs.get(0x10) === SURFACE, 'nor to the running one');
  x = make(); path(x, [2, 4, 4], [1, 1, 4, 5, 4, 9]);
  ok(says(x, () => kick(x, [...q1, ...w(0x066, 15, 0x6004)], null), 'a write after its end') && x.c.core.queries === 1 && !x.c.busy() && says(x, () => kick(x, q1, null), 'stopped'), 'a bad tail after a query stops the unit too, with no interrupt to come');
  path(x, [2, 4, 4], [1, 1, 9, 1, 9, 9]);
  refuses('a stroke\'s corner', [...first, ...line(1, 0x10001, 3, 6)], null, 'a join');
  path(x, [2, 0x0a, 0], [1, 1, 9, 1, 9, 9]);
  refuses('a quadratic curve', [...first, ...line(1, 0x10001, 3, 6)], null, 'the path segment 0x0a');
  path(x, [2, 12], [0, 0, 1, 1, 2, 2, 3, 3]);
  refuses('a query of a curve', query(1, 10000, 2, 8), null, 'a query of a path with curves');
  refuses('a query of another kind', edit(query(1, 10000, 2, 8), 0x065, 3, { value: 3 }), null, 'register 0x065');
  path(x, [2, 4, 4, 4, 0], [0, 0, 8, 8, 8, 0, 0, 8]);
  const bow = asFill(line(1, 0x10001, 5, 8));
  refuses('a fill that crosses itself', bow, null, 'no fill rule');
  // the registers of the unit
  const reg = (o, v, ...parts) => ok(says(x = make(), () => x.c.write(o, v, 4, false), ...parts), `+0x${o.toString(16)} = 0x${v.toString(16)} must refuse by name: "${x.errors.join('') || 'taken'}"`);
  for (const f of [0, 2, 3, 8, 9]) reg(0xc10, f, '0x94000c10', '0x00000001 only');
  reg(0x1c, 0x0f100211, '0x9400001c'); reg(0x18, 1, '0x94000018'); reg(0xe4, 0, '0x940000e4'); reg(0x1248, 0, '0x94001248'); reg(0xc18, 1, 'was never written'); reg(0x10d0, 1, 'was never written');
  const after = (writes, ...parts) => { x = make(); const last = writes.pop(); for (const [o, v] of writes) x.c.write(o, v, 4, false); ok(says(x, () => x.c.write(...last, 4, false), ...parts), `+0x${last[0].toString(16)} must refuse by name: "${x.errors.join('') || 'taken'}"`); };
  after([[0x10d4, 0x10], [0x10dc, 2], [0x10d0, 1]], 'not memory'); after([[0x10d4, LIST0 + 4], [0x10dc, 2], [0x10d0, 1]], '64-bit word'); after([[0x10d4, LIST0], [0x10dc, 0xffffffff], [0x10d0, 1]], 'a list of');
  after([[0x10, 0], [0x14, 0xfffffffc], [0x18, 0], [0x1c, 0x0f100201]], 'a fill of', 'above'); after([[0x10, 0x10], [0x14, 0x20], [0x18, 0], [0x1c, 0x0f100201]], 'not memory'); after([[0x10, SURFACE], [0x14, SURFACE], [0x18, 0], [0x1c, 0x0f100201]], 'a fill of');
  const copyOf = (a, b, n = size(N)) => [[0xc00, a], [0xc04, b], [0xc08, n], [0xc0c, n], [0xc10, 1], [0xc18, 1]];
  after(copyOf(SURFACE, 0x10), 'a copy of', 'not whole words of memory'); after(copyOf(0xfffffff0, TARGET), 'not whole words of memory'); after(copyOf(SURFACE, TARGET + 1), 'not whole words'); after(copyOf(SURFACE, SURFACE + 64), 'onto itself');
  after(copyOf(SURFACE, TARGET, size(1024)), 'above 512'); after(copyOf(SURFACE, TARGET, 0x00100020), 'only equal square ones');
  ok(says(x = make(), () => x.c.read(0x1020, 4, false), 'read 0x94001020') && says(x = make(), () => x.c.write(0x1020, 0, 2, false), 'size 2'), 'a read of any register but the status, and another width, refuse');
  x = make();
  x.c.clockAccess('write', 0x40, 4, 1, false);
  ok(x.c.clockAccess('read', 0x40, 4, 0, false) === 1 && says(x, () => x.c.clockAccess('write', 0x44, 4, 0, false), '0x94004044'), 'the clock page keeps the words the driver uses and refuses the others');
  return { checks: t.checks, bad: t.bad };
}

// The process's model: the machine's own device through its registers, as a store of the CPU reaches it. What each body
// has at 0x9c200000 is written out here (docs/c3d-spec.md 1), not taken from the board
const BODIES = { E137: 'c3d', E144: 'c3d', E148: 'c3d', E143: 'imgpipe' };
export function c3dBoardUnits() {
  const t = tester(), { ok } = t, B = 0x9C200000, CK = 0x9C204000;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { c3d, intc, clock, bus, imgpipe } = m.devices, errors = [];
  m.stderr = (e) => errors.push(e);
  const has = BODIES[MODEL] ?? 'none';
  ok((c3d !== undefined) === (has === 'c3d'), `${MODEL}: ${has === 'c3d' ? 'the core' : 'no core'} at 0x9c200000`);
  if (has === 'imgpipe') ok(imgpipe !== undefined && BOARD.imgpipe.base === B, 'E143 keeps its pipeline block at 0x9c200000');
  const threw = (fn) => { try { fn(); return ''; } catch (e) { if (e !== BUS && e.code !== 2) throw e; return errors.join('') || 'a bus error'; } };   // a CPU access's bus error is fault 2
  if (!c3d) {
    const said = threw(() => { st32(B + 0x10d0, 1); });
    ok(said !== '' && !said.includes('om1.c3d'), `${MODEL}: a store at the core's list start is refused, and not by the core: ${said || 'taken'}`);
    return { checks: t.checks, bad: t.bad };
  }
  // the device owns its three interrupts from the start, idle or not: a test line on one of them is refused (src/dev/intc.mjs ERR_TEST_DRIVEN)
  const owned = (list) => list.filter((q) => intc.driven[q]).join(' ');
  ok(owned([159, 160, 161]) === '159 160 161', `of its interrupts 159 to 161 the idle device drives: ${owned([159, 160, 161])}`);
  const put = (a, words) => { const b = new Uint8Array(4 * words.length), dv = new DataView(b.buffer); words.forEach((v, i) => dv.setUint32(4 * i, v >>> 0, true)); bus.write(a, b); };
  const alpha = () => { const b = new Uint8Array(4 * N * N); bus.read(SURFACE, b); return b.filter((v, i) => i % 4 === 0 && v).length; };
  const kick = (l, at, r) => { put(at, pad(l)); st32(B + r + 4, at); st32(B + r + 12, pad(l).length / 2); st32(B + r, 1); };
  const geo = [...first, ...rect(4, 2, 0x10001)], pix = [...target, ...paint(0xffffffff), ...shade(0x10001), ...end];
  const clear = () => bus.write(SURFACE, new Uint8Array(4 * N * N));
  const irqs = () => [159, 160, 161].map((q) => intc.line[q] ?? 0).join(''), run = () => clock.advance(clock.t + RUN_NS, false);
  const twice = (what, go) => { const s = m.snapshot(), got = []; for (let i = 0; i < 2; i++) { got.push(go()); m.restore(s); } ok(got[0] === got[1] && got[0], `${what}: the same twice after a restore: ${got.join(' / ')}`); };
  const pixels = () => { kick(pix, LIST1, 0x10e0); const busy = ld32(B + 0x58) >>> 0; run(); const l = irqs(); st32(B + 0x1020, 0); return `${alpha()} pixels, status ${busy.toString(16)}, lines ${l} then ${irqs()}, draws ${c3d.core.draws}`; };
  const frame = () => { kick(geo, LIST0, 0x10d0); return pixels(); };

  // what a session reports in use follows the work done: a headless player over this machine
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: false, idle: 'off', a15: 'off', out: '<out>', no_wait_on_error: false }, { rom: null, resBlock: null, wallClock: () => performance.now() / 1000 });
  pl.session = { lab: { sim: { m } } };
  const labels = () => pl.stand_ins_in_use().filter((l) => l === 'S-SMAPHF' || l.startsWith('A-C3D-')).map((l) => l.replace('A-C3D-', '')).sort().join(' ');
  const none = labels(), idle0 = m.snapshot();
  st32(CK + 0x40, 1);
  const clockOnly = labels();
  m.restore(idle0);
  for (const [o, v] of [[0x10, SURFACE], [0x14, SURFACE + 64], [0x18, 0], [0x1c, 0x0f100201]]) st32(B + o, v);
  const fillOnly = labels();
  m.restore(idle0);
  ok(none === '' && clockOnly === 'CLOCK S-SMAPHF' && fillOnly === 'S-SMAPHF TIME', `in use: untouched '${none}', the clock page '${clockOnly}', a fill '${fillOnly}'`);

  kick([...first, ...rect(4, 2, 0x10001)], LIST0, 0x10d0);
  const filled = labels();
  m.restore(idle0);
  bus.write(SEGS, new Uint8Array([2, 4])); put(COORDS, [2, 8, 10, 8].map(wordOf)); kick([...first, ...line(1, 0x10001, 2, 4)], LIST0, 0x10d0);
  const stroked = labels();
  m.restore(idle0);
  ok(filled === 'S-SMAPHF SAMPLE' && stroked === 'CURVE S-SMAPHF SAMPLE', `in use after a geometry list alone: a fill '${filled}', a stroke '${stroked}'`);

  st32(CK + 0x40, 1);
  ok(ld32(CK + 0x40) === 1 && ld32(B + 0x58) === 0 && irqs() === '000', 'the clock page and the status answer at their addresses, no line up');
  clear();
  twice('idle', () => frame());
  ok(c3d.core.draws === 0 && alpha() === 0 && c3d.counts.lists === 0, 'a restore to idle takes the draws, the counts and the pixels back');
  ok(frame() === '8 pixels, status 4000000, lines 100 then 000, draws 1', 'a frame on the machine\'s device: its pixels, the busy bit, IRQ 159 up and acknowledged');
  ok(labels() === 'CLOCK DONE ROUND S-SMAPHF SAMPLE SURFACE TIME', `in use after a rectangle of one colour, no filter and no curve: ${labels()}`);
  clear(); kick(geo, LIST0, 0x10d0);
  twice('between the geometry and the pixels', pixels);
  ok(c3d.core.open && c3d.core.cover.size === 1, 'restored between the two lists: the coverage waits');
  kick(pix, LIST1, 0x10e0);
  twice('while the work runs', () => { const a = irqs(); run(); return `${a} ${irqs()}`; });
  run();
  twice('with the interrupt up', () => { const a = irqs(); st32(B + 0x1020, 0); return `${a} ${irqs()}`; });
  st32(B + 0x1020, 0); clear();
  twice('after the acknowledgement', () => frame());
  // the other two units on their own lines
  for (const [o, v] of [[0x10, SURFACE], [0x14, SURFACE + 64], [0x18, 0], [0x1c, 0x0f100201]]) st32(B + o, v);
  run(); ok(irqs() === '001', `the fill raises IRQ 161 alone: ${irqs()}`); st32(B + 0x1c, 0);
  for (const [o, v] of [[0xc00, SURFACE], [0xc04, TARGET], [0xc08, size(N)], [0xc0c, size(N)], [0xc10, 1], [0xc18, 1]]) st32(B + o, v);
  run(); ok(irqs() === '010', `the copy raises IRQ 160 alone: ${irqs()}`); st32(B + 0xc18, 0);
  // a refusal stops the unit, and only a restore starts it again
  clear();
  const before = m.snapshot();
  kick(geo, LIST0, 0x10d0);
  const said = threw(() => kick([...pix.slice(0, -2), 0x12345671, 0], LIST1, 0x10e0));
  errors.length = 0;
  ok(said.includes('not a register header') && threw(() => { ld32(B + 0x58); }).includes('stopped at its first refusal') && threw(() => { st32(CK + 0x40, 1); }).includes('stopped'), 'a refused list stops the machine\'s device');
  const stopped = m.snapshot(); m.restore(stopped);
  ok(c3d.refused !== null, 'the stop is in the machine\'s snapshot');
  m.restore(before); errors.length = 0;
  ok(c3d.refused === null && frame().startsWith('8 pixels'), 'a restore to before the refusal draws again');

  // a refusal with a fill's work outstanding, a list's too, and the copy's interrupt up: no line stays or comes
  st32(B + 0xc18, 1); run();
  for (const [o, v] of [[0x10, SURFACE], [0x14, SURFACE + 64], [0x18, 0], [0x1c, 0x0f100201]]) st32(B + o, v);
  kick(geo, LIST0, 0x10d0); kick(pix, LIST1, 0x10e0);
  const running = m.snapshot(), up = irqs();
  const bad = threw(() => { st32(B + 0x10d8, 0); });
  const down = irqs(), idle = !c3d.busy(), after = m.snapshot();
  run(); run();
  ok(up === '010' && bad !== '' && down === '000' && idle && irqs() === '000', `a refusal takes the line down and the work away: ${up}, ${down}, ${irqs()} past its end`);
  m.restore(after); run();
  ok(c3d.refused !== null && !c3d.busy() && irqs() === '000', 'restored to after the refusal: stopped, and no interrupt');
  m.restore(running);
  const again = irqs(); run();
  ok(c3d.refused === null && again === '010' && irqs() === '111', `restored to before it: ${again}, then all three ${irqs()}`);
  return { checks: t.checks, bad: t.bad };
}

// ---- the default session on E137, E144 and E148: the menu, a picture, playback and the mode dial. Nothing runs the
// firmware's C3D tasks there, so no write reaches the model or its clock page and none is refused (a read it answers
// leaves no trace, so one would not be seen); what the GUI asks of C3D at the mode dial's ART is answered by the lab
// (S-C3DREQ)
export async function c3dDefault() {
  const t = tester(), { ok } = t;
  if (!boardKnows('c3d')) return { checks: 0, bad: [`${MODEL} has no C3D core model`] };
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ model: MODEL, goOn: true }), pl = s.player;
  try {
    const dev = pl.session.lab.sim.m.devices.c3d, seen = () => pl.stand_ins_in_use().filter((x) => /SMAPHF|^A-C3D/.test(x));
    const touched = () => [dev.clockRegs.size, dev.regs.size, dev.counts.lists, dev.refused];
    // what a step must have done, so that the list of them is true
    const files = () => pl.session.storage.files.length, screen = () => pl.session.status().gui_name ?? '', before = files();
    const done = { 'wait:2500': () => [files() === before + 1, `${files() - before} file written`], 'wait:1200': () => [/^SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE$/.test(screen()), `playback of it: ${screen()}`] };
    for (const tok of ['wait:1500', 'menu', 'menu', 's1', 's2', 'wait:2500', 'play', 'wait:1200', 'play', 'switch:mode_dial=2', 'wait:1500', 'menu', 'menu', 'switch:mode_dial+1', 'wait:1000', 'switch:mode_dial-1', 'wait:1000']) {
      const r = s.step(tok);
      ok(r.ok && !seen().length && touched().join() === '0,0,0,', `${tok}: ${r.error ?? 'ok'}, in use ${seen().join(' ') || 'nothing of the model'}, touched ${touched()}`);
      if (done[tok]) ok(...done[tok]());
    }
    const lab = pl.session.camapp.c3d;
    ok(lab?.undrawn.length > 0 && pl.stand_ins_in_use().includes('S-C3DREQ'), `the lab answers what the GUI asks of C3D (S-C3DREQ): ${lab?.undrawn.join(', ') || 'nothing asked'}`);
    // the control: one word on the clock page, stored as a program stores it, is seen
    st32(BOARD.c3d.clock + 0x40, 1);
    ok(seen().join(' ') === 'S-SMAPHF A-C3D-CLOCK', `control, a word written to the clock page: ${seen().join(' ')}`);
    t.said = lab?.undrawn.join(', ');
  } finally { s.close(); }
  return { checks: t.checks, bad: t.bad, said: t.said };
}

// ---- Color Creator in a play session
// the keys from the shooting screen to it, and where its wheel's centre is on the 720 x 480 screen (X: each body's frame)
// (E144's and E148's keys are those of emu/test/test_c3dvg.mjs in xulfr's fork, xulfr/om-emu at 45867e50)
export const SCREEN = {
  E137: { keys: ['ok', 'right', 'right', 'right', 'ok', ...Array(7).fill('right'), 'info'], at: [560, 240] },
  E144: { keys: ['ok', 1500, 'right', 'right', 'right', 600, 'ok', 900, ...Array(7).fill('right'), 'info', 900], at: [560, 240] },
  E148: { keys: ['ok', 'ok', 1500, ...Array(7).fill('right'), 900, 'down', 900], at: [550, 240] },
};
// the places the start rules read (src/fw/facts-c3d.mjs c3dStart, resLoaderEntry), read by hand from each body's block (D):
// the module inits in the boot's order, the four starts, DMP_RD_MGR's entry, the resource loader
const PLACES = {
  E137: [[0x50c07a04, 0x50c06978, 0x50c04aed, 0x50c076f0, 0x50c05055], [0x5017c9c7, 0x5017c9e2, 0x5017c9fd, 0x5017ca18], 0x511a5070, 0x50145a44],
  E144: [[0x50cb0210, 0x50caf5c8, 0x50cada54, 0x50cafefc, 0x50cadeef], [0x501901b7, 0x501901d2, 0x501901ed, 0x50190208], 0x513c3870, 0x50157432],
  E148: [[0x50cafeed, 0x50caf2a5, 0x50cad913, 0x50cafbd9, 0x50caddae], [0x50191867, 0x50191882, 0x5019189d, 0x501918b8], 0x513c3870, 0x50157d16],
};
// the loader's two flash reads that no update holds, [address, bytes], read by hand from each body's loader (D)
const ERASED = { E137: [['0x47a80000', 1024], ['0x40600000', 1024]], E144: [['0x463c0000', 1024], ['0x40600000', 1024]], E148: [['0x46620000', 1024], ['0x40600000', 1024]] };
// the keys that open it again, which the menu does at the item it was left at (X)
const AGAIN = { E137: ['ok', 900, 'ok', 900, 'info', 900], E144: ['ok', 900, 'ok', 900, 'info', 900], E148: ['ok', 900, 'ok', 900] };
// C3D_EXE's queue, read by hand in each body's object-name table (D)
const EXE_QUEUE = { E137: 0x100f, E144: 0x100f, E148: 0x100f };
// the library's allocator (D, by hand): its two heaps' block lists (12 bytes each; a block's next at +4, size at +24, free
// at +28) and the count of its users, which the drawing's start raises and its end lowers. A start that finds no user makes
// the heaps anew, so only their state before that, after an end, shows whether all of it was given back
const HEAP = { E137: [0x6241bab8, 0x61ec7c48], E144: [0x624382bc, 0x61e6f1cc], E148: [0x6248683c, 0x61e6f1cc] };
const OPENINGS = 22, OFF_AFTER = 11;                  // --repeat: how often it is opened, and the camera off and on after
const LISTS = 18, ENDS = 16;                          // a frame's command lists and those that end a run (X, the three)
const RIM = 110, HOLE = 50, BETWEEN = 41, BAND = 92, DISC = 118;    // radii in the picture: its coloured edge, its clear middle, that between the circles of Vivid -1 (49) and -2 (33), the shaded band, its outside

// The dials: one step at a time with `gap` ms of lab time after each; with fast every dial's steps in one turn, which the
// lab gives no time between. r.unread: the steps the lab took back because the GUI had not read them (play.mjs dial_input)
const STEP_MS = 500, QUICK_MS = 40;
async function creator({ c3d = 'model', mutant = null, live = true, gap = STEP_MS, fast = false }) {
  const { loadImage, loadBlock, loadNand, loadNandBin, createHash } = await import('../checks/lib/env.mjs');
  const { memoryCard } = await import('../src/lab/sdcard.mjs');
  const { C3dStandIn } = await import('../src/lab/c3d.mjs');
  const { ycc_to_rgb } = await import('../src/lab/display.mjs');
  const nand = c3d === 'model' ? await loadNandBin({ any: true }) : loadNand();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, c3d, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand, createHash, wallClock: () => performance.now() / 1000, card: memoryCard({}) });
  const r = { frames: {}, asked: 0, unread: [], error: null }, { sync, started } = C3dStandIn.prototype;
  C3dStandIn.prototype.sync = function (...a) { r.asked += 1; return sync.apply(this, a); };       // S-C3D
  C3dStandIn.prototype.started = function (...a) { r.asked += 1; return started.apply(this, a); }; // S-C3DREQ
  try {
    pl.open_session();
    const s = pl.session, idle = (ms) => s.idle_slice(s.lab.lab_time() + ms * 1e6);
    const press = (id) => { for (const [edge, ms] of [['down', 150], ['up', 500]]) { s.key(id, edge); s.camapp.pump(); idle(ms); } };
    const dial = (name, n) => {
      for (const step of fast ? [n] : Array(n).fill(1)) { const u = s.dial_input(name, step).dial_unread; if (u) r.unread.push(u); s.camapp.pump(); idle(fast ? STEP_MS : gap); }
      if (gap < STEP_MS) idle(STEP_MS);
    };
    const shot = (name) => { const [w, h, ycc] = s.frame('boundary'); r.frames[name] = [w, h, Uint32Array.from(ycc, (v) => { const [R, G, B] = ycc_to_rgb(v & 0xffffff); return (R << 16 | G << 8 | B) >>> 0; })]; };
    idle(1500);
    if (live) { pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } }); idle(500); }    // grey: the checks read its colours at fixed points
    try {
      for (const k of SCREEN[MODEL].keys) if (typeof k === 'number') idle(k); else press(k);
      shot('open');
      dial('main', 2); shot('hue');
      dial('sub', 3); shot('vivid');
    } catch (e) { r.error = e.message.slice(0, 300); }
    const dev = s.lab.sim.m.devices.c3d;
    Object.assign(r, { counts: { ...dev.counts }, touched: dev.clockRegs.size + dev.regs.size, refused: dev.refused ?? null, standIn: s.camapp.c3d ? s.camapp.c3d.draws : null, used: pl.stand_ins_in_use(),
      native: s.c3d?.status() ?? null, core1: !!s.cpu1 });
  } finally { Object.assign(C3dStandIn.prototype, { sync, started }); try { pl.close_session(); } catch { /* closed */ } }
  return r;
}

// what --c3d model refuses, each by name: [[what, the error or null]]
async function creatorRefusals() {
  const { loadImage, loadBlock, createHash } = await import('../checks/lib/env.mjs'), out = [];
  const cases = SCREEN[MODEL] ? [['--cpu1 stand-in', { cpu1: 'stand-in' }, /two of the C3D tasks are CPU 1's/], ['no NAND', {}, /whole NAND/]] : [[MODEL, {}, new RegExp(`${MODEL}'s C3D core is not modelled`)]];
  for (const [what, opts, want] of cases) {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', c3d: 'model', ...opts }, { rom: loadImage(), resBlock: loadBlock(), nand: null, createHash, wallClock: () => performance.now() / 1000 });
    let e = null;
    try { pl.open_session(); } catch (x) { e = x.message; } finally { try { pl.close_session(); } catch { /* not open */ } }
    out.push([what, want.test(e ?? ''), e]);
  }
  // bin/play.mjs says it in one line before its server starts
  const { spawnSync } = await import('node:child_process'), [what, opts, want] = cases[0];
  const r = spawnSync(process.execPath, [new URL('../bin/play.mjs', import.meta.url).pathname, '--no-browser', '--nvram', 'off', '--card', 'off', '--c3d', 'model', ...(opts.cpu1 ? ['--cpu1', opts.cpu1] : [])], { encoding: 'utf8', timeout: 60000 });
  out.push([`${what} on play.mjs's command line`, r.status === 1 && r.stdout === '' && r.stderr.trim().split('\n').length === 1 && want.test(r.stderr), `${r.status} ${r.stderr.trim()}`]);
  return out;
}

// reading a frame around the wheel's centre
function lookAt() {
  const [cx, cy] = SCREEN[MODEL].at;
  const rgb = (f, x, y) => { const v = f[2][y * f[0] + x]; return [v >>> 16 & 255, v >>> 8 & 255, v & 255]; };
  const ring = (rad, turns) => turns.map((d) => [Math.round(cx + rad * Math.sin(d * Math.PI / 180)), Math.round(cy - rad * Math.cos(d * Math.PI / 180))]);
  // twelve directions between the picture's marks (each 60 degrees) and clear of the line of dots, which is near 0
  const DIRS = Array.from({ length: 12 }, (_, k) => 15 + 30 * k);
  const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const hue = ([r, g, b]) => { const m = Math.max(r, g, b), d = m - Math.min(r, g, b); return d < 60 ? null : (60 * (m === r ? (g - b) / d : m === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360; };
  // the picture's edge: every direction coloured, and the hue going round once. under: how many directions may lie under
  // the handle, which the dials take to the edge: it is smaller than the space between two, so the edge 15 degrees to
  // one side of it at least is coloured
  const wheel = (f, under = 0) => {
    const all = ring(RIM, DIRS).map(([x, y]) => hue(rgb(f, x, y))), hs = all.filter((h) => h !== null);
    const bare = DIRS.filter((d, k) => all[k] === null && ring(RIM, [d - 15, d + 15]).every(([x, y]) => hue(rgb(f, x, y)) === null));
    if (hs.length < all.length - under || bare.length) return { hs: all, ok: false };
    const steps = hs.map((h, i) => { const d = (hs[(i + 1) % hs.length] - h + 540) % 360 - 180; return d; }), way = Math.sign(steps.reduce((a, b) => a + b, 0));
    return { hs: hs.map(Math.round), ok: Math.abs(Math.abs(steps.reduce((a, b) => a + b, 0)) - 360) < 1e-6 && steps.every((d) => d * way > 0) };
  };
  return { cx, cy, rgb, ring, DIRS, far, wheel };
}

export async function c3dSession(dir = null) {
  const t = tester(), { ok } = t, notes = [], J = JSON.stringify;
  for (const [what, good, e] of await creatorRefusals()) ok(good, `--c3d model with ${what} is refused by name: ${e}`);
  if (!SCREEN[MODEL]) return { checks: t.checks, bad: t.bad, notes };
  const { c3dStart, resLoaderEntry } = await import('../src/fw/facts-c3d.mjs'), { A } = await import('../src/fw/model.mjs');
  const { loadAddress } = await import('../src/lab/resources.mjs'), { loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  const got = c3dStart(loadImage(), A(0x5002C546));
  ok(J([got.inits, got.tasks.map((x) => x.site), got.manager, resLoaderEntry(loadImage(), loadAddress(loadBlock()))]) === J(PLACES[MODEL]), `the start's places: ${J(got)}`);
  const { cx, cy, rgb, ring, DIRS, far, wheel } = lookAt();
  const within = (f, g, rad) => { let n = 0; for (let y = cy - rad; y <= cy + rad; y++) for (let x = cx - rad; x <= cx + rad; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad && far(rgb(f, x, y), rgb(g, x, y))) n++; return n; };
  const R = { native: await creator({}), dark: await creator({ live: false }), 'no-c3dstart': await creator({ mutant: 'no-c3dstart' }), 'no-c3dsheet': await creator({ mutant: 'no-c3dsheet' }), default: await creator({ c3d: 'stand-in' }) };
  for (const [k, r] of Object.entries(R)) for (const [n, f] of Object.entries(r.frames)) await save(dir, `${k}-${n}`, f);
  const quick = await creator({ gap: QUICK_MS }), turned = await creator({ fast: true }), stockTurned = await creator({ c3d: 'stand-in', fast: true });
  const { native, dark } = R, bare = R['no-c3dstart'], plain = R['no-c3dsheet'], stock = R.default;
  for (const [k, r] of [['native', native], ['dark', dark]]) {
    ok(!r.error && !r.refused && Object.keys(r.frames).length === 3, `${k}: Color Creator opens and both dials turn: ${r.error ?? r.refused}`);
    const n = r.counts.copies;
    ok(n >= 3 && r.counts.fills === n && r.counts.lists === LISTS * n && r.counts.ends === ENDS * n, `${k}: ${n} whole frames on the core: ${J(r.counts)}`);
    for (const [name, f] of Object.entries(r.frames)) { const c = wheel(f); ok(c.ok, `${k} ${name}: the hues go round the wheel's edge once: ${J(c.hs)}`); }
  }
  if (t.bad.length) return { checks: t.checks, bad: t.bad, notes: [J(Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { ...r, frames: Object.keys(r.frames) }])))] };
  // the same drawing over the live view and over none
  const a = native.frames.vivid, b = dark.frames.vivid, spots = (rad) => ring(rad, DIRS);
  ok(spots(RIM).every(([x, y]) => far(rgb(a, x, y), rgb(b, x, y)) <= 2), `the wheel's edge covers what is behind it: ${J(spots(RIM).map(([x, y]) => far(rgb(a, x, y), rgb(b, x, y))))}`);
  // the default session is on the same screen with no drawing (with no-c3dstart the application waits and stays on the one before)
  const c = stock.frames.vivid;
  const clear = spots(HOLE);
  if (c) {
    ok(clear.every(([x, y]) => !far(rgb(a, x, y), rgb(c, x, y))) && clear.some(([x, y]) => far(rgb(a, x, y), rgb(b, x, y)) > 20), 'the live view shows through its middle unchanged');
    // what the scene adds to the drawing's pixel over that over black: one share of it in red, green and blue
    const shares = spots(BAND).map(([x, y]) => { const n = rgb(a, x, y), d = rgb(b, x, y), l = rgb(c, x, y), o = rgb(b, ...clear[0]); return n.map((v, i) => (v - d[i]) / (l[i] - o[i])); });
    ok(shares.every((q) => q.every((v) => v > 0.05 && v < 0.95) && Math.max(...q) - Math.min(...q) < 0.06), `and in part through the shaded band, the same share of each colour: ${J(shares.map((q) => q.map((v) => +v.toFixed(3))))}`);
  } else ok(false, `the default session's screen: ${stock.error}`);
  ok(within(native.frames.open, native.frames.hue, DISC) > 100 && within(native.frames.hue, native.frames.vivid, DISC) > 100, 'each dial moves the handle');
  // every step arrives: the application's own labels, colour and Vivid, are the default session's after each dial. They
  // are outside the drawing's 256 x 256 pixels, and so is all else that must be the same
  const outside = (f, g) => { let n = 0; for (let y = 0; y < f[1]; y++) for (let x = 0; x < f[0]; x++) if ((Math.abs(x - cx) > 128 || Math.abs(y - cy) > 128) && far(rgb(f, x, y), rgb(g, x, y))) n++; return n; };
  const names = ['open', 'hue', 'vivid'], offBy = (r, to) => names.map((n) => (r.frames[n] && to.frames[n] ? outside(r.frames[n], to.frames[n]) : null));
  ok([native, dark, stock].every((r) => r.unread.length === 0), `every single step of the dials is read: ${J([native, dark, stock].map((r) => r.unread))}`);
  ok(J(offBy(native, stock)) === '[0,0,0]', `the labels are the default session's when it opens and after each dial: ${J(offBy(native, stock))} pixels differ`);
  ok(outside(stock.frames.open, stock.frames.hue) > 20 && outside(stock.frames.hue, stock.frames.vivid) > 20, 'and each dial changes them');
  ok(!quick.error && quick.unread.length === 0 && quick.frames.vivid[2].every((v, i) => v === a[2][i]), `steps ${QUICK_MS} ms apart end in the same picture: ${quick.error ?? J(quick.unread)}`);
  // the limit: steps with no time between them. The GUI waits for its drawing, and the lab takes back the step it has not
  // read, and says so. The default session's drawing is answered at once, and all steps count
  ok(!stockTurned.error && stockTurned.unread.length === 0 && J(offBy(stockTurned, stock)) === '[0,0,0]', `2 and 3 steps at once, the default session: ${stockTurned.error ?? J(offBy(stockTurned, stock))}`);
  ok(!turned.error && turned.unread.length === 2 && turned.unread.every((u) => /after detent 2 of /.test(u)) && offBy(turned, stock)[2] > 20, `the same with the model: one step of each is taken and the rest reported: ${turned.error ?? J(turned.unread)}`);
  // one of the two answers in a session, never both: with the driver's tasks S-C3D and S-C3DREQ are not there, and are
  // asked nothing; without them (stock, below) they are asked, and the tasks and the core are not there
  ok(native.standIn === null && native.asked === 0 && !native.used.some((x) => /^S-C3D(REQ|EXE|DRAW)?$|^H-C3DSTART$/.test(x)) && ['H-C3DBOOT', 'S-C3DSHEET', 'S-SMAPHF', 'H-CPU1ALONE'].every((x) => native.used.includes(x)), `the lab's stand-ins for C3D are not in a session with the driver's tasks: ${J([native.standIn, native.asked, native.used.filter((x) => /C3D/.test(x))])}`);
  ok(native.native.tasks.length === 4 && native.native.flash_reads[1] >= 1, `the four tasks, a picture read on CPU 1: ${J(native.native)}`);
  // E144 and E148 have their tables from H-RESINIT, so the loader is not run a second time there
  const loaded = !!MODEL_INFO.res_nand, own = loaded ? [] : ERASED[MODEL];
  ok(J(native.native.erased) === J(own) && native.used.includes('H-RESINIT') === loaded, `the loader's reads of erased flash are the two known ones, and none where H-RESINIT ran it: ${J(native.native.erased)}`);
  const assumed = Object.entries(R).filter(([, r]) => r.used.includes('A-C3DERASED')).map(([k]) => k);
  ok(J(assumed) === J(loaded ? [] : ['native', 'dark', 'no-c3dstart']), `A-C3DERASED is in use where this ran the loader, and in no other session: ${J(assumed)}`);
  // the controls
  const whole = (r) => !r.error && Object.keys(r.frames).length === 3;      // a control that stopped would have no wheel either
  ok(whole(bare) && bare.counts.lists === 0 && bare.counts.copies === 0 && Object.values(bare.frames).every((f) => !wheel(f).ok), `no-c3dstart draws no wheel: ${J([bare.counts, bare.error])}`);
  ok(whole(plain) && plain.counts.copies > 0 && Object.values(plain.frames).every((f) => !wheel(f).ok), `no-c3dsheet draws, and no wheel: ${J([plain.counts, plain.error])}`);
  ok(stock.standIn !== null && stock.asked > 0 && stock.touched === 0 && !stock.core1 && stock.native === null && !stock.used.some((x) => /C3DBOOT|C3DSHEET|SMAPHF/.test(x)), `the default session: S-C3D is asked, the core and CPU 1 are not there: ${J([stock.standIn, stock.asked, stock.touched, stock.core1])}`);
  ok(Object.values(stock.frames).every((f) => !wheel(f).ok), 'and has no wheel of this drawing');
  notes.push(J(Object.fromEntries(Object.entries(R).map(([k, r]) => [k, { counts: r.counts, asked: r.asked, standIn: r.standIn, error: r.error }]))));
  return { checks: t.checks, bad: t.bad, notes };
}

// a player with the driver's tasks, and its inputs given through the player, so that its log has them
// --frames DIR: a frame as a PNG
async function save(dir, name, [w, h, px]) {
  if (!dir) return;
  const { pngRgba } = await import('../host/server.mjs'), { writeFileSync } = await import('node:fs');
  writeFileSync(`${dir}/${MODEL}-${name}.png`, pngRgba(w, h, Uint8Array.from({ length: 4 * w * h }, (_, i) => (px[i >> 2] >>> [16, 8, 0, 24][i & 3]) & 255)));
}
async function driver() {
  const { loadImage, loadBlock, loadNandBin, createHash } = await import('../checks/lib/env.mjs'), { memoryCard } = await import('../src/lab/sdcard.mjs');
  const { ycc_to_rgb } = await import('../src/lab/display.mjs');
  const nand = await loadNandBin({ any: true });
  const player = (a = {}, env = {}) => new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, c3d: 'model', ...a },
    { rom: loadImage(), resBlock: loadBlock(), nand, createHash, wallClock: () => performance.now() / 1000, card: memoryCard({}), ...env });
  const shot = (pl) => { const [w, h, ycc] = pl.session.frame('boundary'); return [w, h, Uint32Array.from(ycc, (v) => { const [R, G, B] = ycc_to_rgb(v & 0xffffff); return (R << 16 | G << 8 | B) >>> 0; })]; };
  const copies = (pl) => pl.session.lab.sim.m.devices.c3d.counts.copies;
  let seq = 0;
  const idle = (pl, ms) => pl.session.idle_slice(pl.session.lab.lab_time() + ms * 1e6);
  const give = (pl, inp, ms) => { pl.apply({ ...inp, seq: seq++, t_wall: 0 }); if (pl.phase === 'error') throw new Error(pl.error); idle(pl, ms); };
  const keys = (pl, list) => { for (const k of list) if (typeof k === 'number') idle(pl, k); else { give(pl, { type: 'key', id: k, action: 'down' }, 150); give(pl, { type: 'key', id: k, action: 'up' }, 500); } };
  // n steps, one at a time; a step the GUI has not read is an error
  const dial = (pl, id, n) => { for (let k = 0; k < Math.abs(n); k++) { give(pl, { type: 'dial', id, detents: Math.sign(n) }, STEP_MS); if (pl.input_error) throw new Error(pl.input_error); } };
  return { player, shot, copies, idle, give, keys, dial };
}

// Color Creator left and opened again, playback, the camera off and on, the whole of it replayed from its log, and a
// screen whose lists the core's model refuses
export async function c3dAgain(dir = null) {
  const t = tester(), { ok } = t, J = JSON.stringify, notes = [];
  const { player, shot, copies, idle, give, keys, dial } = await driver(), { wheel } = lookAt();
  const pl = player(), shots = {}, drawn = {};
  const note = (name) => { shots[name] = shot(pl); drawn[name] = copies(pl); };
  let last = null, log = null, error = null, count = 0, until = 0;
  try {
    pl.open_session();
    idle(pl, 1500);
    keys(pl, SCREEN[MODEL].keys); dial(pl, 'main', 2); note('open');
    keys(pl, ['s1', 900]); note('left');
    keys(pl, AGAIN[MODEL]); note('again');
    dial(pl, 'main', 1); note('turned');
    keys(pl, ['play', 1500]); note('play');
    keys(pl, ['s1', 900]);
    for (const value of [0, 1]) pl.apply({ type: 'control', op: 'power', value, seq: 1e6 + value, t_wall: 0 });
    idle(pl, 1500);
    keys(pl, SCREEN[MODEL].keys); dial(pl, 'main', 1); note('power');   // the settings are not kept here (no S-NVRAM): the first opening's keys
    last = shots.power; count = copies(pl); until = pl.session.lab.lab_time();
    log = J(pl.session_doc());
  } catch (e) { error = e.message.slice(0, 400); } finally { try { pl.close_session(); } catch { /* closed */ } }
  const wheels = Object.fromEntries(Object.entries(shots).map(([k, f]) => [k, wheel(f).ok]));
  for (const [n, f] of Object.entries(shots)) await save(dir, `again-${n}`, f);
  notes.push(J([wheels, drawn]));
  ok(error === null && J(wheels) === J({ open: true, left: false, again: true, turned: true, play: false, power: true }), `opened, left, opened again, a dial, playback, the camera off and on: ${error ?? J(wheels)}`);
  ok(drawn.left === drawn.open && drawn.again > drawn.left && drawn.turned > drawn.again && drawn.play === drawn.turned, `frames drawn only while it is open: ${J(drawn)}`);
  ok(!error && shots.again[2].some((v, i) => v !== shots.turned[2][i]), 'the dial moves the handle after it was opened again');
  if (error) return { checks: t.checks, bad: t.bad, notes };
  // the same from the log
  const re = player({ replay: 'd/session.json' }, { readReplay: () => log });
  let same = null, why = null;
  re.stopping = () => { if (re.session && same === null) { re.session.idle_slice(until); same = [shot(re), copies(re)]; } return true; };   // the time after the last input is not in a log
  try { re.run(); } catch (e) { why = e.message.slice(0, 400); }
  ok(why === null && same !== null && same[1] === count && same[0][2].every((v, i) => v === last[2][i]), `its log replayed ends in the same picture: ${why ?? re.error ?? J([same?.[1], count])}`);
  // the mode dial at ART: the Art Filter's lists are not modelled
  const art = player();
  let said = null;
  // the model's refusal parks core 1. The session raises it at once from an idle turn of core 1, else at the next step's
  // end: so its own state is waited for, then a key pressed where nothing was raised yet
  try {
    art.open_session(); idle(art, 1500); art.session.switch_input('mode_dial', 2);
    for (let k = 0; k < 30 && !art.session.cpu1.problem(); k++) idle(art, 100);
    art.session.key('menu', 'down');
  } catch (e) { said = e.message; }
  const refused = art.session?.lab.sim.m.devices.c3d.refused ?? null;
  try { art.close_session(); } catch { /* closed */ }
  ok(refused !== null && said?.includes(refused), `a screen the model refuses ends the session with the model's reason: ${said}`);
  return { checks: t.checks, bad: t.bad, notes };
}

// a long session: Color Creator opened OPENINGS times, with its dials, the menu, playback, a dial on the shooting screen and
// a picture between, and the camera off and on in the middle; the library's memory the same at every opening
// What the library holds while it is open: as much as at the first opening, or ONE_LESS where the screen was opened at
// Vivid +3, its highest, and has shown no other since (X, the three). The drawing has a circle fewer at +3 (X); that
// the library makes it at the first frame that needs it and then keeps it is inferred (I). at: [the memory, whether every
// frame since the opening was at +3, which the test knows from its own dial steps]
const ONE_LESS = [[2, 1, -124], [0, 0, -144]];         // of each heap: blocks, those in use, free bytes
const VIVID = [-4, 3];                                 // its range (X, the three)
function held(usual, at) {
  const J = JSON.stringify, less = { users: 1, heaps: usual.heaps.map((h, i) => h && h.map((v, k) => v - ONE_LESS[i][k])) };
  const off = at.flatMap(([m, top], i) => (J(m) === J(top ? less : usual) ? [] : [[i, top, m]]));
  return { ok: usual.users === 1 && usual.heaps.every((h) => h?.[1] > 0) && off.length === 0, usual, off, at_top: at.filter(([, top]) => top).length };
}

export async function c3dRepeat(dir = null) {
  const t = tester(), { ok } = t, J = JSON.stringify, notes = [];
  const { player, shot, copies, idle, give, keys, dial } = await driver(), { wheel, ring, rgb, far, DIRS } = lookAt();
  // [blocks, those in use, free bytes] of each heap, and the users; null for a list that is not one
  const memory = (pl) => {
    const sim = pl.session.lab.sim, [heads, users] = HEAP[MODEL];
    const heap = (head) => { let n = 0, used = 0, free = 0; for (let b = sim.u32(head + 4); b !== head; b = sim.u32(b + 4)) { if (++n > 10000 || !b) return null; if (sim.u32(b + 28) === 1) free += sim.u32(b + 24); else used++; } return [n, used, free]; };
    return { users: sim.u32(users), heaps: [heap(heads), heap(heads + 12)] };
  };
  const between = [(pl) => { keys(pl, ['menu', 900, 'down', 'menu', 900]); }, (pl) => { keys(pl, ['play', 1500, 'play', 900]); }, (pl) => { dial(pl, 'main', 1); dial(pl, 'sub', -1); }, (pl) => { keys(pl, ['s1', 's2', 2500]); }];
  const run = async (pl, times) => {
    const r = { open: [], drawn: [], closed: [], wheels: 0, opened: 0, missing: [], late: [], top: [], middle: [], sends: [], steps: 0, error: null };
    let vivid = 0;                                     // where the dial has it, by its steps on this screen
    try {
      pl.open_session();
      idle(pl, 1500);
      // with the lens focused once: the first S1's focus changes the scene's blur, and each opening is compared with the
      // screen after an S1
      const scene = () => { give(pl, { type: 'scene', change: { liveview: true, preset: 'grey' } }, 500); keys(pl, ['s1', 900]); };
      scene();
      for (let i = 0; i < times; i++) {
        const before = copies(pl);
        keys(pl, i % OFF_AFTER ? AGAIN[MODEL] : SCREEN[MODEL].keys);   // the settings are not kept over the power cycle (no S-NVRAM)
        // between two frames, the first one out: within a frame the library gives blocks back and takes them again (X)
        let late = 0;
        while ((copies(pl) === before || pl.session.lab.sim.m.devices.c3d.counts.fills !== copies(pl)) && late < 200) { idle(pl, 10); late++; }
        r.late.push(late); r.open.push(memory(pl)); r.top.push([vivid === VIVID[1]]);
        const now = shot(pl), o = wheel(now, 1);
        r.opened += o.ok;
        if (!o.ok) { r.missing.push([i, o]); await save(dir, `repeat-open-${i}`, now); }
        const turn = i % 5 - 2 || 3;
        dial(pl, 'main', turn); dial(pl, 'sub', i % 2 ? 1 : -1);
        vivid = Math.max(VIVID[0], Math.min(VIVID[1], vivid + turn)); r.top[i].push(r.top[i][0] && turn > 0);
        const f = shot(pl), w = wheel(f, 1);
        r.wheels += w.ok;
        if (!w.ok) { r.missing.push([i, w]); await save(dir, `repeat-${i}`, f); }
        r.drawn.push([memory(pl), copies(pl) - before]);
        keys(pl, ['s1', 900]);
        r.closed.push(memory(pl));
        // the live view through the drawing's middle, against the screen it closes to: whole, or one even share of it where
        // the wheel is the grey colour's, which has a shade there (0.8, X). [the share, how many points have it (the dots
        // and the handle may cover a few), the brightest value there without the drawing]
        const bare = shot(pl), at = ring(BETWEEN, DIRS).map(([x, y]) => [rgb(f, x, y), rgb(bare, x, y)]);
        const shares = at.flatMap(([a, b]) => a.map((v, k) => v / b[k])).sort((a, b) => a - b), share = shares[shares.length >> 1];
        r.middle.push([+share.toFixed(2), at.filter(([a, b]) => a.every((v, k) => Math.abs(v - share * b[k]) <= 3)).length, Math.max(...at.flatMap(([, b]) => b))]);
        between[i % between.length](pl);
        if (i === OFF_AFTER - 1) { r.sends.push(pl.session.c3d.status().sends); for (const value of [0, 1]) pl.apply({ type: 'control', op: 'power', value, seq: 1e6 + value, t_wall: 0 }); idle(pl, 1500); scene(); vivid = 0; }
      }
      r.sends.push(pl.session.c3d.status().sends);
      r.lab_s = Math.round(pl.session.lab.lab_time() / 1e9);   // the second session's
    } catch (e) { r.error = `opening ${r.open.length}: ${e.message.slice(0, 400)}`; } finally { r.inputs = pl.log_count; try { pl.close_session(); } catch { /* closed */ } }
    return r;
  };
  const r = await run(player(), OPENINGS), same = (a) => a.length > 0 && a.every((x) => J(x) === J(a[0]));
  notes.push(J({ ...r, open: [...new Set(r.open.map(J))].map((x) => [x, r.open.flatMap((o, i) => J(o) === x ? [i] : [])]), drawn: [...new Set(r.drawn.map(J))], closed: [...new Set(r.closed.map(J))] }));
  ok(r.error === null && r.open.length === OPENINGS && r.opened === OPENINGS && r.wheels === OPENINGS, `opened ${r.open.length} times, the wheel there ${r.opened} times, and after the dials ${r.wheels} times: ${r.error}`);
  ok(r.middle.length === OPENINGS && r.middle.every(([share, n, v]) => share > 0.75 && share < 1.02 && n >= 8 && v > 100), `the live view shows evenly through the drawing's middle at every opening, after a picture too: ${J(r.middle)}, of ${DIRS.length} points`);
  const kept = held(r.open[0], r.open.map((m, i) => [m, r.top[i]?.[0]])), after = held(r.open[0], r.drawn.map(([m], i) => [m, r.top[i]?.[1]]));
  ok(kept.ok && kept.at_top > 0, `the drawing takes the same memory of the library at every opening, but the known less where it opens at Vivid +3: ${J(kept)}`);
  ok(after.ok && after.at_top > 0 && r.drawn.length === r.open.length && r.drawn.every(([, n]) => n >= 3), `and after the dials, the less only where it stayed at +3: ${J(after)}, ${J(r.drawn.map(([, n]) => n))} frames`);
  ok(r.closed.length === OPENINGS && same(r.closed) && r.closed[0].users === 0 && r.closed[0].heaps.every((h) => h && h[1] === 0 && h[2] > 0), `and all of it is given back at every close, no block in use: ${J([...new Set(r.closed.map(J))])}`);
  ok(r.sends.length === 2 && r.sends.every((s) => J(Object.keys(s)) === J([`0x${EXE_QUEUE[MODEL].toString(16)} command 2`])) && r.sends.reduce((n, s) => n + Object.values(s)[0], 0) === OPENINGS, `the driver's own synchronous sends are its ends alone, one a close: ${J(r.sends)}`);
  // the control: the lab answers the end, and the memory stays taken
  const c = await run(player({ x_mutant: 'no-c3dend' }), 2);
  notes.push(J(c));
  ok(c.error === null && c.wheels === 1 && c.closed[0].users > 0 && c.closed[0].heaps.some((h) => h?.[1] > 0) && !same(c.open), `no-c3dend: the memory is not given back and the second opening has no wheel: ${c.error ?? J([c.wheels, c.closed, c.open])}`);
  return { checks: t.checks, bad: t.bad, notes };
}

// the start's and the loader's rules (src/fw/facts-c3d.mjs c3dStart, resLoaderEntry, resLoaderOutside), the option's and the
// flash reads' refusals (src/lab/c3dnative.mjs), firmware-free: a block with their forms, and one edit per refusal
// the flash layer's two sides with nothing below them, for one 8-byte access at 0x1000: 'N bytes' or the refusal's text
function flashSides(c, C3dNative, below = null) {
  let hook = null, stop = null;
  const got = [], write = (a, b) => { got.push(`${b.length} bytes`); }, lab = { hooks: { has: () => below !== null }, hook: (a, f) => { hook = f; }, wrap: (a, make) => { hook = make(below); }, sim: { write } };
  const n = Object.assign(Object.create(C3dNative.prototype), c, { access: { access: 0x5003b76c }, lab, reads: [0, 0], s: { cpu1: { add_stop: (a, f) => { stop = f; }, finish: () => null } } });
  n.serve_flash();
  const one = (run) => { got.length = 0; try { return run() ?? got[0]; } catch (e) { return `${e.constructor.name}: ${e.message}`; } };
  return { cpu0: (op) => one(() => hook({ finish: () => null }, { a0: 0, a1: 0x1000, d0: 8, d1: op, mdr: 0x50000000 })),
    cpu1: (op) => one(() => stop({ R: Object.assign(Array(16).fill(0), { 0: 8, 1: op, 5: 0x1000, 11: 0x50000000 }), write, park: (why) => why })) };
}
export async function c3dStartUnits() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { c3dStart, c3dExeQueue, resLoaderEntry, resLoaderOutside } = await import('../src/fw/facts-c3d.mjs'), { C3dNative, c3dRefusal, placed } = await import('../src/lab/c3dnative.mjs');
  const { FirmwareError } = await import('../src/lab/errors.mjs');
  const BASE = 0x60021020, TAST = 0x5100, L = 0x2000, LOAD = 0x44000000, NAMES = { C3D: 0x7001, C3D_EXE_BRIDGE: 0x7011, C3D_EXE: 0x7031, C3D_UPDATE: 0x7041, DMP_RD_MGR: 0x7061 }, S = 0x4100, INITS = [0x5200, 0x5210, 0x5220, 0x5230, 0x5240], WORDS = BASE + 0x7100;
  const D = (o) => 0x50000000 + o;
  const made = (edit = () => {}) => {
    const g = new Uint8Array(0x10000).fill(0xff), le = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24];
    const put = (o, ...b) => { g.set(b.flat(), o); return o + b.flat().length; }, call = (o, to, a, b) => put(o, 0xdd, le(to - o), a, b);
    put(0xb6, 0xfc, 0xdc, le(0x600210f9), 0xf0, 0xf4);
    for (const [n, o] of Object.entries(NAMES)) put(o - 1, 0, [...n].map((c) => c.charCodeAt(0)), 0);
    for (const o of [...INITS, 0x6000, L]) put(o - 3, 0xdf, 0, 0);      // each function comes after a return
    // a log mark with its argument, the five inits, the four starts
    let o = call(put(S - 48, 0xfc, 0xdc, le(BASE + 0x7061)), 0x5180, 0x00, 0x04);
    for (const i of INITS) o = call(o, i, 0x00, 0x04);
    Object.keys(NAMES).slice(0, 4).forEach((n, i) => { o = call(put(o, 0xfc, 0xac, le(WORDS + 2 * i), 0x18), TAST, 0xff, 0x00); o = call(put(o, 0xfc, 0xdc, le(BASE + NAMES[n])), 0x5180, 0x80, 0x08); });
    put(0x4800, 0xfc, 0xdc, le(BASE + NAMES.DMP_RD_MGR), 0x80, 0x02, 0x04, 0xfc, 0xdd, le(BASE + 0x6000));
    // the resource loader: its opening and a call of it, its two reads outside the update, the index read, its slots
    call(0x1800, L, 0x00, 0x04);
    put(L, 0x00, 0xfc, 0x81, le(0xa2000000), 0xfc, 0x81, le(0xa2000004), 0xfc, 0x81, le(0xa2000008));
    const read = (o, at, n) => call(put(o, 0xfc, 0xdc, le(at), 0xf1, 0xe1, 0x2c, n & 255, n >> 8, 0x2d, 0x01, 0x01), 0x5300, 0xff, 0x00);
    read(L + 0x20, 0x47a80000, 1024);
    put(read(L + 0x60, 0x40600000, 1024), 0xfc, 0x80, le(0xa2000010), 0x2d, 0xf9, 0x03);
    put(L + 0x300, 0xfc, 0xdc, le(LOAD), 0x2c, 0x00, 0x08);
    const slot = (o, at) => put(o, 0xfc, 0xcc, le(at), 0xdd, le(0x5400 - o - 6), 0, 0, 0xfc, 0x81, le(0xa2000020), 0xfc, 0xa4, le(0xa2000024), 0xfc, 0xc8, le(0x1000));
    slot(L + 0x340, 0xa4000000);
    put(L + 0x380, 0xa0, 0x00, 0xc9, 0x0b, 0xcb, 0xfc, 0xcc, le(0xa4100000), 0xca, 0x0a, 0xcb, 0xcb, 0xfc, 0xcc, le(0xa4200000));
    slot(L + 0x3c0, 0xa4300000);
    edit(g, put);
    return g;
  };
  const why = (fn) => { try { return J(fn()) ?? 'undefined'; } catch (e) { return `${e.constructor.name}: ${e.message}`; } };
  const start = (edit) => why(() => c3dStart(made(edit), D(TAST))), entry = (edit) => why(() => resLoaderEntry(made(edit), LOAD)), outside = (edit) => why(() => resLoaderOutside(made(edit), D(L)));
  const at = (k) => S - 48 + 13 + 35 + 27 * k;           // the k-th start
  const le = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24], to = (k, o) => (g) => { const c = at(0) - 7 * (INITS.length + 1 - k); g.set(le(o - c), c + 1); };   // the k-th init's call goes to o
  ok(start() === J({ inits: INITS.map(D), tasks: ['C3D', 'C3D_EXE_BRIDGE', 'C3D_EXE', 'C3D_UPDATE'].map((name, i) => ({ name, site: D(at(i)), word: WORDS + 2 * i })), manager: D(0x6000) }), `the inits, the starts and the manager are read: ${start()}`);
  ok(start((g) => { for (const n of ['C3D', 'C3D_EXE_BRIDGE', 'C3D_EXE', 'C3D_UPDATE']) g[NAMES[n]] = 0x58; }) === 'undefined', 'a block that starts none of the four gives nothing');
  for (const [what, edit, want] of [['another task in the third place', (g) => { g[NAMES.C3D_EXE] = 0x58; }, /c3dStart: the starts from .* are C3D, C3D_EXE_BRIDGE, X3D_EXE/],
    ['no C3D before the other three', (g) => { g[NAMES.C3D] = 0x58; }, /c3dStart: C3D_EXE_BRIDGE, C3D_EXE, C3D_UPDATE started from \S+, and no C3D before/],
    ['a gap between two starts', (g) => { g.copyWithin(at(3) + 1, at(3), at(4)); g[at(3)] = 0xcb; }, /c3dStart: the starts from/],
    ...INITS.map((_, k) => [`the ${k + 1}. init's call gone`, (g) => { g[at(0) - 7 * (INITS.length - k)] = 0xcb; }, new RegExp(`c3dStart: ${INITS.length - 1 - k} module inits right before the start at ${h8(D(at(0)))}, with no log mark before them, want 5`)]),
    ['a sixth init', (g) => { const o = at(0) - 42; g.copyWithin(o - 13, o - 6, o + 7); g.copyWithin(o, at(0) - 7, at(0)); }, new RegExp(`c3dStart: 6 module inits right before the start at ${h8(D(at(0)))}, want 5`)],
    ['a log mark without its argument', (g) => { g[at(0) - 48] = 0xcb; }, /c3dStart: 6 module inits .*, with no log mark before them, want 5/],
    ['an init after the block\'s end', to(3, 0x10010), /c3dStart: module init 3, 0x50010010, .*: outside the block/],
    ['an init before the block\'s start', to(3, -0x10), /c3dStart: module init 3, 0x4ffffff0, .*: outside the block/],
    ...INITS.map((_, k) => [`init ${k + 1} calling itself`, to(k + 1, at(0) - 7 * (INITS.length - k)), new RegExp(`c3dStart: module init ${k + 1}, .*: inside the calls it is read from`)]),
    ['an init at the log mark\'s argument', to(1, S - 48), /c3dStart: module init 1, .*: inside the calls it is read from/],
    ['an init at the last start\'s mark', to(5, at(3) + 26), /c3dStart: module init 5, .*: inside the calls it is read from/],
    ['an init at the manager\'s creation', to(2, 0x4800), /c3dStart: module init 2, .*: inside the calls it is read from/],
    ['an init in the middle of a function', to(2, 0x5211), /c3dStart: module init 2, 0x50005211, .*: not after a return/],
    ['one init twice', to(2, INITS[0]), /c3dStart: the module inits, DMP_RD_MGR's entry and OlyTaSt are not 7 places/],
    ...[['zero', 0, 'outside the block'], ['past the end', BASE + 0x10000, 'outside the block'], ['at its own creation', BASE + 0x4800, 'inside the calls it is read from'], ['in the middle of a function', BASE + 0x6001, 'not after a return']].map(([what, v, reason]) => [`a manager's entry ${what}`, (g) => { g.set(le(v), 0x480b); }, new RegExp(`c3dStart: DMP_RD_MGR's entry, .*: ${reason}`)]),
    ['a manager\'s creation cut off by the block\'s end', (g) => { g.copyWithin(0xfff4, 0x4800, 0x480c); g[0x4806] = 0xcb; }, /c3dStart: 0 creations of DMP_RD_MGR/],
    ...[['zero', 0], ['past the run-time copy', BASE + 0xffff], ['inside the starts', BASE + S], ['of the next task', WORDS + 2], ['at an odd address', WORDS + 1]].map(([what, v]) => [`an id word ${what}`, (g) => { g.set(le(v), at(0) + 2); }, /c3dStart: the id words of the starts from \S+ are not 4 even places/]),
    ['no creation of the manager', (g) => { g[0x4806] = 0xcb; }, /c3dStart: 0 creations of DMP_RD_MGR/],
    ['two creations of the manager', (g) => { g.copyWithin(0x4900, 0x4800, 0x4810); }, /c3dStart: 2 creations of DMP_RD_MGR/]]) ok(want.test(start(edit)), `${what} is refused by name: ${start(edit)}`);
  ok(entry() === J(D(L)) && outside() === J([{ at: 0x47a80000, n: 1024 }, { at: 0x40600000, n: 1024 }]), `the resource loader and its two reads outside the update: ${entry()}, ${outside()}`);
  const again = (g, to) => { g.set([0xdd, to - 0x1820 & 255, to - 0x1820 >> 8, 0, 0, 0x00, 0x04], 0x1820); };
  ok(entry((g) => { again(g, L); }) === J(D(L)), `two calls of the one loader are fine: ${entry((g) => { again(g, L); })}`);
  const two = entry((g) => { g.copyWithin(L + 0x100, L, L + 0x90); again(g, L + 0x100); });
  ok(two.includes('resLoaderEntry: calls go to 2 openings') && two.endsWith(`want 1: ${h8(D(L))}, ${h8(D(L + 0x100))}`), `two loaders are refused, both named: ${two}`);
  ok(/resLoaderEntry: no call goes to a loader's opening/.test(entry((g) => { g[0x1800] = 0xcb; })), 'a loader nothing calls is refused by name');
  for (const [what, edit, want] of [['that returns right after its opening', (g) => { g.set([0xdf, 0x00, 0x04], L + 19); }, 'its instructions do not run to that read'],
    ['that returns right before the read', (g) => { g.set([0xdf, 0x00, 0x04], L + 0x2f0); }, 'its instructions do not run to that read'],
    ['that is not after a return', (g) => { g[L - 3] = 0xcb; }, 'not after a return']]) {
    const x = entry(edit); ok(x.includes(`resLoaderEntry: the loader's opening at ${h8(D(L))} before the index read at ${h8(D(L + 0x300))}: ${want}`), `a loader ${what} is refused by name: ${x}`);
  }
  ok(/resLoader: 0 index reads/.test(entry((g) => { g[L + 0x300] = 0xcb; })), 'and one without its index read');
  ok(/resLoaderOutside: of the 2 reads .*, 0 look for a tag/.test(outside((g) => { g[L + 0x60 + 21] = 0xcb; })) && /resLoaderOutside: of the 1 reads/.test(outside((g) => { g[L + 0x20] = 0xcb; })), 'and one whose tagged read, or the read before it, is not there');
  for (const [what, edit, want] of [['after a return', (g) => { g.set([0xdf, 0x00, 0x04], L + 0x50); }, /of the 1 reads .*, 0 look for a tag/], ['of nothing', (g) => { g.set([0, 0], L + 0x29); }, /are not two places of the flash/],
    ['outside the flash', (g) => { g.set(le(0x48000000), L + 0x22); }, /are not two places of the flash/], ['of one place twice', (g) => { g.set(le(0x47a80000), L + 0x62); }, /are not two places of the flash/],
    ['too short for its tag', (g) => { g.set([0xf9, 0x03], L + 0x69); }, /are not two places of the flash/]]) ok(want.test(outside(edit)), `a read ${what} is refused by name: ${outside(edit)}`);
  // the lab's own errors of them
  const rule = (m) => () => { throw m; };
  ok(why(() => placed(rule(new Error('x: y')))) === 'FirmwareError: --c3d model: x: y' && why(() => placed(rule(new TypeError('z')))) === 'TypeError: z', 'a rule\'s refusal is a FirmwareError, a bug stays one');
  ok(/^FirmwareError: --c3d model: /.test(why(() => new C3dNative({ lab: { image: made() } }))), 'and so is that of a block the start is not in');
  // --repeat's rule of the memory at the openings
  const full = { users: 1, heaps: [[4, 2, 1000], [2, 1, 2000]] }, less = { users: 1, heaps: [[2, 1, 1124], [2, 1, 2144]] }, leak = { users: 1, heaps: [[5, 3, 876], [2, 1, 2000]] };
  ok(held(full, [[full, false], [full, false], [less, true]]).ok && ![[[leak, false]], [[less, false]], [[full, true]], [[{ users: 2, heaps: full.heaps }, false]]].some((m) => held(full, m).ok), 'the memory held: a block more, less where it did not open at +3, no less where it did, and a second user are each found');
  // C3D_EXE's queue: the block's task table, C3D's queue, and CPU 1's run of queues by id from 1
  const names = (edit = () => {}) => {
    const g = new Uint8Array(0x1000), rec = (o, n, id) => { g.set([...n].map((c) => c.charCodeAt(0)), o); g[o + 24] = id & 255; g[o + 25] = id >> 8; };
    rec(0x100, 'C3D', 0x43); rec(0x11a, 'C3D_EXE', 2); rec(0x200, 'C3D', 158);
    ['A_ONE', 'C3D_UPDATE', 'C3D_EXE', 'A_FOUR'].forEach((n, i) => rec(0x300 + 26 * i, n, i + 1));
    edit(g, rec);
    return why(() => c3dExeQueue(g, 158));
  };
  ok(names() === J(0x1003) && /c3dExeQueue: 0 records of C3D's queue 158/.test(names((g) => { g[0x200] = 0x58; })) && /and no C3D_EXE after it/.test(names((g) => { g[0x334] = 0x58; })) && [(g) => { g[0x318] = 9; }, (g) => { g[0x34c] = 0; }].every((e) => /not in a run by id from 1/.test(names(e))), `C3D_EXE's queue by its name: ${names()}`);
  for (const [what, edit, want] of [['a second C3D_EXE after C3D\'s record', (g, rec) => rec(0x500, 'C3D_EXE', 1), /1 records of C3D's queue 158, want 1, and 2 C3D_EXE after it/], ['a run that begins before C3D\'s record', (g, rec) => { rec(0x200, 'X', 1); rec(0x21a, 'C3D', 158); rec(0x234, 'C3D_EXE', 3); g[0x334] = 0x58; }, /not in a run by id from 1 after C3D's/],
    ['a record of the run without a name', (g) => g.fill(0, 0x300, 0x318), /not in a run by id from 1/], ['a name with bytes after its end', (g) => { g[0x310] = 1; }, /not in a run by id from 1/], ['an id of more than 12 bits', (g) => { g[0x34d] = 0x10; }, /\(id 4099\) is not in a run by id from 1/]]) ok(want.test(names(edit)), `${what} is refused by name: ${names(edit)}`);
  // the driver's own synchronous sends: to C3D_EXE's queue alone, from its tasks alone
  const lt = { tid: 1, tcb: (id) => 0x1000 + id, current: () => 0x1043 }, n = Object.assign(Object.create(C3dNative.prototype), { s: { opts: {}, lab: { lt } }, own: [0x43], sends: {}, exe_queue: 0x100f });
  ok(n.own_send(0x100f, 2) === true && J(n.sends) === J({ '0x100f command 2': 1 }) && /^FirmwareError: H-C3DBOOT: a synchronous send of the C3D driver's to queue 0x1d command 6: only C3D_EXE's, 0x100f, is known/.test(why(() => n.own_send(0x1d, 6))) && J(n.sends) === J({ '0x100f command 2': 1 }), `the driver's send to another queue is refused by name: ${why(() => n.own_send(0x1d, 6))}`);
  lt.current = () => 0x1099;
  ok(n.own_send(0x100f, 2) === false && n.own_send(0x1d, 6) === false, 'another task\'s sends are not the driver\'s');
  // the option
  const body = c3dRefusal('model', 'auto');
  ok(c3dRefusal('stand-in', 'auto') === null && /c3d "native": stand-in or model/.test(c3dRefusal('native', 'auto')) && (SCREEN[MODEL] ? body === null && /CPU 1's/.test(c3dRefusal('model', 'stand-in')) : new RegExp(`${MODEL}'s C3D core is not modelled`).test(body)), `the option's refusals: ${body}`);
  // the flash reads: erased flash for the two known reads while the loader runs, and for nothing else
  const c = Object.assign(Object.create(C3dNative.prototype), { nand: { read: (a, n) => (a === 0x1000 ? new Uint8Array(n).fill(7) : null) }, outside: [{ at: 0x47a80000, n: 1024 }, { at: 0x40600000, n: 1024 }], loading: true, erased: [] });
  const flash = (a, n, op = 0x101) => why(() => { const b = c.flash(a, n, op); return b === null ? null : [b.length, b[0]]; });
  ok(flash(0x1000, 8) === '[8,7]' && flash(0x47a80000, 1024) === '[1024,255]' && flash(0x40600000, 1024) === '[1024,255]' && J(c.erased) === J([['0x47a80000', 1024], ['0x40600000', 1024]]), `the update's bytes, and erased flash at the two reads: ${J(c.erased)}`);
  ok([[0x47a80000, 512], [0x47a80400, 1024], [0x50000000, 1024]].every(([a, n]) => new RegExp(`^FirmwareError: S-C3DSHEET: the resource loader reads ${n} bytes at 0x${a.toString(16)}, which the update does not hold`).test(flash(a, n))) && c.erased.length === 2, `another length or place is refused by name: ${flash(0x47a80400, 1024)}`);
  c.loading = false;
  ok(flash(0x47a80000, 1024) === 'null' && flash(0x9999, 0) === '[0,null]', 'after the loader neither is erased flash, and a read of nothing is answered');
  // the access's other operations, each left to what is below, at an address the update holds, on both CPUs
  const other = [0x100, 0x102, 0x1ff, 0x200, 0x201, 0, 0x10100, 0x10101, 0xdead0101];
  ok(other.every((op) => flash(0x1000, 8, op) === 'null' && flash(0x1000, 0, op) === 'null'), `no operation but 0x101 is answered: ${other.map((op) => flash(0x1000, 8, op))}`);
  const sides = flashSides(c, C3dNative), withFs = flashSides(c, C3dNative, (h, r) => `below: 0x${r.d1.toString(16)}`);
  ok(sides.cpu0(0x101) === '8 bytes' && sides.cpu1(0x101) === '8 bytes' && other.every((op) => [sides.cpu0(op), sides.cpu1(op)].every((x) => x.includes(`S-C3DSHEET: flash access 0x${op.toString(16)} of 8 bytes at 0x00001000`))) && sides.cpu1(0x1ff).includes('only its read 0x101 is answered'),
    `and each is refused by name on CPU 0 and on CPU 1: ${sides.cpu0(0xdead0101)}; ${sides.cpu1(0x10100)}`);
  ok(withFs.cpu0(0x101) === '8 bytes' && withFs.cpu0(0x102) === 'below: 0x102', 'and where the file layer\'s stand-in is below, it gets them');
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2).filter((x, i, all) => all[i - 1] !== '--frames'), ['--default', '--session', '--again', '--repeat', '--frames']);
  if (process.argv.includes('--default')) {
    const r = await c3dDefault();
    for (const b of r.bad) console.log('  FAIL', b);
    console.log(`the default session and ${MODEL}'s C3D core: ${r.checks - r.bad.length}/${r.checks} checks${r.said ? `; asked of C3D: ${r.said}` : ''}`);
    process.exit(r.bad.length ? 1 : 0);
  }
  const argv = process.argv.slice(2);
  if (argv.includes('--again') || argv.includes('--repeat')) {
    const k = argv.indexOf('--frames'), r = await (argv.includes('--repeat') ? c3dRepeat : c3dAgain)(k < 0 ? null : argv[k + 1]);
    for (const x of r.notes) console.log('  ', x);
    for (const x of r.bad) console.log('  FAIL', x);
    console.log(`Color Creator ${argv.includes('--repeat') ? 'many times' : 'again'} on ${MODEL}'s C3D core: ${r.checks - r.bad.length}/${r.checks} checks`);
    process.exit(r.bad.length ? 1 : 0);
  }
  if (argv.includes('--session')) {
    const k = argv.indexOf('--frames'), r = await c3dSession(k < 0 ? null : argv[k + 1]);
    for (const x of r.notes) console.log('  ', x);
    for (const x of r.bad) console.log('  FAIL', x);
    console.log(`Color Creator on ${MODEL}'s C3D core: ${r.checks - r.bad.length}/${r.checks} checks`);
    process.exit(r.bad.length ? 1 : 0);
  }
  const sets = [['c3d', c3dUnits()], [`c3d on ${MODEL}'s machine`, c3dBoardUnits()], ['its start\'s rules', await c3dStartUnits()]];
  for (const [name, { checks, bad }] of sets) { for (const b of bad) console.log('  FAIL', b); console.log(`${name}: ${checks - bad.length}/${checks} checks`); }
  process.exit(sets.some(([, r]) => r.bad.length) ? 1 : 0);
}
