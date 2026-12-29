// The strobe's trigger unit (src/dev/stbunit.mjs; docs/hle-gaps/4.7.md 4.7.74), the X contact's timer and pulse generator.
//   stbUnitUnits     (no firmware; bin/test-pure.mjs too) the registers as storage and what the unit refuses; a light: its
//                    end's bit for each output, its time from the two delays and the width, the interrupt by the enable, a
//                    write of 1 that clears; a light from edge to edge; a train's length; the stop; the named refusals of
//                    a source that nothing gives
//   stbUnitSession   (firmware; OM_EMU_MODEL: E143 by default, E146, E147) after the start the X contact is enabled and the
//                    unit closed; clock 105 by the firmware's own query is the unit's rate; the firmware's executor sends a
//                    light by the source "now" to the shoe, to the terminal and to both: one IRQ 10 for each end, one call
//                    of the request's callback, and the unit closed again; the trains of a wireless commander, four and six
//                    pulses. The controls: with IRQ 10 left out the callback never comes; a light on the X contact, which
//                    the lab's shutter does not give, is refused by name
//   node emu/test/test_stbunit.mjs [units|session]     (both; OM_EMU_MODEL=E143 | E146 | E147)
import { fileURLToPath } from 'node:url';
import { partNamed } from './testrun.mjs';
import { Clock } from '../src/dev/timer.mjs';
import { StbUnit, STB_REGS } from '../src/dev/stbunit.mjs';
import { BUS } from '../src/core/mem.mjs';

export const STBUNIT_BODIES = ['E143', 'E146', 'E147'];
const J = JSON.stringify;
function tester() {
  const t = { bad: [], checks: 0, note: '' };
  t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); };
  return t;
}
const CLOCK = { select: 0x98800118, halve: 0x98800108, divider: 0x98800038, hz: 48000000 };
const WIDTH = { 1: 0x14, 2: 0xA0, 4: 0xA4 };

