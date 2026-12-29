// Stops that a random walk of E143, E146 and E147 met (bin/walk.mjs), each now a step that passes:
//   walkFoundUnits     (no firmware) the touch controller 0x70's writes that put it to sleep and wake it (register 0xa5,
//                      src/lab/touchpanel.mjs), and those that do neither
//   walkFoundSession   (the process's model) playback of two pictures and a movie: the front dial goes from a picture to
//                      the movie and on (the kernel's kick of a halted core while the lab holds time, src/core/cores.mjs
//                      _kicked), and each shows its own picture; on the movie LV to the EVF and back
//   walkFoundTouch     (the process's model) Touchscreen Settings Off by the menu: the controller asleep, a touch raises no
//                      INT and changes nothing, and with it On again one does; a touch while the driver has the panel
//                      closed (right after the camera is turned from a menu, and on E147 once the monitor is folded with
//                      it) does nothing either
//   walkFoundStills    (the process's model) a still with Picture Mode i-Enhance and one with ART's Vintage II: each takes
//                      its picture, and the pipeline block ran the programs those modes ask for (src/dev/imgpipe.mjs)
//   walkFoundZoom      (the process's model) the live view enlarged in the movie mode by a tap and the magnifier
//                      (src/lab/camapp.mjs S-MOVZOOM), moved, and a recording after it; with no frame ever the application
//                      is blocked (part zoomcontrol)
//   walkFoundAfOn      (the process's model) AF-ON while a movie is recorded, then LV to the EVF, and REC ends the recording
//                      and makes its file; without S-MOVAFRUN (part afoncontrol, E146) TAKE_FOCUS waits for good: no file
//   walkFoundDisplay   (the process's model) LV just after a movie recording began, with the menu opened and closed or S1
//                      pressed between, and LV with the monitor turned to the body, the menu open and nothing on; soon
//                      (E146, part soon): the switch that does not wait for the DISPLAY task finds no output change
//                      (without H-F1BLANK, whose start has the task done in time)
//   walkFoundControl   (E147) the same dial step with the cores not told of a kick ends in a loop without an end
//   OM_EMU_MODEL=E147 node emu/test/test_walkfound.mjs [units|session|touch|stills|zoom|zoomcontrol|afon|afoncontrol|display|soon|control]     (exit 1 on a failure)
import { fileURLToPath } from 'node:url';
import { TOUCH_CONTROLLERS } from '../src/lab/touchpanel.mjs';
import { partNamed } from './testrun.mjs';

export const FOUND_BODIES = ['E143', 'E146', 'E147'];
const MOVIE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', STILL = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE';
// Touchscreen Settings from the first MENU of a session: the wrench tab's third page, its first row, Off its second value
const TOUCH_OFF = ['menu', 'main_dial:-1', 'right', 'right', 'right', 'ok', 'down', 'ok'], TOUCH_AT = 'touch:300,240';
// E147 has a switch between stills and movies, the others a position of the mode dial
const MOVIE_MODE = (m) => [m === 'E147' ? 'switch:still_movie=1' : 'switch:mode_dial=7', 'wait:1500'], STILL_MODE = (m) => [m === 'E147' ? 'switch:still_movie=0' : 'switch:mode_dial=8', 'wait:1500'];
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };

export function walkFoundUnits() {
  const t = tester(), c = TOUCH_CONTROLLERS.get(0x70), say = (addr, ...data) => c.sleeps(addr, new Uint8Array(data));
  t.ok(say(0xA5, 3) === true, `0xa5 <- 3: ${say(0xA5, 3)}, not asleep`);
  t.ok(say(0xA5, 0) === false, `0xa5 <- 0: ${say(0xA5, 0)}, not awake`);
  t.ok(say(0xA4, 3) === null && say(0xA5, 3, 0) === null && say(0xA5) === null, 'a write of another register or length changes the sleep');
  return t;
}

async function open() {
  const { openSession } = await import('../host/session.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', goOn: true });
  const run = (tokens) => { let r = null; for (const x of tokens) { r = s.step(x); if (!r.ok) break; } return r; };
  return { MODEL, s, run, way: ['wait:1500', 's2', 'wait:1500', 's2', 'wait:1500', ...MOVIE_MODE(MODEL), 'rec', 'wait:2500', 'rec', 'wait:2500', ...STILL_MODE(MODEL), 'play', 'wait:1000'] };
}
const first = (r) => String(r?.error ?? '').split('\n')[0].slice(0, 300);

