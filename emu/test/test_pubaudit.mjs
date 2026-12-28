// The publication audit (bin/pubaudit.mjs), without firmware: a throwaway git repository in a temporary directory
// with a clean first commit, a second commit that plants one bad blob, path or message per rule, and a third commit
// by an identity that is not noreply; a made-up firmware image (a plain file and a scrambled .BIN container) stands in
// for the real one.
//   pubauditTests  each rule fires on its planted blob and nowhere else; the clean commit alone is clean; --since
//                  and A..B leave out what the base holds; listings and quoted strings under their budgets pass;
//                  the public SHA-256 table is not firmware; a reviewed exception removes exactly its finding; no
//                  firmware gives a warning and no firmware finding; a .BIN cut short is warned of and its unpacked
//                  blocks are read; from a subdirectory the .gitignore rule reads the same paths
//   decodeForms    the forms a table is copied in as text (rows, comments, signed, a bare 0, u32 of small values, short
//                  word lists, a dump's lines, wrapped base64) give its bytes back, beside other numbers too
// The private markers it plants are put together at run time, so this file passes the audit itself.
//   node emu/test/test_pubaudit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { audit, decodeText, publicTables, LISTING_BUDGET, LIST_NONZERO, TEXT_RUN_MAX } from '../bin/pubaudit.mjs';
import { PERM } from '../src/fw/olyfw.mjs';

// xorshift32: the same bytes on every run
function prng(seed) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
}
const hex = (u8) => Buffer.from(u8).toString('hex');

// the made-up firmware: 64 KiB of noise with a text region, a short string, a table of 40 words below
// 0x100 and the SHA-256 round constants; and a .BIN container holding one scrambled block
function makeFirmware(dir) {
  const next = prng(0x5eed1234);
  const plain = new Uint8Array(1 << 16).map(() => next() & 0xff);
  const words = ['shutter', 'release', 'focus', 'menu', 'panel', 'state', 'ready', 'trigger', 'lens', 'mode'];
  let prose = '';
  while (prose.length < 320) prose += `${words[next() % words.length]} `;
  prose = prose.slice(0, 320);
  plain.set(new TextEncoder().encode(prose), 0x4000);
  plain[0x4000 + 320] = 0;
  const string = 'CamDrv_ObserverNotify_ShortString(%d) not ready 0123456789';
  plain.set(new TextEncoder().encode(string), 0x6000);
  plain[0x6000 + string.length] = 0;
  const small = Array.from({ length: 40 }, () => 1 + next() % 255);
  small.forEach((v, i) => new DataView(plain.buffer).setUint32(0x7000 + 4 * i, v, true));
  plain.copyWithin(0x0a10, 0x2710, 0x2730);     // (a window of the short lists' again, before them, among other bytes)
  const sha = publicTables()[0];
  plain.set(sha, 0x8000);
  fs.writeFileSync(path.join(dir, 'FAKE_PLAIN.bin'), plain);
  const body = new Uint8Array(4096).map(() => next() & 0xff);
  const scrambled = new Uint8Array(body.length);
  for (let g = 0; g < body.length; g += 16) for (let k = 0; k < 16; k++) scrambled[g + PERM[k]] = body[g + k] ^ 0xff;
  const head = new Uint8Array(32), dv = new DataView(head.buffer);
  head[0] = 0x4f; head[1] = 0x45;               // 'OE'
  dv.setUint32(12, body.length, true);
  dv.setUint16(20, 0x0100, true);               // scrambled code
  const bin = new Uint8Array(32 + body.length + 32);
  bin.set(head, 0); bin.set(scrambled, 32); bin.set(head, 32 + body.length);
  fs.writeFileSync(path.join(dir, 'FAKE_CONTAINER.BIN'), bin);
  return { plain, body, prose, string, small, sha };
}

// an objdump-style listing of bytes, 4 per line, from address `at`
const objdump = (u8, at) => Array.from({ length: Math.ceil(u8.length / 4) }, (_, i) =>
  `  ${(at + 4 * i).toString(16)}:\t${hex(u8.subarray(4 * i, 4 * i + 4)).replace(/(..)/g, '$1 ')}\tmov\td0,d1`).join('\n');
// an xxd-style dump, 16 bytes per line in groups of 2
const xxd = (u8, at) => Array.from({ length: Math.ceil(u8.length / 16) }, (_, i) =>
  `${(at + 16 * i).toString(16).padStart(8, '0')}: ${hex(u8.subarray(16 * i, 16 * i + 16)).replace(/(....)/g, '$1 ').trim()}  ................`).join('\n');

