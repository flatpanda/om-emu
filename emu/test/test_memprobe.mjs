// Unit tests for OM_HOST_MEM (host/memprobe.mjs): main and worker isolate sampling, rate limiting, and no-op when
// unset; and the external memory (ArrayBuffers, Buffers) of both isolates bounded over a long run (memBoundTests).
// The bound: the node host as host/playcli.mjs wires it (the real PlayerProxy, PlayApi with host/server.mjs's PNG
// cache pngCache, createPlayServer over HTTP) and its lab thread test/memlab.mjs (the real Player, PortQueue and
// host/labposts.mjs; a stand-in session and card view: no firmware). Each cycle sends a dial (?sync=1), which draws a
// new composite and emits a sound event, then reads the frame (GET /api/frame, a PNG), the sound (GET /api/audio) and
// a card file (GET /api/card/file, a new file each time). After WARM cycles (the audio ring and the PNG cache full)
// both isolates take a forced-GC sample (the base), then after RUN more cycles another; each isolate's external growth
// (extGrowth) must stay under BOUND. Negative controls: a leak injected in the lab thread (its session keeps every
// composite) and one on the main thread (every frame message's buffer kept) must each reach BOUND on their own
// isolate and only there. The lab worker's heap is bounded the same way (HEAP_BOUND over the RUN cycles: the Player's
// own lists, its ResultBox among them, which keeps no results when the host does), with its control: the session keeps
// small objects every dial (leak 'heap'), which must reach HEAP_BOUND on the worker's heap and stay off its external
// memory. A real session's OM_HOST_MEM file is read with the same extGrowth (emu/README.md).
// Firmware-free standalone test:
//   node emu/test/test_memprobe.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Worker, MessageChannel } from 'node:worker_threads';
import { installMemProbe, createMemSampler, extGrowth, exposeGc } from '../host/memprobe.mjs';
import { PlayApi } from '../src/lab/playapi.mjs';
import { PlayerProxy, wallClock } from '../host/proxy.mjs';
import { createPlayServer, pngCache } from '../host/server.mjs';
import { newFlags, F_STOP } from '../host/portqueue.mjs';

const MEMPROBE_URL = new URL('../host/memprobe.mjs', import.meta.url).href;

