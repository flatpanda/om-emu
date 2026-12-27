// CPU 1 natively without a native CPU 2 (--cpu1 native on E137, E144 and E148; src/lab/cpu1.mjs Cpu1Alone, H-CPU1ALONE;
// src/fw/facts-cores.mjs cpu1Boot; docs/hle-gaps/4.6.md 4.6.37), one body per process:
//   OM_EMU_MODEL=E137|E144|E148 node emu/test/test_cpu1_alone.mjs [--frames]
//   OM_EMU_MODEL=E139|E142 node emu/test/test_cpu1_alone.mjs     (--cpu1 native refused by the body's name, nothing run)
// The places the rules read, against BODY (read from each block's disassembly). A session: the boot, the four tasks
// CPU 1 starts and their entries, the stores to the word CPU 2 waits for and to the command loop's own, each by core
// 1, the loop's passes, the menu key, and CREQ from CPU 0 run by CPUCALL1 on core 1 with its slot released, twice, with
// the same callback on CPU 0 as the control; what the summary says is stood in; and a session with --cpu1 auto, which has
// no core 1. The refusals: --strict cache, no queue bind tables, markers already set, a second fill, a task core 1's
// kernel may not start, another task in the third one's id word, a fill or a word of the loop's out of its
// place, a boot that halts early, and one whose core 1 never gets to its command loop. A reset asked for on core 1
// may be raised only at the next key or step (at once where it stops one of the core's idle turns). States are waited
// for, up to WAIT_MS of lab time. --frames writes start.png and menu.png
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { CALLER, runtime } from '../src/lab/hle.mjs';
import { pngRaw } from '../host/server.mjs';
import { MODEL, A, fact } from '../src/fw/model.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { loadImage, loadBlock, loadNand, createHash } from '../checks/lib/env.mjs';
import { WATCHDOG_E143 } from '../src/fw/facts-const.mjs';
import { coreStarts, cpu1Boot } from '../src/fw/facts-cores.mjs';
import { PlaySession } from '../src/lab/play.mjs';
import { Player } from '../src/lab/player.mjs';
import { NativeKernel } from '../src/lab/kernel.mjs';
import { CPU1_ALONE_STAND_INS } from '../src/lab/cpu1.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';
import { PLAYER_PARSER } from '../scenarios/session_replay.mjs';

