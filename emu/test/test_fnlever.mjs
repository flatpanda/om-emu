// The Fn lever and the AF mode in the default session (docs/hle-gaps/4.3a.md 4.3.8; E143, control camapp 1):
//   fnLeverSession  the idle image has the lever at API_LEVER_SW_1 (the lever read 0), the factory lever function
//                  (MODE_LEVER_SWITCH_TYPE 4) and MODE_AF_CHANGE 0, the S-AF bank; S-SEQSTANDBY answers
//                  OlyHfwOpeShoot's standby gate from the start, and only the gate (the lab's own call of the phase
//                  query reads 100).
//                  S1 in S-AF posts START_FOCUS, END_FOCUS(1) and the AF lock, and S-SCENE's lens focuses; the lever
//                  to API_LEVER_SW_2 writes MODE_AF_CHANGE 1 and the property MODE_FOCUS reads 1, MF; S1 then posts no
//                  focus callback, sets READY's and READY_FINISH's bits with no isFocus, uploads no AF OSD and leaves
//                  the lens where it is, and S2 takes its picture; with S1 held the gate refuses the lever (the
//                  sequence is not in standby) and after the release the next change is taken; back in S-AF with the
//                  half-press AF off (MODE_HALF_RELEASE_AF_SAF 0) S1 posts none either; with the mode dial at M the
//                  gate's third caller, getShutterSpeedLimit, gets the standby answer
//   fnLeverSequenceSession  the evidence S-RELSEQ's rule rests on, in the firmware's own sequence (control camapp 3,
//                  after a menu pass, where S1 reaches READY): at API_LEVER_SW_2 READY's entry runs the StartFocus
//                  sender, which builds no evTraResShtStartFocus (TRA 1323); at API_LEVER_SW_1 it builds one; the
//                  lever's change to API_LEVER_SW_2 sends the focus mode change's transactions, the ones camapp 1's
//                  lever sends to S-TRAACK
//   fnLeverUnits   (firmware-free, bin/test-pure.mjs) HALF_AF's rule on a stub lab, every branch of the sequence parts'
//                  test 0x50ccef3c: S-AF with MODE_HALF_RELEASE_AF_SAF, the store's MODE_FOCUS 11 or 12 with
//                  MODE_START_STAR_AF, C-AF with MODE_HALF_RELEASE_AF_CAF, MF and any other mode, with E143's ids and
//                  with E146's and E147's (src/fw/ports.mjs FACTS half_af, the rule halfAf's reads; E147's settings
//                  1961, 1962 and 2120, docs/hle-gaps/4.1.md 4.1.24), and a body without them (every S1 an AF); the AF
//                  lock mode of the bodies before E148 with E134's and E139's ids (docs/model-survey.md finding 200):
//                  each value of the two lock settings and of the starry sky AF's, the half release setting, MF;
//                  S-SEQSTANDBY's rest test (no shutter stage held, no release callback pending, no recording)
//   node emu/test/test_fnlever.mjs [lever|sequence|units]
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// The lever read (OlyHfwOpeCamCom 0x50abdd4b: 0 API_LEVER_SW_1, 1 API_LEVER_SW_2), the property getter and the
// shooting phase query; the returns of the standby gate's three calls (d0 the gate's answer): the two forms of
// Shooting::setFocusModeChange and OlyHfwLowApiWrap::getShutterSpeedLimit (D)
const LEVER_READ = 0x50ABDD4B, PROP_GET = 0x503EE3BF, SHOOT_PHASE = 0x50AB57E9;
const GATE_FOCUS = 0x50ADFBE1, GATE_FOCUS_2 = 0x50ADFB53, GATE_SHUTTER = 0x50AC4799;
// the settings (the names are the resource block's): the lever's function and the AF bank it selects, the two banks'
// still focus modes, the focus mode in use (the property reads the store's 0 as 0, S-AF, and its 2 as 1, MF: X), the
// half-press AF of S-AF
const LEVER_TYPE = 534, AF_CHANGE = 535, FOCUS_STILL = 289, FOCUS_CHANGE_STILL = 536, FOCUS = 25, HALF_AF_SAF = 1933;
const LEVER_MODE2 = 4, STORE_SAF = 0, STORE_MF = 2, PROP_SAF = 0, PROP_MF = 1;
// the shared take status's word 0 (getter 0x50ab5716) and the take information's isFocus (camapp.mjs TAKE_STATUS_SET)
const TAKE_STATUS_GET = 0x50AB5716, TAKE_IS_FOCUS = 0x62AF6E28, SEQ_READY = 2, SEQ_READY_FINISH = 4;
// the distance of S-SCENE's chart, put nearer than its preset's, and one set by hand
const CHART_M = 1.5, HAND_M = 5;
// the sequence parts' StartFocus sender, the builder of TRA 1323 it calls where its test passes, READY's phase and
// the phase after it once S-TAKERDY's take-ready event (794) is taken there, which S1 down reaches in camapp 3 since
// S-TAKERDY (X: 102 with S-TAKERDY off; docs/hle-gaps/4.1.md 4.1.12)
const START_FOCUS_SENDER = 0x50CAD835, BUILD_1323 = 0x50AF2775, PHASE_READY = 102, PHASE_TAKE_READY = 103;
// The transaction exec's two entries (camapp.mjs TRA_EXEC_CALLS / CALL: a1 the request, its id at +4) and what a
// change of the focus mode sends through them (X): 974, then OlyHfwOpeShoot::setAelState's 958 and 1515 (returns
// 0x50adf18c, 0x50adf209), endMfAssist's 955 (0x50ad7c3b) and 974 again; 944 is the histogram's, about five a second,
// and 994 OlyHfwUserSettingManager's own from task 162, which only the HLS components' sessions send
const TRA_EXEC = [0x50AF7CB9, 0x50AF7CBE], TRA_HIST = 944, TRA_USER_SETTING = 994, FOCUS_CHANGE_TRAS = [974, 958, 1515, 955, 974];

