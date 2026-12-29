// The shutter mechanism's unit at 0x9b900000 (E143; docs/hle-gaps/7.md section 7.2, docs/hle-gaps/4.1.md 4.1.33): the
// registers the lab's runs reach, each with the code that touches it. (The strobe's unit at 0x9b800000: stbunit.mjs.)
// Every register here is written and never read back by the code the lab runs, so each is storage; a debugger reads
// the last write. Any other offset, a width other than 4, a read of a register the firmware only writes, and a debugger
// write are UNKNOWN (a bus error with a stderr line, as every unread unit of the lab's).
//
// The mechanism unit (271 registers on the OM-1 line, 7.2; the driver gap@0x50108fe0 does not run, H-MECCOUNT apart):
//   +0x000  the unit's reset: 0 at the reference-counted power-on's open 0x5010b937 (from 0x501090e9 when the count
//           0x629651a8 is 0), 1 at the close 0x5010ba1e (D)
//   +0x004  0 at the open, 0x1ffff at the close (D; the bits' roles ?)
//   +0x020, +0x024, +0x028  the twelve packed 5-bit fields the open's 0x5010b996 writes from its table (D; routing ?)
//           The lens attach reaches the power-on (0x502c86bb -> 0x5010fd7a -> 0x501090e9) and so the four writes
//           above (src/dev/lensssc.mjs kept them as storage words until 2026-12-05)
//   +0x02c  a three-bit field: 0x5010e2cb writes d0 & 7 (`and 7,d0`, `mov d0,(0x9b90002c)`, 0x5010e2cb..0x5010e2d4,
//           D), its one caller 0x5010a019 (D: no other call or jump reaches 0x5010e2cb). STB_SEQ's module init
//           0x501c169d (USTART2's call at 0x501e901b, before it starts STB_SEQ at 0x501e9029) reaches it through
//           0x501bd625 -> 0x501c16e0: the mechanism's power-on 0x501090e9(0), 0x5010a019(4), the power-off
//           0x5010912c(0) (D), so the field reads 4 after it. No instruction of the image reads 0x9b90002c (D: the
//           one occurrence of the address is that store). What the field selects is not read (?)
//   +0x010, +0x01c, +0x540..+0x634  the pulse channels, only once the camera front end attaches them (attachWaves:
//           src/dev/mecwave.mjs, A-MECWAVE-1)
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

// the registers by unit: offset -> what writes it (for the stderr line of an access outside them)
export const MEC_REGS = { 0x000: 'reset', 0x004: 'power mask', 0x020: 'fields 0', 0x024: 'fields 1', 0x028: 'fields 2', 0x02c: 'STB_SEQ\'s field (d0 & 7)' };

export class MecUnit {
  // cfg: the board's mec {base, size}; on another board's unit (E144, E148) regs, its registers in MEC_REGS' form
  constructor(machine, cfg) {
    this.m = machine;
    this.cfg = cfg;
    this.waves = null;                // the pulse channels (attachWaves)
    this.units = [
      { name: 'om1.mec-unit', base: cfg.base, size: cfg.size, regs: cfg.regs ?? MEC_REGS, words: new Map(), writes: 0 },
    ];
    for (const u of this.units) {
      for (const o of Object.keys(u.regs)) u.words.set(Number(o), 0);
      addRegion({ base: u.base, size: u.size, kind: K_MMIO, name: u.name,
        dev: { read: (a, w, dbg) => this.read(u, a - u.base, w, dbg), write: (a, v, w, dbg) => this.write(u, a - u.base, v, w, dbg) } });
    }
  }
  attachWaves(waves) { this.waves = waves; }
  get mec() { return this.units[0]; }
  unknown(u, kind, off, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: ${u.name} UNKNOWN ${kind} ${hex8(u.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  // a CPU read of these registers is UNKNOWN (the firmware never reads them back, D); the debugger reads the last write
  read(u, off, size, dbg) {
    if (dbg && size === 4 && u.words.has(off)) return u.words.get(off);
    if (this.waves && u === this.mec && size === 4) { const v = this.waves.read(off, dbg); if (v !== undefined) return v; }
    return this.unknown(u, 'read', off, size, 0, dbg);
  }
  write(u, off, value, size, dbg) {
    if (this.waves && u === this.mec && !dbg && size === 4 && this.waves.write(off, value >>> 0)) { u.writes += 1; return; }
    if (dbg || size !== 4 || !u.words.has(off)) return this.unknown(u, 'write', off, size, value, dbg);
    u.words.set(off, value >>> 0);
    u.writes += 1;
  }
  // the registers' values for a session's status: {unit: {offset: value}}
  status() {
    return Object.fromEntries(this.units.map((u) => [u.name, Object.fromEntries([...u.words].map(([o, v]) => [hex8(o), hex8(v)]))]));
  }
}
