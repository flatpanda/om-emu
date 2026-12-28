// The lens on the browser player's page (web/index.html), used as a person does: headless Chrome on the published tree
// (bin/site.mjs) with real mouse and key events (but on the menus, whose popup is the system's: their value set and
// their change event sent). A lens change starts the camera again (index.html changeLens), so what has to come through
// it is checked on the camera that runs after it. Four groups at once, each in a Chrome and profile of its own:
//   menu     (no firmware) E143 before any start: every lens of the catalogue picked: the zoom control and the scene
//            panel's slider show its range, ends, lever, prime and line, the address its key; none again: 8..150 free;
//            the zoom dragged with the mouse, then another lens: held to its range; the address opened with a lens; a
//            change of body keeps the lens, and a body with a built-in lens (E129, E132, E145) drops it, names its own
//            and has the menu off
//   wrong    E146 with the 100-400 picked and E143's .BIN chosen: the start refused, the menu and the zoom control still
//            the 100-400's, the zoom moved to 300 mm; then E146's own .BIN: the session has the lens, at 300 mm
//   change   E143 patched, with its settings and card kept: a setting changed and saved by the menu's close, and at once
//            another lens: the new camera has the lens, the patch, the setting and the scene; the zoom slider moves the
//            camera's; a picture, then a prime, none asked for, a Lumix, the picture on the card each time, and the zoom
//            control with the new lens's range at every moment of the start; the page loaded by hand waits for a start
//   refuse   E143: the cached firmware forgotten, then another lens: refused, the menu back, the same session running
//            on, and a status without a lens, a failed start's, leaves the picked one on the zoom control; and E145, started: its menu off, its zoom control its own lens's
//   node emu/test/test_weblens.mjs [--group NAME]... [--png DIR]      (needs Chrome and the .BINs, $OM_FW_DIR)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELS } from '../src/fw/models.mjs';
import { LENSES, BUILTIN_LENSES } from '../src/lab/lenses.mjs';
import { startChrome, openPage, defaultChrome, NO_CHROME } from '../host/chrome.mjs';
import { buildSite, serveSite } from '../bin/site.mjs';
import { notRun } from './testrun.mjs';

const J = JSON.stringify, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const K = { LUMIX: 'panasonic-12-60-3.5-5.6', L12_50: 'olympus-12-50-3.5-6.3', L100_400: 'olympus-100-400-5-6.3', L150_600: 'olympus-150-600-5-6.3' };
const SID = 571, VALUE = 3200;                  // the front upper button's function -> off, as test/test_nvram.mjs sets it
const PRIME = Object.values(LENSES).find((l) => l.zoom.length === 1).key;
const fnum = (n) => String(Number(n.toFixed(1)));
const binOf = (model) => { const d = process.env.OM_FW_DIR, f = d && path.join(d, MODELS[model].bin); return f && fs.existsSync(f) ? fs.realpathSync(f) : null; };

// what the page shows of the lens
const SEEN = `(() => { const q = (id) => document.getElementById(id), z = q('lens-zoom'), f = q('sc-focal'), m = q('opt-lensmodel'), s = window.__playPage?.status;
  return { menu: m.value, off: m.disabled, name: m.selectedOptions[0]?.textContent, query: new URLSearchParams(location.search).get('lens_model'), model: q('model').value,
    zoom: [z.min, z.max, z.value], text: q('lensbar').querySelector('output').textContent, panel: [f.min, f.max, f.value], zoomOff: z.disabled, tag: q('lens-tag').textContent,
    ends: [q('lens-wide').textContent, q('lens-tele').textContent], lever: !q('zoom-w').hidden, line: q('sc-lens').hidden ? null : q('sc-lens').textContent.split(' · ')[0],
    note: q('optnote').textContent, fw: q('fwstatus').textContent, phase: s?.phase ?? null, mount: s?.lens_mount?.key ?? null, focal: s?.scene?.lens?.focal_mm ?? null,
    live: s?.scene?.liveview ?? null, loaded: s?.nvram?.loaded ?? null, saves: s?.nvram?.saves ?? null, patch: s?.patch?.files ?? null }; })()`;
