// S-AESMOOTH (src/lab/camapp.mjs; docs/hle-gaps/4.3.md 4.3.116): the live view's and a movie's exposure on its way to a new
// one, by the firmware's own filter, and the light followed while a movie records, on the body of OM_EMU_MODEL (E143, E146
// or E147; bin/test.mjs runs each in a process of its own)
//   the live view     a scene input 3 EV darker: the plan is the new one at once, and the exposure goes there over the
//                     frames. Each turn's BV is the one worked out here from the firmware's own step table (its place read in
//                     the filter's code; the row, the interpolation and the direction as docs/hle-gaps/4.3.md 4.3.116 has
//                     them), and the picture's brightness rises to its rest within 0.2 to 0.5 s. A capture on the way has the
//                     plan's exposure. At rest 3 s cost the calls and the lab time of the mutant no-aesmooth
//   by hand           at M with an ISO set the exposure does not follow the light, and nothing is on its way
//   a movie           the light goes down 1 EV, by a scene input and with none: the plan and the screen's figures stay, and
//                     the exposure follows at 1/256 EV a frame, again as the table has it, so over 4.3 s at 60 frames a second
//                     (E143, E146) and 8.5 s at 30 (E147); the file's pictures are darker
//                     by 1 EV, then brighter from one to the next until they are the first's again
//   the AEL key       a key given the AEL function (E147's AEL/AFL key has it at movie by default): one press holds the
//                     exposure as the light changes, in the live view (on its way too) and in a movie, the next lets it go
//                     a dial turned in a recording moves the plan, and the exposure goes on to the light's; behind the
//                     recording the plan is the light's
//   the replay        the session's log replayed has the exposure at the same places, for a recording of a scene that moves
//                     too, in slices of 7 ms (the exposure is then looked at in slices without a turn of the filter)
//   controls          no-aesmooth: the exposure is the plan's at once; no-filmae: a movie's exposure does not follow the
//                     light; movfile-oneview: the file has one picture
//   node emu/test/test_aesmooth.mjs [live|movie]
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { readMov, readAvc } from '../refs/mov.mjs';

const J = JSON.stringify, AEL_FUNCTION = 3437, PROPERTY_SET = 0x5004188B, METERING = 0x80A1;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const luma = ([w, h, rows]) => { const row = rows[h >> 1]; let a = 0; for (let i = 0; i < w; i++) a += row[2 * i]; return a / w; };   // (Y0 Cb Y1 Cr)

async function opener(card = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { AE_SMOOTH_E143 } = await import('../src/fw/facts-const.mjs');
  const { API_SET } = await import('../src/lab/menu.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const V = MODEL === 'E143' ? AE_SMOOTH_E143 : FACTS[MODEL].ae_smooth, ids = settingNames(MODEL);
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  return (mutant, disk = card) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
      disk ? { ...env, card: { open: () => disk, save() {} } } : env);
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp, turns = [], call = lab.call.bind(lab);
    let seq = 0, calls = 0;
    lab.call = (f, regs, ...rest) => {
      calls++;
      const r = call(f, regs, ...rest);
      if (f === V.set) turns.push([lab.lab_time(), regs.d0 << 16 >> 16]);
      return r;
    };
    const idle = (ms, each = 50) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + each * 1e6)); };
    const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); idle(ms); };
    const scene = (change, ms = 600) => input({ type: 'scene', change }, ms), press = (id, ms = 300) => { input({ type: 'key', id, action: 'down' }, 100); input({ type: 'key', id, action: 'up' }, ms); };
    const names = s.status().mode_dial_positions.map((p) => p.name);
    const dial = (name) => {
      if (MODEL === 'E147' && name === 'MOVIE') input({ type: 'switch', id: 'still_movie', value: 1 }, 1500);
      else input({ type: 'switch', id: 'mode_dial', value: names.indexOf(name) }, 1500);
    };
    const set = (name, v) => { lab.call(API_SET, { d0: ids.id(name), d1: v }, null, null, 50000000); s.settle('test'); };
    // what the display's lowest tenth shows, the row of the exposure's figures, where the live view is not
    const figures = () => { const [w, h, px] = s.frame('boundary'); return crypto.createHash('sha256').update(Uint32Array.from(px).slice(w * Math.floor(h * 0.93))).digest('hex'); };
    const plan = () => [cam.plan.tv, cam.plan.av, cam.plan.sv].join(), off = () => s.scene.exposure.camera?.ease ?? 0;
    // the filter's BVs from a turn on, and those the firmware's own table gives from the first of them to the BV asked for
    const model = stepsOf(env.rom, lab, V);
    return { pl, s, lab, cam, idle, input, scene, press, dial, set, figures, plan, off, turns, model, MODEL, calls: () => calls };
  };
}

