// The image library's local tone correction unit at 0x9c500000 (src/dev/imgsat.mjs S-IMGSAT; docs/hle-gaps/4.8.md
// 4.8.55), firmware-free.
//   imgsatUnits     the model on a bare machine, with the register accesses in the order the firmware's driver makes
//                   them (X, a probe of JPEG Edit's Shadow Adj): the start 0x5050c1cc with the loader 0x5050c319's 214
//                   parameter words and 1024 words, the go 0x5050c23e, the handler 0x5048bf14 and the end 0x5050c284,
//                   two runs in a row, the second with the enable the first one's end left at 1 and without the init.
//                   Checks: the end RUN_NS after the start and not before, IRQ 298, the result word inside its window
//                   alone, no byte of either map written and said so; refused by name: modes 0 and 2, slot 2 (the
//                   enable's and the status's bit 1, +0xb70), a RAW source and its halfword tables, a go without all
//                   214 words, without the 1024, without +0x00c, powered down, during a run. The control of the
//                   refusals is the same sequence unchanged, which runs
//   node emu/test/test_imgsat.mjs
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { RUN_NS, PARAM_NEED, RECIP_NEED, RESULT_WORD } from '../src/dev/imgsat.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

// Shadow Adj's parameter words that are not 0, for a 1616 x 1080 picture (X, the same on E143, E146 and E147)
const PARAMS = { 0x400: 1, 0x418: 0x1e0028, 0x41c: 0x800860, 0x42c: 0x10, 0x430: 0x1004, 0x490: 0x80, 0x498: 0x80, 0x4a0: 0x80, 0x4a4: 0x2000, 0x4ac: 0x2000, 0x4b4: 0x2000,
  0x4d0: 0x404040, 0x5b4: 1, 0x644: 0x70, 0x694: 0x800a40, 0x6a4: 0x38, 0x6a8: 0x800000, 0x6ac: 8, 0x6b0: 0x8027c8, 0x6b4: 0x20, 0x6b8: 0x30, 0x6bc: 0x8700ca, 0x6c0: 0x32, 0x6c4: 0x3c,
  0x6c8: 0x635, 0x6cc: 0x6ec, 0x6d0: 0x46, 0x6d4: 0x142, 0x6d8: 0x1e0065, 0x6dc: 0xc27, 0x6e0: 0x140002, 0x6e4: 0x24f0001, 0x6f0: 0x12f20f0a };
// The driver's own accesses on a device's read and write; over: parameter words changed, skip: words left out
export function satDriver(u) {
  const rd = (o, w = 4) => u.read(o, w, false), wr = (o, v, w = 4) => u.write(o, v, w, false);
  const load = ({ over = {}, skip = [], recip = RECIP_NEED } = {}) => {
    const words = { ...PARAMS, ...over };
    for (const o of [0x400, ...Array.from({ length: 213 }, (_, i) => 0x418 + 4 * i)]) if (!skip.includes(o)) wr(o, words[o] ?? 0);
    for (let i = 0; i < recip; i++) wr(0x3000 + 4 * i, i ? Math.round(2 ** 23 / i) : 0);
  };
  return {
    rd, wr, load,
    init: () => { for (const [o, v] of [[0x04, 1], [0x30, 1], [0x68, 3], [0x6c, 31], [0x70, 1], [0x00, 1]]) wr(o, v); },
    start: (q) => { wr(0x04, 1); rd(0x04); wr(0x40, 1); wr(0x48, 1); wr(0x74, 1); load(q); },
    go: () => { wr(0x0c, 1); wr(0x2c, rd(0x2c) | 1); wr(0x18, 1); },
    handler: () => { let word = null; if (rd(0x20) & rd(0x2c) & 1) { wr(0x20, 1); wr(0x2c, rd(0x2c) ^ 1); wr(0x60, 1); word = rd(0x770); wr(0x60, 0); } return word; },
    end: () => { wr(0x20, 1); wr(0x2c, rd(0x2c) ^ 1); for (const o of [0x08, 0x70, 0x4c, 0x44]) wr(o, 1); },
  };
}

