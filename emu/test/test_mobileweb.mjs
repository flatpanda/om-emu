// The browser player on a phone (web/index.html, web/ui.mjs, web/ui.css, web/away.mjs, emu/README.md):
//   mobileUnits(): the finger's dial (createDialDrag), what a browser says out of memory (memoryText), what an ended page
//     left (runMark), lab time while the page is hidden (createAway, on a clock of the test's), the card's sectors in
//     pages and its snapshot (src/lab/sdcard.mjs SectorStore), the kept card in parts and one of the form before
//     (web/opfs.mjs, on test/fakeopfs.mjs), a buffer given back (giveBack), the raw frame against its definition
//   mobileWeb(): E143 in headless Chrome at a phone's window, 390 x 844 at 3 device pixels to one with a touch screen,
//     then on its side and a tablet's, by touches of the browser's own (Input.dispatchTouchEvent):
//     - the half press held, then the full press by a second finger, both let go: four inputs in that order
//     - a finger over the dial: a detent each 14 px, and no press of the button under it; a tap is a press still
//     - a second finger on the monitor is not sent; a hold selects no text; two quick taps do not zoom
//     - half press, shutter, both dials, MENU and the arrows in the first screenful, each 34 px high or more
//     - the page hidden: lab time stands, and goes on when shown; one the user paused stays paused
//     - no OPFS, no memory, a page its browser stopped: each its message
//     - the canvas has the camera's 900 x 600 pixels at 3 device pixels to one
//     Controls: a mouse's page (1440 x 900) has none of it: a drag over the dial sends nothing, hidden does not pause,
//     the rules for a finger do not apply; without them on the phone, a held label's text can be selected
//   node emu/test/test_mobileweb.mjs [--units] [--png DIR]    (the .BIN: OM_BIN, OM_FW_DIR or fw/)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { notRun } from './testrun.mjs';
import { createDialDrag, DRAG_PX, memoryText, runMark } from '../web/ui.mjs';
import { createAway, AWAY_MS } from '../web/away.mjs';
import { SectorStore, SdCard, cardImage, cardFrozen, cardFromImage } from '../src/lab/sdcard.mjs';
import { giveBack } from '../src/util/bytes.mjs';
import { pattern } from '../src/lab/rawframe.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const J = JSON.stringify, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tally = () => { const t = { checks: 0, bad: [], not_run: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export async function mobileUnits() {
  const t = tally(), { ok } = t;
  const walk = (d, pts) => pts.map(([x, y]) => d.move(x, y));
  {
    const d = createDialDrag();
    ok(d.move(100, 0) === 0, 'a dial not touched does not turn');
    d.start(50, 50);
    ok(J(walk(d, [[50 + DRAG_PX - 1, 50], [50 + DRAG_PX, 50], [50 + 3 * DRAG_PX, 52], [50 + 2 * DRAG_PX, 52]])) === '[0,1,2,-1]' && d.dragged(), 'a finger to the right turns +, back turns -');
    d.start(50, 50);
    ok(!d.dragged() && J(walk(d, [[52, 50 - DRAG_PX], [52, 50 + DRAG_PX]])) === '[1,-2]', 'up turns +, down -; a new touch has not turned it yet');
    d.end();
    ok(d.move(500, 500) === 0, 'a finger lifted turns nothing');
  }
  const mem = ['RangeError: WebAssembly.Memory(): could not allocate memory', 'Array buffer allocation failed', 'Uncaught RangeError: Out of memory'];
  ok(mem.every((x) => memoryText(x)?.includes('no memory')) && ['not a firmware', 'RangeError: Invalid array length', undefined].every((x) => memoryText(x) === null), 'out of memory is told from other errors');
  {
    const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
    ok(runMark(store).last() === null, 'no page before: no line');
    const a = runMark(store); a.hidden(true);
    ok(m.size === 0, 'a page whose camera has not started leaves nothing');
    a.start(false);
    ok(/stopped this page/.test(runMark(store).last()) && runMark(store).last() === null, 'a page stopped in view: told once');
    a.hidden(true);
    ok(/in the background/.test(runMark(store).last()), 'a page dropped while hidden');
    a.start(false); a.end();
    ok(runMark(store).last() === null, 'a page left in order: no line');
    const no = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() { throw new Error('no'); } };
    ok(runMark(no).last() === null && (runMark(no).start(false), true), 'a browser without the storage: no line');
  }
  {
    let paused = false, dirty = false, at = 0, timer = null, log = [];
    const away = createAway({ paused: () => paused, dirty: () => dirty, soon: () => log.push('soon'), control: (op) => { log.push(op); paused = op === 'pause'; }, now: () => at, setTimer: (fn, ms) => { timer = [fn, ms]; return 1; }, clearTimer: () => { timer = null; } });
    const run = (ms) => { for (const end = at + ms; timer && at + timer[1] <= end;) { const [fn, w] = timer; at += w; timer = null; fn(); } };
    const said = () => log.splice(0).join(' ');
    away.hidden(); away.hidden(); away.shown(); away.shown();
    ok(said() === 'pause resume', 'hidden, then shown: lab time stands, then goes on, once each');
    dirty = true; away.hidden(); run(2000);
    ok(said() === 'soon' && away.waiting, 'a card not saved yet: its save is asked for first');
    dirty = false; run(200);
    ok(said() === 'pause', 'saved: then lab time stands');
    away.shown(); said(); dirty = true; away.hidden(); run(AWAY_MS + 200);
    ok(said() === 'soon pause', 'a card that is never at rest: AWAY_MS at most');
    away.shown(); said(); away.hidden(); away.shown(); run(AWAY_MS * 2);
    ok(said() === 'soon' && !away.waiting, 'shown before that: nothing was paused');
    dirty = false; paused = true; away.hidden(); away.shown();
    ok(said() === '', 'control: time the user paused stays so');
  }
  {
    const s = new SectorStore(), b = (n) => new Uint8Array(512).fill(n);
    s.set(5, b(1)).set(130, b(2)).set(5, Uint8Array.of(7));
    const g = s.get(5);
    ok(s.size === 2 && g.length === 512 && g[0] === 7 && g[1] === 0 && s.get(6) === undefined && !s.has(6) && J([...s.keys()].sort((x, y) => x - y)) === '[5,130]', 'sectors: set, get, has, a short one filled with zeros');
    g[0] = 99;
    ok(s.get(5)[0] === 7, 'sectors: get gives a copy');
    const still = s.snapshot();
    s.set(5, b(3)); s.delete(130); s.set(9, b(4)); still.set(6, b(5));
    ok(still.get(5)[0] === 7 && still.get(130)[0] === 2 && !still.has(9) && !s.has(6) && s.get(5)[0] === 3 && !s.has(130) && s.size === 2 && still.size === 3, 'sectors: a snapshot and its store do not see each other\'s writes');
    let threw = 0;
    for (const [k, v] of [[-1, b(1)], [0.5, b(1)], [1, new Uint8Array(513)]]) try { s.set(k, v); } catch (e) { threw += e instanceof RangeError; }
    ok(threw === 3, 'sectors: a sector number or a length that is none is refused');
  }
  {
    const card = new SdCard();
    for (let i = 0; i < 20000; i += 1) card.data.set(i * 2, new Uint8Array(512).fill(i % 255 + 1));       // (more than one part of the image)
    const want = createHash('sha256').update(cardImage(card)).digest('hex'), sha = (c) => createHash('sha256').update(cardImage(c)).digest('hex');
    const still = cardFrozen(card), h = createHash('sha256');
    let first = true;
    for (const p of still.parts()) { h.update(p); if (first) { first = false; card.data.set(0, new Uint8Array(512)); card.data.set(39998, new Uint8Array(512)); } }
    ok(h.digest('hex') === want && sha(card) !== want, 'the card frozen, written to in the middle of its parts: the image as it was');
    const { FakeDir, installFakeOpfs } = await import('./fakeopfs.mjs'), OPFS = await import('../web/opfs.mjs');
    const root = new FakeDir(), undo = installFakeOpfs(root);
    try {
      const kept = await OPFS.storeCard(cardFrozen(card), null, 'c'), back = await OPFS.loadCard('c');
      const m = JSON.parse(root.dump()['c/' + Object.keys(root.dump()).map((x) => x.split('/')[1]).find((x) => x.endsWith('.json'))]);
      ok(kept.save === 1 && back.save === 1 && sha(cardFromImage(back.bytes)) === sha(card) && m.version === 2 && m.parts.length > 2, `the kept card in ${m.parts?.length} parts, read back`);
      const file = [...root.entries.get('c').entries].find(([k]) => !k.endsWith('.json'))[1], man = [...root.entries.get('c').entries].find(([k]) => k.endsWith('.json'))[1];
      const v2 = man.bytes;
      man.bytes = new TextEncoder().encode(J({ version: 1, save: 7, len: file.bytes.length, sha256: createHash('sha256').update(file.bytes).digest('hex') }));
      const old = await OPFS.loadCard('c');
      ok(old.save === 7 && sha(cardFromImage(old.bytes)) === sha(card), 'a card kept by the version before (one sha256) is read');
      file.bytes = file.bytes.slice(); file.bytes[file.bytes.length - 1] ^= 1;
      const why = [];
      for (const v of [man.bytes, v2]) { man.bytes = v; await OPFS.loadCard('c').then(() => why.push(null), (e) => why.push(e.message)); }
      ok(why.every((x) => x?.includes('is damaged')), `control: one byte changed is refused in both forms: ${J(why)}`);
    } finally { undo(); }
  }
  {
    const whole = new Uint8Array(4096), part = new Uint8Array(4096).subarray(8, 16);
    giveBack(whole); giveBack(part); giveBack(null);
    ok((typeof ArrayBuffer.prototype.transfer !== 'function' || whole.length === 0) && part.length === 8, 'a buffer given back is empty, one that holds more is left');
  }
  {
    // the raw frame's definition (src/lab/rawframe.mjs, A-RAWFRAME-1), pixel by pixel, on a size whose rows end in a part of a group
    for (const G of [{ bits: 12, width: 54, height: 7, stride: 60 }, { bits: 12, width: 60, height: 6, stride: 60 }]) {
      const g = G, data = pattern(g);
      let bad = 0;
      for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x += 2) {
        const o = y * (data.length / g.height) + Math.floor(x / 10) * 16 + x % 10 / 2 * 3, p0 = data[o] | (data[o + 1] & 0xF) << 8, p1 = data[o + 1] >> 4 | data[o + 2] << 4;
        const B = Math.round(4095 * y / (g.height - 1)), R = Math.round(4095 * x / (g.width - 1));
        if (p0 !== (y & 1 ? 2048 : R) || p1 !== (y & 1 ? B : 2048)) bad++;
      }
      ok(bad === 0, `the raw frame made by copies: ${bad} pairs differ from its definition`);
    }
  }
  return t;
}

