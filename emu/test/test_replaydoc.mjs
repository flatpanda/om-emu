// A wall-paced session, its document (the pages' Save session, src/lab/player.mjs session_log) and the --replay of it:
// what the user let pass and what was on the card and on the screen come again. The wall clock is the test's own, in
// steps of 20 ms, so a run is the same each time:
//   controlReplay  (E143; E146 and E147 by OM_EMU_MODEL) a self-timer's picture, 6 s, then the page's Restart, or its
//                  power lever off and on, then PLAY: the control stands in the document at the session's lab time, and
//                  the replay has the picture on the card, PLAY's screen and the last frame. The control: the document
//                  without the controls' lab times (as it was until 2026-12-24) has no picture after Restart, and stops
//                  at the lever's off
//   leverReplay    (E143) the USB cable plugged in, the page's power lever pressed three times (web/ui.mjs powerPress):
//                  off, on, off, each a step of the same session (docs/hle-gaps/4.3.md 4.3.32), then INFO: the replay
//                  runs INFO at its lab time with the lever where it was
//   pictureReplay  (E118, camapp 1, by OM_EMU_MODEL; any body) the live view on: a picture of the still scene, playback, a
//                  picture of a moving scene, then a still one again: the files have the same bytes and the last frame
//                  is the same. The control: with the noise drawn from the count of the rendered frames (as it was
//                  until 2026-12-24) the replay's differ
//   touchReplay    (E144 by OM_EMU_MODEL, any body with a monitor under 900 x 600) a tap and a drag at the panel's right
//                  edge, in the document as the page sent them until 2026-12-24, past the edge: the replay holds them there,
//                  has the session's gestures and says so once. An input the session cannot have taken is said too, and the
//                  session's own document says nothing
//   node emu/test/test_replaydoc.mjs [CASE ...]    (cases: control, lever, pictures, touch)
import { fileURLToPath } from 'node:url';

const J = JSON.stringify;
const key = (id, ms = 120) => [{ type: 'key', id, action: 'down' }, ms, { type: 'key', id, action: 'up' }];
const SHOT = [{ type: 'key', id: 's1', action: 'down' }, 260, { type: 'key', id: 's2', action: 'down' }, 160, { type: 'key', id: 's2', action: 'up' }, 60, { type: 'key', id: 's1', action: 'up' }];
const control = (op, value) => ({ type: 'control', op, ...(value === undefined ? {} : { value }) });

// {MODEL, live(steps): {doc, end, stops}, replay(doc): {end, ran}}: steps are inputs (or a function of the status that
// gives one), waits in ms and 'state' (kept in stops); a state is the phase, the GUI's, the last frame, the card's files by size and digest, the lab time
async function lab() {
  const E = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = (o) => ({ rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, ...E.scpuEnv(), ...o });
  const args = { ...PLAYER_PARSER, no_browser: true, out: '<out>', no_wait_on_error: true };
  const state = (p) => {
    const s = p.session, card = s?.storage?.card ?? null, files = [];
    if (card) {
      const v = openVolume((lba, n) => card.read(lba, n));
      for (const dir of v.list(v.find('DCIM')).filter((d) => d.dir && !d.name.startsWith('.'))) for (const f of v.list(dir).filter((x) => /\.JPG$/i.test(x.name))) {
        const b = v.data(f);
        files.push([f.name, b.length, E.createHash('sha256').update(b).digest('hex').slice(0, 16)]);
      }
    }
    return { phase: p.phase, error: p.error?.message?.split('\n')[0] ?? null, gui: s?.status().gui_name ?? null, frame: p.frame?.[3] ?? null, files, lab_ns: s?.lab.lab_time() ?? null, off: s?.lever_off?.() ?? null, power_lever: p.status_doc.power_lever ?? null };
  };
  const live = (steps) => {
    let wall = 100, doc = null;
    const p = new Player({ ...args, idle: 'wall' }, env({ wallClock: () => wall })), stops = [];
    p.open_session();
    for (const step of steps) {
      const x = typeof step === 'function' ? step(p.status_doc) : step;
      if (x === 'state') { stops.push(state(p)); continue; }
      if (typeof x !== 'number') { p.submit(x); p.tick(); if (p.input_error) throw new Error(`${J(x)}: ${p.input_error}`); continue; }
      for (const end = wall + x / 1000 - 1e-6; wall < end;) {
        wall += 0.02;
        for (let i = 0; i < 20; i++) { const t = p.session?.lab.lab_time(); p.tick(); if (!p.session || p.session.lab.lab_time() === t) break; }
      }
    }
    const end = state(p), finish = p.finish;
    p.finish = (_i, _r, _e, x) => { doc = x.log; };
    p.session_log({ type: 'sessionlog' });
    p.finish = finish;
    p.close_session();
    return { doc: J(doc), end, stops };
  };
  const replay = (text) => {
    const said = [], p = new Player({ ...args, idle: 'off', replay: 'log/s.json' }, env({ wallClock: () => performance.now() / 1000, readReplay: () => text, note: (x) => said.push(x) }));
    const run = p.run_replay;
    let end = null;
    p.run_replay = (entries) => { run.call(p, entries); end = state(p); };
    p.submit({ type: 'control', op: 'quit' });
    p.run();
    return { end, ran: p.log, said };
  };
  return { MODEL, live, replay };
}
const shown = (x) => J([x.phase, x.error, x.gui, x.frame, x.files]);
const same = (a, b) => a.gui === b.gui && a.frame === b.frame && J(a.files) === J(b.files) && b.error === null;

