// The display changed where a walk of the older bodies met a stop (docs/model-survey.md finding 212), on the process's
// model (OM_EMU_MODEL):
//   modeEyeSession   (E118, E120, E130, E140) LV and the eye right after a turn of the mode dial, while the mode's name
//                    is on the display (0x0109), to a still mode and to movie, and on E130 and E140 LV from the ART
//                    selection, which the GUI leaves on the connect message: each ends on the shooting screen of the
//                    display asked for. Control: the mutant connect-return-unheld stops at the first
//   finderPlay       (E120, E122) an arrow with the finder on, then PLAY: S-DISPSYNC's image sync waits in the DISPLAY
//                    task for a task that sleeps, and lab time runs for it. Control: with none, no task can go on
//   node emu/test/test_modeeye.mjs   (exit 1 on a failure)
const STILL = { E118: 1, E120: 6, E130: 6, E140: 6 }, MOVIE = { E118: 8, E120: 4, E130: 4, E140: 4 }, ART = { E130: 3, E140: 3 };
export const MODE_EYE_BODIES = [...Object.keys(STILL), 'E122'], FINDER_PLAY = ['E120', 'E122'];
const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', NAME = 'SS_COMMON/ID_ST_CA_REQ_DISP_RES';

async function open() {
  process.env.OM_EMU_CARD = 'off';
  const { openSession } = await import('../host/session.mjs');
  return openSession({ nvram: 'off', settle: 400, goOn: true });
}

export async function modeEyeSession(model, ok) {
  const s = await open();
  try {
    const pl = s.player, step = (t) => s.step(t);
    const turn = (n, name) => { step('wait:2500'); const r = step(`switch:mode_dial=${n}`); ok(r.ok && r.gui === name, `mode dial ${n}: ${r.error ?? r.gui}`); };
    const change = (t, want) => { const r = step(t); ok(r.ok && r.gui === SHOOTING && pl.session.device === want, `${t}: ${r.error ?? `${r.gui} on the ${pl.session.device}`}`); };
    turn(STILL[model], NAME); change('lv', 'evf'); change('lv', 'tft');
    turn(MOVIE[model], NAME); change('switch:eye=1', 'evf'); change('switch:eye=0', 'tft');
    if (ART[model]) {
      step('lv'); step(`switch:mode_dial=${ART[model]}`);
      const r = step('wait:300');
      ok(/ID_ST_ART_SELECT_MODE_START/.test(r.gui ?? ''), `the ART selection: ${r.error ?? r.gui}`);
      change('lv', 'tft');
    }
    turn(STILL[model], NAME);
    pl.session.opts.mutant = 'connect-return-unheld';
    const c = step('lv');
    ok(!c.ok && /re-entry landed on GUI state 0x0108/.test(c.error ?? ''), `control connect-return-unheld: ${c.error ?? 'passes'}`);
  } finally { try { s.close(); } catch { /* the control stopped it */ } }
}

export async function finderPlay(ok) {
  for (const time of [true, false]) {
    const s = await open();
    try {
      for (const t of ['switch:eye=1', 'up']) { const r = s.step(t); ok(r.ok, `${t}: ${r.error}`); }
      const task = s.player.session.lab.display_task;
      if (!time) Object.defineProperty(task, 'release', { get: () => null, set() { /* never waiting */ } });
      const r = s.step('play');
      if (time) ok(r.ok && /^SS_PLAY_SINGLE/.test(r.gui ?? ''), `PLAY in the finder: ${r.error ?? r.gui}`);
      else ok(!r.ok && /all tasks blocked/.test(r.error ?? ''), `control: no time while the image sync waits: ${r.error ?? 'passes'}`);
    } finally { try { s.close(); } catch { /* the control stopped it */ } }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const bad = [];
  let n = 0;
  const ok = (cond, what) => { n++; if (!cond) bad.push(what); };
  if (!MODE_EYE_BODIES.includes(MODEL)) ok(false, `not a body of the test (${MODE_EYE_BODIES})`);
  try {
    if (STILL[MODEL] !== undefined) await modeEyeSession(MODEL, ok);
    if (FINDER_PLAY.includes(MODEL)) await finderPlay(ok);
  } catch (e) { ok(false, String(e.stack).slice(0, 600)); }
  console.log(`${MODEL}, the display changed after the mode dial and an arrow: ${n - bad.length}/${n}`);
  bad.forEach((x) => console.log(`   ${x}`));
  process.exit(bad.length ? 1 : 0);
}
