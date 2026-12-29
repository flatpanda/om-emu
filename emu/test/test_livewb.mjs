// The live view's and a movie's white balance in a scene whose light has a colour (src/lab/livewb.mjs, S-WBFRAME, A-WBMOV-1,
// A-LIVEWB-1; docs/hle-gaps/4.3.md 4.3.125), found by the firmware's WB_MOV on CPU 2, on the body of OM_EMU_MODEL (E143,
// E146, E147):
//   live      without a light: no stand-in, no cast. Under 2850 K the live view is yellow at once and loses most of it in 1
//             to 3 s, in steps of the firmware's own size (8 at most) that bring red and blue in together; then it rests.
//             7500 K the other way. In the menu WB_MOV stops, back in the live view it goes on. A picture taken then has
//             nearly the live view's gains. A replay of the log has the same gains at the same lab times
//   modes     the white balance settings: a preset and CWB have the camera's own gains for them and do not move with the
//             light; auto again does
//   sleep     --sleep on, where SC_TTIMER runs WB_MOV's timers: the same second or three, no timer of the lab's, a replay
//             with the same gains; asleep, no frame is asked for, and after a key it goes on
//   movie     in a recording the light changes: the steps are smaller (5), and the file's pictures change with it. TAKE's
//             command 7 (one-touch white balance in a movie) is measured in the movie's through and refused in a still's
//   controls  no-livewb: the live view as before, no cast. no-wbframe: WB_MOV gets no frame, the whole cast stays
// and on E137, E144 and E148, where the lab calls WB_MOV's handlers itself (src/lab/livewbold.mjs S-WBMOVOLD):
//   rule      src/fw/facts-wbmov.mjs wbMover finds the task's functions, on E143, E146 and E147 the ones of the port; none
//             in an image without its start
//   old       the live view as in live, no frame asked for in playback, a still's file in its colour, a preset, the still's
//             and the movie's one-touch slot, a movie's smaller steps; no-livewb
//   oldsleep  E144 and E148 with --sleep on: no frame asked for while the camera sleeps
//   node emu/test/test_livewb.mjs [live|sleep|modes|movie|controls|rule|old|oldsleep]
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { runtime } from '../src/lab/hle.mjs';
import { wbMover } from '../src/fw/facts-wbmov.mjs';
import { OLD_WB } from '../src/lab/livewbold.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { STATE_WRITE } from '../src/lab/mec.mjs';
import { QID } from '../src/lab/take.mjs';
import { OLYQEWR } from '../src/lab/display.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readMov, readAvc } from '../refs/mov.mjs';
import { pack } from '../src/util/bytes.mjs';

const J = JSON.stringify, TUNGSTEN = 2850, SHADE = 7500, STEP_STILL = 8, STEP_MOVIE = 5, REST = 4, OURS = /WBFRAME|WBMOV|LIVEWB/;
// WB_MOV's state, its step (a0 -> {the gain in use, the one it goes to}, d0 or d1 the most it moves), its queue's sends and
// error logs (test_wbmov.mjs)
const STATE = 0xA32EDE8C, STEP = 0x5046C718, QEWR_BODY = 0x5002C151, ERRLOG = 0x50047313, WB_TASK = '0x200f', REFUSED_7 = 0x9D16, LOG_7 = 0x39002A02;
const part = async (f) => { const bad = []; let checks = 0; const ok = (c, what) => { checks++; if (!c) bad.push(what); }; try { await f(ok); } catch (e) { checks++; bad.push(`stopped: ${e.stack.slice(0, 900)}`); } return { checks, bad }; };

