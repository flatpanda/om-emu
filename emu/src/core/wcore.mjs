// The interpreter's inner loop in WebAssembly (prototype): the decoded forms of interp.mjs run on the guest memory, the
// registers and the decode slots, which all live in one WebAssembly.Memory (mem.mjs). The module's bytes are written here;
// no toolchain is needed. It is an accelerator and never a second model: the loop runs an instruction only when the whole
// of it is a register operation or a RAM / ROM access of the page tables' fast entries or of the on-chip SRAM (mem.mjs
// PART), and leaves before any other one with nothing of that one done. interp.mjs's own loop then runs it, so faults, devices, HLE stops, breakpoints, probes,
// watchpoints, interrupt looks, self-modifying code and every hook stay where they were.
//
// A slot (16 bytes): +0 the pc, +4 the handler (H; 0: leave), +5 the length (0: the slot is out of date, interp.mjs
// killSlots), +6 and +7 the registers x and y (byte offsets in R), +8 the immediate, +12 a second value. The slots stand
// in the order the instructions first ran, so the next instruction's is nearly always the next slot, four to a cache
// line: the loop looks there first, and only where its pc is another in the index (HASH: {pc, the slot's address}, an
// entry with the address 0 ends a search). A write to code marks the slots it touches when it is made, and none is made
// inside the loop (writable() leaves), so the loop tests nothing but the pc.
const I32 = 0x7f, I64 = 0x7e;
export const uleb = (n) => { const o = []; n = n >>> 0; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; o.push(b); } while (n); return o; };
export const sleb = (n) => { const o = []; n |= 0; for (;;) { const b = n & 0x7f; n >>= 7; if ((n === 0 && !(b & 0x40)) || (n === -1 && (b & 0x40))) { o.push(b); return o; } o.push(b | 0x80); } };
const section = (id, body) => [id, ...uleb(body.length), ...body];
const vec = (list) => [...uleb(list.length), ...list.flat()];
const str = (s) => [...uleb(s.length), ...[...s].map((c) => c.charCodeAt(0))];

// ---- expressions: arrays of bytes
const c = (n) => [0x41, ...sleb(n)], get = (l) => [0x20, ...uleb(l)], set = (l, e) => [...e, 0x21, ...uleb(l)], tee = (l, e) => [...e, 0x22, ...uleb(l)];
const bin = (op) => (a, b) => [...a, ...b, op], un = (op) => (a) => [...a, op];
const eqz = un(0x45), eq = bin(0x46), ne = bin(0x47), lts = bin(0x48), ltu = bin(0x49), ges = bin(0x4e);
const add = bin(0x6a), sub = bin(0x6b), mul = bin(0x6c), and = bin(0x71), or = bin(0x72), xor = bin(0x73), shl = bin(0x74), shrs = bin(0x75), shru = bin(0x76);
const ext8 = un(0xc0), ext16 = un(0xc1), wrap = un(0xa7), extS = un(0xac), extU = un(0xad), mul64 = bin(0x7e), shru64 = bin(0x88);
const c64 = (n) => [0x42, ...sleb(n)];
const mem = (op, align) => (e, off = 0) => [...e, op, align, ...uleb(off)];
const l32 = mem(0x28, 2), l8 = mem(0x2d, 0), l16 = mem(0x2f, 1);
const sto = (op, align) => (e, v, off = 0) => [...e, ...v, op, align, ...uleb(off)];
const s32 = sto(0x36, 2), s8 = sto(0x3a, 0), s16 = sto(0x3b, 1);

// Handlers
export const H = {};
['LEAVE', 'NOP', 'MOVI', 'MOV', 'EXTB', 'EXTBU', 'EXTH', 'EXTHU', 'ADDI', 'ADD', 'ADDQ', 'ASL2', 'SUB', 'SUBI', 'CMP', 'CMPI',
  'AND', 'OR', 'XOR', 'ANDI', 'ORI', 'XORI', 'BTSTI', 'NOT', 'CLR', 'BCC', 'BRA', 'LCC', 'SETLB', 'LD32', 'LD16', 'LD8', 'ST32', 'ST16',
  'ST8', 'LDX32', 'LDX16', 'LDX8', 'STX32', 'STX16', 'STX8', 'JMP', 'RETS', 'MULQI', 'SHL', 'LSR', 'ASR', 'SHLI', 'LSRI', 'ASRI',
  'CALL', 'RET', 'RETF', 'MOVMST', 'MOVMLD', 'CALLA', 'BSR', 'BITSET', 'BITCLR', 'BTST8', 'BITSETR', 'BITCLRR', 'MULS', 'MULU', 'UMULH', 'UMUL', 'GETPSW', 'SETPSW', 'ANDPSW', 'ORPSW'].forEach((n, i) => { H[n] = i; });

