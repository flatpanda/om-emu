// A second MN103 core on the machine's bus (createMachine's cores option, off by default; docs/hle-gaps/4.6.md 4.6.1).
// The CPU model is one set of registers (cpu.mjs R, S) and one interpreter (interp.mjs); a core switch saves the
// running core's registers, its fields of S, its interpreter state (breakpoints, TB-start and look records) and its own
// pages, and puts the other core's back:
//   - page 0x0000: each core's system-register page (0x8000..0x8fff: IVAR, GxICR, the core number 0x8050, 0x8070,
//     the halt word 0x8040, IAGR 0x8a00; cores spec 3.2, I); the lab maps the whole 64 KiB page per core (A-COREPAGE);
//   - page 0x5000: the second core's local RAM at 0x50000000 (its early stack 0x500027fc and the 4 KiB window it copies
//     to 0x50002000, cores spec 3.4, I); core 0 keeps the flash view there, as the lab always had it (A-COREPAGE), but
//     for that window where the camera is to sleep (window0; src/lab/suspend.mjs).
//     The option local: 0x4700 makes it page 0x47000000 instead, where the bodies without that window have it (E137,
//     E144, E148: the early stack 0x470007fc and 6 KiB copied to 0x47000800, D; that it is per core is I, 4.6.39);
//     core 0 keeps the board's library window there, and page 0x5000 stays shared.
// Everything else (DRAM, the on-chip SRAM 0x97f00000, the ISC locks, every device) is one bus both cores share.
// The interrupt controller presents the second core's bank to it (src/dev/intc.mjs enableSecond; H-CPU2GATE: at any
// instruction).
// The interleave (A-INTERLEAVE): core 0 runs as the harness drives it; inside its continues, after every `quantum`
// instructions of core 0 (counted across continues), the second core runs a turn of up to `quantum` instructions. A
// core 2 that halts (a stop at one of its halt pcs) skips its turns until its bank presents an interrupt it admits;
// the interrupt's return to that halt pc then goes on from it (the halt is the store before it, which the core has
// made), and only a later arrival there halts again.
// A core 2 at one of its poll pcs (a loop that only reads the words of a range and does nothing else until they change)
// sleeps the same way, and also wakes when a byte of that range changes, going on from the poll pc (H-CPU2POLL); a
// poll's predicate on the range can keep it from sleeping (the loop then runs on to its own halt).
// More cores (the option's more: CPU 3 behind --cpu3 native, docs/hle-gaps/4.6.md 4.6.13) are each a core like the
// second: their own pages, bank and stops, a turn each after every quantum of core 0, in the order given (the second
// core first). The calls that name a core take its number and default to the second core.
// Lab time does not move in a turn (FIDELITY 1.1), but with the machine's time option (src/dev/sched.mjs): there a
// turn's instructions move the lab clock (A-CORETIME), a turn is sliced where the scheduler's next event falls due
// (time), and an interrupt request rising for an asleep core calls wakeAt(n), the scheduler's wake event, whose firing
// puts the core on wakeDue for runWoken (A-COREWAKE). The harness talks to core 0 only: every turn ends on core 0.
// Another core's stop at one of its own breakpoints calls the lab's onStops[core] or onStop(pc, api), which returns 'go' (the handler
// moved the pc), 'step' (run the instruction at the stop, then go on), or 'park' (with api.park(why): the core runs no
// more; the lab reports it). A fault parks the core with its trap line. Any error the handler throws parks it too, with
// the error kept (problem()), so that a firmware outcome on core 2 never stops core 0 mid-instruction.
// A stopping watchpoint (mem.mjs) that another core hits ends its turn after the accessing instruction. In a continue of
// core 0 the continue ends there too (machine.mjs _run: 'watch'), and what the hit left of the turns (rest) runs first
// in the next one, so each turn keeps its place and length. In a turn the lab runs itself (its idle steps, a bring-up)
// onWatch holds it (src/lab/sim.mjs) and the turn then goes on; with none, or one that does not take the hit, the turn
// goes on at once and the next continue ends with the hit (late).
import { R, S, PC, PSW, admits, execInterrupt, trapLines } from './cpu.mjs';
import { run, cutRun, coreInterp, setCoreInterp, setLocalPage, flushDecode, stepAny, probeStep, RUN_VISIT, RUN_LIMIT, RUN_FAULT, RUN_BP } from './interp.mjs';
import { Fault, K_RAM, K_ROM, ROM_OFF, U8, WHIT, clearWatchHit, addRegion, allocWindow, markDirty, pageState, setPageState, dbgRead, dbgWrite, runningCore } from './mem.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const CORE_S = ['insns', 'irqReq', 'irqWait', 'kick', 'limit', 'fault'];
export const CORE_PAGE = 0x0000, LOCAL_PAGE = 0x5000, CORE_ID = 0x8050;

