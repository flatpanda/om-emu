// bin/nav.mjs's session (src/lab/nav.mjs NavSession) on the body of OM_EMU_MODEL (docs/model-survey.md findings 160,
// 162, 163):
//   navSession  (firmware) a nav session in nav's default time mode (src/lab/nav.mjs NAV_TIME_DEFAULT: on but on E143)
//               on the TFT: its own GUI bring-up passes its checks, which read
//               the body's shape by rules (src/fw/facts.mjs: the GUI buffer tables' records per kind, the icon words
//               iconStores, the API object apiObject, the device records guiDevices, the tasks started); OPEN posts the
//               build's index of E143's message 0x9624 (NavSession.index_of: E143's 0x87, two lower where the event
//               map lacks E143's 107 and 108) and the GUI reaches the state the firmware names SS_MENU/ID_ST_MENU
//               (src/fw/facts.mjs menuState: 0x0b02 on the ListMenu builds, 0x1102 on the Menu_Viewer ones) in the
//               step itself, with no WAIT (E146 and E147: H-CHAINREST ran lab time through the touch driver's sleep in
//               OPEN, nav's gui_rest; on the other bodies none ran; the control: without it OPEN leaves the GUI at
//               ID_ST_MENU_ENTRY 0x0b01); the menu fields (src/lab/nav.mjs menuRecord: the Setup menu viewer's record,
//               E143's 226, E146's 227, E148's 234, E147's 232) read tab 7, page 1 of 6, row 0 after OPEN, row 1
//               after DOWN, page 2 row 0 after RIGHT; on the 15 Menu_Viewer bodies the Menu_Viewer's info record
//               (VIEWER_RECORDS, decode_viewer; finding 164) reads tab #0 row null after OPEN, tab #1 row null with
//               other labels after DOWN, tab #1 row 0 on layer 1 after RIGHT, page and pages null; there too the
//               Custom Menu's sub-tabs (finding 167): none on its tab, RIGHT and eight DOWNs read sub-tab 0 to 8 (E145
//               has eight; pages of eight, of seven on LIST_BODIES), each under a title of its own, the token
//               SUBTAB:1 comes back to sub-tab 1 and its title, LEFT leaves them; every event the lab notes at
//               GESetEvent and at the take is a message id (src/fw/facts.mjs eventSlot); the controls: the last one's record
//               with its scroll word 0 reads another place, and SUBTAB on another tab is an error; the menu's
//               texts are drawn and its frame differs from the start's (on SYNC_HELD's bodies since nav releases the
//               display sync, S-DISPSYNC); DOWN keeps the menu's state and changes the frame; MENU, MENU end at
//               the closed state 0x0104. The control, on a body whose map is shifted (OPEN's index not E143's): E143's
//               index posted as such (EV:135) does not reach the menu's state. The bring-up's body steps (model-survey
//               finding 162): on the bodies with the power task the power module's start ran (src/lab/menu.mjs
//               power_start: H-DPCINIT, S-SIOIIC on the TG-5s, H-PWRTASK), on E145, E129 and E132 lab time ran while
//               the GUI slept in POWER_ON's power-source read (H-GUISLEEP); on the bodies whose GUI waits for the connect
//               message (E118, E120) the session posted it through that gate (H-GUICONNECT, 0x9601 with lOutput 2),
//               on the other ported bodies too, without one (the TFT layout's reset, test_navlayout.mjs), on E143
//               not. Controls: without H-GUISLEEP the GUI state is 0 after the bring-up (E145, E129, E132), and
//               without power_start on the TG-5s (E129, E132; E145 reaches POWER_ON without it); without
//               H-GUICONNECT OPEN leaves the GUI at POWER_ON (E118, E120); without S-DISPSYNC's release OPEN
//               leaves the start's frame (SYNC_HELD)
//   navCli      (firmware) bin/nav.mjs without --time or --no-time: rc 0, OPEN at the menu's state, DOWN at row 1 where
//               the body has ListMenu fields (on the Menu_Viewer bodies OPEN at tab #0, DOWN at tab #1 row null), MENU,
//               MENU at 0x0104, session.json's time mode nav's default; the control on
//               the bodies that stop without time mode (NO_TIME_STOPS), --no-time: rc 1 and the stop's reason
//   node emu/test/test_nav.mjs   (with OM_EMU_MODEL=E146 etc.; exit 1 on a failure)
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// the bodies besides E143 whose nav session the test covers (bin/test.mjs runs each in a child): every ported body
// (X, 2026-11-16; E145, E129, E132, E118 and E120 since 2026-11-22, docs/model-survey.md finding 162)
export const NAV_BODIES = ['E146', 'E147', 'E144', 'E148', 'E139', 'E134', 'E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E122',
  'E145', 'E129', 'E132', 'E118', 'E120'];
