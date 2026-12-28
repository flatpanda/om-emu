// Machine-owned time (createMachine's time option, src/dev/sched.mjs; emu/ARCHITECTURE.md F06, F26;
// docs/om1-intc-timer-spec.md section 6), without firmware:
//   schedUnits    the device event scheduler on a lab clock with recording owners: events fire in time order and,
//                 at one instant, in the order scheduled; a key's new event replaces its old one; cancel; an event
//                 a fired event schedules for the same instant fires in the same advance; an event in the past and a
//                 time that is not an integer ns are refused; the clock's next() sees the queue; the publishers are
//                 published once per advance
//   timerUnits    the timer block (src/dev/timer.mjs) and the E118 family's second unit (src/dev/timer2.mjs) on the
//                 scheduler against their own pull sources, driven through their register handlers with the lab
//                 clock moved by hand: the same expiries, overruns, status, lines and debug window, a stopped
//                 channel's event cancelled, a restart re-scheduled from the restart's time
//   machineUnits  a blank image on the machine: with the option off nothing moves the clock and the machine has no
//                 scheduler; with it, every instruction of a continue or a step moves it by nsPerInsn (across budget
//                 pauses too, the same as unsliced), register 15 rewritten between runs moves no time (F26), a CPU
//                 store that starts a timer channel sees the lab time of its own instruction (the commit at the
//                 device access), the channel's expiry fires at the first instruction boundary at or past its time
//                 and raises its line, the slices end where events fall due, a snapshot and restore bring the clock,
//                 the queue and the instruction count back, and a RUN_TO_EVENT whose limit the instructions passed
//                 moves nothing (H-RUNTOPAST) where without the option it is refused
//   eventErrorUnits  a device whose event throws the bus error (BUS): no CPU access takes it, not even the store or load
//                 of another device that commits the event's time: a host error of the clock, after which every run
//                 is HostStopped; a thrown value that is not an Error is named by HostStopped too; the same where a
//                 single step or another core's turn outside a continue commits the time
//   coresTimeUnits  the cores option with machine time (A-CORETIME, A-COREWAKE; below)
//   holdUnits     the two things that end a hold of lab time (H-LABWAIT) at the firmware's own work, each with the
//                 other out: a kick of another core (cores.mjs _kicked), an interrupt at the wait's start (kernel.mjs
//                 _irq_waits); below
//   mtimeSession  (E143's firmware) the open, S1 / S2, the menu and playback with --time machine (below)
//   node emu/test/test_mtime.mjs [--session]
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Clock, CLOCK_NONE } from '../src/dev/timer.mjs';
import { Scheduler } from '../src/dev/sched.mjs';
import { Timer2 } from '../src/dev/timer2.mjs';
import { BUS } from '../src/core/mem.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

export function schedUnits() {
  const t = tester(), { ok } = t;
  const clock = new Clock(), s = new Scheduler(clock), log = [];
  let published = 0;
  s.publishers.push({ publish: () => { published++; } });
  const owner = (name) => ({ name, onEvent(key, at) { log.push(`${name}:${key}@${at}`); } });
  const a = owner('a'), b = owner('b');
  s.at(300, a, 1); s.at(100, b, 1); s.at(300, b, 2); s.at(200, a, 2);
  ok(clock.next() === 100 && s.next() === 100, `next: clock ${clock.next()}, scheduler ${s.next()}`);
  s.at(250, a, 2);                                    // replaces a:2 at 200
  s.cancel(b, 2);
  ok(s.pending(a, 2) === 250 && s.pending(b, 2) === null && s.q.length === 3, `replace and cancel: ${JSON.stringify(s.q.map((e) => [e.owner.name, e.key, e.at]))}`);
  clock.advance(300, false);
  ok(log.join(' ') === 'b:1@100 a:2@250 a:1@300' && clock.t === 300 && s.fired === 3, `order: ${log.join(' ')}, t ${clock.t}, fired ${s.fired}`);
  ok(published === 1, `publishers published once per advance: ${published}`);
  // one instant: the order scheduled; an event its owner schedules at that instant fires in the same advance
  log.length = 0;
  const c = { onEvent(key, at) { log.push(`c:${key}@${at}`); if (key === 1) s.at(at, c, 3); } };
  s.at(400, c, 2); s.at(400, c, 1); s.at(400, a, 9);
  clock.advance(500, false);
  ok(log.join(' ') === 'c:2@400 c:1@400 a:9@400 c:3@400' && clock.t === 500, `one instant: ${log.join(' ')}, t ${clock.t}`);
  ok(throws(() => s.at(499, a, 1)) && throws(() => s.at(600.5, a, 1)) && s.q.length === 0, 'an event in the past and a fractional ns are refused');
  ok(clock.next() === CLOCK_NONE, `an empty queue: next ${clock.next()}`);
  // RUN_TO_EVENT's step (firstOnly): to the first event and no further
  s.at(700, a, 1); s.at(800, a, 2);
  const fired = clock.advance(1000, true);
  ok(fired === 1 && clock.t === 700 && s.pending(a, 2) === 800, `firstOnly: fired ${fired}, t ${clock.t}`);
  return { checks: t.checks, bad: t.bad };
}

// the timer block's scenario on a fresh machine, on machine time (its scheduler) or on lab time (the pull source)
async function timerScenario(createMachine, time) {
  const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, time: time ? { nsPerInsn: 2 } : null });
  const clock = m.devices.clock, intc = m.devices.intc, tm = m.devices.timer;
  const w = (off, v) => { try { tm.write(off, v, 4, false); return 'ok'; } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  const out = [];
  const snap = () => out.push({ t: clock.t, status: tm.status, lines: [138, 139, 158].map((i) => intc.line[i]),
    ch: [1, 2, 21].map((n) => [tm.ch[n].running, tm.ch[n].next, tm.ch[n].expiries, tm.ch[n].overruns]),
    win: Array.from(tm.d32.slice(0, 0x100 / 4 + 22 * 16)).join(',') });
  // channels 1 (1 ms), 2 (2 ms) and 21 (the 2 ms software tick, reload 2000), IE for 1 and 21
  w(0x104, 999); w(0x004, 0x40); w(0x004, 0x80);
  w(0x108, 1999); w(0x008, 0x80);
  w(0x154, 2000); w(0x054, 0x40); w(0x054, 0x80);
  w(0x300, (1 << 0) | (1 << 20));
  snap();
  clock.advance(999999, false); snap();
  clock.advance(1000000, false); snap();
  w(0x400, 1); snap();                                  // the ack lowers channel 1's line
  clock.advance(5500000, false); snap();                 // overruns on 1 and 2, 21's expiries
  w(0x008, 0x00); clock.advance(9000000, false); snap();   // channel 2 stopped: no more expiries
  w(0x008, 0x80); clock.advance(11000000, false); snap();  // restarted at 9 ms: due 11 ms
  const queue = time ? m.devices.sched.q.map((e) => [e.key, e.at]) : null;
  return { out, queue, sched: 'sched' in m.devices, fired: time ? m.devices.sched.fired : null };
}

