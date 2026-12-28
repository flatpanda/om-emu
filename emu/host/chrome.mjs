// Headless Chrome driven over the DevTools protocol with node's built-in WebSocket (no npm packages): the harness
// bin/webgate.mjs and bin/sitegate.mjs share. startChrome spawns Chrome in its own process group on a fresh profile,
// kills it on every way the gate ends, and connects to its browser target; openPage opens a page target with its
// Workers auto-attached. Node-only (host/).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

// For the gates that compare the canvas with the frame the Worker sent: the page gives a drawn frame's RGBA back
// (web/page.mjs ackFrame), so its digest is taken just before. Evaluated once in a page whose window.__player is there
// and has no session yet; the digest is then `window.__player.frame.rgba_sha`.
export const KEEP_SENT = `(() => { const p = window.__player, ack = p.ackFrame; p.ackFrame = function (seq) { const f = this.frame; if (f && f.seq === seq && f.rgba) f.rgba_sha = this.constructor.sha16(f.rgba); return ack.call(this, seq); }; return true; })()`;

// the usual places of Chrome and Chromium on Linux and macOS; OM_CHROME=PATH names another (a path that does not exist:
// no Chrome, as on a machine without one)
export const CHROME_PATHS = ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium'];
export const defaultChrome = (env = process.env) => (env.OM_CHROME ? [env.OM_CHROME] : CHROME_PATHS).find((p) => fs.existsSync(p)) ?? null;
export const NO_CHROME = 'no Chrome or Chromium (OM_CHROME, or the places host/chrome.mjs CHROME_PATHS lists)';

const NO_SESSION = -32001;                       // the protocol's error for a command to a session that has ended
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chrome (the executable chrome) headless on the profile directory prof, connected. onCleanup runs once, after Chrome's
// process group is killed: at process exit and on SIGINT, SIGTERM and SIGHUP (then exit 130, 143, 129). Chrome not
// writing its DevToolsActivePort within 20 s: `<name>: Chrome did not start: <its stderr>`, exit 2.
// A page's downloads go to the profile's own downloads directory, never to the user's (a headless Chrome without a
// download behaviour of its own saves to ~/Downloads); a harness that wants them elsewhere sends its own
// Browser.setDownloadBehavior after this.
// Returns {chrome (the child process), send(method, params, sessionId) (the result, or a rejection with the protocol
// error), listeners (a Set of functions each event message is handed to), ws, cleanup, downloadDir, downloads (each
// download so far: {name, state (inProgress, completed, canceled), file (where Chrome wrote it, once completed)})}.
export async function startChrome({ chrome: exe, prof, name, onCleanup = () => {} }) {
  const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--window-size=1400,1300', 'about:blank'],
  { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', (d) => { chromeErr = (chromeErr + d).slice(-20000); });
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    try { process.kill(-chrome.pid, 'SIGKILL'); } catch { /* gone */ }
    onCleanup();
  };
  // Chrome runs in its own process group (detached), which a signal to the gate does not reach: every way the gate
  // ends kills it. Node exits on SIGTERM and SIGHUP without 'exit' unless they are handled.
  process.on('exit', cleanup);
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { cleanup(); process.exit(code); });
  let wsUrl = null;
  for (let i = 0; i < 400 && !wsUrl; i++) {
    try { const [p, w] = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n'); if (w) wsUrl = `ws://127.0.0.1:${p}${w}`; } catch { /* not yet */ }
    if (!wsUrl) await sleep(50);
  }
  if (!wsUrl) { console.error(`${name}: Chrome did not start: ${chromeErr.slice(0, 2000)}`); process.exit(2); }
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let msgId = 0;
  const pending = new Map(), listeners = new Set();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(Object.assign(new Error(JSON.stringify(msg.error)), { code: msg.error.code })) : res(msg.result); }
    else for (const l of listeners) l(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++msgId; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const downloadDir = path.join(prof, 'downloads'), downloads = [], byGuid = new Map();
  fs.mkdirSync(downloadDir, { recursive: true });
  listeners.add((m) => {
    if (m.method === 'Browser.downloadWillBegin') { const d = { name: m.params.suggestedFilename, state: 'inProgress', file: null }; byGuid.set(m.params.guid, d); downloads.push(d); }
    if (m.method === 'Browser.downloadProgress') { const d = byGuid.get(m.params.guid); if (d) { d.state = m.params.state; d.file = m.params.filePath ?? d.file; } }
  });
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true });
  return { chrome, send, listeners, ws, cleanup, downloadDir, downloads };
}
// what is wrong with a run's downloads (startChrome's list) for a harness that keeps them in dir: each that did not end
// in a file there, as text; [] when all did
export function downloadsOutside(downloads, dir) {
  const root = fs.realpathSync(dir) + path.sep;
  return downloads.filter((d) => !(d.state === 'completed' && d.file && fs.existsSync(d.file) && fs.realpathSync(d.file).startsWith(root))).map((d) => `${d.name}: ${d.state}, ${d.file}`);
}