// every form decodes to a string of bytes that holds the table's, and the control, the table with one byte changed, to none
function decodeForms(ok) {
  const next = prng(0x71e5), bytes = new Uint8Array(64).map(() => next() & 0xff), small = new Uint8Array(64).map((_, i) => (i % 4 < 2 ? next() & 0x7f : 0));
  const words = (u8) => Array.from({ length: u8.length >> 2 }, (_, i) => new DataView(u8.buffer, u8.byteOffset).getUint32(4 * i, true));
  const rows = (xs, n, f) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => f(xs.slice(n * i, n * i + n), i)).join('\n');
  const x8 = (v) => `0x${v.toString(16).padStart(8, '0')}`, x = (v) => `0x${v.toString(16)}`, h2 = Array.from(bytes, (b) => `0x${b.toString(16).padStart(2, '0')}`);
  const swap = (u8) => Uint8Array.from(u8, (_, i) => u8[i ^ 3]), zero = Uint8Array.from(bytes, (b, i) => (i ? b : 0)), b64 = Buffer.from(bytes).toString('base64');
  const plus = Buffer.from(bytes);               // (its base64 has a + where the second line of 40 starts)
  plus[30] = 0xf8 | plus[30] & 3;
  const holds = (text, want) => decodeText(text).some((s) => Buffer.from(s.bytes).includes(Buffer.from(want)));
  for (const [what, text, want] of [
    ['12 words in one list', words(bytes).slice(0, 12).map(x8).join(', '), bytes.subarray(0, 48)],
    ['words in bracketed rows', rows(words(bytes).map(x8), 4, (r) => `  [${r.join(', ')}],`), bytes],
    ['bytes in rows with comments', rows(h2, 8, (r, i) => `  ${r.join(', ')},   // row ${i}, face`), bytes],
    ['bytes in rows with block comments', rows(h2, 8, (r, i) => `  /* ${i} */ ${r.join(', ')},`), bytes],
    ['C words with a suffix', rows(words(bytes).map((v) => `${x8(v)}UL`), 4, (r) => `{ ${r.join(', ')} },`), bytes],
    ['signed decimal bytes', Array.from(new Int8Array(bytes.buffer)).join(', '), bytes],
    ['0x bytes with a bare 0', ['0', ...h2.slice(1)].join(', '), zero],
    ['u32 values below 0x10000, 0x', words(small).map(x).join(', '), small],
    ['u32 values below 0x10000, decimal', words(small).join(', '), small],
    ['big-endian words', words(swap(bytes)).map(x8).join(', '), bytes],
    ['bytes in rows beside a larger number', `[[${Array.from(bytes).join(', ')}], [100000, 200000]]`, bytes],
    ['a dump of 32 digits a line', rows([...hex(bytes)], 32, (r) => r.join('')), bytes],
    ['quoted hex pieces', rows([...hex(bytes)], 32, (r) => `  '${r.join('')}' +`), bytes],
    ['base64 in lines of 40', rows([...b64], 40, (r) => r.join('')), bytes],
    ['words in rows that are line comments', rows(words(bytes).map(x8), 4, (r) => `// ${r.join(', ')},`), bytes],
    ['bytes in rows of a block comment', rows(h2, 8, (r) => ` * ${r.join(' ')}`), bytes],
    ['base64 in lines, one that starts with +', rows([...plus.toString('base64')], 40, (r) => r.join('')), plus],
    ['base64 in quoted pieces', rows([...b64], 40, (r) => `  '${r.join('')}',`), bytes],
  ]) {
    const other = Uint8Array.from(want, (b, i) => (i === 20 ? b ^ 1 : b));
    ok(holds(text, want) && !holds(text, other), `decodeText: ${what}: ${JSON.stringify(text.slice(0, 80))}`);
  }
  ok(plus.toString('base64')[40] === '+', 'the base64 with a + at a line\'s start');
  // (a regular expression overflows its stack on the one, and takes minutes on the other)
  const t0 = performance.now();
  ok(decodeText(`1${' '.repeat(1e7)}2`).length === 0 && decodeText('x1 /* '.repeat(2e5) + '1 /* '.repeat(2e5)).length > 0 && performance.now() - t0 < 10000, 'decodeText: megabytes of blanks, and of comments left open');
}

