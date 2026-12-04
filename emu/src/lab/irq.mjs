// Interrupts in OM-Emu (the firmware addresses, the debugger views of the
// interrupt controller and of the timer block, cpu_store, run_to_event, the M10B inter-CPU doorbell request).
import { A } from '../fw/model.mjs';
import { RuntimeError } from './errors.mjs';
import { BOARD, timerIrq } from '../fw/board.mjs';
import { show } from '../util/show.mjs';
import { pack as spack, u32 } from '../util/bytes.mjs';
import { hexDigits as fx } from '../util/hex.mjs';
import {
  DEBUG_BASE, DOORBELL_BASE, DEBUG_MAGIC,
  D_MAGIC, D_VERSION, D_GATE_MODE,
  D_PRESENTED_TOTAL, D_ACCEPTED_TOTAL, D_REQUEST, D_LEVEL_MASK, D_ERR_TOTAL,
  D_IPI_WRITES, D_DOORBELL_RESULT, D_IPI_REPEATS, D_PRESENT_NOW,
  D_PENDING, D_IPI_REQ, D_XCPU_TOTAL, D_XCPU_RING,
  D_ERR_RING, ERR_SLOTS, D_LINES, D_TEST,
  D_PRESENTED_RING, D_ACCEPTED_RING, RING_SLOTS, XCPU_RING_SLOTS,
  GATE_OFF, GATE_PC, GATE_ANY, TEST_OFF, TEST_LEVEL, TEST_ONCE, ERRORS,
} from '../dev/intc-abi.mjs';

// the board's vector page (src/fw/board.mjs vector_page, E143's 0x60030000, which the machine gives the core): a board
// fact read from the vector init's stores, not a firmware address A() translates (no data of the image sits there to
// place); a body's level slots must lie in it (NativeKernel.boot)
export const VECTOR_PAGE = BOARD.vector_page;
export const LEVEL_SLOTS = { 0: A(0x5000F000), 1: A(0x5000F038), 2: A(0x5000F040), 3: A(0x5000F048), 4: A(0x5000F050), 5: A(0x5000F058), 6: A(0x5000F060) };
export const VECINIT = A(0x5000F068), IVAR = 0x8000;
const GXICR = 0x8940;
export const IAGR = 0x8A00;
export const ENTRY = A(0x50017D41);
const ENTRY_END = A(0x50017E83);
export const SAVE = A(0x5000F259), RESTORE = A(0x5000F26E);
export const LEVEL_HANDLERS = { 0: A(0x5002E7DE), 1: A(0x5002E79B), 2: A(0x5002E758), 3: A(0x5002E715), 4: A(0x5002E6D2), 5: A(0x5002E68F), 6: A(0x5002E64C) };
export const ATTACH = A(0x5002E84E), ATTACH_WRAPPER = A(0x50053F76), HANDLER_TABLE = A(0xA32600C0), SHADOW_MASK = A(0xA325EA80);
export const DEFAULT_HANDLER = A(0x5002EAF2), IDLE_PSW = 0x0F00;
// the model's controller and timer block (src/fw/board.mjs; E143: these four banks, 356 IRQs, OSD engine 310, IPI 324,
// timer channel n on IRQ 137 + n, 34 channels)
export const BANKS = BOARD.intc.banks;
const IRQS = BOARD.intc.irqs, LEVELS = 7;
export const IRQ_OSD_ENGINE = BOARD.intc.irq_osd_engine;
// inter-CPU doorbell (M10B)
export const IRQ_IPI = BOARD.intc.irq_ipi, IPI_INIT = A(0x5002CE4D), IPI_POOL = A(0xA325A998), IPI_POOL_SIZE = 256 * 64;
export const IPI_POST = A(0x50035AFD), IPI_STORE = A(0x50035BD1), IPI_DESC = A(0x60092CD4);
const IPI_REGS = A(0x60092DD4);
export const IPI_HANDLER0 = A(0x5002D83A);
// the drain routine per descriptor bit
export const IPI_DRAIN = { 8: A(0x50035BE0), 16: A(0x50035C34), 32: A(0x50035C88), 64: A(0x50035CDC) };
export const irq_timer = timerIrq;
export const DEBUG = DEBUG_BASE, DOORBELL = DOORBELL_BASE;
const STORE_STUB = A(0xA2100480);
export {
  D_MAGIC, D_PRESENTED_TOTAL, D_ACCEPTED_TOTAL, D_REQUEST, D_IPI_WRITES, D_IPI_REPEATS,
  RING_SLOTS, XCPU_RING_SLOTS,
  GATE_OFF, GATE_PC, GATE_ANY, TEST_OFF, TEST_LEVEL, TEST_ONCE, ERRORS,
};

