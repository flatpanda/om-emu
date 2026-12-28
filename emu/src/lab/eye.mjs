// The eye sensor's driver, natively from its pin (H-EYESTART, H-EYEPIN, S-EYECHIP; E143, E146; docs/hle-gaps/4.7.md
// 4.7.70, which gives E143's addresses for what is read here). D unless tagged:
// - The boot's module init (1_f of 4.6.5's table, called at 0x50024a8e; 0x50050db0) clears the driver's words, sets GIO
//   pin 112 up for its handler (0x500514be), starts the driver's task (act_tsk of the id word 0x60042da8, entry
//   0x50050d1e), configures the sensor's chip (0x50051538: 1 ms, then 0x5005073f and the 13 registers of 0x500508a3)
//   and sends the task its start message {8, the task, 0xfe}.
// - The start message's handler (0x50050fa5) waits 20 ms, enables the chip (0x500509a5: 0x80 = 0, 0x83 = 2, 0x87 = 24,
//   0x80 = 0xa0), reads the pin (0x5000297f(112)): 0 is an eye at the finder, the state 2, and 1 none, the state 1;
//   it arms the pin for the other level, enables it and starts a 1 s timer (0x500516eb).
// - The pin's callback (0x5005173a for the low level, 0x5005178a for the high one) turns the pin's interrupt off and
//   posts the task the change; the task's handler (0x50050ff7, 0x50051010) stores the state in the eye word
//   (0x5005159f: 0xa32c1f44), publishes EV_EYESENSOR_STATUS 0x02022301 with it, and arms the pin for the level it is
//   not at. The timer's event (0x50051258) reads the chip's enable register and configures the chip again where it is
//   not 0xa0.
// - The chip is on PER_SIO's channel 7 at the 7-bit address 0x39 (the write's address byte 0x72, 0x50050a12; the
//   read's 0x73, 0x50050aea), its registers 0x80..0x91 (the wrap at 0x50050a9d), one after the other in a write of
//   several bytes. Its proximity comparison drives the pin (I: the thresholds 0x88..0x8b the init writes).
// S-EYECHIP is that chip: every register keeps what is written to it and reads so; a register read before it is
// written, a register outside 0x80..0x91 or another address stops the session. The proximity it would measure is
// H-EYEPIN's: the eye and LV inputs set the pin's level and lab time runs until the eye word follows, all of the way from
// the interrupt to the event native. The mutant no-eyedriver leaves the driver unstarted: H-EYESTATE's setter, the path before.
// - Nine other bodies' driver polls (EyePoll below; 4.7.72; E147's addresses, D). The module init (0x50052632) makes
//   the driver's flag and semaphore and, on E147, starts its task; the boot starts it on the others (I). The task
//   (0x500526f1) writes the chip's registers (0x50052185: the 11 pairs of 0x60123dfc), puts two thresholds, property
//   65234's words (0x5005209a; on E125 and E130 the build's own), into the chip's pairs, and then waits 10 ms and reads
//   its pin, again and again. At the level 0 the handler (0x50052948) reads the chip's count (registers 0x44 and 0x45)
//   and compares it: above the first word the state is 2, under the second 1, between them it stays (0x500521c8). A
//   change goes to the eye word and EV_EYESENSOR_STATUS as above (0x50052a22), the two thresholds the state needs go to
//   the chip (0x50052210: {first, 0} at 1, {0xfff, second} at 2) and its interrupt is reset (0x500521a8). E147 also
//   reads the mode register back each second (0x50052be3) and sets the chip up again where it is not 0x42.
import { BOARD, boardKnows } from '../fw/board.mjs';
import { eyeDriver, eyePoll } from '../fw/facts-eye.mjs';
import { SIO_E143 } from '../fw/facts-const.mjs';
import { fact } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { STUB } from './display.mjs';
import { FirmwareError, runtime } from './hle.mjs';
import * as K from './kernel.mjs';
import { SioBus } from './sio.mjs';
import { allowIndexPage, allowPage, indexPages } from './shoe.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export class EyeError extends FirmwareError {}

export const EYE_CHANNEL = 7, EYE_ADDRESS = 0x39;
const FIRST = 0x80, LAST = 0x91, WAITING = 0x4, DORMANT = 0x10, LIMIT = 4000000;
const AWAY = 1, SLICE_NS = 250e3, START_NS = 200e6, FOLLOW_NS = 100e6;   // (the start's handler alone waits 20 ms)
const TASK_SPAN = 0x100;                  // the poll's bytes after its task's entry, at most
const RUN_LIMIT = 2000000;                // the kernel steps a wait may take

