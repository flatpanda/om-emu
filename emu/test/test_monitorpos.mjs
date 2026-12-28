// The monitor's normal position at the start (src/lab/play.mjs MONITOR_NORMAL, A-MONPINS-2, MODE_LV_STATE, H-LVSTATE;
// docs/hle-gaps/4.7.md 4.7.24, flatpanda/om-emu issue 14), on the process's model: E143, E146 or E147 (OM_EMU_MODEL):
//   monitorPosUnits    (no session) the idle image holds UI_IN's three monitor switches 0x2403, 0x2402, 0x2401 at
//                      1, 1, 0 on the three bodies (each switch at the body's own place in its tables), and the
//                      default's 452 is MODE_LV_STATE's id on the body; on E143 the firmware's own facts the choice
//                      rests on: the default table's 0 for 452 (no mode-dependent default, no region override), the
//                      getOutputDisplay branch -12's read of 452 and its LEGACY_SCP, the Shooting module's raw map
//   monitorPosSession  a play session's start and three lefts of the multi-selector (E147: of the arrows)
//                      on the default: the Shooting module's monitor word 0 (not the selfie position 4), MODE_LV_STATE
//                      1, A-MONPINS-2 and H-LVSTATE listed and A-MONPINS-1 not, getOutputDisplay TFT (2), the AF
//                      target left of the panel's centre. Controls: the mutant monpins-selfie (the start before
//                      2026-12-13: word 4, A-MONPINS-1 listed, the AF target right of the centre after the same
//                      lefts) and lvstate-default (the normal position with MODE_LV_STATE's default 0:
//                      getOutputDisplay LEGACY_SCP, 3, and no H-LVSTATE)
//   The multi-selector (4.7.33): units: UI_IN's code entry's own branches (play.mjs uiin_inject_codes) hold 0x1234
//   and 0x1235 on E143 and E146, which wire H-JSINJECT's rows, and only the dials' 0x1901, 0x1909, 0x1906 on E147,
//   whose rows are not wired and whose image compares 0x1235 nowhere (E143's and E146's once, the entry's). Session
//   (the default start): E147 refuses js_left as not wired and does not list H-JSINJECT; the entry called with
//   0x1234 (left, then the centre) answers 1 and passes nothing on, where E143's and E146's pass 0x02021234 on twice
//   monitorPosReset    the store's reset (src/fw/facts.mjs storeReset; docs/hle-gaps/4.7.md 4.7.35): on E143 the
//                      defaults of MODE_RECVIEW 19, MODE_LV_STATE 452, MODE_SELF_SHOT 678 and MODE_SELF_SHOT_ONOFF
//                      823 (E147: 824; each by the body's name table) 0, 0, 0, 1 with no region override and no
//                      mode-dependent default for them, and the
//                      factory reset's call reaching the reset; in a session on each body the blank store's start
//                      runs the reset once, the open reads 0, 1 (H-LVSTATE over the reset's 0), 0, 1, and the reset
//                      run again after other values were written (30, 1, 1, 0: the control that each is written)
//                      gives back 0, 0, 0, 1 (on E143 in the nine custom banks too)
//   monitorPosLvKey    the |o| button (row lvkey; docs/hle-gaps/4.7.md 4.7.37): on E143 the path's facts (D: 0x2302's
//                      HFW index and key id, the custom key's CHANGE_LV_STATE check and event conversion, the
//                      release's row, the writer); in sessions three presses: at the normal start MODE_LV_STATE and
//                      getOutputDisplay 1/2 0/3 1/2 0/3 and the TFT's frames live view, SCP, live view, SCP, each
//                      press's events OLY_PRESS_ORIGINAL_CUSTOM_KEY, OLY_PRESS_INTERNAL_EVFSW_KEY and their releases
//                      (on E143 the writer's segment run once a press); with lvstate-default (no H-LVSTATE) 0/3 1/2
//                      0/3 1/2, its SCP frame the normal start's, its live view the normal start's but for the
//                      histogram's box. Control: monpins-selfie (1256 = 3200): no EVFSW events, nothing toggles
//   monitorPosModeDial the mode dial at the normal start (flatpanda/om-emu issue 14's second report; docs/hle-gaps/4.7.md
//                      4.7.47): the dial to A keeps MODE_LV_STATE 1 and getOutputDisplay TFT (H-LVSTATE writes through the
//                      firmware's setting write, so the working copy the mode change reloads from holds it too), and
//                      LV to the EVF and back passes. Control lvstate-prop-only (the write before 2026-12-14, raw):
//                      the dial gives 0 and LEGACY_SCP (whose LV back to the TFT failed on the gesture mask until
//                      4.7.48 took the SCP's own mask)
//   monitorPosScpSwitch the TFT's Super Control Panel through LV to the EVF and back (issue 14's third report;
//                      docs/hle-gaps/4.7.md 4.7.48): from the dial's C1 (MODE_LV_STATE 0 from C1's bank) and from |o|
//                      at P, getOutputDisplay LEGACY_SCP, the switches pass with the gesture mask 0x1f1 taken as the
//                      SCP's (the switch record's tp_mask_screen). Control: |o|'s own change to the SCP, no switch, leaves
//                      0x1f1 and its change back 0x11f1 (the firmware's masks for the two screens)
//   node emu/test/test_monitorpos.mjs [units|session|reset|lvkey|modedial|scpswitch]
// The Shooting module's monitor word on each body (play.mjs MONITOR_POSITION through the port: E143 0x6035e87c, E146
// 0x6035d55c, E147 0x60366eb8, 4.7.21), the control that moves the AF target left (E147: the arrows; its UI_IN takes
// no multi-selector, 4.7.33) and whether the body's code entry takes the multi-selector's codes
import { partNamed } from './testrun.mjs';