const pack = (...vs) => { const b = new Uint8Array(4 * vs.length); const d = new DataView(b.buffer); vs.forEach((v, i) => d.setUint32(4 * i, v >>> 0, true)); return b; };

export function cpu_store(sim, address, value, stub = STORE_STUB) {
  const after = sim.cpu_store(address, value, stub);
  if (after.fault || after.pc !== stub + 1) {
    throw new RuntimeError(`store 0x${(value >>> 0).toString(16)} to 0x${fx(address >>> 0, 8)}: fault ${after.fault} at 0x${fx(after.pc, 8)}`);
  }
}

export class IntcDebug {
  constructor(sim) {
    this.sim = sim;
    let magic;
    try { magic = sim.u32(DEBUG + D_MAGIC); } catch (e) {
      if (e instanceof RuntimeError) throw new RuntimeError(`the machine has no interrupt controller window (${e.message})`);
      throw e;
    }
    if (magic !== DEBUG_MAGIC) throw new RuntimeError(`interrupt controller window magic 0x${fx(magic, 8)}: not emu's interrupt controller model`);
    this.presented_seen = 0;
    this.log = [];
    this.lost = 0;                     // presentations the ring had overwritten at a sync (null in the log)
  }
  u32(offset) { return this.sim.u32(DEBUG + offset); }
  set_gate(mode, pc = 0) { this.sim.write(DEBUG + D_GATE_MODE, pack(mode, pc)); }
  gate() { const b = this.sim.read(DEBUG + D_GATE_MODE, 8); return [u32(b, 0), u32(b, 4)]; }
  level_mask() { return this.u32(D_LEVEL_MASK); }
  pending() { return this.level_mask() !== 0; }
  present_now() {
    const b = this.sim.read(DEBUG + D_PRESENT_NOW, 28), out = new Map();
    for (let level = 0; level < 7; level++) { const w = u32(b, 4 * level); if (w) out.set(level, Math.floor(w / 4) - 1); }
    return out;
  }
  level(irq) { return this.sim.u32(BANKS[0] + 4 * irq); }
  bank_level(bank, irq) { return this.sim.u32(BANKS[bank] + 4 * irq); }
  line(irq) { const b = this.sim.read(DEBUG + D_LINES + irq, 1)[0]; return [!!(b & 1), !!(b & 2), !!(b & 0x80)]; }
  _ring(totalOffset, base, since = 0, slots = RING_SLOTS) {
    const total = this.u32(totalOffset), first = Math.max(since, total - slots), out = [];
    for (let n = first; n < total; n++) {
      const b = this.sim.read(DEBUG + base + 16 * (n % slots), 16);
      out.push([u32(b, 0), u32(b, 4), u32(b, 8), u32(b, 12)]);
    }
    return [total, out];
  }
  presented(since = 0) { return this._ring(D_PRESENTED_TOTAL, D_PRESENTED_RING, since); }
  accepted(since = 0) {
    const [total, rows] = this._ring(D_ACCEPTED_TOTAL, D_ACCEPTED_RING, since);
    return [total, rows.map(([lv, pc, lo, hi]) => [lv, pc, lo + hi * 4294967296])];
  }
  // the presentations since the last sync, oldest first, onto the log. The ring keeps the last RING_SLOTS: more
  // between two syncs (the lab syncs at the idle point; a task that runs long with interrupts taken inside it, as the
  // camera's tasks do, H-TASKPSW, docs/hle-gaps/4.1.md 4.1.27) leave the overwritten ones as null entries, counted in
  // lost, so the log's length stays the presentations' count
  sync() {
    const total = this.u32(D_PRESENTED_TOTAL);
    if (total !== this.presented_seen) {
      const gone = total - this.presented_seen - RING_SLOTS;
      if (gone > 0) { this.lost += gone; for (let k = 0; k < gone; k++) this.log.push(null); }
      const [, rows] = this.presented(this.presented_seen);
      this.presented_seen = total;
      for (const r of rows) this.log.push(r[0]);
    }
    return this.log;
  }
  errors() {
    const total = this.u32(D_ERR_TOTAL), out = [];
    for (let n = Math.max(0, total - ERR_SLOTS); n < total; n++) {
      const b = this.sim.read(DEBUG + D_ERR_RING + 16 * (n % ERR_SLOTS), 16);
      const kind = u32(b, 0);
      out.push({ name: ERRORS[kind] ?? kind, addr: u32(b, 4), value: u32(b, 8), pc: u32(b, 12) });
    }
    return [total, out];
  }
  version() { return this.u32(D_VERSION); }
  // +0x808 pending bits of a bank (A-IPI), from the debug window (no side effect).
  ipi_pending(bank) { return this.u32(D_PENDING + 4 * bank); }
  // [total, [(bank, value, pc, insns_lo)]] of the sets of banks 1..3.
  xcpu(since = 0) { return this._ring(D_XCPU_TOTAL, D_XCPU_RING, since, XCPU_RING_SLOTS); }
  // Doorbell cmd 2: pending[bank] = (pending[bank] & ~clear) | set_ (one CPU store from harness code).
  ipi_request(bank, set_ = 0, clear = 0, stub = STORE_STUB) {
    if (this.version() < 2) throw new RuntimeError('interrupt controller window version < 2 (no +0x808 model)');
    this.sim.write(DEBUG + D_IPI_REQ, spack('<III', bank, set_, clear));
    cpu_store(this.sim, DOORBELL, 2, stub);
    const result = this.u32(D_DOORBELL_RESULT);
    if (result) throw new RuntimeError(`ipi request bank ${bank} set 0x${set_.toString(16)} clear 0x${clear.toString(16)}: doorbell result ${ERRORS[result] ?? result}`);
  }
  set_test(lines, stub = STORE_STUB) {
    for (const [irq, mode] of lines) this.sim.write(DEBUG + D_TEST + irq, new Uint8Array([mode]));
    cpu_store(this.sim, DOORBELL, 1, stub);
    const result = this.u32(D_DOORBELL_RESULT);
    if (result) throw new RuntimeError(`test lines ${show(lines)}: doorbell result ${ERRORS[result] ?? result}`);
  }
}

