// The idle key image on every body (src/lab/play.mjs idle_images, TYPE2_KEYS): no type-2 entry of the body's UI_IN
// tables idles at its pressed level (bit = polarity), named by a control row or not (FIDELITY-NOTES 7.7; until
// 2026-11-22 an unnamed one kept bit 0, pressed at polarity 0: E122's 0x122b / 0x122c, E147's 0x120b); on E143 the
// static TYPE2_KEYS (CONTROLS and CODE0_KEYS) is its tables' set; the rows of bodykey (ael 0x120b, picfn_left,
// picfn_right, shortcut 0x1224 and BODY_KEYS: custom_key 0x1208, E134's custom11, custom12, vcustom1..5, zoom_up
// 0x000a, grip2_ok..grip2_right 0x2008..0x200c) are wired exactly on the bodies whose tables hold their codes as keys,
// the wired set and the EV names the body's build gives them (or none) as BODY_KEY_EV pins, and no type-2 key is left
// without a row (NO_ROW_YET, empty since 2026-12-14); vjs_ok (0x1237) and the vjs_ directions (0x1236) are wired exactly
// where the code entry branches on their codes (uiin_inject_codes) and the joystick decoder's code table holds them, not
// wired with its reason elsewhere; the pop-up strobe's row (strobe, the switch 0x1215) is wired on STROBE_POLARITY's
// bodies and idles closed; the headphone and microphone jacks 0x1711 and 0x1712 are in the tables of JACK_POLARITY's
// bodies alone and idle empty (state 1), and the build's two readers take state 0 for a plug (JACK_READERS); the lock lever's
// 0x123d and 0x123e, the grips' 0x2001 and 0x2003 and the AC adapter's 0x123f are switches of REST_BODIES' tables alone
// and idle at state 1, neither closed; the controls grip and profile_control are wired on their bodies alone; the GUI
// messages /api/controls gives the rows are the build's (Tables.index_for). No session runs: each body's
// main block, its tables read by uiin_layout, in a child process of its own (the model is fixed when the lab is
// imported).
//   keyIdleTests  every body of src/fw/ports.mjs PORTS and E143; a body whose unpacked block is missing is a failure
//   node emu/test/test_keyidle.mjs            (all bodies)
//   node emu/test/test_keyidle.mjs --body     (the body of OM_EMU_MODEL only; prints its failures, exit 1 on any)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
// The rows of bodykey (src/lab/play.mjs: ael, picfn_left, picfn_right, shortcut, BODY_KEYS) wired on each body, in
// CONTROLS order, each with the EV name its build gives the press (EV_PRESS_ + this) and the release (EV_RELEASE_ +
// this), or null where the build names neither code (zoom_up and grip2_* on E125, E139, E118, E120, E122); D, read
// 2026-12-13 and 2026-12-14 by Tables.ev_name on each body's main block. A body not listed wires none (E143, E146)
const GRIP2 = { grip2_ok: null, grip2_up: null, grip2_down: null, grip2_left: null, grip2_right: null };
export const BODY_KEY_EV = {
  E147: { ael: 'CUSTOM6_KEY' },
  E144: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
  E139: { ael: 'CUSTOM6_KEY', ...GRIP2 },
  E134: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY', custom11: 'CUSTOM11_KEY', custom12: 'CUSTOM12_KEY', vcustom1: 'VERTICAL_CUSTOM1_KEY',
    vcustom2: 'VERTICAL_CUSTOM2_KEY', vcustom3: 'VERTICAL_CUSTOM3_KEY', vcustom4: 'VERTICAL_CUSTOM4_KEY', vcustom5: 'VERTICAL_CUSTOM5_KEY' },
  E125: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY', zoom_up: null, ...GRIP2 },
  E130: { shortcut: 'CUSTOM7_KEY', custom_key: 'CUSTOM_KEY' },
  E142: { shortcut: 'CUSTOM7_KEY', custom_key: 'CUSTOM_KEY' },
  E140: { shortcut: 'CUSTOM7_KEY', custom_key: 'CUSTOM_KEY' },
  E133: { custom_key: 'CUSTOM_KEY' },
  E137: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
  E118: { shortcut: 'CUSTOM7_KEY', zoom_up: null },
  E122: { picfn_left: 'PICFUNCTION_LEFT', picfn_right: 'PICFUNCTION_RIGHT', zoom_up: null },
  E120: { shortcut: 'CUSTOM7_KEY', zoom_up: null },
  E129: { zoom_up: 'ZOOMUP_KEY' },
  E145: { zoom_up: 'ZOOMUP_KEY' },
  E132: { zoom_up: 'ZOOMUP_KEY' },
  E148: { ael: 'CUSTOM6_KEY', shortcut: 'CUSTOM7_KEY' },
};
// the type-2 codes still without a row: none since 0x000a and 0x2008..0x200c got theirs (docs/hle-gaps/4.7.md 4.7.29
// Open (3), 4.7.39)
export const NO_ROW_YET = [];
// the bodies whose UI_IN code entry branches on the second multi-selector's 0x1237 and 0x1236 (D, uiin_inject_codes;
// docs/hle-gaps/4.7.md 4.7.39), and those of them whose joystick decoder's code table holds the codes (D, 4.7.49)
const VJS_BRANCHES = ['E134', 'E139'];
export const VJS_BODIES = ['E134'];
// the polarity of the pop-up strobe's switch 0x1215 on the bodies that have it (D, their UI_IN tables)
export const STROBE_POLARITY = { E140: 0, E130: 0, E120: 0, E142: 1, E133: 1 };
// the polarity of the headphone and the microphone jack's switches 0x1711 and 0x1712 on the bodies whose tables hold them
// (D, their UI_IN tables); null: the code is not there (docs/hle-gaps/4.5.md 4.5.8)
export const JACK_POLARITY = { E118: [1, 1], E125: [1, 1], E134: [0, 0], E137: [null, 0], E139: [0, 0], E143: [0, 0], E144: [null, 0], E146: [0, 0],
  E147: [0, 0], E148: [null, 0] };
