// The face detector's two engines, refused by name (docs/hle-gaps/4.6.md 4.6.30; E143, D). CPU 3's task FACE_FD drives
// them for an image it is given: the first at 0x99600000 (its driver 0x505201eb..0x50520f36 names +0x000..+0x40c8 and
// starts it with 1, then 0, into +0x000; IRQ 287, attached on CPU 3 at level 5 by 0x50524c5a with the handler
// 0x50520e84, whose acknowledge 0x50520e52 writes this engine's +0x008), the second at 0x99a00000
// (0x50524ff7..0x50525480, +0x000..+0x4020; IRQ 286, by 0x50524cfb with 0x5052554e, whose 0x50525459 writes its
// +0x008). What they compute is not known, so nothing is answered: every access is a bus error whose line names the
// engine, and neither IRQ is ever raised. Without this region an access was the lab stub's bus error on a bare address.
// The lab adds it where it starts the tasks (src/lab/face.mjs), as src/dev/camfe.mjs is added.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

export const FACE_ENGINES = [{ base: 0x99600000, size: 0x5000, irq: 287 }, { base: 0x99A00000, size: 0x5000, irq: 286 }];

export class FaceEngines {
  constructor(machine) {
    this.m = machine;
    this.refused = [];                 // the CPU accesses refused: {write, address, size, value, pc}
    for (const e of FACE_ENGINES) addRegion({ base: e.base, size: e.size, kind: K_MMIO, name: 'om1.faceeng',
      dev: { read: (a, w, dbg) => this.refuse(e, false, a >>> 0, w, 0, dbg), write: (a, v, w, dbg) => this.refuse(e, true, a >>> 0, w, v >>> 0, dbg) } });
  }
  refuse(e, write, address, size, value, dbg) {
    if (!dbg) {
      this.refused.push({ write, address, size, value, pc: ctx.pc() >>> 0 });
      this.m.stderr(`om-emu: om1.faceeng REFUSED ${write ? 'write' : 'read'} ${hex8(address)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())} (${this.what(e)})`);
    }
    throw BUS;
  }
  what(e) { return `the face detector's engine at ${hex8(e.base)}, IRQ ${e.irq}: not modelled`; }
  // the engine at an address, for a stop's message, or null
  at(address) { const e = FACE_ENGINES.find((x) => address >= x.base && address < x.base + x.size); return e ? this.what(e) : null; }
}