export async function timerUnits() {
  const t = tester(), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const pull = await timerScenario(createMachine, false), ev = await timerScenario(createMachine, true);
  ok(pull.out.length === ev.out.length, 'the same number of states');
  pull.out.forEach((p, i) => {
    const e = ev.out[i];
    ok(JSON.stringify({ ...p, win: 0 }) === JSON.stringify({ ...e, win: 0 }), `state ${i}: pull ${JSON.stringify({ ...p, win: 0 })}, scheduler ${JSON.stringify({ ...e, win: 0 })}`);
    ok(p.win === e.win, `state ${i}: the timer's debug window differs`);
  });
  const last = ev.out[ev.out.length - 1];
  ok(last.ch[1][2] === 3 && last.ch[1][1] === 13000000, `channel 2 stopped from 9 ms and restarted: ${JSON.stringify(last.ch[1])}`);
  ok(JSON.stringify(ev.queue) === JSON.stringify([[1, 12000000], [21, 12006000], [2, 13000000]]), `the scheduler's queue at the end: ${JSON.stringify(ev.queue)}`);
  ok(!pull.sched && ev.sched && ev.fired > 0, `a scheduler in the one machine alone (${pull.sched}, ${ev.sched}), events fired on it: ${ev.fired}`);
  // the second unit (src/dev/timer2.mjs) on a scheduler against its own source: the same expiries and line
  const CFG = { ctl: 0x10, stride: 12, channels: 10, status: 0xC4, ie: 0xDC, irq: 24,
    clock: { select: 0x9880004C, slow: [32768, 0x98800004], fast: [24000000, 0x98800008] } };
  const t2 = (base, withSched) => {
    const lines = [], intc = { drive() {}, setLine: (irq, level) => lines.push(level) };
    const clock = new Clock(), sched = withSched ? new Scheduler(clock) : null;
    const u = new Timer2({ stderr() {} }, clock, intc, { ...CFG, base }, () => 0, sched);
    const w = (off, v) => u.write(off, v, 4, false);
    w(0x14, 0x21); w(0xDC, 1); w(0x10, 1);              // channel 0: reload 0x21 at 16384 Hz, IE, run
    w(0x20, 0x10); w(0x1C, 1);                          // channel 1: reload 0x10, no IE
    clock.advance(5e6, false);
    w(0x1C, 0);                                         // channel 1 stopped
    clock.advance(9e6, false);
    w(0xC4, 3);
    return { info: u.info(), lines: lines.join(''), queue: sched ? sched.q.map((e) => [e.key, e.at]) : null };
  };
  const a = t2(0xC1000000, false), b = t2(0xC1100000, true);
  ok(JSON.stringify(a.info) === JSON.stringify(b.info) && a.lines === b.lines, `timer2: pull ${JSON.stringify(a.info.channels.slice(0, 2))}, scheduler ${JSON.stringify(b.info.channels.slice(0, 2))}`);
  ok(b.queue.length === 1 && b.queue[0][0] === 0 && a.info.channels[1].expiries > 0, `timer2: channel 1's event cancelled at its stop: ${JSON.stringify(b.queue)}`);
  return { checks: t.checks, bad: t.bad };
}

// MN10300 code: mov imm32,d0; mov d0,(abs32); inc d0; bra -1
const IMM = (v) => [0xFC, 0xCC, v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
const ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];
const LOOP = [0x40, 0xCA, 0xFF];
const P0 = 0xA3000000;
function load(m, code) {
  m.dbgWrite(P0, Uint8Array.from(code));
  const regs = m.getRegs(); regs[9] = P0; regs[10] = 0; regs[15] = 0; m.setRegs(regs);
}

