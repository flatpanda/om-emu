// S-CAMFE, the camera front end's control plane (src/dev/camfe.mjs; docs/hle-gaps/4.2.md 4.2.5, 4.2.6, 4.2.27).
// camFeUnits, on a bare machine: the second init's 256 registers by block, a write of a value the program holds kept and
// any other value refused, A-CAMFE-1's read-before-write registers (0, then what was written; the init's |= 1, |= 2, |= 4
// and &= ~bit read back), A-CAMFE-2's start bit (+0xa08 of the clock block reads 0 after its write of 1), the reads of
// write-only registers (the clock gates among them) and of addresses outside the program refused, widths, unaligned and
// debugger accesses refused, the interrupt lines it drives, and a second device over the same blocks refused; the clock
// gates and the power-on's words; SSG1's command unit (camfe.mjs SSG): its configuration words, +0x60c (A-CAMFE-4), a
// mode-0 batch and a mode-1 entry by +0xa04 bit 8, each ending after A-CAMFE-3's lab time on status bit 21 / 20 with IRQ
// 18 high under the mask +0x014, the write-back that clears it, and its refusals, each by name.
// camFeFrameUnits, the same way: SSG1's frame (A-CAMFE-6), a command at its line, the link (A-CAMFE-7), the register DMA
// (A-CAMFE-5), the exposure units (A-CAMFE-8, S-CAMAE) and the pulse channels (A-MECWAVE-1), each with its control.
// camFeSsgSession: all of it under the firmware in a session, camFeBodySession: beside TAKE's native route on E143, E146
// (OM_EMU_MODEL=E146) and E147 (below).
//   node emu/test/test_camfe.mjs
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { BUS, dbgWrite } from '../src/core/mem.mjs';
import { CamFe, PROGRAM, RMW, POLL, POWER_ON, SSG, RUN_NS, ENTRY_NS, LINK, LINK_NS } from '../src/dev/camfe.mjs';
import { SsgFrame, clocksToNs } from '../src/dev/camsync.mjs';
import { DMA_NS } from '../src/dev/camdma.mjs';
import { WaveUnit } from '../src/dev/mecwave.mjs';
import { AeUnits } from '../src/dev/camae.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

