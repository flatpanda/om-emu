#!/usr/bin/env node
// bin/test.mjs in n shards at once: each shard a `node emu/bin/test.mjs --shard i/n` process running its share of the
// blocks (test/testrun.mjs assign: a greedy bin-packing by test/blocktimes.json), its output (stdout and stderr in
// one file) printed back here in bin/test.mjs's own block order as the blocks complete. The last line is bin/test.mjs's:
// "all passed", or "FAILED (k)" with k the sum of the shards' failures, a shard that ended without its summary
// counted as one; the exit status 1 on a failure, as bin/test.mjs's. Before it, what this machine could not run (no
// caduceus-om3 checkout, a release absent from it, no Chrome), by block and reason; the last line is then "all passed;
// k not run". Same blocks, same checks: each block runs exactly once, in one shard.
//   node emu/bin/test-all.mjs [--jobs n] [--pool k] [--strict-skips] [--write-times] [--tests FILE]
//     --jobs n       shards (default: half the cores, at most 8)
//     --pool k       each shard's OM_TEST_JOBS, the child processes a block runs at once (default 4)
//     --strict-skips each part not run is a failure (testrun.mjs verdict)
//     --tests FILE   another file of blocks than bin/test.mjs (test/test_ledger.mjs: made-up ones)
//     --write-times  rewrite test/blocktimes.json with this run's block times (after a run with every shard whole)
// Each shard gets an OM_CHECK_OUT of its own. A timing line per shard goes to stderr at the end.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assign, blockNames, notRunIn, readTimes, verdict, MARK, TIMES_FILE } from '../test/testrun.mjs';

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i < 0 ? dflt : Number(argv[i + 1]); };
const cores = os.availableParallelism?.() ?? os.cpus().length;
const N = opt('--jobs', Math.max(1, Math.min(8, Math.floor(cores / 2))));
const POOL = opt('--pool', 4);
const writeTimes = argv.includes('--write-times'), strict = argv.includes('--strict-skips');
const known = argv.every((x, i) => ['--jobs', '--pool', '--tests', '--write-times', '--strict-skips'].includes(x) || ['--jobs', '--pool', '--tests'].includes(argv[i - 1]));
if (!known || !Number.isInteger(N) || N < 1 || !Number.isInteger(POOL) || POOL < 1) {
  console.error('usage: node emu/bin/test-all.mjs [--jobs n] [--pool k] [--strict-skips] [--write-times] [--tests FILE]');
  process.exit(2);
}

const TEST = argv.includes('--tests') ? path.resolve(argv[argv.indexOf('--tests') + 1]) : fileURLToPath(new URL('./test.mjs', import.meta.url));
const names = blockNames(fs.readFileSync(TEST, 'utf8'));
const { shards, load } = assign(names, N, readTimes());
const owner = new Array(names.length);
shards.forEach((s, k) => s.forEach((b) => { owner[b] = k; }));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-test-all-'));
const t0 = performance.now();

const runs = shards.map((_, k) => {
  const file = path.join(tmp, `shard-${k + 1}.out`), fd = fs.openSync(file, 'w');
  const env = { ...process.env, OM_TEST_JOBS: String(POOL), OM_CHECK_OUT: path.join(tmp, `check-${k + 1}`), OM_TEST_BLOCK_TIMES: path.join(tmp, `times-${k + 1}.tsv`) };
  if (process.env.OM_TEST_TIMES) env.OM_TEST_TIMES = `${process.env.OM_TEST_TIMES}.${k + 1}`;
  fs.mkdirSync(env.OM_CHECK_OUT);
  // its own process group, so that a stop here reaches the shard's children too
  const c = spawn(process.execPath, [TEST, '--shard', `${k + 1}/${N}`], { env, stdio: ['ignore', fd, fd], detached: true });
  fs.closeSync(fd);
  const run = { k, file, child: c, exit: null, secs: null };
  c.on('exit', (status, signal) => { run.exit = { status, signal }; run.secs = (performance.now() - t0) / 1000; });
  return run;
});
let stopping = false;
const stop = (sig) => {
  if (stopping) return;
  stopping = true;
  for (const r of runs) if (!r.exit) { try { process.kill(-r.child.pid, 'SIGTERM'); } catch { /* gone */ } }
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(sig === 'SIGINT' ? 130 : 143);
};
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));

