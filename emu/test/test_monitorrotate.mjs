// The monitor's switches as inputs (docs/model-survey.md finding 180; src/lab/play.mjs takeover_end, S-TAKEOVEREND;
// src/lab/camapp.mjs S-TRAACK's output device), on the process's model (OM_EMU_MODEL), under control camapp 1:
//   monitorRotateUnits    (no session, every body) the id of the request ChangeOutline sends for its output device
//   monitorRotateSession  rotate, lift and both, there and back, on the shooting screen, in the menu and in playback:
//                         each step ends with the GUI on the screen it was on (with no output on the shooting screen,
//                         as under control camapp 3) and at most two output changes, the
//                         Shooting module's word follows, and turned to the body (rotated and not lifted: the position
//                         with no output) S-PROP reads 0, then 1 again. Controls: no-takeoverend storms at the first
//                         rotate (or at the rotated and closed monitor), no-outputoff at the monitor turned to the body
//   node emu/test/test_monitorrotate.mjs [units|session]
import fs from 'node:fs';

export const REQUEST = { E118: 12963, E120: 12963, E122: 12963, E125: 12963, E129: 12963, E130: 12963, E132: 12963, E133: 12963, E134: 12963,
  E137: 588, E139: 588, E140: 588, E142: 588, E143: 588, E144: 588, E145: 588, E146: 588, E147: 588, E148: 588 };
// the bodies whose monitor turns to the body: rotated and not lifted (closed) getOutputDisplay answers 1, no output
const OFF = new Set(['E118', 'E122', 'E125', 'E134', 'E137', 'E139', 'E143', 'E144', 'E146', 'E147', 'E148']);
// with no output the application leaves the menu and playback for the shooting screen (X: under control camapp 3 too)
const SHOOTING = 0x0108;
// and so it does with the output kept where the rotated monitor is the self portrait's (MONITOR_POSITION 3, X)
const SELF = new Set(['E133', 'E140', 'E142']);
const STORM = /event storm|more than \d+ (releases|play requests)|\bfault\b/;

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function monitorRotateUnits() {
  const t = tester();
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { TAKEOVER_READERS } = await import('../src/lab/menu.mjs');
  const { outputDeviceRequest } = await import('../src/fw/facts.mjs');
  const got = outputDeviceRequest(loadImage(), TAKEOVER_READERS[0]);
  t.ok(got === REQUEST[MODEL], `${MODEL}: the output device's request ${got}, want ${REQUEST[MODEL]}`);
  return t;
}

async function open(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, camapp: '1', ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  // the token's error, or null
  const step = (token) => {
    for (const x of stepInputs(parseToken(token))) {
      const seq = pl.submit(x.type === 'wait' ? { type: 'token', token: `WAIT:${x.ms}` } : x);
      pl.tick();
      const r = pl.pop_result(seq);
      if (r?.error) return r.error;
    }
    return null;
  };
  // until the start's date prompt has given way to the shooting screen (panel 10), 6 s at the most
  for (let i = 0; i < 12 && pl.session.lab.panels.at(-1)?.[1] !== 10; i++) step('wait:500');
  return { pl, step, s: () => pl.session, lab: () => pl.session.lab, close: () => pl.close_session() };
}

export async function monitorRotateSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { BY_ID, MONITOR_NORMAL } = await import('../src/lab/play.mjs');
  const x = await open(null);
  if (x.s().camapp.native_tra) { ok(false, `${MODEL}: the session is under control camapp 3`); return t; }
  const uiin = (id) => (BY_ID.get(id).status === 'wired' ? BY_ID.get(id).uiin[5] : null), rot = uiin('rotate'), lift = uiin('monitor');
  const at = (id, state) => `switch:${id}=${state === 0 ? (id === 'rotate' ? rot : lift) : 1 - (id === 'rotate' ? rot : lift)}`;
  const steps = [
    ...(rot === null ? [] : [['rotated', at('rotate', 0)], ['back', at('rotate', 1)]]),
    ...(lift === null ? [] : [['lift moved', at('monitor', 1 - MONITOR_NORMAL[1])], ['lift back', at('monitor', MONITOR_NORMAL[1])]]),
    ...(rot === null || lift === null ? [] : [['closed', at('monitor', 1)], ['closed, rotated', at('rotate', 0)], ['closed, back', at('rotate', 1)], ['normal', at('monitor', MONITOR_NORMAL[1])]]),
  ];
  const prop = () => x.lab().props.get(x.lab().prop_device);
  const run = (screen, list) => {
    for (const [name, token] of list) {
      const n = x.lab().b2_trace.length, gui = x.lab().state(), err = x.step(token);
      if (err) { ok(false, `${MODEL}, ${screen}, ${name}: ${err.slice(0, 200)}`); return false; }
      const changes = x.lab().b2_trace.slice(n).filter((r) => r[1] === 'ConnectChangePlay').length, word = x.s().monitor_position();
      const turned = /rotated/.test(name), off = turned && (name !== 'rotated' || MONITOR_NORMAL[1] === 1) && OFF.has(MODEL);
      ok(x.lab().state() === (off || (turned && SELF.has(MODEL)) ? SHOOTING : gui) && changes <= 2 && (word !== 0) === turned && (!/closed, rotated|^back$|normal/.test(name) || prop() === (off ? 0 : 1)),
        `${MODEL}, ${screen}, ${name}: GUI ${gui.toString(16)} -> ${x.lab().state().toString(16)}, ${changes} output changes, word ${word}, S-PROP ${prop()}`);
      x.step('wait:300');
    }
    return true;
  };
  let go = run('shooting', steps);
  for (const key of ['menu', 'play']) {
    if (!go) break;
    const e = x.step(key);
    ok(e === null, `${MODEL}: ${key}: ${e}`);
    go = run(key, steps) && (x.lab().state() === SHOOTING || x.step(key) === null);
  }
  if (go) ok(x.step('s1') === null && x.step('s2') === null && x.pl.stand_ins_in_use().includes('S-TAKEOVEREND'), `${MODEL}: S1, S2 after; S-TAKEOVEREND listed`);
  x.close();
  if (rot === null || lift === null) return t;
  // controls (E140's monitor turns to the body at no position: its rotate storms without S-TAKEOVEREND only; E122's,
  // rotated at rest, is off at once, which needs the output's value only)
  let err = null;
  if (MONITOR_NORMAL[1] === 0 || SELF.has(MODEL)) {
    const c = await open('no-takeoverend');
    for (const [, token] of steps) if ((err = c.step(token)) !== null) break;
    ok(STORM.test(err ?? ''), `${MODEL}: control no-takeoverend: ${err?.slice(0, 160) ?? 'no storm'}`);
  }
  if (!OFF.has(MODEL)) return t;
  const d = await open('no-outputoff');
  for (const [, token] of steps) if ((err = d.step(token)) !== null) break;
  ok(STORM.test(err ?? ''), `${MODEL}: control no-outputoff: ${err?.slice(0, 160) ?? 'no storm'}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  let failed = 0;
  for (const [name, fn] of [['units', monitorRotateUnits], ['session', monitorRotateSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    fs.writeSync(1, `the monitor's switches on ${process.env.OM_EMU_MODEL ?? 'E143'}, ${name}: ${r.checks - r.bad.length}/${r.checks}\n${r.bad.map((x) => `   ${x}\n`).join('')}`);
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
