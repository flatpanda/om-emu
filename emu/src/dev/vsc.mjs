// OM-1 VSC display compositor (0x9BB80000..0x9BB9FFFF), strict model, and its lab windows:
// the register file (the firmware's name tables, read from the image by vscregs.mjs, plus FACE 0xD00..0xD1C), the
// mirror bank +0x2000, palettes +0x4400 and LUT +0x5C00, the output block, the written/latched/palette flags in the
// debug window, notes and errors, the channel clock on the lab clock (frame boundaries, RUN_TO_FRAME,
// RUN_TO_EVENT), kinds 1 and 2's histogram unit (its runs and end, its bins counted from the source plane: vsccompose.mjs
// histMeasure), the doorbell with its error paths, and COMPOSE with its IMG planes (vsccompose.mjs, draw_img included;
// kinds 2 and 3: vsccompose2.mjs).
import { MODEL_INFO } from '../fw/model.mjs';
import { BOARD } from '../fw/board.mjs';
import { BUS, K_MMIO, K_ROMD, addRegion, allocWindow, buf, U8, ctx } from '../core/mem.mjs';
import { CLOCK_NONE } from './timer.mjs';
import { IRQ_VSC } from './intc.mjs';
import { vscTables, vscNames } from './vscregs.mjs';
import { E, NOTE, D, CH, FACE_FIRST, FACE_LAST, PAL_BASE, OUTPUT_SIZE, chanDbg, udiv } from './vscdefs.mjs';
import { compose, histMeasure, hilightBlink, imgPlane, osdBlink } from './vsccompose.mjs';
import { HIST_REGS2, compose2, hilightBlink2, histMeasure2, imgPlane2 } from './vsccompose2.mjs';
import { hex8, hexU32 as hex } from '../util/hex.mjs';

export { E, NOTE, D, CH, chanDbg };

// The model's VSC (src/fw/board.mjs). Kind 1 (E143, E147): what this header says. Kind 2 (E144): two channels of
// 0x4000, the register file 0x000..reg_end with the latched copies of some registers named *_VL at +0x400 (read-only;
// the frame boundary latches them), INTST1 at 0x014, the vertical total in SYNC2 (TFT, HDMI) or SYNC8 (EVF), MONI3
// with a 14-bit line count at [13:0] and at [29:16], and plain storage 0x800..0x3fff (palettes, gamma and the serial
// engine's words); no output block. A kind-2 channel runs from the bank whose vertical total the firmware wrote last
// (CH.TIMING, published: 0 SYNC2, 1 SYNC8), at that bank's line time (the harness's CH.LINE_NS, CH.LINE_NS_EVF), and a
// change of bank starts a new frame there (I: the firmware's timing writer stores one of the two per device,
// src/fw/board.mjs; what selects the bank on the chip is ?).
// Kind 3 (the E118 family): kind 2's register file without a name table (the board lists the offsets the family's code
// names, src/dev/vscregs.mjs) and without the EVF bank, two channels of 0x2000, the latched copies of a few registers
// at +vsc.latch (+0x1c00) instead of +0x400, plain storage vsc.store (palettes and tables) below them, the vertical
// total and MONI3's line count in vsc.line_bits bits. Its COMPOSE is kind 2's with the family's palette groups and
// formats (vsccompose2.mjs). A board's vsc.line_irq {reg, bit} (kind 3) is the line compare: while INTEN1 holds the
// bit, the scan reaching the line in reg's low half raises it in INTST1, once a frame (src/fw/board.mjs).
const V = BOARD.vsc, GEN2 = V.kind === 2, K3 = V.kind === 3, LATER = GEN2 || K3;
const LINE_MASK = K3 ? (1 << V.line_bits) - 1 : GEN2 ? 0x3FFF : 0x7FFF;
const LINE_IRQ = V.line_irq ?? null;
const VSC_BASE = V.base, VSC_SIZE = V.size, CHANNELS = V.channels;
export const CHAN_STRIDE = V.stride;
export const REG_WORDS = V.reg_end / 4;
const PAL_WORDS = 0x1800 / 4, LUT_BASE = 0x5C00, LUT_WORDS = 0xC00 / 4;
const OUT_SRAM = 0x4000, OSRAM_WORDS = 0x1000 / 4;
const OUTPUT_BASE = 0x89000000;
const DEBUG_BASE = 0x89800000, DEBUG_SIZE = 0x10000, DOORBELL_BASE = 0x89810000;
const ERROR_NAMES = [];
for (const [k, v] of Object.entries(E)) ERROR_NAMES[v] = k;
const CMD_ADVANCE = 1, CMD_RUN_TO_FRAME = 2, CMD_COMPOSE = 3, CMD_CLEAR = 4, CMD_RUN_TO_EVENT = 5;
export const R = V.regs;
// kind 2's storage after the register file and the *_VL mirror words (the copy of the register 0x400 below)
const STORE = K3 ? V.store : [0x800, 0x4000];
const STORE_FLAGGED = K3 ? (V.store[1] - V.store[0]) / 4 : 0xC00, VL = 0x400;
// kind 3's latched copies: [first local offset, the registers that have one]
const LATCH = K3 ? V.latch : null, LATCHED = new Set(K3 ? V.latched : []);
const SERIAL_START = 0x3214, SERIAL_DONE = 0x8000;
// Kind 1's histogram unit, kind 2's below (docs/om1-vsc-spec.md section 13): a write of HIST1 with bit 0 set starts a
// run (the start 0x501e14a4 writes HIST1 = 1 after INTEN1 |= 0x100; the set-up before it clears HIST1[3:0], 0x501e142b
// / 0x501e145e, D). A-VSCHIST-1: the run measures the frame that begins at the channel's next boundary and ends at the
// boundary after it, where INTST1 bit 8 is set (also while masked, as bit 0); a run is one-shot. Nothing stops a run:
// the firmware's stop (DISPLAY cmd 15, 0x501d709f) writes no register and waits for the end, and its ISR acknowledges
// the end with INTST1 = 0x100 (0x501e14fc, D).
// The bins are words at +0x4000, two 16-bit bins each, the low half first, read 0x501e150e (count / 2 words, the
// count at most 128 by the clamp at 0x501d6aa6..cb, D). What they hold is histMeasure's (vsccompose.mjs, A-VSCHIST-4),
// counted at the run's end from the bank latched for the frame measured and the source plane's rows in memory then
// (BINS_MEASURED). A run whose source plane (the IMG plane HIST2[17:16] names: the set-up 0x501e127f stores there the
// index, 0 IMG1 .. 2 IMG3, of the IMG plane whose DMA address is the request's, else 0, D) had its DMAEN bit clear in
// that bank has no source (BINS_NO_SOURCE): its bins read 0. A-VSCHIST-2: that 0 where the firmware discards the bins
// it read, the written DMAEN bit 5 clear and the written HIST2[17:16] 0 at the read (0x501d712d..54 overwrite them
// then, D), so the value does not matter. A-VSCHIST-5 (I): the same 0 where the firmware keeps them (the plane came
// on between the frame measured and the read); what the unit gives without a source is ?. Each such read counts
// (HIST_ZERO_READS, of which HIST_KEPT_READS are A-VSCHIST-5's). Bins histMeasure does not know (BINS_UNKNOWN), a read
// with no run ended since the last began and a word past the run's bins are HIST_UNMODELLED and a bus error.
const SYNC1 = 0x720, PROGRESSIVE = 1 << 24;           // (kind 1's)
// Kind 2 has the unit too (HISTS; vsccompose2.mjs histMeasure2 has its registers), driven alike (E144's addresses, D):
// the start 0x50181465 -> 0x501871c2 (INTEN1 |= 0x100, HIST1 = 1), the end acknowledged 0x50187228, the bins read
// 0x50187241 at +0x2c00, the discard 0x501818c5..e6. Kind 3's is not modelled: a run started there does not end
const HISTS = !K3, HIST1 = GEN2 ? HIST_REGS2.HIST1 : 0x04C, HIST2 = GEN2 ? HIST_REGS2.HIST2 : 0x748, DMAEN = GEN2 ? 0x030 : 0x060;
const HIST_DONE = 0x100, HIST_BINS = GEN2 ? 0x2C00 : 0x4000, HIST_BIN_WORDS = 64;
const HIST_IDLE = 0, HIST_ARMED = 1, HIST_RUNNING = 2;
const BINS_NONE = 0, BINS_NO_SOURCE = 1, BINS_UNKNOWN = 2, BINS_MEASURED = 3;
// the read's discard condition (A-VSCHIST-2): the written bank's DMAEN bit 5 (IMG1) clear and HIST2[17:16] 0
const histDiscards = (w) => !(w[DMAEN / 4] & 0x20) && ((w[HIST2 / 4] >>> 16) & 3) === 0;
const liveRegister = (off) => off === R.INTEN1 || off === R.INTST1 || off === R.MONI3 || off === R.INTEN2 || off === R.INTST2;

