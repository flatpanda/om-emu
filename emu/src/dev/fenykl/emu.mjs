// fenykl DSP emulator, JS port: a job stepped on a boot (emu.py, job.py) and its time (timing.py).
//
// A port of atx's fenykl/dsp/emu.py, job.py and timing.py (https://github.com/atx/fenykl, master branch),
// MIT License, Copyright (c) 2026 Josef Gajdusek. `Boot.run` steps a program from word 0 through its control
// flow (four delay slots per control op, three words behind a halt), each word's units run by the datapath,
// and estimates the job's minimum time on the camera from the words it ran and the stream transfers.
import {
  H, I, V, C, TABLES as T, DELAY_SLOTS, LOCAL_BASE, LOCAL_BYTES, IDLE_OP, hx, op, lookup, Bytes, Space,
  SparseSpace, dramAlias, UnknownSemantics,
} from './core.mjs';
import { Machine, HEAD_IDS } from './machine.mjs';
import { Engine, LANE_MEMORY, LOCAL_MEMORY, LOAD, STORE } from './stream.mjs';

export const STEP_LIMIT = 100000;
export const HALT_TAIL = 3;
const HALT_OP = 7;
const PASSIVE_BEHIND_HALT = new Set([`${HALT_OP}:0`, '3:1', '4:1', `${HALT_OP}:2`]);
export const Stop = {
  HALT: 'halt',
  OPEN_END: 'the halt, but whether the job ends is not known',
  UNDECIDED: 'a conditional control op the branching hypothesis does not decide',
  STEP_LIMIT: 'the step limit',
};

export class NoHalt extends Error {
  constructor(flow) {
    super(`the job did not halt: ${flow.stop} ${flow.why}`.trim());
    this.name = 'NoHalt';
    this.flow = flow;
  }
}

const step = (index, opv, o = {}) => ({
  index, op: opv, slot: o.slot ?? false, operands: o.operands ?? null, target: o.target ?? null,
  taken: o.taken ?? null, note: o.note ?? '', unknown: o.unknown ?? false, confidence: o.confidence ?? null,
});

export class Boot {
  constructor() {
    this.sources = [];
    this.sourceIds = new Map();
    const never = this.source('unwritten', 'no job on this boot wrote it');
    this.local = new Space('local', LOCAL_BASE, LOCAL_BYTES, never);
    this.dram = new SparseSpace('dram', this.source('dram', 'not in the DRAM view'));
    this.carry = null;
  }
  source(name, fact = '') {
    const key = `${name}\u0000${fact}`;
    if (!this.sourceIds.has(key)) { this.sourceIds.set(key, this.sources.length); this.sources.push({ name, fact }); }
    return this.sourceIds.get(key);
  }
  put(addr, data, name, taint = V) {
    const src = this.source(name);
    this.dram.write(dramAlias(addr), Bytes.of(data, src, taint));
    return src;
  }
  back(addr, data, name) {
    const src = this.source(name);
    this.dram.back(dramAlias(addr), data, src);
    return src;
  }
  read(addr, n) { return this.dram.read(dramAlias(addr), n); }
  u32(offset) {
    const b = this.local.read(LOCAL_BASE + offset, 4);
    return b.allKnown() ? (b.data[0] | (b.data[1] << 8) | (b.data[2] << 16) | (b.data[3] << 24)) >>> 0 : null;
  }
  setup(job) {
    const request = this.source('request', "written by the command's CPU setup");
    for (const [offset, data] of job.local) this.local.write(LOCAL_BASE + offset, Bytes.of(data, request));
  }
  /** Step `program` (`Boot.run`): {job, flow, machine, estimate, lapses}; raises NoHalt short of a halt. */
  run(program, { regs = null, request = [], strict = true, branching = null, limit = STEP_LIMIT, trace = false } = {}) {
    const machine = new Machine(this, this.carry, new Engine(), trace);
    machine.preset(regs ?? {});
    const job = { program, local: request };
    this.carry = null;
    const executor = new Executor(this, machine, { strict, branching, limit });
    let flow;
    try { flow = executor.step(job); } catch (e) { e.machine = machine; throw e; }
    if (flow.stop !== Stop.HALT && flow.stop !== Stop.OPEN_END) { const e = new NoHalt(flow); e.machine = machine; throw e; }
    const carry = machine.betweenJobs();
    const guessed = branching !== null && machine.cap < V;
    const dropped = machine.lapses.length || flow.stop === Stop.OPEN_END || guessed;
    this.carry = dropped ? null : carry;
    const timed = estimate(job, flow, machine.stream);
    return { job, flow, machine, estimate: timed, lapses: [...machine.lapses] };
  }
}

