// The programs of the image engine's DSP in the user's NAND (E143, E146, E147; docs/hle-gaps/4.6.md 4.6.41): the items of
// the resource type 0x8007, a sub-block of the large-data block (X on the three: 0x47f00000, 0x240000 bytes; E143 has
// 18 items, E146 and E147 21). An item's number is its job's: the driver's function of job n loads item n (facts-system.mjs
// dspJob2 and its siblings, D). An item is the program itself, from its first bundle, zeros up to a multiple of 512.
// A host's extract keeps the items of at most RECORD_MAX bytes (jobs 2, 9, 18 and 19 among them); the larger ones (0, 1, 8, 11
// and 13) come from nand.large, a host with the whole block or the .BIN (checks/lib/env.mjs largeRecord).
import { NandError, nandIndex, subIndexOf } from './nand.mjs';
import { hex8 } from '../util/hex.mjs';

export const DSP_TYPE = 0x8007;
const LARGE_DATA_FLAGS = 0x0106, HEAD = 48;       // an index's head and its first entry

const indexAt = (nand, at) => {
  const [first] = nandIndex(nand.read(at, HEAD)).entries;
  if (!first || first.address - at < HEAD) throw new NandError(`NAND: no index at ${hex8(at)}`);
  return nandIndex(nand.read(at, first.address - at)).entries;
};
// The items of the NAND view `nand` (src/fw/nand.mjs extractSource or nandSource), as [{address, size}]. rom: the main code
// block, base: its run-time address and size: res_size, for the type's sub-index (subIndexOf); null on a NAND without
// the large-data block
export function dspItems(nand, rom, { image_base, res_nand }) {
  const area = nand.areas.find((a) => a.flags === LARGE_DATA_FLAGS);
  if (!area || !res_nand) return null;
  const sub = subIndexOf(rom, image_base, res_nand.size, DSP_TYPE), at = indexAt(nand, area.load)[sub];
  if (!at) throw new NandError(`NAND: the large-data block has no sub-block ${sub}`);
  return indexAt(nand, at.address);
}
// An item's bytes: from the NAND view, else from the host's larger source; NandError where neither has it
export function dspProgram(nand, { address, size }) {
  try { return nand.read(address, size); } catch (e) {
    const b = e instanceof NandError ? nand.large?.(address, size) : null;
    if (!b) throw e;
    return b;
  }
}
