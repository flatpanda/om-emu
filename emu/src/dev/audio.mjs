// OM-1 audio serial port (board audio.port, IRQ audio.irq) and the SCA register page (board audio.sca, IRQ
// audio.sca_irq); docs/hle-gaps/4.5.md 4.5, where the firmware addresses cited here are listed. Built only when the
// machine's audio option is on (src/machine.mjs): without it these addresses stay the lab stub's, as before.
//
// The port is the audio driver's serial (I2S-like) port: double-buffered DMA from memory to the sound IC, TX (play)
// and RX (record). The model has both (D: every operand of the driver's TX and RX paths, 0x50aa8ce9..0x50aa9715; the
// bit meanings are I from how the code uses them; RX since 2026-12-03, docs/hle-gaps/4.1.md 4.1.26):
//   +0x00   control: bits 0..2 from the common configuration (0x50aa92bc), bit 3 cleared at TX open (0x50aa9612) and
//           set at the port's stop (0x50aa9631), bit 4 the port's enable (0x50aa9578 sets, 0x50aa9631 clears), bit 5 TX
//           run (the TX start 0x50aa95be sets it; the ISR clears it once TX is disabled), bit 6 RX run (0x50aa95d7)
//   +0x0c   RX control: bit 2 RX enable (0x50aa95b0 sets, 0x50aa9601 clears; A-AUDIO-3), bits 3..6 format bits of the
//           RX configuration (the RX open 0x50aa9472, from the record's bytes 4..7 as the TX open's +0x30)
//   +0x10 / +0x14  RX slot A / B address >> 4; +0x18 / +0x1c RX slot A / B length in bytes (the RX open, the RX re-arm
//           0x50aa9699: 768)
//   +0x20   RX status and arm: a write of bit 8 / 9 arms RX slot A / B (0x300 at the RX open, 0x100 or 0x200 at the
//           re-arm, which reloads the slot the ISR recorded as done); the status reads in bits 0..3: 0 / 1 RX slot A / B
//           done (the ISR 0x50aa90e2 records which in the RX object's byte +4 and calls the RX period callback
//           0x50aa8fa2, which re-arms it; then, with +0x0c bit 2 clear, clears +0x00 bit 6 and calls the RX stop
//           0x50aa9013), 2 / 3 error log lines (0x06109007 / 0x06109008); the ISR writes the status it read back with
//           0x300 masked out, as it does +0x44's (the status bits write 1 to clear, I). Its bit 24 is common to TX and
//           RX: the port enable 0x50aa9578 writes +0x20 = 0x01000000 when +0x00 bit 0 and +0x20 bit 24 read clear (what
//           it does is ?), kept as storage of the last write's bit 24, read back and written back by the ISR
//   +0x30   TX control: bit 2 TX enable (0x50aa95a2 sets, 0x50aa95f0 clears; A-AUDIO-3), bits 3..6 format bits of the
//           TX configuration (0x50aa9379)
//   +0x34 / +0x38  slot A / B address >> 4; +0x3c / +0x40 slot A / B length in bytes (the open 0x50aa9379, the re-arm
//           0x50aa9652: 768, one period of the 48 kHz ring)
//   +0x44   TX status and arm: a write of bit 10 / 11 arms slot A / B (0xc00 at the open, 0x400 or 0x800 at the
//           re-arm); the status reads in bits 0..5: 0 / 1 slot A / B done (the ISR 0x50aa90e2 records which in the byte
//           (0x62af2638): the slot its re-arm reloads, 0x50aa9652), 2 / 3 error log lines (0x06109009 / 0x0610900a),
//           4 the TX-ready callback 0x50aa8eda (the play start waits for its flag 0xed after the TX open, 0x50aac5a2),
//           5 a slot finished: the re-arm callback 0x50aa8ef3, then the stop when +0x30 bit 2 is clear. The ISR writes
//           the status it read back with 0xc00 masked out (0x50aa910b): the status bits are write 1 to clear (I)
//   +0x2c / +0x50  the RX / TX interrupt enables (the IRQ attach 0x50aa9515 writes 0xf and 0x38): IRQ audio.irq is
//           high while (TX status & +0x50) | (RX status & +0x2c) is not 0 (I: 0x38 are the TX bits 3, 4 and 5 the ISR
//           acts on as events; bits 0 and 1 come with bit 5; RX has no ready or period bit, its 0xf are the two done
//           bits the ISR acts on and the two error bits it logs)
//   the rest (+0x04, +0x08, +0x54, +0x58, +0x6c, +0x70, +0x84, +0x100..+0x11c, the common, TX and clock configuration
//           words of 0x50aa92bc, 0x50aa9379 and 0x50aa9069): storage, reset 0 (I: their roles are not read)
// A width other than 4, an unaligned access and a debugger write are UNKNOWN (a bus error, printed for a CPU access).
//
// TX (A-AUDIO-1, I): a start (+0x00 bit 5 rising) with TX enabled plays slot A, then slot B, and so on, each armed slot
// in turn: the port fetches the slot's bytes from memory as it starts it and plays them for len / (rate x frame bytes)
// seconds of lab time (768 bytes at 48 kHz, 16-bit stereo: 4 ms); at the slot's end its done bit and bit 5 are set (one
// interrupt per slot), and the other slot, if armed, starts at once. A slot ending with the other not armed is an
// underrun: the port stops playing (counted; no status bit is set, which bit the hardware sets is ?). A slot armed
// with length 0 is empty: when its turn comes TX ends there, the port clearing +0x30 bit 2 (TX enable) itself, so the
// interrupt of the slot before it finds TX disabled and the ISR stops (counted apart; I). The driver's direct play
// (0x62af27d6 = 1) arms slot B with address 0 and length 0 beside the whole sound in slot A (0x50aad250, the TX open's
// 0xc00, D); the driver's one TX disable, the period callback's stop, is not reached on that path (the play slot's
// byte +133 stays -1, docs/hle-gaps/4.5.md 4.5, D), and command_play_end then waits for the TX done callback 0x50aad44b,
// which only the ISR's stop calls (0x50aac83a..0x50aac850, 0x50aa923c..0x50aa9265, D): so the port ends that TX
// itself (I, from that wait; X: with it the AF beep's release completes; that the real port raises an interrupt for the
// empty slot instead is not excluded, ?). Clearing TX run lets the slot playing play to its end, with no interrupt
// there, and starts no other (I: the firmware's end clears it at the interrupt that starts the sound's last period, X,
// so a stop at once would cut that period; and the ISR's done bits would write through its cleared TX object,
// 0x50aa9206). A start while that slot still plays cuts it there: the frames it played go to the lab and the new
// start's slot A plays at once (counted as cut; ?: what the hardware does then is not read, the model only keeps the
// two sounds from overlapping). TX enable rising sets bit 4 (I: the start's wait for it comes between the TX open and
// the TX start). The format is the TX configuration's. The driver copies one of four templates by its format record
// (0x50aab154: 0x60dbf2b4, 0x60dbf2d4, 0x60dbf2f4, 0x60dbf314; the 24-bit ones set +0x04 bit 23 and +0x30 bit 4, D; the
// record's +0 = 2 picks 0x60dbf2d4 or 0x60dbf314, 0x50aab1ba / 0x50aab18d, D, and the direct play, 0x62af27d6 = 1,
// writes that, X). Modelled: the copy task's template for a 48 kHz 16-bit stereo WAV (0x60dbf2b4: +0x04 bits 20..24 =
// 0x01, +0x30 bits 3..6 = 0x8; X, test/test_audiohw.mjs) and the direct play's (0x60dbf2d4, the AF sound's, keyed
// PRM_AUD_AFOK_VOL: +0x04 bits 20..24 = 0x01, +0x30 bits 3..6 = 0, X; the two templates differ in their words 1 and 7,
// D, what that changes in the port is ?), its samples taken as the same 16-bit stereo (I: +0x04's bits are the same),
// at 48 kHz, the rate the play path pairs with 16 bits (0x50aac51b..48: a 48000 Hz 16-bit stereo WAV, else 96000 Hz
// 24-bit; the port's clock words come from the system clock record, 0x50031c73 + 0x10b0, not from the format, D), with
// 16-bit little-endian samples, left then right (I); and the 24-bit pair (0x60dbf2f4 the copy task's, 0x60dbf314 the
// direct play's: +0x04 bits 20 and 23, +0x30 bit 4 beside the 16-bit one's bits, D) at 96 kHz, the only rate the play
// path takes with 24 bits (0x50aac532..48, D), its samples packed in 3 bytes: the play ring's period is then 2304 bytes
// (0x50aab293, for 24 bits and 96000 Hz, 0x50aaca8d..0x50aacaa3, D), 4 ms of 96000 x 6 bytes a second as the 16-bit
// one's 768 are of 48000 x 4 (docs/hle-gaps/4.5.md 4.5.5). Another configuration at a start is UNKNOWN, and so is a slot
// whose length is not whole frames: at the start for each slot armed by then, at the arm while the port plays (the
// format an arm before the start is for is not known yet). So no slot is refused at its turn, where no CPU access is
// there to take the bus error. A slot's bytes go to the lab as a block {t_ns (its start), rate, channels, width (bytes
// a sample), bytes} that take() hands over (the lab's sink: src/lab/audiohw.mjs); at most BLOCKS_KEPT wait (the oldest
// go first, counted).
//
// The end of a sound (A-AUDIO-3, I): a write that clears TX enable while a slot plays takes effect at that slot's end,
// in the register too: +0x30 bit 2 reads 1 until then, the slot's interrupt finds it clear, and the other slot, armed
// or not, does not start. From the driver (D): its period callback disables TX at the interrupt of the period before
// the sound's last (0x50aad31e..0x50aad35d -> 0x50aa95f0) and gives the sound's post_end and end flag only at the last
// one's (0x50aad3b2..0x50aad408), while the ISR, right after the callback, drops its TX object where +0x30 bit 2 reads
// 0 (0x50aa923c..0x50aa9265), and with no object a later interrupt runs no callback (0x50aa8efa). Were the bit read
// back as written, no sound through the copy task could end, and command_play_stop's wait for the end flag (0x50aac7c7,
// no timeout) would hang on every camera. RX enable (+0x0c bit 2) the same (I: one port, the ISR's test of the same
// form, 0x50aa9134..0x50aa9166; the recorder disables RX in the interrupt that gives its own end,
// 0x50aaea45..0x50aaea67, and waits for the port's stop apart from it, 0x50aadf78 and 0x50aae03c, D: either reading
// lets it end). Setting an enable again before the slot's end is UNKNOWN. Until 2026-12-25 the bits read back as
// written, and a copy-task sound got no post_end (docs/hle-gaps/4.5.md 4.5.8)
//
// RX (A-AUDIO-2; the timing I as TX's, the input the lab's): a start (+0x00 bit 6 rising) with the port and RX enabled
// records into RX slot A, then slot B, and so on, each armed slot in turn, for len / (rate x frame bytes) seconds of
// lab time; at the slot's end its bytes are written to memory, its done bit (0 / 1) is set (one interrupt per slot)
// and the other slot, if armed, starts at once. The lab has no microphone: the bytes are digital silence, zeros
// (A-AUDIO-2; signed samples, I as TX's), or what the source the lab gives the port (.sound, S-SOUNDIN,
// src/lab/soundin.mjs; off by default) fills the slot with, in the format's samples from the slot's lab start time
// on. A slot ending with the other not armed is an overrun: the port stops recording (counted; no status bit is set:
// which the hardware sets is ?, the ISR only logs bits 2 and 3). Clearing RX
// run (the ISR's stop, at a done interrupt with RX enable cleared) ends the slot being recorded at once, nothing written
// and no interrupt (I: the driver's stop callback follows at once and the slots are not read after it). The format is
// the RX configuration's: the driver copies one of two templates by its format record (0x50aab1eb: the RX words from
// 0x60dbf334, or 0x60dbf34c where the record's +8 is 24; their bytes 0..7 are those of the TX templates 0x60dbf2b4 and
// 0x60dbf314, D); modelled: 0x60dbf334's, +0x04 bits 25..29 = 0x01, +0x0c bits 3..6 = 0x8 (X: AUD_MAIN's RX open on
// the mode dial's Movie), taken as the TX template's same bytes are: 48 kHz 16-bit stereo (I); and 0x60dbf34c's, bits
// 25..29 = 0x09, +0x0c bits 3..6 = 0xa (X: the same open with MODE_AUDIO_QUALITY at 1), 96 kHz 24-bit stereo packed in 3
// bytes: the recorder keeps rate 96000 and 24 bits beside it, takes a ring of 2304-byte periods for that pair alone
// (0x50aae5f7..0x50aae613 -> 0x50aab2ed) and counts bytes at rate x (bits >> 3) x channels a second (0x50aae620..2f, its
// milliseconds 0x50aae954..82), D: 2304 bytes are 4 ms (docs/hle-gaps/4.5.md 4.5.5). The port's words do not carry the
// rate: 24 bits at another rate would read the same here (no such setting is known, ?). Another RX configuration at a
// start, an RX slot armed empty, outside memory or (as TX's) with a length that is not whole frames, or a start without
// the port and RX enabled is UNKNOWN.
//
// The bodies before the OM-1 have this port at another base, with byte addresses in its slot registers, and another
// unit for the SCA: src/dev/audiosca.mjs.
//
// The SCA (0x9bb00000) is the driver's memory-to-memory sample converter and mixer (aud_seq_sca_open / exec strings;
// its IRQ 45 handler 0x50aab51d). Its page is storage for the init's writes (+0x08 = 0x3e0, +0x3b0 = 1, +0x3b4 = 1,
// 0x50aaee3c). The driver copies one of seven presets of 648 bytes (0x50aab24c, from 0x60dbf368) through 0x50aab688,
// sets slot 0's buffers (0x50aabd6a) and starts it (0x50aabcfe); E146 and E147 hold the same seven (D). They differ in
// five places (D), and a run is taken from those registers (docs/hle-gaps/4.5.md 4.5.10):
//   +0x40, +0x5c   the formats of input 1 and input 2, +0x78 the output's: bit 0 stereo, bits 7:4 = 1 for 16 and 2 for
//                  24 bits, 0x100 off (I: the lengths of every user agree)
//   +0x170..+0x18c the matrix, 8 words: word n is output channel n >> 2 from source n & 3 (input 1's left and right,
//                  input 2's), the gain in both halves, 0x200 = 1.0 (I: the copies, the mono to stereo, the down-mix
//                  and the mixes all agree with their users)
//   +0x2cc         0 with one input and 0x4000 with two; +0x244 is 0x4000 in all seven (I: input 1's word of the two)
// The users (D): 1 and 2, the copies of 16 and 24 bits, where the source and the destination are both 128-byte aligned
// (the converter's table 0x6035e59c, 0x50aa8278..0x50aa82c2; the other table's row is a memcpy, 0x50aa7439, or a byte
// loop, 0x50aa744f, for the same job); 3 mono to stereo (0x50aa75cb: the input's length is half the output's); 4 stereo
// to mono (0x50aa9dfc); 5 and 7 two sounds at once (0x50aaafdc: 5 for the output devices 8 and 12, else 7, which takes
// interleaved stereo as mono of twice the length), each sound at half; 6 none found. Slot 0's buffers (D): addresses
// / 16 in +0x44, +0x60, +0x7c, bytes in +0x4c, +0x68, +0x84 and again +0x94; +0xa0 bit 0, then +0x0c = 1, taken as the
// start (I: the last write). The end sets status bit 5, whose callback of the interrupt's ten is the driver's done
// handler (0x50aab33c -> 0x50aab45c, D), and the interrupt, enabled by +0x08.
// A-SCA-1, what is assumed: a sum is rounded to the nearest (a half up) and held at the sample's limits (with the
// presets' gains none can pass them), and the time, SCA_NS_BYTE a byte of the longest buffer; the driver waits for the
// end without a timeout. Anything the seven presets do not have is UNKNOWN: another format, two inputs of
// different ones, a change of the bits, a gain whose halves differ or which names a channel that is not there, lengths
// that are not the same count of frames, slot 1 (+0xa0 bit 4).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const PORT_SIZE = 0x1000, SCA_SIZE = 0x1000;
export const CTRL = 0x00, RX_CTRL = 0x0c, RX_STATUS = 0x20, RX_IE = 0x2c, TX_CTRL = 0x30, TX_ADDR = [0x34, 0x38], TX_LEN = [0x3c, 0x40];
export const RX_ADDR = [0x10, 0x14], RX_LEN = [0x18, 0x1c], RX_ARM = [0x100, 0x200], R_DONE = [0x01, 0x02];
export const TX_STATUS = 0x44, TX_IE = 0x50, TX_FMT_A = 0x04;
const C_ENABLE = 0x10, C_TX_RUN = 0x20, C_RX_RUN = 0x40, TX_ENABLE = 0x04, RX_ENABLE = 0x04;
export const S_DONE = [0x01, 0x02], S_READY = 0x10, S_SLOT = 0x20, ARM = [0x400, 0x800];
const S_BITS = 0x3f;
const R_BITS = 0x0f;            // +0x20: the RX status bits (two done, two error)
const RX_B24 = 0x01000000;      // +0x20: the bit the port enable writes without +0x00 bit 0
export const RX_FMT_A = 0x04;   // +0x04 bits 25..29: the RX configuration's bytes 0..3 (0x50aa9472)
// the TX formats modelled: the configuration's bits (+0x04 bits 20..24, +0x30 bits 3..6) as the driver's template
// writes them
const TX_FORMATS = [{ name: 's16 stereo 48 kHz', fmt04: 0x01, fmt30: 0x8, rate: 48000, channels: 2, bytes: 2 },
  { name: 's16 stereo 48 kHz (direct)', fmt04: 0x01, fmt30: 0x0, rate: 48000, channels: 2, bytes: 2 },
  { name: 's24 stereo 96 kHz', fmt04: 0x09, fmt30: 0xa, rate: 96000, channels: 2, bytes: 3 },
  { name: 's24 stereo 96 kHz (direct)', fmt04: 0x09, fmt30: 0x2, rate: 96000, channels: 2, bytes: 3 }];
