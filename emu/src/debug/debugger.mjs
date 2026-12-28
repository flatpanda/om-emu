// The debug API for reverse-engineering work: one library over the JS lab machine for registers, memory, breakpoints,
// watchpoints, snapshots and the exec, MMIO and interrupt traces (in the line formats of QEMU's -d exec and
// memory_region_ops logs). Worker-safe (no node APIs): the image, the hash and the disassembler come in through env and
// options.
//
// Two ways in:
//   Debugger.create(env, {insnLimit, mutant, oneInsn}): a standalone machine, a src/lab/sim.mjs Simulator of its own
//     (env: {rom, createHash, machine?}; insnLimit null keeps 1,000,000, 0 disables; mutant and oneInsn: the machine
//     options, added to env.machine: a negative control's number, and the one-instruction mode, which the exec
//     trace's 'one-insn' mode needs);
//   Debugger.attach(sim, {lab}): the Simulator of a running lab session. Every call goes to the machine without the
//     facade's packet accounting, so the session's own Stats and harness digest do not see the debugger; lab-time
//     calls go through the lab (its time log and kernel delivery run); snapshot and restore are refused (the harness
//     state cannot be rewound), and so are breakpoints and stopping watchpoints: the harness sets its own breakpoint
//     list at every continue, and takes any stop as its own (a watch stop ends the input with a NavError). With a lab
//     session, use log watchpoints (watchLog) and the traces. Pass {lab} whenever the Simulator belongs to a lab session.
//     A lab's watch log entries carry lab_ns (the lab clock at the hit) and n (the hit's number since attach, counting
//     the hits the log dropped too). routed: the host takes the stops off the harness (src/debug/live.mjs, through
//     the Simulator's debug hook), so stopping watchpoints are accepted; the breakpoints are the host's (live.mjs).
// Addresses and values are numbers (u32), byte strings Uint8Array. A refused call throws the machine's own error; a
// register or stored value outside 32 bits (signed or unsigned) and a step count that is not a positive integer are
// a ValueError.
import { Simulator, SP as SIM_SP, BASE } from '../lab/sim.mjs';
import { IMAGE_BASE, IMAGE_END } from '../fw/model.mjs';
import { R, S, SP, D0, A0, PSW, MDR } from '../core/cpu.mjs';
import { BOARD } from '../fw/board.mjs';
import { ValueError, RuntimeError } from '../lab/errors.mjs';
import { RspError, WATCH_LOG_MAX } from '../machine.mjs';
import { REGS, regNumber } from './regs.mjs';
import { DEBUG as VSC_DEBUG, DOORBELL, DOORBELL_STUB, DBG_ARG0, DBG_LAST_RESULT, DBG_T, DBG_EVENT_SOURCES,
  CMD_ADVANCE, CMD_RUN_TO_FRAME, CMD_RUN_TO_EVENT } from '../lab/display.mjs';

export const KINDS = { r: 1, w: 2, rw: 3, a: 3 };
const KIND_STR = { 1: 'r', 2: 'w', 3: 'rw' };
const u32le = (b) => (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0;
const le4 = (v) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]);
const PROBE = Symbol('probe');           // a probe range's watch id: {[PROBE]: index}, no id a request can give
const SLICE = 1000000;                 // maxMs: continues run in slices of this many instructions
// A 32-bit register or stored value, signed or unsigned, as a u32.
function word(v, what) {
  if (!Number.isInteger(v) || v < -(2 ** 31) || v > 2 ** 32 - 1) throw new ValueError(`${what}: ${v} is not a 32-bit value`);
  return v >>> 0;
}