export async function walkFoundSession() {
  const t = tester(), { MODEL, s, run, way } = await open();
  try {
    let r = run(way);
    t.ok(r.ok && r.gui === MOVIE, `${MODEL}: PLAY after a movie: ${r.gui} ${first(r)}`);
    const seen = [];
    for (const k of ['left', 'sub_dial:-1', 'sub_dial:-1', 'right']) { r = run([k, 'wait:1000']); seen.push([k, r.gui, r.frame]); if (!r.ok) break; }
    t.ok(r.ok && seen.map((x) => x[1]).join() === [STILL, MOVIE, STILL, STILL].join(), `${MODEL}: the dial from a picture to the movie and on: ${JSON.stringify(seen)} ${first(r)}`);
    t.ok(new Set(seen.slice(0, 3).map((x) => x[2])).size === 3 && seen[3]?.[2] === seen[0]?.[2], `${MODEL}: each has its own picture: ${JSON.stringify(seen)}`);
    r = run(['sub_dial:-1', 'wait:500']);
    t.ok(r.gui === MOVIE, `${MODEL}: the movie again: ${r.gui}`);
    r = run(['lv', 'wait:1000', 'lv', 'wait:1000']);
    t.ok(r.ok && r.gui === MOVIE, `${MODEL}: LV to the EVF and back on the movie: ${r.gui} ${first(r)}`);
  } catch (e) { t.ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { s.close(); }
  return t;
}

// the touch driver with its controller asleep, and with its panel closed
export async function walkFoundTouch() {
  const t = tester(), { MODEL, s, run } = await open();
  try {
    let r = run(['wait:400']);
    const lab = s.player.session.lab;
    const closed = (way, back, quiet) => {
      const a = run(way), n = lab.tp_int.raised, deaf = lab.tp_deaf(), q = run([TOUCH_AT]);
      t.ok(a.ok && q.ok && deaf && (!quiet || lab.tp_int.raised === n) && q.gui === a.gui, `${MODEL}: a touch after ${way.join(' ')}: closed ${deaf}, INTs ${lab.tp_int.raised - n}, ${a.gui} -> ${q.gui} ${first(a)} ${first(q)}`);
      const b = run(back);
      t.ok(b.ok && !lab.tp_deaf(), `${MODEL}: the panel open again after ${back.join(' ')}: ${!lab.tp_deaf()} ${first(b)}`);
    };
    // (rotate and monitor are toggles)
    if (MODEL === 'E147') closed(['lv', 'rotate:down', 'lv', 'monitor:down'], ['monitor:down', 'rotate:down', 'wait:1500'], true);
    r = run([...TOUCH_OFF, 'wait:500']);
    t.ok(r.ok && lab.tp_asleep === true, `${MODEL}: Touchscreen Settings Off leaves the controller awake: ${first(r)}`);
    const n1 = lab.tp_int.raised, before = r;
    r = run([TOUCH_AT, 'wait:500']);
    t.ok(r.ok && lab.tp_int.raised === n1 && r.gui === before.gui && r.frame === before.frame, `${MODEL}: a touch with the touch screen off: INTs ${lab.tp_int.raised - n1}, ${before.gui} -> ${r.gui} ${first(r)}`);
    const n2 = lab.tp_int.raised;
    r = run(['ok', 'up', 'ok', 'wait:500', 'menu', 'wait:500', TOUCH_AT, 'wait:500']);
    t.ok(r.ok && lab.tp_int.raised > n2 && lab.tp_asleep === false, `${MODEL}: control: the touch screen on again: INTs ${lab.tp_int.raised - n2}, asleep ${lab.tp_asleep} ${first(r)}`);
    // the panel opens about half a second after the camera is turned: the finger is still on it
    if (MODEL !== 'E143') closed(['menu', 'wait:500', 'rotate:down'], ['wait:1500', 'rotate:down', 'wait:1500'], false);
    r = run(['s1', 'wait:500', 's2', 'wait:1000']);
    t.ok(r.ok && !s.stopped(), `${MODEL}: the session goes on: ${first(r)}`);
  } catch (e) { t.ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { s.close(); }
  return t;
}

// LV where the change comes later than the switch's settle, and where nothing was on before it
export async function walkFoundDisplay(soon = false) {
  const t = tester(), { openSession } = await import('../host/session.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const M = MOVIE_MODE(MODEL), cases = [['wait:1500', ...M, 'rec', 'wait:800', 'menu', 'menu', 'lv'], [M[0], 'rec', 's1', 'lv'],
    [M[0], 'rec', 'rec', STILL_MODE(MODEL)[0], 'rotate:down', 'monitor:down', 'menu', 'right', 'ok', 'lv']];
  const { PlaySession } = await import('../src/lab/play.mjs'), created = PlaySession.prototype.lab_created;
  if (soon) PlaySession.prototype.lab_created = function (lab) { created.call(this, lab); lab.mutant = 'no-f1'; };
  for (const tokens of soon ? cases.slice(0, 1) : cases) {
    const s = await openSession({ model: MODEL, nvram: 'off', settle: 400, goOn: true });
    try {
      const ps = s.player.session;
      if (soon) ps.chain_waits = () => '';
      let r = null;
      for (const x of tokens) { r = s.step(x); if (!r.ok) break; }
      const what = `${MODEL}: ${tokens.join(' ')}: on the ${ps.device} ${first(r)}`;
      if (soon) t.ok(!r.ok && /made no output change/.test(first(r)), what); else t.ok(r.ok && ps.device === 'evf', what);
    } catch (e) { t.ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { s.close(); }
  }
  PlaySession.prototype.lab_created = created;
  return t;
}

// the live view enlarged in the movie mode: a tap puts the frame and the magnifier up, a tap on the magnifier enlarges and
// OK goes back; endless (the control): no frame comes, so TAKE_FUNC waits for good, and the application for TAKE_FUNC
export async function walkFoundZoom(endless = false) {
  const t = tester(), { openSession } = await import('../host/session.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', settle: 400, goOn: true });
  try {
    const run = (tokens) => { let r = null; for (const x of tokens) { r = s.step(x); if (!r.ok) break; } return r; }, ca = s.player.session.camapp;
    let r = run([...MOVIE_MODE(MODEL), 'touch:506,450', 'wait:300']);
    const whole = r.frame;
    if (endless) ca.movzoom_at = Infinity;
    t.ok(r.ok && ca.movzoom_waits === 0, `${MODEL}: a tap in the movie mode: ${ca.movzoom_waits} waits ${first(r)}`);
    r = run(['touch:862,75', 'wait:6000']);
    if (endless) { t.ok(!r.ok && /the camera application is blocked: HIGHLEVEL_MAIN/.test(first(r)) && ca.movzoom_waits === 0, `${MODEL}: control, no frame: ${r.ok} ${first(r)}`); return t; }
    t.ok(r.ok && ca.movzoom_waits === 1 && r.frame !== whole && s.player.stand_ins_in_use().includes('S-MOVZOOM'), `${MODEL}: the magnifier: ${ca.movzoom_waits} waits ended ${first(r)}`);
    const big = r.frame;
    r = run(['right', 'wait:300']);
    t.ok(r.ok && r.frame !== big, `${MODEL}: the enlarged area moved: the same picture ${first(r)}`);
    r = run(['ok', 'wait:500', 'rec', 'wait:2000', 'rec', 'wait:2000']);
    t.ok(r.ok && !s.stopped(), `${MODEL}: a recording after it: ${first(r)}`);
  } catch (e) { t.ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { s.close(); }
  return t;
}

// AF-ON in the movie mode while a movie is recorded: the AF, the recording going on, LV, and the file at REC; still (the
// control): the subject's AF never runs, and REC ends nothing
export async function walkFoundAfOn(still = false) {
  const t = tester(), { openSession } = await import('../host/session.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', settle: 400, goOn: true });
  try {
    const run = (tokens) => { let r = null; for (const x of tokens) { r = s.step(x); if (!r.ok) break; } return r; }, ps = s.player.session, ca = ps.camapp, waits = MODEL !== 'E143';
    if (still) ca.movafrun_run = () => {};
    let r = run([...MOVIE_MODE(MODEL), 'rec', 'wait:1200']);
    const af = ca.af_results;
    r = r.ok ? run(['afon', 'wait:600']) : r;
    if (!still) {
      t.ok(r.ok && ca.filming() && ca.af_results === af + 1 && ca.movafrun_waits === (waits ? 1 : 0) && s.player.stand_ins_in_use().includes('S-MOVAFRUN') === waits, `${MODEL}: AF-ON in a recording: ${ca.af_results - af} AF, ${ca.movafrun_waits} waits ended ${first(r)}`);
      r = run(['lv', 'wait:500']);
      t.ok(r.ok && ps.device === 'evf', `${MODEL}: LV after it: on the ${ps.device} ${first(r)}`);
    }
    r = run(['rec', 'wait:4000']);
    const files = ps.storage.files.length;
    t.ok(still ? files === 0 && ca.filming() : r.ok && files === 1 && !ca.filming() && !s.stopped(), `${MODEL}: ${still ? 'control, the subject\'s AF never runs' : 'REC ends the recording'}: ${files} files, recording ${ca.filming()} ${first(r)}`);
  } catch (e) { t.ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { s.close(); }
  return t;
}

// the picture mode: the Super Control Panel's first cell by the front dial (E143 and E146: two steps back to i-Enhance, on
// to Vintage II the other way); E147's creative dial at its position 2 has i-Enhance six steps on, and turned to ART it
// opens the page's list, Vintage II 23 steps on
export async function walkFoundStills() {
  const t = tester(), { openSession } = await import('../host/session.mjs'), { MODEL } = await import('../src/fw/model.mjs'), { SETTING_SET } = await import('../src/lab/menu.mjs');
  const dial = (n) => Array(Math.abs(n)).fill(`main_dial:${n > 0 ? '+' : '-'}1`), old = MODEL !== 'E147';
  const WAYS = [['i-Enhance', old ? 111 : 898, 7, old ? ['ok', ...dial(-2)] : ['switch:creative_dial=2', 'wait:1500', 'ok', ...dial(6)], 'small'],
    ['Vintage II', old ? 111 : 899, 49, old ? ['ok', ...dial(30)] : ['switch:creative_dial=3', 'wait:1500', ...dial(23)], 'texture']];
  // and i-Enhance with the image library's run natively (OM_EMU_REC_WB=run; not on E146, whose masks and still are E147's)
  if (MODEL !== 'E146') WAYS.push([...WAYS[0], 'run']);
  for (const [title, id, mode, way, ran, wb] of WAYS) {
    const name = wb ? `${title}, OM_EMU_REC_WB=${wb}` : title, was = process.env.OM_EMU_REC_WB;
    if (wb) process.env.OM_EMU_REC_WB = wb;
    const s = await openSession({ model: MODEL, nvram: 'off', settle: 400, goOn: true });
    try {
      const sets = [], { lab } = s.player.session, pipe = lab.sim.m.devices.imgpipe;
      lab.observe(SETTING_SET, (l, r) => { if (r.d0 === id) sets.push(r.d1); }, 'T-WALKSET');
      let r = null;
      for (const k of [...way, 's1', 'wait:500']) { r = s.step(k); if (!r.ok) break; }
      t.ok(r.ok && sets.at(-1) === mode, `${MODEL}: ${name}: the setting ${id} is ${sets.at(-1)}, not ${mode} ${first(r)}`);
      const n = pipe.texture_runs, stills = lab.stills?.length ?? 0;
      for (const k of ['s2', 'wait:3000']) { r = s.step(k); if (!r.ok) break; }
      t.ok(r.ok && !s.stopped() && pipe.texture_runs === n + 1 && pipe.log.some((x) => x[ran]), `${MODEL}: ${name}: a still: ${pipe.texture_runs - n} such runs, ${stills} ${first(r)}`);
      // the still's go kept once, and only it
      if (wb) t.ok(pipe.still_n === 1 && pipe.still_encodes > 0, `${MODEL}: ${name}: ${pipe.still_n} goes kept, ${pipe.still_encodes} encodes of a still`);
      r = s.step('play');
      t.ok(r.ok && r.gui === STILL, `${MODEL}: ${name}: the picture in playback: ${r.gui} ${first(r)}`);
    } catch (e) { t.ok(false, `${MODEL}: ${name}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { s.close(); if (was === undefined) delete process.env.OM_EMU_REC_WB; else process.env.OM_EMU_REC_WB = was; }
  }
  return t;
}

export async function walkFoundControl() {
  const t = tester(), { MODEL, s, run, way } = await open();
  try {
    let r = run([...way, 'left']);
    t.ok(r.ok, `${MODEL}: the way: ${first(r)}`);
    const { lab } = s.player.session;
    lab.sim.m.devices.intc.onKick = null; lab.lt._irq_waits = () => false;       // (an interrupt at the wait's start ends it too)
    r = run(['sub_dial:-1']);
    t.ok(!r.ok && /fault=7/.test(first(r)), `${MODEL}: control: without the end of the hold the dial's step passes: ${r.ok} ${first(r)}`);
  } finally { s.close(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const part = process.argv[2] ?? 'session', parts = { units: walkFoundUnits, session: walkFoundSession, touch: walkFoundTouch, stills: walkFoundStills, zoom: walkFoundZoom, zoomcontrol: () => walkFoundZoom(true),
    afon: walkFoundAfOn, afoncontrol: () => walkFoundAfOn(true), display: walkFoundDisplay, soon: () => walkFoundDisplay(true), control: walkFoundControl };
  partNamed(part, Object.keys(parts));
  const t = await parts[part]();
  console.log(`stops a walk met (${part}): ${t.checks - t.bad.length}/${t.checks}`);
  t.bad.forEach((x) => console.log('  ', x));
  process.exit(t.bad.length ? 1 : 0);
}
