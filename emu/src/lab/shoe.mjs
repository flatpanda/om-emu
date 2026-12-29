// The hot shoe's serial channel (S-HOTSHOE; wherever TAKE's tasks run, E143, E146 and E147; docs/hle-gaps/4.12.md
// 4.12.1), with nothing on the shoe unless the input asks for a flash (S-SHOEFLASH, src/lab/shoeflash.mjs;
// docs/hle-gaps/4.7.md 4.7.66). Addresses are E143's (D unless tagged).
//
// STB_EXTERNAL talks to the shoe over PER_SIO channel 11. PER_SIO's channel map (0x6011be1c, which the map setter
// 0x5005f0b2 picks for every board id, its table 0x6011be0c) gives channel 11 the controller index 6, whose registers
// are 0x98580000..0x985800a0 (the driver's register-address table 0x6011b614, 136 bytes an index). STB_EXTERNAL's
// configuration (0x5006480b, its record 0x62a296b4 from 0x501b6be7) sets the index's mode 0 at 20833 per second (the
// divider 0x5005efe9 divides the clock by 32 x the rate in mode 0, by 4 in mode 1, the clocked serial PER_SCPU's
// channel uses, and by 16 in mode 2, the IIC layer's; I: mode 0 the controller's own oversampled bit timing, an
// asynchronous serial line) and registers 0x50064985 as the index's transmit completion and 0x500649ae as its
// receive completion (0x5005e684 types 1 and 2), which call STB's 0x501b6810 and 0x501b6860. A transfer goes through
// PER_SIO's transmit 0x50064933 to the driver's transfer start 0x5005dc03, which takes mode 0's start 0x5005dc2c from
// its table 0x6011bdb0; a receive through 0x50064949 to the receive start 0x5005def6 and mode 0's 0x5005df40 (table
// 0x6011bdc4). Mode 0's start fills the transmit FIFO (byte register +0x18 while +0x1c reads nonzero, 0x5005de3f) and
// enables the transmit interrupt; the index's interrupt handler 0x5005e8db (IRQs 205 and 206 on the camera, both to
// it, and 207 to a per-direction table, attached at level 5 by the driver's init 0x5005d5c7 -> 0x5005d66f from the
// tables 0x6011bc18 / 0x6011bc9c / 0x6011bd20 when the index's byte 0 of the board configuration 0x6011be3c is 1,
// with its byte 1 as the attach's CPU: 0 for index 6, whose bytes are {1, 0, 1}, so CPU 0, the strobe's and the lab's)
// takes the transmit status (+0x28 bit 16) to mode 0's transmit
// handler 0x5005e9ab, which refills the FIFO and, the count done, calls the index's transmit completion
// (0x5005ea80..0x5005ea99, the table 0xa32c9658), and the receive status (+0x14 bit 16) to mode 0's receive handler
// 0x5005ed8a, which reads the FIFO and at the count's end sets the flag a first-byte event registered (0x5005e311:
// STB's ID exchange registers its flag bit 16 for the first byte) and receives the rest, or calls the index's receive
// completion. The driver's init does not run in the lab, so none of those IRQs is attached.
//
// The seam is mode 0's two starts for index 6; everything above them runs natively (PER_SIO's channel API, its
// configuration, the completions, STB's code), and so does the close (0x5005e628, which polls +0x44 bit 15 for the
// transmitter, 0x5005e5ac). H-SIOMAP: the channel map set by its own setter (fact 'sio'), as on the TG-5s
// (src/lab/sio.mjs), if nothing set it; index 6's register page is allowed in the lab stub (it keeps what is written,
// as for the TG-5s' controllers): the configuration and the close write and read back its control words, and the
// close's poll reads +0x44 as 0, the transmitter idle (I: so it is once the transfer has ended).
// - The transfer start (d0 the index, a0 the bytes, d1 their count, a1 0: ended by the interrupt; 1, the start's polled
//   path, stops the session) records the bytes, which go nowhere (the shoe is empty, A-HOTSHOE-2), and the transfer
//   ends at the MN's next idle point (A-HOTSHOE-1) in interrupt context, as mode 0's transmit handler ends it: the
//   index's transmit completion called with d0 the index (none called when none is registered, as the handler skips
//   it). An index of kind 1 (its record's byte 0), for which the handler turns the line round first
//   (0x5005e9e5..0x5005ea72), stops the session.
// - The receive start (d0 the index, a0 the buffer, d1 the count) keeps the receive: nothing arrives (A-HOTSHOE-2), so
//   it never ends, nor does the first-byte event fire; the index's close drops it. A second receive while one is kept
//   stops the session.
// With a flash on the shoe (set_flash) a transfer goes to it and its reply arrives at the next idle point after the
// transfer's end, as mode 0's receive handler 0x5005ed8a delivers it: the bytes in the receive's buffer; the first-byte
// event, where 0x5005e311 registered one before the receive (a flag id, its bits and a count, a word an index each; the
// receive start 0x5005df40 then receives that count first, 0x5005df6d..0x5005df94), sets its bits with iset_flg and is
// cleared (0x5005edfc..0x5005ee10), and the count's end calls the index's receive completion with d0 the index
// (0x5005ee3c..0x5005ee53). A reply takes no line time either (A-HOTSHOE-1), so the event and the completion come
// together, where the camera has a byte's time or more between them. A flash taken off while its reply is on the way, or
// a channel closed, loses the reply.
import { A, fact } from '../fw/model.mjs';
import { SIO_E143 } from '../fw/facts-const.mjs';
import { FirmwareError, ISR_CALLER, ISR_SP, disasm, where } from './hle.mjs';
import { STUB } from './display.mjs';
import { ShoeFlash, lightOf } from './shoeflash.mjs';
import * as K from './kernel.mjs';
import * as N from './nav.mjs';
import { pack, bytesHex } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

