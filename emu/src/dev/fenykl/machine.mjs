// fenykl DSP emulator, JS port: the datapath executor (machine.py).
//
// A port of atx's fenykl/dsp/machine.py (https://github.com/atx/fenykl, master branch), MIT License,
// Copyright (c) 2026 Josef Gajdusek. Every unit reads the state from before the word and every port write
// lands at the word's end; buses carry values in the word they arrive in; a case the facts do not cover
// raises UnknownSemantics (strict) or lapses (lenient). See his module docstring for the facts behind it.
import {
  H, I, V, C, N, RULES, TABLES as T, LANE_COUNT, M32, IDLE_OP, LANE_VECTORS, LOCAL_BYTES, LOCAL_BASE,
  hx, u32, s32, lookup, op, X_IMMEDIATES, S_IMMEDIATES, OP_SEMANTICS, opExact, LOADS, STORES, LOCAL_LOADS_RB,
  LOCAL_STORES_RB, ringLength, ringStep, X_RULES, xResult, laneAddress, LANE_RULES, laneResult, laneTier,
  S2_HIGH_HALVES, productHigh, S_RULES, sResult, isLatched, LATCH_OPERAND, LANE_SHIFTS, latches, uTake,
  UnknownSemantics, UnknownInput, Bytes, range,
} from './core.mjs';

export class Sv {
  constructor(value, tier = V) { this.value = value; this.tier = tier; }
}
export class Vec {
  constructor(lanes, tier = V) { this.lanes = lanes; this.tier = tier; }
}
export class Kept {
  constructor(tier) { this.tier = tier; }
}
export const UNKNOWN = new Sv(null);
export const UNKNOWN_VEC = new Vec(new Array(LANE_COUNT).fill(null));
export const NOTHING = { nothing: true };
const unknownLanes = () => UNKNOWN_VEC.lanes;

const known = (x) => (x instanceof Sv ? x.value !== null : !x.lanes.includes(null));
export function cap(x, tier) {
  if (x === NOTHING || x.tier <= tier) return x;
  if (x instanceof Kept) return new Kept(tier);
  return x instanceof Sv ? new Sv(x.value, tier) : new Vec(x.lanes, tier);
}
function orBus(quotient, x1, head) {
  if (quotient.value === null || x1.value === null) return new Sv(null, Math.min(quotient.tier, x1.tier));
  return new Sv(u32(quotient.value | x1.value), Math.min(quotient.tier, x1.tier, head === 0x13 ? V : I));
}
function divide(a, b) {
  const tier = Math.min(a.tier, b.tier);
  if (a.value === null || b.value === null || s32(b.value) <= 0) return new Sv(null, tier);
  const n = s32(a.value), d = s32(b.value);
  const q = Math.floor(Math.abs(n) / d);
  return new Sv(u32(n < 0 ? -q : q), Math.min(tier, n < 0 ? I : V));
}
const sext = (v, bits) => ((v >> (bits - 1)) & 1 ? v - 2 ** bits : v);

export const HEAD_IDS = T.headIds;
const IDLE_OF = Object.fromEntries(Object.entries(HEAD_IDS).map(([u, id]) => [u, lookup(id).idle]));
const fidx = (id) => lookup(id).index;
const HEAD_IDX = Object.fromEntries(Object.entries(HEAD_IDS).map(([u, id]) => [u, fidx(id)]));
export const LANE_PORT_FILE = T.lanePortFile;
export const S_OPERANDS = {
  s0: ['L0', 'f37_40', 'f41_44'],
  s1: ['L1', 'f45_48', 'f49_52'],
  s2: ['L2', 'f53_56', 'f57_60'],
  s3: ['L3', 'f61_64', 'f65_68'],
};
const LANE_UNIT = T.laneUnit;
const LANE_FILES = ['L0', 'L1', 'L2', 'L3'];
const VECTOR_FILES = new Set(['U', 'O', ...LANE_FILES]);
const M_UNITS = T.mUnits;
const ALU_BUS = N.ALU_BUS, LANE_LOAD = N.LANE_LOAD;
const R = RULES;

// heads of a word: a set of (unit, head) pairs, keyed canonically
const hkey = (pairs) => pairs.map(([u, h]) => `${u}:${h}`).sort().join(',');
export class Heads {
  constructor(pairs) { this.pairs = pairs; this.key = hkey(pairs); }
  has(u, h) { return this.pairs.some(([a, b]) => a === u && b === h); }
  get size() { return this.pairs.length; }
}
const NO_HEADS = new Heads([]);
const M_LANE_ONLY = new Set(R.M_LANE_ONLY.map(([u, h]) => `${u}:${h}`));
const M_TOGETHER = new Map(R.M_TOGETHER.map(([k, v]) => [hkey(k), new Set(v.map(([a, u]) => `${a}:${u}`))]));
const M_HELD_BESIDE_OWN = new Set(R.M_HELD_BESIDE_OWN.map(([a, b]) => `${hkey(a)}|${hkey(b)}`));
const S2_NEXT = new Set(R.S2_NEXT.map(([a, b]) => `${hkey(a)}|${hkey(b)}`));
const X0_BESIDE_KEPT = new Set(R.X0_BESIDE_KEPT.map(([h, s]) => `${h}|${hkey(s)}`));
const S_OWN_OPEN = Object.fromEntries(Object.entries(R.S_OWN_OPEN).map(([u, v]) => [u, new Set(v)]));
const M_OTHER_OPEN = Object.fromEntries(Object.entries(R.M_OTHER_OPEN).map(([u, v]) => [u, new Set(v)]));
const S_NEXT_VALUES = Object.fromEntries(Object.entries(R.S_NEXT_VALUES).map(([u, v]) => [u, new Set(v)]));
const S_NEXT_NONE = Object.fromEntries(Object.entries(R.S_NEXT_NONE).map(([u, v]) => [u, new Set(v.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)))]));   // [first, last] runs
const LATCH_MEASURED = Object.fromEntries(Object.entries(T.latchMeasured).map(([u, v]) => [u, new Set(v)]));
const STORE_NOTHING = new Set(R.STORE_NOTHING);
const SELECT_MEASURED = new Set(R.SELECT_MEASURED);
const WAIT_NOTHING = new Set(R.WAIT_NOTHING);

