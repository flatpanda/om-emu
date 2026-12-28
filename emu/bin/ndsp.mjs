#!/usr/bin/env node
// The programs of the image engine's DSP (E143, E146, E147; docs/hle-gaps/4.6.md 4.6.41), read from the user's own
// firmware: without ITEM, the items with their sizes and what the decoder does not know in each; with ITEM, its listing,
// a bundle a line (src/dev/ndsp/decode.mjs), from the byte FROM to TO. The body is OM_EMU_MODEL's, E143 by default.
// Exit 1 when the listing met a bundle the decoder refuses. Items above 64 KiB need the whole large-data block or the .BIN.
//   [OM_EMU_MODEL=E146] node emu/bin/ndsp.mjs [ITEM [FROM [TO]]]
import fs from 'node:fs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { loadNand, ORIGINAL } from '../checks/lib/env.mjs';
import { dspItems, dspProgram } from '../src/fw/dspprog.mjs';
import { BUNDLE, NdspRefused, codeLength, decodeBundle, text } from '../src/dev/ndsp/decode.mjs';
import { hexDigits } from '../src/util/hex.mjs';

const fail = (why, code = 1) => { process.stderr.write(`ndsp.mjs: ${why}\n`); process.exit(code); };
const [item, from = '0', to = null] = process.argv.slice(2);
if ([item ?? '0', from, to ?? '0'].some((v) => !/^(\d+|0x[0-9a-f]+)$/i.test(v)) || process.argv.length > 5) fail('usage: node emu/bin/ndsp.mjs [ITEM [FROM [TO]]]', 2);
const nand = loadNand(), items = nand && dspItems(nand, new Uint8Array(fs.readFileSync(ORIGINAL)), MODEL_INFO);
if (!items) fail(`${MODEL} has no such programs in the lab`);
if (item === undefined) {
  for (const [n, it] of items.entries()) {
    let p;
    try { p = dspProgram(nand, it); } catch (e) { console.log(`${n}: ${it.size} bytes, not on this disk`); continue; }
    const code = codeLength(p), unknown = new Map();
    for (let at = 0; at < code; at += BUNDLE) try { decodeBundle(p, at); } catch (e) {
      if (!(e instanceof NdspRefused)) throw e;
      const k = e.message.replace(/^.*?program at 0x\w+: /, '').replace(/ \(\w+\)/, '').replace(/bits \w+/, 'bits'); unknown.set(k, (unknown.get(k) ?? 0) + 1);
    }
    console.log(`${n}: ${it.size} bytes, ${code / BUNDLE} bundles${unknown.size ? `; not known: ${[...unknown].map(([k, c]) => `${k} (${c})`).join(', ')}` : ''}`);
  }
  process.exit(0);
}
if (!items[Number(item)]) fail(`${MODEL} has the items 0 to ${items.length - 1}`);
const p = dspProgram(nand, items[Number(item)]), end = Math.min(to === null ? Infinity : Number(to), codeLength(p));
let bad = 0;
for (let at = Math.floor(Number(from) / BUNDLE) * BUNDLE; at < end; at += BUNDLE) {
  let line;
  try { line = decodeBundle(p, at).map((o) => `${o.slot} ${text(o)}`).join(' | '); } catch (e) { if (!(e instanceof NdspRefused)) throw e; bad++; line = `?? ${e.message}`; }
  console.log(`${hexDigits(at, 5)}  ${line}`);
}
process.exit(bad ? 1 : 0);
