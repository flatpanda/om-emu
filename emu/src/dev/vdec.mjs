// The movie decoder's three units at 0x99400000 + (n << 16) (board vdec; docs/hle-gaps/4.8.md 4.8.54, 4.8.56, 4.8.57),
// which CPU 1's AV middleware drives for Play Movie (CAvpiVdeH264Driver). A unit has two halves that run jobs of their
// own: BACD, which reads a picture's headers (and decodes the entropy code of a CABAC stream), and the main half, which
// makes the picture. S-VDEC stands in for both on unit 0: it reads the stream from the memory the job names
// (src/dev/h264.mjs), answers what the driver reads of its headers and writes the picture's planes. Evidence D unless
// tagged; addresses E143's, as the driver has them in the disassembly.
//
//   main half (X: the values of a 1280 x 720 picture)
//   +0x00000  0, then 1: an operation's start (0x51759818, 0x51759892..0x517598a1), before its parameter words: storage
//   +0x00004  written 1 between the two (0x51759894): storage
//   +0x00008  status (I): written 2, then read until bit 1 is clear (0x5174497e, 0x51741d4c): reads 0 (A-VDEC-1)
//   +0x0000c..+0x00070  the operation's configuration, addresses, limits and sizes (0x51758ec7), of which a job uses:
//     +0x00020, +0x00024  the frame's Y and C planes (X: C is 1408 x 720 behind Y)
//     +0x00028  the stream, as +0x000b0
//     +0x0002c, +0x00030  the last byte of each plane: address + stride * (rows - 1) + width - 1, 32 more where the
//               width in macroblocks is odd (0x5175aa93, 0x5175aabe); a header job's are all ones
//     +0x00038  the strides of both planes in units of 128 bytes, bits 0..11 and 16..27 (X: 11 and 11)
//     +0x0003c  the coded width less 1, bits 0..14, and the height less 1, bits 16..31
//     +0x00058  the work area. The driver lays out two luma and two chroma areas of the picture's size in it for the
//               +0x43xx words (0x51749e7a), so the unit keeps copies of its own of the pictures it refers to (I)
//     +0x00070  the addresses' upper bits: a picture job of a P picture leaves other bits there (X): storage
//   +0x00018  control bits (I: clocks and resets), each set or cleared alone (0x5168181a..0x51681db0): storage
//   +0x0001c  interrupt control: bits 0..5 the main half's, bit 6 BACD's (0x5175a318): storage
//   +0x00080  the enables of +0x00084 (0x5175a416: 3)
//   +0x00084  status, write 1 to clear: the handler of IRQ 304 stores it, writes it back and reads it until those bits
//             are clear (0x5175a7b9), as +0x000e4 for IRQ 305
//   +0x0008c  the error word, read with a result: 0
//   BACD half
//   +0x000a0  the start (0x5175a311: 1) and the stop (0x51745463: 0)
//   +0x000a4  which addresses are given, 3 both (0x5175a2b6); +0x000ac configuration (0x5175a2da): storage
//   +0x000a8  written 1, then read until bit 0 is clear (0x51745488): a reset, reads 0 (A-VDEC-1); a job in progress
//             ends without an answer (I)
//   +0x000b0  the stream, a bus address (X: the stream's first byte less 2, both bytes 0); +0x000b8 the entropy unit's
//             output; +0x000b4, +0x000bc its work area; +0x000c0, +0x000c4 limits, -1 for none (0x5175a169..0x5175a18d)
//   +0x000dc  the addresses' upper bits, 3 for each (0x5175a1ad)
//   +0x000e0  the enables of +0x000e4 (0x5175a43f: 3)
//   +0x000e4  status, write 1 to clear: the handler of IRQ 305 (0x51741cb4) stores it, writes it back and reads it up
//             to ten times until those bits are clear, or a job counts as failed (0x5175a819)
//   +0x00418  the current addresses' upper bits, read with each result (0x5175a6b8): 0, as the limits' (I)
//   two blocks alike, the main half's at +0x4000 and BACD's at +0x8000:
//     +0x000  control: bits 13 and 14 the channel, bits 8..11 the operation's group, bits 4, 5, 7 and 15 set at the
//             reset (0x51744a03.., 0x517454e7..): storage
//     +0x004  the operation: the driver writes it last (BACD 0x51754521, main 0x51751b1a), so a job runs from this
//             write (I). Both header jobs are 0x100 in group 13 with bit 3 without bits 0 and 1 in +0x00c (BACD:
//             command 0x2220, 0x5175438e); the main half's picture job is 0x700 with +0x00c 0x1800 (X), and 0xf00
//             for a B picture with one picture held for reference, the intra one before it (X; that this is what
//             the bit says is I; it is bit 11 of the driver's record's +8, 0x51751a4d..0x51751a63). The driver
//             sends every picture that way, a P picture without a BACD job before it (X). The driver changes bits of
//             the word it reads: for the header command it clears bits 11 and 10 and sets bit 8 (0x51751994..
//             0x517519ae), and leaves bit 9 as the last picture job set it, so a second movie's header job is 0x300
//             (X). Whether a camera's word still has the bit there, or its reset clears it, is ?: both are taken
//     +0x008, +0x00c  the operation's parameters (0x51754517, 0x5175451c), +0x144..+0x150 and +0x158..+0x178 cleared at
//             the reset, +0x2b0 cleared before an operation (0x51754676): storage; the main half's header job writes
//             +0x200 and +0x208..+0x218 too (0x51753057..0x51753158), its first picture job the +0x310..+0x3b4 of
//             STORAGE, all offsets and sizes in the work area (X): storage, not used here
//   A job's answer, read once the interrupt has come (BACD's by 0x51754a81, the main half's type by 0x51753e3b;
//   S-VDEC):
//     +0x010  bits 8..13 the result's code: 33..36 mean no error (0x51683139). 35 (A-VDECCODE)
//     +0x014  bits 16, 17 and 18, BACD's only: the codec wants all three (0x51684dcf..0x51684dee; I: the parameter sets
//             and the slice's header are there); bit 21 an IDR picture (0x51754b22, 0x51753e3b)
//     +0x024  bits 6..7 the picture's type where bit 21 is clear: 0 I, 1 P, 2 B (0x51754b43, 0x51753f53; D: 2 is added,
//             and the codec compares the sum with the type it read itself, 2 I, 3 P, 4 B, 0x517189a4)
//     +0x104  BACD: bits 24..31 the coded width in macroblocks less 1, 16..23 the height's (0x51754c2e..0x51754c4c),
//             bits 4..7 log2_max_frame_num_minus4 (I: 4 is added to them), which this result's reader drops
//     +0x108  the main half: bit 31 the picture is cropped, by bits 28..30 on the left, 24..27 on the right, 20..22
//             above and 16..19 below, in units of two samples (0x516861c4 doubles them)
//     +0x813c  bit 7 entropy_coding_mode_flag (I, A-VDECPATH): 0 sends the driver to the main half at once
//              (0x51684e58..0x51684e76); +0x81b8; the main half's +0x41bc, +0x45b0 and +0x45b4 after a picture. The
//              other bits of these words are not known and read 0
// S-VDEC's assumptions (docs/hle-gaps/4.8.md 4.8.56, 4.8.57): A-VDECIE (+0x80 and +0xe0 = 3 enable a status's bits 0
// and 1, and +0x1c's bits 0 leave the interrupts on: the only values the driver writes; others are refused), A-VDECDONE
// (a job ends with status bit 0; nothing in the firmware tests which), A-VDECTIME (JOB_NS after its last word),
// A-VDECCODE, A-VDECPATH, A-VDECREF (a P picture refers to the unit's own copy of the last picture that is kept for
// reference; a B picture to the last two, which are the same planes here: in the streams read every picture between
// two intra ones repeats the first).
// The C plane holds Cb Cr pairs, Cb first, as the pipeline block's A-IMGPIPE-7.
// Refused by name: any operation but the header jobs and the picture job, a job on units 1 and 2 (their interrupts have
// no handler), a picture job whose frame does not fit its stream, a P picture that does not follow the last picture,
// and a stream of another form than the lab writes (src/dev/h264.mjs: Intra_16x16, I_PCM or skipped macroblocks), with
// what it has. The BACD job writes nothing at +0xb8: with bit 7 clear the driver does not take it. An offset not
// listed, a width other than 4, an answer read before a job's end and a debugger write are UNKNOWN too: a bus error,
// printed for a CPU access.
// The unit encodes too, by operations of group 9 (src/dev/venc.mjs S-VENC): only with this.encoder set, by the
// movie editor's start (playmod.mjs H-MOVESTART) or --mvr avm; without it such an operation and its registers are refused as any other.
// A-VDEC-1 (I): a word reads 0 before the first write, and the two resets are over at once.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';
import { SLICE_B, SLICE_I, SLICE_P, StreamError, readPicture, readSliceData } from './h264.mjs';

