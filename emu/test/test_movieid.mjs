// RECORDING_MOVIE's function direct id on the body's build (docs/hle-gaps/4.5.md 4.5.3, 2026-12-14): a default
// session on MODEL (OM_EMU_MODEL), the body's movie control where REC needs one (MOVIE_CONTROL), REC, 2.5 s, REC.
// S-RELSEQ's observer at the function direct start (src/lab/camapp.mjs, the 'func' lines of its log) reads the ids
// the application starts; fact 'func_movie' (src/fw/facts.mjs funcMovie, the function name table's RECORDING_MOVIE
// row) is the one S-RELSEQ takes as the recording. Checked: every id started at either REC is func_movie, the first
// REC starts one, the recording runs (S-RELSEQ's recording_s) and the second REC ends it. The control against a pass
// without the rule: on a body whose table says 26 the ids are not E143's 27, which S-RELSEQ took before the rule
// (X: no recording then).
//   OM_EMU_MODEL=E137 node emu/test/test_movieid.mjs [counter|mark [MUTANT]]
// counter: movieCounterSession, the recording's seconds on the bodies of the fact movie_second (S-MOVLEFT's callback;
// docs/hle-gaps/4.3.md 4.3.77), every ported body but E143, E146 and E147: REC, a frame 0.8 s into each of its first
// five seconds, REC. Checked: the movie module's recorded time goes up by 600 (1/600 s) and its time left down by one
// each second; on a body whose recording screen has a counter (COUNTER_BODIES) the GUI asks the movie time query while
// recording and between two of the frames the counter's box changes and nothing else does; on the others the GUI asks
// nothing and no pixel changes; after the second REC the recorded time stands, the time left is the first second's
// again and the counter's box does not change. The control is the mutant no-movframes: no second counted, the box as
// it was. The bodies whose blank store's movie mode has no rate (time left 0, docs/hle-gaps/4.8.md 4.8.5) get another
// movie mode by the firmware's own property set first (COUNTER_MODE).
// mark: movieMarkSession, the recording screen with the mode dial at Movie (S-RELSEQ's callbacks in the native order
// there, src/lab/camapp.mjs MOVIE_START_DIAL; docs/model-survey.md finding 179): the dial to the position the build names
// MOVIE, REC, REC. Checked: the red REC mark is on the display 1.5 s and 2.5 s into the recording, not before it and
// not after the second REC, and on E139 the counter's box changes between the two. The control is the mutant
// no-moviestart, S-RELSEQ's one order for every position: no mark.
// The movie control a body's REC needs before it records (switch id and value: E139's mode dial at 2, as
// test_strict.mjs MOVIE, E145's at 0); a body not named starts the function at REC from its default session. On the
// E118 family, E125 and E130 S-RELSEQ's movie callbacks reach S-CPU2, whose ring descriptors and allow-listed function
// the rules ipiTables and levelFunc place (docs/hle-gaps/4.5.md 4.5.4). On E143, E146 and E147 the movie runs on
// S-TAKEPIC's native route, S-RELSEQ retired.
export const MOVIE_CONTROL = { E139: ['mode_dial', 2], E145: ['mode_dial', 0] };
// The keys that leave the date and time setting the start ends in on an unset clock (as test_storage.mjs START_PROMPT),
// where REC does nothing (X), and the key that closes E145's guide of the dial's movie position ("Start/stop movie
// recording."), which otherwise takes the first REC (X)
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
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
// (this session records at the default position; the dial's Movie is movieMarkSession's)
// The movie mode set where the default has no rate: a mode of the body's rate table; E125's mode 0 records a clip, whose
// screen draws its length in a ring and no counter (X)
const COUNTER_MODE = { E144: 0, E139: 0, E137: 0, E134: 0, E125: 2 };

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
    const in_box = ([x, y]) => box !== null && x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3];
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
    const f = [], words = [], lefts = [], t0 = ca.recording;
    idle_to(t0 + 0.8e9);
    queries = 0;
    for (let k = 0; k < 5; k++) { idle_to(t0 + (k + 0.8) * 1e9); f.push(frame()); words.push(word()); lefts.push(left()); }
    const polls = queries, standby = lefts[0];
    ok(standby > 60, `${tag}: the movie's time left in the recording's first second ${standby} s`);
    const d = f.slice(1).map((x, k) => changed(f[k], x));
    const say = d.map((px) => (px.length ? `${px.length} px in ${[0, 1].map((i) => Math.min(...px.map((p) => p[i])))}..${[0, 1].map((i) => Math.max(...px.map((p) => p[i])))}` : 'none')).join(', ');
    if (mutant === null) {
      ok(words.every((w, k) => w === 600 * k), `${tag}: the recorded time ${words} (1/600 s), one second more each second`);
      ok(lefts.every((v, k) => v === standby - k), `${tag}: the time left ${lefts}, from ${standby} one less each second`);
      if (box) ok(polls > 0 && d.every((px) => px.length > 0 && px.every(in_box)), `${tag}: the REC counter's box redrawn each second and nothing else: ${say}; ${polls} queries`);
      else ok(polls === 0 && d.every((px) => px.length === 0), `${tag}: no counter in the recording screen: ${say}; ${polls} queries`);
      ok(pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: S-MOVLEFT in use`);
    } else {
      ok(new Set(words).size === 1, `${tag}: the recorded time stands: ${words}`);
      ok(lefts.every((v) => v === standby), `${tag}: the time left stands: ${lefts}`);
      ok(d.every((px) => !px.some(in_box)), `${tag}: the counter's box as it was: ${say}`);
      ok(!pl.stand_ins_in_use().includes('S-MOVLEFT'), `${tag}: no S-MOVLEFT`);
    }
    press('rec', 1500);
    const w1 = word(), g1 = frame();
    ok(ca.recording === null, `${tag}: REC again ends the recording`);
    ok(mutant !== null || w1 >= words[4], `${tag}: the recorded time after the stop ${w1}`);
    idle(2500);
    const g2 = frame();
    ok(word() === w1 && left() === standby, `${tag}: 2.5 s later the recorded time ${w1} -> ${word()}, the time left ${left()} of ${standby}`);
    ok(!changed(g1, g2).some(in_box), `${tag}: the counter's box does not change after the stop`);
    return { checks, bad, say: `${say}; ${polls} queries in 4 s, time left ${lefts} then ${left()}` };
  } catch (e) {
    bad.push(`${tag} movie counter session: ${e.stack ?? e}`);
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
    if (want === 26) ok(![...f1, ...f2].includes(27), `${MODEL} control: no function 27 (E143's RECORDING_MOVIE) started: ${f1} ${f2}`);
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
  const [part, mutant = null] = process.argv.slice(2), counter = part === 'counter', mark = part === 'mark';
  const r = counter ? await movieCounterSession(mutant) : mark ? await movieMarkSession(mutant) : await movieIdSession();
  console.log(`${counter || mark ? `the recording's ${counter ? 'seconds' : 'mark at Movie'}${mutant ? ` (${mutant})` : ''}` : 'RECORDING_MOVIE\'s id'} on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  if (process.env.OM_EMU_SAY) console.log('  ', r.say);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
