#!/usr/bin/env node
// The body image stabiliser's record of a picture, printed: node emu/bin/isnote.mjs FILE... (a JPEG or an ORF of the
// camera's; docs/hle-gaps/4.7.md 4.7.73). It reads the maker note's tag 0x1600 (refs/isnote.mjs has the layouts),
// prints the fields and writes nothing. A word with its top bit set is given as a signed number too. Exit 1: a file
// without a record that can be read, with the reason; 2: usage.
import fs from 'node:fs';
import { isRecord, readIsRecord } from '../refs/isnote.mjs';

const files = process.argv.slice(2);
if (!files.length || files[0].startsWith('-')) { process.stderr.write('usage: node emu/bin/isnote.mjs FILE...\n'); process.exit(2); }
const word = ([name, v]) => `${name} ${v}${v > 0x7FFF && v < 0x10000 ? ` (${v - 0x10000})` : ''}`;
let bad = 0;
for (const f of files) {
  try {
    const r = isRecord(new Uint8Array(fs.readFileSync(f)));
    if (!r) throw new Error('no maker note with the tag 0x1600');
    const x = readIsRecord(r.bytes, r.model);
    console.log(`${f}: ${r.model}, version ${x.version}, ${{ ordinary: 'an ordinary picture', tripod: 'a High Res Shot on a tripod', handheld: 'a handheld High Res Shot' }[x.kind]}`);
    x.fields.forEach((v) => console.log(`  ${word(v)}`));
    const opt = x.fields.find(([n]) => n === 'OPT_PARAM'), mag = x.fields.find(([n]) => n === 'OBJ_MAG');
    if (opt) console.log(`  (OPT_PARAM / 32: ${opt[1] / 32} mm; OBJ_MAG / 2048: ${(mag[1] / 2048).toFixed(4)})`);
    x.frames.forEach((v, i) => console.log(`  frame ${i + 1}: ${v.map(word).join(', ')}`));
    x.tail.forEach((v) => console.log(`  ${word(v)}`));
    x.notes.forEach((n) => console.log(`  note: ${n}`));
  } catch (e) { bad++; console.error(`${f}: ${e.message}`); }
}
process.exit(bad ? 1 : 0);
