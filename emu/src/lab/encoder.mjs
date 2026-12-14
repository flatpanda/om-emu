// H-ENCINIT and the dials' detents through the encoder block (docs/hle-gaps/4.7.md 4.7.41; src/dev/encoder.mjs).
// D on E143 unless tagged (disassembly notation; E146 and E147 the same instructions at their addresses, read by the
// rule below):
//   - the boot's step 0x5014b729 (called at 0x50024b84, stage 1_l) is `call 0x5014bfc6` (UI_IN's start stage,
//     H-UIINSTART), `call 0x5014b7fd` (the encoder init), `ret [],4`;
//   - the encoder init 0x5014b7fd takes the dial table of the core byte (+0x00..+0x14: the record 0x60223e3c + 8 x
//     core, its +4 the channels' configuration records), calls the driver's init (+0x19, 0x50059ec1: IRQ 318 at level
//     5 to the handler 0x5005a021) and the ring's clear (+0x20, 0x5014bc71), then for each slot (`cmp 4,a3` at +0x8a;
//     E147's 2) (0xa32daab4 + 16 x slot, +0x2e) clears the slot and, with the slot's row of the dial table ((0xa32daab0) + 8 x
//     slot, +0x45; its byte +4 the channel), attaches the encoder reader 0x5014bd60 as the channel's callback (+0x54
//     `mov 0x6016cd80,a0`, +0x5b the attach 0x50059eee), writes its configuration (+0x6a, 0x50059f57), enables it
//     (+0x72, 0x50059fc5) and keeps the position read (+0x7a, 0x50059fa4) at the slot's +6; `ret` at +0x95;
//   - the reader 0x5014bd60(channel) finds the slot whose row holds the channel (0x5014be29), reads the position,
//     takes the 10-bit difference from +6 (0x5014bc15: a rise of at most 511 is direction 1, else a fall, direction 0),
//     adds the count to the slot's u16 at +8 + 2 x direction (a fall to the "+" word +8, a rise to the "-" word +10),
//     keeps the position and pushes the ring entry; then sets UI_IN's flag, from an interrupt through 0x5002bd77
//     (0x50017b6a's answer 1), else 0x5002bd01 (0x5014bdee..0x5014be23).
// H-ENCINIT: the lab calls the encoder init natively at the play bring-up right after UI_IN's start stage's A/D call
// (H-UIINSTART), as the boot's step calls it after the start stage, before UI_IN's task starts. A detent (dial_input)
// is then a turn of the dial's channel (src/dev/encoder.mjs turn, A-ENC-1): the "+" detent, the counter word +8 that
// H-DIALSTEP's writer raises for +1, is a fall of the counter by one, the "-" detent a rise; IRQ 318's handler and the
// reader run natively. H-DIALSTEP stays as the control (the Player's dial_writer, or a body without the rule's
// sites or without UI_IN's module init natively)
import { imageView } from '../fw/image.mjs';
import { IMAGE_BASE, MODEL } from '../fw/model.mjs';
import { BOARD, boardKnows } from '../fw/board.mjs';
import * as IRQ from './irq.mjs';
import { disasm, runtime } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { show } from '../util/show.mjs';

export class EncoderError extends Error {}
// the encoder init's sites (offsets from its entry) and the driver init's, the same on E143, E146 and E147 (D)
const AT = { core: 0x00, tables: 0x0b, driver: 0x19, ring: 0x20, slots: 0x2e, table: 0x45, callback: 0x54, attach: 0x5b, configure: 0x6a, enable: 0x72, read: 0x7a, count: 0x8a, ret: 0x95 };
const DRV = { in_use: 0x01, callbacks: 0x08, irq: 0x1a, level: 0x1d, isr: 0x1f, attach: 0x25, ret: 0x2a };

