#!/usr/bin/env node
// The published site's gate: bin/site.mjs builds the tree .github/workflows/pages.yml publishes, a plain static server
// serves it under a sub-path (/om-emu/, as https://<user>.github.io/om-emu/; GitHub Pages' content types, no custom
// headers: no COOP/COEP, nothing but files), and headless Chrome (driven over the DevTools protocol by host/chrome.mjs,
// as bin/webgate.mjs drives it) checks:
// - the landing page (emu/index.html) at the prefix, its player link resolving under the prefix;
// - the player opened by that link: the firmware help names the model's .BIN and the download command; the .BIN chosen
//   through the file input; the session running on the shooting screen (GUI 0x0108) with a frame drawn;
// - a second player page (idle off) started by dropping the .BIN on the page (Input.dispatchDragEvent), with a lens of the
//   Lens start option on the mount (the first page has none asked for);
// - every request of the pages and their Workers is a body-less GET under the prefix, the server answered each with 200
//   (a 301 for the prefix without its slash), and no page or Worker threw.
// On the lab model only (src/fw/model.mjs LAB_MODEL). Screenshots go to emu/out/web/site/.
//   node emu/bin/sitegate.mjs [--bin FILE] [--chrome PATH] [--prefix /om-emu/] [--keep]
// --bin: the firmware .BIN (default $OM_BIN, else $OM_FW_DIR/<the model's .BIN>); missing: exit 2. --chrome: as
// webgate's (missing: exit 2). --keep: keep the built tree and Chrome's profile (their directory is printed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODEL, MODEL_INFO, LAB_MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { buildSite, serveSite, siteVersion, versionHtml } from './site.mjs';
import { defaultChrome, CHROME_PATHS, startChrome, openPage as openTarget } from '../host/chrome.mjs';
import { parseArgs } from '../checks/lib/args.mjs';
import { exitFor } from '../checks/lib/env.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const argv = process.argv.slice(2);
let args;
try {
  args = parseArgs('sitegate.mjs', argv, [{ opt: '--bin', type: 'path', metavar: 'FILE' }, { opt: '--chrome', type: 'path', metavar: 'PATH' },
    { opt: '--prefix', type: 'str', metavar: '/NAME/' }, { opt: '--keep', type: 'flag' }]);
} catch (e) { process.exit(exitFor('sitegate.mjs', e)); }
const opt = (k, d = null) => args[k.slice(2).replaceAll('-', '_')] ?? d;
const BIN = (() => { const b = opt('--bin', process.env.OM_BIN || (process.env.OM_FW_DIR ? path.join(process.env.OM_FW_DIR, MODEL_INFO.bin) : null)); return b ? path.resolve(b) : null; })();
const PREFIX = opt('--prefix', '/om-emu/');
const CHROME = opt('--chrome', defaultChrome());
const PNG = path.join(EMU, 'out/web/site');
const TMP_ROOT = path.join(os.homedir(), '.cache/om-emu-tmp');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const fail = (x) => { problems.push(x); console.log(`FAIL ${x}`); };
const log = (x) => console.log(x);

if (!ON_LAB_MODEL) { console.error(`sitegate: the gate runs on ${LAB_MODEL} only (OM_EMU_MODEL is ${MODEL})`); process.exit(2); }
if (!/^\/[\w.-]+\/$/.test(PREFIX)) { console.error(`sitegate: --prefix must look like /name/ (${PREFIX})`); process.exit(2); }
if (!BIN || !fs.existsSync(BIN)) { console.error(`sitegate: no firmware .BIN (${BIN ?? 'set --bin, OM_BIN or OM_FW_DIR'})`); process.exit(2); }
if (!CHROME || !fs.existsSync(CHROME)) { console.error(`sitegate: no Chrome (${CHROME ?? `set --chrome; none of ${CHROME_PATHS.join(', ')}`})`); process.exit(2); }
fs.mkdirSync(PNG, { recursive: true });
fs.mkdirSync(TMP_ROOT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(TMP_ROOT, 'sitegate-')), SITE = path.join(TMP, 'site'), PROF = path.join(TMP, 'chrome');
fs.mkdirSync(PROF);
const VERSION = siteVersion(), LINE = VERSION === null ? '' : versionHtml(VERSION, 'https://github.com/flatpanda/om-emu');
const built = buildSite(SITE, undefined, LINE);
log(`site: ${built.files} files, ${(built.bytes / 2 ** 20).toFixed(2)} MiB (bin/site.mjs), served under ${PREFIX}`);

// ---- the static server: the tree under PREFIX, as GitHub Pages serves a project site (bin/site.mjs serveSite)
const { server, served, base: BASE } = await serveSite(SITE, PREFIX);

// ---- Chrome, as webgate starts it (host/chrome.mjs: own process group, fresh profile, killed and removed at the end)
const { send, listeners, ws, cleanup } = await startChrome({ chrome: CHROME, prof: PROF, name: 'sitegate', onCleanup: () => {
  server.close();
  if (argv.includes('--keep')) console.log(`kept ${TMP}`); else fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} });
