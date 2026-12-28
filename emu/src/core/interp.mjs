// The decoded-instruction-cache interpreter over the CPU's step (cpu.mjs): common forms are decoded once per
// pc into a direct-mapped cache and run inline with step()'s flag rules; every other form runs through
// step(). Cache slots are dropped per 256-byte physical chunk when that chunk is written (CPU store, debugger write,
// engine DMA): precise self-modifying code.
//
// Interrupt looks (emu/ARCHITECTURE.md F03, ISA spec 11.6): a pending interrupt is looked at the next instruction
// boundary after anything that can make it acceptable. Every set_irq(true) kicks the CPU (S.kick, set by the
// machine's set_irq(true) callback, a second core's turn, a watch stop, a bus window remap): run() returns RUN_VISIT
// after the instruction, before a breakpoint pc too, and the machine's continue loop makes the visit. RTI and the PSW
// writes (kind 3) and every one-instruction run (the PSW write window, irq_wait, near the insn limit, the oneInsn
// mode) visit after the instruction when a request is pending; in gate mode 1 an arrival at the gate pc with an
// admitted request visits; an instruction fetched from the lab stub's MMIO is looked at before it runs (when a request
// is pending) and after; and a pc whose fetch faults is looked at before the fetch. The TB-layout look model (the
// visits a translation-block executor's main loop would make, refusals a-e) was removed on 2026-12-14.
import { Fault, CODEPG, RP, WP, PART, LOCK, LOCKS, WMEM, PAGES64, BUF_SIZE, table, MmioFetch, FETCH, codePhys, cb, setSmcHook, ld8, ld16, ld32, st8, st16, st32, WHIT } from './mem.mjs';
import { assume, A_UNDEF } from './cpufaults.mjs';
import { buildLoop, H, ZERO, WIN, HASH_BY } from './wcore.mjs';
import { R, S, D0, A0, SP, PC, PSW, MDR, savedRegs, LIR, LAR, FAULT, UNDEF, HAZ, Z, N, C, V, CC_USES, ccEval, cv, s8, s16, insnLength,
  step, CV, FG, PT } from './cpu.mjs';

export const RUN_BP = 1, RUN_FAULT = 2, RUN_LIMIT = 3, RUN_VISIT = 4;
const NEAR_LIMIT = 64;   // within this many instructions of insn-limit every instruction runs on its own

// Machine options read once per machine (createMachine -> configureInterp): the mutants of check_perf's
// translator controls (1 carry with <=, 2 Bcc/Lcc without the undefined-flag test, 3 the instruction count lost at
// TB exits, 4 no near-limit zone, 5 the one-instruction TB flag ignored, 6 the window pcs' slots kept at a remap,
// 7 asl2 defines V and C, 8 a later instruction crossing a page fetched at the decode of the run's first instruction
// (crossFault), 9 the window pcs' slots kept at a remap back to a segment shown before) and the forced
// one-instruction mode (oneInsn: every instruction its own TB, a visit after each).
let MUT = 0, ONE = false;
export function configureInterp({ mutant = 0, oneInsn = false } = {}) { MUT = mutant | 0; ONE = !!oneInsn; }
// The debugger's native-timing exec trace: every decoded form runs through step() (K.FB; K.FBM keeps its main-loop
// exit), so every instruction reaches the exec hook while the interrupt looks stay those of the inline run.
let FORCE_FB = false;
export function setForceHelper(on) { if (FORCE_FB !== !!on) { FORCE_FB = !!on; flushDecode(); } }
// Drop every decoded slot (snapshot restore, setForceHelper): the next lookup of any pc decodes it again from memory.
export function flushDecode() {
  if (!FILLED) return;                        // (a machine that never ran left every slot empty)
  FILLED = false;
  ctag.fill(-1); ckind.fill(K.FB); cch0.fill(0); cver0.fill(0); cch1.fill(-1); emptyLoop();
}
// The window segments shown so far (mutant 9), for a snapshot.
export function interpState() { return { SEGS: [...SEGS] }; }
export function setInterpState(s) { SEGS = new Set(s.SEGS); }

