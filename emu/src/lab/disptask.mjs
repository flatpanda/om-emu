// K-DISPTASK: the DISPLAY task as a real kernel task (architecture phase 4, emu/ARCHITECTURE.md C04; docs/hle-gaps/4.1.md
// 4.1.9, 2026-12-02), the default on E143, E146 and E147: env.display_task or OM_EMU_DISPLAY 'auto' (the default: the task
// on those bodies, the lab's runs elsewhere), 'task', or 'lab', which keeps S-DISPQ's per-message runs on the sender's
// task (src/lab/dispq.mjs).
//
// What the firmware's own kernel does with it (D unless tagged, E143's addresses): the DISPLAY task is the static task
// whose entry is 0x501c3035 (id 54, priority 26; its id word 0x60042d92). Its entry makes its start-up call
// (0x500239c9 from 0x501c3075, S-DISPSTART's site), then loops: OlyQeRd(the DISPLAY queue of (0x600432d4), timeout
// -1) at 0x501c308b, returning to 0x501c3092 with the 16-byte message at sp + 44; the command's handler; the reply
// 0x501c48bf from 0x501c38a3; `jmp 0x501c307c` back to the receive (4.1.9). A post to the queue (OlyQeWr's tsnd_dtq)
// copies the message into the waiting task's buffer or keeps it in the queue's ring, so the kernel itself orders the
// commands; a synchronous send (0x5002e39d) posts and waits on its own reply queue, which the reply readies.
//
// With it on: the lab activates the task (act_tsk) after the display task init and before the start's DISPLAY OPEN
// (I: the camera's boot starts the static task in its own order, not read), and from then on every DISPLAY message
// goes through the kernel: another task's synchronous send and the display manager's request run natively (no
// S-DISPQ run, no kept message: the task's queue keeps them), core 3's message through CPU 0's CPUCONN proxy
// (S-DISPQ3) stays in the queue for the task to take, and the lab's own commands (the start's OPEN) are a
// synchronous send made on the lab task (H-DISPSEND), which waits on its reply queue while the kernel runs the
// DISPLAY task (priority 26, above the lab task's 60). Nothing runs the loop on a harness stack.
//
// What S-DISPQ still does with it on: the DISPLAY task's replies to queue 6 (0x501c490c / 0x501c496d), which
// S-CAMAPP's pump delivers after the step where the camera application runs natively and which are recorded and
// dropped where S-CAMAPP stands in for it (camapp 1), as before; and the record (the step's dispq list, here one entry
// per message the task takes, with its sender's task). The display stand-ins scoped to a display run (the vsync waits,
// OlyTaSS's display clock, S-PROP, get_tid, S-HISTEND) see the DISPLAY task's own running as a display run
// (menu.mjs in_display_run), except its vsync waits while the lab task waits for the firmware: those block in the
// kernel (K-DISPVSYNC, vsync_wait below; docs/hle-gaps/4.1.md 4.1.20).
import { A, MODEL } from '../fw/model.mjs';
import { FirmwareError, where, disasm } from './hle.mjs';
import { ValueError } from './errors.mjs';
import { unpack, u16 } from '../util/bytes.mjs';
import { show } from '../util/show.mjs';
import { OPENED_WORD, HDMI_MASK } from './display.mjs';
import { flagControlBlock, FLGCB_PTN } from './menu.mjs';
import { non_task_context } from './kernel.mjs';
import { packRegs } from './sim.mjs';

