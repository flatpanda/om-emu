// The tools in tools/ that are not part of the lab, and bin/fw-survey.mjs's survey, on files, replies and stand-in
// programs made here (no firmware, no network):
//   olyfwUnits     tools/olyfw.py on a container of two made-up blocks: whole (exit 0, no error line), cut inside its
//                  second block (that block's head and "body overruns file", exit 1, no traceback; with --dump the whole
//                  first block is written and nothing of the cut one), and with bytes after the last block; damaged (a
//                  body byte, a tail that differs from its head with the sum right, the second head's type): exit 1 with
//                  the reason, --dump writes the good blocks alone; no block at all: exit 1;
//                  bin/fw-survey.mjs survey says BAD and exits 1 too
//   downloadUnits  tools/omfw_download.sh with a curl of the test's first in PATH, which answers the updater's request
//                  with a made-up reply and the .BIN's URL as told: the file under its name; an HTTP error of either
//                  request (curl exits 22 for one only with -f) and a file of another length than the reply's file_size
//                  end with exit status not 0 and no file of that name. A grep of the test's answers the script's
//                  `grep -oP`, which macOS's has not
//   disUnits       tools/mn10300dis.sh with an objdump of the test's: the offset, length and base are hex with and without
//                  0x, anything else exits 2
//   exitUnits      tools/fenykl/replay.mjs on logs of one engine call (the same, a difference, no call) and
//                  tools/m4-oracle/objcheck.mjs on a made-up image with an objdump of the test's (the same, another
//                  mnemonic, another length, a line missing): exit 0 for the first alone
//   rspUnits       tools/m4-oracle/rsp.mjs on a socket of the test's: a stub's `E14` or empty reply is an error, no value
//   oracleUnits    tools/m4-oracle/oracle.mjs with a qemu-system-arm of the test's: a request it refuses ends the oracle
//                  and that process with it; a port in use and a QEMU that ends early exit 2 (needs a local port)
//   a53Units       the A53 oracle's (tools/a53-oracle), without a QEMU: iscports.mjs on a made-up listing (a register
//                  written over by a load, a call or a conditional mov is `?`, not the mov before it); qdts.mjs on a
//                  made-up tree, and a tree without one of the four texts it edits, or with one twice (exit 1, that text
//                  named, no file); iscpeer.mjs live against a FIFO nobody drains and then drained: a send that finds it
//                  full goes out when there is room, in order, and one that never does is logged as not sent
//   runIscUnits    run-isc.sh with a QEMU, dtc and guest of the test's: a QEMU that opens its sockets after 2.6 s is
//                  waited for and gets its cont, and the RAM dump is the 81 MiB dmesg.mjs reads; one that ends at once,
//                  and a monitor that refuses, end the script with an error; no QEMU is left running in any of them
//   node emu/test/test_fwtools.mjs
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeHead, noise, packBlock } from './test_fwcheck.mjs';
import { notRun } from './testrun.mjs';
import { Rsp } from '../../tools/m4-oracle/rsp.mjs';
import { PROLOGUE_END } from './m4cases.mjs';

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
    // damaged ones: a block that must not be used is not written, and the exit status says so
    const edited = (off) => { const u8 = Buffer.from(whole); u8[off] ^= 1; return u8; };
    const ends = Buffer.concat([packBlock(makeHead({ model: 0x1430, len: 256 }), noise(256), { edit: (tail) => { tail[16] ^= 1; } }), two]);
    for (const [name, u8, re, dumped] of [
      ['body', edited(40), /cksum_ok=False ends_ok=True\n +damaged: the checksum total is 0x[0-9a-f]{8}, not 0; not written\n/, '00000140.OE.0101'],
      ['ends', ends, /cksum_ok=True ends_ok=False\n +damaged: the head and the tail differ; not written\n/, '00000140.OE.0101'],
      ['type', edited(one.length), /trailing @ 0x140: .*\n +not a block head: the walk stopped here/, '00000000.OE.0100']]) {
      const d = run(`${name}.BIN`, u8, '--dump'), files = fs.readdirSync(dir).filter((f) => f.startsWith(`${name}.BIN.blk`)).join();
      t.ok(d.status === 1 && re.test(d.stdout) && files === `${name}.BIN.blk${dumped}.bin`, `olyfw.py --dump, damaged (${name}): ${said(d)}, wrote ${files}`);
    }
    const p = run('pad.BIN', Buffer.concat([whole, Buffer.alloc(7, 0xff)]));
    t.ok(p.status === 0 && /remaining 7 bytes/.test(p.stdout), `olyfw.py, 0xff padding after the last block: ${said(p)}`);
    for (const n of [0, 64]) { const e = run('none.BIN', Buffer.alloc(n)); t.ok(e.status === 1 && /no block in this file/.test(e.stdout), `olyfw.py, ${n} zero bytes and no block: ${said(e)}`); }
  });
}

