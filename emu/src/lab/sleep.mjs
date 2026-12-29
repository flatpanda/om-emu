// The camera's own sleep (the option sleep on: play.mjs opts.sleep, bin/play.mjs and bin/session.mjs --sleep on, the
// page's start option; docs/hle-gaps/4.7.md 4.7.59). By default the lab keeps the camera awake (H-AWAKE, camapp.mjs).
// On E143, E146 and E147 (src/fw/models.mjs power_native) under control camapp 3; addresses are E143's.
//
//   H-TTIMER  SC_TTIMER, the software timer module's static task (33, entry 0x5012abfd), which the boot starts at stage
//             1_o and the lab, ending the init task, did not, is started at the bring-up. It runs every 25 ms and
//             publishes the system timer module's events itself (0x50424dc6), so S-LONGTIMER is not used. The sleep's
//             timer is class 1's number 1, set to MODE_SLEEP's seconds (setting 32) at each key (0x50b77ba7); its event
//             0x03000001 goes to the application's handler 0x50b7786f, which takes one of two ways (X):
//               the sleep      OlyHfwPower::startSleep 0x50af7239: it closes the display, saves the settings and has the
//                              system suspend the CPU with its RAM kept, by a synchronous command 1 {ms} to the sleep
//                              task's queue (0x5041f9b0; the task 0x50046669 calls the boot library's low-power
//                              function, D)
//               a power-off    on a battery (bit 0x200 of the source bits 0x5041fdff reads) whose level is 1 % or less
//                              (0x50b77a2a..0x50b77a54): shutDown(1, 6) from 0x5107effc, then startShutDown, the same
//                              power-off as the lever's (src/lab/power.mjs, its follow). The level is the power
//                              manager's battery check's: 0 until one runs, so with OM_BATTERY=empty or without
//                              H-PWRLATER this way, with S-BATTERY's pack the sleep (docs/hle-gaps/4.7.md 4.7.62)
//   H-SUSPEND (src/lab/suspend.mjs) with CPUs 1, 2 and 3 native, the default: that task and the function run, and the camera
//             sleeps and wakes within the session (docs/hle-gaps/4.7.md 4.7.71)
//   H-SLEEP   without them the session ends there: at the sleep's command, taken off the queue and not answered (the low-power
//             function and the resume from it are not run), or at the followed power-off's last write. The Player then
//             closes the session as at the lever's off, says that the camera switched itself off, and a key's press or
//             the power lever wakes it as a new session from the controls' positions (player.mjs sleep_end, wake). On
//             the camera the sleep's wake resumes in RAM instead. startSleep's settings save is listed for S-FLASHSAVE,
//             answered 0 as the save itself ends (`clr d0`, 0x503eef33, D; the caller waits for a job for any other
//             value, 0x50b7e1d6); with S-NVRAM it runs natively
import { MODEL, MODEL_INFO, fact } from '../fw/model.mjs';
import { POWER_SLEEP_E143 } from '../fw/facts-const.mjs';
import * as K from './kernel.mjs';
import { disasm, runtime, where } from './hle.mjs';
import { OLYQEWR } from './display.mjs';
import { FLASH_SAVE } from './menu.mjs';
import { PowerError, POWER_OFF } from './power.mjs';
import { Suspend } from './suspend.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

// (the reason FORCE is not the sleep's alone: MENU on the "No Connection" warning gives it too, docs/hle-gaps/4.9.md
// 4.9.15. The sleep's comes from its timer's event, the other from a key, which sets the timer anew)
const SLEEP_COMMAND = 1, SHUTDOWN_REASON_SLEEP = 6, SLEEP_TIMER_EVENT = 0x03000001;
// the lab time from the timer's event to the application's shutDown, at most (I: the lab's bound)
const TIMER_ANSWER_NS = 1e9;
export const SLEEP_SETTING = 32;      // MODE_SLEEP: seconds, 0 off
export const SLEPT_TEXT = 'the camera switched itself off after its Sleep time without a key (--sleep on); press a key or the power lever to wake it';
// the reason the option sleep on is refused, or null
export function sleepRefusal(camapp_native_tra) {
  if (MODEL_INFO.sleeps) return null;      // E144, E148: src/lab/standby.mjs
  if (!POWER_OFF) return `sleep on: ${MODEL} has no sleep in the lab (E143, E144, E146, E147 and E148 have)`;
  if (!camapp_native_tra) return 'sleep on: needs control camapp 3 (the default on E143, E146 and E147)';
  return null;
}