// a shard's file: [prelude, {block index: text}, end text or null]; a block is whole when a later marker follows it
// or the shard has ended
function parse(run) {
  const text = fs.readFileSync(run.file, 'utf8');
  const parts = text.split(MARK);
  const prelude = parts[0], blocks = new Map();
  let end = null, last = null;
  for (const p of parts.slice(1)) {
    const nl = p.indexOf('\n'), head = p.slice(0, nl), body = p.slice(nl + 1);
    const m = /^block (\d+)$/.exec(head);
    if (m) { last = Number(m[1]); blocks.set(last, body); } else if (head === 'end') end = body;
  }
  return { prelude, blocks, end, last, preludeWhole: parts.length > 1 || run.exit !== null };
}

let next = 0, preludesDone = false;
const write = (s) => { if (s) process.stdout.write(s.endsWith('\n') ? s : s + '\n'); };
function flush(final) {
  const parsed = runs.map(parse);
  if (!preludesDone) {
    if (!parsed.every((p) => p.preludeWhole)) return parsed;
    parsed.forEach((p) => write(p.prelude));
    preludesDone = true;
  }
  while (next < names.length) {
    const run = runs[owner[next]], p = parsed[owner[next]];
    const whole = p.blocks.has(next) && (p.last !== next || p.end !== null || run.exit !== null);
    if (!whole) {
      if (!final) break;
      write(`test-all: block "${names[next]}" not run: shard ${owner[next] + 1}/${N} ended before it`);
      next++;
      continue;
    }
    write(p.blocks.get(next));
    next++;
  }
  return parsed;
}
const timer = setInterval(() => flush(false), 1000);
await Promise.all(runs.map((r) => new Promise((done) => { if (r.exit) done(); else r.child.on('exit', () => done()); })));
clearInterval(timer);
const parsed = flush(true);

let failed = 0;
const notes = [];
for (const [k, p] of parsed.entries()) {
  const run = runs[k], lines = (p.end ?? '').trimEnd().split('\n').filter(Boolean);
  const summary = lines.at(-1) ?? '';
  const m = /^FAILED \((\d+)\)$/.exec(summary);
  lines.slice(0, -1).forEach((l) => write(l));               // the block checks' lines (test/testrun.mjs end)
  if (p.end === null || (!m && !/^all passed(; \d+ not run)?$/.test(summary))) {
    failed++;
    write(`test-all: shard ${k + 1}/${N} ended without its summary (exit status ${run.exit.status}, signal ${run.exit.signal})`);
  } else if (m) failed += Number(m[1]);
  else if (run.exit.status !== 0) { failed++; write(`test-all: shard ${k + 1}/${N} passed but exited with status ${run.exit.status}`); }
  notes.push(`shard ${k + 1}: ${shards[k].length} blocks, ${run.secs.toFixed(0)} s (estimate ${load[k].toFixed(0)} s)`);
}
const wall = (performance.now() - t0) / 1000;
console.error(`test-all: ${N} shards, pool ${POOL}, ${wall.toFixed(0)} s wall; ${notes.join('; ')}`);

if (writeTimes) {
  if (failed || parsed.some((p) => p.end === null)) console.error('test-all: --write-times: not written, the run did not pass whole');
  else {
    const t = {};
    for (const k of runs.keys()) {
      for (const line of fs.readFileSync(path.join(tmp, `times-${k + 1}.tsv`), 'utf8').split('\n').filter(Boolean)) {
        const [name, secs] = line.split('\t');
        t[name] = Number(secs);
      }
    }
    const table = Object.fromEntries(names.filter((x) => x in t).map((x) => [x, t[x]]));
    fs.writeFileSync(TIMES_FILE, JSON.stringify(table, null, 1) + '\n');
    console.error(`test-all: ${Object.keys(table).length} block times written to ${path.relative(process.cwd(), TIMES_FILE.pathname)}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
const rows = parsed.flatMap((p) => [...p.blocks].flatMap(([k, text]) => notRunIn(text, names[k]))).sort((a, b) => names.indexOf(a.block) - names.indexOf(b.block));
process.exit(verdict(failed, { rows, strict }));
