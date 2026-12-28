#!/usr/bin/env node
// Walks of stock bodies that press what nobody thought of, and the shortest script of each stop they meet
// (host/walk.mjs; the stops known, each with who owns it, host/walkstops.mjs):
//   node emu/bin/walk.mjs MODEL...|all [--walk keys|menu|functions|known] [--start still|movie|play] [--seed N] [--legs N]
//                         [--first N] [--steps N] [--pages K,...] [--depth N] [--values V,...] [--parts N [--part I]] [--jobs N]
//                         [--shrink new|all|none] [--runs N] [--json] [--verbose]
//   keys (the default)  a seeded random walk of the body's own controls: --legs (2) legs from --first (0) of --steps (25)
//                       tokens, each on a session of its own; the same seed gives the same tokens
//   menu                OK on every row of every menu page and of what it opens (--depth 2), a change below that; --pages
//                       the pages alone, from 0
//   functions           every function the setting of a button may take, set and pressed; --values those alone
//   --start             where each session starts: still (the default) at the start's dial position, movie with the dial at
//                       Movie, play in playback with two pictures and a movie on the card (host/walk.mjs STARTS)
//   known               the table's rows for these bodies, each script replayed: a row that no longer ends as it says
//                       fails by its name (its fix takes the row out)
// One line per body: the steps, the inputs not taken, the findings (a stop, a refusal by name, a blocked application, a
// picture refused by the OSD engine or by the compositor). Each finding is printed with who owns it, or as NEW, and with
// a bin/session.mjs command that shows it, cut to the shortest found (--shrink new, the default: a known one has its
// row's; --runs (40): at most so many sessions for each).
// --parts N splits a body's pages, values or rows over N processes (--part I: the I-th alone; a keys walk is split by
// --first and --legs); --jobs N (1) runs so many at once, each a core and 1 GB. --json prints a line of JSON per body
// instead; --verbose adds each menu row.
// Exit 0: nothing but known findings; 1: a new one, a known row that passes, a function whose press took another one, or a
// child that failed (also: no function button on the body, --values not of its list); 2: a usage error.
// Every session has a blank camera and a card in memory: nothing of the user's is read or written.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, UsageError } from '../checks/lib/args.mjs';
import { MODELS } from '../src/fw/models.mjs';
import { STOPS } from '../host/walkstops.mjs';
import { STARTS, WalkError, command, joinParts, leftOut, signature, verdictOf } from '../host/walk.mjs';

const PROG = 'walk.mjs', SELF = fileURLToPath(import.meta.url);
const SPEC = [
  { name: 'models', positional: true, rest: true, metavar: 'MODEL|all' },
  { opt: '--walk', type: 'str', choices: ['keys', 'menu', 'functions', 'known'], default: 'keys' }, { opt: '--start', type: 'str', choices: STARTS, default: 'still' },
  { opt: '--seed', type: 'int', default: 1 }, { opt: '--legs', type: 'int', default: 2 }, { opt: '--first', type: 'int', default: 0 }, { opt: '--steps', type: 'int', default: 25 },
  { opt: '--pages', type: 'str', metavar: 'K,...' }, { opt: '--depth', type: 'int', default: 2 }, { opt: '--values', type: 'str', metavar: 'V,...' },
  { opt: '--parts', type: 'int', default: 1 }, { opt: '--part', type: 'int' }, { opt: '--jobs', type: 'int', default: 1 },
  { opt: '--shrink', type: 'str', choices: ['new', 'all', 'none'], default: 'new' }, { opt: '--runs', type: 'int', default: 40 },
  { opt: '--json', type: 'flag' }, { opt: '--verbose', type: 'flag' },
];
const cpu = () => Math.round(process.cpuUsage().user / 1e6 + process.cpuUsage().system / 1e6);
const list = (a, opt, text) => (text === undefined ? null : text.split(',').map((x) => (/^\d+$/.test(x) ? Number(x) : a.error(`${opt} ${text}: numbers with commas`))));

// a child (--child and its arguments as JSON): one body, one part; its result as the last line of its output
async function child(a) {
  const { model } = a;
  const W = await import('../host/walk.mjs');
  const known = STOPS.filter((k) => k.model === model), w = new W.Walk({ model, known, limit: a.runs, say: (l) => a.verbose && console.log(l) });
  const doc = { model, walk: a.walk, start: a.start, part: a.part };
  if (a.walk === 'known') {
    doc.rows = [];
    for (const [i, k] of known.entries()) if (i % a.parts === a.part - 1) doc.rows.push(await w.held(k));
  } else {
    if (a.walk === 'keys') await W.keysWalk(w, { seed: a.seed, legs: a.legs, steps: a.steps, first: a.first, start: a.start });
    if (a.walk === 'functions') doc.functions = await W.functionsWalk(w, { part: a.part, parts: a.parts, only: a.values, start: a.start });
    if (a.walk === 'menu') doc.menu = await W.menuWalk(w, { pages: a.pages, part: a.part, parts: a.parts, depth: a.depth, start: a.start });
    doc.walk_s = cpu();
    if (a.shrink === 'none') { w.close(); for (const f of w.findings) { f.known = W.knownRow(known, model, f); f.script = f.known?.script ?? f.tokens; } } else await w.settle({ all: a.shrink === 'all' });
    doc.findings = w.findings;
    doc.trace = w.trace;
  }
  console.log(JSON.stringify({ ...doc, counts: w.counts, cpu_s: cpu() }));
}

