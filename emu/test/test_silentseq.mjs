// Silent Sequential (drive 32) on TAKE_MAIN's still states: one request (TAKE_EXEC 18, High Res Shot off) for the whole
// series, whose frames TAKE_PROXY asks TAKE_MAIN for and names to the application one by one (src/lab/camapp.mjs
// takepic_silent_capture, takepic_burst_picture; src/lab/take.mjs proxy_shot; docs/hle-gaps/4.6.md 4.6.29)
//   CASES, one session each, --case NAME:
//     silent     S2 held 1 s: a file a frame with consecutive numbers, each its own scene, S-SHUTTERSND silent at
//                each; TAKE_PROXY's events name a shot each; TAKE_MAIN back in Idle; then PLAY opens on the last
//                picture, and the single drive takes one more
//     player     the same in the Player's own 50 ms idle turns: TAKE_MAIN answers command 18 while a picture is recorded
//     procapture Pro Capture (39), chosen with the Drive button (E147, whose button is not wired: the menu opened and closed
//                after the setting): S1 held 2.5 s, past the shots TAKE_PROXY keeps, then S2: S-SHUTTERSND
//                silent at each capture; each picture is of the capture made for its own shot, by TAKE_PROXY's requests to TAKE_MAIN, up to the series' last; with S1
//                still down at its end the application starts the next one (command 18), whose captures have no
//                picture; none before S2; PLAY opens. Then a
//                SH1 burst, whose pictures are all exposed after the last capture of Pro Capture
//     written    Pro Capture's setting written alone: the application asks with command 11, stopped by name, no picture
//     no-shown   (control, E143) S-THRFRAME's answer to ContWait left out: one file, and TAKE_MAIN waits there
//   node emu/test/test_silentseq.mjs [--case NAME]      (OM_EMU_MODEL=E146 or E147: all but no-shown)
// High Res Shot, whose request is TAKE_EXEC 18 too, is still refused by name: test_highres.mjs
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { DRIVE, afterwards, allTaken, consecutive, open, ownFrames, shutterSound } from './test_seqframes.mjs';

const SILENT = 32, PRO_CAPTURE = 39, SH1 = 40, SHOT_EVENT = 0x0408003B, IDLE = 0, CONT_WAIT = 23;
export const CASES = { silent: { drive: SILENT }, player: { drive: SILENT, slice: 50 }, procapture: { drive: PRO_CAPTURE }, written: { drive: PRO_CAPTURE }, 'no-shown': { drive: SILENT, mutant: 'no-thrframe-shown' } };
export const casesOf = (model) => Object.keys(CASES).filter((c) => model === 'E143' || !CASES[c].mutant);

// Pro Capture: the kept shots' own captures
async function proCapture(ok, tag) {
  const x = await open([DRIVE, 0], null, 50), { ca, lab, s, take, sim } = x;
  const press = (k, ms) => { x.key(k, 'down'); x.idle(100); x.key(k, 'up'); x.idle(ms); };
  const choose = (v) => {
    if (MODEL === 'E147') { x.group(DRIVE, v); press('menu', 800); press('menu', 1500); } else {
      press('drive', 300);
      for (let k = 0; k < 20 && lab.get(DRIVE) !== v; k++) { s.dial_input('main', 1); ca.pump(); x.idle(300); }
      press('ok', 1500);
    }
    ok(lab.get(DRIVE) === v, `${tag}: the drive ${v} chosen: ${lab.get(DRIVE)}`);
  };
  choose(PRO_CAPTURE);
  const sound = await shutterSound(x);
  // TAKE_MAIN's requests from TAKE_PROXY, the shot read as each comes: the k-th is the k-th capture's
  const shots = [], push = take.requests.push;
  let shut = false, last = null;                                                    // S2 up; the captures at the next series' start
  take.requests.push = function (...a) { for (const q of a) if (q.dir === 'in' && q.queue === 'TAKE_EXEC' && q.command === 18 && shut) last ??= ca.release; else if (q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && [11, 12].includes(q.command)) shots.push(sim.u32(q.parameter >>> 0) & 0xFFFF); return push.apply(this, a); };
  const n0 = take.requests.length;
  x.key('s1', 'down'); x.idle(2500);
  const before = ca.images.length, kept = ca.release;
  x.key('s2', 'down'); x.idle(400); x.key('s2', 'up'); shut = true;
  // (S1 stays down until the next series has captures of its own)
  for (let k = 0; k < 40 && last === null; k++) x.idle(50);
  x.idle(300); x.key('s1', 'up'); x.idle(2500);
  delete take.requests.push;
  ok(last !== null && ca.release > last, `${tag}: with S1 still down the application starts the next series, whose captures have no picture: the series' last ${last}, captures ${ca.release}`);
  const events = take.requests.slice(n0).filter((q) => q.event === SHOT_EVENT).map((q) => q.parameter), releases = ca.images.map((im) => im.release);
  ok(before === 0 && kept > Math.max(...shots) && releases[0] > 1, `${tag}: no picture before S2, ${kept} captures by then, more than the ${Math.max(...shots)} shots in use, the first dropped: ${releases.join(' ')}`);
  ok(events.length === releases.length && releases.length > 3 && releases.every((r, k) => shots[r - 1] === events[k]) && releases.every((r, k) => k === 0 || r === releases[k - 1] + 1) && releases.at(-1) === last,
    `${tag}: each picture is its shot's capture, up to the series' last, ${last} of ${ca.release}: events ${events.join(' ')}, captures ${releases.join(' ')} of the shots ${shots.join(' ')}`);
  ok(String(sound()) === `0,0,${ca.release},0`, `${tag}: no click at any capture, from S1 on, the shutter mode read at each: ${sound()} (open, close, silent, unread), ${ca.release} captures`);
  allTaken(x, ok, tag, x.files().length);
  ok(x.files().length === releases.length && x.state() === IDLE && ca.takepic_held === null, `${tag}: a file each, TAKE_MAIN in Idle: ${x.files().length}, ${x.state()}`);
  press('play', 1500);
  ok(/^SS_PLAY_/.test(x.gui()), `${tag}: PLAY opens: ${x.gui()}`);
  press('play', 1500);
  choose(SH1);
  const from = ca.release, n = ca.images.length;
  x.shoot(400);
  const burst = ca.images.slice(n).map((im) => im.release);
  ok(burst.length > 2 && burst.every((r, k) => r === from + 1 + k), `${tag}: SH1 after it: each picture exposed anew: ${burst.join(' ')} after ${from}`);
  x.pl.close_session();
}
async function writtenAlone(ok, tag) {
  const x = await open([DRIVE, PRO_CAPTURE]);
  let stop = null;
  try { x.shoot(300); } catch (e) { stop = String(e?.message ?? e); }
  ok(/^S-TAKEPIC: Pro Capture .*TAKE_EXEC 11: the application still runs its base sequence/.test(stop ?? '') && x.ca.images.length === 0, `${tag}: stopped by name, no picture: ${stop?.slice(0, 300)}, ${x.ca.images.length}`);
  try { x.pl.close_session(); } catch { /* stopped */ }
}

