// The keys golden's queue and keys scenarios lose under control camapp 3 (docs/hle-gaps/4.3.md 4.3.26; E143):
//   hdmiSwitchSession  keys' raw HDMI report (fw_0501) under camapp 3 without the HDMI port: the components answer the
//                 application's TRA 588 natively and CapIod opens the HDMI device the session has no transmitter or
//                 sink for; no key reached the GUI after it. The switch is now refused there (a ValueError, no step
//                 begun) and the multi-selector's keys after it reach the GUI; with the port (--hdmi on, input hdmi)
//                 the same keys reach the GUI after the plug and after the unplug, and under camapp 1 (S-TRAACK
//                 answers TRA 588, no device opens) the raw switch is still taken (the controls)
//   touchShutterSession  queue's slide under camapp 3: the GUI's touch query TRA 988 (0x50adac32) is answered by the
//                 shooting component (reply status 0 and the live view's touch area), so the GUI forwards the touch at
//                 (100, 200) to the application as 69 and the application takes TOUCH_START_SHOOTING (0x0200000e) and
//                 enters its touch-release state (event table 0x612ebb4c), which it leaves only on CBK_START_EXPOSE,
//                 CBK_UPDATE_FLASH_CHARGE or CBK_UPDATE_PROGRESS; the main dial's steps after it fall through to the
//                 base table 0x61304e68 (D, X). Under camapp 1 S-MOVAREA answers TRA 988 at its exec with the same
//                 function's area, so the same query, forward and event follow (docs/hle-gaps/4.3.md 4.3.84); with the
//                 mutant no-movarea S-TRAACK alone answers it, the reply read returns 0xf0000001, the GUI finds no area
//                 (55) and the application takes TOUCH_NONE (0x02000000)
//   arrowRulesSession  the arrow keys' function properties 50..53 at the shooting screen: under camapp 3 the
//                 components' CapMod_ModeInformation calls the HLS changeMode (0x50ab50e1) with the mode dial's P (1),
//                 the mode change runs the setting rules, and with property 158 at its default 0 the rules write 3200
//                 (no function) into 50..53; under camapp 1 nothing calls it and 50..53 keep their defaults (3341, 9,
//                 85, 88), and the same call made by hand there writes the same 3200 (the control: the store's rules)
// Run alone: node emu/test/test_c3keys.mjs [hdmi|touch|arrows] (exit 1 on a failed check).
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16);
// the application's event lookup (its d0 the event, a1 the state's table) and its handler call (a2); the GUI's CA
// caller vt+4 (a1 -> {event, words}); the touch query's TRA exec return and its reply read's return (sp + 92)
const APP_LOOKUP = 0x5107E5ED, APP_HANDLER = 0x5107E653, CA_FORWARD = 0x51084994, TOUCH_FWD = 35;
const TRA988_REPLY = 0x50ADACDE, TRA988_REPLY_AT = 92;
const TOUCH_START_SHOOTING = 0x0200000E, TOUCH_NONE = 0x02000000, MAIN_DIAL = 0x01010001;
const SHOOT_TABLE = 0x612E9CEC, TOUCH_RELEASE_TABLE = 0x612EBB4C, BASE_TABLE = 0x61304E68;
const FWD_AREA = 69, FWD_NO_AREA = 55, NO_REPLY = 0xF0000001;
// the raw property read (0x503ee3bf), the HLS changeMode and the mode dial's P code; the arrow keys' properties
const RAW_GET = 0x503EE3BF, CHANGE_MODE = 0x50AB50E1, MODE_P = 1, ARROWS = [50, 51, 52, 53], ARROW_DEFAULTS = [3341, 9, 85, 88];
const ARROW_SWITCH = 158, NO_FUNCTION = 3200;

async function setup() {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const player = (camapp, extra = {}) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', touch: 'gui', out: '<out>', no_wait_on_error: true, camapp, ...extra }, env);
    pl.open_session();
    return pl;
  };
  const watch = (lab, a, f, name) => {
    if (lab.hooks.has(runtime(a))) lab.wrap(a, (prev) => (hh, r) => { f(lab, r); return prev(hh, r); });
    else lab.observe(a, f, name);
  };
  const idle = (s, ms) => { const lab = s.lab, to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  // the GUI events a step's record shows set
  const sets = (rec) => (rec?.events ?? []).filter(([k]) => k === 'set').map(([, c]) => c);
  return { player, watch, idle, sets };
}

