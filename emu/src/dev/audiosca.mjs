// The audio hardware of the bodies before the OM-1, as far as it differs from src/dev/audio.mjs (docs/hle-gaps/4.5.md
// 4.5.11): the audio serial port at 0x9bf00000 (IRQ 23) and the SCA at 0x9c600000 (IRQ 24), another unit than the
// OM-1's. Built with the machine's audio option on a board whose audio.kind is 'old' (E134, E137, E139, E144 and E148,
// src/fw/models.mjs). Addresses below are E134's, D; the other four have the same code (X, test/test_audioold.mjs).
//
// The port is E143's, register for register up to +0x70 (the ISR 0x5080885b, the common, TX and RX configurations
// 0x50808a35, 0x50808af2 and 0x50808be6, the re-arms 0x50808dc0 and 0x50808e01), with its four templates of each format
// (0x60b0fec0), so A-AUDIO-1 to -3 hold as there. Two things differ: the slots' address registers hold byte addresses
// (the board's audio.addr_shift 0), and +0x74 bit 0, not +0x84, is cleared before a start and set at the stop
// (0x50808d80, 0x50808db2): storage. A register past +0x74 is UNKNOWN: the driver has none.
//
// The SCA converts and mixes samples from memory to memory. Its registers, by the driver's writes:
//   +0x00   bits 4 and 0 set while it is idle (0x5080ac6b, 0x5080ad60), cleared one after the other before a start
//           (0x5080acb3)
//   +0x04   the status, written back to clear by the handler (0x5080b636); bit 2 a run's end, the only one it acts on
//   +0x08   the interrupt enable, 7; +0x0c = 1 the start, the last write (0x5080acda)
//   +0x18   endian words: input 1 bits 3..0, input 2 7..4, the output 11..8; the audio driver passes 0
//   +0x20, +0x24, +0x28   input 1: byte address, format, length in bytes; +0x2c, +0x30, +0x34 input 2
//   +0x38, +0x3c, +0x40, +0x44   the output: address, format, length, the buffer's size (the length in every caller read)
//   +0x48   0x8000 with an 8-bit output, else 0 (0x5080af6b)
//   +0x4c..+0x9c, +0xa0..+0xf0   a filter for each input: a control word and four stages of five; +0xf4, +0xf8 the
//           open's 0x00111111 (0x5080aa99)
//   +0xfc..+0x188   the gains, 36 words, of which the driver sets four: the output's left side from input 1 (+0xfc) and
//           from input 2 (+0x108), its right side from the two (+0x114, +0x120); the low half is the gain of the
//           source's left sample, or of a mono one's, the high half that of its right, 512 for 1 (0x5080b52f..0x5080b62b,
//           0x5080bd39..0x5080bde1). A mono output takes the left side's words
//   +0x18c, +0x190; +0x194, +0x198   an index and the data at it: the two filters' states, 48 words each, which the
//           prepare writes (0x5080b21e) and the handler reads back before it calls the driver's callback (0x5080b657)
// A format is bit 0 stereo, bit 4 16-bit samples (else 8-bit ones).
//
// A-SCA-2, what is assumed: a run reads its inputs whole at its end and writes the output's length; a sample is the sum
// of the gains times the sources' samples / 512, rounded to the nearest, a half up, and held at full scale (two sounds
// at once are added at full gain each, so the sum can pass it); the filters with the driver's one set of words
// (0x60b0ff80) change nothing, and neither do those of a unit no prepare has set (the recorder's own set-up,
// 0x5080b9bf, writes none); their states keep what is written; a run lasts SCA_NS_BYTE a byte of its longer side (the
// driver waits for the end without a timeout). A run of 8-bit samples is taken only as a copy: the driver moves its
// 24-bit sounds so (0x50806f2e..0x50806f61), and whether the unit takes 8-bit samples as signed is not known. Every
// other register, value or shape of a run is UNKNOWN, as in src/dev/audio.mjs.
import { AudioPort } from './audio.mjs';
import { hex8 } from '../util/hex.mjs';

