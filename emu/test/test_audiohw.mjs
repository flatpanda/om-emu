// The audio hardware (--audio on; src/dev/audio.mjs, src/lab/wm8946.mjs, src/lab/audiohw.mjs; docs/hle-gaps/4.5.md 4.5):
//   audioHwUnits    without firmware: no port without the machine's audio option; the port's register file and
//                   interrupt enables; TX enable rising sets status bit 4 and IRQ 43 follows status & +0x50; a write
//                   of 1s clears status bits; a start plays slot A then slot B, each fetched from memory as it starts,
//                   one slot of 768 bytes every 4 ms of lab time (48 kHz, 16-bit stereo), each end setting its done
//                   bit and bit 5; a re-arm keeps the stream going and a slot ending with the other not armed is an
//                   underrun; an end whose last interrupt was not taken counts an overrun; TX run cleared lets the
//                   slot playing play out with no interrupt; a start while that slot plays cuts it, its frames played
//                   so far handed over; TX enable cleared while a slot plays reads 1 until that slot's end and starts
//                   no other (A-AUDIO-3, docs/hle-gaps/4.5.md 4.5.8), RX enable the same; the played slots come out of
//                   take() in order with their start times; +0x20 bit 24 (the port enable's) kept as storage; refused:
//                   an RX start without RX enabled, an RX arm of an empty slot, a start without the port and TX enabled
//                   or with another format, an arm of a slot outside memory, another +0x44 bit, a halfword, a debugger
//                   write, an SCA run that is not configured; the direct play's template
//                   with the whole sound in slot A and slot B armed empty: one interrupt at A's end with TX enable
//                   cleared by the port, then none; the SCA page's storage; its copy (A-SCA-1, docs/hle-gaps/4.5.md
//                   4.5.7) in the driver's register order: the bytes at the run's end and not before, status bit 5 and
//                   IRQ 45 by +0x08 until the handler's write, both formats; the seven presets of the driver (4.5.10):
//                   each output its matrix's sums, two inputs at the full gain held at the range; and each word no
//                   preset has refused by name;
//                   the sound IC's register file (a write kept, a read answering it, a read of an unwritten register
//                   and another frame refused) and its volume registers; the sink: consecutive slots merged into one
//                   event of source 'native', a gap starting another, nothing emitted (but counted) without an audio
//                   output; H-AUDTIME around a stand-in lab: an idle port leaves the lab's time jumps alone, a vsync
//                   and a sleep jump while it plays deliver one IRQ 43 per slot end with no underrun, and without it
//                   the same jump underruns;
//                   RX (A-AUDIO-2, docs/hle-gaps/4.1.md 4.1.26): the RX open's words (the configuration the driver's
//                   template 0x60dbf334 writes, the slots, 0x300 arming both) are kept; RX enable and a start record
//                   slot A, then slot B, one 768-byte slot every 4 ms of lab time, each end writing the slot's bytes as
//                   silence (zeros) over what memory held and setting its done bit (+0x20 bit 0 / 1), IRQ 43 following
//                   RX status & +0x2c; the ISR's write-back (the status read, 0x300 masked out) clears them and keeps
//                   bit 24; a re-arm (0x100 / 0x200) keeps the stream going; an end whose last interrupt was not taken
//                   counts as late, a slot ending with the other not armed is an overrun and recording stops; RX run
//                   cleared ends the slot being recorded at once with nothing written; TX and RX run together, each
//                   with its own slots and status; refused: an RX start with another RX configuration or without the
//                   port enabled, an RX arm outside memory, another +0x20 bit; H-AUDTIME steps a vsync jump while the
//                   port only records (one interrupt per RX slot end, no overrun), and without it the jump overruns;
//                   a slot that is not whole frames refused at the start, slot A or B, or at an arm while the port
//                   runs, TX and RX, never at its turn on the lab clock
//   audioHwSession  (E143 firmware) a play session with --audio on: H-AUDSTART (AUD_MAIN and AUD_COPY_DATA waiting,
//                   both CPU 2 starts answered by S-AUDCPU2, IRQ 43 and 45 attached), the status lists H-AUDSTART,
//                   S-AUDCPU2, S-WM8946, A-AUDIO-1 and H-AUDTIME; then AUD_EXEC posted directly as UI_OUT's sound
//                   handler would (no UI_OUT, no sound table): a player opened (0x50aa9715), cmd 0x22 (volume), cmd
//                   0x41 (usr_wave, the descriptor 0xa32db094 pointing at a synthesized 48 kHz 16-bit stereo WAV the
//                   test writes into memory, its data chunk off 128-byte alignment) and cmd 0x45 (play start):
//                   aud_seq_play, the play start, AUD_COPY_DATA's cmd 1 and 0x80000002 posts, the TX open, flag
//                   0xed's callback and the TX start in that order; the prefill and every copy through the memcpy
//                   converter 0x50aa7439, the gain stage at 0 dB; IRQ 43 every 4 ms of lab time with one cmd 3 per
//                   period; the codec's register writes; the WAV's samples out of the port in order, unchanged (the
//                   sound IC's gains come after it, test_soundic.mjs), in session.audio's back-to-back events; the port
//                   stopped by the firmware at the sound's end with no underrun;
//                   H-AUDTIME's steps taken; one post_end at the last period's interrupt (A-AUDIO-3, 4.5.8), the slot
//                   ended (-3, -3), command_play_stop (cmd 0x46) then answers 0; then twice more, each
//                   after UI_OUT's release of the last (cmd 0x49 and the player's close, as its end handler
//                   0x5014fb87 sends them): each play's samples once, 25 slots, 24 cmd 3, one stop and the port idle,
//                   one post_end; a stop in the middle of a sound (cmd 0x46), which ends within 8 periods; the control,
//                   TX enable read back as written (the port before A-AUDIO-3): no post_end;
//                   both play slots free after the last release; without a release (the firmware's own) two plays
//                   hold both slots and a third gets none and plays the ring on with no cmd 3 and no stop; and a
//                   session with --audio off has no port and does not list them
//                   The 24-bit 96 kHz formats (docs/hle-gaps/4.5.md 4.5.5): the units take the driver's 24-bit
//                   templates in RX and TX, 2304 bytes in 4 ms, and refuse a 24-bit word paired with a 16-bit one; the
//                   session plays a 96 kHz 24-bit WAV through the copy task, its samples' upper 16 bits out in order
//   node emu/test/test_audiohw.mjs [--session] [--presets] [--two]
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { CTRL, TX_CTRL, TX_ADDR, TX_LEN, TX_STATUS, TX_IE, RX_IE, TX_FMT_A, ARM, S_READY, S_SLOT, S_DONE, SCA_START, SCA_STATUS, SCA_IE, SCA_GO, SCA_SRC, SCA_SRC2, SCA_DST, SCA_LEN, SCA_LEN2, SCA_OUT_LENS, SCA_MATRIX, SCA_DONE, RX_CTRL, RX_STATUS, RX_ADDR, RX_LEN, RX_ARM, R_DONE, RX_FMT_A } from '../src/dev/audio.mjs';
import { Wm8946, Wm8946Error, VOLUME_REGS } from '../src/lab/wm8946.mjs';
import { AudioHw, NATIVE_SOURCE } from '../src/lab/audiohw.mjs';
import { AudioOut } from '../src/lab/audio.mjs';
import { SoundIn, soundSource } from '../src/lab/soundin.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };
const SLOT = 768, PERIOD_NS = 4000000;
// the TX configuration the driver writes for a 48 kHz 16-bit stereo WAV (X, audioHwSession)
const FMT04 = 0x0010201f, FMT30 = 0x40;
// the RX configuration AUD_MAIN's RX open writes on the mode dial's Movie (X, test_moviedial.mjs): +0x04 with the common
// configuration's bits and bit 25, +0x0c = 0x40 (the template 0x60dbf334's bytes)
const RFMT04 = 0x0200201f, RFMT0C = 0x40;
// the 24-bit 96 kHz ones: RX's words as the same open writes them with MODE_AUDIO_QUALITY at 1 (X, test_moviedial.mjs
// movieHiresSession), TX's by the template 0x60dbf2f4 (D), and the driver's period for them (0x50aab293, 0x50aab2f0, D)
const RFMT04_24 = 0x1200201f, RFMT0C_24 = 0x50, FMT04_24 = 0x0090201f, FMT30_24 = 0x50, SLOT24 = 2304;

