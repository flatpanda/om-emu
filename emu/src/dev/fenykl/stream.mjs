// fenykl DSP emulator, JS port: the stream engine (stream.py).
//
// A port of atx's fenykl/dsp/stream.py (https://github.com/atx/fenykl, master branch), MIT License,
// Copyright (c) 2026 Josef Gajdusek. The values X1 0x1c hands form groups (register keys, blocks, commands);
// loads and stores move data between DRAM and the lane or local memory, each only in the shapes measured on
// the camera; anything else takes the engine off script. See his module docstring for the facts.
import {
  H, I, V, C, TABLES as T, LANE_COUNT, LANE_VECTORS, VECTOR_BYTES, LOCAL_BYTES, LOCAL_BASE, DRAM_BYTES,
  hx, Bytes, dramAlias, range,
} from './core.mjs';
import { Sv, Vec, UNKNOWN_VEC } from './machine.mjs';

const S = T.stream;
const BLOCK = C.STREAM_BLOCK, CHANNEL_SHIFT = C.STREAM_CHANNEL_SHIFT, CHANNELS = C.STREAM_CHANNELS;
export const LANE_MEMORY = C.STREAM_LANE_MEMORY, LOCAL_MEMORY = C.STREAM_LOCAL_MEMORY;
export const LOAD = C.STREAM_LOAD, STORE = C.STREAM_STORE, NOTHING_MOVES = C.STREAM_NOTHING_MOVES;
const REGISTERS = 8, FILL = 8;
const REGISTER_KEY = 0x38e1, BLOCK_KEY = 0xe0, COMMAND_KEY = 0xff, SINGLE = 0x01;
const REGISTER_KEY_BIT8 = 0x100, BLOCK_KEY_BIT9 = 0x200, BLOCK_KEY_BIT10 = 0x400;
const ODD_KEY_BITS = { [REGISTER_KEY]: [REGISTER_KEY_BIT8], [BLOCK_KEY]: [BLOCK_KEY_BIT9, BLOCK_KEY_BIT10], [COMMAND_KEY]: [] };
const WRAPPED = 'wrapped';
const KIND_AS = S.KIND_AS;
const kindAs = (k) => (k in KIND_AS ? KIND_AS[k] : k);
const DEPTH = S.DEPTH, MOST_BYTES = S.MOST_BYTES;
const LOAD_FORMATS = S.LOAD_FORMATS, STORE_FORMATS = S.STORE_FORMATS, LOCAL_WIDTHS = S.LOCAL_WIDTHS;
const LOCAL_LOADS = new Map(S.LOCAL_LOADS.map(([[a, b], t]) => [`${a},${b}`, t]));
const LOCAL_STORES = new Map(S.LOCAL_STORES.map(([[a, b], t]) => [`${a},${b}`, t]));
const LOCAL_FILL_TO = S.LOCAL_FILL_TO;
const ceilDiv = (a, b) => -Math.floor(-a / b);
const mod = (a, m) => ((a % m) + m) % m;
const vals = (regs) => regs.map((r) => (r === null ? null : r.value));
const eqTuple = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** A command shape run on the camera (`Ran`). */
function matches(ran, kind, regs, at) {
  if (!(ran.kind === null ? [LOAD, STORE] : [ran.kind]).includes(kind)) return false;
  return (ran.at === null || at === ran.at) && fits(regs, ran.regs);
}
const fits = (values, shape) => values.every((v, i) => shape[i] === null || v === shape[i]);

class Off extends Error {}
const knownOf = (v, what) => { if (v === null || v === undefined || v.value === null) throw new Off(`${what} unknown`); return v.value; };

class Command {
  constructor(channel, handed, regs, frm, to, tier, where, index) {
    Object.assign(this, { channel, handed, regs, frm, to, tier, where, index });
    this.wrapTier = I;
  }
  get kind() { return kindAs(this.handed); }
  get plain() { return this.handed === LOAD || this.handed === STORE; }
  get values() { return vals(this.regs); }
  get at() { return (this.kind === STORE ? this.frm : this.to).value; }
}
const ran = (cmd, ...rans) => rans.some((r) => matches(r, cmd.handed, cmd.values, cmd.at));
const found = (cmd, table, dflt = null) => { for (const [r, x] of table) if (ran(cmd, r)) return x; return dflt; };
function form(v) {
  if ((v & (BLOCK | SINGLE)) === (BLOCK | SINGLE)) return REGISTER_KEY;
  return v & BLOCK ? BLOCK_KEY : COMMAND_KEY;
}
const nothing = () => {};
const weaker = (v, tier) => (v.tier <= tier ? v : new Sv(v.value, tier));

class Dram {
  constructor(queue = 0) { this.reads = []; this.writes = []; this.cap = V; this.queue = queue; }
}
const QUEUE_SHAPES = S.QUEUE_SHAPES;
const queueOf = (cmd) => { for (const s of QUEUE_SHAPES) if (ran(cmd, s)) return s.regs[3]; return 0; };
const holds = (m, held, at) => held.has(at) && m.memory.get(at) === held.get(at);
const lastRow = (xs, ys) => xs.length === 1 && ys.length === 1 && ys[0][0] === xs[0][0] + xs[0][1] - 32 && ys[0][1] === 32;
const floored = (cmd, rows) => (rows.every(([, off]) => off % 4 === 0) ? V : ran(cmd, ...S.LOCAL_FLOORED) ? V : I);
const overlap = (xs, ys) => xs.some(([a, n]) => ys.some(([b, m]) => a < b + m && b < a + n));
const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
function storeReach(r) {
  const lines = knownOf(r[6], 'r6'), rows = knownOf(r[7], 'r7');
  const pitch = rows > 1 ? mod(knownOf(r[4], 'r4'), DRAM_BYTES) : 0;
  const distinct = Math.min(rows, DRAM_BYTES / gcd(pitch, DRAM_BYTES));
  if (16 * lines * distinct > DRAM_BYTES) throw new Off(`${distinct} rows of ${hx(16 * lines)} bytes: more than all of DRAM`);
  return [lines, range(rows - distinct, rows)];
}
function writeDram(m, dram, data) {
  const at = dramAlias(dram);
  const head = DRAM_BYTES - at;
  if (data.length <= head) { m.boot.dram.write(at, data); return; }
  m.boot.dram.write(at, data.slice(0, head));
  m.boot.dram.write(0, data.slice(head));
}
function readDram(m, dram, n) {
  const at = dramAlias(dram);
  const head = DRAM_BYTES - at;
  if (n <= head) return m.boot.dram.read(at, n);
  return m.boot.dram.read(at, head).concat(m.boot.dram.read(0, n - head));
}
const side = (memory) => (memory === LANE_MEMORY ? 'lane-memory' : 'local');