// Breakpoints: a stop before any instruction at these pcs (the Z0 set). BPH is a hash filter over BP and
// the watched pc (a gate-1 pc that is not a breakpoint), so a watch costs no per-instruction test.
export let BP = new Set();
export const BPH = table(Uint8Array, 65536);
let WATCH = -1;                                      // the watched gate pc, or -1
// The debugger's exec probes (setProbes): PROBE_FN(pc) right before the instruction at a pc of PROBE runs, with
// nothing else changed: no stop, no TB end, no look, no decode kind (the probe pcs join BPH, the filter the run loop
// already tests before every instruction, so the probes cost nothing while none is set and only a set lookup at a
// filter hit while some are). It is called at the arrival, before the instruction's fetch: an arrival at a breakpoint
// or at the budget or the insn limit calls nothing (the instruction does not run there), one whose fetch then faults,
// is refused (S-STALERAM's guard) or leaves for a look first (code from a device, a faulting fetch with a request
// pending) is called all the same, and one that comes back with the same insns count is not called again (P_PC,
// P_N). A single step calls it too (probeStep, from the machine's step and the other cores' steps at their stops,
// src/core/cores.mjs). Every core meets the probes, with its own registers in R; the re-arrival record is the core's own
// (coreInterp), so another core's hits between a core's two arrivals at one instruction do not count it twice.
const PROBE = new Set();
let PROBE_FN = null, P_PC = -1, P_N = -1;
function markProbes() { for (const pc of PROBE) BPH[pc & 0xffff] = 1; }
export function setProbes(list, fn) {
  PROBE.clear(); PROBE_FN = null; P_PC = -1; P_N = -1;
  if (fn !== null) { for (const pc of list) PROBE.add(pc | 0); if (PROBE.size) PROBE_FN = fn; }
  BPH.fill(0);
  for (const b of BP) BPH[b & 0xffff] = 1;
  if (WATCH !== -1) BPH[WATCH & 0xffff] = 1;
  markProbes();
}
function probeAt(pc) {
  if (pc === P_PC && S.insns === P_N) return;
  P_PC = pc; P_N = S.insns;
  PROBE_FN(pc >>> 0);
}
export function probeStep() { if (PROBE_FN !== null && PROBE.has(R[PC])) probeAt(R[PC]); }
// A register write that moves the pc or the insns count (machine.mjs setReg / setRegs: a harness call's context, a
// debugger's write) makes the next arrival a new one: the re-arrival guard (P_PC, P_N) is for a look's return, and two
// calls run from one saved context reach the same pc at the same insns count (X, 2026-12-13: a session's trace missed
// the second of two harness pushes' arrivals at 0x5014c8c3)
export function probeForget() { P_PC = -1; P_N = -1; }
export function setBreakpoints(list) {
  ownBreakpoints(); BPH.fill(0);
  for (const pc of list) { BP.add(pc | 0); BPH[pc & 0xffff] = 1; }
  if (WATCH !== -1) BPH[WATCH & 0xffff] = 1;
  markProbes();
}
// The breakpoints with the pcs of del taken out, then those of add put in: setBreakpoints() of that set, for the lab's
// loop, which hooks one return address and takes it out again thousands of times a second
export function changeBreakpoints(add, del) {
  if (bpList !== null) { bpSets.delete(bpList); bpList = null; }          // (the list's holder makes its Set again)
  for (const pc of del) { BP.delete(pc | 0); BPH[pc & 0xffff] = 0; }
  for (const pc of add) { BP.add(pc | 0); BPH[pc & 0xffff] = 1; }
  if (del.length === 0) return;
  for (const b of BP) BPH[b & 0xffff] = 1;                                // another stop may share a mark that went
  if (WATCH !== -1) BPH[WATCH & 0xffff] = 1;
  markProbes();
}
// At the start of every continue: the gate-1 pc to watch (-1: none).
export function setWatch(pc) {
  pc = pc === -1 || BP.has(pc | 0) ? -1 : pc | 0;
  if (pc === WATCH) return;
  WATCH = pc;
  BPH.fill(0);
  for (const b of BP) BPH[b & 0xffff] = 1;
  if (WATCH !== -1) BPH[WATCH & 0xffff] = 1;
  markProbes();
}
// ---- per-core state (src/core/cores.mjs, createMachine's cores option): the breakpoints, the watched gate pc and
// the look record belong to the core that runs; a core switch takes them and puts the
// other core's back. The decode slots of the page each core maps to its own RAM (LOCAL_PAGE, CPU 2's local RAM at
// 0x50000000) hold one core's bytes and are dropped at every switch (a slot is found by pc alone). -1: no such page,
// the default, and decode() records nothing.
let LOCAL_PAGE = -1;
const localSlots = [];
export function setLocalPage(p) { LOCAL_PAGE = p; localSlots.length = 0; localLoop.length = 0; }
// A core's list keeps its Set (bpSets), so that a switch (two at each core's turn) builds neither again: while bpList is
// not null, BP is the Set of that list and is not to be changed (changeBreakpoints takes it from the list first).
let bpList = null;
const bpSets = new WeakMap();
function ownBreakpoints() { if (bpList === null) BP.clear(); else { BP = new Set(); bpList = null; } }
export function coreInterp() {
  if (bpList === null) bpSets.set(bpList = [...BP], BP);
  return { bp: bpList, watch: WATCH, lookedPc: LOOKED_PC, lookedN: LOOKED_N, probe: PROBE_FN === null ? null : { fn: PROBE_FN, pc: P_PC, n: P_N } };
}
export function setCoreInterp(s) {
  if (bpList !== null) for (let k = 0; k < bpList.length; k++) BPH[bpList[k] & 0xffff] = 0; else for (const b of BP) BPH[b & 0xffff] = 0;
  if (WATCH !== -1) BPH[WATCH & 0xffff] = 0;
  let set = bpSets.get(s.bp);
  if (set === undefined) bpSets.set(s.bp, set = new Set(s.bp.map((pc) => pc | 0)));
  bpList = s.bp; BP = set;
  for (let k = 0; k < bpList.length; k++) BPH[bpList[k] & 0xffff] = 1;
  WATCH = s.watch;
  if (WATCH !== -1) BPH[WATCH & 0xffff] = 1;
  markProbes();
  LOOKED_PC = s.lookedPc; LOOKED_N = s.lookedN;
  if (PROBE_FN !== null) {                             // (fn: a record of an earlier set of probes is void)
    const p = s.probe ?? null, own = p !== null && p.fn === PROBE_FN;
    P_PC = own ? p.pc : -1; P_N = own ? p.n : -1;
  }
  for (const i of localSlots) if ((ctag[i] >>> 16) === LOCAL_PAGE) dropSlot(i);
  localSlots.length = 0;
  killSlots(localLoop);
}
// Transfer kind 1 or 2, or a lowered Bcc/BRA/Lcc, taken or not (one taken to its own next pc too); kind 3 (RTI, the
// PSW writes) is K.FBM. Used by mutant 8's run-ahead and the tests' form tables.
export function transfers(op, p) {
  return (op >= 0xc0 && op <= 0xca) || op === 0xcc || op === 0xcd || op === 0xdc || op === 0xdd ||
    (op >= 0xd0 && op <= 0xda) || op === 0xde || op === 0xdf || (op === 0xf0 && (p & 0xf0) === 0xf0) ||
    (op === 0xf8 && p >= 0xe8 && p <= 0xeb) || ((op === 0xfa || op === 0xfc) && p === 0xff);
}
// analog 4 (no near-limit fallback): past the limit, inline forms run on; the next helper form stops
function inlineAt(pc) {
  const i = slotIndex(pc);
  if (ctag[i] !== pc || cver0[i] !== chunkVer[cch0[i]] || (cch1[i] >= 0 && cver1[i] !== chunkVer[cch1[i]])) {
    decode(pc, i); if (MMIO) { MMIO = false; return false; }
  }
  return ckind[i] !== K.FB && ckind[i] !== K.FBM;
}
const CHUNK = 8;                                   // 256-byte physical chunks
// Per-256-byte physical chunk version numbers for O(1) precise SMC invalidation: 0 means no code has been decoded in
// that chunk (except chunk 0, which is kept >= 1 so empty slots with cch0=0, cver0=0 never match even for pc -1).
// Each slot records the chunk(s) its instruction bytes span (at most two: cch0/cch1) and their versions at decode
// time (cver0/cver1). A write to a chunk bumps chunkVer[ch], instantly invalidating every slot referencing it with no
// per-chunk reverse lists or allocations.
const chunkVer = table(Uint32Array, (BUF_SIZE >>> CHUNK) + 1);
const verUsed = [];                                // the chunks with a version, for resetInterp
chunkVer[0] = 1;
export function resetInterp() {
  for (const ch of verUsed) chunkVer[ch] = 0;
  verUsed.length = 0; HELPERS = true;
  chunkVer[0] = 1;
  flushDecode(); ownBreakpoints(); BPH.fill(0);
  PROBE.clear(); PROBE_FN = null; P_PC = -1; P_N = -1;
  WATCH = -1; MUT = 0; ONE = false; SEGS = new Set([0x17]); FORCE_FB = false;
  MMIO = false; LOOKED_PC = -1; LOOKED_N = -1;
  LOCAL_PAGE = -1; localSlots.length = 0; windowSlots.length = 0; localLoop.length = 0; windowLoop.length = 0;
  cacheMisses = 0;
  setSmcHook(invalidateChunk);
}
// The bus window remap (bus.mjs onRemap, a valid CPU store to 0x98100058): the decode-cache slots of window pcs hold
// the old segment's bytes and go (a slot is found by pc alone, not by physical page; breakpoints need nothing, as
// this interpreter checks them per instruction). The next boundary looks (S.kick). check_perf's mutants: 6 keeps the slots at every remap, 9 when the window maps
// back to a segment it showed before (the reset segment 0x17 included).
let SEGS = new Set([0x17]);
const windowSlots = [];                              // the slots that took a window pc since the last remap that emptied them
export function windowRemapped(seg) {
  const back = SEGS.has(seg);
  SEGS.add(seg);
  if (!(MUT === 6 || (MUT === 9 && back))) {
    for (const i of windowSlots) if ((ctag[i] & 0xF8000000) === (0xB8000000 | 0)) dropSlot(i);
    windowSlots.length = 0;
    killSlots(windowLoop);
  }
  S.kick = true;
}
// Empty a slot. ctag -1 is also the int32 form of pc 0xFFFFFFFF (slot 0), so an empty slot also sets ckind to K.FB
// and cch0/cver0 to 0/0 (which never matches chunkVer[0] >= 1).
function dropSlot(i) {
  ctag[i] = -1; ckind[i] = K.FB; cch0[i] = 0; cver0[i] = 0; cch1[i] = -1;
}
function invalidateChunk(o) {
  const ch = o >>> CHUNK;
  const v = chunkVer[ch];
  if (v === 0) return;
  const list = chunkLoop.get(ch);
  if (list !== undefined && list.length !== 0) killSlots(list);
  const nv = (v + 1) >>> 0;
  if (nv === 0) {
    flushDecode();
    chunkVer[ch] = 1;
    return;
  }
  chunkVer[ch] = nv;
}
export function cacheStats() {     // test aid: live slots and decode misses
  let live = 0;
  for (let i = 0; i < ctag.length; i++) {
    if (cver0[i] !== 0 && cver0[i] === chunkVer[cch0[i]] && (cch1[i] < 0 || cver1[i] === chunkVer[cch1[i]])) live++;
  }
  return { live, misses: cacheMisses };
}

