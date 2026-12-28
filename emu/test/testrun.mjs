// bin/test.mjs's blocks and its child processes, for bin/test-all.mjs and for shards:
//   spawnPool   spawnSync's result as a promise, at most OM_TEST_JOBS children of this process at once (default 8),
//               each with an OM_CHECK_OUT of its own (a temporary directory removed after), so that two bodies' runs
//               of one test module never share a check output directory; timeout: SIGTERM after so many ms; a child
//               killed by a signal has that as the last line of its stderr
//   childLines  what a block prints of a child that failed: every line of it but the marked ones (notRun, which the
//               block prints itself). Not the indented lines alone: node prints an uncaught error's message at column
//               0 and only its stack indented. None for a child that passed
//   childSaid   a child's whole output, as text: its stdout, and when it failed that it did, with its stderr's end
//   blockNames  the names of bin/test.mjs's blocks, in file order: each block is `if (take("name")) {` at the
//               start of a line, its name unique
//   queue       the blocks in the order bin/test-all.mjs starts them: the longest first, by the same times as assign
//   assign      the blocks of each of n shards: a greedy bin-packing (the longest first, onto the shard with the
//               least so far) by the times of test/blocktimes.json, BLOCK_TIME_DEFAULT seconds for a block not in it
//   shardGate   take(name) for bin/test.mjs: true when the block runs here (always without --shard i/n); under
//               --shard a marker line before each block it runs, and end() writes the end marker before the summary;
//               --block K (from 0) the same for the one block, one process of bin/test-all.mjs;
//               --only TEXT runs only the blocks whose name holds TEXT; left: how many others there are, for verdict
//   notRun      a part of a block that this machine cannot run (no checkout, no .BIN, no Chrome), as one marked line
//               `   NOT RUN <name> -- <why>`; never: true for what nobody can supply (a build never published),
//               `   NEVER RUN ...`. A test module run as a child prints the same line: spawnPool finds it in the
//               child's standard output, whether or not the block prints the rest of it
//   partNamed   refuses, exit 2, a part that a test module run by hand is asked for and does not have: it would run
//               nothing and exit 0, and pass (a renamed part, a typo in bin/test.mjs's list)
//   partOf      a long block's work in n parts, each a block of its own named `<what>, i of n`: every n-th item of its
//               list from the i-th on, so each item is in one part; end() fails when a part of a name has no block
//   verdict     the last lines: the ledger of what did not run, by block and reason, then `all passed`,
//               `all passed; k not run` or `FAILED (n)`; under --strict-skips each NOT RUN counts as a failure (a
//               NEVER RUN does not: no machine could pass). left: what --only or test-all --changed left out, at the
//               line's end; not counted, as it was asked for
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

// ---- what did not run
const SEP = ' -- ', MARKED = /^ {3}(NOT|NEVER) RUN (.+?) -- (.+)$/gm;
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const ledger = [], heard = [];                 // this process's rows {block, name, why, never}; the children's, not yet printed
let block = null;                              // the block that runs (shardGate take)
const has = (rows, r) => rows.some((x) => x.block === r.block && x.name === r.name && x.why === r.why);
export function notRun(name, why, { never = false } = {}) {
  const r = { block, name: flat(name), why: flat(why), never };
  if (has(ledger, r)) return;
  ledger.push(r);
  console.log(`   ${never ? 'NEVER' : 'NOT'} RUN ${r.name}${SEP}${r.why}`);
}
// the marked lines of a text, as rows of the block named (each once)
export function notRunIn(text, of = null) {
  const rows = [];
  for (const m of text.matchAll(MARKED)) {
    const r = { block: of, name: m[2], why: m[3], never: m[1] === 'NEVER' };
    if (!has(rows, r)) rows.push(r);
  }
  return rows;
}
// which: the part or parts asked for (null or undefined: none was); names: the module's own
export function partNamed(which, names) {
  const odd = [which ?? []].flat().filter((x) => !names.includes(x));
  if (!odd.length) return;
  console.error(`${path.basename(process.argv[1])}: ${odd.join(', ')}: not ${names.join(', ')}`);
  process.exit(2);
}
export const isNotRun = (line) => /^\s*(NOT|NEVER) RUN .+ -- /.test(line);
const hear = () => { for (const r of heard.splice(0)) notRun(r.name, r.why, r); };
export function ledgerLines(rows) {
  const out = [];
  for (const [never, head] of [[false, 'not run'], [true, 'never run, on any machine']]) {
    const of = rows.filter((r) => r.never === never), groups = new Map();
    if (!of.length) continue;
    out.push(`${head} (${of.length}):`);
    for (const r of of) {
      const k = JSON.stringify([r.block, r.why]);
      if (!groups.has(k)) groups.set(k, { ...r, names: [] });
      groups.get(k).names.push(r.name);
    }
    for (const g of groups.values()) out.push(`   ${g.block ?? 'outside the blocks'}: ${g.names.join(', ')}${SEP}${g.why}`);
  }
  return out;
}
// The last lines of a run with bad failures, printed; the exit status. rows: test-all's, read from its shards' blocks
// (a shard prints no ledger: quiet)
export function verdict(bad, { rows = ledger, strict = false, quiet = false, left = null } = {}) {
  const n = rows.filter((r) => !r.never).length, total = bad + (strict ? n : 0);
  if (!quiet) ledgerLines(rows).forEach((l) => console.log(l));
  if (strict && n) console.log(`--strict-skips: ${n} not run, counted as failures`);
  console.log((total ? `FAILED (${total})` : n ? `all passed; ${n} not run` : 'all passed') + (left ? `; ${left}` : ''));
  return total ? 1 : 0;
}

