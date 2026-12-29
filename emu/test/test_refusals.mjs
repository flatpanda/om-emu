// Places where a session stopped, or froze, at something a user can press or set, and goes on now (docs/hle-gaps/4.3.md
// 4.3.124): a script of bin/session.mjs's tokens each on a blank camera, what has to be there at its end, and a mutant
// that brings the old stop back.
//   refusalUnits    (firmware-free) which slot's media state counts for a release, against the reading of E143's
//                   0x50aca597 written out here for every save mode, slot and pair of states; every case has a body
//   refusalSession  (firmware) the cases of the body of OM_EMU_MODEL, or those named
//     nocard*  two S2 without a card and one with it: two replies without a picture, no record request, then one file.
//              nocard-view: the rec view is drawn all the same; nocard-series: a sequential drive's frames;
//              nocard-pulled: the card pulled in the exposure; view-slot2, view-dual*: the rec view where the application
//              names the second slot (the form's bit 0x8000; its control recview-second), -detail with INFO at Detail. Control: the reply held back, as it was: the second S2
//              stops the session (on E144 no request comes at it)
//     dual*    with one card, the save modes 2 and 4 (the arrow down) make no file, 3 and 5 one a press. Control: the
//              picture recorded on the one card: a file the application asked nobody for
//     unplug*  the USB cable pulled out twice with the power lever on: the application's power-off, which the firmware
//              declines, and the session goes on. Control: the power-off's stand-ins not armed
//     mode-*   LV on the ART and SCN selections and in Live Guide, there and back; dial-lv: in the step after E137's mode
//              dial; info-lv: on E120's panel 27; animation, early-lv: under control camapp 3. Controls by their mutants
//   node emu/test/test_refusals.mjs [--units] [--session [CASE...]]       (OM_EMU_MODEL for the session)
import { SdCard, SectorStore } from '../src/lab/sdcard.mjs';
import { MEDIA_NO_MOUNT, MEDIA_NOT_PRESENT, MEDIA_OK } from '../src/lab/media.mjs';
import { partNamed } from './testrun.mjs';

const J = JSON.stringify;
const LATER = ['E143', 'E146', 'E147'];
const FORM_AT = 84;                                                                  // RECVIEW_REQUEST.form_at, on the three later bodies
const DRIVE = 3265, SEQUENTIAL = 11, REC_VIEW = 19;
const SHOOT = 'SS_COMMON/ID_ST_CA_REQ_DISP';
const PRESS = ['s2', 'wait:900'], BURST = ['s1:down', 's2:down', 'wait:600', 's2:up', 's1:up', 'wait:1500'];
const bare = (x) => x.log(/a release without a card, no picture/);
const held = /while the take-picture request of token 0x[0-9a-f]+ is still open/;

// A card for card:in:2, out of its slot: a copy of the first slot's, which the firmware has formatted
const second = (storage) => { const card = new SdCard({ sectors: storage.card.sectors, data: new SectorStore(storage.card.data) }); card.remove(); storage.put_card(card); };