/** The scalars a lane rule reads; reading an unknown one raises UnknownInput (`_Scalars`). */
class Scalars {
  constructor(values) { this.values = values; this.tier = V; }
  get(key) {
    const v = this.values[key];
    if (v === undefined) throw new Error(`KeyError: ${key}`);
    if (v.value === null) throw new UnknownInput(key);
    this.tier = Math.min(this.tier, v.tier);
    return v.value;
  }
}
const ownWord = (unit, head) => { const r = S_RULES[unit][head]; return r !== undefined && r.lag === 0 && !r.held; };

export class Carry {
  constructor(laneMemory = new Map(), registers = {}) { this.laneMemory = laneMemory; this.registers = registers; }
}

function preset(file, v) {
  if (VECTOR_FILES.has(file)) {
    const vec = v instanceof Vec ? v : new Vec([...v]);
    if (vec.lanes.length !== LANE_COUNT) throw new Error(`${file} takes ${LANE_COUNT} lanes, not ${vec.lanes.length}`);
    return vec;
  }
  if (v instanceof Sv) return v;
  if (typeof v !== 'number') throw new TypeError(`${file} takes an int or an Sv`);
  return new Sv(v);
}

const getMap = (m, k, mk) => { let v = m.get(k); if (v === undefined) { v = mk(); m.set(k, v); } return v; };
const getObj = (o, k, mk) => { if (!(k in o)) o[k] = mk(); return o[k]; };

export class Machine {
  constructor(boot, carry = null, stream = null, trace = false) {
    this.boot = boot;
    this.trace = trace ? new Map() : null;
    this.whyDue = new Map();
    this.stream = stream;
    this.lanesLost = false;
    this.g = new Array(32).fill(UNKNOWN);
    this.a = new Array(32).fill(UNKNOWN);
    this.b = new Array(32).fill(UNKNOWN);
    this.r = new Array(8).fill(UNKNOWN);
    this.f = { F0: new Array(16).fill(UNKNOWN), F1: new Array(16).fill(UNKNOWN), F2: new Array(16).fill(UNKNOWN), F3: new Array(16).fill(UNKNOWN) };
    this.lanes = Object.fromEntries(LANE_FILES.map((n) => [n, new Array(16).fill(UNKNOWN_VEC)]));
    this.u = new Array(16).fill(UNKNOWN_VEC);
    this.o = new Array(8).fill(UNKNOWN_VEC);
    this.memory = carry ? new Map(carry.laneMemory) : new Map();
    if (carry) for (const [name, regs] of Object.entries(carry.registers)) { const f = this.file(name); for (let i = 0; i < regs.length; i++) f[i] = regs[i]; }
    this.busDue = new Map();
    this.x1Due = new Map();
    this.loadDue = new Map();
    this.chains = {};
    this.laneDue = new Map();
    this.heldDue = new Map();
    this.reductions = [];
    this.latched = { s0: new Vec(new Array(LANE_COUNT).fill(0), V), s1: new Vec(new Array(LANE_COUNT).fill(0), V) };
    this.wordHeads = new Map();
    this.headsRun = new Map();
    this.wedgingRuns = 0;
    this.aloneRuns = new Map();
    this.alone = {};
    this.uWrite = null;
    this.cap = V;
    this.ceiling = V;
    this.openM = new Map();
    this.openNext = new Map();
    this.storeSrc = boot.source('local store', "an own program's family A store");
    this.strict = true;
    this.lapses = [];
  }

  betweenJobs() {
    if (this.stream !== null) this.stream.finish(this);
    const names = ['G', 'A', 'B', 'R', ...Object.keys(this.f), ...Object.keys(this.lanes), 'U', 'O'];
    const registers = Object.fromEntries(names.map((n) => [n, [...this.file(n)]]));
    return new Carry(this.lanesLost ? new Map() : new Map(this.memory), registers);
  }
  openEnd() {
    if (this.stream === null || !this.stream.off) return '';
    return `the stream engine went off script: ${this.stream.off}`;
  }
  loseLanes() { this.lanesLost = true; this.memory.clear(); }
  lapse(index, what, why, fields = []) {
    if (this.strict) throw new UnknownSemantics(index, what, fields, why);
    this.lapses.push(`${what}: ${why}`);
    this.limit(H);
    this.ceiling = H;
  }
  loseMemories(why) {
    this.loseLanes();
    const src = this.boot.source('lapse', why);
    this.boot.local.forget(src);
    this.boot.dram.backing.length = 0;
    for (const page of this.boot.dram.pages.values()) page.forget(src);
  }
  forgetJob(why) {
    this.loseMemories(why);
    for (const name of ['G', 'A', 'B', 'R', ...Object.keys(this.f), ...Object.keys(this.lanes), 'U', 'O']) {
      const regs = this.file(name);
      for (let i = 0; i < regs.length; i++) regs[i] = cap(regs[i], H);
    }
  }
  limit(tier) {
    this.cap = Math.min(this.cap, tier);
    if (this.stream !== null) this.stream.cap = Math.min(this.stream.cap, tier);
  }
  preset(regs) {
    for (const [file, values] of Object.entries(regs)) for (const [reg, v] of Object.entries(values)) this.file(file)[reg] = preset(file, v);
  }

