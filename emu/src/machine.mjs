// The OM-Emu board and its debugger API. The API follows the GDB remote protocol's packets: registers 'g'/'G',
// breakpoints Z0/z0, continue 'c' (main-loop visits, interrupt acceptance before the breakpoint check), single step
// 's' (no breakpoint, no interrupt), debugger memory 'm'/'M'. One machine per realm: createMachine() replaces the
// previous one, whose object then refuses every call.
import { BOARD, boardKnows } from './fw/board.mjs';
import { IMAGE_BASE, MODEL, MODEL_INFO } from './fw/model.mjs';
import { FACTS } from './fw/ports.mjs';
import * as mem from './core/mem.mjs';
import { Fault, Unported, K_RAM, K_ROM, K_ROMD, K_MMIO, BUS, addRegion, allocWindow } from './core/mem.mjs';
import { R, S, SP, PC, PSW, MDR, UNDEF, HAZ, HI, UC, UD, UV, resetCpu, execInterrupt, getRegs, setRegs, limitFault, trapLines, admits, setExecTrace, setCoverage, setFetchGuard, setPswTrace } from './core/cpu.mjs';
import { run, resetInterp, configureInterp, setLoopHelpers, setBreakpoints, changeBreakpoints, setWatch, windowRemapped, stepAny, setForceHelper, flushDecode, interpState, setInterpState, setProbes, probeStep, probeForget, RUN_VISIT, RUN_LIMIT, RUN_FAULT, RUN_BP } from './core/interp.mjs';
import { Intc, setIrqTrace } from './dev/intc.mjs';
import { snapshotDevices, restoreDevices, devicesBytes } from './debug/snapshot.mjs';
import { Clock, Timer } from './dev/timer.mjs';
import { Scheduler, MachineTime, CoreWake } from './dev/sched.mjs';
import { Vsc, setVscTrace } from './dev/vsc.mjs';
import { Bus } from './dev/bus.mjs';
import { Engine } from './dev/engine.mjs';
import { Stub } from './dev/stub.mjs';
import { BootRegs } from './dev/bootreg.mjs';
import { PerSio } from './dev/persio.mjs';
import { Ca53Lz4 } from './dev/ca53lz4.mjs';
import { Scpu } from './dev/scpu.mjs';
import { Hdmi } from './dev/hdmi.mjs';
import { Dwc3 } from './dev/dwc3.mjs';
import { AudioPort } from './dev/audio.mjs';
import { AudioPortOld } from './dev/audiosca.mjs';
import { LinkPins } from './dev/linkpins.mjs';
import { IsPins } from './dev/ispins.mjs';
import { GioKeyPins } from './dev/gio.mjs';
import { LensSsc } from './dev/lensssc.mjs';
import { MecUnit } from './dev/mec.mjs';
import { StbUnit } from './dev/stbunit.mjs';
import { Dml } from './dev/dml.mjs';
import { C3d } from './dev/c3d.mjs';
import { Pdt } from './dev/pdt.mjs';
import { NandController } from './dev/nand.mjs';
import { Ems1 } from './dev/ems1.mjs';
import { Imgpro } from './dev/imgpro.mjs';
import { ImgPipe } from './dev/imgpipe.mjs';
import { ImgPipeOld } from './dev/imgpipeold.mjs';
import { PowerDomains } from './dev/pwrdom.mjs';
import { Ca53Power } from './dev/ca53.mjs';
import { SuspendUnits } from './dev/suspend.mjs';
import { Imgpro11 } from './dev/imgpro11.mjs';
import { ImgSat } from './dev/imgsat.mjs';
import { Cic } from './dev/cic.mjs';
import { Snor } from './dev/snor.mjs';
import { DspEngine } from './dev/dspeng.mjs';
import { PhaseCorrelator } from './dev/pfc.mjs';
import { DebugUart } from './dev/uart.mjs';
import { Vdec } from './dev/vdec.mjs';
import { DpcTriggers } from './dev/dpc.mjs';
import { Timer2 } from './dev/timer2.mjs';
import { Adc } from './dev/adc.mjs';
import { Encoder } from './dev/encoder.mjs';
import { Cores } from './core/cores.mjs';
import { warmCore } from './core/warm.mjs';
import { setCpuFaults, cpuFaultMode } from './core/cpufaults.mjs';
import { MaskWatch } from './core/maskwin.mjs';
import { hex8 } from './util/hex.mjs';

// the devices with the movie encoder, which a session sets into the video unit (src/dev/venc.mjs), as one of them
const withEncoder = (devices) => (devices.vdec?.encoder ? { ...devices, venc: devices.vdec.encoder } : { ...devices });

export { Unported };
export class HostStopped extends Error {       // a run or write call after a host error stopped the machine mid-instruction
  constructor(what, cause) {                   // cause: what was thrown, an Error or not (BUS is a plain object)
    const why = cause instanceof Error ? `${cause.name}: ${cause.message.split('\n')[0]}` : cause === BUS ? 'a bus error outside a CPU access' : String(cause);
    super(`${what}: the machine stopped on a host error (${why})`); this.name = 'HostStopped'; this.cause = cause;
  }
}
export class Aborted extends Error {           // any call on a machine after abort() ended its paused continue
  constructor() { super('machine aborted (abort() ended its paused continue)'); this.name = 'Aborted'; }
}
export class RspError extends Error {          // the debug stub's error reply (E14, E22)
  constructor(code) { super(code); this.code = code; this.name = 'RspError'; }
}
// An instruction fetched from a range the boot does not load (the unloaded option, S-STALERAM), refused before it runs:
// pc and the range ({lo, hi, ...} as the option gave it). A host error: the machine then refuses to run (HostStopped)
export class UnloadedCode extends Error {
  constructor(message, pc, gap) { super(message); this.name = 'UnloadedCode'; this.pc = pc >>> 0; this.gap = gap; }
}
// MM's bank of the rec view's images, where the port reads it (src/fw/facts.mjs viewBank); null: not read
const VIEW_BANK = FACTS[MODEL]?.view_bank ?? null;
// MM's banks of playback's decoded pictures, likewise (playSpans); null: the board's play_banks, or none
const PLAY_SPANS = FACTS[MODEL]?.play_spans ?? null;
// where its edits put their pictures before the OM-1, likewise (playEdits)
const PLAY_EDITS = FACTS[MODEL]?.play_edits ?? null;
// MM's pool of the play module's work buffers, likewise (editPool), where the board gives none
const EDIT_POOL = FACTS[MODEL]?.edit_pool ?? null;
// the learning data of MDET's kind on the bus, on a body whose MDET runs (facts 'mdet', src/fw/facts.mjs mdetFacts):
// the destination and length of learning_data_load's read (E143 0x9511ca00, 9,383,936 bytes; src/lab/mdet.mjs)
const LEARNING = (FACTS[MODEL]?.mdet ?? MODEL_INFO.mdet)?.learning ?? null;
const HLE_BASE = 0x89A30000, HLE_SIZE = 0x4000, HLE_MAGIC = 0x31454C48;
// the lab's doorbell of the SCPU interface (src/dev/scpu.mjs): the input levels of its ports
export const SCPU_DOORBELL = 0x89A40000;
// the HDMI port's lab window (the sink's EDID) and doorbell (the cable), with the hdmi option (src/dev/hdmi.mjs)
export const HDMI_WINDOW = 0x89A50000, HDMI_DOORBELL = 0x89A51000;
let generation = 0;
const LONG_CONT = 50000;
const MASK_STACK = 24;             // the stack words kept with a masked stretch (setMaskWatch)
// S-STALERAM's fetch guard (cpu.mjs setFetchGuard): refuses an instruction with a byte in one of the gaps, in either
// DRAM view
function fetchGuard({ gaps, message }) {
  const lo0 = Math.min(...gaps.map((g) => g.lo)), hi0 = Math.max(...gaps.map((g) => g.hi));
  return (pc, len) => {
    for (let k = 0; k < len; k++) {
      let a = (pc + k) >>> 0;
      if (a >= 0xA0000000 && a < 0xC0000000) a -= 0x40000000;
      if (a < lo0 || a >= hi0) continue;
      const g = gaps.find((x) => a >= x.lo && a < x.hi);
      if (g) throw new UnloadedCode(message(g, pc >>> 0), pc, g);
    }
  };
}
// H-LOADPHASE's fetch guard (the staged option, src/lab/loader.mjs): refuses an instruction with a byte in a range whose
// load has not ended, in either DRAM view. The ranges shrink as the loads end; each load writes its range, which drops
// what was decoded there, so an answer given at the decode stays right.
function stagedGuard(staged) {
  return (pc, len) => {
    if (staged.gaps.length === 0) return;
    for (let k = 0; k < len; k++) {
      let a = (pc + k) >>> 0;
      if (a >= 0xA0000000 && a < 0xC0000000) a -= 0x40000000;
      const g = staged.gaps.find((x) => a >= x.lo && a < x.hi);
      if (g) throw new UnloadedCode(staged.message(g, pc >>> 0), pc, g);
    }
  };
}
// The creation registry (src/debug/, the trace and snapshot gates): every function registered here is called with each
// new machine at the end of createMachine. Returns the function that unregisters it.
const ON_MACHINE = [];
export function onMachine(fn) {
  ON_MACHINE.push(fn);
  return () => { const i = ON_MACHINE.indexOf(fn); if (i >= 0) ON_MACHINE.splice(i, 1); };
}