export async function pubauditTests() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  decodeForms(ok);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pubaudit-'));
  const saved = { g: process.env.GIT_CONFIG_GLOBAL, s: process.env.GIT_CONFIG_NOSYSTEM };
  process.env.GIT_CONFIG_GLOBAL = '/dev/null';
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  try {
    const repo = path.join(tmp, 'repo'), fwDir = path.join(tmp, 'fw');
    fs.mkdirSync(repo); fs.mkdirSync(fwDir);
    const fwImg = makeFirmware(fwDir);
    const git = (...args) => execFileSync('git', ['-C', repo, '-c', 'commit.gpgsign=false', ...args], { stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();
    const write = (p, data) => { fs.mkdirSync(path.dirname(path.join(repo, p)), { recursive: true }); fs.writeFileSync(path.join(repo, p), data); };
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'tester');
    git('config', 'user.email', 'tester@users.noreply.github.com');

    // 1. clean: code, a digest, a fill, a noreply address, a quoted short string, a short listing, the SHA-256 table
    const sha = Array.from({ length: 64 }, (_, i) => `0x${new DataView(fwImg.sha.buffer).getUint32(4 * i, true).toString(16).padStart(8, '0')}`);
    const clean = {
      'README.md': '# demo\n\nCo-Authored-By: Someone <noreply@anthropic.com>\n',
      'src/main.mjs': 'export const add = (a, b) => a + b;\n',
      'golden.json': JSON.stringify({ digest: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', fill: 'a5'.repeat(200) }) + '\n',
      'docs/strings.md': `The firmware logs \`${fwImg.string}\` when it waits.\n`,
      'docs/excerpt.dis': `${objdump(fwImg.plain.subarray(0x3800, 0x3800 + 96), 0x3800)}\n`,
      'src/ids.mjs': `const IDS = [${fwImg.small.slice(0, 14).join(', ')}], TABLE = [${Array.from(fwImg.plain.subarray(0x2600, 0x2600 + 40)).join(', ')}];\n`,
      'src/sha.mjs': `const K = [\n  ${sha.join(', ')}];\n`,
    };
    for (const [p, d] of Object.entries(clean)) write(p, d);
    write('.gitignore', '*.secret\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'clean start');
    const c1 = git('rev-parse', 'HEAD');

    // 2. one plant per rule
    const home = ['', 'Users', 'alice', 'work'].join('/'), session = ['.claude', 'settings.json'].join('/');
    const next = prng(0xabcdef01);
    const B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const token = Array.from({ length: 48 }, () => B62[next() % 62]).join('');
    const chunk = (o, n = 64) => fwImg.plain.subarray(o, o + n);
    const planted = {
      'fw/notes.txt': 'not firmware, but under fw/\n',
      'emu/out/trace.txt': 'run output\n',
      [session]: '{}\n',
      'notes.txt.swp': 'swap\n',
      'keys.secret': 'ignored by the repository\n',
      'big.txt': 'x'.repeat(5000) + '\n',
      'blob.dat': Uint8Array.from([0, 1, 2, ...chunk(0x1000), 0, 0]),
      'docs/home.md': `see ${home}/notes\n`,
      'docs/mail.md': `write to ${'alice'}@${'corp.io'}\n`,
      'docs/marker.md': `the ${'zebra'}-${'owl'} project\n`,
      'docs/conf.md': `the ${'quokka'}-${'den'} host\n`,
      'docs/gh.md': `token ${'gh'}${'p_'}${'a1B2'.repeat(9)}\n`,
      'docs/key.md': `${'-----BEGIN '}${'OPENSSH PRIVATE'}${' KEY-----'}\n`,
      'docs/entropy.md': `value ${token}\n`,
      'docs/hexlit.md': `${hex(new Uint8Array(70).map(() => next() & 0xff))}\n`,
      'docs/datauri.md': `![x](${'data:'}${'image/png;base64,'}iVBORw0KGgo=)\n`,
      'docs/fwhex.md': `bytes: ${hex(chunk(0x2000))}\n`,
      'src/table.c': `static const unsigned char t[] = {\n  ${Array.from(chunk(0x2100), (b) => `0x${b.toString(16).padStart(2, '0')}`).join(', ')}\n};\n`,
      'src/words.mjs': `export const W = [${Array.from({ length: 16 }, (_, i) => `0x${new DataView(chunk(0x2200).buffer, chunk(0x2200).byteOffset).getUint32(4 * i, true).toString(16).padStart(8, '0')}`).join(', ')}];\n`,
      'data/dec.json': `${JSON.stringify(Array.from(chunk(0x2300)))}\n`,
      'src/short.mjs': `const S = [${Array.from({ length: 12 }, (_, i) => new DataView(chunk(0x2704, 48).buffer, 0x2704).getUint32(4 * i, true)).join(', ')}];\n`,
      'src/short47.mjs': `const S = [${Array.from(chunk(0x2801, 47)).join(', ')}];\n`,
      'src/small.mjs': `const T = [${fwImg.small.join(', ')}];\n`,
      'src/rows.mjs': `const R = [\n${Array.from({ length: 4 }, (_, i) => `  [${Array.from(chunk(0x2500 + 16 * i, 16)).join(', ')}],   // ${i}`).join('\n')}\n];\n`,
      'docs/b64.md': `${Buffer.from(chunk(0x2400)).toString('base64')}\n`,
      'docs/scrambled.md': `${hex(fwImg.body.subarray(0x100, 0x140))}\n`,
      'docs/big.dis': `${objdump(chunk(0x3000, LISTING_BUDGET + 96), 0x3000)}\n`,
      'docs/dump.txt': `${xxd(chunk(0x5000, LISTING_BUDGET + 96), 0x5000)}\n`,
      'docs/prose.md': `${fwImg.prose}\n`,
    };
    for (const [p, d] of Object.entries(planted)) write(p, d);
    git('add', '-A');
    git('add', '-f', 'keys.secret');
    git('update-index', '--add', '--cacheinfo', `160000,${c1},sub`);
    git('commit', '-q', '-m', `plant everything\n\nnotes in ${home}/plan.txt`);
    const c2 = git('rev-parse', 'HEAD');
    git('config', '--add', 'pubaudit.marker', `${'quokka'}-${'den'}`);

    // 3. not a noreply identity
    write('docs/later.md', 'later\n');
    git('add', '-A');
    git('-c', `user.email=${'alice'}@${'corp.io'}`, 'commit', '-q', '-m', 'later');

    const opts = { repo, fw: [fwDir], markers: [`${'zebra'}-${'owl'}`], maxSize: 4096 };
    const full = await audit({ ...opts, refs: ['HEAD'] });
    const has = (r, rule, p, re = null) => r.findings.some((f) => f.rule === rule && f.path === p && (!re || re.test(f.detail)));
    const expect = [
      ['path', 'fw/notes.txt'], ['path', 'emu/out/trace.txt'], ['path', session], ['path', 'notes.txt.swp'],
      ['path', 'keys.secret', /gitignore/], ['gitlink', 'sub'], ['size', 'big.txt'], ['binary', 'blob.dat'],
      ['private-path', 'docs/home.md'], ['private-path', '(commit message)'], ['email', 'docs/mail.md'],
      ['marker', 'docs/marker.md'], ['marker', 'docs/conf.md'], ['secret', 'docs/gh.md', /GitHub/],
      ['secret', 'docs/key.md', /private key/], ['secret', 'docs/entropy.md', /high-entropy/], ['hex-literal', 'docs/hexlit.md'],
      ['base64', 'docs/datauri.md'], ['identity', '(commit)'],
      ['firmware', 'blob.dat', /raw content/], ['firmware', 'docs/fwhex.md', /hex run/], ['firmware', 'src/table.c', /number list/],
      ['firmware', 'src/words.mjs', /number list/], ['firmware', 'data/dec.json', /number list/], ['firmware', 'src/small.mjs', /number list/],
      ['firmware', 'src/short.mjs', /48 bytes decoded from a number list/], ['firmware', 'src/short47.mjs', /47 bytes decoded from a number list/],
      ['firmware', 'src/rows.mjs', /64 bytes decoded from a number list/], ['firmware', 'docs/b64.md', /base64/],
      ['firmware', 'docs/scrambled.md', /descrambled/], ['firmware', 'docs/big.dis', /listing/], ['firmware', 'docs/dump.txt', /listing/],
      ['firmware', 'docs/prose.md', /of the text/],
    ];
    for (const [rule, p, re] of expect) ok(has(full, rule, p, re), `${rule} fires on ${p}${re ? ` (${re.source})` : ''}`);
    const cleanHits = full.findings.filter((f) => f.path in clean || f.path === '.gitignore' || f.path === 'docs/later.md');
    ok(!cleanHits.length, `no finding on the clean files (${cleanHits.map((f) => `${f.rule} ${f.path}`).join(', ')})`);
    ok(full.warnings.length === 0 && full.fwFiles === 2, 'both made-up firmware files are read, no warning');

    const base = await audit({ ...opts, refs: [c1] });
    ok(base.findings.length === 0, `the clean commit alone is clean (${base.findings.map((f) => `${f.rule} ${f.path}`).join(', ')})`);
    ok(clean['docs/excerpt.dis'] && 96 <= LISTING_BUDGET && fwImg.string.length <= TEXT_RUN_MAX && 14 < LIST_NONZERO, 'the clean listing, string and number list are within their budgets');

    for (const r of [await audit({ ...opts, refs: ['HEAD'], since: [c2] }), await audit({ ...opts, refs: [`${c2}..HEAD`] })]) {
      ok(r.commits === 1 && r.findings.length === 1 && r.findings[0].rule === 'identity', `since the plant commit: only the identity (${r.findings.map((f) => `${f.rule} ${f.path}`).join(', ')})`);
    }

    const blobId = git('rev-parse', `${c2}:blob.dat`);
    const allowed = await audit({ ...opts, refs: ['HEAD'], allow: [{ rule: 'binary', path: 'blob.dat', blob: blobId.slice(0, 12), reason: 'test' }] });
    ok(!has(allowed, 'binary', 'blob.dat') && has(allowed, 'firmware', 'blob.dat'), 'a reviewed exception removes its finding only');
    ok(allowed.findings.length === full.findings.length - 1, 'and nothing else');
    const wrongBlob = await audit({ ...opts, refs: ['HEAD'], allow: [{ rule: 'binary', path: 'blob.dat', blob: 'f'.repeat(12), reason: 'test' }] });
    ok(has(wrongBlob, 'binary', 'blob.dat'), 'an exception pinned to another blob does not apply');

    const noFw = await audit({ ...opts, refs: ['HEAD'], fw: [path.join(tmp, 'none')] });
    ok(noFw.warnings.some((w) => /firmware rule did not run/.test(w)) && !noFw.findings.some((f) => f.rule === 'firmware'), 'no firmware: a warning, no firmware findings');

    // a .BIN cut inside its second block: its good unpacked copy beside it is read, and the cut is said
    const cutDir = path.join(tmp, 'cut'), two = fs.readFileSync(path.join(fwDir, 'FAKE_CONTAINER.BIN'));
    fs.mkdirSync(cutDir);
    const second = Buffer.from(two);
    second.writeUInt16LE(0, 20);                  // (its kind: a plain block)
    second.set(fwImg.plain.subarray(0x2000, 0x3000), 32);
    fs.writeFileSync(path.join(cutDir, 'CUT.BIN'), Buffer.concat([two, second.subarray(0, 2048)]));
    fs.writeFileSync(path.join(cutDir, 'CUT.BIN.blk00001000.bin'), fwImg.plain.subarray(0x2000, 0x3000));
    const cut = await audit({ ...opts, refs: ['HEAD'], fw: [cutDir] });
    ok(has(cut, 'firmware', 'docs/fwhex.md') && has(cut, 'firmware', 'docs/scrambled.md') && cut.warnings.length === 1 && /CUT\.BIN: a damaged container \(body overruns file at 0x1040\)/.test(cut.warnings[0]),
      `a .BIN cut short: ${cut.warnings.join('; ')}`);

    // from a subdirectory: a pattern anchored at the root
    write('.gitignore', '*.secret\n/refs/*.zip\n');
    write('refs/a.zip', 'text\n');
    write('sub2/x.txt', 'x\n');
    git('add', '.gitignore', 'sub2/x.txt');
    git('add', '-f', 'refs/a.zip');
    git('commit', '-q', '-m', 'an ignored path');
    for (const dir of [repo, path.join(repo, 'sub2')]) {
      const r = await audit({ ...opts, repo: dir, refs: ['HEAD'], since: ['HEAD~1'] });
      ok(r.findings.length === 1 && has(r, 'path', 'refs/a.zip', /gitignore/), `an ignored path, the audit run in ${path.relative(tmp, dir)}: ${r.findings.map((f) => `${f.rule} ${f.path}`).join(', ')}`);
    }

    const k = publicTables()[0], dv = new DataView(k.buffer);
    ok(dv.getUint32(0, true) === 0x428a2f98 && dv.getUint32(252, true) === 0xc67178f2, 'the SHA-256 round constants are computed right (first and last)');
  } finally {
    if (saved.g === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = saved.g;
    if (saved.s === undefined) delete process.env.GIT_CONFIG_NOSYSTEM; else process.env.GIT_CONFIG_NOSYSTEM = saved.s;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await pubauditTests();
  console.log(`publication audit: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
