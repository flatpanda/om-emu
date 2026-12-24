// The PEN-F's exposure compensation dial as a player input (src/lab/play.mjs comp_dial: UI_IN's position switch
// 0x1905; docs/model-survey.md finding 174), in play on the process's model:
//   compdialSession  E122 (bin/test.mjs runs it in a child with OM_EMU_MODEL=E122): the dial wired with 19 positions,
//                    /api/controls' row; the session starts at position 9, 0.0 EV: setting 2 (the exposure
//                    compensation, 1/256 EV) 0 and the live view's plan E118's for the scene (Tv 2051, Av 1276). Each
//                    position sets setting 2 to its label's EV natively and the plan's Tv + Av follows by it, each
//                    position draws a frame of its own; a step and a key press move it on; position 19 is refused.
//                    Moved to 3 and the power lever off and on, the new session starts at 3 with setting 2 at +2.0 EV;
//                    a restart starts at 0.0. Negative control: started at the lab's default idle position, the second,
//                    setting 2 reads +2.7 EV, as in every E122 session before 2026-12-23. E143 (bin/test.mjs's process):
//                    the dial is not wired and an input for it is refused with the reason
//   node emu/test/test_compdial.mjs              (OM_EMU_MODEL=E122 for the PEN-F)
const EXPREV = 2, CENTRE = 9, N = 19, PLAN = { tv: 2051, av: 1276 };

export async function compdialSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { BY_ID, Tables, SWITCH_IDLE_POSITION } = await import('../src/lab/play.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const rom = loadImage(), env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (positions = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
    if (positions) pl.off_positions = positions;
    pl.open_session();
    pl.session.idle_slice(pl.session.lab.lab_time() + 2500e6);
    return pl;
  };
  const refused = (f, re) => { try { f(); return 'taken'; } catch (e) { return re.test(e.message) ? true : e.message; } };
  const c = BY_ID.get('comp_dial');
  let pl = open();
  const s = () => pl.session, ev = () => s().get(EXPREV) | 0;
  if (MODEL !== 'E122') {
    ok(c.status === 'not-wired' && c.reason === `0x1905 is not in ${MODEL}'s UI_IN tables`, `${MODEL}: the dial is not wired: ${c.status} ${c.reason}`);
    ok(refused(() => pl.run_input({ type: 'switch', id: 'comp_dial', value: 0 }), /Exposure compensation dial: not wired/) === true, `${MODEL}: an input refused with the reason`);
    ok(!('comp_dial' in s().status()) && !('comp_dial' in s().positions()), `${MODEL}: neither the status nor the carried positions name it`);
    pl.close_session();
    return { checks, bad };
  }
  const turn = (inp) => { const rec = pl.run_input(inp); s().camapp.pump(); s().idle_slice(s().lab.lab_time() + 700e6); return rec; };
  const frame = () => createHash('sha256').update(s().frame('boundary', true)[2]).digest('hex');
  ok(c.status === 'wired' && c.positions?.length === N && c.labels.length === N, `the dial wired with ${N} positions: ${c.status} ${c.positions?.length} ${c.labels}`);
  const row = JSON.parse(new TextDecoder().decode(new PlayApi(pl, { tables: Tables.of(rom) }).get({ headers: {} }, '/api/controls', {}).body)).find((r) => r.id === 'comp_dial');
  ok(row?.status === 'wired' && row.uiin?.code === '0x1905' && row.labels?.length === N, `/api/controls' row: ${JSON.stringify(row).slice(0, 300)}`);
  const st = s().status(), startLabel = st.comp_dial_positions?.[st.comp_dial];
  ok(st.comp_dial === CENTRE && startLabel === '0.0' && ev() === 0, `the start: position ${st.comp_dial} (${startLabel}), setting 2 ${ev()}`);
  // the frames without the live view, whose picture follows the exposure by itself
  const at0 = s().positions(), frames = [];
  for (let k = 0; k < N; k++) {
    const rec = turn({ type: 'switch', id: 'comp_dial', value: k }), want = Math.trunc(Number(c.labels[k]) * 3 + (k < CENTRE ? 0.5 : k > CENTRE ? -0.5 : 0));
    ok(ev() === Math.trunc((want * 256) / 3) && want === CENTRE - k && rec?.position?.label === c.labels[k] && rec?.uiin?.some((x) => x.code === '0x02021905'),
      `position ${k} (${c.labels[k]}): setting 2 ${ev()}, want ${Math.trunc((want * 256) / 3)}; record ${JSON.stringify(rec?.position)}`);
    frames.push(frame());
  }
  turn({ type: 'switch', id: 'comp_dial', value: CENTRE });
  ok(new Set(frames).size === N && frame() === frames[CENTRE], `each position draws a frame of its own (${new Set(frames).size} of ${N}), ${CENTRE} the same one again: ${frame() === frames[CENTRE]}`);
  turn({ type: 'scene', change: { liveview: true } });
  for (const k of [0, 6, CENTRE, 12, N - 1]) {
    turn({ type: 'switch', id: 'comp_dial', value: k });
    const p = s().camapp.expose(), off = PLAN.tv + PLAN.av - p.tv - p.av;
    ok(Math.abs(off - ev()) <= 2 && (k !== CENTRE || (p.tv === PLAN.tv && p.av === PLAN.av)), `position ${k} (${c.labels[k]}): the plan Tv ${p.tv} Av ${p.av}, ${off} over the centre's, setting 2 ${ev()}`);
  }
  turn({ type: 'switch', id: 'comp_dial', value: 4 });
  turn({ type: 'switch', id: 'comp_dial', step: -2 });
  turn({ type: 'key', id: 'comp_dial', action: 'down' }); turn({ type: 'key', id: 'comp_dial', action: 'up' });
  ok(s().posswitch_at.get('comp_dial') === 3 && ev() === 512, `a step of -2 from 4 and a key press: position ${s().posswitch_at.get('comp_dial')}, setting 2 ${ev()}`);
  ok(refused(() => pl.run_input({ type: 'switch', id: 'comp_dial', value: N }), /Exposure compensation dial position 19: 0\.\.18/) === true, `control: position ${N} refused`);
  pl.power('off');
  const left = pl.off_positions;
  pl.control({ type: 'control', op: 'power', value: 1 });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(left?.comp_dial === 3 && s().status().comp_dial === 3 && ev() === 512, `the power off and on: left ${JSON.stringify(left)}, position ${s().status().comp_dial}, setting 2 ${ev()}`);
  pl.power('off');
  pl.control({ type: 'control', op: 'restart' });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(s().status().comp_dial === CENTRE && ev() === 0, `a restart: position ${s().status().comp_dial}, setting 2 ${ev()}`);
  pl.close_session();
  // the control: a start with the dial at the lab's default idle position, the second, where every session stood
  pl = open({ ...at0, comp_dial: SWITCH_IDLE_POSITION });
  ok(s().posswitch_at.get('comp_dial') === SWITCH_IDLE_POSITION && ev() === 682, `control: a start at position ${s().posswitch_at.get('comp_dial')}: setting 2 ${ev()} (+2.7 EV expected)`);
  pl.close_session();
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await compdialSession();
  console.log(`the compensation dial: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