  // ---------------------------------------------------------------- branching
  link(word) {
    const v = this.g[word.get('f128_132')];
    return [v.value, Math.min(v.tier, this.cap)];
  }
  decide(index, visit, word) {
    const ra = this.g[word.get('ra')];
    if (ra.value === null) return { taken: null, why: `r${word.get('ra')} unknown`, confidence: V };
    const v = ra.value;
    const taken = { 1: v === 0, 2: v !== 0, 0: s32(v) > 0 }[word.op];
    return { taken, why: `r${word.get('ra')} = ${hx(v)}`, confidence: Math.min(ra.tier, this.cap) };
  }
  rd(file, reg) { return this.file(file)[reg]; }

  // ---------------------------------------------------------------- the word
  execute(index, word, t) {
    this.ceiling = this.cap;
    if (word.control && word.op < 4 && (word.get('f120_122') & 3)) {
      throw new UnknownSemantics(index, op(word.op).name, [], 'f120_122 bits 0..1 set in a control op');
    }
    const notes = [];
    const alu = this.opSlot(index, word, t, notes);
    const bus = this.busOf(word, alu, t);
    const x0 = this.x(index, word, 'x0', t);
    const x1 = this.x(index, word, 'x1', t);
    const own = this.sUnits(index, word, t);
    let x0bus;
    if (word.get('f276') === 0) {
      if (word.vals[HEAD_IDX.s0] === R.WEDGING_S0 && word.get('f272_273') === 2) {
        this.wedgingRuns += 1;
        if (this.wedgingRuns >= R.WEDGING_S0_AT) this.lapse(index, 's0 0x4f', R.WEDGING_S0_WHY);
      }
      const m = this.m(index, word, own, t);
      const x0Head = word.vals[HEAD_IDX.x0];
      x0bus = m;
      if (m instanceof Kept && x0Head !== IDLE_OF.x0) {
        const beside = X0_BESIDE_KEPT.has(`${x0Head}|${(this.wordHeads.get(t) ?? NO_HEADS).key}`);
        x0bus = new Kept(Math.min(m.tier, beside ? V : I));
      }
    } else x0bus = x0 === null ? UNKNOWN : x0;
    const x1bus = this.x1Bus(word.vals[HEAD_IDX.x1], x1, t);
    const writes = this.ports(index, word, t, bus, x0bus, x1bus);
    for (const [key, value] of writes) {
      const [file, reg] = key.split(':');
      this.file(file)[+reg] = cap(value, this.ceiling);
    }
    for (const due of [this.busDue, this.x1Due, this.loadDue, this.laneDue, this.heldDue, this.openM, this.openNext, this.whyDue]) due.delete(t);
    return notes.join('; ');
  }

  opSlot(index, word, t, notes) {
    const code = word.op;
    if (code === IDLE_OP) return null;
    if (word.control) {
      if (code === 0) {
        const ra = this.rd('G', word.get('ra'));
        return new Sv(ra.value === null ? null : u32(ra.value - 1), ra.tier);
      }
      return null;
    }
    const sem = OP_SEMANTICS[code];
    if (sem === undefined) {
      this.lapse(index, op(code).name, 'no semantics', [[lookup('op'), code]]);
      this.boot.local.forget(this.storeSrc);
      return UNKNOWN;
    }
    const args = word.operands;
    const ra = this.rd('G', args.ra);
    const rb = args.rb !== null ? this.rd('G', args.rb) : null;
    let tier = Math.min(sem.conf, ra.tier, rb ? rb.tier : V);
    if (code in LOADS || code in STORES) { this.local(index, word, code, ra, rb, t, notes); return null; }
    if (code === 0x48 || code === 0x49) {
      const value = ra.value === null || rb.value === null ? null : u32(Math.imul(ra.value, rb.value));
      getMap(this.busDue, t + C.MULTIPLY_LAG, () => []).push([new Sv(value, tier), 'product']);
      return null;
    }
    if (code === 0x08) return this.select(word, ra, rb, sem.conf);
    if (sem.rule !== null) {
      const rule = sem.rule;
      const ins = [['a', ra], ['b', rb]].filter(([n]) => rule.reads.includes(n)).map(([, v]) => v);
      tier = Math.min(sem.conf, ...ins.map((v) => v.tier));
      if (ins.some((v) => v.value === null)) return new Sv(null, tier);
      const second = rb === null ? null : (rb.value ?? 0);
      return new Sv(opExact(code, ra.value ?? 0, second, args.imm), tier);
    }
    const c = args.imm;
    if (code === 0x0b) return new Sv(u32(c), sem.conf);
    if (ra.value === null) return new Sv(null, tier);
    if (code === 0x38) return new Sv(u32(ra.value & c), tier);
    return this.ring(index, word, code, ra, rb, c, tier);
  }

  select(word, ra, rb, tier) {
    const r = word.get('f120_122');
    const x = this.rd('R', r);
    if (!SELECT_MEASURED.has(r)) tier = Math.min(tier, I);
    if (x.value === null) {
      const same = ra.value !== null && ra.value === rb.value;
      return new Sv(same ? ra.value : null, Math.min(tier, ra.tier, rb.tier, x.tier));
    }
    const pick = x.value === 0 ? ra : rb;
    return new Sv(pick.value, Math.min(tier, x.tier, pick.tier));
  }

  ring(index, word, code, ra, rb, c, tier) {
    let step;
    if (code === 0x44) step = new Sv(1);
    else {
      const s = this.rd('R', word.get('f120_122'));
      step = new Sv(s.value === null ? null : s32(s.value), s.tier);
    }
    const [length, ltier] = code === 0x47 ? [rb.value, V] : ringLength(c);
    if (length === null && code !== 0x47) this.lapse(index, op(code).name, `ring length of imm13 ${hx(c)}: not measured`);
    if (step.value === null || length === null) return new Sv(null, tier);
    const s = ringStep(ra.value + step.value, length);
    return new Sv(u32(s), Math.min(tier, step.tier, ltier));
  }