export async function hdmiSwitchSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, idle, sets } = await setup();
  const js = (s) => ['down', 'up'].map((a) => sets(s.key('js_up', a)));
  {
    const pl = player(3), s = pl.session;
    try {
      const n0 = s.steps.length;
      let err = null;
      try { s.switch_input('fw_0501', 1); } catch (e) { err = e; }
      ok(err?.constructor.name === 'ValueError' && /--hdmi on/.test(err.message) && s.steps.length === n0,
        `camapp 3 without the HDMI port: the raw HDMI report is refused before a step: ${err?.constructor.name} ${err?.message?.slice(0, 200)}, steps ${n0} -> ${s.steps.length}`);
      const [down, up] = js(s);
      ok(down.length > 0 && up.length > 0, `camapp 3 without the HDMI port: the multi-selector's up reaches the GUI after the refused report: down ${down}, up ${up}`);
    } catch (e) { bad.push(`camapp 3 raw switch: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  {
    const pl = player(3, { hdmi: 'on' }), s = pl.session;
    try {
      s.hdmi_input('plug');
      idle(s, 1000);
      const opened = s.lab.sim.u32(0xA32DB39C);
      const [d1, u1] = js(s);
      s.hdmi_input('unplug');
      idle(s, 1000);
      const [d2, u2] = js(s);
      ok(opened & 4 && d1.length && u1.length && d2.length && u2.length,
        `camapp 3 with the HDMI port: the HDMI device opened (${h8(opened)}) and the multi-selector's up reaches the GUI after the plug (${d1} / ${u1}) and the unplug (${d2} / ${u2})`);
    } catch (e) { bad.push(`camapp 3 with the port: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  {
    const pl = player(1), s = pl.session;
    try {
      const rec = s.switch_input('fw_0501', 1);
      const opened = s.lab.sim.u32(0xA32DB39C);
      const [down, up] = js(s);
      ok(rec !== null && !(opened & 4) && down.length > 0 && up.length > 0,
        `camapp 1: the raw HDMI report is taken (no device opens: ${h8(opened)}) and the multi-selector's up reaches the GUI after it: ${down} / ${up}`);
    } catch (e) { bad.push(`camapp 1 raw switch: ${e.message.slice(0, 600)}`); }
    try { pl.close_session(); } catch { /* the session stopped */ }
  }
  return { checks, bad };
}

export async function touchShutterSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, watch, idle } = await setup();
  const run = (camapp, mutant) => {
    const pl = player(camapp, { x_mutant: mutant }), s = pl.session, lab = s.lab, t = { fwd: [], replies: [], lookups: [] };
    try {
      watch(lab, CA_FORWARD, (l, r) => { const a = r.a1 >>> 0; if (l.sim.u32(a) === TOUCH_FWD) t.fwd.push(l.sim.u32(a + 4)); }, 'test: the GUI\'s CA forward');
      watch(lab, TRA988_REPLY, (l, r) => t.replies.push(r.d0 >>> 0), 'test: TRA 988\'s reply read');
      watch(lab, APP_LOOKUP, (l, r) => t.lookups.push([r.d0 >>> 0, r.a1 >>> 0]), 'test: the application\'s event lookup');
      // the start's own touch answers end later (4.3.10 group 5: the start's tap is answered 55, then 57, from 0.2 s on
      // as camapp 1's): queue's slide comes 0.6 s after the start
      idle(s, 600);
      for (const [action, x] of [['down', 100], ['move', 110], ['move', 120], ['move', 130], ['up', 130]]) pl.run_input({ type: 'touch', action, x, y: 200 });
      // the application takes the GUI's forwards on its own task: under camapp 3 the dial is taken once it has entered
      // the touch-release state (a lookup in its table), in 50 ms slices. On TAKE's native route the touch's shot goes
      // on and the application's lookups leave that table 150..300 ms after the release (X), so a fixed 200 ms made
      // the dial's table depend on how long the touch's own steps ran (84 ms for the down where it met the GUI's
      // 0x03000059, 500 ms after the lens's state event; docs/hle-gaps/4.1.md 4.1.37). Under camapp 1 (no such
      // state) 200 ms as before
      {
        const to = lab.lab_time() + 200e6;
        while (lab.lab_time() < to && !(camapp === 3 && t.lookups.some(([, tb]) => tb === TOUCH_RELEASE_TABLE))) s.idle_slice(Math.min(to, lab.lab_time() + 50e6));
      }
      t.after_touch = t.lookups.length;
      pl.run_input({ type: 'dial', id: 'main', detents: 2 });
    } catch (e) { t.error = e.message.slice(0, 600); }
    try { pl.close_session(); } catch { /* the session stopped */ }
    return t;
  };
  const c3 = run(3), c1 = run(1), c0 = run(1, 'no-movarea');
  const ev3 = c3.lookups.slice(0, c3.after_touch).map(([e]) => e), dial3 = c3.lookups.slice(c3.after_touch).filter(([e]) => e === MAIN_DIAL);
  ok(!c3.error && c3.replies[0] === 0 && c3.fwd[0] === FWD_AREA && ev3.includes(TOUCH_START_SHOOTING)
    && c3.lookups.some(([e, tb]) => e === TOUCH_START_SHOOTING && tb === SHOOT_TABLE),
    `camapp 3: TRA 988's reply read returns ${h8(c3.replies[0])}, the GUI forwards ${c3.fwd} and the application takes ${ev3.map(h8)} in the shooting table (${c3.error ?? 'no error'})`);
  // two detents, each looked up in both tables
  ok(dial3.length === 4 && dial3.every(([, tb], i) => tb === (i % 2 ? BASE_TABLE : TOUCH_RELEASE_TABLE)),
    `camapp 3: after the touch release the main dial is looked up in the touch-release table, then the base table: ${JSON.stringify(dial3.map(([, tb]) => h8(tb)))}`);
  const ev1 = c1.lookups.map(([e]) => e);
  ok(!c1.error && c1.replies[0] === 0 && c1.fwd[0] === FWD_AREA && c1.lookups.some(([e, tb]) => e === TOUCH_START_SHOOTING && tb === SHOOT_TABLE) && !ev1.includes(TOUCH_NONE),
    `camapp 1: TRA 988's reply read returns ${h8(c1.replies[0])} (S-MOVAREA), the GUI forwards ${c1.fwd} and the application takes ${ev1.map(h8)} (${c1.error ?? 'no error'})`);
  const ev0 = c0.lookups.slice(0, c0.after_touch).map(([e]) => e);
  ok(!c0.error && c0.replies[0] === NO_REPLY && c0.fwd.every((p) => p === FWD_NO_AREA) && ev0.includes(TOUCH_NONE) && !ev0.includes(TOUCH_START_SHOOTING),
    `camapp 1, the mutant no-movarea: TRA 988's reply read returns ${h8(c0.replies[0])} (S-TRAACK), the GUI forwards ${c0.fwd} and the application takes ${ev0.map(h8)} (${c0.error ?? 'no error'})`);
  return { checks, bad };
}

