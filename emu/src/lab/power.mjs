// The power manager and the camera's power-off natively (docs/hle-gaps/4.7.md 4.7.4), on a body whose src/fw/models.mjs
// entry gives power_native (E143, E146, E147), at the addresses src/fw/facts.mjs powerOff reads from its firmware (fact
// 'power.off'; E143's POWER_OFF_E143 there, with the evidence for every address). At the play bring-up the power
// manager's task, PWR_MAIN, starts as the boot starter would start it, with the IO expanders it talks to (where the
// body has them) stood in at their tasks' seam; at the power lever's off
// (decoded natively: UI_IN through IRQ 320, H-SCPUPORT; the application takes its code) the lab runs the power-off the
// firmware's own code makes of it and ends the session at its last write, instead of closing at once (H-POWER).
//
//   H-PWRSTART  the boot starter's start of the power manager (its init, then act_tsk of PWR_MAIN's static task, its
//               entry allowed) at the play bring-up, after PER_SCPU's start and UI_IN's port scan, where the boot
//               would have run it long before (it runs before UI_IN's module init there); then a settle. The init runs
//               its start-up message through the task's handler on the lab task: a GIO read of the sub-CPU's PC13
//               (0x82 {45}), the power manager's handshake with the sub-CPU (0x12 {5}, answered by the sub-CPU's own
//               message 0x12 {5}, which the MN polls), and on E143 and E146 two writes of the PBH expander's GIO
//               extension (X);
//               PWR_MAIN then waits on its flag for its queue's messages. Checked: the task waiting, every frame of the
//               start answered, no errlog. The task is the static task whose id the starter's id word holds
//   S-IOEXP     the IO expanders' tasks, PER_IOEXP and PER_IOEXP_PBH, do not run (their PER_SIO channels, their chips
//               and their interrupt lines are not modelled; the boot's inits that start them do not run): each request
//               their APIs post is taken off at the post and completed at the next idle point as the task completes it,
//               in interrupt context: a request without data by its completion flag's bit 1, which its caller waits
//               for; the GIO extension's write (either expander's request 1 with the pins' mask, the port byte, the
//               level word, a callback and its argument; nobody waits for it) by the callback with the argument, or
//               by nothing where the callback is 0: the task's state machine takes request 1 in its idle state,
//               writes the chip and, at the transfer's end (request 10), defers a call of the callback when it is not
//               0 (body: 0x500563e1, 0x500568f3, 0x50056907; the PBH's deferred call 0x50054ba3 the same bytes; the
//               PBH's API also calls it itself while the PBH is in its state 5; docs/hle-gaps/4.1.md 4.1.25); the
//               body expander's key read (request 2, UI_IN's module init's 0x5014d97a through 0x50055f8c, which waits
//               for the flag) by its answer {0, the count, the events} in the caller's buffer and the flag's bit 1:
//               the events are the session's keys held at the start in the group the read fills (each its byte and
//               bit, as UI_IN's 0x5014da91 reads them; none in a session without --held), since the chip's registers
//               are not modelled (docs/hle-gaps/4.7.md 4.7.27). What
//               the expanders' pins do is not modelled; any other request stops the session. A body whose power-off
//               sends no expander a command (E147) has none in the lab
//   S-SHUTDOWN  with the USB cable in under camapp 1 or 2 (E146's and E147's idle, E143's with usb_idle in or after a
//               plug; play.mjs usbIdle, shutdown_stands_in; under control camapp 3, E143's default, the lab makes no
//               power-off there, as the firmware makes none: play.mjs power_kept_on, docs/hle-gaps/4.3.md 4.3.32) the lever's off reaches the application as OLY_POWER_SW_ON: UI_IN's level getter 0x5014c015 answers the
//               power switch with the USB switch's level while the settings item 8130 holds its default 0xA55A, and
//               no handler of the shooting state takes it, so the application makes no shutdown of its own (D, X;
//               docs/hle-gaps/4.3.md 4.3.19, which corrects the camera-common component named here before). In its
//               place the lab calls the HFW's CameraCommon
//               object's shutDown(mode, reason) through the object's own vtable slot, as the shell's "sdk api
//               shutdown" does, with API_SHUTDOWN_NORMAL and API_SHUTDOWN_REASON_BUTTON (the values its usage text
//               gives; 1 and 1 are what the application passes itself where it makes the call, E143 0x5107f149..5e,
//               D), on the lab task and in lab time: while the call waits, lab time runs to
//               the next event, as an idle slice does. From there the firmware runs: OlyHfwPower's startShutDown, the
//               settings' save, the RAM log's save, the file module's power-off, api_system's power-off sequence with
//               the IO expanders' power-off commands (and the GIO extension's pins, where the body has them), the
//               window's ports and wake word, the sub-CPU's 0x85 power-off over the link
//               (PER_SCPU natively, to S-SCPUDEV or the sub-CPU's own firmware) and, last, 127 into the window's
//               request word. The session ends at the instruction after that write's call (power.off end). Only
//               while the USB cable is in (the sub-CPU's PC13 low, play.mjs USB_IDLE 'in'; E143's default is 'out'):
//               with it out the application calls shutDown(1, 1) itself in the lever's step (E143 from 0x5107f160, X), whose
//               0x50abe7e0 calls startShutDown (power.off start_shutdown), and H-POWER follows that call: the
//               stand-ins below and the end are armed before the lever's step, two observers count the
//               application's shutDown and startShutDown (once each, or an error; in the step, or where the
//               application's power-off waits on a device first in lab time run on after it, SHUTDOWN_WAIT_MS,
//               docs/hle-gaps/4.1.md 4.1.32), and the lab task waits in lab
//               time, as an idle slice, until the last write (docs/hle-gaps/4.10.md 4.10.3). The same follow takes
//               the application's shutDown at an unplug with the lever off from a session kept on (control camapp 3,
//               no USB selection: play.mjs unplug_power_watch, docs/hle-gaps/4.3.md 4.3.43), armed before the
//               unplug's step
//   S-PWRLOG    the RAM log's save to the NAND (2 MiB to its own area): the NAND access is answered done, nothing kept
//               (the controller is not modelled; S-FSNAND keeps the file system's area only)
//   S-FLASHSAVE the settings' save of startShutDown is listed with the DB init's (without S-NVRAM: skipped, as the
//               menu's close is skipped by S-SETSAVE; with it the save runs natively down to the NAND write)
//   H-SCPUPOLL  after its 0x85 the MN polls pin 102 in a loop until the sub-CPU drops it, without an idle point (D):
//               at each poll the sub-CPU acts as at an idle point (A-SCPUDEV-1, A-SCPUM4-1), until the pin is low.
//               On the camera it runs beside the MN; the lab gives it the MN's poll as its point to act (I)
import { MODEL, MODEL_INFO, fact } from '../fw/model.mjs';
import { POWER_OFF_E143, POWER_OFF_LIB, POWER_LATER_E143 } from '../fw/facts.mjs';
import * as IRQ from './irq.mjs';
import { FirmwareError, ISR_CALLER, ISR_SP, disasm, runtime, where } from './hle.mjs';
import * as K from './kernel.mjs';
import { STEP_HOOKS, STORM, WAIT_HOOKS_PER_MS, WAIT_STORM_PER_MS } from './nav.mjs';
import { STORAGE } from './storage.mjs';
import { FLASH_SAVE } from './menu.mjs';
import { EXPECTED_ERRLOG } from './display.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export class PowerError extends FirmwareError {}
class SequenceEnd extends Error {}    // control flow: the firmware reached the power-off's last write