export async function start(mutant = null, extra = {}) {
  const { open } = await import('./test_takeproxy.mjs'), x = await open({ ...extra, ...(mutant ? { x_mutant: mutant } : {}) }), { s, ca, lab, idle, pl } = x;
  let seq = 0;
  x.input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); idle(ms); };
  x.scene = (change, ms = 400) => x.input({ type: 'scene', change: { liveview: true, preset: 'grey', ev: 9, noise: 'off', ...change } }, ms);
  x.key = (id, action, ms) => x.input({ type: 'key', id, action }, ms);
  x.press = (id, ms) => { x.key(id, 'down', 100); x.key(id, 'up', ms); };
  // the live view's mean Cb and Cr from 128
  x.cast = () => { let cb = 0, cr = 0, n = 0; for (const r of s.scene_render()[2]) for (let i = 0; i < r.length; i += 4, n++) { cb += r[i + 1]; cr += r[i + 3]; } return [cb / n - 128, cr / n - 128]; };
  x.wb = () => s.scene_light?.live ?? null;
  x.way = (from = 0) => (x.wb()?.runs ?? []).filter((r) => r.at >= from);
  x.half = (a) => { const b = lab.sim.read(A(a), 2); return b[0] | b[1] << 8; };
  x.of = (K) => { const [r, b] = s.scene_light.signal(K); return [128 / r, 128 / b]; };
  x.used = () => pl.stand_ins_in_use().filter((v) => OURS.test(v)).join(' ');
  x.end = () => pl.close_session();
  // core 2's calls of the step, and what WB_MOV answers and logs
  x.moves = []; x.replies = []; x.logs = [];
  const ours = (api) => s.cpu2.current_task(api) === WB_TASK, h = (api, a) => { const b = api.read(a >>> 0, 2); return b[0] | b[1] << 8; };
  s.cpu2.add_stops([
    [runtime(A(STEP)), 'test: the step', (api) => { const a = api.R[4]; x.moves.push([h(api, a), h(api, a + 2), Math.max(api.R[0], api.R[1]) & 0xFFFF]); return 'step'; }],
    [runtime(A(QEWR_BODY)), 'test: core 2\'s queue sends', (api) => { if (ours(api)) { const m = api.u32(api.R[4] >>> 0); x.replies.push([api.R[0] & 0xFFFF, h(api, m), api.u32((m >>> 0) + 4) >>> 0]); } return 'step'; }],
    [runtime(A(ERRLOG)), 'test: core 2\'s error logs', (api) => { if (ours(api)) x.logs.push(api.R[0] >>> 0); return 'step'; }]]);
  idle(500);
  return x;
}
const far = (v) => Math.hypot(...v);
// the firmware's steps from the call `from` on: whether each pair in the picture (the third of an evaluation, 2 at most, is
// kept for another use) moves `most` on the channel with more to go, less on the other, and not at all within REST
const inSteps = (moves, most) => moves.every(([, , n]) => n <= most) && moves.some(([v, to, n]) => n === most && Math.abs(v - to) > REST);