let cacheMisses = 0, FILLED = false;                // FILLED: a decode since the slots were last emptied
// 2^18 slots: a start, a menu, a picture and a movie fill 223,000 of them, and with 2^16 the live view at rest decoded
// 400,000 instructions a lab second, nearly all of them again after another pc took their slot (X, E143, 2026-12-27;
// 128,000 with 2^18). The shift folds the pages in: other shifts, two of them and a multiplied page number put out as many or more.
const CBITS = 18, CMASK = (1 << CBITS) - 1, CSHIFT = 13;
function slotIndex(pc) { return (pc ^ (pc >>> CSHIFT)) & CMASK; }
const ctag = new Int32Array(1 << CBITS).fill(-1);
const ckind = new Uint8Array(1 << CBITS), cx = new Uint8Array(1 << CBITS), cy = new Uint8Array(1 << CBITS);
const cimm = new Int32Array(1 << CBITS), clen = new Uint8Array(1 << CBITS);
const cch0 = new Int32Array(1 << CBITS), cch1 = new Int32Array(1 << CBITS).fill(-1);
const cver0 = new Uint32Array(1 << CBITS), cver1 = new Uint32Array(1 << CBITS);
const K = { FB: 0, CLR: 1, EXTB: 2, EXTBU: 3, EXTH: 4, EXTHU: 5, ADDI_A: 6, ADDI_D: 7, MOVI_A: 8, MOVI_D: 9,
  LDSP_D: 10, LDSP_A: 11, STSP_D: 12, STSP_A: 13, INC_D: 14, INC_A: 15, INC4: 16, ASL2: 17, ST_DA: 18, LD_DA: 19,
  MOV_DD: 20, MOV_AA: 21, CMP_DD: 22, CMP_AA: 23, CMPI_D: 24, CMPI_A: 25, BCC: 26, BRA: 27, NOP: 28, LCC: 29,
  SETLB: 30, ADD_DD: 31, LDBU_A: 33, LDHU_A: 34, STB_A: 35, STH_A: 36, LDA_A: 38, STA_A: 39,
  SUB_DD: 40, ADD_DA: 41, MOV_AD: 42, MOV_DA: 43, CMP_DA: 44, CMP_AD: 45, AND_DD: 46, OR_DD: 47, XOR_DD: 48,
  LDD_W: 49, LDD_B: 50, LDD_H: 51, STD_W: 52, STD_B: 53, STD_H: 54, LDDA: 55, STDA: 56, ADDI32_D: 57, ADDI32_A: 58,
  CMPI32_D: 59, ANDI_D: 60, ORI_D: 61, MOVI32_D: 62, MOVI32_A: 63, ADD_SP: 64, MOVI_AA: 65, MOVI8_A: 66,
  UDFMULI: 67, ADD_AD: 68, ADD_AA: 69, SUB_AD: 70, LDSP16: 71, STSP16: 72, CMPI_A32: 73, BTSTI: 74, XORI_D: 75,
  FBM: 76, SUB_DA: 77, SUB_AA: 78, SUBI32_D: 79, SUBI32_A: 80,
  SHIFTI: 81, SHIFTR: 82, LDX_W: 83, STX_W: 84, LDX_A: 85, STX_A: 86, LDX_B: 87, STX_B: 88, LDX_H: 89, STX_H: 90,
  LDABS: 91, STABS: 92, NOT_D: 93, JMP_A: 94, RETS: 95 };
