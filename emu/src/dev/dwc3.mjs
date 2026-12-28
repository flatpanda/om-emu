// The USB device controller at 0x9a600000 (a DWC3 core: its register layout and command words, I), its glue "USBTOP"
// at 0x9a620000 and the clock block's two words at 0x9a618010 (board usb; S-DWC3, docs/hle-gaps/4.10.md 4.10.8): what
// PC_USB's start 0x510242ac and off path 0x5102448d program and read. The firmware drives it natively: its driver
// 0x5102acaf..0x5102b1a5 and its IRQ 223 handler 0x5102a9ad run on this model. D on E143 unless tagged (disassembly
// notation); E146's and E147's drivers name the same words (0x9a60c704 at 0x51036ab9 and 0x5103ff90, 0x9a620074 at
// 0x5000438f and 0x50004395, 0x9a618018 at 0x51036b76 and 0x5104004d).
//
// The core (offsets from 0x9a600000, u32 alone):
//   c110 GCTL, c12c GUCTL, c200 GUSB2PHYCFG, c708 DEVTEN, c720 DALEPENA: kept and read back.
//   c128 GUID: kept; the start writes 1 << n for n 0..31 and halts on a difference (0x5102adf9..0x5102ae3d).
//   c400/c404/c408 the event ring's address and size (0xb6d2e000, 0, 2048 bytes: 0x5102ae4f), c40c the bytes pending: a
//     read gives them, a write takes that many off (0 at the start, 4 an event in the handler, 0x5102a9c4..0x5102a9db).
//     IRQ 223 is high while bytes are pending and bit 31 of c408 (the ring's mask, I) is 0.
//   c700 DCFG: bits 0..2 the speed asked for, 3..9 the address (0x5102ae75, 0x5102afef): kept.
//   c704 DCTL: bit 31 run (0x5102acba); bit 30 a soft reset, which the driver polls until it reads 0 (0x5102ada6): it
//     is done at once and leaves the core stopped, its events and endpoints cleared; bits 5..8 a link request, bits
//     9..12 the link's power states, 20..23 written as 15 by 0x5102b18b (meaning ?): kept, nothing follows them with
//     no host. A test mode (bits 1..4, 0x51029611..) is asked for by a host alone: refused.
//   c70c DSTS: bit 22 halted, the run bit's inverse (awaited by the off path, 0x5102ad10); bits 18..21 the link state,
//     which the driver reads before each command (0x5102aed2: another state than 0 makes it wait 3 us and ask for link
//     request 8). A-USBLINK (I): 4 (disabled) stopped and 5 (looking for a partner) running, never another, since the
//     lab has no host; bits 0..2, the speed of a connection, read 0 (their reader runs after a connect done).
//   c800 + 16 n (n the driver's endpoint number: 0 and 1 EP0's two directions) DEPCMDPAR2, PAR1, PAR0, DEPCMD: a
//     command is done at once (bit 10 reads 0, 0x5102af6f): 0x409 start a configuration, 0x401 configure (kept),
//     0x402 a transfer resource (PAR0 1), 0x406 start a transfer: PAR1 the TRB's address, whose control word must
//     have bit 0 (the core owns it); bits 16..22 of the word then read the transfer's index, which the driver keeps
//     (0x51028bbe) and gives back in 0xd08 | index << 16, the transfer's end: that one raises a command-complete
//     event, for which the caller waits without a timeout (0x51028bfc..0x51028c0a).
//     A-USBLINK too: the index is n + 1 (I: the driver only carries it). 0x405 and 0xc05 end a stall (0x5102afd5): the
//     class sends 0x405 for its endpoints after an unplug (0x5102a25b), configured or not (X). No stall is ever set
//     here, so nothing changes.
// Every other endpoint command (stall 0x404, update 0x407), the device commands (c710, c714), the
// FIFO sizes (c300..) and the USB-to-card link (0x9a621100) are reached after a host's reset alone: UNKNOWN here.
//
// USBTOP: +00 RESET takes the words of 0x50004324 (0x70000, 0x30000, 0x10000, 49: released; 0x10000, 0x30000, 0x70000,
// 0xf0000: held); +04 VBUS 0x3333 or 0x2022 (0x50004400); +30 0xcd033333 (0x50004315); +74 bit 0, which the start
// polls every 1 ms for ever (0x5000438d..0x5000439c), reads 1 while the reset is released (A-USBLINK, I: ready at once),
// and takes the 2 written after it. The clock block: +10 takes 0, +18 takes 3 or 7 (0x5102ad65, 0x5102ad6f).
//
// Words never written read 0 (A-USBLINK, I: the reset values are not known; the start reads GCTL, GUCTL, GUSB2PHYCFG
// and DCTL before it has written them all). Any other offset, width or value and a debugger access are UNKNOWN: a bus
// error, logged and counted. The machine has the block with the usb option alone (src/machine.mjs; --usb host).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const CORE = 0xc100, CORE_SIZE = 0x800, GLUE_SIZE = 0x78, PHY = 0x10, PHY_SIZE = 0xc;
const GCTL = 0xc110, GUID = 0xc128, GUCTL = 0xc12c, GUSB2PHYCFG = 0xc200, GEVNTADRLO = 0xc400, GEVNTADRHI = 0xc404,
  GEVNTSIZ = 0xc408, GEVNTCOUNT = 0xc40c, DCFG = 0xc700, DCTL = 0xc704, DEVTEN = 0xc708, DSTS = 0xc70c, DALEPENA = 0xc720,
  DEP = 0xc800;
