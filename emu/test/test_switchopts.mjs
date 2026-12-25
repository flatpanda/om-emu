// The start options a restart from the page carries over (host/playcli.mjs): what the new start would refuse is refused
// while the session runs, never after it stopped.
//   switchRefusals  (firmware, the process's model: E145, which has no viewfinder, no second slot and no HDMI port) the
//                   options startRefusal names on it, and none of them without; the control: a start without them
//   switchHost      (firmware, E143) a server started with --device evf: a switch to E145 refused, the session running
//                   on, then one to E147, which has a viewfinder, taken; one started with --patch: a lens change refused
//                   with the patch file gone, and taken with it back; the HDMI port turned on from the page, then a
//                   switch to E145 without it
//   node emu/test/test_switchopts.mjs [--refusals]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EMU = path.resolve(fileURLToPath(new URL('..', import.meta.url))), J = JSON.stringify;
const checker = () => { const r = { checks: 0, bad: [] }; return { r, ok: (c, what) => { r.checks++; if (!c) r.bad.push(what); } }; };

export async function switchRefusals() {
  const { r, ok } = checker();
  const { parsePlayArgs, startRefusal } = await import('../host/playcli.mjs');
  const of = (argv, env = {}) => {
    const was = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    Object.assign(process.env, env);
    try { return startRefusal(parsePlayArgs(['--nvram', 'off', '--card', 'off', ...argv]), process.pid); } finally { for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  };
  for (const [argv, env, want] of [
    [['--device', 'evf'], {}, /^--device evf: E145 has no EVF/], [['--hdmi', 'on'], {}, /^--hdmi on: E145 has no HDMI port/],
    [['--cpu2', 'native'], {}, /^--cpu2 native: E145/], [['--take', 'native'], {}, /^--take native: E145/], [['--creative-dial', '1'], {}, /^--creative-dial: /],
    [[], { OM_EMU_CARD2_SIZE: '8' }, /second card slot is not modelled/],
  ]) { const why = of(argv, env); ok(want.test(why ?? ''), `E145, ${argv.join(' ')}${J(env)}: ${why}`); }
  ok(of([]) === null, `control: E145 with no such option: ${of([])}`);
  return r;
}

export async function switchHost() {
  const { r, ok } = checker(), scratch = path.join(EMU, `out/test-switchopts-${process.pid}`);
  fs.rmSync(scratch, { recursive: true, force: true });
  fs.mkdirSync(scratch, { recursive: true });
  process.env.OM_CHECK_OUT = scratch;
  const { Play } = await import('../checks/lib/playhttp.mjs');
  // (a session with --out refuses a switch and a lens change: these logs go to the default place, removed at the end)
  class NoOut extends Play { start(cmd) { const i = cmd.indexOf('--out'); super.start([...cmd.slice(0, i), ...cmd.slice(i + 2)]); } }
  const post = async (pl, where, body) => { const [status, , b] = await pl.req('POST', where, body); return [status, Buffer.from(b).toString()]; };
  const again = async (pl, n0) => {                // the restarted server's session
    const end = Date.now() + 90000;
    while (Date.now() < end && pl.alive() && !pl.lines.slice(n0).some((l) => l === 'Ctrl+C to quit')) await new Promise((f) => setTimeout(f, 100));
    return pl.alive() ? (await pl.wait_phase((s) => s.phase === 'running' || s.phase === 'error', 120)).phase : `exit ${pl.rc}`;
  };
  const env = { ...process.env, OM_EMU_MODEL: 'E143' }, logs = [];
  for (const k of ['OM_EMU_CARD2', 'OM_EMU_CARD2_SIZE', 'OM_EMU_LENS_MODEL']) delete env[k];
  const withPlay = async (tag, args, f) => {
    const pl = await NoOut.open(tag, args, { env });
    try { await f(pl); } catch (e) { r.bad.push(`${tag}: ${e.stack} ${pl.lines.slice(-5).join(' | ')}`); } finally { await pl.close(); logs.push(...pl.lines); }
  };
  try {
    await withPlay('evf', ['--device', 'evf'], async (pl) => {
      const [status, text] = await post(pl, '/api/model', { model: 'E145' });
      ok(status === 409 && /--device evf: E145 has no EVF/.test(text), `a switch to a body without a viewfinder: ${status} ${text.slice(0, 300)}`);
      const key = await pl.key('info');
      ok((await pl.status()).phase === 'running' && !key.error, `the session runs on: ${J(key).slice(0, 200)}`);
      const n0 = pl.lines.length, [taken, doc] = await post(pl, '/api/model', { model: 'E147' }), phase = await again(pl, n0);
      ok(taken === 200 && phase === 'running' && (await pl.get('/api/model')).model === 'E147', `control: a switch to a body with one: ${taken} ${doc.slice(0, 200)}, ${phase}`);
    });
    // what the page put over the command line and the new body does not take is left out of the switch
    await withPlay('page', [], async (pl) => {
      const n0 = pl.lines.length, [set] = await post(pl, '/api/start', { hdmi: true }), on = await again(pl, n0), hdmi = !!(await pl.status()).hdmi;
      const n1 = pl.lines.length, [taken, doc] = await post(pl, '/api/model', { model: 'E145' }), phase = await again(pl, n1);
      ok(set === 200 && on === 'running' && hdmi && taken === 200 && phase === 'running' && (await pl.get('/api/model')).model === 'E145', `the HDMI port from the page, then a switch to a body without one: ${set} ${on} ${hdmi}, ${taken} ${doc.slice(0, 200)}, ${phase}`);
    });
    const { loadImage } = await import('../checks/lib/env.mjs');
    const at = 0x100, was = loadImage().subarray(at, at + 1), b64 = (b) => Buffer.from(b).toString('base64');
    const patch = path.join(scratch, 'one.json'), text = J([{ block: 0, offset: at, old: b64(was), new: b64([was[0] ^ 1]) }]);
    fs.writeFileSync(patch, text);
    await withPlay('patch', ['--patch', patch], async (pl) => {
      const lens = { lens: 'olympus-12-100-4' };
      fs.rmSync(patch);
      const [status, why] = await post(pl, '/api/lens', lens);
      ok(status === 409 && /would refuse --patch now: .*one\.json: cannot read it \(ENOENT\)/.test(why) && (await pl.status()).phase === 'running', `a lens change with the patch file gone: ${status} ${why.slice(0, 300)}`);
      fs.writeFileSync(patch, text);
      const n0 = pl.lines.length, [taken, doc] = await post(pl, '/api/lens', lens), phase = await again(pl, n0);
      ok(taken === 200 && phase === 'running', `control: with it back: ${taken} ${doc.slice(0, 200)}, ${phase}`);
      fs.rmSync(patch);
      const [no, reason] = await post(pl, '/api/start', { hdmi: true });
      ok(no === 409 && /would refuse --patch now: .*ENOENT/.test(reason) && (await pl.status()).phase === 'running', `other start options with it gone again: ${no} ${reason.slice(0, 300)}`);
    });
  } finally {
    for (const l of logs) { const m = /^play: stopped; session log (.*)\/session\.json$/.exec(l); if (m) fs.rmSync(m[1], { recursive: true, force: true }); }
    fs.rmSync(scratch, { recursive: true, force: true });
  }
  return r;
}

// the refusals in a process of E145's own
export function switchRefusalsRun() {
  const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--refusals'], { env: { ...process.env, OM_EMU_MODEL: 'E145' }, encoding: 'utf8' });
  return { status: p.status, lines: (p.stdout + p.stderr).trim().split('\n') };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv.includes('--refusals')) {
    const r = await switchRefusals();
    console.log(`start options a body refuses: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    process.exitCode = r.bad.length ? 1 : 0;
  } else {
    const e = switchRefusalsRun(), r = await switchHost();
    console.log([...e.lines, `a restart from the page with the options (E143): ${r.checks - r.bad.length}/${r.checks}`, ...r.bad.map((x) => `   ${x}`)].join('\n'));
    process.exitCode = r.bad.length || e.status ? 1 : 0;
  }
}