// the bodies with the power task (fact power.task: src/lab/menu.mjs power_start runs), those whose GUI sleeps in its
// POWER_ON entry (H-GUISLEEP runs lab time) and those whose GUI waits for the connect message (src/lab/nav.mjs
// gui_connect)
export const POWER_BODIES = ['E144', 'E148', 'E137', 'E142', 'E140', 'E145', 'E129', 'E132'], SLEEP_BODIES = ['E145', 'E129', 'E132'];
export const CONNECT_BODIES = ['E118', 'E120'];
// the bodies whose TFT connect (H-GUICONNECT) resets the GUI's layout to 0 (test_navlayout.mjs)
export const LAYOUT0_BODIES = ['E129', 'E132'];
// the bodies whose GUI's updates are display requests of type 3 (S-DISPSYNC's kind in play, src/lab/camapp.mjs), which
// stay pending until an image sync only the application sends (X: E137's requests from 0x507d537c and E122's from
// 0x502c076a, d0 3, at the start, OPEN and DOWN; E145's from 0x506d4d35, E129's from 0x506a59ce, E132's from
// 0x506a5fde, E118's from 0x502a9201, type 3, and E120's record form from 0x5067b99e, 2026-11-22). Since 2026-11-23
// nav releases them as play's S-DISPSYNC does (src/lab/nav.mjs dispsync_release): on these bodies a release ran and
// the menu's frame follows OPEN and DOWN; the control, a session without the release, keeps the start's frame through
// OPEN (the display sync held). On the other bodies nav releases nothing
export const SYNC_HELD = ['E137', 'E142', 'E140', 'E125', 'E130', 'E133', 'E122', 'E145', 'E129', 'E132', 'E118', 'E120'];
// the bodies whose touch driver sleeps in OPEN's gesture mask set (H-CHAINREST in nav, src/lab/nav.mjs gui_rest), the
// Setup menu viewer's record of each ListMenu body (src/lab/nav.mjs menuRecord; docs/model-survey.md finding 163),
// and the bodies whose bin/nav.mjs stops without time mode (X, --no-time: H-TIMER unplaced, a timed wait in the
// bring-up or in OPEN)
export const CHAIN_BODIES = ['E146', 'E147'];
export const MENU_RECORDS = { E143: 226, E146: 227, E147: 232, E148: 234 };
// the Menu_Viewer's info record of the other 15 (src/fw/facts.mjs menuViewerRecord, src/lab/nav.mjs decode_viewer;
// docs/model-survey.md finding 164): its variable, 47 on E142 and E140, 49 on the others (D)
export const VIEWER_RECORDS = Object.fromEntries(NAV_BODIES.filter((m) => !Object.hasOwn(MENU_RECORDS, m)).map((m) => [m, ['E142', 'E140'].includes(m) ? 47 : 49]));
// the bodies whose Custom Menu lists its sub-tabs as the page's rows, not in a column (decode_viewer, finding 167)
export const LIST_BODIES = ['E122', 'E118', 'E120'];
// the last sub-tab the test walks to: the ninth, or the body's last (E145: eight, A to H, X)
const SUB_TABS = { E145: 7 };
export const NO_TIME_STOPS = ['E146', 'E147', 'E125', 'E122', 'E145', 'E129', 'E132', 'E118', 'E120'];
// the ListMenu bodies' store ids a Setup row reads (src/lab/menudata.mjs store_reads): some that an alias or a getter
// gives, and row ids that a handler of their own answers, so that a seed under them says nothing (D: the two tables of
// src/fw/facts-ui.mjs menuTables; the counts are theirs)
const STORE_READS = {
  E143: { handlers: 36, aliases: 14, reads: [], not: [3269] },
  E146: { handlers: 37, aliases: 15, reads: [773], not: [5356, 3269] },
  E147: { handlers: 39, aliases: 15, reads: [360, 1108, 774], not: [3356, 5072, 5380, 3269] },
  E148: { handlers: 39, aliases: 15, reads: [774], not: [5357, 5122, 3269] },
};
// (what --no-time says there, X: a timed wait on these three, H-TIMER's table pointer unplaced on the other six)
const TIMED_WAIT = ['E146', 'E147', 'E145'];
const OPEN_MESSAGE = 0x9624, CLOSED = 0x0104;

