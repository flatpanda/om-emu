#!/usr/bin/env node
// bin/test.mjs's blocks, n at once: each block a `node emu/bin/test.mjs --block K` process of its own, the longest first
// by test/blocktimes.json (test/testrun.mjs queue), the next one started as soon as one ends. A block's output (stdout
// and stderr in one file) is printed here in bin/test.mjs's own block order as the blocks complete. The last line is
// bin/test.mjs's: "all passed", or "FAILED (k)" with k the sum of the blocks' failures, a block that ended without its
// summary counted as one; the exit status 1 on a failure, as bin/test.mjs's. Before it, what this machine could not run
// (no caduceus-om3 checkout, a release absent from it, no Chrome), by block and reason; the last line is then "all
// passed; k not run". Same blocks, same checks: each block runs exactly once.
//   node emu/bin/test-all.mjs [--jobs n] [--pool k] [--strict-skips] [--write-times] [--tests FILE]
//                             [--changed [BASE] [--dry]] [--record] [--progress s]
//     --jobs n       blocks at once (default: half the cores, at most 8)
//     --pool k       each block's OM_TEST_JOBS, the child processes it runs at once (default 4); the tests with their own
//                    number (OWN_JOBS) run no more than k either, unless their variable is set. So about
//                    jobs x (pool + 1) processes are busy at once at the most, a block's own beside its children
//     --strict-skips each part not run is a failure (testrun.mjs verdict)
//     --tests FILE   another file of blocks than bin/test.mjs (test/test_ledger.mjs: made-up ones)
//     --changed [BASE]  only the blocks that a change needs, by the record of what each block ran (test/changed.mjs: how
//                    it chooses, and what it can miss), and those that always run; the last line says how many were left
//                    out. The change is what differs from the tree the record was made of; with BASE (a commit whose
//                    whole suite passed) what differs from that commit. The whole suite stays the gate before a push
//     --dry          with --changed: name the blocks, the reason of each, and run none
//     --record       make the record, test/blockcode.json: every block under V8's coverage. With --changed: the record
//                    of the blocks that ran is renewed, the others' kept. A block that failed leaves the record.
//                    OM_TEST_DIGESTS=DIR keeps what each block ran there as DIR/K.json, with its processes
//     --progress s   seconds between two lines on stderr while the blocks run (default 30; 0: none): how many blocks are
//                    done, running and failed so far, and the one that runs longest. A block that failed is named there
//                    as it ends
//     --write-times  rewrite test/blocktimes.json with this run's block times (after a run that passed)
// Each block gets an OM_CHECK_OUT of its own. The wall time, the blocks' sum and the last ones to end go to stderr.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { blockNames, notRunIn, queue, readTimes, verdict, MARK, TIMES_FILE } from '../test/testrun.mjs';
import { changedBlocks, indexOf, makeRecord, readRecord, recordText, workTree, RECORD_FILE, REPO } from '../test/changed.mjs';

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(name); return i < 0 ? dflt : Number(argv[i + 1]); };
const cores = os.availableParallelism?.() ?? os.cpus().length;
const N = opt('--jobs', Math.max(1, Math.min(8, Math.floor(cores / 2))));
const POOL = opt('--pool', 4), PROGRESS = opt('--progress', 30);
const writeTimes = argv.includes('--write-times'), strict = argv.includes('--strict-skips');
const recording = argv.includes('--record'), changed = argv.indexOf('--changed'), dry = argv.includes('--dry');
const BASE = changed >= 0 && argv[changed + 1] !== undefined && !argv[changed + 1].startsWith('--') ? argv[changed + 1] : null;
const known = argv.every((x, i) => ['--jobs', '--pool', '--tests', '--write-times', '--strict-skips', '--record', '--changed', '--dry', '--progress'].includes(x) || ['--jobs', '--pool', '--tests', '--progress'].includes(argv[i - 1]) || (BASE !== null && i === changed + 1));
const why = !Number.isInteger(N) || N < 1 || !Number.isInteger(POOL) || POOL < 1 ? '--jobs and --pool take a whole number from 1' : !(PROGRESS >= 0) ? '--progress takes seconds' : dry && changed < 0 ? '--dry goes with --changed'
  : writeTimes && changed >= 0 ? '--write-times is of the whole suite, not of --changed' : recording && BASE !== null ? '--record goes with --changed without BASE: the record\'s own blocks must be those left out'
    : recording && dry ? '--dry records nothing' : (recording || changed >= 0) && argv.includes('--tests') ? '--record and --changed are of bin/test.mjs' : null;
if (!known || why) {
  if (known) console.error(`test-all.mjs: ${why}`);
  console.error('usage: node emu/bin/test-all.mjs [--jobs n] [--pool k] [--strict-skips] [--write-times] [--tests FILE] [--changed [BASE] [--dry]] [--record] [--progress s]');
  process.exit(2);
}