async function setup() {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  return (camapp3) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1' }, env);
    pl.camapp_components = camapp3; pl.camapp_native_tra = camapp3;
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const call = (fn, regs = {}) => lab.call(fn, regs, null, null, 2000000).d0;
    // a key action as the player runs it: the session's step, then S-SCENE's; [the step's camapp log, the scene's
    // record]
    const key = (id, action) => { const rec = s.key(id, action); const sc = s.scene_key(id, action); s.camapp.pump(); return [rec.camapp.map(([k, d]) => `${k}: ${d}`), sc]; };
    const lever = (v) => { s.switch_input('lever', v); s.camapp.pump(); idle(1000); };
    // the transactions handed to the exec, but the histogram's and the user setting manager's own
    const tras = [];
    for (const pc of TRA_EXEC) lab.wrap(pc, (prev) => (h, r) => { tras.push(lab.sim.u32((r.a1 >>> 0) + 4) & 0xFFFF); prev(h, r); });
    const sent = () => tras.splice(0).filter((id) => id !== TRA_HIST && id !== TRA_USER_SETTING);
    return { pl, s, lab, idle, call, key, lever, sent };
  };
}

export async function fnLeverSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  if (!ON_LAB_MODEL) return { checks, bad };                       // the lever's idle state and the stand-in are E143's
  const open = await setup(), { pl, s, lab, idle, call, key, lever, sent } = open(false);
  try {
    const gates = [];
    for (const [pc, name] of [[GATE_FOCUS, 'focus'], [GATE_FOCUS_2, 'focus2'], [GATE_SHUTTER, 'shutter']]) lab.observe(pc, (l, r) => gates.push(`${name} ${r.d0}`), `obs-gate-${name}`);
    const focus = () => [lab.get(AF_CHANGE), lab.get(FOCUS), call(PROP_GET, { d0: FOCUS })];
    const take = () => [call(TAKE_STATUS_GET, { d0: 0 }) & (SEQ_READY | SEQ_READY_FINISH), lab.sim.u32(TAKE_IS_FOCUS)];
    const cbs = (log) => log.filter((l) => /^(cbs|afosd): /.test(l));
    idle(2000);
    // the start
    const st = s.status(), used0 = pl.stand_ins_in_use();
    ok(st.bits.lever === 1 && call(LEVER_READ) === 0 && lab.get(LEVER_TYPE) === LEVER_MODE2 && lab.get(FOCUS_STILL) === STORE_SAF && lab.get(FOCUS_CHANGE_STILL) === STORE_MF,
      `the start: the lever's bit ${st.bits.lever}, read as ${call(LEVER_READ)} (want 0, API_LEVER_SW_1), the lever function ${lab.get(LEVER_TYPE)}, the banks' still focus modes ${lab.get(FOCUS_STILL)} and ${lab.get(FOCUS_CHANGE_STILL)} (want ${STORE_SAF}, ${STORE_MF})`);
    ok(focus().join() === `0,${STORE_SAF},${PROP_SAF}` && used0.includes('S-SEQSTANDBY') && s.camapp.standby_answers >= 1 && call(SHOOT_PHASE) === 100,
      `the start: MODE_AF_CHANGE, MODE_FOCUS and its property ${focus()} (S-AF); S-SEQSTANDBY listed ${used0.includes('S-SEQSTANDBY')} after ${s.camapp.standby_answers} answer(s) at the gate; the lab's own phase query ${call(SHOOT_PHASE)} (want 100: not the gate's call)`);
    // S1 in S-AF, S-SCENE's live view on
    s.scene_input({ liveview: true });
    s.scene_input({ preset: 'chart', layer: { index: 0, depth_m: CHART_M }, aperture: 1.2, mode: 'manual', focus_m: HAND_M });
    idle(100);
    let [log, sc] = key('s1', 'down');
    ok(cbs(log).join('|') === 'cbs: START_FOCUS(0)|cbs: END_FOCUS(1)|cbs: AF_LOCK(1)|afosd: indicator 1, 1 frame(s)' && take().join() === '6,1'
      && sc?.af === 'ok' && s.scene.lens.focus_m === CHART_M && s.camapp.s1_af === true,
      `S-AF, S1 down: ${JSON.stringify(cbs(log))}; READY | READY_FINISH and isFocus ${take()} (want 6,1); S-SCENE ${JSON.stringify(sc)}, the lens at ${s.scene.lens.focus_m} m (want ${CHART_M})`);
    [log] = key('s1', 'up');
    ok(cbs(log).join('|') === 'cbs: AF_LOCK(0)|afosd: indicator 0, 0 frame(s)' && take().join() === '0,0', `S-AF, S1 up: ${JSON.stringify(cbs(log))}, the bits and isFocus ${take()}`);
    idle(300);
    // the lever to API_LEVER_SW_2: MF
    let n = gates.length;
    sent();
    lever(0);
    const tras2 = sent();
    ok(call(LEVER_READ) === 1 && focus().join() === `1,${STORE_MF},${PROP_MF}` && gates.slice(n).join() === 'focus 1' && tras2.join() === FOCUS_CHANGE_TRAS.join(),
      `the lever to input 0: read as ${call(LEVER_READ)} (API_LEVER_SW_2), MODE_AF_CHANGE, MODE_FOCUS and its property ${focus()} (want 1,${STORE_MF},${PROP_MF}: MF), the gate's calls ${gates.slice(n)}, the transactions ${tras2} (want ${FOCUS_CHANGE_TRAS})`);
    // S1 and S2 in MF: the lens was set by hand
    s.scene_input({ focus_m: HAND_M });
    const images = s.camapp.images.length;
    [log, sc] = key('s1', 'down');
    ok(cbs(log).join('|') === 'cbs: S1 with no half-press AF (the focus mode): no START_FOCUS, no END_FOCUS' && take().join() === '6,0'
      && sc?.half_af === false && s.scene.lens.focus_m === HAND_M && s.camapp.s1_af === false && s.camapp.af_stage === 'finish',
      `MF, S1 down: ${JSON.stringify(cbs(log))}; READY | READY_FINISH and isFocus ${take()} (want 6,0); S-SCENE ${JSON.stringify(sc)}, the lens at ${s.scene.lens.focus_m} m (want ${HAND_M}, as set)`);
    idle(300);
    // the lever while S1 is held: the sequence is not in standby, the gate refuses and MODE_AF_CHANGE stays
    n = gates.length;
    lever(1);
    ok(call(LEVER_READ) === 0 && lab.get(AF_CHANGE) === 1 && gates.slice(n).join() === 'focus 0', `the lever back with S1 held: read as ${call(LEVER_READ)}, MODE_AF_CHANGE ${lab.get(AF_CHANGE)} (want 1, refused), the gate ${gates.slice(n)}`);
    lever(0);
    [log] = key('s2', 'down');
    const shot = cbs(log).join('|');
    idle(100);
    key('s2', 'up');
    [log] = key('s1', 'up');
    idle(1200);
    const cap = s.scene.captures.at(-1);
    ok(/START_SHOOTING_PICTURE\(0\).*START_EXPOSE\(0\)/.test(shot) && s.camapp.images.length === images + 1 && cap?.focus_m === HAND_M && cbs(log).length === 0 && take().join() === '0,0'
      && s.camapp.s1_af === null && s.status().gui === st.gui,
      `MF, S2: ${shot}; ${s.camapp.images.length - images} picture(s), the capture's focus ${cap?.focus_m} m; S1 up: ${JSON.stringify(cbs(log))} (want none), the bits and isFocus ${take()}; the GUI back at ${s.status().gui}`);
    // after the release the lever is taken again
    n = gates.length;
    lever(1);
    ok(focus().join() === `0,${STORE_SAF},${PROP_SAF}` && gates.slice(n).join() === 'focus 1', `the lever to input 1 after the release: ${focus()} (want 0,${STORE_SAF},${PROP_SAF}: S-AF), the gate ${gates.slice(n)}`);
    // S-AF with the half-press AF off: the sequence's test asks MODE_HALF_RELEASE_AF_SAF
    s.set(HALF_AF_SAF, 0); s.camapp.pump();
    s.scene_input({ focus_m: HAND_M });
    [log, sc] = key('s1', 'down');
    ok(lab.get(HALF_AF_SAF) === 0 && cbs(log).join('|') === 'cbs: S1 with no half-press AF (the focus mode): no START_FOCUS, no END_FOCUS' && s.scene.lens.focus_m === HAND_M,
      `S-AF with MODE_HALF_RELEASE_AF_SAF ${lab.get(HALF_AF_SAF)}, S1 down: ${JSON.stringify(cbs(log))}, the lens at ${s.scene.lens.focus_m} m`);
    key('s1', 'up');
    s.set(HALF_AF_SAF, 1); s.camapp.pump();
    [log] = key('s1', 'down');
    ok(/START_FOCUS\(0\).*END_FOCUS\(1\)/.test(cbs(log).join('|')) && s.scene.lens.focus_m === CHART_M, `with it 1 again, S1 down: ${JSON.stringify(cbs(log))}, the lens at ${s.scene.lens.focus_m} m`);
    key('s1', 'up');
    idle(300);
    // mode M: getShutterSpeedLimit asks the gate; no form of setFocusModeChange but the first ran in the session
    n = gates.length;
    s.switch_input('mode_dial', st.mode_dial_positions.findIndex((p) => p.label === 'M')); s.camapp.pump(); idle(800);
    const m = gates.slice(n);
    ok(m.length > 0 && m.every((g) => g === 'shutter 1') && !gates.includes('focus2 0') && !gates.includes('focus2 1'),
      `mode M: the gate's calls ${JSON.stringify(m)} (want getShutterSpeedLimit's, answered 1); setFocusModeChange's second form ran ${gates.filter((g) => g.startsWith('focus2')).length} times`);
  } catch (e) { bad.push(`session: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

export async function fnLeverSequenceSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  if (!ON_LAB_MODEL) return { checks, bad };
  const open = await setup();
  for (const [input, name, built] of [[0, 'API_LEVER_SW_2', 0], [1, 'API_LEVER_SW_1', 1]]) {
    const { pl, s, lab, idle, call, lever, sent } = open(true);
    try {
      let senders = 0, builds = 0;
      lab.observe(START_FOCUS_SENDER, () => { senders += 1; }, 'obs-start-focus');
      lab.observe(BUILD_1323, () => { builds += 1; }, 'obs-1323');
      idle(2000);
      for (const k of ['menu', 'menu']) { s.key(k, 'down'); s.camapp.pump(); idle(100); s.key(k, 'up'); s.camapp.pump(); idle(800); }
      sent();
      if (input === 0) lever(0);
      const tras = sent(), want = input === 0 ? FOCUS_CHANGE_TRAS : [];
      const prop = call(PROP_GET, { d0: FOCUS });
      s.key('s1', 'down'); s.camapp.pump();
      const phase = call(SHOOT_PHASE);
      ok(lab.get(AF_CHANGE) === 1 - input && prop === (input ? PROP_SAF : PROP_MF) && tras.join() === want.join(),
        `camapp 3 at ${name}: MODE_AF_CHANGE ${lab.get(AF_CHANGE)}, the property MODE_FOCUS ${prop}, the lever's transactions ${tras} (want ${want})`);
      ok(phase === PHASE_TAKE_READY && senders === 1 && builds === built,
        `camapp 3 at ${name}, S1 down: phase ${phase} (want ${PHASE_TAKE_READY}: READY's ${PHASE_READY}, then S-TAKERDY's 794), the StartFocus sender ran ${senders} time(s) and built ${builds} TRA 1323 (want ${built})`);
    } catch (e) { bad.push(`camapp 3 at ${name}: ${e.message.slice(0, 600)}`); }
    finally { pl.close_session(); }
  }
  return { checks, bad };
}

