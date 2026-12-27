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
//     - the eye button with the monitor shown throughout, as in a menu that stays there: lit while the eye is at the
//       finder, and the next click takes it away
//     - the wheel over the screen and over a dial
//     - the layers' sliders after a Restart and from the preset static to moving, whose layers have the same names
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
  try {
    const open = async (query = '') => {
      const chosen = [];                       // the file dialogs the page opened: the input's node
      const p = await openPage(c, `http://127.0.0.1:${server.address().port}/web/index.html${query}`, { waitLoad: true, onEvent: (m) => { if (m.method === 'Page.fileChooserOpened') chosen.push(m.params.backendNodeId); } });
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