const BODIES = { E143: { left: 'js_left', js: true }, E146: { left: 'js_left', js: true }, E147: { left: 'left', js: false } };
const JS_DIR = 0x1234, JS_OK = 0x1235, UIIN_INJECT = 0x5014C12E;
const GETOUTPUT = 0x5104FD44, LEGACY_SCP = 3, TFT = 2;
const PANEL_CENTRE = 450;

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function monitorPosUnits() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const P = await import('../src/lab/play.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const image = loadImage();
  P.apply_uiin_layout(image);
  const { groups } = P.uiin_layout(image), imgs = P.idle_images();
  const levels = P.MONITOR_CODES.map((code) => {
    const g = groups.findIndex((x) => x.entries.some((e) => e[2] === code)), e = groups[g]?.entries.find((x) => x[2] === code);
    return e ? (imgs[g][e[0]] >> e[1]) & 1 : null;
  });
  ok(P.monitorNormalStart() && JSON.stringify(levels) === '[1,1,0]' && JSON.stringify(P.MONITOR_NORMAL) === '[1,0,1]',
    `${MODEL}: the idle image's 0x2403, 0x2402, 0x2401: levels ${JSON.stringify(levels)}, states ${JSON.stringify(P.MONITOR_NORMAL)}`);
  // control: the old start's states through the same writer give the selfie triple's levels back
  const sel = P.idle_images();
  P.monitor_states(sel, P.MONITOR_SELFIE);
  const selLevels = P.MONITOR_CODES.map((code) => {
    const g = groups.findIndex((x) => x.entries.some((e) => e[2] === code)), e = groups[g].entries.find((x) => x[2] === code);
    return (sel[g][e[0]] >> e[1]) & 1;
  });
  ok(JSON.stringify(selLevels) === '[0,1,0]', `${MODEL}: control: the selfie states give the levels ${JSON.stringify(selLevels)}`);
  const { settingNames } = await import('../host/setnames.mjs');
  const lv = P.lv_state_setting(image), name = settingNames(MODEL).name(lv);
  ok(lv === 452 && name === 'MODE_LV_STATE', `${MODEL}: the body's setting ${lv} is ${name}`);
  // the multi-selector (4.7.33): the code entry's own branches, H-JSINJECT's rows, `cmp 0x1235,d1` (fa c9 35 12) in
  // the whole image
  const codes = [...P.uiin_inject_codes(image)].sort((a, b) => a - b), js = P.CONTROLS.filter((c) => c.kind === 'inject' && !c.bodyinject);   // the nine (vjs_ok: test_keyidle.mjs)
  const buf = Buffer.from(image.buffer, image.byteOffset, image.length), cmpOk = Buffer.from([0xFA, 0xC9, JS_OK & 255, JS_OK >> 8]);
  let okCmps = 0;
  for (let p = buf.indexOf(cmpOk); p >= 0; p = buf.indexOf(cmpOk, p + 1)) okCmps++;
  if (BODIES[MODEL].js) {
    ok(codes.includes(JS_DIR) && codes.includes(JS_OK) && js.length === 9 && js.every((c) => c.status !== 'not-wired') && okCmps === 1,
      `${MODEL}: the code entry's branches ${codes.map((c) => c.toString(16))}, ${js.filter((c) => c.status !== 'not-wired').length}/${js.length} multi-selector rows wired, ${okCmps} cmp 0x1235`);
  } else {
    ok(JSON.stringify(codes) === '[6401,6406,6409]' && js.length === 9 && js.every((c) => c.status === 'not-wired' && /no branch for 0x123[45]/.test(c.reason)) && okCmps === 0,
      `${MODEL}: the code entry's branches ${codes.map((c) => c.toString(16))}, ${js.filter((c) => c.status === 'not-wired').length}/${js.length} multi-selector rows not wired, ${okCmps} cmp 0x1235`);
  }
  if (MODEL !== 'E143') return t;
  // E143's facts (D): the default table's 452 (0x605f9200 + 4 x 452), the mode-dependent defaults 0x605e9198 (rows of
  // 12 bytes {u16 a, u16 b, u32 *list, u16 n} up to a = 0, entries {u16 id, u32 value}) without 452
  const v = imageView(image, IMAGE_BASE, MODEL);
  ok(v.u32(0x605F9200 + 4 * 452) === 0, `E143: the default table's 452: ${v.u32(0x605F9200 + 4 * 452)}`);
  let rows = 0, has = false;
  for (let a = 0x605E9198; v.u16(a) !== 0 && rows < 64; a += 12, rows++) for (let i = 0; i < v.u16(a + 8); i++) if (v.u16(v.u32(a + 4) + 8 * i) === 452) has = true;
  ok(rows === 16 && !has, `E143: the mode-dependent defaults: ${rows} rows, 452 ${has ? 'in' : 'not in'} them`);
  // getOutputDisplay's branch -12: `mov 452,d0` (2c c4 01) at 0x5104ff6f, then `mov 3,d3` (8f 03) at 0x5104ff86
  const at = (a) => runtime(a);
  ok(v.u8(at(0x5104FF6F)) === 0x2C && v.u8(at(0x5104FF70)) === 0xC4 && v.u8(at(0x5104FF71)) === 0x01 && v.u8(at(0x5104FF86)) === 0x8F && v.u8(at(0x5104FF87)) === LEGACY_SCP,
    'E143: getOutputDisplay -12 reads 452 and answers LEGACY_SCP');
  // the Shooting module's raw map 0x50ab3d03: raw 6 -> 3, 7 -> 4, 3 -> 5, 1 -> 6 (`cmp n,d0` a0 0n ... `mov m,d3` 8f 0m)
  const cmps = [0x50AB3D0F, 0x50AB3D13, 0x50AB3D17, 0x50AB3D1B, 0x50AB3D1F].map((a) => v.u8(at(a) + 1));
  const movs = [0x50AB3D25, 0x50AB3D29, 0x50AB3D2D, 0x50AB3D31].map((a) => v.u8(at(a) + 1));
  ok(JSON.stringify(cmps) === '[2,6,7,3,1]' && JSON.stringify(movs) === '[3,4,5,6]', `E143: the Shooting module's raw map ${JSON.stringify(cmps)} -> ${JSON.stringify(movs)}`);
  return t;
}