  local(index, word, code, ra, rb, t, notes) {
    const width = code in LOADS ? LOADS[code][0] : STORES[code];
    const byRegister = code in LOCAL_LOADS_RB || code in LOCAL_STORES_RB;
    const offset = byRegister ? rb : new Sv(word.operands.imm);
    if (ra.value === null || offset.value === null) {
      if (code in STORES) this.lapse(index, op(code).name, 'a local store at an unknown address');
      this.unknownAccess(code, t);
      return;
    }
    ra = new Sv(ra.value, Math.min(ra.tier, offset.tier));
    const addr = (((ra.value + width * offset.value) % LOCAL_BYTES) + LOCAL_BYTES) % LOCAL_BYTES;
    if (addr % width) {
      this.lapse(index, op(code).name, `an unaligned local access at ${hx(addr)}`);
      this.unknownAccess(code, t);
      return;
    }
    if (code in STORES) {
      const datum = this.rd('R', word.get('f120_122'));
      const tier = Math.min(datum.tier, ra.tier, this.ceiling);
      if (datum.value === null) this.boot.local.write(LOCAL_BASE + addr, Bytes.unknown(width, this.storeSrc));
      else {
        const data = new Uint8Array(width);
        for (let i = 0; i < width; i++) data[i] = (datum.value >>> (8 * i)) & 0xff;
        this.boot.local.write(LOCAL_BASE + addr, Bytes.of(data, this.storeSrc, tier));
      }
      notes.push(`local ${hx(addr)} := R${word.get('f120_122')}`);
      return;
    }
    const b = this.boot.local.read(LOCAL_BASE + addr, width);
    const sgn = LOADS[code][1];
    let datum;
    if (b.allKnown()) {
      let v = 0;
      for (let i = width - 1; i >= 0; i--) v = v * 256 + b.data[i];
      if (sgn) v = u32(sext(v, 8 * width));
      datum = new Sv(v, Math.min(ra.tier, b.weakest()));
    } else { datum = new Sv(null, ra.tier); this.why(t + C.LOCAL_LOAD_LAG, ALU_BUS, `local ${hx(addr)} (${width} bytes) not known`); }
    getMap(this.busDue, t + C.LOCAL_LOAD_LAG, () => []).push([datum, 'load']);
  }

  unknownAccess(code, t) {
    if (code in STORES) this.boot.local.forget(this.storeSrc);
    else getMap(this.busDue, t + C.LOCAL_LOAD_LAG, () => []).push([new Sv(null), 'load']);
  }

  busOf(word, alu, t) {
    const capped = word.control && (word.op === 3 || word.op === 4);
    const parts = (this.busDue.get(t) ?? []).map(([v, kind]) => (capped && kind !== 'load' ? cap(v, I) : v));
    if (alu !== null) parts.push(alu);
    if (!parts.length) return NOTHING;
    if (parts.length === 1) return parts[0];
    const tier = Math.min(...parts.map((v) => v.tier));
    if (parts.some((v) => v.value === null)) return new Sv(null, tier);
    let value = 0;
    for (const v of parts) value |= v.value;
    return new Sv(u32(value), tier);
  }

  // ---------------------------------------------------------------- X0, X1
  x(index, word, unit, t) {
    const head = word.vals[HEAD_IDX[unit]];
    if (head === IDLE_OF[unit]) return null;
    const [aId, bId] = unit === 'x0' ? ['f100_104', 'f105_109'] : ['f110_114', 'f115_119'];
    const file = unit === 'x0' ? 'A' : 'B';
    const a = this.rd(file, word.get(aId)), b = this.rd(file, word.get(bId));
    const k = X_IMMEDIATES[unit].get(word.vals);
    if (unit === 'x1' && T.transferHeads.includes(head)) {
      const sel = word.get('f110_114');
      if (head === R.WAIT_HEAD && WAIT_NOTHING.has(sel)) { this.limit(I); return null; }
      if (sel !== C.STREAM_SELECT) {
        const why = `register a ${sel}: not measured (\`STREAM_SELECT\`)`;
        this.lapse(index, `x1 ${hx(head)}`, why, [[lookup('f110_114'), sel]]);
        this.loseMemories(why);
        return null;
      }
      if (this.stream === null) {
        const why = 'a transfer to the stream engine: no stream';
        this.lapse(index, `x1 ${hx(head)}`, why);
        this.loseMemories(why);
        return null;
      }
      this.stream.transfer(this, index, head, b, t);
      return null;
    }
    if (unit === 'x1' && head === C.DIVIDE_HEAD) {
      let quotient = divide(a, b);
      if (!this.chained('divide', t, this.x1Due, R.DIVIDE_CHAINS, true)) {
        this.x1Due = new Map([...this.x1Due].map(([k2, q]) => [k2, cap(q, I)]));
        quotient = cap(quotient, I);
      }
      this.x1Due.set(t + C.DIVIDE_LAG, quotient);
    }
    if (unit === 'x0' && head in T.x0LaneMemory) this.laneMemory(index, word, head, a, b, k, t);
    const rule = X_RULES[unit][head];
    if (rule.value === null) return null;
    const ins = [['a', a], ['b', b]].filter(([n]) => rule.reads.includes(n)).map(([, v]) => v);
    const tier = Math.min(rule.conf, ...ins.map((v) => v.tier));
    if (ins.some((v) => v.value === null)) {
      const [aId2, bId2] = unit === 'x0' ? ['f100_104', 'f105_109'] : ['f110_114', 'f115_119'], f2 = unit === 'x0' ? 'A' : 'B';
      this.why(t, `${unit.toUpperCase()}'s result`, `${unit} ${hx(head)}: ${[['a', a, aId2], ['b', b, bId2]].filter(([n, v]) => rule.reads.includes(n) && v.value === null).map(([n, , id]) => `${n} = ${f2}[${word.get(id)}]`).join(', ')} not known`);
      return new Sv(null, tier);
    }
    return new Sv(xResult(unit, head, a.value ?? 0, b.value ?? 0, k), tier);
  }

