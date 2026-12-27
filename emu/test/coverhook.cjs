// Loaded into every node process and worker thread of a recorded block (bin/test-all.mjs --record puts it in
// NODE_OPTIONS beside NODE_V8_COVERAGE; test/changed.mjs reads what it writes). V8's coverage says which functions
// ran; this says what a block took from the repository without running it, one JSON line each in
// $NODE_V8_COVERAGE/<pid>-<thread>-<random>.log, written at once, so that a process ended by a signal has it too:
//   {start}  the process: argv, its OM_* environment, thread
//   {read}   a file of the repository, or a firmware block, opened or read as data
//   {dir}    a directory listed; {tree} a directory copied whole
//   {git}    a git command on the repository itself, but `rev-parse`, which only names the commit in a report
//   {cpu}    at the exit: seconds of CPU time of the process, all threads
// A process that becomes another program (process.execve: a restart of bin/play.mjs) writes its coverage before.
// It also turns V8's coverage from node's own mode, counts of every branch, to whether a function ran: the first takes
// 3 times a session's CPU time, the second none that shows (X, 2026-12-26: E143, 20.8 and 7.2 s against 7.1), and
// both name the same functions. V8 has one mode for a thread, the last one asked for.
// The rules' kept answers (host/rulestore.mjs) are hidden: with them a session would not run the rules it depends on.
// That module's own reads of the sources, which only make the answers' key, are no dependence and are left out.
'use strict';
const dir = process.env.NODE_V8_COVERAGE;
if (dir) {
  const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
  const { threadId } = require('node:worker_threads');
  const inspector = new (require('node:inspector').Session)();
  inspector.connect();                               // (kept to the end: its end would end the coverage)
  inspector.post('Profiler.enable');
  inspector.post('Profiler.startPreciseCoverage', { callCount: false, detailed: false }, (e) => { if (e) throw new Error(`coverage: ${e.message}`); });
  const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'emu/out'), RULES = path.join(OUT, 'rules') + path.sep;
  const log = path.join(dir, `${process.pid}-${threadId}-${Math.random().toString(36).slice(2, 8)}.log`);
  const append = fs.appendFileSync.bind(fs), exists = fs.existsSync.bind(fs), seen = new Set();
  const put = (o) => { try { append(log, JSON.stringify(o) + '\n'); } catch { /* the run was stopped */ } };
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('OM_') && !/^OM_(TEST|CHECK_OUT)/.test(k)));
  put({ start: process.argv.slice(1), env, thread: threadId });

  const file = (p) => {
    if (typeof p === 'number') return null;
    const s = p instanceof URL ? (p.protocol === 'file:' ? decodeURIComponent(p.pathname) : null) : String(p);
    return s === null ? null : path.resolve(s);
  };
  const inside = (f) => (f === ROOT || f.startsWith(ROOT + path.sep)) && f !== OUT && !f.startsWith(OUT + path.sep);
  const note = (kind, p) => {
    const f = file(p);
    if (f === null || !inside(f)) return;
    const rel = path.relative(ROOT, f) || '.', k = `${kind} ${rel}`;
    if (seen.has(k)) return;
    // the module loader's own reads are V8's to say; the rules' keeper only makes a key; test/testrun.mjs reads the
    // suite's file for its blocks' names. (Not kept in `seen`: the same file may be read as data later)
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 40;
    const at = new Error().stack.split('\n').slice(1).filter((l) => !l.includes(__filename) && !/\(node:(internal\/)?fs/.test(l));
    Error.stackTraceLimit = limit;
    if (/node:internal\/modules/.test(at[0] ?? '') || at.some((l) => l.includes('/host/rulestore.mjs') || l.includes('/test/testrun.mjs'))) return;
    seen.add(k);
    put({ [kind]: rel });
  };
  const wrap = (o, name, before) => {
    const was = o[name];
    if (typeof was !== 'function') return;
    const f = function (...a) { before(...a); return new.target ? new was(...a) : was.apply(this, a); };
    for (const k of Reflect.ownKeys(was)) if (!(k in f)) Object.defineProperty(f, k, Object.getOwnPropertyDescriptor(was, k));
    o[name] = f;
  };
  const read = (p, flags) => { if (typeof flags !== 'string' || flags.startsWith('r')) note('read', p); };
  const hidden = (p) => {
    const f = file(p);
    if (f !== null && f.startsWith(RULES)) throw Object.assign(new Error(`ENOENT: hidden while recording, '${f}'`), { code: 'ENOENT' });
  };
  wrap(fs, 'readFileSync', (p) => { hidden(p); note('read', p); });
  for (const n of ['readFile', 'createReadStream', 'copyFileSync', 'copyFile']) wrap(fs, n, (p) => note('read', p));
  for (const n of ['openSync', 'open']) wrap(fs, n, read);
  for (const n of ['readFile', 'copyFile']) wrap(fs.promises, n, (p) => note('read', p));
  wrap(fs.promises, 'open', read);
  for (const o of [fs, fs.promises]) for (const n of ['readdirSync', 'readdir']) wrap(o, n, (p, x) => note(x?.recursive ? 'tree' : 'dir', p));
  for (const o of [fs, fs.promises]) for (const n of ['cpSync', 'cp']) wrap(o, n, (p) => note('tree', p));
  // a program that is not node: the files of the repository its command line names
  const ran = (cmd, args, opts) => {
    const all = [String(cmd), ...(Array.isArray(args) ? args.map(String) : [])], words = all.length === 1 ? all[0].split(/\s+/) : all;
    if (/^(.*\/)?git$/.test(words[0])) {
      const at = path.resolve(String((Array.isArray(args) ? opts : args)?.cwd ?? '.'), words[1] === '-C' ? words[2] : '.');
      if (inside(at) && !words.includes('rev-parse') && !seen.has('git')) { seen.add('git'); put({ git: words.slice(1, 6) }); }
      return;
    }
    if (/^(.*\/)?node$/.test(words[0]) || words[0] === process.execPath) return;
    for (const w of words) { const f = path.resolve(w); if (inside(f) && exists(f) && fs.statSync(f).isFile()) note('read', f); }
  };
  for (const n of ['spawn', 'spawnSync', 'execFile', 'execFileSync', 'exec', 'execSync']) wrap(cp, n, ran);
  if (process.execve) wrap(process, 'execve', () => require('node:v8').takeCoverage());
  require('node:module').syncBuiltinESMExports();
  process.on('exit', () => { if (!inspector || threadId !== 0) return; const u = process.cpuUsage(); put({ cpu: (u.user + u.system) / 1e6 }); });
}
