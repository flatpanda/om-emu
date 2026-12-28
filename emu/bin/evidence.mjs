#!/usr/bin/env node
// The numbers in a camera's own pictures that decide the lab's assumptions (docs/owner-evidence.md; docs/hle-gaps/4.3.md
// 4.3.120), and those of a settings file. What it prints can be sent: it is made from allow-lists, never by leaving
// things out of the file, so it has no serial number, name or place in it. No firmware is needed for the pictures.
//   node emu/bin/evidence.mjs FILE...          of each .JPG, .ORF or .ORI (refs/makernote.mjs): a line of model, firmware
//                                              version, ISO, time, F number and lens, then the maker note's numbers
//   node emu/bin/evidence.mjs --settings FILE  of a settings text the lines whose name is one of the lab's own list and
//                                              whose value is a number or a MODE_ name (host/setevidence.mjs)
// The first argument that cannot be read is named with the reason, the others are still printed; exit 1 then.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cameraNumbers } from '../refs/makernote.mjs';
import { parseArgs } from '../checks/lib/args.mjs';
import { exitFor } from '../checks/lib/env.mjs';

let args;
try {
  args = parseArgs('evidence.mjs', process.argv.slice(2), [{ opt: '--settings', type: 'flag' }, { name: 'files', positional: true, rest: true, metavar: 'FILE' }]);
  if (!args.files.length) args.error('which file?');
} catch (e) { process.exit(exitFor('evidence.mjs', e)); }

const seconds = (s) => (s === null ? '?' : s >= 0.3 ? `${+s.toFixed(1)} s` : `1/${Math.round(1 / s)} s`);
// (a file's own name is the owner's: its last four digits and its type say which it is)
const nameOf = (f) => `picture ${/(\d{1,4})\.[^.]*$/.exec(path.basename(f))?.[1] ?? '?'}`;
// (a text of the camera's: letters, digits and the signs of a lens's name; never anything longer)
const text = (v) => (typeof v === 'string' ? v.replace(/[^\w .+/-]+/g, '').slice(0, 48) : '?');
function picture(file) {
  const n = cameraNumbers(readFileSync(file)), one = (v) => (Array.isArray(v) ? v.join(' ') : v);
  console.log(`${nameOf(file)} (${n.file}): ${text(n.model)}, ${text(n.firmware)}, ISO ${one(n.iso) ?? '?'}, ${seconds(n.seconds)}, F${n.fnumber ?? '?'}, ${n.focal_mm ?? '?'} mm, ${text(n.lens)}`);
  for (const [dir, tags] of Object.entries(n.note)) console.log(`  ${dir}: ${Object.entries(tags).map(([k, v]) => `${k} ${one(v)}`).join(', ') || 'none of the tags'}`);
}
let failed = 0;
for (const file of args.files) {
  try {
    if (args.settings) {
      const { settingsEvidence } = await import('../host/setevidence.mjs');
      const { model, version, lines, left } = settingsEvidence(readFileSync(file, 'latin1'));
      console.log(`${model} ${version}`);
      lines.forEach((l) => console.log(l));
      console.error(`evidence.mjs: ${lines.length} settings; ${left} lines left out`);
    } else picture(file);
  } catch (e) {
    failed++;
    console.error(`evidence.mjs: ${args.settings ? 'the settings file' : nameOf(file)}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
