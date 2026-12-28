// OM-1 interrupt controller, strict model, and its lab windows, the inter-CPU pending
// bits of M10B included (A-IPI: bank +0x808 set / +0x80c clear, doorbell command 2, the xcpu ring of banks 1..3), with
// check_irq's mutant negative controls (MUT_HIGHEST_LEVEL, MUT_HIGHEST_IRQ, MUT_IPI_NO_CLEAR, from the machine's
// mutant option). Gate mode 2's extra look at the next TB start after a request rises is the interpreter's
// (interp.mjs, S.kick).
import { BUS, K_MMIO, K_ROMD, addRegion, allocWindow, buf, U8, ctx } from '../core/mem.mjs';
import { BOARD, timerIrq } from '../fw/board.mjs';
import {
  DEBUG_BASE, DEBUG_SIZE, DOORBELL_BASE, DEBUG_MAGIC, D,
  GATE_OFF, GATE_PC, GATE_ANY, TEST_ONCE,
  ERR_UNKNOWN, ERR_LEVEL_VALUE, ERR_TEST_DRIVEN, ERR_DEBUG_CPU, ERR_DOORBELL,
} from './intc-abi.mjs';
import { hex8 } from '../util/hex.mjs';

// the model's controller (src/fw/board.mjs; E143: 4 banks, 356 IRQs, the offsets named below)
const B = BOARD.intc;
const IRQS = B.irqs, LEVELS = 7;
export const BANKS = B.banks.length;
export const IRQ_OSD_ENGINE = B.irq_osd_engine;
const IRQ_IPI = B.irq_ipi;
// the kick's IRQ (A-KICK, a second core only): the one after IRQ_IPI; E143's 325, whose level register is a bank's
// +0x514 (the CPU entries write 0x40 there, the kernel's INTC inits 0, D) and whose handler 0x50003faf writes 1 to its
// +0x814
const IRQ_KICK = B.irq_ipi + 1;
export const IRQ_VSC = (c) => B.irq_vsc0 + 2 * c, IRQ_TIMER = timerIrq;
const BANK_BASE = B.banks;
const PRESENTED = B.presented, IPI_SET = B.ipi_set, IPI_CLEAR = B.ipi_clear, KICK = B.kick, CTL = B.ctl, BELL = B.bell ?? null;   // bell: the E143 board's only
// A core's word around its halt in the camera's sleep (E143 0x50038739, 0x50038784, D): 1 before it, 127 after. While it is
// 1 a kick ends the core's halt (cores.mjs _kicked; A-SUSPEND-3, src/lab/suspend.mjs); it may be a mask of the seven
// interrupt levels (?), which the lab does not apply. The E143 board's only
const SLEEP_MASK = B.sleep_mask ?? null;
// The presentable IRQs per level as bitsets (W words of 32 IRQs per level): bit irq of level l's set is up while the
// bank's level register for irq is 1 << l and its request is high, so the presented IRQ of a level is its set's
// lowest bit (the highest under MUT_HIGHEST_IRQ), as a scan of the IRQs in order would find it.
const W = (IRQS + 31) >>> 5;
const ctz32 = (x) => 31 - Math.clz32(x & -x);
const MUT_HIGHEST_LEVEL = 23, MUT_HIGHEST_IRQ = 27, MUT_IPI_NO_CLEAR = 31;
// The debugger's interrupt trace (src/debug/): IT(0, irq, level, pc, insns) at every presentation the presented ring
// records (a CPU read of bank 0's +0x700 register that names an IRQ), IT(1, level, pc, insns) at every acceptance
// (cpu.mjs execInterrupt). insns is the full count; the rings keep its low word (presented) or both words (accepted).
let IT = null;
export function setIrqTrace(f) { IT = f; }

