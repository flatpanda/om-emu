// S-IMGSAT: the image library's local tone correction unit at 0x9c500000 (board imgsat; docs/hle-gaps/4.8.md 4.8.55),
// which the firmware calls SAT (its dumps ==IMGPRO_SAT_INFO==, ==IMGPRO_SAT_PARAM==): the library's request kind 5,
// which playback's JPEG Edit Shadow Adj issues once a picture (0x5048f96d, its fourth of five requests). In mode 1 the
// unit reads two small pictures of block means (format 4101; image 1 coarse, image 2 fine) and writes two maps of
// 16-bit cells (format 14336) and one result word, which the pipeline block's stage page takes (src/dev/imgpipe.mjs
// S-SATMAP). A register file with the behaviour the driver relies on: the start pair, the status, its interrupt and
// the result word's window. WHAT THE UNIT COMPUTES IS NOT KNOWN: a run ends without writing either map, and the result
// word is A-IMGSAT-2's. Unlike units 7 and 11 (src/dev/imgpro.mjs, imgpro11.mjs) the interrupt enable is at +0x2c, the
// go does not clear the status, and the enable is inverted, not cleared. Evidence D unless tagged; addresses E143's;
// X is a probe of JPEG Edit's Shadow Adj on E143, E146 and E147 (2026-12-24), which showed the same accesses and the
// same 214 parameter words on the three.
//
//   init 0x5050bc2b (from the units' init at 0x5048130d, which the lab does not run): +0x004 = 1, +0x030 = 1, +0x068 =
//           3, +0x06c = 31, +0x070 = 1, +0x000 = 1
//   start 0x5050c1cc: +0x004 = 1 and read back, +0x040 = 1, +0x048 = 1, +0x074 = 1, then the loader 0x5050c319: the
//           parameter block's first word to +0x400, its next 213 to +0x418..+0x768; where its word at +28 (+0x430) has
//           bit 12 clear, three tables of halfwords to +0x1800.., +0x2000.. and +0x2800.. (a RAW source's; X: Shadow
//           Adj writes none); in modes 1 and 2 1024 words to +0x3000..+0x3ffc (0, then 2^23 / i rounded)
//   go 0x5050c23e: IRQ 298 enabled on the calling core, +0x00c = 1, +0x02c read and written back with bit 0 set, +0x018
//           = 1
//   interrupt 0x5048bf14 (IRQ 298, attached by 0x5048c3a0): +0x020 and +0x02c read; for bit 0 of their and +0x020 = 1,
//           +0x02c read and written back with bit 0 inverted, in mode 1 +0x060 = 1, +0x770 read (the callback's phase
//           11), +0x060 = 0, then phase 12; bit 1 the same with +0xb70, a second slot no caller uses
//   end 0x5050c284: +0x020 = 1, +0x02c read and written back with bit 0 inverted, at the last user +0x008 = 1, +0x070 =
//           1, +0x04c = 1, +0x044 = 1. X: the handler leaves the enable 0 and the end leaves it 1, so the next go finds
//           it set; IRQ 298 is off at the controller between them. +0x000 is not written: only the init does
//
//   +0x000 / +0x004  written 1: the model's power-down and power-up (I, as unit 7's); +0x004 read back by the start
//   +0x00c, +0x018   the start pair, written 1 in this order (I, as unit 7's)
//   +0x020  status: bit 0 a run's end; a write clears the bits it sets (I: the handler's and the end's 1)
//   +0x02c  interrupt enable by the bits of +0x020; IRQ imgsat.irq is high while (status & enable) bit 0 is set (I,
//           from the handler). Bit 1, the second slot's, is refused
//   +0x060  1 opens and 0 closes the CPU's window on the result word (I: the handler reads +0x770 only between the two)
//   +0x008, +0x030, +0x040, +0x044, +0x048, +0x04c, +0x068, +0x06c, +0x070, +0x074  control words: storage
//   +0x400, +0x418..+0x768  the parameters: storage; a go needs all 214 written since the last one. Read by the model
//           (D, the set-up 0x5050bc6f): +0x400 the mode, +0x418 image 1's width | height << 16, +0x41c its address >>
//           4, +0x42c its pitch in 16 bytes, +0x430 bits 2..0 the source class's 4, bit 8 RAW, bit 12 no halfword
//           tables, +0x5b4 bit 0 class 4 and bit 4 the format's bit 8, +0x694 / +0x6a4 / +0x6bc image 2's address,
//           pitch and size, +0x6a8 / +0x6ac map 1's address and pitch and +0x6b0 / +0x6b4 map 2's, in 16 bytes, +0x6d8
//           and +0x6dc the curve's three numbers, which the pipeline block gets too
//   +0x770  the last run's result word, a read inside the window after a run
//   +0x3000..+0x3ffc  the 1024 words: storage; a go in mode 1 needs them too
// A-IMGSAT-1: a run's end is raised RUN_NS of lab time after its start (I: the unit's time is not known; the request's
// wait allows 1000 ms, 0x5048e410). A-IMGSAT-2: the result word is 0 (?: no value is known, and nothing but the
// pipeline block's +0x13c0 takes it, which S-SATMAP does not use).
// Refused by name (UNKNOWN, a bus error, printed for a CPU access): modes 0 and 2, the second slot, a RAW source and
// its halfword tables, a go without the parameters. The RAW edit's own start (0x5047dda7) writes +0x414 and
// +0x76c..+0x778 too and is refused there. Any other register, width or value, a debugger write, a start while powered
// down or while a run is in progress are UNKNOWN as well. Built by the machine on a board that gives imgsat
// (src/machine.mjs); passive until the firmware writes it.
import { asked } from './imgreq.mjs';
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const SIZE = 0x4000;
const OFF = 0x000, ON = 0x004, ARM = 0x00c, START = 0x018, STATUS = 0x020, ENABLE = 0x02c, WINDOW = 0x060;
const CONTROLS = new Set([0x008, 0x030, 0x040, 0x044, 0x048, 0x04c, 0x068, 0x06c, 0x070, 0x074]);
const MODE = 0x400, PARAM_LO = 0x418, PARAM_HI = 0x768, RESULT = 0x770, RESULT_2 = 0xb70;
const RECIP_LO = 0x3000, RECIP_HI = 0x3ffc, HALF_LO = 0x1800, HALF_HI = 0x2ffc;
export const PARAM_NEED = 1 + (PARAM_HI - PARAM_LO) / 4 + 1, RECIP_NEED = (RECIP_HI - RECIP_LO) / 4 + 1;
const S_END = 1;
// A-IMGSAT-1: 1 ms of lab time a run; A-IMGSAT-2: the result word
export const RUN_NS = 1e6, RESULT_WORD = 0;
const RUNS_KEPT = 16;

