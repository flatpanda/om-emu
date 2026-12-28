// The side gates in the suite, each a tool of bin/ in a process of its own on E143, so that a pin or a page of theirs
// cannot go stale unseen (webgate's workload digest had, from 2026-12-02 to 2026-12-23):
//   snapGate    bin/snapgate.mjs kernel-5c osd: snapshot detours leave the sessions as they are. Its control: a copy
//               of emu whose machine restores no device (src/machine.mjs restore without restoreDevices), which the
//               gate must fail on kernel-5c
//   chromeGate  bin/webgate.mjs --quick (the Worker's shoot-tft in headless Chrome byte-identical to node's and
//               bin/run.mjs's) and bin/sitegate.mjs (the published site's pages in Chrome). Without Chrome
//               (host/chrome.mjs defaultChrome, OM_CHROME) or the .BIN (OM_BIN, OM_FW_DIR) the gate is named as not
//               run; with both, any exit but 0 is a failure, a Chrome that does not start (exit 2) and a gate stopped
//               after GATE_MS too, with the last line it printed
//   chromeGateUnits  (firmware-free) the two reasons for not running, on made-up paths; the tools themselves refuse
//               there (exit 2, naming what is missing), never a pass; webgate refuses the options that leave it nothing to run
//   pageUnits   (no Chrome: a made-up protocol) host/chrome.mjs openPage: a Worker that ends with its page before the
//               commands to it arrive (error -32001) is no failure, any other error of these commands is one. What a
//               page or a Worker throws is in the page's thrown, but for a rejection handled later; webgate.mjs --quick
//               fails on it (throwGate, in Chrome: a copy of emu whose gate page throws after its load)
//   OM_FW_DIR=fw node emu/test/test_gates.mjs [--units | --snap | --web | --site]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { defaultChrome, openPage, NO_CHROME } from '../host/chrome.mjs';
import { mutant } from './test_cli.mjs';
import { fwPaths } from './test_unpack.mjs';
import { notRun, partNamed, spawnPool } from './testrun.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const lab = (env = process.env) => ({ ...env, OM_EMU_MODEL: 'E143' });
// (sitegate waits up to 300 s for a page and then says which; a Chrome that answers nothing would hold the suite)
const GATE_MS = 420000;
const tool = (dir, name, args, { timeout = GATE_MS, env = process.env } = {}) => spawnPool(process.execPath, [path.join(dir, 'bin', name), ...args], { env: lab(env), timeout });
const tail = (r) => `exit ${r.status}${r.signal ? ` (${r.signal})` : ''}: ${(r.stdout + r.stderr).trim().split('\n').filter((l) => /FAIL|rror|no /.test(l)).slice(-4).join(' | ').slice(0, 600)}`;

export async function snapGate() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-snapgate-'));
  try {
    const m = mutant(root, 'no-device-restore', 'src/machine.mjs', '      restoreDevices(this.devices, snap.devices);\n', '');
    const [r, c] = await Promise.all([tool(EMU, 'snapgate.mjs', ['kernel-5c', 'osd']), tool(m, 'snapgate.mjs', ['kernel-5c'])]);
    ok(r.status === 0 && /^snapgate: all identical$/m.test(r.stdout), `snapgate kernel-5c osd: ${tail(r)}`);
    ok(c.status === 1 && /^ {2}FAIL kernel-5c: /m.test(c.stdout) && /^snapgate: \d+ FAILED$/m.test(c.stdout), `the control, no device restored: snapgate kernel-5c passed or did not run: ${tail(c)}`);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
  return { checks, bad };
}

// Why a gate in Chrome cannot run here, or null
export function chromeMissing(env = process.env) {
  const { bin } = fwPaths(env);
  if (!defaultChrome(env)) return NO_CHROME;
  return bin && fs.existsSync(bin) ? null : `no E143 .BIN (${bin ?? 'OM_BIN or OM_FW_DIR'})`;
}
export async function chromeGate(name, args = [], { timeout } = {}) {
  const why = chromeMissing();
  if (why) return { checks: 0, bad: [], not_run: [[`bin/${[name, ...args].join(' ')}`, why]] };
  const t0 = performance.now(), r = await tool(EMU, name, args, { timeout });
  const whole = r.status === 0 && /^all passed$/m.test(r.stdout), last = r.stdout.trim().split('\n').at(-1);
  return { checks: 1, bad: whole ? [] : [`${name}: ${tail(r)}; ${((performance.now() - t0) / 1000).toFixed(0)} s, its last line: ${last.slice(0, 300)}`] };
}

