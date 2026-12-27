// S-SNOR: the serial NOR flash's read DMA at 0x98d00200 (board snor; docs/hle-gaps/4.6.md 4.6.34), behind the
// machine's snor option. On E143, E146 and E147 the main code block lies in this 32 MiB chip with its container: the
// 32-byte head at offset 0, the body from 0x20, the 32-byte tail at the end; the CPU's flash view 0x50000000 + n is
// offset n of the chip (the driver takes 0x50000000 off a flash address, 0x500025f0). The section loader reads it with
// this DMA alone (0x50001c23, called in the polled form 0x10200, D). Evidence D unless tagged; addresses E143's.
//
//   +0x200  1 unit on (0x50001c4c), 0 off at a read's end (0x50001e9a, the interrupt handler 0x50001fc6)
//   +0x268  0x3016c: the opcode in the low byte, 0x6c, a quad output read with a 4-byte address (I); a write 0x30534
//   +0x270, +0x274  0x108, 0x3ff; +0x48c 1; +0x320 0: their meaning is ?
//   +0x2f0  1 starts the DMA; bit 0 reads 1 until its end (the poll 0x50001e84..0x50001e8f, no timeout)
//   +0x300  bit 0 the read's end, write 1 to clear; IRQ snor.irq (238, attached for an interrupt-mode read alone, with
//           the handler 0x50001f95 at level 5, 0x50001cc6) is high while it is set (I: the handler finds its cause
//           there, 0x50001fbc, and no enable is written)
//   +0x308  the length in bytes (4 to 0xffffff, 0x50001c25, 0x50001c2c); +0x310 0x12010 (a write 0x10010)
//   +0x314  the offset in the chip; +0x324 the RAM address, in the uncached view (0x5004e7f5 converts it, 0x50024e84)
//   +0x428  the command unit's control and status: a DMA's start writes 20 (0x50001c54), the handler 0: storage that
//           reads 0, no command ended
// Refused, each a bus error with its reason: a start with another set-up than the read's (the write's, a word not
// written since the last start), one in a run, a RAM address outside the DRAM or not on 16 bytes (which the driver
// refuses, 0x500024f5), a range outside the chip; the command unit's runs (+0x428 21, 28 or 2) and its registers (the
// opcodes, the erase and the program: no boot uses them); an offset no operand of the read names; a debugger write.
// A-SNORRATE: a read takes its length at RATE bytes a second of lab time (I: 50 MB/s, four data lines at 100 MHz; the
// chip and its clock are not known). The bytes are in RAM at the read's end, all at once.
// The head and the tail are not part of the image: head and tail give them where the host has them (32 bytes each);
// else those bytes read as erased flash, 0xff, and `blank` counts them.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const SNOR_SIZE = 0x2000000, SNOR_BODY = 0x20, SNOR_ENDS = 0x20;
export const RATE = 50e6;
const FIRST = 0x200, SIZE = 0x290;                 // the region: +0x200..+0x48f
const UNIT = 0x200, OPCODE = 0x268, START = 0x2f0, DONE = 0x300, LENGTH = 0x308, MODE = 0x310, OFFSET = 0x314, RAM = 0x324, COMMAND = 0x428;
// the read's fixed words (0x50001c4a..0x50001c97)
const SETUP = [[0x48c, 1], [MODE, 0x12010], [OPCODE, 0x3016c], [0x270, 0x108], [0x274, 0x3ff], [0x320, 0]];
const NEED = [...SETUP.map(([o]) => o), LENGTH, OFFSET, RAM];
const KNOWN = new Set([UNIT, START, DONE, COMMAND, ...NEED]);
const COMMAND_START = 20;
const RUNS_KEPT = 64;