// FBM: helper form that returns to the main loop (transfer kind 3). The inline SUB/CMP forms are F1 0x-3x, 9x, Ax;
// Ax-Bx CMP; FA/FC C8, D8; FC C4, D4: the forms check_perf's mutant 1 changes (P1).
function setFlags(x, c, v) { R[PSW] = (R[PSW] & ~15) | (x === 0 ? Z : 0) | (x < 0 ? N : 0) | (c ? C : 0) | (v ? V : 0); R[UNDEF] &= ~15; }
function addf(l, r) { const x = (l + r) | 0; setFlags(x, (l >>> 0) + (r >>> 0) > 0xffffffff, (~(l ^ r) & (l ^ x)) < 0); return x; }
function subf(l, r) { const x = (l - r) | 0; setFlags(x, MUT === 1 ? (l >>> 0) <= (r >>> 0) : (l >>> 0) < (r >>> 0), ((l ^ r) & (l ^ x)) < 0); return x; }
function shiftf(value, count, kind) {
  let result = value, undef = V, carry = 0;
  count &= 31;
  if (count === 0 || kind === 0) undef |= C; else carry = (value & 1) ? C : 0;
  if (count) result = kind === 0 ? value << count : kind === 1 ? (value >>> count) | 0 : value >> count;
  const w = 15 & ~undef;
  R[PSW] = (R[PSW] & ~w) | (((result === 0 ? Z : 0) | (result < 0 ? N : 0) | carry) & w);
  R[UNDEF] = (R[UNDEF] & ~15) | undef;
  return result;
}
// An undefined flag read: fault 6, or in the lenient mode A-CPU-UNDEF (cpufaults.mjs), as step()'s readFlags
function cond(cc, pc) { if ((R[UNDEF] & CC_USES[cc]) && MUT !== 2 && !assume(A_UNDEF, pc)) throw new Fault(6, pc); return ccEval(cc, R[PSW]); }
function decode(pc, i) {
  cacheMisses++; FILLED = true;
  let op, p = 0, len;
  try {
    op = cb(pc);
    const pre = op >= 0xf0 && op <= 0xfe && op !== 0xf7;
    if (pre) p = cb(pc + 1);
    len = insnLength(op, p);
    for (let j = pre ? 2 : 1; j < len; j++) cb(pc + j);          // every byte, byte 1 of a non-prefix form too
  } catch (e) {
    if (e instanceof MmioFetch) { MMIO = true; return; }      // a byte on readable MMIO: no slot (run() runs it)
    if (e instanceof Fault) { R[FAULT] = e.code; e.done = true; }
    throw e;                                                    // fetch fault: not counted
  }
  if (FG !== null) FG(pc, len);                                 // the fetch guard (cpu.mjs): may refuse pc
  if (CV !== null) CV(pc);                                      // the coverage hook (cpu.mjs): pc runs next
  const src = (op >> 2) & 3, dst = op & 3;
  let k = K.FB, x = 0, y = 0, imm = 0;
  if (op <= 0x0f) {
    if ((op & 3) === 0) { k = K.CLR; x = src; }
    else { k = K.STABS; x = src; y = op & 3; imm = cv(pc + 1, 2) & 0xffff; }
  }
  else if (op <= 0x1f) { k = [K.EXTB, K.EXTBU, K.EXTH, K.EXTHU][(op - 0x10) >> 2]; x = dst; }
  else if (op <= 0x23) { k = K.ADDI_A; x = dst; imm = s8(cb(pc + 1)); }
  else if (op <= 0x27) { k = K.MOVI_A; x = dst; imm = cv(pc + 1, 2) & 0xffff; }
  else if (op <= 0x2b) { k = K.ADDI_D; x = dst; imm = s8(cb(pc + 1)); }
  else if (op <= 0x2f) { k = K.MOVI_D; x = dst; imm = s16(cv(pc + 1, 2)); }
  else if (op <= 0x3b) { k = K.LDABS; x = dst; y = op < 0x34 ? 1 : op < 0x38 ? 2 : 3; imm = cv(pc + 1, 2) & 0xffff; }
  else if (op <= 0x3f) { k = K.MOVI_AA; x = dst; /* a[dst] = sp */ }
  else if (op <= 0x4f) {
    if (dst === 0) { k = K.INC_D; x = src; } else if (dst === 1) { k = K.INC_A; x = src; }
    else { k = dst === 2 ? K.STSP_D : K.STSP_A; x = src; imm = cb(pc + 1); }
  } else if (op <= 0x53) { k = K.INC4; x = dst; }
  else if (op <= 0x57) { k = K.ASL2; x = dst; }
  else if (op <= 0x5f) { k = op < 0x5c ? K.LDSP_D : K.LDSP_A; x = dst; imm = cb(pc + 1); }
  else if (op <= 0x6f) { k = K.ST_DA; x = src; y = dst; }
  else if (op <= 0x7f) { k = K.LD_DA; x = src; y = dst; }
  else if (op <= 0x8f) { if (src === dst) { k = K.MOVI_D; x = dst; imm = s8(cb(pc + 1)); } else { k = K.MOV_DD; x = dst; y = src; } }
  else if (op <= 0x9f) { if (src === dst) { k = K.MOVI8_A; x = dst; imm = cb(pc + 1); } else { k = K.MOV_AA; x = dst; y = src; } }
  else if (op <= 0xbf) {
    const data = op < 0xb0;
    if (src === dst) { k = data ? K.CMPI_D : K.CMPI_A; x = dst; imm = data ? s8(cb(pc + 1)) : cb(pc + 1); }
    else { k = data ? K.CMP_DD : K.CMP_AA; x = dst; y = src; }
  } else if (op <= 0xc9) { k = K.BCC; x = op & 15; imm = s8(cb(pc + 1)); }
  else if (op === 0xca) { k = K.BRA; imm = s8(cb(pc + 1)); }
  else if (op === 0xcb) k = K.NOP;
  else if (op === 0xcc) { k = K.BRA; imm = s16(cv(pc + 1, 2)); }
  else if (op >= 0xd0 && op <= 0xd9) { k = K.LCC; x = op & 15; }
  else if (op === 0xdb) { k = K.SETLB; }
  else if (op === 0xdc) { k = K.BRA; imm = cv(pc + 1, 4); }
  else if (op >= 0xe0 && op <= 0xef) { k = K.ADD_DD; x = dst; y = src; }
  else if (op === 0xf0) {
    const s = (p >> 2) & 3, d = p & 3;
    switch (p & 0xf0) {
      case 0x00: k = K.LDA_A; x = s; y = d; break; case 0x10: k = K.STA_A; x = s; y = d; break;
      case 0x40: k = K.LDBU_A; x = s; y = d; break; case 0x50: k = K.STB_A; x = s; y = d; break;
      case 0x60: k = K.LDHU_A; x = s; y = d; break; case 0x70: k = K.STH_A; x = s; y = d; break;
      case 0xf0: if (p >= 0xf4 && p < 0xf8) { k = K.JMP_A; x = d; } else if (p === 0xfc) k = K.RETS; break;
    }
  } else if (op === 0xf1) {
    const s = (p >> 2) & 3, d = p & 3; x = d; y = s;
    switch (p & 0xf0) {
      case 0x00: k = K.SUB_DD; break; case 0x10: k = K.SUB_DA; break; case 0x20: k = K.SUB_AD; break;
      case 0x30: k = K.SUB_AA; break; case 0x50: k = K.ADD_DA; break;
      case 0x60: k = K.ADD_AD; break; case 0x70: k = K.ADD_AA; break;
      case 0x90: k = K.CMP_DA; break; case 0xa0: k = K.CMP_AD; break;
      case 0xd0: k = K.MOV_DA; break; case 0xe0: k = K.MOV_AD; break;
    }
  } else if (op === 0xf2) {
    const s = (p >> 2) & 3, d = p & 3; x = d; y = s;
    switch (p >> 4) {
      case 0: k = K.AND_DD; break; case 1: k = K.OR_DD; break; case 2: k = K.XOR_DD; break;
      case 3: if (p <= 0x33) k = K.NOT_D; break;
      case 9: case 10: case 11: k = K.SHIFTR; imm = (p >> 4) - 9; break;
    }
  } else if (op === 0xf3) {
    x = (p >> 4) & 3; y = p & 0x0f;
    k = p < 0x40 ? K.LDX_W : p < 0x80 ? K.STX_W : p < 0xc0 ? K.LDX_A : K.STX_A;
  } else if (op === 0xf4) {
    x = (p >> 4) & 3; y = p & 0x0f;
    k = p < 0x40 ? K.LDX_B : p < 0x80 ? K.STX_B : p < 0xc0 ? K.LDX_H : K.STX_H;
  } else if (op === 0xf9 || op === 0xfb || op === 0xfd) {
    const w = op === 0xf9 ? 1 : op === 0xfb ? 2 : 4, nn = p >> 4, tt = (p >> 2) & 3;
    let v = cv(pc + 2, w);
    if (nn === 0 && tt === 0) { k = K.UDFMULI; x = p & 3; imm = w === 1 ? s8(v) : w === 2 ? s16(v) : v; }
    else if (nn === 1 && tt === 1) { k = K.UDFMULI; x = p & 3; imm = v; }
  } else if (op === 0xf8 || op === 0xfa || op === 0xfc) {
    const w = op === 0xf8 ? 1 : op === 0xfa ? 2 : 4, s = (p >> 2) & 3, d = p & 3;
    if (!(op === 0xfa && p >= 0xf0 && p <= 0xfb)) {
      const v = cv(pc + 2, w), simm = w === 1 ? s8(v) : w === 2 ? s16(v) : v;
      if (p < 0x80) {
        const mw = p < 0x40 ? 4 : p < 0x60 ? 1 : 2, isA = (p & 0xe0) === 0x20;
        x = s; y = d; imm = simm;
        if (p & 0x10) k = isA ? K.STDA : mw === 4 ? K.STD_W : mw === 1 ? K.STD_B : K.STD_H;
        else k = isA ? K.LDDA : mw === 4 ? K.LDD_W : mw === 1 ? K.LDD_B : K.LDD_H;
      } else if (p < 0x90) {
        if (op === 0xfc || (op === 0xfa && (p & 3) === 0)) { k = K.STABS; x = s; y = p & 3; imm = v; }
      } else if (p < 0xa0) {
        if (!(op === 0xf8 && (p & 3) < 2)) { k = K.STSP16; x = s; y = p & 3; imm = v; }
      } else if (p < 0xb0) {
        if (op === 0xfc || (op === 0xfa && p <= 0xa3)) { k = K.LDABS; x = d; y = (p - 0xa0) >> 2; imm = v; }
      } else if (p < 0xc0) {
        if (!(op === 0xf8 && p < 0xb8)) { k = K.LDSP16; x = d; y = p; imm = v; }
      } else if (op !== 0xf8) {
        x = d;
        switch (p & 0xfc) {
          case 0xc0: k = K.ADDI32_D; imm = simm; break; case 0xc8: k = K.CMPI32_D; imm = simm; break;
          case 0xd0: k = K.ADDI32_A; imm = simm; break; case 0xd8: k = K.CMPI_A32; imm = v; break;
          case 0xe0: k = K.ANDI_D; imm = v; break; case 0xe4: k = K.ORI_D; imm = v; break; case 0xe8: k = K.XORI_D; imm = v; break;
          case 0xec: k = K.BTSTI; imm = v; break;
          case 0xcc: if (op === 0xfc) { k = K.MOVI32_D; imm = v; } break;
          case 0xc4: if (op === 0xfc) { k = K.SUBI32_D; imm = v; } break;
          case 0xd4: if (op === 0xfc) { k = K.SUBI32_A; imm = v; } break;
          case 0xdc: if (op === 0xfc) { k = K.MOVI32_A; imm = v; } break;
          case 0xfc: if (p === 0xfe) { k = K.ADD_SP; imm = simm; } break;
        }
      } else if (p <= 0xcb) { k = K.SHIFTI; x = d; y = (p - 0xc0) >> 2; imm = v & 31; }
      else if (p >= 0xe0 && p <= 0xe7) { x = d; imm = v; k = p < 0xe4 ? K.ANDI_D : K.ORI_D; }
      else if (p >= 0xe8 && p <= 0xeb) { k = K.BCC; x = 10 + (p - 0xe8); imm = simm; }
      else if (p >= 0xec && p <= 0xef) { x = d; imm = v; k = K.BTSTI; }
      else if (p === 0xfe) { k = K.ADD_SP; imm = simm; }
    }
  }
  if ((op === 0xf0 && p === 0xfd) || (op === 0xf2 && (p & 0xf3) === 0xf3) || (op === 0xfa && (p === 0xfc || p === 0xfd))) k = K.FBM;
  if (FORCE_FB && k !== K.FBM) k = K.FB;
  ctag[i] = pc; ckind[i] = k; cx[i] = x; cy[i] = y; cimm[i] = imm; clen[i] = len;
  if (LOCAL_PAGE >= 0 && (pc >>> 16) === LOCAL_PAGE) localSlots.push(i);   // a core's own page (setLocalPage)
  if ((pc & 0xF8000000) === (0xB8000000 | 0)) windowSlots.push(i);              // the bus window's (windowRemapped)
  const o0 = codePhys(pc);
  const ch0 = o0 >>> CHUNK;
  CODEPG[ch0 >>> 4] = 1;
  let v0 = chunkVer[ch0];
  if (v0 === 0) { chunkVer[ch0] = v0 = 1; verUsed.push(ch0); }
  cch0[i] = ch0; cver0[i] = v0;
  if (len > 1) {
    const o1 = codePhys((pc + len - 1) | 0);
    const ch1 = o1 >>> CHUNK;
    if (ch1 !== ch0) {
      CODEPG[ch1 >>> 4] = 1;
      let v1 = chunkVer[ch1];
      if (v1 === 0) { chunkVer[ch1] = v1 = 1; verUsed.push(ch1); }
      cch1[i] = ch1; cver1[i] = v1;
    } else {
      cch1[i] = -1;
    }
  } else {
    cch1[i] = -1;
  }
  fillSlot(i, pc, op, p, k, x, y, imm, len);
}

