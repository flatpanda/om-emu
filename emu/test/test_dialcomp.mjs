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
//                     S-LENS not locked on the mount (the mutant slens-unlocked, control camapp 1): LLPSW stays
//                     pressed, the check's first condition answers 0 and no dial turn reaches setSetting (the drop
//                     4.7.28 names)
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
//   dialPlaySession   the dials in playback (4.7.42): three pictures, PLAY; the sub dial selects (SUB+1 the picture
//                     before, SUB-1 the one after, wrapping), the main dial magnifies (MAIN-1 the index view, MAIN+1
//                     back), each through CPlaySingleFrame's function 0x510c7b64 of group 340 (24 by default); the
//                     application's dial step is not called; with the group at 23 (the control) the two swap
//   dialControls      (no session; --controls, OM_EMU_MODEL=E134 / E137 / E145) the dial controls' slots by the body's dial
//                     table, in GET /api/controls too, and its rows' sendEvent indices by the body's event map
//   dialIndices       (no session; --indices, each other body) the rule those indices rest on: below playui.mjs
//                     SHIFTED_FROM the body's event map has E143's messages
//   dialFunctions     the dials in the menu, at Movie, with the Fn lever's second set, and the grip's (4.7.50; E143,
//                     E146 and E147, --functions; below)
//   node emu/test/test_dialcomp.mjs [--body | --controls | --functions]   (OM_EMU_MODEL=E146 / E147 with --body, E134 /
//                     E137 / E145 with --controls, E146 / E147 with --functions)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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

async function session(lensOption, camapp, out, writer = false, mutant = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  fs.rmSync(out, { recursive: true, force: true });
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000, nvram: fileNvram(path.join(out, 'nvram.json')), lens: lensOption };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp ? { camapp } : {}), ...(mutant ? { x_mutant: mutant } : {}) }, env);
  pl.dial_writer = writer;
  pl.open_session();
  const s = pl.session, lab = s.lab;
  s.idle_slice(lab.lab_time() + 1500e6);
  const { MODEL, A } = await import('../src/fw/model.mjs');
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
  const raw = (id) => lab.call(A(RAW_GET), { d0: id }, null, null, 200000).d0 | 0;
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
    // S-LENS, unlocked: the lens lock pin switch is not released in the idle image, so the application refuses the dial turn
    const { pl, s, lab, sets, llpsw, raw, dial } = await session('stand-in', 1, path.join(J, 'out/test-dialcomp-slens'), false, 'slens-unlocked');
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

// 4.7.42: the dials in playback (E143's addresses). The GUI's single-frame screen CPlaySingleFrame takes 0x9031 in
// doChgSubDial 0x510de0ab and 0x9032 in doChgMainDial 0x510de132; each asks 0x510c7b64(message) for the dial's
// function (its return read at 0x510de0cf / 0x510de156): 1 GUI_PLAY_SELECT (the picture before or after), 2
// GUI_PLAY_MAGNIFY (the index and the enlarged view). 0x510c7b64 reads group 340, MODE_DIAL_MAIN_PLAY with
// MODE_DIAL_SUB_PLAY (341), whose records (4, 5) -> 23 and (5, 4) -> 24 the image holds: the main dial magnifies and the
// sub dial selects but at 23. The camera application's dial step 0x5106548c is not called. The shown picture is the
// play component's getNumber 0x50acf1a8 (its first word the picture's index, as test_camapp.mjs playDecodeSession)
const PLAY_SUB = 0x510DE0AB, PLAY_MAIN = 0x510DE132, PLAY_SUB_FN = 0x510DE0CF, PLAY_MAIN_FN = 0x510DE156, GET_NUMBER = 0x50ACF1A8, RAW_SET = 0x503EE412;
const DISP_SIMPLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', PREV_NEXT = 'SS_PLAY_SINGLE/ID_ST_IMAGE_PREV_NEXT', INDEX = 'SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY';
const MAIN_PLAY = 340, SUB_PLAY = 341, PICTURES = 3;