// the property's C-AF and a value the sequence parts' test has no case for (D: 0x50ccef3c)
const PROP_CAF = 2, PROP_OTHER = 3;
export async function fnLeverUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { CamApp, halfAfIds } = await import('../src/lab/camapp.mjs');
  const { PROP_GET: PROP_GET_AT } = await import('../src/lab/display.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { HALF_AF_E143 } = await import('../src/fw/facts.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  // a CamApp on a stub lab: the property getter answers prop for the ids' MODE_FOCUS, the store answers the ids in
  // store; any other call or id throws, so a read the rule does not make (another body's id among them) fails the case
  const app = (ids, prop, store) => {
    const c = Object.create(CamApp.prototype);
    c.s = { lab: {
      call: (fn, regs) => { if (fn !== PROP_GET_AT || regs.d0 !== ids?.prop) throw new Error(`call ${h8(fn)} with d0 ${regs.d0}`); return { d0: prop }; },
      get: (id) => { if (!(id in store)) throw new Error(`a read of ${id}`); return store[id]; },
    } };
    return c;
  };
  const half = (ids, prop, store) => { try { return app(ids, prop, store).half_af(ids); } catch (e) { return e.message; } };
  // the session's body reads its own ids (E143's on E143, the rule's on E146 and E147)
  const own = MODEL === 'E143' ? HALF_AF_E143 : FACTS[MODEL]?.half_af ?? null;
  ok(JSON.stringify(halfAfIds()) === JSON.stringify(own), `HALF_AF's ids on ${MODEL}: ${JSON.stringify(halfAfIds())} (want ${JSON.stringify(own)})`);
  ok(half(null, PROP_MF, {}) === true, `a body without the ids: S1 runs its AF in any focus mode (${half(null, PROP_MF, {})})`);
  for (const [body, ids] of [['E143', HALF_AF_E143], ['E146', FACTS.E146?.half_af], ['E147', FACTS.E147?.half_af]]) {
    if (!ids) { ok(false, `HALF_AF: ${body} has no half_af fact`); continue; }
    const { store: F, saf: SAF, caf: CAF, star_start: STAR, star: [S11, S12] } = ids;
    for (const [prop, store, want, what] of [
      [PROP_SAF, { [F]: STORE_SAF, [SAF]: 1 }, true, 'S-AF with the half-press AF on'],
      [PROP_SAF, { [F]: STORE_SAF, [SAF]: 0 }, false, 'S-AF with the half-press AF off'],
      [PROP_SAF, { [F]: S11, [STAR]: 0, [SAF]: 0 }, true, `S-AF, the store at ${S11}, MODE_START_STAR_AF 0`],
      [PROP_SAF, { [F]: S12, [STAR]: 1, [SAF]: 1 }, false, `S-AF, the store at ${S12}, MODE_START_STAR_AF 1`],
      [PROP_CAF, { [CAF]: 1 }, true, 'C-AF with its half-press AF on'],
      [PROP_CAF, { [CAF]: 0 }, false, 'C-AF with its half-press AF off'],
      [PROP_MF, {}, false, 'MF'],
      [PROP_OTHER, {}, false, 'another focus mode'],
    ]) ok(half(ids, prop, store) === want, `HALF_AF on ${body}, ${what}: ${half(ids, prop, store)} (want ${want})`);
  }
  // E147's settings are not E143's (D): E143's ids there would read other settings, so its S-AF case asks 1961
  const e147 = FACTS.E147?.half_af;
  ok(e147?.saf === 1961 && e147?.caf === 1962 && e147?.star_start === 2120 && /a read of 1961/.test(half(e147, PROP_SAF, { [FOCUS]: STORE_SAF, [HALF_AF_SAF]: 1 })),
    `HALF_AF on E147: its ids ${JSON.stringify(e147)}, an S-AF store with E143's ${HALF_AF_SAF} alone: ${half(e147, PROP_SAF, { [FOCUS]: STORE_SAF, [HALF_AF_SAF]: 1 })}`);
  // the AF lock mode (D: E134 0x509fa7b6 and 0x509fa94b, E139 0x509e1195 and 0x509e1361): [property, store, the half
  // release property, want]. E134's ids name no star mode and no half release: a read of either fails the case
  const LOCK = { prop: 25, lock_saf: 66, lock_caf: 67 }, HALF = { ...LOCK, store: 25, star: [11, 12], lock_star: 1841, half: 1612 };
  const lock = (ids, focus, store, on) => {
    const c = app(ids, focus, store), { call } = c.s.lab;
    c.s.lab.call = (fn, regs, ...rest) => (on !== undefined && fn === PROP_GET_AT && regs.d0 === ids.half ? { d0: on } : call(fn, regs, ...rest));
    try { return c.half_af(ids); } catch (e) { return e.message; }
  };
  const lockCases = [
    ...[[0, true], [1, true], [2, false], [3, true]].map(([v, want]) => ['E134', LOCK, PROP_SAF, { 66: v }, undefined, want]),
    ...[[0, true], [1, true], [2, false], [3, false], [4, true]].map(([v, want]) => ['E134', LOCK, PROP_CAF, { 67: v }, undefined, want]),
    ['E134', LOCK, PROP_MF, {}, undefined, false], ['E134', LOCK, PROP_OTHER, {}, undefined, true],
    ...[[0, undefined, true], [1, undefined, true], [2, 1, true], [2, 0, false]].map(([v, on, want]) => ['E139', HALF, PROP_SAF, { 25: 0, 66: v }, on, want]),
    ...[[11, 0, undefined, true], [12, 1, 0, false], [11, 2, 1, true], [12, 2, 0, false]].map(([f, v, on, want]) => ['E139', HALF, PROP_SAF, { 25: f, 1841: v }, on, want]),
    ...[[1, undefined, true], [2, 0, false], [3, 0, false], [3, 1, true]].map(([v, on, want]) => ['E139', HALF, PROP_CAF, { 67: v }, on, want]),
    ['E139', HALF, PROP_MF, {}, undefined, false],
  ];
  for (const [body, ids, focus, store, on, want] of lockCases) {
    const got = lock(ids, focus, store, on);
    ok(got === want, `HALF_AF by the lock mode, ${body}'s ids, the property ${focus}, the store ${JSON.stringify(store)}, the half release ${on}: ${got} (want ${want})`);
  }
  // S-SEQSTANDBY's rest: [keys held, pending callbacks, recording since, want]
  for (const [held, timed, recording, want] of [[[], [], null, true], [['s1'], [], null, false], [['s2'], [], null, false],
    [[], [[0, 'END_RECVIEW', 0]], null, false], [[], [], 0, false]]) {
    const c = Object.create(CamApp.prototype);
    c.s = { pressed: new Set(held) }; c.timed = timed; c.recording = recording;
    ok(c.standby() === want, `S-SEQSTANDBY's rest with ${JSON.stringify({ held, timed: timed.map(([, n]) => n), recording })}: ${c.standby()} (want ${want})`);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2];
  partNamed(only, ['lever', 'sequence', 'units']);
  const run = async (name, fn) => (!only || only === name ? fn() : { checks: 0, bad: [] });
  const l = await run('lever', fnLeverSession), q = await run('sequence', fnLeverSequenceSession), u = await run('units', fnLeverUnits);
  console.log(`the Fn lever and the AF mode: ${l.checks - l.bad.length}/${l.checks}; the sequence's StartFocus by the focus mode: ${q.checks - q.bad.length}/${q.checks}; the S1 rule and the rest test: ${u.checks - u.bad.length}/${u.checks}`);
  [...l.bad, ...q.bad, ...u.bad].forEach((x) => console.log('  ', x));
  process.exit(l.bad.length || q.bad.length || u.bad.length ? 1 : 0);
}
