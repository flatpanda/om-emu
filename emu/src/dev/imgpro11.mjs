// S-IMGPRO11: the image library's unit 11 at 0x9c400000 (board imgpro11; docs/hle-gaps/4.3.md 4.3.20), the first pixel
// unit the still's run (0x50542407, rec_jpeg_make_image's) starts. Its driver has the shape of unit 7's at 0x9c600000
// (src/dev/imgpro.mjs, docs/om1-imgpro-spec.md): an init, a start that powers the unit up and writes the request's
// parameter block, a go, an interrupt handler and an end; the library's records name the unit 11 (0x50483474(11, ...)
// in the start, 0x50481790(11) in the handler). A register file with the behaviour the driver relies on: the start
// pair, the status and its interrupt. A run is one of two (the parameter block's first word, bit 28): a step of the kind
// 21's chain, whose rows go to the next unit, which S-IMGPRO11 ends without writing memory, so the run's pixels
// downstream are not the camera's (the file's image is S-JPEGENC's stream either way, src/lab/rec.mjs); or the noise
// reduction asked for by itself (kind 18), whose output src/dev/rawnr.mjs S-RAWNR gives (docs/hle-gaps/4.3.md 4.3.121).
// Evidence D unless tagged; addresses E143's.
//
//   init 0x5050b735 (from the units' init 0x50481211 at 0x50481330, which the lab does not run): +0x004 = 1, +0x030 =
//           1, +0x070 = 31 (interrupts off, 0x500640d4 / 0x500640de), +0x000 = 1
//   start 0x5050bb0f (the request kind's handler 0x5046de3a at 0x5046de70; lock 288): +0x004 = 1 and read back
//           (0x5050bb27, 0x5050bb28), +0x040 = 1, +0x048 = 1, then with interrupts off +0x074 = 1, 2, 4, 8, 16, each
//           after a count of 10 (0x5050bb43..72), then the request's parameter block (its +8) word for word into
//           +0x080..+0x860 (0x5050bafc: 505 words, `lls` inclusive) and the callback registered for unit 11
//           (0x50483474). A second start 0x5047e1f1 (from 0x5047e2ba) writes the same words before its block, which it
//           copies into +0x080..+0x864 (0x5047cff2 with 505: 506 words); the lab has not reached it
//   go 0x5050bb99 (0x5046de9f, 0x5046da6c, 0x5047e2bf): IRQ 296 enabled on the calling core (0x50053ff6), +0x028 = 1,
//           then with interrupts off (0x50053f46 / 0x50053f50) the flash library's window code 0x3ffe1bbd, which is
//           the block's 0x51a70bbd (the window copied from 0x51a6ffe0, docs/om1-cores-spec.md section 2: T +
//           0x11a8f000): +0x020 = 7, +0x00c = 1, +0x018 = 1 (src/lab/rec.mjs H-WINDOW runs it from there)
//   interrupt 0x5048c159 (IRQ 296, attached by the library's IRQ attach 0x5048c3a0): reads +0x020 and +0x028, writes
//           their and back to +0x020 and 0 to +0x028; when the and is not 0, by unit 11's record's halfword +44: bit 0
//           writes 0x9c480028 = 1, else bit 1 0x9c200220 = 1 (I: a chained unit's start or enable), else the callback
//           with phase 12 (0x5048011d)
//   end 0x5050bbc3 (the record's end pointer 0x5063ef80): +0x020 = 7, +0x008 = 1, +0x070 = 31 (interrupts off),
//           +0x04c = 1, +0x044 = 1, +0x000 = 1 and read back (0x5050bc08, 0x5050bc09), IRQ 296 disabled, lock 288 freed
//
//   +0x000  written 1 by the init and the end, read back by the end: storage; the model's power-down (I: as unit 7's)
//   +0x004  written 1 by the init and the start, read back by the start: storage; the model's power-up (I)
//   +0x008  written 1 by the end: storage (I: a stop)
//   +0x00c, +0x018  written 1, in this order, by the window code: a write of 1 to +0x018 after one to +0x00c since the
//           last start starts a run (I: unit 7's pair, both always written together); any other value is UNKNOWN
//   +0x020  status: bit 0 a run's end (I: the handler ands it with the enable, whose bit 0 the go sets); a write clears
//           the bits it sets (I: the handler's write-back and the window's and the end's 7 before a start and after an
//           end, as unit 7's 1)
//   +0x028  interrupt enable, bit 0 (the go writes 1, the handler 0); IRQ imgpro11.irq (296) is high while (status &
//           enable) bit 0 is set (I, from the handler)
//   +0x030, +0x040, +0x044, +0x048, +0x04c, +0x070, +0x074  the init's, the start's and the end's control words
//           (I: set and clear pairs +0x040 / +0x044, +0x048 / +0x04c and +0x074 / +0x070, the start setting the five
//           bits of +0x074 one at a time and +0x070 = 31 clearing them): storage
//   +0x080..+0x864  the parameter block: storage; a start needs +0x080..+0x860 written since the last start (the
//           start 0x5050bb0f writes all 505)
// A-IMGPRO11-1: a run's end is raised RUN_NS of lab time after its start (I: the unit's time is not known; the
// request's wait 0x50493617 allows 1000 ms, so only the lab's pace depends on it). S-RAWNR's output is there at the end.
// A read of any other word, a width other than 4, an unaligned access, a debugger write, a start while powered down
// or while a run is in progress, and a start without the parameter block are UNKNOWN (a bus error, printed for a CPU
// access; a refused start takes the start pair back). Built by the machine on a board that gives imgpro11 (src/machine.mjs); passive until the firmware writes it.
// S-IMGPRO12: unit 12 at 0x9c480000 (board imgpro12; docs/hle-gaps/4.3.md 4.3.23), the same model with unit 12's
// layout. Its driver is unit 11's in shape (D, E143): the init 0x5050c4b1 (from the units' init at 0x50481337):
// +0x004 = 1, +0x030 = 1, +0x070 = 63 (interrupts off), +0x000 = 1; the start 0x5050cad7 (from 0x5046deca, which kind
// 19's handler 0x5046df39 calls, at 0x5046deec; lock 320): +0x004 = 1 and read back (0x5050caef, 0x5050caf0),
// +0x040 = 1, +0x048 = 1, +0x074 = 1, 2, 4, 8, 16, 32 (0x5050cb04..45), the request's +8 block into +0x080..+0xf50
// (0x5050cac4: 949 words, `lls` inclusive), +0x028 = 1 where the request's byte +161 is not 2 (0x5050cb5e..66), the callback for unit 12
// (0x50483474 with 12); a second start 0x5047e78a (from 0x5047e84b) copies 0x5047cff2 with 949 (950 words,
// +0x080..+0xf54) and writes +0x028 = 1; the go 0x5050cb7d (0x5046da77, 0x5046df1b, 0x5047e850): IRQ 297 enabled on
// the calling core, +0x020 = 7, +0x00c = 1, +0x018 = 1, written directly (no window); the interrupt 0x5048c1b0:
// +0x020 and +0x028 read, their and to +0x020, 0 to +0x028, then by unit 12's record's halfword +44 bit 0
// 0x9c200220 = 1, else the callback with phase 12; the end 0x5050cba0: +0x020 = 7, +0x008 = 1, +0x070 = 63, +0x04c =
// 1, +0x044 = 1, +0x000 = 1 and read back, IRQ 297 disabled, lock 320 freed. Every operand 0x9c48xxxx of the library
// is one of these (a scan of 0x50460000..0x50520000). A-IMGPRO11-1 holds for it too (its time is not known).
import { asked } from './imgreq.mjs';
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';
import { CHAINED, noiseRun } from './rawnr.mjs';

