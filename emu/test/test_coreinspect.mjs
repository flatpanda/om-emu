// The debug API's view of the native cores (docs/hle-gaps/4.6.md 4.6.25): the live route's core op and the exec probes
// that name a core (src/debug/live.mjs, src/debug/debugger.mjs probes, src/core/cores.mjs, src/core/interp.mjs):
//   coreInspectUnits    (firmware-free) three cores on a blank image: a probe naming a core records that core's arrivals
//                       alone, with its registers; a plain one every core's; two cores at one pc and one instruction
//                       count are two hits; a stop a core's handler lets run is a pc hit and one it answers a hook,
//                       its registers those before the handler; the probed run's cores, memory and lab time those of
//                       the unprobed one (control: 1 instruction more told apart); MachineTime.now
//                       commits nothing, next is kept until an event may move; the ops' and tokens' refusals
//   coreInspectSession  E143 through bin/session.mjs: core:1..3, and a flow with a probe on each of cores 1, 2 and 3 equal
//                       to the flow without, the cores' instructions, turns and registers at its end among it (control: a
//                       flow 100 ms shorter told apart by either); the halt pcs' hits on a core its wakes
//   node emu/test/test_coreinspect.mjs [--units]
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { MachineTime } from '../src/dev/sched.mjs';
import { Debugger } from '../src/debug/debugger.mjs';
import { LiveDebug } from '../src/debug/live.mjs';
import { parseToken, TokenError } from '../host/session.mjs';

const BIN = fileURLToPath(new URL('../bin/session.mjs', import.meta.url));
const tester = () => {
  const t = { bad: [], checks: 0, ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } };
  return t;
};
const js = JSON.stringify;

