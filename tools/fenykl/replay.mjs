// Differential replay: rec_plugin.py's recording of fenykl's own runs (log.jsonl) on the JS port in
// emu/src/dev/fenykl/: every call from the same state must give the Python's result and state. Usage: node
// tools/fenykl/replay.mjs log.jsonl [max-report]. Exits 1 when a call differs or the log holds none.
import fs from 'node:fs';
import readline from 'node:readline';
const P = new URL('../../emu/src/dev/fenykl/', import.meta.url).href;
const core = await import(P + 'core.mjs');
const M = await import(P + 'machine.mjs');
const E = await import(P + 'emu.mjs');
const S = await import(P + 'stream.mjs');
const { Word, Program, Bytes, V } = core;
const { Machine, Sv, Vec, Kept, Carry } = M;

const MAXREP = +(process.argv[3] ?? 30);
const REG_ORDER = ['G', 'A', 'B', 'R', 'F0', 'F1', 'F2', 'F3', 'L0', 'L1', 'L2', 'L3', 'U', 'O'];

function unrle(r, n, T) { const a = new T(n); let p = 0; for (let i = 0; i < r.length; i += 2) { a.fill(r[i], p, p + r[i + 1]); p += r[i + 1]; } if (p !== n) throw new Error(`rle ${p} != ${n}`); return a; }
function rle(a) { const o = []; let prev = null, n = 0; for (const x of a) { if (n && x === prev) { n++; continue; } if (n) o.push(prev, n); prev = x; n = 1; } if (n) o.push(prev, n); return o; }
const de = (x) => { switch (x[0]) { case 's': return new Sv(x[1], x[2]); case 'v': return new Vec(x[1], x[2]); case 'k': return new Kept(x[1]); case 'i': return x[1]; default: return x[1]; } };
const ser = (x) => { if (x instanceof Sv) return ['s', x.value, x.tier]; if (x instanceof Vec) return ['v', [...x.lanes], x.tier]; if (x instanceof Kept) return ['k', x.tier]; if (typeof x === 'number') return ['i', x]; return ['l', [...x]]; };
const KEYS = ['data', 'known', 'taint', 'src'];
const ARR = { data: Uint8Array, known: Uint8Array, taint: Uint8Array, src: Int32Array };

function restoreBytes(space, parts) { const n = space.size; for (let i = 0; i < 4; i++) space.bytes[KEYS[i]] = unrle(parts[i], n, ARR[KEYS[i]]); space.bytes.off = new Int32Array(n); }
function restoreBoot(boot, st) {
  boot.sources = st[0].map(([name, fact]) => ({ name, fact }));
  boot.sourceIds = new Map(boot.sources.map((s, i) => [`${s.name}\u0000${s.fact}`, i]));
  restoreBytes(boot.local, st[1]);
  boot.dram.pages = new Map();
  for (const [n, parts] of st[2]) { const p = boot.dram._page(n); restoreBytes(p, parts); }
}
const bootState = (b) => [b.sources.map((s) => [s.name, s.fact]), KEYS.map((k) => rle(b.local.bytes[k])), [...b.dram.pages.entries()].sort((a, c) => a[0] - c[0]).map(([n, p]) => [n, KEYS.map((k) => rle(p.bytes[k]))])];
function regsState(m) {
  return [REG_ORDER.map((n) => [n, m.file(n).map(ser)]), [...m.memory.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => [k, ser(v)]),
    Object.keys(m.latched).sort().map((u) => [u, ser(m.latched[u])]), m.lanesLost, m.cap];
}
function restoreRegs(m, st) {
  for (const [n, vals] of st[0]) { const f = m.file(n); for (let i = 0; i < vals.length; i++) f[i] = de(vals[i]); }
  const old = m.memory;
  m.memory = new Map(st[1].map(([k, v]) => { const o = old.get(k); return [k, o !== undefined && JSON.stringify(ser(o)) === JSON.stringify(v) ? o : de(v)]; }));
  m.latched = Object.fromEntries(st[2].map(([u, v]) => [u, de(v)]));
  m.lanesLost = st[3]; m.cap = st[4];
}
function carryOf(c) { if (!c) return null; return new Carry(new Map(c.mem.map(([k, v]) => [k, de(v)])), Object.fromEntries(Object.entries(c.regs).map(([n, r]) => [n, r.map(de)]))); }
class Transfers { constructor() { this.cap = V; this.off = ''; this.got = []; } transfer(m, i, head, value) { this.got.push([head, head === 0x1d ? null : value]); } laneTier() { return V; } }
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const word = (s) => Word.fromBytes(hex(s));
const flowSer = (f) => ({ stop: f.stop, why: f.why, steps: f.steps.map((s) => [s.index, s.op, s.slot, s.taken, s.note, s.unknown, s.confidence, s.target]) });
const EXC = { RangeError: 'IndexError' };
const excOf = (e) => [EXC[e.constructor.name] ?? e.constructor.name, e.message];
function branchingOf(b) {
  if (!b) return null;
  if (b.given) return new E.Given(Object.fromEntries(Object.entries(b.given)), b.conf, b.fact);
  throw new Error('branching ' + JSON.stringify(b));
}