  x1Bus(head, x1, t) {
    const quotient = this.x1Due.get(t);
    if (quotient === undefined) {
      if (x1 === null && head === C.DIVIDE_HEAD) return NOTHING;
      return x1 === null ? UNKNOWN : x1;
    }
    if (x1 !== null) return orBus(quotient, x1, head);
    if (head === IDLE_OF.x1 || head === C.DIVIDE_HEAD) return quotient;
    return cap(quotient, I);
  }

  laneMemory(index, word, head, a, b, k, t) {
    const byReg = T.x0LaneByRegister.includes(head);
    const isLoad = T.x0LaneLoads.includes(head);
    let flight = V;
    if (isLoad && !this.chained('load', t, this.loadDue, R.LOAD_CHAINS, head === R.LOAD_CHAIN_HEAD)) {
      this.loadDue = new Map([...this.loadDue].map(([w, v]) => [w, cap(v, I)]));
      flight = I;
    }
    if (a.value === null || (byReg && b.value === null)) {
      if (!isLoad) {
        const why = `a lane store at an unknown address (A[${word.get('f100_104')}]${byReg ? `, A[${word.get('f105_109')}]` : ''})`;
        this.lapse(index, `x0 ${hx(head)}`, why);
        this.loseLanes();
        return;
      }
      this.loadDue.set(t + C.LANE_LOAD_LAG, UNKNOWN_VEC);
      this.why(t + C.LANE_LOAD_LAG, LANE_LOAD, `x0 ${hx(head)}: address not known`);
      return;
    }
    const addr = laneAddress(head, a.value, b.value !== null ? b.value : 0, k);
    let tier = Math.min(a.tier, byReg ? b.tier : V, T.x0LaneMemory[head], this.ceiling);
    tier = Math.min(tier, flight);
    if (this.stream !== null) tier = Math.min(tier, this.stream.laneTier(addr));
    if (this.lanesLost) {
      if (isLoad) {
        this.loadDue.set(t + C.LANE_LOAD_LAG, new Vec(unknownLanes(), H));
        this.why(t + C.LANE_LOAD_LAG, LANE_LOAD, 'the lane memory is lost');
      }
      return;
    }
    if (isLoad) {
      const v = this.memory.get(addr) ?? UNKNOWN_VEC;
      this.loadDue.set(t + C.LANE_LOAD_LAG, cap(v, tier));
      if (this.trace !== null && !known(v)) {
        const state = this.memory.has(addr) ? 'not known' : 'not written by the datapath';
        this.why(t + C.LANE_LOAD_LAG, LANE_LOAD, `memory[${hx(addr)}] ${state}`);
      }
      return;
    }
    const reg = word.get('f69_71');
    this.memory.set(addr, cap(this.rd('O', reg), tier));
    if (this.trace !== null) this.note(index, `memory[${hx(addr)}]`, `x0 ${hx(head)}'s store of O[${reg}]`, this.memory.get(addr), '');
  }

  chained(kind, t, due, chains, measured) {
    if (due.size === 0) { this.chains[kind] = [t, [], measured]; return true; }
    let [last, gaps, ok] = this.chains[kind];
    gaps = [...gaps, t - last];
    ok = ok && measured && chains.some((c) => gaps.every((g, i) => c[i] === g) && c.length >= gaps.length);
    this.chains[kind] = [t, gaps, ok];
    return ok;
  }

  // ---------------------------------------------------------------- S units
  sUnits(index, word, t) {
    const own = {};
    const ran = [];
    for (const [unit, [file, aId, bId]] of Object.entries(S_OPERANDS)) {
      const head = word.vals[HEAD_IDX[unit]];
      if (head === IDLE_OF[unit]) continue;
      const a = this.rd(file, word.get(aId)), b = this.rd(file, word.get(bId));
      const scalars = this.scalars(unit, word);
      this.laneHead(index, unit, head, a, b, scalars, word, t);
      if (unit !== 's3') this.headsRun.set(`${unit}:${head}`, (this.headsRun.get(`${unit}:${head}`) ?? 0) + 1);
      ran.push([unit, head]);
      const rule = S_RULES[unit][head];
      if (S_OWN_OPEN[unit]?.has(head)) getMap(this.openM, t, () => new Set()).add(unit);
      if ((rule === undefined || rule.lag !== 1) && !S_NEXT_NONE[unit].has(head)) getMap(this.openNext, t + 1, () => ({}))[unit] = head;
      if (rule === undefined) continue;
      const sc = new Scalars(scalars);
      const reads = rule.value ? rule.value.reads : '';
      const ins = [['a', a], ['b', b]].filter(([k]) => reads.includes(k)).map(([, v]) => v);
      const tier = Math.min(rule.conf, ...ins.map((v) => v.tier));
      let value;
      try {
        const r = sResult(unit, head, a.lanes, b.lanes, sc);
        value = new Sv(r, Math.min(tier, sc.tier));
      } catch (e) {
        if (!(e instanceof UnknownInput)) throw e;
        value = new Sv(null, tier);
      }
      if (rule.held) this.reductions.push([t + rule.lag, value]);
      else if (rule.lag === 0) own[unit] = value;
      else getMap(this.heldDue, t + rule.lag, () => ({}))[unit] = value;
    }
    if (ran.length) {
      const last = [...this.wordHeads].slice(-1);
      this.wordHeads = new Map([...last, [t, new Heads(ran)]]);
    }
    return own;
  }

