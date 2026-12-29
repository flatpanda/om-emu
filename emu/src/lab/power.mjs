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
//   S-IOEXP     (since 2026-12-24 with ioexp_task off, or a mutant that takes away what the tasks need: play.mjs
//               ioexpTaskOn; else the tasks run natively, H-IOEXPTASK and H-IOEXPPBH)
//               the IO expanders' tasks, PER_IOEXP and PER_IOEXP_PBH, do not run (their PER_SIO channels, their chips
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
//               are not modelled (docs/hle-gaps/4.7.md 4.7.27). With H-IOEXPIRQ (play.mjs) the body expander's keys
//               after that read: the chip's event FIFO and its line (A-IOEXP-1, KeyscanChip below), the IRQ 320
//               callback's post of the task's event 4 taken at the interrupt send, and the task's handler for it run
//               on the lab task with its register accesses answered from the chip's model (keys_install; 4.7.31). What
//               the expanders' pins do is not modelled; any other request stops the session. A body whose power-off
//               sends no expander a command (E147) has none in the lab
//   S-SHUTDOWN  with the USB cable in under camapp 1 or 2 (E146's and E147's idle, E143's with usb_idle in or after a
//               plug; play.mjs usbIdle, shutdown_stands_in; under control camapp 3, the default of E143, E146
//               and E147, the lab makes no power-off there, as the firmware makes none: play.mjs power_kept_on, docs/hle-gaps/4.3.md 4.3.32) the lever's off reaches the application as OLY_POWER_SW_ON: UI_IN's level getter 0x5014c015 answers the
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
//               the application's shutDown at an unplug (control camapp 3, no USB selection: play.mjs unplug_power,
//               docs/hle-gaps/4.3.md 4.3.43, 4.3.124), armed before the unplug's step; with the lever on the firmware
//               declines that one and the camera stays on
//   S-PWRLOG    the save of ICTLOG, the log of use (2 MiB of RAM to 0x4e820000): the NAND access is answered done, nothing kept
//               (the controller is not modelled; S-FSNAND keeps the file system's area only)
//   S-FLASHSAVE the settings' save of startShutDown is listed with the DB init's (without S-NVRAM: skipped, as the
//               menu's close is skipped by S-SETSAVE; with it the save runs natively down to the NAND write)
//   H-SCPUPOLL  after its 0x85 the MN polls pin 102 in a loop until the sub-CPU drops it, without an idle point (D):
//               at each poll the sub-CPU acts as at an idle point (A-SCPUDEV-1, A-SCPUM4-1), until the pin is low.
//               On the camera it runs beside the MN; the lab gives it the MN's poll as its point to act (I)
import { MODEL, MODEL_INFO, fact } from '../fw/model.mjs';
import { POWER_OFF_E143, POWER_OFF_LIB, POWER_LATER_E143 } from '../fw/facts-const.mjs';
import { ruleOf } from '../fw/rules.mjs';
import * as IRQ from './irq.mjs';
import { FirmwareError, ISR_CALLER, ISR_SP, disasm, runtime, where } from './hle.mjs';
import * as K from './kernel.mjs';
import { STEP_HOOKS, STORM, WAIT_HOOKS_PER_MS, WAIT_STORM_PER_MS } from './nav.mjs';
import { STORAGE } from './storage.mjs';
import { FLASH_SAVE } from './menu.mjs';
import { EXPECTED_ERRLOG } from './display.mjs';
import { isTrace } from './ismcu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesHex } from '../util/bytes.mjs';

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
// call, ends first when the components do not answer (docs/hle-gaps/4.3a.md 4.3.6)
const POWER_OFF_MS = 10000;
// H-POWER's follow: the lab time after the lever's step in which the application's shutDown may still come, in slices
// of SHUTDOWN_SLICE_MS. A step settles the firmware at one lab time, and the application's power-off can wait on a
// device first: at the dial's Movie the movie standby's TRA 692 asks UI_OUT to close the audio input (op 5), whose
// AUD_EXEC 0x84 ends at the port's next RX slot interrupt, up to 4 ms on (docs/hle-gaps/4.1.md 4.1.32, D). The limit
// is the lab's bound (I), far above that wait. With a Bluetooth start under way (camapp.mjs S-WIFIMNGR: the pairing page,
// the failed start's answer 5 s on) the application's shutDown comes after that answer only (X, E143, E146 and E147), so
// the limit counts from the last answer due. WIFI_WAIT_MAX_MS bounds that: a manager that starts the Bluetooth again at
// each failure has always a next answer due (E147's repeat of command 12, wifimgr.mjs A-WIFIPERMIT). The longest wait
// known is 10 s, E143's (5 s to the answer, 4 s for the stop after it and the 1 s), and the bound is the lab's (I)
const SHUTDOWN_WAIT_MS = 1000, SHUTDOWN_SLICE_MS = 1, WIFI_WAIT_MAX_MS = 20000;
// the sub-CPU's steps per poll of pin 102 (H-SCPUPOLL), and the polls before the lab gives up on the pin
const POLL_STEPS = 64, POLL_LIMIT = 1000;
// shutDown's reasons by number (its second argument): the usage text of the firmware's shell command names them
// (the same on E143, E146 and E147, D; docs/hle-gaps/4.9.md 4.9.15)
export const SHUTDOWN_REASONS = ['', 'BUTTON', 'DAMAGE', 'USB', 'DEEP_SLEEP', 'NOBATTERY', 'FORCE', 'INTERVAL_SHOOTING', 'PROCESS_END',
  'PARAMETER', 'POWER_SAVING_DEEP_SLEEP', 'WRITE_BCK', 'OTHER', 'EASY_TRANS'];
