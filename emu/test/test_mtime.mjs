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
//   mtimeSession  (E143's firmware) a play session to the shooting screen with --time machine (below)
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

// the timer block's scenario on a fresh machine, with the time option (its scheduler) or without (the pull source)
async function timerScenario(createMachine, time) {
  const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, ...(time ? { time: { nsPerInsn: 2 } } : {}) });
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
  return { out, queue, fired: time ? m.devices.sched.fired : null };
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
  ok(pull.queue === null && ev.fired > 0, `events fired on the scheduler: ${ev.fired}`);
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
    // off (the default): instructions move no time, no scheduler
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0 });
    load(m, LOOP);
    m.cont({ budget: 5000 }); m.halt();
    ok(m.devices.clock.t === 0 && m.timeState() === null && !('sched' in m.devices) && !('time' in m.devices) && !m.machineTime,
      `time off: t ${m.devices.clock.t}, state ${m.timeState()}, devices ${Object.keys(m.devices).join(',')}`);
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
  }
  {
    // without the option a RUN_TO_EVENT into the past stays refused (the control)
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0 });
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

// E143 to the shooting screen with --time machine, through bin/session.mjs in a child (the model is fixed per process):
// the shooting screen's GUI state with a published frame, the summary's time (instructions counted, their lab time,
// the scheduler's events: the timer's expiries) and the labels in use; control: the same session without the option
// reports no time and none of the labels
export function mtimeSession() {
  const t = tester(), { ok } = t;
  const run = (args) => {
    const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', 'E143', ...args, 'wait:1500'], { encoding: 'utf8', env: { ...process.env, OM_EMU_MODEL: 'E143' } });
    const docs = r.stdout.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
    return { status: r.status, steps: docs.filter((d) => !d.summary), summary: docs.find((d) => d.summary) ?? null, err: r.stderr };
  };
  const on = run(['--time', 'machine']), off = run([]);
  const shooting = (x) => x.status === 0 && x.steps.length === 2 && x.steps.every((s) => s.ok && s.gui === 'SS_COMMON/ID_ST_CA_REQ_DISP' && typeof s.frame === 'string');
  ok(shooting(on), `--time machine: the shooting screen with a frame: status ${on.status}, ${JSON.stringify(on.steps.map((s) => [s.token, s.ok, s.gui, s.frame, s.error ?? null]))} ${on.status ? on.err.slice(-400) : ''}`);
  const tm = on.summary?.time;
  ok(tm && tm.nsPerInsn === 2 && tm.retired > 1e7 && tm.ns === 2 * tm.retired && tm.events > 1000 && tm.t === on.steps[1].lab_ns, `--time machine: the summary's time ${JSON.stringify(tm)}`);
  ok(['A-INSNTIME', 'A-TIMESLICE', 'H-RUNTOPAST'].every((l) => on.summary?.stand_ins.includes(l)), '--time machine: its labels in stand_ins');
  ok(shooting(off) && off.summary && !('time' in off.summary) && !off.summary.stand_ins.includes('A-INSNTIME'), `control, time lab: status ${off.status}, time ${JSON.stringify(off.summary?.time)}`);
  return { checks: t.checks, bad: t.bad };
}

export async function mtimeUnits() {
  const parts = [schedUnits(), await timerUnits(), await machineUnits()];
  return { checks: parts.reduce((n, p) => n + p.checks, 0), bad: parts.flatMap((p) => p.bad) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = process.argv.includes('--session') ? mtimeSession() : await mtimeUnits();
  console.log(`machine-owned time (src/dev/sched.mjs)${process.argv.includes('--session') ? ', E143 to the shooting screen' : ''}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