function portTests(ok) {
  {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
    ok(m.devices.audio === undefined, 'no audio port without the machine\'s audio option');
  }
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, audio: true });
  const { audio: p, intc, clock } = m.devices, irq = BOARD.audio.irq;
  const rd = (o, w = 4) => p.read(o, w, false), wr = (o, v, w = 4) => p.write(o, v, w, false);
  const line = () => intc.line[irq] === 1;
  const A0 = 0xA4100000, B0 = A0 + SLOT, A1 = A0 + 2 * SLOT;
  const fill = (at, seed) => { const b = new Uint8Array(SLOT); for (let i = 0; i < SLOT; i++) b[i] = (seed + i * 7) & 255; m.dbgWrite(at, b); return b; };
  const a0 = fill(A0, 1), b0 = fill(B0, 2), a1 = fill(A1, 3);
  const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  ok(rd(CTRL) === 0 && rd(TX_STATUS) === 0 && !line(), 'the port starts with its words at 0 and IRQ 43 low');
  wr(RX_IE, 0xf); wr(TX_IE, 0x38); wr(0x100, 0x1234); wr(TX_FMT_A, FMT04);
  ok(rd(RX_IE) === 0xf && rd(TX_IE) === 0x38 && rd(0x100) === 0x1234 && rd(TX_FMT_A) === FMT04, 'the interrupt enables and the configuration words are storage');
  wr(TX_ADDR[0], A0 >>> 4); wr(TX_ADDR[1], B0 >>> 4); wr(TX_LEN[0], SLOT); wr(TX_LEN[1], SLOT); wr(TX_STATUS, ARM[0] | ARM[1]);
  ok(p.armed[0]?.addr === A0 && p.armed[1]?.addr === B0 && p.armed[1].len === SLOT, '0xc00 arms both slots at their address << 4 and length');
  wr(CTRL, 0x11); wr(TX_CTRL, FMT30);
  ok(rd(TX_STATUS) === 0 && !line(), 'nothing is raised before TX enable');
  wr(TX_CTRL, FMT30 | 4);
  ok(rd(TX_STATUS) === S_READY && line(), `TX enable rising sets status bit 4 and IRQ 43 follows status & +0x50 (status 0x${rd(TX_STATUS).toString(16)})`);
  wr(TX_STATUS, S_READY);
  ok(rd(TX_STATUS) === 0 && !line(), 'a write of 1s clears the status bits it names and IRQ 43 drops');
  const t0 = clock.t;
  wr(CTRL, 0x31);
  ok(p.playing?.slot === 0 && p.playing.t0 === t0 && p.format?.rate === 48000 && p.format.channels === 2, 'a start plays slot A at once, 48 kHz 16-bit stereo');
  clock.advance(t0 + PERIOD_NS - 1, true);
  ok(rd(TX_STATUS) === 0 && p.take().length === 0, 'nothing before 4 ms of lab time');
  clock.advance(t0 + PERIOD_NS, true);
  const st1 = rd(TX_STATUS), t1 = p.take();
  ok(st1 === (S_DONE[0] | S_SLOT) && line() && p.playing?.slot === 1, `slot A ends after 4 ms: done bit 0 and bit 5 (0x${st1.toString(16)}), IRQ 43 high, slot B playing`);
  ok(t1.length === 1 && t1[0].t_ns === t0 && same(t1[0].bytes, a0) && t1[0].rate === 48000 && t1[0].channels === 2, 'take() hands over slot A\'s bytes with its start time');
  m.dbgWrite(A0, new Uint8Array(SLOT));      // after the fetch: the played slot keeps the bytes it fetched
  wr(TX_STATUS, st1); wr(TX_ADDR[0], A1 >>> 4); wr(TX_LEN[0], SLOT); wr(TX_STATUS, ARM[0]);
  ok(!line() && p.armed[0]?.addr === A1, 'the ISR\'s write-back clears the status and a re-arm reloads slot A');
  clock.advance(t0 + 2 * PERIOD_NS, true);
  const st2 = rd(TX_STATUS), t2 = p.take();
  ok(st2 === (S_DONE[1] | S_SLOT) && t2.length === 1 && t2[0].t_ns === t0 + PERIOD_NS && same(t2[0].bytes, b0) && p.playing?.slot === 0, `slot B ends 4 ms later (0x${st2.toString(16)}), its bytes at its start time, the re-armed slot A playing`);
  // H-CPU0SERVE's question (txDue): B's interrupt waits and no slot is armed after A, so within the last 2 ms it is due
  const near = [p.txDue(2e6)];
  clock.advance(t0 + 2.75 * PERIOD_NS, true); near.push(p.txDue(2e6));
  p.txStatus = 0; near.push(p.txDue(2e6)); p.txStatus = st2;
  p.armed[1] = { addr: B0, len: SLOT }; near.push(p.txDue(2e6)); p.armed[1] = null;
  p.playing.last = true; near.push(p.txDue(2e6)); p.playing.last = false;
  ok(String(near) === 'false,true,false,false,false', `an underrun is due in the slot's last 2 ms with its interrupt not taken and no slot armed, not before, without the bit, with a slot armed or in the last slot (${near})`);
  clock.advance(t0 + 3 * PERIOD_NS, true);       // the interrupt not taken: an overrun; slot B not armed: an underrun
  const t3 = p.take();
  ok(p.stats.overruns === 1 && p.stats.underruns === 1 && p.playing === null && t3.length === 1 && same(t3[0].bytes, a1), `an end with the last interrupt not taken counts an overrun, and with the other slot not armed an underrun (${JSON.stringify(p.stats)})`);
  // a stop lets the slot playing play out with no interrupt
  wr(TX_STATUS, 0x3f); wr(CTRL, 0x11);
  wr(TX_ADDR[0], A0 >>> 4); wr(TX_ADDR[1], B0 >>> 4); wr(TX_STATUS, ARM[0] | ARM[1]);
  const t4 = clock.t;
  wr(CTRL, 0x31); wr(CTRL, 0x11);
  clock.advance(t4 + 3 * PERIOD_NS, false);
  const t5 = p.take();
  ok(t5.length === 1 && t5[0].t_ns === t4 && rd(TX_STATUS) === 0 && p.playing === null && p.armed[1] !== null, `TX run cleared: the slot playing plays out with no interrupt and slot B does not start (${t5.length} block(s), status 0x${rd(TX_STATUS).toString(16)})`);
  // A-AUDIO-3: TX enable cleared while slot A plays, slot B armed: it reads 1 to A's end, whose interrupt finds it clear
  // and nothing playing; setting it again before is refused; with nothing playing the clear reads back at once
  wr(TX_ADDR[0], A0 >>> 4); wr(TX_STATUS, ARM[0]);
  const th = clock.t, sh = { ...p.stats };
  wr(CTRL, 0x31); wr(TX_CTRL, FMT30);
  const held = [rd(TX_CTRL) & 4];
  ok(throwsAs(() => wr(TX_CTRL, FMT30 | 4), BUS), 'TX enable set again while its clear waits for the slot\'s end is a bus error');
  clock.advance(th + PERIOD_NS - 1, true); held.push(rd(TX_CTRL) & 4, rd(TX_STATUS));
  clock.advance(th + PERIOD_NS, true); held.push(rd(TX_CTRL) & 4, rd(TX_STATUS));
  ok(held.join() === [4, 4, 0, 0, S_DONE[0] | S_SLOT].join() && line() && p.playing === null && p.armed[1] !== null, `A-AUDIO-3: TX enable cleared while a slot plays reads 1 until its end, whose interrupt finds it clear: ${held}`);
  wr(TX_STATUS, 0x3f); wr(CTRL, 0x11);
  clock.advance(th + 3 * PERIOD_NS, false);
  ok(p.take().length === 1 && p.stats.irqs === sh.irqs + 1 && p.stats.underruns === sh.underruns && rd(TX_STATUS) === 0, `A-AUDIO-3: the armed slot B does not start and no underrun is counted: ${JSON.stringify(p.stats)}`);
  wr(TX_CTRL, FMT30 | 4); wr(TX_CTRL, FMT30);
  ok((rd(TX_CTRL) & 4) === 0, 'with nothing playing a clear of TX enable reads back at once');
  wr(TX_CTRL, FMT30 | 4); wr(TX_STATUS, 0x3f);
  // a start while a stopped sound's last slot plays cuts that slot there
  p.take();
  const a2 = fill(A0, 9);
  wr(TX_STATUS, 0x3f); wr(TX_ADDR[0], A0 >>> 4); wr(TX_ADDR[1], B0 >>> 4); wr(TX_STATUS, ARM[0] | ARM[1]);
  const t6 = clock.t;
  wr(CTRL, 0x31); wr(CTRL, 0x11);
  clock.advance(t6 + PERIOD_NS / 4, false);
  wr(TX_ADDR[0], A1 >>> 4); wr(TX_STATUS, ARM[0]);
  const cut0 = p.stats.cut;
  wr(CTRL, 0x31);
  const t7 = p.take();
  ok(p.stats.cut === cut0 + 1 && t7.length === 1 && t7[0].t_ns === t6 && t7[0].bytes.length === SLOT / 4 && same(t7[0].bytes, a2.subarray(0, SLOT / 4)) && p.playing?.slot === 0 && p.playing.t0 === t6 + PERIOD_NS / 4,
    `a start while the last slot plays: that slot's frames played so far go out (${t7.map((b) => b.bytes.length)} bytes) and the new slot A starts at once`);
  wr(CTRL, 0x11); clock.advance(clock.t + PERIOD_NS, false); p.take(); wr(TX_STATUS, 0x3f);
  // +0x20 bit 24: the port enable's write when +0x00 bit 0 and +0x20 bit 24 read clear (0x50aa9578)
  wr(0x20, 0x01000000);
  ok(rd(0x20) === 0x01000000 && !line(), 'the port enable\'s +0x20 = 0x01000000 is kept as storage, read back, and raises nothing');
  wr(0x20, rd(0x20));
  ok(rd(0x20) === 0x01000000, 'the ISR\'s write-back of it keeps it');
  // refusals
  for (const [what, fn] of [['an RX start without RX enabled', () => wr(CTRL, 0x51)], ['an RX arm of an empty slot', () => wr(0x20, 0x300)], ['another +0x44 bit', () => wr(TX_STATUS, 0x1000)], ['a halfword read', () => rd(TX_CTRL, 2)], ['an unaligned write', () => wr(0x31, 0)],
    ['a debugger write', () => p.write(TX_CTRL, 0, 4, true)], ['an arm outside memory', () => { wr(TX_ADDR[0], 0x09000000); wr(TX_STATUS, ARM[0]); }],
    ['an SCA run that is not configured', () => { p.scaWrite(SCA_START, 1, 4, false); p.scaWrite(SCA_GO, 1, 4, false); }],
    ['the SCA\'s slot 1', () => p.scaWrite(SCA_START, 0x10, 4, false)]]) ok(throwsAs(fn, BUS), `${what} is a bus error`);
  wr(0x20, 0);
  ok(rd(0x20) === 0, 'the ISR\'s write-back of an RX status of 0 is taken');
  wr(TX_ADDR[0], A0 >>> 4); wr(TX_STATUS, ARM[0]);
  wr(TX_CTRL, 0x1c);
  ok(throwsAs(() => wr(CTRL, 0x31), BUS), 'a start with another TX configuration is a bus error');
  wr(TX_CTRL, FMT30); wr(CTRL, 0x11);
  ok(throwsAs(() => wr(CTRL, 0x31), BUS), 'a start with TX not enabled is a bus error');
  // the direct play: its template (+0x30 bits 3..6 = 0), the whole sound in slot A, slot B armed empty (address 0,
  // length 0): one interrupt at A's end with TX enable already cleared by the port, then nothing
  wr(CTRL, 0x11); p.take(); wr(TX_STATUS, 0x3f);
  const BIG = 4 * SLOT, big = new Uint8Array(BIG).map((_, i) => (i * 13) & 255);
  m.dbgWrite(A0, big);
  wr(TX_ADDR[0], A0 >>> 4); wr(TX_LEN[0], BIG); wr(TX_ADDR[1], 0); wr(TX_LEN[1], 0); wr(TX_STATUS, ARM[0] | ARM[1]);
  ok(p.armed[1]?.len === 0, 'an arm of slot B with length 0 is taken as an empty slot');
  wr(TX_CTRL, 0); wr(TX_CTRL, 0x04); wr(TX_STATUS, S_READY);
  const td = clock.t, e0 = p.stats.empty;
  wr(CTRL, 0x31);
  ok(p.format?.name === 's16 stereo 48 kHz (direct)' && p.playing?.slot === 0, `the direct play's template starts slot A: ${p.format?.name}`);
  clock.advance(td + 4 * PERIOD_NS, true);
  const dst = rd(TX_STATUS), db = p.take();
  ok(dst === (S_DONE[0] | S_SLOT) && line() && (rd(TX_CTRL) & 4) === 0 && p.playing === null && p.stats.empty === e0 + 1 && db.length === 1 && same(db[0].bytes, big),
    `at slot A's end: its done bit and bit 5, IRQ 43, TX enable cleared by the port, nothing playing, its bytes out (status 0x${dst.toString(16)}, +0x30 0x${rd(TX_CTRL).toString(16)})`);
  wr(TX_STATUS, dst); const irqs = p.stats.irqs;
  clock.advance(td + 8 * PERIOD_NS, true);
  ok(!line() && p.stats.irqs === irqs && p.take().length === 0, 'after the empty slot no further interrupt and no sound');
  // the 24-bit 96 kHz templates: 2304 bytes in 4 ms; the 24-bit +0x04 with the 16-bit +0x30 is no template of the driver's
  for (const [f30, name] of [[FMT30_24, 's24 stereo 96 kHz'], [0x10, 's24 stereo 96 kHz (direct)']]) {
    wr(CTRL, 0x11); wr(TX_STATUS, 0x3f); wr(TX_FMT_A, FMT04_24); wr(TX_CTRL, f30);
    wr(TX_ADDR[0], A0 >>> 4); wr(TX_LEN[0], SLOT24); wr(TX_ADDR[1], 0); wr(TX_LEN[1], 0); wr(TX_STATUS, ARM[0] | ARM[1]); wr(TX_CTRL, f30 | 4); wr(TX_STATUS, S_READY);
    const t = clock.t;
    wr(CTRL, 0x31);
    clock.advance(t + PERIOD_NS - 1, true);
    const early = p.take().length;
    clock.advance(t + PERIOD_NS, true);
    const b = p.take();
    ok(p.format?.name === name && early === 0 && b.length === 1 && b[0].bytes.length === SLOT24 && b[0].rate === 96000 && b[0].width === 3 && same(b[0].bytes, big.subarray(0, SLOT24)),
      `the 24-bit template ${name}: 2304 bytes in 4 ms (${p.format?.name}, ${early} early, ${b.map((x) => [x.bytes.length, x.rate, x.width])})`);
  }
  wr(CTRL, 0x11); wr(TX_STATUS, 0x3f); wr(TX_CTRL, FMT30 | 4); wr(TX_STATUS, ARM[0]);
  ok(throwsAs(() => wr(CTRL, 0x31), BUS), 'the 24-bit +0x04 with the 16-bit +0x30 is a bus error');
  wr(TX_FMT_A, FMT04); wr(TX_STATUS, 0x3f);
  wr(CTRL, 0x11);
  p.scaWrite(0x08, 0x3e0, 4, false); p.scaWrite(0x3b0, 1, 4, false);
  ok(p.scaRead(0x08, 4, false) === 0x3e0 && p.scaRead(0x3b0, 4, false) === 1 && !intc.line[BOARD.audio.sca_irq], 'the SCA page keeps its init\'s writes; its IRQ stays low');
}

