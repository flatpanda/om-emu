// K-DISPTASK: the DISPLAY task as a real kernel task (architecture phase 4, emu/ARCHITECTURE.md C04; docs/hle-gaps/4.1.md
// 4.1.9, 2026-12-02), the default on every body (4.1.52; E143, E146 and E147 only until 2026-12-23): env.display_task or
// OM_EMU_DISPLAY 'auto' (the default), 'task', or 'lab', which keeps S-DISPQ's per-message runs on the sender's task
// (src/lab/dispq.mjs).
//
// What the firmware's own kernel does with it (D unless tagged, E143's addresses): the DISPLAY task is the static task
// whose entry is 0x501c3035 (id 54, priority 26, 55 on the E118 family; its id word 0x60042d92). Its entry makes its
// start-up call (0x500239c9 from 0x501c3075, S-DISPSTART's site), then loops: OlyQeRd(the DISPLAY queue of
// (0x600432d4), timeout -1) at 0x501c308b, returning to 0x501c3092 with the 16-byte message in the buffer its packet
// names (sp + 44; sp + 36 to 72 on the other bodies, read at each receive, _message); the command's handler; the reply
// 0x501c48bf from 0x501c38a3; `jmp 0x501c307c` back to the receive (4.1.9). A post to the queue (OlyQeWr's tsnd_dtq)
// copies the message into the waiting task's buffer or keeps it in the queue's ring, so the kernel itself orders the
// commands; a synchronous send (0x5002e39d) posts and waits on its own reply queue, which the reply readies.
//
// With it on: the lab activates the task (act_tsk) after the display task init and before the start's DISPLAY OPEN
// (the camera's boot starts it with OlyTaSt after the display task init and, where the body has one, the touch init,
// play.mjs kernel_display; 4.1.52, D), and from then on every DISPLAY message goes through the kernel: another task's
// synchronous send and the display manager's request run natively (no S-DISPQ run, no kept message: the task's queue
// keeps them), core 3's message through CPU 0's CPUCONN proxy (S-DISPQ3) stays in the queue for the task to take, and
// the lab's own commands (the start's OPEN) are a synchronous send made on the lab task (H-DISPSEND), which waits on
// its reply queue while the kernel runs the DISPLAY task (priority 26 or 55, above the 60 the lab task starts with;
// check_replied for a session's 50). Nothing runs the loop on a harness stack.
//
// What S-DISPQ still does with it on: the DISPLAY task's replies to queue 6 (0x501c490c / 0x501c496d), which
// S-CAMAPP's pump delivers after the step where the camera application runs natively and which are recorded and
// dropped where S-CAMAPP stands in for it (camapp 1), as before; and the record (the step's dispq list, here one entry
// per message the task takes, with its sender's task). The display stand-ins scoped to a display run (the vsync waits,
// OlyTaSS's display clock, S-PROP, get_tid, S-HISTEND) see the DISPLAY task's own running as a display run
// (menu.mjs in_display_run), except its vsync waits while the lab task waits for the firmware: those block in the
// kernel (K-DISPVSYNC, vsync_wait below; docs/hle-gaps/4.1.md 4.1.20).
import { A, fact } from '../fw/model.mjs';
import { DISPLAY_RECEIVE_E143 } from '../fw/facts-const.mjs';
import { FirmwareError, where, disasm } from './hle.mjs';
import { ValueError } from './errors.mjs';
import { unpack, u16 } from '../util/bytes.mjs';
import { show } from '../util/show.mjs';
import { OPENED_WORD, HDMI_MASK, K3, DEVICE, CHANGE_QUEUE } from './display.mjs';
import { flagControlBlock, FLGCB_PTN, LAB_PRI } from './menu.mjs';
import { non_task_context } from './kernel.mjs';
import { packRegs } from './sim.mjs';

