// CPU 1 natively (--cpu1 native, E143, off by default, with CPU 2 native; docs/hle-gaps/4.6.md 4.6.16): a further
// core of the machine (src/core/cores.mjs, the cores option's more: [..., 1]) run from CPU 1's entry through its kernel
// to its idle loop, then beside CPUs 0, 2 (and 3) for the session, as CPU 2's (src/lab/cpu2.mjs) and CPU 3's
// (src/lab/cpu3.mjs), and the CPU 1 tasks of CPU1_STARTS started on it as CPU 0's boot stages start them.
//   H-CPU1RELEASE  core 1 out of reset at its entry 0x50008b7c (the run-time address CPU 0's reset head writes to
//                  0x98d00140), PSW 0, every register 0 (A-CPU2RESET's rule), after H-CPU2RELEASE has written the
//                  release flag 0xa3258360 and the tick magic 0x97f00088; and the watchdog magic (0x97f006fc) =
//                  0x77777777, which BOOT_CPU1 waits for (0x5003b5c3(0) at 0x50008cde) and which CPU 0's stage 0
//                  writes (0x5003b542(1) at 0x50024042) after its four SYS_WDT starts, code the lab does not run
//   H-CPU1CACHE    the entry's write of 16 to its cache-control word 0x98100408 (0x50008b95), skipped: no caches
//   H-CPU1UART     the entry's UART mark "1" (0x50000426 called at 0x50008bb2) and BOOT_CPU1's "!" (called at
//                  0x50008c41), skipped: no UART
//   K-BOOTSYNC1    (core 1) the boot ring 0x50015a61 returns at once (CPU 1 waits on 2, kicks 0, waits on 0, kicks
//                  2: CPU 2 has passed its own part, K-BOOTSYNC2, and CPU 0's lab skips it, K-BOOTSYNC)
//   K-STARTBITS    (core 1) the kernel-start barrier 0x50012367 natively, with the bits of CPUs 0, 2 and 3 set before
//                  core 1 sets its own (0xd into (u16)0x97f00000, which core 1's kernel entry cleared)
//   K-CFLUSH1      the kernel's cache flush 0x5004e68a returns at once on core 1 (as K-CFLUSH3)
//   H-CPU1POLL     the idle command loop's head 0x5003883a, as H-CPU2POLL, on CPU 1's halt word 0x97f000fc
//   H-CPU1SEG8     the overlay loader's one CPU 1 step, segment 8's (USTART_L2's CREQ(1, 0x50024eda, 8) at
//                  0x5002480d; H-CPU2LOADER stands in for USTART_L2): CPU 1 has no loader task of its own (its 97
//                  static tasks name none, D). The step's constructors, the six of segment 8's table at run-time
//                  0x617d0310 (its hook 0x501e6124, D), are posted from CPU 0 to CPU 1 one by one with CREQ
//                  0x50036120 and run natively there by CPUCALL_CPU1, as the step's hook runs them; the step's region
//                  set-up of the block 0x99700000 (0x50039259, its read at 0x5003926e: X, the lab has no such device;
//                  S-BOOTSTAGE leaves the same set-up out on CPU 0), its highest-section word 0xa32df1fc and its stage
//                  bit (bit 7 of 0xa32df1f4, which S-BOOTSTAGE leaves clear) are not done
//   H-CPU1TASKS    the CPU 1 tasks of CPU1_STARTS started as CPU 0's boot stages start them (the module init the
//                  stage calls before each start, natively on CPU 0, then OlyTaSt from the lab task: cpu_conn kind 9
//                  to CPU 1's CPUCONN, whose proxy for CPU 0 starts it there); the stages' other steps between are
//                  not run
// Core 1's task starts are guarded (CPU1_TASKS; any other entry parks it), its cross-core calls recorded and run
// natively, its device accesses recorded by context, as core 2's and core 3's.
import { A } from '../fw/model.mjs';
import { runtime, disasm } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { NativeKernel } from './kernel.mjs';
import { Cpu2, CPU2_QUANTUM } from './cpu2.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { i32, i16 } from '../util/bytes.mjs';