export async function machineUnits() {
  const t = tester(), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vscdefs.mjs');
  {
    // lab time (time null; the default until 2026-12-03): instructions move no time, no scheduler
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, time: null });
    load(m, LOOP);
    m.cont({ budget: 5000 }); m.halt();
    ok(m.devices.clock.t === 0 && m.timeState() === null && !('sched' in m.devices) && !('time' in m.devices) && !m.machineTime && m.timeHold(true) === false,
      `time off: t ${m.devices.clock.t}, state ${m.timeState()}, devices ${Object.keys(m.devices).join(',')}`);
  }
  {
    // machine time (no time option given; createMachine's default since 2026-12-03): 2 ns per instruction
    // (A-INSNTIME), the scheduler in devices, the time state kept
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0 });
    load(m, LOOP);
    m.cont({ budget: 5000 }); m.halt();
    const st = m.timeState();
    ok(m.machineTime && m.devices.clock.t === 10000 && st?.retired === 5000 && st.nsPerInsn === 2 && st.cores === 'all' && 'sched' in m.devices && 'time' in m.devices,
      `the default: machine time, t ${m.devices.clock.t}, state ${JSON.stringify(st)}`);
  }
  {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, time: { nsPerInsn: 3 } });
    const clock = m.devices.clock, tm = m.devices.timer, intc = m.devices.intc;
    // the first three instructions program channel 1 (period 1 us), the fourth's store starts it; then a loop
    load(m, [...IMM(0), ...ST(0x98900104), ...IMM(0x80), ...ST(0x98900004), ...IMM(1), ...ST(0x98900300), ...LOOP]);
    m.step(); m.step(); m.step();
    ok(clock.t === 9 && m.timeState().retired === 3, `three steps: t ${clock.t}, retired ${m.timeState().retired}`);
    m.step();
    ok(tm.ch[1].running && tm.ch[1].t0 === 9 && tm.ch[1].next === 1009 && clock.t === 12, `the store's start sees its own instruction's time: t0 ${tm.ch[1].t0}, next ${tm.ch[1].next}, t ${clock.t}`);
    // 1009 ns is first reached after 337 instructions (1011 ns): instruction 336 leaves it at 1008
    m.step(); m.step();                                   // IE: instructions 5, 6 (t 18)
    ok(intc.line[138] === 0, 'IE set, nothing due yet');
    m.cont({ budget: 330 }); m.halt();                    // 336 instructions: 1008 ns
    ok(clock.t === 1008 && tm.ch[1].expiries === 0 && intc.line[138] === 0, `at 1008 ns: t ${clock.t}, expiries ${tm.ch[1].expiries}, line ${intc.line[138]}`);
    m.cont({ budget: 1 }); m.halt();
    ok(clock.t === 1011 && tm.ch[1].expiries === 1 && intc.line[138] === 1 && (tm.status & 1) === 1, `at 1011 ns: t ${clock.t}, expiries ${tm.ch[1].expiries}, line ${intc.line[138]}`);
    // F26: register 15 rewritten between runs moves no time
    const r = m.getRegs(); r[15] = 5; m.setRegs(r);
    const t0 = clock.t, n0 = m.timeState().retired;
    m.cont({ budget: 100 }); m.halt();
    ok(clock.t === t0 + 300 && m.timeState().retired === n0 + 100, `register 15 rewritten: t +${clock.t - t0}, retired +${m.timeState().retired - n0}`);
    // budget pauses take the same time as one continue; the slices end at each expiry
    const s0 = m.timeState().slices;
    for (let k = 0; k < 10; k++) { m.cont({ budget: 997 }); m.halt(); }
    const e10 = tm.ch[1].expiries, tA = clock.t;
    ok(tA === t0 + 300 + 9970 * 3 && e10 === 1 + Math.floor((tA - 1009) / 1000), `9,970 instructions in pauses: t ${tA}, expiries ${e10}`);
    ok(m.timeState().slices - s0 >= 29, `slices end where events fall due: ${m.timeState().slices - s0} slices over ~30 expiries`);
    // snapshot and restore: the clock, the queue and the instruction count come back
    const snap = m.snapshot(), q0 = JSON.stringify(m.devices.sched.q.map((e) => [e.key, e.at])), st0 = JSON.stringify(m.timeState());
    m.cont({ budget: 5000 }); m.halt();
    m.restore(snap);
    ok(clock.t === tA && JSON.stringify(m.devices.sched.q.map((e) => [e.key, e.at])) === q0 && JSON.stringify(m.timeState()) === st0 && m.devices.sched.q.every((e) => e.owner === tm),
      `restore: t ${clock.t} (${tA}), queue ${JSON.stringify(m.devices.sched.q.map((e) => [e.key, e.at]))} (${q0}), state ${JSON.stringify(m.timeState())}`);
    m.cont({ budget: 3000 }); m.halt();
    ok(clock.t === tA + 9000 && tm.ch[1].expiries === e10 + 9, `after the restore the timer goes on: t ${clock.t}, expiries ${tm.ch[1].expiries}`);
    // H-RUNTOPAST: a RUN_TO_EVENT whose limit is behind the lab time moves nothing, reports no source
    const v = m.devices.vsc;
    v.dset(V.D.ARG0, 1000); v.dset(V.D.ARG1, 0);
    let refused = false;
    try { v.doorbell(0, 5, 4, false); } catch (e) { if (e === BUS) refused = true; else throw e; }
    ok(!refused && clock.t === tA + 9000 && v.dget(V.D.EVENT_SOURCES) === 0 && v.dget(V.D.LAST_RESULT) === 0, `RUN_TO_EVENT(1000) at ${clock.t}: refused ${refused}, sources ${v.dget(V.D.EVENT_SOURCES)}`);
    // and a limit ahead goes to the timer's next expiry, the scheduler's bit (the timer's place among the sources)
    const due = m.devices.sched.next();
    v.dset(V.D.ARG0, clock.t + 5000);
    v.doorbell(0, 5, 4, false);
    ok(clock.t === due && v.dget(V.D.EVENT_SOURCES) === 2, `RUN_TO_EVENT ahead: t ${clock.t} (due ${due}), sources ${v.dget(V.D.EVENT_SOURCES)}`);
    // H-LABWAIT: instructions run under the hold move no time and fire nothing (counted in held, the slices not cut
    // at the events); the hold's end goes on from the same lab time, and the events then fall due as before
    const tH = clock.t, eH = tm.ch[1].expiries, nH = m.timeState().retired, hH = m.timeState().held;
    ok(m.timeHold(true) === false, 'timeHold(true): no hold before');
    m.cont({ budget: 4000 }); m.halt();
    ok(clock.t === tH && tm.ch[1].expiries === eH && m.timeState().retired === nH && m.timeState().held === hH + 4000,
      `held: t ${clock.t} (${tH}), expiries ${tm.ch[1].expiries} (${eH}), retired +${m.timeState().retired - nH}, held +${m.timeState().held - hH}`);
    ok(m.timeHold(false) === true, 'timeHold(false): the hold before');
    m.cont({ budget: 1000 }); m.halt();
    ok(clock.t === tH + 3000 && tm.ch[1].expiries === eH + 3 && m.timeState().held === hH + 4000, `after the hold: t +${clock.t - tH}, expiries +${tm.ch[1].expiries - eH}`);
  }
  {
    // on lab time (time null) a RUN_TO_EVENT into the past stays refused (the control)
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, time: null });
    const v = m.devices.vsc;
    v.dset(V.D.ARG0, 1000); v.dset(V.D.ARG1, 0);
    v.doorbell(0, 5, 4, false);
    v.dset(V.D.ARG0, 10);
    let refused = false;
    try { v.doorbell(0, 5, 4, false); } catch (e) { if (e === BUS) refused = true; else throw e; }
    ok(refused && m.devices.clock.t === 1000, `time off: RUN_TO_EVENT(10) at 1000 ns refused: ${refused}`);
  }
  ok(throws(() => createMachine({ rom: new Uint8Array(0x1000), time: { nsPerInsn: 0.5 } })), 'a fractional nsPerInsn is refused');
  return { checks: t.checks, bad: t.bad };
}

