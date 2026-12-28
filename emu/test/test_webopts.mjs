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
//                    outdated one: the page says why it asks, and the .BIN starts with the card's pictures and the settings.
//                    E144: camapp 3 chosen and a picture taken under it; what the body has not said so
//   weboptsMore      (firmware, Chrome) the controls of 2026-12-28 on one page: chosen in the start options, the charger, a
//                    battery of 60 % and the camera's own code, which the session then has; the battery's level moved,
//                    and to 0, where the camera switches itself off; the charger plugged in; the grey card and the
//                    window, the noise off (control: on, the grey is not even), hot pixels, a person; the interlaced
//                    display refused beside the live view and plugged in without it; the display with no EDID. play: back
//                    to no battery, then a switch to E144 with one. E144: none of it but, on play, Color Creator's wheel
//   node emu/test/test_webopts.mjs [--units] [--mock] [--browser play|web] [--more play|web] [--png DIR]   (OM_EMU_MODEL: E143, E146, E147, E144)
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { advancedRows, batteryRow, interlacedStop, settingsLoaded, sceneCarry, portRows } from '../web/ui.mjs';
import { withoutSerial } from '../src/fw/settext.mjs';
import { modelDoc, MODEL_LIST } from '../src/fw/modeldoc.mjs';
import { notRun } from './testrun.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url))), J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const IDS = ['card-lock', 'card2-lock', 'hdmi-sink', 'settings-save', 'settings-load', 'settings-file', 'pos-lat', 'pos-lon', 'pos-set', 'pos-off', 'sc-meter', 'sc-noise', 'sc-hotbox', 'sc-hot', 'battery-row', 'battery-level', 'battery-state'];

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
  // the battery's row, the charger's words, and the display that does not go with the live view
  const bat = (battery, live = true, more = {}) => batteryRow(doc({ battery, ...more }), live);
  ok(bat({ percent: 60 }).use && bat({ percent: 60 }).percent === 60 && /10 % a minute/.test(bat({ percent: 30, rate: 10 }).text), `a battery with a level: ${J(bat({ percent: 60 }))}`);
  ok([bat({ percent: null }), bat({ percent: 60 }, false), bat({ percent: 60 }, true, { session: false })].every((x) => !x.hidden && !x.use) && /start options/.test(bat({ percent: null }).text), `none to move: ${J(bat({ percent: null }))}`);
  const said = ['empty', 'silent', undefined].map((state) => bat({ percent: null, ...(state ? { state } : {}) }));
  ok(/^empty/.test(said[0].text) && /does not answer/.test(said[1].text) && /^full, checked at the start only/.test(said[2].text) && said.every((x) => !x.hidden && !x.use && /start options/.test(x.text) && !/no sign/.test(x.text)) && !said.slice(0, 2).some((x) => /full/.test(x.text)), `an empty pack, one that does not answer, and none given: ${J(said.map((x) => x.text))}`);
  ok([bat({ refused: 'no power manager' }), bat(undefined), batteryRow(null, true), batteryRow({ error: 'x' }, true)].every((x) => x.hidden && !x.use), 'and no row on another body');
  const plug = (cable, power) => portRows(doc({ usb: { cable, power } }), true).usb.text;
  ok(/a charger.*powers the camera$/.test(plug('in', 'supplies the camera')) && /charges the battery$/.test(plug('in', 'charges')) && /no power now$/.test(plug('in', 'off')) && /S-USBCHARGER\)$/.test(plug('out', 'off')), `the charger: ${plug('in', 'charges')}`);
  const tv = { type: 'hdmi', action: 'plug', sink: '1080i60' }, on = { type: 'scene', change: { liveview: true } }, live = { scene: { liveview: true }, hdmi: { cable: 'out' } }, inPort = (sink) => ({ scene: { liveview: false }, hdmi: { cable: 'in', sink } });
  ok(interlacedStop(tv, live) !== null && interlacedStop(on, inPort('1080i60')) !== null, 'the interlaced display and the live view');
  ok([[{ ...tv, sink: 'noddc' }, live], [tv, { hdmi: { cable: 'out' } }], [on, inPort('1080p60')], [{ type: 'scene', change: { ev: 3 } }, inPort('1080i60')], [{ type: 'hdmi', action: 'unplug' }, live]].every(([i, s]) => interlacedStop(i, s) === null), 'and nothing else stopped');
  const { Battery } = await import('../src/lab/battery.mjs'), pack = new Battery('30:10');
  pack.at = 0;
  ok(pack.peek(60e9) === 20 && pack.peek(60e9, true) === 30 && pack.percent === 30 && pack.now(120e9) === 10 && pack.peek(120e9) === 10, 'a battery looked at is not changed');
  const { sessionFile } = await import('../src/lab/sessionfile.mjs'), file = (battery) => sessionFile({ model: 'E143', args: {}, inputs: [], ...(battery && { battery }) }, { phase: 'running', entry: null, lens: null });
  ok(/--model E143 (?:.* )?--battery 30:10 --replay FILE$/.test(file('30:10').replay) && file('30:10').battery === '30:10' && !/battery/.test(J(file(null))), `a saved session's replay names its battery: ${file('30:10').replay}`);
  // the lab's own words for the battery (player.mjs battery_doc), of stand-in sessions
  const { Player: P0 } = await import('../src/lab/player.mjs'), { MODEL_INFO: M0 } = await import('../src/fw/model.mjs');
  const docOf = (text, checks) => { const b = new Battery(text); b.checks = checks; return P0.prototype.battery_doc.call({ session: { battery: b, lab: { lab_time: () => 0 } } }); };
  if (M0.power_native) ok(J([docOf('empty', false), docOf('silent', false), docOf('empty', true), docOf(null, false), docOf(null, true), docOf('60', true), P0.prototype.battery_doc.call({ session: null })])
    === J([{ percent: null, state: 'empty' }, { percent: null, state: 'silent' }, { percent: null, state: 'empty' }, { percent: null }, { percent: 100 }, { percent: 60 }, { percent: null }]), `the battery's document: ${J(['empty', 'silent', null].map((x) => docOf(x, false)))}`);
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
  ok(with_.length === 16 && !['E143', 'E146', 'E147'].some((m) => with_.includes(m)), `offered on ${with_}`);
  const args = parsePlayArgs([]), row = startOptions({ a: args, base: args, nv: { file: null }, cd: { file: null }, patched: null }).find((o) => o.key === 'camapp');
  ok((row !== undefined) === with_.includes(MODEL) && !(row && camappOf('auto') === 3), `the node page's row on ${MODEL}: ${J(row)}`);

  const carried = (sc) => sceneCarry({ preset: 'grey', ev: 10, lens: { focal_mm: 25, aperture: 4, focus_m: 2 }, exposure: { mode: 'auto', shutter_s: 1, iso: 200, comp_ev: 0 }, af_point: [0.5, 0.5], layers: [], ...sc })[0].meter;
  ok(carried({ meter: 'frame' }) === 'frame' && carried({}) === undefined, 'the metering goes with the scene over a lens change');
  // both pages have the same controls, once each
  const pages = ['play.html', 'index.html'].map((f) => fs.readFileSync(path.join(EMU, 'web', f), 'utf8')), part = (html) => html.slice(html.indexOf('id="advanced"'), html.indexOf('</details>', html.indexOf('id="advanced"')));
  for (const html of pages) for (const id of IDS) ok(html.split(`id="${id}"`).length === 2, `${id} in a page: ${html.split(`id="${id}"`).length - 1}`);
  ok(part(pages[0]) === part(pages[1]) && part(pages[0]).length > 500, 'the Advanced part is the same on both');
  // what the display that cannot be read leads to is not the same on every body (docs/hle-gaps/4.9.md 4.9.14, 4.9.15)
  for (const html of pages) ok(/id="hdmi-sink"[^>]*keeps asking it or, on the OM-3, shows No Connection, where MENU switches the camera off"/.test(html), 'the menu of displays says what the unreadable one does on the OM-3');
  ok(!/no sign/.test(pages[1].split('id="opt-battery"')[1].split('</select>')[0]) && (startOptions({ a: args, base: args, nv: { file: null }, cd: { file: null }, patched: null }).find((o) => o.key === 'battery')?.choices ?? []).every(([, w]) => !/no sign/.test(w)), 'no battery option says that the camera shows no sign: the OM-3 shows one');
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
  const c = await startChrome({ chrome: exe, prof: path.join(tmp, 'chrome'), name: 'webopts', onCleanup: () => server.close() }), errors = [];   // (every page's)
  try {
    const open = async (q) => { const o = await openWith(c, `http://127.0.0.1:${server.address().port}/web/index.html?${q}`, errors); await o.until(`window.__player?.events.some((e) => e.stage === 'cache')`, 'the page'); return o; };
    const first = await open('model=E143'), old = await open('model=E143&mock=outdated');
    const say = [await first.get('fwstatus'), await old.get('fwstatus')];
    ok(/^Choose or drop/.test(say[0]) && !/updated/.test(say[0]) && say[1] === 'why the file is asked for' && await old.get('ovl') === say[1], `an outdated cache's words are shown, a first visit has none: ${J(say)}`);
    await first.p.close(); await old.p.close();
    for (const [m, shown] of [['E144', true], ['E143', false], ['E118', true]]) {
      const o = await open(`model=${m}`);
      ok(await o.p.ev(`document.getElementById('opt-camapp').checkVisibility()`) === shown, `${m}: the camapp option ${shown ? 'shown' : 'not shown'}`);
      if (shown) {
        await o.press('opt-camapp');
        const q = await o.p.ev('location.search');
        await o.choose('model', 'E143');
        await o.until(`location.search.includes('model=E143') && window.__player?.events.some((e) => e.stage === 'cache')`, 'the other model');
        ok(/camapp=3/.test(q) && !/camapp/.test(await o.p.ev('location.search')), `chosen: ${q}; after a switch to E143: ${await o.p.ev('location.search')}`);
      }
      const shows = await o.p.ev(`['opt-usbbox', 'opt-batterybox', 'opt-more'].map((id) => document.getElementById(id).checkVisibility())`);
      if (!shown) ok(shows.every((x) => x === (m === 'E143')), `${m}: the charger, the battery and the camera's own code: ${shows}`);
      if (m === 'E143') {
        const none = await o.p.ev('location.search');
        await o.p.ev(`document.getElementById('opt-more').open = true; 0`);
        await o.choose('opt-usb', 'charger'); await o.choose('opt-battery', '30:10'); await o.press('opt-loader');
        const q = await o.p.ev('location.search');
        await o.choose('model', 'E118');
        await o.until(`location.search.includes('model=E118') && window.__player?.events.some((e) => e.stage === 'cache')`, 'the other model');
        ok(!/battery/.test(none) && /usb=charger&battery=30%3A10&loader=native/.test(q) && !/usb|battery|loader/.test(await o.p.ev('location.search')), `chosen: ${q}; after a switch to E118: ${await o.p.ev('location.search')}`);
        const k = await open('model=E143&usb=charger&battery=73&wifi=native');
        ok(await k.get('opt-battery', 'value') === '73' && await k.get('opt-usb', 'value') === 'charger' && await k.get('opt-wifi', 'checked') && await k.get('opt-more', 'open'), 'an address with them: the options show it');
        fs.writeFileSync(path.join(tmp, 'x.BIN'), 'x');
        await k.file('#fwfile', path.join(tmp, 'x.BIN'));
        const boot = await k.until(`window.__player.events.find((e) => e.stage === 'mock-boot')`, 'the start');
        ok(boot.args.usb === 'charger' && boot.args.battery === '73' && boot.args.wifi === 'native' && boot.args.loader === undefined, `and the start takes them: ${J(boot.args)}`);
        ok(await k.get('opt-battery', 'disabled') && await k.get('opt-loader', 'disabled'), 'fixed once it runs');
        await k.p.close();
      }
      await o.p.close();
    }
    ok(errors.length === 0, `no error in the pages: ${errors}`);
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

async function moreControls({ host, lab, MODEL, ok, o, shots, json, status, input, wait, start, running }) {
  const { p, until, get, press, choose } = o, seen = (sel) => p.ev(`!!document.querySelector(${J(sel)})?.checkVisibility()`), row = (k) => `[data-start="${k}"]`;
  const panels = () => p.ev(`for (const id of ['scene', 'cardpanel']) document.getElementById(id).open = true; 0`), now = (what, pred) => until(`T.api('/api/status?after=0').then((r) => r.json()).then((s) => ${pred})`, what);
  // the node page's form: {key: value} chosen and the server restarted with it
  const restart = async (want) => {
    await panels();
    await p.ev(`(() => { const m = document.getElementById('start-more'); if (m) m.open = true; for (const [k, v] of Object.entries(${J(want)})) { const e = document.querySelector('[data-start="' + k + '"]'); if (typeof v === 'boolean') { if (e.checked !== v) e.click(); } else { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } } })()`);
    await press('start-go');
    await until(`typeof T === 'undefined' || document.getElementById('start-state').textContent.startsWith('not restarted')`, 'the restart');
    if (await p.ev(`typeof T !== 'undefined'`)) throw new Error(await get('start-state'));
    await until(`document.querySelectorAll('[data-start]').length > 0`, 'the page back');
    await running(); await panels();
  };
  if (!lab) {
    if (host === 'web') {
      await until('!!window.__playPage', 'the page');
      ok(!await seen('#opt-usbbox') && !await seen('#opt-batterybox') && !await seen('#opt-more'), `${MODEL}: no charger, no battery, none of the other body's code`);
      await start();
    }
    await running(); await panels();
    await until(`document.getElementById('usb-state').textContent !== ''`, 'the ports');
    ok(!await seen('#battery-row') && !await seen('#sc-hotbox') && await seen('#sc-noise'), `${MODEL}: no battery's row and no hot pixels`);
    if (host === 'play') {
      ok(!await seen(row('battery')) && !await seen(row('usb')) && await p.ev(`[...document.querySelectorAll('#start-more [data-start]')].map((e) => e.dataset.start).join()`) === 'c3d', `${MODEL}'s start options`);
      ok((await json('/api/session')).c3d === undefined, 'control: without the wheel at first');
      await restart({ c3d: true });
      ok((await json('/api/session')).c3d === 'model' && (await status()).phase === 'running' && /Color Creator/.test(await get('sess-line')) && await p.ev(`document.getElementById('start-more').open`), `the wheel's code: ${await get('sess-line')}`);
      await shots('more-start', '#cardpanel');
    }
    await choose('sc-preset', 'window'); await choose('sc-lv', '1');
    await now('the window', `s.scene?.liveview && s.scene.preset === 'window'`);
    return;
  }
  const OWN = { usb: 'charger', battery: '60', lv_frames: true, wifi: true, loader: true };
  if (host === 'web') {
    await until('!!window.__playPage', 'the page');
    await p.ev(`document.getElementById('opt-more').open = true; 0`);
    await choose('opt-usb', 'charger'); await choose('opt-battery', '60');
    for (const id of ['opt-lvframes', 'opt-wifi', 'opt-loader']) await press(id);
    const q = new URLSearchParams(await p.ev('location.search'));
    ok(q.get('usb') === 'charger' && q.get('battery') === '60' && q.get('lv_frames') === 'on' && q.get('wifi') === 'native' && q.get('loader') === 'native', `the address follows: ${q}`);
    await shots('more-start', '.wrap');
    await start();
    await running(); await panels();
  } else {
    await running(); await panels();
    await until(`document.getElementById('battery-state').textContent !== ''`, 'the battery\'s row');
    ok(await get('battery-level', 'disabled') && /start options/.test(await get('battery-state')), `a session without a battery: ${await get('battery-state')}`);
    await restart({ ...OWN, hdmi: true });
    await shots('more-start', '#cardpanel');
  }
  const own = await json('/api/session'), s0 = await status();
  ok(own.usb === 'charger' && own.battery === '60' && own.lv_frames === 'on' && own.wifi === 'native' && own.loader === 'native' && s0.stand_ins.includes('H-PWRCHECK') && s0.stand_ins.includes('S-SNOR'), `the session has them: ${J(own)} ${J(s0.stand_ins)}`);
  // the battery's level, and the charger
  await until(`!document.getElementById('battery-level').disabled`, 'the level');
  ok(await get('battery-level', 'value') === '60' && await get('battery-percent') === '60 %', `the level at the start: ${await get('battery-percent')}`);
  await choose('battery-level', '20');
  await until(`T.api('/api/ports').then((r) => r.json()).then((d) => d.battery.percent === 20)`, 'the level moved');
  await press('usb-plug');
  await until(`/a charger behind it.*powers the camera/.test(document.getElementById('usb-state').textContent)`, 'the charger');
  await shots('more-panel', '#cardpanel');
  await press('usb-unplug');
  await until(`/^cable out/.test(document.getElementById('usb-state').textContent)`, 'the charger out');
  // the scene: how even the middle of a grey card is on the screen, with the noise and without
  await choose('sc-preset', 'grey'); await choose('sc-mode', 'manual'); await choose('sc-iso', '25600'); await choose('sc-sh', String(1 / 8000)); await choose('sc-ap', '5.6'); await choose('sc-ev', '6'); await choose('sc-lv', '1');
  await now('the grey card', `s.scene?.liveview && s.scene.preset === 'grey' && s.scene.exposure.iso === 25600`);
  const spread = async () => { await wait(1000); return p.ev(`(async () => { await new Promise((r) => setTimeout(r, 1500)); const c = document.getElementById('cv'), d = c.getContext('2d').getImageData(c.width * 0.3 | 0, c.height * 0.4 | 0, 60, 40).data; let n = 0, a = 0, b = 0; for (let i = 1; i < d.length; i += 4) { n++; a += d[i]; b += d[i] * d[i]; } return Math.sqrt(b / n - (a / n) ** 2); })()`); };
  const noisy = await spread();
  await choose('sc-noise', 'off');
  await now('the noise off', `s.scene.exposure.noise === 'off'`);
  const clean = await spread();
  ok(noisy > 3 * clean + 0.5, `the grey card is even without the noise: ${clean}, and with it ${noisy}`);
  await choose('sc-hot', 'on'); await choose('sc-preset', 'window'); await choose('sc-mode', 'auto'); await choose('sc-iso', '200');
  await now('hot pixels and the window', `s.scene.hot_pixels === true && s.scene.preset === 'window'`);
  await choose('sc-sub', 'person'); await press('sc-subadd');
  await now('a person', `s.scene.layers.some((l) => l.subject === 'person')`);
  await p.ev(`document.activeElement?.blur(); 0`);
  await wait(500);
  ok(await get('sc-noise', 'value') === 'off' && await get('sc-hot', 'value') === 'on' && await get('sc-preset', 'value') === 'window', 'the panel shows them');
  await shots('more-scene', '#scene');
  await choose('sc-noise', 'on'); await choose('sc-hot', 'off');
  await now('both back', `!s.scene.hot_pixels && !s.scene.exposure.noise`);
  // the two displays
  await until(`!document.getElementById('hdmi-sink').disabled`, 'the display\'s menu');
  await choose('hdmi-sink', '1080i60');
  await until(`document.getElementById('hdmi-state').textContent.startsWith('turn the scene')`, 'the reason');
  await p.ev(`document.getElementById('hdmi-plug').click(); 0`);
  await wait(300);
  ok((await status()).hdmi.cable === 'out', 'the interlaced display is not plugged in beside the live view');
  await choose('sc-lv', '0'); await now('the live view off', `!s.scene.liveview`);
  await until(`document.getElementById('hdmi-plug').getAttribute('aria-disabled') !== 'true'`, 'it can be plugged in');
  await press('hdmi-plug'); await now('the interlaced display', `s.hdmi.cable === 'in' && s.hdmi.sink === '1080i60'`);
  await choose('sc-lv', '1'); await wait(1500);
  const i60 = await status();
  ok(i60.phase === 'running' && !i60.scene.liveview && await get('sc-lv', 'value') === '0', `and then no live view: ${i60.phase}, ${i60.scene.liveview}`);
  await press('hdmi-unplug'); await until(`!document.getElementById('hdmi-sink').disabled`, 'the unplug');
  // the two sent one behind the other, before a status tells of the first: the session takes the first alone
  const lvChange = `const e = document.getElementById('sc-lv'); e.focus(); e.value = '1'; e.dispatchEvent(new Event('change', { bubbles: true }));`, plugClick = `document.getElementById('hdmi-plug').click();`;
  await until(`document.getElementById('hdmi-plug').getAttribute('aria-disabled') !== 'true' && document.getElementById('hdmi-sink').value === '1080i60'`, 'the plug again');
  await p.ev(`(() => { ${plugClick} ${lvChange} })()`);
  await now('the plug taken', `s.hdmi.cable === 'in' && s.hdmi.sink === '1080i60'`);
  await until(`/refused: .*do not go together/.test(document.getElementById('eventlog').textContent)`, 'the live view refused'); await wait(1500);
  await until(`document.getElementById('sc-lv').value === '0'`, 'the live view shown off');
  const raced = await status();
  ok(raced.phase === 'running' && raced.hdmi.cable === 'in' && !raced.scene.liveview, `a plug and the live view at once: ${raced.phase}, ${J(raced.hdmi)}, ${raced.scene.liveview}`);
  await press('hdmi-unplug'); await until(`!document.getElementById('hdmi-sink').disabled && !document.getElementById('sc-lv').disabled`, 'the unplug');
  await p.ev(`(async () => { ${lvChange} await new Promise((r) => setTimeout(r, 5)); ${plugClick} })()`);
  await now('the live view taken', `s.scene.liveview`); await wait(1500);
  const other2 = await status();
  ok(other2.phase === 'running' && other2.hdmi.cable === 'out' && other2.scene.liveview, `the live view and a plug at once: ${other2.phase}, ${J(other2.hdmi)}, ${other2.scene.liveview}`);
  await p.ev(`document.activeElement?.blur(); 0`);
  // an empty battery: the camera switches itself off
  await choose('battery-level', '0');
  await until(`T.api('/api/input?sync=1', { type: 'token', token: 'WAIT:1000' }).then(() => document.getElementById('phase').textContent === 'off')`, 'the camera switched itself off', 300000);
  ok(/battery is empty/.test((await status()).own_off?.text ?? ''), `why: ${J((await status()).own_off)}`);
  // the lever starts it again, and then the display that does not answer (last: E143's driver asks it once a second from
  // then on, and an empty battery's end does not come any more; docs/hle-gaps/4.9.md 4.9.14)
  await input({ type: 'control', op: 'power', value: 1 }).catch(() => 0);
  await until(`document.getElementById('phase').textContent === 'running' && !document.getElementById('hdmi-sink').disabled`, 'the camera on again');
  await choose('hdmi-sink', 'noddc'); await press('hdmi-plug'); await now('the display that does not answer', `s.hdmi.cable === 'in' && s.hdmi.sink === 'noddc'`);
  await wait(1500);
  ok((await status()).phase === 'running', 'the session goes on with it');
  await press('hdmi-unplug'); await until(`!document.getElementById('hdmi-sink').disabled`, 'the unplug');
  if (host !== 'play') return;
  // back to no battery, and with one again a switch to a body that has none
  await restart({ usb: 'cable', battery: 'none', loader: false, wifi: false, lv_frames: false });
  await until(`document.getElementById('battery-state').textContent !== ''`, 'the battery\'s row');
  const bare = await json('/api/session');
  ok(bare.battery === undefined && bare.loader === undefined && bare.usb === undefined && await get('battery-level', 'disabled'), `no battery again: ${J(bare)}`);
  await restart({ battery: '100' });
  ok((await json('/api/session')).battery === '100', 'and one again');
  const other = await json('/api/model', { model: 'E144' });
  ok(other.switching === true || /no firmware for E144/.test(other.reason ?? ''), `a switch to E144: ${J(other).slice(0, 300)}`);
}

export const weboptsMore = (host, png = null) => weboptsBrowser(host, png, true);
export async function weboptsBrowser(host, png = null, more = false) {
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
      play = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--model', MODEL, '--no-browser', '--debug-api', '--nvram', 'off', '--card', 'off', ...(lab && !more ? ['--hdmi', 'on'] : [])], { env: { ...testCards(), HOME: tmp, OM_EMU_NVRAM: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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

    if (more) { await moreControls({ host, lab, MODEL, ok, o, shots, json, status, input, wait, start, running }); ok(errors.length === 0, `no error in the page: ${errors}`); return t; }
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
      ok(/not on this camera/.test(await get('settings-state')) === !MODEL_INFO.res_nand && await get('settings-save', 'disabled') === !MODEL_INFO.res_nand && await get('pos-state') === 'off: pictures carry no place' && !await get('pos-set', 'disabled') && await get('card-lockbox', 'hidden'), `what ${MODEL} has not: ${await get('settings-state')} | ${await get('pos-state')}`);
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
      const pl = new Player({ ...PLAYER_PARSER, no_browser: true, out: '<out>', no_wait_on_error: true, debug_api: true, hdmi: 'on', jpeg: doc.args.jpeg, lv_frames: 'auto', replay: 'saved.json' }, { rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, wallClock: () => performance.now() / 1000, readReplay: () => session, note: (x) => notes.push(x) });
      const close = pl.close_session.bind(pl);
      pl.close_session = (...x) => { if (end === null && pl.session) end = { value: pl.session.get(269), images: pl.session.camapp.images.length }; return close(...x); };
      pl.submit({ type: 'control', op: 'quit' });
      pl.run();
      ok(pl.error === null && end?.value === was && end.images === 2 && !notes.some((x) => /is refused here/.test(x)), `the session played back: ${J(end)}, ${pl.error?.message ?? 'no error'}, ${J(notes)}`);
    } else {
      // the kept firmware as an older version left it: another NAND extract named in its manifest
      const dirs = `(async () => { const out = []; for await (const [n] of (await navigator.storage.getDirectory()).entries()) out.push(n); return out.sort(); })()`, had = await p.ev(dirs);
      // (the card is kept some time after its last write, the image first and then its manifest, without which it is not
      // read: both have to be there before the page is closed below)
      const last = path.basename(there[0]).replace('.', '');
      await until(`(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('card-${MODEL}'); for await (const [n, f] of d.entries()) if (n.endsWith('.omsd') && new TextDecoder('latin1').decode(await (await f.getFile()).arrayBuffer()).includes('${last}')) return !!await d.getFileHandle(n.replace('.omsd', '.json')); return false; })()`, 'the last picture on the kept card');
      await p.ev(`(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('firmware-${MODEL}'), h = await d.getFileHandle('manifest.json'), m = JSON.parse(await (await h.getFile()).text()); m.nand.sha256 = '0'.repeat(64); const w = await h.createWritable(); await w.write(JSON.stringify(m)); await w.close(); return 1; })()`);
      const q = await openWith(c, `${url}&cache=1`, errors), why = /^could not start: OM-Emu was updated .*Choose OLY_E_143_1900_0000_0000\.BIN once more.*Your card and the camera's settings stay/;
      await q.until(`document.getElementById('fwstatus').textContent.includes('OM-Emu was updated')`, 'the reason, started from the cache');
      ok(why.test((await q.get('fwstatus'))) && !await q.get('fwfile', 'disabled'), `started from the cache: ${await q.get('fwstatus')}`);
      await q.p.close();
      const r = await openWith(c, url, errors);
      await r.until(`document.getElementById('fwstatus').textContent.startsWith('OM-Emu was updated')`, 'the reason at a visit');
      ok(await r.get('fwcache', 'disabled') && J(await r.p.ev(dirs)) === J(had) && ['card-', 'nvram-'].every((x) => had.some((n) => n.startsWith(x))), `the kept card's and settings' directories are there: ${had}`);
      if (png) for (const [w, h, touch] of [[1280, 720, false], [390, 844, true]]) {
        await r.p.S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
        await sleep(300);
        await r.p.screenshot(path.join(png, `page-web-${MODEL}-asks-${w}.png`));
      }
      await p.close();
      await r.file('#fwfile', BIN);
      await r.until(`document.getElementById('phase').textContent === 'running'`, 'the session from the .BIN');
      ok(await r.p.ev(`__player.events.some((e) => e.stage === 'firmware' && !!e.manifest)`), 'the .BIN starts, and is kept anew');
      // what the page said of the card and the settings: that session has the pictures on its card and both stores restored
      const of = (q) => r.p.ev(`__player.api(${J(q)}).then((x) => x.json())`), on = (await of('/api/card')).files.map((f) => f.path), nv = (await of('/api/status?after=0')).nvram;
      ok([...plain, ...there].every((f) => on.includes(f)) && J(nv?.loaded) === J(['M', 'E']), `the card and the settings of before in it: ${J([...plain, ...there])} on ${J(on)}, ${J(nv)}`);
    }
    ok(errors.length === 0, `no error in the pages: ${errors}`);
  } catch (e) { t.bad.push(`${host} ${MODEL}: ${e.stack?.slice(0, 1500) ?? e} ${log.slice(-300)}`); } finally {
    c?.cleanup(); server?.close(); killPlay(); process.off('exit', killPlay);
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
  return t;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), at = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null), all = !['--units', '--mock', '--browser', '--more'].some((k) => argv.includes(k));
  const parts = [...(argv.includes('--more') ? [[`the later ones, ${process.env.OM_EMU_MODEL || 'E143'}, ${at('--more')}`, () => weboptsMore(at('--more'), at('--png'))]] : []), ...(all || argv.includes('--units') ? [['units', weboptsUnits]] : []), ...(all || argv.includes('--mock') ? [['in Chrome without firmware', weboptsMock]] : []),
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