const CORE = 1;
const D = (v) => runtime(A(v));
const CPU1_ENTRY = A(0x50008B7C);
export const KCB1 = A(0x600439A8);
// core 1's return trampoline: an offset of the lab's CALLER page no other harness code uses (0x400 display.mjs, 0x480
// irq.mjs, 0x600 and 0x640 cpu2.mjs, 0x6c0 cpu3.mjs, 0x700 sasicfile.mjs's 16 bytes)
const RETURN1 = A(0xA2100780);
const ISC_LOCK = A(0x97000000), STARTBITS = A(0x97F00000);
const WDT_MAGIC = A(0x97F006FC), MAGIC = 0x77777777;
const CMD_BLOCK = A(0x97F0009C), CMD_BLOCK_SIZE = 0x78, IDLE_LOOP = A(0x5003883A), HALT_WORD1 = A(0x97F000FC);
const K_CFLUSH = A(0x5004E68A);
const OLY_TA_ST = A(0x5002C546);
// CPU 0's CPUCONN proxy for a call from CPU 1 (cores spec 5.1: entries 0x5002cf2d/4d/6e/8f by source)
const CPU0_PROXY1 = A(0x5002CF4D);
// H-CPU1SEG8: segment 8's constructor table (run-time; its hook 0x501e6124 calls its 24 / 4 entries, D)
const SEG8_CTORS = A(0x617D0310), SEG8_COUNT = 6, CREQ = A(0x50036120), CREQ_FRAME = [0xF0, 0x38];   // USTART_L2's call at 0x5002480d
// H-CPU1TASKS: the CPU 1 tasks CPU 0's boot stages start (cores spec 3.7; the OlyTaSt sites of the id words, D), in the
// boot's order, [task id word, its start site, entry, name, the site of the module init the stage calls before it, or
// null]: SYS_WDT_CPU1 (stage 0, 0x50023fef), the DSP request service's three tasks (USTART2 0x501e917a..0x501e91b0;
// the driver 0x504266fa drives the engine at 0x9d000000 + ch << 23 on a request, docs/hle-gaps/4.6.md 4.6.14), the
// AF second stage's four (USTART3 0x501e9570..0x501e962d, after its AF module init 0x508bede6 at 0x501e9533, which
// sets the AF work buffers' bases 0xa33cf904.. (0x50953235) that FCS_IP_2NDCPU_SUB clears at its start), FACE_BEAUTY
// (USTART3's SDET stage, its init 0x50512a3c at 0x501e96c2) and the GPU's C3D_EXE and C3D_UPDATE (USTART5
// 0x501ea1d9, 0x501ea1f4)
export const CPU1_STARTS = [
  [A(0x60043400), A(0x50023FEF), A(0x5003CDBC), 'SYS_WDT_CPU1', null],
  [A(0x60043476), A(0x501E917A), A(0x504266FA), 'DSP0', null],
  [A(0x60043478), A(0x501E9195), A(0x504266FA), 'DSP1', null],
  [A(0x6004347A), A(0x501E91B0), A(0x504266FA), 'DSP2', null],
  [A(0x600433FA), A(0x501E9570), A(0x508F7603), 'FCS_IMG_2NDCPU_MAIN', A(0x501E9533)],
  [A(0x600433D4), A(0x501E95F7), A(0x50966BD2), 'FCS_IP_2', null],
  [A(0x600433D6), A(0x501E9612), A(0x50966AC4), 'FCS_IP_2NDCPU_SUB', null],
  [A(0x60043402), A(0x501E962D), A(0x50963B4E), 'FCS_IP_RANGING_SUB', null],
  [A(0x600433D2), A(0x501E96C9), A(0x50512A46), 'FACE_BEAUTY', A(0x501E96C2)],
  [A(0x600433C2), A(0x501EA1D9), A(0x5101AA1C), 'C3D_EXE', null],
  [A(0x600433C6), A(0x501EA1F4), A(0x5101DC13), 'C3D_UPDATE', null]];