export class EyeChip {
  constructor() {
    this.label = 'S-EYECHIP'; this.address = EYE_ADDRESS; this.unlogged = true;   // (the timer: a read a second)
    this.regs = new Map(); this.at = null; this.writes = 0; this.reads = 0;
  }
  write(addr, data) {
    if (addr !== this.address) throw new EyeError(`S-EYECHIP: a write to the address 0x${addr.toString(16)}`);
    if (!data.length) throw new EyeError('S-EYECHIP: a write with no register');
    this.at = data[0];
    data.subarray(1).forEach((v, i) => this.regs.set(this.reg(data[0] + i), v));
    if (data.length > 1) this.writes += 1;
  }
  read(addr, count) {
    if (addr !== this.address) throw new EyeError(`S-EYECHIP: a read at the address 0x${addr.toString(16)}`);
    if (this.at === null) throw new EyeError('S-EYECHIP: a read with no register written before it');
    const at = this.at;
    this.at = null; this.reads += 1;
    return Array.from({ length: count }, (_, i) => {
      const r = this.reg(at + i);
      if (!this.regs.has(r)) throw new EyeError(`S-EYECHIP: the register 0x${r.toString(16)} read before it was written: what the chip measures is not modelled`);
      return this.regs.get(r);
    });
  }
  reg(r) {
    if (r < FIRST || r > LAST) throw new EyeError(`S-EYECHIP: the register 0x${r.toString(16)}, not one of 0x${FIRST.toString(16)}..0x${LAST.toString(16)}`);
    return r;
  }
  status() { return { writes: this.writes, reads: this.reads, regs: Object.fromEntries([...this.regs].sort(([a], [b]) => a - b).map(([r, v]) => [`0x${r.toString(16)}`, v])) }; }
}

// The driver's facts where the board gives its pin and the machine models it, else null
export function eyeFact(image) {
  const f = boardKnows('eye_int') ? ruleOf(image, 'eyeDriver', () => eyeDriver(image)) : null;
  if (f && f.pin !== BOARD.eye_int.pin) throw new EyeError(`H-EYESTART: the driver's pin is ${f.pin}, the board's ${BOARD.eye_int.pin} (src/fw/board.mjs eye_int)`);
  return f;
}