function diff(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) { for (let i = 0; i < a.length; i++) { const d = diff(a[i], b[i], `${path}[${i}]`); if (d) return d; } }
  if (a && b && typeof a === 'object' && !Array.isArray(a)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = diff(a[k], b[k], `${path}.${k}`); if (d) return d; } }
  return `${path}: py ${JSON.stringify(a)?.slice(0, 300)} js ${JSON.stringify(b)?.slice(0, 300)}`;
}

const machines = new Map(), boots = new Map(), tests = new Map(), engines = new Map();
const engState = (e) => [e.off, e.outstanding.length, e.cap, e.events.map((v) => [v.t, v.kind, [...v.regs], v.at])];
const stats = { x: 0, step: 0, e: 0, ok: 0, bad: 0 }; const bad = new Map();
const rl = readline.createInterface({ input: fs.createReadStream(process.argv[2]), crlfDelay: Infinity });
for await (const line of rl) {
  const e = JSON.parse(line);
  if (e.ev === 'm') {
    if (e.stream === '_Transfers' && e.test.includes('test_head')) continue;
    let boot = boots.get(e.bid);
    if (!boot) { boot = new E.Boot(); boots.set(e.bid, boot); }
    restoreBoot(boot, e.boot);
    if (e.backing) throw new Error('backing not recorded');
    const stream = e.stream === null ? null : e.stream === 'engine' ? (engines.get(e.eid) ?? new S.Engine()) : new Transfers();
    machines.set(e.mid, new Machine(boot, carryOf(e.carry), stream, e.trace));
    tests.set(e.mid, e.test);
    continue;
  }
  if (e.ev === 'regs') { restoreRegs(machines.get(e.mid), e.state); continue; }
  if (e.ev === 'boot') { restoreBoot(boots.get(e.bid), e.state); continue; }
  if (e.ev === 'e') { engines.set(e.eid, new S.Engine()); tests.set('e' + e.eid, e.test); continue; }
  const m = machines.get(e.mid) ?? null;
  const got = {};
  stats[e.ev.startsWith('e.') ? 'e' : e.ev]++;
  try {
    if (e.ev.startsWith('e.')) {
      const eng = engines.get(e.eid);
      if (m) m.strict = e.strict;
      const args = e.args.map((a) => (Array.isArray(a) && typeof a[0] === 'string' ? de(a) : a));
      let r;
      if (e.ev === 'e.transfer') r = eng.transfer(m, ...args);
      else if (e.ev === 'e.finish') r = eng.finish(m);
      else r = eng.laneTier(...args.map((a) => (a instanceof Vec ? a : a)));
      got.ret = r === undefined ? null : r;
      got.eng = engState(eng);
    } else if (e.ev === 'x') {
      m.strict = e.strict; m.ceiling = e.ceiling; m.lapses.length = e.lapsesBefore;
      got.note = m.execute(e.i, word(e.w), e.t);
    } else {
      const ex = new E.Executor(m.boot, m, { strict: e.strict, branching: branchingOf(e.branching), limit: e.limit });
      got.flow = flowSer(ex.step({ program: new Program(e.program.map(word)), local: e.request.map(([o, d]) => [o, hex(d)]) }));
    }
  } catch (err) {
    got.exc = excOf(err);
    if (!(err instanceof core.UnknownSemantics || err instanceof core.UnknownInput || err instanceof RangeError)) got.stack = err.stack.split('\n').slice(0, 4).join(' | ');
  }
  if (e.ev.startsWith('e.')) got.eng = engState(engines.get(e.eid));
  if (m) { got.regs = regsState(m); got.boot = bootState(m.boot); got.lapses = [...m.lapses]; }
  const want = { ...e }; for (const k of ['ev', 'mid', 'eid', 'args', 'i', 'w', 't', 'strict', 'ceiling', 'lapsesBefore', 'program', 'request', 'branching', 'limit']) delete want[k];
  const d = diff(want, { ...got, stack: undefined }) + (got.exc ? ` [js raised ${got.exc}]` : '');
  if (d.startsWith('null')) { stats.ok++; } else {
    stats.bad++;
    const key = (e.mid ? tests.get(e.mid) : tests.get('e' + e.eid)) + ' ' + e.ev;
    if (!bad.has(key)) bad.set(key, `${d}${got.stack ? '\n    ' + got.stack : ''}`);
    // resync to the Python state so one miss does not cascade
    if (m) { restoreRegs(m, e.regs); restoreBoot(m.boot, e.boot); m.lapses = [...e.lapses]; }
  }
}
console.log(stats);
let n = 0; for (const [t, d] of bad) { if (n++ >= MAXREP) break; console.log(`- ${t}\n    ${d}`); }
console.log(`${bad.size} tests with a mismatch`);
if (!stats.ok && !stats.bad) console.log('nothing was replayed: the log holds no call');
if (stats.bad || !stats.ok) process.exitCode = 1;
