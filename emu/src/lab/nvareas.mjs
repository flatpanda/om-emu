// The banks of the settings stores in the camera's flash (E143, E146, E147 with S-NVRAM; docs/hle-gaps/4.7.md 4.7.76).
// The firmware keeps two banks of E (0x41620000, 0x41660000) and of M (in the slot 0x4eb20000 + 512 KiB x n, 256 KiB
// apart, n the count of replaced areas on the page 0x4f8a0000, up to 27; then the pair 0x415a0000), writes the older
// one at each save with the sequence one up, and loads the newer valid one at a start (D, X). With these areas its own
// code does all of it: the boot's load 0x5003e0a1 runs before the registry bootstrap, the write 0x5003d9da and the
// flash task 0x5003d8eb run natively, and only the NAND access 0x500022c2 is answered, for these ranges.
//   A-NVAREA  what was never written there reads erased (0xff), as a new camera's flash is taken to; a write erases or
//             programs at once, takes no lab time and never fails. A program of bytes that are not erased, and the
//             update operation 0x10101, stop the session by name
// A document of an earlier version, with the stores' last images alone (or one an earlier version saved to since), is
// put into the banks as two saves would have left it, and loaded from there. The addresses are read from each image
// (src/fw/facts-nvram.mjs flashStores); a body it reads none on keeps the write itself answered (menu.mjs S-NVRAM)
import { flashStores } from '../fw/facts-nvram.mjs';
import { STORAGE_E143 } from '../fw/facts-const.mjs';
import { fact } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { u32 } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { AREA_BLOCK } from './nvramdoc.mjs';
import { FirmwareError, where } from './hle.mjs';

const ERASED = 0xFF, WRITE = 0x10100, PROGRAM = 0x10108, READ = 0x10200, ERASE = 0x10300, FREE = 0xFFFFFFFF;
const SAVES = 40000;                 // the saves a slot takes (0x5003dc38)
class NvAreaError extends FirmwareError {}

export const flashStoresOf = (rom, write, cflush) => ruleOf(rom, `flashStores ${write}`, () => flashStores(rom, write, cflush));

// the bootstrap's test of a store's image (0x5003f7d4): a format byte that is not erased, and all halfwords sum to 0
const halfwordSum = (b) => { let sum = 0; for (let i = 0; i < b.length; i += 2) sum += b[i] | b[i + 1] << 8; return sum & 0xffff; };
export const imageGood = (b) => b[0] !== 0 && b[0] !== ERASED && halfwordSum(b) === 0;

// the store image with this sequence number (the word at +4) and its check halfword at +2 made again: all halfwords
// sum to 0 (0x5003f7d4)
export function withSequence(img, seq) {
  const b = img.slice();
  new DataView(b.buffer).setUint32(4, seq, true);
  b[2] = b[3] = 0;
  const sum = -halfwordSum(b) & 0xffff;
  b[2] = sum & 0xff; b[3] = sum >>> 8;
  return b;
}

