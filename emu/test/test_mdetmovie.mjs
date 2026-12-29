// Subject detection with the camera at Movie (docs/hle-gaps/4.6.md 4.6.42; src/lab/mdet.mjs offer_form), on E143,
// E146 and E147 (OM_EMU_MODEL): S-TAKEMDET offers the movie's form, 640 x 360 with the movie flag, S-DML's records are in the
// 480 rows the network sees, and MDET's own code takes their middles back to the letterboxed frame, so that its subject
// lies where the scene has it and the display draws its frame. The rows of TAKE_MOV's own offers are the lab's there
// (watch_movie), which S-TAKEMDET's row says. Back at stills the still form again. The controls: the still form offered
// at Movie (x_mutant movie-still), where MDET drops each offer and the lab says so; TAKE_MOV's rows as it gives them
// (movie-take480), 480 in the engine's images.
//   OM_EMU_MODEL=E147 node emu/test/test_mdetmovie.mjs
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { onPanel, edgeCoverBy } from './test_subject.mjs';

const BIRD = 4, KIND = { E143: 15, E146: 4, E147: 4 };   // MDET's kind of a bird: its number on each body (X)
const OFFERS = 13;                                        // a subject is reported at the 7th run that has it, a weak one at the 11th

// the least share of an edge of the box b (MDET's 640 x 480 frame) that MDET's frame is drawn on, white round the main
// subject and grey round the others, on the panel; each edge where it is drawn best, up to 6 pixels off
// (MDET smooths a box over its runs)
const WHITE = (128 << 16) | (128 << 8) | 254, GREY = (128 << 16) | (128 << 8) | 170;
// (E146 and E147 draw the head's frame, E143 the main subject's: the best of the boxes of subject i and of MDET's list)
const best = (s, m, i) => (m.boxes[i] ? Math.max(...[m.boxes[i], ...Object.values(m.parts[i] ?? {}), ...m.frames_status().boxes].filter((b) => b[2] - b[0] > 20).map((b) => frameDrawn(s, b))) : 0);
// (up to a second of lab time is given for the display to draw it)
export function subjectDrawn(s, m, idle, i = 0) {
  let v = best(s, m, i);
  for (let n = 0; n < 20 && v < 0.7; n++) { idle(50); v = best(s, m, i); }
  return v;
}
export function frameDrawn(s, b) {
  const [w, h, words] = s.frame('boundary', false), wide = s.camapp.mdet.movie;
  // (at Movie the image is as wide as the panel, 900: X)
  const box = wide ? b.map((v, i) => (i % 2 ? 300 + (v - 240) * 900 / 640 : v * 900 / 640)) : onPanel(b.map((v, i) => v / (i % 2 ? 480 : 640)), 'tft');
  return +Math.max(...[WHITE, GREY].map((c) => {
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (words[y * w + x] & 0xFFFFFF) === c;
    const tries = Array.from({ length: 13 }, (_, k) => edgeCoverBy((x, y) => on(x + k - 6, y + k - 6), box, 4, wide ? [0, 0, 900, 600] : [50, 0, 850, 600]));
    return Math.min(...tries[0].map((_, k) => Math.max(...tries.map((t) => t[k]))));
  })).toFixed(2);
}