export function imgsatUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { imgsat: u, intc, clock, bus } = m.devices, irq = BOARD.imgsat.irq;
  let said = '';
  m.stderr = (s) => { said = s; };
  const line = () => intc.line[irq] === 1, d = satDriver(u), { rd, wr } = d;
  const refused = (re, fn) => { said = ''; return throwsAs(fn, BUS) && /UNKNOWN/.test(said) && re.test(said); };
  ok(u !== undefined && u.cfg.base === 0x9C500000 && irq === 298 && PARAM_NEED === 214 && RECIP_NEED === 1024, 'the machine builds the unit on the E143 board with IRQ 298, 214 parameter words and 1024 words');
  d.init();
  ok(!u.powered && rd(0x20) === 0 && rd(0x2c) === 0 && !line(), 'the init leaves it powered down, the status and the enable 0');
  d.load(); wr(0x0c, 1);
  ok(refused(/powered down/, () => wr(0x18, 1)), `a go after the init without the start is refused: ${said}`);
  u.params.clear(); u.recip.clear();
  ok(refused(/window/, () => rd(0x770)), `the result word before the window is refused: ${said}`);
  wr(0x60, 1);
  ok(refused(/without a finished run/, () => rd(0x770)), `the result word before a run is refused: ${said}`);
  wr(0x60, 0);
  // two runs in a row, the maps' memory filled before each
  const map1 = 0x08000000, map2 = 0x08027c80, fill = [new Uint8Array(128 * 30).fill(0x5a), new Uint8Array(512 * 135).fill(0xa5)];
  for (const [n, before] of [[1, 0], [2, 1]]) {
    bus.write(map1, fill[0]); bus.write(map2, fill[1]);
    ok(rd(0x2c) === before, `run ${n} finds the enable ${before}${before ? ', as the end left it' : ''}`);
    d.start(); d.go();
    const t0 = clock.t;
    ok(u.runs === n && u.busy() && !line() && rd(0x2c) === 1, `run ${n}: the go starts it, the line low`);
    clock.advance(t0 + RUN_NS - 1);
    ok(u.busy() && !line(), `run ${n}: no end before RUN_NS`);
    clock.advance(t0 + RUN_NS);
    const last = u.last(), told = said;
    ok(!u.busy() && line() && rd(0x20) === 1 && last.n === n && last.end_ns - last.t_ns === RUN_NS, `run ${n}: the end RUN_NS after the start (A-IMGSAT-1), IRQ ${irq} high`);
    const got = [new Uint8Array(fill[0].length), new Uint8Array(fill[1].length)];
    bus.read(map1, got[0]); bus.read(map2, got[1]);
    ok(got.every((g, i) => g.every((b, k) => b === fill[i][k])) && last.written === false && /S-IMGSAT: run \d ended without writing its maps \(40 x 30 at 0x08000000, 202 x 135 at 0x08027c80\)/.test(told),
      `run ${n}: neither map is written, and it is said: ${told}`);
    ok(JSON.stringify([last.image1, last.image2, last.map1, last.map2]) === JSON.stringify([{ at: 0x08008600, pitch: 256, width: 40, height: 30 }, { at: 0x0800a400, pitch: 896, width: 202, height: 135 },
      { at: map1, pitch: 128, width: 40, height: 30 }, { at: map2, pitch: 512, width: 202, height: 135 }]), `run ${n}: the pictures and the maps it was given: ${JSON.stringify([last.image1, last.image2, last.map1, last.map2])}`);
    const word = d.handler();
    ok(word === RESULT_WORD && last.result === word && rd(0x20) === 0 && rd(0x2c) === 0 && !line(), `run ${n}: the handler reads the result word ${word} (A-IMGSAT-2), leaves the enable 0 and the line low`);
    d.end();
    ok(rd(0x2c) === 1 && !line() && u.powered, `run ${n}: the end leaves the enable 1 and the line low, the unit not powered down`);
  }
  // refusals: the same sequence but for the one thing named; the unchanged one ran twice above and once more after them
  const go = (q) => () => { d.start(q); d.go(); };
  for (const [name, re, q] of [['mode 0', /mode 0: only mode 1/, { over: { 0x400: 0 } }], ['mode 2', /mode 2: only mode 1/, { over: { 0x400: 2 } }],
    ['a RAW source (bit 8)', /a RAW source is not modelled/, { over: { 0x430: 0x1104 } }], ['a RAW source (bit 12 clear: its halfword tables)', /a RAW source is not modelled/, { over: { 0x430: 4 } }],
    ['another source class', /only a source of block means/, { over: { 0x430: 0x1002 } }], ['a source of 10 bits a component', /only a source of block means/, { over: { 0x5b4: 0x11 } }],
    ['a map pitch narrower than its row', /map2 is 202 x 135 at a pitch of 128 bytes/, { over: { 0x6b4: 8 } }],
    ['213 of the 214 words', /1 of the 214 parameter words/, { skip: [0x768] }], ['no mode word', /1 of the 214 parameter words/, { skip: [0x400] }], ['1023 of the 1024 words', /1 of the 1024 words/, { recip: 1023 }]]) {
    u.params.clear(); u.recip.clear();
    ok(refused(re, go(q)) && u.runs === 2 && !u.busy(), `${name} is refused at the go: ${said}`);
  }
  u.params.clear(); u.recip.clear();
  ok(refused(/214 of the 214 parameter words/, () => { wr(0x0c, 1); wr(0x18, 1); }), `a go without the parameter words is refused: ${said}`);
  d.start();
  ok(refused(/without \+0x00c/, () => wr(0x18, 1)), `a go without +0x00c is refused: ${said}`);
  for (const [name, re, fn] of [['the enable\'s bit 1', /slot 2/, () => wr(0x2c, 3)], ['the status\'s bit 1', /slot 2/, () => wr(0x20, 2)], ['the second slot\'s result word', /slot 2/, () => rd(0xb70)],
    ['a halfword table\'s word', /RAW source's halfword tables/, () => wr(0x1800, 0)], ['the third halfword table\'s', /RAW source's halfword tables/, () => wr(0x2800, 0)],
    ['the RAW edit\'s +0x414', /0x9c500414/, () => wr(0x414, 0)], ['the RAW edit\'s +0x76c', /0x9c50076c/, () => wr(0x76c, 0)], ['a write of the result word', /0x9c500770/, () => wr(0x770, 0)],
    ['a start word other than 1', /writes 1/, () => wr(0x0c, 2)], ['a window value other than 0 and 1', /window/, () => wr(0x60, 2)], ['a read of a parameter word', /read 0x9c500418/, () => rd(0x418)],
    ['a halfword write', /size 2/, () => wr(0x418, 1, 2)], ['an unaligned write', /0x9c50041a/, () => wr(0x41a, 1)]]) ok(refused(re, fn), `${name} is refused: ${said}`);
  ok(throwsAs(() => u.write(0x418, 1, 4, true), BUS), 'a debugger write is refused');
  d.start(); d.go();
  ok(u.runs === 3 && u.busy(), 'the control: the unchanged sequence runs again after the refusals');
  d.start(); wr(0x0c, 1);
  ok(refused(/in progress/, () => wr(0x18, 1)), `a go during a run is refused: ${said}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = imgsatUnits();
  console.log(`the local tone correction unit: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
