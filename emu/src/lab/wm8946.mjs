// The sound IC at the far end of PER_SIO's channel 14 (S-WM8946; with the audio hardware, --audio auto or on, E143;
// docs/hle-gaps/4.5.md 4.5, 4.5.9). The firmware names the chip a Wolfson WM8946 (the string
// "dev_ctrl_wm8946_sub_adj_calc_adcvol", D), a name left over: the registers it programs are the WM8962's (below). Its
// register access exec_data 0x50a632c5 opens the channel with a callback (0x5005f0f7(14, 0x50a63385, the frame word);
// 1 back means busy, and it retries), and the callback 0x50a63385 configures it (0x5005f4ae: 4 MHz, configuration 0xa33dac60) and sends one frame from the buffer 0xa33dcd60
// (0x5005f587, descriptor 0xa33dac70): a write is four bytes {address high, address low, data high, data low}
// (directions 1, 4 bytes, the end callback 0x50a634eb); a read sends the two address bytes with bit 7 of the first set
// and receives two data bytes (directions 3, 2 + 2 bytes, no transmit callback). The configuration gives such a channel
// PER_SIO's mode 1 (0x5005f532: its bytes +1, +4 and both directions in +5), in which the transfer sets the receive at
// the buffer 0xa33dcd64, copies the bytes sent there and moves the receive past them (0x5005f6bb..0x5005f6e3 ->
// 0x5005df20, D): the buffer ends as {address high, address low, data high, data low}, and the receive's callback
// 0x50a63521 packs the four at 0xa33dcd68, whose low half exec_data hands back (0x50a6335d, D). Until 2026-12-26 the
// lab put the data at the buffer's start, and every read gave 0 (test/test_soundic.mjs). PER_SCPU's channel is in
// mode 3 (its byte +1 is 0, X), which copies nothing: S-SIO2's answers go to the buffer's start. Chip select is
// GPIO 139 / 140 (0x50a62d89, 0x50a62dc8, native).
// exec_data waits for flag (0x60042f76) bit 24, which the end callbacks set, with a timeout of 3000, then closes the
// channel (0x5005f25f) (D). The register lists the driver runs (executor 0x50a63ecc) keep a shadow of what they write
// at 0xa33dcd6c (D), so reads are rare (I).
//
// The seam is PER_SIO's channel API, as S-SIO2's for PER_SCPU's channel (src/lab/scpulink.mjs), on top of whose hooks
// this one sits: open, configure, transfer and close of channel 14 are served, the other channels' calls go on to
// S-SIO2 and natively. (Not the driver's transfer starts S-SIOIIC serves, src/lab/sio.mjs: on E143 PER_SIO's own
// configure already writes the channel's controller registers, which the lab does not model, X: a lab-stub denial of
// 0x9a100028 from 0x5005d7cf at the codec's first configure.) The open calls the callback with its argument and
// answers 0; a transfer's bytes go to the chip at once, and its end is delivered at the MN's next idle point
// (A-SIOIIC-1's rule), in interrupt context: the receive's callback with a0 the descriptor, then the transmit's with a0
// its argument (descriptor +16), as PER_SIO's glue calls them (S-SIO2's order). Another form of call on channel 14 (a
// transfer of other directions or counts, a blocking one, a configure or transfer while closed) stops the session.
//
// The chip: 16-bit registers with the WM8962's map (docs/hle-gaps/4.5.md 4.5.9; the public register descriptions are
// the data sheet WM8962B, Rev 4.2, and Linux's sound/soc/codecs/wm8962.h). The firmware's own table of reset values
// (soundIcReset, src/fw/facts-audio.mjs) fits that map; its chip ID, 0x1804 in R15, is no public part's, so the part is
// a customer's variant (I). R<n> is register n, decimal, as there. What the model does beside keeping a value:
// - it starts with the body's reset table (R0 to R767). A write of R15 is a software reset: the table again, but for
//   R114 to R152, which a write of R127 (the PLLs' reset) puts back. Neither keeps the value written, so R15 reads the ID;
// - R1's bits 15 to 9, CUST_ID and CHIP_REV, keep the table's value over a write;
// - R5 bit 3 and R49 bit 4 are one bit, the DAC's mute;
// - a volume counts from the write that sets an update bit: bit 8 of either register of its pair (R0 / R1 the input
//   PGAs, R2 / R3 the headphone's, R10 / R11 the DACs, R21 / R22 the ADCs, R40 / R41 the speaker's), or R49 bit 2 for
//   the speaker's (level). An update bit reads back as written (?: the driver reads none);
// - a register from R768 on holds what the session wrote; the lab takes no reset value for it (the driver's copy of the
//   table has one halfword more, at R768's place: src/fw/facts-audio.mjs soundIcReset), so a read of one not written,
//   or not since a reset, stops the session.
// The write sequencer is not run (A-WM8946-2): the power-on list starts it twice (R90 = 0x80 and 0x92, its built-in
// sequences "DAC to Headphone Power Up" and "Analogue Input Power Up"), and on a camera it then writes registers by
// itself: R7, R25, R26, R28, R32, R33, R60, R61, R69 and the mute. The list sets those the outputs depend on again after
// its two waits (0x60a8b11c, D), and the driver's own shadow does not have the sequences' writes either.
//
// What the registers do to the sound is src/lab/codecgain.mjs's: the lab applies the output's gains to the PCM it takes
// from the audio port. `starts` keeps the output volume registers the session wrote (output_vol_list 0x60dc5298: 0x0a,
// 0x0b, 0x28, 0x29, 0x47, D), with 0x05 (bit 3 the mute: the lists 0x60dc76d0 and 0x60dc76ec, D), as they stand at each
// TX start of the port.
//
// With --cpu2 native (docs/hle-gaps/4.6.md 4.6.7) AUD_WAKEUP's power-on list runs on core 2 and calls the same four
// entries there; core 2's stops serve channel 14 with the same channel and chip (serve_cpu2). A transfer ends on the
// core that has the channel's end interrupt: the list's sender names it, core 2 before its first frame and after each
// delay, core 0 before a delay and after the last frame (0x5005f48d(14, 2) and (14, 0) at 0x50a630b3, 0x50a630ea and
// 0x50a63127), which reaches 0x5002e84e and there the interrupt's level register in that core's bank of the interrupt
// controller, 0 in the others (D); the lab's controller has what it wrote. (The choice first asks whether the unit is
// in use, through a pointer that PER_SIO's init sets, 0x5005d5cc. The lab does not run that init and makes this one
// store of it. The open and the close of the units it runs natively, 5 and 6, ask the same way, 0x5005d74f and
// 0x5005e655: since the store they set bit 8 of the unit's first register, 0x5005d77f, X.) Where that is core 2, the
// end raises the interrupt's line, core 2's kernel takes it and calls PER_SIO's handler, and at the function that
// handler calls with the unit (0x5005e8db, sioUnits) the end's callback runs in place of the controller's registers,
// which the lab does not model (A-WM8946-1: both callbacks, a receive's and a transmit's, come by the unit's first
// interrupt, one each time, the frame's bits at the configured clock after its start: 8 us for 32 bits at 4 MHz). They
// set the waiter's flag through 0x50a6435b (iset_flg 0x5002bd77 in interrupt context, else set_flg 0x5002bd01; D). Else
// the end comes on CPU 0 as above.
import { A, MODEL_INFO, refuseUnmapped } from '../fw/model.mjs';
import { FirmwareError, ISR_CALLER, ISR_SP, disasm, runtime, where } from './hle.mjs';
import * as K from './kernel.mjs';
import { bytesHex } from '../util/bytes.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { sioUnitIrq, sioUnits, soundIcChannel, soundIcReset, soundIcResetValues } from '../fw/facts-audio.mjs';
import { SIO_OPEN, SIO_CONFIG, SIO_TRANSFER, SIO_CLOSE } from './scpulink.mjs';

