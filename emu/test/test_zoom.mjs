// The zoom motor (S-ZOOMDRV: src/lab/zoomdrv.mjs, play.mjs zoom_run, zoom_now, zoom_tick; the scene input's zoom_drive;
// docs/hle-gaps/4.4.md 4.4.12):
//   zoomUnits (firmware-free)
//     the catalogue's power zooms, the four with a motor, their mount saying so
//     the motor (zoomDriveAt): from either end to the other in ZOOM_SWEEP_NS, the middle of the time at the geometric
//         middle of the range; whole mm, rising, held at the end, where it says it stops; from a focal length between,
//         the part of the time left; no time, no move; the wide direction the tele's mirror
//     the built-in lenses (builtinLens) on made-up zoom steps, the firmware's being read from it at a session's start:
//         the scene and the motor keep to them; the field of view of their own sensor; steps that do not rise from
//         4.5 to 18 mm refused
//     a scene moved by it (scene.mjs zoomTo): the step, the widest aperture and the aperture in use at the new focal
//         length; the scene before it unchanged
//   zoomSession (E118 with S-LENS, the 12-50 F3.5-6.3 EZ on the mount, wall-paced as the page's sessions are, on a clock of the test)
//     no lever, no motor: S-ZOOMDRV not in use, the focal length still
//     the lever held at T: the focal length rises slice by slice, the camera's zoom step (S-LENS) its nearest at each,
//         the plan never wider than the step's widest; let go, it stops between the ends
//     held at T to the end: 50 mm, the motor stopped by itself, the camera at its last step; at W back to 12 mm
//     a key while it runs (S1): the motor goes on; a focal length set by hand stops it
//     the log replayed (--replay's run_replay) on a second session: each input at the same lab time with the same focal
//         length, zoom step and plan
//     refusals: a zoom_drive that is none; the 12-40, no power zoom (its own session)
//   zoomBuiltin (E145, E129 and E132: the TG-7 and the TG-5s, the built-in lens and the camera's own zoom keys)
//     the lens on the page before a scene, at its wide end; T at the date prompt: the firmware has the key, no zoom
//     T held on the shooting screen: UI_IN's EV_PRESS_ZOOMUP_KEY, the lens's zoom steps one after the other, and the
//         firmware's own focal length getter (fact lens.focal, run natively) answering the scene's focal length at each;
//         let go, it stops; held to the end, 18 mm; a picture there keeps 18 mm; T in playback: no zoom
//     W (0x000b, EV_PRESS_ZOOMDOWN_KEY) back to 4.5 mm; a focal length asked between two steps, the nearest
//     the getter at every zoom step: the 21 focal lengths the session read from the firmware's table (play.mjs builtinSteps)
//     the lens's lever refused as a scene input: the zoom is the keys'; the exposure plan's aperture and the live view at
//     either end, the test chart's squares four times the size; the log replayed
//   zoomNative (E118, E143 and E148, the 12-50 on the native lens, S-LENSMCU): the plan after the zoom is the one an input made later
//     gives, by the lever and by the slider, at either end (the lens tells its step up to 100 ms late); the log replayed
//   zoomAway (E118, E143 and E148, the 12-50 on the native lens): the start's plan, whose run moves the lens to the scene's focal length,
//     is the one a later input gives; a zoom made off the shooting screen, in playback (the slider, the lever) and in the menu,
//     to 50 mm and back to 12: the lens and the plan stay until the return, and the plan then follows the lens's report
//     with no other input. Control: without the plan at the report (the mutant no-zoomreplan) the plan after the return
//     is the step before's until the next input
//   node emu/test/test_zoom.mjs [--units] [--session] [--manual] [--builtin] [--native] [--away]     (OM_EMU_MODEL: E118 for
//       the first two sessions, one of the three for --builtin, E143 or E148 for --native and --away; without an option, the units
//       and every session, a process each)
import { partNamed, spawnPool } from './testrun.mjs';

