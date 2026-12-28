// CPU 1 natively (--cpu1 auto, the default on E143, E146 and E147 where CPU 2 is native, or native; the addresses
// below are E143's; docs/hle-gaps/4.6.md 4.6.16, 4.6.17, 4.6.27): a further core of the machine (src/core/cores.mjs,
// the cores option's more: [..., 1]) run from CPU 1's entry through its kernel to its idle loop, then beside CPUs 0, 2
// (and 3) for the session, as CPU 2's (src/lab/cpu2.mjs) and CPU 3's (src/lab/cpu3.mjs), and the CPU 1 tasks of
// CPU1_STARTS and of the AV init started on it as CPU 0's boot stages start them, DBG_MESSAGE_CPU1 among them, with
// CPU 0's DBG_OUT (4.6.19). CPU 1's other tasks wait on a movie pipeline (AV_ON_DEMAND), the A53 (the ISC and wireless
// side, FILEISCAM) or the debug shells, and are not started (docs/hle-gaps/4.6.md 4.6.18).
//   H-CPU1RELEASE  core 1 out of reset at its entry 0x50008b7c (the run-time address CPU 0's reset head writes to
//                  0x98d00140), PSW 0, every register 0 (A-CPU2RESET's rule), after H-CPU2RELEASE has written the
//                  release flag 0xa3258360 and the tick magic 0x97f00088; and the watchdog magic (0x97f006fc) =
//                  0x77777777, which BOOT_CPU1 waits for (0x5003b5c3(0) at 0x50008cde) and which CPU 0's stage 0
//                  writes (0x5003b542(1) at 0x50024042) after its four SYS_WDT starts, code the lab does not run
//   H-CPU1CACHE    the entry's write of 16 to its cache-control word 0x98100408 (0x50008b95), skipped: no caches
//   K-BOOTSYNC1    (core 1) the boot ring 0x50015a61 returns at once (CPU 1 waits on 2, kicks 0, waits on 0, kicks
//                  2: CPU 2 has passed its own part, K-BOOTSYNC2, and CPU 0's lab skips it, K-BOOTSYNC)
//   K-STARTBITS    (core 1) the kernel-start barrier 0x50012367 natively, with the bits of CPUs 0, 2 and 3 set before
//                  core 1 sets its own (0xd into (u16)0x97f00000, which core 1's kernel entry cleared)
//   K-CFLUSH1      the kernel's cache flush 0x5004e68a returns at once on core 1 (as K-CFLUSH3)
//   H-CPU1POLL     the idle command loop's head 0x5003883a, as H-CPU2POLL, on CPU 1's halt word 0x97f000fc
//   H-CPU1SEG8     the overlay loader's one CPU 1 step, segment 8's (USTART_L2's CREQ(1, 0x50024eda, 8) at
//                  0x5002480d; H-CPU2LOADER stands in for USTART_L2): CPU 1 has no loader task of its own (its 97
//                  static tasks name none, D). The lab posts that step from CPU 0 with CREQ 0x50036120 after the
//                  stages' bits 0..6 (USTART_L2 waits for stage 7 first, D), and CPUCALL_CPU1 runs it natively: the
//                  highest-section word 0xa32df1fc = 8, the region set-up in the debug support block 0x99700000
//                  (A-DBGSUP), segment 8's six constructors (its table at run-time 0x617d0310, through the step's hook
//                  0x501e6124) and stage 8's bit (bit 7 of 0xa32df1f4) (docs/hle-gaps/4.6.md 4.6.17)
//   H-SEG910       USTART_L2's posts of segments 9 and 10's steps to CPU 0 (CREQ(0, 0x50024eda, 9) at 0x50024848
//                  after its wait for stage 8 at 0x5002483f, CREQ(0, 0x50024eda, 10) at 0x50024889 after segment 10's
//                  copy, D), made by the lab from the lab task on CPU 0 right after H-CPU1SEG8's step; CREQ to its
//                  own core calls the function at once (0x50036152..0x5003615b, D), where the camera's CPU 0 takes
//                  the post from CPU 2 in its CPUCALL task. The steps run natively: the highest-section word 9, then
//                  10; step 9's region set-up (A-DBGSUP, on CPU 0) and its empty constructor block 0x501e6102;
//                  step 10's 0x50039293 -> 0x50038e7a (the clock gate 0x50061b49(54, 1), the debug support units
//                  cleared and their regions set again, A-DBGSUP); stages 9's and 10's bits (bits 8 and 9), which
//                  S-STAGE9 no longer sets where they ran (docs/hle-gaps/4.6.md 4.6.21)
//   A-DBGSUP       the debug support block 0x99700000 (two units, 0x99700000 and 0x99700400, their register
//                  addresses in the table at 0x600943b8, the string "[DbgSup-function::sys_dbg_sup_setting]" after
//                  it, D) as a plain register file while the segment step runs: a read gives what was last written
//                  there, 0 before (the lab stub's allow window, src/dev/stub.mjs). Every read the step makes feeds
//                  only a write back to the block (read, and / or, write: 0x50039259, 0x5003946c, 0x500390fc..,
//                  D; E146 and E147 have a later version of these functions, which takes a semaphore of CPU 0's and
//                  whose reads feed only writes too, D, 4.6.27), so the lab sees no value of it; what the regions do
//                  (a check of accesses to the segments not loaded yet, from segment 9's start to segment 10's end, I)
//                  is not modelled. The window is closed after the step
//   A-CA53PWR      the A53's power domain and reset words as a device (src/dev/ca53.mjs): SYS_CA53_PWR_MNG's init
//                  0x5003cc38, run on CPU 0, switches the domain off (0x50064057(2, 0) -> 0x5006425d: bit 6 into
//                  0x98808048, then a loop while bit 6 of 0x9880804c is set, 0x5006426f..0x5006427b, no timeout, D):
//                  0x9880804c is the request pending, on the way on as on the way off, and the device serves a request
//                  at once. A later start of the A53 is a session's with --wifi native (src/lab/wifimgr.mjs)
//   H-CPU1AVM      USTART5's call of the AV middleware init 0x50527bcf (at 0x501ea3c2), made from the lab task on
//                  CPU 0 after C3D_UPDATE's start and run natively: its four inits, IRQs 303..306 attached to CPU 1 at
//                  level 5 (bank 1 +0x4bc..+0x4c8 = 0x20, the other banks 0), and its 25 starts (AVM_TASKS) on CPUs
//                  0, 1 and 2 through OlyTaSt, each task then waiting; no device access but the interrupt controller
//                  and the ISC lock (X)
//   H-CPU1TASKS    the CPU 1 tasks of CPU1_STARTS started as CPU 0's boot stages start them (the module init the
//                  stage calls before each start, natively on CPU 0, then OlyTaSt from the lab task: cpu_conn kind 9
//                  to CPU 1's CPUCONN, whose proxy for CPU 0 starts it there); the stages' other steps between are
//                  not run. A row whose task the body's block does not start is left out (FACE_BEAUTY on E146, E147).
//                  With them CPU 0's DBG_OUT (0x8095, entry 0x5012a5e8; stage 1's start at 0x50024931), the other end
//                  of DBG_MESSAGE_CPU1, before the CPU 1 starts: it prints each line it takes from CPU 0's debug buffer
//                  (the id word 0x60042d0a, which only DBG_MESSAGE_CPU1 writes) on the debug UART (src/dev/uart.mjs)
// Core 1's task starts are guarded (CPU1_TASKS; any other entry parks it), its cross-core calls recorded and run
// natively, its device accesses recorded by context, as core 2's and core 3's.
import { A, IMAGE_BASE, MODEL, isUnmapped } from '../fw/model.mjs';
import { BOARD } from '../fw/board.mjs';
import { taskStarts } from '../fw/facts-system.mjs';
import { kernelCpus } from '../fw/facts-ui.mjs';
import { coreStarts, coreRelease, cpu1Boot } from '../fw/facts-cores.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { runtime, disasm } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { NativeKernel } from './kernel.mjs';
import { startCpuLink, Cpu2, CPU2_QUANTUM, CPU2_TASKS, cpu0_serve } from './cpu2.mjs';
import { STUB } from './display.mjs';
import { DspLab } from './dspeng.mjs';
import { coreResetWatch } from './verdicts.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { i32, i16, pack } from '../util/bytes.mjs';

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
export const OLY_TA_ST = A(0x5002C546);
// CPU 0's CPUCONN proxy for a call from CPU 1 (cores spec 5.1: entries 0x5002cf2d/4d/6e/8f by source)
const CPU0_PROXY1 = A(0x5002CF4D);
// H-CPU1SEG8: the per-segment step (posted as its run-time address, a1 the segment), segment 8's constructor table
// (run-time; its hook 0x501e6124 calls its 24 / 4 entries, D), the step's highest-section word and the stages' ready word
const SEG_STEP = A(0x50024EDA), SEG = 8, SEG_HIGHEST = A(0xA32DF1FC), STAGE_WORD = A(0xA32DF1F4);
const SEG8_CTORS = A(0x617D0310), SEG8_COUNT = 6, CREQ = A(0x50036120), CREQ_FRAME = [0xF0, 0x38];   // USTART_L2's call at 0x5002480d
// H-SEG910: the segments whose steps USTART_L2 posts to CPU 0 after segment 8's (its calls at 0x50024848 and 0x50024889
// have 0x5002480d's frame, D), in that order
export const SEGS_AFTER8 = [9, 10];
// A-DBGSUP: the debug support block (its register table 0x600943b8 names 0x99700000..0x9970060c, D)
const DBGSUP = A(0x99700000), DBGSUP_SIZE = 0x800, STUB_ALLOW = 0x100, STUB_NALLOW = 32;
// H-CPU1AVM: the AV middleware init (USTART5's call at 0x501ea3c2: call d32 with mask 0, frame 4, D), and its starts in
// its order (0x50527c33..0x50527ecb, D): [id word, or null where the site loads the id as an immediate, core, entry,
// name]; the ids' cores and entries read in a session (X: each dormant there before). av_init reads the list from the
// block (src/fw/facts.mjs taskStarts) and the immediate with it: AVM_SCA's is 0x103f on E143 (0x50527cf0) and 0x103e on
// E146 and E147, whose CPU 1 has no FACE_BEAUTY and so one static task less before it (D, docs/hle-gaps/4.6.md 4.6.27)
export const AV_INIT = A(0x50527BCF), AV_INIT_SITE = A(0x501EA3C2);
const AVM_BACD = (word, entry, name) => [A(word), 1, A(entry), name];
export const AVM_TASKS = [
  [A(0x60042CF4), 0, A(0x50527EE1), 'AVM0'], [A(0x600435D0), 2, A(0x50527EE1), 'AVM2'], [A(0x600433AE), 1, A(0x50528D5B), 'AVM_CPUSW'],
  [A(0x60043472), 1, A(0x5052FDB1), 'AVM_MEDIAPATH_1'], [A(0x60043474), 1, A(0x5052FDB1), 'AVM_MEDIAPATH_2'], [A(0x600433B0), 1, A(0x5052A3B8), 'AVM_FILE'],
  [A(0x60042CF6), 0, A(0x5052AAAC), 'AVM_FILE_CPUSW'], [null, 1, A(0x5166B267), 'AVM_SCA'],
  AVM_BACD(0x6004343E, 0x5167F106, 'AVPI_VDE_BACD_TASK0'), AVM_BACD(0x60043440, 0x5167F13B, 'AVPI_VDE_BACD_TASK1'),
  AVM_BACD(0x60043442, 0x5167F171, 'AVPI_VDE_BACD_TASK2'), AVM_BACD(0x60043444, 0x5167F1A9, 'AVPI_VDE_BACD_TASK3'),
  AVM_BACD(0x60043446, 0x5167F1E1, 'AVPI_VDE_A_BACD_TASK0'), AVM_BACD(0x60043448, 0x5167F216, 'AVPI_VDE_A_BACD_TASK1'),
  AVM_BACD(0x6004344A, 0x5167F24E, 'AVPI_VDE_A_BACD_TASK2'), AVM_BACD(0x6004344C, 0x5167F284, 'AVPI_VDE_A_BACD_TASK3'),
  AVM_BACD(0x6004344E, 0x5168B0C0, 'AVPI_VEN_BACD_TASK0'), AVM_BACD(0x60043450, 0x5168B0F5, 'AVPI_VEN_BACD_TASK1'),
  AVM_BACD(0x60043452, 0x5168B12B, 'AVPI_VEN_BACD_TASK2'), AVM_BACD(0x60043454, 0x5168B163, 'AVPI_VEN_BACD_TASK3'),
  AVM_BACD(0x60043456, 0x5168B19B, 'AVPI_VEN_A_BACD_TASK0'), AVM_BACD(0x60043458, 0x5168B1D0, 'AVPI_VEN_A_BACD_TASK1'),
  AVM_BACD(0x6004345A, 0x5168B208, 'AVPI_VEN_A_BACD_TASK2'), AVM_BACD(0x6004345C, 0x5168B23E, 'AVPI_VEN_A_BACD_TASK3'),
  [A(0x60043470), 1, A(0x5175B108), 'AVM_MP4']];
