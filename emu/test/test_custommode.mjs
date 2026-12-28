// The custom modes' banks (docs/hle-gaps/4.7.md 4.7.65) on E143, E146, E147 and E139 (OM_EMU_MODEL; the addresses in the
// text are E143's, BODIES holds each body's), with MODE_ASPECT_RATIO 269 as the marker:
//   customUnits     (no session) the rule settingBanks (facts.mjs) on every body whose main block is here: one bank
//                   read each, these four's at their disassembly's place; refused without the read and with two of
//                   them. A body whose block is not here is named NOT RUN
//   customDial      the mode dial on the TFT: which banks each change saves (0x503d3fd2's calls) and what they hold,
//                   with the mode's Save Settings (1852..1855) at Reset, where the change made at C1 is lost, and at
//                   Hold, where it comes back; E147 keeps one bank for a mode, the others two (n and n + 4)
//   customTokens    the same through bin/session.mjs's tokens: C1's values read with the dial at P (setting:ID:bank=N), and
//                   the refusals of a bank, a row and a setting that are not there
//   customPositions (E143) what M, S, A and B keep for themselves: the aperture and the shutter speed, by the dials
//   customMenu      (E143) the menu's Custom Mode by keys: Assign at A, Recall at P (P is kept), Save Settings Hold,
//                   Assign's Reset, also at the dial's own C mode, where the defaults come up at once; each with its No
//   customPower     (E143) C1's change over the lever's off: with Save Settings at Hold the next session on the S-NVRAM
//                   file has it in both banks, with Reset (the control) in none
// A change is waited for by its function's return (0x503c4d1e, which sleeps out 400 ms or more), not by a time.
//   node emu/test/test_custommode.mjs [units|dial|tokens|positions|menu|power]
import fs from 'node:fs';
import path from 'node:path';
import { LabError } from '../src/lab/errors.mjs';
import { notRun, partNamed } from './testrun.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const hx = (v) => `0x${(v >>> 0).toString(16)}`, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
class CustomModeError extends LabError {}

// Each body's addresses (D, its disassembly): bankGet the banks' read, ids a row's size, change the dial's change
// function [entry, its ret], save the bank save (d0 the bank); banksOf the banks of the mode Cn; hold the ids of
// the modes' Save Settings; my MODE_MY at Cn
const TWO = { banksOf: (n) => [n, n + 4], my: (n) => n + 4 };
export const BODIES = {
  E143: { ...TWO, bankGet: 0x503EE82B, ids: 2129, change: [0x503C4D1E, 0x503C4E11], save: 0x503D3FD2, hold: [1852, 1853, 1854, 1855] },
  E146: { ...TWO, bankGet: 0x503EAA58, ids: 2150, change: [0x503C5551, 0x503C5644], save: 0x503D03A6, hold: [1852, 1853, 1854, 1855] },
  E139: { ...TWO, bankGet: 0x502CE314, ids: 1876, change: [0x502A9A0C, 0x502A9AFF], save: 0x502B4CAF, hold: [1854, 1855, 1856, 1857] },
  E147: { banksOf: (n) => [n], my: (n) => n, bankGet: 0x503F8791, ids: 2256, change: [0x503CF58F, 0x503CF6E0], save: 0x503DD0DC, hold: [1880, 1881, 1882, 1883, 2176] },
};
const MARK = 269, MODE_MY = 41, MODE_EXPOSE = 24, FLAG = 3000, SAVED = 1, CLEARED = 2, HOLD = 1;
const BANK_LOOP = 0x503D9CE2;            // E143's store reset's loop over the banks
const SET_API = 0x503C49B4;              // the setting write by value, E143's, through A()