function surveyUnits(t) {
  inTmp((dir) => {
    // no main block, so that no image is searched
    const good = Buffer.from(packBlock(makeHead({ model: 0x1430, len: 512, kind: 1 }), noise(512))), bad = Buffer.from(good);
    bad[40] ^= 1;
    for (const [name, u8, status, word] of [['good', good, 0, 'ok'], ['bad', bad, 1, 'BAD']]) {
      const f = path.join(dir, `OLY_E_999_${name}.BIN`);
      fs.writeFileSync(f, u8);
      const r = spawnSync(process.execPath, [path.join(TOOLS, '../emu/bin/fw-survey.mjs'), 'survey', f], { encoding: 'utf8' });
      t.ok(r.status === status && r.stdout.includes(`\t1\t${word}\t`), `fw-survey.mjs survey, checksums ${name}: ${said(r)}`);
    }
  });
}

// an executable of the test's in dir: node on the code (CommonJS)
function standIn(dir, name, code) {
  fs.writeFileSync(path.join(dir, `${name}.cjs`), code);
  fs.writeFileSync(path.join(dir, name), `#!/bin/sh\nexec "${process.execPath}" "${path.join(dir, name)}.cjs" "$@"\n`, { mode: 0o755 });
}

function disUnits(t) {
  inTmp((dir) => {
    fs.copyFileSync(path.join(TOOLS, 'mn10300dis.sh'), path.join(dir, 'mn10300dis.sh'));
    standIn(dir, 'mn10300-objdump', 'const a = process.argv.slice(2); console.log(a.find((x) => x.startsWith("--adjust-vma")), require("fs").readFileSync(a.at(-1)).toString("hex"));');
    const block = path.join(dir, 'block.bin');
    fs.writeFileSync(block, Uint8Array.from({ length: 512 }, (_, i) => i & 0xff));
    const run = (...a) => spawnSync('bash', [path.join(dir, 'mn10300dis.sh'), block, ...a], { encoding: 'utf8' });
    for (const [args, vma, first, n] of [[['0x100', '0x10'], 0x50000100, 0, 16], [['100', '10'], 0x50000100, 0, 16], [['0010', '08'], 0x50000010, 16, 8], [['1a', '2', '60000000'], 0x6000001a, 26, 2]]) {
      const r = run(...args), want = `--adjust-vma=0x${vma.toString(16)} ${Buffer.from(Array.from({ length: n }, (_, i) => first + i)).toString('hex')}\n`;
      t.ok(r.status === 0 && r.stdout === want, `mn10300dis.sh ${args.join(' ')}: ${said(r)}`);
    }
    for (const args of [['0x10', 'len'], ['16+4', '8'], ['10']]) { const r = run(...args); t.ok(r.status === 2 && /not a hex number/.test(r.stderr) && !r.stdout, `mn10300dis.sh ${args.join(' ')}: ${said(r)}`); }
  });
}

