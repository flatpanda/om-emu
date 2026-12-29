// CPU 2 natively (--cpu2 auto|native; E143, E146 and E147, on by default there unless --strict cache;
// docs/hle-gaps/4.6.md 4.6.1): the machine's second core
// (src/core/cores.mjs) run from CPU 2's entry through its kernel to its idle loop, then beside CPU 0 for the session.
//   H-CPU2RELEASE  the two words CPU 2 waits for before its kernel and its init task's starts, which CPU 0 writes in
//                  code the lab does not run: the release flag (0xa3258360) = 1 (CPU 0's reset head, 0x50000282..325)
//                  and the tick magic (0x97f00088) = 0x77777777 (CPU 0's init task right after its tick init,
//                  0x5002ccdc, whose tick init H-BOOTTIME runs); then core 2 out of reset at its entry 0x50008f01 (the
//                  run-time address CPU 0's reset head writes to 0x98d00144), PSW 0, every register 0 (A-CPU2RESET)
//   H-CPU2CACHE    the entry's write of 16 to its cache-control word 0x98100808 (0x50008f1a), skipped: no caches
//   A-UARTFREE     the debug UART (src/dev/uart.mjs) takes each character at once: the entries' marks "2", "3", "1" and
//                  "!" (0x50000426, called at 0x50008f37, 0x500092c3, 0x50008bb2 and 0x50008c41) go there
//   K-BOOTSYNC2    (core 2) the boot ring 0x50015a61 returns at once: CPUs 1 and 3 are absent, CPU 0's lab skips it
//   K-STARTBITS    the kernel-start barrier 0x50012367 natively, with the bits of CPUs 0, 1 and 3 set before core 2
//                  sets its own (0xb into (u16)0x97f00000): CPU 0's lab does not run its start, 1 and 3 are absent
//   H-CPU2POLL     the idle command loop's head 0x5003883a (BOOT_CPU2 at priority 70 after 0x500387eb): while its
//                  halt word 0x97f00100 is 0, a pass that leaves the command block 0x97f0009c..0x97f00113 as the pass
//                  before found it sleeps until a byte of it changes or an interrupt comes (the loop reads nothing
//                  else; cores.mjs polls); while the word is set (BOOT_CPU2's own 0x50038666 sets it) the loop halts
//                  natively every pass (0x50038b04), so the stand-in is used only after a command 0x40002
//   H-CPUCONN0     CPU 0's CPUCONN_CPU0 (0x99) and CPUCALL_CPU0 (0x9a) started with act_tsk before core 2's boot, as
//                  CPU 0's init task starts them (0x5002cd0c..0x5002cd2d; the lab ends that task), CPUCONN's proxy
//                  for CPU 2 (0x5002cf6e) allowed: CPU 2's cpu_conn calls on CPU 0 objects are then served natively
//   H-CPU2LOADER   USTART_L2 (0x2013, the overlay loader BOOT_CPU2 starts) returns from its entry at once: its copies
//                  go through the flash DMA 0x98d00200 (0x50001c4c), which the lab does not model, and its CREQs run
//                  the segments' constructor tables (0x50024eda -> 0x501e60xx), on CPU 0 those the lab's bring-up
//                  runs (segment 8's, on CPU 1, the lab does not run); the only readers of its byte flags' addresses
//                  are boot code the lab does not run (D), and whether code the lab runs depends on its other writes
//                  is ?; the control cpu2-loader runs it
//   H-CPU2TASKS    the CPU 2 tasks of CPU2_STARTS started as CPU 0's boot stages start them (the module init the
//                  stage calls before each start, natively on CPU 0, then OlyTaSt from the lab task, natively to core
//                  2); the stages' other steps between are not run (for SDET, two starts on CPUs 3 and 1 among them).
//                  WB_MOV answers TAKE's requests itself (take_route; docs/hle-gaps/4.6.md 4.6.32); MVR_MAIN's and SDET's
//                  queues stay S-TAKEREQ's (take.mjs). MVR_ENC and MVR_MOVIE, the movie recorder's two tasks, wait at
//                  their queue and flag (docs/hle-gaps/4.3.md 4.3.90): MVR_MAIN's commands wake them, and in a session
//                  where S-TAKEREQ answers MOV_COMMAND none comes
//   K-CFLUSH2      the kernel's cache flush 0x5004e68a returns at once on core 2, as K-CFLUSH3 on core 3; and on CPU 0
//                  where the cross-core flush calls it (0x500486e8, D: its loop runs 0x500486c5 on the calling core and
//                  posts it to the other three, 0x50048712..0x50048732; the call's return 0x500486d9). MVR_MOVIE's
//                  record start (command 21) makes that flush (X)
// Core 2's task starts are guarded (CPU2_TASKS; any other entry parks it), its cross-core calls recorded (the post
// 0x50035afd, CREQ 0x50036120, the cpu_conn sender 0x5002d679) and run natively, its device accesses recorded (the
// boot's first, then the first of each context). OSD_DRAW_CPU2's queue: osd_route.
// Lab time does not move on core 2; at CPU 0's idle point core 2 runs until it sleeps, the other cores a turn after
// each of its (the idle step), and inside CPU 0's runs it takes a turn after every CPU2_QUANTUM instructions of CPU 0
// (A-INTERLEAVE, cores.mjs).
import { A } from '../fw/model.mjs';
import { runtime, disasm } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { NativeKernel } from './kernel.mjs';
import { MVR_EXEC, MvRec } from './mvrec.mjs';
import { coreResetWatch } from './verdicts.mjs';
import { strictCacheFlush } from '../core/mem.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { i32, i16 } from '../util/bytes.mjs';

