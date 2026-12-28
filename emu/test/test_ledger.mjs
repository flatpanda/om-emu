// What did not run, named at the end (test/testrun.mjs notRun, verdict; bin/test-all.mjs), firmware-free:
//   ledgerUnits  a made-up file of blocks, in the form of bin/test.mjs, run by itself and by bin/test-all.mjs two at
//                once: a part its block names, two parts of one reason that a child process names (on one line of the
//                ledger, though the block prints nothing of the child's), a part no machine could run. The last lines
//                name each with its block and reason and end `all passed; 3 not run`, exit 0; with --strict-skips `FAILED
//                (3)`, exit 1. The controls: the same file with every part at hand ends in a bare `all passed`, exit 0
//                under --strict-skips too; a failing check beside them ends `FAILED (1)`; with the child's lines not in
//                the form nothing is named (the form is what carries them). --only runs one block and says at the end how
//                many it left out, under --strict-skips too no failure; an unknown option is a usage error. On stderr
//                bin/test-all.mjs says while the blocks run how many are done, running and failed, and names a failed one
//                as it ends; --progress 0 says nothing of the first. --pool also bounds the tests with a number of
//                children of their own (OM_STRICT_JOBS and the like), unless it is set. Blocks in parts, `what, i of n`,
//                with a part missing, twice or out of order fail (partsMissing), and every item of a list is in one part
//                (partOf); a test module run by hand for a part it does not have ends with exit 2 (partNamed)
//   skipLines    no test passes over a body whose block is not here without a word: in test/*.mjs a line that tests
//                for the file, for the body's blocks or for the image a loader gave (img), and goes on to the next
//                body or returns names what it leaves out (notRun, a not_run or skipped list), and none prints a NOT
//                RUN of its own form, which the ledger would not find; made-up lines as controls
//   stopUnits    bin/test-all.mjs ended by SIGINT, SIGTERM or SIGHUP, or by an error of its own, ends the blocks that
//                run and their children (made-up blocks that sleep) and removes its directory
//   unnamedUnits the modules that run without the firmware in a copy of emu that has none name what they left out:
//                bin/test-pure.mjs --facts (cut to its facts) in its last lines too, and the command lines of
//                test_facts.mjs, test_corestart.mjs and test_setchain.mjs
//   childUnits   a child of spawnPool that prints a pass and then throws, or kills itself: childLines and childSaid
//                keep what it said, the error's message and the signal; of one that passed no line is a failure's
//   lossLines    bin/test.mjs has no form that loses it: only the indented lines of a child that failed, its stderr
//                only without a stdout or not at all; nor children past OM_TEST_JOBS; made-up lines as controls
//   node emu/test/test_ledger.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { childLines, childSaid, partOf, partsMissing, spawnPool } from './testrun.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);

const BLOCKS = `import { shardGate, spawnPool, verdict } from '${new URL('./testrun.mjs', import.meta.url).href}';
const { take, end, shard, notRun, left } = shardGate(new URL(import.meta.url));
let bad = 0;
if (take("one")) {
  console.log('one: 1/1');
  if (process.env.LEDGER === 'jobs') console.log(['OM_TEST_JOBS', 'OM_CADUCEUS_JOBS', 'OM_STRICT_JOBS', 'OM_FIELDFAIL_JOBS'].map((k) => process.env[k]).join(' '));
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
process.exit(verdict(bad, { strict: process.argv.includes('--strict-skips'), quiet: shard !== null, left }));
`;

