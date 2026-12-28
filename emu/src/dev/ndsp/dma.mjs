// The DMA of the image engine's DSP (docs/hle-gaps/4.6.md 4.6.41): sixteen channels between the DRAM and the core's two
// vector memories. Channel n has the special registers 16 n + (D for the writes; what a register means: D where the
// addresses and sizes of the jobs 2, 9, 18 and 19 admit one reading, else I):
//   0  the start: the event's number, which 1 of channel 0 waits for
//   1  (channel 0's only) wait for the event
//   2  the form: 0x14 to F's lines and 0x1c to E's, 0x22 from F's and 0x23 from E's
//   3  4: packed pixels of 12 bits, ten in 16 bytes, unpacked to one a lane and packed again; 0: bytes as they are
//   4  the first line                     5  the DRAM address, c its upper word (E146 and E147)
//   6  the lines' step from row to row, bytes      7  the DRAM's
//   8  a row's bytes in the lines         9  in the DRAM
//   a  the rows
//   d  of packed pixels to the lines, how many at a row's start are left out (D: job 2's second tile starts 64 bytes, 40
//      pixels, before its place and wants 32: 8); another use is refused
// A-NDSPDMA-1 (I): a transfer is done as the bundle that starts it ends, after its stores. The programs wait for a
// transfer before they use what it brings or change what it takes.
import { NdspRefused } from './decode.mjs';
import { packRow, unpackRow } from '../imgraw.mjs';
import { hexDigits } from '../../util/hex.mjs';

const IN = { 0x14: 'F', 0x1c: 'E' }, OUT = { 0x22: 'F', 0x23: 'E' }, PACKED = 4;
const START = 0, WAIT = 1, FORM = 2, MODE = 3, LINE = 4, DRAM = 5, STEP = 6, PITCH = 7, BYTES = 8, DRAM_BYTES = 9, ROWS = 10, UPPER = 12, SKIP = 13;
const KNOWN = new Set([START, FORM, MODE, LINE, DRAM, STEP, PITCH, BYTES, DRAM_BYTES, ROWS, UPPER, SKIP]);
const LINE_BYTES = 64, GROUP = 16, PIXELS = 10;

export class NdspDma {
  constructor(core, memory) { this.core = core; this.memory = memory; this.regs = new Int32Array(256); this.starts = 0; this.log = null; }
  write(sr, value) {
    if (sr > 255) return this.core.refuse(`the special register ${hexDigits(sr, 3)}`);
    if (sr === WAIT) return undefined;                       // (every transfer is done already)
    if (!KNOWN.has(sr & 15)) return this.core.refuse(`the special register ${hexDigits(sr, 2)}`);
    if ((sr & 15) === START) { const job = this.transfer(sr >> 4); this.starts++; this.core.dmas.push(job); return undefined; }
    this.regs[sr] = value;
    return undefined;
  }
  // the transfer a channel's registers describe, as a function that does it
  transfer(n) {
    const r = (k) => this.regs[16 * n + k], form = r(FORM), into = IN[form], from = OUT[form], packed = r(MODE) === PACKED;
    const no = (why) => this.core.refuse(`the DMA's channel ${n}: ${why}`);
    const rows = r(ROWS), local = r(BYTES), step = r(STEP), out = r(DRAM_BYTES), pitch = r(PITCH), address = (r(DRAM) >>> 0) + (r(UPPER) >>> 0) * 2 ** 32;
    if (!into && !from) no(`the form 0x${form.toString(16)}`);
    if (r(MODE) && !packed) no(`the mode ${r(MODE)}`);
    const skip = r(SKIP);
    if (skip && !(into && packed && skip > 0 && skip < PIXELS)) no(`the word ${skip} in its register d`);
    if (rows < 1 || local <= 0 || out <= 0 || local % 2 || step % LINE_BYTES || (packed ? out % GROUP : out % 2)) no(`${rows} rows of ${local} and ${out} bytes, steps ${step}`);
    const mem = this.core.lines[into ?? from], first = r(LINE) * LINE_BYTES / 2, lanes = packed ? out / GROUP * PIXELS : out / 2, width = Math.min(lanes - skip, local / 2);
    if (first < 0 || first + (rows - 1) * step / 2 + width > mem.length) no(`${rows} rows from line ${r(LINE)}`);
    this.log?.push({ n, dir: into ? 'in' : 'out', address, rows, lanes, line: r(LINE) });
    const holes = this.core.holes[into ?? from], covered = Math.ceil(width / (LINE_BYTES / 2));
    return () => {
      for (let y = 0; y < rows; y++) {
        const at = first + y * step / 2, ext = address + y * pitch, line = at / (LINE_BYTES / 2), part = mem.subarray(at, at + width);
        if (from && holes.subarray(line, line + covered).some(Boolean)) no(`line ${line} or one after it has no value`);
        if (into) {
          holes.fill(0, line, line + covered);
          const b = this.memory.read(ext, out);
          if (packed) { const row = new Uint16Array(lanes); unpackRow(b, row); part.set(row.subarray(skip, skip + width)); } else part.set(new Uint16Array(b.buffer, b.byteOffset, out / 2).subarray(0, width));
        } else {
          const row = new Uint16Array(lanes), b = new Uint8Array(out);
          row.set(part);
          if (packed) packRow(row, b); else new Uint16Array(b.buffer).set(row);
          this.memory.write(ext, b);
        }
      }
    };
  }
}
