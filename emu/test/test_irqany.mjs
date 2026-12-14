// Interrupt acceptance at any instruction boundary (emu/ARCHITECTURE.md F03, ISA spec 11.6; the only model since the
// TB-layout look model was removed on 2026-12-14). Units: the cases of the removed model's refusals a-e and a few
// more, each accepted at the boundary the one-instruction mode (a look after every instruction) accepts at, unsliced
// and in slices of 1 and 3; on machine time a timer expiry at a slice's end looked at that boundary, also at a
// breakpoint; A-ACCEPT's wait for undefined flags and H-IRQSTUB's wait in the lab's stub code, with the control
// that accepts at once without the stub range; the removed machine option and --irq tb refused. Session: an E143
// play session to the shooting screen, S1 and S2 (a picture on the card) on lab time and on machine time (the
// players' default), the tokens, results, GUI states and frames equal, the gate open anywhere, CPU 0's interrupts
// accepted inside the firmware's tasks, not only at the idle point, H-IRQSTUB reported and H-IRQGATE gone; control:
// the same without H-IRQSTUB takes interrupts inside the stand-ins' code.
//   node emu/test/test_irqany.mjs [--units]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const IMAGE = path.join(REPO, 'unpacked/E143/OLY_E_143_1900_0000_0000.BIN.blk00000000.OE.0100.bin');
const h = (v) => `0x${(v >>> 0).toString(16)}`;

