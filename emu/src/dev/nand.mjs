// S-NANDCTL: the NAND flash controller at 0x98d01000 (board nand; docs/hle-gaps/4.6.md 4.6.35), as the flash driver of
// E143, E146 and E147 uses it: page reads and programs by DMA, block erases, the spare words by register access, the
// chip's status and the interrupt. D on E143 (disassembly notation) unless tagged; E146's and E147's drivers have the
// same words (src/fw/facts.mjs nandDriver):
//   +0x038  ECC on (0x5000159a): 0 around the bad-block marks' read (0x50000f29, 0x50000fc7), else 1: storage
//   +0x05c  the main area's bytes, +0x060 the spare area's: 2048 and 128 (0x50001400..0x50001409), 2160 and 8 around the
//           marks' write (0x500013c9..0x500013d7): storage
//   +0x104  the interrupt status, write 1 to clear (0x500015eb): a DMA read or program ends with 0x9004 (0x50000e96,
//           0x50001329), an erase with 0x1100 (0x50001529), a register program with 0x9080 (0x500013f5). The driver
//           waits for all of these bits, clears them and takes any bit left as an error (0x5000161d..0x5000162d), so a
//           command ends with just these
//   +0x108  the interrupt enable: 4 for a DMA, 0x100 for an erase (0x50000dd0, 0x5000147f), 0 in the handler
//           (0x5003ecc1): the line (IRQ 237) is status & enable (I: the handler clears the enable alone, and the
//           waiting code then finds the status still set, 0x50000e96)
//   +0x194  bits corrected in the last read, low 5 bits (0x50000ebe; above 13 the driver replaces the block): 0, the
//           lab's chip has no bit errors (A-NANDCHIP)
//   +0x1c0  DMA on, 1 before a DMA command and 0 after its end (0x50000e30, 0x50000ec7): a DMA command without it is
//           UNKNOWN
//   +0x800  the command address, +0x804 its data:
//     0x08000000 | page  data 0x014020nn, the RAM address, 0: read nn pages (1 or 64: 0x50000e46, 0x5000113d);
//                        0x014021nn: program nn (0x500012db); 1: erase the page's block (0x500014ec); 0x41 and 0x42:
//                        the spare and the main area for register access (0x500013c0, 0x50001416)
//     0x04000000 | page  data words: program them at the column the area registers give (0x500013db..0x500013f4)
//     0x0c000000         data 0x70, then 0x0c000002 and a byte read: the chip's status (0x500015b6..0x500015c7): 0xe0,
//                        ready and not write protected, or 0x80 while a command runs (A-NANDCHIP)
//     below 0x04000000   a read: the word of the last read page at that column, its spare area from 0x800
//                        (0x50000f95..0x50000fb6)
// The words are those of the Denali controller in Linux's driver (I, from memory).
// The chip: 0x800 blocks of 64 pages of 2048 + 128 bytes. Its content comes from the lab (connect: page -> its 2048
// bytes, or null for an erased one); a page programmed or erased is the device's own from then on. A program clears
// bits and sets none, as NAND flash does; an erase sets all.
// Time, A-NANDTIME (I; no source for this chip): 25 us for a read command and 20.48 us a page (100 MB/s), 200 us more a
// page to program, 1 ms to erase a block. The driver polls the status at most 0x1ffff times (0x500015fc) and takes a
// status that never came as success; the lab's poll of seven instructions gives up after 1.8 ms, sooner than a
// camera's (I: there a register read costs more), so every command ends within that.
// Any other offset, width, value or order, a command while one runs or before the lab has connected a content, and a
// debugger access are UNKNOWN (a bus error): the driver takes a status of 0 for success, so a command the model does not
// know must not pass in silence. Built by the machine on a board that gives nand; not in the address map until connected.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const ECC = 0x038, MAIN = 0x05c, SPARE = 0x060, STATUS = 0x104, ENABLE = 0x108, CORRECTED = 0x194, DMA = 0x1c0, ADDR = 0x800, DATA = 0x804;
const NAND_SIZE = 0x808;
export const PAGE = 2048, SPARE_BYTES = 128, BLOCK_PAGES = 64, BLOCKS = 0x800;
export const READ_NS = 25000, PAGE_NS = 20480, PROGRAM_NS = 200000, ERASE_NS = 1000000;
export const DONE = { dma: 0x9004, program: 0x9080, erase: 0x1100 };
const CHIP_READY = 0xe0, CHIP_BUSY = 0x80;