const TEST = argv.includes('--tests') ? path.resolve(argv[argv.indexOf('--tests') + 1]) : fileURLToPath(new URL('./test.mjs', import.meta.url));
const names = blockNames(fs.readFileSync(TEST, 'utf8'));
// the blocks that run, by index: all, or those --changed takes
let mine = names.map((_, k) => k);
if (changed >= 0) {
  let r;
  try { r = await changedBlocks({ base: BASE, names, times: readTimes() }); } catch (e) { console.error(`test-all.mjs --changed: ${e.message.split('\n')[0]} (the record: node emu/bin/test-all.mjs --record)`); process.exit(2); }
  mine = mine.filter((k) => r.blocks.has(names[k]));
  const times = readTimes(), secs = (l) => l.reduce((a, k) => a + (times[names[k]] ?? 0), 0).toFixed(0), always = mine.filter((k) => r.blocks.get(names[k]).startsWith('always: '));
  if (dry) for (const k of mine) console.log(`${names[k]}: ${r.blocks.get(names[k])}`);
  const say = (what, l) => { if (l.length) console.log(`--changed: ${what} (${l.length}): ${l.slice(0, 12).join(', ')}${l.length > 12 ? ', ...' : ''}`); };
  say(`the files that differ from ${BASE ?? "the record's"}`, r.changed);
  say('no block reads', r.unread);
  say('no block ran', r.never);
  console.log(`--changed: ${mine.length} of ${names.length} blocks, ${secs(mine)} of ${secs(names.map((_, k) => k))} s by test/blocktimes.json; ${always.length} of them (${secs(always)} s) always run`);
  if (dry) process.exit(0);
}
const left = names.length - mine.length;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-test-all-'));
// --record: the coverage of the blocks that run now (some GB, so not in a temporary directory in memory), each made
// small as soon as its block has ended
const cover = recording ? path.join(REPO, 'emu/out', `coverage-${process.pid}`) : null, digests = new Map();
let tree = null;
if (recording) {
  tree = workTree();
  tree.files.forEach(tree.id);                              // read now, before the first block runs
  fs.mkdirSync(cover, { recursive: true });
  fs.writeFileSync(path.join(cover, 'index.json'), JSON.stringify(indexOf(tree)));
}
// the tests that take their number of children from a variable of their own, and their defaults
const OWN_JOBS = { OM_CADUCEUS_JOBS: 3, OM_STRICT_JOBS: 4, OM_FIELDFAIL_JOBS: 3 };
const HOOK = fileURLToPath(new URL('../test/coverhook.cjs', import.meta.url));
const t0 = performance.now(), since = () => (performance.now() - t0) / 1000;

