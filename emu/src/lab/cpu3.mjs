// CPU 3 natively (--cpu3 auto, the default: native on E143 since 2026-12-02 and on E146 and E147 since 2026-12-05, with
// CPU 2 native; docs/hle-gaps/4.6.md 4.6.13, 4.6.15): the machine's
// third core (src/core/cores.mjs, the cores option's more: [3]) run from CPU 3's entry through its kernel to its idle
// loop, then beside CPUs 0 and 2 for the session, as CPU 2's (src/lab/cpu2.mjs), and DISP_FRAME on it as a task
// instead of S-DISPFRAME's single call sites (src/lab/camapp.mjs dispframe_native).
//   H-CPU3RELEASE  core 3 out of reset at its entry 0x5000928d (the run-time address CPU 0's reset head writes to
//                  0x98d00148), PSW 0, every register 0 (A-CPU2RESET's rule), after H-CPU2RELEASE has written the two
//                  words it waits for too (the release flag 0xa3258360 and the tick magic 0x97f00088)
//   H-CPU3CACHE    the entry's write of 16 to its cache-control word 0x98101008 (0x500092a6), skipped: no caches
//   K-BOOTSYNC3    (core 3) the boot ring 0x50015a61 returns at once (CPU 3 kicks 2, then waits on 2: CPU 2 has
//                  passed its own part, K-BOOTSYNC2)
//   K-STARTBITS    (core 3) the kernel-start barrier 0x50012367 natively, with the bits of CPUs 0, 1 and 2 set before
//                  core 3 sets its own (0x7 into (u16)0x97f00000, which core 3's kernel entry cleared)
//   H-CPU3JOBS     BOOT_CPU3's three boot jobs skipped at their calls: AJ's flash read 0x400a0000 -> 0xa34fd280
//                  (0x50009404 -> 0x500022c2, the flash DMA the lab does not model, H-CPU2LOADER), MLS 0x5003e0a1
//                  (0x5000941f: the settings mirrors' boot load, S-NVRAM's) and pis 0x50040aeb (0x5000943c: the
//                  registry bootstrap, which the lab runs on CPU 0, menu.mjs); the magic 0x97f00090 after them is
//                  written natively
//   H-CPU3LOADER   USTART_L3 (0x300e, BOOT_CPU3's start) returns from its entry 0x5002440b at once: it waits on the
//                  boot chain's byte flags 0xa32df1ba, 1ad, 1bb and 1bd (2 ticks a poll) between its steps
//                  0x50040d4d, 0x5012a799, 0x50156352(1, 2, 4) and 0x50002dd8, which the lab does not run on CPU 0
//                  either (D 0x5002440b..0x5002456f)
//   K-CFLUSH3      the kernel's cache flush 0x5004e68a returns at once on core 3 (its cache-control store for core 3
//                  is a bus window the lab does not have; the lab has no caches, as K-CFLUSH on CPU 0)
//   H-CPU3POLL     the idle command loop's head 0x5003883a, as H-CPU2POLL, on CPU 3's halt word 0x97f00104
//   H-CPU3TASKS    DISP_FRAME (0x300d) started as USTART5 starts it (its init 0x5100d04a natively on CPU 0, called at
//                  0x501ea067, then OlyTaSt(id) from the lab task, at 0x501ea06e: cpu_conn kind 9 to CPU 3's CPUCONN,
//                  whose proxy starts it there), at the camera application's start where S-DISPFRAME started it;
//                  CPU 0's CPUCONN proxy for a call from CPU 3 (0x5002cf8f) allowed
// Core 3's task starts are guarded (CPU3_TASKS; any other entry parks it), its cross-core calls recorded and run
// natively, its device accesses recorded by context, as core 2's. The posts to ring [3][0] (DISP_FRAME's remote call
// 0x5002587a, which sets its flag) go to core 3's IRQ 324 natively: S-CPU3 and S-DISPFRAME are not used.
//   H-CPU3MDET     MDET's six tasks (MDET_STARTS) started through the boot stage's OlyTaSt sites at MDET's first
//                  request (mdet.mjs install_native, which adds its own stops here: add_stops); MDET then runs on
//                  core 3 natively and S-MDETDL is not used
//   H-CPU3FACE, S-FACEDICT  FACE_FD and FACE_MAIN at the end of core 3's bring-up (face.mjs, where the block has them)
// Core 3's error logs (the logger 0x50047313) are recorded by a stop (errlogs) and run natively.
import { A } from '../fw/model.mjs';
import { runtime, disasm } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { NativeKernel } from './kernel.mjs';
import { Cpu2, CPU2_QUANTUM, cpu0_serve } from './cpu2.mjs';
import { FaceLab } from './face.mjs';
import { coreResetWatch } from './verdicts.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { i32, i16, unpack } from '../util/bytes.mjs';