// The debugger's register-write trace (src/debug/): VT(channel, offset, value, old, now) after a CPU store the model
// took, with the word the register or storage cell held before it and holds after it (an INTST1 store clears bits, a
// kind-2 serial start clears itself). A refused store is in the error ring instead. null: off.
let VT = null;
export function setVscTrace(f) { VT = f; }

export class Vsc {
  constructor(machine, clock, intc, bus, image) {
    this.osdBlinkHalf = [0, 0, 0];                    // A-OSDBLINK-1, by channel (vsccompose.mjs osdBlink)
    VT = null;
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    for (let c = 0; c < CHANNELS; c++) intc.drive(IRQ_VSC(c));
    this.ch = [];
    for (let c = 0; c < CHANNELS; c++) {
      this.ch.push({ w: new Uint32Array(REG_WORDS), m: new Uint32Array(REG_WORDS), pal: new Uint32Array(PAL_WORDS),
        lut: new Uint32Array(LUT_WORDS), running: false, latched: false, field: 0, curLen: 0, curLineNs: 0, frames: 0, frameStart: 0,
        bank: 0, lineFrame: -1, hist: HIST_IDLE, histRuns: 0, histMeasured: 0, histColour: 0, histParts: 0,
        // the last ended run's bins (BINS_*): their count and values, or why they are not known (HIST_WHY, two words)
        bins: BINS_NONE, binCount: 0, binValues: new Uint16Array(2 * HIST_BIN_WORDS), binWhy: 0, binA0: 0, binA1: 0 });
    }
    this.ow = new Uint32Array(REG_WORDS); this.osram = new Uint32Array(OSRAM_WORDS);
    this.chanValid = null; this.outValid = null; this.chanRegs = null; this.image = image;
    this.noted = new Set();
    this.lineOf = null;
    // the lab's hook at the end of a histogram run, before its bins are counted: a lab that fills a source plane's
    // memory only when asked (S-SCENE's live view, src/lab/play.mjs scene_frame) fills it here. Always a function,
    // so a machine snapshot leaves it as it is (src/debug/snapshot.mjs skips functions)
    this.histSource = () => {};
    const off = allocWindow(DEBUG_SIZE);
    this.dbg = U8.subarray(off, off + DEBUG_SIZE);
    this.d32 = new Uint32Array(buf, off, DEBUG_SIZE / 4);
    this.dset(D.MAGIC, 0x4D435356); this.dset(D.VERSION, 1);
    for (let c = 0; c < CHANNELS; c++) {
      for (let i = 0; i < 6; i++) this.dbg[chanDbg(c, CH.ORDER) + i] = i;
      this.dbg[chanDbg(c, CH.VIEW)] = 0x3F;
    }
    addRegion({ base: DEBUG_BASE, size: DEBUG_SIZE, kind: K_ROMD, off, name: 'om1.lab-vsc-debug',
      dev: { romdWrite: (a, v) => {
        this.recordError(E.DEBUG_CPU_WRITE, 0, a & 0xFFFF, v, a, 0, 0);
        throw BUS;
      } } });
    const out = allocWindow(OUTPUT_SIZE);
    this.out = new Uint32Array(buf, out, OUTPUT_SIZE / 4);
    addRegion({ base: OUTPUT_BASE, size: OUTPUT_SIZE, kind: K_ROMD, off: out, name: 'om1.lab-vsc-output',
      dev: { romdWrite: (a, v) => { this.recordError(E.DEBUG_CPU_WRITE, 0, 0, v, a, 0, 0); throw BUS; } } });
    addRegion({ base: DOORBELL_BASE, size: 4, kind: K_MMIO, name: 'om1.lab-vsc-doorbell',
      dev: { read: (a, w, dbg) => { if (!dbg) this.recordError(E.DOORBELL, 0, a - DOORBELL_BASE, 0, 0, 0, 0); throw BUS; },
             write: (a, v, w, dbg) => this.doorbell(a - DOORBELL_BASE, v, w, dbg) } });
    addRegion({ base: VSC_BASE, size: VSC_SIZE, kind: K_MMIO, name: 'om1.vsc',
      dev: { read: (a, w, dbg) => this.read(a - VSC_BASE, w, dbg), write: (a, v, w, dbg) => this.busWrite(a - VSC_BASE, v, w, dbg) } });
    clock.add({ next: () => this.clockNext(), fire: (at) => this.clockFire(at), publish: () => this.publish() });
    this.publish();
  }
  // The register tables (om1-vsc-regs.h in the C build) are read from the firmware image on first use, so a machine on
  // a bare test image works as long as nothing reaches the VSC register file or COMPOSE.
  tables() {
    if (this.chanValid !== null) return;
    let t;
    try { t = vscTables(this.image); } catch (e) {
      throw new Error(`vsc: the register tables are read from the firmware image, and this machine's image (${this.image.length} bytes) has none: ${e.message}`);
    }
    this.chanValid = new Uint8Array(REG_WORDS); this.outValid = new Uint8Array(REG_WORDS);
    this.chanRegs = t.chan.map(([off]) => off);              // ascending (vscregs.mjs checks)
    for (const off of this.chanRegs) this.chanValid[off / 4] = 1;
    if (!LATER) for (let off = FACE_FIRST; off <= FACE_LAST; off += 4) this.chanValid[off / 4] = 1;
    for (const [off] of t.out) this.outValid[off / 4] = 1;
    // kind 2: the latched copies (2 in chanValid: read-only, the register at off - 0x400)
    if (GEN2) for (const [off, name] of t.chan) if (name.endsWith('_VL')) this.chanValid[off / 4] = 2;
  }
  dget(o) { return this.d32[o >> 2]; }
  dset(o, v) { this.d32[o >> 2] = v; }
  wFlags(c) { return D.FLAGS + D.FLAGS_SIZE * c; }                 // byte offsets in dbg
  mFlags(c) { return D.FLAGS + D.FLAGS_SIZE * c + 0x400; }
  palFlags(c) { return D.FLAGS + D.FLAGS_SIZE * c + 0x800; }