// The rule (D, each image): the boot's step that calls UI_IN's start stage `start` (src/fw/models.mjs uiin_init.start)
// with `cd rel16 [],4` and then the encoder init with `cd rel16 [d2,d3,a2,a3],24` before `ret [],4`, found by its
// bytes in the image (exactly one); the init's and the driver init's instructions at the sites above, and the position
// read's two counter bases (`mov imm32,a0` at +0x08 and +0x16). Returns the addresses in disassembly notation (data
// and code pointers as the image holds them, run-time); throws where a byte is not the instruction it should be
export function encoderInit(image, start) {
  const v = imageView(image, IMAGE_BASE, MODEL), s = runtime(start), steps = [];
  const rel16 = (p) => (p + ((v.u16(p + 1) << 16) >> 16)) >>> 0, rel32 = (p) => (p + v.u32(p + 1)) >>> 0;
  for (let i = image.indexOf(0xCD); i >= 0 && i + 13 <= image.length; i = image.indexOf(0xCD, i + 1)) {
    const p = IMAGE_BASE + i;
    if (image[i + 3] !== 0x00 || image[i + 4] !== 0x04 || rel16(p) !== s) continue;
    if (image[i + 5] !== 0xCD || image[i + 8] !== 0xF0 || image[i + 9] !== 0x18 || image[i + 10] !== 0xDF || image[i + 11] !== 0x00 || image[i + 12] !== 0x04) continue;
    steps.push(p);
  }
  if (steps.length !== 1) throw new EncoderError(`H-ENCINIT: ${steps.length} steps call UI_IN's start stage ${h8(start)} and then one function before ret [],4 (${steps.map((p) => h8(disasm(p))).join(' ')}), want 1`);
  const step = steps[0], init = rel16(step + 5);
  const is = (a, o, ...b) => b.every((x, k) => v.u8(a + o + k) === x);
  const want = [[AT.core, 0xDD], [AT.tables, 0xFC, 0xC0], [AT.driver, 0xDD], [AT.ring, 0xCD], [AT.slots, 0xFC, 0xD2], [AT.table, 0xFC, 0xA0], [AT.callback, 0xFC, 0xDC],
    [AT.attach, 0xDD], [AT.configure, 0xDD], [AT.enable, 0xDD], [AT.read, 0xDD], [AT.count, 0xBF], [AT.count + 2, 0xC0], [AT.ret, 0xDF, 0xF0, 0x18]];
  const off = want.filter(([o, ...b]) => !is(init, o, ...b));
  if (off.length) throw new EncoderError(`H-ENCINIT: the encoder init ${h8(disasm(init))} is not E143's 0x5014b7fd's instructions at ${off.map(([o]) => `+0x${o.toString(16)}`).join(' ')}`);
  const drv = rel32(init + AT.driver);
  const dwant = [[DRV.in_use, 0xFC, 0x82], [DRV.callbacks, 0xFC, 0xDC], [DRV.irq, 0x2C], [DRV.level, 0x85], [DRV.isr, 0xFC, 0xDC], [DRV.attach, 0xCD], [DRV.ret, 0xDF, 0x80, 0x08]];
  const doff = dwant.filter(([o, ...b]) => !is(drv, o, ...b));
  if (doff.length) throw new EncoderError(`H-ENCINIT: the driver init ${h8(disasm(drv))} is not E143's 0x50059ec1's instructions at ${doff.map(([o]) => `+0x${o.toString(16)}`).join(' ')}`);
  const read = rel32(init + AT.read);
  // the position read: mov d0,d1; exthu d0; cmp 2,d0; bge; exthu d1; asl2 d1; mov bank0,a0 (+0x08); ...; mov bank1,a0 (+0x16)
  if (!is(read, 0, 0x81, 0x1C, 0xA0, 0x02, 0xC2) || !is(read, 0x08, 0xFC, 0xDC) || !is(read, 0x16, 0xFC, 0xDC)) throw new EncoderError(`H-ENCINIT: the position read ${h8(disasm(read))} is not E143's 0x50059fa4's instructions`);
  return {
    step: disasm(step), init: disasm(init), count: v.u8(init + AT.count + 1), tables: v.u32(init + AT.tables + 2), driver: disasm(drv), ring: disasm(rel16(init + AT.ring)),
    slots: v.u32(init + AT.slots + 2), table: v.u32(init + AT.table + 2), callback: v.u32(init + AT.callback + 2),
    attach: disasm(rel32(init + AT.attach)), configure: disasm(rel32(init + AT.configure)), enable: disasm(rel32(init + AT.enable)), read: disasm(read),
    in_use: v.u32(drv + DRV.in_use + 2), callbacks: v.u32(drv + DRV.callbacks + 2), irq: v.u16(drv + DRV.irq + 1), level: v.u8(drv + DRV.level + 1),
    isr: v.u32(drv + DRV.isr + 2), register: disasm(rel16(drv + DRV.attach)), counters: [v.u32(read + 0x0A), v.u32(read + 0x18)],
  };
}