// models: the bodies; camapp: that of a body before the OM-1 ('3' by default; null: the body's own); open: openSession's options; tokens (set:ID=V: a setting's record by its value, save=V: the body's
// save mode); mutant; check(x):
// [[holds, what]...], x: {stop, step, app, s, files, log(re) the count of the application's log lines, at: after each token}
export const CASES = {
  nocard: { models: [...LATER, 'E144'], open: { noCard: true }, tokens: [...PRESS, ...PRESS, 'card:in', 'wait:1500', ...PRESS, 'play'],
    check: (x) => [[x.stop === null && x.app.takepic_replies === 3 && bare(x) === 2 && x.files.length === 1 && x.app.images.length === 1 && /^SS_PLAY_SINGLE/.test(x.gui),
      'two S2 without a card pass with no picture, the third with the card makes the one file, and PLAY shows it'],
    [x.asks.join() === '0,0,0,0,0,0,1,1,1', `one record request, the third S2's: ${x.asks}`]] },
  'nocard-held': { models: ['E143'], open: { noCard: true }, mutant: 'cardless-held', tokens: [...PRESS, ...PRESS],
    check: (x) => [[x.step === 2 && held.test(x.stop ?? ''), 'the reply held back: the second S2 stops']] },
  'nocard-held-old': { models: ['E144'], open: { noCard: true }, mutant: 'cardless-held', tokens: [...PRESS, ...PRESS],
    check: (x) => [[x.stop === null && x.app.takepic_replies === 0 && x.app.takepic_held !== null && x.log(/cmd 11 /) === 1, 'the reply held back: the second S2 asks for no picture']] },
  'nocard-view': { models: ['E143'], open: { noCard: true }, tokens: [`SET:${REC_VIEW}=5`, 's2', 'wait:1500', 's2', 'wait:1500'],
    check: (x) => [[x.stop === null && x.app.recview_images === 2 && x.app.views.size <= 2 && x.files.length === 0, `the rec view shows each capture, of which one is kept (${x.app.recview_images} images, ${x.app.views.size} views)`]] },
  // the second slot named in the rec view's request: [the tokens before the last two S2, the forms of their requests, the
  // pictures recorded]. (In the modes 2 and 3 the second request is without the bit: why is not read)
  ...Object.fromEntries(Object.entries({ slot2: [['SET:1130=1'], '8000,8000', 0], dual2: [['SET:1129=2', 'card:out', 'wait:500'], '8000,0', 0], dual3: [['SET:1129=3', 'card:out', 'wait:500'], '8000,0', 0],
    'slot2-card': [['card:in:2', 'wait:3000', 'SET:1130=1'], '8000,8000', 2], 'slot2-detail': [['s2', 'wait:1500', 'play', 'wait:500', 'info', 'wait:500', 'play', 'wait:500', 'SET:1130=1'], '8001,8001', 1] })
    .map(([name, [before, forms, taken]]) => [`view-${name}`, { models: ['E143', 'E146'], tokens: [`SET:${REC_VIEW}=5`, ...before, 's2', 'wait:1500', 's2', 'wait:1500'],
      ...(name === 'slot2-card' && { before: (x) => second(x.s.storage) }),
      check: (x) => [[x.stop === null && x.forms.length >= 2 && x.app.recview_images === x.forms.length && x.app.takepic_replies === x.forms.length && x.app.images.length === taken && bare(x) === x.forms.length - taken,
        `the rec view shows every capture: ${x.app.recview_images} images of ${x.forms.length} requests, ${x.app.images.length} pictures recorded`],
      [x.forms.slice(-2).map((f) => f.toString(16)).join() === forms, `the last two requests' forms ${forms}: ${x.forms.map((f) => f.toString(16))}`]] }])),
  'view-slot2-unread': { models: ['E143', 'E146'], mutant: 'recview-second', tokens: [`SET:${REC_VIEW}=5`, 'SET:1130=1', 's2'],
    check: (x) => [[x.step === 2 && /format bits 0x8000 /.test(x.stop ?? ''), 'the bit refused: the first S2 stops']] },
  'nocard-series': { models: ['E143', 'E144'], open: { noCard: true }, tokens: [`set:${DRIVE}=${SEQUENTIAL}`, 'wait:300', ...BURST, 'card:in', 'wait:1500', ...BURST],
    check: (x) => [[x.stop === null && bare(x) >= 3 && x.app.images.length >= 3 && x.files.length === x.app.images.length && x.app.takepic_held === null, `a sequential drive: ${bare(x)} frames without a card, ${x.files.length} files with it`]] },
  'nocard-pulled': { models: ['E143'], tokens: ['wait:1000', 's1:down', 's2:down', 'card:out', 's2:up', 's1:up', 'wait:900', ...PRESS, 'card:in', 'wait:1500', ...PRESS],
    check: (x) => [[x.stop === null && bare(x) >= 2 && x.files.length === 1 && x.app.takepic_held === null, 'the card pulled in the exposure: no picture of it, and one after the card is in']] },
  'dual-down': { models: ['E143', 'E146'], tokens: ['save=4', ...PRESS, ...PRESS, 'save=2', ...PRESS],
    check: (x) => [[x.stop === null && x.app.takepic_replies === 3 && bare(x) === 3 && x.files.length === 0 && x.sent === 0, 'one card, Dual Same and Dual Independent with the arrow down: three S2, no file, no record request']] },
  'dual-up': { models: ['E143'], tokens: ['save=5', ...PRESS, 'save=3', ...PRESS],
    check: (x) => [[x.stop === null && x.app.takepic_replies === 2 && bare(x) === 0 && x.files.length === 2 && x.sent === 2, 'one card, the arrow up: two S2, two files, two record requests']] },
  'dual-recorded': { models: ['E143'], mutant: 'dual-one-card', tokens: ['save=4', ...PRESS],
    check: (x) => [[x.stop === null && x.files.length === 1 && x.sent === 0, 'the picture recorded with the arrow down: a file nobody asked for']] },
  // the cable of a computer in its own modes (--usb host), out with the lever on
  unplug: { models: LATER, open: { usb: 'host' }, tokens: ['usb:plug', 'wait:2000', 'usb:unplug', ...PRESS, 'usb:plug', 'wait:2000', 'usb:unplug', 'play'],
    check: (x) => [[x.stop === null && x.shutdowns === 2 && x.files.length === 1 && x.guis[2][1] === SHOOT && /^SS_PLAY_SINGLE/.test(x.gui), `two unplugs the application answers with a power-off (${x.shutdowns}) the firmware declines, a picture between them, and playback`]] },
  'unplug-bare': { models: ['E143'], open: { usb: 'host' }, mutant: 'unplug-bare', tokens: ['usb:plug', 'wait:2000', 'usb:unplug'],
    check: (x) => [[x.step === 2 && /S-FLASHSAVE/.test(x.stop ?? ''), 'the power-off\'s stand-ins not armed: the settings\' save stops']] },
  // the display changed where the GUI takes no connect message (H-MODEEND), and back
  ...Object.fromEntries([['art', { E118: 5, E120: 1, E125: 3, E137: 2, E144: 2, E148: 2 }, 'ART_SELECT_MODE_START', 0x9735],
    ['scn', { E118: 6, E120: 2, E137: 3, E144: 3 }, 'SCN_(SELECT|TOP)_MODE_START', 0x9736], ['guide', { E122: 1 }, 'LV_GUIDE_TOP_CAMERA_CTRL', 0x9734]]
    .flatMap(([kind, dial, screen, event]) => Object.entries(dial).map(([m, n]) => [`mode-${kind}-${m}`, { models: [m], camapp: null,
      tokens: kind === 'guide' ? ['switch:mode_dial+1', 'ok', 'lv', 'wait:300', 'lv', ...PRESS] : [`switch:mode_dial=${n}`, 'wait:2500', 'lv', 'wait:300', 'lv', ...PRESS],
      check: (x) => [[x.stop === null && new RegExp(`^SS_MENU_LV/ID_ST_${screen}`).test(x.guis[1][1]) && J(x.guis[2].slice(1)) === J([SHOOT, 10, 'evf']) && J(x.guis[4].slice(1)) === J([SHOOT, 10, 'tft'])
        && x.files.length === 1 && x.used.includes('H-MODEEND') && x.ends.join() === `0x${event.toString(16)}`, `LV ends the ${kind} screen with 0x${event.toString(16)} and shows the shooting screen on the finder`]] }]))),
  'mode-unended': { models: ['E144'], camapp: null, mutant: 'no-mode-end', tokens: ['switch:mode_dial=2', 'wait:2500', 'lv'],
    check: (x) => [[x.step === 2 && /ConnectChangePlay did not run/.test(x.stop ?? '') && !x.used.includes('H-MODEEND'), 'the event left out: LV stops']] },
  // LV in the step after a turn of E137's mode dial (H-CHAINREST in connect)
  'dial-lv': { models: ['E137'], camapp: null, tokens: ['switch:mode_dial=0', 'lv', 'lv', ...PRESS],
    check: (x) => [[x.stop === null && x.guis[1][3] === 'evf' && x.guis[2][3] === 'tft' && x.files.length === 1, 'LV right after the dial, and back']] },
  'dial-lv-unrested': { models: ['E137'], camapp: null, mutant: 'no-chain-rest', tokens: ['switch:mode_dial=0', 'lv'],
    check: (x) => [[x.step === 1 && /on evf: SetConnectState \[\]/.test(x.stop ?? ''), 'no lab time for the output change: LV stops']] },
  'dial-movie-lv': { models: ['E137'], camapp: null, tokens: ['switch:mode_dial=1', 'lv', 'wait:300', 'lv'],
    check: (x) => [[x.stop === null && J(x.guis[0].slice(1)) === J([SHOOT, 10, 'tft']) && J(x.guis[1].slice(1)) === J([SHOOT, 11, 'evf']) && x.guis[3][3] === 'tft', 'LV right after the dial to Movie: the movie\'s panel']] },
  'dial-movie-unheld': { models: ['E137'], camapp: null, mutant: 'dial-unheld', tokens: ['switch:mode_dial=1', 'lv'],
    check: (x) => [[x.step === 1 && /the re-entry landed on GUI state 0x0108 panel 11/.test(x.stop ?? ''), 'the movie\'s panel not accepted: LV stops']] },
  // a turn of a dial closes the screen of the mode's name, which does not read the counter
  'dial-name': { models: ['E118', 'E130', 'E140', 'E142'], camapp: null, tokens: ['switch:mode_dial+1', 'main_dial:+1', 'wait:300', 'main_dial:+1'],
    check: (x) => [[x.stop === null && x.guis[0][1] === 'SS_COMMON/ID_ST_CA_REQ_DISP_RES' && J(x.guis[1].slice(1)) === J([SHOOT, 10, 'tft']), 'a dial at the mode\'s name: taken, the shooting screen']] },
  'dial-name-unread': { models: ['E130'], camapp: null, mutant: 'dial-named', tokens: ['switch:mode_dial+1', 'main_dial:+1'],
    check: (x) => [[x.step === 1 && /did not read the counter word/.test(x.stop ?? ''), 'without it: the input not taken']] },
  // LV on E120's screen of the |o| button (panel 27)
  'info-lv': { models: ['E120'], camapp: null, tokens: ['lvkey', 'lv', 'lv', ...PRESS],
    check: (x) => [[x.stop === null && x.guis[0][2] === 27 && x.guis[1][2] === 10 && x.guis[1][3] === 'evf' && x.guis[2][2] === 27 && x.files.length === 1, 'LV from panel 27 ends on panel 10, and back on 27']] },
  'info-lv-unheld': { models: ['E120'], camapp: null, mutant: 'info-unheld', tokens: ['lvkey', 'lv'],
    check: (x) => [[x.step === 1 && /the re-entry landed on GUI state 0x0108 panel 10/.test(x.stop ?? ''), 'panel 10 not accepted: LV stops']] },
  // control camapp 3: a GUI animation's end, which the firmware's effect tasks post (H-EFFECTSTART), and LV soon after
  // the start
  animation: { models: ['E130', 'E140', 'E142', 'E137'], tokens: (m) => [m === 'E137' ? 'shortcut' : 'right', 'wait:300', 's1', 'wait:300'],
    check: (x) => [[x.stop === null && x.guis[1][1] === 'SS_REC/ID_ST_SETVAL' && x.gui === SHOOT && !x.used.includes('S-ANIMATION') && x.used.includes('H-EFFECTSTART'), 'the arrow (the shortcut button) opens its page and S1 leaves it']] },
  'animation-stand-in': { models: ['E130'], start: 'no-effectstart', tokens: ['right', 'wait:300', 's1', 'wait:300'],
    check: (x) => [[x.stop === null && x.guis[1][1] === 'SS_REC/ID_ST_SETVAL' && x.gui === SHOOT && x.used.includes('S-ANIMATION'), 'without those tasks S-ANIMATION ends it']] },
  'animation-unended': { models: ['E130'], start: 'no-effectstart', mutant: 'no-animation-end', tokens: ['right', 'wait:300', 'menu'],
    check: (x) => [[x.stop === null && x.gui === 'SS_MENU_LV/ID_ST_ANIMATION', 'the end not posted: the GUI stays in the animation']] },
  'early-lv': { models: ['E144', 'E125'], tokens: ['lv', 'wait:500', 'lv'],
    check: (x) => [[x.stop === null && x.guis[0][3] === 'evf' && x.guis[2][3] === 'tft', 'LV at once after the start, and back']] },
  'early-lv-unread': { models: ['E144'], mutant: 'palette-unread', tokens: ['lv'],
    check: (x) => [[x.step === 0 && /0x37000718/.test(x.stop ?? ''), 'the palettes\' note taken for an error: LV stops']] },
};

