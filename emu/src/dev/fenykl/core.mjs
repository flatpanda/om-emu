// fenykl DSP emulator, JS port: the field table, the word codec, the datapath rules and the tri-state state.
//
// A port of atx's fenykl/dsp (https://github.com/atx/fenykl, master branch; fields.py, word.py, semantics.py,
// state.py), MIT License, Copyright (c) 2026 Josef Gajdusek. The rules, their tiers and the measured shapes are
// his work; this file re-expresses his code in JavaScript, line for line where it can, so that a job steps the
// same here as in his Python (checked by the differential tests). See LICENSE-fenykl in this folder.
//
// Confidence tiers are numbers ordered so that Math.min of several is the weakest: H 0, I 1, V 2.
import T from './tables.mjs';

export const H = 0, I = 1, V = 2;
export const TIER_NAME = ['HYPOTHESIS', 'INFERRED', 'VERIFIED'];
export const WORD_BITS = 320, WORD_BYTES = 40;
export const C = T.consts;
export const N = T.names;
export const RULES = T.rules;
export const TABLES = T;
export const LANE_COUNT = 32, LANE_MASK = 0xffff, M32 = 0xffffffff;
export const IDLE_OP = C.IDLE_OP, DELAY_SLOTS = C.DELAY_SLOTS;
export const LANE_VECTORS = C.LANE_VECTORS, VECTOR_BYTES = C.VECTOR_BYTES, LOCAL_BYTES = C.LOCAL_BYTES;
export const LOCAL_BASE = 0x9d000000, DRAM_BYTES = 0x40000000;

export const hx = (v) => (v < 0 ? '-0x' + (-v).toString(16) : '0x' + v.toString(16));
export const u32 = (v) => v >>> 0;
export const s32 = (v) => v | 0;
export const sar = (v, n) => Math.floor(v / 2 ** n);
const range = (a, b) => { const out = []; for (let i = a; i < b; i++) out.push(i); return out; };
export { range };

// ---------------------------------------------------------------- fields and the word

export const FIELDS = T.fields;
const BY_KEY = new Map();
FIELDS.forEach((f, i) => {
  f.index = i;
  f.width = f.hi - f.lo + 1;
  f.mask = 2 ** f.width - 1;
  BY_KEY.set(f.id, f);
  if (f.name) BY_KEY.set(f.name, f);
});
export function lookup(key) {
  const f = BY_KEY.get(key);
  if (!f) throw new Error(`no DSP field '${key}'`);
  return f;
}
export const IDLE_VALUE = FIELDS.reduce((acc, f) => acc | (BigInt(f.idle) << BigInt(f.lo)), 0n);

/** A composite value: parts [field id, bit lo inside the field, width], lowest first. */
export class Composite {
  constructor(spec) {
    this.name = spec.name;
    this.parts = spec.parts.map(([id, lo, width]) => ({ f: lookup(id), lo, width }));
    this.signed = spec.signed;
    this.conf = spec.conf;
    this.width = this.parts.reduce((a, p) => a + p.width, 0);
  }
  /** Its value from a word's field values (an array by field index). */
  get(vals) {
    let value = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      value = value * 2 ** p.width + (Math.floor(vals[p.f.index] / 2 ** p.lo) & (2 ** p.width - 1));
    }
    if (this.signed && value >= 2 ** (this.width - 1)) value -= 2 ** this.width;
    return value;
  }
  /** Its value from the values of its fields by id (`Composite.compose`). */
  compose(values) {
    const vals = [];
    const get = typeof values.get === 'function' ? (k) => values.get(k) : (k) => values[k];
    for (const p of this.parts) vals[p.f.index] = get(p.f.id);
    // put each field's value whole: a Bits part reads its bits from it
    return this.get(vals);
  }
}
export const IMM_WIDTHS = Object.fromEntries(Object.entries(T.imm).map(([k, v]) => [k, new Composite(v)]));
export const TARGET = new Composite(T.target);
export const X_IMMEDIATES = Object.fromEntries(Object.entries(T.xImm).map(([k, v]) => [k, new Composite(v)]));
export const S_IMMEDIATES = Object.fromEntries(Object.entries(T.sImm).map(([k, v]) => [k, new Composite(v)]));
const OP_INDEX = lookup('op').index, RA_INDEX = lookup('ra').index, RB_INDEX = lookup('f128_132').index;

/** The meaning of an op value: {name, conf, format}. */
export const op = (v) => T.ops[v];
export const CONTROL_OPS = [0, 1, 2, 3, 4];

/** One 320-bit instruction, decoded once into its field values. */
export class Word {
  constructor(value = IDLE_VALUE) {
    this.value = value;
    const vals = new Array(FIELDS.length);
    for (const f of FIELDS) vals[f.index] = Number((value >> BigInt(f.lo)) & BigInt(f.mask));
    this.vals = vals;
    this.op = vals[OP_INDEX];
    this.control = this.op <= 4;
    this.target = this.op < 4 ? TARGET.get(vals) : null;
    const fmt = T.ops[this.op].format;
    if (!fmt) this.operands = null;
    else {
      const rb = fmt.rb ? vals[RB_INDEX] : null;
      const imm = IMM_WIDTHS[fmt.immBits];
      if (!imm) this.operands = { ra: vals[RA_INDEX], rb, imm: null };
      else {
        let v = imm.get(vals);
        if (fmt.signed && v >= 2 ** (fmt.immBits - 1)) v -= 2 ** fmt.immBits;
        this.operands = { ra: vals[RA_INDEX], rb, imm: v };
      }
    }
  }
  static fromBytes(b) {
    if (b.length !== WORD_BYTES) throw new Error(`a word is ${WORD_BYTES} bytes, got ${b.length}`);
    let v = 0n;
    for (let i = WORD_BYTES - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[i]);
    return new Word(v);
  }
  get(key) { return this.vals[lookup(key).index]; }
}
export const IDLE = new Word(IDLE_VALUE);

