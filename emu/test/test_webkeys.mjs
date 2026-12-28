// Who gets a key on the player's pages, the focused control or the camera, and the pages' buttons without a mouse
// (web/ui.mjs keyOwner, focusKind, createFocusOrigin, buttonLabel, clickPulse; emu/README.md, the player's keyboard).
//   webkeysUnits (firmware-free)
//     - the table of keyOwner: every kind of control, the focus from the mouse and from the keyboard, a menu open and not
//     - focusKind over the elements the two pages have, and a target that is no element (the self-test's window)
//     - createFocusOrigin over sequences of pointer, key, focus and window events
//     - every <button> of both pages has a name with a word in it, from its markup or from what wireButtons gives it
//       (control: the glyph buttons of the markup, which have none before it)
//   webkeysBrowser (firmware E143 and Chrome): the node player with its page in headless Chrome, driven with real key and
//     mouse events, what the page posts read at its fetch: a slider's keys and a click on the monitor and on INFO giving
//     them back (control: without that click the arrow stays the slider's); a menu open, and shut again; Tab to MENU and Enter; Tab
//     to Pause and Space; Tab to Save session (its file in the run's own directory) and to the USB cable's buttons and Space, which keep the
//     focus; Pause clicked with the mouse, then M and Space (the shutter, where :focus-visible says button); Escape; a held Enter; element.click() and Shift+Space on MENU; the accessible names Chrome computes; the monitor's
//     right, Ctrl and left click; then the page's own ?selftest=1
//   node emu/test/test_webkeys.mjs [--units] [--browser]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { keyOwner, focusKind, createFocusOrigin, buttonLabel } from '../web/ui.mjs';
import { CONTROL_ROWS, BODY_CONTROLS } from '../src/lab/playui.mjs';
import { notRun } from './testrun.mjs';
import { atEnd } from '../host/atend.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const J = JSON.stringify;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const WORD = /[a-z]{2}/i;

