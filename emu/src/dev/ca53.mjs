// The Cortex-A53's power domain and reset words on E143's boards (board ca53; docs/hle-gaps/4.10.md 4.10.15): what
// CPU 1's start (0x5003bcd9, in SYS_CA53_start 0x5003bd93) and stop (0x5003be7f, in SYS_CA53_stop 0x5003beca) write and
// wait for. The A53 itself is not here: `run` says whether it is out of reset, for the lab's node 4
// (src/lab/a53node.mjs).
//   the domain switch, +0x40 of the page 0x98808000 (four domains; the A53's is 2). E143 0x50064057(domain, on):
//     on  (0x50064140 for 2): bit d into +0x48; +0x4c read until bit d is 0; bit d into +0x40, then +0x60; +0x54 read
//         until bit d is 1, then written back with it (1 to clear, I)
//     off (0x5006425d for 2): bit d + 4 into +0x48; +0x4c read until bit d + 4 is 0
//   the reset words, +0x400, +0x438 and +0x43c of the clock block 0x98800000: read, changed and written back; the start
//     waits for the bits it wrote (0x5003bd1c, 0x5003bd65, 0x5003bd86), so each reads as last written. The start's last
//     write is RELEASE into +0x438 (0x5003bd8b); the stop's first is 0 there (0x5003be97)
//   three words of the page 0x9a500000 the A53's UART is in (0x9a500600): the start writes 1 into +0xc10 and +0xc14
//     before RELEASE (0x5003bd6c, 0x5003bd72), and 0 into the UART's +0x14 when no pin is set up for the A53's shell
//     (0x5003bcd0; the pin words are read at 0x5003bc28). Nothing else of the image names them; what they switch is ?,
//     so each stores that one value and any other is UNKNOWN
// A-CA53PWR: a domain switches at once (+0x4c has no request pending, +0x54 the bit at the first read), and the
// A53 leaves reset with RELEASE; the units' times are not known. Another width, a request for a domain the drivers do
// not make, and a RELEASE with the domain off are UNKNOWN (a bus error).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const CA53 = { go: 0x40, ask: 0x48, busy: 0x4c, done: 0x54, par: 0x60, ctrl: 0x400, reset: 0x438, state: 0x43c };
const DOMAINS = 0xf, DOMAIN = 2, RELEASE = 0x37f2;

export class Ca53Power {
  constructor(machine, cfg) {
    this.m = machine; this.cfg = { domains: cfg.domains, clocks: cfg.clocks, serial: cfg.serial };
    this.asked = 0; this.on = 0; this.done = 0;      // the domains asked on, those on, +0x54
    this.ask = 0; this.go = 0; this.par = 0;         // +0x48, +0x40, +0x60 as last written
    this.words = { [CA53.ctrl]: 0, [CA53.reset]: 0, [CA53.state]: 0 };
    this.serial = { 0x614: 0, 0xc10: 0, 0xc14: 0 };
    this.offs = 0;                                   // how often a domain was asked off
    this.starts = 0;                                 // how often the A53 left reset
    const add = (base, off, size, name) => addRegion({ base: base + off, size, kind: K_MMIO, name,
      dev: { read: (a, w, dbg) => this.read(a - base, a, w, dbg), write: (a, v, w, dbg) => this.write(a - base, a, v >>> 0, w, dbg) } });
    add(cfg.domains, CA53.go, CA53.par + 4 - CA53.go, 'om1.ca53-domains');
    add(cfg.clocks, CA53.ctrl, 4, 'om1.ca53-ctrl');
    add(cfg.clocks, CA53.reset, 8, 'om1.ca53-reset');
    for (const [off, only] of [[0x614, 0], [0xc10, 1], [0xc14, 1]]) {
      addRegion({ base: cfg.serial + off, size: 4, kind: K_MMIO, name: 'om1.ca53-serial', dev: {
        read: (a, w, dbg) => (w === 4 ? this.serial[off] : this.unknown('read', a, w, 0, dbg)),
        write: (a, v, w, dbg) => { if (dbg || w !== 4 || v >>> 0 !== only) this.unknown('write', a, w, v, dbg); this.serial[off] = v; } } });
    }
  }
  // the A53 runs: its domain is on and it is out of reset
  get run() { return ((this.on >> DOMAIN) & 1) !== 0 && (this.words[CA53.reset] & RELEASE) === RELEASE; }
  unknown(kind, a, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.ca53 UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  read(off, a, size, dbg) {
    if (size !== 4) return this.unknown('read', a, size, 0, dbg);
    if (off in this.words) return this.words[off];
    if (off === CA53.busy) return 0;
    if (off === CA53.done) return this.done;
    if (off === CA53.ask) return this.ask;
    if (off === CA53.go) return this.go;
    if (off === CA53.par) return this.par;
    return this.unknown('read', a, size, 0, dbg);
  }
  write(off, a, v, size, dbg) {
    const no = (why = '') => this.unknown('write', a, size, v, dbg, why);
    if (dbg || size !== 4) return no();
    if (off in this.words) {
      const was = this.run;
      if (off === CA53.reset && (v & RELEASE) === RELEASE && !((this.on >> DOMAIN) & 1)) return no('the A53 out of reset with its domain off');
      this.words[off] = v;
      if (this.run && !was) this.starts += 1;
      return;
    }
    // the drivers set their one bit in what the word reads, so a bit that is new is the request
    if (off === CA53.ask) {
      if (v > 0xff || (v & this.ask) !== this.ask) return no('not one more request bit');
      const on = v & ~this.ask & DOMAINS, down = (v & ~this.ask) >>> 4 & DOMAINS;
      if (down) this.offs += 1;
      this.asked |= on; this.on &= ~down; this.done &= ~down;
      this.ask = 0;                                  // served at once: no request stays pending (A-CA53PWR)
      return;
    }
    if (off === CA53.go) { if (v & ~(this.asked | this.on)) return no('a domain not asked on'); this.go = v & ~this.on; return; }
    if (off === CA53.par) {
      if (v & ~(this.go | this.on)) return no('a domain +0x40 was not told of');
      this.par = 0; this.on |= v; this.asked &= ~v; this.done |= v; this.go = 0;
      return;
    }
    if (off === CA53.done) { this.done &= ~v; return; }
    return no();
  }
}
