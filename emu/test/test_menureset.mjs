// The menu's Reset item (docs/hle-gaps/4.7.md 4.7.46): the setup menu's page 6 "Reset/Initialize Settings" and its two
// forms, "Reset Shooting Settings" (basic) and "Initialize All Settings" (full), on E143 (the addresses are E143's; the
// other bodies' menus are not traced, so both suites check nothing there):
//   menuResetUnits    (no session) the firmware's facts the session rests on: the menu's reset 0x50b7ba84 calls the
//                     basic form's entry 0x503c4ff1 or the full form's 0x503c5022, which call 0x503d455e and 0x503d458a;
//                     those reset the 741-id list (0x503d9bd1) and the 2109-id list (0x503d9be2) into the store's
//                     current and changed arrays and rows (0x503d9df2), and neither calls the store's reset 0x503d9cdd
//                     (4.7.35) or its reset-all; the lists hold MODE_SHADING 61 and MODE_ASPECT_RATIO 269 both,
//                     MODE_RECVIEW 19, MODE_LV_STATE 452, MODE_SELF_SHOT_ONOFF 823 and MODE_SHARP 7 only the full one,
//                     MODE_SELF_SHOT 678 neither; the defaults; the region filter 0x503da94c reads the same two lists;
//                     the setting rules of 452 (while MODE_MOVIE 44 is 1) and 823 (while setting 3008 is 2)
//   menuResetSession  one play session on the TFT: values written through the firmware's setting write 0x503c49b4 (the
//                     menu's own, X: Shading Comp.'s change from the menu goes there), then the menu walked by what
//                     the firmware draws (src/lab/menuwalk.mjs) to each form: 'No' first (the control: nothing
//                     changes, no reset entry runs), then the basic form's 'Yes' (61, 269 and 7 back to their defaults,
//                     19, 452 and 823 kept), the values written again, then the full form's 'Yes' (all six back to
//                     their defaults); each form's entry and list reset run once, the other form's and the store's reset
//                     0x503d9cdd not at all; MODE_SELF_SHOT 0 throughout
//   node emu/test/test_menureset.mjs [units|session]
import { LabError } from '../src/lab/errors.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const hx = (v) => `0x${(v >>> 0).toString(16)}`;

// E143's addresses (D): the menu's reset (d0 0: basic, else full), its two calls, the forms' entries and their calls
const MENU_RESET = 0x50B7BA84, BASIC_CALL = 0x50B7BB76, FULL_CALL = 0x50B7BC04;
const BASIC_API = 0x503C4FF1, FULL_API = 0x503C5022, BASIC_API_CALL = 0x503C5015, FULL_API_CALL = 0x503C5046;
const BASIC = 0x503D455E, FULL = 0x503D458A, BASIC_LIST_CALL = 0x503D4577, FULL_LIST_CALL = 0x503D45D4;
const LIST_741 = 0x503D9BD1, LIST_2109 = 0x503D9BE2, LIST_TO_LAYERS = 0x503D9DF2;
const STORE_RESET = 0x503D9CDD, RESET_ALL = 0x503D9BF3, REGION_FILTER = 0x503DA94C;
const L741 = [0x605FCA3A, 741], L2109 = [0x605FB9C0, 2109], DEFAULTS = 0x605F9200;
const SET_API = 0x503C49B4;
// the settings checked: id, the value written, the default, in the 741-id list, in the 2109-id list
const IDS = { MODE_SHARP: 7, MODE_RECVIEW: 19, MODE_SHADING: 61, MODE_ASPECT_RATIO: 269, MODE_LV_STATE: 452, MODE_SELF_SHOT_ONOFF: 823 };
const WRITTEN = { 7: 1, 19: 30, 61: 1, 269: 3, 452: 1, 823: 0 };
const DEFAULT = { 7: 0, 19: 0, 61: 0, 269: 1, 452: 0, 678: 0, 823: 1 };
const IN741 = [61, 269], IN2109 = [7, 19, 61, 269, 452, 823], IN_NEITHER = [678];
const SELF_SHOT = 678;