// the driver's seven presets of the SCA: [number, the formats of input 1, input 2 and the output, the matrix's words
// that are not 0] (E143 0x60dbf368 on, D; presetSession reads them from the image)
const one = 0x02000200, half = 0x01000100;
const words = (...at) => { const w = []; for (const [i, g] of at) w[i] = g; return w; };
const PRESETS = [[1, [0x111, 0x100, 0x111], words([0, one], [5, one])], [2, [0x121, 0x100, 0x121], words([0, one], [5, one])], [3, [0x110, 0x100, 0x111], words([0, one], [4, one])],
  [4, [0x111, 0x100, 0x110], words([0, half], [1, half])], [5, [0x111, 0x111, 0x111], words([0, half], [2, half], [5, half], [7, half])],
  [6, [0x111, 0x111, 0x110], words([0, half], [2, half])], [7, [0x110, 0x110, 0x110], words([0, half], [2, half])]];

// the SCA (A-SCA-1): the words of the driver's templates (0x60dbf368 on) that decide it, as 0x50aab688
// writes them, then the run's in the driver's order (0x50aabd6a, 0x50aabcfe)
function scaTests(ok) {
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, audio: true });
  const { audio: p, intc, clock } = m.devices, line = () => intc.line[BOARD.audio.sca_irq] === 1;
  const wr = (o, v) => p.scaWrite(o, v, 4, false), rd = (o) => p.scaRead(o, 4, false);
  const FROM = 0xA4100000, TO = 0xA4200000, LEN = 768, src = Uint8Array.from({ length: LEN }, (_, i) => (i * 13 + 5) & 255), blank = new Uint8Array(LEN).fill(0xee);
  const at = (a) => { const b = new Uint8Array(LEN); p.bus.read(a, b); return b; };
  const same = (x, y) => x.every((v, i) => v === y[i]);
  const setup = (fmt, more = []) => {
    m.dbgWrite(FROM, src); m.dbgWrite(TO, blank);
    for (const [o, v] of [[0x14, 0], [0x40, fmt], [0x5c, 0x100], [0x68, 0], [0x78, fmt], [0x244, 0x4000], [0x2cc, 0], [SCA_SRC, FROM >>> 4], [SCA_DST, TO >>> 4],
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [SCA_MATRIX + 4 * i, i === 0 || i === 5 ? 0x02000200 : 0]), ...[SCA_LEN, ...SCA_OUT_LENS].map((l) => [l, LEN]), ...more]) wr(o, v);
    wr(SCA_START, rd(SCA_START) | 1); wr(0x00, 0); wr(0x3b0, 0); wr(0x3b4, 0); wr(SCA_START, 1); wr(0x344, 1);
  };
  wr(SCA_IE, 0x3e0);
  for (const fmt of [0x111, 0x121]) {
    setup(fmt);
    ok(p.scaRun === null && !p.busy(), `SCA 0x${fmt.toString(16)}: +0xa0 alone starts nothing`);
    wr(SCA_GO, 1);
    const end = p.scaRun?.end;
    ok(end > clock.t && p.busy() && rd(SCA_STATUS) === 0 && same(at(TO), blank), `SCA 0x${fmt.toString(16)}: +0x0c = 1 starts the run, nothing written yet`);
    clock.advance(end, false);
    ok(same(at(TO), src) && rd(SCA_STATUS) === SCA_DONE && line() && !p.busy(), `SCA 0x${fmt.toString(16)}: at its end the source's bytes are at the destination, status bit 5 and IRQ 45 (0x${rd(SCA_STATUS).toString(16)})`);
    wr(SCA_STATUS, rd(SCA_STATUS));
    ok(rd(SCA_STATUS) === 0 && !line(), `SCA 0x${fmt.toString(16)}: the handler's write clears both`);
  }
  // the driver's seven presets on samples made here: the output against the same sums over arrays of numbers. Input 2
  // is another ramp; the last frames are the extremes, where a mix of two full-scale sounds stays inside the range
  const FROM2 = 0xA4300000, N = 192;
  const wave = (n, width, k) => { const top = 2 ** (8 * width - 1); return Array.from({ length: n }, (_, i) => (i >= n - 4 ? [top - 1, top - 1, -top, -top][i - n + 4] : ((i * k * 7919 + 13) % (2 * top)) - top)); };
  const pack = (xs, width) => Uint8Array.from(xs.flatMap((v) => Array.from({ length: width }, (_, n) => v >> 8 * n & 255)));
  const run = (n, f, words, two, more = []) => {
    const width = f[0] >> 4 & 15 ? (f[0] & 0x20 ? 3 : 2) : 0, ch = f.map((v) => (v === 0x100 ? 0 : 1 + (v & 1)));
    const a = wave(N * ch[0], width, 1), b = wave(N * ch[1], width, 3), len = ch.map((c) => c * N * width);
    const m1 = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [SCA_MATRIX + 4 * i, words[i] ?? 0]);
    setup(f[0], [[0x5c, f[1]], [0x78, f[2]], [0x2cc, two ? 0x4000 : 0], [SCA_LEN, len[0]], [SCA_LEN2, len[1]], [SCA_SRC2, two ? FROM2 >>> 4 : 0], ...SCA_OUT_LENS.map((l) => [l, len[2]]), ...m1, ...more]);
    m.dbgWrite(FROM, pack(a, width)); if (two) m.dbgWrite(FROM2, pack(b, width));
    m.dbgWrite(TO, new Uint8Array(len[2] + 16).fill(0xee));
    wr(SCA_GO, 1);
    const ns = p.scaRun.end - clock.t;
    clock.advance(p.scaRun.end, false);
    wr(SCA_STATUS, rd(SCA_STATUS));
    const got = new Uint8Array(len[2] + 16), src = [0, 1, 2, 3].map((k) => (i) => (k < 2 ? a[i * ch[0] + k] : b[i * ch[1] + k - 2]));
    p.bus.read(TO, got);
    const want = pack(Array.from({ length: N * ch[2] }, (_, o) => { let v = 0; for (let k = 0; k < 4; k++) { const g = words[4 * (o % ch[2]) + k] ?? 0; if (g) v += (g & 0xffff) * src[k](Math.floor(o / ch[2])); } return Math.floor((v + 256) / 512); }), width);
    return { ok: same(want, got.subarray(0, len[2])) && got.subarray(len[2]).every((v) => v === 0xee), ns, longest: Math.max(...len) };
  };
  for (const [n, f, w] of PRESETS) {
    const g = run(n, f, w, f[1] !== 0x100);
    ok(g.ok && g.ns === g.longest * 10, `SCA preset ${n}: the output is the matrix's sums, and nothing past its length: ${JSON.stringify(g)}`);
  }
  ok(run(0, [0x111, 0x111, 0x111], words([0, one], [2, one], [5, one], [7, one]), true).ok === false, 'SCA, control: two inputs at the full gain pass the range, and the output is held at it, not wrapped');
  for (const [what, more, want] of [['a mono source of the stereo length', [[0x40, 0x110]], /lengths 768, 0, 768, 768 at 0x110, 0x100, 0x111/], ['the length of a second source that is off', [[SCA_LEN2, LEN]], /\+0x68 = 0x00000300/],
    ['a gain of two halves', [[0x170, 0x01000200]], /\+0x170 = 0x01000200: the gain's halves differ/], ['a gain of the source that is off', [[0x178, half]], /\+0x178 = 0x01000100: a gain for a channel that is not there/],
    ['a gain of a channel the output does not have', [[0x40, 0x110], [0x78, 0x110], [0x184, one]], /\+0x184 = 0x02000200: a gain for a channel/], ['a format no preset has', [[0x40, 0x101]], /the format \+0x40 = 0x00000101/],
    ['the source\'s format off', [[0x40, 0x100]], /the format \+0x40 = 0x00000100/], ['16 bits to 24', [[0x78, 0x121]], /none of the driver's presets/], ['two inputs of different formats', [[0x5c, 0x110], [0x2cc, 0x4000]], /none of the driver's presets/],
    ['two inputs with the word of one', [[0x5c, 0x111], [SCA_LEN2, LEN], [SCA_SRC2, FROM2 >>> 4]], /\+0x2cc = 0x00000000/], ['input 1\'s word away', [[0x244, 0]], /\+0x244 = 0x00000000/],
    ['two lengths', [[SCA_OUT_LENS[0], 64]], /lengths 768, 0, 64, 768/], ['a length that is not whole frames', [SCA_LEN, ...SCA_OUT_LENS].map((l) => [l, 766]), /lengths 766/], ['no length', [SCA_LEN, ...SCA_OUT_LENS].map((l) => [l, 0]), /lengths 0/],
    ['a source outside memory', [[SCA_SRC, 0x100000]], /not in memory/]]) {
    setup(0x111, more);
    const said = [], stderr = m.stderr;
    m.stderr = (x) => said.push(x);
    const threw = throwsAs(() => wr(SCA_GO, 1), BUS);
    m.stderr = stderr;
    ok(threw && want.test(said.join()) && p.scaRun === null, `SCA, ${what}: refused by name: ${said}`);
  }
}

function chipTests(ok) {
  const c = new Wm8946();
  ok(c.transfer(Uint8Array.of(0x00, 0x0a, 0x01, 0xc0), 0).length === 0 && c.regs.get(0x0a) === 0x1c0, 'a write frame {address, data} keeps the 16-bit value');
  const r = c.transfer(Uint8Array.of(0x80, 0x0a), 2);
  ok(r.length === 2 && r[0] === 0x01 && r[1] === 0xc0 && c.reads === 1, 'a read (2 + 2 bytes, bit 7 set) answers the value last written');
  ok(throwsAs(() => c.transfer(Uint8Array.of(0x80, 0x0b), 2), Wm8946Error), 'a read of a register not written is refused');
  ok(throwsAs(() => c.transfer(Uint8Array.of(0x00, 0x0a, 0x01), 0), Wm8946Error) && throwsAs(() => c.transfer(Uint8Array.of(0x00, 0x0a), 2), Wm8946Error), 'a frame of another form is refused');
  c.transfer(Uint8Array.of(0x00, 0x28, 0x00, 0x75), 0);
  ok(JSON.stringify(c.volume()) === JSON.stringify({ '0x0a': 0x1c0, '0x28': 0x75 }) && VOLUME_REGS.includes(0x47), `the volume registers written: ${JSON.stringify(c.volume())}`);
  c.tx_start(5); c.transfer(Uint8Array.of(0, 0x05, 0, 0x08), 0); c.tx_start(9);
  ok(JSON.stringify(c.starts) === JSON.stringify([{ t_ns: 5, volume: c.volume(), mute: null }, { t_ns: 9, volume: c.volume(), mute: true }]) && c.status().start === c.starts[1], `the volume registers and the mute as they stand at each TX start: ${JSON.stringify(c.starts)}`);
}

