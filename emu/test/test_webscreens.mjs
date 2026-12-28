// The player's two pages (web/play.html, web/index.html, web/ui.css) in five windows, in headless Chrome with a session
// running, on the monitor and on the viewfinder (emu/README.md, the player's page):
//   390 x 844, 844 x 390 and 768 x 1024 with a touch screen, 1280 x 720 and 1440 x 900 with a mouse
//     - no sideways scroll: the document's scrollWidth is its clientWidth (the window without a vertical scrollbar, 15 px
//       on Linux, none on macOS), and innerWidth (which a phone widens to what overflows) is the window's width
//     - without a scroll, the whole screen, the four arrows, OK, MENU and the shutter lie inside the window and a
//       pointer at the centre of each reaches it. The other controls may need a scroll (at 844 x 390: INFO, the EVF's
//       row, the mode dial, the multi-selector, AF-ON, the lever, ISO, power, REC, the top and the front buttons)
//     - every visible button, menu and slider of the camera and of the page's head, scrolled into view, is what a
//       pointer at its centre reaches: nothing covers it, the screen that stays in view on a small window included
//     - a touch (a mouse press on the last two) at three known points of the canvas is sent as the same coordinates of
//       the 900 x 600 screen, whatever the canvas's size; none on the viewfinder, which has no touch panel
//     - the keys' hints and the Shift+click note with a mouse only, the Hold button's note with a finger only
//   web/index.html: the firmware file's line above the camera before the start, below it once the session runs
//   Controls: without the style sheet's rules for the window's size, every window but 768 x 1024 has something outside
//     it; a button covered, and an element too wide, are found
//   node emu/test/test_webscreens.mjs [--png DIR] [--page play|index] [--windows 1024x768,667x375t]
//       (OM_EMU_MODEL: the body, E143, one with a viewfinder; index.html takes its .BIN from OM_BIN, OM_FW_DIR or fw/;
//       --png: a picture of every window; --windows: these instead, t: with a touch screen)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';
import { atEnd } from '../host/atend.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const WINDOWS = [[390, 844, true], [844, 390, true], [768, 1024, true], [1280, 720, false], [1440, 900, false]];
// what the first screenful holds: the screen, the arrows, OK, MENU, the shutter
const FIRST = ['#screen', ...['up', 'down', 'left', 'right', 'ok', 'menu', 's2'].map((id) => `[data-ctl="${id}"]`)];
const POINTS = [[35, 465], [450, 300], [880, 20]];

// In the page: what of FIRST is outside the window or not reached at its centre, unscrolled; then the visible controls
// that a pointer at their centre does not reach, scrolled into view; the page left at its top
const LOOK = `(() => {
  const own = (el) => { const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (hit === el || el.contains(hit)); };
  const name = (el) => el.dataset.ctl ?? el.dataset.pos ?? el.dataset.mode ?? (el.id || el.outerHTML.slice(0, 60));
  scrollTo(0, 0);
  const outside = ${J(FIRST)}.filter((s) => { const el = document.querySelector(s), r = el.getBoundingClientRect(); return !(r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && own(el)); });
  const all = [...document.querySelectorAll('#cam button, .head button, .head select, .head input')].filter((el) => el.checkVisibility());
  const covered = all.filter((el) => { el.scrollIntoView({ block: 'center', inline: 'center' }); return !own(el); }).map(name);
  scrollTo(0, 0);
  const s = document.querySelector('#screen').getBoundingClientRect(), shown = (q) => [...document.querySelectorAll(q)].some((el) => el.checkVisibility());
  return { width: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, inner: innerWidth, outside, covered, controls: all.length, screen: [s.width, s.height].map(Math.round),
    evf: document.querySelector('#screen').classList.contains('evf'), keys: shown('#cam kbd'), mouse: shown('.mousenote'), finger: shown('.touchnote') };
})()`;

