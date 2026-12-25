// The MN's six GIO pins of the body IS controller's link (board is_link; docs/hle-gaps/4.7.md 4.7.61), by the names the
// BC driver's printer gives them (E143 0x50143b50, D): miso (pin 166, the controller's data; at the boot its strap for
// the link's bit rate), mosi (167, the MN's data; during the reset an output that straps the controller's boot mode),
// ready (168, RDY), select (169, CS, the MN's output, active low), request (170, RQ) and reset (171, RST, the MN's
// output, active low). The far end is the controller (src/lab/ismcu.mjs), wired with connect(): it is told the outputs'
// levels and sets the inputs' here. Built by the machine with its isPins option on a board that gives is_link
// (src/machine.mjs); a sibling of src/dev/linkpins.mjs, whose words and interrupt rules these are.
//
// The pin words (D: the GIO driver's class-0 functions, src/dev/linkpins.mjs): +0 reads the pin's level in bit 4 and
// takes an output's level in bit 0, +4 is the configuration, whose bit 12 makes the pin an output (0x500520f4's
// 0x50052177: the request's word 0 bit 0 at bit 12), +8 the handler registration's word. The reset values are what the
// boot's GIO init 0x50002a59 writes from its default table (E143 0x60029194, 8 bytes a pin: the configuration, then
// +0; no board list names one of the six, D), which the lab does not run: CS 1, RST 0, mosi an input or the SIO's.
// - an output's level is its own +0 bit 0, read back in bits 0 and 4 (I, as linkpins.mjs; the driver reads CS back in
//   bit 4 before each transaction, 0x501448e3, D);
// - mosi's +0 bit 0 is kept while the pin is no output, and its level then is the SIO's: a CPU read of it is UNKNOWN;
// - a store to an input's +0 is UNKNOWN, as is a configuration that makes an input an output or an output an input.
//
// The six pins' interrupts are one group (D: slots 294..299, records with one status word, one enable word and IRQ 131):
// the status has a type-0 and a type-1 bit a pin, the IRQ is high while status & enable is not 0. A-LINKPINS-1 (I,
// linkpins.mjs): type 0 is the high level and type 1 the low one, a status bit is set while its level holds and a write
// clears the bits it names only where their level no longer holds. Any other offset, width or bit, and a debugger
// write, are UNKNOWN (bus error, printed for a CPU access).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const PIN_WORDS = 12, OUTPUT = 0x1000;       // +0 level, +4 configuration, +8 the handler registration's word
export const IS_PINS = ['miso', 'mosi', 'ready', 'select', 'request', 'reset'];
const INPUTS = new Set(['miso', 'ready', 'request']), OUTPUTS = new Set(['select', 'reset']);   // mosi: either