// a session's start and three lefts on the process's model
async function startAndLefts(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const run = (token) => {
    for (const step of stepInputs(parseToken(token))) {
      const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
      const seq = pl.submit(inp); pl.tick();
      const res = pl.pop_result(seq);
      if (!res || res.error) throw new Error(`${token}: ${JSON.stringify(inp)}: ${res?.error ?? 'no result after its tick'}`);
    }
  };
  run('wait:2000');
  const r = { word: s.monitor_position(), lv: lab.get(452), used: pl.stand_ins_in_use() };
  for (let i = 0; i < 3; i++) run(BODIES[MODEL].left);
  // the AF target: the green box of the AF area's direct screen on the TFT's frame, whose words are Cr << 16 | Cb << 8
  // | Y (X: the box 0x152b95, BT.601's green; the background 0x80800b)
  const [w, h, words] = s.frame('boundary', false);
  let x0 = w, x1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = words[y * w + x], Cr = (c >> 16) & 255, Cb = (c >> 8) & 255, Y = c & 255;
    if (Cr < 64 && Cb < 80 && Y > 100) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  }
  r.af = x1 >= 0 ? (x0 + x1) / 2 : null;
  r.gui = pl.status_doc?.gui_name ?? null;
  r.output = lab.call(A(GETOUTPUT), null, null, null, 2000000).d0 >>> 0;
  if (!mutant) {
    // the multi-selector (4.7.33): js_left through the Player, then UI_IN's code entry itself with 0x1234 at left (2)
    // and the centre (8), as H-JSINJECT calls it, and what UI_IN passed on
    if (!BODIES[MODEL].js) {
      const seq = pl.submit(stepInputs(parseToken('js_left'))[0]); pl.tick();
      r.js_error = pl.pop_result(seq)?.error ?? null;
    }
    const n0 = lab.uiin_codes.length;
    r.js_answers = [2, 8].map((v) => { const d0 = lab.call(A(UIIN_INJECT), { d0: JS_DIR, d1: v }, null, null, 200000).d0 >>> 0; s.settle(`0x1234 ${v}`); return d0; });
    r.js_codes = lab.uiin_codes.slice(n0).map(([, c]) => c >>> 0);
  }
  pl.close_session();
  return r;
}

