// The start options the node page changes (host/startopts.mjs, src/lab/playapi.mjs /api/start, host/playcli.mjs onStart
// and restart, web/play.html's form):
//   startUnits   (firmware-free) every switch's two values taken by bin/play.mjs's parser; what a request asks for as
//                the options over the user's command line; what is refused; no text of a request on a command line; the
//                kept files' options back as the user's own; the arguments after 50 restarts; a switch of model leaves
//                what the other body does not take; the route's answers with and without the host's hooks
//   startBrowser (firmware E143 and Chrome) the node player on a home directory of its own, its page in headless Chrome:
//                a card size the kept card has not, refused with the session going on; the HDMI port turned on, the server
//                back at the same address with both kept files held all the while, Plug in working, the scene and the
//                card's picture still there; a blank camera and a blank card, the kept files as they were after a picture
//                and a second restart (control: they do change in a session that keeps them); a patch refused, one taken,
//                and taken out again; one of each argument at the end. Then a session with --out, and a node without
//                process.execve: the form off with the reason
//   node emu/test/test_playapi_start.mjs [--units] [--browser]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { START_OPTIONS, startOptions, startChange, patchFile, overFor, startArgv, startEnv, labAsked } from '../host/startopts.mjs';
import { parsePlayArgs } from '../host/playcli.mjs';
import { PlayApi } from '../src/lab/playapi.mjs';
import { MODELS } from '../src/fw/models.mjs';
import { modelDoc } from '../src/fw/modeldoc.mjs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { notRun } from './testrun.mjs';
import { atEnd } from '../host/atend.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url))), J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function startUnits() {
  const t = tester(), { ok } = t, was = Object.fromEntries(['OM_EMU_CARD', 'OM_EMU_NVRAM', 'OM_EMU_CARD_SIZE', 'OM_BATTERY', 'OM_POWER_LATER'].map((k) => [k, process.env[k]]));
  for (const k of Object.keys(was)) delete process.env[k];
  // a session as host/playcli.mjs gives it: the user's own command line, with what restarts put over it
  const session = (argv = [], over = {}) => {
    const a = parsePlayArgs(startArgv(argv, over)), base = parsePlayArgs(argv);
    return { a, base, nv: { file: a.nvram === 'off' ? null : 'N' }, cd: { file: a.card === 'off' ? null : 'C' }, patched: over['--patch'] ? 'patch-1.json' : null };
  };
  const ask = (body, argv = [], over = {}) => startChange(body, session(argv, over), over);
  try {
    for (const o of START_OPTIONS) for (const v of o.choices ? o.choices.map(([x]) => x) : [o.on, o.off]) {
      let got = null;
      try { got = parsePlayArgs([o.opt, v]); } catch (e) { ok(false, `${o.opt} ${v}: ${e.message}`); continue; }
      ok(got[o.key] === v && (o.refused(session()) !== null || o.now(session([o.opt, v])) === (o.choices ? v : v === o.on)), `${o.key}: bin/play.mjs takes ${o.opt} ${v}, and the page shows it as ${o.now(session([o.opt, v]))}`);
    }
    const doc = startOptions(session());
    ok(doc.every((o) => o.key && o.label && o.help && (o.refused === null || typeof o.refused === 'string')) && new Set(doc.map((o) => o.key)).size === doc.length, `the document: ${J(doc.map((o) => [o.key, o.value, o.refused]))}`);
    if (MODEL_INFO.hdmi) {
      ok(J(ask({ hdmi: true })) === J({ over: { '--hdmi': 'on' }, text: null, changed: ['hdmi'] }), `HDMI on: ${J(ask({ hdmi: true }))}`);
      ok(ask({ hdmi: false, rotate: true, card_size: null, patch: null }).changed.length === 0, 'the session\'s own values: nothing changes');
      const two = ask({ hdmi: true, nvram: false, card: false, card_size: 64 });
      ok(J(two.over) === J({ '--hdmi': 'on', '--nvram': 'off', '--card': 'off', OM_EMU_CARD_SIZE: '64' }) && J(startEnv(two.over)) === J({ OM_EMU_CARD_SIZE: '64' }) && !startArgv([], two.over).includes('64'), `a blank camera, a 64 GiB card: ${J(two)}`);
    }
    // the choices: a value of the row's, or the one the user started with; and back to none, over the user's own
    const asked = ['usb', 'battery', 'lv_frames', 'wifi', 'loader', 'c3d'].filter((k) => doc.some((o) => o.key === k));
    ok(J(asked) === J(MODEL_INFO.power_native ? ['usb', 'battery', 'lv_frames', 'wifi', 'loader'] : ['E137', 'E144', 'E148'].includes(MODEL) ? ['c3d'] : []), `what ${MODEL}'s form has of them: ${asked}`);
    if (MODEL_INFO.power_native) {
      const own = startOptions(session(['--battery', '73:2', '--usb', 'storage'])), of = (k) => own.find((o) => o.key === k);
      ok(of('battery').value === '73:2' && of('battery').choices.some(([v]) => v === '73:2') && of('usb').value === 'storage' && !doc.find((o) => o.key === 'usb').choices.some(([v]) => v === 'storage'), `the user's own values are offered to them alone: ${J([of('battery').choices, of('usb').choices])}`);
      const both = ask({ usb: 'charger', battery: '60', loader: true }), off = ask({ battery: 'none' }, ['--battery', '60']);
      ok(J(both.over) === J({ '--usb': 'charger', '--battery': '60', '--loader': 'native' }) && labAsked(both.changed) && !labAsked(['hdmi']), `a charger and a battery: ${J(both)}`);
      ok(parsePlayArgs(startArgv(['--battery', '60'], off.over)).battery === 'none', `no battery over the user's own: ${J(off)}`);
      for (const [body, why] of [[{ usb: true }, /usb: one of cable, host, charger$/], [{ usb: 'storage' }, /usb: one of/], [{ battery: '61' }, /battery: one of/], [{ battery: '60 --out=/x' }, /battery: one of/], [{ battery: null }, /battery: one of/], [{ wifi: 'native' }, /wifi: true or false/]]) { const r = ask(body); ok(why.test(r.bad ?? '') && r.over === undefined, `${J(body)}: ${J(r)}`); }
      ok(/camapp 3/.test(ask({ battery: '60' }, ['--camapp', '1']).reason) && /camapp 3/.test(ask({ usb: 'charger' }, ['--camapp', '1']).reason), 'neither under --camapp 1');
    }
    for (const [body, why] of [[null, /not an object/], [[], /not an object/], [{ out: '/x' }, /no start option "out"/], [{ __proto__: null, constructor: true }, /no start option/], [{ hdmi: '--out=/x' }, /hdmi: true or false/], [{ hdmi: 'on' }, /true or false/],
      [{ nvram: '/etc/passwd' }, /nvram: true or false/], [{ card: '/x.omsd' }, /card: true or false/], [{ card_size: '64' }, /whole number/], [{ card_size: 64.5 }, /whole number/], [{ card_size: 2 }, /no SDHC or SDXC card/], [{ card_size: 1e9 }, /no SDHC or SDXC card/],
      [{ patch: { file: '/x' } }, /the patch file's text/], [{ patch: '' }, /the patch file's text/]]) {
      const r = ask(body);
      ok(why.test(r.bad ?? '') && r.over === undefined, `${J(body)}: ${J(r)}`);
    }
    ok(/--patch$/.test(ask({ patch: '[]' }, ['--patch', 'x.json']).reason) && /--main$/.test(ask({ patch: '[]' }, ['--main', 'x.bin']).reason), 'a patch over the user\'s own --patch or --main refused');
    ok(/--card-put/.test(ask({ card: false }, ['--card', 'c.omsd', '--card-put', 'A=b']).reason), 'the card of a session with --card-put refused');
    // a patch's text is handed on as text, and its file's name is made of its digest
    const text = '["--out /tmp/evil"]', p = ask({ patch: text }), dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'startopts-'));
    const file = patchFile(dir, text);
    ok(p.text === text && !J(p.over).includes('evil') && /^patch-[0-9a-f]{8}\.json$/.test(path.basename(file)) && fs.readFileSync(file, 'utf8') === text, `the patch: ${J(p)} ${file}`);
    fs.rmSync(dir, { recursive: true });
    ok(!('--patch' in ask({ patch: null }, [], { '--patch': file }).over), 'a patch of the page taken out');

    // what is kept: off, then on again is the user's own file, or the default where the user said off
    const back = (argv, env = {}) => {
      Object.assign(process.env, env);
      try { const off = argv.includes('off') || env.OM_EMU_NVRAM === 'off' ? {} : ask({ nvram: false }, argv).over; const c = session(argv, off); if (env.OM_EMU_NVRAM === 'off') c.nv.file = null; return [off, startChange({ nvram: true }, c, off).over]; } finally { for (const k of Object.keys(env)) delete process.env[k]; }
    };
    ok(J(back(['--nvram', 'mine.json'])) === J([{ '--nvram': 'off' }, {}]) && J(back([])) === J([{ '--nvram': 'off' }, {}]), `the settings off and on again: ${J(back(['--nvram', 'mine.json']))}`);
    ok(J(back(['--nvram', 'off'])[1]) === J({ '--nvram': 'on' }) && J(back([], { OM_EMU_NVRAM: 'off' })[1]) === J({ '--nvram': 'on' }), `on where the user said off: ${J(back(['--nvram', 'off']))}`);

    // 50 restarts: one of each argument; the control: arguments put after the last start's, as the lens's were
    const mine = ['--idle', 'off', '--lens', '12-100', '--hdmi', 'off'];
    let over = {}, piled = mine;
    for (let i = 0; i < 50; i++) {
      const add = { '--port': '1234', '--no-browser': true, '--hdmi': i % 2 ? 'off' : 'on', '--lens': 'none' };
      over = { ...over, ...add };
      piled = startArgv(piled, add);
    }
    const n = (argv) => argv.filter((x) => x === '--hdmi').length, last = startArgv(mine, over);
    ok(n(last) === 2 && last.length === mine.length + 7 && parsePlayArgs(last).hdmi === 'off' && parsePlayArgs(last).lens === '', `after 50 restarts: ${J(last)}`);
    ok(startArgv(['--no-browser'], { '--no-browser': true }).length === 1, 'a flag the user gave is not put twice');
    ok(n(piled) === 51, `control: put after one another they pile up: ${n(piled)} --hdmi`);
    const on = { '--hdmi': 'on', '--usb': 'host', '--sleep': 'on', '--nvram': 'off' };
    const power = { '--usb': 'charger', '--battery': '60', '--wifi': 'native', '--loader': 'native', '--lv-frames': 'on' };
    ok(J(overFor(power, MODELS.E144)) === '{}' && J(overFor(power, MODELS.E147)) === J(power) && J(overFor({ '--c3d': 'model', '--battery': 'none' }, MODELS.E143)) === J({ '--battery': 'none' }) && '--c3d' in overFor({ '--c3d': 'model' }, MODELS.E148), 'nor the battery, the charger and the camera\'s own code');
    ok(J(overFor(on, MODELS.E118)) === J({ '--nvram': 'off' }) && J(overFor(on, MODELS.E146)) === J(on), 'a switch to a body with no HDMI port, no USB host and no sleep of its own leaves them out');
    // the browser page's document says the same (its model menu, its start options)
    const takes = (m) => modelDoc(m).takes, page = Object.keys(MODELS).filter((m) => ['hdmi', 'usb', 'sleep'].some((k) => takes(m)[k] !== START_OPTIONS.find((o) => o.key === k).model(MODELS[m])));
    ok(!page.length && J(takes('E143')) === J({ hdmi: true, usb: true, sleep: true }) && J(takes('E148')) === J({ hdmi: false, usb: false, sleep: true }) && J(takes('E118')) === J({ hdmi: false, usb: false, sleep: false }), `the model document's takes: ${J(['E143', 'E148', 'E118'].map(takes))}, other than the form's on ${page}`);

    // the route
    const api = (opts) => new PlayApi({ a: {}, wall: () => 0, q: [], enqueue(x) { this.q.push(x); } }, { tables: null, ...opts });
    const call = async (a, method, body) => { const r = await a.handle({ method, path: '/api/start', headers: {}, body: body === undefined ? '' : J(body) }); return [r.status, JSON.parse(new TextDecoder().decode(r.body))]; };
    const startDoc = () => ({ started: 7, options: [], refused: null }), none = api({ startDoc });
    ok((await call(api({}), 'GET'))[0] === 501 && (await call(none, 'POST', {}))[0] === 501 && J(await call(none, 'GET')) === J([200, startDoc()]), 'the route without the hooks: 501');
    for (const [ans, want] of [[{ bad: 'b' }, [400, { error: 'start', reason: 'b' }]], [{ reason: 'r' }, [409, { error: 'start', reason: 'r' }]], [{ same: true }, [200, startDoc()]], [{}, [200, { started: 7, switching: true }]]]) {
      const a = api({ startDoc, onStart: () => ans }), got = await call(a, 'POST', { hdmi: true });
      ok(J(got) === J(want) && a.player.q.length === (want[1].switching ? 1 : 0), `the route, ${J(ans)}: ${J(got)}, ${a.player.q.length} quit(s)`);
    }
  } finally { for (const [k, v] of Object.entries(was)) if (v !== undefined) process.env[k] = v; }
  return t;
}

