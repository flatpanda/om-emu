// The touch shutter under control camapp 1 (src/lab/camapp.mjs S-MOVAREA and S-RELSEQ's touch release; fact touch_shoot,
// src/fw/facts.mjs touchShoot; docs/hle-gaps/4.3.md 4.3.84):
//   touchshotUnits    (firmware-free) every ported body holds the fact, its exec at the port's place of E143's; the
//                     gestures' queue on a stand-in for the lab: the touch presses S1 and S2 through key() and its lift
//                     lets both go, a lift alone, another kind and the mutant no-touch-release start nothing
//   touchshotSession  (firmware) on the body of OM_EMU_MODEL (E144 by default): a tap in the corner of the live view
//                     takes nothing, a tap inside the area the firmware's own function gives takes one picture, the next
//                     one a second (the files read by refs/volume.mjs), with the touch mode's icon tapped once (touch
//                     off) none, a tap in playback asks for no area and takes nothing, and OK opens the panel after it. Negative
//                     control (the mutant no-movarea, S-TRAACK's old answer): the same taps take no picture
//   tapsceneSession   (firmware) with the scene's live view on, a tap's picture is the scene's as S2's is: its file
//                     decoded is as light as an S2's before it, its view is kept under its release and none is left
//                     for the next S2. Control: the mutant touch-no-view leaves the tap's picture black
//   node emu/test/test_touchshot.mjs [--units] [--session] [--scene]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';

// one body of each form of the request: 994 with the kind, 16456 with it and without it
export const TOUCHSHOT_BODIES = ['E144', 'E134', 'E118'];
const J = JSON.stringify;
const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', EXEC_E143 = 0x50AF7CBE;
// (E132's date and time setting has no Cancel: test/test_erase.mjs START_KEYS)
const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
const INSIDE = [[300, 200], [420, 300]], CORNER = [5, 5];

export async function touchshotUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { FACTS, PORTS } = await import('../src/fw/ports.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { TOUCH_SHOOT_E143 } = await import('../src/fw/facts-const.mjs');
  const { CamApp } = await import('../src/lab/camapp.mjs');
  for (const m of Object.keys(FACTS)) {
    const t = FACTS[m].touch_shoot;
    ok(t && t.exec === PORTS[m][EXEC_E143] && t.area.fn && t.area.object && t.area.alloc && t.area.tra > t.gesture.tra && [1, null].includes(t.gesture.kind), `${m}: touch_shoot ${J(t)}`);
  }
  const { tra: ID, kind: KIND } = (MODEL === 'E143' ? TOUCH_SHOOT_E143 : FACTS[MODEL].touch_shoot).gesture;
  const shot = [[['s1', 's2'], []], [[], ['s1', 's2']]];
  for (const [what, list, mutant, want] of [
    ['a touch and its lift', [[0, 1], [1, 1]], undefined, shot],
    ['a lift alone', [[1, 1]], undefined, []],
    ['another kind', [[0, 2], [1, 2]], undefined, KIND === null ? shot : []],
    ['the mutant no-touch-release', [[0, 1], [1, 1]], 'no-touch-release', []],
  ]) {
    const c = Object.create(CamApp.prototype), keys = [];
    let args = null;
    c.s = { opts: { mutant }, lab: { sim: { u32: (a) => args[(a - 0x1000 - 32) / 4] } } };
    Object.assign(c, { log: [], touch_gestures: [], touch_held: false, touch_releases: 0, key: (downs, rec, ups) => { keys.push([downs, ups]); c.touch_release(); } });
    for (args of list) c.touch_request(ID, 0x1000, 0x2000);
    c.touch_release();
    ok(J(keys) === J(want) && c.touch_held === false && c.touch_gestures.length === 0, `${what}: key() ${J(keys)}, want ${J(want)}`);
  }
  return { checks, bad };
}

