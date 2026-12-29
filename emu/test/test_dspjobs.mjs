// The image engine's jobs as functions (src/dev/ndsp/jobs.mjs, hires.mjs, handhires.mjs; docs/hle-gaps/4.6.md 4.6.43) against their
// programs on the interpreter, from the user's own firmware
//   node emu/test/test_dspjobs.mjs [small|hires|hand|place]...     (OM_EMU_MODEL=E143, E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { job10, job12, job14, job15, job16 } from '../src/dev/ndsp/jobs.mjs';
import { job8 } from '../src/dev/ndsp/hires.mjs';
import { job11, job13 } from '../src/dev/ndsp/handhires.mjs';
import { GROUP, PACKING, pack, unpack } from '../src/dev/ndsp/pack.mjs';
import { WIDE, byFunction, byProgram, constants, memoryOf, windowOf } from './dspcases.mjs';
import { program, run as coreRun, sequence } from './ndspjobs.mjs';
import { notRun } from './testrun.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const none = () => { if (['E143', 'E146', 'E147'].includes(MODEL)) return false; notRun('the DSP\'s jobs as functions', `${MODEL} has no such engine in the lab`); return true; };
const IN = 0x90000000, STEP = 0x1000000, area = (k) => IN + k * STEP, UNTOUCHED = 0xaa;
const bytes = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength), blank = (n) => new Uint8Array(n).fill(UNTOUCHED);
const differ = (a, b) => { let n = 0; a.forEach((x, i) => { n += x !== b[i]; }); return n; };
export const packedAs = (mode, v) => { const out = new Uint8Array(v.length / PACKING[mode].per * GROUP); pack(mode, v, out); return out; };

// the function's output is the program's, byte for byte, what neither writes with it; `least`: bytes the program wrote; of a
// function in a list, [f, but], `but` clears in both what is not compared
function same({ ok }, name, n, f, areas, windows, out, least, ...more) {
  const [fn, but] = [f].flat(), a = byProgram(n, areas, windows, out), b = byFunction(fn, areas, windows, out, ...more);
  if (but) for (const g of [...a.got, ...b.got]) but(g);
  a.got.forEach((g, k) => {
    const wrote = g.reduce((m, x) => m + (x !== UNTOUCHED), 0), off = differ(g, b.got[k]);
    if (off && globalThis.WHERE) globalThis.WHERE(name, g, b.got[k]);
    ok(off === 0 && wrote >= least, `${name}, output ${k}: ${off} of ${g.length} bytes differ, ${wrote} written by the program`);
  });
  return a;
}

