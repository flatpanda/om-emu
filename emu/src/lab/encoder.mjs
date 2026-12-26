// H-ENCINIT and the dials' detents through the encoder block (docs/hle-gaps/4.7.md 4.7.41; src/dev/encoder.mjs).
// D on E143 unless tagged (disassembly notation; the other bodies the same instructions at their addresses, read by the
// rule named below):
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
// H-DIALSTEP's writer raises for +1, is a fall of the counter by one, the "-" detent a rise; the block's IRQ's handler
// and the reader run natively. H-DIALSTEP stays as the control (the Player's dial_writer) and on a body whose init is
// of another form.
// The addresses are the body's own, by the rule src/fw/facts.mjs encoderInit (fact 'encoder'), which reads the same
// step, init, driver init and position read on E143, E146, E147 and ten bodies of the E144 family, a form in two parts
// on E125, E118, E120 and E122, and refuses E134 and E139 by name (docs/model-survey.md findings 182 and 194). The
// families' play start leaves UI_IN's start stage out (H-UIINRING), so there the init follows UI_IN's ring init alone.
// Where the init is also the dial-table select (fact encoder.selects) the lab's dial init (src/lab/menu.mjs dial_init)
// has run it already, and it is checked, not called. In the form of two parts (fact encoder.positions; addresses at the
// rule) the init leaves 1 in each slot's position word, and the second part, which the boot calls after UI_IN's start
// stage, configures the channels again and stores their counters there (D): H-ENCINIT runs that part. A row of another
// kind than 0 (its byte +5; E118's row 4, grip 1's sub dial: two port pins, D) has no channel, and its dial keeps the
// writer
import { BOARD, boardKnows } from '../fw/board.mjs';
import { fact } from '../fw/model.mjs';
import { ENCODER_E143 } from '../fw/facts-controls.mjs';
import * as IRQ from './irq.mjs';
import { disasm } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { show } from '../util/show.mjs';