/** A program: its words (`Program`). */
export class Program {
  constructor(words, constants = new Uint8Array(0)) { this.words = words; this.constants = constants; }
  get length() { return this.words.length; }
  /** From 64-byte lines: code lines until the first with data in bytes 40..63 (the stock layout). */
  static fromLines(buf, max = Infinity) {
    const words = [];
    for (let at = 0; at + 64 <= buf.length && words.length < max; at += 64) {
      const line = buf.subarray(at, at + 64);
      if (line.subarray(40).some((x) => x)) break;
      words.push(Word.fromBytes(line.subarray(0, 40)));
    }
    return new Program(words);
  }
}

// ---------------------------------------------------------------- errors

export class UnknownSemantics extends Error {
  constructor(index, nearest, fields = [], why = '') {
    const names = fields.map(([f, v]) => `${f.id}=${hx(v)}`).join(', ');
    const text = `word ${index}: no semantics for ${names} (nearest class: ${nearest})`;
    super(why ? `${text}; ${why}` : text);
    this.name = 'UnknownSemantics';
    this.index = index; this.nearest = nearest; this.fields = fields;
  }
}
export class UnknownInput extends Error {
  constructor(key) { super(String(key)); this.key = key; }
}

// ---------------------------------------------------------------- the op slot's rules (semantics.OP_SEMANTICS)

export const OP_SEMANTICS = T.opSemantics;
const flag = (t) => (t ? 1 : 0);
const minS = (a, b) => (s32(a) <= s32(b) ? a : b);
const maxS = (a, b) => (s32(a) >= s32(b) ? a : b);
export const ringLength = (imm13) => {
  if (imm13 & 0x1200) return [null, H];
  if (imm13 & 0x100) return [imm13 & 0x1ff, I];
  return [imm13 & 0xff, V];
};
export const ringStep = (s, length) => (s < 0 ? s + length : s >= length ? s - length : s);
/** The computing ops' rules f(a, second) (semantics.OP_SEMANTICS rule); the result is taken modulo 2^32. */
const OP_RULES = {
  0x37: (a, c) => a | c,
  0x0a: (a, c) => a | (c << 16),
  0x3e: (a, c) => s32(a) >> c,
  0x3f: (a, c) => u32(a) >>> c,
  0x40: (a, c) => (c >= 32 ? 0 : a << c),
  0x09: (a, b) => b,
  0x32: (a, b) => Math.abs(s32(b)),
  0x3c: (a, b) => a & b,
  0x3a: (a, b) => a | b,
  0x34: (a, b) => a - b,
  0x35: (a, b) => a + b,
  0x33: (a, b) => -b,
  0x3d: (a, b) => ~a,
  0x2f: minS,
  0x2e: maxS,
  0x2c: (a, b) => (u32(a) >= u32(b) ? a : b),
  0x28: (a, b) => flag(u32(a) <= u32(b)),
  0x29: (a, b) => flag(u32(a) < u32(b)),
  0x2a: (a, b) => flag(s32(a) <= s32(b)),
  0x2b: (a, b) => flag(s32(a) < s32(b)),
  0x30: (a, b) => flag(u32(a) !== u32(b)),
  0x31: (a, b) => flag(u32(a) === u32(b)),
  0x41: (a, b) => s32(a) >> (b & 31),
  0x42: (a, b) => u32(a) >>> (b & 31),
  0x43: (a, b) => a << (b & 31),
  0x1e: (a, c) => a - c,
  0x1f: (a, c) => a + c,
  0x36: (a, c) => a ^ c,
  0x24: (a, c) => (s32(a) >= c ? a : c),
  0x25: (a, c) => (s32(a) <= c ? a : c),
  0x1c: (a, c) => flag(u32(a) !== u32(c)),
  0x1d: (a, c) => flag(u32(a) === u32(c)),
  0x20: (a, c) => flag(s32(a) <= c),
  0x21: (a, c) => flag(s32(a) < c),
  0x22: (a, c) => flag(u32(a) <= c),
  0x26: (a, c) => Math.max(u32(a), c),
  0x27: (a, c) => Math.min(u32(a), c),
  0x2d: (a, b) => Math.min(u32(a), u32(b)),
  0x39: (a, b) => a ^ b,
  0x3b: (a, b) => a & ~b,
  0x45: (a, b) => ringStep(u32(a) + 1, u32(b)),
  0x23: (a, c) => flag(u32(a) < c),
};
// _max / _min with c: Python's _max(a, c) compares s32(a) >= s32(c) and returns a or c; c is a sign-extended
// imm16 (|c| < 2^15), so s32(c) == c
OP_RULES[0x24] = (a, c) => (s32(a) >= s32(c) ? a : c);
OP_RULES[0x25] = (a, c) => (s32(a) <= s32(c) ? a : c);
for (const [code, sem] of Object.entries(OP_SEMANTICS)) {
  if (sem.rule && !OP_RULES[code]) throw new Error(`op ${code}: no JS rule`);
}
/** `OpValue.exact`: the rule's 32-bit result. */
export function opExact(code, ra, rb, c) {
  const rule = OP_SEMANTICS[code].rule;
  const second = rule.form === 'rb' ? rb : c;
  if (second === null || second === undefined) throw new Error(`${rule.text}: no ${rule.form} operand`);
  const v = OP_RULES[code](ra, second);
  return v === null ? null : u32(v);
}
export const LOCAL_LOADS = T.localLoads, LOCAL_LOADS_RB = T.localLoadsRb;
export const LOCAL_STORES = T.localStores, LOCAL_STORES_RB = T.localStoresRb;
export const LOADS = { ...LOCAL_LOADS, ...LOCAL_LOADS_RB };
export const STORES = { ...LOCAL_STORES, ...LOCAL_STORES_RB };

