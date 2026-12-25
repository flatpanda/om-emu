// The debug UART at 0x98700000 (E143, E146, E147; docs/hle-gaps/4.6.md 4.6.33; D unless tagged, addresses E143's): the
// two registers the firmware's prints use. Its character write 0x500003e4 is the only code that touches them:
//   +0x1c  the free count: read at 0x500003ea, and again while it reads 0 (0x500003f2..0x500003f5)
//   +0x18  the transmit register: the character, written at 0x500003f8 as a word (extbu d0 before it)
// A write is one character of the core that makes it. The camera has one line for all four cores; the lab collects each
// core's characters apart, so that two cores' prints do not mix, and gives a line out at its LF: onLine(core, text),
// text as the caller printed it (every caller puts a CR before an LF, 0x50000433, 0x50002dec, 0x5012a637: dropped).
// What has no LF yet is pending(core); flush(core) gives it out (the cores' entry marks have none).
//   A-UARTFREE  the free count always reads 1: a character never waits. How deep the transmitter's queue is and how
//               fast it empties is not read (?); the code only tests the count against 0. room = 0 is the control: the
//               print then never ends
// Everything else is a bus error with a line on stderr: the receive side (+0x0c the count, +0x08 the character, read by
// 0x50000407 and 0x5000041d) and the set-up the boot makes (0x50000380..0x500003dd: +0x00, +0x04, +0x10, +0x14, +0x20,
// +0x28, +0x40), which the lab does not run; a width other than 4; a read of the transmit register or a write of the
// count.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

// the lines kept, and the length at which a line without an LF is given out as it stands (the firmware's lines have at
// most 128 bytes, 0x50002d8b)
const LINES = 256, LONG = 1024;

export class DebugUart {
  // cfg: the board's uart {base, size, free, send}
  constructor(machine, cfg) {
    this.m = machine;
    this.cfg = cfg;
    this.room = 1;                     // A-UARTFREE: what the free count reads
    this.chars = [0, 0, 0, 0];         // the characters taken, by core
    this.part = ['', '', '', ''];      // the line each core has begun
    this.lines = [];                   // the last lines given out: [core, text]
    this.onLine = null;
    addRegion({ base: cfg.base, size: cfg.size, kind: K_MMIO, name: 'om1.debug-uart',
      dev: { read: (a, w, dbg) => this.read((a >>> 0) - cfg.base, w, dbg),
        write: (a, v, w, dbg) => this.write((a >>> 0) - cfg.base, v >>> 0, w, dbg) } });
  }
  unknown(kind, off, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: om1.debug-uart UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  read(off, size, dbg) {
    if (off !== this.cfg.free || size !== 4) return this.unknown('read', off, size, 0, dbg);
    return this.room;
  }
  write(off, value, size, dbg) {
    if (dbg || off !== this.cfg.send || size !== 4 || value > 0xff) this.unknown('write', off, size, value, dbg);
    const core = this.m.cores?.cur ?? 0;
    this.chars[core] += 1;
    if (value === 10) this.give(core, `${this.part[core].replace(/\r$/, '')}\n`);
    else {
      this.part[core] += String.fromCharCode(value);
      if (this.part[core].length >= LONG) this.flush(core);
    }
  }
  give(core, text) {
    this.part[core] = '';
    this.lines.push([core, text]);
    if (this.lines.length > LINES) this.lines.shift();
    this.onLine?.(core, text);
  }
  // what a core has printed since its last LF, and the same given out as a line; '' when there is none
  pending(core) { return this.part[core]; }
  flush(core) {
    const text = this.part[core];
    if (text) this.give(core, text);
    return text;
  }
}