// the IRQs the init attaches to CPU 1 (0x50053fcd(irq, 5, handler, 1) at 0x50527bf0..0x50527c2c, D)
export const AVM_IRQS = [303, 304, 305, 306];
// The callback words the handlers of IRQs 303..305 call through (run-time 0x61762d0d, 0x61762c9b, 0x61762cd4; 306's,
// 0x61762c98, is an empty retf): [irq, core 0's {fn, arg}, the other cores' {fn, arg}], each called only when its fn is
// not 0 (D 0x51741c7b..0x51741d25; IRQ 303's handler acks (0x995000b8) = 1 first). 0 after the AV init: nothing
// registers a callback before a codec opens (docs/hle-gaps/4.6.md 4.6.18)
export const AVM_IRQ_CALLBACKS = [[303, A(0x603956B4), A(0x6039626C)], [304, A(0x603957EC), A(0x603963A4)], [305, A(0x603957F4), A(0x603963AC)]];
// The AV back end's CPU 1 tasks that no boot stage starts: each is started on demand by an object of a movie
// pipeline (record or playback; docs/hle-gaps/4.6.md 4.6.18). The movie player's open starts AVMDL_THREADs and its
// play the sinks' clock, task 0x1040 (playmod.mjs H-MOVPSTART, 4.8.46, 4.8.57, X); no lab session starts the others.
// [the id word, name, the site that loads the id word (D: movhu (word),dn), the function it lies in]: AVMDL_THREAD00..20, the AV framework's
// thread pool 0x51669f44 (a 20-byte slot taken from the pool 0x603919a8, the slots from 0x60391804, gives the task
// (0x60043410) + its index, act_tsk 0x5000f879), called only from a module method (0x516d288a, in a vtable at
// run-time 0x617b7f58); 0x1040 by 0x5166a27a (act_tsk), once (the flag 0x63016ea4) from 0x5167c8da, under the AVPI
// audio and video sinks (CAvpiAsiAudioSink.cpp, CAvpiVsiVideoSink.cpp); MASTER_0, CORE_0..3 and CABAC_0..3 by
// VCLib's open 0x51730bec (VCLibIFErrorCheck.cpp), in this order, each through 0x516c9828 (act_tsk), then command 8
// to them (0x5172daa2). The pool's id words are the 21 halfwords from the first (one id after the other on every body, X),
// so each is the first one's place + 2 k (the port sees literals only, so A() of the sum has no place on another body)
const AVMDL = (k) => [A(0x60043410) + 2 * k, `AVMDL_THREAD${String(k).padStart(2, '0')}`, A(0x51669F7C), A(0x51669F44)];
const VCLIB = (word, name, site) => [A(word), name, A(site), A(0x51730BEC)];
export const AV_ON_DEMAND = [...Array(21).keys()].map(AVMDL).concat([[A(0x6004343C), 'task 0x1040', A(0x5166A27A), A(0x5166A27A)],
  VCLIB(0x6004345E, 'MASTER_0', 0x51730C3D), VCLIB(0x60043460, 'CORE_0', 0x51730C52), VCLIB(0x60043468, 'CABAC_0', 0x51730C67),
  VCLIB(0x60043462, 'CORE_1', 0x51730C79), VCLIB(0x6004346A, 'CABAC_1', 0x51730C8B), VCLIB(0x60043464, 'CORE_2', 0x51730C9D),
  VCLIB(0x6004346C, 'CABAC_2', 0x51730CAF), VCLIB(0x60043466, 'CORE_3', 0x51730CC1), VCLIB(0x6004346E, 'CABAC_3', 0x51730CD3)]);
