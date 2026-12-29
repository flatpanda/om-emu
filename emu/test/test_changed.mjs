// The choice of the blocks a change needs (test/changed.mjs, bin/test-all.mjs --record and --changed), firmware-free:
//   itemUnits     the reader of a module's text on made-up lines (a regular expression, templates, names of members and
//                 of functions inside others, a comment that changes nothing), and every module of the repository read
//                 item by item: one that is not would stand for all its blocks at each change
//   recordUnits   the committed record: its form, its size, that writing it again gives the same text; without one
//                 (the run that makes it, --record) a part that did not run
//   changedUnits  a made-up repository with a suite of its own, recorded by bin/test-all.mjs --record as the real one
//                 is, then changed one edit at a time: the blocks chosen for each, among them the ones that ran the
//                 code in a child process and in a Worker, by a name through two modules, by a file read, by a
//                 directory listed, by a body's entry and by a row of ports.mjs. The controls: a comment and a function
//                 that no block ran choose nothing more; a record made without coverage of a killed process or with a
//                 part of a block NOT RUN, a new block, a text git does not have and a record older than BASE choose more, not less; a fault put in
//                 fails under --changed, whose last line names what it left out
//   node emu/test/test_changed.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { itemsOf, readRecord, recordText, setsOf, setsText, workTree, changedBlocks, RECORD_FILE, REPO } from './changed.mjs';
import { blockNames, notRun } from './testrun.mjs';

