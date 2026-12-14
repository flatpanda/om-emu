// A dial turn and the exposure compensation at P (docs/hle-gaps/4.7.md 4.7.28; E143's addresses): a detent, a turn of
// the dial's encoder channel since 4.7.41 (H-ENCINIT: IRQ 318's handler 0x5005a021 and the encoder reader 0x5014bd60
// natively; H-DIALSTEP's counter writer 0x5014bae6 the control), reaches the camera application's dial step
// 0x5106548c (dial 0x01010001 main / 0x01010002 sub, direction +-1), which looks up the dial's setting (0x5104c12e: MODE_EXPREV 2 for the sub dial, MODE_PROGRAM_SHIFT 86 for the
// main dial at P), runs the function-execute check 0x51052fce (its first condition CHECK_LLPSW_KEY_IS_NOT_PRESS,
// 0x51053669: getKeyState(30), UI_IN's EV_PRESS_LLPSW 0x121c released) and changes the setting through
// setSettingUp 0x5104dff1 / setSettingDown 0x5104e034 (the API's setSetting, vt+4 with 1 / 2). With +/- held
// (SETVAL 0x0202) the GUI writes MODE_EXPREV itself (vt+4 from 0x5118253c). The value moves by 85 a step and the
// shooting screen's compensation readout with it.
//   dialCompSessions  E143's default session (control camapp 3, the native lens), on the encoder path (H-ENCINIT and
//                     A-ENC-1 listed, H-DIALSTEP not; SUB+1 runs the handler and the reader once, the writer never,
//                     and turns the channel once; a turn of a channel not enabled is refused): SUB+1 lowers MODE_EXPREV
//                     to -85 and repaints the readout, SUB-1 brings 0 and the start's pixels back; MAIN+1 at P is the
//                     program shift (86), the readout unchanged (the control: the readout compare is not vacuous);
//                     MAIN+1 with +/- held raises MODE_EXPREV to 85 and the release keeps it. The control, a session
//                     with the Player's dial_writer: H-DIALSTEP listed, no encoder path, SUB+1 calls the writer once
//                     and neither the handler nor the reader, with the same -85, and SUB-1 the start's readout.
//                     Then a session with
//                     S-LENS (control camapp 1; camapp 3 with S-LENS stops in TAKE's probe): LLPSW stays pressed,
//                     the check's first condition answers 0 and no dial turn reaches setSetting (the drop 4.7.28
//                     names)
//   dialSignModes     the sign and the dials at A, S and M (4.7.34): the factory dial test's table 0x6196c028 names
//                     0x02031902 (main) RearDial and 0x02031903 (sub) FrontDial and wants a positive count for CW, a
//                     negative for CCW; the count UI_IN's getter 0x5014ba1c answers is the "-" word less the "+" word
//                     (the +1 detent answers -1 on both dials); the application's 0x5104cd85 negates it for
//                     the dial whose row of 0x612c5b50 has flag 1 (the main dial), so the dial step's d1 is +1 for
//                     MAIN+1 and -1 for SUB+1 (the controls: SUB-1 / MAIN-1 the opposite signs), each detent through
//                     the encoder's handler and reader (the counts H-DIALSTEP's writer gave, 4.7.34). Then the default
//                     session at A, S and M: the main dial changes MODE_APERTURE_STILL / MODE_SHUTTER_STILL /
//                     MODE_SHUTTER_STILL, the sub dial MODE_EXPREV / MODE_EXPREV / MODE_APERTURE_STILL, each step
//                     reading its dial's MODE_DIAL_MAIN_ / SUB_<mode> setting, which holds the target's id; a value
//                     the dial does not own stays (the control)
//   dialEncoderBody   H-ENCINIT on the process's model (E146 and E147: their rule-read addresses), with its
//                     dial_writer control (below)
//   node emu/test/test_dialcomp.mjs [--body]       (OM_EMU_MODEL=E146 / E147 with --body)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const RAW_GET = 0x503EE3BF, SET_UP = 0x5104DFF1, SET_DOWN = 0x5104E034, GUI_EXPREV_WRITE = 0x5118253C;
const LLPSW_CHECK = 0x51053684, LLPSW_CHECK_RET = 0x51053686;   // the condition's getKeyState(30) call and its return
const MODE_EXPREV = 2, MODE_PROGRAM_SHIFT = 86, STEP = 85;
const SHOOTING = 0x0108, SETVAL = 0x0202;
// the shooting screen's compensation scale and readout on the TFT's 900 x 600 composite (X: "0.0", "-0.3", "+0.7")
const READOUT = { x0: 440, x1: 690, y0: 554, y1: 598 };