export async function monitorPosSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const n = await startAndLefts(null), s = await startAndLefts('monpins-selfie'), d = await startAndLefts('lvstate-default');
  const has = (r, x) => r.used.includes(x);
  ok(n.word === 0 && n.lv === 1 && has(n, 'A-MONPINS-2') && has(n, 'H-LVSTATE') && !has(n, 'A-MONPINS-1') && n.output === TFT,
    `${MODEL}: the default start: word ${n.word}, MODE_LV_STATE ${n.lv}, getOutputDisplay ${n.output}, ${n.used.filter((x) => /MONPINS|LVSTATE/.test(x)).join(' ')}`);
  ok(n.af !== null && n.af < PANEL_CENTRE, `${MODEL}: three lefts move the AF target left: its centre at x ${n.af} (${n.gui})`);
  ok(s.word === 4 && s.lv === 0 && has(s, 'A-MONPINS-1') && !has(s, 'A-MONPINS-2') && !has(s, 'H-LVSTATE') && s.af !== null && s.af > PANEL_CENTRE,
    `${MODEL}: control monpins-selfie: word ${s.word}, MODE_LV_STATE ${s.lv}, the AF target at x ${s.af} after three lefts, ${s.used.filter((x) => /MONPINS|LVSTATE/.test(x)).join(' ')}`);
  if (BODIES[MODEL].js) {
    ok(has(n, 'H-JSINJECT') && n.js_codes.length === 2 && n.js_codes.every((c) => c === 0x02021234),
      `${MODEL}: H-JSINJECT listed; the code entry with 0x1234 passed on ${n.js_codes.map((c) => c.toString(16))} (answers ${n.js_answers})`);
  } else {
    ok(!has(n, 'H-JSINJECT') && /not wired/.test(n.js_error ?? '') && n.js_codes.length === 0 && n.js_answers.every((x) => x === 1),
      `${MODEL}: H-JSINJECT ${has(n, 'H-JSINJECT') ? 'listed' : 'not listed'}, js_left: ${n.js_error}; the code entry with 0x1234 answered ${n.js_answers} and passed on ${n.js_codes.length} codes`);
  }
  ok(d.word === 0 && d.lv === 0 && has(d, 'A-MONPINS-2') && !has(d, 'H-LVSTATE') && d.output === LEGACY_SCP,
    `${MODEL}: control lvstate-default: word ${d.word}, MODE_LV_STATE ${d.lv}, getOutputDisplay ${d.output} (LEGACY_SCP ${LEGACY_SCP})`);
  return t;
}

