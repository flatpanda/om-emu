// The debug API's call op: one firmware function run natively in a play session between ticks, through the lab's own
// call (src/lab/hle.mjs HLE.call), so every hook and stand-in of the session answers as it does for the lab's own calls
// (a raw single-step from the debugger runs past them). The live route (src/debug/live.mjs) serves it; a standalone
// machine has no harness and refuses it (protocol.mjs).
//   call {fn, space?, entry?, stops?, regs?, sp?, mdr?, stack?, frame?, mem?, read?, restore?, limit?, scratch?}
//     fn       the function's entry: an address in the image's notation range (0x50000000 + body offset) or its
//              run-time range (IMAGE_BASE + body offset) is taken as such; space 'notation' or 'runtime' says which
//              for any other address (a function the lab names below the image, as its memcpy); entry and stops are
//              read the same way
//     entry    a pc to start at instead of fn's first instruction (a mid-function call): the harness's CALL makes fn's
//              frame (frame's) and lands there, so the code at entry runs with sp at SP_TOP - size, the return address
//              and the masked registers above it, as after fn's own CALL; code that moved sp further before entry
//              needs a frame whose size counts that move too. The return is fn's own, checked as below
//     stops    [pc, ...] (at most STOPS_MAX): the call also ends before the first of them it reaches runs (after the
//              trampoline's CALL: a stop at the entry ends after that one instruction); the return state is not
//              checked there. A stop on a hooked pc ends before the hook answers: its stand-in does not run, so a
//              patched build's hook rule (PatchHooked) is not reached there either. A stop counts at the call's own
//              level only (a stand-in's own native calls do not stop at it)
//     regs     {d0, d1, d2, d3, a0, a1, a2, a3}: the entry registers (the others are the harness's: sp, pc, mdr the
//              CALL's, d2 d3 a2 a3 default to the lab's markers 0x22222222 ..., psw at a debug stop 0, so that no
//              interrupt is taken, and between ticks the lab task's 0x0f00 (H-TASKPSW, src/lab/kernel.mjs), as for
//              the lab's own calls: a pending interrupt can be taken inside the call there)
//     sp       "scratch+OFF": the CALL's sp in the call's own scratch (a frame the call allocates in the lab's data
//              ring and puts back), in place of the harness stack top: word-aligned, OFF at least the frame's size
//              (the CALL's stores below it) and room above it for the return address and the stack words; the
//              return is checked against it. A free address is refused (its bytes would stay written); the
//              callee's own frames below OFF are the caller's to size: they write the ring below the scratch
//     mdr      a word (or a scratch reference) put in mdr after the trampoline's CALL wrote the return address
//              there, at the entry: what code that reads mdr sees; a retf returns to it, not to the trampoline
//     stack    words stored from the CALL's (4,sp) up before the CALL: at the callee's entry they are at
//              (size+4, sp), (size+8, sp), ... (size: the frame's)
//     frame    [mask, size]: the CALL's register mask and frame size; default the one every CALL d16 / d32 of fn in
//              the image uses (HLE.frame), refused when its call sites use several or none
//     mem      [[addr, hex | "=value"], ...] written in order before the call (the debugger's writes: no watchpoint,
//              no MMIO write); "=value" stores a 32-bit little-endian word
//     read     [[addr, len], ...] read after the call (also after a failed one), answered as hex
//     restore  true: mem's bytes put back after the reads (default false: they stay, as the write op's do)
//     limit    the instruction budget (default 1,000,000; at most the machine's insn limit, a play session's
//              200,000,000): the instructions run at the call's own level; a stand-in's own native calls run under
//              the machine's limit and are not counted (their stub calls are)
//     scratch  N bytes (at most SCRATCH_MAX) of the lab's data ring (OsdLab.alloc, zeroed) for the call; "scratch"
//              or "scratch+OFF" in regs, stack, mem (both sides) and read is its address; after the call its bytes
//              and the ring's next address are put back (the address only if no stand-in took a block from the
//              ring meanwhile: that block may be in use)
//   -> {fn: {given, notation, runtime}, entry (given only), frame, regs (the 16 at the end: at the return pc and sp
//      the harness's), end ('return' or 'stop'), stop ({index, notation, runtime}: the stop reached, at a stop),
//      steps (the instructions run, the trampoline's CALL among them), stubs: [[name, calls], ...] (the harness stubs that answered, stand-ins among them, in the
//      order first called; the session's stand-in log keeps them, as it keeps the lab's own calls'), prints and
//      errlog (the kernel's print lines and error-log entries the call made), reads [{addr, hex}], scratch (its
//      address or null), restored, stderr (the machine's lines the call wrote)}
// The calling convention is the lab's: the harness writes `call fn,[mask],size` at CALLER and starts it with sp
// SP_TOP; the CALL stores the return address at (0,sp) of that sp, the masked registers below it, moves sp down by
// size and writes the return address to mdr; fn returns with ret / retf to CALLER+7, where the call ends: sp must be
// back at SP_TOP and d2 d3 a2 a3 as they started (else 'bad return state').
// After the call, failed or not, the machine is as before: all 20 registers (the insn count among them), the harness's
// trampoline bytes, the stack words, the scratch, mem's bytes under restore, the breakpoints and the live debugger's
// hook; the session's Stats and capture tracer see none of it. What the function itself did stays: memory it wrote,
// a stand-in's state it moved (S-HEAP's next block, a queue a hook filled), the frames it left on the harness stack
// below SP_TOP (dead memory the lab's next call overwrites). A call that ends on its budget answers CallLimit, a CPU
// fault CallFault; a lab error (a hook's refusal, a bad return state) answers under its own type; each carries detail
// (pc, steps, stubs, reads, stderr; fault; CallLimit's end 'budget' and the registers where the budget ran out). A host error (Unported: a device path the lab has not ported; or, with
// --loaded on, code the boot does not load or is not shown to load, S-STALERAM) stops the machine mid-instruction, as
// in a tick: the session cannot go on, and nothing above is put back. A fn, an entry or a stop in such a range is
// refused before the call (BadRequest, the range named), so the session goes on; a callee that reaches one answers UnloadedCode, its detail
// with restored false: every later run or write of the session fails (HostStopped).
import { BadRequest, num, addr, word, count, list, dict } from './protocol.mjs';
import { regsHex, REGS } from './regs.mjs';
import { hex8 } from '../util/hex.mjs';
import { IMAGE_BASE, IMAGE_END } from '../fw/model.mjs';
import { CALLER, RETURN, ISR_SP, SP as SP_TOP, DATA, DATA_END, BASE, runtime, disasm, BUILTIN_STUBS } from '../lab/hle.mjs';
import { LabError } from '../lab/errors.mjs';
import { gapAt } from '../fw/sections.mjs';