// ---------------------------------------------------------------- the X units (semantics.X_RULES)

const X_SHARED = {
  0x00: (a, b, zk, sk) => flag(u32(a) !== u32(sk)),
  0x01: (a, b, zk, sk) => flag(u32(a) === u32(sk)),
  0x02: (a, b, zk, sk) => a - zk,
  0x03: (a, b, zk, sk) => a + zk,
  0x04: (a, b, zk, sk) => flag(s32(a) <= sk),
  0x05: (a, b, zk, sk) => flag(s32(a) < sk),
  0x06: (a, b, zk, sk) => flag(u32(a) <= zk),
  0x07: (a, b, zk, sk) => flag(u32(a) < zk),
  0x08: (a, b) => flag(u32(a) <= u32(b)),
  0x09: (a, b) => flag(u32(a) < u32(b)),
  0x0a: (a, b) => flag(s32(a) <= s32(b)),
  0x0b: (a, b) => flag(s32(a) < s32(b)),
  0x0c: (a, b) => flag(u32(a) !== u32(b)),
  0x0d: (a, b) => flag(u32(a) === u32(b)),
  0x0e: (a, b) => Math.abs(s32(b)),
  0x0f: (a, b) => -b,
  0x10: (a, b) => a - b,
  0x11: (a, b) => a + b,
  0x12: (a, b, zk) => a | (zk << 16),
  0x13: (a, b, zk) => zk,
  0x14: (a, b, zk, sk) => sk,
  0x15: (a, b) => b,
};
const X_ONLY = {
  x0: {
    ...Object.fromEntries([0x16, 0x17, 0x18, 0x19, 0x22].map((h) => [h, null])),
    ...Object.fromEntries(range(0x1a, 0x1e).map((h) => [h, (a, b, zk, sk) => sk + 1])),
    ...Object.fromEntries(range(0x1e, 0x22).map((h) => [h, (a, b) => b + 1])),
    ...Object.fromEntries(range(0x23, 0x3f).map((h) => [h, () => 0])),
  },
  x1: {
    0x16: (a, b) => ~a & b,
    0x17: (a, b) => ~a & ~b,
    0x18: (a, b) => a ^ b,
    0x19: (a, b) => a | b,
    0x1a: (a, b) => a & b,
    0x1b: (a, b) => ~b,
    0x1c: null, 0x1d: null, 0x1e: null,
  },
};
export const X_RULES = {};
for (const unit of ['x0', 'x1']) {
  X_RULES[unit] = {};
  for (const [h, r] of Object.entries(T.xRules[unit])) {
    const f = h in X_ONLY[unit] ? X_ONLY[unit][h] : X_SHARED[h];
    if ((f !== null && f !== undefined) !== r.value) throw new Error(`${unit} ${h}: rule mismatch`);
    X_RULES[unit][h] = { conf: r.conf, reads: r.reads, value: f ?? null };
  }
}
function sk(unit, k) {
  const width = X_IMMEDIATES[unit].width;
  if (!(k >= 0 && k < 2 ** width)) throw new Error(`${unit}: immediate ${hx(k)} does not fit ${width} bits`);
  return k >= 2 ** (width - 1) ? k - 2 ** width : k;
}
export function xResult(unit, head, a, b, k) {
  const rule = X_RULES[unit][head];
  if (rule.value === null) return null;
  return u32(rule.value(a, b, k, sk(unit, k)));
}
export function laneAddress(head, a, b, k) {
  if (!(head in T.x0LaneMemory)) throw new Error(`KeyError ${head}`);
  const m = (v) => ((v % LANE_VECTORS) + LANE_VECTORS) % LANE_VECTORS;
  if (T.x0LaneByRegister.includes(head)) return m(a + b);
  return m(a + sk('x0', k));
}

// ---------------------------------------------------------------- the S units' lane rules (semantics.LANE_RULES)

