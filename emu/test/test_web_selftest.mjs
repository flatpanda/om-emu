// Firmware-free unit tests for ?selftest=1 in emu/web/ui.mjs, emu/web/play.html and emu/web/index.html:
//   - syntax-checks and purity-checks web/ui.mjs and every <script> block in both pages
//   - verifies both pages load ui.css + ./ui.mjs, wire /api/pagetest, and carry the Card panel markup
//   - verifies web/ui.mjs selftest() invokes cardPanelSteps(step, ...) and reports via postPagetest
//   - executes the real exported cardPanelSteps() against a mock DOM/card state for both normal
//     Take out / Put in round-trips, refused-eject models and a Put in that does nothing (its step
//     fails, the end puts the card in), verifying the card is never left ejected and both
//     cardpanel.open and active tab state are restored
//   - checks the scene panel's Shutter sync (shutterSync): manual takes the exact or nearest option,
//     auto disables the select on its 'auto' entry and shows the computed time
//   node emu/test/test_web_selftest.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { cardPanelSteps, shutterSync, shutterText, cameraShutter, SHUTTERS, createHoldLatch, isHoldableControl, fwKeyControls } from '../web/ui.mjs';
import { BODY_CONTROLS, BODY_ALIASES } from '../src/lab/playui.mjs';
import { defaultScene, applySceneChange, sceneReport } from '../src/lab/scene.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

function extractScripts(html) {
  const scripts = [];
  const re = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    scripts.push({ isModule: /\btype\s*=\s*["']module["']/i.test(m[1]), code: m[2] });
  }
  return scripts;
}

function checkScriptSyntax(code, isModule, filename) {
  try {
    if (isModule) {
      // Strip static ES import/export declarations and wrap in an async function so top-level await parses cleanly in vm.Script
      const body = code
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '')
        .replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '');
      new vm.Script(`(async () => {\n${body}\n});`, { filename });
    } else {
      new vm.Script(code, { filename });
    }
    return null;
  } catch (e) {
    return e;
  }
}

async function runCardPanelScenario({ initialOpen, initialTab, refuseRemove, ignoreInserts = 0 }) {
  const state = {
    card: null,
    cardReading: null,
    activeTab: initialTab,
    open: initialOpen,
    readCount: 0,
    removeCount: 0,
    insertCount: 0,
  };
  const makeCard = (present) => ({
    slot: { session: true, present, mounted: present, kind: 'SDXC', sectors: 64 * 2097152 },
    volume: { type: 'exFAT', label: 'OM-1', free_bytes: 60 * 1024 ** 3 },
    files: [],
  });
  const cardStateEl = { textContent: '' };
  const cardFilesEl = { innerHTML: '' };
  const eventLogEl = { textContent: '' };
  const removeBtn = { disabled: true, onclick: null, click() { if (!this.disabled && this.onclick) this.onclick(); } };
  const insertBtn = { disabled: true, onclick: null, click() { if (!this.disabled && this.onclick) this.onclick(); } };
  const readBtn = { disabled: false, onclick: null, click() { if (!this.disabled && this.onclick) this.onclick(); } };

  const applyCard = (present) => {
    state.card = makeCard(present);
    cardStateEl.textContent = `${present ? 'in the slot, mounted by the firmware' : 'out of the slot'} · a 64 GiB SDXC card · exFAT "OM-1" · 0 files`;
    cardFilesEl.innerHTML = '<p class="note">no files on the card</p>';
    removeBtn.disabled = !present;
    insertBtn.disabled = present;
  };
  const scheduleRefresh = (present) => {
    state.cardReading = Promise.resolve().then(() => {
      applyCard(present);
      state.cardReading = null;
    });
  };

  readBtn.onclick = () => {
    state.readCount++;
    scheduleRefresh(state.card ? state.card.slot.present : true);
  };
  removeBtn.onclick = () => {
    state.removeCount++;
    removeBtn.disabled = insertBtn.disabled = true;
    if (refuseRemove) {
      eventLogEl.textContent = '! refused: no S-MEDIA\n' + eventLogEl.textContent;
      scheduleRefresh(true);
    } else {
      scheduleRefresh(false);
    }
  };
  insertBtn.onclick = () => {
    state.insertCount++;
    removeBtn.disabled = insertBtn.disabled = true;
    scheduleRefresh(state.insertCount > ignoreInserts);
  };

  if (initialOpen) applyCard(true);

  const cardpanel = {
    get open() { return state.open; },
    set open(v) {
      const next = !!v;
      const changed = next !== state.open;
      state.open = next;
      if (changed && next) scheduleRefresh(state.card ? state.card.slot.present : true);
    },
  };
  const els = {
    cardpanel,
    'card-remove': removeBtn,
    'card-insert': insertBtn,
    'card-read': readBtn,
    'card-state': cardStateEl,
    'card-files': cardFilesEl,
    eventlog: eventLogEl,
  };
  const tabButtons = ['keys', 'screens', 'fw', 'touch', 'events', 'standins'].map((t) => ({
    dataset: { tab: t },
    click() { state.activeTab = t; },
  }));
  const mockDoc = {
    querySelector(sel) {
      if (sel === '#tabs button.sel') return tabButtons.find((b) => b.dataset.tab === state.activeTab) || null;
      const m = /^#tabs button\[data-tab="([^"]+)"\]$/.exec(sel);
      if (m) return tabButtons.find((b) => b.dataset.tab === m[1]) || null;
      return null;
    },
  };
  const until = async (pred, _ms) => {
    for (let i = 0; i < 40; i++) {
      if (pred()) return true;
      await new Promise((r) => setTimeout(r, 1));
    }
    return false;
  };

  const steps = [];
  await cardPanelSteps(
    (name, ok, extra) => steps.push({ name, ok, ...(extra || {}) }),
    { $: (id) => els[id] || null, document: mockDoc, until, getCard: () => state.card, getCardReading: () => state.cardReading },
  );
  return { steps, state };
}