const PORT_LAST = 0x74;
const CTRL = 0x00, STATUS = 0x04, IE = 0x08, GO = 0x0c, ENDIAN = 0x18, OUT_8BIT = 0x48;
const INPUTS = [{ addr: 0x20, format: 0x24, len: 0x28 }, { addr: 0x2c, format: 0x30, len: 0x34 }];
const OUT = { addr: 0x38, format: 0x3c, len: 0x40, size: 0x44 };
const FILTERS = [0x4c, 0xa0], FILTER_WORDS = 21, OPENED = [0xf4, 0xf8];
const GAINS = [0xfc, 0x188], GAIN = [[0xfc, 0x108], [0x114, 0x120]];       // GAIN[the output's side][the input]
const STATES = [0x18c, 0x194], STATE_WORDS = 48;
const IDLE = 0x11, S_BITS = 0x07, S_END = 0x04, STEREO = 0x01, BITS16 = 0x10, UNITY = 512;
export const SCA_OLD = { CTRL, STATUS, IE, GO, ENDIAN, OUT_8BIT, INPUTS, OUT, FILTERS, GAIN, STATES, S_END };
const SCA_NS_BYTE = 10;
// a filter's words that change nothing, as the driver's table 0x60b0ff80 has them: the control word 0x8000, and each
// stage's third word 0x8000, the rest 0
const passThrough = (i) => (i === 0 || i % 5 === 3 ? 0x8000 : 0);
const KNOWN = new Set([CTRL, STATUS, IE, GO, ENDIAN, OUT_8BIT, ...INPUTS.flatMap(Object.values), ...Object.values(OUT), ...OPENED,
  ...FILTERS.flatMap((b) => Array.from({ length: FILTER_WORDS }, (_, i) => b + 4 * i)),
  ...Array.from({ length: (GAINS[1] - GAINS[0]) / 4 + 1 }, (_, i) => GAINS[0] + 4 * i), ...STATES.flatMap((s) => [s, s + 4])]);

const channels = (format) => (format & STEREO ? 2 : 1);
const frameBytes = (format) => channels(format) * (format & BITS16 ? 2 : 1);

