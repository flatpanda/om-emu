// The camera front end's two exposure units AE1 and AE2 (cam_bright.c; S-CAMFE, docs/hle-gaps/4.2.md 4.2.27; E143, D
// unless tagged), on the frames of the sync generator (camsync.mjs). A unit adds up the picture's rows in a grid of
// cells and in up to nine areas and leaves the sums in RAM (AE2's areas also in its registers). At U = 0x9b380000 and
// 0x9b381000:
//   +0x040, +0x048  the interrupt's enables, written with the same word: 0x3c01 | the areas' bits 1..9 (| 0x4000 with any)
//   +0x044  status, written back to clear (IRQ 32 0x5015789d, IRQ 33 0x501579aa): bit 12 the end, bits 1..9 an area's end,
//           bit 14 all areas'; 0 calls an empty entry (0x5015db6a); 10 and 11 are errors (0x5015e00c, 0x5015e064), 13 alone
//           moves the next item up
//   +0x084  1 = on (0x50158479), 0 = off (0x501585ec, by the listener of the frame's event 1)
//   +0x080, +0x088  what is on: the grid (bit 0), ..                +0x08c + 4k  area k is on
//   +0x100, +0x104  the grid's first column + 1 and first row + 1, counts << 16;   +0x108  the cell's width and height
//   +0x180 + 20k    area k's five words, the second first row + 1 | rows << 16
//   +0x120..+0x128  the grid's place in RAM (a line's step in 32 bytes, the address / 16): four sums a cell, then the
//           line's own four (0x5015c1ae..0x5015c231 adds those up)
//   +0x2a0..+0x3cc  19 results of four sums: +0x2b0 + 16k area k's, read at bit 14 (0x5015de0c, 0x5015e35d), the others at
//           the job's end (0x5015c17d, 0x5015c241.., 0x5015c559..)
//   +0xc00..+0xffc  256 words copied out whole (0x5017ef6f): the histogram (I)
// and the frame's settings hold a switch for each unit, SSG1 +0x380 + 4n bit 16, n = 17 and 18 (0x501a137e).
// A-CAMFE-8 (I): a unit that is on, with its switch, at a frame's line 0 runs that frame through although the firmware
// turns it off at line 8, and ends at the line of its last row (one row a line), with every enabled bit but
// the errors and "next".
// S-CAMAE (stand-in): no picture reaches the units, so their sums are those of a black one: the results and the
// histogram read 0 and the grid's RAM is not written (it stays as the firmware left it).
export const AE_UNITS = [
  { name: 'AE1', base: 0x9B380000, irq: 32, latch: 17 },
  { name: 'AE2', base: 0x9B381000, irq: 33, latch: 18 },
];
export const AE_END = 1 << 12, AE_NEVER = 1 << 10 | 1 << 11 | 1 << 13;
// what the set-up and the stop write (X, the first live request; the areas' words D, 0x501593cf..0x50159467)
const WORDS = [[0x18, 0x24], [0x28, 0x2C], [0x40, 0x44], [0x48, 0x4C], [0x80, 0xB0], [0xC0, 0xF4], [0x100, 0x12C], [0x180, 0x234], [0x240, 0x258]];
export const AE_STATUS = 0x44, AE_ENABLE = 0x40, AE_ON = 0x84, AE_GRID = 0x80, AE_AREAS = 0x8C, AE_RESULTS = 0x2A0, AE_RESULTS_END = 0x3D0, AE_HISTOGRAM = 0xC00;

export class AeUnits {
  // host: { latched(n): the frame has switch n on, alarm(key, line): alarm(key) at that line of this frame, drop(key),
  // irq(n, on) }
  constructor(host) {
    this.host = host;
    this.results = 0;                 // the results read
    this.units = AE_UNITS.map((u) => ({ ...u, regs: new Map(), status: 0, running: null, starts: 0, ends: 0 }));
    this.words = new Set(WORDS.flatMap(([lo, hi]) => Array.from({ length: (hi - lo) / 4 }, (_, k) => lo + 4 * k)));
  }
  unit(a) { return this.units.find((u) => a >= u.base && a < u.base + 0x1000); }
  update(u) { this.host.irq(u.irq, (u.status & (u.regs.get(AE_ENABLE) ?? 0)) !== 0); }
  // a CPU read: the status, a result (S-CAMAE), or undefined
  read(a) {
    const u = this.unit(a), o = u && a - u.base;
    if (u && (o >= AE_RESULTS && o < AE_RESULTS_END || o >= AE_HISTOGRAM)) { this.results++; return 0; }
    return o === AE_STATUS ? u.status : undefined;
  }
  // a CPU write: true if it is one of the units' words
  write(a, v) {
    const u = this.unit(a), o = u && a - u.base;
    if (!u || (o !== AE_STATUS && !this.words.has(o))) return false;
    if (o === AE_STATUS) u.status &= ~v; else u.regs.set(o, v);
    if (o === AE_STATUS || o === AE_ENABLE) this.update(u);
    return true;
  }
  // the line after the last row of the grid and the areas that are on
  last(u) {
    const r = (o) => u.regs.get(o) ?? 0;
    let end = 1;
    if (r(AE_GRID) & 1) end = Math.max(end, (r(0x104) & 0xFFFF) - 1 + (r(0x104) >>> 16) * (r(0x108) >>> 8 & 0xFF));
    for (let k = 0; k < 9; k++) if (r(AE_AREAS + 4 * k) & 1) end = Math.max(end, (r(0x184 + 20 * k) & 0xFFFF) - 1 + (r(0x184 + 20 * k) >>> 16));
    return end;
  }
  // line 0: what is on runs
  vd() {
    for (const u of this.units) {
      if (u.running !== null || (u.regs.get(AE_ON) ?? 0) !== 1 || !this.host.latched(u.latch)) continue;
      u.running = (u.regs.get(AE_ENABLE) ?? 0) & ~AE_NEVER;
      u.starts++;
      this.host.alarm(u.name, this.last(u));
    }
  }
  alarm(key) {
    const u = this.units.find((x) => x.name === key);
    u.status |= u.running; u.running = null; u.ends++;
    this.update(u);
  }
}