export async function acceptAnyUnits() {
  const S = await import(path.join(REPO, 'emu/src/lab/sim.mjs')), I = await import(path.join(REPO, 'emu/src/lab/irq.mjs'));
  const { BOARD } = await import(path.join(REPO, 'emu/src/fw/board.mjs'));
  const rom = new Uint8Array(fs.readFileSync(IMAGE)), bad = [];
  const le = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  const level = 0x99200000 + 4 * 210, store = [0xfc, 0xdc, ...le(level), 0xfc, 0xce, ...le(1 << 5), 0x68];
  const remap = [0xfc, 0xdc, ...le(0x98100058), 0xfc, 0xce, ...le(0x14161514), 0x68];   // the window to segment 0x14
  const VEC = (BOARD.vector_page | 0xf0f0) >>> 0, SP0 = 0x20100;
  // The run's end: 'accepted at PC' (the vector's break, with the pushed frame {PSW, PC} below SP0) or its stop.
  const run = (machine, { gate, gatePc = 0, pre = false, code, at = 0x1000, insns = 0, stops = [], stub = null, setup = null, limit = 200 }, slice) => {
    const sim = new S.Simulator({ rom, createHash, machine, ...(slice ? { slice } : {}) }, limit);
    sim.write(0x8000 + 4 * 5, new Uint8Array([0xf0, 0xf0]));
    sim.write(VEC, new Uint8Array([0xff]));                       // the level-5 vector: a break
    if (stub) sim.m.setStubCode(stub);
    const intc = new I.IntcDebug(sim);
    intc.set_gate(gate, gatePc);
    intc.set_test(new Map([[210, 1]]));
    if (pre) I.cpu_store(sim, level, 1 << 5);
    if (setup) setup(sim);
    sim.write(at, new Uint8Array(code));
    sim.reset({ pc: at, sp: SP0, psw: 0x0F00, insns });
    try {
      const r = sim.run(stops);
      if (r.pc >>> 0 === VEC && r.sp >>> 0 === SP0 - 8) return `accepted at ${h(sim.u32(SP0 - 4))}`;
      return `stop pc ${h(r.pc)} fault ${r.fault}`;
    } catch (e) { return `${e.name}: ${e.message}`; }
  };
  const cases = [
    // the removed TB-layout model's refusals a-e (until 2026-12-14 test_irq.mjs), each the next boundary's look
    ['a', { gate: 2, code: [0x40, ...store, 0x40, 0xff], insns: 150, stops: [0x100e] }, 'accepted at 0x100e'],
    ['b', { gate: 1, gatePc: 0x1001, pre: true, code: [0x40, 0x40, 0xff], insns: 150 }, 'accepted at 0x1001'],
    ['c', { gate: 1, gatePc: 0x1006, pre: true, code: [0x40, 0xca, 0x05, 0xcb, 0xcb, 0xcb, 0x40, 0xff] }, 'accepted at 0x1006'],
    ['c-page', { gate: 1, gatePc: 0x2000, pre: true, at: 0x1ffe, code: [0x40, 0x40, 0x40, 0xff] }, 'accepted at 0x2000'],
    // the removed model took no look here (a TB ran through the gate pc); every boundary looks
    ['c-seq', { gate: 1, gatePc: 0x1002, pre: true, code: [0x40, 0x40, 0x40, 0xff] }, 'accepted at 0x1002'],
    ['c-seq-prefix', { gate: 1, gatePc: 0x1006, pre: true, code: [0xfc, 0xcc, 1, 2, 3, 4, 0x40, 0xff] }, 'accepted at 0x1006'],
    ['c-quiet', { gate: 1, gatePc: 0x1006, code: [0x40, 0xca, 0x05, 0xcb, 0xcb, 0xcb, 0x40, 0xff] }, 'stop pc 0x1007 fault 5'],
    // (d, the request raised before a PERF2 builtin pc, a breakpoint, is the same case since the builtins went)
    // the removed model stopped at the breakpoint without a look (the next continue's look accepted there)
    ['d-plain', { gate: 2, code: [0x40, ...store, 0x40, 0xff], stops: [0x100e] }, 'accepted at 0x100e'],
    ['e', { gate: 1, gatePc: 0x100e, pre: true, code: [0x40, ...remap, 0x40, 0xff], stops: [0x100e] }, 'accepted at 0x100e'],
    // a request raised mid-run with nothing after it: the next boundary
    ['raise', { gate: 2, code: [0x40, ...store, 0x40, 0x40, 0xff] }, 'accepted at 0x100e'],
    // IE clear: no acceptance; IM 5 masks level 5
    ['ie-off', { gate: 2, code: [0xfa, 0xfc, 0xff, 0xf7, ...store, 0x40, 0xff] }, 'stop pc 0x1012 fault 5'],
    // A-ACCEPT: asl2 d0 leaves V and C undefined; the request waits for inc d0, which defines them
    ['undef', { gate: 2, code: [0x54, ...store, 0x40, 0x40, 0xff] }, 'accepted at 0x100f'],
  ];
  let n = 0;
  for (const [id, c, want] of cases) {
    for (const [name, machine] of [['default', {}], ['oneInsn', { oneInsn: true }]]) {
      for (const slice of name === 'default' ? [null, 1, 3] : [null]) {
        n++;
        const got = run(machine, c, slice);
        if (got !== want) bad.push(`${id} (${name}${slice ? `, slices of ${slice}` : ''}): ${got}, want ${want}`);
      }
    }
  }
  // machine time (src/dev/sched.mjs): timer channel 1 (period 1 us, IRQ 138 at level 5) started at the run's lab time
  // expires at the 500th nop's commit (2 ns each), the end of a slice the scheduler cut there; the request is looked at
  // that boundary, 0x11f4, as an instruction's own raise is (case raise), also when 0x11f4 is a breakpoint (d-plain:
  // the look before the stop; before 2026-12-03 the slice's request went to the next slice as a kick, accepted one
  // instruction late at 0x11f5, and at a breakpoint not looked at, the stop at 0x11f4 with it presented: E137's idle
  // point under the players' machine time)
  const timer = (sim) => {
    I.cpu_store(sim, 0x99200000 + 4 * 138, 1 << 5);
    const tm = sim.m.devices.timer;
    tm.write(0x104, 0, 4, false); tm.write(0x300, 1, 4, false); tm.write(0x004, 0x80, 4, false);
  };
  const nops = [...new Array(600).fill(0xcb), 0xff];
  for (const [id, stops] of [['mt-raise', []], ['mt-stop', [0x11f4]]]) {
    for (const slice of [null, 1, 3]) {
      n++;
      const got = run({ time: { nsPerInsn: 2 } }, { gate: 2, code: nops, stops, setup: timer, limit: 2000 }, slice);
      if (got !== 'accepted at 0x11f4') bad.push(`${id} (machine time${slice ? `, slices of ${slice}` : ''}): ${got}, want accepted at 0x11f4`);
    }
  }
  // H-IRQSTUB: the instructions after the store are stub code ([0x100e, 0x1010)); the request waits until pc leaves it
  const stubCase = { gate: 2, code: [0x40, ...store, 0xcb, 0xcb, 0x40, 0xff] };
  for (const [what, stub, want] of [['H-IRQSTUB', [[0x100e, 0x1010]], 'accepted at 0x1010'], ['H-IRQSTUB control (no stub range)', null, 'accepted at 0x100e']]) {
    for (const slice of [null, 1, 3]) {
      n++;
      const got = run({}, { ...stubCase, stub }, slice);
      if (got !== want) bad.push(`${what}${slice ? ` (slices of ${slice})` : ''}: ${got}, want ${want}`);
    }
  }
  // the removed model is not selectable: OM_MACHINE's acceptAny, play's --irq tb and the session's are refused
  const { parseMachine } = await import(path.join(REPO, 'emu/checks/lib/env.mjs'));
  const { PlaySession } = await import(path.join(REPO, 'emu/src/lab/play.mjs'));
  const { openSession } = await import(path.join(REPO, 'emu/host/session.mjs'));
  const refused = async (what, f, want) => {
    n++;
    try { await f(); bad.push(`${what}: accepted`); } catch (e) { if (!want.test(e.message)) bad.push(`${what}: ${e.name}: ${e.message}`); }
  };
  await refused('OM_MACHINE acceptAny=0', () => parseMachine('acceptAny=0'), /^OM_MACHINE: acceptAny=0: mutant=N, oneInsn=0\|1 or time/);
  await refused('PlaySession irq tb', () => new PlaySession({ rom, createHash }, { opts: { irq: 'tb' } }), /^irq "tb": any \(the TB-layout look model, tb, was removed on 2026-12-14\)$/);
  await refused('openSession irq tb', () => openSession({ model: 'E143', irq: 'tb', tokens: [], say: () => {} }), /^--irq tb: any \(the TB-layout look model, tb, was removed on 2026-12-14\)$/);
  // control: OM_MACHINE's remaining options parse (the session test opens --irq any's sessions)
  n++;
  try { parseMachine('oneInsn=1 time=lab'); } catch (e) { bad.push(`OM_MACHINE control: ${e.message}`); }
  return { cases: n, bad };
}