export const refusalBodies = () => [...new Set(Object.values(CASES).flatMap((c) => c.models))].sort();

export async function refusalUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { CamApp, CARD_STATUS } = await import('../src/lab/camapp.mjs');
  // the reading: a table by mode, then the slot of the modes 0 and 1
  const OTHER = MEDIA_NO_MOUNT, want = (m, v, a, b) => (m <= 1 ? [a, b][v] : m === 2 || m === 4 ? (a === MEDIA_OK ? b : a) : a === MEDIA_OK || b !== MEDIA_OK ? a : b);
  const counted = (m, v, one, two, slots = true) => {
    return CamApp.prototype.media_counted.call({ s: { storage: { f: slots ? { slots: { record: { mode: 1, slot: 2 } } } : {} },
      lab: { get: (id) => (id === 1 ? m : v), sim: { u32: (at) => (at === CARD_STATUS ? one : at === CARD_STATUS - 8 ? two : 0xbad) } } } });
  };
  const wrong = [];
  for (let m = 0; m <= 5; m++) for (const v of [0, 1]) for (const a of [MEDIA_OK, MEDIA_NOT_PRESENT, OTHER]) for (const b of [MEDIA_OK, MEDIA_NOT_PRESENT, OTHER]) {
    const got = counted(m, v, a, b);
    if (got !== want(m, v, a, b)) wrong.push([m, v, a, b, got]);
  }
  ok(wrong.length === 0, `the slot that counts, by save mode, slot and states: ${J(wrong.slice(0, 5))}`);
  ok(counted(4, 0, MEDIA_OK, MEDIA_NOT_PRESENT) === MEDIA_NOT_PRESENT && counted(5, 0, MEDIA_OK, MEDIA_NOT_PRESENT) === MEDIA_OK && counted(1, 1, MEDIA_OK, MEDIA_NOT_PRESENT) === MEDIA_NOT_PRESENT
    && counted(6, 0, MEDIA_OK, MEDIA_OK) === MEDIA_NOT_PRESENT && counted(4, 1, MEDIA_OK, MEDIA_NOT_PRESENT, false) === MEDIA_OK, 'the arrow down with the second slot empty, the arrow up, Auto Switch at the empty slot, a mode the function does not know, a body with one slot');
  for (const [name, c] of Object.entries(CASES)) ok(c.models.length > 0 && (typeof c.tokens === 'function' ? c.tokens(c.models[0]) : c.tokens).length > 0, `${name} has a body and a script`);
  return { checks, bad };
}