export function dspSmall() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  // what a session says of these jobs: read, and functions the stand-ins do not use; the core's assumptions, each by name
  for (const n of ['H-DSPMODEL', 'A-HIRESCOMP-1', 'A-HANDCOMP-1']) ok(/src\/dev\/ndsp\//.test(STAND_INS[n]) && /4\.6\.43/.test(STAND_INS[n]) && !/not read/.test(STAND_INS[n]), `the row ${n} says that the programs are read`);
  ok(['a second result', 'sum still on its way', 'rounds half up', 'job 10'].every((x) => STAND_INS['A-NDSP-1'].includes(x)), 'the row A-NDSP-1 names the core\'s three assumptions');
  const rnd = sequence(7), noise = (n, span, C = Uint16Array) => C.from({ length: n }, () => rnd(span));
  // 15 and 16: two frames added, then the mean of 2 and of 3 in 16 and in 8 bits
  { const w = 320, h = 16, P = 384, frames = [0, 1].map(() => noise(P * h, 65536)), sum = { address: area(3), size: 4 * P * h };
    const win = (first, s) => [windowOf([[0, s], [4, sum.address], [8, 2 * P], [12, 4 * P], [16, w], [20, h], [24, first]])];
    const areas = [{ address: area(0), bytes: bytes(frames[0]) }, { address: area(1), bytes: bytes(frames[1]) }, { address: sum.address, bytes: blank(sum.size) }];
    const one = same(t, 'job 15, the first frame', 15, job15, areas, win(1, area(0)), sum, 4 * w * h * 0.9);
    areas[2] = { address: sum.address, bytes: one.got[0] };
    const two = same(t, 'job 15, the second', 15, job15, areas, win(0, area(1)), sum, 4 * w * h * 0.9);
    ok(differ(one.got[0], two.got[0]) > w * h, 'control: the second frame changes the sum');
    for (const count of [2, 3]) for (const flag of [1, 0]) {
      const mean = { address: area(4), size: (flag + 1) * P * h };
      same(t, `job 16, ${count} frames in ${flag ? 16 : 8} bits`, 16, job16, [{ address: sum.address, bytes: two.got[0] }, { address: mean.address, bytes: blank(mean.size) }],
        [windowOf([[0, mean.address], [4, sum.address], [8, (flag + 1) * P], [12, 4 * P], [16, w], [20, h], [24, count], [28, flag]])], mean, (flag + 1) * w * h * 0.9);
    }
    for (const [n, f] of [[15, job15], [16, job16]]) {
      let said = 'nothing';
      try { byFunction(f, areas, [windowOf([[0, area(0)], [4, sum.address], [8, 2 * P], [12, 4 * P], [16, 328], [20, h], [24, 1]])], sum); } catch (e) { said = e.message; }
      ok(said.includes(`job ${n}: a width of 328`), `job ${n} refuses a width that is no multiple of 32 by name: ${said}`);
    } }
  // 10: the first frame, the window that fills and a full one, for counts on both sides of a power of two
  { const w = 448, h = 8, row = w / 14 * 16, size = row * h, clips = [900, 1025, 700, 1025, 1025, 800, 1025, 600];
    const frames = [0, 1].map(() => packedAs(6, noise(w * h, 512))), sumIn = Uint16Array.from({ length: 2 * w * h }, (_, i) => ((i >> 5) & 1 ? 0 : 2048 + rnd(900)));
    const areas = [{ address: area(0), bytes: frames[0] }, { address: area(1), bytes: frames[1] }, { address: area(2), bytes: bytes(sumIn) }, { address: area(3), bytes: blank(4 * w * h) }, { address: area(4), bytes: blank(size) }];
    const win = (N, sum, old) => { const k = N > 1 ? 15 + Math.ceil(Math.log2(N)) : 16; return [windowOf([[0x14, sum], [0x18, area(0)], [0x1c, old], [0x20, area(3)], [0x24, area(4)], [0x28, 4 * w], [0x2c, row], [0x30, w], [0x34, h], [0x38, N > 1 ? Math.floor(2 ** k / N) : 65536], [0x3c, k], ...clips.map((c, i) => [0x40 + 2 * i, c, 16])])]; };
    const out = [{ address: area(3), size: 4 * w * h }, { address: area(4), size }];
    same(t, 'job 10, the first frame', 10, job10, areas, win(4, 0, 0), out, size / 2);
    for (const N of [1, 2, 3, 4, 5, 7, 8, 16]) same(t, `job 10 of ${N}`, 10, job10, areas, win(N, area(2), area(1)), out, size / 2);
    const some = same(t, 'job 10, no frame leaves yet', 10, job10, areas, win(5, area(2), 0), out, size / 2);
    ok(differ(some.got[1], byFunction(job10, areas, win(5, area(2), area(1)), out).got[1]) > 100, 'control: the frame that leaves counts');
    // a flat frame stays as it is for every count (the rounding of A-NDSP-1)
    const LEVELS = [0, 1, 37, 200, 340, 341], flat = LEVELS.map((p) => new Uint16Array(w * h).fill(p)), wrong = [];
    for (let N = 1; N < 17; N++) LEVELS.forEach((p, k) => {
      const frame = packedAs(6, flat[k]), sums = Uint16Array.from({ length: 2 * w * h }, (_, i) => ((i >> 5) & 1 ? 0 : N * p)), k2 = N > 1 ? 15 + Math.ceil(Math.log2(N)) : 16;
      const one = [{ address: area(0), bytes: frame }, { address: area(1), bytes: frame }, { address: area(2), bytes: bytes(sums) }, areas[3], areas[4]];
      const window = [windowOf([[0x14, area(2)], [0x18, area(0)], [0x1c, area(1)], [0x20, area(3)], [0x24, area(4)], [0x28, 4 * w], [0x2c, row], [0x30, w], [0x34, h], [0x38, N > 1 ? Math.floor(2 ** k2 / N) : 65536], [0x3c, k2], ...clips.map((_, i) => [0x40 + 2 * i, 1025, 16])])];
      for (const [who, r] of [['program', byProgram(10, one, window, out)], ['function', byFunction(job10, one, window, out)]]) if (differ(r.got[1], frame)) wrong.push(`${who}, ${p} of ${N}`);
    });
    ok(wrong.length === 0, `a flat frame stays as it is through job 10 for the counts 1 to 16: ${wrong}`); }
  // 12: holes, sums past what a camera has and, on E146 and E147, the counts' bit 7; the three channels' tiles
  for (const [name, w, h, S, N, channels] of [['a camera\'s values', 448, 24, 4096, (r) => r(3), [0]], ['any sum', 448, 16, 65536, (r) => r(4), [0]], ['counts of 0 to 127, and with bit 7', 480, 16, 65536, (r) => (r(4) ? r(128) : WIDE ? 128 + r(128) : 0), [0]], ['three tiles', 3840, 8, 4096, () => 1, [0, 1, 2]], ['the camera\'s width', 10384, 8, 4096, (r) => r(3), [0, 1, 2]]]) {
    const P = w + 64, sums = noise(P * h, S), counts = Uint8Array.from({ length: P * h }, () => N(rnd)), out = { address: area(2), size: 2 * P * h };
    for (let y = 3; y < 10; y++) for (let x = 100; x < 107; x++) counts[y * P + x] = 0;      // (a hole of more than 5 x 5)
    const areas = [{ address: area(0), bytes: bytes(sums) }, { address: area(1), bytes: counts }, { address: out.address, bytes: blank(out.size) }];
    const windows = channels.map((c) => windowOf([[0x18, area(0)], [0x1c, area(0)], [0x20, area(1)], [0x24, area(1)], [0x28, area(2)], [0x2c, 2 * P], [0x30, P], [0x34, w], [0x38, h], [0x3c, WIDE ? 1408 : 1792], [0x40, 2 * P], [0x44, c], [0x48, 3]]));
    const beyond = (g) => { if (w % 32) for (let y = 0; y < h; y++) g.fill(0, 2 * (y * P + w), 2 * (y + 1) * P); };
    const r = same(t, `job 12, ${name}`, 12, [job12, beyond], areas, windows, out, w * (h - 4), { wide: WIDE });
    const other = byProgram(12, areas, windows, out, { odd: 0x5a5a }).got[0];
    beyond(other);
    ok(differ(other, r.got[0]) === 0, `job 12, ${name}: a quotient by 0 and a shift out of range do not reach the output`);
    if (channels.length === 1) ok(differ(byFunction(job12, areas, windows, out, { wide: !WIDE }).got[0], r.got[0]) > 100, `control: the other bodies' form of job 12 gives another plane (${name})`);
  }
  // 14: the camera's own widths, scale and start (each channel has its fixed share of the columns), on fewer rows
  for (const [deep, sw, sh, w, h] of WIDE ? [[0, 10384, 16, 8172, 12], [1, 10384, 16, 8172, 12]] : [[0, 10384, 16, 8172, 12]]) {
    const inP = Math.ceil(sw / 320) * 320, row = WIDE ? 2 * inP : inP / 10 * 16, planes = [0, 1, 2].map(() => noise(inP * (sh + 2), WIDE ? 16384 : 4096)), outRow = deep ? Math.ceil(w / 9) * 16 : Math.ceil(w / 10) * 16, outP = outRow + 512;
    const scale = Math.floor((10367 << 16) / 8159), start = (a, b) => Math.trunc(((a - 1) * 65536 - (b - 1) * scale) / 2), base = WIDE ? 0x28 : 0x1c, out = { address: area(3), size: outP * h };
    const windows = [0, 1, 2].map((c) => windowOf([...[area(0), area(1), area(2), area(3), row, sh, outP, w, h, scale, scale, start(sw, w), start(sh, h), c, 3].map((x, i) => [base + 4 * i, x]), ...(WIDE ? [[0x64, deep]] : [])]));
    const areas = [...planes.map((p, k) => ({ address: area(k), bytes: WIDE ? bytes(p) : packedAs(4, p) })), { address: out.address, bytes: blank(out.size) }];
    same(t, `job 14${WIDE ? ` in ${deep ? 14 : 12} bits` : ''}`, 14, job14, areas, windows, out, w * h, { wide: WIDE });
  }
  return { checks: t.checks, bad: t.bad };
}