export class AudioPortOld extends AudioPort {
  constructor(...args) {
    super(...args);
    this.states = [new Uint32Array(STATE_WORDS), new Uint32Array(STATE_WORDS)];
  }
  read(off, size, dbg) { return off > PORT_LAST ? this.portUnknown('read', off, size, 0, dbg) : super.read(off, size, dbg); }
  write(off, value, size, dbg) { return off > PORT_LAST ? this.portUnknown('write', off, size, value, dbg) : super.write(off, value, size, dbg); }
  scaUnknown(kind, off, size, value, dbg, why) { return this.unknown('audio-sca', kind, this.cfg.sca + off, size, value, dbg, why); }
  scaPending() { return (this.scaStatus & this.sca[IE >> 2]) !== 0; }
  scaLine() { this.intc.setLine(this.cfg.sca_irq, this.scaPending()); }
  // the filter whose state's data register is at off: [its states, the word its index names], or null
  state(off) {
    const f = STATES.findIndex((s) => s + 4 === off);
    return f < 0 ? null : [this.states[f], this.sca[STATES[f] >> 2]];
  }
  scaRead(off, size, dbg) {
    if (size !== 4 || !KNOWN.has(off)) return this.scaUnknown('read', off, size, 0, dbg);
    if (off === STATUS) return this.scaStatus;
    const s = this.state(off);
    return s ? s[0][s[1]] : this.sca[off >> 2];
  }
  scaWrite(off, value, size, dbg) {
    if (dbg || size !== 4 || !KNOWN.has(off)) return this.scaUnknown('write', off, size, value, dbg);
    value >>>= 0;
    if (off === STATUS) { this.scaStatus = (this.scaStatus & ~value) >>> 0; return this.scaLine(); }
    if ((off === CTRL && value & ~IDLE) || (off === IE && value & ~S_BITS) || (STATES.includes(off) && value >= STATE_WORDS)) return this.scaUnknown('write', off, size, value, dbg);
    const s = this.state(off);
    if (s) { s[0][s[1]] = value; return undefined; }
    if (off === GO && value === 1) this.scaStart(value);
    this.sca[off >> 2] = value;
    if (off === IE) this.scaLine();
    return undefined;
  }
  // why the unit's words are no run the model has (null: they are one), and the run
  scaShape() {
    const r = (o) => this.sca[o >> 2], hex = (v) => `0x${v.toString(16)}`, no = (why) => ({ why });
    if (this.scaRun) return no('a run is in progress');
    if (r(CTRL) & IDLE) return no(`+0x00 = ${hex8(r(CTRL))}, idle`);
    if (r(ENDIAN)) return no(`endian words ${hex8(r(ENDIAN))}`);
    for (const b of FILTERS) {
      const words = Array.from({ length: FILTER_WORDS }, (_, i) => r(b + 4 * i));
      if (words.some((v, i) => v !== passThrough(i)) && words.some((v) => v !== 0)) return no(`the filter at +${hex(b)} is not the driver's pass-through`);
    }
    // the gains: used[k] whether input k plays a part
    const gain = (side, k) => { const v = r(GAIN[side][k]); return [v & 0xffff, v >>> 16]; };
    const all = GAIN.flat();
    for (let o = GAINS[0]; o <= GAINS[1]; o += 4) if (!all.includes(o) && r(o)) return no(`a gain at +${hex(o)}`);
    for (const o of all) if ((r(o) & 0xffff) > UNITY || r(o) >>> 16 > UNITY) return no(`the gain ${hex8(r(o))} at +${hex(o)}`);
    const out = { addr: r(OUT.addr), format: r(OUT.format), len: r(OUT.len) }, outs = channels(out.format);
    const inputs = INPUTS.map((w, k) => ({ addr: r(w.addr), format: r(w.format), len: r(w.len), gains: [0, 1].map((side) => gain(side, k)) }));
    if (outs === 1 && inputs.some((i) => i.gains[1].some(Boolean))) return no('a gain for the right side of a mono output');
    const used = inputs.filter((i) => i.gains.flat().some(Boolean));
    if (!used.length) return no('no gain');
    for (const { format } of [...used, out]) if (format & ~(STEREO | BITS16)) return no(`format ${hex(format)}`);
    if (used.some((i) => channels(i.format) === 1 && i.gains.some(([, right]) => right))) return no('a gain for the right sample of a mono input');
    const frames = out.len / frameBytes(out.format);
    if (frames === 0 || !Number.isInteger(frames) || r(OUT.size) !== out.len) return no(`the output's ${out.len} bytes in ${r(OUT.size)}`);
    if (used.some((i) => i.len !== frames * frameBytes(i.format))) return no(`${used.map((i) => i.len).join(' and ')} bytes for an output of ${out.len}`);
    if (used.some((i) => !this.bus.span(i.addr, i.len)) || !this.bus.span(out.addr, out.len)) return no(`${used.map((i) => hex8(i.addr)).join(', ')} -> ${hex8(out.addr)}, ${out.len} bytes: not in memory`);
    const [a] = used, same = [0, 1].slice(0, outs).every((side) => a.gains[side][side] === UNITY && a.gains[side][1 - side] === 0);
    const copy = used.length === 1 && a.format === out.format && same, eight = [...used, out].some((i) => !(i.format & BITS16));
    if (eight && !copy) return no('8-bit samples in a run that is not a copy');
    if (r(OUT_8BIT) !== (out.format & BITS16 ? 0 : 0x8000)) return no(`+0x48 = ${hex8(r(OUT_8BIT))} with format ${hex(out.format)}`);
    return { why: null, used, out, outs, frames, copy };
  }
  scaStart(value) {
    const run = this.scaShape();
    if (run.why) return this.scaUnknown('write', GO, 4, value, false, ` (an SCA run the model has not: ${run.why})`);
    this.scaRun = { ...run, end: this.clock.t + SCA_NS_BYTE * Math.max(run.out.len, ...run.used.map((i) => i.len)) };
    return undefined;
  }
  scaEnd() {
    const { used, out, outs, frames, copy } = this.scaRun, ins = used.map((i) => { const b = new Uint8Array(i.len); this.bus.read(i.addr, b); return b; });
    let bytes = ins[0];
    if (!copy) {
      const pcm = ins.map((b) => new Int16Array(b.buffer)), to = new Int16Array(frames * outs);
      for (let f = 0; f < frames; f++) {
        for (let side = 0; side < outs; side++) {
          let sum = 0;
          used.forEach((i, k) => { const n = channels(i.format), [left, right] = i.gains[side]; sum += left * pcm[k][n * f] + (n === 2 ? right * pcm[k][n * f + 1] : 0); });
          to[outs * f + side] = Math.max(-32768, Math.min(32767, Math.floor(sum / UNITY + 0.5)));
        }
      }
      bytes = new Uint8Array(to.buffer);
    }
    this.scaRun = null;
    this.bus.write(out.addr, bytes);
    this.scaStats.runs += 1; this.scaStats.bytes += out.len;
    if (used.length === 2) this.scaStats.mixes = (this.scaStats.mixes ?? 0) + 1;
    this.scaStatus = (this.scaStatus | S_END) >>> 0;
    this.scaLine();
  }
}