function readout([w, , words]) {
  const out = [];
  for (let y = READOUT.y0; y < READOUT.y1; y++) out.push(...words.slice(y * w + READOUT.x0, y * w + READOUT.x1));
  return out;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// the encoder path (H-ENCINIT, docs/hle-gaps/4.7.md 4.7.41): IRQ 318's handler, the encoder reader and the counter
// writer H-DIALSTEP calls, each counted per detent
const ENC_ISR = 0x5005A021, ENC_READER = 0x5014BD60, DIAL_WRITER = 0x5014BAE6;

async function session(lensOption, camapp, out, writer = false) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  fs.rmSync(out, { recursive: true, force: true });
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000, nvram: fileNvram(path.join(out, 'nvram.json')), lens: lensOption };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp ? { camapp } : {}) }, env);
  pl.dial_writer = writer;
  pl.open_session();
  const s = pl.session, lab = s.lab;
  s.idle_slice(lab.lab_time() + 1500e6);
  const { MODEL } = await import('../src/fw/model.mjs');
  const sets = [], llpsw = [], path_ = { isr: 0, reader: 0, writer: 0 };
  if (MODEL === 'E143') {                        // E143's addresses (dialEncoderBody observes the other bodies' own)
    lab.observe(ENC_ISR, () => { path_.isr++; }, 'T-ENCISR');
    lab.observe(ENC_READER, () => { path_.reader++; }, 'T-ENCREADER');
    lab.observe(DIAL_WRITER, () => { path_.writer++; }, 'T-DIALWRITER');
    lab.observe(SET_UP, (L, r) => sets.push(['up', r.d0 & 0xFFFF]), 'T-SETUP');
    lab.observe(SET_DOWN, (L, r) => sets.push(['down', r.d0 & 0xFFFF]), 'T-SETDOWN');
    let inCheck = false;
    lab.observe(LLPSW_CHECK, () => { inCheck = true; }, 'T-LLPSW');
    lab.observe(LLPSW_CHECK_RET, (L, r) => { if (inCheck) llpsw.push(r.d0 | 0); inCheck = false; }, 'T-LLPSWRET');
  }
  const raw = (id) => lab.call(RAW_GET, { d0: id }, null, null, 200000).d0 | 0;
  const dial = (which, n) => {
    sets.length = 0; llpsw.length = 0; path_.isr = 0; path_.reader = 0; path_.writer = 0;
    const r = s.dial_input(which, n); s.idle_slice(lab.lab_time() + 500e6); return r;
  };
  return { pl, s, lab, sets, llpsw, raw, dial, path: path_ };
}