export const CPU2_QUANTUM = 2000;
const D = (v) => runtime(A(v));                  // an E143 code address in the disassembly notation, at run time

const CPU2_ENTRY = A(0x50008F01);
export const RELEASE = A(0xA3258360);
// (the per-CPU queue-to-flag tables, 0x5002bfb9, which CPU 2's binds need: H-QUEUEBIND at the lab's start since
// 2026-12-13, src/lab/display.mjs boot_time; docs/hle-gaps/4.6.md 4.6.12, 4.6.20)
// core 2's return trampoline: an offset of the lab's CALLER page no other harness code uses (0x400 is display.mjs's
// DOORBELL_STUB, 0x480 irq.mjs's STORE_STUB)
const RETURN2 = A(0xA2100600);
// core 2's call-then-return trampoline (finish_after), beside it
const AFTER2 = A(0xA2100640);
// and its series of calls (finish_series), 13 bytes each, behind the other cores' trampolines (cpu1.mjs RETURN1)
const SERIES2 = AFTER2 + 0x1C0;
export const KCB2 = A(0x60043B34);
// the ISC lock byte the kernel's locks take (group 0; docs/om1-kernel-spec.md: ids with bit 15)
const ISC_LOCK = A(0x97000000);
const STARTBITS = A(0x97F00000), TICK_MAGIC = A(0x97F00088), MAGIC = 0x77777777;
const CMD_BLOCK = A(0x97F0009C), CMD_BLOCK_SIZE = 0x78, IDLE_LOOP = A(0x5003883A);
// the task entries core 2 may start: its init task's starts (D: 0x50008fbb..0x50009079)
export const CPU2_TASKS = new Map([[A(0x50008FBB), 'BOOT_CPU2'], [A(0x5002CED4), 'CPUCONN2'], [A(0x50036489), 'CPUCALL2'],
  [A(0x5002E2CB), 'CONTEST_CPU2'], [A(0x50024572), 'USTART_L2'],
  // CPUCONN's proxy for a call from CPU 0 (cores spec 5.1: entries 0x5002cf2d/4d/6e/8f by source), and the tasks
  // AUD_MAIN starts on CPU 2 through it (AUD_LEVEL_MONITOR 0x200e, AUD_WAKEUP 0x2017 entry 0x50a62d5a; cores spec 4)
  [A(0x5002CF2D), 'CPUCONN proxy (CPU 0)'], [A(0x50AAA99E), 'AUD_LEVEL_MONITOR'], [A(0x50A62D5A), 'AUD_WAKEUP'],
  // the tasks CPU 0's boot stages start on CPU 2 through OlyTaSt (H-CPU2TASKS, cores spec 4)
  [A(0x5046AAB2), 'WB_MOV'], [A(0x5045FCDD), 'MVR_MAIN'], [A(0x5050CC2A), 'SDET'], [A(0x51015F1D), 'OSD_DRAW_CPU2'],
  [A(0x5045A26E), 'MVR_ENC'], [A(0x50466406), 'MVR_MOVIE']]);
export const CPU2_STAND_INS = ['H-CPU2RELEASE', 'H-CPU2CACHE', 'A-UARTFREE', 'K-BOOTSYNC2', 'K-STARTBITS', 'H-CPU2POLL',
  'A-CPU2RESET', 'A-COREPAGE', 'A-COREID', 'A-INTERLEAVE', 'A-KICK', 'H-CPU2GATE', 'H-CPUCONN0', 'H-CPU2LOADER', 'H-CPU2TASKS',
  'K-CFLUSH2'];
