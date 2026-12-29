// S-IMGPRO: the imgpro unit at 0x9c600000 (board imgpro; docs/om1-imgpro-spec.md, docs/hle-gaps/4.3a.md 4.3.1), the
// image library's unit 7 (its record 0x50481790(7), its trace record 0x50483474(7, ...)), which the library's request
// kinds 6, 13, 14, 16 and 17 drive (the kind table 0x6065a834: 13, 14, 16 and 17 to the handler 0x5046daa2, 6 to
// 0x5046dc32). A register file at the board's base with the behaviour the firmware's driver relies on, and of the
// unit's operations only the fills of kind 14 (op 3, modes 4 and 5) and kind 13's copies (op 3, modes 0 and 1,
// below), whose arithmetic the firmware's set-up gives; every other operation is refused (a bus error at the start),
// so nothing the lab does not know is computed. Evidence D unless tagged (the words the driver writes and reads
// are D; how the unit reads them is I, from the set-up's arithmetic and the callers' use of the fill); addresses
// E143's.
//
//   +0x000  written 1 by the unit's init 0x5050a6b2 (last) and by the end 0x5050a8e1, which reads it back (0x5050a923):
//           storage, and the model's power-down (I: the pair of +0x004)
//   +0x004  written 1 by the init (first) and by every kind's start before its parameters (0x5050a6ef, 0x5050a74e,
//           0x5050a7a9, 0x5050a804, 0x5050a86f): the model's power-up (I); a start while powered down is UNKNOWN
//   +0x008  written 1 by the end and by the interrupt handler's chained restart (0x5048c022): storage (I: a stop)
//   +0x00c, +0x018  written 1, in this order, by the go 0x5050a8ba and by the chained restart (0x5048c04a, 0x5048c050):
//           a write of 1 to +0x018 after one to +0x00c since the last start starts a run (I: the pair is the start);
//           any other value, or +0x018 without +0x00c, is UNKNOWN
//   +0x020  status, bit 0 a run's end (the handler 0x5048bfe3 reads it, ands it with +0x028 and writes the result back,
//           0x5048bfe8..f8: write 1 to clear, I); the go writes 1 before the start (clears a stale end)
//   +0x028  interrupt enable, bit 0 (the go writes 1, the handler 0, the end 1); IRQ imgpro.irq (300, which the
//           library's init attaches with the handler 0x5048bfe3 at level 4 on CPUs 0..3, 0x5048c728..0x5048c799, and
//           the go enables on the calling core, 0x50053ff6(300)) is high while (status & enable) bit 0 is set
//   +0x030, +0x040, +0x044, +0x048, +0x04c, +0x070, +0x074  written 1: the init +0x030 and +0x070, each start +0x040,
//           +0x048 and +0x074, the end +0x044, +0x04c and +0x070 (I: set and clear pairs of clock or power controls);
//           storage
//   parameters +0x080..+0x0c8, +0x0fc, +0x108, +0x380..+0x3ac: storage; a run reads those its mode names below
//   kind 6's blocks: its set-up 0x5050b328 also copies its parameter block through a base register into +0x10c..+0x1c0
//           and, by its +0x108, +0x1c4..+0x2cc (0), +0x2d0..+0x308 (1) or +0x30c..+0x368 (2): not in the model's map, a
//           bus error at the write; its op 3 copies the whole +0x380..+0x3ac (0x5050b512..28)
//   +0x3b0  kind 16's result (the handler copies it to the request's result word, 0x5048c06f): no run computes it, so a
//           read is UNKNOWN
// A run of op +0x108 = 3 (kind 14's set-up 0x5050b118 writes 3), computed only for kind 14's own program: +0x108,
// +0x380 and each word its mode lists below written since the last start, and no other parameter word (kind 6's op 3,
// which also writes +0x080..+0x08c, +0x0b4..+0x0c0 and every word of +0x380..+0x3ac, and kind 17, which writes no
// +0x380, are refused):
//   mode +0x380 = 4, the linear fill (the request without an image, 0x5050b18c..b3, as the fill 0x5048ee61 builds it):
//           destination dst with +0x084 = dst >> 4 and +0x390 = dst & 127 (the model takes dst from both and refuses
//           them when bits 4..6 disagree), +0x384 bytes, the value +0x398
//   mode +0x380 = 5, the rectangle fill (the request's image at its +32, 0x5050b132..88): the first row at +0x084 << 4
//           (the image's address >> 4 plus pitch * 2 * y >> 4), the pitch +0x0b8 << 4 bytes (pitch * 2 >> 4), the
//           column +0x390 bytes (x * 2), +0x394 = width in bytes (w * 2) | rows << 16, the value +0x398, +0x39c = 0
//   the value: the fill's 32-bit word, written as the CPU's little-endian store at a 4-byte aligned address (I; the
//           firmware composes it per pixel pair, 0x50490c89..a4: Y | Cb << 8 | Y << 16 | Cr << 24 for the image format
//           3074); a range that starts or ends off a 4-byte boundary is refused unless the value's 4 bytes are equal
//           (the word's phase there is not read)
//   the destination: bus addresses (src/dev/bus.mjs: the DRAM at 0xa0000000 and the live-view banks); a range outside
//           them is UNKNOWN
// S-PROCOPY (docs/hle-gaps/4.3.md 4.3.49; X, E147: Grainy Film's texture build 0x504ae099, its band copies through
// 0x5048fceb): mode +0x380 = 0, kind 13's linear copy (0x5050af26: +0x080 the source >> 4, +0x084 the destination >> 4,
// +0x390 both low 7 bits, +0x384 the count; X: 0x4dfd4400 to 0x4ef04400, 0xf30000 bytes, 1536 rows of the texture's
// 10368), only between two ranges neither of which touches the bus's memory: the lab holds no byte there, so the run
// moves none and raises its end after A-IMGPRO-1's time. The texture's area was such a range until REC's work pool went
// on the bus (src/fw/board.mjs work_pool, docs/hle-gaps/4.3.md 4.3.89); its copies move their bytes since (X, E143,
// E146, E147), and no run of the firmware seen so far takes this branch.
// The same copy between two ranges wholly on the bus's memory moves the bytes (docs/hle-gaps/4.8.md 4.8.36): D, the
// request is a memcpy, 0x5048ee39(dst, src, count), REC's own wrapper of which is traced as rec_ImgPro_mdl_memcpy, and
// its set-up gives +0x390 the source's low 7 bits and the destination's << 16 (0x5050af72..7f; E147's bands have both
// 0), any alignment. The set-up may split off a tail (0x5050afa3..e6), which the handler starts itself after the first
// part's end, writing +0x080, +0x084, +0x384 and +0x390 again and keeping +0x108 and +0x380, which it has just read as
// 3 and 0 (0x5048bff9..0x5048c056). A copy with one range on the bus's memory and the other off it is refused, and so
// is one whose +0x080 / +0x084 and +0x390 disagree.
// Kind 13's rectangle copy (docs/hle-gaps/4.8.md 4.8.37; X, E143: playback's index view, each thumbnail from the page it
// was scaled into to its cell in the plane, 144 x 108 pixels, through the library's scale 0x5048f7fc, which sends a scale
// of one 3074 image to another of the same size as kind 13, 0x5048f80a..0x5048f873): mode +0x380 = 1, the set-up
// 0x5050b000..0x5050b0b3 (D): the first rows at +0x080 << 4 and +0x084 << 4 (each image's address >> 4 plus its pitch
// >> 4 times its y), the pitches +0x0b4 << 4 and +0x0b8 << 4 bytes, +0x390 the columns in bytes, the source's |
// the destination's << 16, +0x394 = the width in bytes | the rows << 16 (a pixel 2 bytes where the destination format's
// low 5 bits are 2, 1 otherwise, 0x5050b006..12). A-IMGPRO-2 (I: the unit's own reading of the words is not read): the
// rows' bytes go over as they are, taken at the start. Both rectangles must lie on the bus's memory and share no byte
// (the unit's order is not read). Two rectangles side by side in one plane share none, though their address ranges
// cross: playback's touch swipe keeps its pictures so, five slots of 970 pixels in rows of 4928, and copies the first
// slot to the last (X, E143: 0xb8000000 to 0xb8001e50, 600 rows of 1940 bytes at the pitch 9856; docs/hle-gaps/4.8.md
// 4.8.51).
// A-IMGPRO-1: a run's bytes are written and its end raised RUN_NS of lab time after the start (I: the unit's time is
// not known; the firmware waits for the interrupt up to 1000 ms, 0x5049362a, so only the lab's pace depends on it).
// The older boards' layout (board imgpro.layout 2: the E144 family's thirteen bodies; docs/model-survey.md finding 188;
// D, addresses E144's): the same unit at 0x9cb00000 with IRQ 152 (the go 0x50355ce9, the handler 0x5035f673). Its 40
// offsets are the same on all thirteen (X, a scan of the operands); 0x9c600000 is another unit there. OFF to ENABLE and
// the controls are as above, but the library's init only clears +0x004, +0x030 and +0x000 (0x503554d6..e2), a start writes
// +0x074 1 and then 2 (0x50355c1a..23), the end +0x070 3 (0x50355d20), and the go writes no status. The parameters move:
//   +0x0f8  written by every start before its set-up: 6628 for the fill (0x50355c24), 228 for the copy (0x50355bd3). Its
//           meaning is not known: a run whose word is another is refused
//   mode +0x368, count +0x36c, column +0x378, size +0x37c, value +0x380, phase +0x384; the addresses +0x080 and +0x084
//           are whole and the pitches +0x0b4 and +0x0b8 in bytes
//   mode 4, the linear fill (0x50350115..30): +0x084 the destination, +0x36c the bytes, +0x378 = 0, the value
//   mode 5, the rectangle fill (0x503500ab..50350111): +0x084 the image's address + pitch * y, +0x0b8, +0x378 the column
//           (x * 2), +0x37c = width in bytes | rows << 16, +0x36c the area (the pitch * the rows), +0x384 the
//           column's low 2 bits: the value's phase (I)
//   mode 0, the linear copy (0x5034ff82..a4, the request the memcpy 0x50361c3d makes): +0x080, +0x084, +0x36c; the
//           handler chains no tail
//   mode 1, the rectangle copy (0x5034ffa7..50350031): +0x080 and +0x084 each image's address + its pitch * its y, the
//           pitches, +0x378 the destination's x * 2 alone, +0x37c = width in bytes | rows << 16. One column for both
//           rectangles (I): the set-up leaves the source's out, and the library's scale 0x503624f3 sends a copy here
//           only where the source's left column is the destination's (0x50362526..34: +24 - (+16 >> 1) against +16), a
//           test E143's 0x5048f7fc, whose unit has a column for each, does not make. X: E144's index view, the page
//           into the plane, 720 x 430 pixels at column 0 (docs/model-survey.md finding 213)
// A width other than 4, an unaligned access, an address outside the map, a debugger write and a start while a run is in
// progress are UNKNOWN (a bus error, printed for a CPU access). Built by the machine on a board that gives imgpro
// (src/machine.mjs); passive until the firmware writes it.
import { asked } from './imgreq.mjs';
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const IMGPRO_SIZE = 0x1000;
export const OFF = 0x000, ON = 0x004, STOP = 0x008, ARM = 0x00c, START = 0x018, STATUS = 0x020, ENABLE = 0x028;
const OP = 0x108, SRC = 0x080, DST = 0x084, SRC_PITCH = 0x0b4, DST_PITCH = 0x0b8;
export const MODE = 0x380;
const S_END = 1;
// the words written 1 by the init, the starts and the end (their meaning I)
const CONTROLS = new Set([0x030, 0x040, 0x044, 0x048, 0x04c, 0x070, 0x074]);
const OP_FILL = 3, LINEAR = 4, RECT = 5;
// S-PROCOPY: kind 13's linear copy; kind 13's rectangle copy
const COPY = 0, RCOPY = 1;
const range = (from, to) => Array.from({ length: (to - from) / 4 + 1 }, (_, i) => from + 4 * i);
// The register layouts (board imgpro.layout): params, every parameter word an absolute operand of the driver names (1:
// 0x5050af26..0x5050b547 and the handler 0x5048bfe3; 2: E144 0x5034ff5e..0x5035f685); result, kind 16's; the words'
// offsets; shift, by how much the addresses and pitches are shifted right; words, those each mode's set-up writes before
// every start of it (1: 0x5050b118..b5, 0x5050af26, 0x5050b000..0x5050b0b3; 2: 0x50350091, 0x5034ff5c, 0x5034ffa7);
// extra, the word a start writes before the set-up and its value by mode; chain, whether the handler starts a copy's
// tail itself; columns, whether a rectangle copy's column word holds the source's and the destination's or one for both
export const LAYOUTS = {
  1: {
    params: new Set([...range(0x080, 0x0c8), 0x0fc, OP, ...range(0x380, 0x3ac)]), result: 0x3b0, shift: 4, chain: true, extra: null, columns: 2,
    mode: MODE, count: 0x384, column: 0x390, size: 0x394, value: 0x398, phase: 0x39c, area: null,
    words: { [COPY]: [SRC, DST, 0x384, 0x390], [RCOPY]: [SRC, DST, SRC_PITCH, DST_PITCH, 0x390, 0x394],
      [LINEAR]: [DST, 0x384, 0x390, 0x398], [RECT]: [DST, DST_PITCH, 0x390, 0x394, 0x398, 0x39c] },
  },
  2: {
    params: new Set([...range(0x080, 0x08c), ...range(0x0b4, 0x0c0), 0x0f8, OP, ...range(0x368, 0x394), ...range(0x3b8, 0x3c4)]),
    result: null, shift: 0, chain: false, columns: 1, extra: { at: 0x0f8, value: { [COPY]: 228, [RCOPY]: 228, [LINEAR]: 6628, [RECT]: 6628 } },
    mode: 0x368, count: 0x36c, column: 0x378, size: 0x37c, value: 0x380, phase: 0x384, area: 0x36c,
    words: { [COPY]: [SRC, DST, 0x36c], [RCOPY]: [SRC, DST, SRC_PITCH, DST_PITCH, 0x378, 0x37c],
      [LINEAR]: [DST, 0x36c, 0x378, 0x380], [RECT]: [DST, DST_PITCH, 0x36c, 0x378, 0x37c, 0x380, 0x384] },
  },
};
// A-IMGPRO-1: 1 ms of lab time a run
export const RUN_NS = 1e6;
// the newest runs kept in the log: the IMG edge guard finds the fills and the copy that wrote IMG1's frame there
// (src/lab/display.mjs decoded_fit). After the index view's copy of its page each picture runs two more (4.2.17); a touch
// swipe's plane is 16 fills, and each picture that comes into view adds fills and a copy (4.8.51)
const RUNS_KEPT = 512;