export class Debugger {
  constructor(sim, { lab = null, attached = false, routed = false, disasm = null, clock = () => performance.now() } = {}) {
    this.sim = sim; this.m = sim.m; this.lab = lab; this.attached = attached; this.routed = routed;
    this.disasmFn = disasm; this.clock = clock;
    this.snaps = new Map(); this.nextSnap = 1;
    this.bps = new Set();
    this.log = []; this.logDropped = 0; this.hits = 0;     // a lab's watch log (watch)
    this.watched = []; this.probed = []; this.probeSink = null;   // watch()'s ranges, the probes' (probes)
  }
  static create(env, { insnLimit = null, mutant = null, oneInsn = false, disasm = null } = {}) {
    const machine = { ...env.machine, ...(mutant !== null ? { mutant } : {}), ...(oneInsn ? { oneInsn } : {}) };
    const sim = new Simulator({ ...env, machine }, insnLimit);
    return new Debugger(sim, { disasm, ...(env.clock ? { clock: env.clock } : {}) });
  }
  static attach(sim, { lab = null, routed = false, disasm = null } = {}) { return new Debugger(sim, { lab, attached: true, routed, disasm }); }
  close() {
    this.m.setExecTrace(null); this.m.setMmioTrace(null); this.m.setIrqTrace(null); this.m.setVscTrace(null);
    if (!this.m.paused()) { this.m.setWatchpoints([]); this.m.setProbes([], null); }
    if (this.lab) this.lab.probeHook = null;
    if (this.lab && this.m.cores) this.m.cores.probeHook = null;
    this.probeSink = null;
    this.snaps.clear();
    if (!this.attached) this.sim.close();
  }

  // ---- state
  regs() {
    const r = this.m.getRegs(), out = {};
    for (let k = 0; k < 16; k++) out[REGS[k]] = r[k];
    return out;
  }
  reg(name) {
    const n = regNumber(name);
    if (n < 0) throw new ValueError(`Unknown register: ${name}`);
    return this.m.getReg(n);
  }
  setReg(name, value) {
    const n = regNumber(name);
    if (n < 0) throw new ValueError(`Unknown register: ${name}`);
    this.m.setReg(n, word(value, name));
  }
  // Some or all of the 16 registers ('G' with the others unchanged).
  setRegs(values) {
    const cur = this.regs();
    for (const [k, v] of Object.entries(values)) {
      if (!Object.hasOwn(cur, k)) throw new ValueError(`Unknown register: ${k}`);
      cur[k] = word(v, k);
    }
    this.m.setRegs(Uint32Array.from(REGS.map((k) => cur[k])));
  }
  // reset(values): every register 0, sp 0xA2200000, pc 0x50000000, then the given ones.
  reset(values = {}) {
    const regs = Object.fromEntries(REGS.map((k) => [k, 0]));
    regs.sp = SIM_SP; regs.pc = BASE;
    for (const [k, v] of Object.entries(values)) {
      if (!Object.hasOwn(regs, k)) throw new ValueError(`Unknown register: ${k}`);
      regs[k] = word(v, k);
    }
    this.m.setRegs(Uint32Array.from(REGS.map((k) => regs[k])));
  }

  // ---- memory: debugger accesses ('m'/'M': no watchpoint, no MMIO write; a device read error is E14)
  read(addr, size) { return this.sim.read(addr >>> 0, size); }
  write(addr, bytes) { if (bytes.length) this.m.dbgWrite(addr >>> 0, bytes); }
  u32(addr) { return u32le(this.read(addr, 4)); }
  // cpuStore: one 32-bit CPU store from harness code (mov d0,(a0) at stub, single-stepped, no interrupt accepted), all
  // 16 registers restored. Returns the registers after the step.
  cpuStore(addr, value, stub = DOORBELL_STUB) {
    value = word(value, 'cpuStore value');
    const saved = this.m.getRegs().slice();
    this.write(stub, new Uint8Array([0x60]));
    const r = saved.slice();
    r[9] = stub >>> 0; r[0] = value >>> 0; r[4] = addr >>> 0; r[14] = 0;
    this.m.setRegs(r);
    this.m.step();
    const after = this.regs();
    this.m.setRegs(saved);
    return after;
  }

