// Firmware-free unit tests for Player phase transitions during --replay (including across a power cycle,
// ending powered off, and failing with a LabError), the lab time a control input (power, restart, camapp) is logged and
// replayed at, the lever of a session the USB cable keeps on, the inputs held behind a failing one, a lab error between
// two of a replay's inputs, the firmware's own power-off outside an input, and Play.init's startupReady wait predicate.
//   node emu/test/test_replay_phase.mjs
import { Player } from '../src/lab/player.mjs';
import { EventEmitter } from 'node:events';
import { FirmwareError } from '../src/lab/errors.mjs';
import { startupReady, Play } from '../checks/lib/playhttp.mjs';
import { powerPress, leverOff } from '../web/ui.mjs';

function makeSession() {
  const lab = {
    t: 0,
    lab_time() { return this.t; },
    harvest() {},
    exec_history: [],
    steps: [],
    events: [],
    stderr_tail() { return ''; },
  };
  return {
    lab,
    ran: [],                                          // the waits, by their targets, and the lever's steps
    device: 'tft',
    a15_frames: 0,
    status() { return {}; },
    close() {},
    gate_open() { return true; },
    pending_touch() { return false; },
    next_boundary() { return null; },
    positions() { return { mode_dial: 0 }; },
    power_arm() {},
    bit_of() { return 1; },
    switch_input(id, val) { return { kind: 'switch', token: `${id}:${val}`, state: {} }; },
    power_down() { return null; },
    trim() {},
    key(id, act) { return { kind: 'key', token: `${id}:${act}`, state: {} }; },
    scene_key() { return null; },
    wait_until(t) { lab.t = t; },
    idle_slice(t) { this.ran.push(['slice', t]); lab.t = t; },
    replay_wait(t) { this.ran.push(['wait', t]); lab.t = t; },
  };
}

class FakePlayer extends Player {
  constructor(a, env) {
    super(a, env);
    this.opens = 0;
  }
  open_session() {
    this.set_phase('starting');
    this.opens += 1;
    (this.starts ??= []).push(this.off_positions);
    this.off_positions = null;
    this.log_ns = this.frame_from = 0;
    this.lever_off_kept = false;
    this.idle_slices = [];
    this.session = makeSession();
    this.env.fake?.(this.session, this.opens);
    (this.sessions ??= []).push(this.session);
    this.down.clear();
    this.touch_last = null;
    this.anchor();
    this.set_phase('running');
  }
}

function runReplayCase(inputs, { fake = null, queue = [] } = {}) {
  const published = [];
  const a = {
    idle: 'off',
    out: '/tmp',
    tab: '0,0,0',
    start: 'lv',
    touch: 'off',
    us_clock: 'lab',
    compose: 'raw',
    debug_api: false,
    replay: 'session.json',
  };
  const env = {
    wallClock: () => 0,
    readReplay: () => JSON.stringify({ inputs }),
    fake,
    onStatus: (doc) => published.push({ phase: doc.phase, replaying: doc.replaying, error: doc.error }),
  };
  const pl = new FakePlayer(a, env);
  for (const x of queue) pl.submit(x);
  pl.enqueue({ type: 'control', op: 'quit', seq: 0, t_wall: 0 });
  pl.run();
  return { pl, published };
}