export class IsPins {
  // cfg: the board's is_link {pins: {name: {pin, word, bits: [type 0, type 1], config, level}}, status, enable, irq}
  constructor(machine, intc, cfg) {
    this.m = machine;
    this.intc = intc;
    this.cfg = cfg;
    this.bits = 0;
    this.level = {};                     // each pin's level (mosi: while it is an output)
    this.out = {};                       // +0 bit 0 as written, of select, reset and mosi
    this.words = {};                     // +4, +8
    this.status = 0;
    this.enable = 0;
    this.far = null;                     // the controller's side: {output(name, level)}, set by connect()
    this.log = [];                       // [name, level] of every level change, in order
    for (const name of IS_PINS) {
      const p = cfg.pins[name], mine = p.bits[0] | p.bits[1];
      if (!mine || (this.bits & mine) || (p.bits[0] & p.bits[1])) throw new Error(`is-pins: pin ${p.pin}'s bits ${p.bits.map(hex8).join(', ')}`);
      if (OUTPUTS.has(name) !== !!(p.config & OUTPUT)) throw new Error(`is-pins: pin ${p.pin} (${name}) has the configuration ${hex8(p.config)}`);
      this.bits |= mine;
      this.level[name] = this.out[name] = p.level;
      this.words[name] = [p.config >>> 0, 0];
      addRegion({ base: p.word, size: PIN_WORDS, kind: K_MMIO, name: `om1.is-pin-${name}`,
        dev: { read: (a, w, dbg) => this.wordRead(name, a - p.word, w, dbg), write: (a, v, w, dbg) => this.wordWrite(name, a - p.word, v, w, dbg) } });
    }
    for (const word of ['status', 'enable']) {
      addRegion({ base: cfg[word], size: 4, kind: K_MMIO, name: `om1.is-pins-${word}`,
        dev: { read: (a, w, dbg) => this.irqRead(word, w, dbg), write: (a, v, w, dbg) => this.irqWrite(word, v, w, dbg) } });
    }
    intc.drive(cfg.irq);
    this.hold();
  }
  // far: {output(name, level)}, told every change of an output's level
  connect(far) { this.far = far; }
  unknown(what, kind, a, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: ${what} UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  isOutput(name) { return !!(this.words[name][0] & OUTPUT); }
  // the status bits the pins' levels hold set (A-LINKPINS-1), and the group's IRQ
  hold() {
    let s = this.status;
    for (const name of IS_PINS) if (name !== 'mosi' || this.isOutput(name)) s |= this.cfg.pins[name].bits[this.level[name] ? 0 : 1];
    this.status = s >>> 0;
    this.intc.setLine(this.cfg.irq, (this.status & this.enable) !== 0);
  }
  // the controller sets an input's level
  setInput(name, level) {
    if (!INPUTS.has(name)) throw new Error(`is-pins: ${name} is no input of the MN`);
    this._level(name, level ? 1 : 0);
  }
  _level(name, v) {
    if (v === this.level[name]) return;
    this.level[name] = v;
    this.log.push([name, v]);
    this.hold();
    if (!INPUTS.has(name) && this.far) this.far.output(name, v);
  }
  wordRead(name, off, size, dbg) {
    const at = this.cfg.pins[name].word + off;
    if (size !== 4 || (off & 3)) return this.unknown(`om1.is-pin-${name}`, 'read', at, size, 0, dbg);
    if (off !== 0) return this.words[name][(off >> 2) - 1];
    if (INPUTS.has(name)) return this.level[name] << 4;
    if (!this.isOutput(name) && !dbg) return this.unknown(`om1.is-pin-${name}`, 'read', at, size, 0, dbg);
    return this.out[name] | this.out[name] << 4;
  }
  wordWrite(name, off, value, size, dbg) {
    const at = this.cfg.pins[name].word + off, bad = () => this.unknown(`om1.is-pin-${name}`, 'write', at, size, value, dbg);
    if (dbg || size !== 4 || (off & 3)) return bad();
    if (off === 4) {
      const output = !!(value & OUTPUT);
      if (output ? INPUTS.has(name) : OUTPUTS.has(name)) return bad();
      this.words[name][0] = value >>> 0;
      if (output) this._level(name, this.out[name]);
      this.hold();
      return;
    }
    if (off === 8) { this.words[name][1] = value >>> 0; return; }
    if (INPUTS.has(name) || (value & ~1)) return bad();
    this.out[name] = value;
    if (this.isOutput(name)) this._level(name, value);
  }
  irqRead(word, size, dbg) {
    if (size !== 4) return this.unknown(`om1.is-pins-${word}`, 'read', this.cfg[word], size, 0, dbg);
    return word === 'status' ? this.status : this.enable;
  }
  irqWrite(word, value, size, dbg) {
    if (dbg || size !== 4 || (value & ~this.bits)) return this.unknown(`om1.is-pins-${word}`, 'write', this.cfg[word], size, value, dbg);
    if (word === 'status') this.status = (this.status & ~value) >>> 0;
    else this.enable = value >>> 0;
    this.hold();
  }
}
