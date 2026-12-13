// Latency gates of the player's two hosts' message paths (docs/ROADMAP.md "Ungated timing paths": test_pacing.mjs
// gates the Player's own waits; these gate the hops around it):
//   1. The node host's HTTP path, firmware-free (httpLatencyUnits, also in bin/test-pure.mjs): the real HTTP front
//      (host/server.mjs createPlayServer), router (src/lab/playapi.mjs), main-thread proxy (host/proxy.mjs
//      PlayerProxy) and input queue (host/portqueue.mjs), the real Player in a worker thread (test/latencylab.mjs, a
//      stand-in PlaySession in place of the firmware), with --idle off, so the input arrives while the Player blocks in
//      q.get(0.02) (a stand-in session's slices take no wall time: under --idle wall it would slice without pause and
//      never wait).
//      For each of N main-dial inputs: the POST /api/input to the /api/status long poll answering with that input as
//      last (input to status), the lab's own latency_ms (the lab's wall() after the input minus the main thread's
//      t_wall on arrival, one hrtime clock), and a ?sync=1 POST's round trip, each median <= LIMIT_MS.
//   2. The browser Worker's message path (workerLatencyTests, needs $OM_FW_DIR or $OM_BIN): web/worker.mjs hosted in a
//      node worker thread by test/workershim.mjs, as test_web.mjs hosts it, the E143 .BIN booted with --idle off (no
//      firmware runs between inputs), then N ?sync=1 'req' messages of a pause control (a control runs no firmware):
//      the req to its status message and the req to its 'res' message, each median <= LIMIT_MS.
//   3. Negative controls, each a delay of INJECT_MS injected at one hop, which must make its gates fail: HTTP, a busy
//      wait in the lab thread's dial (all three fire), a delay of the proxy's status and result messages on the main
//      thread (input to status and sync fire, the lab's latency_ms does not: the gates tell the hops apart), a delay of
//      the router's answer (input to status and sync fire, latency_ms holds); Worker, the shim delaying messages into
//      the Worker, then out of it (test/workershim.mjs 'shim-delay'). N_CONTROL samples per control.
// Measured 2026-12-13: medians of 0.2 to 15 ms with other test runs loading the machine; LIMIT_MS = 100 leaves room.
// The figure the page sees under --idle wall with firmware also holds the slice in flight; that is not gated here.
//   node emu/test/test_latency.mjs
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { Worker, MessageChannel } from 'node:worker_threads';
import { PlayApi } from '../src/lab/playapi.mjs';
import { PlayerProxy, wallClock } from '../host/proxy.mjs';
import { createPlayServer } from '../host/server.mjs';
import { newFlags, F_STOP } from '../host/portqueue.mjs';
import { fwPaths } from './test_unpack.mjs';

export const LIMIT_MS = 100, INJECT_MS = 250, N = 8, N_CONTROL = 2;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const ARGS = { idle: 'off', out: '<out>', us_clock: 'lab', touch: 'off', x_mutant: null, no_bgdraw: false, a15: 'off', device: 'tft',
  compose: 'boundary', debug_api: false, x_trim_keep: 2000 };

