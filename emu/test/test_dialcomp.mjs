// A dial turn and the exposure compensation at P (docs/hle-gaps/4.7.md 4.7.28; E143's addresses): H-DIALSTEP's
// detent reaches the camera application's dial step 0x5106548c (dial 0x01010001 main / 0x01010002 sub, direction
// +-1), which looks up the dial's setting (0x5104c12e: MODE_EXPREV 2 for the sub dial, MODE_PROGRAM_SHIFT 86 for the
// main dial at P), runs the function-execute check 0x51052fce (its first condition CHECK_LLPSW_KEY_IS_NOT_PRESS,
// 0x51053669: getKeyState(30), UI_IN's EV_PRESS_LLPSW 0x121c released) and changes the setting through
// setSettingUp 0x5104dff1 / setSettingDown 0x5104e034 (the API's setSetting, vt+4 with 1 / 2). With +/- held
// (SETVAL 0x0202) the GUI writes MODE_EXPREV itself (vt+4 from 0x5118253c). The value moves by 85 a step and the
// shooting screen's compensation readout with it.
//   dialCompSessions  E143's default session (control camapp 3, the native lens): SUB+1 lowers MODE_EXPREV to -85
//                     and repaints the readout, SUB-1 brings 0 and the start's pixels back; MAIN+1 at P is the
//                     program shift (86), the readout unchanged (the control: the readout compare is not vacuous);
//                     MAIN+1 with +/- held raises MODE_EXPREV to 85 and the release keeps it. Then a session with
//                     S-LENS (control camapp 1; camapp 3 with S-LENS stops in TAKE's probe): LLPSW stays pressed,
//                     the check's first condition answers 0 and no dial turn reaches setSetting (the drop 4.7.28
//                     names)
//   node emu/test/test_dialcomp.mjs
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

async function session(lensOption, camapp, out) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  fs.rmSync(out, { recursive: true, force: true });
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000, nvram: fileNvram(path.join(out, 'nvram.json')), lens: lensOption };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(camapp ? { camapp } : {}) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  s.idle_slice(lab.lab_time() + 1500e6);
  const sets = [], llpsw = [];
  lab.observe(SET_UP, (L, r) => sets.push(['up', r.d0 & 0xFFFF]), 'T-SETUP');
  lab.observe(SET_DOWN, (L, r) => sets.push(['down', r.d0 & 0xFFFF]), 'T-SETDOWN');
  let inCheck = false;
  lab.observe(LLPSW_CHECK, () => { inCheck = true; }, 'T-LLPSW');
  lab.observe(LLPSW_CHECK_RET, (L, r) => { if (inCheck) llpsw.push(r.d0 | 0); inCheck = false; }, 'T-LLPSWRET');
  const raw = (id) => lab.call(RAW_GET, { d0: id }, null, null, 200000).d0 | 0;
  const dial = (which, n) => { sets.length = 0; llpsw.length = 0; const r = s.dial_input(which, n); s.idle_slice(lab.lab_time() + 500e6); return r; };
  return { pl, s, lab, sets, llpsw, raw, dial };
}

export async function dialCompSessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const show = (x) => JSON.stringify(x);
  {
    const { pl, s, lab, sets, llpsw, raw, dial } = await session('native', null, path.join(J, 'out/test-dialcomp'));
    const gui = () => `0x${lab.state().toString(16)}`;
    ok(lab.state() === SHOOTING && !!s.lens, `the default session starts on the shooting screen with the native lens: GUI ${gui()}, lens ${!!s.lens}`);
    ok(pl.stand_ins_in_use().includes('H-DIALSTEP'), 'H-DIALSTEP is listed in use');
    ok(raw(MODE_EXPREV) === 0, `MODE_EXPREV at the start: ${raw(MODE_EXPREV)}`);
    const start = readout(s.frame());
    let r = dial('sub', 1);
    ok(!r.dial_unread, `SUB+1: ${r.dial_unread}`);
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await dialCompSessions();
  console.log(`dial turn and exposure compensation: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