export class EyeSensor {
  // word: the eye word; states: {evf, tft}, its two values
  constructor(session, fact, word, states) {
    this.s = session; this.lab = session.lab; this.f = fact; this.word = word; this.states = states;
    this.gio = this.lab.sim.m.devices.gio_keys; this.chip = new EyeChip(); this.changes = [];
  }
  state() { return this.lab.sim.read(this.word, 1)[0]; }
  pin_level() { return this.gio.getLevel(this.f.pin); }
  fail(what) { throw new EyeError(`H-EYESTART: ${what}`); }
  // lab time in small slices until done(), as H-GIOKEYS' inputs wait (play.mjs gio_push)
  until(done, ns, what) {
    const lab = this.lab, t0 = lab.lab_time();
    while (!done()) {
      if (lab.lab_time() - t0 >= ns) throw new EyeError(`${what} ${ns / 1e6} ms after it: the eye word is ${this.state()}, pin ${this.f.pin} at ${this.pin_level()}`);
      lab.lt.elapse_until(lab.lab_time() + SLICE_NS, () => lab.lab_time(), (t) => lab.run_to_event(t), RUN_LIMIT);
    }
    return lab.lab_time() - t0;
  }
  bring_up() {
    const { s, lab, f, gio } = this, sim = lab.sim;
    if (!gio?.has(f.pin)) this.fail(`the machine has no GIO pin ${f.pin} (eyeInt)`);
    if (!s.sio_map) this.fail('PER_SIO\'s channel map is not set (H-SIOMAP)');
    const w = sim.read(f.id, 2), tid = w[0] | w[1] << 8, entry = new Map(lab.nk.tasks()).get(tid)?.[0];
    if (entry === undefined || lab.nk.state(tid) !== DORMANT) this.fail(`the driver's task ${tid} (the id word ${h8(f.id)}) is no dormant static task`);
    if (s.sio) s.sio.attach(EYE_CHANNEL, this.chip);
    else {
      s.sio = new SioBus(lab, [{ channel: EYE_CHANNEL, device: this.chip }]);
      s.sio.bring_up(true);
    }
    this.page = h8(allowIndexPage(sim, s.sio.indices[EYE_CHANNEL], (what) => new EyeError(`H-EYESTART: ${what}`)));
    const e0 = lab.kernel.errors.length, t0 = lab.lab_time(), want = gio.getLevel(f.pin) === AWAY ? this.states.tft : this.states.evf;
    lab.lt.allow.add(entry);
    lab.step(`H-EYESTART the eye sensor's init ${h8(f.init)}`, () => lab.call(f.init, null, null, null, LIMIT));
    s.settle('H-EYESTART');
    const i = gio.byPin.get(f.pin);
    this.until(() => this.state() !== 0 && lab.nk.state(tid) === WAITING, START_NS, 'H-EYESTART: the driver did not take its start message');
    s.settle('H-EYESTART');
    const errlog = lab.kernel.errors.slice(e0).map(([c, , , at]) => `${h8(c)} from ${at}`), regs = this.chip.status().regs;
    if (this.state() !== want || !gio.pinArmed(i) || gio.pinPending(i) || errlog.length || regs['0x80'] !== 0xa0) {
      this.fail(`after the init: the eye word ${this.state()} (want ${want}), pin ${f.pin} enable ${h8(gio.pinEnable(i))} status ${h8(gio.pinStatus(i))}, the chip ${JSON.stringify(regs)}, errlog ${errlog.join('; ') || 'none'}`);
    }
    this.tid = tid; this.entry = h8(entry); this.start_ns = lab.lab_time() - t0;
  }
  // H-EYEPIN: the eye at the finder (states.evf) or away (states.tft) as the chip's output pin gives it; lab time runs
  // until the driver has stored the state. Returns the eye word
  set(state) {
    const level = state === this.states.evf ? 1 - AWAY : AWAY;
    if (this.state() === state && this.gio.getLevel(this.f.pin) === level) return state;
    this.gio.setLevel(this.f.pin, level);
    this.changes.push([state, this.until(() => this.state() === state, FOLLOW_NS, `H-EYEPIN: the driver did not take the pin's change to ${level}`)]);
    return this.state();
  }
  status() { return { pin: this.f.pin, level: this.gio.getLevel(this.f.pin), state: this.state(), task: this.tid, entry: this.entry, start_ms: Math.round(this.start_ns / 1e5) / 10, changes: this.changes.slice(-8), chip: this.chip.status() }; }
}

