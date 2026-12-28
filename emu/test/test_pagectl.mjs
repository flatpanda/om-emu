// The browser player's page and what it does with a file, the mouse wheel and its sliders (web/index.html, web/ui.mjs).
//   pagectlUnits (firmware-free)   createWheel: a notch, a trackpad's swipe, Shift + wheel as macOS sends it, a swipe
//     sideways, another dial
//   pagectlBrowser (Chrome, no firmware)   the real page on a Worker that stands in for the lab (test/mockworker.mjs):
//     - a patch file chosen through its dialog, edited after a refused start and chosen again, starts with its new text
//       (control: set again without the dialog, Chrome tells of no change); a dialog left without a choice leaves none
//     - a card file the same way
//     - a file dropped on the Patch input is the patch (control: dropped beside it, it is the firmware)
//     - a click and a drag on the monitor of a body with a 720 x 480 one (E144): the touches the page sends are in that
//       panel's pixels, as the page takes its size from the model's document; control: the same places on E143
//     - another model or another lens picked with a session running: the page goes once the session has stopped; with
//       files on a card in memory only it asks first, and stays on a no (controls: a card this browser keeps, and one
//       without a file, are not asked about; before a start a model is loaded at once); the start options the other
//       body does not take stay behind, and are off on it; Back after it gives a page that can start
//     - the eye button with the monitor shown throughout, as in a menu that stays there: lit while the eye is at the
//       finder, and the next click takes it away
//     - the wheel over the screen and over a dial
//     - the layers' sliders after a Restart and from the preset static to moving, whose layers have the same names
//     - a file dropped on an enabled file input of the running page is that input's (control: beside it, the page takes it)
//     - the scene set before the start: nothing sent, then sent in order once the session runs, the first input's cseq 1;
//       Add subject says that there is no session; what the query has other than 0 and 1 goes to the Worker as it is
//     - a key held by Shift + click: not drawn as held after a Restart; its up is sent before the power's off
//     - a second finger on the monitor, and on the picture's box, is not sent
//     - the tilt sliders after a Restart, after a refused tilt, and in a status of a tilt the page did not send
//   node emu/test/test_pagectl.mjs [--units] [--browser]
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWheel, WHEEL_PX } from '../web/ui.mjs';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const J = JSON.stringify;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export function pagectlUnits() {
  const t = tester(), { ok } = t;
  const run = (events) => { const turn = createWheel(); return events.map(([deltaX, deltaY, shiftKey = false, id = 'main']) => turn({ deltaX, deltaY, shiftKey }, id)); };
  const sum = (a) => a.reduce((n, v) => n + v, 0);
  for (const [what, events, want] of [
    ['a notch down, and up', [[0, 120], [0, -120]], [1, -1]],
    ['a long notch is one detent', [[0, 5 * WHEEL_PX]], [1]],
    ['Shift + wheel where deltaY stays (Windows, Linux)', [[0, 120, true, 'sub'], [0, -120, true, 'sub']], [1, -1]],
    ['Shift + wheel on macOS, a sideways scroll', [[120, 0, true, 'sub'], [-120, 0, true, 'sub']], [1, -1]],
    ['a swipe sideways', [[120, 0], [-120, 0]], [0, 0]],
    ['what one dial has not used is not another\'s', [[0, 30], [0, 30, true, 'sub'], [0, 30]], [0, 0, 0]],
  ]) ok(J(run(events)) === J(want), `wheel, ${what}: ${J(run(events))} (want ${J(want)})`);
  const swipe = Array(20).fill([0, 4]);
  ok(sum(run(swipe)) === 20 * 4 / WHEEL_PX && sum(run(swipe.map(([x, y]) => [x, -y]))) === -20 * 4 / WHEEL_PX, `wheel, a swipe of 20 events of 4 px: ${sum(run(swipe))} detents`);
  return t;
}