  recordError(code, c, off, value, a0, a1, a2) {
    const total = this.dget(D.ERR_TOTAL), slot = D.ERR_RING + (total % D.ERR_SLOTS) * 32, pc = ctx.pc() >>> 0;
    const rec = [code, pc, c, off, value, a0, a1, a2];
    for (let i = 0; i < 8; i++) this.dset(slot + 4 * i, rec[i] >>> 0);
    this.dset(D.ERR_TOTAL, total + 1);
    this.m.stderr(`om-emu: vsc ERROR ${ERROR_NAMES[code]} pc ${hex8(pc)} ch ${c >>> 0} off 0x${(off >>> 0).toString(16).padStart(4, '0')} value ${hex8(value)} args ${hex(a0)} ${hex(a1)} ${hex(a2)}`);
  }
  noteRecord(kind, c, off, value) {
    const pc = ctx.pc() >>> 0, total = this.dget(D.NOTE_TOTAL), slot = D.NOTE_RING + (total % D.NOTE_SLOTS) * 16;
    this.dset(slot, kind); this.dset(slot + 4, pc); this.dset(slot + 8, ((c << 16) | (off & 0xFFFF)) >>> 0);
    this.dset(slot + 12, value >>> 0);
    this.dset(D.NOTE_TOTAL, total + 1);
  }
  note(kind, c, off, value) {          // de-duplicated per (kind, channel, offset, guest pc) for the machine's life
    const key = `${kind},${c},${off & 0xFFFF},${ctx.pc() >>> 0}`;
    if (this.noted.has(key)) return;
    this.noted.add(key);
    this.noteRecord(kind, c, off, value);
  }