const thrownText = (d) => `${d.exception?.description ?? `${d.text} ${JSON.stringify(d.exception?.value ?? null)}`} (${d.url ?? 'no file'}:${d.lineNumber + 1})`.slice(0, 800);

// A page target on url with its Workers auto-attached (each paused at start until its Network, Runtime and auto-attach
// are enabled); the Network, Runtime and Page domains enabled on the page. onEvent(m, fromPage) gets every event
// message of the page's sessions (fromPage: the page's own, not a Worker's). waitLoad: return after the page's load
// event. Returns {S(method, params) (a command to the page's session), ev(expr, timeout) (the value of a
// Runtime.evaluate, awaiting a promise; an exception throws), screenshot(file) (a PNG), detach() (onEvent no longer
// called), close() (the target closed), sessionId, targetId, thrown (what the page and its Workers have thrown so far
// that nothing caught, a rejected promise too, as text: a harness fails on each)}.
export async function openPage({ send, listeners }, url, { onEvent = () => {}, waitLoad = false } = {}) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  const sessions = new Set([sessionId]), thrown = [], ids = [];       // ids: thrown's, by session
  const onMsg = async (m) => {
    if (m.method === 'Target.attachedToTarget' && sessions.has(m.sessionId)) {
      const w = m.params.sessionId;
      sessions.add(w);
      try {
        await send('Network.enable', {}, w);
        await send('Runtime.enable', {}, w);
        await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, w);
      } catch (e) {
        if (e.code !== NO_SESSION) throw e;       // the page went elsewhere and its Worker with it, before these arrived
      } finally { await send('Runtime.runIfWaitingForDebugger', {}, w).catch(() => {}); }
    }
    if (!sessions.has(m.sessionId)) return;
    if (m.method === 'Runtime.exceptionThrown') { thrown.push(thrownText(m.params.exceptionDetails)); ids.push(`${m.sessionId} ${m.params.exceptionDetails.exceptionId}`); }
    if (m.method === 'Runtime.exceptionRevoked') {       // a rejection that was handled after all
      const i = ids.indexOf(`${m.sessionId} ${m.params.exceptionId}`);
      if (i >= 0) { ids.splice(i, 1); thrown.splice(i, 1); }
    }
    onEvent(m, m.sessionId === sessionId);
  };
  listeners.add(onMsg);
  await S('Network.enable');
  await S('Runtime.enable');
  await S('Page.enable');
  await S('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
  const loaded = waitLoad ? new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) { listeners.delete(l); res(); } }; listeners.add(l); }) : null;
  await S('Page.navigate', { url });
  if (loaded) await loaded;
  const ev = async (expr, timeout = 600000) => {
    const x = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout });
    if (x.exceptionDetails) throw new Error(`evaluate ${expr.slice(0, 80)}: ${JSON.stringify(x.exceptionDetails).slice(0, 1500)}`);
    return x.result.value;
  };
  const screenshot = async (file) => { const { data } = await S('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(data, 'base64')); };
  const detach = () => { listeners.delete(onMsg); };
  const close = () => send('Target.closeTarget', { targetId });
  return { S, ev, screenshot, detach, close, sessionId, targetId, thrown };
}