// This body's power-off facts (src/fw/facts.mjs powerOff, in the model's disassembly notation), or null where its
// MODELS entry does not run the power-off natively (power_native)
function powerFacts() {
  if (!MODEL_INFO.power_native) return null;
  const f = fact('power.off', POWER_OFF_E143);
  if (!f) throw new PowerError(`${MODEL}: src/fw/models.mjs gives power_native, but src/fw/facts.mjs powerOff found no power-off in its firmware`);
  return f;
}
export const POWER_OFF = powerFacts();
// the PBH expander's request the GIO extension's write sends (src/fw/facts.mjs POWER_OFF_LIB, with its evidence)
const IOEXP_WRITE = POWER_OFF_LIB.ioexp_write;
// the body expander's request UI_IN's key read sends (E143 0x50055f8c from 0x5014d97a): {+24 its answer's buffer}.
// The task's handler (E143 0x50056462, D) reads the chip's registers 0x0b..0x0e (its table 0x601199f4) one by one:
// a byte 0x7f ends the read, any other goes to the buffer's +2 + i without its bit 7 and the read goes on while bit
// 7 was set; then {+0 0, +1 the count} and the completion flag's bit 1. The keys held are what the chip reports, which
// the lab does not model: S-IOEXP answers with the session's held keys of the group the read fills (held_keys below)
const IOEXP_HELD = POWER_OFF_LIB.ioexp_held, HELD_BUFFER = 24, HELD_READS = 4;

