// What the browser player costs in memory: web/index.html in headless Chrome as a phone's browser would run it (390 x
// 844, 3 device pixels to one, a touch screen), through one session from the .BIN to a movie, the renderer process
// measured at each step. Linux only (the figures are /proc's).
//   - anon: the renderer's anonymous memory at the end of the step, what the system swapped out of it included (RssAnon and
//     VmSwap: a busy computer swaps, and the figure must not fall for it; the browser's own code and the files it maps are
//     not in it), and peak, the most of it during the step, sampled every 20 ms
//   - guest: the part of anon that is the lab's WebAssembly.Memory (src/core/mem.mjs), by its length
//   - heap, buffers: the Worker's JavaScript objects and ArrayBuffers (Runtime.getHeapUsage), garbage in them included;
//     with --gc a full collection comes first, so what is left is held
//   - page: the same two of the page's own thread
// The renderer is Chrome's: another browser's figures differ, and what a phone allows a tab is not known here.
//   OM_CHROME=... node emu/bin/webmem.mjs [--model E143] [--bin FILE] [--pictures 20] [--movie 5] [--photo FILE] [--cache] [--keep]
//       [--gc] [--query a=b&c=d] [--desktop] [--png DIR] [--json FILE] [--snapshot FILE [--at STEP]] [--maps]
//       (--photo: a picture with a bird, put before the lens; the subject network finds it, then S1; --cache: a second session, started from the firmware kept in the browser, is measured too; --keep: the card and
//       the settings are kept, as they are for a user, in the run's own browser profile; --desktop: 1440 x 900, a mouse;
//       --snapshot: the Worker's heap snapshot at a step, 'at rest' without --at, for DevTools' Memory panel)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startChrome, openPage, defaultChrome, NO_CHROME } from '../host/chrome.mjs';
import { mainUrl } from '../host/ismain.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };

