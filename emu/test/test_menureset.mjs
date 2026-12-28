// The menu's Reset item (docs/hle-gaps/4.7.md 4.7.46 and 4.7.54): the setup menu's page 6 "Reset/Initialize Settings"
// and its two forms, "Reset Shooting Settings" (basic) and "Initialize All Settings" (full), on E143, E146 and E147
// (OM_EMU_MODEL; the addresses in the text are E143's, BODIES holds each body's):
//   menuResetUnits    (no session) the firmware's facts the session rests on: from the store's reset (facts.mjs
//                     storeReset) the reset-all and the two list resets before it, whose only callers are the forms'
//                     bodies 0x503d455e and 0x503d458a, each called only by its entry 0x503c4ff1 or 0x503c5022, which
//                     the menu's reset 0x50b7ba84 calls (a debug command calls them too); neither form's body calls the
//                     store's reset (4.7.35) or its reset-all; the lists hold MODE_SHADING and MODE_ASPECT_RATIO both,
//                     MODE_RECVIEW, MODE_LV_STATE, MODE_SELF_SHOT_ONOFF and MODE_SHARP only the full one,
//                     MODE_SELF_SHOT neither; the defaults; the region filter 0x503da94c reads the same two lists; the
//                     full form's C1..C4 steps (E147: C1..C5, still and movie, beside two empty functions); on E143
//                     the setting rules of 452 (while MODE_MOVIE 44 is 1) and 823 (while setting 3008 is 2)
//   menuResetSession  one play session on the TFT over a fresh S-NVRAM file: values written through the firmware's
//                     setting write 0x503c49b4 (the menu's own, X: Shading Comp.'s change from the menu goes there), C1
//                     saved by the menu's Assign's own calls, MODE_RECVIEW 30 put into every other bank; then the menu
//                     walked by what the firmware draws (src/lab/menuwalk.mjs) to each form: 'No' first (the control:
//                     nothing changes, no reset entry runs), then the basic form's 'Yes' (61, 269 and 7 back to their
//                     defaults, 19, 452 and 823 and the banks kept), the values written again, then the full form's
//                     'Yes' (all six back, every custom bank and its flag back, bank 0 kept, the user pose table the
//                     factory's); each form's entry and list reset run once, the other form's and the store's reset not
//                     at all; MODE_SELF_SHOT 0 throughout. No form saves the store; a later menu close does, and a
//                     second session on the file holds the defaults, with bank 0's 30 as the control that it was read
//   menuResetCustom   the full form with the mode dial at C1 (MODE_MY not 0): bank 0 goes back to the defaults too
//   node emu/test/test_menureset.mjs [units|session|custom]    (OM_EMU_MODEL=E146 or E147 for those bodies)
import fs from 'node:fs';
import path from 'node:path';
import { LabError } from '../src/lab/errors.mjs';
import { partNamed } from './testrun.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const hx = (v) => `0x${(v >>> 0).toString(16)}`;