function readLines(file) {
  return fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function validSample(s, wantIsolate) {
  return s !== null && typeof s === 'object'
    && typeof s.t === 'number' && Number.isFinite(s.t)
    && Number.isInteger(s.heap) && s.heap > 0
    && Number.isInteger(s.ext) && s.ext >= 0
    && s.isolate === wantIsolate;
}

export async function memprobeTests() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };

  // 1. No-op when unset / empty
  const prev = process.env.OM_HOST_MEM;
  delete process.env.OM_HOST_MEM;
  try {
    ok(installMemProbe() === null, 'installMemProbe() returns null when OM_HOST_MEM is unset');
    ok(installMemProbe('') === null, 'installMemProbe("") returns null');
    ok(createMemSampler() === null, 'createMemSampler() returns null when OM_HOST_MEM is unset');
    ok(createMemSampler('') === null, 'createMemSampler("") returns null');
  } finally {
    if (prev !== undefined) process.env.OM_HOST_MEM = prev;
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-memprobe-'));
  try {
    // 2. Rate-limited sampler with fake clock
    const f1 = path.join(dir, 'sampler.jsonl');
    let now = 10.0;
    const sampler = createMemSampler(f1, () => now, { isolate: 'worker', minIntervalS: 1 });
    ok(typeof sampler === 'function', 'createMemSampler returns a function when file is set');
    ok(sampler() === true, 'first sample runs');
    now = 10.5;
    ok(sampler() === false, 'sample within minIntervalS is skipped');
    now = 11.0;
    ok(sampler() === true, 'sample at minIntervalS runs');
    now = 11.1;
    ok(sampler(true) === true, 'forced sample runs within minIntervalS');
    const s1 = readLines(f1);
    ok(s1.length === 3, `expected 3 sampler lines, got ${s1.length}`);
    ok(s1.every((x) => validSample(x, 'worker')), `invalid worker sample(s): ${JSON.stringify(s1)}`);
    ok(s1[0].t === 10 && s1[1].t === 11 && s1[2].t === 11.1, `unexpected timestamps: ${s1.map((x) => x.t)}`);

    // 3. Main isolate timer probe + real worker_threads isolate writing to the same file
    const f2 = path.join(dir, 'both.jsonl');
    const timer = installMemProbe(f2, undefined, { intervalMs: 40 });
    ok(timer !== null, 'installMemProbe returns timer handle when file is set');
    try {
      await new Promise((resolve, reject) => {
        const w = new Worker(`
          import { createMemSampler } from ${JSON.stringify(MEMPROBE_URL)};
          const sample = createMemSampler(${JSON.stringify(f2)}, undefined, { minIntervalS: 1 });
          sample(true);
          const buf = Buffer.alloc(4 * 1024 * 1024, 7);
          sample(true);
          if (buf[0] !== 7) throw new Error('buf mutated');
        `, { eval: true });
        w.on('error', reject);
        w.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`worker exited ${code}`))));
      });
      await new Promise((r) => setTimeout(r, 90));
    } finally {
      clearInterval(timer);
    }

    const s2 = readLines(f2);
    const mains = s2.filter((x) => x.isolate === 'main');
    const workers = s2.filter((x) => x.isolate === 'worker');
    ok(mains.length >= 2, `expected >= 2 main samples, got ${mains.length}`);
    ok(workers.length === 2, `expected 2 worker samples, got ${workers.length}`);
    ok(mains.every((x) => validSample(x, 'main')), `invalid main sample(s): ${JSON.stringify(mains)}`);
    ok(workers.every((x) => validSample(x, 'worker')), `invalid worker sample(s): ${JSON.stringify(workers)}`);
    ok(workers[1].ext >= workers[0].ext + 3 * 1024 * 1024,
      `worker external memory did not reflect 4 MiB Buffer: ${workers[0].ext} -> ${workers[1].ext}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  return { checks, bad };
}

// ---- the external-memory bound
export const WARM = 80, RUN = 120, BOUND = 6 * 1024 * 1024, HEAP_BOUND = 4 * 1024 * 1024;
const FW = 320, FH = 240, LAB = { w: FW, h: FH, audioFrames: 4800, cardBytes: 96 * 1024 };   // memlab.mjs's sizes
const ARGS = { idle: 'off', out: '<out>', us_clock: 'lab', touch: 'off', x_mutant: null, no_bgdraw: false, a15: 'off', device: 'tft',
  compose: 'boundary', debug_api: false, x_trim_keep: 2000 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One host and its lab thread, WARM + RUN cycles, the two samples of each isolate in memFile; leak null, 'worker' or
// 'main'. -> {main, worker} (extGrowth of each, base the second sample) and what went wrong
async function boundRun(memFile, leak = null) {
  const bad = [];
  const flags = newFlags();
  const { port1, port2 } = new MessageChannel();
  const proxy = new PlayerProxy(ARGS, flags, port1, { wall: wallClock });
  const api = new PlayApi(proxy, { framePng: pngCache() });
  proxy.api = api;
  let bug = null;
  const srv = createPlayServer(api, { onBug: (e) => { bug ??= e; } });
  await new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const mainSample = createMemSampler(memFile, wallClock, { isolate: 'main', minIntervalS: 0 });
  const worker = new Worker(new URL('./memlab.mjs', import.meta.url), { workerData: { args: ARGS, flags, port: port2, memFile, leak, ...LAB }, transferList: [port2] });
  const kept = [];                                   // leak 'main': every frame message's buffer
  worker.on('message', (m) => { if (leak === 'main' && m.type === 'frame') kept.push(m.raw); proxy.onMessage(m); });
  const exited = new Promise((r) => worker.on('exit', r));
  worker.on('error', (e) => { bug ??= e; });
  const req = (method, p, body) => new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const r = http.request(base + p, { method, agent: false, headers: { 'Content-Type': 'application/json', ...(data ? { 'Content-Length': data.length } : {}) } },
      (res) => { const c = []; res.on('data', (x) => c.push(x)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(c) })); });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
  const dial = async (id) => {
    const r = await req('POST', '/api/input?sync=1&timeout=10', { type: 'dial', id, detents: 1 });
    const res = r.status === 200 ? JSON.parse(r.body.toString()).result : null;
    if (!res || res.error !== null) throw new Error(`dial ${id}: ${r.status} ${r.body.toString().slice(0, 300)}`);
  };
  let frameSeq = 0, audioSeq = 0, files = 0;
  const cycle = async () => {
    await dial('main');
    const f = await req('GET', `/api/frame?after=${frameSeq}`);
    if (f.status !== 200 || f.headers['content-type'] !== 'image/png') throw new Error(`frame after ${frameSeq}: ${f.status}`);
    frameSeq = Number(f.headers['x-frame-seq']);
    const a = await req('GET', `/api/audio?after=${audioSeq}`);
    const ad = JSON.parse(a.body.toString());
    if (a.status !== 200 || !(ad.seq > audioSeq) || !ad.events.length) throw new Error(`audio after ${audioSeq}: ${a.status} ${a.body.toString().slice(0, 200)}`);
    audioSeq = ad.seq;
    files += 1;
    const c = await req('GET', `/api/card/file?path=F${files}.JPG`);
    if (c.status !== 200 || !c.body.length) throw new Error(`card file F${files}.JPG: ${c.status} ${c.body.toString().slice(0, 200)}`);
  };
  // the main isolate's sample once its external memory settles: buffers the last requests let go are still counted
  // right after a forced GC and gone a turn of the loop later (5 to 16 MiB seen, X 2026-12-13), so collect, wait 10 ms
  // and read again until two readings agree (at most 50 rounds), then sample
  const gc = exposeGc();
  const sampleBoth = async () => {
    await dial('sample');
    let prev = -1;
    for (let k = 0; k < 50; k++) {
      gc();
      await sleep(10);
      const ext = process.memoryUsage().external;
      if (ext === prev) break;
      prev = ext;
    }
    mainSample(true);
  };
  try {
    for (let t = performance.now(); proxy.status_seq === 0 && performance.now() - t < 5000;) await sleep(5);
    await sampleBoth();                              // the start
    for (let i = 0; i < WARM; i++) await cycle();
    await sampleBoth();                              // the base
    for (let i = 0; i < RUN; i++) await cycle();
    await sampleBoth();
  } catch (e) { bad.push(`${leak ?? 'clean'} run: ${e.message}`); } finally {
    Atomics.store(flags, F_STOP, 1);
    Atomics.notify(flags, 0);
    await Promise.race([exited, sleep(2000).then(() => worker.terminate())]);
    proxy.stopped();
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    port1.close();
  }
  if (bug) bad.push(`${leak ?? 'clean'} run: host: ${String(bug?.stack ?? bug).slice(0, 300)}`);
  if (proxy.ended?.type === 'crash') bad.push(`${leak ?? 'clean'} run: lab: ${proxy.ended.stack.slice(0, 300)}`);
  const rows = fs.existsSync(memFile) ? fs.readFileSync(memFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  return { main: extGrowth(rows, 'main', 1), worker: extGrowth(rows, 'worker', 1), workerHeap: extGrowth(rows, 'worker', 1, 'heap'), kept: kept.length, bad };
}

export async function memBoundTests() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const mib = (b) => `${(b / 1048576).toFixed(2)} MiB`;
  const leakBytes = RUN * FW * FH * 4;
  ok(leakBytes > 2 * BOUND, `the injected leak (${mib(leakBytes)}) is not well above BOUND (${mib(BOUND)})`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-membound-'));
  try {
    const runs = {};
    for (const leak of [null, 'worker', 'main', 'heap']) {
      const r = await boundRun(path.join(dir, `${leak ?? 'clean'}.jsonl`), leak);
      runs[leak ?? 'clean'] = r;
      ok(r.bad.length === 0, r.bad.join('; '));
      ok(r.main?.samples === 3 && r.worker?.samples === 3, `${leak ?? 'clean'} run: samples main ${r.main?.samples}, worker ${r.worker?.samples} (want 3 each)`);
    }
    const g = (run, iso) => runs[run][iso]?.growth ?? NaN;
    ok(g('clean', 'main') < BOUND, `clean run: main external growth ${mib(g('clean', 'main'))} over ${RUN} cycles, not under ${mib(BOUND)}`);
    ok(g('clean', 'worker') < BOUND, `clean run: worker external growth ${mib(g('clean', 'worker'))} over ${RUN} cycles, not under ${mib(BOUND)}`);
    // negative controls: the leak shows on its own isolate, and only there
    ok(g('worker', 'worker') >= BOUND, `negative control (lab-thread leak): worker growth ${mib(g('worker', 'worker'))} under ${mib(BOUND)}`);
    ok(g('worker', 'main') < BOUND, `negative control (lab-thread leak): main growth ${mib(g('worker', 'main'))} not under ${mib(BOUND)}`);
    ok(g('main', 'main') >= BOUND, `negative control (main-thread leak): main growth ${mib(g('main', 'main'))} under ${mib(BOUND)}`);
    ok(g('main', 'worker') < BOUND, `negative control (main-thread leak): worker growth ${mib(g('main', 'worker'))} not under ${mib(BOUND)}`);
    ok(runs.main.kept === WARM + RUN, `negative control (main-thread leak): ${runs.main.kept} frames kept, want ${WARM + RUN}`);
    // the lab worker's heap (the Player's own lists over a long session, the session's trim): bounded the same way, and
    // the heap control (the session keeps records it does not trim) passes HEAP_BOUND there, and only in the heap
    const h = (run) => runs[run].workerHeap?.growth ?? NaN;
    ok(h('clean') < HEAP_BOUND, `clean run: worker heap growth ${mib(h('clean'))} over ${RUN} cycles, not under ${mib(HEAP_BOUND)}`);
    ok(h('heap') >= HEAP_BOUND, `negative control (lab-thread heap growth): worker heap growth ${mib(h('heap'))} under ${mib(HEAP_BOUND)}`);
    ok(g('heap', 'worker') < BOUND, `negative control (lab-thread heap growth): worker external growth ${mib(g('heap', 'worker'))} not under ${mib(BOUND)}`);
    notes.push(`external growth over ${RUN} cycles: clean main ${mib(g('clean', 'main'))}, worker ${mib(g('clean', 'worker'))}; `
      + `lab-thread leak worker ${mib(g('worker', 'worker'))}; main-thread leak main ${mib(g('main', 'main'))}; `
      + `worker heap growth: clean ${mib(h('clean'))}, heap control ${mib(h('heap'))}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let fails = 0;
  for (const [name, fn] of [['test_memprobe', memprobeTests], ['test_memprobe bound', memBoundTests]]) {
    const { checks, bad, notes = [] } = await fn();
    notes.forEach((n) => console.log(`  ${n}`));
    if (bad.length) { fails += 1; console.error(`${name}: FAIL (${bad.length}/${checks}):\n  ${bad.join('\n  ')}`); }
    else console.log(`${name}: PASS (${checks} checks)`);
  }
  if (fails) process.exit(1);
}