export async function arrowRulesSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { player, watch } = await setup();
  const raw = (lab, id) => lab.call(RAW_GET, { d0: id }, null, null, 200000).d0 >>> 0;
  // the changeMode calls are made at the start: watched from the lab's creation (one session at a time: the machine is
  // the process's)
  const { PlaySession } = await import('../src/lab/play.mjs');
  const calls = [], orig = PlaySession.prototype.lab_created;
  PlaySession.prototype.lab_created = function (lab) { orig.call(this, lab); watch(lab, CHANGE_MODE, (l, r) => calls.push(r.d0 >>> 0), 'test: changeMode'); };
  try {
    {
      const pl = player(3), lab = pl.session.lab;
      try {
        const a = ARROWS.map((id) => raw(lab, id)), sw = raw(lab, ARROW_SWITCH);
        ok(JSON.stringify(calls) === JSON.stringify([MODE_P]) && sw === 0 && a.every((v) => v === NO_FUNCTION),
          `camapp 3: changeMode called with ${JSON.stringify(calls)} (want [${MODE_P}]), property ${ARROW_SWITCH} ${sw}, ${ARROWS.join('..')} = ${a}`);
      } catch (e) { bad.push(`arrows, camapp 3: ${e.message.slice(0, 600)}`); }
      try { pl.close_session(); } catch { /* the session stopped */ }
    }
    calls.length = 0;
    {
      const pl = player(1), lab = pl.session.lab;
      try {
        const a = ARROWS.map((id) => raw(lab, id));
        ok(calls.length === 0 && JSON.stringify(a) === JSON.stringify(ARROW_DEFAULTS),
          `camapp 1: changeMode called ${calls.length} time(s), ${ARROWS.join('..')} = ${a} (want the defaults ${ARROW_DEFAULTS})`);
        const rc = lab.call(CHANGE_MODE, { d0: MODE_P }, null, null, 50000000).d0 >>> 0;
        const after = ARROWS.map((id) => raw(lab, id));
        ok(rc === 0 && after.every((v) => v === NO_FUNCTION), `camapp 1: changeMode(${MODE_P}) by hand returns ${h8(rc)} and leaves ${ARROWS.join('..')} = ${after}`);
      } catch (e) { bad.push(`arrows, camapp 1: ${e.message.slice(0, 600)}`); }
      try { pl.close_session(); } catch { /* the session stopped */ }
    }
  } finally { PlaySession.prototype.lab_created = orig; }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2];
  partNamed(only, ['hdmi', 'touch', 'arrows']);
  const run = async (name, fn) => (!only || only === name ? fn() : { checks: 0, bad: [] });
  const h = await run('hdmi', hdmiSwitchSession), t = await run('touch', touchShutterSession), a = await run('arrows', arrowRulesSession);
  console.log(`camapp 3's raw HDMI report: ${h.checks - h.bad.length}/${h.checks}; queue's touch as a touch release: ${t.checks - t.bad.length}/${t.checks}; the arrow keys' functions after changeMode: ${a.checks - a.bad.length}/${a.checks}`);
  [...h.bad, ...t.bad, ...a.bad].forEach((x) => console.log('  ', x));
  process.exit(h.bad.length || t.bad.length || a.bad.length ? 1 : 0);
}
