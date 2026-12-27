// The session as a file (src/lab/sessionfile.mjs, src/lab/player.mjs session_log, GET /api/session-log, the pages'
// Save session and Save screen; emu/README.md "Scripted sessions", beside --replay):
//   sessionlogUnits (firmware-free)
//     the log's files (host/logfiles.mjs): a second run in the same directory replaces the first one's
//     the options: SAVED_ARGS holds every play.mjs option that moves the lab with its default, and no other; the
//         command a file gives (its replay field) parses back to the session's options
//     what the file discloses: a Player with paths in its output directory, replay path and patch files, a page's id
//         and clock in its inputs: none of them in the document, the patch files' names kept (control: session.json's
//         document has the paths and the id); of a card its capacity and whether it was blank
//     a save changes nothing: the pending idle slices stay for the next log entry, the log has no entry of it
//     refusals: a log of another model, named with both models; another firmware release; a log without its first
//         inputs; a saved session under other options (each named), S-LENS among them; a session.json from before the
//         fields, and a session.jsonl, not checked; another --c3d, in both formats; by Player.run too, before a session starts
//     cards: a replay's cards take the log's capacities; the note for a card that was not blank
//     the route: 200 with the document, 409 once stopped, 504 with no answer, 400 for a bad timeout
//     the pages: both have the buttons and the line that says what the file holds; the names and the line after a save
//   sessionlogBrowser HOST (firmware E143 and Chrome), HOST play (bin/play.mjs and play.html) or web (index.html, the
//         .BIN from $OM_BIN, $OM_FW_DIR or fw/): the menu opened and closed by the M key, the ISO setting changed, live
//         view on, S2, live view on again; Save session clicked while the session runs, and Save screen (a PNG of
//         the canvas's size); the
//         session runs on (a second save holds the first one's inputs and more); the file names no path, host or
//         environment value of this machine; node bin/play.mjs --replay FILE runs every input at its lab time and
//         ends with the frame the page showed at the save; the same file on E146 is refused with both names. play
//         turns the camera off and on after the ISO, so its second session starts from the kept state. Controls: play's
//         file without its nvram field, and web's without the dial's input, end on another frame. (The frame
//         logged with an input is not compared: a replay may publish a later one there, a screen on its way in)
//   node emu/test/test_sessionlog.mjs [--units] [--browser play|web]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const LATE_NS = 50_000;                         // the latest input seen in a replay: 33,154 ns (4.9.6)
const J = JSON.stringify;
const tester = () => {
  const bad = [], notes = [];
  let checks = 0;
  return { bad, notes, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };

export async function sessionlogUnits() {
  const t = tester(), { ok } = t;
  const F = await import('../src/lab/sessionfile.mjs');
  const { Player, replayC3dRefusal } = await import('../src/lab/player.mjs');
  const { PlayApi } = await import('../src/lab/playapi.mjs');
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { ACTIONS, parsePlayArgs } = await import('../host/playcli.mjs');
  const { playerArgs } = await import('../web/args.mjs');
  const U = await import('../web/ui.mjs');

  // ---- the log's files in a directory used before (host/logfiles.mjs, bin/play.mjs's --out): the first write removes
  // an earlier run's inputs and what it started from, and nothing before it (a --replay may read that log); another
  // session's files stay
  const { logSink } = await import('../host/logfiles.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sessionlog-out-')), has = (d) => Object.fromEntries(fs.readdirSync(d).sort().map((f) => [f, fs.readFileSync(path.join(d, f), 'utf8')]));
  try {
    const one = logSink(dir);
    for (const [n, x] of [['session.nvram.json', 'n1'], ['session.card.json', 'c1'], ['session.carried.json', 'p1'], ['session.jsonl', 'a\n'], ['session.jsonl', 'b\n'], ['session.json', 'j1']]) one(n, x);
    fs.writeFileSync(path.join(dir, 'session-2.jsonl'), 'other');
    const first = has(dir), two = logSink(dir);
    ok(first['session.jsonl'] === 'a\nb\n' && Object.keys(first).length === 6 && J(has(dir)) === J(first), `one run's files, untouched before the next one writes: ${J(first)}`);
    two('session.jsonl', 'c\n'); two('session.jsonl', 'd\n'); two('session.json', 'j2');
    ok(J(has(dir)) === J({ 'session-2.jsonl': 'other', 'session.json': 'j2', 'session.jsonl': 'c\nd\n' }), `the next run's alone: ${J(has(dir))}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  // ---- the options
  const HOST_ONLY = ['evf_layout', 'port', 'no_browser', 'out', 'replay', 'x_trim_keep', 'card'];     // (evf_layout: a no-op; card: the kept card's file)
  const defaults = Object.fromEntries(ACTIONS.map((x) => [x.opt.slice(2).replaceAll('-', '_'), x.default ?? (x.repeat ? [] : null)]).filter(([k]) => !HOST_ONLY.includes(k)));
  ok(J(Object.entries(defaults).sort()) === J(Object.entries(F.SAVED_ARGS).sort()), `SAVED_ARGS is play.mjs's options that move the lab, with their defaults: ${J([defaults, F.SAVED_ARGS])}`);
  ok(J(F.savedArgs(playerArgs({}))) === J(F.SAVED_ARGS) && J(F.savedArgs(parsePlayArgs([]))) === J(F.SAVED_ARGS), 'both hosts\' default options are the defaults');
  const HOME = '/srv/someone/private', END = { phase: 'running', entry: null, lens: null };
  const base = (o = {}) => ({ model: MODEL, firmware: F.firmwareDoc(), args: parsePlayArgs(['--out', `${HOME}/out`, '--port', '4711', '--card', `${HOME}/card.omsd`]), inputs: [], ...o });
  const argv = ['--hdmi', 'on', '--rotate', 'off', '--no-bgdraw', '--held', 'menu', '--held', 'ok', '--creative-dial', '3', '--a15', 'on', '--debug-api'];
  const opt = F.sessionFile(base({ args: parsePlayArgs(argv), lens_model: 'olympus-45-1.8' }), { ...END, lens: 'stand-in' });
  const words = opt.replay.split(' '), at = words.indexOf('--model');
  const back = parsePlayArgs(words.slice(at + 2).map((w) => (w === 'FILE' ? 'x.json' : w)));
  ok(words[0] === 'OM_EMU_LENS=stand-in' && words[at + 1] === MODEL && J({ ...F.savedArgs(back), idle: 'wall' }) === J(opt.args) && back.lens === 'olympus-45-1.8' && back.replay === 'x.json',
    `the file's replay command gives the session's options again: ${opt.replay}`);
  ok(parsePlayArgs(['--card', '/x']).card === '/x' && !J(F.sessionFile(base(), END)).includes(HOME), 'the kept card\'s file is not in it');
  ok(F.sessionFile(base(), END).replay === `node emu/bin/play.mjs --model ${MODEL} --replay FILE`, 'default options: the model and the file alone');

  // ---- what the file discloses
  const patch = { files: [`${HOME}/a.json`, `${HOME}/a.json.d\\b.json`], applied: 2, bytes: 3, blocks: [], mods: [{ file: `${HOME}/a.json`, id: 'm', edits: 1 }],
    not_applied: [{ file: `${HOME}/a.json`, field: 'x', why: `in ${HOME}/a.json only` }] };
  const page = { client: 'pageid7f3a', cseq: 1, t_client: 1234.5 };
  const player = (a = {}, env = {}) => new Player({ idle: 'off', tab: '7,1,1', out: `${HOME}/out`, replay: null, ...a }, { wallClock: () => 0, ...env });
  const ask = (pl) => { const seq = pl.submit({ type: 'sessionlog' }); pl.tick(); return pl.pop_result(seq); };
  const pl = player({ replay: `${HOME}/r.json` }, { patch });
  pl.log_input({ type: 'key', id: 'menu', action: 'down', ...page, seq: 1, t_wall: 5 }, null, 100);
  pl.set_phase('error', { message: `LabError: ${HOME}/nvram.json`, stderr_tail: '', traceback: '' });
  pl.cards_start = { card: { sectors: 16777216, blank: false }, card2: null };
  const res = ask(pl), doc = res.log, text = J(doc), raw = J(pl.session_doc());
  ok(res.error === null && res.dropped === false && doc.format === F.SESSION_FORMAT && doc.version === 1 && doc.model === MODEL && doc.firmware.bin === MODEL_INFO.bin && doc.firmware.version === MODEL_INFO.version && doc.phase === 'error',
    `the document names its form, the model, the release and the phase, with no session running too: ${text.slice(0, 200)}`);
  ok(![HOME, 'someone', 'pageid7f3a', 't_client', 'cseq', 't_wall'].some((x) => text.includes(x)), `no path, page id or page clock in it: ${text}`);
  ok([`${HOME}/out`, `${HOME}/a.json`, 'pageid7f3a', 't_client'].every((x) => raw.includes(x)), 'control: session.json\'s own document has them');
  ok(J(doc.patch.files) === J(['a.json', 'b.json']) && doc.patch.mods[0].file === 'a.json' && doc.patch.not_applied[0].why === 'in a.json only', `the patch files by name: ${J(doc.patch)}`);
  ok(J(doc.inputs[0].input) === J({ type: 'key', id: 'menu', action: 'down' }) && doc.inputs[0].lab_ns === 100 && doc.inputs.length === 1, `the input and its lab time; no entry of the save without a session: ${J(doc.inputs)}`);
  ok(doc.card.sectors === 16777216 && doc.card.blank === false && /its files are not in this document/.test(doc.card.note), `the card was not blank, said so: ${J(doc.card)}`);

  // ---- a save takes nothing from the running session (a stand-in session: its lab time alone)
  const run = player();
  run.log_input({ type: 'key', id: 'ok', action: 'down' }, null, 50);
  run.session = { lab: { lab_time: () => 900, lt: null, sim: null }, a15_frames: 0 };
  run.stand_ins_in_use = () => [];
  run.idle_slices = [300, 700, 950];
  run.frame = [null, 'tft', 830, 'cafe'];
  run.frame_from = 800;
  let r1 = null;
  run.finish = (_i, _r, _e, x) => { r1 = x.log; };
  run.session_log({ type: 'sessionlog' });
  const end = r1.inputs.at(-1);
  ok(end.lab_ns === 800 && J(end.idle_slices) === '[300,700]' && J(end.input) === J({ type: 'internal', what: 'saved' }) && end.frame === 'cafe', `the last entry: the lab time the frame shown was asked for at, the slices until then, that frame: ${J(end)}`);
  ok(J(run.idle_slices) === '[300,700,950]' && run.log.length === 1 && run.log_count === 1, 'the session\'s own slices and log are untouched');

  run.frame_from = 20;
  run.session_log({ type: 'sessionlog' });
  ok(r1.inputs.at(-1).lab_ns === 50 && !('idle_slices' in r1.inputs.at(-1)), `nothing drawn since the last input: that input's lab time: ${J(r1.inputs.at(-1))}`);

  // ---- refusals
  const other = MODEL === 'E146' ? 'E147' : 'E146', file = 'd/s.json';
  const saved = (o = {}) => J({ ...F.sessionFile(base(), END), ...o });
  const whyModel = (o, f = file) => F.replayModelRefusal(f, saved(o));
  const m = whyModel({ model: other, firmware: F.firmwareDoc(other) });
  ok(m?.includes(`${other} (${MODELS[other].name})`) && m.includes(`${MODEL} (${MODEL_INFO.name})`) && m.endsWith(`(give --model ${other})`), `another model's log is refused with both names: ${m}`);
  ok(/firmware 0\.9 \(OLD\.BIN\): refused/.test(whyModel({ firmware: { bin: 'OLD.BIN', version: '0.9' } }) ?? ''), 'another firmware release\'s log is refused');
  ok(whyModel({}) === null && whyModel({ model: undefined }) === null && whyModel({ model: other }, 'd/s.jsonl') === null && F.replayModelRefusal(file, '{') === null,
    'this model\'s log, one that names none, a session.jsonl and a malformed file are not refused here');
  ok(whyModel({ model: 'E999', firmware: undefined })?.includes('ran on E999: refused'), 'a model this tree does not have is named too');
  const whyFile = (o, a = [], lens = 'native') => F.replayFileRefusal(file, saved(o), parsePlayArgs(['--replay', file, ...a]), lens);
  ok(whyFile({}) === null && whyFile({}, ['--debug-api']) === null, 'the same options replay (idle is the replay\'s own; --debug-api may be added)');
  const hdmi = { args: { ...F.SAVED_ARGS, hdmi: 'on', debug_api: true } };
  ok(/ran with --hdmi on, --debug-api: refused/.test(whyFile(hdmi) ?? '') && whyFile(hdmi, ['--hdmi', 'on', '--debug-api']) === null && /ran with no --hdmi: refused/.test(whyFile({}, ['--hdmi', 'on']) ?? ''),
    `other options are refused by name: ${whyFile(hdmi)}; ${whyFile({}, ['--hdmi', 'on'])}`);
  if (MODEL_INFO.lens_native) ok(/OM_EMU_LENS=stand-in/.test(whyFile({ lens: 'stand-in' }) ?? '') && whyFile({ lens: 'stand-in' }, [], 'stand-in') === null, 'S-LENS in the log and not in the run: refused');
  ok(whyFile({ ...hdmi, format: undefined }) === null, 'a session.json\'s options are its user\'s, as before');
  ok(/first 1000 inputs/.test(whyFile({ inputs_dropped: 1000, format: undefined }) ?? '') && /version 2/.test(whyFile({ version: 2 }) ?? ''), 'a log without its first inputs and an unknown version are refused');
  // --c3d, in both formats: a saved session's as its other options, a session.json's by replayC3dRefusal
  const model = { args: { ...F.SAVED_ARGS, c3d: 'model' } }, on = ['--c3d', 'model'];
  ok(/ran with --c3d model: refused/.test(whyFile(model) ?? '') && /ran with no --c3d: refused/.test(whyFile({}, on) ?? '') && whyFile(model, on) === null && whyFile({ args: { hdmi: 'off' } }) === null && /ran with no --c3d: refused/.test(whyFile({ args: { hdmi: 'off' } }, on) ?? ''),
    'a saved session under another --c3d is refused, one that names none is the default\'s');
  ok(whyFile({ args: undefined }) === null && /ran with no --c3d: refused/.test(whyFile({ args: undefined }, on) ?? ''), 'a saved session with no args at all is the default\'s too (an ordinary session.json without them is not checked, below)');
  const plain = (args) => J({ args, inputs: [] }), logOf = (c3d) => J(player({ c3d }).session_doc()), whyC3d = (text, c3d, f = file) => replayC3dRefusal(f, text, c3d);
  ok(/ran with --c3d model: refused with --c3d stand-in \(give --c3d model\)/.test(whyC3d(logOf('model'), undefined) ?? '') && /ran with --c3d stand-in: refused with --c3d model \(give --c3d stand-in\)/.test(whyC3d(logOf('stand-in'), 'model') ?? ''),
    'the player\'s own session.json under another --c3d is refused, both ways');
  ok(whyC3d(logOf('model'), 'model') === null && whyC3d(logOf('stand-in'), undefined) === null, 'and replays under its own');
  ok(whyC3d(plain({}), undefined) === null && /ran with --c3d stand-in: refused with --c3d model/.test(whyC3d(plain({}), 'model') ?? ''), 'a log whose args name none ran with the stand-in, and is refused with model');
  ok([undefined, 'model'].every((c) => [['{}', file], ['{', file], [plain({ c3d: 'model' }), 'd/s.jsonl']].every(([x, f]) => whyC3d(x, c, f) === null)), 'a document without args, a malformed one and a session.jsonl are not checked');
  const foreign = { args: { ...F.SAVED_ARGS, c3d: 'native' } };
  ok([[], on].every((a) => /ran with --c3d native, another om-emu's .*: refused$/.test(whyFile(foreign, a) ?? '')) && [undefined, 'model'].every((c) => /ran with --c3d native, another om-emu's .*: refused$/.test(whyC3d(plain({ c3d: 'native' }), c) ?? '')),
    `a log marked native is refused in both formats and under both, saying why: ${whyC3d(plain({ c3d: 'native' }), 'model')}`);
  ok(thrown(() => player({ replay: file }, { readReplay: () => plain({ c3d: 'model' }) }).run()) === whyC3d(plain({ c3d: 'model' }), undefined), 'the Player refuses it before a session starts');
  const trimmed = player();
  trimmed.log_count = 21000; trimmed.log = [];
  ok(trimmed.session_doc().inputs_dropped === 21000 && !('inputs_dropped' in player().session_doc()), 'session.json counts the inputs trimmed from memory');
  const text2 = saved({ model: other, firmware: F.firmwareDoc(other) });
  ok(thrown(() => player({ replay: file }, { readReplay: () => text2 }).run()) === F.replayModelRefusal(file, text2), 'the Player refuses it too, before a session starts');

  // ---- cards
  const cards = F.replayCards(file, J({ card: { sectors: 134217728, blank: false }, card2: { sectors: 16777216, blank: true } }));
  ok(cards.card.sectors === 134217728 && cards.card2.blank && /first slot was not blank/.test(cards.note) && F.replayCards(file, '{}').note === null && F.replayCards(file, '{}').card === null,
    `the log's cards and the note: ${J(cards)}`);

  // ---- the route
  const live = player(), api = new PlayApi(live, {});
  const get = (p) => api.handle({ method: 'GET', path: p, headers: {} });
  const answer = async (p) => { const x = await p; return [x.status, JSON.parse(new TextDecoder().decode(x.body))]; };
  const pending = get('/api/session-log');
  live.tick();
  const [st, d] = await answer(pending);
  ok(st === 200 && d.format === F.SESSION_FORMAT && J(d.inputs) === '[]', `GET /api/session-log: ${st} ${J(d).slice(0, 120)}`);
  ok((await answer(get('/api/session-log?timeout=x')))[0] === 400 && (await answer(get('/api/session-log?timeout=0')))[0] === 504, 'a bad timeout is 400, no answer 504');
  live.set_stop();
  const [s409, e409] = await answer(get('/api/session-log'));
  ok(s409 === 409 && /has stopped/.test(e409.error), `a stopped session: ${s409} ${J(e409)}`);

  // ---- the pages
  for (const f of ['play.html', 'index.html']) {
    const h = fs.readFileSync(path.join(EMU, 'web', f), 'utf8');
    ok(['save-session', 'save-screen', 'save-note', 'save-state'].every((id) => h.split(`id="${id}"`).length === 2), `${f} has the buttons and their lines`);
  }
  ok(['settings', 'date and time', 'patch', 'no pictures', 'no paths'].every((w) => U.SAVE_NOTE.includes(w)), `the page says what the file holds: ${U.SAVE_NOTE}`);
  ok(U.saveName('session', 'E143', 'json', new Date(2026, 0, 2, 3, 4, 5)) === 'session-E143-20260102-030405.json', 'the file\'s name');
  const line = U.savedText(doc, 'n.json');
  ok(line.startsWith('Saved n.json: 1 input. To play it back: ') && line.includes('--replay n.json') && /stopped with an error/.test(line) && /card was not blank/.test(line), `the line after a save: ${line}`);
  return t;
}

// ---- the pages in Chrome, and the replay on node -------------------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function startPlay(args) {
  const child = spawn(process.execPath, [path.join(EMU, 'bin/play.mjs'), '--no-browser', ...args], { env: { ...process.env, OM_EMU_NVRAM: '', OM_EMU_CARD: 'off' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const p = { child, log: '', exited: null };
  child.stdout.on('data', (d) => { p.log += d; }); child.stderr.on('data', (d) => { p.log += d; });
  p.exited = new Promise((r) => child.on('close', r));
  p.url = async () => {
    for (let i = 0; i < 1200; i++) { const m = /play: (http:\/\/127\.0\.0\.1:\d+)\/\?t=([\w-]+)/.exec(p.log); if (m) return { base: m[1], token: m[2] }; if (child.exitCode !== null) break; await sleep(100); }
    throw new Error(`play.mjs gave no address: ${p.log.slice(-600)}`);
  };
  return p;
}
// node bin/play.mjs --model E143 --replay file: {inputs (its own log's), last (the frame at the end), log}
async function replay(file, out) {
  const p = startPlay(['--model', 'E143', '--replay', file, '--out', out]);
  try {
    const { base, token } = await p.url(), headers = { 'X-Token': token, 'Content-Type': 'application/json' };
    let s = {};
    for (let after = 0; ;) {
      s = await (await fetch(`${base}/api/status?after=${after}`, { headers })).json();
      if (s.phase === 'error' || (s.phase === 'running' && !s.replaying)) break;
      after = s.seq;
    }
    if (s.phase === 'error') throw new Error(`the replay stopped: ${s.error?.message}`);
    const last = (await fetch(`${base}/api/frame?after=0`, { headers })).headers.get('x-frame-sha');
    await fetch(`${base}/api/quit`, { method: 'POST', headers, body: '{}' });
    await p.exited;
    return { inputs: JSON.parse(fs.readFileSync(path.join(out, 'session.json'), 'utf8')).inputs.filter((e) => e.input.type !== 'internal'), last, log: p.log };
  } finally { p.child.kill('SIGKILL'); }
}

export async function sessionlogBrowser(host) {
  const t = tester(), { ok } = t;
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const chrome = defaultChrome();
  if (!chrome) { t.not_run = NO_CHROME; return t; }
  const { bin } = MODELS.E143;
  const file143 = [process.env.OM_BIN, process.env.OM_FW_DIR && path.join(process.env.OM_FW_DIR, bin), path.join(EMU, '../fw', bin)].find((f) => f && fs.existsSync(f));
  if (host === 'web' && !file143) { t.not_run = `no ${bin} ($OM_BIN, $OM_FW_DIR or fw/)`; return t; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sessionlog-')), dl = path.join(tmp, 'downloads');
  fs.mkdirSync(dl);
  let c = null, server = null, play = null;
  try {
    let url;
    if (host === 'play') {
      play = startPlay(['--model', 'E143', '--nvram', path.join(tmp, 'kept-state.json'), '--out', path.join(tmp, 'live')]);
      const u = await play.url();
      url = `${u.base}/?t=${u.token}`;
    } else {
      const { serveSite } = await import('../bin/site.mjs');
      const s = await serveSite(EMU, '/');
      server = s.server; url = `${s.origin}/web/index.html?model=E143&card=0`;
    }
    c = await startChrome({ chrome, prof: path.join(tmp, 'chrome'), name: 'sessionlog' });
    await c.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
    const p = await openPage(c, url, { waitLoad: true });
    const until = async (expr, what, ms = 600000) => {
      for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { const v = await p.ev(expr); if (v) return v; } catch { /* loading */ } await sleep(200); }
      throw new Error(`${what}: not within ${ms / 1000} s`);
    };
    if (host === 'web') {
      await until(`!!window.__playPage`, 'the page');
      const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
      await p.S('DOM.setFileInputFiles', { nodeId, files: [path.resolve(file143)] });
    }
    // the page's own requests: the host's API, and the newest frame's sha (the one the page drew, in the browser player)
    await p.ev(host === 'web' ? `window.__t = { api: (q, b) => window.__player.api(q, b), sha: async () => window.__playPage.drawn?.sha16 }, true`
      : `window.__t = { h: { 'X-Token': new URLSearchParams(location.search).get('t'), 'Content-Type': 'application/json' },
           api: (q, b) => fetch(q, b === undefined ? { headers: __t.h } : { method: 'POST', headers: __t.h, body: JSON.stringify(b) }),
           sha: async () => (await fetch('/api/frame?after=0', { headers: __t.h })).headers.get('X-Frame-Sha') }, true`);
    const gui = () => p.ev(`document.getElementById('s-gui').textContent`);
    await until(`document.getElementById('phase').textContent === 'running' && document.getElementById('s-gui').textContent.includes('0x0108')`, 'the shooting screen');
    const press = async (code, vk, want) => {
      for (const type of ['rawKeyDown', 'keyUp']) { await p.S('Input.dispatchKeyEvent', { type, code, key: code.slice(3).toLowerCase(), windowsVirtualKeyCode: vk }); await sleep(150); }
      await until(`/${want}/.test(document.getElementById('s-gui').textContent)`, `the key ${code}: the GUI ${want}`);
    };
    const input = async (inp) => {
      const r = await p.ev(`__t.api('/api/input?sync=1&timeout=600', ${J(inp)}).then((r) => r.json())`);
      if (r.result?.error || !r.result) throw new Error(`${J(inp)}: ${J(r).slice(0, 300)}`);
      return r.result.record;
    };
    const key = async (id) => { const a = await input({ type: 'key', id, action: 'down' }); await sleep(150); return [a, await input({ type: 'key', id, action: 'up' })]; };
    await press('KeyM', 77, 'MENU');
    await press('KeyM', 77, '0x0108');
    await key('iso');
    const dial = await input({ type: 'dial', id: 'main', detents: 1 });
    ok(dial.writes.length > 0, `the dial on the ISO screen changes a setting: ${J(dial.writes)}`);
    await key('ok');
    if (host === 'play') {                         // the camera off and on: its second session starts from the kept ISO
      for (const value of [0, 1]) await p.ev(`__t.api('/api/input?sync=1&timeout=600', ${J({ type: 'control', op: 'power', value })}).then((r) => r.status)`);
      await until(`document.getElementById('phase').textContent === 'running' && document.getElementById('s-gui').textContent.includes('0x0108')`, 'the shooting screen after the power-on');
    }
    await input({ type: 'scene', change: { liveview: true } });
    await sleep(500);
    await key('s2');
    await sleep(3000);
    // (the shot leaves the live view's plane off: the live view off and on again. A still scene:
    // a moving one's noise follows the number of frames rendered (play.mjs scene_render), and a replay renders fewer)
    await input({ type: 'scene', change: { liveview: false } });
    await input({ type: 'scene', change: { liveview: true } });
    await sleep(3000);
    // (Chrome first makes an empty file of the final name, and renames the finished download over it)
    const files = () => fs.readdirSync(dl).filter((f) => !f.endsWith('.crdownload') && fs.statSync(path.join(dl, f), { throwIfNoEntry: false })?.size > 0);
    const save = async (id, ext) => {
      const had = new Set(files());
      await until(`!document.getElementById('${id}').disabled`, id);
      await p.ev(`document.getElementById('${id}').click(), true`);
      for (let i = 0; i < 3000; i++) { const f = files().find((x) => !had.has(x) && x.endsWith(ext)); if (f) return path.join(dl, f); await sleep(100); }
      throw new Error(`${id}: no file: ${await p.ev(`document.getElementById('save-state').textContent`)}`);
    };
    const file = await save('save-session', '.json'), text = fs.readFileSync(file, 'utf8'), doc = JSON.parse(text);
    const shown = await p.ev(`__t.sha()`), last = doc.inputs.at(-1), real = doc.inputs.filter((e) => e.input.type !== 'internal');
    ok(/^session-E143-\d{8}-\d{6}\.json$/.test(path.basename(file)) && doc.model === 'E143' && last.input.what === 'saved' && doc.nvram?.sessions.length === (host === 'play' ? 2 : 1) && doc.card?.blank === true,
      `the saved file: ${path.basename(file)}, ${J([doc.model, last, doc.nvram?.sessions, doc.card])}`);
    const off = real.find((e) => e.input.change?.liveview === false);
    ok(last.frame !== off.frame, `the live view is on it: ${J([off.frame, real.at(-1).frame, last.frame])}`);
    ok(shown === last.frame, `the page shows the frame of the save: ${shown}, the file's ${last.frame}`);
    ok(['iso', 'ok', 's2', 'menu'].every((id) => real.some((e) => e.input.id === id)) && real.some((e) => e.input.type === 'scene'), `the inputs are in it: ${J(real.map((e) => e.input.id ?? e.input.type))}`);
    const said = await p.ev(`[document.getElementById('save-state').textContent, document.getElementById('save-note').textContent]`);
    ok(said[0].includes(`--replay ${path.basename(file)}`) && said[1].includes('settings'), `the page's lines: ${J(said)}`);
    // nothing of this machine: its directories, host and account names, any longer environment value
    const mine = [os.homedir(), os.hostname(), EMU, tmp, os.userInfo().username, ...Object.values(process.env)].filter((v) => v.length >= 8 || (v.length >= 5 && v === os.userInfo().username));
    const found = mine.filter((v) => text.includes(v));
    ok(found.length === 0 && !text.includes('"client"'), `the file has ${found.length} of ${mine.length} path, name and environment values of this machine`);
    // the screen as a PNG of the canvas's size
    const png = fs.readFileSync(await save('save-screen', '.png')), size = await p.ev(`[document.getElementById('cv').width, document.getElementById('cv').height]`);
    ok(png.toString('latin1', 1, 4) === 'PNG' && J([png.readUInt32BE(16), png.readUInt32BE(20)]) === J(size), `the screen's PNG: ${J(size)}`);
    // the session runs on
    await key('info');
    await sleep(1100);                             // (a file's name has whole seconds, and Chrome writes here over one of the same name)
    const again = JSON.parse(fs.readFileSync(await save('save-session', '.json'), 'utf8')), n = doc.inputs.length - 1;
    ok(J(again.inputs.slice(0, n)) === J(doc.inputs.slice(0, n)) && again.inputs.filter((e) => e.input.id === 'info').length === 2 && /0x0108/.test(await gui()), `the session runs on, and a second save holds more: ${again.inputs.length} entries`);
    c.cleanup();
    if (play) { play.child.kill('SIGTERM'); await play.exited; }

    const r = await replay(file, path.join(tmp, 'replay'));
    const inputs = r.inputs.map((e) => [e.input.id ?? e.input.type, e.lab_ns]), want = real.map((e) => [e.input.id ?? e.input.type, e.lab_ns]);
    // docs/hle-gaps/4.9.md, 4.9.6, Open (1): in a rare session a replayed input starts some us late, the same way at
    // each replay of its file. Never early, never more than LATE_NS, and the frame below stays exact.
    const late = inputs.map(([, ns], i) => ns - want[i]?.[1]);
    ok(inputs.length === want.length && inputs.every(([id], i) => id === want[i][0]) && late.every((d) => d >= 0 && d <= LATE_NS),
      `--replay runs every input at its lab time (${real.length}): ${J([inputs, want])}`);
    if (late.some((d) => d > 0)) t.notes.push(`${host}: replayed late, in ns by input (4.9.6): ${J(late)}`);
    ok(r.last === last.frame, `--replay ends with the page's frame at the save: ${r.last}, the page's ${last.frame} (the last input's ${real.at(-1).frame})`);
    t.notes.push(`${host}: ${real.length} inputs, ${text.length} bytes, the last input's frame ${real.at(-1).frame}, the save's ${last.frame}, the replay's ${r.last}`);
    const no = startPlay(['--model', 'E146', '--replay', file, '--out', path.join(tmp, 'no')]), rc = await no.exited;
    ok(rc === 1 && no.log.includes('E143 (OM-1)') && no.log.includes('E146 (OM-1 II)'), `on E146 it is refused with both names: exit ${rc}, ${no.log.trim()}`);
    // controls: play's file without the kept state (its second session does not start at the ISO set), web's without the
    // dial's input
    const bare = path.join(tmp, 'control.json');
    fs.writeFileSync(bare, J(host === 'play' ? { ...doc, nvram: undefined } : { ...doc, inputs: doc.inputs.filter((e) => e.input.type !== 'dial') }));
    const k = await replay(bare, path.join(tmp, 'control'));
    ok(k.last !== last.frame, `control: ${host === 'play' ? 'without the kept state' : 'without the dial\'s input'} the replay ends on another frame: ${k.last}`);
  } catch (e) { ok(false, `${host}: ${e.stack?.slice(0, 900) ?? e}`); } finally {
    c?.cleanup(); server?.close(); server?.closeAllConnections?.();
    if (play) play.child.kill('SIGKILL');
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), b = argv.indexOf('--browser');
  const runs = [];
  if (b < 0 || argv.includes('--units')) runs.push(['units', sessionlogUnits]);
  if (b >= 0) runs.push([argv[b + 1], () => sessionlogBrowser(argv[b + 1])]);
  else if (!argv.includes('--units')) for (const h of ['play', 'web']) runs.push([h, () => sessionlogBrowser(h)]);
  if (runs.some(([n]) => !['units', 'play', 'web'].includes(n))) { console.error('test_sessionlog.mjs [--units] [--browser play|web]'); process.exit(2); }
  let n = 0;
  for (const [name, f] of runs) {
    const r = await f();
    console.log(`the session as a file, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.notes.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.not_run) notRun(`the session as a file, ${name} in Chrome`, r.not_run);
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
