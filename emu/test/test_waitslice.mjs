// Play's WAIT:ms token in slices (src/lab/play.mjs PlaySession wait, src/lab/nav.mjs NavSession wait_until's slice_ms
// and between; emu/FIDELITY-NOTES.md 1.5):
//   waitSliceUnits    without firmware: the slice is the idle player's (src/lab/player.mjs SLICE_NS) and a scripted
//                     session's (host/session.mjs WAIT_SLICE_MS); on a fake lab, a PlaySession's WAIT:2000 runs 40
//                     slices with the camera application's tick after each but the last (the step end's tick follows),
//                     a WAIT of at most one slice runs one slice and no tick (as before), slices are measured from where
//                     the last one ended (an overrunning slice does not add up), no tick before the application has
//                     started; the controls: the mutant wait-one-slice and NavSession's own wait (bin/nav.mjs, which
//                     runs no camera application) run WAIT:2000 as one slice with no tick
//   waitSliceSession  (firmware: E143, or E146 / E147 with OM_EMU_MODEL) Level Adjust's Adjust under control camapp
//                     3 (checks/check_level.mjs L4's way there), then one WAIT:2000 as one Player input: the GUI is back
//                     on the shooting screen and at its message receive at a tick inside the wait (X, 2026-12-13: at
//                     951 ms on E143 and E146, 400 ms on E147, as with 40 WAIT:50 inputs), the wait ends at its
//                     target without a rest; the control, the mutant wait-one-slice: back only at the wait's end
//                     (2052 ms, TAKE_FUNC's command 29 delivered there), on the same frame 500 ms later (the end screen unchanged);
//                     on E143, a scripted session with the play tokens WAIT:1500 and WAIT:1000 (one input each) and its
//                     --replay: the key inputs at their logged lab times with the same GUI states, the session's frames
//   waitSliceInputs   (firmware, as waitSliceSession) the settle inside one Player input in the same slices (PlaySession
//                     input_wait), one case per input kind in one session with the HDMI port: the tilt's settle, the
//                     USB cable's plug and the card's (remove, then insert), each with the camera application's
//                     ticks after each slice but the last; X, 2026-12-14: the tilt's DISPLAY reply, the USB plug's
//                     long timer 0x03010033 (due inside the settle) and the card insert's long timer 0x03010032 (due
//                     in the insert's own step before it) land at a tick inside the settle; the control, the mutant
//                     input-one-slice: each settle one slice, those deliveries at its end. The HDMI cable's plug:
//                     its output change (S-PROP's 4513 = 16) at a tick inside the settle, under the control at its end
//                     (under control camapp 1 its settle stays one slice, play.mjs hdmi_settle; the units)
//   waitSliceReplay   (firmware, E143) a session paced by a scripted wall clock (--idle wall: idle slices of 12 to 22 ms,
//                     a tick after each), then its --replay: the log names the idle slices whose tick delivered
//                     (idle_slices), and the replay runs a slice to each, so every input runs at its logged lab time
//                     with the same GUI states; the control, the mutant replay-one-wait: one wait to each input, as
//                     before 2026-12-22, S1's press late by the chain its deliveries start at the wait's end
//   node emu/test/test_waitslice.mjs [--session]   (OM_EMU_MODEL=E147 node emu/test/test_waitslice.mjs --session)
import { createHash } from 'node:crypto';
import { PlaySession, WAIT_SLICE_MS } from '../src/lab/play.mjs';
import { NavSession } from '../src/lab/nav.mjs';
import { SLICE_NS } from '../src/lab/player.mjs';
import { WAIT_SLICE_MS as SESSION_SLICE_MS } from '../host/session.mjs';

// A session object of cls on a fake lab whose ELAPSE slice ends overrun_ns past its target; the ticks' lab times (ms)
function fakeSession(cls, { mutant = null, overrun_ns = 0, started = true } = {}) {
  const lab = { time_mode: true, t: 0, log: [], slices: [], lab_time() { return this.t; }, run_to_event() {},
    lt: { elapse_until(target) { lab.slices.push(target); lab.t = target + overrun_ns; return []; } } };
  const s = Object.create(cls.prototype);
  const ticks = [];
  Object.assign(s, { lab, opts: { mutant }, steps: [], begin() {}, diagnose: () => '',
    camapp: { started, tick() { ticks.push(lab.t / 1e6); } },
    end(tag, kind, ind, hooks, extra) { return { tag, kind, ...extra }; } });
  return { s, lab, ticks };
}