  // ---- run control
  _noStops(what) {
    if (this.lab && !this.routed) throw new Error(`${what}: refused while attached to a lab session (its harness owns the breakpoints and takes every stop as its own; use action 'log' and watchLog)`);
  }
  breakpoints(pcs) {
    if (pcs !== undefined) {
      if (this.lab) throw new Error('breakpoints: refused while attached to a lab session (its harness owns the breakpoints and takes every stop as its own; use action \'log\' and watchLog, or the live route, src/debug/live.mjs)');
      this.bps = new Set([...pcs].map((x) => x >>> 0));
      this.m.setBreakpoints([...this.bps]);
    }
    return [...this.bps];
  }
  getBreakpoints() {
    return [...this.bps].sort((a, b) => a - b);
  }
  _outcome(k0, extra = {}) {
    const st = this.m.lastStop() ?? { kind: 'break', code: 0 };
    // the lines this run wrote, at most the last 1,000 (stderrDropped: how many before them it wrote)
    const n = this.m.stderrCount(), k = Math.max(k0, n - 1000);
    const out = { stop: st.kind, regs: this.regs(), ...extra, stderr: this.m.stderrSince(k) };
    if (k > k0) out.stderrDropped = k - k0;
    if (st.kind === 'fault' || st.kind === 'limit') out.fault = st.code;
    if (st.kind === 'watch') out.watch = this.m.watchHit();
    return out;
  }
  _chain(first, { budget = Infinity, maxMs = null } = {}) {
    const k0 = this.m.stderrCount(), i0 = S.insns, t0 = this.clock();
    if (maxMs === null) return this._outcome(k0, { result: first ? this.m.cont({ budget }) : this.m.resume({ budget }) });
    let r = 'paused';
    for (let once = true; r === 'paused'; once = false) {
      const done = S.insns - i0;
      if (!once && (done >= budget || this.clock() - t0 >= maxMs)) break;
      const b = Math.max(1, Math.min(SLICE, budget - done));
      r = once && first ? this.m.cont({ budget: b }) : this.m.resume({ budget: b });
    }
    return this._outcome(k0, { result: r });
  }
  // Continue: to a breakpoint (stops: the set to use, else the current one), a stopping watchpoint, a fault or the
  // insn limit. budget: pause after about that many instructions (stop 'paused'; resume() goes on, abort() ends the
  // machine); maxMs: pause after that much wall time (continues of 1 M instructions chained). Returns {stop, regs,
  // watch?, fault?, stderr: the device and trap lines it wrote}.
  cont({ stops, budget = Infinity, maxMs = null } = {}) {
    if (stops !== undefined) this.breakpoints(stops);
    return this._chain(true, { budget, maxMs });
  }
  resume({ budget = Infinity, maxMs = null } = {}) { return this._chain(false, { budget, maxMs }); }
  abort() { this.m.abort(); }
  // End a paused continue where it paused (stop 'halt'), the machine runnable, as after a breakpoint stop.
  halt() { const k0 = this.m.stderrCount(); this.m.halt(); return this._outcome(k0); }
  paused() { return this.m.paused(); }
  // Single step(s) ('s': no breakpoint, no interrupt); stops early at a fault, the insn limit or a watchpoint hit.
  step(n = 1) {
    if (!Number.isInteger(n) || n < 1) throw new ValueError(`step: n ${n} is not a positive integer`);
    const k0 = this.m.stderrCount();
    for (let i = 0; i < n; i++) {
      this.m.step();
      const st = this.m.lastStop();
      if (st && st.kind !== 'break') break;
    }
    return this._outcome(k0);
  }