// Machine time with the cores option (src/core/cores.mjs; A-CORETIME, A-COREWAKE), on a blank image:
//   - every core's instructions move the clock ('all'): a continue of 10,000 instructions of core 0 with core 2
//     looping takes 20,000 instructions' time, the per-core split in timeState; 'core0' (the first round's rule) 10,000
//   - a turn is sliced at the events: a timer expiry routed to core 2's bank inside its turn is taken there, a few
//     instructions after its time; the control (the turn not sliced: Cores.time null) takes it a turn later
//   - an IPI core 0 raises for a halted core 2 wakes it at that instant (the scheduler's event): its handler runs
//     before core 0's next instructions; the control (no wake events: Cores.wakeAt null) waits for core 0's quantum
//   - what the lab's own code does to the events between two runs counts in a turn it then runs itself (Cores.idleTurn)
//     and at a hold: a halted core's request, an event scheduled there or in onWatch; the control (the clock's kept next
//     event not dropped: MachineTime.forget out) moves the clock past it
//   - a snapshot and restore bring the wake device and the clock back
const BANK0 = 0x99200000, BANK2 = 0x99B00000, IVAR2 = 0x8008, H2 = 0x60030400;
export async function eventErrorUnits() {
  const t = tester(), { ok } = t;
  const { createMachine, HostStopped } = await import('../src/machine.mjs');
  // [what the loop does, its code (then bra back)], a0 at the IRQ controller's +0x884 (storage). The loops with a device
  // access schedule the event at their first access, 3 ns on: inside the slice, so the next access's commit fires it
  for (const [what, code] of [['an unrelated loop', [0x40, 0xca, 0xff]], ['a loop of stores to another device', [0x60, 0xca, 0xff]], ['a loop of loads from another device', [0x70, 0xca, 0xff]]]) {
    for (const bus of [false, true]) {
      const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, time: { nsPerInsn: 2 } });
      load(m, code);
      const r = m.getRegs(); r[0] = 0; r[4] = 0x99200884; m.setRegs(r);
      const { sched, clock } = m.devices, owner = { fired: 0, onEvent() { owner.fired++; if (bus) throw BUS; } };
      if (code[0] === 0x40) sched.at(1001, owner, 1);
      else m.setMmioTrace(() => { m.setMmioTrace(null); sched.at(clock.t + 3, owner, 1); });
      let e = null, res = null;
      try { res = m.cont({ budget: 2000 }); } catch (x) { e = x; }
      if (!bus) { ok(e === null && res === 'paused' && owner.fired === 1, `${what}: the control event passes (${e ?? res}, fired ${owner.fired})`); continue; }
      ok(e instanceof Error && /event at \d+ ns ended in a bus error/.test(e.message), `${what}: a bus error in an event is a host error naming its time, no fault of the CPU: ${e ? `${e.name} ${e.message} ${JSON.stringify(e)}` : `${res} ${JSON.stringify(m.lastStop())}`}`);
      let n = null;
      try { m.step(); } catch (x) { n = x; }
      ok(n instanceof HostStopped && n.cause === e, `${what}: the next step is HostStopped: ${n?.name} ${n?.message}`);
    }
  }
  // the same event where a single step commits its instruction's time, and where another core's turn outside a continue
  // does (inside the turn, at its end)
  const P2 = 0xA3000100;
  for (const [what, cores, go] of [['a step', undefined, (m) => m.step()], ['a turn of core 2', { second: 2, quantum: 1000 }, (m) => m.cores.turn(1000)],
    ["a turn of core 2 of one instruction", { second: 2, quantum: 1000 }, (m) => m.cores.turn(1)]]) {
    for (const bus of [false, true]) {
      const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores, time: { nsPerInsn: 2 } });
      load(m, LOOP);
      if (cores) { m.dbgWrite(P2, Uint8Array.from([0x48, 0xCA, 0xFF])); m.cores.start(P2, 0); }
      const { sched, clock } = m.devices, owner = { fired: 0, onEvent() { owner.fired++; if (bus) throw BUS; } };
      sched.at(clock.t + 1, owner, 1);
      const caught = (fn) => { try { fn(); } catch (x) { return x; } return null; };
      const e = caught(() => go(m)), later = [() => go(m), () => m.step(), () => m.cont({ budget: 10 }), () => m.snapshot()].map(caught);
      if (!bus) { ok(e === null && owner.fired === 1 && later[0] === null && later[1] === null, `${what}: the control event passes (${e}, fired ${owner.fired}, ${later})`); continue; }
      ok(e instanceof Error && /event at \d+ ns ended in a bus error/.test(e.message) && owner.fired === 1 && m.failed() === e, `${what}: a bus error in the event it commits is a host error: ${e?.name} ${e?.message}, failed ${m.failed()}`);
      ok(later.every((x) => x instanceof HostStopped && x.cause === e), `${what}: every later run and the snapshot are HostStopped: ${later}`);
    }
  }
  // a thrown value that is no Error, from a hook of the run
  for (const v of [BUS, 'a string', undefined]) {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, time: { nsPerInsn: 2 } });
    load(m, LOOP);
    m.setProbes([P0], () => { throw v; });
    let threw = false, n = null;
    try { m.cont({ budget: 10 }); } catch (x) { threw = x === v; }
    try { m.step(); } catch (x) { n = x; }
    ok(threw && n instanceof HostStopped && n.cause === v, `a host error that is not an Error (${v === BUS ? 'BUS' : v}): ${n?.name} ${n?.message}`);
  }
  return { checks: t.checks, bad: t.bad };
}