// ---- 1. the node host's HTTP path
// One host as host/playcli.mjs wires it (no token check), its lab thread latencylab.mjs. Injected delays: labDelayMs
// (the lab's dial), mainDelayMs (the proxy's status and result messages), apiDelayMs (the router's answer).
async function httpHost({ labDelayMs = 0, mainDelayMs = 0, apiDelayMs = 0 } = {}) {
  const flags = newFlags();
  const { port1, port2 } = new MessageChannel();
  const proxy = new PlayerProxy(ARGS, flags, port1, { wall: wallClock });
  const api = new PlayApi(proxy, {});
  proxy.api = api;
  if (apiDelayMs > 0) {
    const handle = api.handle.bind(api);
    api.handle = async (req) => { const r = await handle(req); await sleep(apiDelayMs); return r; };
  }
  let bug = null;
  const srv = createPlayServer(api, { onBug: (e) => { bug ??= e; } });
  await new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${srv.address().port}`;
  const worker = new Worker(new URL('./latencylab.mjs', import.meta.url), { workerData: { args: ARGS, flags, port: port2, labDelayMs }, transferList: [port2] });
  worker.on('message', (m) => {
    if (mainDelayMs > 0 && (m.type === 'status' || m.type === 'result')) setTimeout(() => proxy.onMessage(m), mainDelayMs);
    else proxy.onMessage(m);
  });
  const exited = new Promise((r) => worker.on('exit', r));
  worker.on('error', (e) => { bug ??= e; });
  const req = (method, p, body) => new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const r = http.request(base + p, { method, agent: false, headers: { 'Content-Type': 'application/json', ...(data ? { 'Content-Length': data.length } : {}) } },
      (res) => { const c = []; res.on('data', (x) => c.push(x)); res.on('end', () => resolve({ status: res.statusCode, doc: JSON.parse(Buffer.concat(c).toString() || 'null') })); });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
  const close = async () => {
    Atomics.store(flags, F_STOP, 1);
    Atomics.notify(flags, 0);
    await Promise.race([exited, sleep(2000).then(() => worker.terminate())]);
    proxy.stopped();
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
    port1.close();
  };
  return { req, close, get bug() { return bug; }, proxy };
}

// n dials (and n ?sync=1 dials) through one host: {toStatus, lab, sync} in ms per input, and what went wrong
async function httpSamples(opts, n = N) {
  const h = await httpHost(opts);
  const toStatus = [], lab = [], sync = [], bad = [];
  try {
    for (let t = performance.now(); h.proxy.status_seq === 0 && performance.now() - t < 5000;) await sleep(5);
    await sleep(50);                                   // the lab waiting in q.get
    for (let i = 1; i <= n; i++) {
      const since = h.proxy.status_seq;
      const t0 = performance.now();
      const post = await h.req('POST', '/api/input', { type: 'dial', id: 'main', detents: i });
      let after = since, doc = null;
      while (performance.now() - t0 < 10000) {
        const st = await h.req('GET', `/api/status?after=${after}`);
        after = st.doc.seq;
        if (st.doc.last?.input?.detents === i && st.doc.phase === 'running') { doc = st.doc; break; }
      }
      const t1 = performance.now();
      if (post.status !== 200 || !doc) { bad.push(`input ${i}: POST ${post.status}, status with it as last ${doc ? 'seen' : 'never seen'}`); continue; }
      toStatus.push(t1 - t0);
      lab.push(doc.last.latency_ms);
      const t2 = performance.now();
      const s = await h.req('POST', '/api/input?sync=1&timeout=10', { type: 'dial', id: 'main', detents: -i });
      if (s.status !== 200 || s.doc.result?.error !== null || s.doc.result?.record?.token !== `DIAL:main:${-i}`) bad.push(`sync input ${-i}: ${JSON.stringify(s)}`);
      sync.push(performance.now() - t2);
    }
  } finally { await h.close(); }
  if (h.bug) bad.push(`host: ${String(h.bug?.stack ?? h.bug).slice(0, 300)}`);
  return { toStatus, lab, sync, bad };
}

const fmt = (xs) => `median ${median(xs).toFixed(1)} ms, max ${Math.max(...xs).toFixed(1)} ms`;

export async function httpLatencyUnits() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const gates = (r) => ({ toStatus: median(r.toStatus) <= LIMIT_MS, lab: median(r.lab) <= LIMIT_MS, sync: median(r.sync) <= LIMIT_MS });

  const r = await httpSamples();
  ok(r.bad.length === 0 && r.toStatus.length === N, `HTTP: ${r.bad.join('; ')}`);
  const g = gates(r);
  ok(g.toStatus, `HTTP input to status: ${fmt(r.toStatus)} > ${LIMIT_MS} ms`);
  ok(g.lab && r.lab.every((x) => x >= 0), `HTTP lab latency_ms: ${fmt(r.lab)} (> ${LIMIT_MS} ms or negative)`);
  ok(g.sync, `HTTP ?sync=1 round trip: ${fmt(r.sync)} > ${LIMIT_MS} ms`);
  notes.push(`HTTP input to status ${fmt(r.toStatus)}; lab latency_ms ${fmt(r.lab)}; ?sync=1 ${fmt(r.sync)}`);

  // negative controls: [what, opts, the gates that must fail, the gates that must hold]
  for (const [what, opts, fire, hold] of [
    ['lab thread', { labDelayMs: INJECT_MS }, ['toStatus', 'lab', 'sync'], []],
    ['main thread', { mainDelayMs: INJECT_MS }, ['toStatus', 'sync'], ['lab']],
    ['router answer', { apiDelayMs: INJECT_MS }, ['toStatus', 'sync'], ['lab']],
  ]) {
    const n = await httpSamples(opts, N_CONTROL);
    const ng = gates(n);
    ok(n.bad.length === 0, `HTTP negative control (${what} +${INJECT_MS} ms): ${n.bad.join('; ')}`);
    ok(fire.every((k) => !ng[k]) && hold.every((k) => ng[k]),
      `HTTP negative control (${what} +${INJECT_MS} ms): gates ${JSON.stringify(ng)}, expected ${fire.join(', ')} to fail${hold.length ? ` and ${hold.join(', ')} to hold` : ''} (input to status ${fmt(n.toStatus)}, lab ${fmt(n.lab)}, sync ${fmt(n.sync)})`);
  }
  return { checks, bad, notes };
}

// ---- 2. the browser Worker's message path (web/worker.mjs in test/workershim.mjs)
export async function workerLatencyTests() {
  const bad = [], notes = [], skipped = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { bin } = fwPaths();
  if (!bin || !fs.existsSync(bin)) { skipped.push(`Worker latency: ${bin ?? 'set OM_BIN or OM_FW_DIR'} not found`); return { checks, bad, notes, skipped }; }
  const w = new Worker(new URL('./workershim.mjs', import.meta.url), { env: { ...process.env, OM_EMU_MODEL: 'E143' } });
  const seen = [];
  let wake = null;
  w.on('message', (m) => {
    if (m.type === 'frame') w.postMessage({ type: 'frame-ack', seq: m.seq });     // as the page acknowledges a drawn frame
    else if (m.type !== 'log') seen.push({ ...m, t: performance.now() });
    wake?.();
  });
  w.on('error', (e) => { seen.push({ type: 'thread-error', message: String(e?.stack ?? e) }); wake?.(); });
  const until = async (pred, ms) => {
    const end = performance.now() + ms;
    for (;;) {
      const x = seen.find(pred);
      if (x) return x;
      if (performance.now() > end) return null;
      await new Promise((r) => { wake = r; setTimeout(r, 50); });
    }
  };
  let id = 100;
  // n pause controls: {toStatus, toRes} in ms, and what went wrong
  const samples = async (n = N) => {
    const toStatus = [], toRes = [], errs = [];
    for (let i = 0; i < n; i++) {
      const k = seen.length, my = id++, t0 = performance.now();
      w.postMessage({ type: 'req', id: my, method: 'POST', path: '/api/input?sync=1&timeout=10', body: JSON.stringify({ type: 'control', op: 'pause' }), t_page: (performance.timeOrigin + performance.now()) / 1000 });
      const res = await until((x, j) => j >= k && x.type === 'res' && x.id === my, 10000);
      const st = seen.slice(k).find((x) => x.type === 'status');
      const doc = res ? JSON.parse(new TextDecoder().decode(res.body)) : null;
      if (!res || res.status !== 200 || doc?.result?.error !== null || doc?.result?.record?.token !== 'pause' || !st || st.t > res.t) {
        errs.push(`req ${my}: res ${res ? `${res.status} ${JSON.stringify(doc).slice(0, 160)}` : 'none'}, status ${st ? 'seen' : 'none'}`);
        continue;
      }
      toStatus.push(st.t - t0);
      toRes.push(res.t - t0);
    }
    return { toStatus, toRes, errs };
  };
  try {
    w.postMessage({ type: 'boot', binPath: bin, cache: false, args: { idle: 'off' } });
    const up = await until((m) => m.type === 'status' && m.doc.phase === 'running', 120000);
    ok(!!up, `Worker: the E143 .BIN did not reach running: ${JSON.stringify(seen.filter((m) => m.type !== 'status').slice(-3)).slice(0, 400)}`);
    if (up) {
      await sleep(200);
      const r = await samples();
      ok(r.errs.length === 0 && r.toRes.length === N, `Worker: ${r.errs.join('; ')}`);
      ok(median(r.toStatus) <= LIMIT_MS, `Worker req to status: ${fmt(r.toStatus)} > ${LIMIT_MS} ms`);
      ok(median(r.toRes) <= LIMIT_MS, `Worker req to res: ${fmt(r.toRes)} > ${LIMIT_MS} ms`);
      notes.push(`Worker req to status ${fmt(r.toStatus)}; req to res ${fmt(r.toRes)}`);
      for (const [what, delay] of [['into the Worker', { recv_ms: INJECT_MS }], ['out of the Worker', { post_ms: INJECT_MS }]]) {
        w.postMessage({ type: 'shim-delay', ...delay });
        const n = await samples(N_CONTROL);
        w.postMessage({ type: 'shim-delay', recv_ms: 0, post_ms: 0 });
        await sleep(INJECT_MS + 100);                 // the delayed messages drained
        ok(n.errs.length === 0 && median(n.toStatus) > LIMIT_MS && median(n.toRes) > LIMIT_MS,
          `Worker negative control (${what} +${INJECT_MS} ms): the gates must fail (req to status ${fmt(n.toStatus)}, req to res ${fmt(n.toRes)}; ${n.errs.join('; ')})`);
      }
    }
    const errs = seen.filter((m) => m.type === 'thread-error' || m.type === 'error');
    ok(errs.length === 0, `Worker thread: ${errs.map((m) => m.message).join('; ').slice(0, 400)}`);
  } finally {
    await w.terminate();
  }
  return { checks, bad, notes, skipped };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let failed = 0;
  for (const [label, f] of [['node host HTTP input-to-status latency', httpLatencyUnits], ['browser Worker message latency', workerLatencyTests]]) {
    const r = await f();
    console.log(`${label}: ${r.checks - r.bad.length}/${r.checks}`);
    r.notes.forEach((x) => console.log('   note:', x));
    (r.skipped ?? []).forEach((x) => console.log('   skipped:', x));
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exitCode = failed ? 1 : 0;
}