async function labEnv() {
  const { loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  return { rom: loadImage(), resBlock: loadBlock(), createHash, loaded: 'auto', writeOutputs: () => [null] };
}

export async function navSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO, isUnmapped } = await import('../src/fw/model.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { show } = await import('../src/util/show.mjs');
  const N = await import('../src/lab/nav.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const { words_to_rgb } = await import('../src/lab/display.mjs');
  const env = await labEnv();
  const lists = STORE_READS[MODEL];
  if (lists) {
    const M = await import('../src/lab/menudata.mjs'), { A } = await import('../src/fw/model.mjs');
    const img = new M.Image(env.rom), pages = M.tab_entry(img, MM.SETUP_TAB).pages, ids = new Set(pages.flatMap((p) => [...M.store_reads(img, p).keys()]));
    ok(A(0x6152D6C0) === A(0x6152D6B8) + 8, `${MODEL}: the custom-value handlers ${show(A(0x6152D6C0))} lie behind the group list ${show(A(0x6152D6B8))}`);
    ok(M.custom_value_handlers(img).size === lists.handlers && M.mode_alias(img).size === lists.aliases, `${MODEL}: ${M.custom_value_handlers(img).size} handlers and ${M.mode_alias(img).size} aliases, want ${lists.handlers} and ${lists.aliases}`);
    ok(lists.reads.every((v) => ids.has(v)) && !lists.not.some((v) => ids.has(v)), `${MODEL}: the Setup rows read ${show([...ids])}, want ${lists.reads} among them and none of ${lists.not}`);
    // a seed under the first id is taken, with one of its row's own values; under the row's own id it is refused
    const [read] = lists.reads, [row] = lists.not, page = pages.find((p) => M.store_reads(img, p).has(read));
    if (page !== undefined) {
      const v = M.store_reads(img, page).get(read).keys[0], refused = (id) => { try { MM.validate_seed(img, page, new Map([[id, v]])); return false; } catch (e) { return /not read through the getter/.test(e.message); } };
      ok(!refused(read) && refused(row), `${MODEL}: a seed of ${read} is ${refused(read) ? 'refused' : 'taken'}, of ${row} ${refused(row) ? 'refused' : 'taken'}`);
    }
  }
  const h4 = (v) => '0x' + v.toString(16).padStart(4, '0');
  const TIME = N.NAV_TIME_DEFAULT;          // nav's default (bin/nav.mjs without --time or --no-time)
  ok(TIME === (MODEL !== 'E143'), `${MODEL}: nav's default time mode is ${TIME}`);
  const open = () => new N.NavSession(env, { open_menu: false, png: 'none', time: TIME, device: 'tft' }).enter();
  let nav;
  try { nav = open(); } catch (e) {
    ok(false, `${MODEL}: the nav bring-up: ${e.message.slice(0, 400)}`);
    return { checks, bad };
  }
  const digest = () => createHash('sha256').update(words_to_rgb(nav.lab.compose('tft').words)).digest('hex');
  const colours = () => {                 // the distinct colours of the TFT frame
    const rgb = words_to_rgb(nav.lab.compose('tft').words), seen = new Set();
    for (let i = 0; i + 2 < rgb.length; i += 3) seen.add(rgb[i] << 16 | rgb[i + 1] << 8 | rgb[i + 2]);
    return seen.size;
  };
  const shifted = nav.index_of(N.OPEN) !== N.OPEN;
  let released = null;                    // the menu's frame after OPEN (S-DISPSYNC's release run)
  try {
    ok(nav.lab.state() === MM.STATE_POWER_ON, `${MODEL}: the bring-up ends at POWER_ON (${h4(nav.lab.state())})`);
    const power = POWER_BODIES.includes(MODEL), sleep = SLEEP_BODIES.includes(MODEL), connect = CONNECT_BODIES.includes(MODEL), ps = nav.lab.power_started;
    ok(power ? ps !== null && ps.tid > 0 && ps.dpc === true && (ps.sio !== null) === !!MODEL_INFO.sio_devices : ps === null,
      `${MODEL}: the power module's start ${power ? 'ran' : 'did not run'} (${show(ps && { dpc: ps.dpc, sio: ps.sio?.labels ?? null, tid: ps.tid })})`);
    ok(sleep ? nav.lab.gui_sleep_ms > 0 : nav.lab.gui_sleep_ms === 0, `${MODEL}: H-GUISLEEP ${sleep ? 'ran lab time' : 'ran none'} (${nav.lab.gui_sleep_ms} ms)`);
    // since 2026-11-24 every ported body's session posts it on the TFT (the layout's reset, test_navlayout.mjs); the
    // gate is E118's and E120's only; E143's session posts none
    const lab_model = MODEL === 'E143', gc = nav.gui_connected;
    ok(lab_model ? gc === null : gc?.message === '0x9601' && gc.loutput === 2 && gc.gate === connect,
      `${MODEL}: H-GUICONNECT ${lab_model ? 'did not run' : `posted 0x9601 with lOutput 2${connect ? ' through the GUI\'s gate' : ''}`} (${show(gc)})`);
    ok(nav.lab.state_names.get(MM.STATE_MENU) === 'SS_MENU/ID_ST_MENU', `${MODEL}: STATE_MENU ${h4(MM.STATE_MENU)} is named ${nav.lab.state_names.get(MM.STATE_MENU)}`);
    const start = digest();
    const r = nav.step('OPEN'), chain = CHAIN_BODIES.includes(MODEL);
    ok(r.messages.length === 1 && r.messages[0] === h4(OPEN_MESSAGE), `${MODEL}: OPEN posts message ${h4(OPEN_MESSAGE)} (index ${r.indices}, ${r.messages})`);
    ok(r.state.gui === h4(MM.STATE_MENU) && nav.lab.state() === MM.STATE_MENU, `${MODEL}: OPEN reaches the menu's state ${h4(MM.STATE_MENU)} in its step (${r.state.gui} ${r.state.gui_name})`);
    ok(chain ? r.chain_rest?.length > 0 && r.chain_rest.every((x) => x.slices > 0 && x.ns > 0) && nav.gui_rests.length > 0 : nav.gui_rests.length === 0 && r.chain_rest === undefined,
      `${MODEL}: H-CHAINREST ${chain ? 'ran lab time through the touch driver\'s sleep in OPEN' : 'ran none'} (${show(r.chain_rest ?? null)})`);
    // the menu fields: the Setup menu viewer's record by rule (menuRecord), tab 7 page 1/6 row 0 after OPEN
    // on the Menu_Viewer bodies the Menu_Viewer's info record (decode_viewer): OPEN at the tab column's first tab
    // (Shooting Menu 1), the cursor on the tab column (row null, layer 0), DOWN at the second tab with other labels,
    // RIGHT into its rows (row 0, layer 1) on the same tab; page and pages null (none in the record)
    const want = MENU_RECORDS[MODEL] ?? null, viewer = VIEWER_RECORDS[MODEL] ?? null, mr = nav.lab.menu_record, m0 = r.state.menu;
    ok(viewer !== null ? mr?.kind === 'viewer' && mr.id === viewer : (mr?.id ?? null) === want && mr?.kind === undefined,
      `${MODEL}: the menu viewer's record is ${viewer !== null ? `the Menu_Viewer's, variable ${viewer}` : want === null ? 'none' : `variable ${want}`} (${show(mr && { kind: mr.kind ?? null, id: mr.id, size: mr.size })})`);
    const vf = (m) => m && { tab: m.tab_index, page: m.page, pages: m.pages, row: m.cursor_row, rows: m.rows, layer: m.layer };
    if (viewer !== null) {
      ok(m0?.tab_index === 0 && m0.tab_id === null && m0.page === null && m0.pages === null && m0.cursor_row === null && m0.layer === 0 && m0.rows > 0 && r.state.screen === 'unknown',
        `${MODEL}: OPEN's menu fields read tab #0 row null on layer 0 (${show(vf(m0))}, ${r.state.screen})`);
    } else ok(want === null ? m0 === undefined && r.state.screen === 'unknown' : m0?.tab_id === MM.SETUP_TAB && m0.page === 1 && m0.pages === 6 && m0.cursor_row === 0 && m0.rows > 0 && r.state.screen === 'page',
      `${MODEL}: OPEN's menu fields ${want === null ? 'are null' : 'read tab 7 page 1/6 row 0'} (${show(m0 && { tab: m0.tab_id, page: m0.page, pages: m0.pages, row: m0.cursor_row, rows: m0.rows })}, ${r.state.screen})`);
    const menu = released = digest(), held = SYNC_HELD.includes(MODEL);
    ok(r.texts.length > 0 || nav.steps.slice(1).some((x) => x.texts.length), `${MODEL}: the menu's open draws its texts`);
    ok(menu !== start && colours() > 2, `${MODEL}: the menu's frame differs from the start's and is drawn (${colours()} colours)`);
    const d = nav.step('DOWN');
    ok(d.state.gui === h4(MM.STATE_MENU) && d.texts.length > 0 && digest() !== menu, `${MODEL}: DOWN keeps the menu's state, draws, and changes the frame (${d.state.gui})`);
    if (viewer !== null) {
      const g = nav.step('RIGHT'), md = d.state.menu, mg = g.state.menu;
      ok(md?.tab_index === 1 && md.cursor_row === null && md.layer === 0 && show(md.labels) !== show(m0?.labels) && mg?.tab_index === 1 && mg.cursor_row === 0 && mg.layer === 1,
        `${MODEL}: the menu fields follow DOWN (${show(vf(md))}, other labels) and RIGHT (${show(vf(mg))})`);
      // the Custom Menu's sub-tabs: its tab by its title, RIGHT and eight DOWNs, SUBTAB back
      const list = LIST_BODIES.includes(MODEL), n = list ? 7 : 8, last = SUB_TABS[MODEL] ?? 8;
      let t = nav.step('LEFT');
      for (let k = 0; k < 6 && !t.texts.includes('Custom Menu'); k++) t = nav.step('DOWN');
      ok(t.texts.includes('Custom Menu') && t.state.menu.sub_tab === null && t.state.menu.layer === 0, `${MODEL}: the Custom Menu's tab reads no sub-tab (tab #${t.state.menu.tab_index}, ${show(t.state.menu.sub_tab)})`);
      // what names the sub-tab on the screen: the title (A1. AF/MF), or in the list the row's label record
      const name = (x) => (list ? show(x.state.menu.sub_tab === null ? null : [x.state.menu.sub_page, x.state.menu.cursor_row]) : x.texts.find((y) => /^[A-Z][0-9]?\. /.test(y)));
      const seen = [nav.step('RIGHT')];
      for (let k = 1; k <= last; k++) seen.push(nav.step('DOWN'));
      ok(seen.every((x, k) => x.state.menu.sub_tab === k && x.state.menu.sub_page === Math.floor(k / n) && x.state.menu.layer === 1 && x.state.menu.cursor_row === (list ? k % n : null)),
        `${MODEL}: RIGHT and ${last} DOWNs read sub-tabs 0 to ${last} (${show(seen.map((x) => [x.state.menu.sub_tab, x.state.menu.sub_page, x.state.menu.cursor_row]))})`);
      const names = seen.map(name);
      ok(!names.includes(undefined) && new Set(names).size === last + 1 && (list || names[0].startsWith('A')), `${MODEL}: each sub-tab has a name of its own (${show(names)})`);
      const raw = nav.lab.var226.slice(), v = nav.lab.menu_record.viewer;
      raw.fill(0, v.sub.scroll, v.sub.scroll + 2);
      ok(N.decode_viewer(raw, v).sub_tab !== last, `${MODEL}: control: sub-tab ${last}'s record with its scroll word 0 reads ${N.decode_viewer(raw, v).sub_tab}`);
      const back = nav.step('SUBTAB:1'), drawn = back.texts.filter((y) => /^[A-Z][0-9]?\. /.test(y));
      ok(back.state.menu.sub_tab === 1 && back.indices.length === 2 * (last - 1) && (list || drawn[drawn.length - 1] === names[1]), `${MODEL}: SUBTAB:1 comes back to sub-tab 1 (${show([back.state.menu.sub_tab, back.indices.length, drawn])})`);
      const left = nav.step('LEFT'), other = nav.step('UP');
      let refused = null;
      try { nav.step('SUBTAB:0'); } catch (e) { refused = e.message; }
      ok(left.state.menu.sub_tab === null && other.state.menu.sub_tab === null && /SUBTAB:0: RIGHT reads sub-tab null/.test(refused ?? ''), `${MODEL}: LEFT leaves the sub-tabs; control: SUBTAB on tab #${other.state.menu.tab_index} is refused (${refused?.slice(0, 120)})`);
    } else if (want !== null) {
      const g = nav.step('RIGHT'), md = d.state.menu, mg = g.state.menu;
      ok(md?.page === 1 && md.cursor_row === 1 && mg?.tab_id === MM.SETUP_TAB && mg.page === 2 && mg.cursor_row === 0 && show(mg.labels) !== show(md.labels),
        `${MODEL}: the menu fields follow DOWN (row ${md?.cursor_row}) and RIGHT (page ${mg?.page} row ${mg?.cursor_row}, other labels)`);
    }
    const rel = nav.dispsync_released;
    ok(held ? rel.length > 0 && nav.steps.some((x) => x.dispsync?.length) : rel.length === 0,
      `${MODEL}: S-DISPSYNC ${held ? 'released the GUI\'s synced updates' : 'released nothing'} (${show(rel.slice(0, 6))})`);
    // the finder: on VSC kind 3 no resend of the palettes runs (H-RESEND, play.mjs too), and the switch ends; the way back,
    // whose open waits for the touch task, is refused by name with the finder still shown
    if (MODEL === 'E118') {
      const x = nav.step('SWITCH:evf'), c = nav.lab.compose('evf');
      ok(nav.device === 'evf' && c.status === 'NONE' && new Set(c.words).size > 1 && x.resend.length === 0, `${MODEL}: SWITCH:evf: ${show([nav.device, c.status, new Set(c.words).size, x.resend])}`);
      let back = null;
      try { nav.step('SWITCH:tft'); } catch (e) { back = e.message; }
      ok(/SWITCH:tft: .*S-TPSEND/.test(back ?? '') && nav.device === 'evf' && nav.lab.device === 'evf', `${MODEL}: SWITCH:tft is refused (${back}), the display ${nav.lab.device}`);
    }
    nav.step('MENU');
    if (nav.lab.state() !== CLOSED) nav.step('MENU');
    ok(nav.lab.state() === CLOSED, `${MODEL}: MENU, MENU close the menu (${h4(nav.lab.state())})`);
    // the events noted at GESetEvent (its caller's frame: src/fw/facts.mjs eventSlot) and at the GUI task's take
    const noted = nav.lab.events.filter(([k]) => k === 'set' || k === 'take'), odd = noted.filter(([, id]) => !/^0x[0-9a-f]{4}$/.test(id));
    ok(noted.length > 0 && odd.length === 0, `${MODEL}: every event set and taken is a message id (${noted.length}, not one: ${show(odd.slice(0, 4))})`);
    // S-RPC's origins (menu.mjs RPC_ORIGINS): at each placed site the call whose length gives its return (`call (aN)` 2
    // bytes, `call d32` 7), and every mark a call left was taken at that return
    const calls = MM.RPC_ORIGINS.filter(([, [site]]) => !isUnmapped(site)).map(([label, [site, length]]) => {
      const [b0, b1] = nav.lab.sim.read(runtime(site), 2), is = b0 === 0xf0 && (b1 & 0xfc) === 0xf0 ? 2 : b0 === 0xdd ? 7 : null;
      return { label, site: site.toString(16), length, is };
    });
    ok(calls.every((c) => c.is === c.length) && nav.lab.markers.length === 0, `${MODEL}: S-RPC's origins are calls of their lengths, no mark is left (${JSON.stringify(calls)}, ${show(nav.lab.markers)})`);
  } catch (e) {
    ok(false, `${MODEL}: ${e.message.slice(0, 600)}`);
  } finally { nav.close(); }
  // the control: E143's index posted as such on a shifted map is another message and does not open the menu
  if (shifted) {
    const c = open();
    try {
      const r = c.step(`EV:${N.OPEN}`);
      if (c.lab.time_mode) c.step('WAIT:1000');             // nothing late either: lab time runs on
      ok(r.messages[0] !== h4(OPEN_MESSAGE) && c.lab.state() !== MM.STATE_MENU, `${MODEL}: control: E143's index ${N.OPEN} posts ${r.messages[0]} and does not open the menu (${h4(c.lab.state())})`);
    } catch (e) {
      ok(false, `${MODEL}: control: ${e.message.slice(0, 600)}`);
    } finally { c.close(); }
  }
  // the controls of the body steps: without power_start the GUI's POWER_ON entry is not done (its caller word unset,
  // state 0); without H-GUICONNECT the GUI's gate drops OPEN
  const bare = (what, lab) => {
    class BareSession extends N.NavSession { static lab_class = lab; }
    let msg = null;
    try { new BareSession(env, { open_menu: false, png: 'none', time: TIME, device: 'tft' }).enter().close(); } catch (e) { msg = e.message; }
    ok(msg !== null && msg.includes('GUI state 0x0000'), `${MODEL}: control: without ${what} the bring-up ends at GUI state 0 (${msg?.slice(0, 200)})`);
  };
  if (SLEEP_BODIES.includes(MODEL)) bare('H-GUISLEEP', class extends N.NavLab { gui_sleep() { this.gui_sleep_ms = 0; } });
  if (SLEEP_BODIES.includes(MODEL) && MODEL_INFO.sio_devices) bare('the power module\'s start', class extends N.NavLab { power_start() { this.power_started = null; } });
  // the control of the release: without it the GUI's synced updates stay pending, and OPEN leaves the start's frame.
  // On the TG-5s the connect (H-GUICONNECT, since 2026-11-24) programs the OSD planes on the GUI's buffers (X: CTRL3
  // 8 -> 0x48, the three planes' bases written, which without it only the release's image sync wrote), so there the
  // held OPEN shows the menu's bitmaps with the tab icons' colours not yet updated: the frame is neither the start's
  // nor the released one
  if (SYNC_HELD.includes(MODEL)) {
    class Held extends N.NavSession { dispsync_install() { this.dispsync = null; } }
    const c = new Held(env, { open_menu: false, png: 'none', time: TIME, device: 'tft' }).enter();
    try {
      const frame = () => createHash('sha256').update(words_to_rgb(c.lab.compose('tft').words)).digest('hex');
      const start = frame(), planes = LAYOUT0_BODIES.includes(MODEL);
      c.step('OPEN');
      const f = frame();
      ok(c.lab.state() === MM.STATE_MENU && f !== released && (planes ? f !== start : f === start),
        `${MODEL}: control: without S-DISPSYNC the menu opens (${h4(c.lab.state())}) and the frame ${planes ? 'is neither the start\'s nor the released one' : 'stays the start\'s'}`);
    } catch (e) {
      ok(false, `${MODEL}: control (S-DISPSYNC): ${e.message.slice(0, 600)}`);
    } finally { c.close(); }
  }
  if (CONNECT_BODIES.includes(MODEL)) {
    class Unconnected extends N.NavSession { gui_connect() { this.gui_connected = null; } }
    const c = new Unconnected(env, { open_menu: false, png: 'none', time: TIME, device: 'tft' }).enter();
    try {
      c.step('OPEN');
      ok(c.lab.state() === MM.STATE_POWER_ON, `${MODEL}: control: without H-GUICONNECT OPEN leaves the GUI at POWER_ON (${h4(c.lab.state())})`);
    } catch (e) {
      ok(false, `${MODEL}: control (H-GUICONNECT): ${e.message.slice(0, 600)}`);
    } finally { c.close(); }
  }
  // the control of H-CHAINREST: without nav's rest OPEN leaves the GUI asleep in the gesture mask's set, at
  // ID_ST_MENU_ENTRY
  if (CHAIN_BODIES.includes(MODEL)) {
    class Unrested extends N.NavSession { gui_rest() { return null; } }
    const c = new Unrested(env, { open_menu: false, png: 'none', time: TIME, device: 'tft' }).enter();
    try {
      const r = c.step('OPEN'), entry = [...c.lab.state_names].find(([, n]) => n === 'SS_MENU/ID_ST_MENU_ENTRY')?.[0];
      ok(entry !== undefined && c.lab.state() === entry && c.lab.nk.timed_waiters().includes(c.lab.gui_tid),
        `${MODEL}: control: without H-CHAINREST OPEN leaves the GUI asleep at ID_ST_MENU_ENTRY (${r.state.gui} ${r.state.gui_name})`);
    } catch (e) {
      ok(false, `${MODEL}: control (H-CHAINREST): ${e.message.slice(0, 600)}`);
    } finally { c.close(); }
  }
  return { checks, bad };
}

// bin/nav.mjs as a user runs it, without --time or --no-time (and the control: --no-time on NO_TIME_STOPS)
export async function navCli() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const MM = await import('../src/lab/menu.mjs');
  const N = await import('../src/lab/nav.mjs');
  const bin = new URL('../bin/nav.mjs', import.meta.url).pathname, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-navcli-'));
  const h4 = (v) => '0x' + v.toString(16).padStart(4, '0');
  const run = (flags, out) => spawnSync(process.execPath, [bin, '--model', MODEL, '--png', 'none', '--out', path.join(tmp, out), ...flags, 'DOWN MENU MENU'],
    { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 600000 });
  try {
    const r = run([], 'default'), lines = r.stdout.split('\n');
    let doc = null;
    try { doc = JSON.parse(fs.readFileSync(path.join(tmp, 'default', 'session.json'), 'utf8')); } catch { /* checked below */ }
    const rows = MENU_RECORDS[MODEL] !== undefined, viewer = VIEWER_RECORDS[MODEL] !== undefined;
    ok(r.status === 0 && lines.some((l) => l.startsWith(`00 OPEN       0x0102 -> ${h4(MM.STATE_MENU)} SS_MENU/ID_ST_MENU:`) && (!viewer || l.includes(' tab #0 ')))
      && lines.some((l) => l.startsWith('01 DOWN') && l.includes(rows ? 'row 1;' : 'row null;') && (!viewer || l.includes(' tab #1 '))) && lines.some((l) => l.startsWith('03 MENU') && l.includes(`-> ${h4(N.STATE_CLOSED)}`)),
      `${MODEL}: bin/nav.mjs without --time: rc ${r.status}, ${lines.filter((l) => /^0[0-3] /.test(l)).map((l) => l.slice(0, 90)).join(' | ')} ${r.stderr.slice(-400)}`);
    ok(doc !== null && (doc.time !== null) === N.NAV_TIME_DEFAULT && !doc.error, `${MODEL}: its session.json has time mode ${N.NAV_TIME_DEFAULT} (time ${doc && (doc.time === null ? 'null' : 'set')}, error ${doc?.error?.slice(0, 200)})`);
    if (NO_TIME_STOPS.includes(MODEL)) {
      const c = run(['--no-time'], 'no-time');
      const why = TIMED_WAIT.includes(MODEL) ? /in a timed wait .*time model needed/ : /H-TIMER: the E143 address 0xa32ca47c has no place in/;
      ok(c.status === 1 && why.test(c.stderr), `${MODEL}: control: bin/nav.mjs --no-time stops for want of time mode (rc ${c.status}, ${(c.stderr.match(/(error|Error): .{0,160}/) ?? [c.stderr.slice(-200)])[0]})`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await navSession(), c = await navCli();
  console.log(`nav session: ${r.checks - r.bad.length}/${r.checks}, bin/nav.mjs ${c.checks - c.bad.length}/${c.checks}`);
  [...r.bad, ...c.bad].forEach((x) => console.log('  ', x));
  process.exit(r.bad.length || c.bad.length ? 1 : 0);
}