// the SCPU window's request word (src/fw/board.mjs scpu.storage), which the power-off's last write sets to 127
const REQUEST_WORD = 0x9c;

// S-IOEXP: the IO expanders' requests, from the bring-up on
export class IoExpanders {
  // lab: the PlayLab; f: power.off ioexp; held_keys: () => the events of the keys held for the body expander's key
  // read (each byte the handler would store, its bit 7 clear), or null where the session gives none (the read refused);
  // names: the expanders whose requests it takes (with H-IOEXPTASK none: both expanders' tasks run, play.mjs
  // ioexp_task_bring_up and ioexp_pbh_bring_up)
  constructor(lab, f, held_keys = null, names = ['body', 'pbh']) {
    this.lab = lab; this.f = f; this.held_keys = held_keys; this.names = names;
    this.label = 'S-IOEXP';
    this.taken = [];               // every request taken {expander, cmd, from}
    this.pending = [];             // completions due at the next idle point
    this.log = [];                 // [kind, detail] of every completion, until taken
  }
  install() {
    const lab = this.lab;
    for (const name of this.names) lab.hook(this.f[name].post, (h, r) => this.request(name, h, r), `${this.label} (${name})`);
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
  // ---- the body expander's keys (keys_install, from play.mjs ioexp_irq_bring_up; docs/hle-gaps/4.7.md 4.7.31): the
  // chip's event FIFO and its interrupt line, on a body whose PER_SCPU port takes the line (E143's port 4). k: the
  // path ioexpKeyPath reads ({callback, send, send_ret, queue, access, handler, event}); line(low): the lab's level of
  // the line (play.mjs: port 4 through the SCPU's doorbell). The task's event 4 the IRQ 320 callback posts is taken
  // at its send (S-IOEXP: the task does not run) and run by run_event, on the lab task, through the state machine's
  // own handler, whose register accesses the chip model answers (A-IOEXP-1)
  keys_install(k, line) {
    const lab = this.lab;
    this.keys = { ...k, chip: new KeyscanChip(), due: 0, running: false, runs: 0, reads: [], line };
    lab.hook(k.send, (h, r) => this.key_send(h, r), "S-IOEXP (the body expander's event)");
    lab.hook(k.access, (h, r) => this.key_access(h, r), "S-IOEXP (the body expander's registers)");
  }
  // events into the chip's FIFO (each the byte the FIFO read hands on: bit 7 the level, bits 6..4 the byte, 3..0 the
  // bit), its line low while it holds any
  key_events(events) {
    const k = this.keys;
    for (const e of events) k.chip.push(e);
    k.line(k.chip.line_low());
  }
  // the interrupt send (E143 0x50057336: a0 {+0 the message, +4 its size}, d0 the queue's id): only the IRQ 320
  // callback's post of the task's event, {u16 event, u16 the task's id, u16 0xff} to the task's queue (E143
  // 0x50057c47..0x50057c68)
  key_send(h, r) {
    const k = this.keys, sim = this.lab.sim, msg = sim.u32(r.a0) >>> 0, size = sim.u32(r.a0 + 4) >>> 0;
    const h16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const ev = h16(msg), tid = h16(msg + 2), extra = h16(msg + 4), id = h16(k.queue), task = h16(k.task);
    if ((r.mdr >>> 0) !== k.send_ret || size !== 8 || ev !== k.event || tid !== task || extra !== 0xFF || (r.d0 & 0xFFFF) !== id) {
      throw new PowerError(`S-IOEXP: the body expander's interrupt send from ${where(r.mdr)}: message ${where(msg)} of ${size} bytes {${ev}, ${tid}, ${extra}} (the task ${task}), queue ${r.d0 & 0xFFFF} (${id}): only the IRQ 320 callback's event ${k.event} (${where(k.send_ret)}) is modelled`);
    }
    if (k.due) throw new PowerError(`S-IOEXP: the body expander's event ${k.event} posted again before the last one ran`);
    k.due = 1;
    this.log.push(['ioexp', `body event ${k.event} from ${where(r.mdr)} (the IRQ 320 callback): due`]);
    h.finish(r, { d0: 0 });
  }
  // the driver's register access (E143 0x50056c3b: a0 the transfer record {+0 u8 the operation, 0x41 a read, +8 the
  // register, +12 the byte's buffer}, its transfer and its wait): a read of the chip's model while run_event runs
  key_access(h, r) {
    const k = this.keys, sim = this.lab.sim, rec = r.a0 >>> 0, op = sim.read(rec, 1)[0], reg = sim.u32(rec + 8) >>> 0, buf = sim.u32(rec + 12) >>> 0;
    if (!k.running || op !== 0x41) throw new PowerError(`S-IOEXP: the body expander's register access from ${where(r.mdr)} (operation 0x${op.toString(16)}, register 0x${reg.toString(16)}): only the reads of its event ${k.event}'s handler are modelled`);
    const v = k.chip.read(reg);
    sim.write(buf, Uint8Array.of(v));
    k.reads.push([reg, v]);
    h.finish(r, { d0: 0 });
  }
  // the task's event, due: its state 1's handler for it (E143 0x500565cc) on the lab task, as the task would run it;
  // the line then at the chip's level (high: the reads emptied the FIFO)
  run_event() {
    const k = this.keys, lab = this.lab;
    if (k.due !== 1) throw new PowerError(`S-IOEXP: the body expander's line is low and its event ${k.event} was not posted (IRQ 320 and its callback ${where(runtime(k.callback))})`);
    k.due = 0; k.running = true; k.reads = [];
    try { lab.calls(k.handler, null, undefined, undefined, 2000000); } finally { k.running = false; }   // (the dispatch calls it: calls)
    k.runs++;
    k.line(k.chip.line_low());     // (the CPU samples the line at its idle point: the level after the reads, I)
    if (k.chip.fifo.length) throw new PowerError(`S-IOEXP: the body expander's FIFO still holds ${k.chip.fifo.map((e) => h8(e)).join(' ')} after its handler`);
    this.log.push(['ioexp', `body event ${k.event}: handler ${where(runtime(k.handler))}, reads ${k.reads.map(([g, v]) => `${g.toString(16)}=${v.toString(16)}`).join(' ')}`]);
    return k.reads;
  }
}

// A-IOEXP-1: the body expander's chip as its driver's event path reads it (E143 0x500565cc, 0x50056f74; D unless
// tagged): register 0x91, whose bit 6 sends the handler to the FIFO read and whose bit 0 to the GPIO path (0x50056f03),
// read before and after, the read looping while bit 6 stays set with nothing written between (so bit 6 clears when
// the FIFO is read empty, I); register 0x07, whose bit 3 is the FIFO read's error (the recovery 0x50056ed8); register
// 0x10, the FIFO, read until (b & 0x7f) == 0x7f (each read the next event, I: the reader reads one register up to nine
// times). The model: 0x91 = 0x40 while the FIFO holds an event, else 0; 0x07 = 0; 0x10 = the next event, else 0x7f;
// the line (the IRQ 320 port, active low, 4.7.2) low while the FIFO holds an event (I). Any other register, more than
// FIFO_DEPTH events (the reader's error at its ninth, 0x50056ffc) or an event of 0x7f stops the session
export const FIFO_DEPTH = 8;
export class KeyscanChip {
  constructor() { this.fifo = []; }
  push(e) {
    if ((e & 0x7F) === 0x7F || e !== (e & 0xFF)) throw new PowerError(`A-IOEXP-1: the body expander's event 0x${e.toString(16)}: not a byte other than the FIFO's end`);
    if (this.fifo.length >= FIFO_DEPTH) throw new PowerError(`A-IOEXP-1: the body expander's FIFO holds ${FIFO_DEPTH} events already (its reader's error at the ninth is not modelled)`);
    this.fifo.push(e);
  }
  line_low() { return this.fifo.length > 0; }
  read(reg) {
    if (reg === 0x91) return this.fifo.length ? 0x40 : 0;
    if (reg === 0x07) return 0;
    if (reg === 0x10) return this.fifo.length ? this.fifo.shift() : 0x7F;
    throw new PowerError(`A-IOEXP-1: the body expander's register 0x${reg.toString(16)}: not modelled (0x07, 0x10, 0x91 are)`);
  }
}

// The body expander's key path in the run-time image (play.mjs ioexp_irq_bring_up; docs/hle-gaps/4.7.md 4.7.31), from
// the body's src/fw/models.mjs ioexp_irq (E143's here), each checked against its bytes: the driver's init registers its IRQ 320
// callback, `mov cb,a0; call register` (E143 0x50057bec: 0x60078c27 = 0x50057c07, register the SCPU port's 0x5004ded1);
// the callback: `btst m,d0` on the kept events (+0x15), `mov m,d0; call clear` (+0x1a), `btst m,d2` on the port byte
// (+0x24, then bne: a high line posts nothing), `mov event,d0; movhu d0,(16,sp)` (+0x40), `movhu (task),d0` (+0x45,
// the task's id word, at the message's +2), `movhu (queue),d0` (+0x55),
// `call send` (+0x61, E143 0x50057336); the task's state machine: its description `mov desc,d0` (E143 0x50056bcd)
// and request map `mov map,d0` (0x50056bd9), whose row for state 1 and the event is the handler (E143 0x500565cc,
// run-time 0x600775ec); the handler's first access `call access` (+0x23, E143 0x50056c3b). f: the body's ioexp_irq;
// register: its scpu_port register. Returns {callback, mask, event, task, queue, send, send_ret, handler, access}
export function ioexpKeyPath(sim, f, register) {
  const u8 = (a) => sim.read(a, 1)[0], u32 = (a) => sim.u32(a) >>> 0, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
  const rel32 = (p) => (p + (sim.u32(p + 1) | 0)) >>> 0, rel16 = (p) => (p + (u16(p + 1) << 16 >> 16)) >>> 0;
  const bad = (what) => { throw new PowerError(`S-IOEXP: the body expander's key path: ${what}`); };
  const at = runtime(f.register_at), cb = runtime(f.callback);
  if (u8(at) !== 0xFC || u8(at + 1) !== 0xDC || u32(at + 2) !== cb || u8(at + 6) !== 0xDD || rel32(at + 6) !== runtime(register)) {
    bad(`${where(at)} is not mov ${where(cb)},a0; call ${where(runtime(register))}`);
  }
  const mask = u8(cb + 0x17), is = (o, ...b) => b.every((x, i) => u8(cb + o + i) === x);
  if (!is(0x15, 0xF8, 0xEC, mask) || !is(0x1A, 0x80, mask) || !is(0x24, 0xF8, 0xEE, mask, 0xC9) || !is(0x40, 0x80) || !is(0x42, 0xF8, 0x93, 0x10) || !is(0x45, 0xFC, 0xAC) || !is(0x55, 0xFC, 0xAC) || !is(0x61, 0xCD) || (mask & (mask - 1)) || !mask) {
    bad(`its callback ${where(cb)} is not E143's 0x50057c07 at +0x15, +0x1a, +0x24, +0x40, +0x45, +0x55, +0x61`);
  }
  const event = u8(cb + 0x41), task = u32(cb + 0x47), queue = u32(cb + 0x57), send = rel16(cb + 0x61), send_ret = cb + 0x66;
  const d = runtime(f.state_desc), m = runtime(f.state_map);
  if (u8(d) !== 0xFC || u8(d + 1) !== 0xCC || u8(m) !== 0xFC || u8(m + 1) !== 0xCC) bad(`${where(d)} / ${where(m)} are not the state machine's mov imm,d0`);
  const desc = u32(d + 2), map = u32(m + 2), table = u32(desc + 12), row = table + (1 * 12 + u16(map + 2 * event)) * 8, handler = u32(row);
  if (u8(row + 4) !== 1 || u8(handler + 0x23) !== 0xCD) bad(`state 1's row for event ${event} (${where(row)}): handler ${where(handler)} to state ${u8(row + 4)}, not one that stays in 1 and calls the access at +0x23`);
  return { callback: disasm(cb), mask, event, task, queue, send: disasm(send), send_ret, handler: disasm(handler), access: disasm(rel16(handler + 0x23)) };
}

// The PBH expander's driver init in the run-time image (H-IOEXPPBH, play.mjs ioexp_pbh_bring_up; docs/hle-gaps/4.7.md
// 4.7.51): the boot's task starter calls it right after the body expander's (E143 0x50024095 `call 0x50055e10`, then
// 0x5002409c `call 0x500540fc`; E146 0x50024172, then 0x50055b7e): the one call (dd rel32) of `init` (a disassembly
// address) in the image, and the target of the call that follows it. Then the init's own load of its task's id word,
// `movhu (id),d0; mov sp,a2; exth d0; call` at +0x63. Returns {init, task: the id word}; refuses on none or two
export function ioexpPbhInit(image, base, init) {
  const dv = new DataView(image.buffer, image.byteOffset, image.byteLength), want = runtime(init), at = [];
  const target = (i) => (base + i + dv.getInt32(i + 1, true)) >>> 0;
  for (let i = image.indexOf(0xDD); i >= 0 && i + 14 <= image.length; i = image.indexOf(0xDD, i + 1)) if (target(i) === want) at.push(i);
  if (at.length !== 1 || image[at[0] + 7] !== 0xDD) throw new PowerError(`H-IOEXPPBH: ${at.length} calls of the body expander's init ${h8(init)}${at.length === 1 ? ', the next instruction no call' : ''}: the PBH expander's init is not read`);
  const pbh = target(at[0] + 7), o = pbh - base + 0x63;
  if (dv.getUint16(o) !== 0xFCAC || image[o + 6] !== 0x3E || image[o + 7] !== 0x18 || image[o + 8] !== 0xDD) throw new PowerError(`H-IOEXPPBH: ${where(pbh)} does not load its task's id and start it at +0x63 (${bytesHex(image.subarray(o, o + 9))})`);
  return { init: disasm(pbh), task: dv.getUint32(o + 2, true) };
}

// The MN's sleep and wake of the sub-CPU (E143 0x5005cf4e(0) and (1); docs/hle-gaps/4.7.md 4.7.62), read from the image:
// {fn, wake, sleep}, the two polls of the ready pin: the wake's, `mov pin,d0; call the pin's read; cmp 1,d0; beq; inc d2;
// cmp d3,d2; bcs` back to it (0x5005cf98, at most 10,000,000 times), and after its 0x85 the sleep's, `...; cmp 0,d0; bne`
// back to it, with no end (0x5005d033). Refuses on none or two
export function scpuSleepOf(image, pin) {
  const has = (o, bytes) => bytes.every((b, k) => image[o + k] === b), read = (o) => image[o] === 0x80 && image[o + 1] === pin && has(o + 2, [0xDD]) && has(o + 7, [0x00, 0x04, 0xA0]);
  const wakes = [];
  for (let o = image.indexOf(0x80); o >= 0 && o + 0x100 < image.length; o = image.indexOf(0x80, o + 1)) if (read(o) && has(o + 10, [0x01, 0xC8, 0x06, 0x48, 0xAE, 0xC4, 0xF1, 0xAB, 0xC5])) wakes.push(o);
  if (wakes.length !== 1 || !has(wakes[0] - 0x4A, [0x3C, 0x20, 0x14, 0x43])) throw new PowerError(`H-SCPUPOLL: ${wakes.length} polls of pin ${pin} for the sub-CPU's wake, want one in its function`);
  const sleeps = [];
  for (let o = wakes[0] + 0x20; o < wakes[0] + 0xC0; o++) if (read(o) && has(o + 10, [0x00, 0xC9, 0xF5])) sleeps.push(o);
  if (sleeps.length !== 1) throw new PowerError(`H-SCPUPOLL: ${sleeps.length} polls of pin ${pin} after the sleep's 0x85, want one`);
  return { fn: 0x50000000 + wakes[0] - 0x4A, wake: 0x50000000 + wakes[0], sleep: 0x50000000 + sleeps[0] };
}
// H-SCPUPOLL at one of these polls: the sub-CPU's turn as at an idle point, until pin 102 has the level the MN waits for
function pollTurn(lab, at, level) {
  const pins = lab.sim.m.devices.linkpins, dev = lab.scpu_dev;
  let polls = 0, since = -1;
  lab.hook(at, (h, r) => {
    if (since !== dev.frames.length) { since = dev.frames.length; polls = 0; }
    for (let k = 0; k < POLL_STEPS && pins.level.ready !== level; k++) if (!dev.step()) break;
    if (pins.level.ready !== level && ++polls >= POLL_LIMIT) throw new PowerError(`H-SCPUPOLL: the sub-CPU's ready pin still ${pins.level.ready} after ${polls} polls at ${h8(at)} for its ${level ? 'wake' : 'sleep'} (${dev.state}, ${dev.power ?? '?'})`);
    lab.passthrough(r);
  }, 'H-SCPUPOLL');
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
  const { pin } = lab.sim.m.devices.linkpins.cfg.ready, s = ruleOf(lab.image, `scpuSleepOf ${pin}`, () => scpuSleepOf(lab.image, pin));
  pollTurn(lab, s.wake, 1); pollTurn(lab, s.sleep, 0);
  lab.pwr_main_tid = tid;                                                         // H-PWRSEND (menu.mjs): its queue's sends go to it
  return { tid, frames, later: null };
}

// H-PWRLATER (by default where the deferred calls' handlers are attached, laterReady; power_later or OM_POWER_LATER off
// leaves it out, on refuses a start without them; docs/hle-gaps/4.7.md 4.7.6, 4.7.10, 4.7.16 and 4.7.62): the
// boot's two later inits of the power manager (fact 'power.later', src/fw/facts.mjs powerLater; E143's 0x50044ed7,
// called from 0x50024d43: the source check {0x10, 2} through the task's handler, then UI_IN's calls and the GIO
// driver's configuration, handler registration and enable of pin 8; and 0x50044f7d, from 0x501e9943: {0x10, 2} again,
// event 9 posted to queue 10, 0x5002cdb7(0x60115841), then the setters of C and A) on the lab task. The play bring-up
// runs them after H-DPCINIT (with the native lens, after the lens's bring-up), as the boot runs them after its head's
// deferred-call init and the lens init (4.6.5's table, 1_J): the source check reads the body's temperature through the
// A/D driver, whose request completes through a deferred call (0x500503d4, IRQ 53) both through the converter
// (H-ADINIT, src/lab/play.mjs; 4.7.20) and, without the driver's init (the mutant no-adinit), on its 'no channel' path,
// so without the deferred calls' handlers the lab task waits for good (4.7.16, X). The second init's battery check
// sends the sub-CPU 0x11, which S-SCPUDEV answers at once and the sub-CPU's own firmware (OM_EMU_SCPU=native) about 0.5
// s later (4.7.19; E147's image so too, 4.7.45). With S-BATTERY's pack its answer sets the battery level the
// application reads (0x5041fe53: 111 at 100 percent), which without these inits stays 0, an empty battery (4.7.62).
// Checked: each init returns, PWR_MAIN waits again, no errlog in the inits' window, and after the second A and C are 1.
// tid: PWR_MAIN's task
// laterReady: whether the deferred calls' handlers are attached
export const laterReady = ({ sim }) => !!sim.m.devices.dpc?.cfg.irqs.every((n) => sim.u32(IRQ.HANDLER_TABLE + 4 * n));
export function laterInits(session, tid) {
  const lab = session.lab, dev = lab.scpu_dev, f = fact('power.later', POWER_LATER_E143), out = [];
  if (!laterReady(lab)) {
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
  // before the step in which the application calls them (the lever's off with no cable, or an unplug,
  // play.mjs unplug_power; X, E143: from 0x5107f160 shutDown 0x50afd2d7, whose 0x50abe7e0 calls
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
    // (beside a hook already at the entry, a test's observer)
    const watch = (address, fn, name) => {
      if (lab.hooks.has(runtime(address))) lab.wrap(address, (prev) => (h, r) => { fn(r); return prev(h, r); });
      else lab.observe(address, (l, r) => fn(r), name);
    };
    watch(at.entry, (r) => this.calls.push({ fn: 'shutDown', from: where(r.mdr), lab_ns: lab.lab_time(), mode: r.d0 >>> 0, reason: r.d1 >>> 0 }), 'obs-shutdown');
    watch(at.start, (r) => this.calls.push({ fn: 'startShutDown', from: where(r.mdr), lab_ns: lab.lab_time() }), 'obs-start-shutdown');
  }
  // armed inside the application's own call of shutDown (r: the entry's registers), which is counted here: the camera
  // switching itself off, with neither the lever nor the cable (play.mjs own_off_watch)
  arm_at(r) {
    this.arm();
    this.calls.push({ fn: 'shutDown', from: where(r.mdr), lab_ns: this.lab.lab_time(), mode: r.d0 >>> 0, reason: r.d1 >>> 0 });
  }
  run() {
    const lab = this.lab, sd = this.f.shutdown, ioexp = this.ioexp, at = this.at, follow = this.follow;
    const count = (name) => this.calls.filter((c) => c.fn === name).length;
    const asked = () => count('shutDown') + count('update');       // (update: the firmware update's own, fwupdate.mjs)
    if (follow && !this.armed) throw new PowerError('H-POWER: the follow of the application\'s shutdown was not armed before the lever\'s step');
    this.arm();
    const dev = this.link.dev, pins = lab.sim.m.devices.linkpins, { f0, t0, e0, x0, p0 } = this.marks;
    let fn = null, obj = null, ended = false;
    this.waited_ns = 0;
    if (follow) {
      // the application's own calls: shutDown once, and startShutDown once from it (counted again at the end), in the
      // step it was armed for or in lab time run on after it, as an idle slice runs it (SHUTDOWN_WAIT_MS: the
      // application's power-off waiting on a device first); the power-off may reach its last write in that time
      if (asked() === 0 && this.s.opts?.mutant !== 'no-shutdown-wait') {   // (the mutant: the step alone)
        const t1 = lab.lab_time();
        let wait_end = 0;
        const until = (due) => {
          const t = Math.min(due, t1 + WIFI_WAIT_MAX_MS * 1e6);
          if (t <= wait_end) return;
          wait_end = t;
          lab.step_storm = STORM + Math.ceil(((t - t1) / 1e6) * WAIT_STORM_PER_MS);
        };
        until(t1 + SHUTDOWN_WAIT_MS * 1e6);
        this.running = true;
        try {
          while (asked() === 0 && lab.lab_time() < wait_end) {
            for (const due of this.s.camapp?.wifi_dues() ?? []) until(due + SHUTDOWN_WAIT_MS * 1e6);
            lab.lt.elapse_until(Math.min(wait_end, lab.lab_time() + SHUTDOWN_SLICE_MS * 1e6), () => lab.lab_time(), (t) => lab.run_to_event(t), STEP_HOOKS * 4 + SHUTDOWN_SLICE_MS * WAIT_HOOKS_PER_MS);
            if (this.s.camapp?.started) this.s.camapp.tick();   // the stand-ins' replies after each slice, as after an idle slice
          }
        } catch (e) {
          if (!(e instanceof SequenceEnd)) throw e;
          ended = true;
        } finally { this.running = false; }
        this.waited_ns = lab.lab_time() - t1;
      }
      if (asked() !== 1 || count('startShutDown') > 1) throw new PowerError(`H-POWER: the application called shutDown ${count('shutDown')} and startShutDown ${count('startShutDown')} times in the step it was armed for (the lever's off with no USB cable, or an unplug with the lever off) and the ${Math.round(this.waited_ns / 1e6)} ms of lab time after it (${JSON.stringify(this.calls)}), not once each`);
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
      if (follow && !ended && this.s.sleep?.suspend?.sleeps.length) {
        // the camera slept in this session (H-SUSPEND): the shutDown may come while the application still wakes, which
        // waits for the stand-ins' replies
        while (lab.lab_time() < deadline) {
          lt.elapse_until(Math.min(deadline, lab.lab_time() + SHUTDOWN_SLICE_MS * 1e6), () => lab.lab_time(), (t) => lab.run_to_event(t), limit);
          if (this.s.camapp?.started) this.s.camapp.tick();
        }
      } else if (follow && !ended) lt.elapse_until(deadline, () => lab.lab_time(), (t) => lab.run_to_event(t), limit);
      else if (!follow) lab.calls(fn, { a0: obj, d0: sd.mode, d1: sd.reason }, undefined, undefined, limit);
    } catch (e) {
      if (!(e instanceof SequenceEnd)) throw e;
      ended = true;
    } finally {
      this.running = false;
      if (!follow) { lt.on_idle = previous; lt.settling = settling; }
    }
    const who = follow ? 'H-POWER (the application\'s shutdown)' : 'S-SHUTDOWN';
    const errlog = lab.kernel.errors.slice(e0), unexpected = errlog.filter((e) => !EXPECTED_ERRLOG.has(e[0]) && !isTrace(e) && !this.s.usb_dev?.trace_line(e[0], e[1]));
    const logged = unexpected.map(([c, , , caller]) => `${h8(c)} from ${caller}`).join('; ');
    // (the follow's wait ends at the deadline itself: that comes first, with what the firmware logged on the way)
    if (follow && !ended) throw new PowerError(`${who}: the power-off had not reached its last write (${h8(at.end)}) ${POWER_OFF_MS} ms after the application's shutDown; errlog ${logged || 'none'}; tasks ${JSON.stringify([...lab.task_states()])}`);
    if (unexpected.length) throw new PowerError(`${who}: firmware error log: ${logged}`);
    if (!ended) throw new PowerError(`S-SHUTDOWN: shutDown returned without the power-off's last write (${h8(at.end)})`);
    if (follow && count('startShutDown') !== (count('update') ? 0 : 1)) throw new PowerError(`${who}: startShutDown called ${count('startShutDown')} times by the power-off's end, not once`);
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

// The power-off to the supply cut (H-POWER on a body with src/fw/models.mjs power_to_cut: E144, E148; docs/hle-gaps/4.7.md
// 4.7.63). The application takes the lever's code, saves its settings and turns the camera off itself, through its IO
// expander and charger, down to the on-chip library's last step: the commit to the power block, then a branch to itself
// (fact 'power_cut'), which on the camera the lost supply ends. The lab runs lab time from the lever's step until that
// loop; a power-off that saved its settings and does not reach it within POWER_OFF_MS, or logs an error the session had
// not logged before, is an error. The sleep's time limit (src/lab/standby.mjs) ends the same way.
// This body's power_cut (src/fw/facts.mjs powerCut), or null where its MODELS entry gives no power_to_cut
function cutFacts() {
  if (!MODEL_INFO.power_to_cut) return null;
  const f = fact('power_cut', null);
  if (!f) throw new PowerError(`${MODEL}: src/fw/models.mjs gives power_to_cut, but src/fw/facts.mjs powerCut found no last step of a power-off in its firmware`);
  return f;
}
export const POWER_CUT = cutFacts();
export class SupplyCut {
  constructor(session, f) {
    this.s = session; this.lab = session.lab; this.f = f;
    this.running = false; this.own = false; this.marks = null;
  }
  // from the session's start: the firmware also powers the camera off by itself (own: its job after a factory reset,
  // or a card mod's request). The error that ends the step may be wrapped on its way: own_power_off says what it was,
  // and the Player closes the session as at the lever's off
  watch() {
    this.lab.hook(disasm(this.f.end), () => {
      if (this.running) throw new SequenceEnd();
      this.own = true;
      throw new FirmwareError(`H-POWER: the firmware powered the camera off (${h8(this.f.end)})`);
    }, 'H-POWER (the supply cut)');
  }
  arm() { this.marks = { t0: this.lab.lab_time(), e0: this.lab.kernel.errors.length }; }
  // the seconds of the sub-CPU block's alarm that runs at the cut, which starts the camera again (the firmware's
  // power-off with a restart sets 1 s; 4.7.64), or null: the camera stays off
  alarm_s() {
    return this.lab.sim.m.devices.scpu.alarms.find((c) => c.due !== null)?.compare ?? null;
  }
  record(t0, errlog) {
    const alarm_s = this.alarm_s();
    return { supply_cut: true, lab_ns: [t0, this.lab.lab_time()], errlog, ...(alarm_s !== null && { alarm_s }) };
  }
  // the record of a power-off the lab did not follow from its start
  own_record() { return { ...this.record(this.lab.lab_time(), []), why: 'the firmware\'s own power-off' }; }
  // lab time from the lever's step to the supply cut; saved: () => whether the application's settings save was called,
  // which is where a power-off that does come has come within save_ms
  run(saved, save_ms) {
    const lab = this.lab, { t0, e0 } = this.marks, lt = lab.lt;
    const until = (ms, stop) => {
      const end = t0 + ms * 1e6;
      while (!stop() && lab.lab_time() < end) {
        lab.step_storm = STORM + Math.ceil(CUT_SLICE_MS * WAIT_STORM_PER_MS);
        lt.elapse_until(Math.min(end, lab.lab_time() + CUT_SLICE_MS * 1e6), () => lab.lab_time(), (t) => lab.run_to_event(t), STEP_HOOKS * 4 + CUT_SLICE_MS * WAIT_HOOKS_PER_MS);
        if (this.s.camapp?.started) this.s.camapp.tick();
      }
    };
    let ended = false;
    this.running = true;
    try {
      until(save_ms, saved);
      if (!saved()) return null;
      until(save_ms + POWER_OFF_MS, () => false);
    } catch (e) {
      if (!(e instanceof SequenceEnd)) throw e;
      ended = true;
    } finally { this.running = false; }
    // (an error the session logged from the same place before the power-off is no finding of it: E144's application
    // logs three in turn while it runs in the lab, X)
    const before = new Set(lab.kernel.errors.slice(0, e0).map(([c, , , caller]) => `${c} ${caller}`));
    const errlog = lab.kernel.errors.slice(e0).filter(([c, , , caller]) => !before.has(`${c} ${caller}`));
    const logged = errlog.filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c, , , caller]) => `${h8(c)} from ${caller}`).join('; ');
    if (!ended) throw new PowerError(`H-POWER: the power-off had not reached the supply cut (${h8(this.f.end)}) ${save_ms + POWER_OFF_MS} ms after the lever's off; errlog ${logged || 'none'}; tasks ${JSON.stringify([...lab.task_states()])}`);
    if (logged) throw new PowerError(`H-POWER: firmware error log in the power-off: ${logged}`);
    return this.record(t0, errlog.map(([c]) => h8(c)));
  }
}
const CUT_SLICE_MS = 20;