// The store's reset (4.7.35): MODE_RECVIEW, MODE_LV_STATE, MODE_SELF_SHOT, MODE_SELF_SHOT_ONOFF (by the body's names)
const RESET_NAMES = ['MODE_RECVIEW', 'MODE_LV_STATE', 'MODE_SELF_SHOT', 'MODE_SELF_SHOT_ONOFF'], RESET_VALUES = [0, 0, 0, 1], OTHER_VALUES = [30, 1, 1, 0];
export async function monitorPosReset() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE, A } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { storeReset, callAt } = await import('../src/fw/facts.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { MenuLab, PROP_SET } = await import('../src/lab/menu.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const names = settingNames(MODEL), RESET_IDS = RESET_NAMES.map((x) => names.id(x));
  ok(RESET_IDS.join() === (MODEL === 'E147' ? '19,452,678,824' : '19,452,678,823'), `${MODEL}: ${RESET_NAMES.join(', ')} are ${RESET_IDS.join(', ')}`);
  const reset = storeReset(env.rom, A(0x503C5473));
  if (MODEL === 'E143') {
    const { imageView } = await import('../src/fw/image.mjs');
    const v = imageView(env.rom, IMAGE_BASE, MODEL);
    // the default table 0x605f9200 (0x503da453 reads ids 0..2128 there); the region rows 0x605fe664 {u16 key, u16 n,
    // u32 *ids (u16), u32 *values (u32)}, the row keyed by setting 4508 applied at the reset-all's end; the mode-dependent
    // defaults 0x605e9198 {u16 a, u16 b, u32 *list, u16 n}, entries {u16 id, u32 value}, applied before each custom bank
    const defaults = RESET_IDS.map((id) => v.u32(0x605F9200 + 4 * id));
    let regionRows = 0, modeRows = 0;
    const inRows = [];
    for (let a = 0x605FE664; v.u16(a) !== 0 && regionRows < 64; a += 12, regionRows++) for (let i = 0; i < v.u16(a + 2); i++) if (RESET_IDS.includes(v.u16(v.u32(a + 4) + 2 * i))) inRows.push(['region', v.u16(a)]);
    for (let a = 0x605E9198; v.u16(a) !== 0 && modeRows < 64; a += 12, modeRows++) for (let i = 0; i < v.u16(a + 8); i++) if (RESET_IDS.includes(v.u16(v.u32(a + 4) + 8 * i))) inRows.push(['mode', v.u16(a)]);
    ok(JSON.stringify(defaults) === JSON.stringify(RESET_VALUES) && regionRows === 6 && modeRows === 16 && !inRows.length,
      `E143: the defaults ${defaults.join(', ')}; region rows ${regionRows}, mode-dependent rows ${modeRows}, holding them: ${JSON.stringify(inRows)}`);
    // the reset 0x503d9cdd; the factory reset's call 0x50af9901 to the reset API 0x503c4a1c, which calls it
    const api = callAt(env.rom, 0x50AF9901 - 0x50000000), inner = api && callAt(env.rom, api.to);
    ok(reset === 0x503D9CDD && api?.to === 0x503C4A1C - 0x50000000 && inner?.to === reset - 0x50000000,
      `E143: the reset ${reset.toString(16)}; the factory reset's call to ${api && (0x50000000 + api.to).toString(16)}, which calls ${inner && (0x50000000 + inner.to).toString(16)}`);
  }
  // the session: the reset observed from the boot on (the boot stage runs before the registry bootstrap and the DB init)
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const bootResets = [], own = MenuLab.prototype.boot_stage;
  MenuLab.prototype.boot_stage = function () {
    this.observe(reset, (lab, r) => bootResets.push([r.d0, r.d1]), 'test store reset');
    return own.call(this);
  };
  let pl;
  try {
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
    pl.open_session();
  } finally { MenuLab.prototype.boot_stage = own; }
  try {
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    idle(1000);
    const get = () => RESET_IDS.map((id) => lab.get(id));
    const open = get(), lv = lab.lv_state_written;
    ok(JSON.stringify(bootResets) === '[[0,0]]' && JSON.stringify(open) === '[0,1,0,1]' && lv?.id === 452 && lv.before === 0 && lv.value === 1,
      `${MODEL}: the blank store's start: the reset ${reset.toString(16)} called ${JSON.stringify(bootResets)}; at the open ${open.join(', ')}; H-LVSTATE ${JSON.stringify(lv)}`);
    RESET_IDS.forEach((id, k) => lab.call(PROP_SET, { d0: id, d1: OTHER_VALUES[k] }, null, null, 20000));
    const before = get();
    ok(JSON.stringify(before) === JSON.stringify(OTHER_VALUES), `${MODEL}: control: written ${OTHER_VALUES.join(', ')}, the getter reads ${before.join(', ')}`);
    const n = bootResets.length;
    lab.call(reset, { d0: 0, d1: 0 }, null, null, 50000000);
    const after = get();
    ok(bootResets.length === n + 1 && JSON.stringify(after) === JSON.stringify(RESET_VALUES), `${MODEL}: after the reset ${after.join(', ')} (want ${RESET_VALUES.join(', ')})`);
    if (MODEL === 'E143') {
      // the nine banks' row 0 (0x503ee82b(id, bank, row)): the reset's custom-set steps keep the working copy there
      const banks = Array.from({ length: 9 }, (_, b) => RESET_IDS.map((id) => lab.call(A(0x503EE82B), { d0: id, d1: b, a0: 0 }, null, null, 20000).d0).join(','));
      ok(banks.every((b) => b === RESET_VALUES.join(',')), `E143: the banks' row 0 after the reset: ${banks.join(' | ')}`);
    }
  } finally { pl.close_session(); }
  return t;
}