// Each body's addresses (D, its disassembly): menuReset the menu's reset (d0 0: basic, else full), filter the region
// filter, bankGet the banks' read (d0 id, d1 bank, a0 row), ids the size of a bank's row, banks their number, save the
// functions that keep the working copy as a custom mode (d0 the dial's position), clear the full form's steps
// [position, function, the bank it clears; null: an empty function]
const POS4 = [53, 54, 55, 56], POS5 = [...POS4, 63];
const BODIES = {
  E143: { menuReset: 0x50B7BA84, filter: 0x503DA94C, bankGet: 0x503EE82B, ids: 2129, banks: 9, save: [0x503C4F72, 0x503C4E5E],
    clear: [...POS4.map((p, i) => [p, 0x503C4FC2, 1 + i]), ...POS4.map((p, i) => [p, 0x503C4EB0, 5 + i])] },
  E146: { menuReset: 0x50B888D2, filter: 0x503D6A1D, bankGet: 0x503EAA58, ids: 2150, banks: 9, save: [0x503C57A5, 0x503C5691],
    clear: [...POS4.map((p, i) => [p, 0x503C57F5, 1 + i]), ...POS4.map((p, i) => [p, 0x503C56E3, 5 + i])] },
  E147: { menuReset: 0x50B93E23, filter: 0x503E440E, bankGet: 0x503F8791, ids: 2256, banks: 11, save: [0x503CF78A],
    clear: [...POS5.map((p, i) => [p, 0x503CF7BA, 1 + i]), ...POS5.map((p) => [p, 0x503CF6EF, null]),
      ...POS5.map((p, i) => [p, 0x503CFD60, 6 + i]), ...POS5.map((p) => [p, 0x503CFCCC, null])] },
};
const SET_API = 0x503C49B4, ELEMENT_GET = 0x500417DA, ELEMENT_SET = 0x5004188B, DB_INIT = 0x503C5473;   // E143's, through A()
const BANKS_KIND = 0x85D4, FACTORY_POSE_Y = 0x4E8A, USER_POSE_Y = 0x4ECA;   // data objects (docs/om1-settings-spec.md 2.1, 2.2)
const RULE_452 = 0x605E1C84, RULE_823 = 0x605E201C;                         // E143's setting rules
// the settings checked: name, the value written, the default, in the basic form's list, in the full form's
const SETTINGS = [['MODE_SHARP', 1, 0, false, true], ['MODE_RECVIEW', 30, 0, false, true], ['MODE_SHADING', 1, 0, true, true],
  ['MODE_ASPECT_RATIO', 3, 1, true, true], ['MODE_LV_STATE', 1, 0, false, true], ['MODE_SELF_SHOT_ONOFF', 0, 1, false, true],
  ['MODE_SELF_SHOT', null, 0, false, false]];
const settingsOf = (names) => SETTINGS.map(([name, written, dflt, basic, full]) => ({ name, id: names.id(name), written: written ?? dflt, dflt, basic, full }));
const FLAG = 3000, SAVED = 1, CLEARED = 2;     // the settings 3000 + bank - 1: 1 after a save, 2 after a clear

// The two forms' chain, read from the store's reset: {reset, resetAll, lists: {basic, full}: {entry, table, n, layers},
// forms: {basic, full}: {body, api}}. The store's reset's first call to a function preceded by the two list resets
// (17 bytes each: `mov list,a0; mov n,d0; call; ret`) is the reset-all; a form's body starts 0x19 (basic) or 0x4a
// (full) bytes before its list reset's only call, its entry 0x24 before the body's only call
export function resetChain(rom, dbInit, { storeReset, callAt }) {
  const B = 0x50000000, to = (at) => { const c = callAt(rom, at - B); return c && c.len !== 4 && c.len !== 6 ? B + c.to : null; };
  const u16 = (at) => rom[at - B] | rom[at - B + 1] << 8, u32 = (at) => (u16(at) | u16(at + 2) << 16) >>> 0;
  const list = (at) => (rom[at - B] === 0xfc && rom[at - B + 1] === 0xdc && rom[at - B + 6] === 0x2c && to(at + 9) !== null
    ? { entry: at, table: u32(at + 2), n: u16(at + 7), layers: to(at + 9) } : null);
  const reset = storeReset(rom, dbInit);
  let resetAll = null;
  for (let a = reset; a < reset + 0x20 && resetAll === null; a++) { const t = to(a); if (t !== null && list(t - 0x22) && list(t - 0x11)) resetAll = t; }
  if (resetAll === null) throw new MenuResetError(`menu reset: no reset-all behind the two list resets in the store's reset ${hx(reset)}`);
  const lists = { basic: list(resetAll - 0x22), full: list(resetAll - 0x11) };
  const callers = (want) => { const out = []; for (let o = 0; o + 7 <= rom.length; o++) if ((rom[o] === 0xdd || rom[o] === 0xcd) && to(B + o) === want) out.push(B + o); return out; };
  const one = (want, what) => { const c = callers(want); if (c.length !== 1) throw new MenuResetError(`menu reset: ${what} ${hx(want)} has ${c.length} callers, want one`); return c[0]; };
  const form = (l, lead, what) => { const body = one(l.entry, `the ${what} list reset`) - lead; return { body, api: one(body, `the ${what} form's body`) - 0x24 }; };
  const forms = { basic: form(lists.basic, 0x19, 'basic'), full: form(lists.full, 0x4a, 'full') };
  return { reset, resetAll, lists, forms, callers, to, u16, u32 };
}