// ---- the WebAssembly loop (wcore.mjs): its slots, their index, and its instance
// The slots are given out one after the other as decode() meets new pcs, never the first (the loop starts from it) nor
// the last (the loop looks at the one after a slot), and all emptied when they run out; a pc keeps its slot until then. LOOP_TAIL: the index's searches run past its end.
const LOOP_BITS = 18, LOOP_TAIL = 4096;
const SLOT = table(Int32Array, 4 << LOOP_BITS), SLOT8 = new Uint8Array(SLOT.buffer, SLOT.byteOffset, SLOT.byteLength);
const HASH = table(Int32Array, 2 * ((2 << LOOP_BITS) + LOOP_TAIL));
let slotTop = 1;
// The slots to mark out of date together: by the 256-byte chunk of their bytes, those of the core's own page and of the
// bus window (localSlots, windowSlots: the same for the decode cache)
const chunkLoop = new Map(), localLoop = [], windowLoop = [];
function killSlots(list) {
  for (let k = 0; k < list.length; k++) SLOT[4 * list[k] + 1] = 0;
  list.length = 0;
}
function emptyLoop() {
  SLOT.fill(0, 0, 4 * slotTop); HASH.fill(0); slotTop = 1;
  chunkLoop.clear(); localLoop.length = 0; windowLoop.length = 0;
}
// pc's entry in the index, or the free one that ends its search
function hashOf(pc) {
  let h = 2 * (Math.imul(pc, HASH_BY) >>> (31 - LOOP_BITS));
  while (HASH[h + 1] !== 0 && HASH[h] !== pc) h += 2;
  return h;
}
function inLoop(pc) { const a = HASH[hashOf(pc) + 1]; return a !== 0 && SLOT8[a - SLOT.byteOffset + 5] !== 0; }
// the slot decode() fills for pc: its own, or the next one
function takeSlot(pc) {
  let h = hashOf(pc);
  if (HASH[h + 1] !== 0) return (HASH[h + 1] - SLOT.byteOffset) >>> 4;
  if (slotTop === (1 << LOOP_BITS) - 1 || h >= HASH.length - 4) { emptyLoop(); h = hashOf(pc); }
  HASH[h] = pc; HASH[h + 1] = SLOT.byteOffset + 16 * slotTop;
  return slotTop++;
}
// (again: the slot may be in the chunk's list still, put out by its other chunk's list, its page's or the window's)
function chunkSlot(ch, s, again) {
  let list = chunkLoop.get(ch);
  if (list === undefined) chunkLoop.set(ch, list = []);
  if (!again || !list.includes(s)) list.push(s);
}
// test aid (test_wcore.mjs): the slots given out, and how many the chunks' lists hold
export function loopLists() { let listed = 0; for (const l of chunkLoop.values()) listed += l.length; return { slots: slotTop - 1, listed }; }
const LISTS = table(Uint8Array, 512);                             // savedRegs of each mask: the count, then the registers' offsets
for (let m = 0; m < 32; m++) { const r = savedRegs(m << 3); LISTS[m * 16] = r.length; r.forEach((n, j) => { LISTS[m * 16 + 1 + j] = n * 4; }); }
const CCT = CC_USES.map((_, cc) => { let t = 0; for (let f = 0; f < 16; f++) if (ccEval(cc, f)) t |= 1 << f; return t; });
let HELPERS = true;                                               // step()'s own forms in the loop too (setLoopHelpers)
export function setLoopHelpers(on) { HELPERS = on; }
const BASES = table(Int32Array, 3);
BASES.set([R.byteOffset, RP.byteOffset, BPH.byteOffset]);
const LOOP = new WebAssembly.Instance(new WebAssembly.Module(buildLoop({ R: R.byteOffset, RP: RP.byteOffset, WP: WP.byteOffset,
  BPH: BPH.byteOffset, CODEPG: CODEPG.byteOffset, SLOTS: SLOT.byteOffset, HASH: HASH.byteOffset, LISTS: LISTS.byteOffset, PART: PART.byteOffset, LOCK: LOCK.byteOffset, LOCKS: LOCKS.byteOffset, BASES: BASES.byteOffset, bits: LOOP_BITS + 1, pages: PAGES64 })), { e: { m: WMEM } }).exports.run;
