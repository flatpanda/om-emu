// The MCP server's camera (bin/mcp.mjs): one openSession() (host/session.mjs) in a worker thread, so the server can
// start another model (src/fw/model.mjs fixes the model at its first import, once per isolate) and answers the protocol
// while a step runs. Every message in is {id, cmd, args}, every message out {id, ok, result | error}.
// The camera is driven through the session's tokens only. What is read beside them: the Player's status document and
// panel list, and the texts the firmware draws, by an observer at DrawText (src/lab/text.mjs), which changes nothing.
// Node-only (host/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parentPort } from 'node:worker_threads';
import { openSession, parseToken } from './session.mjs';
import { provision } from './firmware.mjs';
import { nvramDefault } from './nvram.mjs';
import { MODEL, MODEL_INFO, isUnmapped } from '../src/fw/model.mjs';
import { CONTROLS } from '../src/lab/play.mjs';
import { BODY_ALIASES, BODY_CONTROLS } from '../src/lab/playui.mjs';
import { DRAW_TEXT } from '../src/lab/text.mjs';

const TEXTS_MAX = 80, PANELS_MAX = 12, BOOT_WAIT_MS = 1500;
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

function status() {
  if (!sess) return { running: false };
  const pl = sess.player, st = pl?.status_doc ?? {}, lab = pl?.session?.lab ?? null, sum = sess.summary();
  return {
    running: true, model: MODEL, name: MODEL_INFO.name, phase: pl?.phase ?? null, stopped: sess.stopped(), gui: lab ? st.gui_name ?? null : null,
    device: st.device ?? null, lab_ns: lab?.lab_time() ?? null, frame: pl?.frame?.[3] ?? null,
    panels: lab ? lab.panels.slice(-PANELS_MAX).map(([, p]) => p) : [], drawn_text: lab ? [...texts.keys()] : [],
    nvram: st.nvram ?? null, patch: sum.patch, errors: sum.errors,
  };
}

function screenshot(file) {
  tmp ??= fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-mcp-'));
  const target = file ? path.resolve(file) : path.join(tmp, 'frame.png');
  const rec = need().step(`shot:${target}`);
  if (!rec.ok) throw new Error(rec.error);
  return { ...(file ? { file: target } : {}), size: rec.size, device: rec.device, source: rec.source, gui: rec.gui, png: fs.readFileSync(target).toString('base64') };
}

async function start(a) {
  // no download here, as bin/session.mjs
  if (await provision('mcp.mjs', { make: false })) throw new Error(`${MODEL}'s firmware is not here: node emu/bin/fetch-fw.mjs --model ${MODEL}`);
  const notes = [];
  sess = await openSession({ model: MODEL, goOn: true, say: (line) => notes.push(line),
    nvram: a.nvram === 'default' ? nvramDefault(MODEL) : a.nvram ?? 'off',
    ...(a.patch ? { patch: a.patch } : {}), ...(a.main ? { main: a.main } : {}), ...(a.card ? { card: a.card } : {}),
    ...(a.card_put ? { cardPut: a.card_put } : {}), ...(a.device ? { device: a.device } : {}), ...(a.lang ? { lang: a.lang } : {}),
    ...(a.loaded ? { loaded: a.loaded } : {}), ...(a.strict ? { strict: a.strict } : {}), ...(a.sec_ready ? { secReady: true } : {}),
    ...(a.settle_ms !== undefined ? { settle: a.settle_ms } : {}), ...(a.out ? { out: a.out } : {}) });
  watchText();
  let ok = sess.first.ok;
  const wait = a.wait_ms ?? BOOT_WAIT_MS;
  if (ok && wait > 0) ok = sess.step(`wait:${wait}`).ok;
  return { ok, status: status(), notes, ...(ok && a.screenshot ? { screenshot: screenshot() } : {}) };
}

// the tokens in order until one fails; what stops them (a refused token, a failed expect, a lab error) is in the result,
// and the next call goes on from there (openSession's goOn)
function step(a) {
  need();
  for (const t of a.tokens) parseToken(t);       // the grammar first: a mistyped token runs nothing
  const steps = [];
  let error = null, i = 0;
  while (error === null && i < a.tokens.length) {
    const t = a.tokens[i++];
    try {
      const rec = sess.step(t);
      steps.push(rec);
      watchText();
      if (!rec.ok) error = `step ${rec.step} (${rec.token}): ${rec.error}`;
    } catch (e) { error = `${t}: ${e.message}`; }      // a usage error, such as a control the model does not have
  }
  if (error && sess.stopped()) error += '; the camera has stopped: a restart token starts it again, or om_start another';
  return { ok: error === null, ...(error ? { error, not_run: a.tokens.slice(i) } : {}), steps, status: status(), ...(a.screenshot && !error ? { screenshot: screenshot() } : {}) };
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

function stop() {
  const sum = sess?.close() ?? null;
  sess = null;
  if (tmp) { fs.rmSync(tmp, { recursive: true, force: true }); tmp = null; }
  return { stopped: true, ...(sum ? { ok: sum.ok, errors: sum.errors, steps: sum.steps, nvram: sum.nvram, card: sum.card_file } : {}) };
}

const COMMANDS = { start, step, keys, stop, status: () => ({ ...status(), ...(sess ? { stand_ins: sess.summary().stand_ins } : {}) }), screenshot: (a) => screenshot(a.file) };
parentPort.on('message', async ({ id, cmd, args }) => {
  try {
    parentPort.postMessage({ id, ok: true, result: await COMMANDS[cmd](args) });
  } catch (e) { parentPort.postMessage({ id, ok: false, error: e?.message ?? String(e) }); }
});
parentPort.postMessage({ ready: true });