export async function pagectlBrowser() {
  const t = tester(), { ok } = t;
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const exe = defaultChrome();
  if (!exe) return { bad: t.bad, checks: t.checks, not_run: NO_CHROME };
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-pagectl-'))), prof = path.join(tmp, 'chrome');
  fs.mkdirSync(prof);
  const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };
  const server = http.createServer((q, s) => {
    const p = path.normalize(path.join(EMU, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    const f = p === path.join(EMU, 'web/worker.mjs') ? path.join(EMU, 'test/mockworker.mjs') : p;
    if (!f.startsWith(EMU + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404).end(); return; }
    // (the mock's imports are from test/, a directory beside web/, as web/worker.mjs's are)
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const c = await startChrome({ chrome: exe, prof, name: 'test_pagectl', onCleanup: () => server.close() });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const patch = path.join(tmp, 'patch.json'), good = path.join(tmp, 'FW.BIN'), refused = path.join(tmp, 'bad.BIN');
  fs.writeFileSync(good, 'x'); fs.writeFileSync(refused, 'x');
  const pages = [];
  try {
    const open = async (query = '') => {
      const chosen = [];                       // the file dialogs the page opened: the input's node
      const p = await openPage(c, `http://127.0.0.1:${server.address().port}/web/index.html${query}`, { waitLoad: true, onEvent: (m) => { if (m.method === 'Page.fileChooserOpened') chosen.push(m.params.backendNodeId); } });
      pages.push(p);
      await p.S('Page.setInterceptFileChooserDialog', { enabled: true });
      const until = async (x, ms = 20000) => { for (const end = Date.now() + ms; ;) { const v = await p.ev(x).catch(() => null); if (v) return v; if (Date.now() > end) return null; await sleep(50); } };
      const at = (sel) => p.ev(`(() => { const e = document.querySelector(${J(sel)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      const node = async (sel) => (await p.S('DOM.querySelector', { nodeId: (await p.S('DOM.getDocument')).root.nodeId, selector: sel })).nodeId;
      const set = async (sel, file) => p.S('DOM.setFileInputFiles', { nodeId: await node(sel), files: [file] });
      // a click on the input, then the choice in its dialog (file null: the dialog left without one)
      const choose = async (sel, file) => {
        const n = chosen.length, pt = await at(sel);
        for (const type of ['mousePressed', 'mouseReleased']) await p.S('Input.dispatchMouseEvent', { type, ...pt, button: 'left', clickCount: 1 });
        for (let i = 0; i < 100 && chosen.length === n; i++) await sleep(50);
        if (chosen.length === n) throw new Error(`${sel}: no file dialog`);
        if (file) await p.S('DOM.setFileInputFiles', { backendNodeId: chosen.at(-1), files: [file] });
      };
      const drop = async (sel, file) => {
        const pt = await at(sel), data = { items: [], files: [file], dragOperationsMask: 1 };
        for (const type of ['dragEnter', 'dragOver', 'drop']) await p.S('Input.dispatchDragEvent', { type, ...pt, data });
      };
      const boots = () => p.ev(`window.__player.events.filter((e) => e.stage === 'mock-boot').map((e) => [e.file, e.patch?.text ?? null])`);
      const start = async (file) => { const n = (await boots()).length; await set('#fwfile', file); await until(`window.__player.events.filter((e) => e.stage === 'mock-boot').length > ${n} && (window.__player.bootFailed || window.__playPage.status?.phase === 'running')`); return (await boots()).at(-1); };
      if (!await until(`window.__player?.events.some((e) => e.stage === 'cache')`)) throw new Error('the page did not start');
      return { p, until, choose, set, drop, boots, start };
    };

    // ---- the patch file
    {
      const { p, until, choose, set, boots, start } = await open(), shown = () => p.ev(`[...document.getElementById('opt-patch').files].map((f) => f.name).join()`);
      await p.ev(`window.CHANGES = 0; document.getElementById('opt-patch').addEventListener('change', () => { CHANGES++; }); 0`);
      fs.writeFileSync(patch, '{"v":1}');
      await choose('#opt-patch', patch); await until('CHANGES === 1');
      ok(J(await start(refused)) === J(['bad.BIN', '{"v":1}']), `the first start's patch: ${J(await boots())}`);
      await until(`!document.getElementById('opt-patch').disabled`);
      fs.writeFileSync(patch, '{"v":2, "fixed":true}');
      await set('#opt-patch', patch); await sleep(200);
      ok(await p.ev('CHANGES') === 1, 'control: the same file set again without the dialog is no change to the page');
      await choose('#opt-patch', patch); await until('CHANGES === 2');
      ok(J(await start(refused)) === J(['bad.BIN', '{"v":2, "fixed":true}']), `edited and chosen again: ${J((await boots()).at(-1))}`);
      await until(`!document.getElementById('opt-patch').disabled`);
      await choose('#opt-patch', null);
      const none = await shown();
      ok(none === '' && J(await start(good)) === J(['FW.BIN', null]), `the dialog left without a choice: the input shows ${J(none)}, the start had ${J((await boots()).at(-1))}`);
      await p.close();
    }
    // ---- the card file, the same way
    {
      const { p, until, choose, start } = await open(), card = path.join(tmp, 'mine.omsd');
      const had = () => p.ev(`window.__player.events.filter((e) => e.stage === 'mock-boot').at(-1).card`), free = () => until(`!document.getElementById('opt-cardfile').disabled`);
      fs.writeFileSync(card, 'one');
      await choose('#opt-cardfile', card); await until(`document.getElementById('opt-cardfile').files.length === 1`); await start(refused);
      const first = await had();
      await free();
      fs.writeFileSync(card, 'another');
      await choose('#opt-cardfile', card); await until(`document.getElementById('opt-cardfile').files.length === 1`); await start(refused);
      const again = await had();
      await free();
      await choose('#opt-cardfile', null); await start(good);
      ok(J([first, again, await had()]) === J([['mine.omsd', 3], ['mine.omsd', 7], null]), `a card file, edited and chosen again, and its dialog left without a choice: ${J([first, again, await had()])}`);
      await p.close();
    }
    // ---- a drop
    {
      const { p, until, drop, boots, start } = await open();
      await drop('#opt-patch', patch);
      await until(`document.getElementById('opt-patch').files.length === 1`, 5000);
      const got = await p.ev(`[[...document.getElementById('opt-patch').files].map((f) => f.name).join(), document.body.classList.contains('dropping')]`);
      ok(J(got) === J(['patch.json', false]) && (await boots()).length === 0, `a patch file dropped on the Patch input: ${J(got)}, starts ${J(await boots())}`);
      if (!(await boots()).length) ok((await start(refused))[1] === fs.readFileSync(patch, 'utf8'), `and it is the start's patch: ${J((await boots()).at(-1))}`);
      await until(`!document.getElementById('fwfile').disabled`);
      const n = (await boots()).length;
      await drop('#optnote', good);
      await until(`window.__playPage.status?.phase === 'running'`);
      ok((await boots()).length === n + 1 && (await boots()).at(-1)[0] === 'FW.BIN', `control: a file dropped beside it is the firmware: ${J((await boots()).at(-1))}`);
      await p.close();
    }
    // ---- a touch on the monitor, by the mouse, at fractions of the canvas
    for (const [model, w, h] of [['E144', 720, 480], ['E143', 900, 600]]) {
      const { p, until, start } = await open(`?model=${model}`);
      await start(good);
      await until(`window.__playPage.status?.device === 'tft'`);
      const box = await p.ev(`(() => { const e = document.getElementById('cv'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
      const n = await p.ev('window.__player.sent.length'), mouse = (type, fx, fy) => p.S('Input.dispatchMouseEvent', { type, x: box[0] + fx * box[2], y: box[1] + fy * box[3], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await mouse('mousePressed', 1 / 16, 3 / 4); await sleep(50); await mouse('mouseMoved', 1 / 2, 1 / 2); await sleep(50); await mouse('mouseReleased', 15 / 16, 1 / 4);
      const got = (await until(`(() => { const s = window.__player.sent.slice(${n}).filter((b) => b.type === 'touch'); return s.at(-1)?.action === 'up' && s.map((b) => [b.action, b.x, b.y]); })()`, 5000)) ?? [];
      const want = [['down', w / 16, 3 * h / 4], ['move', w / 2, h / 2], ['up', 15 * w / 16, h / 4]], per = Math.ceil(w / box[2]);      // (a pointer event's place is in whole pixels of the page)
      ok(got.length === 3 && got.every(([a, x, y], i) => a === want[i][0] && Math.abs(x - want[i][1]) <= per && Math.abs(y - want[i][2]) <= per), `${model}, the monitor at 1/16, 3/4 to 15/16, 1/4 of ${box.slice(2)}: ${J(got)} (want ${J(want)}, ${per} px)`);
      await p.close();
    }
    // ---- another model, another lens
    {
      const pick = (p, id, v) => p.ev(`(() => { const e = document.getElementById(${J(id)}); e.value = ${J(v)}; e.dispatchEvent(new Event('change')); return 0; })()`);
      const watch = (p) => p.ev(`(() => { window.__old = true; sessionStorage.removeItem('left'); addEventListener('pagehide', () => sessionStorage.setItem('left', String(window.__player.stopped))); return 0; })()`);
      const gone = (p, until) => until(`!window.__old && window.__player && document.getElementById('model').value !== '' && [sessionStorage.getItem('left'), new URLSearchParams(location.search).get('model'), new URLSearchParams(location.search).get('lens_model'), ['hdmi', 'usb', 'sleep'].map((k) => new URLSearchParams(location.search).get(k)).join()]`, 8000);
      const LENS = 'olympus-45-1.8', opts = '&hdmi=on&usb=host&sleep=on';
      for (const [what, q, id, v, answer, want] of [
        ['a model, no file on the card', `?model=E143${opts}`, 'model', 'E148', null, ['true', 'E148', null, ',,on']],
        ['a model, back to one that takes all', `?model=E143${opts}`, 'model', 'E146', null, ['true', 'E146', null, 'on,host,on']],
        ['a model, the card kept', '?model=E143&mock=kept', 'model', 'E118', null, ['true', 'E118', null, ',,']],
        ['a model, files on a card in memory', '?model=E143&mock=pictures', 'model', 'E118', 'go', ['true', 'E118', null, ',,']],
        ['a model, answered no', '?model=E143&mock=pictures', 'model', 'E118', 'no', null],
        ['a lens, no file on the card', '?model=E143&mock=cached', 'opt-lensmodel', LENS, null, ['true', 'E143', LENS, ',,']],
        ['a lens, files on a card in memory', '?model=E143&mock=cached,pictures', 'opt-lensmodel', LENS, 'go', ['true', 'E143', LENS, ',,']],
        ['a lens, answered no', '?model=E143&mock=cached,pictures', 'opt-lensmodel', LENS, 'no', null],
      ]) {
        const { p, until, start } = await open(q);
        await start(good); await until(`!document.getElementById('opt-lensmodel').disabled`); await watch(p);
        await pick(p, id, v);
        const both = await p.ev(`['model', 'opt-lensmodel'].map((x) => document.getElementById(x).disabled).join()`).catch(() => null);
        if (answer) {
          const text = await until(`document.getElementById('ask').open && document.getElementById('ask-text').textContent`, 5000);
          ok(/^This session's card is in memory only: the 2 files on it are gone after this/.test(text ?? ''), `${what}: the question: ${text}`);
          await p.ev(`document.querySelector('#ask-answers [data-answer=${answer}]')?.click(), 0`);
        }
        if (want) { const got = await gone(p, until); ok(both === 'true,true' && J(got) === J(want), `${what}: ${both}, [stopped when it left, model, lens, options] ${J(got)} (want ${J(want)})`); }
        else {
          await sleep(1200);
          const got = await p.ev(`[window.__old === true, window.__player.stopped, document.getElementById('model').value, document.getElementById('opt-lensmodel').value, document.getElementById('model').disabled, document.getElementById('opt-lensmodel').disabled]`);
          ok(J(got) === J([true, false, 'E143', '', false, false]), `${what}, the session goes on: ${J(got)}`);
        }
        await p.close();
      }
      const { p, until } = await open(`?model=E143${opts}`), off = () => p.ev(`['opt-hdmi', 'opt-usb', 'opt-sleep'].map((x) => document.getElementById(x).disabled || document.getElementById(x).closest('label').hidden).join()`), all = await off();
      await watch(p); await pick(p, 'model', 'E118');
      const got = await gone(p, until), none = await off();
      ok(J(got) === J(['false', 'E118', null, ',,']) && all === 'false,false,false' && none === 'true,true,true', `before a start, a body without them: ${J(got)}, the options off ${all}, then ${none}`);
      await p.close();
      // Back to a page whose session was stopped so: it can start again
      const b = await open('?model=E143');
      await b.start(good); await b.until(`!document.getElementById('opt-lensmodel').disabled`); await watch(b.p); await pick(b.p, 'model', 'E118'); await gone(b.p, b.until);
      await b.p.ev(`setTimeout(() => history.back(), 100), 0`);
      const back = await b.until(`new URLSearchParams(location.search).get('model') === 'E143' && !window.__old && window.__player && !window.__player.stopped && document.getElementById('model').value !== '' && [document.getElementById('model').value, document.getElementById('model').disabled, document.getElementById('fwfile').disabled]`, 8000);
      ok(J(back) === J(['E143', false, false]), `Back after a model change: the page is ready for a start: ${J(back)}`);
      await b.p.close();
    }
    // ---- the eye button
    {
      const { p, until, start } = await open(), seen = [];
      await start(good);
      await until(`window.__playPage.status?.phase === 'running' && document.querySelector('[data-ctl="eye"].wired')`);
      const look = () => p.ev(`(() => { const s = window.__playPage.status; return [s.asked, s.device, document.querySelector('[data-ctl="eye"]').classList.contains('on'), document.getElementById('eyecup').textContent]; })()`);
      seen.push(await look());
      for (const want of ['evf', 'tft']) {
        await p.ev(`document.querySelector('[data-ctl="eye"]').click(), 0`);
        await until(`window.__playPage.status.asked === ${J(want)} && !document.querySelector('[data-ctl="eye"].down')`, 5000); await sleep(100);   // (the button's press over: a click in it is not taken)
        seen.push(await look());
      }
      ok(J(seen) === J([['tft', 'tft', false, 'EVF'], ['evf', 'tft', true, 'EVF'], ['tft', 'tft', false, 'EVF']]), `the eye button, the monitor shown throughout: ${J(seen)}`);
      await p.close();
    }
    // ---- the scene before the start
    {
      const { p, until, start } = await open('?model=E143&nvram=off&card=1&debug_api=0');
      const set = (sel, v, types = ['input', 'change']) => p.ev(`(() => { const e = document.querySelector(${J(sel)}); e.value = ${J(String(v))}; for (const t of ${J(types)}) e.dispatchEvent(new Event(t, { bubbles: true })); return 0; })()`);
      await p.ev(`(() => { const w = window.__player.worker, post = w.postMessage.bind(w); window.BOOT = null; w.postMessage = (m, t) => { if (m.type === 'boot') window.BOOT = m.args; return post(m, t); }; return 0; })()`);
      for (const [sel, v] of [['#sc-ev', 7], ['#sc-ev', 5], ['#sc-preset', 'chart'], ['#sc-lv', 1]]) { await set(sel, v); await sleep(250); }
      await p.ev(`document.getElementById('sc-subadd').click(), 0`); await sleep(100);
      const before = await p.ev(`[window.__player.sent.length, document.getElementById('sc-subnote').textContent]`);
      ok(J(before) === J([0, 'no session yet']), `before the start, [inputs sent, Add subject's line]: ${J(before)}`);
      await start(refused); await until(`!document.getElementById('fwfile').disabled`);
      await start(good);
      await until(`window.__playPage.status?.scene?.liveview`, 5000);
      await sleep(300);
      const sent = await p.ev(`window.__player.sent.map((b) => [b.cseq, b.change])`), shown = await p.ev(`['sc-ev', 'sc-preset', 'sc-lv'].map((id) => document.getElementById(id).value)`);
      ok(J(sent) === J([[1, { ev: 5 }], [2, { preset: 'chart' }], [3, { liveview: true }]]), `and once the session runs: ${J(sent)}`);
      ok(J(shown) === J(['5', 'chart', '1']), `the controls then: ${J(shown)}`);
      await set('#sc-ev', 9); await sleep(300);
      ok(J(await p.ev(`(({ cseq, change }) => [cseq, change])(window.__player.sent.at(-1))`)) === J([4, { ev: 9 }]), `control: a change after that is sent at once: ${J(await p.ev('window.__player.sent.at(-1)'))}`);
      const boot = await p.ev('[window.BOOT.nvram, window.BOOT.card, window.BOOT.debug_api ?? null]');
      ok(J(boot) === J(['off', true, null]), `nvram=off, card=1 and debug_api=0 for the Worker, which refuses the first (test_web_args.mjs): ${J(boot)}`);
      await p.close();
    }
    // ---- a drop on a file input, a held key, a second finger, on a running session
    {
      const { p, until, start, drop } = await open('?model=E143');
      await start(good);
      await until(`document.querySelector('[data-ctl="menu"].wired')`);
      await p.ev(`(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'own-file'; document.getElementById('scene').before(i); document.getElementById('cardpanel').open = false; return 0; })()`);
      await drop('#own-file', patch);
      await until(`document.getElementById('own-file').files.length === 1`, 3000);
      const file = () => p.ev(`[[...document.getElementById('own-file').files].map((f) => f.name).join(), document.getElementById('cardpanel').open, document.body.classList.contains('dropping')]`), own = await file();
      ok(J(own) === J(['patch.json', false, false]), `a file dropped on a file input, [its file, the card panel open, drawn as a drop]: ${J(own)}`);
      await drop('#tabs', patch); await sleep(200);
      ok(J((await file()).slice(1)) === J([true, false]), `control: dropped beside it, the page takes it: ${J(await file())}`);

      const count = () => p.ev('window.__player.sent.length'), since = (n) => p.ev(`window.__player.sent.slice(${n}).map((b) => [b.type, b.op ?? b.id, b.action ?? b.value].filter((x) => x !== undefined).join(' '))`);
      const hold = () => p.ev(`(() => { for (const type of ['pointerdown', 'pointerup']) document.querySelector('[data-ctl="menu"]').dispatchEvent(new PointerEvent(type, { pointerId: 31, button: 0, shiftKey: true, bubbles: true, cancelable: true })); return 0; })()`);
      const drawn = () => p.ev(`['latched', 'down'].filter((k) => document.querySelector('[data-ctl="menu"]').classList.contains(k)).join()`);
      await hold();
      const held = await drawn();
      await p.ev(`document.getElementById('restart').click(), 0`); await sleep(200);
      ok(held === 'latched,down' && await drawn() === '', `MENU held, drawn ${J(held)}; after a Restart ${J(await drawn())}`);
      const n = await count();
      await hold();
      await p.ev(`(() => { for (const type of ['pointerdown', 'pointerup']) document.getElementById('powerbtn').dispatchEvent(new PointerEvent(type, { pointerId: 32, button: 0, bubbles: true, cancelable: true })); return 0; })()`); await sleep(200);
      ok(J(await since(n)) === J(['key menu down', 'key menu up', 'control power 0']) && await drawn() === '', `MENU held, then the power's off: ${J(await since(n))}, drawn ${J(await drawn())}`);

      const fingers = (sel, steps) => p.ev(`(async () => { const e = document.querySelector(${J(sel)}), r = e.getBoundingClientRect(); for (const [type, pointerId, x, y] of ${J(steps)}) { e.dispatchEvent(new PointerEvent('pointer' + type, { pointerId, pointerType: 'touch', button: 0, clientX: r.left + x * r.width, clientY: r.top + y * r.height, bubbles: true, cancelable: true })); await new Promise((d) => setTimeout(d, 50)); } return 0; })()`);
      const m = await count(), touches = () => p.ev(`window.__player.sent.slice(${m}).filter((b) => b.type === 'touch').map((b) => [b.action, Math.round(b.x / 90), Math.round(b.y / 60)])`);
      await fingers('#cv', [['down', 41, 0.2, 0.2], ['down', 42, 0.8, 0.8], ['move', 42, 0.7, 0.7], ['move', 41, 0.3, 0.3], ['up', 42, 0.7, 0.7], ['move', 41, 0.4, 0.4], ['up', 41, 0.4, 0.4], ['down', 43, 0.5, 0.5], ['cancel', 43, 0.5, 0.5]]);
      const want = [['down', 2, 2], ['move', 3, 3], ['move', 4, 4], ['up', 4, 4], ['down', 5, 5], ['up', 5, 5]];
      ok(J(await touches()) === J(want), `a second finger during a touch, [action, x, y in tenths]: ${J(await touches())} (want ${J(want)})`);

      await p.ev(`(async () => { document.getElementById('scene').open = true; const c = document.createElement('canvas'); c.width = 64; c.height = 48; const b = await new Promise((r) => { c.getContext('2d').fillRect(0, 0, 9, 9); c.toBlob(r, 'image/png'); }), d = new DataTransfer(), i = document.getElementById('sc-photofile'); d.items.add(new File([b], 'a.png', { type: 'image/png' })); i.files = d.files; i.dispatchEvent(new Event('change')); return 0; })()`);
      ok(await until(`!document.getElementById('sc-markbox').hidden`, 10000), `the picture's copy to draw on: ${await p.ev(`document.getElementById('sc-photonote').textContent`)}`);
      const k = await count();
      await p.ev(`document.getElementById('sc-mark').scrollIntoView({ block: 'center' }), 0`);
      await fingers('#sc-mark', [['down', 51, 0.2, 0.2], ['down', 52, 0.9, 0.9], ['move', 52, 0.8, 0.8], ['up', 52, 0.8, 0.8], ['up', 51, 0.5, 0.6]]);
      await sleep(200);
      const boxes = await p.ev(`window.__player.sent.slice(${k}).map((b) => b.change?.subject?.box?.map((v) => Math.round(v * 10)))`);
      ok(J(boxes) === J([[2, 2, 5, 6]]), `a second finger while a box is drawn, the boxes in tenths: ${J(boxes)}`);
      await p.close();
    }
    // ---- the wheel and the sliders, on a running session
    {
      const { p, until, start } = await open();
      await start(good);
      await until(`document.getElementById('sess-line').textContent !== ''`);
      const sent = (n) => p.ev(`window.__player.sent.slice(${n}).filter((b) => b.type !== 'control').map((b) => b.type === 'dial' ? b.id + ' ' + b.detents : b.type === 'tilt' ? 'tilt ' + b.roll + ' ' + b.pitch : b.type)`);
      const count = () => p.ev('window.__player.sent.length');
      const wheel = async (sel, o, n = 1) => { const k = await count(); await p.ev(`(() => { for (let i = 0; i < ${n}; i++) document.querySelector(${J(sel)}).dispatchEvent(new WheelEvent('wheel', ${J({ bubbles: true, cancelable: true, ...o })})); return 0; })()`); return sent(k); };
      for (const [what, sel, o, n, want] of [
        ['a notch over the screen', '#screen', { deltaY: 120 }, 1, ['main 1']],
        ['with Shift', '#screen', { deltaY: 120, shiftKey: true }, 1, ['sub 1']],
        ['with Shift on macOS', '#screen', { deltaX: -120, shiftKey: true }, 1, ['sub -1']],
        ['a notch over the main dial', '[data-dial=main]', { deltaY: -120 }, 1, ['main -1']],
        ['a swipe over the main dial', '[data-dial=main]', { deltaY: 4 }, 20, ['main 1', 'main 1']],
        ['a swipe sideways over the sub dial', '[data-dial=sub]', { deltaX: 30 }, 5, []],
      ]) { const got = await wheel(sel, o, n); ok(J(got) === J(want), `the wheel, ${what}: ${J(got)} (want ${J(want)})`); }

      const move = (sel, v) => p.ev(`(() => { const e = document.querySelector(${J(sel)}); e.value = ${J(String(v))}; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); return 0; })()`);
      const layers = () => p.ev(`(() => { const s = window.__playPage.status.scene, out = (i, f) => document.querySelector('#sc-layers input[data-li="' + i + '"][data-lf="' + f + '"]')?.parentElement.querySelector('output').textContent;
        return s ? s.layers.map((l, i) => [l.name, l.depth_m, l.speed, Number(out(i, 'depth_m')), Number(out(i, 'speed'))]) : null; })()`);
      // each layer's distance and speed on the sliders are the scene's
      const follow = async (when) => { await until(`document.querySelectorAll('#sc-layers input').length > 0`); await sleep(300); const l = await layers(); ok(l?.length > 0 && l.every(([, d, s, dd, ss]) => d === dd && s === ss), `the layers' sliders ${when}, [name, m, m/s, shown m, shown m/s]: ${J(l)}`); return l; };
      await move('#sc-lv', '1'); await until(`window.__playPage.status.scene?.liveview`);
      const first = await follow('at first');
      await move('#sc-layers input[data-li="1"][data-lf="depth_m"]', 30); await until(`window.__playPage.status.scene.layers[1].depth_m !== ${first?.[1][1]}`);
      const moved = await follow('after one is moved');
      ok(moved?.[1][1] !== first?.[1][1], `the layer moved: ${J([first?.[1], moved?.[1]])}`);
      const restart = async () => { await p.ev(`document.getElementById('restart').click(), 0`); await until(`!window.__playPage.status.scene && !window.__playPage.status.tilt`); await sleep(200); };
      await restart();
      await move('#sc-lv', '1'); await until(`window.__playPage.status.scene?.liveview`);
      const again = await follow('after a Restart');
      ok(J(again) === J(first), `and they are the first ones: ${J(again)}`);
      await move('#sc-preset', 'moving'); await until(`window.__playPage.status.scene.preset === 'moving'`);
      const other = await follow('from the preset static to moving');
      ok(J(other?.map((l) => l[0])) === J(first?.map((l) => l[0])) && J(other) !== J(first), `control: the same names, other values: ${J(other)}`);

      const tilts = () => p.ev(`['tilt-roll', 'tilt-pitch'].map((id) => document.getElementById(id).value + ' ' + document.getElementById(id + '-v').textContent)`);
      const tiltIs = async (want, what) => { const s = want.map((v) => `${v} ${v}°`); await until(`JSON.stringify(['tilt-roll', 'tilt-pitch'].map((id) => document.getElementById(id).value + ' ' + document.getElementById(id + '-v').textContent)) === ${J(J(s))}`, 3000); const got = await tilts(); ok(J(got) === J(s), `the tilt sliders ${what}: ${J(got)} (want ${J(s)})`); };
      await move('#tilt-roll', 30); await until(`window.__playPage.status.tilt?.[0] === 30`);
      await tiltIs([30, 0], 'after a tilt');
      await restart();
      await tiltIs([0, 0], 'after a Restart');
      const k = await count();
      await move('#tilt-pitch', 5); await until(`window.__playPage.status.tilt?.[1] === 5`);
      ok(J(await sent(k)) === J(['tilt 0 5']), `pitch moved after it: ${J(await sent(k))}`);
      await move('#tilt-roll', 50);
      await tiltIs([0, 5], 'after a tilt the session refuses');
      await p.ev(`window.__player.api('/api/input', { type: 'tilt', roll: -20, pitch: 10 }).then(() => 0)`);
      await tiltIs([-20, 10], 'after a tilt the page\'s sliders did not send');
      await p.close();
    }
    for (const p of pages) ok(p.thrown.length === 0, `thrown on the page, caught by nothing: ${J(p.thrown)}`);
  } catch (e) {
    ok(false, `${e.stack || e}`.slice(0, 600));
  } finally { c.cleanup(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  return { bad: t.bad, checks: t.checks };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--browser');
  let n = 0;
  for (const [flag, what, fn] of [['--units', 'the page\'s wheel', pagectlUnits], ['--browser', 'the page\'s files, wheel and sliders in Chrome', pagectlBrowser]]) {
    if (!all && !argv.includes(flag)) continue;
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    if (r.not_run) notRun(what, r.not_run);
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
