// S-FACEENG: the face detector's two engines (docs/hle-gaps/4.6.md 4.6.37; E143, D unless tagged; the code's addresses
// are at src/fw/facts.mjs faceTasks). CPU 3's task FACE_FD drives them for an image it is given: the first finds the
// faces (its driver names the registers of DETECT below; IRQ 287), the second the eyes of faces it is told of (PARTS;
// IRQ 286). Register files with the behaviour their drivers rely on; what they compute is not modelled: the faces and
// eyes a run finds are the lab's (source, below), none without it.
//
//   both    +0x000  reset: 1 ends a run and takes its status back, then 0 (I)
//           +0x004  start: 1, with +0x00c at 1
//           +0x008  status, 1 to clear: the drivers write 3 back; a run's end sets bit 0 (I: which of the two it is, or
//                   both, is not known) and raises the IRQ, high while a bit is set
//           +0x00c  enable: 1 before a start, 0 at the stop
//           +0x010  the YC image's address; +0x03c, written three times in a row (I: the interrupt masks and the
//                   reset's own); the rest storage, the run's configuration
//   DETECT  +0x02c  the result's address: two counts, u32 {kind 0, kind 1: faces}, then at +128 and +448 40 records of
//                   8 bytes for each kind: x << 16 | y, the middle; size << 16 | confidence << 25 | pose << 9 | roll
//           +0x4004 the image's kind and width, +0x4008 / +0x400c the part of it {x, y} / {w, h} searched
//           +0x4010 the kinds looked for: bit 0 kind 0, bit 1 the faces. What kind 0 is is not known (?), and none is
//                   ever found
//           +0x40c4 the faces' turn << 8 | a threshold (I): 0 upright, 1 and 2 turned to one side and the other, 4
//                   all of them
//   PARTS   +0x014  the faces' address: 8 bytes each, as the records above without the confidence
//           +0x030  the result's address: 256 bytes a face. Halves of 32-bit words, the high one first: words 3, 4 and
//                   5, 6 two points {x, y} of either eye; word 35 their confidences (10 bits), the first eye's in the
//                   high half; word 37 low (I: the face's turn aside) and 38; the rest is written 0
//           +0x4004 the first face << 8 | the last
// Coordinates are those of the 640 x 480 frame FACE_FD works in. Addresses are read back without bit 31 (ADDRESSES). An
// access of another width or address, a debugger's write and a start that does not fit are refused by name (a bus
// error), as every access was before there was a model (4.6.30).
// The lab adds the engines where it starts the tasks (src/lab/face.mjs), as src/dev/camfe.mjs is added.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const range = (from, to) => Array.from({ length: (to - from) / 4 + 1 }, (_, k) => from + 4 * k);
export const FACE_ENGINES = [
  { name: 'detect', base: 0x99600000, size: 0x5000, irq: 287, regs: new Set([...range(0x000, 0x040), 0x4004, 0x4008, 0x400C, 0x4010, 0x40C0, 0x40C4, 0x40C8]) },
  { name: 'parts', base: 0x99A00000, size: 0x5000, irq: 286, regs: new Set([...range(0x000, 0x030), 0x03C, 0x040, 0x4004, 0x4008, 0x400C, 0x4020]) }];
const RESET = 0x000, START = 0x004, STATUS = 0x008, ENABLE = 0x00C, DONE = 1;
const RESULT = 0x02C, KINDS = 0x4010, TURN = 0x40C4, FACES_AT = 448, RECORDS = 40, KIND_FACE = 2;
// the registers that take an address, kept without bit 31: the drivers write the CPU's uncached one and, of the
// result's register, add 0x80000000 to what they read back (D), so the register has no bit 31 (I)
const ADDRESSES = new Set([0x010, 0x014, 0x02C, 0x030, 0x034, 0x038]), UNCACHED = 0x80000000;
const INPUT = 0x014, PARTS = 0x030, SPAN = 0x4004, PART_BYTES = 256;
// A-FACEENG-1: a run of either takes 10 ms of lab time (I: neither engine's time is known; FACE_FD waits for the
// interrupt, so only the lab's pace depends on it)
export const RUN_NS = 10e6;

