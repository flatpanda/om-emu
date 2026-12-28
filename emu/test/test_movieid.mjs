// RECORDING_MOVIE's function direct id on the body's build (docs/hle-gaps/4.5.md 4.5.3, 2026-12-14): a default
// session on MODEL (OM_EMU_MODEL), the body's movie control where REC needs one (MOVIE_CONTROL), REC, 2.5 s, REC.
// S-RELSEQ's observer at the function direct start (src/lab/camapp.mjs, the 'func' lines of its log) reads the ids
// the application starts; fact 'func_movie' (src/fw/facts.mjs funcMovie, the function name table's RECORDING_MOVIE
// row) is the one S-RELSEQ takes as the recording. Checked: every id started at either REC is func_movie, the first
// REC starts one, the recording runs (S-RELSEQ's recording_s) and the second REC ends it. The fact is 26 on E137 and
// E142 where E143's is 27, which S-RELSEQ took before the rule (X: no recording then).
//   OM_EMU_MODEL=E137 node emu/test/test_movieid.mjs [counter|mark|timecode [MUTANT]]
// counter: movieCounterSession, the recording's seconds on the bodies of the fact movie_second (S-MOVLEFT's callback;
// docs/hle-gaps/4.3.md 4.3.77), every ported body but E143, E146 and E147: REC, a frame 0.8 s into each of its first
// five seconds, REC. Checked: the movie module's recorded time goes up by 600 (1/600 s) and its time left down by one
// each second, with the recording byte at the body's value for a running movie (3 or 2, RUNNING) from the first second to
// the stop and 0 after; on a body whose recording screen has a counter (COUNTER_BODIES) the GUI asks the movie time query while
// recording and between two of the frames the counter's box changes and nothing else does but the time code's
// (TIMECODE_DRAWN); on the others the GUI asks nothing and no pixel changes; after the second REC the recorded time
// stands, the time left is the first second's again, less the movie's file (S-MOVFILE), and the counter's box (without
// one, the whole screen) does not change. The control is the mutant no-movframes: no second counted, the box (the screen)
// as it was. The bodies whose blank store's
// movie mode has no rate (time left 0, docs/hle-gaps/4.8.md 4.8.5) get another
// movie mode by the firmware's own property set first (COUNTER_MODE).
// mark: movieMarkSession, the recording screen with the mode dial at Movie (S-RELSEQ's callbacks in the native order
// there, src/lab/camapp.mjs MOVIE_START_DIAL; docs/model-survey.md finding 179): the dial to the position the build names
// MOVIE, REC, REC. Checked: the red REC mark is on the display 1.5 s and 2.5 s into the recording, not before it and
// not after the second REC, and on E139 the counter's box changes between the two. The control is the mutant
// no-moviestart, S-RELSEQ's one order for every position: no mark.
// timecode: movieTimeCodeSession, the recording's time code on the bodies of the fact movie_second_timecode (S-MOVLEFT;
// docs/model-survey.md finding 203): REC, 2.4 s, REC, REC, REC, then over a minute's end. Checked: the movie context's
// raw count goes with the recording's pictures, one a picture and at 60p one per two; the seconds and the frame the
// movie time query hands on are that count's in drop frame, worked out here; on the five bodies whose recording screen
// has the counter (TIMECODE_DRAWN) the time code is redrawn with it; the stop keeps the last picture's plus one,
// which stays, and the next REC goes on from it; at the minute the frames 0 and 1 are left out. The control is the
// mutant no-movtimecode: the counter counts and the time code stands.
// The movie control a body's REC needs before it records (switch id and value: E139's mode dial at 2, as
// test_strict.mjs MOVIE, E145's at 0); a body not named starts the function at REC from its default session. On the
// E118 family, E125 and E130 S-RELSEQ's movie callbacks reach S-CPU2, whose ring descriptors and allow-listed function
// the rules ipiTables and levelFunc place (docs/hle-gaps/4.5.md 4.5.4). On E143, E146 and E147 the movie runs on
// S-TAKEPIC's native route, S-RELSEQ retired.
export const MOVIE_CONTROL = { E139: ['mode_dial', 2], E145: ['mode_dial', 0] };
// The keys that leave the date and time setting the start ends in on an unset clock (as test_storage.mjs START_PROMPT),
// where REC does nothing (X), and the key that closes E145's guide of the dial's movie position ("Start/stop movie
// recording."), which otherwise takes the first REC (X)
export const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
const GUIDE_KEY = { E145: 's1' };
// the bodies test.mjs runs it on: E137 (26, the body docs/model-survey.md read as 90), E142 (26) and E134 (27), the
// five whose S-CPU2 read misplaced descriptors, and E133, whose REC is the key 0x1209
export const MOVIE_ID_BODIES = ['E137', 'E142', 'E134', 'E118', 'E120', 'E122', 'E125', 'E130', 'E133'];