const J = (v, f) => JSON.stringify(v, f);
const round = (_, v) => (typeof v === 'number' ? +v.toFixed(9) : v);
const POWER = ['olympus-12-50-3.5-6.3', 'olympus-14-42-3.5-5.6-ez', 'panasonic-14-42-3.5-5.6-pz', 'panasonic-45-175-4-5.6-pz'];
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export async function zoomUnits() {
  const t = tester(), { ok } = t;
  const { LENSES, lensOf } = await import('../src/lab/lenses.mjs');
  const { ZOOM_SWEEP_NS, zoomDriveAt } = await import('../src/lab/zoomdrv.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const power = Object.values(LENSES).filter((L) => L.power).map((L) => L.key).sort();
  ok(J(power) === J(POWER), `the power zooms: ${J(power)}`);
  ok(Object.values(LENSES).every((L) => SC.mountLens(SC.defaultScene(), L).lens.mount.power === L.power), 'a mount says whether its zoom is a motor\'s');
  for (const key of POWER) {
    const L = lensOf(key), lo = L.zoom[0], hi = L.zoom.at(-1), T = ZOOM_SWEEP_NS;
    const run = (dir, from_mm, k) => zoomDriveAt(L, { dir, from_ns: 5e9, from_mm }, 5e9 + k * T);
    const up = Array.from({ length: 41 }, (_, i) => run(1, lo, i / 40)), down = Array.from({ length: 41 }, (_, i) => run(-1, hi, i / 40));
    ok(up[0].focal_mm === lo && !up[0].end && up[40].focal_mm === hi && up[40].end && down[40].focal_mm === lo && down[40].end, `${key}: end to end in the sweep's time, both ways: ${J([up[0], up[40], down[40]])}`);
    ok(up.every((x, i) => Number.isInteger(x.focal_mm) && (i === 0 || x.focal_mm >= up[i - 1].focal_mm)) && down.every((x, i) => i === 0 || x.focal_mm <= down[i - 1].focal_mm), `${key}: whole mm, never back`);
    ok(up[20].focal_mm === Math.round(Math.sqrt(lo * hi)) && down[20].focal_mm === up[20].focal_mm, `${key}: the geometric middle at half the time: ${J([up[20], down[20]])}`);
    ok(up.every((x) => x.end === (x.focal_mm === hi)) && run(1, lo, 3).focal_mm === hi && run(-1, hi, 3).focal_mm === lo, `${key}: held at the end, where it stops`);
    const mid = up[20].focal_mm;
    ok(run(1, mid, 0).focal_mm === mid && run(1, mid, 0.55).end && !run(1, mid, 0.4).end, `${key}: from ${mid} mm the rest of the range in the rest of the time`);
  }
  const s0 = SC.mountLens(SC.defaultScene(), lensOf(POWER[0])), before = J(s0), s1 = SC.zoomTo(s0, 50);
  ok(s1.lens.focal_mm === 50 && s1.lens.mount.step_mm === 50 && s1.lens.max_aperture === 6.3 && s1.lens.aperture === 6.3 && J(s0) === before, `a scene moved to 50 mm: ${J(s1.lens)}`);
  // the built-in lenses on 21 made-up zoom steps, held to them by the scene and the motor; their own sensor size
  const { BUILTIN_LENSES, builtinLens } = await import('../src/lab/lenses.mjs');
  const made = Array.from({ length: 21 }, (_, i) => Math.round(450 * 4 ** (i / 20)));
  for (const m of Object.keys(BUILTIN_LENSES)) {
    const L = builtinLens(m, made);
    const sc = SC.startScene(L), at = (f) => SC.applySceneChange(sc, { focal_mm: f }).lens;
    ok(L.zoom.length === 21 && L.zoom[0] === 4.5 && L.zoom[20] === 18 && L.wide[0] === 2 && L.wide[20] === 4.9 && !Object.hasOwn(LENSES, L.key), `${m}: 4.5-18 mm in 21 steps, F2.0-4.9, not in the catalogue`);
    ok(sc.lens.focal_mm === 4.5 && at(9.5).focal_mm === L.zoom[11] && at(9.5).mount.step_mm === L.zoom[11] && at(400).focal_mm === 18, `${m}: a scene starts at the wide end and takes the nearest step: ${J([at(9.5).focal_mm, at(400).focal_mm])}`);
    const seen = Array.from({ length: 401 }, (_, i) => zoomDriveAt(L, { dir: 1, from_ns: 0, from_mm: 4.5 }, i / 400 * ZOOM_SWEEP_NS).focal_mm);
    ok(J([...new Set(seen)]) === J(L.zoom), `${m}: the motor passes every zoom step and no other`);
  }
  const refused = [made.slice(1), made.slice(0, -1), [450, 700, 700, 1800], [450, 900, 800, 1800], []].map((f) => { try { return builtinLens('E145', f).key; } catch (e) { return e instanceof RangeError; } });
  ok(refused.every((x) => x === true), `zoom steps that do not rise from 4.5 to 18 mm refused: ${J(refused)}`);
  // the field of view: the TG-7's 4.5 mm on its own sensor as the same angle on the Four Thirds one
  const boxes = (sc) => SC.subjectsAt(SC.applySceneChange(sc, { preset: 'moving' }), 1), tg = boxes(SC.startScene(builtinLens('E145', made))), ft = boxes(SC.applySceneChange(SC.defaultScene(), { focal_mm: 4.5 * 17.4 / 6.17 }));
  ok(tg.length > 0 && J(tg, round) === J(ft, round), `4.5 mm on the 1/2.3-inch sensor, 12.7 mm on Four Thirds: the same subjects: ${J([tg, ft], round).slice(0, 400)}`);
  return t;
}

// a wall-paced Player on the test's own clock: ticks of 50 ms
async function player(over = {}, lens = undefined) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  // seen: at each input's log entry, before its frame (which ends at a boundary a replay may put off)
  const card = new SdCard(), clock = { t: 1000 }, seen = [], errors = [], shown = {};      // shown: the newest composite
  const state = (pl) => { const s = pl.session; return [s.lab.lab_time(), s.scene?.lens.focal_mm ?? null, s.camapp.zoom ?? null, s.camapp.plan?.av ?? null]; };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'wall', a15: 'on', out: '<out>', no_wait_on_error: true, ...over },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => clock.t, card: { open: () => card, save() {} }, ...(lens ? { lens } : {}),
      onFrame: (w, h, px) => Object.assign(shown, { w, h, px: px.slice() }), onLogEntry: (e) => seen.push([e.input, e.lab_ns, ...state(pl)]), onResult: (r) => { if (r?.error) errors.push(r.error); } });
  let seq = 0;
  const h = { pl, seen, errors, shown, state: () => state(pl), path: [],
    tick() { clock.t += 0.05; pl.tick(); h.path.push(state(pl)); },
    run(ms) { for (const end = clock.t + ms / 1000; clock.t < end;) h.tick(); },
    input(inp) { pl.enqueue({ ...inp, seq: ++seq, t_wall: clock.t }); h.tick(); } };
  pl.open_session();
  return h;
}
const scene = (change) => ({ type: 'scene', change });
// The steps between dark and light along a row of a composite, the median of rows in the test chart's squares, between
// the icons at the left and the AF frame (0 there with the live view off): the smaller the squares, the more
const chartSteps = ({ w, h, px }) => {
  const counts = [];
  for (let y = Math.round(0.42 * h); y < 0.56 * h; y += 3) {
    const luma = Array.from({ length: Math.round(0.33 * w) }, (_, i) => px[4 * (y * w + Math.round(0.1 * w) + i)]), lo = Math.min(...luma), hi = Math.max(...luma);
    let light = null, n = 0;
    for (const v of hi - lo > 20 ? luma : []) {
      const now = v > lo + 0.65 * (hi - lo) ? true : v < lo + 0.35 * (hi - lo) ? false : light;
      if (light !== null && now !== light) n++;
      light = now;
    }
    counts.push(n);
  }
  return counts.sort((a, b) => a - b)[counts.length >> 1];
};
// a process each: the option, the model, the lens asked for
export const SESSIONS = [['--session', 'E118', 'olympus-12-50-3.5-6.3'], ['--manual', 'E118', 'olympus-12-40-2.8'], ['--builtin', 'E145'], ['--builtin', 'E129'], ['--builtin', 'E132'], ['--native', 'E143', 'olympus-12-50-3.5-6.3'],
  ['--away', 'E143', 'olympus-12-50-3.5-6.3'],
  ['--native', 'E118', 'olympus-12-50-3.5-6.3'], ['--away', 'E118', 'olympus-12-50-3.5-6.3'],
  ['--native', 'E148', 'olympus-12-50-3.5-6.3'], ['--away', 'E148', 'olympus-12-50-3.5-6.3']];