export class FaceEngines {
  constructor(machine) {
    this.m = machine;
    this.clock = machine.devices.clock; this.intc = machine.devices.intc; this.bus = machine.devices.bus;
    this.refused = [];                 // the CPU accesses refused: {write, address, size, value, pc}
    this.e = FACE_ENGINES.map((x) => ({ name: x.name, regs: new Map(), status: 0, due: Infinity, runs: 0, found: 0 }));
    // the lab's faces: faces(turn) => [{x, y, size, confidence, roll, pose}] for a run of the first engine, eyes({x, y,
    // size, roll}) => {eyes: [[[x, y], [x, y]], ...two], confidence: [a, b], yaw} or null for a face given to the
    // second
    this.source = null;
    FACE_ENGINES.forEach((x, n) => {
      addRegion({ base: x.base, size: x.size, kind: K_MMIO, name: 'om1.faceeng',
        dev: { read: (a, w, dbg) => this.read(n, a >>> 0, w, dbg), write: (a, v, w, dbg) => this.write(n, a >>> 0, v >>> 0, w, dbg) } });
      this.intc.drive(x.irq);
    });
    this.clock.add({ next: () => Math.min(this.e[0].due, this.e[1].due), fire: (at) => this.complete(at) });
  }
  refuse(n, write, address, size, value, dbg, why = 'not modelled') {
    if (!dbg) {
      this.refused.push({ write, address, size, value, pc: ctx.pc() >>> 0, why });
      this.m.stderr(`om-emu: om1.faceeng REFUSED ${write ? 'write' : 'read'} ${hex8(address)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())} (${this.what(n)}: ${why})`);
    }
    throw BUS;
  }
  what(n) { return `the face detector's engine at ${hex8(FACE_ENGINES[n].base)}, IRQ ${FACE_ENGINES[n].irq}`; }
  // the engine at an address with the reason of its last refusal there, for a stop's message, or null
  at(address) {
    const n = FACE_ENGINES.findIndex((x) => address >= x.base && address < x.base + x.size);
    return n < 0 ? null : `${this.what(n)}: ${this.refused.findLast((x) => x.address === address)?.why ?? 'not modelled'}`;
  }
  busy() { return this.e.some((e) => e.due !== Infinity); }
  line(n) { this.intc.setLine(FACE_ENGINES[n].irq, this.e[n].status !== 0); }
  reg(n, off) { return this.e[n].regs.get(off) ?? 0; }
  // the memory a register names, at the CPU's uncached address, which is the lab's bus too (src/dev/bus.mjs)
  mem(n, off) { return (this.reg(n, off) + UNCACHED) >>> 0; }
  read(n, a, size, dbg) {
    const off = a - FACE_ENGINES[n].base;
    if (size !== 4 || !FACE_ENGINES[n].regs.has(off)) return this.refuse(n, false, a, size, 0, dbg);
    return off === STATUS ? this.e[n].status : this.reg(n, off);
  }
  write(n, a, value, size, dbg) {
    const off = a - FACE_ENGINES[n].base, e = this.e[n];
    if (dbg || size !== 4 || !FACE_ENGINES[n].regs.has(off)) return this.refuse(n, true, a, size, value, dbg);
    if (off === STATUS) { e.status = (e.status & ~value) >>> 0; this.line(n); return; }
    if (off === RESET && value === 1) { e.due = Infinity; e.status = 0; this.line(n); }
    if (off === START) {
      if (value !== 1 || this.reg(n, ENABLE) !== 1) return this.refuse(n, true, a, size, value, dbg, 'a start writes 1 with the enable at 1');
      if (e.due !== Infinity) return this.refuse(n, true, a, size, value, dbg, 'a start while a run is in progress');
      const why = n === 0 ? this.detect(e) : this.parts(e);
      if (why) return this.refuse(n, true, a, size, value, dbg, why);
      e.runs += 1;
      e.due = this.clock.t + RUN_NS;
      return;
    }
    e.regs.set(off, ADDRESSES.has(off) ? (value << 1) >>> 1 : value);
  }
  // the first engine's run: its result as the run will have left it; a reason where it does not fit
  detect(e) {
    const out = this.mem(0, RESULT), bytes = FACES_AT + 8 * RECORDS, turn = this.reg(0, TURN) >>> 8;
    if (!this.reg(0, RESULT) || !this.bus.span(out, bytes)) return `its result at ${hex8(out)} is not in the DRAM`;
    const faces = (this.reg(0, KINDS) & KIND_FACE) && this.source ? this.source.faces(turn) : [];
    if (faces.length > RECORDS) throw new Error(`S-FACEENG: ${faces.length} faces for ${RECORDS} records`);
    const area = new Uint8Array(bytes), dv = new DataView(area.buffer);
    dv.setUint32(4, faces.length, true);
    faces.forEach((f, k) => {
      if (!([f.x, f.y].every((v) => Number.isInteger(v) && v >= 0 && v < 1024) && Number.isInteger(f.size) && f.size > 0 && f.size < 512)) throw new Error(`S-FACEENG: the lab's face ${JSON.stringify(f)} does not fit a record`);
      dv.setUint32(FACES_AT + 8 * k, (f.x << 16 | f.y) >>> 0, true);
      dv.setUint32(FACES_AT + 8 * k + 4, (f.confidence << 25 | f.size << 16 | f.pose << 9 | f.roll) >>> 0, true);
    });
    this.bus.write(out, area);
    e.found = faces.length;
    return null;
  }
  // the second's: the eyes of each face of its list
  parts(e) {
    const [first, last] = [this.reg(1, SPAN) >>> 8, this.reg(1, SPAN) & 0xFF], n = last - first + 1, at = this.mem(1, INPUT), out = this.mem(1, PARTS);
    if (!(n >= 1 && this.reg(1, INPUT) && this.reg(1, PARTS)
      && this.bus.span(at, 8 * (last + 1)) && this.bus.span(out, PART_BYTES * n))) return `faces ${first} to ${last} at ${hex8(at)}, the result at ${hex8(out)}`;
    const list = new Uint8Array(8 * n), area = new Uint8Array(PART_BYTES * n), dl = new DataView(list.buffer), dv = new DataView(area.buffer);
    this.bus.read(at + 8 * first, list);
    e.found = 0;
    for (let k = 0; k < n; k++) {
      const [p, q] = [dl.getUint32(8 * k, true), dl.getUint32(8 * k + 4, true)];
      const got = this.source?.eyes({ x: p >>> 16, y: p & 0xFFFF, size: q >>> 16, roll: q & 0x1FF }) ?? null;
      if (got === null) continue;
      const word = (w, hi, lo) => dv.setUint32(PART_BYTES * k + 4 * w, ((hi & 0xFFFF) << 16 | (lo & 0xFFFF)) >>> 0, true);
      got.eyes.forEach((points, i) => points.forEach(([x, y], j) => word(3 + 2 * i + j, x, y)));
      word(35, got.confidence[0] & 0x3FF, got.confidence[1] & 0x3FF);
      word(37, 0, got.yaw);
      e.found += 1;
    }
    this.bus.write(out, area);
    return null;
  }
  // the lab clock: the runs due at `at` end
  complete(at) {
    this.e.forEach((e, n) => { if (e.due <= at) { e.due = Infinity; e.status |= DONE; this.line(n); } });
  }
}