// Whether two rectangles {at, bytes, rows, pitch} share a byte: their rows, each no longer than its pitch, are two
// ascending lists of ranges, gone through together
export function rectsShare(a, b) {
  for (let i = 0, j = 0; i < a.rows && j < b.rows;) {
    const p = a.at + i * a.pitch, q = b.at + j * b.pitch;
    if (p + a.bytes <= q) i++;
    else if (q + b.bytes <= p) j++;
    else return true;
  }
  return false;
}

export class Imgpro {
  // cfg: the board's imgpro {base, irq, layout}; bus: the machine's om1.bus (src/dev/bus.mjs)
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    this.cfg = { base: cfg.base, irq: cfg.irq, layout: cfg.layout };
    this.L = LAYOUTS[cfg.layout];
    if (!this.L) throw new Error(`om1.imgpro: the board's layout ${cfg.layout} is not one of ${Object.keys(LAYOUTS).join(', ')}`);
    this.regs = new Uint32Array(IMGPRO_SIZE / 4);
    this.status = 0; this.enable = 0;
    this.powered = false;              // the last of +0x000 / +0x004 written was +0x004 (I)
    this.armed = false;                // +0x00c written 1 since the last start
    this.written = new Set();          // the parameter words written since the last start
    this.due = Infinity; this.pending = null;
    this.data = null;                  // a rectangle copy's bytes, until its end
    this.runs = 0; this.touched = false;
    this.copies = 0;                   // S-PROCOPY: the linear copies between ranges off the bus's memory (no byte moved)
    this.rect_copies = 0;              // the rectangle copies (A-IMGPRO-2)
    this.log = [];                     // the newest runs: {n, t_ns, op, mode, dst, bytes, rows, pitch, value} (a copy's src too)
    this.dropped = 0;
    intc.drive(this.cfg.irq);
    addRegion({ base: cfg.base, size: IMGPRO_SIZE, kind: K_MMIO, name: 'om1.imgpro',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.imgpro UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}${asked(this.m)}`);
    throw BUS;
  }
  known(off) { return off === OFF || off === ON || off === STOP || off === ARM || off === START || off === STATUS || off === ENABLE || CONTROLS.has(off) || this.L.params.has(off); }
  busy() { return this.due !== Infinity; }
  update() { this.intc.setLine(this.cfg.irq, (this.status & this.enable & S_END) !== 0); }
  read(off, size, dbg) {
    if (size !== 4 || (off & 3)) return this.unknown('read', off, size, 0, dbg);
    if (off === this.L.result) return this.unknown('read', off, size, 0, dbg, 'kind 16\'s result: no run computes it');
    if (!this.known(off)) return this.unknown('read', off, size, 0, dbg);
    if (off === STATUS) return this.status;
    if (off === ENABLE) return this.enable;
    return this.regs[off >> 2];
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || (off & 3) || !this.known(off)) return this.unknown('write', off, size, value, dbg);
    this.touched = true;
    if (off === STATUS) { this.status = (this.status & ~value) >>> 0; this.update(); return; }
    if (off === ENABLE) {
      if (value & ~S_END) return this.unknown('write', off, size, value, dbg, 'an enable bit other than bit 0');
      this.enable = value; this.update(); return;
    }
    if (off === ARM || off === START) {
      if (value !== 1) return this.unknown('write', off, size, value, dbg, 'the start pair writes 1');
      if (off === ARM) { this.armed = true; this.regs[off >> 2] = value; return; }
      if (!this.armed) return this.unknown('write', off, size, value, dbg, '+0x018 without +0x00c since the last start');
      if (this.busy()) return this.unknown('write', off, size, value, dbg, 'a start while a run is in progress');
      if (!this.powered) return this.unknown('write', off, size, value, dbg, 'a start while powered down (+0x000 written last)');
      const why = this.start();
      // a refused start (a bus error, which stops a session) ends the program too
      if (why) { this.written.clear(); this.armed = false; return this.unknown('write', off, size, value, dbg, why); }
      this.regs[off >> 2] = value;
      return;
    }
    if (off === ON) this.powered = true;
    if (off === OFF) this.powered = false;
    if (this.L.params.has(off)) this.written.add(off);
    this.regs[off >> 2] = value;
  }
  r(off) { return this.regs[off >> 2]; }
  // Why the program written since the last start is not the whole of `mode`'s own, or null; what: the run in the message,
  // whose: its kind and mode
  program(mode, what, whose) {
    const { L } = this, own = [OP, L.mode, ...L.words[mode], ...(L.extra ? [L.extra.at] : [])], names = (l) => l.map((o) => '+0x' + o.toString(16)).join(', ');
    const need = own.filter((o) => !this.written.has(o)), extra = [...this.written].filter((o) => !own.includes(o));
    if (need.length) return `the ${what}'s ${names(need)} not written since the last start`;
    if (extra.length) return `${names(extra)} written since the last start: ${whose} writes only its own words`;
    if (L.extra && this.r(L.extra.at) !== L.extra.value[mode]) return `the ${what}'s ${names([L.extra.at])} ${this.r(L.extra.at)}: only ${L.extra.value[mode]} is read`;
    return null;
  }
  // an address or a pitch as the layout keeps it, in bytes
  bytes(off) { return (this.r(off) << this.L.shift) >>> 0; }
  // A start: the run's operation from the parameters written since the last start, or the reason it is refused
  start() {
    const { L } = this, op = this.r(OP), mode = this.r(L.mode);
    if (op !== OP_FILL || !Object.hasOwn(L.words, mode)) return `op ${op} mode ${mode}: only kind 14's fills (op 3, modes 4 and 5) and kind 13's copies (modes 0 and 1) are modelled`;
    if (mode === COPY) return this.startCopy();
    if (mode === RCOPY) return this.startRectCopy();
    const why = this.program(mode, 'fill', `kind 14's mode ${mode}`);
    if (why) return why;
    const value = this.r(L.value), uniform = ((value & 0xff) * 0x01010101) >>> 0 === value, column = this.r(L.column);
    let run;
    if (mode === LINEAR) {
      const at = this.bytes(DST), bytes = this.r(L.count);
      if (L.shift ? column > 127 || (at & 0x70) !== (column & 0x70) : column !== 0) return `the linear fill's +0x084 ${hex8(this.r(DST))} and +0x${L.column.toString(16)} ${hex8(column)} name different addresses`;
      run = { dst: L.shift ? ((at & ~0x7f) | column) >>> 0 : at, bytes, rows: 1, pitch: bytes };
    } else {
      const span = this.r(L.size), phase = this.r(L.phase), want = L.shift ? 0 : column & 3;
      if (phase !== want) return `the rectangle fill's +0x${L.phase.toString(16)} ${hex8(phase)}: only ${want} is read`;
      run = { dst: (this.bytes(DST) + column) >>> 0, bytes: span & 0xffff, rows: span >>> 16, pitch: this.bytes(DST_PITCH) };
      if (L.area !== null && this.r(L.area) !== run.pitch * run.rows) return `the rectangle fill's +0x${L.area.toString(16)} ${this.r(L.area)}, not its pitch ${run.pitch} times its ${run.rows} rows`;
    }
    const { dst, bytes, rows, pitch } = run;
    if (!bytes || !rows) return `an empty fill (${bytes} bytes, ${rows} rows)`;
    if (rows > 1 && pitch < bytes) return `rows of ${bytes} bytes at a pitch of ${pitch}`;
    const aligned = (dst & 3) === 0 && (bytes & 3) === 0 && (rows === 1 || (pitch & 3) === 0);
    if (!aligned && !uniform) return `the value ${hex8(value)} at ${hex8(dst)} (${bytes} bytes a row, pitch ${pitch}): its phase off a 4-byte boundary is not read`;
    const last = dst + (rows - 1) * pitch;
    if (!this.bus.span(dst, bytes) || !this.bus.span(last, bytes) || (rows > 1 && !this.bus.span(dst, last + bytes - dst))) return `the fill's ${rows} rows of ${bytes} bytes from ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
    this.runs += 1;
    this.pending = { n: this.runs, t_ns: this.clock.t, op, mode, dst, bytes, rows, pitch, value };
    this.written.clear();
    this.armed = false;
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // kind 13's linear copy (mode 0): between two ranges on the bus's memory the bytes; S-PROCOPY: between two ranges off
  // it no byte moved, the end raised
  startCopy() {
    const { L } = this, bad = this.program(COPY, 'linear copy', 'kind 13\'s linear copy');
    if (bad) return bad;
    const bytes = this.r(L.count);
    let from = this.bytes(SRC), to = this.bytes(DST);
    if (L.shift) {                                                                 // the low 7 bits are the column word's
      const low = this.r(L.column), lo = low & 0xffff, hi = low >>> 16;
      if (lo > 127 || hi > 127 || (from & 0x70) !== (lo & 0x70) || (to & 0x70) !== (hi & 0x70)) return `the linear copy's +0x080 ${hex8(this.r(SRC))}, +0x084 ${hex8(this.r(DST))} and +0x390 ${hex8(low)} disagree`;
      from = ((from & ~0x7f) | lo) >>> 0; to = ((to & ~0x7f) | hi) >>> 0;
    }
    if (!bytes) return 'an empty linear copy';
    const moved = this.bus.span(from, bytes) && this.bus.span(to, bytes);
    const touches = (a) => { for (let o = 0; o < bytes; o += 0x1000) if (this.bus.span(a + o, 1)) return true; return this.bus.span(a + bytes - 1, 1); };
    if (!moved && (touches(from) || touches(to))) return `the linear copy of ${bytes} bytes from ${hex8(from)} to ${hex8(to)} lies on the bus's memory only in part`;
    this.runs += 1;
    if (!moved) this.copies += 1;
    this.pending = { n: this.runs, t_ns: this.clock.t, op: OP_FILL, mode: COPY, src: from, dst: to, bytes, rows: 0, pitch: bytes, value: null, moved };
    this.written.clear();
    this.armed = false;
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // Kind 13's rectangle copy (mode 1, A-IMGPRO-2): the source's rows read at the start, written with the end
  startRectCopy() {
    const { L } = this, bad = this.program(RCOPY, 'rectangle copy', 'kind 13\'s rectangle copy');
    if (bad) return bad;
    const word = this.r(L.column), from = L.columns === 2 ? word & 0xffff : word, to = L.columns === 2 ? word >>> 16 : word, span = this.r(L.size), bytes = span & 0xffff, rows = span >>> 16;
    const src = (this.bytes(SRC) + from) >>> 0, dst = (this.bytes(DST) + to) >>> 0;
    const spitch = this.bytes(SRC_PITCH), pitch = this.bytes(DST_PITCH);
    if (!bytes || !rows) return `an empty rectangle copy (${bytes} bytes, ${rows} rows)`;
    if (from + bytes > spitch || to + bytes > pitch) return `a rectangle copy of rows of ${bytes} bytes from ${from} to ${to} at the pitches ${spitch} and ${pitch}`;
    const ssize = (rows - 1) * spitch + bytes, dsize = (rows - 1) * pitch + bytes;
    if (!this.bus.span(src, ssize) || !this.bus.span(dst, dsize)) return `the rectangle copy's ${rows} rows of ${bytes} bytes from ${hex8(src)} (pitch ${spitch}) to ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
    if (rectsShare({ at: src, bytes, rows, pitch: spitch }, { at: dst, bytes, rows, pitch })) return `the rectangle copy's source ${hex8(src)} and destination ${hex8(dst)} overlap: the unit's order is not read`;
    const data = new Uint8Array(rows * bytes);
    for (let k = 0; k < rows; k++) this.bus.read(src + k * spitch, data.subarray(k * bytes, (k + 1) * bytes));
    this.runs += 1;
    this.rect_copies += 1;
    this.data = data;
    this.pending = { n: this.runs, t_ns: this.clock.t, op: OP_FILL, mode: RCOPY, src, src_pitch: spitch, dst, bytes, rows, pitch, value: null };
    this.written.clear();
    this.armed = false;
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // the lab clock: the run's bytes written, its end raised
  complete(at) {
    if (this.due > at) return;
    const p = this.pending, data = this.data;
    this.due = Infinity; this.pending = null; this.data = null;
    if (p.mode === COPY) {
      // (the handler's chained tail keeps the copy's +0x108 and +0x380)
      if (this.L.chain) { this.written.add(OP); this.written.add(MODE); }
      if (p.moved) { const b = new Uint8Array(p.bytes); this.bus.read(p.src, b); this.bus.write(p.dst, b); }
    } else if (data) for (let k = 0; k < p.rows; k++) this.bus.write(p.dst + k * p.pitch, data, k * p.bytes, p.bytes);
    else {
      const row = new Uint8Array(p.bytes);
      for (let i = 0; i < p.bytes; i++) row[i] = (p.value >>> (8 * ((p.dst + i) & 3))) & 0xff;
      for (let k = 0; k < p.rows; k++) this.bus.write(p.dst + k * p.pitch, row);
    }
    this.log.push(p);
    if (this.log.length > RUNS_KEPT) { this.log.shift(); this.dropped += 1; }
    this.status = (this.status | S_END) >>> 0;
    this.update();
  }
  // the newest run, or null before the first end
  last() { return this.log.at(-1) ?? null; }
}
