// S-CIC: the RAW codec ("CIC", the firmware's name for it: rec_raw_cic_start, iseq_raw_edit_if_cic.c) at 0x9be80000
// (board cic; docs/hle-gaps/4.8.md 4.8.36, 4.3.md 4.3.91). Its encoder compresses the shot's Bayer frame into the
// .ORF's strip, its decoder expands a strip for playback's RAW edit: the stream of ciccodec.mjs, held to camera files,
// between two places of the bus's memory. A strip longer than the limit ends with status bit 3 and no byte written; the
// driver turns that into the status 0x8a10, on which REC's own rec_raw_cic_error records the frame uncompressed.
// Evidence D unless tagged; addresses E143's.
//
//   +0x000  the init 0x5101722a and the end 0x5101747a write 2, then 3; the encoder's start 0x5101727e 2 before its
//           parameters and 0 before the go; the handler 2 on an error (I: a mode, 0 running): storage
//   +0x004  status, write 1 to clear (the handler 0x510174c7 reads it, ands it with +0x008 and writes 2047 back). As
//           the handler takes an encoder's bits (0x51017593): 4 the end (the length +0x140, the status 0x8a10 where it
//           is above the limit the caller gave, else 0), 8 the status 0x8a10 at once: so bit 3 is taken as the output
//           limit reached (I, by the shared status); a decoder's: 4 the end with 0, 8 nothing (0x5101753d); 16..256 the
//           errors, on which it stops the unit first
//   +0x008  interrupt enable (the start writes 508); IRQ cic.irq (280, which the init 0x51017051 attaches with the
//           handler 0x51017197 at level 5 on CPUs 0..3) is high while (status & enable) is not 0
//   +0x00c, +0x010  written 1: the power-off's and the power-on's step (I): storage
//   +0x040, +0x044, +0x048  the go: +0x048 = 16 (I: a reset), then 1 the start; the handler's error stop writes
//           +0x040 and +0x048 = 2: storage, only +0x048 = 1 starts
//   +0x084 the raw frame >> 4 and +0x08c the strip >> 4, in both directions; +0x088 the columns in units of 32 bytes
//   (the buffer's | the coded ones << 16; X: 268 and 261, 5360 and 5220 columns of 20 a unit at 12 bits,
//   0x510172c1..0x51017334; 18 at 14 bits, E146 0x51021063), +0x094 the limit >> 5 bytes, or the decoder's length in
//   units of 32, +0x0c0 0 the encoder and 1 the decoder, +0x0c4 the depth's code (7: 12 bits; 10: 14), +0x0e4 the
//   decoder's length in bytes, +0x104 the coded columns | the rows << 16, +0x108 the rows, +0x0c8..+0x0e0 and +0x100 the
//   coding's 14 parameters (PARAM_WORDS; the strip's own tags hold them again), +0x090 0
//   +0x140  the length of the last strip coded (read and dropped once at a start)
//   +0x16c  a word the driver reads after an encoder's end, which REC puts into the file's tag 0x0654 (0x50550400):
//           A-CIC-2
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
// On that layout nothing is coded: the encoder ends every run at the limit and the decoder is refused, as no session of
// the lab's reaches either there.
// Refused with a bus error at the start: a depth other than 12 and 14 bits (the packing of the others is not known), a
// parameter the driver does not write, a frame or a strip off the bus's memory, a strip that is no stream of the
// encoder's (what the error bits mean is not known); and an offset no operand of the driver names, a value of +0x000 it
// does not write, a width other than 4 and a debugger write.
// A-CIC-1: a run reads its source at its start and ends, with its output written, RUN_NS of lab time later (I: the
// unit's time is not known).
// A-CIC-2: +0x16c reads 0 (?: camera files have 97 to 173 in the tag, a TG-7's 0; no code found reads it back).
// The decoder leaves the buffer's columns behind the coded ones as they were (?).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';
import { CicError, PACK12, PACK14, decode, encode, packRow, packRow14, unpackRow, unpackRow14 } from './ciccodec.mjs';