async function run(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { TOUCH_ICON } = await import('./test_touch.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', touch: 'gui', out: '<out>', no_wait_on_error: true, camapp: '1', x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const r = { steps: [] };
  try {
    pl.open_session();
    const s = pl.session, cam = s.camapp;
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const press = (k) => { s.key(k, 'down'); cam.pump(); idle(150); s.key(k, 'up'); cam.pump(); idle(1000); };
    const tap = ([x, y]) => { for (const action of ['down', 'up']) { pl.run_input({ type: 'touch', action, x, y }); idle(action === 'down' ? 50 : 1500); } };
    const files = () => {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dcim = v.find('DCIM');
      return dcim ? v.list(dcim).filter((d) => d.dir && /^1/.test(d.name)).flatMap((d) => v.list(d)).filter((f) => /\.JPG$/.test(f.name)).length : 0;
    };
    const gui = () => s.lab.state_names.get(s.lab.state());
    const note = (what) => r.steps.push([what, gui(), files(), cam.touch_releases]);
    idle(2000);
    for (const k of START_KEYS[MODEL] ?? []) press(k);
    // S1 closes the start's date prompt (a tap would answer it) and leaves the shooting screen
    press('s1'); note('start');
    tap(CORNER); note('corner');
    tap(INSIDE[0]); note('inside');
    tap(INSIDE[1]); note('inside again');
    if (!mutant) {
      tap(TOUCH_ICON[MODEL]); tap(INSIDE[0]); note('touch off');
      r.areas = cam.movarea_answers;
      press('play'); tap(INSIDE[0]); r.play = [gui() !== SHOOTING, files(), cam.touch_releases, cam.movarea_answers === r.areas];
      press('s1'); note('back');
    }
    r.areas ??= cam.movarea_answers;
    press('ok'); r.ok = [gui() !== SHOOTING, files()];
    r.used = pl.stand_ins_in_use().includes('S-MOVAREA');
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function touchshotSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await run(undefined), m = await run('no-movarea');
  // [what, the GUI's state, files on the card, touch releases]
  const is = (x, i, ...want) => ok(J(x.steps[i]) === J(want), `${MODEL}${x === m ? ', the mutant no-movarea' : ''}: ${x.error ?? J(x.steps[i])} (want ${J(want)})`);
  is(r, 0, 'start', SHOOTING, 0, 0);
  is(r, 1, 'corner', SHOOTING, 0, 0);
  is(r, 2, 'inside', SHOOTING, 1, 1);
  is(r, 3, 'inside again', SHOOTING, 2, 2);
  is(r, 4, 'touch off', SHOOTING, 2, 2);
  ok(J(r.play) === J([true, 2, 2, true]), `${MODEL}: a tap in playback [another screen, files, releases, no area asked]: ${r.error ?? J(r.play)}`);
  is(r, 5, 'back', SHOOTING, 2, 2);
  ok(J(r.ok) === J([true, 2]) && r.used === true, `${MODEL}: OK after it [another screen, files]: ${r.error ?? J(r.ok)}; S-MOVAREA listed ${r.used}`);
  is(m, 0, 'start', SHOOTING, 0, 0);
  is(m, 3, 'inside again', SHOOTING, 0, 0);
  ok(J(m.ok) === J([true, 0]) && m.used === false && m.areas === 0, `${MODEL}, the mutant no-movarea: OK ${m.error ?? J(m.ok)}, S-MOVAREA listed ${m.used}, areas ${m.areas}`);
  return { checks, bad };
}

export async function tapsceneSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openRelease } = await import('./test_relseq.mjs');
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  for (const mutant of [undefined, 'touch-no-view']) {
    const name = mutant ? `${MODEL}, the mutant ${mutant}` : MODEL, x = await openRelease(mutant, { touch: 'gui' });
    try {
      x.press('s1');                                              // closes the start's date prompt
      x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } });
      x.idle(800);
      const light = () => {                                       // each JPEG's mean Y
        const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)), dcim = v.find('DCIM');
        return v.list(dcim).filter((d) => d.dir && /^1/.test(d.name)).flatMap((d) => v.list(d)).filter((f) => /\.JPG$/.test(f.name)).map((f) => {
          const y = decodeJpeg(v.data(f).subarray(0, f.size)).components[0].samples;
          let sum = 0;
          for (const s of y) sum += s;
          return Math.round(sum / y.length);
        });
      };
      // (S2 as the player's input, which gives S-SCENE the press)
      const snap = () => { for (const [id, action, ms] of [['s1', 'down', 200], ['s2', 'down', 60], ['s2', 'up', 0], ['s1', 'up', 1200]]) { x.pl.run_input({ type: 'key', id, action }); x.idle(ms); } };
      const tap = () => { for (const [action, ms] of [['down', 60], ['up', 1500]]) { x.pl.run_input({ type: 'touch', action, x: INSIDE[0][0], y: INSIDE[0][1] }); x.idle(ms); } };
      snap();
      tap();
      const left = x.cam.view_release, kept = x.cam.views.has(x.cam.release);
      snap();
      const y = light();
      if (mutant) ok(y.length === 3 && y[0] > 20 && y[1] < 3 && left !== null, `${name}: mean Y ${J(y)} (want the second black), left for the next S2 ${left}`);
      else ok(y.length === 3 && y[0] > 20 && y.every((v) => Math.abs(v - y[0]) <= 3) && kept && left === null, `${name}: mean Y of S2's, the tap's and S2's picture ${J(y)}, the tap's view kept ${kept}, left for the next S2 ${left}`);
    } catch (e) { ok(false, `${name}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !['--units', '--session', '--scene'].some((f) => argv.includes(f));
  let n = 0;
  for (const [flag, name, fn] of [['--units', 'the touch shutter, units', touchshotUnits], ['--session', 'the touch shutter', touchshotSession],
    ['--scene', 'a tap\'s picture of the scene', tapsceneSession]]) {
    if (!all && !argv.includes(flag)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