export async function coresTimeUnits() {
  const t = tester(), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const P2 = 0xA3000100;
  const mk = (time) => createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, quantum: 1000 }, time });
  for (const rule of ['all', 'core0']) {
    const m = mk({ nsPerInsn: 3, cores: rule });
    load(m, LOOP);
    m.dbgWrite(P2, Uint8Array.from([0x48, 0xCA, 0xFF]));
    m.cores.start(P2, 0); m.cores.interleave = true;
    m.cont({ budget: 10000 }); m.halt();
    const st = m.timeState(), c2 = m.cores.state().insns;
    const want = rule === 'all' ? 3 * (10000 + c2) : 30000;
    ok(c2 === 10000 && m.devices.clock.t === want && st.retired === want / 3 && st.per[2] === c2 && st.per[0] === (rule === 'all' ? 10000 : want / 3),
      `cores ${rule}: core 2 ran ${c2}, t ${m.devices.clock.t} (want ${want}), ${JSON.stringify(st)}`);
  }
  // a timer expiry (channel 1, reload 4: every 5 us) presented on bank 2 at level 2 while core 2 runs its turn
  for (const sliced of [true, false]) {
    const m = mk({ nsPerInsn: 1 });
    const clock = m.devices.clock, tm = m.devices.timer;
    if (!sliced) m.cores.time = null;
    load(m, [...IMM(4), ...ST(BANK2 + 4 * 138), ...IMM(4), ...ST(0x98900104), ...IMM(1), ...ST(0x98900300), ...IMM(0x80), ...ST(0x98900004), ...LOOP]);
    m.dbgWrite(P2, Uint8Array.from([...IMM(0x400), ...ST(IVAR2), 0x48, 0xCA, 0xFF]));
    let hit = null;
    m.cores.onStop = (pc, api) => { m.devices.time.sync(); hit = { pc, t: clock.t }; return api.park('core 2 in its handler'); };
    m.cores.start(P2, 0xF00, { stops: [H2] });
    m.cores.regs()[8] = 0x50002800;
    m.cores.interleave = true;
    m.cont({ budget: 8000 }); m.halt();
    const first = tm.ch[1].t0 + 5000;
    const lag = hit === null ? null : hit.t - first;
    ok(sliced ? lag !== null && lag >= 0 && lag <= 4 && hit.pc === H2 : lag !== null && lag >= 900,
      `timer expiry at ${first} ns in core 2's turn (${sliced ? 'sliced' : 'control, not sliced'}): handler ${hit ? `at ${hit.t} ns, ${lag} ns after` : 'not reached'}`);
  }
  // A-COREWAKE: core 2 halts after its set-up; core 0 then raises bank 2's IPI (IRQ 324 at level 2)
  for (const wake of [true, false]) {
    const m = mk({ nsPerInsn: 1 });
    const clock = m.devices.clock;
    if (!wake) m.cores.wakeAt = null;
    const HALT = P2 + 12;
    load(m, LOOP);
    m.dbgWrite(P2, Uint8Array.from([...IMM(0x400), ...ST(IVAR2), 0xCB, 0xCA, 0xFF]));
    let hit = null;
    m.cores.onStop = (pc, api) => { m.devices.time.sync(); hit = { pc, t: clock.t, c0: m.cores.ctx[0].S.insns }; return api.park('core 2 in its handler'); };
    m.cores.start(P2, 0xF00, { stops: [H2], halts: [HALT] });
    m.cores.regs()[8] = 0x50002800;
    m.cores.interleave = true;
    m.cont({ budget: 1000 }); m.halt();
    const halted = m.cores.state().halted;
    const P0b = 0xA3000200;
    m.dbgWrite(P0b, Uint8Array.from([...IMM(4), ...ST(BANK2 + 0x510), ...IMM(8), ...ST(BANK2 + 0x808), 0x44, 0xCA, 0xFF]));
    const r = m.getRegs(); r[9] = P0b; m.setRegs(r);
    const t0 = clock.t;
    m.cont({ budget: 500 }); if (m.paused()) m.halt();
    // the IPI's store is core 0's fourth instruction: t0 + 4 ns; the woken turn runs after core 0's next one
    ok(halted && (wake ? hit !== null && hit.pc === H2 && hit.t - t0 <= 12 && m.timeState().wakes === 1 && m.cores.evWakes[2] === 1 : hit === null && m.timeState().wakes === 0),
      `IPI for the halted core 2 (${wake ? 'wake events' : 'control, none'}): halted ${halted}, handler ${hit ? `at ${hit.t - t0} ns after core 0's start` : 'not reached in 500 instructions'}, wakes ${m.timeState().wakes}`);
    if (wake) {
      const snap = m.snapshot(), st0 = JSON.stringify(m.timeState()), t1 = clock.t;
      m.devices.corewake.due.push(2); m.devices.corewake.events += 5;
      m.cont({ budget: 3000 }); m.halt();
      m.restore(snap);
      ok(clock.t === t1 && JSON.stringify(m.timeState()) === st0 && m.devices.corewake.due.length === 0 && m.cores.evWakes[2] === 1,
        `restore with the wake device: t ${clock.t} (${t1}), ${JSON.stringify(m.timeState())} (${st0})`);
    }
  }
  // the lab's code moves the next event outside a run: [what, core 2's code after its set-up, does it halt, the lab's
  // code (m, the event's owner)]. Each puts an event at most 5 ns on; it must fire at its time
  const WORD = 0xA3000400, soon = (m, owner) => m.devices.sched.at(m.devices.clock.t + 5, owner, 1);
  for (const [what, code, lab] of [
    ['a request for the halted core 2, then its idle turn', [0xCB, 0xCA, 0xFF], (m) => {
      m.devices.intc.bankWrite(2, 0x510, 4, 4, false); m.devices.intc.ipiSet(2, 8);
      m.cores.idleTurn(200, 2);
    }],
    ['an event scheduled, then an idle turn', LOOP, (m, owner) => { soon(m, owner); m.cores.idleTurn(200, 2); }],
    ['an event scheduled in onWatch, inside an idle turn', [...ST(WORD), 0xCA, 0xFA], (m, owner) => {
      m.setWatchpoints([{ id: 1, lo: WORD, hi: WORD + 4, kind: 2, stop: true }]);
      m.cores.onWatch = () => { m.setWatchpoints([]); soon(m, owner); return true; };
      m.cores.idleTurn(200, 2);
    }],
    ['an event scheduled and register 15 moved on, then a hold', LOOP, (m, owner) => {
      soon(m, owner); m.setReg(15, m.getRegs()[15] + 10); m.timeHold(true); m.timeHold(false);
    }],
  ]) {
    for (const kept of [false, true]) {
      const m = mk({ nsPerInsn: 1 }), { clock, time } = m.devices, wakes = code[0] === 0xCB;
      if (kept) time.forget = () => {};
      load(m, LOOP);
      m.dbgWrite(P2, Uint8Array.from([...IMM(0x400), ...ST(IVAR2), ...code]));
      m.dbgWrite(H2, new Uint8Array(10).fill(0xCB));                   // the handler: ten nops up to its stop
      let handler = 0, fired = null, error = null;
      m.cores.onStop = (pc, api) => { handler = pc; return api.park('core 2 in its handler'); };
      m.cores.start(P2, 0xF00, { stops: [H2 + 10], halts: wakes ? [P2 + 12] : [] });
      m.cores.regs()[8] = 0x50002800;
      m.cores.interleave = true;
      m.cont({ budget: 1000 }); m.halt();
      const halted = m.cores.state().halted, n2 = m.cores.state().insns, keeps = time.next();   // (as a run's last commit leaves it)
      try { lab(m, { onEvent(key, at) { fired = at === clock.t; } }); m.cont({ budget: 100 }); m.halt(); } catch (e) { error = e.message; }
      if (wakes) fired = m.timeState().wakes === 1;
      const good = error === null && fired === true && (!wakes || handler === H2 + 10);
      ok(halted === wakes && keeps === Infinity && (kept ? !good && /an event in the past/.test(error ?? '') : good),
        `${what}${kept ? ' (control, the kept event not dropped)' : ''}: halted ${halted}, kept ${keeps}, fired ${fired}, handler 0x${handler.toString(16)}, core 2 +${m.cores.state().insns - n2}, ${error}`);
    }
  }
  ok(throws(() => createMachine({ rom: new Uint8Array(0x1000), time: { cores: 'some' } })), 'an unknown cores rule is refused');
  return { checks: t.checks, bad: t.bad };
}

// The ends of a hold of lab time (H-LABWAIT; docs/hle-gaps/4.8.md 4.8.58), on a blank image:
//   - core 0's kick of core 2 (its bank's +0x810 = 1) in a hold ends it after the kicking instruction: time moves
//     and core 2 takes its turns again. No interrupt waits for core 0 here, so the lab task's part has no say. A kick
//     of core 0's own bank ends nothing; the control, the controller's onKick out: time stands and core 2 does not run
//   - the lab task's wait right after another one, nothing run since: held from its call on; not with an interrupt
//     that CPU 0 is presented with there, a line raised with no instruction run (no core is kicked: onKick is out). A
//     line at level 0, not presented, leaves it held; so does the control, _irq_waits out. Both waits, settle and
//     elapse_until
export async function holdUnits() {
  const t = tester(), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const { LabTask } = await import('../src/lab/kernel.mjs');
  const { IntcDebug } = await import('../src/lab/irq.mjs');
  const P2 = 0xA3000100;
  const mk = () => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, quantum: 1000 }, time: { nsPerInsn: 1 } });
    m.dbgWrite(P2, Uint8Array.from([0x48, 0xCA, 0xFF]));
    m.cores.start(P2, 0); m.cores.interleave = true;
    return m;
  };
  for (const [what, bank, out] of [['core 2', BANK2, false], ['core 0 itself', BANK0, false], ['core 2, onKick out (control)', BANK2, true]]) {
    const m = mk(), { clock, intc } = m.devices;
    if (out) intc.onKick = null;
    load(m, [...IMM(1), ...ST(bank + 0x810), ...LOOP]);
    const t0 = clock.t;
    m.timeHold(true);
    m.cont({ budget: 4000 }); if (m.paused()) m.halt();
    const n = m.cores.state().insns, st = m.timeState(), ends = bank === BANK2 && !out, held = m.timeHold(false), rose = intc.kicks.length;
    ok(rose === 1 && held !== ends && (ends ? st.held === 1 && clock.t > t0 && n > 0 : st.held === 4000 && clock.t === t0 && n === 0),
      `a kick of ${what} in a hold: ${rose} kick, held at the end ${held}, ${st.held} instructions held, t +${clock.t - t0}, core 2 ran ${n}`);
  }
  for (const wait of ['settle', 'elapse_until']) {
    for (const [what, level, out, want] of [['none', null, false, true], ['a line at level 2', 4, false, false], ['a line at level 0', 0, false, true], ['a line at level 2, _irq_waits out (control)', 4, true, true]]) {
      const m = mk(), LINE = 60, sim = { m, u32: (x) => new DataView(m.dbgRead(x, 4).buffer).getUint32(0, true) };
      m.devices.intc.onKick = null;
      let held = null;
      // the kernel's twai_sem: whether time is held at its call
      const lt = Object.assign(Object.create(LabTask.prototype), { sim, settle_sem: 1, settle_log: [], elapse_log: [], nk: { intc: new IntcDebug(sim), svc: () => { held = m.timeHold(false); m.timeHold(held); return [0]; } } });
      if (out) lt._irq_waits = () => false;
      const run = () => { held = null; if (wait === 'settle') lt.settle(() => {}, () => false); else lt.elapse_until(m.devices.clock.t, () => m.devices.clock.t, () => {}); return held; };
      const first = run();
      if (level !== null) { m.devices.intc.bankWrite(0, 4 * LINE, level, 4, false); m.devices.intc.setLine(LINE, 1); }
      const again = run();
      ok(first === false && again === want && m.timeHold(false) === false, `${wait} right after a wait, ${what}: held ${again} (the first ${first})`);
    }
  }
  return { checks: t.checks, bad: t.bad };
}

