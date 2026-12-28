// The camera's sleep and its wake on E143, E146 and E147 (the option sleep on, with CPUs 1, 2 and 3 native;
// docs/hle-gaps/4.7.md 4.7.71), by the firmware's own code: the task PWR_STANDBY takes the sleep's command 1 {ms} and
// calls the low-power function in the boot library's window; that stops the drivers and the other three cores, puts
// the DRAM into self refresh and looks for a reason to wake with its interrupts off; then it does all of it back, in
// place (no reset, no start), and answers 0 for a wake and 1 for the time limit. Addresses are E143's.
//
//   H-SUSPEND   PWR_STANDBY's static task, which the boot starts and the lab, ending the init task, did not, is
//               started at the bring-up, after its init (0x50046660, from the boot's 0x500248fc), which sets the
//               DRAM's state word 0x97f00118 to 2, in use: with 0 the function would leave the self refresh out. Core
//               0 gets the window's 4 KiB at 0x50002000 from the image, as its own boot copies them (Cores.window0);
//               each other core halts at its store of 8 to (0x8040) in the sleep's part of the tick handler
//               (0x50038771). At the head of the wake loop (0x51a70193) CPU 0 has found no reason to wake: the lab
//               moves its clock to the next device event instead of running the loop's empty passes, by LOOK_NS at
//               most, and lets the firmware look again; so it does for the clocks' 60/1024 s delay (0x51a708b7).
//               Where the lab's wait ends first, CPU 0 stays there (Parked, kernel.mjs) until the next wait; in
//               between no firmware runs, and a call of the lab's is an error.
//   H-PRECONTASK IMG_PRECON's static task (17, entry 0x50537e85), which the lab did not start (I: the boot does; its call is
//               not read), is started once the application runs, after its module's init (0x502a49b3, from the boot's 0x501e8ec0), which
//               H-RECPRECON (rec.mjs) then leaves out. The drivers' stop and their start each send it command 4
//               (0x5012417d, to the queue of the word 0x6004321a, without a limit), and nothing else reads that queue:
//               it was full after seven sleeps, and the eighth held the application for good (X). The task then builds
//               the white-balance table anew (0x50397e12) and logs WB_LOG each time, as the init does: the sensor's three
//               curves it sums (properties 0xaa92, 0xaaa2, 0xaab2) are the body's own values, 0 in the lab (X), and a sum of
//               0 is its error 0x7102 (0x50398dd4..0x50398e06, D). The power-off sends the command too
//   S-EYEWAKE   (E147, only where the eye sensor's driver does not run: the mutants of PlaySession.eye_bring_up) the start of
//               the eye sensor on the way back (0x500527a9 there) returns at once: it marks the sensor as running, and
//               without the chip on the IIC bus the next sleep sent it its stop (0x50052195) and waited for good for the
//               transfer's end (0x5005248d, X). With the driver (S-EYEPROX, eye.mjs) the sleep's stop has it stand still,
//               the eye word 0, and only this start has it poll again (docs/hle-gaps/4.7.md 4.7.71)
// A-SUSPEND-1 and A-SUSPEND-2: src/dev/suspend.mjs. A-SUSPEND-3 (I): CPU 0's kick of a core whose word +0x900 is 1
// ends that core's halt, though its interrupt is off (src/dev/intc.mjs, Cores._kicked)
import { BOARD, boardKnows } from '../fw/board.mjs';
import { SCPU_BASE } from '../dev/scpu.mjs';
import { A, IMAGE_BASE } from '../fw/model.mjs';
import * as K from './kernel.mjs';
import { EXPECTED_ERRLOG } from './display.mjs';
import { disasm, runtime } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const WINDOW = 0x2000, WINDOW_SIZE = 0x1000, LOCAL = 0x50000000;   // the window's place in a core's local page (0x5000020c, D)
const TASK_SPAN = 0x40;       // PWR_STANDBY loads its queue's id word right after its entry (0x5004666e)
const WINDOW_INTACT = 0x700;  // the other cores' boot stack ends at 0x500027fc (0x50008f1e), in their own copy; CPU 0's at 0x500007fc
const TASK_INIT = 9;          // the boot's call for it lies right before the task's entry: `call; exthu d0; ret` (0x50046660)
const PRECON_INIT = 0x502A49B3;       // IMG_PRECON's module init, which binds the task's two queues
const PRECON_LOAD = 0x17, PRECON_SPAN = 0x70;   // in it the load of its second queue's id word (0x502a49ca); the task's first is at +0x4a (0x50537ecf)
const WB_LOG = 0x2A001001;            // 0x5039813a
const LOOK_NS = 1e9;          // a pass a second at least: the loop kicks the watchdog, which it has set to 2 s