export async function menuResetUnits() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE, A } = await import('../src/fw/model.mjs');
  const body = BODIES[MODEL];
  if (!body) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const facts = await import('../src/fw/facts.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  // code by its disassembly address (the block's offset + 0x50000000), data by its run-time address (imageView)
  const rom = loadImage(), v = imageView(rom, IMAGE_BASE, MODEL), names = settingNames(MODEL), S = settingsOf(names);
  ok(S.map((s) => s.id).join() === (MODEL === 'E147' ? '7,19,61,269,452,824,678' : '7,19,61,269,452,823,678'), `${MODEL}: the names' ids: ${S.map((s) => `${s.name} ${s.id}`).join(', ')}`);
  let c;
  try { c = resetChain(rom, A(DB_INIT), facts); } catch (e) { if (!(e instanceof MenuResetError)) throw e; ok(false, `${MODEL}: ${e.message}`); return t; }
  const { lists, forms } = c, END = body.menuReset + 0x230;
  // the chain from the menu's reset: each form's entry called once in it, the basic one first
  const inMenu = { basic: c.callers(forms.basic.api).filter((a) => a > body.menuReset && a < END), full: c.callers(forms.full.api).filter((a) => a > body.menuReset && a < END) };
  ok(inMenu.basic.length === 1 && inMenu.full.length === 1 && inMenu.basic[0] < inMenu.full[0] && c.callers(body.menuReset).length === 1,
    `${MODEL}: the menu's reset ${hx(body.menuReset)} calls the entries ${hx(forms.basic.api)} at ${inMenu.basic.map(hx)} and ${hx(forms.full.api)} at ${inMenu.full.map(hx)}`);
  if (MODEL === 'E143') {
    ok(c.reset === 0x503D9CDD && c.resetAll === 0x503D9BF3 && forms.basic.body === 0x503D455E && forms.full.body === 0x503D458A && forms.basic.api === 0x503C4FF1 && forms.full.api === 0x503C5022
      && lists.basic.entry === 0x503D9BD1 && lists.full.entry === 0x503D9BE2 && lists.basic.table === 0x605FCA3A && lists.full.table === 0x605FB9C0,
    `E143: the chain read from the image: ${JSON.stringify({ reset: c.reset, resetAll: c.resetAll, lists, forms })}`);
  }
  const sizes = { E143: '741,2109', E146: '750,2130', E147: '672,2401' }[MODEL];
  ok(`${lists.basic.n},${lists.full.n}` === sizes && lists.basic.layers === lists.full.layers, `${MODEL}: the lists hold ${lists.basic.n} and ${lists.full.n} ids (want ${sizes}), through ${hx(lists.basic.layers)} and ${hx(lists.full.layers)}`);
  // neither form's body calls the store's reset or its reset-all (a scan of their calls up to the full one's ret)
  const inForms = [];
  for (let a = forms.basic.body; a < forms.full.body + 0x67; a++) { const d = c.to(a); if (d !== null) inForms.push(d); }
  ok(!inForms.includes(c.reset) && !inForms.includes(c.resetAll) && inForms.includes(lists.basic.entry) && inForms.includes(lists.full.entry),
    `${MODEL}: the forms' bodies from ${hx(forms.basic.body)} call the list resets, not the store's reset ${hx(c.reset)} or reset-all ${hx(c.resetAll)}`);
  // the lists' members and the defaults: the default read is the layers function's first call, its table the first `mov imm32,a0`
  const setOf = ({ table, n }) => new Set(Array.from({ length: n }, (_, i) => v.u16(table + 2 * i)));
  const basic = setOf(lists.basic), full = setOf(lists.full);
  ok(S.every((s) => basic.has(s.id) === s.basic && full.has(s.id) === s.full) && [...basic].every((id) => full.has(id)),
    `${MODEL}: in the basic (b) and full (f) lists: ${S.map((s) => `${s.id}:${basic.has(s.id) ? 'b' : ''}${full.has(s.id) ? 'f' : ''}`).join(' ')}; the basic inside the full: ${[...basic].every((id) => full.has(id))}`);
  let dflt = null, table = null;
  for (let a = lists.basic.layers; a < lists.basic.layers + 0x20 && dflt === null; a++) dflt = c.to(a);
  for (let o = (dflt ?? 0) - 0x50000000; dflt !== null && table === null && o < dflt - 0x50000000 + 0x20; o++) if (rom[o] === 0xfc && rom[o + 1] === 0xdc) table = c.u32(0x50000000 + o + 2);
  ok(table !== null && S.every((s) => v.u32(table + 4 * s.id) === s.dflt), `${MODEL}: the defaults at ${hx(table ?? 0)}: ${S.map((s) => `${s.id}=${table === null ? '?' : v.u32(table + 4 * s.id)}`).join(' ')}`);
  // the region filter 0x503da94c(id, form): form 0 reads the full form's list, form 1 the basic one's
  const F = body.filter, filt = [c.u32(F + 0x10), c.u16(F + 0x23), c.u32(F + 0x31), c.u16(F + 0x46)];
  ok(JSON.stringify(filt) === JSON.stringify([lists.full.table, lists.full.n, lists.basic.table, lists.basic.n]), `${MODEL}: the region filter's lists ${filt.map(hx).join(', ')}`);
  // the full form's custom-mode steps, between the two entries' calls: `mov position,d0; mov 1,d1; call` (80 pp 85 01);
  // the steps that clear nothing are `clr d0; retf` (00 de)
  const steps = [];
  for (let a = inMenu.basic[0] ?? END; a < (inMenu.full[0] ?? 0); a++) if (rom[a - 0x50000000] === 0x80 && c.u16(a + 2) === 0x0185 && c.to(a + 4) !== null) steps.push([rom[a - 0x50000000 + 1], c.to(a + 4)]);
  ok(JSON.stringify(steps) === JSON.stringify(body.clear.map(([p, f]) => [p, f])), `${MODEL}: the full form's custom-mode steps ${steps.map(([p, f]) => `${p}:${hx(f)}`).join(' ')}`);
  ok(body.clear.every(([, f, bank]) => (rom[f - 0x50000000] === 0x00 && rom[f - 0x50000000 + 1] === 0xde) === (bank === null)), `${MODEL}: the empty steps ${[...new Set(body.clear.filter((x) => x[2] === null).map((x) => hx(x[1])))].join(', ') || 'none'} are 'clr d0; retf'`);
  if (MODEL !== 'E143') return t;
  // the setting rules {u16 id, u16, u32 records, u32 n}, records {u32 condition, u32 n, u32 map, u16 pairs, u16},
  // condition {u16 id, u16 value}, map {u16 from, u16 to}: 452 while 44 = 1 takes 0 and 1 to 1, 823 while 3008 = 2 to 0
  const rule = (a) => {
    const r = v.u32(a + 4), k = v.u32(r), m = v.u32(r + 8);
    return [v.u16(a), v.u32(a + 8), v.u32(r + 4), v.u16(k), v.u16(k + 2), ...Array.from({ length: v.u16(r + 12) }, (_, i) => `${v.u16(m + 4 * i)}>${v.u16(m + 4 * i + 2)}`)].join(' ');
  };
  ok(rule(RULE_452) === '452 1 1 44 1 0>1 1>1' && rule(RULE_823) === '823 1 1 3008 2 0>0 1>0', `E143: the rules of 452 (${rule(RULE_452)}) and 823 (${rule(RULE_823)})`);
  ok(names.id('MODE_MOVIE') === 44, `E143: setting 44 is ${names.name(44)}`);
  return t;
}

