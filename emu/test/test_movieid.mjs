// RECORDING_MOVIE's function direct id on the body's build (docs/hle-gaps/4.5.md 4.5.3, 2026-12-14): a default
// session on MODEL (OM_EMU_MODEL), the body's movie control where REC needs one (MOVIE_CONTROL), REC, 2.5 s, REC.
// S-RELSEQ's observer at the function direct start (src/lab/camapp.mjs, the 'func' lines of its log) reads the ids
// the application starts; fact 'func_movie' (src/fw/facts.mjs funcMovie, the function name table's RECORDING_MOVIE
// row) is the one S-RELSEQ takes as the recording. Checked: every id started at either REC is func_movie, the first
// REC starts one, the recording runs (S-RELSEQ's recording_s) and the second REC ends it. The control against a pass
// without the rule: on a body whose table says 26 the ids are not E143's 27, which S-RELSEQ took before the rule
// (X: no recording then).
//   OM_EMU_MODEL=E137 node emu/test/test_movieid.mjs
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
  const r = await movieIdSession();
  console.log(`RECORDING_MOVIE's id on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
