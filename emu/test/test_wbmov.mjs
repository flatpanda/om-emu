// TAKE's requests to CPU 2's WB_MOV, answered by the task itself (src/lab/cpu2.mjs take_route, src/lab/take.mjs
// cpu2_queue; docs/hle-gaps/4.6.md 4.6.32), in default sessions of E143, E146 and E147 (OM_EMU_MODEL):
//   wbmovSession  the power-on's through start, a shot, the menu's open and close and playback's, then TAKE_FUNC 68 and
//                 69 posted by the test, and a second shot. WB_MOV (0x200f, core 2) answers every request to its queue
//                 0x2006: commands 1 and 2 (tokens 0x10 and 0x20) with {0, the token, 0} on TAKE_FUNC_POST, its device
//                 accesses its reads of the free-running timer and its sends' (locks and doorbell) alone. TAKE_FUNC_CP's
//                 synchronous 7 and 9 (one-touch white balance; no session of the lab reaches them, so the test asks)
//                 get the task's own refusals, 0x9d16 and 1, each with its error log.
//                 The control, the mutant no-wbmov: S-TAKEREQ answers, as before 4.6.32: the same requests from the same
//                 callers in the same order, the same replies to 1 and 2, the same frames and pictures; 7 and 9 get 0.
//                 MOV_COMMAND's requests are S-TAKEREQ's in both
//   mvrControl    (E143) why MOV_COMMAND's stay so: with that queue native too, MVR_MAIN (0x2002) takes command 1 of the
//                 power-on's through start, goes through its state 0's post for it (0x50463635) and never calls its
//                 reply (0x50459f48), so the start stays on the power-on screen, where the default session's is past it
//   node emu/test/test_wbmov.mjs
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { QID, TakeProbe } from '../src/lab/take.mjs';
import { Cpu2 } from '../src/lab/cpu2.mjs';
import { OLYQEWR } from '../src/lab/display.mjs';
import { runtime } from '../src/lab/hle.mjs';
import { pack } from '../src/util/bytes.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
const WB_QUEUE = 0x2006, MOV_QUEUE = 0x2001, WB_TASK = '0x200f', MVR_TASK = '0x2002';
// OlyQeWr past its CPU check on the caller's own core (d0 the queue, a0 {message, bytes}) and the error log (d0 the code)
const QEWR_BODY = A(0x5002C151), ERRLOG = A(0x50047313);
const LOG_7 = 0x39002A02, LOG_9 = 0x39002A01, REFUSED_7 = 0x9D16, REFUSED_9 = 1;
// MVR_MAIN's post for command 1 in its state 0 and its reply's function (E143; D, 4.6.32)
const MVR_STARTED = 0x50463635, MVR_REPLY = 0x50459F48;

// a default session; stops: core 2's, added before its tasks start
async function open(extra, stops) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...extra }, env);
  const start = Cpu2.prototype.start_tasks;
  Cpu2.prototype.start_tasks = function () { this.add_stops(stops(this)); return start.call(this); };
  try { pl.open_session(); } finally { Cpu2.prototype.start_tasks = start; }
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, v) => { s.key(k, v); ca.pump(); };
  const press = (k, ms) => { key(k, 'down'); idle(100); key(k, 'up'); idle(ms); };
  const frame = () => createHash('sha256').update(Uint32Array.from(s.frame()[2])).digest('hex').slice(0, 16);
  return { pl, s, lab, ca, take: ca.take, idle, key, press, frame };
}