// movieCounterSession's bodies: the box (x0, y0, x1, y1) of the REC mark's counter, or null where the recording screen
// draws the REC mark without one (X, the frames and the GUI's queries)
export const COUNTER_BODIES = {
  E144: [650, 420, 714, 448], E148: [144, 3, 208, 28], E139: [650, 420, 714, 448], E134: [650, 420, 714, 448], E125: [650, 420, 714, 448],
  E137: null, E142: null, E140: null, E133: null, E130: null, E145: null, E129: null, E132: null, E118: null, E120: null, E122: null,
};
// The recording byte while a movie runs, by body, as read in each body's code (D; src/fw/facts.mjs movieSecond)
const RUNNING = { E144: 3, E148: 3, E139: 3, E134: 3, E137: 3, E142: 3, E140: 3, E130: 3, E133: 3, E125: 2, E145: 2, E129: 2, E132: 2, E118: 2, E120: 2, E122: 2 };
// (this session records at the default position; the dial's Movie is movieMarkSession's)
// The movie mode set where the default has no rate: a mode of the body's rate table; E125's mode 0 records a clip, whose
// screen draws its length in a ring and no counter (X)
export const COUNTER_MODE = { E144: 0, E139: 0, E137: 0, E134: 0, E125: 2 };

export async function movieCounterSession(mutant = null) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { movSecond } = await import('../src/lab/camapp.mjs');
  const T = movSecond(), tag = `${MODEL}${mutant ? ` (${mutant})` : ''}`, box = COUNTER_BODIES[MODEL] ?? null;
  const rom = loadImage(), env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle_to = (to) => { while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const idle = (ms) => idle_to(lab.lab_time() + ms * 1e6);
    const press = (k, ms = 600) => { s.key(k, 'down'); ca.pump(); idle(150); s.key(k, 'up'); ca.pump(); idle(ms); };
    const frame = () => { const [w, h, px] = s.frame(); return { w, h, px: Uint32Array.from(px) }; };
    const changed = (a, b) => { const r = []; for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) r.push([i % a.w, Math.floor(i / a.w)]); return r; };
    const within = ([x, y], b) => x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3], in_box = (p) => box !== null && within(p, box);
    const code = TIMECODE_DRAWN[MODEL], in_code = (p) => code !== undefined && within(p, code);
    const word = () => lab.sim.u32(T.time), left = () => lab.sim.u32(T.time + 8);
    let queries = 0;      // the calls of the movie time query (E143 0x5042da58)
    lab.observe(A(0x5042DA58), () => { queries += 1; }, 'test movie time query');
    idle(1500);
    for (const k of START_PROMPT[MODEL] ?? []) press(k);
    if (MODEL in COUNTER_MODE) {
      // the property 0xf021's element 0, the movie mode (E144's getter 0x5032a00d, 4.8.5), by the firmware's own set
      lab.call(A(0x5004188B), { d0: 0xF021, d1: 0, a0: 0, a1: COUNTER_MODE[MODEL] }, null, null, 2000000);
      s.settle('movie mode'); ca.pump(); idle(1000);
    }
    press('rec', 300);
    ok(ca.recording !== null, `${tag}: REC starts S-RELSEQ's recording`);
    if (ca.recording === null) return { checks, bad };
    const f = [], words = [], lefts = [], bytes = [], t0 = ca.recording, byte = () => lab.sim.read(T.rec, 1)[0];
    idle_to(t0 + 0.8e9);
    queries = 0;
    for (let k = 0; k < 5; k++) { idle_to(t0 + (k + 0.8) * 1e9); f.push(frame()); words.push(word()); lefts.push(left()); bytes.push(byte()); }
    const polls = queries, standby = lefts[0];
    ok(standby > 60, `${tag}: the movie's time left in the recording's first second ${standby} s`);
    const d = f.slice(1).map((x, k) => changed(f[k], x));
    const say = d.map((px) => (px.length ? `${px.length} px in ${[0, 1].map((i) => Math.min(...px.map((p) => p[i])))}..${[0, 1].map((i) => Math.max(...px.map((p) => p[i])))}` : 'none')).join(', ');
    ok(bytes.every((v) => v === (mutant === null ? RUNNING[MODEL] : 0)), `${tag}: the recording byte ${bytes} while recording`);
    if (mutant === null) {
      ok(words.every((w, k) => w === 600 * k), `${tag}: the recorded time ${words} (1/600 s), one second more each second`);
      ok(lefts.every((v, k) => v === standby - k), `${tag}: the time left ${lefts}, from ${standby} one less each second`);
      if (box) ok(polls > 0 && d.every((px) => px.some(in_box) && px.every((p) => in_box(p) || in_code(p))), `${tag}: the REC counter's box redrawn each second and nothing else${code ? ' but the time code\'s' : ''}: ${say}; ${polls} queries`);
      else ok(polls === 0 && d.every((px) => px.length === 0), `${tag}: no counter in the recording screen: ${say}; ${polls} queries`);
      ok(pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: S-MOVLEFT in use`);
    } else {
      ok(new Set(words).size === 1, `${tag}: the recorded time stands: ${words}`);
      ok(lefts.every((v) => v === standby), `${tag}: the time left stands: ${lefts}`);
      ok(box ? d.every((px) => !px.some(in_box)) : polls === 0 && d.every((px) => px.length === 0), `${tag}: ${box ? 'the counter\'s box as it was' : 'no pixel changes and no query'}: ${say}; ${polls} queries`);
      ok(!pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: no S-MOVLEFT`);
    }
    const said = [], take = ca.take_log.bind(ca);
    ca.take_log = () => { const out = take(); said.push(...out); return out; };
    press('rec', 1500);
    const w1 = word(), g1 = frame();
    ok(ca.recording === null, `${tag}: REC again ends the recording`);
    ok(mutant !== null || w1 >= words[4], `${tag}: the recorded time after the stop ${w1}`);
    idle(2500);                                                                     // (the time left the card's again, less the movie's file, S-MOVFILE)
    ok(byte() === 0, `${tag}: the recording byte ${byte()} after the stop`);
    const g2 = frame();
    // what the file takes off the card at the mode's rate, which is no more than an 8 GiB card over its time left; a tenth
    // for what the card holds beside the free space, and a second for the rounding on each side
    const size = Number([...said, ...ca.log].map(([, t]) => / (\d+) bytes: \d+ frames of /.exec(t)?.[1]).filter(Boolean).at(-1) ?? 0), took = Math.ceil(1.1 * size * standby / 2 ** 33) + 2;
    ok(word() === w1 && left() <= standby && left() >= standby - took, `${tag}: 2.5 s later the recorded time ${w1} -> ${word()}, the time left ${left()} of ${standby}, a file of ${size} bytes (${took} s at the most)`);
    const late = changed(g1, g2);
    ok(box ? !late.some(in_box) : late.length === 0, `${tag}: ${box ? 'the counter\'s box' : 'the screen'} does not change after the stop (${late.length} px)`);
    return { checks, bad, say: `${say}; ${polls} queries in 4 s, time left ${lefts} then ${left()}, ${size} bytes, ${took} s at the most` };
  } catch (e) {
    bad.push(`${tag} movie counter session: ${e.stack ?? e}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  return { checks, bad };
}

// movieTimeCodeSession's bodies, and the part of the screen that has the time code where it is redrawn (X, the frames with
// and without the mutant). The movie mode is the start's, on E125 its mode 2: the high speed mode 0 (COUNTER_MODE's, HS on
// the screen) shows no time code. E137 and the E118 family draw the line too and leave it at 00:00:00, as they draw no
// counter: at P their GUI asks nothing, at the dial's Movie E118's asks, gets the right seconds and repaints nothing (X)
export const TIMECODE_BODIES = ['E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E118', 'E120', 'E122'];
const LINE = [0, 52, 320, 77];
export const TIMECODE_DRAWN = { E144: LINE, E148: [0, 40, 320, 66], E139: LINE, E134: LINE, E125: LINE };
// the seconds and the frame of a count in drop frame at 29.97 a second: the numbers 0 and 1 left out at each minute but the tenth
const dropFrame = (n) => {
  const ten = 17982, m = n % ten, k = n + 18 * Math.floor(n / ten) + 2 * Math.max(0, Math.floor((m - 2) / 1798));
  return [Math.floor(k / 30), k % 30];
};

export async function movieTimeCodeSession(mutant = null) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { movTimecode, movSecond } = await import('../src/lab/camapp.mjs');
  const T = movTimecode(), tag = `${MODEL}${mutant ? ` (${mutant})` : ''}`, box = TIMECODE_DRAWN[MODEL] ?? null, same = (a, b) => a.join() === b.join();
  ok(same(dropFrame(1799), [59, 29]) && same(dropFrame(1800), [60, 2]) && same(dropFrame(17982), [600, 0]), `the test's drop frame: ${[1799, 1800, 17982].map((n) => dropFrame(n))}`);
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, u32 = (a) => lab.sim.u32(a) >>> 0, shown = () => [u32(T.raw - 8), u32(T.raw - 4) & 0xff];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
    const frame = () => { const [w, , px] = s.frame(); return { w, px: Uint32Array.from(px) }; };
    const drawn = (a, b, [x0, y0, x1, y1]) => a.px.reduce((n, v, i) => n + (v !== b.px[i] && i % a.w >= x0 && i % a.w <= x1 && i / a.w >= y0 && i / a.w < y1 + 1), 0);
    idle(1500);
    for (const k of START_PROMPT[MODEL] ?? []) press(k, 600);
    if (MODEL === 'E125') {
      lab.call(A(0x5004188B), { d0: 0xF021, d1: 0, a0: 0, a1: COUNTER_MODE.E125 }, null, null, 2000000);
      s.settle('movie mode'); ca.pump(); idle(1000);
    }
    ok(same(shown(), [0, 0]), `${tag}: 00:00:00:00 in the standby: ${shown()}`);
    // the recording byte and the raw count at each of the module's updates and at its end: with the byte at 0 the update
    // reads the kept time code, not the count
    const seen = [];
    for (const [k, fn] of [['update', T.update], ['end', T.end]]) lab.observe(fn, (l, r) => { seen.push([k, lab.sim.read(movSecond().rec, 1)[0], k === 'end' ? r.d0 >>> 0 : u32(T.raw)]); }, 'test: the time code');
    press('rec', 400);
    const m = () => ca.movframes, half = m().code >= 50, want = (n) => (half ? n >> 1 : n), f1 = frame(), polls = [];
    for (let i = 0; i < 8; i++) { idle(300); polls.push([ca.movie_frames(), u32(T.raw), shown()]); }
    const f2 = frame();
    if (mutant !== null) {
      ok(polls.every(([, raw, w]) => raw === 0 && same(w, [0, 0])) && polls.at(-1)[0] > 60, `${tag}: the pictures counted, the time code as it was: ${JSON.stringify(polls.at(-1))}`);
      if (box) ok(drawn(f1, f2, box) === 0 && drawn(f1, f2, COUNTER_BODIES[MODEL]) > 0, `${tag}: the counter redrawn (${drawn(f1, f2, COUNTER_BODIES[MODEL])} pixels), the time code not (${drawn(f1, f2, box)})`);
      return { checks, bad };
    }
    // one a picture, at 60p one per two; it is run at the end of a slice of 50 ms
    const lag = 2 + Math.ceil(m().fps * 0.05), off = polls.filter(([n, raw, w]) => !same(w, dropFrame(raw)) || raw > want(n) || raw < want(Math.max(0, n - lag)) - 1);
    ok(off.length === 0 && polls.at(-1)[2][0] >= 2, `${tag}: in step with the recording's pictures (${m().fps.toFixed(2)} a second, code ${m().code}): ${JSON.stringify(polls)}, off ${JSON.stringify(off)}`);
    if (box) ok(drawn(f1, f2, box) > 0 && drawn(f1, f2, COUNTER_BODIES[MODEL]) > 0, `${tag}: drawn with the counter: ${drawn(f1, f2, box)} and ${drawn(f1, f2, COUNTER_BODIES[MODEL])} pixels`);
    press('rec', 1000);
    const kept = shown(), last = want(Math.max(0, ca.movie_frames() - 1)), f3 = frame();
    idle(1000);
    ok(same(kept, dropFrame(last + 1)) && same(shown(), kept), `${tag}: the stop keeps the last picture's plus one (${last} + 1): ${kept}, a second later ${shown()}`);
    ok(seen.length > 8 && seen.every(([, byte]) => byte === RUNNING[MODEL]) && same(seen.at(-1), ['end', RUNNING[MODEL], last]) && seen.filter(([k]) => k === 'end').length === 1, `${tag}: the updates and the end run with the recording byte set, the last with the last picture's count ${last}: ${JSON.stringify(seen.slice(-3))}`);
    if (box) ok(drawn(f3, frame(), box) === 0, `${tag}: the drawn one stays after the stop`);
    press('rec', 600);
    const again = m().tc;
    ok(again.base === last + 1 && u32(T.raw) > last + 1 && same(shown(), dropFrame(u32(T.raw))), `${tag}: the next REC goes on from it: ${JSON.stringify(again)}, ${shown()}`);
    press('rec', 1000);
    // a minute's end: the kept time code put at 1785 by the firmware's own end of a recording (the harness's call)
    lab.call(T.end, { d0: 1784 }, null, null, 5000000); s.settle('test: the time code kept'); idle(300);
    ok(same(shown(), dropFrame(1785)), `${tag}: the kept time code put at ${shown()}`);
    press('rec', 200);
    const over = [];
    for (let i = 0; i < 20; i++) { idle(50); over.push([u32(T.raw), ...shown()]); }
    ok(over.some(([, sec]) => sec === 59) && over.some(([, sec]) => sec === 60) && over.every(([raw, ...w]) => same(w, dropFrame(raw))) && !over.some(([, sec, f]) => sec === 60 && f < 2),
      `${tag}: over the minute the frames 0 and 1 are left out: ${JSON.stringify(over)}`);
    press('rec', 1000);
    ok(pl.phase === 'running' && pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: the session runs on, S-MOVLEFT in use: ${pl.phase}`);
  } catch (e) {
    bad.push(`${tag} movie time code session: ${e.stack ?? e}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  return { checks, bad };
}

// movieMarkSession's bodies, and the REC mark's red in the published frame's words
export const MARK_BODIES = ['E139', 'E145', 'E129'];
const MARK_RED = 0xD33289;

export async function movieMarkSession(mutant = null) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const tag = `${MODEL}${mutant ? ` (${mutant})` : ''}`, box = COUNTER_BODIES[MODEL] ?? null;
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, ms = 600) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
    const frame = () => { const [w, , px] = s.frame(); return { w, px: Uint32Array.from(px) }; };
    const fresh = (f, g) => f.px.reduce((n, v, i) => n + (v === MARK_RED && g.px[i] !== MARK_RED), 0);   // red where g is not
    idle(1500);
    for (const k of START_PROMPT[MODEL] ?? []) press(k);
    s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE')); ca.pump(); idle(1500);
    press(GUIDE_KEY[MODEL] ?? 's1', 1000);
    const before = frame();
    press('rec', 1500);
    const recording = ca.recording !== null, early = frame();
    idle(1000);
    const late = frame();
    press('rec', 1500);
    const after = frame(), marks = [early, late, after].map((f) => fresh(f, before));
    ok(s.dial_at_movie() && recording && ca.recording === null, `${tag}: REC records at the dial's Movie and REC again ends it`);
    if (mutant === null) {
      ok(marks[0] > 300 && marks[1] > 300 && marks[2] === 0, `${tag}: pixels red that were not before REC, twice in and after the recording: ${marks}`);
      if (box) ok(early.px.some((v, i) => v !== late.px[i] && i % early.w >= box[0] && i % early.w <= box[2] && i / early.w >= box[1] && i / early.w < box[3] + 1), `${tag}: the counter's box changes within a second`);
    } else ok(marks.every((n) => n === 0), `${tag}: no REC mark: ${marks}`);
  } catch (e) {
    bad.push(`${tag} movie mark session: ${e.stack ?? e}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  return { checks, bad };
}

export async function movieIdSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, fact } = await import('../src/fw/model.mjs');
  const { BY_ID } = await import('../src/lab/play.mjs');
  const want = fact('func_movie', 27);
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, log = [];
    const own = ca.take_log.bind(ca);
    ca.take_log = () => { const o = own(); log.push(...o); return o; };
    const drain = () => { log.push(...ca.log.splice(0)); return log.splice(0); };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const rec = () => { s.key('rec', 'down'); ca.pump(); idle(150); s.key('rec', 'up'); ca.pump(); };
    const funcs = (l) => l.filter(([k]) => k === 'func').map(([, d]) => Number(String(d).replace('function direct ', '')));
    const press = (k) => { s.key(k, 'down'); ca.pump(); idle(150); s.key(k, 'up'); ca.pump(); idle(600); };
    idle(1500);
    for (const k of START_PROMPT[MODEL] ?? []) press(k);
    const control = MOVIE_CONTROL[MODEL];
    if (control) { pl.run_input({ type: 'switch', id: control[0], value: control[1] }); idle(1500); }
    if (GUIDE_KEY[MODEL]) press(GUIDE_KEY[MODEL]);
    // the key the lab's REC is, by the body's own EV names
    const code = BY_ID.get('rec').uiin[3], ev = s.tables.ev_name(0x02000000 | code);
    ok(ev === 'EV_PRESS_MOVIE_KEY', `${MODEL}: REC's key 0x${code.toString(16)} is ${ev}`);
    drain();
    rec(); idle(2500);
    const l1 = drain(), rec1 = ca.status().recording_s;
    rec(); idle(1500);
    const l2 = drain(), rec2 = ca.status().recording_s;
    const f1 = funcs(l1), f2 = funcs(l2);
    ok(f1.length >= 1 && [...f1, ...f2].every((f) => f === want), `${MODEL}: REC starts function ${want} (fact func_movie): functions ${f1} then ${f2}`);
    ok(rec1 >= 1.5 && rec2 === null, `${MODEL}: REC starts S-RELSEQ's recording (${rec1} s) and REC again ends it (${rec2})`);
    // S-CPU2 served the start's post through the body's own rings (the reply in ring [0][2], bit 0x20)
    const posts = lab.xcpu_log.filter((x) => x.reply);
    ok(posts.length >= 1 && posts.every((x) => x.reply.bit === 0x20), `${MODEL}: S-CPU2 answered ${posts.length} posts, bits ${posts.map((x) => x.reply.bit)}`);
    ok(pl.stand_ins_in_use().includes('S-RELSEQ'), `${MODEL}: S-RELSEQ in use`);
  } catch (e) {
    bad.push(`${MODEL} movie id session: ${e.stack ?? e}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const [part, mutant = null] = process.argv.slice(2), counter = part === 'counter', mark = part === 'mark', timecode = part === 'timecode';
  const r = timecode ? await movieTimeCodeSession(mutant) : counter ? await movieCounterSession(mutant) : mark ? await movieMarkSession(mutant) : await movieIdSession();
  console.log(`${counter || mark || timecode ? `the recording's ${counter ? 'seconds' : timecode ? 'time code' : 'mark at Movie'}${mutant ? ` (${mutant})` : ''}` : 'RECORDING_MOVIE\'s id'} on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  if (process.env.OM_EMU_SAY) console.log('  ', r.say);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