class ShoeError extends FirmwareError {}

const SHOE_E143 = {
  channel: 11, index: 6,     // PER_SIO's channel and the controller index its map gives it (map 0x6011be1c + 22, D)
  // STB's channel store, `mov 11,d0; movbu d0,(rec)` in its init (0x501b6be7, D): E146 the same 11 (0x501bb9d8), E147 10
  // (0x501c39bc; its map gives channel 10 index 6, 11 none; D, X), read there (2026-12-05, docs/hle-gaps/4.1.md 4.1.34)
  channel_store: A(0x501B6BE7),
  regs: A(0x6011B614),          // the driver's register-address table, 136 bytes (34 words) an index
  records: A(0xA32C957C),       // the driver's index records, 20 bytes an index: +0 kind, +1 mode, +2 direction, +3 open
  tx: A(0x5005DC2C),            // mode 0's transfer start (0x6011bdb0[0], called by 0x5005dc03)
  rx: A(0x5005DF40),            // mode 0's receive start (0x6011bdc4[0], called by 0x5005def6)
  tx_done: A(0xA32C9658),       // the index's transmit completion, a word an index (0x5005e684 type 1)
  rx_done: A(0xA32C9684),       // the index's receive completion, the same (type 2)
  // the first-byte event's registration, `extbu d0; asl2 d0; mov FLAG,a2; mov d1,(d0,a2); mov BITS,a2; mov a0,(d0,a2);
  // mov COUNT,a0; mov a1,(d0,a0); retf`: the three tables are read from it (event_tables)
  event: A(0x5005E311),
  close: A(0x5005E628),         // the index's close (the channel close 0x5005f25f's)
};
const REG_STRIDE = 136, RECORD = 20, MODE = 1, KIND = 0;
const ALLOW = 0x100, NALLOW = 32;           // the lab stub's allow table (src/dev/stub.mjs)
const LIMIT = 200000;

// A controller index's register page allowed in the lab stub (it keeps what is written): the index's registers by the
// driver's register-address table (SHOE_E143.regs), which must all sit in one page; err(what) makes the caller's error.
// Returns the page (S-HOTSHOE's index 6; H-IOEXPTASK's channel 10, src/lab/play.mjs)
export function allowIndexPage(sim, index, err) {
  const { regs, pages } = indexPages(sim, SHOE_E143.regs, REG_STRIDE, index);
  if (pages.length !== 1) throw err(`index ${index}'s registers ${regs.map(h8).join(' ')} are not one page`);
  return allowPage(sim, pages[0], err);
}
// the registers of an index in a register-address table with rows of stride bytes, and their pages
export function indexPages(sim, table, stride, index) {
  const regs = [...Array(stride / 4).keys()].map((k) => sim.u32(table + stride * index + 4 * k) >>> 0).filter((a) => a);
  return { regs, pages: [...new Set(regs.map((a) => (a & ~0xFFF) >>> 0))] };
}
// A register page allowed in the lab stub, which keeps what is written to it. Returns the page
export function allowPage(sim, page, err) {
  let slot = -1;
  for (let i = 0; i < NALLOW && slot < 0; i++) {
    const w = STUB + ALLOW + 12 * i;
    if (!(sim.u32(w + 8) & 1)) slot = i;
    else if ((sim.u32(w) >>> 0) === page) return page;     // (allowed already)
  }
  if (slot < 0) throw err('the lab stub\'s allow table is full');
  sim.write(STUB + ALLOW + 12 * slot, pack('<III', page, 0x1000, 1));
  return page;
}

