// The creative dial (src/lab/play.mjs creative_dial: UI_IN's position switch 0x1906), in play on the process's model:
//   cdialSession  E147 (bin/test.mjs runs it in a child with OM_EMU_MODEL=E147): the dial starts at position 1, where
//                 the picture-mode family (setting 897) reads 901; turned through its five positions by the Player's
//                 inputs ({type: switch, value}) the family reads 988, 901, 898, 899, 900 (src/fw/models.mjs
//                 creative_dial) and the application opens the Picture Mode page at every position but 2; a step and a
//                 key press move it on, wrapping; /api/controls and the status show it wired with its labels; a
//                 session started with creative_dial 3 (the browser's ?creative_dial=3, web/args.mjs) reads 899 from the
//                 start, and the browser's ?creative_dial= empty or 'x' is refused, not position 0; turned to 3, the
//                 power lever off and the camera powered on again (control power), the new session starts at 3 and
//                 reads 899, its status naming the positions carried; a Player opened on the positions that off left
//                 (as bin/session.mjs's restart opens one) records them in its session.json (carried) and beside its
//                 session.jsonl (session.carried.json), and --replay of either log (Player.run) starts the dial at 3
//                 (899) again. Controls: with the mutant cdial-reversed (the
//                 entries in reverse order) position 0 sets the last entry's family, a position past the dial's last is
//                 refused, a control restart after the power-off is a fresh start at 1 (901), and the same replays with
//                 the carried field or the companion dropped start at 1 (901); a malformed carried record is refused,
//                 not taken. E143 (bin/test.mjs's
//                 process): the dial is not wired, and an input or a start position for it is refused with the reason;
//                 the mode dial and the Fn lever moved, the lever off and power on: both where they were (the status,
//                 the lever's bit, the firmware's dial index), and at their idle positions after a restart
//                 E122 (a child with OM_EMU_MODEL=E122; docs/model-survey.md finding 174): wired with its five
//                 labels, the start at 1; each position, turned to with no page open (OK closes the one before it),
//                 sets setting 906 to the id the build names for the label (src/fw/setnames.mjs: _MONOCHROME_CREATOR,
//                 _COLOR_CREATOR_2, _NEUTRAL, _ART, _COLOR_CREATOR; control: with cdial-reversed
//                 position 0 sets the last one's) and opens a page but at 2; a turn while a page is open sets
//                 nothing until OK closes it (as observed)
//   node emu/test/test_cdial.mjs              (OM_EMU_MODEL=E147 for the OM-3, E122 for the PEN-F)

const FAMILY = 897;                              // the picture-mode family the dial sets (src/fw/models.mjs creative_dial)
const FAMILY_E122 = 906;                         // the same on E122

