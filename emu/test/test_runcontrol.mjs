// The machine's run control on blank images (src/machine.mjs cont / resume, src/core/cores.mjs):
//   budgetUnits   a budgeted continue pauses in a loop that makes a main-loop visit at every pass: a PSW write, or any
//                 instruction in the one-instruction mode, with an interrupt request pending and masked (control: none
//                 pending); Debugger.cont's maxMs comes back from it; a chain of small slices over such a loop, the
//                 request then unmasked and taken, ends as the unsliced continue does (control: a loop one pass longer)
//   coreWatchUnits  a stopping watchpoint that another core hits, in its quantum's turn, a woken turn, an interrupt
//                 entry, an instruction that then faults and a turn outside a continue: the stop after that instruction
//                 with the core named, core 0's own hit reported too, and the stops gone on from ending as the run
//                 without the watchpoint (control: a run one instruction longer); the live debugger's hold
//   coreWatchSession  E143, a session with break:mem: on two words of the on-chip SRAM that cores 2 and 3 write, each
//                 stop resumed: a stop for every hit of the logging trace, right after its instruction with the core
//                 named, some of them in the turns the lab runs at its idle point, and every step's lab time and frame
//                 and the cores at the end those of the traced run (control: a flow 10 ms longer)
//   node emu/test/test_runcontrol.mjs [--units]
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { Debugger } from '../src/debug/debugger.mjs';

const tester = () => {
  const t = { bad: [], checks: 0, ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } };
  return t;
};
const js = JSON.stringify;
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
// mov imm32,d0; mov d0,(abs32); or imm16,psw
const IMM = (v) => [0xFC, 0xCC, ...le(v)], ST = (a) => [0xFC, 0x81, ...le(a)], ORPSW = (v) => [0xFA, 0xFD, v & 0xff, v >>> 8];
const NOP = 0xCB, SELF = [0xCA, 0x00], P0 = 0xA3010000;
const BANK0 = 0x99200000, IVAR2 = 0x8008, HANDLER = 0x60030400;
const PEND = [...IMM(4), ...ST(BANK0 + 0x510), ...IMM(8), ...ST(BANK0 + 0x808)];      // an IPI of CPU 0's bank, level 2