export async function silentSession(name) {
  const bad = [], c = CASES[name], tag = `${MODEL} ${name}`;
  let checks = 0, x = null, stop = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    if (c.drive === PRO_CAPTURE) { await (name === 'written' ? writtenAlone : proCapture)(ok, tag); return { checks, bad }; }
    x = await open([DRIVE, c.drive], c.mutant ?? null, c.slice);
    const { take, ca, seen } = x, n0 = take.requests.length;
    const sound = await shutterSound(x);
    ownFrames(x);
    seen.length = 0;
    try { x.shoot(1000); } catch (e) { stop = String(e?.message ?? e); }
    const shots = x.files(), numbers = shots.map((f) => f.number).join(' '), reqs = take.requests.slice(n0);
    ok(stop === null, `${tag}: the session goes on: ${stop?.slice(0, 400)}`);
    if (c.mutant) { ok(shots.length === 1 && x.at_s2_up === CONT_WAIT, `${tag} (control): one file, TAKE_MAIN waiting in ContWait as S2 goes up: ${shots.length}, state ${x.at_s2_up}, then ${x.state()} (${seen.join(' ')})`); return { checks, bad }; }
    ok(shots.length > 2 && consecutive(shots) && shots.length === ca.images.length, `${tag}: more than two files, numbered one after the other: ${numbers}; ${ca.images.length} pictures`);
    ok(String(sound()) === `0,0,${shots.length},0`, `${tag}: no click at any frame, the shutter mode read at each: ${sound()} (open, close, silent, unread), ${shots.length} files`);
    const events = reqs.filter((q) => q.event === SHOT_EVENT).map((q) => q.parameter), exec = reqs.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC').map((q) => q.command);
    ok(events.length === shots.length && events.every((v, k) => k === 0 || v !== events[k - 1]), `${tag}: TAKE_PROXY's event 0x0408003b for each: ${events.join(' ')}`);
    // (the 11 and the 12s are TAKE_PROXY's own, one a frame)
    ok(exec.filter((v) => v === 18).length === 1 && exec.indexOf(18) < exec.indexOf(11) && exec.filter((v) => v === 11).length === 1 && exec.filter((v) => v === 12).length >= shots.length - 1, `${tag}: one command 18 for the series, then a request a frame: ${exec.join(' ')}`);
    ok(new Set(ca.images.map((im) => im.release)).size === shots.length, `${tag}: each picture of its own release: ${ca.images.map((im) => im.release).join(' ')}`);
    ok(x.state() === IDLE && ca.takepic_held === null && ca.takepic_frames.every((f) => f.release === null), `${tag}: TAKE_MAIN back in Idle, no capture without its picture: ${seen.join(' ')}; ${JSON.stringify(ca.takepic_frames)}`);
    allTaken(x, ok, tag, shots.length);
    await afterwards(x, ok, tag, DRIVE);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null;
  if (only && !CASES[only]) { console.error(`test_silentseq.mjs: no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  let failed = 0;
  for (const name of only ? [only] : casesOf(MODEL)) {
    const r = await silentSession(name);
    console.log(`silent Sequential, ${MODEL} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
