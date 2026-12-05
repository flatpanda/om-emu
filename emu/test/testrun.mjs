// bin/test.mjs's blocks and its child processes, for bin/test-all.mjs's shards:
//   spawnPool   spawnSync's result as a promise, at most OM_TEST_JOBS children of this process at once (default 8),
//               each with an OM_CHECK_OUT of its own (a temporary directory removed after), so that two bodies' runs
//               of one test module never share a check output directory
//   blockNames  the names of bin/test.mjs's blocks, in file order: each block is `if (take("name")) {` at the
//               start of a line, its name unique
//   assign      the blocks of each of n shards: a greedy bin-packing (the longest first, onto the shard with the
//               least so far) by the times of test/blocktimes.json, BLOCK_TIME_DEFAULT seconds for a block not in it
//   shardGate   take(name) for bin/test.mjs: true when the block runs here (always without --shard i/n); under
//               --shard a marker line before each block it runs, and end() writes the end marker before the summary
// Under OM_TEST_BLOCK_TIMES=path, each block's wall time is appended to path as "name<TAB>seconds" (the table's
// source: bin/test-all.mjs --write-times).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const JOBS = Math.max(1, Number(process.env.OM_TEST_JOBS) || 8);
export const BLOCK_TIME_DEFAULT = 30;
export const MARK = '\x1eom-emu-test ';
export const TIMES_FILE = new URL('./blocktimes.json', import.meta.url);

let running = 0;
const waiting = [];
export async function spawnPool(cmd, args, { env = process.env, cwd } = {}) {
  if (running < JOBS) running++;
  else await new Promise((go) => waiting.push(go));            // the slot is handed over by the child that ends
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-testpool-'));
  try {
    return await new Promise((done) => {
      const c = spawn(cmd, args, { env: { ...env, OM_CHECK_OUT: out }, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      c.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
      c.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
      c.on('error', (error) => done({ status: null, signal: null, stdout, stderr: stderr + String(error), error }));
      c.on('close', (status, signal) => done({ status, signal, stdout, stderr }));
    });
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
    const next = waiting.shift();
    if (next) next(); else running--;
  }
}

export function blockNames(src) {
  return [...src.matchAll(/^\s*if \(take\("([^"]+)"\)\) \{$/gm)].map((m) => m[1]);
}

export function readTimes() {
  try { return JSON.parse(fs.readFileSync(TIMES_FILE, 'utf8')); } catch { return {}; }
}

// [[block index, ...] per shard]; deterministic: ties by file order, then by the lowest shard
export function assign(names, n, times = readTimes()) {
  const w = names.map((x, i) => [i, typeof times[x] === 'number' ? times[x] : BLOCK_TIME_DEFAULT]);
  w.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const load = new Array(n).fill(0), shards = Array.from({ length: n }, () => []);
  for (const [i, t] of w) {
    let k = 0;
    for (let j = 1; j < n; j++) if (load[j] < load[k]) k = j;
    load[k] += t;
    shards[k].push(i);
  }
  shards.forEach((s) => s.sort((a, b) => a - b));
  return { shards, load };
}

export function parseShard(argv) {
  const at = argv.indexOf('--shard');
  if (at < 0) return null;
  const m = /^(\d+)\/(\d+)$/.exec(argv[at + 1] ?? '');
  if (!m || +m[1] < 1 || +m[1] > +m[2]) throw new Error(`--shard i/n: 1 <= i <= n (got ${argv[at + 1]})`);
  return { i: +m[1], n: +m[2] };
}

export function shardGate(file, argv = process.argv) {
  const shard = parseShard(argv);
  const names = blockNames(fs.readFileSync(file, 'utf8'));
  const mine = shard ? new Set(assign(names, shard.n).shards[shard.i - 1]) : null;
  const timesOut = process.env.OM_TEST_BLOCK_TIMES || null;
  if (timesOut) fs.writeFileSync(timesOut, '');
  const seen = [];
  let open = null;
  const close = () => {
    if (open && timesOut) fs.appendFileSync(timesOut, `${open.name}\t${((performance.now() - open.t) / 1000).toFixed(1)}\n`);
    open = null;
  };
  return {
    shard,
    take(name) {
      close();
      const k = seen.length;
      seen.push(name);
      if (mine && !mine.has(k)) return false;
      if (shard) process.stdout.write(`${MARK}block ${k}\n`);
      open = { name, t: performance.now() };
      return true;
    },
    // the blocks' own consistency, as failures: the names are unique and every one was reached, in order
    end() {
      close();
      const bad = [];
      const dup = names.filter((x, i) => names.indexOf(x) !== i);
      if (dup.length) bad.push(`blocks named twice: ${[...new Set(dup)].join(', ')}`);
      if (seen.length !== names.length || seen.some((x, i) => x !== names[i])) bad.push(`blocks reached ${seen.length} of ${names.length} (the take("...") lines of bin/test.mjs)`);
      if (shard) process.stdout.write(`${MARK}end\n`);
      return bad;
    },
  };
}
