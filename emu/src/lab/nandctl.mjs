// The NAND through its own driver (opt-in: nand_ctl 'native' or OM_NAND_CTL=native; E143, E146, E147;
// docs/hle-gaps/4.6.md 4.6.35): the flash access 0x500022c2 (fact storage nand.access), which S-FSNAND, S-LENSNAND and
// S-RESNAND answer in the default session, runs natively down to the controller (S-NANDCTL, src/dev/nand.mjs): the
// access guard 0x50000735, the semaphore 0x60042f58, the bad-block table's lookup 0x50000b21, the page and block
// commands and their polls. E143's addresses, D; E146's and E147's are the port's.
//   H-NANDBBM   the driver's bad-block table in DRAM (E143 0xa001cf80, src/fw/facts.mjs nandDriver), which the stage
//               before the main block leaves (the reset head only sums it, 0x50000bcf; that stage is not in the update,
//               4.6.35): a chip without a bad block, {n, n} for the user blocks 0..0x7c5, {n, 0xffffffff} for the
//               rest, whose spares 0x7c6..0x7f5 are then free (D: the replacement 0x500009de takes the first spare
//               with -1 at +4), and the firmware's own sum function run for the word 0x97f01ffc that every write and
//               erase checks first (0x50000b6e). E147's head does not run it (D): there the earlier stage must (I)
//   S-NANDCTL   the controller's model with the chip's content: the update's blocks as S-RESNAND serves them (env.nand,
//               the resource block from env.resBlock), the sound area (the host's or the lab-made image), and what the
//               firmware programs and erases, kept for the session
//   A-NANDBLANK everything else reads erased (0xff): the file system's area, the lens caches, the settings' mirrors, the
//               RAM log and the camera's own data, none of them in the update. status() lists the areas read so
// The reads the host cannot serve stop the session by the name S-RESNAND's do: an observer at the access's entry (it
// changes nothing and the access runs on) looks at a read's range first and refuses one the extract does not hold,
// which the page model could only answer with wrong bytes. A page the extract holds in part is filled with 0xff; its
// missing part can reach only the driver's own bounce buffer (0x50002033 copies the wanted bytes out of it).
// The write function flushes the caches before it starts (E143 0x5003f097, D): K-CFLUSH answers that caller too, as the
// lab has no caches (menu.mjs).
// Still stood in with it: the settings' save and mirrors (S-NVRAM or S-FLASHSAVE, at the save's own functions, so the
// kept file is the same), the RAM log's save (S-PWRLOG, 2 MiB: 0.23 s of lab time, in polls), CPU 3's boot read
// (H-CPU3JOBS) and the section loader (SNOR).
import { fact, isUnmapped } from '../fw/model.mjs';
import { STORAGE_E143 } from '../fw/facts-const.mjs';
import { nandDriver } from '../fw/facts-ui.mjs';
import { NandError } from '../fw/nand.mjs';
import { PAGE, BLOCKS, BLOCK_PAGES } from '../dev/nand.mjs';
import { K_CFLUSH } from './menu.mjs';
import { strictCacheFlush } from '../core/mem.mjs';
import { runtime, disasm, where, FirmwareError } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export class NandCtlError extends FirmwareError {}

export const NAND_BASE = 0x40000000, NAND_BYTES = BLOCKS * BLOCK_PAGES * PAGE;
const OP = 0x300, OPS = { 0x100: 'write', 0x200: 'read', 0x300: 'erase' };   // the access's operation bits (0x500022cd)

// The bad-block table of a chip without a bad block: `blocks` entries {u32 replacement, u32 source}, the user blocks
// below `first` their own both, the others with source 0xffffffff (free).
export function identityTable({ blocks, spares: [first] }) {
  const out = new Uint32Array(2 * blocks);
  for (let n = 0; n < blocks; n++) { out[2 * n] = n; out[2 * n + 1] = n < first ? n : 0xFFFFFFFF; }
  return new Uint8Array(out.buffer);
}

// The chip's content by page: (page) => its 2048 bytes, or null where neither the update's blocks (source, {areas,
// read(addr, n), kept?(addr, n)}: src/fw/nand.mjs) nor the sound image ({load, bytes}) has any of it.
export function chipContent(source, sound = null) {
  return (page) => {
    const lo = NAND_BASE + page * PAGE, hi = lo + PAGE;
    let out = null;
    const put = (at, bytes) => { out ??= new Uint8Array(PAGE).fill(0xFF); out.set(bytes, at - lo); };
    for (const a of source.areas) {
      const from = Math.max(lo, a.load), to = Math.min(hi, a.load + a.size);
      if (from >= to) continue;
      const parts = source.kept ? source.kept(from, to - from) : [[from, to - from]];
      if (!parts.length) source.read(from, to - from);                 // (throws NandError: nothing of it is kept)
      for (const [at, n] of parts) put(at, source.read(at, n));
    }
    if (sound) {
      const from = Math.max(lo, sound.load), to = Math.min(hi, sound.load + sound.bytes.length);
      if (from < to) put(from, sound.bytes.subarray(from - sound.load, to - sound.load));
    }
    return out;
  };
}