export const lwLive = () => part(async (ok) => {
  const x = await start(), { lab, idle } = x;
  x.scene({});
  const plain = x.cast();
  ok(x.wb() === null && x.used() === '' && far(plain) < 0.5 && x.half(STATE) === 1, `without a light: none of the stand-ins, no cast: ${J([x.used(), plain, x.half(STATE)])}`);
  const t0 = lab.lab_time();
  x.scene({ light: TUNGSTEN }, 0);
  const first = x.cast();
  idle(4000);
  const rest = x.cast(), warm = x.way(t0), n = x.way().length, tungsten = x.of(TUNGSTEN), took = (warm.at(-1).at - t0) / 1e9;
  ok(first[0] < -12 && first[1] > 10 && far(rest) < 0.6 * far(first) && rest[0] < 0 && rest[1] > 0, `under 2850 K: the cast at once, most of it gone later: ${J([first, rest])}`);
  ok(took > 1 && took < 3 && warm.length > 5 && warm.at(-1).r >= 0.98 * tungsten[0] && warm.at(-1).b <= 1.02 * tungsten[1], `in ${took.toFixed(1)} s, not past the light's own gains ${J(tungsten)}: ${J(warm.map((r) => [r.r, r.b]))}`);
  ok(inSteps(x.moves, STEP_STILL) && warm.slice(1).every((r, i) => r.r < warm[i].r && r.b > warm[i].b), `step by step, both together: ${J(x.moves)}`);
  const m = x.moves.slice(-6, -4).map(([v, to]) => [v, to]);                       // (an evaluation's two pairs of the picture, then the slow one)
  ok(J(m.map(([v]) => v)) === J([warm.at(-1).r, warm.at(-1).b]) && m.every(([v, to]) => Math.abs(v - to) <= REST), `it rests within ${REST} of what WB_MOV measured: ${J(m)}, ${J(warm.at(-1))}`);
  idle(2000);
  ok(x.way().length === n, `and stays there: ${x.way().length - n} more`);
  ok(x.used() === 'S-WBFRAME A-WBFRAME-1 A-WBMOV-1 A-LIVEWB-1', `the stand-ins: ${x.used()}`);
  // a picture now
  const k = x.files().length;
  x.release(300);
  const shot = x.s.storage.rec.images.at(-1).wb.gains;
  ok(x.files().length === k + 1 && Math.abs(shot[0] - warm.at(-1).r) <= 8 && Math.abs(shot[3] - warm.at(-1).b) <= 20, `a picture has nearly the live view's gains: ${J([shot.slice(0, 4), warm.at(-1)])}`);
  // the menu
  x.press('menu', 1500);
  const off = [x.half(STATE), x.wb().frames];
  idle(1500);
  ok(off[0] === 0 && x.wb().frames === off[1], `the menu open: WB_MOV stops: ${J([off, x.wb().frames])}`);
  x.press('menu', 1500);
  ok(x.half(STATE) === 1 && x.wb().frames > off[1] && far(x.cast()) < 0.6 * far(first), `closed: it goes on: ${J([x.half(STATE), x.wb().frames, x.cast()])}`);
  const t1 = lab.lab_time();
  x.scene({ light: SHADE }, 0);
  const blue = x.cast();
  idle(5000);
  ok(blue[0] > 5 && blue[1] < -4 && far(x.cast()) < 3 && x.way(t1).at(-1).r > warm[0].r, `7500 K the other way: ${J([blue, x.cast(), x.way(t1).at(-1)])}`);
  x.scene({ light: 'neutral' });
  ok(far(x.cast()) < 0.5, `the light taken away: ${J(x.cast())}`);
  x.press('info', 0);
  const log = structuredClone(x.pl.log), at = lab.lab_time(), was = x.way();
  x.end();
  const y = await start();
  y.pl.run_replay(log);
  if (y.lab.lab_time() < at) y.idle((at - y.lab.lab_time()) / 1e6);
  // (the replay draws the frame after each entry, which this session does not: up to a frame's 40 ms apart, X)
  const again = y.way();
  ok(again.length === was.length && again.every((r, i) => r.r === was[i].r && r.b === was[i].b && Math.abs(r.at - was[i].at) < 40e6), `the log's replay: ${J(again.map((r) => [r.at, r.r]))}, ${J(was.map((r) => [r.at, r.r]))}`);
  y.end();
});

// the sleep's timer: E143's setter 0x5041fd0d (class 1's number 1), as test_sleep.mjs shortens it
const SLEEP_SET = 0x5041FD0D;
export const lwSleep = () => part(async (ok) => {
  const x = await start(null, { sleep: 'on' }), { s, lab, idle } = x, t0 = lab.lab_time();
  x.scene({ light: TUNGSTEN }, 4000);
  const way = x.way(t0), took = (way.at(-1).at - t0) / 1e9, n = x.wb().frames;
  ok(s.sleep.tid !== null && took > 1.5 && took < 3 && way.length > 5 && n >= 7 && n <= 12, `SC_TTIMER's own timers: in ${took.toFixed(2)} s, ${n} frames asked for: ${J(way.map((r) => [r.r, r.b]))}`);
  ok(x.wb().fired === 0 && x.used() === 'S-WBFRAME A-WBFRAME-1 A-LIVEWB-1', `none of them the lab's: ${x.wb().fired}, ${x.used()}`);
  x.press('info', 0);
  const log = structuredClone(x.pl.log), at = lab.lab_time(), was = x.way();
  lab.call(A(SLEEP_SET), { d0: 1, d1: 1000 }, null, null, 2000000);
  idle(4000);
  const asleep = s.sleeping(), n1 = x.wb().frames;
  idle(2000);
  ok(asleep && s.sleeping() && x.wb().frames === n1, `the camera sleeps, no frame asked for: ${J([asleep, s.sleeping(), n1, x.wb().frames])}`);
  x.press('s1', 1500);
  ok(!s.sleeping() && x.half(STATE) === 1 && x.wb().frames > n1, `a key wakes it: it goes on: ${J([s.sleeping(), x.half(STATE), n1, x.wb().frames])}`);
  x.end();
  const y = await start(null, { sleep: 'on' });
  y.pl.run_replay(log);
  if (y.lab.lab_time() < at) y.idle((at - y.lab.lab_time()) / 1e6);
  const again = y.way();
  ok(again.length === was.length && again.every((r, i) => r.r === was[i].r && r.b === was[i].b && Math.abs(r.at - was[i].at) < 1e6), `the log's replay: ${J(again.map((r) => [r.at, r.r]))}, ${J(was.map((r) => [r.at, r.r]))}`);
  y.end();
});