const SIZE = 0x1000;
const STATUS = 0x004, ENABLE = 0x008, GO = 0x048, RAW = 0x084, COLUMNS = 0x088, STRIP = 0x08c, LIMIT = 0x094, DECODE = 0x0c0, DEPTH = 0x0c4, BYTES = 0x0e4, SIZE_WORD = 0x104, ROWS = 0x108, LENGTH = 0x140;
const S_END = 4, S_LIMIT = 8;
// the depths whose packing is known, by +0x0c4's code
const DEPTHS = { 7: { bits: 12, pack: PACK12, put: packRow, get: unpackRow }, 10: { bits: 14, pack: PACK14, put: packRow14, get: unpackRow14 } };
const range = (lo, hi) => Array.from({ length: (hi - lo) / 4 + 1 }, (_, i) => lo + 4 * i);
// the offsets every board's driver names
const COMMON = [0x000, STATUS, ENABLE, 0x040, 0x044, GO, ...range(0x084, 0x094), ...range(0x0c0, 0x0e4), ...range(0x100, 0x108), 0x140, 0x16c, 0x180, 0x184];
// a board's unit (cic.layout): every offset an absolute operand of its driver names (OM1 0x5101722a..0x510175d4, OLD
// E142's 0x50b9357a..0x50b9379c), the values the driver writes to +0x000, the shift of the two addresses, and whether
// its runs are coded here
export const LAYOUTS = {
  OM1: { known: new Set([...COMMON, 0x00c, 0x010, ...range(0x340, 0x348), ...range(0x380, 0x388), ...range(0x3c0, 0x3c8)]), modes: [0, 2, 3], shift: 4, coder: true },
  OLD: { known: new Set(COMMON), modes: [0, 2, 14, 15], shift: 0, coder: false },
};
// the 14 parameters: [name, offset, low bit, width]; a word's other bits are 0
const PARAM_WORDS = [['SepBitNum', 0x0c8, 0, 32], ['ThPred', 0x0cc, 0, 16], ['ImaginVal', 0x0cc, 16, 16], ['Equation', 0x0d0, 0, 8], ['RestCut', 0x0d0, 8, 24],
  ['ThDiff', 0x0d4, 0, 8], ['ThRunSm', 0x0d4, 8, 24], ['KparaSm', 0x0d8, 0, 8], ['ThKparaSm', 0x0d8, 8, 8], ['KparaRo', 0x0d8, 16, 16],
  ['ThKparaRo', 0x0dc, 0, 8], ['KparaMax', 0x0dc, 8, 24], ['MaxPrefix', 0x0e0, 0, 32], ['RstLength', 0x100, 0, 32]];
// the words a start writes before its go (a decoder's +0x0e4 too)
const NEED = [...range(0x084, 0x094), ...range(0x0c0, 0x0e0), ...range(0x100, 0x108)];
export const RUN_NS = 1e6;
// the runs kept in the log: one shot's .ORFs are read from it at its end (src/lab/rec.mjs image_native), 27 at the ISO, A-B
// and G-M brackets together (docs/hle-gaps/4.3.md 4.3.70)
const RUNS_KEPT = 32;

