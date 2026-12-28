// camapp 3's end states that differ from camapp 1's in golden's sessions, read to their firmware cause (docs/hle-gaps/
// 4.3.md 4.3.27; E143):
//   menuEntrySession  tokens' inputs (OPEN, CLOSE and EV:217 with no lab time between them). Under control camapp 3 the
//                 GUI's menu entry sends its camera requests synchronously (the request's wait 0x50af8537..: twai_sem in
//                 1000 ms rounds), and the components answer the last one only after the menu set-up's picture work:
//                 the through image's bank filled on the imgpro unit (kind 14, op 3 mode 5, 900 x 600 at 0x98d4d800),
//                 then the background's direct and memory programs on the pipeline block (4.3.24). OPEN's step ends
//                 at the first idle point, with the GUI in ID_ST_MENU_ENTRY 0x0b01, its task in that wait and the fill
//                 running; CLOSE and EV:217 are posted within that run (their steps end at the next idle point) and change nothing, and once lab time runs (WAIT:100) the
//                 GUI takes them from its queue and ends where camapp 1 ends (0x0407, panel 452). Camapp 1 (S-TRAACK
//                 answers each request at its exec) opens the menu within OPEN's step and ends there with no wait.
//   scpSwitchSession  switch-scp's inputs under camapp 3: from the Super Control Panel (0x0403) LV is the application's
//                 own display change; its handler (0x5104f391) sets the shooting-common module's event 0x0900001f
//                 (0x5104f4d6, the new device 6), whose entry in the module's Live Control table (run-time 0x612f0544,
//                 entry 118) is 0x510783d2: request 186 with data 1, EVT_END_LV_CONTROL 0x9734, which takes the GUI out
//                 of the panel (0x0104, then the 131's 0x0108 panel 10). The shooting screen's table (0x612e9cec) has
//                 no entry for the event, so the switch back from there (the eye sensor, device 2) sets it and sends
//                 no 0x9734 (the control).
// Run alone: node emu/test/test_c3ends.mjs [menu|scp] (exit 1 on a failed check).
import { partNamed } from './testrun.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
const h4 = (v) => '0x' + (v >>> 0).toString(16).padStart(4, '0');
// the GUI's camera request wait with no timeout, in 1000 ms rounds (`mov 1000,d0` before 0x50ab2c1d; D)
const REQ_WAIT = 0x50AF8539;
// the GUI states and the menu's end panel in tokens (X: camapp 1's end)
const GUI_ENTRY = 0x0B01, GUI_MENU = 0x0B02, GUI_FUNC_DIRECT = 0x0407, PANEL_FUNC_DIRECT = 452;
const GUI_SCP = 0x0403, GUI_BLACK = 0x0104, GUI_SHOOTING = 0x0108;
// the through image's bank (4.3.24) and the imgpro unit's rectangle fill (src/dev/imgpro.mjs: op 3, mode 5)
const BANK = 0x98D4D800;
// the shooting-common module (its log "notifyShootingCmnCbkSubAppMdlShootingCmn"): the display change's set of the
// module's event (the store of 0x0900001f at 0x5104f4d6..dc, D), the event, the Live Control table's handler (the
// request 186 with data 1 at 0x510783d4..da, D), its command tables ({key, 1, 1, handler}, 16 bytes an entry): the
// Live Control state's (127 entries) and the shooting screen's (167 entries; X: the tables 0x5107e5ed is called with in
// those states)
const DEVICE_EVENT_SET = 0x5104F4D6, DEVICE_EVENT = 0x0900001F, LV_END_BUILD = 0x510783D4, LV_END_HANDLER = 0x510783D2;
const LV_TABLE = [0x612F0544, 127], SHOOTING_TABLE = [0x612E9CEC, 167], END_LV_CONTROL = '0x9734';