  scalars(unit, word) {
    const n = {};
    for (const k of ['f31_34', 'f53_56', 'f65_68', 'f76_79', 'f80_83', 'f84_87', 'f88_91', 'f92_95', 'f96_99']) n[k] = word.get(k);
    let imm;
    if (unit !== 's3') {
      const layout = S_IMMEDIATES[unit];
      imm = new Sv(layout.get(word.vals), layout.conf);
    }
    if (unit === 's0') return { s: this.rd('F0', word.get('f72_75')), r: this.rd('F0', n.f76_79), imm };
    if (unit === 's1') return { t: this.rd('F1', n.f84_87), r: this.rd('F1', n.f80_83), imm };
    if (unit === 's2') return { t: this.rd('F2', n.f88_91), imm, f53_56: new Sv(n.f53_56), f88_91: new Sv(n.f88_91) };
    return {
      f31_34: new Sv(n.f31_34), f65_68: new Sv(n.f65_68), f92_95: new Sv(n.f92_95), f96_99: new Sv(n.f96_99),
      index: this.rd('F3', n.f92_95), value: this.rd('F3', n.f96_99),
    };
  }

  laneHead(index, unit, head, a, b, scalars, word, t) {
    if (unit in LATCH_OPERAND && isLatched(head)) { a = b = this.latched[unit]; } else if (latches(unit, head)) this.latch(unit, head, LATCH_OPERAND[unit] === 'a' ? a : b);
    const rule = LANE_RULES[unit][head];
    const zeros = this.aloneZeros(unit, head, word, t);
    if (rule === undefined) {
      for (const when of [t, t + 1]) {
        if (!(head in S_RULES[unit])) getMap(this.openM, when, () => new Set()).add(unit);
        if (zeros) continue;
        const unk = new Vec(unknownLanes(), H);
        getObj(getMap(this.laneDue, when, () => ({})), unit, () => []).push([unk, unk]);
        this.why(when, unit, `${unit} ${hx(head)} has no lane rule`);
      }
      if (unit === 's3' && word.get('f232_233') === 1) this.uWrite = [word.get('f141_144'), new Vec(unknownLanes(), H)];
      return;
    }
    if (rule.value === null) {
      if (unit === 's3' && word.get('f232_233') === 1) this.uPort(index, head, b, word);
      return;
    }
    if (zeros) return;
    const sc = new Scalars(scalars);
    const ins = [['a', a], ['b', b]].filter(([n]) => rule.reads.includes(n)).map(([, v]) => v);
    let high = null, why = '', low;
    if (ins.some((v) => v.lanes.includes(null))) {
      low = UNKNOWN_VEC;
      if (this.trace !== null) why = this.unknownOperands(unit, head, word, a, b, rule.reads);
    } else {
      const al = a.lanes.map((x) => x ?? 0), bl = b.lanes.map((x) => x ?? 0);
      try {
        let lanes = laneResult(unit, head, al, bl, sc);
        let tier = Math.min(laneTier(unit, head, al, bl, sc), ...ins.map((v) => v.tier));
        if (unit === 's3' && LANE_SHIFTS.includes(head)) [lanes, tier] = this.shiftIn(lanes, scalars, tier);
        low = new Vec(lanes, Math.min(tier, sc.tier));
        if (unit === 's2' && head in S2_HIGH_HALVES) {
          const hi = productHigh(head, al, bl, sc);
          const htier = Math.min(tier, S2_HIGH_HALVES[head], sc.tier);
          high = new Vec(hi, htier);
        }
        if (this.trace !== null && lanes.includes(null)) why = `${unit} ${hx(head)}: lanes not predicted`;
      } catch (e) {
        if (!(e instanceof UnknownInput)) throw e;
        low = UNKNOWN_VEC;
        why = `${unit} ${hx(head)}: scalar ${e.key} not known`;
      }
    }
    const lag = T.laneLag[unit][head];
    const landings = lag === undefined ? [[t, H], [t + 1, H]] : [[t + lag[0], lag[1]]];
    for (const [when, ltier] of landings) {
      const entry = [cap(low, ltier), high === null ? null : cap(high, ltier)];
      getObj(getMap(this.laneDue, when, () => ({})), unit, () => []).push(entry);
      if (why) this.why(when, unit, why);
    }
    if (unit === 's3' && word.get('f232_233') === 1) this.uPort(index, head, b, word);
  }

  aloneZeros(unit, head, word, t) {
    const spec = R.ALONE_ZEROS[unit];
    const [heads, lag, read] = spec ?? [[], 0, 0];
    const key = `${unit}:${head}`;
    const runs = this.headsRun.get(key) ?? 0;
    const others = [...this.headsRun.keys()].some((k) => k !== key);
    if (
      !heads.includes(head) || others || runs > 1 || (this.aloneRuns.get(key) ?? 0) !== runs
      || (unit in this.alone && t - this.alone[unit][0] <= 1)
      || Object.entries(R.ALONE_SELECTS[unit]).some(([f, v]) => word.get(f) !== v)
      || Object.keys(S_OPERANDS).some((u) => u !== unit && word.vals[HEAD_IDX[u]] !== IDLE_OF[u])
    ) return false;
    this.aloneRuns.set(key, runs + 1);
    const [enable, v] = R.ALONE_PORTS[unit];
    this.alone[unit] = [t, head, lag, runs === read, word.get(enable) === v];
    return true;
  }

  aloneRead(unit, t, port) {
    if (!(unit in this.alone) || !(t - this.alone[unit][0] >= 0 && t - this.alone[unit][0] <= 1)) return null;
    const [start, head, lag, zerosRead, portFirst] = this.alone[unit];
    const due = this.laneDue.get(t)?.[unit];
    const ap = R.ALONE_PORTS[unit];
    if ((due && due.length) || port === null || port[0] !== ap[0] || port[1] !== ap[1] || (t > start && portFirst)) {
      this.why(t, unit, `${unit} ${hx(head)}: read in a form not run`);
      return new Vec(unknownLanes(), H);
    }
    if (t - start !== lag) return new Kept(zerosRead ? I : V);
    this.why(t, unit, `${unit} ${hx(head)}: lanes 16..31 not read`);
    const lanes = range(0, LANE_COUNT).map((k) => (R.ALONE_ZERO_LANES.includes(k) ? 0 : null));
    return new Vec(lanes, zerosRead ? V : I);
  }