export class NandCtl {
  // session: the PlaySession; source: the update's blocks (the resource block's body the lab's own); sound: {load,
  // bytes} or null; mutant: a control of test_nandctl.mjs
  constructor(session, source, sound, mutant = null) {
    this.s = session; this.source = source; this.sound = sound; this.mutant = mutant;
    this.f = fact('storage', STORAGE_E143).nand;
    this.driver = nandDriver(session.lab.image);
    if (!this.driver) throw new NandCtlError('S-NANDCTL: the reset head has no NAND driver of E143\'s form (src/fw/facts.mjs nandDriver)');
    this.dev = session.lab.sim.m.devices.nand;
    const { base, irq, blocks } = this.driver;
    if (!this.dev || this.dev.cfg.base !== base || this.dev.cfg.irq !== irq || blocks !== BLOCKS) {
      throw new NandCtlError(`S-NANDCTL: the driver names the controller ${h8(base)}, IRQ ${irq} and ${blocks} blocks, the board ${this.dev ? `${h8(this.dev.cfg.base)}, IRQ ${this.dev.cfg.irq}` : 'none'} and ${BLOCKS}`);
    }
    this.counts = { read: 0, write: 0, erase: 0 };
    this.blank = new Set();        // the blocks (128 KiB, by address) a read found neither content nor a program in
    this.log = [];
  }
  bring_up() {
    const { lab } = this.s, { sim } = lab, { table, sum, sum_set, flush } = this.driver;
    const content = chipContent(this.source, this.sound);
    this.dev.connect((page) => {
      const b = content(page);
      if (b === null) this.blank.add(NAND_BASE + Math.floor(page / BLOCK_PAGES) * BLOCK_PAGES * PAGE);
      return b;
    });
    // (the mutant nand-badblock: block 0x41ec0000's entry names a spare, which reads erased)
    const t = identityTable(this.driver);
    if (this.mutant === 'nand-badblock') new DataView(t.buffer).setUint32(8 * ((0x41EC0000 - NAND_BASE) / (BLOCK_PAGES * PAGE)), this.driver.spares[0], true);
    sim.write(table, t);
    lab.step('H-NANDBBM the bad-block table\'s sum 0x50000bcf (the reset head)', () => lab.call(sum_set, null, null, null, 10));
    let total = sim.u32(sum);
    for (let i = 0; i < t.length; i += 4) total = (total + sim.u32(table + i)) >>> 0;
    if (total !== 0) throw new NandCtlError(`H-NANDBBM: the table at ${h8(table)} and the word ${h8(sum)} sum to ${h8(total)}, want 0`);
    if (isUnmapped(this.f.access) || (lab.hooks.has(runtime(this.f.access)) && !lab.nv_areas)) throw new NandCtlError(`S-NANDCTL: the access ${h8(this.f.access)} is ${isUnmapped(this.f.access) ? 'not placed' : 'answered already'}`);
    const look = (h, r) => { this._look(r); lab.passthrough(r); };
    if (lab.nv_areas) lab.nv_areas.below = look;                       // the settings stores' banks stay the host's (nvareas.mjs)
    else lab.hook(this.f.access, look, 'S-NANDCTL (observer)', true);
    if (flush.fn !== K_CFLUSH) throw new NandCtlError(`S-NANDCTL: the write function flushes the cache with ${h8(flush.fn)}, the lab's K-CFLUSH is ${h8(K_CFLUSH)}`);
    lab.wrap(K_CFLUSH, (prev) => (h, r) => (disasm(r.mdr) === flush.ret ? (strictCacheFlush(), h.finish(r)) : prev(h, r)), 'K-CFLUSH');
    lab.lt.idle_steps.push(() => this.idle_step());
  }
  // the lab task's idle point (src/lab/kernel.mjs idle_steps): while a command runs with its interrupt on (the access's
  // interrupt mode, 0x20000: the caller waits for the handler's flag at 0x5003ec8f), lab time runs to its end
  idle_step() {
    const { due, enabled } = this.dev;
    if (due === Infinity || !enabled) return false;
    this.s.lab.run_to_event(due);
    return 'again';
  }
  // the access's entry: d0 bytes, d1 operation, a0 memory, a1 flash address
  _look(r) {
    const at = r.a1 >>> 0, n = r.d0 >>> 0, op = r.d1 >>> 0, kind = OPS[op & OP] ?? `operation 0x${op.toString(16)}`;
    if (kind === 'read' && n > 0 && at >= NAND_BASE && at + n <= NAND_BASE + NAND_BYTES) {
      for (const a of this.source.areas) {
        const from = Math.max(at, a.load), to = Math.min(at + n, a.load + a.size);
        if (from >= to || !this.source.kept) continue;
        if (this.source.kept(from, to - from).reduce((t, [, k]) => t + k, 0) === to - from || this.programmed(from, to)) continue;
        try { this.source.read(from, to - from); } catch (e) {
          if (e instanceof NandError) throw new NandCtlError(`S-NANDCTL: a read of ${n} bytes at ${h8(at)} from ${where(r.mdr)}: ${e.message}`);
          throw e;
        }
      }
    }
    if (kind in this.counts) this.counts[kind] += 1;
    this.log.push(['nand', `${kind} ${n} bytes at ${h8(at)} from ${where(r.mdr)}`]);
  }
  // every page of [from, to) is the device's own (programmed or erased in the session)
  programmed(from, to) {
    for (let p = Math.floor((from - NAND_BASE) / PAGE); p < Math.ceil((to - NAND_BASE) / PAGE); p++) if (!this.dev.pages.has(p)) return false;
    return true;
  }
  status() {
    return { accesses: { ...this.counts }, pages: { ...this.dev.counts }, blank: [...this.blank].sort((a, b) => a - b).map(h8), sound: this.sound ? `an image of ${this.sound.bytes.length} bytes` : 'erased' };
  }
  take_log() { return this.log.splice(0); }
}