// The |o| button (row lvkey, UI_IN 0x2302; docs/hle-gaps/4.7.md 4.7.37). The application's events (the {code, name}
// table from run-time 0x613116f8 on, these at 0x61311d28..0x61311d68, D): OLY_PRESS / RELEASE_ORIGINAL_CUSTOM_KEY
// 0x010000cc / cd, OLY_PRESS / RELEASE_INTERNAL_EVFSW_KEY 0x010000c5 / c6; EVENT_LOOKUP the application's event table
// lookup 0x5107e5ed (d0 the event, a1 the table of {key, 1, 1, handler}, d1 its rows)
const EV_CUSTOM_PRESS = 0x010000CC, EV_CUSTOM_RELEASE = 0x010000CD, EV_EVFSW_PRESS = 0x010000C5, EV_EVFSW_RELEASE = 0x010000C6;
const EVENT_LOOKUP = 0x5107E5ED, MONITOR_BUTTON = 0x5104F7A0;
// a session's start, then lvkey and 1.5 s three times: MODE_LV_STATE, getOutputDisplay and the TFT's frame at each,
// the application's events looked up from the first press on, and on E143 the handler's segment's runs
async function lvKeyPresses(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { MODEL, A, ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  try {
    const run = (token) => {
      for (const step of stepInputs(parseToken(token))) {
        const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
        const seq = pl.submit(inp); pl.tick();
        const res = pl.pop_result(seq);
        if (!res || res.error) throw new Error(`${MODEL} ${token}: ${JSON.stringify(inp)}: ${res?.error ?? 'no result after its tick'}`);
      }
    };
    let width = 0;
    const frame = () => { const [w, , words] = s.frame('boundary', false); width = w; return Uint32Array.from(words); };
    const digest = (w) => createHash('sha256').update(Buffer.from(w.buffer)).digest('hex').slice(0, 16);
    const state = () => { const f = frame(); return { lv: lab.get(452), output: lab.call(A(GETOUTPUT), null, null, null, 2000000).d0 >>> 0, frame: digest(f), words: f }; };
    run('wait:2000');
    const events = [], handler = [];
    let on = false;
    lab.observe(A(EVENT_LOOKUP), (l, r) => { if (on) events.push(r.d0 >>> 0); }, 'test lvkey event lookup');
    if (ON_LAB_MODEL) lab.observe(MONITOR_BUTTON, () => { if (on) handler.push(states.length); }, 'test lvkey monitor button');
    const states = [state()];
    on = true;
    for (let i = 0; i < 3; i++) { run('lvkey'); run('wait:1500'); states.push(state()); }
    on = false;
    return { states, events, handler, width, used: pl.stand_ins_in_use() };
  } finally { pl.close_session(); }
}

export async function monitorPosLvKey() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  if (MODEL === 'E143') {
    // the path from UI_IN's code to the writer (D, E143's image; run-time addresses are the image's at IMAGE_BASE,
    // disassembly notation through runtime()): HFW's key table (0x50b793eb walks it: {u32 UI_IN EV, u32 index} up to
    // a 0 word) and the application's index table (0x51086e6a, 426 rows {u32 index, u32 key id}); the custom key's
    // function check (0x5104d898: `cmp 41,d0`, CHANGE_LV_STATE) and its conversion of the events (0x5104d204); the
    // release's row in the table 0x612f8998 (its handler 0x510829f4 calls 0x5104f765 at 0x51082a8d); the writer's
    // `mov 452,d0` and its call of 0x5104e077
    const { loadImage } = await import('../checks/lib/env.mjs');
    const { imageView } = await import('../src/fw/image.mjs');
    const { runtime } = await import('../src/lab/hle.mjs');
    const v = imageView(loadImage(), IMAGE_BASE, MODEL);
    const hfw = {};
    for (let a = 0x60E48E60, i = 0; v.u32(a) && i < 400; a += 8, i++) if ((v.u32(a) & 0xFFFF) === 0x2302) hfw[v.u32(a).toString(16)] = v.u32(a + 4);
    const app = {};
    for (let a = 0x6130A960, i = 0; i < 426; a += 8, i++) if (v.u32(a) === 0x6C || v.u32(a) === 0x6D) app[v.u32(a)] = v.u32(a + 4);
    ok(hfw['2002302'] === 0x6C && hfw['2012302'] === 0x6D && app[0x6C] === 0x0100003E && app[0x6D] === 0x0100003F,
      `E143: 0x2302's press and release: HFW indexes ${JSON.stringify(hfw)}, key ids ${JSON.stringify(app)}`);
    const bytes = (a, n) => Array.from({ length: n }, (_, i) => v.u8(runtime(a) + i).toString(16).padStart(2, '0')).join('');
    const row = (table, n, key) => { for (let i = 0; i < n; i++) if (v.u32(table + 16 * i) === key) return [1, 2, 3].map((k) => v.u32(table + 16 * i + 4 * k)); return null; };
    const rel = row(0x612F8998, 33, EV_EVFSW_RELEASE);
    ok(bytes(0x5104D8AE, 2) === 'a029' && bytes(0x5104D209, 6) === 'fcc8cc000001' && bytes(0x5104D23F, 6) === 'fcccc5000001'
      && bytes(0x5104D219, 6) === 'fcc8cd000001' && bytes(0x5104D24B, 6) === 'fcccc6000001',
      `E143: the custom key's CHANGE_LV_STATE check ${bytes(0x5104D8AE, 2)} and its conversions ${bytes(0x5104D209, 6)} ${bytes(0x5104D23F, 6)} ${bytes(0x5104D219, 6)} ${bytes(0x5104D24B, 6)}`);
    ok(JSON.stringify(rel) === JSON.stringify([1, 1, runtime(0x510829F4)]) && bytes(0x51082A8D, 4) === 'ddd8ccfc' && bytes(0x5104F807, 3) === '2cc401' && bytes(0x5104F817, 2) === 'cd60',
      `E143: the release's row ${rel && rel.map((x) => x.toString(16))}, the handler's call ${bytes(0x51082A8D, 4)}, the writer ${bytes(0x5104F807, 3)} ${bytes(0x5104F817, 2)}`);
  }
  const n = await lvKeyPresses(null), d = await lvKeyPresses('lvstate-default'), s = await lvKeyPresses('monpins-selfie');
  const seq = (r) => r.states.map((x) => `${x.lv}/${x.output}`).join(' ');
  const evs = (r) => r.events.filter((e) => [EV_CUSTOM_PRESS, EV_CUSTOM_RELEASE, EV_EVFSW_PRESS, EV_EVFSW_RELEASE].includes(e));
  // a press: the custom key's event in the state's two tables (0x612e9cec, then 0x61304e68, whose row converts it),
  // then the EVFSW event; the release likewise
  const want = [EV_CUSTOM_PRESS, EV_CUSTOM_PRESS, EV_EVFSW_PRESS, EV_CUSTOM_RELEASE, EV_CUSTOM_RELEASE, EV_EVFSW_RELEASE].join();
  const three = (r) => { const e = evs(r).map((x) => x.toString(16)); return [e.slice(0, 6), e.slice(6, 12), e.slice(12)].map((x) => x.join(' ')).join(' | '); };
  const pressEvents = (r) => { const e = evs(r); return e.length === 18 && [0, 6, 12].every((k) => e.slice(k, k + 6).join() === want); };
  // the normal start with H-LVSTATE: each press toggles 452, live view (2) <-> the Super Control Panel (3)
  const [n0, n1, n2, n3] = n.states;
  ok(seq(n) === '1/2 0/3 1/2 0/3' && n.used.includes('H-LVSTATE'), `${MODEL}: the normal start, three presses: MODE_LV_STATE / getOutputDisplay ${seq(n)}`);
  ok(n1.frame !== n0.frame && n2.frame === n0.frame && n3.frame === n1.frame, `${MODEL}: the TFT's frames ${n.states.map((x) => x.frame).join(' ')}`);
  ok(pressEvents(n), `${MODEL}: each press's events ${three(n)}`);
  if (MODEL === 'E143') ok(JSON.stringify(n.handler) === '[1,2,3]', `E143: the monitor button's segment run in presses ${JSON.stringify(n.handler)}`);
  // H-LVSTATE off: the default's SCP at the open, the first press the live view, the frames those of the normal start's
  const [d0, d1, d2] = d.states;
  ok(seq(d) === '0/3 1/2 0/3 1/2' && !d.used.includes('H-LVSTATE') && pressEvents(d), `${MODEL}: lvstate-default, three presses: ${seq(d)}; events ${three(d)}`);
  ok(d0.frame === n1.frame && d2.frame === n1.frame && d1.frame !== d0.frame, `${MODEL}: lvstate-default's frames ${d.states.map((x) => x.frame).join(' ')} (the normal start's SCP ${n1.frame})`);
  // the live view a press reaches there is the normal start's, its histogram too: the unit runs again after the press
  // (X, 43 runs in 1.5 s on the three bodies) since the GUI's background draw is native (4.2.11); under S-BGDRAW none
  // did, and 2 columns of the histogram's box differed
  let diff = 0, box = [Infinity, Infinity, -1, -1];
  const w = d.width;
  d1.words.forEach((c, i) => { if (c !== n0.words[i]) { diff++; const x = i % w, y = (i - x) / w; box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; } });
  ok(diff === 0, `${MODEL}: lvstate-default's live view against the normal start's: ${diff} pixels in ${box}`);
  // control: at the selfie start 1256 reads 3200, the custom key's function is not CHANGE_LV_STATE and nothing toggles
  ok(seq(s) === '0/2 0/2 0/2 0/2' && s.states.every((x) => x.frame === s.states[0].frame) && evs(s).every((e) => e !== EV_EVFSW_PRESS && e !== EV_EVFSW_RELEASE)
    && evs(s).filter((e) => e === EV_CUSTOM_PRESS).length === 6 && (MODEL !== 'E143' || s.handler.length === 0),
  `${MODEL}: control monpins-selfie: ${seq(s)}; events ${evs(s).map((x) => x.toString(16)).join(' ')}`);
  return t;
}