export class NvAreas {
  // f: flashStores' reading; kept: Map(block address -> bytes) of an earlier session, or null; save(changes): the
  // blocks a write changed, [[address, bytes or null (erased)]]
  constructor(lab, f, kept, save) {
    this.lab = lab; this.f = f; this.save = save;
    const [E0, E1, M0, M1] = f.table, { at, count, step } = f.slots;
    this.ranges = [[at, at + count * step], ...[E0, E1].map((e) => [e.nand, e.nand + f.slots.bank]), ...[M0, M1].map((e) => [e.nand, e.nand + e.bytes]), [f.page.at, f.page.at + AREA_BLOCK]];
    this.blocks = new Map();
    for (const [a, b] of kept ?? []) {
      if (!this.holds(a, AREA_BLOCK)) throw new NvAreaError(`S-NVRAM: the kept state has a block at ${h8(a)}, where this body keeps no settings`);
      this.blocks.set(a, b.slice());
    }
    this.below = null;               // another layer's answer for what is not here (nandctl.mjs)
    this.counts = { read: 0, write: 0, erase: 0 };
  }
  holds(at, n) { return n > 0 && this.ranges.some(([a, b]) => at >= a && at + n <= b); }
  read(at, n) {
    const out = new Uint8Array(n).fill(ERASED);
    this.each(at, n, (a, from, to, o) => { const b = this.blocks.get(a); if (b) out.set(b.subarray(from, to), o); });
    return out;
  }
  each(at, n, f) {
    for (let o = 0; o < n;) {
      const a = Math.floor((at + o) / AREA_BLOCK) * AREA_BLOCK, from = at + o - a, to = Math.min(AREA_BLOCK, from + n - o);
      f(a, from, to, o);
      o += to - from;
    }
  }
  // the two banks of slot n of M, of the pair after the last slot, or of E
  banks(name, n = 0) {
    const [E0, E1, M0, M1] = this.f.table, { at, count, step, bank } = this.f.slots;
    return name === 'E' ? [E0.nand, E1.nand] : n < count ? [at + n * step, at + n * step + bank] : [M0.nand, M1.nand];
  }
  size(name) { return this.f.table[name === 'E' ? 0 : 2].bytes; }
  // the store a program at `at` saves, or null
  storeAt(at) {
    const { at: s, count, step, bank } = this.f.slots, [E0, E1, M0, M1] = this.f.table;
    return at === E0.nand || at === E1.nand ? 'E' : at === M0.nand || at === M1.nand || (at >= s && at < s + count * step && (at - s) % bank === 0) ? 'M' : null;
  }
  put(at, bytes) { this.each(at, bytes.length, (a, from, to, o) => { let b = this.blocks.get(a); if (!b) this.blocks.set(a, b = new Uint8Array(AREA_BLOCK).fill(ERASED)); b.set(bytes.subarray(o, o + to - from), from); }); }
  // the images of an earlier version's document that are newer than every bank here, as that many saves would have
  // left them: the image in its number's bank (an odd number's is bank 1: a blank camera's first save is number 1 there),
  // the one before it in the other, but for a slot's first save. The bank before it is a copy, with its number and so with
  // a check of its own: an image that does not pass the bootstrap's test would come out of it as a good one, so it stops
  // the session by name here, before any block is changed, as the bootstrap's prints do on the bodies without banks
  adopt(images) {
    const out = [], changed = [], take = [], { count } = this.f.slots;
    for (const [name, img] of Object.entries(images)) {
      if (!img || img.length < 8) continue;
      if (img.length !== this.size(name)) throw new NvAreaError(`S-NVRAM: saved store ${name} is ${img.length} bytes, not ${this.size(name)}`);
      const seq = u32(img, 4);
      let newest = -1;
      for (let n = 0; n <= (name === 'M' ? count : 0); n++) for (const a of this.banks(name, n)) { const s = u32(this.read(a, 8), 4); if (s !== FREE) newest = Math.max(newest, s); }
      if (seq <= newest) continue;
      if (!imageGood(img)) throw new NvAreaError(`S-NVRAM: the saved store ${name} is damaged (format byte ${img[0]}, its halfwords sum to 0x${halfwordSum(img).toString(16)}, not 0): a broken save, not a blank camera`);
      take.push([name, img, seq]);
    }
    for (const [name, img, seq] of take) {
      const slot = name === 'M' ? Math.min(count, Math.floor(seq / SAVES)) : 0, banks = this.banks(name, slot), k = seq & 1;
      for (const a of banks) for (let o = 0; o < this.f.slots.bank; o += AREA_BLOCK) { this.blocks.delete(a + o); changed.push(a + o); }
      this.put(banks[k], img);
      if (seq % SAVES !== 1 && seq !== 0) this.put(banks[1 - k], withSequence(img, seq - 1));
      if (name === 'M' && slot > 0) this.page(slot, changed);
      out.push(name);
    }
    if (changed.length) this.save(changed.map((a) => [a, this.blocks.get(a) ?? null]));
    return out;
  }
  // whether a bank of the store holds anything, good or not
  written(name) {
    for (let n = 0; n <= (name === 'M' ? this.f.slots.count : 0); n++) {
      for (const a of this.banks(name, n)) for (let o = 0; o < this.f.slots.bank; o += AREA_BLOCK) if (this.blocks.has(a + o)) return true;
    }
    return false;
  }
  // the page of replaced areas with the count n: the word at +0, the check at +2044 (0x5003eb91 over the 2044 bytes
  // before it)
  page(n, changed) {
    const b = new Uint8Array(this.f.page.bytes), end = b.length - 4;
    b[0] = n;
    b[end] = -n & 0xff; b[end + 1] = -n >> 8 & 0xff;
    this.blocks.delete(this.f.page.at);
    this.put(this.f.page.at, b);
    changed.push(this.f.page.at);
  }
  // the access's hook. on_program(store name, bytes, caller): after a store's program
  hook(on_program) {
    const { access } = fact('storage', STORAGE_E143).nand, { lab } = this;
    lab.hook(access, (h, r) => {
      const mem = r.a0 >>> 0, at = r.a1 >>> 0, n = r.d0 >>> 0, op = r.d1 >>> 0, what = () => `NAND access 0x${op.toString(16)} of ${n} bytes at ${h8(at)} from ${where(r.mdr)}`;
      if (!this.holds(at, n)) {
        if (this.below) return this.below(h, r);
        throw new NvAreaError(`A-NVAREA: ${what()}: outside the settings stores' banks, and no other layer of the flash holds it`);
      }
      if (op === READ) { this.counts.read++; lab.sim.write(mem, this.read(at, n)); return h.finish(r, { d0: 0 }); }
      if (op !== WRITE && op !== PROGRAM && op !== ERASE) throw new NvAreaError(`A-NVAREA: ${what()}: an operation the stores' code does not use (read, erase, program, both)`);
      const changed = [];
      if (op !== PROGRAM) {
        if (at % AREA_BLOCK) throw new NvAreaError(`A-NVAREA: ${what()}: an erase inside a block`);
        for (let o = 0; o < n; o += AREA_BLOCK) { this.blocks.delete(at + o); changed.push(at + o); }
        this.counts.erase++;
      } else if (this.read(at, n).some((x) => x !== ERASED)) throw new NvAreaError(`A-NVAREA: ${what()}: a program over bytes that are not erased`);
      if (op !== ERASE) {
        this.put(at, lab.sim.read(mem, n));
        this.counts.write++;
        if (op === PROGRAM) this.each(at, n, (a) => changed.push(a));
      }
      // each access goes to the host on its own: a player ended between the erase and the program has lost that save
      this.save(changed.map((a) => [a, this.blocks.get(a) ?? null]));
      const name = op === ERASE ? null : this.storeAt(at);
      if (name && n === this.size(name)) on_program(name, lab.sim.read(mem, n).slice(), r);
      return h.finish(r, { d0: 0 });
    }, 'A-NVAREA');
  }
}