export class Snor {
  // cfg: the board's snor {base, irq}; rom: the image whose first SNOR_SIZE - 0x40 bytes are the block's body;
  // opts: {head, tail (Uint8Array(32) or null), rate (bytes a second)}
  constructor(machine, clock, intc, bus, cfg, rom, { head = null, tail = null, rate = RATE } = {}) {
    for (const [name, x] of [['head', head], ['tail', tail]]) if (x !== null && x.length !== SNOR_ENDS) throw new RangeError(`snor: the ${name} has ${x.length} bytes, not ${SNOR_ENDS}`);
    if (!(Number.isFinite(rate) && rate > 0)) throw new RangeError(`snor: rate ${rate}: bytes a second, above 0`);
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.rom = rom;
    this.cfg = { base: cfg.base, irq: cfg.irq };
    this.head = head; this.tail = tail; this.rate = rate;
    this.regs = new Uint32Array(SIZE / 4);
    this.written = new Set();          // the set-up words written since the last start
    this.done = 0;
    this.due = Infinity; this.pending = null;
    this.runs = 0; this.blank = 0;
    this.log = [];                     // the newest reads: {n, offset, ram, len, t0_ns, t1_ns, pc}
    this.onEnd = null;                 // the lab's fn(read) at a read's end, before its bytes are written (src/lab/loader.mjs)
    this.held = null;                  // the lab's fn(read) at a read's start: true, the chip is busy until release()
    intc.drive(this.cfg.irq);
    const base = cfg.base;
    addRegion({ base: base + FIRST, size: SIZE, kind: K_MMIO, name: 'om1.snor',
      dev: { read: (a, w, dbg) => this.read(a - base, w, dbg), write: (a, v, w, dbg) => this.write(a - base, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.snor UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  r(off) { return this.regs[(off - FIRST) >> 2]; }
  update() { this.intc.setLine(this.cfg.irq, this.done !== 0); }
  read(off, size, dbg) {
    if (size !== 4 || !KNOWN.has(off)) return this.unknown('read', off, size, 0, dbg);
    return off === START ? (this.pending !== null ? 1 : 0) : off === DONE ? this.done : off === COMMAND ? 0 : this.r(off);
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || !KNOWN.has(off)) return this.unknown('write', off, size, value, dbg);
    if (off === DONE) { if (value & 1) { this.done = 0; this.update(); } return; }
    let why = null;
    if (off === START) { why = value === 1 ? this.start() : 'not the start\'s 1'; if (why === null) return; }
    else if (this.pending !== null) why = 'a write to the set-up in a read';
    else if (off === COMMAND && value !== COMMAND_START && value !== 0) why = 'the command unit is not modelled';
    else if (off === UNIT && value > 1) why = 'neither on nor off';
    if (why !== null) return this.unknown('write', off, size, value, dbg, why);
    this.written.add(off);
    this.regs[(off - FIRST) >> 2] = value;
  }
  // a read's start: null, or the reason it is refused
  start() {
    if (this.pending !== null) return 'a start while a read is in progress';
    if (this.r(UNIT) !== 1) return 'the unit is off';
    const need = NEED.filter((o) => !this.written.has(o));
    if (need.length) return `${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last start`;
    const other = SETUP.find(([o, v]) => this.r(o) !== v);
    if (other) return `+0x${other[0].toString(16)} = 0x${this.r(other[0]).toString(16)}, not the read's 0x${other[1].toString(16)}`;
    const len = this.r(LENGTH), offset = this.r(OFFSET), ram = this.r(RAM);
    if (len < 4 || len >= 0x1000000) return `a length of ${len} bytes`;
    if (offset + len > SNOR_SIZE) return `0x${offset.toString(16)}+0x${len.toString(16)} is outside the chip`;
    if (ram % 16 || !this.bus.dram(ram) || !this.bus.dram(ram + len - 1)) return `the RAM address ${hex8(ram)}+0x${len.toString(16)}`;
    this.runs += 1;
    this.pending = { n: this.runs, offset, ram, len, t0_ns: this.clock.t, t1_ns: null, pc: ctx.pc() };
    if (!this.held?.(this.pending)) this.go();
    this.written.clear();
    return null;
  }
  go() {
    const p = this.pending;
    p.t0_ns = this.clock.t;
    this.due = p.t1_ns = p.t0_ns + Math.max(1, Math.ceil(p.len * 1e9 / this.rate));
  }
  // the lab: a read held at its start begins now, where held() no longer holds it (src/lab/loader.mjs H-LOADHOLD)
  release() {
    if (this.pending === null || this.due !== Infinity || this.held?.(this.pending)) return;
    this.go();
  }
  // the chip's bytes offset .. offset + len - 1 (the caller checked the range)
  bytes(offset, len) {
    const out = new Uint8Array(len).fill(0xff), end = offset + len, last = SNOR_SIZE - SNOR_ENDS;
    const put = (from, src, n) => {                // src's n bytes lie at the chip's offset from
      const lo = Math.max(offset, from), hi = Math.min(end, from + n);
      if (lo >= hi) return;
      if (src === null) this.blank += hi - lo; else out.set(src.subarray(lo - from, hi - from), lo - offset);
    };
    put(0, this.head, SNOR_ENDS);
    put(SNOR_BODY, this.rom, Math.min(this.rom.length, last - SNOR_BODY));
    put(last, this.tail, SNOR_ENDS);
    return out;
  }
  complete(at) {
    if (this.due > at) return;
    const p = this.pending;
    this.due = Infinity; this.pending = null;
    this.onEnd?.(p);
    this.bus.write(p.ram, this.bytes(p.offset, p.len));
    this.log.push(p);
    if (this.log.length > RUNS_KEPT) this.log.shift();
    this.done = 1;
    this.update();
  }
}