export function waitSliceUnits() {
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks += 1; if (!c) bad.push(m); };
  ok(WAIT_SLICE_MS === 50 && WAIT_SLICE_MS * 1e6 === SLICE_NS && WAIT_SLICE_MS === SESSION_SLICE_MS,
    `play's WAIT slice ${WAIT_SLICE_MS} ms is the idle player's ${SLICE_NS / 1e6} ms and a scripted session's ${SESSION_SLICE_MS} ms`);
  {
    const { s, lab, ticks } = fakeSession(PlaySession);
    const rec = s.wait(2000, 'WAIT:2000');
    ok(rec.wait.slices === 40 && lab.t === 2000e6, `WAIT:2000: 40 slices to 2000 ms (${rec.wait.slices}, ${lab.t / 1e6} ms)`);
    ok(ticks.length === 39 && ticks[0] === 50 && ticks[38] === 1950, `WAIT:2000: a tick after each slice but the last, 50..1950 ms (${ticks.length}: ${ticks[0]}..${ticks[ticks.length - 1]})`);
  }
  for (const ms of [50, 30]) {
    const { s, lab, ticks } = fakeSession(PlaySession);
    const rec = s.wait(ms, `WAIT:${ms}`);
    ok(rec.wait.slices === 1 && ticks.length === 0 && lab.t === ms * 1e6, `WAIT:${ms}: one slice and no tick, as before (${rec.wait.slices}, ${ticks.length})`);
  }
  {
    const { s, lab, ticks } = fakeSession(PlaySession, { overrun_ns: 3e6 });
    const rec = s.wait(200, 'WAIT:200');
    ok(JSON.stringify(lab.slices.map((t) => t / 1e6)) === '[50,103,156,200]' && rec.wait.slices === 4 && ticks.length === 3 && lab.t === 203e6,
      `slices measured from where the last ended: targets ${lab.slices.map((t) => t / 1e6)} ms, ${ticks.length} ticks, end ${lab.t / 1e6} ms (want 50,103,156,200; 3; 203)`);
  }
  {
    const { s, ticks } = fakeSession(PlaySession, { started: false });
    const rec = s.wait(500, 'WAIT:500');
    ok(rec.wait.slices === 10 && ticks.length === 0, `before the application has started: 10 slices, no tick (${rec.wait.slices}, ${ticks.length})`);
  }
  {
    const { s, ticks } = fakeSession(PlaySession, { mutant: 'wait-one-slice' });
    const rec = s.wait(2000, 'WAIT:2000');
    ok(rec.wait.slices === 1 && ticks.length === 0, `the mutant wait-one-slice (control): WAIT:2000 one slice, no tick (${rec.wait.slices}, ${ticks.length})`);
  }
  {
    const { s, ticks } = fakeSession(NavSession);
    const rec = s.wait(2000, 'WAIT:2000');
    ok(rec.wait.slices === 1 && ticks.length === 0, `NavSession's own WAIT:2000 (bin/nav.mjs): one slice, no tick (${rec.wait.slices}, ${ticks.length})`);
  }
  for (const mutant of [null, 'input-one-slice']) {                       // an input's settle (PlaySession input_wait)
    const { s, lab, ticks } = fakeSession(PlaySession, { mutant });
    const rec = s.input_wait(300e6, 'card insert', { kind: 'card', extra: () => ({ card: 1 }) });
    const want = mutant ? [1, 0] : [6, 5];
    ok(rec.wait.slices === want[0] && ticks.length === want[1] && lab.t === 300e6 && rec.kind === 'card' && rec.card === 1,
      `an input's 300 ms settle${mutant ? ` under the mutant ${mutant} (control)` : ''}: ${want[0]} slices, ${want[1]} ticks, its kind and extra (${rec.wait.slices}, ${ticks.length}, ${rec.kind}, ${rec.card})`);
  }
  // the HDMI cable's settle: sliced under control camapp 3, one slice where S-OUTDEV opens the device (hdmi_settle)
  for (const [native_tra, mutant, slices, n] of [[true, null, 2, 1], [false, null, 1, 0], [true, 'input-one-slice', 1, 0], [false, 'hdmi-slices', 2, 1]]) {
    const { s, lab, ticks } = fakeSession(PlaySession, { mutant });
    s.camapp.native_tra = native_tra;
    const rec = s.hdmi_settle('hdmi plug', { kind: 'hdmi' });
    ok(rec.wait.slices === slices && ticks.length === n && lab.t === 100e6 && rec.kind === 'hdmi',
      `the HDMI settle ${native_tra ? 'under' : 'without'} camapp 3's own transactions${mutant ? `, the mutant ${mutant} (control)` : ''}: ${slices} slices, ${n} ticks (${rec.wait.slices}, ${ticks.length})`);
  }
  {                                                                         // a shutDown at a tick ends the settle there
    const { s, lab, ticks } = fakeSession(PlaySession);
    s.power_off_due = () => ticks.length >= 2;
    const rec = s.input_wait(1500e6, 'usb unplug', { kind: 'usb' });
    ok(rec.wait.slices === 2 && ticks.length === 2 && lab.t === 100e6, `an input's settle with H-POWER's follow due after the second tick: ends there (${rec.wait.slices} slices, ${ticks.length} ticks, ${lab.t / 1e6} ms)`);
  }
  {
    const { s } = fakeSession(PlaySession);
    let refused = false;
    try { s.wait(0, 'WAIT:0'); } catch { refused = true; }
    ok(refused, 'WAIT:0 is refused');
  }
  return { checks, bad };
}