const K_CFLUSH = A(0x5004E68A), XCPU_CFLUSH_RETURN = A(0x500486D9);   // K-CFLUSH2
// (IDLE_TURNS: a white balance's evaluation of a frame by WB_MOV runs more than a million instructions, X; livewb.mjs)
const BOOT_TURNS = 200, IDLE_TURNS = 20000, DEVICE_LOG = 64, TASK_DEVICES = 8;
// H-CPU0SERVE: the kernel's cross-CPU wait 0x50017bdd (0x50017c26 -> 0x50010c71) goes on only when no other CPU's
// pending-wake list holds a TCB (the list the word +332 of the per-CPU block points to, its first word -1 when empty,
// 0x50010ca9..0x50010cb0, D). CPU 0 empties its own (0x50010be8) once it runs: at its idle point it takes the kick the
// wake came with. While another core's idle step runs that core's turns CPU 0 does not run, and the core spins in the
// wait up to the step's turn limit (X: AVM_CPUSW on CPU 1 at a movie's open, docs/hle-gaps/4.8.md 4.8.46; a print,
// 4.6.md 4.6.19). So a step whose last SERVE_TURNS turns all ended with a TCB in CPU 0's list ends there, if an
// interrupt is presented to CPU 0: the idle loop takes it and the core goes on beside CPU 0 (lab.cpu0_serves counts).
// A step also ends when a device's interrupt waits for CPU 0 and its data is lost soon (lab.cpu0_due, which audiohw.mjs
// sets for the audio port's RX and TX): a long job on core 3 kept CPU 0 from that interrupt for a whole 4 ms slot, and
// the port stopped with an overrun (X: E146, the second stop of a movie recorded at P; test_take_native.mjs recp), and
// one on core 1 at the start of a movie's sound with an underrun (X: a movie of B pictures; test_mvravm.mjs). So did
// one on core 1 or 2 in Movie Edit's trim view of a movie at 50 a second, and the firmware's AUD_WATCH_DOG, which looks
// for TX's periods, reset the camera (X, E143, 0x50ab210e, 0x50ab2228; docs/hle-gaps/4.8.md 4.8.59)
const PENDING_WAKES = 332, NO_WAKE = 0xFFFFFFFF, SERVE_TURNS = 32;
export function cpu0_serve(lab) {
  const nk = lab.nk;
  let turns = 0;
  return () => {
    turns = nk.hle.sim.u32(nk.kcb(PENDING_WAKES)) >>> 0 === NO_WAKE ? 0 : turns + 1;
    if ((turns < SERVE_TURNS && !lab.cpu0_due?.()) || nk.intc === null) return false;
    nk.intc.sync();
    if (nk.intc.level_mask() === 0) return false;
    lab.cpu0_serves = (lab.cpu0_serves ?? 0) + 1;
    return true;
  };
}
// CPU 0's side of the link (H-CPUCONN0): CPUCONN_CPU0 and CPUCALL_CPU0, which CPU 0's init task starts with act_tsk
// (0x5002cd0c..0x5002cd2d: the id words 0x60042e50, 0x60042e52), [id word, entry, name]; and the proxy CPU 0's CPUCONN
// creates for a call from CPU 2 (cores spec 5.1: entries 0x5002cf2d/4d/6e/8f by source)
const CPU0_LINK = [[A(0x60042E50), A(0x5002CED4), 'CPUCONN_CPU0'], [A(0x60042E52), A(0x50036353), 'CPUCALL_CPU0']];
const CPU0_PROXY2 = A(0x5002CF6E);
// USTART_L2, the overlay loader BOOT_CPU2 starts (H-CPU2LOADER)
export const USTART_L2 = A(0x50024572), CREQ = A(0x50036120);
// OlyTaSt, which sends a start of another core's task to that core (cpu_conn kind 9, cores spec 3.7)
const OLY_TA_ST = A(0x5002C546);
// H-CPU2TASKS: the CPU 2 tasks CPU 0's boot stages start (0x501e8f09..0x501ea7a9, USTART2..5, cores spec 3.7), in the
// stages' order, [task id word, its start site, entry, name, the site of the module init the stage calls before it]:
// TAKE's CPU 2 readers WB_MOV (queue 0x2006; init 0x5046aa2b), MVR_MAIN (MOV_COMMAND 0x2001; init 0x5045fed3, which
// binds MVR's queues to its flag 0x2003) and SDET (SDET_EXEC 0x2005; the init 0x50510afd, among SDET's functions,
// which the stage calls before FACE_MAIN's and FACE_BEAUTY's starts on CPUs 3 and 1, D), and OSD_DRAW_CPU2 (no init);
// then the movie recorder's MVR_ENC (queue 0x200d) and MVR_MOVIE (flag 0x2004, whose queues 0x2003 and 0x2004 MVR_MAIN's
// init has bound: 0x5045ff47 -> 0x504664bc), which USTART5 starts in this order after its step 5_g (0x501ea21c)
const CPU2_STARTS = [
  [A(0x60043604), A(0x501E9157), A(0x5046AAB2), 'WB_MOV', A(0x501E9150)],
  [A(0x600435EA), A(0x501E9233), A(0x5045FCDD), 'MVR_MAIN', A(0x501E91EE)],
  [A(0x60043606), A(0x501E96F1), A(0x5050CC2A), 'SDET', A(0x501E96A0)],
  [A(0x60043610), A(0x501EA04C), A(0x51015F1D), 'OSD_DRAW_CPU2', null],
  [A(0x600435F6), A(0x501EA22E), A(0x5045A26E), 'MVR_ENC', null],
  [A(0x600435EC), A(0x501EA249), A(0x50466406), 'MVR_MOVIE', null]];
const WB_RECEIVE = 0x29;                         // WB_MOV's code from its entry to its receive's call (take_route)
// the halt word of core 2's idle loop (0x97f000fc[core - 1], in the command block): H-CPU2POLL sleeps while it is 0
const HALT_WORD2 = A(0x97F00100);
// OSD_DRAW_CPU2's queue (the id word 0x60043698, 0x2013), the GUI's synchronous send to it (OSDControl::drawHistogram
// 0x50ae9f5f -> 0x510149a2, its send's return 0x51014a64), and OSD_DRAW_CPU2's loop: after its receive (0x51015f63,
// the message at sp + 72: reply queue, word, command, parameter) and at its reply's send (0x510160b8: d0 the reply
// queue, a2 the reply {u16 status, word, parameter})
const OSD_QUEUE_WORD = A(0x60043698), OSD_SEND_RETURN = A(0x51014A64);
const OSD_TAKEN = A(0x51015F63), OSD_REPLY = A(0x510160B8);