async function base() {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime, disasm } = await import('../src/lab/hle.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  return { env, Player, PLAYER_PARSER, runtime, disasm };
}
// an observer that keeps the hook already there
function watch(lab, runtime, a, f, name) {
  if (lab.hooks.has(runtime(a))) lab.wrap(a, (prev) => (hh, r) => { f(lab, r); return prev(hh, r); });
  else lab.observe(a, f, name);
}
const panel = (lab) => (lab.panels.length ? lab.panels[lab.panels.length - 1][1] : null);

export async function menuEntrySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { env, Player, PLAYER_PARSER, runtime } = await base();
  for (const camapp of [3, 1]) {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', debug_api: true, camapp, out: '<out>', no_wait_on_error: true }, env);
    try {
      pl.open_session();
      const lab = pl.session.lab, waits = [];
      watch(lab, runtime, REQ_WAIT, (l) => waits.push(l._tsnd_task() & 0xFFF), 'obs-test-req-wait');
      const token = (t) => { const r = pl.run_input({ type: 'token', token: t }); if (r?.error) throw new Error(`${t}: ${r.error}`); return r; };
      token('OPEN');
      const gui = lab.gui_tid & 0xFFF, t1 = lab.lab_time(), st1 = lab.state();
      const timed = lab.nk.timed_waiters().map((t) => t & 0xFFF);
      const fill = lab.sim.m.devices.imgpro?.busy() ? lab.sim.m.devices.imgpro.pending : null;
      token('CLOSE');
      token('EV:217');
      const t2 = lab.lab_time(), st2 = lab.state(), fill2 = lab.sim.m.devices.imgpro?.busy() ? lab.sim.m.devices.imgpro.pending : null;
      const gui2 = lab.nk.timed_waiters().map((t) => t & 0xFFF).includes(gui);
      if (camapp === 3) {
        ok(st1 === GUI_ENTRY && waits.includes(gui) && timed.includes(gui),
          `camapp 3: OPEN's step ends with the GUI in ${h4(st1)} (want ${h4(GUI_ENTRY)}), its task ${gui} in the camera request's wait (waits from tasks ${JSON.stringify([...new Set(waits)])}; timed ${JSON.stringify(timed)})`);
        ok(fill !== null && fill.op === 3 && fill.mode === 5 && fill.dst === BANK && fill.rows === 600 && fill.bytes === 1800,
          `camapp 3: at OPEN's end the menu set-up's fill of the through image's bank runs on the imgpro unit (${JSON.stringify(fill)})`);
        ok(st2 === GUI_ENTRY && gui2 && fill2 !== null && fill2.n === fill?.n && t2 - t1 < 1e6,
          `camapp 3: CLOSE and EV:217 are posted while the fill still runs (${fill2 ? `run ${fill2.n}` : 'none'}; ${t2 - t1} ns of lab time, the posts' own instructions) and leave the GUI in ${h4(st2)}, its task in the wait (${gui2})`);
        const pipe = lab.sim.m.devices.imgpipe, ip = lab.sim.m.devices.imgpro, d0 = pipe.direct_runs, m0 = pipe.memory_runs, f0 = ip.runs;
        token('WAIT:100');
        ok(lab.state() === GUI_FUNC_DIRECT && panel(lab) === PANEL_FUNC_DIRECT && ip.runs === f0 && pipe.direct_runs === d0 + 1 && pipe.memory_runs === m0 + 1,
          `camapp 3: with 100 ms of lab time the GUI takes the queued CLOSE and EV:217 and ends in ${h4(lab.state())} panel ${panel(lab)} (want ${h4(GUI_FUNC_DIRECT)} ${PANEL_FUNC_DIRECT}); the fill ended (${ip.runs - f0} more), the background's direct and memory runs ${pipe.direct_runs - d0} / ${pipe.memory_runs - m0}`);
      } else {
        ok(st1 === GUI_MENU && !waits.length && st2 === GUI_FUNC_DIRECT && panel(lab) === PANEL_FUNC_DIRECT,
          `camapp 1: OPEN's step ends in ${h4(st1)} (want ${h4(GUI_MENU)}) with no request wait (${waits.length}), and CLOSE and EV:217 end in ${h4(st2)} panel ${panel(lab)} with no lab time`);
      }
    } catch (e) { bad.push(`camapp ${camapp} menu entry: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

export async function scpSwitchSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { env, Player, PLAYER_PARSER, runtime, disasm } = await base();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'auto', camapp: 3, out: '<out>', no_wait_on_error: true }, env);
  try {
    pl.open_session();
    const lab = pl.session.lab, seen = [];
    // the command tables in the image (D)
    const entries = ([t, n]) => Array.from({ length: n }, (_, i) => [lab.sim.u32(t + 16 * i) >>> 0, disasm(lab.sim.u32(t + 16 * i + 12) >>> 0)]);
    const lvHit = entries(LV_TABLE).filter(([k]) => k === DEVICE_EVENT), shHit = entries(SHOOTING_TABLE).filter(([k]) => k === DEVICE_EVENT);
    ok(lvHit.length === 1 && lvHit[0][1] === LV_END_HANDLER && shHit.length === 0,
      `the shooting-common module's tables: Live Control's entry for ${h(DEVICE_EVENT)} ${JSON.stringify(lvHit.map(([k, f]) => [h(k), h(f)]))} (want ${h(LV_END_HANDLER)}), the shooting screen's ${shHit.length} (want none)`);
    watch(lab, runtime, DEVICE_EVENT_SET, (l, r) => seen.push(['event', r.d0 | 0]), 'obs-test-device-event');
    watch(lab, runtime, LV_END_BUILD, () => seen.push(['186']), 'obs-test-lv-end');
    for (const action of ['down', 'up']) pl.run_input({ type: 'key', id: 'ok', action });
    const gui0 = lab.state();
    const sw = (id) => {
      const n = seen.length, e0 = lab.events.length;
      const rec = pl.run_input({ type: 'key', id, action: 'down' });
      const ev = (rec?.events ?? lab.events.slice(e0)).filter((e) => (e[0] === 'set' && e[1] === END_LV_CONTROL) || e[0] === 'state');
      return { calls: seen.slice(n), sets: ev.filter((e) => e[0] === 'set').length, states: ev.filter((e) => e[0] === 'state').map((e) => e[3].split(' ')[0]), gui: lab.state(), panel: panel(lab) };
    };
    const lv = sw('lv'), eye = sw('eye');
    ok(gui0 === GUI_SCP && JSON.stringify(lv.calls) === JSON.stringify([['event', 6], ['186']]) && lv.sets === 1
      && lv.states[0] === h4(GUI_BLACK) && lv.gui === GUI_SHOOTING && lv.panel === 10,
      `LV from the Super Control Panel (${h4(gui0)}): the module's event for device 6, its Live Control handler's request 186, the GUI's ${END_LV_CONTROL} and states ${JSON.stringify(lv.states)} to ${h4(lv.gui)} panel ${lv.panel} (${JSON.stringify(lv.calls)}, ${lv.sets} sets)`);
    ok(JSON.stringify(eye.calls) === JSON.stringify([['event', 2]]) && eye.sets === 0 && eye.gui === GUI_SHOOTING,
      `the eye sensor back from the shooting screen (the control): the module's event for device 2 and no request 186 or ${END_LV_CONTROL} (${JSON.stringify(eye.calls)}, ${eye.sets} sets, ${h4(eye.gui)})`);
  } catch (e) { bad.push(`camapp 3 from the SCP: ${e.message.slice(0, 600)}`); }
  try { pl.close_session(); } catch { /* the session stopped */ }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all', out = [];
  partNamed(which, ['all', 'menu', 'scp']);
  if (which === 'all' || which === 'menu') out.push(['camapp 3\'s menu entry against camapp 1\'s (tokens)', await menuEntrySession()]);
  if (which === 'all' || which === 'scp') out.push(['camapp 3\'s switch from the Super Control Panel', await scpSwitchSession()]);
  let n = 0;
  for (const [label, r] of out) { console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); n += r.bad.length; }
  process.exit(n ? 1 : 0);
}