export async function zoomSession() {
  const t = tester(), { ok } = t;
  const { lensOf, stepOf, apertures } = await import('../src/lab/lenses.mjs');
  const L = lensOf('olympus-12-50-3.5-6.3'), h = await player({}, 'stand-in'), s = h.pl.session, used = () => h.pl.stand_ins_in_use().includes('S-ZOOMDRV');
  h.run(1000);
  h.input(scene({ liveview: true, ev: 7, focal_mm: 12 })); h.run(300);
  ok(s.scene.lens.focal_mm === 12 && !used(), `no lever, no motor: ${J([h.state(), used()])}`);
  h.path.length = 0;
  h.input(scene({ zoom_drive: 1 })); h.run(900);
  const up = h.path.slice();
  h.input(scene({ zoom_drive: 0 }));
  const at = s.scene.lens.focal_mm;
  h.run(400);
  ok(used() && up.every((x, i) => i === 0 || x[1] >= up[i - 1][1]) && new Set(up.map((x) => x[1])).size >= 8, `T held: the focal length rises slice by slice: ${J(up.map((x) => x[1]))}`);
  ok(up.every(([, f, z, av]) => z === stepOf(L, f) && av >= apertures(L, z)[0]), `T held: the camera at the step nearest each, its plan no wider than the step: ${J(up.map((x) => x.slice(1)))}`);
  ok(at > 12 && at < 50 && s.scene.lens.focal_mm === at && s.zoom_drive === null, `T let go: stopped at ${at} mm: ${J(h.state())}`);
  h.input(scene({ zoom_drive: 1 })); h.run(2200);
  ok(s.scene.lens.focal_mm === 50 && s.camapp.zoom === L.zoom.length - 1 && s.zoom_drive === null, `T held to the end: ${J(h.state())}`);
  h.input(scene({ zoom_drive: 0 }));
  h.input(scene({ zoom_drive: -1 })); h.run(2200);
  ok(s.scene.lens.focal_mm === 12 && s.camapp.zoom === 0 && s.zoom_drive === null, `W held to the end: ${J(h.state())}`);
  h.input(scene({ zoom_drive: 1 })); h.run(300);
  const f0 = s.scene.lens.focal_mm;
  h.input({ type: 'key', id: 's1', action: 'down' }); h.run(200);
  const f1 = s.scene.lens.focal_mm;
  h.input({ type: 'key', id: 's1', action: 'up' }); h.run(100);
  ok(f1 > f0 && s.scene.lens.focal_mm > f1 && s.zoom_drive !== null, `S1 while the motor runs: it goes on: ${J([f0, f1, s.scene.lens.focal_mm])}`);
  h.input(scene({ focal_mm: 20 })); h.run(300);
  ok(s.scene.lens.focal_mm === 20 && s.zoom_drive === null, `20 mm set by hand: the motor stops: ${J(h.state())}`);
  const n = h.errors.length;
  h.input(scene({ zoom_drive: 2 }));
  ok(/zoom_drive/.test(h.pl.input_error ?? '') && s.scene.lens.focal_mm === 20, `zoom_drive 2 refused: ${J([h.pl.input_error, h.errors.slice(n)])}`);
  h.run(100);
  ok(h.pl.phase === 'running', `the session running: ${h.pl.phase} ${h.pl.error ?? ''}`);
  const log = JSON.parse(J(h.pl.log)), seen = h.seen.slice();
  h.pl.close_session();
  const r = await player({ idle: 'off' }, 'stand-in');
  r.pl.run_replay(log);
  const cut = (x) => x.map(([inp, ...v]) => [inp.type, ...v]), a = cut(seen), b = cut(r.seen), i = a.findIndex((x, k) => J(x) !== J(b[k]));
  ok(a.length === 10 && b.length === 10 && i < 0, `the replay: ${a.length} inputs, ${b.length} replayed, the first different ${i}: ${J([a[i], b[i]])}`);
  r.pl.close_session();
  return t;
}
export async function zoomBuiltin() {
  const t = tester(), { ok } = t;
  const { BUILTIN_LENSES } = await import('../src/lab/lenses.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const h = await player(), s = h.pl.session, L = s.scene_lens, cam = s.camapp, focal = () => s.scene?.lens.focal_mm ?? null;
  const key = (id, action) => h.input({ type: 'key', id, action }), press = (id, ms = 1200) => { key(id, 'down'); h.run(150); key(id, 'up'); h.run(ms); };
  const name = () => s.lab.state_names.get(s.lab.state()) ?? '';
  h.run(1500);
  ok(L.zoom.length === 21 && L.zoom[0] === 4.5 && L.zoom[20] === 18, `the lens's zoom steps read from the firmware: ${L.zoom.length}, ${L.zoom[0]} to ${L.zoom.at(-1)} mm`);
  ok(s.lens_mount?.key === BUILTIN_LENSES[MODEL][0] && s.scene === null && s.camapp.lens_focal() === 4.5, `the built-in lens at its wide end: ${J([s.lens_mount?.key, cam.lens_focal()])}`);
  press('zoom_up', 300);
  ok(!cam.exposes() && s.scene === null && s.zoom_drive === null, `T at the start's prompt: no zoom: ${J([name(), focal()])}`);
  for (const k of [...(MODEL === 'E132' ? ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] : []), 's1']) press(k);   // (test_playinfo.mjs START_KEYS)
  ok(cam.exposes(), `the shooting screen: ${name()}`);
  const seen = [];
  const watch = (ms) => { for (let k = 0; k < ms / 50; k++) { h.run(50); seen.push([focal(), cam.lens_focal(), cam.zoom]); } };
  // (the getter runs firmware, 256 ns that no log has: a slice after the last look, or the next input comes that much
  // after a slice's delivery, sooner than a replay's shortest wait)
  key('zoom_up', 'down');
  const uiin = h.pl.log.at(-1).record.uiin?.map((x) => x.ev);
  watch(850); h.run(50); key('zoom_up', 'up');
  const at = focal();
  h.run(300);
  ok(J(uiin) === J(['EV_PRESS_ZOOMUP_KEY']) && seen.every(([f, g, z], i) => f === g && f === L.zoom[z] && (i === 0 || f >= seen[i - 1][0])) && new Set(seen.map((x) => x[0])).size >= 7,
    `T held: the firmware's key, its focal length getter the scene's at each step: ${J([uiin, seen])}`);
  ok(at > 4.5 && at < 18 && focal() === at && s.zoom_drive === null, `T let go: stopped at ${at} mm: ${focal()}`);
  key('zoom_up', 'down'); h.run(2200); key('zoom_up', 'up'); h.run(100);
  ok(focal() === 18 && cam.lens_focal() === 18, `T held to the end: ${J([focal(), cam.lens_focal()])}`);
  press('s1'); press('s2', 2500);
  ok(cam.images.at(-1)?.focal_mm === 18, `a picture at 18 mm keeps it: ${J(cam.images.map((x) => x.focal_mm))}`);
  key('afon', 'down');
  const down = h.pl.log.at(-1).record.uiin?.map((x) => x.ev);
  h.run(700); key('afon', 'up'); h.run(100);
  const mid = focal();
  ok(J(down) === J(['EV_PRESS_ZOOMDOWN_KEY']) && mid < 18 && mid > 4.5 && cam.lens_focal() === mid, `W held: ${J([down, mid, cam.lens_focal()])}`);
  press('play');
  const playing = name(), before = focal();
  key('zoom_up', 'down'); h.run(400); key('zoom_up', 'up'); h.run(300);
  ok(/PLAY/.test(playing) && focal() === before && s.zoom_drive === null, `T in playback, ${playing}: the lens still: ${J([before, focal()])}`);
  press('play');
  ok(cam.exposes(), `back on the shooting screen: ${name()}`);
  h.input(scene({ focal_mm: 9.5 })); h.run(100);
  ok(focal() === L.zoom[11] && cam.lens_focal() === L.zoom[11], `9.5 mm asked: ${J([focal(), cam.lens_focal()])}`);
  h.input(scene({ zoom_drive: 1 }));
  ok(/own keys/.test(h.pl.input_error ?? '') && focal() === L.zoom[11], `the lever as a scene input refused: ${J(h.pl.input_error)}`);
  // the firmware's plan follows the zoom (docs/model-survey.md findings 168 and 175), and so does the live view's frame
  h.input(scene({ liveview: true, ev: 8, focal_mm: 4.5, preset: 'chart' })); h.run(300);
  const wide = [cam.plan.av, chartSteps(h.shown)];
  h.input(scene({ focal_mm: 18 })); h.run(300);
  const tele = [cam.plan.av, chartSteps(h.shown)];
  h.input(scene({ liveview: false })); h.run(300);
  const none = chartSteps(h.shown);
  ok(wide[0] === 530 && tele[0] === 1198, `EV 8, 4.5 and 18 mm: the plan's Av 530 and 1198: ${J([wide[0], tele[0]])}`);
  ok(wide[1] >= 10 && tele[1] >= 2 && Math.abs(wide[1] / tele[1] - 4) <= 1 && none === 0, `the chart's squares in the live view four times as large at 18 mm: ${wide[1]} and ${tele[1]} steps along a row, ${none} with the live view off`);
  h.run(100);
  ok(h.pl.phase === 'running', `the session running: ${h.pl.phase} ${J(h.pl.error)}`);
  const log = JSON.parse(J(h.pl.log)), live = h.seen.map(([inp, ...v]) => [inp.type, inp.id ?? null, ...v]);
  const table = L.zoom.map((f) => { cam.builtin_zoom(f); return cam.lens_focal(); });
  ok(J(table) === J(L.zoom), `the firmware's focal length at each of its zoom steps: ${J(table)}`);
  h.pl.close_session();
  const r = await player({ idle: 'off' });
  r.pl.run_replay(log);
  const again = r.seen.map(([inp, ...v]) => [inp.type, inp.id ?? null, ...v]), i = live.findIndex((x, k) => J(x) !== J(again[k]));
  ok(live.length === log.length && again.length === live.length && i < 0, `the replay: ${live.length} inputs, ${again.length} replayed, the first different ${i}: ${J([live[i], again[i]])}`);
  r.pl.close_session();
  return t;
}
export async function zoomNative() {
  const t = tester(), { ok } = t, h = await player(), s = h.pl.session, plan = () => { const p = s.camapp.plan; return [s.scene.lens.focal_mm, p.tv, p.av, p.sv]; };
  h.run(1500);
  h.input(scene({ liveview: true, ev: 7 })); h.run(500);
  ok(s.lens !== null, 'the lens on the mount is the native one');
  for (const [what, moves, want] of [['T held to the end', [{ zoom_drive: 1 }, 3000, { zoom_drive: 0 }], 50], ['W held to the end', [{ zoom_drive: -1 }, 3000, { zoom_drive: 0 }], 12], ['the slider to 50 mm', [{ focal_mm: 50 }], 50], ['the slider to 12 mm', [{ focal_mm: 12 }], 12]]) {
    for (const m of moves) if (typeof m === 'number') h.run(m); else h.input(scene(m));
    h.run(600);
    const after = plan();
    h.input(scene({ focus_m: want === 50 ? 9 : 8 })); h.run(100);           // (an input that changes nothing the plan reads)
    ok(after[0] === want && J(after) === J(plan()) && after[2] >= 512 * Math.log2(want === 50 ? 6.3 : 3.5) - 1, `${what}: the plan is the step's: ${J([after, plan()])}`);
  }
  ok(h.pl.phase === 'running', `the session running: ${h.pl.phase} ${J(h.pl.error)}`);
  const log = JSON.parse(J(h.pl.log)), live = h.seen.map(([inp, ...v]) => [inp.type, ...v]);
  h.pl.close_session();
  const r = await player({ idle: 'off' });
  r.pl.run_replay(log);
  const again = r.seen.map(([inp, ...v]) => [inp.type, ...v]), i = live.findIndex((x, k) => J(x) !== J(again[k]));
  ok(live.length === log.length && again.length === live.length && i < 0, `the replay: ${live.length} inputs, ${again.length} replayed, the first different ${i}: ${J([live[i], again[i]])}`);
  r.pl.close_session();
  return t;
}
export async function zoomAway() {
  const t = tester(), { ok } = t, WIDE = { 12: 925, 50: 1360 };
  const run = async (over, moves) => {
    const h = await player(over), s = h.pl.session, cam = s.camapp, out = [];
    const plan = () => [cam.plan.tv, cam.plan.av, cam.plan.sv], press = (id) => { for (const action of ['down', 'up']) h.input({ type: 'key', id, action }); h.run(800); };
    // an input that changes nothing the plan reads, and so plans again
    const again = (focus_m) => { h.input(scene({ focus_m })); h.run(100); return plan(); };
    h.run(1500);
    const start = [plan(), again(9)];
    h.input(scene({ liveview: true, ev: 4, focal_mm: 12 })); h.run(500);
    for (const [screen, how, mm] of moves) {
      const before = plan();
      press(screen);
      const away = !cam.exposes();
      if (how === 'lever') { h.input(scene({ zoom_drive: mm === 50 ? 1 : -1 })); h.run(2500); h.input(scene({ zoom_drive: 0 })); } else h.input(scene({ focal_mm: mm }));
      h.run(500);
      const there = [s.lens.mcu.focal(), plan()];
      press(screen);
      out.push({ what: `${mm} mm by the ${how} in ${screen}`, mm, away, kept: there[0] !== mm && J(there[1]) === J(before), back: cam.exposes(), lens: s.lens.mcu.focal(), plan: plan(), next: again(mm === 50 ? 8 : 7) });
    }
    const end = [h.pl.phase, h.pl.error ?? null, h.errors];
    h.pl.close_session();
    return { start, out, end };
  };
  const r = await run({}, [['play', 'slider', 50], ['play', 'slider', 12], ['menu', 'slider', 50], ['menu', 'slider', 12], ['play', 'lever', 50], ['play', 'lever', 12]]);
  ok(J(r.start[0]) === J(r.start[1]), `the start's plan is the one of the lens's step at 25 mm: ${J(r.start)}`);
  for (const x of r.out) ok(x.away && x.kept && x.back && x.lens === x.mm && J(x.plan) === J(x.next) && x.plan[1] >= WIDE[x.mm], `${x.what}: the plan follows at the return: ${J(x)}`);
  ok(r.end[0] === 'running' && !r.end[2].length, `the session running: ${J(r.end)}`);
  const c = await run({ x_mutant: 'no-zoomreplan' }, [['play', 'slider', 50]]), [x] = c.out;
  ok(x.lens === 50 && J(x.plan) !== J(x.next) && x.plan[1] < WIDE[50] && x.next[1] >= WIDE[50], `the control, no plan at the lens's report: ${J(x)}`);
  return t;
}
export async function zoomManual() {
  const t = tester(), h = await player();
  h.run(200);
  h.input(scene({ zoom_drive: 1 }));
  t.ok(/12-40mm F2\.8 PRO .*no power zoom/.test(h.pl.input_error ?? '') && h.pl.phase === 'running', `the 12-40 has no motor: ${J(h.pl.input_error)}`);
  h.pl.close_session();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = argv.length === 0, model = process.env.OM_EMU_MODEL ?? 'E118';
  const parts = { '--units': ['the zoom motor', zoomUnits], '--session': [`the zoom motor on ${model}, the 12-50`, zoomSession], '--manual': [`the zoom motor on ${model}, the 12-40`, zoomManual],
    '--builtin': [`the zoom motor on ${model}, its built-in lens`, zoomBuiltin], '--native': [`the zoom motor on ${model}, the native lens`, zoomNative],
    '--away': [`the zoom off the shooting screen on ${model}, the native lens`, zoomAway] };
  partNamed(argv, Object.keys(parts));
  let n = 0;
  const say = (what, t) => { console.log(`${what}: ${t.checks - t.bad.length}/${t.checks}`); t.bad.forEach((x) => console.log('  ', x)); n += t.bad.length; };
  for (const [flag, [what, run]] of Object.entries(parts)) if (all ? flag === '--units' : argv.includes(flag)) say(what, await run());
  if (all) {                                             // each session in a process of its own: the model and the lens are fixed at the start
    const one = async ([flag, model, lens = '']) => {
      const r = await spawnPool(process.execPath, [new URL(import.meta.url).pathname, flag], { env: { ...process.env, OM_EMU_MODEL: model, OM_EMU_LENS_MODEL: lens } });
      process.stdout.write(r.stdout + r.stderr);
      if (r.status !== 0) { n += 1; console.log(`${flag} ${model}: exit status ${r.status}, signal ${r.signal}`); }
    };
    await Promise.all(SESSIONS.map(one));
  }
  process.exit(n ? 1 : 0);
}