// The E143 play session: open (the shooting screen), wait, S1, S2 (a picture), wait, on lab time and on machine time
// (the default)
const TOKENS = ['wait:1500', 's1', 's2', 'wait:1000', 'expect:card:DCIM/100OMSYS/P*.JPG'];
export async function acceptAnySession() {
  const bad = [];
  const { onMachine } = await import(path.join(REPO, 'emu/src/machine.mjs'));
  const { openSession } = await import(path.join(REPO, 'emu/host/session.mjs'));
  const { IDLE_DONE } = await import(path.join(REPO, 'emu/src/lab/kernel.mjs'));
  const { STAND_INS } = await import(path.join(REPO, 'emu/src/lab/playui.mjs'));
  const runs = {};
  // nc-stub (the control): --irq any with H-IRQSTUB's ranges dropped (setStubCode records them and does nothing) takes
  // CPU 0's interrupts inside the stand-ins' code (the return stub hle.mjs RETURN and the others), which --irq any with
  // them never does. Under the lab's DISPLAY runs (OM_EMU_DISPLAY=lab) one of those interrupts also broke the session
  // (S-CAMAPP's start stopped with fault 3 after the third at RETURN: a stand-in in the handler's path rewrote the stub's
  // bytes, X); with the DISPLAY task (K-DISPTASK, the default) the session's 80 or so at RETURN met no such rewrite and it
  // passes (X, 2026-12-03), so the control counts the acceptances themselves
  // any and nc-stub run on lab time (--time lab), any-m on machine time (the default since 2026-12-03)
  for (const run of ['any', 'nc-stub', 'any-m']) {
    const irq = run.endsWith('-m') ? {} : { time: 'lab' };
    const acc = { idle: 0, task: 0, pcs: new Set(), stub: 0 };
    let gate = null, mach = null, ranges = [];
    const off = onMachine((m) => {
      mach = m;
      const set = m.setStubCode.bind(m);
      m.setStubCode = (r) => { ranges = r ?? []; if (run !== 'nc-stub') set(r); };
      const intc = m.devices.intc, orig = intc.irqAccepted.bind(intc);
      intc.irqAccepted = (lv, pc, insns) => {
        if (intc.cur === 0) {
          if ((pc >>> 0) === IDLE_DONE) acc.idle++; else { acc.task++; acc.pcs.add(pc >>> 0); }
          if (ranges.some(([a, b]) => (pc >>> 0) >= a && (pc >>> 0) < b)) acc.stub++;
        }
        orig(lv, pc, insns);
      };
    });
    try {
      const s = await openSession({ model: 'E143', ...irq, tokens: TOKENS, say: () => {} });
      const recs = [s.first, ...(s.first.ok ? s.run(TOKENS) : [])];
      gate = mach.devices.intc.gateMode();
      const sum = s.close();
      runs[run] = { recs: recs.map((r) => ({ token: r.token, ok: r.ok, gui: r.gui, frame: r.frame, lab_ns: r.lab_ns })), ok: sum.ok, acc, gate, stub: sum.stand_ins.includes('H-IRQSTUB'), gateStandIn: sum.stand_ins.includes('H-IRQGATE') };
    } finally { off(); }
  }
  const { any } = runs, nc = runs['nc-stub'], anym = runs['any-m'];
  if (!(nc.acc.stub > 0) || any.acc.stub !== 0) bad.push(`CPU 0's acceptances inside the stand-ins' code: nc-stub ${nc.acc.stub} (want some: the control), any ${any.acc.stub} (want 0: H-IRQSTUB)`);
  if (!any.ok || !anym.ok) bad.push(`session not ok: lab time ${any.ok}, machine time ${anym.ok}`);
  if (any.recs[0].gui !== 'SS_COMMON/ID_ST_CA_REQ_DISP') bad.push(`any: the open reached ${any.recs[0].gui}, not the shooting screen`);
  // on machine time a task's instructions take lab time and the lab times part from lab time's; the steps' tokens,
  // results, GUI states and frames stay the same. (Until 2026-12-14 the lab-time records were also compared with the
  // removed TB-layout model's, --irq tb: equal, X 2026-12-03; FIDELITY-NOTES 2.2.)
  const shape = (r) => r.recs.map(({ token, ok, gui, frame }) => ({ token, ok, gui, frame }));
  if (JSON.stringify(shape(anym)) !== JSON.stringify(shape(any))) bad.push(`machine time: the records' tokens, results, GUI states and frames differ: ${JSON.stringify(anym.recs)} (lab time ${JSON.stringify(any.recs)})`);
  if (any.gate !== 2 || anym.gate !== 2) bad.push(`gate modes ${any.gate}, ${anym.gate} (want 2)`);
  if (!any.stub || !anym.stub) bad.push(`H-IRQSTUB in the summary's stand-ins: ${any.stub}, ${anym.stub} (want true)`);
  if (any.gateStandIn || anym.gateStandIn || 'H-IRQGATE' in STAND_INS) bad.push(`H-IRQGATE listed: in the summaries ${any.gateStandIn}, ${anym.gateStandIn}; in STAND_INS ${'H-IRQGATE' in STAND_INS} (want none: removed)`);
  if (!(any.acc.task > 0) || !(anym.acc.task > 0)) bad.push(`no CPU 0 acceptance outside the idle point: lab time ${any.acc.task}, machine time ${anym.acc.task}`);
  return { checks: 9, bad, note: `CPU 0 acceptances: lab time ${any.acc.idle} at the idle point + ${any.acc.task} at ${any.acc.pcs.size} pcs; machine time ${anym.acc.idle} + ${anym.acc.task}; nc-stub ${nc.acc.stub} in the stand-ins' code, its session ${nc.ok ? 'ok' : 'failed'}` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await acceptAnyUnits();
  console.log(`acceptAny units ${u.cases - u.bad.length}/${u.cases}`);
  u.bad.forEach((x) => console.log('  ', x));
  let sb = [];
  if (!process.argv.includes('--units')) {
    const s = await acceptAnySession();
    console.log(`acceptAny E143 session ${s.checks - s.bad.length}/${s.checks} (${s.note})`);
    s.bad.forEach((x) => console.log('  ', x));
    sb = s.bad;
  }
  process.exit(u.bad.length || sb.length ? 1 : 0);
}
