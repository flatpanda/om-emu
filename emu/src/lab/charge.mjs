// The charge of a camera whose main CPU does it (E144, E148; docs/hle-gaps/4.7.md 4.7.77): the firmware's own charge
// program (src/fw/facts-power.mjs chargeProgram), which its power task steps once a second, on a pack, a supply and the
// charger's two status words. A test starts it on a session it made (new Charge(session).install()); no option does.
// The addresses are in facts-power.mjs: those here would be taken for E143's (bin/port.mjs).
//
//   H-CHARGE           the program is let run: its own setter of the run word, which the boot calls after the power
//                      manager's first battery check (not run here), the source's class written to its word (the firmware
//                      makes it of the USB driver's answer, not run), and the application's switch called with 1
//   S-CHARGEPACK       what it measures: the A/D driver's read (the converter of these bodies is not on the lab's board)
//                      of channel 1, the battery's voltage, 4, the thermistor, and 6, its supply; the pins 209, a supply is
//                      there, and 176, the pack is well (its message "CHASBATOK LOW" at 0); S-SMBCHARGER's 0x3a and 0x85
//   A-PACKRATIO-1      the thermistor's reading at rest is that of its supply, r = 100 (the program starts at 51 to 142
//                      and goes on from 49; 180 or more is no pack, the state waiting, X). What a pack at 25 C gives
//                      is ?. The program drops the two low bits of both readings before it divides (facts-power.mjs
//                      RATIO), so the reading is the lowest at which it finds the ratio asked for
//   A-CHARGEPACK-1     bit 4 of 0x3a is set below 10 percent (the program's first phase ends when it is clear three
//                      times), and the low byte of 0x85 is 64 up to 80 percent, falling to 0 at 100 (its second ends
//                      below 4, three times); the pack gains register 0x14's mA over 1210 mAh while 0x3e is not 0 (I)
import { FirmwareError } from './hle.mjs';
import { chargeProgram } from '../fw/facts-power.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { MODEL, MODEL_INFO } from '../fw/model.mjs';

export class ChargeError extends FirmwareError {}
const CHANNEL = 6, FULL_SCALE = 0x3FF, SUPPLY_READING = 0x200, DROPPED = 4, CAPACITY_MAH = 1210, HOUR_NS = 3600e9;
const INPUT = 0x3E, CURRENT = 0x14, STATUS = 0x3A, OUTPUT = 0x85, LOW_BIT = 0x10, FULL_CURRENT = 64;
// the states of its event 0x040a0075, by number
export const CHARGE_STATES = [null, 'waiting', 'none', 'charging', 'full', 'temperature', 'error'];
export const DEDICATED = 4;                              // the source's class with 800 mA; the others 400
export const chargeRefusal = () => ((MODEL_INFO.sio_devices ?? []).some((d) => d.device === 'smbus-charger') ? null
  : `${MODEL}'s charger is not in the lab (E144 and E148 have it)`);

export class Charge {
  // percent: the pack's at the start; source: the class; ratio: the thermistor's, 100 x reading / supply, as the program
  // finds it; speed: how much faster than the clock the pack fills
  constructor(session, { percent = 50, source = 3, ratio = 100, speed = 1 } = {}) {
    const why = chargeRefusal();
    if (why !== null) throw new ChargeError(`H-CHARGE: ${why}`);
    this.session = session; this.lab = session.lab; this.speed = speed;
    this.f = ruleOf(this.lab.image, 'chargeProgram', () => chargeProgram(this.lab.image));
    this.percent = percent; this.source = source; this.ratio = ratio;
    this.at = this.lab.lab_time();
    this.supply = true; this.pack_well = true;
    this.charger = session.sio?.devices.get(CHANNEL);
    if (!this.charger) throw new ChargeError(`H-CHARGE: no device on PER_SIO's channel ${CHANNEL}`);
  }
  reg(n) { return this.charger.regs.get(n) ?? 0; }
  // the pack's percent now
  now() {
    const t = this.lab.lab_time(), ma = this.supply && this.reg(INPUT) ? this.reg(CURRENT) : 0;
    this.percent = Math.min(100, this.percent + 100 * ma / CAPACITY_MAH * this.speed * (t - this.at) / HOUR_NS);
    this.at = t;
    return this.percent;
  }
  status_word(reg) {
    if (reg === STATUS) return this.now() < 10 ? LOW_BIT : 0;
    if (reg === OUTPUT) return Math.round(FULL_CURRENT * Math.min(1, (100 - this.now()) / 20));
    return undefined;
  }
  reading(channel) {
    if (channel === 1) return FULL_SCALE;
    if (channel === 6) return SUPPLY_READING;
    if (channel === 4) return Math.min(FULL_SCALE, DROPPED * Math.ceil(SUPPLY_READING / DROPPED * this.ratio / 100));
    throw new ChargeError(`S-CHARGEPACK: a read of the A/D driver's channel ${channel}, not one the charge takes`);
  }
  pin(n) {
    const { pins } = this.f;
    return n === pins.supply ? Number(this.supply) : n === pins.pack ? Number(this.pack_well) : null;
  }
  install() {
    const { lab, f } = this;
    this.charger.status_words = (reg) => this.status_word(reg);
    // (the charge's own reads alone; the battery's level keeps its answer)
    lab.hook(f.adc, (h, r) => h.finish(r, { d0: this.reading(r.d0 & 0xFF) }), 'S-CHARGEPACK (the A/D driver)');
    lab.hook(f.level, (h, r) => { const v = this.pin(r.d0 & 0xFFFF); return v === null ? lab.passthrough(r) : h.finish(r, { d0: v }); }, 'S-CHARGEPACK (the pins)');
    lab.call(f.start, { d0: 1 }, null, null, 200000);
    lab.sim.write(f.source, Uint8Array.of(this.source & 0xFF, this.source >> 8));
    lab.call(f.enable, { d0: 1 }, null, null, 200000);
    this.session.charge = this;
    return this;
  }
  half(a) { const b = this.lab.sim.read(a, 2); return b[0] | b[1] << 8; }
  state() { return CHARGE_STATES[this.half(this.f.state)] ?? null; }
  status() { return { percent: Math.round(this.now() * 10) / 10, state: this.state(), source: this.source, input: this.reg(INPUT), ma: this.reg(CURRENT) }; }
}