export async function cdialSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player, replayCarried } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { BY_ID, Tables } = await import('../src/lab/play.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const { playerArgs } = await import('../web/args.mjs');
  const rom = loadImage();
  const env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (more = {}) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...more }, env);
    pl.open_session();
    pl.session.idle_slice(pl.session.lab.lab_time() + 1500e6);
    return pl;
  };
  const throwsLike = (f, re) => { try { f(); return null; } catch (e) { return re.test(e.message) ? true : e.message; } };
  if (MODEL === 'E143') {
    const pl = open(), c = BY_ID.get('creative_dial');
    ok(c.status === 'not-wired' && /0x1906 is not in E143's UI_IN tables/.test(c.reason), `E143: the dial is not wired: ${c.status} ${c.reason}`);
    ok(throwsLike(() => pl.run_input({ type: 'switch', id: 'creative_dial', value: 0 }), /Creative dial: not wired/) === true, 'E143: an input refused with the reason');
    ok(!('creative_dial' in pl.session.status()), 'E143: the status has no creative dial');
    pl.close_session();
    ok(throwsLike(() => open({ creative_dial: 0 }), /--creative-dial: 0x1906 is not in E143's UI_IN tables/) === true, 'E143: a start position refused with the reason');
    // the mode dial and the Fn lever across the power lever's off and a power-on: where they were left
    const p2 = open(), s2 = () => p2.session;
    const { MODE_DIAL, MODE_DIAL_INDEX, mode_start } = await import('../src/lab/play.mjs');
    const md = (mode_start() + 3) % MODE_DIAL.positions.length, lever0 = s2().bit_of('lever');
    p2.run_input({ type: 'switch', id: 'mode_dial', value: md }); s2().idle_slice(s2().lab.lab_time() + 1000e6);
    p2.run_input({ type: 'switch', id: 'lever', value: 1 - lever0 }); s2().idle_slice(s2().lab.lab_time() + 1000e6);
    const dialIndex = () => s2().lab.sim.read(MODE_DIAL_INDEX, 1)[0], before = dialIndex();
    p2.power('off');
    p2.control({ type: 'control', op: 'power', value: 1 });
    s2().idle_slice(s2().lab.lab_time() + 1500e6);
    let st = s2().status();
    ok(st.mode_dial === md && s2().bit_of('lever') === 1 - lever0 && dialIndex() === before && JSON.stringify(st.carried) === JSON.stringify({ mode_dial: md, lever: 1 - lever0 }),
      `E143: power off and on: mode dial ${st.mode_dial} (want ${md}), lever bit ${s2().bit_of('lever')} (want ${1 - lever0}), the firmware's dial index ${dialIndex()} (before ${before}), carried ${JSON.stringify(st.carried)}`);
    p2.power('off');
    p2.control({ type: 'control', op: 'restart' });
    s2().idle_slice(s2().lab.lab_time() + 1500e6);
    st = s2().status();
    ok(st.mode_dial === mode_start() && s2().bit_of('lever') === lever0 && !('carried' in st), `E143 control: a restart after the off starts fresh: mode dial ${st.mode_dial}, lever ${s2().bit_of('lever')}, carried ${JSON.stringify(st.carried)}`);
    p2.close_session();
    return { checks, bad };
  }
  if (MODEL === 'E122') {
    const { settingNames } = await import('../host/setnames.mjs');
    const pl = open(), s = pl.session, c = BY_ID.get('creative_dial'), names = settingNames(MODEL).names, SHOOT = 0x0108;
    const NAMES = ['MONOCHROME_CREATOR', 'COLOR_CREATOR_2', 'NEUTRAL', 'ART', 'COLOR_CREATOR'].map((n) => `MODE_COLORTONE_DIAL_${n}`);
    s.idle_slice(s.lab.lab_time() + 2000e6);
    const idle = (ms) => { s.camapp.pump(); s.idle_slice(s.lab.lab_time() + ms * 1e6); };
    const turn = (value) => { pl.run_input({ type: 'switch', id: 'creative_dial', value }); idle(1500); };
    const close = () => { for (const action of ['down', 'up']) { pl.run_input({ type: 'key', id: 'ok', action }); idle(action === 'down' ? 100 : 1500); } };
    const family = () => s.get(FAMILY_E122), named = () => names[family()];
    ok(c.status === 'wired' && c.labels.join() === 'MONO,COLOR,NEUTRAL,ART,CRT' && s.status().creative_dial === 1 && named() === NAMES[1], `E122: the dial ${c.status} ${c.labels}, the start ${s.status().creative_dial} ${named()}`);
    for (const k of [0, 2, 3, 4, 1]) {
      turn(k);
      ok(named() === NAMES[k] && (s.lab.state() !== SHOOT) === (k !== 2), `E122: position ${k} (${c.labels[k]}): setting 906 ${family()} ${named()}, want ${NAMES[k]}; the GUI ${s.lab.state().toString(16)}`);
      if (s.lab.state() !== SHOOT) close();
      ok(s.lab.state() === SHOOT, `E122: back on the shooting screen after ${c.labels[k]}: ${s.lab.state().toString(16)}`);
    }
    turn(0); turn(3);
    const held = named();
    close();
    ok(held === NAMES[0] && named() === NAMES[3], `E122: a turn to ART with MONO's page open: ${held} until the page closes, then ${named()}`);
    // the mode dial's own index, the byte before the creative dial's (play.mjs MODE_DIAL_INDEX, E122 0xa1c5802c)
    const at = [1, 2, 1].map((value) => { const r = pl.run_input({ type: 'switch', id: 'mode_dial', value }); idle(1500); return r?.mode_dial_index; });
    ok(at.join() === '1,2,1', `E122: UI_IN's mode dial index after turns to 1, 2 and 1: ${at}`);
    pl.close_session();
    // control: the dial's entries in reverse order (the mutant cdial-reversed): position 0 sets the last entry's name,
    // which the check of position 0 above would refuse
    const pm = open({ x_mutant: 'cdial-reversed' }), sm = pm.session;
    sm.idle_slice(sm.lab.lab_time() + 2000e6);
    pm.run_input({ type: 'switch', id: 'creative_dial', value: 0 });
    sm.camapp.pump(); sm.idle_slice(sm.lab.lab_time() + 1500e6);
    ok(names[sm.get(FAMILY_E122)] === NAMES[4], `E122 control: with cdial-reversed position 0 sets ${names[sm.get(FAMILY_E122)]}, want the last entry's ${NAMES[4]} (not ${NAMES[0]})`);
    pm.close_session();
    return { checks, bad };
  }
  let pl = open();
  const s = () => pl.session;
  const c = BY_ID.get('creative_dial');
  ok(c.status === 'wired' && c.positions?.length === 5 && c.labels.join() === 'MONO,COLOR,position 2,ART,CRT', `${MODEL}: the dial wired with five positions: ${c.status} ${JSON.stringify(c.positions)} ${c.labels}`);
  const doc = new PlayApi(pl, { tables: Tables.of(rom) }).get({ headers: {} }, '/api/controls', {});
  const row = JSON.parse(new TextDecoder().decode(doc.body)).find((r) => r.id === 'creative_dial');
  ok(row?.status === 'wired' && row.uiin?.code === '0x1906' && row.labels?.length === 5, `/api/controls' row: ${JSON.stringify(row).slice(0, 300)}`);
  let st = s().status();
  ok(st.creative_dial === 1 && st.creative_dial_positions?.[1] === 'COLOR' && s().get(FAMILY) === 901, `the start: position ${st.creative_dial}, family ${s().get(FAMILY)}`);
  const turn = (inp) => {
    const rec = pl.run_input(inp);
    s().camapp.pump(); s().idle_slice(s().lab.lab_time() + 1000e6);
    return rec;
  };
  const want = [988, 901, 898, 899, 900];
  for (const k of [0, 1, 2, 3, 4]) {
    const rec = turn({ type: 'switch', id: 'creative_dial', value: k });
    st = s().status();
    const page = /DIRECT_PICTUREMODE/.test(st.gui_name);
    ok(s().get(FAMILY) === want[k] && st.creative_dial === k && rec?.position?.label === c.labels[k] && page === (k !== 2),
      `position ${k} (${c.labels[k]}): family ${s().get(FAMILY)}, want ${want[k]}; status ${st.creative_dial}; record ${JSON.stringify(rec?.position)}; screen ${st.gui_name}`);
  }
  turn({ type: 'switch', id: 'creative_dial', step: -1 });
  ok(s().cdial_index === 3 && s().get(FAMILY) === 899, `a step of -1 from 4: position ${s().cdial_index}, family ${s().get(FAMILY)}`);
  turn({ type: 'key', id: 'creative_dial', action: 'down' }); turn({ type: 'key', id: 'creative_dial', action: 'up' });
  turn({ type: 'switch', id: 'creative_dial', step: 2 });
  ok(s().cdial_index === 1 && s().get(FAMILY) === 901, `a key press (3 -> 4), then a step of 2 (wrapping to 1): position ${s().cdial_index}, family ${s().get(FAMILY)}`);
  ok(throwsLike(() => pl.run_input({ type: 'switch', id: 'creative_dial', value: 5 }), /Creative dial position 5: 0\.\.4/) === true, 'control: position 5 refused');
  pl.close_session();
  // the start position: 3 (ART) from the start, as the browser's ?creative_dial=3 gives it (web/args.mjs playerArgs)
  pl = open({ creative_dial: playerArgs({ creative_dial: '3' }).creative_dial });
  ok(s().status().creative_dial === 3 && s().get(FAMILY) === 899, `started at position 3: position ${s().status().creative_dial}, family ${s().get(FAMILY)}`);
  pl.close_session();
  ok(throwsLike(() => open({ creative_dial: 7 }), /--creative-dial 7: a position 0\.\.4/) === true, 'control: a start position past the last refused');
  // the browser's empty or malformed ?creative_dial= is refused as play.mjs's --creative-dial refuses it, not taken as
  // position 0
  for (const q of ['', 'x']) {
    const v = playerArgs({ creative_dial: q }).creative_dial;
    ok(throwsLike(() => open({ creative_dial: v }), /--creative-dial .*: a position 0\.\.4/) === true, `?creative_dial=${q} refused: ${JSON.stringify(v)}`);
  }
  // the power lever off and on: the dial stays at 3 while the camera is off, so the next start reads it (899)
  pl = open();
  turn({ type: 'switch', id: 'creative_dial', value: 3 });
  const turned = [s().status().creative_dial, s().get(FAMILY)];
  pl.power('off');
  pl.control({ type: 'control', op: 'power', value: 1 });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  st = s().status();
  ok(turned.join() === '3,899' && st.creative_dial === 3 && s().get(FAMILY) === 899 && st.carried?.creative_dial === 3 && st.carried.mode_dial === st.mode_dial,
    `turned to ${turned[0]} (family ${turned[1]}), power off and on: position ${st.creative_dial}, family ${s().get(FAMILY)}, carried ${JSON.stringify(st.carried)}`);
  // control: a restart is a fresh start, at position 1
  pl.power('off');
  pl.control({ type: 'control', op: 'restart' });
  s().idle_slice(s().lab.lab_time() + 1500e6);
  ok(s().status().creative_dial === 1 && s().get(FAMILY) === 901 && !('carried' in s().status()), `control: a restart after the off: position ${s().status().creative_dial}, family ${s().get(FAMILY)}`);
  pl.close_session();
  // a Player per power-on (bin/session.mjs's restart, host/session.mjs): the next one opened on the positions the off
  // left; its logs record them, and --replay of either log (Player.run's start) starts the dial there again
  pl = open();
  turn({ type: 'switch', id: 'creative_dial', value: 3 });
  pl.power('off');
  const left = pl.off_positions, files = new Map();
  const sink = (name, text) => files.set(name, (name.endsWith('.jsonl') ? files.get(name) ?? '' : '') + text);
  const p2 = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, { ...env, logSink: sink });
  p2.off_positions = left;
  p2.open_session();
  p2.session.idle_slice(p2.session.lab.lab_time() + 1500e6);
  const second = [p2.session.status().creative_dial, p2.session.get(FAMILY)];
  p2.close_session();
  p2.write_log();
  const logged = JSON.parse(files.get('session.json') ?? '{}');
  ok(second.join() === '3,899' && JSON.stringify(logged.carried) === JSON.stringify(left) && files.get('session.carried.json') === JSON.stringify(left),
    `the second Player: position ${second[0]}, family ${second[1]}; session.json carried ${JSON.stringify(logged.carried)}, session.carried.json ${files.get('session.carried.json')}, want ${JSON.stringify(left)}`);
  // --replay through Player.run (a quit queued behind the replay), the dial and the family read before its close
  const replay = (name, texts) => {
    const p = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, replay: `log/${name}` },
      { ...env, readReplay: (f) => { const k = f.split('/').at(-1); if (!texts.has(k)) throw Object.assign(new Error(`${f}: none`), { code: 'ENOENT' }); return texts.get(k); } });
    let got = null;
    const close = p.close_session.bind(p);
    p.close_session = () => {
      if (p.session !== null && got === null) { p.session.idle_slice(p.session.lab.lab_time() + 1500e6); got = [p.session.status().creative_dial, p.session.get(FAMILY)]; }
      close();
    };
    p.submit({ type: 'control', op: 'quit' });
    p.run();
    return got?.join() ?? 'none';
  };
  const { carried: _, ...dropped } = logged;
  const r = {
    json: replay('session.json', new Map([['session.json', files.get('session.json')]])),
    jsonl: replay('session.jsonl', new Map([['session.jsonl', files.get('session.jsonl') ?? ''], ['session.carried.json', files.get('session.carried.json')]])),
    json_dropped: replay('session.json', new Map([['session.json', JSON.stringify(dropped)]])),
    jsonl_alone: replay('session.jsonl', new Map([['session.jsonl', files.get('session.jsonl') ?? '']])),
  };
  ok(r.json === '3,899' && r.jsonl === '3,899', `--replay of the second Player's logs: session.json ${r.json}, session.jsonl ${r.jsonl}; want 3,899`);
  ok(r.json_dropped === '1,901' && r.jsonl_alone === '1,901', `control: the replays without the record start at the idle position: session.json without carried ${r.json_dropped}, session.jsonl alone ${r.jsonl_alone}; want 1,901`);
  ok(throwsLike(() => replayCarried('s.json', JSON.stringify({ carried: { mode_dial: 2, creative_dial: '3' } }), null), /its carried field .*integers/) === true &&
    throwsLike(() => replayCarried('s.jsonl', '', () => '[2]'), /s\.carried\.json .*integers/) === true,
    'control: a malformed carried record refused');
  // control: the dial's entries taken in reverse order (the mutant cdial-reversed): position 0 sets the last entry's
  // family, which the check above would refuse
  pl = open({ x_mutant: 'cdial-reversed' });
  turn({ type: 'switch', id: 'creative_dial', value: 0 });
  ok(s().get(FAMILY) === 900, `control: with cdial-reversed position 0 sets the family to ${s().get(FAMILY)}, want the last entry's 900 (not 988)`);
  pl.close_session();
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await cdialSession();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`creative dial (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