// H-ENCINIT's state in a session (src/lab/play.mjs PlaySession: encoder), or null where it does not run
export class EncoderPath {
  constructor(session, f) {
    this.s = session; this.f = f; this.rows = null; this.detents = 0;
    this.at = { stride: f.stride ?? 16, position: f.position ?? 6, row: f.row ?? 8 };   // the slots', their position word's and the rows' places
  }
  position(slot) { const b = this.s.lab.sim.read(this.f.slots + this.at.stride * slot + this.at.position, 2); return b[0] | b[1] << 8; }
  get dev() { return this.s.lab.sim.m.devices.encoder; }
  // H-ENCINIT, after H-UIINSTART where the body has it. Checked: the board's block and IRQ are the driver's (its
  // counters' base, its IRQ, the IRQ attach it calls is the kernel's wrapper); before the call, the callback words, the
  // in-use byte and the IRQ's handler are 0 and the block is unwritten; after, the IRQ's handler is the driver's
  // handler, the dial table's rows (as many as the init's slots; those of kind 0) name distinct channels of the block's
  // 0..3, each with the reader as its callback and enabled in the block, each slot's position the counter, and no error log
  bring_up(Err) {
    const s = this.s, lab = s.lab, sim = lab.sim, f = this.f, dev = this.dev, cb = BOARD.encoder;
    if (f.irq !== cb.irq || f.base !== cb.base) {
      throw new Err(`H-ENCINIT: the driver attaches IRQ ${f.irq} and reads the counters of the block ${h8(f.base)}; the board's block ${h8(cb.base)} raises ${cb.irq} (src/fw/board.mjs encoder)`);
    }
    if (f.register !== IRQ.ATTACH_WRAPPER) throw new Err(`H-ENCINIT: the driver init calls ${h8(f.register)}, not the IRQ attach ${h8(IRQ.ATTACH_WRAPPER)}`);
    const handler = () => sim.u32(IRQ.HANDLER_TABLE + 4 * f.irq);
    const n = f.count, words = () => Array.from({ length: 4 }, (_, k) => sim.u32(f.callbacks + 4 * k));
    if (!f.selects && (handler() || words().some((x) => x) || sim.read(f.in_use, 1)[0] || dev.enable.some((x) => x) || dev.start.some((x) => x))) {
      throw new Err(`H-ENCINIT: before the init, IRQ ${f.irq}'s handler ${h8(handler())}, the callbacks ${words().map(h8).join(' ')}, the in-use byte ${sim.read(f.in_use, 1)[0]}, the block ${show(dev.info())}`);
    }
    const e0 = lab.kernel.errors.length;
    if (!f.selects) lab.call(f.init, null, null, null, 200000);
    if (f.positions !== undefined && s.opts.mutant !== 'no-encpositions') lab.call(f.positions, null, null, null, 200000);
    const errs = lab.kernel.errors.slice(e0).map(([c]) => h8(c));
    const table = f.table === null ? f.fixed_table : sim.u32(f.table), { row } = this.at;
    this.rows = Array.from({ length: n }, (_, k) => {
      const kind = f.kind === undefined ? 0 : sim.read(table + row * k + f.kind, 1)[0];
      return { code: sim.u32(table + row * k), channel: kind === 0 ? sim.read(table + row * k + 4, 1)[0] : null };
    });
    const used = this.rows.map((r, k) => ({ k, c: r.channel })).filter((x) => x.c !== null), chans = used.map((x) => x.c);
    const bad = [];
    if (handler() !== f.isr) bad.push(`IRQ ${f.irq}'s handler ${h8(handler())}, want ${h8(f.isr)}`);
    if (used.length < 1 || used.length > 4) bad.push(`the init sets up ${used.length} channels`);
    if (chans.some((c) => c > 3) || new Set(chans).size !== used.length) bad.push(`the dial table ${h8(table)}'s channels ${show(chans)}: not ${used.length} of the block's 0..3`);
    else if (chans.some((c) => sim.u32(f.callbacks + 4 * c) !== f.callback)) bad.push(`the callbacks ${Array.from({ length: 4 }, (_, k) => h8(sim.u32(f.callbacks + 4 * k))).join(' ')}, want ${h8(f.callback)} (the reader) for channels ${show(chans)}`);
    else {
      const off = chans.filter((c) => !dev.enabled(c));
      if (off.length) bad.push(`channels ${show(off)} not enabled in the block: ${show(dev.info())}`);
      const moved = used.filter((x) => this.position(x.k) !== dev.counter[x.c]).map((x) => x.k);
      if (moved.length) bad.push(`slots ${show(moved)}' positions (+${this.at.position}) are not their counters`);
    }
    if (errs.length) bad.push(`error log ${show(errs)}`);
    if (bad.length) throw new Err(`H-ENCINIT: after the encoder init ${h8(f.init)}${f.positions === undefined ? '' : ` and the positions ${h8(f.positions)}`}: ${bad.join('; ')}`);
    s.encoder_init = { init: h8(f.init), ...(f.positions === undefined ? {} : { positions: h8(f.positions) }), step: h8(f.step), irq: f.irq, isr: h8(disasm(f.isr)), reader: h8(disasm(f.callback)), table: h8(table), rows: this.rows.map((r) => [h8(r.code), r.channel]) };
  }
  // whether the dial whose code is code turns a channel of the block (false: a row of another kind, or none)
  takes(code) { return this.rows.some((r) => r.code === code && r.channel !== null); }
  // the slot of the dial whose code is code: its row of the dial table (the slots are the table's rows, D: the init's
  // loop and the reader's 0x5014be29); E143's and E146's main and sub dial at 2 and 3, E147's at 0 and 1
  slot(code, Err) {
    const k = this.rows.findIndex((r) => r.code === code);
    if (k < 0) throw new Err(`H-ENCINIT: the dial ${h8(code)} has no row in the dial table (rows ${show(this.rows.map((x) => h8(x.code)))})`);
    return k;
  }
  // one detent: the channel's counter falls by one for "+" (sign 1), rises for "-" (A-ENC-1); the IRQ's handler and
  // the reader then run in the caller's settle. Returns a check to call after it: null, or why the reader did not take
  // the turn (the pending bit still set, or the slot's position not the counter)
  detent(code, sign, Err) {
    const slot = this.slot(code, Err), c = this.rows[slot].channel, dev = this.dev, f = this.f;
    if (c === null) throw new Err(`H-ENCINIT: the dial ${h8(code)} has no channel of the block (its row is of another kind)`);
    dev.turn(c, sign > 0 ? -1 : 1);
    this.detents += 1;
    return () => {
      const at = this.position(slot);
      if (dev.pending[c >> 1] & (1 << (c & 1))) return `IRQ ${f.irq} was not taken: channel ${c}'s pending bit is still set`;
      if (at !== dev.counter[c]) return `the reader did not keep channel ${c}'s position: slot ${slot}'s +${this.at.position} ${at}, the counter ${dev.counter[c]}`;
      return null;
    };
  }
}

// whether H-ENCINIT can run on this body: the board gives the block (E143's family, and by the rule the bodies whose
// encoder init is of the form read); the body's addresses, and on another body why the rule refuses it
export const encoderBoard = () => boardKnows('encoder');
export const encoderFact = () => fact('encoder', ENCODER_E143);