/** The elements of `lines` 16-byte DRAM lines at `bits` each, least significant first: [value|null, tier]. */
function unpack(data, bits, lines) {
  const per = Math.floor(128 / bits), out = [];
  const big = bits > 16;
  for (let line = 0; line < lines; line++) {
    const base = 16 * line;
    for (let j = 0; j < per; j++) {
      const lo = Math.floor((j * bits) / 8), hi = Math.floor(((j + 1) * bits - 1) / 8);
      let ok = true, tier = 2;
      for (let b = lo; b <= hi; b++) { if (!data.known[base + b]) { ok = false; break; } tier = Math.min(tier, data.taint[base + b]); }
      if (!ok) { out.push([null, V]); continue; }
      // the element's bits from the bytes lo..hi
      let acc = 0;
      for (let b = hi; b >= lo; b--) acc = acc * 256 + data.data[base + b];
      const shift = j * bits - 8 * lo;
      const v = big ? Math.floor(acc / 2 ** shift) % 2 ** bits : Math.floor(acc / 2 ** shift) & (2 ** bits - 1);
      out.push([v, tier]);
    }
  }
  return out;
}
const sameBytes = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a.data[i] !== b.data[i] || a.known[i] !== b.known[i] || a.src[i] !== b.src[i]) return false;
  return true;
};
function laneSource(m, off, n) {
  const base = Math.floor(off / VECTOR_BYTES);
  return range(0, ceilDiv(n, LANE_COUNT)).map((v) => m.memory.get(mod(base + v, LANE_VECTORS)) ?? null);
}
function localElements(data, nb) {
  return (i) => {
    const b = data.slice(nb * i, nb * i + nb);
    if (!b.allKnown()) return [null, V];
    let v = 0;
    for (let k = nb - 1; k >= 0; k--) v = v * 256 + b.data[k];
    return [v, b.weakest()];
  };
}
function laneElements(m, off, fmt) {
  const base = Math.floor(off / VECTOR_BYTES);
  return (i) => {
    const at = base + Math.floor(i / LANE_COUNT);
    const v = m.memory.get(mod(at, LANE_VECTORS)) ?? UNKNOWN_VEC;
    let x = v.lanes[i % LANE_COUNT];
    if (fmt === 0x44 && x !== null && x > 0xff) x = null;
    return [x, Math.min(v.tier, at >= LANE_VECTORS ? I : V)];
  };
}
/** n store bytes of the elements at `bits` each, 128 // bits per 16-byte line (`_pack`). */
function pack(src, bits, n, element, tier, width = 16) {
  const out = Bytes.unknown(n, src);
  const per = bits ? Math.floor(128 / bits) : 0;
  const mask = 2 ** Math.min(bits, width) - 1;
  for (let line = 0; line < Math.floor(n / 16); line++) {
    const elements = range(0, per).map((k) => element(line * per + k));
    // the line's 128 bits as 16 bytes
    const data = new Uint8Array(16);
    elements.forEach(([value], k) => {
      if (value === null) return;
      let v = value % (mask + 1); // value & mask for non-negative values
      if (v < 0) v += mask + 1;
      let pos = k * bits;
      for (let left = Math.min(bits, 64); left > 0 && v > 0;) {
        const byte = pos >> 3, off = pos & 7, take = Math.min(8 - off, left);
        data[byte] |= (v & (2 ** take - 1)) << off;
        v = Math.floor(v / 2 ** take);
        pos += take; left -= take;
      }
    });
    for (let b = 0; b < 16; b++) {
      const ins = bits ? elements.slice(Math.floor((8 * b) / bits), Math.floor((8 * b + 7) / bits) + 1) : [];
      const i = 16 * line + b;
      out.data[i] = data[b];
      if (ins.every(([value]) => value !== null)) {
        out.known[i] = 1;
        out.taint[i] = Math.min(tier, ...ins.map(([, t]) => t));
      }
    }
  }
  return out;
}

export class Engine {
  constructor() {
    this.count = 0;
    this.regs = range(0, CHANNELS).map(() => new Array(REGISTERS).fill(null));
    this.key = null;
    this.group = [];
    this.need = 0;
    this.outstanding = [];
    this.spans = [];
    this.drams = [];
    this.held = [];
    this.commands = 0;
    this.dropped = new Set();
    this.off = '';
    this.lost = false;
    this.cap = V;
    this.stored = [];
    this.events = [];
    this.unwritten = [];
  }

  transfer(m, index, head, value, t) {
    const k = this.count;
    this.count += 1;
    const where = `transfer ${k} (word ${index})`;
    if (this.lost && head !== 0x1d) {
      const why = `${where}: a value after the grammar was lost`;
      m.lapse(index, 'stream', why);
      m.loseMemories(why);
    }
    if (this.lost) return;
    if (head === 0x1d) { this.wait(m, index, where); this.events.push({ t, kind: null, regs: [], at: null }); }
    else if (this.key === null) this.keyOf(m, value, where);
    else {
      this.group.push(value);
      if (this.group.length === this.need) this.groupOf(m, where, index, t);
    }
  }

