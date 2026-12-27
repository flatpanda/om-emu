// The rules of facts.mjs for the other cores: where CPU 0's reset head starts them.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { FLASH_VIEW, cached } from './facts-const.mjs';
import { imageBase } from './facts-scan.mjs';

// The other cores' reset entries (docs/om1-cores-spec.md 3.1 step 4; src/lab/cpu1.mjs H-CPU1RELEASE, cpu2.mjs
// H-CPU2RELEASE, cpu3.mjs H-CPU3RELEASE): CPU 0's reset head writes each core's run-time entry to its start-address
// register, CPU n's at CORE_START + 4 (n - 1) (the registers' meaning is I), by `mov imm32,Am` (the entry), `mov
// imm32,An` (the register), `mov Am,(An)` (fc dc+m imm32, fc dc+n abs32, f0 10+4m+n). X: on the 19 bodies of
// src/fw/models.mjs every such store lies at block offsets 0x278..0x38c and there are the kernel's CPUs less one of
// them. The block is searched whole, and a store outside CORE_HEAD throws, as do an entry outside the image, two entries for
// one register, registers not CPUs 1..k in a row and, where cpus (kernelCpus) is given, a count other than cpus - 1.
// Returns [{cpu, at, last, word, entry, offset}] by cpu (at: the first mov's address in the flash notation, last: that of
// the last store where the same one is repeated; entry: the run-time address in the cached view; offset: its block
// offset), or undefined where there is none and cpus is not given.
export const CORE_START = 0x98d00140, CORE_START_MAX = 3, CORE_HEAD = [0xb6, 0x500];
export function coreStarts(img, cpus = null) {
  const { base } = imageBase(img), found = new Map();
  for (let o = img.indexOf(0xfc); o >= 0 && o + 14 <= img.length; o = img.indexOf(0xfc, o + 1)) {
    const m = img[o + 1] - 0xdc, n = img[o + 7] - 0xdc;
    if (m < 0 || m > 3 || n < 0 || n > 3 || m === n || img[o + 6] !== 0xfc || img[o + 12] !== 0xf0 || img[o + 13] !== (0x10 | m << 2 | n)) continue;
    const word = u32(img, o + 8), k = (word - CORE_START) >>> 0;
    if (k & 3 || k >= 4 * CORE_START_MAX) continue;
    const at = FLASH_VIEW + o, entry = cached(u32(img, o + 2)), cpu = (k >> 2) + 1, had = found.get(cpu);
    if (o < CORE_HEAD[0] || o + 14 > CORE_HEAD[1]) throw new Error(`coreStarts: a store to CPU ${cpu}'s start register at ${h8(at)}, outside the reset head`);
    if (entry < base || entry >= base + img.length) throw new Error(`coreStarts: CPU ${cpu}'s start register takes ${h8(entry)} at ${h8(at)}, outside the image`);
    if (had && had.entry !== entry) throw new Error(`coreStarts: CPU ${cpu}'s start register ${h8(word)} takes ${h8(had.entry)} at ${h8(had.at)} and ${h8(entry)} at ${h8(at)}`);
    if (had) had.last = at; else found.set(cpu, { cpu, at, last: at, word, entry, offset: entry - base });
  }
  if (cpus !== null && found.size !== cpus - 1) throw new Error(`coreStarts: ${found.size} start registers written, the kernel's ${cpus} CPUs want ${cpus - 1}`);
  if (!found.size) return undefined;
  const rows = [...found.values()].sort((a, b) => a.cpu - b.cpu);
  if (rows.some((r, i) => r.cpu !== i + 1)) throw new Error(`coreStarts: start registers for CPUs ${rows.map((r) => r.cpu).join(', ')}, not 1..${rows.length} in a row`);
  return rows;
}
// The head's release word around those stores (E143's H-CPU2RELEASE flag 0xa3258360, cores spec 3.1 step 4): the word
// of the `mov Dm,(abs32)` (fc 81+4m abs32) right before the first start store, which the head stores again within
// CORE_RELEASE_SPAN bytes after the last. The values stored (0, then 1 on E143) are not read here. waits: the CPUs
// whose entry spins on the word (cores spec 3.2) within its first CORE_RELEASE_SPAN bytes, `mov (abs32),d0; cmp 0,d0;
// beq` or `bne` back to the load (fc a4 abs32, a0 00, c8 or c9 f8), each {cpu, until}: 'nonzero' where it loops while
// the word is 0 (beq), 'zero' where it loops while it is not (bne). X, by body: all of them until it is not 0 on E143,
// E146, E147, E144, E148, E139, E142, E140, E145, E133, E130, E129 and E132; CPU 2 alone on E134, until it is not 0,
// and on E118, E120 and E122, until it is 0 (the 1 that releases E143's cores would hold it there); none on E137.
// Returns {word, stores, waits}, or null where the stores are not of that shape, as on E125.
export const CORE_RELEASE_SPAN = 0x200;
export function coreRelease(img, starts) {
  if (!starts?.length) return null;
  const first = Math.min(...starts.map((r) => r.at)) - FLASH_VIEW, last = Math.max(...starts.map((r) => r.last)) - FLASH_VIEW;
  const store = (o) => img[o] === 0xfc && (img[o + 1] & 0xf3) === 0x81;
  if (!store(first - 6)) return null;
  const word = u32(img, first - 4), stores = [FLASH_VIEW + first - 6];
  for (let o = last + 14; o + 6 <= Math.min(img.length, last + 14 + CORE_RELEASE_SPAN); o++) if (store(o) && u32(img, o + 2) === word) stores.push(FLASH_VIEW + o);
  if (stores.length < 2) return null;
  const spin = (o) => img[o] === 0xfc && img[o + 1] === 0xa4 && u32(img, o + 2) === word &&
    img[o + 6] === 0xa0 && img[o + 7] === 0 && (img[o + 8] === 0xc8 || img[o + 8] === 0xc9) && img[o + 9] === 0xf8;
  const waits = [];
  for (const r of starts) {
    const ways = new Set();
    for (let o = r.offset; o + 10 <= Math.min(img.length, r.offset + CORE_RELEASE_SPAN); o++) if (spin(o)) ways.add(img[o + 8] === 0xc8 ? 'nonzero' : 'zero');
    if (ways.size > 1) throw new Error(`coreRelease: CPU ${r.cpu}'s entry waits on ${h8(word)} both ways`);
    if (ways.size) waits.push({ cpu: r.cpu, until: [...ways][0] });
  }
  return { word, stores, waits };
}