const UNITS = 3, STRIDE = 0x10000;
const range = (lo, hi) => Array.from({ length: (hi - lo) / 4 + 1 }, (_, i) => lo + 4 * i);
const START_M = 0x00000, IDLE_M = 0x00008, IE = 0x0001c, FRAME = [0x00020, 0x00024], STREAM_M = 0x00028, LAST = [0x0002c, 0x00030],
  PITCH = 0x00038, SIZE = 0x0003c, ENABLE_M = 0x00080, STATUS_M = 0x00084, ERROR_M = 0x0008c, START_B = 0x000a0, GIVEN = 0x000a4, RESET_B = 0x000a8, STREAM = 0x000b0, LIMITS = [0x000c0, 0x000c4],
  UPPER = 0x000dc, ENABLE = 0x000e0, STATUS_B = 0x000e4, UPPER_NOW = 0x00418;
const MAIN = 0x4000, BACD = 0x8000, OP = 0x004, PARAM = 0x00c;
const BLOCK = [0x000, 0x008, PARAM, ...range(0x144, 0x150), ...range(0x158, 0x178), 0x2b0];
const STORAGE = new Set([0x00004, 0x0000c, 0x00010, 0x00014, 0x00018, IE, ...range(0x00020, 0x0003c), 0x00058, 0x00070, 0x00080,
  GIVEN, 0x000ac, ...range(STREAM, 0x000c4), UPPER, ENABLE, ...[MAIN, BACD].flatMap((b) => BLOCK.map((o) => b + o)),
  MAIN + 0x200, ...range(MAIN + 0x208, MAIN + 0x218), ...[0x310, 0x314, 0x318, 0x324, 0x328, 0x32c, 0x334, 0x338, 0x33c, 0x350, 0x354, 0x358, 0x370, 0x374, 0x378, 0x380, 0x390, 0x394, 0x3b4].map((o) => MAIN + o)]);
