// The body's battery (S-BATTERY, docs/hle-gaps/4.7.md 4.7.62) and what the camera does about it by its own code
// (docs/hle-gaps/4.10.md 4.10.19).
//
//   S-BATTERY    the option (--battery, OM_BATTERY, env.battery): a percent 0 to 100, which the pack answers the power
//                manager's battery check with; PERCENT:RATE a pack that loses RATE percent a minute of lab time from the
//                bring-up on, but not while the USB supply feeds the camera (I: what a camera draws is not modelled, so
//                the rate is the session's own); 'silent' a voltage, and a pack that does not answer; 'empty' neither.
//                Without the option a full pack, asked once at the start (H-PWRLATER)
//   A-BATTERY-1  the voltage: the power manager's A/D channel 1 reads the top of the scale while the pack holds a
//                percent, and 0 once it holds none. The firmware takes level 1, an empty battery, from the voltage alone
//                (0x50046971, D): a pack's percent gives 101 at the least (0x50047076, D). At which percent a
//                pack's voltage passes the bound is ?
//   H-PWRCHECK   (a session given --battery, or --usb charger) the application's synchronous requests to the power
//                manager's queue go to its task, which arms its periodic check (the state 0x8101 from 0x5041ff34(2), D)
//                and answers. Without it S-MODACK answers them E_OK, the check does not run again, and the shooting
//                screen shows no battery, or on E147 a full one without its percent (as every session before 2026-12-27)
// The application's own power-off at an empty battery, shutDown(1, 5) (E143 0x5107f069), is one of those play.mjs's
// own_off_watch follows to the last write (H-POWER, docs/hle-gaps/4.9.md 4.9.15); the session ends there
import { ValueError } from './errors.mjs';

const MINUTE_NS = 60e9;
// shutDown's reason NOBATTERY (power.mjs SHUTDOWN_REASONS), and what to say of it
export const SHUTDOWN_REASON_EMPTY = 5;
export const EMPTY_TEXT = 'the camera switched itself off: its battery is empty (--battery); the power lever, or a restart, starts it again';
const FORMS = 'a percent 0 to 100, PERCENT:RATE (a pack that loses RATE percent a minute of lab time), silent or empty';

// the option's text (null: not given) as {percent, rate, volts, given}
export function batteryOf(text) {
  const v = String(text ?? '100');
  if (v === 'silent' || v === 'empty') return { percent: null, rate: 0, volts: v === 'silent', given: false };
  const m = /^(\d{1,3})(?::(\d{1,3}(?:\.\d+)?))?$/.exec(v);
  if (!m || Number(m[1]) > 100) throw new ValueError(`battery ${JSON.stringify(v)}: ${FORMS}`);
  return { percent: Number(m[1]), rate: Number(m[2] ?? 0), volts: true, given: (text ?? null) !== null };
}

export class Battery {
  constructor(text) {
    Object.assign(this, batteryOf(text));
    this.level = this.percent;       // the percent at lab time `at`, not rounded
    this.at = null;                  // null: the clock of a pack that drains has not started
    this.checks = false;             // H-PWRCHECK installed
  }
  // the percent now; supplied: the USB supply feeds the camera since the last call (the sub-CPU's model asks for the
  // percent right before its supply starts or stops, scpudev.mjs settle)
  now(ns, supplied = false) {
    if (this.percent === null) return null;
    if (this.rate && this.at !== null) {
      this.level = this.level_at(ns, supplied);
      this.at = ns;
      this.percent = Math.ceil(this.level);
    }
    return this.percent;
  }
  level_at(ns, supplied) { return supplied || !this.rate || this.at === null ? this.level : Math.max(0, this.level - this.rate * (ns - this.at) / MINUTE_NS); }
  // the same without a trace, for a page that asks (player.mjs ports): the camera's own next question finds what it
  // would have found
  peek(ns, supplied = false) { return this.percent === null ? null : Math.ceil(this.level_at(ns, supplied)); }
  set(percent, ns) { this.percent = this.level = percent; if (this.at !== null) this.at = ns; }
}

// H-PWRCHECK, once the power manager's later inits are set (H-PWRLATER)
export function installBatteryChecks(session) {
  const { lab, battery } = session;
  battery.checks = true;
  battery.at = lab.lab_time();
  lab.power_checks = [];             // menu.mjs _sync_send
  if (lab.scpu_dev && 'battery' in lab.scpu_dev) lab.scpu_dev.batteryNow = () => session.battery_now();
}