export const DISPLAY_ENTRY = A(0x501C3035), DISPLAY_TID_WORD = A(0x60042D92), DISPLAY_QUEUE_WORD = A(0x600432D4);
export const [RECV_CALL, RECV_RETURN] = fact('dispq.receive', DISPLAY_RECEIVE_E143);
export const SYNC_SEND = A(0x5002E39D);
const TTS_RDY = 2, TTS_WAI = 4, MESSAGE_SIZE = 16;
// K-DISPVSYNC: the lab time one wait of the DISPLAY task for a frame may take before it is an error (a frame is 16.7 ms
// on the TFT and the EVF, 20 ms at the slowest of display.mjs PERIODS_US)
const VSYNC_WAIT_LIMIT_NS = 200000000, RELEASE_LIMIT_NS = 1000000000;   // (and the image sync's: the harness's bound)
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// the option's value (play.mjs: env.display_task, else OM_EMU_DISPLAY): 'auto' (the default, also for none), 'task' or
// 'lab'
export function displayTaskOption(v = 'auto') {
  if (v !== 'auto' && v !== 'lab' && v !== 'task') throw new ValueError(`the display option ${show(v)}: auto, task or lab (OM_EMU_DISPLAY)`);
  return v;
}
// the mode a session runs: 'auto' is the task where the lab has a lab task on the firmware's kernel (K-native), on every
// body, else the lab's runs; 'task' and 'lab' as given ('task' without a lab task is refused by DisplayTask)
export function displayTaskMode(v, kNative = true) {
  const o = displayTaskOption(v);
  return o === 'auto' ? (kNative ? 'task' : 'lab') : o;
}