  // ---- lab clock
  // The line time the harness wrote; without one, in a boot, lineOf(channel, lines) (bin/boot.mjs, A-LINETIME): ns or 0
  lineNs(c) {
    const ns = this.dget(chanDbg(c, GEN2 && this.ch[c].bank === 1 ? CH.LINE_NS_EVF : CH.LINE_NS));
    return ns || this.lineOf === null ? ns : this.lineOf(c, this.ch[c].w[this.vreg(c) / 4] & LINE_MASK);
  }
  moni3(c) {
    const ch = this.ch[c];
    if (!ch.running || !this.lineNs(c) || !ch.curLineNs) return 0;
    const lines = udiv(this.clock.t - ch.frameStart, ch.curLineNs) % 4294967296;
    if (GEN2) return ((lines & 0x3FFF) | (lines & 0x3FFF) << 16) >>> 0;   // the TFT/HDMI and the EVF counter
    if (K3) return (lines & LINE_MASK) >>> 0;                           // every reader masks the count (src/fw/board.mjs)
    return ((lines & 0x7FFF) | (ch.field === 0 ? 1 << 16 : 0)) >>> 0;
  }
  // the register holding the vertical total: E143 SYNC2; kind 2 that of the channel's bank, SYNC2 or SYNC8 (EVF)
  vreg(c) { return GEN2 && this.ch[c].bank === 1 ? R.SYNC8 : R.SYNC2; }
  publish() {
    const t = this.clock.t;
    this.dset(D.T_LO, t % 4294967296); this.dset(D.T_HI, Math.floor(t / 4294967296));
    for (let c = 0; c < CHANNELS; c++) {
      const ch = this.ch[c], irq = (ch.w[R.INTST1 / 4] & ch.w[R.INTEN1 / 4] & V.irq_mask) !== 0;
      this.dset(chanDbg(c, CH.RUNNING), ch.running ? 1 : 0);
      this.dset(chanDbg(c, CH.FRAMES), ch.frames);
      this.dset(chanDbg(c, CH.FIELD), ch.field);
      this.dset(chanDbg(c, CH.MONI3), this.moni3(c));
      this.dset(chanDbg(c, CH.IRQ), irq ? 1 : 0);
      this.intc.setLine(IRQ_VSC(c), irq);
      this.dset(chanDbg(c, CH.START_LO), ch.frameStart % 4294967296);
      this.dset(chanDbg(c, CH.START_HI), Math.floor(ch.frameStart / 4294967296));
      this.dset(chanDbg(c, CH.LEN), ch.curLen);
      this.dset(chanDbg(c, CH.LATCHED), ch.latched ? 1 : 0);
      if (GEN2) this.dbg[chanDbg(c, CH.TIMING)] = ch.bank;
      if (HISTS) { this.dbg[chanDbg(c, CH.HIST)] = ch.hist; this.dset(chanDbg(c, CH.HIST_RUNS), ch.histRuns); }
    }
  }
  // A channel starts running at the current lab time once it has a line time (harness) and a written vertical total.
  // If LINE_NS (or LINE_NS_EVF) changes while running, rebase frameStart to preserve the current line progress under
  // the new line time so nextBoundary never lands in the past and MONI3 stays continuous.
  chanSync(c) {
    const vr = this.vreg(c), ch = this.ch[c], ln = this.lineNs(c), lines = ch.w[vr / 4] & LINE_MASK;
    if (ch.running) {
      if (!ln) { ch.running = false; ch.curLineNs = 0; return; }
      if (ln !== ch.curLineNs) {
        const elapsed = this.clock.t <= ch.frameStart ? 0 : Math.min(ch.curLen, udiv(this.clock.t - ch.frameStart, ch.curLineNs));
        ch.frameStart = this.clock.t - elapsed * ln;
        ch.curLineNs = ln;
      }
      return;
    }
    if (ln && this.dbg[this.wFlags(c) + vr / 4] && lines) {
      ch.running = true; ch.frameStart = this.clock.t; ch.field = 0; ch.curLen = lines; ch.curLineNs = ln;
    }
  }
  nextBoundary(c) { const ch = this.ch[c]; return ch.frameStart + ch.curLen * ch.curLineNs; }
  // the line compare's next event on channel c (LINE_IRQ): the time the scan reaches the compare line in this frame,
  // while the bit is enabled, the line is within the frame and still ahead, and it has not been raised in this frame;
  // else CLOCK_NONE (a line already passed waits for the next frame, which the boundary starts)
  nextLine(c) {
    const ch = this.ch[c];
    if (!LINE_IRQ || !ch.running || !ch.curLineNs || !(ch.w[R.INTEN1 / 4] & LINE_IRQ.bit) || ch.lineFrame === ch.frames) return CLOCK_NONE;
    const line = ch.w[LINE_IRQ.reg / 4] & LINE_MASK, at = ch.frameStart + line * ch.curLineNs;
    return line < ch.curLen && at >= this.clock.t ? at : CLOCK_NONE;
  }
  boundary(c, at) {
    this.tables();
    const ch = this.ch[c], wf = this.wFlags(c), mf = this.mFlags(c);
    if (HISTS && ch.hist === HIST_RUNNING) this.histEnd(c);        // from the bank the frame was shown with
    for (let i = 0; i < REG_WORDS; i++) {
      if (this.chanValid[i] === 1 && !liveRegister(4 * i)) { ch.m[i] = ch.w[i]; this.dbg[mf + i] = this.dbg[wf + i]; }
    }
    ch.latched = true;
    ch.w[R.INTST1 / 4] |= 1;
    if (HISTS && ch.hist === HIST_ARMED) { ch.hist = HIST_RUNNING; ch.bins = BINS_NONE; }
    ch.frames = (ch.frames + 1) >>> 0;
    ch.frameStart = at;
    // kind 2 has no second-field register (progressive, I)
    // and in progressive scan (SYNC1 bit 24) it is not used: a panel's period setter 0x501def57 writes SYNC2's total into
    // both (0x501def8f, 0x501def9a, D; X: the TFT at 20 ms while a movie of 25 frames a second plays; A4)
    const f1 = ch.w[this.vreg(c) / 4] & LINE_MASK, f2 = LATER || ch.w[SYNC1 / 4] & PROGRESSIVE ? 0 : ch.w[R.SYNC4 / 4] & 0x7FFF;
    if (f2) { ch.field ^= 1; ch.curLen = ch.field ? f2 : f1; } else { ch.field = 0; ch.curLen = f1; }
    const ln = this.lineNs(c);
    if (!ch.curLen || !ln) { ch.running = false; ch.curLineNs = 0; } else ch.curLineNs = ln;
  }
  // the histogram unit's runs ended on every channel, those whose bins were counted (A-VSCHIST-4), and its bin reads
  // answered 0 for a run without a source (A-VSCHIST-2; those the firmware kept: A-VSCHIST-5) (the player's list)
  histRuns() { return this.ch.reduce((n, ch) => n + ch.histRuns, 0); }
  histMeasured() { return this.ch.reduce((n, ch) => n + ch.histMeasured, 0); }
  histColour() { return this.ch.reduce((n, ch) => n + ch.histColour, 0); }       // of those, R, G or B (A-VSCHIST-6)
  histParts() { return this.ch.reduce((n, ch) => n + ch.histParts, 0); }         // or of a part of the area (A-VSCHIST-7)
  histZeroReads() { return this.dget(D.HIST_ZERO_READS); }
  histKeptReads() { return this.dget(D.HIST_KEPT_READS); }
  // the composites that applied A-VSCHIST-3 (vsccompose.mjs histForm)
  histAssumed() { return this.dget(D.HIST_ASSUMED); }
  // the composites that drew an EVF OSD plane at a level of its level table (A-EVFLEVEL-1, vsccompose.mjs)
  // or, on kinds 2 and 3, at another level than full (A-EVFLEVEL-2, vsccompose2.mjs)
  levelAssumed() { return this.dget(D.LEVEL_ASSUMED); }
  // the composites with the highlight unit set up and off (A-HILIGHT-1, vsccompose.mjs)
  hilightOff() { return this.dget(D.HILIGHT_OFF); }
  // the composites with the unit on, drawn (A-HILIGHT-2, vsccompose.mjs; A-HILIGHT-3, vsccompose2.mjs)
  hilightOn() { return this.dget(D.HILIGHT_ON); }
  // the composites with the peaking unit set up, on or off (A-PEAK-1, vsccompose.mjs; A-PEAK-2, vsccompose2.mjs, on)
  peakingAssumed() { return this.dget(D.PEAKING); }
  // the composites with the AF frame's plane on kind 2 (A-AFPLANE-2, vsccompose2.mjs)
  framePlaneAssumed() { return this.dget(D.FRAME_PLANE); }
  // the composites that drew IMG2 at a level below 128 (A-IMGLEVEL-1)
  imgLevelAssumed() { return this.dget(D.IMG_LEVEL); }
  // the composites with IMG2 as the plane C3D draws into (A-IMGARGB-1, vsccompose.mjs)
  argbAssumed() { return this.dget(D.ARGB_ASSUMED); }
  // and those that show it, not transparent throughout, through the scaler (A-IMGARGB-2; kind 2 too)
  argbScaled() { return this.dget(D.ARGB_SCALED); }
  // the composites of a two-field scan, or with the registers it left (A-EVFFIELDS-1, vsccompose.mjs)
  fieldsAssumed() { return this.dget(D.FIELDS_ASSUMED); }
  // channel c's blink: true or false as its frame shows the unit's colours, null where nothing blinks
  hilightBlink(c) { return LATER ? hilightBlink2(this, c) : hilightBlink(this, c); }
  // the composites that drew or left out a blinking OSD pixel (A-OSDBLINK-1, vsccompose.mjs), and channel c's: true or
  // false as its frame shows them, null where the last composite had none
  osdBlinkAssumed() { return this.dget(D.OSD_BLINK); }
  osdBlink(c) { return LATER ? null : osdBlink(this, c); }
  // channel c's IMG1 as its latched bank shows it, for a count of its picture (vsccompose.mjs imgPlane; on: kinds 2 and
  // 3, whether it must be on), null where there is none
  img1(c, on = true) { return LATER ? imgPlane2(this, c, on) : imgPlane(this, c); }
  // the last ended run's bins on channel c as the unit holds them (the lab's view, no read counted): null where no
  // run ended since the last began, else { source, bins } (source false: none, its bins 0) or { why: [code, a0, a1] }
  histBins(c) {
    const ch = this.ch[c];
    if (ch.bins === BINS_NONE) return null;
    if (ch.bins === BINS_UNKNOWN) return { why: [ch.binWhy, ch.binA0, ch.binA1] };
    return { source: ch.bins === BINS_MEASURED, bins: Array.from(ch.binValues.subarray(0, ch.binCount)) };
  }
  // the histogram unit at the end of the frame it measured (A-VSCHIST-1, HIST1's comment), before the next bank is
  // latched: the run ends, its bins histMeasure's
  histEnd(c) {
    this.histSource(c);
    const ch = this.ch[c], r = GEN2 ? histMeasure2(this, c) : histMeasure(this, c);
    ch.hist = HIST_IDLE;
    ch.histRuns = (ch.histRuns + 1) >>> 0;
    ch.w[R.INTST1 / 4] |= HIST_DONE;
    ch.binValues.fill(0); ch.binCount = 0; ch.binWhy = 0; ch.binA0 = 0; ch.binA1 = 0;
    if (r.kind === 'none') { ch.bins = BINS_NO_SOURCE; ch.binCount = 2 * HIST_BIN_WORDS; }
    else if (r.kind === 'bins') {
      ch.bins = BINS_MEASURED; ch.binCount = r.n; ch.binValues.set(r.bins);
      ch.histMeasured = (ch.histMeasured + 1) >>> 0;
      if (r.comp) ch.histColour = (ch.histColour + 1) >>> 0;
      if (r.part) ch.histParts = (ch.histParts + 1) >>> 0;
    } else { ch.bins = BINS_UNKNOWN; ch.binWhy = r.why; ch.binA0 = r.a0; ch.binA1 = r.a1; }
  }
  clockNext() {
    let at = CLOCK_NONE;
    for (let c = 0; c < CHANNELS; c++) {
      this.chanSync(c);
      if (this.ch[c].running && this.ch[c].curLineNs && this.nextBoundary(c) < at) at = this.nextBoundary(c);
      if (this.ch[c].running && this.ch[c].curLineNs) at = Math.min(at, this.nextLine(c));
    }
    return at;
  }
  clockFire(at) {
    for (let c = 0; c < CHANNELS; c++) {
      const ch = this.ch[c];
      if (!ch.running || !ch.curLineNs) continue;
      if (this.nextLine(c) === at) { ch.w[R.INTST1 / 4] |= LINE_IRQ.bit; ch.lineFrame = ch.frames; }
      if (this.nextBoundary(c) === at) this.boundary(c, at);
    }
  }

