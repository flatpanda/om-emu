// What the gates count as a pass, firmware-free: a gate that ran nothing, or ran something else, must say so.
//   gateToolsUnits  bin/checks.mjs: runs.json with a run of rc 1 that names no line is refused (a crash exits 1 too);
//                   each of runs.json's rc 1 runs takes neither a missing block's crash nor a renamed mutant's refusal
//                   for its verdict, and a list of patterns wants a line for each (control: nav-badmutant takes the
//                   refusal of its own name).
//                   bin/golden.mjs: a name that is no session's is refused before anything runs, by check and by
//                   record, alone and beside a good one; the sessions check compares are those of both sides, so one
//                   that golden.json lacks and one that did not run are listed, under names too (control: a session of
//                   another name is not).
//                   bin/modelcheck.mjs, in a copy without firmware: a named body without its blocks refuses the run,
//                   also beside one that has them; the default set names the bodies it leaves out.
//                   test_mods.mjs --session: a skip is a failure of the process, which is all bin/test.mjs reads.
//   suiteCallsUnits every test a module exports (NAMESession, NAMEUnits, NAMETests) is called by something else than
//                   the module's own command line: bin/test.mjs, bin/test-pure.mjs, another test, a function of its own
//                   module, or that command line where bin/test.mjs starts it as a process (control: a made-up module
//                   with one that is not)
//   node emu/test/test_gatetools.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadRuns, select, verdict, Refusal } from '../bin/checks.mjs';
import { unknownNames, comparedSessions } from '../bin/golden.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const node = (args, env = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, ...env }, timeout: 60000 });