export class Wm8946Error extends FirmwareError {}

// PER_SIO's channel of the sound IC, where exec_data opens it: 14 on E143 and E146, 13 on E147 (src/fw/models.mjs
// audio.codec_channel, D), elsewhere the rule's (soundIcChannel): 3 on E134, E137, E139, E144 and E148
const EXEC_DATA = A(0x50A632C5);
const codecChannel = (image) => MODEL_INFO.audio?.codec_channel ?? ruleOf(image, 'soundIcChannel', () => soundIcChannel(image, EXEC_DATA, SIO_OPEN));
export const VOLUME_REGS = [0x0a, 0x0b, 0x28, 0x29, 0x47], MUTE_REG = 0x05, MUTE_BIT = 1 << 3;
const READ = 0x80, DESC_BYTES = 28, CONFIG_BYTES = 16, LOG_KEPT = 64, STARTS_KEPT = 64;
// R15 and R127 the resets, the registers R127's is for, R1's read-only bits, R49 with the mute's other place
const SW_RESET = 15, PLL_RESET = 127, PLL_REGS = [114, 152], ID_REG = 1, ID_BITS = 0xfe00, CLASS_D = 49, CLASS_D_MUTE = 1 << 4;
// the pairs of volume registers (left, right), their update bit, and R49's for the speaker's
export const PAIRS = { input: [0, 1], headphone: [2, 3], dac: [10, 11], adc: [21, 22], speaker: [40, 41] };
const UPDATE = 1 << 8, CLASS_D_UPDATE = 1 << 2;
const WSEQ_START = 90, WSEQ_START_BIT = 1 << 7;
const TABLE_REGS = 768;

