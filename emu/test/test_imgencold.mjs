// The encode of the older bodies' pipeline block and codec (src/dev/imgencold.mjs, S-IMGENCOLD; docs/model-survey.md
// finding 223), firmware-free, in the words and the order E144's driver writes them for the save of a Resize (X):
//   the codec alone  a picture in memory, a measure and then the stream: the codec's end (IRQ 146) with the length, the
//                    block's (IRQ 149) only after the handler has taken it, no byte written by the measure; the stream is
//                    read by the independent decoder (refs/jpeg.mjs). Again with other quantization tables alone, and
//                    refused after a decode took the tables' place
//   in one go        the same picture scaled and encoded: the ends on IRQ 146 and 148, the stream the test's own scaling,
//                    the ring's memory untouched; a decode afterwards with the words the encode left. The same without the
//                    prefilter and with the reduction before it, as a source near 1024 x 768 and one far larger have it
//   the snapshot     of a machine with the block (src/debug/snapshot.mjs): fresh, and between a measure's codec end and the
//                    block's; restored twice, the encode goes on to the same stream
//   refusals         a stream above its limit, the form in two halves, another sampling, a size of no whole MCUs, a
//                    missing table, the enables exchanged, a handler's word without an end. Nothing runs
//   node emu/test/test_imgencold.mjs
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { ImgPipeOld, KINDS } from '../src/dev/imgpipeold.mjs';
import { PowerDomains, PD } from '../src/dev/pwrdom.mjs';
import { RUN_NS } from '../src/dev/imgpipe.mjs';
import { decodeJpeg as refDecode } from '../refs/jpeg.mjs';
import { encodeJpeg, expectedView, picture } from './test_imgpipe.mjs';

const ALL = 0xffffffff, SRC = 0xa2000000, OUT = 0xa3000000, RINGMEM = 0x98d4d800, PITCH = 384, GUARD = 64;
const CFG = { base: 0x9F000000, codec: 0x99910000, irq: 148, irq_work: 149, irq_codec: 146 };
const DC = [[0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], Array.from({ length: 12 }, (_, i) => i)];
const AC = [[0, 0, 0, 0, 0, 0, 0, 162, 0, 0, 0, 0, 0, 0, 0, 0], Array.from({ length: 256 }, (_, i) => i).filter((s) => s === 0 || s === 0xf0 || ((s & 15) >= 1 && (s & 15) <= 10))];
const TABLES = [[0x1200, 0x1300, DC], [0x1240, 0x1340, DC], [0x1280, 0x1400, AC], [0x12c0, 0x1800, AC]].flatMap(([b, v, [bits, vals]]) => [...bits.map((x, i) => [b + 4 * i, x]), ...vals.map((x, i) => [v + 4 * i, x])]);
// the mean error of a decoded picture's planes against interleaved Y Cb Y Cr rows
const errors = (d, rows, w, h, dy = 0) => d.components.map((p, c) => { let sum = 0, n = 0; for (let y = 0; y < h - 1; y++) for (let x = 0; x < p.width; x++, n++) sum += Math.abs(p.samples[y * p.width + x] - rows[(y + dy) * 2 * w + (c ? 4 : 2) * x + [0, 1, 3][c]]); return sum / n; });