// 8: eight small frames of a scene with an edge, flat parts, a fine pattern and a patch that moves, each frame with its own
// noise, black levels and gain, for parameters that bring each pass to work; the three channels
export function dspHires() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  const rnd = sequence(11), first = constants(8);
  const scene = (x, y, f) => { const part = x >> 6; return 900 + 4 * x + (part === 1 ? 700 * (x + y >> 2 & 1) : part === 2 ? rnd(400) : part === 3 ? 500 * (f & 1) * (y >> 3 & 1) : y > 20 + (x & 15) ? 1500 : 0) + rnd(part === 4 ? 200 : 24); };
  // (sparse dots, which leave the pattern's edge to be seen, and edges so strong that the sharp and the pattern sum pass both limits
  // where they are mixed)
  const dots = (x, y) => (x % 9 === 0 && y % 7 === 0 ? 4000 : 500 + rnd(60)), strong = (x, y) => ((x >> 4) + (y >> 3) & 1 ? 3300 : 330) + rnd(40);
  // frames of w x h, their rows P pixels apart
  const shot = (w, h, P, scene) => ({ w, h, P, frames: Array.from({ length: 8 }, (_, f) => packedAs(4, Uint16Array.from({ length: P * h }, (_, i) => Math.min(4095, scene(i % P, Math.floor(i / P), f))))) });
  const small = shot(320, 64, 320, scene), base = WIDE ? 0x354 : 0x2d0, block = base + 0x4c;
  const run = (name, { T = 40, o = 40, g = 8, x = [0, 20, 60, 150], b = [0, 40, 120, 255], s = [128, 128, 96, 0], o2 = 20, g2 = 10, white = [3900, 3000, 3000, 3700], deep = 0 }, { w, h, P, frames } = small, pictureOnly = false) => {
    const row = P / 10 * 16, W = 2 * w, H = 2 * h, WORK = (2 * h + 16) << 9, outRow = deep ? Math.ceil((W - 32) / 9) * 16 : Math.ceil((W - 32) / 10) * 16, pitch = deep ? Math.ceil(W / 9) * 16 : Math.ceil(W / 10) * 16, out = { address: area(8), size: pitch * (H - 32) };
    const windows = [0, 1, 2].map((c) => windowOf([...first, ...Array.from({ length: 9 }, (_, k) => [base + 4 * k, area(k)]), ...Array.from({ length: 8 }, (_, k) => [base + 0x24 + 4 * k, area(9) + (8 * c + k) * WORK]), [base + 0x44, row, 16], [base + 0x46, pitch, 16], [base + 0x48, w, 16], [base + 0x4a, h, 16],
      ...Array.from({ length: 32 }, (_, k) => [block + 2 * k, 240 + (k * 7 & 31), 16]), ...white.map((v, k) => [block + 64 + 2 * k, v, 16]), ...[128, 150, 181, 133, 128, 140, 170, 128].map((v, k) => [block + 72 + 2 * k, v, 16]), ...[T, o, g, 251].map((v, k) => [block + 88 + 2 * k, v, 16]),
      ...[96, 116].flatMap((at) => [...x.map((v, k) => [block + at + 2 * k, v, 16]), ...b.map((v, k) => [block + at + 8 + k, v, 8]), ...s.map((v, k) => [block + at + 12 + 2 * k, v, 16])]), [block + 136, o2, 16], [block + 138, g2, 16], [base + 0xd8, 0x30000 | c], ...(WIDE ? [[base + 0xdc, deep]] : [])]));
    const areas = [...frames.map((bytes, k) => ({ address: area(k), bytes })), { address: out.address, bytes: blank(out.size) }, { address: area(9), bytes: new Uint8Array(24 * WORK) }];
    // (the columns that fill the row's last 16 bytes are not compared where they are not the program's)
    const mode = deep ? 3 : 4, per = PACKING[mode].per, last = Math.floor((W - 32) / per) * 16, group = new Uint16Array(per);
    const beyond = (g) => { for (let at = last; at < g.length; at += pitch) { const b = g.subarray(at, at + 16); unpack(mode, b, group); group.fill(0, (W - 32) % per); pack(mode, group, b); } };
    return same(t, `job 8, ${name}`, 8, pictureOnly ? [job8, beyond] : job8, areas, windows, out, outRow * (H - 32) * 0.95, { wide: WIDE }).got[0];
  };
  const OFF = { o: 4000, o2: 4000 }, sharp = run('neither motion nor pattern', OFF), four = run('no direction', { ...OFF, T: 4095 }), motion = run('motion alone', { o2: 4000 }), pattern = run('the pattern alone', { o: 4000 }), all = run('all at work', {});
  for (const [name, a, b] of [['the direction', sharp, four], ['the motion', sharp, motion], ['the pattern', sharp, pattern], ['the pattern beside the motion', motion, all]]) ok(differ(a, b) > 1000, `control: ${name} counts: ${differ(a, b)}`);
  if (WIDE) run('all at work in 14 bits', { deep: 1 });
  const edges = shot(320, 64, 320, strong), camera = shot(5208, 40, 5360, strong);
  for (const [name, p] of [['neither motion nor pattern', OFF], ['no direction', { ...OFF, T: 4095 }], ['the pattern alone', { o: 4000 }], ['all at work', {}]]) run(`strong edges, ${name}`, p, edges);
  // the camera's own width and pitch (hirescomp.mjs FRAME), on fewer rows
  run('strong edges, rows of 5208', {}, camera);
  if (WIDE) run('strong edges, rows of 5208 in 14 bits', { deep: 1 }, camera);
  run('dots, the least width', {}, shot(118, 32, 120, dots), true); run('dots, rows of 5208', {}, shot(5208, 32, 5360, dots)); run('a width of 262, the picture alone', {}, shot(262, 36, 270, strong), true);
  // (a last tile of 16, 80 and 12 columns, and a height the program's last rows are not right for)
  for (const [width, height] of [[116, 64], [380, 64], [212, 64], [320, WIDE ? 66 : 65]]) {
    let said = 'nothing';
    try { job8(memoryOf([]), windowOf([[base + 0x48, width, 16], [base + 0x4a, height, 16]]), { wide: WIDE }); } catch (e) { said = e.message; }
    ok(said.includes(`job 8: frames of ${width} x ${height}`), `frames of ${width} x ${height} are refused by name: ${said}`);
  }
  return { checks: t.checks, bad: t.bad };
}

