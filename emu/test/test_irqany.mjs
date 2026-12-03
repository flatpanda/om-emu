// Interrupt acceptance at any instruction boundary (the machine's acceptAny, emu/ARCHITECTURE.md F03 phase 3, ISA
// spec 11.6). Units: the cases of the TB-layout refusals (test_irq.mjs) and a few more, each accepted at the
// boundary the one-instruction mode (a look after every instruction) accepts at, unsliced and in slices of 1 and 3,
// with no refusal; on machine time a timer expiry at a slice's end looked at that boundary, also at a breakpoint;
// A-ACCEPT's wait for undefined flags and H-IRQSTUB's wait in the lab's stub code, with the control
// that accepts at once without the stub range. Session: an E143 play session to the shooting screen, S1 and S2 (a
// picture on the card) with --irq any (the default since 2026-12-02), every record equal to --irq tb's on lab time
// (on machine time, the players' default, the tokens, results, GUI states and frames; the lab times part), the gate open
// anywhere and CPU 0's interrupts accepted inside the firmware's tasks, not only at the idle point, and H-IRQGATE
// reported under tb; control: the same without H-IRQSTUB takes interrupts inside the stand-ins' code.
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
  const run = (machine, { gate, gatePc = 0, pre = false, code, at = 0x1000, insns = 0, stops = [], builtins = [], stub = null, setup = null, limit = 200 }, slice) => {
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
      const r = sim.run(stops, false, null, builtins);
      if (r.pc >>> 0 === VEC && r.sp >>> 0 === SP0 - 8) return `accepted at ${h(sim.u32(SP0 - 4))}`;
      return `stop pc ${h(r.pc)} fault ${r.fault}`;
    } catch (e) { return `${e.name}: ${e.message}`; }
  };
  const cases = [
    // the refusals' cases (test_irq.mjs), each now the next boundary's look
    ['a', { gate: 2, code: [0x40, ...store, 0x40, 0xff], insns: 150, stops: [0x100e] }, 'accepted at 0x100e'],
    ['b', { gate: 1, gatePc: 0x1001, pre: true, code: [0x40, 0x40, 0xff], insns: 150 }, 'accepted at 0x1001'],
    ['c', { gate: 1, gatePc: 0x1006, pre: true, code: [0x40, 0xca, 0x05, 0xcb, 0xcb, 0xcb, 0x40, 0xff] }, 'accepted at 0x1006'],
    ['c-page', { gate: 1, gatePc: 0x2000, pre: true, at: 0x1ffe, code: [0x40, 0x40, 0x40, 0xff] }, 'accepted at 0x2000'],
    // the TB-layout model takes no look here (a TB runs through the gate pc); every boundary looks
    ['c-seq', { gate: 1, gatePc: 0x1002, pre: true, code: [0x40, 0x40, 0x40, 0xff] }, 'accepted at 0x1002'],
    ['c-seq-prefix', { gate: 1, gatePc: 0x1006, pre: true, code: [0xfc, 0xcc, 1, 2, 3, 4, 0x40, 0xff] }, 'accepted at 0x1006'],
    ['c-quiet', { gate: 1, gatePc: 0x1006, code: [0x40, 0xca, 0x05, 0xcb, 0xcb, 0xcb, 0x40, 0xff] }, 'stop pc 0x1007 fault 5'],
    ['d', { gate: 2, code: [0x40, ...store, 0x40, 0xff], stops: [0x100e], builtins: [0x100e] }, 'accepted at 0x100e'],
    // the TB-layout model stops at the breakpoint without a look (the next continue's look accepts there)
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
    for (const [name, machine] of [['acceptAny', { acceptAny: true }], ['oneInsn', { oneInsn: true, acceptAny: false }]]) {
      for (const slice of name === 'acceptAny' ? [null, 1, 3] : [null]) {
        n++;
        const got = run(machine, c, slice);
        if (got !== want) bad.push(`${id} (${name}${slice ? `, slices of ${slice}` : ''}): ${got}, want ${want}`);
      }
    }
  }
  // the default (no machine option) is acceptAny since 2026-12-02: the same as asking for it
  for (const [id, c, want] of cases.slice(0, 3)) {
    n++;
    const got = run({}, c, null);
    if (got !== want) bad.push(`${id} (the default): ${got}, want ${want}`);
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
      const got = run({ acceptAny: true, time: { nsPerInsn: 2 } }, { gate: 2, code: nops, stops, setup: timer, limit: 2000 }, slice);
      if (got !== 'accepted at 0x11f4') bad.push(`${id} (machine time${slice ? `, slices of ${slice}` : ''}): ${got}, want accepted at 0x11f4`);
    }
  }
  // H-IRQSTUB: the instructions after the store are stub code ([0x100e, 0x1010)); the request waits until pc leaves it
  const stubCase = { gate: 2, code: [0x40, ...store, 0xcb, 0xcb, 0x40, 0xff] };
  for (const [what, stub, want] of [['H-IRQSTUB', [[0x100e, 0x1010]], 'accepted at 0x1010'], ['H-IRQSTUB control (no stub range)', null, 'accepted at 0x100e']]) {
    for (const slice of [null, 1, 3]) {
      n++;
      const got = run({ acceptAny: true }, { ...stubCase, stub }, slice);
      if (got !== want) bad.push(`${what}${slice ? ` (slices of ${slice})` : ''}: ${got}, want ${want}`);
    }
  }
  n++;
  {
    const sim = new S.Simulator({ rom, createHash, machine: { acceptAny: false } }, 200);
    let threw = false;
    try { sim.m.setStubCode([[0x1000, 0x1010]]); } catch { threw = true; }
    if (!threw) bad.push('setStubCode without acceptAny did not throw');
  }
  return { cases: n, bad };
}

