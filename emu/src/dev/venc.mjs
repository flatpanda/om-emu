// The movie encoder of the unit at 0x99400000 (src/dev/vdec.mjs's, the decoder's; docs/hle-gaps/4.3.md 4.3.115), which
// CPU 1's AV middleware drives for a recording (CAvpiVenH264ProgressiveEncode; --mvr avm) and for a time-lapse movie. Its operations are those of group 9
// (+0x4000 and +0x8000 = 0x89b0, bits 8..11), the decoder's of group 13. S-VENC stands in for both halves on unit 0: it
// takes the orders and the types the firmware gives the pictures, and answers with an H.264 stream of its own
// (src/dev/h264enc.mjs) in that order: grey pictures, or, where the image pipeline's model made the planes a job names
// (the time-lapse movie's; docs/hle-gaps/4.8.md 4.8.62), those at each intra picture. Evidence as in
// vdec.mjs: D read, X from a 3840 x 2160 recording
// at 59.94 a second on E143, whose addresses these are.
//
//   main half: one job a picture, +0x4004 written last (X), IRQ 304
//     +0x00020, +0x00024  the picture to encode, Y and C; +0x0003c its size, as the decoder's (X: 0x086f0eff)
//     +0x00028  where its result goes, which the BACD half reads: the same address in that job's +0x000b0 (X)
//     +0x04004  bit 13 clear for an intra picture, bit 12 set for a B picture (X: 0x100 and 0x200 with an intra one,
//               0x2200 with a P, 0x3200 and 0x3a00 with a B; the other bits are ?)
//     +0x041b8  bits 16..31 the frame_num (X: 0 at an intra picture, one more at each P after it, a B's the next one's)
//     +0x041bc  bits 0..1 the type, 0 I, 1 B, 2 P; bits 16..23 the picture's place in the order from the last intra
//               one, in frames and signed (X: 0, -2, -1, 3, 1, 2, 6..: I B B P B B P); bit 12 set but for the
//               recording's first picture (X)
//     result: +0x04010 0 and +0x04024 bits 0..1 = 1 done (0x51754075, 0x51753b1d; with 0 there the driver waits on, X),
//             +0x045b4 the bytes written, +0x04500..+0x046f0 the picture's statistics for the rate control: 0
//   BACD half: a job a picture behind it, +0x8004 written last, IRQ 305; the two halves' jobs overlap (X)
//     +0x000b8  where the stream goes, +0x000c4 its last byte (X: a ring of 6.6 MB)
//     +0x00200  2: the list of the NAL units is asked for: +0x204 their number, +0x208 0, +0x20c on the length of each
//               without its start code (0x517598ed, 0x51759bd2); without it the codec ends the session (X, its error
//               at CAvpiVenCodec.cpp:2348)
//     result: +0x08010 0 and +0x08024 1 done, +0x085b8 the bytes of this picture, +0x085b4 all its bytes, +0x085d0,
//             +0x085d4 and +0x00418 0. The stream is Annex B with start codes of four bytes; the parameter sets come
//             ahead of an intra picture, and the muxer makes the file's avcC of them (X)
//   the rest: the encoder's configuration, stored (STORAGE). None of it changes what comes out
// S-VENC's assumptions: A-VENCDONE (the results' codes above, and a status bit 0 as A-VDECDONE), A-VENCTIME (JOB_NS a
// job of each half), A-VENCPIC (the picture is grey where nothing in the lab made the planes named; made ones are read
// and coded at an intra picture alone, by QP, coarser where they do not fit UNIT_MOST or the job's room),
// A-VENCSTAT (the statistics 0, the main half's bytes WRITTEN: what the rate control makes of them reaches only words
// that are stored).
// Refused by name: H.265, whose operations are of group 10 (0x8ab0; 0x517456ee, 0x51745eb1, D), another group's operation, a type or an order that does not follow (a picture between intra ones
// that is intra too but starts no new count, a B picture's or P picture's bits that differ in the two halves), a BACD
// job without the main half's result, an access unit past the limit, a job while one of the same half runs.
import { intraPicture, withId } from '../lab/h264enc.mjs';
import { FRAME_NUM_BITS, POC_BITS, delimiter, greySlice, mainPps, mainSps } from './h264enc.mjs';
import { hex8 } from '../util/hex.mjs';