export function budgetUnits() {
  const t = tester(), { ok } = t;
  const start = (code, { time, oneInsn = false, insnLimit = 20000 } = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit, oneInsn, ...(time === null ? { time } : {}) });
    m.dbgWrite(0x89A00008, Uint8Array.from([2, 0, 0, 0]));                // the interrupt gate: at any instruction
    m.dbgWrite(P0, Uint8Array.from(code));
    const r = m.getRegs(); r[8] = 0xA2200000; r[9] = P0; r[10] = 0; r[15] = 0; m.setRegs(r);
    return m;
  };
  const PSWLOOP = [...ORPSW(0), NOP, NOP, NOP, 0xCA, 0xF9];
  for (const time of [undefined, null]) for (const oneInsn of [false, true]) for (const pend of [false, true]) for (const [name, loop] of [['a PSW write loop', PSWLOOP], ['a branch to itself', SELF]]) {
    const m = start([...(pend ? PEND : []), ...loop], { time, oneInsn });
    const what = `${name}, ${time === null ? 'lab' : 'machine'} time${oneInsn ? ', one-instruction mode' : ''}, request ${pend ? 'pending' : 'none'}`;
    const r = m.cont({ budget: 1000 }), n = m.getRegs()[15];
    ok(r === 'paused' && n === 1000, `${what}: cont of 1000: ${r} after ${n} (${js(m.lastStop())})`);
    if (r !== 'paused') continue;
    const r2 = m.resume({ budget: 7 }), n2 = m.getRegs()[15];
    ok(r2 === 'paused' && n2 === 1007, `${what}: resume of 7: ${r2} after ${n2}`);
    m.halt();
  }
  {
    // maxMs: a clock that passes 1 ms a look
    let now = 0;
    const m = start([...PEND, ...PSWLOOP], { insnLimit: 6000000 }), d = new Debugger({ m }, { clock: () => now++ });
    const o = d.cont({ maxMs: 2 });
    ok(o.stop === 'paused' && o.regs.insns <= 3000000, `maxMs over the loop with a request pending: ${o.stop} after ${o.regs.insns}`);
  }
  // d1 passes of the loop with the request pending, then the mask opened: the interrupt taken
  for (const time of [undefined, null]) {
    const go = (n, budget) => {
      // mov n,d1; L: or 0,psw; nop x3; add -1,d1; bne L; or 0x0F00,psw; nop...; the handler: inc d2; bra . at the end
      const m = start([...PEND, ...IMM(0x400), ...ST(IVAR2), 0x85, n, ...ORPSW(0), NOP, NOP, NOP, 0x29, 0xFF, 0xC9, 0xF7, ...ORPSW(0x0F00), ...Array(8).fill(NOP), ...SELF], { time });
      m.dbgWrite(HANDLER, Uint8Array.from([0x48, NOP, ...SELF]));
      m.setBreakpoints([HANDLER + 2]);
      let r = m.cont({ budget }), slices = 1;
      while (r === 'paused' && slices < 5000) { r = m.resume({ budget }); slices++; }
      const sp = m.getRegs()[8];
      return { r, slices, state: js([m.lastStop(), [...m.getRegs()], [...m.dbgRead(sp, 8)], m.devices.clock.t]), pc: m.getRegs()[9], insns: m.getRegs()[15] };
    };
    const whole = go(40, Infinity), longer = go(41, Infinity);
    ok(whole.pc === HANDLER + 2 && whole.insns > 240, `the interrupt taken once the mask opens: pc 0x${whole.pc.toString(16)} after ${whole.insns}`);
    ok(whole.state !== longer.state, 'control: a loop one pass longer is told apart');
    for (const b of [1, 3, 7, 100]) {
      const s = go(40, b);
      ok(s.state === whole.state && s.slices >= Math.floor(whole.insns / b), `slices of ${b} (${time === null ? 'lab' : 'machine'} time) end as one continue: ${s.slices} slices, ${s.r}\n${s.state}\n${whole.state}`);
    }
  }
  return t;
}