// Byte offsets of the registers in R (cpu.mjs)
const rSP = 32, rPC = 36, rPSW = 40, rMDR = 44, rLIR = 48, rLAR = 52, rUND = 64, rHAZ = 68, rHI = 72;
export const ZERO = 92;                    // R[23]: never written, 0 (the base of an absolute address)

// locals of the loop: the parameters are the most instructions to run, and whether a PSW write may run here (no request
// pending, no PSW hook). HS: while the write window of one is open (WIN set in UND), the count left after the window;
// N counts the window then, so the loop pays nothing for it. A form that reads a flag or the PSW leaves in the window.
const N = 0, OK = 1, PC = 2, PSW = 3, UND = 4, SL = 5, A = 6, B = 7, X = 8, L = 9, Rr = 10, T = 11, U = 12, M = 13, Q = 14, W64 = 15, N0 = 16, HS = 17, RB = 18, PB = 19, HB = 20;
export const WIN = 16;
export const SLOT_BYTES = 16, HASH_BY = 0x9E3779B1 | 0;

class Body {
  constructor(t) { this.t = t; this.o = []; this.d = []; }
  e(...x) { for (const a of x) for (let i = 0; i < a.length; i++) this.o.push(a[i]); return this; }
  open(op, label) { this.o.push(op, 0x40); this.d.push(label); return this; }
  block(l) { return this.open(0x02, l); }
  loop(l) { return this.open(0x03, l); }
  iff(e, l = '') { this.e(e); return this.open(0x04, l); }
  els() { this.o.push(0x05); return this; }
  end() { this.o.push(0x0b); this.d.pop(); return this; }
  depth(l) { const i = this.d.lastIndexOf(l); if (i < 0) throw new Error(`wcore: no label ${l}`); return this.d.length - 1 - i; }
  br(l) { return this.e([0x0c, ...uleb(this.depth(l))]); }
  brIf(e, l) { return this.e(e, [0x0d, ...uleb(this.depth(l))]); }
}

const at = (base, e) => add(get(base), e);
// The operands of a handler, read from the slot
function slotOperands(t) {
  const rx = l8(get(SL), 6), ry = l8(get(SL), 7);
  return { x: l32(at(RB, rx)), y: l32(at(RB, ry)), setX: (v) => s32(at(RB, rx), v), imm: l32(get(SL), 8), ex: l32(get(SL), 12), len: l8(get(SL), 5), ryN: ry,
    z: l32(at(RB, l32(get(SL), 12))) };
}
const reg = (t, off) => l32(get(RB), off), setReg = (t, off, v) => s32(get(RB), v, off);

function flags(b, x, cc, v) {              // x: a local; cc, v: 0 / 1 expressions or null
  let f = or(eqz(get(x)), shl(shru(get(x), c(31)), c(1)));
  if (cc) f = or(f, shl(cc, c(2)));
  if (v) f = or(f, shl(v, c(3)));
  b.e(set(PSW, or(and(get(PSW), c(~15)), f)), set(UND, and(get(UND), c(~15))));
}
// the physical address of a readable (RP) / writable (WP, no decoded code) access at the address in A, into B: by the
// page's entry, or in the part region (mem.mjs PART: size the word with its bytes), whose size is a multiple of w
function physical(b, w, a, d, table, size) {
  if (w > 1) b.brIf(and(get(a), c(w - 1)), 'leave');
  b.iff(lts(tee(d, l32(at(PB, shl(shru(get(a), c(16)), c(2))), table)), c(0)));
  b.brIf(eqz(ltu(sub(get(a), l32(c(0), b.t.PART)), l32(c(0), b.t.PART + size))), 'leave');
  b.e(set(d, add(get(a), l32(c(0), b.t.PART + 12))));
  b.els().e(set(d, add(get(d), and(get(a), c(0xffff))))).end();
}
function readable(b, w, a = A, d = B) { physical(b, w, a, d, 0, 4); }
function writable(b, w, a = A, d = B) {
  physical(b, w, a, d, b.t.WP - b.t.RP, 8);
  b.brIf(l8(shru(get(d), c(12)), b.t.CODEPG), 'leave');
}
const LOAD = { 4: l32, 2: l16, 1: l8 }, STORE = { 4: s32, 2: s16, 1: s8 };

