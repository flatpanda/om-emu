#!/usr/bin/env node
// Records of what a real camera did (refs/camrecord.mjs, docs/camera-records.md): checked, and compared with the lab.
//   node emu/bin/camrecord.mjs check FILE.json...
//   node emu/bin/camrecord.mjs compare CAMERA.json EMULATOR.json|CORE.LOG [--tolerance UNIT=N]...
// CORE.LOG is the log OMKit's core wrote in the lab (session.mjs --card-get OMKIT/LOG/CORE.LOG=FILE): the record's own
// log lines are looked up in it. It must come from the build the record names: the log's banner has the core's version
// alone, so it is printed on stderr beside the record's build, not judged.
// No firmware is read. Exit 0: every record is well formed, every observation matches; 1: not so; 2: usage.
import fs from 'node:fs';
import { RecordError, checkRecord, compareRecords, measureLike, readLog } from '../refs/camrecord.mjs';

const USAGE = 'usage: camrecord.mjs check FILE.json... | compare CAMERA.json EMULATOR.json|CORE.LOG [--tolerance UNIT=N]...';
class Usage extends Error {}
const readText = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { throw new RecordError(`${f}: cannot read it (${e.code ?? e.message})`); } };
const load = (f) => {
  let doc;
  const text = readText(f);
  try { doc = JSON.parse(text); } catch (e) { throw new RecordError(`${f}: not JSON (${e.message})`); }
  return checkRecord(doc, f);
};
function main([cmd, ...rest]) {
  const files = [], tolerance = {};
  while (rest.length) {
    const x = rest.shift();
    if (x === '--tolerance' && cmd === 'compare') {
      const m = /^([^=]+)=(\d+(?:\.\d+)?)$/.exec(rest.shift() ?? '');
      if (!m) throw new Usage('--tolerance: UNIT=N');
      tolerance[m[1]] = Number(m[2]);
    } else if (x.startsWith('--')) throw new Usage(`${x}: not an option here`);
    else files.push(x);
  }
  if (cmd === 'check' && files.length) {
    let bad = 0;
    for (const f of files) {
      try { const r = load(f); console.log(`${f}: ${r.id}, ${r.on} ${r.body} ${r.firmware}, ${r.observations.length} observation(s)`); } catch (e) {
        if (!(e instanceof RecordError)) throw e;
        bad++; console.error(e.message);
      }
    }
    return bad ? 1 : 0;
  }
  if (cmd !== 'compare' || files.length !== 2) throw new Usage('');
  const camera = load(files[0]);
  const log = /\.json$/i.test(files[1]) ? null : readText(files[1]);
  const lab = log === null ? load(files[1]) : measureLike(camera, log, { id: 'lab', source: files[1], date: new Date().toISOString().slice(0, 10) });
  for (const unit of Object.keys(tolerance)) if (!camera.observations.some((o) => o.unit === unit)) throw new Usage(`--tolerance ${unit}: no observation of ${files[0]} is in ${unit}`);
  const { ok, rows } = compareRecords(camera, lab, { tolerance });
  if (log !== null) {
    console.error(`the record's build: ${camera.build?.name ?? 'stock'}`);
    for (const banner of new Set(readLog(log).map((run) => run[0].text))) console.error(`the log's: ${banner}`);
  }
  const span = ([a, b], u) => `${a === b ? a : `${a}..${b}`} ${u}`;
  for (const r of rows) {
    const gaps = r.gaps ? `; ${r.gaps} lab run(s) without it` : '';
    console.log(`${r.result.padEnd(7)} ${r.name}${r.result === 'missing' ? ': not measured in the lab' : r.unit ? `: camera ${span(r.camera, r.unit)} (${r.runs} runs), lab ${span(r.lab, r.unit)}, allowed ${r.slack} outside${gaps}` : `: camera ${JSON.stringify(r.camera)}, lab ${JSON.stringify(r.lab)}${gaps}`}`);
  }
  return ok ? 0 : 1;
}
try { process.exitCode = main(process.argv.slice(2)); } catch (e) {
  if (e instanceof Usage) { console.error(`${e.message ? `camrecord.mjs: ${e.message}\n` : ''}${USAGE}`); process.exitCode = 2; } else if (e instanceof RecordError) { console.error(`camrecord.mjs: ${e.message}`); process.exitCode = 1; } else throw e;
}
