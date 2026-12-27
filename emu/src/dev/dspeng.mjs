// S-DSPENG: the image engine's three channels (the firmware's DSP0..2) at 0x9d000000 + (ch << 23) on the E143 family's
// board (board dspeng; docs/hle-gaps/4.6.md 4.6.26). On the camera a channel runs a job's microcode program on the
// parameters its setter wrote. That program is not run here: it is not in the format of the engine the lab has a model
// for (src/dev/fenykl/, E137's; X: its reader takes no word of any of E143's 18 programs), so this is a register file
// whose run ends as the firmware's driver waits for it and writes nothing to memory. Since a job without its output
// is wrong for whoever reads that output, a start is taken only for a program the lab has named with allow()
// (src/lab/dspeng.mjs says which and why); any other is a bus error that names the program. A program whose output is
// needed can be allowed with a function that gives it: job 8, High Res Shot's composition (S-HIRESCOMP,
// docs/hle-gaps/4.3.md 4.3.97), job 9, Live ND's sum of frames (S-NDSUM, 4.3.100), jobs 19 and 18, Live GND's
// (S-GNDSUM, 4.3.106), and job 2, LIVE COMP's merge of two frames (S-LIVECOMP, 4.3.107). Evidence D unless tagged;
// addresses E143's.
//
//   +0x000  the init 0x504273f4 and the start 0x5042746d write 2, the init and the stop 0x50427522 then 1; 16 the go,
//           the start's last write (0x5042751e); 8192 the timeout's (0x504275e0, I: abort)
//   +0x004  1 before a run, 2 after it (I: the unit's reset or clock); 8192 by the status read 0x5042757c where the
//           end is not of kind 2 (I): storage
//   +0x010, +0x014  the program's DRAM address and 0, each setter's last two writes (the table 0x60625e48)
//   +0x050  interrupt enable: the start writes 1 (0 for a request with a program to load first, whose 0x504275e4
//           writes 1 later); the timeout 0 and then 2, before its abort (0x504275c2); the handler takes it as the
//           cause and clears it (0x5042757c)
//   +0x054  status, write 1 to clear: the handler writes 3; the driver's timeout reads bit 0 to tell a run that ended
//           without its interrupt (0x504275b9), so bit 0 is the end. Bit 1 is the abort's (I): after it the driver waits
//           for the interrupt of cause 2 with no limit (0x50426b82, D), so an abort that gave none would stop the service
//   +0x070  16383 (the init, the stop), +0x074  1 << 0..13 (the start): storage
//   +0x8000..+0xbfff  the parameters (every setter's writes lie in it, the last word job 0's +0xbffc): storage
// IRQ dspeng.irq + ch (307..309, attached by 0x5042615c with the handlers 0x50426901, 0x5042690d, 0x5042691a) is high
// while (status & enable) is not 0. An offset no operand of the driver names is refused, as is a debugger write.
// A-DSPENG-1: a run ends RUN_NS of lab time after its go (I: the time is not known; job 1's limit in the firmware's
// table 0x60625be4 is 20 ms, job 8's 4000 ms, job 9's 1000 ms).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const CHANNELS = 3, SPAN = 0x800000, WINDOW = 0x8000, WINDOW_SIZE = 0x4000;
const CTL = 0x00, PROGRAM = 0x10, ENABLE = 0x50, STATUS = 0x54;
const GO = 16, ABORT = 8192, S_END = 1, S_ABORTED = 2;
const KNOWN = new Set([CTL, 0x04, PROGRAM, 0x14, ENABLE, STATUS, 0x70, 0x74]);
export const RUN_NS = 1e6;
const RUNS_KEPT = 16;

