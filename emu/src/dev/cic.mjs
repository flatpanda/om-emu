// S-CIC: the RAW codec ("CIC", the firmware's name for it: rec_raw_cic_start, iseq_raw_edit_if_cic.c) at 0x9be80000
// (board cic; docs/hle-gaps/4.8.md 4.8.36). On the camera its encoder compresses the shot's Bayer frame into the .ORF's
// strip. What it computes is not known, so nothing is computed here: a register file with the behaviour the firmware's
// driver relies on, whose encoder answers every run with the output limit reached (status bit 3) and writes no byte.
// The driver turns that into the status 0x8a10, on which REC's own rec_raw_cic_error records the frame uncompressed:
// a path of the firmware's, with no made-up stream. Evidence D unless tagged; addresses E143's.
//
//   +0x000  the init 0x5101722a and the end 0x5101747a write 2, then 3; the encoder's start 0x5101727e 2 before its
//           parameters and 0 before the go; the handler 2 on an error (I: a mode, 0 running): storage
//   +0x004  status, write 1 to clear (the handler 0x510174c7 reads it, ands it with +0x008 and writes 2047 back). As
//           the handler takes an encoder's bits (0x51017593): 4 the end (the length +0x140, the status 0x8a10 where it
//           is above the limit the caller gave, else 0), 8 the status 0x8a10 at once: so bit 3 is taken as the output
//           limit reached (I, by the shared status); 16..256 the errors, on which it stops the unit first
//   +0x008  interrupt enable (the start writes 508); IRQ cic.irq (280, which the init 0x51017051 attaches with the
//           handler 0x51017197 at level 5 on CPUs 0..3) is high while (status & enable) is not 0
//   +0x00c, +0x010  written 1: the power-off's and the power-on's step (I): storage
//   +0x040, +0x044, +0x048  the go: +0x048 = 16 (I: a reset), then 1 the start; the handler's error stop writes
//           +0x040 and +0x048 = 2: storage, only +0x048 = 1 starts
//   +0x084 the source >> 4, +0x088 the columns in blocks (the buffer's | the coded ones << 16; X: 268 and 261, 5360 and
//   5208 columns in blocks of 20 at 12 bits, 0x510172c1..0x51017334), +0x08c the destination >> 4, +0x094 the limit
//   >> 5 bytes, +0x0c0 0 the encoder and 1 the decoder, +0x0c4 the depth's code (7: 12 bits),
//   +0x0c8..+0x0e4, +0x090, +0x100..+0x108 the coding's parameters (the strip's own tags hold them again): storage
//   +0x140  the length (read and dropped once at a start), 0 here: no run writes one
//   +0x180, +0x184  busy bits the handler's error stop waits on: 0 here
//   +0x340..+0x348, +0x380..+0x388, +0x3c0..+0x3c8  written at the start and the end: storage
// The boards before the OM-1 (layout OLD; docs/model-survey.md finding 189) have the unit at 0x9b700000 with 28 of the
// 39 registers above and IRQ 145, 96 on the E118 family. Their driver writes one sequence on the 16 bodies (E142's start
// 0x50b93526, end 0x50b93694, handler 0x50b936ac; E118's 0x50a92d6a, 0x50a92efb, 0x50a92f13; D). It differs from
// E143's in five things: no +0x00c and +0x010, no +0x340.., +0x380.., +0x3c0..; the end writes 14, then 15 to +0x000;
// +0x048 gets the 1 with no 16 before it; +0x084 and +0x08c take the whole address (0x50b93593, 0x50b935a6); +0x088
// has the buffer's columns twice (0x50b9359a..0x50b935a0). The handler takes the status bits as E143's does (bit 3
// 0x8a10, bit 2 the length); the E118 family's sums a length a slice from +0x140 on (0x50a92ff2..0x50a9301e), of which
// its one caller has one (0x50503df5), so the words behind +0x140 stay unknown here.
// The decoder (+0x0c0 = 1, a RAW's playback and edit) is refused: a bus error at the start, as is an offset no operand
// of the driver names, a value of +0x000 it does not write, a width other than 4 and a debugger write.
// A-CIC-1: a run ends RUN_NS of lab time after its start (I: the unit's time is not known).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const SIZE = 0x1000;
const STATUS = 0x004, ENABLE = 0x008, GO = 0x048, DECODE = 0x0c0;
const S_LIMIT = 8;
const range = (lo, hi) => Array.from({ length: (hi - lo) / 4 + 1 }, (_, i) => lo + 4 * i);
// the offsets every board's driver names
const COMMON = [0x000, STATUS, ENABLE, 0x040, 0x044, GO, ...range(0x084, 0x094), ...range(0x0c0, 0x0e4), ...range(0x100, 0x108), 0x140, 0x16c, 0x180, 0x184];
// a board's unit (cic.layout): every offset an absolute operand of its driver names (OM1 0x5101722a..0x510175d4, OLD
// E142's 0x50b9357a..0x50b9379c), the values the driver writes to +0x000, and the shift of the two addresses
export const LAYOUTS = {
  OM1: { known: new Set([...COMMON, 0x00c, 0x010, ...range(0x340, 0x348), ...range(0x380, 0x388), ...range(0x3c0, 0x3c8)]), modes: [0, 2, 3], shift: 4 },
  OLD: { known: new Set(COMMON), modes: [0, 2, 14, 15], shift: 0 },
};
// the words an encoder's start writes before its go
const NEED = [...range(0x084, 0x094), ...range(0x0c0, 0x0e0), ...range(0x100, 0x108)];
export const RUN_NS = 1e6;
const RUNS_KEPT = 16;