// b's one place of the bytes at (null: any), or an error that names what
function one(b, bytes, what) {
  const found = [];
  for (let i = b.indexOf(bytes[0]); i >= 0; i = b.indexOf(bytes[0], i + 1)) if (bytes.every((v, k) => v === null || b[i + k] === v)) found.push(i);
  if (found.length !== 1) throw new FirmwareError(`H-SUSPEND: ${found.length} places of ${what}, want one`);
  return found[0];
}
// whether the code at e (disassembly notation) has the bytes of load in its first span ones
function loads(img, e, load, span) {
  const b = img.subarray(e - LOCAL, e - LOCAL + span);
  for (let i = 0; i + load.length <= b.length; i++) if (load.every((v, k) => b[i + k] === v)) return true;
  return false;
}
const word = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, v >>> 24];
// the window's bytes, from the image the boot copies them from (0x500001dc, 0x500001fe): head, the start of another
// core's copy, says where
function windowOf(img, head) {
  const o = one(img, [...head], 'the boot library\'s window');
  return img.slice(o, o + WINDOW_SIZE);
}
// in the window's bytes: the wake loop's head and the first instruction after it, from the loop's end, `mov d2,d3;
// exthu d3; cmp a3,d3` (E147: `cmp 65535,d3`), `beq head`: d2 is 0xffff while no reason was found
export function wakeLoop(win) {
  for (const cmp of [[0xF1, 0x9F], [0xFC, 0xCB, 0xFF, 0xFF, 0, 0]]) {
    const end = [0x8B, 0x1F, ...cmp, 0xC8];
    let at = null;
    try { at = one(win, end, 'the wake loop\'s end'); } catch { continue; }
    const beq = at + end.length - 1;
    return { head: beq + (win[beq + 1] << 24 >> 24), out: beq + 2 };
  }
  throw new FirmwareError('H-SUSPEND: the window has no wake loop of the known form');
}
// in the run-time image: the instruction after the cores' halt of the sleep, `mov 8,d0; movhu d0,(0x8040)` with five
// nops, which follows the last core's store to its word sleep_mask (`mov d0,(abs32)`)
export function sleepHalt(img, mask) {
  const store = [0xFC, 0x81, ...word(mask)], halt = [0x80, 0x08, 0x03, 0x40, 0x80, 0xCB, 0xCB, 0xCB, 0xCB, 0xCB];
  return one(img, [...store, ...halt], 'the sleep\'s halt') + store.length + 5;
}

// in the window: the clocks' delay of d0 / 1024 s before the PLLs are used again (0x51a708b7, 60 from 0x51a706e6), a
// loop on the sub-CPU's clock at the address clock: `mov clock,a1; mov (a1),d1; lsr 5,d1`
export const clockDelay = (win, clock) => one(win, [0xFC, 0xDD, ...word(clock), 0x75, 0xF8, 0xC5, 5], 'the clocks\' delay');

