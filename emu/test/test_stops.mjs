#!/usr/bin/env node
// The hooks' stop list and the breakpoints changed by their differences (src/lab/hle.mjs changedList, src/lab/sim.mjs
// _bpChange, src/core/interp.mjs changeBreakpoints), no firmware needed: random hooks set, set again and taken out, the
// end of the call among the stops and other cores' turns between, each time against the list sorted anew and the
// breakpoints set as a whole. The control: a difference that is not told leaves the two apart.
//   node emu/test/test_stops.mjs
import { fileURLToPath } from 'node:url';
import { HookMap, changedList } from '../src/lab/hle.mjs';
import { Simulator } from '../src/lab/sim.mjs';
import * as I from '../src/core/interp.mjs';

export function stopTests(rounds = 4000) {
  const bad = [], sorted = (it) => [...it].sort((a, b) => a - b), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let checks = 0, x = 0x2468ace1, whole = 0, few = 0, kept = 0;
  const rnd = (n) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; };
  const ok = (cond, what) => { checks++; if (!cond && bad.length < 20) bad.push(what); };
  // pcs whose low 16 bits, the filter's index (BPH), are often another's too
  const pc = () => (0x60020000 + rnd(3) * 0x10000 + rnd(40) * 2) >>> 0;
  const marks = () => { const m = new Set(); I.BPH.forEach((v, i) => { if (v) m.add(i); }); return sorted(m); };
  const other = { bp: [0x60030004, 0x70000000], watch: -1, lookedPc: -1, lookedN: -1 };
  const sim = { _bpRef: null, _bpDebug: null, debug: null, breakpoints: new Set(), m: { setBreakpoints: I.setBreakpoints, changeBreakpoints: I.changeBreakpoints } };
  const hooks = new HookMap([[0x60020010, 0], [0x60030010, 0]]);
  let list = sorted(hooks.keys());
  hooks._keys = [];
  I.setWatch(0x60020002);
  for (let i = 0; i < rounds; i++) {
    for (let n = rnd(8) === 0 ? rnd(30) : 1 + rnd(2); n > 0; n--) { const k = pc(); if (rnd(2)) hooks.set(k, i); else hooks.delete(k); }
    const now = hooks._keys === null ? sorted(hooks.keys()) : changedList(list, hooks._keys, hooks);
    ok(same(now, sorted(hooks.keys())), `round ${i}: the list differs from the hooks sorted anew`);
    if (now === list) kept++;
    list = now; hooks._keys = [];
    const done = rnd(20) ? 0xa2100007 : pc(), stops = hooks.has(done) ? list : list.concat(done);
    if (Simulator.prototype._bpChange.call(sim, stops)) few++; else { whole++; Simulator.prototype.break_at.call(sim, stops); }
    sim._bpRef = stops;
    const want = sorted(new Set(stops.map((v) => v | 0)));
    ok(same(sorted(I.BP), want) && same(sorted([...sim.breakpoints].map((v) => v | 0)), want), `round ${i}: the breakpoints are not the stops`);
    ok(same(marks(), sorted(new Set([...stops.map((v) => v & 0xffff), 0x60020002 & 0xffff]))), `round ${i}: the filter's marks are not the stops' and the watched pc's`);
    if (rnd(3) === 0) {                                  // another core's turn: its breakpoints, then these again
      const zero = I.coreInterp();
      I.setCoreInterp(other);
      ok(same(sorted(I.BP), other.bp), `round ${i}: the other core's breakpoints`);
      I.setCoreInterp(zero);
      ok(same(sorted(I.BP), want), `round ${i}: the breakpoints after another core's turn`);
      // a kept list of an earlier state is still that state after a change (a snapshot's)
      const p = pc(), had = I.BP.has(p | 0);
      I.changeBreakpoints(had ? [] : [p], had ? [p] : []);
      I.setCoreInterp(zero);
      ok(same(sorted(I.BP), want), `round ${i}: a kept list changed with the breakpoints`);
    }
  }
  ok(few > rounds / 2 && whole > 10 && kept > 10, `${few} changed by the difference, ${whole} as a whole, ${kept} lists kept: want all three`);
  hooks._keys = []; hooks.set(0x60050000, 1); hooks._keys.length = 0;
  ok(!same(changedList(list, hooks._keys, hooks), sorted(hooks.keys())), 'the control: a hook nobody told of is in the list');
  I.setWatch(-1); I.setBreakpoints([]);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = stopTests();
  console.log(`the stops changed by their differences: ${r.checks - r.bad.length}/${r.checks}`);
  for (const b of r.bad) console.log('  ' + b);
  process.exit(r.bad.length ? 1 : 0);
}
