// The camera's sleep (MODE_SLEEP, the setting's time without an input; docs/hle-gaps/4.7.md 4.7.63): the application
// turns its screens and devices off, asks the task PWR_STANDBY for the standby with a synchronous send to its queue and
// waits for the answer; the camera then wakes, or goes on to its power-off (startShutDown, D), which the lab follows to
// the supply cut (src/lab/power.mjs SupplyCut) and then closes the session, as at the power lever's off. Only with the
// option sleep on (--sleep on), on E144 and E148; without it the camera stays awake (H-AWAKE, camapp.mjs), as on every
// other body. E143, E146 and E147 sleep through src/lab/sleep.mjs and suspend.mjs
//
//   S-STANDBY    PWR_STANDBY's answer. The task does not run in the lab: its routine in the on-chip library hands the
//                other cores over through their mailboxes, waits for the chip's own state and then polls the wake pins
//                and the RTC with the interrupts off (D, E148 and E144). The lab takes the request, leaves the asking
//                task waiting for its reply in lab time, as the camera's is, and replies 0 at the session's next input
//                (a wake by a pin) or 1 once the request's limit has passed (the routine's own two answers, D).
//                A-STANDBY-1: any key, dial, switch, touch or the eye sensor wakes the camera; on the camera the pins
//                the routine polls do, and which control drives each is ? (the input itself is delivered after the
//                wake, but LV's press, which wakes alone).
//                Not modelled: the clocks and the kernel's tick that stop on the camera while it sleeps (the lab's
//                timers run on), and what the sleep takes from the battery
//   S-SLEEPFILL  the black frames the application has the image unit fill before the sleep: the API's fill returns
//                E_OK and nothing is drawn (the unit is not modelled; the screens go off next)
import { MODEL_INFO, fact } from '../fw/model.mjs';
import { objectNameId } from '../fw/facts-scan.mjs';
import { SLEEP_E143 } from '../fw/facts-ui.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { SYNC_SEND, OLYQEWR } from './display.mjs';
import { FirmwareError, disasm, where } from './hle.mjs';
import { pack, unpack } from '../util/bytes.mjs';

export const STANDBY_QUEUE = 'PWR_STANDBY_EXEC';   // its name in the object-name table (every body, D)
const STANDBY_CMD = 1, SEND_SPAN = 512, WOKE_BY_PIN = 0, LIMIT_PASSED = 1;

export class Standby {
  // the sleep of session s's application, or null: the option sleep off (the camera stays awake, H-AWAKE) or a body whose
  // sleep the lab does not run this way (src/fw/models.mjs sleeps)
  static of(s) { return MODEL_INFO.sleeps && s.opts.sleep === 'on' ? new Standby(s) : null; }
  constructor(session) {
    this.s = session;
    this.queue = ruleOf(session.lab.image, `objectNameId ${STANDBY_QUEUE}`, () => objectNameId(session.lab.image, STANDBY_QUEUE));
    if (this.queue === null) throw new FirmwareError(`S-STANDBY: no queue named ${STANDBY_QUEUE} in the object-name table`);
    this.asleep = null;        // {reply, token, limit_ms, t0, due} while the camera sleeps
    this.sleeps = [];          // {t0, ms, why, answer} of each sleep that ended
    this.fills = 0;            // S-SLEEPFILL's
    this.over = false;         // the limit passed: the camera powers itself off (play.mjs sleep_over)
  }
  install() {
    const lab = this.s.lab;
    lab.wrap(OLYQEWR, (prev) => (h, r) => {
      const from = disasm(r.mdr) - SYNC_SEND;
      if ((r.d0 & 0xFFFF) !== this.queue || from < 0 || from > SEND_SPAN) return prev(h, r);
      this.request(unpack('<4I', lab.sim.read(lab.sim.u32(r.a0 >>> 0), 16)), where(r.mdr));
      h.finish(r, { d0: 0 });                                                      // taken: not left in the queue
    }, 'S-STANDBY');
    lab.hook(fact('sleep', SLEEP_E143).fill, (h, r) => { this.fills += 1; h.finish(r, { d0: 0 }); }, 'S-SLEEPFILL');
  }
  // the send's message (E143 SYNC_SEND, D): {the reply's queue, the sender's task, the command, its argument's address}
  request([reply, token, cmd, arg], from) {
    if (cmd !== STANDBY_CMD) throw new FirmwareError(`S-STANDBY: command ${cmd} from ${from}: only the standby (${STANDBY_CMD}) is known`);
    if (this.asleep) throw new FirmwareError(`S-STANDBY: a second standby from ${from} while the camera sleeps`);
    const lab = this.s.lab, limit_ms = lab.sim.u32(arg), t0 = lab.lab_time();
    this.asleep = { reply, token, arg, limit_ms, t0, due: t0 + limit_ms * 1e6 };
    this.s.camapp.log.push(['sleep', `the camera sleeps (at most ${limit_ms / 1000} s)`]);
  }
  // an input: the camera wakes before it is delivered. Returns whether it slept
  wake(why) { return this.answer(WOKE_BY_PIN, why); }
  // after lab time passed (CamApp.tick)
  tick() { if (this.asleep && this.s.lab.lab_time() >= this.asleep.due) this.answer(LIMIT_PASSED, 'the time limit'); }
  answer(code, why) {
    const a = this.asleep, lab = this.s.lab;
    if (!a) return false;
    this.asleep = null;
    if (code === LIMIT_PASSED) { this.over = true; this.s.power_arm(); }             // the power-off that follows (power.mjs)
    const ms = (lab.lab_time() - a.t0) / 1e6;
    this.sleeps.push({ t0: a.t0, ms, why, answer: code });
    this.s.camapp.log.push(['sleep', `the camera's standby ends after ${ms.toFixed(0)} ms: ${why}`]);
    const desc = lab.alloc(pack('<II', lab.alloc(pack('<III', code, a.token, a.arg), 4), 12), 4);
    lab.call(OLYQEWR, { d0: a.reply, d1: 0xFFFFFFFF, a0: desc }, null, null, 2000000);
    this.s.settle('S-STANDBY reply');
    this.s.camapp.pump();
    return true;
  }
}