export class ImgSat {
  // cfg: the board's imgsat {base, irq}
  constructor(machine, clock, intc, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc;
    this.cfg = { base: cfg.base, irq: cfg.irq };
    this.regs = new Uint32Array(SIZE / 4);
    this.status = 0; this.enable = 0;
    this.powered = false;              // the last of +0x000 / +0x004 written was +0x004 (I)
    this.armed = false;                // +0x00c written 1 since the last start
    this.open = false;                 // the result word's window (+0x060)
    this.result = null;                // the last run's result word, null before one
    this.params = new Set();           // the parameter words written since the last start
    this.recip = new Set();            // the 1024 words' written since the last start
    this.due = Infinity; this.pending = null;
    this.runs = 0;
    this.log = [];                     // the newest runs: {n, t_ns, end_ns, image1, image2, map1, map2, curve, result}
    this.dropped = 0;
    intc.drive(this.cfg.irq);
    addRegion({ base: cfg.base, size: SIZE, kind: K_MMIO, name: 'om1.imgsat',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.imgsat UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}${asked(this.m)}`);
    throw BUS;
  }
  busy() { return this.due !== Infinity; }
  isParam(off) { return off === MODE || (off >= PARAM_LO && off <= PARAM_HI); }
  update() { this.intc.setLine(this.cfg.irq, (this.status & this.enable & S_END) !== 0); }
  r(off) { return this.regs[off >> 2]; }
  read(off, size, dbg) {
    if (size !== 4 || (off & 3)) return this.unknown('read', off, size, 0, dbg);
    if (off === STATUS) return this.status;
    if (off === ENABLE) return this.enable;
    if (off === ON) return this.r(off);
    if (off === RESULT) {
      if (!this.open) return this.unknown('read', off, size, 0, dbg, 'the result word outside its window, +0x060 = 1 to 0');
      if (this.result === null || this.busy()) return this.unknown('read', off, size, 0, dbg, 'the result word without a finished run');
      return this.result;
    }
    if (off === RESULT_2) return this.unknown('read', off, size, 0, dbg, 'the second slot\'s result word: slot 2 is not modelled');
    return this.unknown('read', off, size, 0, dbg);
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    const no = (why) => this.unknown('write', off, size, value, dbg, why);
    if (dbg || size !== 4 || (off & 3)) return no();
    if (off === STATUS) {
      if (value & ~S_END) return no('a status bit other than bit 0: slot 2 is not modelled');
      this.status = (this.status & ~value) >>> 0; this.update(); return;
    }
    if (off === ENABLE) {
      if (value & ~S_END) return no('an enable bit other than bit 0: slot 2 is not modelled');
      this.enable = value; this.update(); return;
    }
    if (off === WINDOW) {
      if (value > 1) return no('the result word\'s window takes 1 and 0');
      this.open = value === 1; return;
    }
    if (off === ARM || off === START) {
      if (value !== 1) return no('the start pair writes 1');
      if (off === ARM) { this.armed = true; return; }
      return this.go(no);
    }
    if (off >= HALF_LO && off <= HALF_HI) return no('a RAW source\'s halfword tables: only a source of block means (format 4101) is modelled');
    if (off >= RECIP_LO && off <= RECIP_HI) this.recip.add(off);
    else if (this.isParam(off)) this.params.add(off);
    else if (off === ON) this.powered = true;
    else if (off === OFF) this.powered = false;
    else if (!CONTROLS.has(off)) return no();
    this.regs[off >> 2] = value;
  }
  // The go (+0x018): everything the run rests on checked first; a refused one takes the start pair back
  go(no) {
    const armed = this.armed;
    this.armed = false;
    if (!armed) return no('+0x018 without +0x00c since the last start');
    if (this.busy()) return no('a start while a run is in progress');
    if (!this.powered) return no('a start while powered down (+0x000 written last)');
    if (this.params.size !== PARAM_NEED) return no(`${PARAM_NEED - this.params.size} of the ${PARAM_NEED} parameter words +0x400, +0x418..+0x768 not written since the last start`);
    const mode = this.r(MODE), src = this.r(0x430), kind = this.r(0x5b4);
    if (mode !== 1) return no(`mode ${mode}: only mode 1, the two maps of Shadow Adj, is modelled`);
    if ((src & 0x100) || !(src & 0x1000)) return no(`+0x430 ${hex8(src)}: a RAW source is not modelled`);
    if ((src & 7) !== 4 || (kind & 0x11) !== 1) return no(`+0x430 ${hex8(src)}, +0x5b4 ${hex8(kind)}: only a source of block means (format 4101) is modelled`);
    if (this.recip.size !== RECIP_NEED) return no(`${RECIP_NEED - this.recip.size} of the ${RECIP_NEED} words +0x3000..+0x3ffc not written since the last start`);
    // bit fields: the set-up changes the size and the maps' pitch words inside what an earlier run left in the block
    const at = (o) => this.r(o) * 16, size = (o, wm) => [this.r(o) & wm, this.r(o) >>> 16 & 0x3ff];
    const [w1, h1] = size(0x418, 0x7ff), [w2, h2] = size(0x6bc, 0x3ff);
    const rec = {
      image1: { at: at(0x41c), pitch: at(0x42c), width: w1, height: h1 }, image2: { at: at(0x694), pitch: at(0x6a4), width: w2, height: h2 },
      map1: { at: at(0x6a8), pitch: (this.r(0x6ac) & 0x3ffc) * 16, width: w1, height: h1 }, map2: { at: at(0x6b0), pitch: (this.r(0x6b4) & 0x3ffc) * 16, width: w2, height: h2 },
    };
    for (const [name, p] of Object.entries(rec)) {
      const bytes = p.width * (name.startsWith('image') ? 4 : 2);
      if (!p.width || !p.height || p.pitch < bytes) return no(`${name} is ${p.width} x ${p.height} at a pitch of ${p.pitch} bytes`);
    }
    this.runs += 1;
    this.pending = { n: this.runs, t_ns: this.clock.t, ...rec, curve: [this.r(0x6d8), this.r(0x6dc)], result: RESULT_WORD, written: false };
    this.params.clear(); this.recip.clear();
    this.due = this.clock.t + RUN_NS;
  }
  // the lab clock: the run's end raised, with no map written, and said so
  complete(at) {
    if (this.due > at) return;
    const p = this.pending;
    this.due = Infinity; this.pending = null;
    p.end_ns = at;
    this.result = p.result;
    this.log.push(p);
    if (this.log.length > RUNS_KEPT) { this.log.shift(); this.dropped += 1; }
    this.m.stderr(`om-emu: om1.imgsat S-IMGSAT: run ${p.n} ended without writing its maps (${p.map1.width} x ${p.map1.height} at ${hex8(p.map1.at)}, ${p.map2.width} x ${p.map2.height} at ${hex8(p.map2.at)}): the unit's arithmetic is not known`);
    this.status = (this.status | S_END) >>> 0;
    this.update();
  }
  // the newest run, or null before the first end
  last() { return this.log.at(-1) ?? null; }
}
