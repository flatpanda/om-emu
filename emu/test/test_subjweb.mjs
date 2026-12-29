// Subject detection by the camera's own network in the browser player (web/learning.mjs, web/opfs.mjs, web/worker.mjs,
// web/index.html; docs/hle-gaps/4.6.md 4.6.42).
//   subjwebUnits    no firmware: the records of a type by made-up indexes; the learning data kept on an OPFS in memory
//                   (test/fakeopfs.mjs): whole, beside a cache that stays as it was, one item at a time, a store cut at
//                   each of its calls, no room, another tab, bytes of another body, forgotten; the reads a session makes,
//                   from the kept files and from the .BIN; the page's option
//   subjwebWorker   (firmware) the Worker in a node thread: dml=auto and net refused by name on E118
//   subjwebBrowser  (firmware, Chrome) E143's page. A first visit with the .BIN: a bird in the user's own picture is found
//                   and S1 focuses on it, with a word while the network runs, and the saved session played back in node
//                   has the same records. The kept data taken away, which is a cache from before: no word of it, a start
//                   without the .BIN, and nothing found (the control); the option then asks for the .BIN; so does the
//                   button of the running session, which restarts the camera with the picture and finds the bird
//   node emu/test/test_subjweb.mjs [--units | --worker | --browser] [--png DIR]     (OM_EMU_MODEL: E143, E146, E147)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';
import { FakeDir, FakeFile, FakeLocks, installFakeOpfs, syncBlob } from './fakeopfs.mjs';
import { notRun } from './testrun.mjs';
import * as OPFS from '../web/opfs.mjs';
import { learningSource, keepLearning, LEARNING_ASK } from '../web/learning.mjs';
import { playerArgs } from '../web/args.mjs';
import { recordsOf, NandError } from '../src/fw/nand.mjs';
import { MODEL, MODEL_INFO, LAB_MODEL } from '../src/fw/model.mjs';
import { MODELS } from '../src/fw/models.mjs';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url))), J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tester = () => { const t = { checks: 0, bad: [] }; t.ok = (c, what) => { t.checks += 1; if (!c) t.bad.push(what); }; return t; };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const why = (p) => p.then(() => null, (e) => e.message);
const words = (...w) => new Uint8Array(new Uint32Array(w).buffer);

// a NAND of the test's own: a large-data block at LOAD whose second sub-index holds the items
const LOAD = 0x45000000, SUB = LOAD + 0x400, BASE = 0x50000000;
function madeNand(items) {
  const len = 0x400 + 0x100 + items.reduce((n, b) => n + b.length, 0), body = new Uint8Array(64 + len), at = [];
  const head = (o, load, n) => { body.set([0x4F, 0x45], o); body.set(words(load, n, 0x100, 0x106), o + 8); };
  head(0, LOAD, len);
  body.set(words(LOAD + 0x200, 16, 0, 0, SUB, 0x100, 0, 0), 32);            // (the first sub-index: nothing in it)
  head(0x400, SUB, 0x100);
  let to = 0x500;
  items.forEach((b, i) => { at.push({ address: LOAD + to, size: b.length }); body.set(words(LOAD + to, b.length, 0, 0), 0x420 + 16 * i); body.set(b, to); to += b.length; });
  const blocks = [{ typ: 'OE', load: LOAD, len, off: 0, flags: 0, ver: 0x100 }];
  return { body, at, blocks, view: { areas: [{ load: LOAD, size: body.length, len, off: 0, flags: 0x106, ver: 0x100 }], read: (a, n) => body.slice(a - LOAD, a - LOAD + n) } };
}
// a main block whose res_size loads a map of 15 types that names sub-index 1 for the last
function madeRom() {
  const rom = new Uint8Array(0x400);
  rom.set([0xaa, 15, 0xc2, 0, 0x1c, 0xf1, 0xe0, 0xfc, 0xd0, ...words(BASE + 0x300), 0xf0, 0x40], 0x140);
  rom.fill(0xff, 0x300, 0x30f); rom[0x30e] = 1;
  return rom;
}