// emu/'s pages and modules on a free port of 127.0.0.1: {origin, close()}
export async function serveEmu() {
  const server = http.createServer((q, s) => {
    const file = path.join(EMU, path.normalize(new URL(q.url, 'http://x').pathname));
    if (!/^\/(web|src|refs|scenarios)\//.test(file.slice(EMU.length)) || !fs.existsSync(file)) { s.writeHead(404); s.end(); return; }
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(s);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

const kb = (text, k) => +(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(text)?.[1] ?? 0);
// a process's anonymous memory, and with maps true its mappings that hold 1 MiB or more, [bytes long, KiB], the
// largest first
export function procMem(pid, maps = false) {
  const status = fs.readFileSync(`/proc/${pid}/status`, 'utf8'), anon = kb(status, 'RssAnon') + kb(status, 'VmSwap');
  if (!maps) return { anon };
  const all = fs.readFileSync(`/proc/${pid}/smaps`, 'utf8').split(/\n(?=[0-9a-f]+-[0-9a-f]+ )/).map((part) => {
    const [a, b] = part.split(' ')[0].split('-').map((x) => parseInt(x, 16));
    return [b - a, kb(part, 'Anonymous') + kb(part, 'Swap')];
  });
  return { anon, maps: all.filter(([, rss]) => rss >= 1024).sort((x, y) => y[1] - x[1]) };
}

async function main() {
  const argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; }, has = (k) => argv.includes(k);
  const model = opt('--model', 'E143'), pictures = +opt('--pictures', 20), movie = +opt('--movie', 5), photo = opt('--photo'), png = opt('--png'), gc = has('--gc'), desktop = has('--desktop');
  process.env.OM_EMU_MODEL = model;
  const { MODEL_INFO } = await import('../src/fw/model.mjs'), { binPin } = await import('../host/blobs.mjs');
  const pin = binPin(MODEL_INFO), dir = process.env.OM_FW_DIR;
  const bin = [opt('--bin'), dir && path.join(dir, MODEL_INFO.bin), dir && path.join(dir, 'old', MODEL_INFO.bin), pin && path.join(EMU, '..', pin.rel)].find((f) => f && fs.existsSync(f));
  const chrome = defaultChrome();
  if (!chrome || !bin || !fs.existsSync('/proc/self/smaps')) { console.error(`webmem: ${!chrome ? NO_CHROME : !bin ? `no ${MODEL_INFO.bin} (--bin, OM_FW_DIR)` : 'no /proc (Linux only)'}`); process.exit(2); }
  if (png) fs.mkdirSync(png, { recursive: true });
  const prof = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'webmem-')), server = await serveEmu();
  const c = await startChrome({ chrome, prof: path.join(prof, 'chrome'), name: 'webmem', onCleanup: () => { server.close(); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } });
  const rows = [];
  let worker = null, page = null, peak = 0, pids = [];
  const top = () => Math.max(0, ...pids.map((x) => { try { return procMem(x).anon; } catch { return 0; } }));
  const sampler = setInterval(() => { peak = Math.max(peak, top()); }, 20);
  const MB = (n) => Math.round(n / 2 ** 20);
  // the Worker's heap snapshot, as DevTools' Memory panel reads it
  const snapshot = async (session, file) => {
    const f = fs.openSync(file, 'w'), l = (m) => { if (m.method === 'HeapProfiler.addHeapSnapshotChunk' && m.sessionId === session) fs.writeSync(f, m.params.chunk); };
    c.listeners.add(l);
    try { await c.send('HeapProfiler.enable', {}, session); await c.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }, session); } finally { c.listeners.delete(l); fs.closeSync(f); }
  };
  const { WMEM } = await import('../src/core/mem.mjs'), guest = WMEM.buffer.byteLength;       // (as long in the browser as here)
  const mark = async (session, step) => {
    const high = peak;
    if (gc) for (const s of [worker, page.sessionId]) if (s) { await c.send('HeapProfiler.enable', {}, s); await c.send('HeapProfiler.collectGarbage', {}, s); }
    if (gc) await sleep(500);
    // (the page's renderer among the browser's: the one with the most memory)
    pids = (await c.send('SystemInfo.getProcessInfo')).processInfo.filter((x) => x.type === 'renderer').map((x) => x.id);
    const m = pids.map((x) => procMem(x, true)).sort((a, b) => b.anon - a.anon)[0], w = worker ? await c.send('Runtime.getHeapUsage', {}, worker) : null, p = await page.S('Runtime.getHeapUsage');
    const r = { session, step, anon: Math.round(m.anon / 1024), peak: Math.round(Math.max(high, m.anon) / 1024), guest: Math.round((m.maps.find(([n]) => n === guest)?.[1] ?? 0) / 1024), heap: w && MB(w.usedSize), buffers: w && MB(w.backingStorageSize ?? 0), page: MB(p.usedSize + (p.backingStorageSize ?? 0)) };
    rows.push(r);
    console.log(`${session.padEnd(6)} ${step.padEnd(34)} anon ${String(r.anon).padStart(5)}  peak ${String(r.peak).padStart(5)}  guest ${String(r.guest).padStart(4)}  heap ${String(r.heap).padStart(4)}  buffers ${String(r.buffers).padStart(4)}  page ${String(r.page).padStart(4)}`);
    if (has('--maps')) console.log(`       ${m.maps.slice(0, 12).map(([n, rss]) => `${(rss / 1024).toFixed(0)} of ${(n / 2 ** 20).toFixed(0)}`).join(', ')}`);
    if (opt('--snapshot') && step === opt('--at', 'at rest') && worker) await snapshot(worker, opt('--snapshot'));
    if (png) await page.screenshot(path.join(png, `${session}-${step.replace(/[^\w]+/g, '-')}.png`));
    peak = 0;
  };
  const run = async (session, file) => {
    worker = null; pids = []; peak = 0;
    const query = `model=${model}${has('--keep') ? '' : '&nvram=0&card=0'}${photo ? '&debug_api=1' : ''}${opt('--query') ? `&${opt('--query')}` : ''}`;
    page = await openPage(c, `${server.origin}/web/index.html?${query}`, { waitLoad: true, onEvent: (m) => { if (m.method === 'Target.attachedToTarget' && m.params.targetInfo.type === 'worker') worker = m.params.sessionId; } });
    if (desktop) await page.S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    else { await page.S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }); await page.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
    const until = async (expr, what, ms = 240000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { if (await page.ev(expr)) return; await sleep(100); } throw new Error(`${what}: not within ${ms / 1000} s: ${await page.ev(`document.getElementById('ovl').textContent + ' ' + document.getElementById('status').textContent + document.getElementById('errbox').textContent`)}`); };
    await until('!!window.__playPage', 'the page');
    await mark(session, 'page open');
    if (file) {
      const { root } = await page.S('DOM.getDocument'), { nodeId } = await page.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#fwfile' });
      await page.S('DOM.setFileInputFiles', { files: [file], nodeId });
    } else { await until(`!document.getElementById('fwcache').disabled`, 'the firmware kept in the browser'); await page.ev(`document.getElementById('fwcache').click(); 0`); }
    await until(`__player.events.some((m) => m.stage === 'firmware')`, 'the firmware');
    await mark(session, file ? 'firmware unpacked' : 'firmware from the cache');
    await until(`(__playPage.status?.phase === 'running' && document.getElementById('poster').style.display === 'none') || !!__player.bootFailed`, 'a running session');
    await mark(session, 'running');
    await page.ev(`(() => { const send = async (x) => (await (await __player.api('/api/input?sync=1', { ...x, client: 'webmem', cseq: (window.N = (window.N ?? 0) + 1) })).json()).result;
      window.T = { send, key: async (id, ms = 120) => { await send({ type: 'key', id, action: 'down' }); await new Promise((r) => setTimeout(r, ms)); return send({ type: 'key', id, action: 'up' }); },
        files: async () => ((await (await __player.api('/api/card')).json()).files ?? []).filter((f) => !f.dir).length,
        settle: async () => { const t0 = performance.now(); let n = 0; while (n < 5 && performance.now() - t0 < 60000) { await new Promise((r) => setTimeout(r, 200)); n = __playPage.status.phase === 'running' && !(__playPage.status.queue > 0) ? n + 1 : 0; } } }; })()`);
    const key = (id, ms) => page.ev(`T.key(${JSON.stringify(id)}, ${ms ?? 120}).then(() => T.settle())`);
    await key('s1');
    await key('menu'); await key('down'); await key('right'); await key('menu');
    await mark(session, 'menu, and out of it');
    if (photo) {
      const { root } = await page.S('DOM.getDocument'), { nodeId } = await page.S('DOM.querySelector', { nodeId: root.nodeId, selector: '#sc-photofile' }), { settingNames } = await import('../host/setnames.mjs');
      await page.S('DOM.setFileInputFiles', { files: [photo], nodeId });
      await until(`!!__playPage.status?.scene?.photo`, 'the picture before the lens');
      await mark(session, 'a picture before the lens');
      await page.ev(`T.send({ type: 'token', token: 'SET:${settingNames(model).id('MODE_SUBJECT_DETECT')}=4' }).then(() => 0)`);
      const net = await page.ev(`__player.events.find((m) => m.stage === 'session').args.dml !== 'scene'`);
      if (net) await until(`__playPage.status?.camapp?.mdet?.subjects > 0`, 'the bird found'); else await sleep(3000);
      await mark(session, net ? 'the bird found' : 'the kind set, no network');
      await key('s1', 400); await mark(session, 'S1 on it');
    }
    for (let i = 0; i < pictures; i++) {
      const n = await page.ev('T.files()');
      await key('s2', 200);
      for (const t0 = Date.now(); await page.ev('T.files()') <= n;) { if (Date.now() - t0 > 60000) throw new Error(`picture ${i + 1}: no file within 60 s`); await sleep(200); }
      if (i === 0 || (i + 1) % 10 === 0 || i + 1 === pictures) await mark(session, `${i + 1} picture${i ? 's' : ''} taken`);
    }
    await key('play'); for (let i = 0; i < 5; i++) await key('left');
    await mark(session, 'playback, 6 pictures shown');
    await key('play');
    if (movie > 0) {
      const at = await page.ev(`__playPage.status.mode_dial_positions.findIndex((p) => /movie/i.test(p.name ?? ''))`);
      if (at < 0) console.log('   no Movie on the mode dial: no movie');
      else {
        await page.ev(`T.send({ type: 'switch', id: 'mode_dial', value: ${at} }).then(() => T.settle())`);
        const n = await page.ev('T.files()');
        await key('rec'); await sleep(movie * 1000); await mark(session, `a movie, ${movie} s in`); await key('rec');
        for (const t0 = Date.now(); await page.ev('T.files()') <= n;) { if (Date.now() - t0 > 60000) { console.log('   no movie file within 60 s'); break; } await sleep(200); }
        await sleep(2000);
        await mark(session, 'the movie on the card');
      }
    }
    await sleep(3000);
    await mark(session, 'at rest');
    const stats = await page.ev(`(async () => ({ files: await T.files(), notes: __player.events.filter((m) => /error/.test(m.stage ?? m.type)).map((m) => m.message), lab_s: __playPage.status.lab_ns / 1e9 }))()`);
    console.log(`   ${stats.files} files on the card, ${stats.lab_s.toFixed(1)} s of lab time${stats.notes.length ? `; the page's errors: ${JSON.stringify(stats.notes)}` : ''}`);
    if (has('--quit')) { await page.ev(`__player.worker.postMessage({ type: 'quit' }); __player.waitFor(() => __player.stopped, 60000)`); await mark(session, 'stopped'); }
    pids = [];
    await page.close(); await sleep(500);
  };
  let rc = 0;
  try {
    console.log(`${model} in ${(await c.send('Browser.getVersion')).product}, ${desktop ? '1440 x 900' : '390 x 844 at 3x, touch'}; MiB${gc ? ', a full collection before each figure but the peak' : ''}`);
    await run('file', bin);
    if (has('--cache')) await run('cache', null);
    if (opt('--json')) fs.writeFileSync(opt('--json'), `${JSON.stringify(rows, null, 1)}\n`);
  } catch (e) { console.error(`webmem: ${e.message}`); rc = 1; }
  clearInterval(sampler);
  c.cleanup();
  process.exit(rc);
}
if (import.meta.url === mainUrl()) await main();