export const s16 = (v) => { v &= 0xffff; return v & 0x8000 ? v - 0x10000 : v; };
const satS = (v) => Math.max(-0x8000, Math.min(0x7fff, v));
const satU = (v) => Math.max(0, Math.min(0xffff, v));
/** v / 2^n rounded to nearest, ties to even (Python divmod floors). */
export function roundEven(v, n) {
  const d = 2 ** n;
  let q = Math.floor(v / d);
  const r = v - q * d;
  if (2 * r > d || (2 * r === d && (q % 2 !== 0))) q += 1;
  return q;
}
const bit = (v, k) => Math.floor(v / 2 ** k) & 1; // bit k of a non-negative value of up to 32 bits
const zip = (a, b, f) => { const out = new Array(32); for (let k = 0; k < 32; k++) out[k] = f(a[k], b[k], k); return out; };
const signed = (f) => (a, b, c) => zip(a, b, (x, y) => f(s16(x), s16(y), c));
const unsigned = (f) => (a, b, c) => zip(a, b, (x, y) => f(x, y, c));
const wide = (f) => (a, b, c) => zip(a, b, (x, y) => f(s16(x) * 65536 + y, c));
const nextLane = (f, ofA) => (a, b) => {
  const out = [];
  for (let k = 0; k < 31; k++) out.push(ofA ? f(s16(a[k + 1]), s16(b[k])) : f(s16(a[k]), s16(b[k + 1])));
  out.push(null);
  return out;
};
const open = () => new Array(32).fill(null);
const lookupLanes = (a, b) => range(0, 32).map((k) => (a[k] < 16 ? b[(k & 16) + a[k]] : 0));
const blockSelect = (size) => (a, b) => {
  const out = [];
  for (let j = 0; j < 32 / size; j++) {
    const src = a[j];
    if (src < 32 / size) out.push(...b.slice(src * size, (src + 1) * size));
    else for (let i = 0; i < size; i++) out.push(0);
  }
  return out;
};
const laneNumbers = () => range(0, 32);
const insert = (b, lane, value) => { const out = [...b]; out[lane & 31] = value; return out; };
const imm14 = (c) => S_IMMEDIATES.s3.compose(c);
const laneShift = (a, b, c) => {
  const n = s16(c.get('f92_95') << 12) >> 12;
  if (n === 0) return new Array(32).fill(null);
  if (Math.abs(n) > 4) return [...b];
  if (n > 0) return [...b.slice(n), ...new Array(n).fill(null)];
  return [...new Array(-n).fill(null), ...b.slice(0, 32 + n)];
};
export const SHIFT_COUNTS = [1, 2, 3, 4, 5, 8, 11, 12, 13, 14, 15];
const countedShift = (a, b, c) => (SHIFT_COUNTS.includes(c.get('f92_95')) ? laneShift(a, b, c) : new Array(32).fill(null));
const nC = (c) => c.get('imm') & 15;
const tC = (c) => c.get('t') & 15;
const uC = (c, key) => c.get(key) & 0xffff;
const svC = (c, key) => s16(c.get(key));
const select = (other) => (a, b, c) => {
  const alt = other(a, c);
  const s = c.get('s');
  return range(0, 32).map((k) => (bit(s, k) ? b[k] : alt[k]));
};
const carryIn = (f, sgn) => (a, b, c) => {
  const r = c.get('r');
  return zip(a, b, (x, y, k) => f(sgn ? s16(x) : x, sgn ? s16(y) : y, bit(r, k)));
};
const clamp = (lo, hi) => (a, b, c) => zip(a, b, (x, y) => {
  const h = hi(s16(x), c);
  return h < 0 ? null : Math.min(Math.max(s16(y), lo(h)), h);
});
const wrappedClamp = (neg) => signed((x, y) => {
  if (y < 0) return neg(x, y);
  return (y - x) & 0x8000 ? y : x;
});
const floorCarry = (n) => (a, b, c) => {
  const r = c.get('r');
  return zip(a, b, (x, y, k) => sar(s16(x) * 65536 + y, n(c)) + bit(r, k));
};
const zero = () => 0;
const not = (h) => ~h;
const CARRY_SAT_S = carryIn((x, y, k) => satS(x + y + k), true);
const CARRY_WRAP = carryIn((x, y, k) => x + y + k, false);
const CARRY_SAT_U = carryIn((x, y, k) => satU(x + y + k), false);
const B_ = signed((x, y) => y);
const ABS_DIFF = signed((x, y) => satS(Math.abs(x - y)));
const SUB = signed((x, y) => satS(y - x));
const ADD = signed((x, y) => satS(x + y));
const NEGATIVE = signed((x, y) => -(y < 0 ? 1 : 0));
const NOT_NEGATIVE = signed((x, y) => -(y >= 0 ? 1 : 0));
const fill = (keys, v) => Object.fromEntries(keys.map((k) => [k, v]));
const NONE = null;

