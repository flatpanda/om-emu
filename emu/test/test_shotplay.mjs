// The shooting service ends at PLAY and starts again at its return (src/lab/camapp.mjs S-SEQSTANDBY at
// endShootingService's gate, SHOOTING_END_GATE; src/fw/facts.mjs shootingEnd; docs/model-survey.md finding 171):
//   shotplayUnits    (firmware-free) the fact shooting_end is held by SHOTPLAY_BODIES alone, wants 1 and names the
//                    port's place of the phase query; the rest test's branches (the rule on the images:
//                    test/test_facts.mjs SHOOTING_END_FOUND)
//   shotplaySession  (firmware) on the body of OM_EMU_MODEL (E142 by default): S1, S2, PLAY, PLAY, S1, S2: PLAY ends the
//                    service (the gate answered once, S-SEQSTANDBY listed), PLAY's return enters the firmware's own
//                    startShootingService a second time, and two pictures are on the card, read by refs/volume.mjs.
//                    Then PLAY with S1 held: the firmware refuses the end (0xf0000058), the service runs on, the start
//                    is not entered again and S2 after the return still takes the third picture. Negative control (the
//                    mutant no-seqend, the gate's answer taken away): PLAY's end is refused and the start is entered
//                    once in the session
//   node emu/test/test_shotplay.mjs [--units] [--session]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E142';

export const SHOTPLAY_BODIES = ['E137', 'E142', 'E140', 'E130', 'E145', 'E133', 'E129', 'E132'];
const J = JSON.stringify;
const PLAYING = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP';
// (E132's date and time setting has no Cancel: test/test_erase.mjs START_KEYS)
const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
const PHASE_QUERY_E143 = 0x50AB57E9;

export async function shotplayUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { FACTS, PORTS } = await import('../src/fw/ports.mjs');
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const held = Object.keys(FACTS).filter((k) => FACTS[k].shooting_end).sort();
  ok(J(held) === J([...SHOTPLAY_BODIES].sort()), `shooting_end is read on ${held.join(' ')}`);
  for (const m of held) {
    const e = FACTS[m].shooting_end;
    ok(e.standby === 1 && e.query === PORTS[m][PHASE_QUERY_E143] && e.gate > FACTS[m].shooting.end, `${m}: the gate wants 1 of the port's phase query: ${J(e)}`);
  }
  for (const [keys, timed, recording, want] of [[[], [], null, true], [['s1'], [], null, false], [['s2'], [], null, false], [[], [], 0, false],
    [[], [[0, 'END_SHOOTING_PICTURE', 0], [1, 'END_RECVIEW', 0]], null, false], [[], [[1, 'END_RECVIEW', 0]], null, true]]) {
    const c = Object.create(CamApp.prototype);
    c.s = { pressed: new Set(keys) }; c.timed = timed; c.recording = recording;
    ok(c.end_rest() === want, `the end's rest with ${J({ keys, timed: timed.map(([, n]) => n), recording })}: ${c.end_rest()} (want ${want})`);
  }
  return { checks, bad };
}

async function run(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const r = { steps: [] };
  try {
    pl.open_session();
    const s = pl.session, cam = s.camapp;
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const edge = (k, a, ms) => { s.key(k, a); cam.pump(); idle(ms); };
    const press = (k) => { edge(k, 'down', 150); edge(k, 'up', 1000); };
    const files = () => {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dcim = v.find('DCIM');
      return dcim ? v.list(dcim).filter((d) => d.dir && /^1/.test(d.name)).flatMap((d) => v.list(d)).filter((f) => /\.JPG$/.test(f.name)).length : 0;
    };
    const note = (what) => r.steps.push([what, s.lab.state_names.get(s.lab.state()), cam.shooting, cam.service_starts, cam.end_answers, cam.end_refusals, files()]);
    idle(2000);
    for (const k of START_KEYS[MODEL] ?? []) press(k);
    press('s1'); press('s2'); note('s2');
    press('play'); note('play');
    press('play'); note('back');
    press('s1'); press('s2'); note('s2 again');
    if (!mutant) {
      edge('s1', 'down', 150); press('play'); edge('s1', 'up', 300); note('play with S1 held');
      press('play'); press('s1'); press('s2'); note('s2 after it');
    }
    r.used = pl.stand_ins_in_use().includes('S-SEQSTANDBY');
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function shotplaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await run(undefined), m = await run('no-seqend');
  // [what, the GUI's state, the service runs, starts entered, ends answered, ends refused, files on the card]
  const is = (x, i, ...want) => ok(J(x.steps[i]) === J(want), `${MODEL}${x === m ? ', the mutant no-seqend' : ''}: ${x.error ?? J(x.steps[i])} (want ${J(want)})`);
  is(r, 0, 's2', SHOOTING, true, 1, 0, 0, 1);
  is(r, 1, 'play', PLAYING, false, 1, 1, 0, 1);
  is(r, 2, 'back', SHOOTING, true, 2, 1, 0, 1);
  is(r, 3, 's2 again', SHOOTING, true, 2, 1, 0, 2);
  is(r, 4, 'play with S1 held', PLAYING, true, 2, 1, 1, 2);
  is(r, 5, 's2 after it', SHOOTING, true, 2, 1, 1, 3);
  ok(r.used === true, `${MODEL}: S-SEQSTANDBY listed in use (${r.used})`);
  is(m, 1, 'play', PLAYING, true, 1, 0, 1, 1);
  is(m, 2, 'back', SHOOTING, true, 1, 0, 1, 1);
  ok(m.used === false, `${MODEL}, the mutant no-seqend: S-SEQSTANDBY not in use (${m.used})`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  for (const [flag, name, fn] of [['--units', 'the service\'s end at PLAY, units', shotplayUnits], ['--session', 'the shooting service after playback', shotplaySession]]) {
    if (!all && !argv.includes(flag)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
