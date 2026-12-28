// PER_SIO's serial controllers at register level, for a boot (S-PERSIO; the machine's boot option, bin/boot.mjs;
// docs/hle-gaps/4.6.md 4.6.40). The sessions serve the chips at the driver's API instead (S-SIO2, S-SIOIIC,
// src/lab/sio.mjs); here PER_SIO's driver and its interrupt handlers run natively. Addresses E143's; D unless tagged.
// A unit has two sides. The words of a unit that are not named below are refused.
// - The FIFO side (interrupt handler 0x5005e8db for both directions; IRQs rx, tx):
//     +0x00 control, +0x04 clock divider (0x5005efe9), +0x48, +0x4c, +0x54, +0x58  storage
//     +0x08 receive data, +0x0c bytes received (0x5005e34c), +0x10 receive threshold, +0x14 its interrupt: bit 7
//     enable, bit 16 pending
//     +0x18 transmit data, +0x1c free places (0x5005de3f), +0x20 transmit threshold, +0x28 its interrupt: bit 7 at the
//     threshold, bit 15 at the end, bit 16 pending
//     +0x40 bit 15 transmit on, bit 14 receive on, bit 11 the clocked modes (0x5005d9d2; the asynchronous mode's set-up
//     0x5005d812 leaves it clear)
//     +0x44 bit 15 busy (0x5005dc7f, 0x5005e5da)
//     +0x50 errors and ends, written back to clear: 0 here, for the model makes no error and its pending bits follow
//     the FIFOs (A-PERSIO-1)
//   A-PERSIO-1 (I): a pending bit is not latched: a direction's is set while its enabled condition holds (receive: at
//   least the threshold's bytes, one with a threshold of 0; transmit: at most the threshold's bytes left; the end:
//   nothing left and nothing on the wire). The handler clears the enables before it does anything else (0x5005e514),
//   which ends either reading of it.
//   A-PERSIO-2 (I): the bytes written are sent in bursts: what the driver has put in when it has enabled an interrupt,
//   filled the FIFO, or let two bytes' times pass without another write. A burst takes its bytes' time at the divider's
//   rate; the far end sees it whole and its answer is there at the end. The driver splits a transfer at the FIFO's size
//   by itself, so no byte's order changes.
//   A-PERSIO-3 (I): the driver starts a burst first and selects the far end after (the IS controller's CS, 0x50144b2d
//   before 0x50144b44). The lab's time counts the other cores' instructions too (A-CORETIME), so a turn of theirs in
//   between makes that gap longer than the burst (X); a burst whose far end is not selected (hold()) then ends when it
//   is, at most HOLD_NS later.
//   In a clocked mode with receive on, each byte sent brings one in: the far end's, or 0 with none (an idle line, I).
//   An asynchronous unit receives nothing by itself.
// - The IIC side (handlers 0x5005eb33 and 0x5005ef4f; one IRQ, iic):
//     +0x80 set-up, bit 3 a restart after the byte written with it, bits 13:12 on (0x5005da75); +0x84 clock; +0x98,
//     +0x9c, +0xa0  storage
//     +0x88 the byte received, +0x8c the byte to send, whose write starts it (a receive's is a dummy, 0x5005e30d,
//     0x5005efba)
//     +0x90 bit 0 the acknowledge (0 yes): the chip's after a byte sent, the controller's own for one received; bit 5 a
//     stop; bits 5 and 7 busy (0x5005ecfa), 0 here: the stop takes no time (I)
//     +0x94 bit 0 a byte done, written 1 to clear; bit 1 the interrupt's enable (I: 0x5005de22 writes 3 before an
//     interrupt-driven transfer, the polled one never sets it)
//   The restart: the handler takes the list's position n (the address byte's place, 2 in {address, register, address}),
//   sets bit 3 with the byte n - 1 and clears it before the byte n (0x5005ec0f..0x5005ec33, 0x5005ebcc..0x5005ebe2).
//   The polled transfer sets it with the byte n itself (0x5005dda0..0x5005ddad), which does not agree with that; the
//   IIC layer gives a list to interrupt-driven transfers alone (0x5005389a), so a polled restart is refused (?).
//   The first byte after a stop or a restart is the address byte. An address no chip has is not
//   acknowledged. A chip is one of the lab's (write(addr, data), read(addr, n)); its write runs at the segment's end,
//   and each byte of a read is read by itself, at the register the chip has come to.
// A far end that is not a chip has exchange(bytes) -> bytes.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const STORAGE = new Set([0x00, 0x04, 0x10, 0x20, 0x48, 0x4c, 0x54, 0x58, 0x80, 0x84, 0x98, 0x9c, 0xa0]);
const RX_ON = 1 << 14, TX_ON = 1 << 15, CLOCKED = 1 << 11, PENDING = 1 << 16, ENABLE = 1 << 7, END = 1 << 15;
export const IIC_BYTE_NS = 22500;                 // nine bits at 400 kHz
export const HOLD_NS = 100000;
const SPAN = 0x100;