// the chip: transfer(tx, rx count) -> the bytes received. reset: the body's table of reset values, R0 first (null: none
// known, and a register not written is refused)
export class Wm8946 {
  constructor({ reset = null } = {}) {
    if (reset !== null && reset.length !== TABLE_REGS) throw new Wm8946Error(`S-WM8946: a reset table of ${reset.length} registers, not ${TABLE_REGS}`);
    this.reset = reset;
    this.regs = new Map();                // register -> its 16-bit value, where it is known
    this.level = {};                      // PAIRS' names -> [left, right], the registers' values at their last update
    this.written = new Set();             // the registers written in the session
    this.writes = 0; this.reads = 0;
    this.sequences = 0;                   // the write sequencer's starts, not run (A-WM8946-2)
    this.log = [];                        // the newest operations: [op, register, value]
    this.changed = null;                  // called after each write (codecgain.mjs OutputStage)
    this.starts = [];                     // the newest TX starts of the port: {t_ns, volume, mute (null: 0x05 not known)}
    for (let r = 0; r < TABLE_REGS; r++) this.restore(r);
    for (const name of Object.keys(PAIRS)) this.update(name);
  }
  note(op, reg, v) { this.log.push([op, reg, v]); if (this.log.length > LOG_KEPT) this.log.shift(); }
  restore(r) { if (this.reset === null) this.regs.delete(r); else this.regs.set(r, this.reset[r]); }
  update(name) { this.level[name] = PAIRS[name].map((r) => this.regs.get(r)); }
  // a write as the chip takes it
  write(reg, v) {
    if (reg === SW_RESET) {
      for (const r of [...this.regs.keys()]) if (r >= TABLE_REGS) this.regs.delete(r);
      for (let r = 0; r < TABLE_REGS; r++) if (r < PLL_REGS[0] || r > PLL_REGS[1]) this.restore(r);
      for (const name of Object.keys(PAIRS)) this.update(name);
      return;
    }
    if (reg === PLL_RESET) { for (let r = PLL_REGS[0]; r <= PLL_REGS[1]; r++) this.restore(r); return; }
    if (reg === ID_REG && this.reset !== null) v = v & ~ID_BITS | this.reset[ID_REG] & ID_BITS;
    this.regs.set(reg, v);
    const other = (r, bit, on) => { if (this.regs.has(r)) this.regs.set(r, this.regs.get(r) & ~bit | (on ? bit : 0)); };
    if (reg === MUTE_REG) other(CLASS_D, CLASS_D_MUTE, v & MUTE_BIT);
    if (reg === CLASS_D) { other(MUTE_REG, MUTE_BIT, v & CLASS_D_MUTE); if (v & CLASS_D_UPDATE) this.update('speaker'); }
    for (const [name, pair] of Object.entries(PAIRS)) if (pair.includes(reg) && v & UPDATE) this.update(name);
    if (reg === WSEQ_START && v & WSEQ_START_BIT) this.sequences += 1;
  }
  transfer(tx, rx) {
    if (tx.length === 4 && rx === 0 && !(tx[0] & READ)) {
      const reg = tx[0] << 8 | tx[1], v = tx[2] << 8 | tx[3];
      this.write(reg, v);
      this.written.add(reg);
      this.writes += 1;
      this.note('write', reg, v);
      this.changed?.();
      return new Uint8Array(0);
    }
    if (tx.length === 2 && rx === 2 && (tx[0] & READ)) {
      const reg = (tx[0] & ~READ) << 8 | tx[1];
      if (!this.regs.has(reg)) throw new Wm8946Error(`S-WM8946: a read of register 0x${reg.toString(16)}, which ${reg < TABLE_REGS ? 'was not written in this session' : 'the reset table does not have and this session did not write'}: its value on the camera is not known (?)`);
      const v = this.regs.get(reg);
      this.reads += 1;
      this.note('read', reg, v);
      return Uint8Array.of(v >> 8, v & 0xff);
    }
    throw new Wm8946Error(`S-WM8946: a transfer of ${bytesHex(tx)} receiving ${rx} bytes: not a frame of the firmware's register access (src/lab/wm8946.mjs)`);
  }
  // the output volume registers the session wrote
  volume() { return Object.fromEntries(VOLUME_REGS.filter((r) => this.written.has(r)).map((r) => [`0x${r.toString(16).padStart(2, '0')}`, this.regs.get(r)])); }
  // the port's TX starts at t: the registers that set how loud it will be, as they stand
  tx_start(t) {
    const m = this.regs.get(MUTE_REG);
    this.starts.push({ t_ns: t, volume: this.volume(), mute: m === undefined ? null : (m & MUTE_BIT) !== 0 });
    if (this.starts.length > STARTS_KEPT) this.starts.shift();
  }
  status() { return { writes: this.writes, reads: this.reads, registers: this.written.size, volume: this.volume(), last: this.log.at(-1) ?? null, start: this.starts.at(-1) ?? null }; }
}