export async function coreInspectUnits() {
  const t = tester(), { ok } = t;
  const ID = [0x30, 0x50, 0x80], ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24];
  const P0 = 0xA3000000, P = 0xA3000100, OUT = 0xA3000800;
  // cores 2 and 3 run the same code: their number into d0 (P), its store to local RAM (P + 3), inc d1 (P + 9), then
  // inc d0 and a branch back to it (P + 10); P + 9 is a stop of both
  const build = (time) => {
    const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [3], quantum: 100 }, time: time ? { nsPerInsn: 2, quantum: 64 } : null });
    m.dbgWrite(P0, Uint8Array.from([...ID, ...ST(OUT), 0x44, 0xCA, 0xFF]));
    m.dbgWrite(P, Uint8Array.from([...ID, ...ST(0x50002000), 0x44, 0x40, 0xCA, 0xFF]));
    const r = m.getRegs(); r[9] = P0; r[10] = 0; r[15] = 0; m.setRegs(r);
    // core 2 lets the stop's instruction run; core 3's handler answers it (d1 = 77, past it)
    m.cores.onStops[2] = () => 'step';
    m.cores.onStops[3] = (pc, api) => { api.R[1] = 77; api.R[9] = pc + 1; return 'go'; };
    m.cores.start(P, 0, { stops: [P + 9] }); m.cores.start(P, 0, { stops: [P + 9] }, 3);
    m.cores.interleave = true;
    return m;
  };
  const go = (m, n = 1000) => { m.cont({ budget: n }); m.halt(); };
  const state = (m) => js([[...m.getRegs()], [2, 3].map((n) => [m.cores.state(n), [...m.cores.regs(n)]]), [...m.dbgRead(OUT, 16)], m.devices.clock.t]);
  for (const time of [false, true]) {
    const what = time ? 'machine time' : 'lab time';
    const plain = build(time); go(plain);
    const want = state(plain), loops = plain.cores.state(3).insns - 2;
    ok(('sched' in plain.devices) === time && (plain.devices.clock.t > 0) === time, `${what}: a scheduler ${'sched' in plain.devices}, the lab clock at ${plain.devices.clock.t}`);
    const longer = build(time); go(longer, 1001);
    ok(state(longer) !== want, `${what}: control: a run 1 instruction longer is told apart`);
    const run = (pcs) => {
      const m = build(time), hits = [], lab = { probeHook: null }, d = new Debugger({ m }, { lab, attached: true });
      d.probes({ pcs, stopName: (n, pc) => `stop ${n} ${pc === P + 9}` }, (r) => hits.push(r));
      go(m);
      const same = state(m) === want;
      d.probes();
      return { hits, same, off: m.cores.probeHook === null && lab.probeHook === null };
    };
    const a = run([{ pc: P + 3, core: 3 }]);
    ok(a.hits.length === 1 && a.hits[0].kind === 'pc' && a.hits[0].core === 3 && a.hits[0].named === true && a.hits[0].regs.d0 === 3 && a.hits[0].regs.pc === P + 3 && a.hits[0].regs.insns === 1,
      `${what}: a probe on core 3 records core 3's arrival with its registers: ${js(a.hits)}`);
    ok(a.same && a.off, `${what}: the run probed on core 3 is the unprobed run, the hooks off after it`);
    const b = run([P]);
    ok(js(b.hits.map((h) => [h.core, h.regs.insns, h.named])) === '[[2,0,null],[3,0,null]]' && b.same, `${what}: a plain pc on two cores at one instruction count: ${js(b.hits.map((h) => [h.core, h.regs.insns]))}`);
    const c = run([P + 9]);
    ok(c.hits.length === 2 && c.hits[0].kind === 'pc' && c.hits[0].core === 2 && c.hits[1].kind === 'hook' && c.hits[1].core === 3 && c.hits[1].hook === 'stop 3 true' && c.hits[1].regs.d1 === 0 && c.hits[1].regs.pc === P + 9 && c.same,
      `${what}: a stop let run is a pc hit, one answered a hook: ${js(c.hits.map((h) => [h.kind, h.core, h.hook, h.regs.d1]))}`);
    const e = run([{ pc: P + 10, core: 3 }]);
    ok(e.hits.length === Math.ceil(loops / 2) && e.hits.every((h) => h.core === 3) && e.same, `${what}: core 3's loop, every arrival: ${e.hits.length} of ${loops} instructions`);
    const z = run([{ pc: P + 3, core: 0 }]);
    ok(z.hits.length === 0 && z.same, `${what}: a probe on core 0 does not record the others' arrivals (${z.hits.length})`);
  }
  // MachineTime.now: the time sync() would commit, with nothing committed or fired
  {
    let insns = 0, fired = 0;
    const clock = { t: 100, next: () => 110, advance(to) { fired += 1; this.t = to; } }, mt = new MachineTime(clock, {}, () => insns);
    mt.begin(); insns = 7;
    const n = mt.now(), t0 = clock.t;
    mt.sync();
    ok(n === 114 && t0 === 100 && fired === 1 && clock.t === 114 && mt.now() === 114, `MachineTime.now ${n}, the clock ${t0} after it, ${clock.t} after sync (${fired} fired)`);
  }
  // MachineTime.next: the clock's sources asked once, and again after what may move an event: a device access, an event
  // fired, a new run, a stop handler of another core (forget)
  {
    let insns = 0, asked = 0, due = 1000, fired = [];
    const clock = { t: 0, next: () => { asked += 1; return due; }, advance(to) { fired.push(due); due += 1000; this.t = to; } }, mt = new MachineTime(clock, {}, () => insns);
    const seen = [], look = (what) => { const a = asked; seen.push(`${what} ${mt.budget(1000)} ${asked - a}`); };
    mt.begin(); look('begin'); insns = 10; mt.sync(); look('kept');
    due = 520; look('moved unseen'); mt.access(); look('access');                    // (the access commits by the kept event)
    due = 220; mt.forget(); look('forget');
    insns = 120; mt.sync(); look('fired');
    due = 440; mt.begin(); look('begin');
    ok(seen.join('; ') === 'begin 500 1; kept 490 0; moved unseen 490 0; access 250 1; forget 100 1; fired 490 1; begin 100 1' && fired.join() === '220',
      `MachineTime.next: ${seen.join('; ')}; fired ${fired}`);
  }
  // the ops
  {
    const m = build(false);
    const sim = { m, debug: null, rearm() {} }, lab = { sim, hooks: new Map(), probeHook: null };
    const player = { phase: 'running', q: { canBlock: true }, session: { lab, cpu1: null }, env: {}, wall: () => 0, finish_debug() {} };
    const L = new LiveDebug(player), op = (q) => L.handle({ id: 1, ...q }), refused = (q, re) => {
      const r = op(q);
      ok(r.ok === false && r.error.type === 'BadRequest' && re.test(r.error.message), `${js(q)} refused: ${js(r)}`);
    };
    ok(js(op({ op: 'core', core: 1 })) === '{"id":1,"ok":true,"core":1,"active":false}', `core on a stand-in core: ${js(op({ op: 'core', core: 1 }))}`);
    refused({ op: 'core' }, /core: a number/);
    refused({ op: 'core', core: 0 }, /CPU 0 is the session's own/);
    refused({ op: 'core', core: 4 }, /not a CPU of the camera/);
    refused({ op: 'probe', pcs: [{ pc: P, core: 1 }] }, /0xa3000100@1: this session does not run core 1 natively \(its cores: 0, 2, 3\)/);
    refused({ op: 'probe', mem: [{ addr: OUT, len: 4, core: 2 }] }, /a range names no core/);
    refused({ op: 'break', pcs: [{ pc: P, core: 2 }] }, /a debug stop holds CPU 0 alone .* probe \{pcs: \[\{pc, core: 2\}\]\}/);
    refused({ op: 'cont', stops: [{ pc: P, core: 3 }] }, /a debug stop holds CPU 0 alone/);
    refused({ op: 'watch', list: [{ addr: OUT, len: 4, action: 'log', core: 2 }] }, /a watchpoint names no core/);
    ok(js(op({ op: 'break', pcs: [{ pc: P, core: 0 }] }).pcs) === '["0xa3000100"]', 'break takes core 0');
    op({ op: 'break', pcs: [] });
    const p = op({ op: 'probe', pcs: [{ pc: P + 3, core: 2 }, { pc: P + 3, core: 2 }, P] });
    ok(js(p.pcs) === '[{"pc":"0xa3000103","runtime":"0xa3000103","core":2},{"pc":"0xa3000100","runtime":"0xa3000100"}]', `probe's answer: ${js(p)}`);
    go(m);
    const h = op({ op: 'hits' });
    ok(js(h.counts) === '{"0xa3000100":2,"0xa3000103@2":1}' && js(h.hits.map((x) => [x.pc, x.core, x.regs.d0])) === '[["0xa3000100",2,"0x00000000"],["0xa3000103",2,"0x00000002"],["0xa3000100",3,"0x00000000"]]',
      `the hits and counts: ${js(h.counts)} ${js(h.hits.map((x) => [x.pc, x.core, x.regs.d0]))}`);
    L.closed();
  }
  // the tokens
  const tok = (s) => { try { return parseToken(s); } catch (e) { return e; } };
  ok(js(tok('trace:0x10@2,0x20:stack=4').pcs) === '[{"pc":16,"core":2},32]' && tok('core:3').core === 3 && js(tok('break:0x10@0').pcs) === '[16]', 'trace:PC@N, core:N, break:PC@0');
  for (const [s, re] of [['trace:0x10@4', /core "4" is not 0\.\.3/], ['trace:0x10@', /core "" is not/], ['break:0x10@2', /a debug stop holds CPU 0 alone; trace:0x10@2 records/], ['core:0', /core:1, core:2 or core:3/], ['core', /core:1/]]) {
    const e = tok(s);
    ok(e instanceof TokenError && re.test(e.message), `${s}: ${e?.message ?? js(e)}`);
  }
  return t;
}