// the lab time the power-off may take, from the shutdown's call to its last write: the run in the lab takes about
// 0.1 s (X); the firmware's own waits on the way end in 1 to 5 s (the IO expanders', PER_SCPU's), so a stuck path
// shows as one of them or as this deadline. Under control camapp 3 startShutDown's TRA 586 waits for the HLS's answer
// up to 10 s itself (0x50af6829: the exec's timeout 10000, then 0xf0000043; D), so this deadline, counted from the
// call, ends first when the components do not answer (docs/hle-gaps/4.3.md 4.3.6)
const POWER_OFF_MS = 10000;
// H-POWER's follow: the lab time after the lever's step in which the application's shutDown may still come, in slices
// of SHUTDOWN_SLICE_MS. A step settles the firmware at one lab time, and the application's power-off can wait on a
// device first: at the dial's Movie the movie standby's TRA 692 asks UI_OUT to close the audio input (op 5), whose
// AUD_EXEC 0x84 ends at the port's next RX slot interrupt, up to 4 ms on (docs/hle-gaps/4.1.md 4.1.32, D). The limit
// is the lab's bound (I), far above that wait
const SHUTDOWN_WAIT_MS = 1000, SHUTDOWN_SLICE_MS = 1;
// the sub-CPU's steps per poll of pin 102 (H-SCPUPOLL), and the polls before the lab gives up on the pin
const POLL_STEPS = 64, POLL_LIMIT = 1000;
// the SCPU window's request word (src/fw/board.mjs scpu.storage), which the power-off's last write sets to 127
const REQUEST_WORD = 0x9c;