// a session's start, 2 s, the mode dial to A and 2 s (MODE_LV_STATE, getOutputDisplay), then LV, 2 s, LV, 2 s: the
// first error of those, and the two reads after them
async function modeDialLv(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  try {
    const run = (token) => {
      for (const step of stepInputs(parseToken(token))) {
        const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
        const seq = pl.submit(inp); pl.tick();
        const res = pl.pop_result(seq);
        if (!res || res.error) throw new Error(`${MODEL} ${token}: ${res?.error ?? 'no result after its tick'}`);
      }
    };
    const state = () => ({ lv: lab.get(452), output: lab.call(A(GETOUTPUT), null, null, null, 2000000).d0 >>> 0 });
    run('wait:2000');
    const start = state(), names = s.status().mode_dial_positions.map((p) => p.name), a = names.indexOf('A');
    if (a < 0) return { names };
    run(`switch:mode_dial=${a}`); run('wait:2000');
    const dial = state();
    let error = null;
    try { for (const tok of ['lv', 'wait:2000', 'lv', 'wait:2000']) run(tok); } catch (e) { error = e.message; }
    return { names, start, dial, error, end: error ? null : state(), used: pl.stand_ins_in_use() };
  } finally { pl.close_session(); }
}

export async function monitorPosModeDial() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const n = await modeDialLv(null);
  if (!n.start) { ok(MODEL === 'E147', `${MODEL}: no mode dial position A in ${n.names.join(' ')}`); return t; }
  const two = (x) => x ? `${x.lv}/${x.output}` : '-';
  ok(two(n.start) === `1/${TFT}` && two(n.dial) === `1/${TFT}` && n.error === null && two(n.end) === `1/${TFT}` && n.used.includes('H-LVSTATE'),
    `${MODEL}: the normal start, the dial to A, LV, LV: MODE_LV_STATE / getOutputDisplay ${two(n.start)} ${two(n.dial)} ${two(n.end)}; ${n.error}`);
  const c = await modeDialLv('lvstate-prop-only');
  ok(two(c.start) === `1/${TFT}` && two(c.dial) === `0/${LEGACY_SCP}` && c.error === null,
    `${MODEL}: control lvstate-prop-only: ${two(c.start)} ${two(c.dial)}; ${c.error?.slice(0, 160)}`);
  return t;
}