const RUNNING = `(() => { const p = window.__playPage; return p?.status?.phase === 'running' && p.drawn?.seq >= 1 && document.readyState === 'complete'; })()`;

// the zoom control's lens as the catalogue has it, against what the page shows; '' or what differs
function differs(v, key) {
  const l = LENSES[key], zoom = l ? l.zoom : [8, 150], prime = zoom.length === 1;
  const end = (i) => `${zoom.at(i)} mm${l ? `f/${fnum(l.wide.at(i))}` : '–'}`;
  const want = { menu: key ?? '', query: key ?? null, range: [String(zoom[0]), String(zoom.at(-1))], panel: [String(zoom[0]), String(zoom.at(-1))], zoomOff: prime, tag: l ? (prime ? 'prime' : '') : 'no lens',
    ends: [end(0), prime ? '' : end(-1)], lever: !!l?.power, line: l ? l.name : null };
  const got = { ...v, range: v.zoom.slice(0, 2), panel: v.panel.slice(0, 2) };
  return Object.keys(want).filter((k) => J(got[k]) !== J(want[k])).map((k) => `${k} ${J(got[k])}, want ${J(want[k])}`)
    .concat(v.text === `${v.zoom[2]} mm` && v.zoom[2] === v.panel[2] ? [] : [`the text ${v.text}, the sliders at ${v.zoom[2]} and ${v.panel[2]}`]).join('; ');
}

