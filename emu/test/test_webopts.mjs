// The controls the pages got on 2026-12-27 (web/play.html, web/index.html, web/ui.mjs advancedRows): a card's lock switch,
// the display on the HDMI port, the settings as a file, the pictures' position, metering by the frame, camapp 3 on the
// bodies before the OM-1, and why the page asks for the .BIN again.
//   weboptsUnits     without firmware: what each control may do in each state; a settings file's line; its text without a
//                    serial number; the route /api/settings-text on a headless Player: its refusals, the load's text in
//                    the session log and not in the status; the bodies camapp 3 is offered on; both pages' elements
//   weboptsMock      Chrome on the Worker that stands in for the lab (test/mockworker.mjs): an outdated cache's words;
//                    the camapp option on E144 alone of E144, E143 and E118, and gone with a switch to E143
//   weboptsBrowser   (firmware, Chrome) one page, the node player's (play) or the browser player's (web), by its own
//                    controls. E143: the frame metered; a DVI monitor plugged in; the card out, locked, in, and back; the
//                    settings saved, one changed, the file loaded: the old value (control: the other one before), a
//                    damaged file refused; a place, in the picture taken then and not in the one before; the session
//                    saved, with zeros for the serial number, and played back (play). web: the kept firmware made an
//                    outdated one: the page says why it asks, the card and the settings are there, and the .BIN starts.
//                    E144: camapp 3 chosen and a picture taken under it; what the body has not said so
//   node emu/test/test_webopts.mjs [--units] [--mock] [--browser play|web] [--png DIR]   (OM_EMU_MODEL: E143, E144)
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { advancedRows, settingsLoaded, sceneCarry, portRows } from '../web/ui.mjs';
import { withoutSerial } from '../src/fw/settext.mjs';
import { modelDoc, MODEL_LIST } from '../src/fw/modeldoc.mjs';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url))), J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const IDS = ['card-lock', 'card2-lock', 'hdmi-sink', 'settings-save', 'settings-load', 'settings-file', 'pos-lat', 'pos-lon', 'pos-set', 'pos-off', 'sc-meter'];

