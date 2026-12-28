// Firmware-free unit checks for P1.2 (lv-magnify groundwork: E147 AEL/AFL 0x120b bodykey wiring),
// P1.3a (H-ADINIT on E146, AD_MAX_CHANNELS = 10; on E147 since docs/hle-gaps/4.7.md 4.7.25), and
// play.mjs host environment helper (envVar / usbIdle).
//   node emu/test/test_magnify.mjs --units
import { AEL_CODE, AD_BODIES, AD_MAX_CHANNELS, BY_ID, CONTROLS, Tables, envVar, usbIdle } from '../src/lab/play.mjs';
import { CONTROL_ROWS, GUI_MESSAGES, RELEASE_OF, SHIFTED_FROM, controlsDoc } from '../src/lab/playui.mjs';
import { FACTS } from '../src/fw/ports.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export function magnifyUnits() {
  const t = tester(), { ok } = t;

  // 1. envVar precedence and usbIdle fallback
  {
    const prev = process.env.OM_USB_IDLE;
    try {
      process.env.OM_USB_IDLE = 'out';
      ok(envVar({ usb_idle: 'in' }, 'usb_idle', 'OM_USB_IDLE', 'in') === 'in', 'envVar prefers explicit env[key] over process.env');
      ok(envVar({}, 'usb_idle', 'OM_USB_IDLE', 'in') === 'out', 'envVar falls back to process.env when env[key] is absent');
      ok(envVar(null, 'usb_idle', 'OM_USB_IDLE', 'in') === 'out', 'envVar handles null env');
      delete process.env.OM_USB_IDLE;
      ok(envVar({}, 'usb_idle', 'OM_USB_IDLE', 'in') === 'in', 'envVar returns fallback when both env and process.env are absent');
      ok(usbIdle({ usb_idle: 'in' }, { usb_idle: 'out' }) === 'in', 'usbIdle prefers opts.usb_idle over env.usb_idle');
      ok(usbIdle({}, { usb_idle: 'in' }) === 'in', 'usbIdle reads env.usb_idle when opts.usb_idle is omitted');
      let err = null;
      try { usbIdle({}, { usb_idle: 'bogus' }); } catch (e) { err = e; }
      ok(err !== null && /in or out/.test(err.message), `usbIdle rejects invalid value: ${err?.message ?? 'accepted'}`);
      // the default does not follow the control camapp (docs/hle-gaps/4.3.md 4.3.28): no cable on a body that runs
      // UI_IN's module init natively (E143), the cable in elsewhere and under the mutant that drops that init
      const want = MODEL_INFO.uiin_init ? 'out' : 'in';
      const byCamapp = [{}, { camapp_native_tra: true }].map((o) => usbIdle(o, {}));
      ok(byCamapp.every((v) => v === want), `${MODEL}: usbIdle's default under camapp 1 and camapp 3 is ${want}: ${byCamapp}`);
      ok(usbIdle({ mutant: 'no-uiininit' }, {}) === 'in', `${MODEL}: usbIdle's default without UI_IN's native init is in`);
    } finally {
      if (prev === undefined) delete process.env.OM_USB_IDLE;
      else process.env.OM_USB_IDLE = prev;
    }
  }

  // 2. AEL/AFL (0x120b) control wiring in play.mjs and playui.mjs
  {
    ok(AEL_CODE === 0x120B, `AEL_CODE is 0x120b (got 0x${AEL_CODE.toString(16)})`);
    const playRow = BY_ID.get('ael');
    const uiRow = CONTROL_ROWS.find((r) => r.id === 'ael');
    ok(playRow?.kind === 'key' && playRow?.bodykey === 0x120B && playRow?.status === 'not-wired' && playRow?.uiin === null,
      `play.mjs ael row keeps E143 not-wired default with bodykey 0x120b: ${JSON.stringify(playRow)}`);
    ok(uiRow?.kind === 'key' && uiRow?.bodykey === 0x120B && uiRow?.status === 'not-wired' && uiRow?.uiin === null,
      `playui.mjs ael row matches play.mjs: ${JSON.stringify(uiRow)}`);
    const shared = ['id', 'name', 'kind', 'uiin', 'gui', 'inject', 'js_ev', 'dial', 'status', 'reason'];
    const idx = CONTROLS.findIndex((c) => c.id === 'ael');
    ok(CONTROL_ROWS.length === CONTROLS.length && shared.every((k) => JSON.stringify(CONTROL_ROWS[idx]?.[k] ?? null) === JSON.stringify(CONTROLS[idx]?.[k] ?? null)),
      'CONTROL_ROWS and CONTROLS agree on ael and row count');

    // Simulate E147's D-verified UI_IN entry: group 1 byte 0 bit 3, code 0x120b, type 2, polarity 0, EV_PRESS_CUSTOM6_KEY
    const fakeTables = {
      ev: new Map(), index_msg: new Map(),
      ev_name: (code) => (code === 0x0200120B ? 'EV_PRESS_CUSTOM6_KEY' : code === 0x0201120B ? 'EV_RELEASE_CUSTOM6_KEY' : null),
      index_for: (e143) => e143,
      index_name: () => null,
    };
    const doc = controlsDoc(fakeTables, { ael: { uiin: [1, 0, 3, 0x120B, 2, 0], status: 'wired', reason: null } });
    const aelDoc = doc.find((r) => r.id === 'ael');
    ok(aelDoc?.status === 'wired' && aelDoc?.reason === null && aelDoc?.uiin?.code === '0x120b' &&
      aelDoc?.uiin?.group === 1 && aelDoc?.uiin?.byte === 0 && aelDoc?.uiin?.bit === 3 &&
      aelDoc?.ev?.[0] === 'EV_PRESS_CUSTOM6_KEY' && aelDoc?.ev?.[1] === 'EV_RELEASE_CUSTOM6_KEY',
      `controlsDoc wires E147 ael live row: ${JSON.stringify(aelDoc)}`);

    // the rows' sendEvent indices are the running body's, found by E143's message (Tables.index_for): a map whose
    // messages sit two lower, one that repeats a message (E143's 305 is 10's), and one without the message
    const index_msg = new Map([[10, 0x9005], [205, 0x9056], [207, 0x9308], [305, 0x9409]]);
    const shifted = { ...fakeTables, index_msg, index_for: Tables.prototype.index_for.bind({ index_msg, msg: new Map(), has_message: Tables.prototype.has_message }), index_name: (i) => (i === null ? null : index_msg.get(i)) };
    const at = Object.fromEntries(controlsDoc(shifted).map((r) => [r.id, [r.gui, r.gui_names]]));
    ok(JSON.stringify(at.monitor) === '[[205,null,null],[36950,null,null]]', `the monitor's index by its message: ${JSON.stringify(at.monitor)}`);
    ok(JSON.stringify(at.js_up) === '[[null,null,10],[null,null,36869]]', `js_up: the release at 10, a message the map lacks null: ${JSON.stringify(at.js_up)}`);
    index_msg.set(305, 0x9005);
    ok(shifted.index_for(305, 0x9005) === 305, 'an index that has the message stays, though a lower one has it too');
    ok(CONTROL_ROWS.every((r) => r.gui.every((i) => i === null || i < SHIFTED_FROM || i in RELEASE_OF || GUI_MESSAGES.has(i))), 'every index of the rows that can shift has its message');
  }

  // 3. H-ADINIT channel limit and AD_BODIES (E146's table E143's; E147's UI_IN channels 12..15 read, 4.7.25)
  {
    ok(AD_MAX_CHANNELS === 10, `AD_MAX_CHANNELS is 10 to match om1.adc channels 0..9 (got ${AD_MAX_CHANNELS})`);
    ok(['E143', 'E146', 'E147'].every((m) => AD_BODIES.has(m)), `AD_BODIES enables E143, E146 and E147: ${JSON.stringify([...AD_BODIES])}`);
    ok(FACTS.E146?.adc?.irq === 319 && FACTS.E147?.adc?.irq === 319,
      `FACTS.E146.adc and FACTS.E147.adc both target IRQ 319: E146=${FACTS.E146?.adc?.irq}, E147=${FACTS.E147?.adc?.irq}`);
  }

  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = magnifyUnits();
  console.log(`magnify/adc/env units: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