// the RX formats modelled: the configuration's bits (+0x04 bits 25..29, +0x0c bits 3..6) as the driver's RX template
// writes them
const RX_FORMATS = [{ name: 's16 stereo 48 kHz', fmt04: 0x01, fmt0c: 0x8, rate: 48000, channels: 2, bytes: 2 },
  { name: 's24 stereo 96 kHz', fmt04: 0x09, fmt0c: 0xa, rate: 96000, channels: 2, bytes: 3 }];
const BLOCKS_KEPT = 4096;
export const SCA_START = 0xa0, SCA_STATUS = 0x04, SCA_IE = 0x08, SCA_GO = 0x0c, SCA_DONE = 0x20;
export const SCA_SRC = 0x44, SCA_SRC2 = 0x60, SCA_DST = 0x7c, SCA_LEN = 0x4c, SCA_LEN2 = 0x68, SCA_OUT_LENS = [0x84, 0x94];
export const SCA_FMT = [0x40, 0x5c, 0x78], SCA_OFF = 0x100, SCA_MATRIX = 0x170, SCA_TWO = 0x2cc, SCA_FIXED = [[0x14, 0], [0x244, 0x4000]];
const SCA_FORMATS = new Map([[0x110, { channels: 1, width: 2 }], [0x111, { channels: 2, width: 2 }], [0x121, { channels: 2, width: 3 }]]);
const SCA_NS_BYTE = 10;
// a sample of 2 or 3 bytes, signed
const sampleAt = (b, o, width) => (width === 2 ? (b[o] | b[o + 1] << 8) << 16 >> 16 : (b[o] | b[o + 1] << 8 | b[o + 2] << 16) << 8 >> 8);
// an SCA run's output bytes: each output channel the sum of its sources by their gains
function scaMix(src, inputs, dst, gains) {
  const out = new Uint8Array(dst.len), top = 2 ** (8 * dst.width - 1);
  for (let i = 0, o = 0; i < dst.frames; i++) {
    for (const list of gains) {
      let sum = 0;
      for (const [k, g] of list) { const x = src[k >> 1]; sum += g * sampleAt(inputs[k >> 1], (i * x.channels + (k & 1)) * x.width, x.width); }
      const v = Math.max(-top, Math.min(top - 1, Math.floor(sum + 0.5)));
      for (let n = 0; n < dst.width; n++) out[o++] = v >> 8 * n & 255;
    }
  }
  return out;
}