  laneTier(vector = null) {
    if (!this.outstanding.length) return this.cap;
    if (vector === null || this.spans.some((s) => s === null || s[0].has(vector))) return H;
    return Math.min(this.cap, ...this.spans.map((s) => s[1]));
  }
  pop(m, capTier) {
    this.spans.shift();
    const done = this.outstanding.shift();
    done(m, Math.min(capTier, this.drams.shift().cap));
  }
  span(cmd) {
    const r = cmd.regs;
    if (r[0].value !== LANE_MEMORY) return ran(cmd, S.LOCAL_LOAD_BESIDE) ? [new Set(), V] : null;
    if (cmd.kind === FILL) {
      const base = Math.floor(cmd.to.value / VECTOR_BYTES);
      return [new Set(range(0, r[3].value).map((v) => mod(base + v, LANE_VECTORS))), I];
    }
    let ks = null, per;
    if (cmd.kind === STORE) {
      ks = storeReach(r)[1];
      if (ks.length < r[7].value) return null;
      const [bits] = STORE_FORMATS[r[5].value];
      per = ceilDiv((bits ? Math.floor(128 / bits) : 0) * r[6].value, LANE_COUNT);
    } else per = r[3].value || ceilDiv(r[5].value * r[6].value, r[2].value);
    const [rows] = this.rows(cmd, LANE_MEMORY, ks);
    const starts = rows.map(([, off]) => Math.floor(off / VECTOR_BYTES));
    const vectors = new Set();
    for (const s of starts) for (let v = 0; v < Math.min(per, LANE_VECTORS); v++) vectors.add(mod(s + v, LANE_VECTORS));
    const last = per ? Math.max(0, ...starts.map((s) => s + per - 1)) : 0;
    if (last >= LANE_VECTORS) return [vectors, I];
    return [vectors, ran(cmd, ...S.LANE_BESIDE) ? V : I];
  }
  finish(m) { while (this.outstanding.length) this.pop(m, Math.min(this.cap, I)); }

  // ---------------------------------------------------------------- the grammar
  keyOf(m, key, where) {
    const v = key.value;
    if (v === null) { this.goOff(m, `${where} hands an unknown key`, true); return; }
    const allowed = form(v);
    const need = { [REGISTER_KEY]: 1, [BLOCK_KEY]: REGISTERS, [COMMAND_KEY]: 2 }[allowed];
    const odd = v & ~allowed;
    if (odd && !ODD_KEY_BITS[allowed].includes(odd)) { this.goOff(m, `${where} key ${hx(v)}: bits outside its fields`, true); return; }
    this.key = key; this.need = need;
  }
  groupOf(m, where, index, t) {
    const key = this.key, values = this.group;
    this.key = null; this.group = [];
    const v = key.value;
    const channel = (v >> CHANNEL_SHIFT) & (CHANNELS - 1);
    const f = form(v);
    if (f === REGISTER_KEY) {
      const reg = (v >> 11) & 7;
      let value = weaker(values[0], key.tier);
      if (v & REGISTER_KEY_BIT8) {
        const ok = v === S.REGISTER_KEY_RUN[0] && value.value === S.REGISTER_KEY_RUN[1];
        if (!(ok && this.after(channel, S.KEY_RUN_LOAD, null))) this.cap = Math.min(this.cap, I);
        const now = this.regs[channel][reg];
        if (now === null || now.value === null || now.value !== value.value) value = new Sv(null);
        else value = new Sv(now.value, Math.min(now.tier, value.tier));
      }
      this.regs[channel][reg] = value;
    } else if (f === BLOCK_KEY) {
      let ok = eqTuple(values.map((x) => x.value), S.BLOCK_KEY_RUN);
      ok = ok && channel === 0 && this.count === REGISTERS + 1;
      if (v & (BLOCK_KEY_BIT9 | BLOCK_KEY_BIT10) && !ok) this.cap = Math.min(this.cap, I);
      if (v & BLOCK_KEY_BIT9) { if (ok) this.dropped.add(channel); return; }
      this.regs[channel] = values.map((x) => weaker(x, key.tier));
    } else {
      const tier = Math.min(key.tier, values[0].tier, values[1].tier);
      const [frm, to] = values;
      const cmd = new Command(channel, v & 0x3f, [...this.regs[channel]], frm, to, tier, where, index);
      this.events.push({ t, kind: cmd.handed, regs: cmd.values, at: cmd.at });
      this.command(m, cmd);
    }
  }
  wait(m, index, where) {
    if (this.joinsInGroup()) { this.pop(m, this.cap); return; }
    if (this.key !== null) {
      if (this.atJoin()) {
        const why = this.commands
          ? 'a 0x1d right after a register or store key with no command outstanding never ends'
          : 'a 0x1d right after a key in a job that handed no command: not measured';
        m.lapse(index, 'x1 0x1d', `${where}: ${why}`);
        return;
      }
      if (form(this.key.value) === COMMAND_KEY) m.lapse(index, 'x1 0x1d', `${where}: a 0x1d inside a command's values`);
      this.goOff(m, `${where}: a 0x1d inside a group`, true);
      return;
    }
    if (this.outstanding.length) this.pop(m, this.cap);
    else if (!this.commands) m.lapse(index, 'x1 0x1d', 'a 0x1d in a job that handed no command: not measured');
    else m.lapse(index, 'x1 0x1d', 'a 0x1d with no command outstanding never ends');
  }
  atJoin() {
    if (this.key === null || this.group.length) return false;
    const v = this.key.value;
    const f = form(v);
    return f === REGISTER_KEY || (f === COMMAND_KEY && (v & 0x3f) === STORE);
  }
  joinsInGroup() {
    if (!this.outstanding.length || !this.atJoin()) return false;
    if (!S.KEY_WAITS_RUN.includes(this.key.value) || !this.after(1, S.KEY_RUN_LOAD)) this.cap = Math.min(this.cap, I);
    return true;
  }
  after(channel, ...history) {
    const regs = this.regs[channel].map((r) => (r === null ? null : r.value));
    if (!eqTuple(regs, S.ONE_VECTOR) || this.events.length !== history.length) return false;
    return this.events.every((e, i) => {
      const h = history[i];
      return h === null ? e.kind === null : e.kind !== null && matches(h, e.kind, e.regs, e.at);
    });
  }
  goOff(m, why, lost = false) {
    if (!this.off) this.off = why;
    this.lost = this.lost || lost;
    m.loseLanes();
    if (lost) this.spoilStores(m);
  }