const LANE_VALUES = {
  s0: {
    0x00: nextLane((x, y) => satS(Math.abs(x - y)), true),
    0x01: nextLane((x, y) => satS(Math.abs(x - y)), false),
    0x02: nextLane((x, y) => satS(y - x), true),
    0x03: nextLane((x, y) => satS(y - x), false),
    0x04: nextLane((x, y) => satS(x + y), true),
    0x05: ABS_DIFF, 0x21: ABS_DIFF, 0x06: SUB, 0x28: SUB, 0x07: ADD, 0x29: ADD,
    0x08: clamp(zero, (x, c) => svC(c, 'imm')),
    0x09: clamp(zero, (x, c) => svC(c, 's')),
    0x0a: wrappedClamp(() => 0),
    0x0b: clamp(not, (x, c) => svC(c, 'imm')),
    0x0c: clamp(not, (x, c) => svC(c, 's')),
    0x0d: wrappedClamp((x, y) => ((y + x + 1) & 0x8000 ? ~x : y)),
    0x0e: signed((x, y, c) => Math.max(y, svC(c, 'imm'))),
    0x0f: signed((x, y, c) => Math.min(y, svC(c, 'imm'))),
    0x10: signed((x, y, c) => satS(y - svC(c, 'imm'))),
    0x11: signed((x, y, c) => satS(y + svC(c, 'imm'))),
    ...fill([0x12, 0x13, 0x18, 0x19, 0x24, 0x25, ...range(0x2e, 0x34)], NONE),
    0x14: signed((x, y, c) => roundEven(y - svC(c, 's'), 1)),
    0x15: signed((x, y, c) => roundEven(y + svC(c, 's'), 1)),
    0x16: signed((x, y, c) => Math.max(y, svC(c, 's'))),
    0x17: signed((x, y, c) => Math.min(y, svC(c, 's'))),
    0x1a: signed((x, y, c) => satS(y - svC(c, 's'))),
    0x1b: signed((x, y, c) => satS(y + svC(c, 's'))),
    0x1d: signed((x, y) => roundEven(x + y, 1)),
    0x1c: signed((x, y) => roundEven(y - x, 1)),
    ...fill([0x1e, 0x2a], CARRY_SAT_S),
    ...fill([0x1f, 0x2b], CARRY_WRAP),
    ...fill([0x2c, 0x2d], CARRY_SAT_U),
    0x20: signed((x, y) => x + y),
    0x22: signed((x, y) => Math.max(x, y)),
    0x23: signed((x, y) => Math.min(x, y)),
    0x26: signed((x) => satS(Math.abs(x))),
    0x27: signed((x) => -x),
    0x34: unsigned((x, y, c) => Math.max(y, uC(c, 'imm'))),
    0x35: unsigned((x, y, c) => Math.min(y, uC(c, 'imm'))),
    0x36: unsigned((x, y, c) => Math.max(y, uC(c, 's'))),
    0x37: unsigned((x, y, c) => Math.min(y, uC(c, 's'))),
    0x38: unsigned((x, y) => Math.max(x, y)),
    0x39: unsigned((x, y) => Math.min(x, y)),
    0x3a: unsigned((x, y, c) => satU(y - uC(c, 'imm'))),
    0x3b: unsigned((x, y, c) => satU(y + uC(c, 'imm'))),
    0x3c: unsigned((x, y, c) => satU(y - uC(c, 's'))),
    0x3d: unsigned((x, y, c) => satU(y + uC(c, 's'))),
    0x3e: unsigned((x, y) => satU(y - x)),
    0x3f: unsigned((x, y) => satU(x + y)),
    0x41: (a, b, c) => [...(c.get('r') ? b : a)],
    0x4d: unsigned((x, y) => y),
    0x42: unsigned((x, y, c) => c.get('imm')),
    0x43: unsigned((x, y, c) => c.get('r')),
    0x44: select((a, c) => new Array(32).fill(c.get('imm'))),
    0x45: select((a, c) => new Array(32).fill(c.get('r'))),
    0x46: select((a) => a),
    0x4b: (a, b, c) => { const s = c.get('s'); return range(0, 32).map((k) => bit(s, k)); },
    0x52: NONE,
    ...fill(range(0x60, 0x7f), (a) => [...a]),
  },
  s1: {
    0x00: signed((x, y) => ~y),
    0x01: signed((x, y) => x ^ y),
    0x02: signed((x, y) => x | y),
    0x03: signed((x, y) => x & y),
    0x04: unsigned((x, y, c) => y ^ uC(c, 'imm')),
    0x05: unsigned((x, y, c) => y | uC(c, 'imm')),
    0x06: unsigned((x, y, c) => y & uC(c, 'imm')),
    0x07: unsigned((x, y, c) => y ^ uC(c, 't')),
    0x08: unsigned((x, y, c) => y | uC(c, 't')),
    0x09: unsigned((x, y, c) => y & uC(c, 't')),
    ...fill([0x0a, 0x13], signed((x, y, c) => satS(y * 2 ** nC(c)))),
    0x0b: signed((x, y, c) => y * 2 ** nC(c)),
    0x0c: unsigned((x, y, c) => y >> nC(c)),
    0x0d: signed((x, y, c) => y >> nC(c)),
    0x0e: signed((x, y, c) => roundEven(y, nC(c))),
    0x0f: wide((v, c) => satS(sar(v, nC(c)))),
    0x10: wide((v, c) => satS(roundEven(v, nC(c)))),
    ...fill([0x11, 0x12], unsigned((x, y, c) => satU(y * 2 ** nC(c)))),
    ...fill([0x14, 0x15], wide((v, c) => roundEven(v, nC(c)))),
    ...fill(range(0x16, 0x1a), floorCarry(nC)),
    ...fill([0x1a, 0x1c], unsigned((x, y, c) => satU(y * 2 ** tC(c)))),
    ...fill([0x1b, 0x23], signed((x, y, c) => satS(y * 2 ** tC(c)))),
    ...fill([0x1d, 0x1e], wide((v, c) => roundEven(v, tC(c)))),
    ...fill(range(0x1f, 0x23), floorCarry(tC)),
    0x24: signed((x, y, c) => y * 2 ** tC(c)),
    0x25: unsigned((x, y, c) => y >> tC(c)),
    0x26: signed((x, y, c) => y >> tC(c)),
    0x27: signed((x, y, c) => roundEven(y, tC(c))),
    0x28: wide((v, c) => satS(sar(v, tC(c)))),
    0x29: wide((v, c) => satS(roundEven(v, tC(c)))),
    0x2a: signed((x, y, c) => Math.max(y, svC(c, 'imm'))),
    0x2b: signed((x, y, c) => Math.min(y, svC(c, 'imm'))),
    0x2c: signed((x, y, c) => Math.max(y, svC(c, 't'))),
    0x2d: signed((x, y, c) => Math.min(y, svC(c, 't'))),
    0x2e: signed((x, y) => Math.max(x, y)),
    0x2f: signed((x, y) => Math.min(x, y)),
    0x30: signed((x, y, c) => satS(y - svC(c, 'imm'))),
    0x31: signed((x, y, c) => satS(y + svC(c, 'imm'))),
    ...fill([0x32, 0x3d], CARRY_SAT_S),
    ...fill([0x33, 0x3e], CARRY_WRAP),
    ...fill([0x3f, 0x40], CARRY_SAT_U),
    0x34: signed((x, y) => x + y),
    0x35: signed((x, y, c) => roundEven(y + svC(c, 't'), 1)),
    0x36: signed((x, y, c) => satS(y - svC(c, 't'))),
    0x37: signed((x, y, c) => satS(y + svC(c, 't'))),
    0x38: signed((x, y) => roundEven(x + y, 1)),
    0x39: signed((x) => satS(Math.abs(x))),
    0x3a: signed((x) => -x),
    0x3b: SUB,
    0x3c: ADD,
    ...fill([...range(0x41, 0x47), 0x54], NONE),
    0x47: unsigned((x, y, c) => Math.max(y, uC(c, 'imm'))),
    0x48: unsigned((x, y, c) => Math.min(y, uC(c, 'imm'))),
    0x49: unsigned((x, y, c) => Math.max(y, uC(c, 't'))),
    0x4a: unsigned((x, y, c) => Math.min(y, uC(c, 't'))),
    0x4b: unsigned((x, y) => Math.max(x, y)),
    0x4c: unsigned((x, y) => Math.min(x, y)),
    0x4d: unsigned((x, y, c) => satU(y - uC(c, 'imm'))),
    0x4e: unsigned((x, y, c) => satU(y + uC(c, 'imm'))),
    0x4f: unsigned((x, y, c) => satU(y - uC(c, 't'))),
    0x50: unsigned((x, y, c) => satU(y + uC(c, 't'))),
    0x51: unsigned((x, y) => satU(y - x)),
    0x52: unsigned((x, y) => satU(x + y)),
    0x53: B_,
    ...fill(range(0x55, 0x60), open),
    ...fill(range(0x60, 0x7f), (a, b) => [...b]),
  },
  s2: {
    ...fill([0x00, 0x01], signed((x, y, c) => y * c.get('imm'))),
    ...fill([0x02, 0x04, 0x06], signed((x, y) => x * y)),
    ...fill([0x03, 0x05], signed((x, y, c) => y * c.get('t'))),
    0x07: (a, b, c) => [...(c.get('f88_91') & 2 ? b : a)],
    0x08: (a, b, c) => [...(c.get('t') ? b : a)],
    0x0d: B_,
    0x09: NEGATIVE,
    0x0a: laneNumbers,
    0x0b: NOT_NEGATIVE,
    0x0c: NONE,
    0x0e: NONE,
  },
  s3: {
    ...fill([...range(0, 6), 0x0e, 0x0f, 0x16, 0x17, 0x1a, 0x1d, 0x1e, 0x1f], NONE),
    ...fill(range(0x24, 0x3f), NONE),
    0x06: () => new Array(32).fill(0),
    0x07: blockSelect(8),
    0x08: blockSelect(16),
    0x09: lookupLanes,
    0x0a: (a, b) => range(0, 16).flatMap((k) => [b[k], a[k]]),
    0x0b: (a, b) => range(16, 32).flatMap((k) => [b[k], a[k]]),
    0x0c: (a, b) => [...b.filter((_, i) => i % 2 === 1), ...a.filter((_, i) => i % 2 === 1)],
    0x0d: (a, b) => [...b.filter((_, i) => i % 2 === 0), ...a.filter((_, i) => i % 2 === 0)],
    0x10: (a, b, c) => insert(b, imm14(c) & 31, c.get('value')),
    0x11: (a, b, c) => new Array(32).fill(imm14(c)),
    0x12: NEGATIVE,
    0x13: NOT_NEGATIVE,
    0x14: laneNumbers,
    0x15: (a, b, c) => insert(b, c.get('index'), c.get('value')),
    0x18: (a, b, c) => new Array(32).fill(c.get('value')),
    ...fill([0x19, 0x20, 0x21, 0x23], B_),
    0x1b: laneShift,
    ...fill([0x1c, 0x22], countedShift),
  },
};
export const LANE_RULES = {};
for (const unit of ['s0', 's1', 's2', 's3']) {
  LANE_RULES[unit] = {};
  for (const [h, r] of Object.entries(T.laneRules[unit])) {
    if (!(h in LANE_VALUES[unit])) throw new Error(`${unit} ${h}: no JS lane rule`);
    const f = LANE_VALUES[unit][h];
    if ((f !== null) !== r.value) throw new Error(`${unit} ${h}: lane rule mismatch`);
    if ((f === open) !== r.open) throw new Error(`${unit} ${h}: open mismatch`);
    LANE_RULES[unit][h] = { conf: r.conf, reads: r.reads, value: f };
  }
  if (Object.keys(LANE_VALUES[unit]).length !== Object.keys(T.laneRules[unit]).length) throw new Error(`${unit}: extra lane rules`);
}
const TIES_MET = RULES.TIES_MET;
const tiesByImm = (a, b, c) => {
  const n = nC(c);
  if (n === 0 || TIES_MET.includes(n)) return V;
  const half = 2 ** (n - 1);
  return b.some((y) => (y & (2 * half - 1)) === half) ? I : V;
};
const LANE_CAPS = { 's1:14': tiesByImm, 's1:16': tiesByImm, 's1:20': tiesByImm, 's1:21': tiesByImm };
export function laneTier(unit, head, a, b, scalars) {
  const tier = LANE_RULES[unit][head].conf;
  const cap = LANE_CAPS[`${unit}:${head}`];
  return cap ? Math.min(tier, cap(a, b, scalars)) : tier;
}
export function laneResult(unit, head, a, b, scalars) {
  const rule = LANE_RULES[unit][head];
  if (rule.value === null) return null;
  return rule.value(a, b, scalars).map((v) => (v === null ? null : v & LANE_MASK));
}
const HIGH_VALUES = {
  0x02: unsigned((x, y) => sar(x * s16(y), 16)),
  0x05: signed((x, y, c) => sar(y * svC(c, 't'), 16)),
  0x00: unsigned((x, y, c) => sar(y * (c.get('imm') & 0xffff), 16)),
  0x01: signed((x, y, c) => sar(y * svC(c, 'imm'), 16)),
  0x03: unsigned((x, y, c) => sar(y * (c.get('t') & 0xffff), 16)),
  0x04: unsigned((x, y) => sar(x * y, 16)),
  0x06: signed((x, y) => sar(x * y, 16)),
};
export const S2_HIGH_HALVES = T.s2HighHalves;
export const productHigh = (head, a, b, scalars) => HIGH_VALUES[head](a, b, scalars).map((v) => v & LANE_MASK);