let running = 0;
const waiting = [];
export async function spawnPool(cmd, args, { env = process.env, cwd, timeout } = {}) {
  if (running < JOBS) running++;
  else await new Promise((go) => waiting.push(go));            // the slot is handed over by the child that ends
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-testpool-'));
  try {
    return await new Promise((done) => {
      const c = spawn(cmd, args, { env: { ...env, OM_CHECK_OUT: out }, cwd, timeout, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      c.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
      c.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
      c.on('error', (error) => done({ status: null, signal: null, stdout, stderr: stderr + String(error), error }));
      c.on('close', (status, signal) => { heard.push(...notRunIn(stdout)); done({ status, signal, stdout, stderr: signal ? `${stderr}\nkilled by ${signal}\n` : stderr }); });
    });
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
    const next = waiting.shift();
    if (next) next(); else running--;
  }
}

export const childLines = (r) => (r.status === 0 ? [] : `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => l.trim() && !isNotRun(l)));
export const childSaid = (r) => (r.status === 0 ? r.stdout.trim() : `${r.stdout.trim()}\n   FAILED (exit status ${r.status})\n${r.stderr.trim().slice(-2000)}`.trim());

export function blockNames(src) {
  return [...src.matchAll(/^\s*if \(take\("([^"]+)"\)\) \{$/gm)].map((m) => m[1]);
}

// part: [i, n], i from 1; null: the whole list
export const partOf = (list, part) => (part === null ? [...list] : list.filter((_, k) => k % part[1] === part[0] - 1));
// the names `<what>, i of n` whose parts are not 1 to n, each once: ['<what>: 1, 3 of 3', ...]
export function partsMissing(names) {
  const by = new Map();
  for (const x of names) {
    const m = /^(.+), (\d+) of (\d+)$/.exec(x);
    if (m) by.set(m[1], [...by.get(m[1]) ?? [], [+m[2], +m[3]]]);
  }
  return [...by].filter(([, l]) => l.some(([, n]) => n !== l.length) || l.some(([i], k) => i !== k + 1)).map(([what, l]) => `${what}: ${l.map(([i, n]) => `${i} of ${n}`).join(', ')}`);
}

export function readTimes() {
  try { return JSON.parse(fs.readFileSync(TIMES_FILE, 'utf8')); } catch { return {}; }
}

// [[block index, seconds], ...], the longest first, ties by file order
export function queue(names, times = readTimes()) {
  return names.map((x, i) => [i, typeof times[x] === 'number' ? times[x] : BLOCK_TIME_DEFAULT]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

// [[block index, ...] per shard]; deterministic: ties by file order, then by the lowest shard
export function assign(names, n, times = readTimes()) {
  const w = queue(names, times);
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
  const block1 = argv.includes('--block') ? Number(argv[argv.indexOf('--block') + 1]) : null;
  if (block1 !== null && (shard || argv.includes('--only') || !Number.isInteger(block1) || !(block1 in names))) throw new Error(`--block k: one of 0..${names.length - 1}, without --shard and --only`);
  const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null;
  if (only !== null && (shard || !names.some((x) => x.includes(only)))) throw new Error(`--only ${only}: ${shard ? 'not with --shard' : 'no block of that name'}`);
  const part = shard ?? (block1 !== null ? { block: block1 } : null);
  const mine = block1 !== null ? new Set([block1]) : shard ? new Set(assign(names, shard.n).shards[shard.i - 1])
    : only !== null ? new Set(names.flatMap((x, i) => (x.includes(only) ? [i] : []))) : null;
  const timesOut = process.env.OM_TEST_BLOCK_TIMES || null;
  if (timesOut) fs.writeFileSync(timesOut, '');
  const seen = [];
  let open = null;
  const close = () => {
    hear();
    block = null;
    if (open && timesOut) fs.appendFileSync(timesOut, `${open.name}\t${((performance.now() - open.t) / 1000).toFixed(1)}\n`);
    open = null;
  };
  return {
    shard: part,
    notRun,
    left: only !== null && mine.size < names.length ? `${names.length - mine.size} of ${names.length} blocks left out by --only ${only}` : null,
    take(name) {
      close();
      const k = seen.length;
      seen.push(name);
      if (mine && !mine.has(k)) return false;
      if (part) process.stdout.write(`${MARK}block ${k}\n`);
      open = { name, t: performance.now() };
      block = name;
      return true;
    },
    // the blocks' own consistency, as failures: the names are unique and every one was reached, in order
    end() {
      close();
      const bad = [];
      if (block1) { process.stdout.write(`${MARK}end\n`); return bad; }      // the first block's process says it for all
      const dup = names.filter((x, i) => names.indexOf(x) !== i);
      if (dup.length) bad.push(`blocks named twice: ${[...new Set(dup)].join(', ')}`);
      const parts = partsMissing(names);
      if (parts.length) bad.push(`blocks in parts, not 1 to n in order: ${parts.join('; ')}`);
      if (seen.length !== names.length || seen.some((x, i) => x !== names[i])) bad.push(`blocks reached ${seen.length} of ${names.length} (the take("...") lines of bin/test.mjs)`);
      if (part) process.stdout.write(`${MARK}end\n`);
      return bad;
    },
  };
}
