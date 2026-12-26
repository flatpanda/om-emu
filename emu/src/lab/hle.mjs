// High-level emulation harness (no PERF2 builtins: memset / memcpy are not folded on the host).
// Code addresses in this API use the disassembly base 0x50000000 + body offset; code runs at IMAGE_BASE + offset
// (src/fw/model.mjs; E143 0x60021020).
import { Simulator, REGS, SP, BASE } from './sim.mjs';
import { FirmwareError } from './errors.mjs';
import { show } from '../util/show.mjs';
import { hexDigits as fx } from '../util/hex.mjs';
import { A, refuseUnmapped, MODEL_INFO, IMAGE_BASE } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { BOARD } from '../fw/board.mjs';
import { PatchRanges, ModCode } from './patchaudit.mjs';
import { i32 as le32, i16 as le16s, cat } from '../util/bytes.mjs';

export const CALLER = A(0xA2100000), RETURN = A(0xA2100100), ISR_CALLER = A(0xA2100200), ISR_SP = A(0xA2180000);
export const DATA = A(0xA2201000), DATA_END = A(0xA2300000);
export const HEAP = A(0x62424700), HEAP_END = A(0x6268D380);
export const SAVED = { d2: 0x22222222, d3: 0x33333333, a2: 0xaaaa2222, a3: 0xaaaa3333 };
export const MEMCPY = A(0x3FFE18EA), MEMSET = A(0x3FFE19F6), MALLOC = A(0x50002FDC), FREE = A(0x5000300E);
export const CORE_INDEX = 0x8050;
// finish_calls_after's frame below the hooked function's return address: the 4-byte slot fn's `calls` writes, with
// room above it for what fn may store there (16 bytes; that fn needs no more than 12 is I)
const CALLS_AFTER_FRAME = 16;
export { FirmwareError, REGS, SP, BASE };

const bytes = (...xs) => { const b = new Uint8Array(xs.length); for (let k = 0; k < xs.length; k++) b[k] = xs[k]; return b; };
export const i32le = (v) => { const b = new Uint8Array(4); b[0] = v; b[1] = v >> 8; b[2] = v >> 16; b[3] = v >> 24; return b; };
// what leaves v in d0: `clr d0`, or `mov v,d0`
const moveD0 = (v) => (v === 0 ? bytes(0x00) : cat(bytes(0xfc, 0xcc), u32le(v)));
const u32le = i32le;
export { cat, bytes };