// one block's process; its record {k, child, start, secs, exit}, and once it has ended {text, end}: the block's output
// (null: the process ended before it) and its last lines (null: it ended without them)
const runs = new Array(names.length).fill(null);
function start(k, done) {
  const file = path.join(tmp, `block-${k}.out`), fd = fs.openSync(file, 'w');
  const env = { ...process.env, OM_TEST_JOBS: String(POOL), OM_CHECK_OUT: path.join(tmp, `check-${k}`), OM_TEST_BLOCK_TIMES: path.join(tmp, `times-${k}.tsv`) };
  for (const [name, n] of Object.entries(OWN_JOBS)) env[name] ||= String(Math.min(n, POOL));
  if (process.env.OM_TEST_TIMES) env.OM_TEST_TIMES = path.join(tmp, `lines-${k}.tsv`);
  fs.mkdirSync(env.OM_CHECK_OUT);
  const cov = recording ? path.join(cover, String(k)) : null;
  if (cov) { fs.mkdirSync(cov); env.NODE_V8_COVERAGE = cov; env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --require=${JSON.stringify(HOOK)}`.trim(); }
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
    if (status !== 0) console.error(`test-all: block "${names[k]}" failed (exit status ${status}, signal ${signal})`);
    fs.rmSync(env.OM_CHECK_OUT, { recursive: true, force: true });
    if (cov) digestBlock(k, cov, done); else done();
  };
  child.on('error', (e) => { fs.appendFileSync(file, String(e)); ended(null, null); });
  child.on('exit', ended);
}
// what a block's processes ran, for the record; null when it did not pass or they left nothing to read
function digestBlock(k, dir, done) {
  const r = runs[k], out = path.join(cover, `${k}.json`), fd = fs.openSync(out, 'w');
  const c = spawn(process.execPath, [fileURLToPath(new URL('../test/changed.mjs', import.meta.url)), '--digest', dir, path.join(cover, 'index.json')], { stdio: ['ignore', fd, 'inherit'] });
  fs.closeSync(fd);
  c.on('close', (status) => {
    digests.set(names[k], status === 0 && r.exit.status === 0 ? { ...JSON.parse(fs.readFileSync(out, 'utf8')), not_run: notRunIn(r.text ?? '').length } : null);
    if (process.env.OM_TEST_DIGESTS && status === 0) fs.copyFileSync(out, path.join(process.env.OM_TEST_DIGESTS, `${k}.json`));
    fs.rmSync(dir, { recursive: true, force: true });
    done();
  });
}
// The blocks run in sessions of their own, which neither a signal to this process nor its terminal's hangup reaches: every
// way this process ends stops those still running. Node ends on SIGTERM and SIGHUP without 'exit' unless they are handled
let stopped = false;
const stop = () => {
  if (stopped) return;
  stopped = true;
  for (const r of runs) if (r && !r.exit && r.child.pid) { try { process.kill(-r.child.pid, 'SIGTERM'); } catch { /* gone */ } }
  // (a block may still write there while it ends)
  for (const dir of [tmp, cover]) if (dir) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
};
process.on('exit', stop);
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { stop(); process.exit(code); });

const write = (s) => { if (s) process.stdout.write(s.endsWith('\n') ? s : s + '\n'); };
let next = 0, failed = 0;
function flush() {
  for (; next < mine.length && runs[mine[next]]?.exit; next++) {
    const r = runs[mine[next]], lines = (r.end ?? '').trimEnd().split('\n').filter(Boolean), summary = lines.at(-1) ?? '';
    const m = /^FAILED \((\d+)\)$/.exec(summary), how = `(exit status ${r.exit.status}, signal ${r.exit.signal})`;
    if (r.text === null) { failed++; write(r.prelude); write(`test-all: block "${names[r.k]}" not run: its process ended before it ${how}`); continue; }
    write(r.text);
    lines.slice(0, -1).forEach((l) => write(l));               // the block checks' lines (test/testrun.mjs end)
    if (r.end === null || (!m && !/^all passed(; \d+ not run)?$/.test(summary))) {
      failed++;
      write(`test-all: block "${names[r.k]}" ended without its summary ${how}`);
    } else if (m) failed += Number(m[1]);
    else if (r.exit.status !== 0) { failed++; write(`test-all: block "${names[r.k]}" passed but exited with status ${r.exit.status}`); }
  }
}
// the progress line (--progress)
const tell = PROGRESS === 0 ? null : setInterval(() => {
  const begun = runs.filter(Boolean), ended = begun.filter((r) => r.exit), on = begun.filter((r) => !r.exit).sort((a, b) => a.start - b.start), s = (t) => (since() - t).toFixed(0);
  console.error(`test-all: ${s(0)} s: ${ended.length} of ${mine.length} blocks done, ${on.length} running, ${ended.filter((r) => r.exit.status !== 0).length} failed${on.length ? `; the longest running: ${names[on[0].k]}, ${s(on[0].start)} s` : ''}`);
}, 1000 * PROGRESS);
const todo = queue(names).map(([k]) => k).filter((k) => mine.includes(k));
await Promise.all(Array.from({ length: N }, async () => {
  while (todo.length) {
    const k = todo.shift();
    await new Promise((done) => start(k, done));
    flush();
  }
}));
clearInterval(tell);

const wall = since(), say = (r) => `${names[r.k]} ${r.secs.toFixed(0)} s, ended at ${(r.start + r.secs).toFixed(0)}`;
const ran = mine.map((k) => runs[k]), last = [...ran].sort((a, b) => b.start + b.secs - a.start - a.secs).slice(0, 3);
console.error(`test-all: ${mine.length} blocks, ${N} at once, pool ${POOL}, ${wall.toFixed(0)} s wall, the blocks' sum ${ran.reduce((a, r) => a + r.secs, 0).toFixed(0)} s; the last to end: ${last.map(say).join('; ')}`);
if (process.env.OM_TEST_TIMES) fs.writeFileSync(process.env.OM_TEST_TIMES, ran.map((r) => { try { return fs.readFileSync(path.join(tmp, `lines-${r.k}.tsv`), 'utf8'); } catch { return ''; } }).join(''));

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
    console.error(`test-all: ${Object.keys(table).length} block times written to ${path.relative(process.cwd(), fileURLToPath(TIMES_FILE))}`);
  }
}
if (recording) {
  const after = workTree(), moved = [...new Set([...tree.files, ...after.files])].filter((f) => tree.id(f) !== after.id(f));
  if (moved.length) { failed++; console.log(`test-all: --record: not written, changed while the blocks ran: ${moved.join(', ')}`); }
  else {
    const old = changed >= 0 ? readRecord(fs.readFileSync(RECORD_FILE, 'utf8')) : null, rec = makeRecord(names, digests, tree, old);
    fs.writeFileSync(RECORD_FILE, recordText(rec));
    const out = [...digests].filter(([, d]) => !d).map(([b]) => b);
    console.error(`test-all: the record of ${rec.blocks.length} blocks written to ${path.relative(process.cwd(), fileURLToPath(RECORD_FILE))}, ${digests.size} of them of this run${out.length ? `; without those that failed: ${out.join(', ')}` : ''}`);
  }
  fs.rmSync(cover, { recursive: true, force: true });
}
fs.rmSync(tmp, { recursive: true, force: true });
const rows = ran.flatMap((r) => notRunIn(r.text ?? '', names[r.k]));
process.exit(verdict(failed, { rows, strict, left: changed >= 0 ? `${left} of ${names.length} blocks left out by --changed` : null }));
