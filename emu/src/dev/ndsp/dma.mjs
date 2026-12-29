// The DMA of the image engine's DSP (docs/hle-gaps/4.6.md 4.6.41): sixteen channels between the DRAM and the core's two
// vector memories. Channel n has the special registers 16 n + (D for the writes; what a register means: D where the
// addresses and sizes of the jobs 2, 9, 18 and 19 admit one reading, else I):
//   0  the start: the event's number, which 1 of channel 0 waits for
//   1  (channel 0's only) wait for the event
//   2  the form: 0x14 to F's lines and 0x1c to E's, 0x22 from F's and 0x23 from E's; 0x62 and 0x63 fill: one line of F or
//      E in every place (D: P11:0x00a0, one line of zeros over a plane); 4 to the parameters' bytes, 0x20 from them
//   3  packed pixels, unpacked to one a lane and packed again, in 16 bytes: 3 nine of 14 bits, 4 ten of 12, 5 twelve of 10, 6
//      fourteen of 9, 7 sixteen of 8, the first one lowest, the spare bits on top (X but for 5); 0: bytes as they are
//   4  the first line; of the forms 4 and 0x20 the first byte
//   5  the DRAM address, c its upper word (E146 and E147)
//   6  the lines' step from row to row, bytes      7  the DRAM's
//   8  a row's bytes in the lines         9  in the DRAM
//   a  the rows
//   d  how many lanes at a row's start are left out: of what comes from the DRAM (D: job 2's second tile starts 64 bytes,
//      40 pixels, before its place and wants 32: 8), and of the lines on the way out (X: job 8's strips)
// A-NDSPDMA-1 (I): a transfer is done as the bundle that starts it ends, after its stores. The programs wait for a
// transfer before they use what it brings or change what it takes.
import { NdspRefused } from './decode.mjs';
import { GROUP, PACKING, pack, unpack } from './pack.mjs';
import { hexDigits } from '../../util/hex.mjs';

const IN = { 0x14: 'F', 0x1c: 'E' }, OUT = { 0x22: 'F', 0x23: 'E' }, FILL = { 0x62: 'F', 0x63: 'E' }, TO_BYTES = 4, FROM_BYTES = 0x20;
const START = 0, WAIT = 1, FORM = 2, MODE = 3, LINE = 4, DRAM = 5, STEP = 6, PITCH = 7, BYTES = 8, DRAM_BYTES = 9, ROWS = 10, UPPER = 12, SKIP = 13;
const KNOWN = new Set([START, FORM, MODE, LINE, DRAM, STEP, PITCH, BYTES, DRAM_BYTES, ROWS, UPPER, SKIP]);
const LINE_BYTES = 64;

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
    const r = (k) => this.regs[16 * n + k], form = r(FORM), into = IN[form], fill = form in FILL, from = OUT[form] ?? FILL[form], mode = r(MODE), packing = PACKING[mode], skip = r(SKIP);
    const no = (why) => this.core.refuse(`the DMA's channel ${n}: ${why}`);
    const rows = r(ROWS), local = r(BYTES), step = fill ? 0 : r(STEP), out = r(DRAM_BYTES), pitch = r(PITCH), address = (r(DRAM) >>> 0) + (r(UPPER) >>> 0) * 2 ** 32;
    const size = () => `${rows} rows of ${local} and ${out} bytes, steps ${step}`;
    if (form === TO_BYTES || form === FROM_BYTES) return this.bytes(form === TO_BYTES, { no, rows, local, step: r(STEP), out, pitch, address, first: r(LINE), plain: mode === 0 && skip === 0, size });
    if (!into && !from) no(`the form 0x${form.toString(16)}`);
    if (mode && !packing) no(`the mode ${mode}`);
    if (rows === 0) return () => {};                         // (D: job 15 reads no sum for its first frame so, P15:0x10e0..0x1100)
    const lanes = packing ? out / GROUP * packing.per : out / 2;
    if (skip < 0 || skip >= lanes || (fill && skip)) no(`the word ${skip} in its register d`);
    if (rows < 1 || local <= 0 || out <= 0 || local % 2 || step % LINE_BYTES || (packing ? out % GROUP : out % 2)) no(size());
    // (a filled row is as long as the DRAM's, its line taken again and again)
    const mem = this.core.lines[into ?? from], first = r(LINE) * LINE_BYTES / 2 + (into ? 0 : skip), width = fill ? LINE_BYTES / 2 : into ? Math.min(lanes - skip, local / 2) : Math.min(lanes, local / 2 - skip);
    if (first < 0 || first + (rows - 1) * step / 2 + width > mem.length) no(`${rows} rows from line ${r(LINE)}`);
    this.log?.push({ n, dir: into ? 'in' : fill ? 'fill' : 'out', address, rows, lanes, line: r(LINE), mode, out, pitch, local, step, skip });
    const holes = this.core.holes[into ?? from], line = (at) => Math.floor(at / (LINE_BYTES / 2));
    return () => {
      const row = new Uint16Array(lanes);
      for (let y = 0; y < rows; y++) {
        const at = first + y * step / 2, ext = address + y * pitch, part = mem.subarray(at, at + width);
        if (from && holes.subarray(line(at), line(at + width - 1) + 1).some(Boolean)) no(`line ${line(at)} or one after it has no value`);
        if (into) {
          holes.fill(0, line(at), line(at + width - 1) + 1);
          const b = this.memory.read(ext, out);
          if (packing) unpack(mode, b, row); else row.set(new Uint16Array(b.buffer, b.byteOffset, out / 2));
          part.set(row.subarray(skip, skip + width));
        } else {
          const b = new Uint8Array(out);
          if (fill) for (let x = 0; x < lanes; x++) row[x] = part[x % width]; else row.set(part);
          if (packing) pack(mode, row, b); else new Uint16Array(b.buffer).set(row);
          this.memory.write(ext, b);
        }
      }
    };
  }
  // the bytes of the scalars' memory from the DRAM, or to it
  bytes(into, { no, rows, local, step, out, pitch, address, first, plain, size }) {
    const { core } = this, n = Math.min(local, out);
    if (!plain) no('packed or cut bytes');
    if (rows < 1 || n <= 0 || n % 4 || first % 4 || step % 4 || first < 0 || first + (rows - 1) * step + n > core.bytes.length) no(`${size()} from byte ${first}`);
    return () => {
      for (let y = 0; y < rows; y++) {
        const at = first + y * step, ext = address + y * pitch, words = core.holes.s.subarray(at >> 2, at + n >> 2);
        if (into) { words.fill(0); core.bytes.set(this.memory.read(ext, out).subarray(0, n), at); continue; }
        if (words.some(Boolean)) no(`the byte ${at} or one after it has no value`);
        this.memory.write(ext, core.bytes.slice(at, at + n));
      }
    };
  }
}