const FRAMES = new WeakMap();      // image -> Map(body offset of a CALL target -> Map("mask,size" -> [mask, size]))
// Index every CALL d32 (dd) and CALL d16 (cd) encoding in image by its target.
export function callFrames(image) {
  let index = FRAMES.get(image);
  if (index) return index;
  index = new Map();
  const n = image.length;
  const add = (target, mask, size) => {
    let s = index.get(target);
    if (!s) index.set(target, s = new Map());
    s.set(mask * 256 + size, [mask, size]);
  };
  for (let p = image.indexOf(0xdd); p >= 0; p = image.indexOf(0xdd, p + 1)) {
    if (p + 7 <= n) add((p + le32(image, p + 1)) >>> 0, image[p + 5], image[p + 6]);
  }
  for (let p = image.indexOf(0xcd); p >= 0; p = image.indexOf(0xcd, p + 1)) {
    if (p + 5 <= n) add((p + le16s(image, p + 1)) >>> 0, image[p + 3], image[p + 4]);
  }
  FRAMES.set(image, index);
  return index;
}
export function install_core_index(sim, cpu = 0) { sim.word(CORE_INDEX, cpu); }
export function runtime(address) { return (address - BASE + IMAGE_BASE) >>> 0; }
export function disasm(address) { return (address - IMAGE_BASE + BASE) >>> 0; }
export function where(address) { return `0x${fx(address >>> 0, 8)} (disasm 0x${fx(disasm(address), 8)})`; }
const sortedPairs = (m) => [...m.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

// Versioned Map for HLE.hooks so direct .set/.delete/.clear mutations invalidate the cached breakpoint list. _keys: the
// pcs put in or taken out since the list was made (_syncHooks), or null: too many, or not known.
const HOOK_CHANGES = 16;
export class HookMap extends Map {
  constructor(entries) { super(entries); this._ver = 0; this._keys = null; }
  _changed(k) { if (this._keys && this._keys.push(k) > HOOK_CHANGES) this._keys = null; }
  set(k, v) { this._ver++; if (!this.has(k)) this._changed(k); return super.set(k, v); }
  delete(k) { const ok = super.delete(k); if (ok) { this._ver++; this._changed(k); } return ok; }
  clear() { if (this.size) { this._ver++; this._keys = null; super.clear(); } }
}
// the sorted list with the pcs of keys in it or not, as the hooks have them now; the list itself where none changes
export function changedList(list, keys, hooks) {
  let out = list;
  for (const k of keys) {
    let lo = 0, hi = out.length;
    while (lo < hi) { const m = (lo + hi) >>> 1; if (out[m] < k) lo = m + 1; else hi = m; }
    const there = out[lo] === k, want = hooks.has(k);
    if (there === want) continue;
    if (out === list) out = list.slice();
    if (want) out.splice(lo, 0, k); else out.splice(lo, 1);
  }
  return out;
}

export class HLE {
  // env: { rom (the image, Uint8Array), createHash, clock?, beginSession? }. beginSession() returns the session's
  // { stats, attach(hle), close(hle, closeSim) }: the per-session hooks around HLE construction and close (Stats per
  // session, the tracer attached after init, devices read before close).
  constructor(env) {
    this.image = env.rom;
    this.env = env;
    this.session = env.beginSession ? env.beginSession(this) : null;     // the lab: a check tracer picks the format by its class
    this.sim = new Simulator({ ...env, stats: this.session ? this.session.stats : null }, this.constructor.INSN_LIMIT ?? null, this.constructor.KEEP_STDERR ?? false);
    this._hooks = new HookMap();
    this._hooksGen = 0;
    this._hooksVer = -1;
    this._hooksArr = [];
    this._loopCache = null;
    this.log = [];
    this.heap = HEAP;
    this.frames = new Map();
    this.stubObserver = null;          // capture's on_stub patch (tracer)
    this.asleep = null;                // CPU 0 stands in the camera's sleep (kernel.mjs Parked): no call of the lab's may run
    this.fault_report = null;          // _stopped's second text, or null (--cpu-faults report)
    // the debugger's exec probes (src/debug/debugger.mjs probes): (pc, name, regs) at a hook that answers in place of
    // the firmware (not a pass-through observer, whose single step meets the machine's probe), or null
    this.probeHook = null;
    this.coverage = env.machine?.coverage ?? null;     // the machine's coverage collector: every stand-in that fires
    // a patch overlay's changed bytes (env.patchRanges): a hook reached on them stops the run (src/lab/patchaudit.mjs)
    this.patch = env.patchRanges ? new PatchRanges(env.patchRanges, this.image) : null;
    // the RAM a modification loads its own code into (env.modCode, H-MODCODE), or null
    this.modCode = env.modCode?.length ? new ModCode(env.modCode) : null;
    // H-TASKPSW (src/lab/kernel.mjs LabTask.task_psw): the PSW a call or calls starts with, () -> PSW; 0 (IE off, IM 0)
    // until the lab task runs
    this.call_psw = () => 0;
    if (this.session) this.session.attach(this);
  }
  close() { if (this.session) this.session.close(this, () => this.sim.close()); else this.sim.close(); }
  // address in the disassembly notation (BASE + body offset): a runtime address of the image would be converted twice
  // and the hook would silently never fire, so one is refused (a plain Error: a caller bug, not a firmware outcome)
  // pass: a pass-through observer, whose stub only reads (registers, memory) and records, and then single-steps the
  // instruction at pc (sim.run([], true)), so the firmware's own bytes there run, patched or not: the hook rule
  // (src/lab/patchaudit.mjs) leaves it alone. A stub that finishes, skips, writes or seeds anything is not one
  hook(address, stub, name = null, pass = false) {
    refuseUnmapped(address, `hook ${name ?? stub.name}`);
    if (address >= IMAGE_BASE && address < IMAGE_BASE + this.image.length) throw new Error(`hook ${name ?? stub.name}: 0x${fx(address >>> 0, 8)} is a runtime address (hook() takes the disassembly notation; hook_rt a runtime address)`);
    this.hooks.set(runtime(address), [stub, name ?? stub.name, pass]);
  }
  // A hook keyed by a runtime address (a return address, a harness trampoline); a disassembly address is refused.
  hook_rt(address, stub, name, pass = false) {
    refuseUnmapped(address, `hook ${name}`);
    if (address >= BASE && address < BASE + this.image.length) throw new Error(`hook ${name}: 0x${fx(address >>> 0, 8)} is a disassembly address (hook() converts it)`);
    this.hooks.set(address, [stub, name, pass]);
  }
  // Layer a stub over the hook at address (disassembly notation): make(previous stub) gives the new one, named name or
  // the previous name. A missing hook is a port bug (the layer below did not install it). Returns the previous entry.
  // The layered hook is no pass-through, whatever the previous one was: a stand-in may sit in the layer.
  wrap(address, make, name = null) {
    const prev = this.hooks.get(runtime(address));
    if (!prev) throw new Error(`wrap ${name ?? ''}: no hook at 0x${fx(address >>> 0, 8)} to wrap`);
    this.hook(address, make(prev[0]), name ?? prev[1]);
    return prev;
  }
  frame(fn) {
    if (this.frames.has(fn)) return this.frames.get(fn);
    const at = (fn - BASE) >>> 0, found = ruleOf(this.image, `callFrames ${at}`, () => callFrames(this.image).get(at) ?? new Map());
    if (found.size !== 1) throw new FirmwareError(`0x${fx(fn >>> 0, 8)}: call-site frames ${show(sortedPairs(found))}; pass frame=`);
    const f = [...found.values()][0];
    this.frames.set(fn, f);
    return f;
  }
  // The scan frame() used before the index: one pass over the image per function (check_perf P7 compares them).
  _scan_frame(fn) {
    const target = (fn - BASE) >>> 0, image = this.image, n = image.length, found = new Map();
    for (let p = image.indexOf(0xdd); p >= 0; p = image.indexOf(0xdd, p + 1)) {
      if (p + 7 <= n && ((p + le32(image, p + 1)) >>> 0) === target) found.set(image[p + 5] * 256 + image[p + 6], [image[p + 5], image[p + 6]]);
    }
    for (let p = image.indexOf(0xcd); p >= 0; p = image.indexOf(0xcd, p + 1)) {
      if (p + 5 <= n && ((p + le16s(image, p + 1)) >>> 0) === target) found.set(image[p + 3] * 256 + image[p + 4], [image[p + 3], image[p + 4]]);
    }
    if (found.size !== 1) throw new FirmwareError(`0x${fx(fn >>> 0, 8)}: call-site frames ${show(sortedPairs(found))}; pass frame=`);
    return [...found.values()][0];
  }
  finish(regs, results = {}) {
    const ra = regs.mdr, here = regs.pc;
    const call = this.sim.read(ra - 7, 7);                // a call d32, or a call d16 in its last five
    if (!(call[0] === 0xDD && ((ra - 7 + le32(call, 1)) >>> 0) === here) && !(call[2] === 0xCD && ((ra - 5 + le16s(call, 3)) >>> 0) === here)) {
      throw new FirmwareError(`stub at ${where(here)} not reached by CALL (mdr ${where(ra)})`);
    }
    this.sim.write(RETURN, bytes(0xDF, call[5], call[6]));
    const r = { ...regs, pc: RETURN, fault: 0 };
    for (const name in results) r[name] = results[name] >>> 0;
    this.sim.set_registers(r);
  }
  // From a hook on a CALL instruction: go on after it without running the callee (its registers stay as they are)
  skip_call(regs) {
    const here = regs.pc, op = this.sim.read(here, 1)[0];
    if (op !== 0xCD && op !== 0xDD) throw new FirmwareError(`skip at ${where(here)}: not a CALL`);
    this.sim.set_registers({ ...regs, pc: (here + (op === 0xDD ? 7 : 5)) >>> 0, fault: 0 });
  }
  // From a hook inside the function the lab's call() entered with the frame [mask, size], its stack as that call left
  // it: return to the lab from here, as the function's own `ret [regs],size` would (the registers it saved restored)
  return_here(regs, [mask, size]) {
    this.sim.write(RETURN, bytes(0xDF, mask, size));
    this.sim.set_registers({ ...regs, pc: RETURN, fault: 0 });
  }
  // finish() that first calls fn (disassembly notation) natively with the registers args ({d0: result} or {a0:
  // argument}) through `calls`, as a task calls a completion callback, then returns result in d0 from the hooked function
  // frame: null, or [register mask, frame size] of a function the firmware reaches by CALL, whose entry builds no frame
  // of its own (frame(fn) reads it from the call sites): it is then called with a CALL of that frame
  finish_after(regs, fn, args, frame = null, result = 0) {
    const ra = regs.mdr, here = regs.pc;
    const longCall = this.sim.read(ra - 7, 7), shortCall = longCall.subarray(2);
    let mask, size;
    if (longCall[0] === 0xDD && ((ra - 7 + le32(longCall, 1)) >>> 0) === here) { mask = longCall[5]; size = longCall[6]; }
    else if (shortCall[0] === 0xCD && ((ra - 5 + le16s(shortCall, 1)) >>> 0) === here) { mask = shortCall[3]; size = shortCall[4]; }
    else throw new FirmwareError(`stub at ${where(here)} not reached by CALL (mdr ${where(ra)})`);
    refuseUnmapped(fn, 'finish_after');
    const call = frame ? cat(bytes(0xdd), u32le(runtime(fn) - RETURN), bytes(...frame)) : cat(bytes(0xfc, 0xff), u32le(runtime(fn) - RETURN));
    this.sim.write(RETURN, cat(call, moveD0(result), bytes(0xDF, mask, size)));
    const r = { ...regs, pc: RETURN, fault: 0 };
    for (const [name, value] of Object.entries(args)) r[name] = value >>> 0;
    this.sim.set_registers(r);
  }
  finish_calls(regs, results = {}) {
    this._reached_by_calls(regs);
    this.sim.write(RETURN, bytes(0xf0, 0xfc));
    const r = { ...regs, pc: RETURN, fault: 0 };
    for (const [name, value] of Object.entries(results)) r[name] = value >>> 0;
    this.sim.set_registers(r);
  }
  // finish_after() for a function reached by `calls`: fn(args) through `calls` from a frame of CALLS_AFTER_FRAME bytes
  // below the return address the hooked function's `calls` left at (sp), which fn's own `calls` would overwrite, then
  // result in d0 and `rets` to that address
  finish_calls_after(regs, fn, args, result = 0) {
    this._reached_by_calls(regs);
    refuseUnmapped(fn, 'finish_calls_after');
    this.sim.write(RETURN, cat(bytes(0xfc, 0xff), u32le(runtime(fn) - RETURN), bytes(0xf8, 0xfe, CALLS_AFTER_FRAME), moveD0(result), bytes(0xf0, 0xfc)));
    const r = { ...regs, pc: RETURN, fault: 0, sp: (regs.sp - CALLS_AFTER_FRAME) >>> 0 };
    for (const [name, value] of Object.entries(args)) r[name] = value >>> 0;
    this.sim.set_registers(r);
  }
  _reached_by_calls(regs) {
    const ra = regs.mdr, here = regs.pc;
    const top = this.sim.u32(regs.sp);
    if (top !== ra) {
      throw new FirmwareError(`stub at ${where(here)}: mem32[sp] 0x${fx(this.sim.u32(regs.sp), 8)} != mdr 0x${fx(ra, 8)}: not reached by CALLS`);
    }
    const before = this.sim.read(ra - 6, 6);
    if (!((before[4] === 0xF0 && before[5] >= 0xF0 && before[5] <= 0xF3) || (before[2] === 0xfa && before[3] === 0xff)
          || (before[0] === 0xfc && before[1] === 0xff))) {
      let h = ''; for (const b of before) h += b.toString(16).padStart(2, '0');
      throw new FirmwareError(`stub at ${where(here)} not reached by CALLS (mdr ${where(ra)}, bytes before ${h})`);
    }
  }
  // ends: null, or a Set of run-time pcs at which the call also ends, before the instruction there runs (before a
  // hook there answers): it returns the registers at that pc, unchecked (src/debug/call.mjs's mid-function calls)
  // at: [trampoline, sp] in place of CALLER and SP, for a call made while another lab call runs on those (a nested
  // display run's free slot, display.mjs TASK_CALLERS / TASK_STACKS)
  // entry: null, or registers ({mdr}) set after the trampoline's CALL ran, at fn's first instruction
  // (src/debug/call.mjs's given mdr: the CALL itself writes the return address there)
  call(fn, regs = null, stack = null, frame = null, limit = 5000, ends = null, at = null, entry = null) {
    if (this.asleep != null && at === null) throw new FirmwareError(`the lab's call of 0x${fx(fn, 8)}: CPU 0 sleeps (H-SUSPEND)`);
    refuseUnmapped(fn, 'call');
    const [mask, size] = frame ?? this.frame(fn);
    const [caller, sp] = at ?? [CALLER, SP];
    this.sim.write(caller, cat(bytes(0xdd), u32le(runtime(fn) - caller), bytes(mask, size, 0xff)));
    if (stack && stack.length) this.sim.write(sp + 4, stack);
    this.sim.reset({ pc: caller, sp, psw: this.call_psw(), ...SAVED, ...(regs ?? {}) });
    if (entry !== null) {
      // the CALL alone (a continue from fn's entry then stops at once at a hook or an end there, as without the step)
      const r = this.sim.run([], true);
      if (r.fault) throw this._stopped(r);
      const e = { ...r };
      for (const [name, value] of Object.entries(entry)) e[name] = value >>> 0;
      this.sim.set_registers(e);
    }
    return this._loop(caller + 7, sp, limit, regs, ends);
  }
  // the lab task's last call, stopped in the middle by Parked (kernel.mjs), goes on at the registers set since
  call_on(limit) { return this._loop(CALLER + 7, SP, limit); }
  calls(fn, regs = null, sp = SP, trampoline = CALLER, limit = 5000) {
    if (this.asleep != null) throw new FirmwareError(`the lab's call of 0x${fx(fn, 8)}: CPU 0 sleeps (H-SUSPEND)`);
    refuseUnmapped(fn, 'calls');
    this.sim.write(trampoline, cat(bytes(0xfc, 0xff), u32le(runtime(fn) - trampoline), bytes(0xff)));
    this.sim.reset({ pc: trampoline, sp, psw: this.call_psw(), ...SAVED, ...(regs ?? {}) });
    return this._loop(trampoline + 6, sp, limit, regs);
  }
  // regs: the registers the call started with; a callee-saved one (SAVED's) given there must come back as given
  _loop(done, sp, limit, regs = null, ends = null) {
    this.call_depth = (this.call_depth ?? 0) + 1;
    try { return this._loop1(done, sp, limit, regs, ends); } finally { this.call_depth -= 1; }
  }
  get hooks() { return this._hooks; }
  set hooks(m) {
    this._hooks = m instanceof HookMap ? m : new HookMap(m);
    this._hooks._keys = null;                        // the list is the last map's
    this._hooksGen += 1;
    this._hooksVer = -1;
    this._loopCache = null;
    if (this.sim) this.sim._bpRef = null;
  }
  _syncHooks() {
    const isHM = this._hooks instanceof HookMap;
    const ver = isHM ? this._hooksGen * 4294967296 + this._hooks._ver : -1;
    if (isHM && ver === this._hooksVer) return ver;
    this._hooksVer = ver;
    this._hooksArr = isHM && this._hooks._keys !== null ? changedList(this._hooksArr, this._hooks._keys, this._hooks) : [...this._hooks.keys()].sort((a, b) => a - b);
    if (isHM) this._hooks._keys = [];
    return ver;
  }
  _loop1(done, sp, limit, regs = null, ends = null) {
    let used = 0;
    let localVer = -1, stops = null;
    while (used < limit) {
      const isHM = this._hooks instanceof HookMap;
      const ver = isHM ? this._hooksGen * 4294967296 + this._hooks._ver : -1;
      if (!isHM || ver !== localVer) {
        if (isHM && ends === null && this._loopCache !== null && this._loopCache.ver === ver && this._loopCache.done === done) {
          stops = this._loopCache.stops;
          localVer = ver;
        } else {
          const synced = this._syncHooks();
          localVer = synced;
          if (ends === null) {
            // the same list where only a stub changed, so that the machine's breakpoints stay (sim.run)
            const c = this._loopCache;
            if (c !== null && c.arr === this._hooksArr && c.done === done) stops = c.stops;
            else stops = this._hooks.has(done) ? this._hooksArr : this._hooksArr.concat(done);
          } else {
            const s = new Set(this._hooksArr);
            s.add(done);
            for (const pc of ends) s.add(pc);
            stops = [...s].sort((a, b) => a - b);
          }
          if (isHM && ends === null) this._loopCache = { ver: synced, done, stops, arr: this._hooksArr };
        }
      }
      let result = this.sim.run(stops, false, null, true);
      const pc = result.pc;
      if (pc === done && !result.fault) {
        if (result.sp !== sp || result.d2 !== (regs?.d2 ?? SAVED.d2) >>> 0 || result.d3 !== (regs?.d3 ?? SAVED.d3) >>> 0
          || result.a2 !== (regs?.a2 ?? SAVED.a2) >>> 0 || result.a3 !== (regs?.a3 ?? SAVED.a3) >>> 0) {
          throw new FirmwareError(`bad return state: ${show(result)}`);
        }
        return result;
      }
      if (ends !== null && ends.has(pc) && !result.fault) return result;
      const hook = this.hooks.get(pc);
      if (hook && !result.fault) {
        const [stub, name, pass] = hook;
        // a live debug breakpoint at the hooked pc (src/debug/live.mjs through sim.debug): held here, where the
        // harness's continue ends anyway, before the hook answers, so the stop adds no visit of the run loop; the
        // registers the debugger left are the hook's, and a pc it moved elsewhere goes on from there without the hook
        const d = this.sim.debug;
        if (d !== null && d.pcs.has(pc)) {
          d.stopped({ kind: 'break', pc, during: 'continue', hook: name });
          const now = this.sim.m.getRegs();                // the machine's own, no packet the session's Stats count
          result = Object.fromEntries(REGS.map((k, i) => [k, now[i] >>> 0]));
          if (result.pc !== pc) continue;
        }
        if (this.patch !== null) this.patch.refuseHook(pc, name, pass);
        if (this.probeHook !== null && !pass) this.probeHook(pc, name, result);
        // (the GUI's own wait for an awaited event is bounded by lab time, not by these: src/lab/nav.mjs deferring)
        if (this.await_since == null || !this.deferring()) used += 1;
        if (this.coverage !== null) this.coverage.stub(pc, name);
        this.on_stub(name);
        stub(this, result);
        continue;
      }
      throw this._stopped(result);
    }
    throw new FirmwareError(`more than ${limit} stub calls`);
  }
  // The error of a stop the harness did not ask for. fault_report (null, the default; menu.mjs, --cpu-faults report):
  // what the firmware itself would print for the trap (nmi.mjs), added after the lab's own text
  _stopped(r) {
    const text = `stopped at ${where(r.pc)} fault=${r.fault}: ${this.stderr_tail()}`;
    return new FirmwareError(r.fault && this.fault_report ? `${text}\n${this.fault_report(r)}` : text);
  }
  on_stub(name) {
    if (this.stubObserver) this.stubObserver(name);
    this.log.push(name);
  }
  stderr_tail(size = 600) { return this.sim.stderrTail(size); }
  install_base_stubs() {
    this.hook(MEMSET, memset, 'memset');
    this.hook(MEMCPY, memcpy, 'memcpy');
    this.hook(MALLOC, malloc, 'malloc');
    this.hook(FREE, free, 'free');
    if (MODEL_INFO.flash_core_id) this.hook(MODEL_INFO.flash_core_id, core_id, 'core-id');
  }
}
HLE.INSN_LIMIT = null;

export function memset(hle, r) {
  hle.sim.write(r.a0, new Uint8Array(r.d1).fill(r.d0 & 0xff));
  hle.finish(r, { a0: r.a0 });
}
export function memcpy(hle, r) {
  const data = new Uint8Array(r.d0);
  for (let o = 0; o < r.d0; o += 1024) data.set(hle.sim.read(r.a1 + o, Math.min(1024, r.d0 - o)), o);
  hle.sim.write(r.a0, data);
  hle.finish(r, { a0: r.a0 });
}
export function malloc(hle, r) {
  const address = hle.heap;
  hle.heap += Math.floor((r.d0 + 15) / 16) * 16;
  if (hle.heap > HEAP_END) throw new FirmwareError('HLE heap exhausted');
  hle.finish(r, { a0: address });
}
export function free(hle, r) { hle.finish(r); }
// the flash library's get-core-id of a later model: the core index the SRAM word holds (install_core_index)
function core_id(hle, r) { hle.finish(r, { d0: hle.sim.u32(BOARD.core_byte) }); }
export const BUILTIN_STUBS = [memset, memcpy];