function nested(pc, word, st, target, jumps) {
  const own = target !== null && pc < target && target <= pc + DELAY_SLOTS;
  if (st.confidence === null || !(jumps.length || own)) return st;
  if (jumps.length && !own && word.op === 2 && st.taken) {
    const [[left, , outer], ...others] = jumps;
    if (!others.length && left === DELAY_SLOTS && outer === 2) return st;
  }
  if (!jumps.length && word.op === 0 && target === pc + 3) return st;
  return { ...st, confidence: Math.min(st.confidence, I) };
}

export class Executor {
  constructor(boot, datapath, { strict = true, branching = null, limit = STEP_LIMIT } = {}) {
    this.boot = boot; this.datapath = datapath; this.strict = strict; this.limit = limit;
    datapath.strict = strict;
    this.branching = branching;
  }
  step(job) {
    this.boot.setup(job);
    const words = job.program.words;
    const steps = [];
    const visits = new Map();
    let pc = 0, slots = 0;
    let jumps = [];
    for (let n = 0; n < this.limit; n++) {
      if (pc >= words.length) throw new UnknownSemantics(pc, 'end', [], `past the program end (${words.length} words)`);
      const word = words[pc];
      const slot = slots > 0;
      slots = Math.max(slots - 1, 0);
      if (word.op === HALT_OP) {
        const halt = step(pc, word.op, { slot, confidence: op(HALT_OP).conf });
        const at = steps.length;
        steps.push(this.capped(halt));
        this.behindHalt(words, pc + 1, steps, jumps);
        const why = this.datapath.openEnd();
        if (!why) return { steps, stop: Stop.HALT, why: '' };
        const note = [steps[at].note, why].filter((x) => x).join('; ');
        steps[at] = { ...steps[at], note, confidence: H };
        return { steps, stop: Stop.OPEN_END, why };
      }
      let target = null;
      if (!word.control) {
        const lapses = this.datapath.lapses.length;
        const note = this.datapath.execute(pc, word, steps.length);
        steps.push(this.lapsed(step(pc, word.op, { slot, operands: word.operands, note }), lapses));
      } else {
        const visit = visits.get(pc) ?? 0;
        visits.set(pc, visit + 1);
        let st;
        [st, target] = this.control(pc, visit, word);
        const lapses = this.datapath.lapses.length;
        this.datapath.execute(pc, word, steps.length);
        st = this.lapsed(this.capped(st), lapses);
        st = nested(pc, word, st, target, jumps);
        steps.push(st);
        if (st.taken === null) {
          if (this.strict) throw new UnknownSemantics(pc, op(word.op).name, [], st.note);
          return { steps, stop: Stop.UNDECIDED, why: `word ${pc}: ${st.note}` };
        }
        slots = DELAY_SLOTS;
      }
      pc += 1;
      for (const jump of jumps) { jump[0] -= 1; if (jump[0] === 0) pc = jump[1]; }
      jumps = jumps.filter((j) => j[0]);
      if (target !== null) jumps.push([DELAY_SLOTS, target, word.op]);
    }
    return { steps, stop: Stop.STEP_LIMIT, why: `${this.limit} steps` };
  }
  behindHalt(words, at, steps, jumps) {
    const halt = steps.length - 1;
    let lapses = this.datapath.lapses.length;
    if (jumps.length > 1) {
      const why = 'a jump pending behind a halt';
      this.datapath.lapse(at - 1, 'halt', why);
      this.datapath.forgetJob(why);
      steps[halt] = this.lapsed(steps[halt], lapses);
      return;
    }
    const pending = jumps.map((j) => [...j]);
    const fetched = (nxt) => { for (const j of pending) { j[0] -= 1; if (j[0] === 0) nxt = j[1]; } return nxt; };
    let i = fetched(at);
    for (let n = 0; n < HALT_TAIL; n++) {
      if (i >= words.length) return;
      const word = words[i];
      lapses = this.datapath.lapses.length;
      if (!(word.control || word.op === HALT_OP)) {
        const note = this.datapath.execute(i, word, steps.length);
        steps.push(this.lapsed(step(i, word.op, { operands: word.operands, note }), lapses));
        i = fetched(i + 1);
        continue;
      }
      if (!PASSIVE_BEHIND_HALT.has(`${word.op}:${n}`) || (jumps.length && n !== HALT_TAIL - 1)) {
        const why = 'a control op behind a halt';
        this.datapath.lapse(i, op(word.op).name, why);
        this.datapath.forgetJob(why);
        steps[halt] = this.lapsed(steps[halt], lapses);
        return;
      }
      if (word.op !== HALT_OP) this.datapath.execute(i, word, steps.length);
      steps.push(this.lapsed(step(i, word.op, { operands: word.operands, note: 'behind a halt: not taken', confidence: this.datapath.cap }), lapses));
      i = fetched(i + 1);
    }
  }
  capped(st) {
    if (st.confidence === null) return st;
    return { ...st, confidence: Math.min(st.confidence, this.datapath.cap) };
  }
  lapsed(st, lapses) {
    const fresh = this.datapath.lapses.slice(lapses);
    if (!fresh.length) return st;
    const note = (st.note ? [st.note, ...fresh] : fresh).join('; ');
    return { ...st, note, unknown: true, confidence: H };
  }
  control(i, visit, word) {
    const conf = op(word.op).conf;
    const t = word.target;
    if (word.op === 3) return [step(i, word.op, { target: t, taken: true, note: 'jump', confidence: conf }), t];
    if (word.op === 4) {
      const [to, tier] = this.datapath.link(word);
      const reg = `r${word.get('f128_132')}`;
      if (to === null) return [step(i, word.op, { note: `${reg} undecided: its value is unknown` }), null];
      return [step(i, word.op, { taken: true, note: `to ${to}, ${reg}`, confidence: tier }), to];
    }
    let b = this.branching === null ? null : this.branching.decide(i, visit, word);
    if (b === null || b.taken === null) b = this.datapath.decide(i, visit, word);
    else this.datapath.limit(b.confidence);
    const ra = `r${word.get('ra')}`;
    if (b.taken === null) return [step(i, word.op, { target: t, note: `${ra} undecided: ${b.why}` }), null];
    const what = b.taken ? 'taken' : 'not taken';
    const st = step(i, word.op, { target: t, taken: b.taken, note: `${what}, ${ra}: ${b.why}`, confidence: Math.min(conf, b.confidence) });
    return [st, b.taken ? t : null];
  }
}