function sinkTests(ok) {
  const blocks = [];
  const port = { take: () => blocks.splice(0) };
  const block = (t, v) => ({ t_ns: t, rate: 48000, channels: 2, width: 2, bytes: new Uint8Array(new Int16Array(384).fill(v).buffer) });
  const out = new AudioOut(), hw = new AudioHw({ lab: { sim: { m: { devices: { audio: port } } } }, audio: out });
  blocks.push(block(0, 1), block(PERIOD_NS, 2), block(3 * PERIOD_NS, 3));
  hw.drain();
  const ev = out.take();
  ok(ev?.length === 2 && ev[0].t_lab_ns === 0 && ev[0].frames === 384 && ev[0].samples[0] === 1 && ev[0].samples[767] === 2 && ev[1].t_lab_ns === 3 * PERIOD_NS &&
    ev.every((e) => e.source === NATIVE_SOURCE && e.rate === 48000 && e.channels === 2), `consecutive slots merge into one event, a gap starts another: ${JSON.stringify(ev?.map((e) => [e.t_lab_ns, e.frames]))}`);
  const quiet = new AudioHw({ lab: { sim: { m: { devices: { audio: port } } } }, audio: null });
  blocks.push(block(0, 1));
  quiet.drain();
  ok(quiet.unplayed === 192 && quiet.events === 0, 'without an audio output nothing is emitted, the frames are counted');
  blocks.push({ t_ns: 0, rate: 96000, channels: 2, width: 3, bytes: Uint8Array.of(0xff, 0x34, 0x12, 0x01, 0x00, 0x80, 0x80, 0xff, 0xff, 0x00, 0xff, 0x7f) });
  hw.drain();
  const e24 = out.take();
  ok(e24?.length === 1 && e24[0].rate === 96000 && e24[0].frames === 2 && JSON.stringify([...e24[0].samples]) === '[4660,-32768,-1,32767]', `a 24-bit slot goes out as its samples' upper 16 bits: ${JSON.stringify(e24?.map((e) => [e.rate, e.frames, [...e.samples]]))}`);
}

// RX (A-AUDIO-2): the RX open's words, a start, the slots recorded as silence, the ISR's write-back and re-arm
function rxTests(ok) {
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, audio: true });
  const { audio: p, intc, clock } = m.devices, irq = BOARD.audio.irq;
  const rd = (o, w = 4) => p.read(o, w, false), wr = (o, v, w = 4) => p.write(o, v, w, false);
  const line = () => intc.line[irq] === 1;
  const A = 0xA4200000, B = A + SLOT, C = A + 2 * SLOT;
  const mark = () => m.dbgWrite(A, new Uint8Array(3 * SLOT).fill(0x5a));
  const silent = (at) => m.dbgRead(at, SLOT).every((v) => v === 0), held = (at) => m.dbgRead(at, SLOT).every((v) => v === 0x5a);
  mark();
  wr(RX_IE, 0xf); wr(TX_IE, 0x38);
  // the RX open 0x50aa9472: the configuration, the slots, 0x300
  wr(RX_FMT_A, RFMT04); wr(RX_CTRL, RFMT0C);
  wr(RX_ADDR[0], A >>> 4); wr(RX_ADDR[1], B >>> 4); wr(RX_LEN[0], SLOT); wr(RX_LEN[1], SLOT); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
  ok(rd(RX_CTRL) === RFMT0C && rd(RX_ADDR[1]) === B >>> 4 && rd(RX_LEN[0]) === SLOT && p.rxArmed[0]?.addr === A && p.rxArmed[1]?.addr === B && rd(RX_STATUS) === 0 && !line(),
    'the RX open\'s words are kept and 0x300 arms both RX slots, nothing raised');
  ok(throwsAs(() => wr(CTRL, 0x41), BUS), 'an RX start without the port enabled is a bus error');
  // the RX start 0x50aa8ea8: the port enable, RX enable, RX run
  wr(CTRL, 0x11); wr(RX_STATUS, 0x01000000); wr(RX_CTRL, RFMT0C | 4);
  ok(rd(RX_STATUS) === 0x01000000 && !line(), 'the port enable\'s bit 24 is kept and RX enable raises nothing');
  const t0 = clock.t;
  wr(CTRL, 0x51);
  ok(p.recording?.slot === 0 && p.recording.t0 === t0 && p.rxFormat?.rate === 48000 && p.rxFormat.channels === 2 && held(A), 'an RX start records slot A at once, 48 kHz 16-bit stereo; memory not yet written');
  clock.advance(t0 + PERIOD_NS - 1, true);
  ok(rd(RX_STATUS) === 0x01000000 && held(A), 'nothing before 4 ms of lab time');
  clock.advance(t0 + PERIOD_NS, true);
  const st1 = rd(RX_STATUS);
  ok(st1 === (0x01000000 | R_DONE[0]) && line() && silent(A) && held(B) && p.recording?.slot === 1,
    `slot A ends after 4 ms: its bytes written as silence, done bit 0 (0x${st1.toString(16)}), IRQ 43 high, slot B recording`);
  // the ISR: write back the status read with 0x300 masked out, then the period callback re-arms slot A (at C)
  wr(RX_STATUS, st1 & ~0x300); wr(RX_ADDR[0], C >>> 4); wr(RX_LEN[0], SLOT); wr(RX_STATUS, RX_ARM[0]);
  ok(!line() && rd(RX_STATUS) === 0 && p.rxArmed[0]?.addr === C, 'the ISR\'s write-back clears the done bit, the re-arm reloads slot A (bit 24 taken by the last write, as storage)');
  clock.advance(t0 + 2 * PERIOD_NS, true);
  const st2 = rd(RX_STATUS);
  ok(st2 === R_DONE[1] && line() && silent(B) && held(C) && p.recording?.slot === 0, `slot B ends 4 ms later (0x${st2.toString(16)}), the re-armed slot A recording`);
  // H-CPU0SERVE's question (rxDue): B's interrupt waits and no slot is armed after A, so within the last 2 ms it is due
  const due = [p.rxDue(2e6)];
  clock.advance(t0 + 2.75 * PERIOD_NS, true); due.push(p.rxDue(2e6));
  p.rxStatus = 0x01000000; due.push(p.rxDue(2e6)); p.rxStatus = st2;
  p.rxArmed[1] = { addr: B, len: SLOT }; due.push(p.rxDue(2e6)); p.rxArmed[1] = null;
  ok(String(due) === 'false,true,false,false', `an overrun is due in the slot's last 2 ms with a done bit not taken and no slot armed, not before, without the bit or with a slot armed (${due})`);
  clock.advance(t0 + 3 * PERIOD_NS, true);      // B's interrupt not taken: late; slot B not armed: an overrun
  ok(p.rxStats.late === 0 && p.rxStats.overruns === 1 && p.recording === null && silent(C) && rd(RX_STATUS) === (R_DONE[0] | R_DONE[1]),
    `an end with the other slot not armed is an overrun and recording stops: ${JSON.stringify(p.rxStats)}`);
  clock.advance(t0 + 5 * PERIOD_NS, true);
  ok(p.rxStats.slots === 3 && p.rxStats.irqs === 3, 'nothing more after the overrun');
  // RX run cleared: the slot being recorded ends at once, nothing written; a late end counted
  wr(RX_STATUS, 0xf); wr(CTRL, 0x11); mark();
  wr(RX_ADDR[0], A >>> 4); wr(RX_ADDR[1], B >>> 4); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
  const t3 = clock.t;
  wr(CTRL, 0x51);
  clock.advance(t3 + PERIOD_NS, true);
  wr(RX_ADDR[0], C >>> 4); wr(RX_STATUS, RX_ARM[0]);    // re-armed, the done bit not cleared
  clock.advance(t3 + 2 * PERIOD_NS, true);
  clock.advance(t3 + 3 * PERIOD_NS, true);              // slot A (at C) ends with its done bit still set
  ok(p.rxStats.late === 1, `an RX end whose last interrupt was not taken counts as late: ${JSON.stringify(p.rxStats)}`);
  wr(RX_STATUS, 0xf); wr(RX_ADDR[1], B >>> 4); wr(RX_STATUS, RX_ARM[1]); mark();
  clock.advance(t3 + 3 * PERIOD_NS + PERIOD_NS / 2, true);
  const stops = p.rxStats.stops;
  wr(CTRL, 0x11);
  clock.advance(t3 + 6 * PERIOD_NS, true);
  ok(p.recording === null && p.rxStats.stops === stops + 1 && held(B) && rd(RX_STATUS) === 0 && !line(), 'RX run cleared ends the slot being recorded at once: nothing written, no interrupt');
  // A-AUDIO-3: RX enable cleared while slot A records reads 1 to its end, which writes the slot and starts no other
  mark();
  wr(RX_ADDR[0], A >>> 4); wr(RX_ADDR[1], B >>> 4); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
  const th = clock.t, sh = { ...p.rxStats };
  wr(CTRL, 0x51); wr(RX_CTRL, RFMT0C);
  const kept = [rd(RX_CTRL) & 4];
  ok(throwsAs(() => wr(RX_CTRL, RFMT0C | 4), BUS), 'RX enable set again while its clear waits for the slot\'s end is a bus error');
  clock.advance(th + PERIOD_NS, true); kept.push(rd(RX_CTRL) & 4, rd(RX_STATUS) & 0xf);
  clock.advance(th + 3 * PERIOD_NS, true);
  ok(kept.join() === [4, 0, R_DONE[0]].join() && silent(A) && held(B) && p.recording === null && p.rxStats.slots === sh.slots + 1 && p.rxStats.overruns === sh.overruns,
    `A-AUDIO-3: RX enable cleared while a slot records reads 1 until its end, and slot B does not start: ${kept}, ${JSON.stringify(p.rxStats)}`);
  wr(CTRL, 0x11); wr(RX_STATUS, 0xf); wr(RX_CTRL, RFMT0C | 4);
  // TX and RX together: each its own slots and status
  mark();
  const T = 0xA4300000;
  m.dbgWrite(T, new Uint8Array(2 * SLOT).fill(7));
  wr(TX_FMT_A, FMT04 | RFMT04); wr(TX_CTRL, FMT30); wr(TX_ADDR[0], T >>> 4); wr(TX_ADDR[1], (T + SLOT) >>> 4); wr(TX_LEN[0], SLOT); wr(TX_LEN[1], SLOT);
  wr(TX_STATUS, ARM[0] | ARM[1]); wr(TX_CTRL, FMT30 | 4); wr(TX_STATUS, S_READY);
  wr(RX_ADDR[0], A >>> 4); wr(RX_ADDR[1], B >>> 4); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
  const t4 = clock.t;
  wr(CTRL, 0x71);
  clock.advance(t4 + PERIOD_NS, true);
  const blocks = p.take();
  ok(rd(TX_STATUS) === (S_DONE[0] | S_SLOT) && rd(RX_STATUS) === R_DONE[0] && silent(A) && blocks.length === 1 && blocks[0].bytes.every((v) => v === 7),
    `TX and RX run together: TX status 0x${rd(TX_STATUS).toString(16)}, RX status 0x${rd(RX_STATUS).toString(16)}, the played slot's bytes are TX's own`);
  wr(TX_STATUS, 0x3f); wr(RX_STATUS, 0xf); wr(CTRL, 0x11); wr(TX_CTRL, 0);
  clock.advance(t4 + 3 * PERIOD_NS, true); p.take(); wr(TX_STATUS, 0x3f); wr(RX_STATUS, 0xf);
  // refusals
  wr(RX_ADDR[0], A >>> 4); wr(RX_ADDR[1], B >>> 4); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
  wr(RX_CTRL, 0x20 | 4);
  ok(throwsAs(() => wr(CTRL, 0x51), BUS), 'an RX start with another RX configuration (+0x0c bits 3..6) is a bus error');
  for (const [f04, f0c, what] of [[RFMT04_24, RFMT0C, 'the 24-bit +0x04 with the 16-bit +0x0c'], [RFMT04, RFMT0C_24, 'the 16-bit +0x04 with the 24-bit +0x0c'], [0x2200201f, RFMT0C, '+0x04 bits 25..29 = 0x11']]) {
    wr(RX_FMT_A, f04); wr(RX_CTRL, f0c | 4);
    ok(throwsAs(() => wr(CTRL, 0x51), BUS), `an RX start with ${what} is a bus error`);
  }
  // the 24-bit template 0x60dbf34c: 96 kHz, 3 bytes a sample, the driver's 2304-byte period in 4 ms
  m.dbgWrite(A, new Uint8Array(2 * SLOT24).fill(0x5a));
  wr(RX_FMT_A, RFMT04_24); wr(RX_CTRL, RFMT0C_24 | 4); wr(RX_ADDR[1], (A + SLOT24) >>> 4); wr(RX_LEN[0], SLOT24); wr(RX_LEN[1], SLOT24); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
  const t5 = clock.t;
  wr(CTRL, 0x51);
  clock.advance(t5 + PERIOD_NS - 1, true);
  const early = rd(RX_STATUS);
  clock.advance(t5 + PERIOD_NS, true);
  ok(p.rxFormat?.rate === 96000 && p.rxFormat.bytes === 3 && early === 0 && rd(RX_STATUS) === R_DONE[0] && m.dbgRead(A, SLOT24).every((v) => v === 0) && m.dbgRead(A + SLOT24, SLOT24).every((v) => v === 0x5a),
    `the 24-bit RX template records 2304 bytes in 4 ms (${p.rxFormat?.name}, status 0x${early.toString(16)} then 0x${rd(RX_STATUS).toString(16)})`);
  wr(CTRL, 0x11); wr(RX_STATUS, 0xf); wr(RX_FMT_A, RFMT04); wr(RX_CTRL, RFMT0C | 4); wr(RX_ADDR[1], B >>> 4); wr(RX_LEN[0], SLOT); wr(RX_LEN[1], SLOT);
  for (const [what, fn] of [['an RX arm outside memory', () => { wr(RX_ADDR[0], 0x09000000); wr(RX_STATUS, RX_ARM[0]); }], ['another +0x20 bit', () => wr(RX_STATUS, 0x10)],
    ['a halfword +0x20 write', () => wr(RX_STATUS, 0, 2)]]) ok(throwsAs(fn, BUS), `${what} is a bus error`);
}