const ANSWER = [0x8010, 0x8014, 0x8024, 0x8104, 0x813c, 0x81b8], ANSWER_M = [0x4010, 0x4014, 0x4024, 0x4108, 0x41bc, 0x45b0, 0x45b4];
const S_DONE = 1, S_ENABLED = 3, NONE = 0xFFFFFFFF;
const NO_PITCH = 0x0FFF0FFF, NO_SIZE = 0xFFFF7FFF;               // a header job's strides and size: all ones in their fields
const GROUP = 13, HEADER_JOB = 0x100, HEADER_LEFT = 0x200, PICTURE_JOB = 0x700, PICTURE_ONE = 0x800, CODE_GOOD = 35;      // (A-VDECCODE)
// A-VDECTIME: 1 ms of lab time a job (I: the unit's time is not known; a picture's jobs have to fit its 1/60 s)
export const JOB_NS = 1e6;
// the stream's part that is read for its headers: an access unit delimiter, the parameter sets and six SEI units of 64
// bytes at most come before the first slice (0x516e90ac..0x516e9629)
export const HEAD_BYTES = 4096;
const JOBS_KEPT = 16;

// the picture's type as both halves' results give it: +0x014 bit 21 an IDR picture, else +0x024 bits 6..7, 0 an I
// picture, 1 a P picture, 2 a B picture
const idr_bit = (slice) => (slice.nal === 5 ? 1 << 21 : 0), type_bits = (slice) => ({ [SLICE_P]: 1, [SLICE_B]: 2 }[slice.type] ?? 0) << 6;