// ---------------------------------------------------------------- the S units' scalar results (semantics.S_RULES)

const knownLanes = (v, name) => { if (v.some((x) => x === null)) throw new UnknownInput(name); return v; };
const bits = (tests) => { let out = 0; tests.forEach((t, k) => { if (t) out += 2 ** k; }); return out; };
const maskAB = (f) => ({ reads: 'ab', run: (a, b) => { const A = knownLanes(a, 'a'), B = knownLanes(b, 'b'); return bits(A.map((x, k) => f(x, B[k]))); } });
const maskB = (f) => ({ reads: 'b', run: (a, b, c) => bits(knownLanes(b, 'b').map((y) => f(y, c))) });
const carryMask = (cin) => ({
  reads: 'ab',
  run: (a, b, c) => {
    const r = cin ? c.get('r') : 0;
    const A = knownLanes(a, 'a'), B = knownLanes(b, 'b');
    return bits(A.map((x, k) => Math.floor((x + B[k] + bit(r, k)) / 65536)));
  },
});
const OVERFLOW_MASK = {
  reads: 'ab',
  run: (a, b, c) => {
    const A = knownLanes(a, 'a'), B = knownLanes(b, 'b');
    const r = c.get('r');
    return bits(A.map((x, k) => { const v = s16(x) + s16(B[k]) + bit(r, k); return !(v >= -0x8000 && v <= 0x7fff); }));
  },
};
const laneOf = (index, sgn) => ({
  reads: 'b',
  run: (a, b, c) => {
    const k = index(c) & 31;
    const x = b[k];
    if (x === null) throw new UnknownInput(`lane ${k}`);
    return sgn ? s16(x) : x;
  },
});
const reduce = (f, sgn) => ({ reads: 'b', run: (a, b) => { const l = knownLanes(b, 'b'); return f(sgn ? l.map(s16) : l); } });
const scalar = (key) => ({ reads: '', run: (a, b, c) => c.get(key) });
const sum = (l) => l.reduce((x, y) => x + y, 0);
const S_VALUES = {
  s0: {
    0x52: scalar('r'),
    0x24: maskAB((x, y) => x !== y), 0x25: maskAB((x, y) => x === y),
    0x32: maskAB((x, y) => x < y), 0x33: maskAB((x, y) => x >= y),
    0x2e: maskB((y, c) => y > c.get('imm')), 0x2f: maskB((y, c) => y <= c.get('imm')),
    0x30: maskB((y, c) => y > uC(c, 's')), 0x31: maskB((y, c) => y <= uC(c, 's')),
    0x12: maskB((y, c) => y !== c.get('imm')), 0x13: maskB((y, c) => y === c.get('imm')),
    0x18: maskB((y, c) => y !== uC(c, 's')), 0x19: maskB((y, c) => y === uC(c, 's')),
    0x20: carryMask(false), 0x1f: carryMask(true), 0x2c: carryMask(true),
    0x2a: OVERFLOW_MASK,
    0x22: maskAB((x, y) => s16(x) < s16(y)), 0x23: maskAB((x, y) => s16(x) >= s16(y)),
    0x16: maskB((y, c) => s16(y) > svC(c, 's')), 0x17: maskB((y, c) => s16(y) <= svC(c, 's')),
    0x0e: maskB((y, c) => s16(y) > svC(c, 'imm')), 0x0f: maskB((y, c) => s16(y) <= svC(c, 'imm')),
  },
  s1: {
    0x54: scalar('t'),
    0x34: carryMask(false), 0x33: carryMask(true), 0x3f: carryMask(true),
    0x3d: OVERFLOW_MASK,
    0x2e: maskAB((x, y) => s16(x) < s16(y)), 0x2f: maskAB((x, y) => s16(x) >= s16(y)),
    0x2c: maskB((y, c) => s16(y) > svC(c, 't')), 0x2d: maskB((y, c) => s16(y) <= svC(c, 't')),
    0x2a: maskB((y, c) => s16(y) > svC(c, 'imm')), 0x2b: maskB((y, c) => s16(y) <= svC(c, 'imm')),
    0x12: null,
    0x41: maskB((y, c) => y > uC(c, 'imm')), 0x42: maskB((y, c) => y <= uC(c, 'imm')),
    0x43: maskB((y, c) => y > uC(c, 't')), 0x44: maskB((y, c) => y <= uC(c, 't')),
    0x45: maskAB((x, y) => x < y), 0x46: maskAB((x, y) => x >= y),
  },
  s2: {
    0xc: laneOf((c) => S_IMMEDIATES.s2.compose(c) & 31, true),
    0xe: scalar('t'),
  },
  s3: {
    0x0: reduce((l) => Math.max(...l), false), 0x1: reduce((l) => Math.min(...l), false), 0x2: reduce(sum, false),
    0x3: reduce((l) => Math.max(...l), true), 0x4: reduce((l) => Math.min(...l), true), 0x5: reduce(sum, true),
    0xe: laneOf((c) => imm14(c) & 31, false), 0xf: laneOf((c) => imm14(c) & 31, true),
    0x16: laneOf((c) => c.get('index'), false), 0x17: laneOf((c) => c.get('index'), true),
    0x24: scalar('value'),
  },
};
export const S_RULES = {};
for (const unit of ['s0', 's1', 's2', 's3']) {
  S_RULES[unit] = {};
  for (const [h, r] of Object.entries(T.sRules[unit])) {
    if (!(h in S_VALUES[unit])) throw new Error(`${unit} ${h}: no JS scalar rule`);
    const v = S_VALUES[unit][h];
    if ((v !== null) !== r.value || (v && v.reads !== r.reads)) throw new Error(`${unit} ${h}: scalar rule mismatch`);
    S_RULES[unit][h] = { conf: r.conf, lag: r.lag, held: r.held, value: v };
  }
}
export function sResult(unit, head, a, b, scalars) {
  const rule = S_RULES[unit][head];
  if (rule.value === null) return null;
  return u32(rule.value.run(a, b, scalars));
}

