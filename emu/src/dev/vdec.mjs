// The movie decoder's three units at 0x99400000 + (n << 16) (board vdec; docs/hle-gaps/4.8.md 4.8.54, 4.8.56), which
// CPU 1's AV middleware drives for Play Movie (CAvpiVdeH264Driver). A unit has two halves that run jobs of their own:
// BACD, which reads a picture's headers (and decodes the entropy code of a CABAC stream), and the main half, which makes
// the picture. S-VDEC stands in for the BACD half's header job on unit 0: it reads the stream's headers from the memory
// the job names (src/dev/h264.mjs) and answers what the driver reads of them. The main half is not modelled: its
// operation is refused by name. Evidence D unless tagged; addresses E143's, as the driver has them in the disassembly.
//
//   main half
//   +0x00000  0, then 1: an operation's start (0x51759818, 0x51759892..0x517598a1), before its parameter words: storage
//   +0x00004  written 1 between the two (0x51759894): storage
//   +0x00008  status (I): written 2, then read until bit 1 is clear (0x5174497e, 0x51741d4c): reads 0 (A-VDEC-1)
//   +0x0000c..+0x00070  the operation's configuration, addresses, limits and sizes (0x51758ec7): storage
//   +0x00018  control bits (I: clocks and resets), each set or cleared alone (0x5168181a..0x51681db0): storage
//   +0x0001c  interrupt control: bits 0..5 the main half's, bit 6 BACD's (0x5175a318): storage
//   +0x00080  the main half's second interrupt control (0x5175a416: 3): storage
//   BACD half
//   +0x000a0  the start (0x5175a311: 1) and the stop (0x51745463: 0)
//   +0x000a4  which addresses are given, 3 both (0x5175a2b6); +0x000ac configuration (0x5175a2da): storage
//   +0x000a8  written 1, then read until bit 0 is clear (0x51745488): a reset, reads 0 (A-VDEC-1); a job in progress
//             ends without an answer (I)
//   +0x000b0  the stream, a bus address (X: the stream's first byte less 2, both bytes 0); +0x000b8 the entropy unit's
//             output; +0x000b4, +0x000bc its work area; +0x000c0, +0x000c4 limits, -1 for none (0x5175a169..0x5175a18d)
//   +0x000dc  the addresses' upper bits, 3 for each (0x5175a1ad)
//   +0x000e0  the enables of +0x000e4 (0x5175a43f: 3)
//   +0x000e4  status, write 1 to clear: the handler of IRQ 305 (0x51741cb4) stores it, writes it back and reads it up to
//             ten times until those bits are clear, or a job counts as failed (0x5175a819)
//   +0x00418  the current addresses' upper bits, read with each result (0x5175a6b8): 0, as the limits' (I)
//   two blocks alike, the main half's at +0x4000 and BACD's at +0x8000:
//     +0x000  control: bits 13 and 14 the channel, bits 8..11 the operation's group, bits 4, 5, 7 and 15 set at the
//             reset (0x51744a03.., 0x517454e7..): storage
//     +0x004  the operation, its bits 8 and up: the driver writes it last (BACD 0x51754521, main 0x51751b1a), so a job
//             runs from this write (I). The header job of BACD (command 0x2220: 0x5175438e) is group 13, 0x100 here
//             and bit 3 without bits 0 and 1 in +0x00c
//     +0x008, +0x00c  the operation's parameters (0x51754517, 0x5175451c), +0x144..+0x150 and +0x158..+0x178 cleared at
//             the reset, +0x2b0 cleared before an operation (0x51754676): storage; the main half's header job writes
//             +0x200 and +0x208..+0x218 too (0x51753057..0x51753158)
//   A header job's answer, read by 0x51754a81 once the interrupt has come (S-VDEC):
//     +0x8010  bits 8..13 the result's code: 33..36 mean no error (0x51683139). 35 (A-VDECCODE)
//     +0x8014  bits 16, 17 and 18: the codec wants all three (0x51684dcf..0x51684dee; I: the parameter sets and the
//              slice's header are there); bit 21 a frame, not a field (0x51754b22)
//     +0x8024  bits 0..1 the slice's type (I: slice_type, 0 P and 2 I), which this result's reader drops
//     +0x8104  bits 24..31 the coded width in macroblocks less 1, 16..23 the height's (0x51754c2e..0x51754c4c), bits
//              4..7 log2_max_frame_num_minus4 (I: 4 is added to them), which this result's reader drops
//     +0x813c  bit 7 entropy_coding_mode_flag (I, A-VDECPATH): 0 sends the driver to the main half at once
//              (0x51684e58..0x51684e76); +0x81b8. The other bits of these words are not known and read 0
// S-VDEC's assumptions (docs/hle-gaps/4.8.md 4.8.56): A-VDECIE (+0xe0 = 3 enables the status's bits 0 and 1, and +0x1c
// bit 6 = 0 leaves BACD's interrupt on: the only values the driver writes; others are refused), A-VDECDONE (a job ends
// with status bit 0; nothing in the firmware tests which), A-VDECTIME (JOB_NS after its last word), A-VDECCODE, A-VDECPATH.
// Refused by name: the main half's operation, any BACD operation but the header job, a job on units 1 and 2 (their
// interrupts have no handler), and a stream of another form than the lab's movie files have (src/dev/h264.mjs), with
// what it has. The job writes nothing at +0xb8: with bit 7 clear the driver does not take it. An offset not listed, a
// width other than 4, an answer read before a job's end and a debugger write are UNKNOWN too: a bus error, printed for a
// CPU access.
// A-VDEC-1 (I): a word reads 0 before the first write, and the two resets are over at once.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';
import { StreamError, readPicture } from './h264.mjs';