// One Level Adjust run ending in one WAIT:2000 Player input; the lab time (ms after the wait's start) of the first
// tick at which the GUI is back, the wait's end and the frame's digest
async function levelRun(mutant) {
  const { labEnv, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { STATE_SHOOTING } = await import('../src/lab/play.mjs');
  const env = labEnv({ resBlock: loadBlock(), nand: loadNand(), wallClock: () => performance.now() / 1000 });
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true,
    ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab;
    const back = () => s.gui_busy() === null && lab.state() === STATE_SHOOTING;
    for (let i = 0; i < 60 && !back(); i++) s.wait(50);
    const settle = () => { for (let i = 0; i < 40 && s.gui_busy(); i++) s.wait(50); };
    const input = (inp) => { const r = pl.run_input(inp); pl.publish_frame(); return r; };
    const key = (id) => { settle(); input({ type: 'key', id, action: 'down' }); input({ type: 'key', id, action: 'up' }); };
    input({ type: 'tilt', roll: 2, pitch: -3 });
    settle();
    key('menu');
    for (let i = 0; i < 5; i++) key('right');
    for (let i = 0; i < 3; i++) key('down');
    key('ok');
    const panel = s.state().panel;
    key('down');
    key('ok');
    const t0 = lab.lab_time(), ca = s.camapp, tick = ca.tick.bind(ca);
    let at = null, ticks = 0;
    ca.tick = () => { tick(); ticks += 1; if (at === null && back()) at = (lab.lab_time() - t0) / 1e6; };
    const rec = pl.run_input({ type: 'token', token: 'WAIT:2000' });
    ca.tick = tick;
    const end = (lab.lab_time() - t0) / 1e6, there = back();
    s.wait(500);                                   // both at rest: the application starts its histogram after its way back
    const [, , words] = s.frame('boundary');
    const frame = createHash('sha256').update(Uint32Array.from(words)).digest('hex');
    return { panel, at, ticks, end, back: there, frame, rest: rec?.yield_rest ?? null };
  } finally { pl.close_session(); }
}

// A scripted session whose play tokens WAIT:1500 and WAIT:1000 are each one input, then its --replay (Player.run on the
// session's log, idle off): the key inputs, their GUI states and lab times, and the frames
async function replayRun() {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { openSession } = await import('../host/session.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const E = await import('../checks/lib/env.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'waitslice-replay-'));
  try {
    const s = await openSession({ model: MODEL, out, say: () => {} });
    const recs = s.run(['WAIT:1500', 's1', 's2', 'WAIT:1000', 's1']);
    s.close();
    const text = fs.readFileSync(path.join(out, 'session-1.json'), 'utf8'), logged = JSON.parse(text);
    const keys = (doc) => doc.inputs.filter((e) => e.input.type === 'key').map((e) => [`${e.input.id}:${e.input.action}`, e.lab_ns, e.record?.state_after ?? null]);
    const frames = new Set();
    let doc = null;
    const env = { rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, ...E.scpuEnv(), wallClock: () => performance.now() / 1000,
      readReplay: () => text, logSink: (name, body) => { if (name === 'session.json') doc = JSON.parse(body); }, onFrame: (w, h, raw, meta) => { frames.add(meta.sha16); } };
    const replay = (mutant) => {
      frames.clear();
      doc = null;
      const p = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, lv_frames: 'auto', replay: 'log/session.json', ...(mutant ? { x_mutant: mutant } : {}) }, env);
      p.submit({ type: 'control', op: 'quit' });
      p.run();
      return { got: doc ? keys(doc) : [], frames: new Set(frames), error: p.error?.message ?? null };
    };
    return { recs, want: keys(logged), ...replay(null), control: replay('wait-one-slice') };
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
}