export async function mdetMovieSession(mutant = null) {
  const bad = [], tag = `subject detection at Movie, ${MODEL}${mutant ? `, the control ${mutant}` : ''}`;
  let checks = 0, pl = null;
  const ok = (c, what) => { checks += 1; if (!c) bad.push(`${tag}: ${what}`); }, J = JSON.stringify;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { standInRows } = await import('../src/lab/playapi.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const DETECT = settingNames(MODEL).id('MODE_SUBJECT_DETECT');
  try {
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, lv_frames: mutant === 'movie-still' ? 'off' : 'auto', card: 'off', nvram: 'off', x_mutant: mutant },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
    pl.open_session();
    const s = pl.session, lab = s.lab, m = s.camapp.mdet;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 10e6)); };
    const until = (f, ms = 8000) => { for (let t = 0; t < ms && !f(); t += 50) idle(50); return !!f(); };
    const go = (inp) => { pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() }); if (pl.phase === 'error') throw pl.error; if (pl.input_error) throw new Error(pl.input_error); };
    const movie = (on) => {
      if (MODEL === 'E147') go({ type: 'switch', id: 'still_movie', value: on ? 1 : 2 });
      else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf(on ? 'MOVIE' : 'P'));
      s.camapp.pump();
    };
    const found = () => { const from = m.offers; while (!m.subjects().length && m.offers - from < OFFERS) idle(20); idle(140); return m.subjects(); };
    // MDET's record against S-DML's own boxes, in the letterboxed frame: the furthest off in x, y (the parts are the
    // eye, on E146 and E147 a second eye, and the head)
    const off = (got) => Math.max(...[[got.body, m.boxes[0]], [got.parts[0], m.parts[0].eye], [got.parts.at(-1), m.parts[0].head]]
      .flatMap(([r, b]) => [r[0] - (b[0] + b[2]) / 2, r[1] - (b[1] + b[3]) / 2].map(Math.abs)));

    go({ type: 'scene', change: { liveview: true, preset: 'grey', subject: { kind: 'bird', depth_m: 2.13, at: [0.4, 0.42] } } });
    idle(700);
    go({ type: 'key', id: 's1', action: 'down' }); idle(200); go({ type: 'key', id: 's1', action: 'up' }); idle(400);
    movie(true);
    idle(1500);
    s.step(`SET:${DETECT}=${BIRD}`);
    ok(until(() => m.offers > 0), `offers at Movie: ${m.offers}, setting 44 = ${s.get(44)}`);
    if (mutant === 'movie-still') {
      let why = '';
      try { idle(1500); } catch (e) { why = String(e.message); }
      ok(m.offers >= 8 && /MDET dropped 8 offers/.test(why) && !m.subjects().length, `the still form: ${m.offers} offers, ${m.subjects().length} subjects: ${why.slice(0, 200)}`);
      return { checks, bad };
    }
    const images = () => lab.sim.m.devices.dml.images.map((x) => Object.fromEntries(x.regs)[0x078]);
    if (mutant) {
      found();
      ok(images().includes(480) && m.rows_changed === 0, `TAKE_MOV's rows as it gives them: ${images()}, ${m.rows_changed} changed`);
      return { checks, bad };
    }
    const [r] = found(), regs = () => lab.sim.m.devices.dml.last().regs;
    ok(m.movie === true && m.rows === 360 && regs()[0x078] === 360, `the movie's form: flag ${m.movie}, ${m.rows} rows, the engine's own ${regs()[0x078]}`);
    ok(r?.sbj_kind === KIND[MODEL] && r.body[5] === 1 && [r.parts[0], r.parts.at(-1)].every((p) => p[5] === 1) && off(r) <= 2,
      `MDET's subject where the scene has it: ${J(r ?? null)}, ${J([m.boxes, m.parts])}, off by ${r ? off(r) : '?'}`);
    ok(images().slice(-6).every((x) => x === 360), `TAKE_MOV's own offers have the movie's rows too: ${images()}`);
    const row = standInRows()['S-TAKEMDET'];
    ok(m.rows_changed > 0 && pl.stand_ins_in_use().includes('S-TAKEMDET') && /changes the rows in their record at the call, 480 to 360/.test(row), `the lab's change of them (${m.rows_changed} offers) is told in S-TAKEMDET's row: ${row.slice(-700)}`);
    const shown = [m.boxes[0], m.parts[0].head], edges = subjectDrawn(s, m, idle), st = m.frames_status();
    ok(st.frames + st.main >= 1 && edges >= 0.7, `the frame is in MDET's table and on the display round the bird: ${J(st)}, its weakest edge ${edges}`);
    s.step(`SET:${DETECT}=0`); idle(700);
    const gone = Math.max(...shown.map((b) => frameDrawn(s, b)));
    ok(gone < 0.2, `detection off, the frame goes: ${gone}`);
    s.step(`SET:${DETECT}=${BIRD}`); found();
    const n = m.offers;
    movie(false);
    ok(until(() => m.movie === false && m.offers > n + 8), `stills again: flag ${m.movie}, ${m.offers - n} offers`);
    const [b] = found();
    ok(m.rows === 480 && b?.sbj_kind === KIND[MODEL] && off(b) <= 2, `the still form, the subject in place: ${m.rows}, ${J(b ?? null)}, off by ${b ? off(b) : '?'}`);
    ok(pl.phase === 'running', `the session runs on: ${pl.phase}`);
  } catch (e) { checks += 1; bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); }
  finally { try { pl?.close_session(); } catch { /* closed */ } }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const mutant of [null, 'movie-still', 'movie-take480']) {
    const r = await mdetMovieSession(mutant);
    console.log(`subject detection at Movie, ${MODEL}${mutant ? ` (${mutant})` : ''}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