export function webkeysUnits() {
  const t = tester(), { ok } = t;

  // ---- the table: per kind of control, the keys of KEYS that are the page's with the focus from the mouse, and from the keyboard
  const KEYS = ['Enter', 'Space', 'ArrowRight', 'ArrowUp', 'Home', 'PageDown', 'Shift+ArrowUp', 'Shift+PageUp', 'Shift+Enter', 'M', 'Shift+T', '1', '[', '.', 'Delete', 'Backspace', 'Escape'];
  const MOVE = ['ArrowRight', 'ArrowUp', 'Home', 'PageDown', 'Shift+ArrowUp', 'Shift+PageUp'];
  const TABLE = [
    [null, [], []],
    ['text', KEYS, KEYS],
    ['range', MOVE, MOVE],
    ['select', MOVE, ['Enter', 'Space', ...MOVE, 'M', 'Shift+T', '1', '[', '.']],
    ['press', [], ['Enter', 'Space']],
    ['check', [], ['Space']],
    ['link', [], ['Enter']],
  ];
  for (const [kind, mouse, keyboard] of TABLE) for (const [byKey, want] of [[false, mouse], [true, keyboard]]) {
    const got = KEYS.filter((k) => keyOwner({ kind, byKey }, k) === 'page');
    ok(J(got) === J(want), `keyOwner ${kind}, the focus from the ${byKey ? 'keyboard' : 'mouse'}: the page's keys ${J(got)} (want ${J(want)})`);
  }
  ok(KEYS.every((k) => keyOwner({ kind: 'select', open: true }, k) === 'page'), 'an open menu has every key');
  // every shortcut of the camera, with nothing focused and with a button the mouse clicked, is the camera's
  const shortcuts = CONTROL_ROWS.flatMap((c) => [c.key, c.alt_key]).filter((k) => k && !k.includes(' '));
  ok(shortcuts.length > 30 && shortcuts.every((k) => keyOwner({}, k) === 'camera' && keyOwner({ kind: 'press' }, k) === 'camera'), `the camera's ${shortcuts.length} shortcuts with a clicked button focused`);

  const el = (tagName, more = {}) => ({ tagName, ...more });
  for (const [e, want] of [
    [el('INPUT', { type: 'range' }), 'range'], [el('INPUT', { type: 'checkbox' }), 'check'], [el('INPUT', { type: 'file' }), 'press'],
    [el('INPUT', { type: 'text' }), 'text'], [el('INPUT', { type: 'search' }), 'text'], [el('TEXTAREA'), 'text'], [el('DIV', { isContentEditable: true }), 'text'],
    [el('SELECT', { type: 'select-one' }), 'select'], [el('BUTTON', { type: 'submit' }), 'press'], [el('SUMMARY'), 'press'],
    [el('A', { href: 'https://example.com/' }), 'link'], [el('A', { href: '' }), null], [el('BODY'), null], [el('CANVAS'), null], [{}, null], [null, null],
  ]) ok(focusKind(e) === want, `focusKind ${J(e)}: ${focusKind(e)} (want ${want})`);

  // ---- where the focus came from
  const a = { id: 'a' }, b = { id: 'b' };
  const run = (...steps) => { const o = createFocusOrigin(); for (const [f, x] of steps) o[f](x); return o.byKey(); };
  const P = ['pointerdown'], K = ['keydown'], F = (x) => ['focusin', x], L = ['leave'];
  for (const [what, want, steps] of [
    ['Tab to a control', true, [K, F(a)]],
    ['the focus moved by a screen reader, no event before it', true, [F(a)]],
    ['a click', false, [P, F(a)]],
    ['a click, then any key', false, [P, F(a), K]],
    ['a click, a key, Tab to the next', true, [P, F(a), K, F(b)]],
    ['Tab to a control, then a click on it (no focusin)', false, [K, F(a), P]],
    ['a click, a key, the window left and back', false, [P, F(a), K, L, F(a)]],
    ['Tab, the window left and back', true, [K, F(a), L, F(a)]],
    ['Tab, the window left, back with a click on the same control', false, [K, F(a), L, P, F(a)]],
    ['a click, a key, the window left and back, Tab', true, [P, F(a), K, L, F(a), K, F(b)]],
  ]) ok(run(...steps) === want, `focus origin, ${what}: from the ${want ? 'keyboard' : 'mouse'}`);

  // ---- names
  for (const [name, text, want] of [['MENU', 'MENU', 'MENU'], ['Monitor open / closed', 'Hinge', 'Hinge: Monitor open / closed'], ['PLAY', '▶', 'PLAY'],
    ['Delete', 'Del', 'Delete'], ['Shutter half press (S1)', '½', 'Shutter half press (S1)'], ['Fn4 (HDR)', 'Fn4', 'Fn4 (HDR)'], ['Shutter full press (S1 + S2)', '', 'Shutter full press (S1 + S2)']])
    ok(buttonLabel(name, text) === want, `buttonLabel ${J([name, text])}: ${buttonLabel(name, text)} (want ${want})`);
  const rows = Object.fromEntries(CONTROL_ROWS.map((c) => [c.id, c]));
  for (const page of ['play.html', 'index.html']) {
    const html = fs.readFileSync(path.join(EMU, 'web', page), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
    const buttons = [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map(([, at, inner]) => ({ at, text: inner.replace(/<kbd>.*?<\/kbd>/g, '').replace(/<[^>]*>/g, '').trim() }));
    const own = (x) => /aria-label="([^"]*)"/.exec(x.at)?.[1] ?? x.text, ctl = (x) => /data-ctl="([^"]*)"/.exec(x.at)?.[1];
    const named = (x, body) => { const id = ctl(x), c = id && { ...rows[id], ...body?.[id] }; return id ? (c.name ? buttonLabel(c.name, c.label ?? x.text) : '') : / data-d="/.test(x.at) ? 'dial' : own(x); };
    for (const [model, body] of [['E143', null], ...Object.entries(BODY_CONTROLS)]) {
      const none = buttons.filter((x) => !WORD.test(named(x, body)));
      ok(buttons.length > 50 && none.length === 0, `${page} on ${model}: ${buttons.length} buttons, all with a name: ${J(none)}`);
    }
    const before = buttons.filter((x) => !WORD.test(own(x)));
    ok(before.length > 20, `${page}, control: ${before.length} of them have only a glyph in the markup`);
  }
  return t;
}

// ---- the node player and its page in Chrome ----------------------------------------------------------------------------
export async function webkeysBrowser() {
  const t = tester(), { ok } = t, notes = [];
  const { startChrome, openPage, defaultChrome, downloadsOutside, NO_CHROME } = await import('../host/chrome.mjs');
  const chrome = defaultChrome();
  if (!chrome) return { ...t, checks: t.checks, notes, not_run: NO_CHROME };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const prof = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'webkeys-'));
  const child = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--model', 'E143', '--no-browser', '--nvram', 'off', '--card', 'off', '--debug-api', '--out', path.join(prof, 'play')],
    { env: testCards(), stdio: ['ignore', 'pipe', 'pipe'] });         // (in the test's process group: what stops the test stops it)
  let log = '';
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  let c = null;
  const stop = () => { child.kill('SIGTERM'); c?.cleanup(); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  const off = atEnd(stop);   // (also when a signal ends this test alone, which the player does not get)
  try {
    let url = null;
    for (let i = 0; i < 240 && !url; i++) { await sleep(500); url = /play: (http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(log)?.[1] ?? null; }
    if (!url) { ok(false, `the player gave no address within 120 s: ${log.slice(-400)}`); return { ...t, checks: t.checks, notes }; }
    c = await startChrome({ chrome, prof: path.join(prof, 'chrome'), name: 'webkeys' });
    const p = await openPage(c, url, { waitLoad: true });
    const status = () => p.ev(`fetch('/api/status', { headers: { 'X-Token': new URLSearchParams(location.search).get('t') } }).then((r) => r.json())`);
    const until = async (pred, ms = 60000) => { let s = null; for (const t0 = Date.now(); Date.now() - t0 < ms;) { s = await status(); if (pred(s)) return s; await sleep(200); } return s; };
    await until((s) => s.phase === 'running' && s.frame_seq >= 1, 120000);
    // what the page posts to /api/input from here on, as short words: "key menu down", "touch down", "scene ev", "control pause"
    await p.ev(`(() => { const f = window.fetch; window.SENT = []; window.fetch = (u, o) => { if (o?.method === 'POST' && String(u).startsWith('/api/input')) SENT.push(JSON.parse(o.body)); return f(u, o); }; return 0; })()`);
    const sent = async (ms = 400) => { await sleep(ms); return (await p.ev('SENT.splice(0)')).map((x) => (x.type === 'scene' ? `scene ${Object.keys(x.change)}` : [x.type, x.op ?? x.id, x.action].filter(Boolean).join(' '))); };
    const settled = () => until((s) => s.phase === 'running' && !(s.pressed ?? []).length, 60000);
    const VK = { Enter: 13, Space: 32, Tab: 9, Escape: 27, ArrowRight: 39, KeyM: 77 }, TEXT = { Enter: '\r', Space: ' ', KeyM: 'm' };
    const down = (code, more = {}) => p.S('Input.dispatchKeyEvent', { type: 'keyDown', code, key: TEXT[code] && code !== 'Enter' ? TEXT[code] : code, windowsVirtualKeyCode: VK[code], ...(TEXT[code] ? { text: TEXT[code] } : {}), ...more });
    const up = (code, more = {}) => p.S('Input.dispatchKeyEvent', { type: 'keyUp', code, key: TEXT[code] && code !== 'Enter' ? TEXT[code] : code, windowsVirtualKeyCode: VK[code], ...more });
    const tap = async (code, more) => { await down(code, more); await sleep(60); await up(code, more); };
    const centre = (sel) => p.ev(`(() => { const el = document.querySelector(${J(sel)}); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const click = async (sel, more = {}) => {
      const at = { ...await centre(sel), button: 'left', clickCount: 1, ...more };
      await p.S('Input.dispatchMouseEvent', { ...at, type: 'mouseMoved', button: 'none' });
      await p.S('Input.dispatchMouseEvent', { ...at, type: 'mousePressed' }); await sleep(60);
      await p.S('Input.dispatchMouseEvent', { ...at, type: 'mouseReleased' });
    };
    const focused = () => p.ev(`(() => { const a = document.activeElement; return a.dataset.ctl ?? (a.id || a.tagName); })()`);
    const tabTo = async (want) => { for (let i = 0; i < 150; i++) { await tap('Tab'); if (await focused() === want) return true; } return false; };
    const press = (id) => [`key ${id} down`, `key ${id} up`];
    const is = (got, want, what) => ok(J(got) === J(want), `${what}: the page sent ${J(got)} (want ${J(want)})`);

    // the scene's slider, then the camera
    await p.ev(`document.getElementById('scene').open = true; 0`);
    await click('#sc-ev'); await sent();
    ok(await focused() === 'sc-ev', `a click on the Brightness slider leaves the focus on it: ${await focused()}`);
    await tap('ArrowRight');
    is([...new Set(await sent())], ['scene ev'], 'control: ArrowRight with the slider focused is the slider\'s');
    await tap('KeyM');
    is(await sent(), press('menu'), 'M with the slider focused is the camera\'s');
    ok((await until((s) => s.gui === '0x0b02')).gui === '0x0b02', 'and the Setup Menu opens');
    await click('#sc-ev'); await sent();
    await click('#cv');
    is(await sent(), ['touch down', 'touch up'], 'a click on the monitor');
    ok(await focused() === 'BODY', `takes the focus off the slider: ${await focused()}`);
    await tap('ArrowRight');
    is(await sent(), press('right'), 'ArrowRight after it is the camera\'s');
    await tap('KeyM');
    is(await sent(), press('menu'), 'M after it');
    await settled();
    await click('#sc-ev'); await sent();
    await click('[data-ctl="info"]'); await tap('ArrowRight');
    is(await sent(), [...press('info'), ...press('right')], 'a click on INFO, then ArrowRight');
    await settled();
    // a menu clicked keeps the focus: open (headless Chrome on macOS shuts it by itself at once (X), so the key is sent in
    // the call that opens it), every key is its own; shut, the letters and Space are the camera's
    await click('#sc-preset');
    const opened = (await p.S('Runtime.evaluate', { userGesture: true, returnByValue: true, expression: `(() => { const el = document.getElementById('sc-preset'); el.showPicker();
      const open = el.matches(':open'); el.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', key: 'm', bubbles: true })); return [document.activeElement === el, open]; })()` })).result.value;
    ok(J(opened) === J([true, true]), `the Scene menu clicked and opened, [focused, :open]: ${J(opened)}`);
    is(await sent(), [], 'M with the Scene menu open');
    // on Linux headless Chrome leaves it open (X): Escape shuts it there, and is the menu's own key too
    if (await p.ev(`document.getElementById('sc-preset').matches(':open')`)) { await tap('Escape'); is(await sent(), [], 'Escape with the Scene menu open'); }
    const shut = await p.ev(`[document.activeElement.id, document.getElementById('sc-preset').matches(':open')]`);
    ok(J(shut) === J(['sc-preset', false]), `and shut, the focus still on it: ${J(shut)}`);
    await sent(); await tap('KeyM'); await tap('Space');
    is(await sent(), [...press('menu'), ...press('s2')], 'M and Space with the Scene menu shut');
    await settled();
    await tap('Escape'); ok(await focused() === 'BODY', `Escape on the menu gives the other keys back: ${await focused()}`);

    // the keyboard alone
    ok(await tabTo('menu'), 'Tab reaches MENU');
    await tap('Enter');
    is(await sent(), press('menu'), 'Enter on MENU reached with Tab');
    const s1 = await until((s) => s.gui === '0x0b02');
    ok(s1.gui === '0x0b02', `and the Setup Menu opens: ${s1.gui}`);
    await down('Enter'); for (let i = 0; i < 5; i++) { await sleep(200); await down('Enter', { autoRepeat: true }); } await up('Enter');
    is(await sent(), press('menu'), 'Enter held down on MENU is one press');
    await settled();
    await tap('Space', { modifiers: 8 });
    is(await sent(), ['key menu down'], 'Shift+Space on MENU holds it, as Shift+click');
    await tap('Escape');
    is(await sent(), ['key menu up'], 'Escape releases it');
    ok(await focused() === 'menu', 'and leaves the focus where it is');
    await settled();
    ok(await tabTo('pause'), 'Tab reaches Pause time');
    await tap('Space');
    is(await sent(), ['control pause'], 'Space on Pause time reached with Tab');
    ok((await until((s) => s.idle === 'off')).idle === 'off', 'and the time is paused');
    await tap('Space');
    is(await sent(), ['control resume'], 'Space again');
    await until((s) => s.idle !== 'off');
    // the sound input's controls (S-SOUNDIN; docs/hle-gaps/4.5.md 4.5.6): the tone, then a level, then off; with the tone
    // off a level alone sends nothing
    const soundSet = (id, v) => p.ev(`(() => { const el = document.getElementById('${id}'); el.value = '${v}'; el.dispatchEvent(new Event('change')); return 0; })()`);
    const sources = async () => { await sleep(400); return p.ev('SENT.splice(0).map((x) => (x.type === \'sound\' ? x.source : x))'); };
    await sources(); await soundSet('sn-left', -12);
    is(await sources(), [], 'a sound level with the tone off');
    await soundSet('sn-tone', 1000); await soundSet('sn-right', -61);
    is(await sources(), [{ tone: 1000, level: [-12, -20] }, { tone: 1000, level: [-12, null] }], 'the tone, then the right channel silent');
    const snd = await until((s) => s.audio?.sound_in?.source?.level[1] === null, 20000);
    ok(J(snd.audio?.sound_in?.source) === J({ tone: [1000, 1000], level: [-12, null] }) && snd.stand_ins.includes('S-SOUNDIN'), `the session has it: ${J(snd.audio?.sound_in)}`);
    await soundSet('sn-tone', '');
    is(await sources(), [null], 'the tone off');
    // the flash on the shoe (S-SHOEFLASH; docs/hle-gaps/4.7.md 4.7.68): put on, its mode switched, taken off
    const flashes = async () => { await sleep(400); return p.ev('SENT.splice(0).map((x) => (x.type === \'flash\' ? x.flash : x))'); };
    await soundSet('fl-mode', 'ttl'); await soundSet('fl-mode', 'manual');
    is(await flashes(), [{ mode: 'ttl' }, { mode: 'manual' }], 'a flash put on, then its switch');
    const fl = await until((s) => s.flash?.mode === 'manual', 20000);
    ok(fl.flash?.mode === 'manual' && fl.stand_ins.includes('S-SHOEFLASH') && await p.ev(`document.getElementById('fl-mode').value`) === 'manual', `the session has it: ${J(fl.flash)}`);
    await soundSet('fl-mode', '');
    is(await flashes(), [null], 'the flash off');
    ok((await until((s) => s.flash === null, 20000)).flash === null && await p.ev(`document.getElementById('fl-mode').value`) === '', 'the shoe is empty again');
    await p.ev(`document.getElementById('scene').open = false; document.querySelector('#scene summary').focus(); 0`);
    await tap('Enter');
    ok(await p.ev(`document.getElementById('scene').open`) && !(await sent()).length, 'Enter on the Scene summary opens it and sends nothing');
    await tap('Escape'); await tap('Enter');
    is(await sent(), press('ok'), 'Escape, then Enter is OK');
    await settled();

    // buttons that work for a while, or that their own press turns off: the focus stays in the row, not on the body
    // (where Space is the shutter)
    ok(await tabTo('save-session'), 'Tab reaches Save session');
    await tap('Space'); await tap('Space');
    await p.ev(`new Promise((r) => { const e = document.getElementById('save-state'), t = setInterval(() => { if (!/^saving/.test(e.textContent)) { clearInterval(t); r(e.textContent); } }, 50); })`);
    ok(await focused() === 'save-session', `Save session keeps the focus: ${await focused()}`);
    await tap('Space');
    is(await sent(), [], 'Space on Save session, while it works and after');
    // its file is in Chrome's own directory of this run, not in the user's Downloads (host/chrome.mjs downloadDir)
    for (const t0 = Date.now(); Date.now() - t0 < 30000 && !(c.downloads.length && c.downloads.every((d) => d.state !== 'inProgress'));) await sleep(100);
    const isSession = (f) => /^session-E143-.*\.json$/.test(f);
    ok(c.downloads.length > 0 && c.downloads.every((d) => isSession(d.name)) && J(downloadsOutside(c.downloads, c.downloadDir)) === '[]' && fs.readdirSync(c.downloadDir).some(isSession),
      `Save session's file in the run's own directory: ${J(c.downloads)}`);
    const other = path.join(prof, 'elsewhere.json');
    fs.writeFileSync(other, '{}');
    ok(downloadsOutside([{ name: 'elsewhere.json', state: 'completed', file: other }, { name: 'a.json', state: 'completed', file: null }], c.downloadDir).length === 2, 'control: a download elsewhere, and one whose place is not known, are found');
    await p.ev(`document.getElementById('cardpanel').open = true; 0`);
    const usb = (id) => p.ev(`new Promise((r) => { const e = document.getElementById('${id}'), t0 = Date.now(), t = setInterval(() => { if ((!e.disabled && e.getAttribute('aria-disabled') !== 'true') || Date.now() - t0 > 30000) { clearInterval(t); r(document.activeElement.id || document.activeElement.tagName); } }, 50); })`);
    await usb('usb-plug');
    ok(await tabTo('usb-plug'), 'Tab reaches USB Plug in');
    await tap('Space'); await tap('Space');
    const at1 = await usb('usb-unplug');
    is(await sent(), ['usb plug'], 'Space on Plug in, and again while it works');
    ok(at1 === 'usb-unplug', `the focus goes to Unplug: ${at1}`);
    await tap('Space');
    const at2 = await usb('usb-plug');
    is(await sent(), ['usb unplug'], 'Space there');
    ok(at2 === 'usb-plug', `and back to Plug in: ${at2}`);
    await settled();
    await click('#usb-plug'); await usb('usb-unplug'); await sent();
    await tap('Space');
    is(await sent(), press('s2'), 'control: Plug in clicked with the mouse, then Space is the shutter');
    await click('#usb-unplug'); await usb('usb-plug'); await sent();
    await p.ev(`document.getElementById('cardpanel').open = false; 0`);
    await settled();

    // the mouse on a page button: Space stays the shutter, also after another key
    await click('#pause'); await until((s) => s.idle === 'off'); await click('#pause'); await until((s) => s.idle !== 'off');
    is(await sent(), ['control pause', 'control resume'], 'Pause time clicked twice with the mouse');
    await tap('KeyM'); await sent(); await tap('KeyM'); await sent();
    const fv = await p.ev(`[document.activeElement.id, document.activeElement.matches(':focus-visible')]`);
    await tap('Space');
    is(await sent(), press('s2'), `then M twice and Space: the shutter (Chrome's focus and :focus-visible there: ${J(fv)})`);
    ok(fv[0] === 'pause' && fv[1] === true, `control: the focus is on Pause time, and :focus-visible holds there: ${J(fv)}`);
    await settled();

    // a click without a pointer
    await p.ev(`document.querySelector('[data-ctl="menu"]').click(); 0`);
    is(await sent(), press('menu'), 'element.click() on MENU');
    await click('[data-ctl="menu"]');
    is(await sent(), press('menu'), 'control: a mouse click on MENU is one press, not two');
    await settled();

    // names, as Chrome computes them for assistive tools, with every tab of the page shown
    await p.ev(`document.querySelectorAll('.tab').forEach((d) => { d.style.display = 'block'; }); 0`);
    await p.S('Accessibility.enable');
    const ax = (await p.S('Accessibility.getFullAXTree')).nodes.filter((n) => !n.ignored && n.role?.value === 'button').map((n) => n.name?.value ?? '');
    ok(ax.length > 80 && ax.every((n) => /[a-z\d]{2}/i.test(n)), `${ax.length} buttons, each with a name: ${J(ax.filter((n) => !/[a-z\d]{2}/i.test(n)))}`);      // (a firmware key without an event name is its code)
    notes.push(`names: ${ax.filter((n) => /shutter|dial n|Hinge|Power|Multi-selector up$/i.test(n)).join('; ')}`);
    await p.ev(`document.querySelectorAll('.tab').forEach((d) => { d.style.display = ''; }); 0`);

    // the monitor: the left button only
    await click('#cv', { button: 'right' });
    is(await sent(), [], 'a right click on the monitor');
    await click('#cv', { modifiers: 2 });
    is(await sent(), [], 'a Ctrl+click on the monitor');
    await click('#cv');
    is(await sent(), ['touch down', 'touch up'], 'control: a left click on the monitor');
    const end = await settled();
    ok(end.phase === 'running', `the session running at the end: ${end.phase}`);
    ok(p.thrown.length === 0, `thrown on the page, caught by nothing: ${J(p.thrown)}`);
    await p.close();

    // the page's own self-test, whose events are synthetic
    const q = await openPage(c, `${url}&selftest=1`, { waitLoad: true });
    await q.ev(`(() => { const f = window.fetch; window.fetch = (u, o) => { if (String(u) === '/api/pagetest') window.RESULT = JSON.parse(o.body); return f(u, o); }; return 0; })()`);
    let steps = null;
    for (const t0 = Date.now(); !steps && Date.now() - t0 < 240000;) { await sleep(500); steps = await q.ev('window.RESULT?.steps ?? null'); }
    ok(downloadsOutside(c.downloads, c.downloadDir).length === 0, `no download outside the run's own directory: ${J(downloadsOutside(c.downloads, c.downloadDir))}`);
    ok(steps?.length > 15 && steps.every((s) => s.ok), `?selftest=1: ${steps?.filter((s) => s.ok).length} of ${steps?.length} steps: ${J(steps?.filter((s) => !s.ok) ?? null).slice(0, 600)}`);
    ok(q.thrown.length === 0, `thrown on the page, caught by nothing: ${J(q.thrown)}`);
  } catch (e) {
    ok(false, `${e.stack || e}`.slice(0, 600));
  } finally { off(); stop(); }
  return { ...t, checks: t.checks, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--browser');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = webkeysUnits();
    console.log(`the page's keys: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--browser')) {
    const b = await webkeysBrowser();
    console.log(`the page's keys in Chrome (E143): ${b.checks - b.bad.length}/${b.checks}`);
    b.notes.forEach((x) => console.log('   note:', x));
    b.bad.forEach((x) => console.log('  ', x));
    if (b.not_run) notRun('the page\'s keys on E143 in Chrome', b.not_run);
    n += b.bad.length;
  }
  process.exitCode = n ? 1 : 0;
  process.exit();
}