  unknownOperands(unit, head, word, a, b, reads) {
    const [file, aId, bId] = S_OPERANDS[unit];
    if (unit in LATCH_OPERAND && isLatched(head)) return `${unit} ${hx(head)}: the latched operand not known`;
    const names = { a: `${file}[${word.get(aId)}]`, b: `${file}[${word.get(bId)}]` };
    const bad = [['a', a], ['b', b]].filter(([k, v]) => reads.includes(k) && v.lanes.includes(null)).map(([k]) => `${k} = ${names[k]}`);
    return `${unit} ${hx(head)}: operand ${bad.join(', ')} not known`;
  }
  why(t, source, reason) {
    if (this.trace === null) return;
    const m = getMap(this.whyDue, t, () => ({}));
    if (!(source in m)) m[source] = reason;
  }
  note(index, dest, source, value, reason) {
    if (this.trace === null || this.trace.has(dest) || value === NOTHING || value instanceof Kept || known(value)) return;
    this.trace.set(dest, { index, source, reason });
  }

  shiftIn(lanes, scalars, tier) {
    const n = sext(scalars.f92_95.value, 4);
    if (!(Math.abs(n) >= 1 && Math.abs(n) <= 4) || lanes.every((x) => x === null)) return [lanes, tier];
    const u = this.rd('U', scalars.f31_34.value);
    const out = [...lanes];
    if (n > 0) for (let i = 0; i < n; i++) out[LANE_COUNT - n + i] = u.lanes[i];
    else for (let i = 0; i < -n; i++) out[i] = u.lanes[4 + n + i];
    return [out, Math.min(tier, u.tier)];
  }

  latch(unit, head, operand) {
    if (!(head in LANE_RULES[unit]) && !(head in S_RULES[unit])) { this.latched[unit] = new Vec(unknownLanes(), H); return; }
    const tier = LATCH_MEASURED[unit].has(head) ? V : I;
    this.latched[unit] = new Vec(operand.lanes, Math.min(operand.tier, tier));
  }

  uPort(index, head, b, word) {
    const reg = word.get('f141_144');
    const take = uTake(head);
    if (take === null) { this.uWrite = [reg, new Vec(unknownLanes(), H)]; return; }
    if (!take.length) { this.uWrite = null; return; }
    const lanes = [...take.map((k) => b.lanes[k]), ...new Array(LANE_COUNT - 4).fill(null)];
    this.uWrite = [reg, new Vec(lanes, b.tier)];
  }

  // ---------------------------------------------------------------- M
  m(index, word, own, t) {
    const sel = M_UNITS[word.get('f274_275')];
    const pair = [this.wordHeads.get(t - 1) ?? NO_HEADS, this.wordHeads.get(t) ?? NO_HEADS];
    const held = { ...(this.heldDue.get(t) ?? {}) };
    let fresh = null;
    for (let i = this.reductions.length - 1; i >= 0; i--) if (this.reductions[i][0] === t) { fresh = this.reductions[i][1]; break; }
    if (fresh !== null) held.s3 = fresh;
    const others = Object.keys(held).some((u) => u !== sel && u !== 's3') && !(!pair[1].size && this.together(sel, t));
    const tier = others && !(sel === 's3' && fresh !== null) ? I : V;
    if (this.openM.get(t)?.has(sel)) return new Sv(null, H);
    const nextOpen = this.nextOpen(sel, t, own, pair);
    if (nextOpen !== null) return nextOpen;
    const h = held[sel];
    const ownUnits = Object.keys(own);
    if (!ownUnits.length) {
      if (h !== undefined) return cap(h, tier);
      return new Kept(this.quiet(sel, t) ? V : I);
    }
    if (ownUnits.length > 1 && !(sel in own) && !this.quiet(sel, t)) {
      this.lapse(index, 'm', `own-word results of [${ownUnits.sort().map((u) => `'${u}'`).join(', ')}], M under ${sel}`);
      return UNKNOWN;
    }
    if (!(sel in own)) {
      if (h === undefined) return new Kept(this.quiet(sel, t) ? V : I);
      return cap(h, M_HELD_BESIDE_OWN.has(`${pair[0].key}|${pair[1].key}`) ? tier : I);
    }
    const v = own[sel];
    if (sel === 's3') {
      if (fresh === null) return cap(v, tier);
      const t2 = Math.min(v.tier, fresh.tier);
      if (v.value === null || fresh.value === null) return new Sv(null, t2);
      return new Sv(u32(v.value | fresh.value), t2);
    }
    if (h !== undefined) return new Sv(null, H);
    return cap(v, tier);
  }

  nextOpen(sel, t, own, pair) {
    const head = this.openNext.get(t)?.[sel];
    if (head === undefined) return null;
    const [before, now] = pair;
    if (sel === 's2' && S2_NEXT.has(`${before.key}|${now.key}`)) return null;
    if (!now.size && M_TOGETHER.has(before.key) && before.pairs.every(([u, h]) => M_LANE_ONLY.has(`${u}:${h}`))) return null;
    if (sel === 's3' && sel in own && ownWord('s3', head)) return null;
    return new Sv(null, S_NEXT_VALUES[sel]?.has(head) ? I : H);
  }
  lastHeads() {
    const last = [...this.wordHeads].slice(-1)[0];
    return last ?? [null, NO_HEADS];
  }
  quiet(sel, t) {
    const [last, heads] = this.lastHeads();
    if (last === null) return false;
    if (t - last >= 2) return true;
    if (new Set(heads.pairs.map(([u]) => u)).size > 1) return this.together(sel, t);
    return !heads.pairs.some(([u, h]) => u !== sel && M_OTHER_OPEN[u]?.has(h));
  }
  together(sel, t) {
    const [last, heads] = this.lastHeads();
    if (last === null) return false;
    return M_TOGETHER.get(heads.key)?.has(`${t - last}:${sel}`) ?? false;
  }