// H-ENCINIT's state in a session (src/lab/play.mjs PlaySession: encoder), or null where it does not run
export class EncoderPath {
  constructor(session, f) { this.s = session; this.f = f; this.rows = null; this.detents = 0; }
  get dev() { return this.s.lab.sim.m.devices.encoder; }
  // H-ENCINIT, after H-UIINSTART. Checked: the board's block and IRQ are the driver's (its counter bases, its IRQ, the
  // IRQ attach it calls is the kernel's wrapper); before, the callback words, the in-use byte and IRQ 318's handler are
  // 0 and the block is unwritten; after, IRQ 318's handler is the driver's handler, the dial table's rows (as many as
  // the init's slots) name distinct channels of the block's 0..3, each with the reader as its callback and enabled in
  // the block, each slot's +6 the counter, and no error log
  bring_up(Err) {
    const s = this.s, lab = s.lab, sim = lab.sim, f = this.f, dev = this.dev, cb = BOARD.encoder;
    if (f.irq !== cb.irq || f.counters[0] !== cb.base + 0x38 || f.counters[1] !== cb.base + 0xB8) {
      throw new Err(`H-ENCINIT: the driver attaches IRQ ${f.irq} and reads its counters at ${f.counters.map(h8).join(' ')}; the board's block ${h8(cb.base)} raises ${cb.irq} (src/fw/board.mjs encoder)`);
    }
    if (f.register !== IRQ.ATTACH_WRAPPER) throw new Err(`H-ENCINIT: the driver init calls ${h8(f.register)}, not the IRQ attach ${h8(IRQ.ATTACH_WRAPPER)}`);
    const handler = () => sim.u32(IRQ.HANDLER_TABLE + 4 * f.irq);
    const n = f.count, words = () => Array.from({ length: 4 }, (_, k) => sim.u32(f.callbacks + 4 * k));
    if (handler() || words().some((x) => x) || sim.read(f.in_use, 1)[0] || dev.enable.some((x) => x) || dev.start.some((x) => x)) {
      throw new Err(`H-ENCINIT: before the init, IRQ ${f.irq}'s handler ${h8(handler())}, the callbacks ${words().map(h8).join(' ')}, the in-use byte ${sim.read(f.in_use, 1)[0]}, the block ${show(dev.info())}`);
    }
    const e0 = lab.kernel.errors.length;
    lab.call(f.init, null, null, null, 200000);
    const errs = lab.kernel.errors.slice(e0).map(([c]) => h8(c));
    const table = sim.u32(f.table);
    this.rows = Array.from({ length: n }, (_, k) => ({ code: sim.u32(table + 8 * k), channel: sim.read(table + 8 * k + 4, 1)[0] }));
    const chans = this.rows.map((r) => r.channel), pos = Array.from({ length: n }, (_, k) => sim.read(f.slots + 16 * k + 6, 2));
    const bad = [];
    if (handler() !== f.isr) bad.push(`IRQ ${f.irq}'s handler ${h8(handler())}, want ${h8(f.isr)}`);
    if (n < 1 || n > 4) bad.push(`the init sets up ${n} slots`);
    if (chans.some((c) => c > 3) || new Set(chans).size !== n) bad.push(`the dial table ${h8(table)}'s channels ${show(chans)}: not ${n} of the block's 0..3`);
    else if (chans.some((c) => sim.u32(f.callbacks + 4 * c) !== f.callback)) bad.push(`the callbacks ${Array.from({ length: 4 }, (_, k) => h8(sim.u32(f.callbacks + 4 * k))).join(' ')}, want ${h8(f.callback)} (the reader) for channels ${show(chans)}`);
    else {
      const off = chans.filter((c) => !dev.enabled(c));
      if (off.length) bad.push(`channels ${show(off)} not enabled in the block: ${show(dev.info())}`);
      const moved = pos.map((b, k) => (b[0] | b[1] << 8) !== dev.counter[chans[k]] ? k : null).filter((x) => x !== null);
      if (moved.length) bad.push(`slots ${show(moved)}' positions (+6) are not their counters`);
    }
    if (errs.length) bad.push(`error log ${show(errs)}`);
    if (bad.length) throw new Err(`H-ENCINIT: after the encoder init ${h8(f.init)}: ${bad.join('; ')}`);
    s.encoder_init = { init: h8(f.init), step: h8(f.step), irq: f.irq, isr: h8(disasm(f.isr)), reader: h8(disasm(f.callback)), table: h8(table), rows: this.rows.map((r) => [h8(r.code), r.channel]) };
  }
  // the slot of the dial whose code is code: its row of the dial table (the slots are the table's rows, D: the init's
  // loop and the reader's 0x5014be29); E143's and E146's main and sub dial at 2 and 3, E147's at 0 and 1
  slot(code, Err) {
    const k = this.rows.findIndex((r) => r.code === code);
    if (k < 0) throw new Err(`H-ENCINIT: the dial ${h8(code)} has no row in the dial table (rows ${show(this.rows.map((x) => h8(x.code)))})`);
    return k;
  }
  // one detent: the channel's counter falls by one for "+" (sign 1), rises for "-" (A-ENC-1); IRQ 318's handler and
  // the reader then run in the caller's settle. Returns a check to call after it: null, or why the reader did not take
  // the turn (the pending bit still set, or the slot's +6 not the counter)
  detent(code, sign, Err) {
    const slot = this.slot(code, Err), c = this.rows[slot].channel, dev = this.dev, sim = this.s.lab.sim, f = this.f;
    dev.turn(c, sign > 0 ? -1 : 1);
    this.detents += 1;
    return () => {
      const p = sim.read(f.slots + 16 * slot + 6, 2), at = p[0] | p[1] << 8;
      if (dev.pending[c >> 1] & (1 << (c & 1))) return `IRQ ${f.irq} was not taken: channel ${c}'s pending bit is still set`;
      if (at !== dev.counter[c]) return `the reader did not keep channel ${c}'s position: slot ${slot}'s +6 ${at}, the counter ${dev.counter[c]}`;
      return null;
    };
  }
}

// whether H-ENCINIT can run on this board and model: the board gives the block (E143's family)
export const encoderBoard = () => boardKnows('encoder');
