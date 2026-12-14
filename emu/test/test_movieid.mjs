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
// test_strict.mjs MOVIE); a body not named starts the function at REC from its default session (X: E118, E120, E122,
// E125, E130, E134, E137, E140, E142, E144, E148). It passes on E134, E137, E139, E140, E142, E144 and E148 (X,
// 2026-12-14). On the E118 family, E125 and E130 S-RELSEQ's movie callbacks stop the session in S-CPU2, whose ring
// read faults at a wild address (X; I: the port's place of E143's descriptors 0x60092cd4 is not word-aligned there,
// E118 0x6009e555, E125 0x6007d197; docs/hle-gaps/4.5.md 4.5.3). On E143, E146 and E147 the movie runs on S-TAKEPIC's native route, S-RELSEQ retired.
export const MOVIE_CONTROL = { E139: ['mode_dial', 2] };
// the bodies test.mjs runs it on: E137 (26, the body docs/model-survey.md read as 90), E142 (26) and E134 (27)
export const MOVIE_ID_BODIES = ['E137', 'E142', 'E134'];

export async function movieIdSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, fact } = await import('../src/fw/model.mjs');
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
    idle(1500);
    const control = MOVIE_CONTROL[MODEL];
    if (control) { pl.run_input({ type: 'switch', id: control[0], value: control[1] }); idle(1500); }
    drain();
    rec(); idle(2500);
    const l1 = drain(), rec1 = ca.status().recording_s;
    rec(); idle(1500);
    const l2 = drain(), rec2 = ca.status().recording_s;
    const f1 = funcs(l1), f2 = funcs(l2);
    ok(f1.length >= 1 && [...f1, ...f2].every((f) => f === want), `${MODEL}: REC starts function ${want} (fact func_movie): functions ${f1} then ${f2}`);
    ok(rec1 >= 1.5 && rec2 === null, `${MODEL}: REC starts S-RELSEQ's recording (${rec1} s) and REC again ends it (${rec2})`);
    if (want === 26) ok(![...f1, ...f2].includes(27), `${MODEL} control: no function 27 (E143's RECORDING_MOVIE) started: ${f1} ${f2}`);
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
