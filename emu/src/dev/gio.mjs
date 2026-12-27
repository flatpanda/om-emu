// The MN's GIO input pins of UI_IN's group-1 keys (board gio_keys; docs/hle-gaps/4.7.md 4.7.21, 4.7.26): the pins the
// key init 0x5014d62e reads and arms through the GIO driver's class-0 functions (E143's and E146's eight, E147's
// thirteen), each an input whose level the lab sets (src/lab/play.mjs H-GIOKEYS) and whose interrupt the firmware arms.
//
// The pin words (D: the driver's pin read 0x50002a35 and its pin table (0x60025ff8)[pin]; the handler registration
// 0x5005229f): +0 reads the level in bit 4; +4 (the configuration) and +8 (the word the registration writes, bit 0 of
// its record's +4) are storage, reset 0 (I: the GIO init's pin set-up, which would write them, does not run). A store
// to +0 is UNKNOWN (the pins are inputs; nothing in the key path writes one), but on a pin given config0: the touch
// INT on a board without key pins (src/machine.mjs), for the E118 family's pin set-up, which runs natively at the
// start (H-DRVINIT: E122 0x50001be9 writes +0 and +4 of each pin from a table by the board byte, D); there +0 keeps
// the bits stored but bit 4, which reads the level (I: what the other bits do is ?).
//
// The interrupts (D: each pin's record 0x600268f4 + 32 x slot, the slot from (0x60026788)[pin]: +4 dedicated (1) or
// a group's (0), +8 the IRQ, +16 the status word, +20 the enable word, +24 the type-0 bit, +28 the type-1 bit; the
// enable 0x500523ae, the disable 0x50052462): as the sub-CPU link's pin 102 (src/dev/linkpins.mjs), by A-LINKPINS-1
// (I): type 0 is the pin's high level and type 1 its low level, a status bit is set while its level holds and a write
// clears the bits it names only where their level no longer holds; the IRQ is high while status & enable is not 0.
// The key init arms the type of the level the pin is not at (its table's entry for the read level gives the type
// through 0x60224904, D), so an armed pin's IRQ rises at its next change. On a group slot the words also hold the
// group's other pins' bits: a modelled pin's are its own, the unmodelled pins' are storage (I: nothing sets them).
// Modelled pins of one group share its words and IRQ (one region each, the IRQ high while any pin's status & enable
// bit is set). Of UI_IN's pins none shares a group with another: 49, 108 and 164 (E147: 49 and 108) are each the only
// key pin of theirs; the touch panel controller's INT, pin 110 (board tp_int, which the machine adds to these pins
// at level 1, src/lab/play.mjs A-TPINT; docs/hle-gaps/4.4.md 4.4.6), shares pin 108's group, IRQ 132. On the E144
// and E118 families, which give no key pins, the device holds the INT's pin alone (4.4.7: E144's pin 120 on a
// dedicated slot, IRQ 69; E118's and E120's pin 30 in a group, IRQ 35); on E129, E132 and E145 the compass's data-ready
// pin 103 alone (board compass_int, a group, IRQ 44; src/lab/tgsensors.mjs).
// Any other offset, width or alignment, a status or enable bit outside the pin's two on a dedicated slot, and a
// debugger write are UNKNOWN (bus error, printed for a CPU access).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const PIN_WORDS = 12;            // +0 level, +4 configuration, +8 the handler registration's word

