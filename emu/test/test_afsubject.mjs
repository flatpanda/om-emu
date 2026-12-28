// S1 on a subject MDET detects (docs/hle-gaps/4.4.md 4.4.24): the main subject LAF's chase cycle finds on the through
// image's frames (--lv-frames auto, take.mjs S-THRSRC) reaches the AF library, whose AF start makes its body or part the
// AF area, draws the green frame there, and S-SCENE's lens focuses at that subject's distance (mdet.mjs aim)
//   CASES, one session each, --case NAME; a wall (the chart, 3 m) with a subject left of the centre, S1 held each time:
//     car      a car 12 m away, MOTOR_SPORTS. No frame runs before detection is on, nor with it on before the scene is in
//              the live view, which is then taken off and put on again on the subject. The AF target in the middle, which
//              the car does not reach (the first control): the area is the target's, the lens on the wall. The target
//              moved left, onto the car: the area is the car's body (kind 7) at its box's middle, the lens at 12 m and the
//              green frame there. Detection off: the frames stop, the same target gives the wall; detection on again,
//              the car again, and a full shot takes its picture; off, and Movie is reached (TAKE's wait for a frame)
//     person   (E146, E147, whose MDET has HUMAN) a person 1.6 m away: the same with the face (kind 9, part 2)
//     unaimed  (control, the mutant subject-noaim) car: the area is the car's, the lens stays on the wall
//     off      (control) car with --lv-frames off: LAF's main subject stays empty and the area is the target's
//     frames   the car in the middle, under the AF target: DISP_FRAME's white frames round the car (the main record) and
//              its helmet (the part record), S1 on the car (on E147 the AF's result came after the key's step here, X:
//              camapp.mjs af_native, test_takepic.mjs); detection off, both go
//   E143's person goes through its face engine (test_face.mjs).
//   node emu/test/test_afsubject.mjs [--case NAME]      (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';

const WALL = 3, SUBJECTS = {
  car: { kind: 1, area: 7, scene: { kind: 'car', depth_m: 12, x_m: -4, y_m: 0 } },
  middle: { kind: 1, area: 7, scene: { kind: 'car', depth_m: 12, x_m: 0, y_m: 0 } },
  person: { kind: 6, area: 9, part: 'face', scene: { kind: 'person', depth_m: 1.6, x_m: -0.4, y_m: -0.76 } },
};
export const CASES = { car: { of: 'car' }, person: { of: 'person' }, unaimed: { of: 'car', mutant: 'subject-noaim' }, off: { of: 'car', off: true }, frames: { of: 'middle' } };
export const casesOf = (model) => Object.keys(CASES).filter((c) => c !== 'person' || model !== 'E143');
const GREEN = 0x152B95;                                      // the AF frame's green (Cr, Cb, Y)
const WHITE = 0x8080FE;                                      // DISP_FRAME's colour 4: the main subject's frame and its part's

