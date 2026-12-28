// The MCP server's camera (bin/mcp.mjs): one openSession() (host/session.mjs) in a worker thread, so the server can
// start another model (src/fw/model.mjs fixes the model at its first import, once per isolate) and answers the protocol
// while a step runs. Every message in is {id, cmd, args}, every message out {id, ok, result | error}.
// The camera is driven through the session's tokens only. What is read beside them: the Player's status document and
// panel list, and the texts the firmware draws, by an observer at DrawText (src/lab/text.mjs), which changes nothing.
// At a breakpoint the calls after it are served inside the held step (atStop below). Node-only (host/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { openSession, parseToken } from './session.mjs';
import { provision } from './firmware.mjs';
import { PortQueue } from './portqueue.mjs';
import { settingNames } from './setnames.mjs';
import { pngRgba } from './server.mjs';
import { jpegRgba } from '../web/cardfiles.mjs';
import { MODEL, MODEL_INFO, isUnmapped, placeOf } from '../src/fw/model.mjs';
import { CONTROLS } from '../src/lab/play.mjs';
import { BODY_ALIASES, BODY_CONTROLS } from '../src/lab/playui.mjs';
import { DRAW_TEXT } from '../src/lab/text.mjs';
import { notationOf } from '../src/debug/live.mjs';
import { addr } from '../src/debug/protocol.mjs';
import { hex8 } from '../src/util/hex.mjs';

const TEXTS_MAX = 80, PANELS_MAX = 12, BOOT_WAIT_MS = 1500, SETTINGS_MAX = 40, CARD_PICTURE_MAX = 1600;
let sess = null, tmp = null;
let watched = null, textGui = null, texts = new Map();      // the lab observed, and the texts drawn since the GUI state last changed

const guiName = () => sess?.player?.status_doc?.gui_name ?? null;
const need = () => { if (!sess) throw new Error('no camera is running: call om_start first'); return sess; };

// a restart token makes a new lab, so this runs after every step
function watchText() {
  const lab = sess?.player?.session?.lab ?? null;
  if (!lab || lab === watched) return;
  watched = lab;
  texts = new Map();
  if (isUnmapped(DRAW_TEXT)) return;
  lab.observe(DRAW_TEXT, (l, r) => {
    let text;
    try { text = r.d1 >>> 0 ? l.read_utf16(r.d1 >>> 0, 128).trim() : ''; } catch { return; }      // a pointer the lab cannot read
    if (!text) return;
    if (guiName() !== textGui) { textGui = guiName(); texts = new Map(); }
    texts.delete(text);                          // the last drawn last
    texts.set(text, true);
    if (texts.size > TEXTS_MAX) texts.delete(texts.keys().next().value);
  }, 'obs-mcp-text');
}

// the debug stop the firmware is held at, its pc as it is now (om_debug step moves it)
function paused() {
  const { stop } = debugOp('state');
  return { kind: stop.stop, pc: hex8(notationOf(Number(stop.regs.pc))), step: held.step, token: held.token, ...(held.stopped.watch ? { watch: held.stopped.watch } : {}), ...(stop.hook ? { hook: stop.hook } : {}) };
}
function status() {
  if (!sess) return { running: false };
  const pl = sess.player, st = pl?.status_doc ?? {}, lab = pl?.session?.lab ?? null, sum = sess.summary();
  return {
    running: true, model: MODEL, name: MODEL_INFO.name, phase: pl?.phase ?? null, stopped: sess.stopped(), gui: lab ? st.gui_name ?? null : null,
    device: st.device ?? null, lab_ns: lab?.lab_time() ?? null, frame: pl?.frame?.[3] ?? null,
    panels: lab ? lab.panels.slice(-PANELS_MAX).map(([, p]) => p) : [], drawn_text: lab ? [...texts.keys()] : [],
    ...(held ? { paused: paused() } : {}), nvram: st.nvram ?? null, ...(sum.card_notes ? { card_notes: sum.card_notes } : {}), patch: sum.patch, errors: sum.errors,
  };
}