export class DspEngine {
  // cfg: the board's dspeng {base, irq}
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    this.cfg = { base: cfg.base, irq: cfg.irq };
    this.ch = Array.from({ length: CHANNELS }, () => ({ regs: new Map(), window: new Uint8Array(WINDOW_SIZE), status: 0, enable: 0, due: Infinity, pending: null }));
    this.allowed = new Map();          // allow(): program address -> {name, output, ends}
    this.runs = 0; this.touched = false;
    this.log = [];                     // the newest runs that ended: {n, ch, t_ns, program, name}
    for (let c = 0; c < CHANNELS; c++) intc.drive(this.cfg.irq + c);
    addRegion({ base: cfg.base, size: CHANNELS * SPAN, kind: K_MMIO, name: 'om1.dspeng',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    this.due = Infinity;               // the first end of the channels' runs (settle): the clock asks at every step
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  // The program at a DRAM address may run from now on: with no output, or with output's. output(channel, window), called
  // at the end of a channel's run with a copy of its parameters, returns the [address, bytes] the run wrote, or null where
  // it wrote nothing or has put its bytes there itself; a third value {at, bytes} is what it left in its window, where the
  // driver reads a result (job 2's black levels).
  // ends false: a run that never ends, so that the driver's own limit ends it (a control)
  allow(program, name, output = null, ends = true) { this.allowed.set(program >>> 0, { name, output, ends }); }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.dspeng UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  settle() { this.due = Math.min(...this.ch.map((c) => c.due)); }
  update(c) { const e = this.ch[c]; this.intc.setLine(this.cfg.irq + c, (e.status & e.enable) !== 0); }
  read(at, size, dbg) {
    const e = this.ch[Math.floor(at / SPAN)], off = at % SPAN, w = off - WINDOW;
    if (w >= 0 && w + size <= WINDOW_SIZE) { let v = 0; for (let i = 0; i < size; i++) v |= e.window[w + i] << (8 * i); return v >>> 0; }
    if (size !== 4 || !KNOWN.has(off)) return this.unknown('read', at, size, 0, dbg);
    return off === STATUS ? e.status : off === ENABLE ? e.enable : e.regs.get(off) ?? 0;
  }
  write(at, value, size, dbg) {
    const c = Math.floor(at / SPAN), e = this.ch[c], off = at % SPAN, w = off - WINDOW;
    value >>>= 0;
    if (dbg) return this.unknown('write', at, size, value, dbg);
    if (w >= 0 && w + size <= WINDOW_SIZE) { this.touched = true; for (let i = 0; i < size; i++) e.window[w + i] = value >>> (8 * i); return; }
    if (size !== 4 || !KNOWN.has(off)) return this.unknown('write', at, size, value, dbg);
    this.touched = true;
    if (off === STATUS) { e.status = (e.status & ~value) >>> 0; this.update(c); return; }
    if (off === ENABLE) { e.enable = value; this.update(c); return; }
    if (off === CTL && value === GO) {
      const why = this.start(c);
      if (why) return this.unknown('write', at, size, value, dbg, why);
    } else if (off === CTL && value === ABORT) { e.due = Infinity; e.pending = null; this.settle(); e.status = (e.status | S_ABORTED) >>> 0; this.update(c); }
    e.regs.set(off, value);
  }
  // a channel's go, or the reason it is refused
  start(c) {
    const e = this.ch[c], program = e.regs.get(PROGRAM) ?? 0, job = this.allowed.get(program);
    if (e.pending) return `channel ${c}: a go while a run is in progress`;
    if (job === undefined) return `channel ${c}: the program at ${hex8(program)} is not run and its output is not known to be unread (src/lab/dspeng.mjs)`;
    this.runs += 1;
    e.pending = { n: this.runs, ch: c, t_ns: this.clock.t, program, name: job.name };
    e.due = job.ends ? this.clock.t + RUN_NS : Infinity;
    this.settle();
    return null;
  }
  // the lab clock: the runs due end, each with its program's output where it has one
  complete(at) {
    for (let c = 0; c < CHANNELS; c++) {
      const e = this.ch[c];
      if (e.due > at) continue;
      const out = this.allowed.get(e.pending.program)?.output?.(c, e.window.slice()) ?? null;
      if (out) this.bus.write(out[0], out[1]);
      if (out?.[2]) e.window.set(out[2].bytes, out[2].at);
      e.due = Infinity;
      this.log.push(e.pending);
      e.pending = null;
      if (this.log.length > RUNS_KEPT) this.log.shift();
      e.status = (e.status | S_END) >>> 0;
      this.update(c);
    }
    this.settle();
  }
}
