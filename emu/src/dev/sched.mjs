// Machine-owned time (createMachine's time option, on by default since 2026-12-03; emu/ARCHITECTURE.md F06,
// F26, docs/om1-intc-timer-spec.md section 6): the device event scheduler and the instruction clock that moves the
// lab clock (src/dev/timer.mjs Clock) as the CPU executes.
//
// Scheduler: one source of the lab clock that holds the devices' own one-shot events, {at, owner, key}: a device
// schedules an event at an absolute lab time in ns (at(), replacing its earlier event of that key) or cancels it
// (cancel()), and the clock calls owner.onEvent(key, at) when its time comes, events of one instant in the order they
// were scheduled. An event holds its owner by reference and a key, not a closure, so the machine's reflective device
// snapshot (src/debug/snapshot.mjs) copies the queue whole: the owners are devices, kept by identity. A device that
// publishes a debug window registers with publishers, and the scheduler's clock source publishes it with the others.
//
// MachineTime: executed instructions advance the lab clock at a stated rate, nsPerInsn ns per instruction
// (A-INSNTIME, a named assumption until measured on a camera: the default 2 ns is I, a core of a few hundred MHz
// retiring about one instruction a cycle). Which instructions count is the option's `cores` rule:
//   'all' (the default, A-CORETIME): every core's. The machine runs its cores one at a time on one interpreter
//     (src/core/cores.mjs, A-INTERLEAVE), so they share one timeline: a turn of another core moves the clock by its
//     own instructions from the instant core 0 stopped at, and its device accesses see the lab time of their own
//     instruction, as core 0's do. Against the camera, whose cores run side by side, each of k busy cores runs at 1/k
//     of the rate per lab ns (a halted or sleeping core takes no turn, so moves no time); the rule keeps the lab
//     clock monotonic and every device access at a time no event has passed, which a parallel rule (a turn replaying
//     the interval core 0 has just run) would not.
//   'core0' (the first round's rule, kept for comparison): CPU 0's alone; another core's turn runs at core 0's
//     instant and moves nothing.
// The machine counts the instructions itself, from the counters' value at the start of each run or step (mark), so a
// harness that rewrites register 15 between runs moves no time (F26). The time is committed into the clock (sync) at
// every device access of any core (src/core/mem.mjs ctx.io), so a device sees the lab time of the accessing
// instruction and every event due by then has fired; and at the end of each slice of a continue: the machine runs a
// continue in slices that end at the instruction at or past which the next event is due, and at most `quantum`
// instructions long, and another core's turn is sliced the same way (A-TIMESLICE: an event a device schedules inside a
// slice for a time before the slice's end fires at the next device access or at the slice's end, at most quantum
// instructions late). An interrupt request that rises for a core that is asleep (halted, or sleeping at a poll) is an
// event of the scheduler at the instant it rises (CoreWake below, A-COREWAKE): it ends core 0's slice there, and the
// woken core takes a turn before core 0's next instruction instead of at the end of core 0's quantum. The lab's
// doorbells (ADVANCE, RUN_TO_FRAME, RUN_TO_EVENT) still move the clock too; the lab time is their jumps plus the
// instructions' time.
import { CLOCK_NONE } from './timer.mjs';
import { LOCK } from '../core/mem.mjs';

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