  // ---- watchpoints: [{id, lo, hi (exclusive) | len, kind 'r' | 'w' | 'rw', action 'stop' | 'log'}] per CPU virtual
  // address ([] clears). A stop ends a continue after the accessing instruction (stop 'watch', the hit in .watch:
  // {id, kind (a number, mem.mjs's mask: 1 r, 2 w, 3 rw), addr, hit (the reported address: the watchpoint's lo),
  // size, dir, value, pc, insns, core (with the cores option, the core that made the access: pc and insns are that
  // core's, the stop's registers core 0's)}); a log entry (the same fields) only records the access. A hit by an
  // interrupt entry's stores (the PSW and pc pushed below SP) ends the continue after the entry, before the handler's
  // first instruction: the record's pc and insns are the interrupted instruction's (the entry is no instruction of its
  // own).
  watch(list) {
    const ws = list.map((w, i) => {
      const lo = Number(w.lo) >>> 0, hi = w.hi !== undefined ? Number(w.hi) : lo + Number(w.len);
      if (!Object.hasOwn(KINDS, w.kind ?? 'w')) throw new ValueError(`watch kind ${w.kind}: 'r', 'w' or 'rw'`);
      if (w.action !== undefined && w.action !== 'stop' && w.action !== 'log') throw new ValueError(`watch action ${w.action}: 'stop' or 'log'`);
      return { id: w.id ?? i, lo, hi, kind: KINDS[w.kind ?? 'w'], stop: (w.action ?? 'stop') === 'stop' };
    });
    if (ws.some((w) => w.stop)) this._noStops('a stopping watchpoint');
    this._arm('watched', ws);
  }
  getWatchpoints() {
    return this.watched.map((w) => ({ id: w.id, lo: w.lo, hi: w.hi, len: w.hi - w.lo, kind: KIND_STR[w.kind], action: w.stop ? 'stop' : 'log' }));
  }
  // a new list for watched or probed; one the machine refuses (a range that is empty or past 32 bits) leaves the old
  _arm(key, list) {
    const old = this[key];
    this[key] = list;
    try { this._setWatch(); } catch (e) { this[key] = old; throw e; }
  }
  // the machine's one watch list: watch()'s and the probes' ranges (probes)
  _setWatch() {
    const all = this.probed.length ? [...this.watched, ...this.probed] : this.watched;
    this.m.setWatchpoints(all, this.lab ? { onLog: (rec) => this._logHit(rec) } : {});
  }