// S-EYEPROX: the polling bodies' chip at the 7-bit address 0x38, by what its driver writes and reads (D). Its registers
// and addresses are those of ROHM's RPR-0521, whose data sheet gives their meaning (I): 0x40 the system control (bit 7
// a software reset, bit 6 the interrupt's), 0x41 the mode (bit 6 the proximity measurement), 0x44 and 0x45 its 12-bit
// count, 0x4a the interrupt (bit 0 from the proximity, bits 5 and 4 at 2: outside the two thresholds; bit 2 at 0: held
// until its reset), 0x4b and 0x4c the high threshold, 0x4d and 0x4e the low one. A count above the high threshold or
// under the low one pulls the output low; the interrupt's reset lets it go, and the next measurement pulls it low again
// where the count is still outside (here at once; the chip measures every 40 ms, 0x41 = 0x42). What it measures is the
// eye input's: the count is 0 with nobody at the finder and the full scale 0xfff with the eye there (I: a real count
// lies between, and the driver compares it alone). A register it does not know, or read before it is written, another
// interrupt mode and another address stop the session
export const PROX_ADDRESS = 0x38;
const PROX = { SYSTEM: 0x40, MODE: 0x41, DATA: 0x44, INT: 0x4a, HIGH: 0x4b, LOW: 0x4d, LAST: 0x54 }, FULL_SCALE = 0xfff;
export class ProxChip {
  // line(level): the output, 1 at rest and 0 while the interrupt holds
  constructor(line, near = false) {
    this.label = 'S-EYEPROX'; this.address = PROX_ADDRESS; this.unlogged = true;
    this.line = line; this.count = near ? FULL_SCALE : 0; this.at = null; this.writes = 0; this.reads = 0;
    this.reset();
  }
  reset() { this.regs = new Map([[PROX.MODE, 0], [PROX.INT, 0], [PROX.HIGH, 0xff], [PROX.HIGH + 1, 0x0f], [PROX.LOW, 0], [PROX.LOW + 1, 0]]); this.low = false; }
  threshold(r) { return this.regs.get(r) | (this.regs.get(r + 1) & 0x0f) << 8; }
  measure() {
    const int = this.regs.get(PROX.INT);
    if ((this.regs.get(PROX.MODE) & 0x40) && (int & 1)) {
      if ((int & 0x36) !== 0x20) throw new EyeError(`S-EYEPROX: the interrupt register 0x${int.toString(16)}: only the held one outside both thresholds is modelled`);
      if (this.count > this.threshold(PROX.HIGH) || this.count < this.threshold(PROX.LOW)) this.low = true;
    }
    this.line(this.low ? 0 : 1);
  }
  set_near(near) { this.count = near ? FULL_SCALE : 0; this.measure(); }
  reg(r) {
    if (r < PROX.SYSTEM || r > PROX.LAST) throw new EyeError(`S-EYEPROX: the register 0x${r.toString(16)}, not one of 0x40..0x54`);
    return r;
  }
  write(addr, data) {
    if (addr !== this.address) throw new EyeError(`S-EYEPROX: a write to the address 0x${addr.toString(16)}`);
    if (!data.length) throw new EyeError('S-EYEPROX: a write with no register');
    this.at = data[0];
    if (data.length === 1) return;
    data.subarray(1).forEach((v, i) => {
      const r = this.reg(data[0] + i);
      if (r >= PROX.DATA && r < PROX.INT) throw new EyeError(`S-EYEPROX: a write to the measurement's register 0x${r.toString(16)}`);
      if (r !== PROX.SYSTEM) { this.regs.set(r, v); return; }
      if (v & 0x80) this.reset();
      if (v & 0x40) this.low = false;
    });
    this.writes += 1;
    this.measure();
  }
  read(addr, count) {
    if (addr !== this.address) throw new EyeError(`S-EYEPROX: a read at the address 0x${addr.toString(16)}`);
    if (this.at === null) throw new EyeError('S-EYEPROX: a read with no register written before it');
    const at = this.at;
    this.at = null; this.reads += 1;
    return Array.from({ length: count }, (_, i) => {
      const r = this.reg(at + i);
      if (r === PROX.DATA) return this.count & 0xff;
      if (r === PROX.DATA + 1) return this.count >> 8;
      if (!this.regs.has(r)) throw new EyeError(`S-EYEPROX: the register 0x${r.toString(16)} read before it was written: not modelled`);
      return this.regs.get(r);
    });
  }
  status() { return { writes: this.writes, reads: this.reads, count: this.count, low: this.low, high_threshold: this.threshold(PROX.HIGH), low_threshold: this.threshold(PROX.LOW), regs: Object.fromEntries([...this.regs].sort(([a], [b]) => a - b).map(([r, v]) => [`0x${r.toString(16)}`, v])) }; }
}

export const eyePollFact = (image) => ruleOf(image, 'eyePoll', () => eyePoll(image));