// FILEISCAM's blocker: the ISC library's per-node records (0xea8 bytes each from 0xa3251704; byte +0 the current
// slot, +44 + 4 * slot a pointer to its u16 state, open when bits 0x3000 are 0x2000, which the library's init
// 0x50aa3b93 sets at 0x50aa4584). The init's one call (0x5003b715, in 0x5003b710) is posted to every core by the CA53
// start's 0x5003b696 (SYS_CA53_start 0x5003bd93), which only --wifi native reaches (docs/hle-gaps/4.6.md 4.6.18)
export const ISC_NODE_RECORDS = A(0xA3251704), ISC_NODE_SIZE = 0xEA8, ISC_INIT = A(0x50AA3B93), ISC_INIT_SITE = A(0x5003B715);
// DBG_MESSAGE_CPU1 (0x9023): started by USTART3 at 0x501e9ced (its mark 3_r, after F2C, before USTART4); it takes the
// 128-byte lines the other cores' task-context prints put in CPU 1's buffer (the id word 0x60043578, 0x50002d55's
// path 0x50002db1..0x50002dbf) and forwards each to CPU 0's buffer (0x60042d0a), which DBG_OUT prints; a
// row of CPU1_STARTS since 2026-12-13 (docs/hle-gaps/4.6.md 4.6.18, 4.6.19)
export const DBG_MESSAGE_START = [A(0x600433AC), A(0x501E9CED), A(0x5012A652), 'DBG_MESSAGE_CPU1', null];
// DBG_OUT's [id word, start site (stage 1, mark 1_6..1_e: movhu (0x60042cec),d0 then OlyTaSt), entry, name], D
export const DBG_OUT_START = [A(0x60042CEC), A(0x50024931), A(0x5012A5E8), 'DBG_OUT'];
// H-CPU1TASKS: the CPU 1 tasks CPU 0's boot stages start (cores spec 3.7; the OlyTaSt sites of the id words, D), in the
// boot's order, [task id word, its start site, entry, name, the site of the module init the stage calls before it, or
// null]: SYS_WDT_CPU1 (stage 0, 0x50023fef), the DSP request service's three tasks (USTART2 0x501e917a..0x501e91b0; the
// driver 0x504266fa drives the engine at 0x9d000000 + ch << 23 on a request, docs/hle-gaps/4.6.md 4.6.14; its init and
// the AF's job, src/lab/dspeng.mjs), the AF second stage's four (USTART3 0x501e9570..0x501e962d, after its AF module
// init 0x508bede6 at 0x501e9533, which sets the AF work buffers' bases 0xa33cf904.. (0x50953235) that FCS_IP_2NDCPU_SUB
// clears at its start), FACE_BEAUTY (USTART3's SDET stage, its init 0x50512a3c at 0x501e96c2), the GPU's C3D_EXE and
// C3D_UPDATE (USTART5 0x501ea1d9, 0x501ea1f4) and the A53's power manager SYS_CA53_PWR_MNG (USTART_L 0x500243b6 after
// its stage 8 wait 0x5002435c, its init 0x5003cc38 at 0x500243af, A-CA53PWR; its place among USTART5's
// starts, which also follow stage 8, is I). A body
// whose block starts no task of a row's name has not that task and the row is left out (boot_start): FACE_BEAUTY on
// E146 and E147, whose USTART3 has no face beauty stage (D; the addresses at src/fw/models.mjs FACE_BEAUTY_NONE)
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
  DBG_MESSAGE_START,
  [A(0x600433C2), A(0x501EA1D9), A(0x5101AA1C), 'C3D_EXE', null],
  [A(0x600433C6), A(0x501EA1F4), A(0x5101DC13), 'C3D_UPDATE', null],
  [A(0x600433F6), A(0x500243B6), A(0x5003C8F4), 'SYS_CA53_PWR_MNG', A(0x500243AF)]];
// the tasks' names in the log marks of their starts (src/fw/facts.mjs taskStarts), where they are not the lab's (D)
const START_NAMES = { SYS_WDT_CPU1: 'SYS_WDT1', FACE_BEAUTY: 'TSK_FACE_BEAUTY', DBG_MESSAGE_CPU1: 'DBG_MESS1', SYS_CA53_PWR_MNG: 'TSK_CA53PWR_MNGR' };
// the block's task starts by name, read once per block (the rule scans the whole block)
const startLists = new WeakMap();
export const startsFor = (img) => { if (!startLists.has(img)) startLists.set(img, ruleOf(img, `taskStarts ${OLY_TA_ST}`, () => taskStarts(img, OLY_TA_ST))); return startLists.get(img); };
// the task entries core 1 may start: its init task's starts (D 0x50008c36..0x50008cf5: act_tsk of the id words
// 0x60043404 / 06 and 0x600433d0), CPUCONN's proxies for a call from CPU 0, 2 or 3 (0x5002cf2d / 6e / 8f: each
// 0x5002d5fe(source), then 0x5002d4d5 and 0x500107e0, D; CPU 2's and CPU 3's since 2026-12-13, which a print of
// theirs takes into CPU 1's debug buffer, X), the tasks of CPU1_STARTS and the task
// C3D_EXE creates at its start (acre_tsk on CPU 1, entry 0x51787abd in segment 8, X)
export const CPU1_TASKS = new Map([[A(0x50008C36), 'BOOT_CPU1'], [A(0x5002CED4), 'CPUCONN1'], [A(0x500363EE), 'CPUCALL1'],
  [A(0x5002E2C1), 'CONTEST_CPU1'], [A(0x5002CF2D), 'CPUCONN proxy (CPU 0)'], [A(0x5002CF6E), 'CPUCONN proxy (CPU 2)'], [A(0x5002CF8F), 'CPUCONN proxy (CPU 3)'], [A(0x5003CDBC), 'SYS_WDT_CPU1'], [A(0x504266FA), 'DSP0..2'],
  [A(0x508F7603), 'FCS_IMG_2NDCPU_MAIN'], [A(0x50966BD2), 'FCS_IP_2'], [A(0x50966AC4), 'FCS_IP_2NDCPU_SUB'], [A(0x50963B4E), 'FCS_IP_RANGING_SUB'],
  [A(0x50512A46), 'FACE_BEAUTY'], [A(0x5101AA1C), 'C3D_EXE'], [A(0x51787ABD), 'C3D_EXE\'s task'], [A(0x5101DC13), 'C3D_UPDATE'],
  [A(0x5003C8F4), 'SYS_CA53_PWR_MNG']]);