// An instruction in a PSW write window gets its slot too (the loop runs the window): step() fetches the same bytes next and
// meets the same fault, so only a fetch from a device is its own.
function slotOf(pc) {
  const i = slotIndex(pc);
  if (ctag[i] === pc && cver0[i] === chunkVer[cch0[i]] && (cch1[i] < 0 || cver1[i] === chunkVer[cch1[i]]) && inLoop(pc)) return;
  decode(pc, i);
  MMIO = false;
}
// test aid (test_wcore.mjs): the loop alone, for at most n instructions from R[PC], and the handler its first slot names
export function loopAlone(n, ok = true) { const pc = R[PC]; slotOf(pc); return { ran: LOOP(n, ok ? 1 : 0), handler: SLOT8[HASH[hashOf(pc) + 1] - SLOT.byteOffset + 4] }; }
function fillSlot(i, pc, op, p, k, x, y, imm, len) {
  const D = (n) => 4 * (D0 + n), A = (n) => 4 * (A0 + n), sp = 4 * SP;
  let h = 0, rx = 0, ry = 0, v = imm, ex = 0;
  const f = (name, a, b = 0) => { h = H[name]; rx = a; ry = b; }, idx = (name, a) => { f(name, a, A(y & 3)); ex = D(y >> 2); v = 0; };
  switch (k) {
    case K.CLR: f('CLR', D(x)); break; case K.NOP: f('NOP', 0); break;
    case K.EXTB: f('EXTB', D(x)); break; case K.EXTBU: f('EXTBU', D(x)); break; case K.EXTH: f('EXTH', D(x)); break; case K.EXTHU: f('EXTHU', D(x)); break;
    case K.ADDI_A: case K.ADDI32_A: f('ADDI', A(x)); break; case K.ADDI_D: case K.ADDI32_D: f('ADDI', D(x)); break;
    case K.MOVI_A: case K.MOVI8_A: case K.MOVI32_A: f('MOVI', A(x)); break; case K.MOVI_D: case K.MOVI32_D: f('MOVI', D(x)); break;
    case K.MOVI_AA: f('MOV', A(x), sp); break;
    case K.LDSP_D: f('LD32', D(x), sp); break; case K.LDSP_A: f('LD32', A(x), sp); break; case K.STSP_D: f('ST32', D(x), sp); break; case K.STSP_A: f('ST32', A(x), sp); break;
    case K.INC_D: f('ADDI', D(x)); v = 1; break; case K.INC_A: f('ADDQ', A(x)); v = 1; break; case K.INC4: f('ADDQ', A(x)); v = 4; break; case K.ADD_SP: f('ADDQ', sp); break;
    case K.ASL2: f('ASL2', D(x)); break;
    case K.ST_DA: f('ST32', D(x), A(y)); v = 0; break; case K.LD_DA: f('LD32', D(x), A(y)); v = 0; break;
    case K.LDA_A: f('LD32', A(x), A(y)); v = 0; break; case K.STA_A: f('ST32', A(x), A(y)); v = 0; break;
    case K.LDBU_A: f('LD8', D(x), A(y)); v = 0; break; case K.STB_A: f('ST8', D(x), A(y)); v = 0; break;
    case K.LDHU_A: f('LD16', D(x), A(y)); v = 0; break; case K.STH_A: f('ST16', D(x), A(y)); v = 0; break;
    case K.LDD_W: f('LD32', D(x), A(y)); break; case K.LDD_B: f('LD8', D(x), A(y)); break; case K.LDD_H: f('LD16', D(x), A(y)); break;
    case K.STD_W: f('ST32', D(x), A(y)); break; case K.STD_B: f('ST8', D(x), A(y)); break; case K.STD_H: f('ST16', D(x), A(y)); break;
    case K.LDDA: f('LD32', A(x), A(y)); break; case K.STDA: f('ST32', A(x), A(y)); break;
    case K.STABS: case K.STSP16: f(y < 2 ? 'ST32' : y === 2 ? 'ST8' : 'ST16', y === 0 ? A(x) : D(x), k === K.STABS ? ZERO : sp); break;
    case K.LDABS: f(y < 2 ? 'LD32' : y === 2 ? 'LD8' : 'LD16', y === 0 ? A(x) : D(x), ZERO); break;
    case K.LDSP16: f(y < 0xb8 ? 'LD32' : y < 0xbc ? 'LD8' : 'LD16', y < 0xb4 ? A(x) : D(x), sp); break;
    case K.MOV_DD: f('MOV', D(x), D(y)); break; case K.MOV_AA: f('MOV', A(x), A(y)); break; case K.MOV_DA: f('MOV', D(x), A(y)); break; case K.MOV_AD: f('MOV', A(x), D(y)); break;
    case K.CMP_DD: f('CMP', D(x), D(y)); break; case K.CMP_AA: f('CMP', A(x), A(y)); break; case K.CMP_DA: f('CMP', D(x), A(y)); break; case K.CMP_AD: f('CMP', A(x), D(y)); break;
    case K.CMPI_D: case K.CMPI32_D: f('CMPI', D(x)); break; case K.CMPI_A: case K.CMPI_A32: f('CMPI', A(x)); break;
    case K.ADD_DD: f('ADD', D(x), D(y)); break; case K.ADD_DA: f('ADD', D(x), A(y)); break; case K.ADD_AD: f('ADD', A(x), D(y)); break; case K.ADD_AA: f('ADD', A(x), A(y)); break;
    case K.SUB_DD: f('SUB', D(x), D(y)); break; case K.SUB_DA: f('SUB', D(x), A(y)); break; case K.SUB_AD: f('SUB', A(x), D(y)); break; case K.SUB_AA: f('SUB', A(x), A(y)); break;
    case K.SUBI32_D: f('SUBI', D(x)); break; case K.SUBI32_A: f('SUBI', A(x)); break;
    case K.AND_DD: f('AND', D(x), D(y)); break; case K.OR_DD: f('OR', D(x), D(y)); break; case K.XOR_DD: f('XOR', D(x), D(y)); break;
    case K.ANDI_D: f('ANDI', D(x)); break; case K.ORI_D: f('ORI', D(x)); break; case K.XORI_D: f('XORI', D(x)); break; case K.BTSTI: f('BTSTI', D(x)); break; case K.NOT_D: f('NOT', D(x)); break;
    case K.BCC: f('BCC', CC_USES[x] | WIN); ex = CCT[x]; break; case K.LCC: f('LCC', CC_USES[x] | WIN); ex = CCT[x]; break; case K.BRA: f('BRA', 0); break;
    case K.SETLB: f('SETLB', 0); v = cv(pc + 1, 4); break;
    case K.UDFMULI: f('MULQI', D(x)); break;
    case K.SHIFTI: f(y === 0 ? 'SHLI' : y === 1 ? 'LSRI' : 'ASRI', D(x)); break; case K.SHIFTR: f(imm === 0 ? 'SHL' : imm === 1 ? 'LSR' : 'ASR', D(x), D(y)); break;
    case K.LDX_W: idx('LDX32', D(x)); break; case K.STX_W: idx('STX32', D(x)); break; case K.LDX_A: idx('LDX32', A(x)); break; case K.STX_A: idx('STX32', A(x)); break;
    case K.LDX_B: idx('LDX8', D(x)); break; case K.STX_B: idx('STX8', D(x)); break; case K.LDX_H: idx('LDX16', D(x)); break; case K.STX_H: idx('STX16', D(x)); break;
    case K.JMP_A: f('JMP', A(x)); break; case K.RETS: f('RETS', 0); break;
    case K.FB: case K.FBM: if (HELPERS && !FORCE_FB) helper(); break;
  }
  function helper() {                                             // step()'s forms (cpu.mjs), the frequent ones
    const s = (p >> 2) & 3, d = p & 3;
    if (op === 0xcd || op === 0xdd) {
      const w = op === 0xcd ? 2 : 4, mask = cb(pc + 1 + w);
      if (mask & 7) return;
      f('CALL', mask >> 3); v = w === 2 ? s16(cv(pc + 1, 2)) : cv(pc + 1, 4); ex = cb(pc + 2 + w);
    } else if (op === 0xde || op === 0xdf || op === 0xce || op === 0xcf) {
      const mask = cb(pc + 1);
      if (mask & 7) return;
      f(op === 0xde ? 'RETF' : op === 0xdf ? 'RET' : op === 0xce ? 'MOVMLD' : 'MOVMST', mask >> 3);
      v = op >= 0xde ? cb(pc + 2) : 4 * (LISTS[(mask >> 3) * 16] + ((mask & 8) !== 0 ? 1 : 0));
    } else if (op === 0xf0) {
      if (p >= 0x80 && p < 0xa0) { f(p < 0x90 ? 'BITSETR' : 'BITCLRR', 0, A(d)); v = 0; ex = D(s); }
      else if (p >= 0xf0 && p < 0xf4) f('CALLA', A(d));
    } else if (op === 0xf2) {
      if (p >> 4 === 4) f('MULS', D(d), D(s)); else if (p >> 4 === 5) f('MULU', D(d), D(s));
      else if (p >= 0xe0 && p < 0xe4) f('MOV', D(d), 4 * MDR); else if (p >= 0xe4 && p < 0xe8) f('GETPSW', D(d));
      else if ((p & 0xf3) === 0xf2) f('MOV', 4 * MDR, D(s)); else if ((p & 0xf3) === 0xf3) f('SETPSW', D(s));
    } else if (op === 0xf6 && p < 0x20) f(p < 0x10 ? 'UMULH' : 'UMUL', D(d), D(s));
    else if (op === 0xfa && p >= 0xf0 && p <= 0xfb) { f(p < 0xf4 ? 'BITSET' : p < 0xf8 ? 'BITCLR' : 'BTST8', 0, A(d)); v = s8(cb(pc + 2)); ex = cb(pc + 3); }
    else if ((op === 0xfa || op === 0xfc) && p === 0xff) { f('BSR', 0); v = op === 0xfa ? s16(cv(pc + 2, 2)) : cv(pc + 2, 4); }
    else if (op === 0xfa && (p === 0xfc || p === 0xfd)) { f(p === 0xfc ? 'ANDPSW' : 'ORPSW', 0); v = cv(pc + 2, 2) & 0xffff; }
    else if (op === 0xfe && (p & 0x7f) <= 2) {
      const w = p & 0x80 ? 2 : 4;
      f((p & 3) === 0 ? 'BITSET' : (p & 3) === 1 ? 'BITCLR' : 'BTST8', 0, ZERO); v = w === 2 ? cv(pc + 2, 2) & 0xffff : cv(pc + 2, 4); ex = cb(pc + 2 + w);
    } else if (op === 0xf8 && p >= 0xf4 && p <= 0xf7) { f('ST32', sp, A(d)); v = s8(cb(pc + 2)); }
  }
  const s = takeSlot(pc), o = 4 * s, two = cch1[i] >= 0;
  if (SLOT[o + 1] === 0) {                                        // (else it is in the lists: a decode slot lost to another pc)
    const local = LOCAL_PAGE >= 0 && (pc >>> 16) === LOCAL_PAGE, window = (pc & 0xF8000000) === (0xB8000000 | 0);
    chunkSlot(cch0[i], s, two || local || window);
    if (two) chunkSlot(cch1[i], s, true);
    if (local) localLoop.push(s);
    if (window) windowLoop.push(s);
  }
  SLOT[o] = pc; SLOT[o + 1] = h | len << 8 | rx << 16 | ry << 24; SLOT[o + 2] = v; SLOT[o + 3] = ex;
}