export async function webSelftestUnits() {
  const t = tester(), { ok } = t;
  const NODE_RE = [
    [/from\s+['"]node:/, 'node: import'],
    [/\brequire\s*\(/, 'require()'],
    [/\bprocess\./, 'process'],
  ];

  // 1. Shared UI module (web/ui.mjs) syntax, purity, and selftest wiring
  const uiSrc = fs.readFileSync(path.join(EMU, 'web', 'ui.mjs'), 'utf8');
  const uiErr = checkScriptSyntax(uiSrc, true, 'ui.mjs');
  ok(uiErr === null, `ui.mjs parses cleanly: ${uiErr ? uiErr.message : 'ok'}`);
  for (const [re, what] of NODE_RE) {
    const clean = uiSrc.replace(/\/\/.*$/gm, '');
    ok(!re.test(clean), `ui.mjs has no ${what}`);
  }
  ok(uiSrc.includes('await cardPanelSteps(step,'), 'ui.mjs: selftest() calls cardPanelSteps(step, ...)');
  ok(uiSrc.includes('await host.postPagetest(R);'), 'ui.mjs: selftest() posts report via host.postPagetest(R)');
  ok(typeof cardPanelSteps === 'function', 'ui.mjs exports cardPanelSteps');

  // 2. Both HTML pages: syntax, purity, shared asset links, markup, and /api/pagetest wiring
  for (const page of ['play.html', 'index.html']) {
    const html = fs.readFileSync(path.join(EMU, 'web', page), 'utf8');
    const scripts = extractScripts(html);
    ok(scripts.length >= 1, `${page}: has at least one <script> block (found ${scripts.length})`);
    ok(html.includes('<link rel="stylesheet" href="ui.css">'), `${page}: links ui.css`);

    for (let i = 0; i < scripts.length; i++) {
      const err = checkScriptSyntax(scripts[i].code, scripts[i].isModule, `${page}#script${i}`);
      ok(err === null, `${page} script #${i} parses cleanly: ${err ? err.message : 'ok'}`);
      for (const [re, what] of NODE_RE) {
        const clean = scripts[i].code.replace(/\/\/.*$/gm, '');
        ok(!re.test(clean), `${page} script #${i} has no ${what}`);
      }
    }

    for (const id of ['cardpanel', 'card-remove', 'card-insert', 'card-read', 'card-state', 'card-files', 'holdmode', 'holdstatus', 'lbl-isoexp']) {
      ok(html.includes(`id="${id}"`), `${page}: markup contains id="${id}"`);
    }
    ok(html.includes('data-ctl="shortcut"'), `${page}: markup contains data-ctl="shortcut" (Fn3 / Shortcut)`);
    const mainScript = scripts[scripts.length - 1].code;
    ok(mainScript.includes("from './ui.mjs'"), `${page}: imports shared UI from ./ui.mjs`);
    ok(mainScript.includes('/api/pagetest'), `${page}: wires postPagetest to /api/pagetest`);
  }

  // 2b. The scene panel's Shutter sync, against the reports src/lab/scene.mjs makes (sceneReport: the time in use)
  const shown = [1 / 250, 0.5, 0.397, 0.794, 1, 2].map(shutterText).join(' ');
  ok(shown === '1/250 1/2 0.4" 0.8" 1" 2"', `shutterText: a time with no 1/n near it in tenths of a second: ${shown}`);
  ok(uiSrc.includes("put('sc-sh', sh.value, sh.text, sh.disabled)"), 'ui.mjs: sceneSync() syncs #sc-sh through shutterSync');
  ok(uiSrc.includes('<option value="" disabled>auto</option>'), "ui.mjs: #sc-sh carries the 'auto' entry shutterSync's auto value selects");
  const shOpts = SHUTTERS.map(([, v]) => v), report = (change) => sceneReport(applySceneChange(defaultScene(), change));
  const shCases = [
    [{ mode: 'manual', shutter_s: 1 / 125 }, { value: String(1 / 125), disabled: false, text: '1/125' }],   // the exact option
    [{ mode: 'manual', shutter_s: 1 / 100 }, { value: String(1 / 125), disabled: false, text: '1/100' }],   // nearest in stops
    [{ mode: 'manual', shutter_s: 1 / 45 }, { value: String(1 / 60), disabled: false, text: '1/45' }],
    [{ mode: 'manual', shutter_s: 1 / 32000 }, { value: String(1 / 8000), disabled: false, text: '1/32000' }],   // past the list's ends
    [{ mode: 'manual', shutter_s: 30 }, { value: '2', disabled: false, text: '30"' }],
  ];
  for (const [change, want] of shCases) {
    const got = shutterSync(report(change).exposure, shOpts);
    ok(JSON.stringify(got) === JSON.stringify(want), `shutterSync ${JSON.stringify(change)}: ${JSON.stringify(got)} (want ${JSON.stringify(want)})`);
    ok(shOpts.some((v) => String(v) === got.value), `shutterSync ${JSON.stringify(change)}: the value is one of the select's options`);
  }
  for (const ev of [12, 6, 18]) {
    const ex = report({ ev, shutter_s: 1 / 125 }).exposure, got = shutterSync(ex, shOpts);
    ok(ex.mode === 'auto' && got.value === '' && got.disabled === true && got.text === `auto ${cameraShutter(ex.shutter_s)}`,
      `shutterSync auto at EV ${ev}: the 'auto' entry, disabled, the computed time shown as the camera's screen writes it: ${JSON.stringify(got)}`);
  }

  // 3. Behavioral test A: closed panel, default tab, normal Take out -> Put in round-trip
  const a = await runCardPanelScenario({ initialOpen: false, initialTab: 'keys', refuseRemove: false });
  ok(a.steps.length === 4 && a.steps.every((s) => s.ok),
    `ui.mjs scenario A (normal round-trip): all 4 Card panel steps pass: ${JSON.stringify(a.steps)}`);
  ok(a.state.readCount === 1 && a.state.removeCount === 1 && a.state.insertCount === 1,
    `ui.mjs scenario A: clicked read (1), remove (1), insert (1): ${JSON.stringify({ r: a.state.readCount, out: a.state.removeCount, in: a.state.insertCount })}`);
  ok(a.state.open === false && a.state.activeTab === 'keys' && a.state.card?.slot?.present === true,
    `ui.mjs scenario A: restored cardpanel.open=false, activeTab='keys', and card present=true`);

  // 4. Behavioral test B: already-open panel, non-default tab, refused remove
  const b = await runCardPanelScenario({ initialOpen: true, initialTab: 'events', refuseRemove: true });
  ok(b.steps.length === 4 && b.steps.every((s) => s.ok),
    `ui.mjs scenario B (refused remove): all 4 Card panel steps pass: ${JSON.stringify(b.steps)}`);
  ok(b.state.open === true && b.state.activeTab === 'events' && b.state.card?.slot?.present === true && b.state.insertCount === 0,
    `ui.mjs scenario B: restored cardpanel.open=true, activeTab='events', card present=true without extra insert`);

  // 4b. Behavioral test C: a Put in that leaves the card out: its step fails, and the end puts the card back
  const c = await runCardPanelScenario({ initialOpen: false, initialTab: 'keys', refuseRemove: false, ignoreInserts: 1 });
  ok(c.steps.length === 4 && c.steps.every((s) => s.ok === !s.name.includes('Take out and Put in')),
    `ui.mjs scenario C (the first Put in does nothing): its step alone fails: ${JSON.stringify(c.steps)}`);
  ok(c.state.insertCount === 2 && c.state.card?.slot?.present === true && c.state.open === false && c.state.activeTab === 'keys',
    `ui.mjs scenario C: the card put in at the end (${c.state.insertCount} Put in, present ${c.state.card?.slot?.present}), panel and tab as before`);

  // 5. E-M5 II (E118) per-body button labels/aliases and Hold/Latch controller (Fn2 + dial rotation)
  ok(BODY_CONTROLS.E118?.exp?.label === 'Fn2' && BODY_CONTROLS.E118?.afon?.label === 'Fn1'
    && BODY_CONTROLS.E118?.shortcut?.label === 'Fn3' && BODY_CONTROLS.E118?.afmeter?.label === 'Fn4',
    'BODY_CONTROLS.E118 labels Fn1..Fn4 on afon/exp/shortcut/afmeter');
  ok(BODY_ALIASES.E118?.fn2 === 'exp' && BODY_ALIASES.E118?.fn1 === 'afon'
    && BODY_ALIASES.E118?.fn3 === 'shortcut' && BODY_ALIASES.E118?.fn4 === 'afmeter' && BODY_ALIASES.E118?.hdr === 'afmeter'
    && BODY_CONTROLS.E118?.front2 === undefined,
    'BODY_ALIASES.E118 maps fn1..fn4 to afon/exp/shortcut/afmeter, hdr to Fn4; the front button keeps its own name');

  const mockControls = {
    exp: { id: 'exp', name: 'Fn2', label: 'Fn2', kind: 'key', status: 'wired' },
    monitor: { id: 'monitor', name: 'Monitor', kind: 'switch', status: 'wired' },
    bkt: { id: 'bkt', name: 'BKT', kind: 'none', status: 'not-wired', reason: 'no BKT key' },
  };
  ok(isHoldableControl(mockControls.exp) && !isHoldableControl(mockControls.monitor) && !isHoldableControl(mockControls.bkt),
    'isHoldableControl accepts wired keys and rejects switches / not-wired controls');
  const latchEvents = [], latchNotes = [];
  const latch = createHoldLatch({
    getControl: (id) => mockControls[id],
    onDown: (id) => latchEvents.push(['down', id]),
    onUp: (id) => latchEvents.push(['up', id]),
    onNote: (m) => latchNotes.push(m),
    onUpdate: () => {},
  });
  ok(latch.pointerDown('exp', { button: 0, shiftKey: false }) === 'momentary' && !latch.isLatched('exp'),
    'normal left-click stays momentary');
  ok(latch.pointerDown('exp', { button: 0, shiftKey: true }) === 'handled' && latch.isLatched('exp')
    && JSON.stringify(latchEvents) === JSON.stringify([['down', 'exp']]),
    'Shift+click latches Fn2 down without releasing on pointerup');
  ok(latch.pointerDown('exp', { button: 0, shiftKey: false }) === 'handled' && !latch.isLatched('exp')
    && JSON.stringify(latchEvents) === JSON.stringify([['down', 'exp'], ['up', 'exp']]),
    'clicking a latched button unlatches it and sends up');
  latchEvents.length = 0;
  latch.toggleButton();
  ok(latch.isArmed(), 'Hold button arms latch for next click');
  ok(latch.pointerDown('exp', { button: 0, shiftKey: false }) === 'handled' && !latch.isArmed() && latch.isLatched('exp'),
    'next normal click latches Fn2 and disarms');
  latch.toggleButton();
  ok(!latch.isLatched('exp') && JSON.stringify(latchEvents) === JSON.stringify([['down', 'exp'], ['up', 'exp']]),
    'Hold button while latched releases all held buttons');
  latchEvents.length = 0;
  ok(latch.pointerDown('exp', { button: 2, shiftKey: false }) === 'handled' && latch.isLatched('exp'),
    'right-click latches Fn2 down');
  ok(latch.releaseAll() === true && !latch.isLatched('exp') && JSON.stringify(latchEvents) === JSON.stringify([['down', 'exp'], ['up', 'exp']]),
    'releaseAll (Escape) releases latched buttons');
  ok(latch.pointerDown('monitor', { button: 2 }) === 'handled' && !latch.isLatched('monitor') && latchNotes.length === 1,
    'right-clicking a switch does not latch it and reports why');

  // 6. the Firmware keys tab on a ported body: E118's /api/controls lists raw keys its UI_IN tables lack with uiin null
  // (the page's start() read uiin.group on them and stopped before the frame loop)
  const fwRows = [
    { id: 'fw_2003', kind: 'fwswitch', uiin: [4, 1, 6, 8195, 1, 0], status: 'decoded' },
    { id: 'fw_1229', kind: 'fwswitch', uiin: null, status: 'not-wired', reason: "0x1229 is not in E118's UI_IN tables" },
    { id: 'fw_200d', kind: 'fwkey', uiin: null, status: 'not-wired' },
    { id: 'exp', kind: 'key', uiin: [3, 2, 0, 0x1209, 2, 0], status: 'wired' },
  ];
  ok(JSON.stringify(fwKeyControls(fwRows).map((c) => c.id)) === JSON.stringify(['fw_2003']),
    'the Firmware keys tab skips raw keys with no UI_IN entry (uiin null) and the body controls');

  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await webSelftestUnits();
  console.log(`web selftest units: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