// a setting's record by one of its values, as the body's descriptor has it (a drive, a quality)
function setRecord(s, id, v) {
  const u32 = (a) => s.lab.sim.u32(a) >>> 0, d = s.lab.descriptor(id).address, size = u32(d + 12) >>> 16, n = (u32(d + 12) & 0xFFFF) / size;
  const k = Array.from({ length: n }, (_, i) => u32(u32(d + 8) + 4 * i)).indexOf(v), S = s.constructor, budget = S.SET_HOOKS;
  if (k < 0) throw new Error(`the setting ${id} has no value ${v}`);
  S.SET_HOOKS = 1e6;
  try { s.set_group(id, Array.from({ length: size / 4 }, (_, i) => u32(u32(d + 4) + size * k + 4 * i))); } finally { S.SET_HOOKS = budget; }
  s.camapp.pump();
}

export async function runCase(name, model) {
  const c = CASES[name], { openSession } = await import('../host/session.mjs'), { POWER_OFF } = await import('../src/lab/power.mjs');
  // (start: the mutant from the session's first call on)
  const { PlaySession } = await import('../src/lab/play.mjs'), created = PlaySession.prototype.lab_created;
  if (c.start) PlaySession.prototype.lab_created = function (lab) { this.opts.mutant = c.start; created.call(this, lab); };
  const h = await openSession({ model, nvram: 'off', settle: 400, say: () => {}, ...(LATER.includes(model) || c.camapp === null ? {} : { camapp: c.camapp ?? '3' }), ...(c.open ?? {}) });
  PlaySession.prototype.lab_created = created;
  const x = { stop: null, step: null, gui: null, asks: [], guis: [], ends: [] };
  try {
    const s = x.s = h.player.session, app = x.app = s.camapp, lines = [], take = app.take_log.bind(app);
    app.take_log = () => { const out = take(); lines.push(...out); return out; };
    x.log = (re) => lines.concat(app.log).filter(([, d]) => re.test(d)).length;
    x.sent = 0; x.shutdowns = 0;
    if (POWER_OFF) s.lab.observe(POWER_OFF.shutdown.entry, () => { x.shutdowns += 1; }, 'test: shutDown');
    // the application's record requests, where its API sender posts them (none is made in the lab's own steps)
    const free = app.take_free.bind(app);
    app.take_free = (q, w, ...more) => { if (/^REC_EXEC_MAIN/.test(app.queue_name(q)) && w[2] >>> 0 === 16) x.sent += 1; return free(q, w, ...more); };
    const view = app.recview_request.bind(app);
    x.forms = [];                                                                    // the forms of the rec view's requests
    app.recview_request = (q, w, ...more) => { const e = view(q, w, ...more); if (e) { const b = s.lab.sim.read((w[3] >>> 0) + FORM_AT, 2); x.forms.push(b[0] | b[1] << 8); } return e; };
    const end = s.mode_end.bind(s);
    s.mode_end = (label) => { const e = end(label); if (e !== null) x.ends.push(`0x${e.toString(16)}`); return e; };
    if (c.mutant) s.opts.mutant = c.mutant;
    c.before?.(x);
    const tokens = typeof c.tokens === 'function' ? c.tokens(model) : c.tokens;
    for (const [k, t] of tokens.entries()) {
      const set = /^set:(\d+)=(\d+)$/.exec(t);
      const r = set ? (setRecord(s, Number(set[1]), Number(set[2])), { ok: true }) : h.step(t.replace(/^save=/, () => `SET:${s.storage.f.slots.record.mode}=`));
      x.asks.push(x.sent);
      if (!r.ok) { x.stop = String(r.error); x.step = k; break; }
      x.gui = s.lab.state_names.get(s.lab.state()) ?? s.lab.state().toString(16);
      x.guis.push([t, x.gui, s.lab.panels.at(-1)?.[1] ?? null, s.device]);
    }
    x.files = (s.storage?.files ?? []).map((f) => f.path);
    x.used = h.player.session ? h.player.stand_ins_in_use() : [];
    x.result = c.check(x);
  } finally { try { h.close(); } catch { /* closed */ } }
  return x;
}