export const lwModes = () => part(async (ok) => {
  const { setRow } = await import('./test_highres.mjs'), { settingNames } = await import('../host/setnames.mjs');
  const x = await start(), { lab, idle } = x, id = settingNames(MODEL).id('MODE_WB');
  const wb = (v) => { setRow(x, id, v); idle(600); }, was = lab.get(id), u32 = (a) => lab.sim.u32(a) >>> 0, D = lab.descriptor(id).address, values = Array.from({ length: (u32(D + 12) & 0xFFFF) / (u32(D + 12) >>> 16) }, (_, j) => u32(u32(D + 8) + 4 * j));
  x.scene({ light: TUNGSTEN }, 4000);
  const auto = x.way().at(-1), seen = {}, now = () => { const r = x.way().at(-1); return [r.r, r.b]; };
  for (const v of values) {
    wb(v);
    const a = now(), mode = x.way().at(-1).mode;
    x.scene({ light: SHADE }, 2500);
    seen[v] = [mode, a, now(), x.cast().map((c) => +c.toFixed(1))];
    x.scene({ light: TUNGSTEN }, 2500);
  }
  const all = Object.values(seen), fixed = all.filter(([m]) => m !== 0 && m !== 4), follows = all.filter(([m]) => m === 0 || m === 4);
  ok(was === 0 && fixed.length >= 9 && [1, 2, 3].every((m) => fixed.some(([k]) => k === m)) && new Set(fixed.map(([, a]) => J(a))).size >= 6, `the settings' own gains, presets, one-touch slots and CWB: ${J(seen)}`);
  ok(fixed.every(([, a, b]) => J(a) === J(b)), `they stay as the light changes: ${J(seen)}`);
  ok(follows.length === 2 && follows.every(([, a, b]) => a[0] < b[0] - 40 && a[1] > b[1] + 40), `auto follows it, with the warm colour kept or not: ${J([auto, follows])}`);
  x.end();
});

// the last movie on the card, its pictures' middle Cb and Cr from 128 every half second
function colours(x, fps) {
  const card = x.s.storage.card, v = openVolume((lba, k) => card.read(lba, k)), named = (dir, re) => v.list(dir).filter((e) => re.test(e.name)).at(-1);
  const file = named(named(named(undefined, /^DCIM$/).cluster, /^100/).cluster, /\.MOV$/);
  if (!file) return null;
  const b = v.data(file), track = readMov(b).tracks.find((t) => t.type === 'vide'), avc = readAvc(b, track), [w, h] = avc.sps.size, out = [];
  for (let i = 0; i < avc.pictures.length; i += Math.round(fps / 2)) out.push(avc.sample(w >> 1, h >> 1, i).slice(1).map((c) => c - 128));
  return out;
}