export const CALL_REGS = ['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3'];
export const SCRATCH_MAX = 0x40000, STACK_MAX = 256, STOPS_MAX = 64, LIMIT_DEFAULT = 1000000;
const IMAGE_LEN = IMAGE_END - IMAGE_BASE;
const absent = (v) => v === undefined || v === null;
const REF = /^\s*scratch\s*(?:\+\s*(0x[0-9a-f]+|[0-9]+)\s*)?$/i;
const HEXRE = /^(?:[0-9a-fA-F]{2})*$/;
export class CallLimit extends Error { constructor(m, detail) { super(m); this.name = 'CallLimit'; this.detail = detail; } }
export class CallFault extends Error { constructor(m, detail) { super(m); this.name = 'CallFault'; this.detail = detail; } }
// The lab hooks a call at a debug stop lets answer, besides the builtins memset and memcpy (memory only), each a pure
// function of its arguments and memory that changes no stand-in's state (D, read 2026-12-13):
//   prop_get   the property read (src/lab/display.mjs and menu.mjs _prop: it answers from the property map or runs the
//              read natively, and changes only its own logs of the reads, which the run does not read back, and the
//              return trampoline the call puts back)
//   printf_x, printf_d, puts, puts2   the kernel's prints (src/lab/rtos.mjs _print): read the string at a0, append
//              ['print', ...] to the kernel's event log, return with nothing written
//   errlog     the error log (rtos.mjs _errlog): reads d0, d1 and six stack words, appends to the kernel's error and
//              event logs, returns with nothing written (at a stop a level 1 report too, which otherwise runs on
//              natively and leaves its record: rtos.mjs native_report)
//   clk_ctrl   the clock control (rtos.mjs _clk_ctrl): appends to the event log, answers 0 whatever its arguments
// The kernel's two logs are read back by the run (a step's checks fail on an unexpected error-log entry, the bring-up
// counts its prints), so at a stop the call takes their new entries into its answer (prints, errlog) and cuts the logs
// back to where they were. Refused (CallHooked) are the others: the RTOS calls and S-HEAP (they move queues, flags,
// the heap), the observers (pass hooks: they record the GUI's and the camera's state the session reads), the
// stand-ins of devices and the camera application, and K-CRT-134D and S-LOG (their logs are the stand-ins' own, which
// this call does not cut back).
export const AT_STOP_HOOKS = new Set(['prop_get', 'printf_x', 'printf_d', 'puts', 'puts2', 'errlog', 'clk_ctrl']);
export class CallHooked extends Error { constructor(m, detail) { super(m); this.name = 'CallHooked'; this.detail = detail; } }