// S-IOEXP: the IO expanders' requests, from the bring-up on
export class IoExpanders {
  // lab: the PlayLab; f: power.off ioexp; held_keys: () => the events of the keys held for the body expander's key
  // read (each byte the handler would store, its bit 7 clear), or null where the session gives none (the read refused)
  constructor(lab, f, held_keys = null) {
    this.lab = lab; this.f = f; this.held_keys = held_keys;
    this.taken = [];               // every request taken {expander, cmd, from}
    this.pending = [];             // completions due at the next idle point
    this.log = [];                 // [kind, detail] of every completion, until taken
  }
  install() {
    const lab = this.lab;
    for (const name of ['body', 'pbh']) lab.hook(this.f[name].post, (h, r) => this.request(name, h, r), `S-IOEXP (${name})`);
    lab.lt.idle_steps.push(() => this.idle_step());
  }
  // a request posted to an expander's task (d0 the command, a0 its data or 0), completed at the next idle point
  request(name, h, r) {
    const lab = this.lab, f = this.f, cmd = r.d0 & 0xFFFF, data = r.a0 >>> 0;
    this.taken.push({ expander: name, cmd, from: where(r.mdr) });
    const ev = data !== 0 && name === 'body' && cmd === IOEXP_HELD ? this.held_keys?.() ?? null : null;
    if (data === 0) {
      const flag = lab.sim.read(f[name].flag, 2), id = flag[0] | flag[1] << 8;
      this.pending.push(() => {
        const rc = K.isr_call(lab.lt, K.SVC.iset_flg, { d0: id, d1: 1 });
        if (rc !== K.E_OK) throw new PowerError(`S-IOEXP: iset_flg(${id}, 1) = ${rc}`);
      });
      this.log.push(['ioexp', `${name} request ${cmd} from ${where(r.mdr)}: completed (flag ${id} bit 1)`]);
    } else if (cmd === IOEXP_WRITE) {
      // the GIO extension's write, on either expander (IOEXP_WRITE; the senders E143 0x50056006 body, 0x500541f3 PBH):
      // {+0 the pins' mask, +4 the port (the mask's lowest non-zero byte), +8 the level word (not 0: the pins set),
      // +16 its callback, +20 the callback's argument}. The task calls the callback, where it is not 0, once the
      // chip's write is done (docs/hle-gaps/4.1.md 4.1.25); AUD_MAIN's pin writes pass none (0x50a62dc8)
      const pins = lab.sim.u32(data) >>> 0, word = lab.sim.u32(data + 8) >>> 0, cb = lab.sim.u32(data + 16) >>> 0, arg = lab.sim.u32(data + 20) >>> 0;
      if (cb) this.pending.push(() => lab.calls(disasm(cb), { a0: arg }, ISR_SP, ISR_CALLER, 5000));
      this.log.push(['ioexp', `${name} request ${cmd} (the GIO extension's write, pins ${h8(pins)}, word ${word}) from ${where(r.mdr)}: ${cb ? `its callback ${h8(disasm(cb))}` : 'no callback'}`]);
    } else if (ev !== null) {
      // the key read: the events at the buffer's +2, their count at +1, 0 at +0, then the completion flag's bit 1, as
      // the handler ends (fewer than HELD_READS: the handler stops at the fourth register whatever it holds)
      const buf = lab.sim.u32(data + HELD_BUFFER) >>> 0, flag = lab.sim.read(f.body.flag, 2), id = flag[0] | flag[1] << 8;
      if (ev.length >= HELD_READS || ev.some((e) => e !== (e & 0x7F) || e === 0x7F)) throw new PowerError(`S-IOEXP: the body expander's key read: held key events ${ev.map((e) => h8(e)).join(' ')}: not ${HELD_READS - 1} or fewer of 7 bits`);
      this.pending.push(() => {
        lab.sim.write(buf, Uint8Array.from([0, ev.length, ...ev]));
        const rc = K.isr_call(lab.lt, K.SVC.iset_flg, { d0: id, d1: 1 });
        if (rc !== K.E_OK) throw new PowerError(`S-IOEXP: iset_flg(${id}, 1) = ${rc}`);
      });
      this.log.push(['ioexp', `${name} request ${cmd} (the key read, buffer ${h8(buf)}) from ${where(r.mdr)}: ${ev.length} held (flag ${id} bit 1)`]);
    } else throw new PowerError(`S-IOEXP: ${name} request ${cmd} with data ${h8(data)} from ${where(r.mdr)}: not modelled (the expanders' tasks do not run)`);
    h.finish(r, { d0: 0 });
  }
  // the lab task's idle point (kernel.mjs LabTask idle_steps): the completions due, in interrupt context
  idle_step() {
    if (!this.pending.length) return false;
    K.in_interrupt(this.lab.lt, () => { for (const done of this.pending.splice(0)) done(); });
    return 'ready';
  }
  take_log() { const out = this.log; this.log = []; return out; }
}

// H-PWRSTART (f: power.off pwr)
export function startPowerManager(session, f) {
  const lab = session.lab, dev = lab.scpu_dev, { init } = f, w = lab.sim.read(f.id_word, 2), tid = w[0] | w[1] << 8;
  const entry = [...lab.nk.tasks()].find(([t]) => t === tid)?.[1][0];
  if (entry === undefined || lab.nk.state(tid) !== 0x10) throw new PowerError(`H-PWRSTART: PWR_MAIN's static task ${tid} (the id word ${h8(f.id_word)}): ${entry === undefined ? 'none' : `state 0x${lab.nk.state(tid).toString(16)}`}, not dormant`);
  const f0 = dev.frames.length, e0 = lab.kernel.errors.length;
  lab.step(`H-PWRSTART the power manager's init ${h8(init)} (the boot starter's, before its task)`, () => lab.call(init, null, null, null, 2000000));
  lab.lt.allow.add(entry);
  const [rc] = lab.nk.svc('act_tsk', { d0: tid });
  if (rc !== K.E_OK) throw new PowerError(`H-PWRSTART: act_tsk(${tid}) = ${rc}`);
  session.settle('H-PWRSTART');
  const frames = dev.frames.slice(f0), errlog = lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c, , , w]) => `${h8(c)} from ${w}`);
  const unanswered = frames.filter((x) => (Number(x.cmd) & 0x80) && !x.reply);
  if (lab.nk.state(tid) !== 0x4 || unanswered.length || errlog.length) {
    throw new PowerError(`H-PWRSTART: after the power manager's start: task ${tid} state 0x${lab.nk.state(tid).toString(16)}, frames ${JSON.stringify(frames)}, errlog ${JSON.stringify(errlog)}: not waiting with its requests answered`);
  }
  lab.pwr_main_tid = tid;                                                         // H-PWRSEND (menu.mjs): its queue's sends go to it
  return { tid, frames, later: null };
}