export const DISPLAY_ENTRY = A(0x501C3035), DISPLAY_TID_WORD = A(0x60042D92), DISPLAY_QUEUE_WORD = A(0x600432D4);
export const RECV_CALL = A(0x501C308B), RECV_RETURN = A(0x501C3092), MSG_AT = 44, DISPLAY_PRI = 26, DISPLAY_STATIC_ID = 54;
export const SYNC_SEND = A(0x5002E39D);
// the HDMI open's SCDC write (0x501d5186): after the DDC write command it polls 0x94 for any of bits 5..7 with no
// timeout, first at 0x501d51c9 (the reads 0x501d55d8(148) at 0x501d51cc / 0x501d51da / 0x501d51ec, D). E146's and
// E147's copies of the function (0x501db234, 0x501e2b91 by the port) have the same bytes but for the call displacements,
// so the poll is at the same offset (D)
export const SCDC_POLL = A(0x501D5186) + 0x43;
// IRQ 239's level (the HDMI init attaches it at level 5, X: test_hdmi.mjs)
const HDMI_IRQ_LEVEL = 5;
const TTS_WAI = 4;
// K-DISPVSYNC: the lab time one wait of the DISPLAY task for a frame may take before it is an error (a frame is 16.7 ms
// on the TFT and the EVF, 20 ms at the slowest of display.mjs PERIODS_US)
const VSYNC_WAIT_LIMIT_NS = 200000000;
// the bodies whose DISPLAY task, queue and send the lab reads through the port (E143's addresses carried to E146's and
// E147's builds by src/fw/ports.mjs; the task's id, priority and dormancy are checked at its start, X)
export const TASK_MODELS = ['E143', 'E146', 'E147'];
// the DISPLAY task's static id: 54 on E143, 55 on E146 and E147 (X: the one static task with the loop's entry, and the
// id word the firmware's task creation filled holds the same id)
const STATIC_IDS = { E143: 54, E146: 55, E147: 55 };
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// the option's value (play.mjs: env.display_task, else OM_EMU_DISPLAY): 'auto' (the default, also for none), 'task' or
// 'lab'
export function displayTaskOption(v = 'auto') {
  if (v !== 'auto' && v !== 'lab' && v !== 'task') throw new ValueError(`the display option ${show(v)}: auto, task or lab (OM_EMU_DISPLAY)`);
  return v;
}
// the mode a session runs: 'auto' is the task on the bodies whose loop is read (TASK_MODELS) where the lab has a lab task
// on the firmware's kernel (K-native), else the lab's runs; 'task' and 'lab' as given ('task' elsewhere is refused by
// DisplayTask)
export function displayTaskMode(v, model = MODEL, kNative = true) {
  const o = displayTaskOption(v);
  if (o !== 'auto') return o;
  return TASK_MODELS.includes(model) && kNative ? 'task' : 'lab';
}

