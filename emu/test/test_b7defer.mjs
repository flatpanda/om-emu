// The GUI's wait for an awaited event (B7) against the event storm guard (docs/hle-gaps/4.3.md 4.3.21; E143):
//   deferSession  b7-gate's inputs (the menu's tab 7, page 5: MODE_SLEEP set to 180 with SET, DOWN four times, OK,
//                 DOWN, OK on the popup's 5min, then MENU), under camapp 1 and under camapp 3 with the play module
//                 off (camapp 3's play opt-in stops the menu's entry first, 4.3.21). The popup's OK writes MODE_SLEEP
//                 300 and sets the awaited event 0x9ac6 (Genifa timer 522); the application's 0x940d and 0x971d that
//                 follow the write are put back on the GUI's own queue by the dispatch's deferral (GESetEvent called
//                 from 0x5115c5f6, return 0x5115c5fd) until 0x9ac6 is taken, after the timer's 100 ms of lab time
//                 (within two frames; X since K-DISPVSYNC, docs/hle-gaps/4.1.md 4.1.20); the step ends without an
//                 error, the Player's gate holds MENU until the wait is over and MENU then closes the menu to the
//                 shooting screen. With the vsync stand-in's wait (the mutant no-dispvsync) the wait lasted about
//                 0.8 s and made more than the guard's 810 sets in the step, which 4.3.21's rule lets through; the
//                 control there (the lab's awaiting() answering no, the count before 4.3.21) stops the same OK at
//                 the guard, as golden's camapp 1 recording did. Those two run on lab time (--time lab), where the
//                 GUI's deferral loop moves no time; on machine time (the default since 2026-12-03) the loop's own
//                 instructions move the clock and timer 522's event comes after 476 sets (X, 2026-12-03), under the
//                 guard, so neither the rule nor its control would be reached.
// Run alone: node emu/test/test_b7defer.mjs, or with OM_EMU_MODEL=E118 or E120 and --mute muteSession (exit 1 on a failed
// check).
const SET_EVENT = 0x510BA2C2, DEFER_RET = 0x5115C5FD, AWAITED_EVENT = 0x9AC6, MODE_SLEEP = 32, GUI_MENU = 0x0B02, GUI_SHOOTING = 0x0108;
// timer 522's 100 ms (menu spec M9) and a TFT frame
const TIMER_NS = 100_000_000, FRAME_NS = 16_683_350;
const INPUTS = [['token', 'SET:32=180'], ...Array(4).fill(['key', 'down']), ['key', 'ok'], ['key', 'down'], ['key', 'ok'], ['key', 'menu']];

// the same wait after OK on the movie's mute screen (GUI state 0x0413, ID_ST_MUTE_CONTROL_TOP) of E118 and E120 while a
// movie is recorded: 330 ms of it are some 290000 hook stops, more than one wait's (nav.mjs deferring). The control
// counts them, and the second OK ends the session as until 2026-12-27
export async function muteSession() {
  const bad = [];
  let checks = 0;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { NavLab } = await import('../src/lab/nav.mjs');
  const own = NavLab.prototype.deferring, run = async () => {
    const s = await openSession({ settle: 400 }), out = { errors: [], gui: [] };
    try {
      const movie = s.player.session.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE');
      for (const t of ['wait:1500', `switch:mode_dial=${movie}`, 'wait:3000', 'rec', 'ok', 'ok', 'right', 'ok', 'wait:1000', 'rec', 'wait:1500']) {
        const r = s.step(t);
        if (!r.ok) { out.errors.push(`${t}: ${r.error.split('\n')[0]}`); break; }
        if (t === 'right') out.gui.push(s.player.session.lab.state());
      }
      out.files = s.player.session?.storage.files.length;
    } finally { s.close(); }
    return out;
  };
  const a = await run();
  checks++; if (a.errors.length || a.gui[0] !== 0x0413 || a.files !== 1) bad.push(`${MODEL}: OK on the mute screen while recording: ${JSON.stringify(a)}`);
  NavLab.prototype.deferring = () => false;
  try { const b = await run(); checks++; if (!/more than \d+ stub calls/.test(b.errors[0] ?? '')) bad.push(`${MODEL}: the control: ${JSON.stringify(b)}`); } finally { NavLab.prototype.deferring = own; }
  return { bad, checks, model: MODEL };
}