// H-CPU1AVM: the AV init's CPU 1 tasks (AVM_MEDIAPATH_1 and _2 share an entry); DBG_MESSAGE_CPU1 (H-CPU1TASKS)
for (const [, core, entry, name] of AVM_TASKS) if (core === CORE) CPU1_TASKS.set(entry, CPU1_TASKS.has(entry) ? `${CPU1_TASKS.get(entry)}, ${name}` : name);
CPU1_TASKS.set(DBG_MESSAGE_START[2], DBG_MESSAGE_START[3]);
export const CPU1_STAND_INS = ['H-CPU1RELEASE', 'H-CPU1CACHE', 'K-BOOTSYNC1', 'K-STARTBITS', 'K-CFLUSH1', 'H-CPU1POLL', 'H-CPU1SEG8', 'H-SEG910', 'A-DBGSUP', 'H-CPU1TASKS', 'A-CA53PWR', 'H-CPU1AVM',
  'A-CPU2RESET', 'A-COREPAGE', 'A-COREID', 'A-INTERLEAVE', 'A-KICK', 'H-CPU2GATE'];
// (IDLE_TURNS: the demuxer's times of a movie at 59.94 pictures a second, 64-bit divisions in software (0x5166bebe),
// take core 1 2242 turns at one idle point, X)
const BOOT_TURNS = 200, IDLE_TURNS = 20000, DEVICE_LOG = 64, TASK_DEVICES = 8;