// A value that may name the scratch: {off} (resolved once the scratch is placed) or a number (u32 / address).
function valueOrRef(v, what, kind) {
  if (typeof v === 'string' && REF.test(v)) return { off: Number(REF.exec(v)[1] ?? 0), what };
  return kind === 'addr' ? addr(v, what) : word(v, what);
}
// A code address (fn, entry, a stop) and space -> {given, notation, runtime}; what names it in a refusal
function codeAt(v, space, what) {
  const a = addr(v, what);
  let given = space ?? null;
  if (given === null) {
    if (a >= BASE && a < BASE + IMAGE_LEN) given = 'notation';
    else if (a >= IMAGE_BASE && a < IMAGE_END) given = 'runtime';
    else throw new BadRequest(`${what}: ${hex8(a)} is in neither the image's notation range [${hex8(BASE)}, ${hex8(BASE + IMAGE_LEN)}) nor its run-time range [${hex8(IMAGE_BASE)}, ${hex8(IMAGE_END)}): give space 'notation' or 'runtime'`);
  }
  return given === 'notation' ? { given, notation: a, runtime: runtime(a) } : { given, notation: disasm(a), runtime: a };
}
// fn and space -> {given, notation, runtime}
export function callTarget(fn, space) {
  if (!absent(space) && space !== 'notation' && space !== 'runtime') throw new BadRequest(`space: 'notation' or 'runtime', got ${JSON.stringify(space)}`);
  return codeAt(fn, space, 'fn');
}
// the harness's own code: the CALL's trampoline and the one its stubs return through (hle.mjs finish and kin)
const inHarness = (a) => (a >= CALLER && a < CALLER + 8) || (a >= RETURN && a < RETURN + 16);
const formOf = (t) => ({ given: t.given, notation: hex8(t.notation), runtime: hex8(t.runtime) });
// The request's fields checked and normalised (BadRequest on a malformed one); firmware-free.
export function callSpec(q) {
  const target = callTarget(q.fn, q.space);
  if (!absent(q.stop)) throw new BadRequest('stop: the stop pcs are stops, a list');
  if (!absent(q.pc)) throw new BadRequest('pc: a pc to start at is entry (fn gives the frame)');
  const entry = absent(q.entry) ? null : codeAt(q.entry, q.space, 'entry');
  const stops = (absent(q.stops) ? [] : list(q.stops, 'stops')).map((v, i) => codeAt(v, q.space, `stops[${i}]`));
  if (stops.length > STOPS_MAX) throw new BadRequest(`stops: ${stops.length} pcs is over ${STOPS_MAX}`);
  for (const [t, what] of [[entry, 'entry'], ...stops.map((s, i) => [s, `stops[${i}]`])]) {
    if (t !== null && inHarness(t.runtime)) throw new BadRequest(`${what}: ${hex8(t.runtime)} is the harness's own trampoline (${hex8(CALLER)}.. and ${hex8(RETURN)}..), where the call returns, not the firmware's code`);
  }
  const scratch = absent(q.scratch) ? 0 : count(q.scratch, 'scratch');
  if (scratch > SCRATCH_MAX) throw new BadRequest(`scratch: ${scratch} bytes is over ${SCRATCH_MAX} (the lab's data ring is shared with the session's own messages)`);
  const regs = {};
  for (const [k, v] of Object.entries(absent(q.regs) ? {} : dict(q.regs, 'regs'))) {
    if (!CALL_REGS.includes(k)) throw new BadRequest(`regs: ${JSON.stringify(k)} is not one of ${CALL_REGS.join(', ')} (pc is the trampoline's, psw the harness's; sp and mdr are fields of their own)`);
    regs[k] = valueOrRef(v, `regs.${k}`, 'word');
  }
  const stack = absent(q.stack) ? [] : list(q.stack, 'stack').map((v, i) => valueOrRef(v, `stack[${i}]`, 'word'));
  if (stack.length > STACK_MAX) throw new BadRequest(`stack: ${stack.length} words is over ${STACK_MAX}`);
  let sp = null;
  if (!absent(q.sp)) {
    if (typeof q.sp !== 'string' || !REF.test(q.sp)) throw new BadRequest(`sp: a scratch reference ("scratch+OFF": a frame in the call's own scratch, put back after it), got ${JSON.stringify(q.sp)}: a free address would leave the frame's bytes written`);
    sp = valueOrRef(q.sp, 'sp', 'word');
    if (sp.off % 4) throw new BadRequest(`sp: scratch+${sp.off} is not word-aligned (the CALL stores the return address as a word at (0,sp))`);
  }
  const mdr = absent(q.mdr) ? null : valueOrRef(q.mdr, 'mdr', 'word');
  let frame = null;
  if (!absent(q.frame)) {
    const f = list(q.frame, 'frame');
    if (f.length !== 2) throw new BadRequest(`frame: [mask, size], got ${JSON.stringify(q.frame)}`);
    frame = f.map((x, i) => { const v = num(x, `frame[${i}]`); if (v < 0 || v > 255) throw new BadRequest(`frame[${i}]: ${JSON.stringify(x)} is not a byte`); return v; });
  }
  const mem = (absent(q.mem) ? [] : list(q.mem, 'mem')).map((e, i) => {
    if (list(e, `mem[${i}]`).length !== 2) throw new BadRequest(`mem[${i}]: [addr, hex | "=value"]`);
    const [a, h] = e;
    const at = valueOrRef(a, `mem[${i}] addr`, 'addr');
    if (typeof h === 'string' && h.startsWith('=')) return { at, word: valueOrRef(h.slice(1), `mem[${i}] value`, 'word'), len: 4 };
    if (typeof h !== 'string' || !HEXRE.test(h)) throw new BadRequest(`mem[${i}]: an even-length hex string or "=value", got ${JSON.stringify(h)}`);
    return { at, bytes: Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16)), len: h.length / 2 };
  });
  const read = (absent(q.read) ? [] : list(q.read, 'read')).map((e, i) => {
    if (list(e, `read[${i}]`).length !== 2) throw new BadRequest(`read[${i}]: [addr, len]`);
    return { at: valueOrRef(e[0], `read[${i}] addr`, 'addr'), len: count(e[1], `read[${i}] len`) };
  });
  if (!absent(q.restore) && typeof q.restore !== 'boolean') throw new BadRequest(`restore: true or false, got ${JSON.stringify(q.restore)}`);
  const limit = absent(q.limit) ? LIMIT_DEFAULT : count(q.limit, 'limit', 1);
  // a scratch reference needs the scratch, and stays inside it (a pointer may be its end)
  const inside = (r, len, ptr) => {
    if (typeof r === 'number') return;
    if (!scratch) throw new BadRequest(`${r.what}: "scratch" without a scratch size`);
    if (r.off + len > scratch || (!ptr && len === 0 && r.off >= scratch)) throw new BadRequest(`${r.what}: scratch+${r.off} (${len} bytes) is outside the ${scratch} bytes of scratch`);
  };
  for (const v of [...Object.values(regs), ...stack, ...(mdr !== null ? [mdr] : [])]) inside(v, 0, true);
  if (sp !== null) inside(sp, 4 + 4 * stack.length, false);          // the return address at (0,sp), stack words above
  for (const m of mem) { inside(m.at, m.len, false); if (m.word !== undefined) inside(m.word, 0, true); }
  for (const r of read) inside(r.at, r.len, false);
  return { target, entry, stops, regs, sp, mdr, stack, frame, mem, read, restore: q.restore === true, limit, scratch };
}