export async function waitSliceSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const [sl, one] = [await levelRun(null), await levelRun('wait-one-slice')];
  ok(sl.panel === 387 && one.panel === 387, `Setup page 6 row 3 opens Level Adjust (panel 387): ${sl.panel}, ${one.panel}`);
  ok(sl.at !== null && sl.at < 1500, `one WAIT:2000: the GUI back on the shooting screen at a tick inside the wait (at ${sl.at} ms, want < 1500)`);
  ok(sl.ticks >= 39, `one WAIT:2000: a tick after each 50 ms slice (${sl.ticks} ticks)`);
  ok(sl.back && sl.end < 2010, `one WAIT:2000: back at its end, which comes within 10 ms of the target (${sl.end} ms)`);
  ok(one.at !== null && one.at >= 2000 && one.ticks === 1, `the mutant wait-one-slice (control): back only at the wait's end (at ${one.at} ms, ${one.ticks} tick)`);
  ok(sl.frame === one.frame, 'the end screen is the same frame either way');
  if (MODEL === 'E143') {
    const r = await replayRun();
    ok(r.recs.every((x) => x.ok) && r.want.length === 6, `the scripted session with WAIT:1500 and WAIT:1000: ${JSON.stringify(r.recs.map((x) => [x.token, x.ok]))}, ${r.want.length} key inputs`);
    ok(!r.error && JSON.stringify(r.got) === JSON.stringify(r.want), `its --replay: the key inputs at their logged lab times with the same GUI states (${JSON.stringify(r.got)}, the session's ${JSON.stringify(r.want)}) ${r.error ?? ''}`);
    ok(r.recs.every((x) => !x.frame || r.frames.has(x.frame)), `its --replay publishes each of the session's frames (${r.recs.map((x) => x.frame)})`);
    const c = r.control, same = JSON.stringify(c.got) === JSON.stringify(r.want) && r.recs.every((x) => !x.frame || c.frames.has(x.frame));
    ok(!c.error && c.got.length === r.want.length && !same, `control: the --replay under the mutant wait-one-slice differs from the session (${JSON.stringify(c.got)}) ${c.error ?? ''}`);
  }
  return { checks, bad };
}

// whether the start's change to the shooting screen (panel 10) is over: DISPLAY's reply to its last cmd 18, by the
// command's word 1, has gone to the camera application. The start may end between the two (since the sound IC's list
// ends on core 2, 14 ms later, it does on E146 and E147: the reply then waits for the first tick, X)
function shownReplied(lab, ca) {
  const id = lab.display_task.taken.findLast((t) => t.cmd === 18)?.words[1];
  if (lab.panels.at(-1)?.[1] !== 10 || id === undefined) return false;
  const word1 = [0, 8, 16, 24].map((n) => (Number(id) >>> n & 0xFF).toString(16).padStart(2, '0')).join('');
  return ca.log.some(([k, text]) => k === 'dispq' && text.startsWith(`DISPLAY reply [00000000${word1}`));
}
// One session with the HDMI port: a tilt, a card's remove and insert, the USB cable's plug and the HDMI cable's plug,
// each one Player input; per input its settle (the record's wait) and the ticks that delivered anything (ms after the
// settle's start, the camera application's log entries), with S-LONGTIMER's due times as the input began
async function inputsRun(mutant) {
  const { labEnv, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = labEnv({ resBlock: loadBlock(), nand: loadNand(), wallClock: () => performance.now() / 1000 });
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, hdmi: 'on',
    ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab, ca = s.camapp, tick = ca.tick.bind(ca), out = { shown: shownReplied(lab, ca) };
    const inputs = [['tilt', { type: 'tilt', roll: 20, pitch: -10 }], ['usb plug', { type: 'usb', action: 'plug' }], ['card remove', { type: 'card', action: 'remove' }],
      ['card insert', { type: 'card', action: 'insert' }], ['hdmi plug', { type: 'hdmi', action: 'plug' }]];
    for (const [name, inp] of inputs) {
      const ticks = [], wait_until = s.wait_until;
      let due = null;
      s.wait_until = (...x) => { due = new Map(ca.long_timers); return wait_until.apply(s, x); };   // as the settle starts
      ca.tick = () => { const t = lab.lab_time(), d0 = ca.delivered, l0 = ca.log.length; tick(); if (ca.delivered > d0) ticks.push([t, ca.log.slice(l0).map((x) => x.join(' '))]); };
      let rec;
      const t_in = lab.lab_time();
      try { rec = pl.run_input(inp); } finally { ca.tick = tick; delete s.wait_until; }
      const w = rec.wait, ms = (t) => Math.round((t - w.start) / 1e5) / 10;
      out[name] = { kind: rec.kind, slices: w.slices, start: Math.round((w.start - t_in) / 1e5) / 10, target: ms(w.target), end: ms(w.end), due: [...(due ?? [])].map(([n, t]) => [n, ms(t)]),
        ticks: ticks.map(([t, log]) => ({ at: ms(t), inside: t < w.target, log })) };
    }
    return out;
  } finally { pl.close_session(); }
}

