// The camera's temperatures and what it does about them by its own code (docs/hle-gaps/4.7.md 4.7.77). E143, E146 and
// E147; addresses are E143's, the module's places in each body's image by src/fw/facts-power.mjs.
//
//   S-PACKTEMP     the temperature of the body's battery pack (--pack-temp; 25 C without it): the reading of
//                  the pack's thermistor on the A/D driver's channel 4, and the word `t` of the pack's record
//                  (S-SCPUDEV, 0.1 K). A grip pack is out: its channel 5 reads the top of the scale, its channel 3
//                  nothing
//   A-PACKTEMP-1   that thermistor follows the table of {degrees, reading} pairs the heat module has for its sensors 0
//                  and 4 (0x5004fd27, 25 C is 2048). The module compares the pack's readings with its limits and never
//                  turns them into degrees, and the sub-CPU's limits for the same thermistor (2500 at 10 C, 1277 at 60
//                  C) do not lie on the table, so the degrees of a pack may be off (?); raw=N gives a reading itself
//   H-CCDTEMP      (with --heat) the heat module's static task PER_CCD_TEMP_MAIN (0x5004f2bb), which the boot
//                  starts in USTART3 (marks 3_f to 3_j) and the lab otherwise does not. It reads its limits, the state
//                  the last session left (the properties 0x2262 and 0x2271) and then, every 2 s, sensor 4 and the
//                  pack's thermistor. All it does is its own: the levels, the event 0x040c0001, and what the
//                  application and the GUI make of it
//   S-CAMTEMP      (with --heat) the value of sensor 4, the body IS controller's word cam_temp_ad: BC's API command 51
//                  (0x5013fe4d) answers it, and on E147 command 56 (0x5014aa7b) sensor 5's, the fourth word of the
//                  same reply. Without the controller's model the driver is not started and refuses both with 0x8206
//                  (0x5013fec7), at which the module tries again every 100 ms for good. The completion comes
//                  from interrupt level, as the driver's does (0x5004fe12 sets the module's flag with iOlyEvSt, which
//                  is refused in a task, X), at the CPU's next idle point: the time the controller takes is not
//                  modelled. With S-ISMCU (is_mcu native) the driver asks the model by opcode 0a, which answers the
//                  same value
//   A-CAMTEMP-1    a camera at rest has 25 C there, and E147's four words are alike. What a body reads, and which part
//                  of it the thermistor sits on, is ?
import { FirmwareError, ISR_CALLER, ISR_SP, disasm } from './hle.mjs';
import { Temperature } from './temperature.mjs';
import { heatModule, thermistorPairs } from '../fw/facts-power.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import * as K from './kernel.mjs';

export class HeatError extends FirmwareError {}
const DORMANT = 0x10;
// the module's states (0x60118b24): 0 normal, 1 attention, 2 attention falling, 3 warning, 4 locked, and its event
export const HEAT_LOCKED = 4, HEAT_EVENT = 0x040C0001;
// shutDown's reason of a power-off by heat, FORCE, 8 s after the event (0x5107f7e4, 0x5107eff3); the lab's bound on
// that
export const HEAT_OFF_REASON = 6, HEAT_OFF_NS = [7.9e9, 12e9];
export const HEAT_TEXT = 'the camera switched itself off: it is too hot (--heat, --pack-temp); the power lever, or a restart, starts it again at the temperature the session was started with, and it goes off again if that is too hot';
export const pairsOf = (image) => ruleOf(image, 'thermistorPairs', () => thermistorPairs(image));