export async function dialPlaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const show = (x) => JSON.stringify(x);
  // the image's group 340 (no session; emu/refs/settings.mjs group, docs/om1-settings-spec.md section 11)
  const S = await import('../refs/settings.mjs');
  const { loadImage, createHash } = await import('../checks/lib/env.mjs');
  const g = new S.Settings(loadImage(), { sha256: (b) => createHash('sha256').update(b).digest('hex') }).group(MAIN_PLAY);
  ok(show([g.members, g.records.map((r) => r.slice(0, 2)), g.values]) === show([[MAIN_PLAY, SUB_PLAY], [[4, 5], [5, 4]], [23, 24]]),
    `group ${MAIN_PLAY}: members ${show(g.members)}, records ${show(g.records.map((r) => r.slice(0, 2)))}, values ${show(g.values)}`);
  const { pl, s, lab, sets, raw } = await session('native', null, path.join(J, 'out/test-dialplay'));
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(100); s.key(k, 'up'); s.camapp.pump(); idle(900); };
  for (let i = 0; i < PICTURES; i++) {
    s.key('s1', 'down'); s.camapp.pump(); idle(600); s.key('s2', 'down'); s.camapp.pump(); idle(700);
    s.key('s2', 'up'); s.camapp.pump(); s.key('s1', 'up'); s.camapp.pump(); idle(2000);
  }
  ok(s.camapp.card_images() === PICTURES && raw(MAIN_PLAY) === 5 && raw(SUB_PLAY) === 4,
    `${s.camapp.card_images()} pictures on the card (want ${PICTURES}); MODE_DIAL_MAIN_PLAY ${raw(MAIN_PLAY)}, MODE_DIAL_SUB_PLAY ${raw(SUB_PLAY)} (want 5, 4)`);
  const numbers = [], fns = [], steps = [];
  lab.observe(GET_NUMBER, (l, r) => {
    const a1 = r.a1 >>> 0, ret = r.mdr >>> 0;
    lab.hook_rt(ret, (h, rr) => { lab.hooks.delete(ret); numbers.push(lab.sim.u32(a1) >>> 0); lab.passthrough(rr); }, 'test: getNumber\'s return');
  }, 'test: getNumber');
  const data = [];
  lab.observe(PLAY_SUB, (l, r) => data.push(r.d1 | 0), 'T-PLAYSUB');
  lab.observe(PLAY_MAIN, (l, r) => data.push(r.d1 | 0), 'T-PLAYMAIN');
  lab.observe(PLAY_SUB_FN, (l, r) => fns.push(['sub', r.d0 | 0]), 'T-PLAYSUBFN');
  lab.observe(PLAY_MAIN_FN, (l, r) => fns.push(['main', r.d0 | 0]), 'T-PLAYMAINFN');
  lab.observe(DIAL_STEP, (l, r) => steps.push(r.d0 >>> 0), 'T-DIALSTEP');
  key('play');
  const gui = () => s.status().gui_name;
  ok(gui() === DISP_SIMPLE && numbers.at(-1) === PICTURES, `PLAY: ${gui()}, picture ${numbers.at(-1)} (want the newest, ${PICTURES})`);
  const pm = s.camapp.play_native;
  ok(!!pm && pm.decodes.length === 1, `PLAY: the play module natively, ${pm?.decodes.length} view decodes (want 1)`);
  // one detent: the dial's function, the screens it passed, the picture shown after it, the play module's view decodes
  // it asked for (the frames after a move are not composed: the lab refuses an IMG plane no recorded attach set, X)
  const turn = (which, n) => {
    numbers.length = 0; fns.length = 0; data.length = 0; steps.length = 0; sets.length = 0;
    const d0 = pm.decodes.length, r = s.dial_input(which, n);
    idle(1000);
    const states = (r.posted ?? r.events ?? []).filter((x) => x[0] === 'state').map((x) => x[3].replace(/^0x[0-9a-f]+ /, ''));
    return { fn: fns.map(([, v]) => v), data: [...data], states, picture: numbers.at(-1) ?? null, decodes: pm.decodes.length - d0, unread: r.dial_unread };
  };
  const tag = (which, n) => `${which.toUpperCase()}${n > 0 ? '+' : ''}${n}`;
  // the sub dial selects: + the picture before, - the one after, wrapping at either end
  for (const [n, want] of [[1, 2], [-1, 3], [-1, 1], [1, 3]]) {
    const t = turn('sub', n);
    ok(show(t.fn) === '[1]' && show(t.data) === show([-n]) && t.states.includes(PREV_NEXT) && gui() === DISP_SIMPLE && t.picture === want && t.decodes === 1 && !t.unread,
      `${tag('sub', n)}: function ${show(t.fn)} (want [1]), data ${show(t.data)} (want [${-n}]), screens ${show(t.states)}, now ${gui()}, picture ${t.picture} (want ${want}), ${t.decodes} view decodes (want 1), ${t.unread}`);
    ok(steps.length === 0 && sets.length === 0, `${tag('sub', n)}: the application's dial step ${show(steps)} and setSetting ${show(sets)} not called`);
  }
  // the main dial magnifies: - the index view, + back to the single frame
  let t = turn('main', -1);
  ok(show(t.fn) === '[2]' && show(t.data) === '[-1]' && gui() === INDEX && !t.unread, `MAIN-1: function ${show(t.fn)} (want [2]), data ${show(t.data)} (want [-1]), now ${gui()} (want ${INDEX})`);
  t = turn('main', 1);
  ok(gui() === DISP_SIMPLE && t.picture === PICTURES && show(t.data) === '[]', `MAIN+1 in the index: data ${show(t.data)} (want [], not the single frame's handler), now ${gui()}, picture ${t.picture} (want ${PICTURES})`);
  // the control: the group at 23 (MODE_DIAL_MAIN_PLAY 4, MODE_DIAL_SUB_PLAY 5, written raw) swaps the two functions
  const set = (id, v) => lab.call(RAW_SET, { d0: id, d1: v }, null, null, 200000);
  set(MAIN_PLAY, 4); set(SUB_PLAY, 5);
  t = turn('main', 1);
  ok(show(t.fn) === '[1]' && gui() === DISP_SIMPLE && t.picture === 1 && t.decodes === 1 && show(t.data) === '[1]',
    `23, MAIN+1: function ${show(t.fn)} (want [1]), data ${show(t.data)} (want [1]), now ${gui()}, picture ${t.picture} (want 1, the one after: wrapping)`);
  t = turn('sub', 1);
  ok(show(t.fn) === '[2]' && show(t.data) === '[-1]' && gui() === INDEX, `23, SUB+1: function ${show(t.fn)} (want [2]), data ${show(t.data)} (want [-1]), now ${gui()} (want ${INDEX})`);
  set(MAIN_PLAY, 5); set(SUB_PLAY, 4);
  pl.close_session?.();
  return { checks, bad };
}