// The firmware's step table, as its interpolation reads it: rows of nine differences and nine steps, the row by the mode
// and the difference (for the settings here: no face, not at M or S): 0 and 4 for a still, 8 and 14 for a movie, the second
// of each more than 819 (3.2 EV) away
function stepsOf(img, lab, V) {
  let o = V.filter - 0x50000000;
  while (!(img[o] === 0xf9 && img[o + 2] === 36 && img[o + 5] === 0xfc && img[o + 6] === 0xd0)) if (++o > V.filter - 0x50000000 + 0x600) throw new Error('no step table in the filter');
  const table = u32(img, o + 7), row = (n, k) => { const b = lab.sim.read(table + 36 * n + 18 * k, 18); return Array.from({ length: 9 }, (_, i) => (b[2 * i] | b[2 * i + 1] << 8) << 16 >> 16); };
  const rows = Object.fromEntries([0, 4, 8, 14].map((n) => [n, [row(n, 0), row(n, 1)]]));
  return (from, to, movie) => {
    const d = Math.abs(to - from), n = movie ? (d > 819 ? 14 : 8) : (d > 819 ? 4 : 0), [x, y] = rows[n];
    const i = d >= x[8] ? 7 : x.findIndex((v, k) => k < 8 && d <= x[k + 1]);
    const step = Math.min(d, y[i] + (y[i + 1] - y[i]) * (d - x[i]) / (x[i + 1] - x[i]));
    return from + Math.sign(to - from) * step;
  };
}
// the first turn that is not the table's, or -1: each BV within one of the one worked out from the BV before
const unlike = (model, from, bvs, to, movie) => bvs.findIndex((v, i) => Math.abs(v - model(i ? bvs[i - 1] : from, to, movie)) > 1);