export async function dialCompSessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const show = (x) => JSON.stringify(x);
  {
    const { pl, s, lab, sets, llpsw, raw, dial, path: p } = await session('native', null, path.join(J, 'out/test-dialcomp'));
    const gui = () => `0x${lab.state().toString(16)}`;
    ok(lab.state() === SHOOTING && !!s.lens, `the default session starts on the shooting screen with the native lens: GUI ${gui()}, lens ${!!s.lens}`);
    const used = pl.stand_ins_in_use();
    ok(used.includes('H-ENCINIT') && used.includes('A-ENC-1') && !used.includes('H-DIALSTEP'), `the encoder path in use, H-DIALSTEP not: ${used.filter((x) => /DIAL|ENC/.test(x))}`);
    ok(raw(MODE_EXPREV) === 0, `MODE_EXPREV at the start: ${raw(MODE_EXPREV)}`);
    const start = readout(s.frame());
    const enc = lab.sim.m.devices.encoder, sub = s.encoder.rows.findIndex((x) => x.code === 0x02031903);
    const turns0 = enc.turns[s.encoder.rows[sub].channel];
    let r = dial('sub', 1);
    ok(!r.dial_unread, `SUB+1: ${r.dial_unread}`);
    ok(r.dial?.path === 'encoder' && p.isr === 1 && p.reader === 1 && p.writer === 0 && enc.turns[s.encoder.rows[sub].channel] === turns0 + 1,
      `SUB+1 on the encoder path: IRQ 318's handler ${p.isr}, the reader ${p.reader}, the writer ${p.writer} calls (want 1, 1, 0), the channel's turns ${enc.turns[s.encoder.rows[sub].channel] - turns0}`);
    ok(show(llpsw) === '[1]', `SUB+1: CHECK_LLPSW_KEY_IS_NOT_PRESS's getKeyState(30) answers released (1): ${show(llpsw)}`);
    ok(show(sets) === show([['down', MODE_EXPREV]]), `SUB+1: the application calls setSettingDown(${MODE_EXPREV}): ${show(sets)}`);
    ok(raw(MODE_EXPREV) === -STEP, `SUB+1: MODE_EXPREV ${raw(MODE_EXPREV)}, want ${-STEP}`);
    const lowered = readout(s.frame());
    ok(!same(lowered, start), 'SUB+1: the compensation readout is repainted');
    r = dial('sub', -1);
    ok(show(sets) === show([['up', MODE_EXPREV]]), `SUB-1: setSettingUp(${MODE_EXPREV}): ${show(sets)}`);
    ok(raw(MODE_EXPREV) === 0, `SUB-1: MODE_EXPREV ${raw(MODE_EXPREV)}, want 0`);
    ok(same(readout(s.frame()), start), 'SUB-1: the readout is the start\'s again');
    // the control: the main dial at P shifts the program and leaves the compensation and its readout alone
    r = dial('main', 1);
    ok(show(sets) === show([['up', MODE_PROGRAM_SHIFT]]), `MAIN+1: setSettingUp(${MODE_PROGRAM_SHIFT}): ${show(sets)}`);
    ok(raw(MODE_EXPREV) === 0 && raw(MODE_PROGRAM_SHIFT) === STEP, `MAIN+1: MODE_EXPREV ${raw(MODE_EXPREV)} (want 0), MODE_PROGRAM_SHIFT ${raw(MODE_PROGRAM_SHIFT)} (want ${STEP})`);
    ok(same(readout(s.frame()), start), 'MAIN+1: the readout unchanged');
    // +/- held: SETVAL, where the GUI writes MODE_EXPREV itself
    s.key('exp', 'down'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 300e6);
    ok(lab.state() === SETVAL, `+/- held: GUI ${gui()}, want 0x${SETVAL.toString(16)}`);
    r = dial('main', 1);
    const w = (r.writes ?? []).filter((x) => x.id === MODE_EXPREV);
    ok(w.length === 1 && w[0].d1 === 1 && w[0].caller === `0x${GUI_EXPREV_WRITE.toString(16)}` && w[0].ret === 0,
      `+/- held, MAIN+1: the GUI's setSetting(${MODE_EXPREV}, up) from 0x${GUI_EXPREV_WRITE.toString(16)}: ${show(r.writes)}`);
    ok(raw(MODE_EXPREV) === STEP, `+/- held, MAIN+1: MODE_EXPREV ${raw(MODE_EXPREV)}, want ${STEP}`);
    s.key('exp', 'up'); s.camapp.pump(); s.idle_slice(lab.lab_time() + 1200e6);
    ok(lab.state() === SHOOTING && raw(MODE_EXPREV) === STEP, `+/- released: GUI ${gui()} (want 0x0108), MODE_EXPREV ${raw(MODE_EXPREV)}`);
    const raised = readout(s.frame());
    ok(!same(raised, start) && !same(raised, lowered), 'the readout after +/- shows neither 0.0 nor -0.3');
    // a channel the firmware has not enabled refuses a turn (the device's own check; the control of its refusal)
    const off = enc.start[0];
    enc.start[0] = 0;
    let refused = null;
    try { enc.turn(0, 1); } catch (e) { refused = e.message; }
    enc.start[0] = off;
    ok(refused !== null && /not enabled/.test(refused) && enc.counter[0] === 0, `a turn of a channel not enabled is refused: ${refused}`);
    pl.close_session?.();
  }
  {
    // the control: H-DIALSTEP's writer (the Player's dial_writer) gives the same compensation and readout per detent,
    // with the writer called and neither the handler nor the reader
    const { pl, s, lab, sets, raw, dial, path: p } = await session('native', null, path.join(J, 'out/test-dialcomp-writer'), true);
    const used = pl.stand_ins_in_use();
    ok(!s.encoder && used.includes('H-DIALSTEP') && !used.includes('H-ENCINIT'), `dial_writer: H-DIALSTEP in use, no encoder path: ${used.filter((x) => /DIAL|ENC/.test(x))}`);
    const start = readout(s.frame());
    let r = dial('sub', 1);
    ok(r.dial?.path === 'writer' && p.writer === 1 && p.isr === 0 && p.reader === 0, `dial_writer SUB+1: the writer ${p.writer}, the handler ${p.isr}, the reader ${p.reader} calls (want 1, 0, 0)`);
    ok(show(sets) === show([['down', MODE_EXPREV]]) && raw(MODE_EXPREV) === -STEP && !same(readout(s.frame()), start), `dial_writer SUB+1: ${show(sets)}, MODE_EXPREV ${raw(MODE_EXPREV)}`);
    r = dial('sub', -1);
    ok(raw(MODE_EXPREV) === 0 && same(readout(s.frame()), start), `dial_writer SUB-1: MODE_EXPREV ${raw(MODE_EXPREV)}, the readout the start's`);
    pl.close_session?.();
  }
  {
    // S-LENS: the lens lock pin switch is not released in the idle image, so the application refuses the dial turn
    const { pl, s, lab, sets, llpsw, raw, dial } = await session('stand-in', 1, path.join(J, 'out/test-dialcomp-slens'));
    ok(lab.state() === SHOOTING && !s.lens && pl.stand_ins_in_use().includes('S-LENS'), `S-LENS session: GUI 0x${lab.state().toString(16)}, S-LENS ${pl.stand_ins_in_use().includes('S-LENS')}`);
    dial('sub', 1);
    ok(show(llpsw) === '[0]', `S-LENS, SUB+1: getKeyState(30) answers pressed (0): ${show(llpsw)}`);
    ok(sets.length === 0 && raw(MODE_EXPREV) === 0, `S-LENS, SUB+1: no setSetting (${show(sets)}), MODE_EXPREV ${raw(MODE_EXPREV)}`);
    pl.close_session?.();
  }
  return { checks, bad };
}