// A firmware display task run by the kernel (DISPLAY, CHANGE), and its waits on the VSC's vsync flags (K-DISPVSYNC)
class KernelTask {
  constructor(lab, name) {
    this.lab = lab;
    this.name = name;
    this.tid = null;
    this.waiting = false;          // in its receive since the last call of it
    this.vsync = true;             // K-DISPVSYNC on (start(): off under the mutant no-dispvsync)
    this.vsync_waiting = null;     // K-DISPVSYNC: the open wait {flag, bits, ra (its return), cb (the flag's FLGCB), at, from}
    this.vsync_waits = 0;          // K-DISPVSYNC: the waits that blocked in the kernel and their lab time
    this.vsync_ns = 0;
  }
  // whether the running task is this one
  running() { return this.tid !== null && this.lab.lt.current() === this.lab.lt.tcb(this.tid); }
  // K-DISPVSYNC (the default with the tasks; the mutant no-dispvsync keeps the stand-in's wait for it): the DISPLAY
  // or the CHANGE task's wait on a VSC vsync flag (OlyEvWt, menu.mjs route_rtos) blocks in the kernel, as on the camera
  // (D: its command handlers wait with the firmware's OlyEvWt on the flag the channel's frame ISR sets, e.g. DISPLAY
  // cmd 17's 0x501de8ba), while the lab task waits for the firmware (a settle, an idle slice: the kernel's settling) and outside
  // a display run. The lab keeps the vsync flags host-side (the rtos.mjs stand-ins); display.mjs _wait would run the lab
  // clock to the channel's next frame inside the waiting task, with no other task running and the interrupts due in
  // that time accepted where the mode puts them (inside the task under --irq any, at the next idle point under tb,
  // emu/FIDELITY-NOTES.md 1.8). Here the kernel's flag is given the host flag's pattern (clear: the stand-in's wait would
  // have run to the frame) and the native OlyEvWt blocks the task; lab time then moves only at the kernel's idle point
  // (DisplayTask idle_time; the CHANGE task's wait does not hold a settle open), and the frame ISR's set (vsync_set)
  // releases it. Returns false where the stand-in's wait stays: the flag is already set once the interrupts the lab
  // presents now are taken (it returns at once), or outside those contexts (a harness call that runs the task, a
  // display run)
  vsync_wait(r) {
    const lab = this.lab, lt = lab.lt;
    if (!this.vsync || !this.running() || !lt.time_mode || !lt.settling || (lab.depth ?? 0) > 0 || (lab.display_runs ?? 0) > 0) return false;
    if (this.vsync_waiting !== null) throw new FirmwareError(`K-DISPVSYNC: the ${this.name} task waits on vsync flag ${r.d0 & 0xFFFF} from ${where(r.mdr)} while its wait on flag ${this.vsync_waiting.flag} is open`);
    const flag = r.d0 & 0xFFFF, bits = r.d1 >>> 0, saved = { ...r };
    lab.kernel.deliver();                                   // as the stand-in's wait: the interrupts the lab presents now
    if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new FirmwareError('K-DISPVSYNC: registers not restored');
    const host = lab.kernel.flags.get(flag) ?? 0;
    if ((host & bits) >>> 0) return false;
    const cb = flagControlBlock(lab.nk, lab.sim, flag);
    if (cb === null) throw new FirmwareError(`K-DISPVSYNC: vsync flag ${flag} has no control block in the kernel`);
    // two tasks on one flag: the first one's return would consume the host flag the other waits for. Each channel has
    // its own flag and its own wait (0x501de7e4, 0x501de833, 0x501de881, D), and the poll before a device change
    // (0x501c74a4) keeps DISPLAY off the panel the CHANGE task closes, so it is not met while that poll works
    const other = [lab.display_task, lab.change_task].find((x) => x && x !== this && x.vsync_waiting?.flag === flag);
    if (other) throw new FirmwareError(`K-DISPVSYNC: the ${this.name} task waits on vsync flag ${flag} from ${where(saved.mdr)} while the ${other.name} task's wait on it from ${other.vsync_waiting.from} is open`);
    const ra = saved.mdr >>> 0;
    if (lab.hooks.has(ra)) throw new FirmwareError(`K-DISPVSYNC: the wait's return ${where(ra)} is already hooked`);
    lab.sim.word(cb + FLGCB_PTN, host);
    this.vsync_waiting = { flag, bits, ra, cb, at: lab.lab_time(), from: where(ra) };
    lab.hook_rt(ra, (h, r2) => this._vsync_return(r2), 'K-DISPVSYNC return');
    lab.sim.run([], true);                                  // the kernel's own OlyEvWt: the task blocks
    return true;
  }
  // A set of a vsync flag (OlyEvSt, iOlyEvSt) while the task waits on it in the kernel: the host flag as the
  // stand-in sets it, and the kernel's own set, which releases the task (at the interrupt's end, from an ISR). A set in a
  // task's context then is not met in the sessions and is refused. Returns false for any other set
  vsync_set(name, r) {
    const w = this.vsync_waiting, lab = this.lab, flag = r.d0 & 0xFFFF;
    if (w === null || flag !== w.flag) return false;
    if (!non_task_context(lab)) throw new FirmwareError(`K-DISPVSYNC: ${name}(flag ${flag}) from ${where(r.mdr)} in a task's context while the ${this.name} task waits on the flag in the kernel`);
    lab.kernel.events.push(['rtos', name, `d0=0x${r.d0.toString(16)} d1=0x${r.d1.toString(16)} a0=0x${r.a0.toString(16)}`, where(r.mdr)]);
    lab.kernel.flags.set(flag, ((lab.kernel.flags.get(flag) ?? 0) | r.d1) >>> 0);
    lab.sim.run([], true);
    return true;
  }
  // The task back from its wait in the kernel: the host flag consumed as the stand-in's wait consumes it (the
  // bits waited for cleared) and the kernel's pattern set to it; another task returning through the same call site runs on
  _vsync_return(r) {
    const w = this.vsync_waiting, lab = this.lab;
    if (w === null || !this.running()) { lab.sim.run([], true); return; }
    lab.hooks.delete(w.ra);
    this.vsync_waiting = null;
    const host = lab.kernel.flags.get(w.flag) ?? 0;
    if ((r.d0 | 0) !== 0 || !((host & w.bits) >>> 0)) throw new FirmwareError(`K-DISPVSYNC: the ${this.name} task's wait on vsync flag ${w.flag} returned ${r.d0 | 0} with the host flag 0x${host.toString(16)} (waited for 0x${w.bits.toString(16)})`);
    lab.kernel.flags.set(w.flag, (host & ~w.bits) >>> 0);
    lab.sim.word(w.cb + FLGCB_PTN, (host & ~w.bits) >>> 0);
    this.vsync_waits += 1;
    this.vsync_ns += lab.lab_time() - w.at;
    lab.sim.run([], true);
  }
}