  // ---------------------------------------------------------------- commands
  command(m, cmd) {
    if (cmd.handed in KIND_AS && !this.runsAs(m, cmd)) return;
    if (![LOAD, NOTHING_MOVES, STORE, FILL].includes(cmd.kind)) { this.unmeasured(m, cmd, `command kind ${hx(cmd.kind)}`); return; }
    if (this.outstanding.length >= DEPTH) {
      m.lapse(cmd.index, 'stream', `${cmd.where}: more than ${DEPTH} commands outstanding: the camera wedged at 48`);
    }
    this.commands += 1;
    this.outstanding.push(nothing);
    this.spans.push(null);
    this.drams.push(new Dram(cmd.kind === LOAD || cmd.kind === STORE ? queueOf(cmd) : 0));
    if (cmd.kind === NOTHING_MOVES) { this.cap = Math.min(this.cap, I); return; }
    const dropped = this.dropped.has(cmd.channel) && cmd.regs.every((r) => r === null);
    if (dropped && cmd.plain && cmd.kind === LOAD) {
      this.dropped.delete(cmd.channel);
      this.droppedLoad(m, cmd, this.events.length === 1);
      return;
    }
    if (cmd.regs.some((r) => r === null)) { this.movesNothing(m, cmd); return; }
    if (this.off) { this.spoil(m, cmd); return; }
    try {
      const last = this.outstanding.length - 1;
      if (cmd.kind === FILL) this.outstanding[last] = this.fill(m, cmd);
      else if (cmd.kind === LOAD) this.outstanding[last] = this.load(m, cmd);
      else this.outstanding[last] = this.store(m, cmd);
      this.spans[this.spans.length - 1] = this.span(cmd);
    } catch (e) {
      if (!(e instanceof Off)) throw e;
      this.goOff(m, `${cmd.where} ${e.message}`);
      this.spoil(m, cmd);
    }
  }
  runsAs(m, cmd) {
    let run = null;
    for (const [want, t, f] of S.KIND_SHAPES[cmd.handed]) if (fits(cmd.values, want)) { run = [t, f]; break; }
    if (run === null) { this.unmeasured(m, cmd, `command kind ${hx(cmd.handed)} outside the shapes it ran in`); return false; }
    const [tier, f] = run;
    const offs = cmd.kind === STORE ? [cmd.frm] : cmd.kind === NOTHING_MOVES ? [cmd.frm, cmd.to] : [cmd.to];
    for (const o of offs) {
      const wrapped = o.value !== null && o.value >= LANE_VECTORS * VECTOR_BYTES;
      if (o.value === null || (f === WRAPPED) !== wrapped) {
        this.unmeasured(m, cmd, `command kind ${hx(cmd.handed)} with a memory offset not ${f} as where it ran`);
        return false;
      }
    }
    if (cmd.kind === FILL && f === WRAPPED && cmd.to.value % VECTOR_BYTES) {
      this.unmeasured(m, cmd, `a fill to ${hx(cmd.to.value)}, not vector-aligned as every fill ran`);
      return false;
    }
    if (f === WRAPPED) cmd.wrapTier = tier;
    this.cap = Math.min(this.cap, tier);
    return true;
  }
  fill(m, cmd) {
    if (cmd.regs[0].value === LOCAL_MEMORY) return this.localFill(m, cmd);
    const value = knownOf(cmd.frm, 'the fill value') & 0xffff;
    const base = Math.floor(knownOf(cmd.to, 'a memory offset') / VECTOR_BYTES);
    const r3 = knownOf(cmd.regs[3], 'r3');
    const tier = Math.min(this.cap, cmd.tier, ...cmd.regs.filter((r) => r !== null).map((r) => r.tier));
    const held = new Map();
    for (let v = 0; v < r3; v++) held.set(mod(base + v, LANE_VECTORS), new Vec(UNKNOWN_VEC.lanes));
    if (!m.lanesLost) for (const [k, x] of held) m.memory.set(k, x);
    return (m2, capTier) => {
      if (m2.lanesLost) return;
      for (let v = 0; v < r3; v++) {
        const at = mod(base + v, LANE_VECTORS);
        const wrap = base + v >= LANE_VECTORS ? cmd.wrapTier : V;
        const racing = m2.memory.get(at) !== held.get(at);
        m2.memory.set(at, racing ? UNKNOWN_VEC : new Vec(new Array(LANE_COUNT).fill(value), Math.min(tier, capTier, wrap)));
      }
    };
  }
  localFill(m, cmd) {
    const r = cmd.regs;
    const r2 = r[2].value, r3 = r[3].value;
    const to = cmd.to.value, frm = knownOf(cmd.frm, 'the fill value');
    const unmeasured = (why) => { m.lapse(cmd.index, 'stream', `${cmd.where}: ${why}`); return new Off(why); };
    if (cmd.channel !== 0) throw unmeasured(`a local fill on channel ${cmd.channel}: not measured`);
    if (to % 4 || !(to >= LOCAL_FILL_TO[0] && to < LOCAL_FILL_TO[1])) throw unmeasured(`a local fill to ${hx(to)}: not measured`);
    const width = LOCAL_WIDTHS[r2];
    const element = frm & (2 ** width - 1);
    if (element >> (width - 1) || frm >> 15) throw unmeasured(`a ${width}-bit local fill of ${hx(frm)}: not measured`);
    let word = 0;
    for (let k = 0; k < 32; k += width) word += element * 2 ** k;
    const size = 4 * r3;
    let tier = Math.min(this.cap, cmd.tier, ...r.map((x) => x.tier));
    if (!ran(cmd, ...S.LOCAL_FILLS)) tier = Math.min(tier, I);
    const src = m.boot.source('stream fill in flight', cmd.where);
    m.boot.local.write(LOCAL_BASE + to, Bytes.unknown(size, src));
    const filled = m.boot.source('stream fill', "the stream engine's fill of local memory");
    return (m2, capTier) => {
      const data = new Uint8Array(size);
      for (let i = 0; i < size; i++) data[i] = Math.floor(word / 2 ** (8 * (i % 4))) & 0xff;
      const out = Bytes.of(data, filled, Math.min(tier, capTier));
      const now = m2.boot.local.read(LOCAL_BASE + to, size);
      for (let i = 0; i < size; i++) if (now.src[i] !== src) out.known[i] = 0;
      m2.boot.local.write(LOCAL_BASE + to, out);
    };
  }
  droppedLoad(m, cmd, first) {
    const local = m.boot.local.read(LOCAL_BASE, LOCAL_BYTES);
    m.boot.local.write(LOCAL_BASE, local.capped(I));
    const kept = first && cmd.to.value === S.BLOCK_KEY_LOAD_TO ? Math.floor(cmd.to.value / VECTOR_BYTES) : null;
    for (const [at, vec] of m.memory) if (at !== kept) m.memory.set(at, new Vec(vec.lanes, Math.min(vec.tier, I)));
  }
  movesNothing(m, cmd) {
    this.cap = Math.min(this.cap, I);
    if (cmd.kind === STORE) {
      for (const page of m.boot.dram.pages.values()) page.write(page.base, page.bytes.capped(I));
      return;
    }
    const r0 = cmd.regs[0];
    if (r0 === null || r0.value !== LANE_MEMORY) {
      const local = m.boot.local.read(LOCAL_BASE, LOCAL_BYTES);
      m.boot.local.write(LOCAL_BASE, local.capped(I));
    }
  }
  rows(cmd, memory, ks = null) {
    const r = cmd.regs;
    const rows = knownOf(r[7], 'r7');
    if (rows < 1) throw new Off('no rows: not measured');
    if (16 * rows * knownOf(r[6], 'r6') > MOST_BYTES) throw new Off(`${hx(rows)} rows of ${hx(r[6].value)} lines: more than a job's time moves`);
    const store = cmd.kind === STORE;
    const laneRows = store ? S.LANE_STORE_ROWS : S.LANE_LOAD_ROWS;
    const lane = memory === LANE_MEMORY && laneRows.includes(rows) && fits(cmd.values, S.ROW_SHAPE);
    const anyShape = (store ? S.STORE_ROWS_ANY : S.LOAD_ROWS_ANY).includes(rows);
    let tier = anyShape || lane || !cmd.plain ? V : I;
    let [dram, mem] = cmd.kind === STORE ? [cmd.to, cmd.frm] : [cmd.frm, cmd.to];
    dram = knownOf(dram, 'a DRAM address'); mem = knownOf(mem, 'a memory offset');
    let pitch = 0, dpitch = 0;
    if (rows > 1) {
      pitch = knownOf(r[1], 'r1'); dpitch = knownOf(r[4], 'r4');
      const unit = memory === LANE_MEMORY ? VECTOR_BYTES : 4;
      const half = ran(cmd, S.HALF_VECTOR_PITCH);
      if (pitch % unit && !(half && mem % VECTOR_BYTES === 0)) throw new Off(`memory pitch ${hx(pitch)}: not measured`);
      if (dpitch % 16 && cmd.kind === STORE && !(dpitch === S.STORE_PITCH_OFF16 && rows === 2)) throw new Off(`DRAM pitch ${hx(dpitch)} on a store: not measured`);
      if (dpitch % 16 && rows > 2) tier = Math.min(tier, I);
    }
    ks = ks === null ? range(0, rows) : ks;
    const out = ks.map((k) => { const a = mod(dram + k * dpitch, 2 ** 32); return [a - (a % 16), mem + k * pitch]; });
    return [out, tier];
  }
  behind(rows, n, store) {
    const mine = rows.map(([dram]) => [dramAlias(dram), n]);
    let tier = V;
    const later = this.drams[this.drams.length - 1].queue === 1;
    for (const d of this.drams.slice(0, -1)) {
      if (overlap(d.writes, mine)) {
        const queue = store ? d.queue === 1 : d.queue;
        const ok = later && queue && lastRow(d.writes, mine);
        tier = Math.min(tier, ok ? V : I);
      }
      if (store && overlap(d.reads, mine)) {
        const ok = later && d.queue === 1 && lastRow(d.reads, mine);
        d.cap = Math.min(d.cap, ok ? V : I);
      }
    }
    if (store) this.drams[this.drams.length - 1].writes = mine;
    else this.drams[this.drams.length - 1].reads = mine;
    return tier;
  }
  localOffset(off, n) {
    off &= ~3;
    if (off < 0 || off + n > LOCAL_BYTES) throw new Off(`local bytes ${hx(off)}..${hx(off + n)}: not measured`);
    return off;
  }
  load(m, cmd) {
    const r = cmd.regs;
    const memory = knownOf(r[0], 'r0');
    knownOf(r[2], 'r2'); knownOf(r[3], 'r3');
    let r5 = knownOf(r[5], 'r5');
    const r6 = knownOf(r[6], 'r6');
    let skip = 0, skipTier = V;
    if (r5 >> 8 && (r5 & 0xff) === 0x10 && fits(cmd.values, S.LOAD_SKIP_SHAPE)) {
      skip = r5 >> 8; skipTier = ran(cmd, ...S.LOAD_SKIPS_RUN) ? V : I;
      r5 &= 0xff;
    }
    if (!(r5 in LOAD_FORMATS) || (skip && skip >= r5 * r6)) throw new Off(`load format ${hx(r5 | (skip << 8))}: not measured`);
    const [rows, t0] = this.rows(cmd, memory);
    let tier = Math.min(t0, this.cap, cmd.tier, this.behind(rows, 16 * r6, false));
    tier = Math.min(tier, skipTier, ...r.map((x) => x.tier));
    if (r5 in S.PACKED_LOADS && !ran(cmd, S.PACKED_LOADS[r5])) tier = Math.min(tier, I);
    if (memory === LANE_MEMORY) return this.laneLoad(m, cmd, rows, r5, tier, skip);
    if (memory === LOCAL_MEMORY) return this.localLoad(m, cmd, rows, r5, tier);
    throw new Off(`r0 ${hx(memory)}: not measured`);
  }
  ends(m, cmd, units, needed) {
    const r6 = cmd.regs[6].value;
    if (!units || !r6) throw new Off(`a ${side(cmd.regs[0].value)} load at r3 ${units}, r6 ${r6}: not measured`);
    if (units > needed) {
      const why = `a load of ${units} units for ${needed} never ends`;
      m.lapse(cmd.index, 'stream', `${cmd.where}: ${why}`);
      throw new Off(why);
    }
  }
  laneLoad(m, cmd, rows, fmt, tier, skip) {
    const [r2, r3, r6] = [2, 3, 6].map((i) => cmd.regs[i].value);
    if (!(r2 in S.LANE_UNITS)) throw new Off(`r2 ${hx(r2)} on a lane-memory load: not measured`);
    const bits = LOAD_FORMATS[fmt], lines = r6;
    const needed = ceilDiv(fmt * r6, r2);
    const seenZero = found(cmd, S.ZERO_LOADS);
    if (r3 && !r6) this.cap = Math.min(this.cap, I);
    else if (seenZero !== null) {
      this.cap = Math.min(this.cap, I);
      return this.zeroLoad(m, rows[0][1], seenZero, needed);
    } else {
      this.ends(m, cmd, r3, needed);
      if (r2 !== 0x10 || !S.ZERO_FORMATS.includes(fmt) || r3 !== needed) tier = Math.min(tier, S.LANE_UNITS[r2]);
    }
    const last = new Map();
    const again = new Set();
    const first = Math.max(0, r3 - LANE_VECTORS);
    rows.forEach(([, off], k) => {
      const base = Math.floor(off / VECTOR_BYTES);
      for (let v = 0; v < Math.min(first, LANE_VECTORS); v++) again.add(mod(base + v, LANE_VECTORS));
      for (let v = first; v < r3; v++) {
        const at = mod(base + v, LANE_VECTORS);
        if (last.has(at)) again.add(at);
        last.set(at, [k, v]);
      }
    });
    const seen = found(cmd, S.WRAPS, []);
    const rowsSeen = ran(cmd, S.HALF_VECTOR_ROWS, S.SAME_VECTOR_ROWS);
    const queue = queueOf(cmd);
    const behind = new Map();
    for (const [h, q] of this.held) for (const at of last.keys()) if (holds(m, h, at)) behind.set(at, q);
    const held = new Map();
    for (const at of last.keys()) held.set(at, new Vec(UNKNOWN_VEC.lanes));
    if (!m.lanesLost) for (const [k, x] of held) m.memory.set(k, x);
    const wanted = rows.map(() => []);
    for (const [k, v] of last.values()) wanted[k].push(v);
    const sources = rows.map(([dram], i) => this.rowElements(m, dram, bits, lines, wanted[i]));
    const complete = (m2, capTier) => {
      this.held = this.held.filter((x) => x[2] !== complete);
      if (m2.lanesLost) return;
      for (const [at, [k, v]] of last) {
        if (m2.memory.get(at) !== held.get(at) && this.isHeld(m2, at)) continue;
        if (!lines) { m2.memory.set(at, UNKNOWN_VEC); continue; }
        const base = Math.floor(rows[k][1] / VECTOR_BYTES);
        let wrap = base + v >= LANE_VECTORS ? cmd.wrapTier : V;
        if (seen.includes(v)) wrap = V;
        else if (again.has(at) && !rowsSeen) wrap = Math.min(wrap, I);
        const [firstEl, elements] = sources[k];
        const e = v * LANE_COUNT - firstEl + skip;
        if (e < 0) throw new Error('fenykl port: a negative element index (Python slices from the end)');
        let chunk = elements.slice(e, e + LANE_COUNT);
        while (chunk.length < LANE_COUNT) chunk.push([0, V]);
        if (r2 !== 0x20) chunk = new Array(LANE_COUNT).fill([0, V]);
        const lanes = chunk.map(([x]) => (x === null ? null : x & 0xffff));
        let t = Math.min(tier, capTier, wrap, ...chunk.filter(([x]) => x !== null).map(([, tt]) => tt));
        if (behind.has(at)) t = Math.min(t, queue === 1 && behind.get(at) === 1 ? V : I);
        const racing = m2.memory.get(at) !== held.get(at);
        m2.memory.set(at, racing ? UNKNOWN_VEC : new Vec(lanes, t));
      }
    };
    this.held.push([held, queue, complete]);
    return complete;
  }
  isHeld(m, at) { return this.held.some(([h]) => holds(m, h, at)); }
  landLoads(m, vectors) {
    for (const [h, q, complete] of [...this.held]) {
      if (![...vectors].some((at) => holds(m, h, at))) continue;
      const k = this.outstanding.findIndex((f) => f === complete);
      const hk = [...h.keys()];
      const ordered = q && this.drams[this.drams.length - 1].queue === 1 && vectors.size === 1 && vectors.has(hk[hk.length - 1]);
      complete(m, Math.min(this.cap, this.drams[k].cap, ordered ? V : I));
      this.outstanding[k] = nothing;
    }
  }
  zeroLoad(m, off, seen, needed) {
    const base = Math.floor(off / VECTOR_BYTES);
    const kept = range(0, Math.min(seen, needed)).map((v) => mod(base + v, LANE_VECTORS));
    const unseen = range(seen, needed).map((v) => mod(base + v, LANE_VECTORS));
    const complete = (m2) => {
      if (m2.lanesLost) return;
      for (const k of kept) { const vec = m2.memory.get(k) ?? UNKNOWN_VEC; m2.memory.set(k, new Vec(vec.lanes, Math.min(vec.tier, I))); }
      for (const k of unseen) m2.memory.set(k, UNKNOWN_VEC);
    };
    complete(m, I);
    return complete;
  }
  rowElements(m, dram, bits, lines, vectors) {
    if (!vectors.length) return [0, []];
    const per = Math.floor(128 / bits);
    const first = Math.floor((Math.min(...vectors) * LANE_COUNT) / per);
    const end = Math.min(lines, ceilDiv((Math.max(...vectors) + 1) * LANE_COUNT, per));
    const n = Math.max(end - first, 0);
    const data = m.boot.dram.read(dramAlias(dram) + 16 * first, 16 * n);
    return [first * per, unpack(data, bits, n)];
  }
  localLoad(m, cmd, rows, fmt, tier) {
    const [r2, r3, lines] = [2, 3, 6].map((i) => cmd.regs[i].value);
    const bits = LOAD_FORMATS[fmt];
    if (fits(cmd.values, S.LOCAL_LOAD_NEVER_ENDS)) {
      const why = 'a local load of bytes into 32-bit words never ends (inferred)';
      m.lapse(cmd.index, 'stream', `${cmd.where}: ${why}`);
      throw new Off(why);
    }
    const width = LOCAL_WIDTHS[r2];
    if (!LOCAL_LOADS.has(`${bits},${width}`)) throw new Off(`a local load of ${bits}-bit elements at r2 ${hx(r2)}: not measured`);
    this.ends(m, cmd, r3, ceilDiv(fmt * lines, r2));
    if (!(bits === 16 && width === 32 && ran(cmd, S.LOCAL_LOAD_WIDENED))) tier = Math.min(tier, LOCAL_LOADS.get(`${bits},${width}`));
    const size = 4 * r3;
    const src = m.boot.source('stream load in flight', `${cmd.where}`);
    const fl = floored(cmd, rows);
    tier = Math.min(tier, fl);
    if (fl < V) {
      for (const [, off] of rows) {
        const end = this.localOffset(off, size + (off % 4)) + size;
        const tail = m.boot.local.read(LOCAL_BASE + end, off % 4);
        m.boot.local.write(LOCAL_BASE + end, tail.capped(I));
      }
    }
    rows = rows.map(([dram, off]) => [dram, this.localOffset(off, size)]);
    for (const [, off] of rows) m.boot.local.write(LOCAL_BASE + off, Bytes.unknown(size, src));
    const loaded = m.boot.source('stream load', "the stream engine's load to local memory");
    const used = Math.min(lines, ceilDiv(r2 * r3, Math.floor(128 / bits)));
    const sources = rows.map(([dram]) => unpack(m.boot.read(dram, 16 * used), bits, used));
    return (m2, capTier) => {
      const nb = width / 8;
      rows.forEach(([, off], ri) => {
        const elements = sources[ri];
        const out = Bytes.unknown(size, loaded);
        elements.slice(0, r2 * r3).forEach(([x, t], i) => {
          if (x === null) return;
          const v = x % 2 ** width;
          for (let b = 0; b < nb; b++) {
            out.data[nb * i + b] = Math.floor(v / 2 ** (8 * b)) & 0xff;
            out.known[nb * i + b] = 1;
            out.taint[nb * i + b] = Math.min(tier, capTier, t);
          }
        });
        const now = m2.boot.local.read(LOCAL_BASE + off, size);
        for (let i = 0; i < size; i++) if (now.src[i] !== src) out.known[i] = 0;
        m2.boot.local.write(LOCAL_BASE + off, out);
      });
    };
  }
  store(m, cmd) {
    const r = cmd.regs;
    const memory = knownOf(r[0], 'r0');
    const [r2, r3, r5, r6] = [2, 3, 5, 6].map((i) => knownOf(r[i], `r${i}`));
    if (!(r5 in STORE_FORMATS)) throw new Off(`store format ${hx(r5)}: not measured`);
    const [bits, ftier] = STORE_FORMATS[r5];
    if (S.NO_MEMORY.includes(memory) && fits(cmd.values, S.NO_MEMORY_STORE)) {
      if (!ran(cmd, ...S.NO_MEMORY_RAN)) this.kept(m, knownOf(cmd.to, 'a DRAM address') & ~0xf, 16 * r6);
      return nothing;
    }
    const n = (bits ? Math.floor(128 / bits) : 0) * r6;
    const [, ks] = storeReach(r);
    let [rows, tier] = this.rows(cmd, memory, ks);
    tier = Math.min(tier, ftier, this.cap, cmd.tier, ...r.map((x) => x.tier));
    if (ks.length < r[7].value && !ran(cmd, S.STORE_SAME_ROWS)) tier = Math.min(tier, I);
    tier = Math.min(tier, this.behind(rows, 16 * r6, true));
    const zeros = memory === LANE_MEMORY && r2 !== 0x20;
    let nb = 0;
    if (memory === LANE_MEMORY) {
      if (zeros && !S.LANE_STORE_ZEROS.map((z) => z.regs[2]).includes(r2)) throw new Off(`r2 ${hx(r2)} on a lane-memory store: not measured`);
      if (zeros && !ran(cmd, ...S.LANE_STORE_ZEROS)) tier = Math.min(tier, I);
      if (!r3 && n) { this.cap = Math.min(this.cap, I); return nothing; }
      if (ran(cmd, ...S.ZERO_STORES)) {
        this.cap = Math.min(this.cap, I);
        this.kept(m, rows[0][0], Math.floor((r2 * r3 * bits) / 8));
        return nothing;
      }
    } else if (memory === LOCAL_MEMORY) {
      if (!LOCAL_STORES.has(`${r2},${r5}`)) throw new Off(`a local store at r2 ${hx(r2)}, r5 ${hx(r5)}: not measured`);
      tier = Math.min(tier, LOCAL_STORES.get(`${r2},${r5}`), floored(cmd, rows));
    } else throw new Off(`r0 ${hx(memory)}: not measured`);
    if (!r3 || !r6) throw new Off(`a ${side(memory)} store at r3 ${r3}, r6 ${r6}: not measured`);
    if (r2 * r3 < n) {
      const why = `a store of ${n} elements from ${r2 * r3} never ends`;
      m.lapse(cmd.index, 'stream', `${cmd.where}: ${why}`);
      throw new Off(why);
    }
    if (memory === LOCAL_MEMORY) {
      nb = 4 / r2;
      rows = rows.map(([dram, off]) => [dram, this.localOffset(off, n * nb)]);
    } else if (!m.lanesLost) {
      const per = ceilDiv(n, LANE_COUNT);
      const starts = new Set(rows.map(([, off]) => Math.floor(off / VECTOR_BYTES)));
      const vectors = new Set();
      for (const s of starts) for (let v = 0; v < per; v++) vectors.add(mod(s + v, LANE_VECTORS));
      this.landLoads(m, vectors);
    }
    const src = m.boot.source('store', `the stream engine's store, ${cmd.where}`);
    const taken = [];
    for (const [dram, off] of rows) {
      let element;
      if (memory === LOCAL_MEMORY) {
        const data = m.boot.local.read(LOCAL_BASE + off, n * nb);
        taken.push(data);
        element = localElements(data, nb);
      } else {
        taken.push(laneSource(m, off, n));
        if (!m.lanesLost) {
          const base = Math.floor(off / VECTOR_BYTES);
          taken[taken.length - 1].forEach((x, v) => { if (x === null) this.unwritten.push([cmd.where, mod(base + v, LANE_VECTORS)]); });
        }
        element = laneElements(m, off, r5);
      }
      const width = memory === LOCAL_MEMORY ? 8 * nb : 16;
      const out = pack(src, zeros ? 0 : bits, 16 * r6, element, tier, width);
      writeDram(m, dram, out);
      this.stored.push([dram, 16 * r6]);
    }
    return (m2) => {
      let now, same;
      if (memory === LOCAL_MEMORY) {
        now = rows.map(([, off]) => m2.boot.local.read(LOCAL_BASE + off, n * nb));
        same = now.every((a, i) => sameBytes(a, taken[i]));
      } else {
        now = rows.map(([, off]) => laneSource(m2, off, n));
        same = !m2.lanesLost && now.every((a, i) => a.every((x, j) => x === taken[i][j]));
      }
      if (same) return;
      const many = memory === LANE_MEMORY && taken.reduce((s, a) => s + a.length, 0) > 1;
      rows.forEach(([dram, off], i) => {
        const was = taken[i], nw = now[i];
        const got = readDram(m2, dram, 16 * r6);
        for (let j = 0; j < got.length; j++) if (got.src[j] === src) got.taint[j] = Math.min(got.taint[j], I);
        if (many) {
          const per = (16 * r6) % was.length === 0 ? (16 * r6) / was.length : 16 * r6;
          was.forEach((x, v) => {
            const y = nw[v];
            const at = mod(Math.floor(off / VECTOR_BYTES) + v, LANE_VECTORS);
            if (x !== y && !this.isHeld(m2, at)) for (let j = v * per; j < Math.min((v + 1) * per, 16 * r6); j++) got.known[j] = 0;
          });
        }
        writeDram(m2, dram, got);
      });
    };
  }
  kept(m, dram, n) {
    const got = readDram(m, dram, n);
    for (let i = 0; i < got.length; i++) got.taint[i] = Math.min(got.taint[i], I);
    writeDram(m, dram, got);
  }

