// The dial encoder block at 0x9ba80000 (board encoder; docs/hle-gaps/4.7.md 4.7.34, 4.7.41): its four channels'
// counters and their interrupt, as the encoder driver programs and reads them. D on E143 unless tagged (disassembly
// notation; E146's and E147's drivers are the same instructions at their addresses, 4.7.41; ten bodies of the E144
// family have the same driver on a block at 0x9bd00000 with IRQ 165, src/fw/facts.mjs encoderInit, docs/model-survey.md
// finding 182; E125 there, and E118, E120 and E122 with IRQ 116, have it with a disable and another configuration,
// finding 194):
//   - the driver's init 0x50059ec1 clears the in-use byte 0xa32c64ec and the four callback words 0x62965114 and
//     attaches IRQ 318 at level 5 to the handler 0x5005a021 (0x50053f76(318, 5, 0x6007b041));
//   - the attach 0x50059eee(channel, callback) stores the callback; for the first channel at all it opens clock gate 4
//     (0x50061c3a(0, 4, 1) -> 0x50061b49(4, 1)); for the first channel of a bank it writes +0x00 0 and +0x04 0 of the
//     bank (channels 0 and 1 at +0x00, 2 and 3 at +0x80); it sets the channel's bit of the in-use byte;
//   - the configuration 0x50059f57(channel, record) writes the record's three words to the bank's +0x20 + 4 k,
//     +0x28 + 4 k and +0x14 (k the channel in its bank);
//   - the enable 0x50059fc5(channel) writes 1 << k to the bank's +0x08, ORs it into +0x0c (a read of +0x0c, then the
//     write), writes 1 to +0x18 + 4 k and 1 to +0x10;
//   - the position read 0x50059fa4(channel) reads the bank's +0x38 + 4 k;
//   - the disable of the four (addresses at the rule, encoderInit28), which UI_IN's stop of the dials calls, writes
//     1 << k to the bank's +0x08, takes it out of +0x0c, writes 0 to +0x18 + 4 k, reads +0x18 and +0x1c back and, when
//     bit 0 of both is clear, writes 0 to +0x10;
//   - the handler 0x5005a021 reads bank 0's +0x08 and, when it is not 0, writes the value back and calls channel 0's
//     callback for bit 0 and channel 1's for bit 1 (d0 the channel); then bank 1's +0x08 the same for channels 2, 3.
// The model (A-ENC-1, I: from the driver's accesses; the block's documentation is not known): +0x08 holds the bank's
// pending bits, a write clears the bits written 1 (the handler writes back what it read, the enable clears its bit
// before it enables it); +0x0c holds the enable bits and reads back; IRQ 318 is high while some bank's pending bits
// and enable bits share a bit. +0x38 + 4 k is the channel's counter, 10 bits (the reader 0x5014bd60 takes its
// difference modulo 1024 through 0x5014bc15, D), from 0 at the start (I: only differences reach the firmware). A
// detent (turn) moves the counter by one count per detent (I: the factory dial test's rows "CW  12" / "CCW 12" want
// a count of 12, 0x6196c028) and sets the channel's pending bit. The other words store what is written: +0x00,
// +0x04 0 alone, +0x10 and +0x18 + 4 k 0 or 1 (the latter reads back, as the disable wants it), +0x14, +0x20 + 4 k,
// +0x28 + 4 k any word (a read is UNKNOWN: no code the lab has met reads them). What the four bodies' configuration
// composes them from (at the rule, D) is a record {u32 fields, u32 time, u32 time}: +0x14 the first time, 10,000 (1,500
// from the init until the positions), and +0x20's low 10 bits the second, 300, on every row of the four, both turned
// from microseconds into ticks (E125: x 16384 / 1,000,000; the others by a clock query); the fields' low two nibbles
// less one at +0x20's bits 12 and 16. So +0x14 is a period and +0x20 has a filter's time (I); the model has neither. A
// turn of a channel the firmware has not enabled (its +0x18 + 4 k, the bank's +0x10 and its enable bit) is refused. Any
// other offset, width or value, a write of a counter and a debugger access are UNKNOWN. Built by the machine on a board
// that gives encoder (src/machine.mjs), passive until the firmware writes it or the lab turns a channel
// (src/lab/play.mjs H-ENCINIT, dial_input).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const SIZE = 0x100, BANK = 0x80, CHANNELS = 4, COUNTER_MASK = 0x3FF;
const CLEAR0 = 0x00, CLEAR1 = 0x04, PENDING = 0x08, ENABLE = 0x0C, RUN = 0x10, CONFIG2 = 0x14, START = 0x18, CONFIG0 = 0x20, CONFIG1 = 0x28, COUNTER = 0x38;