export class DisplayTask {
  constructor(lab) {
    if (!TASK_MODELS.includes(MODEL)) throw new ValueError(`OM_EMU_DISPLAY=task: the DISPLAY task's loop is read on ${TASK_MODELS.join(', ')} only, not ${MODEL}`);
    if (!lab.lt || !lab.nk) throw new ValueError('OM_EMU_DISPLAY=task needs K-native (a lab task)');
    this.lab = lab;
    this.tid = null;
    this.queue = null;
    this.taken = [];               // each message the task took: {step, cmd, words, from (the sender's task, word 1 aside)}
    this.lab_sends = [];           // H-DISPSEND: the lab's own commands {cmd, status}
    this.receives = 0;             // the task's calls of its receive
    this.waiting = false;          // in its receive since the last call of it
    this.hdmi_opens = [];          // --hdmi on: the HDMI channel's line time set at a command's end {step, cmd, ...line}
    this.vsync = true;             // K-DISPVSYNC on (start(): off under the mutant no-dispvsync)
    this.vsync_waiting = null;     // K-DISPVSYNC: the open wait {flag, bits, ra (its return), cb (the flag's FLGCB), at, from}
    this.vsync_waits = 0;          // K-DISPVSYNC: the waits that blocked in the kernel, their lab time, and the idle
    this.vsync_ns = 0;             // point's moves of lab time while one was open
    this.idle_moves = 0;
  }
  // whether the running task is the DISPLAY task
  running() { return this.tid !== null && this.lab.lt.current() === this.lab.lt.tcb(this.tid); }
  // act_tsk on the static DISPLAY task, which runs (priority 26 over the lab task's 60) to its first receive
  start() {
    const lab = this.lab, nk = lab.nk;
    const ids = [];
    for (const [t, [e]] of nk.tasks()) if (e === DISPLAY_ENTRY) ids.push(t);
    if (ids.length !== 1) throw new FirmwareError(`K-DISPTASK: static tasks with entry ${h8(DISPLAY_ENTRY)}: ${show(ids)}`);
    const tid = ids[0], word = u16(lab.sim.read(DISPLAY_TID_WORD, 2), 0);
    if ((tid & 0xFFF) !== STATIC_IDS[MODEL] || word !== tid) throw new FirmwareError(`K-DISPTASK: the DISPLAY task is ${tid}, its id word ${h8(DISPLAY_TID_WORD)} holds ${word}, not ${STATIC_IDS[MODEL]}`);
    if (nk.priority(tid) !== DISPLAY_PRI) throw new FirmwareError(`K-DISPTASK: task ${tid}'s priority is ${nk.priority(tid)}, not ${DISPLAY_PRI}`);
    if (nk.state(tid) !== 0x10) throw new FirmwareError(`K-DISPTASK: the DISPLAY task is not dormant before its start (state ${nk.state(tid)})`);
    this.queue = u16(lab.sim.read(DISPLAY_QUEUE_WORD, 2), 0);
    this.tid = tid;
    lab.observe(RECV_CALL, (l, r) => this._recv_call(r), 'obs-disptask-recv');
    lab.observe(RECV_RETURN, (l, r) => this._recv_return(r), 'obs-disptask-taken');
    if (lab.hdmi) lab.observe(SCDC_POLL, (l, r) => this._scdc_poll(r), 'obs-disptask-scdc');
    lab.lt.allow.add(DISPLAY_ENTRY);
    this.vsync = lab.mutant !== 'no-dispvsync';
    if (this.vsync) lab.lt.idle_time = () => this.idle_time();
    const [rc] = nk.svc('act_tsk', { d0: tid }, null, 2000000);
    if (rc !== 0) throw new FirmwareError(`K-DISPTASK: act_tsk(${tid}) = ${rc}`);
    this.check_waiting('its start');
    return tid;
  }
  check_waiting(when) {
    const st = this.lab.nk.state(this.tid);
    if (st !== TTS_WAI || !this.waiting) throw new FirmwareError(`K-DISPTASK: after ${when} the DISPLAY task is not waiting in its receive (state ${st}, ${this.receives} receive(s))`);
  }
  _recv_call(r) {
    if (!this.running()) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop's receive ${h8(RECV_CALL)} reached by task ${this.lab._tsnd_task?.() ?? '?'}, not the DISPLAY task`);
    if ((r.d0 & 0xFFFF) !== this.queue) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop receives on queue ${r.d0 & 0xFFFF}, not ${this.queue}`);
    this.receives += 1;
    this.waiting = true;
    const lab = this.lab, rec = lab.dispq_open;
    lab.dispq_open = null;                         // the command before has replied
    // the command opened the HDMI device (cmd 45; the opened word's HDMI part): its channel runs from here on at the
    // format table's timing (DisplayLab.hdmi_line), as S-DISPQ's run end sets it (play.mjs _dispq_run). Here, at the
    // task's return to its receive, the sender (lower priority) has not yet run on, so the line time is set before
    // anything waits on the channel's vsync (X under camapp 3: setOutputType's wait at 0x501de81d). The getters run
    // as a lab call on the DISPLAY task's time (hdmi_line takes the free nested-run slot inside another lab call), and
    // the task's registers are put back before its receive runs
    if (lab.hdmi && !lab.line_ns.has('hdmi') && (lab.sim.u32(OPENED_WORD) & HDMI_MASK)) {
      const line = lab.hdmi_line(lab.sim.u32(OPENED_WORD) & HDMI_MASK);
      lab.sim.set_registers(r);
      this.hdmi_opens.push({ step: lab.step_tag, cmd: rec?.cmd ?? null, ...line });
      if (rec) rec.hdmi_line = line;
    }
  }
  // --hdmi on: the HDMI open's SCDC write polls 0x94 for the DDC's done bits, which the device sets at once (I,
  // src/dev/hdmi.mjs) and IRQ 239's handler clears (it writes back bits 6 and 7, X). Where the DISPLAY task runs it with
  // IRQ 239 acceptable (PSW IE, IM above level 5) the handler takes them before the poll's first read and the poll spins
  // for good (X: control camapp 3, whose application task's send leaves the task at IM 7); the lab's runs, and the
  // task woken by the lab task inside a harness call, run it at IM 0 and the poll sees them (X). Which of the two the
  // camera does (the DDC write's time, the handler's order) is ?, so the case is an error, not a guess
  _scdc_poll(r) {
    if (!this.running()) return;
    const ie = (r.psw & 0x800) !== 0, im = (r.psw >>> 8) & 7;
    if (ie && im > HDMI_IRQ_LEVEL) {
      throw new FirmwareError(`K-DISPTASK: the HDMI open's SCDC-write poll ${h8(SCDC_POLL)} runs on the DISPLAY task at PSW 0x${(r.psw >>> 0).toString(16)} (IM ${im}): IRQ 239's handler would clear 0x94's done bits before the poll reads them, and the poll has no timeout; how the camera passes it is not known (docs/hle-gaps/4.1.md 4.1.9; OM_EMU_DISPLAY=lab runs it at IM 0)`);
    }
  }
  _recv_return(r) {
    const lab = this.lab;
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`K-DISPTASK: the DISPLAY loop's receive returned ${r.d0 | 0}`);
    this.waiting = false;
    const msg = lab.sim.read(r.sp + MSG_AT, 16), words = unpack('<4I', msg);
    const t = { step: lab.step_tag, cmd: words[2], words: words.map((w) => '0x' + w.toString(16)) };
    this.taken.push(t);
    // the step's record (play.mjs, rec.dispq): one entry per message taken; its replies to queue 6 (S-DISPQ's) go here
    const rec = { ...t, replies: [] };
    if (lab.dispq) lab.dispq.push(rec);
    lab.dispq_open = rec;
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
    this.check_waiting(`DISPLAY cmd ${cmd}`);
    return status;
  }
  // DisplayLab._sync_send with the task on: a synchronous DISPLAY send from a task runs natively; the DISPLAY task's
  // own would wait for itself
  sync_send(r) {
    if (this.running()) throw new FirmwareError(`K-DISPTASK: the DISPLAY task sends DISPLAY cmd ${r.d1} to its own queue synchronously from ${where(r.mdr)}: it would wait for its own reply`);
    this.lab.display_sends.push([r.d1, r.a0 ? this.lab.sim.read(r.a0, 16) : new Uint8Array(0), disasm(r.mdr)]);
    this.lab.passthrough(r);
  }
  // K-DISPVSYNC (the default with the task; the mutant no-dispvsync keeps the stand-in's wait for it): the DISPLAY
  // task's wait on a VSC vsync flag (OlyEvWt, menu.mjs route_rtos) blocks in the kernel, as on the camera (D: its
  // command handlers wait with the firmware's OlyEvWt on the flag the channel's frame ISR sets, e.g. DISPLAY cmd 17's
  // 0x501de8ba), while the lab task waits for the firmware (a settle, an idle slice: the kernel's settling) and outside
  // a display run. The lab keeps the vsync flags host-side (the rtos.mjs stand-ins); display.mjs _wait would run the lab
  // clock to the channel's next frame inside the waiting task, with no other task running and the interrupts due in
  // that time accepted where the mode puts them (inside the task under --irq any, at the next idle point under tb,
  // emu/FIDELITY-NOTES.md 1.8). Here the kernel's flag is given the host flag's pattern (clear: the stand-in's wait would
  // have run to the frame) and the native OlyEvWt blocks the task; lab time then moves only at the kernel's idle point
  // (idle_time), and the frame ISR's set (vsync_set) releases it. Returns false where the stand-in's wait stays: the
  // flag is already set once the interrupts the lab presents now are taken (it returns at once), or outside those
  // contexts (a harness call that runs the task, a display run)
  vsync_wait(r) {
    const lab = this.lab, lt = lab.lt;
    if (!this.vsync || !this.running() || !lt.time_mode || !lt.settling || (lab.depth ?? 0) > 0 || (lab.display_runs ?? 0) > 0) return false;
    if (this.vsync_waiting !== null) throw new FirmwareError(`K-DISPVSYNC: the DISPLAY task waits on vsync flag ${r.d0 & 0xFFFF} from ${where(r.mdr)} while its wait on flag ${this.vsync_waiting.flag} is open`);
    const flag = r.d0 & 0xFFFF, bits = r.d1 >>> 0, saved = { ...r };
    lab.kernel.deliver();                                   // as the stand-in's wait: the interrupts the lab presents now
    if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new FirmwareError('K-DISPVSYNC: registers not restored');
    const host = lab.kernel.flags.get(flag) ?? 0;
    if ((host & bits) >>> 0) return false;
    const cb = flagControlBlock(lab.nk, lab.sim, flag);
    if (cb === null) throw new FirmwareError(`K-DISPVSYNC: vsync flag ${flag} has no control block in the kernel`);
    const ra = saved.mdr >>> 0;
    if (lab.hooks.has(ra)) throw new FirmwareError(`K-DISPVSYNC: the wait's return ${where(ra)} is already hooked`);
    lab.sim.word(cb + FLGCB_PTN, host);
    this.vsync_waiting = { flag, bits, ra, cb, at: lab.lab_time(), from: where(ra) };
    lab.hook_rt(ra, (h, r2) => this._vsync_return(r2), 'K-DISPVSYNC return');
    lab.sim.run([], true);                                  // the kernel's own OlyEvWt: the task blocks
    return true;
  }
  // K-DISPVSYNC at the kernel's idle point (kernel.mjs LabTask idle_time: in a settle, and where nothing else would make
  // a task ready): while the DISPLAY task waits for a frame, lab time runs to the next device event (a timer's tick, the
  // channel's frame), whose interrupt the idle point then takes, as the camera's kernel idles until an interrupt.
  // Returns whether it moved lab time. A settle so ends with the DISPLAY task's command past its waits, as the
  // stand-in's wait ended it before, but with the other tasks and the interrupts' handlers run in the kernel's order
  // while it waits; an idle slice still ends at its target
  idle_time() {
    const w = this.vsync_waiting, lab = this.lab;
    if (w === null || !lab.lt.time_mode) return false;
    const now = lab.lab_time();
    if (now - w.at >= VSYNC_WAIT_LIMIT_NS) throw new FirmwareError(`K-DISPVSYNC: the DISPLAY task's wait on vsync flag ${w.flag} from ${w.from} not released after ${(now - w.at) / 1e6} ms of lab time`);
    lab.run_to_event(w.at + VSYNC_WAIT_LIMIT_NS);
    this.idle_moves += 1;
    return true;
  }
  // A set of a vsync flag (OlyEvSt, iOlyEvSt) while the DISPLAY task waits on it in the kernel: the host flag as the
  // stand-in sets it, and the kernel's own set, which releases the task (at the interrupt's end, from an ISR). A set in a
  // task's context then is not met in the sessions and is refused. Returns false for any other set
  vsync_set(name, r) {
    const w = this.vsync_waiting, lab = this.lab, flag = r.d0 & 0xFFFF;
    if (w === null || flag !== w.flag) return false;
    if (!non_task_context(lab)) throw new FirmwareError(`K-DISPVSYNC: ${name}(flag ${flag}) from ${where(r.mdr)} in a task's context while the DISPLAY task waits on the flag in the kernel`);
    lab.kernel.events.push(['rtos', name, `d0=0x${r.d0.toString(16)} d1=0x${r.d1.toString(16)} a0=0x${r.a0.toString(16)}`, where(r.mdr)]);
    lab.kernel.flags.set(flag, ((lab.kernel.flags.get(flag) ?? 0) | r.d1) >>> 0);
    lab.sim.run([], true);
    return true;
  }
  // The DISPLAY task back from its wait in the kernel: the host flag consumed as the stand-in's wait consumes it (the
  // bits waited for cleared) and the kernel's pattern set to it; another task returning through the same call site runs on
  _vsync_return(r) {
    const w = this.vsync_waiting, lab = this.lab;
    if (w === null || !this.running()) { lab.sim.run([], true); return; }
    lab.hooks.delete(w.ra);
    this.vsync_waiting = null;
    const host = lab.kernel.flags.get(w.flag) ?? 0;
    if ((r.d0 | 0) !== 0 || !((host & w.bits) >>> 0)) throw new FirmwareError(`K-DISPVSYNC: the DISPLAY task's wait on vsync flag ${w.flag} returned ${r.d0 | 0} with the host flag 0x${host.toString(16)} (waited for 0x${w.bits.toString(16)})`);
    lab.kernel.flags.set(w.flag, (host & ~w.bits) >>> 0);
    lab.sim.word(w.cb + FLGCB_PTN, (host & ~w.bits) >>> 0);
    this.vsync_waits += 1;
    this.vsync_ns += lab.lab_time() - w.at;
    lab.sim.run([], true);
  }
  doc() {
    return { tid: this.tid, queue: this.queue, receives: this.receives, taken: this.taken.length, lab_sends: this.lab_sends, ...(this.vsync_waits ? { vsync_waits: this.vsync_waits, vsync_ms: Math.round(this.vsync_ns / 1e4) / 100 } : {}), ...(this.hdmi_opens.length ? { hdmi_opens: this.hdmi_opens } : {}) };
  }
}