export async function controlReplay() {
  const bad = [];
  let checks = 0;
  const { MODEL, live, replay } = await lab(), ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const main = { type: 'dial', id: 'main', detents: -1 };
  // the drive screen's 2 s self-timer, as test_livepic.mjs
  const timed = [1000, ...key('drive'), 600, main, 400, main, 400, ...key('ok'), 800, ...SHOT, 6000, 'state'], play = [1200, ...key('play'), 2500];
  for (const [name, controls] of [['Restart', [control('restart')]], ['the lever off and on', [control('power', 0), 400, control('power', 1)]]]) {
    const a = live([...timed, ...controls, ...play]), doc = JSON.parse(a.doc), at = doc.inputs.filter((e) => e.input.type === 'control');
    ok(a.stops[0].files.length === 1 && J(a.end.files) === J(a.stops[0].files) && /SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE/.test(a.end.gui) && a.end.error === null, `${name}: the session's picture is on the card, and PLAY after it shows it: ${shown(a.stops[0])} ${shown(a.end)}`);
    ok(at.length === controls.filter((x) => typeof x !== 'number').length && at[0].lab_ns === a.stops[0].lab_ns && at.slice(1).every((e) => e.lab_ns === null), `${name}: logged at the lab time the session had reached ${a.stops[0].lab_ns}, the power-on at none: ${J(at.map((e) => e.lab_ns))}`);
    const b = replay(a.doc);
    ok(same(a.end, b.end), `${name}: the replay ends as the session did: ${shown(b.end)}, the session ${shown(a.end)}`);
    const c = replay(J({ ...doc, inputs: doc.inputs.map((e) => (e.input.type === 'control' ? { input: e.input } : e)) }));
    ok(!same(a.end, c.end) && (name === 'Restart' ? /ID_ST_NO_PICTURE/.test(c.end.gui) : /PowerError/.test(c.end.error ?? '')), `${name}, the control, the document without the controls' lab times: ${shown(c.end)}`);
  }
  return { checks, bad };
}

export async function leverReplay() {
  const bad = [];
  let checks = 0;
  const { powerPress } = await import('../web/ui.mjs');
  const { MODEL, live, replay } = await lab(), ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const press = [(status) => control('power', powerPress(status)), 800, 'state'];
  const a = live([1000, { type: 'usb', action: 'plug' }, 800, 'state', ...press, ...press, ...press, ...key('info'), 1000]), doc = JSON.parse(a.doc);
  ok(J(a.stops.map((x) => [x.phase, x.off, x.power_lever])) === J([['running', false, null], ['running', true, 'off'], ['running', false, null], ['running', true, 'off']])
    && a.stops.every((x, i) => i === 0 || x.lab_ns > a.stops[i - 1].lab_ns), `the page's lever off, on, off in one session: ${J(a.stops.map((x) => [x.phase, x.off, x.power_lever, x.lab_ns]))}`);
  const b = replay(a.doc), at = (l) => J(l.filter((e) => e.input.type !== 'internal').map((e) => [e.input.id ?? e.input.type, e.lab_ns]));
  ok(same(a.end, b.end) && b.end.off === true && at(b.ran) === at(doc.inputs), `the replay ends as the session did, the lever off, every entry at its lab time: ${shown(b.end)} ${at(b.ran)}, the session ${shown(a.end)} ${at(doc.inputs)}`);
  return { checks, bad };
}