export async function aeSmoothLive() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const open = await opener();
  const run = (mutant) => {
    const r = open(mutant), { s, cam, lab, turns } = r, out = {};
    r.idle(3000);
    r.scene({ preset: 'grey', ev: 12, liveview: true }, 1000);
    out.bright = luma(s.scene_render());
    const n = turns.length, t0 = lab.lab_time();
    r.scene({ ev: 9 }, 0);
    out.first = [r.off(), r.plan()];
    out.seen = [];
    for (let i = 0; i < 12; i++) { r.idle(67, 67); out.seen.push([(lab.lab_time() - t0) / 1e6, r.off(), luma(s.scene_render())]); if (i === 1) out.shot = s.scene_capture().capture.ev_offset; }
    out.plan = r.plan();
    out.turns = turns.slice(n).map(([, v]) => v);
    out.bv = cam.plan.bv;
    const still = [r.calls(), lab.lab_time()];
    r.idle(3000);
    out.still = [r.calls() - still[0], lab.lab_time() - still[1]];
    out.r = r;
    return out;
  };
  const a = run(), { r } = a, { MODEL, cam, lab } = r;
  ok(a.first[0] < -2.9 && a.first[1] === a.plan, `3 EV down: the plan at once, the picture 3 EV below it: ${J(a.first)}`);
  // (the filter's first turns are those at EV 12 it is brought to rest with)
  const at = a.turns.findLastIndex((v) => v === a.bv + 768), way = a.turns.slice(at + 1), wrong = unlike(r.model, a.bv + 768, way, a.bv, false);
  ok(at >= 0 && way.length >= 5 && wrong < 0, `the turns are the step table's: ${way} from ${a.bv + 768} to ${a.bv}, the first unlike ${wrong}`);
  const lums = a.seen.map(([, , l]) => l), rest = a.seen.findIndex(([, e]) => e === a.seen.at(-1)[1]);
  ok(lums.every((l, i) => i === 0 || l >= lums[i - 1] - 0.5) && lums[0] < a.bright - 10 && Math.abs(lums.at(-1) - a.bright) < 6, `the picture's brightness goes up to where it was: ${a.bright}, then ${lums.map((l) => l.toFixed(1))}`);
  ok(a.seen[rest][0] > 200 && a.seen[rest][0] < 500 && Math.abs(a.seen.at(-1)[1]) <= 17 / 256, `at rest after ${a.seen[rest][0]} ms, ${a.seen.at(-1)[1]} EV off`);
  ok(Math.abs(a.shot) < 0.05, `a capture on the way has the plan's exposure: ${a.shot}`);

  // a key with the AEL function, pressed while the exposure is on its way
  const K = MODEL === 'E147' ? ['ael', 'MODE_CUSTOM_SW_3'] : ['afon', 'MODE_CUSTOM_SW_31'];
  r.set(K[1], AEL_FUNCTION); r.dial('A'); r.dial('P');
  r.scene({ ev: 9 }, 600);
  r.scene({ ev: 12 }, 67);
  r.press(K[0], 0);
  const held = [r.plan(), r.off()], locked = cam.ae_locked();
  r.idle(1000);
  r.scene({ ev: 6 }, 1000);
  ok(locked && held[1] !== 0 && J([r.plan(), r.off()]) === J(held), `AEL holds the plan and the exposure: ${J(held)}, then ${J([r.plan(), r.off()])}, locked ${locked}`);
  r.press(K[0], 1500);
  ok(!cam.ae_locked() && r.plan() !== held[0] && Math.abs(r.off()) <= 17 / 256, `AEL again: both follow: ${r.plan()}, ${r.off()}`);

  // between inputs no plan is made at the phase 7 itself, which the firmware compares as a whole byte (E143 0x505975d8);
  // 23, a movie's with the AE locked, is no such stop (the byte is written here: the lab's own test, not a camera's state)
  const { FACTS } = await import('../src/fw/ports.mjs'), { AE_LOOP_E143 } = await import('../src/fw/facts-const.mjs');
  const { state } = MODEL === 'E143' ? AE_LOOP_E143 : FACTS[MODEL].ae_loop, phase = Uint8Array.from(lab.sim.read(state, 1)), at7 = {}, looped = () => cam.plans_looped;
  for (const v of [7, 23]) {
    const from = looped();
    lab.sim.write(state, Uint8Array.of(v));
    r.s.scene = { ...r.s.scene, ev: r.s.scene.ev + 1 };
    r.idle(400);
    at7[v] = looped() - from;
  }
  lab.sim.write(state, phase);
  ok(at7[7] === 0 && at7[23] === 1, `plans between inputs at the phase 7 and at 23: ${J(at7)}`);

  // M, with the ISO set: a light change moves nothing
  r.dial('M');
  r.set('MODE_ISO', 3);
  r.input({ type: 'key', id: 'info', action: 'down' }, 100); r.input({ type: 'key', id: 'info', action: 'up' }, 1000);
  r.scene({ ev: 9 }, 600);
  const m = r.plan();
  r.scene({ ev: 11 }, 0);
  const byHand = [r.off()];
  r.idle(200); byHand.push(r.off());
  ok(r.plan() === m && byHand.every((e) => Math.abs(e) < 0.01), `at M the exposure stays: ${m}, ${r.plan()}, ${byHand}`);
  ok(r.pl.phase === 'running' && r.pl.stand_ins_in_use().includes('S-AESMOOTH'), `the session runs and names S-AESMOOTH: ${r.pl.phase}`);

  const b = open();
  b.idle(3000); b.scene({ preset: 'grey', ev: 12 }, 1000); b.scene({ ev: 9 }, 100);
  const log = structuredClone(b.pl.log), last = [b.off(), b.lab.lab_time()], was = b.turns.map(([, v]) => v), d = open();
  d.pl.run_replay(log);
  if (d.lab.lab_time() < last[1]) d.idle((last[1] - d.lab.lab_time()) / 1e6);
  ok(last[0] < -0.1 && J([d.off(), d.lab.lab_time()]) === J(last) && J(was) === J(d.turns.map(([, v]) => v)), `the replay is as far on the way: ${J(last)}, ${J([d.off(), d.lab.lab_time()])}, ${was.length} and ${d.turns.length} turns`);
  const c = run('no-aesmooth');
  ok(J(a.still) === J(c.still), `3 s at rest: calls and lab time ${J(a.still)}, without the filter ${J(c.still)}`);
  ok(c.first[0] === 0 && c.seen.every(([, e]) => e === 0) && c.turns.length === 0 && c.first[1] === a.first[1], `no-aesmooth: the plan's exposure at once: ${J(c.first)}, ${c.turns.length} turns`);
  ok(!c.r.pl.stand_ins_in_use().includes('S-AESMOOTH'), 'no-aesmooth: not named');
  return { checks, bad, info: `3 EV at rest after ${a.seen[rest][0].toFixed(0)} ms, ${way.length} turns` };
}