function exitUnits(t) {
  inTmp((dir) => {
    const log = path.join(dir, 'log.jsonl');
    const call = (count) => [{ ev: 'e', eid: 1, test: 'made up' }, { ev: 'e.finish', eid: 1, mid: null, args: [], ret: null, eng: ['', count, 2, []] }].map((x) => JSON.stringify(x) + '\n').join('');
    for (const [what, text, status, re] of [['the same', call(0), 0, /ok: 1, bad: 0/], ['a difference', call(1), 1, /ok: 0, bad: 1/], ['no call', '', 1, /nothing was replayed/]]) {
      fs.writeFileSync(log, text);
      const r = spawnSync(process.execPath, [path.join(TOOLS, 'fenykl/replay.mjs'), log], { encoding: 'utf8' });
      t.ok(r.status === status && re.test(r.stdout), `replay.mjs, ${what}: ${said(r)}`);
    }
    // an image of 99 vectors, the first handler `movs r0, #0; bx lr` right after them
    const img = Buffer.alloc(400), at = 0x0800018c, image = path.join(dir, 'image.bin');
    img.writeUInt32LE(at | 1, 4); img.writeUInt16LE(0x2000, 396); img.writeUInt16LE(0x4770, 398);
    fs.writeFileSync(image, img);
    standIn(dir, 'objdump', 'process.stdout.write(process.env.LISTING);');
    const row = (a, code, mn) => ` ${a.toString(16)}:\t${code}      \t${mn}\n`, movs = row(at, '2000', 'movs\tr0, #0'), bx = row(at + 2, '4770', 'bx\tlr');
    for (const [what, LISTING, status] of [['the same', movs + bx, 0], ['another mnemonic', movs + row(at + 2, '4770', 'blx\tlr'), 1], ['another length', movs + row(at + 2, '4770 0000', 'bx\tlr'), 1], ['a line missing', movs, 1]]) {
      const r = spawnSync(process.execPath, [path.join(TOOLS, 'm4-oracle/objcheck.mjs'), image, '--scratch', path.join(dir, 'scratch')], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, LISTING } });
      t.ok(r.status === status && /^census instructions 2 in 1 runs/.test(r.stdout), `objcheck.mjs, ${what}: ${said(r)}`);
    }
  });
}

async function rspUnits(t) {
  let answer = '';
  const on = {}, sum = (s) => [...s].reduce((n, c) => (n + c.charCodeAt(0)) & 0xff, 0).toString(16).padStart(2, '0');
  const rsp = new Rsp({ setNoDelay() {}, on: (ev, fn) => { on[ev] = fn; }, write: (s) => { if (s[0] === '$') queueMicrotask(() => on.data(Buffer.from(`$${answer}#${sum(answer)}`))); } });
  const outcome = async (reply, ask) => { answer = reply; try { return await ask(); } catch (e) { return e.message; } };
  t.ok(await outcome('44332211', () => rsp.readReg(47)) === 0x11223344, 'rsp.mjs readReg: a register');
  t.ok(await outcome('1122334455667788', () => rsp.readHex(26, 16)) === '1122334455667788', 'rsp.mjs readHex: a D register');
  t.ok((await outcome('00'.repeat(68), () => rsp.readAll())).length === 136, 'rsp.mjs readAll: 17 registers');
  t.ok(await outcome('OK', () => rsp.unbreak(16)) === undefined && await outcome('OK', () => rsp.writeHex(26, '00')) === undefined, 'rsp.mjs: OK taken');
  for (const [what, ask] of [['readReg', () => rsp.readReg(47)], ['readHex', () => rsp.readHex(26, 16)], ['readAll', () => rsp.readAll()], ['writeHex', () => rsp.writeHex(26, '00')], ['unbreak', () => rsp.unbreak(16)]])
    for (const reply of ['E14', '']) { const got = await outcome(reply, ask); t.ok(/^gdbstub: /.test(got), `rsp.mjs ${what} answered '${reply}': ${got}`); }
}