export class Vdec {
  // cfg: the board's vdec {base, irq_bacd, irq_main}
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.cfg = { base: cfg.base, irq_bacd: cfg.irq_bacd, irq_main: cfg.irq_main };
    this.regs = new Map();             // address offset -> the word last written
    this.touched = false; this.refused = null;   // the operation refused: {unit, stage, value, pc, why}
    this.held = { sps: new Map(), pps: new Map() };   // the parameter sets that have come
    this.status = 0;                   // unit 0's +0xe4
    this.answer = null;                // the last job's words: offset -> value, null before one and while one runs
    this.status_m = 0;                 // unit 0's +0x84
    this.answer_m = null;
    this.ref = null;                   // the picture later ones refer to {planes: [Y, C], size, frame_num} (A-VDECREF)
    this.due = Infinity; this.pending = null;
    this.pictures = 0;                 // S-VDEC's pictures so far, and the newest ones
    this.shown = [];
    this.jobs = 0;                     // S-VDEC's BACD header jobs so far, and the main half's
    this.main_headers = 0;
    this.log = [];                     // the newest ones: {n, t_ns, end_ns, stream, types, slice, mbs}
    this.encoder = null;               // S-VENC (venc.mjs), or null
    intc.drive(cfg.irq_bacd);
    intc.drive(cfg.irq_main);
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
  update() {
    this.intc.setLine(this.cfg.irq_bacd, (this.status & (this.regs.get(ENABLE) ?? 0) & S_ENABLED) !== 0);
    this.intc.setLine(this.cfg.irq_main, (this.status_m & (this.regs.get(ENABLE_M) ?? 0) & S_ENABLED) !== 0);
  }
  read(off, size, dbg) {
    const r = off % STRIDE;
    if (size !== 4) return this.unknown('read', off, size, 0, dbg);
    if (r === IDLE_M || r === RESET_B || off === ERROR_M) return 0;
    const coded = this.encoder?.read(off) ?? null;
    if (coded !== null) return coded;
    if (off === STATUS_B) return this.status;
    if (off === STATUS_M) return this.status_m;
    if (off === UPPER_NOW) return 0;
    if (ANSWER.includes(off)) return this.answer ? this.answer.get(off) ?? 0 : this.unknown('read', off, size, 0, dbg, 'the BACD half\'s answer without a finished job');
    if (ANSWER_M.includes(off)) return this.answer_m ? this.answer_m.get(off) ?? 0 : this.unknown('read', off, size, 0, dbg, 'the main half\'s answer without a finished job');
    if (!STORAGE.has(r) && ![START_M, START_B, MAIN + OP, BACD + OP].includes(r)) return this.unknown('read', off, size, 0, dbg);
    return this.regs.get(off) ?? 0;
  }
  write(off, value, size, dbg) {
    const r = off % STRIDE;
    value >>>= 0;
    if (dbg || size !== 4) return this.unknown('write', off, size, value, dbg);
    this.touched = true;
    if (this.encoder?.write(off, value)) return undefined;
    if (r === MAIN + OP) return this.main_job(off, value);
    if (r === BACD + OP) return this.header_job(off, value);
    if (r === IDLE_M && value === 2) return undefined;
    if (r === RESET_B && value === 1) { if (off === RESET_B) { this.due = Infinity; this.pending = null; } return undefined; }
    if (off === STATUS_B) { this.status = (this.status & ~value) >>> 0; this.update(); return undefined; }
    if (off === STATUS_M) { this.status_m = (this.status_m & ~value) >>> 0; this.update(); return undefined; }
    if (!STORAGE.has(r) && !((r === START_M || r === START_B) && value <= 1)) return this.unknown('write', off, size, value, dbg);
    this.regs.set(off, value);
    if (off === ENABLE || off === ENABLE_M) this.update();
    return undefined;
  }
  // the operation's bits the driver leaves as the encoder's last job set them (X: after a recording the header jobs are
  // 0x3300 and a P picture's 0x3700), once there was one: not looked at
  left(bits) { return this.encoder?.jobs ? bits : 0; }
  // The BACD half's operation (+0x8004, the last word of one): the header job, everything it rests on checked first
  header_job(off, value) {
    const unit = Math.floor(off / STRIDE), at = (o) => this.regs.get(o) ?? 0;
    const no = (why) => this.refuse(off, value, 'BACD', `the movie decoder's BACD half, unit ${unit}: ${why}`);
    if (unit) return no('only unit 0\'s interrupts have a handler');
    if ((value & ~this.left(0x3000 | HEADER_LEFT)) !== HEADER_JOB || (at(BACD) >>> 8 & 15) !== GROUP || (at(BACD + PARAM) & 11) !== 8) return no(`the operation ${hex8(value)}, control ${hex8(at(BACD))}, parameter ${hex8(at(BACD + PARAM))}: only the header job is modelled`);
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
  // The main half's operation (+0x4004): the header job, whose frame's words are all ones, or the picture job
  main_job(off, value) {
    const unit = Math.floor(off / STRIDE), at = (o) => this.regs.get(o) ?? 0;
    const no = (why) => this.refuse(off, value, 'the main half', `the movie decoder's main half, unit ${unit}: ${why}`);
    if (unit) return no('only unit 0\'s interrupts have a handler');
    const job = value & ~this.left(0x3000), header = (job & ~HEADER_LEFT) === HEADER_JOB;
    if (!(header || (job & ~PICTURE_ONE) === PICTURE_JOB) || (at(MAIN) >>> 8 & 15) !== GROUP || (at(MAIN + PARAM) & 11) !== (header ? 8 : 0)) return no(`the operation ${hex8(value)}, control ${hex8(at(MAIN))}, parameter ${hex8(at(MAIN + PARAM))}: only the header job and the picture job are modelled`);
    if (this.due !== Infinity) return no('a job while one runs');
    if (at(START_M) !== 1) return no('an operation without the start +0x00 = 1');
    if (at(ENABLE_M) !== S_ENABLED || at(IE) & 0x3F) return no(`interrupt control ${hex8(at(ENABLE_M))}, ${hex8(at(IE))} (A-VDECIE)`);
    if (header && (at(PITCH) !== NO_PITCH || at(SIZE) !== NO_SIZE || LAST.some((o) => at(o) !== NONE))) return no(`a header job with a frame: strides ${hex8(at(PITCH))}, size ${hex8(at(SIZE))}, ends ${LAST.map((o) => hex8(at(o)))}`);
    const stream = at(STREAM_M), n = Math.min(HEAD_BYTES, this.bus.left(stream));
    if (!n) return no(`the stream ${hex8(stream)} is not in the DRAM`);
    const head = new Uint8Array(n);
    this.bus.ahead(stream, head);
    let pic, out = null, frame = null;
    try {
      pic = readPicture(head, this.held);
      if (!header) {
        // (an intra picture is the only one held until a P picture follows it)
        const one = pic.slice.type === SLICE_B && this.ref?.held === 1;
        if (((job & PICTURE_ONE) !== 0) !== one) return no(`the operation ${hex8(value)} for a picture of the type ${pic.slice.type} with ${this.ref?.held ?? 0} pictures held`);
        frame = this.frame_of(pic.sps, at);
        if (typeof frame === 'string') return no(frame);
        // (a P or B picture is its slice's header and one skip run. An I_PCM macroblock takes 386 bytes at most here, a coded
        // one 400 [A.3.1], and an emulation prevention byte for each two)
        const most = HEAD_BYTES + (pic.slice.type === SLICE_I ? pic.sps.mbs[0] * pic.sps.mbs[1] * 600 : 0);
        const all = new Uint8Array(Math.min(this.bus.left(stream) - pic.at, most));
        this.bus.ahead(stream + pic.at, all);
        out = readSliceData(all, pic);
        if (!out.idr && !this.ref) return no('a P picture without a picture before it');
        if (!out.idr && this.ref.size.join() !== frame.size.join()) return no(`a P picture of ${frame.size.join(' x ')} after one of ${this.ref.size.join(' x ')}`);
        if (!out.idr && pic.slice.frame_num !== (this.ref.frame_num + 1) % 2 ** pic.sps.frame_num_bits) return no(`a picture with frame_num ${pic.slice.frame_num} after ${this.ref.frame_num}`);
      }
    } catch (e) {
      if (!(e instanceof StreamError)) throw e;
      return no(`the stream at ${hex8(stream)} is not of the form the lab decodes: ${e.message}`);
    }
    this.bus.took(stream, header ? pic.end : pic.at + out.used);
    this.regs.set(off, value);
    this.answer_m = null;
    this.pending = { main: true, header, t_ns: this.clock.t, stream, types: pic.types, slice: pic.slice, mbs: pic.sps.mbs, crop: pic.sps.crop, frame, out };
    this.due = this.clock.t + JOB_NS;
    return undefined;
  }
  // a picture job's frame {y, c, pitch, size}, or what is wrong with its words: the two addresses, the strides, the
  // size and the areas' last bytes have to fit each other and the stream's size
  frame_of(sps, at) {
    const [y, c] = FRAME.map(at), pitch = at(PITCH), size = [(at(SIZE) & 0x7FFF) + 1, (at(SIZE) >>> 16) + 1], w = 16 * sps.mbs[0], h = 16 * sps.mbs[1], row = 128 * (pitch & 0xFFF);
    const what = `Y ${hex8(y)}, C ${hex8(c)}, strides ${hex8(pitch)}, size ${size.join(' x ')}, ends ${LAST.map((o) => hex8(at(o)))}`;
    if (size[0] !== w || size[1] !== h) return `${what}: not the stream's ${w} x ${h}`;
    if ((pitch >>> 16) !== (pitch & 0xFFF) || row < w) return `${what}: strides not modelled`;
    const more = sps.mbs[0] % 2 ? 32 : 0, ends = [y + row * (h - 1), c + row * (h / 2 - 1)].map((v) => (v + w + more - 1) >>> 0);
    if (LAST.some((o, i) => at(o) !== ends[i])) return `${what}: the ends are not ${ends.map(hex8)}`;
    if (!this.bus.span(y, row * h) || !this.bus.span(c, row * h / 2)) return `${what}: not in the DRAM`;
    return { y, c, pitch: row, size: [w, h] };
  }
  // the picture's planes into its frame; a P picture's are the ones it refers to (A-VDECREF)
  put({ frame, out, slice }) {
    const { y, c, pitch, size: [w, h] } = frame, planes = out.planes ?? this.ref.planes;
    for (const [to, from, rows] of [[y, planes[0], h], [c, planes[1], h / 2]]) for (let i = 0; i < rows; i++) this.bus.write((to + i * pitch) >>> 0, from, i * w, w);
    if (out.ref) this.ref = { planes, size: frame.size, frame_num: slice.frame_num, held: out.idr ? 1 : this.ref.held + 1 };
  }
  complete_main(p) {
    const [left, right, top, bottom] = p.crop ?? [0, 0, 0, 0];
    this.answer_m = new Map([[0x4010, CODE_GOOD << 8], [0x4014, idr_bit(p.slice)], [0x4024, type_bits(p.slice)]]);
    if (p.header) { this.main_headers += 1; this.answer_m.set(0x4108, p.crop ? (1 << 31 | left << 28 | right << 24 | top << 20 | bottom << 16) >>> 0 : 0); } else {
      this.put(p);
      this.pictures += 1;
      this.shown.push({ n: this.pictures, t_ns: p.t_ns, end_ns: p.end_ns, stream: p.stream, used: p.out.used, slice: p.slice, ...p.frame });
      if (this.shown.length > JOBS_KEPT) this.shown.shift();
    }
    this.status_m = (this.status_m | S_DONE) >>> 0;
    this.update();
  }
  // the lab clock: the job's end, its answer and its status
  complete(at) {
    const p = this.pending;
    this.due = Infinity; this.pending = null;
    p.end_ns = at;
    if (p.main) return void this.complete_main(p);
    this.answer = new Map([[0x8010, CODE_GOOD << 8], [0x8014, (7 << 16 | idr_bit(p.slice)) >>> 0], [0x8024, type_bits(p.slice)],
      [0x8104, ((p.mbs[0] - 1) << 24 | (p.mbs[1] - 1) << 16 | (p.frame_num_bits - 4) << 4) >>> 0], [0x813c, 0], [0x81b8, 0]]);
    this.log.push(p);
    if (this.log.length > JOBS_KEPT) this.log.shift();
    this.status = (this.status | S_DONE) >>> 0;
    this.update();
  }
  // the newest finished job, or null
  last() { return this.log.at(-1) ?? null; }
}