const SIZE = 0x1000;
const OFF = 0x000, ON = 0x004, STOP = 0x008, ARM = 0x00c, START = 0x018, STATUS = 0x020, ENABLE = 0x028;
const CONTROLS = new Set([0x030, 0x040, 0x044, 0x048, 0x04c, 0x070, 0x074]);
// the parameter block from +0x080: up to the second start's last word (unit 11 +0x864, 506 words; unit 12 +0xf54,
// 950); a start needs the first start's words (unit 11 505, unit 12 949)
const PARAM_LO = 0x080;
export const PARAM_NEED = 505;
export const UNITS = { 11: { name: 'imgpro11', need: PARAM_NEED, hi: 0x864 }, 12: { name: 'imgpro12', need: 949, hi: 0xf54 } };
const S_END = 1;
// A-IMGPRO11-1: 1 ms of lab time a run
export const RUN_NS = 1e6;
const RUNS_KEPT = 16;

export class Imgpro11 {
  // cfg: the board's imgpro11 or imgpro12 {base, irq}; unit: 11 or 12 (UNITS: the parameter block's extent); bus:
  // src/dev/bus.mjs, for S-RAWNR's frames
  constructor(machine, clock, intc, cfg, unit = 11, bus = null) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    if (!UNITS[unit]) throw new RangeError(`Imgpro11: no layout for unit ${unit}`);
    this.unit = unit; this.layout = { ...UNITS[unit] };
    this.cfg = { base: cfg.base, irq: cfg.irq };
    this.regs = new Uint32Array(SIZE / 4);
    this.status = 0; this.enable = 0;
    this.powered = false;              // the last of +0x000 / +0x004 written was +0x004 (I)
    this.armed = false;                // +0x00c written 1 since the last start
    this.params = new Set();           // the parameter words written since the last start
    this.due = Infinity; this.pending = null;
    this.compute = null;               // S-RAWNR's run in progress
    this.runs = 0; this.touched = false;
    this.noise_runs = 0;               // S-RAWNR's among them
    this.log = [];                     // the newest runs: {n, t_ns, words, digest, noise: rawnr.mjs noiseRun's record or null}
    this.dropped = 0;
    this.develop = null;               // S-IMGDEV (imgdev.mjs): a still's picture computed, which takes the block at each start
    intc.drive(this.cfg.irq);
    addRegion({ base: cfg.base, size: SIZE, kind: K_MMIO, name: `om1.${this.layout.name}`,
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.${this.layout.name} UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}${asked(this.m)}`);
    if (!dbg && this.develop) this.develop.wall ??= `unit ${this.unit}'s ${kind} at ${hex8(this.cfg.base + off)}, value ${hex8(value)}${why ? `: ${why}` : ' (a register the model does not know)'}`;
    throw BUS;
  }
  busy() { return this.due !== Infinity; }
  isParam(off) { return off >= PARAM_LO && off <= this.layout.hi; }
  update() { this.intc.setLine(this.cfg.irq, (this.status & this.enable & S_END) !== 0); }
  read(off, size, dbg) {
    if (size !== 4 || (off & 3)) return this.unknown('read', off, size, 0, dbg);
    // the driver reads +0x000, +0x004 (each right after its write), the status and the enable
    if (off === STATUS) return this.status;
    if (off === ENABLE) return this.enable;
    if (off === OFF || off === ON) return this.regs[off >> 2];
    return this.unknown('read', off, size, 0, dbg);
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || (off & 3)) return this.unknown('write', off, size, value, dbg);
    const known = off === OFF || off === ON || off === STOP || off === ARM || off === START || off === STATUS || off === ENABLE || CONTROLS.has(off) || this.isParam(off);
    if (!known) return this.unknown('write', off, size, value, dbg);
    this.touched = true;
    if (off === STATUS) { this.status = (this.status & ~value) >>> 0; this.update(); return; }
    if (off === ENABLE) {
      if (value & ~S_END) return this.unknown('write', off, size, value, dbg, 'an enable bit other than bit 0');
      this.enable = value; this.update(); return;
    }
    if (off === ARM || off === START) {
      if (value !== 1) return this.unknown('write', off, size, value, dbg, 'the start pair writes 1');
      if (off === ARM) { this.armed = true; this.regs[off >> 2] = value; return; }
      // (a refused start, a bus error that stops a session, takes the pair back: the next start writes both again)
      const armed = this.armed;
      this.armed = false;
      if (!armed) return this.unknown('write', off, size, value, dbg, '+0x018 without +0x00c since the last start');
      if (this.busy()) return this.unknown('write', off, size, value, dbg, 'a start while a run is in progress');
      if (!this.powered) return this.unknown('write', off, size, value, dbg, 'a start while powered down (+0x000 written last)');
      let need = 0;
      const n = this.layout.need;
      for (let o = PARAM_LO; o < PARAM_LO + 4 * n; o += 4) if (!this.params.has(o)) need += 1;
      if (need) return this.unknown('write', off, size, value, dbg, `${need} of the parameter block's words +0x080..+0x${(PARAM_LO + 4 * n - 4).toString(16)} not written since the last start`);
      const noise = this.unit === 11 && !(this.regs[PARAM_LO >> 2] & CHAINED) ? noiseRun((o) => this.regs[PARAM_LO + o >> 2], this.bus) : null;
      if (typeof noise === 'string') return this.unknown('write', off, size, value, dbg, `S-RAWNR: ${noise} (docs/hle-gaps/4.3.md 4.3.121)`);
      this.regs[off >> 2] = value;
      this.start(noise);
      return;
    }
    if (off === ON) this.powered = true;
    if (off === OFF) this.powered = false;
    if (this.isParam(off)) this.params.add(off);
    this.regs[off >> 2] = value;
  }
  // A start: the run's parameter block kept for the record, its end due RUN_NS on. noise: rawnr.mjs noiseRun's
  start(noise) {
    this.develop?.unit(this.unit, this.regs);            // (the first of a still's two passes, a noise run by itself, too)
    let h = 0x811c9dc5;
    for (let o = PARAM_LO; o <= this.layout.hi; o += 4) { h = Math.imul(h ^ this.regs[o >> 2], 0x01000193) >>> 0; }
    this.runs += 1;
    this.pending = { n: this.runs, t_ns: this.clock.t, words: this.params.size, digest: h >>> 0, first: this.regs[PARAM_LO >> 2], noise: noise?.rec ?? null };
    this.compute = noise?.run ?? null;
    this.params.clear();
    this.due = this.clock.t + RUN_NS;
  }
  // the lab clock: the run's end raised, S-RAWNR's output written (S-IMGPRO11 and S-IMGPRO12 write no memory)
  complete(at) {
    if (this.due > at) return;
    const p = this.pending;
    this.due = Infinity; this.pending = null;
    if (this.compute) { this.compute(); this.compute = null; this.noise_runs += 1; }
    p.end_ns = at;
    this.log.push(p);
    if (this.log.length > RUNS_KEPT) { this.log.shift(); this.dropped += 1; }
    this.status = (this.status | S_END) >>> 0;
    this.update();
  }
  // the newest run, or null before the first end
  last() { return this.log.at(-1) ?? null; }
}