export class Cic {
  // bus: the memory (src/dev/bus.mjs); cfg: the board's cic {base, irq, layout}
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    this.cfg = { base: cfg.base, irq: cfg.irq, layout: cfg.layout };
    this.L = LAYOUTS[cfg.layout];
    if (!this.L) throw new RangeError(`cic: the board's layout ${cfg.layout}, want one of ${Object.keys(LAYOUTS).join(', ')}`);
    this.regs = new Uint32Array(SIZE / 4);
    this.status = 0; this.enable = 0;
    this.written = new Set();          // the words written since the last start
    this.due = Infinity; this.pending = null; this.out = null;
    this.runs = 0; this.touched = false;
    // the newest runs: {n, t_ns, op 'encode' or 'decode', src, dst, limit, depth, blocks: [the buffer's columns, the
    // coded], length: the strip's bytes, null where the encoder reached the limit}
    this.log = [];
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
  // a start, or the reason it is refused
  start() {
    if (this.due !== Infinity) return 'a start while a run is in progress';
    const op = this.r(DECODE) === 0 ? 'encode' : 'decode';
    if (this.r(DECODE) > 1) return `+0x0c0 ${this.r(DECODE)}, neither the encoder nor the decoder`;
    if (op === 'decode' && !this.L.coder) return 'the decoder (+0x0c0 = 1) is not modelled';
    const need = (op === 'decode' ? [...NEED, BYTES] : NEED).filter((o) => !this.written.has(o));
    if (need.length) return `${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last start`;
    const size = this.r(COLUMNS), raw = (this.r(RAW) << this.L.shift) >>> 0, strip = (this.r(STRIP) << this.L.shift) >>> 0;
    const run = { n: this.runs + 1, t_ns: this.clock.t, op, src: op === 'encode' ? raw : strip, dst: op === 'encode' ? strip : raw, limit: (this.r(LIMIT) << 5) >>> 0, depth: this.r(DEPTH), blocks: [size & 0xffff, size >>> 16], length: null };
    let out = null;
    if (this.L.coder) {
      try { out = this.code(run); } catch (e) { if (e instanceof CicError) return e.message; throw e; }
      if (typeof out === 'string') return out;
    }
    this.runs += 1;
    this.pending = run; this.out = out;
    this.written.clear();
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // the run's output for complete(): the status and the rows to write, pitch apart {status, data, at, row, pitch} (data
  // null: none), or the reason the run is refused
  code(run) {
    const [mem, used] = run.blocks, word = this.r(SIZE_WORD), width = word & 0xffff, height = word >>> 16;
    const D = DEPTHS[run.depth];
    if (!D) return `the depth code ${run.depth}: only 12 bits (7) and 14 (10) have a known packing`;
    if (height !== this.r(ROWS) || width !== used * 2 * D.pack.pixels || used > mem || !width || !height) return `+0x088 ${hex8(this.r(COLUMNS))}, +0x104 ${hex8(word)} and +0x108 ${hex8(this.r(ROWS))} give no frame`;
    const params = Object.fromEntries(PARAM_WORDS.map(([k, o, at, bits]) => [k, bits === 32 ? this.r(o) : (this.r(o) >>> at) % 2 ** bits]));
    const frame = { width, height, depth: D.bits }, pitch = mem * 2 * D.pack.bytes, bytes = used * 2 * D.pack.bytes, raw = run.op === 'encode' ? run.src : run.dst;
    if (!this.bus.span(raw, pitch * height)) return `the raw frame's ${height} rows of ${pitch} bytes from ${hex8(raw)} are not on the bus's memory`;
    if (run.op === 'decode') {
      const n = this.r(BYTES);
      if (run.limit !== Math.ceil(n / 32) * 32) return `+0x094 ${hex8(this.r(LIMIT))} is not the strip's ${n} bytes in units of 32`;
      if (!this.bus.span(run.src, n)) return `the strip's ${n} bytes from ${hex8(run.src)} are not on the bus's memory`;
      const strip = new Uint8Array(n);
      this.bus.read(run.src, strip);
      const px = decode(strip, frame, params);
      run.length = n;
      const data = new Uint8Array(bytes * height);
      for (let y = 0; y < height; y++) D.put(px, y * width, data, y * bytes, width);
      return { status: S_END, data, at: raw, row: bytes, pitch };
    }
    const px = new Uint16Array(width * height), row = new Uint8Array(bytes);
    for (let y = 0; y < height; y++) { this.bus.read(raw + y * pitch, row); D.get(row, 0, px, y * width, width); }
    const strip = encode(px, frame, params);
    if (strip.length > run.limit) return { status: S_LIMIT, data: null };
    if (!this.bus.span(run.dst, strip.length)) return `the strip's ${strip.length} bytes from ${hex8(run.dst)} are not on the bus's memory`;
    run.length = strip.length;
    return { status: S_END, data: strip, at: run.dst, row: strip.length, pitch: strip.length };
  }
  // the lab clock: the run ends, its output written; without a coder at the limit, no byte written
  complete(at) {
    if (this.due > at) return;
    this.due = Infinity;
    const run = this.pending, o = this.out;
    this.pending = this.out = null;
    if (o?.data) for (let i = 0; i * o.row < o.data.length; i++) this.bus.write(o.at + i * o.pitch, o.data, i * o.row, o.row);
    if (run.op === 'encode' && run.length !== null) this.regs[LENGTH >> 2] = run.length;
    this.log.push(run);
    this.status = (this.status | (o?.status ?? S_LIMIT)) >>> 0;
    if (this.log.length > RUNS_KEPT) this.log.shift();
    this.update();
  }
}