// the display's picture, the HDMI output's (output 'hdmi') or a JPEG's on the card (card, its DOS path), by the
// session's own tokens; file: kept there too
function screenshot({ file, output = 'display', card } = {}) {
  need();
  if (card !== undefined && output !== 'display') throw new Error('om_screenshot takes output "hdmi" or card, one of them');
  tmp ??= fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-mcp-'));
  const target = file ? path.resolve(file) : path.join(tmp, 'frame.png'), kept = file ? { file: target } : {};
  if (card !== undefined) {
    if (card.includes('=')) throw new Error(`card ${card}: a path on the card has no =`);
    const jpg = path.join(tmp, 'card.jpg'), rec = token(`card-get:${card}=${jpg}`), im = jpegRgba(new Uint8Array(fs.readFileSync(jpg)), CARD_PICTURE_MAX);
    if (im.error) throw new Error(`${rec.path}: ${im.error}`);
    const png = pngRgba(im.w, im.h, im.rgba);
    if (file) { try { fs.writeFileSync(target, png); } catch (e) { throw new Error(`${target}: cannot write it (${e.code ?? e.message})`); } }
    return { ...kept, card: rec.path, bytes: rec.size, picture: [im.width, im.height], size: [im.w, im.h], source: `the JPEG on the card, decoded by refs/jpeg.mjs${rec.source ? `. ${rec.source}` : ''}`, png: Buffer.from(png).toString('base64') };
  }
  const rec = token(`shot:${output === 'hdmi' ? 'hdmi:' : ''}${target}`);
  // stale: an older frame, the display's composite was refused (openSession's frameErrors)
  return { ...(rec.stale ? { stale: rec.stale } : {}), ...kept, size: rec.size, device: rec.device, source: rec.source, gui: rec.gui, png: fs.readFileSync(target).toString('base64') };
}

// the picture with a start's or a step's answer: one that cannot be had is said beside what ran, not in its place
function shot() {
  try { return { screenshot: screenshot() }; } catch (e) { return { screenshot_error: e.message }; }
}

// om_start's arguments that are not openSession's options as they are, and the option's key of the others
const OWN_ARGS = new Set(['model', 'nvram', 'settle_ms', 'wait_ms', 'screenshot']);
const optionKey = (k) => k.replace(/_(.)/g, (_, c) => c.toUpperCase());

async function start(a) {
  // no download here, as bin/session.mjs
  if (await provision('mcp.mjs', { make: false })) throw new Error(`${MODEL}'s firmware is not here: node emu/bin/fetch-fw.mjs --model ${MODEL}`);
  const notes = [];
  // every other argument is openSession's option of the name (card_put: cardPut)
  const options = Object.fromEntries(Object.entries(a).filter(([k, v]) => !OWN_ARGS.has(k)).map(([k, v]) => [optionKey(k), v]));
  sess = await openSession({ model: MODEL, goOn: true, atStop, say: (line) => notes.push(line),
    ...(a.nvram === 'default' ? { nvramDefault: true } : { nvram: a.nvram ?? 'off' }), ...(a.settle_ms !== undefined ? { settle: a.settle_ms } : {}), ...options });
  watchText();
  let ok = sess.first.ok;
  const wait = a.wait_ms ?? BOOT_WAIT_MS;
  if (ok && wait > 0) ok = sess.step(`wait:${wait}`).ok;
  return { ok, status: status(), notes, ...(ok && a.screenshot ? shot() : {}) };
}