// the bodies whose tables hold the lock lever's two positions, the grips' detect switches and the AC adapter's switch, each
// a switch outside the producer's group (D, their UI_IN tables; E143's, E146's 0x2003 is in that group, whose image the
// firmware's own init gives). The readers of state 0 (D): E134 0x508243cc answers 0 with 0x123d at state 0, else 2 with
// 0x123e at state 0, else 1, and 0x50cd4d3e..0x50cd4d58 writes setting 15266 1, 2 and 0 for them; E137 0x509a3e66, E125
// 0x509aa0ab and E118 0x50845ed3 enable the grip's dials
export const REST_BODIES = { 0x123d: ['E134'], 0x123e: ['E134'], 0x2001: ['E118', 'E137', 'E144'], 0x2003: ['E118', 'E125', 'E139'], 0x123f: ['E134', 'E139'] };
// what the build does with the answer d0 of the switch query, the instructions after its call: setSoundDevice's
// automatic target (E143 0x50be94bd; E118 has no such function: 0x5074d0e0) and the writer of MODE_LINE_CONNECTION
// (E143 0x50abe1df: `cmp 0,d0; bne; mov setting,d0; mov 1,d1`). The plug's side is
// the fall-through, the answer 0
const JACK_READERS = [[0x1711, /^1c(a8c9218a048f08|a000c9068001ca46)/], [0x1712, /^1ca000c9092c....8501/]];
// The application's button behind each wired row of bodykey (and on E143 the rows of 4.7.38's chain and
// test_fnkeys' functions), by src/fw/buttons.mjs buttonMap on the body's main block (docs/hle-gaps/4.7.md 4.7.38):
// [button index, still setting, movie setting, the still setting's default], null where a step has none (the button
// table has no row for the index; the E118 family's rows hold one setting; the build has no default reader of the
// rule's form, or the setting is past its range). D, read 2026-12-14; X on E143's iso (index 0x1b) and on E134's
// custom12, vcustom4 and vcustom5 (the value the value-to-function step read: 9, 84, 106)
export const BODY_KEY_BUTTON = {
  E143: { iso: [0x1b, 0x31, 0x4d6, 6], exp: [0x10, 0x2f, 0x4d4, 3341], afon: [0xf, 0x790, 0x791, 69], lvkey: [0x13, 0x4e8, 0x4da, 452],
    front1: [0x17, 0x23b, 0x4d9, 84], front2: [0x18, 0x23c, 0x4d7, 106] },
  E147: { ael: [0x14, 0x31, 0x4fa, 3462] },
  E144: { ael: [0x14, 0x23a, 0x4d9, 3333], shortcut: [0x15, 0x23b, 0x4da, 3265] },
  E134: { ael: [0x14, 0x23a, 0x4d9, 3333], shortcut: [0x15, 0x25b, 0x25b, 0], custom11: [0x19, null, null, null], custom12: [0x1a, 0x5c8, 0x5cf, 9],
    vcustom1: [0x3a, 0x5ca, 0x5d1, 3341], vcustom2: [0x3b, 0x5c9, 0x5d0, 6], vcustom3: [0x3c, 0x5cb, 0x5d2, 3333], vcustom4: [0x3d, 0x5cc, 0x5d3, 84],
    vcustom5: [0x3e, 0x5cd, 0x5d4, 106] },
  E125: { zoom_up: [null, null, null, null], grip2_ok: [0x39, null, null, null], grip2_up: [0x35, 0x4f2, 0x4eb, 0x8d5],
    grip2_down: [0x36, 0x4f3, 0x4ec, 0x821], grip2_left: [0x37, 0x4f4, 0x4ed, 0x55], grip2_right: [0x38, 0x4f5, 0x4ee, 0x10], ael: [0x14, 0x23b, 0x4e0, 2253], shortcut: [0x15, 0x938, 0x938, null] },
  E130: { shortcut: [0x15, 0x938, 0x938, null], custom_key: [0xf, 0x2f, 0x2f, null] },
  E142: { shortcut: [0x15, 0xde8, 0xde8, null], custom_key: [0xf, 0x2f, 0x2f, null] },
  E140: { shortcut: [0x15, 0xde8, 0xde8, null], custom_key: [0xf, 0x2f, 0x2f, null] },
  E133: { custom_key: [0xf, 0x2f, 0x2f, null] },
  E137: { ael: [0x14, 0x23a, 0x4da, 3333], shortcut: [0x15, 0x23b, 0x4db, 3265] },
  E118: { shortcut: [0x15, 0x23b, null, 453], zoom_up: [null, null, null, null] },
  E122: { picfn_left: [null, null, null, null], picfn_right: [null, null, null, null], zoom_up: [null, null, null, null] },
  E120: { shortcut: [0x15, 0x23b, null, 15132], zoom_up: [null, null, null, null] },
  E148: { ael: [0x14, 0x7ac, 0x7ad, 69], shortcut: [0x15, 0x23b, 0x4fd, 3265] },
  // 4.7.39's rows (D by buttonMap, read at the merge of 4.7.38 and 4.7.39, 2026-12-14; not run in a session)
  E129: { zoom_up: [0x19, null, null, null] },
  E145: { zoom_up: [0x19, null, null, null] },
  E132: { zoom_up: [0x19, null, null, null] },
  E139: { ael: [0x14, 0x23a, 0x4d8, 3333], grip2_ok: [0x39, null, null, null], grip2_up: [0x35, 0x4ea, 0x4e3, 0xd0d], grip2_down: [0x36, 0x4eb, 0x4e4, 0xcc1],
    grip2_left: [0x37, 0x4ec, 0x4e5, 0x55], grip2_right: [0x38, 0x4ed, 0x4e6, 0x10] },
};