  // ---------------------------------------------------------------- off script
  unmeasured(m, cmd, why) {
    m.lapse(cmd.index, 'stream', `${cmd.where}: ${why}`);
    this.commands += 1;
    this.outstanding.push(nothing);
    this.spans.push(null);
    this.drams.push(new Dram());
    this.goOff(m, `${cmd.where} ${why}`);
    m.loseMemories(`${cmd.where} ${why}`);
  }
  spoil(m, cmd) {
    try { this.spoilReach(m, cmd); } catch (e) {
      if (!(e instanceof Off)) throw e;
      const why = `${cmd.where} off script: ${e.message}`;
      m.lapse(cmd.index, 'stream', why);
      m.loseMemories(why);
    }
  }
  spoilReach(m, cmd) {
    const lost = m.boot.source('stream off script', this.off);
    const r = cmd.regs;
    const rows = knownOf(r[7], 'r7');
    if (rows < 1) throw new Off('no rows');
    if (cmd.kind === STORE) {
      const [lines, ks] = storeReach(r);
      const pitch = rows > 1 ? knownOf(r[4], 'r4') : 0;
      const at = knownOf(cmd.to, 'a DRAM address');
      for (const k of ks) {
        const dram = (at + k * pitch) - mod(at + k * pitch, 16);
        writeDram(m, dram, Bytes.unknown(16 * lines, lost));
      }
      return;
    }
    const memory = knownOf(r[0], 'r0');
    if (memory === LANE_MEMORY) return;
    if (memory !== LOCAL_MEMORY) throw new Off(`r0 ${hx(memory)}`);
    const size = 4 * knownOf(r[3], 'r3');
    const pitch = rows > 1 ? knownOf(r[1], 'r1') : 0;
    const at = knownOf(cmd.to, 'a memory offset');
    const last = at + (rows - 1) * pitch;
    this.localOffset(last, size + (last % 4));
    for (let k = 0; k < (pitch ? rows : 1); k++) {
      const row = at + k * pitch;
      const off = this.localOffset(row, size + (row % 4));
      m.boot.local.write(LOCAL_BASE + off, Bytes.unknown(size + (row % 4), lost));
    }
  }
  spoilStores(m) {
    const lost = m.boot.source('stream off script', this.off);
    for (const [dram, n] of this.stored) writeDram(m, dram, Bytes.unknown(n, lost));
  }
}