// [task entries], [the id words of CPU 1's tasks], [of CPU 0's link tasks], the idle word, the command loop and its
// pass, the fill's range, the release word CPU 1's entry waits for, CPUCALL1's `calls (a1)`, CREQ (D, each from its own
// block; E137's as first read by hand before the rule)
const BODY = {
  E137: { entry: 0x500062fc, tasks: [0x50006493, 0x5003263e, 0x500368f7, 0x500337aa], ids: [0x1027, 0x1028, 0x100f], link: [0x60040c22, 0x60040c24],
    idle: 0xa2566000, loop: 0x50036ca3, pass: 0x50036f01, cleared: [0x620a2000, 0x62527100], release: null, calls: 0x50036963, creq: 0x500366c2 },
  E144: { entry: 0x50007097, tasks: [0x50007238, 0x50032866, 0x5003594c, 0x500339e8], ids: [0x1029, 0x102a, 0x100f], link: [0x6004145c, 0x6004145e],
    idle: 0xa2598800, loop: 0x50037429, pass: 0x50037687, cleared: [0x6205bd80, 0x62550800], release: 0xa26276a4, calls: 0x500359b8, creq: 0x50035717 },
  E148: { entry: 0x50007597, tasks: [0x50007738, 0x50032866, 0x5003596c, 0x500339e8], ids: [0x1029, 0x102a, 0x100f], link: [0x60041476, 0x60041478],
    idle: 0xa25e6d80, loop: 0x50037449, pass: 0x500376ad, cleared: [0x6205bd80, 0x6259ed80], release: 0xa2675c24, calls: 0x500359d8, creq: 0x50035737 },
}[MODEL];
const REFUSED = ['E139', 'E142'];                     // the rule reads E139's places and not E142's; neither is run
assert(BODY || REFUSED.includes(MODEL), `test_cpu1_alone: ${MODEL} is not one of its bodies`);
const NAMES = ['BOOT_CPU1', 'CPUCONN1', 'CPUCALL1', 'CONTEST_CPU1'], MAGIC = 0x77777777, CPU2_READY = 0x8ff00048;
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;
const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
if (!BODY) {
  assert.throws(() => new PlaySession(env, { opts: { cpu1: 'native' } }), new RegExp(`^\\w*Error: --cpu1 native: CPU 1 was not run on ${MODEL} `));
  assert.equal(new PlaySession(env).cpu1_native, false);
  console.log(`${MODEL}'s CPU 1: passed (--cpu1 native refused)`);
  process.exit(0);
}
assert.throws(() => new PlaySession({ ...env, strict: 'cache' }, { opts: { cpu1: 'native' } }), /strict cache/);
const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, cpu1: 'native', cpu2: 'stand-in' };
// --cpu1 auto, as a session opens it: CPU 0 alone, and CPU 1 not among what is run or stood in natively
{
  const p = new Player({ ...args, cpu1: 'auto', cpu2: 'auto' }, env);
  try {
    p.open_session();
    const s = p.session, used = p.stand_ins_in_use();
    assert.deepEqual([s.cpu1, s.cpu2, s.cpu3, s.lab.sim.m.cores ?? null, s.status().screen], [null, null, null, null, 'shooting']);
    assert(used.includes('S-CPU2') && !used.some((x) => CPU1_ALONE_STAND_INS.includes(x)), `--cpu1 auto: ${used.join(' ')}`);
    console.log('--cpu1 auto', s.status().screen, 'no other core');
  } finally { p.close_session(); }
}
const pl = new Player(args, env);
let other = null, last = null;
// the firmware's own stores to the word CPU 2 waits for and to the command loop's, [word, value, core], from right
// before core 1's start (the harness's writes are no CPU accesses)
const stores = [], bringUp = PlaySession.prototype.cpu1_bring_up;
PlaySession.prototype.cpu1_bring_up = function () {
  const m = this.lab.sim.m;
  m.setWatchpoints([CPU2_READY, BODY.idle].map((lo) => ({ id: h8(lo), lo, hi: lo + 4, kind: 2, stop: false })), { onLog: (r) => stores.push([r.addr, r.value, m.cores.cur]) });
  return bringUp.call(this);
};
try {
  try { pl.open_session(); } finally { PlaySession.prototype.cpu1_bring_up = bringUp; }
  const s = pl.session, cpu = s.cpu1;
  assert(cpu && !s.cpu2);
  const { lab } = s, sim = lab.sim, cores = sim.m.cores;
  console.log('Boot', JSON.stringify(cpu.boot_result));
  console.log('After startup', JSON.stringify(cpu.status()), cpu.passes, s.status().screen);
  assert.equal(cpu.problem(), null);
  assert(lab.xcpu_served.has(1));
  assert.deepEqual(cores.others, [1]);
  // what the rules read, against the block as read by hand, and what ran
  const P = cpu.at;
  assert.deepEqual([P.boot, P.idle, P.loop, P.pass, P.ready, P.cleared, P.link, cpu.released], [BODY.tasks[0], BODY.idle, BODY.loop, BODY.pass, CPU2_READY, BODY.cleared, BODY.link, BODY.release]);
  assert.deepEqual(cpu.boot_result.started, BODY.tasks.map((e, i) => [h8(e), NAMES[i]]));
  assert.deepEqual(cpu.started, cpu.boot_result.started);
  const k1 = new NativeKernel(lab, 1), ids = P.tasks.map((w) => { const b = sim.read(w, 2); return b[0] | b[1] << 8; });
  assert.deepEqual(ids, BODY.ids);
  assert.deepEqual(ids.map((id) => k1.entry(id)), BODY.tasks.slice(1));
  assert.deepEqual(ids.slice(0, 2).map((id) => k1.state(id) & 0xf), [4, 4], 'CPUCONN1 and CPUCALL1 wait');
  assert.equal(cpu.boot_result.clears, 1);
  assert.equal(cpu.boot_result.released, MAGIC);
  if (BODY.release !== null) assert.equal(sim.u32(BODY.release), 1);
  const used = pl.stand_ins_in_use();
  // what stands in: the whole list, each row saying what it is with CPU 1 alone, and nothing of E143's other cores
  assert.deepEqual(CPU1_ALONE_STAND_INS.filter((x) => !used.includes(x)), []);
  for (const x of CPU1_ALONE_STAND_INS) if (x !== 'K-CFLUSH1') assert.match(STAND_INS[x], /H-CPU1ALONE|E137 1\.7, E144 1\.2 and E148 1\.1/, x);
  assert.deepEqual(used.filter((x) => /CPU[123]|BOOTSYNC|DBGSUP|CA53PWR|KICK/.test(x) && !CPU1_ALONE_STAND_INS.includes(x)).sort(), ['S-CPU2', 'S-CPU3']);
  assert.equal(sim.m.devices.intc.kicks.length, 0, 'no kick (A-KICK is not used)');
  if (pl.machine_time()) assert(used.includes('A-COREWAKE') && used.includes('A-CORETIME'));
  const idle = sim.u32(BODY.idle);
  console.log('Command loop', idle.toString(16), cpu.entered, cpu.passes);
  assert.equal(cpu.boot_result.idle, 0);
  assert.equal(idle, MAGIC);
  assert(cpu.entered && cpu.passes > 0);
  console.log('Stores', JSON.stringify(stores));
  assert.deepEqual(stores, [[CPU2_READY, MAGIC, 1], [BODY.idle, MAGIC, 1]], 'each set once, by core 1, in this order');
  sim.m.setWatchpoints([]);
  const WAIT_MS = 3000, until = (what, done) => {
    const from = lab.lab_time();
    while (!done()) {
      assert(lab.lab_time() - from < WAIT_MS * 1e6, `${what}: not within ${WAIT_MS} ms of lab time (screen ${s.status().screen}, ${cpu.passes} passes)`);
      s.idle_slice(lab.lab_time() + 10e6);
    }
    return Math.round((lab.lab_time() - from) / 1e6);
  };
  const snap = (name) => {
    if (!process.argv.includes('--frames')) return;
    const [w, h, pixels] = s.frame(pl.a.compose, true);
    writeFileSync(name + '.png', pngRaw(w, h, pixels), { flag: 'wx' });
  };
  snap('start');
  const key = (want) => {
    const before = cpu.passes;
    s.key('menu', 'down'); s.camapp.pump();
    s.key('menu', 'up'); s.camapp.pump();
    const ms = until(`the ${want} screen after the menu key, the command loop going on beside it`, () => s.status().screen === want && cpu.passes > before);
    console.log('Menu key', want, `${ms} ms`, cpu.passes);
  };
  key('menu');
  snap('menu');

  // Synthetic callback in the harness's stub page, using the firmware's
  // actual CPUCALL1 task and CREQ sender. mov (0x8050),d0 / mov d0,(a0) / rets.
  const callback = CALLER + 0x7c0, result = CALLER + 0x7d0;
  const code = Uint8Array.of(0x30, 0x50, 0x80, 0x60, 0xf0, 0xfc);
  assert(sim.read(callback, 20).every(b => b === 0));
  sim.write(callback, code);
  sim.word(result, 0xffffffff);
  const calls = [], old = cores.onStops[1];
  // CPUCALL1's `calls (a1)`, then `clr d0`, `mov d0,(a2)` (the slot's release) and the bra after it
  assert.deepEqual([...sim.read(runtime(BODY.calls), 5)], [0xf0, 0xf1, 0x00, 0x62, 0xca]);
  assert.equal(A(0x50036120), BODY.creq);
  const sites = [runtime(BODY.calls), callback, runtime(BODY.calls + 2), runtime(BODY.calls + 4)];
  cores.addStops(sites, 1);
  cores.onStops[1] = (pc, api) => {
    if (!sites.includes(pc)) return old(pc, api);
    calls.push([sites.indexOf(pc), api.core, api.R[4] >>> 0, api.R[6] >>> 0, api.u32(result), api.u32(api.R[6] >>> 0)]);
    return 'step';
  };
  // The very same callback must report zero on the sending core.
  const send = d0 => lab.call(BODY.creq, { d0, a0: callback, a1: result }, null, [0xf0, 0x38], 200000);
  const local = send(0);
  console.log('CPU 0 control', local.d0, sim.u32(result), 'CPU 1 stops', calls.length);
  assert.equal(local.d0, 0);
  assert.equal(sim.u32(result), 0);
  assert.equal(calls.length, 0);
  for (let n = 1; n <= 2; n++) {
    calls.length = 0;
    sim.word(result, 0xffffffff);
    const before = cpu.status();
    const reply = send(1);
    console.log('CREQ', n, 'status', reply.d0);
    s.settle('CPU 1 request');
    until('the request run and its slot released', () => calls.length >= 4);
    const after = cpu.status();
    console.log('Completion', sim.u32(result), calls, 'interrupts', after.accepted - before.accepted, cpu.problem());
    assert.equal(reply.d0, 0);
    assert.equal(sim.u32(result), 1);
    assert.deepEqual(calls.map(c => c[0]), [0, 1, 2, 3]);
    assert.equal(calls[1][2], result);
    assert.equal(calls[1][4], 0xffffffff);
    assert.equal(calls[2][4], 1);
    assert.equal(calls[0][5], callback);
    assert.equal(calls[3][5], 0);
    assert(calls.every(c => c[1] === 1 && c[3] === calls[0][3]));
    assert(after.accepted > before.accepted);
    assert.equal(cpu.problem(), null);
  }
  key('shooting');
  assert.equal(cpu.problem(), null);

  // the refusals of a running core 1, on its own stops: a second fill, a fill of another range, a task it may not start
  const stops = cpu.stops(), parked = (pc, R) => { let why = null; stops.get(runtime(pc))({ R, park: (w) => { why = w; } }); return why; };
  assert.match(parked(P.clear, BODY.cleared.map((x) => x | 0)) ?? '', /unexpected CPU 1 clear/);
  cpu.clears = 0;
  assert.match(parked(P.clear, [BODY.cleared[0] | 0, BODY.cleared[1] + 4 | 0]) ?? '', /unexpected CPU 1 clear/);
  cpu.clears = 1;
  const started = cpu.started.length;
  assert.match(parked(A(0x50011825), Object.assign([], { 6: runtime(P.call_tasks[2]) | 0 })) ?? '', /unknown CPU 1 task/);
  assert.equal(cpu.started.length, started);
  // a task of CPU 1's that is none of the four, for the refusals below; and a row this session alone runs
  for (const [tid, [entry]] of k1.tasks()) if (!BODY.tasks.includes(entry) && !P.call_tasks.includes(entry)) { other ??= [0x1000 | tid, entry]; }
  cpu.standIns.push('H-DSPINIT');
  assert(pl.stand_ins_in_use().includes('H-DSPINIT'));

  // the reset request on core 1 (verdicts.mjs coreResetWatch), by calls posted to it that jump to the sub-CPU watchdog's
  // set: 10 s is housekeeping, kept with the core's number, and core 1 runs on; 1 s is a request for a reset, which
  // parks core 1, and the next key or step raises it, not the time that only passes. The last thing here: core 1 does not run again
  const watch = fact('scpu.watchdog', WATCHDOG_E143), asks = CALLER + 0x7e0;
  assert(sim.read(asks, 32).every((b) => b === 0));
  for (const pc of [watch.set, ...(watch.inline ?? [])]) assert(stops.has(runtime(pc)), `core 1 stops at ${h8(pc)}`);
  const give = (n, ask) => {
    const to = runtime(watch.set) - (ask + 2);                          // mov n,d0; jmp the set
    sim.write(ask, Uint8Array.of(0x80, n, 0xdc, to & 0xff, to >> 8 & 0xff, to >> 16 & 0xff, to >> 24 & 0xff));
    lab.call(BODY.creq, { d0: 1, a0: ask, a1: 0 }, null, [0xf0, 0x38], 200000);
    s.settle('CPU 1 request');
  };
  lab.watchdog_sets.length = calls.length = 0;
  give(10, asks);
  until('the set of 10 s run and its slot released', () => calls.length >= 3);
  assert.deepEqual([lab.watchdog_sets.map((w) => [w.n, w.core]), cpu.problem()], [[[10, 1]], null]);
  const reset = /--cpu1 native: core 1: the firmware asked for a reset of the camera: it set the sub-CPU's watchdog to 1 s/;
  let said = null;                                                     // (a stop in an idle turn of core 1 would be raised there)
  try { give(1, asks + 16); until('core 1 parked', () => cpu.problem() !== null); } catch (e) { said = e.message; }
  let next = null;
  const st = cpu.status();
  try { s.key('menu', 'down'); } catch (e) { next = e.message; }
  console.log('Reset request', JSON.stringify({ parked: st.parked, pc: st.pc, halted: st.halted, sets: lab.watchdog_sets, stops: calls, code: [...sim.read(asks, 32)], said, next }));
  assert.match(cpu.problem() ?? '', reset);
  assert.match(next ?? '', reset);
} finally { pl.close_session(); }