export async function pictureReplay() {
  const bad = [];
  let checks = 0;
  const { MODEL, live, replay } = await lab(), ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const { PlaySession } = await import('../src/lab/play.mjs');
  const scene = (change) => ({ type: 'scene', change });
  const steps = [1000, scene({ liveview: true }), 700, ...SHOT, 2500, ...key('play'), 1500, ...key('info'), 700, ...key('play'), 1500,
    scene({ preset: 'race' }), 1000, ...SHOT, 3000, scene({ preset: 'chart' }), 1500];
  const a = live(steps), b = replay(a.doc);
  ok(a.end.files.length === 2 && a.end.error === null && same(a.end, b.end), `two pictures and the last frame again in the replay: ${shown(b.end)}, the session ${shown(a.end)}`);
  const { scene_render, scene_capture } = PlaySession.prototype;
  PlaySession.prototype.scene_render = function (t, sc, window, into) { return scene_render.call(this, t, sc, window, into, this.scene.frame_no + 1); };
  PlaySession.prototype.scene_capture = function (noise = null, camera = null) { return scene_capture.call(this, noise ?? (this.scene?.frame_no ?? 0) + 1, camera); };
  try {
    const c = live(steps), d = replay(c.doc);
    ok(c.end.files.length === 2 && d.end.files.length === 2 && J(c.end.files) !== J(d.end.files) && c.end.frame !== d.end.frame, `the control, the count of the rendered frames as the seed: ${shown(d.end)}, the session ${shown(c.end)}`);
  } finally { Object.assign(PlaySession.prototype, { scene_render, scene_capture }); }
  return { checks, bad };
}

export async function touchReplay() {
  const bad = [];
  let checks = 0;
  const { MODEL, live, replay } = await lab(), ok = (c, m) => { checks += 1; if (!c) bad.push(`${MODEL}: ${m}`); };
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const [w] = MODEL_INFO.panels.tft, touch = (action, x) => ({ type: 'touch', action, x, y: 300 });
  const a = live([1000, touch('down', w - 1), 80, touch('up', w - 1), 1500, touch('down', w - 20), 200, touch('move', w - 1), 200, touch('up', w - 1), 1000]), doc = JSON.parse(a.doc);
  const gestures = (l) => J(l.filter((e) => e.record?.gestures?.length).map((e) => e.record.gestures.map((g) => [g.name, g.x, g.y])));
  // the page's pixels then: the same places, some past the edge
  const past = { ...doc, inputs: doc.inputs.map((e) => (e.input.x === w - 1 ? { ...e, input: { ...e.input, x: 880 } } : e)) };
  const own = replay(a.doc), b = replay(J(past));
  ok(w < 881 && /"PRESS"/.test(gestures(doc.inputs)) && !own.said.length && gestures(own.ran) === gestures(doc.inputs), `the session's own document: ${gestures(own.ran)}, the session ${gestures(doc.inputs)}; ${J(own.said)}`);
  ok(same(a.end, b.end) && gestures(b.ran) === gestures(doc.inputs) && b.said.length === 1 && b.said[0].includes(`a touch at 880,300, is off the ${w} x `), `with the touches past the edge: ${gestures(b.ran)}; ${J(b.said)}`);
  const at = doc.inputs.at(-1), c = replay(J({ ...doc, inputs: [...doc.inputs, { ...at, idx: 99, input: { type: 'dial', id: 'main', detents: 'x' } }] }));
  ok(c.said.length === 1 && /^--replay: log entry 99 \(dial\), which the session took, is refused here, .*is not an integer/.test(c.said[0]) && gestures(c.ran) === gestures(doc.inputs), `an entry that is refused: ${J(c.said)}`);
  return { checks, bad };
}

const CASES = { control: controlReplay, lever: leverReplay, pictures: pictureReplay, touch: touchReplay };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : (process.env.OM_EMU_MODEL ?? 'E143') === 'E143' ? ['control', 'lever'] : ['pictures'];
  let n = 0;
  for (const name of names) {
    const r = await CASES[name]();
    console.log(`a session's document replayed, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