// 13: four planes with an edge, noise, a pattern of period 4 and places where the greens differ, in one tile and in three
export function dspHand() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  const rnd = sequence(13), up = WIDE ? 4 : 1;
  const edges = (x, y) => ((x >> 4) + (y >> 3) & 1 ? 3300 : 330) + rnd(40);    // (as job 8's; here the sums are mixed as they are)
  const run = (name, w, h, channels, { p = [40, 8, 20, 10, 20, 30, 60, 90], b = [255, 40, 120, 200], q = [16, 128, 96, 64], k = 5, m = 255, z = 96, strong = false } = {}) => {
    const P = Math.ceil(w / 32) * 32, scene = (x, y, s) => { const part = (x >> 5) % 6; return 900 + 3 * (x % 400) + (part === 1 ? 700 * (x + y >> 1 & 1) : part === 2 ? rnd(500) : part === 3 && (s === 1) ? 60 * (y >> 3 & 7) : part === 4 ? (y & 16 ? 300 * (x >> 1 & 1) : 25 * (y >> 1 & 1)) : y > 20 + (x & 15) ? 1400 : 0) + rnd(part === 5 ? 200 : 16); };
    const planes = [0, 1, 2, 3].map((s) => bytes(Uint16Array.from({ length: P * h }, (_, i) => Math.min(4095, (strong ? edges : scene)(i % P, Math.floor(i / P), s)) * up + rnd(up))));
    const outP = WIDE ? 2 * P : Math.ceil(P / 10) * 16, WORK = ((h - 21) * 3 + (h - 28) * 3) * 1024, out = [4, 5, 6].map((i) => ({ address: area(i), size: outP * (h - 28) }));
    const windows = channels.map((c) => windowOf([...Array.from({ length: 8 }, (_, i) => [4 * i, area(i)]), ...[2 * P, w, h, outP, ...p].map((x, i) => [0x20 + 2 * i, x, 16]), ...b.map((x, i) => [0x38 + i, x, 8]), ...q.map((x, i) => [0x3c + 2 * i, x, 16]), ...[k, m, z, c, 3].map((x, i) => [0x44 + 4 * i, x])]));
    const areas = [...planes.map((x, i) => ({ address: area(i), bytes: x })), ...out.map((o) => ({ address: o.address, bytes: blank(o.size) })), { address: area(7), bytes: new Uint8Array(3 * WORK) }];
    // (what the program leaves beyond the picture's w - 32 columns is not the function's: E143's in the row's last 16 bytes, E146's and E147's to the pitch's end)
    const last = Math.floor((w - 32) / 10) * 16, five = new Uint16Array(10), beyond = (g) => {
      for (let at = 0; at < g.length; at += outP) {
        if (WIDE) g.fill(0, at + 2 * (w - 32), at + outP);
        else if ((w - 32) % 10) { unpack(4, g.subarray(at + last, at + last + 16), five); five.fill(0, (w - 32) % 10); pack(4, five, g.subarray(at + last, at + last + 16)); }
      }
    };
    return same(t, `job 13, ${name}`, 13, [job13, beyond], areas, windows, out, (WIDE ? 2 * (w - 32) : (w - 32) * 1.6) * (h - 28) * 0.95, { wide: WIDE }).got;
  };
  const OFF = { p: [4000, 8, 4000, 10, 20, 30, 60, 90] }, bare = run('neither motion nor pattern', 336, 64, [0], OFF), motion = run('motion', 336, 64, [0], { p: [40, 8, 4000, 10, 20, 30, 60, 90] }), all = run('all at work', 336, 64, [0]);
  for (const [name, a, b] of [['the motion', bare[1], motion[1]], ['the pattern', motion[1], all[1]]]) ok(differ(a, b) > 1000, `control: ${name} counts: ${differ(a, b)}`);
  run('other parameters', 336, 66, [0], { p: [10, 30, 5, 40, 20, 12, 90, 90], b: [200, 90, 60, 200], q: [16, 40, -30, 64], k: 2, m: 180, z: 200 }); run('the three channels', 1296, 64, [0, 1, 2]);
  run('strong edges, neither motion nor pattern', 336, 64, [0], { ...OFF, strong: true }); run('strong edges, all at work', 336, 64, [0], { strong: true });
  for (const [width, height] of [[336, 65], [544, 64], [980, 64], [1000, 64]]) {
    let said = 'nothing';
    try { job13(memoryOf([]), windowOf([[0x22, width, 16], [0x24, height, 16]]), { wide: WIDE }); } catch (e) { said = e.message; }
    ok(said.includes(`job 13: planes of ${width} x ${height}`), `planes of ${width} x ${height} are refused by name: ${said}`);
  }
  run('strong edges, the camera\'s width', 10384, 64, [0, 1, 2], { strong: true });
  return { checks: t.checks, bad: t.bad };
}