// the body's reset values of the chip, from its firmware
function resetTable(image) {
  const f = ruleOf(image, 'soundIcReset', () => soundIcReset(image));
  if (f === null) throw new Wm8946Error('S-WM8946: the image has no table of the sound IC\'s reset values (soundIcReset, src/fw/facts-audio.mjs)');
  return soundIcResetValues(image, f);
}

// S-WM8946's channel: PER_SIO's channel API for channel 14, on top of S-SIO2's hooks
export class CodecLink {
  constructor(lab, chip = new Wm8946({ reset: resetTable(lab.image) })) {
    this.lab = lab; this.chip = chip;
    this.channel = codecChannel(lab.image);
    this.open = false; this.config = null;
    this.ends = [];                       // transfers ended, their callbacks not yet run: {rx, tx, desc, arg}
    this.end2 = null;                     // core 2's end interrupt (serve_cpu2): {irq, due (lab ns), calls: [callback, its a0] not yet run}
    this.ended = { cpu0: 0, cpu2: 0 };    // the transfers whose end each core got
    this.transfers = 0;
    this.transfers2 = 0;                  // of them, core 2's (--cpu2 native)
    this.cpu2_calls = null;               // core 2's calls of channel 14, by kind (--cpu2 native)
  }
  sim() { return this.lab.sim; }
  bring_up() {
    const lab = this.lab;
    for (const a of [EXEC_DATA, SIO_OPEN, SIO_CONFIG, SIO_TRANSFER, SIO_CLOSE]) refuseUnmapped(a, 'S-WM8946');
    // over S-SIO2's hook where it has one (a body whose PER_SCPU runs over the link), else over the native call
    const layer = (at, mine, name) => {
      const below = lab.hooks.has(runtime(at)) ? null : (h, r) => lab.passthrough(r);
      if (below) lab.hook(at, (h, r) => (mine(r) ? mine(r)(h, r) : below(h, r)), name);
      else lab.wrap(at, (prev) => (h, r) => (mine(r) ? mine(r)(h, r) : prev(h, r)), name);
    };
    const byD0 = (fn) => (r) => ((r.d0 & 0xFF) === this.channel ? fn : null);
    const byA0 = (fn) => (r) => (this.sim().read(r.a0 >>> 0, 1)[0] === this.channel ? fn : null);
    // CPU 0's returns: d0, or the open's callback through calls and then 0
    const ret0 = (h, r) => ({ finish: (d0) => h.finish(r, { d0 }), after: (fn, a0) => h.finish_after(r, disasm(fn), { a0 }) });
    layer(SIO_OPEN, byD0((h, r) => this._open(r, ret0(h, r))), 'S-WM8946 open');
    layer(SIO_CONFIG, byA0((h, r) => this._config(r, ret0(h, r))), 'S-WM8946 configure');
    layer(SIO_TRANSFER, byA0((h, r) => this._transfer(r, ret0(h, r))), 'S-WM8946 transfer');
    layer(SIO_CLOSE, byD0((h, r) => this._close(r, ret0(h, r))), 'S-WM8946 close');
    lab.lt.idle_steps.push(() => this.idle_step());
  }
  // --cpu2 native (src/lab/cpu2.mjs): the same four calls of channel 14 from core 2 (AUD_WAKEUP's power-on list,
  // 0x50a62e27), at core 2's stops on PER_SIO's entries; the other channels' calls run natively there. One channel
  // and one chip for both cores, as PER_SIO keeps one channel state for every core (its open records the opener's
  // core, 0x5005f1ff, and its close calls a queued opener's callback on that core, 0x5005f396..0x5005f3ab, D).
  serve_cpu2(cpu2) {
    const R = (api) => ({ d0: api.R[0] >>> 0, a0: api.R[4] >>> 0, a1: api.R[5] >>> 0, mdr: api.R[11] >>> 0 });
    const ret2 = (api) => ({ finish: (d0) => cpu2.finish(api, d0), after: (fn, a0) => cpu2.finish_after(api, fn, { 4: a0 }) });
    const ch = (api, r, byD0) => (byD0 ? r.d0 & 0xFF : api.read(r.a0, 1)[0]) === this.channel;
    const stop = (name, byD0, op) => (api) => {
      const r = R(api);
      if (!ch(api, r, byD0)) return 'step';
      this.cpu2_calls[name] += 1;
      op(r, ret2(api));
      return 'go';
    };
    this.cpu2_calls = { open: 0, configure: 0, transfer: 0, close: 0 };
    cpu2.add_stops([
      [runtime(SIO_OPEN), 'S-WM8946 open (core 2)', stop('open', true, (r, ret) => this._open(r, ret))],
      [runtime(SIO_CONFIG), 'S-WM8946 configure (core 2)', stop('configure', false, (r, ret) => this._config(r, ret))],
      [runtime(SIO_TRANSFER), 'S-WM8946 transfer (core 2)', stop('transfer', false, (r, ret) => this._transfer(r, ret, 2))],
      [runtime(SIO_CLOSE), 'S-WM8946 close (core 2)', stop('close', true, (r, ret) => this._close(r, ret))]]);
    // the channel's end interrupt on core 2
    const { image, sim } = this.lab, f = ruleOf(image, 'sioUnits', () => sioUnits(image));
    if (f === null) throw new Wm8946Error('S-WM8946: the image has no map of PER_SIO\'s channels to units (sioUnits, src/fw/facts-audio.mjs)');
    if (sim.u32(f.rows) === 0) sim.write(f.rows, sim.read(f.set, 4).slice());
    const map = sim.u32(f.units), unit = map ? sim.read(map + 2 * this.channel, 1)[0] : null;
    if (!unit) throw new Wm8946Error(`S-WM8946: PER_SIO's map of channels to units (0x${map.toString(16)}) has none for channel ${this.channel}`);
    const { irq, handler } = sioUnitIrq(image, f, unit), intc = sim.m.devices.intc;
    this.end2 = { irq, due: Infinity, calls: [] };
    intc.drive(irq);
    sim.m.devices.clock.add({ next: () => this.end2.due, fire: () => { this.end2.due = Infinity; intc.setLine(irq, true); } });
    cpu2.add_stops([[handler, 'S-WM8946 end (core 2)', (api) => {
      const { calls, due } = this.end2;
      if ((api.R[0] & 0xFF) !== unit || !calls.length || due !== Infinity) return 'step';
      const [fn, a0] = calls.shift();
      intc.setLine(irq, calls.length > 0);
      return cpu2.finish_after(api, fn, { 4: a0 });
    }]]);
  }
  // the end interrupt is core 2's: its level register in core 2's bank is set (above)
  ends_on_cpu2() { return this.end2 !== null && this.lab.sim.m.devices.intc.level[2][this.end2.irq] !== 0; }
  fail(r, what) { throw new Wm8946Error(`S-WM8946: ${what} from ${where(r.mdr)}`); }
  // r: the call's {d0, a0, a1, mdr}; ret: the calling core's returns; core: the calling core
  _open(r, ret) {
    if (this.open) this.fail(r, `open of channel ${this.channel}, open already`);
    this.open = true;
    if (r.a0) ret.after(r.a0 >>> 0, r.a1); else ret.finish(0);
  }
  _config(r, ret) {
    const b = this.sim().read(r.a0 >>> 0, CONFIG_BYTES), dv = new DataView(b.buffer, b.byteOffset, CONFIG_BYTES);
    if (!this.open) this.fail(r, `configuration of channel ${this.channel} while it is closed`);
    this.config = { clock: dv.getUint32(12, true), bytes: bytesHex(b) };
    ret.finish(0);
  }
  _transfer(r, ret, core = 0) {
    const sim = this.sim(), d = sim.read(r.a0 >>> 0, DESC_BYTES), dv = new DataView(d.buffer, d.byteOffset, DESC_BYTES);
    const [, dirs, txN, rxN] = d, [txBuf, rxBuf, txCb, txArg, rxCb] = [4, 8, 12, 16, 20].map((o) => dv.getUint32(o, true));
    if (!this.open || !this.config) this.fail(r, `transfer on channel ${this.channel} before its open and configuration`);
    const write = dirs === 1 && txN === 4 && txBuf && txCb && txCb !== 0xFFFFFFFF;
    const read = dirs === 3 && txN === 2 && rxN === 2 && txBuf && rxBuf && rxCb && rxCb !== 0xFFFFFFFF && txCb !== 0xFFFFFFFF;
    if (!write && !read) this.fail(r, `transfer ${bytesHex(d)}: only the register access's write (4 bytes) and read (2 + 2 bytes), ended by interrupt, are modelled`);
    const sent = sim.read(txBuf, txN).slice(), back = this.chip.transfer(sent, read ? rxN : 0);
    if (read) sim.write(rxBuf, Uint8Array.of(...sent, ...back));         // PER_SIO's mode 1: behind the bytes sent
    this.transfers += 1;
    if (core) this.transfers2 += 1;
    const e = { rx: read ? rxCb : 0, tx: txCb, desc: r.a0 >>> 0, arg: txArg };
    if (this.ends_on_cpu2()) {
      if (this.end2.calls.length) this.fail(r, `a transfer on channel ${this.channel} before the end of the last`);
      this.ended.cpu2 += 1;
      for (const [fn, a0] of [[e.rx, e.desc], [e.tx, e.arg]]) if (fn) this.end2.calls.push([fn, a0]);
      this.end2.due = this.lab.sim.m.devices.clock.t + Math.round(8 * (txN + (read ? rxN : 0)) * 1e9 / this.config.clock);
    } else { this.ended.cpu0 += 1; this.ends.push(e); }
    ret.finish(0);
  }
  _close(r, ret) {
    if (!this.open) this.fail(r, `close of channel ${this.channel} while it is closed`);
    this.open = false;
    ret.finish(0);
  }
  // the lab task's idle point: a transfer's end
  idle_step() {
    if (!this.ends.length) return false;
    const e = this.ends.shift(), lab = this.lab;
    K.in_interrupt(lab.lt, () => {
      if (e.rx) lab.calls(disasm(e.rx), { a0: e.desc }, ISR_SP, ISR_CALLER, 5000);
      if (e.tx) lab.calls(disasm(e.tx), { a0: e.arg }, ISR_SP, ISR_CALLER, 5000);
    });
    return 'ready';
  }
  status() { return { open: this.open, transfers: this.transfers, ...(this.cpu2_calls && { cpu2: { ...this.cpu2_calls, transfers: this.transfers2 } }), clock: this.config?.clock ?? null, ...this.chip.status() }; }
}