// A play session: on it the dial, the keys, the settings and the banks. nvram: a file to keep the settings in
async function customLab(tag, nvram = null) {
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  const body = BODIES[MODEL];
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...(nvram ? { nvram: fileNvram(nvram) } : {}) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft' }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, saves = [];
  let changes = 0;
  lab.observe(body.save, (l, r) => saves.push(r.d0 & 0xFF), `test custom ${tag} save`);
  lab.observe(body.change[1], () => { changes++; }, `test custom ${tag} change`);
  const L = {
    pl, lab, body, MODEL, saves,
    idle(ms) { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); },
    until(what, f, ms = 10000) {
      const to = lab.lab_time() + ms * 1e6;
      while (!f()) { if (lab.lab_time() >= to) throw new CustomModeError(`custom modes: ${what} not within ${ms} ms`); s.idle_slice(lab.lab_time() + 50e6); }
    },
    press(k) { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); L.idle(600); },
    // the dial to a position by its name; the banks the change saved
    dial(re) {
      const k = s.status().mode_dial_positions.findIndex((p) => re.test(p.name)), n = changes, from = saves.length;
      if (k < 0) throw new CustomModeError(`custom modes: no dial position ${re} (${s.status().mode_dial_positions.map((p) => p.name)})`);
      s.switch_input('mode_dial', k);
      cam.pump();
      L.until(`the change to ${re}`, () => changes > n);
      L.idle(300);
      return saves.slice(from);
    },
    turn(id, n) { s.dial_input(id, n); cam.pump(); L.idle(600); },
    texts: () => screenTexts(lab.draw_log, s.frame('boundary')).map((x) => x.text),
    call: (a, regs) => lab.call(a, regs, null, null, 20000000).d0 >>> 0,
    get: (id) => lab.get(id),
    set(id, v) { L.call(A(SET_API), { d0: id, d1: v }); return lab.get(id); },
    bank: (n, id = MARK, row = 0) => L.call(body.bankGet, { d0: id, d1: n, a0: row }),
    marks: (n = 1) => [0, ...body.banksOf(n)].map((b) => L.bank(b)),
    flags: () => Array.from({ length: body.banksOf(1).length === 2 ? 8 : 10 }, (_, i) => lab.get(FLAG + i)),
    walker: () => new MenuWalk({ press: L.press, frame: () => s.frame('boundary'), draws: () => lab.draw_log, steps: () => s.osd_steps() }),
    // the menu to a mode's page and its row `item`: MENU, the sub dial to the shooting menu's first tab, the walker
    menu(mode, item) {
      if (!L.texts().includes(mode) || !L.texts().includes(item)) {
        L.press('s1');
        L.press('menu');
        for (let i = 0; i < 14 && !L.texts().includes('Custom Mode'); i++) L.turn('sub', 1);
        if (!L.texts().includes('Custom Mode')) throw new CustomModeError(`custom modes: no Custom Mode row (${JSON.stringify(L.texts())})`);
      }
      L.walker().to([{ row: ['Custom Mode'] }, { row: [mode] }, { row: [item] }]);
    },
    // the item's screen: `key` until the text that goes with a choice is drawn (the choices are two rows or stand side
    // by side), then OK; the banks saved
    choose(key, re) {
      const from = saves.length, on = () => L.texts().some((x) => re.test(x.replace(/\s+/g, ' ')));
      for (let i = 0; i < 2 && !on(); i++) L.press(key);
      if (!on()) throw new CustomModeError(`custom modes: no choice ${re} (${JSON.stringify(L.texts())})`);
      L.press('ok');
      L.idle(1000);
      return saves.slice(from);
    },
    close() { pl.close_session(); },
  };
  L.idle(1000);
  return L;
}
const C = (n) => new RegExp(`^(C${n}|MY_MODE${n})$`), POS = (m) => new RegExp(`^${m}$`);

