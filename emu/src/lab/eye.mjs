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
import { BOARD, boardKnows } from '../fw/board.mjs';
import { eyeDriver } from '../fw/facts-eye.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FirmwareError } from './hle.mjs';
import { SioBus } from './sio.mjs';
import { allowIndexPage } from './shoe.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export class EyeError extends FirmwareError {}

export const EYE_CHANNEL = 7, EYE_ADDRESS = 0x39;
const FIRST = 0x80, LAST = 0x91, WAITING = 0x4, DORMANT = 0x10, LIMIT = 4000000;
const AWAY = 1, SLICE_NS = 250e3, START_NS = 200e6, FOLLOW_NS = 100e6;   // (the start's handler alone waits 20 ms)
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
  fail(what) { throw new EyeError(`H-EYESTART: ${what}`); }
  // lab time in small slices until done(), as H-GIOKEYS' inputs wait (play.mjs gio_push)
  until(done, ns, what) {
    const lab = this.lab, t0 = lab.lab_time();
    while (!done()) {
      if (lab.lab_time() - t0 >= ns) throw new EyeError(`${what} ${ns / 1e6} ms after it: the eye word is ${this.state()}, pin ${this.f.pin} at ${this.gio.getLevel(this.f.pin)}`);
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