const STUB_PRESET = 0x400, PRESETS = 128, LEVEL_BIT = 0x10;   // (the lab stub's preset table: src/dev/stub.mjs)
export class EyePoll extends EyeSensor {
  constructor(session, fact, word, states) {
    super(session, fact, word, states);
    if (word !== fact.state) this.fail(`the eye word ${h8(word)} is not the driver's (${h8(fact.state)})`);
    this.level = 1;
    this.chip = new ProxChip((level) => this.pin(level), session.device === 'evf');
  }
  pin_level() { return this.level; }
  // the chip's output on the driver's GIO pin: the machine's pin where the board gives it (E147, eye_int), else bit 4
  // of the pin's word in the lab stub's page, as the GIO driver's own read finds it (find_pin)
  pin(level) {
    this.level = level;
    if (this.gio?.has(this.f.pin)) this.gio.setLevel(this.f.pin, level);
    else if (this.pin_word !== undefined) this.preset();
  }
  // the pin's word in the lab stub's presets: its own entry, or the first free one
  preset() {
    const { sim } = this.lab, at = (i) => STUB + STUB_PRESET + 16 * i, on = (i) => sim.u32(at(i) + 12) & 1;
    let i = 0;
    while (i < PRESETS && !(on(i) && (sim.u32(at(i)) >>> 0) === this.pin_word)) i++;
    if (i === PRESETS) for (i = 0; i < PRESETS && on(i);) i++;
    if (i === PRESETS) this.fail('the lab stub\'s preset table is full');
    sim.write(at(i), pack('<IIII', this.pin_word, (this.pin_rest | this.level * LEVEL_BIT) >>> 0, 0, 1));
  }
  // The controller's registers, which PER_SIO's IIC configuration writes, allowed in the lab stub: two pages on the
  // E144 family's board, as src/lab/rails.mjs'
  allow() {
    const { pages } = indexPages(this.lab.sim, ...this.f.sio_regs, this.s.sio.indices[this.f.channel]);
    if (!pages.length) this.fail(`no registers for channel ${this.f.channel}`);
    for (const page of pages) allowPage(this.lab.sim, page, (what) => new EyeError(`H-EYESTART: ${what}`));
  }
  // both again after H-TPINIT, which writes the first entries of the stub's tables anew (PlaySession.touch_bring_up)
  keep() {
    this.allow();
    if (this.pin_word !== undefined) this.preset();
  }
  find_pin() {
    const { lab, f } = this, sim = lab.sim;
    if (this.gio?.has(f.pin)) return this.pin(1);        // (at rest: an EVF start's level was the other drivers')
    let word = null;
    lab.observe(f.level, (l, r) => { word = r.a0 >>> 0; }, 'obs-eye-pin');
    lab.call(f.read, { d0: f.pin }, null, null, 20000);
    lab.hooks.delete(runtime(f.level));
    if (word === null) this.fail(`the read ${h8(f.read)} of pin ${f.pin} loads no pin's word`);
    this.pin_rest = (sim.u32(word) & ~LEVEL_BIT) >>> 0;
    this.pin_word = word;
    this.pin(1);
    if ((lab.call(f.read, { d0: f.pin }, null, null, 20000).d0 & 0xff) !== 1) this.fail(`pin ${f.pin}'s word ${h8(word)} does not read high`);
  }
  bring_up() {
    const { s, lab, f } = this, sim = lab.sim;
    if (!sim.u32(fact('sio', SIO_E143).channels)) this.fail('PER_SIO\'s channel map is not set (H-SIOMAP)');
    const near = [...lab.nk.tasks()].map(([t, [e]]) => [t, e, f.poll - e]).filter(([, , d]) => d > 0 && d < TASK_SPAN);
    if (near.length !== 1 || lab.nk.state(near[0][0]) !== DORMANT) this.fail(`static tasks around the poll ${h8(f.poll)}: ${near.map(([t, e]) => `${t} (${h8(e)})`).join(', ') || 'none'}, not one dormant`);
    const [[tid, entry]] = near;
    this.find_pin();
    if (s.sio) s.sio.attach(f.channel, this.chip);
    else {
      s.sio = new SioBus(lab, [{ channel: f.channel, device: this.chip }]);
      s.sio.bring_up(true);
    }
    this.allow();
    const e0 = lab.kernel.errors.length, t0 = lab.lab_time(), want = this.chip.count ? this.states.evf : this.states.tft;
    lab.lt.allow.add(entry);
    lab.step(`H-EYESTART the eye sensor's init ${h8(f.init)}`, () => lab.call(f.init, null, null, null, LIMIT));
    if (lab.nk.state(tid) === DORMANT) {
      const [rc] = lab.nk.svc('act_tsk', { d0: tid });
      if (rc !== K.E_OK) this.fail(`act_tsk(${tid}) = ${rc}`);
    }
    s.settle('H-EYESTART');
    this.until(() => this.state() !== 0 && this.level === 1, START_NS, 'H-EYESTART: the driver did not read its chip');
    s.settle('H-EYESTART');
    const errlog = lab.kernel.errors.slice(e0).map(([c, , , at]) => `${h8(c)} from ${at}`);
    if (this.state() !== want || errlog.length) this.fail(`after the init: the eye word ${this.state()} (want ${want}), the chip ${JSON.stringify(this.chip.status())}, errlog ${errlog.join('; ') || 'none'}`);
    this.tid = tid; this.entry = h8(entry); this.start_ns = lab.lab_time() - t0;
  }
  // the eye at the finder (states.evf) or away: the chip's count, from which on all is the driver's. Returns the eye
  // word
  set(state) {
    const near = state === this.states.evf;
    if (this.state() === state && this.chip.count === (near ? FULL_SCALE : 0)) return state;
    this.chip.set_near(near);
    this.changes.push([state, this.until(() => this.state() === state && this.level === 1, FOLLOW_NS, `S-EYEPROX: the driver did not take the chip's count ${this.chip.count}`)]);
    return this.state();
  }
  status() { return { pin: this.f.pin, level: this.level, state: this.state(), task: this.tid, entry: this.entry, start_ms: Math.round(this.start_ns / 1e5) / 10, changes: this.changes.slice(-8), chip: this.chip.status() }; }
}