/** Decisions given by the caller by word index, one for every visit or one per visit (`Given`). */
export class Given {
  constructor(decisions = {}, confidence = H, fact = 'given by the caller') { this.decisions = decisions; this.confidence = confidence; this.fact = fact; }
  decide(index, visit) {
    let d = this.decisions[index];
    if (Array.isArray(d)) d = visit < d.length ? d[visit] : undefined;
    if (d === undefined || d === null) return { taken: null, why: `no decision given for visit ${visit}`, confidence: this.confidence };
    return { taken: d, why: this.fact, confidence: this.confidence };
  }
}

// ---------------------------------------------------------------- timing (timing.py)

const TM = T.timing;
const cost = ([us, tier]) => ({ us, tier });
const JOB = cost(TM.JOB), REPEAT = cost(TM.REPEAT), REPEAT_I = cost(TM.REPEAT_I), FIRST = cost(TM.FIRST), UNRUN = cost(TM.UNRUN);
const PASSES = (n) => n >= TM.PASSES[0] && n < TM.PASSES[1];
const IDLE_PASSES = new Set(TM.IDLE_PASSES.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));   // [first, last] runs
const RATES = new Map(TM.RATES.map(([k, r]) => [k.join(','), r]));
const M_UNITS = T.mUnits;
const IDLE_HEAD = Object.fromEntries(M_UNITS.map((u) => [u, lookup(HEAD_IDS[u]).idle]));
const HEAD_FIELD = Object.fromEntries(M_UNITS.map((u) => [u, lookup(HEAD_IDS[u]).index]));
class Unmeasured extends Error {}
export function rateOf(event) {
  if (event.regs.includes(null)) throw new Unmeasured('a register not handed: the command moves nothing, not timed');
  const [r0, , r2, , , r5] = event.regs;
  const found = RATES.get([event.kind, r0, r2, r5].join(','));
  if (!found) throw new Unmeasured(`a command of kind ${event.kind} at r0 ${r0}, r2 ${r2}, r5 ${r5}: not timed`);
  return found;
}
const g = (x) => String(x); // Python's :g for the sizes used here
export function transferUs(event) {
  const rate = rateOf(event);
  const [, r1, r2, r3, r4, r5, r6, r7] = event.regs;
  if (r3 !== -Math.floor(-(r5 * r6) / r2)) throw new Unmeasured(`r3 ${hx(r3)} short of or past what r6 fills: not timed`);
  if (r7 !== 1) throw new Unmeasured(`a command of ${r7} rows: only one row was timed`);
  if (r1 !== rate.r1 || r4 !== rate.r4) throw new Unmeasured(`r1 ${hx(r1)}, r4 ${hx(r4)}: timed at r1 ${hx(rate.r1)}, r4 ${hx(rate.r4)} only`);
  const kib = (16 * r6) / 1024;
  if (!(rate.kib[0] <= kib && kib <= rate.kib[1])) throw new Unmeasured(`a transfer of ${g(kib)} KiB: timed at ${g(rate.kib[0])}..${g(rate.kib[1])} KiB`);
  return rate.perCommand + rate.perKib * kib;
}
/** A job's minimum time as parts, each with its tier ({parts, unknown, us, tier}). */
export function estimate(job, flow, engine) {
  const unknown = (why) => ({ parts: [], unknown: why, us: null, tier: null });
  if (flow.stop !== Stop.HALT && flow.stop !== Stop.OPEN_END) throw new Error(`the job did not halt: ${flow.why}`);
  const lapsed = flow.steps.find((s) => s.unknown);
  if (lapsed) return unknown(`word ${lapsed.index} is not covered: ${lapsed.note}`);
  if (engine.off) return unknown(`the stream engine went off script: ${engine.off}`);
  const events = new Map();
  for (const e of engine.events) { if (!events.has(e.t)) events.set(e.t, []); events.get(e.t).push(e); }
  const words = job.program.words;
  const last = new Map();
  let links = 0, flowTier = V;
  const counts = new Map([[FIRST, 0], [REPEAT, 0], [REPEAT_I, 0]]);
  let now = 0, free = 0, waited = 0, joined = false, waitTier = TM.OVERLAP_TIER;
  const ends = [];
  for (let t = 0; t < flow.steps.length; t++) {
    const st = flow.steps[t];
    if (st.op <= 4 && st.confidence !== null) flowTier = Math.min(flowTier, st.confidence);
    const before = last.get(st.index);
    let c;
    if (before === undefined) c = FIRST;
    else if (
      !(st.op === IDLE_OP ? IDLE_PASSES.has(t - before[0]) : PASSES(t - before[0]))
      || links !== before[1]
      || M_UNITS.some((u) => words[st.index].vals[HEAD_FIELD[u]] !== IDLE_HEAD[u])
    ) c = REPEAT_I;
    else c = REPEAT;
    links += st.op === 4 ? 1 : 0;
    last.set(st.index, [t, links]);
    counts.set(c, counts.get(c) + 1);
    now += c.us;
    for (const e of events.get(t) ?? []) {
      if (e.kind !== null) {
        try {
          const start = Math.max(now, free);
          free = start + transferUs(e);
          waitTier = Math.min(waitTier, rateOf(e).tier);
        } catch (x) {
          if (!(x instanceof Unmeasured)) throw x;
          return unknown(`word ${st.index}: ${x.message}`);
        }
        ends.push(free);
        if (ends.length > TM.QUEUE) return unknown(`word ${st.index}: more than ${TM.QUEUE} commands handed before their 0x1d: the later ones may not run`);
        continue;
      }
      joined = true;
      if (ends.length) {
        const end = ends.shift();
        waited += Math.max(end - now, 0);
        now = Math.max(now, end);
      }
    }
  }
  if (ends.length) return unknown(`${ends.length} commands outstanding at the halt: whether the job waits for them was not timed`);
  const run = new Set(last.keys());
  let unrun = 0;
  for (const line of new Set([...run].map((i) => Math.floor(i / TM.LINE)))) {
    for (let i = line * TM.LINE; i < Math.min(line * TM.LINE + TM.LINE, words.length); i++) if (!run.has(i)) unrun++;
  }
  const parts = [{ name: 'job', us: JOB.us, tier: JOB.tier }];
  for (const [name, c] of [['first runs', FIRST], ['repeats', REPEAT], ['inferred repeats', REPEAT_I]]) {
    const n = counts.get(c);
    if (n) parts.push({ name, us: n * c.us, tier: Math.min(c.tier, flowTier) });
  }
  if (unrun) parts.push({ name: 'unrun line words', us: unrun * UNRUN.us, tier: Math.min(UNRUN.tier, flowTier) });
  if (joined) parts.push({ name: 'stream waits', us: waited, tier: Math.min(waitTier, flowTier) });
  let us = 0;
  for (const p of parts) us += p.us;
  return { parts, unknown: '', us, tier: Math.min(...parts.map((p) => p.tier)) };
}
export { LANE_MEMORY, LOCAL_MEMORY, LOAD, STORE };
