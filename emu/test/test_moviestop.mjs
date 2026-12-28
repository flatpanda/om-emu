// The playback after a movie on E133 and E145, and the GUI's touch event (docs/model-survey.md finding 176;
// src/fw/facts.mjs caTouchEvent, src/lab/play.mjs _obs_cafwd):
//   touchEventUnits    (the main blocks unpacked, no session) caTouchEvent on each body: the event whose code the CA
//                      caller sends apart, found once in its table; the caller's opening is in the image once, at the
//                      port's place; another place, a table with no such row and one with two are thrown
//   movieSession       (E133 or E145, bin/test.mjs runs each in a child with OM_EMU_MODEL) REC, REC, PLAY, PLAY: a
//                      movie starts and stops (the application's recording state), PLAY enters playback, at the movie's
//                      view (S-MOVFILE's file, S-MOVPLAY), and leaves it, and MENU opens and closes the menu after. On E133 the mode dial goes to the
//                      movie position first, where REC opens the Movie choice and OK takes it; on E145 S1 leaves the start's screen
//                      first (REC on it closes the dial's guide or does nothing, and is no movie). Control on E133:
//                      with the event 35 answered in the application's place, as S-CAFWD did until 2026-12-23 (mutant
//                      cafwd-35), OK on the Movie choice leaves the black screen, and PLAY and MENU change nothing
//   OM_EMU_MODEL=E133 node emu/test/test_moviestop.mjs [session]   (another model: the units alone; session: no units)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CALLER = 0x51084994;                                  // E143's, as src/lab/play.mjs names it (CA_CALL)
const EVENTS = { E143: 35, E146: 35, E147: 35, E148: 35, E144: 33, E139: 32, E142: 32, E140: 32, E134: 31, E137: 30, E125: 30, E130: 30, E133: 30,
  E145: 38, E129: 36, E132: 37, E118: 28, E122: 28, E120: 28 };
const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', PLAYBACK = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', MENU = 'SS_MENU/ID_ST_MENU';
const CHOICE = 'SS_MENU_LV/ID_ST_MOVIE_SELECT_MODE_START', BLACK = 'SS_COMMON/ID_ST_BLACK_SCREEN', MOVIE_DIAL = 5;
export const MOVIE_BODIES = ['E133', 'E145'];