// S-SOUNDIN (docs/hle-gaps/4.5.md 4.5.6): the source's samples in the RX slots, both formats, and its refusals
function soundTests(ok) {
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, audio: true });
  const { audio: p, clock } = m.devices, wr = (o, v) => p.write(o, v, 4, false), A = 0xA4200000;
  const setup = (f04, f0c, len) => {
    wr(CTRL, 0x11); wr(RX_STATUS, 0xf); wr(RX_FMT_A, f04); wr(RX_CTRL, f0c | 4);
    [0, 1].forEach((s) => { wr(RX_ADDR[s], (A + s * len) >>> 4); wr(RX_LEN[s], len); });
    wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
    const t0 = clock.t;
    wr(CTRL, 0x51);
    for (const n of [1, 2]) clock.advance(t0 + n * PERIOD_NS, true);
    return t0;
  };
  // the two slots' samples of a channel, as fractions of full scale
  const channel = (ch, len, width) => {
    const b = m.dbgRead(A, 2 * len), out = [];
    for (let at = ch * width; at < b.length; at += 2 * width) { let v = 0; for (let k = 0; k < width; k++) v |= b[at + k] << (8 * k); out.push((v << (32 - 8 * width) >> (32 - 8 * width)) / (2 ** (8 * width - 1) - 1)); }
    return out;
  };
  // the amplitude of a tone at hz over whole periods (a single-bin transform)
  const at = (x, hz, rate) => { let c = 0, s = 0; x.forEach((v, i) => { c += v * Math.cos(2 * Math.PI * hz * i / rate); s += v * Math.sin(2 * Math.PI * hz * i / rate); }); return 2 * Math.hypot(c, s) / x.length; };
  const db = (v) => 20 * Math.log10(v);
  clock.advance(1234567, true);                       // a start at a lab time that is no slot's multiple
  for (const [f04, f0c, len, width, rate, tag] of [[RFMT04, RFMT0C, SLOT, 2, 48000, '16-bit 48 kHz'], [RFMT04_24, RFMT0C_24, SLOT24, 3, 96000, '24-bit 96 kHz']]) {
    p.sound = new SoundIn({ tone: [1000, 2000], level: [-12, -30] });
    const t0 = setup(f04, f0c, len), l = channel(0, len, width), r = channel(1, len, width);
    ok(Math.abs(db(at(l, 1000, rate)) + 12) < 0.05 && Math.abs(db(at(r, 2000, rate)) + 30) < 0.05 && at(l, 2000, rate) < 1e-3 && at(r, 1000, rate) < 1e-3,
      `${tag}: 1 kHz at ${db(at(l, 1000, rate)).toFixed(2)} dB left, 2 kHz at ${db(at(r, 2000, rate)).toFixed(2)} dB right, neither in the other`);
    const want = l.map((_, i) => 10 ** (-12 / 20) * Math.sin(2 * Math.PI * 1000 * (t0 / 1e9 + i / rate))), off = Math.max(...l.map((v, i) => Math.abs(v - want[i])));
    ok(off < 1.1 / 2 ** (8 * width - 1) + 1e-6, `${tag}: each sample is the sine at its own lab time, over the slots' join too (off by ${off} at most)`);
    p.sound = new SoundIn({ tone: 1000, level: [null, 0] });
    setup(f04, f0c, len);
    const full = channel(1, len, width);
    ok(channel(0, len, width).every((v) => v === 0) && Math.max(...full) <= 1 && Math.max(...full) > 0.99, `${tag}: a level null is a silent channel, 0 dB reaches full scale and no more (${Math.max(...full)})`);
    for (const none of [null, new SoundIn(null)]) {
      p.sound = none; m.dbgWrite(A, new Uint8Array(2 * len).fill(0x5a));
      setup(f04, f0c, len);
      ok(m.dbgRead(A, 2 * len).every((v) => v === 0), `control, ${tag}: ${none === null ? 'no source' : 'the source off'}: silence`);
    }
  }
  const bad = [[undefined, /null \(silence\)/], [{ hz: 1 }, /hz: the fields are/], [{ tone: 5 }, /20\.\.20000 Hz/], [{ tone: NaN }, /Hz/], [{ tone: [1000] }, /\[left, right\]/], [{ level: 1 }, /-96\.\.0 dB/], [{ level: '-3' }, /dB/]];
  for (const [src, re] of bad) { let e = null; try { soundSource(src); } catch (x) { e = x; } ok(e instanceof RangeError && re.test(e.message), `a source ${JSON.stringify(src)} is refused: ${e?.message}`); }
  ok(JSON.stringify(soundSource({})) === '{"tone":[1000,1000],"level":[-20,-20]}', `the defaults: ${JSON.stringify(soundSource({}))}`);
}

// A slot whose length is not whole frames, TX and RX: refused at a CPU access (the start, for either slot armed by then;
// the arm, while the port runs), never at the slot's turn, which comes on the lab clock while the CPU runs other code.
// A loop at 0xa3000000 runs under machine time while the port plays or records
function frameTests(ok) {
  const LOOP = 0xA3000000, MEM = 0xA4100000, BAD = SLOT + 2;
  for (const tx of [true, false]) {
    const k = tx ? 'TX' : 'RX', [ADDR, LEN, ARMS, STATUS, DONE, RUN] = tx ? [TX_ADDR, TX_LEN, ARM, TX_STATUS, S_DONE, 0x31] : [RX_ADDR, RX_LEN, RX_ARM, RX_STATUS, R_DONE, 0x51];
    const setup = (lenA, lenB) => {
      const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, audio: true, time: { nsPerInsn: 2 } }), err = [];
      m.stderr = (s) => err.push(s);
      m.dbgWrite(LOOP, Uint8Array.of(0x40, 0xca, 0xff));           // inc d0; bra back
      const r = m.getRegs(); r[9] = LOOP; r[15] = 0; m.setRegs(r);
      const p = m.devices.audio, wr = (o, v) => p.write(o, v, 4, false);
      wr(TX_FMT_A, tx ? FMT04 : RFMT04);
      const arm = (s, len) => { wr(ADDR[s], (MEM + s * 0x1000) >>> 4); wr(LEN[s], len); wr(STATUS, ARMS[s]); };
      arm(0, lenA); arm(1, lenB);
      wr(CTRL, 0x11); wr(tx ? TX_CTRL : RX_CTRL, 0x44);
      return { m, p, wr, arm, err, start: () => wr(CTRL, RUN), slot: () => (tx ? p.playing : p.recording)?.slot ?? null };
    };
    for (const [a, b, name] of [[BAD, SLOT, 'A'], [SLOT, BAD, 'B']]) {
      const { p, err, start, slot } = setup(a, b);
      ok(throwsAs(start, BUS) && slot() === null && (p.read(CTRL, 4, false) & 0x60) === 0 && (tx ? p.stats : p.rxStats).starts === 0 && err.some((l) => l.includes(`slot ${name} of ${BAD} bytes`)),
        `${k}: a start with slot ${name} of ${BAD} bytes is a bus error and starts nothing: ${err.join(' | ')}`);
    }
    // the control: whole frames; both slots run out under the CPU's loop, then a re-arm while the port runs
    const { m, p, arm, start, slot } = setup(SLOT, SLOT);
    start();
    let thrown = null;
    try { m.cont({ budget: 2100000 }); } catch (e) { thrown = e; }   // 4.2 ms: slot B's turn
    ok(thrown === null && slot() === 1, `${k}: with whole frames slot B's turn comes under the CPU's loop (${thrown ?? `slot ${slot()}`})`);
    const st = p.read(STATUS, 4, false);
    ok(throwsAs(() => arm(0, BAD), BUS) && (tx ? p.armed : p.rxArmed)[0] === null && p.read(STATUS, 4, false) === st && (st & DONE[0]) !== 0, `${k}: an arm of ${BAD} bytes while the port runs is a bus error and arms nothing`);
    arm(0, SLOT);
    ok((tx ? p.armed : p.rxArmed)[0]?.len === SLOT, `${k}: an arm of whole frames while the port runs is taken`);
  }
}

