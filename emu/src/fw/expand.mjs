// The run-time image of a main code block. Some builds store sections of it compressed: E144 (OM-5) keeps two
// `olycompress` containers (a 16-byte magic, u32 packed size, u32 raw size, 8 zero bytes, an LZ4 block), each at the
// start of the span it expands to, the rest of the span 0xFF; the boot section table after "BCS\0" lists those spans
// with flag 1, and the bootloader expands them before the code runs. Decoding each container in place gives the image
// the code sees, with every offset unchanged (file offset + the image base = run-time address). E143 and E147 have
// no container in their main block, so their image is returned unchanged (the same array).
import { lz4Block } from '../lab/resources.mjs';
import { BOARD } from './board.mjs';
import { IMAGE_BASE } from './model.mjs';
import { u32 } from '../util/bytes.mjs';

// The full 16-byte magic: 'olycompress' padded with five spaces (every container in the 33 bodies' blocks, X), so a
// stray 'olycompress' in code or data is not taken for a container head.
const MAGIC = new TextEncoder().encode('olycompress     ');

function find(b, from) {
  outer: for (let p = b.indexOf(MAGIC[0], from); p >= 0 && p + MAGIC.length <= b.length; p = b.indexOf(MAGIC[0], p + 1)) {
    for (let k = 1; k < MAGIC.length; k++) if (b[p + k] !== MAGIC[k]) continue outer;
    return p;
  }
  return -1;
}

// The run-time image: the expanded block, or rom itself when it holds no container and the board copies no data out
// of it. base and preload default to the model this process runs (src/fw/model.mjs, src/fw/board.mjs); given, they
// make the result a function of its inputs alone (bin/port.mjs expands another build than the lab's). expanded: rom is
// already expandBlobs' image (a patch overlay's run-time image, src/fw/patch.mjs applyPatches' image block), so only
// the preload rows are copied. Throws when a container does not decode to its raw size or would overrun the block.
export function expandImage(rom, { base = IMAGE_BASE, preload = BOARD.preload, expanded = false } = {}) {
  return relocate(expanded ? rom : expand(rom), base, preload);
}
// The block with its containers decoded in place and nothing else: the image a patch addressed in run-time addresses
// is applied to (E-M1-Miii's mods.json, src/fw/patch.mjs), before the preload rows copy out of it. A function of rom
// alone; rom itself when it holds no container.
export const expandBlobs = (rom) => expand(rom);
// The bytes in which image differs from stock (one length), as sorted [offset, length] runs
export function changedRanges(stock, image) {
  if (stock.length !== image.length) throw new Error(`changedRanges: ${image.length} bytes against ${stock.length}`);
  const out = [];
  for (let i = 0; i < image.length; i++) {
    if (image[i] === stock[i]) continue;
    const at = i;
    while (i < image.length && image[i] !== stock[i]) i++;
    out.push([at, i - at]);
  }
  return out;
}
// A patch overlay's run-time image and the bytes the patches changed in it, {rom, changed}: blocks is applyPatches' (the
// patched main block, or its patched run-time image), stock the stock block's run-time image (expandImage's). changed is
// the lab's env.patchRanges, read as run-time offsets, so it is the difference of the two images and not the patches'
// own offsets in the stored block: a stored byte inside a container is no byte of the image, and one of a preload row's
// source is at the row's destination too (E139 0x816172, inside a container, is run time 0x60853488; E142 0x22130c is
// 0x6024132c and its copy 0x61fa906c, X). Where the block has neither, the two are the same.
export function overlayImage(stock, blocks, o = {}) {
  const rom = blocks.image ? expandImage(blocks.image, { ...o, expanded: true }) : expandImage(blocks.main, o);
  return { rom, changed: changedRanges(stock, rom) };
}
// The reset head's copies of image data to RAM past the image (src/fw/board.mjs preload; E144: the boot data and the
// chunks linked at 0x61e3xxxx), rows [file offset, length, run-time address]: the image grows to cover them, each at
// its run-time offset (address - base), so every reader of the image by run-time address sees what the code sees,
// and the machine loads them with the image.
function relocate(img, base, rows) {
  if (!rows.length) return img;
  for (const [from, len, to] of rows) {
    if (to < base || from < 0 || len < 0 || from + len > img.length) throw new Error(`expandImage: preload row [0x${from.toString(16)}, 0x${len.toString(16)}, 0x${to.toString(16)}] out of bounds`);
  }
  const end = Math.max(img.length, ...rows.map(([, len, to]) => to - base + len));
  const out = new Uint8Array(end);
  out.set(img);
  for (const [from, len, to] of rows) out.set(img.subarray(from, from + len), to - base);
  return out;
}
function expand(rom) {
  let p = find(rom, 0);
  if (p < 0) return rom;
  const out = new Uint8Array(rom);
  // The next container is searched for past this one's stored bytes (p + 32 + packed), so an LZ4 block's bytes are
  // never read as a head; the next one sits at the end of this one's span (p + raw) or later.
  for (let packed; p >= 0; p = find(rom, p + 32 + packed)) {
    packed = u32(rom, p + 16);
    const raw = u32(rom, p + 20);
    if (p + 32 + packed > rom.length || p + raw > rom.length) throw new Error(`expandImage: container at 0x${p.toString(16)} overruns the block`);
    const data = lz4Block(rom.subarray(p + 32, p + 32 + packed), raw);
    if (data.length !== raw) throw new Error(`expandImage: container at 0x${p.toString(16)} decodes to ${data.length} bytes, header says ${raw}`);
    out.set(data, p);
  }
  return out;
}