export async function waitSliceInputs() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let checks = 0;
  const ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const [sl, one] = [await inputsRun(null), await inputsRun('input-one-slice')];
  const at = (r, re) => r.ticks.find((x) => x.log.some((l) => re.test(l))) ?? null;
  const show = (x) => (x ? `${x.at} ms${x.inside ? ', inside' : ''}` : 'none');
  for (const [name, kind, ms] of [['tilt', 'tilt', null], ['card remove', 'card', 300], ['card insert', 'card', 300], ['usb plug', 'usb', 1500], ['hdmi plug', 'hdmi', 100]]) {
    const a = sl[name], b = one[name];
    ok(a.kind === kind && b.kind === kind && (ms === null || (a.target === ms && b.target === ms)), `${name}: a ${kind} step with its ${a.target} ms settle (${a.kind}, ${b.kind}, ${b.target} ms)`);
    ok(b.slices === 1 && b.ticks.every((x) => !x.inside), `${name}, the mutant input-one-slice (control): one slice, no delivery inside the settle (${b.slices}, ${JSON.stringify(b.ticks.map((x) => x.at))})`);
    if (name === 'hdmi plug') {
      // (its chain runs lab time past the settle's end inside that tick, so the slices are not counted)
      const re = /S-PROP: property 4513 = 16/, x = at(a, re), y = at(b, re);
      ok(x?.inside && y && !y.inside && y.at >= b.target, `${name}: the output change at a tick inside the settle (${show(x)}), under the control at its end (${show(y)})`);
    } else ok(a.slices > 1 && a.end < a.target + 50, `${name}: the settle in slices of at most 50 ms (${a.slices} slices, end ${a.end} ms of ${a.target})`);
  }
  // the deliveries due inside the settle: at a tick inside it sliced, at the end under the control
  const reply = /^dispq DISPLAY reply/;
  for (const [name, re, what, timer] of [['tilt', reply, 'a DISPLAY reply (S-DISPQ)', null], ['card insert', /long timer 0x03010032/, 'the long timer 0x03010032', 0x03010032],
    ['usb plug', /long timer 0x03010033/, 'the long timer 0x03010033', 0x03010033]]) {
    const a = at(sl[name], re), b = at(one[name], re), due = sl[name].due.find(([n]) => n === timer)?.[1] ?? null;
    // the tilt asks DISPLAY nothing: the reply is that of the start's change to the shooting screen (panel 10). Where the
    // start took it, as E146's did before the sound IC's list took its time (X), nothing is due
    if (timer === null && sl.shown && one.shown) { ok(!a && !b, `${name}: ${what} with the shooting screen shown and its reply taken before it (${show(a)}, ${show(b)})`); continue; }
    // a timer is due inside the settle or came due before it, in the input's own step (the card insert's media change)
    ok(a?.inside && (timer === null || (due !== null && due < sl[name].target && a.at >= due && a.at < Math.max(due, 0) + 100)),
      `${name}: ${what}${timer === null ? '' : ` (due at ${due} ms)`} delivered at a tick inside the settle (${show(a)})`);
    ok(b && !b.inside && b.at >= one[name].target, `${name}, the control: ${what} delivered only at the settle's end (${show(b)}, target ${one[name].target} ms)`);
  }
  return { checks, bad };
}