// the task entries core 1 may start: its init task's starts (D 0x50008c36..0x50008cf5: act_tsk of the id words
// 0x60043404 / 06 and 0x600433d0), CPUCONN's proxy for a call from CPU 0, the tasks of CPU1_STARTS and the task
// C3D_EXE creates at its start (acre_tsk on CPU 1, entry 0x51787abd in segment 8, X)
export const CPU1_TASKS = new Map([[A(0x50008C36), 'BOOT_CPU1'], [A(0x5002CED4), 'CPUCONN1'], [A(0x500363EE), 'CPUCALL1'],
  [A(0x5002E2C1), 'CONTEST_CPU1'], [A(0x5002CF2D), 'CPUCONN proxy (CPU 0)'], [A(0x5003CDBC), 'SYS_WDT_CPU1'], [A(0x504266FA), 'DSP0..2'],
  [A(0x508F7603), 'FCS_IMG_2NDCPU_MAIN'], [A(0x50966BD2), 'FCS_IP_2'], [A(0x50966AC4), 'FCS_IP_2NDCPU_SUB'], [A(0x50963B4E), 'FCS_IP_RANGING_SUB'],
  [A(0x50512A46), 'FACE_BEAUTY'], [A(0x5101AA1C), 'C3D_EXE'], [A(0x51787ABD), 'C3D_EXE\'s task'], [A(0x5101DC13), 'C3D_UPDATE']]);
export const CPU1_STAND_INS = ['H-CPU1RELEASE', 'H-CPU1CACHE', 'H-CPU1UART', 'K-BOOTSYNC1', 'K-STARTBITS', 'K-CFLUSH1', 'H-CPU1POLL', 'H-CPU1SEG8', 'H-CPU1TASKS',
  'A-CPU2RESET', 'A-COREPAGE', 'A-COREID', 'A-INTERLEAVE', 'A-KICK', 'H-CPU2GATE'];
const BOOT_TURNS = 200, IDLE_TURNS = 2000, DEVICE_LOG = 64, TASK_DEVICES = 8;

