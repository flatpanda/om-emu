// The strict mode's interrupt-hold watch (src/lab/strict.mjs, class irq-held; off by default): how long CPU 0 runs
// without a point at which it could take an interrupt, because PSW IE is 0 or its mask IM is 0 (no level is below 0).
//
// The length is an estimate, not the lab clock's: the instructions run in the hold at the machine's stated rate, plus
// slowNs (A-SLOWLOAD) for each load the data cache cannot serve (the uncached DRAM view, a device register), which the
// lab clock does not charge. What a stand-in answers inside a hold costs nothing here, so a real hold can be longer.
//
// The session's --mask-report (src/core/maskwin.mjs) lists the longest stretches of any session by their instructions;
// this one names a hold as a finding once it is long, and counts what the instructions leave out: the slow loads.
//
// Called for CPU 0 only (src/machine.mjs filters the other cores out):
//   hook(psw, pc, insns, mdr)  at each PSW write of the CPU (src/core/cpu.mjs setPswTrace); mdr, where a lock function
//                              returns to, is kept as the hold's ret
//   set(before, psw)           the harness or a debugger wrote the registers. The same PSW is a stand-in's return and
//                              changes nothing. Another one is a context the harness made: the hold is dropped, and a
//                              masked PSW it chose (its calls outside a task's context run with PSW 0) is not the
//                              firmware's doing, so no hold starts until the CPU has been open once
//   save() / back(state)       a snapshot or a nested run's context, and its restore (src/machine.mjs): the hold goes
//                              back with the registers and the instruction count it is measured by
//   load()                     a slow load (src/core/mem.mjs)
import { masked } from './maskwin.mjs';

export const SLOW_LOAD_NS = 360;       // A-SLOWLOAD
export const HOLD_LIMIT_NS = 1000000;  // a hold is reported from this length on

export class IrqHold {
  // report({pc, ret, end, insns, loads, ns}): a hold of limitNs or more, at its end (pc: the instruction that began
  // it, or the handler's first; end: the one that ended it; ret: MDR where it began)
  constructor({ nsPerInsn, slowNs = SLOW_LOAD_NS, limitNs = HOLD_LIMIT_NS, report }) {
    this.nsPerInsn = nsPerInsn; this.slowNs = slowNs; this.limitNs = limitNs; this.report = report;
    this.on = false; this.lent = true; this.pc = 0; this.ret = 0; this.at = 0; this.loads = 0;   // lent: the reset's PSW 0
    this.longest = null;
  }
  hook(psw, pc, insns, mdr) {
    if (!masked(psw)) {
      this.lent = false;
      if (this.on) this._end(pc >>> 0, insns);
    } else if (!this.on && !this.lent) {
      this.on = true; this.pc = pc >>> 0; this.at = insns; this.loads = 0; this.ret = mdr >>> 0;
    }
  }
  set(before, psw) {
    if (before === psw) return;
    this.on = false; this.lent = masked(psw);
  }
  save() { const { on, lent, pc, ret, at, loads } = this; return { on, lent, pc, ret, at, loads }; }
  back(state) { Object.assign(this, state); }
  load() { this.loads += 1; }
  // a hold still open when the run is read (a freeze with interrupts off never ends its own)
  open(insns) { return this.on ? this._measure(insns) : null; }
  _measure(insns) {
    const n = Math.max(0, insns - this.at);
    return { pc: this.pc, ret: this.ret, insns: n, loads: this.loads, ns: n * this.nsPerInsn + this.loads * this.slowNs };
  }
  _end(end, insns) {
    const h = { ...this._measure(insns), end };
    this.on = false;
    if (this.longest === null || h.ns > this.longest.ns) this.longest = h;
    if (h.ns >= this.limitNs) this.report(h);
  }
}