export class NandController {
  // sched: the machine's event scheduler (its time option), or null; cfg: the board's nand {base, irq}
  constructor(machine, clock, intc, bus, sched, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.sched = sched;
    this.cfg = { base: cfg.base, irq: cfg.irq };
    this.content = null;                           // (page) => Uint8Array(2048) or null, the lab's (connect)
    this.regs = { [ECC]: 1, [MAIN]: PAGE, [SPARE]: SPARE_BYTES, [ENABLE]: 0, [DMA]: 0 };
    this.status = 0;
    this.addr = 0;                                 // +0x800
    this.words = [];                               // the data words of the command being given
    this.spare = false;                            // register access to the spare area (0x41)
    this.chip = 0;                                 // the chip's status command given (0x70)
    this.cmd = null;                               // the command that runs: {op, page, n, ram, bytes}
    this.due = Infinity;                           // the time it ends
    this.pages = new Map();                        // page -> its 2176 bytes, once the session programmed or erased it
    this.buffer = null;                            // the last page read, main and spare
    this.corrected = 0;                            // +0x194 (A-NANDCHIP; a test sets it to have a block replaced)
    this.counts = { read: 0, program: 0, erase: 0, mark: 0 };   // pages read and programmed, blocks erased, marks written
  }
  // the chip's content, from the lab; the polls need a clock that moves with the instructions. The registers and the
  // IRQ line are mapped here: without a chip an access faults as in any unmapped place (test_ustart.mjs reads the
  // start tasks' stops there), and nothing of the board changes
  connect(content) {
    if (!this.sched) throw new Error('om1.nand: the NAND controller needs the machine\'s time option (its driver polls)');
    if (this.content) throw new Error('om1.nand: a chip is connected already');
    this.content = content;
    const { base, irq } = this.cfg;
    addRegion({ base, size: NAND_SIZE, kind: K_MMIO, name: 'om1.nand',
      dev: { read: (a, w, dbg) => this.read(a - base, w, dbg), write: (a, v, w, dbg) => this.write(a - base, v, w, dbg) } });
    this.intc.drive(irq);
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.nand UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  update() { this.intc.setLine(this.cfg.irq, (this.status & this.regs[ENABLE]) !== 0); }
  get enabled() { return this.regs[ENABLE] !== 0; }
  // a page's 2176 bytes, main then spare
  page(p) {
    const own = this.pages.get(p);
    if (own) return own;
    const out = new Uint8Array(PAGE + SPARE_BYTES).fill(0xff), main = this.content(p);
    if (main) out.set(main);
    return out;
  }
  program(p, column, bytes) {
    const b = this.page(p).slice();
    for (let i = 0; i < bytes.length; i++) b[column + i] &= bytes[i];
    this.pages.set(p, b);
  }
  read(off, size, dbg) {
    if (dbg || !this.content) return this.unknown('read', off, size, 0, dbg, 'no chip connected');
    if (off === DATA) {
      const col = this.addr;
      if (col === 0x0c000002 && size === 1 && this.chip === 0x70) return this.cmd ? CHIP_BUSY : CHIP_READY;
      if (col < PAGE + SPARE_BYTES && !(col & 3) && size === 4 && this.buffer && !this.cmd) {
        const b = this.buffer;
        return (b[col] | b[col + 1] << 8 | b[col + 2] << 16 | b[col + 3] << 24) >>> 0;
      }
      return this.unknown('read', off, size, 0, dbg, `command address ${hex8(col)}`);
    }
    if (size !== 4) return this.unknown('read', off, size, 0, dbg);
    if (off === STATUS) return this.status;
    if (off === CORRECTED) return this.corrected;
    return this.unknown('read', off, size, 0, dbg);
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || !this.content) return this.unknown('write', off, size, value, dbg, this.content ? '' : 'no chip connected');
    switch (off) {
      case STATUS: this.status = (this.status & ~value) >>> 0; this.update(); return;
      case ENABLE: if (value !== 0 && value !== 4 && value !== 0x100) break; this.regs[off] = value; this.update(); return;
      case ECC: case DMA: if (value > 1 || this.cmd) break; this.regs[off] = value; return;
      case MAIN: case SPARE: if (this.cmd) break; this.regs[off] = value; return;
      case ADDR:
        if (this.words.length) return this.unknown('write', off, size, value, dbg, `a command of ${this.words.length} words not finished`);
        this.addr = value;
        return;
      case DATA: return this.command(value);
    }
    return this.unknown('write', off, size, value, dbg);
  }
  // a data word: the command the address gives
  command(value) {
    const no = (why) => this.unknown('write', DATA, 4, value, false, `command address ${hex8(this.addr)}: ${why}`);
    if (this.addr === 0x0c000000) { if (value !== 0x70) return no('only the status command 0x70'); this.chip = value; return; }
    if (this.cmd) return no('a command runs');
    const kind = this.addr >>> 26, page = this.addr & 0x3ffffff;
    if (page >= BLOCKS * BLOCK_PAGES) return no('past the chip');
    if (kind === 1) {                              // the spare words by register, at the column the area registers give
      const n = this.regs[SPARE], column = this.regs[MAIN];
      if (!this.spare || n === 0 || (n & 3) || (column & 3) || column + n > PAGE + SPARE_BYTES) return no(`a register program of ${n} bytes at column ${column}`);
      this.words.push(value);
      if (4 * this.words.length < n) return;
      const bytes = new Uint8Array(new Uint32Array(this.words).buffer);
      this.words = [];
      return this.start({ op: 'mark', page, n: 1, column, bytes }, PAGE_NS + PROGRAM_NS);
    }
    if (kind !== 2) return no('not a command of the driver');
    if (this.words.length === 0) {
      if (value === 0x41 || value === 0x42) { this.spare = value === 0x41; return; }
      if (value === 1) {
        if (page % BLOCK_PAGES) return no('an erase inside a block');
        return this.start({ op: 'erase', page, n: BLOCK_PAGES }, ERASE_NS);
      }
      const n = value & 0xff;
      if ((value & ~0x1ff) !== 0x01402000 || n === 0) return no('not a DMA word of the driver');
      if (page % BLOCK_PAGES + n > BLOCK_PAGES) return no(`${n} pages across a block's end`);
      if (!this.regs[DMA] || this.spare) return no('a DMA with DMA off or the spare area on');
    }
    if (this.words.length === 2 && value !== 0) return no('a high address word');
    this.words.push(value);
    if (this.words.length < 3) return;
    const [w, ram] = this.words, n = w & 0xff, write = (w & 0x100) !== 0;
    this.words = [];
    // the DRAM through either of the CPU's views (the driver hands on its caller's pointer), or in a boot memory that has
    // only its bus address (src/dev/bus.mjs direct)
    const direct = this.bus.direct?.(ram, n * PAGE) === true, at = direct ? ram : ((ram & 0x1fffffff) | 0xa0000000) >>> 0, top = ram >>> 29;
    if ((!direct && top !== 3 && top !== 5) || (ram & 3) || !this.bus.span(at, n * PAGE)) return no(`a DMA of ${n} pages at ${hex8(ram)}`);
    const bytes = new Uint8Array(n * PAGE);
    if (write) this.bus.read(at, bytes);
    else for (let i = 0; i < n; i++) { this.buffer = this.page(page + i).slice(); bytes.set(this.buffer.subarray(0, PAGE), i * PAGE); }
    this.start({ op: write ? 'program' : 'read', page, n, at, bytes }, READ_NS + n * (PAGE_NS + (write ? PROGRAM_NS : 0)));
  }
  start(cmd, ns) {
    this.cmd = cmd;
    this.due = this.clock.t + ns;
    this.sched.at(this.due, this, 'done');
  }
  onEvent() {
    const { op, page, n, at, column, bytes } = this.cmd;
    this.cmd = null;
    this.due = Infinity;
    if (op === 'read') { this.bus.write(at, bytes); this.counts.read += n; }
    else if (op === 'program') { for (let i = 0; i < n; i++) this.program(page + i, 0, bytes.subarray(i * PAGE, (i + 1) * PAGE)); this.counts.program += n; }
    else if (op === 'mark') { this.program(page, column, bytes); this.counts.mark += 1; }
    else { for (let i = 0; i < n; i++) this.pages.set(page + i, new Uint8Array(PAGE + SPARE_BYTES).fill(0xff)); this.counts.erase += 1; }
    this.status = (this.status | (op === 'erase' ? DONE.erase : op === 'mark' ? DONE.program : DONE.dma)) >>> 0;
    this.update();
  }
}