// the function that starts the eye sensor again on the way back (E147 0x500527a9), or null where the window has no
// such pair: of the functions the window calls (win, run at base), `mov 3,d0; call X; ret` with `mov 2,d0; call X;
// ret` for the way in
export function eyeRestart(img, win, base) {
  const dv = new DataView(win.buffer, win.byteOffset, win.byteLength), found = [];
  for (let i = 0; i + 7 <= win.length; i++) {
    if (win[i] !== 0xDD) continue;
    const o = (base + i + dv.getInt32(i + 1, true)) - IMAGE_BASE, b = o >= 0 && o + 10 <= img.length ? img.subarray(o, o + 10) : null;
    if (b !== null && b[0] === 0x80 && b[2] === 0xCD && b[7] === 0xDF) found.push({ at: o, n: b[1], to: o + 2 + ((b[3] | b[4] << 8) << 16 >> 16) });
  }
  const starts = found.filter((x) => x.n === 3 && found.some((y) => y.n === 2 && y.to === x.to));
  if (starts.length > 1) throw new FirmwareError(`H-SUSPEND: ${starts.length} pairs of the eye sensor's stop and start in the window`);
  return starts.length ? LOCAL + starts[0].at : null;
}

export class Suspend {
  // whether the session's machine has what the low-power function needs
  static of(session) { return boardKnows('suspend') && session.cpu1_native && session.cpu2_native && session.cpu3_native && session.opts.mutant !== 'no-suspend' ? new Suspend(session) : null; }
  constructor(session) {
    this.s = session; this.lab = session.lab;
    this.look = true;              // the next arrival at the loop's head runs a pass
    this.asleep = null;            // {t0} while CPU 0 is in the wake loop
    this.sleeps = [];              // {t0, ms, passes, answer} of each sleep that ended
    this.passes = 0;
    this.tid = null;
    this.eye_starts = 0;           // S-EYEWAKE
    this.precon_tid = null;        // H-PRECONTASK
  }
  // after the other cores' bring-up. queue: the address of the id word of PWR_STANDBY's queue (fact power.sleep)
  bring_up(queue) {
    const { lab } = this, { sim } = lab, { cores, devices } = sim.m;
    const load = [0xFC, 0xAC, ...word(queue)], ids = [...lab.nk.tasks()].filter(([, [e]]) => e !== null && loads(lab.image, e, load, TASK_SPAN));
    if (ids.length !== 1) throw new FirmwareError(`H-SUSPEND: ${ids.length} static tasks load the sleep's queue word ${h8(queue)}, want PWR_STANDBY alone`);
    const [[tid, [entry]]] = ids, win = windowOf(lab.image, cores.localBytes(WINDOW, WINDOW_INTACT)), { head, out } = wakeLoop(win), at = (o) => disasm((LOCAL + WINDOW + o) >>> 0);
    cores.window0(WINDOW, win);
    const halt = runtime(LOCAL + sleepHalt(lab.image, BOARD.intc.banks[3] + BOARD.intc.sleep_mask));
    for (const n of cores.others) cores.addHalts([halt], n);
    devices.suspend.connect(() => cores.others.reduce((bits, n) => bits | (cores.state(n).halted ? 1 << n : 0), 0));
    lab.hook(at(head), (h, r) => this.pass(r), 'H-SUSPEND');
    lab.hook(at(clockDelay(win, SCPU_BASE + BOARD.scpu.clock[1])), (h, r) => this.delay(h, r), 'H-SUSPEND');
    const eye = eyeRestart(lab.image, win, LOCAL + WINDOW);
    if (eye !== null && !this.s.eye_sensor) lab.hook(eye, (h, r) => { this.eye_starts += 1; h.finish(r, { d0: 0 }); }, 'S-EYEWAKE');
    lab.observe(at(out), (l, r) => this.woke(r), 'obs-suspend-end');
    const o = entry - LOCAL - TASK_INIT;
    if (![0xCD, null, null, 0, 0, 0x1C, 0xDF, 0, 4].every((v, k) => v === null || lab.image[o + k] === v)) throw new FirmwareError(`H-SUSPEND: no init right before PWR_STANDBY's entry ${h8(entry)}`);
    lab.step('H-SUSPEND PWR_STANDBY\'s init', () => lab.call((entry - TASK_INIT) >>> 0, null, null, null, 2000));
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new FirmwareError(`H-SUSPEND: act_tsk(${tid}) = ${rc}`);
    this.s.settle('H-SUSPEND');
    if (lab.nk.state(tid) !== 4) throw new FirmwareError(`H-SUSPEND: PWR_STANDBY's task ${tid} (${h8(entry)}) is ${lab.nk.state(tid)} after its start, not waiting`);
    this.tid = tid;
  }
  // H-PRECONTASK, once the application runs. (H-EXPINIT, take.mjs, may have run the init before)
  start_precon() {
    const { lab } = this, init = A(PRECON_INIT), at = init - LOCAL + PRECON_LOAD, load = [...lab.image.subarray(at, at + 6)];
    if (load[0] !== 0xFC || load[1] !== 0xAC) throw new FirmwareError(`H-PRECONTASK: IMG_PRECON's init ${h8(init)} does not load its queue's id word at +${PRECON_LOAD}`);
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e !== null && loads(lab.image, e, load, PRECON_SPAN));
    if (ids.length !== 1 || lab.nk.state(ids[0][0]) !== 0x10) throw new FirmwareError(`H-PRECONTASK: ${ids.length} static tasks load the queue word of IMG_PRECON's init, want one dormant: ${JSON.stringify(ids)}`);
    const [[tid, [entry]]] = ids;
    if (this.s.camapp?.take?.exp_tid == null) {
      const rc = lab.call(init, null, null, null, 2000000).d0 & 0xFFFF;
      if (rc !== 0) throw new FirmwareError(`H-PRECONTASK: IMG_PRECON's init ${h8(init)} returned ${rc}`);
      this.s.settle('H-PRECONTASK init');
    }
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new FirmwareError(`H-PRECONTASK: act_tsk(${tid}) = ${rc}`);
    this.s.settle('H-PRECONTASK');
    if (lab.nk.state(tid) !== 4) throw new FirmwareError(`H-PRECONTASK: task ${tid} (${h8(entry)}) is ${lab.nk.state(tid)} after its start, not waiting`);
    this.precon_tid = tid;
    EXPECTED_ERRLOG.set(WB_LOG, 'the white-balance table\'s sums are 0: the sensor\'s curves are the body\'s own values, which the lab has not');
  }
  // PWR_STANDBY waits for its next command: the sleep and all the firmware does after it are over
  waits() { return this.lab.nk.state(this.tid) === 4; }
  // CPU 0 at the head of the wake loop
  pass(r) {
    const { lab } = this, { lt } = lab;
    if (!lt.settling) throw new FirmwareError('H-SUSPEND: the wake loop outside a wait of the lab task\'s');
    if (this.asleep === null) { this.asleep = { t0: lab.lab_time() }; this.passes = 0; this.look = true; }
    if (!this.look) {
      const now = lab.lab_time(), target = lt.wait_target;
      if (target === null || now >= target) { this.look = true; throw new K.Parked({ ...r, fault: 0 }); }
      lab.run_to_event(Math.min(target, now + LOOK_NS));
      lab.sim.set_registers({ ...r, fault: 0 });
    }
    this.look = false;
    this.passes += 1;
    lab.passthrough(r);
  }
  // the delay's lab time in one go: 60 ms of the loop are some 30 million instructions
  delay(h, r) {
    const { lab } = this, end = lab.lab_time() + Math.ceil((r.d0 >>> 0) * 1e9 / 1024);
    while (lab.lab_time() < end) lab.run_to_event(end);
    h.finish(r);
  }
  woke(r) {
    const { t0 } = this.asleep, now = this.lab.lab_time();
    this.sleeps.push({ t0, ms: (now - t0) / 1e6, passes: this.passes, answer: r.d2 & 0xFFFF });
    this.asleep = null;
  }
}