// 11: frames of a slope with noise and patches that move, put into the four planes and their counts one after the other; the
// planes start with bytes of their own, which the first frame has to clear
const TURN = [16380, 200, 33, -200, 16380, -50, 0, 0, 16384], SAME = [16384, 0, 0, 0, 16384, 0, 0, 0, 16384], shift = (a, b) => [16384, 0, a, 0, 16384, b, 0, 0, 16384];
export function dspPlace() {
  const t = tester(), { ok } = t;
  if (none()) return t;
  const rnd = sequence(17), first = { kind: 1 }, white = [3000, 1500, 2500, 3500];
  // steps: a frame each, {kind, mats, white, own, first, flag}; [the planes' bytes the program left, the function's]
  const run = (name, w, h, steps, { cols = [[0, w]], amp = 900, base = 200, slope = 8, patch = 0, but = {} } = {}, options = {}) => {
    const P = Math.ceil(w / 10) * 10, sumP = Math.ceil((2 * w + 16) / 64) * 64, countP = Math.ceil((2 * w + 64) / 64) * 64, S = (c) => area(20 + c), N = (c) => area(30 + c), WORK = area(14);
    const frames = steps.map((_, k) => packedAs(4, Uint16Array.from({ length: P * h }, (_, i) => { const x = i % P; return Math.min(4095, base + slope * (x % 500) + (k && (x >> 5) % 3 === 1 ? patch : 0) + rnd(amp)); })));
    const window = (k, [from, to], { kind = 0, mats = [], white = [4095, 4095, 4095, 4095], own = [0, 0, 0, 0], first = [0, 0, 0, 0], flag = 0 }) => windowOf([...constants(11), ...[kind, w, h, P, sumP, countP, from, to, area(k), WORK, S(3), S(2), S(1), S(0), N(3), N(2), N(1), N(0), mats.length, ...mats.flat()].map((x, i) => [0x4c0 + 4 * i, x]),
      ...[(w >> 1) - 1, (h >> 1) - 1, w - 1, h - 1, ...white, ...(WIDE ? [...own, ...first, flag] : [])].map((x, i) => [0x578 + 4 * i, x])]);
    const areas = [...frames.map((b, k) => ({ address: area(k), bytes: b })), { address: WORK, bytes: new Uint8Array(16 * w * h + 0x80000) }, ...[0, 1, 2, 3].flatMap((c) => [{ address: S(c), bytes: blank(4 * sumP * h) }, { address: N(c), bytes: blank(2 * countP * h) }])];
    const theirs = memoryOf(areas), ours = memoryOf(areas), code = program(11);
    steps.forEach((s, k) => { for (const c of cols) coreRun(code, theirs, window(k, c, s), options); job11(ours, window(k, cols[0], { ...s, ...but }), { wide: WIDE }); });
    // (beside the picture's 2 w columns the program clears more)
    const taken = (m) => [0, 1, 2, 3].flatMap((c) => [[S(c), 4 * w, 2 * sumP], [N(c), 2 * w, countP]].map(([at, n, pitch]) => { const g = new Uint8Array(2 * h * n); for (let y = 0; y < 2 * h; y++) g.set(m.at(at + y * pitch, n), y * n); return g; }));
    const a = taken(theirs), b = taken(ours), off = a.reduce((n, x, k) => n + differ(x, b[k]), 0), put = [1, 3, 5, 7].reduce((n, k) => n + a[k].reduce((m, x) => m + (x ? 1 : 0), 0), 0);
    if (!Object.keys(but).length) ok(off === 0 && put > (steps[0].kind === 2 && steps.length === 1 ? -1 : w * h / 2), `job 11, ${name}: ${off} bytes of the sums and counts differ, ${put} places filled`);
    return { off, got: a };
  };
  const dark = { base: 300, slope: 0, amp: 200 }, three = [first, { mats: [shift(40, -24), TURN, shift(-20, 30)] }];
  run('the first frame', 408, 72, [{ ...first, white }]);
  run('the camera\'s width', 5208, 72, [first, { mats: [shift(12, 20)] }], { cols: [[0, 1920], [1920, 3840], [3840, 5208]] });
  run('planes cleared, then four frames', 408, 72, [{ kind: 2 }, { mats: [shift(8, 8)] }, { mats: [TURN] }, { mats: [shift(-30, 8)] }, { mats: [SAME, TURN] }]);
  run('no transform: nothing is added', 408, 72, [first, {}]);
  run('an enlargement and a tilt', 344, 80, [first, { mats: [[16384, 0, 0, 0, 18000, 0, 0, 0, 16384]] }, { mats: [[17000, 0, 0, 0, 16384, 0, 30, -60, 16384]] }]);
  // patches so different that no transform is taken there, and of a difference near the limit
  run('three transforms, moved patches', 408, 72, three, { ...dark, patch: 260 });
  run('one transform, moved patches', 408, 72, [first, { mats: [shift(40, -24)], white }], { ...dark, patch: 900 });
  run('three transforms, much noise', 496, 72, [first, { mats: [SAME, shift(16, 0), shift(40, -24)] }], { amp: 3000 });
  run('the three channels', 2008, 72, [first, { mats: [TURN, shift(12, 20)] }], { cols: [[0, 640], [640, 1280], [1280, 2008]] });
  const c = run('', 408, 72, three, { ...dark, patch: 260, but: { mats: [shift(40, -24), TURN] } });
  ok(c.off > 1000, `control: the third transform counts: ${c.off}`);
  run('what a lane beyond 31 gives does not reach the planes', 408, 72, three, { ...dark, patch: 260 }, { odd: 0x5a5a });
  if (WIDE) {
    const levels = { own: [64, 70, 60, 80], first: [60, 50, 70, 64] }, fine = { ...first, flag: 1 }, more = (n) => Array.from({ length: n }, (_, k) => ({ flag: 1, mats: [k % 2 ? SAME : shift(1, -1)] }));
    run('a frame of another black level', 408, 72, [first, { ...levels, white, mats: [shift(5, 7)] }]);
    run('sixteenths', 408, 72, [fine, ...more(1)]); run('sixteenths, then whole levels', 408, 72, [fine, ...more(5)], { amp: 3000 }); run('sixteenths of dark frames, until the count is full', 408, 72, [fine, ...more(8)], { base: 1, slope: 0, amp: 90 });
    run('sixteenths, planes cleared, another black level', 408, 72, [{ kind: 2, flag: 1 }, { ...more(1)[0], ...levels, white }]);
  }
  for (const [name, h, mats, why, width = 408] of [['a height of 70', 70, [SAME], /a frame of 408 x 70/], ['a width of 484', 72, [SAME], /a frame of 484 x 72/, 484], ['a width of 350', 72, [SAME], /a frame of 350 x 72/, 350], ['a strong turn', 72, [[16250, 1500, 0, -1500, 16250, 0, 0, 0, 16384]], /holds 10 rows/], ['a wide enlargement', 72, [[18500, 0, 0, 0, 16384, 0, 0, 0, 16384]], /its own window ends/]]) {
    let said = 'nothing';
    const w = windowOf([[0x4c4, width], [0x4c8, h], [0x4cc, 410], [0x4d0, 832], [0x4d4, 896], [0x4e0, area(0)], [0x4e4, area(14)], ...[0, 1, 2, 3].flatMap((k) => [[0x4e8 + 4 * k, area(20 + k)], [0x4f8 + 4 * k, area(30 + k)]]), [0x508, 1], ...mats.flat().map((x, i) => [0x50c + 4 * i, x])]);
    try { job11(memoryOf([0, 14, 20, 21, 22, 23, 30, 31, 32, 33].map((k) => ({ address: area(k), bytes: new Uint8Array(1 << 19) }))), w, { wide: WIDE }); } catch (e) { said = e.message; }
    ok(why.test(said), `${name} is refused by name: ${said}`);
  }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { small: dspSmall, hires: dspHires, hand: dspHand, place: dspPlace }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts), unknown = which.find((x) => !parts[x]);
  if (unknown) { console.error(`test_dspjobs.mjs: ${unknown}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const x of which) {
    const r = await parts[x]();
    console.log(`the DSP's jobs as functions on ${MODEL}, ${x}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
