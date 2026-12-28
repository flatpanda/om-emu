// S-PFC (docs/hle-gaps/4.4.md 4.4.25): the phase correlator at 0x9bf00000 of E143, E146 and E147 (elsewhere the audio
// block has this address). The AF library's phase AF (FCS_IP) hands it a line set of phase pixels and a parameter
// block, a pass at a time, and goes on at its interrupt; what it leaves is a record a window, with the correlation's
// curve (I: from the inputs, the record's readers and E148's names). The lab has no phase pixels, so this is a register
// file whose run ends as the driver waits for it and whose records are zero. Who reads them on CPU 1 takes that as
// "nothing" or is named: the scan's direction skips a level of 0 (0x50965eac, 0x50965f69) and answers "none"; the sub
// task's mode 5 makes its record of zeros (0x50937829); the noise class (0x5092f86e) is refused by the lab
// (src/lab/afnative.mjs). The maps the AF itself reads are DSP job 0's (S-AFMAP). Evidence D unless tagged; addresses
// E143's.
//
//   +0x000  2 at the open (0x50957685), 0 at a start (0x509578ad), 2 and 3 at the close (0x509576fd, 0x50957719)
//   +0x004  status, write 1 to clear (the handler 0x5095798f): bit 0 the run's end, whose callback sets the AF's event;
//           bit 1 another callback (0x509579c8), never raised here (?)
//   +0x008  interrupt enable, 3 at a start (0x509578a6)
//   +0x010  the go (0x509578cd): 1, with 4 for the first block and 16 for a second
//   +0x014, +0x01c  the first and the second block's address, (address >> 7) << 3 (0x5095785f, 0x50957873)
//   +0x068  cleared by the lens controller's open (0x502c0e9f), as +0x000: storage
//   +0x420  2 then 8 at a start, 1 then 4 at the close: storage
//   +0x708..+0x71c, +0x748..+0x75c, +0x76c  twelve words of a table and their latch (0x509578d6): storage, meaning ?
// IRQ pfc.irq (281, attached at level 3, 0x50957651) is high while (status & enable) is not 0. An offset the driver
// does not name is refused, as is a debugger's write.
// A second block (the driver passes the constant 0x62aed974 where the byte 0xa33d0a90 is 1, 0x50955078..0x5095508c;
// nothing writes there, and the address loses its low seven bits, X all zero) asks for nothing (A-PFC-2); one with a
// value in it is refused.
// A-PFC-1 (A): a run ends RUN_NS of lab time after its go. The time is not known; the firmware waits 30 ms.
// The parameter block (1024 bytes, a template patched in 0x5095510f..0x50955f70), what the unit takes of it: +48 bit 12
// (accumulate) is refused, +76 the windows (bits 0..7) and the rows (8..13), +992 where the records go, coded as the
// block's address, +1004 and +1008 the strides of a window and of a row and +1012 (bits 0..6) a record's length, all
// three in units of 128 bytes.
import { BUS, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const PFC_RUN_NS = 1e5, BLOCK_SIZE = 1024;
const CTL = 0x00, STATUS = 0x04, ENABLE = 0x08, GO = 0x10, FIRST = 0x14, SECOND = 0x1c;
const KNOWN = new Set([CTL, STATUS, ENABLE, GO, FIRST, SECOND, 0x68, 0x420, 0x76c, ...[0x708, 0x748].flatMap((a) => [0, 1, 2, 3, 4, 5].map((k) => a + 4 * k))]);
const RUN = 1, WITH_FIRST = 4, WITH_SECOND = 16, S_END = 1, ACCUMULATE = 1 << 12, RUNS_KEPT = 64;
export const address = (v) => ((v >>> 3) << 7) >>> 0;

// a parameter block's {columns, rows, to, window, row, length} in bytes, or the reason it is not taken
export function pfcBlock(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u = (at) => v.getUint32(at, true);
  if (u(48) & ACCUMULATE) return 'it accumulates (+48 bit 12)';
  const p = { columns: u(76) & 0xff, rows: u(76) >>> 8 & 0x3f, to: address(u(992)), window: u(1004) * 128, row: u(1008) * 128, length: (u(1012) & 0x7f) * 128 };
  if (!p.columns || !p.rows || !p.to || !p.length || p.window < p.length || p.row < p.length || (p.row < p.window * p.columns && p.window < p.row * p.rows)) return `${p.columns} x ${p.rows} records of ${p.length} bytes to ${hex8(p.to)}, ${p.window} and ${p.row} bytes apart: not the form read`;
  return p;
}

export class PhaseCorrelator {
  // cfg: the board's pfc {base, irq}
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    this.cfg = { base: cfg.base, irq: cfg.irq };
    this.regs = new Map(); this.status = 0; this.enable = 0;
    this.due = Infinity; this.pending = null;
    this.runs = 0;
    this.log = [];                     // the newest runs that ended: {n, t_ns, ...pfcBlock}
    this.hang = false;                 // a run never ends (a test's control)
    this.connected = false;
  }
  // the unit at its address: the lens path's own few words of it (dev/lensssc.mjs units) are its registers from now on
  // (--af native: a session without keeps the lens controller's view of it, which refuses every other access)
  connect(lens) {
    const unit = lens.units.find((u) => u.base === this.cfg.base);
    if (!unit || this.connected) throw new RangeError(`om1.pfc: ${unit ? 'connected twice' : `the lens controller has no unit at ${hex8(this.cfg.base)}`}`);
    this.connected = true;
    for (const [off, v] of unit.words) this.regs.set(off, v);
    unit.device = { read: (off, w, dbg) => this.read(off, w, dbg), write: (off, v, w, dbg) => this.write(off, v, w, dbg) };
    this.intc.drive(this.cfg.irq);
    this.clock.add({ next: () => this.due, fire: () => this.end() });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.pfc UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  update() { this.intc.setLine(this.cfg.irq, (this.status & this.enable) !== 0); }
  read(off, size, dbg) {
    if (size !== 4 || !KNOWN.has(off)) return this.unknown('read', off, size, 0, dbg);
    return off === STATUS ? this.status : off === ENABLE ? this.enable : this.regs.get(off) ?? 0;
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || !KNOWN.has(off)) return this.unknown('write', off, size, value, dbg);
    if (off === STATUS) { this.status = (this.status & ~value) >>> 0; this.update(); return; }
    if (off === ENABLE) { this.enable = value; this.update(); return; }
    if (off === GO) {
      const why = this.start(value);
      if (why) return this.unknown('write', off, size, value, dbg, why);
    }
    this.regs.set(off, value);
  }
  // the go, or the reason it is refused
  start(value) {
    if (this.pending) return 'a go while a run is in progress';
    if ((value & ~WITH_SECOND) !== (RUN | WITH_FIRST)) return 'a go without the first block: not read';
    const at = address(this.regs.get(FIRST) ?? 0);
    if (!this.bus.span(at, BLOCK_SIZE)) return `its parameter block at ${hex8(at)} is not in the bus's memory`;
    const b = new Uint8Array(BLOCK_SIZE);
    this.bus.read(at, b);
    const p = pfcBlock(b);
    if (typeof p === 'string') return `the parameter block at ${hex8(at)}: ${p}`;
    if (!this.bus.span(p.to, p.row * (p.rows - 1) + p.window * (p.columns - 1) + p.length)) return `the parameter block at ${hex8(at)}: its records at ${hex8(p.to)} are not in the bus's memory`;
    if (value & WITH_SECOND) {
      const next = address(this.regs.get(SECOND) ?? 0);
      if (!this.bus.span(next, BLOCK_SIZE)) return `its second parameter block at ${hex8(next)} is not in the bus's memory`;
      this.bus.read(next, b);
      if (b.some((x) => x !== 0)) return `a second parameter block at ${hex8(next)} that is not all zero: not read`;
    }
    this.runs += 1;
    this.pending = { n: this.runs, t_ns: this.clock.t, ...p };
    this.due = this.hang ? Infinity : this.clock.t + PFC_RUN_NS;
    return null;
  }
  // the lab clock: the run ends, its records zero
  end() {
    const p = this.pending, none = new Uint8Array(p.length);
    for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.columns; c++) this.bus.write(p.to + r * p.row + c * p.window, none);
    this.due = Infinity; this.pending = null;
    this.log.push(p);
    if (this.log.length > RUNS_KEPT) this.log.shift();
    this.status = (this.status | S_END) >>> 0;
    this.update();
  }
}