export const lwMovie = () => part(async (ok) => {
  const x = await start(), { s, lab, ca, idle } = x, names = s.status().mode_dial_positions.map((p) => p.name);
  // TAKE's one-touch request (TAKE_FUNC's command 68, which no session of the lab reaches): WB_MOV's answer is in the log
  const ask = () => {
    const m = lab.alloc(pack('<IIII', 0, 0, 68, 0), 4), d = lab.alloc(pack('<II', m, 16), 4), n = x.replies.length, k = x.logs.length;
    lab.call(OLYQEWR, { d0: QID.TAKE_FUNC, d1: 0xFFFFFFFF, a0: d }, null, null, 2e6);
    s.settle('test: TAKE_FUNC'); idle(300);
    return [x.replies.slice(n).filter(([, , t]) => t !== 0x10 && t !== 0x20).map(([, st]) => st), x.logs.slice(k)];
  };
  x.scene({ light: TUNGSTEN }, 3500);
  const still = x.wb().now, refused = ask();
  ok(J(refused) === J([[REFUSED_7], [LOG_7]]), `one-touch white balance of a movie, asked in the still's live view: ${J(refused)}`);
  if (MODEL === 'E147') x.input({ type: 'switch', id: 'still_movie', value: 1 }, 1500); else x.input({ type: 'switch', id: 'mode_dial', value: names.indexOf('MOVIE') }, 1500);
  idle(3000);
  ok(still.movie === false && x.wb().now.movie === true && x.half(STATE) === 1, `the frame is a movie's now: ${J([still, x.wb().now, x.half(STATE)])}`);
  x.press('rec', 1500);
  const fps = ca.movframes?.fps, t0 = lab.lab_time(), filming = ca.filming();
  const moved = x.moves.length;
  x.scene({ light: SHADE }, 0);
  const blue = x.cast();
  idle(6000);
  const way = x.way(t0), went = x.moves.slice(moved);
  ok(filming && ca.filming() && blue[0] > 5 && far(x.cast()) < 0.5 * far(blue), `in a recording: ${J([filming, blue, x.cast()])}`);
  ok(way.length > 8 && inSteps(went, STEP_MOVIE), `the steps are a movie's: ${J(went)} ${J(way.map((r) => [((r.at - t0) / 1e9).toFixed(2), r.r, r.b]))}`);
  x.press('rec', 2500);
  const c = colours(x, fps);
  ok(c && c[1] && Math.max(...c.map(([cb]) => cb)) > 5 && far(c.at(-1)) < 0.6 * Math.max(...c.map(far)), `the file's pictures: ${J(c)}`);
  const taken = ask();
  ok(J(taken) === J([[0], []]), `asked in the movie's: measured: ${J(taken)}`);
  x.end();
});

export const lwControls = () => part(async (ok) => {
  const x = await start('no-livewb');
  x.scene({ light: TUNGSTEN }, 2000);
  ok(x.wb() === null && x.used() === '' && far(x.cast()) < 0.5, `no-livewb: the live view as if balanced: ${J([x.used(), x.cast()])}`);
  x.end();
  const y = await start('no-wbframe');
  y.scene({ light: TUNGSTEN }, 0);
  const first = y.cast();
  y.idle(4000);
  ok(y.wb().frames === 0 && y.wb().fired > 10 && y.way().length === 1 && J(y.cast()) === J(first) && far(first) > 15 && y.used() === 'A-WBMOV-1 A-LIVEWB-1', `no-wbframe: WB_MOV has no frame, the whole cast stays: ${J([y.wb().frames, y.wb().fired, first, y.cast(), y.used()])}`);
  y.end();
});

export const lwRule = () => part(async (ok) => {
  const { loadImage } = await import('../checks/lib/env.mjs'), img = loadImage(), w = wbMover(img);
  // cancel, idle, running, frame, arm, reply, context, command, state: D, and on E146 and E147 as the port has them too
  const want = Object.fromEntries({
    E143: [0x5046CF17, 0x5046B27B, 0x5046B3B2, 0x5042DE08, 0x5046CEFA, 0x5046CF6E, 0xA32EDDBC, 0xA32EDE88, 0xA32EDE8C],
    E146: [0x5045E7F2, 0x5045CA7E, 0x5045CBB5, 0x50429D90, 0x5045E7D5, 0x5045E849, 0xA32EA20C, 0xA32EA31C, 0xA32EA320],
    E147: [0x5046D058, 0x5046B2D4, 0x5046B40B, 0x50438095, 0x5046D03B, 0x5046D0AF, 0xA32E9238, 0xA32E9348, 0xA32E934C],
    E137: [0x5033363E, 0x503322CA, 0x50332362, 0x502FEB96, 0x50333621, 0x50333695, 0xA265E63C, 0xA265E6FC, 0xA265E700],
    E144: [0x503454C9, 0x50343AC2, 0x50343BE4, 0x5030FBA1, 0x503454AC, 0x50345520, 0xA269EE24, 0xA269EEE4, 0xA269EEE8],
    E148: [0x50349F0A, 0x50348503, 0x50348625, 0x50314118, 0x50349EED, 0x50349F61, 0xA26ED580, 0xA26ED640, 0xA26ED644],
  }[MODEL].map((a, k) => [['cancel', 'idle', 'running', 'frame', 'arm', 'reply', 'context', 'command', 'state'][k], a]));
  ok(!w.skip && Object.entries(want).every(([k, a]) => w[k] === a), `the task's functions: ${J(w)}, ${J(want)}`);
  const slot = { E137: null, E144: 0x50345548, E148: 0x50349F89 }[MODEL];
  ok(slot === undefined || w.slot_kind === slot, `the function that says whose one-touch slot counts: ${w.slot_kind}, ${slot}`);
  const changed = img.slice(), at = w.cancel - 0x50000000;
  for (let p = changed.indexOf(0x01); p >= 0; p = changed.indexOf(0x01, p + 1)) if (changed[p - 1] === 0xA0 && p > w.idle - 0x50000000 && p < w.idle - 0x50000000 + 12) changed[p] = 9;
  ok(at > 0 && wbMover(changed).skip, `control: its first handler with another first command: ${J(wbMover(changed))}`);
});