export class Heat {
  constructor(session, text) {
    this.s = session; this.lab = session.lab;
    this.f = ruleOf(this.lab.image, 'heatModule', () => heatModule(this.lab.image));
    this.sensor = new Temperature(text, () => pairsOf(this.lab.image));
    this.asked = { 51: 0, 56: 0 };       // S-CAMTEMP's answers
    this.locks = [];                     // the lab times at which the state became locked. The application's power-off is
                                         // 8 s after one of them, also when the camera has cooled since (X)
    this.pending = [];                   // completions due at the next idle point
    this.events = [];                    // the module's events {state, lab_ns}
  }
  // the word command 51 or 56 answers (A-CAMTEMP-1: alike)
  reading(_command = 51) { return this.sensor.reading(this.lab.lab_time()); }
  half(a) { const b = this.lab.sim.read(a, 2); return b[0] | b[1] << 8; }
  // H-CCDTEMP and S-CAMTEMP, at the play bring-up's end, before the application starts. publish: the event module's
  // publisher (camapp.mjs MODULE_EVENT_PUBLISH: d0 the event, d1 its data)
  bring_up(publish) {
    const { lab, f } = this, mutant = this.s.opts.mutant;
    if (!this.s.is_mcu && mutant !== 'no-camtemp') for (const [command, at] of Object.entries(f.handlers)) lab.hook(at, (h, r) => this.answer(h, r, Number(command)), 'S-CAMTEMP');
    lab.lt.idle_steps.push(() => this.idle_step());
    lab.observe_too(publish, (l, r) => {
      if (r.d0 >>> 0 !== HEAT_EVENT) return;
      const e = { state: r.d1 & 0xFFFF, lab_ns: l.lab_time() };
      this.events.push(e);
      if (e.state === HEAT_LOCKED) this.locks.push(e.lab_ns);
    }, 'obs-heat');
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === f.task).map(([t]) => t);
    if (ids.length !== 1 || lab.nk.state(ids[0]) !== DORMANT) throw new HeatError(`H-CCDTEMP: static tasks with entry ${h8(f.task)}: ${JSON.stringify(ids)}, not one dormant`);
    lab.lt.allow.add(f.task);
    const [rc] = lab.nk.svc('act_tsk', { d0: ids[0] });
    if (rc !== K.E_OK) throw new HeatError(`H-CCDTEMP: act_tsk(${ids[0]}) = ${rc}`);
    this.s.settle('H-CCDTEMP');
    this.tid = ids[0];
    if (this.state() === HEAT_LOCKED && !this.locks.length) this.locks.push(lab.lab_time());   // a start that is too hot: the state kept, no event
  }
  // whether the application's own power-off (play.mjs own_off_watch) is the heat's: FORCE, 8 s after a lock
  off(own) {
    return own?.reason === HEAT_OFF_REASON && this.locks.some((ns) => own.lab_ns - ns >= HEAT_OFF_NS[0] && own.lab_ns - ns < HEAT_OFF_NS[1]);
  }
  // BC's command (its handler, a0 the request {u16 command, +4 completion, +12 where the value goes})
  answer(h, r, command) {
    const { sim } = this.lab, rec = r.a0 >>> 0, done = sim.u32(rec + 4) >>> 0, to = sim.u32(rec + 12) >>> 0;
    if (this.half(rec) !== command || !done || !to) throw new HeatError(`S-CAMTEMP: a request ${this.half(rec)} at ${h8(rec)} with the completion ${h8(done)} and the place ${h8(to)}, not command ${command}'s`);
    const v = this.reading(command);
    sim.write(to, Uint8Array.of(v & 0xFF, v >> 8));
    this.asked[command] += 1;
    this.pending.push(() => this.lab.calls(disasm(done), { d0: 0, a0: rec }, ISR_SP, ISR_CALLER, 200000));
    h.finish(r, { d0: 0 });
  }
  idle_step() {
    if (!this.pending.length) return false;
    K.in_interrupt(this.lab.lt, () => { for (const run of this.pending.splice(0)) run(); });
    return 'ready';
  }
  on() { return this.half(this.f.on); }
  state() { return this.half(this.f.state); }
  status() { const ns = this.lab.lab_time(); return { camera: this.sensor.status(ns), pack: this.s.pack_temp.status(ns), on: this.on() === 1, state: this.state(), events: this.events.length }; }
}
