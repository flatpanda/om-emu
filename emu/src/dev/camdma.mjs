// The camera front end's register DMA, in the clock block at 0x9b500000 (cam_cpm.c; S-CAMFE, docs/hle-gaps/4.2.md
// 4.2.27; E143, D unless tagged). A frame's settings are built in RAM and copied into the units' registers by this unit:
//   +0x1400 + 12 slot   a descriptor: the source / 2, header 1 = 0x70000000 | unit << 16 | words, header 2 = unit << 16 |
//                       the first word's offset in the unit (0x5016357b; halved at 0x5016482a). 576 slots
//   +0x044 + 4 (slot / 32)  the slot's valid bit; 18 words, cleared at a run's end (0x50165839)
//   a channel c of 0..5, at + 0x40 c:
//   +0x490  count << 12 | first slot            +0x48c  the trigger line, bits 14:0; 0: started by software
//   +0x480  1 = go, or armed for its line (0x10 may come before it)       +0x484  1 = start now, written with line 0 only
//   +0x488, +0x08c  1 at each go: storage
//   +0x008, +0x004  the interrupt enables' set and clear words: 0x80 | 1 << c at a go
//   +0x028, +0x02c  status, written back to clear (IRQ 40's handler 0x50163408): +0x028 bit c, channel c has ended
// The unit's number in the headers is a numbering of its own (UNITS: destination = base + 4 x offset in all 470 rows of
// each of the firmware's row tables); header 1 holds its low 12 bits.
// A-CAMFE-5 (I): a run copies the `count` valid slots from `first` up at its go or at its line, in no time, and ends
// DMA_NS later; a slot in the range that is not valid is refused (what the hardware does with one is not known).
// Refused by name: the cancel path (bit 6 of +0x008, +0x100), several exposures in one frame (+0x104 not 0), a go without
// a slot, a unit without a number here, a source outside memory.
export const CHANNELS = 6, SLOTS = 576, DMA_NS = 10e3;
export const UNITS = new Map([[0x1, 0x9B000000], [0x2, 0x9B180000], [0x4, 0x9B200000], [0x8, 0x9B400000], [0x40, 0x9B480000],
  [0x100, 0x9B100000], [0x200, 0x9B280000], [0x400, 0x9B580000], [0x800, 0x9B600000], [0x1000, 0x9B680000]]);
export const DESC = 0x1400, DESC_END = DESC + 12 * SLOTS, VALID = 0x44, VALID_END = VALID + 4 * (SLOTS / 32);
export const CHANNEL = 0x480, STATUS = 0x28, STATUS2 = 0x2C, SET = 0x8, CLEAR = 0x4;
const GO = 0x0, START = 0x4, LINE = 0xC, RANGE = 0x10;

export class RegDma {
  // host: { reg(off): the clock block's word or 0, word(a): a word of memory (null: none), store(a, v): a unit's register
  // write, wait(c, line), unwait(c), end(c): channel c ends DMA_NS from now, refuse(why): throws }
  constructor(host) {
    this.host = host;
    this.status = 0; this.enable = 0;
    this.busy = 0;                    // the channels that copied and have not ended
    this.runs = [];                   // the newest 64 runs: { channel, first, count, line, words, units }
    this.total = 0;
  }
  get irq() { return (this.status & this.enable) !== 0; }
  // a CPU write of the channel word at `off` (already stored)
  channel(off, v) {
    const c = (off - CHANNEL) >> 6, r = (off - CHANNEL) & 0x3F, line = this.host.reg(CHANNEL + 0x40 * c + LINE) & 0x7FFF;
    if (r === GO && v === 1 && line !== 0) this.host.wait(c, line);
    else if (r === GO && v === 0) this.host.unwait(c);
    else if (r === GO && v !== 1 && v !== 0x10) this.host.refuse(`channel ${c}'s go word 0x${v.toString(16)}`);
    else if (r === START && v !== 0) {
      if (v !== 1 || line !== 0 || this.host.reg(off - START) !== 1) this.host.refuse(`channel ${c} started by software with the line ${line} and the go word ${this.host.reg(off - START)}`);
      this.run(c);
    }
  }
  run(c) {
    const reg = (o) => this.host.reg(o), range = reg(CHANNEL + 0x40 * c + RANGE), first = range & 0xFFF, count = range >>> 12;
    if (count === 0 || first + count > SLOTS) this.host.refuse(`channel ${c}'s run of ${count} slots from ${first}`);
    if (this.busy >>> c & 1) this.host.refuse(`channel ${c} started again before its end`);
    let words = 0;
    const units = [];
    for (let s = first; s < first + count; s++) {
      if ((reg(VALID + 4 * (s >> 5)) >>> (s & 31) & 1) === 0) this.host.refuse(`slot ${s} of channel ${c}'s ${count} from ${first} is not valid`);
      const d = DESC + 12 * s, h1 = reg(d + 4), h2 = reg(d + 8), unit = h2 >>> 16, n = h1 & 0xFFFF, base = UNITS.get(unit);
      if (base === undefined || h1 >>> 28 !== 7 || (h1 >>> 16 & 0xFFF) !== (unit & 0xFFF) || n === 0) this.host.refuse(`slot ${s}'s headers 0x${h1.toString(16)} 0x${h2.toString(16)}`);
      const src = reg(d) * 2, dst = base + 4 * (h2 & 0xFFFF);
      for (let k = 0; k < n; k++) {
        const w = src + 4 * k < 2 ** 32 ? this.host.word(src + 4 * k) : null;
        if (w === null) this.host.refuse(`slot ${s}'s source 0x${(src + 4 * k).toString(16)} is not memory`);
        this.host.store(dst + 4 * k, w);
      }
      words += n; units.push(unit);
    }
    this.busy |= 1 << c;
    this.total++;
    this.runs.push({ channel: c, first, count, line: reg(CHANNEL + 0x40 * c + LINE) & 0x7FFF, words, units });
    if (this.runs.length > 64) this.runs.shift();
    this.host.end(c);
  }
  ended(c) { this.busy &= ~(1 << c); this.status |= 1 << c; }
}
