// Whether S1 runs an AF under control camapp 1 on the bodies before the OM-1 (docs/model-survey.md finding 200; fact
// half_af, src/fw/facts.mjs halfAf and halfAfLock; src/lab/camapp.mjs HALF_AF), the body of OM_EMU_MODEL:
//   halfAfSession  the blank store's settings that decide (AT_START: MODE_LOCK_SAF and MODE_LOCK_CAF, with
//               MODE_HALF_RELEASE_AF on E144 and E139; E148's MODE_HALF_RELEASE_AF_SAF and _CAF) and S-RELSEQ's
//               callbacks at S1 in S-AF: START_FOCUS and END_FOCUS where the test asks for the AF, none on E134. Then
//               the setting that turns the answer (E134's MODE_LOCK_SAF to 0, mode 1; the twelve's to 2, mode 3; the
//               half release to 0 on the others), S1 again, the setting back and S1 a third time; S1 in C-AF, then
//               with C-AF's own setting turned and S-AF's as it is, which would give the other answer (C_AF; the TGs'
//               MODE_FOCUS has no C-AF of that value), and in MF: none on every body.
//               Control: without the fact, the lab before the rule, S1 posts both where the test asks for none.
//   node emu/test/test_halfaf.mjs       (OM_EMU_MODEL=E134, or any body but E143, E146 and E147)
const J = JSON.stringify;
const LATE = [2, 3, 1], EARLY = [0, 1];                                           // (X: the values of a blank store)
export const AT_START = { E148: [1, 1], E144: LATE, E139: LATE, E134: [2, 3],
  ...Object.fromEntries(['E137', 'E125', 'E142', 'E140', 'E130', 'E133', 'E129', 'E132', 'E145', 'E118', 'E120', 'E122'].map((m) => [m, EARLY])) };
// S1 in C-AF with a setting of its own turned: [the setting's key in the fact, the value, whether the AF runs] in order.
// On E144 and E139 the half release goes first: with it at 1 every mode runs the AF
const C_AF = { E134: [['lock_caf', 0, true]], E148: [['caf', 0, false]], E144: [['half', 0, false], ['lock_caf', 0, true]], E139: [['half', 0, false], ['lock_caf', 0, true]] },
  C_AF_EARLY = [['lock_caf', 2, false]];
const POSTED = ['START_FOCUS(0)', 'END_FOCUS(1)'], FOCUS_CAF = 1, FOCUS_MF = 2;     // (the store's MODE_FOCUS: the property's 2 and 1)

export async function halfAfSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs'), { FACTS } = await import('../src/fw/ports.mjs');
  const want = AT_START[MODEL], f = FACTS[MODEL]?.half_af;
  if (!want || !f) { ok(false, `${MODEL}: ${want ? 'no half_af fact' : 'not a body of this test'}`); return { checks, bad }; }
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs'), { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { API_SET } = await import('../src/lab/menu.mjs'), { setGroup } = await import('./test_seqframes.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  try {
    pl.open_session();
    if (pl.phase !== 'running') throw new Error(`the open: ${pl.phase} ${pl.error?.message ?? ''}`);
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    // MODE_FOCUS and the lock settings are groups, whose setter takes the address of a record; the half release is not
    const set = (id, v) => {
      if ([f.prop, f.lock_saf, f.lock_caf].includes(id)) setGroup(s, id, v); else { lab.call(API_SET, { d0: id, d1: v }, null, null, 50000000); s.settle('the test\'s setting'); }
      ca.pump(); idle(300);
      if (lab.get(id) !== v) throw new Error(`the setting ${id} reads ${lab.get(id)}, not ${v}`);
    };
    // S1 down and up: what S-RELSEQ says it posted at the press, and whether it took it as an AF
    const press = () => {
      const { camapp } = s.key('s1', 'down');
      ca.pump();
      const af = ca.s1_af, posts = camapp.filter(([k]) => k === 'cbs').map(([, d]) => d).filter((d) => /^(START|END)_FOCUS\(/.test(d));
      idle(500); s.key('s1', 'up'); ca.pump(); idle(600);
      return { af, posts };
    };
    idle(1500);
    press();                                                                      // (a clock warning takes the first)
    const ids = f.lock_saf === undefined ? [f.saf, f.caf] : [f.lock_saf, f.lock_caf, ...(f.half === undefined ? [] : [f.half])];
    const got = ids.map((id) => lab.get(id)), runs = MODEL !== 'E134';
    ok(J(got) === J(want) && lab.get(f.prop) === 0, `${MODEL}: the settings ${ids} on a blank store ${got} (want ${want}), MODE_FOCUS ${lab.get(f.prop)} (want 0, S-AF)`);
    const is = (r, on) => r.af === on && J(r.posts) === J(on ? POSTED : []);
    const first = press();
    ok(is(first, runs), `${MODEL}: S1 as the store starts: ${J(first)} (want ${runs ? 'both focus callbacks' : 'none'})`);
    // the control, where the test asks for none
    const control = () => {
      const fact = FACTS[MODEL].half_af;
      delete FACTS[MODEL].half_af;
      try { const r = press(); ok(is(r, true), `${MODEL}, control: without the fact S1 posts both: ${J(r)}`); } finally { FACTS[MODEL].half_af = fact; }
    };
    const id = f.half ?? f.lock_saf ?? f.saf, old = lab.get(id), to = id === f.lock_saf && runs ? 2 : 0;
    set(id, to);
    const second = press();
    ok(is(second, !runs), `${MODEL}: S1 with the setting ${id} at ${lab.get(id)}: ${J(second)} (want ${runs ? 'none' : 'both focus callbacks'})`);
    if (runs) { control(); set(id, old); } else { set(id, old); control(); }
    const third = press();
    ok(is(third, runs), `${MODEL}: S1 with the setting ${id} back at ${lab.get(id)}: ${J(third)} (want ${runs ? 'both focus callbacks' : 'none'})`);
    if (!['E129', 'E132', 'E145'].includes(MODEL)) {
      set(f.prop, FOCUS_CAF);
      const caf = press();
      ok(is(caf, runs), `${MODEL}: S1 in C-AF: ${J(caf)} (want ${runs ? 'both focus callbacks' : 'none'})`);
      const turned = (C_AF[MODEL] ?? C_AF_EARLY).map(([k, v, on]) => [k, v, on, lab.get(f[k])]);
      for (const [k, v, on] of turned) {
        set(f[k], v);
        const r = press();
        ok(is(r, on), `${MODEL}: S1 in C-AF with ${k} (${f[k]}) at ${v}: ${J(r)} (want ${on ? 'both focus callbacks' : 'none'})`);
      }
      for (const [k, , , was] of turned) set(f[k], was);
    }
    set(f.prop, FOCUS_MF);
    const mf = press();
    ok(is(mf, false), `${MODEL}: S1 in MF: ${J(mf)} (want none)`);
  } catch (e) { ok(false, `${MODEL}: ${String(e?.stack ?? e).slice(0, 700)}`); }
  try { pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await halfAfSession();
  console.log(`S1's AF by the focus mode before the OM-1: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((b) => console.log('  ', b));
  process.exitCode = r.bad.length ? 1 : 0;
}
