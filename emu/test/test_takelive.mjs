// Pro Capture, LIVE TIME and LIVE COMP under control camapp 3 on the bodies before the OM-1 (src/lab/camapp.mjs
// takepic_keep, takepic_deliver, takepic_prepared; src/lab/liveshot.mjs TakeLive; docs/model-survey.md finding 214). The
// firmware-free part is test_takeseries.mjs takeSeriesUnits. One session or more a part, on the body of OM_EMU_MODEL:
//   procapSession  drive 38: S1 alone writes nothing and gives back every shot of TAKE's; S1 then S2 writes the frames kept
//                  from before S2 and those after it, numbered one after the other, with one reply and one take-complete;
//                  S2 again with S1 kept; S2 held long ends at the request's number of frames, or goes on where that is
//                  high; the card taken out with S1 held, on which some applications ask for the next series before
//                  the lab has ended the first; then a single picture and PLAY. Controls: the mutant procap-no-pre has no
//                  frame from before S2, takepic-ready-first stops at the card's removal (E139, E145)
//   touchSession   Pro Capture by the touch shutter, whose series is asked for with S2 given already: a file for each
//                  frame while the finger is down, none from before it. Control: the mutant procap-no-touch has none
//   liveSession    LIVE TIME: S2 up ends nothing, the GUI draws a new running time each half second, a half press counts a
//                  readout, the second S2 ends the exposure, the dark frame follows for as long, then one file whose
//                  ExposureTime is the time it was open; with MODE_NR off no dark frame; at rest after it, but on E130,
//                  whose application opens another exposure where S2 is still down at the end. Control: the mutant
//                  no-liveupdate (no time on the screen)
//   compSession    LIVE COMP: the first press gives no file and the state "ready", the second starts the series, whose
//                  first frame is counted and which stops by name at the merge of the second; on E145 the application
//                  asks for the series by itself. Control: the mutant
//                  take-other-ready (no event for the take-ready's other kinds), with which S2 asks for no picture
//   node emu/test/test_takelive.mjs      (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';
import { FRAME_MS, checker, openRelease } from './test_relseq.mjs';
import { clock, openAt, openComp, reader } from './test_liveshot.mjs';

// a body of each generation, and what it has of the three
export const TAKELIVE_BODIES = { E144: ['procap', 'touch', 'time', 'comp'], E148: ['procap'], E139: ['procap', 'time'], E137: ['procap', 'touch', 'time'], E130: ['time', 'comp'], E145: ['procap', 'comp'], E118: ['time', 'comp'], E122: ['time', 'comp'], E120: ['time', 'comp'] };
const FAMILY = ['E118', 'E120', 'E122'];                                            // (their controller is the word, as test_takeseries.mjs)
const NO_SERIES = ['E118', 'E120'];                                                  // LIVE COMP: the application asks for none (X; why is not read)
const J = JSON.stringify, PROCAP_HIGH = 38, SINGLE = 0, MODE_RECVIEW = 19, MODE_NR = 35, TIME = 32767, CAMAPP3 = { camapp: '3' };
const AHEAD = ['E139', 'E145'];                                                      // a series asked for ahead of the tick at the card's removal
const START_PROMPT = { E145: ['menu'] };                                           // the date and time setting, which S1 does not leave
const SHOOTING_PHASE = 0x50AB57E9, STANDBY = { controller: 101, word: 1 };         // as test_takeseries.mjs
// TAKE's module events by their last byte, in the order they were posted
const EVENTS = { 32: 'ready', 33: 'complete', 34: 'done', 35: 'over', 36: 'start', 37: 'dark', 39: 'time', '3a': 'readout', '3b': 'shot', '3c': 'dark over', '3d': 'count' };