const KEPT = new Set([GCTL, GUID, GUCTL, GUSB2PHYCFG, DCFG, DEVTEN, DALEPENA]);
const RUN = 0x80000000, SOFT_RESET = 0x40000000, TEST_MODE = 0x1e, HALTED = 0x400000, ACTIVE = 0x400, MASKED = 0x80000000;
const LINK_DISABLED = 4, LINK_DETECT = 5;
const ENDPOINTS = 5;                              // the driver's numbers 0..4 (0x5102486b takes events of 1..4)
const CONFIGURE = 0x401, RESOURCE = 0x402, START = 0x406, NEW_CONFIG = 0x409, UNSTALL = [0x405, 0xc05], END = 0xd08, INDEX = 0x7f0000;
const OWNED = 1, TRB = 16, COMPLETE = 7;
const RESET_WORDS = [0xf0000, 0x70000, 0x30000, 0x10000, 49], RELEASED = 49, VBUS_WORDS = [0x3333, 0x2022];

export class Dwc3 {
  // cfg: the board's usb {core, glue, phy, irq}
  constructor(machine, intc, bus, cfg) {
    this.m = machine; this.intc = intc; this.bus = bus;
    this.cfg = { core: cfg.core, glue: cfg.glue, phy: cfg.phy, irq: cfg.irq };
    this.regs = new Map();                        // the core's kept words, by offset
    this.top = new Map();                         // USBTOP's
    this.phy = new Map();                         // the clock block's
    this.dctl = 0; this.resets = 0; this.starts = 0;
    this.ring = { addr: 0, size: 0, at: 0, pending: 0 };
    this.par = new Uint32Array(3 * ENDPOINTS); this.cmd = new Uint32Array(ENDPOINTS);
    this.config = new Array(ENDPOINTS).fill(null); this.transfer = new Array(ENDPOINTS).fill(null);
    this.commands = 0; this.events = 0; this.errors = [];
    const region = (name, base, size, read, write) => addRegion({ base, size, kind: K_MMIO, name,
      dev: { read: (a, w, dbg) => this.access(name, 'read', a, w, 0, dbg, () => read(a - base)),
        write: (a, v, w, dbg) => { this.access(name, 'write', a, w, v >>> 0, dbg, () => write(a - base, v >>> 0)); } } });
    region('om1.usb-dwc3', cfg.core + CORE, CORE_SIZE, (o) => this.coreRead(CORE + o), (o, v) => this.coreWrite(CORE + o, v));
    region('om1.usb-top', cfg.glue, GLUE_SIZE, (o) => this.topRead(o), (o, v) => this.topWrite(o, v));
    region('om1.usb-clk', cfg.phy + PHY, PHY_SIZE, () => undefined, (o, v) => this.phyWrite(PHY + o, v));
    intc.drive(cfg.irq);
  }
  // one access: fn's undefined (read) or false (write) is an access the model does not know
  access(name, kind, a, size, value, dbg, fn) {
    if (!dbg && size === 4 && !(a & 3)) {
      const got = fn();
      if (kind === 'read' ? got !== undefined : got !== false) return got >>> 0;
    }
    if (!dbg) {
      this.errors.push({ kind, addr: a >>> 0, size, value, pc: ctx.pc() });
      this.m.stderr(`om-emu: ${name} UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    }
    throw BUS;
  }
  get running() { return this.dctl >= RUN; }
  updateLine() { this.intc.setLine(this.cfg.irq, this.ring.pending > 0 && this.ring.size < MASKED); }
  // an event word into the firmware's ring
  raise(word) {
    const r = this.ring, size = r.size & 0xffff;
    if (r.pending + 4 > size) throw new Error(`om1.usb-dwc3: an event ${hex8(word)} with ${r.pending} of the ring's ${size} bytes pending`);
    this.bus.write(r.addr + r.at, Uint8Array.of(word & 0xff, word >>> 8 & 0xff, word >>> 16 & 0xff, word >>> 24));
    r.at = (r.at + 4) % size;
    r.pending += 4;
    this.events++;
    this.updateLine();
  }
  clear() {                                       // the soft reset's part that the driver sees
    this.dctl = 0;
    this.ring.pending = 0;
    this.config.fill(null); this.transfer.fill(null);
    this.updateLine();
  }
  coreRead(off) {
    if (KEPT.has(off)) return this.regs.get(off) ?? 0;
    if (off >= DEP && off < DEP + 16 * ENDPOINTS) {
      const n = (off - DEP) >> 4, w = (off & 0xf) >> 2;
      return w === 3 ? this.cmd[n] : this.par[3 * n + w];
    }
    switch (off) {
      case GEVNTADRLO: return this.ring.addr;
      case GEVNTADRHI: return 0;
      case GEVNTSIZ: return this.ring.size;
      case GEVNTCOUNT: return this.ring.pending;
      case DCTL: return this.dctl;
      case DSTS: return (this.running ? 0 : HALTED) | (this.running ? LINK_DETECT : LINK_DISABLED) << 18;
      default: return undefined;
    }
  }
  coreWrite(off, v) {
    if (KEPT.has(off)) { this.regs.set(off, v); return true; }
    if (off >= DEP && off < DEP + 16 * ENDPOINTS) {
      const n = (off - DEP) >> 4, w = (off & 0xf) >> 2;
      if (w === 3) return this.command(n, v);
      this.par[3 * n + w] = v;
      return true;
    }
    const r = this.ring;
    switch (off) {
      case GEVNTADRLO: r.addr = v; r.at = 0; r.pending = 0; this.updateLine(); return true;
      case GEVNTADRHI: return v === 0;
      case GEVNTSIZ:
        if ((v & 3) || !(v & 0xffff) || !this.bus.span(r.addr, v & 0xffff)) return false;
        r.size = v; r.at = 0; this.updateLine();
        return true;
      case GEVNTCOUNT:
        if ((v & 3) || v > r.pending) return false;
        r.pending -= v; this.updateLine();
        return true;
      case DCTL:
        if (v & TEST_MODE) return false;
        if (v & SOFT_RESET) { this.resets++; this.clear(); } else { if (v & RUN && !this.running) this.starts++; this.dctl = v; }
        return true;
      default: return false;
    }
  }
  command(n, v) {
    const [par2, par1, par0] = this.par.subarray(3 * n, 3 * n + 3), plain = (v & ~INDEX) >>> 0, index = (v & INDEX) >>> 16;
    let kept = (v & ~ACTIVE) >>> 0;
    if (v === NEW_CONFIG && n === 0) { this.config.fill(null); this.transfer.fill(null); }
    else if (v === CONFIGURE) this.config[n] = { par0, par1, par2, resource: false };
    else if (v === RESOURCE && this.config[n] && par0 === 1) this.config[n].resource = true;
    else if (v === START && this.config[n]?.resource && !this.transfer[n] && par0 === 0 && !(par1 & 0xf) && this.bus.span(par1, TRB)) {
      const b = new Uint8Array(TRB), dv = new DataView(b.buffer);
      this.bus.read(par1, b);
      if (!(dv.getUint32(12, true) & OWNED)) return false;
      this.transfer[n] = { trb: par1, buffer: dv.getUint32(0, true), size: dv.getUint32(8, true) & 0xffffff, control: dv.getUint32(12, true), index: n + 1 };
      kept = (kept | (n + 1) << 16) >>> 0;
    } else if (plain === END && this.transfer[n]?.index === index) {
      this.transfer[n] = null;
      this.raise(((v & 0xf) << 24 | index << 16 | COMPLETE << 6 | n << 1) >>> 0);
    } else if (!UNSTALL.includes(v)) return false;
    this.cmd[n] = kept;
    this.commands++;
    return true;
  }
  topRead(off) { return off === 0x74 ? (this.top.get(0) === RELEASED ? 1 : 0) : undefined; }
  topWrite(off, v) {
    const ok = off === 0 ? RESET_WORDS.includes(v) : off === 4 ? VBUS_WORDS.includes(v) : off === 0x30 ? v === 0xcd033333 : off === 0x74 && v === 2;
    if (ok) this.top.set(off, v);
    return ok;
  }
  phyWrite(off, v) {
    const ok = off === 0x10 ? v === 0 : off === 0x18 && (v === 3 || v === 7);
    if (ok) this.phy.set(off, v);
    return ok;
  }
  // the lab's and the tests' view
  info() {
    return { running: this.running, dctl: this.dctl, dcfg: this.regs.get(DCFG) ?? 0, endpoints: this.regs.get(DALEPENA) ?? 0, resets: this.resets, starts: this.starts,
      commands: this.commands, events: this.events, pending: this.ring.pending, setup: this.transfer[0] ? { ...this.transfer[0] } : null,
      released: this.top.get(0) === RELEASED, errors: this.errors.length };
  }
}