export function gateToolsUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-gatetools-'));
  try {
    // ---- bin/checks.mjs
    const refusal = (run) => {
      const f = path.join(tmp, 'runs.json');
      fs.writeFileSync(f, JSON.stringify({ format: 'om1-checks/2', checks: { check_x: { runs: [run] } } }));
      try { loadRuns(f); return null; } catch (e) { if (!(e instanceof Refusal)) throw e; return e.message; }
    };
    ok(/ x: rc 1 without a stdout_re or stderr_re/.test(refusal({ id: 'x', args: [], rc: 1 }) ?? ''), 'runs.json: a run of rc 1 that names no line is not refused');
    ok(/ x: rc 1 without/.test(refusal({ id: 'x', args: [], rc: 1, stdout_re: [] }) ?? ''), 'runs.json: a run of rc 1 with an empty list is not refused');
    ok([{ rc: 1, stdout_re: '^a$' }, { rc: 1, stderr_re: ['^a$'] }, { rc: 0 }, { rc: 2 }].every((r) => refusal({ id: 'x', args: [], ...r }) === null), 'runs.json: a run that names its line, or of another rc, is refused');
    const ran = (rc, stdout, stderr) => ({ rc, stdout, stderr, dir: tmp });
    const noBlock = ran(1, '', "node:fs:440\n    return binding.readFileUtf8(\n                   ^\n\nError: ENOENT: no such file or directory, open '/x/unpacked/E143/x.bin'\n    at Object.readFileSync (node:fs:440:20)\n  errno: -2,\n  code: 'ENOENT'\n}\n");
    const renamed = ran(1, '', 'unknown mutant "renamed"\n'), bare = ran(1, '', 'AssertionError\n    at check (file:///x.mjs:1:1)\n    at elsewhere (file:///x.mjs:2:1)\n');
    const ones = select(loadRuns(), []).map((s) => s.run).filter((run) => run.rc === 1);
    const passes = (js) => ones.filter((run) => verdict(run, js) === null).map((run) => run.id);
    ok(ones.length >= 25, `runs.json holds ${ones.length} runs of rc 1`);
    for (const [what, js] of [['a missing block', noBlock], ['a renamed mutant', renamed], ['an AssertionError elsewhere', bare]]) ok(!passes(js).length, `${what} passes as ${passes(js).join(', ')}`);
    ok(verdict(ones.find((run) => run.id === 'nav-badmutant') ?? {}, ran(1, '', 'unknown mutant "zzz"\n')) === null, 'control: nav-badmutant does not take its own refusal');
    const two = { id: 'x', args: [], rc: 1, stderr_re: ['^AssertionError$', '^    at elsewhere '] };
    ok(verdict(two, bare) === null && /no stderr line matches "\^    at elsewhere "/.test(verdict(two, ran(1, '', 'AssertionError\n')) ?? ''), 'a list of patterns does not want a line for each');

    // ---- bin/golden.mjs
    ok(JSON.stringify(unknownNames(['run/kernel', 'check/menu', 'run/kernl', 'runs/kernel', 'check/zzz', 'foo/bar', 'osd'], ['kernel', 'menu'])) === JSON.stringify(['run/kernl', 'runs/kernel', 'check/zzz', 'foo/bar']),
      'golden: the names that are no session\'s');
    for (const args of [['check', 'run/navv', 'run/kernl'], ['check', 'run/kernel', 'runs/kernel'], ['check', 'zzz', 'run/kernel'], ['record', 'run/navv']]) {
      const r = node([path.join(EMU, 'bin/golden.mjs'), ...args]), odd = args.slice(1).filter((n) => n !== 'run/kernel');
      ok(r.status === 2 && r.stdout === '' && odd.every((n) => r.stderr.includes(n)), `golden ${args.join(' ')}: exit ${r.status}, want 2 and the names: ${r.stdout.slice(-200)}${r.stderr.slice(-200)}`);
    }
    const rec = { osd: 1, 'play-perf': 1, 'play-perf#2': 1, 'run/kernel': 1, 'check/nav': 1, 'check/nav#2': 1 };
    const cmp = (names, now) => comparedSessions(names, Object.fromEntries(now.map((n) => [n, 1])), rec).join(' ');
    ok(cmp([], [...Object.keys(rec), 'run/new']) === 'check/nav check/nav#2 osd play-perf play-perf#2 run/kernel run/new', `golden check: a session golden.json lacks is not compared: ${cmp([], [...Object.keys(rec), 'run/new'])}`);
    ok(cmp([], ['osd']) === 'check/nav check/nav#2 osd play-perf play-perf#2 run/kernel', 'golden check: a recorded session that did not run is not compared');
    ok(cmp(['play-perf', 'check/nav'], ['play-perf', 'check/nav', 'check/nav#2', 'check/nav#3']) === 'check/nav check/nav#2 check/nav#3 play-perf play-perf#2', 'golden check NAME: a lab lost or gained is not compared, or another name\'s session is');

    // ---- bin/modelcheck.mjs: a copy of src, bin and checks/lib beside made-up blocks
    for (const d of ['src', 'bin', 'checks/lib']) fs.cpSync(path.join(EMU, d), path.join(tmp, 'emu', d), { recursive: true });
    const mc = (...a) => node([path.join(tmp, 'emu/bin/modelcheck.mjs'), '--no-port', ...a]);
    const none = mc();
    const left = Object.keys(MODELS).filter((k) => MODELS[k].checked);
    ok(none.status === 0 && none.stdout.trim().split('\n').at(-1) === `modelcheck: NOT RUN, no unpacked firmware: ${left.join(', ')}`, `modelcheck without firmware: exit ${none.status} ${none.stdout.slice(-300)}${none.stderr.slice(-200)}`);
    const block = path.join(tmp, romPath(MODELS.E118));
    fs.mkdirSync(path.dirname(block), { recursive: true });
    fs.writeFileSync(block, '');
    const mixed = mc('E118', 'E147');
    ok(mixed.status === 1 && mixed.stdout === 'modelcheck: no unpacked firmware for E147: nothing run\n', `modelcheck E118 E147 without E147's blocks: exit ${mixed.status} ${mixed.stdout.slice(0, 300)}${mixed.stderr.slice(-200)}`);

    // ---- test_mods.mjs --session, its pack missing
    const m = node([path.join(EMU, 'test/test_mods.mjs'), '--session'], { OM_EMU_MODEL: 'E139', OM_THIRDPARTY: path.join(tmp, 'none') });
    ok(m.status === 1 && /^ {3}SKIPPED no .*mods\.json/m.test(m.stdout), `test_mods.mjs --session with its checks skipped: exit ${m.status}, want 1 ${m.stdout.slice(0, 200)}${m.stderr.slice(-200)}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { checks, bad };
}

// The exported tests of the modules nothing calls. files: {name: source} of test/; suites: the sources of bin/test.mjs
// and bin/test-pure.mjs. A comment is no call.
export function uncalled(files, suites) {
  const code = (s) => s.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  const own = Object.fromEntries(Object.entries(files).map(([f, s]) => [f, code(s)])), suite = suites.map(code).join('\n');
  const count = (s, name) => (s.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
  const out = [];
  for (const [f, s] of Object.entries(own)) {
    if (!f.startsWith('test_')) continue;
    const at = s.search(/^if \(import\.meta\.url === /m), body = at < 0 ? s : s.slice(0, at);
    for (const [, name] of s.matchAll(/^export (?:async )?function (\w+(?:Session|Units|Tests))\b/gm)) {
      if (count(suite, name) || count(body, name) > 1 || Object.entries(own).some(([g, t]) => g !== f && count(t, name))) continue;
      if (at >= 0 && new RegExp(`test/${f.replace('.', '\\.')}', import\\.meta`).test(suite) && count(s.slice(at), name)) continue;
      out.push(`${f} ${name}`);
    }
  }
  return out;
}
export function suiteCallsUnits() {
  const read = (d, fs_) => Object.fromEntries(fs_.map((f) => [f, fs.readFileSync(path.join(EMU, d, f), 'utf8')]));
  const files = read('test', fs.readdirSync(path.join(EMU, 'test')).filter((f) => f.endsWith('.mjs')));
  const lost = uncalled(files, Object.values(read('bin', ['test.mjs', 'test-pure.mjs'])));
  const bad = lost.map((x) => `${x}: called by its own command line alone (register it in bin/test.mjs)`);
  const main = 'if (import.meta.url === `file://${process.argv[1]}`) { aSession(); bSession(); }\n';
  const made = { 'test_x.mjs': `// bSession\nexport async function aSession() {}\nexport function bSession() {}\n${main}` };
  const got = [uncalled(made, ["const { aSession } = await import('../test/test_x.mjs');\n// bSession"]), uncalled(made, ["spawnPool(node, [new URL('../test/test_x.mjs', import.meta.url).pathname]);"])];
  if (JSON.stringify(got) !== JSON.stringify([['test_x.mjs bSession'], []])) bad.push(`control: a made-up module's uncalled test: ${JSON.stringify(got)}`);
  return { checks: Object.keys(files).length + 1, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let fail = 0;
  for (const [name, r] of [['the gates\' own verdicts', gateToolsUnits()], ['the tests the suite calls', suiteCallsUnits()]]) {
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    fail += r.bad.length;
  }
  process.exit(fail ? 1 : 0);
}