const CORE = 3;
const D = (v) => runtime(A(v));
const CPU3_ENTRY = A(0x5000928D);
export const KCB3 = A(0x60043CC0);
// core 3's return trampoline: an offset of the lab's CALLER page no other harness code uses (0x400 display.mjs, 0x480
// irq.mjs, 0x600 and 0x640 cpu2.mjs)
const RETURN3 = A(0xA21006C0);
const ISC_LOCK = A(0x97000000), STARTBITS = A(0x97F00000);
const CMD_BLOCK = A(0x97F0009C), CMD_BLOCK_SIZE = 0x78, IDLE_LOOP = A(0x5003883A), HALT_WORD3 = A(0x97F00104);
// the task entries core 3 may start: its init task's starts (D: 0x50009347..0x50009482: act_tsk of the id words
// 0x600436c0 / c2 / a6, OlyTaSt of 0x600436be), CPUCONN's proxy for a call from CPU 0 (cores spec 5.1) and DISP_FRAME
export const CPU3_TASKS = new Map([[A(0x50009347), 'BOOT_CPU3'], [A(0x5002CED4), 'CPUCONN3'], [A(0x50036524), 'CPUCALL3'],
  [A(0x5002E2D5), 'CONTEST_CPU3'], [A(0x5002440B), 'USTART_L3'], [A(0x5002CF2D), 'CPUCONN proxy (CPU 0)'], [A(0x5100D05A), 'DISP_FRAME'],
  // H-CPU3MDET: MDET's six tasks, which the boot stage starts with OlyTaSt (MDET_STARTS)
  [A(0x5080BAE8), 'MDET_DL_REQ'], [A(0x5080C8A1), 'MDET_DL_LDL'], [A(0x50800B03), 'MDET_CALC_MAIN_CPU3'], [A(0x50800FE2), 'MDET_E_SEND_CPU3'],
  [A(0x50842033), 'MDET_PDT_CPU3'], [A(0x50848822), 'MDET_TRC_CPU3']]);
export const USTART_L3 = A(0x5002440B);
// H-CPU3JOBS: [call site, its length, the job]
const JOBS = [[A(0x50009404), 5, 'AJ flash read 0x400a0000 -> 0xa34fd280 (0x500022c2)'], [A(0x5000941F), 7, 'MLS 0x5003e0a1'],
  [A(0x5000943C), 7, 'pis 0x50040aeb']];
const K_CFLUSH = A(0x5004E68A);
// CPU 0's CPUCONN proxy for a call from CPU 3 (cores spec 5.1: entries 0x5002cf2d/4d/6e/8f by source)
const CPU0_PROXY3 = A(0x5002CF8F);
const OLY_TA_ST = A(0x5002C546);
// S-DISPQ3: CPU 0's CPUCONN proxy's tsnd_dtq for a cpu_conn kind 1 (0x5002d507..0x5002d516: queue, message, size,
// timeout from the call record), its return, and tsnd_dtq
const PROXY_TSND_RETURN = A(0x5002D51D), TSND_DTQ = A(0x50016578);
// DISP_FRAME's loop after its flag wait returns (0x5100d0a5, d0 the bits)
const DF_WOKEN = A(0x5100D0A5);
// H-CPU3TASKS: [task id word, its start site, entry, name, the site of the module init the stage calls before it]
export const DISP_FRAME_START = [A(0x600436BC), A(0x501EA06E), A(0x5100D05A), 'DISP_FRAME', A(0x501EA067)];
// H-CPU3MDET: MDET's tasks as the boot stage starts them after its MDET inits (0x501e9719..0x501e972e, H-MDETINIT's
// on CPU 0), in its order, each `movhu (word),d0; exth d0; call OlyTaSt` (D 0x501e9750..0x501e97e2; the log marks
// 0x5002cdb7 between are not run): [task id word, its start site, entry, name]
export const MDET_STARTS = [
  [A(0x600436AA), A(0x501E9750), A(0x5080BAE8), 'MDET_DL_REQ'],
  [A(0x600436AC), A(0x501E976B), A(0x5080C8A1), 'MDET_DL_LDL'],
  [A(0x600436AE), A(0x501E9786), A(0x50800B03), 'MDET_CALC_MAIN_CPU3'],
  [A(0x600436B0), A(0x501E97A1), A(0x50800FE2), 'MDET_E_SEND_CPU3'],
  [A(0x600436B6), A(0x501E97BC), A(0x50842033), 'MDET_PDT_CPU3'],
  [A(0x600436B8), A(0x501E97D7), A(0x50848822), 'MDET_TRC_CPU3']];