// mutant 8 (a later instruction of a TB may cross a page, so its second page is fetched when the TB
// is translated, before the instructions ahead of it run): at a decode miss, the instructions that follow in sequence
// on pc's page (up to a transfer, a BREAK or 64) are fetched, and a fetch fault on the next page of one that crosses it
// is a fault at pc (not counted)
function crossFault(pc) {
  let q = pc;
  for (let k = 0; k < 64; k++) {
    let op, p = 0, len;
    try { op = cb(q); if (op >= 0xf0 && op <= 0xfe && op !== 0xf7) p = cb(q + 1); len = insnLength(op, p); } catch { return false; }
    if (((q ^ (q + len - 1)) >>> 12) !== 0) {
      if (q === pc) return false;
      try { cb(q + len - 1); } catch (e) { if (e instanceof Fault) return true; return false; }
      return false;
    }
    if (op === 0xff || transfers(op, p)) return false;
    q = (q + len) | 0;
  }
  return false;
}

// An instruction with a byte on readable MMIO (the lab stub's allow ranges; mem.mjs cbIo): it runs as
// a one-shot one-instruction TB (never cached, so its arrival and its exit both pass the main loop) whose bytes the
// translator and the helper read through the device. decode() sets MMIO instead of filling a slot; run() and stepAny()
// run it with FETCH.io set. Its arrival comes from the main loop (a lookup never finds a one-shot TB), so with a request
// pending run() first returns RUN_VISIT once for that pc and instruction count (LOOKED; a continue's start is a look
// too), then runs it; its exit looks again.
let MMIO = false, LOOKED_PC = -1, LOOKED_N = -1;
function stepIo() {
  FETCH.io = true;
  try { step(true); } finally { FETCH.io = false; }
}
export function stepAny() {
  try { step(); } catch (e) { if (!(e instanceof MmioFetch)) throw e; stepIo(); }
}