export const INSN_NS_DEFAULT = 2, QUANTUM_DEFAULT = 1000, CORE_RULES = ['all', 'core0'];
export class MachineTime {
  // clock: the lab clock; insns(rule): the instructions the rule counts, as one running total (the running core's
  // S.insns and the other cores' saved ones)
  constructor(clock, { nsPerInsn = INSN_NS_DEFAULT, quantum = QUANTUM_DEFAULT, cores = 'all' } = {}, insns) {
    if (!Number.isInteger(nsPerInsn) || nsPerInsn < 1) throw new RangeError(`time: nsPerInsn ${nsPerInsn}: a positive integer of ns`);
    if (!Number.isInteger(quantum) || quantum < 1) throw new RangeError(`time: quantum ${quantum}: a positive instruction count`);
    if (!CORE_RULES.includes(cores)) throw new RangeError(`time: cores ${cores}: one of ${CORE_RULES.join(', ')}`);
    this.clock = clock; this.nsPerInsn = nsPerInsn; this.quantum = quantum; this.cores = cores;
    this.insns = () => insns(cores);
    this.mark = 0;                                // the counted total at the last commit
    this.retired = 0;                             // the counted instructions since the machine's creation
    this.ns = 0;                                  // lab ns the instructions moved the clock by
    this.slices = 0;                              // continue slices the time model ended
    this.inSync = false;
    // the clock's next event where it is known, else null: asking every source of the clock twice a slice was a tenth
    // of the CPU time beside the firmware's own code. A source's answer changes at a device access (access()), at an event
    // fired, and in the lab's code, which runs between two runs (begin()), before a turn of another core that it runs
    // itself (Cores.turn: forget()) or a hold (hold()), and in the stop handlers of the other cores (forget())
    this.known = null;
    // H-LABWAIT (the lab's own waits): while held, the instructions run move no time (sync drops them, counted in
    // held) and a slice is not cut at the next event (none can fall due on a clock that does not move); the lab holds
    // only around its own wait code (src/lab/kernel.mjs elapse_until and settle), the lab task's and the kernel's on
    // its behalf, which the camera does not have, so that how the lab slices a wait moves no time
    this.held = false;
    this.heldInsns = 0;                           // the instructions run while held
  }
  // the lab's own code begins (true) or ends (false): the instructions so far are committed first, as they were
  // counted (held or not)
  hold(on) {
    const was = this.held;
    this.forget();
    this.sync();
    this.held = !!on;
    return was;
  }
  // a run or step begins: count from the counters as they are (a harness write of register 15 before it moves no time)
  begin() { this.mark = this.insns(); this.known = null; }
  forget() { this.known = null; }
  // a device access of any core: the time so far first, and what the device then does may move the next event
  access() { this.sync(); this.known = null; }
  next() { return this.known === null ? this.known = this.clock.next() : this.known; }
  // commit the instructions since the mark: advance the clock by their time, firing what falls due (publishing the
  // devices' windows only then; publish() does it at a run's end)
  sync() {
    LOCK[0] = 0;
    if (this.inSync) return;
    const now = this.insns(), n = now - this.mark;
    this.mark = now;
    if (n <= 0) return;                           // (a rewritten counter: no time)
    if (this.held) { this.heldInsns += n; return; }   // H-LABWAIT: the lab's own instructions move no time
    this.retired += n;
    const dt = n * this.nsPerInsn, target = this.clock.t + dt;
    this.ns += dt;
    if (this.next() > target) { this.clock.t = target; return; }
    this.inSync = true;
    try { this.clock.advance(target, false); } finally { this.inSync = false; this.known = null; }
  }
  // the lab time with the instructions since the mark counted, nothing committed: what sync() would set the clock to.
  // For an observer (the debugger's probes and log hits), whose sync() would fire an event that a device write
  // scheduled inside the slice earlier than the unobserved run does
  now() {
    const n = this.insns() - this.mark;
    return n <= 0 || this.held ? this.clock.t : this.clock.t + n * this.nsPerInsn;
  }
  // the instructions of the next slice: to the first at or past the next event, at most quantum, at most max
  budget(max) {
    // until the slice's first commit no event can fall due before its end, so a semaphore's access need not commit
    LOCK[0] = 1;
    if (this.held) return Math.min(this.quantum, max);
    const next = this.next();
    let k = this.quantum;
    if (next !== CLOCK_NONE) k = Math.min(k, Math.max(1, Math.ceil((next - this.clock.t) / this.nsPerInsn)));
    return Math.min(k, max);
  }
  publish() { this.clock.publish(); }
  state() { return { nsPerInsn: this.nsPerInsn, quantum: this.quantum, cores: this.cores, retired: this.retired, ns: this.ns, slices: this.slices, t: this.clock.t, held: this.heldInsns }; }
}

// A-COREWAKE: the scheduler's owner of the wake events (src/core/cores.mjs Cores.wakeAt): an interrupt request that
// rises for an asleep core is an event at that instant (key: the core), and its firing puts the core on `due`, whose
// turns the machine runs at the next slice boundary of core 0 (Cores.runWoken). A device of its own (devices.corewake),
// so that the machine's snapshot keeps the queue's reference to it and copies `due`.
export class CoreWake {
  constructor() { this.due = []; this.events = 0; }
  onEvent(n) { this.events++; if (!this.due.includes(n)) this.due.push(n); }
}