export class DisplayTask extends KernelTask {
  constructor(lab) {
    if (!lab.lt || !lab.nk) throw new ValueError('OM_EMU_DISPLAY=task needs K-native (a lab task)');
    super(lab, 'DISPLAY');
    this.queue = null;
    this.taken = [];               // each message the task took: {step, cmd, words, from (the sender's task, word 1 aside)};
                                   // the last ones only (PlaySession.trim cuts it after the step records)
    this.taken_n = 0;              // the messages taken, all of them
    this.lab_sends = [];           // H-DISPSEND: the lab's own commands {cmd, status}
    this.receives = 0;             // the task's calls of its receive
    this.buffer = null;            // the message's buffer, as the last call of its receive names it
    this.hdmi_opens = [];          // --hdmi on: the HDMI channel's line time set at a command's end {step, cmd, ...line}
    this.release = null;           // S-DISPSYNC's image sync on the lab task: since when (releaseDispsync)
    this.idle_moves = 0;           // the idle point's moves of lab time while one of its waits was open (idle_time)
    this.sleep = null;             // K-CHGTASK: its open sleep in the kernel {at, ms} (sleeps_natively)
    this.sleeps = 0;               // K-CHGTASK: the sleeps it made there
    this.closes = 0;               // K-CHGTASK: the CHANGE messages posted when its last command was taken
  }
  // act_tsk on the static DISPLAY task, which runs (it outranks the lab task) to its first receive
  start() {
    const lab = this.lab, nk = lab.nk;
    const ids = [];
    for (const [t, [e]] of nk.tasks()) if (e === DISPLAY_ENTRY) ids.push(t);
    if (ids.length !== 1) throw new FirmwareError(`K-DISPTASK: static tasks with entry ${h8(DISPLAY_ENTRY)}: ${show(ids)}`);
    const tid = ids[0], word = u16(lab.sim.read(DISPLAY_TID_WORD, 2), 0);
    if (word !== tid) throw new FirmwareError(`K-DISPTASK: the DISPLAY task is ${tid}, its id word ${h8(DISPLAY_TID_WORD)} holds ${word}`);
    if (nk.priority(tid) >= LAB_PRI) throw new FirmwareError(`K-DISPTASK: task ${tid}'s priority is ${nk.priority(tid)}, not above the lab task's ${LAB_PRI}`);
    if (nk.state(tid) !== 0x10) throw new FirmwareError(`K-DISPTASK: the DISPLAY task is not dormant before its start (state ${nk.state(tid)})`);
    this.queue = u16(lab.sim.read(DISPLAY_QUEUE_WORD, 2), 0);
    this.tid = tid;
    lab.observe(RECV_CALL, (l, r) => this._recv_call(r), 'obs-disptask-recv');
    lab.observe(RECV_RETURN, (l, r) => this._recv_return(r), 'obs-disptask-taken');
    lab.lt.allow.add(DISPLAY_ENTRY);
    this.vsync = lab.mutant !== 'no-dispvsync';
    if (this.vsync) lab.lt.idle_time = () => this.idle_time();
    // the task's start-up opens the TFT itself on E122 and E120 (device code 1, 4.1.52, D), and E122's open waits for its
    // channel's frames (S-FRAMEWAIT); kind 3 has no line time before the lab's own OPEN (display.mjs open), so the
    // TFT's is set here
    if (K3) lab.vsc.set_line_ns(DEVICE.tft.channel, lab.line_ns.get('tft').line_ns);
    const [rc] = nk.svc('act_tsk', { d0: tid }, null, 2000000);
    if (rc !== 0) throw new FirmwareError(`K-DISPTASK: act_tsk(${tid}) = ${rc}`);
    this.check_waiting('its start');
    return tid;
  }
  check_waiting(when) {
    const st = this.lab.nk.state(this.tid);
    if (st !== TTS_WAI || !this.waiting) throw new FirmwareError(`K-DISPTASK: after ${when} the DISPLAY task is not waiting in its receive (state ${st}, ${this.receives} receive(s))`);
  }
  // after a synchronous send of the lab task's: the task has replied and has only its way back to its receive left.
  // Where the lab task ranks above it (a session's 50, nav.mjs NAV_PRI, against 55 on the E118 family; 4.1.52) it is
  // still ready then, as the kernel leaves it under any sender of a higher priority, and goes on when the lab
  // task waits
  check_replied(when) {
    const nk = this.lab.nk;
    if (nk.state(this.tid) === TTS_RDY && nk.current_priority(this.lab.lt.tid) < nk.current_priority(this.tid)) return;
    this.check_waiting(when);
  }
  _recv_call(r) {
    if (!this.running()) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop's receive ${h8(RECV_CALL)} reached by task ${this.lab._tsnd_task?.() ?? '?'}, not the DISPLAY task`);
    if ((r.d0 & 0xFFFF) !== this.queue) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop receives on queue ${r.d0 & 0xFFFF}, not ${this.queue}`);
    this.receives += 1;
    this.waiting = true;
    this._message(r.a0);
    const lab = this.lab, rec = lab.dispq_open;
    lab.dispq_open = null;                         // the command before has replied
    // the command opened the HDMI device (cmd 45; the opened word's HDMI part): its channel runs from here on at the
    // format table's timing (DisplayLab.hdmi_line), as S-DISPQ's run end sets it (play.mjs _dispq_run). Here, at the
    // task's return to its receive, the sender (lower priority) has not yet run on, so the line time is set before
    // anything waits on the channel's vsync (X under camapp 3: setOutputType's wait at 0x501de81d). The getters run
    // as a lab call on the DISPLAY task's time (hdmi_line takes the free nested-run slot inside another lab call), and
    // the task's registers are put back before its receive runs
    const due = lab.hdmi ? lab.hdmi_line_due() : 0;
    if (due) {
      const line = lab.hdmi_line(due);
      lab.sim.set_registers(r);
      this.hdmi_opens.push({ step: lab.step_tag, cmd: rec?.cmd ?? null, ...line });
      if (rec) rec.hdmi_line = line;
    }
  }
  // the receive's a0: {the message's buffer, its size} on the task's stack, whose first word OlyQeRd (0x5002c067) hands
  // the kernel's receive (D): where the message lies in the task's frame differs by body (4.1.52)
  _message(packet) {
    const [buffer, size] = unpack('<2I', this.lab.sim.read(packet, 8));
    if (size !== MESSAGE_SIZE) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop's receive takes ${size} bytes at ${h8(buffer)}, not the ${MESSAGE_SIZE} of a DISPLAY message`);
    this.buffer = buffer;
  }
  _recv_return(r) {
    const lab = this.lab;
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop's receive returned ${r.d0 | 0}`);
    this.waiting = false;
    this.closes = lab.change_task?.posted ?? 0;
    const msg = lab.sim.read(this.buffer, 16), words = unpack('<4I', msg);
    const t = { step: lab.step_tag, cmd: words[2], words: words.map((w) => '0x' + w.toString(16)) };
    this.taken.push(t);
    this.taken_n += 1;
    // the step's record (play.mjs, rec.dispq): one entry per message taken; its replies to queue 6 (S-DISPQ's) go here
    const rec = { ...t, replies: [] };
    if (lab.dispq) lab.dispq.push(rec);
    lab.dispq_open = rec;
    // the session's look at the message before its handler runs (play.mjs hist_message); where it called the firmware,
    // the task's registers are put back
    if (lab.on_display_message?.(words)) lab.sim.set_registers(r);
  }
  // H-DISPSEND: one of the lab's own DISPLAY commands (the start's OPEN), the firmware's synchronous send made on the
  // lab task: its post wakes the DISPLAY task, which runs at once, and its receive on its own reply queue returns the
  // reply's status. A lab task inside another harness call has no free stack for it
  send(cmd, address) {
    const lab = this.lab;
    if (this.tid === null) throw new FirmwareError(`H-DISPSEND: DISPLAY cmd ${cmd} before the DISPLAY task started`);
    if (lab.call_depth) throw new FirmwareError(`H-DISPSEND: DISPLAY cmd ${cmd} from inside a harness call (depth ${lab.call_depth})`);
    if (lab.lt.current() !== lab.lt.tcb(lab.lt.tid)) throw new FirmwareError(`H-DISPSEND: DISPLAY cmd ${cmd} while the lab task is not running`);
    const n0 = this.taken.length;
    const r = lab.call(SYNC_SEND, { d0: this.queue, d1: cmd, a0: address }, null, null, 5000000);
    const status = r.d0 & 0xFFFF;
    this.lab_sends.push({ cmd, status });
    if (!this.taken.slice(n0).some((t) => t.cmd === cmd)) throw new FirmwareError(`H-DISPSEND: DISPLAY cmd ${cmd} returned ${status} and the DISPLAY task took no such message`);
    this.check_replied(`DISPLAY cmd ${cmd}`);
    return status;
  }
  // DisplayLab._sync_send with the task on: a synchronous DISPLAY send from a task runs natively; the DISPLAY task's
  // own would wait for itself
  sync_send(r) {
    if (this.running()) throw new FirmwareError(`K-DISPTASK: the DISPLAY task sends DISPLAY cmd ${r.d1} to its own queue synchronously from ${where(r.mdr)}: it would wait for its own reply`);
    this.lab.display_sends.push([r.d1, r.a0 ? this.lab.sim.read(r.a0, 16) : new Uint8Array(0), disasm(r.mdr)]);
    this.lab.passthrough(r);
  }
  // K-DISPVSYNC at the kernel's idle point (kernel.mjs LabTask idle_time: in a settle, and where nothing else would make
  // a task ready): while the DISPLAY task waits for a frame, lab time runs to the next device event (a timer's tick, the
  // channel's frame), whose interrupt the idle point then takes, as the camera's kernel idles until an interrupt.
  // Returns whether it moved lab time. A settle so ends with the DISPLAY task's command past its waits, as the
  // stand-in's wait ended it before, but with the other tasks and the interrupts' handlers run in the kernel's order
  // while it waits; an idle slice still ends at its target
  idle_time() {
    const w = this.vsync_waiting, lab = this.lab;
    if (!lab.lt.time_mode) return false;
    if (w === null) {
      // S-DISPSYNC's image sync (releaseDispsync): on E120 and E122 its command may wait in the DISPLAY task for the
      // display's second task, which sleeps 40 ms at a time; with the lab task waiting for the reply nothing else
      // would run the time (docs/model-survey.md finding 212, with the addresses)
      if (this.release !== null && lab.nk.state(lab.lt.tid) === TTS_WAI && lab.lab_time() < this.release + RELEASE_LIMIT_NS) {
        lab.run_to_event(this.release + RELEASE_LIMIT_NS);
        this.idle_moves += 1;
        return true;
      }
      // K-CHGTASK: its sleep while the CHANGE task has a message, to the next kernel tick's or device's event
      if (!this.sleeping()) return false;
      lab.run_to_event(this.sleep.at + this.sleep.ms * 1e6 + VSYNC_WAIT_LIMIT_NS);
      this.idle_moves += 1;
      return true;
    }
    const now = lab.lab_time();
    if (now - w.at >= VSYNC_WAIT_LIMIT_NS) throw new FirmwareError(`K-DISPVSYNC: the DISPLAY task's wait on vsync flag ${w.flag} from ${w.from} not released after ${(now - w.at) / 1e6} ms of lab time`);
    lab.run_to_event(w.at + VSYNC_WAIT_LIMIT_NS);
    this.idle_moves += 1;
    return true;
  }
  // K-CHGTASK (ChangeTask below): the DISPLAY task's sleep (OlyTaSS) while the CHANGE task has a message to finish is the
  // kernel's, so the CHANGE task runs in it, as on the camera. On the lab clock (S-LABSLEEP) no other task runs in it:
  // the poll that waits for the CHANGE task (0x501c74a4: 10 ms sleeps until it is back in its receive, 50 at most and
  // then an errlog, D) would sleep its 500 ms out. With no message open the sleeps stay the lab clock's, as before. In a
  // display run (the lab's own OPEN: the start's, and the switch of a session without the camera application's own,
  // play.mjs live_switch) only that poll's are the kernel's: a message older than the command is open
  sleeps_natively(r) {
    const lab = this.lab, change = lab.change_task;
    if (!change?.busy() || !this.running() || !lab.lt.time_mode || (lab.depth ?? 0) > 0) return false;
    if ((lab.display_runs ?? 0) > 0 && change.finished() >= this.closes) return false;
    this.sleep = { at: lab.lab_time(), ms: r.d0 >>> 0 };
    this.sleeps += 1;
    return true;
  }
  sleeping() {
    if (this.sleep !== null && !this.lab.nk.timed_waiters().includes(this.tid)) this.sleep = null;
    return this.sleep !== null;
  }
  // a wait of a command's in the kernel that a step settles on through (play.mjs vsync_rest)
  resting() { return this.vsync_waiting !== null || this.sleeping(); }
  doc() {
    return { tid: this.tid, queue: this.queue, receives: this.receives, taken: this.taken_n, lab_sends: this.lab_sends, ...(this.vsync_waits ? { vsync_waits: this.vsync_waits, vsync_ms: Math.round(this.vsync_ns / 1e4) / 100 } : {}), ...(this.hdmi_opens.length ? { hdmi_opens: this.hdmi_opens } : {}) };
  }
}