export async function weboptsUnits() {
  const t = tester(), { ok } = t;
  const doc = (more = {}) => ({ session: true, usb: { cable: 'out' }, card2: { present: false, kind: null, sectors: null, file: null }, lock: [null, null], settings: null, position: { state: 'off' }, ...more });
  const inSlot = { present: true, session: true }, out = { present: false, session: true, locked: true };
  const a = advancedRows(doc(), true, inSlot), b = advancedRows(doc({ card2: { present: false, kind: 'SDHC', sectors: 1 } }), true, out);
  ok(!a.locks[0].use && !a.locks[0].on && /take the card out/.test(a.locks[0].title) && !a.locks[1].use && /no card/.test(a.locks[1].title), `a card in the slot, none in the second: ${J(a.locks)}`);
  ok(b.locks[0].use && b.locks[0].on && b.locks[1].use && !b.locks[1].on, `the cards out: ${J(b.locks)}`);
  ok(a.settings.use && a.position.use && !a.position.on && /no place/.test(a.position.text), `the settings and the position at the start: ${J([a.settings, a.position])}`);
  const fix = advancedRows(doc({ position: { state: 'fix', lat: 1.5, lon: -2 } }), true, inSlot).position;
  ok(fix.on && /1\.5, -2/.test(fix.text), `a place: ${J(fix)}`);
  const none = advancedRows(doc({ lock: ['no pin', 'no pin'], settings: 'no NAND', position: { refused: 'no fill' } }), true, inSlot);
  ok(none.locks.every((l) => l.hidden) && !none.settings.use && none.settings.why === 'no NAND' && !none.position.use && none.position.why === 'no fill' && [none.settings, none.position].every((x) => /not on this camera/.test(x.text)), `a body with none of it: ${J(none)}`);
  for (const [what, r] of [['not read', advancedRows(null, true, null)], ['an error', advancedRows({ error: 'x' }, true, null)], ['no session', advancedRows(doc({ session: false, position: { state: null } }), true, out)], ['not running', advancedRows(doc(), false, out)], ['busy', advancedRows(doc(), true, out, true)]]) {
    ok(![...r.locks, r.settings, r.position].some((x) => x.use) && !r.position.on, `${what}: nothing to use: ${J(r)}`);
  }
  ok(/out of the slot, write-protected/.test(portRows(doc({ card2: { present: false, locked: true, kind: 'SDHC', sectors: 2097152, file: null } }), true).card2.text), 'the second card\'s row says that it is locked');
  // a settings file
  const sections = [{ name: 'Current', settings: 5 }, { name: 'Myset1', settings: 2 }];
  const good = settingsLoaded({ sections, not_taken: [] }, 'a.txt'), odd = settingsLoaded({ sections, not_taken: ['one', 'two', 'three', 'four'], other_camera: 'x' }, 'a.txt');
  ok(/^Loaded a\.txt: 7 settings in 2 parts\..*power lever\.$/.test(good) && /another camera model/.test(odd) && /did not take 4: one \| two \| three …$/.test(odd), `the line after a load: ${J([good, odd])}`);
  const text = '1,OM-1,1009,BHXA12345,Current,current\r\n2,A,1\r\n3\r\n1,OM-1,1009,BHXA12345,Myset1,current\r\n2,B,1,1009,7\r\n3\r\n', bare = withoutSerial(text);
  ok(bare === text.replaceAll('BHXA12345', '000000000') && bare !== text && bare.includes('2,B,1,1009,7'), `the text without a serial number: ${J(bare)}`);

  // the route, on a headless Player
  const { Player } = await import('../src/lab/player.mjs'), { PlayApi } = await import('../src/lab/playapi.mjs'), { createHash } = await import('../src/util/sha256.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const mk = () => { const pl = new Player({ idle: 'off', out: '<out>', replay: null }, { createHash, wallClock: () => performance.now() / 1000 }); return { pl, api: new PlayApi(pl, { tables: null }) }; };
  const ask = async ({ pl, api }, method, body) => {
    const r = api.handle({ method, path: '/api/settings-text', headers: {}, body: body === undefined ? '' : J(body) });
    while (pl.q.length || pl.held.length) pl.tick();
    const res = await r;
    return [res.status, JSON.parse(new TextDecoder().decode(res.body))];
  };
  const p = mk(), gone = await ask(p, 'GET');
  ok(gone[0] === 409 && /^no session/.test(gone[1].error), `a save with no session: ${J(gone)}`);
  for (const body of [{}, { text: 7 }, []]) { const r = await ask(mk(), 'POST', body); ok(r[0] === 400, `POST ${J(body)}: ${J(r)}`); }
  p.pl.log_input({ type: 'settingstext', load: text, seq: 1 }, null, 0);
  p.pl.publish_status();
  ok(p.pl.log[0].input.load === text && !J(p.pl.status_doc).includes('BHXA') && /bytes/.test(p.pl.status_doc.log_tail[0].input.load), `a load in the log, not in the status: ${J(p.pl.status_doc.log_tail)}`);

  // camapp 3 as an option
  const { camappOf } = await import('../src/lab/camapp.mjs'), { startOptions } = await import('../host/startopts.mjs'), { parsePlayArgs } = await import('../host/playcli.mjs');
  const with_ = MODEL_LIST.map((m) => m.model).filter((m) => modelDoc(m).own_steps);
  ok(with_.length === 13 && !['E118', 'E120', 'E122', 'E143', 'E146', 'E147'].some((m) => with_.includes(m)), `offered on ${with_}`);
  const args = parsePlayArgs([]), row = startOptions({ a: args, base: args, nv: { file: null }, cd: { file: null }, patched: null }).find((o) => o.key === 'camapp');
  ok((row !== undefined) === with_.includes(MODEL) && !(row && camappOf('auto') === 3), `the node page's row on ${MODEL}: ${J(row)}`);

  const carried = (sc) => sceneCarry({ preset: 'grey', ev: 10, lens: { focal_mm: 25, aperture: 4, focus_m: 2 }, exposure: { mode: 'auto', shutter_s: 1, iso: 200, comp_ev: 0 }, af_point: [0.5, 0.5], layers: [], ...sc })[0].meter;
  ok(carried({ meter: 'frame' }) === 'frame' && carried({}) === undefined, 'the metering goes with the scene over a lens change');
  // both pages have the same controls, once each
  const pages = ['play.html', 'index.html'].map((f) => fs.readFileSync(path.join(EMU, 'web', f), 'utf8')), part = (html) => html.slice(html.indexOf('id="advanced"'), html.indexOf('</details>', html.indexOf('id="advanced"')));
  for (const html of pages) for (const id of IDS) ok(html.split(`id="${id}"`).length === 2, `${id} in a page: ${html.split(`id="${id}"`).length - 1}`);
  ok(part(pages[0]) === part(pages[1]) && part(pages[0]).length > 500, 'the Advanced part is the same on both');
  // and say the same of what a scene's sound and subjects are to the camera
  for (const name of ['Sound input: ', 'Subject detection: ']) {
    const [x, y] = pages.map((html) => html.split(`<p class="note">${name}`)[1]?.split('</p>')[0].replace(/\s+/g, ' ') ?? '');
    ok(x === y && x.length > 100, `the note "${name.slice(0, -2)}" is the same on both: ${x} | ${y}`);
  }
  return t;
}

// what a page's test has: the page, waits and presses by the page's own controls
async function openWith(c, url, errors = []) {
  const { openPage } = await import('../host/chrome.mjs');
  const p = await openPage(c, url, { waitLoad: true, onEvent: (m) => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); } });
  const until = async (expr, what, ms = 240000) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { const v = await p.ev(expr); if (v) return v; } catch { /* loading */ } await sleep(100); }
    throw new Error(`${what}: not within ${ms / 1000} s: ${J(await p.ev(`['phase', 'fwstatus', 'card-state', 'hdmi-state', 'settings-state', 'pos-state', 'ovl', 'errbox'].map((id) => [id, document.getElementById(id)?.textContent.slice(0, 300)])`))}`);
  };
  const el = (id) => `document.getElementById('${id}')`, get = (id, k = 'textContent') => p.ev(`${el(id)}.${k}`);
  const press = async (id, what = id) => { await until(`!${el(id)}.disabled`, `${what} can be pressed`); await p.ev(`${el(id)}.click()`); };
  const choose = (id, v) => p.ev(`(() => { const e = ${el(id)}; e.value = ${J(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); return e.value; })()`);
  const file = async (sel, f) => {
    const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
    await p.S('DOM.setFileInputFiles', { nodeId, files: [path.resolve(f)] });
  };
  return { p, until, el, get, press, choose, file, errors };
}