export function camFeUnits() {
  const t = tester(), { ok } = t;
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const lines = [];
  m.stderr = (s) => lines.push(s);
  const fe = new CamFe(m), { intc } = m.devices;
  const rd = (a, w = 4) => fe.read(a >>> 0, w, false), wr = (a, v, w = 4) => fe.write(a >>> 0, v, w, false);
  const regs = PROGRAM.reduce((n, [, r]) => n + r.length, 0), pairs = PROGRAM.reduce((n, [, r]) => n + r.reduce((k, x) => k + x.length - 1, 0), 0);
  ok(PROGRAM.length === 15 && regs === 256 && pairs === 330 && fe.allowed.size === 256 && RMW.length === 15,
    `the program: ${PROGRAM.length} blocks, ${regs} registers, ${pairs} values, ${RMW.length} read-before-write registers`);
  // the clock block's first writes (0x50163717..0x5016378e) and a clock gate (0x5015ff22: 0x2000 at a count of 0)
  wr(0x9B500000, 0); wr(0x9B500010, 3); wr(0x9B500020, 0x703F); wr(0x9B500800, 0x2000); wr(0x9B500800, 0x40);
  ok(fe.regs.get(0x9B500010) === 3 && fe.regs.get(0x9B500020) === 0x703F && fe.regs.get(0x9B500800) === 0x40 && fe.writes === 5,
    'a write of a value the program holds is kept (the last one)');
  ok([[0x9B500010, 2], [0x9B500800, 0x4000], [0x9B500800, 0x41], [0x9B382044, 0], [0x9B300010, 1], [0x9A801C38, 1]].every(([a, v]) => throwsAs(() => wr(a, v), BUS)),
    'a value the program does not write, and a register outside it (AWB1\'s status 0x9b382044 and PRO1\'s start 0x9b300010 among them), are bus errors');
  // A-CAMFE-1: the read-modify-writes of 0x9a801c00.. (|= 1, |= 2, |= 4), 0x9b000000 / 0x9b080000 (&= ~8),
  // 0x9b000a08 (&= ~0x10000000)
  let v = rd(0x9A801C00); wr(0x9A801C00, v | 1); v = rd(0x9A801C00); wr(0x9A801C00, v | 2); v = rd(0x9A801C00); wr(0x9A801C00, v | 4);
  ok(rd(0x9A801C00) === 7 && rd(0x9A801C04) === 0, 'a read-before-write register reads 0, then what was written (A-CAMFE-1)');
  wr(0x9B000000, rd(0x9B000000) & ~8); wr(0x9B000A08, rd(0x9B000A08) & ~0x10000000);
  ok(rd(0x9B000000) === 0 && rd(0x9B000A08) === 0 && rd(0x9B080000) === 0, 'the sync generators\' &= ~bit words read 0 and keep 0');
  ok(throwsAs(() => wr(0x9A801C00, 0xF), BUS), 'a read-modify-write that sets a bit the program does not set is a bus error');
  // A-CAMFE-2: +0xa08 of the clock block, written 1 and polled until it does not read 1 (0x5016381a..0x5016382c)
  ok(rd(POLL) === 0, 'the clock block\'s start word reads 0 before its write');
  wr(POLL, 1);
  ok(fe.regs.get(POLL) === 1 && rd(POLL) === 0 && rd(POLL) === 0, 'written 1, it reads 0 at the next read (A-CAMFE-2)');
  ok([0x9B500800, 0x9B500808, 0x9B500010, 0x98280198, 0x9A801C18, 0x9B300000].every((a) => throwsAs(() => rd(a), BUS)),
    'a register the init only writes (the clock gates among them) is a bus error to read');
  ok([0x9B080004, 0x9B300414, 0x9B382044, 0x9B482044, 0x9A801C3C, 0x9B181028].every((a) => throwsAs(() => rd(a), BUS)),
    'a status register the units\' handlers read (0x9b080004, 0x9b300414, 0x9b382044, ...; the modelled units\' apart, below) is a bus error: not modelled');
  ok(throwsAs(() => rd(0x9A801C00, 2), BUS) && throwsAs(() => wr(0x9B500010, 3, 2), BUS) && throwsAs(() => rd(0x9A801C02), BUS)
    && throwsAs(() => fe.write(0x9B500010, 3, 4, true), BUS), 'a halfword, an unaligned address and a debugger write are bus errors');
  const n = fe.reads;
  ok(fe.read(0x9A801C00, 4, true) === 7 && fe.reads === n && n === 13, `a debugger read of a readable register has no side effect and is not counted (${n} CPU reads)`);
  // the power-on's clock enables (0x501609f6, 0x5015fb32, 0x50165955..0x50165962)
  const pregs = POWER_ON.reduce((k, [, r]) => k + r.length, 0);
  wr(0x9B500870, 1); wr(0x9B500008, 0x700); wr(0x9B500008, 0x100); wr(0x9B500008, 0x700);
  wr(0x9B5009A0, rd(0x9B5009A0) | 0x10); wr(0x9B5009E0, rd(0x9B5009E0) | 0x10);
  ok(POWER_ON.length === 1 && pregs === 4 && fe.regs.get(0x9B500870) === 1
    && fe.regs.get(0x9B500008) === 0x700 && rd(0x9B5009A0) === 0x10 && rd(0x9B5009E0) === 0x10,
    `the power-on's clock enables are kept (${pregs} registers): +0x870 ${fe.regs.get(0x9B500870)}, +0x008 ${fe.regs.get(0x9B500008)}, +0x9a0 ${fe.regs.get(0x9B5009A0)}, +0x9e0 ${fe.regs.get(0x9B5009E0)}`);
  wr(0x9B500878, 1); wr(0x9B5008A0, 1); wr(0x9B5008A8, 1);
  ok([[0x9B500870, 0], [0x9B500870, 4], [0x9B500878, 3], [0x9B5008A0, 2], [0x9B5008A4, 1], [0x9B500008, 0x40], [0x9B500100, 1]].every(([a, x]) => throwsAs(() => wr(a, x), BUS))
    && throwsAs(() => rd(0x9B500870), BUS) && throwsAs(() => rd(0x9B5008A0), BUS),
    'a gate takes one of its bits, on or off, and no other value or read; the register DMA\'s cancel path (+0x008 bit 6, +0x100) is refused');
  // SSG1's command unit (docs/hle-gaps/4.2.md 4.2.6, 2026-11-22): the configuration words, a mode-0 batch and a mode-1
  // entry ending on IRQ 18 after A-CAMFE-3's lab time, the status written back, and what stays refused
  const { clock } = m.devices, g = fe.ssg, l0 = lines.length;
  ok(throwsAs(() => wr(SSG.start, 0x101), BUS) && throwsAs(() => rd(SSG.mode), BUS) && rd(SSG.dummy) === 0 && rd(SSG.status) === 0 && g.starts === 0,
    'before +0xa04 is written a start is refused and +0xa04 does not read; +0x60c reads 0 (A-CAMFE-4), the status 0');
  wr(0x9B000014, 0x700000); wr(SSG.mode, 0x2100); wr(0x9B000A08, 0x10100020); wr(0x9B000A14, 1); wr(0x9B000A18, 0x12D50001); wr(0x9B000A40, 1);
  ok(rd(0x9B000014) === 0x700000 && rd(SSG.mode) === 0x2100 && rd(0x9B000A14) === 1 && rd(0x9B000A18) === 0x12D50001,
    'request 8\'s configuration words are storage (+0xa04 0x2100, +0xa14, +0xa18 0x12d50001), the mask +0x014 reads back');
  wr(SSG.ctrl, rd(SSG.ctrl) & ~0x40);
  for (let k = 0; k < 120; k++) { wr(SSG.ram + 8 * k, 0x60000000); wr(SSG.ram + 8 * k + 4, (k << 16 | 0x81) >>> 0); }
  const t0 = clock.t;
  wr(SSG.start, 120 << 8 | 1);
  ok(g.starts === 1 && g.due === t0 + RUN_NS + 120 * ENTRY_NS && intc.line[SSG.irq] === 0 && g.runs[0].count === 120 && g.runs[0].mode === 0
    && g.runs[0].entries[1] === 0x81 && g.runs[0].entries[239] === (119 << 16 | 0x81),
    `a start of 120 entries with +0xa04 bit 8 set is a mode-0 batch, due ${(g.due - t0) / 1e3} us later (A-CAMFE-3), its entries kept, IRQ 18 low`);
  ok(throwsAs(() => wr(SSG.start, 1 << 8 | 1), BUS) && throwsAs(() => wr(SSG.start, 0), BUS), 'a start or a stop while a run is in progress is refused');
  clock.advance(g.due - 1);
  ok(intc.line[SSG.irq] === 0 && g.ends === 0, 'the batch has not ended a nanosecond early');
  clock.advance(t0 + RUN_NS + 120 * ENTRY_NS);
  ok(intc.driven[SSG.irq] && intc.line[SSG.irq] === 1 && rd(SSG.status) === SSG.batch_end && g.ends === 1 && g.due === Infinity,
    `at its end status bit 21 is set and IRQ 18 high (status ${rd(SSG.status).toString(16)})`);
  wr(SSG.status, rd(SSG.status) & rd(0x9B000014)); wr(SSG.start, 0); wr(SSG.ctrl, rd(SSG.ctrl) | 0x40);
  ok(intc.line[SSG.irq] === 0 && rd(SSG.status) === 0 && rd(SSG.ctrl) === 0x40, 'the handler\'s write-back clears it and IRQ 18 falls; +0x000 takes bit 6 again');
  wr(SSG.mode, 0); wr(0x9B000A0C, 0); wr(SSG.start, 0x101);
  clock.advance(clock.t + RUN_NS + ENTRY_NS);
  ok(g.runs[1].mode === 1 && rd(SSG.status) === SSG.entry_end && intc.line[SSG.irq] === 1, 'with +0xa04 bit 8 clear a start of one entry is a mode-1 entry: it ends on status bit 20');
  wr(SSG.status, SSG.entry_end); wr(SSG.start, 0);
  ok([[SSG.start, 2 << 8 | 1], [SSG.start, 0x7802], [SSG.start, 121 << 8 | 1], [SSG.ram + 960, 0], [0x9B000A30, 0]].every(([a, x]) => throwsAs(() => wr(a, x), BUS))
    && throwsAs(() => rd(SSG.reply), BUS) && throwsAs(() => rd(SSG.ram), BUS) && throwsAs(() => rd(0x9B000A20), BUS) && intc.line[SSG.irq] === 0
    && lines.slice(l0).length === 12 && throwsAs(() => wr(SSG.ctrl, 0x800), BUS),
    'a mode-1 start of two entries, a start word without bit 0 or over 120 entries, the RAM past its entries, a word the driver does not use, another +0x000 value, the sensor\'s reply +0xa10, a read of the RAM and of a word not yet written are refused');
  ok(lines.slice(l0).length === 13 && lines.slice(l0, -1).every((l) => /SSG1's command unit/.test(l)) && lines.slice(l0).some((l) => /what the sensor answers is not modelled/.test(l)),
    `each refusal names SSG1's command unit: ${lines.slice(l0).at(-4)}`);
  ok(lines.length > 0 && lines.every((l) => /^om-emu: om1\.camfe UNKNOWN (read|write) 0x[0-9a-f]{8} size \d/.test(l)), `each refused CPU access is printed: ${lines.slice(0, 2)}`);
  ok([15, 16, 17, 18, 32, 33, 40, 247].every((irq) => intc.driven[irq] && intc.line[irq] === 0) && [19, 26, 27, 31, 34, 37, 38, 41, 243, 246].every((irq) => !intc.driven[irq]),
    'the lines of SSG1, AE1, AE2, the register DMA and the link are driven, all low; the units\' without a model are not');
  ok(throwsAs(() => new CamFe(m), Error), 'a second device over the same blocks is refused');
  return t;
}

// a sync generator on a clock of its own: what it told, as [ns, what]
function bareFrame(words) {
  const regs = new Map(Object.entries(words).map(([o, v]) => [Number(o), v])), seen = [], h = { t: 0 };
  const f = new SsgFrame({ reg: (o) => regs.get(o) ?? 0, now: () => h.t, refuse: (why) => { throw new Error(why); }, status: (m) => seen.push([h.t, m]),
    vd: () => seen.push([h.t, 'vd']), line: (k) => seen.push([h.t, `line ${k}`]), alarm: (k) => seen.push([h.t, `alarm ${k}`]) });
  const run = (to) => { while (f.next() <= to) { h.t = f.next(); f.fire(h.t); } h.t = to; };
  return { f, regs, seen, h, run, at: (w) => seen.filter((x) => x[1] === w).map((x) => x[0]) };
}
// the frames of seven of the firmware's modes: VMAX, HMAX, the longer lines, frames a second (their register rows, D)
const RATES = [[5264, 456, 2016, 119.88], [5268, 912, 384, 59.94], [1340, 896, 560, 239.76], [10008, 480, 960, 59.94], [8112, 592, 2496, 59.94], [4056, 592, 1248, 119.88], [4084, 1176, 2016, 59.94]];

export function camFeFrameUnits() {
  const t = tester(), { ok } = t, refuses = (fn) => { try { fn(); return false; } catch { return true; } };
  // SSG1's frame
  const rates = RATES.map(([v, h, n, fps]) => {
    const g = bareFrame({ 0x10C: v, 0x114: h, 0x144: 1, 0x148: (h + 1) << 16, 0x14C: n });
    g.f.start(); g.run(1e9);
    const vd = g.at('vd');
    return { clocks: g.f.length === v * h + n, exact: vd.every((x, k) => x === clocksToNs(k * (v * h + n))), fps: (vd.length - 1) / (vd.at(-1) / 1e9), want: fps };
  });
  ok(rates.every((r) => r.clocks && r.exact && Math.abs(r.fps - r.want) < 0.005), `seven modes' frames last VMAX x HMAX + n clocks of 288 MHz: ${rates.map((r) => r.fps.toFixed(3))} a second`);
  const g = bareFrame({ 0x10C: 1000, 0x114: 288, 0x180: 1 << 16 | 8, 0x184: 12, 0x188: 1 << 16 | 12, 0x1A0: 700, 0x1A4: 1 << 16 | 600 });
  g.f.start(); g.f.count_start(); g.f.oneshot = true; g.f.wait('sio', 500); g.run(2.5e6);
  ok(JSON.stringify(g.at(1)) === '[8000,1008000,2008000]' && !g.at(2).length && JSON.stringify(g.at(4)) === '[12000,1012000,2012000]',
    `line events 0 and 2 come at lines 8 and 12 of each frame, event 1 without bit 16 never: ${g.at(1)}, ${g.at(2)}, ${g.at(4)}`);
  ok(JSON.stringify(g.at(1 << 9)) === '[600000,1300000,2000000]' && g.f.counter() === 2500 % 700, `a timer on line 600 of the second counter's 700 comes across its wraps and the frames: ${g.at(1 << 9)}`);
  ok(JSON.stringify(g.at(1 << 19)) === '[1000000]' && JSON.stringify(g.at('line sio')) === '[500000]', `the one-shot ends once, at the next VD (${g.at(1 << 19)}); a waited line comes once (${g.at('line sio')})`);
  g.regs.set(0x10C, 500); g.run(3e6 - 1);
  ok(g.f.length === 288000 && g.f.line() === 999, 'a new VMAX waits for the next VD');
  g.run(3e6); g.f.stop(); const n0 = g.seen.length; g.run(9e6);
  ok(g.f.f.v === 500 && g.f.line() === 0x7FFF && g.seen.length === n0, 'then holds; a stopped generator has no line and tells of nothing');
  ok(refuses(() => bareFrame({ 0x10C: 0x7FFF, 0x114: 456 }).f.start()) && refuses(() => bareFrame({ 0x114: 456 }).f.start()) && refuses(() => bareFrame({ 0: 2, 0x10C: 9, 0x114: 9 }).f.start()),
    'a frame without an end of its own, one without lines and a start under the hold are refused');

  // the device: a command at its line, the link, the register DMA, the exposure units
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  m.stderr = () => {};
  const fe = new CamFe(m), { intc, clock } = m.devices;
  const wr = (a, v) => fe.write(a >>> 0, v >>> 0, 4, false), rd = (a) => fe.read(a >>> 0, 4, false), to = (ns) => clock.advance(ns);
  const start = clock.t, S = 0x9B000000, C = 0x9B500000;
  for (const [o, v] of [[0x10C, 1000], [0x114, 288], [0x180, 1 << 16 | 8], [0x1C, 1], [0x14, 0x700000]]) wr(S + o, v);
  wr(S + 0x100, 1);
  to(start + 8000);
  ok(intc.line[15] === 0 && intc.line[16] === 0, 'an event raises no interrupt its enable does not name');
  to(start + 8001); wr(S + 0x8, 1);
  ok(intc.line[15] === 1 && intc.line[16] === 0 && rd(S + 0x4) === 1 && rd(S + 0xE00) === 8, `enabled on +0x008 it is IRQ 15, at line ${rd(S + 0xE00)}`);
  wr(S + 0x4, 0); const kept = intc.line[15]; wr(S + 0x4, 1);
  ok(kept === 1 && intc.line[15] === 0, 'a write of 0 to the status, as the register DMA makes, clears nothing; a 1 does');
  // the output's command, for line 600; the link follows only with all three words and the output on
  const cmd = (v) => { wr(SSG.ram, SSG.byte); wr(SSG.ram + 4, v << 24 | LINK.output << 16 | SSG.chip); wr(SSG.start, 0x101); };
  wr(SSG.mode, 0x2100); wr(SSG.when, 1); wr(SSG.line, 600 << 16 | 1);
  for (const a of LINK.words.slice(1)) wr(a, LINK.wait);
  cmd(1); to(start + 600000);
  ok(fe.ssg.runs[0].line === 600 && fe.sensor[LINK.output] === 0 && fe.ssg.due === start + 600000 + RUN_NS + ENTRY_NS, 'a command with +0xa14 = 1 waits for its line (600)');
  to(start + 700000); wr(SSG.start, 0);
  ok(fe.sensor[LINK.output] === 1 && fe.link.count === 0 && fe.link.due === Infinity, 'the sensor has the byte (S-IMGSENSOR); without bit 29 in all three words no link');
  wr(LINK.words[0], LINK.wait);
  ok(intc.line[LINK.irq] === 0, 'with it the link is not told inside the write');
  to(start + 700000 + LINK_NS);
  ok(intc.line[LINK.irq] === 1 && rd(LINK.status) === LINK.bit, `but ${LINK_NS / 1e3} us later, on IRQ 247 (A-CAMFE-7)`);
  wr(LINK.status, LINK.bit); wr(LINK.words[0], LINK.wait); to(start + 900000);
  ok(intc.line[LINK.irq] === 0 && fe.link.count === 1, 'written back it falls, and does not come again while the rule holds');
  // the register DMA: slot 0 at once, slots 120.. at a line
  const ram = 0x62000000, dv = new DataView(new ArrayBuffer(16));
  [0x11, 0x22, 0x33, 0x44].forEach((v, k) => dv.setUint32(4 * k, v, true)); dbgWrite(ram, new Uint8Array(dv.buffer));
  const slot = (n, unit, words, off, src = ram) => { wr(C + 0x1400 + 12 * n, src / 2); wr(C + 0x1404 + 12 * n, (0x70000000 | unit << 16 | words) >>> 0); wr(C + 0x1408 + 12 * n, unit << 16 | off); };
  const valid = (n) => wr(C + 0x44 + 4 * (n >> 5), 1 << (n & 31)), go = (c, first, count, line) => { wr(C + 0x490 + 0x40 * c, count << 12 | first); wr(C + 0x48C + 0x40 * c, line); wr(C + 0x480 + 0x40 * c, 1); if (!line) wr(C + 0x484 + 0x40 * c, 1); };
  wr(C + 0x8, 0x83);
  slot(0, 1, 2, 0xC0 / 4); valid(0); go(0, 0, 1, 0);
  const t0 = clock.t;
  ok(fe.regs.get(S + 0xC0) === 0x11 && fe.regs.get(S + 0xC4) === 0x22 && intc.line[40] === 0, `a go without a line copies its slot at once (SSG1 +0x0c0, two words): ${fe.regs.get(S + 0xC0)}, ${fe.regs.get(S + 0xC4)}, IRQ 40 ${intc.line[40]}`);
  to(t0 + DMA_NS);
  ok(intc.line[40] === 1 && rd(C + 0x28) === 1, 'and ends on IRQ 40, status bit 0 (A-CAMFE-5)');
  wr(C + 0x28, 1);
  ok(intc.line[40] === 0 && rd(C + 0x28) === 0, 'written back it falls');
  slot(120, 1, 1, 0xC8 / 4); slot(121, 1, 1, 0xCC / 4, ram + 8); valid(120); wr(C + 0x44 + 12, 3 << 24); go(1, 120, 2, 900);
  const before = fe.regs.get(S + 0xC8);
  to(start + 1900000 + DMA_NS);
  ok(before === undefined && fe.regs.get(S + 0xC8) === 0x11 && fe.regs.get(S + 0xCC) === 0x33 && rd(C + 0x28) === 2 && fe.dma.runs[1].line === 900, `a go with a line copies its two slots at that line of the frame, not before (${before}, ${fe.regs.get(S + 0xC8)}, ${fe.regs.get(S + 0xCC)}), and ends on bit 1 (${rd(C + 0x28)})`);
  wr(C + 0x28, 2); wr(C + 0x480, 0); wr(C + 0x44, 0);
  const bad = [() => go(0, 0, 1, 0), () => { slot(1, 0x20, 1, 0); wr(C + 0x44, 2); go(2, 1, 1, 0); }, () => { slot(2, 1, 1, 0); wr(C + 0x1404 + 24, 0x70000001); wr(C + 0x44, 4); go(3, 2, 1, 0); },
    () => { slot(3, 1, 1, 0xC0 / 4, 0x08000000); wr(C + 0x44, 8); go(4, 3, 1, 0); }];
  ok(bad.every((f) => throwsAs(f, BUS)) && fe.dma.total === 2, 'a slot that is not valid, a unit without a number, unit 0 in the first header and a source outside memory are refused');

  // the exposure units
  const aeRun = (over = {}, latched = true) => {
    const irq = [], due = [], u = new AeUnits({ irq: (n, on) => irq.push([n, on]), latched: () => latched, alarm: (k, l) => due.push([k, l]) }), B = 0x9B380000;
    for (const [o, v] of Object.entries({ 0x40: 0x7C07, 0x84: 1, 0x80: 1, 0x104: 41 << 16 | 11, 0x108: 0x0808, 0x8C: 1, 0x184: 100 << 16 | 301, ...over })) u.write(B + Number(o), v);
    u.vd(); u.write(B + 0x84, 0);
    if (due.length) u.alarm('AE1');
    return { due, irq, status: u.read(B + 0x44), sum: u.read(B + 0x2B0), other: u.read(B + 0x500), u, B };
  };
  const ae = aeRun(), grid = aeRun({ 0x8C: 0 });
  ok(JSON.stringify(ae.due) === '[["AE1",400]]' && ae.status === 0x5007 && ae.irq.at(-1)[1] === true && ae.irq.at(-1)[0] === 32 && JSON.stringify(grid.due) === '[["AE1",338]]',
    `AE1 ends at its last row (${ae.due}; without the area ${grid.due}) although it is turned off before, on IRQ 32 with the enabled bits but 10, 11 and 13 (0x${ae.status.toString(16)})`);
  ok(ae.sum === 0 && ae.other === undefined && !aeRun({ 0x84: 0 }).due.length && !aeRun({}, false).due.length, 'its sums read 0 (S-CAMAE); off, or with its switch off, it does not run');
  ae.u.write(ae.B + 0x44, 0x5007);
  ok(ae.irq.at(-1)[1] === false && ae.u.read(ae.B + 0x44) === 0, 'written back the status clears');

  // the pulse channels
  const wave = () => {
    const h = { line: 0, due: new Map(), irq: false }, w = new WaveUnit({ irq: (on) => { h.irq = on; }, alarm: (k, l) => h.due.set(k, l), drop: (k) => h.due.delete(k), vd: () => 100, refuse: (why) => { throw new Error(why); } });
    const step = () => { const [k, l] = [...h.due].sort((a, b) => a[1] - b[1])[0]; h.due.delete(k); h.line = l; w.alarm(k); return [l, w.read(0x010)]; };
    for (const [o, v] of [[0x1C, 0xFF], [0x5C8, 0x10], [0x5E0, 1], [0x5E4, 30], [0x5F4, 200], [0x624, 1]]) w.write(o, v);
    return { h, w, step };
  };
  const p = wave(), state = () => p.w.read(0x5DC);
  p.w.write(0x5C0, 1);
  const track = [[state(), ...p.step()]];
  p.w.write(0x10, 0xF0); track.push([state(), ...p.step()], [state(), ...p.step()]);
  ok(JSON.stringify(track) === '[[1,100,64],[4,130,0],[4,330,32]]' && p.h.irq === true, `channel 2 waits for the VD, its delay and its round, in state 1 then 4, with interrupt 2 at the start and 1 at the round's end: ${JSON.stringify(track)}`);
  p.w.write(0x10, 0xF0); p.w.write(0x5D4, 1); p.w.write(0x5E0, 0); p.w.write(0x5E4, 7); p.w.write(0x5F4, 50); p.w.write(0x5C0, 1);
  const c = [p.step()[0], p.step()[0], p.step()[0]];
  ok(JSON.stringify(c) === '[530,537,587]' && state() === 4 && p.w.out[1].rounds === 3, `a change waits for the round's end, puts its delay there and goes on with the new round: lines ${c}`);
  p.w.write(0x5C4, 1); p.step(); const aborted = state(); p.w.write(0x5C0, 0);
  ok(aborted === 5 && state() === 0 && !p.h.due.size, 'an abort ends it with the round, a reset frees it');
  const q = wave(); q.w.write(0x5D4, 1);
  ok(refuses(() => q.w.write(0x5C0, 1)) && q.w.read(0x5C0) === undefined && q.w.write(0x700, 0) === false, 'a change of a channel that does not run is refused; a go word is not read, another word is not one of theirs');
  return t;
}

// The front end under the firmware (docs/hle-gaps/4.2.md 4.2.27; E143, camapp 1, --take probe --cpu2 native with cam_fe).
// TAKE_FUNC_CP's start makes cam.c's request 6, the sensor's power-on, which runs natively to TAKE's completion
// 0x502cd4d0: the SSG's request 8 configures the command unit and the three 0x50171ade(1, n; 131) send 13 mode-0
// batches (ten of 120 entries, 27, 1 and 1, the last after the 20 ms delay of 0x10004000), each ending on IRQ 18; the
// units' set-up goes through the register DMA (four slots, 3930 words) with IRQ 40; the frame runs at 119.88 a second and
// the output's command brings the link, IRQ 247. Then the lens driver starts the pulse channels. S1: TAKE_EXPOSE's requests
// to cam.c run, the frame callbacks come, AE1 and AE2 end every frame and TAKE_MAIN gets to the state that waits for S2.
// The power-off, request 5, runs to its completion and stops the frame. The control: with the exposure units' ends taken
// away EXP_MOVIE waits 2 s for its measurement and stops the camera (0x5056c661).
const POWER_ON_EVENTS = [0x10000001, 0x10000010, 0x10000008, 0x10000004, 0x10000020, 0x10000040, 0x10000080, 0x10000100, 0x10000200,
  0x10000400, 0x10000800, 0x10800000, 0x10001000, 0x11000000, 0x10002000, 0x10004000, 0x10008000, 0x10010000];
const POWER_OFF_EVENTS = [0x10000001, 0x10000002, 0x10000004, 0x10000008, 0x10000010, 0x10000020, 0x10004000, 0x10000040, 0x10000080, 0x10000100,
  0x10000200, 0x10000400, 0x10000800, 0x10001000, 0x10002000];
const COMPLETION = 0x502CD4D0, MAIN = { state: 0x62A3F018, pending: 0x62A3F03C, names: 0x605BFBC8 };
export async function camFeSsgSession() {
  const t = tester(), { ok, bad } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const open = () => {
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', take: 'probe', cpu2: 'native' }, env);
    pl.camapp_components = true; pl.camapp_native_tra = true; pl.cam_fe = true;
    pl.open_session();
    const s = pl.session, lab = s.lab, take = s.camapp.take;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    const main = () => { const a = lab.sim.u32(MAIN.names + 20 * u16(MAIN.state) + 4) >>> 0; let n = ''; for (let c; (c = lab.sim.read(a + n.length, 1)[0]) && n.length < 32;) n += String.fromCharCode(c); return n; };
    return { pl, s, lab, take, fe: take.camfe, idle, main, pending: () => lab.sim.u32(MAIN.pending) >>> 0 };
  };
  let o = null;
  try {
    o = open();
    const { s, lab, take, fe, idle } = o, g = fe.ssg, used = o.pl.stand_ins_in_use(), done = [];
    ok(['H-MECINIT', 'S-CAMFE', 'S-IMGSENSOR', 'S-CAMAE', 'A-CAMFE-3', 'A-CAMFE-5', 'A-CAMFE-6', 'A-CAMFE-7', 'A-CAMFE-8', 'A-MECWAVE-1'].every((x) => used.includes(x)), `the front end's names are in use (${used.filter((x) => /CAM|MEC/.test(x))})`);
    ok(same(take.cam_fe_init, { writes: 358, reads: 40, regs: 256 }), `the second init's own accesses: ${JSON.stringify(take.cam_fe_init)}`);
    lab.observe(COMPLETION, () => done.push(lab.lab_time()), 'camfe completion');
    idle(300);
    const kind = (what) => take.cam.power.filter((x) => x.what === what), on = kind('on').map((x) => x.event), at = new Map(kind('on').map((x) => [x.event, x.t_ns]));
    ok(same(on.slice(0, 18), POWER_ON_EVENTS) && same(kind('rail').map((x) => x.step), [0, 1, 2, 3, 4, 5, 6, 7]) && done.length >= 1 && s.status().gui === '0x0108',
      `the start's request 6 powers the sensor on natively to TAKE's completion (${done.length}), GUI ${s.status().gui}: events ${on.map(h8)}`);
    const first = g.runs.slice(0, 13);
    ok(same(first.map((r) => r.count), [...Array(10).fill(120), 27, 1, 1]) && first.every((r) => r.mode === 0 && r.line === null) && g.runs[13].line === 1000 && !g.status,
      `SSG1's command unit runs 13 mode-0 batches of ${first.map((r) => r.count)} entries, then the output's command at line ${g.runs[13].line} (want 1000)`);
    ok(same(first[0].entries.slice(0, 6), [0x60000000, 0x81, 0x60000000, 0x01FC0081, 0x60000000, 0x39030081]) && same(first.slice(11).map((r) => r.entries), [[0x60000000, 0x00010081], [0x60000000, 0x005A0081]]),
      `the entries: the first batch's ${first[0].entries.slice(0, 6).map(h8)}, the single ones ${first.slice(11).map((r) => r.entries.map(h8))}`);
    // the firmware's 20 ms delay and, under machine time, its instructions' (A-INSNTIME: 21.08 ms, X)
    const delay = [at.get(0x10008000) - at.get(0x10004000), first[12].t_ns - first[11].t_ns];
    ok(delay.every((d) => d >= 20e6 && d < 22e6), `the last batch waits for 0x10004000's delay: ${delay} ns (want 20 ms and less than 2 ms more)`);
    ok(same(fe.dma.runs[0], { channel: 0, first: 0, count: 4, line: 0, words: 3930, units: [2, 4, 4, 4] }) && fe.dma.total === 1, `the units' set-up by the register DMA: ${JSON.stringify(fe.dma.runs)}`);
    ok(fe.link.count === 1 && fe.sensor[2] === 1 && same(fe.frame.f, { h: 456, v: 5264, extra: 2016 }) && fe.frame.frames > 25, `the sensor's output is on, the link came once (${fe.link.count}), the frame ${JSON.stringify(fe.frame.f)}, ${fe.frame.frames} of them`);
    ok(s.lens.mcu.af_sync === true && same(fe.waves.out.map((w) => [w.state, w.delay, w.steps]), [[4, 0, [315, 10213]], [4, 3609, [5264]]]) && !take.cam.errlogs.length,
      `the lens in sync, the pulse channels in their round: ${JSON.stringify(fe.waves.out.map((w) => [w.state, w.delay, w.steps]))}; cam.c logs ${take.cam.errlogs.map(h8)}`);
    // S1
    const f0 = fe.frame.frames;
    s.key('s1', 'down'); s.camapp.pump(); idle(400);
    const ran = fe.frame.frames - f0, [a1, a2] = fe.ae.units, events = new Set(take.cam.frames);
    ok(same(take.cam.native.map((x) => `${x.task} ${x.id}`).slice(0, 2), ['EXP_MOVIE 8', 'EXP_MOVIE 7']) && take.cam.frames.length >= 40 && o.main() === 'RdyTrig2Wait' && o.pending() === 0,
      `S1: EXP_MOVIE's requests run natively, ${take.cam.frames.length} frame callbacks (${[...events]}), TAKE_MAIN in ${o.main()} pending ${h8(o.pending())} (want RdyTrig2Wait, 0)`);
    ok(a1.ends >= 12 && a1.ends === a2.ends && a1.ends < ran && fe.ae.results > 0 && !take.cam.errlogs.length, `AE1 and AE2 ended ${a1.ends} and ${a2.ends} times in ${ran} frames, ${fe.ae.results} of their results read`);
    ok(fe.dma.runs.slice(1).every((r) => r.channel === 1 && r.first === 120 && r.line === 4821) && fe.dma.total > 5, `the frames' settings go by channel 1 at line 4821 (${fe.dma.total - 1} runs)`);
    s.key('s1', 'up'); s.camapp.pump(); idle(400);
    ok(o.pending() === 0 && !take.cam.errlogs.length && a1.running === null, `S1 up ends it: TAKE_MAIN pending ${h8(o.pending())}, cam.c logs ${take.cam.errlogs.map(h8)}`);
    // the power-off
    const n = done.length;
    try { s.switch_input('power', 1 - s.bit_of('power')); idle(1500); } catch (e) { if (e.message) throw e; }   // the session's own end has no message
    ok(same(kind('off').map((x) => x.event), POWER_OFF_EVENTS) && done.length === n + 1 && !take.cam.errlogs.length, `the power-off's request 5 runs to its completion (${done.length - n}): events ${kind('off').map((x) => h8(x.event))}`);
    ok(!fe.frame.on && fe.sensor[2] === 0 && fe.waves.out.every((w) => w.state === 0), 'the frame stopped, the sensor\'s output off, the pulse channels free');
  } catch (e) { bad.push(`camFeSsgSession: ${e.message.slice(0, 600)}`); }
  o?.pl.close_session(); o = null;
  try {
    o = open();
    o.idle(300);
    o.fe.ae.vd = () => {};
    let stop = null;
    try { o.s.key('s1', 'down'); o.s.camapp.pump(); o.idle(2500); } catch (e) { stop = e.message; }
    ok(/disasm 0x5056c661\)/.test(stop ?? '') && o.take.cam.frames.length > 0 && o.fe.ae.units[0].ends === 0,
      `the control: without the exposure units' ends EXP_MOVIE gives up (0x5056c661: ${stop?.slice(0, 120)})`);
  } catch (e) { bad.push(`camFeSsgSession, the control: ${e.message.slice(0, 600)}`); }
  o?.pl.close_session();
  return t;
}