log(`Chrome ${(await send('Browser.getVersion')).product}, site ${BASE}`);

// A page target with its Workers auto-attached, every request and exception recorded
const requests = [], thrown = [];
async function openPage(url) {
  const onEvent = (m) => {
    if (m.method === 'Network.requestWillBeSent') requests.push({ url: m.params.request.url, method: m.params.request.method, post: !!m.params.request.hasPostData });
    if (m.method === 'Runtime.exceptionThrown') thrown.push(JSON.stringify(m.params.exceptionDetails).slice(0, 800));
  };
  const { S, ev, screenshot, close } = await openTarget({ send, listeners }, url, { onEvent });
  // the value of expr once it is truthy (a navigation in between answers with an error: tried again), or null
  const until = async (expr, ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      try { const v = await ev(expr, 10000); if (v) return v; } catch { /* the page is navigating */ }
      await sleep(100);
    }
    return null;
  };
  const shot = (name) => screenshot(path.join(PNG, `${name}.png`));
  return { S, ev, until, shot, close };
}
// the lens on the mount (src/lab/lenses.mjs): the start option's menu, the address, the session's and the scene panel's
const LENS_KEY = 'olympus-12-50-3.5-6.3', LENS2_KEY = 'olympus-150-600-5-6.3';
const LENS = `(() => { const q = (id) => document.getElementById(id); return { menu: q('opt-lensmodel').value, fixed: q('opt-lensmodel').disabled, query: new URLSearchParams(location.search).get('lens_model'),
  mount: window.__playPage?.status?.lens_mount?.key ?? null, hidden: q('sc-lens').hidden, line: q('sc-lens').textContent, min: q('sc-focal').min, max: q('sc-focal').max }; })()`;
const READY = `!!window.__playPage && document.readyState === 'complete'`;
const SHOOTING = `(() => { const p = window.__playPage, s = p && p.status, d = p && p.drawn; return s && d && s.phase === 'running' && s.gui === '0x0108' && d.seq >= 1 ? { gui: s.gui, gui_name: s.gui_name, seq: d.seq, lab_s: s.lab_ns / 1e9, fwstatus: document.getElementById('fwstatus').textContent } : null; })()`;

// ---- the landing page, then the player through its link, the .BIN through the file input
const page = await openPage(BASE.slice(0, -1));          // the prefix without its slash: the server's 301 adds it
const landing = await page.until(`document.readyState === 'complete' && location.href === ${JSON.stringify(BASE)} && document.getElementById('player') ? { title: document.title, href: document.getElementById('player').href } : null`, 30000);
if (!landing) fail(`the landing page did not load at ${BASE}`);
else if (landing.href !== BASE + 'web/index.html') fail(`the landing page's player link is ${landing.href}, not under ${BASE}`);
else log(`landing: '${landing.title}' at ${BASE}, player link ${landing.href}`);
const versionLine = () => page.ev(`document.getElementById('version').innerHTML`);
if (await versionLine() !== LINE) fail(`the landing page's version: ${await versionLine()}, not ${LINE}`);
await page.shot('landing');
await page.ev(`document.getElementById('player').click(), true`);
if (!await page.until(`location.pathname === ${JSON.stringify(PREFIX + 'web/index.html')} && ${READY}`, 60000)) fail('the player did not load from the landing page\'s link');
if (await versionLine() !== LINE) fail(`the player's version: ${await versionLine()}, not ${LINE}`);
else log(`version, on both pages: ${LINE.replace(/<[^>]*>/g, '')}`);
const help = await page.ev(`({ name: document.getElementById('fwname').textContent, cmd: document.getElementById('fwcmd').textContent, open: document.getElementById('fwhelp').open })`);
if (help.name !== MODEL_INFO.bin || !help.cmd.includes(`OLY${MODEL}000000000`) || !help.cmd.includes('https://fw01.om-digitalsolutions.net/') || !help.open) fail(`the firmware help: ${JSON.stringify(help).slice(0, 400)}`);
else log(`firmware help: ${help.name}, a ${help.cmd.length}-character command for OLY${MODEL}000000000, open with no cached firmware`);
await page.shot('player-help');
{
  const { root } = await page.S('DOM.getDocument');
  const { nodeId } = await page.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
  const t0 = performance.now();
  await page.S('DOM.setFileInputFiles', { nodeId, files: [BIN] });
  const st = await page.until(SHOOTING, 300000);
  if (!st) fail(`the player under ${PREFIX} did not reach the shooting screen (GUI 0x0108) from the file input: ${JSON.stringify(await page.ev(`(() => { const p = window.__playPage; return { status: p.status && { phase: p.status.phase, gui: p.status.gui, error: p.status.error }, fw: document.getElementById('fwstatus').textContent }; })()`)).slice(0, 600)}`);
  else log(`player (idle wall) from the file input: shooting screen ${st.gui} ${st.gui_name}, frame ${st.seq}, lab ${st.lab_s.toFixed(2)} s, ${Math.round(performance.now() - t0)} ms after the file was set; ${st.fwstatus}`);
  const l = await page.ev(LENS);
  if (l.menu !== '' || l.mount !== null || !l.hidden) fail(`no lens asked for: ${JSON.stringify(l)}`);
  await page.shot('player-shooting');
}
await page.close();

