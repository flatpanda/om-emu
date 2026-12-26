// The switch of four domains at 0x99f00000 on the E144 family's boards (board pwrdom; docs/model-survey.md finding
// 193). The image library's pipeline block (src/dev/imgpipeold.mjs) and the RAW codec (src/dev/cic.mjs, finding 189)
// run in domain 0, whose users the firmware counts. I: their power or clocks. All 13 bodies have the two functions
// below in one form and no other operand in the page (D); the E118 family has no such unit, and E143's boards are not
// read for one.
//   on (E144 0x50038f77, a domain's first user; d0 a mask of domains, one bit at a time):
//     +0x14 = the bit; +0x18 read until it is 0 there; +0x0c = the new mask of running domains; +0x2c = the bit;
//     +0x20 read until the bit is 1, then written with it (1 to clear, I); +0x08 = the mask
//   off (0x5003900b, its last user):
//     +0x0c and +0x08 = the new mask; +0x14 = the bit << 4; +0x18 read until bit << 4 is 0
//   +0x28 is written with its d0 by 0x50038f6e: storage (what it sets is ?)
// A-PWRDOM-1: a domain switches at once (+0x18 reads 0, +0x20 has the bit at the first read; the unit's time is not
// known). Any other offset, width or value, and a step out of this order, is UNKNOWN (a bus error).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const SIZE = 0x1000, DOMAINS = 0xf;
export const PD = { run: 0x08, next: 0x0c, ask: 0x14, busy: 0x18, done: 0x20, par: 0x28, go: 0x2c };

export class PowerDomains {
  constructor(machine, cfg) {
    this.m = machine; this.cfg = { base: cfg.base };
    this.run = 0; this.next = 0;       // +0x08, +0x0c: the running domains, and those of the switch in progress
    this.asked = 0; this.done = 0;     // the domains asked on and not yet running; +0x20
    this.par = 0; this.touched = false;
    addRegion({ base: cfg.base, size: SIZE, kind: K_MMIO, name: 'om1.pwrdom',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v >>> 0, w, dbg) } });
  }
  // whether domain n runs
  on(n) { return ((this.run >> n) & 1) !== 0; }
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.pwrdom UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  read(off, size, dbg) {
    if (size === 4 && off === PD.busy) return 0;
    if (size === 4 && off === PD.done) return this.done;
    return this.unknown('read', off, size, 0, dbg);
  }
  write(off, v, size, dbg) {
    const no = (why) => this.unknown('write', off, size, v, dbg, why);
    if (dbg || size !== 4) return no('');
    this.touched = true;
    if (off === PD.par) { this.par = v; return; }
    if (off === PD.ask) {
      const on = v & DOMAINS, off_ = v >>> 4;
      if (!v || v > 0xff || (on && off_) || (on & this.run) || (off_ & this.run)) return no('a request the driver does not make: on for a running domain, off for one still in the mask');
      this.asked |= on; return;
    }
    if (off === PD.next) {
      if (v & ~(this.run | this.asked)) return no('a mask with a domain not asked on');
      this.next = v; return;
    }
    if (off === PD.go) {
      if (!v || v & ~this.asked) return no('a domain not asked on');
      this.done |= v; return;
    }
    if (off === PD.done) { this.done &= ~v; return; }
    if (off === PD.run) {
      if (v !== this.next) return no('a mask other than +0x0c');
      this.run = v; this.asked &= ~v; return;
    }
    return no('');
  }
}