const range = (lo, hi) => Array.from({ length: (hi - lo) / 4 + 1 }, (_, i) => lo + 4 * i);
const MAIN = 0x4000, BACD = 0x8000, OP = 4, GROUP = 9, HEVC = 10;
const PLANE_Y = 0x20, PLANE_C = 0x24;
const SOURCE = 0x28, SIZE = 0x3c, INPUT = 0xb0, OUTPUT = 0xb8, LAST = 0xc4, LIST = 0x200, COUNT = 0x204, UNITS = 0x20c;
const START_M = 0x00, START_B = 0xa0, IDLE_M = 0x08, RESET_B = 0xa8, IE = 0x1c, ENABLE_M = 0x80, ENABLE_B = 0xe0;
const FRAME_NUM = 0x41b8, ORDER = 0x41bc, UPPER_NOW = 0x418;
const LISTED = range(0x204, 0x23c);
// what the driver writes for the encoder beside the decoder's own registers (X), all stored
const STORAGE = new Set([LIST, 0x4100, ...range(0x4104, 0x4140), ...range(0x417c, 0x4198), ...range(0x41b8, 0x41c4),
  0x41d4, 0x420c, 0x4210, 0x4214, ...range(0x421c, 0x429c), 0x42b4, ...range(0x42c0, 0x42ec), 0x4384, 0x4388, 0x43f4,
  0x4464, 0x4468, 0x4600, ...range(0x4900, 0x492c), ...range(0x4940, 0x496c), ...range(0x4980, 0x49fc),
  ...range(0x4c00, 0x4cbc), 0x8104, 0x8108, 0x81b8, 0x820c, 0x8210, 0x8214, 0x8304]);
const RESULT_M = new Set([0x4010, 0x4024, ...range(0x4500, 0x45d0), ...range(0x4610, 0x46f0)]);
const RESULT_B = new Set([0x8010, 0x8024, 0x85b4, 0x85b8, 0x85d0, 0x85d4, UPPER_NOW, ...LISTED]);
// stored here, a result there (+0x4108 the crop, +0x8104 the coded size): the decoder's rules have them while the half
// is the decoder's. These are all of vdec.mjs's ANSWER and ANSWER_M that STORAGE has
const SHARED = new Map([[0x4108, MAIN], [ORDER, MAIN], [0x8104, BACD], [0x81b8, BACD]]);
const DONE = 1, ENABLED = 3, WRITTEN = 0x1000;
const KIND = ['I', 'B', 'P'], SLICE = [0, 2, 1];             // +0x41bc's types; their numbers in h264enc.mjs
// A-VENCTIME: 1 ms of lab time a job, as the decoder's (I: the two overlap, and a picture has 1/60 s)
export const JOB_NS = 1e6;
const KEPT = 16, QP = 22, QP_STEP = 4, QP_MOST = 50, UNIT_MOST = 2 * 2 ** 20;   // (the lab's movie file's own: movfile.mjs)