export function chromeGateUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const none = path.join(EMU, 'out/no-such'), here = process.execPath;       // (a file that exists stands for either)
  ok(chromeMissing({ OM_CHROME: none, OM_BIN: here }) === NO_CHROME, 'no Chrome at OM_CHROME: named');
  ok(/^no E143 \.BIN/.test(chromeMissing({ OM_CHROME: here, OM_BIN: none })) && /^no E143 \.BIN/.test(chromeMissing({ OM_CHROME: here })), 'no .BIN: named');
  ok(chromeMissing({ OM_CHROME: here, OM_BIN: here }) === null, 'control: with both the gate runs');
  for (const name of ['webgate.mjs', 'sitegate.mjs']) for (const [env, re] of [[{ OM_CHROME: none, OM_BIN: here }, /: no Chrome \(/], [{ OM_CHROME: here, OM_BIN: none }, /: no firmware \.BIN \(/]]) {
    const r = spawnSync(process.execPath, [path.join(EMU, 'bin', name)], { env: lab({ ...process.env, ...env }), encoding: 'utf8', timeout: 60000 });
    ok(r.status === 2 && re.test(r.stderr) && !/passed/.test(r.stdout), `${name} with ${JSON.stringify(env)}: exit ${r.status} ${r.stderr.slice(0, 200)}`);
  }
  // the options that go together to no run, or to a round without its job or its firmware
  const webgate = (...a) => spawnSync(process.execPath, [path.join(EMU, 'bin/webgate.mjs'), ...a], { env: lab({ ...process.env, OM_CHROME: none, OM_BIN: none }), encoding: 'utf8', timeout: 60000 });
  for (const a of ['--page-only --quick', '--page-only --skip-page', '--rounds 2 --quick', '--rounds 2 --page-only']) { const r = webgate(...a.split(' ')); ok(r.status === 2 && / goes with neither /.test(r.stderr), `webgate ${a}: exit ${r.status} ${r.stderr.slice(0, 200)}`); }
  for (const a of ['--quick --skip-page', '--rounds 2', '--rounds 1 --page-only']) { const r = webgate(...a.split(' ')); ok(r.status === 2 && !/ goes with /.test(r.stderr), `control: webgate ${a}: ${r.stderr.slice(0, 200)}`); }
  return { checks, bad };
}
export async function throwGate() {
  const why = chromeMissing(), what = 'webgate --quick on a page that throws';
  if (why) return { checks: 0, bad: [], not_run: [[what, why]] };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-throwgate-'));
  try {
    const m = mutant(root, 'page-throws', 'web/gate.html', 'window.gateRun = ', "setTimeout(() => { throw new Error('planted'); });\nwindow.gateRun = ");
    const r = await tool(m, 'webgate.mjs', ['--quick', '--bin', path.resolve(fwPaths().bin)]);
    const said = /^FAIL exception, \/web\/gate\.html: Error: planted/m.test(r.stdout) && /^FAILED \(1\)$/m.test(r.stdout);
    return { checks: 1, bad: r.status === 1 && said ? [] : [`${what}: ${tail(r)}`] };
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

export async function pageUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const [code, first, want] of [[null, 'Network.enable', null], [-32001, 'Network.enable', null], [-32001, 'Target.setAutoAttach', null], [-32000, 'Network.enable', -32000]]) {
    const sent = [], listeners = new Set();
    const send = async (method, params, sessionId) => {
      if (sessionId === 'worker') { sent.push(method); if (code && method === first) throw Object.assign(new Error('made up'), { code }); }
      return method === 'Target.createTarget' ? { targetId: 't' } : method === 'Target.attachToTarget' ? { sessionId: 'page' } : {};
    };
    await openPage({ send, listeners }, 'about:blank');
    const got = await Promise.all([...listeners].map((l) => l({ method: 'Target.attachedToTarget', sessionId: 'page', params: { sessionId: 'worker' } }))).then(() => null, (e) => e.code);
    ok(got === want && sent.at(-1) === 'Runtime.runIfWaitingForDebugger', `a Worker whose ${first} ends with ${code}: ${got}, want ${want}; sent ${sent.join(' ')}`);
  }
  // what is thrown
  const listeners = new Set(), p = await openPage({ listeners, send: async (method) => (method === 'Target.createTarget' ? { targetId: 't' } : method === 'Target.attachToTarget' ? { sessionId: 'page' } : {}) }, 'about:blank');
  const tell = async (method, sessionId, params) => { for (const l of listeners) await l({ method, sessionId, params }); };
  const thrown = (sessionId, id, text) => tell('Runtime.exceptionThrown', sessionId, { exceptionDetails: { exceptionId: id, text: 'Uncaught', lineNumber: 0, url: 'x.mjs', exception: { description: text } } });
  await tell('Target.attachedToTarget', 'page', { sessionId: 'worker' });
  await thrown('page', 1, 'Error: one'); await thrown('worker', 1, 'Error: two'); await thrown('page', 2, 'Error: three'); await thrown('another', 3, 'Error: four');
  await tell('Runtime.exceptionRevoked', 'page', { exceptionId: 1 });
  ok(p.thrown.join() === 'Error: two (x.mjs:1),Error: three (x.mjs:1)', `a page's thrown, its Worker's too, without the one revoked and another page's: ${JSON.stringify(p.thrown)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), want = (k) => !argv.length || argv.includes(k);
  partNamed(argv, ['--units', '--snap', '--web', '--site']);
  let fail = 0;
  const say = (name, r) => {
    console.log(`${name}: ${r.not_run ? 'NOT RUN' : `${r.checks - r.bad.length}/${r.checks}`}`);
    r.bad.forEach((x) => console.log('  ', x));
    (r.not_run ?? []).forEach(([n, why]) => notRun(n, why));
    fail += r.bad.length;
  };
  if (want('--units')) say('gates in Chrome, why not run', chromeGateUnits()), say('a page in Chrome, its Workers', await pageUnits());
  if (want('--snap')) say('snapshot detours (snapgate)', await snapGate());
  if (want('--web')) say('the Worker in Chrome (webgate --quick)', await chromeGate('webgate.mjs', ['--quick'])), say('a page that throws (webgate --quick)', await throwGate());
  if (want('--site')) say('the published site in Chrome (sitegate)', await chromeGate('sitegate.mjs'));
  process.exit(fail ? 1 : 0);
}