// om_step. The batch: the call whose tokens run now, answered when they are done, when one fails (openSession's goOn: the
// next call goes on from there) or when the firmware meets a breakpoint. The live debug route then holds the firmware
// inside the tick of that token (src/debug/live.mjs stopped(); openSession's atStop), so this thread stays in here:
// atStop answers the call, takes the next ones off the port as they come (PortQueue, which blocks) and serves them at
// the stop, until one's tokens reach resume. The tokens after that resume run where the held one was started.
let batch = null, held = null, closing = null;
const reply = (id, f) => {
  let m;
  try { m = { id, ok: true, result: f() }; } catch (e) { m = { id, ok: false, error: e?.message ?? String(e) }; }
  parentPort.postMessage(m);
};
function begin(id, a) {
  need();
  for (const t of a.tokens) parseToken(t);       // the grammar first: a mistyped token runs nothing
  batch = { id, a, i: 0, steps: [], error: null };
}
function record(rec) {
  batch.steps.push(rec);
  watchText();
  if (!rec.ok) batch.error = `step ${rec.step} (${rec.token}): ${rec.error}`;
}
// the batch's tokens; true at a resume with the firmware held
function runBatch() {
  while (batch && batch.error === null && batch.i < batch.a.tokens.length) {
    const t = batch.a.tokens[batch.i++];
    if (t === 'resume' && held) return true;
    try {
      const rec = sess.step(t);                  // a stop in here answers this batch; the record is then the later resume's
      if (closing !== null) return false;
      record(rec);
    } catch (e) {
      if (!batch) throw e;
      batch.error = `${t}: ${e.message}`;         // a usage error, such as a control the model does not have
    }
  }
  return false;
}
function finish() {
  const { id, a, i, steps } = batch;
  let { error } = batch;
  batch = null;
  if (error && sess.stopped()) error += '; the camera has stopped: a restart token starts it again, or om_start another';
  const left = a.tokens.slice(i);
  reply(id, () => ({ ok: error === null, ...(error ? { error } : {}), ...(left.length ? { not_run: left } : {}), steps, status: status(), ...(a.screenshot && !error ? shot() : {}) }));
}
function atStop(rec) {
  if (batch === null) return 'resume';           // lab time of another call (om_setting's write): no tokens would let it go
  held = rec;
  try {
    record(rec);
    finish();
    for (;;) {
      const m = queue.get(3600);
      if (m === null) continue;
      if (m.cmd === 'stop') { closing = m.id; return null; }
      if (m.cmd !== 'step') { reply(m.id, () => COMMANDS[m.cmd](m.args)); continue; }
      try { begin(m.id, m.args); } catch (e) { reply(m.id, () => { throw e; }); continue; }
      if (runBatch()) return 'resume';
      finish();
    }
  } finally { held = null; }
}

// the wired controls by the ids the tokens take, with the body's own names and aliases for them (E118's fn2 is exp)
function keys() {
  const names = BODY_CONTROLS[MODEL] ?? {}, aliases = Object.entries(BODY_ALIASES[MODEL] ?? {});
  const of = (...kinds) => CONTROLS.filter((c) => kinds.includes(c.kind) && c.status === 'wired').map((c) => {
    const also = aliases.filter(([, id]) => id === c.id).map(([x]) => x);
    return { id: c.id, name: names[c.id]?.name ?? c.name, ...(also.length ? { also } : {}) };
  });
  need();                                        // the start wires the rows for the body
  return { model: MODEL, keys: of('key', 'shutter', 'inject'), dials: of('dial'), switches: of('switch', 'modedial', 'posswitch', 'display', 'power') };
}

// one debug op of the live route (src/debug/live.mjs, src/debug/protocol.mjs): its answer, or its error thrown
function debugOp(op, fields = {}) {
  const r = need().input({ type: 'debug', op, ...fields }).debug;
  if (!r) throw new Error(`${op}: no answer (${sess.player?.phase ?? 'no session'})`);
  if (!r.ok) throw new Error(`${op}: ${r.error?.type}: ${r.error?.message}`);
  const { id, ok, ...rest } = r;
  return rest;
}
// one token whose failure is the tool's
function token(t) {
  const rec = need().step(t);
  if (!rec.ok) throw new Error(rec.error);
  return rec;
}