export async function menuResetUnits() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { callAt } = await import('../src/fw/facts.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const rom = loadImage(), v = imageView(rom, IMAGE_BASE, MODEL), names = settingNames(MODEL);
  // code by its disassembly address (the block's offset + 0x50000000), data by its run-time address (imageView)
  const to = (at) => { const c = callAt(rom, at - 0x50000000); return c ? 0x50000000 + c.to : null; };
  const c16 = (at) => rom[at - 0x50000000] | rom[at - 0x50000000 + 1] << 8, c32 = (at) => (c16(at) | c16(at + 2) << 16) >>> 0;
  ok(Object.entries(IDS).every(([n, id]) => names.id(n) === id) && names.id('MODE_SELF_SHOT') === SELF_SHOT,
    `E143: the names' ids: ${Object.keys(IDS).map((n) => `${n} ${names.id(n)}`).join(', ')}, MODE_SELF_SHOT ${names.id('MODE_SELF_SHOT')}`);
  // the chain from the menu's reset to the list resets
  const calls = [[BASIC_CALL, BASIC_API], [FULL_CALL, FULL_API], [BASIC_API_CALL, BASIC], [FULL_API_CALL, FULL], [BASIC_LIST_CALL, LIST_741], [FULL_LIST_CALL, LIST_2109]];
  ok(calls.every(([at, want]) => to(at) === want), `E143: the calls ${calls.map(([at, want]) => `${hx(at)} -> ${hx(to(at) ?? 0)} (want ${hx(want)})`).join(', ')}`);
  // the two list resets: `mov list,a0; mov n,d0; call 0x503d9df2` (fc dc imm32, 2c imm16, cd d16)
  const listOf = (at) => (rom[at - 0x50000000] === 0xfc && rom[at - 0x50000000 + 1] === 0xdc && rom[at - 0x50000000 + 6] === 0x2c
    ? [c32(at + 2), c16(at + 7), to(at + 9)] : null);
  ok(JSON.stringify(listOf(LIST_741)) === JSON.stringify([...L741, LIST_TO_LAYERS]) && JSON.stringify(listOf(LIST_2109)) === JSON.stringify([...L2109, LIST_TO_LAYERS]),
    `E143: the list resets ${hx(LIST_741)} ${JSON.stringify(listOf(LIST_741))} and ${hx(LIST_2109)} ${JSON.stringify(listOf(LIST_2109))}`);
  // neither form's body calls the store's reset or its reset-all (a scan of their calls up to their ret)
  const callsIn = (from, upto) => { const out = []; for (let a = from; a < upto; a++) { const c = to(a); if (c !== null && [0xdd, 0xcd].includes(rom[a - 0x50000000])) out.push(c); } return out; };
  const inForms = callsIn(BASIC, 0x503D45F1);
  ok(!inForms.includes(STORE_RESET) && !inForms.includes(RESET_ALL) && inForms.includes(LIST_741) && inForms.includes(LIST_2109),
    `E143: the forms' bodies ${hx(BASIC)}..0x503d45f1 call ${hx(LIST_741)} and ${hx(LIST_2109)}, not the store's reset ${hx(STORE_RESET)} or reset-all ${hx(RESET_ALL)}`);
  // the lists' members and the defaults
  const list = ([a, n]) => new Set(Array.from({ length: n }, (_, i) => v.u16(a + 2 * i)));
  const s741 = list(L741), s2109 = list(L2109), ids = [...Object.values(IDS), SELF_SHOT];
  const got = ids.map((id) => `${id}:${s741.has(id) ? 'b' : ''}${s2109.has(id) ? 'f' : ''}`).join(' ');
  const want = ids.map((id) => `${id}:${IN741.includes(id) ? 'b' : ''}${IN2109.includes(id) ? 'f' : ''}`).join(' ');
  ok(got === want && [...s741].every((id) => s2109.has(id)) && IN_NEITHER.every((id) => !s2109.has(id)),
    `E143: in the 741-id (b) and 2109-id (f) lists: ${got} (want ${want}); the 741 inside the 2109: ${[...s741].every((id) => s2109.has(id))}`);
  ok(ids.every((id) => v.u32(DEFAULTS + 4 * id) === DEFAULT[id]), `E143: the defaults ${ids.map((id) => `${id}=${v.u32(DEFAULTS + 4 * id)}`).join(' ')}`);
  // the region filter 0x503da94c(id, form): form 0 reads the 2109-id list, form 1 the 741-id one
  const filt = [c32(REGION_FILTER + 0x10), c16(REGION_FILTER + 0x23), c32(REGION_FILTER + 0x31), c16(REGION_FILTER + 0x46)];
  ok(JSON.stringify(filt) === JSON.stringify([L2109[0], L2109[1], L741[0], L741[1]]), `E143: the region filter's lists ${filt.map(hx).join(', ')}`);
  // the setting rules {u16 id, u16, u32 records, u32 n}, records {u32 condition, u32 n, u32 map, u16 pairs, u16},
  // condition {u16 id, u16 value}, map {u16 from, u16 to}: 452 while 44 = 1 takes 0 and 1 to 1, 823 while 3008 = 2 to 0
  const rule = (a) => {
    const r = v.u32(a + 4), c = v.u32(r), m = v.u32(r + 8);
    return [v.u16(a), v.u32(a + 8), v.u32(r + 4), v.u16(c), v.u16(c + 2), ...Array.from({ length: v.u16(r + 12) }, (_, i) => `${v.u16(m + 4 * i)}>${v.u16(m + 4 * i + 2)}`)].join(' ');
  };
  ok(rule(0x605E1C84) === '452 1 1 44 1 0>1 1>1' && rule(0x605E201C) === '823 1 1 3008 2 0>0 1>0',
    `E143: the rules of 452 (${rule(0x605E1C84)}) and 823 (${rule(0x605E201C)})`);
  ok(names.id('MODE_MOVIE') === 44, `E143: setting 44 is ${names.name(44)}`);
  return t;
}

class MenuResetError extends LabError {}