// a session's start, 2 s, then the tokens; the mask word, MODE_LV_STATE and getOutputDisplay after each token named
// in reads, the first error, and the switch records' gesture-mask notes
async function scpRun(tokens, reads) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { parseToken, stepInputs } = await import('../host/session.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const P = await import('../src/lab/play.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, notes = [], states = [];
  try {
    const run = (token) => {
      for (const step of stepInputs(parseToken(token))) {
        const inp = step.type === 'wait' ? { type: 'token', token: `WAIT:${step.ms}` } : step;
        const seq = pl.submit(inp); pl.tick();
        const res = pl.pop_result(seq);
        if (!res || res.error) throw new Error(`${MODEL} ${token}: ${res?.error ?? 'no result after its tick'}`);
        const sw = JSON.stringify(res ?? {});
        if (sw.includes('tp_mask_screen')) notes.push('scp');
        if (sw.includes('tp_mask_race')) notes.push('race');
      }
    };
    const state = () => ({ mask: lab.sim.u32(P.TP_MASK_WORD) >>> 0, lv: lab.get(452), output: lab.call(A(GETOUTPUT), null, null, null, 2000000).d0 >>> 0 });
    run('wait:2000');
    const names = s.status().mode_dial_positions.map((p) => p.name);
    let error = null;
    try {
      for (const tok of tokens) {
        run(tok.replace('C1', String(names.indexOf('MY_MODE1'))));
        if (reads.includes(tok)) states.push(state());
      }
    } catch (e) { error = e.message; }
    return { names, states, error, notes };
  } finally { pl.close_session(); }
}

export async function monitorPosScpSwitch() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const f = (x) => `${x.mask.toString(16)}/${x.lv}/${x.output}`;
  // control: |o| to the SCP and back with no switch, the firmware's masks
  const c = await scpRun(['lvkey', 'wait:1500', 'lvkey', 'wait:1501'], ['wait:1500', 'wait:1501']);
  ok(c.error === null && c.states.map(f).join(' ') === `1f1/0/${LEGACY_SCP} 11f1/1/${TFT}`, `${MODEL}: control |o| twice, mask / MODE_LV_STATE / getOutputDisplay: ${c.states.map(f).join(' ')}; ${c.error}`);
  const k = await scpRun(['lvkey', 'wait:1500', 'lv', 'wait:2000', 'lv', 'wait:2001'], ['wait:1500', 'wait:2001']);
  ok(k.error === null && k.states.map(f).join(' ') === `1f1/0/${LEGACY_SCP} 1f1/0/${LEGACY_SCP}` && k.notes.includes('scp'),
    `${MODEL}: |o|, then LV, LV: ${k.states.map(f).join(' ')}, notes ${k.notes.join(' ')}; ${k.error?.slice(0, 160)}`);
  if (!k.names.includes('MY_MODE1')) { ok(MODEL === 'E147', `${MODEL}: no MY_MODE1 (C1) in ${k.names.join(' ')}`); return t; }
  const d = await scpRun(['switch:mode_dial=C1', 'wait:2000', 'lv', 'wait:2001', 'lv', 'wait:2002'], ['wait:2000', 'wait:2002']);
  ok(d.error === null && d.states.map(f).join(' ') === `1f1/0/${LEGACY_SCP} 1f1/0/${LEGACY_SCP}` && d.notes.includes('scp'),
    `${MODEL}: the dial to C1, then LV, LV: ${d.states.map(f).join(' ')}, notes ${d.notes.join(' ')}; ${d.error?.slice(0, 160)}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session', 'reset', 'lvkey', 'modedial', 'scpswitch']);
  let failed = 0;
  for (const [name, fn] of [['units', monitorPosUnits], ['session', monitorPosSession], ['reset', monitorPosReset], ['lvkey', monitorPosLvKey], ['modedial', monitorPosModeDial], ['scpswitch', monitorPosScpSwitch]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`the monitor's normal position, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