export class GioKeyPins {
  // cfg: the board's gio_keys {pins: [{pin, word, status, enable, bits: [type 0, type 1], irq, shared, level,
  // config0}]} (level: the pin's level at reset, 0 when not given; the machine adds the touch INT, pin 110, at 1;
  // config0: +0 takes stores, above; unlogged: its level changes are not kept in log). Pins whose records name the same
  // status word are one group: one status and one enable word, one IRQ, each pin's bits its own in them (the group handler 0x500525ee's slots, D). A group's pins
  // must agree on its enable word and IRQ and be group (shared) pins with bits no other pin of it has; a dedicated pin
  // is a group of its own; two groups on one IRQ or one enable word are not modelled (each refused at construction)
  constructor(machine, intc, cfg) {
    this.m = machine;
    this.intc = intc;
    this.pins = cfg.pins.map((p) => ({ ...p, bits: [...p.bits], shared: !!p.shared }));
    this.byPin = new Map(this.pins.map((p, i) => [p.pin, i]));
    if (this.byPin.size !== this.pins.length) throw new Error(`gio-key-pins: a pin is given twice (${this.pins.map((p) => p.pin).join(', ')})`);
    // the groups, in the order of their first pins: {status, enable, irq, pins: [pin index], bits: the pins' bits}
    this.groups = [];
    this.groupOf = new Int32Array(this.pins.length);
    const byStatus = new Map();
    this.pins.forEach((p, i) => {
      let g = byStatus.get(p.status);
      if (g === undefined) {
        g = this.groups.length;
        byStatus.set(p.status, g);
        this.groups.push({ status: p.status, enable: p.enable, irq: p.irq, pins: [], bits: 0 });
      }
      const G = this.groups[g], mine = (p.bits[0] | p.bits[1]) >>> 0, at = `gio-key-pins: pin ${p.pin} in the group of status ${hex8(p.status)}`;
      if (G.pins.length) {
        if (p.enable !== G.enable || p.irq !== G.irq) throw new Error(`${at}: enable ${hex8(p.enable)} IRQ ${p.irq}, the group's ${hex8(G.enable)} IRQ ${G.irq}`);
        if (!p.shared || !this.pins[G.pins[0]].shared) throw new Error(`${at}: a dedicated slot shared with pin ${this.pins[G.pins[0]].pin}`);
        if (G.bits & mine) throw new Error(`${at}: its bits ${hex8(mine)} overlap the group's ${hex8(G.bits)}`);
      }
      if (!mine || (p.bits[0] & p.bits[1])) throw new Error(`gio-key-pins: pin ${p.pin}'s bits ${p.bits.map(hex8).join(', ')}`);
      G.pins.push(i);
      G.bits = (G.bits | mine) >>> 0;
      this.groupOf[i] = g;
    });
    for (const [what, key] of [['IRQ', 'irq'], ['enable word', 'enable']]) {
      const seen = new Map();
      for (const G of this.groups) {
        const other = seen.get(G[key]);
        if (other) throw new Error(`gio-key-pins: the groups of status ${hex8(other.status)} and ${hex8(G.status)} share ${what} ${key === 'irq' ? G.irq : hex8(G.enable)} (not modelled)`);
        seen.set(G[key], G);
      }
    }
    const n = this.pins.length;
    this.level = Uint8Array.from(this.pins, (p) => (p.level ? 1 : 0));   // a pin's level at reset: its cfg's level, else 0
    this.words = new Uint32Array(2 * n);          // +4, +8 of each pin
    this.config0 = new Uint32Array(n);            // +0's stored bits on a pin given config0
    this.status = new Uint32Array(this.groups.length);   // each group's status and enable word (groupOf[pin index])
    this.enable = new Uint32Array(this.groups.length);
    this.log = [];                                // [pin, level] of every level change the lab makes, in order
    this.pins.forEach((p, i) => {
      addRegion({ base: p.word, size: PIN_WORDS, kind: K_MMIO, name: `om1.gio-key-pin-${p.pin}`,
        dev: { read: (a, w, dbg) => this.wordRead(i, a - p.word, w, dbg), write: (a, v, w, dbg) => this.wordWrite(i, a - p.word, v, w, dbg) } });
    });
    this.groups.forEach((G, g) => {
      G.name = `om1.gio-key-pin${G.pins.length > 1 ? 's' : ''}-${G.pins.map((i) => this.pins[i].pin).join('-')}`;
      for (const word of ['status', 'enable']) {
        addRegion({ base: G[word], size: 4, kind: K_MMIO, name: `${G.name}-${word}`,
          dev: { read: (a, w, dbg) => this.irqRead(g, word, w, dbg), write: (a, v, w, dbg) => this.irqWrite(g, word, v, w, dbg) } });
      }
      intc.drive(G.irq);
      this.hold(g);
    });
  }
  unknown(what, kind, a, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: ${what} UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  has(pin) { return this.byPin.has(pin); }
  // the lab sets a pin's level (H-GIOKEYS)
  setLevel(pin, level) {
    const i = this.byPin.get(pin);
    if (i === undefined) throw new Error(`gio-key-pins: pin ${pin} is not modelled (board gio_keys: ${this.pins.map((p) => p.pin).join(', ')})`);
    const v = level ? 1 : 0;
    if (v === this.level[i]) return;
    this.level[i] = v;
    if (!this.pins[i].unlogged) this.log.push([pin, v]);
    this.hold(this.groupOf[i]);
  }
  getLevel(pin) { return this.level[this.byPin.get(pin)]; }
  // pin i's bits of its group's status and enable words: armed (an enable bit of its set) and pending (status & enable)
  pinBits(i) { return (this.pins[i].bits[0] | this.pins[i].bits[1]) >>> 0; }
  pinStatus(i) { return (this.status[this.groupOf[i]] & this.pinBits(i)) >>> 0; }
  pinEnable(i) { return (this.enable[this.groupOf[i]] & this.pinBits(i)) >>> 0; }
  pinArmed(i) { return this.pinEnable(i) !== 0; }
  pinPending(i) { return (this.pinStatus(i) & this.pinEnable(i)) !== 0; }
  // the status bit pin i's level holds set (A-LINKPINS-1)
  held(i) { return this.pins[i].bits[this.level[i] ? 0 : 1]; }
  // group g's status bits its pins' levels hold set, and its IRQ
  hold(g) {
    const G = this.groups[g];
    let s = this.status[g];
    for (const i of G.pins) s |= this.held(i);
    this.status[g] = s >>> 0;
    this.intc.setLine(G.irq, (this.status[g] & this.enable[g]) !== 0);
  }
  wordRead(i, off, size, dbg) {
    const p = this.pins[i];
    if (size !== 4 || (off & 3)) return this.unknown(`om1.gio-key-pin-${p.pin}`, 'read', p.word + off, size, 0, dbg);
    if (off === 0) return (this.config0[i] & ~0x10 | this.level[i] << 4) >>> 0;
    return this.words[2 * i + (off >> 2) - 1];
  }
  wordWrite(i, off, value, size, dbg) {
    const p = this.pins[i];
    if (dbg || size !== 4 || (off & 3) || (off === 0 && !p.config0)) return this.unknown(`om1.gio-key-pin-${p.pin}`, 'write', p.word + off, size, value, dbg);
    if (off === 0) this.config0[i] = value >>> 0;
    else this.words[2 * i + (off >> 2) - 1] = value >>> 0;
  }
  irqRead(g, word, size, dbg) {
    const G = this.groups[g];
    if (size !== 4) return this.unknown(`${G.name}-${word}`, 'read', G[word], size, 0, dbg);
    return word === 'status' ? this.status[g] : this.enable[g];
  }
  irqWrite(g, word, value, size, dbg) {
    const G = this.groups[g], bits = this.pins[G.pins[0]].shared ? 0xFFFFFFFF : G.bits;
    if (dbg || size !== 4 || (value & ~bits)) return this.unknown(`${G.name}-${word}`, 'write', G[word], size, value, dbg);
    if (word === 'status') this.status[g] = (this.status[g] & ~value) >>> 0;
    else this.enable[g] = value >>> 0;
    this.hold(g);
  }
}