const edge = (x, k, a, ms) => { x.pl.run_input({ type: 'key', id: k, action: a }); x.idle(ms); };
const events = (x, from = 0) => x.cam.log.slice(from).flatMap(([k, d]) => { const m = k === 'takerdy' && /^TAKE's event 0x040800(..)/.exec(d); return m ? [EVENTS[m[1]] ?? m[1]] : []; });
const counts = (x) => [x.cam.takepic_replies, x.cam.takecmpl_events, x.cam.takefree_events, x.cam.procap_frames, x.cam.procap_dropped];
async function ready(x) {
  const { PORTS, FACTS } = await import('../src/fw/ports.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  x.cam.take_log = () => [];                                                       // (the whole session's, for events())
  x.standby = () => x.s.lab.call(PORTS[MODEL][SHOOTING_PHASE], null, null, null, 200000).d0 >>> 0 === STANDBY[FACTS[MODEL].shooting_end || FAMILY.includes(MODEL) ? 'word' : 'controller'];
  x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
  x.s.set(MODE_RECVIEW, 0);
  x.idle(300);
  return x;
}
// one part's sessions: a throw is a failed check of the body's
const session = async (u, what, open, act) => {
  const { MODEL } = await import('../src/fw/model.mjs');
  let x = null;
  try { x = await ready(await open()); await act(x, (cond, said) => u.ok(cond, `${MODEL}, ${what}: ${said}`)); } catch (e) { u.ok(false, `${MODEL}, ${what}: ${String(e.stack).slice(0, 700)}`); }
  x?.close();
};

export async function procapSession() {
  const u = checker(), { MODEL } = await import('../src/fw/model.mjs');
  const { setGroup } = await import('./test_seqframes.mjs'), { driveIds } = await import('../src/lab/drive.mjs');
  const open = async (mutant) => {
    const x = await openRelease(mutant, CAMAPP3);
    for (const k of START_PROMPT[MODEL] ?? []) x.press(k, 700);
    x.drive = (v) => { setGroup(x.s, driveIds(x.s.lab.image).drive, v); x.cam.pump(); x.idle(500); x.press('menu', 1200); x.press('menu', 1500); };   // (the application reads the drive again)
    x.drive(PROCAP_HIGH);
    return x;
  };
  // S1 for s1 ms, then S2 for each of the times with 700 ms between: the files, those begun before the first S2, TAKE's answers
  const shoot = (x, s1, ...s2) => {
    const n = x.cam.images.length, had = counts(x), from = x.cam.log.length;
    edge(x, 's1', 'down', s1);
    const t = x.s.lab.lab_time(), before = x.cam.images.length - n;
    let held = 0;                                                                  // (lab time: E148's histogram runs make a step longer)
    for (const ms of s2) { const d = x.s.lab.lab_time(); edge(x, 's2', 'down', ms); held += (x.s.lab.lab_time() - d) / 1e6; edge(x, 's2', 'up', 700); }
    edge(x, 's1', 'up', 900);
    const l = x.cam.images.slice(n).map((im) => ({ number: im.number, file: im.file, ns: x.cam.views.get(im.release)?.capture.lab_ns })), [replies, complete, frees, frames, dropped] = counts(x).map((v, k) => v - had[k]);
    const r = { n: l.length, before, held: Math.round(held), early: l.filter((f) => f.ns < t).length, replies, complete, frees, frames, dropped, left: x.cam.takepic_shots.size, views: x.cam.views.size, standby: x.standby(), shots: events(x, from).filter((e) => e === 'shot').length };
    r.whole = before === 0 && replies === s2.length + 1 && complete === s2.length + 1 && frees === l.length && r.shots === l.length && r.left === 0 && r.standby && x.cam.takepic_run === null
      && l.every((f, k) => f.file && f.number === l[0].number + k && (k === 0 || f.ns >= l[k - 1].ns));
    return r;
  };
  await session(u, 'Pro Capture', () => open(), (x, ok) => {
    const { ms, keep } = x.cam.release_series();
    const lone = shoot(x, 1200);
    ok(lone.n === 0 && lone.whole && lone.frames > 5 && lone.dropped === lone.frames && lone.views === 0, `S1 alone, a frame each ${ms.toFixed(1)} ms: ${J(lone)}`);
    // (TAKE's allocator has 15 shots, or fewer: no more than those are kept, less the one under way)
    const r = shoot(x, 1500, 200);
    ok(r.whole && r.early >= Math.min(keep, 8) - 2 && r.early <= keep + 1 && r.n > r.early && r.n <= r.early + r.held / ms + 3, `S1 1.5 s, S2 0.2 s, ${keep} to keep: ${J(r)}`);
    const two = shoot(x, 700, 60, 60);
    ok(two.whole && two.n > two.early + 2, `S2 twice with S1 kept: ${J(two)}`);
    const long = shoot(x, 1200, 2500), asked = Number(/held for at most (\d+) frames/.exec(x.cam.log.findLast(([k, d]) => k === 'takerdy' && /held for at most/.test(d))[1])[1]);
    ok(long.whole && (asked < 100 ? long.n === asked : Math.abs(long.n - long.early - 2500 / ms) <= 2), `S2 held 2.5 s, the request's number ${asked}: ${J(long)}`);
    // the card out with S1 held: the abort, and on six of the nine bodies a take-ready and a series after it
    const n0 = x.cam.images.length, card = (action) => { x.pl.run_input({ type: 'card', action }); x.idle(1500); };
    edge(x, 's1', 'down', 1000); card('remove'); edge(x, 's1', 'up', 700);
    ok(x.cam.images.length === n0 && x.standby() && x.cam.takepic_run === null && x.cam.takepic_shots.size === 0, `the card out with S1 held: ${x.cam.images.length - n0} file(s), at rest ${x.standby()}`);
    card('insert');
    const back = shoot(x, 700, 100);
    ok(back.whole && back.n > back.early, `the card in again: ${J(back)}`);
    x.drive(SINGLE);
    const n = x.cam.images.length;
    edge(x, 's1', 'down', 400); edge(x, 's2', 'down', 100); edge(x, 's2', 'up', 60); edge(x, 's1', 'up', 1200);
    ok(x.cam.images.length === n + 1 && x.standby(), `the drive at single again: ${x.cam.images.length - n} file(s)`);
    x.press('play', 1500);
    const used = x.pl.stand_ins_in_use();
    ok(/^SS_PLAY_/.test(x.state()) && used.includes('S-TAKEPIC') && !used.includes('S-RELSEQ') && !x.cam.log.some(([k, d]) => k === 'modpost' && /left in the queue/.test(d)), `PLAY after it: ${x.state()}, ${used.filter((s) => /TAKE|RELSEQ/.test(s)).join(' ')}`);
  });
  await session(u, 'the mutant procap-no-pre', () => open('procap-no-pre'), (x, ok) => { const r = shoot(x, 1500, 200); ok(r.n > 0 && r.early <= 1 && r.left === 0, J(r)); });
  if (AHEAD.includes(MODEL)) await session(u, 'the mutant takepic-ready-first', () => open('takepic-ready-first'), (x, ok) => {
    let why = null;
    edge(x, 's1', 'down', 1000);
    try { x.pl.run_input({ type: 'card', action: 'remove' }); x.idle(1500); } catch (e) { why = e.message; }
    ok(/cmd 18 .*before the last release has ended/.test(why ?? ''), `the card out with S1 held: ${why}`);
  });
  return u;
}

export async function touchSession() {
  const u = checker(), { setGroup } = await import('./test_seqframes.mjs'), { driveIds } = await import('../src/lab/drive.mjs');
  const open = async (mutant) => {
    const x = await openRelease(mutant, { ...CAMAPP3, touch: 'gui' });
    x.press('s1');                                                                 // (the start's date prompt, which a tap would answer)
    setGroup(x.s, driveIds(x.s.lab.image).drive, PROCAP_HIGH); x.cam.pump(); x.idle(500); x.press('menu', 1200); x.press('menu', 1500);
    return x;
  };
  const tap = (x, ms) => {
    const n = x.cam.images.length, from = x.cam.log.length, t = x.s.lab.lab_time(), finger = (action, wait) => { x.pl.run_input({ type: 'touch', action, x: 300, y: 200 }); x.idle(wait); };
    finger('down', ms); finger('up', 1200);
    const l = x.cam.images.slice(n), seen = events(x, from);
    return { n: l.length, early: l.filter((im) => x.cam.views.get(im.release)?.capture.lab_ns < t).length, shots: seen.filter((e) => e === 'shot').length, starts: seen.filter((e) => e === 'start').length, rest: x.standby() && x.cam.takepic_run === null && x.cam.takepic_shots.size === 0 };
  };
  await session(u, 'Pro Capture by touch', () => open(), (x, ok) => {
    const { ms } = x.cam.release_series(), short = tap(x, 60), long = tap(x, 600);
    for (const [r, held] of [[short, 60], [long, 600]]) ok(r.n > 0 && Math.abs(r.n - held / ms) <= 3 && r.early === 0 && r.shots === r.n && r.starts === r.n && r.rest, `a finger down ${held} ms, a frame each ${ms.toFixed(1)} ms: ${J(r)}`);
  });
  await session(u, 'the mutant procap-no-touch', () => open('procap-no-touch'), (x, ok) => { const r = tap(x, 600); ok(r.n === 0 && r.starts > 0, J(r)); });
  return u;
}

export async function liveSession() {
  const u = checker(), { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs'), { readExif } = await import('../refs/exif.mjs');
  const exposure = (x) => {
    const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)), [a, b] = readExif(v.data(v.find(x.cam.images.at(-1).file.path.split('\\').slice(1).join('/')))).exif.get(0x829A);
    return 1000 * a / b;
  };
  const press = (x) => { edge(x, 's1', 'down', 300); const t = x.s.lab.lab_time(); edge(x, 's2', 'down', 100); edge(x, 's2', 'up', 50); edge(x, 's1', 'up', 50); return t; };
  // the log's time of TAKE's event does not matter: its order does
  await session(u, 'LIVE TIME', () => openAt(TIME, undefined, CAMAPP3), async (x, ok) => {
    const text = await reader(x), from = x.cam.log.length, seen = [], t0 = press(x);
    for (let k = 0; k < 3; k++) { x.idle(500); seen.push(clock(text())); }
    ok(x.cam.images.length === 0 && new Set(seen).size === 3 && !seen.includes(null) && /\b0\/24/.test(text()), `open after S2 went up: ${x.cam.images.length} file(s), the times ${J(seen)}`);
    edge(x, 's1', 'down', 100); edge(x, 's1', 'up', 700);
    ok(/\b1\/24/.test(text()), `a half press: ${text()}`);
    const t1 = press(x), open = (t1 - t0) / 1e6;
    x.idle(open - 700);
    ok(x.cam.images.length === 0 && events(x, from).at(-1) === 'dark', `the second press: the dark frame goes on: ${x.cam.images.length} file(s), ${events(x, from).join()}`);
    x.idle(1500);
    const ms = exposure(x), order = events(x, from).filter((e) => e !== 'time' && e !== 'ready').join();
    ok(x.cam.images.length === 1 && Math.abs(ms - open) <= 4 * FRAME_MS && order === 'start,readout,readout,done,dark,dark over,over,complete' && x.standby() && x.cam.takepic_shots.size === 0,
      `${x.cam.images.length} file(s), ExposureTime ${ms} ms, ${open} ms between the presses; ${order}`);
    // noise reduction off: the picture at once
    x.s.set(MODE_NR, 0); x.cam.pump(); x.idle(500);
    const off = x.cam.log.length;
    press(x); x.idle(700); press(x); x.idle(100);
    ok(x.cam.images.length === 2 && !events(x, off).includes('dark'), `MODE_NR off: ${x.cam.images.length - 1} file(s), ${events(x, off).join()}`);
    x.idle(1500);
    // (E130: the ending press found S2 down at the end, and the application asked again; a third press ends that one,
    // with S2 let go before its dark frame is over)
    const again = x.cam.takepic_run?.live?.kind ?? null, rest = x.standby();
    if (MODEL !== 'E130') ok(again === null && rest, `at rest after it: ${rest}, open: ${again}`);
    else {
      x.s.set(MODE_NR, 16); x.cam.pump(); x.idle(500);
      press(x); x.idle(4000);
      ok(again === 'LIVE TIME' && x.cam.images.length === 3 && x.cam.takepic_run === null && x.standby(), `S2 still down at the end: open again: ${again}; the next press: ${x.cam.images.length - 2} file(s), at rest ${x.standby()}`);
    }
    const used = x.pl.stand_ins_in_use();
    ok(used.includes('S-TAKEPIC') && !used.includes('S-RELSEQ'), used.filter((s) => /TAKE|RELSEQ/.test(s)).join(' '));
  });
  await session(u, 'LIVE TIME, the mutant no-liveupdate', () => openAt(TIME, 'no-liveupdate', CAMAPP3), async (x, ok) => {
    const text = await reader(x);
    press(x); x.idle(1500);
    ok(clock(text()) === null && x.cam.takepic_run !== null, text());
  });
  return u;
}

export async function compSession() {
  const u = checker();
  const press = (x) => { edge(x, 's1', 'down', 300); edge(x, 's2', 'down', 100); edge(x, 's2', 'up', 50); edge(x, 's1', 'up', 50); };
  await session(u, 'LIVE COMP', () => openComp(undefined, CAMAPP3), (x, ok) => {
    const from = x.cam.log.length, order = () => events(x, from).filter((e) => e !== 'ready').join(), first = 'start,dark,dark over,over,done,complete';
    const stops = (f) => { try { f(); return null; } catch (e) { return e.message; } };
    // (E145's application asks for the series by itself, right after the preparation)
    // (the preparation is a frame and its dark one; E145's frame time is the exposure plan's: finding 217)
    const frames = (n) => x.idle(Math.max(4000, n * x.cam.take_live.frame_ms + 1500));
    let why = stops(() => { press(x); frames(2); });
    const by_itself = process.env.OM_EMU_MODEL === 'E145', live = x.cam.take_live;
    ok(by_itself ? order().startsWith(`${first},start`) : why === null && order() === first && x.standby(), `the first press: ${why}, ${order()}`);
    ok(x.cam.images.length === 0 && live && x.s.lab.sim.u32(live.f.funcs + 4 * live.f.ready) === 1, `${x.cam.images.length} file(s), ready`);
    if (!by_itself) why = stops(() => { press(x); x.idle(8000); });
    else if (why === null) why = stops(() => frames(3));
    if (NO_SERIES.includes(process.env.OM_EMU_MODEL)) return ok(/S-TAKEPIC: S2: LIVE COMP: the application asked for no series/.test(why ?? '') && order() === first && x.cam.images.length === 0, `S2 after the preparation: ${why}; ${order()}`);
    ok(/^S-TAKEPIC: LIVE COMP: the merge of the series' frames is not modelled: asked after frame 2 of \d+ ms/.test(why ?? '') && /,start,(time,)*readout(,time)*$/.test(order()) && x.cam.images.length === 0, `the series: ${why}; ${order()}`);
  });
  if (process.env.OM_EMU_MODEL === 'E145') return u;                               // (its take-ready there is of kind 0)
  await session(u, 'LIVE COMP, the mutant take-other-ready', () => openComp('take-other-ready', CAMAPP3), (x, ok) => {
    press(x); x.idle(3000);
    ok(!events(x).includes('start') && x.cam.images.length === 0, `${events(x).join()}, ${x.cam.images.length} file(s)`);
  });
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs'), parts = { procap: ['Pro Capture', procapSession], touch: ['by touch', touchSession], time: ['LIVE TIME', liveSession], comp: ['LIVE COMP', compSession] };
  const mine = TAKELIVE_BODIES[MODEL], out = [], bad = [];
  if (!mine) { console.log(`${MODEL}: not a body of this test (${Object.keys(TAKELIVE_BODIES).join(', ')})`); process.exit(1); }
  for (const part of mine) { const u = await parts[part][1](); out.push(`${parts[part][0]} ${u.checks - u.bad.length}/${u.checks}`); bad.push(...u.bad); }
  console.log(`Pro Capture and live exposures under camapp 3, ${MODEL}: ${out.join(', ')}`);
  bad.forEach((b) => console.log('  ', b));
  process.exit(bad.length ? 1 : 0);
}