// 4.7.42, no session: the dial controls of the body of OM_EMU_MODEL after apply_uiin_layout (src/lab/play.mjs
// apply_dial_rows): each dial wired at the index of its code's row in the body's dial table, the others not wired.
// E143: main 2, sub 3, grip 2's main 0 and sub 1, the vertical dials and grip 1's not wired; E134: sub 0, main 1,
// vertical sub 2, vertical main 3; E137: grip 1's sub 0, sub 1, main 2; E145, whose
// table holds the main dial alone: main 0, the sub dial not wired (and the vertical dials). GET /api/controls gives the
// same slots
const DIAL_CONTROLS = {
  E143: { main_dial: 2, sub_dial: 3, vmain_dial: null, vsub_dial: null, grip1_sub_dial: null, grip2_main_dial: 0, grip2_sub_dial: 1 },
  E134: { main_dial: 1, sub_dial: 0, vmain_dial: 3, vsub_dial: 2, grip1_sub_dial: null, grip2_main_dial: null, grip2_sub_dial: null },
  E137: { main_dial: 2, sub_dial: 1, vmain_dial: null, vsub_dial: null, grip1_sub_dial: 0, grip2_main_dial: null, grip2_sub_dial: null },
  E145: { main_dial: 0, sub_dial: null, vmain_dial: null, vsub_dial: null, grip1_sub_dial: null, grip2_main_dial: null, grip2_sub_dial: null },
};
// The sendEvent indices GET /api/controls gives, by the body's event map (playui.mjs GUI_MESSAGES): what differs from
// E143's list. Where E143's 107 and 108 are missing (E137, E145) those after them sit two lower, on E145 not from the
// lever's on; E137's map ends at 239, E134's at 306, where 305 is another input's and the multi-selector's release is 10
const GUI_INDICES = {
  E143: { last: 334, lever: [206, null, null], monitor: [207, null, null], main_dial: [59, null, null], js_up: [288, 245, 305], fw_0501: [121, null, null], fw_3001: [118, null, null] },
  E134: { last: 306, lever: [206, null, null], monitor: [207, null, null], main_dial: [59, null, null], js_up: [288, 245, 10], fw_0501: [121, null, null], fw_3001: [118, null, null] },
  E137: { last: 239, lever: [204, null, null], monitor: [205, null, null], main_dial: [59, null, null], fw_0501: [119, null, null], fw_3001: [116, null, null], fw_2403: [206, null, null], fw_1711: [207, null, null] },
  E145: { last: 288, lever: [206, null, null], monitor: [207, null, null], main_dial: [59, null, null], fw_0501: [119, null, null], fw_3001: [116, null, null] },
};
// The rule the rows' indices rest on: below SHIFTED_FROM the body's event map has E143's messages, and GUI_MESSAGES'
// numbers are E143's. E143's map is read by a child that prints it (--event-map). Gives E143's message of an index, a
// name for the 0xf8xx
function messageIndices(ok, tables, { MODEL, GUI_MESSAGES, SHIFTED_FROM }) {
  let map = tables.index_msg;
  if (MODEL !== 'E143') {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--event-map'], { env: { ...process.env, OM_EMU_MODEL: 'E143' }, encoding: 'utf8' });
    ok(r.status === 0, `E143's event map: exit ${r.status} ${r.stderr.slice(0, 200)}`);
    map = new Map(r.status === 0 ? JSON.parse(r.stdout) : []);
  }
  const show = (x) => JSON.stringify(x);
  const below = Array.from({ length: SHIFTED_FROM - 1 }, (_, k) => k + 1).filter((i) => !map.has(i) || tables.index_msg.get(i) !== map.get(i));
  ok(!below.length, `${MODEL}: below ${SHIFTED_FROM} its messages are not E143's at ${show(below)}`);
  const numbers = [...GUI_MESSAGES].filter(([i, m]) => typeof m === 'number' && m !== map.get(i));
  ok(!numbers.length, `GUI_MESSAGES' numbers are not E143's at ${show(numbers)}`);
  return (i) => (typeof GUI_MESSAGES.get(i) === 'string' ? GUI_MESSAGES.get(i) : map.get(i));
}
export async function dialIndices() {
  const bad = [];
  let checks = 0;
  const { MODEL } = await import('../src/fw/model.mjs'), { loadImage } = await import('../checks/lib/env.mjs'), P = await import('../src/lab/play.mjs');
  messageIndices((cond, what) => { checks++; if (!cond) bad.push(what); }, P.Tables.of(loadImage()), { MODEL, ...await import('../src/lab/playui.mjs') });
  return { checks, bad };
}
export async function dialControls() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const P = await import('../src/lab/play.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const { CONTROL_ROWS, GUI_MESSAGES, SHIFTED_FROM } = await import('../src/lab/playui.mjs');
  const image = loadImage(), tables = P.Tables.of(image);
  P.apply_uiin_layout(image);
  const doc = JSON.parse(new TextDecoder().decode(new PlayApi({ a: {}, env: {} }, { tables }).get({ headers: {} }, '/api/controls', {}).body));
  const api = new Map(doc.map((r) => [r.id, r])), show = (x) => JSON.stringify(x);
  const want = DIAL_CONTROLS[MODEL];
  ok(!!want, `${MODEL}: no dial controls pinned (${Object.keys(DIAL_CONTROLS)})`);
  for (const [id, slot] of Object.entries(want ?? {})) {
    const c = P.BY_ID.get(id);
    ok(c?.kind === 'dial' && (slot === null ? c.status === 'not-wired' && c.dial[1] === null && /dial table/.test(c.reason) : c.status === 'wired' && c.dial[1] === slot),
      `${MODEL}: ${id} ${JSON.stringify(c?.dial)} ${c?.status} (${c?.reason}), want slot ${slot}`);
    // (E143's document is CONTROL_ROWS as they are)
    ok(show(api.get(id)?.dial) === show(c?.dial) && api.get(id)?.status === c?.status, `${MODEL}: /api/controls' ${id} ${show(api.get(id)?.dial)} ${api.get(id)?.status}, want ${show(c?.dial)} ${c?.status}`);
  }
  // the sendEvent indices: each names E143's message of its row in the body's own map, or the map has none
  const { last, ...gui } = GUI_INDICES[MODEL] ?? {};
  ok(tables.index_msg.size === last, `${MODEL}: the event map's last index ${tables.index_msg.size}, want ${last}`);
  for (const [id, w] of Object.entries(gui)) ok(show(api.get(id)?.gui) === show(w), `${MODEL}: ${id} at ${show(api.get(id)?.gui)} ${show(api.get(id)?.gui_names)}, want ${show(w)}`);
  const of143 = messageIndices(ok, tables, { MODEL, GUI_MESSAGES, SHIFTED_FROM });
  const all = (m) => [...tables.index_msg.keys()].some((i) => tables.has_message(i, m));
  const wrong = CONTROL_ROWS.flatMap((r) => r.gui.map((i, k) => [r.id, i, api.get(r.id).gui[k]])).filter(([, i, g]) => i !== null && (g === null ? all(of143(i)) : !tables.has_message(g, of143(i))));
  ok(!wrong.length, `${MODEL}: rows at another message's index: ${show(wrong.slice(0, 8))}`);
  if (MODEL === 'E143') ok(CONTROL_ROWS.every((r) => show(api.get(r.id).gui) === show(r.gui)), 'E143: the rows\' indices are its own');
  else ok(CONTROL_ROWS.some((r) => r.gui.some((i) => i !== null && !tables.has_message(i, of143(i)))), `${MODEL} control: E143's indices name other messages in its map`);
  return { checks, bad };
}