  // ---- register file
  sramWord(c, local) {            // [array, index, flag byte offset in dbg] or null
    if (LATER) {                    // kinds 2 and 3: plain storage, flagged in the palette flags while they last
      if (local < STORE[0] || local >= STORE[1]) return null;
      const ch = this.ch[c], i = (local - STORE[0]) / 4;
      ch.store ??= new Uint32Array((STORE[1] - STORE[0]) / 4);
      return [ch.store, i, i < STORE_FLAGGED ? this.palFlags(c) + i : -1];
    }
    if (local >= PAL_BASE && local < PAL_BASE + 4 * PAL_WORDS) {
      const i = (local - PAL_BASE) / 4;
      return [this.ch[c].pal, i, this.palFlags(c) + i];
    }
    if (local >= LUT_BASE && local < LUT_BASE + 4 * LUT_WORDS) {
      const i = (local - LUT_BASE) / 4;
      return [this.ch[c].lut, i, this.palFlags(c) + PAL_WORDS + i];
    }
    // a later model's extra per-channel block (MODEL_INFO.vsc_extra: [byte offset, bytes]): plain storage, no meaning
    // modelled and no debug-window flags (-1)
    const x = MODEL_INFO.vsc_extra;
    if (x && local >= x[0] && local < x[0] + x[1]) {
      const ch = this.ch[c];
      ch.extra ??= new Uint32Array(x[1] / 4);
      return [ch.extra, (local - x[0]) / 4, -1];
    }
    return null;
  }
  read(addr, size, dbg) {
    this.tables();
    const c = Math.floor(addr / CHAN_STRIDE), local = addr % CHAN_STRIDE;
    if (size !== 4 || (addr & 3)) {
      if (!dbg) this.recordError(E.WIDTH, c, local, size, 0, 0, 0);
      throw BUS;
    }
    if (!dbg) this.dset(D.CPU_ACCESSES, this.dget(D.CPU_ACCESSES) + 1);
    if (c === 3 && !LATER) {                         // output block: stored only
      let arr, i, flag;
      const reg = local < 4 * REG_WORDS && this.outValid[local / 4] !== 0;
      if (reg) { arr = this.ow; i = local / 4; flag = D.OUT_FLAGS + i; }
      else if (local >= OUT_SRAM && local < OUT_SRAM + 4 * OSRAM_WORDS) {
        arr = this.osram; i = (local - OUT_SRAM) / 4; flag = D.OUT_FLAGS + 0x400 + i;
      } else {
        if (!dbg) this.recordError(E.REG_UNKNOWN, c, local, 0, 0, 0, 0);
        throw BUS;
      }
      const data = arr[i];
      if (!dbg) this.note(this.dbg[flag] ? NOTE.OUT_READ : reg ? NOTE.RESET_READ : NOTE.SRAM_RESET_READ, c, local, data);
      return data;
    }
    const ch = this.ch[c];
    if (!dbg) this.chanSync(c);
    if (local < (LATER ? STORE[0] : 0x2000)) {
      if (local >= 4 * REG_WORDS || !this.chanValid[local / 4]) {
        if (!dbg) this.recordError(E.REG_UNKNOWN, c, local, 0, 0, 0, 0);
        throw BUS;
      }
      let data;
      if (this.chanValid[local / 4] === 2) {         // kind 2's latched copy
        const i = (local - VL) / 4;
        data = ch.m[i];
        if (!dbg && !this.dbg[this.mFlags(c) + i]) this.note(NOTE.MIRROR_RESET_READ, c, local, ch.latched ? 1 : 0);
      } else if (local === R.MONI3) {
        data = this.moni3(c);
        if (!dbg && !ch.running) this.note(NOTE.MONI3_IDLE, c, local, 0);
      } else {
        data = ch.w[local / 4];
        if (!dbg && !this.dbg[this.wFlags(c) + local / 4]) this.note(NOTE.RESET_READ, c, local, 0);
      }
      if (!dbg) this.publish();
      return data;
    }
    if (K3 && local >= LATCH) {                     // kind 3's latched copy
      const off = local - LATCH;
      if (!LATCHED.has(off)) {
        if (!dbg) this.recordError(E.REG_UNKNOWN, c, local, 0, 0, 0, 0);
        throw BUS;
      }
      const data = ch.m[off / 4];
      if (!dbg && !this.dbg[this.mFlags(c) + off / 4]) this.note(NOTE.MIRROR_RESET_READ, c, local, ch.latched ? 1 : 0);
      return data;
    }
    if (local < 0x4000 && !LATER) {
      const off = local - 0x2000;
      if (off >= 4 * REG_WORDS || !this.chanValid[off / 4]) {
        if (!dbg) this.recordError(E.REG_UNKNOWN, c, local, 0, 0, 0, 0);
        throw BUS;
      }
      if (liveRegister(off)) {
        if (!dbg) this.recordError(E.MIRROR_LIVE, c, local, 0, 0, 0, 0);
        throw BUS;
      }
      const data = ch.m[off / 4];
      if (!dbg && !this.dbg[this.mFlags(c) + off / 4]) this.note(NOTE.MIRROR_RESET_READ, c, local, ch.latched ? 1 : 0);
      return data;
    }
    // the histogram's bins (HIST1's comment): the last ended run's, two to a word, the low half first. HIST_UNMODELLED
    // (value: 0 no run ended since the last began, args the unit's state; 1 its bins are not known, args histMeasure's
    // reason; 2 a word past the run's bins, args the word and the run's bin count)
    if (HISTS && local >= HIST_BINS && local < HIST_BINS + 4 * HIST_BIN_WORDS) {
      const i = (local - HIST_BINS) / 4;
      if (ch.bins === BINS_NONE || ch.bins === BINS_UNKNOWN || 2 * i >= ch.binCount) {
        if (!dbg) {
          if (ch.bins === BINS_NONE) this.recordError(E.HIST_UNMODELLED, c, local, 0, ch.hist, 0, 0);
          else if (ch.bins === BINS_UNKNOWN) this.recordError(E.HIST_UNMODELLED, c, local, 1, ch.binWhy, ch.binA0, ch.binA1);
          else this.recordError(E.HIST_UNMODELLED, c, local, 2, i, ch.binCount, 0);
        }
        throw BUS;
      }
      if (ch.bins === BINS_NO_SOURCE && !dbg) {
        this.note(NOTE.HIST_NO_SOURCE, c, local, 0);
        this.dset(D.HIST_ZERO_READS, this.dget(D.HIST_ZERO_READS) + 1);
        if (!histDiscards(ch.w)) this.dset(D.HIST_KEPT_READS, this.dget(D.HIST_KEPT_READS) + 1);
      }
      return (ch.binValues[2 * i] | ch.binValues[2 * i + 1] << 16) >>> 0;
    }
    const s = this.sramWord(c, local);
    if (s === null) {
      if (!dbg) this.recordError(E.REG_UNKNOWN, c, local, 0, 0, 0, 0);
      throw BUS;
    }
    const data = s[0][s[1]];
    if (!dbg && s[2] >= 0 && !this.dbg[s[2]]) this.note(NOTE.SRAM_RESET_READ, c, local, 0);
    return data;
  }
  // the word a CPU store to this channel and offset lands in, [array, index], or null (a refused address)
  cell(c, local) {
    if (c === 3 && !LATER) {
      if (local < 4 * REG_WORDS) return [this.ow, local / 4];
      return local >= OUT_SRAM && local < OUT_SRAM + 4 * OSRAM_WORDS ? [this.osram, (local - OUT_SRAM) / 4] : null;
    }
    if (local < 4 * REG_WORDS) return [this.ch[c].w, local / 4];
    return this.sramWord(c, local);
  }
  // whether write() takes a CPU store to this channel and offset (a multiple of 4): a register that is not read-only, or
  // a storage word
  takesStore(c, local) {
    this.tables();
    if (c === 3 && !LATER) return local < 4 * REG_WORDS ? this.outValid[local / 4] !== 0 : this.cell(c, local) !== null;
    if (local < (LATER ? STORE[0] : 0x2000)) return local < 4 * REG_WORDS && this.chanValid[local / 4] === 1 && local !== R.MONI3;
    return !((local < 0x4000 && !LATER) || (K3 && local >= LATCH)) && this.sramWord(c, local) !== null;
  }
  // the firmware's name of a channel's register (the output block's for channel 3 of kind 1), or null: a storage word,
  // a register its name table lacks, and all of a kind-3 VSC, whose firmware has no name table
  regName(c, off) {
    const t = vscNames(this.image);
    return (c === 3 && !LATER ? t.out : t.chan).get(off) ?? null;
  }
  // the offsets of a name in a channel's table
  offsetsOf(c, name) { const t = vscNames(this.image); return [...(c === 3 && !LATER ? t.out : t.chan)].filter(([, n]) => n === name).map(([off]) => off); }
  allNames() { const t = vscNames(this.image); return [...t.chan.values(), ...t.out.values()]; }
  // a store from the bus: write(), and the trace's record of it (the lab's own calls of write() are no CPU's: S-K3IMG)
  busWrite(addr, value, size, dbg) {
    if (VT === null || dbg || size !== 4 || (addr & 3)) { this.write(addr, value, size, dbg); return; }
    const c = Math.floor(addr / CHAN_STRIDE), local = addr % CHAN_STRIDE, at = this.cell(c, local), old = at ? at[0][at[1]] : 0;
    this.write(addr, value, size, dbg);
    VT(c, local, value >>> 0, old, at[0][at[1]]);
  }
  write(addr, value, size, dbg) {
    this.tables();
    const c = Math.floor(addr / CHAN_STRIDE), local = addr % CHAN_STRIDE;
    value >>>= 0;
    if (dbg) throw BUS;
    if (size !== 4 || (addr & 3)) { this.recordError(E.WIDTH, c, local, value, size, 0, 0); throw BUS; }
    this.dset(D.CPU_ACCESSES, this.dget(D.CPU_ACCESSES) + 1);
    if (c === 3 && !LATER) {
      if (local < 4 * REG_WORDS && this.outValid[local / 4]) {
        this.ow[local / 4] = value; this.dbg[D.OUT_FLAGS + local / 4] = 1;
      } else if (local >= OUT_SRAM && local < OUT_SRAM + 4 * OSRAM_WORDS) {
        this.osram[(local - OUT_SRAM) / 4] = value; this.dbg[D.OUT_FLAGS + 0x400 + (local - OUT_SRAM) / 4] = 1;
      } else { this.recordError(E.REG_UNKNOWN, c, local, value, 1, 0, 0); throw BUS; }
      return;
    }
    const ch = this.ch[c];
    if (local < (LATER ? STORE[0] : 0x2000)) {
      if (local >= 4 * REG_WORDS || !this.chanValid[local / 4]) { this.recordError(E.REG_UNKNOWN, c, local, value, 1, 0, 0); throw BUS; }
      if (local === R.MONI3) { this.recordError(E.RO_WRITE, c, local, value, 0, 0, 0); throw BUS; }
      if (this.chanValid[local / 4] === 2) { this.recordError(E.MIRROR_WRITE, c, local, value, 0, 0, 0); throw BUS; }
      // a start while a run is armed or runs: what the unit does then is ? (the firmware waits for the end, D: the
      // done callback's word 0x62a3eaf8, polled by 0x501d6c28..63 before a start)
      const histStart = HISTS && local === HIST1 && (value & 1) !== 0;
      if (histStart && ch.hist !== HIST_IDLE) { this.recordError(E.HIST_UNMODELLED, c, local, value, 3, ch.hist, 0); throw BUS; }
      if (local === R.INTST1 || local === R.INTST2) ch.w[local / 4] &= ~value;          // write-1-to-clear
      else ch.w[local / 4] = value;
      this.dbg[this.wFlags(c) + local / 4] = 1;
      if (histStart) ch.hist = HIST_ARMED;
      if (GEN2 && (local === R.SYNC2 || local === R.SYNC8) && ch.bank !== +(local === R.SYNC8)) {
        ch.bank = +(local === R.SYNC8); ch.running = false; ch.curLineNs = 0; // the other bank: a new frame (see above)
      }
      this.chanSync(c);
      this.publish();
      return;
    }
    if ((local < 0x4000 && !LATER) || (K3 && local >= LATCH)) { this.recordError(E.MIRROR_WRITE, c, local, value, 0, 0, 0); throw BUS; }
    const s = this.sramWord(c, local);
    if (s === null) { this.recordError(E.REG_UNKNOWN, c, local, value, 1, 0, 0); throw BUS; }
    s[0][s[1]] = value;
    if (s[2] >= 0) this.dbg[s[2]] = 1;
    // kind 2's serial engine (the panel command words at +0x3800, filled by 0x5018998b): a write of bit 0 to +0x3214
    // (0x5018970c) starts it, and the ISR takes INTST1 bit 15 as its completion (0x50185bea, D). Modelled as done at
    // once, the start bit cleared (I: the firmware ORs it in again for the next command)
    if (GEN2 && local === SERIAL_START && (value & 1)) {
      s[0][s[1]] = value & ~1;
      ch.w[R.INTST1 / 4] |= SERIAL_DONE;
      this.publish();
    }
  }