export class Cpu2 {
  constructor(session) {
    this.s = session; this.lab = session.lab; this.m = session.lab.sim.m; this.cores = this.m.cores;
    if (!this.cores) throw new FirmwareError('--cpu2 native: the machine has no second core (createMachine cores)');
    this.log = [];                   // [kind, detail]
    this.started = [];               // core 2's task starts [entry, name]
    this.posts = [];                 // core 2's cross-core calls (sys_callrequest, CREQ, cpu_conn); started and posts
                                     // keep the last ones (PlaySession.trim cuts them after the step records)
    this.posts_n = 0;                // the posts, all of them
    this.devices = [];               // core 2's first device accesses [R/W, address, value, size, region, pc]
    this.run_devices = new Map();    // and after its boot, by context: {n, first [..., the bus error]}
    this.run_locks = new Map();      // the kernel's ISC lock byte's accesses after its boot, by context: count
    this.cpu0_tids = null;           // H-CPUCONN0: CPU 0's [tid, name]
    this.tasks_started = [];         // H-CPU2TASKS: [id, name]
    this.take_queues = new Map();    // TAKE's queues whose task answers here (take_route): id -> name
    this.mvrec = null;               // --mvr native: MOV_COMMAND's commands at MVR_MAIN (mvrec.mjs)
    this.osd = null;                 // OSD_DRAW_CPU2's queue: {queue, routed, sent, taken, replies}
    this.table = null;               // core 2's stops: pc -> [name, handler]
    this.on_demand = new Map();      // the tasks another module's code starts here, allowed beside the table's: entry -> name (wifimgr.mjs)
    this.polled = 0;                 // H-CPU2POLL's sleeps (only while the halt word is clear)
    this.boot_result = null;
    this.idle_runs = 0;
    this.flushes = [];               // K-CFLUSH2: [caller, the task, or 'CPU 0']
    this.run_trace = null;           // core 2's MMIO trace hook after its boot
  }
  note(kind, detail) { this.log.push([kind, detail]); }
  take_log() { const out = this.log; this.log = []; return out; }
  // finish the function core 2 stopped at as if it returned at once (its caller's CALL frame), with d0 = result
  finish(api, d0 = null) {
    const R = api.R, [mask, size] = this.call_frame(api);
    api.write(RETURN2, new Uint8Array([0xDF, mask, size]));
    if (d0 !== null) R[0] = d0 | 0;
    R[9] = RETURN2 | 0;
    return 'go';
  }
  // the CALL that reached core 2's stop: its ret's [register mask, frame size]
  call_frame(api) {
    const R = api.R, mdr = R[11] >>> 0, here = R[9] >>> 0;
    const b = api.read(mdr - 7, 7), s = b.subarray(2);
    if (b[0] === 0xDD && ((mdr - 7 + i32(b, 1)) >>> 0) === here) return [b[5], b[6]];
    if (s[0] === 0xCD && ((mdr - 5 + i16(s, 1)) >>> 0) === here) return [s[3], s[4]];
    throw new FirmwareError(`cpu2: the stop at ${h8(disasm(here))} was not reached by CALL (mdr ${h8(mdr)})`);
  }
  // finish the function core 2 stopped at as if it called fn (a run-time address, reached by `calls`, with the
  // registers regs {index: value}) and then returned 0 (PlayLab's finish_after on core 2; its own trampoline, as fn may
  // reach a stop that finishes through RETURN2)
  finish_after(api, fn, regs = {}) {
    const R = api.R, [mask, size] = this.call_frame(api), rel = (fn - AFTER2) | 0;
    api.write(AFTER2, new Uint8Array([0xFC, 0xFF, rel & 0xFF, (rel >>> 8) & 0xFF, (rel >>> 16) & 0xFF, rel >>> 24, 0x00, 0xDF, mask, size]));
    for (const [k, v] of Object.entries(regs)) R[k] = v | 0;
    R[9] = AFTER2 | 0;
    return 'go';
  }
  // finish it as if it called each fn in turn, [run-time address, its CALL's frame [register mask, size], a0], and then
  // returned 0: for the end of one stage's work, which must run on core 2 (each core's malloc and free have their own
  // blocks, by the core's number at 0x8050: 0x500031aa, 0x50003473). One task's only: a second series begun while the
  // first one waits would overwrite its code
  finish_series(api, rows) {
    const R = api.R, [mask, size] = this.call_frame(api), code = [];
    const le = (v) => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, v >>> 24];
    for (const [fn, frame, a0] of rows) {
      code.push(0xFC, 0xDC, ...le(a0));                               // mov imm32,a0
      code.push(0xDD, ...le((fn - (SERIES2 + code.length)) | 0), ...frame);
    }
    api.write(SERIES2, new Uint8Array([...code, 0x00, 0xDF, mask, size]));
    R[9] = SERIES2 | 0;
    return 'go';
  }
  // more stops for core 2 after its boot (another module's seam): [run-time pc, name, handler(api)]
  add_stops(rows) {
    for (const [pc, name, fn] of rows) {
      if (this.table.has(pc)) throw new FirmwareError(`cpu2: a second stop at ${h8(disasm(pc))} (${name}; ${this.table.get(pc)[0]})`);
      this.table.set(pc, [name, fn]);
    }
    this.cores.addStops(rows.map(([pc]) => pc));
  }
  // core 2's running task: its TCB's id (kcb[96] -> TCB, +16)
  current_task(api) {
    const tcb = api.u32(api.u32(KCB2 + 96));
    if (!tcb) return null;
    const b = api.read(tcb + 16, 2);
    return '0x' + (b[0] | b[1] << 8).toString(16);
  }
  stops() {
    const self = this;
    const t = new Map();
    t.set(D(0x50008F1A), ['H-CPU2CACHE', (api) => { self.note('skip', 'H-CPU2CACHE: (0x98100808) = 16'); api.R[9] += 4; return 'go'; }]);
    t.set(D(0x50015A61), ['K-BOOTSYNC2', (api) => { self.note('skip', 'K-BOOTSYNC2: 0x50015a61'); return self.finish(api); }]);
    t.set(D(0x50012367), ['K-STARTBITS', (api) => {
      const v = api.read(STARTBITS, 2), w = (v[0] | v[1] << 8) | 0xb;
      api.write(STARTBITS, new Uint8Array([w & 0xff, w >> 8]));
      self.note('stand-in', `K-STARTBITS: (u16)0x97f00000 0x${(v[0] | v[1] << 8).toString(16)} -> 0x${w.toString(16)}`);
      return 'step';
    }]);
    coreResetWatch(this.lab, 2, t);
    t.set(D(0x50017B86), ['kbreak', (api) => api.park(`core 2: kernel break(${api.R[0]}) from ${h8(disasm(api.R[11]))}`)]);
    t.set(D(0x5001258B), ['xcpu_wait', (api) => api.park(`core 2: inter-CPU handshake with CPU ${api.R[0]} from ${h8(disasm(api.R[11]))}`)]);
    // the cross-core paths core 2 takes (cores spec 5.1), recorded with their arguments and the caller, run natively
    const post = (name, fmt) => (api) => {
      const R = api.R;
      self.posts_n += 1;
      self.posts.push({ path: name, ...fmt(api), caller: h8(disasm(R[11] >>> 0)), task: self.current_task(api), insns: api.insns(),
        lab_ns: self.lab.lab_time() });
      return 'step';
    };
    t.set(D(0x50035AFD), ['xcpu_post', post('sys_callrequest', ({ R }) => ({ target: R[0], fn: h8(disasm(R[4] >>> 0)), arg: h8(R[5]) }))]);
    t.set(D(0x50036120), ['xcpu_creq', post('CREQ', ({ R }) => ({ target: R[0], fn: h8(disasm(R[4] >>> 0)), arg: h8(R[5]) }))]);
    // the sender's d0: the object id; a0: the request, its kind the word at +0 (the callers store it there, D)
    t.set(D(0x5002D679), ['xcpu_conn', post('cpu_conn', (api) => ({ object: '0x' + (api.R[0] & 0xffff).toString(16), kind: api.u32(api.R[4] >>> 0) }))]);
    t.set(runtime(K_CFLUSH), ['K-CFLUSH2', (api) => {
      if (self.flushes.length < 64) self.flushes.push([h8(disasm(api.R[11] >>> 0)), self.current_task(api)]);
      return self.finish(api);
    }]);
    // H-CPU2LOADER: USTART_L2 returns from its entry at once (to the return address the kernel's task start left at
    // its sp); the control cpu2-loader runs it natively
    // --loader native: the task runs, but for its end (src/lab/loader.mjs H-LOADTAIL)
    if (this.s.loader) for (const [pc, e] of this.s.loader.stops(this)) t.set(pc, e);
    else if (this.s.opts.mutant !== 'cpu2-loader') t.set(runtime(USTART_L2), ['H-CPU2LOADER', (api) => {
      const ra = api.u32(api.R[8] >>> 0);
      self.note('skip', `H-CPU2LOADER: USTART_L2 returns to ${h8(disasm(ra))}`);
      api.R[9] = ra | 0;
      return 'go';
    }]);
    t.set(D(0x50011825), ['task_start', (api) => {
      const entry = disasm(api.R[6] >>> 0), name = CPU2_TASKS.get(entry) ?? self.on_demand.get(entry);
      self.started.push([h8(entry), name ?? null]);
      if (!name) return api.park(`core 2 would start task entry ${h8(entry)} (exinf 0x${(api.R[2] >>> 0).toString(16)}): not modelled`);
      self.note('start', name);
      return 'step';
    }]);
    return t;
  }
  // the halt pcs, each the instruction after a store of 8 to (0x8040): OlyTaSE's halt loop and the idle command loop's
  // halt (when its halt word 0x97f000fc[1] is set, D 0x50038b04), from which the interrupt that wakes the core returns
  // and goes on (cores.mjs); and the idle TCB's spins (bra to itself)
  static halts() { return [D(0x5002C75B), D(0x50038B09), D(0x500159F3), D(0x50015A0B)]; }
  // H-CPUCONN0: CPU 0's CPUCONN_CPU0 and CPUCALL_CPU0 started with act_tsk as CPU 0's init task starts them, and
  // CPUCONN's proxy for CPU 2 allowed; both then wait (CPUCONN_CPU0 on its flag, CPUCALL_CPU0 in its receive)
  cpu0_link() {
    const tids = startCpuLink(this.s, CPU0_LINK, CPU0_PROXY2);
    this.cpu0_tids = tids;
    this.note('start', `CPU 0: ${tids.map(([t, n]) => `${n} ${t}`).join(', ')}`);
  }
  // H-CPU2RELEASE, then core 2 from its entry until it sleeps (BOOT_TURNS turns of the quantum at most)
  boot() {
    this.boot_core();
    this.boot_tasks();
  }
  boot_tasks() {
    // K-CFLUSH2's part on CPU 0 (over K-CFLUSH, which the settings bring-up hooks after --loader native's boot_core)
    this.lab.wrap(K_CFLUSH, (prev) => (h, r) => {
      if (disasm(r.mdr) !== XCPU_CFLUSH_RETURN) return prev(h, r);
      if (this.flushes.length < 64) this.flushes.push([h8(XCPU_CFLUSH_RETURN), 'CPU 0']);
      strictCacheFlush();                               // (the data-cache model's, as every caller menu.mjs answers)
      return h.finish(r);
    }, 'K-CFLUSH');
    const { loader } = this.s;
    this.start_tasks(loader?.split(CPU2_STARTS)[0]);
    this.take_route();
    if (!loader) this.late_routes();
  }
  // --loader native: USTART5's starts, once every section is loaded (src/lab/play.mjs, after the application's start)
  late_tasks() {
    this.start_tasks(this.s.loader.split(CPU2_STARTS)[1]);
    this.late_routes();
  }
  late_routes() {
    const { mvr } = this.s.opts;
    if (mvr === 'avm') { this.on_demand.set(MVR_EXEC[2], MVR_EXEC[3]); this.start_task(MVR_EXEC); }
    if (mvr === 'native' || mvr === 'avm') this.mvrec = new MvRec(this);
    this.osd_route();
  }
  boot_core() {
    this.cpu0_link();
    const lab = this.lab, cores = this.cores, table = this.table = this.stops();
    // the debug UART's lines (src/dev/uart.mjs), with the kernel's prints: the other cores' own, and on CPU 0 those of
    // DBG_OUT alone (cpu1.mjs), as the prints of CPU 0's other code are taken before the UART (rtos.mjs PRINTS)
    this.m.devices.uart.onLine = (core, text) => lab.kernel.events.push(['print', 'uart', text, `CPU ${core}`]);
    lab.sim.word(RELEASE, 1);
    lab.sim.word(TICK_MAGIC, MAGIC);
    const hw = HALT_WORD2 - CMD_BLOCK, halted = (b) => (b[hw] | b[hw + 1] | b[hw + 2] | b[hw + 3]) !== 0;
    cores.start(runtime(CPU2_ENTRY), 0, { stops: [...table.keys()], halts: Cpu2.halts(),
      polls: [[runtime(IDLE_LOOP), CMD_BLOCK, CMD_BLOCK_SIZE, (b) => !halted(b) && (this.polled += 1, true)], ...(this.s.loader ? [this.s.loader.poll] : [])] });
    cores.onStop = (pc, api) => {
      const e = table.get(pc);
      if (!e) return api.park(`core 2 stopped at ${h8(disasm(pc))} with no handler`);
      return e[1](api);
    };
    const m = this.m;
    m.setMmioTrace((dir, a, v, w, name, cpu, err) => {
      if (cores.cur === 2 && cpu === 0 && this.devices.length < DEVICE_LOG) this.devices.push([dir ? 'W' : 'R', h8(a), h8(v), w, name, h8(disasm(cores.regs()[9])), err]);
    });
    let r = null, turns = 0;
    try {
      for (; turns < BOOT_TURNS; turns++) {
        r = cores.turn(CPU2_QUANTUM * 50);
        if (r.kind !== 'limit') break;
      }
    } finally { m.setMmioTrace(null); }
    const st = cores.state();
    this.boot_result = { kind: r.kind, pc: h8(disasm(r.pc)), turns: turns + 1, insns: st.insns, polling: st.polling };
    if (st.parked) throw new FirmwareError(`--cpu2 native: core 2's boot stopped: ${st.parked}`);
    if (r.kind !== 'halt') throw new FirmwareError(`--cpu2 native: core 2 did not reach its idle loop in ${BOOT_TURNS} turns (at ${h8(disasm(r.pc))})`);
    this.note('uart', JSON.stringify(m.devices.uart.flush(2)));
    this.note('boot', `idle at ${h8(disasm(r.pc))} after ${st.insns} instructions`);
    cores.interleave = true;
    this.lab.lt.idle_steps.push(() => this.idle_step());
    // core 2's device accesses after its boot, by its context (a task's id, or 'interrupt' while the kernel's nesting
    // byte, KCB +28's pointer, is not 0): the first TASK_DEVICES of each, and the count; the kernel's own lock and
    // unlock of the ISC lock byte (0x50017bcb / 0x50017bd8, which its service calls and dispatch make) counted
    // apart, in run_locks
    const lockPcs = [D(0x50017BCB), D(0x50017BD8)];
    // run_trace: the hook, which core 3's (cpu3.mjs) calls before its own
    m.setMmioTrace(this.run_trace = (dir, a, v, w, name, cpu, err) => {
      if (cores.cur !== 2 || cpu !== 0) return;
      const sim = lab.sim, nest = sim.u8(sim.u32(KCB2 + 28));
      const tcb = nest ? 0 : sim.u32(sim.u32(KCB2 + 96));
      const key = nest ? 'interrupt' : tcb ? '0x' + (sim.u8(tcb + 16) | sim.u8(tcb + 17) << 8).toString(16) : '0x0';
      if (a >>> 0 === ISC_LOCK && lockPcs.includes(cores.regs()[9] >>> 0)) { this.run_locks.set(key, (this.run_locks.get(key) ?? 0) + 1); return; }
      let e = this.run_devices.get(key);
      if (!e) this.run_devices.set(key, e = { n: 0, first: [] });
      e.n += 1;
      if (e.first.length < TASK_DEVICES) e.first.push([dir ? 'W' : 'R', h8(a), h8(v), w, name, h8(disasm(cores.regs()[9])), err]);
    }, true);
  }
  // H-CPU2TASKS: each CPU 2 task of CPU2_STARTS started as its CPU 0 boot stage starts it, OlyTaSt(id) from CPU 0 (the
  // lab task, which waits while the start goes to core 2 natively: cpu_conn kind 9, CPUCONN2's proxy, act_tsk there)
  start_tasks(rows = CPU2_STARTS) { for (const row of rows) this.start_task(row); }
  // one row [id word, start site, entry, name, init site]: the module init the start site's stage calls before it (the
  // `call d32` at the init site, its target and frame read there; or null) natively on CPU 0, then OlyTaSt(id)
  start_task([word, site, entry, name, initSite = null]) {
    const lab = this.lab, k2 = new NativeKernel(lab, 2);
    {
      const b = lab.sim.read(word, 2), id = b[0] | b[1] << 8, s = lab.sim.read(runtime(site), 6);
      // the site: movhu (word),d0 (fc ac abs32), then exth d0 and the call of OlyTaSt (D)
      if (s[0] !== 0xFC || s[1] !== 0xAC || (s[2] | s[3] << 8 | s[4] << 16 | s[5] << 24) >>> 0 !== word >>> 0) {
        throw new FirmwareError(`H-CPU2TASKS: ${name}'s start site ${h8(site)} does not load the id word ${h8(word)}`);
      }
      if (id >> 12 !== 2 || k2.entry(id) !== entry || k2.state(id) !== 0x10) {
        throw new FirmwareError(`H-CPU2TASKS: ${name}'s task 0x${id.toString(16)} on CPU 2: entry ${h8(k2.entry(id) ?? 0)}, state 0x${k2.state(id).toString(16)}: not ${h8(entry)}, dormant`);
      }
      if (initSite !== null) {
        const c = lab.sim.read(runtime(initSite), 7);
        if (c[0] !== 0xDD) throw new FirmwareError(`H-CPU2TASKS: ${name}'s init site ${h8(initSite)} is not a call d32`);
        const init = disasm((runtime(initSite) + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0);
        lab.call(init, null, null, [c[5], c[6]], 200000);
        this.note('init', `H-CPU2TASKS: ${name}'s init ${h8(init)} (the call at ${h8(initSite)}) on CPU 0`);
      }
      const r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
      if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-CPU2TASKS: OlyTaSt(0x${id.toString(16)}) = ${r.d0 | 0}`);
      this.s.settle(`H-CPU2TASKS ${name}`);
      if ((k2.state(id) & 0xF) !== 4) throw new FirmwareError(`H-CPU2TASKS: ${name} (0x${id.toString(16)}) is ${k2.state(id)} after its start, not waiting`);
      this.tasks_started.push([`0x${id.toString(16)}`, name]);
      this.note('start', `H-CPU2TASKS: ${name} 0x${id.toString(16)} through OlyTaSt from CPU 0`);
      return id;
    }
  }
  // WB_MOV's queue, which TAKE's requests then go to natively (take.mjs cpu2_queue; docs/hle-gaps/4.6.md 4.6.32): the id
  // from the word its own receive loads, the one `movhu (abs32),d0` (fc ac) in the task's first WB_RECEIVE bytes (D).
  // The mutant no-wbmov: S-TAKEREQ answers them, as before
  take_route() {
    if (this.s.opts.mutant === 'no-wbmov') return;
    const [, , entry, name] = CPU2_STARTS[0], b = this.lab.sim.read(runtime(entry), WB_RECEIVE + 4), at = [];
    for (let k = 0; k < WB_RECEIVE - 1; k++) if (b[k] === 0xFC && b[k + 1] === 0xAC) at.push(k + 2);
    if (at.length !== 1) throw new FirmwareError(`H-CPU2TASKS: ${name} at ${h8(entry)} loads ${at.length} queue ids before its receive, not one`);
    const w = this.lab.sim.read(i32(b, at[0]) >>> 0, 2), q = w[0] | w[1] << 8;
    if (q >> 12 !== 2) throw new FirmwareError(`H-CPU2TASKS: ${name}'s queue 0x${q.toString(16)} is not one of CPU 2's`);
    this.take_queues.set(q, name);
  }
  // OSD_DRAW_CPU2's queue: under control camapp 3 the GUI's drawHistogram send goes to it natively; under camapp 1
  // and 2 it stays S-MODACK's, which draws it with this task's own code on the GUI's time (livehist.mjs): the bins the
  // request points at are S-TRAACK's answer. Where nothing answers getHistogramData they keep 0xdeadbeef, the fill the
  // task creation 0x5002cbe7..0x5002cbf8 writes into a new task's stack (X), and nothing is drawn. Core 2's stops
  // record each request it takes and its reply.
  osd_route() {
    const lab = this.lab, b = lab.sim.read(OSD_QUEUE_WORD, 2), q = b[0] | b[1] << 8;
    this.osd = { queue: q, routed: !!this.s.opts.camapp_native_tra, sent: 0, taken: [], replies: [], taken_n: 0, replies_n: 0 };   // taken, replies: the last ones (PlaySession.trim)
    const self = this, api16 = (api, a) => { const x = api.read(a, 2); return x[0] | x[1] << 8; };
    const add = new Map([
      [runtime(OSD_TAKEN), ['OSD_DRAW_CPU2 takes', (api) => {
        const sp = api.R[8] >>> 0, req = api.u32(sp + 84);
        const plane = req ? api.u32(req) : 0;
        self.osd.taken_n += 1;
        self.osd.taken.push({ reply_queue: api.u32(sp + 72), command: api.u32(sp + 80), req: h8(req), base: h8(plane ? api.u32(plane) : 0),
          x: req ? api16(api, req + 4) : 0, y: req ? api16(api, req + 6) : 0, w: req ? api16(api, req + 8) : 0, h: req ? api16(api, req + 10) : 0,
          n: req ? api16(api, req + 24) : 0, bins: h8(req ? api.u32(req + 12) : 0), scale: req ? api.u32(req + 20) : 0, lab_ns: self.lab.lab_time() });
        return 'step';
      }]],
      [runtime(OSD_REPLY), ['OSD_DRAW_CPU2 replies', (api) => {
        self.osd.replies_n += 1;
        self.osd.replies.push({ queue: api.R[0] & 0xffff, status: api16(api, api.R[6] >>> 0), lab_ns: self.lab.lab_time() });
        return 'step';
      }]]]);
    for (const [pc, e] of add) this.table.set(pc, e);
    this.cores.addStops([...add.keys()]);
    if (!this.osd.routed) return;
    const prev = lab._sync_send.bind(lab);
    lab._sync_send = (h, r) => {
      if ((r.d0 & 0xFFFF) !== q) return prev(h, r);
      if (disasm(r.mdr) !== OSD_SEND_RETURN) throw new FirmwareError(`--cpu2 native: a synchronous send to OSD_DRAW_CPU2's queue 0x${q.toString(16)} from ${h8(disasm(r.mdr))}, not the GUI's ${h8(OSD_SEND_RETURN)}`);
      this.osd.sent += 1;
      return lab.passthrough(r);
    };
  }
  // the idle step (LabTask.idle_steps): at CPU 0's idle point core 2 runs while it is awake, the other cores a turn
  // after each of its turns that did not end in its sleep (cores.mjs idleTurn); 'again' when it ran
  idle_step() {
    const cores = this.cores;
    if (!cores.runnable()) return false;
    const serve = cpu0_serve(this.lab);
    for (let k = 0; k < IDLE_TURNS; k++) {
      const r = cores.idleTurn(CPU2_QUANTUM, cores.second);
      if (r.kind === 'parked') throw new FirmwareError(`--cpu2 native: ${cores.state().parked}`);
      if (r.kind === 'halted') return k ? 'again' : false;           // asleep with a request it does not admit
      if (!cores.runnable()) { this.idle_runs += 1; return 'again'; }
      if (serve()) return 'again';                                    // H-CPU0SERVE
    }
    throw new FirmwareError(`--cpu2 native: core 2 ran ${IDLE_TURNS} turns at one idle point without sleeping (at ${h8(disasm(cores.state().pc))})`);
  }
  problem() {
    const st = this.cores.state();
    return st.parked ? `--cpu2 native: ${st.parked}` : null;
  }
  status() {
    const st = this.cores.state(), intc = this.lab.sim.m.devices.intc;
    return { ...st, pc: h8(disasm(st.pc)), boot: this.boot_result, started: this.started, posts: this.posts_n, idle_runs: this.idle_runs,
      presented: intc.log2.presented, accepted: intc.log2.accepted, kicks: intc.kicks.length, polled: this.polled, cpu0_link: this.cpu0_tids, tasks: this.tasks_started,
      osd: this.osd && { routed: this.osd.routed, sent: this.osd.sent, taken: this.osd.taken_n, replies: this.osd.replies_n } };
  }
}

// Bring up the CPU 0 end using this body's task table and proxy.
export function startCpuLink(session, entries, proxy) {
  const { lab } = session, tasks = new Map([...lab.nk.tasks()].map(([t, [e]]) => [t, e]));
  const tids = entries.map(([word, entry, name]) => {
    const b = lab.sim.read(word, 2), tid = b[0] | b[1] << 8;
    if (tasks.get(tid) !== entry || lab.nk.state(tid) !== 0x10) {
      throw new FirmwareError(`H-CPUCONN0: ${name}'s task ${tid} (the id word ${h8(word)}): entry ${h8(tasks.get(tid) ?? 0)}, state 0x${lab.nk.state(tid).toString(16)}: not ${h8(entry)}, dormant`);
    }
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== 0) throw new FirmwareError(`H-CPUCONN0: act_tsk(${tid}) = ${rc}`);
    return [tid, name];
  });
  lab.lt.allow.add(proxy);
  session.settle('H-CPUCONN0');
  const waiting = tids.filter(([t]) => (lab.nk.state(t) & 0xF) !== 4);
  if (waiting.length) throw new FirmwareError(`H-CPUCONN0: ${waiting.map(([, n]) => n).join(', ')} not waiting after the start`);
  return tids;
}