// 4.7.50: the dial functions beyond the shooting screen's first set and playback, each detent through IRQ 318, on E143,
// E146 and E147 (the settings by the body's own names). On E143 the firmware's own handlers are observed too.
//   menu   the tab page: the main dial moves the page, the sub dial the tab, neither reading group 170; a list (Setup
//          page 1 row 2): both dials move the cursor, the main dial "+" down and the sub dial "+" up. Group 170 at 21
//          (MODE_DIAL_MAIN_ / SUB_MENU 2 / 3, written raw; 22 by default): the main dial no longer moves it, the sub
//          dial still does (the control)
//   lever  the Fn lever at its second position with MODE_LEVER_SWITCH_TYPE 8 (written raw): P, A, S and M take the
//          MODE_DIAL_*_CHANGE_* settings (1266..1273); the controls: the type at its default 4, and the lever's first
//          position, take the first set
//   movie  the dials at Movie: the settings of MODE_MOVIE_DIAL_*, by MODE_EXPOSE 76, 77, 89 and 90 (E143: the last
//          three written raw); with MODE_MOVIE_LEVER_SWITCH_TYPE 8 at the second position the microphone level
//   grip   (E143, E146) grip 2's dials: not posted while the grip is away (the control), turned on by EV_GRIP2_DETECT,
//          then the main and sub dial's functions through dials 0x01010004 / 0x01010005, off again when it goes
export const DIAL_FUNCTION_BODIES = ['E146', 'E147'];
const TAB_MAIN = 0x511BD4AD, TAB_SUB = 0x511BD526, LIST_MAIN = 0x51162A69, API_GET = 0x50B4E86D, GRIP_SWITCH = 'fw_2003';
export async function dialFunctions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const show = (x) => JSON.stringify(x);
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { BY_ID } = await import('../src/lab/play.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const NM = settingNames(MODEL), id = (n) => NM.id(n), lab143 = MODEL === 'E143';
  const { pl, s, lab, sets, raw } = await session('native', null, path.join(J, `out/test-dialfn-${MODEL}`));
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(100); s.key(k, 'up'); s.camapp.pump(); idle(900); };
  const sw = (cid, v) => { s.switch_input(cid, v); s.camapp.pump(); idle(1000); };
  const set = (name, v) => { lab.call(A(RAW_SET), { d0: id(name), d1: v }, null, null, 200000); };
  const get = (name) => raw(id(name));
  const gui = () => s.status().gui_name, frame = () => s.frame()[2];
  const seen = [], steps = [], enc = lab.sim.m.devices.encoder;
  if (lab143) {
    lab.observe(TAB_MAIN, (L, r) => seen.push(['tab main', r.d1 | 0]), 'T-TABMAIN');
    lab.observe(TAB_SUB, (L, r) => seen.push(['tab sub', r.d1 | 0]), 'T-TABSUB');
    lab.observe(LIST_MAIN, (L, r) => seen.push(['list main', r.d1 | 0]), 'T-LISTMAIN');
    lab.observe(API_GET, (L, r) => { if ((r.d0 & 0xFFFF) === id('MODE_DIAL_MAIN_MENU')) seen.push(['get 170']); }, 'T-APIGET');
    lab.observe(DIAL_STEP, (L, r) => steps.push([r.d0 >>> 0, r.d1 | 0]), 'T-DIALSTEP');
  }
  const total = () => enc.turns.reduce((a, b) => a + b, 0);
  let inMenu = true;                                   // the frames are compared in the menu only
  const turn = (which, n) => {
    seen.length = 0; steps.length = 0; sets.length = 0;
    const n0 = total(), r = s.dial_input(which, n);
    idle(300);
    return { path: r.dial?.path, turns: total() - n0, codes: (r.uiin ?? []).map((x) => x.code), unread: r.dial_unread, seen: [...seen], steps: [...steps], sets: [...sets], frame: inMenu ? frame() : null };
  };
  const native = (t) => t.path === 'encoder' && t.turns === 1 && t.codes.length === 1 && !t.unread;
  const tag = (which, n) => `${MODEL} ${which.toUpperCase()}${n > 0 ? '+' : ''}${n}`;

  // the menu's tab page
  key('menu');
  ok(/^SS_MENU\//.test(gui()), `${MODEL} MENU: ${gui()}`);
  const page = frame(), moved = [];
  for (const which of ['main', 'sub']) {
    const a = turn(which, 1), b = turn(which, -1);
    moved.push(a.frame);
    ok(native(a) && native(b) && !same(a.frame, page) && same(b.frame, page), `${tag(which, 1)} then -1 on the tab page: ${show([a.path, a.codes, b.codes])}, moved ${!same(a.frame, page)}, back ${same(b.frame, page)}`);
    if (lab143) ok(show([a.seen, b.seen]) === show([[[`tab ${which}`, -1]], [[`tab ${which}`, 1]]]), `${tag(which, 1)}, -1: the tab viewer's handler and no read of 170: ${show([a.seen, b.seen])}`);
  }
  ok(!same(moved[0], moved[1]), `${MODEL} tab page: the main dial's page is not the sub dial's`);
  // a list of the menu, the group at 22 and at 21
  key('down'); key('ok');
  const top = frame();
  ok(/^SS_MENU\//.test(gui()) && !same(top, page), `${MODEL} the list: ${gui()}`);
  for (const [group, main, sub] of [[22, 3, 2], [21, 2, 3]]) {
    set('MODE_DIAL_MAIN_MENU', main); set('MODE_DIAL_SUB_MENU', sub);
    const m1 = turn('main', 1), m2 = turn('main', -1), s1 = turn('sub', 1), s2 = turn('sub', -1);
    ok([m1, m2, s1, s2].every(native), `${MODEL} group ${group}: each detent through the encoder: ${show([m1, m2, s1, s2].map((t) => [t.path, t.turns, t.codes, t.unread]))}`);
    ok(same(m1.frame, top) === (group === 21) && same(m2.frame, top), `${MODEL} group ${group}, MAIN+1: the cursor ${same(m1.frame, top) ? 'stays' : 'moves'}, MAIN-1 back ${same(m2.frame, top)}`);
    ok(!same(s1.frame, top) && same(s2.frame, top), `${MODEL} group ${group}, SUB+1: the cursor ${same(s1.frame, top) ? 'stays' : 'moves'}, SUB-1 back ${same(s2.frame, top)}`);
    if (lab143) {
      ok(show(m1.seen) === show([['list main', -1], ['get 170']]) && s1.seen.length === 0, `group ${group}: the list's main handler reads 170, the sub dial's path does not: ${show([m1.seen, s1.seen])}`);
      if (group === 22) {
        // three rows: MAIN+1 is the second, SUB+1 (up from the first, wrapping) the third, which MAIN+1 twice gives too
        turn('main', 1);
        const third = turn('main', 1).frame;
        ok(!same(m1.frame, s1.frame) && same(third, s1.frame), 'the list: MAIN+1 goes down, SUB+1 up');
        turn('main', -1); turn('main', -1);
      }
    }
  }
  set('MODE_DIAL_MAIN_MENU', 3); set('MODE_DIAL_SUB_MENU', 2);
  key('menu'); key('menu');
  inMenu = false;
  ok(lab.state() === SHOOTING, `${MODEL} back on the shooting screen: ${gui()}`);

  // what a pair of detents changes: per dial [its setting, the way of "+" (MAIN+1 up, SUB+1 down)]; the value moves
  // that way and comes back, and the other dial's setting stays
  const pair = (what, mainSet, subSet, dials = ['main', 'sub'], ids = [MAIN, SUB]) => {
    dials.forEach((which, k) => {
      const mine = k ? subSet : mainSet, other = k ? mainSet : subSet, v0 = get(mine), o0 = get(other);
      const a = turn(which, 1), v1 = get(mine), o1 = get(other), b = turn(which, -1);
      ok(native(a) && native(b) && v1 !== v0 && get(mine) === v0 && (mine === other || o1 === o0), `${tag(which, 1)}, ${what}: ${mine} ${v0} -> ${v1} -> ${get(mine)}, ${other} ${o0} -> ${o1}, ${show([a.codes, a.unread])}`);
      if (lab143) {
        ok(show(a.sets) === show([[k ? 'down' : 'up', id(mine)]]) && show(b.sets) === show([[k ? 'up' : 'down', id(mine)]]), `${tag(which, 1)}, -1, ${what}: ${show([a.sets, b.sets])}`);
        if (ids) ok(show(a.steps) === show([[ids[k], k ? -1 : 1]]), `${tag(which, 1)}, ${what}: the dial step ${show(a.steps)}`);
        else ok(a.steps.length === 0, `${tag(which, 1)}, ${what}: the dial step is not reached: ${show(a.steps)}`);
      }
    });
  };
  const names = s.status().mode_dial_positions.map((x) => x.name);
  const lever = BY_ID.get('lever').status === 'wired' && !!BY_ID.get('lever').uiin;
  // the Fn lever's second position (bit 0; the session starts at the first, bit 1)
  const TYPE = 'MODE_LEVER_SWITCH_TYPE', WB = 'MODE_WB_STILL', ISO = 'MODE_ISO_STILL', EXP = 'MODE_EXPREV';
  ok(lever, `${MODEL}: the Fn lever is wired: ${BY_ID.get('lever').reason ?? 'yes'}`);          // (all three bodies have it)
  if (lever) {
    ok(get(TYPE) === 4, `${MODEL} ${TYPE} ${get(TYPE)}, want 4 on the blank store`);
    sw('lever', 0);
    pair('type 4, the second position (the control)', 'MODE_PROGRAM_SHIFT', EXP);
    set(TYPE, 8);
    pair('P, CHANGE', WB, ISO);
    sw('lever', 1);
    pair('type 8, the first position (the control)', 'MODE_PROGRAM_SHIFT', EXP);
    if (lab143) {
      for (const [m, mainSet, subSet] of [['A', WB, ISO], ['S', WB, ISO], ['M', ISO, EXP]]) {
        sw('mode_dial', names.indexOf(m)); sw('lever', 0); set(TYPE, 8);     // the mode change recalls the type
        pair(`${m}, CHANGE`, mainSet, subSet);
        set(TYPE, 4); sw('lever', 1);
      }
      sw('mode_dial', names.indexOf('P'));
    }
    set(TYPE, 4);
  }

  // grip 2's dials
  if (BY_ID.get('grip2_main_dial').status === 'wired') {
    for (const which of ['grip2_main', 'grip2_sub']) {
      const t = turn(which, 1);
      ok(t.turns === 1 && t.codes.length === 0 && /did not read the counter word/.test(t.unread ?? '') && t.steps.length === 0, `${tag(which, 1)}, the grip away: turned ${t.turns}, posted ${show(t.codes)}, ${t.unread}`);
    }
    sw(GRIP_SWITCH, 0);
    pair('the grip there', 'MODE_PROGRAM_SHIFT', EXP, ['grip2_main', 'grip2_sub'], [0x01010004, 0x01010005]);
    const t0 = turn('grip2_main', 1), t1 = turn('grip2_sub', 1);
    ok(show([t0.codes, t1.codes]) === show([['0x02032104'], ['0x02032105']]), `${MODEL} the grip's codes: ${show([t0.codes, t1.codes])}`);
    turn('grip2_main', -1); turn('grip2_sub', -1);
    sw(GRIP_SWITCH, 1);
    const t = turn('grip2_main', 1);
    ok(t.codes.length === 0 && !!t.unread, `${MODEL} the grip gone again: ${show(t.codes)}, ${t.unread}`);
  } else ok(MODEL === 'E147', `${MODEL}: no grip 2 dial wired`);

  // Movie
  if (MODEL === 'E147') sw('still_movie', 1); else sw('mode_dial', names.indexOf('MOVIE'));
  idle(1000);
  ok(get('MODE_MOVIE') === 1 && lab.state() === SHOOTING, `${MODEL} Movie: MODE_MOVIE ${get('MODE_MOVIE')}, ${gui()}`);
  const AV = 'MODE_APERTURE_MOVIE', TV = 'MODE_SHUTTER_MOVIE', first = get('MODE_EXPOSE');
  if (first === 76) pair('Movie P', EXP, EXP); else ok(false, `${MODEL} Movie: MODE_EXPOSE ${first}, want 76`);
  if (lab143) {
    for (const [e, mainSet, subSet] of [[77, AV, EXP], [89, TV, EXP], [90, TV, AV]]) { set('MODE_EXPOSE', e); pair(`Movie, MODE_EXPOSE ${e}`, mainSet, subSet); }
    set('MODE_EXPOSE', 76);
    sw('lever', 0); set('MODE_MOVIE_LEVER_SWITCH_TYPE', 8);
    // the four CHANGE settings of 76 name MODE_MIC_LEVEL (650), which the application steps itself: 650 with the
    // microphone jack empty, the start, and 652 with a plug in it (docs/hle-gaps/4.5.md 4.5.8)
    pair('Movie P, CHANGE', 'MODE_MIC_LEVEL', 'MODE_MIC_LEVEL', ['main', 'sub'], null);
    sw('fw_1712', 0);
    pair('Movie P, CHANGE, a microphone plugged in', 'MODE_MIC_LEVEL_LINE_IN', 'MODE_MIC_LEVEL_LINE_IN', ['main', 'sub'], null);
  }
  pl.close_session?.();
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--event-map')) {
  const { loadImage } = await import('../checks/lib/env.mjs'), { Tables } = await import('../src/lab/play.mjs');
  console.log(JSON.stringify([...Tables.of(loadImage()).index_msg]));
  process.exit(0);
}
if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--indices')) {
  const r = await dialIndices();
  console.log(`the event map below the shifted indices, ${process.env.OM_EMU_MODEL ?? 'E143'} against E143: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--functions')) {
  const r = await dialFunctions();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`the dials in the menu, at Movie, the lever's set and the grip on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--body')) {
  const r = await dialEncoderBody();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`dial encoder path on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
} else if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--controls')) {
    const c = await dialControls();
    console.log(`the dial controls: ${c.checks - c.bad.length}/${c.checks}`);
    c.bad.forEach((x) => console.log('  ', x));
    process.exit(c.bad.length ? 1 : 0);
  }
  const r = await dialCompSessions(), g = await dialSignModes(), p = await dialPlaySession();
  console.log(`dial turn and exposure compensation: ${r.checks - r.bad.length}/${r.checks}; the sign and the dials at A, S and M: ${g.checks - g.bad.length}/${g.checks}; the dials in playback: ${p.checks - p.bad.length}/${p.checks}`);
  [...r.bad, ...g.bad, ...p.bad].forEach((x) => console.log('  ', x));
  process.exit(r.bad.length + g.bad.length + p.bad.length ? 1 : 0);
}