const le4 = (v) => Uint8Array.of(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

// Run spec (callSpec's) on the session's lab between ticks; dbg: the live route's attached Debugger. atStop: at a
// debug stop inside a tick (live.mjs: a breakpoint's or a watchpoint's), where the lab is inside calls of its own: the
// CPU's whole context (machine cpuContext) and the harness stack under SP_TOP, which holds the lab's own live frames
// there, are put back too, and the call ends before any lab hook but the builtins memset and memcpy and AT_STOP_HOOKS
// answers (CallHooked): a stand-in's state is in the middle of the tick, so none may run.
// cap: a caller of this module's own (src/debug/settext.mjs) may give the machine a higher insn limit for the call.
export function runCall(lab, dbg, spec, { atStop = false, cap: raised = null } = {}) {
  const sim = lab.sim, m = sim.m, { target, limit } = spec, fn = target.notation;
  if (!atStop && (lab.call_depth ?? 0) !== 0) throw new BadRequest('call: the lab is inside a call of its own');
  const own = m.insnLimit(), cap = own && raised !== null ? Math.max(own, raised) : own;
  if (!cap) throw new BadRequest('call: the machine has no insn limit to bound the call by');
  if (limit > cap) throw new BadRequest(`limit: ${limit} is over the machine's insn limit ${cap}`);
  // S-STALERAM: a fn, an entry or a stop the fetch guard would refuse, refused before the call stops the machine
  const un = sim.unloaded ?? null;
  if (un) {
    for (const [t, what] of [[target, ''], [spec.entry, 'entry '], ...spec.stops.map((s, i) => [s, `stops[${i}] `])]) {
      const g = t === null ? null : gapAt(un.gaps, t.runtime);
      if (g) throw new BadRequest(`call ${hex8(fn)} (run-time ${hex8(target.runtime)}): ${what}refused before it runs: ${un.message(g, t.runtime)}`);
    }
  }
  let frame = spec.frame;
  if (frame === null) {
    try { frame = lab.frame(fn); } catch (e) {
      if (!(e instanceof LabError)) throw e;
      throw new BadRequest(`fn ${hex8(fn)}: ${e.message.replace(/; pass frame=$/, '')}: give frame [mask, size]`);
    }
  }
  if (spec.sp && spec.sp.off < frame[1]) throw new BadRequest(`sp: scratch+${spec.sp.off} leaves no room below it for the CALL's frame of ${frame[1]} bytes inside the scratch`);
  const saved = m.getRegs().slice(), labRegs = [16, 17, 18, 19].map((n) => m.getReg(n)), ctx = atStop ? m.cpuContext() : null;
  const keep = { stats: sim.stats, observer: sim.observer, stub: lab.stubObserver, debug: sim.debug, bps: [...sim.breakpoints], data: lab.data, interleave: m.cores ? m.cores.interleave : false };
  if (m.cores) m.cores.interleave = false;
  const n0 = lab.log.length, ev0 = lab.kernel?.events.length ?? 0, err0 = lab.kernel?.errors.length ?? 0, k0 = m.stderrCount();
  const undo = [];                   // [address, bytes]: put back last first
  const keepBytes = (a, n) => { if (n) undo.push([a >>> 0, dbg.read(a >>> 0, n)]); };
  if (spec.scratch && typeof lab.alloc !== 'function') throw new BadRequest('scratch: this lab has no data ring');
  keepBytes(CALLER, 8); keepBytes(RETURN, 16);
  if (!spec.sp) keepBytes(SP_TOP + 4, 4 * spec.stack.length);          // (a given sp's stack words are in the scratch)
  if (atStop) keepBytes(ISR_SP, SP_TOP - ISR_SP + 4);   // the harness stack, the lab's own call frame at SP_TOP among it
  let base = null;
  const val = (v) => (typeof v === 'number' ? v : base + v.off) >>> 0;
  const start = cap - limit, out = { fn: formOf(target), ...(spec.entry ? { entry: formOf(spec.entry) } : {}), frame };
  const ends = spec.stops.length ? new Set(spec.stops.map((s) => s.runtime)) : null;
  // at a stop every lab hook but the builtins' and AT_STOP_HOOKS' ends the call too, before it answers (CallHooked
  // below); not one on the harness's own trampolines (the lab's own call there may observe its return at CALLER + 7,
  // where this call returns too: the loop ends there before any hook)
  const guard = atStop ? new Set([...lab.hooks].filter(([pc, h]) => !BUILTIN_STUBS.includes(h[0]) && !AT_STOP_HOOKS.has(h[1]) && !ends?.has(pc) && !inHarness(pc)).map(([pc]) => pc)) : null;
  const callEnds = guard ? new Set([...(ends ?? []), ...guard]) : ends;
  sim.stats = null; sim.observer = null; lab.stubObserver = null; sim.debug = null;
  if (cap !== own) m.setInsnLimit(cap);
  const reports = lab.kernel?.native_report;
  if (atStop && lab.kernel) lab.kernel.native_report = false;
  let failure = null, result = null, thrown = null;
  try {
    if (spec.scratch) {                                // OsdLab.alloc's placement, its bytes kept first
      const up = (v) => Math.ceil(v / 16) * 16;
      let at = up(lab.data);
      if (at + spec.scratch > DATA_END) at = up(DATA);
      keepBytes(at, spec.scratch);
      base = lab.alloc(new Uint8Array(spec.scratch), 16);
      if (base !== at) throw new Error(`call: the data ring placed the scratch at ${hex8(base)}, not ${hex8(at)}`);
    }
    for (const w of spec.mem) {
      const a = val(w.at), b = w.word !== undefined ? le4(val(w.word)) : w.bytes;
      if (spec.restore) keepBytes(a, b.length);
      dbg.write(a, b);
    }
    const regs = Object.fromEntries(Object.entries(spec.regs).map(([k, v]) => [k, val(v)]));
    const stack = spec.stack.length ? new Uint8Array(4 * spec.stack.length) : null;
    spec.stack.forEach((v, i) => stack.set(le4(val(v)), 4 * i));
    // at a stop the firmware may stand in a section it runs with interrupts off (the kernel's lock) with a request
    // pending: psw 0, or the call would take it there and leave its handler's work behind. Between ticks the psw is
    // HLE.call_psw's: a call that wakes a task hands its PSW to it (H-TASKPSW).
    // under machine time the call's instructions move no lab time (H-LABWAIT, src/lab/kernel.mjs): a debugger's probe
    // stands outside the session's timeline, so the run after it is the run without it (its writes aside)
    const held = m.machineTime ? m.timeHold(true) : false;
    const callAt = spec.sp ? [CALLER, val(spec.sp)] : null, after = spec.mdr !== null ? { mdr: val(spec.mdr) } : null;
    try { result = lab.call(spec.entry?.notation ?? fn, { ...regs, ...(atStop ? { psw: 0 } : {}), insns: start }, stack, frame, limit, callEnds, callAt, after); } catch (e) {
      if (!(e instanceof LabError)) throw e;
      failure = e;
    } finally { if (m.machineTime) m.timeHold(held); }
    const now = m.getRegs(), steps = now[15] - start, pc = hex8(now[9]);
    const regsNow = () => regsHex(Object.fromEntries(REGS.slice(0, 15).map((k, i) => [k, now[i]])));     // insns aside
    out.steps = steps;
    const stubs = new Map();
    for (const name of lab.log.slice(n0)) stubs.set(name, (stubs.get(name) ?? 0) + 1);
    out.stubs = [...stubs];
    if (lab.kernel) {
      out.prints = lab.kernel.events.slice(ev0).filter((e) => e[0] === 'print').map((e) => e[2].trim());
      out.errlog = lab.kernel.errors.slice(err0).map(([c, , , caller]) => [hex8(c), caller]);
    }
    // at a stop the kernel's logs go back to where they were (AT_STOP_HOOKS): the step that stopped reads them
    if (atStop && lab.kernel) { lab.kernel.events.length = ev0; lab.kernel.errors.length = err0; }
    out.reads = spec.read.map((r) => ({ addr: hex8(val(r.at)), hex: toHex(dbg.read(val(r.at), r.len)) }));
    if (failure) {
      const st = m.lastStop(), detail = { pc, steps, stubs: out.stubs, reads: out.reads, stderr: m.stderrFrom(k0).lines };
      const at = `call ${hex8(fn)} (run-time ${hex8(target.runtime)})`;
      if (m.failed() !== null) {          // a host error the lab wrapped (S-STALERAM's UnloadedCode): the machine stopped
        const e = new Error(`${at}: ${failure.message}; the machine stopped on this host error, so the session cannot go on (nothing was put back; every later run or write fails with HostStopped)`);
        Object.defineProperty(e, 'name', { value: m.failed().name ?? 'HostError' });
        e.detail = { ...detail, restored: false };
        throw e;
      }
      if (st?.kind === 'limit') {          // the limit's fault 7 counts in insns, its instruction did not run
        detail.steps = limit;
        throw new CallLimit(`${at}: the budget of ${limit} instructions ran out at pc ${pc}`, { ...detail, end: 'budget', regs: regsNow() });
      }
      if (/^more than \d+ stub calls$/.test(failure.message)) throw new CallLimit(`${at}: more than ${limit} stub calls (the budget) by pc ${pc}`, { ...detail, end: 'budget', regs: regsNow() });
      if (st?.kind === 'fault' && now[14]) throw new CallFault(`${at}: fault ${now[14]} at pc ${pc}`, { ...detail, fault: now[14] });
      const e = new Error(`${at}: ${failure.message}`);
      Object.defineProperty(e, 'name', { value: failure.name });
      e.detail = detail;
      throw e;
    }
    if (guard?.has(result.pc >>> 0)) {
      const h = lab.hooks.get(result.pc >>> 0);
      throw new CallHooked(`call ${hex8(fn)} (run-time ${hex8(target.runtime)}): at a debug stop it reached the lab's hook ${h[1]} at ${hex8(disasm(result.pc >>> 0))}, which does not answer there (the stand-ins are in the middle of the tick): resume, then call between ticks`,
        { pc, steps, stubs: out.stubs, reads: out.reads, stderr: m.stderrFrom(k0).lines, hook: h[1] });
    }
    out.regs = regsHex(Object.fromEntries(Object.entries(result).filter(([k]) => k !== 'insns')));
    // the loop ends only at the trampoline's return (checked) or at a stop pc (unchecked)
    const i = (result.pc >>> 0) === ((CALLER + 7) >>> 0) ? -1 : spec.stops.findIndex((s) => s.runtime === result.pc >>> 0);
    out.end = i < 0 ? 'return' : 'stop';
    if (i >= 0) out.stop = { index: i, notation: hex8(spec.stops[i].notation), runtime: hex8(spec.stops[i].runtime) };
    out.scratch = base === null ? null : hex8(base);
    out.restored = spec.restore;
    out.stderr = m.stderrFrom(k0).lines;
    return out;
  } catch (e) { thrown = e; throw e; } finally {
    if (cap !== own && m.failed() === null) m.setInsnLimit(own);
    if (atStop && lab.kernel) lab.kernel.native_report = reports;
    if (m.cores) m.cores.interleave = keep.interleave;
    sim.stats = keep.stats; sim.observer = keep.observer; lab.stubObserver = keep.stub; sim.debug = keep.debug;
    // the ring goes back to where it was unless a stand-in allocated from it during the call (its block may be in use)
    if (base !== null && lab.data === base + spec.scratch) lab.data = keep.data;
    try {
      for (let i = undo.length - 1; i >= 0; i--) dbg.write(undo[i][0], undo[i][1]);
      if (ctx) m.setCpuContext(ctx);
      else {
        m.setRegs(saved);
        labRegs.forEach((v, i) => m.setReg(16 + i, v));
      }
      sim.break_at(keep.bps);
    } catch (e) { if (thrown === null) throw e; }    // a machine a host error stopped refuses them: that error is the answer
  }
}