export async function afSubjectSession(name) {
  const c = CASES[name], S = SUBJECTS[c.of], tag = `${MODEL} ${name}`, bad = [];
  let checks = 0, pl = null;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { onPanel, edgeCoverBy } = await import('./test_subject.mjs');
  const card = new SdCard(), DETECT = settingNames(MODEL).id('MODE_SUBJECT_DETECT');
  try {
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, lv_frames: c.off ? 'off' : 'auto', x_mutant: c.mutant ?? null },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, { take, mdet } = s.camapp, u32 = (a) => sim.u32(a) >>> 0;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 10e6)); };
    const until = (f, ms = 6000) => { for (let t = 0; t < ms && !f(); t += 50) idle(50); return !!f(); };
    const go = (inp) => { pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() }); if (pl.phase === 'error') throw pl.error; if (pl.input_error) throw new Error(pl.input_error); };
    const key = (id, action, ms) => { go({ type: 'key', id, action }); idle(ms); };
    const press = (id, n = 1) => { while (n--) { key(id, 'down', 150); key(id, 'up', 400); } };
    const detect = (kind) => { s.step(`SET:${DETECT}=${kind}`); idle(300); };
    const tracked = () => until(() => mdet.boxes.length && mdet.laf_status().main_state === 1);
    // the green AF frame's middle and size on the panel, with S1 held (below line 460 the display's own marks are green too)
    const green = () => {
      const [w, , words] = s.frame('boundary', false);
      const b = [Infinity, Infinity, -1, -1];
      words.forEach((v, i) => { if ((v & 0xFFFFFF) !== GREEN) return; const x = i % w, y = (i - x) / w; if (y < 460) b.splice(0, 4, Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)); });
      return b[2] < 0 ? null : { x: Math.round((b[0] + b[2]) / 2), y: Math.round((b[1] + b[3]) / 2), w: b[2] - b[0] + 1 };
    };
    // the least share of an edge of MDET's box b (640 x 480) that has the white frame, on the panel's 4:3 picture
    const white = (b) => {
      const [w, h, words] = s.frame('boundary', false);
      return Math.min(...edgeCoverBy((x, y) => x >= 0 && y >= 0 && x < w && y < h && (words[y * w + x] & 0xFFFFFF) === WHITE, onPanel(b.map((v, i) => v / (i % 2 ? 480 : 640)), 'tft')));
    };
    const half = () => {
      key('s1', 'down', 200);
      const a = take.fcs_area(), r = { kind: sim.read(a, 1)[0], at: [u32(a + 16), u32(a + 20)], lens: s.scene.lens.focus_m, af: s.scene.af, green: green() };
      key('s1', 'up', 700);
      return r;
    };
    const mid = () => { const b = S.part ? mdet.parts[0]?.[S.part] : mdet.boxes[0]; return b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : null; };
    const onSubject = (r) => { const m = mid(); return !!m && r.kind === S.area && Math.abs(r.at[0] - m[0]) <= 2 && Math.abs(r.at[1] - m[1]) <= 2; };
    // the panel has the frame's 640 x 480 places at 1.285 times (X, the AF points' frames), the small frame on a point's cell
    const greenOn = (r) => { const m = mid(); return !!m && !!r.green && Math.abs(r.green.x - (449.5 + 1.285 * (m[0] - 320))) <= 14 && Math.abs(r.green.y - (299.5 + 1.285 * (m[1] - 240))) <= 14; };
    const onTarget = (r) => r.kind === 0 && r.lens === WALL && r.af === 'ok';

    if (name === 'car') {
      idle(500); detect(S.kind); idle(1000);
      ok(mdet.tracking() && take.thr_run.frames === 0, `${tag}: detection on without a scene: MDET runs (${mdet.tracking()}) and no frame does: ${take.thr_run.frames}`);
      detect(0);
    }
    go({ type: 'scene', change: { liveview: true, preset: 'chart', subject: S.scene } });
    idle(1000);
    ok(take.thr_run.frames === 0 && !pl.stand_ins_in_use().includes('S-THRSRC'), `${tag}: without subject detection no frame runs: ${take.thr_run.frames}`);
    detect(S.kind);
    until(() => mdet.boxes.length); idle(1500);
    if (name === 'frames') {
      ok(tracked(), `${tag}: LAF's main subject: ${J(mdet.laf_status())}`);
      const boxes = [mdet.boxes[0], mdet.parts[0].helmet], whites = () => boxes.map((b) => +white(b).toFixed(2)), st = mdet.frames_status(), on = whites();
      ok(st.main === 1 && st.part === 1 && st.frames === 0 && on.every((v) => v >= 0.7), `${tag}: the main frame round the car and the part's round its helmet: ${J(on)}, ${J(boxes)}, ${J(st)}`);
      const r = half();
      ok(onSubject(r) && greenOn(r) && r.lens === S.scene.depth_m, `${tag}: S1 on the car: ${J(r)}`);
      detect(0); idle(700);
      const off = whites();
      ok(off.every((v) => v < 0.2), `${tag} (control): detection off, both frames go: ${J(off)}`);
      return { checks, bad };
    }
    const middle = half();
    ok(onTarget(middle) && Math.abs(middle.green?.x - 449.5) <= 2, `${tag}: the AF target in the middle, the subject beside it: the target's area and the wall: ${J(middle)}`);
    press(MODEL === 'E147' ? 'left' : 'js_left', 4);         // (the first opens the AF target's screen)
    press('s1'); idle(500);                                  // and out of it
    if (c.off) {
      idle(1500);
      const r = half();
      ok(take.thr_run.frames === 0 && r.kind === 0 && mdet.laf_status().main_state === 0, `${tag} (control): LAF has no main subject and the area is the target's: ${J([r, mdet.laf_status()])}`);
    } else {
      ok(tracked(), `${tag}: LAF's main subject: ${J(mdet.laf_status())}`);
      const r = half();
      ok(onSubject(r), `${tag}: the AF library's area is the subject's, at ${J(mid())}: ${J(r)}`);
      ok(greenOn(r), `${tag}: the green frame at the subject ${J(mid())}: ${J(r)}`);
      if (c.mutant) ok(r.lens !== S.scene.depth_m, `${tag} (control): the lens is not on the subject: ${J(r)}`);
      else {
        ok(r.lens === S.scene.depth_m && r.af === 'ok', `${tag}: the lens at the subject's ${S.scene.depth_m} m: ${J(r)}`);
        ok(['S-THRSRC', 'H-EMS1INIT'].every((x) => pl.stand_ins_in_use().includes(x)), `${tag}: the frames' stand-ins are named`);
        detect(0); idle(700);
        const n = take.thr_run.frames; idle(1000);
        const wall = half();
        ok(take.thr_run.frames === n && onTarget(wall), `${tag}: detection off: no more frames (${take.thr_run.frames - n}), the wall again: ${J(wall)}`);
        detect(S.kind); idle(500);
        ok(tracked(), `${tag}: on again, LAF's main subject: ${J(mdet.laf_status())}`);
        const again = half();
        ok(onSubject(again) && again.lens === S.scene.depth_m, `${tag}: the subject again: ${J(again)}`);
        go({ type: 'scene', change: { liveview: false } }); idle(200);
        const dark = take.thr_run.frames; idle(1000);
        ok(take.thr_run.frames === dark, `${tag}: the scene taken off the live view: no more frames (${take.thr_run.frames - dark})`);
        go({ type: 'scene', change: { liveview: true } }); idle(500);
        ok(tracked() && take.thr_run.frames > dark, `${tag}: on it again, LAF's main subject: ${J(mdet.laf_status())}`);
        const back = half();
        ok(onSubject(back) && back.lens === S.scene.depth_m, `${tag}: the subject after that: ${J(back)}`);
        const shots = s.scene.captures.length;
        key('s1', 'down', 300); key('s2', 'down', 200); key('s2', 'up', 100); key('s1', 'up', 100);
        ok(until(() => s.scene.captures.length === shots + 1), `${tag}: a full shot takes its picture: ${s.scene.captures.length - shots}`);
        idle(3000);
        detect(0); idle(700);
        if (MODEL === 'E147') pl.run_input({ type: 'switch', id: 'still_movie', value: 1 });
        else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf('MOVIE'));
        s.camapp.pump();
        const waits = () => take.requests.filter((q) => q.name === 'through frame-path flag').length;
        ok(until(() => s.get(44) === 1) && take.thr_ready_sets === waits(), `${tag}: Movie after the frames stopped, each wait for one answered: ${s.get(44)}, ${take.thr_ready_sets} of ${waits()}`);
      }
    }
    const errors = [...new Set(lab.kernel.errors.map(([e]) => e >>> 0))].filter((e) => [0x250029, 0x250031].includes(e >>> 8) || e === 0x420000FE);
    ok(errors.length === 0, `${tag}: no log of the sequencer, TAKE_MOV or the watchdog: ${errors.map((e) => e.toString(16))}`);
    ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); checks++; }
  finally { try { pl?.close_session(); } catch { /* closed */ } }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null;
  if (only && !CASES[only]) { console.error(`test_afsubject.mjs: no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  let failed = 0;
  for (const name of only ? [only] : casesOf(MODEL)) {
    const r = await afSubjectSession(name);
    console.log(`S1 on a detected subject, ${MODEL} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