export class AudioPort {
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    this.cfg = { ...cfg };
    this.shift = cfg.addr_shift ?? 4;    // the slots' address registers: address >> 4, or bytes on the older bodies
    this.reg = new Uint32Array(PORT_SIZE / 4);
    this.txStatus = 0;
    this.txEnding = false;           // A-AUDIO-3: TX enable cleared while a slot plays: it ends with that slot
    this.rxEnding = false;           // the same for RX
    this.heldEnds = 0;               // the clears held so
    this.rxWord = 0;                 // +0x20 bit 24, the port enable's (storage)
    this.rxStatus = 0;               // +0x20 bits 0..3
    this.rxArmed = [null, null];     // per RX slot: {addr, len} latched at its arm
    this.recording = null;           // the RX slot being recorded: {slot, t0, end, addr, len}
    this.rxNext = 0;                 // the RX slot the port records next
    this.rxFormat = null;
    this.startTap = null;            // (t) at each TX start, or null (S-WM8946's volume log)
    this.rxTap = null;               // (t0, at, bytes, format) for each finished RX slot, or null (S-MOVFILE)
    this.sound = null;               // what RX records: null (silence) or a source, fill(bytes, t0_ns, format)
    this.rxStats = { starts: 0, slots: 0, bytes: 0, overruns: 0, late: 0, irqs: 0, stops: 0 };
    this.armed = [null, null];       // per slot: {addr, len} latched at its arm
    this.playing = null;             // the slot playing: {slot, t0, end, bytes}
    this.next = 0;                   // the slot the port plays next
    this.format = null;
    this.blocks = [];                // played slots not taken yet
    this.stats = { starts: 0, slots: 0, bytes: 0, underruns: 0, overruns: 0, dropped: 0, irqs: 0, readies: 0, stops: 0, cut: 0, empty: 0 };
    this.sca = new Uint32Array(SCA_SIZE / 4);
    this.scaStatus = 0;
    this.scaRun = null;              // the SCA's run in progress: scaPlan()'s and its end
    this.scaStats = { runs: 0, bytes: 0 };
    addRegion({ base: cfg.port, size: PORT_SIZE, kind: K_MMIO, name: 'om1.audio-port',
      dev: { read: (a, w, dbg) => this.read(a - cfg.port, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.port, v, w, dbg) } });
    addRegion({ base: cfg.sca, size: SCA_SIZE, kind: K_MMIO, name: 'om1.audio-sca',
      dev: { read: (a, w, dbg) => this.scaRead(a - cfg.sca, w, dbg), write: (a, v, w, dbg) => this.scaWrite(a - cfg.sca, v, w, dbg) } });
    intc.drive(cfg.irq);
    intc.drive(cfg.sca_irq);
    clock.add({ next: () => (this.playing ? this.playing.end : Infinity), fire: (at) => this.slotEnd(at) });
    clock.add({ next: () => (this.recording ? this.recording.end : Infinity), fire: (at) => this.rxSlotEnd(at) });
    clock.add({ next: () => (this.scaRun ? this.scaRun.end : Infinity), fire: () => this.scaEnd() });
  }
  unknown(name, kind, a, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: ${name} UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why}`);
    throw BUS;
  }
  portUnknown(kind, off, size, value, dbg, why) { return this.unknown('om1.audio-port', kind, this.cfg.port + off, size, value, dbg, why); }
  // IRQ audio.irq's level
  pending() { return ((this.txStatus & this.reg[TX_IE >> 2]) | (this.rxStatus & this.reg[RX_IE >> 2])) !== 0; }
  // the port or the SCA moves data on its own clock: TX plays, RX records or the SCA runs (H-AUDTIME steps the lab's
  // time jumps then)
  busy() { return this.playing !== null || this.recording !== null || this.scaRun !== null; }
  // IRQ audio.sca_irq's level
  scaPending() { return (this.scaStatus & this.sca[SCA_IE >> 2]) !== 0; }
  update() { this.intc.setLine(this.cfg.irq, this.pending()); }
  read(off, size, dbg) {
    if (size !== 4 || (off & 3)) return this.portUnknown('read', off, size, 0, dbg);
    if (off === TX_STATUS) return this.txStatus;
    if (off === RX_STATUS) return (this.rxStatus | this.rxWord) >>> 0;
    return this.reg[off >> 2];
  }
  write(off, value, size, dbg) {
    if (dbg || size !== 4 || (off & 3)) return this.portUnknown('write', off, size, value, dbg);
    value >>>= 0;
    if (off === RX_STATUS) {
      if (value & ~(R_BITS | RX_ARM[0] | RX_ARM[1] | RX_B24)) return this.portUnknown('write', off, size, value, dbg);
      const nextArmed = [null, null];
      for (const s of [0, 1]) {
        if (!(value & RX_ARM[s])) continue;
        const addr = this.reg[RX_ADDR[s] >> 2] << this.shift >>> 0, len = this.reg[RX_LEN[s] >> 2];
        if (len === 0 || !this.bus.span(addr, len)) return this.portUnknown('write', off, size, value, dbg, ` (RX slot ${'AB'[s]} at ${hex8(addr)}, ${len} bytes: ${len ? 'not in memory' : 'empty'})`);
        if (this.recording) this.wholeFrames('RX slot', s, len, this.rxFormat);
        nextArmed[s] = { addr, len };
      }
      this.rxStatus = (this.rxStatus & ~(value & R_BITS)) >>> 0;
      this.rxWord = (value & RX_B24) >>> 0;                // the port enable's bit 24, or the ISR's write-back of it
      for (const s of [0, 1]) if (nextArmed[s]) this.rxArmed[s] = nextArmed[s];
      this.update();
      return;
    }
    if (off === TX_STATUS) {
      if (value & ~(S_BITS | ARM[0] | ARM[1])) return this.portUnknown('write', off, size, value, dbg);
      const nextArmed = [null, null];
      for (const s of [0, 1]) {
        if (!(value & ARM[s])) continue;
        const addr = this.reg[TX_ADDR[s] >> 2] << this.shift >>> 0, len = this.reg[TX_LEN[s] >> 2];
        if (len === 0) { nextArmed[s] = { addr, len: 0 }; continue; }      // an empty slot (the direct play's B)
        if (!this.bus.span(addr, len)) return this.portUnknown('write', off, size, value, dbg, ` (slot ${'AB'[s]} at ${hex8(addr)}, ${len} bytes: not in memory)`);
        if (this.playing && !this.playing.last) this.wholeFrames('slot', s, len, this.format);
        nextArmed[s] = { addr, len };
      }
      this.txStatus = (this.txStatus & ~(value & S_BITS)) >>> 0;
      for (const s of [0, 1]) if (nextArmed[s]) this.armed[s] = nextArmed[s];
      this.update();
      return;
    }
    const old = this.reg[off >> 2];
    // A-AUDIO-3: TX or RX enable cleared while its slot runs reads 1 until that slot's end (slotEnd, rxSlotEnd). The
    // driver writes the register again only after the end's callback; what a write of 1 in between does is not known
    if (off === TX_CTRL && (this.txEnding || ((old & TX_ENABLE) && !(value & TX_ENABLE) && this.playing && !this.playing.last))) {
      if (value & TX_ENABLE) return this.portUnknown('write', off, size, value, dbg, ' (TX enable set while its clear waits for the slot\'s end)');
      if (!this.txEnding) this.heldEnds += 1;
      this.txEnding = true;
      value = (value | TX_ENABLE) >>> 0;
    }
    if (off === RX_CTRL && (this.rxEnding || ((old & RX_ENABLE) && !(value & RX_ENABLE) && this.recording))) {
      if (value & RX_ENABLE) return this.portUnknown('write', off, size, value, dbg, ' (RX enable set while its clear waits for the slot\'s end)');
      if (!this.rxEnding) this.heldEnds += 1;
      this.rxEnding = true;
      value = (value | RX_ENABLE) >>> 0;
    }
    if (off === CTRL && (value & C_TX_RUN) && !(old & C_TX_RUN)) this.start(value);
    if (off === CTRL && (value & C_RX_RUN) && !(old & C_RX_RUN)) this.rxStart(value);
    this.reg[off >> 2] = value;
    if (off === CTRL && !(value & C_RX_RUN) && (old & C_RX_RUN)) this.rxStop();
    if (off === TX_CTRL && (value & TX_ENABLE) && !(old & TX_ENABLE)) {    // TX ready
      this.txStatus = (this.txStatus | S_READY) >>> 0;
      this.stats.readies += 1;
    }
    if (off === CTRL && !(value & C_TX_RUN) && (old & C_TX_RUN)) this.stop();
    this.update();
  }
  // a slot's length against the format it is to be played or recorded in: whole frames, else UNKNOWN. At a CPU access
  // only (a start, an arm while the port runs)
  wholeFrames(name, s, len, f) {
    const frame = f.channels * f.bytes;
    if (len % frame === 0) return;
    this.m.stderr(`om-emu: om1.audio-port UNKNOWN ${name} ${'AB'[s]} of ${len} bytes: not whole ${frame}-byte frames pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  // the TX configuration's format at a start
  txFormat() {
    const f04 = (this.reg[TX_FMT_A >> 2] >>> 20) & 0x1f, f30 = (this.reg[TX_CTRL >> 2] >>> 3) & 0xf;
    return TX_FORMATS.find((f) => f.fmt04 === f04 && f.fmt30 === f30) ?? null;
  }
  start(ctrl = this.reg[CTRL >> 2]) {
    if (!(this.reg[TX_CTRL >> 2] & TX_ENABLE) || !(ctrl & C_ENABLE)) {
      this.m.stderr(`om-emu: om1.audio-port UNKNOWN TX start with +0x00 ${hex8(ctrl)} +0x30 ${hex8(this.reg[TX_CTRL >> 2])} (port or TX not enabled) pc ${hex8(ctx.pc())}`);
      throw BUS;
    }
    const f = this.txFormat();
    if (!f) {
      this.m.stderr(`om-emu: om1.audio-port UNKNOWN TX start with configuration +0x04 ${hex8(this.reg[TX_FMT_A >> 2])} +0x30 ${hex8(this.reg[TX_CTRL >> 2])}: not a format the model has pc ${hex8(ctx.pc())}`);
      throw BUS;
    }
    for (const s of [0, 1]) if (this.armed[s]) this.wholeFrames('slot', s, this.armed[s].len, f);
    if (this.playing) this.cut(this.clock.t);
    this.format = { ...f };
    this.stats.starts += 1;
    this.startTap?.(this.clock.t);
    this.next = 0;
    this.play(this.clock.t);
  }
  // a start while a stopped sound's last slot still plays: that slot ends at t, the frames played by then kept
  cut(t) {
    const p = this.playing, frame = this.format.channels * this.format.bytes;
    const frames = Math.min(p.bytes.length / frame, Math.floor((t - p.t0) * this.format.rate / 1e9));
    this.stats.cut += 1;
    this.playing = null;
    if (frames > 0) this.keep({ ...p, bytes: p.bytes.subarray(0, frames * frame) });
  }
  keep(p) {
    this.stats.slots += 1; this.stats.bytes += p.bytes.length;
    if (this.blocks.length >= BLOCKS_KEPT) { this.blocks.shift(); this.stats.dropped += 1; }
    this.blocks.push({ t_ns: p.t0, rate: this.format.rate, channels: this.format.channels, width: this.format.bytes, bytes: p.bytes });
  }
  // the slot that ran when TX or RX enable was cleared has ended: the enable goes with it (A-AUDIO-3)
  dropEnable(reg, bit) { this.reg[reg >> 2] = (this.reg[reg >> 2] & ~bit) >>> 0; }
  // TX run cleared: the slot playing plays to its end, without an interrupt, and no other starts
  stop() {
    this.stats.stops += 1;
    if (this.txEnding) { this.txEnding = false; this.dropEnable(TX_CTRL, TX_ENABLE); }
    if (this.playing) this.playing.last = true;
  }
  // the next slot starts at t, if armed: its bytes fetched now
  play(t) {
    const s = this.next, a = this.armed[s];
    if (!a) { this.stats.underruns += 1; this.playing = null; return; }
    if (a.len === 0) {                // an empty slot: TX ends here, its enable cleared (A-AUDIO-1, I)
      this.armed[s] = null; this.stats.empty += 1; this.playing = null;
      this.dropEnable(TX_CTRL, TX_ENABLE);
      return;
    }
    const frame = this.format.channels * this.format.bytes;
    const bytes = new Uint8Array(a.len);
    this.bus.read(a.addr, bytes);
    this.armed[s] = null;
    this.playing = { slot: s, t0: t, end: t + Math.round(a.len / frame * 1e9 / this.format.rate), bytes };
    this.next = 1 - s;
  }
  // the clock: the playing slot ends at `at`
  slotEnd(at) {
    const p = this.playing;
    this.keep(p);
    if (p.last) { this.playing = null; return; }
    if (this.txStatus & S_SLOT) this.stats.overruns += 1;     // the last slot's interrupt not taken yet
    this.txStatus = (this.txStatus | S_DONE[p.slot] | S_SLOT) >>> 0;
    this.stats.irqs += 1;
    if (this.txEnding) {              // A-AUDIO-3: TX's last slot: its enable clears with this interrupt, no other starts
      this.txEnding = false; this.playing = null;
      this.dropEnable(TX_CTRL, TX_ENABLE);
    } else this.play(at);
    this.update();
  }
  // ---- RX (A-AUDIO-2)
  rxConfig() {
    const f04 = (this.reg[RX_FMT_A >> 2] >>> 25) & 0x1f, f0c = (this.reg[RX_CTRL >> 2] >>> 3) & 0xf;
    return RX_FORMATS.find((f) => f.fmt04 === f04 && f.fmt0c === f0c) ?? null;
  }
  rxStart(ctrl) {
    if (!(this.reg[RX_CTRL >> 2] & RX_ENABLE) || !(ctrl & C_ENABLE)) {
      this.m.stderr(`om-emu: om1.audio-port UNKNOWN RX start with +0x00 ${hex8(ctrl)} +0x0c ${hex8(this.reg[RX_CTRL >> 2])} (port or RX not enabled) pc ${hex8(ctx.pc())}`);
      throw BUS;
    }
    const f = this.rxConfig();
    if (!f) {
      this.m.stderr(`om-emu: om1.audio-port UNKNOWN RX start with configuration +0x04 ${hex8(this.reg[RX_FMT_A >> 2])} +0x0c ${hex8(this.reg[RX_CTRL >> 2])}: not a format the model has pc ${hex8(ctx.pc())}`);
      throw BUS;
    }
    for (const s of [0, 1]) if (this.rxArmed[s]) this.wholeFrames('RX slot', s, this.rxArmed[s].len, f);
    this.rxFormat = { ...f };
    this.rxStats.starts += 1;
    this.rxNext = 0;
    this.record(this.clock.t);
  }
  // RX run cleared: the slot being recorded ends at once, nothing written, no interrupt
  rxStop() {
    this.rxStats.stops += 1;
    this.recording = null;
    if (this.rxEnding) { this.rxEnding = false; this.dropEnable(RX_CTRL, RX_ENABLE); }
  }
  // the next RX slot starts recording at t, if armed
  record(t) {
    const s = this.rxNext, a = this.rxArmed[s];
    if (!a) { this.rxStats.overruns += 1; this.recording = null; return; }
    const frame = this.rxFormat.channels * this.rxFormat.bytes;
    this.rxArmed[s] = null;
    this.recording = { slot: s, t0: t, end: t + Math.round(a.len / frame * 1e9 / this.rxFormat.rate), addr: a.addr, len: a.len };
    this.rxNext = 1 - s;
  }
  // what the port heard in a slot {t0, end, len}: silence (A-AUDIO-2), or the source's
  rxBytes(r) {
    const bytes = new Uint8Array(r.len);
    this.sound?.fill(bytes, r.t0, this.rxFormat);
    return bytes;
  }
  // the clock: the RX slot being recorded ends at `at`: its bytes (A-AUDIO-2, or the source's) to memory,
  // its done bit set
  rxSlotEnd(at) {
    const r = this.recording, bytes = this.rxBytes(r);
    this.bus.write(r.addr, bytes);
    this.rxTap?.(r.t0, at, bytes, this.rxFormat);
    this.rxStats.slots += 1; this.rxStats.bytes += r.len;
    if (this.rxStatus & R_DONE[r.slot]) this.rxStats.late += 1;    // that slot's last interrupt not taken yet
    this.rxStatus = (this.rxStatus | R_DONE[r.slot]) >>> 0;
    this.rxStats.irqs += 1;
    if (this.rxEnding) { this.rxEnding = false; this.recording = null; this.dropEnable(RX_CTRL, RX_ENABLE); }   // A-AUDIO-3
    else this.record(at);
    this.update();
  }
  // RX is about to overrun: a slot's interrupt not taken yet, and the slot being recorded ends within ns, none armed
  rxDue(ns) {
    return this.recording !== null && !this.rxEnding && (this.rxStatus & (R_DONE[0] | R_DONE[1])) !== 0 && this.rxArmed[this.rxNext] === null && this.recording.end - this.clock.t < ns;
  }
  // TX is about to underrun: the same of a slot that plays, unless it is the last one
  txDue(ns) {
    return this.playing !== null && !this.playing.last && !this.txEnding && (this.txStatus & S_SLOT) !== 0 && this.armed[this.next] === null && this.playing.end - this.clock.t < ns;
  }
  // the played slots since the last take, oldest first
  take() { const b = this.blocks; this.blocks = []; return b; }
  status() {
    return { running: (this.reg[CTRL >> 2] & C_TX_RUN) !== 0, playing: this.playing ? 'AB'[this.playing.slot] : null, format: this.format?.name ?? null,
      armed: this.armed.map((a) => a && { addr: hex8(a.addr), len: a.len }), tx_status: hex8(this.txStatus), ...this.stats,
      // RX's once it has started (a session that never records keeps the status it had before RX was modelled)
      ...(this.rxStats.starts > 0 && { rx: { running: (this.reg[CTRL >> 2] & C_RX_RUN) !== 0, recording: this.recording ? 'AB'[this.recording.slot] : null, format: this.rxFormat?.name ?? null,
        armed: this.rxArmed.map((a) => a && { addr: hex8(a.addr), len: a.len }), status: hex8(this.rxStatus), ...this.rxStats } }),
      ...(this.scaStats.runs > 0 && { sca: { ...this.scaStats } }) };
  }
  // ---- the SCA page
  scaRead(off, size, dbg) {
    if (size !== 4 || (off & 3)) return this.unknown('om1.audio-sca', 'read', this.cfg.sca + off, size, 0, dbg);
    if (off === SCA_STATUS) return this.scaStatus;
    return this.sca[off >> 2];
  }
  scaWrite(off, value, size, dbg) {
    if (dbg || size !== 4 || (off & 3)) return this.unknown('om1.audio-sca', 'write', this.cfg.sca + off, size, value, dbg);
    value >>>= 0;
    if (off === SCA_START && (value & 0x10)) return this.unknown('om1.audio-sca', 'write', this.cfg.sca + off, size, value, dbg, ' (the SCA\'s slot 1: not modelled)');
    if (off === SCA_STATUS) {                               // write 1 to clear (the handler 0x50aab51d)
      this.scaStatus = (this.scaStatus & ~value) >>> 0;
      this.intc.setLine(this.cfg.sca_irq, this.scaPending());
      return;
    }
    if (off === SCA_GO && (value & 1) && (this.sca[SCA_START >> 2] & 1)) this.scaStart(value);
    this.sca[off >> 2] = value;
    if (off === SCA_IE) this.intc.setLine(this.cfg.sca_irq, this.scaPending());
  }
  // a run of slot 0 as its registers say (A-SCA-1): {src: per input {at, len, channels, width} or null, dst, gains: per
  // output channel [[source, gain / 512]], copy: the source's bytes as they are}, or the reason it is none
  scaPlan() {
    const r = (o) => this.sca[o >> 2], hex = (o) => `+0x${o.toString(16)} = ${hex8(r(o))}`;
    const [f1, f2, fo] = SCA_FMT.map((o) => SCA_FORMATS.get(r(o))), two = r(SCA_FMT[1]) !== SCA_OFF;
    const bad = !f1 ? SCA_FMT[0] : two && !f2 ? SCA_FMT[1] : !fo ? SCA_FMT[2] : null;
    if (bad !== null) return `the format ${hex(bad)}`;
    if ((two && f1 !== f2) || f1.width !== fo.width) return `the formats ${SCA_FMT.map(hex).join(', ')}: none of the driver's presets`;
    const odd = [...SCA_FIXED, [SCA_TWO, two ? 0x4000 : 0], ...(two ? [] : [[SCA_LEN2, 0]])].find(([o, v]) => r(o) !== v);
    if (odd) return hex(odd[0]);
    const side = (at, len, f) => ({ at: r(at) << 4 >>> 0, len: r(len), ...f, frames: r(len) / (f.channels * f.width) });
    const src = [side(SCA_SRC, SCA_LEN, f1), two ? side(SCA_SRC2, SCA_LEN2, f2) : null], dst = side(SCA_DST, SCA_OUT_LENS[0], fo);
    const all = [...src, dst].filter(Boolean), n = dst.frames;
    if (n === 0 || !Number.isInteger(n) || all.some((x) => x.frames !== n) || r(SCA_OUT_LENS[1]) !== dst.len) return `lengths ${[SCA_LEN, SCA_LEN2, ...SCA_OUT_LENS].map(r).join(', ')} at ${SCA_FMT.map((o) => `0x${r(o).toString(16)}`).join(', ')}`;
    const lost = all.find((x) => !this.bus.span(x.at, x.len));
    if (lost) return `${src.filter(Boolean).map((x) => hex8(x.at)).join(', ')} -> ${hex8(dst.at)}, ${lost.len} bytes at ${hex8(lost.at)}: not in memory`;
    const gains = Array.from({ length: fo.channels }, () => []);
    for (let i = 0; i < 8; i++) {
      const o = SCA_MATRIX + 4 * i, g = r(o), input = src[i >> 1 & 1];
      if (g === 0) continue;
      if (g >>> 16 !== (g & 0xffff)) return `${hex(o)}: the gain's halves differ`;
      if (i >> 2 >= fo.channels || !input || (i & 1) >= input.channels) return `${hex(o)}: a gain for a channel that is not there`;
      gains[i >> 2].push([i & 3, (g & 0xffff) / 512]);
    }
    const copy = !two && r(SCA_FMT[0]) === r(SCA_FMT[2]) && gains.every((g, c) => g.length === 1 && g[0][0] === c && g[0][1] === 1);
    return { src, dst, gains, copy };
  }
  scaStart(value) {
    const plan = this.scaRun ? 'a run is in progress' : this.scaPlan();
    if (typeof plan === 'string') this.unknown('om1.audio-sca', 'write', this.cfg.sca + SCA_GO, 4, value, false, ` (an SCA run the lab has no model of: ${plan})`);
    this.scaRun = { end: this.clock.t + Math.max(...[...plan.src, plan.dst].map((x) => x?.len ?? 0)) * SCA_NS_BYTE, ...plan };
    this.sca[SCA_START >> 2] = (this.sca[SCA_START >> 2] & ~1) >>> 0;
  }
  scaEnd() {
    const { src, dst, gains, copy } = this.scaRun;
    const inputs = src.map((x) => { if (!x) return null; const b = new Uint8Array(x.len); this.bus.read(x.at, b); return b; });
    this.scaRun = null;
    this.bus.write(dst.at, copy ? inputs[0] : scaMix(src, inputs, dst, gains));
    this.scaStats.runs += 1; this.scaStats.bytes += dst.len;
    this.scaStatus = (this.scaStatus | SCA_DONE) >>> 0;
    this.intc.setLine(this.cfg.sca_irq, this.scaPending());
  }
}