async function look(p, t, where, { png, windows }) {
  const { ok } = t, sent = () => p.ev('window.TOUCHES.splice(0)');
  for (const [w, h, touch] of windows) {
    await p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
    await p.S('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await p.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const at = `${where}, ${w} x ${h}`, v = await p.ev(LOOK);
    t.sizes.push(`${at}: ${v.screen.join(' x ')}`);
    if (png) await p.screenshot(path.join(png, `${at.replace(/[^\w]+/g, '-')}.png`));
    ok(v.width === v.client && v.inner === w, `${at}: the document is ${v.width} px wide in ${v.client}, innerWidth ${v.inner}`);
    ok(v.outside.length === 0, `${at}: not whole in the first screenful: ${J(v.outside)}`);
    ok(v.covered.length === 0 && v.controls > 40, `${at}: of ${v.controls} controls, not reached at their centre: ${J(v.covered)}`);
    ok(v.keys === !touch && v.mouse === !touch && v.finger === touch, `${at}: the keys' hints ${v.keys}, the mouse's note ${v.mouse}, the finger's ${v.finger}`);
    const r = await p.ev(`(() => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
    for (const [X, Y] of POINTS) {
      const x = r[0] + X / 900 * r[2], y = r[1] + Y / 600 * r[3];
      if (touch) {
        await p.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await p.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else for (const type of ['mousePressed', 'mouseReleased']) await p.S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      const got = await sent(), want = v.evf ? [] : [['down', X, Y], ['up', X, Y]];
      ok(J(got) === J(want), `${at}: a touch at (${X}, ${Y}) sent ${J(got)} (want ${J(want)})`);
    }
  }
}

async function controls(p, t, where) {
  const { ok } = t, size = (w, h) => p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await size(1440, 900);
  await p.ev(`(() => { const c = document.createElement('div'); c.id = 'over'; const r = document.querySelector('[data-ctl="menu"]').getBoundingClientRect();
    c.style.cssText = 'position:absolute;width:20px;height:20px;left:' + (r.left + r.width / 2 - 10) + 'px;top:' + (r.top + scrollY + r.height / 2 - 10) + 'px'; document.body.append(c); })()`);
  const over = await p.ev(LOOK);
  ok(J(over.covered) === '["menu"]' && J(over.outside) === J(['[data-ctl="menu"]']), `${where}, control: MENU covered: ${J([over.covered, over.outside])}`);
  await p.ev(`document.getElementById('over').style.cssText = 'width:3000px;height:1px'; 0`);
  const wide = await p.ev(LOOK);
  ok(wide.width > wide.client, `${where}, control: an element of 3000 px scrolls sideways`);
  await p.ev(`(() => { document.getElementById('over').remove(); const s = [...document.styleSheets].find((x) => x.href?.endsWith('ui.css'));
    for (let i = s.cssRules.length; i-- > 0;) if (/width|height/.test(s.cssRules[i].media?.mediaText ?? '')) s.deleteRule(i);
    document.querySelector('#screen').style.width = '100%'; })()`);
  for (const [w, h] of WINDOWS) {                     // (the tablet's window holds them so too, with a screen 400 px wide)
    await size(w, h);
    const v = await p.ev(LOOK);
    ok(v.outside.length > 0 || w === 768, `${where}, control: without the rules for the window's size, ${w} x ${h} holds everything`);
  }
}

export async function webScreens({ png = null, pages = ['play', 'index'], windows = WINDOWS } = {}) {
  const bad = [], t = { checks: 0, bad, sizes: [], not_run: [], ok: (cond, what) => { t.checks++; if (!cond) bad.push(what); } };
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs'), { binPin } = await import('../host/blobs.mjs');
  const chrome = defaultChrome();
  if (!chrome) { t.not_run.push(['both pages', NO_CHROME]); return t; }
  const prof = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'webscreens-'));
  let child = null, server = null, c = null, log = '';
  const stop = () => {
    child?.kill('SIGTERM');
    server?.close(); c?.cleanup(); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  const off = atEnd(stop);   // (also when a signal ends this test: the player is in a group of its own)
  const until = async (p, expr, what, ms = 180000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await p.ev(expr)) return; await sleep(200); } throw new Error(`${what}: not within ${ms / 1000} s: ${await p.ev(`document.getElementById('ovl').textContent + ' ' + document.getElementById('status').textContent`)}`); };
  // the monitor, then the viewfinder by the eye sensor's button; the touches are kept, not sent on
  const run = async (p, where) => {
    await until(p, `document.getElementById('phase').textContent === 'running' && document.getElementById('poster').style.display === 'none'`, `${where}: a running session`);
    if (where === 'index.html') t.ok(await p.ev(`document.getElementById('fwbar').getBoundingClientRect().top > document.getElementById('cam').getBoundingClientRect().bottom`), 'index.html, running: the firmware file\'s line is below the camera');
    await look(p, t, `${where}, monitor`, { png, windows });
    await p.ev(`document.querySelector('[data-ctl="eye"]').click(); 0`);
    await until(p, `document.querySelector('#screen').classList.contains('evf')`, `${where}: the viewfinder`);
    await look(p, t, `${where}, viewfinder`, { png, windows });
    await controls(p, t, where);
    t.ok(p.thrown.length === 0, `${where}: thrown on the page, caught by nothing: ${JSON.stringify(p.thrown)}`);
  };
  const keep = (b) => `(${b}?.type === 'touch' && TOUCHES.push([${b}.action, ${b}.x, ${b}.y]))`;
  try {
    c = await startChrome({ chrome, prof: path.join(prof, 'chrome'), name: 'webscreens' });
    if (pages.includes('play')) {
      child = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--model', MODEL, '--no-browser', '--nvram', 'off', '--card', 'off', '--out', path.join(prof, 'play')],
        { env: testCards(), stdio: ['ignore', 'pipe', 'pipe'] });         // (in the test's process group: what stops the test stops it)
      child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
      let url = null;
      for (let i = 0; i < 600 && !url; i++) { await sleep(200); url = /play: (http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(log)?.[1] ?? null; }
      if (!url) throw new Error(`the player gave no address within 120 s: ${log.slice(-400)}`);
      const p = await openPage(c, url, { waitLoad: true });
      await p.ev(`(() => { const f = window.fetch; window.TOUCHES = []; window.fetch = (u, o) => { const b = o?.method === 'POST' && String(u).startsWith('/api/input') ? JSON.parse(o.body) : null; return ${keep('b')} ? Promise.resolve(new Response('{}')) : f(u, o); }; })()`);
      await run(p, 'play.html');
      await p.close();
      child.kill('SIGTERM'); child = null;
    }
    const { OM_BIN, OM_FW_DIR } = process.env, pin = binPin(MODEL_INFO);
    const bin = [OM_BIN, OM_FW_DIR && path.join(OM_FW_DIR, MODEL_INFO.bin), pin && path.join(EMU, '..', pin.rel)].find((f) => f && path.basename(f) === MODEL_INFO.bin && fs.existsSync(f));
    if (pages.includes('index') && !bin) t.not_run.push(['web/index.html', `no ${MODEL_INFO.bin} (OM_BIN, OM_FW_DIR, fw/)`]);
    else if (pages.includes('index')) {
      const TYPES = { '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
      server = http.createServer((q, s) => {
        const file = path.join(EMU, path.normalize(new URL(q.url, 'http://x').pathname));
        if (!/^\/(web|src|refs|scenarios)\//.test(file.slice(EMU.length)) || !fs.existsSync(file)) { s.writeHead(404); s.end(); return; }
        s.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(s);
      });
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      const p = await openPage(c, `http://127.0.0.1:${server.address().port}/web/index.html?model=${MODEL}&nvram=0&card=0`, { waitLoad: true });
      await until(p, '!!window.__playPage', 'index.html: the page');
      const first = await p.ev(`document.getElementById('fwbar').getBoundingClientRect().top < document.getElementById('cam').getBoundingClientRect().top`);
      t.ok(first, 'index.html before the start: the firmware file\'s line is above the camera');
      await p.ev(`(() => { const f = __player.api.bind(__player); window.TOUCHES = []; __player.api = (u, b) => (String(u).startsWith('/api/input') && ${keep('b')} ? Promise.resolve(new Response('{}')) : f(u, b)); })()`);
      const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
      await p.S('DOM.setFileInputFiles', { files: [bin], nodeId });
      await run(p, 'index.html');
    }
  } catch (e) { t.ok(false, e.message); } finally { off(); stop(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const opt = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
  const png = opt('--png'), page = opt('--page'), sizes = opt('--windows')?.split(',').map((x) => [...x.match(/\d+/g).map(Number), x.endsWith('t')]);
  if (png) fs.mkdirSync(png, { recursive: true });
  const t = await webScreens({ png, ...(page ? { pages: [page] } : {}), ...(sizes ? { windows: sizes } : {}) });
  console.log(`the pages in five windows in Chrome (${process.env.OM_EMU_MODEL || 'E143'}): ${t.checks - t.bad.length}/${t.checks}`);
  t.sizes.forEach((x) => console.log('   the screen:', x));
  t.bad.forEach((x) => console.log('  ', x));
  t.not_run.forEach(([name, why]) => notRun(name, why));
  process.exit(t.bad.length ? 1 : 0);
}
