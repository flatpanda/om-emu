// The --jobs pool of check_menu and check_nav: worker_threads running the check's own module (url) with workerData
// {entry} and the process env plus env, one job at a time each. Yields each job's [value, stdout, stderr, guard] in
// job order (jobs[k] = [_, name, args], sent and received as checks/lib/wire.mjs encodes them); a worker that dies
// before its job returns is a SystemExit, a worker's uncaught error an Error.
import { Worker } from 'node:worker_threads';
import { SystemExit } from './env.mjs';
import { encode, decode } from './wire.mjs';

export async function* poolMap(jobs, workers, { url, entry, env = {} }) {
  const n = Math.min(workers, jobs.length);
  const pending = new Map();
  let next = 0;
  const results = jobs.map(() => { let resolve; const p = new Promise((r) => { resolve = r; }); return { p, resolve }; });
  const pool = [];
  const dispatch = (w) => {
    if (next >= jobs.length) { w.terminate(); return; }
    const k = next++;
    pending.set(w, k);
    w.postMessage({ k, job: encode(jobs[k]) });
  };
  for (let i = 0; i < n; i++) {
    const w = new Worker(new URL(url), { env: { ...process.env, ...env }, workerData: { entry }, stdout: false, stderr: false });
    w.on('message', (m) => { results[m.k].resolve(m); pending.delete(w); dispatch(w); });
    w.on('error', (e) => { for (const k of [...pending.values()]) results[k].resolve({ k, crash: String(e?.stack ?? e) }); pending.delete(w); });
    w.on('exit', (code) => { if (pending.has(w)) { const k = pending.get(w); pending.delete(w); results[k].resolve({ k, died: code }); } });
    pool.push(w);
    dispatch(w);
  }
  try {
    for (let k = 0; k < jobs.length; k++) {
      const m = await results[k].p;
      if (m.died !== undefined) {
        const first = jobs[k][2][0];
        throw new SystemExit(`FAILED: a --jobs worker process died before job ${jobs[k][1]} ${Array.isArray(first) ? first[0] : first} returned (exit ${m.died})`);
      }
      if (m.crash !== undefined) throw new Error(`--jobs worker: ${m.crash}`);
      yield [decode(m.value), m.out, m.err, m.guard];
    }
  } finally { for (const w of pool) w.terminate(); }
}