export class Cic {
  // cfg: the board's cic {base, irq, layout}
  constructor(machine, clock, intc, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc;
    this.cfg = { base: cfg.base, irq: cfg.irq, layout: cfg.layout };
    this.L = LAYOUTS[cfg.layout];
    if (!this.L) throw new RangeError(`cic: the board's layout ${cfg.layout}, want one of ${Object.keys(LAYOUTS).join(', ')}`);
    this.regs = new Uint32Array(SIZE / 4);
    this.status = 0; this.enable = 0;
    this.written = new Set();          // the words written since the last start
    this.due = Infinity; this.pending = null;
    this.runs = 0; this.touched = false;
    this.log = [];                     // the newest runs: {n, t_ns, src, dst, limit, depth, blocks: [the buffer's columns, the coded]}
    intc.drive(this.cfg.irq);
    addRegion({ base: cfg.base, size: SIZE, kind: K_MMIO, name: 'om1.cic',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.cic UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  update() { this.intc.setLine(this.cfg.irq, (this.status & this.enable) !== 0); }
  r(off) { return this.regs[off >> 2]; }
  read(off, size, dbg) {
    if (size !== 4 || !this.L.known.has(off)) return this.unknown('read', off, size, 0, dbg);
    return off === STATUS ? this.status : off === ENABLE ? this.enable : this.r(off);
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || !this.L.known.has(off) || (off === 0 && !this.L.modes.includes(value))) return this.unknown('write', off, size, value, dbg);
    this.touched = true;
    if (off === STATUS) { this.status = (this.status & ~value) >>> 0; this.update(); return; }
    if (off === ENABLE) { this.enable = value; this.update(); return; }
    if (off === GO && value === 1) {
      const why = this.start();
      if (why) return this.unknown('write', off, size, value, dbg, why);
    }
    this.written.add(off);
    this.regs[off >> 2] = value;
  }
  // an encoder's start, or the reason it is refused
  start() {
    if (this.due !== Infinity) return 'a start while a run is in progress';
    if (this.r(DECODE) !== 0) return 'the decoder (+0x0c0 = 1) is not modelled';
    const need = NEED.filter((o) => !this.written.has(o));
    if (need.length) return `${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last start`;
    const size = this.r(0x088);
    this.runs += 1;
    this.pending = { n: this.runs, t_ns: this.clock.t, src: (this.r(0x084) << this.L.shift) >>> 0, dst: (this.r(0x08c) << this.L.shift) >>> 0, limit: (this.r(0x094) << 5) >>> 0, depth: this.r(0x0c4), blocks: [size & 0xffff, size >>> 16] };
    this.written.clear();
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // the lab clock: the run ends with the output limit reached, no byte written
  complete(at) {
    if (this.due > at) return;
    this.due = Infinity;
    this.log.push(this.pending);
    this.pending = null;
    if (this.log.length > RUNS_KEPT) this.log.shift();
    this.status = (this.status | S_LIMIT) >>> 0;
    this.update();
  }
}
