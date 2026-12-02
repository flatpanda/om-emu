// K-DISPTASK: the DISPLAY task as a real kernel task (architecture phase 4, emu/ARCHITECTURE.md C04; docs/hle-gaps/4.1.md
// 4.1.9, 2026-12-02), E143, opt-in: env.display_task or OM_EMU_DISPLAY 'task' ('lab', the default, keeps S-DISPQ's per-message
// runs on the sender's task, src/lab/dispq.mjs).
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
// (menu.mjs in_display_run).
import { A, MODEL } from '../fw/model.mjs';
import { FirmwareError, where, disasm } from './hle.mjs';
import { ValueError } from './errors.mjs';
import { unpack, u16 } from '../util/bytes.mjs';
import { show } from '../util/show.mjs';

export const DISPLAY_ENTRY = A(0x501C3035), DISPLAY_TID_WORD = A(0x60042D92), DISPLAY_QUEUE_WORD = A(0x600432D4);
export const RECV_CALL = A(0x501C308B), RECV_RETURN = A(0x501C3092), MSG_AT = 44, DISPLAY_PRI = 26, DISPLAY_STATIC_ID = 54;
export const SYNC_SEND = A(0x5002E39D);
const TTS_WAI = 4;
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// the option's value (play.mjs: env.display_task, else OM_EMU_DISPLAY): 'lab' (the default, also for none) or 'task'
export function displayTaskOption(v = 'lab') {
  if (v !== 'lab' && v !== 'task') throw new ValueError(`the display option ${show(v)}: lab or task (OM_EMU_DISPLAY)`);
  return v;
}

export class DisplayTask {
  constructor(lab) {
    if (MODEL !== 'E143') throw new ValueError(`OM_EMU_DISPLAY=task: the DISPLAY task's loop is read on E143 only, not ${MODEL}`);
    if (lab.hdmi) throw new ValueError('OM_EMU_DISPLAY=task with --hdmi on: the HDMI channel\'s line time after the open (play.mjs _dispq_run) is not wired to the task');
    if (!lab.lt || !lab.nk) throw new ValueError('OM_EMU_DISPLAY=task needs K-native (a lab task)');
    this.lab = lab;
    this.tid = null;
    this.queue = null;
    this.taken = [];               // each message the task took: {step, cmd, words, from (the sender's task, word 1 aside)}
    this.lab_sends = [];           // H-DISPSEND: the lab's own commands {cmd, status}
    this.receives = 0;             // the task's calls of its receive
    this.waiting = false;          // in its receive since the last call of it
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
    if ((tid & 0xFFF) !== DISPLAY_STATIC_ID || word !== tid) throw new FirmwareError(`K-DISPTASK: the DISPLAY task is ${tid}, its id word ${h8(DISPLAY_TID_WORD)} holds ${word}, not ${DISPLAY_STATIC_ID}`);
    if (nk.priority(tid) !== DISPLAY_PRI) throw new FirmwareError(`K-DISPTASK: task ${tid}'s priority is ${nk.priority(tid)}, not ${DISPLAY_PRI}`);
    if (nk.state(tid) !== 0x10) throw new FirmwareError(`K-DISPTASK: the DISPLAY task is not dormant before its start (state ${nk.state(tid)})`);
    this.queue = u16(lab.sim.read(DISPLAY_QUEUE_WORD, 2), 0);
    this.tid = tid;
    lab.observe(RECV_CALL, (l, r) => this._recv_call(r), 'obs-disptask-recv');
    lab.observe(RECV_RETURN, (l, r) => this._recv_return(r), 'obs-disptask-taken');
    lab.lt.allow.add(DISPLAY_ENTRY);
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
    this.lab.dispq_open = null;                    // the command before has replied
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
  doc() {
    return { tid: this.tid, queue: this.queue, receives: this.receives, taken: this.taken.length, lab_sends: this.lab_sends };
  }
}