export const LATCHED_LO = 0x60, LATCHED_HI = 0x7f;
export const isLatched = (h) => h >= 0x60 && h < 0x7f;
export const LATCH_OPERAND = { s0: 'a', s1: 'b' };
export const LANE_SHIFTS = [0x1b, 0x1c, 0x22];
export function latches(unit, head) {
  if (!(unit in LATCH_OPERAND) || isLatched(head)) return false;
  const lane = LANE_RULES[unit][head];
  return unit === 's0' || lane === undefined || lane.reads.includes('b');
}
export function uTake(head) {
  if (T.uNothing.includes(head)) return [];
  return T.uTakes[head] ?? null;
}

// ---------------------------------------------------------------- state: tri-state bytes (state.py)

export class Bytes {
  constructor(n = 0) {
    this.data = new Uint8Array(n);
    this.known = new Uint8Array(n);
    this.taint = new Uint8Array(n);
    this.src = new Int32Array(n).fill(-1);
    this.off = new Int32Array(n);
  }
  static of(data, src, taint = V, start = 0) {
    const b = new Bytes(data.length);
    b.data.set(data);
    b.known.fill(1);
    b.taint.fill(taint);
    b.src.fill(src);
    for (let i = 0; i < data.length; i++) b.off[i] = start + i;
    return b;
  }
  static unknown(n, src) { const b = new Bytes(n); b.src.fill(src); return b; }
  get length() { return this.data.length; }
  slice(a = 0, z = this.length) {
    const b = new Bytes(0);
    b.data = this.data.slice(a, z); b.known = this.known.slice(a, z); b.taint = this.taint.slice(a, z);
    b.src = this.src.slice(a, z); b.off = this.off.slice(a, z);
    return b;
  }
  concat(o) {
    const b = new Bytes(this.length + o.length);
    for (const k of ['data', 'known', 'taint', 'src', 'off']) { b[k].set(this[k]); b[k].set(o[k], this.length); }
    return b;
  }
  capped(taint) {
    const b = this.slice();
    if (taint < V) for (let i = 0; i < b.length; i++) b.taint[i] = Math.min(b.taint[i], taint);
    return b;
  }
  allKnown() { for (let i = 0; i < this.length; i++) if (!this.known[i]) return false; return true; }
  weakest() {
    let w = null;
    for (let i = 0; i < this.length; i++) if (this.known[i]) w = w === null ? this.taint[i] : Math.min(w, this.taint[i]);
    return w;
  }
}