// ---- a second player page started by a drop (the OPFS cache from the first is not used: a dropped file is unpacked)
const drop = await openPage(BASE + 'web/index.html?idle=off&nvram=0&card=0');
if (!await drop.until(READY, 60000)) fail('the player page (idle off) did not get ready');
else {
  // (the Lens start option, as the page's user picks it: the address takes it too)
  await drop.ev(`(() => { const s = document.getElementById('opt-lensmodel'); s.value = '${LENS_KEY}'; s.dispatchEvent(new Event('change')); return true; })()`);
  const t0 = performance.now();
  const at = { x: 600, y: 400 }, data = { items: [], files: [BIN], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop']) await drop.S('Input.dispatchDragEvent', { type, ...at, data });
  const st = await drop.until(SHOOTING, 300000);
  if (!st) fail(`the dropped .BIN did not start the player to the shooting screen: ${await drop.ev(`document.getElementById('fwstatus').textContent`)}`);
  else log(`player (idle off) from a drop: shooting screen ${st.gui} ${st.gui_name}, frame ${st.seq}, ${Math.round(performance.now() - t0)} ms after the drop; ${st.fwstatus}`);
  const l = st && await drop.until(`(() => { const l = ${LENS}; return l.mount && !l.hidden ? l : null; })()`, 10000);
  if (st && !(l?.mount === LENS_KEY && l.query === LENS_KEY && !l.fixed && l.min === '12' && l.max === '50' && l.line.includes('12-50mm F3.5-6.3 EZ'))) fail(`the Lens option's 12-50: ${JSON.stringify(l ?? await drop.ev(LENS))}`);
  else if (st) log(`the Lens option: ${l.mount} on the mount, the zoom ${l.min}..${l.max} mm, ?lens_model=${l.query}`);
  await drop.shot('player-drop');
  // (another lens while the session runs: the camera restarts with it from the cached firmware, its scene carried)
  if (l) {
    await drop.ev(`(() => { window.__before = true; return window.__player.api('/api/input', { type: 'scene', change: { liveview: true, focal_mm: 35 } }).then(() => true); })()`);
    if (!await drop.until(`window.__playPage?.status?.scene?.lens?.focal_mm === 35`, 30000)) fail('the scene before the lens change did not go to 35 mm');
    const t1 = performance.now();
    await drop.ev(`(() => { const s = document.getElementById('opt-lensmodel'); s.value = '${LENS2_KEY}'; s.dispatchEvent(new Event('change')); return true; })()`);
    const again = await drop.until(`!window.__before && ${READY} && ${SHOOTING}`, 300000);
    const m = again && await drop.until(`(() => { const l = ${LENS}, s = window.__playPage.status; return l.mount && !l.fixed && s.scene?.lens?.focal_mm === 150 ? { ...l, live: s.scene.liveview, idle: new URLSearchParams(location.search).get('idle') } : null; })()`, 60000);
    if (!(m?.mount === LENS2_KEY && m.menu === LENS2_KEY && m.query === LENS2_KEY && m.live && m.idle === 'off' && again.fwstatus.includes('from the cache'))) fail(`the lens changed while the session runs: ${JSON.stringify([again, m ?? await drop.ev(LENS)])}`);
    else log(`the lens changed while the session runs: ${m.mount}, the zoom ${m.min}..${m.max} mm, live view carried, ${Math.round(performance.now() - t1)} ms after the pick; ${again.fwstatus}`);
    await drop.shot('player-lens-change');
  }
}
await drop.close();

// ---- the network: GETs under the prefix only, all answered
const foreign = requests.filter((q) => !q.url.startsWith(BASE.slice(0, -1)) || q.method !== 'GET' || q.post);
for (const q of foreign) fail(`request ${q.method} ${q.url}${q.post ? ' with a body' : ''}`);
const unanswered = served.filter(([, p, code]) => !(code === 200 || (code === 301 && p === PREFIX.slice(0, -1))));
for (const [m, p, code] of unanswered) fail(`the server answered ${m} ${p} with ${code}`);
log(`network: ${requests.length} requests from the pages and Workers, ${foreign.length} not a body-less GET under ${PREFIX}; the server answered ${served.length}, ${unanswered.length} not 200 (or the prefix's 301)`);
for (const t of thrown) fail(`exception: ${t}`);
ws.close();
cleanup();
log(problems.length ? `FAILED (${problems.length})` : 'all passed');
process.exit(problems.length ? 1 : 0);