export async function refusalSession(names = []) {
  const bad = [], notes = [];
  let checks = 0;
  const { MODEL } = await import('../src/fw/model.mjs');
  const mine = Object.keys(CASES).filter((n) => CASES[n].models.includes(MODEL) && (!names.length || names.includes(n)));
  if (!mine.length) return { checks: 1, bad: [`${MODEL}: no case${names.length ? ` of ${names}` : ''}`], notes };
  for (const n of mine) {
    try {
      const x = await runCase(n, MODEL);
      for (const [holds, what] of x.result) { checks++; if (!holds) bad.push(`${MODEL} ${n}: ${what}: ${(x.stop ?? 'no stop').slice(0, 400)} at step ${x.step}; ${x.files.length} files, H-MODEEND ${x.ends}, ${x.app.takepic_replies} replies; ${J(x.guis)}`); }
      notes.push(`${MODEL} ${n}: ${x.stop === null ? 'no stop' : `stopped at token ${x.step}`}, ${x.gui}`);
    } catch (e) { checks++; bad.push(`${MODEL} ${n}: threw ${(e.stack ?? String(e)).slice(0, 800)}`); }
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), at = argv.indexOf('--session'), all = !argv.length;
  partNamed(at < 0 ? argv : argv.slice(0, at), ['--units']);
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await refusalUnits();
    console.log(`the mended stops' units: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || at >= 0) {
    const s = await refusalSession(at < 0 ? [] : argv.slice(at + 1));
    console.log(`the mended stops: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