  // ---- doorbell: one CPU store of cmd | channel << 8; arguments in the debug window
  doorbell(off, data, size, dbg) {
    if (dbg) throw BUS;
    data >>>= 0;
    const cmd = data & 0xff, c = (data >>> 8) & 0xff;
    let result = 0;
    if (size !== 4 || off || (data >>> 16) || c >= CHANNELS) {
      this.recordError(E.DOORBELL, c, off, data, size, 0, 0);
      this.dset(D.LAST_RESULT, E.DOORBELL);
      throw BUS;
    }
    for (let i = 0; i < CHANNELS; i++) this.chanSync(i);
    switch (cmd) {
      case CMD_ADVANCE:
        this.clock.advance(this.clock.t + (this.dget(D.ARG1) * 4294967296 + this.dget(D.ARG0)), false);
        break;
      case CMD_RUN_TO_FRAME:
        if (!this.ch[c].running) {
          this.recordError(E.NOT_RUNNING, c, 0, 0, this.lineNs(c), this.ch[c].w[this.vreg(c) / 4], 0);
          result = E.NOT_RUNNING;
        } else this.clock.advance(this.nextBoundary(c), false);
        break;
      case CMD_COMPOSE: {          // host time counted as compose time (machine stats.composeMs; measurement only)
        const t0 = this.m.clock();
        this.tables();
        result = LATER ? compose2(this, c) : compose(this, c);
        this.m.stats.composeMs += this.m.clock() - t0;
        break;
      }
      case CMD_CLEAR: this.dset(D.ERR_TOTAL, 0); this.dset(D.NOTE_TOTAL, 0); break;
      case CMD_RUN_TO_EVENT: {
        const limit = this.dget(D.ARG1) * 4294967296 + this.dget(D.ARG0);
        // H-RUNTOPAST (the machine's time option): the instructions since the lab read the time may have taken the
        // clock past the limit; the command then moves nothing and reports no source
        if (limit < this.clock.t && this.m.machineTime) { this.dset(D.EVENT_SOURCES, 0); break; }
        if (limit < this.clock.t) {
          this.recordError(E.DOORBELL, c, off, data, size, limit % 4294967296, this.clock.t % 4294967296);
          this.dset(D.LAST_RESULT, E.DOORBELL);
          throw BUS;
        }
        this.dset(D.EVENT_SOURCES, this.clock.advance(limit, true));
        break;
      }
      default:
        this.recordError(E.DOORBELL, c, off, data, size, 0, 0);
        this.dset(D.LAST_RESULT, E.DOORBELL);
        throw BUS;
    }
    this.dset(D.LAST_CMD, data); this.dset(D.LAST_RESULT, result);
    this.dset(D.COMMANDS, this.dget(D.COMMANDS) + 1);
    this.publish();
  }
}