// H-PWRLATER (opt-in, power_later 'on' or OM_POWER_LATER=on; docs/hle-gaps/4.7.md 4.7.6, 4.7.10 and 4.7.16): the
// boot's two later inits of the power manager (fact 'power.later', src/fw/facts.mjs powerLater; E143's 0x50044ed7,
// called from 0x50024d43: the source check {0x10, 2} through the task's handler, then UI_IN's and the timer API's
// calls; and 0x50044f7d, from 0x501e9943: {0x10, 2} again, event 9 posted to queue 10, 0x5002cdb7(0x61125841), then
// the setters of C and A) on the lab task. The play bring-up runs them after H-DPCINIT (with the native lens, after
// the lens's bring-up), as the boot runs them after its head's deferred-call init and the lens init (4.6.5's table,
// 1_J): the source check reads the body's temperature through the A/D driver, whose request completes through a
// deferred call (0x500503d4, IRQ 53) both through the converter (H-ADINIT, src/lab/play.mjs; 4.7.20) and, without the
// driver's init (the mutant no-adinit), on its 'no channel' path, so without the deferred calls' handlers the lab task
// waits for good (4.7.16, X). The second init's battery
// check sends the sub-CPU 0x11, which S-SCPUDEV refuses and the sub-CPU's own firmware (OM_EMU_SCPU=native) answers.
// Checked: each init returns, PWR_MAIN waits again, no errlog in the inits' window, and after the second A and C are 1.
// tid: PWR_MAIN's task
export function laterInits(session, tid) {
  const lab = session.lab, dev = lab.scpu_dev, dpc = lab.sim.m.devices.dpc, f = fact('power.later', POWER_LATER_E143), out = [];
  if (!dpc || !dpc.cfg.irqs.every((n) => lab.sim.u32(IRQ.HANDLER_TABLE + 4 * n))) {
    throw new PowerError('H-PWRLATER: the deferred calls\' handlers are not attached (H-DPCINIT): the source check\'s A/D request would complete through a deferred call nothing runs');
  }
  for (const init of [f.early, f.late]) {
    const f0 = dev.frames.length, e0 = lab.kernel.errors.length;
    try {
      lab.step(`H-PWRLATER the power manager's later init ${h8(init)}`, () => lab.call(init, null, null, null, 2000000));
      session.settle('H-PWRLATER');
    } catch (e) {
      if (e instanceof FirmwareError) throw new PowerError(`H-PWRLATER: ${h8(init)}: ${e.message.split('\n')[0].replace(/^H-PWRLATER: /, '')}`);
      throw e;
    }
    const errlog = lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c, , , w]) => `${h8(c)} from ${w}`);
    out.push({ init: h8(init), frames: dev.frames.slice(f0), errlog, state: lab.nk.state(tid) });
    if (lab.nk.state(tid) !== 0x4 || errlog.length) throw new PowerError(`H-PWRLATER: after ${h8(init)}: PWR_MAIN (task ${tid}) state 0x${lab.nk.state(tid).toString(16)}, errlog ${JSON.stringify(errlog)}: not waiting with no errlog`);
  }
  const a = lab.sim.read(f.a, 1)[0], c = lab.sim.read(f.c, 1)[0];
  if (a !== 1 || c !== 1) throw new PowerError(`H-PWRLATER: after ${h8(f.late)}: A (${h8(f.a)}) ${a}, C (${h8(f.c)}) ${c}, not both 1`);
  if (lab.env?.power_later_log) console.error('H-PWRLATER', JSON.stringify(out));
  return out;
}