export async function subjwebUnits() {
  const t = tester(), { ok } = t;
  const bytes = [0, 1, 2].map((k) => Uint8Array.from({ length: 4096 + 16 * k }, (_, i) => (i * (k + 3)) & 0xff)), made = madeNand(bytes);
  const found = recordsOf(made.view, madeRom(), BASE, 0x50000100, 0x800f);
  ok(J(found) === J(made.at), `the records of type 0x800f by the indexes: ${J(found)}`);
  let none = null;
  try { recordsOf(made.view, madeRom(), BASE, 0x50000100, 0x8001); } catch (e) { none = e; }
  ok(none instanceof NandError && /names no sub-index/.test(none.message), `control: a type the map gives none: ${none?.message}`);
  ok(playerArgs({ dml: 'auto' }).dml === 'auto' && playerArgs({}).dml === undefined && ['', 'on', true].every((v) => { try { playerArgs({ dml: v }); return false; } catch { return true; } }), 'the page\'s dml: auto, net, scene; absent, the Worker\'s choice; others refused');

  // this body's digests are the made-up items' for the rest
  const info = MODELS[MODEL], had = info.res_nand, items = made.at.map((r, i) => ({ ...r, sha256: sha(bytes[i]) }));
  info.res_nand = { ...had, learning_sha256: items.map((x) => x.sha256) };
  const DIR = OPFS.DIR, b = new Uint8Array(3), D = info, names = (root) => [...(root.entries.get(DIR)?.entries.keys() ?? [])].sort().join();
  const cache = () => OPFS.store(b, b, { bin: { name: D.bin, size: 3 } }, createHash, { rom: D.rom_sha256, res: D.res_sha256, nand: D.res_nand.extract_sha256 }, b);
  const ITEMS = 'learning-0.bin,learning-1.bin,learning-2.bin,learning.json', CACHE = 'manifest.json,nand.bin,res.bin,rom.bin';
  const file = syncBlob(new Blob([made.body]), made.body);
  let undo = null;
  const alive = setInterval(() => {}, 1000);            // (a lock's wait is a timer that does not keep node running)
  const fresh = (locks) => { undo?.(); const root = new FakeDir(); undo = installFakeOpfs(root, locks); return root; };
  try {
    {
      const root = fresh();
      await cache();
      ok(await OPFS.learning() === null && await OPFS.info() !== null && await OPFS.outdated() === null, 'a cache from before the learning data was kept is whole, and not outdated');
      const said = [];
      await keepLearning(items, file, made.blocks, (i, n) => said.push([i, n]));
      const files = await OPFS.learning();
      ok(files?.length === 3 && J(said) === '[[0,3],[1,3],[2,3]]' && names(root) === [ITEMS, CACHE].join() && await OPFS.info() !== null, `kept beside the cache: ${names(root)}, ${J(said)}`);
      let again = 0;
      await OPFS.storeLearning(items, () => { again += 1; });
      ok(again === 0, 'whole ones are not read from the .BIN again');
      await cache();
      ok((await OPFS.learning())?.length === 3, 'the cache stored again leaves them');
      // what a session reads
      const kept = learningSource(items, { files }), bin = learningSource(items, { file, blocks: made.blocks });
      ok([kept, bin].every((s) => items.every((x, i) => sha(s.large(x.address, x.size)) === sha(bytes[i])) && s.large(items[0].address, 16) === null && s.large(LOAD, 4096) === null), 'each item from the files and from the .BIN; no other record');
      ok(learningSource(items, {}) === null && learningSource(null, { file, blocks: made.blocks }) === null, 'neither: none');
      files[1].gone = true;
      ok(kept.large(items[1].address, items[1].size) === null && kept.large(items[0].address, items[0].size) !== null, 'a file another tab removed: that item is not there');
      // a length that is not the manifest's; then the store puts it right
      root.entries.get(DIR).entries.get('learning-1.bin').bytes = new Uint8Array(7);
      ok(await OPFS.learning() === null, 'one cut short: none');
      await keepLearning(items, file, made.blocks);
      ok((await OPFS.learning())?.length === 3, 'and kept again');
      learningSource(items, { files: await OPFS.learning() }).damaged();
      for (let i = 0; i < 20; i++) await Promise.resolve();
      await sleep(5);
      ok(names(root) === CACHE, `an item found damaged by a session: they go, the cache stays: ${names(root)}`);
      await keepLearning(items, file, made.blocks);
      await OPFS.clear();
      ok(!root.entries.has(DIR) && await OPFS.learning() === null, 'forgotten with the cache');
    }
    {
      // another body's bytes, no room, and the end of the tab at each step
      const root = fresh();
      await cache();
      const other = items.map((x, i) => (i === 1 ? { ...x, sha256: 'ab'.repeat(32) } : x));
      ok(/this camera's learning data \(item 1\): choose /.test(await why(keepLearning(other, file, made.blocks)) ?? '') && names(root) === CACHE, `bytes of another body: ${names(root)}`);
      const open = FakeFile.prototype.createSyncAccessHandle;
      let left = 2;
      FakeFile.prototype.createSyncAccessHandle = async function () { const h = await open.call(this), w = h.write; h.write = (...a) => { if (left-- === 0) throw new Error('No space available'); return w(...a); }; return h; };
      try { ok(await why(keepLearning(items, file, made.blocks)) === 'No space available' && names(root) === CACHE && await OPFS.info() !== null, `no room: the cache alone stays: ${names(root)}`); } finally { FakeFile.prototype.createSyncAccessHandle = open; }
      const cuts = [];
      for (let n = 0; n < 4; n++) {
        const r = fresh(new FakeLocks());
        await cache();
        let k = n;
        // (the tab gone: nothing after it runs, so what a failed store would remove stays)
        const dead = new Error('the tab is gone'), dir = r.entries.get(DIR), remove = dir.removeEntry;
        FakeFile.prototype.createSyncAccessHandle = async function () { if (k-- === 0) { dir.removeEntry = async () => { throw dead; }; throw dead; } return open.call(this); };
        try { await why(keepLearning(items, file, made.blocks)); } finally { FakeFile.prototype.createSyncAccessHandle = open; dir.removeEntry = remove; }
        cuts.push([names(r).split(',').length - 4, await OPFS.learning()]);
        await keepLearning(items, file, made.blocks);
        cuts.at(-1).push((await OPFS.learning())?.length);
      }
      ok(cuts.every(([, l, n]) => l === null && n === 3) && cuts.at(-1)[0] === 4, `a store cut at each file: none, and the next is whole: ${J(cuts)}`);
    }
    {
      const locks = new FakeLocks();
      locks.request(`om-emu ${DIR}-learning`, {}, () => new Promise(() => {}));
      const root = fresh(locks);
      await cache();
      ok(/another tab/.test(await why(keepLearning(items, file, made.blocks)) ?? '') && names(root) === CACHE, 'another tab at it: not kept, in words');
    }
    {
      const root = fresh(), get = FakeFile.prototype.getFile;
      await cache(); await keepLearning(items, file, made.blocks);
      FakeFile.prototype.getFile = async function () { throw Object.assign(new Error('the disk'), { name: 'NotReadableError' }); };
      try { ok(/learning data in OPFS .* cannot be read: the disk/.test(await why(OPFS.learning()) ?? '') && root.entries.has(DIR), 'kept ones that cannot be read are an error with its reason, not none'); } finally { FakeFile.prototype.getFile = get; }
    }
    undo(); undo = installFakeOpfs(null);
    ok(await OPFS.learning() === null, 'an OPFS that does not open keeps none');
  } finally { clearInterval(alive); undo?.(); info.res_nand = had; }
  const html = fs.readFileSync(path.join(EMU, 'web/index.html'), 'utf8');
  ok(['id="opt-dml"', 'id="sc-find"', 'id="sc-findfile"', 'id="sc-findnote"', 'id="finding" role="status" hidden'].every((x) => html.split(x).length === 2) && LEARNING_ASK.includes(MODEL_INFO.bin), 'the page\'s controls and its word while the network runs');
  return t;
}

const binOf = (code) => { const { bin } = MODELS[code]; return [process.env.OM_FW_DIR && path.join(process.env.OM_FW_DIR, bin), process.env.OM_FW_DIR && path.join(process.env.OM_FW_DIR, 'old', bin), path.join(EMU, '../fw', bin), path.join(EMU, '../fw/old', bin)].find((f) => f && fs.existsSync(f)); };

export async function subjwebWorker() {
  const t = tester(), { ok } = t, bin = binOf('E118');
  if (!bin) { t.not_run = `no ${MODELS.E118.bin}`; return t; }
  const w = new NodeWorker(new URL('./workershim.mjs', import.meta.url), { env: { ...process.env, OM_EMU_MODEL: 'E118' } });
  const seen = [];
  let wake = () => {};
  w.on('message', (m) => { seen.push(m); wake(); });
  const answer = async (dml) => {
    const from = seen.length;
    w.postMessage({ type: 'boot', binPath: bin, cache: false, args: { dml } });
    for (const t0 = Date.now(); Date.now() - t0 < 120000;) { const m = seen.slice(from).find((x) => x.type === 'boot-failed' || x.type === 'status'); if (m) return m.message ?? m.type; await new Promise((r) => { wake = r; setTimeout(r, 1000); }); }
    return 'no answer';
  };
  try {
    for (const dml of ['auto', 'net']) { const m = await answer(dml); ok(m.startsWith(`dml=${dml}: E118 (`) && m.includes('E143, E146 and E147'), `E118 with dml=${dml}: ${m}`); }
    ok(await answer('scene') === 'status', 'control: dml=scene starts');
  } finally { await w.terminate(); }
  return t;
}

const BIRD = 4;
export async function subjwebBrowser({ png = null } = {}) {
  const t = tester(), { ok } = t, notes = t.notes = [];
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs'), exe = defaultChrome(), bin = binOf(MODEL);
  if (!exe || !bin) { t.not_run = exe ? `no ${MODEL_INFO.bin}` : NO_CHROME; return t; }
  const { serveEmu } = await import('../bin/webmem.mjs'), { pictureOfScene } = await import('./test_dmlnet.mjs'), PH = await import('../src/lab/scenephoto.mjs');
  const { pngRgba } = await import('../host/server.mjs'), { settingNames } = await import('../host/setnames.mjs');
  const DETECT = settingNames(MODEL).id('MODE_SUBJECT_DETECT');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'subjweb-')), photo = path.join(tmp, 'bird.png');
  const doc = pictureOfScene({ subject: { kind: 'bird', depth_m: 2.13, at: [0.5, 0.5] }, focus_m: 2.13 }), { w, h, rgb } = PH.photoKept(doc), rgba = new Uint8Array(4 * w * h).fill(255);
  for (let i = 0; i < w * h; i++) rgba.set(rgb.subarray(3 * i, 3 * i + 3), 4 * i);
  fs.writeFileSync(photo, pngRgba(w, h, rgba));
  let c = null, web = null;
  try {
    web = await serveEmu();
    c = await startChrome({ chrome: exe, prof: path.join(tmp, 'chrome'), name: 'subjweb' });
    const url = (more = '') => `${web.origin}/web/index.html?model=${MODEL}&nvram=0&card=0&debug_api=1${more}`;
    const open = async (more) => {
      const p = await openPage(c, url(more), { waitLoad: true });
      const until = async (expr, what, ms = 40000) => {
        for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { const v = await p.ev(expr); if (v) return v; } catch { /* loading */ } await sleep(50); }
        await p.screenshot(path.join(png ?? tmp, 'timeout.png')).catch(() => {});
        const state = await p.ev(`(() => { const s = window.__playPage?.status, c = s?.camapp; return { mdet: c?.mdet, subject: c?.subject, gui: document.getElementById('s-gui')?.textContent, focus: s?.scene?.lens, live: s?.scene?.liveview, shown: window.SHOWN, sent: __player.sent.slice(-8) }; })()`).catch(String);
        throw new Error(`${what}: not within ${ms / 1000} s: ${J(state)} ${J(await p.ev(`['phase', 'fwstatus', 'ovl', 'optnote', 'sc-photonote', 'sc-findnote', 'sc-subject', 'errbox'].map((id) => document.getElementById(id)?.textContent.slice(0, 300))`).catch(() => ''))}`);
      };
      const file = async (sel, f) => { const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await p.S('DOM.setFileInputFiles', { nodeId, files: [f] }); };
      const text = (id) => p.ev(`document.getElementById('${id}').textContent`), shot = async (name) => { if (png) await p.screenshot(path.join(png, `${name}.png`)); };
      const running = () => until(`document.getElementById('phase').textContent === 'running' && document.getElementById('poster').style.display === 'none'`, 'a running session');
      const send = (x) => p.ev(`__player.api('/api/input?sync=1', ${J({ ...x, client: 'subjweb' })}).then((r) => r.json()).then((d) => d.result?.error ?? null)`);
      // (a blank camera asks for the date first)
      const dismiss = async () => { await send({ type: 'key', id: 's1', action: 'down' }); await send({ type: 'token', token: 'WAIT:200' }); await send({ type: 'key', id: 's1', action: 'up' }); await send({ type: 'token', token: 'WAIT:400' }); };
      const cached = () => until(`window.__playPage && __player.events.some((m) => m.stage === 'cache')`, 'the cache answer');
      return { ...p, p, until, file, text, shot, running, send, cached, dismiss };
    };
    // the times of the words over the picture: [shown, hidden] in ms, as the page draws them
    const WATCH = `(() => { window.SHOWN ??= []; const e = document.getElementById('finding'); new MutationObserver(() => { if (!e.hidden) SHOWN.push([performance.now()]); else SHOWN.at(-1)?.push(performance.now()); }).observe(e, { attributes: true }); return true; })()`;
    // the subjects MDET reports, and the network's first record. (Its list of frames is empty while the bird is the main
    // subject, whose frame has a record of its own)
    const frames = `__playPage.status?.camapp?.mdet?.subjects`;
    const bird = async (o) => { await o.dismiss(); await o.file('#sc-photofile', photo); await o.until(`document.getElementById('sc-photonote').textContent.startsWith('bird.png: 1200 x 900')`, 'the picture'); await o.p.ev(WATCH); return o.send({ type: 'token', token: `SET:${DETECT}=${BIRD}` }); };
    const learn = (o) => o.p.ev(`navigator.storage.getDirectory().then((r) => r.getDirectoryHandle('firmware-${MODEL}')).then(async (d) => { const n = []; for await (const k of d.keys()) if (k.startsWith('learning')) n.push(k); return n.sort(); })`);

    // ---- a first visit
    let o = await open('');
    await o.cached();
    ok(await o.p.ev(`document.getElementById('opt-dml').checked && document.getElementById('opt-dmlbox').checkVisibility()`), 'a first visit: the option is on');
    await o.shot('first-visit');
    await o.file('#fwfile', bin);
    await o.running();
    const T = await o.p.ev(`__player.events.find((m) => m.stage === 'firmware').T`), args = await o.p.ev(`__player.events.find((m) => m.stage === 'session').args.dml`), kept = await learn(o);
    notes.push(`from the .BIN: ${J(T)} ms`);
    ok(args === 'auto' && kept.length === MODEL_INFO.res_nand.learning_sha256.length + 1, `the session has dml ${args}; kept: ${kept}`);
    ok(await bird(o) === null, 'the kind Bird is taken');
    await o.until(`${frames} >= 1`, 'the bird found');
    await o.shot('bird-found');
    const box = await o.p.ev(`__playPage.status.camapp.mdet.net.records[0]`);
    ok(box?.cls === 0 && Math.abs(box.cx - 320) < 60 && Math.abs(box.cy - 240) < 70, `the bird is where the picture has it: ${J(box)}`);
    const shown = await o.p.ev(`SHOWN`);
    ok(shown.length >= 1 && shown.every(([a, z]) => z > a) && await o.p.ev(`document.getElementById('finding').hidden`), `the words over the picture while it runs: ${J(shown)}`);
    notes.push(`the network's runs until the bird is found: ${shown.map(([a, z]) => Math.round(z - a)).join(', ')} ms`);
    await o.send({ type: 'key', id: 's1', action: 'down' }); await o.send({ type: 'token', token: 'WAIT:400' });
    const af = await o.p.ev(`[__playPage.status.scene.af, __playPage.status.scene.lens.focus_m]`);
    ok(J(af) === '["ok",3]', `S1 focuses on it: ${J(af)}`);
    await o.send({ type: 'key', id: 's1', action: 'up' }); await o.send({ type: 'token', token: 'WAIT:600' });
    notes.push(`with S1: ${(await o.p.ev('SHOWN')).slice(shown.length).map(([a, z]) => Math.round(z - a)).join(', ')} ms more`);
    // the saved session, played back in node
    const [log, last] = await o.p.ev(`Promise.all([__player.api('/api/session-log').then((r) => r.text()), __playPage.status.camapp.mdet])`);
    {
      const { loadImage, loadBlock, loadNand, createHash: hash } = await import('../checks/lib/env.mjs'), { Player } = await import('../src/lab/player.mjs'), { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
      const re = new Player({ ...PLAYER_PARSER, ...JSON.parse(log).args, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off', replay: 'log.json' },
        { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash: hash, wallClock: () => performance.now() / 1000, readReplay: () => log });
      let end = null;
      const close = re.close_session.bind(re);
      re.close_session = (...a) => { const m = re.session?.camapp?.mdet; if (m?.net) end ??= m.status(); return close(...a); };
      re.submit({ type: 'control', op: 'quit' });
      try { re.run(); } finally { close(); }
      // (net.reused counts the offers up to the moment of the status, which is not the same in the two)
      const said = (m) => J([m?.subjects, m?.net?.runs, m?.net?.records]);
      ok(JSON.parse(log).args.dml === 'auto' && end?.subjects >= 1 && said(end) === said(last), `the saved session played back in node: ${said(end)}, the page's ${said(last)}`);
    }
    await o.p.ev(`__player.worker.postMessage({ type: 'quit' }); __player.waitFor(() => __player.stopped, 60000).then(() => 0)`);
    ok(o.p.thrown.length === 0, `no error on the page: ${J(o.p.thrown)}`);

    // ---- a cache from before: the learning data taken away
    await o.p.ev(`navigator.storage.getDirectory().then((r) => r.getDirectoryHandle('firmware-${MODEL}')).then(async (d) => { for (const n of ${J(kept)}) await d.removeEntry(n); })`);
    await o.p.close();
    o = await open('');
    await o.cached();
    const line = await o.text('fwstatus');
    ok(line.startsWith('cached firmware:') && !/once more/.test(line + await o.text('ovl')) && !await o.p.ev(`document.getElementById('opt-dml').checked || document.getElementById('fwcache').disabled`), `a cache from before asks for nothing: ${J(line)}`);
    await o.p.ev(`document.getElementById('opt-dml').click(); 0`);
    const asks = await o.text('fwstatus');
    ok(asks.includes('once more') && asks.includes(MODEL_INFO.bin) && await o.p.ev(`location.search.includes('dml=auto')`), `the option turned on asks for the .BIN: ${J(asks)}`);
    await o.shot('old-cache-asks');
    await o.p.ev(`document.getElementById('fwcache').click(); 0`);
    await o.until(`__player.bootFailed && !document.getElementById('fwcache').disabled`, 'a start without it');
    ok((await o.text('fwstatus')).includes('once more'), 'and a start from the cache says so again');
    await o.p.ev(`document.getElementById('opt-dml').click(); 0`);
    ok(await o.p.ev(`!location.search.includes('dml=auto')`), 'turned off again');
    await o.p.ev(`document.getElementById('fwcache').click(); 0`);
    await o.running();
    await bird(o);
    await o.send({ type: 'token', token: 'WAIT:2500' });
    ok(await o.p.ev(`${frames} === 0 && SHOWN.length === 0 && __player.events.findLast((m) => m.stage === 'session').args.dml === 'scene'`), 'control: without the data the bird is not found, and nothing runs');
    // the button on the panel, with the running session
    await o.p.ev(`document.getElementById('scene').open = true; window.BEFORE = true; document.getElementById('sc-find').scrollIntoView({ block: 'center' }); document.getElementById('sc-find').click(); 0`);
    await o.until(`document.getElementById('ask').open`, 'the question');
    ok((await o.text('ask-text')).includes('once more'), 'the button asks for the .BIN');
    await o.shot('button-asks');
    await o.p.ev(`document.querySelector('#ask-answers [data-answer=no]').click(); 0`);
    await o.file('#sc-findfile', photo);
    await o.until(`document.getElementById('sc-findnote').textContent.startsWith('not kept: ')`, 'a file that is no .BIN');
    notes.push(`a wrong file: ${await o.text('sc-findnote')}`);
    await o.file('#sc-findfile', bin);
    await o.until(`!window.BEFORE && window.__playPage && document.getElementById('phase').textContent === 'running' && document.getElementById('sc-preset').value === 'photo'`, 'the camera restarted with the picture');
    await o.dismiss();
    ok(await o.p.ev(`__player.events.find((m) => m.stage === 'session').args.dml === 'auto' && __player.events.find((m) => m.stage === 'firmware').from === 'cache' && document.getElementById('sc-findbox').hidden`), 'from the cache, with dml auto');
    await o.send({ type: 'token', token: `SET:${DETECT}=${BIRD}` });
    await o.until(`${frames} >= 1`, 'the bird found after the restart');
    await o.shot('restarted-found');
    notes.push(`from the cache: ${J(await o.p.ev(`__player.events.find((m) => m.stage === 'firmware').T`))} ms`);
    // off by the user's word, and forgotten
    await o.p.ev(`__player.worker.postMessage({ type: 'clear-cache' }); 0`);
    await o.until(`__player.events.some((m) => m.stage === 'cache-cleared')`, 'the cache forgotten');
    ok(await o.p.ev(`navigator.storage.getDirectory().then(async (r) => { for await (const k of r.keys()) if (k.startsWith('firmware')) return false; return true; })`), 'forgotten with the cache');
    ok(o.p.thrown.length <= 1, `no other error on the page: ${J(o.p.thrown)}`);
  } catch (e) { ok(false, String(e.stack ?? e).slice(0, 6000)); } finally { c?.cleanup(); web?.close(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), i = argv.indexOf('--png'), png = i < 0 ? null : argv[i + 1], all = { '--units': subjwebUnits, '--worker': subjwebWorker, '--browser': () => subjwebBrowser({ png }) };
  const only = Object.keys(all).filter((k) => argv.includes(k));
  if (png) fs.mkdirSync(png, { recursive: true });
  let failed = 0;
  for (const k of only.length ? only : Object.keys(all)) {
    const r = await all[k]();
    console.log(`subject detection in the browser player, ${k.slice(2)}${k === '--browser' ? `, ${MODEL}` : ''}: ${r.checks - r.bad.length}/${r.checks}`);
    r.notes?.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.not_run) notRun(`subject detection in the browser player, ${k.slice(2)}`, r.not_run);
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