const UNITS = 3, STRIDE = 0x10000;
const range = (lo, hi) => Array.from({ length: (hi - lo) / 4 + 1 }, (_, i) => lo + 4 * i);
const START_M = 0x00000, STATUS_M = 0x00008, IE = 0x0001c, START_B = 0x000a0, GIVEN = 0x000a4, RESET_B = 0x000a8, STREAM = 0x000b0, LIMITS = [0x000c0, 0x000c4],
  UPPER = 0x000dc, ENABLE = 0x000e0, STATUS_B = 0x000e4, UPPER_NOW = 0x00418;
const MAIN = 0x4000, BACD = 0x8000, OP = 0x004, PARAM = 0x00c;
const BLOCK = [0x000, 0x008, PARAM, ...range(0x144, 0x150), ...range(0x158, 0x178), 0x2b0];
const STORAGE = new Set([0x00004, 0x0000c, 0x00010, 0x00014, 0x00018, IE, ...range(0x00020, 0x0003c), 0x00058, 0x00070, 0x00080,
  GIVEN, 0x000ac, ...range(STREAM, 0x000c4), UPPER, ENABLE, ...[MAIN, BACD].flatMap((b) => BLOCK.map((o) => b + o)),
  MAIN + 0x200, ...range(MAIN + 0x208, MAIN + 0x218)]);
const ANSWER = [0x8010, 0x8014, 0x8024, 0x8104, 0x813c, 0x81b8];
const S_DONE = 1, S_ENABLED = 3, NONE = 0xFFFFFFFF;
const GROUP_BACD = 13, HEADER_JOB = 0x100, CODE_GOOD = 35;      // (A-VDECCODE)
// A-VDECTIME: 1 ms of lab time a job (I: the unit's time is not known; a picture's jobs have to fit its 1/60 s)
export const JOB_NS = 1e6;
// the stream's part that is read for its headers: an access unit delimiter, the parameter sets and six SEI units of 64
// bytes at most come before the first slice (0x516e90ac..0x516e9629)
export const HEAD_BYTES = 4096;
const JOBS_KEPT = 16;