let page = 0x8F100000;              // a page each: the regions stay in the page table of the process
function rig(words = {}) {
  let line = false;
  const errs = [], driven = [], clock = new Clock(), intc = { drive: (n) => driven.push(n), setLine: (n, on) => { line = on; } };
  const u = new StbUnit({ stderr: (l) => errs.push(l) }, clock, intc, { base: (page += 0x1000), size: 0x1000, irq: 10, clock: CLOCK }, (a) => words[a] ?? 0);
  const guard = (f) => { try { return f() ?? 'ok'; } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  const w = (o, v, size = 4, dbg = false) => guard(() => u.write(o, v, size, dbg)), r = (o, size = 4, dbg = false) => guard(() => u.read(o, size, dbg));
  // a light as the driver sets it up and arms it (0x501b3f3e, 0x501b41da)
  const light = ({ outputs, source = 0, one = 1, end = 0, delay = 0, end_delay = delay, width = 6 }) => {
    w(0x2c, 0); w(0x30, 0); w(8, 0x111);
    w(0x10, outputs | source << 4 | one << 12 | end << 16);
    w(0x18, 0); w(0x1c, delay); w(0x20, end_delay);
    for (const [k, o] of Object.entries(WIDTH)) w(o, outputs & k ? width : 1);
    w(0xc, r(0xc) | 0x110);
    const arm = [0x10000, 1, 0x10, 0x100, 0x1000], got = [w(0x30, arm[source] ?? 1)];
    if (!one) got.push(w(0x30, arm[source] | [1, 0x10000, 0x1000][end]));
    if (source === 0) got.push(w(0x2c, 1));
    return got.find((x) => x !== 'ok') ?? 'ok';
  };
  return { u, clock, errs, driven, w, r, light, line: () => line };
}

export function stbUnitUnits() {
  const t = tester(), { ok } = t, TICK = 2e9 / 12e6;
  {
    const x = rig();
    ok(J(x.driven) === '[10]' && STB_REGS.every((o) => x.r(o) === 0) && STB_REGS.filter((o) => ![8, 0x2c, 0x30, 0x50].includes(o)).every((o) => x.w(o, 0x1234) === 'ok' && x.r(o) === 0x1234), 'every register keeps what is written');
    ok([x.r(0x40), x.w(0x40, 0), x.r(0xac), x.r(8, 2), x.w(0x24, 0, 2), x.w(0x24, 0, 4, true)].every((v) => v === 'BUS') && x.errs.length === 5 && x.r(0x24, 4, true) === 0x1234, `another register, a halfword and a debugger's write are bus errors: ${x.errs.length} lines`);
  }
  // one pulse, by the source "now"
  for (const [outputs, ends] of [[1, [0x10]], [2, [0x10]], [4, [0x100]], [3, [0x10]], [6, [0x10, 0x100]]]) {
    const x = rig(), delay = 12000, width = 24000, at = Math.round((delay + width) * TICK);
    ok(x.light({ outputs, delay, width }) === 'ok' && x.r(8) === 0 && !x.line(), `outputs ${outputs}: started, no end yet`);
    x.clock.advance(at - 1, false);
    const before = [x.r(8), x.line()];
    x.clock.advance(at, false);
    ok(J(before) === '[0,false]' && x.r(8) === ends.reduce((a, b) => a | b) && x.line(), `outputs ${outputs}: the end at ${at} ns: ${J(before)}, then ${x.r(8).toString(16)}`);
    ok(J(x.u.lights.map((l) => [l.t_ns, l.end_ns, l.outputs])) === J(ends.map((e) => [delay * TICK, at, e === 0x100 ? 4 : outputs & 3])), `outputs ${outputs}: the lights ${J(x.u.lights)}`);
    x.w(8, ends[0]);
    ok(x.r(8) === (ends[1] ?? 0) && x.line() === ends.length > 1, `outputs ${outputs}: a write of ${ends[0].toString(16)} clears that bit alone: ${x.r(8).toString(16)}, line ${x.line()}`);
  }
  {
    const x = rig();
    x.light({ outputs: 2 }); x.w(0xc, 0); x.clock.advance(1e6, false);
    const off = x.line();
    x.w(0xc, 0x10);
    ok(!off && x.line() && x.r(8) === 0x10, 'without the enable the end keeps its bit and raises no interrupt');
    x.w(8, 0x10); x.light({ outputs: 2, width: 1000 }); x.w(0x2c, 0); x.w(0x30, 0); x.clock.advance(1e9, false);
    ok(x.r(8) === 0 && x.u.light === null && x.u.lights_n === 1, 'a light stopped has no end');
  }
  // from curtain to curtain (super FP: 0x501b0d63), with edges somebody gives
  {
    const x = rig(), fp = { outputs: 2, source: 3, one: 0, end: 0, delay: 3000, width: 12000 };
    ok(x.light(fp) === 'BUS' && /armed on the source 3 \(s3\): nothing in the lab gives its edge/.test(x.errs.at(-1)), `a source that nothing gives is refused by name: ${x.errs.at(-1)}`);
    x.u.edges = new Set([1, 3]);
    ok(x.light(fp) === 'ok', 'armed where its edges come');
    x.clock.advance(1e6, false); x.u.edge(1);
    ok(x.u.light.start_ns === null, 'the end\'s edge before the start\'s does nothing');
    x.u.edge(3);
    x.clock.advance(5e6, false); x.u.edge(1); x.clock.advance(9e6, false);
    ok(J(x.u.lights.map((l) => [l.t_ns, l.end_ns])) === J([[1e6 + 500e3, 5e6 + 500e3 + 2e6]]) && x.r(8) === 0x10, `a light of 4 ms and the width: ${J(x.u.lights)}`);
    const c = rig(), counter = { outputs: 2, source: 4, width: 6 };
    c.u.edges = new Set([4]);
    ok(c.light(counter) === 'BUS' && /row time is not known/.test(c.errs.at(-1)), `the counter without a row's time: ${c.errs.at(-1)}`);
    c.u.row_ns = 2000; c.w(0x38, 100); c.w(0x3c, 6);
    ok(c.light(counter) === 'ok', 'the counter armed'); c.u.edge(4); c.clock.advance(1e9, false);
    ok(c.u.lights.at(-1).t_ns === 201000 && c.u.lights.at(-1).end_ns === 202000, `100 rows of 2 us and 1 us: ${J(c.u.lights)}`);
  }
  // a train: gaps and widths of eight periods, each one less than its count (0x501b10e3)
  {
    const x = rig(), pulses = [[5000, 14], [5400, 14], [5000, 15], [5000, 15]];
    pulses.forEach(([gap, width], k) => x.w(0x54 + 4 * k, (Math.round(gap * 1.5) - 1) | (Math.round(width * 1.5) - 1) << 16));
    x.w(0xc, 1); x.w(0x50, 4 << 4 | 1);
    const us = pulses.flat().reduce((a, b) => a + b, 0);
    x.clock.advance((us - 2) * 1e3, false);
    const before = x.r(8);
    x.clock.advance((us + 2) * 1e3, false);
    ok(before === 0 && x.r(8) === 1 && x.line() && x.r(0x50) === 4 << 4 && x.u.lights.at(-1).train.length === 4, `the train of ${us} us: ${before}, ${x.r(8)}, ${J(x.u.lights.at(-1))}`);
    ok(x.w(0x50, 7 << 4 | 1) === 'BUS' && x.w(0x50, 1) === 'BUS', 'a train of 7 pulses and one of none are refused');
  }
  // what is refused at a start
  const no = (set, re) => { const x = rig(set.words); for (const [o, v] of Object.entries(set.w ?? {})) x.w(Number(o), v); const r = set.go ? set.go(x) : x.light(set.light ?? { outputs: 2 }); ok(r === 'BUS' && re.test(x.errs.at(-1) ?? ''), `${re}: ${r}, ${x.errs.at(-1)}`); };
  no({ w: { 0x70: 1 } }, /a word not seen: the pattern 1/);
  no({ light: { outputs: 0 } }, /no output/);
  no({ words: { 0x98800118: 2 } }, /clock 105's source is not known/);
  no({ go: (x) => x.w(0x2c, 1) }, /a start with nothing armed/);
  no({ light: { outputs: 2, source: 5 } }, /a light from the source 5/);
  const fast = rig({ 0x98800108: 1, 0x98800038: 1 });
  ok(fast.u.hz() === 12000000 && rig({ 0x98800038: 2 }).u.hz() === 4000000, 'clock 105 by its words');
  return t;
}

// The driver's functions by the unit's IRQ, its attach `mov 10,d0; clr d1; mov HANDLER,a0; call` (E143 0x501b3a87), and
// the executor's by the train's set-up (0x501b1719), whose first bytes each image has once; the others at E143's
// distances from these two, the code being the same on the three bodies but for its addresses
const DRIVER = { at: '800a04fcdc', from: 0x501B3A87, fns: { handler: 0x501B43A6, train_start: 0x501B4304, returns1: 0x501B3A66 } };
const EXECUTOR = { at: '4320f1d1290a46245c2404f0745f2008', from: 0x501B1719, fns: { train: 0x501B1719, executor: 0x501B1B7D } };
async function open() {
  const x = await (await import('./test_shoeflash.mjs')).open(), { lab } = x, u = lab.sim.m.devices.stbunit, fn = {};
  const b = Buffer.from(lab.image.buffer, lab.image.byteOffset, lab.image.length);
  for (const { at, from, fns } of [DRIVER, EXECUTOR]) {
    const p = Buffer.from(at, 'hex'), k = b.indexOf(p);
    if (k < 0 || b.indexOf(p, k + 1) >= 0) throw new Error(`${x.M}: ${at} is not in the image once`);
    for (const [n, a] of Object.entries(fns)) fn[n] = 0x50000000 + k - from + a;
  }
  // clock 105's query, which the time's division calls, `mov 105,d0; call` (0x501b443c)
  const q = b.indexOf(Buffer.from('8069dd', 'hex'), fn.handler - 0x50000000) + 2;
  fn.clock = 0x50000000 + q + b.readInt32LE(q + 1);
  return { ...x, u, fn };
}

export async function stbUnitSession() {
  const t = tester(), { ok } = t, x = await open(), { M, lab, u, fn } = x, sim = lab.sim;
  const { MALLOC, runtime } = await import('../src/lab/hle.mjs'), { ATTACH, HANDLER_TABLE } = await import('../src/lab/irq.mjs');
  const words = (at, list) => { for (const [o, v] of Object.entries(list)) sim.write(at + Number(o), new Uint8Array(Uint32Array.of(v).buffer)); };
  const halves = (at, list) => { for (const [o, v] of Object.entries(list)) sim.write(at + Number(o), new Uint8Array(Uint16Array.of(v).buffer)); };
  const called = [], irqs = [];
  lab.observe(fn.returns1, (l, r) => called.push({ t_ns: l.lab_time(), d0: r.d0 & 0xFFFF, a0: r.a0 >>> 0 }), 'obs-the test\'s callback');
  lab.observe(fn.handler, (l) => irqs.push(l.lab_time()), 'obs-the unit\'s interrupt');
  const mem = lab.call(MALLOC, { d0: 512 }).d0 >>> 0 || lab.call(MALLOC, { d0: 512 }).a0 >>> 0;
  sim.write(mem, new Uint8Array(512));
  const R = mem, C = mem + 0x40, T = mem + 0x60, S = mem + 0x80;
  // the executor's request (0x501b04cc..0x501b1d57): the callback, the curtain (0 the first) and the control (0), the timing, the light's settings
  const request = (command, select, second = 1) => {
    halves(R, { 0: command, 24: 0, 28: 0 }); words(R, { 4: runtime(fn.returns1), 12: C, 16: T, 20: S });
    halves(C, { 0: second, 2: 0 });
    halves(S, { 0: 1000, 2: 2000, 4: 2000, 16: 0, 18: select, 20: select }); words(S, { 40: 0 });
    return R;
  };
  const fire = (select) => { called.length = 0; irqs.length = 0; const n = u.lights_n; lab.call(fn.executor, { a0: request(0x701, select) }, null, null, 200000); x.idle(20); return { called: [...called], irqs: irqs.length, lights: u.lights.slice(u.lights.length - (u.lights_n - n)), open: u.read(0, 4, true) }; };
  const quiet = x.pl.stand_ins_in_use();
  try {
    ok(u.read(0x24, 4, true) === 1 && u.read(0, 4, true) === 1 && u.read(4, 4, true) === 1, `${M}: after the start the X contact is enabled and the unit closed: ${J(u.status())}`);
    ok(lab.kernel.errors.every(([c]) => (c >>> 16) !== 0x2300) && sim.u32(HANDLER_TABLE + 40) === runtime(fn.handler), `${M}: IRQ 10's handler is attached: ${sim.u32(HANDLER_TABLE + 40).toString(16)}`);
    ok(u.hz() === lab.call(fn.clock, { d0: 105 }, null, null, 200000).d0, `${M}: clock 105 is ${u.hz()} Hz by the unit and by the firmware's query`);
    // the shoe (2), the terminal (8), both, and the X contact without a flash (4, the shoe's output, 0x501b0fb2..0x501b0fd4)
    // (E147's executor has no branch for the terminal, 0x501bdda9..0x501bddbd: that camera has none, D)
    const terminal = M !== 'E147', selects = terminal ? [[2, [2]], [4, [2]], [8, [4]], [2 | 8, [2, 4]]] : [[2, [2]], [4, [2]], [2 | 8, [2]]];
    for (const [select, outputs] of selects) {
      const g = fire(select);
      ok(g.called.length === 1 && g.called[0].a0 === R && g.irqs >= 1 && g.irqs <= outputs.length && J(g.lights.map((l) => l.outputs)) === J(outputs) && g.lights.every((l) => l.source === 0 && Math.abs(l.end_ns - l.t_ns - 2e6) < 200) && g.open === 1,
        `${M}: a light of select ${select}: one callback, an end for each output and the unit closed: ${J(g)}`);
      ok(u.read(8, 4, true) === 0 && u.read(0xC, 4, true) === 0 && u.read(0x30, 4, true) === 0, `${M}: select ${select}: the status cleared, no enable, nothing armed: ${J(u.status())}`);
    }
    ok(['S-STBUNIT', 'A-STBUNIT-1'].every((k) => x.pl.stand_ins_in_use().includes(k)) && !quiet.includes('S-STBUNIT'), `${M}: the unit is listed once a light has run`);
    // the control: no interrupt
    const own = u.update;
    u.update = () => {};
    const none = fire(2);
    ok(none.called.length === 0 && none.irqs === 0 && none.lights.length === 1 && none.open === 0 && u.read(8, 4, true) === 0x10, `${M}: without IRQ 10 the callback never comes: ${J(none)}`);
    delete u.update; if (u.update !== own) u.update = own;
    u.update(); x.idle(20);
    ok(called.length === 1, `${M}: given back, it comes: ${called.length}`);
    // the driver's count of a time of the train, us (0x501b10e3, 0x501b4431), as a time again
    const counted = (us, max, rate) => (Math.min(max, Math.floor((rate / 1000 * (us < 2 ? 0 : (us >> 1) - 1) + 2000) / 4000)) + 1) * 8e6 / rate, near = (a, b) => a.flat().every((v, k) => Math.abs(v - b.flat()[k]) < 1e-6);
    // a commander's train, set up by the firmware and started by its driver: channel 1, group A on TTL, 4 and 6 pulses of 14 us
    for (const n of [4, 6]) {
      called.length = 0;
      sim.write(C, Uint8Array.of(0, 0, 1, 8, 8, 0)); halves(C, { 6: 5000, 8: 5000 });
      sim.write(R, new Uint8Array(40)); words(R, { 0: C, 28: runtime(fn.returns1) }); sim.write(R + 8, Uint8Array.of(1));
      for (let k = 0; k < 6; k++) halves(R, { [12 + 2 * k]: 14 });
      sim.write(R + 25, Uint8Array.of(n));
      const lights = u.lights_n;
      lab.call(fn.train, { a0: R }, null, null, 200000);
      lab.call(fn.train_start, null, null, null, 200000);
      x.idle(60);
      const tr = u.lights.at(-1), rate = u.hz(), sum = tr.train?.flat().reduce((a, b) => a + b, 0) * 1e3;
      ok(u.lights_n === lights + 1 && tr.train?.length === n && called.length === 1 && u.read(0, 4, true) === 1 && Math.abs(tr.end_ns - tr.t_ns - sum) < 2 && near(tr.train, [5000, 5500, 5000, 5000, 5000, 0].slice(0, n).map((g) => [counted(g, 8191, rate), counted(14, 255, rate)])), `${M}: a train of ${n} pulses: ${called.length} callbacks, ${J(tr)}`);
      t.note = `the gaps of ${n} pulses ${tr.train?.map(([g]) => g.toFixed(1)).join(', ')} us`;
    }
    // the X contact's edge, which the lab's shutter does not give
    let r = null;
    try { lab.call(fn.executor, { a0: request(0x600, 2, 0) }, null, null, 200000); } catch (e) { r = e.message; }
    ok(r !== null && /armed on the source 1 \(x\)/.test(r), `${M}: a light armed on the X contact is refused by name: ${r?.replace(/om-emu: scpu.*\n/g, '').slice(0, 900)}`);
  } finally { x.pl.close_session(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = process.env.OM_EMU_MODEL ?? 'E143', what = process.argv[2] ?? null;
  partNamed(what, ['units', 'session']);
  const parts = [['units', stbUnitUnits], ['session', stbUnitSession]].filter(([n]) => what === null || n === what);
  let failed = 0;
  for (const [n, f] of parts) {
    const r = await f();
    for (const m of r.bad) console.log(`FAIL ${m}`);
    console.log(`the strobe's trigger unit, ${n}${n === 'units' ? '' : ` (${M})`}: ${r.checks - r.bad.length}/${r.checks} checks${r.note ? `; ${r.note}` : ''}`);
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
