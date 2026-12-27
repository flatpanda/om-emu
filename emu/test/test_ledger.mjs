// What did not run, named at the end (test/testrun.mjs notRun, verdict; bin/test-all.mjs), firmware-free:
//   ledgerUnits  a made-up file of blocks, in the form of bin/test.mjs, run by itself and by bin/test-all.mjs two
//                at once: a part its block names, two parts of one reason that a child process names (on one line of the
//                ledger, though the block prints nothing of the child's), a part no machine could run. The last lines
//                name each with its block and reason and end `all passed; 3 not run`, exit 0; with --strict-skips
//                `FAILED (3)`, exit 1. The controls: the same file with every part at hand ends in a bare
//                `all passed`, exit 0 under --strict-skips too; a failing check beside them ends `FAILED (1)`; with
//                the child's lines not in the form nothing is named (the form is what carries them). --only runs one
//                block and names the others as not run; an unknown option is a usage error
//   skipLines    no test passes over a body whose block is not here without a word: in test/*.mjs a line that tests
//                for the file and goes on to the next body names what it leaves out (notRun, a not_run or skipped list),
//                and none prints a NOT RUN of its own form, which the ledger would not find; made-up lines as controls
//   node emu/test/test_ledger.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);

const BLOCKS = `import { shardGate, spawnPool, verdict } from '${new URL('./testrun.mjs', import.meta.url).href}';
const { take, end, shard, notRun } = shardGate(new URL(import.meta.url));
let bad = 0;
if (take("one")) {
  console.log('one: 1/1');
  if (process.env.LEDGER !== 'whole') notRun('a film', 'no checkout');
}
if (take("two")) {
  const child = "import { notRun } from '${new URL('./testrun.mjs', import.meta.url).href}'; notRun('v1', 'not in DIR'); notRun('v2', 'not in DIR'); notRun('s1', 'never published', { never: true });";
  if (process.env.LEDGER !== 'whole') await spawnPool(process.execPath, ['--input-type=module', '-e', process.env.LEDGER === 'plain' ? "console.log('v1 skipped')" : child]);
  console.log('two: 1/1');
}
if (take("three")) {
  if (process.env.LEDGER === 'gone') process.exit(0);
  console.log('three: 1/1');
  if (process.env.LEDGER === 'bad') bad++;
}
bad += end().length;
process.exit(verdict(bad, { strict: process.argv.includes('--strict-skips'), quiet: shard !== null }));
`;