export class Cpu1 {
  constructor(session) {
    this.s = session; this.lab = session.lab; this.m = session.lab.sim.m; this.cores = this.m.cores;
    if (!this.cores || !this.cores.others.includes(CORE)) throw new FirmwareError('--cpu1 native: the machine has no core 1 (createMachine cores more)');
    if (!session.cpu2) throw new FirmwareError('--cpu1 native: CPU 2 is not native (--cpu2 native): CPU 1\'s release and its link to CPU 0 follow CPU 2\'s');
    this.log = [];                   // [kind, detail]
    this.started = [];               // core 1's task starts [entry, name]
    this.posts = [];                 // core 1's cross-core calls (sys_callrequest, CREQ, cpu_conn)
    this.devices = [];               // core 1's first device accesses [R/W, address, value, size, region, pc]
    this.run_devices = new Map();    // and after its boot, by context: {n, first}
    this.run_locks = new Map();      // the kernel's ISC lock byte's accesses after its boot, by context: count
    this.flushes = [];               // K-CFLUSH1: the callers
    this.tasks_started = [];         // H-CPU1TASKS: [id, name]
    this.seg8 = [];                  // H-CPU1SEG8: the constructors run on core 1
    this.table = null;
    this.polled = 0;
    this.boot_result = null;
    this.idle_runs = 0;
  }
  note(kind, detail) { this.log.push([kind, detail]); }
  take_log() { const out = this.log; this.log = []; return out; }
  // finish the function core 1 stopped at as if it returned at once (its caller's CALL frame), with d0 = result
  finish(api, d0 = null) {
    const R = api.R, mdr = R[11] >>> 0, here = R[9] >>> 0, b = api.read(mdr - 7, 7), s = b.subarray(2);
    let frame = null;
    if (b[0] === 0xDD && ((mdr - 7 + i32(b, 1)) >>> 0) === here) frame = [b[5], b[6]];
    else if (s[0] === 0xCD && ((mdr - 5 + i16(s, 1)) >>> 0) === here) frame = [s[3], s[4]];
    if (frame === null) throw new FirmwareError(`cpu1: the stop at ${h8(disasm(here))} was not reached by CALL (mdr ${h8(mdr)})`);
    api.write(RETURN1, new Uint8Array([0xDF, ...frame]));
    if (d0 !== null) R[0] = d0 | 0;
    R[9] = RETURN1 | 0;
    return 'go';
  }
  current_task(api) {
    const tcb = api.u32(api.u32(KCB1 + 96));
    if (!tcb) return null;
    const b = api.read(tcb + 16, 2);
    return '0x' + (b[0] | b[1] << 8).toString(16);
  }
  stops() {
    const self = this, t = new Map();
    t.set(D(0x50008B95), ['H-CPU1CACHE', (api) => { self.note('skip', 'H-CPU1CACHE: (0x98100408) = 16'); api.R[9] += 4; return 'go'; }]);
    for (const site of [0x50008BB2, 0x50008C41]) {
      t.set(D(site), ['H-CPU1UART', (api) => { self.note('skip', `H-CPU1UART: "${String.fromCharCode(api.read(api.R[4] >>> 0, 1)[0])}"`); api.R[9] += 7; return 'go'; }]);
    }
    t.set(D(0x50015A61), ['K-BOOTSYNC1', (api) => { self.note('skip', 'K-BOOTSYNC1: 0x50015a61'); return self.finish(api); }]);
    t.set(D(0x50012367), ['K-STARTBITS', (api) => {
      const v = api.read(STARTBITS, 2), w = (v[0] | v[1] << 8) | 0xd;
      api.write(STARTBITS, new Uint8Array([w & 0xff, w >> 8]));
      self.note('stand-in', `K-STARTBITS: (u16)0x97f00000 0x${(v[0] | v[1] << 8).toString(16)} -> 0x${w.toString(16)}`);
      return 'step';
    }]);
    t.set(D(0x50017B86), ['kbreak', (api) => api.park(`core 1: kernel break(${api.R[0]}) from ${h8(disasm(api.R[11]))}`)]);
    t.set(D(0x5001258B), ['xcpu_wait', (api) => api.park(`core 1: inter-CPU handshake with CPU ${api.R[0]} from ${h8(disasm(api.R[11]))}`)]);
    const post = (name, fmt) => (api) => {
      self.posts.push({ path: name, ...fmt(api), caller: h8(disasm(api.R[11] >>> 0)), task: self.current_task(api), insns: api.insns(), lab_ns: self.lab.lab_time() });
      return 'step';
    };
    t.set(D(0x50035AFD), ['xcpu_post', post('sys_callrequest', ({ R }) => ({ target: R[0], fn: h8(disasm(R[4] >>> 0)), arg: h8(R[5]) }))]);
    t.set(D(0x50036120), ['xcpu_creq', post('CREQ', ({ R }) => ({ target: R[0], fn: h8(disasm(R[4] >>> 0)), arg: h8(R[5]) }))]);
    t.set(D(0x5002D679), ['xcpu_conn', post('cpu_conn', (api) => ({ object: '0x' + (api.R[0] & 0xffff).toString(16), kind: api.u32(api.R[4] >>> 0) }))]);
    t.set(runtime(K_CFLUSH), ['K-CFLUSH1', (api) => {
      const from = h8(disasm(api.R[11] >>> 0));
      if (self.flushes.length < 64) self.flushes.push([from, self.current_task(api)]);
      return self.finish(api);
    }]);
    t.set(D(0x50011825), ['task_start', (api) => {
      const entry = disasm(api.R[6] >>> 0), name = CPU1_TASKS.get(entry);
      self.started.push([h8(entry), name ?? null]);
      if (!name) return api.park(`core 1 would start task entry ${h8(entry)} (exinf 0x${(api.R[2] >>> 0).toString(16)}): not modelled`);
      self.note('start', name);
      return 'step';
    }]);
    return t;
  }
  // core 1's device accesses by context after its boot (cpu2.mjs boot's rule; the kernel's ISC lock apart)
  trace_run(dir, a, v, w, name, cpu, err) {
    const cores = this.cores;
    if (cores.cur !== CORE || cpu !== 0) return;
    const sim = this.lab.sim, nest = sim.read(sim.u32(KCB1 + 28), 1)[0];
    const tcb = nest ? 0 : sim.u32(sim.u32(KCB1 + 96));
    const key = nest ? 'interrupt' : tcb ? '0x' + (sim.read(tcb + 16, 2).reduce((x, y, k) => x | y << 8 * k, 0)).toString(16) : '0x0';
    if (a >>> 0 === ISC_LOCK && this.lock_pcs.includes(cores.regs(CORE)[9] >>> 0)) { this.run_locks.set(key, (this.run_locks.get(key) ?? 0) + 1); return; }
    let e = this.run_devices.get(key);
    if (!e) this.run_devices.set(key, e = { n: 0, first: [] });
    e.n += 1;
    if (e.first.length < TASK_DEVICES) e.first.push([dir ? 'W' : 'R', h8(a), h8(v), w, name, h8(disasm(cores.regs(CORE)[9])), err]);
  }
  // core 1 from its entry until it sleeps (BOOT_TURNS turns at most); core 2 is up (H-CPU2RELEASE wrote the words)
  boot() {
    const lab = this.lab, cores = this.cores, table = this.table = this.stops(), cpu2 = this.s.cpu2;
    lab.lt.allow.add(CPU0_PROXY1);
    if (lab.sim.u32(WDT_MAGIC) !== 0) throw new FirmwareError(`H-CPU1RELEASE: (${h8(WDT_MAGIC)}) = ${h8(lab.sim.u32(WDT_MAGIC))} before the release`);
    lab.sim.word(WDT_MAGIC, MAGIC);
    this.note('stand-in', `H-CPU1RELEASE: (${h8(WDT_MAGIC)}) = ${h8(MAGIC)}`);
    const hw = HALT_WORD1 - CMD_BLOCK, halted = (b) => (b[hw] | b[hw + 1] | b[hw + 2] | b[hw + 3]) !== 0;
    cores.start(runtime(CPU1_ENTRY), 0, { stops: [...table.keys()], halts: Cpu2.halts(),
      polls: [[runtime(IDLE_LOOP), CMD_BLOCK, CMD_BLOCK_SIZE, (b) => !halted(b) && (this.polled += 1, true)]] }, CORE);
    cores.onStops[CORE] = (pc, api) => {
      const e = table.get(pc);
      if (!e) return api.park(`core 1 stopped at ${h8(disasm(pc))} with no handler`);
      return e[1](api);
    };
    this.lock_pcs = [D(0x50017BCB), D(0x50017BD8)];
    const m = this.m, prev = cpu2.run_trace ?? null;
    m.setMmioTrace((dir, a, v, w, name, cpu, err) => {
      if (prev) prev(dir, a, v, w, name, cpu, err);
      if (cores.cur === CORE && cpu === 0 && this.devices.length < DEVICE_LOG) this.devices.push([dir ? 'W' : 'R', h8(a), h8(v), w, name, h8(disasm(cores.regs(CORE)[9])), err]);
    });
    let r = null, turns = 0;
    try {
      for (; turns < BOOT_TURNS; turns++) {
        r = cores.turn(CPU2_QUANTUM * 50, CORE);
        if (r.kind !== 'limit') break;
      }
    } finally { m.setMmioTrace(prev); }
    const st = cores.state(CORE);
    this.boot_result = { kind: r.kind, pc: h8(disasm(r.pc)), turns: turns + 1, insns: st.insns, polling: st.polling };
    if (st.parked) throw new FirmwareError(`--cpu1 native: core 1's boot stopped: ${st.parked}`);
    if (r.kind !== 'halt') throw new FirmwareError(`--cpu1 native: core 1 did not reach its idle loop in ${BOOT_TURNS} turns (at ${h8(disasm(r.pc))})`);
    this.note('boot', `idle at ${h8(disasm(r.pc))} after ${st.insns} instructions`);
    this.lab.lt.idle_steps.push(() => this.idle_step());
    // cpu2.run_trace is the hook the next core's (cpu3.mjs, when it boots after this one) chains, so it is ours now
    const run = (...x) => { if (prev) prev(...x); this.trace_run(...x); };
    cpu2.run_trace = run;
    m.setMmioTrace(run);
    this.segment8();
    this.start_tasks();
  }
  // H-CPU1SEG8: segment 8's constructors, each posted from CPU 0 with CREQ(1, fn, 8) as USTART_L2 posts the step, run
  // by CPUCALL_CPU1 in its task context
  segment8() {
    const lab = this.lab;
    for (let i = 0; i < SEG8_COUNT; i++) {
      const fn = lab.sim.u32(SEG8_CTORS + 4 * i);
      const r = lab.call(CREQ, { d0: CORE, a0: fn, a1: 8 }, null, CREQ_FRAME, 200000);
      if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-CPU1SEG8: CREQ(1, ${h8(disasm(fn))}, 8) = ${r.d0 | 0}`);
      this.s.settle(`H-CPU1SEG8 ${h8(disasm(fn))}`);
      const p = this.problem();
      if (p) throw new FirmwareError(`H-CPU1SEG8: segment 8's constructor ${h8(disasm(fn))}: ${p}`);
      this.seg8.push(h8(disasm(fn)));
    }
    this.note('stand-in', `H-CPU1SEG8: segment 8's ${SEG8_COUNT} constructors on CPU 1 (${this.seg8.join(', ')})`);
  }
  // H-CPU1TASKS: each task of CPU1_STARTS started as its CPU 0 boot stage starts it (cpu2.mjs start_task's rule)
  start_tasks() { for (const row of CPU1_STARTS) this.start_task(row); }
  start_task([word, site, entry, name, initSite = null]) {
    const lab = this.lab, k1 = new NativeKernel(lab, CORE);
    const b = lab.sim.read(word, 2), id = b[0] | b[1] << 8, s = lab.sim.read(runtime(site), 6);
    // the site: movhu (word),d0 (fc ac abs32), then exth d0 and the call of OlyTaSt (D)
    if (s[0] !== 0xFC || s[1] !== 0xAC || (s[2] | s[3] << 8 | s[4] << 16 | s[5] << 24) >>> 0 !== word >>> 0) {
      throw new FirmwareError(`H-CPU1TASKS: ${name}'s start site ${h8(site)} does not load the id word ${h8(word)}`);
    }
    if (id >> 12 !== CORE || k1.entry(id) !== entry || k1.state(id) !== 0x10) {
      throw new FirmwareError(`H-CPU1TASKS: ${name}'s task 0x${id.toString(16)} on CPU 1: entry ${h8(k1.entry(id) ?? 0)}, state 0x${k1.state(id).toString(16)}: not ${h8(entry)}, dormant`);
    }
    if (initSite !== null) {
      const c = lab.sim.read(runtime(initSite), 7);
      if (c[0] !== 0xDD) throw new FirmwareError(`H-CPU1TASKS: ${name}'s init site ${h8(initSite)} is not a call d32`);
      const init = disasm((runtime(initSite) + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0);
      lab.call(init, null, null, [c[5], c[6]], 200000);
      this.note('init', `H-CPU1TASKS: ${name}'s init ${h8(init)} (the call at ${h8(initSite)}) on CPU 0`);
    }
    const r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-CPU1TASKS: OlyTaSt(0x${id.toString(16)}) = ${r.d0 | 0}`);
    this.s.settle(`H-CPU1TASKS ${name}`);
    const p = this.problem();
    if (p) throw new FirmwareError(`H-CPU1TASKS: ${name} (0x${id.toString(16)}): ${p}`);
    if ((k1.state(id) & 0xF) !== 4) throw new FirmwareError(`H-CPU1TASKS: ${name} (0x${id.toString(16)}) is ${k1.state(id)} after its start, not waiting`);
    this.tasks_started.push([`0x${id.toString(16)}`, name]);
    this.note('start', `H-CPU1TASKS: ${name} 0x${id.toString(16)} through OlyTaSt from CPU 0`);
    return id;
  }
  // the idle step: at CPU 0's idle point core 1 runs while it is awake; 'again' when it ran
  idle_step() {
    const cores = this.cores;
    if (!cores.runnable(CORE)) return false;
    for (let k = 0; k < IDLE_TURNS; k++) {
      const r = cores.turn(CPU2_QUANTUM, CORE);
      if (r.kind === 'parked') throw new FirmwareError(`--cpu1 native: ${cores.state(CORE).parked}`);
      if (r.kind === 'halted') return k ? 'again' : false;
      if (!cores.runnable(CORE)) { this.idle_runs += 1; return 'again'; }
    }
    throw new FirmwareError(`--cpu1 native: core 1 ran ${IDLE_TURNS} turns at one idle point without sleeping (at ${h8(disasm(cores.state(CORE).pc))})`);
  }
  problem() {
    const st = this.cores.state(CORE);
    return st.parked ? `--cpu1 native: ${st.parked}` : null;
  }
  status() {
    const st = this.cores.state(CORE), e = this.lab.sim.m.devices.intc.secOf(CORE);
    return { ...st, pc: h8(disasm(st.pc)), boot: this.boot_result, started: this.started, posts: this.posts.length, idle_runs: this.idle_runs,
      presented: e.log.presented, accepted: e.log.accepted, polled: this.polled, seg8: this.seg8.length, tasks: this.tasks_started, flushes: this.flushes.length };
  }
}