export async function weboptsMock() {
  const t = tester(), { ok } = t, { startChrome, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs'), exe = defaultChrome();
  if (!exe) return { bad: t.bad, checks: t.checks, not_run: NO_CHROME };
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-webopts-')));
  const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };
  const server = http.createServer((q, s) => {
    const f0 = path.normalize(path.join(EMU, decodeURIComponent(new URL(q.url, 'http://x').pathname))), f = f0 === path.join(EMU, 'web/worker.mjs') ? path.join(EMU, 'test/mockworker.mjs') : f0;
    if (!f.startsWith(EMU + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404).end(); return; }
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const c = await startChrome({ chrome: exe, prof: path.join(tmp, 'chrome'), name: 'webopts', onCleanup: () => server.close() });
  try {
    const open = async (q) => { const o = await openWith(c, `http://127.0.0.1:${server.address().port}/web/index.html?${q}`); await o.until(`window.__player?.events.some((e) => e.stage === 'cache')`, 'the page'); return o; };
    const first = await open('model=E143'), old = await open('model=E143&mock=outdated');
    const say = [await first.get('fwstatus'), await old.get('fwstatus')];
    ok(/^Choose or drop/.test(say[0]) && !/updated/.test(say[0]) && say[1] === 'why the file is asked for' && await old.get('ovl') === say[1], `an outdated cache's words are shown, a first visit has none: ${J(say)}`);
    await first.p.close(); await old.p.close();
    for (const [m, shown] of [['E144', true], ['E143', false], ['E118', false]]) {
      const o = await open(`model=${m}`);
      ok(await o.p.ev(`document.getElementById('opt-camapp').checkVisibility()`) === shown, `${m}: the camapp option ${shown ? 'shown' : 'not shown'}`);
      if (shown) {
        await o.press('opt-camapp');
        const q = await o.p.ev('location.search');
        await o.choose('model', 'E143');
        await o.until(`location.search.includes('model=E143') && window.__player?.events.some((e) => e.stage === 'cache')`, 'the other model');
        ok(/camapp=3/.test(q) && !/camapp/.test(await o.p.ev('location.search')), `chosen: ${q}; after a switch to E143: ${await o.p.ev('location.search')}`);
      }
      await o.p.close();
    }
  } finally { c.cleanup(); server.close(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
  return t;
}

// a picture's GPS latitude and longitude as degrees, minutes, seconds and their references, or null (Exif 2.3, 4.6.6)
export function gpsOf(b) {
  const at = b.indexOf('Exif\0\0', 0, 'latin1') + 6, le = b.toString('latin1', at, at + 2) === 'II', u16 = (o) => (le ? b.readUInt16LE(at + o) : b.readUInt16BE(at + o)), u32 = (o) => (le ? b.readUInt32LE(at + o) : b.readUInt32BE(at + o));
  const ifd = (o) => new Map(Array.from({ length: u16(o) }, (_, k) => [u16(o + 2 + 12 * k), o + 2 + 12 * k]));
  const gps = ifd(u32(4)).get(0x8825), g = gps === undefined ? null : ifd(u32(gps + 8));
  if (!g?.has(2) || !g.has(4)) return null;
  const angle = (tag) => [0, 1, 2].map((i) => u32(u32(g.get(tag) + 8) + 8 * i) / u32(u32(g.get(tag) + 8) + 8 * i + 4)), ref = (tag) => String.fromCharCode(b[at + g.get(tag) + 8]);
  return [ref(1), ...angle(2), ref(3), ...angle(4)];
}

export async function weboptsBrowser(host, png = null) {
  const t = tester(), { ok } = t, { startChrome, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs'), { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const exe = defaultChrome(), { bin } = MODEL_INFO, dirs = [process.env.OM_FW_DIR, path.join(EMU, '../fw')].filter(Boolean), BIN = dirs.flatMap((d) => [path.join(d, bin), path.join(d, 'old', bin)]).find((f) => fs.existsSync(f));
  if (!exe) return { bad: t.bad, checks: t.checks, not_run: NO_CHROME };
  if (host === 'web' && !BIN) return { bad: t.bad, checks: t.checks, not_run: `no ${bin} ($OM_FW_DIR or fw/)` };
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'webopts-'))), dl = path.join(tmp, 'downloads'), lab = !!MODEL_INFO.hdmi;
  fs.mkdirSync(dl);
  let play = null, server = null, c = null, log = '';
  const killPlay = () => { play?.kill('SIGKILL'); };
  process.on('exit', killPlay);
  try {
    let url;
    if (host === 'play') {
      play = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--model', MODEL, '--no-browser', '--debug-api', '--nvram', 'off', '--card', 'off', ...(lab ? ['--hdmi', 'on'] : [])], { env: { ...process.env, HOME: tmp, OM_EMU_NVRAM: '', OM_EMU_CARD: 'off' }, stdio: ['ignore', 'pipe', 'pipe'] });
      play.stdout.on('data', (d) => { log += d; }); play.stderr.on('data', (d) => { log += d; });
      for (let i = 0; i < 1200 && !url && play.exitCode === null; i++) { await sleep(100); url = /play: (http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(log)?.[1]; }
      if (!url) throw new Error(`play.mjs gave no address: ${log.slice(-600)}`);
    } else {
      const s = await (await import('../bin/site.mjs')).serveSite(EMU, '/');
      server = s.server; url = `${s.origin}/web/index.html?model=${MODEL}&debug_api=1${lab ? '&hdmi=on' : ''}`;
    }
    c = await startChrome({ chrome: exe, prof: path.join(tmp, 'chrome'), name: 'webopts' });
    await c.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    const o = await openWith(c, url), { p, until, get, press, choose, file, errors } = o;
    // the page at two windows' widths, a part of it in view (--png)
    const shots = async (name, sel) => {
      if (!png) return;
      fs.mkdirSync(png, { recursive: true });
      for (const [w, h, touch] of [[1280, 1000, false], [390, 1500, true]]) {
        await p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
        await p.ev(`(async () => { document.querySelector(${J(sel)}).scrollIntoView({ block: 'start' }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()`);
        await p.screenshot(path.join(png, `page-${host}-${MODEL}-${name}-${w}.png`));
        const [wide, client] = await p.ev('[document.documentElement.scrollWidth, document.documentElement.clientWidth]');
        ok(wide <= client, `${name} at ${w}: no sideways scroll, ${wide} in ${client}`);
      }
      await p.S('Emulation.clearDeviceMetricsOverride');
    };
    const api = () => p.ev(host === 'web' ? `(() => { window.T = { api: (q, b) => __player.api(q, b) }; return 1; })()`
      : `(() => { const H = { 'X-Token': new URLSearchParams(location.search).get('t'), 'Content-Type': 'application/json' }; window.T = { api: (q, b) => fetch(q, b === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(b) }) }; return 1; })()`);
    const running = async () => { await until(`document.getElementById('phase').textContent === 'running'`, 'the session'); await api(); };
    const json = (q, b) => p.ev(`T.api(${J(q)}${b === undefined ? '' : `, ${J(b)}`}).then((r) => r.json())`), status = () => json('/api/status?after=0');
    const input = async (inp) => { const r = (await json('/api/input?sync=1', inp)).result; if (r?.error !== null) throw new Error(`${J(inp)}: ${J(r)?.slice(0, 300)}`); return r.record; };
    const wait = (ms) => input({ type: 'token', token: `WAIT:${ms}` });
    const pictures = async () => (await json('/api/card')).files.filter((f) => /\.JPG$/i.test(f.path)).map((f) => f.path);
    const shoot = async () => {
      const had = await pictures();
      for (const [id, action, ms] of [['s1', 'down', 700], ['s2', 'down', 800], ['s2', 'up', 300], ['s1', 'up', 2500]]) { await input({ type: 'key', id, action }); await wait(ms); }
      return (await pictures()).filter((f) => !had.includes(f));
    };
    const read = async (f) => Buffer.from(await p.ev(`T.api('/api/card/file?path=' + encodeURIComponent(${J(f)})).then((r) => r.bytes ? r.bytes() : r.arrayBuffer().then((b) => new Uint8Array(b))).then((b) => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); })`), 'base64');
    const saved = async (re) => { for (let i = 0; i < 600; i++) { const f = fs.readdirSync(dl).filter((x) => re.test(x) && !x.endsWith('.crdownload')); if (f.length) { await sleep(100); const at = path.join(dl, f[0]), b = fs.readFileSync(at); fs.rmSync(at); return b; } await sleep(100); } throw new Error(`no download ${re}: ${fs.readdirSync(dl)}`); };
    const start = async () => { await until('!!window.__playPage', 'the page'); await file('#fwfile', BIN); };

    if (!lab) {                                      // a body before the OM-1: camapp 3, and what it has not
      if (host === 'web') { await until('!!window.__playPage', 'the page'); await shots('start', '.wrap'); await press('opt-camapp'); await start(); }
      await running();
      if (host === 'play') {
        await p.ev(`document.getElementById('cardpanel').open = true; 0`);
        await p.ev(`document.querySelector('[data-start="camapp"]').click(); 0`);
        await press('start-go');
        await until(`document.getElementById('start-state')?.textContent !== '' || document.readyState !== 'complete' || typeof T === 'undefined'`, 'the restart');
        await until(`typeof T === 'undefined' && document.querySelector('[data-start="camapp"]')?.checked`, 'the page back with the option on');
        await running();
      }
      await wait(1000);
      const made = await shoot(), s = await status();
      ok(made.length === 1 && s.phase === 'running' && s.stand_ins.includes('S-TAKEPIC') && !s.stand_ins.includes('S-RELSEQ'), `a picture by the camera's own steps: ${J(made)}, ${J(s.stand_ins)}`);
      await choose('sc-preset', 'chart'); await choose('sc-lv', '1'); await choose('sc-meter', 'frame');
      await until(`T.api('/api/status?after=0').then((r) => r.json()).then((s) => s.scene?.liveview && s.scene.meter === 'frame')`, 'the frame metered');
      await wait(500);
      ok((await status()).phase === 'running', `metering by the frame on ${MODEL}`);
      await p.ev(`document.getElementById('cardpanel').open = true; document.getElementById('advanced').open = true; 0`);
      await until(`document.getElementById('pos-state').textContent !== ''`, 'the Advanced part');
      ok(/not on this camera/.test(await get('settings-state')) === !MODEL_INFO.res_nand && await get('settings-save', 'disabled') === !MODEL_INFO.res_nand && /not on this camera/.test(await get('pos-state')) && await get('pos-set', 'disabled') && await get('card-lockbox', 'hidden'), `what ${MODEL} has not: ${await get('settings-state')} | ${await get('pos-state')}`);
      await shots('panel', '#cardpanel');
      ok(errors.length === 0, `no error in the page: ${errors}`);
      return t;
    }

    if (host === 'web') await start();
    await running();
    await wait(1000);
    // metering by the frame
    await p.ev(`document.getElementById('scene').open = true; document.getElementById('cardpanel').open = true; document.getElementById('advanced').open = true; 0`);
    await choose('sc-preset', 'chart'); await choose('sc-lv', '1');
    await until(`T.api('/api/status?after=0').then((r) => r.json()).then((s) => s.scene?.liveview)`, 'the live view');
    const before = (await status()).scene.meter ?? null;
    await choose('sc-meter', 'frame');
    await until(`T.api('/api/status?after=0').then((r) => r.json()).then((s) => s.scene?.meter === 'frame')`, 'the frame metered');
    await p.ev(`document.getElementById('sc-meter').blur(); 0`);
    await wait(500);
    ok(before === null && await get('sc-meter', 'value') === 'frame' && (await status()).phase === 'running', `metering by the frame: ${before} before`);
    await shots('scene', '#scene');
    // a DVI monitor on the HDMI port
    await until(`!document.getElementById('hdmi-sink').disabled`, 'the display\'s menu');
    await choose('hdmi-sink', 'dvi'); await press('hdmi-plug');
    await until(`document.getElementById('hdmi-state').textContent.startsWith('cable in') && document.getElementById('hdmi-sink').disabled`, 'the plug');
    ok((await status()).hdmi.sink === 'dvi' && await get('hdmi-sink', 'value') === 'dvi', `the display plugged in: ${J((await status()).hdmi)}`);
    await press('hdmi-unplug'); await until(`!document.getElementById('hdmi-sink').disabled`, 'the unplug');
    // the card's lock switch
    const slot = async () => (await json('/api/card')).slot;
    ok(await get('card-lock', 'disabled') && !await get('card-lockbox', 'hidden') && !(await slot()).locked, 'the card in the slot: its switch cannot be moved');
    const lock = async (want) => {
      await press('card-remove'); await press('card-lock', 'the lock switch');
      await until(`document.getElementById('card-lock').checked === ${want} && ${want ? '' : '!'}document.getElementById('card-state').textContent.includes('out of the slot, write-protected')`, 'the switch moved');
      await press('card-insert'); await until(`document.getElementById('card-state').textContent.startsWith('in the slot')`, 'the card in');
      return slot();
    };
    const locked = await lock(true), none = await shoot();
    ok(locked.present && locked.locked && none.length === 0, `the card locked: ${J(locked)}, pictures on it ${J(none)}`);
    if (host === 'play') await shots('locked', '#cardpanel');
    const free = await lock(false), plain = await shoot();
    ok(free.present && !free.locked && plain.length === 1 && gpsOf(await read(plain[0])) === null, `and free again, a picture without a place: ${J([free, plain])}`);
    // the settings as a file: 269 (MODE_ASPECT_RATIO) as it was after another value
    const value = async () => (await input({ type: 'token', token: 'GET:269' })).get.value, was = await value();
    await press('settings-save');
    await until(`/^Saved /.test(document.getElementById('settings-state').textContent)`, 'the settings saved');
    const text = (await saved(/^om-emu-settings|settings/)).toString('latin1'), kept = path.join(tmp, 'mine.txt'), torn = path.join(tmp, 'torn.txt');
    const serial = text.split(',')[3];
    fs.writeFileSync(kept, text.replaceAll(`,${serial},`, ',BHXA12345,'), 'latin1'); fs.writeFileSync(torn, text.replaceAll('\r', ''), 'latin1');
    const other = was === 3 ? 1 : 3;
    await input({ type: 'token', token: `SET:269=${other}` });
    const moved = await value();
    await file('#settings-file', torn);
    await until(`/^not loaded, and nothing was changed/.test(document.getElementById('settings-state').textContent)`, 'a damaged file refused');
    ok(moved === other && await value() === other && /CR LF/.test(await get('settings-state')), `a damaged file: ${await get('settings-state')}`);
    await until(`!document.getElementById('settings-load').disabled`, 'the row free');
    await file('#settings-file', kept);
    await until(`/^Loaded mine\\.txt/.test(document.getElementById('settings-state').textContent)`, 'the settings loaded', 400000);
    ok(await value() === was && !/did not take|another camera/.test(await get('settings-state')), `the settings back: ${moved} -> ${await value()} (was ${was}); ${await get('settings-state')}`);
    ok(!J(await status()).includes('2,MODE_'), 'the status holds no settings text');
    // a place for the pictures
    for (const [id, v] of [['pos-lat', '95'], ['pos-lon', '10']]) await p.ev(`document.getElementById('${id}').value = '${v}'; 0`);
    await press('pos-set');
    ok(/from -90 to 90/.test(await get('pos-state')), `a latitude of 95: ${await get('pos-state')}`);
    for (const [id, v] of [['pos-lat', '-33.5'], ['pos-lon', '151.25']]) await p.ev(`document.getElementById('${id}').value = '${v}'; 0`);
    await press('pos-set');
    await until(`/carry -33\\.5, 151\\.25/.test(document.getElementById('pos-state').textContent)`, 'the place');
    const there = await shoot(), gps = there.length === 1 ? gpsOf(await read(there[0])) : null;
    ok(J(gps) === J(['S', 33, 30, 0, 'E', 151, 15, 0]), `the picture's place: ${J(gps)} in ${J(there)}`);
    await shots('panel', '#cardpanel');
    await press('pos-off');
    await until(`document.getElementById('pos-state').textContent.startsWith('off')`, 'the place off');
    // the session as a file
    await press('save-session');
    const session = (await saved(/session/)).toString('utf8'), doc = JSON.parse(session), load = doc.inputs.filter((e) => e.input.type === 'settingstext');
    ok(load.length === 1 && load[0].input.load.includes('2,MODE_ASPECT_RATIO,') && !session.includes('BHXA12345') && doc.stand_ins.includes('H-SETTEXT'), `the session's file: ${load.length} loads, the serial number ${session.includes('BHXA12345') ? 'in it' : 'not in it'}`);
    if (host === 'play') {
      const E = await import('../checks/lib/env.mjs'), { Player } = await import('../src/lab/player.mjs'), { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs'), notes = [];
      let end = null;
      const pl = new Player({ ...PLAYER_PARSER, no_browser: true, out: '<out>', no_wait_on_error: true, debug_api: true, hdmi: 'on', replay: 'saved.json' }, { rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, wallClock: () => performance.now() / 1000, readReplay: () => session, note: (x) => notes.push(x) });
      const close = pl.close_session.bind(pl);
      pl.close_session = (...x) => { if (end === null && pl.session) end = { value: pl.session.get(269), images: pl.session.camapp.images.length }; return close(...x); };
      pl.submit({ type: 'control', op: 'quit' });
      pl.run();
      ok(pl.error === null && end?.value === was && end.images === 2 && !notes.some((x) => /is refused here/.test(x)), `the session played back: ${J(end)}, ${pl.error?.message ?? 'no error'}, ${J(notes)}`);
    } else {
      // the kept firmware as an older version left it: another NAND extract named in its manifest
      const dirs = `(async () => { const out = []; for await (const [n] of (await navigator.storage.getDirectory()).entries()) out.push(n); return out.sort(); })()`, had = await p.ev(dirs);
      await p.ev(`(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('firmware-${MODEL}'), h = await d.getFileHandle('manifest.json'), m = JSON.parse(await (await h.getFile()).text()); m.nand.sha256 = '0'.repeat(64); const w = await h.createWritable(); await w.write(JSON.stringify(m)); await w.close(); return 1; })()`);
      const q = await openWith(c, `${url}&cache=1`), why = /^could not start: OM-Emu was updated .*Choose OLY_E_143_1900_0000_0000\.BIN once more.*Your card and the camera's settings stay/;
      await q.until(`document.getElementById('fwstatus').textContent.includes('OM-Emu was updated')`, 'the reason, started from the cache');
      ok(why.test((await q.get('fwstatus'))) && !await q.get('fwfile', 'disabled'), `started from the cache: ${await q.get('fwstatus')}`);
      await q.p.close();
      const r = await openWith(c, url);
      await r.until(`document.getElementById('fwstatus').textContent.startsWith('OM-Emu was updated')`, 'the reason at a visit');
      ok(await r.get('fwcache', 'disabled') && J(await r.p.ev(dirs)) === J(had) && ['card-', 'nvram-'].every((x) => had.some((n) => n.startsWith(x))), `the kept card and settings are there: ${had}`);
      if (png) for (const [w, h, touch] of [[1280, 720, false], [390, 844, true]]) {
        await r.p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
        await sleep(300);
        await r.p.screenshot(path.join(png, `page-web-${MODEL}-asks-${w}.png`));
      }
      await p.close();
      await r.file('#fwfile', BIN);
      await r.until(`document.getElementById('phase').textContent === 'running'`, 'the session from the .BIN');
      ok(await r.p.ev(`__player.events.some((e) => e.stage === 'firmware' && !!e.manifest)`), 'the .BIN starts, and is kept anew');
    }
    ok(errors.length === 0, `no error in the page: ${errors}`);
  } catch (e) { t.bad.push(`${host} ${MODEL}: ${e.stack?.slice(0, 1500) ?? e} ${log.slice(-300)}`); } finally {
    c?.cleanup(); server?.close(); killPlay(); process.off('exit', killPlay);
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
  return t;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), at = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null), all = !['--units', '--mock', '--browser'].some((k) => argv.includes(k));
  const parts = [...(all || argv.includes('--units') ? [['units', weboptsUnits]] : []), ...(all || argv.includes('--mock') ? [['in Chrome without firmware', weboptsMock]] : []),
    ...(all ? ['play', 'web'] : [at('--browser')].filter(Boolean)).map((h) => [`${process.env.OM_EMU_MODEL || 'E143'}, ${h}`, () => weboptsBrowser(h, at('--png'))])];
  let failed = 0;
  for (const [name, fn] of parts) {
    const r = await fn();
    if (r.not_run) { notRun(`the pages' newer controls, ${name}`, r.not_run); continue; }
    console.log(`the pages' newer controls, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