// H-AUDTIME on a machine's port with a lab stand-in around it: the ISR the firmware attaches stands as one that clears
// the status and re-arms the finished slot
function timeTests(ok) {
  const RING = 0xA4100000, PERIODS = 8;
  const setup = () => {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, audio: true });
    const { audio: p, clock } = m.devices, wr = (o, v) => p.write(o, v, 4, false);
    let idx = 2;
    const isr = { runs: 0 };
    const handler = () => {
      const st = p.read(TX_STATUS, 4, false);
      wr(TX_STATUS, st & 0x3f);
      if (!(st & S_SLOT)) return;
      const slot = st & S_DONE[0] ? 0 : 1;
      wr(TX_ADDR[slot], (RING + (idx++ % PERIODS) * SLOT) >>> 4); wr(TX_LEN[slot], SLOT); wr(TX_STATUS, ARM[slot]);
      isr.runs += 1;
    };
    const kernel = { levels: new Map(), add_source: (irq, level) => { kernel.levels.set(irq, level); }, deliver: () => { if (kernel.levels.get(BOARD.audio.irq)?.() ?? p.pending()) handler(); } };
    const ch = { running: true, line_ns: 16700, length: 1000, frame_start: 0 };
    const lab = { sim: { m }, kernel, time_log: [], vsync_frames: new Map(), lab_time: () => clock.t, run_to_event: (limit) => clock.advance(limit, true),
      advance: (ns) => { clock.advance(clock.t + ns, false); kernel.deliver(); }, run_to_frame: () => clock.advance(ch.frame_start + ch.length * ch.line_ns, false),
      vsc: { channel: () => ch, time: () => clock.t } };
    wr(TX_IE, 0x38); wr(TX_FMT_A, FMT04); wr(TX_CTRL, FMT30);
    wr(TX_ADDR[0], RING >>> 4); wr(TX_ADDR[1], (RING + SLOT) >>> 4); wr(TX_LEN[0], SLOT); wr(TX_LEN[1], SLOT); wr(TX_STATUS, ARM[0] | ARM[1]);
    wr(CTRL, 0x11); wr(TX_CTRL, FMT30 | 4); wr(TX_STATUS, S_READY);
    return { m, p, clock, lab, ch, isr, start: () => { wr(CTRL, 0x31); ch.frame_start = clock.t; } };
  };
  {
    const { p, lab, isr } = setup(), hw = new AudioHw({ lab, audio: null });
    hw.time_steps();
    lab.advance(1000000, 'idle');
    ok(hw.steps === 0 && isr.runs === 0, 'H-AUDTIME: with the port idle a time jump is the lab\'s own');
  }
  {
    const { p, lab, isr, start } = setup(), hw = new AudioHw({ lab, audio: null });
    hw.time_steps();
    start();
    lab.run_to_frame(0, 'vsync');
    ok(isr.runs === 4 && p.stats.underruns === 0 && p.playing !== null && hw.steps === 1 && lab.vsync_frames.get(0) === 1,
      `H-AUDTIME: a 16.7 ms vsync jump while the port plays delivers one IRQ 43 per slot end: ${isr.runs} runs, ${JSON.stringify(p.stats)}`);
    lab.advance(20000000, 'sleep');
    ok(isr.runs === 9 && p.stats.underruns === 0 && hw.steps === 2, `H-AUDTIME: a 20 ms sleep's jump too: ${isr.runs} runs, underruns ${p.stats.underruns}`);
  }
  {
    const { p, lab, isr, start } = setup();
    start();
    lab.run_to_frame(0, 'vsync');
    ok(isr.runs === 0 && p.stats.underruns === 1, `without H-AUDTIME the same jump passes two slot ends with no interrupt and the port underruns: ${JSON.stringify(p.stats)}`);
  }
  // the port only recording (the mode dial's Movie): H-AUDTIME steps the jump and the RX re-arm keeps pace
  const rxSetup = () => {
    const { m, p, clock, lab, ch } = setup(), wr = (o, v) => p.write(o, v, 4, false);
    let idx = 2;
    const isr = { runs: 0 };
    const handler = () => {
      const st = p.read(RX_STATUS, 4, false);
      wr(RX_STATUS, st & ~0x300);
      for (const slot of [0, 1]) {
        if (!(st & R_DONE[slot])) continue;
        wr(RX_ADDR[slot], (RING + (idx++ % PERIODS) * SLOT) >>> 4); wr(RX_LEN[slot], SLOT); wr(RX_STATUS, RX_ARM[slot]);
        isr.runs += 1;
      }
    };
    lab.kernel.deliver = () => { if (lab.kernel.level?.() ?? p.pending()) handler(); };
    wr(RX_IE, 0xf); wr(RX_FMT_A, RFMT04); wr(RX_CTRL, RFMT0C | 4);
    wr(RX_ADDR[0], RING >>> 4); wr(RX_ADDR[1], (RING + SLOT) >>> 4); wr(RX_LEN[0], SLOT); wr(RX_LEN[1], SLOT); wr(RX_STATUS, RX_ARM[0] | RX_ARM[1]);
    return { p, lab, isr, start: () => { wr(CTRL, 0x51); ch.frame_start = clock.t; } };
  };
  {
    const { p, lab, isr, start } = rxSetup(), hw = new AudioHw({ lab, audio: null });
    hw.time_steps();
    start();
    lab.run_to_frame(0, 'vsync');
    ok(isr.runs === 4 && p.rxStats.overruns === 0 && p.recording !== null && p.playing === null && hw.steps === 1,
      `H-AUDTIME: a vsync jump while the port only records delivers one IRQ 43 per RX slot end: ${isr.runs} runs, ${JSON.stringify(p.rxStats)}`);
  }
  {
    const { p, lab, isr, start } = rxSetup();
    start();
    lab.run_to_frame(0, 'vsync');
    ok(isr.runs === 0 && p.rxStats.overruns === 1 && p.recording === null, `without H-AUDTIME the same jump overruns RX: ${JSON.stringify(p.rxStats)}`);
  }
}

export function audioHwUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  for (const t of [portTests, scaTests, rxTests, frameTests, soundTests, chipTests, sinkTests, timeTests]) {
    try { t(ok); } catch (e) { bad.push(`${t.name} threw: ${e.stack}`); }
  }
  return { checks, bad };
}

// ---- the firmware test
const OPEN = 0x50AA9715, CLOSE = 0x50AA9795, SYNC_SEND = 0x5002E39D, EXEC_QUEUE = 0x600431D4, DESC = 0xA32DB094, DESC_POST = 0xA32DB0F4, OPEN_REC = 0xA32DB164;
// aud_seq_play's play slots (0x50aac434: two of 172 bytes, +0 in use) and their count (0x50aac591 adds one, cmd 0x49's
// 0x50aac823 takes one off), D
const SLOTS = 0x62AF27E0, SLOT_SIZE = 172, SLOTS_USED = 0x62AF27D4;
const WAV_AT = 0xA4000040;                 // UI_OUT's sound buffer 0xa4000000 (D), the data chunk at +0x6c: not 128-aligned
const SEQ = { 0x50AAC292: 'aud_seq_play', 0x50AAC5A2: 'play start', 0x50AA8D9B: 'TX open', 0x50AAD28A: 'flag 0xed', 0x50AA8E9A: 'TX start' };
const DTQ_POST = 0x50A644AE, COPY_MEMCPY = 0x50AA7439, GAIN = 0x50AA8A63, ISR = 0x50AA90E2, PERIOD_CB = 0x50AAD2A0, COPY_CMD3 = 0x50AA79E6;
// the period callback's post_end (it calls the descriptor's +68, 0x50aad55d) and a bare `retf` for that +68 to name, D
const POST_END = 0x50AAD55D, RETF = 0x50AA95AD;

// a 96 kHz 24-bit stereo WAV of `frames` frames, and its samples' upper 16 bits
function labWav24(frames) {
  const data = new Uint8Array(frames * 6), pcm = new Int16Array(frames * 2);
  for (let i = 0; i < 2 * frames; i++) { const v = Math.round(2000000 * Math.sin(2 * Math.PI * (i & 1 ? 1500 : 1000) * (i >> 1) / 96000)); data[3 * i] = v; data[3 * i + 1] = v >> 8; data[3 * i + 2] = v >> 16; pcm[i] = v >> 8; }
  const wav = new Uint8Array(44 + data.length), dv = new DataView(wav.buffer);
  wav.set(labWav(0).wav); wav.set(data, 44);
  dv.setUint32(4, 36 + data.length, true); dv.setUint32(24, 96000, true); dv.setUint32(28, 96000 * 6, true); dv.setUint16(32, 6, true); dv.setUint16(34, 24, true); dv.setUint32(40, data.length, true);
  return { wav, pcm };
}
// a 48 kHz 16-bit stereo WAV of `frames` frames: two tones, lab-made
export function labWav(frames) {
  const pcm = new Int16Array(frames * 2);
  for (let i = 0; i < frames; i++) { pcm[2 * i] = Math.round(8000 * Math.sin(2 * Math.PI * 1000 * i / 48000)); pcm[2 * i + 1] = Math.round(4000 * Math.sin(2 * Math.PI * 1500 * i / 48000)); }
  const data = new Uint8Array(pcm.buffer), wav = new Uint8Array(44 + data.length), dv = new DataView(wav.buffer);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) wav[o + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + data.length, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, 48000, true); dv.setUint32(28, 48000 * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, data.length, true); wav.set(data, 44);
  return { wav, pcm };
}

// the port's slots as the session takes them, in front of the sound IC's gains: collect(from) joins those from the
// from'th on as 16-bit samples (of 24 bits the upper 16)
export function tapPort(port) {
  const played = [], take = port.take.bind(port);
  port.take = () => { const b = take(); played.push(...b); return b; };
  return { played, collect: (from = 0) => Int16Array.from(played.slice(from).flatMap(({ bytes, width }) =>
    Array.from({ length: bytes.length / width }, (_, i) => bytes[width * i + width - 2] | bytes[width * i + width - 1] << 8))) };
}