export async function mobileWeb({ png = null } = {}) {
  const t = tally(), { ok } = t;
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs'), { binPin } = await import('../host/blobs.mjs');
  const { serveEmu } = await import('../bin/webmem.mjs');
  const chrome = defaultChrome();
  if (!chrome) { t.not_run.push(['a phone\'s page', NO_CHROME]); return t; }
  const { OM_BIN, OM_FW_DIR } = process.env, pin = binPin(MODEL_INFO);
  const bin = [OM_BIN, OM_FW_DIR && path.join(OM_FW_DIR, MODEL_INFO.bin), pin && path.join(EMU, '..', pin.rel)].find((f) => f && path.basename(f) === MODEL_INFO.bin && fs.existsSync(f));
  if (!bin) { t.not_run.push(['a phone\'s page', `no ${MODEL_INFO.bin} (OM_BIN, OM_FW_DIR, fw/)`]); return t; }
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'mobileweb-'));
  let c = null, web = null;
  const until = async (p, expr, what, ms = 180000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await p.ev(expr)) return true; await sleep(50); } throw new Error(`${what}: not within ${ms / 1000} s: ${await p.ev(`document.getElementById('ovl').textContent + ' ' + document.getElementById('s-last').textContent`)}`); };
  const size = async (p, w, h, dpr, touch) => {
    await p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch });
    await p.S('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await p.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  };
  const shot = async (p, name) => { if (png) await p.screenshot(path.join(png, `${name}.png`)); };
  // hidden: what the page sees of a phone whose user goes to another app (headless Chrome keeps its page shown)
  const hide = (p, on) => p.ev(`(() => { for (const [k, v] of [['hidden', ${on}], ['visibilityState', '${on ? 'hidden' : 'visible'}']]) Object.defineProperty(document, k, { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); })()`);
  const at = (p, sel) => p.ev(`(() => { const r = document.querySelector(${J(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, w: r.width, b: r.bottom, t: r.top }; })()`);
  const open = async (query = '', before = null) => {
    const p = await openPage(c, 'about:blank', { waitLoad: true });
    if (before) await p.S('Page.addScriptToEvaluateOnNewDocument', { source: before });
    return { p, go: async () => { await p.S('Page.navigate', { url: `${web.origin}/web/index.html?model=${MODEL}&nvram=0&card=0${query}` }); await until(p, '!!window.__playPage', 'the page', 60000); } };
  };
  const start = async (p) => {
    const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
    await p.S('DOM.setFileInputFiles', { files: [bin], nodeId });
    await until(p, `document.getElementById('phase').textContent === 'running' && document.getElementById('poster').style.display === 'none'`, 'a running session');
    await p.ev(`(() => { const f = __player.api.bind(__player); window.SENT = []; __player.api = (u, b) => { if (String(u).startsWith('/api/input') && b) SENT.push(b); return f(u, b); }; })()`);
  };
  const sent = (p) => p.ev(`SENT.splice(0).map((b) => [b.id ?? b.type, b.action ?? b.detents ?? b.op ?? null])`);
  const touches = (p) => {
    const on = new Map(), pts = () => [...on].map(([id, [x, y]]) => ({ id, x, y }));
    const S = (type, touchPoints) => p.S('Input.dispatchTouchEvent', { type, touchPoints });
    return { down: (id, x, y) => { on.set(id, [x, y]); return S('touchStart', pts()); }, move: (id, x, y) => { on.set(id, [x, y]); return S('touchMove', pts()); },
      up: (id) => { const [x, y] = on.get(id); on.delete(id); return S('touchEnd', on.size ? [{ id, x, y }] : []); } };        // (beside others, the finger lifted)
  };
  const idle = (p) => p.ev('__player.status.idle'), lab = (p) => p.ev('__player.status.lab_ns');
  try {
    web = await serveEmu();
    c = await startChrome({ chrome, prof: path.join(prof, 'chrome'), name: 'mobileweb' });
    const { p, go } = await open();
    await size(p, 390, 844, 3, true);
    await go();
    await shot(p, 'phone-start');
    await start(p);
    await until(p, `matchMedia('(pointer: coarse)').matches`, 'a finger for a pointer', 5000);
    await shot(p, 'phone-running');
    const T = touches(p), S1 = await at(p, '[data-ctl="s1"]'), S2 = await at(p, '[data-ctl="s2"]');

    await sent(p);
    await T.down(1, S1.x, S1.y); await until(p, `(__player.status.pressed ?? []).includes('s1')`, 'the half press', 20000);
    await T.down(2, S2.x, S2.y); await until(p, `(__player.status.pressed ?? []).includes('s2')`, 'the full press', 20000);
    await shot(p, 'phone-half-and-full-press');
    await T.up(2); await T.up(1);
    await until(p, `!(__player.status.pressed ?? []).length`, 'both let go', 20000);
    const keys = await sent(p);
    ok(J(keys) === J([['s1', 'down'], ['s2', 'down'], ['s2', 'up'], ['s1', 'up']]), `half press held, full press by a second finger: ${J(keys)}`);

    const dial = '[data-dial="main"]', plus = await at(p, `${dial} button[data-d="1"]`);
    const draw = async (from, dx, dy, n = 12) => { await T.down(3, from.x, from.y); for (let i = 1; i <= n; i++) await T.move(3, from.x + dx * i / n, from.y + dy * i / n); await T.up(3); await sleep(400); };
    const sum = (l) => l.filter(([k]) => k === 'main').reduce((s, [, n]) => s + n, 0);
    await draw(plus, 3 * DRAG_PX + 6, 0);
    const right = await sent(p);
    await draw(plus, 0, 2 * DRAG_PX + 6);
    const down = await sent(p);
    ok(sum(right) >= 2 && sum(right) <= 3 && right.every(([k]) => k === 'main') && sum(down) <= -1 && sum(down) >= -2, `a finger over the dial: right ${J(right)}, down ${J(down)}`);
    await T.down(3, plus.x, plus.y); await T.up(3); await sleep(400);
    const tap = await sent(p);
    ok(J(tap) === '[["main",1]]', `a tap on the dial's + is one detent: ${J(tap)}`);
    const scrolled = await p.ev('scrollY');
    ok(scrolled === 0, `the finger over the dial did not scroll the page: ${scrolled}`);

    const cv = await at(p, '#cv');
    await T.down(1, cv.x, cv.y); await T.down(2, cv.x + 40, cv.y + 20); await T.move(2, cv.x + 60, cv.y + 30); await T.up(2); await T.up(1); await sleep(200);
    const two = await sent(p);
    ok(J(two.filter(([, a]) => a !== 'move')) === '[["touch","down"],["touch","up"]]', `a second finger on the monitor is not sent: ${J(two)}`);

    // text: a long press on a label; two quick taps on a key: no zoom
    const label = await at(p, '#cam .lbl');
    const select = async () => { await p.ev('getSelection().removeAllRanges(); 0'); await p.ev(`getSelection().selectAllChildren(document.querySelector('#cam .lbl')); 0`); return p.ev(`[getComputedStyle(document.querySelector('#cam .lbl')).userSelect, String(getSelection())]`); };
    await T.down(1, label.x, label.y); await sleep(900); await T.up(1);
    const held = await p.ev('String(getSelection())'), style = await select();
    ok(held === '' && style[0] === 'none', `a held label selects no text: ${J([held, style])}`);
    const menu = await at(p, '[data-ctl="menu"]');
    for (let i = 0; i < 2; i++) { await T.down(1, menu.x, menu.y); await T.up(1); await sleep(60); }
    await sleep(500);
    const zoom = await p.ev(`[visualViewport.scale, getComputedStyle(document.querySelector('#cam')).touchAction, getComputedStyle(document.querySelector('${dial}')).touchAction, getComputedStyle(document.documentElement).overscrollBehaviorY]`);
    ok(J(zoom) === '[1,"manipulation","none","contain"]', `two quick taps do not zoom, a pull does not reload: ${J(zoom)}`);

    for (const [name, w, h, dpr] of [['phone', 390, 844, 3], ['phone-side', 844, 390, 3], ['tablet', 768, 1024, 2]]) {
      await size(p, w, h, dpr, true);
      const out = [];
      for (const s of ['[data-ctl="s1"]', '[data-ctl="s2"]', '[data-dial="main"]', '[data-dial="sub"]', '[data-ctl="menu"]', '[data-ctl="ok"]', '[data-ctl="up"]', '[data-ctl="down"]']) { const r = await at(p, s); if (r.t < 0 || r.b > h || r.h < 34) out.push([s, r.t, r.b, r.h]); }
      ok(out.length === 0, `${name}: not in the first screenful, or under 34 px high: ${J(out)}`);
      const g = await p.ev(`[document.getElementById('cv').width, document.getElementById('cv').height, devicePixelRatio, document.getElementById('cv').getBoundingClientRect().width]`), joy = await at(p, '.joy .b');
      ok(g[0] === 900 && g[1] === 600 && g[2] === dpr && joy.h >= 38, `${name}: the canvas ${J(g)}, a multi-selector button ${joy.h} px`);
      if (name !== 'phone') await shot(p, `${name}-running`);
    }
    await size(p, 390, 844, 3, true);

    // the background
    await hide(p, true);
    await until(p, `__player.status.idle === 'off'`, 'lab time stands while hidden', 20000);
    const l0 = await lab(p); await sleep(1500); const l1 = await lab(p);
    await hide(p, false);
    await until(p, `__player.status.idle === 'wall' && __player.status.lab_ns > ${l1}`, 'lab time goes on when shown', 20000);
    ok(l0 === l1, `hidden: lab time ${l0}, then ${l1}`);
    await p.ev(`document.getElementById('pause').click(); 0`);
    await until(p, `__player.status.idle === 'off'`, 'paused by the user', 20000);
    await hide(p, true); await sleep(400); await hide(p, false); await sleep(800);
    ok(await idle(p) === 'off', 'time the user paused stays so after the background');
    // a key held as the page is hidden is let go
    await p.ev(`document.getElementById('pause').click(); 0`); await until(p, `__player.status.idle === 'wall'`, 'resumed', 20000); await sent(p);
    await T.down(1, S1.x, S1.y); await until(p, `(__player.status.pressed ?? []).includes('s1')`, 'the half press again', 20000);
    await hide(p, true); await sleep(300); await hide(p, false);
    const let_go = await sent(p);
    ok(J(let_go) === '[["s1","down"],["s1","up"]]', `a key held when the page is hidden is let go: ${J(let_go)}`);
    await T.up(1);

    // a page its browser stopped, then loaded again in the same tab: the mark it left is there (put back
    // after the pagehide: the page of a killed renderer cannot be driven on here)
    const mark = await p.ev(`Object.entries(sessionStorage).find(([k]) => k === 'om-emu run')?.[1] ?? null`);
    await p.S('Page.navigate', { url: `${web.origin}/web/index.html?model=${MODEL}&nvram=0&card=0&n=2` });
    await until(p, `!!window.__playPage && location.search.includes('n=2')`, 'the page again', 60000);
    const left = await p.ev(`document.getElementById('ovl').textContent`);
    await p.ev(`addEventListener('pagehide', () => sessionStorage.setItem('om-emu run', 'shown')); 0`);
    await p.S('Page.navigate', { url: `${web.origin}/web/index.html?model=${MODEL}&nvram=0&card=0&n=3` });
    await until(p, `!!window.__playPage && location.search.includes('n=3')`, 'the page a third time', 60000);
    await until(p, `/cached firmware/.test(document.getElementById('fwstatus').textContent)`, 'the firmware kept from the first start', 30000);
    const stopped = await p.ev(`document.getElementById('ovl').textContent`), line = await p.ev(`document.getElementById('fwstatus').textContent`);
    ok(mark === 'shown' && !/stopped this page/.test(left) && /stopped this page/.test(stopped) && /stopped this page.*cached firmware/.test(line), `the mark ${mark}; left in order: ${J(left)}; stopped: ${J([stopped, line])}`);
    await shot(p, 'phone-stopped-page');
    await p.close();

    // no OPFS, and no memory for the lab (the Worker's own errors, by a Worker whose start is changed)
    const worker = (js) => `{ const W = Worker; window.Worker = class extends W { constructor(u, o) { super(URL.createObjectURL(new Blob([${J(js)} + '\\nawait import(' + JSON.stringify(String(new URL(u, location.href))) + ');postMessage({type:"progress",stage:"shim"});'], { type: 'text/javascript' })), o); const q = [], post = this.postMessage.bind(this); let ready = false; this.addEventListener('message', (e) => { if (e.data?.stage === 'shim') { ready = true; for (const a of q.splice(0)) post(...a); } }); this.postMessage = (...a) => { if (ready) post(...a); else q.push(a); }; } }; }`;
    {
      const { p: q, go: g } = await open('', worker(`Object.defineProperty(navigator, 'storage', { value: undefined });`));
      await size(q, 390, 844, 3, true); await g();
      await until(q, `/at each visit/.test(document.getElementById('fwstatus').textContent)`, 'the line without OPFS', 30000).catch((e) => ok(false, e.message));
      const says = await q.ev(`[document.getElementById('fwstatus').textContent, document.getElementById('optnote').textContent]`);
      ok(/not cached/.test(says[0]) && /keeps no settings and no card/.test(says[1]), `no OPFS: ${J(says)}`);
      await shot(q, 'phone-no-opfs');
      await q.close();
    }
    {
      const { p: q, go: g } = await open('', worker(`WebAssembly.Memory = class { constructor() { throw new RangeError('WebAssembly.Memory(): could not allocate memory'); } };`));
      await size(q, 390, 844, 3, true); await g();
      await until(q, `/no memory left/.test(document.getElementById('ovl').textContent)`, 'the line without memory', 30000).catch((e) => ok(false, e.message));
      await shot(q, 'phone-no-memory');
      await q.close();
    }

    // controls: a desktop's page
    {
      const { p: d, go: g } = await open();
      await size(d, 1440, 900, 1, false); await g(); await start(d);
      await sent(d);
      const b = await at(d, `${dial} button[data-d="1"]`), M = (type, x, y) => d.S('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
      await M('mousePressed', b.x, b.y); for (let i = 1; i < 8; i++) await M('mouseMoved', b.x + 8 * i, b.y); await M('mouseReleased', b.x + 60, b.y); await sleep(300);
      const none = await sent(d);
      await hide(d, true); await sleep(800); const still = await idle(d); await hide(d, false);
      const css = await d.ev(`[getComputedStyle(document.querySelector('#cam .lbl')).userSelect, getComputedStyle(document.querySelector('#cam')).touchAction, getComputedStyle(document.documentElement).overscrollBehaviorY, document.querySelector('.joy .b').getBoundingClientRect().height, sessionStorage.length]`);
      ok(none.length === 0 && still === 'wall' && J(css) === '["auto","auto","auto",28,0]', `control, a mouse's page: a drag over the dial sent ${J(none)}, hidden ${still}, ${J(css)}`);
      await d.close();
    }
  } catch (e) { ok(false, e.message); } finally { c?.cleanup(); web?.close(); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  return t;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--png'), png = i < 0 ? null : process.argv[i + 1];
  if (png) fs.mkdirSync(png, { recursive: true });
  const u = await mobileUnits(), w = process.argv.includes('--units') ? null : await mobileWeb({ png });
  console.log(`the browser player on a phone: units ${u.checks - u.bad.length}/${u.checks}${w ? `; in Chrome (${process.env.OM_EMU_MODEL || 'E143'}) ${w.checks - w.bad.length}/${w.checks}` : ''}`);
  [...u.bad, ...(w?.bad ?? [])].forEach((x) => console.log('  ', x));
  w?.not_run.forEach(([name, why]) => notRun(name, why));
  process.exit(u.bad.length || w?.bad.length ? 1 : 0);
}