// one instruction at a stop of another core's (a halt or poll pc it goes on from, a stop its handler lets run): the
// debugger's exec probes see it as they see run()'s, which returns at the breakpoint before it looks at them
function stepOff() { probeStep(); stepAny(); }

class Ctx {
  constructor(n) {
    this.n = n; this.R = new Int32Array(R.length);
    this.S = { insns: 0, irqReq: false, irqWait: false, kick: false, limit: 0, fault: null };
    this.interp = null; this.pages = new Map();
    this.started = false; this.halted = false; this.parked = null; this.resumable = false;
    this.halts = new Set(); this.stops = []; this.polls = new Map(); this.poll = null; this.pollSeen = new Map();
    this.woken = new Set();          // halt pcs an interrupt woke the core at, which it has not gone on from yet
    this.cut = null;                 // a turn a watchpoint's hit cut goes on: {visit, kick}, _turn's state there; or null
  }
}

export class Cores {
  constructor(m, intc, { second = 2, more = [], quantum = 2000, local = LOCAL_PAGE, own0 = false } = {}) {
    if (!Number.isInteger(quantum) || quantum < 1) throw new RangeError(`cores: quantum ${quantum}: a positive instruction count`);
    const others = [second, ...more];
    if (others.some((n) => !Number.isInteger(n) || n < 1) || new Set(others).size !== others.length) throw new RangeError(`cores: cores ${others}: distinct core numbers above 0`);
    this.m = m; this.intc = intc; this.second = second; this.others = others; this.ids = [0, ...others]; this.quantum = quantum;
    // runnable0(what) / hostStop(e): the machine's refusal to run after a host error, and a host error of a turn
    this.runnable0 = null; this.hostStop = null;
    // the machine's time option (machine.mjs): its MachineTime (budget, sync), the wake event's scheduling and the
    // woken cores (CoreWake.due, the machine's device); null / [] without it
    this.time = null; this.wakeAt = null; this.wakeDue = []; this.evWakes = {};   // evWakes: core -> its woken turns
    this.cur = 0; this.q0 = 0; this.kick0 = false; this.interleave = false;
    this.ctx = { 0: new Ctx(0) };
    for (const n of others) this.ctx[n] = new Ctx(n);
    this.onStop = null;              // the stop handler of a core without its own (onStops)
    this.onStops = {};               // core -> its stop handler
    // a stopping watchpoint's hit by another core: onWatch(record) -> whether it was reported (a turn outside a continue);
    // late, the first hit nobody took; rest, the turns a hit cut in a continue: {turns: [[core, budget left]], woken (the
    // wake events' turns, else the quantum's)} and core 0's state at that stop (hold)
    this.onWatch = null; this.late = null; this.rest = null;
    // the debugger's exec probes at another core's stop (src/debug/debugger.mjs probes), or null: (pc, core) before the
    // handler runs -> null, or a function called when the handler answered in place of the instruction ('go', a park);
    // a 'step' meets the probes as an instruction (stepOff)
    this.probeHook = null;
    this.faultText = null;           // the lab's words after a core's fault: (core, fault, registers, trap lines) -> text
    this.stats = { turns: 0, insns: 0, switches: 0, halts: 0, wakes: 0, skipped: 0 };   // the second core's
    this.statsOf = { [second]: this.stats };
    for (const n of more) this.statsOf[n] = { turns: 0, insns: 0, switches: 0, halts: 0, wakes: 0, skipped: 0 };
    this.problems = [];
    this.faultNote = null;             // (address) -> what the lab knows of a faulting address, for the trap line, or null
    const c0 = this.ctx[0];
    if (local !== LOCAL_PAGE && local !== 0x4700) throw new RangeError("cores: unsupported local RAM page");
    // own0 (a boot, src/dev/bootreg.mjs; docs/hle-gaps/4.6.md 4.6.40): core 0 has its local RAM too, zero at the reset,
    // in place of the flash's view there. The reset head puts its stack and the window image in it (0x50000080,
    // 0x500001fe), and the kernel its stubs at 0x5000e000 and 0x5000fe40 (E143, D)
    if (own0) {
      setPageState(local, { list: null, rp: -1, wp: -1, wpl: -1 });
      addRegion({ base: local * 0x10000, size: 0x10000, kind: K_RAM, off: allocWindow(0x10000), name: 'om1.cpu0-local-ram' });
    }
    for (const p of [CORE_PAGE, local]) c0.pages.set(p, pageState(p));
    // each other core's own pages: RAM, zero but for its core number (the hardware's register, which no code writes,
    // cores spec 2; A-COREID)
    for (const n of others) {
      for (const [p, name] of [[CORE_PAGE, `om1.cpu${n}-sysregs`], [local, `om1.cpu${n}-local-ram`]]) {
        const keep = pageState(p), off = allocWindow(0x10000);
        setPageState(p, { list: null, rp: -1, wp: -1, wpl: -1 });
        addRegion({ base: p * 0x10000, size: 0x10000, kind: K_RAM, off, name });
        this.ctx[n].pages.set(p, pageState(p));
        setPageState(p, keep);
        if (p === CORE_PAGE) { U8[off + CORE_ID] = n; markDirty(off, 0x10000); }
      }
    }
    setLocalPage(local);
    intc.setIrq = (req) => this._request(0, req);
    for (const n of others) intc.enableSecond(n, (req) => this._request(n, req));
    intc.onKick = (b) => this._kicked(b);
  }
  // The kernel's kick of another core (+0x810, 0x50010b6d) while the lab holds time (H-LABWAIT): the lab's own wait code
  // makes no other core's task ready, so this is the firmware's work, which an interrupt began before the wait reached
  // its idle point (the UI_IN interrupt of a dial's detent). CPU 0's next kernel lock then waits until the kicked core
  // has taken the entry from its queue kcb[332] (0x50010c71, D), and the other cores take no turn in a hold: it waited
  // for good (playback's step from a picture to a movie, X). The hold ends here; core 0's slice ends after the kick
  // The kick that ends the camera's sleep (E143 0x51a7000f..0x51a7001f, D): it finds each other core in its halt with 1 in
  // its word intc.sleepMask and IRQ 325's level register 0, so no interrupt can be what wakes it: the kick itself does,
  // and the core goes on after the halt (A-SUSPEND-3, src/lab/suspend.mjs)
  _kicked(b) {
    const c = b === 0 ? undefined : this.ctx[b];
    if (c?.halted && this.intc.sleepMask?.[b] === 1) { c.halted = false; c.woken.add(c.R[PC] >>> 0); }
    if (this.cur !== 0 || b === 0 || !this.interleave || this.time === null || !this.time.held) return;
    this.time.hold(false);
    cutRun();
  }
  // a core's request line (the controller's callbacks): the running core's S, else its saved fields
  _request(n, req) {
    const s = this.cur === n ? S : this.ctx[n].S;
    const rose = req && !s.irqReq;
    s.irqReq = req;
    if (req) s.kick = true; else s.irqWait = false;
    // A-COREWAKE: a request that rises for another core that is asleep (halted, or sleeping at a poll) wakes it at
    // this instant, through the scheduler
    if (rose && this.wakeAt !== null && this.interleave && n !== 0 && n !== this.cur) {
      const c = this.ctx[n];
      if (c.started && !c.parked && c.halted) {
        this.wakeAt(n);
        if (this.cur === 0) cutRun();               // core 0's slice ends after the raising instruction (run0)
      }
    }
  }
  // the turns of the cores the wake events put on wakeDue (A-COREWAKE), from core 0 at one of its slice boundaries
  // (machine.mjs _run); true when they raised a request for core 0 (its kick, as _turn0's). A woken core's turn is a
  // quantum at most; core 0's quantum count is unchanged. A watchpoint's hit cuts them short (WHIT, rest).
  runWoken() {
    if (this.cur !== 0) throw new Error('cores.runWoken: must be on core 0');
    const due = this.wakeDue.splice(0), k0 = S.kick;
    S.kick = false;
    if (this.interleave) {
      for (const n of due) this.evWakes[n] = (this.evWakes[n] ?? 0) + 1;
      this._turns(due.map((n) => [n, this.quantum]), true);
    }
    const k = S.kick;
    S.kick = k0;
    return k;
  }
  // turns of the other cores inside a continue, in order; false when a stopping watchpoint's hit (WHIT) cut them, what is
  // left of them in rest
  _turns(turns, woken) {
    while (turns.length) {
      const [n, budget] = turns[0], r = this._piece(budget, n);
      if (r.kind === 'watch') turns[0] = [n, r.left]; else turns.shift();
      if (WHIT !== null) { this.rest = { turns, woken }; return false; }
    }
    return true;
  }
  // The continue ends at the hit that cut the turns: core 0's pending looks (kick0, the machine's timeKick; visit: the
  // next continue owes one) and what a debugger may change of its looks before the next continue
  hold(timeKick, visit) {
    Object.assign(this.rest, { kick0: this.kick0, timeKick, visit, pc: R[PC], psw: R[PSW], irq: S.irqReq });
  }
  // At the next continue's start: does core 0 owe a main-loop visit? The stop was inside its run, where none was due, so
  // only when a debugger moved its pc, wrote its PSW or raised a request since
  restVisit() { const r = this.rest; return r.visit || r.pc !== R[PC] || r.psw !== R[PSW] || (S.irqReq && !r.irq); }
  // ... and the cut turns go on, before core 0's next instruction; true for a request the woken cores' turns raised for
  // core 0 (runWoken's result), one of the quantum's turns is kick0 (_turn0)
  goOn() {
    const { turns, woken, kick0 } = this.rest, k0 = S.kick;
    this.rest = null; this.kick0 = kick0;
    S.kick = false;
    this._turns(turns, woken);
    const k = S.kick;
    S.kick = k0;
    if (k && !woken) this.kick0 = true;
    return k && woken;
  }
  select(n) {
    if (n === this.cur) return;
    const from = this.ctx[this.cur], to = this.ctx[n];
    from.R.set(R);
    for (const k of CORE_S) from.S[k] = S[k];
    from.interp = coreInterp();
    for (const p of from.pages.keys()) from.pages.set(p, pageState(p));
    R.set(to.R);
    for (const k of CORE_S) S[k] = to.S[k];
    setCoreInterp(to.interp);
    for (const [p, st] of to.pages) setPageState(p, st);
    this.statsOf[n === 0 ? this.cur : n].switches += 1;   // the other core's count
    this.intc.cur = n;
    this.cur = n;
    runningCore(n);
  }
  // The second core out of reset at pc with psw (A-CPU2RESET: every other register 0), its stops and halt pcs.
  // polls: [[pc, address, length, when]]; when(bytes), if given, says whether an unchanged range may sleep there
  start(pc, psw, { stops = [], halts = [], polls = [] } = {}, n = this.second) {
    const c = this._ctx(n);
    if (c.started) throw new Error(`cores: core ${n} already started`);
    c.R.fill(0); c.R[PC] = pc | 0; c.R[PSW] = psw & 0xffff;
    c.halts = new Set(halts.map((x) => x >>> 0)); c.stops = stops.map((x) => x >>> 0);
    c.polls = new Map(polls.map(([p, a, n, when]) => [p >>> 0, [a >>> 0, n, when ?? null]]));
    c.interp = { bp: [...c.stops, ...c.halts, ...c.polls.keys()], watch: -1, lookedPc: -1, lookedN: -1 };
    c.started = true;
  }
  // More stops for the second core (the lab's hooks after its bring-up); while it does not run, so in its saved state.
  addStops(pcs, n = this.second) {
    const c = this._ctx(n);
    if (this.cur === n) throw new Error(`cores: addStops while core ${n} runs`);
    for (const pc of pcs) if (!c.stops.includes(pc >>> 0)) c.stops.push(pc >>> 0);
    c.interp.bp = [...c.stops, ...c.halts, ...c.polls.keys()];
  }
  // More halt pcs for core n, likewise (src/lab/suspend.mjs: the halt of the camera's sleep)
  addHalts(pcs, n = this.second) {
    const c = this._ctx(n);
    if (this.cur === n) throw new Error(`cores: addHalts while core ${n} runs`);
    for (const pc of pcs) c.halts.add(pc >>> 0);
    c.interp.bp = [...c.stops, ...c.halts, ...c.polls.keys()];
  }
  // The bytes core n's own page 0x5000 holds at [at, at + size)
  localBytes(at, size, n = this.second) {
    const page = this.ctx[n].pages.get(LOCAL_PAGE);
    if (page === undefined || page.list?.length !== 1) throw new Error(`cores: core ${n} has no local page 0x5000`);
    return U8.slice(page.list[0].off + at, page.list[0].off + at + size);
  }
  // Core 0's own copy of the boot library's window, which the lab leaves out (A-COREPAGE): bytes become RAM of core 0's at
  // page 0x5000's [at, at + their length), the rest of its page the flash view as before
  window0(at, bytes) {
    if (this.cur !== 0) throw new Error('cores: window0 must be on core 0');
    const size = bytes.length, base = LOCAL_PAGE * 0x10000, end = at + size, off = allocWindow(size);
    U8.set(bytes, off); markDirty(off, size);
    setPageState(LOCAL_PAGE, { list: null, rp: -1, wp: -1, wpl: -1 });
    addRegion({ base, size: at, kind: K_ROM, off: ROM_OFF, name: 'om1.code' });
    addRegion({ base: base + at, size, kind: K_RAM, off, name: 'om1.cpu0-window' });
    addRegion({ base: base + end, size: 0x10000 - end, kind: K_ROM, off: ROM_OFF + end, name: 'om1.code' });
    flushDecode();
  }
  _ctx(n) {
    const c = n === 0 ? undefined : this.ctx[n];
    if (c === undefined) throw new RangeError(`cores: no core ${n} (the machine's other cores: ${this.others})`);
    return c;
  }
  state(n = this.second) {
    const c = this._ctx(n), r = this.cur === n ? R : c.R, s = this.cur === n ? S : c.S;
    return { started: c.started, halted: c.halted, polling: c.poll !== null, parked: c.parked, pc: r[PC] >>> 0, psw: r[PSW] & 0xffff, insns: s.insns,
      irqReq: s.irqReq, interleave: this.interleave, quantum: this.quantum, ...this.statsOf[n] };
  }
  regs(n = this.second) { const c = this._ctx(n); return this.cur === n ? R : c.R; }
  problem() { return this.problems.length ? this.problems[0] : null; }
  // the polled range changed since the core began to sleep on it
  _polled(c) {
    if (c.poll === null) return false;
    const b = dbgRead(c.poll.addr, c.poll.bytes.length);
    if (b === null) return false;
    for (let i = 0; i < b.length; i++) if (b[i] !== c.poll.bytes[i]) return true;
    return false;
  }
  // would a turn run the second core (started, not parked, awake or with a reason to wake)
  runnable(n = this.second) {
    const c = this._ctx(n);
    return c.started && !c.parked && (!c.halted || c.S.irqReq || this._polled(c));
  }
  // core 0's run (machine.mjs _run): run() in slices of the quantum, with a turn of the second core after each.
  // A request the turn raised for core 0 (an IPI, the kick, a device line: _request's S.kick, which run() would clear)
  // is handed to core 0's next run() call, through a budget pause too, so core 0 looks after its next instruction as
  // after an instruction of its own that raised it, and as the one-instruction mode does; a continue's start (not
  // resumed) has just looked (machine.mjs _run), so a kick from before it is spent.
  // kick: a request raised between two slices of the same continue (the machine's time option), handed to core 0's
  // next run() call as a turn's is. A turn cut by a stopping watchpoint's hit returns RUN_VISIT with WHIT set, as run()
  // does at core 0's own hit
  run0(budget, resumed, kick = false) {
    if (!resumed) this.kick0 = false;
    if (kick) this.kick0 = true;
    for (;;) {
      // (H-LABWAIT, src/dev/sched.mjs: the lab's own wait code under machine time is no core 0 time either, so the
      // other cores take no turn in it and the quantum does not count it)
      if (!this.interleave || (this.time !== null && this.time.held)) { const k = this.kick0; this.kick0 = false; return run(budget, resumed, k); }
      // a quantum that ended on a visit, breakpoint or fault return (below) takes its turn here, before core 0's next
      // instruction: the turn's place must not depend on how often run() returns to visit (the one-instruction mode
      // visits after every instruction while a masked request is pending; the TB mode does not)
      if (this.q0 >= this.quantum && !this._turn0()) return RUN_VISIT;
      const slice = Math.min(budget, Math.max(1, this.quantum - this.q0)), i0 = S.insns, k = this.kick0;
      this.kick0 = false;
      const r = run(slice, resumed, k);
      const n = S.insns - i0;
      this.q0 += n;
      if (r !== RUN_LIMIT || (S.limit && S.insns >= S.limit)) return r;
      if (this.q0 >= this.quantum && !this._turn0()) return RUN_VISIT;
      if (n >= budget || n < slice) return r;       // n < slice: cut (cutRun), for the machine's wake turns
      budget -= n; resumed = true;
    }
  }
  // the turn at core 0's quantum; core 0's S.kick, clear before it (run() consumed its own kicks; a visit's leftover
  // is spent), says whether the turn raised a request for core 0. False when a watchpoint's hit cut the turns (_turns)
  _turn0() {
    this.q0 = 0; S.kick = false;
    const all = this.others;
    let whole = true;
    for (let k = 0; k < all.length && whole; k++) {                 // (_turns, without its list while nothing cuts them)
      const r = this._piece(this.quantum, all[k]);
      if (WHIT === null) continue;
      const rest = all.slice(k + 1).map((n) => [n, this.quantum]);
      if (r.kind === 'watch') rest.unshift([all[k], r.left]);
      this.rest = { turns: rest, woken: false };
      whole = false;
    }
    if (S.kick) { this.kick0 = true; S.kick = false; }
    return whole;
  }
  // A turn of core n at core 0's idle point (the lab's idle steps, src/lab/cpu1.mjs, cpu2.mjs, cpu3.mjs): when core n
  // is still awake after it, each other core takes a turn too, as at core 0's quantum (_turn0). Run alone, a core that
  // spins on a lock another core holds (the kernel's ISC lock 0x97000000, which a core keeps across its turn's end)
  // would never see it released (X, 2026-12-05: core 2 at 0x50015e27 for 500 turns, core 3 in the lock's drain at
  // 0x50010c00 with its holder byte set)
  idleTurn(budget, n) {
    const r = this.turn(budget, n);
    if (r.kind === 'limit' || r.kind === 'halt') for (const o of this.others) if (o !== n) this.turn(budget, o);
    return r;
  }
  // One turn of the second core: up to budget instructions, ending at its stop, halt, fault or park. Returns
  // {kind: 'limit' | 'halt' | 'halted' (asleep, skipped) | 'parked' | 'idle' (not started), pc}. For a caller outside a
  // continue: a stopping watchpoint's hit is given to onWatch, else kept for the next continue (late), and the turn
  // goes on. A host error in it stops the machine as one in a continue does (machine.mjs HostStopped).
  turn(budget, n = this.second) {
    this.runnable0?.('cores.turn');
    for (;;) {
      // the lab's code ran since the last run (an idle step may have raised this core's request: a wake event), or
      // onWatch did: the clock is asked again (MachineTime.next)
      if (this.time !== null) this.time.forget();
      const r = this._piece(budget, n), hit = WHIT;
      if (hit !== null) {
        clearWatchHit();
        if (!(this.onWatch !== null && this.onWatch(hit)) && this.late === null) this.late = hit;
      }
      if (r.kind !== 'watch') return r;
      budget = r.left;
    }
  }
  // A turn, or its part up to a stopping watchpoint's hit: then {kind: 'watch', pc, left: the budget it has left}, unless
  // the turn ended with that instruction (a fault); WHIT is the hit either way
  _piece(budget, n) {
    const c = this._ctx(n), st = this.statsOf[n];
    if (!c.started) return { kind: 'idle' };
    if (c.parked) return { kind: 'parked', pc: c.R[PC] >>> 0 };
    if (c.halted && !c.S.irqReq && !this._polled(c)) { st.skipped += 1; return { kind: 'halted', pc: c.R[PC] >>> 0 }; }
    this.select(n);
    if (c.cut === null) st.turns += 1;
    const i0 = S.insns;
    let res;
    try {
      try { res = this._turn(c, budget, st); }
      finally { st.insns += S.insns - i0; this.select(0); }
      // machine time: the turn's instructions committed at its end, also for a turn the lab runs outside core 0's runs
      // (the bring-up's), whose uncommitted rest the next run's start would drop
      if (this.time !== null) this.time.sync();
    } catch (e) { this.hostStop?.(e); throw e; }           // (a CPU fault of the core has parked it: _fault)
    return res;
  }
  _turn(c, budget, st) {
    // a turn that goes on with the last one's paused run() hands it the request core 0 raised for this core since then
    // (its saved S.kick, which run() would clear): it looks after its next instruction, as in the one-instruction mode
    let visit = !c.resumable, resumed = c.resumable, used = 0, kick = c.resumable && S.kick;
    c.resumable = false;
    if (c.cut !== null) { visit = c.cut.visit; kick = c.cut.kick || S.kick; c.cut = null; }   // on from a watchpoint's hit
    const cut = (v, k) => { S.kick = false; c.cut = { visit: v, kick: k }; return { kind: 'watch', pc: R[PC] >>> 0, left: Math.max(0, budget - used) }; };
    const api = this._api(c);
    if (c.halted) {
      const irq = admits(this.intc.irqLevel(R[PC])), changed = !irq && this._polled(c);
      if (!irq && !changed) { st.skipped += 1; return { kind: 'halted', pc: R[PC] >>> 0 }; }
      c.halted = false; c.poll = null; visit = irq; resumed = false; st.wakes += 1;
      if (irq && c.halts.has(R[PC] >>> 0)) c.woken.add(R[PC] >>> 0);   // the handler's return here goes on (_turn)
      if (changed) {                                         // go on from the poll pc: off its breakpoint by a step
        try { stepOff(); } catch (e) { if (!(e instanceof Fault)) throw e; return this._fault(c, e); }
        used += 1; visit = true;
      }
    }
    for (;;) {
      if (WHIT !== null) return cut(S.irqReq, false);        // the last instruction hit a stopping watchpoint
      let r;
      try {
        if (visit && S.irqReq) execInterrupt();
        visit = false;
        if (WHIT !== null) return cut(false, kick);          // the interrupt entry's stores did
        const i0 = S.insns, left = Math.max(0, budget - used);
        // with machine time a turn's run ends where the next event falls due, as core 0's slices do (the time
        // committed first: core 0's slice before the turn, or this turn's last slice, may not be)
        let slice = left;
        if (this.time !== null && left > 0) {
          const k0 = S.kick;
          this.time.sync();
          if (S.kick) kick = true;
          S.kick = k0;
          slice = this.time.budget(left);
        }
        r = run(slice, resumed, kick);
        used += S.insns - i0;
        resumed = false; kick = false;
        if (r === RUN_LIMIT && this.time !== null && used < budget) {
          // commit the slice (the events due fire), and go on with the paused run, a request the events raised for
          // this core handed to it as a kick (machine.mjs _run's slices)
          S.kick = false; this.time.sync(); kick = S.kick; S.kick = false;
          resumed = true; continue;
        }
      } catch (e) {
        if (!(e instanceof Fault)) throw e;
        return this._fault(c, e);
      }
      if (r === RUN_VISIT) { visit = true; if (used >= budget && WHIT === null) return { kind: 'limit', pc: R[PC] >>> 0 }; continue; }
      if (r === RUN_LIMIT) { c.resumable = true; return { kind: 'limit', pc: R[PC] >>> 0 }; }
      if (r === RUN_FAULT) return this._fault(c, S.fault);
      // RUN_BP
      const pc = R[PC] >>> 0;
      if (c.halts.has(pc)) {
        // back at a halt pc an interrupt woke it at (the handler's return, or a dispatch back to the halted task): the
        // halt is over, so the core goes on from it; any other arrival halts
        if (c.woken.delete(pc)) {
          try { stepOff(); } catch (e) { if (!(e instanceof Fault)) throw e; return this._fault(c, e); }
          used += 1; visit = true; continue;
        }
        c.halted = true; st.halts += 1; return { kind: 'halt', pc };
      }
      const pl = c.polls.get(pc);
      if (pl !== undefined) {
        // the range as the last pass left it: one more pass would do the same, so the core sleeps; else it goes on
        const bytes = dbgRead(pl[0], pl[1]), last = c.pollSeen.get(pc);
        if (bytes === null) throw new Error(`cores: the poll range ${h8(pl[0])}+${pl[1]} is not readable`);
        if (last !== undefined && last.every((v, i) => v === bytes[i]) && (pl[2] === null || pl[2](bytes))) {
          c.poll = { addr: pl[0], bytes }; c.halted = true; st.halts += 1;
          return { kind: 'halt', pc, poll: true };
        }
        c.pollSeen.set(pc, bytes);
        try { stepOff(); } catch (e) { if (!(e instanceof Fault)) throw e; return this._fault(c, e); }
        used += 1; visit = true; continue;
      }
      let act;
      const h = this.onStops[c.n] ?? this.onStop, answered = this.probeHook === null ? null : this.probeHook(pc, c.n);
      if (this.time !== null) this.time.forget();           // (the lab's code: it may move the next event)
      try { act = h ? h(pc, api) : 'park'; } catch (e) {
        if (answered !== null) answered();
        this.problems.push(e); c.parked = `core ${c.n} at ${h8(pc)}: ${e.message}`;
        return { kind: 'parked', pc };
      } finally { if (this.time !== null) this.time.forget(); }
      if (answered !== null && act !== 'step') answered();
      if (act === 'go') { visit = true; continue; }
      if (act === 'step') {
        try { stepOff(); } catch (e) { if (!(e instanceof Fault)) throw e; return this._fault(c, e); }
        used += 1; visit = true; continue;
      }
      if (act !== 'park') throw new Error(`cores: onStop returned ${act}`);
      if (!c.parked) c.parked = `core ${c.n} stopped at ${h8(pc)} (no handler)`;
      return { kind: 'parked', pc };
    }
  }
  _fault(c, f) {
    const lines = trapLines(f, R[PC]).map((l) => l.replace(/^om-emu: /, `om-emu: cpu${c.n} `));
    for (const l of lines) this.m.stderr(l);
    const note = this.faultNote?.(f.addr >>> 0);
    c.parked = `core ${c.n} fault ${f.code} at ${h8(R[PC])} address ${h8(f.addr)}${note ? ` (${note})` : ''}${this.faultText?.(c.n, f, R, lines) ?? ''}`;
    this.problems.push(new Error(c.parked));
    return { kind: 'parked', pc: R[PC] >>> 0, fault: f.code };
  }
  // what a stop handler sees: the running core's registers and the bus (debugger accesses: no device side effects on
  // a read of RAM; a device read is the device's debugger read)
  // Snapshot / restore of the per-core state at a stop (machine.mjs snapshot/restore): always on core 0 (the harness
  // never stops on core 2). Core 2's RAM pages live in mem.buf and are covered by memSnapshot/memRestore.
  snapshot() {
    if (this.cur !== 0) throw new Error('cores.snapshot: must be on core 0');
    const copyCtx = (c) => ({
      R: c.R.slice(), S: { ...c.S },
      interp: c.interp === null ? null : { ...c.interp, bp: c.interp.bp.slice() },
      started: c.started, halted: c.halted, parked: c.parked, resumable: c.resumable,
      halts: new Set(c.halts), stops: c.stops.slice(), polls: new Map(c.polls),
      poll: c.poll === null ? null : { addr: c.poll.addr, bytes: c.poll.bytes.slice() },
      pollSeen: new Map([...c.pollSeen].map(([k, b]) => [k, b.slice()])),
      woken: new Set(c.woken), cut: c.cut === null ? null : { ...c.cut },
    });
    return {
      q0: this.q0, kick0: this.kick0, interleave: this.interleave, evWakes: { ...this.evWakes }, stats: Object.fromEntries(this.others.map((n) => [n, { ...this.statsOf[n] }])),
      late: this.late, rest: this.rest === null ? null : { ...this.rest, turns: this.rest.turns.map((t) => [...t]) },
      problems: this.problems.slice(), ctx: Object.fromEntries([0, ...this.others].map((n) => [n, copyCtx(this.ctx[n])])),
    };
  }
  restore(snap) {
    if (this.cur !== 0) throw new Error('cores.restore: must be on core 0');
    this.q0 = snap.q0; this.kick0 = snap.kick0; this.interleave = snap.interleave; this.evWakes = { ...snap.evWakes };
    for (const n of this.others) Object.assign(this.statsOf[n], snap.stats[n]);
    this.problems.length = 0; this.problems.push(...snap.problems);
    for (const id of [0, ...this.others]) {
      const c = this.ctx[id], s = snap.ctx[id];
      c.R.set(s.R);
      Object.assign(c.S, s.S);
      c.interp = s.interp === null ? null : { ...s.interp, bp: s.interp.bp.slice() };
      c.started = s.started; c.halted = s.halted; c.parked = s.parked; c.resumable = s.resumable;
      c.halts = new Set(s.halts); c.stops = s.stops.slice(); c.polls = new Map(s.polls);
      c.poll = s.poll === null ? null : { addr: s.poll.addr, bytes: s.poll.bytes.slice() };
      c.pollSeen = new Map([...s.pollSeen].map(([k, b]) => [k, b.slice()]));
      c.woken = new Set(s.woken); c.cut = s.cut === null ? null : { ...s.cut };
    }
    this.late = snap.late; this.rest = snap.rest === null ? null : { ...snap.rest, turns: snap.rest.turns.map((t) => [...t]) };
    this.intc.cur = 0;
  }
  _api(c) {
    const self = this;
    return {
      core: c.n, R,
      read(a, n) { const b = dbgRead(a >>> 0, n); if (b === null) throw new Error(`cores: debugger read ${h8(a)}+${n} failed`); return b; },
      u32(a) { const b = this.read(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; },
      write(a, bytes) { dbgWrite(a >>> 0, bytes); },
      park(why) { c.parked = why; self.problems.push(new Error(why)); return 'park'; },
      insns() { return S.insns; },
    };
  }
}