  // ---- probes: a lab session's logging traces (src/debug/live.mjs probe). pcs: run-time pcs whose instructions are
  // recorded as they are about to run (machine.setProbes: at the arrival, before the fetch, in a continue or a single
  // step), and the lab's hooks that answer at one of them in place of the firmware (HLE.probeHook: no firmware
  // instruction runs there; a pass-through observer's single step is the machine's probe); mem: [{lo, hi | len, kind
  // 'r' | 'w' | 'rw'}] ranges whose CPU accesses are recorded (log watchpoints beside watch()'s list). Nothing of the run
  // changes: no stop, no TB end, no interrupt look, no decode kind. Each hit is sink(record), the registers as numbers:
  // A pc is a number (its arrivals on any core) or {pc, core} (on that core alone); a hit's core is the core it
  // happened on (absent on a machine without the cores option) and its regs that core's, named: true when only a
  // {pc, core} asked for it. Another core's stop that its handler answers in place of the instruction is a hook too
  // (Cores.probeHook), its name stopName(core, pc)'s.
  //   {kind: 'pc', pc, regs, lab_ns}                  regs before the instruction runs
  //   {kind: 'hook', pc, hook: name, regs, lab_ns}    regs as the lab's hook takes the stop
  //   {kind: 'mem', range: index into mem, addr, size, dir 'r' | 'w', value, pc (the accessing instruction's), regs,
  //    lab_ns}                                        regs as the access happens (inside the instruction: its own
  //                                                   register writes may not all have happened)
  // probes() or probes({}) turns them off. Refused on a standalone machine (no lab clock, no hooks).
  probes({ pcs = [], mem = [], stopName = null } = {}, sink = null) {
    if (!this.lab) throw new Error('probes: only on a lab session (Debugger.attach(sim, {lab}))');
    const ranges = mem.map((w, i) => {
      const lo = Number(w.lo) >>> 0, hi = w.hi !== undefined ? Number(w.hi) : lo + Number(w.len);
      if (!Object.hasOwn(KINDS, w.kind ?? 'w')) throw new ValueError(`probe kind ${w.kind}: 'r', 'w' or 'rw'`);
      return { id: { [PROBE]: i }, lo, hi, kind: KINDS[w.kind ?? 'w'], stop: false };
    });
    const on = sink !== null && (pcs.length > 0 || ranges.length > 0);
    const at = new Map();                       // pc -> null (any core) or the set of the cores named
    for (const x of pcs) {
      const named = typeof x === 'object', pc = (named ? x.pc : x) >>> 0;
      if (!named) at.set(pc, null);
      else if (!at.has(pc)) at.set(pc, new Set([x.core]));
      else at.get(pc)?.add(x.core);
    }
    const armed = on && at.size > 0, cores = this.m.cores ?? null;
    // the record of an arrival at pc on core n, or null when no probe asks for it there
    const hit = (kind, pc, n, extra = {}) => {
      const only = at.get(pc);
      if (only === undefined || (only !== null && !only.has(n))) return null;
      return { kind, pc, ...extra, ...(cores ? { core: n } : {}), ...(only !== null ? { named: true } : {}), regs: this.regs(), lab_ns: this._now() };
    };
    const log = (r) => { if (r !== null) sink(r); };
    this._arm('probed', on ? ranges : []);               // first: a refused range leaves the probes as they were
    this.probeSink = on ? sink : null;
    this.m.setProbes(armed ? [...at.keys()] : [], armed ? (pc) => log(hit('pc', pc, cores ? cores.cur : 0)) : null);
    this.lab.probeHook = armed ? (pc, hook) => log(hit('hook', pc >>> 0, 0, { hook })) : null;
    if (cores) {
      cores.probeHook = armed ? (pc, n) => {
        const r = hit('hook', pc, n, { hook: stopName?.(n, pc) ?? `core ${n}'s stop` });
        return r === null ? null : () => sink(r);
      } : null;
    }
  }
  // The lab clock at a hit or probe, inside the running instruction: under machine time the instructions before it
  // are counted (src/dev/sched.mjs MachineTime.now), so a RAM access's hit has its own instruction's time and not the
  // last commit's, and nothing is committed: the run fires its events where it does unobserved
  _now() { return this.m.devices.time?.now() ?? this.m.devices.clock.t; }
  // A lab's log hit: stamped with the lab clock and its number, kept as the machine keeps its own (src/machine.mjs).
  _logHit(rec) {
    const p = rec.id?.[PROBE];
    if (p !== undefined) {
      if (this.probeSink !== null) this.probeSink({ kind: 'mem', range: p, ...(this.m.cores ? { core: this.m.cores.cur } : {}), addr: rec.addr, size: rec.size, dir: rec.dir, value: rec.value, pc: rec.pc, regs: this.regs(), lab_ns: this._now() });
      return;
    }
    rec.lab_ns = this._now(); rec.n = ++this.hits;
    this.log.push(rec);
    if (this.log.length >= WATCH_LOG_MAX) { this.log.splice(0, WATCH_LOG_MAX / 2); this.logDropped += WATCH_LOG_MAX / 2; }
  }
  // The oldest limit log entries (all by default), taken off the log. The log keeps at least the newest
  // WATCH_LOG_MAX / 2 hits (src/machine.mjs): watchLogState() says how many it holds and how many it dropped since
  // the last call.
  watchLog(limit = Infinity) {
    if (!this.lab) return this.m.drainWatchLog(limit);
    if (limit >= this.log.length) { const out = this.log; this.log = []; return out; }
    return this.log.splice(0, limit);
  }
  watchLogState() {
    if (!this.lab) return this.m.watchLogState();
    const r = { kept: this.log.length, dropped: this.logDropped }; this.logDropped = 0; return r;
  }