export class HotShoe {
  // lab: the PlayLab
  constructor(lab) {
    this.lab = lab;
    this.f = fact('sio', SIO_E143);
    this.transfers = [];       // {t_ns, tx (hex), rx: the receive kept with it (its count) or null, ended, closed}: the
                               // last ones (PlaySession.trim cuts it after the step records)
    this.transfers_n = 0;      // the transfers, all of them
    this.ends = [];            // transfers ended, not delivered yet (the transfers' records)
    this.kept = null;          // the receive kept {count, buf, t_ns}
    this.closes = 0;
    this.mapped = false;       // H-SIOMAP ran here
    this.page = null;          // the register page allowed
    this.flash = null;         // S-SHOEFLASH: the flash on the shoe (shoeflash.mjs ShoeFlash), or null
    this.flash_used = false;   // the input has put one on in this session
    this.flash_forms = false;  // and one of the new or the relative form
    this.arriving = null;      // a flash's reply on its way {t, bytes, kept}
    this.replies = 0;          // replies delivered
    this.after_pre = false;    // a pre-flash came since the last main light
    this.lights = [];          // the light commands no exposure has taken yet {pre, gv} (shoeflash.mjs)
  }
  // the input's flash (shoeflash.mjs flashSource's fields), or null: the shoe empty. A flash put on is a new one
  set_flash(flash) {
    const f = flash === null ? null : new ShoeFlash(flash);
    this.events ??= f && this.event_tables();
    this.flash = f;
    if (f) this.flash_used = true;
    else this.arriving = null;
    this.after_pre = false;
    if (f && f.flash.form !== 'old') this.flash_forms = true;
    this.lights = [];
  }
  // the first-byte event's tables [flag, bits, count] of the running body, from its registration (SHOE_E143.event)
  event_tables() {
    const at = SHOE_E143.event - 0x50000000, c = this.lab.image.subarray(at, at + 0x1D), u = (o) => (c[o] | c[o + 1] << 8 | c[o + 2] << 16 | c[o + 3] << 24) >>> 0;
    const want = { 0: [0x14, 0x54, 0xFC, 0xDE], 8: [0xF3, 0x52, 0xFC, 0xDE], 16: [0xF3, 0xC2, 0xFC, 0xDC], 24: [0xF3, 0xD0, 0xDE] };
    for (const [o, b] of Object.entries(want)) if (b.some((x, k) => c[Number(o) + k] !== x)) throw new ShoeError(`S-SHOEFLASH: ${h8(SHOE_E143.event)} is not the first-byte event's registration (${bytesHex(c)})`);
    return [u(4), u(12), u(20)];
  }
  // H-SIOMAP (if the map word is still 0), index 6's register page in the stub's allow table, the hooks, the idle step
  bring_up() {
    const lab = this.lab, sim = lab.sim, S = SHOE_E143;
    if (!sim.u32(this.f.channels)) {
      lab.call(this.f.map_init, null, null, null, 20000);
      this.mapped = true;
    }
    // (2026-12-05, docs/hle-gaps/4.1.md 4.1.34) the body's places by the starts the rule sioDriver reads: the index
    // records are what the transfer start adds (`add REC,a1` at +11), and mode 0's starts are entry 0 of the tables it
    // and the receive start load (`mov TX,a1` at +24, +23); A() placed them on E146 and E147 (X), checked here
    const img = lab.image, at = (a) => (img[a - 0x50000000] | img[a - 0x4FFFFFFF] << 8 | img[a - 0x4FFFFFFE] << 16 | img[a - 0x4FFFFFFD] << 24) >>> 0;
    const read = { records: at(this.f.tx_start + 11), tx: disasm(sim.u32(at(this.f.tx_start + 24)) >>> 0), rx: disasm(sim.u32(at(this.f.rx_start + 23)) >>> 0) };
    for (const k of ['records', 'tx', 'rx']) if (read[k] !== S[k]) throw new ShoeError(`S-HOTSHOE: the driver's ${k} by the starts ${h8(this.f.tx_start)} / ${h8(this.f.rx_start)} is ${h8(read[k])}, not ${h8(S[k])}`);
    const c = img.subarray(S.channel_store - 0x50000000, S.channel_store - 0x50000000 + 4);
    if (c[0] !== 0x80 || c[2] !== 0xFC || c[3] !== 0x82) throw new ShoeError(`S-HOTSHOE: ${h8(S.channel_store)} is not STB's channel store (mov imm8,d0; movbu d0,(abs32))`);
    const channel = c[1];
    this.channel = channel;
    const map = sim.u32(this.f.channels) >>> 0, index = map ? sim.read(map + 2 * channel, 1)[0] : null;
    if (index !== S.index) throw new ShoeError(`H-SIOMAP: PER_SIO's channel ${channel} has the controller index ${index} (map ${h8(map)}), not ${S.index}`);
    this.page = allowIndexPage(sim, S.index, (what) => new ShoeError(`S-HOTSHOE: ${what}`));
    lab.hook(S.tx, (h, r) => this._tx(h, r), 'S-HOTSHOE transfer');
    lab.hook(S.rx, (h, r) => this._rx(h, r), 'S-HOTSHOE receive');
    lab.observe(S.close, (l, r) => { if ((r.d0 & 0xFF) === S.index) this._close(); }, 'S-HOTSHOE close');
    lab.lt.idle_steps.push(() => this.idle_step());
  }
  // The flash's light for an exposure, {gv} (scene.mjs A-FLASHLIGHT), or null without a light command for it: the next
  // pre-flash of the metering (take.mjs S-STBCAM), in the commands' order; and the picture's, of the last main command,
  // which leaves no command behind
  preflash() {
    const k = this.lights.findIndex((l) => l.pre);
    return k < 0 ? null : { gv: this.lights.splice(k, 1)[0].gv };
  }
  mainflash() {
    const l = this.lights.findLast((x) => !x.pre);
    this.lights = [];
    return l ? { gv: l.gv } : null;
  }
  fail(r, what) { throw new ShoeError(`S-HOTSHOE: ${what} from ${where(r.mdr)}`); }
  record_byte(index, at) { return this.lab.sim.read(SHOE_E143.records + RECORD * index + at, 1)[0]; }
  _tx(h, r) {
    const S = SHOE_E143, index = r.d0 & 0xFF;
    if (index !== S.index) return this.lab.passthrough(r);
    const n = r.d1 & 0xFFFF, kind = this.record_byte(index, KIND);
    if ((r.a1 & 0xFF) !== 0) this.fail(r, `a polled transfer (a1 ${r.a1 & 0xFF}) on index ${index}: only the start the interrupt ends is modelled`);
    if (!n || !r.a0) this.fail(r, `a transfer of ${n} bytes from ${h8(r.a0)} on index ${index}`);
    if (kind === 1) this.fail(r, `a transfer on index ${index} of kind 1, whose end turns the line round (0x5005e9e5..0x5005ea72): not modelled`);
    if (this.record_byte(index, MODE) !== 0) this.fail(r, `mode 0's start on index ${index} in mode ${this.record_byte(index, MODE)}`);
    const tx = bytesHex(this.lab.sim.read(r.a0 >>> 0, n));
    const t = { t_ns: this.lab.lab_time(), tx, rx: this.kept && !this.kept.taken ? this.kept.count : null, ended: false, closed: false };
    this.transfers.push(t);
    this.transfers_n += 1;
    if (this.flash) {
      let bytes;
      try { bytes = this.flash.answer(this.lab.sim.read(r.a0 >>> 0, n), t.rx ?? 0); } catch (e) { if (!(e instanceof RangeError)) throw e; this.fail(r, `S-SHOEFLASH: ${e.message}`); }
      if (bytes) this.arriving = { t, bytes, kept: this.kept };
      t.reply = bytes && bytesHex(bytes);
      if (/^55(87|0b)/.test(tx)) this.after_pre = false;   // none comes between a pre-flash and its main light (X)
      let l = null;
      try { l = lightOf(this.lab.sim.read(r.a0 >>> 0, n), this.flash.flash.form, this.after_pre); } catch (e) { if (!(e instanceof RangeError)) throw e; this.fail(r, `S-SHOEFLASH: ${e.message}`); }
      if (l) { this.lights.push(l); this.after_pre = l.pre; t.light = l; }
    }
    if (this.kept) this.kept.taken = true;
    this.ends.push(t);
    h.finish_calls(r, {});
  }
  _rx(h, r) {
    const S = SHOE_E143, index = r.d0 & 0xFF;
    if (index !== S.index) return this.lab.passthrough(r);
    const count = r.d1 & 0xFFFF;
    if (this.kept) this.fail(r, `a second receive on index ${index} while one of ${this.kept.count} bytes is kept`);
    if (!count || !r.a0) this.fail(r, `a receive of ${count} bytes into ${h8(r.a0)} on index ${index}`);
    this.kept = { count, buf: r.a0 >>> 0, t_ns: this.lab.lab_time(), taken: false };
    h.finish_calls(r, {});
  }
  // the index's close: the kept receive dropped (the close resets the controller's directions, 0x5005e56e /
  // 0x5005e5ac)
  _close() {
    this.kept = null;
    this.arriving = null;
    this.closes += 1;
    const last = this.transfers.at(-1);
    if (last) last.closed = true;
  }
  // the lab task's idle point (src/lab/kernel.mjs LabTask idle_steps): one transfer's end, as mode 0's transmit handler
  // ends it (0x5005ea80..0x5005ea99: the index's transmit completion, d0 the index, when one is registered)
  idle_step() {
    if (!this.ends.length) return this.arriving ? this._arrive() : false;
    const lab = this.lab, S = SHOE_E143, t = this.ends.shift();
    t.ended = true;
    const fn = lab.sim.u32(S.tx_done + 4 * S.index) >>> 0;
    if (fn) K.in_interrupt(lab.lt, () => lab.calls(disasm(fn), { d0: S.index }, ISR_SP, ISR_CALLER, LIMIT));
    return 'ready';
  }
  // a flash's reply, after its request's end, as mode 0's receive handler delivers it (the comment above)
  _arrive() {
    const lab = this.lab, sim = lab.sim, i = 4 * SHOE_E143.index, { bytes, kept } = this.arriving, [flag, bits, count] = this.events.map((t) => t + i);
    this.arriving = null;
    this.kept = null;
    this.replies += 1;
    sim.write(kept.buf, bytes);
    const id = sim.u32(flag) >>> 0, n = sim.u32(count) >>> 0, mask = sim.u32(bits) >>> 0, fn = sim.u32(SHOE_E143.rx_done + i) >>> 0;
    if (id && n >= bytes.length) throw new ShoeError(`S-SHOEFLASH: a first-byte event of ${n} bytes for a receive of ${bytes.length}`);
    K.in_interrupt(lab.lt, () => {
      if (id && n) {
        const rc = K.isr_call(lab.lt, K.SVC.iset_flg, { d0: id, d1: mask });
        if (rc !== K.E_OK) throw new ShoeError(`S-SHOEFLASH: iset_flg(${id}, ${mask}) = ${rc}`);
        for (const a of [flag, bits, count]) sim.write(a, pack('<I', 0));
      }
      if (fn) lab.calls(disasm(fn), { d0: SHOE_E143.index }, ISR_SP, ISR_CALLER, LIMIT);
    });
    return 'ready';
  }
  // lab time, ms of it, inside a step (as the lens's start runs it, src/lab/lens.mjs run)
  run(ms) {
    const lab = this.lab;
    lab.step_storm += Math.ceil(ms * N.WAIT_STORM_PER_MS);
    lab.lt.elapse_until(lab.lab_time() + ms * 1e6, () => lab.lab_time(), (x) => lab.run_to_event(x), N.STEP_HOOKS * 4 + ms * N.WAIT_HOOKS_PER_MS);
  }
  status() { return { transfers: this.transfers_n, last: this.transfers.at(-1) ?? null, kept: this.kept && this.kept.count, closes: this.closes, page: this.page && h8(this.page), ...(this.flash_used && { flash: this.flash && this.flash.status(), replies: this.replies }) }; }
}