// E143's targeted sessions with --time machine, through bin/session.mjs in a child (the model is fixed per process):
// the open (the shooting screen), S1 and S2 (a picture on the card), the menu and back, playback and back; with CPU 2
// and CPU 3 native (E143's defaults, CPU 3 since f8b7860a), under --irq any (H-IRQSTUB; until 2026-12-14 also
// pinned to the removed --irq tb, H-IRQGATE). Each step's GUI state and published frame equal the default's (the control
// without the option, which reports no time and none of the labels); the summary's time counts every native core's
// instructions (A-CORETIME; per covers cores 0, 2 and 3), the wake events fired (A-COREWAKE) and the scheduler's
// events (the timer's expiries)
const TOKENS = ['wait:1500', 's1', 's2', 'wait:1000', 'expect:card:DCIM/100OMSYS/P*.JPG', 'menu', 'wait:500', 'expect:gui=SS_MENU/ID_ST_MENU',
  'menu', 'wait:500', 'play', 'wait:1000', 'expect:gui=SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', 'play', 'wait:500', 'expect:gui=SS_COMMON/ID_ST_CA_REQ_DISP'];
export function mtimeSession() {
  const t = tester(), { ok } = t;
  const run = (args) => {
    const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', 'E143', ...args, ...TOKENS], { encoding: 'utf8', env: { ...process.env, OM_EMU_MODEL: 'E143' } });
    const docs = r.stdout.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
    return { status: r.status, steps: docs.filter((d) => !d.summary), summary: docs.find((d) => d.summary) ?? null, err: r.stderr };
  };
  // (machine time the default since 2026-12-03: the control pins --time lab)
  const off = run(['--time', 'lab']), any = run([]);
  const view = (x) => JSON.stringify(x.steps.map((s) => [s.token, s.ok, s.gui, s.frame]));
  ok(off.status === 0 && off.steps.length === TOKENS.length + 1 && off.steps[0].gui === 'SS_COMMON/ID_ST_CA_REQ_DISP',
    `control: status ${off.status}, ${view(off)} ${off.status ? off.err.slice(-400) : ''}`);
  ok(off.summary && !('time' in off.summary) && !off.summary.stand_ins.includes('A-INSNTIME') && !off.summary.stand_ins.includes('A-CORETIME'), `control: time ${JSON.stringify(off.summary?.time)}`);
  for (const [name, x] of [['the default (--time machine)', any]]) {
    ok(x.status === 0 && view(x) === view(off), `${name}: the steps' GUI states and frames equal the control's: status ${x.status}, ${view(x)} ${x.status ? x.err.slice(-400) : ''}`);
    const tm = x.summary?.time;
    ok(tm && tm.nsPerInsn === 2 && tm.cores === 'all' && tm.retired > 1e8 && tm.ns === 2 * tm.retired && tm.events > 10000 && tm.t === x.steps[x.steps.length - 1].lab_ns
      && tm.per[2] > 1e6 && tm.per[3] > 1e6 && Object.values(tm.per).reduce((a, n) => a + n, 0) === tm.retired && tm.wakes > 0, `${name}: the summary's time ${JSON.stringify(tm)}`);
    ok(['A-INSNTIME', 'A-TIMESLICE', 'H-RUNTOPAST', 'A-CORETIME', 'A-COREWAKE'].every((l) => x.summary?.stand_ins.includes(l)), `${name}: its labels in stand_ins`);
  }
  ok(any.summary?.stand_ins.includes('H-IRQSTUB') && !any.summary.stand_ins.includes('H-IRQGATE'), 'the default: H-IRQSTUB, no H-IRQGATE');
  return { checks: t.checks, bad: t.bad };
}

// The player's --time (host/playcli.mjs, web/args.mjs, host/session.mjs): Player.opts() names time only when it is
// not machine (the default since 2026-12-03) and insn_ns only when given (PlaySession turns them into the machine's time option); a --replay of a
// session.json whose args name another time is refused, one that names none (a session.jsonl, an older log) is not
export async function playerTimeUnits() {
  const t = tester(), { ok } = t;
  const { Player, replayTimeRefusal } = await import('../src/lab/player.mjs');
  const opts = (more) => new Player({ idle: 'off', out: '/tmp', tab: '7,1,1', ...more }, { wallClock: () => 0 }).opts();
  const o0 = opts({}), o1 = opts({ time: 'lab' }), o2 = opts({ time: 'machine' }), o3 = opts({ time: 'machine', insn_ns: 5 });
  ok(!('time' in o0) && o1.time === 'lab' && !('insn_ns' in o0) && !('time' in o2) && !('insn_ns' in o2) && !('time' in o3) && o3.insn_ns === 5,
    `Player.opts(): ${JSON.stringify([o0.time, o1.time, o2.time, o3.time, o3.insn_ns])}`);
  const doc = (args) => JSON.stringify({ args, inputs: [] });
  ok(replayTimeRefusal('d/session.json', doc({ time: 'machine' }), 'machine') === null && replayTimeRefusal('d/session.json', doc({ time: 'lab' }), 'lab') === null,
    'a log of the same time replays');
  ok(/ran with --time "machine": refused with --time lab/.test(replayTimeRefusal('d/session.json', doc({ time: 'machine' }), 'lab') ?? '')
    && /ran with --time "lab": refused with --time machine/.test(replayTimeRefusal('d/session.json', doc({ time: 'lab' }), 'machine') ?? ''), 'a log of the other time is refused');
  ok(replayTimeRefusal('d/session.json', doc({}), 'machine') === null && replayTimeRefusal('d/session.jsonl', '{"input":{}}\n', 'machine') === null
    && replayTimeRefusal('d/session.json', '{', 'lab') === null, 'a log naming no time (and a malformed one, replayEntries\' to report) is not checked');
  return { checks: t.checks, bad: t.bad };
}

