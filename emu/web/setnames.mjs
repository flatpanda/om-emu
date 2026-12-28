// The browser player's setting names (src/fw/setnames.mjs, docs/om1-settings-spec.md section 10): container block 2
// (the OE block with flags 0x0106) read from the dropped .BIN in the Worker at boot, descrambled chunk by chunk into
// one body (on E143 143,785,920 bytes; the stored bytes are never held whole beside it), its checksum verified as
// src/fw/olyfw.mjs decodeBlock verifies one, and the table found in it by the same rule node's host/setnames.mjs
// applies (bodyNames, with the value names and the check of the older bodies' ids from the main code block). The main
// code block of the same .BIN was checked against the model's digest by
// src/fw/labfw.mjs labFirmware before this runs, so the names are the release the lab runs. Nothing is kept: the body
// is dropped once the names are read, and the OPFS cache holds no block 2 (a boot from the cache has no names; the
// Worker says why). Throws SettingNameError where the .BIN has no block 2, its checksum is not 0 or the block holds no
// table. Worker-safe: the reader is labFirmware's, read(offset, length) -> Uint8Array | Promise<Uint8Array>.
import { descramble, sum32, endsDiffer, endsText } from '../src/fw/olyfw.mjs';
import { bodyNames, SettingNameError, NAMES_BLOCK_FLAGS } from '../src/fw/setnames.mjs';
import { hexDigits as hex } from '../src/util/hex.mjs';
import { giveBack } from '../src/util/bytes.mjs';

const CHUNK = 8 << 20;               // a multiple of 16: every chunk but the last descrambles whole groups

// The block 2 body of a walked container (blocks: src/fw/olyfw.mjs walk's list), descrambled and checked
export async function readBlock2(read, blocks, source = 'the .BIN') {
  const b = blocks.find((x) => x.typ === 'OE' && x.flags === NAMES_BLOCK_FLAGS);
  if (!b) throw new SettingNameError(`${source}: no OE block with flags 0x${hex(NAMES_BLOCK_FLAGS, 4)} (block 2, where the setting names are; ${blocks.length} blocks)`);
  if (b.error) throw new SettingNameError(`${source}: block 2 at 0x${hex(b.off, 8)}: ${b.error}`);
  const body = new Uint8Array(b.len);
  for (let p = 0; p < b.len; p += CHUNK) {
    const n = Math.min(CHUNK, b.len - p), src = await read(b.off + 32 + p, n);
    if (b.flags !== 0) descramble(src, body.subarray(p, p + n)); else body.set(src, p);
  }
  const head = await read(b.off, 32), tail = await read(b.off + 32 + b.len, 32), at = endsDiffer(head, tail);
  if (at >= 0) throw new SettingNameError(`${source}: ${endsText(b, at)}`);
  const total = (sum32(head) + sum32(body) + sum32(tail)) >>> 0;
  if (total !== 0) throw new SettingNameError(`${source}: block 2 at 0x${hex(b.off, 8)}: checksum total 0x${hex(total, 8)}, not 0 (a damaged or altered .BIN)`);
  return body;
}

// The model's names (SettingNames) from the .BIN's block 2, with `main` its main code block as bodyNames takes it;
// SettingNameError as readBlock2 and bodyNames throw
export async function binSettingNames(read, blocks, { model = null, source = 'the .BIN', main = null } = {}) {
  const body = await readBlock2(read, blocks, source);
  try { return bodyNames(body, main, { model, source }); } finally { giveBack(body); }
}