async function oracleUnits(t) {
  const srv = net.createServer();
  try { await new Promise((res, rej) => { srv.once('error', rej); srv.listen(0, '127.0.0.1', res); }); } catch (e) { return notRun('tools/m4-oracle/oracle.mjs with a stand-in QEMU', `no local port: ${e.code}`); }
  const { port } = srv.address();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-fwtools-')), pidFile = path.join(dir, 'pid');
  try {
    // a gdbstub that says OK to everything, stops at the prologue's end and has no system registers (`p` answers E14)
    standIn(dir, 'qemu-system-arm', `
      if (process.argv[2] === '--version') { console.log('QEMU made up'); process.exit(0); }
      if (process.env.ENDS) process.exit(3);
      require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
      const sum = (s) => [...s].reduce((n, c) => (n + c.charCodeAt(0)) & 0xff, 0).toString(16).padStart(2, '0');
      const regs = '00'.repeat(60) + '${Buffer.from(new Uint32Array([PROLOGUE_END]).buffer).toString('hex')}' + '00'.repeat(4);
      require('net').createServer((s) => s.on('data', (d) => { for (const [, p] of d.toString('latin1').matchAll(/\\$([^#]*)#../g)) {
        const r = p === 'g' ? regs : p === 'c' || p === '?' ? 'T05' : p[0] === 'p' ? 'E14' : 'OK'; s.write('$' + r + '#' + sum(r)); } }))
        .listen(Number(process.argv.find((x) => x.startsWith('tcp:')).split(':')[2]), '127.0.0.1');
      setTimeout(() => process.exit(0), 60000);`);
    const run = (env = {}) => spawnSync(process.execPath, [path.join(TOOLS, 'm4-oracle/oracle.mjs'), '--cases', '1', '--port', String(port)],
      { encoding: 'utf8', timeout: 40000, env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, ...env } });
    const busy = run();
    t.ok(busy.status === 2 && /port \d+: .*EADDRINUSE/.test(busy.stderr) && !fs.existsSync(pidFile), `oracle.mjs, its port in use: ${said(busy)}`);
    await new Promise((res) => srv.close(res));
    const early = run({ ENDS: '1' });
    t.ok(early.status === 2 && /qemu-system-arm ended early \(3\)/.test(early.stderr), `oracle.mjs, a QEMU that ends at once: ${said(early)}`);
    const r = run();
    t.ok(r.status === 1 && /gdbstub: read register 47: E14/.test(r.stderr), `oracle.mjs, a stub without BASEPRI: ${said(r)}`);
    const pid = fs.existsSync(pidFile) ? Number(fs.readFileSync(pidFile, 'utf8')) : 0;
    const lives = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (const until = Date.now() + 10000; pid && lives() && Date.now() < until;) await new Promise((res) => setTimeout(res, 50));
    const left = pid > 0 && lives();
    if (left) process.kill(pid, 'SIGKILL');
    t.ok(pid > 0 && !left, `oracle.mjs leaves its QEMU behind when a request throws (pid ${pid})`);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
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
    standIn(dir, 'curl', CURL);
    standIn(dir, 'grep', GREP);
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

const A53 = path.join(TOOLS, 'a53-oracle');
const DTS = `/ {
  gic { reg = <0x00 0xa0080000 0x00 0x10000 0x00 0xa00c0000 0x00 0x40000>; };
  chosen { bootargs = "ro slram=mtd0,0x05140000,+0xec0000 init=/temproot debug"; };
  memory@0x00040000 { device_type = "memory"; reg = <0x00 0x40000 0x00 0x5100000>; };
};
`;
function a53Units(t) {
  const node = (dir, ...a) => spawnSync(process.execPath, a, { cwd: dir, encoding: 'utf8' });
  inTmp((dir) => {
    const at = ['mov\tr0, #1', 'bl\t10abc <ISC_send@plt>'], listing = (rows) => '00010000 <f>:\n' + rows.map((r, i) => `   ${(0x10000 + 4 * i).toString(16)}:\t${r}`).join('\n') + '\n';
    for (const [what, rows, want] of [
      ['two immediates', ['mov\tr1, #3', ...at], 'node 1, port 3'],
      ['other registers written between', ['mov\tr1, #3', 'ldr\tr2, [r5]', 'str\tr1, [r6, #4]', 'cmp\tr1, #0', 'beq\t10040 <f+0x40>', ...at], 'node 1, port 3'],
      ['the port loaded after', ['mov\tr1, #3', 'ldr\tr1, [r5]', ...at], 'node 1, port ?'],
      ['a register mov after', ['mov\tr1, #3', 'mov\tr1, r7', ...at], 'node 1, port ?'],
      ['a conditional mov after', ['mov\tr1, #3', 'moveq\tr1, #4', ...at], 'node 1, port ?'],
      ['a pair loaded after', ['mov\tr1, #3', 'ldrd\tr0, [r5]', ...at], 'node 1, port ?'],
      ['a pop after', ['mov\tr1, #3', 'pop\t{r0-r2, r4}', ...at], 'node 1, port ?'],
      ['a write-back after', ['mov\tr1, #3', 'str\tr2, [r1, #4]!', ...at], 'node 1, port ?'],
      ['a move to a VFP register between', ['mov\tr1, #3', 'vmov\ts0, r1', ...at], 'node 1, port 3'],
      ['a return between', ['mov\tr1, #3', 'pop\t{r4, pc}', ...at], 'node 1, port ?'],
      ['a conditional return between', ['mov\tr1, #3', 'popeq\t{r4, pc}', ...at], 'node 1, port 3'],
      ['a call before', ['mov\tr1, #3', 'blx\tr4', ...at], 'node 1, port ?'],
      ['the node a call returned', ['mov\tr1, #3', 'mov\tr0, #9', 'bl\t10100 <getnode>', at[1]], 'node ?, port ?']]) {
      fs.writeFileSync(path.join(dir, 'd.dis'), listing(rows));
      const r = node(dir, path.join(A53, 'iscports.mjs'), 'd.dis');
      t.ok(r.stdout.trim() === `d.dis ISC_send(${want}) x1`, `iscports.mjs, ${what}: want ${want}: ${said(r)}`);
    }
    const tree = (text) => {
      fs.rmSync(path.join(dir, 'out.dts'), { force: true });
      fs.writeFileSync(path.join(dir, 'in.dts'), text);
      const r = node(dir, path.join(A53, 'qdts.mjs'), 'in.dts', 'out.dts');
      return { r, out: fs.existsSync(path.join(dir, 'out.dts')) ? fs.readFileSync(path.join(dir, 'out.dts'), 'utf8') : null };
    };
    const g = tree(DTS);
    t.ok(g.r.status === 0 && ['0x00 0x8000000 0x00 0x10000', 'slram=mtd0,0x45140000,', 'init=/temproot debug mem=0x5140000', 'reg = <0x00 0x40040000 0x00 0x5100000>'].every((x) => g.out?.includes(x)), `qdts.mjs, the tree's four edits: ${said(g.r)} ${g.out}`);
    for (const [name, text] of [["the GIC's reg", DTS.replace('0x00 0xa0080000', '0x0 0xa0080000')], ['slram= in bootargs', DTS.replace('slram=mtd0', 'slram=mtd1')],
      ['the memory node', DTS.replace('memory@0x00040000', 'memory@40000')], ['init= in bootargs', DTS.replace('temproot debug', 'temproot')], ['the memory node', DTS + DTS.match(/ {2}memory.*\n/)[0]]]) {
      const x = tree(text);
      t.ok(x.r.status === 1 && x.out === null && x.r.stderr.includes(`qdts: ${name}: found `), `qdts.mjs, a tree with ${name} changed: ${said(x.r)}, ${x.out === null ? 'no file' : 'a file'}`);
    }
    // the A53's FIFO (cb + 0x320 of the shared file, room for 179 bytes) takes two of the 66-byte messages; the guest
    // here empties it once, 500 ms after the first doorbell
    fs.writeFileSync(path.join(dir, 'mem'), Buffer.alloc(0x200000));
    fs.writeFileSync(path.join(dir, 'guest.cjs'), `
      const fs = require('fs'), net = require('net'), { spawn } = require('child_process'), F = 0x2000 + 0x320, two = Buffer.alloc(2);
      let first = true;
      const s = net.createServer((c) => { c.on('error', () => {}); c.on('data', () => { if (first) setTimeout(() => { const fd = fs.openSync('mem', 'r+'); fs.readSync(fd, two, 0, 2, F + 6); fs.writeSync(fd, two, 0, 2, F + 4); fs.closeSync(fd); }, 500); first = false; }); });
      s.listen('bell', () => spawn(process.execPath, process.argv.slice(2), { stdio: 'inherit' }).on('exit', (rc) => process.exit(rc)));`);
    const msg = (n) => `100:4:26:${String(n).padStart(2, '0').repeat(64)}`;
    const l = node(dir, 'guest.cjs', path.join(A53, 'iscpeer.mjs'), 'live', 'mem', 'bell', '3000', ...[1, 2, 3, 4, 5].map(msg), 'rec=rec.json');
    const rec = l.status === 0 ? JSON.parse(fs.readFileSync(path.join(dir, 'rec.json'), 'utf8')) : [];
    t.ok(rec.map((m) => `${m.hex.slice(0, 2)}${m.sent === false ? ' not sent' : ''}`).join() === '01,02,03,04,05 not sent' && rec[2].t - rec[1].t >= 300 && /not sent, the FIFO stayed full: node 4 port 26 \[05 /.test(l.stdout),
      `iscpeer.mjs live, five messages for a FIFO of two emptied once: ${JSON.stringify(rec.map((m) => [m.t, m.hex.slice(0, 2), m.sent]))} ${said(l)}`);
    const s = node(dir, path.join(A53, 'iscpeer.mjs'), 'selftest');
    t.ok(s.status === 0 && /ALL OK/.test(s.stdout), `iscpeer.mjs selftest: ${said(s)}`);
  });
}

// the QEMU of the test: its pid in $OUT/pid, the three sockets after DELAY ms, the monitor's commands in $OUT/mon.txt
const QEMU = `
  const fs = require('fs'), net = require('net'), a = process.argv, dir = process.env.OUT;
  fs.writeFileSync(dir + '/pid', String(process.pid));
  if (process.env.DELAY === 'dies') { console.error('made-up QEMU: no such machine'); process.exit(1); }
  const chardev = (id) => a.find((x) => x.startsWith('socket,id=' + id)).match(/path=([^,]*)/)[1], mon = a[a.indexOf('-monitor') + 1].match(/^unix:([^,]*)/)[1];
  setTimeout(() => {
    for (const p of [chardev('isc0'), chardev('uart0')]) net.createServer((c) => c.on('error', () => {}).resume()).listen(p);
    net.createServer((c) => { c.on('error', () => {}); c.write('(qemu) '); c.on('data', (d) => { fs.appendFileSync(dir + '/mon.txt', d); c.write('(qemu) '); }); }).listen(mon);
  }, Number(process.env.DELAY));`;
function runIscUnits(t) {
  if (spawnSync('python3', ['-I', '-c', '']).status !== 0) return notRun('tools/a53-oracle/run-isc.sh on a made-up QEMU', 'no python3');
  inTmp((dir) => {
    const bin = path.join(dir, 'bin'), img = path.join(dir, 'img'), exe = (name, text) => fs.writeFileSync(path.join(bin, name), text, { mode: 0o755 });
    fs.mkdirSync(bin); fs.mkdirSync(img); fs.mkdirSync(path.join(dir, 'nopy'));
    fs.writeFileSync(path.join(img, 'nep1.dts'), DTS);
    fs.writeFileSync(path.join(bin, 'qemu.cjs'), QEMU);
    exe('qemu', `#!/bin/sh\nexec "${process.execPath}" "${bin}/qemu.cjs" "$@"\n`);
    exe('dtc', '#!/bin/sh\nexit 0\n');
    exe('node', `#!/bin/sh\nexec "${process.execPath}" "$@"\n`);
    fs.writeFileSync(path.join(dir, 'nopy/python3'), '#!/bin/sh\necho "made-up python3: Connection refused" >&2\nexit 1\n', { mode: 0o755 });
    const CASES = { late: ['2600', bin], dies: ['dies', bin], refused: ['0', `${dir}/nopy:${bin}`] };
    // (side by side: each waits most of its time)
    const one = ([k, [delay, p]]) => `(D="${dir}/${k}"; mkdir "$D"; env PATH="${p}:$PATH" DELAY=${delay} RAMDUMP=1 QEMU="${bin}/qemu" IMG="${img}" OUT="$D" SOCK="$D/s" MON="$D/m" UART="$D/u" bash "${A53}/run-isc.sh" 1 > "$D/log" 2>&1; echo $? > "$D/rc") &`;
    spawnSync('bash', ['-c', Object.entries(CASES).map(one).join('\n') + '\nwait'], { encoding: 'utf8', timeout: 60000 });
    const file = (k, f) => { try { return fs.readFileSync(path.join(dir, k, f), 'utf8'); } catch { return ''; } };
    const ends = (k) => {                     // whether the case's QEMU has ended, given a moment; else it is ended here
      const pid = Number(file(k, 'pid')), alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
      for (let i = 0; pid && i < 20 && alive(); i++) spawnSync('sleep', ['0.1']);
      if (!pid || !alive()) return pid > 0;
      process.kill(pid, 'SIGKILL');
      return false;
    };
    const left = Object.keys(CASES).filter((k) => !ends(k));
    t.ok(!left.length, `run-isc.sh leaves its QEMU running: ${left}`);
    t.ok(file('late', 'rc').trim() === '0' && /^cont$/m.test(file('late', 'mon.txt')), `run-isc.sh, a QEMU slow to open its sockets: rc ${file('late', 'rc').trim()}, the monitor's ${JSON.stringify(file('late', 'mon.txt'))}, ${file('late', 'log').slice(-300)}`);
    t.ok(/^pmemsave 0x40040000 0x5100000 /m.test(file('late', 'mon.txt')), `run-isc.sh RAMDUMP=1, the RAM dmesg.mjs reads by default: ${JSON.stringify(file('late', 'mon.txt'))}`);
    t.ok(Number(file('dies', 'rc')) > 0 && /made-up QEMU: no such machine/.test(file('dies', 'log')), `run-isc.sh, a QEMU that ends at once: rc ${file('dies', 'rc').trim()}, ${file('dies', 'log').slice(-300)}`);
    t.ok(Number(file('refused', 'rc')) > 0 && /Connection refused/.test(file('refused', 'log')), `run-isc.sh, a monitor that refuses: rc ${file('refused', 'rc').trim()}, ${file('refused', 'log').slice(-300)}`);
  });
}

export async function fwtoolsUnits() {
  const t = tester();
  olyfwUnits(t);
  surveyUnits(t);
  downloadUnits(t);
  disUnits(t);
  exitUnits(t);
  await rspUnits(t);
  await oracleUnits(t);
  a53Units(t);
  runIscUnits(t);
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await fwtoolsUnits();
  console.log(`firmware tools (tools/, bin/fw-survey.mjs): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