// The E143 play session: open (the shooting screen), wait, S1, S2 (a picture), wait, with --irq tb and --irq any on lab
// time, and the two again on machine time (the default)
const TOKENS = ['wait:1500', 's1', 's2', 'wait:1000', 'expect:card:DCIM/100OMSYS/P*.JPG'];
export async function acceptAnySession() {
  const bad = [];
  const { onMachine } = await import(path.join(REPO, 'emu/src/machine.mjs'));
  const { openSession } = await import(path.join(REPO, 'emu/host/session.mjs'));
  const { IDLE_DONE } = await import(path.join(REPO, 'emu/src/lab/kernel.mjs'));
  const runs = {};
  // nc-stub (the control): --irq any with H-IRQSTUB's ranges dropped (setStubCode records them and does nothing) takes
  // CPU 0's interrupts inside the stand-ins' code (the return stub hle.mjs RETURN and the others), which --irq any with
  // them never does. Under the lab's DISPLAY runs (OM_EMU_DISPLAY=lab) one of those interrupts also broke the session
  // (S-CAMAPP's start stopped with fault 3 after the third at RETURN: a stand-in in the handler's path rewrote the stub's
  // bytes, X); with the DISPLAY task (K-DISPTASK, the default) the session's 80 or so at RETURN met no such rewrite and it
  // passes (X, 2026-12-03), so the control counts the acceptances themselves
  // tb, any and nc-stub run on lab time (--time lab), the records' exact comparison below being a lab-time claim;
  // tb-m and any-m on machine time (the default since 2026-12-03)
  for (const run of ['tb', 'any', 'nc-stub', 'tb-m', 'any-m']) {
    const irq = { ...(run.startsWith('tb') ? { irq: 'tb' } : {}), ...(run.endsWith('-m') ? {} : { time: 'lab' }) };   // any: the default, no option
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
  const { tb, any } = runs, nc = runs['nc-stub'], tbm = runs['tb-m'], anym = runs['any-m'];
  if (!(nc.acc.stub > 0) || any.acc.stub !== 0) bad.push(`CPU 0's acceptances inside the stand-ins' code: nc-stub ${nc.acc.stub} (want some: the control), any ${any.acc.stub} (want 0: H-IRQSTUB)`);
  if (!tb.ok || !any.ok) bad.push(`session not ok: tb ${tb.ok}, any ${any.ok}`);
  if (any.recs[0].gui !== 'SS_COMMON/ID_ST_CA_REQ_DISP') bad.push(`any: the open reached ${any.recs[0].gui}, not the shooting screen`);
  // the records: every step's token, result, GUI, frame and lab time the same. Under the DISPLAY task its vsync waits
  // block in the kernel (K-DISPVSYNC), so lab time moves only at the idle point in both modes; with the stand-in's wait
  // (the mutant no-dispvsync) an interrupt due in the wait was taken inside the task by --irq any and at the next idle
  // point by --irq tb, and s1 ended 317 us apart (X 2026-12-03; FIDELITY-NOTES 1.8)
  if (JSON.stringify(tb.recs) !== JSON.stringify(any.recs)) bad.push(`records differ: tb ${JSON.stringify(tb.recs)} any ${JSON.stringify(any.recs)}`);
  // on machine time a task's instructions take lab time, so an interrupt raised while a task runs is taken there by
  // --irq any and only when the kernel reaches its idle point by --irq tb (X, 2026-12-03: the open's first such level 5
  // request at 440,559,372 ns, accepted at once at 0x603fbdc4 by any, at the idle point 187 us later by tb), and the
  // runs' lab times part (the open's end 16.68 ms apart, any's 114,123 more instructions in all); the steps' tokens,
  // results, GUI states and frames stay the same
  const shape = (r) => r.recs.map(({ token, ok, gui, frame }) => ({ token, ok, gui, frame }));
  if (!tbm.ok || !anym.ok || JSON.stringify(shape(tbm)) !== JSON.stringify(shape(anym)) || JSON.stringify(shape(anym)) !== JSON.stringify(shape(any))) bad.push(`machine time: the records' tokens, results, GUI states and frames differ: tb ${JSON.stringify(tbm.recs)} any ${JSON.stringify(anym.recs)} (lab time any ${JSON.stringify(any.recs)})`);
  if (tb.gate !== 1 || any.gate !== 2) bad.push(`gate modes tb ${tb.gate} (want 1), any ${any.gate} (want 2)`);
  if (tb.stub || !any.stub) bad.push(`H-IRQSTUB in the summary's stand-ins: tb ${tb.stub} (want false), any ${any.stub} (want true)`);
  if (!tb.gateStandIn || any.gateStandIn) bad.push(`H-IRQGATE in the summary's stand-ins: tb ${tb.gateStandIn} (want true), any ${any.gateStandIn} (want false)`);
  if (!(any.acc.task > 0)) bad.push(`any: no CPU 0 acceptance outside the idle point (${any.acc.idle} at it)`);
  if (tb.acc.task !== 0) bad.push(`tb: ${tb.acc.task} CPU 0 acceptance(s) outside the idle point (H-IRQGATE admits it alone)`);
  return { checks: 10, bad, note: `CPU 0 acceptances: tb ${tb.acc.idle} at the idle point + ${tb.acc.task} elsewhere; any ${any.acc.idle} + ${any.acc.task} at ${any.acc.pcs.size} pcs; nc-stub ${nc.acc.stub} in the stand-ins' code, its session ${nc.ok ? 'ok' : 'failed'}` };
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
