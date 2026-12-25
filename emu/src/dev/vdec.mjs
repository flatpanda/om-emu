// The movie decoder's three units at 0x99400000 + (n << 16) (board vdec; docs/hle-gaps/4.8.md 4.8.54), which CPU 1's AV
// middleware drives for Play Movie. What a unit computes is not modelled and nothing stands in for it: this is the
// register file of the driver's reset and set-up (storage, two self-clearing bits), up to the start of an operation,
// which is refused by name. Evidence D unless tagged; addresses E143's, as the driver has them in the disassembly.
//
//   +0x00000  written 0 by stage A's reset (0x51744955); another value is UNKNOWN
//   +0x00008  status (I): written 2, then read until bit 1 is clear (0x5174497e, 0x51741d4c): reads 0 (A-VDEC-1)
//   +0x00018  control bits (I: clocks and resets), each set or cleared alone (0x5168181a..0x51681db0): storage
//   +0x0001c  interrupt enables of the unit (0x5175a318): storage
//   +0x000a0  the stream reader's start (0x5175a311: 1) and stop (0x51745463: 0): storage
//   +0x000a4, +0x000ac, +0x000dc  its limits in use and modes (0x5175a2b6, 0x5175a2da, 0x5175a1ad): storage
//   +0x000a8  written 1, then read until bit 0 is clear (0x51745488): a reset (I), reads 0 (A-VDEC-1)
//   +0x000b0..+0x000c4  its addresses, bus and window ones (0x5175a169..0x5175a18d; X: +0x000b0 the picture's first
//             byte less 2, an Annex B stream the demuxer made from the file's length-prefixed one): storage
//   +0x000e0  the interrupt enables of +0x000e4 (0x5175a43f: 3): storage
//   two blocks alike, stage A's at +0x4000 and stage B's at +0x8000:
//     +0x000  control: bits 13 and 14 the channel, bits 8..11 the operation's group, bits 4, 5, 7 and 15 set at the
//             reset (0x51744a03.., 0x517454e7..): storage
//     +0x004  the operation, its bits 8 and up: the driver writes it last (0x51754521) and then waits for IRQ 305 (its
//             handler 0x51741cb4 reads +0x000e4 and writes it back; bits 0 and 1 are the ones enabled). Refused here
//     +0x008, +0x00c  the operation's parameters (0x51754517, 0x5175451c), +0x144..+0x150 and +0x158..+0x178 cleared at
//             the reset, +0x2b0 cleared before an operation (0x51754676): storage
// After its interrupt the driver reads what the unit parsed: +0x8010, +0x8014, +0x8024, +0x8104, +0x813c, +0x81b8
// (0x51754ae2..0x51754b05) and further registers for each kind of unit, so the headers of the stream are the
// hardware's work too, and an answer without them is refused by the codec (CAvpiVdeH264Codec.cpp line 562, X).
// An offset not listed, a width other than 4 and a debugger write are UNKNOWN too: a bus error, printed for a CPU
// access.
// A-VDEC-1 (I): a word reads 0 before the first write, and the two resets are over at once.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const UNITS = 3, STRIDE = 0x10000;
const range = (lo, hi) => Array.from({ length: (hi - lo) / 4 + 1 }, (_, i) => lo + 4 * i);
const RESET_A = 0x00000, STATUS = 0x00008, RESET_S = 0x000a8, END = 0x000e4, OP = 0x004;
const BLOCKS = [0x4000, 0x8000];
const BLOCK = [0x000, 0x008, 0x00c, ...range(0x144, 0x150), ...range(0x158, 0x178), 0x2b0];
const STORAGE = new Set([0x00018, 0x0001c, 0x000a0, 0x000a4, 0x000ac, ...range(0x000b0, 0x000c4), 0x000dc, 0x000e0,
  ...BLOCKS.flatMap((b) => BLOCK.map((o) => b + o))]);
const NAMES = new Map([[BLOCKS[0] + OP, 'stage A'], [BLOCKS[1] + OP, 'stage B']]);

export class Vdec {
  // cfg: the board's vdec {base}
  constructor(machine, cfg) {
    this.m = machine; this.cfg = { base: cfg.base };
    this.regs = new Map();             // address offset -> the word last written
    this.touched = false; this.refused = null;   // the operation refused: {unit, stage, value, pc, why}
    addRegion({ base: cfg.base, size: UNITS * STRIDE, kind: K_MMIO, name: 'om1.vdec',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg),
        write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    const at = `${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`;
    if (!dbg) this.m.stderr(`om-emu: om1.vdec UNKNOWN ${kind} ${at}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  read(off, size, dbg) {
    const r = off % STRIDE;
    if (size !== 4) return this.unknown('read', off, size, 0, dbg);
    if (r === STATUS || r === RESET_S) return 0;
    if (!STORAGE.has(r) && !NAMES.has(r)) return this.unknown('read', off, size, 0, dbg);
    return this.regs.get(off) ?? 0;
  }
  write(off, value, size, dbg) {
    const r = off % STRIDE, unit = Math.floor(off / STRIDE);
    value >>>= 0;
    if (dbg || size !== 4) return this.unknown('write', off, size, value, dbg);
    this.touched = true;
    if (NAMES.has(r)) {
      const why = `the movie decoder is not modelled: unit ${unit}, ${NAMES.get(r)}'s operation, whose end the driver `
        + `waits for in ${hex8(this.cfg.base + unit * STRIDE + END)} with IRQ 305`;
      this.refused = { unit, stage: NAMES.get(r), value, pc: ctx.pc() >>> 0, why };
      return this.unknown('write', off, size, value, dbg, why);
    }
    if ((r === RESET_A && value === 0) || (r === STATUS && value === 2)) return undefined;
    if (r === RESET_S && value === 1) return undefined;
    if (!STORAGE.has(r)) return this.unknown('write', off, size, value, dbg);
    this.regs.set(off, value);
    return undefined;
  }
}