// ---- the node player and its page in Chrome ----------------------------------------------------------------------------
export async function startBrowser() {
  const t = tester(), { ok } = t, notes = [];
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const exe = defaultChrome();
  if (!exe) return { ...t, checks: t.checks, notes, not_run: NO_CHROME };
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'startopts-')), home = path.join(tmp, 'home'), kids = [];
  fs.mkdirSync(home);
  const env = { ...process.env, HOME: home };
  for (const k of ['OM_EMU_CARD', 'OM_EMU_CARD_SIZE', 'OM_EMU_CARD2', 'OM_EMU_CARD2_SIZE', 'OM_EMU_NVRAM', 'OM_EMU_LENS_MODEL', 'OM_EMU_LENS']) delete env[k];
  const play = (args, node = []) => {              // (in the test's process group: what stops the test stops it)
    const p = spawn(process.execPath, [...node, path.join(EMU, 'bin/play.mjs'), '--model', MODEL, '--no-browser', ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] }), me = { p, log: '' };
    p.stdout.on('data', (d) => { me.log += d; }); p.stderr.on('data', (d) => { me.log += d; });
    me.exited = new Promise((r) => p.on('close', r));
    kids.push(me);
    return me;
  };
  const urlOf = async (me) => { for (let i = 0; i < 480; i++) { const u = /play: (http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(me.log)?.[1]; if (u) return u; await sleep(250); } throw new Error(`no address within 120 s: ${me.log.slice(-400)}`); };
  const stopKids = () => { for (const { p } of kids) p.kill('SIGTERM'); };
  const off = atEnd(() => { stopKids(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });   // (also when a signal ends this test alone, which the players do not get)
  let c = null;
  try {
    const main = play([]), url = await urlOf(main);
    c = await startChrome({ chrome: exe, prof: path.join(tmp, 'chrome'), name: 'startopts' });
    const p = await openPage(c, url, { waitLoad: true });
    const ev = async (expr) => { for (let i = 0; ; i++) { try { return await p.ev(expr); } catch (e) { if (i > 40) throw e; await sleep(500); } } };      // (across a reload)
    const api = (what, body) => ev(`fetch(${J(what)}, { method: ${J(body === undefined ? 'GET' : 'POST')}, headers: { 'X-Token': new URLSearchParams(location.search).get('t'), 'Content-Type': 'application/json' }${body === undefined ? '' : `, body: ${J(J(body))}`} }).then(async (r) => ({ status: r.status, ...(await r.json()) }))`);
    const until = async (what, pred, ms = 120000) => { let v = null; for (const t0 = Date.now(); Date.now() - t0 < ms;) { v = await what(); if (pred(v)) return v; await sleep(250); } return v; };
    const running = () => until(() => api('/api/status'), (s) => s.phase === 'running' && s.frame_seq >= 1);
    const form = () => ev(`(() => { const q = (s) => [...document.querySelectorAll(s)]; return { v: Object.fromEntries(q('[data-start]').map((e) => [e.dataset.start, e.type === 'checkbox' ? e.checked : e.value])), off: q('[data-start], [data-start-file]').filter((e) => e.disabled).length, n: q('[data-start], [data-start-file]').length, go: !document.getElementById('start-go').disabled, note: document.getElementById('start-state').textContent }; })()`);
    const set = (change) => ev(`(() => { document.getElementById('cardpanel').open = true; for (const [k, v] of Object.entries(${J(change)})) { const e = document.querySelector('[data-start="' + k + '"]'); if (e.type === 'checkbox') { if (e.checked !== v) e.click(); } else { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } } return 0; })()`);
    const go = () => ev(`document.getElementById('start-go').click(), 0`);
    const answered = () => until(form, (f) => f.note && f.note !== 'checking…', 60000);
    // the button pressed, and the page back on another start of the server
    // a restart that keeps the files (stays) never lets go of them: the locks read every 2 ms, a gap in ms
    // panels: those the status named from the restart to the camera running (the start's date prompt gives way to the
    // shooting screen by itself, so a later look may miss it)
    let panels = new Set();
    const watchPanels = (into) => {
      const at = new URL(url), status = new URL('/api/status', at), token = at.searchParams.get('t');
      let on = true;
      const done = (async () => { while (on) { try { const s = await (await fetch(status, { headers: { 'X-Token': token } })).json(); into.add(s.panel ?? null); } catch (_) { /* between two servers */ } await sleep(20); } })();
      return () => { on = false; return done; };
    };
    const restarted = async (what, stays = false) => {
      const { started } = await api('/api/start');
      let free = null, gap = 0, reads = 0;
      const watch = stays ? setInterval(() => { reads++; if (held().every(Boolean)) free = null; else gap = Math.max(gap, Date.now() - (free ??= Date.now()) + 1); }, 2) : null;
      await go();
      const now = await until(async () => { try { return await api('/api/start'); } catch (_) { return { started }; } }, (d) => d.started !== started);
      const stop = watchPanels(panels = new Set());
      ok(now.started !== started, `${what}: the server restarted: ${(await form()).note}`);
      await until(form, (f) => f.n > 0 && !f.go && f.note === '');
      if (stays) { clearInterval(watch); ok(gap === 0 && reads > 100, `${what}: both kept files held through the restart: free for ${gap} ms, ${reads} reads`); }
      ok(await ev('location.href') === url, `${what}: at the same address`);
      const s = await running();
      await stop();
      return s;
    };
    const input = (inp) => api('/api/input?sync=1', inp);
    const shoot = async () => { for (const i of [{ type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' }, { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }]) await input(i); };
    const pictures = async () => ((await api('/api/card')).files ?? []).filter((f) => /\.JPG$/i.test(f.path)).map((f) => f.path);
    const kept = ['card', 'nvram'].map((n) => path.join(home, `.om-emu/${n}-${MODEL}.${n === 'card' ? 'omsd' : 'json'}`));
    const digests = () => kept.map((f) => (fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16) : null));

    const held = () => kept.map((f) => fs.existsSync(`${f}.lock`));

    const s0 = await running(), f0 = await form();
    ok(J(held()) === '[true,true]', `both kept files held: ${J(held())}`);
    ok(J(f0.v) === J({ hdmi: false, usb: 'cable', battery: 'none', rotate: true, sleep: false, nvram: true, card: true, card_size: '', lv_frames: false, wifi: false, loader: false }) && !f0.go && f0.off === 0, `the form at the start: ${J(f0)}`);
    ok(s0.stand_ins.includes('S-NVRAM'), 'the settings kept (S-NVRAM)');
    await input({ type: 'scene', change: { liveview: true, ev: 3, focal_mm: 40 } });
    await shoot();
    const mine = await pictures();
    ok(mine.length === 1, `a picture on the kept card: ${J(mine)}`);

    // refusals: the session goes on
    for (const [body, status] of [[{ hdmi: '--out=/x' }, 400], [{ nvram: '/etc/passwd' }, 400], [{}, 200]]) { const r = await api('/api/start', body); ok(r.status === status && !r.switching, `POST ${J(body)}: ${r.status} ${r.reason ?? ''}`); }
    const begun = (await api('/api/start')).started;
    await set({ card_size: '64' });
    ok((await form()).go, 'a change makes the button work');
    await go();
    const no = await answered();
    ok(/^not restarted: the kept card .* 8 GiB, and the size asked for is 64 GiB/.test(no.note) && no.go, `a card size against the kept card: ${no.note}`);
    ok((await api('/api/start')).started === begun && (await api('/api/status')).phase === 'running' && J(await pictures()) === J(mine), 'and the session goes on');
    await set({ card_size: '' });

    // the HDMI port
    await set({ hdmi: true });
    await restarted('HDMI on', true);
    const keptPanels = panels;
    const sc = await until(() => api('/api/status'), (s) => s.scene?.ev === 3, 60000);
    ok(sc.scene?.liveview && sc.scene.ev === 3 && Math.round(sc.scene.lens.focal_mm) === 40, `the scene carried, its zoom too: ${J([sc.scene?.liveview, sc.scene?.ev, sc.scene?.lens.focal_mm])}`);
    ok(J(await pictures()) === J(mine), 'the picture is still on the card');
    await ev(`document.getElementById('cardpanel').open = true, 0`);
    await until(() => ev(`!document.getElementById('hdmi-plug').disabled`), (x) => x, 30000);
    await ev(`document.getElementById('hdmi-plug').click(), 0`);
    const plugged = await until(() => api('/api/status'), (s) => s.hdmi?.cable === 'in' && s.hdmi.open, 60000);
    ok(plugged.hdmi?.cable === 'in' && !!plugged.hdmi.open, `Plug in works: ${J(plugged.hdmi)}`);

    // a blank camera; the kept files as they are. A session that keeps them does change them (the control below)
    await set({ nvram: false, card: false });
    const blank = await restarted('a blank camera'), d0 = digests();
    ok(d0.every(Boolean), `both files kept: ${J(d0)}`);
    ok(blank.stand_ins.includes('S-SETSAVE') && !blank.stand_ins.includes('S-NVRAM') && blank.hdmi && (await form()).v.nvram === false, `the camera is blank, the port still there: ${J((await form()).v)}`);
    ok(panels.has(324) && [...keptPanels].some(Number.isInteger) && !keptPanels.has(324), `it starts at the date prompt, panel 324, as the kept one does not: ${[...panels]}; ${[...keptPanels]}`);
    ok((await pictures()).length === 0, 'and so is the card');
    ok(J(held()) === '[false,false]', `the kept files are free for another player: ${J(held())}`);
    await shoot();
    ok((await pictures()).length === 1, 'a picture on the blank card');

    // a patch: one of another firmware refused, then one that changes unused bytes of this one
    const { loadImage } = await import('../checks/lib/env.mjs');
    const image = loadImage(), offset = 0x60F28F00 - MODEL_INFO.image_base, b64 = (b) => Buffer.from(b).toString('base64');
    const patch = (old) => J([{ block: 0, offset, old: b64(old), new: b64([1, 2, 3, 4]) }]);
    const choose = async (name, text) => {
      const f = path.join(tmp, name);
      fs.writeFileSync(f, text);
      const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-start-file="patch"]' });
      await p.S('DOM.setFileInputFiles', { files: [f], nodeId });
    };
    const before = (await api('/api/start')).started;
    await choose('other.json', patch([9, 9, 9, 9]));
    await go();
    const bad = await answered();
    ok(/^not restarted: the patch is refused: the file/.test(bad.note) && (await api('/api/start')).started === before, `a patch for other bytes: ${bad.note}`);
    await choose('mine.json', patch(image.subarray(offset, offset + 4)));
    const patched = await restarted('a patch');
    ok(patched.patch?.bytes === 4 && patched.patch.applied === 1 && /patch-[0-9a-f]{8}\.json$/.test(patched.patch.files[0]), `the patch is in: ${J(patched.patch).slice(0, 300)}`);
    ok((await form()).v.patch === true, 'and the form has it');
    ok(J(digests()) === J(d0), `the kept files as they were, after a picture and two sessions without them: ${J(digests())} ${J(d0)}`);

    // back
    await set({ patch: false, nvram: true, card: true, hdmi: false });
    const back = await restarted('back');
    ok(!back.patch && !back.hdmi && back.stand_ins.includes('S-NVRAM') && J(await pictures()) === J(mine), `the kept camera and its picture: ${J([back.patch, back.hdmi, await pictures()])}`);
    ok(J(held()) === '[true,true]', `and both files held again: ${J(held())}`);
    const args = execFileSync('ps', ['-ww', '-o', 'args=', '-p', String(main.p.pid)], { encoding: 'utf8' }).split(/\s+/).filter((x) => x.startsWith('--'));
    ok(new Set(args).size === args.length && args.includes('--port'), `one of each argument after 4 restarts: ${args.join(' ')}`);
    await shoot();
    await until(async () => digests()[0], (d) => d !== d0[0], 30000);
    ok(digests()[0] !== d0[0], 'control: a picture in a session that keeps the card changes its file');
    ok(p.thrown.length === 0, `thrown on the page, caught by nothing: ${J(p.thrown)}`);
    await p.close();
    process.kill(main.p.pid, 'SIGTERM');
    ok(await main.exited === 0, 'the server ends with 0');

    // where a restart is refused
    for (const [what, args, node, why] of [['--out', ['--card', 'off', '--nvram', 'off', '--out', path.join(tmp, 'out')], [], /^a session with --out keeps/],
      ['no process.execve', ['--card', 'off', '--nvram', 'off'], ['--import', 'data:text/javascript,delete process.execve'], /^this node cannot restart/]]) {
      const q = await openPage(c, await urlOf(play(args, node)), { waitLoad: true });
      const f = await (async () => { for (let i = 0; i < 240; i++) { const v = await q.ev(`({ n: document.querySelectorAll('[data-start], [data-start-file]').length, on: document.querySelectorAll('[data-start]:not(:disabled), [data-start-file]:not(:disabled)').length, go: !document.getElementById('start-go').disabled, note: document.getElementById('start-state').textContent })`); if (v.n) return v; await sleep(250); } return null; })();
      const r = await q.ev(`fetch('/api/start', { method: 'POST', headers: { 'X-Token': new URLSearchParams(location.search).get('t') }, body: '{"hdmi":true}' }).then(async (r) => [r.status, await r.json()])`);
      ok(f && f.on === 0 && !f.go && why.test(f.note) && r[0] === (node.length ? 501 : 409), `${what}: the form off with the reason: ${J(f)} ${J(r)}`);
      ok(q.thrown.length === 0, `thrown on the page, caught by nothing: ${J(q.thrown)}`);
      await q.close();
    }
  } catch (e) {
    ok(false, `${e.stack || e}`.slice(0, 900));
  } finally {
    stopKids();
    await Promise.race([Promise.all(kids.map((k) => k.exited)), sleep(15000)]);
    c?.cleanup();
    // the sessions' logs: without --out they are in the player's own place
    for (const { log } of kids) for (const m of log.matchAll(/^play: stopped; session log (.*)\/session\.json$/gm)) fs.rmSync(m[1], { recursive: true, force: true });
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    off();                     // (last: a signal during the wait above still removes tmp)
  }
  return { ...t, checks: t.checks, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--browser');
  let n = 0;
  for (const [opt, what, f] of [['--units', 'the page\'s start options, units', startUnits], ['--browser', `the page's start options in Chrome (${MODEL})`, startBrowser]]) {
    if (!all && !argv.includes(opt)) continue;
    const r = await f();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.not_run) notRun('the page\'s start options in Chrome', r.not_run);
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