export const TIMER = 0x98900000, TIMER_DEBUG = 0x89A10000;
export const T_MAGIC = 0x000, T_T = 0x008, T_IE = 0x010;
const T_STATUS = 0x014;
export const T_ERR_TOTAL = 0x018;
const T_NOTE_TOTAL = 0x01C, T_ERR_RING = 0x040, T_CH = 0x100;
export const T_USMODE = 0x030;
const TIMER_CHANNELS = BOARD.timer.channels;

export class TimerDebug {
  constructor(sim) {
    this.sim = sim;
    let magic;
    try { magic = sim.u32(TIMER_DEBUG + T_MAGIC); } catch (e) {
      if (e instanceof RuntimeError) throw new RuntimeError(`the machine has no timer debug window (${e.message})`);
      throw e;
    }
    if (magic !== 0x524D4954) throw new RuntimeError(`timer debug window magic 0x${fx(magic, 8)}: not emu's timer model`);
  }
  u32(offset) { return this.sim.u32(TIMER_DEBUG + offset); }
  time() { const b = this.sim.read(TIMER_DEBUG + T_T, 8); return u32(b, 0) + u32(b, 4) * 4294967296; }
  ie() { return this.u32(T_IE); }
  status() { return this.u32(T_STATUS); }
  channel(n) {
    const b = this.sim.read(TIMER_DEBUG + T_CH + 0x40 * n, 0x30);
    const q = (o) => u32(b, o) + u32(b, o + 4) * 4294967296;
    return { ctl: u32(b, 0), reload: u32(b, 4), running: u32(b, 8), t0: q(0x0C), period: q(0x14), next: q(0x1C),
      expiries: u32(b, 0x24), overruns: u32(b, 0x28), unwritten_read: u32(b, 0x2C) };
  }
  running() { const out = new Map(); for (let n = 1; n < 33; n++) { const c = this.channel(n); if (c.running) out.set(n, c); } return out; }
  errors() {
    const total = this.u32(T_ERR_TOTAL), out = [];
    for (let n = Math.max(0, total - 8); n < total; n++) {
      const b = this.sim.read(TIMER_DEBUG + T_ERR_RING + 16 * (n % 8), 16);
      out.push({ offset: u32(b, 0), size: u32(b, 4), value: u32(b, 8), pc: u32(b, 12) });
    }
    return [total, out];
  }
}

export const VSC_DEBUG = 0x89800000;
const VSC_DOORBELL = 0x89810000;
const CLOCK_ARG0 = 0x20, CLOCK_LAST_RESULT = 0x1C, CLOCK_EVENT_SOURCES = 0x30;
export const CMD_RUN_TO_EVENT = 5;

export function run_to_event(sim, limit, stub = STORE_STUB) {
  sim.write(VSC_DEBUG + CLOCK_ARG0, pack(limit % 4294967296, Math.floor(limit / 4294967296)));
  cpu_store(sim, VSC_DOORBELL, CMD_RUN_TO_EVENT, stub);
  if (sim.u32(VSC_DEBUG + CLOCK_LAST_RESULT)) throw new RuntimeError(`RUN_TO_EVENT(${limit}) refused`);
  return sim.u32(VSC_DEBUG + CLOCK_EVENT_SOURCES);
}