export async function touchEventUnits() {
  const bad = [];
  let checks = 0, bodies = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { caTouchEvent } = await import('../src/fw/facts.mjs');
  const thrown = (f) => { try { return `returned ${f()}`; } catch (e) { return e.message; } };
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(EMU, '../unpacked', code, `${m.bin}.blk00000000.OE.0100.bin`);
    if (!fs.existsSync(file)) { notRun(`the touch event's rule on ${code}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const img = expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] });
    const at = code === 'E143' ? CALLER : PORTS[code][CALLER], o = at - 0x50000000;
    let got;
    try { got = caTouchEvent(img, at); } catch (e) { got = e.message; }
    ok(got === EVENTS[code], `${code}: the touch event ${got}, want ${EVENTS[code]}`);
    const head = Buffer.from(img.buffer, img.byteOffset, img.byteLength), open = head.subarray(o, o + 10), places = [];
    for (let p = head.indexOf(open); p >= 0; p = head.indexOf(open, p + 1)) if (!/no event table/.test(thrown(() => caTouchEvent(img, 0x50000000 + p)))) places.push(p);
    ok(places.length === 1 && places[0] === o, `${code}: the caller's opening at ${places.map((p) => (0x50000000 + p).toString(16))}, want ${at.toString(16)}`);
    ok(/no event table's lookup/.test(thrown(() => caTouchEvent(img, at + 1))), `${code}: a byte past the caller is thrown`);
    if (code !== 'E133') continue;
    const cut = img.slice(), v = new DataView(cut.buffer), t = v.getUint32(o + 10, true) - m.image_base, rows = cut[o + 28];
    const row = [...Array(rows).keys()].find((k) => v.getUint32(t + 8 * k, true) === got), code2 = v.getUint32(t + 8 * row + 4, true), other = row ? 0 : 1;
    v.setUint32(t + 8 * other + 4, code2, true);
    ok(/: 2 of 40 events/.test(thrown(() => caTouchEvent(cut, at))), `${code}: two rows with the code are thrown: ${thrown(() => caTouchEvent(cut, at))}`);
    v.setUint32(t + 8 * other + 4, 0, true);
    v.setUint32(t + 8 * row + 4, 0, true);
    ok(/: 0 of 40 events/.test(thrown(() => caTouchEvent(cut, at))), `${code}: no row with the code is thrown: ${thrown(() => caTouchEvent(cut, at))}`);
  }
  return { checks, bad, bodies };
}

export async function movieSession(model) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const run = (mutant, f) => {
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { for (const end = lab.lab_time() + ms * 1e6; lab.lab_time() < end;) s.idle_slice(Math.min(end, lab.lab_time() + 50e6)); };
    const key = (k) => { for (const [action, ms] of [['down', 150], ['up', 600]]) { s.key(k, action); s.camapp.pump(); idle(ms); } return s.status().gui_name; };
    const dial = (value) => { pl.run_input({ type: 'switch', id: 'mode_dial', value }); idle(600); };
    idle(1000);
    try { f({ key, dial, idle, recording: () => s.camapp.status().recording_s, shown: () => s.camapp.shown()?.path }); } finally { pl.close_session(); }
  };
  run(undefined, ({ key, dial, idle, recording, shown }) => {
    let g;
    if (model === 'E133') {
      dial(MOVIE_DIAL);
      ok((g = key('rec')) === CHOICE, `REC at the movie position opens ${g}`);
      ok((g = key('ok')) === SHOOTING, `OK on the Movie choice: ${g}`);
    } else ok((g = key('s1')) === SHOOTING, `S1: ${g}`);
    ok(recording() === null, `no movie before REC: ${recording()}`);
    g = key('rec');
    idle(2000);
    ok(g === SHOOTING && recording() > 2, `REC starts the movie: ${g}, ${recording()} s`);
    g = key('rec');
    idle(1500);
    ok(g === SHOOTING && recording() === null, `REC stops it: ${g}, ${recording()}`);
    ok((g = key('play')) === PLAYBACK, `PLAY after the movie: ${g}`);
    ok(/P1010001\.MOV$/.test(shown()), `the movie is shown there: ${shown()}`);
    ok((g = key('play')) === SHOOTING, `PLAY leaves playback: ${g}`);
    ok((g = key('menu')) === MENU, `MENU after it: ${g}`);
    ok((g = key('menu')) === SHOOTING, `MENU closes the menu: ${g}`);
  });
  if (model === 'E133') run('cafwd-35', ({ key, dial }) => {   // the control
    dial(MOVIE_DIAL);
    const g = ['rec', 'ok', 'play', 'menu'].map(key);
    ok(g[0] === CHOICE && g.slice(1).every((x) => x === BLACK), `the event 35 answered with 0: ${g.join(', ')}`);
  });
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const model = process.env.OM_EMU_MODEL, alone = process.argv[2] === 'session';
  if (alone && !MOVIE_BODIES.includes(model)) throw new Error(`session: ${MOVIE_BODIES.join(' or ')}, not ${model}`);
  const u = alone ? null : await touchEventUnits(), s = MOVIE_BODIES.includes(model) ? await movieSession(model) : null, bad = [...(u?.bad ?? []), ...(s?.bad ?? [])];
  console.log([u && `the GUI's touch event: ${u.checks - u.bad.length}/${u.checks} (${u.bodies} bodies)`, s && `${model}'s playback after a movie ${s.checks - s.bad.length}/${s.checks}`].filter(Boolean).join('; '));
  bad.forEach((x) => console.log('  ', x));
  process.exitCode = bad.length ? 1 : 0;
}