export async function coreInspectSession() {
  const t = tester(), { ok } = t;
  const cli = (args) => {
    const r = spawnSync(process.execPath, [BIN, '--model', 'E143', ...args], { encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });
    const lines = (r.stdout ?? '').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    return { rc: r.status, steps: lines.filter((x) => !x.summary), sum: lines.find((x) => x.summary) ?? null, err: r.stderr ?? '' };
  };
  const HALT = '0x50038b09', DF = '0x5100d153', HALT1 = '0x500159f3';   // the idle loop's halt, DISP_FRAME's wait, the idle TCB's
  const CORES = ['core:1', 'core:2', 'core:3'], FLOW = (ms) => [...CORES, 'wait:200', 's1:down', `wait:${ms}`, 's1:up', 'wait:100', ...CORES];
  const TRACE = `trace:${HALT1}@1,${HALT}@1,${HALT}@2,${HALT}@3,${DF}@3`;
  const base = cli(FLOW(300)), tr = cli([TRACE, ...FLOW(300)]), short = cli(FLOW(200));
  const shape = (r) => js(r.steps.filter((x) => x.token !== TRACE).map((x) => [x.token, x.lab_ns, x.frame, x.core ?? null]));
  ok(base.rc === 0 && tr.rc === 0 && short.rc === 0, `the runs: rc ${base.rc} ${tr.rc} ${short.rc} ${tr.err.slice(-300)}`);
  ok(shape(base) === shape(tr), 'the flow with probes on cores 1, 2 and 3 is the flow without: every lab time, frame and core record');
  // (without the token, which differs by itself, and the frames, a still screen's; the wait after S1 is the shorter
  // one, since the first wait ends with the start's first picture, 217 ms on, whether it is 100, 190 or 200 ms: X)
  const column = (r, f) => js(r.steps.filter((x) => x.token !== TRACE).map(f));
  for (const [what, f] of [['lab times', (x) => x.lab_ns], ['core records', (x) => x.core ?? null]]) ok(column(base, f) !== column(short, f), `control: the ${what} tell a flow 100 ms shorter apart`);
  ok(js(tr.steps[1]?.armed?.trace?.pcs) === js(TRACE.slice(6).split(',')), `the armed set: ${js(tr.steps[1]?.armed)}`);
  const at = (r, n) => r.steps.filter((x) => x.token === `core:${n}`).map((x) => x.core);
  for (const n of [1, 2, 3]) {
    const [a, b] = at(tr, n);
    ok(a?.active === true && a.core === n && ['idle', 'running'].includes(a.run) && a.regs.pc === '0x' + a.state.pc.toString(16) && a.tasks.length > 3 && a.tasks.every((x) => x.tid >> 12 === n || x.tid < 0x1000) && b.state.insns > a.state.insns,
      `core:${n}: ${js(a)?.slice(0, 400)}`);
  }
  ok(at(tr, 3)[0]?.tasks.some((x) => x.entry === '0x5100d05a' && x.state === 'WAI'), `DISP_FRAME waits on core 3: ${js(at(tr, 3)[0]?.tasks)}`);
  const counts = tr.sum?.traces?.counts ?? {}, hits = tr.steps.flatMap((x) => x.hits ?? []);
  const wakes = (n) => at(tr, n)[1].state.wakes - at(tr, n)[0].state.wakes;
  const halts = (n) => (counts[`${HALT}@${n}`] ?? 0) + (counts[`${HALT1}@${n}`] ?? 0);
  // A halt pc an interrupt woke a core at runs when the core comes back to it (cores.mjs woken), which may be after the
  // core has slept at the other one: a core asleep at different halts at the two readings may have run one more or one
  // less than it woke (X: core 1 here, at the idle loop's with the idle TCB's to go on from, then at the idle TCB's)
  const apart = (n) => (at(tr, n)[0].regs.pc === at(tr, n)[1].regs.pc ? 0 : 1);
  ok([1, 2, 3].every((n) => Math.abs(halts(n) - wakes(n)) <= apart(n) && wakes(n) > 0), `each core's halt pc run once a wake: ${js(counts)}, wakes ${[1, 2, 3].map(wakes)}`);
  ok(counts[`${DF}@3`] >= 1 && hits.length > 0 && hits.every((x) => x.kind === 'pc' && Object.hasOwn(counts, `${x.pc}@${x.core}`)), `DISP_FRAME's arrivals and every hit's core: ${js(counts)}`);
  return t;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let fail = 0;
  for (const [name, f] of [['units', coreInspectUnits], ['session', coreInspectSession]]) {
    if (name === 'session' && process.argv.includes('--units')) continue;
    const r = await f();
    console.log(`the native cores in the debug API, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    fail += r.bad.length;
  }
  process.exit(fail ? 1 : 0);
}