// a session of E137, E144 or E148 (no still states of TAKE_MAIN's, no second core)
export async function startOld(mutant = null, extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs'), { Player } = await import('../src/lab/player.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs'), { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs'), card = new SdCard();
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...extra, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, x = { pl, s, lab, ca };
  const idle = x.idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  let seq = 0;
  x.input = (inp, ms) => { pl.run_input({ ...inp, t_wall: pl.wall(), seq: ++seq }); ca.pump(); idle(ms); };
  x.scene = (change, ms = 400) => x.input({ type: 'scene', change: { liveview: true, preset: 'grey', ev: 9, noise: 'off', ...change } }, ms);
  x.key = (id, action, ms) => x.input({ type: 'key', id, action }, ms);
  x.press = (id, ms) => { x.key(id, 'down', 100); x.key(id, 'up', ms); };
  x.mean = (rows) => { let cb = 0, cr = 0, n = 0; for (const r of rows) for (let i = 0; i < r.length; i += 4, n++) { cb += r[i + 1]; cr += r[i + 3]; } return [cb / n - 128, cr / n - 128]; };
  x.cast = () => x.mean(s.scene_render()[2]);
  x.wb = () => s.scene_light?.live ?? null;
  x.way = (from = 0) => (x.wb()?.runs ?? []).filter((r) => r.at >= from);
  x.used = () => pl.stand_ins_in_use().filter((v) => OURS.test(v)).join(' ');
  x.state = () => { const b = lab.sim.read(x.wb().at.state, 2); return b[0] | b[1] << 8; };
  x.file = () => {
    const im = ca.images.at(-1), v = openVolume((lba, k) => card.read(lba, k));
    const c = decodeJpeg(v.data(v.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/')))).components.map((p) => p.samples.reduce((a, b) => a + b, 0) / p.samples.length);
    return [c[1] - 128, c[2] - 128];
  };
  x.end = () => pl.close_session();
  idle(500);
  return x;
}
const steps = (way) => way.slice(1).map((r, i) => Math.max(Math.abs(r.r - way[i].r), Math.abs(r.b - way[i].b)));

export const lwOld = () => part(async (ok) => {
  const { setRow } = await import('./test_highres.mjs'), { settingNames } = await import('../host/setnames.mjs');
  const x = await startOld(), { s, ca, lab, idle } = x;
  x.scene({});
  const plain = x.cast();
  ok(x.wb() === null && x.used() === '' && far(plain) < 0.5, `without a light: none of the stand-ins, no cast: ${J([x.used(), plain])}`);
  const t0 = lab.lab_time();
  x.scene({ light: TUNGSTEN }, 0);
  const first = x.cast();
  idle(4000);
  const rest = x.cast(), warm = x.way(t0), [r, b] = s.scene_light.signal(TUNGSTEN).map((v) => 128 / v), took = (warm.at(-1).at - t0) / 1e9;
  ok(first[0] < -12 && first[1] > 10 && far(rest) < 0.6 * far(first) && rest[0] < 0 && rest[1] > 0, `under 2850 K: the cast at once, most of it gone later: ${J([first, rest])}`);
  // (a picture per lab step shows one or two of the task's own steps of 8 at most)
  ok(took > 1 && took < 3 && warm.length > 5 && warm.at(-1).r >= 0.98 * r && warm.at(-1).b <= 1.02 * b && Math.max(...steps(warm)) <= 2 * STEP_STILL, `in ${took.toFixed(1)} s, not past the light's own gains ${J([r, b])}: ${J(warm.map((v) => [v.r, v.b]))}`);
  ok(x.used() === 'S-WBFRAME A-WBFRAME-1 S-WBMOVOLD A-WBMOVOLD-1 A-LIVEWB-1', `the stand-ins: ${x.used()}`);
  const n = ca.images.length;
  x.key('s1', 'down', 600); x.key('s2', 'down', 300); x.key('s2', 'up', 0); x.key('s1', 'up', 4000);
  ok(ca.images.length === n + 1 && far(x.file().map((v, i) => v - rest[i])) < 2, `a picture's file has the live view's colour: ${J([ca.images.length - n, x.file(), rest])}`);
  x.press('menu', 1500);
  const off = [x.state(), x.wb().frames];
  idle(1500);
  ok(off[0] === 0 && x.wb().frames === off[1], `the menu open: WB_MOV stops: ${J([off, x.wb().frames])}`);
  x.press('menu', 1500);
  ok(x.state() === 1 && x.wb().frames > off[1] && far(x.cast()) < 0.6 * far(first), `closed: it goes on: ${J([x.state(), x.wb().frames, x.cast()])}`);
  // playback: the task stops, and the way to a light changed meanwhile begins at the return
  x.press('play', 1500);
  const still = x.way().at(-1), shown = [x.state(), x.wb().frames];
  x.scene({ light: SHADE }, 3000);
  ok(shown[0] === 0 && x.state() === 0 && x.wb().frames === shown[1] && x.way().at(-1).r === still.r, `in playback WB_MOV stops: ${J([shown, x.state(), x.wb().frames, still, x.way().at(-1)])}`);
  x.press('play', 300);
  const back = [x.state(), x.way().at(-1).r];
  idle(4000);
  const [cool] = s.scene_light.signal(SHADE).map((v) => 128 / v), end = x.way().at(-1).r;
  ok(back[0] === 1 && back[1] < still.r + 0.5 * (end - still.r) && end > still.r + 60 && Math.abs(end - cool) < 20, `back in the live view it goes there: ${J([still.r, back, end, cool])}`);
  x.scene({ light: TUNGSTEN }, 4000);
  // the settings' own gains
  const id = settingNames(MODEL).id('MODE_WB'), u32 = (a) => lab.sim.u32(a) >>> 0, D = lab.descriptor(id).address, was = lab.get(id), seen = {};
  for (const v of Array.from({ length: (u32(D + 12) & 0xFFFF) / (u32(D + 12) >>> 16) }, (_, j) => u32(u32(D + 8) + 4 * j))) {
    const now = () => [x.way().at(-1).mode, x.way().at(-1).r, x.way().at(-1).b];
    setRow(x, id, v); idle(600);
    const a = now();
    x.scene({ light: SHADE }, 2500);
    seen[v] = [a, now()];
    x.scene({ light: TUNGSTEN }, 2500);
  }
  const all = Object.values(seen), fixed = all.filter(([[m]]) => m !== 0 && m !== 4), follows = all.filter(([[m]]) => m === 0 || m === 4);
  ok(fixed.length >= 7 && fixed.every(([a, c]) => J(a) === J(c)) && new Set(fixed.map(([a]) => J(a))).size >= 6, `the settings' own gains, whatever the light: ${J(seen)}`);
  ok(follows.length >= 1 && follows.every(([a, c]) => a[1] < c[1] - 40 && a[2] > c[2] + 40), `auto follows it: ${J(follows)}`);
  // the one-touch slots: the still's gains at a still, the movie's at Movie, another red stored in the movie's first slot
  const SLOT_1 = 13, MOVIE_RED = 52370, now = () => [x.way().at(-1).r, x.way().at(-1).b];
  const two = MODEL !== 'E137', asked = [], L = s.scene_light, gains_of = L.gains_of.bind(L), slots = {};
  L.gains_of = (kind, v) => { asked.push(kind); return gains_of(kind, v); };
  if (two) {
    lab.call(STATE_WRITE, { d0: MOVIE_RED, a0: 0, d1: 0, a1: 600 }, null, null, 200000);
    for (const kind of [2, 3]) slots[kind] = gains_of(kind, 0).slice(0, 2);
  }
  setRow(x, id, SLOT_1); idle(600);
  slots.still = [asked.at(-1), now()];
  // a movie
  const names = s.status().mode_dial_positions.map((p) => p.name);
  x.input({ type: 'switch', id: 'mode_dial', value: names.indexOf('MOVIE') }, 3000);
  setRow(x, id, SLOT_1); idle(600);
  slots.movie = [asked.at(-1), now()];
  ok(slots.still[0] === 2 && slots.movie[0] === (two ? 3 : 2) && (!two || (J(slots.still[1]) === J(slots[2]) && J(slots.movie[1]) === J(slots[3]) && J(slots[2]) !== J(slots[3]))), `the one-touch slot is the still's or the movie's: ${J(slots)}`);
  setRow(x, id, was); idle(3000);
  x.press('rec', 1500);
  const filming = ca.filming(), t1 = lab.lab_time(), fps = ca.movframes?.fps ?? 30;
  x.scene({ light: SHADE }, 0);
  const blue = x.cast();
  idle(6000);
  const way = x.way(t1);
  ok(filming && ca.filming() && x.wb().now.movie && blue[0] > 5 && far(x.cast()) < 0.5 * far(blue), `in a recording: ${J([filming, blue, x.cast()])}`);
  ok(way.length > 8 && Math.max(...steps(way)) <= 2 * STEP_MOVIE && steps(way).some((v) => v >= STEP_MOVIE), `the steps are a movie's: ${J(steps(way))}`);
  x.press('rec', 2500);
  const c = colours({ s }, fps);
  ok(c && c[1] && Math.max(...c.map(([cb]) => cb)) > 5 && far(c.at(-1)) < 0.6 * Math.max(...c.map(far)), `the file's pictures: ${J(c)}`);
  x.end();
  const y = await startOld('no-livewb');
  y.scene({ light: TUNGSTEN }, 2000);
  ok(y.wb() === null && y.used() === '' && far(y.cast()) < 0.5, `no-livewb: the live view as if balanced: ${J([y.used(), y.cast()])}`);
  y.end();
});

// E144's and E148's sleep timer, which the application sets once a menu has been open (test_standby.mjs)
const SLEEP_TIMER = 0x03000001;
export const lwOldSleep = () => part(async (ok) => {
  const x = await startOld(null, { sleep: 'on' }), { ca, lab, idle } = x;
  x.scene({ light: TUNGSTEN }, 3000);
  x.press('menu', 1000); x.press('menu', 1000);
  ca.long_timers.set(SLEEP_TIMER, lab.lab_time() + 500e6);
  idle(3000);
  const slept = !!ca.sleeper.asleep, n = x.wb().frames;
  idle(2000);
  ok(slept && ca.sleeper.asleep && x.state() === 0 && x.wb().frames === n, `the camera sleeps, no frame asked for: ${J([slept, x.state(), n, x.wb().frames])}`);
  x.press('s1', 1500);
  ok(!ca.sleeper.asleep && x.state() === 1 && x.wb().frames > n, `a key wakes it: it goes on: ${J([!!ca.sleeper.asleep, x.state(), n, x.wb().frames])}`);
  x.end();
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PARTS = { rule: lwRule, ...(OLD_WB.includes(MODEL) ? { old: lwOld, ...(MODEL === 'E137' ? {} : { oldsleep: lwOldSleep }) } : { live: lwLive, sleep: lwSleep, modes: lwModes, movie: lwMovie, controls: lwControls }) }, asked = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PARTS);
  let failed = 0;
  for (const p of asked) {
    const r = await PARTS[p]();
    console.log(`the live view's white balance on ${MODEL}, ${p}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