export function ledgerUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-ledger-')), file = path.join(dir, 'blocks.mjs');
  // (the run this is a block of has its own times files)
  const env = { ...process.env };
  for (const k of ['OM_TEST_BLOCK_TIMES', 'OM_TEST_TIMES', 'LEDGER', 'OM_CADUCEUS_JOBS', 'OM_STRICT_JOBS', 'OM_FIELDFAIL_JOBS']) delete env[k];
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
    // the progress lines, on stderr alone
    const LINE = /^test-all: \d+ s: (\d) of 3 blocks done, (\d) running, (\d) failed(; the longest running: (one|two|three), \d+ s)?$/, told = (r) => r.err.split('\n').filter((l) => LINE.test(l));
    const p1 = run([...all, '--progress', '0.02'], 'bad'), p0 = run([...all, '--progress', '0'], 'bad'), at = told(p1).map((l) => LINE.exec(l));
    ok(at.length > 1 && at.every((m) => +m[1] + +m[2] <= 3 && +m[2] <= 2) && at.some((m) => +m[2] > 0) && !p1.lines.some((l) => LINE.test(l)), `--progress 0.02: ${JSON.stringify(told(p1).slice(0, 4))}`);
    for (const r of [p1, p0]) ok(r.rc === 1 && r.err.includes('test-all: block "three" failed (exit status 1, signal null)\n') && !/"(one|two)" failed/.test(r.err), `the failed block named as it ends: ${r.err.slice(-400)}`);
    ok(told(p0).length === 0, `--progress 0: ${JSON.stringify(told(p0).slice(0, 2))}`);
    ok(run([...all, '--progress', 'x']).rc === 2, '--progress x is refused');
    // the tests with a number of children of their own keep to the pool too, but for a variable that is set
    for (const [pool, own, want] of [['2', '', '2 2 2 2'], ['4', '', '4 3 4 3'], ['2', '5', '2 2 5 2']]) {
      if (own) env.OM_STRICT_JOBS = own;
      const j = run([...all, '--pool', pool], 'jobs');
      ok(j.rc === 0 && j.lines.includes(want), `--pool ${pool}, OM_STRICT_JOBS '${own}': ${JSON.stringify(j.lines.slice(0, 3))}, want ${want}`);
    }
    delete env.OM_STRICT_JOBS;
    // a test module run by hand for a part it does not have: refused by name, where it ran nothing and ended with exit 0
    const mods = fs.readdirSync(path.join(EMU, 'test')).filter((f) => /^test_.*\.mjs$/.test(f) && f !== 'test_ledger.mjs' && /^ {2}partNamed\(/m.test(fs.readFileSync(path.join(EMU, 'test', f), 'utf8')));
    ok(mods.length > 6, `the test modules that name their parts: ${mods.join(', ')}`);
    for (const f of mods) { const r = run([path.join(EMU, 'test', f), 'no-such-part']); ok(r.rc === 2 && r.err.startsWith(`${f}: no-such-part: not `), `${f} no-such-part: rc ${r.rc} ${r.err.slice(0, 200)}`); }
    // blocks in parts
    const names = (...l) => l.map((x) => `a, b, ${x}`), list = [...'abcdefg'];
    ok(partsMissing(['c', ...names('1 of 3', '2 of 3', '3 of 3'), 'd, 1 of 1']).length === 0, 'partsMissing: whole parts');
    for (const l of [names('1 of 3', '2 of 3'), names('1 of 2', '1 of 2'), names('2 of 2', '1 of 2'), names('1 of 2', '2 of 3'), names('2 of 2')]) ok(partsMissing(l).length === 1, `partsMissing control: ${l.join('; ')}`);
    ok([1, 2, 3, 9].every((n) => Array.from({ length: n }, (_, i) => partOf(list, [i + 1, n])).flat().sort().join('') === 'abcdefg') && partOf(list, null).length === 7, 'partOf: each item once');
    fs.writeFileSync(file, BLOCKS.replace('"three"', '"three, 1 of 2"'));
    const h = run([file], 'whole');
    ok(h.rc === 1 && h.lines.includes('FAILED (1)'), `a file with a part missing fails: ${JSON.stringify(h.lines)}`);
    fs.writeFileSync(file, BLOCKS);
    const o = run([file, '--only', 'three']);
    ok(o.rc === 0 && !o.lines.includes('one: 1/1') && o.lines.includes('three: 1/1') && ends(o, ['all passed; 2 of 3 blocks left out by --only three']) && !o.lines.some((l) => /outside the blocks/.test(l)), `--only three: ${JSON.stringify(o.lines)}`);
    const os3 = run([file, '--only', 'three', '--strict-skips']), os1 = run([file, '--only', 'one', '--strict-skips']);
    ok(os3.rc === 0 && os3.lines.at(-1) === o.lines.at(-1), `--only three --strict-skips: rc ${os3.rc} ${JSON.stringify(os3.lines)}`);
    ok(os1.rc === 1 && os1.lines.at(-1) === 'FAILED (1); 2 of 3 blocks left out by --only one', `control, --only one --strict-skips, a part of it not run: rc ${os1.rc} ${JSON.stringify(os1.lines)}`);
    ok(run([file, '--only', 'four']).rc === 1, '--only with no block of that name is refused');
    for (const f of ['test.mjs', 'test-all.mjs']) { const u = run([path.join(EMU, 'bin', f), '--strict-skip']); ok(u.rc === 2, `${f} --strict-skip: rc ${u.rc}, want 2`); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { checks, bad };
}

// test_facts.mjs names each body it has no block of (factsUnits, factsBodies), its button map's loop goes on;
// test_position.mjs and test_ruleplaces.mjs name it before the line that skips it. Only a skip behind an existsSync(...),
// a blocksPresent(...) or an image that is not there in the condition is found, on the condition's line or in the lines of
// its block: one by a catch, or by another name tested on the next line, is not
const NAMED_ELSEWHERE = new Set(['test_facts.mjs', 'test_position.mjs', 'test_ruleplaces.mjs']);
const TOLD = /notRun\(|not_run(?:\.push| = )|skipped\.push|absent\.push|ok\(false|\b(?:bad|skipped): (?:\[[^\]]|['`])|\bbad\.push|writeHead\(|process\.exit|\bthrow\b/;
const silent = (l) => (/(?:existsSync\(|!blocksPresent\(|if \(!img\)).*\bcontinue;/.test(l) || /\bif \(.*(?:!(?:fs\.)?existsSync|!blocksPresent)\(.*\breturn\b(?! null)/.test(l)) && !TOLD.test(l);
// each line with the block its condition opens, on one line
const guards = (lines) => lines.map((l, i) => {
  if (!/^ *if \(.*!(?:fs\.)?(?:existsSync|blocksPresent)\(.*\{$/.test(l)) return l;
  const end = lines.indexOf(`${/^ */.exec(l)[0]}}`, i);
  return end < 0 ? l : lines.slice(i, end).map((x) => x.trim()).join(' ');
});
// test_scpum4.mjs's block looks for its SKIPPED itself, and fails
const FAILS_ON_SKIPPED = new Set(['test_scpum4.mjs']);
const ownNotRun = (l) => /console\.log\(\s*['`"] *(NOT|NEVER) RUN\b/.test(l) && !/ -- /.test(l), ownSkipped = (l) => /console\.log\(.*, SKIPPED: /.test(l);
// a part left when the body's blocks are not there, if (!blocksPresent(...)) and its lines up to the closing brace
const quietGuard = (lines, i) => {
  if (!/\bif \(!blocksPresent\(/.test(lines[i])) return false;
  const end = /\{\s*$/.test(lines[i]) ? lines.findIndex((l, k) => k > i && /^\s*\}/.test(l)) : i;
  return !/notRun\(|not_run\.push|ok\(false/.test(lines.slice(i, end + 1).join('\n'));
};
export function skipLines() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const dir = path.join(EMU, 'test');
  for (const f of fs.readdirSync(dir).filter((x) => /^test_.*\.mjs$/.test(x) && x !== 'test_ledger.mjs')) {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    const found = guards(lines).map((l, i) => [i + 1, l]).filter(([i, l]) => (silent(l) && !NAMED_ELSEWHERE.has(f)) || ownNotRun(lines[i - 1]) || (ownSkipped(lines[i - 1]) && !FAILS_ON_SKIPPED.has(f)) || quietGuard(lines, i - 1));
    ok(!found.length, `${f} leaves a body out without the ledger: ${found.map(([i, l]) => `${i}: ${l.trim().slice(0, 120)}`).join(' | ')}`);
  }
  ok(silent('    if (!fs.existsSync(file)) continue;') && silent('    if (!img) continue;') && !silent("    if (!img) { notRun('x', 'y'); continue; }") && !silent("    if (!img) { not_run.push(['x', 'y']); continue; }") && !silent("    if (!fs.existsSync(file)) { notRun('x', 'y'); continue; }")
    && ownNotRun('{ console.log(`NOT RUN: the rules on ${m}: no block`); continue; }') && ownNotRun('l.forEach(([w, y]) => console.log(`   NOT RUN: ${w}: ${y}`)); bad += 1;') && ownSkipped("console.log(`${n}: 0/0${l.length ? `, SKIPPED: ${l}` : ''}`);")
    && !ownNotRun("console.log('   NOT RUN x -- y');"), 'control: the forms as they were are found, the ledger\'s are not');
  // three that were passed over until 2026-12-27: a parameter's default, a list's entries, a guard over
  // more than one line
  ok(ownNotRun('export function faceFacts(notRun = (what, why) => console.log(`NOT RUN: ${what}: ${why}`)) {') && ownNotRun("r.not_run.forEach(([x, why]) => console.log('   NOT RUN', x, why));")
    && quietGuard(['  if (!blocksPresent(MODEL_INFO)) {', '    console.log(`blocks not present, skipping`);', '    return t;', '  }', "  notRun('x', 'y');"], 0)
    && !quietGuard(['  if (!blocksPresent(MODEL_INFO)) {', "    notRun('x', 'y');", '    return t;', '  }'], 0), 'control: a default\'s and a list\'s own form and a guard without a word are found, one that tells the ledger is not');
  ok(silent(guards(['  if (!blocksPresent(M)) {', '    console.log(`no blocks`);', '    return t;', '  }'])[0]) && !silent(guards(['  if (!blocksPresent(M)) {', "    notRun('x', 'y');", '    return t;', '  }'])[0])
    && silent('    if (!blocksPresent(m)) continue;') && silent('  if (!fs.existsSync(f)) return { checks: 0, bad: [] };') && !silent('  if (!fs.existsSync(f)) return { checks: 1, bad: [`no ${f}`] };'), 'control: a skip or a return over a body without its blocks is found, on one line or in a block, one that is told is not');
  return { checks, bad };
}

// two blocks that sleep, one with a child of its own; each process writes its pid. With STOP=error the second, once all
// three are there, takes its own output file away, which test-all.mjs cannot read then
const SLEEPERS = `import fs from 'node:fs';
import { shardGate, spawnPool, verdict } from '${new URL('./testrun.mjs', import.meta.url).href}';
const { take, end, shard } = shardGate(new URL(import.meta.url)), DIR = process.env.STOP_DIR;
const here = (x) => fs.writeFileSync(DIR + '/' + x, String(process.pid));
if (take("one")) {
  here('one');
  await spawnPool(process.execPath, ['-e', "require('fs').writeFileSync(process.env.STOP_DIR + '/child', String(process.pid)); setTimeout(() => {}, 60000)"]);
}
if (take("two")) {
  here('two');
  if (process.env.STOP === 'error') {
    while (!fs.existsSync(DIR + '/one') || !fs.existsSync(DIR + '/child')) await new Promise((r) => setTimeout(r, 20));
    fs.rmSync(process.env.OM_CHECK_OUT.replace(/check-(\\d+)$/, 'block-$1.out'));
  } else await new Promise((r) => setTimeout(r, 60000));
}
end();
process.exit(verdict(0, { quiet: shard !== null }));
`;
export async function stopUnits() {
  const bad = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  for (const [how, want] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129], ['error', 1]]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-stop-')), file = path.join(dir, 'blocks.mjs'), tmp = path.join(dir, 'tmp'), names = ['one', 'two', 'child'];
    let pids = [];
    try {
      fs.writeFileSync(file, SLEEPERS);
      fs.mkdirSync(tmp);
      const env = { ...process.env, STOP: how, STOP_DIR: dir, TMPDIR: tmp };
      for (const k of ['OM_TEST_BLOCK_TIMES', 'OM_TEST_TIMES', 'NODE_V8_COVERAGE']) delete env[k];
      const p = spawn(process.execPath, [path.join(EMU, 'bin/test-all.mjs'), '--jobs', '2', '--progress', '0', '--tests', file], { env, stdio: 'ignore' });
      const ended = new Promise((r) => p.on('exit', (code, signal) => r(code ?? signal)));
      const read = () => names.map((x) => { try { return Number(fs.readFileSync(path.join(dir, x), 'utf8')); } catch { return 0; } });
      for (let i = 0; i < 600 && !(pids = read()).every(Boolean); i++) await sleep(50);
      ok(pids.every(Boolean), `test-all.mjs, ${how}: the made-up blocks did not start: ${pids}`);
      if (how !== 'error') p.kill(how);
      const rc = await Promise.race([ended, sleep(30000).then(() => 'no end')]);
      for (let i = 0; i < 200 && pids.some((x) => x && alive(x)); i++) await sleep(50);
      const left = names.filter((_, i) => pids[i] && alive(pids[i])), dirs = fs.readdirSync(tmp).filter((x) => x.startsWith('om-emu-test-all-'));
      ok(rc === want && !left.length && !dirs.length, `test-all.mjs, ${how}: ended with ${rc}, want ${want}; still running: ${left.join(', ') || 'none'}; left: ${dirs.join(', ') || 'nothing'}`);
      if (rc === 'no end') p.kill('SIGKILL');
    } finally {
      for (const x of pids) if (x && alive(x)) process.kill(x, 'SIGKILL');
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  return { checks, bad };
}

export function unnamedUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-unnamed-')), emu = path.join(dir, 'emu');
  try {
    for (const x of fs.readdirSync(EMU).filter((f) => f !== 'out')) fs.cpSync(path.join(EMU, x), path.join(emu, x), { recursive: true });
    fs.cpSync(path.join(EMU, '../tools'), path.join(dir, 'tools'), { recursive: true });   // (test_fwtools.mjs imports one)
    fs.copyFileSync(path.join(EMU, '../BLOBS.sha256'), path.join(dir, 'BLOBS.sha256'));
    // test-pure.mjs's other units say nothing of the firmware here: only the facts' report is left
    const pure = path.join(emu, 'bin/test-pure.mjs');
    fs.writeFileSync(pure, fs.readFileSync(pure, 'utf8').replace(/^report\(.*\n/gm, ''));
    const env = { ...process.env };
    for (const k of ['OM_FW_DIR', 'OM_BIN', 'OM_CORESTART_BLOCKS']) delete env[k];
    // (test_setchain.mjs fails without a body)
    for (const [args, rc, ends] of [[['bin/test-pure.mjs', '--facts'], 0, /^all passed; \d\d+ not run$/], [['test/test_facts.mjs'], 0], [['test/test_corestart.mjs'], 0], [['test/test_setchain.mjs', '--units'], 1]]) {
      const r = spawnSync(process.execPath, args.map((x, i) => (i ? x : path.join(emu, x))), { encoding: 'utf8', env, timeout: 300000 }), lines = r.stdout.trimEnd().split('\n');
      ok(r.status === rc && lines.some((l) => /^ {3}NOT RUN .*\bE147 -- its main block is not unpacked$/.test(l)) && (!ends || ends.test(lines.at(-1))), `${args.join(' ')} without firmware: exit ${r.status}, ${JSON.stringify(lines.slice(-4))} ${r.stderr.slice(-300)}`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { checks, bad };
}

export async function childUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const child = (code) => spawnPool(process.execPath, ['-e', code]), J = JSON.stringify;
  const threw = await child("console.log('part one: 2/2'); console.log('   a detail'); throw new Error('the reason')");
  const killed = await child("console.log('part one: 2/2'); setInterval(() => {}, 1000); setTimeout(() => process.kill(process.pid, 'SIGKILL'), 200)");
  const passed = await child("console.log('part one: 2/2'); console.log('   a detail'); console.error('a warning')");
  for (const [how, f] of [['childLines', (r) => childLines(r).join('\n')], ['childSaid', childSaid]]) {
    const t = f(threw), k = f(killed);
    ok(threw.status === 1 && t.startsWith('part one: 2/2\n   a detail\n') && /^Error: the reason$/m.test(t), `${how}, an uncaught error: ${J(t)}`);
    ok(killed.status === null && k.startsWith('part one: 2/2\n') && /^killed by SIGKILL$/m.test(k), `${how}, a killed child: ${J(k)}`);
  }
  ok(childLines(passed).length === 0 && childSaid(passed) === 'part one: 2/2\n   a detail', `control, a child that passed: ${J(childSaid(passed))}`);
  ok(/^ {3}FAILED \(exit status 1\)$/m.test(childSaid(threw)), `childSaid says that it failed: ${J(childSaid(threw))}`);
  ok(J(childLines({ status: 1, stdout: 'a\n   NOT RUN x -- y\n\n   b\n', stderr: '' })) === J(['a', '   b']), 'childLines leaves out the marked lines and the empty ones');
  return { checks, bad };
}

const loses = (l) => /\.filter\(\(l\) => (l\.startsWith\(' {3}'\)( && !(l\.startsWith\(' {3}note:'\)|isNotRun\(l\)))?|\/\^\\s\/\.test\(l\))\)(?!\.length)/.test(l) || /status !== 1\b/.test(l)
  || /stdout\.trim\(\) \|\|/.test(l) || /stderr\.on\('data', \(\) => \{\}\)/.test(l) || /\bi \+= \d/.test(l);
export function lossLines() {
  const found = fs.readFileSync(path.join(EMU, 'bin/test.mjs'), 'utf8').split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => loses(l)), bad = [];
  if (found.length) bad.push(`bin/test.mjs loses what a child said, or starts more than OM_TEST_JOBS (testrun.mjs childLines, childSaid, spawnPool): ${found.map(([i, l]) => `${i}: ${l.trim().slice(0, 120)}`).join(' | ')}`);
  const were = ["lines.filter((l) => l.startsWith('   ')).forEach((l) => console.log(l));", "x.filter((l) => l.startsWith('   ') && !l.startsWith('   note:'))]", 'x.filter((l) => /^\\s/.test(l))];', "x.filter((l) => l.startsWith('   ') || r.status !== 1)",
    'console.log(`${m}: ${r.stdout.trim() || r.stderr.trim().slice(0, 400)}`);', "c.stderr.on('data', () => {});", 'for (let i = 0; i < B.length; i += 4) {'];
  const miss = were.filter((l) => !loses(l));
  if (miss.length || loses("x.filter((l) => l.startsWith('   ') || r.status !== 0)]")) bad.push(`control: the forms as they were are found: not ${JSON.stringify(miss)}`);
  return { checks: 2, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = ledgerUnits();
  for (const r of [await childUnits(), skipLines(), lossLines(), await stopUnits(), unnamedUnits()]) { u.checks += r.checks; u.bad.push(...r.bad); }
  console.log(`what did not run, named at the end: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