export class Vdec {
  // cfg: the board's vdec {base, irq_bacd}
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.cfg = { base: cfg.base, irq_bacd: cfg.irq_bacd };
    this.regs = new Map();             // address offset -> the word last written
    this.touched = false; this.refused = null;   // the operation refused: {unit, stage, value, pc, why}
    this.held = { sps: new Map(), pps: new Map() };   // the parameter sets that have come
    this.status = 0;                   // unit 0's +0xe4
    this.answer = null;                // the last job's words: offset -> value, null before one and while one runs
    this.due = Infinity; this.pending = null;
    this.jobs = 0;                     // S-VDEC's header jobs so far
    this.log = [];                     // the newest ones: {n, t_ns, end_ns, stream, types, slice, mbs}
    intc.drive(cfg.irq_bacd);
    addRegion({ base: cfg.base, size: UNITS * STRIDE, kind: K_MMIO, name: 'om1.vdec',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg),
        write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    const at = `${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`;
    if (!dbg) this.m.stderr(`om-emu: om1.vdec UNKNOWN ${kind} ${at}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  // an operation refused by name: the session's stop says why (src/lab/cpu1.mjs problem)
  refuse(off, value, stage, why) {
    this.refused = { unit: Math.floor(off / STRIDE), stage, value, pc: ctx.pc() >>> 0, why };
    return this.unknown('write', off, 4, value, false, why);
  }
  update() { this.intc.setLine(this.cfg.irq_bacd, (this.status & (this.regs.get(ENABLE) ?? 0) & S_ENABLED) !== 0); }
  read(off, size, dbg) {
    const r = off % STRIDE;
    if (size !== 4) return this.unknown('read', off, size, 0, dbg);
    if (r === STATUS_M || r === RESET_B) return 0;
    if (off === STATUS_B) return this.status;
    if (off === UPPER_NOW) return 0;
    if (ANSWER.includes(off)) return this.answer ? this.answer.get(off) ?? 0 : this.unknown('read', off, size, 0, dbg, 'the BACD half\'s answer without a finished job');
    if (!STORAGE.has(r) && ![START_M, START_B, MAIN + OP, BACD + OP].includes(r)) return this.unknown('read', off, size, 0, dbg);
    return this.regs.get(off) ?? 0;
  }
  write(off, value, size, dbg) {
    const r = off % STRIDE;
    value >>>= 0;
    if (dbg || size !== 4) return this.unknown('write', off, size, value, dbg);
    this.touched = true;
    if (r === MAIN + OP) return this.refuse(off, value, 'the main half', `the movie decoder's main half is not modelled: unit ${Math.floor(off / STRIDE)}, its operation, whose end the driver waits for with IRQ 304`);
    if (r === BACD + OP) return this.header_job(off, value);
    if (r === STATUS_M && value === 2) return undefined;
    if (r === RESET_B && value === 1) { if (off === RESET_B) { this.due = Infinity; this.pending = null; } return undefined; }
    if (off === STATUS_B) { this.status = (this.status & ~value) >>> 0; this.update(); return undefined; }
    if (!STORAGE.has(r) && !((r === START_M || r === START_B) && value <= 1)) return this.unknown('write', off, size, value, dbg);
    this.regs.set(off, value);
    if (off === ENABLE) this.update();
    return undefined;
  }
  // The BACD half's operation (+0x8004, the last word of one): the header job, everything it rests on checked first
  header_job(off, value) {
    const unit = Math.floor(off / STRIDE), at = (o) => this.regs.get(o) ?? 0;
    const no = (why) => this.refuse(off, value, 'BACD', `the movie decoder's BACD half, unit ${unit}: ${why}`);
    if (unit) return no('only unit 0\'s interrupts have a handler');
    if (value !== HEADER_JOB || (at(BACD) >>> 8 & 15) !== GROUP_BACD || (at(BACD + PARAM) & 11) !== 8) return no(`the operation ${hex8(value)}, control ${hex8(at(BACD))}, parameter ${hex8(at(BACD + PARAM))}: only the header job is modelled`);
    if (this.due !== Infinity) return no('a job while one runs');
    if (at(START_B) !== 1) return no('an operation without the start +0xa0 = 1');
    if (at(GIVEN) !== 3 || LIMITS.some((o) => at(o) !== NONE)) return no(`addresses given ${at(GIVEN)}, limits ${LIMITS.map((o) => hex8(at(o)))}: only both and none are modelled`);
    if (at(UPPER) & 0xF8F8FFFF) return no(`upper address bits ${hex8(at(UPPER))}`);
    if (at(ENABLE) !== S_ENABLED || at(IE) & 0x40) return no(`interrupt control ${hex8(at(ENABLE))}, ${hex8(at(IE))} (A-VDECIE)`);
    const stream = at(STREAM), n = Math.min(HEAD_BYTES, this.bus.left(stream));
    if (!n) return no(`the stream ${hex8(stream)} is not in the DRAM`);
    const head = new Uint8Array(n);
    this.bus.ahead(stream, head);
    let pic;
    try { pic = readPicture(head, this.held); } catch (e) {
      if (!(e instanceof StreamError)) throw e;
      return no(`the stream at ${hex8(stream)} is not of the form the lab reads: ${e.message}`);
    }
    this.bus.took(stream, pic.end);
    this.regs.set(off, value);
    this.jobs += 1;
    this.answer = null;
    this.pending = { n: this.jobs, t_ns: this.clock.t, stream, types: pic.types, slice: pic.slice, mbs: pic.sps.mbs, frame_num_bits: pic.sps.frame_num_bits };
    this.due = this.clock.t + JOB_NS;
    return undefined;
  }
  // the lab clock: the job's end, its answer and its status
  complete(at) {
    const p = this.pending;
    this.due = Infinity; this.pending = null;
    p.end_ns = at;
    this.answer = new Map([[0x8010, CODE_GOOD << 8], [0x8014, (7 << 16 | 1 << 21) >>> 0], [0x8024, p.slice.type],
      [0x8104, ((p.mbs[0] - 1) << 24 | (p.mbs[1] - 1) << 16 | (p.frame_num_bits - 4) << 4) >>> 0], [0x813c, 0], [0x81b8, 0]]);
    this.log.push(p);
    if (this.log.length > JOBS_KEPT) this.log.shift();
    this.status = (this.status | S_DONE) >>> 0;
    this.update();
  }
  // the newest finished job, or null
  last() { return this.log.at(-1) ?? null; }
}