// K-CHGTASK: the CHANGE task (DISPLAY_CHANGE) as a kernel task on E143, E146 and E147, the bodies that have the static
// task (display.mjs HAS_CHANGE), with K-DISPTASK. Until 2026-12-24 every post to its queue was taken from the kernel and the
// loop run for it on a harness stack at the end of the lab's own OPEN (the start's, live_switch's); the posts of the
// firmware's own switch (native_switch, the default on the three) were never run at all.
//
// The firmware's side (D, E143's addresses): the DISPLAY task's device change 0x501c4a56(the devices to open, the ones
// to close) posts the close with 0x501c7403 (queue (0x60043378), OlyQeWr with a 1000 ms timeout at 0x501c7493) and goes
// on to open the new device itself (0x501c70e7). The message's third word is the command: 1 the TFT and 2 the EVF in
// state 1 (shown), 3 and 4 the same in state 0 (off; the names are I). The CHANGE task (entry 0x501c6d8c, priority 54,
// below DISPLAY's 26) waits in OlyQeRd at 0x501c6da7, puts the panel in state 2 (standby; cmd 1 sleeps 200 ms at
// 0x501c6e8d, cmd 2 51 ms at 0x501c6f64) and jumps back to it. The next change waits for that: 0x501c74a4 polls the queue's receiver.
//
// The lab passes the post to the kernel (display.mjs _olyqewr), sees the task's receive in OlyQeRd's hook and the
// message at the receive's return. The task's sleeps are the kernel's outside a display run and its vsync waits block
// there (K-DISPVSYNC); neither holds a settle open: a step ends with the close under way, and the time after it runs it.
export class ChangeTask extends KernelTask {
  constructor(lab) {
    super(lab, 'CHANGE');
    this.queue = null;
    this.posted = 0;               // the messages posted to its queue
    this.taken = [];               // each message it took: {step, cmd, at (lab ns), end (its next receive; null until
                                   // then)}; the last ones only, as DISPLAY's
    this.taken_n = 0;
    this.receives = 0;
    this.buffer = null;
    this.ra = null;                // the return of its receive (run-time address), as its first call gives it
  }
  // the task's start (menu.mjs kernel_display's act_tsk): its id and queue before it runs to its first receive
  begin(tid) {
    const lab = this.lab;
    this.tid = tid;
    this.queue = lab._queue(CHANGE_QUEUE);
    this.vsync = lab.mutant !== 'no-dispvsync';
  }
  check_started() {
    if (!this.waiting || this.receives !== 1) throw new FirmwareError(`K-CHGTASK: the CHANGE task ${this.tid} is not in its receive after its start (${this.receives} receive(s))`);
  }
  // a message posted and not finished
  busy() { return !this.waiting || this.taken_n < this.posted; }
  // the messages finished
  finished() { return this.waiting ? this.taken_n : this.taken_n - 1; }
  // OlyQeWr to the CHANGE queue (display.mjs _olyqewr, menu.mjs route_rtos)
  post() { this.posted += 1; }
  // OlyQeRd called by this task (menu.mjs route_rtos), before it runs
  receive(r) {
    if (!this.running()) return;
    if ((r.d0 & 0xFFFF) !== this.queue) throw new FirmwareError(`K-CHGTASK: the CHANGE task receives on queue ${r.d0 & 0xFFFF} from ${where(r.mdr)}, not ${this.queue}`);
    const lab = this.lab, [buffer, size] = unpack('<2I', lab.sim.read(r.a0, 8));
    if (size !== MESSAGE_SIZE) throw new FirmwareError(`K-CHGTASK: the CHANGE task's receive takes ${size} bytes, not ${MESSAGE_SIZE}`);
    if (this.ra === null) {
      this.ra = r.mdr >>> 0;
      lab.hook_rt(this.ra, (h, r2) => { this._taken(r2); lab.sim.run([], true); }, 'obs-chgtask-taken', true);
    } else if (this.ra !== r.mdr >>> 0) throw new FirmwareError(`K-CHGTASK: the CHANGE task receives from ${where(r.mdr)}, before from ${where(this.ra)}`);
    this.buffer = buffer;
    this.receives += 1;
    this.waiting = true;
    const last = this.taken.at(-1);
    if (last && last.end === null) last.end = lab.lab_time();
  }
  _taken(r) {
    if (!this.running()) throw new FirmwareError(`K-CHGTASK: the CHANGE loop's receive returned on task ${this.lab._tsnd_task?.() ?? '?'}`);
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`K-CHGTASK: the CHANGE loop's receive returned ${r.d0 | 0}`);
    this.waiting = false;
    this.taken_n += 1;
    this.taken.push({ step: this.lab.step_tag ?? null, cmd: this.lab.sim.u32(this.buffer + 8), at: this.lab.lab_time(), end: null });
  }
  doc() {
    return { tid: this.tid, queue: this.queue, posted: this.posted, taken: this.taken_n, waiting: this.waiting, ...(this.vsync_waits ? { vsync_waits: this.vsync_waits, vsync_ms: Math.round(this.vsync_ns / 1e4) / 100 } : {}) };
  }
}