export class Intc {
  constructor(machine) {
    IT = null;
    this.m = machine;
    this.level = BANK_BASE.map(() => new Uint32Array(IRQS));
    this.sleepMask = new Uint32Array(BANKS);
    this.r884 = new Uint32Array(BANKS); this.r810 = new Uint32Array(BANKS); this.pending = new Uint32Array(BANKS);
    // A-BELL: each bank's doorbell word (src/fw/board.mjs intc.bell): a write sets its bits, the acknowledge clears
    // them, and its IRQ is high while one is set; far: the words the A53 is rung by, all banks' as one, kept until the
    // lab's node 4 takes them
    this.bell = new Uint32Array(BANKS); this.far = 0;
    this.line = new Uint8Array(IRQS); this.test = new Uint8Array(IRQS); this.driven = new Uint8Array(IRQS);
    this.presentedMask = 0;
    this.act = new Uint32Array(LEVELS * W);  // bank 0's presentable IRQs per level (W above)
    this.setIrq = null;                      // the machine's set_irq callback
    this.onKick = null;                      // onKick(bank) at each kick (src/core/cores.mjs)
    // The other cores (src/core/cores.mjs, createMachine's cores option; none, the default: bank 0 alone presents):
    // each one's bank b presents to it as bank 0 to CPU 0, with IRQ 324's line its own pending bits and IRQ 325's line
    // its own kick (A-KICK: +0x810 = 1 raises it, +0x814 = 1 clears it); cur names the core the CPU model runs (0 or
    // one of those banks), whose bank the CPU side's calls read; the other cores take their interrupts at any
    // instruction (H-CPU2GATE). Their presentations and acceptances are counted and kept per bank here (log), not in
    // the lab window's rings. secs: their records {b, act (the presentable IRQs per level, as act), mask, setIrq, log}
    // in the order enabled (one array, no second reference to a record: the machine's snapshot walker copies each
    // field on its own, src/debug/snapshot.mjs); b2 / log2: the first one's bank and log (CPU 2's,
    // docs/hle-gaps/4.6.md 4.6.1).
    this.secs = []; this.cur = 0; this.kick = new Uint8Array(BANKS);
    this.kicks = [];                         // with a second core: every +0x810 write of 1 {bank, pc, insns}
    const off = allocWindow(DEBUG_SIZE);
    this.dbg = U8.subarray(off, off + DEBUG_SIZE);
    this.d32 = new Uint32Array(buf, off, DEBUG_SIZE / 4);
    this.dset(D.MAGIC, DEBUG_MAGIC);
    this.dset(D.VERSION, 2);
    this.driven[IRQ_IPI] = 1;
    this.dbg[D.LINES + IRQ_IPI] = 0x80;
    if (BELL !== null) this.drive(BELL.irq);
    for (let b = 0; b < BANKS; b++) {
      addRegion({ base: BANK_BASE[b], size: 0x1000, kind: K_MMIO, name: 'om1.intc',
        dev: { read: (a, w, dbg) => this.bankRead(b, a - BANK_BASE[b], w, dbg),
               write: (a, v, w, dbg) => this.bankWrite(b, a - BANK_BASE[b], v, w, dbg) } });
    }
    addRegion({ base: DEBUG_BASE, size: DEBUG_SIZE, kind: K_ROMD, off, name: 'om1.lab-intc-debug',
      dev: { romdWrite: (a, v) => { this.recordError(ERR_DEBUG_CPU, a, v, 'CPU write to the lab window'); throw BUS; } } });
    addRegion({ base: DOORBELL_BASE, size: 4, kind: K_MMIO, name: 'om1.lab-intc-doorbell',
      dev: { read: (a, w, dbg) => this.doorbellRead(a, w, dbg), write: (a, v, w, dbg) => this.doorbellWrite(a - DOORBELL_BASE, v, w, dbg) } });
  }
  get b2() { return this.secs.length ? this.secs[0].b : null; }
  get log2() { return this.secs.length ? this.secs[0].log : null; }
  // another core's bank b's record, or undefined
  secOf(b) { for (const e of this.secs) if (e.b === b) return e; return undefined; }
  dget(o) { return this.d32[o >> 2]; }
  dset(o, v) { this.d32[o >> 2] = v; }
  recordError(kind, addr, value, what) {
    const total = this.dget(D.ERR_TOTAL), slot = D.ERR_RING + (total % D.ERR_SLOTS) * 16;
    this.dset(slot, kind); this.dset(slot + 4, addr); this.dset(slot + 8, value); this.dset(slot + 12, ctx.pc());
    this.dset(D.ERR_TOTAL, total + 1);
    this.m.stderr(`om-emu: intc ${what} ${hex8(addr)} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
  }
  // ---- presentation
  high(irq) { return this.line[irq] !== 0 || this.test[irq] !== 0; }
  // Another core's bank b (src/core/cores.mjs): IRQ 324 high while its pending bits are, IRQ 325 while its kick is.
  highB(b, irq) {
    return irq === IRQ_IPI ? this.pending[b] !== 0 : irq === IRQ_KICK ? this.kick[b] !== 0
      : BELL !== null && irq === BELL.irq ? this.bell[b] !== 0 : this.line[irq] !== 0 || this.test[irq] !== 0;
  }
  // irq's bit in a set of per-level bitsets: up in level l's alone while lv is 1 << l (bankWrite admits 0 or one-hot
  // values below 1 << LEVELS only) and its request is high
  static place(act, irq, lv, high) {
    const w = irq >>> 5, bit = 1 << (irq & 31);
    for (let o = w; o < LEVELS * W; o += W) act[o] &= ~bit;
    if (lv !== 0 && high) act[(31 - Math.clz32(lv)) * W + w] |= bit;
  }
  // the sets after a change of irq's request or level register
  upd(irq) { Intc.place(this.act, irq, this.level[0][irq], this.high(irq)); }
  upd2(irq) { for (const e of this.secs) Intc.place(e.act, irq, this.level[e.b][irq], this.highB(e.b, irq)); }
  static first(act, level) {
    for (let w = 0, o = level * W; w < W; w++, o++) if (act[o] !== 0) return (w << 5) + ctz32(act[o]);
    return -1;
  }
  presented(level) {
    if (this.m.mutant === MUT_HIGHEST_IRQ) {
      for (let w = W - 1, o = level * W + w; w >= 0; w--, o--) if (this.act[o] !== 0) return (w << 5) + 31 - Math.clz32(this.act[o]);
      return -1;
    }
    return Intc.first(this.act, level);
  }
  lineByte(irq) { this.dbg[D.LINES + irq] = (this.line[irq] ? 1 : 0) | (this.test[irq] ? 2 : 0) | (this.driven[irq] ? 0x80 : 0); }
  recomputeB(e) {
    let mask = 0;
    for (let l = 0; l < LEVELS; l++) if (Intc.first(e.act, l) >= 0) mask |= 1 << l;
    e.mask = mask;
    e.setIrq(mask !== 0);
  }
  recompute2() { for (const e of this.secs) this.recomputeB(e); }
  // another core's bank b, presenting to it from now on (setIrq: its request line)
  enableSecond(b, setIrq) {
    if (b === 0 || b >= BANKS || this.secOf(b)) throw new RangeError(`intc: bank ${b} cannot present to another core`);
    const e = { b, act: new Uint32Array(LEVELS * W), mask: 0, setIrq, log: { presented: 0, accepted: 0, first: [] } };
    this.secs.push(e);
    this.driven[IRQ_KICK] = 1; this.dbg[D.LINES + IRQ_KICK] |= 0x80;
    // the bank's level registers were stored while it presented to no one
    for (let irq = 0; irq < IRQS; irq++) Intc.place(e.act, irq, this.level[b][irq], this.highB(b, irq));
    this.recomputeB(e);
  }
  // A-KICK: bank 0's kick drives IRQ 325's line as bank 0's pending bits drive IRQ 324's; another core's, its bank
  kickUpdate(b) {
    const e = this.secOf(b);
    if (e) { Intc.place(e.act, IRQ_KICK, this.level[b][IRQ_KICK], this.highB(b, IRQ_KICK)); this.recomputeB(e); }
    if (b === 0) this.setLine(IRQ_KICK, this.kick[0] !== 0);
  }
  // A-BELL: bank b's doorbell word after a change, as kickUpdate
  bellUpdate(b) {
    const e = this.secOf(b), irq = BELL.irq;
    if (e) { Intc.place(e.act, irq, this.level[b][irq], this.highB(b, irq)); this.recomputeB(e); }
    if (b === 0) this.setLine(irq, this.bell[0] !== 0);
  }
  // rung by the A53 (src/lab/a53node.mjs), as by a CPU's write
  ring(b, bits) { this.bell[b] |= bits; this.bellUpdate(b); }
  // The lab window's line bytes follow each change of a line or test line where it is made (lineByte), all of them
  // after the doorbell's test lines and at connect; recompute below derives the request from the sets alone.
  linesAll() { for (let irq = 0; irq < IRQS; irq++) this.lineByte(irq); }
  recompute() {
    let mask = 0;
    for (let l = 0; l < LEVELS; l++) {
      const irq = this.presented(l);
      this.dset(D.PRESENT_NOW + 4 * l, irq < 0 ? 0 : (irq + 1) * 4);
      if (irq >= 0) mask |= 1 << l;
    }
    this.presentedMask = mask;
    this.dset(D.LEVEL_MASK, mask);
    this.dset(D.REQUEST, mask !== 0 ? 1 : 0);
    // every set_irq(true) is a CPU kick: the machine's callback sets S.kick.
    if (this.setIrq) this.setIrq(mask !== 0);
    if (this.secs.length) this.recompute2();
  }
  setLine(irq, level) {
    const v = level ? 1 : 0;
    if (irq >= IRQS || this.line[irq] === v) return;
    this.line[irq] = v;
    this.upd(irq); this.upd2(irq); this.lineByte(irq);
    this.recompute();
  }
  drive(irq) { this.driven[irq] = 1; this.dbg[D.LINES + irq] |= 0x80; }
  // ---- inter-CPU pending bits (A-IPI): bank 0's bits drive IRQ 324's line, another core's (enableSecond) IRQ 324 in
  // its own bank; those of a bank with no core drive nothing. Every set of banks 1..3 is logged in the xcpu ring {bank,
  // value, pc, insns lo}. A set whose bits are pending already counts.
  ipiUpdate(b) {
    this.dset(D.PENDING + 4 * b, this.pending[b]);
    const e = this.secOf(b);
    if (e) { Intc.place(e.act, IRQ_IPI, this.level[b][IRQ_IPI], this.highB(b, IRQ_IPI)); this.recomputeB(e); }
    if (b === 0) this.setLine(IRQ_IPI, this.pending[0] !== 0);
  }
  ipiSet(b, value) {
    if (this.pending[b] & value) this.dset(D.IPI_REPEATS, this.dget(D.IPI_REPEATS) + 1);
    this.pending[b] |= value;
    if (b !== 0) {
      const total = this.dget(D.XCPU_TOTAL), slot = D.XCPU_RING + (total % D.XCPU_RING_SLOTS) * 16;
      this.dset(slot, b); this.dset(slot + 4, value); this.dset(slot + 8, ctx.pc()); this.dset(slot + 12, ctx.insns() % 4294967296);
      this.dset(D.XCPU_TOTAL, total + 1);
    }
    this.ipiUpdate(b);
  }
  ipiClear(b, value) {
    if (this.m.mutant !== MUT_IPI_NO_CLEAR) this.pending[b] &= ~value;    // check_irq I10 negative control
    this.ipiUpdate(b);
  }
  // ---- CPU side (cpu.mjs execInterrupt): the level to present now, gate applied, or -1
  irqLevel(pc) {
    if (this.cur !== 0) { const m2 = this.secOf(this.cur).mask; return m2 ? 31 - Math.clz32(m2 & -m2) : -1; }   // H-CPU2GATE
    const mode = this.dget(D.GATE_MODE), mask = this.presentedMask;
    if (!mask || mode === GATE_OFF || (mode === GATE_PC && (pc >>> 0) !== this.dget(D.GATE_PC))) return -1;
    if (mode !== GATE_PC && mode !== GATE_ANY) return -1;
    if (this.m.mutant === MUT_HIGHEST_LEVEL) return 31 - Math.clz32(mask);
    return 31 - Math.clz32(mask & -mask);                     // ctz32
  }
  // The gate (the run loop watches a gate-1 pc, machine.mjs cont).
  gateMode() { return this.cur !== 0 ? GATE_ANY : this.dget(D.GATE_MODE); }
  gatePc() { return this.dget(D.GATE_PC) | 0; }
  irqAccepted(level, pc, insns) {
    if (this.cur !== 0) { this.secOf(this.cur).log.accepted += 1; return; }
    if (IT !== null) IT(1, level, pc >>> 0, insns);
    const total = this.dget(D.ACCEPTED_TOTAL), slot = D.ACCEPTED_RING + (total % D.RING_SLOTS) * 16;
    this.dset(slot, level); this.dset(slot + 4, pc); this.dset(slot + 8, insns % 4294967296);
    this.dset(slot + 12, Math.floor(insns / 4294967296)); this.dset(D.ACCEPTED_TOTAL, total + 1);
  }
  connect(setIrq) { this.setIrq = setIrq; this.linesAll(); this.recompute(); }
  // ---- banks
  bankRead(b, off, size, dbg) {
    if (size === 4 && !(off & 3)) {
      if (off < 4 * IRQS) return this.level[b][off >> 2];
      if (off >= PRESENTED && off < PRESENTED + 4 * LEVELS) {
        const e = b === 0 ? null : this.secOf(b) ?? null;
        const level = (off - PRESENTED) >> 2, irq = b === 0 ? this.presented(level) : e !== null ? Intc.first(e.act, level) : -1;
        const data = irq < 0 ? 0 : (irq + 1) * 4;
        if (irq >= 0 && !dbg && b !== 0) {                     // another core's: counted, the first 64 kept
          const l2 = e.log;
          l2.presented += 1;
          if (l2.first.length < 64) l2.first.push([irq, level, ctx.pc() >>> 0, ctx.insns()]);
        } else if (irq >= 0 && !dbg) {
          const total = this.dget(D.PRESENTED_TOTAL), slot = D.PRESENTED_RING + (total % D.RING_SLOTS) * 16;
          this.dset(slot, irq); this.dset(slot + 4, level); this.dset(slot + 8, ctx.pc());
          this.dset(slot + 12, ctx.insns() % 4294967296); this.dset(D.PRESENTED_TOTAL, total + 1);
          if (IT !== null) IT(0, irq, level, ctx.pc() >>> 0, ctx.insns());
          if (this.test[irq] === TEST_ONCE) { this.test[irq] = 0; this.upd(irq); this.upd2(irq); this.lineByte(irq); this.recompute(); }
        }
        return data;
      }
      if (off === CTL) return this.r884[b];
      if (BELL !== null && off === BELL.set) return this.bell[b];
      if (BELL !== null && (off === BELL.far || (b === 0 && off === BELL.far0))) return this.far;
      if (off === KICK) return this.r810[b];
      if (off === SLEEP_MASK && SLEEP_MASK !== null) return this.sleepMask[b];
      if (off === IPI_SET) return this.pending[b];
    }
    if (!dbg) this.recordError(ERR_UNKNOWN, BANK_BASE[b] + off, 0, `UNKNOWN read size ${size}`);
    throw BUS;
  }
  bankWrite(b, off, value, size, dbg) {
    if (dbg) throw BUS;
    if (size === 4 && !(off & 3)) {
      if (off < 4 * IRQS) {
        if (value && ((value & (value - 1)) || value >= 1 << LEVELS)) {
          this.recordError(ERR_LEVEL_VALUE, BANK_BASE[b] + off, value, 'level register value not 0 or one-hot 1 << L (L = 0..6):');
          throw BUS;
        }
        this.level[b][off >> 2] = value;
        if (b === 0) { this.upd(off >> 2); this.dset(D.LEVELS + off, value); this.recompute(); return; }
        const e = this.secOf(b);
        if (e) {                                       // another core's bank: its request follows the new level
          Intc.place(e.act, off >> 2, value, this.highB(b, off >> 2));
          this.recomputeB(e);
        }
        return;
      }
      if (off === CTL) { this.r884[b] = value; return; }
      if (off === SLEEP_MASK && b !== 0 && (value === 1 || value === 127)) { this.sleepMask[b] = value; return; }
      if (BELL !== null) {
        if (off === BELL.set) { this.ring(b, value); return; }
        if (off === BELL.ack) { this.bell[b] &= ~value; this.bellUpdate(b); return; }
        if (off === BELL.far || (b === 0 && off === BELL.far0)) { this.far = (this.far | value) >>> 0; return; }
      }
      if (off === KICK) {
        this.r810[b] = value; this.dset(D.IPI_WRITES, this.dget(D.IPI_WRITES) + 1);
        if (this.secs.length && value === 1) { this.kick[b] = 1; this.kicks.push([b, ctx.pc() >>> 0, ctx.insns()]); this.kickUpdate(b); this.onKick?.(b); }
        return;
      }
      if (off === KICK + 4 && this.secs.length && value === 1) { this.kick[b] = 0; this.kickUpdate(b); return; }
      if (off === IPI_SET) { this.ipiSet(b, value); return; }
      if (off === IPI_CLEAR) { this.ipiClear(b, value); return; }
    }
    this.recordError(ERR_UNKNOWN, BANK_BASE[b] + off, value, `UNKNOWN write size ${size}`);
    throw BUS;
  }
  doorbellRead(a, size, dbg) {
    if (!dbg) this.recordError(ERR_DOORBELL, a, 0, 'doorbell read');
    throw BUS;
  }
  // cmd 1: apply the test lines written at DBG_TEST + irq; cmd 2: apply the pending-bit request {bank, set, clear} at
  // DBG_IPI_REQ (pending = (pending & ~clear) | set; a bank >= 4 is an error).
  doorbellWrite(off, data, size, dbg) {
    if (!dbg && size === 4 && !off && data === 2) {
      const b = this.dget(D.IPI_REQ), set = this.dget(D.IPI_REQ + 4), clear = this.dget(D.IPI_REQ + 8);
      if (b >= BANKS) {
        this.recordError(ERR_DOORBELL, DOORBELL_BASE, b, 'doorbell cmd 2 bank');
        this.dset(D.DOORBELL_RESULT, ERR_DOORBELL);
        throw BUS;
      }
      if (clear) this.ipiClear(b, clear);
      if (set) this.ipiSet(b, set);
      this.dset(D.DOORBELL_RESULT, 0);
      return;
    }
    if (dbg) throw BUS;
    if (size !== 4 || off || data !== 1) {
      this.recordError(ERR_DOORBELL, DOORBELL_BASE + off, data, 'doorbell command');
      this.dset(D.DOORBELL_RESULT, ERR_DOORBELL);
      throw BUS;
    }
    let result = 0;
    for (let irq = 0; irq < IRQS; irq++) {
      let want = this.dbg[D.TEST + irq];
      if (want > 2) want = 0;
      if (want && this.driven[irq]) {
        this.recordError(ERR_TEST_DRIVEN, irq, want, 'test line on a device-driven IRQ');
        result = ERR_TEST_DRIVEN;
        this.dbg[D.TEST + irq] = 0;
        continue;
      }
      this.test[irq] = want;
      this.upd(irq); this.upd2(irq);
    }
    this.linesAll();
    this.recompute();
    this.dset(D.DOORBELL_RESULT, result);
  }
}