  // ---- traces (null stops one). Each sink gets a record object; formatting is the sink's (trace.mjs).
  // exec: {pc, op, sp, d0, d1, d2, psw, insns, d3, a0, a1, a2, a3, mdr} before each instruction executes (the QEMU
  // line, trace.mjs execLine, prints the first seven; a jsonl record has them all). mode 'native' (inline forms routed
  // through the helper, the untraced run's interrupt looks) or 'one-insn' (every instruction a one-instruction TB:
  // the debugger must have been created with oneInsn). from/to: a pc range [from, to); pcs: a set.
  traceExec(sink, { mode = 'native', from = null, to = null, pcs = null } = {}) {
    if (sink === null) { this.m.setExecTrace(null); return; }
    const set = pcs ? new Set([...pcs].map((x) => x >>> 0)) : null, lo = from ?? 0, hi = to ?? 2 ** 32;
    const all = set === null && from === null && to === null;
    this.m.setExecTrace((pc, op) => {
      pc >>>= 0;
      if (!all && (pc < lo || pc >= hi || (set !== null && !set.has(pc)))) return;
      sink({ pc, op, sp: R[SP] >>> 0, d0: R[D0] >>> 0, d1: R[D0 + 1] >>> 0, d2: R[D0 + 2] >>> 0, psw: R[PSW] & 0xffff, insns: S.insns,
        d3: R[D0 + 3] >>> 0, a0: R[A0] >>> 0, a1: R[A0 + 1] >>> 0, a2: R[A0 + 2] >>> 0, a3: R[A0 + 3] >>> 0, mdr: R[MDR] >>> 0 });
    }, { mode });
  }
  // mmio: {dir 'r' | 'w', cpu 0 | -1, addr, value, size, name, pc (cpu 0), insns, err}. Filters: from/to, an address
  // range [from, to) an access must overlap; dir 'r' or 'w'.
  traceMmio(sink, { from = null, to = null, dir = null } = {}) {
    if (sink === null) { this.m.setMmioTrace(null); return; }
    if (dir !== null && dir !== 'r' && dir !== 'w') throw new ValueError(`traceMmio: dir ${dir}: 'r' or 'w'`);
    const lo = from ?? 0, hi = to ?? 2 ** 32, all = from === null && to === null && dir === null, wd = dir === 'w' ? 1 : 0;
    this.m.setMmioTrace((d, addr, value, size, name, cpu, err) => {
      if (!all && ((dir !== null && (d ? 1 : 0) !== wd) || (addr >>> 0) + size <= lo || (addr >>> 0) >= hi)) return;
      sink({ dir: d ? 'w' : 'r', cpu, addr, value, size, name, pc: cpu === 0 ? R[9] >>> 0 : null, insns: S.insns, err });
    });
  }
  // irq: {kind 'presented', irq, level, pc, insns} (a CPU read of +0x700 that names an IRQ) or {kind 'accepted', level,
  // pc, insns} (cpu.mjs execInterrupt). Filters: kind 'presented' or 'accepted'; irqs, a set of IRQ numbers (an
  // acceptance names none, so irqs keeps the presentations only).
  traceIrq(sink, { kind = null, irqs = null } = {}) {
    if (sink === null) { this.m.setIrqTrace(null); return; }
    if (kind !== null && kind !== 'presented' && kind !== 'accepted') throw new ValueError(`traceIrq: kind ${kind}: 'presented' or 'accepted'`);
    const set = irqs ? new Set(irqs) : null, want = kind === null ? -1 : kind === 'presented' ? 0 : 1;
    this.m.setIrqTrace((k, a, b, c, d) => {
      if ((want !== -1 && k !== want) || (set !== null && (k !== 0 || !set.has(a)))) return;
      sink(k === 0 ? { kind: 'presented', irq: a, level: b, pc: c, insns: d } : { kind: 'accepted', level: a, pc: b, insns: c });
    });
  }