// A session on a scripted wall clock (ticks of 12 to 22 ms) with its inputs, then its --replay, without and with the
// mutant replay-one-wait; per run the key inputs' lab times and GUI states
export async function waitSliceReplay() {
  const E = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let checks = 0, wall = 100, doc = null, n = 0;
  const ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const base = { rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, ...E.scpuEnv(),
    logSink: (name, body) => { if (name === 'session.json') doc = JSON.parse(body); } };
  const args = { ...PLAYER_PARSER, no_browser: true, a15: 'on', out: '<out>', no_wait_on_error: true };
  const live = new Player({ ...args, idle: 'wall' }, { ...base, wallClock: () => wall });
  live.open_session();
  const tick = () => { wall += (12 + ((n++ * 7) % 11)) / 1000; live.tick(); };
  for (const [ms, id, action] of [[1500, 's1', 'down'], [300, 's1', 'up'], [700, 'menu', 'down'], [100, 'menu', 'up'], [400, 'right', 'down'], [100, 'right', 'up']]) {
    for (const to = wall + ms / 1000; wall < to && live.phase !== 'error';) tick();
    const c = live.log_count;
    live.submit({ type: 'key', id, action });
    for (let i = 0; i < 100 && live.log_count === c && live.phase !== 'error'; i++) tick();
  }
  live.write_log();
  live.close_session();
  const text = JSON.stringify(doc), slices = live.slices;
  const keys = (d) => (d?.inputs ?? []).filter((e) => e.input.type === 'key').map((e) => ({ id: `${e.input.id}:${e.input.action}`, ns: e.lab_ns, after: e.record?.state_after ?? null }));
  const want = keys(doc), named = doc.inputs.reduce((k, e) => k + (e.idle_slices?.length ?? 0), 0);
  ok(live.phase !== 'error' && want.length === 6, `the wall-paced session: ${want.length} key inputs, ${live.error?.message ?? 'no error'}`);
  ok(named > 0 && named < slices / 10 && doc.inputs[0].idle_slices?.length > 0, `its log names the idle slices that delivered (${named} of ${slices}), S1's press after some of them`);
  const replay = (mutant, log = text) => {
    doc = null;
    const p = new Player({ ...args, idle: 'off', replay: 'log/session.json', ...(mutant ? { x_mutant: mutant } : {}) }, { ...base, wallClock: () => performance.now() / 1000, readReplay: () => log });
    p.submit({ type: 'control', op: 'quit' });
    try { p.run(); } catch (e) { return { got: [], off: [], error: e.message }; }
    const got = keys(doc);
    return { got, off: got.map((k, i) => k.ns - (want[i]?.ns ?? NaN)), error: p.error?.message ?? null };
  };
  const r = replay(null), c = replay('replay-one-wait');
  ok(!r.error && r.off.length === want.length && r.off.every((d) => d === 0) && r.got.every((k, i) => k.id === want[i].id && k.after === want[i].after),
    `its --replay: every input at its logged lab time with the same GUI state (off by ${JSON.stringify(r.off)} ns) ${r.error ?? ''}`);
  ok(!c.error && c.off[0] > 1e6, `control: the --replay under the mutant replay-one-wait has S1's press late (off by ${JSON.stringify(c.off)} ns) ${c.error ?? ''}`);
  const x = replay(null, JSON.stringify({ inputs: [{ lab_ns: 1, idle_slices: [1.5], input: { type: 'key', id: 's1', action: 'down' } }] }));
  ok(/idle_slices \[1\.5\] is not a list of integers/.test(x.error ?? ''), `a log with a malformed idle_slices is refused: ${x.error}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = waitSliceUnits();
  console.log(`WAIT slices units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (process.argv.includes('--session')) {
    const r = await waitSliceSession();
    console.log(`WAIT slices in play: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
    const i = await waitSliceInputs();
    console.log(`an input's settle in slices: ${i.checks - i.bad.length}/${i.checks}`);
    i.bad.forEach((x) => console.log('  ', x));
    n += i.bad.length;
    if ((process.env.OM_EMU_MODEL ?? 'E143') === 'E143') {
      const p = await waitSliceReplay();
      console.log(`a wall-paced session's --replay: ${p.checks - p.bad.length}/${p.checks}`);
      p.bad.forEach((x) => console.log('  ', x));
      n += p.bad.length;
    }
  }
  process.exitCode = n ? 1 : 0;
}