export function replayPhaseTests() {
  const bad = [];
  let checks = 0;
  const ok = (cond, msg) => { checks++; if (!cond) bad.push(msg); };

  // 1. Replay across a power cycle (power key off -> control power on):
  //    must never publish phase 'off' or satisfy startupReady while replaying,
  //    and must settle to 'running' with replaying unset once replay ends.
  {
    const { pl, published } = runReplayCase([
      { input: { type: 'key', id: 'power', action: 'down' } },
      { input: { type: 'control', op: 'power', value: 1 } },
    ]);
    const duringReplay = published.filter((s) => s.replaying);
    const readyAt = published.findIndex((s) => startupReady(s));
    ok(pl.opens === 2, `power cycle replay opened 2 sessions, got ${pl.opens}`);
    ok(duringReplay.length >= 4, `power cycle replay published statuses while replaying (${duringReplay.length})`);
    ok(duringReplay.every((s) => s.phase !== 'off'),
      `power cycle replay never published phase 'off' during replay: ${JSON.stringify(duringReplay.map((s) => s.phase))}`);
    ok(duringReplay.every((s) => !startupReady(s)),
      `startupReady stayed false for every status published during replay`);
    ok(readyAt >= 0 && published[readyAt].phase === 'running' && published[readyAt].replaying === undefined,
      `first startupReady status settled to running without replaying: ${JSON.stringify(published[readyAt])}`);
    ok(pl.phase === 'running' && pl.replaying === false,
      `final player state after power cycle replay: phase=${pl.phase} replaying=${pl.replaying}`);
  }

  // 2. Replay across a power cycle via control power off -> restart:
  {
    const { pl, published } = runReplayCase([
      { input: { type: 'control', op: 'power', value: 0 } },
      { input: { type: 'control', op: 'restart' } },
    ]);
    const duringReplay = published.filter((s) => s.replaying);
    ok(pl.opens === 2, `control power-off/restart replay opened 2 sessions, got ${pl.opens}`);
    ok(duringReplay.every((s) => s.phase !== 'off' && !startupReady(s)),
      `control power-off/restart replay never published 'off' or became ready mid-replay: ${JSON.stringify(duringReplay)}`);
    ok(pl.phase === 'running' && pl.status_doc.replaying === undefined,
      `control power-off/restart replay settled to running: phase=${pl.phase}`);
  }

  // 3. Replay that genuinely ends powered off:
  //    stays in 'replaying' during the replay, then settles to 'off' once replay finishes.
  {
    const { pl, published } = runReplayCase([
      { input: { type: 'key', id: 'power', action: 'down' } },
    ]);
    const duringReplay = published.filter((s) => s.replaying);
    const readyAt = published.findIndex((s) => startupReady(s));
    ok(pl.opens === 1, `ending-off replay opened 1 session, got ${pl.opens}`);
    ok(duringReplay.every((s) => s.phase !== 'off' && !startupReady(s)),
      `ending-off replay never published 'off' while replaying: ${JSON.stringify(duringReplay)}`);
    ok(readyAt >= 0 && published[readyAt].phase === 'off' && published[readyAt].replaying === undefined,
      `ending-off replay settled to 'off' after replay finished: ${JSON.stringify(published[readyAt])}`);
    ok(pl.phase === 'off' && pl.replaying === false,
      `final player state after ending-off replay: phase=${pl.phase} replaying=${pl.replaying}`);
  }

  // 4. Replay that fails with a LabError (non-control input while powered off):
  //    settles to 'error' (not overwritten with 'off' or 'running') with replaying cleared.
  {
    const { pl, published } = runReplayCase([
      { input: { type: 'key', id: 'power', action: 'down' } },
      { idx: 2, input: { type: 'key', id: 'ok', action: 'down' } },
    ]);
    const readyAt = published.findIndex((s) => startupReady(s));
    ok(readyAt >= 0 && published[readyAt].phase === 'error' && published[readyAt].replaying === undefined,
      `failing replay settled to 'error' without replaying: ${JSON.stringify(published[readyAt])}`);
    ok(pl.phase === 'error' && pl.error !== null && pl.replaying === false,
      `final player state after failing replay: phase=${pl.phase} replaying=${pl.replaying}`);
  }

  // 5. A control input in the log: the lab time the session had reached and the idle slices that delivered until then,
  //    and the replay runs them before it. Without them (a log from before 2026-12-24) it runs at once. With no session
  //    open it has no lab time.
  for (const inp of [{ op: 'restart' }, { op: 'power', value: 0 }, { op: 'camapp', value: 1 }]) {
    const what = `control ${inp.op}`, pl = new FakePlayer({ idle: 'off', out: '/tmp', tab: '0,0,0', replay: null }, { wallClock: () => 0 });
    let saved = null;
    pl.open_session();
    pl.session.lab.t = 900e6;
    pl.idle_slices = [300e6, 700e6, 950e6];
    pl.control({ type: 'control', ...inp, seq: 1, t_wall: 0 });
    const e = pl.log.at(-1);
    ok(e.lab_ns === 900e6 && JSON.stringify(e.idle_slices) === '[300000000,700000000]', `${what} is logged at the session's lab time with its slices: ${JSON.stringify([e.lab_ns, e.idle_slices])}`);
    if (pl.session === null) {
      pl.control({ type: 'control', op: 'power', value: 1, seq: 2, t_wall: 0 });
      ok(pl.log.at(-1).lab_ns === null, `${what}: the power-on after it has no lab time: ${pl.log.at(-1).lab_ns}`);
    }
    // a save in the new session: its entry is at that session's lab time, not at the control's in the one before
    pl.session.lab.t = 40e6;
    pl.frame_from = 25e6;
    pl.finish = (_i, _r, _e, x) => { saved = x.log.inputs.at(-1); };
    pl.session_log({ type: 'sessionlog' });
    ok(saved.input.what === 'saved' && saved.lab_ns === 25e6, `${what}: a save after it stands in the new session: ${JSON.stringify(saved)}`);
    const log = pl.log.map(({ lab_ns, idle_slices, input }) => ({ lab_ns, ...(idle_slices ? { idle_slices } : {}), input }));
    const timed = runReplayCase(log).pl.sessions[0].ran, bare = runReplayCase(log.map(({ input }) => ({ input }))).pl.sessions[0].ran;
    ok(JSON.stringify(timed) === '[["slice",300000000],["slice",700000000],["wait",900000000]]', `${what}: the replay reaches its lab time first: ${JSON.stringify(timed)}`);
    ok(bare.length === 0, `${what}, the control, a log without the lab time: no wait: ${JSON.stringify(bare)}`);
  }

  // 6. The USB cable in (power_kept_on): the page's lever off, on and off again by the status alone, each a step of the
  //    same session (docs/hle-gaps/4.3.md 4.3.32), the control's value the lever's way, not a flip; a cable pulled with
  //    the lever off leaves it off. The control: without the cable the off ends the session and the on starts another
  {
    const kept = new FakePlayer({ idle: 'off', out: '/tmp', tab: '0,0,0', replay: null }, { wallClock: () => 0 });
    let cable = true;
    kept.open_session();
    const s = kept.session, lever = () => [kept.session === s, s.bit, leverOff(kept.status_doc)];
    s.bit = 0;
    s.bit_of = () => s.bit;
    s.power_kept_on = () => cable;
    s.switch_input = (id, val) => { s.bit = val; return { kind: 'switch', token: `${id} ${val}`, state: {} }; };
    const send = (value) => kept.control({ type: 'control', op: 'power', value, seq: 1, t_wall: 0 }), press = () => { send(powerPress(kept.status_doc)); return JSON.stringify(lever()); };
    const seen = [press(), press(), press()];
    ok(JSON.stringify(seen) === JSON.stringify(['[true,1,true]', '[true,0,false]', '[true,1,true]']), `the cable in: the page's lever off, on, off in one session (same session, bit, off): ${seen}`);
    send(0);
    ok(JSON.stringify(lever()) === '[true,1,true]', `a second off leaves the lever off: ${JSON.stringify(lever())}`);
    cable = false;
    send(0);
    ok(JSON.stringify(lever()) === '[true,1,true]', `the cable pulled since: an off leaves it off too: ${JSON.stringify(lever())}`);
    const on = press();
    ok(on === '[true,0,false]' && kept.opens === 1, `and the lever's on is a step still: ${on}, ${kept.opens} session`);
    press();
    ok(kept.session === null && leverOff(kept.status_doc) && powerPress(kept.status_doc) === 1, `the control, no cable: the off ends the session (${kept.phase})`);
    press();
    ok(kept.opens === 2 && !leverOff(kept.status_doc) && !('power_lever' in kept.status_doc), `and the on starts another (${kept.opens})`);
    ok(powerPress({ phase: 'error' }) === 1 && powerPress({ phase: 'running' }) === 0, 'after an error the press starts a session');
  }

  // 7. An input fails with others queued behind it: those are answered with its error, the controls among them run
  const bare = { idle: 'off', out: '/tmp', tab: '0,0,0', replay: null };
  const failing = (s, n) => { if (n === 1) s.key = () => { throw new FirmwareError('the key fails'); }; };
  const threw = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
  {
    const pl = new FakePlayer(bare, { wallClock: () => 0, fake: failing });
    const seqs = ['ok', 'menu'].map((id) => pl.submit({ type: 'key', id, action: 'down' }));
    pl.enqueue({ type: 'control', op: 'quit', seq: 0, t_wall: 0 });
    const e = threw(() => pl.run());
    ok(e === null && pl.stop === true && pl.phase === 'error', `a quit behind a failing key ends the loop: ${e} ${pl.stop} ${pl.phase}`);
    ok(seqs.every((n) => /the key fails/.test(pl.pop_result(n)?.error ?? '')), 'the failing key and the one behind it are answered with the error');
  }
  {
    let t = 0;
    const pl = new FakePlayer(bare, { wallClock: () => (t += 0.001), fake: failing }), page = (cseq, x) => pl.submit({ ...x, client: 'page', cseq });
    pl.open_session();
    page(1, { type: 'key', id: 'ok', action: 'down' });
    page(2, { type: 'key', id: 'menu', action: 'down' });
    const n = page(3, { type: 'control', op: 'restart' });
    while (pl.q.qsize() || pl.held.length) pl.tick();
    ok(pl.opens === 2 && pl.phase === 'running' && pl.pop_result(n)?.error === null, `a restart behind a failing key starts the camera again: ${pl.opens} ${pl.phase}`);
    ok(pl.dropped.get('page input missing') === undefined, 'the restart does not wait for the page\'s input answered before it');
  }

  // 8. A lab error in the wait between two of a replay's inputs: the phase error, as one in an input, and a restart
  //    then starts a session; any other error (a bug) leaves run()
  {
    const log = [{ lab_ns: 500e6, input: { type: 'key', id: 'ok', action: 'down' } }];
    const waitThrows = (E) => (s, n) => { if (n === 1) s.replay_wait = () => { throw new E('the wait fails'); }; };
    let r = null;
    const e = threw(() => { r = runReplayCase(log, { fake: waitThrows(FirmwareError), queue: [{ type: 'control', op: 'restart' }] }); });
    const settled = r?.published.find((x) => startupReady(x));
    ok(e === null && settled?.phase === 'error' && /the wait fails/.test(settled.error?.message) && r.pl.opens === 2 && r.pl.error === null, `a lab error in a replay's wait: ${e} ${JSON.stringify(settled)}, ${r?.pl.opens} sessions`);
    ok(threw(() => runReplayCase(log, { fake: waitThrows(TypeError) })) === 'the wait fails', 'the control: a bug in it leaves run()');
  }

  // 9. The firmware powers the camera off outside an input (E144, E148): at the supply cut, whose lab error is no failure,
  //    or at the standby's time limit. The phase is off, the log says when, the next power-on starts from the controls'
  //    positions, and the replay does the same
  const CUT = 70e6, DIAL = { mode_dial: 3 };
  const cutAt = (short) => (s, n) => {                // short: a wait to the cut's own lab time ends before it
    if (n !== 1) return;
    let own = false;
    const to = (t, at) => { if (!at) { s.lab.t = t; return; } s.lab.t = CUT; own = true; throw new FirmwareError('the firmware powered the camera off'); };
    s.idle_slice = (t) => to(t, t >= CUT);
    s.replay_wait = (t) => to(t, short ? t > CUT : t >= CUT);
    s.own_power_off = () => own;
    s.positions = () => DIAL;
  };
  const limitAt = (s, n) => {
    if (n !== 1) return;
    let over = false;
    s.idle_slice = s.replay_wait = (t) => { s.lab.t = t; over ||= t >= CUT; };
    s.sleep_over = () => over;
    s.power_down = () => { s.lab.t += 5e9; return null; };
    s.positions = () => DIAL;
  };
  for (const [what, fake, at] of [['the supply cut', cutAt(false), CUT], ['the supply cut, the replay\'s wait short of it', cutAt(true), CUT], ['the standby\'s limit', limitAt, 100e6]]) {
    let t = 0;
    const pl = new FakePlayer({ ...bare, idle: 'wall' }, { wallClock: () => t, fake });
    pl.open_session();
    for (let i = 0; i < 4 && pl.session; i++) { t += 0.05; pl.tick(); }
    const e = pl.log.at(-1), off = JSON.parse(JSON.stringify(pl.log));
    ok(pl.phase === 'off' && pl.error === null && e?.input.what === 'supply cut' && e.lab_ns === at, `${what}: the phase ${pl.phase}, the log's last entry ${JSON.stringify(e)}`);
    pl.submit({ type: 'control', op: 'power', value: 1 });
    pl.tick();
    ok(pl.phase === 'running' && pl.starts[1] === DIAL, `${what}: the power-on starts from the controls' positions: ${JSON.stringify(pl.starts)}`);
    const again = runReplayCase(pl.log, { fake }), still = runReplayCase(off, { fake });
    ok(again.pl.phase === 'running' && again.pl.starts[1] === DIAL && JSON.stringify(again.pl.log.map((x) => x.input.what ?? x.input.op)) === '["supply cut","power"]', `${what}: the replay powers off there and on again: ${again.pl.phase} ${JSON.stringify(again.pl.starts)}`);
    ok(still.pl.phase === 'off' && still.pl.log.at(-1).lab_ns === at, `${what}: a log saved while off replays to off: ${still.pl.phase}`);
    const on = runReplayCase(off);
    ok(on.pl.phase === 'error' && /it is on here/.test(on.pl.error?.message), `${what}, the control: a camera that stays on there: ${on.pl.phase} ${on.pl.error?.message}`);
  }

  // 10. The same in the lab time an input takes before it runs (the GUI's gate, the gap between two touches) or after it
  //     (a pending gesture): the camera is off, not failed, and the input is answered
  for (const [what, inp, set] of [
    ['the GUI\'s gate', { type: 'key', id: 'ok', action: 'down' }, (s) => { s.gate_open = () => false; }],
    ['the touch gap', { type: 'touch', action: 'down', x: 1, y: 1 }, (s, pl) => { pl.touch_last = { action: 'up', lab_ns: 0, end_ns: CUT, t_wall: 0, client: null }; }],
    ['a pending gesture', { type: 'key', id: 'ok', action: 'down' }, (s) => { s.pending_touch = () => true; s.touch_gui_step = () => s.idle_slice(CUT); }]]) {
    const run = (own) => {
      const pl = new FakePlayer(bare, { wallClock: () => 0, fake: cutAt(false) });
      pl.open_session();
      set(pl.session, pl);
      if (!own) pl.session.own_power_off = () => false;
      const n = pl.submit(inp);
      pl.tick();
      return { pl, error: pl.pop_result(n)?.error };
    };
    const { pl, error } = run(true), c = run(false);
    ok(pl.phase === 'off' && pl.error === null && pl.off_positions === DIAL && /powered the camera off/.test(error ?? '') && pl.log.at(-1)?.input.what === 'supply cut', `${what}: ${pl.phase} ${error} ${JSON.stringify(pl.log.at(-1))}`);
    ok(c.pl.phase === 'error' && c.pl.off_positions === null, `${what}, the control: another lab error there fails: ${c.pl.phase}`);
  }

  // 11. Direct unit checks on playhttp.mjs startupReady predicate:
  {
    ok(!startupReady({ phase: 'starting' }), 'startupReady rejects starting');
    ok(!startupReady({ phase: 'replaying' }), 'startupReady rejects replaying');
    ok(!startupReady({ phase: 'off', replaying: true }), 'startupReady rejects transient off while replaying');
    ok(!startupReady({ phase: 'running', replaying: true }), 'startupReady rejects running while replaying');
    ok(!startupReady({ phase: 'error', replaying: true }), 'startupReady rejects error while replaying');
    ok(startupReady({ phase: 'running' }), 'startupReady accepts running');
    ok(startupReady({ phase: 'off' }), 'startupReady accepts settled off');
    ok(startupReady({ phase: 'error' }), 'startupReady accepts settled error');
    ok(startupReady({ phase: 'stopped' }), 'startupReady accepts stopped');
  }

  // 8. playhttp.mjs awaitUrl: a player that ends before its URL is answered when its output ends, not by the timeout
  {
    const streams = [0, 1].map(() => Object.assign(new EventEmitter(), { setEncoding() {} })), pl = new Play('ended');
    pl.attach(streams);
    pl.awaitUrl(0.2);
    streams[0].emit('data', 'play: refused');
    streams[0].emit('end');
    ok(pl.waiters.length === 1, 'awaitUrl still waits while one of the two outputs is open');
    streams[1].emit('end');
    ok(pl.waiters.length === 0 && pl.lines.join() === 'play: refused', `awaitUrl answers when both outputs have ended (${pl.waiters.length} waiting)`);
  }

  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = replayPhaseTests();
  console.log(`replay_phase: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