// The front end beside TAKE's native route (control camapp 3, the default; --take native) on the running body, E143, E146 or
// E147: TAKE's power-on, the menu and playback, each with a power-off and a power-on of its own whose mechanism requests
// BC's driver refuses (A-CAMFE-9), a shot whose capture and exposure the stand-ins give as without cam_fe, and the
// power-off. The second init's program, the frame, the mask of the set-up and the pulse channels are the same on the
// three (X)
export async function camFeBodySession() {
  const t = tester(), { ok, bad } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', take: 'native', cpu2: 'native' }, env);
  pl.cam_fe = true;
  // the still sequencer's queues before H-CAMINIT3: the control, none of them is made by the inits before it
  const { TakeProbe } = await import('../src/lab/take.mjs'), { A } = await import('../src/fw/model.mjs');
  const third = TakeProbe.prototype.cam_still_bring_up, queues = (l) => Array.from({ length: 51 }, (_, i) => l.sim.u32(A(0x62AD7A18) + 4 * i) >>> 0);
  let before = null;
  TakeProbe.prototype.cam_still_bring_up = function () { before = queues(this.lab); return third.call(this); };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, take = s.camapp.take, fe = take.camfe, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const step = (ms, ...a) => { if (a.length) s.key(...a); s.camapp.pump(); idle(ms); };
    step(400);
    ok(same(take.cam_fe_init, { writes: 358, reads: 40, regs: 256 }) && fe.link.count === 1 && same(fe.frame.f, { h: 456, v: 5264, extra: 2016 }) && fe.dma.runs[0]?.words === 3930
      && same(fe.waves.out.map((w) => [w.state, w.delay, w.steps]), [[4, 0, [315, 10213]], [4, 3609, [5264]]]) && s.status().gui === '0x0108',
      `the sensor powered on natively: ${JSON.stringify([take.cam_fe_init, fe.link.count, fe.frame.f, fe.dma.runs[0], fe.waves.out.map((w) => [w.state, w.delay, w.steps]), s.status().gui])}`);
    const q = queues(lab);
    ok(before?.every((x) => x === 0) && q.every((x) => x !== 0) && new Set(q).size === 51, `cam.c's third init makes the still sequencer's 51 queues (before: ${before?.filter(Boolean).length} made; after: ${q.filter(Boolean).length}, ${new Set(q).size} different)`);
    // the menu, then playback: the way back powers the sensor on again (request 6 with 2); the mechanism's item runs beside
    // the first rails, so the order of the first four events differs from the start's
    const events = (what, from) => take.cam.power.slice(from).filter((x) => x.what === what).map((x) => x.event), listed = () => pl.stand_ins_in_use().includes('A-CAMFE-9');
    const errors = () => lab.kernel.errors.filter(([c]) => c >>> 0 === 0x15020001).length, sorted = (l) => [...l.slice(0, 4).sort((a, b) => a - b), ...l.slice(4)];
    ok(errors() === 0 && !listed(), `the start's power-on has no refused mechanism request (${errors()}, A-CAMFE-9 listed: ${listed()})`);
    for (const [i, k] of ['menu', 'play'].entries()) {
      const p0 = take.cam.power.length, r0 = take.requests.length;
      step(100, k, 'down'); step(1100, k, 'up');
      const off = !fe.frame.on && same(events('off', p0), POWER_OFF_EVENTS), p1 = take.cam.power.length;
      step(100, k, 'down'); step(1100, k, 'up');
      const rq = take.requests.slice(r0).filter((x) => x.queue === null && x.command === 6 && x.answer === 'native').map((x) => x.parameter), on = events('on', p1);
      ok(off && same(rq, [2]) && same(sorted(on.slice(0, 18)), sorted(POWER_ON_EVENTS)) && fe.frame.on && fe.link.count === 2 + i && s.status().gui === '0x0108' && !take.cam.errlogs.length,
        `${k}: the sensor powers off (${off}) and on again by request 6 with ${rq} (want 2): events ${on.map((x) => x.toString(16))}, frame ${fe.frame.on}, link ${fe.link.count}, GUI ${s.status().gui}`);
      ok(errors() === 2 * (i + 1) && listed(), `${k}: BC's driver refuses the mechanism driver's two requests, 0x15020001 ${errors()} times (want ${2 * (i + 1)}), and the session lists A-CAMFE-9 (${listed()})`);
    }
    const n = s.camapp.images.length, f0 = fe.frame.frames;
    step(500, 's1', 'down'); step(900, 's2', 'down'); step(100, 's2', 'up'); step(1500, 's1', 'up');
    ok(s.camapp.images.length === n + 1 && !take.cam.errlogs.length && fe.frame.frames - f0 > 300, `a shot gives ${s.camapp.images.length - n} picture (want 1) while the frame runs on (${fe.frame.frames - f0} frames), cam.c logs nothing (${take.cam.errlogs.length})`);
    const p = take.cam.power.length;
    const { STAND_INS } = await import('../src/lab/playui.mjs'), used = pl.stand_ins_in_use(), rows = ['H-CAMINIT2', 'S-CAMFE'].filter((x) => used.includes(x) && /--take native/.test(STAND_INS[x]));
    ok(rows.length === 2 && STAND_INS['S-CAMFE'].includes('With --take probe a shot stops at S2'), `the front end's rows say what a shot does on this route (${rows})`);
    try { s.switch_input('power', 1 - s.bit_of('power')); idle(1500); } catch (e) { if (e.message) throw e; }
    ok(same(events('off', p), POWER_OFF_EVENTS) && !fe.frame.on && fe.sensor[2] === 0 && !take.cam.errlogs.length,
      `the power-off runs natively to its end (${events('off', p).length} events), the frame stopped`);
  } catch (e) { bad.push(`camFeBodySession: ${e.message.slice(0, 600)}`); }
  TakeProbe.prototype.cam_still_bring_up = third;
  pl.close_session();
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.env.OM_EMU_MODEL && process.env.OM_EMU_MODEL !== 'E143') {
  const b = await camFeBodySession();
  console.log(`${process.env.OM_EMU_MODEL} S-CAMFE beside TAKE's native route: ${b.checks - b.bad.length}/${b.checks}`);
  b.bad.forEach((x) => console.log('  ', x));
  process.exit(b.bad.length ? 1 : 0);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = camFeUnits();
  console.log(`S-CAMFE: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  const f = camFeFrameUnits();
  console.log(`S-CAMFE frame, DMA, link, exposure units and pulse channels: ${f.checks - f.bad.length}/${f.checks}`);
  f.bad.forEach((x) => console.log('  ', x));
  const q = await camFeSsgSession();
  console.log(`S-CAMFE session: ${q.checks - q.bad.length}/${q.checks}`);
  q.bad.forEach((x) => console.log('  ', x));
  const b = await camFeBodySession();
  console.log(`S-CAMFE beside TAKE's native route: ${b.checks - b.bad.length}/${b.checks}`);
  b.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length || f.bad.length || q.bad.length || b.bad.length ? 1 : 0);
}
