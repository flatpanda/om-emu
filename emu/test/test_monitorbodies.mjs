// The monitor's normal position at the start on the bodies beside E143, E146 and E147 (src/lab/play.mjs MONITOR_NORMAL,
// A-MONPINS-2, H-LVSTATE; src/fw/facts.mjs evfRefused, lvStateSetting; docs/model-survey.md finding 180), on the
// process's model (OM_EMU_MODEL):
//   monitorBodyUnits    (no session, every body) the positions at which getOutputDisplay refuses the EVF, the start's
//                       states of the monitor's switches that follow from them, the same in the idle image, the id of
//                       MODE_LV_STATE and its name, and the firmware's setting write right after the getter
//   monitorBodySession  the start at the Shooting module's word 0 with A-MONPINS-2 listed and A-MONPINS-1 not; |o|
//                       takes the TFT to the Super Control Panel and back where the body has MODE_LV_STATE; the eye
//                       sensor to the EVF and back with every answer getOutputDisplay's own (6, then 2); MENU and
//                       PLAY with the eye there: the menu on the TFT on FIXES_TFT (docs/hle-gaps/4.9.md 4.9.13), the
//                       EVF again at its close, S-OUTDISP answering nowhere. On a monitor that
//                       turns with a mirrored AF target (E134, E139, E144, E148) three lefts move the target left
//                       Controls: monpins-selfie gives the word 4 where the switches allow it, S-OUTDISP answers, and
//                       the lefts mirrored; on a monitor that tilts, lifted, getOutputDisplay refuses the EVF and
//                       S-OUTDISP answers; menu-keeps-evf (its answer until 4.9.13): the menu stays on the EVF
//   node emu/test/test_monitorbodies.mjs [units|session]
import fs from 'node:fs';
import { partNamed } from './testrun.mjs';

// what the rules read (D) and the start gives (X): refused, the states of [0x2403, 0x2402, 0x2401] (null: the body has
// no such switch), MODE_LV_STATE's id; evf: the body has a finder; keys: |o| is wired; af: the target is mirrored
const TURNS = [1, 0, 1];
export const BODIES = {
  E118: { refused: [3, 4], states: TURNS, lv: 453, evf: true },
  E120: { refused: [2, 3], states: [null, 1, null], lv: 453, evf: true, keys: true },
  E122: { refused: [2, 3, 4], states: [1, 1, 1], lv: 453, evf: true, keys: true },
  E125: { refused: [3, 4, 6], states: TURNS, lv: 453, evf: true, keys: true },
  E129: { refused: [3, 4], states: [null, null, null], lv: 453 },
  E130: { refused: [2, 3], states: [null, 1, null], lv: null, evf: true },
  E132: { refused: [3, 4], states: [null, null, null], lv: 453 },
  E133: { refused: [2, 3], states: [null, null, 1], lv: null },
  E134: { refused: [3, 4, 6], states: TURNS, lv: 452, evf: true, keys: true, af: true },
  E137: { refused: [3, 4, 5], states: TURNS, lv: 452, evf: true, keys: true },
  E139: { refused: [3, 4, 6], states: TURNS, lv: 452, evf: true, keys: true, af: true },
  E140: { refused: [2, 3], states: [null, 1, 1], lv: null, evf: true },
  E142: { refused: [2, 3], states: [null, null, 1], lv: null },
  E143: { refused: [3, 4, 6], states: TURNS, lv: 452 },
  E144: { refused: [3, 4, 6], states: TURNS, lv: 452, evf: true, keys: true, af: true },
  E145: { refused: [3, 4], states: [null, null, null], lv: 453 },
  E146: { refused: [3, 4, 6], states: TURNS, lv: 452 },
  E147: { refused: [3, 4, 6], states: TURNS, lv: 452 },
  E148: { refused: [3, 4, 6], states: TURNS, lv: 452, evf: true, keys: true, af: true },
};
// the bodies whose application fixes the output to the TFT at MENU (X: the word src/fw/facts.mjs fixedOutput reads)
const FIXES_TFT = ['E118', 'E120', 'E122', 'E125', 'E130', 'E134', 'E137', 'E139', 'E140', 'E144'];
const INTERNAL_EVF = 6, LEGACY_SCP = 3, TFT = 2, SELFIE = 4;
const show = (x) => JSON.stringify(x);

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function monitorBodyUnits() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const want = BODIES[MODEL];
  const { loadImage } = await import('../checks/lib/env.mjs');
  const P = await import('../src/lab/play.mjs'), M = await import('../src/lab/menu.mjs');
  const { OUTPUT_DISPLAY } = await import('../src/lab/camapp.mjs');
  const { evfRefused } = await import('../src/fw/facts.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const image = loadImage();
  ok(show(evfRefused(image, OUTPUT_DISPLAY)) === show(want.refused), `${MODEL}: getOutputDisplay refuses the EVF at ${show(evfRefused(image, OUTPUT_DISPLAY))}, want ${show(want.refused)}`);
  P.apply_uiin_layout(image);
  const { groups } = P.uiin_layout(image);
  const states = (imgs) => P.MONITOR_CODES.map((code) => {
    for (let g = 0; g < groups.length; g++) for (const [b, bit, c, , pol] of groups[g].entries) if (c === code) return ((imgs[g][b] >> bit) & 1) === pol ? 0 : 1;
    return null;
  });
  const now = states(P.idle_images());
  ok(show(now) === show(want.states) && P.monitorNormalStart() === want.states.some((x) => x !== null), `${MODEL}: the idle image's states of 0x2403, 0x2402, 0x2401: ${show(now)}, want ${show(want.states)}`);
  const sel = P.idle_images();
  P.monitor_states(sel, P.MONITOR_SELFIE);
  ok(show(states(sel)) === show(want.states.map((x, i) => (x === null ? null : P.MONITOR_SELFIE[i]))), `${MODEL}: control: the selfie states read back ${show(states(sel))}`);
  const lv = P.lv_state_setting(image);
  ok(lv === want.lv, `${MODEL}: MODE_LV_STATE's id read as ${lv}, want ${want.lv}`);
  let name = null;
  try { name = lv === null ? null : settingNames(MODEL).name(lv); } catch (e) { if (!/no table/.test(e.message)) throw e; }   // a build without the names
  ok(name === null || name === 'MODE_LV_STATE', `${MODEL}: setting ${lv} is ${name}`);
  // the getter and the setting write are each a wrapper `exthu d0; call d16; ret [],4`, told apart by the call's registers
  // and frame size: f0 14 at the getter, e0 10 at the write. The wrapper 18 bytes before the getter, which finding 180 took
  // for the write once, has others
  const wrap = (a, regs, size) => { const o = a - 0x50000000; return image[o] === 0x1C && image[o + 1] === 0xCD && image[o + 4] === regs && image[o + 5] === size && image[o + 6] === 0xDF; };
  const near = (a) => { const o = a - 0x50000000; return [...image.subarray(o, o + 18)].map((x) => x.toString(16).padStart(2, '0')).join(' '); };
  ok(wrap(M.GETTER, 0xF0, 0x14) && wrap(M.SETTING_SET, 0xE0, 0x10) && !wrap(M.GETTER - 18, 0xE0, 0x10), `${MODEL}: the setting getter and write: ${near(M.GETTER)}`);
  return t;
}