// options: mutant (a negative control: check_irq's 20..31 in the CPU, INTC and timer, check_perf's 1 to 9 in the
// interpreter; 0 none), oneInsn (the one-instruction mode: one instruction per TB), keepStderr (keep
// every stderr line: MenuLab.scpu_commands reads it whole; default a 2,000-line ring), coverage (an execution-coverage
// collector, bin/fwmap.mjs cover: its mark(pc) is called with the pc of every instruction the CPU runs, at least once
// each, and HLE calls its stub(pc, name) for every stand-in that fires; null, the default: none, and nothing changes),
// hdmi (the HDMI port's transmitter, its hot-plug pin and the sink, src/dev/hdmi.mjs; false, the default: none, and
// their addresses stay the lab stub's), audio (the audio serial port and the SCA page, src/dev/audio.mjs; false, the
// default: none, and their addresses stay the lab stub's), usb (the USB device controller and its glue, src/dev/dwc3.mjs,
// on a board that gives usb; false, the default: none, their addresses unmapped), touchInt (the touch panel
// controller's INT, GIO pin 110 or the body's own pin, on a board that gives tp_int, in the GIO key pins' device,
// src/dev/gio.mjs; a play session with the touch on sets it, src/lab/play.mjs A-TPINT; false, the default: not
// modelled), compassInt (the compass's data-ready pin, on a board that gives compass_int, in the same device: its level
// at reset; a play session sets it on E129, E132 and E145, src/lab/tgsensors.mjs; null, the default: not modelled),
// accInt (the TG-5s' accelerometer's, on a board that gives acc_int, in the same way), eyeInt (the eye sensor's output,
// on a board that gives eye_int, in the same device: its level at reset; src/lab/eye.mjs; null, the default: not modelled),
// isPins (the body IS controller's link pins, src/dev/ispins.mjs, on a board that gives is_link; a play
// session with is_mcu sets it, src/lab/play.mjs; false, the default: none, and their words stay the lab stub's), cores
// (a second MN103 core on the bus, src/core/cores.mjs:
// {second: its core number, quantum: the interleave's instructions}; null, the default: CPU 0 alone, nothing changes),
// snor (the serial NOR flash's read DMA, src/dev/snor.mjs S-SNOR, on a board that gives it: {head, tail, rate}, each
// with its default; null, the default: none, and its addresses stay the lab stub's),
// unloaded (S-STALERAM: {gaps: [{lo, hi, ...}], fill, message(gap, pc)}, the run-time ranges of the image the boot does
// not load, src/fw/sections.mjs bootLoads: their DRAM holds the byte fill instead of the image's, and an instruction
// with a byte there is refused before it runs, UnloadedCode with message(gap, pc); reads and writes there are not
// watched; null, the default: the whole image in DRAM, nothing changes), staged (--loader native's sections still to
// load, src/lab/loader.mjs stagedSections: {gaps: [{lo, hi, ...}], message(gap, pc)}, refused at the fetch in the same
// way while they are listed; the loader fills and empties the list; null, the default: none), fetchAudit (fn(pc, len),
// called as the fetch guard is, after S-STALERAM's: it records and returns, src/lab/secready.mjs's watch, --sec-ready;
// null, the default: none, and nothing changes), strict (the strict mode, src/lab/strict.mjs: {stores, reads, report}, src/core/mem.mjs
// setStrict's; null, the default: off, nothing changes), cpuFaults (the CPU's strictness faults, src/core/cpufaults.mjs:
// 'lenient', the default since 2026-12-02, each completes with its named assumption's value and is counted; 'strict',
// every such case is the fault it always was, kept selectable and pinned where a check tests the faults).
// time (machine-owned time, src/dev/sched.mjs: {nsPerInsn,
// quantum, cores: 'all' | 'core0'}: the instructions move the lab clock, every core's by default (A-CORETIME), the
// device event scheduler is devices.sched and the timer units' expiries are its events, and with the cores option a
// request rising for an asleep core is its event too (devices.corewake, A-COREWAKE); absent, the default since
// 2026-12-03: TIME_DEFAULT, every field at its default (A-INSNTIME 2 ns, A-TIMESLICE, A-CORETIME 'all'); null: lab
// time, the lab clock moving only by the lab's doorbells, kept selectable for comparison: OM_MACHINE time=lab).
// boot (a start from the reset vector, bin/boot.mjs; docs/hle-gaps/4.6.md 4.6.40): the register files of S-BOOTREG
// (src/dev/bootreg.mjs, which gives the option's fields) in the lab stub's place, core 0's own local RAM, and an engine
// without the lab's guard slots; null, the default: none of it.
export const WATCH_LOG_MAX = 200000;
export const TIME_DEFAULT = Object.freeze({});
export function createMachine({ rom, dramBytes = BOARD.dram_size, insnLimit = 1000000, clock = () => performance.now(), mutant = 0, oneInsn = false, keepStderr = false, coverage = null, hdmi = false, usb = false, audio = false, touchInt = false, compassInt = null, accInt = null, eyeInt = null, isPins: isPinsOpt = false, cores: coresOpt = null, snor: snorOpt = null, unloaded = null, staged = null, fetchAudit = null, strict = null, cpuFaults = 'lenient', time = TIME_DEFAULT, boot = null } = {}) {
  if (dramBytes > mem.DRAM_MAX || dramBytes < 64 << 20) throw new Error(`om-emu: DRAM must be 64..${mem.DRAM_MAX >> 20} MiB`);
  const myGen = ++generation;
  const tCreate = clock();
  warmCore();
  mem.initMemory(dramBytes);
  resetCpu(insnLimit);
  resetInterp();
  S.mutant = mutant | 0;
  setCpuFaults(cpuFaultMode(cpuFaults));
  S.vectorPage = BOARD.vector_page;              // the board's interrupt vectors' page (src/fw/board.mjs)
  configureInterp({ mutant, oneInsn });
  setCoverage(coverage === null ? null : coverage.mark);
  const stderrLines = [];
  let stderrBase = 0;                           // global index of stderrLines[0] (older lines are dropped)
  // guestMs: time inside cont/step, the OSD engine's synchronous command execution (engineMs) and the VSC's COMPOSE
  // (composeMs, inside the doorbell store's step) included; long*: the
  // continues of LONG_CONT instructions or more; createMs: this createMachine call.
  const stats = { insns: 0, guestMs: 0, engineMs: 0, composeMs: 0, conts: 0, steps: 0, longInsns: 0, longMs: 0, longEngineMs: 0, createMs: 0 };
  const m = {
    gen: myGen, clock, stats, mutant: mutant | 0, oneInsn: !!oneInsn, cpuFaults: cpuFaultMode(cpuFaults),
    machineTime: time !== null,
    held: null,                                 // src/dev/bootreg.mjs behind(): the lines of a device's access it holds back
    stderr(line) { if (m.held !== null) { m.held.push(line); return; } stderrLines.push(line); if (!keepStderr && stderrLines.length > 2000) { stderrLines.splice(0, 1000); stderrBase += 1000; } },
    stderrCount() { return stderrBase + stderrLines.length; },
    // The device and trap lines from global index k on (test aid: the lines between two device-vector snapshots).
    stderrSince(k) {
      if (k < stderrBase) throw new Error(`stderrSince(${k}): lines before ${stderrBase} were dropped`);
      return stderrLines.slice(k - stderrBase);
    },
    // The lines kept from index k on: {first (the index of the first one: k, or the oldest kept line when the ring
    // dropped lines past k), lines}.
    stderrFrom(k) {
      const first = Math.max(k, stderrBase);
      return { first, lines: stderrLines.slice(first - stderrBase) };
    },
  };
  mem.ctx.pc = () => R[PC] >>> 0;
  mem.ctx.insns = () => S.insns;
  mem.ctx.sp = () => R[SP] >>> 0;
  mem.ctx.mdr = () => R[MDR] >>> 0;
  // the debug hooks start off (mem.initMemory, resetCpu, resetInterp and the Intc constructor reset theirs)
  let inCont = false;                           // inside a continue: a stopping watchpoint ends it (S.kick)
  let lastStop = null;                          // the last run's end: {kind: 'break'|'fault'|'limit'|'paused'|'watch', code}
  let lastWatch = null;                         // the watchpoint hit that ended the last run (watchHit)
  // The watch log keeps the newest hits: at WATCH_LOG_MAX entries the oldest half is dropped and counted (a log
  // watchpoint on a hot address fills millions a second; an unbounded log ran node out of heap).
  let watchLog = [], watchDropped = 0;
  const logHit = (rec) => {
    watchLog.push(rec);
    if (watchLog.length >= WATCH_LOG_MAX) { watchLog.splice(0, WATCH_LOG_MAX / 2); watchDropped += WATCH_LOG_MAX / 2; }
  };
  // A single step that hits a watchpoint leaves a debug stop pending (the step itself reported the stop): the next step
  // or continue stops at once without executing anything.
  let pendingDebug = false;
  const watchHooks = { stop() { if (inCont || (cores !== null && cores.cur !== 0)) S.kick = true; }, log: logHit };
  // memory
  addRegion({ base: 0x50000000, size: mem.ROM_SIZE, kind: K_ROM, off: mem.ROM_OFF, name: 'om1.code' });
  addRegion({ base: 0x60000000, size: dramBytes, kind: K_RAM, off: mem.DRAM_OFF, name: 'om1.dram' });
  addRegion({ base: 0xA0000000, size: dramBytes, kind: K_RAM, off: mem.DRAM_OFF, name: 'om1.dram-uncached' });
  addRegion({ base: 0x00000000, size: mem.LOW_SIZE, kind: K_RAM, off: mem.LOW_OFF, name: 'om1.lab-low-ram' });
  mem.partRegion(addRegion({ base: BOARD.sram, size: BOARD.sram_size, kind: K_RAM, off: allocWindow(BOARD.sram_size), name: `om1.sram-${BOARD.sram.toString(16)}` }));
  // the hardware semaphores: one byte register per group, BOARD.isc.stride apart (E143 0x97000000, 0x40)
  const ISC = BOARD.isc.base, ISC_STRIDE = BOARD.isc.stride;
  const isc = mem.lockRegion(ISC, BOARD.isc.groups, ISC_STRIDE);
  const unknown = (dev, kind, base, off, size, value, dbg) => {
    if (!dbg) m.stderr(`om-emu: ${dev} UNKNOWN ${kind} ${hex8(base + off)} size ${size} value ${hex8(value)} pc ${hex8(R[PC])}`);
    throw BUS;
  };
  addRegion({ base: ISC, size: isc.length * ISC_STRIDE, kind: K_MMIO, name: 'om1.isc-locks', dev: {
    read: (a, w, dbg) => { const off = a - ISC; if (w !== 1 || (off % ISC_STRIDE)) unknown('isc', 'read', ISC, off, w, 0, dbg); return isc[off / ISC_STRIDE]; },
    write: (a, v, w, dbg) => { const off = a - ISC; if (w !== 1 || (off % ISC_STRIDE)) unknown('isc', 'write', ISC, off, w, v, dbg); isc[off / ISC_STRIDE] = v; } } });
  const lclock = new Clock();
  const range = (key) => (boardKnows(key) ? BOARD[key] : null);
  const bus = new Bus(m, { play_banks: range('play_banks'), edit_pool: range('edit_pool') ?? EDIT_POOL, lv_bank: BOARD.lv_bank, view_bank: VIEW_BANK, play_spans: PLAY_SPANS, play_edits: PLAY_EDITS,
    work_pool: range('work_pool'), hires_pool: range('hires_pool'), still_pool: range('still_pool'), raw_bank: range('raw_bank'), gnd_pool: range('gnd_pool'),
    noise_pool: range('noise_pool'),
    text_buffer: range('text_buffer'), learning: LEARNING && [LEARNING.dest, LEARNING.dest + LEARNING.size], dma_only: boot?.memory ?? null });
  bus.onRemap = windowRemapped;                // the decode slots of window pcs, the main-loop return (interp.mjs)
  const intc = new Intc(m);
  const scpu = new Scpu(m, lclock, intc, SCPU_DOORBELL);
  const usbDev = usb ? new Dwc3(m, intc, bus, BOARD.usb) : null;
  const hdmiPort = hdmi ? new Hdmi(m, intc, HDMI_WINDOW, HDMI_DOORBELL) : null;
  // the sub-CPU link's GIO pins, on a board that gives them (src/dev/linkpins.mjs; the lab wires the sub-CPU)
  const linkPins = boardKnows('scpu_link') ? new LinkPins(m, intc, BOARD.scpu_link) : null;
  // the IS controller's link pins (src/dev/ispins.mjs), with the isPins option on a board that gives them
  if (isPinsOpt && !boardKnows('is_link')) throw new Error('isPins: this board gives no is_link (src/fw/board.mjs)');
  const isPins = isPinsOpt ? new IsPins(m, intc, BOARD.is_link) : null;
  // UI_IN's GIO key pins, on a board that gives them (src/dev/gio.mjs; the lab sets their levels, H-GIOKEYS), and with
  // touchInt the touch panel controller's INT, pin 110, where the board gives it, high at reset (A-TPINT: the INT is
  // active low, I): one device, since pin 110 shares pin 108's group words and IRQ 132. On a board that gives tp_int
  // but no key pins (the E144 and E118 families, docs/hle-gaps/4.4.md 4.4.7) the device holds the INT's pin alone, its
  // +0 taking the stores of the E118 family's pin set-up (src/dev/gio.mjs config0); a tp_int in the group of the
  // sub-CPU link's ready pin (src/dev/linkpins.mjs: E139's and E134's pin 88 with pin 77) is not modelled, two devices
  // on one group's words, and refused
  const tpInt = touchInt && boardKnows('tp_int') ? [{ ...BOARD.tp_int, level: 1, ...(boardKnows('gio_keys') ? {} : { config0: true }) }] : [];
  // the compass's and the TG-5s' accelerometer's data-ready pins, alone in the device too (the three bodies that give
  // them have no key pins and no panel)
  if (compassInt !== null && boardKnows('compass_int')) tpInt.push({ ...BOARD.compass_int, level: compassInt, config0: true, unlogged: true });
  if (accInt !== null && boardKnows('acc_int')) tpInt.push({ ...BOARD.acc_int, level: accInt, config0: true, unlogged: true });
  if (eyeInt !== null && boardKnows('eye_int')) tpInt.push({ ...BOARD.eye_int, level: eyeInt });   // (with the touch INT's pin's group, src/lab/eye.mjs)
  if (touchInt && tpInt.length && linkPins && BOARD.scpu_link.ready.status === BOARD.tp_int.status) throw new Error(`touchInt: the touch INT's pin ${BOARD.tp_int.pin} is in the group of the sub-CPU link's ready pin ${BOARD.scpu_link.ready.pin} (status ${hex8(BOARD.tp_int.status)}): one group in two devices is not modelled`);
  const gioKeys = boardKnows('gio_keys') ? new GioKeyPins(m, intc, tpInt.length ? { pins: [...BOARD.gio_keys.pins, ...tpInt] } : BOARD.gio_keys)
    : tpInt.length ? new GioKeyPins(m, intc, { pins: tpInt }) : null;
  // the lens mount's controller, the FCS unit's words and the detect pin, and the deferred-call triggers, on a board
  // that gives them (src/dev/lensssc.mjs, src/dev/dpc.mjs; passive until the lab connects a lens or a post writes)
  // On the bodies before the OM-1 the two words the lens open clears are the audio port's (E134 0x50203f3d, 0x50203f43:
  // its +0x00 and +0x68, D), which takes the writes when it is built
  const lensUnits = (units) => units.filter((u) => !(audio && u.base === BOARD.audio.port));
  const lensSsc = boardKnows('lens') ? new LensSsc(m, intc, bus, { ...BOARD.lens, units: lensUnits(BOARD.lens.units) }) : null;
  // the shutter mechanism's unit, on the boards that give it (src/dev/mec.mjs)
  const mecUnit = boardKnows('mec') ? new MecUnit(m, BOARD.mec) : null;
  const dpc = boardKnows('dpc') ? new DpcTriggers(m, intc, BOARD.dpc) : null;
  const engine = new Engine(m, bus, intc);
  const vsc = new Vsc(m, lclock, intc, bus, rom);
  // the device event scheduler (the time option), in the timer's place among the lab clock's sources
  const sched = time !== null ? new Scheduler(lclock) : null;
  const timer = new Timer(m, lclock, intc, sched);
  // after the timer, so that the lab clock's sources keep their order (the RUN_TO_EVENT result's bits)
  const audioPort = audio ? new (BOARD.audio.kind === 'old' ? AudioPortOld : AudioPort)(m, lclock, intc, bus, BOARD.audio) : null;
  // the DML engine, on a board that gives it (src/dev/dml.mjs; passive until the firmware writes it), last of the lab
  // clock's sources for the same reason
  const dml = boardKnows('dml') ? new Dml(m, lclock, intc, bus, BOARD.dml) : null;
  // the PDT / TRC unit, on a board that gives it (src/dev/pdt.mjs; passive until the firmware writes it), after the DML
  const pdt = boardKnows('pdt') ? new Pdt(m, lclock, intc, BOARD.pdt) : null;
  // the EMS1 engine, on a board that gives it (src/dev/ems1.mjs; passive until the firmware writes it), after the PDT
  const ems1 = boardKnows('ems1') ? new Ems1(m, lclock, intc, BOARD.ems1) : null;
  // the imgpro unit at 0x9c600000, on a board that gives it (src/dev/imgpro.mjs; passive until the firmware writes it),
  // after the EMS1 engine
  const imgpro = boardKnows('imgpro') ? new Imgpro(m, lclock, intc, bus, BOARD.imgpro) : null;
  // the image library's pipeline block and the JPEG codec, on a board that gives them (src/dev/imgpipe.mjs; passive
  // until the firmware writes them), after the imgpro unit
  const imgpipe = boardKnows('imgpipe') ? new ImgPipe(m, lclock, intc, bus, BOARD.imgpipe) : null;
  // the older boards' own (src/dev/imgpipeold.mjs), and the switch of the domain it runs in (src/dev/pwrdom.mjs)
  const pwrdom = boardKnows('pwrdom') ? new PowerDomains(m, BOARD.pwrdom) : null;
  const imgpipeold = pwrdom && boardKnows('imgpipeold') ? new ImgPipeOld(m, lclock, intc, bus, pwrdom, BOARD.imgpipeold) : null;
  // the A53's power domain and reset words, on a board that gives them (src/dev/ca53.mjs)
  const ca53 = boardKnows('ca53') ? new Ca53Power(m, BOARD.ca53) : null;
  // the low-power function's words, on a board that gives them (src/dev/suspend.mjs; not mapped until connected)
  const suspend = boardKnows('suspend') ? new SuspendUnits(m, { ...BOARD.suspend, ...(BOARD.gio_keys?.pins.some((p) => p.word === BOARD.suspend.pin) ? { pin: null } : {}) }) : null;
  // the image library's unit 11 at 0x9c400000, on a board that gives it (src/dev/imgpro11.mjs; passive until the firmware
  // writes it), after the pipeline block
  const imgpro11 = boardKnows('imgpro11') ? new Imgpro11(m, lclock, intc, BOARD.imgpro11, 11, bus) : null;
  // unit 12 at 0x9c480000, the same model with its layout (src/dev/imgpro11.mjs S-IMGPRO12), after unit 11
  const imgpro12 = boardKnows('imgpro12') ? new Imgpro11(m, lclock, intc, BOARD.imgpro12, 12) : null;
  // the local tone correction unit at 0x9c500000, on a board that gives it (src/dev/imgsat.mjs; passive until the
  // firmware writes it), after unit 12
  const imgsat = boardKnows('imgsat') ? new ImgSat(m, lclock, intc, BOARD.imgsat) : null;
  // (its maps' consumer is the pipeline block, which checks what it is given against the unit's last run: S-SATMAP)
  if (imgpipe && imgsat) imgpipe.sat = imgsat;
  // the RAW codec at 0x9be80000, on a board that gives it (src/dev/cic.mjs; passive until the firmware writes it)
  const cic = boardKnows('cic') ? new Cic(m, lclock, intc, bus, BOARD.cic) : null;
  // the NAND flash controller at 0x98d01000, on a board that gives it (src/dev/nand.mjs; mapped once the lab connects
  // the chip's content); its commands end at the scheduler's events, so it is no source of the lab clock
  const nand = boardKnows('nand') ? new NandController(m, lclock, intc, bus, sched, BOARD.nand) : null;
  // the image engine's three channels at 0x9d000000, on a board that gives them (src/dev/dspeng.mjs; passive until the
  // firmware writes them), after the RAW codec
  const dspeng = boardKnows('dspeng') ? new DspEngine(m, lclock, intc, bus, BOARD.dspeng) : null;
  // the phase AF's correlator at 0x9bf00000, on a board that gives it (src/dev/pfc.mjs; passive until the firmware writes it)
  const pfc = boardKnows('pfc') ? new PhaseCorrelator(m, lclock, intc, bus, BOARD.pfc) : null;
  // the debug UART, on a board that gives it (src/dev/uart.mjs; no clock source: it takes a character at once)
  const uart = boardKnows('uart') ? new DebugUart(m, BOARD.uart) : null;
  // the C3D vector core at 0x9c200000, on a board that gives it (src/dev/c3d.mjs; passive until the firmware writes it)
  const c3d = boardKnows('c3d') ? new C3d(m, lclock, intc, bus, BOARD.c3d) : null;
  const stub = boot === null ? new Stub(m) : new BootRegs(m, boot);
  // the E118 family's second timer unit, on a board that gives it (src/dev/timer2.mjs; passive until the firmware starts
  // a channel), before the A/D converter among the lab clock's sources; it reads clock 19's divider words from the stub as the CPU would
  const stubWord = (a) => { try { return stub.read(a, 4, true); } catch (e) { if (e === BUS) return null; throw e; } };
  const timer2 = boardKnows('timer2') ? new Timer2(m, lclock, intc, BOARD.timer2, stubWord, sched) : null;
  // the A/D converter, on a board that gives it (src/dev/adc.mjs; passive until the firmware starts a conversion),
  // after the second timer unit
  const adc = boardKnows('adc') ? new Adc(m, lclock, intc, BOARD.adc) : null;
  // the SCPU's alarm channels, on a board that gives them (src/dev/scpu.mjs; passive until the firmware starts one),
  // after the A/D converter among the lab clock's sources
  scpu.connectAlarms();
  // the serial NOR flash's read DMA (the snor option, src/dev/snor.mjs), last of the lab clock's sources
  if (snorOpt !== null && !boardKnows('snor')) throw new Error('createMachine: snor: this board gives no serial NOR flash');
  const snor = snorOpt === null ? null : new Snor(m, lclock, intc, bus, BOARD.snor, rom, snorOpt);
  // the movie decoder's units at 0x99400000, on a board that gives them (src/dev/vdec.mjs S-VDEC; passive until the
  // firmware starts an operation), after every other source of the lab clock, whose order stays
  const vdec = boardKnows('vdec') ? new Vdec(m, lclock, intc, bus, BOARD.vdec) : null;
  // the strobe's trigger unit, on a board that gives it (src/dev/stbunit.mjs; passive until the firmware starts a light),
  // last of the lab clock's sources
  const stbUnit = boardKnows('stb') ? new StbUnit(m, lclock, intc, BOARD.stb, stubWord, sched) : null;
  // the dial encoder block, on a board that gives it (src/dev/encoder.mjs; passive until the firmware writes it; no
  // clock source: a count moves only when the lab turns a channel)
  const encoder = boardKnows('encoder') ? new Encoder(m, intc, BOARD.encoder) : null;
  // every set_irq(true) kicks the CPU (S.kick: the next instruction boundary looks, interp.mjs)
  intc.connect((requested) => { S.irqReq = requested; if (requested) S.kick = true; else S.irqWait = false; });
  // the second core (src/core/cores.mjs), which takes over the controller's request callbacks
  const cores = coresOpt === null ? null : new Cores(m, intc, boot === null ? coresOpt : { ...coresOpt, own0: true });
  mem.ctx.core = cores === null ? null : () => cores.cur;
  // H-IRQSTUB (ISA spec 11.6): the pcs of the lab's own stub code ([lo, hi) ranges the lab gives with
  // setStubCode), where an admitted interrupt waits as for undefined flags (irq_wait) until the stub has left; null: none
  let stubCode = null;
  const inStubCode = (pc) => {
    if (stubCode === null) return false;
    for (let k = 0; k < stubCode.length; k += 2) if (pc >= stubCode[k] && pc < stubCode[k + 1]) return true;
    return false;
  };
  let maskWatch = null;           // setMaskWatch
  // machine-owned time (the time option): CPU 0's instruction counter, core 0's saved one during the second core's turn
  // ('core0': CPU 0's counter, core 0's saved one during another core's turn; 'all': the running core's and every
  // other core's saved one)
  const countInsns = (rule) => {
    if (cores === null) return S.insns;
    if (rule === 'core0') return cores.cur !== 0 ? cores.ctx[0].S.insns : S.insns;
    let n = S.insns;
    for (const id of cores.ids) if (id !== cores.cur) n += cores.ctx[id].S.insns;
    return n;
  };
  const mtime = time === null ? null : new MachineTime(lclock, time, countInsns);
  mem.ctx.io = mtime === null ? null : () => mtime.access();
  // A-COREWAKE: with the cores option, a request rising for an asleep core is the scheduler's event at that instant,
  // and another core's turn is sliced at the events as core 0's continue is
  const coreWake = mtime !== null && cores !== null ? new CoreWake() : null;
  if (coreWake !== null) {
    cores.time = mtime;
    cores.wakeAt = (n) => sched.at(lclock.t, coreWake, n);
    cores.wakeDue = coreWake.due;
  }
  S.intc = {
    level: () => intc.irqLevel(R[PC]), accepted: (level, pc, insns) => intc.irqAccepted(level, pc, insns),
    held: () => inStubCode(R[PC] >>> 0),
    // the run loop's look at a gate-1 pc: would a look at pc take (or wait for) the request
    admitted: (pc) => admits(intc.irqLevel(pc)),
  };
  const hleOff = allocWindow(HLE_SIZE);
  new Uint32Array(mem.buf, hleOff, 1)[0] = HLE_MAGIC;
  addRegion({ base: HLE_BASE, size: HLE_SIZE, kind: K_ROMD, off: hleOff, name: 'om1.lab-hle',
    dev: { romdWrite: (a, v, w) => unknown('hle', 'write', HLE_BASE, a - HLE_BASE, w, v, false) } });
  // the descrambled main code: flash view 0x50000000 and its run-time copy at the model's image base (E143
  // 0x60021020), the whole run-time image (src/fw/expand.mjs, with the reset head's copies past the block)
  const n1 = Math.min(rom.length, mem.ROM_SIZE), copy = mem.DRAM_OFF + (IMAGE_BASE - 0x60000000);
  if (IMAGE_BASE < 0x60000000 || IMAGE_BASE - 0x60000000 + rom.length > dramBytes) throw new Error(`createMachine: the run-time image ${hex8(IMAGE_BASE)}+0x${rom.length.toString(16)} is outside the DRAM 0x60000000+0x${dramBytes.toString(16)}`);
  mem.U8.set(rom.subarray(0, n1), mem.ROM_OFF); mem.markDirty(mem.ROM_OFF, n1);
  mem.U8.set(rom, copy);
  // S-STALERAM: the ranges the boot does not load hold the fill in DRAM (the flash view keeps the block as it is)
  for (const g of unloaded?.gaps ?? []) {
    if (g.lo < IMAGE_BASE || g.hi > IMAGE_BASE + rom.length || g.lo >= g.hi) throw new Error(`createMachine: the unloaded range ${hex8(g.lo)}..${hex8(g.hi)} is not inside the run-time image`);
    mem.U8.fill(unloaded.fill, copy + (g.lo - IMAGE_BASE), copy + (g.hi - IMAGE_BASE));
  }
  mem.markDirty(copy, rom.length);
  const stale = unloaded?.gaps.length ? fetchGuard(unloaded) : null;
  const loading = staged === null ? null : stagedGuard(staged);
  const guards = [stale, loading, fetchAudit, strict?.fetch ?? null].filter((g) => g !== null);
  // a guard that answers by more than the pc is asked at each step; the strict mode's answers by the pc and its bytes, and
  // a store that changes one of them has the pc decoded again, where the guard is asked before the slot runs
  setLoopHelpers(fetchAudit === null);
  setFetchGuard(guards.length > 1 ? (pc, len) => { for (const g of guards) g(pc, len); } : guards[0] ?? null);
  // the strict mode's interrupt-hold watch (src/core/irqhold.mjs), CPU 0's
  const hold = strict?.hold ?? null;
  const cpu0 = () => cores === null || cores.cur === 0;
  if (strict !== null) mem.setStrict(hold === null ? strict : { ...strict, slowLoad: () => { if (hold.on && cpu0()) hold.load(); } });
  // The PSW hook's two watchers, that hold and setMaskWatch's stretches, for CPU 0; null while neither is on
  const pswWatchers = () => setPswTrace(hold === null && maskWatch === null ? null : (before, after, pc, insns, level) => {
    if (!cpu0()) return;
    if (hold !== null) hold.hook(after, pc, insns, R[MDR]);
    if (maskWatch !== null) maskWatch.psw(before, after, pc >>> 0, R[MDR] >>> 0, R[SP], insns, level);
  });
  pswWatchers();
  const holdSet = (before) => { if (hold !== null && cpu0()) hold.set(before, R[PSW]); };
  // The flash library's window (src/fw/board.mjs; E143 has none, its lab never reaches one): RAM holding the part of
  // the main block the boot copies there, which later builds call by address (E147: the image head at 0x3FFDEFE0,
  // a d32 call from flash into it, X; E144: file 0x1681fe0, 6 KiB at 0x47000800, the reset head's copy, D).
  if (BOARD.library) {
    const { base, size, image: [from, len, at] } = BOARD.library, off = allocWindow(size);
    mem.U8.set(rom.subarray(from, Math.min(from + len, rom.length, from + size - at)), off + at); mem.markDirty(off, size);
    addRegion({ base, size, kind: K_RAM, off, name: `om1.on-chip-ram-${base.toString(16)}` });
  }
  // the lab's scratch RAM when the model's firmware uses E143's (src/fw/board.mjs)
  if (BOARD.scratch) {
    const { base, size } = BOARD.scratch;
    addRegion({ base, size, kind: K_RAM, off: allocWindow(size), name: 'om1.lab-scratch' });
  }

  const persio = boot !== null && boot.sio ? new PerSio(m, lclock, intc, sched, boot.sio) : null;
  const ca53lz4 = boot !== null && boot.unpack && ca53 && sched ? new Ca53Lz4(lclock, sched, ca53, bus, boot.unpack, boot.lz4Mutant ?? null) : null;
  if (boot !== null) { stub.behind(mem.deviceRegions(0x80000000, 0xA0000000)); engine.unguarded = true; }
  const busViews = [];                         // the devices' views of the bus under --strict cache (Bus.seenBy)
  let gen = myGen;
  const live = () => { if (gen !== generation) throw gen === -1 ? new Aborted() : new Error('machine replaced by a newer createMachine()'); };
  let chain = null;                            // a paused continue (cont with a budget)
  // A host error (Unported, a bug: anything but a CPU Fault) thrown inside cont/resume/step, or inside another core's
  // turn the lab runs outside them (Cores.turn), leaves the CPU in the middle of an instruction or an event of the clock
  // half done, a state the CPU model cannot resume from. The machine then refuses to run or be written
  // (HostStopped); reads stay allowed for the post-mortem (divergence reports read registers and device state).
  let failed = null;
  let timeKick = false;                         // the time option: a request raised at a slice's end, for the next
  const runnable = (what) => { if (failed !== null) throw new HostStopped(what, failed); };
  const hostStop = (e) => { failed = e; mem.clearWatchHit(); };
  if (cores !== null) { cores.runnable0 = runnable; cores.hostStop = hostStop; }
  const budgetOk = (b) => b === Infinity || (Number.isInteger(b) && b >= 1);
  const notPaused = (what) => { if (chain !== null) throw new Error(`${what}: a continue is paused (resume or abort it first)`); };
  // Every CPU fault writes its trap line (after any device line the faulting access wrote).
  const trap = (f) => { for (const line of trapLines(f, R[PC])) m.stderr(line); };
  // The insn limit reached: fault 7, unless the next instruction's code fetch faults first (fault 2, not counted;
  // cpu.mjs limitFault), which the stop then reports.
  const limitStop = () => { const f = limitFault(); trap(f); return f.code === 7 ? { kind: 'limit', code: 7 } : { kind: 'fault', code: f.code }; };
  Object.assign(m, {
    cores,
    devices: { intc, timer, engine, vsc, bus, stub, scpu, clock: lclock, ...(hdmiPort ? { hdmi: hdmiPort } : {}), ...(usbDev ? { usb: usbDev } : {}), ...(audioPort ? { audio: audioPort } : {}), ...(linkPins ? { linkpins: linkPins } : {}), ...(isPins ? { ispins: isPins } : {}), ...(gioKeys ? { gio_keys: gioKeys } : {}),
      ...(lensSsc ? { lens: lensSsc } : {}), ...(mecUnit ? { mec: mecUnit } : {}), ...(stbUnit ? { stbunit: stbUnit } : {}), ...(dpc ? { dpc } : {}), ...(dml ? { dml } : {}), ...(c3d ? { c3d, c3d_core: c3d.core } : {}), ...(pdt ? { pdt } : {}), ...(ems1 ? { ems1 } : {}),
      ...(imgpro ? { imgpro } : {}), ...(imgpipe ? { imgpipe } : {}), ...(pwrdom ? { pwrdom } : {}), ...(ca53 ? { ca53 } : {}), ...(suspend ? { suspend } : {}), ...(imgpipeold ? { imgpipeold } : {}), ...(imgpro11 ? { imgpro11 } : {}), ...(imgpro12 ? { imgpro12 } : {}), ...(imgsat ? { imgsat } : {}), ...(cic ? { cic } : {}), ...(snor ? { snor } : {}), ...(nand ? { nand } : {}), ...(dspeng ? { dspeng } : {}), ...(pfc ? { pfc } : {}), ...(uart ? { uart } : {}), ...(vdec ? { vdec } : {}), ...(timer2 ? { timer2 } : {}), ...(adc ? { adc } : {}), ...(encoder ? { encoder } : {}),
      ...(persio ? { persio } : {}), ...(ca53lz4 ? { ca53lz4 } : {}), ...(sched ? { sched } : {}), ...(mtime ? { time: mtime } : {}), ...(coreWake ? { corewake: coreWake } : {}) },
    // the time option's state: {nsPerInsn, quantum, cores (the rule), retired (the instructions the machine counted
    // by the rule), ns (the lab time they took), slices, t (the lab time), events (the scheduler's events fired),
    // with the cores option wakes (the A-COREWAKE events fired) and per (each core's instructions in the lab's turns;
    // with the 'core0' rule core 0's alone move the clock)}; null without it
    timeState() {
      live();
      if (mtime === null) return null;
      const st = { ...mtime.state(), events: sched.fired };
      if (coreWake !== null) {
        st.wakes = coreWake.events;
        // (the other cores' turn instructions, Cores.stats; core 0's the rest of the counted ones)
        const other = cores.others.map((id) => [id, cores.statsOf[id].insns]);
        st.per = Object.fromEntries([[0, mtime.cores === 'all' ? st.retired - other.reduce((a, [, n]) => a + n, 0) : st.retired], ...other]);
      }
      return st;
    },
    // the counted instructions and the lab time of timeState() as one text, for a caller that only compares them
    timeMark() { live(); return mtime === null ? null : `${mtime.retired},${mtime.clock.t}`; },
    // H-LABWAIT (src/dev/sched.mjs MachineTime.hold): the lab's own wait code begins (true) or ends (false); its
    // instructions move no time. Returns the hold before the call; false (and nothing) without the time option.
    timeHold(on) { live(); if (maskWatch !== null) maskWatch.hold(on, S.insns); return mtime === null ? false : mtime.hold(on); },
    // the lab clock's next event (ns; CLOCK_NONE when none is due), null without the time option (src/lab/display.mjs
    // run_to_event)
    timeNext() { live(); return mtime === null ? null : lclock.next(); },
    // whether core 0 at its pc would take the request it is presented now (a harness that has it asleep: bin/boot.mjs)
    admitted() { live(); return S.irqReq && admits(intc.irqLevel(R[PC])); },
    getRegs() { live(); return getRegs(); },
    // 'p' / 'P' (registers 0..15 as cpu.mjs getRegs / setRegs, and the lab registers 16..19: HI, unit C,
    // unit D, unit V); null for a register the stub does not have.
    getReg(n) {
      live();
      if (n < 0) return null;
      if (n < 15) return R[n] >>> 0;
      if (n === 15) return S.insns % 4294967296;
      return n <= 19 ? R[[HI, UC, UD, UV][n - 16]] >>> 0 : null;
    },
    setReg(n, v) {
      live(); runnable('setReg'); notPaused('setReg');
      if (n < 0 || n > 19) return false;
      if (n === PC && (v | 0) !== R[PC]) probeForget();
      else if (n === 15 && (v >>> 0) !== S.insns) probeForget();
      if (n < 15) {
        const psw = R[PSW];
        R[n] = v | 0;
        if (n === PSW) { R[PSW] &= 0xffff; R[UNDEF] = 0; R[HAZ] = 0; holdSet(psw); }   // a debugger-written PSW is defined
        if (n === PSW && maskWatch !== null) maskWatch.regs(S.insns, S.insns, R[PSW]);
      } else if (n === 15) { if (maskWatch !== null) maskWatch.regs(S.insns, v >>> 0, R[PSW]); S.insns = v >>> 0; }
      else R[[HI, UC, UD, UV][n - 16]] = n === 19 ? v & 1 : v | 0;
      return true;
    },
    setRegs(r16) { live(); runnable('setRegs'); notPaused('setRegs'); const pc = R[PC], n = S.insns, psw = R[PSW]; setRegs(r16); holdSet(psw); if (R[PC] !== pc || S.insns !== n) probeForget(); if (maskWatch !== null) maskWatch.regs(n, S.insns, R[PSW]); },
    setBreakpoints(pcs) { live(); runnable('setBreakpoints'); notPaused('setBreakpoints'); setBreakpoints(pcs); },
    // the breakpoints set last without those of del and with those of add
    changeBreakpoints(add, del) { live(); runnable('changeBreakpoints'); notPaused('changeBreakpoints'); changeBreakpoints(add, del); },
    // H-IRQSTUB: the lab's stub code as [[lo, hi], ...] (pcs lo <= pc < hi), where an interrupt is not accepted (the
    // interrupt waits, looked at after every instruction, until pc leaves it). [] or null: none.
    setStubCode(ranges) {
      live();
      stubCode = ranges === null || !ranges.length ? null : ranges.flatMap(([lo, hi]) => [lo >>> 0, hi >>> 0]);
    },
    // cont({budget}): a continue that pauses after about `budget` instructions (at the first instruction boundary
    // at or past it, never inside a one-instruction-TB run's visit) and returns 'paused'; resume({budget}) goes on with
    // it and abort() ends it and the machine at once (only a paused continue can be aborted; every later call throws
    // Aborted). budget: a positive integer or Infinity. The run loop is the same: a pause is run()'s budget return,
    // where no main-loop visit is pending (run() returns RUN_VISIT before it tests the budget; the instructions before a
    // visit count, so a loop that visits at every pass, over a PSW write with a masked request pending, pauses too), so
    // a chain of slices takes exactly the interrupt looks and stops of one unsliced continue. Returns 'stop' when the
    // continue has ended (breakpoint, fault, insn-limit). A chain counts as one continue in stats. While paused only getRegs, dbgRead, resume, halt and abort
    // are allowed: a debugger write could raise a request that would only be seen at the next real 'c' visit.
    cont({ budget = Infinity } = {}) {
      live(); runnable('cont'); notPaused('cont');
      if (!budgetOk(budget)) throw new RangeError(`cont: budget ${budget}: a positive instruction count or Infinity`);
      stats.conts++;
      if (pendingDebug) { pendingDebug = false; lastWatch = null; lastStop = { kind: 'break', code: 0 }; return 'stop'; }
      // a stopping watchpoint another core hit in a turn outside a continue, which nobody held (Cores.turn)
      if (cores !== null && cores.late !== null) { lastWatch = cores.late; cores.late = null; lastStop = { kind: 'watch', code: 0 }; return 'watch'; }
      chain = { i0: S.insns, e0: stats.engineMs, ms: 0 };
      setWatch(intc.gateMode() === 1 ? intc.gatePc() : -1);    // gate mode 1: the gate pc's arrival looks
      return this._run(budget, true);
    },
    resume({ budget = Infinity } = {}) {
      live(); runnable('resume');
      if (chain === null) throw new Error('resume: no paused continue');
      if (!budgetOk(budget)) throw new RangeError(`resume: budget ${budget}: a positive instruction count or Infinity`);
      return this._run(budget, false);
    },
    abort() {
      live();
      if (chain === null) throw new Error('abort: no paused continue');
      chain = null; gen = -1;                  // every later call, resume included, throws Aborted
    },
    // halt(): ends a paused continue where it paused, leaving the machine runnable (lastStop kind 'halt'). The pause is
    // an instruction boundary with no main-loop visit pending, so the machine stands as after a breakpoint stop there:
    // the next continue visits first.
    halt() {
      live();
      if (chain === null) throw new Error('halt: no paused continue');
      this._endChain();
      lastStop = { kind: 'halt', code: 0 };
    },
    paused() { return chain !== null; },
    // The debug stop a single step's watchpoint hit left pending (pendingDebug), dropped: the caller reported the hit
    // itself (src/lab/sim.mjs's live debugger), so the next step or continue runs.
    dropPendingStop() { live(); pendingDebug = false; },
    _run(budget, visit) {
      const t0 = clock(), end = S.insns + budget, left = () => Math.max(0, end - S.insns);   // (the visits' runs count)
      let result = 'stop';
      if (mtime !== null) mtime.begin();
      lastWatch = null; mem.clearWatchHit();
      inCont = true;
      try {
        // the last continue ended at a watchpoint another core hit, inside the other cores' turns: they go on first, and
        // core 0 then as it would have, with no visit it did not owe (Cores.hold); not in the lab's own nested runs (a
        // debugger's call with the interleave off, H-LABWAIT), which take no turns
        if (cores !== null && cores.rest !== null && cores.interleave && !(mtime !== null && mtime.held)) {
          visit = cores.restVisit(); timeKick = cores.rest.timeKick;
          if (cores.goOn()) timeKick = true;
        }
        for (;;) {
          if (visit && S.irqReq && mem.WHIT === null) execInterrupt();
          // a stopping watchpoint hit (a debugger watch, mem.mjs): the continue ends after the accessing instruction,
          // without the main-loop visit, which the next continue makes (cont visits first), as after a breakpoint
          if (mem.WHIT !== null) { result = 'watch'; lastStop = { kind: 'watch', code: 0 }; break; }
          let resumed = !visit;                   // resume(): the paused continue goes on, no visit between
          visit = false;
          let r;
          if (mtime === null) r = cores === null ? run(left(), resumed) : cores.run0(left(), resumed);
          else {
            // machine time: slices that end where the next event falls due (MachineTime.budget), the time committed
            // after each; a request an event raised is handed to the next slice as a kick (run()'s, Cores.run0's),
            // through a budget pause too
            if (!resumed) timeKick = false;
            for (;;) {
              // the woken cores' turns (A-COREWAKE) first, before core 0's next instruction; a request they raise for
              // core 0 is its kick
              if (coreWake !== null && coreWake.due.length && !mtime.held) {
                if (cores.runWoken()) timeKick = true;
                const k0 = S.kick;
                S.kick = false; mtime.sync();
                if (S.kick) timeKick = true;
                S.kick = k0;
                if (mem.WHIT !== null) { r = RUN_VISIT; break; }       // a watchpoint one of them hit: the stop above
              }
              // ISA spec 11.6: a request a commit at this slice boundary raised (the last slice's events,
              // the woken cores' turns) is looked at here, at the boundary after the instruction that reached its
              // time, as run() looks right after an instruction that raised one; handed to run() as a kick it
              // would be looked at only after core 0's next instruction, and not at all when core 0 stands at a
              // breakpoint (run() stops there first: the lab's idle point would see it presented, not taken)
              if (timeKick) { timeKick = false; r = RUN_VISIT; break; }
              const b = mtime.budget(left()), k = timeKick;
              timeKick = false;
              r = cores === null ? run(b, resumed, k) : cores.run0(b, resumed, k);
              S.kick = false;
              mtime.sync();
              mtime.slices++;
              timeKick = S.kick; S.kick = false;
              // a slice that stopped at a breakpoint arrival whose commit raised a request looks before the stop, as
              // an instruction's own raise is looked at before the next pc's breakpoint (above)
              if (r === RUN_BP && timeKick) { timeKick = false; r = RUN_VISIT; }
              if (r !== RUN_LIMIT || (S.limit && S.insns >= S.limit) || S.insns >= end) break;
              resumed = true;
            }
          }
          if (r === RUN_VISIT) { if (mem.WHIT !== null) continue; visit = true; continue; }
          if (r === RUN_LIMIT) {
            if (S.limit && S.insns >= S.limit) lastStop = limitStop();
            else { result = 'paused'; lastStop = { kind: 'paused', code: 0 }; break; }
          } else if (r === RUN_FAULT) { lastStop = { kind: 'fault', code: S.fault.code }; trap(S.fault); }
          else if (r === RUN_BP) lastStop = { kind: 'break', code: 0 };
          break;
        }
      } catch (e) {
        inCont = false;
        if (!(e instanceof Fault)) { chain.ms += clock() - t0; this._endChain(); hostStop(e); throw e; }
        lastStop = { kind: 'fault', code: e.code };
        trap(e);
      }
      inCont = false;
      if (mtime !== null) {
        try { mtime.sync(); mtime.publish(); } catch (e) { chain.ms += clock() - t0; this._endChain(); hostStop(e); throw e; }
      }
      if (mem.WHIT !== null) { if (result === 'watch') lastWatch = mem.WHIT; mem.clearWatchHit(); }
      if (cores !== null && cores.rest !== null && cores.rest.kick0 === undefined) cores.hold(timeKick, visit);
      chain.ms += clock() - t0;
      if (result === 'paused') return result;
      this._endChain();
      return result;
    },
    _endChain() {
      const n = S.insns - chain.i0, ms = chain.ms;
      stats.insns += n;
      stats.guestMs += ms;
      if (n >= LONG_CONT) { stats.longInsns += n; stats.longMs += ms; stats.longEngineMs += stats.engineMs - chain.e0; }
      chain = null;
    },
    step() {
      live(); runnable('step'); notPaused('step');
      const t0 = clock(), i0 = S.insns;
      stats.steps++;
      lastWatch = null; mem.clearWatchHit();
      lastStop = { kind: 'break', code: 0 };
      if (pendingDebug) { pendingDebug = false; return; }
      const account = () => { stats.insns += S.insns - i0; stats.guestMs += clock() - t0; };
      if (mtime !== null) mtime.begin();
      if (S.limit && S.insns + 1 > S.limit) lastStop = limitStop();
      else try { probeStep(); stepAny(); } catch (e) {          // (an instruction fetched from MMIO: interp.mjs)
        if (!(e instanceof Fault)) { account(); hostStop(e); throw e; }
        lastStop = { kind: 'fault', code: e.code };
        trap(e);
      }
      // a watchpoint hit by the stepped instruction, or one waiting since another core's turn outside a continue
      // (Cores.late), is reported (watchHit), with no other effect (no S.kick)
      const hit = cores !== null && cores.late !== null ? cores.late : mem.WHIT;
      if (hit !== null) { if (lastStop.kind === 'break') { lastWatch = hit; lastStop = { kind: 'watch', code: 0 }; pendingDebug = true; if (cores !== null) cores.late = null; } mem.clearWatchHit(); }
      // the instruction's time: no CPU access runs here, so whatever an event throws is a host error
      if (mtime !== null) try { mtime.sync(); mtime.publish(); } catch (e) { account(); hostStop(e); throw e; }
      account();
    },
    // whether this is still the page's machine: a newer createMachine() or an abort ends it, and every call throws then
    current: () => gen === generation,
    dbgRead(a, n) {
      live();
      const out = mem.dbgRead(a, n);
      if (out === null) throw new RspError('E14');
      return out;
    },
    dbgWord(a) { live(); return mem.dbgWord(a); },      // the word there, or -1: read it by dbgRead
    dbgByte(a) { live(); return mem.dbgByte(a); },      // the byte, the same way
    dbgWrite(a, bytes) { live(); runnable('dbgWrite'); notPaused('dbgWrite'); mem.dbgWrite(a, bytes); },
    failed() { return failed; },
    current() { return gen === generation; },    // no newer machine has taken its place, and it is not ended
    stderrTail(size = 600) { const t = stderrLines.join('\n').trim(); return t.slice(Math.max(0, t.length - size)); },

    // ---- the debug API's machine side (src/debug/). Every hook is off at creation and costs nothing while off.
    // The last run's end (cont/resume/step/halt): {kind: 'break' (a breakpoint, or a step that ended normally), 'fault',
    // 'limit' (insn-limit, fault 7), 'paused' (budget), 'watch' (a stopping watchpoint), 'halt' (a paused continue
    // halted), code: the fault code}.
    lastStop() { return lastStop; },
    // The insn limit the machine was made with (0: none): a run ends with 'limit' once insns (register 15) reaches it.
    insnLimit() { live(); return S.limit; },
    // for one call that needs more than the machine's own limit (src/debug/call.mjs runCall's cap), put back after it
    setInsnLimit(n) { live(); S.limit = n; },
    // Exec trace: fn(pc, op) before each instruction executes. mode 'native': every decoded form runs through the
    // helper (setForceHelper), the interrupt looks unchanged; 'one-insn': every instruction runs as a one-instruction
    // TB: the machine must have been created with oneInsn. null: off.
    setExecTrace(fn, { mode = 'native' } = {}) {
      live(); notPaused('setExecTrace');
      if (fn !== null && mode === 'one-insn' && !this.oneInsn) throw new Error("setExecTrace: mode 'one-insn' needs a machine created with oneInsn");
      if (fn !== null && mode !== 'one-insn' && mode !== 'native') throw new Error(`setExecTrace: mode ${mode}: 'native' or 'one-insn'`);
      setExecTrace(fn);
      setForceHelper(fn !== null && mode === 'native' && !this.oneInsn);
    },
    // Exec probes: fn(pc) right before the instruction at each pc of pcs runs (interp.mjs setProbes: in a continue or
    // a single step, at the arrival before its fetch), with nothing of the run changed: no stop, no TB end, no look, no
    // decode kind, so the untraced run's instructions, interrupt looks and stops are the same. [] or null: off.
    setProbes(pcs, fn) { live(); notPaused('setProbes'); setProbes(fn === null ? [] : pcs.map((x) => x >>> 0), fn); },
    // The masked stretches of CPU 0 (src/core/maskwin.mjs MaskWatch), from now on (true) or off. The run is the same.
    setMaskWatch(on) {
      live(); notPaused('setMaskWatch');
      const stack = (sp) => { const b = mem.dbgRead(sp >>> 0, 4 * MASK_STACK); return b === null ? [] : [...new Uint32Array(b.buffer)]; };
      maskWatch = on ? new MaskWatch({ lab: inStubCode, stack }) : null;
      pswWatchers();
    },
    // ... since the last call (MaskWatch.take), of a machine that stopped too; null when off
    takeMasked(most) {
      if (maskWatch === null) return null;
      if (gen !== generation) maskWatch.forget();
      return maskWatch.take(cores !== null && cores.cur !== 0 ? cores.ctx[0].S.insns : S.insns, most);
    },
    // MMIO trace: fn(dir 0/1, addr, value, size, name, cpu 0/-1, err) (mem.mjs). null turns it off.
    setMmioTrace(fn, others = false) { live(); mem.setMmioTrace(fn, others); },   // others: fn ignores core 0's accesses
    // Interrupt trace: fn(0, irq, level, pc, insns) per presentation, fn(1, level, pc, insns) per acceptance.
    setIrqTrace(fn) { live(); setIrqTrace(fn); },
    // VSC register-write trace: fn(channel, offset, value, old, now) per CPU store the VSC took (dev/vsc.mjs).
    setVscTrace(fn) { live(); setVscTrace(fn); },
    // Watchpoints: [{id, lo, hi (exclusive), kind: 1 read, 2 write, 3 access, stop}] (per virtual address; [] clears).
    // A stopping hit inside a continue ends it with 'watch' after the accessing instruction (watchHit()); a logging hit
    // is appended to the watch log (drainWatchLog(), or onLog(record) when given) and changes nothing else. With the
    // cores option a hit is any core's, its record's core says which: another core's ends its turn after the accessing
    // instruction and the continue with it, core 0 (getRegs) between two of its instructions (src/core/cores.mjs).
    setWatchpoints(list, { onLog = null } = {}) {
      live(); notPaused('setWatchpoints');
      for (const r of list) {
        if (!(r.lo >= 0 && r.hi <= 2 ** 32 && r.lo < r.hi) || ![1, 2, 3].includes(r.kind)) throw new RangeError(`setWatchpoints: ${JSON.stringify(r)}: lo < hi within 32 bits, kind 1, 2 or 3`);
      }
      watchHooks.log = onLog ?? logHit;
      if (cores !== null) cores.late = null;
      mem.setWatchpoints(list, watchHooks);
    },
    watchHit() { return lastWatch; },
    // The oldest limit entries (all by default) taken off the log; watchLogState(): {kept, dropped} (dropped: the hits
    // the cap dropped since the last call, which resets it).
    drainWatchLog(limit = Infinity) {
      if (limit >= watchLog.length) { const out = watchLog; watchLog = []; return out; }
      return watchLog.splice(0, limit);
    },
    watchLogState() { const r = { kept: watchLog.length, dropped: watchDropped }; watchDropped = 0; return r; },
    // Snapshot at a stop (never while a continue is paused, never after a host error): guest memory and the memory
    // tables (mem.mjs), the CPU, the interpreter's window segments, every device (src/debug/snapshot.mjs), the ISC
    // locks, the stderr lines, the stats and what the strict mode watches (strict.mjs save; its findings stay).
    // Breakpoints, watchpoints and trace hooks are debugger state and stay as they are; the decode cache is dropped at
    // a restore. A restore also clears a host error that happened after the snapshot (the whole machine state comes
    // back).
    snapshot() {
      live(); notPaused('snapshot');
      if (failed !== null) throw new HostStopped('snapshot', failed);
      const cpuS = {};
      for (const k of Object.keys(S)) if (k !== 'intc') cpuS[k] = S[k];
      return { gen: myGen, mem: mem.memSnapshot(), R: R.slice(), S: cpuS, interp: interpState(),
        devices: snapshotDevices(withEncoder(this.devices), [m, ...Object.values(withEncoder(this.devices)), ...busViews, rom], mem.buf),
        cores: cores !== null ? cores.snapshot() : null,
        isc: isc.slice(), stderrLines: stderrLines.slice(), stderrBase, stats: { ...stats }, pendingDebug,
        strict: strict?.save?.() ?? null };
    },
    restore(snap) {
      live(); notPaused('restore');
      if (snap.gen !== myGen) throw new Error('restore: a snapshot of another machine');
      mem.memRestore(snap.mem);
      R.set(snap.R);
      for (const [k, v] of Object.entries(snap.S)) S[k] = v;
      setInterpState(snap.interp);
      flushDecode();
      const devs = withEncoder(this.devices);
      if (!Object.hasOwn(snap.devices, 'venc')) delete devs.venc;           // set since the snapshot: vdec forgets it
      restoreDevices(devs, snap.devices);
      if (cores !== null) cores.restore(snap.cores);
      isc.set(snap.isc);
      stderrLines.length = 0; stderrLines.push(...snap.stderrLines); stderrBase = snap.stderrBase;
      Object.assign(stats, snap.stats);
      pendingDebug = snap.pendingDebug;
      failed = null; lastStop = null; lastWatch = null; mem.clearWatchHit();
      if (snap.strict !== null) strict.back(snap.strict);
      if (maskWatch !== null) maskWatch.forget();
    },
    snapshotBytes(snap) { return snap.mem.data.length + devicesBytes(snap.devices) + 4 * snap.R.length + (snap.cores ? 4 * snap.R.length : 0); },
    // The CPU's whole context at a stop, for a nested harness run there and back (src/debug/call.mjs at a debug stop):
    // every CPU word with the ones getRegs leaves out (the flags' undefined bits, the PSW hazard), the run loop's flags
    // but the interrupt request (the controller's line, which the nested run does not roll back), the interpreter's
    // TB-start record, the strict mode's interrupt hold, a pending debug stop and the last stop. Memory and devices are
    // not in it.
    cpuContext() {
      live(); notPaused('cpuContext');
      if (cores !== null && cores.cur !== 0) throw new Error('cpuContext: must be on core 0');
      const cpuS = {};
      for (const k of Object.keys(S)) if (k !== 'intc' && k !== 'irqReq') cpuS[k] = S[k];
      return { gen: myGen, R: R.slice(), S: cpuS, interp: interpState(), hold: hold?.save() ?? null, pendingDebug, lastStop, lastWatch };
    },
    setCpuContext(c) {
      live(); runnable('setCpuContext'); notPaused('setCpuContext');
      if (c.gen !== myGen) throw new Error('setCpuContext: the context of another machine');
      const n = S.insns;
      R.set(c.R);
      for (const [k, v] of Object.entries(c.S)) S[k] = v;
      if (maskWatch !== null) maskWatch.regs(n, S.insns, R[PSW]);
      if (hold !== null) hold.back(c.hold);
      setInterpState(c.interp);
      pendingDebug = c.pendingDebug; lastStop = c.lastStop; lastWatch = c.lastWatch;
    },
  });
  // the data-cache model (--strict cache): every device that has the bus reads through a view of it that shows the model
  // the read, with the device's name
  if (strict?.cache) {
    for (const [name, dev] of Object.entries(m.devices)) {
      if (dev.bus !== bus) continue;
      busViews.push(dev.bus = bus.seenBy((o, len) => strict.cache.model.dma(name, o, len)));
    }
  }
  stats.createMs = clock() - tCreate;
  for (const fn of ON_MACHINE.slice()) fn(m);
  return m;
}