// Run from R[PC] until a breakpoint, a fault, the instruction limit (or the optional budget of instructions, a test
// aid: RUN_LIMIT with insns below the limit) or a needed main-loop visit. resumed: this call goes on with a budgeted
// continue paused by the previous call's budget return (no main-loop visit between: the look record still holds).
// kick: a set_irq(true) raised outside run() since the last look (a second core's turn, src/core/cores.mjs run0); it is
// looked at after this call's first instruction as an instruction's own kick is.
// cutRun(): the running run() returns RUN_LIMIT at its next instruction boundary, as at its budget (the machine's time
// option: a wake event of src/core/cores.mjs ends core 0's slice at the request that raised it); a run() that starts
// clears it.
let CUT = false;
export function cutRun() { CUT = true; }
export function run(budget = Infinity, resumed = false, kick = false) {
  const limit = S.limit ? S.limit : Infinity, i0 = S.insns, bud = S.insns + budget, lim = Math.min(limit, bud);
  CUT = false;
  // forced one-instruction mode: every instruction is its own TB; analog 4: no near-limit zone
  const nearLimit = MUT === 4 ? Infinity : limit - NEAR_LIMIT, near = ONE ? -1 : nearLimit;
  const ver = chunkVer;
  S.kick = kick;
  if (!resumed) { LOOKED_PC = R[PC]; LOOKED_N = S.insns; }
  // the WebAssembly loop runs what it can; the instruction it leaves at is this loop's
  const loop = MUT === 0 && !ONE && !FORCE_FB && S.mutant === 0 ? LOOP : null, most = Math.min(lim, near + 1);
  try {
    for (;;) {
      if (loop !== null && R[HAZ] === 0 && !S.irqWait && !S.kick && !CUT) {
        const room = most - S.insns;
        if (room >= 1) { const n = loop(room > 0x7ffffffe ? 0x7ffffffe : room, !S.irqReq && PT === null ? 1 : 0); if (n !== 0) S.insns += n; }
      }
      const pc = R[PC];
      if (BPH[pc & 0xffff] !== 0) {
        if (BP.has(pc)) return RUN_BP;
        if (pc === WATCH && S.insns !== i0 && S.irqReq && S.intc.admitted(pc, false)) return RUN_VISIT;   // the gate pc looks
        if (PROBE_FN !== null && S.insns < lim && PROBE.has(pc)) probeAt(pc);   // before the fetch (setProbes)
      }
      if ((S.insns >= lim || CUT) && !(MUT === 4 && S.insns < bud && inlineAt(pc))) { CUT = false; return RUN_LIMIT; }
      if (((R[HAZ] !== 0 || S.irqWait) && MUT !== 5) || S.insns > near) {    // one instruction on its own
        if (loop !== null && HELPERS && R[HAZ] !== 0) slotOf(pc);
        stepAny();
        S.kick = false;                                       // it looks after itself
        if (WHIT !== null) return RUN_VISIT;                  // a debugger watchpoint (machine.mjs: a stop, no visit)
        if (S.irqReq) return RUN_VISIT;
        continue;
      }
      const i = slotIndex(pc);
      if (ctag[i] !== pc || cver0[i] !== ver[cch0[i]] || (cch1[i] >= 0 && cver1[i] !== ver[cch1[i]]) || (loop !== null && !inLoop(pc))) {
        if (MUT === 8 && crossFault(pc)) { const f = new Fault(2, pc); f.done = true; R[FAULT] = 2; S.fault = f; return RUN_FAULT; }
        const fault0 = R[FAULT];
        try { decode(pc, i); } catch (e) {
          // a fetch fault: there is never a TB at pc, so every arrival passes the main loop, which looks first
          if (e instanceof Fault && S.irqReq && !(LOOKED_PC === pc && LOOKED_N === S.insns)) { R[FAULT] = fault0; LOOKED_PC = pc; LOOKED_N = S.insns; return RUN_VISIT; }
          throw e;
        }
        if (MMIO) {                                           // a one-shot TB of one instruction fetched from MMIO
          MMIO = false;
          if (S.irqReq && !(LOOKED_PC === pc && LOOKED_N === S.insns)) { LOOKED_PC = pc; LOOKED_N = S.insns; return RUN_VISIT; }
          stepIo();
          S.kick = false;                                     // it looks after itself
          if (S.irqReq || WHIT !== null) return RUN_VISIT;
          continue;
        }
      }
      const x = cx[i], y = cy[i], imm = cimm[i];
      let next = (pc + clen[i]) | 0;
      switch (ckind[i]) {
        case K.FB:                                    // step() counts its own instruction
          step();
          if (S.kick) { S.kick = false; return RUN_VISIT; }
          continue;
        case K.FBM: step(); S.kick = false; if (S.irqReq || WHIT !== null) return RUN_VISIT; continue;   // RTI, PSW write: a look
        case K.CLR: R[D0 + x] = 0; setFlags(0, false, false); break;
        case K.EXTB: R[D0 + x] = s8(R[D0 + x]); break;
        case K.EXTBU: R[D0 + x] &= 0xff; break;
        case K.EXTH: R[D0 + x] = s16(R[D0 + x]); break;
        case K.EXTHU: R[D0 + x] &= 0xffff; break;
        case K.ADDI_A: case K.ADDI32_A: R[A0 + x] = addf(R[A0 + x], imm); break;
        case K.ADDI_D: case K.ADDI32_D: R[D0 + x] = addf(R[D0 + x], imm); break;
        case K.MOVI_A: case K.MOVI8_A: case K.MOVI32_A: R[A0 + x] = imm; break;
        case K.MOVI_D: case K.MOVI32_D: R[D0 + x] = imm; break;
        case K.MOVI_AA: R[A0 + x] = R[SP]; break;
        case K.LDSP_D: R[D0 + x] = ld32((R[SP] + imm) | 0); break;
        case K.LDSP_A: R[A0 + x] = ld32((R[SP] + imm) | 0); break;
        case K.STSP_D: st32((R[SP] + imm) | 0, R[D0 + x]); break;
        case K.STSP_A: st32((R[SP] + imm) | 0, R[A0 + x]); break;
        case K.INC_D: R[D0 + x] = addf(R[D0 + x], 1); break;
        case K.INC_A: R[A0 + x] = (R[A0 + x] + 1) | 0; break;
        case K.INC4: R[A0 + x] = (R[A0 + x] + 4) | 0; break;
        case K.ASL2: {
          const r = R[D0 + x] << 2;
          if (MUT === 7) setFlags(r, false, false);
          else { R[PSW] = (R[PSW] & ~3) | (r === 0 ? Z : 0) | (r < 0 ? N : 0); R[UNDEF] = (R[UNDEF] & ~15) | 12; }
          R[D0 + x] = r; break;
        }
        case K.ST_DA: st32(R[A0 + y], R[D0 + x]); break;
        case K.LD_DA: R[D0 + x] = ld32(R[A0 + y]); break;
        case K.MOV_DD: R[D0 + x] = R[D0 + y]; break;
        case K.MOV_AA: R[A0 + x] = R[A0 + y]; break;
        case K.CMP_DD: subf(R[D0 + x], R[D0 + y]); break;
        case K.CMP_AA: subf(R[A0 + x], R[A0 + y]); break;
        case K.CMPI_D: subf(R[D0 + x], imm); break;
        case K.CMPI_A: case K.CMPI_A32: subf(R[A0 + x], imm); break;
        case K.BCC: if (cond(x, pc)) next = (pc + imm) | 0; if (MUT === 3) { R[PC] = next; continue; } break;
        case K.BRA: next = (pc + imm) | 0; if (MUT === 3) { R[PC] = next; continue; } break;
        case K.NOP: break;
        case K.LCC: if (cond(x, pc)) next = (R[LAR] - 4) | 0; if (MUT === 3) { R[PC] = next; continue; } break;
        case K.SETLB: R[LIR] = cv(pc + 1, 4); R[LAR] = (pc + 5) | 0; break;
        case K.ADD_DD: R[D0 + x] = addf(R[D0 + x], R[D0 + y]); break;
        case K.LDA_A: R[A0 + x] = ld32(R[A0 + y]); break;
        case K.STA_A: st32(R[A0 + y], R[A0 + x]); break;
        case K.LDBU_A: R[D0 + x] = ld8(R[A0 + y]); break;
        case K.STB_A: st8(R[A0 + y], R[D0 + x]); break;
        case K.LDHU_A: R[D0 + x] = ld16(R[A0 + y]); break;
        case K.STH_A: st16(R[A0 + y], R[D0 + x]); break;
        case K.SUB_DD: R[D0 + x] = subf(R[D0 + x], R[D0 + y]); break;
        case K.SUB_AD: R[A0 + x] = subf(R[A0 + x], R[D0 + y]); break;
        case K.SUB_DA: R[D0 + x] = subf(R[D0 + x], R[A0 + y]); break;
        case K.SUB_AA: R[A0 + x] = subf(R[A0 + x], R[A0 + y]); break;
        case K.SUBI32_D: R[D0 + x] = subf(R[D0 + x], imm); break;
        case K.SUBI32_A: R[A0 + x] = subf(R[A0 + x], imm); break;
        case K.ADD_DA: R[D0 + x] = addf(R[D0 + x], R[A0 + y]); break;
        case K.ADD_AD: R[A0 + x] = addf(R[A0 + x], R[D0 + y]); break;
        case K.ADD_AA: R[A0 + x] = addf(R[A0 + x], R[A0 + y]); break;
        case K.CMP_DA: subf(R[D0 + x], R[A0 + y]); break;
        case K.CMP_AD: subf(R[A0 + x], R[D0 + y]); break;
        case K.MOV_DA: R[D0 + x] = R[A0 + y]; break;
        case K.MOV_AD: R[A0 + x] = R[D0 + y]; break;
        case K.AND_DD: { const r = R[D0 + x] & R[D0 + y]; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.OR_DD: { const r = R[D0 + x] | R[D0 + y]; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.XOR_DD: { const r = R[D0 + x] ^ R[D0 + y]; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.LDD_W: R[D0 + x] = ld32((R[A0 + y] + imm) | 0); break;
        case K.LDD_B: R[D0 + x] = ld8((R[A0 + y] + imm) | 0); break;
        case K.LDD_H: R[D0 + x] = ld16((R[A0 + y] + imm) | 0); break;
        case K.STD_W: st32((R[A0 + y] + imm) | 0, R[D0 + x]); break;
        case K.STD_B: st8((R[A0 + y] + imm) | 0, R[D0 + x]); break;
        case K.STD_H: st16((R[A0 + y] + imm) | 0, R[D0 + x]); break;
        case K.LDDA: R[A0 + x] = ld32((R[A0 + y] + imm) | 0); break;
        case K.STDA: st32((R[A0 + y] + imm) | 0, R[A0 + x]); break;
        case K.CMPI32_D: subf(R[D0 + x], imm); break;
        case K.ANDI_D: { const r = R[D0 + x] & imm; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.ORI_D: { const r = R[D0 + x] | imm; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.XORI_D: { const r = R[D0 + x] ^ imm; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.BTSTI: setFlags(R[D0 + x] & imm, false, false); break;
        case K.ADD_SP: R[SP] = (R[SP] + imm) | 0; break;
        case K.UDFMULI: R[D0 + x] = Math.imul(R[D0 + x], imm); R[UNDEF] |= 15; break;
        case K.STSP16: { const a = (R[SP] + imm) | 0, v = y === 0 ? R[A0 + x] : R[D0 + x]; if (y < 2) st32(a, v); else if (y === 2) st8(a, v); else st16(a, v); break; }
        case K.LDSP16: { const p = y, a = (R[SP] + imm) | 0, v = p < 0xb8 ? ld32(a) : p < 0xbc ? ld8(a) : ld16(a); if (p < 0xb4) R[A0 + x] = v; else R[D0 + x] = v; break; }
        case K.SHIFTI: R[D0 + x] = shiftf(R[D0 + x], imm, y); break;
        case K.SHIFTR: R[D0 + x] = shiftf(R[D0 + x], R[D0 + y], imm); break;
        case K.LDX_W: R[D0 + x] = ld32((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0); break;
        case K.STX_W: st32((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0, R[D0 + x]); break;
        case K.LDX_A: R[A0 + x] = ld32((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0); break;
        case K.STX_A: st32((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0, R[A0 + x]); break;
        case K.LDX_B: R[D0 + x] = ld8((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0); break;
        case K.STX_B: st8((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0, R[D0 + x]); break;
        case K.LDX_H: R[D0 + x] = ld16((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0); break;
        case K.STX_H: st16((R[A0 + (y & 3)] + R[D0 + (y >> 2)]) | 0, R[D0 + x]); break;
        case K.STABS: { const v = y === 0 ? R[A0 + x] : R[D0 + x]; if (y < 2) st32(imm, v); else if (y === 2) st8(imm, v); else st16(imm, v); break; }
        case K.LDABS: { const v = y < 2 ? ld32(imm) : y === 2 ? ld8(imm) : ld16(imm); if (y === 0) R[A0 + x] = v; else R[D0 + x] = v; break; }
        case K.NOT_D: { const r = ~R[D0 + x]; setFlags(r, false, false); R[D0 + x] = r; break; }
        case K.JMP_A: next = R[A0 + x]; if (MUT === 3) { R[PC] = next; continue; } break;
        case K.RETS: next = ld32(R[SP]); if (MUT === 3) { R[PC] = next; continue; } break;
        default:
          step();
          if (S.kick) { S.kick = false; return RUN_VISIT; }
          continue;
      }
      R[PC] = next; S.insns++;
      if (S.kick) { S.kick = false; return RUN_VISIT; }
    }
  } catch (e) {
    if (!(e instanceof Fault)) throw e;
    if (!e.done) { R[FAULT] = e.code; S.insns++; }            // a fault of an inline form: it counts
    S.fault = e;
    return RUN_FAULT;
  }
}