// a setting by its id or the firmware's name, written with value, or read in a custom mode's bank; or the settings whose name holds query
function setting(a) {
  need();
  if ((a.setting === undefined) === (a.query === undefined)) throw new Error('om_setting takes setting or query, one of them');
  if (a.query !== undefined) {
    if (a.value !== undefined) throw new Error('value goes with setting, not with query');
    if (a.bank !== undefined || a.row !== undefined) throw new Error('bank and row go with setting, not with query');
    const q = a.query.toUpperCase(), ids = [];
    settingNames(MODEL).names.forEach((n, id) => { if (n?.toUpperCase().includes(q)) ids.push(id); });
    return { model: MODEL, found: ids.length, settings: ids.slice(0, SETTINGS_MAX).map((id) => debugOp('setting', { setting: id }).setting) };
  }
  if (a.bank !== undefined || a.row !== undefined) {
    if (a.value !== undefined) throw new Error('om_setting writes the camera\'s own setting, not a bank: value goes without bank and row');
    return debugOp('setting', { setting: a.setting, bank: a.bank, row: a.row }).setting;
  }
  const before = debugOp('setting', { setting: a.setting }).setting;
  if (a.value === undefined) return before;
  if (!held && debugOp('breakpoints').pcs.length) throw new Error(`om_setting: a breakpoint is armed, and only om_step can be held at one: write it with om_step's token SET:${before.id}=${a.value}, or give break:off first`);
  token(`SET:${before.id}=${a.value}`);
  const { value, hex } = debugOp('setting', { setting: before.id }).setting;
  return { id: before.id, name: before.name, before: before.value, value, hex };
}
// memory by the CPU's view: length bytes read, or the bytes hex written and read back
function mem(a) {
  if (a.hex !== undefined && a.length !== undefined) throw new Error('om_mem takes length (a read) or hex (a write), one of them');
  const at = hex8(addr(a.address, 'address'));
  if (a.hex !== undefined) token(`write:${at}=${a.hex.replace(/\s+/g, '')}`);
  return { address: at, ...(a.hex !== undefined ? { written: true } : {}), hex: token(`read:${at}:${a.hex !== undefined ? a.hex.replace(/\s+/g, '').length / 2 : a.length ?? 64}`).hex };
}
// E143 addresses the lab uses, in the running model's build (src/fw/model.mjs placeOf)
function port(a) {
  return { model: MODEL, addresses: a.addresses.map((x) => {
    const e143 = addr(x, 'an address'), { to, why } = placeOf(e143);
    return { e143: hex8(e143), address: to === null ? null : hex8(to), ...(why ? { why } : {}) };
  }) };
}

// the live route's and the protocol's ops, but those the session's own tokens do (they keep what is armed over a restart)
const BY_TOKEN = { break: 'break:PC', breakpoints: 'break:', watch: 'break:mem: or trace:mem:', watchpoints: 'break:mem:', probe: 'trace:PC', hits: 'trace:PC', watchLog: 'trace:mem:', detach: 'break:off and trace:off',
  cont: 'resume', resume: 'resume', halt: 'break:PC', call: 'call:FN', read: 'read:ADDR:LEN', write: 'write:ADDR=HEX', setting: 'setting:ID', settext: 'settings-save:FILE or settings-load:FILE' };
function debug(a) {
  if (Object.hasOwn(BY_TOKEN, a.op)) throw new Error(`${a.op}: use om_step's token ${BY_TOKEN[a.op]}`);
  const r = debugOp(a.op, a.args);
  return { ...(r.regs?.pc ? { pc: hex8(notationOf(Number(r.regs.pc))) } : {}), ...r };      // pc in the disassembly's notation, regs as run
}

function stop() {
  const sum = sess?.close() ?? null;
  sess = null;
  if (tmp) { fs.rmSync(tmp, { recursive: true, force: true }); tmp = null; }
  return { stopped: true, ...(sum ? { ok: sum.ok, errors: sum.errors, steps: sum.steps, nvram: sum.nvram, card: sum.card_file, ...(sum.card_notes ? { card_notes: sum.card_notes } : {}) } : {}) };
}

const COMMANDS = { start, keys, setting, mem, port, debug, stop, status: () => ({ ...status(), ...(sess ? { stand_ins: sess.summary().stand_ins } : {}) }), screenshot };
const queue = new PortQueue(parentPort, workerData.flags, (m) => m);
parentPort.on('message', async ({ id, cmd, args }) => {
  try {
    if (cmd !== 'step') { parentPort.postMessage({ id, ok: true, result: await COMMANDS[cmd](args) }); return; }
    begin(id, args);
    runBatch();
    if (closing === null) finish();
    else { const c = closing; closing = null; reply(c, stop); }
  } catch (e) { parentPort.postMessage({ id: batch?.id ?? id, ok: false, error: e?.message ?? String(e) }); batch = null; }
});
parentPort.postMessage({ ready: true });
