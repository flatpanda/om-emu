// The image engine's job programs from a .BIN (src/fw/models.mjs engine.bank): the table's 16-byte entries {flash
// address, size, 0, 0}, one per job, in the block that holds the table, each program read from that block's body at
// address - load - 0x20. A program is 64-byte lines; dev/fenykl/core.mjs Program.fromLines reads it.
import { walkBytes, decodeBlock, ContainerRefused } from './olyfw.mjs';

const ENTRY = 16, HEAD = 0x20;

// bank(bin, table, count) -> [Uint8Array per job]; bin is the whole .BIN, table the table's flash address
export function dspPrograms(bin, table, count) {
  const { blocks } = walkBytes(bin);
  const b = blocks.find((x) => x.load + HEAD <= table && table < x.load + HEAD + x.len);
  if (!b) throw new ContainerRefused(`no block holds the job table at 0x${table.toString(16)} (${blocks.length} blocks)`);
  const { data, cksum_ok } = decodeBlock(bin.subarray(b.off, b.off + 64 + b.len), b);
  if (!cksum_ok) throw new ContainerRefused(`block at 0x${b.off.toString(16)}: checksum not 0`);
  const at = (addr) => addr - b.load - HEAD, dv = new DataView(data.buffer, data.byteOffset, data.length);
  const out = [];
  for (let j = 0; j < count; j++) {
    const e = at(table) + ENTRY * j, addr = dv.getUint32(e, true), size = dv.getUint32(e + 4, true);
    if (dv.getUint32(e + 8, true) || dv.getUint32(e + 12, true)) throw new ContainerRefused(`job ${j}: table entry's last 8 bytes not 0`);
    if (!size || size % 64 || at(addr) < 0 || at(addr) + size > data.length) throw new ContainerRefused(`job ${j}: program 0x${addr.toString(16)}+0x${size.toString(16)} outside the block`);
    out.push(data.slice(at(addr), at(addr) + size));
  }
  return out;
}
