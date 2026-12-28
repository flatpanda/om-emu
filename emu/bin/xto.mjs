#!/usr/bin/env node
// Where an E143 code address is in a ported model: node emu/bin/xto.mjs MODEL ADDRESS... (disassembly notation or
// run-time copy address at E143's image base, answered at the model's; through emu/out/port/MODEL/rev.bin, the
// nearest paired instruction at or before it). An address the lab names has its place in src/fw/ports.mjs, which a rule
// or a hand override may have put elsewhere than the map: that place is then the answer, the map's in parentheses. One
// the port left at E143's own value (SAME) has it there; one it found no place for (null in PORTS, or KEPT) is said to
// have none, with what the map has near it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELS } from '../src/fw/models.mjs';
import { KEPT, PORTS, SAME } from '../src/fw/ports.mjs';
const REPO = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const usage = (why) => { process.stderr.write(`xto.mjs: ${why}\nusage: node emu/bin/xto.mjs MODEL ADDRESS...\n`); process.exit(2); };
const [model, ...addrs] = process.argv.slice(2);
// MODEL: a ported model (MODELS, not E143, the port's reference); ADDRESS: hex, 0x optional
if (!model || !addrs.length) usage('a MODEL and at least one ADDRESS');
if (!Object.hasOwn(MODELS, model) || model === 'E143') usage(`${model}: not a ported model (${Object.keys(MODELS).filter((m) => m !== 'E143').join(', ')})`);
for (const s of addrs) if (!/^(0x)?[0-9a-f]{1,8}$/i.test(s)) usage(`${s}: not a hex address`);
const revFile = path.join(REPO, 'emu/out/port', model, 'rev.bin');
let revBytes;
try { revBytes = new Uint8Array(fs.readFileSync(revFile)); } catch (e) { process.stderr.write(`xto.mjs: ${revFile}: cannot read it (${e.code ?? e.message}); node emu/bin/port.mjs ${model} writes it\n`); process.exit(1); }
const rev = new Int32Array(revBytes.buffer);
// an address is a run-time one when it falls in the source's run-time image: its block, or as far as the map reaches
// past it (its preload rows; the same rule in bin/xwhere.mjs and bin/xto.mjs), else disassembly notation at 0x50000000
const runtime = (m, span) => (v) => v >= m.image_base && v - m.image_base < Math.max(m.rom_len, span);
const from = MODELS.E143, to = MODELS[model];
let n = 0; for (const o of rev) if (o > n) n = o;
const fwd = new Int32Array(n + 1).fill(-1);
for (let o = 0; o < rev.length; o++) if (rev[o] >= 0 && fwd[rev[o]] === -1) fwd[rev[o]] = o;
const inImage = runtime(from, fwd.length);       // fwd spans E143's offsets the map pairs
for (const s of addrs) {
  const v = parseInt(s, 16) >>> 0, rt = inImage(v);
  const base = rt ? from.image_base : 0x50000000, out = rt ? to.image_base : 0x50000000, o = v - base;
  let k = o; while (k >= 0 && o - k < 0x400 && fwd[k] < 0) k--;
  const map = k >= 0 && fwd[k] >= 0 ? (out + fwd[k] + (o - k)).toString(16) : null, near = map === null || o === k ? '' : `paired at -0x${(o - k).toString(16)}`;
  // the table's row: of the address as given (the lab names run-time addresses too), else of the same byte in
  // disassembly notation
  const table = PORTS[model] ?? {}, kept = KEPT[model]?.includes(v), own = table[v] === undefined && !kept && SAME[model]?.includes(v) ? v : table[v];
  const row = own !== undefined ? own : table[0x50000000 + o];
  const lab = typeof row !== 'number' ? null : (own !== undefined ? row : out + row - 0x50000000).toString(16);
  if (row === null || kept) console.log(s, `no place in ${model}'s build (src/fw/ports.mjs${kept ? ", which keeps E143's address" : ''}; the map: ${map === null ? 'unpaired' : `${map}${near && `, ${near}`}`})`);
  else if (lab !== null && lab !== map) console.log(s, `${model} ${lab} (src/fw/ports.mjs; the map: ${map === null ? 'unpaired' : `${map}${near && `, ${near}`}`})`);
  else console.log(s, map === null ? 'unpaired' : `${model} ${map}${near && ` (${near})`}`);
}
