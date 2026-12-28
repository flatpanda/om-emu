// What the gates count as a pass, firmware-free: a gate that ran nothing, or ran something else, must say so.
//   gateToolsUnits  bin/checks.mjs: runs.json with a run of rc 1 that names no line is refused (a crash exits 1 too);
//                   each of runs.json's rc 1 runs takes neither a missing block's crash nor a renamed mutant's refusal
//                   for its verdict, and a list of patterns wants a line for each (control: nav-badmutant takes the
//                   refusal of its own name).
//                   bin/golden.mjs: a name that is no session's is refused before anything runs, by check and by
//                   record, alone and beside a good one; the sessions check compares are those of both sides, so one
//                   that golden.json lacks and one that did not run are listed, under names too (control: a session of
//                   another name is not). In a copy with a made-up run.mjs: a refused recording leaves golden.json and
//                   the recorded traces as they were, one of named sessions replaces those alone; a scenario that
//                   did not run, or run.mjs ended by a signal, records nothing, and --drop takes a session out;
//                   another OM_EMU_MODEL and an inherited OM_MACHINE are refused.
//                   bin/modelcheck.mjs, in a copy without firmware: a named body without its blocks refuses the run,
//                   also beside one that has them; the default set names the bodies it leaves out.
//                   a test module that takes the names of its parts refuses one it does not have, before anything runs.
//                   test_mods.mjs --session: a skip is a failure of the process, which is all bin/test.mjs reads.
//   suiteCallsUnits every test a module exports (NAMESession, NAMEUnits, NAMETests) is called by something else than
//                   the module's own command line: bin/test.mjs, bin/test-pure.mjs, another test, a function of its own
//                   module, or that command line where bin/test.mjs or the module itself starts it as a process. An
//                   import left behind is no call, nor is another module's test of the same name (controls: made-up
//                   modules and suites)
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