  // vsc: {core, cores, channel, off, name, value, old, now, pc, insns} per CPU store of a VSC register or storage word:
  // the word stored, the word there before, the word there after (dev/vsc.mjs setVscTrace); name is the firmware's,
  // null where it gives none. core is the one that ran the store, cores the ones this machine runs: work of another CPU
  // that the lab stands in for shows on the core that ran it. Filters: changed, only the stores that changed the word;
  // channels, a list of numbers (kind 1's output block is 3); regs, a list of register names or offsets. Refused: a
  // name the firmware does not have, a channel this VSC does not have, a register or offset that takes no store in any of
  // the channels asked for, and an empty list, which would keep nothing.
  traceVsc(sink, { changed = false, channels = null, regs = null } = {}) {
    if (sink === null) { this.m.setVscTrace(null); return; }
    for (const [k, v] of Object.entries({ channels, regs })) if (v !== null && !v.length) throw new ValueError(`traceVsc: ${k} is an empty list, which keeps no store`);
    const vsc = this.m.devices.vsc, multi = this.m.cores ?? null, cores = multi ? [...multi.ids].sort((a, b) => a - b) : [0], chans = channels ? new Set(channels) : null, names = new Set(), offs = new Set(), stride = BOARD.vsc.stride;
    const nchan = BOARD.vsc.channels + (BOARD.vsc.kind === 1 ? 1 : 0);          // kind 1: the output block after them
    for (const c of channels ?? []) if (!Number.isInteger(c) || c < 0 || c >= nchan) throw new ValueError(`traceVsc: channel ${c}: this body's VSC has 0 to ${nchan - 1}`);
    for (const r of regs ?? []) {
      if (typeof r === 'string') { names.add(r); continue; }
      if (!Number.isInteger(r) || r < 0 || r >= stride || r % 4) throw new ValueError(`traceVsc: register offset ${r}: a multiple of 4 below 0x${stride.toString(16)}`);
      offs.add(r);
    }
    if (names.size) {
      const known = new Set(vsc.allNames());
      for (const n of names) if (!known.has(n)) throw new ValueError(`traceVsc: this body's firmware names no VSC register ${JSON.stringify(n)}${known.size ? '' : ' (it has no name table: give offsets)'}`);
    }
    const asked = [...(chans ?? Array(nchan).keys())];
    for (const off of offs) if (!asked.some((c) => vsc.takesStore(c, off))) throw new ValueError(`traceVsc: register offset 0x${off.toString(16)} takes no store in channel ${asked.join(', ')}`);
    for (const n of names) if (!asked.some((c) => vsc.offsetsOf(c, n).some((off) => vsc.takesStore(c, off)))) throw new ValueError(`traceVsc: register ${n} takes no store in channel ${asked.join(', ')}`);
    this.m.setVscTrace((channel, off, value, old, now) => {
      if ((changed && old === now) || (chans !== null && !chans.has(channel))) return;
      const name = vsc.regName(channel, off);
      if (regs !== null && !offs.has(off) && !names.has(name)) return;
      sink({ core: multi ? multi.cur : 0, cores, channel, off, name, value, old, now, pc: R[9] >>> 0, insns: S.insns });
    });
  }

  // ---- lab time (the VSC doorbell). Standalone: DisplayLab's sequence (the argument into the VSC debug window, a CPU
  // store of the command to the doorbell from the doorbell stub, the result read back); attached to a DisplayLab: the
  // lab's own advance / run_to_frame / run_to_event.
  labTime() { const b = this.read(VSC_DEBUG + DBG_T, 8); return u32le(b) + u32le(b.subarray(4)) * 4294967296; }
  _doorbell(cmd, channel = 0, arg = 0) {
    const a = new Uint8Array(8);
    a.set(le4(arg % 4294967296), 0); a.set(le4(Math.floor(arg / 4294967296)), 4);
    this.write(VSC_DEBUG + DBG_ARG0, a);
    const after = this.cpuStore(DOORBELL, cmd | channel << 8, DOORBELL_STUB);
    if (after.fault || after.pc !== DOORBELL_STUB + 1) throw new RuntimeError(`doorbell ${cmd}: fault ${after.fault} at 0x${after.pc.toString(16)}`);
    return this.u32(VSC_DEBUG + DBG_LAST_RESULT);
  }
  advance(ns) {
    if (this.lab) { this.lab.advance(ns, 'debugger'); return { time: this.labTime() }; }
    return { result: this._doorbell(CMD_ADVANCE, 0, ns), time: this.labTime() };
  }
  runToFrame(ch) {
    if (this.lab) { this.lab.run_to_frame(ch, 'debugger'); return { time: this.labTime() }; }
    return { result: this._doorbell(CMD_RUN_TO_FRAME, ch), time: this.labTime() };
  }
  runToEvent(limitNs) {
    if (this.lab) return { sources: this.lab.run_to_event(limitNs), time: this.labTime() };
    const result = this._doorbell(CMD_RUN_TO_EVENT, 0, limitNs);
    return { result, sources: this.u32(VSC_DEBUG + DBG_EVENT_SOURCES), time: this.labTime() };
  }