// Core 0 at P0 and core 2 at P2 on a blank image, 1,000 instructions a turn
const P2 = 0xA3020000, OUT = 0xA3000800, OUT2 = 0xA3000900, BANK2 = 0x99B00000, SP2 = 0x50002800;
const INCLOOP = [0x44, 0xCA, 0xFF];                                       // inc d1; bra back to it
const W = [{ id: 'w', lo: OUT, hi: OUT + 4, kind: 2, stop: true }];
const nops = (n) => Array(n).fill(NOP);
export function coreWatchUnits() {
  const t = tester(), { ok } = t;
  const build = (time, c0, c2, { psw2 = 0, psw0 = 0, halts = [], more = [], write = [] } = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more, quantum: 1000 }, ...(time === null ? { time } : {}) });
    m.dbgWrite(0x89A00008, Uint8Array.from([2, 0, 0, 0]));
    m.dbgWrite(P0, Uint8Array.from(c0)); m.dbgWrite(P2, Uint8Array.from(c2));
    for (const [a, b] of write) m.dbgWrite(a, Uint8Array.from(b));
    const r = m.getRegs(); r[8] = 0xA2200000; r[9] = P0; r[10] = psw0; r[15] = 0; m.setRegs(r);
    for (const n of [2, ...more]) { m.cores.start(P2, psw2, { halts }, n); m.cores.regs(n)[8] = SP2; }
    m.cores.interleave = true;
    return m;
  };
  const u32 = (m, a) => new DataView(m.dbgRead(a, 4).slice().buffer).getUint32(0, true);
  const cores = (m) => Object.keys(m.cores.ctx).map(Number).filter((n) => n !== 0);
  // everything of the run but the number of core switches, one pair more at each cut
  const state = (m) => js([[...m.getRegs()], cores(m).map((n) => [{ ...m.cores.state(n), switches: 0 }, [...m.cores.regs(n)]]), [...m.dbgRead(OUT, 0x200)], m.devices.clock.t]);
  // the run to n instructions of core 0, going on from every watch stop -> {hits, state}
  const go = (m, n, at = () => {}) => {
    const hits = [];
    let r = m.cont({ budget: n });
    while (r === 'watch' && hits.length < 1000) {
      hits.push(m.watchHit()); at(m);
      const left = n - m.getRegs()[15];
      if (left <= 0) return { hits, state: state(m) };
      r = m.cont({ budget: left });
    }
    if (m.paused()) m.halt();
    return { hits, state: state(m), r };
  };
  for (const time of [undefined, null]) {
    const T = time === null ? 'lab time' : 'machine time';
    const st = (v, a = OUT) => [...IMM(v), ...ST(a)];
    // core 2 stores first, core 0 at its instruction 3002: each is a stop of its own, core 2's after its store
    {
      const c0 = [...nops(3000), ...st(7), ...INCLOOP], c2 = [...nops(100), ...st(5), ...INCLOOP];
      const m = build(time, c0, c2);
      m.setWatchpoints(W);
      const r = m.cont({ budget: 10000 }), h = m.watchHit(), s2 = m.cores.state(2);
      ok(r === 'watch' && m.lastStop().kind === 'watch' && h?.core === 2 && h.pc === P2 + 106 && h.value === 5 && h.insns === 101, `${T}: core 2's store stops the continue: ${r} ${js(h)}`);
      ok(s2.pc === P2 + 112 && s2.insns === 102 && m.cores.regs(2)[0] === 5 && u32(m, OUT) === 5 && m.getRegs()[15] === 1000, `${T}: right after the store, core 0 at its quantum: ${js(s2)}, core 0 ${m.getRegs()[15]}`);
      if (time !== null) ok(m.devices.clock.t === 2 * 1102, `${T}: the lab clock at the stop ${m.devices.clock.t}`);
      if (m.paused()) m.halt();
      const r2 = m.cont({ budget: 10000 }), h2 = m.watchHit(), g = m.getRegs();
      if (m.paused()) m.halt();
      ok(r2 === 'watch' && h2?.core === 0 && h2.value === 7 && h2.pc === P0 + 3006 && g[15] === 3002, `${T}: then core 0's own store: ${r2} ${js(h2)} insns ${g[15]}`);
      ok(m.cores.state(2).insns === 3000, `${T}: core 2's cut turn went on to its end: ${m.cores.state(2).insns}`);
    }
    // a store a pass on both cores and on a third, all stops gone on from, against the run without the watchpoint
    {
      const loop = (n, v) => [...IMM(v), ...nops(n), ...ST(OUT), 0x44, 0xCA, 0x100 - n - 7];
      const mk = () => build(time, loop(70, 7), loop(90, 5), { more: [3] });
      const plain = go(mk(), 5500), longer = go(mk(), 5501), m = mk();
      m.setWatchpoints(W);
      const x = go(m, 5500), by = (n) => x.hits.filter((h) => h.core === n).length;
      ok(x.state === plain.state && by(0) > 50 && by(2) > 40 && by(3) > 40, `${T}: gone on from ${x.hits.length} stops (${by(0)}, ${by(2)}, ${by(3)}) as unwatched\n${x.state}\n${plain.state}`);
      ok(longer.state !== plain.state, `${T}: control: a run 1 instruction longer is told apart`);
      // a snapshot at a stop inside the turns, with the rest of them in it
      const s = mk();
      s.setWatchpoints(W);
      while (s.watchHit()?.core !== 2 && s.getRegs()[15] < 3000) { s.cont({ budget: 1000 }); if (s.paused()) s.halt(); }
      const snap = s.snapshot(), n = s.getRegs()[15];
      s.setWatchpoints([]);
      const a = go(s, 5500 - n).state;
      s.restore(snap);
      const b = go(s, 5500 - n).state;
      ok(a === b && a === plain.state, `${T}: a snapshot at core 2's hit, restored, goes on as the run`);
    }
    // the rest of the cut turn raises a request for core 0, which core 0 takes where the unwatched run does; one the
    // debugger raises at the stop is taken before core 0's next instruction
    {
      const IPI0 = [...IMM(4), ...ST(BANK0 + 0x510), ...IMM(8), ...ST(BANK0 + 0x808)];
      const c0 = [...IMM(0x400), ...ST(IVAR2), ...INCLOOP], c2 = [...st(5), ...nops(20), ...IPI0, ...INCLOOP];
      const mk = () => build(time, c0, c2, { psw0: 0x0F00, write: [[HANDLER, [0x48, 0xCA, 0xFF]]] });
      const plain = go(mk(), 1500), m = mk();
      m.setWatchpoints(W);
      const x = go(m, 1500);
      ok(x.hits.length === 1 && x.hits[0].core === 2 && x.state === plain.state && m.getRegs()[2] > 200, `${T}: a request the rest of the turn raises: ${js(x.hits)} d2 ${m.getRegs()[2]}\n${x.state}\n${plain.state}`);
      const p = build(time, [...PEND, ...IMM(0x400), ...ST(IVAR2), ...INCLOOP], [...st(5), ...INCLOOP], { write: [[HANDLER, [0x48, 0xCA, 0xFF]]] });
      p.setWatchpoints(W);
      p.cont({ budget: 5000 }); if (p.paused()) p.halt();
      const core = p.watchHit()?.core, d1 = p.getRegs()[1], g = p.getRegs();
      g[10] = 0x0F00; p.setRegs(g);
      p.cont({ budget: 10 }); p.halt();
      ok(core === 2 && p.getRegs()[1] === d1 && p.getRegs()[2] === 5, `${T}: the PSW opened at the stop: the pending request first (d1 ${d1} -> ${p.getRegs()[1]}, d2 ${p.getRegs()[2]})`);
    }
    // an interrupt entry of core 2's: the stores below its stack pointer
    {
      const c2 = [...IMM(0x400), ...ST(IVAR2), ...IMM(4), ...ST(BANK2 + 0x510), ...IMM(8), ...ST(BANK2 + 0x808), ...INCLOOP];
      const mk = () => build(time, INCLOOP, c2, { psw2: 0x0F00, write: [[HANDLER, [0x48, 0xCA, 0xFF]]] });
      const plain = go(mk(), 3000), m = mk();
      m.setWatchpoints([{ id: 'pc slot', lo: SP2 - 4, hi: SP2, kind: 2, stop: true }]);
      let pc = null;
      const x = go(m, 3000, (y) => { pc ??= y.cores.state(2).pc; });
      ok(x.hits.length === 1 && x.hits[0].core === 2 && pc === HANDLER && x.state === plain.state, `${T}: core 2's interrupt entry: ${js(x.hits)}, core 2 at 0x${pc?.toString(16)}\n${x.state}\n${plain.state}`);
    }
    // the instruction after the hit faults: the hit is reported, then the rest of the turn parks the core
    {
      const m = build(time, INCLOOP, [...st(5), ...ST(0x40000000)]);
      m.setWatchpoints(W);
      const x = go(m, 3000);
      ok(x.hits.length === 1 && m.cores.state(2).parked?.startsWith('core 2 fault') && x.r === 'paused', `${T}: a fault after the hit: ${js(x.hits)} ${m.cores.state(2).parked}`);
    }
    // one instruction that hits and then faults: movm [d2,d3],(sp) with the second word below core 2's local RAM
    {
      const m = build(time, INCLOOP, [0xCF, 0xC0, ...INCLOOP]);
      m.cores.regs(2)[8] = 0x50000004;
      m.setWatchpoints([{ id: 'm', lo: 0x50000000, hi: 0x50000004, kind: 2, stop: true }]);
      const x = go(m, 3000);
      ok(x.hits.length === 1 && x.hits[0].core === 2 && m.cores.state(2).parked?.startsWith('core 2 fault') && x.r === 'paused', `${T}: a hit and a fault of one instruction: ${js(x.hits)} ${m.cores.state(2).parked}`);
    }
    // turns outside a continue: nobody holds them, so they run whole and the next continue ends with the hit
    {
      const m = build(time, INCLOOP, [...st(5), ...st(6), ...INCLOOP]);
      m.setWatchpoints(W);
      const r = m.cores.idleTurn(100, 2), n0 = m.getRegs()[15], c = m.cont({ budget: 500 }), h = m.watchHit();
      ok(r.kind === 'limit' && m.cores.state(2).insns === 100 && c === 'watch' && h?.core === 2 && h.value === 5 && m.getRegs()[15] === n0, `${T}: a hit in an idle turn: ${js(r)}, then ${c} ${js(h)}`);
      if (m.paused()) m.halt();
      ok(m.cont({ budget: 500 }) === 'paused' && m.watchHit() === null, `${T}: reported once`);
      m.halt();
      // held by onWatch, right after each store
      const x = build(time, INCLOOP, [...st(5), ...st(6), ...INCLOOP]), held = [];
      x.setWatchpoints(W);
      x.cores.onWatch = (w) => held.push([w.core, w.value, x.cores.cur, x.cores.state(2).insns, u32(x, OUT)]);
      const rx = x.cores.idleTurn(100, 2), late = x.cont({ budget: 500 });
      ok(js(held) === '[[2,5,0,2,5],[2,6,0,4,6]]' && rx.kind === 'limit' && x.cores.state(2).insns === 100 && late === 'paused', `${T}: held: ${js(held)}, ${js(rx)}, then ${late}`);
      x.halt();
    }
  }
  // a woken core's turn (A-COREWAKE): core 2 halts, core 0's IPI wakes it, its handler stores
  {
    const HALT = P2 + 12;
    const c0 = [...nops(1500), ...IMM(4), ...ST(BANK2 + 0x510), ...IMM(8), ...ST(BANK2 + 0x808), ...INCLOOP];
    const mk = () => build(undefined, c0, [...IMM(0x400), ...ST(IVAR2), NOP, 0xCA, 0xFF], { psw2: 0x0F00, halts: [HALT], write: [[HANDLER, [...IMM(9), ...ST(OUT), ...INCLOOP]]] });
    const p = mk(), plain = go(p, 4000), wakes = p.timeState().wakes, m = mk();
    m.setWatchpoints(W);
    const x = go(m, 4000, (y) => { ok(y.getRegs()[15] < 1510 && y.cores.state(2).pc === HANDLER + 12, `the woken core's stop: core 0 at ${y.getRegs()[15]}, core 2 at 0x${y.cores.state(2).pc.toString(16)}`); });
    ok(wakes === 1 && x.hits.length === 1 && x.hits[0].core === 2 && x.state === plain.state, `a woken turn's hit: ${js(x.hits)}\n${x.state}\n${plain.state}`);
  }
  // the debugger's outcome and a log entry name the core
  {
    const m = build(undefined, INCLOOP, [...st0(5), ...st0(6, OUT2), ...INCLOOP]), d = new Debugger({ m });
    d.watch([{ id: 's', lo: OUT, len: 4 }, { id: 'l', lo: OUT2, len: 4, action: 'log' }]);
    const o = d.cont({ budget: 3000 });
    if (m.paused()) m.halt();
    ok(o.stop === 'watch' && o.watch.core === 2 && o.regs.pc >= P0 && o.regs.pc < P0 + 3, `Debugger.cont: ${js(o)}`);
    d.cont({ budget: 3000 }); d.halt();
    const log = d.watchLog();
    ok(log.length === 1 && log[0].core === 2 && log[0].value === 6, `the log: ${js(log)}`);
  }
  {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0 });
    m.dbgWrite(P0, Uint8Array.from([...st0(5), ...SELF]));
    const r = m.getRegs(); r[9] = P0; r[10] = 0; m.setRegs(r);
    m.setWatchpoints(W);
    ok(m.cont({ budget: 100 }) === 'watch' && !('core' in m.watchHit()), 'without the cores option a record names no core');
  }
  return t;
}
const st0 = (v, a = OUT) => [...IMM(v), ...ST(a)];