// bin/golden.mjs in root, with a made-up image, run list and run.mjs: scenarios a, b (two labs, b and b#2) and c, each
// lab's trace the word FAKE gives it; a lab without a word is not written, and '!' as a scenario's word kills the run there
function goldenRecord(root, ok) {
  const emu = path.join(root, 'emu'), put = (f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
  for (const f of ['bin/golden.mjs', 'bin/checktrace-runs.mjs', 'checks/lib/args.mjs', 'checks/lib/refenv.mjs', 'host/ismain.mjs']) put(`emu/${f}`, fs.readFileSync(path.join(EMU, f)));
  put('emu/bin/checks.mjs', 'export const loadRuns = () => null, select = () => [];\n');
  put('emu/bin/run.mjs', `import fs from 'node:fs';
const LABS = { a: ['a'], b: ['b', 'b#2'], c: ['c'] };
export const labsOf = (n) => LABS[n];
export const parseArgs = (xs) => ({ names: xs[0] === 'all' ? Object.keys(LABS) : xs });
if (process.argv[1].endsWith('run.mjs')) {
  const at = process.argv.indexOf('--trace'), dir = process.argv[at + 1], fake = JSON.parse(process.env.FAKE);
  for (const n of parseArgs(process.argv.slice(2, at)).names) for (const l of LABS[n]) {
    if (fake[l] === '!') process.kill(process.pid, 'SIGKILL');
    if (fake[l]) fs.writeFileSync(\`\${dir}/\${l}.json\`, JSON.stringify({ events: [['compose', fake[l]]], final: {} }));
  }
}
`);
  put('unpacked/E143/OLY_E_143_1900_0000_0000.BIN.blk00000000.OE.0100.bin', 'made up');
  const env = { OM_EMU_MODEL: 'E143' };
  for (const k of ['OM_MACHINE', 'OM_HOST_MEM']) env[k] = undefined;
  const golden = (fake, ...args) => node([path.join(emu, 'bin/golden.mjs'), ...args], { ...env, FAKE: JSON.stringify(fake) });
  const file = path.join(emu, 'golden.json'), sessions = () => Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).sessions).join(' ');
  // the recorded traces' words, by session
  const kept = () => { const d = path.join(emu, 'out/golden/recorded'); return fs.readdirSync(d).sort().map((f) => `${f.slice(0, -5)}=${JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')).events[0][1]}`).join(' '); };
  const why = ['--reason', 'a test', '--evidence', 'tooling'], one = { a: 'a1', b: 'b1', 'b#2': 'b1', c: 'c1' }, two = { a: 'a2', b: 'b2', 'b#2': 'b2', c: 'c2' };
  const said = (r) => `exit ${r.status} ${r.stdout.slice(-300)}${r.stderr.slice(-300)}`;
  // (every session of the check runs is out of this: named scenarios alone)
  const all = ['a', 'b', 'c'];
  let r = golden(one, 'record', ...all);
  ok(r.status === 0 && sessions() === 'a b b#2 c' && kept() === 'a=a1 b#2=b1 b=b1 c=c1', `golden record, the first: ${said(r)}`);
  const first = fs.readFileSync(file, 'utf8'), same = () => fs.readFileSync(file, 'utf8') === first && kept() === 'a=a1 b#2=b1 b=b1 c=c1';
  r = golden(two, 'record', ...all);
  ok(r.status === 2 && /give --reason and --evidence/.test(r.stderr) && same(), `golden record refused for its reason: ${said(r)}; recorded ${kept()}`);
  r = golden(two, 'check', 'a');
  ok(r.status === 1 && /first difference at item 0[^]*"a1"[^]*"a2"/.test(r.stdout), `golden check after it has the first difference: ${said(r)}`);
  r = golden({ ...two, c: '!' }, 'record', ...why, ...all);
  ok(r.status === 2 && /did not end by itself \(SIGKILL\)[^]*no trace of c\n/.test(r.stderr) && same(), `golden record, run.mjs killed: ${said(r)}`);
  r = golden({ ...two, 'b#2': '' }, 'record', ...why, ...all);
  ok(r.status === 2 && /no trace of b#2\n/.test(r.stderr) && same(), `golden record, a lab without a trace: ${said(r)}`);
  r = golden({ ...one, c: '!' }, 'check', ...all);
  ok(r.status === 1 && /^c: not run$/m.test(r.stdout) && /SIGKILL/.test(r.stderr), `golden check, run.mjs killed: ${said(r)}`);
  for (const [k, v] of [['OM_EMU_MODEL', 'E147'], ['OM_MACHINE', 'time=lab']]) {
    r = node([path.join(emu, 'bin/golden.mjs'), 'record', ...why, 'a'], { ...env, FAKE: JSON.stringify(two), [k]: v });
    ok(r.status === 2 && r.stderr.includes(k) && same(), `golden record under ${k}=${v}: ${said(r)}`);
  }
  // a recorded session its scenario no longer opens
  const doc = JSON.parse(first);
  doc.sessions['a#2'] = doc.sessions.a;
  fs.writeFileSync(file, JSON.stringify(doc));
  for (const x of [why, ['--tooling-only', '--reason', 'a test']]) {
    r = golden(one, 'record', ...x, 'a');
    ok(r.status === 2 && /1 recorded session\(s\) did not run, nothing recorded: a#2 /.test(r.stderr) && sessions() === 'a b b#2 c a#2', `golden record ${x[0]}, a recorded session gone: ${said(r)}`);
  }
  r = golden(two, 'record', '--drop', ...why, 'a');
  ok(r.status === 0 && sessions() === 'a b b#2 c' && kept() === 'a=a2 b#2=b1 b=b1 c=c1' && JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')).log.at(-1).dropped) === '["a#2"]',
    `golden record --drop a: ${said(r)}; recorded ${kept()}`);
}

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

    goldenRecord(path.join(tmp, 'golden'), ok);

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

    // ---- a test module's own command line, as the suite's children have it: a part it does not have
    for (const f of ['tetherqueue', 'ptphost', 'ptppicture', 'usbdev', 'usbselect', 'monitorrotate', 'adc', 'host', 'movrec', 'gates']) {
      const r = node([path.join(EMU, `test/test_${f}.mjs`), 'no-such-part']);
      ok(r.status === 2 && r.stdout === '' && r.stderr.startsWith(`test_${f}.mjs: no-such-part: not `), `test_${f}.mjs no-such-part: exit ${r.status}, want 2 and the name: ${r.stdout.slice(-200)}${r.stderr.slice(-300)}`);
    }

    // ---- test_mods.mjs --session, its pack missing
    const m = node([path.join(EMU, 'test/test_mods.mjs'), '--session'], { OM_EMU_MODEL: 'E139', OM_THIRDPARTY: path.join(tmp, 'none') });
    ok(m.status === 1 && /^ {3}SKIPPED no .*mods\.json/m.test(m.stdout), `test_mods.mjs --session with its checks skipped: exit ${m.status}, want 1 ${m.stdout.slice(0, 200)}${m.stderr.slice(-200)}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { checks, bad };
}

// The exported tests of the modules nothing calls. files: {name: source} of test/; suites: the sources of bin/test.mjs
// and bin/test-pure.mjs. A comment is no call, nor is an import: the name must stand again after it, for an import
// inside a block in that block (up to the next `if (take(`). A test of the same name in another module is another test
export function uncalled(files, suites) {
  const code = (s) => s.split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/ \/\/ .*$/, '')).join('\n');
  const own = Object.fromEntries(Object.entries(files).map(([f, s]) => [f, code(s)])), all = suites.map(code), suite = all.join('\n');
  const count = (s, name) => (s.match(new RegExp(`(?<![\\w.])${name}\\b`, 'g')) ?? []).length;
  // whether the source t imports `name` from the module at `from` and uses it: {name}, {name as x}, {name: x}, the
  // module under a name of its own, or (await import(..)).name
  const uses = (t, from, name) => {
    const spec = `['"]${from.replace(/\./g, '\\.')}['"]`, IMPORT = /(?:import|const|let) (?:\{[^}]*\}|\* as \w+|\w+) (?:from|= await import\() ?['"][^'"]*['"]\)?/g, bare = (x) => x.replace(IMPORT, '');
    if (new RegExp(`\\(await import\\(${spec}\\)\\)\\.${name}\\b`).test(t)) return true;
    for (const m of t.matchAll(new RegExp(`(import|const|let) (?:\\{([^}]*)\\}|(?:\\* as )?(\\w+)) (?:from |= await import\\()${spec}`, 'g'))) {
      const next = m[1] === 'import' ? -1 : t.indexOf('\nif (take(', m.index), scope = bare(m[1] === 'import' ? t : t.slice(m.index, next < 0 ? t.length : next));
      if (m[3]) { if (new RegExp(`\\b${m[3]}\\.${name}\\b`).test(scope)) return true; continue; }
      const local = m[2].split(',').map((x) => x.trim().split(/\s*:\s*|\s+as\s+/)).find(([n]) => n === name);
      if (local && count(scope, local.at(-1))) return true;
    }
    return false;
  };
  const out = [];
  for (const [f, s] of Object.entries(own)) {
    if (!f.startsWith('test_')) continue;
    const at = s.search(/^if \(.*(?:process\.argv|import\.meta\.url)/m), body = at < 0 ? s : s.slice(0, at);
    for (const [, name] of s.matchAll(/^export (?:async )?function (\w+(?:Session|Units|Tests))\b/gm)) {
      if (count(body, name) > 1 || all.some((t) => uses(t, `../test/${f}`, name)) || Object.entries(own).some(([g, t]) => g !== f && uses(t, `./${f}`, name))) continue;
      const started = new RegExp(`test/${f.replace('.', '\\.')}', import\\.meta`).test(suite) || /spawn\w*\(process\.execPath, \[SELF\b/.test(body);
      if (at >= 0 && started && count(s.slice(at), name)) continue;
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
  // the controls: made-up modules a and b whose tests a made-up suite imports, calls or starts
  const main = 'if (import.meta.url === `file://${process.argv[1]}`) { aSession(); bSession(); }\n', IMPORT = "const { aSession } = await import('../test/test_x.mjs');\n";
  const made = { 'test_x.mjs': `// bSession\nexport async function aSession() {}\nexport function bSession() {}\n${main}` };
  const two = { ...made, 'test_y.mjs': 'export async function aSession() {}\n' };
  const CONTROLS = [
    ['an import alone', made, `${IMPORT}// bSession`, 'aSession bSession'], ['a call', made, `${IMPORT}await aSession();`, 'bSession'],
    ['a call in another block', made, `if (take("a")) {\n  ${IMPORT}}\nif (take("b")) {\n  await aSession();\n}`, 'aSession bSession'],
    ['a static import, called under another name', made, "import { aSession as one, bSession } from '../test/test_x.mjs';\none();", 'bSession'],
    ['the module under a name', made, "const T = await import('../test/test_x.mjs');\nT.aSession(); T.bSession();", ''],
    ['the module started', made, "spawnPool(node, [new URL('../test/test_x.mjs', import.meta.url).pathname]);", ''],
    ['the module starts itself', { 'test_x.mjs': made['test_x.mjs'].replace('bSession() {}', 'bSession() { spawnSync(process.execPath, [SELF]); }') }, '', ''],
    ['another form of the command line', { 'test_x.mjs': made['test_x.mjs'].replace(/^if .*?\) \{/m, 'if (process.argv[1] === fileURLToPath(import.meta.url)) {') }, '', 'aSession bSession'],
    ['one name in two modules', two, `${IMPORT}await aSession();`, 'bSession y:aSession'],
    ['a call by another module', { ...made, 'test_y.mjs': "import { aSession } from './test_x.mjs';\nawait aSession();\n" }, '', 'bSession'],
  ];
  for (const [what, mods, suite, want] of CONTROLS) {
    const got = uncalled(mods, [suite]).map((x) => x.replace('test_x.mjs ', '').replace('test_y.mjs ', 'y:')).join(' ');
    if (got !== want) bad.push(`control, ${what}: not called ${got || 'none'}, want ${want || 'none'}`);
  }
  return { checks: Object.keys(files).length + CONTROLS.length, bad };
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
