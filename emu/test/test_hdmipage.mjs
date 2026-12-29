// The HDMI output's picture on the pages (GET /api/hdmi-frame, src/lab/player.mjs hdmi_picture, web/ui.mjs hdmiPoll;
// emu/README.md, the player's HDMI output):
//   hdmipageUnits    without firmware: the route on a headless Player whose session gives a picture made here: RGBA with
//                    its headers, 204 for the sha the page has, the node host's PNG by way of its thread messages
//                    (host/labposts.mjs, host/proxy.mjs) with the same pixels, 409 with the reason for the cable out, a
//                    composite error and a path not modelled (the session goes on), with no session and for a picture
//                    another request's replaced, 400 for a bad after or timeout; nothing in the session log, no kept
//                    result with pixels, no lab time; when the page asks again (hdmiDue); both pages' elements
//   hdmipageBrowser  (firmware, Chrome; the model of OM_EMU_MODEL: E143, E146 or E147) one page, the node player's (play)
//                    or the browser player's (web), with the HDMI port and time paused: no picture and no request before
//                    Plug in; Plug in, MENU, DOWN and MENU each show a 1920 x 1080 picture; the inputs the page sent, run
//                    in this process with nobody looking, give at each of them the same lab time, the same frame of the
//                    monitor and, by hdmi_frame (what the session token shot:hdmi: writes), the canvas's pixels; no
//                    request while time is paused or the panel is closed; Full size; then in wall time a scene's live
//                    view, Save HDMI picture's file, a refusal (made here) that takes the picture away and gives its
//                    reason in the row, the session saved while the picture is polled, whose --replay ends on the saved
//                    frame; Unplug takes the picture away. Controls: MENU's picture is not the one before it, the
//                    canvas not the monitor's frame, and the replay without the plug ends on another frame
//   node emu/test/test_hdmipage.mjs [--units] [--browser play|web] [--png DIR]   (OM_EMU_MODEL=E146: another body)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createHash as nodeHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';
import { rgbaOf } from '../web/frame.mjs';
import { hdmiDue, hdmiShown, HDMI_POLL, HDMI_SLOW } from '../web/ui.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const J = JSON.stringify;
const sha16 = (b) => nodeHash('sha256').update(b).digest('hex').slice(0, 16);
const tester = () => {
  const bad = [], notes = [];
  let checks = 0;
  return { bad, notes, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function hdmipageUnits() {
  const t = tester(), { ok } = t;
  const { Player } = await import('../src/lab/player.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const { PlayError } = await import('../src/lab/play.mjs');
  const { ValueError } = await import('../src/lab/errors.mjs');
  const { Unported } = await import('../src/core/mem.mjs');
  const { createHash } = await import('../src/util/sha256.mjs');
  const { labPosts } = await import('../host/labposts.mjs');
  const { PlayerProxy } = await import('../host/proxy.mjs');
  const { pngRaw } = await import('../host/server.mjs');
  const { newFlags } = await import('../host/portqueue.mjs');

  const picture = (n) => { const w = new Uint32Array(8); for (let i = 0; i < 8; i++) w[i] = 0x808000 | (16 * i + n); return new Uint8Array(w.buffer); };
  let look = () => [4, 2, picture(0)];
  const mk = (session, env = {}) => {
    let api = null;
    const pl = new Player({ idle: 'off', out: '<out>', replay: null }, { createHash, wallClock: () => performance.now() / 1000, onHdmiFrame: (...x) => api.onHdmiFrame(...x), ...env });
    api = new PlayApi(pl, { tables: null, frameRgba: rgbaOf });
    if (session) { pl.session = { hdmi_frame: () => look(), lab: { lab_time: () => 5e9 } }; pl.phase = 'running'; }
    return { pl, api };
  };
  const drain = (pl) => { while (pl.q.length || pl.held.length) pl.tick(); };
  const get = async ({ pl, api }, p) => {
    const r = api.handle({ method: 'GET', path: p, headers: {} });
    drain(pl);
    const res = await r, h = new Map(res.headers.map(([k, v]) => [k.toLowerCase(), v]));
    return { status: res.status, h, body: res.body, error: res.status >= 400 ? JSON.parse(new TextDecoder().decode(res.body)).error : null };
  };
  const p = mk(true), want = rgbaOf(4, 2, picture(0)), sha = sha16(picture(0));
  const a = await get(p, '/api/hdmi-frame');
  ok(a.status === 200 && a.h.get('content-type') === 'application/octet-stream' && a.h.get('x-image-width') === '4' && a.h.get('x-image-height') === '2' && a.h.get('x-lab-ns') === '5000000000'
    && a.h.get('x-frame-sha') === sha && Buffer.from(want).equals(Buffer.from(a.body)), `the picture as RGBA: ${a.status} ${J([...a.h])}`);
  const b = await get(p, `/api/hdmi-frame?after=${sha}`);
  look = () => [4, 2, picture(1)];
  const c = await get(p, `/api/hdmi-frame?after=${sha}`);
  ok(b.status === 204 && b.body.length === 0 && b.h.get('x-frame-sha') === sha && c.status === 200 && c.h.get('x-frame-sha') === sha16(picture(1)), `the one the page has: 204, another one 200: ${b.status}, ${c.status}`);
  for (const [q, e] of [['after=1', 'after'], ['after=XYZ', 'after'], ['timeout=x', 'timeout']]) { const r = await get(p, `/api/hdmi-frame?${q}`); ok(r.status === 400 && r.error === e, `${q}: ${r.status} ${r.error}`); }
  for (const [e, re] of [[new ValueError('hdmi: no picture, the cable is out'), /cable is out/], [new PlayError('composite ERROR: []'), /^composite ERROR/], [new Unported('a layer'), /a layer/]]) {
    look = () => { throw e; };
    const r = await get(p, '/api/hdmi-frame');
    ok(r.status === 409 && re.test(r.error) && p.pl.session !== null && p.pl.phase === 'running', `${e.name}: 409 with its reason, the session as it was: ${r.status} ${r.error}, ${p.pl.phase}`);
  }
  look = () => { throw new TypeError('a bug'); };
  let thrown = null;
  const bug = mk(true);
  bug.api.handle({ method: 'GET', path: '/api/hdmi-frame', headers: {} });
  try { drain(bug.pl); } catch (e) { thrown = e; }
  ok(thrown instanceof TypeError, `control: a failure of the lab's own code is no refusal: ${thrown}`);
  look = () => [4, 2, picture(2)];
  const two = [p.api.handle({ method: 'GET', path: '/api/hdmi-frame', headers: {} }), p.api.handle({ method: 'GET', path: '/api/hdmi-frame', headers: {} })];
  drain(p.pl);
  const st = (await Promise.all(two)).map((r) => r.status);
  ok(J(st) === '[409,200]' && p.api.hdmi === null, `two at once in one turn: the first asked to ask again, none kept: ${J(st)}`);
  const none = await get(mk(false), '/api/hdmi-frame');
  ok(none.status === 409 && /^no session/.test(none.error), `no session: ${none.status} ${none.error}`);
  p.pl.submit({ type: 'hdmiframe' });
  drain(p.pl);
  const kept = [...p.pl.results.values()];
  ok(kept.length === 1 && J(kept[0].hdmi) === J({ w: 4, h: 2, lab_ns: 5e9, sha16: sha16(picture(2)), same: false }) && p.pl.log.length === 0 && p.pl.frame_seq === 0,
    `an input's own result has no pixels, the log nothing: ${J(kept)}, ${p.pl.log.length}`);

  // the node host: the lab thread's messages (as a port gives them: a clone), the main thread's proxy, its PNG
  const msgs = [], lab = mk(true, { ...labPosts((m, tr) => msgs.push(structuredClone(m, tr ? { transfer: tr } : {}))) });
  const px = new PlayerProxy({}, newFlags(), { postMessage() {} });
  px.api = new PlayApi(px, { tables: null, framePng: pngRaw });
  const pending = px.api.handle({ method: 'GET', path: '/api/hdmi-frame', headers: {} });
  lab.pl.submit({ type: 'hdmiframe' });
  drain(lab.pl);
  ok(J(msgs.map((m) => m.type).filter((x) => x !== 'status')) === '["hdmiframe","result"]', `the pixels go before the result: ${J(msgs.map((m) => m.type))}`);
  for (const m of msgs) if (m.type !== 'status') px.onMessage(m);
  const png = await pending, bytes = Buffer.from(png.body), at = bytes.indexOf('IDAT'), rows = zlib.inflateSync(bytes.subarray(at + 4, at + 4 + bytes.readUInt32BE(at - 4)));
  let same = rows.length === 2 * 13;
  const rgba = rgbaOf(4, 2, picture(2));
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) for (let k = 0; k < 3; k++) if (rows[13 * y + 1 + 3 * x + k] !== rgba[4 * (4 * y + x) + k]) same = false;
  ok(png.status === 200 && new Map(png.headers).get('Content-Type') === 'image/png' && bytes.readUInt32BE(16) === 4 && bytes.readUInt32BE(20) === 2 && same, `the node host's PNG has the same pixels: ${png.status}, ${same}`);

  // when the page asks again
  const h = { at: 1000, took: 100, frame: 7, lab_ns: 10 };
  ok(hdmiDue({ at: null }, 0, 0, null) === 0 && hdmiDue(h, 1000, 8, 20) === HDMI_POLL && hdmiDue(h, 1000 + HDMI_POLL + 5, 8, 20) === 0 && hdmiDue(h, 1000, 7, 20) === HDMI_SLOW
    && hdmiDue({ ...h, took: 900 }, 1100, 8, 20) === 1700 && hdmiDue(h, 99999, 7, 10) === null,
  'asked at once the first time, a frame later HDMI_POLL on, lab time alone HDMI_SLOW, a slow answer twice its time, nothing moved never');
  const open = { format: 13 };
  ok(hdmiShown({ cable: 'in', open }, true) && !hdmiShown({ cable: 'out', open }, true) && !hdmiShown({ cable: 'in' }, true) && !hdmiShown({ cable: 'in', open }, false) && !hdmiShown(undefined, true), 'a picture only with the cable in, the output open and a session');
  const css = fs.readFileSync(path.join(EMU, 'web/ui.css'), 'utf8');
  for (const page of ['play.html', 'index.html']) {
    const html = fs.readFileSync(path.join(EMU, 'web', page), 'utf8'), ids = ['hdmi-view', 'hdmi-canvas', 'hdmi-save', 'hdmi-full', 'hdmi-saved', 'hdmi-caption'];
    ok(ids.every((id) => html.split(`id="${id}"`).length === 2) && /class="hdmiview" id="hdmi-view" hidden/.test(html) && css.includes('.hdmiview canvas'), `${page}: the picture's element, hidden at first, with its own rules`);
  }
  return t;
}

// ---- the pages in Chrome ------------------------------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function nodeEnv() {
  const E = await import('../checks/lib/env.mjs');
  return { rom: E.loadImage(), resBlock: E.loadBlock(), nand: E.loadNand(), createHash: E.createHash, wallClock: () => performance.now() / 1000 };
}
// The inputs the page sent, run here one at a time with time paused and nobody looking; after each: the lab time, the
// frame of the monitor and the HDMI output's picture (its RGBA's sha, or null; refused: the reason of a composite the
// channel cannot give yet). With no headphone in the jack, as a session starts, the plug's step ends about 0.3 s earlier
// than with one, before channel 0 has latched its first frame (X, E143, E146 and E147; docs/hle-gaps/4.5.md 4.5.8)
async function unseen(args, sent) {
  const { Player } = await import('../src/lab/player.mjs');
  const pl = new Player(args, await nodeEnv()), out = [];
  pl.open_session();
  for (const inp of sent) {
    pl.submit(inp);
    while (pl.q.length || pl.held.length) pl.tick();
    out.push({ lab_ns: pl.session.lab.lab_time(), frame: pl.frame[3], a15: pl.session.a15_frames });
  }
  pl.close_session();
  // (looked at in a second run, so that the first is one without a look)
  const p2 = new Player(args, await nodeEnv());
  p2.open_session();
  sent.forEach((inp, i) => {
    p2.submit(inp);
    while (p2.q.length || p2.held.length) p2.tick();
    let pic = null;
    try { const [w, h, raw] = p2.session.hdmi_frame(); pic = { size: [w, h], sha: sha16(raw), rgba: sha16(rgbaOf(w, h, raw)) }; } catch (e) { if (e.name === 'PlayError' && /^composite /.test(e.message)) out[i].refused = e.message; else if (e.name !== 'ValueError') throw e; }
    out[i].hdmi = pic;
  });
  p2.close_session();
  return out;
}
async function replayed(args, text) {
  const { Player, replayDml } = await import('../src/lab/player.mjs'), { replayJpeg } = await import('../src/lab/sessionfile.mjs');
  let last = null;
  // (the pages' sessions run with --jpeg full, the browser's with --dml auto, which the document names)
  const pl = new Player({ ...args, jpeg: replayJpeg('saved.json', text), dml: replayDml('saved.json', text), replay: 'saved.json' }, { ...await nodeEnv(), readReplay: () => text, onFrame: (w, h, raw, meta) => { last = meta.sha16; } });
  pl.submit({ type: 'control', op: 'quit' });
  pl.run();
  return { last, error: pl.error?.message ?? null };
}

export async function hdmipageBrowser(host, pngDir = null) {
  const t = tester(), { ok } = t;
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const chrome = defaultChrome();
  if (!chrome) { t.not_run = NO_CHROME; return t; }
  if (!MODEL_INFO.hdmi) throw new Error(`${MODEL} has no HDMI port in the lab`);
  const { bin } = MODEL_INFO, file = [process.env.OM_FW_DIR && path.join(process.env.OM_FW_DIR, bin), path.join(EMU, '../fw', bin)].find((f) => f && fs.existsSync(f));
  if (host === 'web' && !file) { t.not_run = `no ${bin} ($OM_FW_DIR or fw/)`; return t; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hdmipage-')), dl = path.join(tmp, 'downloads');
  fs.mkdirSync(dl);
  let c = null, server = null, play = null;
  const killPlay = () => { play?.kill('SIGKILL'); };
  process.on('exit', killPlay);                  // (a signal ends this process through host/chrome.mjs's handlers)
  try {
    let url, log = '';
    if (host === 'play') {
      play = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--model', MODEL, '--no-browser', '--hdmi', 'on', '--idle', 'off', '--debug-api', '--nvram', 'off', '--card', 'off', '--out', path.join(tmp, 'play')],
        { env: { ...testCards(), OM_EMU_NVRAM: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
      play.stdout.on('data', (d) => { log += d; }); play.stderr.on('data', (d) => { log += d; });
      for (let i = 0; i < 1200 && !url && play.exitCode === null; i++) { await sleep(100); url = /play: (http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+)/.exec(log)?.[1]; }
      if (!url) throw new Error(`play.mjs gave no address: ${log.slice(-600)}`);
    } else {
      const { serveSite } = await import('../bin/site.mjs'), s = await serveSite(EMU, '/');
      server = s.server; url = `${s.origin}/web/index.html?model=${MODEL}&hdmi=on&idle=off&debug_api=1&nvram=0&card=0`;
    }
    c = await startChrome({ chrome, prof: path.join(tmp, 'chrome'), name: 'hdmipage' });
    await c.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    const errors = [];
    const p = await openPage(c, url, { waitLoad: true, onEvent: (m) => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); } });
    const until = async (expr, what, ms = 300000) => {
      for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { const v = await p.ev(expr); if (v) return v; } catch { /* loading */ } await sleep(100); }
      throw new Error(`${what}: not within ${ms / 1000} s: ${J(await p.ev(`[document.getElementById('phase').textContent, document.getElementById('hdmi-state').textContent, document.getElementById('errbox').textContent.slice(0, 400)]`))}`);
    };
    if (host === 'web') {
      await until('!!window.__playPage', 'the page');
      const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
      await p.S('DOM.setFileInputFiles', { nodeId, files: [path.resolve(file)] });
    }
    // the host's API as the page has it, every input sent through it in order, and the requests for the picture
    await p.ev(host === 'web'
      ? `(() => { const f = __player.api.bind(__player); window.T = { sent: [], asks: 0, api: (q, b) => __player.api(q, b) };
           __player.api = async (q, b) => { if (q.startsWith('/api/hdmi-frame')) { T.asks++; if (T.refuse) return { status: 409, json: async () => ({ error: T.refuse }) }; } if (q.startsWith('/api/input')) T.sent.push(b); return f(q, b); }; return 0; })()`
      : `(() => { const f = window.fetch, H = { 'X-Token': new URLSearchParams(location.search).get('t'), 'Content-Type': 'application/json' };
           window.T = { sent: [], asks: 0, api: (q, b) => fetch(q, b === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(b) }) };
           window.fetch = async (q, o) => { if (String(q).startsWith('/api/hdmi-frame')) { T.asks++; if (T.refuse) return new Response(JSON.stringify({ error: T.refuse }), { status: 409 }); } if (String(q).startsWith('/api/input')) T.sent.push(JSON.parse(o.body)); return f(q, o); }; return 0; })()`);
    const status = () => p.ev(`T.api('/api/status?after=0').then((r) => r.json()).then((s) => ({ phase: s.phase, queue: s.queue, lab_ns: s.lab_ns, frame_seq: s.frame_seq, hdmi: s.hdmi, stand_ins: s.stand_ins, a15: s.a15_frames }))`);
    await until(`document.getElementById('phase').textContent === 'running' && T.api('/api/status?after=0').then((r) => r.json()).then((s) => s.frame_seq >= 1)`, 'the shooting screen');
    const input = async (inp) => {
      const r = await p.ev(`T.api('/api/input?sync=1&timeout=600', ${J(inp)}).then((r) => r.json())`);
      if (!r.result || r.result.error) throw new Error(`${J(inp)}: ${J(r).slice(0, 400)}`);
    };
    const wait = (ms) => input({ type: 'token', token: `WAIT:${ms}` });
    const key = async (id) => { for (const action of ['down', 'up']) { await input({ type: 'key', id, action }); await wait(300); } };
    const asks = () => p.ev('T.asks');
    // what the page shows, once its picture is the one of the session's lab time
    const view = () => p.ev(`(async () => { const v = document.getElementById('hdmi-view'), c = document.getElementById('hdmi-canvas'), cv = document.getElementById('cv');
      const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
      const px = async (x) => hex(x.getContext('2d').getImageData(0, 0, x.width, x.height).data);
      return { hidden: v.hidden, size: [c.width, c.height], sha: v.dataset.sha ?? null, lab_ns: Number(v.dataset.labNs), rgba: await px(c), screen: await px(cv), row: document.getElementById('hdmi-state').textContent, caption: document.getElementById('hdmi-caption').textContent }; })()`);
    const settled = async (what) => {
      const { lab_ns } = await status();
      await until(`document.getElementById('hdmi-view').dataset.labNs === '${lab_ns}'`, `${what}: the picture at ${lab_ns} ns`, 60000);
      const [v, n] = [await view(), await p.ev('T.sent.length')], s = await status(), fr = await p.ev(`T.api('/api/frame?after=0').then((r) => r.headers.get('X-Frame-Sha'))`);
      return { ...v, n, now: s.lab_ns, frame: fr, a15: s.a15 };
    };
    const shot = async (name) => { if (pngDir) { fs.mkdirSync(pngDir, { recursive: true }); await p.ev(`document.getElementById('hdmi-state').parentElement.scrollIntoView(), 0`); await sleep(200); await p.screenshot(path.join(pngDir, `${host}-${MODEL}-${name}.png`)); } };

    await p.ev(`document.getElementById('cardpanel').open = true; document.getElementById('hdmi-state').parentElement.scrollIntoView({ block: 'center' }); 0`);
    await until(`!document.getElementById('hdmi-plug').disabled`, 'Plug in');
    await sleep(700);
    const v0 = await view();
    ok(v0.hidden && await asks() === 0, `before the plug no picture and no request: ${J(v0)}, ${await asks()}`);
    await p.ev(`document.getElementById('hdmi-plug').click(), 0`);
    await until(`!document.getElementById('hdmi-unplug').disabled`, 'the cable in');
    await wait(2000);
    const seen = [['the plug', await settled('the plug')]];
    await shot('plug');
    for (const k of ['menu', 'down', 'menu']) { await key(k); seen.push([k, await settled(k)]); if (k === 'down') await shot('menu'); }
    ok(seen.every(([, v]) => !v.hidden && J(v.size) === '[1920,1080]' && v.lab_ns === v.now && v.caption.startsWith('1920 x 1080 at ')), `a 1920 x 1080 picture after each: ${J(seen)}`);
    const shas = seen.map(([, v]) => v.sha);
    ok(shas[1] !== shas[0] && shas[2] !== shas[1] && shas[3] === shas[0] && seen.every(([, v]) => v.rgba !== v.screen), `MENU, DOWN and MENU change it and back; control: it is not the monitor's: ${J(shas)}`);
    // time paused: nothing to ask for
    await sleep(1500);
    const n0 = await asks();
    await sleep(1500);
    ok(n0 > 0 && await asks() === n0, `with time paused the page asks no more: ${n0}, ${await asks()}`);
    const full = await p.ev(`(() => { const b = document.getElementById('hdmi-full'), c = document.getElementById('hdmi-canvas'), w = () => c.getBoundingClientRect().width, a = w(); b.click(); const f = [w(), b.getAttribute('aria-pressed')]; b.click(); return [a, ...f, w(), document.documentElement.scrollWidth <= innerWidth]; })()`);
    ok(full[0] <= 960 && full[1] === 1920 && full[2] === 'true' && full[3] === full[0] && full[4], `Full size and back: ${J(full)}`);
    // the panel closed: nobody looks, and the page asks for nothing; opened, it catches up
    await p.ev(`document.getElementById('cardpanel').open = false; 0`);
    await sleep(500);
    const n1 = await asks();
    await key('menu');
    await sleep(1500);
    const n2 = await asks();
    await p.ev(`document.getElementById('cardpanel').open = true; document.getElementById('hdmi-state').parentElement.scrollIntoView({ block: 'center' }); 0`);
    seen.push(['menu, the panel closed', await settled('the panel open again')]);
    ok(n1 === n2 && seen.at(-1)[1].sha !== shas[0] && await asks() > n2, `the panel closed: no request (${n1}, ${n2}), and the picture of MENU once it is open: ${seen.at(-1)[1].sha}`);
    await key('menu');
    const sent = await p.ev('T.sent'), base = { ...PLAYER_PARSER, no_browser: true, out: '<out>', no_wait_on_error: true, debug_api: true, hdmi: 'on', idle: 'off', lv_frames: 'auto' };
    const ref = await unseen(base, sent);
    ok(ref.every((x, i) => x.refused === undefined || sent[i].type === 'hdmi'), `a picture not ready yet at the plug alone: ${J(ref.map((x, i) => [sent[i], x.refused]).filter(([, w]) => w))}`);
    for (const [name, v] of seen) {
      const r = ref[v.n - 1];
      ok(v.now === r.lab_ns && v.frame === r.frame && v.a15 === r.a15, `${name}: the lab time, the monitor's frame and the count under A15 of a run nobody looked at: ${J([v.now, v.frame, v.a15])}, ${J(r)}`);
      ok(r.hdmi !== null && J(r.hdmi.size) === J(v.size) && r.hdmi.sha === v.sha && r.hdmi.rgba === v.rgba, `${name}: the canvas has the pixels of shot:hdmi: there: ${J([v.sha, v.rgba])}, ${J(r.hdmi)}`);
    }

    // in wall time, a still scene's live view, polled; then the session saved, whose replay ends on the frame shown
    await input({ type: 'control', op: 'resume' });
    await input({ type: 'scene', change: { liveview: true } });
    const s0 = await status(), a0 = await asks(), w0 = performance.now();
    await until(`T.asks >= ${a0 + 5}`, 'five pictures more in wall time');
    const s1 = await status(), rate = (await asks() - a0) / ((performance.now() - w0) / 1000);
    ok(s1.lab_ns > s0.lab_ns && rate <= 1000 / HDMI_POLL + 1, `time runs and the page asks at most every ${HDMI_POLL} ms: ${rate.toFixed(1)}/s, ${s0.lab_ns} to ${s1.lab_ns}`);
    const live = await view();
    ok(!live.hidden && live.sha !== shas[0], `the live view is on it: ${live.sha}`);
    await shot('live');
    // the picture as a file, and a refusal: the picture goes, its reason in the row, and it comes back once there is one
    await p.ev(`document.getElementById('hdmi-save').click(), 0`);
    const said = await until(`document.getElementById('hdmi-saved').textContent`, 'Save HDMI picture', 60000), name = /^Saved (hdmi-\S+\.png): 1920 x 1080$/.exec(said)?.[1] ?? '';
    let png = null;
    for (let i = 0; i < 300 && !png; i++) { try { const f = fs.readFileSync(path.join(dl, name)); if (f.length) png = f; } catch { /* not yet */ } await sleep(100); }
    ok(name.startsWith(`hdmi-${MODEL}-`) && png?.readUInt32BE(16) === 1920 && png.readUInt32BE(20) === 1080, `Save HDMI picture: ${said}, ${png?.length} bytes`);
    await p.ev(`T.refuse = 'composite ERROR: a test', 0`);
    await until(`document.getElementById('hdmi-view').hidden`, 'the picture gone at a refusal', 60000);
    const no = await view();
    await p.ev(`T.refuse = null, 0`);
    await until(`!document.getElementById('hdmi-view').hidden`, 'the picture back', 60000);
    ok(no.sha === null && no.row.endsWith(' · no picture: composite ERROR: a test') && !(await view()).row.includes('no picture'), `a refusal takes the picture away with its reason in the row: ${J(no)}`);
    const doc = await p.ev(`T.api('/api/session-log').then((r) => r.json())`), saved = doc.inputs.at(-1).frame;
    const again = await replayed(base, J(doc)), ctl = await replayed(base, J({ ...doc, inputs: doc.inputs.filter((e) => e.input.type !== 'hdmi') }));
    ok(!doc.inputs.some((e) => e.input.type === 'hdmiframe') && again.error === null && again.last === saved, `the saved session, ${doc.inputs.length} inputs, replays to its last frame: ${J(again)}, ${saved}`);
    ok(ctl.error === null && ctl.last !== null && ctl.last !== saved, `control: without the plug the replay ends on another frame: ${J(ctl)}`);

    await p.ev(`document.getElementById('hdmi-unplug').click(), 0`);
    await until(`document.getElementById('hdmi-view').hidden && !document.getElementById('hdmi-plug').disabled`, 'the picture gone after Unplug', 60000);
    const a1 = await asks();
    await sleep(1500);
    const gone = await view();
    ok(gone.hidden && J(gone.size) === '[1,1]' && gone.sha === null && gone.row.startsWith('cable out') && !gone.row.includes('output open') && await asks() === a1, `Unplug takes it away: ${J(gone)}, ${a1}, ${await asks()}`);
    await shot('unplug');
    ok(errors.length === 0, `no error on the page: ${errors}`);
    t.notes.push(`${host} ${MODEL}: ${sent.length} inputs, pictures ${J(shas)}, ${rate.toFixed(1)} requests/s in wall time, the replay ${again.last}`);
  } catch (e) { ok(false, `${host} ${MODEL}: ${e.stack?.slice(0, 1200) ?? e}`); } finally {
    c?.cleanup(); server?.close(); server?.closeAllConnections?.();
    killPlay();
    process.off('exit', killPlay);
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), b = argv.indexOf('--browser'), g = argv.indexOf('--png');
  const runs = [];
  if (b < 0 || argv.includes('--units')) runs.push(['units', hdmipageUnits]);
  if (b >= 0) runs.push([argv[b + 1], () => hdmipageBrowser(argv[b + 1], g >= 0 ? argv[g + 1] : null)]);
  if (runs.some(([n]) => !['units', 'play', 'web'].includes(n))) { console.error('test_hdmipage.mjs [--units] [--browser play|web] [--png DIR]'); process.exit(2); }
  let n = 0;
  for (const [name, f] of runs) {
    const r = await f();
    console.log(`the HDMI picture on the pages, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.notes.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.not_run) notRun(`the HDMI picture on the pages, ${name} in Chrome`, r.not_run);
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