// H-POWER after the lever's off: S-SHUTDOWN to the power-off's last write, or (follow) the application's own
// shutdown followed to it
export class PowerOff {
  // session: the PlaySession, whose lab runs PER_SCPU over the link, the power manager (H-PWRSTART) and, on a body with
  // IO expanders, S-IOEXP; f: the body's power.off facts; follow: the application calls shutDown itself at the lever's
  // off (a session started with no USB cable, play.mjs USB_IDLE 'out'; docs/hle-gaps/4.10.md 4.10.3) or at an unplug
  // with the lever off (docs/hle-gaps/4.3.md 4.3.43), so the lab arms the power-off's stand-ins before that step (arm)
  // and runs lab time to the last write instead of calling shutDown
  constructor(session, f, { follow = false } = {}) {
    this.s = session; this.lab = session.lab; this.f = f; this.follow = follow;
    this.link = this.lab.scpu_link;
    this.ioexp = session.ioexp;
    if (!this.link || !session.power_manager || !this.ioexp !== !f.ioexp) throw new PowerError('S-SHUTDOWN: the power-off needs PER_SCPU over the link (H-SCPUSTART), the power manager (H-PWRSTART) and, with IO expanders, their stand-in (S-IOEXP)');
    if (follow && f.start_shutdown === undefined) throw new PowerError(`H-POWER: ${MODEL}'s power.off gives no start_shutdown (src/fw/facts.mjs powerOff; a port made before 2026-11-24): the application's own shutdown cannot be followed`);
    this.polls = 0;                // H-SCPUPOLL: pin 102 polls
    this.log = [];                 // [kind, detail] of every stand-in action, in order
    this.calls = [];               // (follow) the application's calls of shutDown and startShutDown, in order
    this.running = false;          // run() waits for the last write
    this.armed = false;
    this.at = { object: f.shutdown.object, entry: f.shutdown.entry, save: f.flash_save, log: f.log.ret, end: f.end, poll: f.poll.at, start: f.start_shutdown };
  }
  // The power-off's stand-ins installed; with follow also observers of the application's shutDown and startShutDown,
  // before the step in which the application calls them (the lever's off with no cable, or an unplug with the lever
  // off, play.mjs unplug_power_watch; X, E143: from 0x5107f160 shutDown 0x50afd2d7, whose 0x50abe7e0 calls
  // startShutDown 0x50af654b). Armed again with again (play.mjs power_arm: a follow armed at an unplug that made no
  // power-off, then the next step it is armed for), only the record's marks are taken again
  arm(again = false) {
    if (this.armed && !again) return;
    const lab = this.lab, ioexp = this.ioexp;
    ioexp?.take_log();
    // what the power-off's record counts from: the link's frames and pins, lab time, the error log, the expanders'
    // requests (with follow from before the step, where the application's shutdown starts)
    this.marks = { f0: this.link.dev.frames.length, t0: lab.lab_time(), e0: lab.kernel.errors.length, x0: ioexp?.taken.length ?? 0, p0: lab.sim.m.devices.linkpins.log.length };
    if (this.armed) return;
    this.armed = true;
    this.install(this.at);
    if (!this.follow) return;
    const at = this.at;
    // (beside a hook already at the entry: the unplug's refusal, play.mjs unplug_power_watch, or a test's observer)
    const watch = (address, fn, name) => {
      if (lab.hooks.has(runtime(address))) lab.wrap(address, (prev) => (h, r) => { fn(r); return prev(h, r); });
      else lab.observe(address, (l, r) => fn(r), name);
    };
    watch(at.entry, (r) => this.calls.push({ fn: 'shutDown', from: where(r.mdr), lab_ns: lab.lab_time(), mode: r.d0 >>> 0, reason: r.d1 >>> 0 }), 'obs-shutdown');
    watch(at.start, (r) => this.calls.push({ fn: 'startShutDown', from: where(r.mdr), lab_ns: lab.lab_time() }), 'obs-start-shutdown');
  }
  run() {
    const lab = this.lab, sd = this.f.shutdown, ioexp = this.ioexp, at = this.at, follow = this.follow;
    const count = (name) => this.calls.filter((c) => c.fn === name).length;
    if (follow && !this.armed) throw new PowerError('H-POWER: the follow of the application\'s shutdown was not armed before the lever\'s step');
    this.arm();
    const dev = this.link.dev, pins = lab.sim.m.devices.linkpins, { f0, t0, e0, x0, p0 } = this.marks;
    let fn = null, obj = null, ended = false;
    this.waited_ns = 0;
    if (follow) {
      // the application's own calls: shutDown once, and startShutDown once from it (counted again at the end), in the
      // step it was armed for or in lab time run on after it, as an idle slice runs it (SHUTDOWN_WAIT_MS: the
      // application's power-off waiting on a device first); the power-off may reach its last write in that time
      if (count('shutDown') === 0 && this.s.opts?.mutant !== 'no-shutdown-wait') {   // (the mutant: the step alone)
        const t1 = lab.lab_time(), wait_end = t1 + SHUTDOWN_WAIT_MS * 1e6;
        lab.step_storm = STORM + Math.ceil(SHUTDOWN_WAIT_MS * WAIT_STORM_PER_MS);
        this.running = true;
        try {
          while (count('shutDown') === 0 && lab.lab_time() < wait_end) {
            lab.lt.elapse_until(Math.min(wait_end, lab.lab_time() + SHUTDOWN_SLICE_MS * 1e6), () => lab.lab_time(), (t) => lab.run_to_event(t), STEP_HOOKS * 4 + SHUTDOWN_SLICE_MS * WAIT_HOOKS_PER_MS);
            if (this.s.camapp?.started) this.s.camapp.tick();   // the stand-ins' replies after each slice, as after an idle slice
          }
        } catch (e) {
          if (!(e instanceof SequenceEnd)) throw e;
          ended = true;
        } finally { this.running = false; }
        this.waited_ns = lab.lab_time() - t1;
      }
      if (count('shutDown') !== 1 || count('startShutDown') > 1) throw new PowerError(`H-POWER: the application called shutDown ${count('shutDown')} and startShutDown ${count('startShutDown')} times in the step it was armed for (the lever's off with no USB cable, or an unplug with the lever off) and the ${SHUTDOWN_WAIT_MS} ms of lab time after it (${JSON.stringify(this.calls)}), not once each`);
    } else {
      obj = lab.call(at.object, null, null, null, 200000).a0 >>> 0;
      fn = disasm(lab.sim.u32(lab.sim.u32(obj) + 4 * sd.slot));
      if (fn !== at.entry) throw new PowerError(`S-SHUTDOWN: the CameraCommon object ${h8(obj)}'s slot ${sd.slot} is ${h8(fn)}, not shutDown ${h8(at.entry)}`);
    }
    // the deadline counts from the shutDown call: the lab's, or the application's in the lever's step
    const deadline = (follow ? this.calls[0].lab_ns : t0) + POWER_OFF_MS * 1e6, lt = lab.lt, previous = lt.on_idle, settling = lt.settling;
    const limit = STEP_HOOKS * 4 + POWER_OFF_MS * WAIT_HOOKS_PER_MS;
    lab.step_storm = STORM + Math.ceil(POWER_OFF_MS * WAIT_STORM_PER_MS);
    // not a lab step: a step is a display run, where a sleep is the lab clock's (menu.mjs in_display_run), and here the
    // firmware's tasks sleep natively while the lab task waits, as in an idle slice (kernel.mjs elapse_until, which the
    // follow uses itself: the lab task only waits there); the firmware's error log is checked as a step's is
    this.running = true;
    if (!follow) { lt.on_idle = () => this.idle(deadline); lt.settling = true; }
    try {
      // (ended: the last write came while the application's shutDown was waited for)
      if (follow && !ended) lt.elapse_until(deadline, () => lab.lab_time(), (t) => lab.run_to_event(t), limit);
      else if (!follow) lab.calls(fn, { a0: obj, d0: sd.mode, d1: sd.reason }, undefined, undefined, limit);
    } catch (e) {
      if (!(e instanceof SequenceEnd)) throw e;
      ended = true;
    } finally {
      this.running = false;
      if (!follow) { lt.on_idle = previous; lt.settling = settling; }
    }
    const who = follow ? 'H-POWER (the application\'s shutdown)' : 'S-SHUTDOWN';
    const errlog = lab.kernel.errors.slice(e0), unexpected = errlog.filter(([c]) => !EXPECTED_ERRLOG.has(c));
    const logged = unexpected.map(([c, , , caller]) => `${h8(c)} from ${caller}`).join('; ');
    // (the follow's wait ends at the deadline itself: that comes first, with what the firmware logged on the way)
    if (follow && !ended) throw new PowerError(`${who}: the power-off had not reached its last write (${h8(at.end)}) ${POWER_OFF_MS} ms after the application's shutDown; errlog ${logged || 'none'}; tasks ${JSON.stringify([...lab.task_states()])}`);
    if (unexpected.length) throw new PowerError(`${who}: firmware error log: ${logged}`);
    if (!ended) throw new PowerError(`S-SHUTDOWN: shutDown returned without the power-off's last write (${h8(at.end)})`);
    if (follow && count('startShutDown') !== 1) throw new PowerError(`${who}: startShutDown called ${count('startShutDown')} times by the power-off's end, not once`);
    if (ioexp?.pending.length) throw new PowerError(`S-IOEXP: ${ioexp.pending.length} completion(s) still due at the power-off's end`);
    return {
      lab_ns: [t0, lab.lab_time()], frames: dev.frames.slice(f0), pins: pins.log.slice(p0).map(([n, v]) => `${n} ${v}`), ready: pins.level.ready,
      scpu: { state: dev.state, power: dev.power ?? null }, request_word: lab.sim.m.devices.scpu.reg[REQUEST_WORD >> 2],
      ioexp: ioexp?.taken.slice(x0) ?? [], polls: this.polls, errlog: errlog.map(([c]) => h8(c)), log: [...this.log, ...(ioexp?.take_log() ?? [])],
      ...(follow && { follow: this.calls.map((c) => ({ ...c })) }), ...(this.waited_ns && { shutdown_wait_ns: this.waited_ns }),
    };
  }
  // the lab task's idle point while shutDown waits (after the idle steps, the sub-CPU's and S-IOEXP's): lab time to the
  // next event
  idle(deadline) {
    const lab = this.lab;
    if (lab.lab_time() < deadline) { lab.run_to_event(deadline); return 'again'; }
    throw new PowerError(`S-SHUTDOWN: the power-off had not reached its last write after ${POWER_OFF_MS} ms of lab time; tasks ${JSON.stringify([...lab.task_states()])}`);
  }
  install(at) {
    const lab = this.lab, f = this.f;
    // S-FLASHSAVE: the settings' save of startShutDown listed (with S-NVRAM, menu.mjs, it runs natively)
    (lab.flash_save_listed ??= new Set()).add(at.save);
    if (lab.hooks.has(runtime(FLASH_SAVE))) lab.wrap(FLASH_SAVE, (prev) => (h, r) => {
      if (disasm(r.mdr) === at.save) this.log.push(['flashsave', `the settings' save from ${where(r.mdr)} skipped`]);
      return prev(h, r);
    });
    // S-PWRLOG: the RAM log's NAND write
    const nand = STORAGE?.nand.access ?? null;
    if (nand === null) throw new PowerError('S-PWRLOG: the body gives no NAND access (src/fw/facts.mjs fileSystem storage.nand)');
    const [area, size] = f.log.nand;
    const log = (prev) => (h, r) => {
      if (disasm(r.mdr) !== at.log) return prev(h, r);
      if ((r.a1 >>> 0) !== area || (r.d0 >>> 0) !== size || (r.d1 >>> 0) !== STORAGE.nand.write) throw new PowerError(`S-PWRLOG: NAND access 0x${(r.d1 >>> 0).toString(16)} of ${r.d0 >>> 0} bytes at ${h8(r.a1)} from ${where(r.mdr)}: not the RAM log's write of ${size} bytes at ${h8(area)}`);
      this.log.push(['pwrlog', `the RAM log's ${size} bytes from ${h8(r.a0)} to the NAND at ${h8(area)}: answered, not kept`]);
      return h.finish(r, { d0: 0 });
    };
    if (lab.hooks.has(runtime(nand))) lab.wrap(nand, log, 'S-PWRLOG');
    else lab.hook(nand, log((h, r) => lab.passthrough(r)), 'S-PWRLOG');
    // H-SCPUPOLL
    const pins = lab.sim.m.devices.linkpins, dev = this.link.dev;
    lab.hook(at.poll, (h, r) => {
      this.polls += 1;
      for (let k = 0; k < POLL_STEPS && pins.level.ready; k++) if (!dev.step()) break;
      if (pins.level.ready && this.polls >= POLL_LIMIT) throw new PowerError(`H-SCPUPOLL: pin ${f.poll.pin} still high after ${this.polls} polls: the sub-CPU did not stop its link after the power-off's 0x85 (${dev.state}, ${dev.power ?? '?'})`);
      lab.passthrough(r);
    }, 'H-SCPUPOLL');
    // the end: past the call of the window's last write
    lab.hook(at.end, () => { this.log.push(['end', `${h8(at.end)}: the window's request word ${h8(lab.sim.m.devices.scpu.reg[REQUEST_WORD >> 2])}`]); throw new SequenceEnd(); }, 'H-POWER (the power-off\'s end)');
  }
}