export async function audioHwSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const base = { rom: loadImage(), resBlock: loadBlock(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const events = [];
  const pl = new Player({ ...args, audio: 'on' }, { ...base, onAudio: (e) => events.push(...e) });
  pl.open_session();
  const s = pl.session, lab = s?.lab;
  ok(pl.phase === 'running' && s?.audio_hw, `--audio on: the session runs with the audio hardware (${pl.phase} ${pl.error?.message?.slice(0, 300) ?? ''})`);
  if (!s?.audio_hw) { pl.close_session(); return { checks, bad }; }
  const hw = s.audio_hw, st = hw.status(), sim = lab.sim, port = sim.m.devices.audio;
  const { played, collect } = tapPort(port);
  ok(lab.nk.state(st.main_tid) === 4 && JSON.stringify(st.cpu2) === JSON.stringify({ '0x2017': 'AUD_WAKEUP', '0x200e': 'AUD_LEVEL_MONITOR' }),
    `H-AUDSTART: AUD_MAIN (${st.main_tid}) waits, S-AUDCPU2 answered both CPU 2 starts: ${JSON.stringify(st.cpu2)}`);
  const attached = lab.kernel.events.filter((e) => e[0] === 'irq_attach').map((e) => e[1]);
  ok(attached.includes(`irq=${BOARD.audio.irq} level=3`) && attached.includes(`irq=${BOARD.audio.sca_irq} level=5`), `AUD_MAIN's driver init attaches IRQ 43 at level 3 and IRQ 45 at level 5: ${JSON.stringify(attached.slice(-6))}`);
  const used = pl.stand_ins_in_use();
  ok(['H-AUDSTART', 'S-WM8946', 'A-WM8946-1', 'A-AUDIO-1', 'H-AUDTIME'].every((x) => used.includes(x)) && !used.includes('S-AUDCPU2'),
    `the status lists H-AUDSTART, S-WM8946, A-WM8946-1, A-AUDIO-1 and H-AUDTIME (CPU 2 native): ${used.filter((x) => /AUD|WM89/.test(x))}`);
  // the path, observed
  const seq = [], posts = [], isr = [], periods = [];
  let copies = 0, gains = new Set(), cmd3 = 0, postEnds = 0;
  const hooked = [];
  const watch = (a, fn, name) => { if (lab.hooks.has(runtime(a))) hooked.push(name); lab.observe(a, fn, `obs-audiohw-${name}`); };
  for (const [a, name] of Object.entries(SEQ)) watch(Number(a), () => seq.push(name), name);
  watch(DTQ_POST, (l, r) => posts.push(r.d1 >>> 0), 'dtq');
  watch(COPY_MEMCPY, () => { copies += 1; }, 'memcpy');
  watch(GAIN, (l, r) => gains.add(r.d1 >>> 0), 'gain');
  watch(ISR, () => isr.push(lab.lab_time()), 'isr');
  watch(PERIOD_CB, () => periods.push(lab.lab_time()), 'period');
  watch(COPY_CMD3, () => { cmd3 += 1; }, 'cmd3');
  watch(POST_END, () => { postEnds += 1; }, 'post_end');
  ok(!hooked.length, `the test's observers replace no hook of the lab's: ${JSON.stringify(hooked)}`);
  const codec0 = st.codec.writes, waits0 = lab.display_task?.vsync_waits ?? 0;
  // UI_OUT's sound handler's sends (0x5014f7e0, D), from the lab task, with lab time running while it waits
  const FRAMES = 4800, { wav, pcm } = labWav(FRAMES);
  sim.write(WAV_AT, wav);
  const desc = new Uint8Array(96), dd = new DataView(desc.buffer);
  dd.setUint32(0, 1, true); dd.setUint32(4, WAV_AT, true); dd.setUint32(8, wav.length, true);    // wav_mode 1 (UI_OUT's init), io_adr, io_length
  dd.setUint32(68, runtime(RETF), true);                       // post_end
  sim.write(DESC, desc);
  sim.write(OPEN_REC, new Uint8Array(8));
  const timed = (fn) => {
    const prev = lab.lt.on_idle;
    lab.lt.on_idle = () => { lab.run_to_event(lab.lab_time() + 1e9); return 'again'; };
    try { return fn(); } finally { lab.lt.on_idle = prev; }
  };
  s.begin('99-audiohw AUD_EXEC');
  let player = timed(() => lab.call(OPEN, { a0: OPEN_REC, d0: 300 }, null, null, 200000)).d0 >>> 0;
  const q = sim.read(EXEC_QUEUE, 2), qid = q[0] | q[1] << 8;
  const vols = lab.alloc(new Uint8Array(new Int32Array([100, 100, 100, 0]).buffer), 16);
  const send = (cmd, fill) => {
    const m = new Uint8Array(64), md = new DataView(m.buffer);
    m[0] = cmd; fill(md);
    return timed(() => lab.call(SYNC_SEND, { d0: qid, a0: lab.alloc(m, 16), d1: 1 }, null, null, 2000000)).d0 | 0;
  };
  const rcs = [send(0x22, (md) => md.setUint32(48, vols, true)),
    send(0x41, (md) => { md.setUint32(4, player, true); md.setUint32(12, DESC, true); md.setUint32(40, DESC_POST, true); }),
    send(0x45, (md) => { md.setUint32(4, player, true); md.setUint32(12, DESC, true); md.setUint32(40, DESC_POST, true); })];
  s.settle('audiohw AUD_EXEC');
  s.end('audiohw AUD_EXEC', 'debug', [], []);
  ok(player <= 2 && rcs.every((r) => r === 0), `the player ${player} opened, the three sends answered 0: ${JSON.stringify(rcs)}`);
  ok(JSON.stringify(seq) === JSON.stringify(['aud_seq_play', 'play start', 'TX open', 'flag 0xed', 'TX start']), `aud_seq_play, the play start, the TX open, flag 0xed's callback and the TX start in order: ${JSON.stringify(seq)}`);
  ok(posts.length >= 2 && (posts[0] & 0xfff) === 1 && posts[1] === 0x80000002, `the play start posts AUD_COPY_DATA cmd 1, then 0x80000002 (the prefill): ${JSON.stringify(posts.map((x) => '0x' + x.toString(16)))}`);
  ok(port.status().running && port.status().format === 's16 stereo 48 kHz', `the port runs 48 kHz 16-bit stereo: ${JSON.stringify(port.status())}`);
  ok(hw.status().codec.writes > codec0, `the play start's sound-IC list writes the codec (${codec0} -> ${hw.status().codec.writes} writes)`);
  for (const ms of [60, 60, 100]) { s.idle_slice(lab.lab_time() + ms * 1e6); pl.publish_audio(); }
  const ps = port.status();
  const slots = periods.map((t, i) => (i ? t - periods[i - 1] : PERIOD_NS));
  ok(isr.length === periods.length + 1, `IRQ 43's handler runs once for TX ready and once per period: ${isr.length} runs, ${periods.length} periods`);
  // the slot ends every 4 ms; under machine time (the default since 2026-12-03) each callback runs as many ns after
  // its slot end as the instructions before the handler's take (X, 2026-12-03, with K-DISPVSYNC: 0 to 130 ns after
  // the first callback's place), so each callback is checked within 1 us of its slot's place, with no drift (exactly
  // on it on lab time)
  const late = periods.map((t, i) => t - periods[0] - i * PERIOD_NS);
  ok(periods.length === FRAMES / 192 && late.every((d) => Math.abs(d) < 1000), `IRQ 43 every 4 ms of lab time with a period callback each: ${periods.length} callbacks, gaps ${JSON.stringify([...new Set(slots)])}, ns from the slots' places ${JSON.stringify([Math.min(...late), Math.max(...late)])}`);
  ok(cmd3 === periods.length - 1, `one AUD_COPY_DATA cmd 3 per period but the last: ${cmd3} for ${periods.length}`);
  ok(copies === FRAMES / 192 && JSON.stringify([...gains]) === '[0]', `every period copied through the memcpy converter (${copies}), the gain stage at 0 dB (${JSON.stringify([...gains])})`);
  ok(!ps.running && ps.slots === FRAMES / 192 && ps.underruns === 0 && ps.overruns === 0 && ps.stops === 1, `the firmware stops the port at the sound's end: ${JSON.stringify(ps)}`);
  const native = events.filter((e) => e.source === NATIVE_SOURCE), got = collect(0);
  const backToBack = native.every((e, i) => !i || e.t_lab_ns === native[i - 1].t_lab_ns + Math.round(native[i - 1].frames * 1e9 / 48000));
  ok(got.length === pcm.length && got.every((v, i) => v === pcm[i]), `the WAV's samples leave the port in order and unchanged: ${got.length} of ${pcm.length}`);
  ok(native.reduce((n, e) => n + e.samples.length, 0) === pcm.length, 'and session.audio has as many, behind the sound IC\'s gains');
  ok(native.length >= 1 && backToBack && native.every((e) => e.rate === 48000 && e.channels === 2), `as back-to-back 48 kHz stereo events: ${JSON.stringify(native.map((e) => [e.t_lab_ns, e.frames]))}`);
  // with K-DISPVSYNC (the default with the DISPLAY task) the DISPLAY task's vsync waits move lab time at the kernel's
  // idle point, event by event, so this session makes no one-jump move while the port plays (X). H-AUDTIME's own step
  // is asked for at this session's end
  const waits = (lab.display_task?.vsync_waits ?? 0) - waits0;
  ok(hw.status().time_steps === 0 && waits > 0, `while the port played the DISPLAY task's waits went through the kernel's idle (K-DISPVSYNC), with no jump for H-AUDTIME: ${hw.status().time_steps} steps, ${waits} waits`);
  // the same sound twice more, each after the release UI_OUT sends when a sound's post_end (the descriptor's +68, its
  // 0x5014fc6e) has called it: its end handler 0x5014fb87, cmd 0x49 (command_play_end) and the player's close
  // 0x50aa9795. The post_end comes from the period callback's end (0x50aad3c4) at the IRQ 43 of the sound's last
  // period, one after its TX disable (A-AUDIO-3), and leaves the slot's two period indexes at -3
  const slotsUsed = () => sim.read(SLOTS_USED, 1)[0], slotFree = () => [0, 1].map((i) => sim.read(SLOTS + i * SLOT_SIZE, 1)[0] === 0);
  const post = (md) => { md.setUint32(4, player, true); md.setUint32(12, DESC, true); md.setUint32(40, DESC_POST, true); };
  const release = (tag) => {
    s.begin(`99-audiohw release ${tag}`);
    const r = [send(0x49, post), timed(() => lab.call(CLOSE, { a0: OPEN_REC }, null, null, 200000)).d0 | 0];
    s.settle('audiohw release'); s.end('audiohw release', 'debug', [], []);
    return r;
  };
  const playOnce = (tag, reopen) => {
    const e0 = played.length, st0 = { ...port.stats }, c0 = cmd3, n0 = postEnds;
    s.begin(`99-audiohw play ${tag}`);
    if (reopen) player = timed(() => lab.call(OPEN, { a0: OPEN_REC, d0: 300 }, null, null, 200000)).d0 >>> 0;
    const r = [send(0x22, (md) => md.setUint32(48, vols, true)), send(0x41, post), send(0x45, post)];
    s.settle('audiohw play'); s.end('audiohw play', 'debug', [], []);
    for (const ms of [60, 60, 100]) { s.idle_slice(lab.lab_time() + ms * 1e6); pl.publish_audio(); }
    const ps = port.status();
    return { r, got: collect(e0), slots: ps.slots - st0.slots, stops: ps.stops - st0.stops, under: ps.underruns + ps.overruns - st0.underruns - st0.overruns, cmd3: cmd3 - c0, ends: postEnds - n0, idle: !ps.running && ps.playing === null };
  };
  // command_play_stop (cmd 0x46) with a fade record of 0 ms: its wait for the end flag (0x50aac7c7) and the slot's state
  // byte +12, 3 after it (0x50aac7e1)
  const NO_FADE = lab.alloc(new Uint8Array(16), 16);
  const stopSound = (tag) => {
    s.begin(`99-audiohw stop ${tag}`);
    const r = send(0x46, (md) => { post(md); md.setUint32(40, NO_FADE, true); });
    s.settle('audiohw stop'); s.end('audiohw stop', 'debug', [], []);
    return r;
  };
  const endBytes = () => Buffer.from(sim.read(SLOTS + 132, 2)).toString('hex');
  ok(endBytes() === 'fdfd' && postEnds === 1, `the sound ended by the driver's own end: the slot's period indexes ${endBytes()}, post_end called ${postEnds} time(s)`);
  ok(pl.stand_ins_in_use().includes('A-AUDIO-3'), 'the status lists A-AUDIO-3');
  const stopped = stopSound('after the end');
  ok(stopped === 0 && sim.read(SLOTS + 12, 1)[0] === 3 && port.playing === null, `command_play_stop after the end answers ${stopped}, the slot's state ${sim.read(SLOTS + 12, 1)[0]}`);
  for (const k of [2, 3]) {
    const rel = release(k - 1), p = playOnce(k, true);
    ok(rel.every((x) => x >= 0) && p.r.every((x) => x === 0), `play ${k}: the release answered ${JSON.stringify(rel)}, the player reopened and the three sends answered ${JSON.stringify(p.r)}`);
    ok(p.got.length === pcm.length && p.got.every((v, i) => v === pcm[i]), `play ${k}: the WAV's samples once, unchanged: ${p.got.length} of ${pcm.length}`);
    ok(p.slots === FRAMES / 192 && p.cmd3 === FRAMES / 192 - 1 && p.stops === 1 && p.under === 0 && p.ends === 1 && p.idle, `play ${k}: ${p.slots} slots, ${p.cmd3} cmd 3, ${p.ends} post_end, one stop, no underrun, the port idle after: ${JSON.stringify(port.status())}`);
  }
  const rel = release(3);
  ok(rel.every((x) => x >= 0) && slotsUsed() === 0 && slotFree().every(Boolean), `the last release frees both play slots: count ${slotsUsed()}, free ${JSON.stringify(slotFree())}`);
  // a stop in the middle: the sound's last period is the last one filled already (D, op 4), so it ends within 8 periods
  {
    const e0 = played.length, n0 = postEnds, sl0 = port.stats.slots;
    s.begin('99-audiohw play and stop');
    player = timed(() => lab.call(OPEN, { a0: OPEN_REC, d0: 300 }, null, null, 200000)).d0 >>> 0;
    const r = [send(0x22, (md) => md.setUint32(48, vols, true)), send(0x41, post), send(0x45, post)];
    s.settle('audiohw play'); s.end('audiohw play', 'debug', [], []);
    s.idle_slice(lab.lab_time() + 20e6);
    const before = port.stats.slots - sl0, rc = stopSound('in the middle'), after = port.stats.slots - sl0;
    s.idle_slice(lab.lab_time() + 60e6); pl.publish_audio();
    const got = collect(e0), rel = release('stopped');
    ok(r.every((x) => x === 0) && rc === 0 && postEnds === n0 + 1 && before < after && after <= before + 9 && after < FRAMES / 192 && port.stats.slots - sl0 <= after + 1 && port.playing === null && !port.status().running,
      `a stop in the middle answers ${rc} after ${after - before} more periods (${before} before it), ${postEnds - n0} post_end, the port idle: ${JSON.stringify(port.status())}`);
    ok(got.length === (port.stats.slots - sl0) * 384 && rel.every((x) => x >= 0), `${got.length / 2} frames of the stopped sound went out, the release answered ${JSON.stringify(rel)}`);
  }
  // the control: TX enable read back as written, the port before A-AUDIO-3: the sound plays, no post_end
  {
    const write = port.write;
    port.write = function (off, value, size, dbg) {
      const r = write.call(this, off, value, size, dbg);
      if (off === TX_CTRL && this.txEnding) { this.txEnding = false; this.reg[TX_CTRL >> 2] &= ~4; }
      return r;
    };
    const p = playOnce('control', true), end = endBytes();
    delete port.write;
    const rel = release('control');
    ok(p.ends === 0 && end.startsWith('fe') && p.got.length === pcm.length && p.stops === 1 && rel.every((x) => x >= 0), `the control, TX enable read back as written: ${p.ends} post_end, the slot's period indexes ${end}`);
  }
  // a 96 kHz 24-bit WAV of the same length: the driver's 24-bit template and its 2304-byte periods
  {
    const w24 = labWav24(2 * FRAMES);
    sim.write(WAV_AT, w24.wav); sim.write(DESC + 8, new Uint8Array(new Uint32Array([w24.wav.length]).buffer));
    const b0 = port.stats.bytes, p = playOnce('24-bit', true), r = release('24-bit');
    ok(p.r.every((x) => x === 0) && r.every((x) => x >= 0) && port.status().format === 's24 stereo 96 kHz' && p.slots === FRAMES / 192 && port.stats.bytes - b0 === p.slots * SLOT24 && p.stops === 1 && p.under === 0 && p.idle,
      `a 96 kHz 24-bit WAV plays in ${p.slots} slots of ${(port.stats.bytes - b0) / p.slots} bytes, one stop, no underrun: ${JSON.stringify(port.status())}`);
    ok(p.got.length === w24.pcm.length && p.got.every((v, i) => v === w24.pcm[i]), `its samples' upper 16 bits come out in order: ${p.got.length} of ${w24.pcm.length}`);
    sim.write(WAV_AT, wav); sim.write(DESC + 8, new Uint8Array(new Uint32Array([wav.length]).buffer));
  }
  // without the release (the firmware's own, X): each cmd 0x41 takes a slot, and the third finds both held;
  // aud_seq_play then returns 0 with no slot (0x50aac463), the play start runs the port anyway and nothing ends it
  const leak = [playOnce('leak 1', true), playOnce('leak 2', false)];
  ok(leak.every((p) => p.stops === 1 && p.got.length === pcm.length) && slotsUsed() === 2 && slotFree().every((f) => !f), `without a release two plays hold both slots: count ${slotsUsed()}`);
  const third = playOnce('leak 3', false);
  ok(third.cmd3 === 0 && third.stops === 0 && !third.idle && third.got.length > pcm.length, `the third finds no slot: no cmd 3, no stop, the port plays the ring on (${third.got.length / 2} frames)`);
  // H-AUDTIME in the session: a stand-in's 20 ms jump with the port playing passes five slot ends, IRQ 43 at each
  const jump = { runs: isr.length, slots: port.stats.slots, underruns: port.stats.underruns, steps: hw.steps, busy: port.busy() };
  lab.advance(20e6, 'test: a jump while the port plays');
  ok(jump.busy && hw.steps - jump.steps === 1 && port.stats.slots - jump.slots === 5 && isr.length - jump.runs === 5 && port.stats.underruns === jump.underruns,
    `H-AUDTIME takes a 20 ms jump event by event: busy ${jump.busy}, ${hw.steps - jump.steps} step, ${port.stats.slots - jump.slots} slots, ${isr.length - jump.runs} interrupts, ${port.stats.underruns - jump.underruns} underruns`);
  ok(pl.phase === 'running', `the session runs on: ${pl.phase} ${pl.error?.message ?? ''}`);
  pl.close_session();
  // --audio off
  const plain = new Player({ ...args, audio: 'off' }, base);
  plain.open_session();
  ok(plain.session.audio_hw === null && plain.session.lab.sim.m.devices.audio === undefined && !plain.stand_ins_in_use().includes('H-AUDSTART'),
    '--audio off: no audio port, no H-AUDSTART');
  plain.close_session();
  return { checks, bad };
}

// The SCA's presets in the image (D), and two sounds at once (docs/hle-gaps/4.5.md 4.5.10; A-SCA-1). presetSession: the
// seven templates of 648 bytes at 0x60dbf368 (E146's and E147's addresses below) hold what the units above ran, and no
// other word tells them apart; the control, a table with one word changed, does not match
const PRESETS_AT = { E143: 0x60DBF368, E146: 0x60DD0418, E147: 0x60DDBBD8 }, PRESET_SIZE = 648;
export async function presetSession() {
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const img = loadImage(), base = PRESETS_AT[MODEL], off = base - IMAGE_BASE;
  const dv = new DataView(img.buffer, img.byteOffset + off, 7 * PRESET_SIZE), at = (n, o) => dv.getUint32((n - 1) * PRESET_SIZE + o, true);
  const MATRIX = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 0x120 + 4 * i), DIFFER = [0x10, 0x2c, 0x48, ...MATRIX, 0x20c];
  const holds = (list) => list.every(([n, f, w]) => [0x10, 0x2c, 0x48].every((o, i) => at(n, o) === f[i]) && MATRIX.every((o, i) => at(n, o) === (w[i] ?? 0)) && at(n, 0x20c) === (f[1] === 0x100 ? 0 : 0x4000) && at(n, 0x184) === 0x4000);
  ok(holds(PRESETS), `the seven presets at 0x${base.toString(16)} have the formats and the matrices the lab runs`);
  ok(!holds(PRESETS.map(([n, f, w]) => (n === 7 ? [n, f, words([0, half], [1, half])] : [n, f, w]))), 'control: another matrix for preset 7 does not match');
  const same = Array.from({ length: PRESET_SIZE / 4 }, (_, i) => 4 * i).filter((o) => !DIFFER.includes(o) && ![2, 3, 4, 5, 6, 7].every((n) => at(n, o) === at(1, o)));
  ok(same.length === 0, `no other word differs: ${same.map((o) => `+0x${o.toString(16)}`)}`);
  return { checks, bad };
}