export function ledgerUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-ledger-')), file = path.join(dir, 'blocks.mjs');
  // (the run this is a block of has its own times files)
  const env = { ...process.env };
  for (const k of ['OM_TEST_BLOCK_TIMES', 'OM_TEST_TIMES', 'LEDGER']) delete env[k];
  const run = (args, mode) => {
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...env, ...(mode ? { LEDGER: mode } : {}) }, timeout: 120000 });
    return { rc: r.status, lines: r.stdout.trimEnd().split('\n'), err: r.stderr };
  };
  const ends = (r, want) => JSON.stringify(r.lines.slice(-want.length)) === JSON.stringify(want);
  const LEDGER = ['not run (3):', '   one: a film -- no checkout', '   two: v1, v2 -- not in DIR', 'never run, on any machine (1):', '   two: s1 -- never published'];
  try {
    fs.writeFileSync(file, BLOCKS);
    for (const [how, args] of [['by itself', [file]], ['two at once', [path.join(EMU, 'bin/test-all.mjs'), '--jobs', '2', '--tests', file]]]) {
      const say = (r) => `${how}: rc ${r.rc} ${JSON.stringify(r.lines.slice(-7))} ${r.err.slice(-300)}`;
      const r = run(args);
      ok(r.rc === 0 && ends(r, [...LEDGER, 'all passed; 3 not run']), `the parts named at the end, ${say(r)}`);
      ok(r.lines.indexOf('two: 1/1') < r.lines.indexOf('   NOT RUN v1 -- not in DIR') && r.lines.indexOf('   NOT RUN v1 -- not in DIR') < r.lines.indexOf('three: 1/1'), `the child's parts under their block, ${say(r)}`);
      const s = run([...args, '--strict-skips']);
      ok(s.rc === 1 && s.lines.at(-1) === 'FAILED (3)' && s.lines.includes(LEDGER[1]), `--strict-skips fails on them, ${say(s)}`);
      const w = run([...args, '--strict-skips'], 'whole');
      ok(w.rc === 0 && w.lines.at(-1) === 'all passed' && !w.lines.some((l) => /not run|never run/i.test(l)), `control, every part at hand: ${say(w)}`);
      const b = run(args, 'bad');
      ok(b.rc === 1 && ends(b, [...LEDGER, 'FAILED (1)']), `control, a failing check: ${say(b)}`);
      const p = run(args, 'plain');
      ok(p.rc === 0 && ends(p, ['not run (1):', LEDGER[1], 'all passed; 1 not run']), `control, a child's skip not in the form: ${say(p)}`);
    }
    const all = [path.join(EMU, 'bin/test-all.mjs'), '--jobs', '2', '--tests', file], g = run(all, 'gone');
    ok(g.rc === 1 && g.lines.at(-1) === 'FAILED (1)' && g.lines.includes('test-all: block "three" ended without its summary (exit status 0, signal null)'), `a block that ends in the middle: ${JSON.stringify(g.lines.slice(-7))}`);
    const o = run([file, '--only', 'three']);
    ok(o.rc === 0 && !o.lines.includes('one: 1/1') && o.lines.includes('three: 1/1') && ends(o, ['   outside the blocks: 2 other blocks -- --only three', 'all passed; 1 not run']), `--only three: ${JSON.stringify(o.lines)}`);
    ok(run([file, '--only', 'four']).rc === 1, '--only with no block of that name is refused');
    for (const f of ['test.mjs', 'test-all.mjs']) { const u = run([path.join(EMU, 'bin', f), '--strict-skip']); ok(u.rc === 2, `${f} --strict-skip: rc ${u.rc}, want 2`); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { checks, bad };
}

// test_facts.mjs names each body it has no block of once, in its first loop over them; its other loops go on. Only a skip
// written on one line, existsSync(...) with its continue, is found: one by a catch, or by a name tested on the next line,
// is not
const NAMED_ELSEWHERE = new Set(['test_facts.mjs']);
const silent = (l) => /existsSync\(.*\bcontinue;/.test(l) && !/notRun\(|not_run\.push|skipped\.push|absent\.push|ok\(false/.test(l);
const ownForm = (l) => /console\.log\(['`"] *(NOT|NEVER) RUN[^']*['`"]\);/.test(l) && !/ -- /.test(l);
export function skipLines() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const dir = path.join(EMU, 'test');
  for (const f of fs.readdirSync(dir).filter((x) => /^test_.*\.mjs$/.test(x) && x !== 'test_ledger.mjs')) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').map((l, i) => [i + 1, l]);
    const found = lines.filter(([, l]) => (silent(l) && !NAMED_ELSEWHERE.has(f)) || ownForm(l));
    ok(!found.length, `${f} leaves a body out without the ledger: ${found.map(([i, l]) => `${i}: ${l.trim().slice(0, 120)}`).join(' | ')}`);
  }
  ok(silent('    if (!fs.existsSync(file)) continue;') && !silent("    if (!fs.existsSync(file)) { notRun('x', 'y'); continue; }")
    && ownForm('{ console.log(`NOT RUN: the rules on ${m}: no block`); continue; }') && !ownForm("console.log('   NOT RUN x -- y');"), 'control: the two forms as they were are found, the ledger\'s are not');
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = ledgerUnits(), k = skipLines();
  u.checks += k.checks;
  u.bad.push(...k.bad);
  console.log(`what did not run, named at the end: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