export class Cpu1 {
  constructor(session) {
    this.s = session; this.lab = session.lab; this.m = session.lab.sim.m; this.cores = this.m.cores;
    if (!this.cores || !this.cores.others.includes(CORE)) throw new FirmwareError('--cpu1 native: the machine has no core 1 (createMachine cores more)');
    if (!session.cpu2 && new.target !== Cpu1Alone) throw new FirmwareError('--cpu1 native: CPU 2 is not native (--cpu2 native): CPU 1\'s release and its link to CPU 0 follow CPU 2\'s');
    this.log = [];                   // [kind, detail]
    this.started = [];               // core 1's task starts [entry, name]
    this.posts = [];                 // core 1's cross-core calls (sys_callrequest, CREQ, cpu_conn), the last ones (PlaySession.trim)
    this.posts_n = 0;                // the posts, all of them
    this.devices = [];               // core 1's first device accesses [R/W, address, value, size, region, pc]
    this.run_devices = new Map();    // and after its boot, by context: {n, first}
    this.run_locks = new Map();      // the kernel's ISC lock byte's accesses after its boot, by context: count
    this.flushes = [];               // K-CFLUSH1: the callers
    this.tasks_started = [];         // H-CPU1TASKS: [id, name]
    this.tasks_absent = [];          // H-CPU1TASKS: the names of the rows this body's block starts no task of
    this.seg8 = [];                  // H-CPU1SEG8: the constructors run on core 1
    this.dbgsup = null;              // A-DBGSUP: the block's accesses during the step {reads, writes} by core
    this.segs_after8 = [];           // H-SEG910: [{n, word, highest, reads, writes}] for each step run on CPU 0
    this.av_tasks = [];              // H-CPU1AVM: [id, core, name] waiting after the init
    this.dbg_out = null;             // H-CPU1TASKS: DBG_OUT's id once started
    this.table = null;
    this.on_demand = new Map();      // the tasks a pipeline starts on demand, allowed beside CPU1_TASKS: entry -> name (playmod.mjs H-MOVPSTART, c3dnative.mjs H-C3DBOOT)
    this.polled = 0;
    this.idle_turns = IDLE_TURNS;    // the turns at one idle point after which a task that never sleeps stops the session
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
    t.set(D(0x50015A61), ['K-BOOTSYNC1', (api) => { self.note('skip', 'K-BOOTSYNC1: 0x50015a61'); return self.finish(api); }]);
    t.set(D(0x50012367), ['K-STARTBITS', (api) => {
      const v = api.read(STARTBITS, 2), w = (v[0] | v[1] << 8) | 0xd;
      api.write(STARTBITS, new Uint8Array([w & 0xff, w >> 8]));
      self.note('stand-in', `K-STARTBITS: (u16)0x97f00000 0x${(v[0] | v[1] << 8).toString(16)} -> 0x${w.toString(16)}`);
      return 'step';
    }]);
    coreResetWatch(this.lab, CORE, t);
    t.set(D(0x50017B86), ['kbreak', (api) => api.park(`core 1: kernel break(${api.R[0]}) from ${h8(disasm(api.R[11]))}`)]);
    t.set(D(0x5001258B), ['xcpu_wait', (api) => api.park(`core 1: inter-CPU handshake with CPU ${api.R[0]} from ${h8(disasm(api.R[11]))}`)]);
    const post = (name, fmt) => (api) => {
      self.posts_n += 1;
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
    // H-CPU1SEG8: segment 8's constructors, recorded as the step's hook enters each (run-time addresses, D)
    for (let i = 0; i < SEG8_COUNT; i++) {
      const fn = i32(this.lab.image, SEG8_CTORS - IMAGE_BASE + 4 * i) >>> 0;   // (the image: --loader native has not loaded it yet)
      t.set(fn, ['seg8_ctor', () => { self.seg8.push(h8(disasm(fn))); return 'step'; }]);
    }
    t.set(D(0x50011825), ['task_start', (api) => {
      const entry = disasm(api.R[6] >>> 0), name = CPU1_TASKS.get(entry) ?? self.on_demand.get(entry);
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
    const sim = this.lab.sim, nest = sim.u8(sim.u32(KCB1 + 28));
    const tcb = nest ? 0 : sim.u32(sim.u32(KCB1 + 96));
    const key = nest ? 'interrupt' : tcb ? '0x' + (sim.u8(tcb + 16) | sim.u8(tcb + 17) << 8).toString(16) : '0x0';
    if (a >>> 0 === ISC_LOCK && this.lock_pcs.includes(cores.regs(CORE)[9] >>> 0)) { this.run_locks.set(key, (this.run_locks.get(key) ?? 0) + 1); return; }
    let e = this.run_devices.get(key);
    if (!e) this.run_devices.set(key, e = { n: 0, first: [] });
    e.n += 1;
    if (e.first.length < TASK_DEVICES) e.first.push([dir ? 'W' : 'R', h8(a), h8(v), w, name, h8(disasm(cores.regs(CORE)[9])), err]);
  }
  // core 1 from its entry until it sleeps (BOOT_TURNS turns at most); core 2 is up (H-CPU2RELEASE wrote the words)
  boot() {
    this.boot_core();
    this.segment8();
    this.segments_after8();
    this.boot_tasks();
  }
  // H-CPU1TASKS: each task of CPU1_STARTS started as its CPU 0 boot stage starts it (cpu2.mjs start_task's rule);
  // CPU 0's DBG_OUT in its place, stage 1, after stage 0's SYS_WDT_CPU1 and before USTART2's DSP0
  boot_tasks() {
    const { loader } = this.s, [stage0, ...rest] = CPU1_STARTS.filter((row) => this.boot_start(row));
    this.start_task(stage0);
    this.start_dbg_out();
    for (const row of loader ? loader.split(rest)[0] : rest) this.start_task(row);
    if (!loader) this.av_init();
    this.dsp = new DspLab(this);                                        // H-DSPINIT, S-DSPLOAD (src/lab/dspeng.mjs)
  }
  boot_core() {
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
    } finally { m.setMmioTrace(prev, true); }
    const st = cores.state(CORE);
    this.boot_result = { kind: r.kind, pc: h8(disasm(r.pc)), turns: turns + 1, insns: st.insns, polling: st.polling };
    if (st.parked) throw new FirmwareError(`--cpu1 native: core 1's boot stopped: ${st.parked}`);
    if (r.kind !== 'halt') throw new FirmwareError(`--cpu1 native: core 1 did not reach its idle loop in ${BOOT_TURNS} turns (at ${h8(disasm(r.pc))})`);
    this.note('uart', JSON.stringify(m.devices.uart.flush(CORE)));
    this.note('boot', `idle at ${h8(disasm(r.pc))} after ${st.insns} instructions`);
    this.lab.lt.idle_steps.push(() => this.idle_step());
    // cpu2.run_trace is the hook the next core's (cpu3.mjs, when it boots after this one) chains, so it is ours now
    const run = (dir, a, v, w, name, cpu, err) => { if (prev) prev(dir, a, v, w, name, cpu, err); this.trace_run(dir, a, v, w, name, cpu, err); };
    cpu2.run_trace = run;
    m.setMmioTrace(run, true);
  }
  // --loader native: A-DBGSUP's window open from here to the returned function's call, the ten segments' steps in it
  // (src/lab/loader.mjs)
  open_dbgsup() {
    const { acc, close } = this.open_window('A-DBGSUP', DBGSUP, DBGSUP_SIZE);
    this.dbgsup = acc;
    return close;
  }
  // H-CPU1SEG8: the segment step posted from CPU 0 with CREQ(1, step, 8) as USTART_L2 posts it, run by CPUCALL_CPU1
  // in its task context, with A-DBGSUP's window open while it runs
  segment8() {
    const lab = this.lab, sim = lab.sim, m = this.m;
    const ready = sim.u32(STAGE_WORD), want = (1 << (SEG - 1)) - 1;
    if ((ready & want) !== want || (ready & (1 << (SEG - 1))) || sim.u32(SEG_HIGHEST) >= SEG) {
      throw new FirmwareError(`H-CPU1SEG8: the stage word ${h8(STAGE_WORD)} = ${h8(ready)}, the highest segment ${sim.u32(SEG_HIGHEST)}: not stages 1..7 alone`);
    }
    const acc = this.dbgsup = this.with_window('A-DBGSUP', DBGSUP, DBGSUP_SIZE, () => {
      const r = lab.call(CREQ, { d0: CORE, a0: runtime(SEG_STEP), a1: SEG }, null, CREQ_FRAME, 200000);
      if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-CPU1SEG8: CREQ(1, ${h8(SEG_STEP)}, ${SEG}) = ${r.d0 | 0}`);
      this.s.settle('H-CPU1SEG8');
    });
    const p = this.problem();
    if (p) throw new FirmwareError(`H-CPU1SEG8: the segment step: ${p}`);
    const ctors = [...Array(SEG8_COUNT).keys()].map((i) => h8(disasm(sim.u32(SEG8_CTORS + 4 * i))));
    if (acc.reads[0] || acc.writes[0]) throw new FirmwareError(`A-DBGSUP: CPU 0 accessed the block during the step (${acc.reads[0]} reads, ${acc.writes[0]} writes)`);
    if (JSON.stringify(this.seg8) !== JSON.stringify(ctors) || sim.u32(SEG_HIGHEST) !== SEG || !(sim.u32(STAGE_WORD) & (1 << (SEG - 1)))) {
      throw new FirmwareError(`H-CPU1SEG8: after the step the constructors run ${this.seg8}, the highest segment ${sim.u32(SEG_HIGHEST)}, the stage word ${h8(sim.u32(STAGE_WORD))}`);
    }
    this.note('stand-in', `H-CPU1SEG8: segment 8's step on CPU 1: its ${SEG8_COUNT} constructors (${this.seg8.join(', ')}), the stage word ${h8(ready)} -> ${h8(sim.u32(STAGE_WORD))}`);
    this.note('stand-in', `A-DBGSUP: ${acc.reads[CORE]} reads and ${acc.writes[CORE]} writes of the block ${h8(DBGSUP)} by core 1`);
  }
  // H-SEG910: segments 9 and 10's steps posted to CPU 0 with CREQ(0, step, n) after segment 8's, as USTART_L2 posts
  // them after its wait for stage 8, each run natively with A-DBGSUP's window open; mutant 'no-seg910' leaves them out
  // (a negative control: S-STAGE9 then sets bit 8 at camapp 3's start, bit 9 stays clear)
  segments_after8() {
    if (this.s.opts.mutant === 'no-seg910') return;
    const sim = this.lab.sim;
    for (const n of SEGS_AFTER8) {
      const ready = sim.u32(STAGE_WORD), want = (1 << (n - 1)) - 1;
      if (ready !== want || sim.u32(SEG_HIGHEST) !== n - 1) {
        throw new FirmwareError(`H-SEG910: before segment ${n}'s step the stage word ${h8(STAGE_WORD)} = ${h8(ready)}, the highest segment ${sim.u32(SEG_HIGHEST)}: not stages 1..${n - 1} alone`);
      }
      const acc = this.with_window('A-DBGSUP', DBGSUP, DBGSUP_SIZE, () => {
        const r = this.lab.call(CREQ, { d0: 0, a0: runtime(SEG_STEP), a1: n }, null, CREQ_FRAME, 200000);
        if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-SEG910: CREQ(0, ${h8(SEG_STEP)}, ${n}) = ${r.d0 | 0}`);
        this.s.settle(`H-SEG910 ${n}`);
      });
      const p = this.problem();
      if (p) throw new FirmwareError(`H-SEG910: segment ${n}'s step: ${p}`);
      if (acc.reads.some((k, c) => c !== 0 && k) || acc.writes.some((k, c) => c !== 0 && k)) throw new FirmwareError(`A-DBGSUP: another core than CPU 0 accessed the block during segment ${n}'s step`);
      const word = sim.u32(STAGE_WORD), highest = sim.u32(SEG_HIGHEST);
      if (word !== ((1 << n) - 1) >>> 0 || highest !== n) {
        throw new FirmwareError(`H-SEG910: after segment ${n}'s step the stage word ${h8(word)}, the highest segment ${highest}`);
      }
      this.segs_after8.push({ n, word, highest, reads: acc.reads[0], writes: acc.writes[0] });
      this.note('stand-in', `H-SEG910: segment ${n}'s step on CPU 0: the stage word ${h8(ready)} -> ${h8(word)}; A-DBGSUP: ${acc.reads[0]} reads and ${acc.writes[0]} writes of the block ${h8(DBGSUP)} by CPU 0`);
    }
  }
  // the lab stub's allow window [base, base + size) open while fn runs (A-DBGSUP) and closed after: an access
  // there reads what was last written (0 before) and keeps a write (src/dev/stub.mjs); {reads, writes} by core
  with_window(tag, base, size, fn) {
    const { acc, close } = this.open_window(tag, base, size);
    try { fn(); } finally { close(); }
    return acc;
  }
  open_window(tag, base, size) {
    const sim = this.lab.sim, m = this.m, cores = this.cores;
    let slot = -1;
    for (let i = 0; i < STUB_NALLOW && slot < 0; i++) if (!(sim.u32(STUB + STUB_ALLOW + 12 * i + 8) & 1)) slot = i;
    if (slot < 0) throw new FirmwareError(`${tag}: the lab stub's allow table is full`);
    const at = STUB + STUB_ALLOW + 12 * slot, prev = this.s.cpu2.run_trace, acc = { reads: [0, 0, 0, 0], writes: [0, 0, 0, 0] };
    sim.write(at, pack('<III', base, size, 1));
    // run_trace too: a core that boots while the window is open (--loader native: core 3) chains the count, which then
    // stays in its chain and is over at the close
    let open = true;
    const { cpu2 } = this.s, trace = (dir, a, v, w, name, cpu, err) => {
      if (prev) prev(dir, a, v, w, name, cpu, err);
      if (open && (a >>> 0) >= base && (a >>> 0) < base + size && cpu === 0) (dir ? acc.writes : acc.reads)[cores.cur] += 1;
    };
    m.setMmioTrace(cpu2.run_trace = trace);
    return { acc, close: () => {
      open = false;
      sim.write(at, pack('<III', 0, 0, 0));
      if (cpu2.run_trace === trace) m.setMmioTrace(cpu2.run_trace = prev, true);
    } };
  }
  // H-CPU1AVM: the AV middleware init on CPU 0 as USTART5 calls it, its starts allowed on their cores
  av_init() {
    const lab = this.lab, sim = lab.sim, ks = new Map();
    const kernel = (core) => { if (!ks.has(core)) ks.set(core, new NativeKernel(lab, core)); return ks.get(core); };
    // the init's own starts: AVM_TASKS in its order, one after the other, and no further one
    const starts = startsFor(lab.image), from = starts.findIndex((x) => x.site >= AV_INIT), own = starts.slice(from, from + AVM_TASKS.length);
    const off = AVM_TASKS.findIndex(([word, , , name], i) => own[i]?.name !== name || own[i].word !== word || (i > 0 && own[i].site !== own[i - 1].next));
    if (from < 0 || off >= 0) throw new FirmwareError(`H-CPU1AVM: the init ${h8(AV_INIT)}'s start ${off} is ${own[off] ? `${own[off].name} at ${h8(own[off].site)}` : 'none'}, not ${AVM_TASKS[Math.max(off, 0)][3]}`);
    if (starts[from + own.length]?.site === own.at(-1).next) throw new FirmwareError(`H-CPU1AVM: the init ${h8(AV_INIT)} starts ${starts[from + own.length].name} after ${own.at(-1).name}, which is not read`);
    const ids = AVM_TASKS.map(([word, core, entry, name], i) => {
      const id = word !== null ? (() => { const b = sim.read(word, 2); return b[0] | b[1] << 8; })() : own[i].id, k = kernel(core);
      if (((id >> 12) & 3) !== core || k.entry(id) !== entry || k.state(id) !== 0x10) {
        throw new FirmwareError(`H-CPU1AVM: ${name}'s task 0x${id.toString(16)} on CPU ${core}: entry ${h8(k.entry(id) ?? 0)}, state 0x${k.state(id).toString(16)}: not ${h8(entry)}, dormant`);
      }
      return id;
    });
    const c = sim.read(runtime(AV_INIT_SITE), 7);
    if (c[0] !== 0xDD || disasm((runtime(AV_INIT_SITE) + i32(c, 1)) >>> 0) !== AV_INIT) throw new FirmwareError(`H-CPU1AVM: ${h8(AV_INIT_SITE)} is not the call of ${h8(AV_INIT)}`);
    const cpu2 = AVM_TASKS.filter(([, core]) => core === 2).map(([, , entry, name]) => [entry, name]).filter(([e]) => !CPU2_TASKS.has(e));
    for (const [, core, entry] of AVM_TASKS) if (core === 0) lab.lt.allow.add(entry);
    for (const [e, n] of cpu2) CPU2_TASKS.set(e, n);
    try {
      lab.call(AV_INIT, null, null, [c[5], c[6]], 2000000);
      this.s.settle('H-CPU1AVM');
    } finally { for (const [e] of cpu2) CPU2_TASKS.delete(e); }
    const p = this.problem() ?? this.s.cpu2.problem?.();
    if (p) throw new FirmwareError(`H-CPU1AVM: ${p}`);
    const bad = AVM_TASKS.map(([, core, , name], i) => [name, kernel(core).state(ids[i])]).filter(([, st]) => (st & 0xF) !== 4);
    if (bad.length) throw new FirmwareError(`H-CPU1AVM: after the init not waiting: ${JSON.stringify(bad)}`);
    this.av_tasks = AVM_TASKS.map(([, core, , name], i) => [`0x${ids[i].toString(16)}`, core, name]);
    this.note('init', `H-CPU1AVM: the AV init ${h8(AV_INIT)} on CPU 0, ${ids.length} tasks waiting (CPU 0 ${AVM_TASKS.filter(([, k]) => k === 0).length}, CPU 1 ${AVM_TASKS.filter(([, k]) => k === 1).length}, CPU 2 ${AVM_TASKS.filter(([, k]) => k === 2).length})`);
  }
  // --loader native: USTART5's starts (and SYS_CA53_PWR_MNG's, which follows a wait for stage 8), once every section is
  // loaded (src/lab/play.mjs, after the application's start)
  late_tasks() {
    for (const row of this.s.loader.split(CPU1_STARTS.filter(([, , , name]) => !this.tasks_absent.includes(name)))[1]) this.start_task(row);
    this.av_init();
  }
  // whether this body's boot starts a row's task: the block's one start of its name is the row's site and word; a block
  // with no start of the name has not the task, which the port leaves unplaced too (src/fw/models.mjs overrides)
  boot_start([word, site, , name]) {
    const own = START_NAMES[name] ?? name, hits = startsFor(this.lab.image).filter((x) => x.name === own);
    if (!hits.length && isUnmapped(site)) {
      this.tasks_absent.push(name);
      this.note('absent', `H-CPU1TASKS: ${name}: ${MODEL}'s block starts no task "${own}"`);
      return false;
    }
    if (hits.length !== 1 || hits[0].site !== site || hits[0].word !== word) {
      throw new FirmwareError(`H-CPU1TASKS: ${name}: the block starts "${own}" at ${hits.map((x) => h8(x.site)).join(', ') || 'no site'}, not once at ${h8(site)} by the id word ${h8(word)}`);
    }
    return true;
  }
  // H-CPU1TASKS: DBG_OUT started on CPU 0 through OlyTaSt from the lab task
  start_dbg_out() {
    const lab = this.lab, sim = lab.sim, k0 = new NativeKernel(lab, 0), [word, site, entry, name] = DBG_OUT_START;
    const b = sim.read(word, 2), id = b[0] | b[1] << 8, s = sim.read(runtime(site), 6);
    if (s[0] !== 0xFC || s[1] !== 0xAC || (s[2] | s[3] << 8 | s[4] << 16 | s[5] << 24) >>> 0 !== word >>> 0) {
      throw new FirmwareError(`H-CPU1TASKS: ${name}'s start site ${h8(site)} does not load the id word ${h8(word)}`);
    }
    if (((id >> 12) & 3) !== 0 || k0.entry(id) !== entry || k0.state(id) !== 0x10) {
      throw new FirmwareError(`H-CPU1TASKS: ${name}'s task 0x${id.toString(16)} on CPU 0: entry ${h8(k0.entry(id) ?? 0)}, state 0x${k0.state(id).toString(16)}: not ${h8(entry)}, dormant`);
    }
    lab.lt.allow.add(entry);
    const r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
    if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-CPU1TASKS: OlyTaSt(0x${id.toString(16)}) = ${r.d0 | 0}`);
    this.s.settle(`H-CPU1TASKS ${name}`);
    if ((k0.state(id) & 0xF) !== 4) throw new FirmwareError(`H-CPU1TASKS: ${name} (0x${id.toString(16)}) is ${k0.state(id)} after its start, not waiting`);
    this.dbg_out = id;
    this.note('start', `H-CPU1TASKS: ${name} 0x${id.toString(16)} through OlyTaSt on CPU 0`);
    return id;
  }
  start_task([word, site, entry, name, initSite = null]) {
    const lab = this.lab, k1 = new NativeKernel(lab, CORE);
    const b = lab.sim.read(word, 2), id = b[0] | b[1] << 8, s = lab.sim.read(runtime(site), 6);
    // the site: movhu (word),d0 (fc ac abs32), then exth d0 and the call of OlyTaSt (D)
    if (s[0] !== 0xFC || s[1] !== 0xAC || (s[2] | s[3] << 8 | s[4] << 16 | s[5] << 24) >>> 0 !== word >>> 0) {
      throw new FirmwareError(`H-CPU1TASKS: ${name}'s start site ${h8(site)} does not load the id word ${h8(word)}`);
    }
    if (((id >> 12) & 3) !== CORE || k1.entry(id) !== entry || k1.state(id) !== 0x10) {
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
  // more stops for core 1 after its boot (another module's seam): [run-time pc, name, handler(api)]
  add_stops(rows) {
    for (const [pc, name, fn] of rows) {
      if (this.table.has(pc)) throw new FirmwareError(`cpu1: a second stop at ${h8(disasm(pc))} (${name}; ${this.table.get(pc)[0]})`);
      this.table.set(pc, [name, fn]);
    }
    this.cores.addStops(rows.map(([pc]) => pc), CORE);
  }
  // the idle step: at CPU 0's idle point core 1 runs while it is awake, the other cores a turn after each of its
  // turns that did not end in its sleep (cores.mjs idleTurn); 'again' when it ran
  idle_step() {
    const cores = this.cores;
    if (!cores.runnable(CORE)) return false;
    const serve = cpu0_serve(this.lab);
    for (let k = 0; k < this.idle_turns; k++) {
      const r = cores.idleTurn(CPU2_QUANTUM, CORE);
      if (r.kind === 'parked') throw new FirmwareError(this.problem());
      if (r.kind === 'halted') return k ? 'again' : false;
      if (!cores.runnable(CORE)) { this.idle_runs += 1; return 'again'; }
      if (serve()) return 'again';                                    // H-CPU0SERVE (cpu2.mjs)
    }
    throw new FirmwareError(`--cpu1 native: core 1 ran ${this.idle_turns} turns at one idle point without sleeping (at ${h8(disasm(cores.state(CORE).pc))})${this.s.camapp?.play_native?.movie?.endless() ?? ''}`);
  }
  problem() {
    const st = this.cores.state(CORE);
    if (!st.parked) return null;
    // the device's own reason: the movie decoder's operation (src/dev/vdec.mjs), or the C3D core's model stopped at this (--c3d model, c3dnative.mjs)
    const vdec = this.m.devices.vdec?.refused?.why, c3d = this.m.devices.c3d?.refused;
    return `--cpu1 native: ${st.parked}${vdec ? ` (${vdec})` : ''}${c3d ? ` (the C3D core's model refused: ${c3d})` : ''}`;
  }
  status() {
    const st = this.cores.state(CORE), e = this.lab.sim.m.devices.intc.secOf(CORE);
    return { ...st, pc: h8(disasm(st.pc)), boot: this.boot_result, started: this.started, posts: this.posts_n, idle_runs: this.idle_runs,
      presented: e.log.presented, accepted: e.log.accepted, polled: this.polled, seg8: this.seg8.length, tasks: this.tasks_started, av_tasks: this.av_tasks.length, flushes: this.flushes.length };
  }
}

// CPU 1 on its own, without a native CPU 2 (--cpu1 native on E137 1.7, E144 1.2 and E148 1.1; docs/hle-gaps/4.6.md
// 4.6.39). Its places are the block's own, read by rules (src/fw/facts-cores.mjs), and the
// kernel's come through the port.
//   H-CPU1ALONE    CPU 0's side as its boot leaves it for CPU 1: its two link tasks started (H-CPUCONN0), its three
//                  ready words in the shared SRAM, and the head's release word where CPU 1's entry waits for it (E144
//                  and E148; E137's does not read it). On core 1 stepped over: the entry's cache control, the UART
//                  marks, and the fill of the static data, which in the lab holds what CPU 0's start has already
//                  written: only that one fill, over that range, once. CPU 2 stays stood in (S-CPU2): CPU 1 sets the
//                  word it waits for by itself, and the lab never does
// Core 1's own page is 0x47000000 here (the cores option local, play.mjs), CPU 1's early stack and the code it copies
// there (A-COREPAGE's row). Set by hand, the same on the three: the offsets in the shared SRAM (BOARD.sram) of CPU 0's
// ready words, of CPU 2's and of the kernel's words, and that page
export const CPU1_ALONE = ['E137', 'E144', 'E148'];
export const CPU1_ALONE_STAND_INS = ['H-CPU1ALONE', 'H-CPUCONN0', 'K-BOOTSYNC1', 'K-STARTBITS', 'K-CFLUSH1', 'A-CPU2RESET', 'A-COREPAGE', 'A-COREID',
  'A-INTERLEAVE', 'H-CPU2GATE'];
const SHARED = BOARD.sram, CPU2_READY = SHARED + 0x48;
// CPU 0's ready words: BOOT_CPU1 waits for each (D)
const CPU0_READY = [[SHARED + 0x44, MAGIC], [SHARED + 0x6fc, MAGIC], [SHARED + 0x4c, 1]];
// the DRAM's cached view, and what its uncached one is above it (src/machine.mjs)
const DRAM = 0x60000000, UNCACHED = 0x40000000;
const BOOT_ORDER = 'BOOT_CPU1 CPUCONN1 CPUCALL1 CONTEST_CPU1';
const CPUCONN = A(0x5002CED4);          // every CPU's CPUCONN task
// The word to set to 1 for a CPU whose entry waits on the reset head's release word (src/fw/facts-cores.mjs coreRelease), or null
// where that entry does not read it. A 1 lets go only an entry that waits until the word is not 0; the other way round (CPU
// 2 of E118, E120 and E122) it would hold it there, so any other wait is refused
export function releaseBy1(release, cpu) {
  const row = release.waits.find((w) => w.cpu === cpu);
  if (!row) return null;
  if (row.until !== 'nonzero') throw new FirmwareError(`H-CPU1ALONE: CPU ${cpu}'s entry waits on ${h8(release.word)} until it is ${row.until === 'zero' ? '0' : row.until}, and the lab sets it to 1`);
  return release.word;
}
export class Cpu1Alone extends Cpu1 {
  // the names of the tasks core 1's kernel may start, by entry: BOOT_CPU1 and the three it starts, their entries from
  // its kernel's task table, each the one the rules or the port name for it: CPUCONN, CPU 1's CPUCALL task by its queue's
  // name, and the first of the two contest tasks
  own_tasks() {
    const { at, lab } = this, k = new NativeKernel(lab, CORE), names = ['CPUCONN1', 'CPUCALL1', 'CONTEST_CPU1'];
    const out = new Map([[at.boot, 'BOOT_CPU1']]);
    at.tasks.forEach((word, i) => {
      const b = lab.sim.read(word, 2), id = b[0] | b[1] << 8, entry = k.entry(id);
      const want = [CPUCONN, at.call_tasks[CORE], at.contest[0]][i];
      if (((id >> 12) & 3) !== CORE) throw new FirmwareError(`H-CPU1ALONE: ${names[i]}'s task 0x${id.toString(16)} (the id word ${h8(word)}), a task of CPU ${(id >> 12) & 3}`);
      if (!entry || entry !== want || out.has(entry)) throw new FirmwareError(`H-CPU1ALONE: ${names[i]}'s task 0x${id.toString(16)} (the id word ${h8(word)}): entry ${h8(entry ?? 0)}, not CPU 1's ${h8(want)}`);
      out.set(entry, names[i]);
    });
    return out;
  }
  stops() {
    const stops = new Map(), P = this.at;
    const at = (pc, fn) => stops.set(runtime(pc), fn);
    at(P.cache_control, ({ R }) => { R[9] += 4; return 'go'; });
    at(P.uart, (api) => this.finish(api));
    at(P.clear, (api) => {
      const [from, to] = api.R;
      if (from >>> 0 !== P.cleared[0] || to >>> 0 !== P.cleared[1] || this.clears !== 0) return api.park(`unexpected CPU 1 clear ${h8(from >>> 0)}..${h8(to >>> 0)}`);
      this.clears++;
      return this.finish(api);
    });
    at(A(0x50015A61), (api) => this.finish(api)); // kernel boot barrier
    at(A(0x50012367), (api) => {
      const bits = api.read(SHARED, 2);
      api.write(SHARED, Uint8Array.of(bits[0] | 5, bits[1])); // CPUs 0 and 2
      return 'step';
    });
    at(A(0x50017B86), (api) => api.park('CPU 1 kernel break'));
    at(A(0x5001258B), (api) => api.park('unexpected CPU 1 cross-core wait'));
    at(K_CFLUSH, (api) => { if (this.flushes.length < 64) this.flushes.push(api.R[11]); return this.finish(api); });
    at(A(0x50011825), (api) => {
      const entry = disasm(api.R[6]), name = (this.tasks ??= this.own_tasks()).get(entry) ?? this.on_demand.get(entry);
      if (!name) return api.park('unknown CPU 1 task ' + h8(entry));
      this.started.push([h8(entry), name]);
      return 'step';
    });
    at(P.loop, () => { this.entered = true; return 'step'; });
    at(P.pass, () => { this.passes++; return 'step'; });
    // the reset request, as on every other native core: its table has [name, handler] rows, this one handlers
    const watch = new Map();
    coreResetWatch(this.lab, CORE, watch);
    for (const [pc, [, fn]] of watch) stops.set(pc, fn);
    return stops;
  }
  boot() {
    const { lab, cores } = this, sim = lab.sim;
    if (!CPU1_ALONE.includes(MODEL)) throw new FirmwareError(`H-CPU1ALONE: not run on ${MODEL} (${CPU1_ALONE.join(', ')})`);
    const img = lab.image, cpus = ruleOf(img, 'kernelCpus', () => kernelCpus(img)), starts = ruleOf(img, `coreStarts ${cpus}`, () => coreStarts(img, cpus));
    const release = ruleOf(img, `coreRelease ${cpus}`, () => coreRelease(img, starts));
    if (!release) throw new FirmwareError('H-CPU1ALONE: the reset head has no release word (src/fw/facts-cores.mjs coreRelease)');
    const P = this.at = ruleOf(img, `cpu1Boot ${cpus}`, () => cpu1Boot(img, starts, cpus));
    if (P.ready !== CPU2_READY) throw new FirmwareError(`H-CPU1ALONE: BOOT_CPU1 sets ${h8(P.ready)}, not ${h8(CPU2_READY)}`);
    this.standIns = [...CPU1_ALONE_STAND_INS];       // the session's own: what it runs later adds rows
    this.clears = this.passes = 0;
    this.entered = false;
    // what can be refused before anything of CPU 0's is started or written
    if (!lab.queue_bind) throw new FirmwareError('--cpu1 native: the queue bind tables are not set (H-QUEUEBIND, the mutant no-queuebind)');
    // the fill to step over is all in this body's DRAM, and the command loop's word is in the uncached DRAM after the
    // image, and not one the lab writes itself (the release word, by either address)
    const end = DRAM + BOARD.dram_size, idle = P.idle - UNCACHED;
    if (P.cleared[0] < DRAM || P.cleared[1] > end) throw new FirmwareError(`H-CPU1ALONE: init's fill ${h8(P.cleared[0])}..${h8(P.cleared[1])} is not inside the DRAM (to ${h8(end)})`);
    if (idle < IMAGE_BASE + lab.image.length || idle + 4 > end || [release.word, release.word - UNCACHED].includes(idle)) {
      throw new FirmwareError(`H-CPU1ALONE: the command loop's word ${h8(P.idle)} is not one of the uncached DRAM's that only CPU 1 sets`);
    }
    if (sim.u32(P.ready) || sim.u32(P.idle)) throw new FirmwareError('CPU 1 startup markers already set');
    // the release word only where CPU 1's entry spins on it: 1, as the head's second store writes
    this.released = releaseBy1(release, CORE);
    const inputs = [...CPU0_READY, ...(this.released === null ? [] : [[this.released, 1]])];
    const check = () => { for (const [a, value] of inputs) if (sim.u32(a) && sim.u32(a) !== value) throw new FirmwareError('unexpected CPU 0 input at ' + h8(a)); };
    check();
    this.cpu0_tids = startCpuLink(this.s, [[P.link[0], CPUCONN, 'CPUCONN_CPU0'], [P.link[1], P.call_tasks[0], 'CPUCALL_CPU0']], CPU0_PROXY1);
    check();
    for (const [a, value] of inputs) sim.word(a, value);
    const stops = this.stopTable = this.stops();
    cores.onStops[CORE] = (pc, api) => stops.get(pc)?.(api) ?? api.park('unknown CPU 1 stop');
    cores.start(starts[0].entry, 0, { stops: [...stops.keys()],
      halts: [D(0x5002C75B), ...P.halts.map(runtime), D(0x500159F3), D(0x50015A0B)] }, CORE);
    for (let i = 0; i < BOOT_TURNS; i++) {
      const r = cores.turn(CPU2_QUANTUM * 50, CORE);
      if (r.kind !== 'limit') break;
    }
    const st = cores.state(CORE);
    // The first kernel sleep precedes the idle command loop. Only a later
    // turn (after CPU 0 has progressed) can confirm that loop's announcement.
    this.boot_result = { pc: h8(disasm(st.pc)), insns: st.insns, released: sim.u32(P.ready), idle: sim.u32(P.idle),
      kcb: sim.u32(SHARED + 8), started: this.started.slice(), passes: this.passes, clears: this.clears };
    // the kernel's idle spin (0x500159f3), after BOOT_CPU1 and its three starts in their order
    const ran = this.started.map(([, name]) => name).join(' ');
    if (st.parked || !st.halted || (st.pc >>> 0) !== D(0x500159F3) || ran !== BOOT_ORDER || this.clears !== 1 ||
        sim.u32(P.ready) !== MAGIC || !sim.u32(SHARED + 8)) {
      throw new FirmwareError('CPU 1 boot incomplete: ' + (st.parked ?? '') + JSON.stringify(this.boot_result));
    }
    cores.interleave = true;
    lab.lt.idle_steps.push(() => this.idle_step());
  }
  // a further stop of core 1's, at a run-time address with none
  add_stop(pc, fn) {
    if (this.stopTable.has(pc)) throw new FirmwareError(`H-CPU1ALONE: core 1 stops at ${h8(disasm(pc))} already`);
    this.stopTable.set(pc, fn);
    this.cores.addStops([pc], CORE);
  }
  // at the end of CPU 0's start (play.mjs play_bring_up), whose turns take core 1 on from its first idle halt: it is in
  // its command loop, which has set its word and gone round at least once
  confirm() {
    const why = this.problem(), idle = this.lab.sim.u32(this.at.idle);
    if (why) throw new FirmwareError(why);
    if (!this.entered || this.passes < 1 || idle !== MAGIC) {
      throw new FirmwareError(`H-CPU1ALONE: CPU 1 did not reach its command loop in the start: ${this.passes} passes, its word ${h8(this.at.idle)} = ${h8(idle)}, at ${this.status().pc}`);
    }
  }
}