// twoSoundSession (E143): two sounds the driver plays at once, the second 40 ms into the first, on the speaker (preset
// 7) and on the headphone (preset 5): the port has the first alone, then half the sum of both, then the second alone
export async function twoSoundSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const FRAMES = 4800, one = labWav(FRAMES), two = labWav(FRAMES);
  // the second sound: the first's left and right exchanged and its sign turned, so that no sum hides behind the other
  for (let i = 0; i < FRAMES; i++) { two.pcm[2 * i] = -3 * one.pcm[2 * i + 1]; two.pcm[2 * i + 1] = 7 - one.pcm[2 * i]; }
  two.wav.set(new Uint8Array(two.pcm.buffer), 44);
  for (const [tag, plug, format] of [['the speaker', false, 0x110], ['the headphone', true, 0x111]]) {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, audio: 'on' },
      { rom: loadImage(), resBlock: loadBlock(), createHash, wallClock: () => performance.now() / 1000, onAudio: () => {} });
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, sim = lab.sim, port = s.audio_hw.port, { collect } = tapPort(port);
      if (plug) { pl.submit({ type: 'switch', id: 'fw_1711', value: 0 }); pl.tick(); }
      const plans = [], plan = port.scaPlan.bind(port);
      port.scaPlan = () => { const p = plan(); if (p.src?.[1]) plans.push([0x40, 0x5c, 0x78].map((o) => port.scaRead(o, 4, false))); return p; };
      const timed = (fn) => {
        const prev = lab.lt.on_idle;
        lab.lt.on_idle = () => { lab.run_to_event(lab.lab_time() + 1e9); return 'again'; };
        try { return fn(); } finally { lab.lt.on_idle = prev; }
      };
      const q = sim.read(EXEC_QUEUE, 2), qid = q[0] | q[1] << 8;
      const vols = lab.alloc(new Uint8Array(new Int32Array([100, 100, 100, 0]).buffer), 16);
      const send = (cmd, fill) => {
        const m = new Uint8Array(64), md = new DataView(m.buffer);
        m[0] = cmd; fill(md);
        return timed(() => lab.call(SYNC_SEND, { d0: qid, a0: lab.alloc(m, 16), d1: 1 }, null, null, 2000000)).d0 | 0;
      };
      const play = ({ wav }, at) => {
        sim.write(at, wav);
        const desc = new Uint8Array(96), dd = new DataView(desc.buffer);
        dd.setUint32(0, 1, true); dd.setUint32(4, at, true); dd.setUint32(8, wav.length, true); dd.setUint32(68, runtime(RETF), true);
        const d = lab.alloc(desc, 16), rec = lab.alloc(new Uint8Array(8), 16), ends = lab.alloc(new Uint8Array(64), 16);
        s.begin('99-audiohw two sounds');
        const opened = timed(() => lab.call(OPEN, { a0: rec, d0: 300 }, null, null, 200000)).d0 | 0, player = sim.read(rec + 4, 1)[0];   // the player's number (0x50aaa5b6, D)
        const post = (md) => { md.setUint32(4, player, true); md.setUint32(12, d, true); md.setUint32(40, ends, true); };
        const r = [opened, send(0x22, (md) => md.setUint32(48, vols, true)), send(0x41, post), send(0x45, post)];
        s.settle('audiohw two sounds'); s.end('audiohw two sounds', 'debug', [], []);
        return { player, r };
      };
      s.idle_slice(lab.lab_time() + 1000e6);                              // a plug's own sounds and changes done
      collect(0);
      const n0 = port.stats.slots, first = play(one, WAV_AT);
      s.idle_slice(lab.lab_time() + 40e6);
      const second = play(two, WAV_AT + 0x8000);
      s.idle_slice(lab.lab_time() + 200e6);
      s.audio_hw.drain();
      const all = collect(0), got = all.subarray(all.length - 384 * (port.stats.slots - n0));
      ok(first.player !== second.player && [...first.r, ...second.r].every((x) => x === 0), `${tag}: two players opened, that and their sends answered 0: ${JSON.stringify([first, second])}`);
      // the second's first period, by the length: it ends the whole
      const o = got.length - two.pcm.length, a = (i) => one.pcm[i] ?? null, b = (i) => (i < o ? null : two.pcm[i - o] ?? null);
      const want = (halve) => (v, i) => { const x = a(i), y = b(i); return v === (x === null ? y : y === null ? x : halve ? Math.floor((x + y) / 2 + 0.5) : x + y); };
      ok(o > 0 && o % 384 === 0 && o < one.pcm.length && got.every(want(true)), `${tag}: the first alone for ${o / 2} frames, half the sum of both for ${(one.pcm.length - o) / 2}, then the second alone (${got.length / 2} frames, first wrong at ${got.findIndex((v, i) => !want(true)(v, i))})`);
      ok(!got.every(want(false)), `${tag}, control: the plain sum is not what the port has`);
      const runs = (one.pcm.length - o) / 384;
      ok(plans.length === runs && plans.every((p) => p.every((f) => f === format)), `${tag}: one mix a period of both, ${plans.length} of ${runs}, on the format 0x${format.toString(16)} on all sides: ${JSON.stringify([...new Set(plans.map(String))])}`);
      ok(pl.phase === 'running' && port.playing === null && port.stats.underruns === 0 && pl.stand_ins_in_use().includes('A-SCA-1'), `${tag}: the port idle after both, A-SCA-1 listed: ${pl.phase}, ${JSON.stringify(port.status())}`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.message.slice(0, 600)}`); }
    pl.close_session();
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = audioHwUnits();
  console.log(`audio port, sound IC and sink units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let n = u.bad.length;
  if (process.argv.includes('--session')) {
    const s = await audioHwSession();
    console.log(`the audio hardware in play (E143): ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  for (const [name, fn, what] of [['--presets', presetSession, 'the SCA\'s presets in the image'], ['--two', twoSoundSession, 'two sounds at once (E143)']]) {
    if (!process.argv.includes(name)) continue;
    const s = await fn();
    console.log(`${what}: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exit(n ? 1 : 0);
}
