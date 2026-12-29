// The strobe's trigger unit at 0x9b800000 on E143, E146 and E147 (docs/hle-gaps/4.7.md 4.7.74): the X contact's timer and
// pulse generator, which closes the hot shoe's contact and the sync terminal's and plays the trains of a wireless
// commander. It is no charge controller. Addresses are E143's, D unless tagged; the driver is 0x501b3a61..0x501b4497, its
// one caller the executor 0x501b04cc..0x501b1d57.
//   +0x000, +0x004  0 at the first open (0x501b3ad9, 0x501b3aed), 1 at the last close (0x501b3b6c, 0x501b3b7f)
//   +0x008  status, a write of 1 clears: bit 0 the train's end, bits 4 and 8 a light's (the handler 0x501b43a6)
//   +0x00c  the interrupt enable, the same bits; IRQ 10 (attached at 0x501b3a90)
//   +0x010  bits 0..2 the outputs (0x501b3f4e..0x501b3f85: the built-in tube, the shoe, the terminal, 0x501b0f8b;
//           E147, which has no sync terminal, never sets the last, its 0x501bdd71), bits 4..6 the start's source,
//           bit 12 one pulse, bits 16..17 the end's source
//   +0x014, +0x0a0, +0x0a4  the pulse's width by output, 1..32767 ticks (0x501b3f86, 0x501b3fe3, 0x501b3ffa)
//   +0x018, +0x01c, +0x020  delays, at most 0x3ffff ticks; the executor writes 0 to the first alone (0x501b0d26, 0x501b0da6)
//   +0x024  the X contact's enable, 1 at the start of STB_SEQ (0x501b4388); +0x028 bit 0 an input (0x501b4393), bits from 4
//   +0x02c  1: start now (0x501b42cf); +0x030 the armed sources, of the start and, with bit 12 clear, of the end:
//           0x10000 now, 1 the X contact, 0x10 and 0x100 (?), 0x1000 the counter (0x501b4209..0x501b42b6)
//   +0x034, +0x038, +0x03c  the counter: its form, rows, ticks (0x501b3ce4..0x501b3d3d)
//   +0x044, +0x048, +0x04c, +0x06c  the ports' routing (?)
//   +0x050  the train: bit 0 its start (0x501b431a), its pulses from bit 4 (at most 6, 0x501b0b67), a count from bit 8 (?);
//           bits 16..18 are kept (0x501b4087). +0x054..+0x068 a gap (13 bits) and a pulse's width (8 bits, from bit 16)
//   +0x070, +0x074..+0x098, +0x0a8  a pattern of ten lights: the firmware sets it off (0x501b0975 is the one store of its
//           enable, 0), so a start with it on is refused
// The driver reads most registers back to change a field of them, so all are storage. Any other offset, another width and a
// debugger's write are UNKNOWN (a bus error with a stderr line, as every unread unit of the lab's).
//
// The tick is two periods of clock 105 (0x501b4431: ticks = (rate / 1000 x t + 2000) / 4000, t in half microseconds), a
// train's eight (it is given us / 2 - 1, 0x501b10e3). The rate is the firmware's own reading of the clock block
// (0x5006334d; X: 12 MHz with the words the lab has).
//
// A-STBUNIT-1 (I). A light begins +0x01c after its start's source and ends +0x020 and the width after its end's, which for
// one pulse is the start's: the executor gives both delays the same value for a pulse (0x501b0ef9) and for a light from
// curtain to curtain (0x501b0d63), and the light's length to +0x020 alone for one of a given length (0x501b0d3a). Its
// end sets bit 4 for the outputs 1 and 2 and bit 8 for the terminal: the executor waits for two ends when the terminal
// goes with another (0x501b125a). A train ends after its gaps and pulses, and its start bit then reads 0.
//
// The sources. Now is the driver's own write. The others are edges of the shutter and of the sensor's rows, which nothing
// in the lab gives: an arm on one of them is refused by name, so that a light that would never come does not hang the
// camera silently, unless `edges` (a Set) says that somebody calls edge(). The counter needs row_ns too.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const STATUS = 0x008, ENABLE = 0x00C, FLASH = 0x010, WIDTHS = [0x014, 0x0A0, 0x0A4], DELAY0 = 0x018, START_DELAY = 0x01C, END_DELAY = 0x020;
const NOW = 0x02C, ARM = 0x030, ROWS = 0x038, TICKS = 0x03C, TRAIN = 0x050, PULSES = 0x054, PATTERN = 0x070;
const KEPT = 32, NS = 1e9;
export const STB_REGS = [0x000, 0x004, STATUS, ENABLE, FLASH, WIDTHS[0], DELAY0, START_DELAY, END_DELAY, 0x024, 0x028, NOW, ARM, 0x034, ROWS, TICKS,
  0x044, 0x048, 0x04C, TRAIN, ...[0, 1, 2, 3, 4, 5].map((k) => PULSES + 4 * k), 0x06C, ...Array.from({ length: 11 }, (_, k) => PATTERN + 4 * k), 0x0A0, 0x0A4, 0x0A8];