// sessions that must not open: a marker CPU 1 sets already set, the queue bind tables' init left out
const refused = (edit, after) => {
  const p = new Player(args, env), up = PlaySession.prototype.cpu1_bring_up;
  let err = null;
  PlaySession.prototype.cpu1_bring_up = function () { last = this; edit?.(this); const r = up.call(this); after?.(this); return r; };
  try { p.open_session(); } catch (e) { err = e; } finally {
    PlaySession.prototype.cpu1_bring_up = up;
    p.close_session();
  }
  console.log('Refused', err?.message.slice(0, 160));
  return err?.message ?? '';
};
assert.match(refused((s) => s.lab.sim.word(CPU2_READY, MAGIC)), /startup markers already set/);
assert.match(refused((s) => { s.lab.queue_bind = null; }), /queue bind tables are not set/);
// another of CPU 1's tasks, and CPU 2's contest task, in the third start's id word: the task is told by its place
const id3 = (id) => (s) => s.lab.sim.write(cpu1Boot(s.lab.image, coreStarts(s.lab.image, 3), 3).tasks[2], Uint8Array.of(id & 0xff, id >> 8));
// the last a task no other check would refuse: CPU 1's, and none of the others
assert.match(refused(id3(BODY.ids[1])), /H-CPU1ALONE: CONTEST_CPU1's task 0x10/);
assert.match(refused(id3(0x200f)), /H-CPU1ALONE: CONTEST_CPU1's task 0x200f .*, a task of CPU 2/);
assert(other, 'a further task of CPU 1');
assert.match(refused(id3(other[0])), new RegExp(`CONTEST_CPU1's task 0x${other[0].toString(16)} .*: entry ${h8(other[1])}, not CPU 1's ${h8(BODY.tasks[3])}`));
// the places the rule reads, edited in the lab's copy of the block: a fill that ends past the DRAM, and the command
// loop's word one that the lab writes; each before CPU 0's link tasks start
const word = (from, to) => (s) => {
  const g = Uint8Array.from(s.lab.image), le = (v) => [0, 8, 16, 24].map((n) => v >>> n & 0xff), find = Buffer.from([...from.slice(0, -1), ...le(from.at(-1))]);
  const at = Buffer.from(g.buffer).indexOf(find);
  assert(at >= 0);
  g.set(le(to), at + find.length - 4);
  s.lab.image = g;
};
const LOOP_WORD = [0xfc, 0xcc, 0x77, 0x77, 0x77, 0x77, 0xfc, 0x81, BODY.idle], FILL_END = [0xfc, 0xcd, BODY.cleared[1]];
for (const [edit, says] of [[word(FILL_END, 0xfffffffc), /init's fill .* is not inside the DRAM/], [word(FILL_END, 0x60000004 + BOARD.dram_size), /init's fill .* is not inside the DRAM/],
  [word(LOOP_WORD, 0x8ff00044), /the command loop's word 0x8ff00044 is not/], [word(LOOP_WORD, 0xa0000000 + BOARD.dram_size), /the command loop's word .* is not/],
  ...(BODY.release === null ? [] : [[word(LOOP_WORD, BODY.release), /the command loop's word .* is not/]])]) {
  assert.match(refused(edit), says);
  assert.equal(last.cpu1.cpu0_tids, undefined);
}
// a halt before the kernel's own idle one: at BOOT_CPU1's first instruction
assert.match(refused((s) => {
  const { cores } = s.lab.sim.m, start = cores.start;
  cores.start = function (pc, psw, o, n) { return start.call(this, pc, psw, { ...o, halts: [...o.halts, runtime(BODY.tasks[0])] }, n); };
}), /CPU 1 boot incomplete/);
// core 1 given no more turns after its first idle halt, in CPU 0's runs or at its idle point: the start ends without its command loop
assert.match(refused(null, (s) => { const { cores } = s.lab.sim.m; cores.interleave = false; cores.runnable = () => false; }), /did not reach its command loop in the start: 0 passes/);
assert.deepEqual(last.cpu1.standIns, CPU1_ALONE_STAND_INS, "a later session's rows are its own");
assert(!CPU1_ALONE_STAND_INS.includes('H-DSPINIT'));
if (BODY.release !== null) assert.match(refused((s) => s.lab.sim.word(BODY.release, 2)), new RegExp(`unexpected CPU 0 input at ${h8(BODY.release)}`));
console.log(`${MODEL}'s CPU 1: passed`);
