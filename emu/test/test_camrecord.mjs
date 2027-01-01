// Camera records (refs/camrecord.mjs, bin/camrecord.mjs, docs/camera-records.md), firmware-free: every record in
// refs/camera/ and the guide's example well formed, the refusals, the log reader on a made-up OMKit log, the comparison
// with its negative controls, and the command line's exit statuses.
//   node emu/test/test_camrecord.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkRecord, readLog, timesOf, measureLike, compareRecords } from '../refs/camrecord.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname), DIR = path.join(EMU, 'refs/camera');
export function camrecordUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const msg = (f) => { try { f(); return null; } catch (e) { return e.name === 'Error' ? e.message : `${e.name}: ${e.message}`; } };

  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
  ok(files.length > 0, 'a record in refs/camera');
  for (const f of files) {
    const r = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), m = msg(() => checkRecord(r, f));
    ok(m === null && r.on === 'camera' && `${r.id}.json` === f, `${f}: well formed, a camera's, named by its id: ${m}`);
  }
  const guide = fs.readFileSync(path.join(EMU, '../docs/camera-records.md'), 'utf8'), example = /```json\n([\s\S]*?)```/.exec(guide)?.[1];
  ok(msg(() => checkRecord(JSON.parse(example))) === null, 'the guide\'s example is well formed');

  const T = { name: 'ready', kind: 'number', unit: 'ms', values: [100, 120], resolution: 1, line: '^ready', after: '^=+ OMKit core ' };
  const rec = (extra = {}, obs = [T]) => ({ format: 'camera-record-1', id: 'made-up', on: 'camera', body: 'E148', firmware: '1.1', build: null, date: '2026-01-02', source: 'made up', setup: {}, observations: obs, ...extra });
  ok(msg(() => checkRecord(rec())) === null, 'a made-up record');
  for (const [r, re] of [
    [rec({ format: 'x' }), /camera-record-1 is the one read/], [rec({ serial: 'x' }), /"serial" is not one/], [rec({ body: 'OM-5' }), /a model code/], [rec({ on: 'lab' }), /'camera' or 'emulator'/],
    [rec({ build: undefined, date: 'today' }), /YYYY-MM-DD/], [rec({ build: { name: 'b', sha256: 'abc' } }), /64 hex/], [rec({ build: { name: 'b', owner: 'x' } }), /"owner" is not one/], [rec({ setup: { lens: 12 } }), /object of texts/],
    [rec({}, []), /no observations/], [rec({}, [T, T]), /used twice/], [rec({}, [{ ...T, kind: 'time' }]), /'number' or 'text'/], [rec({}, [{ ...T, kind: 'constructor' }]), /'number' or 'text'/],
    [rec({}, [{ ...T, values: ['1'] }]), /list of numbers/], [rec({}, [{ ...T, values: [null] }]), /no run gave/], [rec({}, [{ ...T, resolution: undefined }]), /resolution/], [rec({}, [{ ...T, line: '(' }]), /not a regular expression/],
  ]) { const m = msg(() => checkRecord(r)); ok(re.test(m ?? ''), `refused (${re}): ${m}`); }

  const log = (starts) => 'stray\n' + starts.map(([a, b]) => `    ${a} I ======== OMKit core 9 ========\r\n    ${a + 1} W other\n${b === null ? '' : `    ${b} I ready, api 1\n`}`).join('\n');
  const runs = readLog(`      7 I ready before any banner\n${log([[50, 155], [60, null]])}`);
  ok(runs.length === 2 && JSON.stringify(timesOf(runs, T)) === '[105,null]' && JSON.stringify(timesOf(runs, { line: '^ready' })) === '[155,null]', `the log's runs and times: ${JSON.stringify(timesOf(runs, T))}`);
  const lab = (starts) => measureLike(rec(), log(starts), { id: 'lab', source: 'a log', date: '2026-01-02' });
  const cmp = (starts, o) => compareRecords(rec(), lab(starts), o);
  ok(cmp([[50, 155]]).ok && cmp([[0, 98]]).ok && !cmp([[0, 97]]).ok && !cmp([[0, 123]]).ok, 'within the camera\'s spread and both resolutions, not past them');
  ok(cmp([[0, 130]], { tolerance: { ms: 8 } }).ok && !cmp([[0, 131]], { tolerance: { ms: 8 } }).ok && !cmp([[0, 130]], { tolerance: { mm: 8 } }).ok, 'the tolerance is its unit\'s');
  ok(!cmp([[0, 110], [0, 500]]).ok && !cmp([[0, 110], [0, null]]).ok, 'one lab run outside, or without the line, is no match');
  const more = compareRecords(rec({}, [T, { name: 'screen', kind: 'text', values: ['live view'] }]), lab([[0, 110]]));
  ok(!more.ok && more.rows[1].result === 'missing', 'what the lab did not measure is missing, not passed');
  const text = (v, on) => rec({ on }, [{ name: 'screen', kind: 'text', values: v }]);
  ok(compareRecords(text(['a', 'b'], 'camera'), text(['b'], 'emulator')).ok && !compareRecords(text(['a'], 'camera'), text(['b'], 'emulator')).ok, 'texts');
  for (const [a, b, re] of [[rec(), rec(), /in that order/], [rec(), rec({ on: 'emulator', body: 'E147' }), /^RecordError.*body|body:/], [rec(), rec({ on: 'emulator', firmware: '1.0' }), /firmware:/], [rec(), rec({ on: 'emulator', build: { name: 'b' } }), /build:/],
    [rec(), rec({ on: 'emulator' }, [{ ...T, unit: 's' }]), /different things/], [rec(), rec({ on: 'emulator' }, [{ ...T, after: '^x' }]), /different things/]]) {
    const m = msg(() => compareRecords(a, b));
    ok(re.test(m ?? ''), `not comparable (${re}): ${m}`);
  }
  ok(/no run in the log/.test(msg(() => measureLike(rec(), 'x', { source: 's' })) ?? '') && /none of made-up's lines/.test(msg(() => lab([[0, null]])) ?? ''), 'a log without a run or without the lines is refused');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-camrecord-'));
  try {
    const T1 = (n, s) => { const f = path.join(tmp, n); fs.writeFileSync(f, s); return f; };
    const cam = T1('cam.json', JSON.stringify(rec())), good = T1('GOOD.LOG', log([[0, 110]])), off = T1('OFF.LOG', log([[0, 130]])), broken = T1('bad.json', '{}');
    const run = (...a) => { const r = spawnSync(process.execPath, [path.join(EMU, 'bin/camrecord.mjs'), ...a], { encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
    for (const [args, rc, re] of [[['check', cam], 0, /made-up, camera E148 1.1, 1 observation/], [['check', cam, broken], 1, /bad.json: format/], [['compare', cam, good], 0, /^match +ready[^]*the record's build: stock\nthe log's: =+ OMKit core 9 =+\n$/], [['compare', cam, off], 1, /^differs +ready/],
      [['compare', cam, off, '--tolerance', 'ms=10'], 0, /^match/], [['compare', cam, off, '--tolerance', 'mm=10'], 2, /no observation .* is in mm/], [['compare', cam], 2, /usage/], [[], 2, /usage/], [['check', path.join(tmp, 'none')], 1, /cannot read/]]) {
      const [status, out] = run(...args);
      ok(status === rc && re.test(out), `camrecord.mjs ${args[0]}: exit ${status}, expected ${rc}: ${out.slice(0, 200)}`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { checks, bad };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const u = camrecordUnits();
  console.log(`camera records: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