function print(doc) {
  const { model, counts: c } = doc, fresh = doc.findings.filter((f) => !f.known).length;
  const what = doc.walk === 'known' ? `${doc.rows.filter((r) => r.held).length} of ${doc.rows.length} known stops still there`
    : `${c.steps} steps, ${c.input} inputs not taken, ${doc.findings.length} finding(s), ${fresh} new`;
  console.log(`${model} ${doc.walk}${(doc.start ?? 'still') === 'still' ? '' : ` from ${doc.start}`}${doc.walk === 'keys' ? ` seed ${doc.seed}` : ''}: ${what} (${c.sessions} sessions, ${doc.cpu_s} s CPU)`);
  for (const e of doc.errors) console.log(`   FAILED ${e}`);
  for (const f of doc.findings) {
    console.log(`   ${f.known ? `known (${f.known.owner})` : 'NEW'} ${f.kind} at ${f.at.slice(0, 6).join(', ')}${f.at.length > 6 ? ', ...' : ''}, ${f.times} time(s): ${signature(f.text)}`);
    console.log(f.script ? `      ${command(model, f.script)}${f.shrunk === false ? '   # not the shortest: --runs ran out' : ''}` : `      not met again on a session of its own: ${f.tokens.join(' ')}`);
  }
  for (const l of leftOut(doc)) console.log(`   ${l}`);
  for (const r of doc.rows) {
    if (r.held) console.log(`   still there (${r.row.owner}): ${r.row.kind} ${r.row.text}`);
    else console.log(`   NO LONGER (${r.row.owner}): ${r.row.kind} ${JSON.stringify(r.row.text)}: ${r.got ? `now ${r.got.kind} ${signature(r.got.text)}` : 'the script passes'}; take its row out of emu/host/walkstops.mjs\n      ${command(model, r.row.script)}`);
  }
}

async function main(argv) {
  if (argv[0] === '--child') { await child(JSON.parse(argv[1])); return 0; }
  const a = parseArgs(PROG, argv, SPEC), models = a.models.includes('all') ? Object.keys(MODELS) : a.models;
  if (!models.length) a.error('MODEL is required (or all)');
  for (const m of models) if (!Object.hasOwn(MODELS, m)) a.error(`unknown model ${m} (choose from ${Object.keys(MODELS).join(', ')}, all)`);
  for (const k of ['legs', 'steps', 'depth', 'parts', 'jobs', 'runs']) if (a[k] < 1) a.error(`--${k} ${a[k]}: at least 1`);
  if (a.part !== undefined && (a.part < 1 || a.part > a.parts)) a.error(`--part ${a.part}: 1..${a.parts} (--parts)`);
  if (a.walk === 'keys' && (a.parts > 1 || a.part !== undefined)) a.error('--parts and --part split a menu, functions or known walk; a keys walk is split by --first and --legs');
  const args = { ...a, pages: list(a, '--pages', a.pages), values: list(a, '--values', a.values) };
  const parts = a.walk === 'keys' ? 1 : a.parts, jobs = models.flatMap((m) => Array.from({ length: parts }, (_, i) => ({ m, i })).filter(({ i }) => a.part === undefined || i === a.part - 1)), got = new Map(models.map((m) => [m, []]));
  let bad = 0;
  const run = async ({ m, i }) => {
    const c = spawn(process.execPath, [SELF, '--child', JSON.stringify({ ...args, model: m, part: i + 1, parts })], { env: { ...process.env, OM_EMU_MODEL: m, OM_EMU_CARD: 'off' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
    c.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
    const rc = await new Promise((done) => c.on('close', done));
    const lines = out.trim().split('\n');
    let doc;
    try { doc = JSON.parse(lines.pop()); } catch { doc = null; }
    if (a.verbose) lines.forEach((l) => console.log(`${m}${l}`));
    const all = got.get(m);
    all.push(rc === 0 && doc ? { ...doc, seed: a.seed } : { model: m, walk: a.walk, seed: a.seed, error: `part ${i + 1}: exit ${rc}: ${err.trim().split('\n').slice(-8).join(' / ').slice(0, 800)}` });
    if (all.length < (a.part === undefined ? parts : 1)) return;
    const d = joinParts(all.sort((x, y) => (x.part ?? 0) - (y.part ?? 0)));
    bad += verdictOf(d);
    if (a.json) console.log(JSON.stringify(all.length === 1 ? { ...d, trace: all[0].trace } : d)); else print(d);
  };
  await Promise.all(Array.from({ length: Math.min(a.jobs, jobs.length) }, async () => { while (jobs.length) await run(jobs.shift()); }));
  return bad ? 1 : 0;
}

main(process.argv.slice(2)).then((rc) => { process.exitCode = rc; }, (e) => {
  if (e instanceof UsageError) { process.stderr.write(`${PROG}: ${e.message}\n${e.usage ? `${e.usage}\n` : ''}`); process.exitCode = 2; return; }
  process.stderr.write(`${e instanceof WalkError ? `${PROG}: ${e.message}` : e.stack}\n`);
  process.exitCode = 1;
});