export function imgencOldUnits() {
  const bad = [], t = { checks: 0, said: '' };
  try { units(bad, t); } catch (e) { if (e !== BUS) throw e; t.checks++; bad.push(`stopped by a bus error: ${t.said}`); }
  return { bad, checks: t.checks };
}
function units(bad, t) {
  let said = '';
  const ok = (c, what) => { t.checks++; if (!c) bad.push(what); };
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { intc, clock, bus } = m.devices;
  m.stderr = (s) => { said = t.said = s; };
  const p = m.devices.pwrdom ?? new PowerDomains(m, { base: 0x99F00000 }), u = m.devices.imgpipeold ?? new ImgPipeOld(m, clock, intc, bus, p, CFG);
  const wr = (o, v) => u.write(o, v >>> 0, 4, false), rd = (o) => u.read(o, 4, false), jw = (o, v) => u.jwrite(o, v >>> 0, 4, false), jr = (o) => u.jread(o, 4, false);
  for (const [o, v] of [[PD.ask, 1], [PD.next, 1], [PD.go, 1]]) p.write(o, v, 4, false);
  p.read(PD.done, 4, false); p.write(PD.done, 1, 4, false); p.write(PD.run, 1, 4, false);
  const high = (n) => intc.line[n] === 1, mem = (a, n) => { const b = new Uint8Array(n); bus.read(a, b); return b; };
  const refused = (fn, re) => { said = ''; try { fn(); return false; } catch (e) { if (e !== BUS) throw e; return re.test(said); } };
  const [w, h] = [160, 96], [py, pb, pr] = picture(w, h), rows = new Uint8Array(2 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { rows[2 * (y * w + x)] = py[y * w + x]; rows[2 * (y * w + x) + 1] = (x & 1 ? pr : pb)[y * w + (x & ~1)]; }
  for (let y = 0; y < h; y++) bus.write(SRC + y * PITCH, rows.subarray(2 * w * y, 2 * w * (y + 1)));
  const gate = (v) => { wr(0x104, v); wr(0x10c, v); wr(0x11c, rd(0x11c) | 0x11); if (rd(0x11c) !== 0x100) throw new Error('the gate'); };
  const only = KINDS.find((k) => k.a === 0), kind = KINDS.find((k) => k.a === 0x3061 && k.b === 0x101704);
  // the codec's side of the block, for a picture of cw x ch at src
  const side = (cw, ch, src, pitch, lines, limit) => [[0x2900, 1], [0x2904, 1], [0x2908, cw / 16], [0x290c, src], [0x2910, pitch], [0x2914, 0], [0x2918, lines * pitch], [0x2920, 0x100], [0x2a00, 0], [0x2a04, OUT], [0x2a08, 0], [0x2a0c, ALL],
    [0x2a10, limit], [0x2a14, 0x253], [0x28c0, ch / 8], [0x28c8, 0x10003], [0x28cc, cw / 16]];
  // the codec's start; q null: the tables stay
  const codec = (cw, ch, { measure, limit, q, huff = q !== null, jover = [], flag = [0xe0, 4] }) => {
    const lim = measure ? 24 : limit + 64, mcus = cw / 16 * (ch / 8) - 1;
    jw(0x0008, 1);
    const words = new Map([[0x1000, measure ? 0x8028 : 0x8008], [0x100c, 0x8200], [0x1028, lim & 0xffff], [0x102c, lim >>> 16], [0x1014, flag[0]], [0x1058, mcus & 0xffff], [0x105c, mcus >>> 16], [0x1060, cw], [0x1064, ch], [0x1068, 2], [0x1070, 0x10], [0x1074, 0],
      [0x1078, flag[1]], [0x10a0, 0x100], [0x10a4, 1], [0x10b8, 0x1100], [0x10bc, 0x11], ...(q === null ? [] : Array.from({ length: 64 }, (_, i) => [0x1c00 + 4 * i, q | q << 8])), ...(huff ? TABLES : []), ...jover]);
    for (const [o, v] of words) if (v !== null) jw(o, v);
    jw(0x1000, jr(0x1000) | 1);
  };
  const alone = ({ measure = false, limit = 0x8000, q = 3, over = [], enable = measure ? 0x1000000 : 0x10000000, b = 0x700, ...more } = {}) => {
    gate(0x1c000000);
    for (const [o, v] of [[0xdc, 0x3200], [0x004, 0], [0x00c, b], [0xe4, 0], [0xec, 0x60], ...new Map([...only.fixed, ...side(w, h, SRC, PITCH, h, measure ? 8 : limit), [0x2880, 0], ...over]), [0x00c, 0x1000], [0xec, 0x80], [0x01c, 0x1000], [0x08c, enable]]) wr(o, v);
    codec(w, h, { measure, limit, q, ...more });
    for (const [o, v] of [[0x48, 0x4000], [0x1c, b], [0x50, 0xc000], [0x58, 0x6000]]) wr(o, v);
  };
  // the handler of the codec's interrupt (E144's 0x5035f73f): the length; then the block's end, on line
  const codecEnd = (measure) => { const n = jr(0x1024) * 65536 + jr(0x1020), code = jr(0x1008); jw(0x1008, 0); jw(0x0000, 1); if (measure) wr(0x060, 0x4000); return code === 1 ? n : -1; };
  const blockEnd = (line, enable) => { const s = rd(0x070) & rd(enable), was = high(line); wr(0x070, s); wr(enable, 0); return was && !high(line) ? s : -1; };
  const fill = (n) => bus.write(OUT - GUARD, new Uint8Array(n + 2 * GUARD).fill(0x5a)), untouched = (a, n) => mem(a, n).every((x) => x === 0x5a);
  // both of an encode's goes, their ends checked; the stream's length. go(measure): the words
  const both = (what, go, line, enable, bits) => {
    let length = 0;
    fill(0x8000);
    for (const measure of [true, false]) {
      const name = `${what}, ${measure ? 'the measure' : 'the stream'}`, n0 = u.enc.runs;
      go(measure);
      ok(u.busy() && u.enc.runs === n0 + 1 && ![146, 148, 149].some(high), `${name}: the go starts it, no line yet`);
      clock.advance(clock.t + RUN_NS, false);
      ok(high(146) && !high(148) && !high(149) && rd(0x070) === 0, `${name}: the codec's end alone, IRQ 146`);
      clock.advance(clock.t + 3 * RUN_NS, false);
      ok(!high(148) && !high(149), `${name}: the block's end waits for the handler`);
      const n = codecEnd(measure);
      ok(!high(146) && !high(line) && n > 600 && (measure || n === length), `${name}: the length ${n}, IRQ 146 falls`);
      if (measure) ok(untouched(OUT - GUARD, 0x8000), `${name}: no byte written`);
      length = n;
      clock.advance(clock.t + RUN_NS, false);
      const s = blockEnd(line, enable), want = (bits | (measure ? 0x1000000 : 0x10000000)) >>> 0;
      ok(s === want && !u.busy(), `${name}: the block's end on IRQ ${line}: ${s.toString(16)}`);
    }
    ok(untouched(OUT - GUARD, GUARD) && untouched(OUT + length, GUARD), `${what}: nothing beside the stream`);
    return mem(OUT, length);
  };
  const reads = (what, stream, want, cw, ch) => {
    const d = refDecode(stream), e = errors(d, want, cw, ch), off = errors(d, want, cw, ch, 1);
    ok(d.width === cw && d.height === ch && d.components[0].h === 2 && d.components[0].v === 1 && e.every((x) => x < 3) && off[0] > 2 * e[0], `${what}: ${d.width} x ${d.height}, mean errors ${e.map((x) => x.toFixed(2))} (a row off ${off[0].toFixed(2)})`);
  };
  const first = both('the codec alone', (measure) => alone({ measure, q: measure ? 3 : null }), 149, 0x08c, 0);
  reads('the codec alone', first, rows, w, h);
  ok(!untouched(OUT, 16) && u.last().encode && !u.last().measure && u.last().src === SRC && u.last().width === w, `its log: ${JSON.stringify({ ...u.last(), quant: 0 })}`);
  const coarse = both('with a coarser table alone', (measure) => alone({ measure, q: 12, huff: false }), 149, 0x08c, 0);
  ok(coarse.length < first.length, `a coarser table alone makes a shorter stream: ${coarse.length} after ${first.length}`);

  // the machine's snapshot: the encoder's state is in it. (A body without the block gets it added)
  m.devices.pwrdom ??= p; m.devices.imgpipeold ??= u;
  const state = () => JSON.stringify([u.enc.runs, u.enc.scaled, u.enc.on, u.enc.job && { ...u.enc.job, stream: u.enc.job.stream.length }, [...u.enc.words], [...u.enc.left], u.log, u.busy()]);
  const kept = (what, go) => {
    let snap;
    try { snap = m.snapshot(); } catch (e) { ok(false, `${what}: ${e.message}`); return; }
    const was = state(), runs = [];
    for (let i = 0; i < 2; i++) { const said = go(); runs.push(`${said} ${state()}`); m.restore(snap); ok(state() === was, `${what}: restored, the encoder is as it was`); }
    ok(runs[0] === runs[1] && !runs[0].startsWith(`undefined ${was}`), `${what}: the same twice from it: ${runs.map((x) => x.slice(0, 80))}`);
  };
  const whole = () => { alone({ measure: true }); clock.advance(clock.t + RUN_NS, false); return measured(); };
  // a measure from its codec's end on, then the stream: the bytes
  const measured = () => {
    const n = codecEnd(true);
    clock.advance(clock.t + RUN_NS, false);
    const s1 = blockEnd(149, 0x08c);
    fill(0x8000);
    alone({ q: null });
    clock.advance(clock.t + RUN_NS, false); codecEnd(false); clock.advance(clock.t + RUN_NS, false);
    const s2 = blockEnd(149, 0x08c);
    ok(n > 600 && s1 === 0x1000000 && s2 === 0x10000000 && !u.busy(), `an encode around a snapshot: ${n} bytes, ends ${s1.toString(16)} and ${s2.toString(16)}`);
    return mem(OUT, n).join();
  };
  kept('a snapshot at rest', whole);
  alone({ measure: true }); clock.advance(clock.t + RUN_NS, false);
  kept('a snapshot between the codec\'s end and the block\'s', measured);
  measured();

  // in one go: 160 x 96 to 96 x 64 through the prefilter
  const [zw, zh] = [96, 64], ZP = 0x800, taps = [0x32, 0x21, 6], src = { width: w, height: h, components: [py, pb, pr].map((s, c) => ({ width: c ? w / 2 : w, height: h, samples: c ? Uint8Array.from({ length: w / 2 * h }, (_, i) => rows[2 * w * Math.floor(i / (w / 2)) + 4 * (i % (w / 2)) + 2 * c - 1]) : Uint8Array.from(s) })) };
  const ze = expectedView(src, zw, zh, taps), zrows = ze.out;
  const t2 = taps[1] << 16 | taps[0], half = (a, n) => Math.trunc((-a * (n - 1)) / 2);
  // the map's words to dw x dh, its steps e, from what the reduction leaves of the source, mw x mh
  const mapTo = (e, dw, dh, mw = w, mh = h) => [[0x26c, PITCH], [0x28c, 0], [0x1c64, t2], [0x1c68, taps[2]], [0x1c6c, t2], [0x1c70, taps[2]], [0x1c80, t2], [0x1c84, taps[2]], [0x1c88, t2], [0x1c8c, taps[2]],
    [0x89c, (mw - 1) << 3], [0x8a0, (mh - 1) << 3], [0x8a4, (mw - 1) << 3], [0x8a8, (mh - 1) << 3], [0x8ac, e.ax], [0x8b0, e.ay], [0x8bc, e.ax], [0x8c0, e.ay], [0x30a4, ZP], [0x30d0, 0x20], [0x30c4, 1], [0x9c2c, 0x10001],
    [0x9c70, half(e.ax, dw)], [0x9c74, half(e.ay, dh)], [0x9cd8, h << 16 | w], [0x9ce0, SRC], [0x9ce4, PITCH / 2 * h], [0x9cf0, RINGMEM], [0x9d14, 2], [0x9d18, 0], [0x9d20, -(dw - 1) << 11], [0x9d24, -(dh - 1) << 11], [0x9d28, dh << 16 | dw], [0x9d2c, 0x40], [0x9d30, 0x40 << 16 | 0x60],
    [0x9d34, (dh - 1) << 16 | (dw - 1)], [0x2880, 1], [0x2884, 0xb0002], [0x288c, 8 << 16 | 8], [0x2894, (dh / 8) << 16 | 8], [0x2898, 0x3be]];
  const map = mapTo(ze, zw, zh);
  const put = (words, k = kind) => { for (const [o, v] of new Map([...k.fixed, ...words])) wr(o, v); };
  const open = (b = 0x101704, a = 0x3061) => { gate(b & 0x8000 ? 0x1c110000 : 0x1c100000); for (const [o, v] of [[0xdc, 0x18e], [0x004, a], [0x00c, b], [0xe4, a === 0x3041 ? 0x80008441 : 0x80008461], [0xec, 0x4e0], [0xc0, 1]]) wr(o, v); };
  const close = (enable, v) => { wr(0x9c24, 0); for (let i = 0; i < 3369; i++) wr(0x10000 + 4 * i, i); wr(0xe0, 8); return [[0x48, 0x4000], [0x40, 0x80000000], [0x1c, 0x201704], [0x50, 0xc000], [0x1c, 0x201704], [0x14, 0x3000], [enable, v], [0x14000, 2], [0x14004, ALL], [0x58, 0x6800]]; };
  const scaled = ({ measure = false, limit = 0x8000, q = 3, over = [], bits = measure ? 0x1002000 : 0x10002000, form = { a: 0x3061, b: 0x101704, dw: zw, dh: zh, words: map } } = {}) => {
    const { a, b, dw, dh, words } = form;
    open(b, a);
    put([...words, ...side(dw, dh, RINGMEM, ZP, 8, measure ? 8 : limit), ...over], KINDS.find((k) => k.a === a && k.b === b));
    const go = close(0x07c, bits);
    codec(dw, dh, { measure, limit, q, flag: [0x60, 0] });
    for (const [o, v] of go) wr(o, v);
  };
  bus.write(RINGMEM, new Uint8Array(ZP * 8).fill(0x5a));
  let zs = null;
  try { zs = both('in one go', (measure) => scaled({ measure }), 148, 0x07c, 0x2000); } catch (e) { if (e !== BUS) throw e; ok(false, `in one go is refused: ${said}`); }
  if (zs) {
    reads('in one go', zs, zrows, zw, zh);
    ok(untouched(RINGMEM, ZP * 8) && u.enc.scaled === 2 && (rd(0x9c24) & 1) === 1, `in one go: the ring's memory as it was, ${u.enc.scaled} goes, the resizer's own end`);
  }
  // without the prefilter, to 144 x 88, whose page is not written; with the reduction by 2 x 2 before it, to 48 x 32
  const page = ([o]) => o < 0x1c60 || o > 0x1c98;
  for (const [what, a, b, dw, dh, codes] of [['without the prefilter', 0x3041, 0x101704, 144, 88, null], ['with the reduction', 0x3061, 0x109704, 48, 32, [1, 1]]]) {
    const e = expectedView(src, dw, dh, a & 0x20 ? taps : null, codes), words = mapTo(e, dw, dh, ...(codes ? [w / 2, h / 2] : [])).filter((x) => a & 0x20 || page(x)), n = u.reduced_runs;
    const form = { a, b, dw, dh, words: codes ? [...words, [0x5d0, codes[1] << 8 | codes[0]]] : words };
    try {
      const s = both(`in one go ${what}`, (measure) => scaled({ measure, form }), 148, 0x07c, 0x2000), d = refDecode(s), off = errors(d, e.out, dw, dh);
      ok(d.width === dw && d.height === dh && off.every((x) => x < 3) && u.reduced_runs === n + (codes ? 2 : 0), `in one go ${what}: ${d.width} x ${d.height}, mean errors ${off.map((x) => x.toFixed(2))}, ${u.reduced_runs - n} reductions`);
      ok(JSON.stringify(u.last().reduction ?? null) === JSON.stringify(codes) && u.last().scaled.join() === `${w},${h}`, `its log: ${JSON.stringify({ ...u.last(), quant: 0 })}`);
    } catch (x) { if (x !== BUS) throw x; ok(false, `in one go ${what} is refused: ${said}`); }
  }
  scaled({ measure: true }); clock.advance(clock.t + RUN_NS, false); codecEnd(true); clock.advance(clock.t + RUN_NS, false); blockEnd(148, 0x07c);
  // refusals: nothing runs
  const no = (what, fn, re) => { const n = u.runs, r = refused(fn, re); ok(r && !u.busy() && u.runs === n, `${what} is refused: ${said || 'taken'}`); };
  no('a word that is not an encode\'s', () => { jw(0x0008, 1); jw(0x1100, 0); }, /not an encode's word/);
  no('a stream above its limit', () => alone({ limit: 0x200 }), /pass the limit/);
  no('the form in two halves', () => alone({ b: 0xf00 }), /two halves/);
  no('the 4:2:0 sampling word', () => alone({ jover: [[0x1070, 0x11]] }), /\+0x1070/);
  no('a width of no whole MCUs', () => alone({ jover: [[0x1060, w - 4]] }), /not whole 16 x 8 MCUs/);
  no('a height the MCUs do not hold', () => alone({ jover: [[0x1064, h - 8]] }), /not the 4:2:2 encode/);
  no('a measure\'s enable for a stream', () => alone({ enable: 0x1000000 }), /for a stream/);
  no('a stream\'s enable in one go for a measure', () => scaled({ measure: true, bits: 0x10002000 }), /for a measure/);
  no('a source off the bus', () => alone({ over: [[0x290c, 0x90000000]] }), /not on the bus's memory/);
  no('the codec\'s words not whole', () => alone({ over: [[0x2a14, 0]] }), /\+0x2a14/);
  no('the driver\'s ring of another height', () => scaled({ over: [[0x2918, zh * ZP]] }), /\+0x2918/);
  no('an acknowledge without an end', () => jw(0x0000, 1), /no encode's end/);
  no('a measure\'s end without one', () => wr(0x060, 0x4000), /without one/);

  // a decode takes the tables' place, with the words the one-go encode left in the block; its picture is the file's
  const file = encodeJpeg(w, h, picture(w, h), [2, 1], 3), fpic = refDecode(file), WORK = 0xa4000000 - 0x100000, FP = 320, DP = 256;
  bus.write(OUT + 0x20000, file);
  const fe = expectedView(fpic, zw, zh, taps), view = () => {
    open();
    put([...map.filter(([o]) => ![0x30c4, 0x9d14, 0x9c2c, 0x2880, 0x2898].includes(o)), ...side(w, h, WORK, FP, 8, 0).filter(([o]) => [0x2908, 0x290c, 0x2910, 0x28c0, 0x28cc].includes(o)), [0x2918, 8 * FP], [0x2a14, 0x253], [0x26c, FP], [0x9ce4, FP / 2 * h], [0x28c, 0xb], [0x30a4, DP], [0x9ce0, WORK], [0x2a04, OUT + 0x20000], [0x9d2c, 0x40],
      [0x2894, zh / 8 << 16 | h / 8]]);
    const go = close(0x07c, 0x2000);
    for (const [o, v] of [[0x0008, 0], [0x1000, 0x8004], [0x100c, 0x8002], [0x1028, 0xffff], [0x102c, 0xffff]]) jw(o, v);
    jw(0x1000, jr(0x1000) | 1);
    for (const [o, v] of go) wr(o, v);
  };
  if (zs) {
    try {
      view(); clock.advance(clock.t + RUN_NS, false); wr(0x070, 0x2000); wr(0x07c, 0);
      let wrong = 0;
      for (let y = 0; y < zh; y++) { const r = mem(RINGMEM + y * DP, 2 * zw); for (let x = 0; x < 2 * zw; x++) wrong += r[x] !== fe.out[y * 2 * zw + x]; }
      ok(wrong === 0, `a decode with the words the encode left: ${wrong} bytes other than expected`);
    } catch (e) { if (e !== BUS) throw e; ok(false, `a decode with the words the encode left is refused: ${said}`); }
    no('an encode after a decode without its tables', () => alone({ q: null }), /start without .*0x1c/);
    try { alone(); clock.advance(clock.t + RUN_NS, false); codecEnd(false); clock.advance(clock.t + RUN_NS, false); ok(blockEnd(149, 0x08c) === 0x10000000, 'an encode with its tables again runs'); } catch (e) { if (e !== BUS) throw e; ok(false, `an encode with its tables again is refused: ${said}`); }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { bad, checks } = imgencOldUnits();
  console.log(`the older boards' encode (S-IMGENCOLD): ${checks - bad.length}/${checks}`);
  bad.forEach((x) => console.log(`  ${x}`));
  process.exit(bad.length ? 1 : 0);
}