function handlers(t) {
  const o = slotOperands(t);
  // the next pc by a branch on the length, not by adding it: the next slot's address then waits for no load
  const adv = (b) => {
    b.e(set(M, o.len));
    for (const n of [1, 2]) b.iff(eq(get(M), c(n))).e(set(PC, add(get(PC), c(n)))).br('next').end();
    b.e(set(PC, add(get(PC), get(M)))).br('next');
  };
  const go = (b, e) => b.e(set(PC, e)).br('next');
  const addF = (l, r, store) => (b) => {
    b.e(set(L, l), set(Rr, r), set(X, add(get(L), get(Rr))));
    if (store) b.e(o.setX(get(X)));
    flags(b, X, ltu(get(X), get(L)), shru(and(xor(get(L), get(X)), xor(get(Rr), get(X))), c(31))); adv(b);
  };
  const subF = (l, r, store) => (b) => {
    b.e(set(L, l), set(Rr, r), set(X, sub(get(L), get(Rr))));
    if (store) b.e(o.setX(get(X)));
    flags(b, X, ltu(get(L), get(Rr)), shru(and(xor(get(L), get(Rr)), xor(get(L), get(X))), c(31))); adv(b);
  };
  const logic = (e, store = true) => (b) => { b.e(set(X, e)); if (store) b.e(o.setX(get(X))); flags(b, X, null, null); adv(b); };
  const mv = (e) => (b) => { b.e(o.setX(e)); adv(b); };
  const ld = (w, a) => (b) => { b.e(set(A, a)); readable(b, w); b.e(o.setX(LOAD[w](get(B)))); adv(b); };
  const st = (w, a) => (b) => { b.e(set(A, a)); writable(b, w); b.e(STORE[w](get(B), o.x)); adv(b); };
  const disp = add(o.y, o.imm), idx = add(o.y, o.z);
  const cond = (target) => (b) => {
    b.brIf(and(get(UND), l8(get(SL), 6)), 'leave');
    b.iff(and(shru(o.ex, and(get(PSW), c(15))), c(1))); go(b, target); b.end();
    adv(b);
  };
  const shift = (kind, count) => (b) => {          // shiftf: C from bit 0 where it is defined, V undefined
    b.e(set(L, o.x), set(Rr, and(count, c(31))));
    b.e(set(X, (kind === 0 ? shl : kind === 1 ? shru : shrs)(get(L), get(Rr))));
    b.e(o.setX(get(X)));
    const nz = or(eqz(get(X)), shl(shru(get(X), c(31)), c(1)));
    if (kind === 0) b.e(set(PSW, or(and(get(PSW), c(~3)), nz)), set(UND, or(and(get(UND), c(~15)), c(12))));
    else {
      b.iff(get(Rr));
      b.e(set(PSW, or(and(get(PSW), c(~7)), or(nz, shl(and(get(L), c(1)), c(2))))), set(UND, or(and(get(UND), c(~15)), c(8))));
      b.els().e(set(PSW, or(and(get(PSW), c(~3)), nz)), set(UND, or(and(get(UND), c(~15)), c(12)))).end();
    }
    adv(b);
  };
  // the register list of a mask: a byte count and R byte offsets at LISTS + 16 * (mask >> 3), the address in M.
  // top: a local with the address above the first word. A range below it is checked as a whole before any access.
  const listRange = (b, writes, lowest) => {      // [lowest, top] in one 4 KiB page: one check does
    b.brIf(ne(shru(lowest, c(12)), shru(get(T), c(12))), 'leave');
    b.e(set(A, get(T)));
    (writes ? writable : readable)(b, 4);
  };
  const each = (b, f) => {                         // Q: the count left, U: the physical address of the word
    b.e(set(Q, l8(get(M))), set(U, get(B)));
    b.block('done').loop('l').brIf(eqz(get(Q)), 'done');
    b.e(set(U, sub(get(U), c(4))), set(M, add(get(M), c(1))));
    f(b);
    b.e(set(Q, sub(get(Q), c(1)))).br('l').end().end();
  };
  const saveAll = (b) => each(b, () => b.e(s32(get(U), l32(at(RB, l8(get(M)))))));
  const loadAll = (b) => each(b, () => b.e(s32(at(RB, l8(get(M))), l32(get(U)))));
  const list = add(c(t.LISTS), shl(l8(get(SL), 6), c(4))), count4 = shl(l8(get(M)), c(2));
  const link = (b, next, target) => {              // CALLS: the return address at (SP) and in MDR
    b.e(set(A, reg(t, rSP))); writable(b, 4);
    b.e(set(X, next), s32(get(B), get(X)), setReg(t, rMDR, get(X))); go(b, target);
  };
  const bit = (kind, bits = o.ex) => (b) => {
    b.e(set(A, add(o.y, o.imm)));
    b.iff(ltu(tee(M, sub(get(A), l32(c(0), t.LOCK + 4))), l32(c(0), t.LOCK + 8)));            // a hardware semaphore (mem.mjs LOCK)
    b.brIf(or(eqz(l32(c(0), t.LOCK)), and(get(M), l32(c(0), t.LOCK + 12))), 'leave');
    b.e(set(B, tee(T, add(shru(get(M), l32(c(0), t.LOCK + 16)), c(t.LOCKS)))));
    b.els();
    if (kind === 0) readable(b, 1); else { readable(b, 1, A, T); writable(b, 1); }
    b.end();
    b.e(set(L, l8(get(kind === 0 ? B : T))), set(Rr, and(bits, c(255))));
    if (kind === 1) b.e(s8(get(B), or(get(L), get(Rr))));
    if (kind === 2) b.e(s8(get(B), and(get(L), xor(get(Rr), c(-1)))));
    b.e(set(PSW, or(and(get(PSW), c(~15)), eqz(and(get(L), get(Rr))))), set(UND, and(get(UND), c(~15)))); adv(b);
  };
  const wide = (ext, dst, keep) => (b) => {
    b.e(ext(o.x), ext(o.y), [0x7e, 0x21, ...uleb(t.w)]);
    b.e(set(X, wrap(get(t.w))), o.setX(get(X)), setReg(t, dst, wrap(shru64(get(t.w), c64(32)))));
    if (keep) b.e(set(UND, or(get(UND), c(15))));
    else b.e(set(PSW, or(and(get(PSW), c(~3)), or(eqz(get(X)), shl(shru(get(X), c(31)), c(1))))), set(UND, or(and(get(UND), c(~15)), c(12))));
    adv(b);
  };
  // a PSW write: not with a reserved bit, inside another's window or within three instructions of the count's end
  const psw = (value, und) => (b) => {
    b.brIf(or(or(eqz(get(OK)), and(get(UND), c(WIN))), lts(get(N), c(4))), 'leave');
    b.brIf(and(tee(X, value), c(0xc0f0)), 'leave');
    b.e(set(UND, or(und, c(WIN))), set(PSW, get(X)), set(HS, sub(get(N), c(3))), set(N, c(3))); adv(b);
  };
  return {
    NOP: adv, MOVI: mv(o.imm), MOV: mv(o.y), EXTB: mv(ext8(o.x)), EXTBU: mv(and(o.x, c(255))), EXTH: mv(ext16(o.x)), EXTHU: mv(and(o.x, c(0xffff))),
    ADDI: addF(o.x, o.imm, true), ADD: addF(o.x, o.y, true), ADDQ: mv(add(o.x, o.imm)),
    ASL2: (b) => { b.e(set(X, shl(o.x, c(2))), o.setX(get(X)), set(PSW, or(and(get(PSW), c(~3)), or(eqz(get(X)), shl(shru(get(X), c(31)), c(1))))), set(UND, or(and(get(UND), c(~15)), c(12)))); adv(b); },
    SUB: subF(o.x, o.y, true), SUBI: subF(o.x, o.imm, true), CMP: subF(o.x, o.y, false), CMPI: subF(o.x, o.imm, false),
    AND: logic(and(o.x, o.y)), OR: logic(or(o.x, o.y)), XOR: logic(xor(o.x, o.y)), ANDI: logic(and(o.x, o.imm)), ORI: logic(or(o.x, o.imm)), XORI: logic(xor(o.x, o.imm)),
    BTSTI: logic(and(o.x, o.imm), false), NOT: logic(xor(o.x, c(-1))), CLR: logic(c(0)),
    BCC: cond(add(get(PC), o.imm)), BRA: (b) => go(b, add(get(PC), o.imm)), LCC: cond(sub(reg(t, rLAR), c(4))),
    SETLB: (b) => { b.e(setReg(t, rLIR, o.imm), setReg(t, rLAR, add(get(PC), c(5)))); adv(b); },
    LD32: ld(4, disp), LD16: ld(2, disp), LD8: ld(1, disp), ST32: st(4, disp), ST16: st(2, disp), ST8: st(1, disp),
    LDX32: ld(4, idx), LDX16: ld(2, idx), LDX8: ld(1, idx), STX32: st(4, idx), STX16: st(2, idx), STX8: st(1, idx),
    JMP: (b) => go(b, o.x),
    RETS: (b) => { b.e(set(A, reg(t, rSP))); readable(b, 4); go(b, l32(get(B))); },
    MULQI: (b) => { b.e(o.setX(mul(o.x, o.imm)), set(UND, or(get(UND), c(15)))); adv(b); },
    SHL: shift(0, o.y), LSR: shift(1, o.y), ASR: shift(2, o.y), SHLI: shift(0, o.imm), LSRI: shift(1, o.imm), ASRI: shift(2, o.imm),
    // call (d,PC),regs,imm8: imm the displacement, +12 the frame size, x the list
    CALL: (b) => {
      b.e(set(T, reg(t, rSP)), set(M, list));
      listRange(b, true, sub(get(T), count4));
      b.e(set(X, add(get(PC), o.len)), s32(get(B), get(X)));
      saveAll(b);
      b.e(setReg(t, rSP, sub(get(T), o.ex)), setReg(t, rMDR, get(X))); go(b, add(get(PC), o.imm));
    },
    // ret regs,imm8: from (SP + imm) and below; retf jumps to MDR, read before a list with MDR loads it
    RET: (b) => {
      b.e(set(T, add(reg(t, rSP), o.imm)), set(M, list));
      listRange(b, false, sub(get(T), count4));
      b.e(set(X, l32(get(B)))); loadAll(b); b.e(setReg(t, rSP, get(T))); go(b, get(X));
    },
    RETF: (b) => {
      b.e(set(T, add(reg(t, rSP), o.imm)), set(M, list));
      listRange(b, false, sub(get(T), count4));
      b.e(set(X, reg(t, rMDR))); loadAll(b); b.e(setReg(t, rSP, get(T))); go(b, get(X));
    },
    // movm: imm the bytes the list takes
    MOVMST: (b) => { b.e(set(T, reg(t, rSP)), set(M, list)); listRange(b, true, sub(get(T), count4)); saveAll(b); b.e(setReg(t, rSP, sub(get(T), o.imm))); adv(b); },
    MOVMLD: (b) => { b.e(set(T, add(reg(t, rSP), o.imm)), set(M, list)); listRange(b, false, sub(get(T), count4)); loadAll(b); b.e(setReg(t, rSP, get(T))); adv(b); },
    CALLA: (b) => link(b, add(get(PC), o.len), o.x), BSR: (b) => link(b, add(get(PC), o.len), add(get(PC), o.imm)),
    BTST8: bit(0), BITSET: bit(1), BITCLR: bit(2), BITSETR: bit(1, o.z), BITCLRR: bit(2, o.z),
    MULS: wide(extS, rMDR, false), MULU: wide(extU, rMDR, false), UMULH: wide(extS, rHI, true),
    UMUL: (b) => { b.e(o.setX(mul(o.x, o.y)), set(UND, or(get(UND), c(15)))); adv(b); },
    GETPSW: (b) => { b.brIf(and(get(UND), c(WIN)), 'leave'); b.e(o.setX(and(get(PSW), c(0xffff)))); adv(b); },
    SETPSW: psw(and(o.x, c(0xffff)), c(0)), ANDPSW: psw(and(get(PSW), o.imm), and(get(UND), o.imm)), ORPSW: psw(or(get(PSW), o.imm), and(get(UND), xor(o.imm, c(-1)))),
  };
}