export const CPU3_STAND_INS = ['H-CPU3RELEASE', 'H-CPU3CACHE', 'K-BOOTSYNC3', 'K-STARTBITS', 'H-CPU3JOBS', 'H-CPU3LOADER',
  'K-CFLUSH3', 'H-CPU3POLL', 'H-CPU3TASKS', 'H-DFCOLOURS', 'S-DISPQ3', 'A-CPU2RESET', 'A-COREPAGE', 'A-COREID', 'A-INTERLEAVE', 'A-KICK', 'H-CPU2GATE'];
// IDLE_TURNS: DISP_FRAME's erase of its plane runs some million instructions at one idle point (X)
const BOOT_TURNS = 200, IDLE_TURNS = 20000, DEVICE_LOG = 64, TASK_DEVICES = 8;

export class Cpu3 {
  constructor(session) {
    this.s = session; this.lab = session.lab; this.m = session.lab.sim.m; this.cores = this.m.cores;
    if (!this.cores || !this.cores.others.includes(CORE)) throw new FirmwareError('--cpu3 native: the machine has no core 3 (createMachine cores more)');
    if (!session.cpu2) throw new FirmwareError('--cpu3 native: CPU 2 is not native (--cpu2 native): CPU 3\'s boot and its link to CPU 0 follow CPU 2\'s');
    this.log = [];                   // [kind, detail]
    this.started = [];               // core 3's task starts [entry, name]
    this.posts = [];                 // core 3's cross-core calls (sys_callrequest, CREQ, cpu_conn), the last ones (PlaySession.trim)
    this.posts_n = 0;                // the posts, all of them
    this.devices = [];               // core 3's first device accesses [R/W, address, value, size, region, pc]
    this.run_devices = new Map();    // and after its boot, by context: {n, first}
    this.run_locks = new Map();      // the kernel's ISC lock byte's accesses after its boot, by context: count
    this.flushes = [];               // K-CFLUSH3: the callers
    this.tasks_started = [];         // H-CPU3TASKS: [id, name]
    this.table = null;
    this.on_demand = new Map();      // the tasks another module's code starts here, allowed beside the table's: entry -> name (wifimgr.mjs)
    this.polled = 0;
    this.boot_result = null;
    this.idle_runs = 0;
    this.df_tid = null;              // DISP_FRAME's id once started
    this.df_turns = [];              // DISP_FRAME's turns: [the flag bits its wait returned, lab ns], the last ones
    this.df_turns_n = 0;             // and all of them
    this.display_msgs = [];          // S-DISPQ3: core 3's DISPLAY messages {cmd, reply queue, kept, lab_ns}, the last ones
    this.display_msgs_n = 0;         // and all of them
    this.face = null;                // H-CPU3FACE (face.mjs), at the end of the boot
    this.errlogs = [];               // the error logs core 3's code makes (the logger 0x50047313, run natively): [code, caller, task]
  }
  note(kind, detail) { this.log.push([kind, detail]); }
  take_log() { const out = this.log; this.log = []; return out; }
  // finish the function core 3 stopped at as if it returned at once (its caller's CALL frame), with d0 = result
  finish(api, d0 = null) {
    const R = api.R, mdr = R[11] >>> 0, here = R[9] >>> 0, b = api.read(mdr - 7, 7), s = b.subarray(2);
    let frame = null;
    if (b[0] === 0xDD && ((mdr - 7 + i32(b, 1)) >>> 0) === here) frame = [b[5], b[6]];
    else if (s[0] === 0xCD && ((mdr - 5 + i16(s, 1)) >>> 0) === here) frame = [s[3], s[4]];
    if (frame === null) throw new FirmwareError(`cpu3: the stop at ${h8(disasm(here))} was not reached by CALL (mdr ${h8(mdr)})`);
    api.write(RETURN3, new Uint8Array([0xDF, ...frame]));
    if (d0 !== null) R[0] = d0 | 0;
    R[9] = RETURN3 | 0;
    return 'go';
  }
  current_task(api) {
    const tcb = api.u32(api.u32(KCB3 + 96));
    if (!tcb) return null;
    const b = api.read(tcb + 16, 2);
    return '0x' + (b[0] | b[1] << 8).toString(16);
  }
  stops() {
    const self = this, t = new Map();
    t.set(D(0x500092A6), ['H-CPU3CACHE', (api) => { self.note('skip', 'H-CPU3CACHE: (0x98101008) = 16'); api.R[9] += 4; return 'go'; }]);
    t.set(D(0x50015A61), ['K-BOOTSYNC3', (api) => { self.note('skip', 'K-BOOTSYNC3: 0x50015a61'); return self.finish(api); }]);
    t.set(D(0x50012367), ['K-STARTBITS', (api) => {
      const v = api.read(STARTBITS, 2), w = (v[0] | v[1] << 8) | 0x7;
      api.write(STARTBITS, new Uint8Array([w & 0xff, w >> 8]));
      self.note('stand-in', `K-STARTBITS: (u16)0x97f00000 0x${(v[0] | v[1] << 8).toString(16)} -> 0x${w.toString(16)}`);
      return 'step';
    }]);
    for (const [site, len, what] of JOBS) {
      t.set(runtime(site), ['H-CPU3JOBS', (api) => { self.note('skip', `H-CPU3JOBS: ${what}`); api.R[9] += len; return 'go'; }]);
    }
    coreResetWatch(this.lab, CORE, t);
    t.set(D(0x50017B86), ['kbreak', (api) => api.park(`core 3: kernel break(${api.R[0]}) from ${h8(disasm(api.R[11]))}`)]);
    // the error logger (CPU 0's is the lab kernel's hook, rtos.mjs ERRLOG): core 3's logs recorded, run natively
    t.set(D(0x50047313), ['errlog', (api) => { if (self.errlogs.length < 256) self.errlogs.push([api.R[0] >>> 0, h8(disasm(api.R[11] >>> 0)), self.current_task(api)]); return 'step'; }]);
    t.set(D(0x5001258B), ['xcpu_wait', (api) => api.park(`core 3: inter-CPU handshake with CPU ${api.R[0]} from ${h8(disasm(api.R[11]))}`)]);
    const post = (name, fmt) => (api) => {
      self.posts_n += 1;
      self.posts.push({ path: name, ...fmt(api), caller: h8(disasm(api.R[11] >>> 0)), task: self.current_task(api), insns: api.insns(), lab_ns: self.lab.lab_time() });
      return 'step';
    };
    t.set(D(0x50035AFD), ['xcpu_post', post('sys_callrequest', ({ R }) => ({ target: R[0], fn: h8(disasm(R[4] >>> 0)), arg: h8(R[5]) }))]);
    t.set(D(0x50036120), ['xcpu_creq', post('CREQ', ({ R }) => ({ target: R[0], fn: h8(disasm(R[4] >>> 0)), arg: h8(R[5]) }))]);
    t.set(D(0x5002D679), ['xcpu_conn', post('cpu_conn', (api) => ({ object: '0x' + (api.R[0] & 0xffff).toString(16), kind: api.u32(api.R[4] >>> 0) }))]);
    t.set(runtime(USTART_L3), ['H-CPU3LOADER', (api) => {
      const ra = api.u32(api.R[8] >>> 0);
      self.note('skip', `H-CPU3LOADER: USTART_L3 returns to ${h8(disasm(ra))}`);
      api.R[9] = ra | 0;
      return 'go';
    }]);
    t.set(runtime(K_CFLUSH), ['K-CFLUSH3', (api) => {
      const from = h8(disasm(api.R[11] >>> 0));
      if (self.flushes.length < 64) self.flushes.push([from, self.current_task(api)]);
      return self.finish(api);
    }]);
    // DISP_FRAME's turns: its wait on its flag returns the bits (0x5100d0a0 -> 0x5100d153, then exthu d0 at 0x5100d0a5)
    t.set(runtime(DF_WOKEN), ['DISP_FRAME woken', (api) => {
      self.df_turns_n += 1;
      self.df_turns.push([api.R[0] & 0xFFFF, self.lab.lab_time()]);
      return 'step';
    }]);
    t.set(D(0x50011825), ['task_start', (api) => {
      const entry = disasm(api.R[6] >>> 0), name = CPU3_TASKS.get(entry) ?? self.on_demand.get(entry) ?? self.face?.entries.get(entry);
      self.started.push([h8(entry), name ?? null]);
      if (!name) return api.park(`core 3 would start task entry ${h8(entry)} (exinf 0x${(api.R[2] >>> 0).toString(16)}): not modelled`);
      self.note('start', name);
      return 'step';
    }]);
    return t;
  }
  // core 3's device accesses by context after its boot (cpu2.mjs boot's rule; the kernel's ISC lock apart)
  trace_run(dir, a, v, w, name, cpu, err) {
    const cores = this.cores;
    if (cores.cur !== CORE || cpu !== 0) return;
    const sim = this.lab.sim, nest = sim.u8(sim.u32(KCB3 + 28));
    const tcb = nest ? 0 : sim.u32(sim.u32(KCB3 + 96));
    const key = nest ? 'interrupt' : tcb ? '0x' + (sim.u8(tcb + 16) | sim.u8(tcb + 17) << 8).toString(16) : '0x0';
    if (a >>> 0 === ISC_LOCK && this.lock_pcs.includes(cores.regs(CORE)[9] >>> 0)) { this.run_locks.set(key, (this.run_locks.get(key) ?? 0) + 1); return; }
    let e = this.run_devices.get(key);
    if (!e) this.run_devices.set(key, e = { n: 0, first: [] });
    e.n += 1;
    if (e.first.length < TASK_DEVICES) e.first.push([dir ? 'W' : 'R', h8(a), h8(v), w, name, h8(disasm(cores.regs(CORE)[9])), err]);
  }
  // core 3 from its entry until it sleeps (BOOT_TURNS turns at most); core 2 is up (H-CPU2RELEASE wrote the words)
  boot() {
    const lab = this.lab, cores = this.cores, table = this.table = this.stops(), cpu2 = this.s.cpu2;
    lab.lt.allow.add(CPU0_PROXY3);
    const hw = HALT_WORD3 - CMD_BLOCK, halted = (b) => (b[hw] | b[hw + 1] | b[hw + 2] | b[hw + 3]) !== 0;
    cores.start(runtime(CPU3_ENTRY), 0, { stops: [...table.keys()], halts: Cpu2.halts(),
      polls: [[runtime(IDLE_LOOP), CMD_BLOCK, CMD_BLOCK_SIZE, (b) => !halted(b) && (this.polled += 1, true)]] }, CORE);
    cores.onStops[CORE] = (pc, api) => {
      const e = table.get(pc);
      if (!e) return api.park(`core 3 stopped at ${h8(disasm(pc))} with no handler`);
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
    } finally { m.setMmioTrace(prev, true); }
    const st = cores.state(CORE);
    this.boot_result = { kind: r.kind, pc: h8(disasm(r.pc)), turns: turns + 1, insns: st.insns, polling: st.polling };
    if (st.parked) throw new FirmwareError(`--cpu3 native: core 3's boot stopped: ${st.parked}`);
    if (r.kind !== 'halt') throw new FirmwareError(`--cpu3 native: core 3 did not reach its idle loop in ${BOOT_TURNS} turns (at ${h8(disasm(r.pc))})`);
    this.note('uart', JSON.stringify(m.devices.uart.flush(CORE)));
    this.note('boot', `idle at ${h8(disasm(r.pc))} after ${st.insns} instructions`);
    this.lab.lt.idle_steps.push(() => this.idle_step());
    this.display_route();
    const run = (dir, a, v, w, name, cpu, err) => { if (prev) prev(dir, a, v, w, name, cpu, err); this.trace_run(dir, a, v, w, name, cpu, err); };
    cpu2.run_trace = run;
    m.setMmioTrace(run, true);
    this.face = new FaceLab(this);
    this.face.start();                                                  // H-CPU3FACE
  }
  // S-DISPQ3: a message core 3 sends to the DISPLAY queue (DISP_FRAME's draw's synchronous sends: 0x5100de40 ->
  // 0x501c42b1 -> 0x5002e39d, whose post 0x5002e40c is a cpu_conn kind 1 to CPU 0, X) reaches CPU 0's CPUCONN proxy,
  // whose tsnd_dtq would leave it in the DISPLAY task's kernel queue, which no task reads in the lab (the lab runs the
  // DISPLAY loop per message on the sender's task, S-DISPQ). There it is taken as S-DISPQ takes a CPU 0 post: run at
  // once on the proxy's task, or kept for the end of a DISPLAY run that is open; tsnd_dtq returns E_OK. The DISPLAY
  // loop's reply goes natively to the message's reply queue, CPU 3's, through cpu_conn and core 3's CPUCONN. The
  // mutant cpu3-no-dispq3 leaves the message in the kernel's queue (test_cpu3.mjs's control: DISP_FRAME then waits
  // for the reply)
  display_route() {
    const lab = this.lab, self = this;
    if (this.s.opts.mutant === 'cpu3-no-dispq3') return;
    lab.wrap(TSND_DTQ, (prev) => (h, r) => {
      if (disasm(r.mdr) !== PROXY_TSND_RETURN || (r.d0 & 0xFFFF) !== lab.display_queue) { prev(h, r); return; }
      self.display_msgs_n += 1;
      // K-DISPTASK (src/lab/disptask.mjs): the DISPLAY task runs and takes the message from its queue itself
      if (lab.display_task) { self.display_msgs.push({ cmd: unpack('<4I', lab.sim.read(r.a0 >>> 0, 16))[2], native: true, lab_ns: lab.lab_time() }); prev(h, r); return; }
      if (r.d1 !== 16) throw new FirmwareError(`S-DISPQ3: a ${r.d1}-byte DISPLAY message through CPU 0's CPUCONN proxy`);
      const msg = Uint8Array.from(lab.sim.read(r.a0 >>> 0, 16)), words = unpack('<4I', msg), open = lab.dq?.open ?? false;
      if (lab.dq === null || lab.dq === undefined) throw new FirmwareError('S-DISPQ3: S-DISPQ is off (a mutant), so the DISPLAY message from core 3 has no run');
      if ((words[0] >> 12) !== CORE) throw new FirmwareError(`S-DISPQ3: a DISPLAY message through the proxy whose reply queue 0x${words[0].toString(16)} is not CPU 3's`);
      self.display_msgs.push({ cmd: words[2], reply: '0x' + words[0].toString(16), kept: open, lab_ns: lab.lab_time() });
      if (open) lab.dq.post({ msg, words, kept: { step: lab.step_tag, task: lab._tsnd_task(), from: h8(PROXY_TSND_RETURN) } });
      else lab._dispq_run({ msg, words });
      h.finish(r, { d0: 0 });
    }, 'S-DISPQ3');
  }
  // H-CPU3TASKS: DISP_FRAME started as USTART5 starts it (cpu2.mjs start_task's rule, on core 3)
  start_disp_frame() {
    const id = this.start_task(DISP_FRAME_START, 'H-CPU3TASKS');
    this.df_tid = id;
    return id;
  }
  // one row [id word, start site, entry, name, init site or null]: the module init the stage calls before the start
  // natively on CPU 0, then OlyTaSt(id) from the lab task (cpu_conn kind 9 to CPU 3's CPUCONN, whose proxy starts it);
  // the task then waits on core 3. tag: the stand-in that makes the start
  start_task([word, site, entry, name, initSite = null], tag) {
    const lab = this.lab, k3 = new NativeKernel(lab, CORE);
    const b = lab.sim.read(word, 2), id = b[0] | b[1] << 8, s = lab.sim.read(runtime(site), 6);
    if (s[0] !== 0xFC || s[1] !== 0xAC || (s[2] | s[3] << 8 | s[4] << 16 | s[5] << 24) >>> 0 !== word >>> 0) {
      throw new FirmwareError(`${tag}: ${name}'s start site ${h8(site)} does not load the id word ${h8(word)}`);
    }
    if (id >> 12 !== CORE || k3.entry(id) !== entry || k3.state(id) !== 0x10) {
      throw new FirmwareError(`${tag}: ${name}'s task 0x${id.toString(16)} on CPU 3: entry ${h8(k3.entry(id) ?? 0)}, state 0x${k3.state(id).toString(16)}: not ${h8(entry)}, dormant`);
    }
    if (initSite !== null) {
      const c = lab.sim.read(runtime(initSite), 7);
      if (c[0] !== 0xDD) throw new FirmwareError(`${tag}: ${name}'s init site ${h8(initSite)} is not a call d32`);
      const init = disasm((runtime(initSite) + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0);
      lab.call(init, null, null, [c[5], c[6]], 200000);
      this.note('init', `${tag}: ${name}'s init ${h8(init)} (the call at ${h8(initSite)}) on CPU 0`);
    }
    const r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`${tag}: OlyTaSt(0x${id.toString(16)}) = ${r.d0 | 0}`);
    this.s.settle(`${tag} ${name}`);
    if ((k3.state(id) & 0xF) !== 4) throw new FirmwareError(`${tag}: ${name} (0x${id.toString(16)}) is ${k3.state(id)} after its start, not waiting`);
    this.tasks_started.push([`0x${id.toString(16)}`, name]);
    this.note('start', `${tag}: ${name} 0x${id.toString(16)} through OlyTaSt from CPU 0`);
    return id;
  }
  // H-CPU3MDET: MDET's tasks (MDET_STARTS), at MDET's first request (mdet.mjs, after H-MDETINIT's inits)
  start_mdet() { return MDET_STARTS.map((row) => [row[3], this.start_task(row, 'H-CPU3MDET')]); }
  // more stops for core 3 after its boot (another module's seam): [run-time pc, name, handler(api)]
  add_stops(rows) {
    for (const [pc, name, fn] of rows) {
      if (this.table.has(pc)) throw new FirmwareError(`cpu3: a second stop at ${h8(disasm(pc))} (${name}; ${this.table.get(pc)[0]})`);
      this.table.set(pc, [name, fn]);
    }
    this.cores.addStops(rows.map(([pc]) => pc), CORE);
  }
  // the idle step: at CPU 0's idle point core 3 runs while it is awake, the other cores a turn after each of its
  // turns that did not end in its sleep (cores.mjs idleTurn); 'again' when it ran
  idle_step() {
    const cores = this.cores;
    if (!cores.runnable(CORE)) return false;
    const serve = cpu0_serve(this.lab);
    for (let k = 0; k < IDLE_TURNS; k++) {
      const r = cores.idleTurn(CPU2_QUANTUM, CORE);
      if (r.kind === 'parked') throw new FirmwareError(`--cpu3 native: ${cores.state(CORE).parked}`);
      if (r.kind === 'halted') return k ? 'again' : false;
      if (!cores.runnable(CORE)) { this.idle_runs += 1; return 'again'; }
      if (serve()) return 'again';                                    // H-CPU0SERVE (cpu2.mjs)
    }
    throw new FirmwareError(`--cpu3 native: core 3 ran ${IDLE_TURNS} turns at one idle point without sleeping (at ${h8(disasm(cores.state(CORE).pc))})`);
  }
  problem() {
    const st = this.cores.state(CORE);
    return st.parked ? `--cpu3 native: ${st.parked}` : null;
  }
  status() {
    const st = this.cores.state(CORE), e = this.lab.sim.m.devices.intc.secOf(CORE);
    return { ...st, pc: h8(disasm(st.pc)), boot: this.boot_result, started: this.started, posts: this.posts_n, idle_runs: this.idle_runs,
      presented: e.log.presented, accepted: e.log.accepted, polled: this.polled, tasks: this.tasks_started, flushes: this.flushes.length,
      df_turns: this.df_turns_n, display_msgs: this.display_msgs_n, errlogs: this.errlogs.length };
  }
}