// --replay under machine time (E143's firmware): a scripted session on the default time (machine) logs time in
// session.json's args; Player.run replays it on the default (machine time's labels in use, no --debug-api): the key
// inputs in the same order with the same GUI states before and after, each at exactly its logged lab time, and the
// replay's published frames include each of the session's. The replay runs the session's logged waits (its WAIT
// tokens, player.mjs run_input) as the session ran them: the camera application's stand-ins deliver at each step's
// end and each idle slice's (play.mjs end, idle_slice: camapp.tick), and under machine time what they run moves lab
// time, so a replay that waited once to each input delivered at other lab times. X, 2026-12-04, E143's native TAKE
// route (--take auto): the session's WAIT after S2's press ended at 6,058,719,794 ns, where the tick sent the DISPLAY
// replies and started S-TAKEPIC's capture (16,490,280 ns of lab time), and its capture end ran at the end of a frame's
// idle slice (5,658,602 ns); the replay's one wait delivered the replies at the next input's lab time and the capture
// end at the S2 release's, 5,668,252 ns late, its frames other than the session's (control: the log with its waits
// dropped, the replay's one wait to each key input: S1's press 34,584,702 ns late, X). That one wait otherwise met the firmware at the session's instruction (bit-exact since 2026-12-03:
// H-LABWAIT keeps the lab's own wait code, its doorbell stores and the records' GUI readings out of lab time, no
// S-EXPOSE plan follows a wait, and the idle point's moves of lab time, disptask.mjs idle_time, are RUN_TO_EVENT's run
// to the device scheduler's next event, as the waits' own runs are). The session's WAIT steps end with the DISPLAY
// task's vsync wait open and settle on (K-DISPVSYNC, vsync_rest). A replay's wait to an input's lab time ends at it
// with no step rest after it (play.mjs replay_wait): under control camapp 3 (E143's default) the session's WAIT
// before S1's release ended at its frame's boundary through the Player's frame (an idle slice, the DISPLAY task's
// vsync wait open), and a rest settled the replay on to the next frame, 16,642,058 ns late (X, 2026-12-03; control:
// the mutant replay-wait-rest keeps the rest: replay_wait from a frame boundary with that wait open runs past its
// lab time with it, ends at it without; docs/hle-gaps/4.1.md 4.1.42); and that idle slice's run to the boundary, where the frame's event is due, ends one instruction past it as
// the replay's run through the event does (display.mjs run_to_event; before, 2 ns late, X). Control: with --time lab
// the replay is refused before a session starts
export async function mtimeReplay() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs'), os = await import('node:os');
  const { openSession } = await import('../host/session.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const E = await import('../checks/lib/env.mjs');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'mtime-replay-'));
  try {
    // (the session's steps that end with the DISPLAY task's vsync wait open and settle on, play.mjs vsync_rest)
    const { PlaySession } = await import('../src/lab/play.mjs'), vrestOwn = PlaySession.prototype.vsync_rest;
    let vrest = 0;
    PlaySession.prototype.vsync_rest = function (label) { const x = vrestOwn.call(this, label); if (x) vrest++; return x; };
    let recs;
    try {
      const s = await openSession({ model: 'E143', out, say: () => {} });
      recs = s.run(['wait:1500', 's1', 's2', 'wait:500']);
      s.close();
    } finally { PlaySession.prototype.vsync_rest = vrestOwn; }
    const text = fs.readFileSync(path.join(out, 'session-1.json'), 'utf8'), logged = JSON.parse(text);
    ok(recs.every((r) => r.ok) && logged.args.time === 'machine', `the session: ${JSON.stringify(recs.map((r) => [r.token, r.ok]))}, args.time ${logged.args.time}`);
    const keys = (doc) => doc.inputs.filter((e) => e.input.type === 'key').map((e) => ({ id: `${e.input.id}:${e.input.action}`, lab_ns: e.lab_ns, before: e.record?.state_before ?? null, after: e.record?.state_after ?? null }));
    // the log with its waits dropped (the controls): the replay waits once to each input
    const nowaits = JSON.stringify({ ...logged, inputs: logged.inputs.filter((e) => !(e.input.type === 'token' && /^WAIT(_UNTIL)?:/.test(e.input.token))) });
    const replay = (time, mutant = null, log = text) => {
      const frames = new Set();
      let doc = null;
      const env = { rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, ...E.scpuEnv(), wallClock: () => performance.now() / 1000,
        readReplay: () => log, logSink: (name, body) => { if (name === 'session.json') doc = JSON.parse(body); }, onFrame: (w, h, raw, meta) => { frames.add(meta.sha16); } };
      const p = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, lv_frames: 'auto', replay: 'log/session.json', ...(time !== null ? { time } : {}), ...(mutant ? { x_mutant: mutant } : {}) }, env);
      let used = [];
      const close = p.close_session.bind(p);
      p.close_session = () => { if (p.session?.lab && !used.length) used = p.stand_ins_in_use(); close(); };
      p.submit({ type: 'control', op: 'quit' });
      try { p.run(); } catch (e) { return { error: e.message }; }
      return { frames, doc, used, error: p.error?.message ?? null };
    };
    const m = replay(null), want = keys(logged), got = m.doc ? keys(m.doc) : [];
    const late = got.map((k, i) => k.lab_ns - (want[i]?.lab_ns ?? NaN));
    ok(!m.error && want.length === 4 && got.length === want.length && got.every((k, i) => k.id === want[i].id && k.before === want[i].before && k.after === want[i].after),
      `--replay with --time machine: the key inputs ${JSON.stringify(got.map((k) => [k.id, k.after]))}, the session's ${JSON.stringify(want.map((k) => [k.id, k.after]))} ${m.error ?? ''}`);
    ok(late.length === 4 && late.every((d) => d === 0), `--replay with --time machine: the inputs at their logged lab times (off by ${JSON.stringify(late)} ns)`);
    ok(recs.every((r) => !r.frame || m.frames?.has(r.frame)) && m.used.includes('A-INSNTIME'), `--replay with --time machine: frames ${[...(m.frames ?? [])]}, the session's ${recs.map((r) => r.frame)}; A-INSNTIME ${m.used.includes('A-INSNTIME')}`);
    ok(m.used.includes('K-DISPVSYNC') && m.used.includes('H-LABWAIT') && vrest > 0, `--replay with --time machine: K-DISPVSYNC and H-LABWAIT in use (${m.used.includes('K-DISPVSYNC')}, ${m.used.includes('H-LABWAIT')}), the session's steps that settled on with the DISPLAY task's vsync wait open: ${vrest}`);
    const lateOf = (x) => (x.doc ? keys(x.doc).map((k, i) => k.lab_ns - (want[i]?.lab_ns ?? NaN)) : []);
    const d = replay(null, null, nowaits), dlate = lateOf(d);
    ok(!d.error && dlate.length === 4 && dlate.some((x) => x > 0), `control: --replay of the log with its waits dropped: inputs late (off by ${JSON.stringify(dlate)} ns) ${d.error ?? ''}`);
    // control: the replay's wait (play.mjs replay_wait, the Player's --replay wait) where the DISPLAY task's vsync wait
    // is open, as an idle slice to a frame boundary leaves it (rule (2)): in a session of its own, after 'wait:1500 s1',
    // frame by frame (at most 90) to such a boundary, replay_wait 1 ms on ends there; at the next one with the mutant
    // replay-wait-rest's rests it runs past it (the rest settles on to the frame). Until H-AUDSTART ran before the lens's
    // start (docs/hle-gaps/4.1.md 4.1.37, 4.1.42) this control was the replay of the log with its waits dropped with
    // the mutant, where the session's WAIT before S1's release had ended at such a boundary (X: 5274.442 ms, the release
    // 16,642,056 ns late); since then none of the session's four keys has (X: the wait open at 3873.085, 4490.350 and
    // 5241.205 ms, the keys at 4973.010, 5208.252, 5874.979 and 6158.587; the mutant's replay as on time as without it)
    const sliceOwn = PlaySession.prototype.idle_slice, rw = [];
    let ps = null;
    PlaySession.prototype.idle_slice = function (target) { ps = this; return sliceOwn.call(this, target); };
    const out2 = fs.mkdtempSync(path.join(os.tmpdir(), 'mtime-replaywait-'));
    try {
      const s = await openSession({ model: 'E143', out: out2, say: () => {} });
      const pre = s.run(['wait:1500', 's1']);
      for (let k = 0; k < 90 && rw.length < 2 && pre.every((x) => x.ok); k++) {
        ps.to_boundary();
        if (!ps.lab.display_task?.vsync_waiting) continue;
        const to = ps.lab.lab_time() + 1e6, mutant = rw.length ? 'replay-wait-rest' : null;
        ps.replay_wait(to, mutant);
        rw.push({ mutant, past: ps.lab.lab_time() - to });
      }
      s.close();
    } catch (e) { rw.push({ error: e.message.slice(0, 300) }); } finally { PlaySession.prototype.idle_slice = sliceOwn; fs.rmSync(out2, { recursive: true, force: true }); }
    ok(rw.length === 2 && rw[0].past === 0 && rw[1].past > 0, `control: the replay's wait 1 ms on from a frame boundary with the DISPLAY task's vsync wait open ends at its lab time, with the mutant replay-wait-rest's rests past it: ${JSON.stringify(rw)}`);
    const l = replay('lab');
    ok(/ran with --time "machine": refused with --time lab/.test(l.error ?? ''), `control: --replay with --time lab refused: ${l.error}`);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
  return { checks: t.checks, bad: t.bad };
}