export async function deferSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { NavLab } = await import('../src/lab/nav.mjs');
  const { runtime, disasm } = await import('../src/lab/hle.mjs');
  const { B7_GATE } = await import('../src/lab/play.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const own = NavLab.prototype.awaiting;
  // [camapp 3, control, the vsync stand-in (mutant no-dispvsync)]
  for (const [camapp3, control, standIn] of [[false, false, false], [true, false, false], [false, false, true], [false, true, true]]) {
    const tag = `${camapp3 ? 'camapp 3 (play module off)' : 'camapp 1'}${standIn ? ', no-dispvsync, --time lab' : ''}${control ? ', control (every set counted)' : ''}`;
    if (control) NavLab.prototype.awaiting = () => false;
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', start: 'menu', tab: '7,5,1', debug_api: true,
      out: '<out>', no_wait_on_error: true, camapp: '1', ...(standIn ? { x_mutant: 'no-dispvsync', time: 'lab' } : {}) }, env);
    if (camapp3) { pl.camapp_components = true; pl.camapp_native_tra = true; pl.camapp_play_native = false; }
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, deferred = [];
      const f = (l, r) => { if (disasm(r.mdr >>> 0) === DEFER_RET) deferred.push([l.sim.u32(r.sp + 28), l.sim.u32(B7_GATE), l.lab_time()]); };
      if (lab.hooks.has(runtime(SET_EVENT))) lab.wrap(SET_EVENT, (prev) => (hh, r) => { f(lab, r); return prev(hh, r); });
      else lab.observe(SET_EVENT, f, 'test: GESetEvent');
      const results = [];
      for (const [type, x] of INPUTS) {
        for (const action of type === 'key' ? ['down', 'up'] : [null]) {
          const inp = type === 'key' ? { type, id: x, action } : { type, token: x };
          const seq = pl.submit(inp);
          pl.tick();
          const r = pl.pop_result(seq), error = r ? r.error ?? null : 'no result after its tick';
          results.push([type === 'key' ? `${x} ${action}` : x, error, lab.state(), lab.get(MODE_SLEEP), deferred.length]);
          if (error) break;
        }
        if (results.at(-1)[1]) break;
      }
      const err = results.find((x) => x[1]);
      const okUp = results.findIndex((x) => x[0] === 'ok up' && results.indexOf(x) > 10);
      if (!control) {
        const ids = [...new Set(deferred.map(([id]) => id))].sort((a, b) => a - b), awaited = [...new Set(deferred.map(([, w]) => w))];
        ok(!err && results.at(-1)[2] === GUI_SHOOTING && results.at(-1)[3] === 300,
          `${tag}: b7-gate's inputs run to their end (${err ? `${err[0]}: ${String(err[1]).slice(0, 200)}` : `GUI 0x${results.at(-1)[2].toString(16)}, MODE_SLEEP ${results.at(-1)[3]}`}; want the shooting screen and 300)`);
        const span = deferred.length ? deferred.at(-1)[2] - deferred[0][2] : 0;
        ok((standIn ? deferred.length > 810 : span >= TIMER_NS && span < TIMER_NS + 2 * FRAME_NS) && ids.includes(0x940D) && ids.includes(0x971D) && awaited.length === 1 && awaited[0] === AWAITED_EVENT && okUp > 0 && results[okUp - 1][2] === GUI_MENU,
          `${tag}: the popup's OK: ${deferred.length} deferral sets (from ${DEFER_RET.toString(16)}) of ${JSON.stringify(ids.map((i) => i.toString(16)))} while the GUI awaits ${JSON.stringify(awaited.map((w) => w.toString(16)))} over ${span} ns of lab time (want ${standIn ? 'more than 810' : 'the timer\'s 100 ms, within two frames'}, 0x940d and 0x971d among them, 0x9ac6 alone)`);
      } else {
        ok(err && /event storm: more than 810 GESetEvent calls in step \S+-key ok down/.test(err[1]) && err[3] === 300,
          `${tag}: the popup's OK stops at the storm guard: ${err ? `${err[0]}: ${String(err[1]).slice(0, 200)}` : 'no error'}`);
      }
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
    finally { NavLab.prototype.awaiting = own; }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mute = process.argv.includes('--mute'), d = await (mute ? muteSession() : deferSession());
  console.log(`the GUI's wait for an awaited event ${mute ? `on the mute screen (${d.model})` : 'against the storm guard'}: ${d.checks - d.bad.length}/${d.checks}`);
  d.bad.forEach((x) => console.log('  ', x));
  process.exit(d.bad.length ? 1 : 0);
}