class MenuResetError extends LabError {}

// Play sessions on one S-NVRAM file, the reset's entries observed from the boot: open(), and on the open session the
// keys, the walk to a form's answer, the settings and the banks
async function resetLab(tag) {
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const facts = await import('../src/fw/facts.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { fileNvram } = await import('../host/nvram.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MenuLab } = await import('../src/lab/menu.mjs');
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  const out = path.join(J, `out/test-menureset-${tag}-${MODEL}`), body = BODIES[MODEL];
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, nvram: fileNvram(path.join(out, 'nvram.json')) };
  const S = settingsOf(settingNames(MODEL)), c = resetChain(env.rom, A(DB_INIT), facts);
  const watch = [[body.menuReset, 'menu reset'], [c.forms.basic.api, 'basic'], [c.forms.full.api, 'full'], [c.lists.basic.entry, 'basic list'], [c.lists.full.entry, 'full list'], [c.reset, 'store reset']];
  const seen = [], cleared = [], own = MenuLab.prototype.boot_stage;
  let pl = null, s, lab, cam;
  const L = {
    S, MODEL, body, seen, cleared,
    open() {
      MenuLab.prototype.boot_stage = function () {
        for (const [a, name] of watch) this.observe(a, (l, r) => seen.push(name === 'menu reset' ? `${name} ${r.d0 === 0 ? 'basic' : 'full'}` : name), `test menu reset ${name}`);
        for (const f of new Set(body.clear.map((x) => x[1]))) this.observe(f, (l, r) => cleared.push([r.d0, f, r.d1 & 0xFF]), `test menu reset clear ${hx(f)}`);
        return own.call(this);
      };
      try {
        pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft' }, env);
        pl.open_session();
      } finally { MenuLab.prototype.boot_stage = own; }
      s = pl.session; lab = s.lab; cam = s.camapp;
      L.idle(1000e6);
    },
    close() { pl?.close_session(); pl = null; },
    // the 0.6 s after a key in 50 ms idle slices, as test_eraseall.mjs's walk runs them
    idle(ns) { const to = lab.lab_time() + ns; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); },
    press(k) { s.key(k, 'down'); cam.pump(); s.idle_slice(lab.lab_time() + 150e6); s.key(k, 'up'); cam.pump(); L.idle(600e6); },
    dial(re) { const k = s.status().mode_dial_positions.findIndex((p) => re.test(p.name)); s.switch_input('mode_dial', k); cam.pump(); L.idle(2000e6); },
    texts: () => screenTexts(lab.draw_log, s.frame('boundary')).map((x) => x.text),
    call: (a, regs, cycles = 20000000) => lab.call(a, regs, null, null, cycles).d0 >>> 0,
    get: (id) => lab.get(id),
    values: () => S.map((x) => lab.get(x.id)),
    write() { for (const x of S) if (x.name !== 'MODE_SELF_SHOT') L.call(A(SET_API), { d0: x.id, d1: x.written }); return L.values(); },
    element: (kind, k) => L.call(A(ELEMENT_GET), { d0: kind, d1: k, a0: 0 }),
    setElement: (kind, k, value) => L.call(A(ELEMENT_SET), { d0: kind, d1: k, a0: 0, a1: value }),
    bank: (n) => S.map((x) => L.call(body.bankGet, { d0: x.id, d1: n, a0: 0 })),
    recviews: () => Array.from({ length: body.banks }, (_, n) => L.call(body.bankGet, { d0: 19, d1: n, a0: 0 })),
    setRecview: (n, value) => L.setElement(BANKS_KIND, n * 2 * body.ids + 19, value),
    flags: () => Array.from({ length: body.banks - 1 }, (_, i) => lab.get(FLAG + i)),
    loaded: () => lab.store_log.nvram.loaded.join(),
    saves: () => lab.store_log.nvram.saves.filter((x) => x.store === 'M').length,
    // MENU; the sub dial to the setup menu's tab (its page 1 holds Card Formatting), RIGHT to its page 6; the walker to
    // the item, the form and the confirm's answer
    walk(form, answer) {
      if (!L.texts().includes('Reset/Initialize Settings')) {
        L.press('menu');
        for (let i = 0; i < 14 && !L.texts().includes('Card Formatting'); i++) { s.dial_input('sub', 1); cam.pump(); L.idle(600e6); }
        for (let i = 0; i < 5 && !L.texts().includes('Reset/Initialize Settings'); i++) L.press('right');
        if (!L.texts().includes('Reset/Initialize Settings')) throw new MenuResetError(`menu reset: no 'Reset/Initialize Settings' page (${JSON.stringify(L.texts())})`);
      }
      const w = new MenuWalk({ press: L.press, frame: () => s.frame('boundary'), draws: () => lab.draw_log, steps: () => s.osd_steps() });
      const n = seen.length, m = cleared.length;
      w.to([{ row: ['Reset/Initialize Settings'] }, { row: [form] }, { row: [answer] }]);
      L.idle(2000e6);
      return { log: w.log.join('; '), seen: seen.slice(n), cleared: cleared.slice(m), after: L.values(), screen: L.texts() };
    },
    // MENU presses until the store's M is saved: the saves after each
    untilSaved(limit) { const n0 = L.saves(), per = []; for (let i = 0; i < limit && L.saves() === n0; i++) { L.press('menu'); L.idle(1500e6); per.push(L.saves() - n0); } return per; },
  };
  return L;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function menuResetSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const L = await resetLab('session'), { S, body } = L, M = MODEL;
  const show = (o) => S.map((x, i) => `${x.id}=${o[i]}`).join(' '), dflts = S.map((x) => x.dflt), wants = S.map((x) => x.written);
  const custom = body.clear.filter((x) => x[2] !== null), c1 = custom.filter((x) => x[0] === 53 && (body.save.length === 2 || x[2] === 1)).map((x) => x[2]);
  try {
    L.open();
    const written = L.write();
    ok(same(written, wants), `${M}: written through ${hx(SET_API)}'s port, the getter reads ${show(written)}`);
    // the custom banks: C1 saved from the working copy, MODE_RECVIEW 30 put into the rest and into bank 0
    const flags0 = L.flags();
    for (const f of body.save) L.call(f, { d0: 53 });
    const kept = c1.map((n) => L.bank(n)), flags1 = L.flags();
    for (let n = 0; n < body.banks; n++) if (!c1.includes(n)) L.setRecview(n, 30);
    // (MODE_SELF_SHOT_ONOFF is in neither list of the banks' ids, so a save leaves it)
    const inBank = (b) => S.every((x, i) => ['MODE_SELF_SHOT_ONOFF', 'MODE_SELF_SHOT'].includes(x.name) || b[i] === x.written);
    ok(kept.every(inBank) && flags0.every((f) => f === CLEARED) && flags1.every((f, i) => f === (c1.includes(i + 1) ? SAVED : CLEARED)) && L.recviews().every((x) => x === 30),
      `${M}: C1 saved into the banks ${c1.join(', ')}: ${kept.map(show).join(' | ')}; the flags ${flags0} -> ${flags1}; every bank's MODE_RECVIEW ${L.recviews()}`);
    L.setElement(USER_POSE_Y, 0, 5);
    const factory = L.element(FACTORY_POSE_Y, 0) & 0xFFFF;
    // control: the basic form's No
    const no = L.walk('Reset Shooting Settings', 'No');
    ok(!no.seen.length && !no.cleared.length && same(no.after, written), `${M}: control: Reset Shooting Settings, No: entries ${JSON.stringify(no.seen)}, ${show(no.after)} (the walk ${no.log})`);
    // the basic form: its list's settings back to their defaults (MODE_SHARP by the rules it runs), the others kept
    const n1 = L.saves(), basic = L.walk('Reset Shooting Settings', 'Yes');
    const wantBasic = S.map((x) => (x.basic || x.name === 'MODE_SHARP' ? x.dflt : x.written));
    ok(same(basic.seen, ['menu reset basic', 'basic', 'basic list']) && !basic.cleared.length, `${M}: Reset Shooting Settings, Yes: entries ${JSON.stringify(basic.seen)} (the walk ${basic.log})`);
    ok(same(basic.after, wantBasic), `${M}: after the basic form ${show(basic.after)} (want ${show(wantBasic)})`);
    ok(L.recviews().every((x) => x === 30) && same(L.flags(), flags1) && (L.element(USER_POSE_Y, 0) & 0xFFFF) === 5,
      `${M}: the basic form leaves the banks (MODE_RECVIEW ${L.recviews()}), their flags (${L.flags()}) and the user pose table (${L.element(USER_POSE_Y, 0) & 0xFFFF})`);
    const s1 = L.saves(), basicSaves = L.untilSaved(1);
    ok(s1 === n1 && same(basicSaves, [1]), `${M}: the basic form saves no store (${s1 - n1}); the menu's close after it saves M (${basicSaves})`);
    // the full form: every setting checked and every custom bank back to its defaults
    const again = L.write(), full = L.walk('Initialize All Settings', 'Yes');
    ok(same(again, written) && same(full.seen, ['menu reset full', 'full', 'full list']), `${M}: Initialize All Settings, Yes: written again ${show(again)}; entries ${JSON.stringify(full.seen)} (the walk ${full.log})`);
    ok(same(full.after, dflts), `${M}: after the full form ${show(full.after)} (want ${show(dflts)})`);
    ok(full.screen.includes('Reset/Initialize Settings'), `${M}: the menu's page after the full form: ${JSON.stringify(full.screen.slice(0, 4))}`);
    ok(same(full.cleared, body.clear.map(([p, f]) => [p, f, 1])), `${M}: the custom-mode steps ran ${full.cleared.map(([p, f]) => `${p}:${hx(f)}`).join(' ')}`);
    const cleared = custom.map((x) => L.bank(x[2]));
    ok(cleared.every((b) => same(b, dflts)) && L.recviews()[0] === 30 && L.flags().every((f) => f === CLEARED),
      `${M}: the banks ${custom.map((x) => x[2])} after the full form ${[...new Set(cleared.map(show))].join(' | ')}; bank 0's MODE_RECVIEW ${L.recviews()[0]} (want 30, not cleared); the flags ${L.flags()}`);
    ok((L.element(USER_POSE_Y, 0) & 0xFFFF) === factory && factory !== 5, `${M}: the user pose table's y is the factory's after the full form: ${L.element(USER_POSE_Y, 0) & 0xFFFF}, ${factory}`);
    // the store: not saved by the form; saved by the menu's close, the first or a later one (E143: the second, 4.7.54)
    const s2 = L.saves(), fullSaves = L.untilSaved(3);
    ok(s2 === s1 + 1 && fullSaves.at(-1) === 1, `${M}: the full form saves no store (${s2 - s1 - 1}); M's saves over the MENU presses after it: ${fullSaves}`);
    L.close();
    L.open();
    ok(/^M,E/.test(L.loaded()) && same(L.values(), dflts) && L.flags().every((f) => f === CLEARED) && same(L.recviews(), [30, ...Array(body.banks - 1).fill(0)]),
      `${M}: the next session on the file (restored ${L.loaded()}): ${show(L.values())}; the banks' MODE_RECVIEW ${L.recviews()} (bank 0's 30: the saved store); the flags ${L.flags()}`);
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    t.bad.push(`${M}: ${e.message.slice(0, 600)}`);
  } finally { L.close(); }
  return t;
}

export async function menuResetCustom() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const L = await resetLab('custom'), M = MODEL, MODE_MY = 41;
  try {
    L.open();
    L.dial(/^(C1|MY_MODE1)$/);
    const my = L.get(MODE_MY);
    L.setRecview(0, 30);
    const before = L.recviews()[0], full = L.walk('Initialize All Settings', 'Yes');
    ok(my !== 0 && before === 30 && full.seen.includes('full'), `${M}: at C1 MODE_MY is ${my}, bank 0's MODE_RECVIEW ${before}, the full form's entries ${JSON.stringify(full.seen)}`);
    ok(L.recviews().every((x) => x === 0) && L.get(MODE_MY) === my, `${M}: after the full form at C1 the banks' MODE_RECVIEW ${L.recviews()} (bank 0 too), MODE_MY ${L.get(MODE_MY)}`);
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    t.bad.push(`${M}: ${e.message.slice(0, 600)}`);
  } finally { L.close(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session', 'custom']);
  let failed = 0;
  for (const [name, fn] of [['units', menuResetUnits], ['session', menuResetSession], ['custom', menuResetCustom]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the menu's reset, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
