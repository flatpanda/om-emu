#!/usr/bin/env node
// bin/test.mjs's blocks, n at once: each block a `node emu/bin/test.mjs --block K` process of its own, the longest first
// by test/blocktimes.json (test/testrun.mjs queue), the next one started as soon as one ends. A block's output (stdout
// and stderr in one file) is printed here in bin/test.mjs's own block order as the blocks complete. The last line is
// bin/test.mjs's: "all passed", or "FAILED (k)" with k the sum of the blocks' failures, a block that ended without its
// summary counted as one; the exit status 1 on a failure, as bin/test.mjs's. Before it, what this machine could not run
// (no caduceus-om3 checkout, a release absent from it, no Chrome), by block and reason; the last line is then "all
// passed; k not run". Same blocks, same checks: each block runs exactly once.
//   node emu/bin/test-all.mjs [--jobs n] [--pool k] [--strict-skips] [--write-times] [--tests FILE]
//     --jobs n       blocks at once (default: half the cores, at most 8)
//     --pool k       each block's OM_TEST_JOBS, the child processes it runs at once (default 4)
//     --strict-skips each part not run is a failure (testrun.mjs verdict)
//     --tests FILE   another file of blocks than bin/test.mjs (test/test_ledger.mjs: made-up ones)
//     --write-times  rewrite test/blocktimes.json with this run's block times (after a run that passed)
// Each block gets an OM_CHECK_OUT of its own. The wall time, the blocks' sum and the last ones to end go to stderr.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { blockNames, notRunIn, queue, verdict, MARK, TIMES_FILE } from '../test/testrun.mjs';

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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-test-all-'));
const t0 = performance.now(), since = () => (performance.now() - t0) / 1000;

// one block's process; its record {k, child, start, secs, exit}, and once it has ended {text, end}: the block's output
// (null: the process ended before it) and its last lines (null: it ended without them)
const runs = new Array(names.length).fill(null);
function start(k, done) {
  const file = path.join(tmp, `block-${k}.out`), fd = fs.openSync(file, 'w');
  const env = { ...process.env, OM_TEST_JOBS: String(POOL), OM_CHECK_OUT: path.join(tmp, `check-${k}`), OM_TEST_BLOCK_TIMES: path.join(tmp, `times-${k}.tsv`) };
  if (process.env.OM_TEST_TIMES) env.OM_TEST_TIMES = path.join(tmp, `lines-${k}.tsv`);
  fs.mkdirSync(env.OM_CHECK_OUT);
  // its own process group, so that a stop here reaches the block's children too
  const child = spawn(process.execPath, [TEST, '--block', String(k)], { env, stdio: ['ignore', fd, fd], detached: true });
  fs.closeSync(fd);
  const run = runs[k] = { k, child, start: since(), secs: null, exit: null, text: null, end: null };
  const ended = (status, signal) => {
    if (run.exit) return;
    run.exit = { status, signal };
    run.secs = since() - run.start;
    const [prelude, block, end] = fs.readFileSync(file, 'utf8').split(MARK), body = (p) => p.slice(p.indexOf('\n') + 1);
    if (block !== undefined) run.text = prelude + body(block); else run.prelude = prelude;
    if (end !== undefined) run.end = body(end);
    fs.rmSync(env.OM_CHECK_OUT, { recursive: true, force: true });
    done();
  };
  child.on('error', (e) => { fs.appendFileSync(file, String(e)); ended(null, null); });
  child.on('exit', ended);
}
let stopping = false;
const stop = (sig) => {
  if (stopping) return;
  stopping = true;
  for (const r of runs) if (r && !r.exit && r.child.pid) { try { process.kill(-r.child.pid, 'SIGTERM'); } catch { /* gone */ } }
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(sig === 'SIGINT' ? 130 : 143);
};
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));

const write = (s) => { if (s) process.stdout.write(s.endsWith('\n') ? s : s + '\n'); };
let next = 0, failed = 0;
function flush() {
  for (; next < names.length && runs[next]?.exit; next++) {
    const r = runs[next], lines = (r.end ?? '').trimEnd().split('\n').filter(Boolean), summary = lines.at(-1) ?? '';
    const m = /^FAILED \((\d+)\)$/.exec(summary), how = `(exit status ${r.exit.status}, signal ${r.exit.signal})`;
    if (r.text === null) { failed++; write(r.prelude); write(`test-all: block "${names[next]}" not run: its process ended before it ${how}`); continue; }
    write(r.text);
    lines.slice(0, -1).forEach((l) => write(l));               // the block checks' lines (test/testrun.mjs end)
    if (r.end === null || (!m && !/^all passed(; \d+ not run)?$/.test(summary))) {
      failed++;
      write(`test-all: block "${names[next]}" ended without its summary ${how}`);
    } else if (m) failed += Number(m[1]);
    else if (r.exit.status !== 0) { failed++; write(`test-all: block "${names[next]}" passed but exited with status ${r.exit.status}`); }
  }
}
const todo = queue(names).map(([k]) => k);
await Promise.all(Array.from({ length: N }, async () => {
  while (todo.length) {
    const k = todo.shift();
    await new Promise((done) => start(k, done));
    flush();
  }
}));

const wall = since(), say = (r) => `${names[r.k]} ${r.secs.toFixed(0)} s, ended at ${(r.start + r.secs).toFixed(0)}`;
const last = [...runs].sort((a, b) => b.start + b.secs - a.start - a.secs).slice(0, 3);
console.error(`test-all: ${names.length} blocks, ${N} at once, pool ${POOL}, ${wall.toFixed(0)} s wall, the blocks' sum ${runs.reduce((a, r) => a + r.secs, 0).toFixed(0)} s; the last to end: ${last.map(say).join('; ')}`);
if (process.env.OM_TEST_TIMES) fs.writeFileSync(process.env.OM_TEST_TIMES, runs.map((r) => { try { return fs.readFileSync(path.join(tmp, `lines-${r.k}.tsv`), 'utf8'); } catch { return ''; } }).join(''));

if (writeTimes) {
  if (failed) console.error('test-all: --write-times: not written, the run did not pass whole');
  else {
    const t = {};
    for (const k of runs.keys()) {
      for (const line of fs.readFileSync(path.join(tmp, `times-${k}.tsv`), 'utf8').split('\n').filter(Boolean)) {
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
const rows = runs.flatMap((r) => notRunIn(r.text ?? '', names[r.k]));
process.exit(verdict(failed, { rows, strict }));