  // ---------------------------------------------------------------- ports
  ports(index, word, t, bus, x0bus, x1) {
    const writes = new Map();
    const kept = new Map();
    const sources = new Map();
    const put = (file, reg, value, source) => {
      const key = `${file}:${reg}`;
      if (this.trace !== null) {
        const unit = LANE_UNIT[source] ?? source;
        const due = this.whyDue.get(t) ?? {};
        const why = due[unit] ?? (unit === "X0's result" && word.get('f276') === 0 ? `M under ${M_UNITS[word.get('f274_275')]}: ${due[M_UNITS[word.get('f274_275')]] ?? Object.values(due).join('; ')}` : '');
        this.note(index, `${file}[${reg}]`, source, value, why);
      }
      if (sources.has(key)) { second(key, value, source); return; }
      sources.set(key, source);
      if (value instanceof Kept) kept.set(key, value.tier);
      else if (value !== NOTHING) writes.set(key, value);
    };
    const second = (key, value, source) => {
      const [file, reg] = key.split(':');
      if (!LANE_FILES.includes(file)) {
        this.lapse(index, 'ports', `two ports write ${file}[${reg}]`);
        writes.set(key, VECTOR_FILES.has(file) ? UNKNOWN_VEC : UNKNOWN);
        return;
      }
      const heads = this.wordHeads.get(t) ?? NO_HEADS, due = this.laneDue.get(t) ?? {};
      const carries = value !== NOTHING && !(value instanceof Kept);
      if (writes.has(key) && carries && sources.get(key) === N.S0_RESULT && source === N.S3_RESULT
        && R.FIRST_PORT_WINS.every(([u, h]) => (due[u]?.length ?? 0) === 1 && heads.has(u, h))) return;
      if (!writes.has(key) && carries) writes.set(key, value);
      if (writes.has(key)) writes.set(key, cap(writes.get(key), I));
      if (value instanceof Kept) kept.set(key, Math.min(kept.get(key) ?? V, value.tier));
      if (kept.has(key)) kept.set(key, Math.min(kept.get(key), I));
    };
    const scalar = { "X0's result": x0bus, "X1's result": x1, [ALU_BUS]: bus };
    for (const [enable, regId] of Object.entries(T.prEnables)) {
      const v = word.get(enable);
      if (v === lookup(enable).idle) continue;
      const src = T.prSources[enable][v];
      if (src === undefined) throw new Error(`KeyError ${enable} ${v}`);
      if (src !== null) put(T.prFiles[enable], word.get(regId), scalar[src], src);
    }
    for (const [enable, file] of Object.entries(T.pbFiles)) {
      const v = word.get(enable);
      if (v === lookup(enable).idle) continue;
      const src = T.pbSources[enable][v];
      if (src === undefined) throw new Error(`KeyError ${enable} ${v}`);
      if (src !== null) put(file, word.get(T.ports[enable]), scalar[src], src);
    }
    for (const [enable, file] of Object.entries(LANE_PORT_FILE)) {
      const v = word.get(enable);
      if (v === lookup(enable).idle) continue;
      const src = T.laneSources[enable][v];
      if (src === undefined) continue;
      const value = cap(this.laneSource(src[0], t, [enable, v]), src[1]);
      put(file, word.get(T.ports[enable]), value, src[0]);
    }
    const v = word.get('f252_254');
    if (STORE_NOTHING.has(v)) kept.set(`O:${word.get('f179_181')}`, V);
    else if (v !== lookup('f252_254').idle) {
      const [text, tier] = T.storeSources[v];
      put('O', word.get('f179_181'), cap(this.laneSource(text, t), tier), text);
    }
    if (word.get('f232_233') === 1 && this.uWrite !== null) put('U', this.uWrite[0], this.uWrite[1], "S3's U port");
    this.uWrite = null;
    for (const [key, tier] of kept) {
      if (!writes.has(key)) {
        const [file, reg] = key.split(':');
        writes.set(key, cap(this.file(file)[+reg], tier));
      }
    }
    return writes;
  }

  laneSource(text, t, port = null) {
    if (text === LANE_LOAD) return this.loadDue.get(t) ?? NOTHING;
    const unit = LANE_UNIT[text];
    const alone = this.aloneRead(unit, t, port);
    if (alone !== null) return alone;
    const due = this.laneDue.get(t)?.[unit] ?? [];
    if (!due.length) return NOTHING;
    if (text === N.S2_HIGH) {
      const now = (this.wordHeads.get(t) ?? NO_HEADS).pairs.filter(([u]) => u === 's2').map(([, h]) => h);
      const lag0 = now.length ? T.laneLag.s2[now[0]] : undefined;
      const timed = now.length > 0 && lag0 !== undefined && lag0[0] === 0 && lag0[1] === V;
      if (due.length === 2 && due[0][1] !== null && due[1][1] === null && timed) return cap(due[0][1], I);
      if (due.length > 1) {
        this.why(t, 's2', 'two S2 high halves in one word');
        return new Vec(unknownLanes(), H);
      }
      return due[0][1] === null ? UNKNOWN_VEC : due[0][1];
    }
    let low = due[0][0];
    for (const [other] of due.slice(1)) {
      const lanes = low.lanes.map((x, i) => { const y = other.lanes[i]; return x === null || y === null ? null : x | y; });
      low = new Vec(lanes, Math.min(low.tier, other.tier));
    }
    return low;
  }

  file(name) {
    switch (name) {
      case 'G': return this.g;
      case 'A': return this.a;
      case 'B': return this.b;
      case 'R': return this.r;
      case 'U': return this.u;
      case 'O': return this.o;
      default: return this.f[name] ?? this.lanes[name];
    }
  }
}