// a page of a group's Chrome, with the hands of its user
async function hands(chrome, url) {
  const errors = [];
  const p = await openPage(chrome, 'about:blank', { waitLoad: true, onEvent: (m) => { if (m.method === 'Runtime.exceptionThrown') errors.push(J(m.params.exceptionDetails).slice(0, 400)); } });
  // everything the zoom control showed since the page was ready
  await p.S('Page.addScriptToEvaluateOnNewDocument', { source: `window.__shown = []; setInterval(() => { const z = document.getElementById('lens-zoom'); if (!window.__playPage || !z) return; const v = z.min + '-' + z.max + ' ' + document.getElementById('lens-tag').textContent; if (!window.__shown.includes(v)) window.__shown.push(v); }, 20);` });
  const until = async (x, ms = 120000) => { for (const end = Date.now() + ms; ;) { const v = await p.ev(x, 20000).catch(() => null); if (v) return v; if (Date.now() > end) return null; await sleep(100); } };
  await p.S('Page.navigate', { url });
  await until(`location.href !== 'about:blank' && document.readyState === 'complete'`, 60000);
  const h = {
    ...p, errors, until,
    seen: () => p.ev(SEEN),
    ready: () => until(`!!window.__playPage && document.readyState === 'complete'`, 60000),
    running: () => until(RUNNING, 240000),
    goto: async (u) => { await p.S('Page.navigate', { url: u }); await until(`location.href === ${J(u)} && !!window.__playPage && document.readyState === 'complete'`, 60000); },
    pick: (id, value) => p.ev(`(() => { const s = document.getElementById('${id}'); if (s.disabled) return false; s.value = ${J(value)}; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`),
    file: async (id, f) => { const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: `#${id}` }); await p.S('DOM.setFileInputFiles', { nodeId, files: [f] }); },
    // the zoom control's thumb dragged with the mouse to the part `to` (0..1) of its way
    drag: async (to) => {
      const r = await p.ev(`(() => { const e = document.getElementById('lens-zoom'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left, y: b.top + b.height / 2, w: b.width, at: (e.value - e.min) / (e.max - e.min) }; })()`);
      const x = (at) => r.x + 8 + (r.w - 16) * at, ev = (type, at) => p.S('Input.dispatchMouseEvent', { type, x: x(at), y: r.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await ev('mousePressed', r.at);
      for (const k of [0.25, 0.5, 0.75, 1]) await ev('mouseMoved', r.at + (to - r.at) * k);
      await ev('mouseReleased', to);
    },
    key: async (code, key, vk) => { for (const type of ['rawKeyDown', 'keyUp']) { await p.S('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk }); await sleep(60); } },
    input: (body) => p.ev(`(async () => { const d = await (await window.__player.api('/api/input?sync=1', ${J(body)})).json(); return d.error ?? d.result?.error ?? null; })()`, 120000),
    pictures: () => p.ev(`(async () => ((await (await window.__player.api('/api/card')).json()).files ?? []).filter((f) => !f.dir && f.path.startsWith('DCIM/')).map((f) => [f.path, f.size]))()`, 120000),
    setting: (id) => p.ev(`(async () => (await (await window.__player.api('/api/debug', { op: 'setting', setting: ${id} })).json()).setting?.value ?? null)()`, 60000),
    // the page of the next session: the one marked is gone, and the camera runs
    restarted: () => until(`!window.__old && ${RUNNING}`, 240000),
    ready_again: () => until(`!window.__old && !!window.__playPage && document.readyState === 'complete'`, 60000),
    mark: () => p.ev('window.__old = true'),
  };
  return h;
}

const GROUPS = {
  async menu({ page, base, ok }) {
    const url = (q) => `${base}web/index.html?${q}`, p = await page(url('model=E143'));
    await p.ready();
    ok(!differs(await p.seen(), null), `no lens: ${differs(await p.seen(), null)}`);
    const wrong = [];
    for (const key of Object.keys(LENSES)) { await p.pick('opt-lensmodel', key); const d = differs(await p.seen(), key); if (d) wrong.push(`${key}: ${d}`); }
    ok(!wrong.length, `${Object.keys(LENSES).length} lenses picked before a start, wrong on ${wrong.length}: ${wrong.slice(0, 3).join(' | ')}`);
    await p.pick('opt-lensmodel', '');
    ok(!differs(await p.seen(), null), `none picked again: ${differs(await p.seen(), null)}`);
    await p.drag(0.6);
    const free = await p.seen();
    ok(Number(free.zoom[2]) > 80 && Number(free.zoom[2]) < 110 && !differs(free, null), `the free zoom dragged to 0.6: ${J(free.zoom)} ${free.text} ${differs(free, null)}`);
    await p.pick('opt-lensmodel', K.L100_400);
    const tele = await p.seen();
    ok(!differs(tele, K.L100_400) && Number(tele.zoom[2]) === Math.max(100, Number(free.zoom[2])), `at once the 100-400: ${J(tele.zoom)} ${differs(tele, K.L100_400)}`);
    await p.shot('before-start-100-400');
    await p.drag(1);
    ok((await p.seen()).zoom[2] === '400', `dragged to its tele end: ${J((await p.seen()).zoom)}`);
    await p.pick('opt-lensmodel', K.L12_50);
    ok((await p.seen()).zoom[2] === '50' && !differs(await p.seen(), K.L12_50), `then the 12-50, held at 50 mm: ${J((await p.seen()).zoom)}`);
    await p.goto(url(`model=E143&lens_model=${K.L150_600}`));
    ok(!differs(await p.seen(), K.L150_600), `the address opened with the 150-600: ${differs(await p.seen(), K.L150_600)}`);
    const body = async (m) => { await p.mark(); await p.pick('model', m); await p.until(`!window.__old && !!window.__playPage && document.readyState === 'complete' && document.getElementById('model').value === '${m}'`, 60000); return p.seen(); };
    const to = await body('E146');
    ok(to.model === 'E146' && !differs(to, K.L150_600), `the OM-1 II keeps the lens: ${differs(to, K.L150_600)}`);
    for (const m of Object.keys(BUILTIN_LENSES)) {
      await p.goto(url(`model=E143&lens_model=${K.L150_600}`));
      const b = await body(m);
      ok(b.off && b.menu === '' && b.query === null && b.name === `${BUILTIN_LENSES[m][1]} (built in)` && J(b.zoom) === J(['4.5', '18', '4.5']) && J(b.ends) === J(['4.5 mmf/2', '18 mmf/4.9']) && b.tag === '' && b.lever, `${m}'s built-in lens: ${J(b)}`);
    }
    await p.shot('before-start-builtin');
  },

  async wrong({ page, base, ok }) {
    const p = await page(`${base}web/index.html?model=E146`);
    await p.ready();
    await p.pick('opt-lensmodel', K.L100_400);
    await p.file('fwfile', binOf('E143'));
    ok(await p.until(`document.getElementById('fwstatus').textContent.startsWith('could not start')`), `E143's .BIN on the E146 refused: ${(await p.seen()).fw}`);
    const v = await p.seen();
    ok(!differs(v, K.L100_400) && !v.off && v.phase === null, `then the zoom control: ${differs(v, K.L100_400)}`);
    await p.drag(2 / 3);
    const set = Number((await p.seen()).zoom[2]);
    ok(set > 270 && set < 330, `the zoom dragged before the start: ${set} mm`);
    await p.shot('wrong-bin-100-400');
    await p.file('fwfile', binOf('E146'));
    ok(await p.running(), 'E146 runs from its own .BIN');
    ok(await p.until(`window.__playPage.status.scene?.lens?.focal_mm === ${set}`, 30000), `the camera's focal length is the one set before the start: ${(await p.seen()).focal}, want ${set}`);
    const r = await p.seen();
    ok(r.mount === K.L100_400 && !differs(r, K.L100_400) && Number(r.zoom[2]) === set, `the session's lens: ${r.mount} ${J(r.zoom)} ${differs(r, K.L100_400)}`);
  },

  async change({ page, base, ok, note, tmp }) {
    // (a patch of 16 bytes of the main block's 0xFF tail padding, as test/test_identify.mjs changes them)
    const patch = path.join(tmp, 'padding.json');
    fs.writeFileSync(patch, J([{ block: 0, offset: MODELS.E143.rom_len - 0x100, old: Buffer.alloc(16, 0xff).toString('base64'), new: Buffer.from('om-emu test_lens').toString('base64') }]));
    const p = await page(`${base}web/index.html?model=E143&debug_api=1`);
    await p.ready();
    await p.file('opt-patch', patch);
    await p.file('fwfile', binOf('E143'));
    ok(await p.running(), `the patched E143 runs: ${(await p.seen()).fw}`);
    const v0 = await p.seen();
    ok(!v0.off && !differs(v0, null) && J(v0.patch) === J(['padding.json']), `running: the menu on, no lens, patched: ${J([v0.off, v0.patch])} ${differs(v0, null)}`);
    const live = await p.input({ type: 'scene', change: { liveview: true } });
    ok(live === null, `live view on: ${live}`);
    // a setting, saved as the menu closes, and the lens at once after the save: its write is the closing session's
    const was = await p.setting(SID);
    await p.input({ type: 'token', token: `SET:${SID}=${VALUE}` });
    await p.key('KeyM', 'm', 77);
    await p.input({ type: 'token', token: 'WAIT:1000' });
    const saves = (await p.seen()).saves;
    await p.key('KeyM', 'm', 77);
    ok(was !== VALUE && await p.until(`window.__playPage.status.nvram.saves > ${saves}`, 30000), `the menu's close saves setting ${SID}, ${was} before: ${saves} saves, then ${(await p.seen()).saves}`);
    let shot = [];
    const change = async (key, what) => {
      await p.mark();
      const t0 = Date.now();
      ok(await p.pick('opt-lensmodel', key ?? ''), `${what}: the menu takes a pick`);
      if (!ok(await p.restarted(), `${what}: the camera runs again: ${(await p.seen()).fw}`)) return null;
      const zoom = LENSES[key]?.zoom[0];
      if (zoom !== undefined) await p.until(`window.__playPage.status.scene?.lens?.focal_mm === ${zoom} && document.getElementById('lens-zoom').value === '${zoom}'`, 30000);
      else await p.until('window.__playPage.status.scene', 30000);
      await p.until(`!document.getElementById('opt-lensmodel').disabled`, 10000);
      const v = await p.seen();
      note(`${what}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      ok(v.mount === key && !v.off && !differs(v, key) && (zoom === undefined || v.focal === zoom), `${what}: ${v.mount}, ${v.focal} mm, ${differs(v, key)}`);
      ok(v.live === true && J(v.patch) === J(['padding.json']) && J(v.loaded) === J(['M', 'E']) && v.fw.includes('from the cache'), `${what}, what came with it: ${J([v.live, v.patch, v.loaded, v.fw])}`);
      const now = await p.setting(SID);
      ok(now === VALUE, `${what}: setting ${SID} is ${now}, want ${VALUE}`);
      const shown = await p.ev('window.__shown'), z = LENSES[key]?.zoom ?? [8, 150];
      ok(shown.length === 1 && shown[0].startsWith(`${z[0]}-${z.at(-1)} `), `${what}: the zoom control from the page's load to the running camera: ${J(shown)}`);
      ok(J(await p.pictures()) === J(shot), `${what}: the picture on the card: ${J(await p.pictures())}`);
      return v;
    };
    await change(K.L100_400, 'the 100-400');
    await p.shot('changed-100-400');
    await p.drag(0.5);
    const mid = Number((await p.seen()).zoom[2]);
    ok(mid > 225 && mid < 275 && await p.until(`window.__playPage.status.scene.lens.focal_mm === ${mid}`, 20000), `its zoom dragged: the slider at ${mid}, the camera at ${(await p.seen()).focal}`);
    // a picture, and at once the prime
    for (const i of [{ type: 'token', token: 'WAIT:100' }, { type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' }, { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }, { type: 'token', token: 'WAIT:3000' }]) {
      const e = await p.input(i); if (e) ok(false, `${J(i)}: ${e}`);
    }
    shot = await p.pictures();
    ok(shot.length === 1, `a picture on the card: ${J(shot)}`);
    await change(PRIME, `the prime ${PRIME}`);
    await change(null, 'none asked for');
    const last = await change(K.LUMIX, 'the Lumix 12-60');
    // the page loaded again by hand, at the same address (a carry is for its own address alone), is a plain start: no
    // carry left, and nothing starts by itself (a start has the file input off before the page is complete)
    await p.mark();
    await p.S('Page.reload');
    ok(await p.ready_again(), 'the page loaded again by hand');
    const v = await p.seen(), left = await p.ev(`[sessionStorage.getItem('om-emu-lens-carry'), document.getElementById('fwfile').disabled]`);
    ok(last && J(left) === J([null, false]) && v.phase === null && !differs(v, K.LUMIX), `loaded again by hand it waits for a start, with the lens: carry and file input off ${J(left)}, ${v.phase} ${differs(v, K.LUMIX)}`);
  },

  async refuse({ page, base, ok }) {
    const p = await page(`${base}web/index.html?model=E143&lens_model=${K.L12_50}`);
    await p.ready();
    await p.file('fwfile', binOf('E143'));
    ok(await p.running(), 'E143 runs with the 12-50 of the address');
    await p.ev(`document.getElementById('fwclear').click(), true`);
    await p.until(`document.getElementById('fwstatus').textContent.includes('is gone')`, 20000);
    await p.mark();
    await p.pick('opt-lensmodel', K.L100_400);
    await sleep(1500);
    const v = await p.seen(), seq = await p.ev('window.__playPage.status.lab_ns');
    ok(await p.ev('window.__old === true') && v.note.startsWith('no change to the ') && v.note.includes('not cached') && v.phase === 'running' && !v.off && v.mount === K.L12_50 && !differs(v, K.L12_50), `refused without a cached firmware: ${J([v.note, v.phase, v.off])} ${differs(v, K.L12_50)}`);
    ok(await p.until(`window.__playPage.status.lab_ns > ${seq}`, 20000), 'the session runs on');
    // (a status as a start's failure gives it, without a lens; the session's next one comes over it)
    const held = await p.ev(`(async () => { const s = window.__player.status; window.__player.message({ type: 'status', doc: { seq: s.seq + 0.5, phase: 'error', error: { message: 'a test' } } }); const t0 = performance.now(); while (document.getElementById('phase').textContent !== 'error' && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 1)); return [document.getElementById('phase').textContent, document.getElementById('lens-zoom').min, document.getElementById('lens-zoom').max]; })()`);
    ok(J(held) === J(['error', '12', '50']), `a status without a lens: ${J(held)}`);
    await p.close();
    const t = await page(`${base}web/index.html?model=E145`);
    await t.ready();
    await t.file('fwfile', binOf('E145'));
    ok(await t.running(), `E145 runs: ${(await t.seen()).fw}`);
    await t.until(`window.__playPage.status.lens_mount`, 10000);
    await sleep(500);
    const b = await t.seen();
    ok(b.off && b.mount === 'builtin-tg-7' && b.lever && b.zoom[0] === '4.5' && b.zoom[1] === '18' && b.query === null, `the TG-7 running: ${J(b)}`);
  },
};

export async function weblensBrowser(names = Object.keys(GROUPS), png = null) {
  const bad = [], notes = [];
  let checks = 0;
  const chrome = defaultChrome(), none = ['E143', 'E145', 'E146'].filter((m) => !binOf(m));
  if (!chrome || none.length) return { bad, notes, checks, not_run: !chrome ? NO_CHROME : `no .BIN of ${none.join(', ')} in $OM_FW_DIR` };
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'weblens-')), site = path.join(tmp, 'site');
  buildSite(site);
  const { server, base } = await serveSite(site, '/om-emu/');
  try {
    await Promise.all(names.map(async (name) => {
      const own = path.join(tmp, name), ok = (cond, what) => { checks++; if (!cond) bad.push(`${name}: ${what}`); return !!cond; };
      fs.mkdirSync(path.join(own, 'chrome'), { recursive: true });
      const c = await startChrome({ chrome, prof: path.join(own, 'chrome'), name: `weblens ${name}` }), pages = [];
      const page = async (url) => { const h = await hands(c, url); h.shot = (f) => (png ? h.screenshot(path.join(png, `${f}.png`)) : null); pages.push(h); return h; };
      const t0 = Date.now();
      try { await GROUPS[name]({ page, base, ok, note: (x) => notes.push(`${name}: ${x}`), tmp: own }); } catch (e) { ok(false, `stopped: ${e.stack}`); } finally {
        for (const h of pages) ok(!h.errors.length, `exceptions on the page: ${h.errors.join(' | ')}`);
        notes.push(`${name}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
        c.cleanup();
      }
    }));
  } finally { server.close(); await sleep(200); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  return { bad, notes, checks };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), names = a.flatMap((x, i) => (x === '--group' ? [a[i + 1]] : [])), png = a.includes('--png') ? path.resolve(a[a.indexOf('--png') + 1]) : null;
  const unknown = names.filter((n) => !Object.hasOwn(GROUPS, n));
  if (unknown.length) { console.error(`test_weblens: no group ${unknown.join(', ')} (${Object.keys(GROUPS).join(', ')})`); process.exit(2); }
  if (png) fs.mkdirSync(png, { recursive: true });
  const r = await weblensBrowser(names.length ? names : undefined, png);
  if (r.not_run) notRun('the browser page\'s lens in Chrome', r.not_run);
  else console.log(`the browser page's lens in Chrome: ${r.checks - r.bad.length}/${r.checks}`);
  r.notes.forEach((x) => console.log('   note:', x));
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