export class PerSio {
  // units: [{base, depth, rx, tx, iic (or null)}] as the driver's tables give them; clockHz: the divider's source
  constructor(machine, clock, intc, sched, { units, clockHz }) {
    this.m = machine; this.clock = clock; this.intc = intc; this.sched = sched;
    this.clockHz = clockHz;
    this.units = units.map((u) => ({ ...u, w: {}, rxint: 0, txint: 0, cfg: 0, rxq: [], txq: [], wire: [], quiet: false,
      far: null, held: null, heldNs: 0, any: null, chips: new Map(), i2c: { ctl: 0, nack: 0, irq: 0, done: 0, data: 0, seg: null, open: false, again: false }, sent: 0, received: 0 }));
    this.exchanges = 0;
    this.log = null;                              // a test's: every burst and segment
    for (const u of this.units) {
      addRegion({ base: u.base, size: SPAN, kind: K_MMIO, name: `om1.per-sio-${hex8(u.base)}`,
        dev: { read: (a, w, dbg) => this.read(u, a - u.base, w, dbg), write: (a, v, w, dbg) => this.write(u, a - u.base, v, w, dbg) } });
      for (const irq of [u.rx, u.tx, u.iic]) if (irq) intc.drive(irq);
    }
  }
  // the far end of a unit's FIFO side; a chip on its IIC side
  connect(k, far) { this.units[k].far = far; }
  hold(k, held) { this.units[k].held = held; }      // held(): the far end is not selected (A-PERSIO-3)
  attach(k, chip) {
    if (this.units[k].chips.has(chip.address)) throw new Error(`S-PERSIO: two chips at 0x${chip.address.toString(16)} on controller ${k}`);
    this.units[k].chips.set(chip.address, chip);
  }
  unknown(kind, u, off, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.per-sio UNKNOWN ${kind} ${hex8(u.base + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why && ` (${why})`}`);
    throw BUS;
  }
  // ---- the FIFO side
  rxPending(u) { return (u.rxint & ENABLE) !== 0 && u.rxq.length >= Math.max(1, u.w[0x10] ?? 0); }
  txPending(u) {
    const left = u.txq.length + u.wire.length;
    return ((u.txint & ENABLE) !== 0 && left <= (u.w[0x20] ?? 0)) || ((u.txint & END) !== 0 && left === 0);
  }
  lines(u) {
    this.intc.setLine(u.rx, this.rxPending(u));
    this.intc.setLine(u.tx, this.txPending(u));
    if (u.iic) this.intc.setLine(u.iic, (u.i2c.irq & 2) !== 0 && u.i2c.done !== 0);
  }
  byteNs(u) {
    const per = (u.cfg & CLOCKED ? 4 : 32) * ((u.w[0x04] ?? 0) + 1) * (u.cfg & CLOCKED ? 8 : 10);
    return Math.max(1, Math.round(per * 1e9 / this.clockHz));
  }
  poke(u) {
    if (u.wire.length || !u.txq.length || !(u.cfg & TX_ON)) return;
    this.sched.at(this.clock.t + this.byteNs(u), this, `go${u.base}`);
  }
  onEvent(key) {
    const u = this.units.find((x) => key.endsWith(String(x.base)));
    if (key.startsWith('go')) {
      if (u.wire.length || !u.txq.length || !(u.cfg & TX_ON)) return;
      if (!(u.txint & (ENABLE | END)) && u.txq.length < u.depth && !u.quiet) { u.quiet = true; this.poke(u); return; }
      u.wire = u.txq; u.txq = []; u.quiet = false;
      this.sched.at(this.clock.t + this.byteNs(u) * u.wire.length, this, `end${u.base}`);
    } else if (key.startsWith('end')) {
      if (u.held?.() && u.heldNs < HOLD_NS) {
        u.heldNs += this.byteNs(u);
        this.sched.at(this.clock.t + this.byteNs(u), this, key);
        return;
      }
      u.heldNs = 0;
      const tx = Uint8Array.from(u.wire);
      u.wire = [];
      u.sent += tx.length; this.exchanges += 1;
      const back = u.far ? u.far.exchange(tx) : null;
      if ((u.cfg & CLOCKED) && (u.cfg & RX_ON)) {
        for (let i = 0; i < tx.length; i++) u.rxq.push(back ? back[i] : 0);
        u.received += tx.length;
        if (u.rxq.length > u.depth) throw new Error(`S-PERSIO: ${u.rxq.length} bytes in the ${u.depth}-byte receive FIFO of ${hex8(u.base)}: an overrun is not modelled`);
      }
      this.log?.push({ unit: this.units.indexOf(u), tx: [...tx], rx: back && [...back] });
      this.lines(u);
      this.poke(u);
    } else {                                      // an IIC byte's end
      const c = u.i2c;
      c.done = 1;
      this.lines(u);
    }
  }
  read(u, off, size, dbg) {
    if (size !== 4) return this.unknown('read', u, off, size, 0, dbg);
    const c = u.i2c;
    switch (off) {
      case 0x08:
        if (dbg || !u.rxq.length) return this.unknown('read', u, off, size, 0, dbg, 'nothing received');
        { const v = u.rxq.shift(); this.lines(u); return v; }
      case 0x0c: return u.rxq.length;
      case 0x14: return (u.rxint | (this.rxPending(u) ? PENDING : 0)) >>> 0;
      case 0x1c: return u.depth - u.txq.length - u.wire.length;
      case 0x28: return (u.txint | (this.txPending(u) ? PENDING : 0)) >>> 0;
      case 0x40: return u.cfg;
      case 0x44: return u.txq.length + u.wire.length ? 1 << 15 : 0;
      case 0x50: return 0;
      default:
    }
    if (off >= 0x80 && !u.iic) return this.unknown('read', u, off, size, 0, dbg);
    if (off === 0x88) return c.data;
    if (off === 0x90) return (c.ctl & ~0xa1) | c.nack;
    if (off === 0x94) return c.irq | c.done;
    if (STORAGE.has(off)) return u.w[off] ?? 0;
    return this.unknown('read', u, off, size, 0, dbg);
  }
  write(u, off, value, size, dbg) {
    if (size !== 4 || dbg) return this.unknown('write', u, off, size, value, dbg);
    const c = u.i2c;
    if (off < 0x80) {
      switch (off) {
        case 0x14: u.rxint = value & 0xffff; return this.lines(u);
        case 0x18:
          if (u.txq.length + u.wire.length >= u.depth) return this.unknown('write', u, off, size, value, dbg, 'the FIFO is full');
          u.txq.push(value & 0xff); u.quiet = false;
          if (this.sched.pending(this, `go${u.base}`) === null) this.poke(u);
          return this.lines(u);
        case 0x28: u.txint = value & 0xffff; return this.lines(u);
        case 0x40: u.cfg = value >>> 0; return this.poke(u);
        case 0x50: return undefined;
        case 0x00:
          u.w[0] = value & ~0x100;
          if (value & 0x100) { u.rxq = []; u.txq = []; u.wire = []; for (const k of ['go', 'end']) this.sched.cancel(this, k + u.base); this.lines(u); }
          return undefined;
        default:
      }
      if (!STORAGE.has(off)) return this.unknown('write', u, off, size, value, dbg);
      u.w[off] = value >>> 0;
      return this.lines(u);
    }
    if (!u.iic) return this.unknown('write', u, off, size, value, dbg);
    if (off === 0x8c) return this.iicByte(u, value & 0xff);
    if (off === 0x90) { c.ctl = value >>> 0; c.nack = value & 1; if (value & 0x20) this.stop(u); return undefined; }
    if (off === 0x94) { if (value & 1) c.done = 0; c.irq = value & 2; return this.lines(u); }
    if (!STORAGE.has(off)) return this.unknown('write', u, off, size, value, dbg);
    u.w[off] = value >>> 0;
    return undefined;
  }
  // ---- the IIC side
  iicByte(u, v) {
    const c = u.i2c;
    const again = (u.w[0x80] & 8) !== 0;
    if (again && !(c.irq & 2)) return this.unknown('write', u, 0x8c, 4, v, false, 'a restart in a polled transfer');
    if (!c.open || c.again) {
      this.segment(u);
      c.open = true;
      if (!u.chips.has(v >> 1) && u.any) u.chips.set(v >> 1, u.any(v >> 1));
      const chip = u.chips.get(v >> 1) ?? null;
      c.seg = { addr: v >> 1, read: (v & 1) !== 0, chip, data: [], got: 0 };
      c.nack = chip ? 0 : 1;
    } else if (c.seg.read) {
      c.data = c.seg.chip ? this.chipByte(c.seg) : 0xff;
      c.seg.data.push(c.data);
    } else {
      c.seg.data.push(v);
      c.nack = c.seg.chip ? 0 : 1;
    }
    c.again = again;
    this.sched.at(this.clock.t + IIC_BYTE_NS, this, `iic${u.base}`);
    return undefined;
  }
  // the next byte of a read: the chip's register pointer is set again before each after the first, for its read() ends
  // a segment
  chipByte(seg) {
    if (seg.got > 0 && seg.chip.pointer !== undefined && seg.chip.pointer !== null) seg.chip.write(seg.addr, Uint8Array.of(seg.chip.pointer + seg.got));
    seg.got += 1;
    return seg.chip.read(seg.addr, 1)[0];
  }
  segment(u) {
    const { seg } = u.i2c;
    if (!seg) return;
    if (!seg.read && seg.chip) { seg.chip.pointer = seg.data.length === 1 ? seg.data[0] : null; seg.chip.write(seg.addr, Uint8Array.from(seg.data)); }
    this.log?.push({ unit: this.units.indexOf(u), addr: seg.addr, read: seg.read, data: seg.data, ack: seg.chip !== null });
    u.i2c.seg = null;
  }
  stop(u) { this.segment(u); u.i2c.open = false; u.i2c.again = false; }
}
