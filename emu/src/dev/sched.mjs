// Machine-owned time (createMachine's time option, off by default; emu/ARCHITECTURE.md F06, F26,
// docs/om1-intc-timer-spec.md section 6): the device event scheduler and the instruction clock that moves the lab
// clock (src/dev/timer.mjs Clock) as the CPU executes.
//
// Scheduler: one source of the lab clock that holds the devices' own one-shot events, {at, owner, key}: a device
// schedules an event at an absolute lab time in ns (at(), replacing its earlier event of that key) or cancels it
// (cancel()), and the clock calls owner.onEvent(key, at) when its time comes, events of one instant in the order they
// were scheduled. An event holds its owner by reference and a key, not a closure, so the machine's reflective device
// snapshot (src/debug/snapshot.mjs) copies the queue whole: the owners are devices, kept by identity. A device that
// publishes a debug window registers with publishers, and the scheduler's clock source publishes it with the others.
//
// MachineTime: executed instructions advance the lab clock at a stated rate, nsPerInsn ns per instruction of CPU 0
// (A-INSNTIME, a named assumption until measured on a camera: the default 2 ns is I, a core of a few hundred MHz
// retiring about one instruction a cycle). The machine counts CPU 0's instructions itself, from the instruction
// counter's value at the start of each run or step (mark), so a harness that rewrites register 15 between runs moves
// no time (F26). The time is committed into the clock (sync) at every device access of the CPU (src/core/mem.mjs
// ctx.io), so a device sees the lab time of the accessing instruction and every event due by then has fired; and at
// the end of each slice of a continue: the machine runs a continue in slices that end at the instruction at or past
// which the next event is due, and at most `quantum` instructions long (A-TIMESLICE: an event a device schedules
// inside a slice for a time before the slice's end fires at the next device access or at the slice's end, at most
// quantum instructions late). The second core's instructions take no time of their own: its turn runs at core 0's
// instant (A-INTERLEAVE). The lab's doorbells (ADVANCE, RUN_TO_FRAME, RUN_TO_EVENT) still move the clock too; the
// lab time is their jumps plus the instructions' time.
import { CLOCK_NONE } from './timer.mjs';

export class Scheduler {
  constructor(clock) {
    this.clock = clock;
    this.q = [];                                  // {at, seq, owner, key}, sorted by at, then seq
    this.seq = 0;
    this.fired = 0;                               // events fired (the debugger's view)
    this.publishers = [];                         // devices whose publish() the clock's publish calls
    clock.add({ next: () => this.next(), fire: (at) => this.fire(at), publish: () => { for (const d of this.publishers) d.publish(); } });
  }
  // owner's event `key` at lab time `at` (an integer ns, not before the clock's time: an event in the past is a model
  // bug and throws), replacing the owner's earlier event of that key
  at(at, owner, key) {
    if (!Number.isInteger(at) || at < this.clock.t) throw new Error(`scheduler: an event at ${at} ns before the lab time ${this.clock.t} (model bug)`);
    this.cancel(owner, key);
    const e = { at, seq: this.seq++, owner, key };
    let i = this.q.length;
    while (i > 0 && this.q[i - 1].at > at) i--;
    this.q.splice(i, 0, e);
    return e;
  }
  cancel(owner, key) {
    const i = this.q.findIndex((e) => e.owner === owner && e.key === key);
    if (i >= 0) this.q.splice(i, 1);
  }
  pending(owner, key) { return this.q.find((e) => e.owner === owner && e.key === key)?.at ?? null; }
  next() { return this.q.length ? this.q[0].at : CLOCK_NONE; }
  // every event due at `at`, in order; one that a fired event schedules for the same instant fires in this call too
  fire(at) {
    while (this.q.length && this.q[0].at === at) {
      const e = this.q.shift();
      this.fired++;
      e.owner.onEvent(e.key, at);
    }
  }
}

export const INSN_NS_DEFAULT = 2, QUANTUM_DEFAULT = 1000;
export class MachineTime {
  // clock: the lab clock; insns0(): CPU 0's instruction counter (the running core's S.insns, or core 0's saved one
  // while the second core runs a turn)
  constructor(clock, { nsPerInsn = INSN_NS_DEFAULT, quantum = QUANTUM_DEFAULT } = {}, insns0) {
    if (!Number.isInteger(nsPerInsn) || nsPerInsn < 1) throw new RangeError(`time: nsPerInsn ${nsPerInsn}: a positive integer of ns`);
    if (!Number.isInteger(quantum) || quantum < 1) throw new RangeError(`time: quantum ${quantum}: a positive instruction count`);
    this.clock = clock; this.nsPerInsn = nsPerInsn; this.quantum = quantum; this.insns0 = insns0;
    this.mark = 0;                                // CPU 0's counter at the last commit
    this.retired = 0;                             // CPU 0's instructions since the machine's creation (machine-owned)
    this.ns = 0;                                  // lab ns the instructions moved the clock by
    this.slices = 0;                              // continue slices the time model ended
    this.inSync = false;
  }
  // a run or step begins: count from the counter as it is (a harness write of register 15 before it moves no time)
  begin() { this.mark = this.insns0(); }
  // commit the instructions since the mark: advance the clock by their time, firing what falls due (publishing the
  // devices' windows only then; publish() does it at a run's end)
  sync() {
    if (this.inSync) return;
    const now = this.insns0(), n = now - this.mark;
    this.mark = now;
    if (n <= 0) return;                           // (a rewritten counter: no time)
    this.retired += n;
    const dt = n * this.nsPerInsn, target = this.clock.t + dt;
    this.ns += dt;
    if (this.clock.next() > target) { this.clock.t = target; return; }
    this.inSync = true;
    try { this.clock.advance(target, false); } finally { this.inSync = false; }
  }
  // the instructions of the next slice: to the first at or past the next event, at most quantum, at most max
  budget(max) {
    const next = this.clock.next();
    let k = this.quantum;
    if (next !== CLOCK_NONE) k = Math.min(k, Math.max(1, Math.ceil((next - this.clock.t) / this.nsPerInsn)));
    return Math.min(k, max);
  }
  publish() { this.clock.publish(); }
  state() { return { nsPerInsn: this.nsPerInsn, quantum: this.quantum, retired: this.retired, ns: this.ns, slices: this.slices, t: this.clock.t }; }
}