export async function coreWatchSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const WORDS = ['mem:0x97f0010c:4:w', 'mem:0x97f00110:4:w'], CORES = ['core:1', 'core:2', 'core:3'];
  const flow = async (kind, last = 60) => {
    const stops = [], recs = [];
    let s = null, asked = false;
    // a stop's tokens: the core that made the access, then on
    const atStop = (rec) => {
      if (asked) { stops.at(-1).core = recs.at(-1).core; asked = false; return 'resume'; }
      stops.push({ ...rec.stopped, during: s.player.live.at.during });
      asked = true;
      return `core:${rec.stopped.watch.core}`;
    };
    s = await openSession({ model: 'E143', noCard: true, nvram: 'off', atStop, onRecord: (r) => recs.push(r) });
    const steps = ['wait:60', 's1:down', 'wait:60', 's1:up', `wait:${last}`, ...CORES];
    for (const w of kind === null ? [] : WORDS) s.step(`${kind}:${w}`);
    const ends = steps.map((x) => { const r = s.step(x); return [x, r.ok, r.lab_ns, r.frame, r.core ? { ...r.core, state: { ...r.core.state, switches: 0 }, status: { ...r.core.status, switches: 0 } } : null]; });
    const sum = s.close();
    return { stops, ends: js(ends), hits: recs.flatMap((r) => r.hits ?? []), counts: sum.traces?.counts ?? {}, ok: sum.ok };
  };
  const tr = await flow('trace'), br = await flow('break'), longer = await flow(null, 70);
  const total = Object.values(tr.counts).reduce((a, b) => a + b, 0), turn = br.stops.filter((x) => x.during === 'turn').length;
  ok(tr.ok && br.ok && br.stops.length === total && total > 100 && turn > 0, `a stop for each hit: ${br.stops.length} stops (${turn} at the idle point), ${js(tr.counts)}`);
  const key = (core, addr, pc, value, ns) => `${core} ${addr} ${pc} ${value} ${ns}`;
  const at = new Set(br.stops.map((x) => key(x.watch.core, x.watch.addr, x.watch.pc, x.watch.value, x.lab_ns)));
  const miss = tr.hits.filter((h) => !at.has(key(h.core, h.addr, h.pc, h.value, h.lab_ns + 2)));       // its instruction's 2 ns
  ok(tr.hits.length > 100 && miss.length === 0, `each stop right after its hit: ${miss.length} of ${tr.hits.length} not (${js(miss[0])})`);
  const off = br.stops.filter((x) => !(x.core.core === x.watch.core && x.core.state.insns > 0 && x.watch.core !== 0 && x.watch.core === (x.watch.addr === '0x97f0010c' ? 2 : 3)));
  ok(off.length === 0, `the stop names the core that wrote: ${js(off[0])?.slice(0, 600)}`);
  const diff = [...br.ends].findIndex((c, i) => c !== tr.ends[i]);
  ok(br.ends === tr.ends, `the flow after the stops is the traced one: ${br.ends.slice(Math.max(0, diff - 200), diff + 200)} | ${tr.ends.slice(Math.max(0, diff - 200), diff + 200)}`);
  const column = (r, k) => js(JSON.parse(r.ends).map((x) => x[k]));             // (the token differs by itself, a still screen's frames do not)
  for (const [what, k] of [['lab times', 2], ['core records', 4]]) ok(column(longer, k) !== column(tr, k), `control: the ${what} tell a flow 10 ms longer apart`);
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0;
  const only = process.argv.includes('--units');
  for (const [name, f] of [['budgeted continues', budgetUnits], ['watchpoints and the other cores', coreWatchUnits], ...(only ? [] : [['E143: stops at the other cores\' stores', coreWatchSession]])]) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