export async function aeSmoothMovie() {
  const bad = [];
  let checks = 0, info = '';
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { formatCard } = await import('../host/card.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const open = await opener();
  const run = async (mutant, input = true) => {
    const { card } = await formatCard(), r = open(mutant, card), { s, cam, lab, turns, MODEL } = r, out = { r };
    r.idle(3000);
    r.scene({ preset: 'grey', ev: 10, liveview: true }, 600);
    r.dial('MOVIE');
    r.press('rec', 2000);      // past the screen's change to a recording's
    out.filming = cam.filming();
    out.before = [r.plan(), r.figures()];
    // the light goes down 1 EV, by the scene input or with none
    const n = turns.length, bv = cam.plan.bv, t0 = lab.lab_time();
    if (input) r.scene({ ev: 9 }, 0); else s.scene = { ...s.scene, ev: 9 };
    out.seen = [];
    for (let i = 0, n = 2 * (256 / cam.movframes.fps + 2.5); i < n; i++) { r.idle(500); out.seen.push([(lab.lab_time() - t0) / 1e9, r.off(), s.scene.ev + r.off()]); }
    out.after = [r.plan(), r.figures()];
    for (let k = 0; k < 12 && out.after[1] !== out.before[1]; k++) { r.idle(100); out.after[1] = r.figures(); }   // (one figure is off for a moment now and then, X)
    out.way = turns.slice(n).map(([, v]) => v);
    const at = out.way.findLastIndex((v) => v === bv);
    out.wrong = unlike(r.model, bv, out.way.slice(at + 1).filter((v, i, all) => i === 0 || v !== all[i - 1]), bv - 256, true);
    out.way = [at, out.way.length - at - 1, out.way.at(-1) - (bv - 256)];
    out.fps = cam.movframes.fps;
    out.change = (t0 - cam.movframes.t0) / 1e9;
    r.press('rec', 2500);
    const v = openVolume((lba, k) => card.read(lba, k)), named = (dir, name) => v.list(dir).find((e) => e.name === name), dcim = named(undefined, 'DCIM'), dir = dcim && v.list(dcim.cluster).find((e) => /^100/.test(e.name));
    const file = dir && v.list(dir.cluster).find((e) => /\.MOV$/.test(e.name));
    out.phase = r.pl.phase;
    if (!file) return out;
    const b = v.data(file), track = readMov(b).tracks.find((t) => t.type === 'vide'), avc = readAvc(b, track), [w, h] = avc.sps.size, every = Math.round(out.fps / 2);
    out.lums = [];
    for (let i = 0; i < avc.pictures.length; i += every) out.lums.push([i / out.fps, avc.sample(w >> 1, h >> 1, i)[0]]);
    return out;
  };
  const a = await run();
  ok(a.filming && a.phase === 'running', `a movie records: ${a.filming}, ${a.phase}`);
  ok(J(a.before) === J(a.after), `the plan and the figures stay: ${J(a.before)}, ${J(a.after)}`);
  const rest = a.seen.findIndex(([, e]) => Math.abs(e - a.seen.at(-1)[1]) < 1e-9);
  // (the exposure less the plan's comes to +1 EV: the light is 1 EV less, the exposure 1 EV more, so the sum is EV 10)
  ok(a.seen.every(([, e], i) => i === 0 || e >= a.seen[i - 1][1]) && Math.abs(a.seen.at(-1)[1] - 1) <= 18 / 256 && a.seen[rest][0] > 230 / a.fps && a.seen[rest][0] < 256 / a.fps + 1.5,
    `the exposure comes 1 EV up: ${a.seen.map(([t, e]) => `${t.toFixed(1)} s ${e.toFixed(2)}`)}, at rest after ${a.seen[rest][0].toFixed(1)} s`);
  ok(a.wrong < 0 && a.way[1] > 230 && Math.abs(a.way[2]) <= 18, `the turns are the step table's, 1/256 EV each at the least: ${a.way}, the first unlike ${a.wrong}`);
  if (!a.lums) ok(false, 'no movie file');
  else {
    const first = a.lums[0][1], behind = a.lums.filter(([t]) => t > a.change + 0.3), low = behind.length ? Math.min(...behind.map(([, y]) => y)) : NaN, dark = behind.findIndex(([, y]) => y === low), up = behind.slice(dark).map(([, y]) => y);
    ok(first - low > 15 && up.every((y, i) => i === 0 || y >= up[i - 1]) && new Set(up).size >= 3 && Math.abs(up.at(-1) - first) <= 5,
      `the file's pictures go dark and come back: ${a.lums.map(([t, y]) => `${t.toFixed(1)} s ${y}`)}, the light down at ${a.change.toFixed(1)} s`);
    info = `1 EV at rest after ${a.seen[rest][0].toFixed(1)} s, the file's pictures ${[...new Set(a.lums.map(([, y]) => y))]}`;
  }

  // the AEL function in a movie
  const { r } = a, K = r.MODEL === 'E147' ? ['ael', null] : ['afon', 'MODE_MOVIE_CUSTOM_SW_31'];
  if (K[1]) { r.set(K[1], AEL_FUNCTION); r.dial('P'); r.dial('MOVIE'); }
  r.scene({ ev: 10 }, 600);
  r.press('rec', 1200);
  r.press(K[0], 300);
  const held = [r.plan(), r.off()], locked = r.cam.ae_locked(), looked = r.cam.lights_filmed;
  r.scene({ ev: 8 }, 1500);
  ok(r.cam.filming() && locked && J([r.plan(), r.off()]) === J(held) && r.cam.lights_filmed === looked, `AEL in a movie holds the exposure: ${J(held)}, ${J([r.plan(), r.off()])}, locked ${locked}`);
  r.press(K[0], 1500);
  const free = r.off();
  ok(!r.cam.ae_locked() && Math.abs(r.cam.smooth.sum - r.cam.smooth.goal) > 1 && r.cam.smooth.bv === (8 - 5) * 256, `AEL again: on the way to the new light: ${free}, ${J(r.cam.smooth)}`);
  // a dial turned while the exposure is on its way: the plan's step moves both, and the light asked for stays
  const sum = () => r.cam.plan.tv + r.cam.plan.av - r.cam.plan.sv, was = [r.plan(), sum(), r.cam.smooth.goal];
  const on = r.cam.smooth.sum;
  r.input({ type: 'dial', id: 'main', detents: 2 }, 0);
  const is = [r.plan(), sum(), r.cam.smooth.goal], step = r.cam.smooth.sum - on;
  ok(Math.abs(step - (is[1] - was[1])) <= 30, `the dial's step moves the exposure at once: ${step}, the plan's ${is[1] - was[1]}`);
  // (a plan the firmware made itself on a setting screen, as plan_follow takes it: the light asked for stays too)
  r.cam.plan_take(r.cam.plan.bv, r.cam.plan_read());
  r.idle(300);
  ok(is[0] !== was[0] && r.cam.smooth.bv === (8 - 5) * 256 && Math.abs((is[2] - is[1]) - (was[2] - was[1])) <= 2 && was[2] - was[1] < -400, `a dial in a recording: ${J(was)}, ${J(is)}, ${J(r.cam.smooth)}`);
  r.press('rec', 1500);
  ok(r.cam.plan.bv === (8 - 5) * 256, `behind the recording the plan is the light's: ${r.cam.plan.bv}`);
  ok(r.pl.phase === 'running' && !r.cam.filming() && r.pl.stand_ins_in_use().includes('A-AESMOOTH-1'), `the session runs on: ${r.pl.phase}`);

  const still = await run(undefined, false);
  ok(still.filming && J(still.before) === J(still.after) && still.wrong < 0 && Math.abs(still.seen.at(-1)[1] - 1) <= 18 / 256, `with no input too: ${J(still.before)}, ${J(still.after)}, ${J(still.seen.at(-1))}, the first unlike ${still.wrong}`);

  // a scene that moves, metered, recorded in slices of 7 ms, and its replay. Each slice with a look at the light and no turn
  // of the filter is one the log names
  const film = (await formatCard()).card, m = open(undefined, film);
  m.idle(3000);
  m.dial('MOVIE');
  m.scene({ preset: 'window', ev: 10, meter: 'frame', liveview: true }, 600);
  m.scene({ layer: { index: 0, speed: 0.1 } }, 100);
  m.press('rec', 1200);
  const quiet = [], end = m.lab.lab_time() + 6e9;
  while (m.lab.lab_time() < end) {
    const n = m.cam.lights_filmed, k = m.turns.length, to = m.lab.lab_time() + 7e6;
    m.s.idle_slice(to);
    if (m.cam.lights_filmed !== n && m.turns.length === k) quiet.push(to);
  }
  m.press('info', 0);
  const named = new Set(m.pl.log.flatMap((e) => e.idle_slices ?? [])), unnamed = quiet.filter((t) => !named.has(t));
  ok(quiet.length > 0 && unnamed.length === 0, `${quiet.length} slices with a look and no turn, ${unnamed.length} of them not in the log`);
  const at = (x) => [x.lab.lab_time(), x.off(), x.cam.lights_filmed, x.turns.length, x.turns.map(([, v]) => v).join()], seen = at(m), log = structuredClone(m.pl.log), p = open(undefined, (await formatCard()).card);
  p.pl.run_replay(log);
  if (p.lab.lab_time() < seen[0]) p.idle((seen[0] - p.lab.lab_time()) / 1e6);
  ok(seen[2] > 10 && J(at(p)) === J(seen), `the replay of a moving scene's recording: ${J(seen.slice(0, 4))}, ${J(at(p).slice(0, 4))}`);
  // the metering mode set anew in that recording: the next input looks at the light by it. The
  // exposure stays until the filter's first turn, which in another mode is there at once
  p.scene({ layer: { index: 0, speed: 0 } }, 600);
  const from = () => p.cam.smooth.sum, esp = [p.cam.smooth.bv, from()];
  p.lab.call(A(PROPERTY_SET), { d0: METERING, d1: 0, a0: 0, a1: 1 }, null, null, 2000000);
  p.s.settle('test');
  p.input({ type: 'key', id: 'info', action: 'down' }, 0);
  const spot = [p.cam.smooth.bv, from()], n0 = p.turns.length;
  p.idle(100);
  ok(p.cam.filming() && Math.abs(spot[0] - esp[0]) > 200 && spot[1] === esp[1] && spot[0] - spot[1] > 200 && p.turns[n0]?.[1] === spot[0] && from() === spot[0], `spot metering set in a recording: ${J(esp)}, ${J(spot)}, ${J(p.cam.smooth)}, ${p.turns.slice(n0).map(([, v]) => v)}`);

  const n = await run('no-filmae', false);
  ok(n.seen.every(([, e]) => Math.abs(e - n.seen[0][1]) < 1e-9) && n.lums && n.lums.at(-1)[1] < n.lums[0][1] - 15, `no-filmae: the exposure stays, the file ends dark: ${J(n.seen.at(-1))}, ${J(n.lums?.at(-1))}`);
  const o = await run('movfile-oneview');
  ok(o.lums && new Set(o.lums.map(([, y]) => y)).size === 1, `movfile-oneview: one picture: ${J(o.lums?.map(([, y]) => y))}`);
  return { checks, bad, info };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs'), PARTS = { live: aeSmoothLive, movie: aeSmoothMovie }, asked = process.argv[2] ? [process.argv[2]] : Object.keys(PARTS);
  let failed = 0;
  for (const p of asked) {
    const r = await PARTS[p]();
    console.log(`the exposure's way to a new one (S-AESMOOTH, ${p}) on ${MODEL}: ${r.checks - r.bad.length}/${r.checks} (${r.info})`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