// The module: run(n, ok) runs at most n instructions from R[PC] and returns how many it ran. Before each: a count left, no
// filter hit (BPH: breakpoints, the watched gate pc, probes), a slot that is pc's.
export function buildLoop(t) {
  t = { ...t, w: W64 };
  const b = new Body(t), hs = handlers(t), names = Object.keys(H);
  // the tables' addresses by way of memory: as constants, which the engine makes again at each use, they cost it two
  // instructions of every access
  b.e(set(RB, l32(c(0), t.BASES)), set(PB, l32(c(0), t.BASES + 4)), set(HB, l32(c(0), t.BASES + 8)));
  b.e(set(PC, reg(t, rPC)), set(PSW, reg(t, rPSW)), set(UND, reg(t, rUND)), set(N0, get(N)), set(N, add(get(N), c(1))), set(SL, c(t.SLOTS)));
  b.block('leave').loop('next');
  // (N is counted at the head: an instruction that leaves is counted back at the end)
  b.iff(eqz(tee(N, sub(get(N), c(1)))));
  b.brIf(eqz(and(get(UND), c(WIN))), 'leave');
  b.e(set(UND, and(get(UND), c(~WIN))), set(N, get(HS))).end();
  b.brIf(l8(at(HB, and(get(PC), c(0xffff)))), 'leave');
  b.iff(ne(l32(tee(SL, add(get(SL), c(SLOT_BYTES)))), get(PC)));
  b.e(set(T, add(shl(shru(mul(get(PC), c(HASH_BY)), c(32 - t.bits)), c(3)), c(t.HASH))));
  b.block('found').loop('probe');
  b.brIf(eqz(tee(SL, l32(get(T), 4))), 'leave');
  b.brIf(eq(l32(get(T)), get(PC)), 'found');
  b.e(set(T, add(get(T), c(8)))).br('probe').end().end();
  b.end();
  for (let i = names.length - 1; i >= 1; i--) b.block('h' + i);
  b.block('table');
  b.e(l8(get(SL), 4), [0x0e, ...uleb(names.length)]);
  for (let i = 0; i < names.length; i++) b.e(uleb(b.depth(i === 0 ? 'leave' : i === 1 ? 'table' : 'h' + (i - 1))));
  b.e(uleb(b.depth('leave')));
  b.end();
  for (let i = 1; i < names.length; i++) { hs[names[i]](b); b.end(); }
  b.e([0x00]);                               // unreachable: every handler branches
  b.end().end();
  b.iff(and(get(UND), c(WIN)));
  b.e(setReg(t, rHAZ, get(N)), set(N, add(get(N), get(HS))), set(UND, and(get(UND), c(~WIN)))).end();
  b.e(setReg(t, rPC, get(PC)), setReg(t, rPSW, get(PSW)), setReg(t, rUND, get(UND)), sub(get(N0), get(N)));
  const code = [...vec([[...uleb(13), I32], [1, I64], [5, I32]]), ...b.o, 0x0b];
  return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, vec([[0x60, 2, I32, I32, 1, I32]])),
    ...section(2, vec([[...str('e'), ...str('m'), 2, 1, ...uleb(t.pages), ...uleb(t.pages)]])),
    ...section(3, vec([[0]])),
    ...section(7, vec([[...str('run'), 0, 0]])),
    ...section(10, vec([[...uleb(code.length), ...code]]))]);
}