// 4.7.34: the run-time addresses of E143's factory dial test table and the application's dial direction table, and
// the places the sign is read at (the getter's return in UI_IN's 0x504250b6, the dial step's entry)
const DIAL_TEST = 0x6196C028, DIAL_DIR = 0x612C5B50, COUNT_RET = 0x504250C9, DIAL_STEP = 0x5106548C, MAIN = 0x01010001, SUB = 0x01010002;
const MAIN_EV = 0x02031902, SUB_EV = 0x02031903;

export async function dialSignModes() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const show = (x) => JSON.stringify(x);
  const { settingNames } = await import('../host/setnames.mjs');
  const NM = settingNames('E143'), id = (n) => NM.id(n);
  const { pl, s, lab, sets, raw, dial, path: p } = await session('native', null, path.join(J, 'out/test-dialsign'));
  const u32 = (a) => { const b = lab.sim.read(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
  const s16 = (a) => { const b = lab.sim.read(a, 2); return (b[0] | b[1] << 8) << 16 >> 16; };
  const str = (a, n) => String.fromCharCode(...lab.sim.read(a, n)).replace(/\0.*$/s, '');
  // the factory test's rows {u32 code, char name[10], s16 count}, 16 bytes each (0x5186cc17..0x5186cc77 reads them)
  const row = (k) => [u32(DIAL_TEST + 16 * k), str(DIAL_TEST + 16 * k + 4, 10), s16(DIAL_TEST + 16 * k + 14)];
  const want = { 0: [0, 'RearDial', 0], 1: [MAIN_EV, 'CW  12', 12], 3: [MAIN_EV, 'CCW 12', -12],
    7: [0, 'FrontDial', 0], 8: [SUB_EV, 'CW  12', 12], 10: [SUB_EV, 'CCW 12', -12] };
  for (const [k, w] of Object.entries(want)) ok(show(row(+k)) === show(w), `dial test row ${k}: ${show(row(+k))}, want ${show(w)}`);
  // the application's dial rows {u32 dial, u32, u32 GUI event, u32, u32 negate}, 20 bytes each (0x5104cdac..0x5104cdbe)
  const dirs = new Map();
  for (let k = 0; k < 7; k++) dirs.set(u32(DIAL_DIR + 20 * k), [u32(DIAL_DIR + 20 * k + 8), u32(DIAL_DIR + 20 * k + 16)]);
  ok(show(dirs.get(MAIN)) === '[59,1]' && show(dirs.get(SUB)) === '[60,0]', `dial direction rows: main ${show(dirs.get(MAIN))}, sub ${show(dirs.get(SUB))}`);
  // the sign on the way: UI_IN's count and the dial step's d1, per detent
  const counts = [], steps = [], gets = [];
  lab.observe(COUNT_RET, (L, r) => counts.push(r.d0 << 16 >> 16), 'T-COUNTRET');
  let inStep = false;
  lab.observe(DIAL_STEP, (L, r) => { steps.push([r.d0 >>> 0, r.d1 | 0]); inStep = true; }, 'T-DIALSTEP');
  lab.observe(0x510651A5, () => { inStep = false; }, 'T-DIALSTEPRET');
  const dialSets = new Set(['PROGRAM', 'APERTURE', 'SHUTTER', 'MANUAL'].flatMap((m) => [`MODE_DIAL_MAIN_${m}`, `MODE_DIAL_SUB_${m}`]).map(id));
  lab.observe(RAW_GET, (L, r) => { if (inStep && dialSets.has(r.d0 & 0xFFFF)) gets.push(NM.name(r.d0 & 0xFFFF)); }, 'T-DIALSET');
  const turn = (which, n) => { counts.length = 0; steps.length = 0; gets.length = 0; return dial(which, n); };
  for (const [which, n, cnt, d, d1] of [['sub', 1, -1, SUB, -1], ['sub', -1, 1, SUB, 1], ['main', 1, -1, MAIN, 1], ['main', -1, 1, MAIN, -1]]) {
    turn(which, n);
    ok(show(counts) === show([cnt]), `${which}${n > 0 ? '+' : ''}${n}: UI_IN's count ${show(counts)}, want [${cnt}]`);
    ok(show(steps) === show([[d, d1]]), `${which}${n > 0 ? '+' : ''}${n}: the dial step's (dial, d1) ${show(steps)}, want ${show([[d, d1]])}`);
    ok(p.isr === 1 && p.reader === 1 && p.writer === 0, `${which}${n > 0 ? '+' : ''}${n}: IRQ 318's handler ${p.isr}, the encoder reader ${p.reader}, the counter writer ${p.writer} calls (want 1, 1, 0)`);
  }
  // A, S and M: what each dial changes, through the dial function setting the step reads
  const names = s.status().mode_dial_positions.map((p) => p.name);
  const EXP = id('MODE_EXPREV'), AV = id('MODE_APERTURE_STILL'), TV = id('MODE_SHUTTER_STILL');
  const MODES = [['A', 'APERTURE', AV, EXP], ['S', 'SHUTTER', TV, EXP], ['M', 'MANUAL', TV, AV]];
  for (const [mode, fn, mainSet, subSet] of MODES) {
    s.switch_input('mode_dial', names.indexOf(mode)); s.camapp.pump(); s.idle_slice(lab.lab_time() + 2000e6);
    ok(names[s.mode_index] === mode && lab.state() === SHOOTING, `${mode}: position ${s.mode_index} (${names[s.mode_index]}), GUI 0x${lab.state().toString(16)}`);
    ok(raw(id(`MODE_DIAL_MAIN_${fn}`)) === mainSet && raw(id(`MODE_DIAL_SUB_${fn}`)) === subSet,
      `${mode}: MODE_DIAL_MAIN_${fn} ${raw(id(`MODE_DIAL_MAIN_${fn}`))} (want ${mainSet}), MODE_DIAL_SUB_${fn} ${raw(id(`MODE_DIAL_SUB_${fn}`))} (want ${subSet})`);
    for (const [which, set, other] of [['main', mainSet, subSet], ['sub', subSet, mainSet]]) {
      const v0 = raw(set), o0 = raw(other), f0 = s.frame()[2];
      turn(which, 1);
      const dir = which === 'main' ? 'up' : 'down';
      ok(show(sets) === show([[dir, set]]), `${mode} ${which.toUpperCase()}+1: ${show(sets)}, want ${show([[dir, set]])} (${NM.name(set)})`);
      ok(show(gets) === show([`MODE_DIAL_${which.toUpperCase()}_${fn}`]), `${mode} ${which.toUpperCase()}+1: the step reads ${show(gets)}`);
      ok((dir === 'up' ? raw(set) > v0 : raw(set) < v0) && raw(other) === o0, `${mode} ${which.toUpperCase()}+1: ${NM.name(set)} ${v0} -> ${raw(set)}, ${NM.name(other)} ${o0} -> ${raw(other)}`);
      const f1 = s.frame()[2];
      ok(!same(f0, f1), `${mode} ${which.toUpperCase()}+1: the shooting screen is repainted`);
      turn(which, -1);
      ok(raw(set) === v0, `${mode} ${which.toUpperCase()}-1: ${NM.name(set)} ${raw(set)}, want ${v0} back`);
    }
  }
  pl.close_session?.();
  return { checks, bad };
}

// H-ENCINIT on the process's model (E146 and E147 in bin/test.mjs's children; 4.7.41): the encoder init by the rule
// from the image, every row's channel enabled; per detent SUB+1, SUB-1, MAIN+1, MAIN-1 IRQ 318's handler and the
// reader (the rule's addresses) once each, the counter writer never, UI_IN posting the dial's code once and the GUI
// reading the counter word (no dial_unread); the counter back at its start after the four. The control: a session
// with the Player's dial_writer calls the writer once for SUB+1 and neither the handler nor the reader
export const DIAL_ENCODER_BODIES = ['E146', 'E147'];
export async function dialEncoderBody() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const show = (x) => JSON.stringify(x);
  const { MODEL } = await import('../src/fw/model.mjs');
  const { disasm } = await import('../src/lab/hle.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const writerAt = A(DIAL_WRITER);
  for (const writer of [false, true]) {
    const { pl, s, lab, dial } = await session('native', null, path.join(J, `out/test-dialenc-${MODEL}${writer ? '-writer' : ''}`), writer);
    const used = pl.stand_ins_in_use(), n = { isr: 0, reader: 0, writer: 0 };
    lab.observe(writerAt, () => { n.writer++; }, 'T-DIALWRITER-M');
    if (!writer) {
      ok(!!s.encoder && used.includes('H-ENCINIT') && used.includes('A-ENC-1') && !used.includes('H-DIALSTEP'), `${MODEL}: the encoder path in use: ${used.filter((x) => /DIAL|ENC/.test(x))}`);
      if (!s.encoder) { pl.close_session?.(); continue; }
      const f = s.encoder.f, enc = lab.sim.m.devices.encoder;
      lab.observe(disasm(f.isr), () => { n.isr++; }, 'T-ENCISR-M');
      lab.observe(disasm(f.callback), () => { n.reader++; }, 'T-ENCREADER-M');
      ok(s.encoder.rows.every((r) => enc.enabled(r.channel)), `${MODEL}: rows ${show(s.encoder_init.rows)} enabled in the block`);
      const c0 = [...enc.counter];
      for (const [which, k, code] of [['sub', 1, 0x02031903], ['sub', -1, 0x02031903], ['main', 1, 0x02031902], ['main', -1, 0x02031902]]) {
        n.isr = 0; n.reader = 0; n.writer = 0;
        const r = dial(which, k), tag = `${MODEL} ${which}${k > 0 ? '+' : ''}${k}`;
        ok(n.isr === 1 && n.reader === 1 && n.writer === 0, `${tag}: the handler ${n.isr}, the reader ${n.reader}, the writer ${n.writer} calls (want 1, 1, 0)`);
        ok(!r.dial_unread && show((r.uiin ?? []).map((x) => x.code)) === show([`0x${code.toString(16).padStart(8, '0')}`]), `${tag}: UI_IN ${show(r.uiin)}, ${r.dial_unread}`);
      }
      ok(show([...enc.counter]) === show(c0), `${MODEL}: the counters back at ${show(c0)} after the four detents: ${show([...enc.counter])}`);
    } else {
      ok(!s.encoder && used.includes('H-DIALSTEP') && !used.includes('H-ENCINIT'), `${MODEL} dial_writer: ${used.filter((x) => /DIAL|ENC/.test(x))}`);
      n.writer = 0;
      const r = dial('sub', 1);
      ok(n.writer === 1 && r.dial?.path === 'writer' && (r.uiin ?? []).length === 1, `${MODEL} dial_writer SUB+1: the writer ${n.writer} calls, ${show(r.uiin)}`);
    }
    pl.close_session?.();
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--body')) {
  const r = await dialEncoderBody();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`dial encoder path on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await dialCompSessions(), g = await dialSignModes();
  console.log(`dial turn and exposure compensation: ${r.checks - r.bad.length}/${r.checks}; the sign and the dials at A, S and M: ${g.checks - g.bad.length}/${g.checks}`);
  [...r.bad, ...g.bad].forEach((x) => console.log('  ', x));
  process.exit(r.bad.length + g.bad.length ? 1 : 0);
}