// the arm word's bits by the source, as +0x010's fields name them
export const SOURCE = { now: 0, x: 1, s2: 2, s3: 3, counter: 4 };
const ARM_BIT = [0x10000, 1, 0x10, 0x100, 0x1000], END_SOURCE = [SOURCE.x, SOURCE.now, SOURCE.counter];
const TRAIN_END = 1, LIGHT_END = 0x10, TERMINAL_END = 0x100, ENDS = TRAIN_END | LIGHT_END | TERMINAL_END, ONE_PULSE = 0x1000;

export class StbUnit {
  // cfg: the board's stb {base, size, irq, clock: {select, halve, divider, hz}}; readClock(address): a word of the clock
  // block, or null; sched: the machine's event scheduler (its time option), or null
  constructor(machine, clock, intc, cfg, readClock, sched = null) {
    this.m = machine; this.clock = clock; this.intc = intc; this.cfg = cfg; this.readClock = readClock; this.sched = sched;
    this.words = new Map(STB_REGS.map((o) => [o, 0]));
    this.due = new Map();             // the events to come: 'light', 'terminal', 'train' -> lab time, ns
    this.light = null;                // the light armed or on {source, end_source, outputs, one, start_ns}
    this.lights = [];                 // the last ones that have ended {t_ns, end_ns, outputs, source}, and trains {t_ns, end_ns, train: [[gap, width]..]}, in us
    this.lights_n = 0;                // all of them
    this.edges = null;                // the sources somebody gives with edge(), a Set of SOURCE's numbers, or null
    this.row_ns = null;               // the time of a sensor's row, for the counter
    addRegion({ base: cfg.base, size: cfg.size, kind: K_MMIO, name: 'om1.stb-unit', dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    intc.drive(cfg.irq);
    if (sched === null) clock.add({ next: () => Math.min(Infinity, ...this.due.values()), fire: (at) => { for (const [k, t] of [...this.due]) if (t === at) this.onEvent(k, at); } });
  }
  unknown(kind, off, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: om1.stb-unit UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  read(off, size, dbg) {
    if (size !== 4 || !this.words.has(off)) return this.unknown('read', off, size, 0, dbg);
    return this.words.get(off);
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || !this.words.has(off)) return this.unknown('write', off, size, value, dbg);
    const was = this.words.get(off), refuse = (why) => { this.words.set(off, was); return this.unknown(`write (${why})`, off, size, value, dbg); };
    if (off === STATUS) { this.words.set(off, was & ~value); this.update(); return undefined; }
    this.words.set(off, value);
    if (off === ENABLE) this.update();
    if (off === ARM) return value === 0 ? this.stop() : this.arm(refuse);
    if (off === NOW && value & 1) return this.start(SOURCE.now, refuse);
    if (off === TRAIN && value & ~was & 1) return this.train(refuse);
    return undefined;
  }
  update() { this.intc.setLine(this.cfg.irq, (this.words.get(STATUS) & this.words.get(ENABLE) & ENDS) !== 0); }
  // the rate of clock 105, Hz (0x5006334d), or null with a source or a word that is not known here
  hz() {
    const { select, halve, divider, hz } = this.cfg.clock, [s, h, d] = [select, halve, divider].map((a) => this.readClock(a));
    return s !== 0 || h === null || d === null ? null : hz / (h === 0 ? 2 : 1) / (2 * (d + 1));
  }
  at(key, t) {
    this.due.set(key, t);
    if (this.sched !== null) this.sched.at(t, this, key);
  }
  drop(...keys) { for (const k of keys) { this.due.delete(k); this.sched?.cancel(this, k); } }
  // the driver's stop (0x501b4342): what was armed or on is over, without an end
  stop() { this.light = null; this.drop('light', 'terminal'); }
  // +0x030, written once for the start and once more, with bit 12 of +0x010 clear, for the end
  arm(refuse) {
    const f = this.words.get(FLASH), armed = this.words.get(ARM), source = f >>> 4 & 7, one = (f & ONE_PULSE) !== 0, end_source = one ? source : END_SOURCE[f >>> 16 & 3];
    if (source > 4 || end_source === undefined) return refuse(`a light from the source ${source} to ${f >>> 16 & 3}`);
    const want = ARM_BIT[source] | (one ? 0 : ARM_BIT[end_source]);
    if (armed & ~want) return refuse(`armed for ${hex8(armed)}, the set-up ${hex8(f)} names ${hex8(want)}`);
    for (const s of [source, end_source]) {
      if (s !== SOURCE.now && !this.edges?.has(s)) return refuse(`armed on the source ${s} (${Object.keys(SOURCE)[s]}): nothing in the lab gives its edge`);
      if (s === SOURCE.counter && this.row_ns === null) return refuse('armed on the counter: the sensor\'s row time is not known');
    }
    if (this.light?.start_ns == null) this.light = { source, end_source, outputs: f & 7, one, start_ns: null };
    return undefined;
  }
  // an edge of a source: the caller's, for an armed light
  edge(source) {
    const L = this.light;
    if (!L) return;
    if (L.start_ns === null) { if (L.source === source) this.start(source, (why) => { throw new Error(`stbunit: ${why}`); }); } else if (!L.one && L.end_source === source) this.end(source);
  }
  // the time from a source's edge to its effect besides the delays: the counter's rows and ticks
  after(source) { return source === SOURCE.counter ? this.words.get(ROWS) * this.row_ns + this.ns(this.words.get(TICKS)) : 0; }
  ns(ticks) { return ticks * 2 * NS / this.hz(); }
  start(source, refuse) {
    const L = this.light, w = (o) => this.words.get(o);
    if (!L || L.start_ns !== null) return refuse('a start with nothing armed');
    if (L.source !== source) return refuse(`a start now of a light armed on the source ${L.source}`);
    if (this.hz() === null) return refuse('clock 105\'s source is not known');
    if (w(PATTERN) & 1 || w(DELAY0) !== 0) return refuse(`a start with a word not seen: the pattern ${w(PATTERN)}, the first delay ${w(DELAY0)}`);
    if (L.outputs === 0) return refuse('a start with no output');
    const t = this.clock.t + this.after(source);
    L.start_ns = Math.round(t + this.ns(w(START_DELAY)));
    if (L.one) this.end(source, t);
    return undefined;
  }
  end(source, from = this.clock.t + this.after(source)) {
    const { outputs } = this.light, w = (o) => this.words.get(o), at = (width) => Math.max(this.light.start_ns, Math.round(from + this.ns(w(END_DELAY) + width)));
    if (outputs & 3) this.at('light', at(Math.max(...[0, 1].filter((k) => outputs >>> k & 1).map((k) => w(WIDTHS[k])))));
    if (outputs & 4) this.at('terminal', at(w(WIDTHS[2])));
  }
  // +0x050 bit 0: a train of pulses
  train(refuse) {
    const n = this.words.get(TRAIN) >>> 4 & 0xF, hz = this.hz();
    if (n < 1 || n > 6 || hz === null) return refuse(`a train of ${n} pulses`);
    const us = 8 * 1e6 / hz, all = Array.from({ length: n }, (_, k) => { const v = this.words.get(PULSES + 4 * k); return [(v & 0x1FFF) + 1, (v >>> 16 & 0xFF) + 1].map((x) => x * us); });
    this.pulses = { t_ns: this.clock.t, train: all };
    this.at('train', Math.round(this.clock.t + 1e3 * all.flat().reduce((a, b) => a + b, 0)));
    return undefined;
  }
  onEvent(key, at) {
    this.due.delete(key);
    const log = (x) => { this.lights = [...this.lights.slice(1 - KEPT), x]; this.lights_n += 1; };
    if (key === 'train') { log({ ...this.pulses, end_ns: at }); this.words.set(TRAIN, this.words.get(TRAIN) & ~1); }
    else {
      const L = this.light;
      log({ t_ns: L.start_ns, end_ns: at, outputs: L.outputs & (key === 'light' ? 3 : 4), source: L.source });
      if (!this.due.has('light') && !this.due.has('terminal')) this.light = null;
    }
    this.words.set(STATUS, (this.words.get(STATUS) | { train: TRAIN_END, light: LIGHT_END, terminal: TERMINAL_END }[key]) >>> 0);
    this.update();
  }
  // the registers written so far and the lights, for a session's status
  status() { return { words: Object.fromEntries([...this.words].filter(([, v]) => v).map(([o, v]) => [hex8(o), hex8(v)])), light: this.light, lights: this.lights_n }; }
}