export class Venc {
  // vdec: the unit (its registers, its two status words and its interrupts); pipe: the image pipeline, whose pictures
  // are real ones, or null
  constructor(vdec, pipe = null) {
    this.v = vdec; this.pipe = pipe; this.made = 0; this.bus = vdec.bus; this.clock = vdec.clock;
    this.waiting = [];                 // the main half's results that no BACD job has taken yet, as main_job has them
    this.main = { due: Infinity, job: null, answer: null };
    this.bacd = { due: Infinity, job: null, answer: null };
    this.jobs = 0;                     // the main half's jobs so far, the pictures written and the newest of them
    this.pictures = 0; this.bytes = 0; this.intra = 0;
    this.log = [];                     // {n, kind, frame_num, order, at, bytes, units, t_ns}
    for (const half of [this.main, this.bacd]) {
      this.clock.add({ next: () => half.due, fire: () => this.complete(half) });
    }
  }
  at(off) { return this.v.regs.get(off) ?? 0; }
  // whether a half is the encoder's: the group in its control word
  mine(base) { return this.group(base) === GROUP; }
  group(base) { return this.at(base) >>> 8 & 15; }
  // a read the encoder answers, or null for the decoder's rules
  read(off) {
    if (RESULT_M.has(off) && this.mine(MAIN)) return this.result(this.main, off);
    if (RESULT_B.has(off) && this.mine(BACD)) return this.result(this.bacd, off);
    if (!STORAGE.has(off) || (SHARED.has(off) && !this.mine(SHARED.get(off)))) return null;
    return this.at(off);
  }
  result(half, off) {
    if (half.answer) return half.answer.get(off) ?? 0;
    return this.v.unknown('read', off, 4, 0, false, 'the encoder\'s result without a finished job');
  }
  // a write the encoder takes: true
  write(off, value) {
    // (at its set-up the driver writes the word back as it read it, with the half's start word 0: no job, X)
    for (const [base, start] of [[MAIN, START_M], [BACD, START_B]]) {
      if (off === base + OP && this.mine(base) && this.at(start) === 0) { this.v.regs.set(off, value); return true; }
    }
    for (const base of [MAIN, BACD]) {
      if (off === base + OP && this.group(base) === HEVC) return this.no(off, value, base === MAIN ? 'main half' : 'BACD half', 'H.265 (the operation group 10) is not modelled');
    }
    if (off === MAIN + OP && this.mine(MAIN)) { this.main_job(off, value); return true; }
    if (off === BACD + OP && this.mine(BACD)) { this.stream_job(off, value); return true; }
    // the driver writes 0x1000 here ahead of a BACD job, as 2 ahead of a main one (X): read back as 0, A-VDEC-1
    if (off === IDLE_M && value === 0x1000) return true;
    // a reset of the BACD half, ahead of each job (X)
    if (off === RESET_B && value === 1 && this.mine(BACD)) {
      this.bacd.due = Infinity; this.bacd.job = null;
      return true;
    }
    if (!STORAGE.has(off)) return false;
    this.v.regs.set(off, value);
    return true;
  }
  no(off, value, stage, why) { return this.v.refuse(off, value, stage, `the movie encoder's ${stage}: ${why}`); }
  // the main half's job: one picture, taken as it is ordered
  main_job(off, value) {
    const no = (why) => this.no(off, value, 'main half', why), word = this.at(ORDER), kind = word & 3;
    if (this.main.job || this.v.due !== Infinity) return no('a job while one runs');
    if (this.at(ENABLE_M) !== ENABLED || this.at(IE) & 0x3F) {
      return no(`interrupt control ${hex8(this.at(ENABLE_M))}, ${hex8(this.at(IE))}`);
    }
    const size = [(this.at(SIZE) & 0x7FFF) + 1, (this.at(SIZE) >>> 16) + 1], n = word << 8 >> 24;
    const frame_num = this.at(FRAME_NUM) >>> 16, what = `the picture word ${hex8(word)}, frame_num ${frame_num}`;
    if (!KIND[kind] || ((word & 0xFF00FFFC) >>> 0 !== 0x1000 && word !== 0) || !this.agrees(value, kind)) {
      return no(`${what}: a type not read`);
    }
    if (kind === 0 && (n || frame_num)) return no(`${what}: an intra picture that starts no new count`);
    if (size[0] % 16 || size[1] % 2 || size[0] > 4096 || size[1] > 2304) return no(`a picture of ${size.join(' x ')}`);
    this.v.regs.set(off, value);
    this.main.job = { kind, n, frame_num, size, out: this.at(SOURCE), planes: kind === 0 ? this.planes_of(size) : null };
    this.main.answer = null; this.main.due = this.clock.t + JOB_NS;
    this.jobs += 1;
    return undefined;
  }
  // the planes [Y, C] of the job's picture in whole macroblocks, its last row repeated, where the image pipeline's model
  // made them, or null. They are read as the job starts: the firmware has two buffers in turn (X)
  planes_of([w, h]) {
    const y = this.at(PLANE_Y) >>> 0, p = this.pipe?.pictures_made.get(y);
    if (!p || p.c !== this.at(PLANE_C) >>> 0 || p.pitch < w) return null;
    const high = 16 * Math.ceil(h / 16), Y = new Uint8Array(w * high), C = new Uint8Array(w * high / 2);
    for (const [out, from, rows, have] of [[Y, y, high, h], [C, p.c, high / 2, h / 2]]) {
      if (!this.bus.span(from, (have - 1) * p.pitch + w)) return null;
      for (let j = 0; j < rows; j++) this.bus.read(from + Math.min(j, have - 1) * p.pitch, out, j * w, w);
    }
    return [Y, C];
  }
  // an intra picture's slice: its planes', at the finest quantizer whose bytes fit `room`, or grey
  slice(p, room) {
    const id = this.intra % 2;
    if (p.planes === null) return greySlice(SLICE[p.kind], p.size, { frame_num: p.frame_num, n: p.n, id });
    let unit = null;
    for (let qp = QP; qp <= QP_MOST && (unit === null || unit.length > Math.min(room, UNIT_MOST)); qp += QP_STEP) {
      unit = intraPicture(p.size, qp, FRAME_NUM_BITS, { planes: p.planes, order: POC_BITS }).unit;
    }
    return withId(unit, 2 - id, FRAME_NUM_BITS);                  // (never the number of a grey one beside it)
  }
  // an operation's bits 12 and 13 say the type too, in both halves
  agrees(op, kind) { return (op >>> 13 & 1) === (kind ? 1 : 0) && (op >>> 12 & 1) === (kind === 1 ? 1 : 0); }
  // the BACD half's job: the oldest waiting picture's access unit
  stream_job(off, value) {
    const no = (why) => this.no(off, value, 'BACD half', why), p = this.waiting[0], to = this.at(OUTPUT);
    if (this.bacd.job || this.v.due !== Infinity) return no('a job while one runs');
    if (this.at(ENABLE_B) !== ENABLED || this.at(IE) & 0x40) {
      return no(`interrupt control ${hex8(this.at(ENABLE_B))}, ${hex8(this.at(IE))}`);
    }
    if (!p) return no('no result of the main half waits for it');
    if (this.at(INPUT) !== p.out) {
      return no(`the input ${hex8(this.at(INPUT))}, the main half's result is at ${hex8(p.out)}`);
    }
    if (!this.agrees(value, p.kind)) return no(`the operation is not a picture's of the type ${KIND[p.kind]}`);
    if (this.at(LIST) !== 2) return no(`+0x200 ${hex8(this.at(LIST))}: only with the list of NAL units`);
    const intra = p.kind === 0, last = this.at(LAST), all = (list) => list.reduce((k, u) => k + 4 + u.length, 0);
    const units = [delimiter(SLICE[p.kind]), ...(intra ? [mainSps(p.size), mainPps()] : [])];
    units.push(this.slice(p, last + 1 - to - all(units) - 4));
    const bytes = all(units);
    if (to + bytes - 1 > last || !this.bus.span(to, bytes)) {
      return no(`${bytes} bytes at ${hex8(to)}, whose last byte is ${hex8(last)}`);
    }
    this.v.regs.set(off, value);
    this.waiting.shift();
    this.bacd.job = { ...p, to, bytes, units, t_ns: this.clock.t };
    this.bacd.answer = null; this.bacd.due = this.clock.t + JOB_NS;
    if (intra) this.intra += 1;
    if (p.planes) { this.made += 1; this.bacd.job.planes = null; }
    return undefined;
  }
  // the lab clock: a half's job ends, its result, its status bit and its interrupt
  complete(half) {
    const j = half.job, v = this.v;
    half.due = Infinity; half.job = null;
    if (half === this.main) {
      this.waiting.push(j);
      half.answer = new Map([[0x4024, DONE], [0x45b4, WRITTEN]]);
      v.status_m = (v.status_m | DONE) >>> 0;
    } else {
      let o = j.to;
      for (const u of j.units) {
        this.bus.write(o, Uint8Array.of(0, 0, 0, 1), 0, 4); this.bus.write(o + 4, u, 0, u.length); o += 4 + u.length;
      }
      this.pictures += 1; this.bytes += j.bytes;
      this.log.push({ n: this.pictures, kind: KIND[j.kind], frame_num: j.frame_num, order: j.n, at: j.to,
        bytes: j.bytes, units: j.units.map((u) => u.length), t_ns: j.t_ns });
      if (this.log.length > KEPT) this.log.shift();
      half.answer = new Map([[0x8024, DONE], [0x85b4, j.bytes], [0x85b8, j.bytes], [COUNT, j.units.length],
        ...j.units.map((u, k) => [UNITS + 4 * k, u.length])]);
      v.status = (v.status | DONE) >>> 0;
    }
    v.update();
  }
  status() { return { jobs: this.jobs, pictures: this.pictures, bytes: this.bytes, intra: this.intra, made: this.made }; }
}