// the session both routes run; the record of what they answered
async function run(extra) {
  const replies = [], logs = [];
  const x = await open(extra, (c) => [
    [runtime(QEWR_BODY), 'test: core 2\'s queue sends', (api) => {
      if (c.current_task(api) !== WB_TASK) return 'step';
      const d = api.R[4] >>> 0, m = api.u32(d) >>> 0;
      replies.push([api.R[0] & 0xFFFF, api.u32(d + 4) >>> 0, api.u32(m) & 0xFFFF, api.u32(m + 4) >>> 0]);
      return 'step';
    }],
    [runtime(ERRLOG), 'test: core 2\'s error logs', (api) => { if (c.current_task(api) === WB_TASK) logs.push(api.R[0] >>> 0); return 'step'; }]]);
  const { pl, s, lab, ca, take, idle, key, press, frame } = x, frames = [], pics = [];
  try {
    const shot = () => {
      const n = ca.card_images();
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(3000);
      pics.push(ca.card_images() - n); frames.push(frame());
    };
    idle(1000); frames.push(frame());
    shot();
    press('menu', 800); frames.push(frame()); press('menu', 1000); frames.push(frame());
    press('play', 1200); frames.push(frame()); press('play', 1500); frames.push(frame());
    const byHand = replies.length, logs0 = logs.length;
    for (const command of [68, 69]) {
      const m = lab.alloc(pack('<IIII', 0, 0, command, 0), 4), d = lab.alloc(pack('<II', m, 16), 4);
      lab.call(OLYQEWR, { d0: QID.TAKE_FUNC, d1: 0xFFFFFFFF, a0: d }, null, null, 2e6);
      s.settle('test: TAKE_FUNC'); idle(300);
    }
    const refusals = replies.splice(byHand), refusalLogs = logs.slice(logs0);
    shot();
    const out = (q) => take.requests.filter((r) => r.dir === 'out' && r.queue === q);
    return { queues: [...s.cpu2.take_queues], wb: out(WB_QUEUE), mov: out(MOV_QUEUE), replies, refusals, logs: logs.slice(0, logs0), refusalLogs,
      frames, pics, phase: pl.phase, devices: s.cpu2.run_devices.get(WB_TASK) ?? null, used: pl.stand_ins_in_use() };
  } finally { pl.close_session(); }
}

