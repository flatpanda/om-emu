// S-ANIMATION: the end of a GUI animation under camapp 1 (src/lab/camapp.mjs S-ANIMATION; src/fw/facts.mjs animationEnd;
// docs/hle-gaps/4.1.md 4.1.50, 4.4.md 4.4.11):
//   animendUnits    (firmware-free) the fact gui_events.animation_end is 0x9ac9 on every body (EVT_END_ANIMATION in its
//                   event-name table), no models.mjs entry gives it, and the stand-in has its page text
//   animendSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118, E120 and E122, each in a process of
//                   its own): a press of
//                   right on the shooting screen passes the animation to the direct setting (SS_REC/ID_ST_SETVAL), with
//                   S-ANIMATION posted and listed in use, and OK goes back to the shooting screen. Negative control (the
//                   mutant no-animation-end): the same press leaves SS_MENU_LV/ID_ST_ANIMATION, and OK and right after
//                   it do not move it (upstream main before this change behaved so, X 2026-12-16)
//   node emu/test/test_animend.mjs [--units] [--session]          (OM_EMU_MODEL=E118, E120 or E122 for the session)
const J = JSON.stringify;
const ANIMATION = 'SS_MENU_LV/ID_ST_ANIMATION', SETVAL = 'SS_REC/ID_ST_SETVAL', SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP';

export async function animendUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { CAMAPP_STAND_INS } = await import('../src/lab/camapp.mjs');
  const other = Object.entries(FACTS).filter(([, f]) => f.gui_events.animation_end !== 0x9AC9).map(([k, f]) => [k, f.gui_events]);
  ok(other.length === 0, `the event's number is 0x9ac9 on every body: ${J(other)}`);
  const hand = Object.keys(MODELS).filter((k) => MODELS[k].gui_events?.animation_end !== undefined);
  ok(hand.length === 0, `no body gives animation_end by hand: ${J(hand)}`);
  ok(typeof CAMAPP_STAND_INS['S-ANIMATION'] === 'string' && /E118/.test(CAMAPP_STAND_INS['S-ANIMATION']), 'S-ANIMATION has its page text');
  return { checks, bad };
}

async function run(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { states: [] };
  try {
    pl.open_session();
    const s = pl.session;
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const name = () => s.lab.state_names.get(s.lab.state()) ?? s.lab.state().toString(16);
    const press = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(1000); r.states.push([k, name()]); };
    idle(2000);
    press('s1');
    for (const k of ['right', 'ok', 'right']) press(k);
    r.posts = s.camapp.animation_ends;
    r.used = pl.stand_ins_in_use().includes('S-ANIMATION');
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function animendSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await run(undefined), m = await run('no-animation-end');
  const at = (x, i) => x.states[i]?.[1];
  ok(!r.error && at(r, 0) === SHOOTING && at(r, 1) === SETVAL && at(r, 2) === SHOOTING && at(r, 3) === SETVAL,
    `${MODEL}: right passes the animation to the direct setting, OK back to the shooting screen, right again: ${r.error ?? J(r.states)}`);
  ok(r.posts >= 2 && r.used, `${MODEL}: S-ANIMATION posted at each right (${r.posts}) and listed in use (${r.used})`);
  ok(!m.error && at(m, 1) === ANIMATION && at(m, 2) === ANIMATION && at(m, 3) === ANIMATION && m.posts === 0 && !m.used,
    `${MODEL}, the mutant no-animation-end: right leaves ${ANIMATION} and OK and right do not move it, nothing posted: ${m.error ?? J(m.states)} (${m.posts})`);
  notes.push(`${MODEL}: ${J(r.states)}; mutant ${J(m.states)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await animendUnits();
    console.log(`S-ANIMATION's bodies and text: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await animendSession();
    console.log(`the end of a GUI animation under camapp 1: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