  // ---- snapshots (standalone, at a stop, kept in memory)
  snapshot() {
    if (this.attached) throw new Error('snapshot: refused while attached to a lab session (its harness state cannot be rewound)');
    const h = this.nextSnap++;
    this.snaps.set(h, this.m.snapshot());
    return h;
  }
  restore(h) {
    if (this.attached) throw new Error('restore: refused while attached to a lab session (its harness state cannot be rewound)');
    if (!this.snaps.has(h)) throw new ValueError(`restore: no snapshot ${h}`);
    this.m.restore(this.snaps.get(h));
  }
  drop(h) { if (!this.snaps.delete(h)) throw new ValueError(`drop: no snapshot ${h}`); }
  snapshotBytes(h) {
    if (!this.snaps.has(h)) throw new ValueError(`snapshotBytes: no snapshot ${h}`);
    return this.m.snapshotBytes(this.snaps.get(h));
  }

  // ---- misc
  // stack: up to `words` words upward from SP, one line per word (no facade accounting). top: the address tagged
  // '<- initial sp' (the reset SP by default; it changes nothing else); at: dump from this address instead of the
  // current SP (a saved task SP), the lines then say 'at+0x...'.
  stack(words = 16, top = SIM_SP, at = null) {
    const sp = at === null ? this.m.getRegs()[8] : at >>> 0, out = [];
    for (let i = 0; i < words; i++) {
      const address = sp + 4 * i;
      let v;
      try {
        if (address > 0xffffffff) break;
        v = u32le(this.m.dbgRead(address, 4));
      } catch (e) { if (e instanceof RspError) break; throw e; }
      let line = `${at === null ? 'sp' : 'at'}+0x${(4 * i).toString(16).padStart(3, '0')} 0x${address.toString(16).padStart(8, '0')}: 0x${v.toString(16).padStart(8, '0')}`;
      if ((BASE <= v && v < BASE + 0x2000000) || (IMAGE_BASE <= v && v < IMAGE_END)) line += ' code';
      if (top !== null && address === top) line += ' <- initial sp';
      out.push(line);
    }
    return out;
  }
  // The machine's stderr lines from index since on, {first, lines}: a standalone machine keeps the last 1,000 to
  // 2,000 lines (src/machine.mjs's ring), so first is above since when older lines were dropped.
  stderr(since = 0) { return this.m.stderrFrom(since); }
  stderrCount() { return this.m.stderrCount(); }
  stats() { return { ...this.m.stats }; }
  // disasm(addr, bytes) -> lines: the options' callback (bin/debug.mjs runs tools/mn10300-objdump), on the window plus
  // up to 6 bytes more (the longest MN10300 instruction is 7 bytes), so the last instruction that starts in the window
  // is decoded whole. n is a byte count. One line per instruction that starts in the window: objdump prints at most 4
  // bytes a line, so a longer instruction's continuation line (an address and bytes, no mnemonic) is appended to its
  // instruction's bytes, never returned as a line of its own; none of objdump's 'Address ... is out of bounds.' lines
  // (an instruction cut by the end of the bytes read) or bare 'addr:' lines.
  disasm(addr, n) {
    if (!this.disasmFn) throw new Error('disasm: no disassembler callback (bin/debug.mjs runs tools/mn10300-objdump or $OM_OBJDUMP)');
    addr >>>= 0;
    let bytes = null;
    for (let more = 6; bytes === null; more--) {
      try { bytes = this.read(addr, n + more); } catch (e) { if (more === 0) throw e; }
    }
    const end = addr + n;
    const out = [];
    let last = -1;                 // the index in out of the instruction line a continuation belongs to (-1: dropped)
    for (const l of this.disasmFn(addr, bytes)) {
      const m = /^\s*([0-9a-f]+):\s*(.*)$/.exec(l);
      if (!m) { out.push(l); last = -1; continue; }
      const text = m[2].trim();
      if (/^[0-9a-f]{2}(?: [0-9a-f]{2})*$/.test(text)) {          // bytes, no mnemonic: the previous instruction's tail
        if (last >= 0) {
          const f = out[last].split('\t');
          f[1] = `${f[1].trimEnd()} ${text} `;
          out[last] = f.join('\t');
        }
        continue;
      }
      if (parseInt(m[1], 16) < end && text !== '' && !/Address 0x[0-9a-f]+ is out of bounds\.$/.test(text)) { out.push(l); last = out.length - 1; } else last = -1;
    }
    return out;
  }
}
