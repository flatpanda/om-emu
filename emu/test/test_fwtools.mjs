// The two firmware tools in tools/ that are not part of the lab, on files and replies made here (no firmware, no network):
//   olyfwUnits     tools/olyfw.py on a container of two made-up blocks: whole (exit 0, no error line), cut inside its
//                  second block (that block's head and "body overruns file", exit 1, no traceback; with --dump the whole
//                  first block is written and nothing of the cut one), and with bytes after the last block
//   downloadUnits  tools/omfw_download.sh with a curl of the test's first in PATH, which answers the updater's request
//                  with a made-up reply and the .BIN's URL as told: the file under its name; an HTTP error of either
//                  request (curl exits 22 for one only with -f) and a file of another length than the reply's file_size
//                  end with exit status not 0 and no file of that name. A grep of the test's answers the script's
//                  `grep -oP`, which macOS's has not
//   node emu/test/test_fwtools.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeHead, noise, packBlock } from './test_fwcheck.mjs';
import { notRun } from './testrun.mjs';

const TOOLS = path.resolve(new URL('../../tools', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const inTmp = (fn) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-fwtools-'));
  try { return fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
const said = (r) => `rc ${r.status} ${(r.stdout ?? '').trim()} | ${(r.stderr ?? '').trim().slice(-300)}`;

function olyfwUnits(t) {
  if (spawnSync('python3', ['-I', '-c', '']).status !== 0) return notRun('tools/olyfw.py on a cut container', 'no python3');
  inTmp((dir) => {
    const one = packBlock(makeHead({ model: 0x1430, len: 256 }), noise(256)), two = packBlock(makeHead({ model: 0x1430, len: 512, kind: 1 }), noise(512, 2));
    const whole = Buffer.concat([one, two]), run = (name, u8, ...more) => {
      fs.writeFileSync(path.join(dir, name), u8);
      return spawnSync('python3', ['-I', path.join(TOOLS, 'olyfw.py'), name, ...more], { cwd: dir, encoding: 'utf8' });
    };
    const w = run('whole.BIN', whole);
    t.ok(w.status === 0 && /blocks=2\n/.test(w.stdout) && (w.stdout.match(/cksum_ok=True ends_ok=True/g) ?? []).length === 2 && !/overruns|trailing/.test(w.stdout), `olyfw.py, a whole container: ${said(w)}`);
    const c = run('cut.BIN', whole.subarray(0, one.length + 200), '--dump');
    t.ok(c.status === 1 && !/Traceback/.test(c.stderr) && /@0x00000140 OE model=1430 .* len=0x200 .* scram=True cksum_ok=None/.test(c.stdout) &&
      /\n +body overruns file: the head gives 512 bytes, the file has 168 after it/.test(c.stdout), `olyfw.py, a container cut in its second block: ${said(c)}`);
    t.ok(fs.readdirSync(dir).filter((f) => f.startsWith('cut.BIN.blk')).join() === 'cut.BIN.blk00000000.OE.0100.bin', `olyfw.py --dump of it: ${fs.readdirSync(dir)}`);
    const x = run('more.BIN', Buffer.concat([whole, Buffer.alloc(5)]));
    t.ok(x.status === 0 && /trailing @ 0x380: 0{10} \(remaining 5 bytes\)/.test(x.stdout), `olyfw.py, bytes after the last block: ${said(x)}`);
  });
}

function downloadUnits(t) {
  const NAME = 'OLY_E_999_1000_0000_0000.BIN', BIN = 'made-up firmware', CURL = `
    const a = process.argv.slice(2), fail = a.some((x) => /^-[a-zA-Z]*f/.test(x) || x === '--fail'), out = a.indexOf('-o');
    const [status, body] = JSON.parse(process.env.ANSWERS)[a.at(-1).includes('fcache.do') ? 0 : 1];
    if (status >= 400 && fail) { console.error('curl: (22) The requested URL returned error: ' + status); process.exit(22); }
    if (out >= 0) require('fs').writeFileSync(a[out + 1], body); else process.stdout.write(body);`;
  const GREP = `
    const re = new RegExp(process.argv.at(-1), 'g'), m = require('fs').readFileSync(0, 'utf8').match(re);
    if (process.argv[2] !== '-oP') throw new Error('grep ' + process.argv.slice(2));
    if (m) console.log(m.join('\\n')); process.exit(m ? 0 : 1);`;
  inTmp((dir) => {
    for (const [name, code] of [['curl', CURL], ['grep', GREP]]) {
      fs.writeFileSync(path.join(dir, `${name}.cjs`), code);
      fs.writeFileSync(path.join(dir, name), `#!/bin/sh\nexec "${process.execPath}" "${path.join(dir, name)}.cjs" "$@"\n`, { mode: 0o755 });
    }
    const reply = (size) => `<r><file_name>${NAME}</file_name>${size === null ? '' : `<file_size>${size}</file_size>`}<url>https://cdn.invalid/${NAME}?a=1&amp;b=2</url></r>`;
    let n = 0;
    const run = (api, bin) => {
      const to = path.join(dir, `out${n++}`), r = spawnSync('bash', [path.join(TOOLS, 'omfw_download.sh'), 'E999', to], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, ANSWERS: JSON.stringify([api, bin]) } });
      const f = path.join(to, NAME);
      return { r, file: fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null };
    };
    const good = run([200, reply(BIN.length)], [200, BIN]);
    t.ok(good.r.status === 0 && good.file === BIN, `omfw_download.sh, a whole file: ${said(good.r)} ${good.file}`);
    for (const [what, api, bin, re] of [
      ['the CDN answers 403', [200, reply(BIN.length)], [403, 'Access Denied'], /the download failed/],
      ['a file of another length', [200, reply(BIN.length)], [200, BIN.slice(1)], new RegExp(`${BIN.length - 1} bytes, the updater's reply gives ${BIN.length} `)],
      ['a reply without file_size', [200, reply(null)], [200, BIN], /gives no file_size/],
      ['the updater answers 500', [500, 'oops'], [200, BIN], /returned error: 500/],
      ['a reply that names no firmware', [200, '<r></r>'], [200, BIN], /no fw for E999/]]) {
      const x = run(api, bin);
      t.ok(x.r.status > 0 && x.file === null && re.test(x.r.stdout + x.r.stderr), `omfw_download.sh, ${what}: ${said(x.r)}, the file ${x.file}`);
    }
  });
}

export function fwtoolsUnits() {
  const t = tester();
  olyfwUnits(t);
  downloadUnits(t);
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = fwtoolsUnits();
  console.log(`firmware tools (tools/olyfw.py, tools/omfw_download.sh): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
