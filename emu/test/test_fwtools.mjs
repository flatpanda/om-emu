// The firmware tools in tools/ that are not part of the lab, on files made here (no firmware):
//   olyfwUnits     tools/olyfw.py on a container of two made-up blocks: whole (exit 0, no error line), cut inside its
//                  second block (that block's head and "body overruns file", exit 1, no traceback; with --dump the whole
//                  first block is written and nothing of the cut one), and with bytes after the last block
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

export function fwtoolsUnits() {
  const t = tester();
  olyfwUnits(t);
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = fwtoolsUnits();
  console.log(`firmware tools (tools/olyfw.py): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