// a session of the process's model (no card, no store of the user's: the Player's env gives neither), its
// getOutputDisplay answer and the frame's hash after a token; mutant: monpins-selfie
async function open(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { OUTPUT_DISPLAY } = await import('../src/lab/camapp.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = () => pl.session;
  const step = (token) => {
    for (const x of stepInputs(parseToken(token))) {
      const seq = pl.submit(x.type === 'wait' ? { type: 'token', token: `WAIT:${x.ms}` } : x);
      pl.tick();
      const r = pl.pop_result(seq);
      if (!r || r.error) throw new Error(`${token}: ${r?.error ?? 'no result after its tick'}`);
    }
    return createHash('sha256').update(Buffer.from(Uint32Array.from(s().frame('boundary', false)[2]).buffer)).digest('hex').slice(0, 16);
  };
  return { step, s, output: () => s().lab.call(OUTPUT_DISPLAY, null, null, null, 2000000).d0 >>> 0, used: () => pl.stand_ins_in_use(), close: () => pl.close_session() };
}
// until the start's date prompt has given way to the shooting screen (panel 10), 6 s at the most
function shooting(x) {
  for (let i = 0; i < 12 && x.s().lab.panels.at(-1)?.[1] !== 10; i++) x.step('wait:500');
  x.step('wait:500');
}
// the centre of the AF target's green box on the frame, as test_monitorpos.mjs finds it, over the frame's width
function target(s) {
  const [w, h, words] = s.frame('boundary', false);
  let x0 = w, x1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = words[y * w + x];
    if (((c >> 16) & 255) < 64 && ((c >> 8) & 255) < 80 && (c & 255) > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  }
  return x1 >= 0 ? (x0 + x1) / 2 / w : null;
}

export async function monitorBodySession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const want = BODIES[MODEL];
  if (!want.states.some((x) => x !== null)) return t;
  // the GUI's state and the display after each key
  const screens = (x) => ['menu', 'menu', 'play', 'play'].map((k) => { x.step(k); return [x.s().lab.state(), x.s().device]; });
  // the last session (one at a time): S-OUTDISP answering the EVF over the TFT the application has fixed: the menu
  // stays on the EVF
  const fixedControl = async () => {
    if (!FIXES_TFT.includes(MODEL)) return;
    const m = await open('menu-keeps-evf');
    shooting(m); m.step('eye');
    const before = m.s().device;
    let devices = [], err = '';
    try { devices = screens(m).map(([, d]) => d); } catch (e) { err = `: ${e.message}`; }
    const answers = m.s().camapp.outdisp_answers;
    ok(!err && before === 'evf' && devices.length === 4 && devices.every((d) => d === 'evf') && answers > 0,
      `${MODEL}: control menu-keeps-evf: MENU and PLAY from the ${before}: ${devices}; S-OUTDISP answered ${answers}${err}`);
    try { m.close(); } catch { /* the session stopped in the step */ }
  };
  const n = await open(null);
  shooting(n);
  const used = n.used();
  ok(n.s().monitor_position() === 0 && used.includes('A-MONPINS-2') && !used.includes('A-MONPINS-1') && used.includes('H-LVSTATE') === (want.lv !== null) && n.output() === TFT,
    `${MODEL}: the start: word ${n.s().monitor_position()}, getOutputDisplay ${n.output()}, ${used.filter((x) => /MONPINS|LVSTATE/.test(x)).join(' ')}`);
  if (want.keys) {
    // four presses: the start's own frame is not the first live view's again (its histogram box, 4.7.37), so the pairs
    // are compared with each other
    const o = [], f = [];
    for (let i = 0; i < 4; i++) { n.step('lvkey'); f.push(n.step('wait:1000')); o.push(n.output()); }
    ok(show(o) === show([LEGACY_SCP, TFT, LEGACY_SCP, TFT]) && f[0] === f[2] && f[1] === f[3] && f[0] !== f[1], `${MODEL}: |o| four times: getOutputDisplay ${o}; frames ${f.join(' ')}`);
  }
  if (want.evf) {
    n.step('eye');
    const dev = n.s().device, o = n.output();
    n.step('wait:1000'); n.step('eye');
    ok(dev === 'evf' && o === INTERNAL_EVF && n.s().device === 'tft' && n.output() === TFT && n.s().camapp.outdisp_answers === 0 && !n.used().includes('S-OUTDISP'),
      `${MODEL}: the eye sensor: ${dev}, getOutputDisplay ${o}, then ${n.s().device} ${n.output()}; S-OUTDISP answered ${n.s().camapp.outdisp_answers}`);
    // MENU with the eye at the finder: the application of FIXES_TFT fixes the output to the TFT for it, and gives the
    // EVF back at the menu's close; elsewhere the function takes the EVF itself. The control: fixedControl
    const fixes = FIXES_TFT.includes(MODEL);
    n.step('eye');
    const got = screens(n), seen = got.map(([x]) => x), on = got.map(([, d]) => d), kept = n.s().camapp.outdisp_answers;
    n.step('eye');
    ok(seen[0] !== 0x0108 && seen[1] === 0x0108 && seen[2] !== 0x0108 && seen[3] === 0x0108 && show(on) === show([fixes ? 'tft' : 'evf', 'evf', 'evf', 'evf']) && n.s().device === 'tft' && kept === 0,
      `${MODEL}: MENU and PLAY on the EVF: ${seen.map((x) => x.toString(16))}, ${on}, then ${n.s().device}; S-OUTDISP answered ${kept}`);
    if (want.states[1] === 1) {                      // a monitor that tilts: lifted
      const { BY_ID } = await import('../src/lab/play.mjs');
      n.step(`switch:monitor=${BY_ID.get('monitor').uiin[5]}`);
      n.step('eye');
      const a = n.s().camapp.outdisp_answers - kept;
      ok(!n.s().monitor_takes_evf() && a > 0 && n.used().includes('S-OUTDISP'), `${MODEL}: control: the monitor lifted: S-OUTDISP answered ${a} time(s)`);
    }
  }
  if (!want.af) { n.close(); await fixedControl(); return t; }
  const lefts = (x) => { for (let i = 0; i < 3; i++) x.step('left'); return target(x.s()); };
  const an = lefts(n);
  n.close();
  const c = await open('monpins-selfie');
  shooting(c);
  const word = c.s().monitor_position(), cu = c.used(), as = lefts(c);
  c.close();
  ok(an !== null && an < 0.5, `${MODEL}: three lefts put the AF target at ${an} of the width`);
  ok(word === SELFIE && cu.includes('A-MONPINS-1') && !cu.includes('A-MONPINS-2') && as !== null && as > 0.5, `${MODEL}: control monpins-selfie: word ${word}, the AF target at ${as}`);
  await fixedControl();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session']);
  let failed = 0;
  for (const [name, fn] of [['units', monitorBodyUnits], ['session', monitorBodySession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    fs.writeSync(1, `the monitor's position on ${process.env.OM_EMU_MODEL ?? 'E143'}, ${name}: ${r.checks - r.bad.length}/${r.checks}\n${r.bad.map((x) => `   ${x}\n`).join('')}`);
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