export async function customUnits() {
  const t = tester(), { ok } = t, { settingBanks } = await import('../src/fw/facts.mjs'), { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { mainBlock } = await import('../host/setnames.mjs');
  const thrown = (f) => { try { f(); } catch (e) { return e.message; } return null; };
  t.not_run = [];
  for (const [code, m] of Object.entries(MODELS)) {
    if (!fs.existsSync(path.join(J, '..', romPath(m)))) { t.not_run.push([`the banks' rule on ${code}`, `no ${romPath(m)}`]); continue; }
    const img = mainBlock(code), why = thrown(() => settingBanks(img));
    ok(why === null, `${code}: ${why}`);
    if (why !== null || !BODIES[code]) continue;
    const b = settingBanks(img), want = BODIES[code];
    ok(b.read === want.bankGet && b.ids === want.ids && b.banks === (code === 'E147' ? 11 : 9), `${code}: the bank read ${hx(b.read)} of ${b.banks} banks of ${b.ids} ids, want ${hx(want.bankGet)}, ${want.ids}`);
    if (code !== 'E143') continue;
    // controls: the read's kind changed (none), a second copy of it (two), no loop that fills them
    const o = b.read - 0x50000000, patched = (f) => { const c = Uint8Array.from(img); f(c); return thrown(() => settingBanks(c)); };
    const none = patched((c) => { c[o + 34] ^= 1; }), two = patched((c) => { c.set(img.subarray(o, o + 52), 0x100); }), loop = patched((c) => { c[BANK_LOOP - 0x50000000] ^= 1; });
    ok(/: 0 reads/.test(none ?? '') && /: 2 reads .*want one/.test(two ?? '') && /no loop fills/.test(loop ?? ''), `control: refused with no read, two, no loop: ${none} | ${two} | ${loop}`);
  }
  return t;
}

export async function customDial() {
  const t = tester(), { ok } = t, L = await customLab('dial'), M = L.MODEL, { hold, banksOf, my } = L.body;
  const blank = L.flags().map(() => CLEARED), kept = blank.map((f, i) => (banksOf(1).includes(i + 1) ? SAVED : f)), both = (v) => banksOf(1).map(() => v);
  // a step: the banks it saved, MODE_MY, the marker, the marker in bank 0 and C1's, the states
  const step = (what, saved, want) => {
    const have = [saved, L.get(MODE_MY), L.get(MARK), L.marks(), L.flags()];
    ok(same(have, want), `${M}: ${what}: saved ${have[0]}; MODE_MY ${have[1]}; 269 ${have[2]}; banks ${have[3]}; states ${have[4]}; want ${JSON.stringify(want)}`);
  };
  try {
    ok(L.set(MARK, 3) === 3 && L.get(hold[0]) === 0, `${M}: at P 269 = ${L.get(MARK)}, C1's Save Settings ${L.get(hold[0])}`);
    step('P -> C1', L.dial(C(1)), [[0], my(1), 1, [3, ...both(1)], blank]);
    // the control: Save Settings at Reset loses the change
    ok(L.set(MARK, 4) === 4, `${M}: at C1 269 = ${L.get(MARK)}`);
    step('C1 with 269 = 4 -> P, Save Settings at Reset', L.dial(POS('P')), [[], 0, 3, [3, ...both(1)], blank]);
    step('-> C1: the change was lost', L.dial(C(1)), [[0], my(1), 1, [3, ...both(1)], blank]);
    L.set(hold[0], HOLD);
    L.set(MARK, 4);
    step('C1 with 269 = 4 -> P, Save Settings at Hold', L.dial(POS('P')), [banksOf(1), 0, 3, [3, ...both(4)], kept]);
    step('-> C1: the change is kept', L.dial(C(1)), [[0], my(1), 4, [3, ...both(4)], kept]);
    step('C1 -> C2', L.dial(C(2)), [banksOf(1), my(2), 1, [3, ...both(4)], kept]);
    if (hold.length === 5) {                   // each mode's own setting: C1's at Hold, C5's at Reset
      L.dial(C(5));
      ok(L.get(MODE_MY) === my(5) && L.get(hold[4]) === 0, `${M}: at C5 MODE_MY ${L.get(MODE_MY)}, its Save Settings ${L.get(hold[4])}`);
      step('C5 -> P saves nothing', L.dial(POS('P')), [[], 0, 3, [3, ...both(4)], kept]);
    }
  } catch (e) {
    if (!(e instanceof LabError)) throw e;
    t.bad.push(`${M}: ${e.message.slice(0, 600)}`);
  } finally { L.close(); }
  return t;
}

export async function customTokens() {
  const t = tester(), { ok } = t, { MODEL: M } = await import('../src/fw/model.mjs'), { openSession } = await import('../host/session.mjs');
  const { hold, banksOf, ids } = BODIES[M], s = await openSession({ model: M, nvram: 'off', goOn: true, say: () => {} });
  try {
    const { mode_dial_positions: at } = s.player.session.status(), dial = (re) => `switch:mode_dial=${at.findIndex((p) => re.test(p.name))}`;
    const rec = (x) => s.step(x), run = (...xs) => { for (const x of xs) { const r = rec(x); ok(r.ok, `${M}: ${x}: ${r.error}`); } };
    const word = (x) => rec(x).setting ?? null, c1 = banksOf(1);
    run('wait:1000', `SET:${MARK}=3`, dial(C(1)), 'wait:1000', `SET:${MARK}=4`, `SET:${hold[0]}=1`, dial(POS('P')), 'wait:1000', `expect:setting:${MODE_MY}=0`, `expect:setting:${MARK}=3`);
    const have = [0, ...c1].map((b) => word(`setting:${MARK}:bank=${b}`)), other = word(`setting:MODE_ASPECT_RATIO:bank=${banksOf(2)[0]},row=1`);
    ok(same(have.map((x) => x?.value), [3, ...c1.map(() => 4)]) && have.every((x, i) => x?.id === MARK && x.name === 'MODE_ASPECT_RATIO' && x.bank === [0, ...c1][i] && x.row === 0 && !('value_name' in x)),
      `${M}: with the dial at P, 269 in the banks 0, ${c1}: ${JSON.stringify(have)}`);
    ok(other?.value === 1 && other.row === 1 && other.bank === banksOf(2)[0], `${M}: control: C2's bank by name, row 1: ${JSON.stringify(other)}`);
    ok(word(`setting:${MARK}`)?.value === 3, `${M}: setting:${MARK} still reads the camera's own`);
    const last = c1.length === 2 ? 8 : 10, end = rec(`setting:${MARK}:bank=${last}`), past = rec(`setting:${MARK}:bank=${last + 1}`), out = rec(`setting:${FLAG}:bank=1`);
    ok(end.ok && !past.ok && past.error.includes(`this body has the banks 0..${last}`), `${M}: bank ${last} is the last: ${past.error}`);
    ok(!out.ok && out.error.includes(`keep the ids 0..${ids - 1}`), `${M}: ${FLAG} is in no bank: ${out.error}`);
    const bad = [{ row: 1 }, { bank: -1 }, { bank: 1, row: 2 }, { bank: 1, read: false }].map((q) => s.input({ type: 'debug', op: 'setting', setting: MARK, ...q }).debug);
    ok(bad.every((r) => r?.ok === false && r.error.type === 'BadRequest'), `${M}: the op's refusals: ${JSON.stringify(bad)}`);
  } finally { s.close(); }
  return t;
}

// E143's: the rows' read (id, row), the ids of the aperture and the shutter speed (3, 4) and of their still copies
const ROW_GET = 0x503EE85C, APERTURE = 3, SHUTTER = 4, APERTURE_STILL = 1667, SHUTTER_STILL = 1669, BULB = 0xFFFF8000;
export async function customPositions() {
  const t = tester(), { ok } = t, L = await customLab('positions');
  try {
    const row1 = (id) => L.call(ROW_GET, { d0: id, d1: 1 }), at = () => [L.get(APERTURE) >>> 0, L.get(SHUTTER) >>> 0, row1(APERTURE_STILL), row1(SHUTTER_STILL)];
    const step = (what, want) => { const have = at(); ok(same(have, want), `E143: ${what}: aperture, shutter speed, row 1 of 1667 and 1669 ${have.map(hx)}, want ${want.map(hx)}`); };
    L.dial(POS('M'));
    step('at M', [0x500, 0x800, 0x500, 0x800]);
    L.turn('main', 3);
    L.turn('sub', 3);
    step('M, both dials by 3: the rows not yet written', [0x400, 0x900, 0x500, 0x800]);
    for (const [m, a, v] of [['S', 0x500, 0x900], ['A', 0x400, 0x800], ['B', 0x400, BULB], ['M', 0x400, 0x900], ['P', 0x500, 0x800]]) {
      L.dial(POS(m));
      step(`-> ${m}`, [a, v, 0x400, 0x900]);
    }
    ok(L.call(ROW_GET, { d0: APERTURE, d1: 1 }) === 0x500 && L.call(ROW_GET, { d0: SHUTTER, d1: 1 }) === 0x800, 'E143: the rows of 3 and 4 themselves keep the start\'s values');
  } catch (e) {
    if (!(e instanceof LabError)) throw e;
    t.bad.push(`E143: ${e.message.slice(0, 600)}`);
  } finally { L.close(); }
  return t;
}

const RECALLED = 568, MODE_P = 3, MODE_A = 4;       // MODE_CUSTOM_RESET, the mode last recalled; MODE_EXPOSE's P and A
export async function customMenu() {
  const t = tester(), { ok } = t, L = await customLab('menu'), { hold } = L.body;
  try {
    const now = () => [L.get(MODE_MY), L.get(MODE_EXPOSE), L.get(MARK)], states = (n) => [L.get(FLAG + n - 1), L.get(FLAG + n + 3)];
    const step = (what, saved, want, n, wantBanks, state) => {
      const have = [saved, now(), L.marks(n).slice(1), states(n)];
      ok(same(have, [want[0], want.slice(1), wantBanks, [state, state]]), `E143: ${what}: saved ${have[0]}; MODE_MY, MODE_EXPOSE, 269 ${have[1]}; C${n}'s banks ${have[2]}, states ${have[3]}; want ${JSON.stringify([want, wantBanks, state])}`);
    };
    L.dial(POS('A'));
    L.set(MARK, 4);
    L.menu('C3', 'Assign');
    step('C3 assigned at A', L.choose('up', /^Set current shooting mode and settings/), [[3, 7], 0, MODE_A, 4], 3, [4, 4], SAVED);
    L.press('s1');
    L.dial(POS('P'));
    L.set(MARK, 1);
    L.menu('C3', 'Recall');
    L.press('ok');                             // the screen opens on No, which has no text
    step('control: Recall C3 at P, No', [], [[], 0, MODE_P, 1], 3, [4, 4], SAVED);
    ok(L.get(RECALLED) === 0, `E143: control: MODE_CUSTOM_RESET after No ${L.get(RECALLED)}`);
    L.menu('C3', 'Recall');
    step('Recall C3 at P, Yes: P is kept', L.choose('up', /^Apply C3 settings\?/), [[], 0, MODE_P, 4], 3, [4, 4], SAVED);
    ok(L.get(RECALLED) === 3, `E143: MODE_CUSTOM_RESET ${L.get(RECALLED)}, want 3`);
    // a mode reset from another position: its banks only
    L.menu('C2', 'Assign');
    step('C2 assigned at P', L.choose('up', /^Set current shooting/), [[2, 6], 0, MODE_P, 4], 2, [4, 4], SAVED);
    L.menu('C2', 'Assign');
    step('control: C2 reset at P: the camera\'s own 269 stays', L.choose('down', /^Initializes the settings/), [[], 0, MODE_P, 4], 2, [1, 1], CLEARED);
    L.menu('C3', 'Save Settings');
    L.choose('left', /changed settings are automatically saved/);
    ok(same(hold.map((id) => L.get(id)), [0, 0, HOLD, 0]), `E143: C3's Save Settings at Hold: ${hold.map((id) => L.get(id))}`);
    L.press('s1');
    L.set(MARK, 1);
    L.dial(C(3));
    step('the dial to C3: the assigned A and 269', [], [[], 7, MODE_A, 4], 3, [4, 4], SAVED);
    L.set(MARK, 2);
    L.menu('C3', 'Assign');
    step('C3 reset at C3: the defaults at once', L.choose('down', /^Initializes the settings/), [[], 7, MODE_P, 1], 3, [1, 1], CLEARED);
  } catch (e) {
    if (!(e instanceof LabError)) throw e;
    t.bad.push(`E143: ${e.message.slice(0, 600)}`);
  } finally { L.close(); }
  return t;
}

export async function customPower() {
  const t = tester(), { ok } = t, out = path.join(J, 'out/test-custommode-power');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const [what, held, saved, mark, state] of [['Hold', HOLD, [1, 5], 4, SAVED], ['Reset (the control)', 0, [], 1, CLEARED]]) {
    let L = null;
    try {
      const file = path.join(out, `${held}.json`);
      L = await customLab('power', file);
      L.dial(C(1));
      L.set(L.body.hold[0], held);
      L.set(MARK, 4);
      const { saves } = L, from = saves.length;
      L.pl.power('off');
      ok(L.pl.session === null && same(saves.slice(from), saved), `E143: Save Settings at ${what}: the lever's off at C1 saves the banks ${saves.slice(from)}, want ${saved}`);
      L = await customLab('power', file);
      const have = [L.lab.store_log.nvram.loaded.slice(0, 2), L.marks().slice(1), L.get(FLAG), L.get(FLAG + 4), L.get(L.body.hold[0])];
      ok(same(have, [['M', 'E'], [mark, mark], state, state, held]), `E143: the session after it (Save Settings at ${what}): restored ${have[0]}, C1's banks ${have[1]}, states ${have.slice(2, 4)}, 1852 ${have[4]}; want ${mark}, ${state}`);
      L.dial(C(1));
      ok(L.get(MARK) === mark, `E143: the dial to C1 in it: 269 ${L.get(MARK)}, want ${mark}`);
    } catch (e) {
      if (!(e instanceof LabError)) throw e;
      t.bad.push(`E143, ${what}: ${e.message.slice(0, 600)}`);
    } finally { if (L?.pl.session) L.close(); }
  }
  return t;
}

// the parts of one body: E143 has them all
export const partsOf = (model) => [['dial', customDial], ['tokens', customTokens], ...(model === 'E143' ? [['units', customUnits], ['positions', customPositions], ['menu', customMenu], ['power', customPower]] : [])];

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all', model = process.env.OM_EMU_MODEL || 'E143';
  partNamed(which, ['all', ...partsOf(model).map(([name]) => name)]);
  let failed = 0;
  for (const [name, fn] of partsOf(model)) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the custom modes, ${model} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.not_run?.forEach(([what, why]) => notRun(what, why));
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