export async function wbmovSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  try {
    const n = await run({}), c = await run({ x_mutant: 'no-wbmov' });
    const ask = (o) => o.wb.map((r) => [r.task, r.command, r.token, r.sync, r.from]);
    const posts = n.wb.filter((r) => !r.sync), tokens = posts.map((r) => [r.command, r.token]);
    ok(same(n.queues, [[WB_QUEUE, 'WB_MOV']]) && same(c.queues, []), `the queue read from the task's own code: ${JSON.stringify(n.queues)}; the control ${JSON.stringify(c.queues)}`);
    ok(posts.filter((r) => r.command === 1).length >= 3 && posts.filter((r) => r.command === 2).length >= 3 && tokens.every(([k, t]) => t === { 1: 0x10, 2: 0x20 }[k])
      && n.wb.every((r) => r.answer === 'native'), `TAKE_FUNC's commands 1 and 2 (tokens 0x10 and 0x20) go to WB_MOV: ${JSON.stringify(n.wb.map((r) => [r.command, r.token, r.answer]))}`);
    ok(same(n.replies, tokens.map(([, t]) => [QID.TAKE_FUNC_POST, 12, 0, t])) && !n.logs.length, `WB_MOV's replies from core 2, one a request, {0, its token}: ${JSON.stringify(n.replies)}, error logs ${n.logs.map(h)}`);
    ok(same(ask(n), ask(c)), `the control's requests: ${JSON.stringify(ask(c))}, native ${JSON.stringify(ask(n))}`);
    const stood = c.wb.filter((r) => !r.sync).map((r) => /^reply \{(\d+), token (0x[0-9a-f]+), 0\} to TAKE_FUNC_POST$/.exec(r.answer)).map((m) => m && [QID.TAKE_FUNC_POST, 12, +m[1], +m[2]]);
    ok(!c.replies.length && same(stood, n.replies), `the control: S-TAKEREQ's replies are WB_MOV's, none from core 2 (${c.replies.length}): ${JSON.stringify(stood)}`);
    ok(same(n.frames, c.frames) && new Set(n.frames).size >= 3 && same(n.pics, [1, 1]) && same(c.pics, [1, 1]) && n.phase === 'running' && c.phase === 'running',
      `the frames and pictures: ${n.frames} ${n.pics} ${n.phase}, the control ${c.frames} ${c.pics} ${c.phase}`);
    ok(same(n.refusals.map((r) => [r[2]]), [[REFUSED_7], [REFUSED_9]]) && same(n.refusalLogs, [LOG_7, LOG_9]) && same(n.wb.filter((r) => r.sync).map((r) => [r.task, r.command]), [['TAKE_FUNC_CP', 7], ['TAKE_FUNC_CP', 9]]),
      `TAKE_FUNC 68 and 69 by hand: WB_MOV refuses 7 and 9 itself: ${JSON.stringify(n.refusals)}, logs ${n.refusalLogs.map(h)}`);
    ok(same(c.wb.filter((r) => r.sync).map((r) => r.answer), ['status 0', 'status 0']) && !c.refusals.length && !c.refusalLogs.length, `the control answers 7 and 9 with 0: ${JSON.stringify(c.wb.filter((r) => r.sync).map((r) => r.answer))}`);
    ok(n.mov.length > 0 && [n, c].every((o) => o.mov.every((r) => /^(status 0|reply \{0, )/.test(r.answer)) && o.used.includes('S-TAKEREQ')) && same(n.mov.map((r) => [r.command, r.answer]), c.mov.map((r) => [r.command, r.answer])),
      `MOV_COMMAND's requests stay S-TAKEREQ's: ${JSON.stringify(n.mov.map((r) => [r.command, r.answer]))}`);
    // (cpu2.mjs keeps the first few accesses of a task: the first replies')
    const dev = n.devices?.first ?? [], known = /^(R 0x98900284|[RW] 0x970000(40|80|c0)|W 0x99200808)$/;
    ok(dev.length > 0 && dev.every(([d, a]) => known.test(`${d} ${a}`)) && !c.devices, `WB_MOV's device accesses: ${JSON.stringify(dev.map(([d, a]) => `${d} ${a}`))}, the control ${JSON.stringify(c.devices)}`);
  } catch (e) { bad.push(`WB_MOV: ${e.message.slice(0, 800)}`); checks++; }
  return { checks, bad };
}

export async function mvrControl() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const go = async (native) => {
    const hits = { started: 0, reply: 0 }, install = TakeProbe.prototype.install;
    const count = (c, k) => (api) => { if (c.current_task(api) === MVR_TASK) hits[k] += 1; return 'step'; };
    if (native) TakeProbe.prototype.install = function (...a) { this.native.add(MOV_QUEUE); return install.apply(this, a); };
    let x;
    try { x = await open({}, (c) => [[runtime(MVR_STARTED), 'test: MVR takes command 1', count(c, 'started')], [runtime(MVR_REPLY), 'test: MVR\'s reply', count(c, 'reply')]]); }
    finally { TakeProbe.prototype.install = install; }
    try { x.idle(2000); return { ...hits, gui: x.s.status().gui_name }; } finally { x.pl.close_session(); }
  };
  try {
    const n = await go(true), d = await go(false);
    ok(n.started === 1 && n.reply === 0 && /ID_ST_POWER_ON$/.test(n.gui), `MOV_COMMAND native: MVR_MAIN takes command 1 and does not reply, the start stays: ${JSON.stringify(n)}`);
    ok(d.started === 0 && d.reply === 0 && !/ID_ST_POWER_ON$/.test(d.gui), `the default session: MVR_MAIN is not asked, the start goes on: ${JSON.stringify(d)}`);
  } catch (e) { bad.push(`MVR_MAIN: ${e.message.slice(0, 800)}`); checks++; }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const [name, f] of [['WB_MOV', wbmovSession], ...(MODEL === 'E143' ? [['MVR_MAIN', mvrControl]] : [])]) {
    const r = await f();
    console.log(`${name} on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