// One session, three walks to the reset's confirm (No; the basic Yes; the full Yes), the entries observed from the boot
export async function menuResetSession() {
  const t = tester(), { ok } = t;
  const { MODEL, A } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') return t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MenuLab } = await import('../src/lab/menu.mjs');
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const watch = { [BASIC_API]: 'basic', [FULL_API]: 'full', [LIST_741]: 'list741', [LIST_2109]: 'list2109', [STORE_RESET]: 'store reset', [MENU_RESET]: 'menu reset' };
  const seen = [], own = MenuLab.prototype.boot_stage;
  MenuLab.prototype.boot_stage = function () {
    for (const [a, name] of Object.entries(watch)) this.observe(+a, (lab, r) => seen.push(name === 'menu reset' ? `${name} ${r.d0}` : name), `test menu reset ${name}`);
    return own.call(this);
  };
  let pl;
  try {
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft' }, env);
    pl.open_session();
  } finally { MenuLab.prototype.boot_stage = own; }
  const ids = [...Object.values(IDS), SELF_SHOT];
  try {
    const s = pl.session, lab = s.lab, cam = s.camapp;
    // the 0.6 s after a key in 50 ms idle slices, as test_eraseall.mjs's walk runs them
    const idle = (ns) => { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k) => { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); idle(600e6); };
    const texts = () => screenTexts(lab.draw_log, s.frame('boundary')).map((x) => x.text);
    const values = () => Object.fromEntries(ids.map((id) => [id, lab.get(id)]));
    const show = (o) => ids.map((id) => `${id}=${o[id]}`).join(' ');
    const write = () => { for (const [id, value] of Object.entries(WRITTEN)) lab.call(A(SET_API), { d0: +id, d1: value }, null, null, 20000); return values(); };
    // MENU; the sub dial to the setup menu's tab (its page 1 holds Card Formatting), RIGHT to its page 6; the walker to
    // the item, the form and the confirm's answer
    const walk = (form, answer) => {
      if (!texts().includes('Reset/Initialize Settings')) {
        press('menu');
        for (let i = 0; i < 14 && !texts().includes('Card Formatting'); i++) { s.dial_input('sub', 1); cam.pump(); idle(600e6); }
        for (let i = 0; i < 5 && !texts().includes('Reset/Initialize Settings'); i++) press('right');
        if (!texts().includes('Reset/Initialize Settings')) throw new MenuResetError(`menu reset: no 'Reset/Initialize Settings' page (${JSON.stringify(texts())})`);
      }
      const w = new MenuWalk({ press, frame: () => s.frame('boundary'), draws: () => lab.draw_log, steps: () => s.osd_steps() });
      const n = seen.length;
      w.to([{ row: ['Reset/Initialize Settings'] }, { row: [form] }, { row: [answer] }]);
      idle(2000e6);
      return { log: w.log, seen: seen.slice(n), after: values(), screen: texts() };
    };
    idle(1000e6);
    const written = write();
    ok(ids.every((id) => written[id] === (WRITTEN[id] ?? DEFAULT[id])), `E143: written through ${hx(SET_API)}, the getter reads ${show(written)}`);
    // control: the basic form's No
    const no = walk('Reset Shooting Settings', 'No');
    ok(!no.seen.length && ids.every((id) => no.after[id] === written[id]),
      `E143: control: Reset Shooting Settings, No: entries ${JSON.stringify(no.seen)}, ${show(no.after)} (the walk ${no.log.join('; ')})`);
    // the basic form: the 741-id list's settings back to their defaults, the others kept
    const basic = walk('Reset Shooting Settings', 'Yes');
    const wantBasic = Object.fromEntries(ids.map((id) => [id, IN741.includes(id) || id === IDS.MODE_SHARP ? DEFAULT[id] : written[id]]));
    ok(JSON.stringify(basic.seen) === JSON.stringify(['menu reset 0', 'basic', 'list741']),
      `E143: Reset Shooting Settings, Yes: entries ${JSON.stringify(basic.seen)} (the walk ${basic.log.join('; ')})`);
    ok(ids.every((id) => basic.after[id] === wantBasic[id]), `E143: after the basic form ${show(basic.after)} (want ${show(wantBasic)})`);
    // the full form: every setting checked back to its default
    const again = write();
    const full = walk('Initialize All Settings', 'Yes');
    ok(ids.every((id) => again[id] === written[id]) && full.seen.length === 3 && full.seen[0].startsWith('menu reset ') && full.seen[0] !== 'menu reset 0'
      && JSON.stringify(full.seen.slice(1)) === JSON.stringify(['full', 'list2109']),
      `E143: Initialize All Settings, Yes: written again ${show(again)}; entries ${JSON.stringify(full.seen)} (the walk ${full.log.join('; ')})`);
    ok(ids.every((id) => full.after[id] === DEFAULT[id]), `E143: after the full form ${show(full.after)} (want ${show(DEFAULT)})`);
    ok(full.screen.includes('Reset/Initialize Settings'), `E143: the menu's page after the full form: ${JSON.stringify(full.screen.slice(0, 4))}`);
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    t.bad.push(`E143: ${e.message.slice(0, 600)}`);
  } finally { pl.close_session(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  let failed = 0;
  for (const [name, fn] of [['units', menuResetUnits], ['session', menuResetSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the menu's reset, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