export class Space {
  constructor(name, base, size, unwritten) {
    this.name = name; this.base = base; this.size = size;
    this.bytes = Bytes.unknown(size, unwritten);
  }
  _index(addr, n) {
    const i = addr - this.base;
    if (!(i >= 0 && i <= this.size - n)) {
      throw new RangeError(`${this.name}: [${hx(addr)}, ${hx(addr + n)}) outside the modelled [${hx(this.base)}, ${hx(this.base + this.size)})`);
    }
    return i;
  }
  read(addr, n) { const i = this._index(addr, n); return this.bytes.slice(i, i + n); }
  write(addr, b) {
    const i = this._index(addr, b.length);
    for (const k of ['data', 'known', 'taint', 'src', 'off']) this.bytes[k].set(b[k], i);
  }
  forget(src) { this.bytes = Bytes.unknown(this.size, src); }
}

export const PAGE = 0x1000;
export const dramAlias = (addr) => (addr & (DRAM_BYTES - 1)) >>> 0;

export class SparseSpace {
  constructor(name, unwritten) { this.name = name; this.unwritten = unwritten; this.pages = new Map(); this.backing = []; }
  back(base, data, src) {
    this.backing.push([base, data, src]);
    for (const page of this.pages.values()) this._fill(page, base, data, src);
  }
  _fill(page, base, data, src) {
    const lo = Math.max(base, page.base), hi = Math.min(base + data.length, page.base + PAGE);
    const own = page.bytes.src;
    let a = lo;
    while (a < hi) {
      if (own[a - page.base] !== this.unwritten) { a++; continue; }
      let b = a;
      while (b < hi && own[b - page.base] === this.unwritten) b++;
      page.write(a, Bytes.of(data.subarray(a - base, b - base), src, V, a - base));
      a = b;
    }
  }
  _page(number) {
    let page = this.pages.get(number);
    if (page) return page;
    page = new Space(`${this.name}:${hx(number)}`, number * PAGE, PAGE, this.unwritten);
    for (const [base, data, src] of this.backing) this._fill(page, base, data, src);
    this.pages.set(number, page);
    return page;
  }
  *_chunks(addr, n) {
    const end = addr + n;
    while (addr < end) {
      const number = Math.floor(addr / PAGE);
      const stop = Math.min(end, (number + 1) * PAGE);
      yield [number, addr, stop - addr];
      addr = stop;
    }
  }
  read(addr, n) {
    const out = new Bytes(n);
    let pos = 0;
    for (const [number, a, m] of this._chunks(addr, n)) {
      const part = this._page(number).read(a, m);
      for (const k of ['data', 'known', 'taint', 'src', 'off']) out[k].set(part[k], pos);
      pos += m;
    }
    return out;
  }
  write(addr, b) {
    let pos = 0;
    for (const [number, a, m] of this._chunks(addr, b.length)) {
      this._page(number).write(a, b.slice(pos, pos + m));
      pos += m;
    }
  }
}
