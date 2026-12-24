// Silent Sequential (drive 32) on TAKE_MAIN's still states: one request (TAKE_EXEC 18, High Res Shot off) for the whole
// series, whose frames TAKE_PROXY asks TAKE_MAIN for and names to the application one by one (src/lab/camapp.mjs
// takepic_silent_capture, takepic_burst_picture; src/lab/take.mjs proxy_shot; docs/hle-gaps/4.6.md 4.6.29)
//   CASES, one session each, --case NAME:
//     silent     S2 held 1 s: a file a frame with consecutive numbers, each its own scene; TAKE_PROXY's events name a
//                shot each; TAKE_MAIN back in Idle; then PLAY opens on the last picture, and the single drive
//                takes one more
//     no-shown   (control, E143) S-THRFRAME's answer to ContWait left out: one file
//   node emu/test/test_silentseq.mjs [--case NAME]      (OM_EMU_MODEL=E146 or E147: silent)
// High Res Shot, whose request is TAKE_EXEC 18 too, is still refused by name: test_highres.mjs
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { DRIVE, afterwards, consecutive, open } from './test_seqframes.mjs';

const SILENT = 32, SHOT_EVENT = 0x0408003B, IDLE = 0;
export const CASES = { silent: { drive: SILENT }, 'no-shown': { drive: SILENT, mutant: 'no-thrframe-shown' } };
export const casesOf = (model) => Object.keys(CASES).filter((c) => model === 'E143' || !CASES[c].mutant);

export async function silentSession(name) {
  const bad = [], c = CASES[name], tag = `${MODEL} ${name}`;
  let checks = 0, x = null, stop = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try {
    x = await open([DRIVE, c.drive], c.mutant ?? null);
    const { take, ca, seen } = x, n0 = take.requests.length;
    seen.length = 0;
    try { x.shoot(1000); } catch (e) { stop = String(e?.message ?? e); }
    const shots = x.files(), numbers = shots.map((f) => f.number).join(' '), reqs = take.requests.slice(n0);
    ok(stop === null, `${tag}: the session goes on: ${stop?.slice(0, 400)}`);
    if (c.mutant) { ok(shots.length === 1, `${tag} (control): one file: ${shots.length}, state ${x.state()} (${seen.join(' ')})`); return { checks, bad }; }
    ok(shots.length > 2 && consecutive(shots) && shots.length === ca.images.length, `${tag}: more than two files, numbered one after the other: ${numbers}; ${ca.images.length} pictures`);
    const events = reqs.filter((q) => q.event === SHOT_EVENT).map((q) => q.parameter), exec = reqs.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC').map((q) => q.command);
    ok(events.length === shots.length && events.every((v, k) => k === 0 || v !== events[k - 1]), `${tag}: TAKE_PROXY's event 0x0408003b for each: ${events.join(' ')}`);
    // (the 11 and the 12s are TAKE_PROXY's own, one a frame)
    ok(exec.filter((v) => v === 18).length === 1 && exec.indexOf(18) < exec.indexOf(11) && exec.filter((v) => v === 11).length === 1 && exec.filter((v) => v === 12).length >= shots.length - 1, `${tag}: one command 18 for the series, then a request a frame: ${exec.join(' ')}`);
    ok(new Set(ca.images.map((im) => im.release)).size === shots.length, `${tag}: each picture of its own release: ${ca.images.map((im) => im.release).join(' ')}`);
    ok(x.state() === IDLE && ca.takepic_held === null && ca.takepic_silent.length === 0, `${tag}: TAKE_MAIN back in Idle, nothing left open: ${seen.join(' ')}; ${ca.takepic_silent.length}`);
    afterwards(x, ok, tag, DRIVE);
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