// The player's --camapp beside its --time (docs/hle-gaps/4.3.md 4.3.30): the default ('auto', or absent) is control
// camapp 3 on E143 with the play module and S-TAKEPIC on, camapp 1 on every other body; --camapp 1 keeps camapp 1's
// session (no HLS component, S-RELSEQ's release) for comparison; a --replay of a session.json whose args name another
// camapp is refused (a log of play before 2026-12-03 names '1'), one that names none is not checked
export async function playerCamappUnits() {
  const t = tester(), { ok } = t;
  const { Player, replayCamappRefusal } = await import('../src/lab/player.mjs');
  const { CAMAPP_DEFAULT, camappOf } = await import('../src/lab/camapp.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const flags = (more) => {
    const pl = new Player({ idle: 'off', out: '/tmp', tab: '7,1,1', ...more }, { wallClock: () => 0 });
    return [pl.camapp_components, pl.camapp_native_tra, pl.camapp_play_native, pl.take_reply].map(Number).join('');
  };
  ok(CAMAPP_DEFAULT === (MODEL === 'E143' ? 3 : 1) && camappOf(undefined) === CAMAPP_DEFAULT && camappOf('auto') === CAMAPP_DEFAULT && camappOf('1') === 1 && camappOf(3) === 3,
    `CAMAPP_DEFAULT on ${MODEL}: ${CAMAPP_DEFAULT}; camappOf ${[undefined, 'auto', '1', 3].map(camappOf)}`);
  const c3 = MODEL === 'E143' ? '1111' : null, d = flags({}), a = flags({ camapp: 'auto' }), one = flags({ camapp: '1' }), off = flags({ camapp: '3', play_native: 'off' });
  ok((c3 === null || (d === c3 && a === c3)) && one === '0000' && off === '1101',
    `the Player's flags (components, native transactions, play module, S-TAKEPIC): default ${d}, auto ${a}, --camapp 1 ${one}, --camapp 3 --play-native off ${off}`);
  const doc = (args) => JSON.stringify({ args, inputs: [] });
  ok(replayCamappRefusal('d/session.json', doc({ camapp: '1' }), '1') === null && replayCamappRefusal('d/session.json', doc({ camapp: 'auto' }), undefined) === null
    && replayCamappRefusal('d/session.json', doc({ camapp: String(CAMAPP_DEFAULT) }), 'auto') === null, 'a log of the same camapp replays');
  ok(/control camapp 1 .*refused with control camapp 3 \(give --camapp 1\)/.test(replayCamappRefusal('d/session.json', doc({ camapp: '1' }), '3') ?? '')
    && /control camapp 3 .*refused with control camapp 1 \(give --camapp 3\)/.test(replayCamappRefusal('d/session.json', doc({ camapp: '3' }), '1') ?? ''), 'a log of another camapp is refused');
  ok(replayCamappRefusal('d/session.json', doc({}), 'auto') === null && replayCamappRefusal('d/session.jsonl', '{"input":{}}\n', '3') === null
    && replayCamappRefusal('d/session.json', '{', '1') === null, 'a log naming no camapp (and a malformed one) is not checked');
  return { checks: t.checks, bad: t.bad };
}

export async function mtimeUnits() {
  const parts = [schedUnits(), await timerUnits(), await machineUnits(), await eventErrorUnits(), await coresTimeUnits(), await holdUnits(), await playerTimeUnits(), await playerCamappUnits()];
  return { checks: parts.reduce((n, p) => n + p.checks, 0), bad: parts.flatMap((p) => p.bad) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const both = (a, b) => ({ checks: a.checks + b.checks, bad: [...a.bad, ...b.bad] });
  const r = process.argv.includes('--session') ? both(mtimeSession(), await mtimeReplay()) : await mtimeUnits();
  console.log(`machine-owned time (src/dev/sched.mjs)${process.argv.includes('--session') ? ', E143\'s targeted sessions' : ''}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