const tally = () => { const t = { checks: 0, bad: [], ok(cond, what) { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export function itemUnits() {
  const t = tally(), keys = (src) => itemsOf(src).map((x) => `${x.kind} ${x.key}`), hash = (src, key) => itemsOf(src).find((x) => x.key === key)?.hash;
  const SRC = `import D, { a as b } from './x.mjs';
export const RE = /[/}]\\/{/g, HALF = 4 / 2, T = \`a \${{ k: \`}\` }.k} b\`;
export class P extends D {
  size = 3;
  get n() { return this.size / 2; }
  static async *walk(x) { const step = (y) => { return y; }; if (x) { yield step(x); } }
  constructor() { super(); }
}
const run = async (q) => q.map((z) => { return z; });
function outer({ a, b } = {}) { function inside() { return a; } return { go(k) { return k; }, inside }; }
const TABLE = { E143: { x: 1 }, E147: { x: 2 } };
TABLE.E143.y = 2;
if (import.meta.url === 'x') { outer(); }
`;
  const got = keys(SRC), want = ['import import D', 'import import b', 'const RE', 'const HALF', 'const T', 'class P', 'fn P/get n', 'fn P/walk', 'fn P/walk/step', 'fn P/constructor', 'fn run', 'fn outer', 'fn outer/inside', 'fn outer/go',
    'const TABLE', 'body TABLE/E143', 'body TABLE/E147', 'stmt stmt TABLE', 'main main'];
  t.ok(JSON.stringify(got) === JSON.stringify(want), `the items of the made-up module: ${JSON.stringify(got)}`);
  const other = SRC.replace('size = 3', '/* the size */ size  = /* three */ 3').replace('return y;', 'return y + 1;');
  t.ok(hash(SRC, 'P') === hash(other, 'P') && hash(SRC, 'P/walk') === hash(other, 'P/walk') && hash(SRC, 'P/walk/step') !== hash(other, 'P/walk/step'), 'a comment changes nothing, a change inside is the inner function\'s alone');
  t.ok(hash(SRC, 'P') !== hash(SRC.replace('size = 3', 'size = 4'), 'P') && hash(SRC, 'P') !== hash(SRC.replace('  constructor() { super(); }\n', ''), 'P'), 'a field and a constructor are the class\'s');
  t.ok(hash(SRC, 'P') === hash(SRC.replace('constructor()', 'more() { }\n  constructor()'), 'P'), 'another member is not');
  for (const cut of ['const a = `x ${1', 'f({ a: 1 );', 'const s = \'x\n;']) { let e = null; try { itemsOf(cut); } catch (x) { e = x; } t.ok(e, `${JSON.stringify(cut)} is refused`); }
  const { files, text } = workTree();
  for (const f of files.filter((x) => x.endsWith('.mjs'))) { let e = null; try { itemsOf(text(f)); } catch (x) { e = x; } t.ok(!e, `${f}: ${e?.message}`); }
  return t;
}

export function recordUnits() {
  const t = tally();
  if (!fs.existsSync(RECORD_FILE)) { notRun('the committed record', 'no test/blockcode.json: node emu/bin/test-all.mjs --record'); return t; }
  const text = fs.readFileSync(RECORD_FILE, 'utf8'), rec = readRecord(text);
  t.ok(text.length < 700000, `the record is ${text.length} bytes: under the publication audit's 1 MiB with room`);
  t.ok(recordText({ ...rec, node: rec.node }) === text, 'the record written again is the same text');
  // sets as differences: none, one block, all, a set and its neighbour, and one like a set further back than is looked
  const mark = (f) => Uint8Array.from({ length: 80 }, (_, i) => (f(i) ? 1 : 0)), odd = mark((i) => i % 2), sets = [mark(() => 0), mark((i) => i === 79), mark(() => 1), odd, mark((i) => i % 2 || i === 40), ...Array.from({ length: 70 }, (_, k) => mark((i) => i === k)), odd], out = setsText(sets);
  t.ok(setsOf(out, 80).every((s, i) => s.join() === sets[i].join()) && out[4] === '1:14' && out[0] === '' && !out.at(-1).includes(':') && setsOf([...out.slice(0, 4), '2:14'], 80)[4].join() !== sets[4].join(), `sets of blocks are written and read back, one as another's difference: ${out.slice(0, 5).join(' | ').slice(0, 60)}`);
  const names = blockNames(fs.readFileSync(path.join(REPO, 'emu/bin/test.mjs'), 'utf8')), gone = rec.blocks.filter((b) => !names.includes(b));
  t.ok(rec.blocks.length - gone.length > names.length / 2, `the record knows ${rec.blocks.length - gone.length} of the suite's ${names.length} blocks`);
  return t;
}

const FILES = {
  'emu/src/a.mjs': `import { LIMIT } from './b.mjs';
export function fa(x) { return x < LIMIT ? x : 0; }
export function idle() { return 'nobody'; }
export const twice = (x) => x * 2;
`,
  'emu/src/b.mjs': `const BASE = 10;
export const LIMIT = BASE * 2, OTHER = 5;
export function fb() { return OTHER; }
`,
  'emu/src/c.mjs': `import { PORTS } from './fw/ports.mjs';
export const MODELS = { E143: { n: 1 }, E147: { n: 2 } };
const AT = PORTS[process.env.OM_EMU_MODEL]?.[0x50001234];
const INFO = MODELS[process.env.OM_EMU_MODEL];
export class C { at() { return AT; } n() { return INFO.n; } }
`,
  'emu/src/fw/ports.mjs': `export const PORTS = {
  E147: { 0x50001234: 7, 0x50005678: 8 },
  E148: { 0x50001234: 9 },
};
export const SAME = {}, KEPT = {}, FACTS = {}, KNOBS = {};
`,
  'emu/test/data.json': '{"v": 1}\n',
  'emu/test/dir/one.txt': 'one\n',
  'emu/test/part.mjs': "export const whole = () => 0;\nexport function rest() { return 'needs another checkout'; }\n",
  'docs/x.md': 'text\n',
  'emu/test/child.mjs': `import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { C } from '../src/c.mjs';
import { twice } from '../src/a.mjs';
if (isMainThread) { const c = new C(); if (c.n() !== (process.env.OM_EMU_MODEL === 'E147' ? 2 : 1)) process.exit(1); c.at(); new Worker(new URL(import.meta.url)).once('message', (v) => process.exit(v === 4 ? 0 : 1)); }
else { parentPort.postMessage(twice(2)); setInterval(() => {}, 1000); }
`,
  'emu/bin/test.mjs': `import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { notRun, shardGate, spawnPool, verdict } from '../test/testrun.mjs';
import { fa } from '../src/a.mjs';
import { fb } from '../src/b.mjs';
const { take, end, shard } = shardGate(new URL(import.meta.url));
const at = (f) => new URL(f, import.meta.url).pathname;
let bad = 0;
if (take("limit")) {
  bad += fa(3) === 3 ? 0 : 1;
}
if (take("other")) {
  bad += fb() === 5 ? 0 : 1;
}
if (take("child E147")) {
  bad += (await spawnPool(process.execPath, [at('../test/child.mjs')], { env: { ...process.env, OM_EMU_MODEL: 'E147' } })).status;
}
if (take("child E143")) {
  bad += (await spawnPool(process.execPath, [at('../test/child.mjs')], { env: { ...process.env, OM_EMU_MODEL: 'E143' } })).status;
}
if (take("data")) {
  bad += JSON.parse(fs.readFileSync(at('../test/data.json'), 'utf8')).v === 1 ? 0 : 1;
}
if (take("listed")) {
  bad += fs.readdirSync(at('../test/dir')).length ? 0 : 1;
}
if (take("git")) {
  bad += spawnSync('git', ['log', '-1'], { cwd: at('..') }).status;
}
if (take("killed")) {
  const c = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1000)']);
  c.stdout.once('data', () => c.kill('SIGKILL'));
  await new Promise((done) => c.once('close', done));
}
if (take("partly")) {
  bad += (await import('../test/part.mjs')).whole();
  notRun('the rest', 'no other checkout');
}
bad += end().length;
process.exit(verdict(bad, { strict: false, quiet: shard !== null }));
`,
};

export async function changedUnits() {
  const t = tally(), dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-changed-'))), at = (f) => path.join(dir, f);
  // (the run this is a block of may be recorded itself, and has its own times files)
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  for (const k of ['OM_TEST_BLOCK_TIMES', 'OM_TEST_TIMES', 'OM_TEST_DIGESTS', 'OM_EMU_MODEL', 'NODE_V8_COVERAGE', 'NODE_OPTIONS']) delete env[k];
  const git = (...a) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8', env });
  const all = (...a) => { const r = spawnSync(process.execPath, [at('emu/bin/test-all.mjs'), '--jobs', '2', ...a], { encoding: 'utf8', env, timeout: 120000 }); return { rc: r.status, lines: r.stdout.trimEnd().split('\n'), err: r.stderr }; };
  const put = (f, s) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), s); };
  try {
    for (const [f, s] of Object.entries(FILES)) put(f, s);
    put('.gitignore', 'emu/out/\n');
    for (const f of ['bin/test-all.mjs', 'test/testrun.mjs', 'test/changed.mjs', 'test/coverhook.cjs']) { fs.mkdirSync(path.dirname(at(`emu/${f}`)), { recursive: true }); fs.copyFileSync(path.join(REPO, 'emu', f), at(`emu/${f}`)); }
    git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'one');
    const none = all('--changed');
    t.ok(none.rc === 2 && /--record/.test(none.err), `--changed without a record: rc ${none.rc} ${none.err}`);
    const made = all('--record');
    t.ok(made.rc === 0 && made.lines.at(-1) === 'all passed; 1 not run', `--record: rc ${made.rc} ${made.lines.at(-1)} ${made.err}`);
    const names = blockNames(FILES['emu/bin/test.mjs']), recFile = at('emu/test/blockcode.json'), rec = () => readRecord(fs.readFileSync(recFile, 'utf8'));
    t.ok(rec().blocks.length === names.length && !fs.readdirSync(at('emu/out')).length, `the record has every block, and no coverage is left: ${rec().blocks.length}, ${fs.readdirSync(at('emu/out'))}`);
    git('add', '-A'); git('commit', '-q', '-m', 'two');
    const BESIDE = ['git', 'killed', 'partly'], times = {};
    const chosen = async (base = null) => { const r = await changedBlocks({ base, names, times, root: dir, rec: rec() }); return { ...r, list: names.filter((b) => r.blocks.has(b) && !BESIDE.includes(b)) }; };
    // [what, file, old text (null: a new file), new text, the blocks chosen beside BESIDE]
    const edits = [
      ['nothing', null, null, null, []],
      ['a function', 'emu/src/a.mjs', 'x : 0', 'x : 1', ['limit']],
      ['a function run in a Worker that is terminated', 'emu/src/a.mjs', 'x * 2', 'x + x', ['child E147', 'child E143']],
      ['a constant two modules away', 'emu/src/b.mjs', 'BASE = 10', 'BASE = 11', ['limit']],
      ['the constant beside it', 'emu/src/b.mjs', 'OTHER = 5', 'OTHER = 6', ['other']],
      ['a member', 'emu/src/c.mjs', 'return AT', 'return AT + 1', ['child E147', 'child E143']],
      ['one body\'s entry', 'emu/src/c.mjs', 'E147: { n: 2 }', 'E147: { n: 3 }', ['child E147']],
      ['one body\'s row that is used', 'emu/src/fw/ports.mjs', '0x50001234: 7', '0x50001234: 6', ['child E147']],
      ['a row of a body nobody ran', 'emu/src/fw/ports.mjs', '0x50001234: 9', '0x50001234: 6', []],
      ['a new row nobody names', 'emu/src/fw/ports.mjs', '0x50005678: 8', '0x50005678: 8, 0x50009999: 1', []],
      ['a file read', 'emu/test/data.json', '1', '2', ['data']],
      ['a new file in a listed directory', 'emu/test/dir/two.txt', null, 'two\n', ['listed']],
      ['a new file elsewhere', 'emu/test/three.txt', null, 'three\n', []],
      ['a comment', 'emu/src/a.mjs', 'export function fa', '// less than LIMIT\nexport function fa', []],
      ['a function no block ran', 'emu/src/a.mjs', 'nobody', 'somebody', []],
      ['a document', 'docs/x.md', 'text', 'words', []],
      ['a test\'s part that did not run', 'emu/test/part.mjs', 'another', 'one more', []],
      ['a statement of the module', 'emu/src/b.mjs', 'export function fb', 'if (BASE < 0) throw new Error();\nexport function fb', ['limit', 'other', 'child E147', 'child E143', 'data', 'listed']],
      ['a block', 'emu/bin/test.mjs', 'fb() === 5', 'fb() < 6', ['other']],
      ['a function gone', 'emu/src/b.mjs', 'export function fb() { return OTHER; }\n', '', ['other']],
    ];
    for (const [what, file, from, to, want] of edits) {
      const was = file && from !== null ? fs.readFileSync(at(file), 'utf8') : null;
      if (file) { t.ok(was === null || was.split(from).length === 2, `${what}: the edit's text is there once`); put(file, was === null ? to : was.replace(from, to)); }
      const r = await chosen();
      t.ok(r.list.join() === want.join(), `${what}: chosen ${r.list.join(', ') || 'none'}, want ${want.join(', ') || 'none'}`);
      t.ok(r.blocks.has('killed') === /^emu\/(src|bin)\//.test(file ?? ''), `${what}: the block with a killed process ${r.blocks.has('killed') ? 'chosen' : 'left out'}`);
      t.ok(r.blocks.has('partly') === /^emu\/(src|bin|test\/part)/.test(file ?? ''), `${what}: the block with a part NOT RUN ${r.blocks.has('partly') ? 'chosen' : 'left out'}`);
      if (what === 'a function no block ran') t.ok(r.never.join() === 'emu/src/a.mjs: idle', `and says so: ${r.never}`);
      if (what === 'a document') t.ok(r.unread.join() === 'docs/x.md', `no block reads it: ${r.unread}`);
      if (file) { if (was === null) fs.rmSync(at(file)); else put(file, was); }
    }
    const some = await chosen();
    t.ok(JSON.stringify([...some.blocks]) === '[["git","always: asks git"]]', `with nothing changed: ${JSON.stringify([...some.blocks])}`);
    // below CHEAP seconds; a block that is not in the record
    times.other = 0.1; t.ok((await chosen()).list.join() === 'other', 'a short block always runs'); delete times.other;
    t.ok((await changedBlocks({ names: [...names, 'new'], times, root: dir, rec: rec() })).blocks.get('new') === 'not in the record', 'a block the record does not have runs');
    // a record that says another text than git has: the module's blocks, all of them
    const lost = rec(); lost.files.get('emu/src/b.mjs').id = '0123456789abcdef';
    t.ok(names.every((b) => BESIDE.includes(b) || lost.files.get('emu/src/b.mjs').load.has(b)) && (await changedBlocks({ names, times, root: dir, rec: lost })).blocks.size === names.length, 'a text of before that git does not have');
    // a commit later: fb changed and committed, then fa in the tree. Since that commit fa's blocks; and fb's, whose
    // record is older than the commit, for they load the module. A document alone brings none of them back
    put('emu/src/b.mjs', FILES['emu/src/b.mjs'].replace('return OTHER;', 'return OTHER + 0;')); git('commit', '-q', '-a', '-m', 'three');
    put('docs/x.md', 'words\n');
    t.ok((await chosen()).list.join() === 'other' && (await chosen('HEAD')).list.join() === '', `an old record and a document: ${(await chosen('HEAD')).list}`);
    put('emu/src/a.mjs', FILES['emu/src/a.mjs'].replace('x : 0', 'x : 1'));
    const late = await chosen('HEAD');
    t.ok(late.list.join() === 'limit,other' && /older than HEAD/.test(late.blocks.get('other')), `an old record and a module: ${late.list}`);
    // the whole way: a fault is caught by what is left, the last line says what was not run; mended, the record is
    // renewed for the blocks that ran and nothing is left to do
    put('emu/src/a.mjs', FILES['emu/src/a.mjs'].replace('x < LIMIT', 'x > LIMIT'));
    const caught = all('--changed');
    t.ok(caught.rc === 1 && caught.lines.at(-1) === 'FAILED (1); 4 of 9 blocks left out by --changed', `a fault: rc ${caught.rc} ${caught.lines.at(-1)}`);
    put('emu/src/a.mjs', FILES['emu/src/a.mjs'].replace('x : 0', 'x : 1'));
    const renewed = all('--changed', '--record');
    t.ok(renewed.rc === 0 && renewed.lines.at(-1) === 'all passed; 1 not run; 4 of 9 blocks left out by --changed', `--changed --record: rc ${renewed.rc} ${renewed.lines.at(-1)} ${renewed.err}`);
    t.ok((await chosen()).list.join() === '' && rec().blocks.length === names.length && rec().files.get('emu/src/c.mjs').ran.get('C/n').size === 2, 'the record is whole and of this tree');
    for (const a of [['--dry'], ['--changed', 'HEAD', '--record'], ['--changed', '--write-times'], ['--change']]) { const u = all(...a); t.ok(u.rc === 2, `${a.join(' ')}: rc ${u.rc}, want 2`); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [what, u] of [['a module\'s items', itemUnits()], ['the committed record', recordUnits()], ['the blocks a change needs', await changedUnits()]]) {
    console.log(`${what}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    bad += u.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