export class Encoder {
  // cfg: the board's encoder {base, irq}
  constructor(machine, intc, cfg) {
    this.m = machine; this.intc = intc; this.cfg = { base: cfg.base, irq: cfg.irq };
    this.pending = new Uint32Array(2); this.enable = new Uint32Array(2); this.run = new Uint32Array(2);
    this.clear = new Int32Array(4).fill(-1);       // bank b's +0x00 / +0x04 at 2 b / 2 b + 1; -1 not written
    this.config2 = new Int32Array(2).fill(-1);
    this.start = new Uint32Array(CHANNELS);
    this.config = new Int32Array(2 * CHANNELS).fill(-1);   // channel c's +0x20 / +0x28 words at 2 c / 2 c + 1
    this.counter = new Uint32Array(CHANNELS);
    this.turns = new Uint32Array(CHANNELS);        // detents per channel (tests, probes)
    this.errors = [];
    addRegion({ base: cfg.base, size: SIZE, kind: K_MMIO, name: 'om1.encoder',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    intc.drive(cfg.irq);
  }
  unknown(kind, off, size, value, dbg) {
    if (!dbg) {
      this.errors.push({ kind, addr: this.cfg.base + off, size, value, pc: ctx.pc() });
      this.m.stderr(`om-emu: om1.encoder UNKNOWN ${kind} ${hex8(this.cfg.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    }
    throw BUS;
  }
  updateLine() { this.intc.setLine(this.cfg.irq, ((this.pending[0] & this.enable[0]) | (this.pending[1] & this.enable[1])) !== 0); }
  // whether the firmware has enabled channel c's counter and interrupt
  enabled(c) {
    const b = c >> 1, k = c & 1;
    return this.start[c] === 1 && this.run[b] === 1 && ((this.enable[b] >> k) & 1) === 1;
  }
  // A-ENC-1: n detents of channel c, each one count, the counter rising (n > 0) or falling (n < 0); the channel's
  // pending bit set. Throws for a channel the firmware has not enabled
  turn(c, n) {
    if (!Number.isInteger(c) || c < 0 || c >= CHANNELS) throw new RangeError(`om1.encoder: channel ${c}`);
    if (!Number.isInteger(n) || n === 0) throw new RangeError(`om1.encoder: ${n} detents`);
    if (!this.enabled(c)) {
      throw new Error(`om1.encoder: channel ${c} is not enabled (+0x${(START + 4 * (c & 1) + BANK * (c >> 1)).toString(16)} ${this.start[c]}, ` +
        `+0x${(RUN + BANK * (c >> 1)).toString(16)} ${this.run[c >> 1]}, enable 0x${this.enable[c >> 1].toString(16)}): the detent would not reach the firmware`);
    }
    this.counter[c] = (this.counter[c] + n) & COUNTER_MASK;
    this.turns[c] += Math.abs(n);
    this.pending[c >> 1] |= 1 << (c & 1);
    this.updateLine();
  }
  read(off, size, dbg) {
    if (dbg || size !== 4 || (off & 3)) return this.unknown('read', off, size, 0, dbg);
    const b = off >= BANK ? 1 : 0, o = off - BANK * b;
    switch (o) {
      case PENDING: return this.pending[b];
      case ENABLE: return this.enable[b];
      case START: case START + 4: return this.start[2 * b + ((o - START) >> 2)];
      case COUNTER: case COUNTER + 4: return this.counter[2 * b + ((o - COUNTER) >> 2)];
      default: return this.unknown('read', off, size, 0, dbg);
    }
  }
  write(off, value, size, dbg) {
    if (dbg || size !== 4 || (off & 3)) return this.unknown('write', off, size, value, dbg);
    value >>>= 0;
    const b = off >= BANK ? 1 : 0, o = off - BANK * b;
    switch (o) {
      case CLEAR0: case CLEAR1:
        if (value !== 0) return this.unknown('write', off, size, value, dbg);
        this.clear[2 * b + (o >> 2)] = value;
        return;
      case PENDING:
        if (value & ~3) return this.unknown('write', off, size, value, dbg);
        this.pending[b] &= ~value;
        this.updateLine();
        return;
      case ENABLE:
        if (value & ~3) return this.unknown('write', off, size, value, dbg);
        this.enable[b] = value;
        this.updateLine();
        return;
      case RUN:
        if (value > 1) return this.unknown('write', off, size, value, dbg);
        this.run[b] = value;
        return;
      case CONFIG2: this.config2[b] = value | 0; return;
      case START: case START + 4:
        if (value > 1) return this.unknown('write', off, size, value, dbg);
        this.start[2 * b + ((o - START) >> 2)] = value;
        return;
      case CONFIG0: case CONFIG0 + 4: this.config[2 * (2 * b + ((o - CONFIG0) >> 2))] = value | 0; return;
      case CONFIG1: case CONFIG1 + 4: this.config[2 * (2 * b + ((o - CONFIG1) >> 2)) + 1] = value | 0; return;
      default: return this.unknown('write', off, size, value, dbg);
    }
  }
  // the debugger's view (tests, probes)
  info() {
    return { pending: [...this.pending], enable: [...this.enable], run: [...this.run], clear: [...this.clear], config2: [...this.config2],
      start: [...this.start], config: Array.from({ length: CHANNELS }, (_, c) => [this.config[2 * c] >>> 0, this.config[2 * c + 1] >>> 0]),
      counter: [...this.counter], turns: [...this.turns], errors: this.errors.length };
  }
}
