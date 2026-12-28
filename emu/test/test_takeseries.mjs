// S-TAKEPIC's series, by one request a frame and by one for all, AE bracket and BULB on the bodies before the OM-1
// under control camapp 3 (their TAKE_MAIN the lab does not run; src/lab/camapp.mjs takepic_list, takepic_stop,
// takepic_open_run; docs/model-survey.md findings 199, 210, and 216 for the E118 family):
//   takeSeriesUnits   (firmware-free) the requests of a release by lab time alone: the frames at the interval, each
//                  from its own request and with its own reply, the wait for a request that comes late, the stop
//                  between two frames and in one, the untaken requests' status and the one take-complete event after
//                  them, an abort in an exposure, a stop before the first frame, lab slices longer than the interval;
//                  the exposures' events; a series by one request: the shots by TAKE's allocator, an event a frame, the
//                  number of frames, the wait for a free shot, the stop and the abort; each frame's scene is the one at
//                  its own time, not at the lab's slice that finds it due; Pro Capture's, whose frames
//                  before S2 are kept, then named, or given up; LIVE TIME's and LIVE COMP's exposures and their events
//                  (docs/model-survey.md finding 214; their sessions: test_takelive.mjs)
//   takeSeriesSession (firmware, the body of OM_EMU_MODEL) one --camapp 3 session with the live view on. Drive 11: a
//                  short press gives one file, S2 held 1 s a file a frame at the speed setting's rate with consecutive
//                  numbers and one exposure; 0x1a80 for each request not taken, one take-complete a release, every shot
//                  freed, phase 107 under S2 and STANDBY (101) after it; the high-speed drive; the electronic shutter's
//                  drives, one request each, at their own rate and with their frame limiter; two presses of S2 with
//                  S1 kept; E148's frame limiter. The AE bracket of 3 frames, S2 held: three files 0, -1 and +1 EV
//                  apart by their Exif and by the scene's capture, and no fourth; three short presses take the same
//                  three; in the single drive one frame a press (E148's application puts the drive at the sequential
//                  itself). BULB, where the dial has it or, on the E118 family, at M past the slowest time: no
//                  file while S2 is down, then one with the time held (LIVE TIME and LIVE COMP: test_takelive.mjs). A single picture after each, a series with the rec view on, PLAY. Where the settings alone do not make the
//                  application take the bracket (MODE_AUTOBKT stays 0) it is a frame a press in the single drive, and
//                  in a sequential one S2 stops by name, as it does on AP's four bodies with the bracket already in
//                  MODE_AUTOBKT outside AP, where no request comes. AE Bracketing chosen at the dial's AP takes its
//                  three frames in one press, held or short. A High Res Shot stops by name where S2 asks for one
//                  Controls: the mutant takeseries-no-stop (the application's stop not taken) goes on after S2 is up
//                  and leaves phase 107; takeseries-no-untaken (no reply to the requests not taken) leaves shots that
//                  are never freed; no-aebkt takes the bracket's frames at one exposure; takepic-no-exposure (none of
//                  TAKE's events of an exposure) leaves the shots of AP's bracket
//   node emu/test/test_takeseries.mjs [--units]      (the session: OM_EMU_MODEL, one of TAKESERIES_BODIES or FAMILY)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';