// one body, in this process: {checks, bad}
export async function bodyTests() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage } = await import('../checks/lib/env.mjs');
  const P = await import('../src/lab/play.mjs');
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const key = (e) => e.join(',');
  const static0 = new Set(P.TYPE2_KEYS.map(key));
  const image = loadImage();
  const { groups } = P.uiin_layout(image);
  P.apply_uiin_layout(image);
  const imgs = P.idle_images();
  const type2 = groups.flatMap(({ entries }, g) => entries.filter((e) => e[3] === 2).map(([b, bit, code, , pol]) => ({ g, b, bit, code, pol })));
  for (const { g, b, bit, code, pol } of type2) {
    ok(((imgs[g][b] >> bit) & 1) !== pol, `0x${code.toString(16)} (group ${g} byte ${b} bit ${bit}, polarity ${pol}) idles pressed`);
  }
  ok(type2.length === P.TYPE2_KEYS.length, `TYPE2_KEYS holds ${P.TYPE2_KEYS.length} entries, the tables ${type2.length}`);
  if (ON_LAB_MODEL) {
    const tab = new Set(type2.map(({ g, b, bit, pol }) => key([g, b, bit, pol])));
    ok(tab.size === static0.size && [...tab].every((k) => static0.has(k)), `E143: the static TYPE2_KEYS (${[...static0].join(' ')}) is not its tables' (${[...tab].join(' ')})`);
  }
  const rows = P.CONTROLS.filter((c) => c.bodykey);
  ok(rows.length === 18, `${rows.length} rows of bodykey, want 18 (ael, picfn_left, picfn_right, shortcut, ${P.BODY_KEYS.map(([id]) => id).join(', ')})`);
  for (const c of rows) {
    const held = type2.find((e) => e.code === c.bodykey);
    ok(held ? c.status === 'wired' && c.uiin?.[3] === c.bodykey && c.uiin?.[4] === 2 : c.status === 'not-wired' && c.uiin === null,
      `${c.id}: status ${c.status}, uiin ${JSON.stringify(c.uiin)}; the tables ${held ? 'hold' : 'lack'} 0x${c.bodykey.toString(16)}`);
  }
  // the rows wired on the body and the EV names its build gives their codes, against the pins (BODY_KEY_EV)
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = P.Tables.of(image), want = BODY_KEY_EV[MODEL] ?? {};
  const wired = rows.filter((c) => c.status === 'wired').map((c) => c.id);
  ok(wired.join() === Object.keys(want).join(), `the rows of bodykey wired: ${wired.join(', ') || 'none'}; pinned ${Object.keys(want).join(', ') || 'none'}`);
  for (const c of rows.filter((r) => r.status === 'wired')) {
    const ev = [0x02000000, 0x02010000].map((k) => t.ev_name((k | c.bodykey) >>> 0));
    const pin = want[c.id];
    ok(pin !== undefined && (pin === null ? ev[0] === null && ev[1] === null : ev[0] === `EV_PRESS_${pin}` && ev[1] === `EV_RELEASE_${pin}`),
      `${c.id} (0x${c.bodykey.toString(16)}): the build names ${ev.join(' / ')}, pinned ${pin}`);
  }
  // the pop-up strobe's row (bodyswitch): wired exactly on the pinned bodies, a switch at the pinned polarity whose two
  // states the build names raised and closed, and idle at state 1, closed
  const strobe = P.BY_ID.get('strobe'), pol = STROBE_POLARITY[MODEL] ?? null;
  const held = groups.flatMap(({ entries }, g) => entries.filter((e) => e[2] === P.STROBE_CODE).map((e) => [g, ...e]));
  ok(pol === null ? held.length === 0 && strobe.status === 'not-wired' && strobe.uiin === null && /0x1215 is not in /.test(strobe.reason)
    : held.length === 1 && strobe.status === 'wired' && strobe.uiin.join() === held[0].join() && held[0][4] === 1 && held[0][5] === pol,
  `strobe: ${strobe.status}, ${JSON.stringify(strobe.uiin)} (${strobe.reason}); the tables ${JSON.stringify(held)}, pinned polarity ${pol}`);
  if (held.length) ok(((imgs[held[0][0]][held[0][1]] >> held[0][2]) & 1) === 1 - pol, 'the strobe idles raised');
  ok(t.ev_name(0x02020000 | P.STROBE_CODE) === 'EV_FLASH_POPUP/EV_FLASH_POPDOWN', `0x1215: the build names ${t.ev_name(0x02020000 | P.STROBE_CODE)}`);
  // the jacks 0x1711 and 0x1712: each at the pinned polarity, idle at state 1 (empty), its readers' sense in the build
  const jackPol = JACK_POLARITY[MODEL] ?? [null, null];
  P.JACK_CODES.forEach((code, i) => {
    const e = groups.flatMap(({ entries }, g) => entries.filter((x) => x[2] === code).map((x) => [g, ...x])), what = `the jack 0x${code.toString(16)}`;
    ok(jackPol[i] === null ? e.length === 0 : e.length === 1 && e[0][4] === 1 && e[0][5] === jackPol[i], `${what}: the tables ${JSON.stringify(e)}, pinned polarity ${jackPol[i]}`);
    if (e.length !== 1) return;
    ok(((imgs[e[0][0]][e[0][1]] >> e[0][2]) & 1) === 1 - e[0][5], `${what} idles with a plug in it`);
    const [, form] = JACK_READERS[i], load = Buffer.from([0xfc, 0xcc, code & 0xff, code >> 8, 2, 2]), bytes = Buffer.from(image.buffer, image.byteOffset, image.length);
    let n = 0;
    for (let at = bytes.indexOf(load); at >= 0; at = bytes.indexOf(load, at + 1)) if (bytes[at + 6] === 0xdd && form.test(bytes.toString('hex', at + 13, at + 29))) n += 1;
    ok(n >= 1, `${what}: no reader of the form ${form} in the build`);
  });
  // the switches at rest at state 1
  const producer = groups.findIndex(({ entries }) => entries.some((e) => e[2] === 0x0501));
  for (const [code, on] of Object.entries(REST_BODIES)) {
    const e = groups.flatMap(({ entries }, g) => (g === producer ? [] : entries.filter((x) => x[2] === Number(code)).map((x) => [g, ...x]))), what = `0x${Number(code).toString(16)}`;
    ok(on.includes(MODEL) ? e.length === 1 && e[0][4] === 1 : e.length === 0, `${what}: the tables ${JSON.stringify(e)}, pinned on ${on}`);
    for (const [g, b, bit, , , p] of e) ok(((imgs[g][b] >> bit) & 1) === 1 - p, `${what} idles at state 0`);
  }
  // the controls of the grip's switch and of the E-P7's Profile Control switch, whose code is a dial on E147 and E122
  const grip = P.BY_ID.get('grip'), prof = P.BY_ID.get('profile_control'), dial = P.BY_ID.get('creative_dial'), lock = P.BY_ID.get('lock');
  ok(grip.status === (REST_BODIES[0x2001].includes(MODEL) ? 'wired' : 'not-wired'), `grip: ${grip.status} (${grip.reason})`);
  ok(prof.status === (MODEL === 'E142' ? 'wired' : 'not-wired') && (dial.status === 'wired' ? /a dial of 5 positions/ : MODEL === 'E142' ? /^null$/ : /0x1906 is not in /).test(`${prof.reason}`), `profile_control: ${prof.status} (${prof.reason})`);
  if (MODEL === 'E142') ok(dial.status === 'not-wired' && /one two-state switch on E142, not a dial \(control profile_control\)/.test(dial.reason), `creative_dial on E142: ${dial.reason}`);
  ok(lock.status === 'not-wired' && (MODEL === 'E134' ? /at its neutral position on E134/ : /are not in E1\d\d's UI_IN tables/).test(lock.reason), `lock: ${lock.reason}`);
  // /api/controls: each row's GUI messages by the build's own event map, whose indices past 106 are not E143's everywhere
  const { controlsDoc } = await import('../src/lab/playui.mjs');
  const docs = new Map(controlsDoc(t).map((c) => [c.id, c])), gui = (id) => docs.get(id).gui_names[0];
  const want9032 = t.index_msg.get(docs.get('main_dial').gui[0]) === 0x9032 && t.index_msg.get(docs.get('sub_dial').gui[0]) === 0x9031;
  ok(want9032 && gui('lever') === 'EVT_ST_CHANGE_LEVER_SW' && gui('monitor') === 'EVT_ST_CHANGE_MONITOR_LIFT' && gui('fw_2403') === 'EVT_ST_CHANGE_MONITOR_JOINT' && gui('fw_1711') === 'EVT_ST_CHANGE_EXT_HP'
    && gui('fw_3001') === 'EVT_KEY_CEC_OK' && gui('fw_0501') === 'EVT_ST_CHANGE_OUTPUT_HDMI' && [null, 'EVT_KEY_JOYSTICK_UP_ON'].includes(gui('js_up')),
  `the rows' GUI messages: ${['main_dial', 'sub_dial', 'lever', 'monitor', 'fw_2403', 'fw_1711', 'fw_3001', 'fw_0501', 'js_up'].map((id) => `${id} ${docs.get(id).gui[0]} ${gui(id)}`).join(', ')}`);
  // the vjs_ rows: wired exactly where the code entry branches on their codes and the decoder's table holds them, on the
  // pinned bodies; vjs_ok's EV names wherever wired
  const vjs = P.CONTROLS.filter((c) => c.id.startsWith('vjs_')), injected = P.uiin_inject_codes(image), branches = vjs.every((c) => injected.has(c.inject[0]));
  ok(vjs.length === 9 && branches === VJS_BRANCHES.includes(MODEL), `vjs_*: ${vjs.length} rows, the code entry ${branches ? 'branches' : 'does not branch'} on them; pinned ${VJS_BRANCHES.join(', ')}`);
  for (const c of vjs) {
    ok(VJS_BODIES.includes(MODEL) ? c.status === 'wired' && c.reason === null
      : c.status === 'not-wired' && (branches ? /is not in the joystick decoder's code table on / : /has no branch for 0x123[67] on /).test(c.reason) && c.reason.includes(MODEL), `${c.id}: ${c.status} (${c.reason})`);
  }
  if (VJS_BODIES.includes(MODEL)) {
    const ev = [0x02000000, 0x02010000].map((k) => t.ev_name((k | P.VJS_OK_CODE) >>> 0));
    ok(ev.join() === 'EV_PRESS_VERTICAL_JOYSTICK_OK_KEY,EV_RELEASE_VERTICAL_JOYSTICK_OK_KEY', `vjs_ok: the build names ${ev.join(' / ')}`);
  }
  // no type-2 key of a code that names an event on the body is left without a row (0x0000, a code-0 entry, is
  // CODE0_KEYS'; the codes of NO_ROW_YET would be open, docs/hle-gaps/4.7.md 4.7.29, 4.7.39)
  const named = new Set(P.CONTROLS.filter((c) => c.uiin).map((c) => c.uiin[3]));
  const left = [...new Set(type2.filter((e) => e.code !== 0 && !named.has(e.code) && !NO_ROW_YET.includes(e.code)).map((e) => e.code))];
  ok(left.length === 0, `type-2 keys with no row: ${left.map((x) => '0x' + x.toString(16)).join(', ')}`);
  // the button map (src/fw/buttons.mjs, at the port's places): each pinned row's button against BODY_KEY_BUTTON, every
  // wired row of bodykey pinned; every type-2 key's button index is a key id the HFW's table gives its code (the
  // HFW's level read by index, 4.7.38); the control: the lookup's place read as the getter is refused
  const { A, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { buttonMap, buttonTable, ButtonMapError } = await import('../src/fw/buttons.mjs');
  const places = { lookup: A(0x5104D084), getter: A(0x5104BD2B), xlat: A(0x60E48E60) };
  const map = buttonMap(image, places, IMAGE_BASE), pins = BODY_KEY_BUTTON[MODEL] ?? {};
  const hx = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' ? '0x' + x.toString(16) : x));
  ok(wired.every((id) => Object.hasOwn(pins, id)), `rows of bodykey wired but not in BODY_KEY_BUTTON: ${wired.filter((id) => !Object.hasOwn(pins, id)).join(', ')}`);
  for (const [id, pin] of Object.entries(pins)) {
    const c = P.BY_ID.get(id), r = c?.uiin ? map.resolve(c.uiin[3]) : null;
    const got = r && [r.index, r.row?.[0] ?? null, r.row?.length === 3 ? r.row[1] : null, r.default];
    ok(c?.status === 'wired' && hx(got) === hx(pin), `${id}: button ${hx(got)}, pinned ${hx(pin)}`);
  }
  const apart = type2.map((e) => ({ code: e.code, r: map.resolve(e.code) })).filter(({ r }) => r.index !== null && !r.keys.includes(r.index));
  ok(apart.length === 0, `button index not among the HFW's key ids: ${apart.map(({ code, r }) => `0x${code.toString(16)} ${hx(r.index)} / ${hx(r.keys)}`).join(', ')}`);
  let refused = false;
  try { buttonTable(image, places.lookup, places.lookup); } catch (e) { if (!(e instanceof ButtonMapError)) throw e; refused = true; }
  ok(refused, 'buttonTable: the lookup read as the getter is not refused');
  return { checks, bad };
}

// what a child's end says is wrong, a line each: none for status 0; a child that ended otherwise and printed nothing (one
// killed for its memory) is named by its status and signal
export function childFaults(r) {
  if (r.status === 0) return [];
  const lines = `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines : [`the child ended with status ${r.status}, signal ${r.signal}${r.error ? `, ${r.error.message}` : ''}, and printed nothing`];
}

// every body, each in a child: {checks, bad, bodies}
export async function keyIdleTests() {
  const { PORTS } = await import('../src/fw/ports.mjs');
  const bodies = ['E143', ...Object.keys(PORTS)];
  const bad = [];
  // the control: a child that kills itself, one that fails without a word, and one that ends well
  const end = (code) => childFaults(spawnSync(process.execPath, ['-e', code], { encoding: 'utf8' }));
  const ends = [end("process.kill(process.pid, 'SIGKILL')"), end('process.exit(3)'), end('')];
  if (!/signal SIGKILL/.test(ends[0].join()) || !/status 3/.test(ends[1].join()) || ends[2].length) bad.push(`control: a child's silent end is not a fault: ${JSON.stringify(ends)}`);
  for (const m of bodies) {
    const r = spawnSync(process.execPath, [SELF, '--body'], { env: { ...process.env, OM_EMU_MODEL: m }, encoding: 'utf8' });
    bad.push(...childFaults(r).map((l) => `${m}: ${l}`));
  }
  return { checks: bodies.length, bad, bodies };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--body')) {
    const r = await bodyTests();
    r.bad.forEach((x) => console.log(x));
    process.exitCode = r.bad.length ? 1 : 0;
  } else {
    const r = await keyIdleTests();
    console.log(`idle key image: ${r.checks - new Set(r.bad.map((x) => x.split(':')[0])).size}/${r.checks} bodies`);
    r.bad.forEach((x) => console.log('  ', x));
    process.exitCode = r.bad.length ? 1 : 0;
  }
}