export class CameraSleep {
  constructor(session) {
    this.s = session; this.lab = session.lab; this.f = fact('power.sleep', POWER_SLEEP_E143);
    this.tid = null;               // SC_TTIMER's task
    this.asleep = null;            // the sleep's command {q, ms, lab_ns, from}, once sent
    this.taken = false;            // ... and taken off the queue
    this.timer_ns = null;          // the lab time of the sleep timer's last event
    this.suspend = null;           // H-SUSPEND: the camera sleeps and wakes within the session
  }
  // H-TTIMER, in the play bring-up
  bring_up() {
    const lab = this.lab, { task } = this.f;
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === task).map(([t]) => t);
    if (ids.length !== 1 || lab.nk.state(ids[0]) !== 0x10) throw new PowerError(`H-TTIMER: static tasks with entry ${h8(task)}: ${JSON.stringify(ids)}, not one dormant`);
    lab.lt.allow.add(task);
    const [rc] = lab.nk.svc('act_tsk', { d0: ids[0] });
    if (rc !== K.E_OK) throw new PowerError(`H-TTIMER: act_tsk(${ids[0]}) = ${rc}`);
    this.s.settle('H-TTIMER');
    if (lab.nk.state(ids[0]) !== 4) throw new PowerError(`H-TTIMER: SC_TTIMER's task ${ids[0]} is ${JSON.stringify([...lab.task_states()])} after its start, not waiting`);
    this.tid = ids[0];
  }
  // H-SUSPEND, once the other cores run (null: the sleep ends the session, H-SLEEP)
  suspend_bring_up() {
    this.suspend = Suspend.of(this.s);
    this.suspend?.bring_up(this.f.queue);
  }
  // H-SLEEP's taps, once the application runs (its own take of the synchronous sends is then below this one). publish:
  // the event module's publisher (camapp.mjs MODULE_EVENT_PUBLISH), which SC_TTIMER's own entry to it calls
  install(publish) {
    const lab = this.lab, { save, queue } = this.f;
    lab.observe_too(publish, (l, r) => { if ((r.d0 >>> 0) === SLEEP_TIMER_EVENT) this.timer_ns = l.lab_time(); }, 'obs-sleep-timer');
    if (lab.hooks.has(runtime(FLASH_SAVE))) lab.wrap(FLASH_SAVE, (prev) => (h, r) => {
      if (disasm(r.mdr) !== save) return prev(h, r);
      lab.store_log.flash_save.push(h8(save));
      return h.finish(r, { d0: 0 });
    }, 'S-FLASHSAVE (the sleep)');
    const own = lab._sync_send.bind(lab);
    if (this.suspend) {                 // H-SUSPEND: the command goes to its task, which answers it, and the watchdog's stop
      const to = [queue, ...(this.s.sys_wdt ? [this.s.sys_wdt.queue] : [])];   // and start to SYS_WDT where it runs (H-SYSWDT)
      lab._sync_send = (h, r) => (to.some((q) => (r.d0 & 0xFFFF) === lab._queue(q)) ? lab.passthrough(r) : own(h, r));
      if (this.s.opts.mutant !== 'no-precontask') this.suspend.start_precon();   // H-PRECONTASK
      return;
    }
    lab._sync_send = (h, r) => {
      const q = r.d0 & 0xFFFF;
      if (q !== lab._queue(queue)) return own(h, r);
      if (r.d1 !== SLEEP_COMMAND || this.asleep) throw new PowerError(`H-SLEEP: command ${r.d1} to the sleep task's queue ${q} from ${where(r.mdr)}: only the sleep's one command ${SLEEP_COMMAND} is taken`);
      this.asleep = { q, ms: lab.sim.u32(r.a0 >>> 0), lab_ns: lab.lab_time(), from: where(r.mdr) };
      return lab.passthrough(r);      // the helper's own send and its wait for the reply, which does not come
    };
    const taken = (prev) => (h, r) => {
      if (!this.asleep || this.taken || (r.d0 & 0xFFFF) !== this.asleep.q) return prev(h, r);
      this.taken = true;
      return h.finish(r, { d0: 0 });
    };
    if (!lab.hooks.has(runtime(OLYQEWR))) throw new PowerError('H-SLEEP: the queue send has no hook (S-MODACK)');
    lab.wrap(OLYQEWR, taken, 'H-SLEEP');
  }
  // null while the camera is awake, else {how: 'sleep' or 'power off', setting: MODE_SLEEP's seconds, lab_ns}
  due() {
    // the application's own shutDown (play.mjs own_off_watch, which follows it) in answer to the sleep's timer
    const own = this.s.own_off, off = own?.reason === SHUTDOWN_REASON_SLEEP && this.timer_ns !== null && own.lab_ns - this.timer_ns < TIMER_ANSWER_NS && !this.s.heat?.off(own) ? own : null;
    if (!this.taken && !off) return null;
    return { how: this.taken ? 'sleep' : 'power off', lab_ns: this.taken ? this.asleep.lab_ns : off.lab_ns, ...(this.taken ? { ms: this.asleep.ms } : {}) };
  }
}