export const TAKESERIES_BODIES = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132'];
const FAMILY = ['E118', 'E120', 'E122'];                                            // (a block of their own: test_takeold.mjs)
const J = JSON.stringify, NOT_TAKEN = 0x1A80;
// the phases by the shooting controller, and by the word of the bodies without its new one (fact shooting_end)
const PHASES = { controller: [101, 103, 106, 107, 109, 110, 108], word: [1, 4, 7, 8, 10, 11, 9] };
// the requests of a series listed ahead of the frames: at least and at most
const LISTED = { E129: [8, 12], E132: [8, 12], E145: [31, 32] };
// the date and time setting at the start, which S1 does not leave, and the mode dial's place of AP (test_seq_old.mjs)
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// the bodies whose application leaves MODE_AUTOBKT 0 where the bracket's settings are written, and those with a B at the
// dial (X)
const BY_SETTERS = ['E142', 'E140', 'E145', 'E133', 'E130', 'E129', 'E132'], DIAL_B = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142'];
// the bodies with the sequential drive 1 that is not the electronic shutter's, and the one with a frame limiter: for the
// mechanical and the electronic shutter's low rate and the electronic one's high rate (X)
const HIGH_DRIVE = ['E144', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E133', 'E130', 'E118', 'E120', 'E122'], LIMITER = ['E148'];
const AP = { E130: 2, E133: 7, E140: 2, E142: 8 };
// the bodies whose S2 asks for a High Res Shot in the drive's place for it (X; E144 and E139 wait in phase 104)
const HIGH_RES = ['E134', 'E137', 'E125', 'E118', 'E122'];
// the bodies whose electronic shutter is exposed a third of a step under the mechanical one's picture (X: 1/160 s F7.1 for
// 1/250 s F5, both ISO 200; why is not read)
const ELECTRONIC_STEP = ['E118', 'E120'];
const SHOOTING_PHASE = 0x50AB57E9;                                                 // the shooting phase query (D, X)
const SINGLE = 0, HIGH = 1, SEQUENTIAL = 11, AE_3F_1EV = 6, MODE_SHUTTER = 4, BULB = -32768, MODE_RECVIEW = 19;
const B_CODE = 62;                                       // the dial's B on E134, E137 and E142, whose string tables do not name it (X)

const tester = () => { const t = { bad: [], checks: 0 }; t.ok = (cond, what) => { t.checks++; if (!cond) t.bad.push(what); }; return t; };

export async function takeSeriesUnits() {
  const t = tester(), { ok } = t;
  const { CamApp } = await import('../src/lab/camapp.mjs'), { TakeLive } = await import('../src/lab/liveshot.mjs');
  const Q = 94, TO = 6;
  // a release whose capture takes exp ms; events: [ms, function]; what was taken, replied and posted, by lab ms
  // burst: a series by one request, of so many frames; shots: the ids TAKE's allocator gives, 255 none
  // scenes: with the release's own expose_release, the lab ms each frame's scene is asked for
  // keep: Pro Capture's frames kept before S2; live: a TakeLive's kind, with prepares and nr (MODE_NR)
  const run = ({ scenes = null, ms = 100, more = true, exp = 4, bulb = null, step = 10, end = 1200, burst = null, shots = [1, 2, 3, 4, 5, 6, 7, 8], keep, live, prepares = false, nr = 16, mutant }, events) => {
    const now = { v: 0 }, out = [], c = Object.create(CamApp.prototype), left = [...shots];
    const at = () => Math.round(now.v / 1e6);
    Object.assign(c, { log: [], acks: [], takepic_merge: new Map(), takepic_shots: new Set(), takepic_releases: new Map(), takepic_replies: 0, takepic_nexts: 0,
      takepic_due: null, takepic_steps: null, takepic_held: null, takepic_series: [], release: 0, procap_frames: 0, procap_dropped: 0, native_tra: null, views: new Map(), shutter_sound: null, held_ms: null,
      s: { opts: { mutant }, scene: null, mec: null, storage: { rec: { old_shot: { take: { alloc: 'alloc', free: 'free' } } } },
        lab: { lab_time: () => now.v, sim: { u32: (a) => a }, call: (fn, r) => { if (fn === 'free') out.push(['free', at(), r.d0]); return { d0: fn === 'alloc' ? left.shift() : 0 }; } } },
      queue_name: (q) => `queue ${q}`, expose_release() { c.release += 1; },
      record_picture() { const h = c.takepic_picture ?? c.takepic_held; h.used = true; out.push(['picture', at(), h.id, ...(c.held_ms === null ? [] : [c.held_ms])]); }, aebkt_next: () => false,
      pump() { for (const a of c.acks.splice(0)) { if (a.w) out.push(['reply', at(), a.w[3], a.status ?? 0]); if (a.then) out.push(a.then.kind === 'complete' ? ['event', at(), a.then.to] : ['exposure', at(), a.then.msg[1] & 0xFF, a.then.msg[2]]); } } });
    if (scenes) { delete c.expose_release; c.s.scene_capture = (n, camera, ns) => { scenes.push(ns === undefined ? at() : ns / 1e6); return null; }; }
    c.takepic_held = { q: Q, w: [TO, 0, 11, 1], id: 1, used: false };
    c.takepic_run = { list: [], more, ms, due: 0, stop: null, bulb, ended: false, to: TO };
    if (live) {
      c.takepic_run.live = Object.assign(Object.create(TakeLive.prototype), { ca: c, ids: (p) => p, lab: { get: (p) => ({ 33857: nr, 60874: 256 })[p] } }).start(live, prepares);
      if (live === 'LIVE COMP') c.takepic_run.bulb = c.takepic_run.live.ms();
    }
    if (keep !== undefined) Object.assign(c.takepic_run, { keep, kept: [] });
    if (burst !== null) { c.takepic_held = null; Object.assign(c.takepic_run, { burst: { q: Q, w: [TO, 0, 18, 1] }, left: burst }); }
    c.next = (id) => c.takepic_list(Q, [TO, 0, 12, id], `next ${id}`);
    c.stop = (command) => c.takepic_stop(command, `stop ${command}`);
    // (the exposure's length is the harness's own: takepic_start asks the scene for it)
    const start = c.takepic_start;
    c.takepic_start = (why, shot, from = null) => { start.call(c, why, shot, from); if (c.takepic_run.bulb === null) { c.takepic_due = (from ?? now.v) + exp * 1e6; c.takepic_run.due = Math.max((from ?? now.v) + ms * 1e6, c.takepic_due); } };
    const todo = [...events];
    while (todo.length && todo[0][0] < 0) todo.shift()[1](c);
    if (burst === null) c.takepic_start('S2', c.takepic_held);
    for (let v = 0; v <= end; v += step) {
      now.v = v * 1e6;
      while (todo.length && todo[0][0] <= v) todo.shift()[1](c);
      if (c.takepic_due !== null) c.takepic_run?.live?.tick(Math.min(now.v, c.takepic_due - 1));
      if (c.takepic_due !== null && c.takepic_due <= now.v) c.takepic_capture(c.takepic_due);
      c.takepic_run_tick(now.v);
      if (live) c.pump();
    }
    return { out, c, of: (k) => out.filter(([n]) => n === k).map((x) => x.slice(1)) };
  };
  const ask = (...ids) => (c) => ids.forEach((id) => c.next(id));
  const a = run({}, [[0, ask(2, 3, 4, 5)], [250, (c) => c.stop(17)]]);
  ok(J(a.of('picture')) === '[[10,1],[110,2],[210,3]]' && J(a.of('reply')) === J([[10, 1, 0], [110, 2, 0], [210, 3, 0], [250, 4, NOT_TAKEN], [250, 5, NOT_TAKEN]]), `100 ms a frame, stopped at 250 ms: ${J(a.out)}`);
  ok(J(a.of('event')) === J([[250, TO]]) && a.out.at(-1)[0] === 'event' && a.c.takepic_run === null, `one take-complete, after the replies: ${J(a.of('event'))}`);
  const b = run({ exp: 60 }, [[0, ask(2, 3)], [120, (c) => c.stop(7)]]);
  ok(J(b.of('picture')) === '[[60,1],[160,2]]' && J(b.of('reply').at(-1)) === J([160, 3, NOT_TAKEN]) && J(b.of('event')) === J([[160, TO]]), `a stop in a frame: it is taken, the end after it: ${J(b.out)}`);
  const late = run({}, [[300, ask(2)], [500, (c) => c.stop(17)]]);
  ok(J(late.of('picture')) === '[[10,1],[310,2]]' && J(late.of('event')) === J([[500, TO]]), `a request that comes late, then none: the series waits for it, and for the stop: ${J(late.out)}`);
  const slow = run({ step: 250 }, [[0, ask(2, 3, 4, 5, 6)], [600, (c) => c.stop(17)]]);
  ok(slow.of('picture').length === 6, `slices of 250 ms lose no frame of the 6 in 500 ms: ${J(slow.of('picture'))}`);
  const scenes = [];
  run({ step: 250, scenes }, [[0, ask(2, 3, 4, 5, 6)], [600, (c) => c.stop(17)]]);
  ok(J(scenes) === '[0,100,200,300,400,500]', `in slices of 250 ms, each frame's scene is the one at its own time: ${J(scenes)}`);
  const abort = run({ exp: 60 }, [[0, ask(2, 3)], [120, (c) => c.stop(14)]]);
  ok(J(abort.of('picture')) === '[[60,1]]' && J(abort.of('reply')) === J([[60, 1, 0], [160, 2, NOT_TAKEN], [160, 3, NOT_TAKEN]]) && abort.of('event').length === 1, `an abort in a frame: no picture of it: ${J(abort.out)}`);
  const single = run({ more: false }, []);
  const START = 0x36, DONE = 0x34, FIRST = 0x50, OVER = 0x35, SHOT = 0x3b, COUNT = 0x3d, rest = (r) => r.out.filter(([n]) => n !== 'exposure');
  ok(J(rest(single)) === J([['picture', 10, 1], ['reply', 10, 1, 0], ['event', 10, TO]]), `a single picture ends by itself: ${J(single.out)}`);
  const early = run({}, [[-1, (c) => { c.next(2); c.stop(17); }]]);
  ok(J(rest(early)) === J([['picture', 10, 1], ['reply', 10, 1, 0], ['reply', 10, 2, NOT_TAKEN], ['event', 10, TO]]), `a stop ahead of the first frame: it alone: ${J(early.out)}`);
  // the exposures' events: a single picture's three, before its reply; a series' first behind its first frame's
  // done, over at its end alone
  ok(J(single.of('exposure')) === J([[10, START, 0], [10, DONE, 0], [10, OVER, 0]]) && single.out.findIndex(([n]) => n === 'reply') > single.out.findLastIndex(([n]) => n === 'exposure'), `a single picture's events: ${J(single.out)}`);
  ok(J(a.of('exposure').map(([, e]) => e)) === J([START, DONE, FIRST, START, DONE, START, DONE, OVER]) && J(a.of('exposure').at(-1)) === J([250, OVER, 0]), `a series' events: ${J(a.of('exposure'))}`);
  // a series by one request
  const three = run({ burst: 3 }, [[600, (c) => c.stop(17)]]);
  ok(J(three.of('picture')) === '[[10,1],[110,2],[210,3]]' && J(three.of('exposure').filter(([, e]) => e === SHOT || e === COUNT)) === J([[10, SHOT, 1], [110, SHOT, 2], [210, SHOT, 3], [210, COUNT, 0]])
    && J(three.of('reply')) === J([[600, 1, 0]]) && J(three.of('event')) === J([[600, TO]]) && three.c.takepic_run === null, `one request for 3 frames, stopped at 600 ms: ${J(three.out)}`);
  const cut = run({ burst: 9, exp: 60 }, [[120, (c) => c.stop(17)]]);
  ok(J(cut.of('picture')) === '[[60,1],[160,2]]' && J(cut.of('reply')) === J([[160, 1, 0]]) && !cut.of('exposure').some(([, e]) => e === COUNT), `one request for 9, stopped in the second: ${J(cut.out)}`);
  const full = run({ burst: 3, shots: [1, 255, 255, 2, 3] }, [[600, (c) => c.stop(17)]]);
  ok(J(full.of('picture')) === '[[10,1],[120,2],[220,3]]', `no shot free twice: the frame waits: ${J(full.of('picture'))}`);
  const dropped = run({ burst: 9, exp: 60 }, [[120, (c) => c.stop(14)]]);
  ok(J(dropped.of('picture')) === '[[60,1]]' && J(dropped.of('free')) === '[[160,2]]' && J(dropped.of('reply')) === J([[160, 1, NOT_TAKEN]]), `an abort in the second: its shot goes back: ${J(dropped.out)}`);
  const open = (events, limit = 60000) => rest(run({ more: false, bulb: limit, end: 1000 }, events));
  ok(J(open([[700, (c) => c.stop(15)]])[0]) === J(['picture', 700, 1, 700]) && J(open([[700, (c) => c.stop(16)]])[0]) === J(['picture', 700, 1, 700]) && J(open([], 500)[0]) === J(['picture', 500, 1, 500]),
    `BULB: to command 15 or 16, or its limit: ${J([open([[700, (c) => c.stop(15)]])[0], open([], 500)[0]])}`);
  const none = open([[700, (c) => c.stop(14)]]);
  ok(J(none) === J([['reply', 700, 1, NOT_TAKEN], ['event', 700, TO]]), `BULB aborted: no picture: ${J(none)}`);
  // Pro Capture: S1 at 0, a frame each 100 ms, S2 (command 20) and the stop (17), or S1 up (14)
  const S2 = (c) => c.stop(20), shot = (r) => r.of('exposure').filter(([, x]) => x === SHOT || x === COUNT), ids = (r) => r.of('picture').map(([, id]) => id).join();
  const pro = run({ burst: 25, keep: 3 }, [[550, S2], [750, (c) => c.stop(17)]]);
  ok(J(pro.of('picture')) === '[[550,4],[550,5],[550,6],[610,7],[710,8]]' && J(pro.of('free')) === '[[310,1],[410,2],[510,3]]' && J(shot(pro)) === J([[550, SHOT, 4], [550, SHOT, 5], [550, SHOT, 6], [610, SHOT, 7], [710, SHOT, 8]])
    && J(pro.of('reply')) === J([[750, 1, 0]]) && J(pro.of('event')) === J([[750, TO]]), `Pro Capture, 3 kept, S2 at 550 ms: ${J(pro.out.filter(([n]) => n !== 'exposure'))}`);
  ok(pro.of('exposure').filter(([at, x]) => x === DONE && at < 550).length === 6, `each of its frames has its own events before S2 too: ${J(pro.of('exposure'))}`);
  const soon = run({ burst: 25, keep: 3 }, [[-1, S2], [150, (c) => c.stop(17)]]);
  ok(ids(soon) === '1,2' && soon.of('free').length === 0, `S2 before the first frame: ${J(soon.out)}`);
  const lone = run({ burst: 25, keep: 3 }, [[550, (c) => c.stop(14)]]);
  ok(lone.of('picture').length === 0 && lone.of('free').map(([, id]) => id).join() === '1,2,3,4,5,6' && shot(lone).length === 0 && lone.of('reply').length === 1 && lone.of('event').length === 1, `S1 alone: every shot goes back: ${J(lone.out)}`);
  const few = run({ burst: 4, keep: 3 }, [[550, S2], [900, (c) => c.stop(17)]]);
  ok(ids(few) === '4,5,6,7' && J(shot(few).at(-1)) === J([610, COUNT, 0]), `the request's number counts the kept ones: ${J(shot(few))}`);
  const scarce = run({ burst: 25, keep: 3, shots: [1, 2, 255, 1, 255, 2] }, [[350, S2], [360, (c) => c.stop(17)]]);
  ok(ids(scarce) === '1,2' && scarce.of('free').map(([, id]) => id).join() === '1,2', `no shot free: the oldest kept is given up for the next: ${J(scarce.out)}`);
  // a take-ready sent right behind the abort (pump): the aborted series, its frame under way with it, ends before it
  const next = { q: Q, w: [TO, 0, 0, 77], then: { behind: true, to: TO, msg: [0, 0x32, 0], kind: 'ready' } };
  let left = null;
  const ahead = run({ burst: 25, keep: 3, exp: 90, end: 700 }, [[550, (c) => { c.stop(14); c.stop(20); c.takepic_end_first([next]); left = c.takepic_run; c.pump(); }]]);
  ok(left === null && ahead.of('picture').length === 0 && ahead.of('free').map(([, id]) => id).join() === '1,2,6,3,4,5'
    && J(ahead.out.slice(-5)) === J([['exposure', 550, OVER, 0], ['reply', 550, 1, NOT_TAKEN], ['event', 550, TO], ['reply', 550, 77, 0], ['exposure', 550, 0x32, 0]]) && !('behind' in next.then), `a take-ready right behind an abort: ${J(ahead.out)}`);
  const nopre = run({ burst: 25, keep: 3, mutant: 'procap-no-pre' }, [[550, S2], [750, (c) => c.stop(17)]]);
  ok(ids(nopre) === '7,8', `the mutant procap-no-pre: ${ids(nopre)}`);
  // LIVE TIME: opened at 0, two readouts, stopped at 1300 ms; then LIVE COMP's preparation and series, a frame 500 ms
  const TIME = 0x39, READ = 0x3a, DARK = 0x37, LIGHT = 0x3c, LT = { more: false, bulb: 60000, live: 'LIVE TIME', end: 3000 };
  const act = [[600, (c) => c.stop(19)], [700, (c) => c.stop(19)], [1300, (c) => c.stop(15)]], ev = (r) => J(r.of('exposure').map(([at, x]) => [at, x]));
  const time = run(LT, act);
  ok(ev(time) === J([[0, START], [500, TIME], [600, READ], [700, READ], [1000, TIME], [1300, DONE], [1300, DARK], [2600, LIGHT], [2600, OVER]]) && J(time.of('picture')) === '[[2600,1,1300]]' && time.of('event').length === 1, `LIVE TIME, its dark frame as long: ${J(time.out)}`);
  for (const [what, more] of [['MODE_NR off', { nr: 0 }], ['the mutant live-no-dark', { mutant: 'live-no-dark' }]]) {
    const plain = run({ ...LT, ...more }, act);
    ok(J(plain.of('picture')) === '[[1300,1,1300]]' && ev(plain).endsWith(J([[1300, DONE], [1300, OVER]]).slice(1)), `LIVE TIME, ${what}: ${J(plain.out)}`);
  }
  const dead = run({ ...LT, mutant: 'no-liveupdate' }, act);
  ok(!dead.of('exposure').some(([, x]) => x === TIME), `the mutant no-liveupdate: ${ev(dead)}`);
  const LC = { more: false, live: 'LIVE COMP', end: 2000 }, prepared = run({ ...LC, prepares: true }, []);
  ok(ev(prepared) === J([[0, START], [0, DARK], [1000, LIGHT], [1000, OVER], [1000, DONE]]) && prepared.of('picture').length === 0 && prepared.of('reply').length === 1 && prepared.of('event').length === 1, `LIVE COMP's preparation: ${J(prepared.out)}`);
  const refused = (events) => { try { run(LC, events); return 'none'; } catch (err) { return err.message; } };
  ok(/the merge of the series' frames is not modelled: asked after frame 2 of 500 ms$/.test(refused([])) && /the series' end is not modelled: asked after frame 1 of 500 ms$/.test(refused([[700, (c) => c.stop(15)]])), `LIVE COMP's series stops by name: ${refused([])} | ${refused([[700, (c) => c.stop(15)]])}`);
  let e = null;
  try { run({ more: false }, [[0, ask(2)]]); } catch (err) { e = err.message; }
  ok(/^S-TAKEPIC: 1 requests for a next frame/.test(e ?? ''), `a next frame asked for behind a single picture stops by name: ${e}`);
  return t;
}

export async function takeSeriesSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (![...TAKESERIES_BODIES, ...FAMILY].includes(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...TAKESERIES_BODIES, ...FAMILY].join(', ')})`); return t; }
  const { speedsNamed } = await import('./test_seq_old.mjs');
  const { openRelease } = await import('./test_relseq.mjs'), { setGroup } = await import('./test_seqframes.mjs');
  const { driveIds, CONTINUE_LOW, CONTINUE_HIGH } = await import('../src/lab/drive.mjs'), { PORTS, FACTS } = await import('../src/fw/ports.mjs');
  const { openVolume } = await import('../refs/volume.mjs'), { readExif } = await import('../refs/exif.mjs');
  const [STANDBY, S1_READY, S2_WAIT, S2_SERIES, S2_DONE, RELEASED, S2_BURST] = PHASES[FACTS[MODEL].shooting_end || FAMILY.includes(MODEL) ? 'word' : 'controller'];
  const open = async (mutant) => {
    const x = await openRelease(mutant, { camapp: '3' });
    x.ids = driveIds(x.s.lab.image);
    for (const k of START_PROMPT[MODEL] ?? []) x.press(k, 700);
    x.pl.run_input({ type: 'scene', change: { liveview: true } });
    x.cam.take_log = () => [];                                                     // (the whole session's, for the counts below)
    x.s.set(MODE_RECVIEW, 0);
    x.idle(300);
    return x;
  };
  const phase = (x) => x.s.lab.call(PORTS[MODEL][SHOOTING_PHASE], null, null, null, 200000).d0 >>> 0;
  const edge = (x, k, a, ms) => { x.pl.run_input({ type: 'key', id: k, action: a }); x.idle(ms); };
  const set = (x, id, v) => { const S = x.s.constructor, budget = S.SET_HOOKS; S.SET_HOOKS = 1e6; try { x.s.set(id, v); } finally { S.SET_HOOKS = budget; } };
  const drive = (x, v) => { if (x.s.lab.get(x.ids.drive) !== v) setGroup(x.s, x.ids.drive, v); x.idle(300); };
  const bracket = (x, v) => { setGroup(x.s, x.ids.bracket.ae, v); if (x.ids.bracket.menu !== null) set(x, x.ids.bracket.menu, v ? 1 : 0); x.idle(400); };
  const files = (x, n) => x.cam.images.slice(n).map((im) => {
    const v = openVolume((lba, c) => x.s.storage.card.read(lba, c)), e = readExif(v.data(v.find(im.file.path.split('\\').slice(1).join('/')))).exif, q = (tag) => { const [a, b] = e.get(tag); return a / b; };
    const c = x.cam.views.get(im.release)?.capture;
    return { number: im.number, t: q(0x829A), N: q(0x829D), iso: [e.get(0x8827)].flat()[0], cap: c && { t: c.shutter_s * c.iso, N: c.aperture } };
  });
  const counts = (x) => [x.cam.takepic_replies, x.cam.takecmpl_events, x.cam.takefree_events, x.cam.log.filter(([k, d]) => k === 'takerdy' && / was not taken, the reply 6784 /.test(d)).length];
  // a full press, S2 held ms: the files, those there while S2 was down, the phases at S1, under S2 and after each release,
  // and TAKE's answers
  const press = (x, ms, after = 1200) => {
    const n = x.cam.images.length, had = counts(x), phases = [];
    edge(x, 's1', 'down', 400); phases.push(phase(x));
    edge(x, 's2', 'down', ms); phases.push(phase(x));
    const held = x.cam.images.length - n;
    edge(x, 's2', 'up', 60); phases.push(phase(x));
    edge(x, 's1', 'up', after); phases.push(phase(x));
    const [replies, complete, frees, untaken] = counts(x).map((v, k) => v - had[k]);
    return { files: files(x, n), held, phases, replies, complete, frees, untaken, left: x.cam.takepic_shots.size };
  };
  const show = (r) => `${r.files.map((f) => `${f.number}: ${f.t.toPrecision(3)} s F${f.N} ISO ${f.iso}`).join(', ')}; ${r.held} under S2, phases ${r.phases}, ${r.replies} replies (${r.untaken} not taken), ${r.complete} complete, ${r.frees} freed, ${r.left} left`;
  // as TAKE answers: a reply a request, a take-complete, each file's shot freed, back in STANDBY; the untaken as wanted
  // (AHEAD: the four the application asks ahead, or three where S2 goes up in a frame and it asks for no more; more on
  // the TG bodies)
  const [least, most] = LISTED[MODEL] ?? [3, 4], AHEAD = Array.from({ length: most - least + 1 }, (_, k) => least + k);
  const whole = (r, under, untaken, up = RELEASED) => J(r.phases) === J([S1_READY, under, up, STANDBY]) && r.complete === 1 && [untaken].flat().includes(r.untaken) && r.replies === r.files.length + r.untaken && r.frees === r.files.length && r.left === 0
    && r.files.every((f, k) => f.number === r.files[0].number + k);
  // a series by one request: one reply for all
  const once = (r, under, up = RELEASED) => J(r.phases) === J([S1_READY, under, up, STANDBY]) && r.complete === 1 && r.replies === 1 && r.untaken === 0 && r.frees === r.files.length && r.left === 0
    && r.files.every((f, k) => f.number === r.files[0].number + k);
  const same = (l, f) => l.every((g) => g.t === f.t && g.N === f.N);
  const ev = (f, of) => Math.log2((f.t / (f.N * f.N)) / (of.t / (of.N * of.N)));
  const three = (l, of) => l.length === 3 && [0, -1, 1].every((v, k) => Math.abs(ev(l[k], of) - v) < 0.4 && Math.abs(ev(l[k].cap, of.cap) - v) < 0.1);
  // the mode dial at B or, without one, at M, and the main dial past the slowest time to the value `to`
  const tv = (y) => (y.s.lab.get(MODE_SHUTTER) << 16) >> 16;
  const shutter = (y, to) => {
    const at = y.s.status().mode_dial_positions, b = at.findIndex((p) => p.name === 'B' || p.code === B_CODE);
    y.s.switch_input('mode_dial', b >= 0 ? b : at.findIndex((p) => p.name === 'M')); y.cam.pump(); y.idle(1000);
    if (MODEL === 'E118') { y.s.switch_input('lever', 1); y.cam.pump(); y.idle(700); }
    for (let k = 0; k < 80 && tv(y) !== to; k++) { y.s.dial_input('main', -1); y.cam.pump(); y.idle(150); }
    if (tv(y) !== to) throw new Error(`MODE_SHUTTER at ${tv(y)}, not ${to}`);
  };
  let x = null, lent = false;
  try {
    x = await open();
    await speedsNamed(x.ids, MODEL, ok);
    const { ids } = x, { lab } = x.s, one = press(x, 300), f0 = one.files[0];
    ok(one.files.length === 1 && whole(one, S2_DONE, 0), `${MODEL}: a single picture: ${show(one)}`);
    const single = (what) => { const r = press(x, 300); ok(r.files.length === 1 && whole(r, S2_DONE, 0) && same(r.files, f0), `${MODEL}: a single picture after ${what}: ${show(r)}`); };
    const high1 = ids.records.has(HIGH) && !ids.records.get(HIGH).silent, limits = [ids.limit.low[0], ids.limit.low[1], ids.limit.high[1]].map((l) => l !== null);
    ok(high1 === HIGH_DRIVE.includes(MODEL), `${MODEL}: drive ${HIGH}, the mechanical shutter's high speed: ${high1}`);
    ok(limits.every((l) => l === LIMITER.includes(MODEL)), `${MODEL}: the frame limiters: ${J(ids.limit)}`);
    // the sequential drives
    drive(x, SEQUENTIAL);
    const tap = press(x, 30);
    ok(tap.files.length === 1 && whole(tap, S2_SERIES, AHEAD), `${MODEL}: drive ${SEQUENTIAL}, a short press: ${show(tap)}`);
    const speed = lab.get(ids.speed[ids.records.get(SEQUENTIAL).cont === CONTINUE_LOW ? 'low' : 'high'][0]), many = press(x, 1000);
    ok(Math.abs(many.files.length - (speed / 10 + 1)) <= 1 && whole(many, S2_SERIES, AHEAD) && same(many.files, f0), `${MODEL}: S2 held 1 s at ${speed / 10} frames a second: ${show(many)}`);
    {
      const n = x.cam.images.length, had = counts(x), at = [];
      edge(x, 's1', 'down', 400);
      for (const ms of [30, 30]) { edge(x, 's2', 'down', ms); edge(x, 's2', 'up', 400); at.push(x.cam.images.length - n); }
      edge(x, 's1', 'up', 1000);
      ok(J(at) === '[1,2]' && counts(x)[1] - had[1] === 2 && phase(x) === STANDBY, `${MODEL}: S2 twice with S1 kept: ${at} files, ${counts(x)[1] - had[1]} take-completes, phase ${phase(x)}`);
    }
    if (high1) {
      drive(x, HIGH);
      const high = lab.get(ids.speed.high[0]), r = press(x, 500);
      ok(Math.abs(r.files.length - (high / 20 + 1)) <= 1 && r.files.length > 1 && whole(r, S2_SERIES, AHEAD), `${MODEL}: drive ${HIGH}, S2 held 0.5 s at ${high / 10} frames a second: ${show(r)}`);
      drive(x, SEQUENTIAL);
    }
    // the electronic shutter's drives; the lab records a picture in some 33 ms of lab time before the next frame's
    // start, so none is faster than 30 a second (X, E139 and E144; a limit of the lab's). The E118 family's application
    // asks for these frames one by one too (X). One exposure value, not one
    // pair: on E129 and E132 it is 1/1000 s F2 for a single picture's 1/500 s F2.8 (X; why is not read)
    const silent = [...ids.records].filter(([, r]) => r.take && r.silent && !r.highres && !r.procap && [CONTINUE_LOW, CONTINUE_HIGH].includes(r.cont));
    ok(silent.length > 0, `${MODEL}: the sequential drives with the electronic shutter: ${silent.map(([v]) => v)}`);
    for (const [v, { cont }] of silent) {
      drive(x, v);
      const row = cont === CONTINUE_LOW ? 'low' : 'high', rate = lab.get(ids.speed[row][1]), want = Math.min(rate / 10, 30) / 2 + 1, r = press(x, 500), limit = ids.limit[row][1];
      ok(r.files.length >= Math.min(want - 2, want * 0.8) && r.files.length <= want + 4 && r.files.length > 1 && (FAMILY.includes(MODEL) ? whole(r, S2_SERIES, AHEAD) : once(r, S2_BURST)) && same(r.files, r.files[0]) && Math.abs(ev(r.files[0], f0)) < (ELECTRONIC_STEP.includes(MODEL) ? 0.4 : 0.1), `${MODEL}: drive ${v}, the electronic shutter, S2 held 0.5 s at ${rate / 10} frames a second (a single picture ${f0.t} s F${f0.N} ISO ${f0.iso}): ${show(r)}`);
      if (limit === null) continue;
      set(x, limit[1], 3); set(x, limit[0], 1); x.idle(300);
      const few = press(x, 1200);
      ok(few.files.length === 3 && few.held === 3 && few.complete === 1 && few.replies === 1 && few.frees === 3 && few.left === 0 && few.phases[3] === STANDBY, `${MODEL}: drive ${v}, the frame limiter at 3: ${show(few)}`);
      set(x, limit[0], 0);
    }
    drive(x, SEQUENTIAL);
    if (ids.limit.low[0]) {
      const [on, count] = ids.limit.low[0];
      set(x, count, 3); set(x, on, 1); x.idle(300);
      const r = press(x, 1200);
      ok(r.files.length === 3 && whole(r, S2_SERIES, 0), `${MODEL}: the frame limiter at 3, S2 held 1.2 s: ${show(r)}`);
      set(x, on, 0);
    }
    set(x, MODE_RECVIEW, 5);
    const v = x.cam.recview_images, viewed = press(x, 350, 2500);
    ok(viewed.files.length > 1 && whole(viewed, S2_SERIES, AHEAD) && x.cam.recview_images > v, `${MODEL}: a series with the rec view on: ${show(viewed)}, ${x.cam.recview_images - v} view(s)`);
    set(x, MODE_RECVIEW, 0);
    drive(x, SINGLE);
    single('the series');
    // the AE bracket
    drive(x, SEQUENTIAL);
    bracket(x, AE_3F_1EV);
    lent = ids.bracket.auto !== null && lab.get(ids.bracket.auto) !== AE_3F_1EV;     // (the application has not taken it)
    ok(lent === BY_SETTERS.includes(MODEL), `${MODEL}: MODE_AUTOBKT after the bracket's settings: ${ids.bracket.auto === null ? 'none' : lab.get(ids.bracket.auto)}`);
    if (!lent) {
      const all = press(x, 1500);
      ok(three(all.files, f0) && whole(all, S2_SERIES, 0), `${MODEL}: an AE bracket 3F 1 EV, S2 held 1.5 s: ${show(all)}`);
      const each = [2, 1, 0].map((left) => [left, press(x, 30)]);
      ok(three(each.flatMap(([, r]) => r.files), f0) && each.every(([left, r]) => r.files.length === 1 && whole(r, S2_SERIES, left)), `${MODEL}: three short presses: ${each.map(([, r]) => show(r)).join(' | ')}`);
    }
    if (!lent) {
      drive(x, silent[0][0]);
      const all = press(x, 1500);
      ok(three(all.files, f0) && [1, 3].includes(all.replies) && all.complete === 1 && all.left === 0 && all.phases[3] === STANDBY, `${MODEL}: the bracket with the electronic shutter, drive ${silent[0][0]}: ${show(all)}`);
      drive(x, SEQUENTIAL);
    }
    if (ids.bracket.menu !== null) {
      drive(x, SINGLE);
      const by = [600, 30, 30].map((ms) => press(x, ms));
      ok(three(by.flatMap((r) => r.files), f0) && by.every((r) => r.files.length === 1 && whole(r, S2_DONE, 0)), `${MODEL}: the bracket in the single drive, a frame a press: ${by.map(show).join(' | ')}`);
    } else ok(lab.get(ids.drive) === SEQUENTIAL, `${MODEL}: the application keeps the drive at ${lab.get(ids.drive)} with the bracket`);
    ok(x.pl.stand_ins_in_use().includes('S-AEBKT'), `${MODEL}: S-AEBKT listed`);
    bracket(x, 0);
    drive(x, SINGLE);
    single('the bracket');
    // BULB
    const at = x.s.status().mode_dial_positions, dial = (k) => { x.s.switch_input('mode_dial', k); x.cam.pump(); x.idle(1000); };
    const b = at.findIndex((p) => p.name === 'B' || p.code === B_CODE);
    ok((b >= 0) === DIAL_B.includes(MODEL), `${MODEL}: the mode dial's place of B: ${b}`);
    if (b >= 0 || FAMILY.includes(MODEL)) {
      shutter(x, BULB);
      ok((lab.get(MODE_SHUTTER) << 16) >> 16 === BULB, `${MODEL}: the mode dial at B: MODE_SHUTTER ${(lab.get(MODE_SHUTTER) << 16) >> 16}`);
      // E142's phase is still 10 after S2 goes up, and 11 on the others (D): the release comes while the picture is
      // asked for, and E137's handler keeps it, a pending release of 8 (0x50981806) that the end of phase 10 finds
      // (0x509703c3). E142's 0x5093ae39 has one more test, phase 7 or 12 with the mode test 0x100101e0 not 0
      // (0x5093ae69..0x5093ae8e), and returns at 0x5093aee9 without keeping it, so phase 10 ends with S1 alone
      for (const ms of [1200, 100]) {
        const r = press(x, ms);
        ok(r.files.length === 1 && r.held === 0 && whole(r, S2_WAIT, 0, MODEL === 'E142' ? S2_DONE : RELEASED) && Math.abs(r.files[0].t * 1000 - ms) <= 60, `${MODEL}: BULB held ${ms} ms: ${show(r)}`);
      }
      dial(at.findIndex((p) => p.name === 'P'));
      single('BULB');
    }
    x.press('play', 1500);
    const play = x.state();
    x.press('play', 1500);
    ok(/^SS_PLAY_/.test(play) && phase(x) === STANDBY, `${MODEL}: PLAY after them: ${play}, phase ${phase(x)}`);
    single('PLAY');
    const used = x.pl.stand_ins_in_use(), errors = lab.kernel.errors.filter(([c]) => (c >>> 24) === 0x25).map(([c]) => (c >>> 0).toString(16));
    ok([...(FAMILY.includes(MODEL) ? [] : ['S-MODPOST']), 'S-TAKEPIC', 'S-TAKECMPL', 'S-TAKEFREE'].every((n) => used.includes(n)) && !used.includes('S-RELSEQ') && !errors.length && !x.cam.log.some(([k, d]) => k === 'modpost' && /left in the queue/.test(d)),
      `${MODEL}: no S-RELSEQ, no error of TAKE's, no post left in its queue: ${used.filter((n) => /TAKE|RELSEQ|MODPOST/.test(n)).join(' ')}; ${errors}`);
  } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 700)}`); }
  x?.close();
  const control = async (mutant, what, act) => {
    let y = null;
    try { y = await open(mutant); drive(y, SEQUENTIAL); const [good, got] = act(y); ok(good, `${MODEL}, the mutant ${mutant}: ${what}: ${got}`); } catch (e) { ok(false, `${MODEL}, the mutant ${mutant}: ${String(e.stack).slice(0, 600)}`); }
    y?.close();
  };
  await control('takeseries-no-stop', 'the series goes on after S2 is up', (y) => { const r = press(y, 30); return [r.files.length > 2 && r.complete === 0 && r.phases[3] === S2_SERIES, show(r)]; });
  await control('takeseries-no-untaken', 'the shots of the requests not taken are not given back', (y) => { const l = [press(y, 1000), press(y, 1000)]; return [l.some((r) => r.frees < r.files.length || r.left > 0), l.map(show).join(' | ')]; });
  // AE Bracketing at the dial's AP: the application asks for the bracket's three frames at once and ends the series
  // with the third, so that one short press takes them all
  const ap = (y) => {
    y.pl.run_input({ type: 'switch', id: 'mode_dial', value: AP[MODEL] }); y.idle(1500);
    for (const k of ['ok', ...new Array(7).fill('right'), 'ok']) y.press(k, 800);
  };
  if (AP[MODEL] !== undefined) {
    let y = null;
    try {
      y = await open();
      ap(y);
      for (const [ms, under, up] of [[1000, S2_DONE, RELEASED], [30, S2_BURST, S2_BURST]]) {
        const r = press(y, ms);
        ok(r.files.length === 3 && three(r.files, r.files[0]) && once(r, under, up), `${MODEL}: AP's AE Bracketing, S2 for ${ms} ms: ${show(r)}`);
      }
      ok(y.pl.stand_ins_in_use().includes('S-AEBKT'), `${MODEL}: S-AEBKT listed at AP`);
    } catch (e) { ok(false, `${MODEL}: AP: ${String(e.stack).slice(0, 600)}`); }
    y?.close();
    await control('takepic-no-exposure', 'the application learns of no frame of AP\'s bracket', (z) => {
      ap(z);
      const had = counts(z);
      edge(z, 's1', 'down', 400); edge(z, 's2', 'down', 1000);
      return [counts(z)[2] === had[2] && z.cam.takepic_shots.size > 0 && phase(z) === S2_BURST, `${counts(z)[2] - had[2]} shots freed, ${z.cam.takepic_shots.size} left, phase ${phase(z)}`];
    });
  }
  // the refusals: the bracket the application has not taken, and a High Res Shot
  const stops = async (what, act, why, pictures = 0) => {
    let y = null, stop = 'none';
    try { y = await open(); act(y); } catch (e) { stop = e.message; }
    ok(why.test(stop) && y?.cam.images.length === pictures, `${MODEL}: ${what}: ${stop.slice(0, 300)}, ${y?.cam.images.length} files`);
    y?.close();
  };
  if (lent) await stops('a bracket by its settings alone in a sequential drive', (y) => { drive(y, SEQUENTIAL); bracket(y, AE_3F_1EV); press(y, 30); }, /S-TAKEPIC: .*: an AE bracket that the application has not put in MODE_AUTOBKT \(setting 5\) in a sequential drive is not modelled/);
  // the bracket already in MODE_AUTOBKT, where the application goes to the state that asks for no picture (AP's four
  // bodies; the others of BY_SETTERS ask, and stop as above): from a release in the single drive, S-AEBKT's write, or
  // kept from before; and S2 with S1 at once
  if (AP[MODEL] !== undefined) {
    const why = /S-TAKEPIC: S2: an AE bracket \(MODE_AUTOBKT, setting 5, at 6\) in a sequential drive: the application waits in TAKE_PICTURE_AUTO/;
    await stops('the bracket of a single-drive release, then a sequential drive', (y) => { bracket(y, AE_3F_1EV); press(y, 30); drive(y, SEQUENTIAL); press(y, 30); }, why, 1);
    await stops('MODE_AUTOBKT kept from before in a sequential drive', (y) => { setGroup(y.s, y.ids.bracket.auto, AE_3F_1EV); drive(y, SEQUENTIAL); press(y, 30); }, why);
    await stops('the same, S2 with S1', (y) => { setGroup(y.s, y.ids.bracket.auto, AE_3F_1EV); drive(y, SEQUENTIAL); edge(y, 's2', 'down', 1500); }, why);
  }
  if (HIGH_RES.includes(MODEL)) await stops('a High Res Shot', (y) => { drive(y, [...y.ids.records].find(([, r]) => r.highres)[0]); press(y, 300); },
    /^S-TAKEPIC: .*: High Res Shot \(MODE_PIXSHIFT_SR\) .* is not modelled under control camapp 3 /);
  if (!lent) await control('no-aebkt', 'the bracket\'s frames at one exposure', (y) => { bracket(y, AE_3F_1EV); const r = press(y, 1500); return [r.files.length === 3 && same(r.files, r.files[0]), show(r)]; });
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, fn] of process.argv.includes('--units') ? [['units', takeSeriesUnits]] : [['units', takeSeriesUnits], [process.env.OM_EMU_MODEL, takeSeriesSession]]) {
    const r = await fn();
    console.log(`S-TAKEPIC's series, bracket and BULB, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
