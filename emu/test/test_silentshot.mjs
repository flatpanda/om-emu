// Silent Single (the drive's value 30, the electronic shutter) on TAKE_MAIN's still states (src/lab/take.mjs STILL,
// S-TAKEPIC at StlTake; docs/hle-gaps/4.3.md 4.3.71). At rs_flg 1 StlTake waits for event 0x100 bit 0x400 from its
// capture request (token 40, the pending word 2's 0x8), not from its readout request (token 39, word 0's 0x80), and
// until 4.3.71 the lab sent the readout's alone: the first silent picture left TAKE_MAIN in StlTake, so no later shot,
// MENU or PLAY came.
//   silentSession  (firmware, OM_EMU_MODEL: E143, E146, E147) two full shots at drive 30: a picture and a file each,
//                  token 40 and no 39, TAKE_MAIN back in Idle with its four pending words 0, no error 0x25002003 (a
//                  pending bit cleared that is not set); then a mechanical shot at drive 0 with token 39 and no 40
//                  (E143 and E146, where the Drive button and the main dial set the drive; E147's Drive button is not
//                  wired, 0x1231, so there the group's setter makes the change and the mechanical shot comes first);
//                  MENU and PLAY answer
//   control        the mutant no-rsevent (the capture's 0x400 never sent, the lab until 4.3.71): the first silent shot
//                  has its picture and leaves TAKE_MAIN in StlTake on word 2's 0x8, the second has none and MENU does
//                  not open
//   node emu/test/test_silentshot.mjs
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';

const DRIVE = 3265, SILENT = 30, STLTAKE = 14, NOT_PENDING = 0x25002003;
// TAKE_MAIN's state and its four pending words after it (0x62a3f03c..0x62a3f048, 0x5039a192)
const STATE = A(0x62A3F018), WORDS = [0x24, 0x28, 0x2C, 0x30];
const KEYED = MODEL !== 'E147';

async function open(mutant = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, action) => { s.key(k, action); ca.pump(); };
  const press = (k, ms) => { key(k, 'down'); idle(150); key(k, 'up'); idle(ms); };
  const state = () => { const b = lab.sim.read(STATE, 2); return b[0] | b[1] << 8; };
  const words = () => WORDS.map((o) => lab.sim.u32(STATE + o) >>> 0);
  // a full shot: the pictures, the tokens 39 and 40 TAKE_MAIN took, TAKE_MAIN after it, the error codes but the idle
  // frame's 0x39000903 (by code, in order)
  const shot = () => {
    const n0 = ca.images.length, r0 = take.requests.length, e0 = lab.kernel.errors.length;
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(3000);
    const tokens = take.requests.slice(r0).filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && (q.token === 39 || q.token === 40)).map((q) => q.token);
    return { pics: ca.images.length - n0, tokens: tokens.join(), state: state(), words: words(), errs: lab.kernel.errors.slice(e0).map(([c]) => c >>> 0).filter((c) => c !== 0x39000903), drive: lab.get(DRIVE) };
  };
  // the drive by the Drive button and N detents of the main dial, or its group's record of the value by the setter
  const by_keys = (n) => { press('drive', 400); s.dial_input('main', n); ca.pump(); idle(400); press('ok', 600); };
  const by_setter = (value) => {
    const d = lab.descriptor(DRIVE), sim = lab.sim, allowed = sim.u32(d.address + 4) >>> 0, table = sim.u32(d.address + 8) >>> 0;
    const b = sim.read(d.address + 12, 4), size = b[2] | b[3] << 8, n = (b[0] | b[1] << 8) / size;
    const i = Array.from({ length: n }, (_, k) => sim.u32(table + 4 * k) >>> 0).indexOf(value);
    s.set_group(DRIVE, Array.from({ length: size / 4 }, (_, k) => sim.u32(allowed + size * i + 4 * k) >>> 0));
    idle(500);
  };
  idle(1500);
  return { pl, s, ca, idle, press, shot, by_keys, by_setter, gui: () => s.status().gui_name };
}
const brief = (o) => `${o.pics} picture(s) at drive ${o.drive}, tokens ${o.tokens || 'none'}, state ${o.state}, pending ${o.words.map((w) => w.toString(16)).join(' ')}, errors ${o.errs.map((c) => c.toString(16)).join(' ')}`;

export async function silentSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const clean = (o) => o.pics === 1 && o.state === 0 && o.words.every((w) => w === 0) && !o.errs.includes(NOT_PENDING);
  let tag = `${MODEL}, Silent Single`, x = null;
  try {
    x = await open();
    const { ca, press, shot, by_keys, by_setter, gui } = x, shots = [];
    let mech = null;
    if (KEYED) { by_keys(+1); shots.push(shot(), shot()); by_keys(-1); mech = shot(); } else { mech = shot(); by_setter(SILENT); shots.push(shot(), shot()); }
    shots.forEach((o, k) => ok(clean(o) && o.drive === SILENT && o.tokens === '40',
      `${tag} shot ${k + 1}: a picture, the capture's 0x400 (token 40) and not the readout's (39), TAKE_MAIN Idle, no pending bit, no 0x25002003: ${brief(o)}`));
    ok(clean(mech) && mech.drive === 0 && mech.tokens === '39', `${tag}, the mechanical shot at drive 0: the readout's 0x400 (token 39) alone: ${brief(mech)}`);
    const files = ca.images.map((i) => i.file?.path ?? null);
    ok(files.length === 3 && !files.includes(null) && new Set(files).size === 3, `${tag}: three files on the card: ${files.join(' ')}`);
    press('menu', 600); const menu = gui();
    press('menu', 600); press('play', 1000); const play = gui();
    ok(/^SS_MENU/.test(menu) && /^SS_PLAY/.test(play), `${tag}: MENU and PLAY answer after the shots: ${menu}, ${play}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  tag = `${MODEL}, the mutant no-rsevent`; x = null;
  try {
    x = await open('no-rsevent');
    const { press, shot, by_keys, by_setter, gui } = x;
    if (KEYED) by_keys(+1); else by_setter(SILENT);
    const a = shot(), b = shot();
    ok(a.pics === 1 && a.drive === SILENT && a.tokens === '' && a.state === STLTAKE && a.words[2] === 0x8, `${tag}: the first shot leaves TAKE_MAIN in StlTake on word 2's 0x8: ${brief(a)}`);
    press('menu', 600);
    ok(b.pics === 0 && b.state === STLTAKE && !/^SS_MENU/.test(gui()), `${tag}: no second picture, MENU does not open: ${brief(b)}, ${gui()}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await silentSession();
  console.log(`Silent Single on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((v) => console.log('  ', v));
  process.exit(r.bad.length ? 1 : 0);
}
