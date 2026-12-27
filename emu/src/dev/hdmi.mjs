// OM-1 HDMI port (docs/hle-gaps/4.9.md 4.9, where the firmware addresses cited here are listed): the transmitter's byte
// registers (board hdmi.tx, 4 KiB), the lane word its register writer sets (hdmi.lanes) and its interrupt (hdmi.irq);
// the hot-plug pin's level word and its GIO group's status and enable words (hdmi.hpd), which drive the group's
// interrupt (hdmi.hpd.irq); and the sink at the far end of the cable: the lab's window holding the sink's EDID, and
// the lab's doorbell that plugs the cable in. Built only when the machine's hdmi option is on (src/machine.mjs):
// without it these addresses stay the lab stub's, as before.
//
// The transmitter (D: the driver's register reader and writer). Register r is byte lane r & 3 of the word at r & ~3,
// and the CPU reaches the file with word accesses only, but for the DDC buffer (below). The writer first stores
// (keep << 16) | 1 to the lane word, keep having a bit set for each byte lane the word store must leave as it is
// (14, 13, 11, 7 for lanes 0..3; the HDMI init stores 1, all four), then the register's byte in its lane; the model
// takes a lane word of that form only. Per register:
//   0x08      the sink's lines, read-only: bit 3 hot-plug detect, bit 4 receiver sense (I: the names; D: the hot-plug
//             handler wants both before it reads the EDID); the other bits read 0
//   0x90      the interrupt summary, read-only: bit 2 while 0x92 & 0x9a, bit 4 while 0x94 & 0x9c, bit 6 while
//             0x96 & 0x9e is not 0 (I: the status reader looks at a group only when its summary bit is set, D)
//   0x92, 0x94, 0x96  interrupt status, write 1 to clear (D: the reader writes back the bits it takes); their masks
//             0x9a, 0x9c, 0x9e are storage. IRQ hdmi.irq is high while 0x90 & 0x98 is not 0 (I: the HDMI init writes
//             0x57 to 0x98, and the IRQ 239 handler acts on the three groups)
//   0xa80..0xa83  the DDC: 0xa80 segment, 0xa81 offset, 0xa82 count - 1 (I: the EDID read writes 127 and then reads
//             128 bytes), 0xa83 the command. Command 130 (the EDID read's) is an E-DDC read: the sink's EDID bytes
//             from 256 x segment + offset go into the DDC buffer and 0x94 bits 7 and 5 are set at once (I: done and
//             success; D: the IRQ 239 handler sets the DDC wait's flag with pattern 1 for them, and the EDID read then
//             takes the buffer as the block). Command 128 is a DDC write (D: the HDMI open's SCDC write 0x501d5186
//             puts slave 0xa8 in 0xa80, offset 0x20 in 0xa81, 0 in 0xa82 and the byte in 0xc00, then waits for any of
//             0x94's bits 5..7); the model takes only that one, the SCDC's TMDS configuration: the lab sink has no SCDC
//             (its EDID has no HDMI Forum block, an HDMI 1.4 sink), so the write is not acknowledged: 0x94 bits 7
//             and 6 (I: done and failure, the bits the IRQ 239 handler turns into the DDC wait's pattern 2, "DDC
//             RETRY"; D: the open goes on either way). The write's done bits are set at the first CPU read of the
//             word holding 0x94 after the command, and that read returns them (A-HDMIDDCW, below). Any other command
//             or DDC write, a DDC command while a write is in flight, or a read past the sink's EDID, is UNKNOWN. An
//             E-DDC read that nothing acknowledges ends with 0x94 bits 7 and 6 (A-HDMINACK, below)
//   0x11      UPDCTRL (the driver's name, D: "UPDCTRL factor:" 0x501d291c): a write with bit 7 set requests an update
//             of the factors in its low bits, and the update is done at once: 0x96 bit 7 is set (D: the open's wait
//             0x501d5149 takes the flag that only 0x96 bit 7 sets, the status reader 0x501d1985, and the open prints
//             "Update Done" after it; no other register of the update is read back; I: done, and done at once)
//   0xc00..0xc7f  the DDC buffer, storage; the EDID checks read it by bytes and words
//   0xea0..0xebe  the Dynamic Range and Mastering infoframe (I: the name, by its type 0x87, version 1, length 26):
//             0xea0 type, 0xea1 version, 0xea2 length, 0xea4..0xebe the 27 bytes after them, then 0xea3 the checksum
//             the writer computes (D: the writer 0x501d1f40, its one caller 0x501d6188; docs/hle-gaps/4.9.md 4.9.9).
//             Storage: the driver only writes them (D: no register number of the block at a call of the reader
//             0x501d55d8). The packet goes on by 0x203 bit 0 and 0x204 / 0x205 bit 0, storage as before (D: the
//             caller's 0x501d2bc6(64, 1) and 0x501d291c(0x10000, 1))
//   0x38..0x3b TMDSCPT_04..07, 0x22c..0x233 AVIINF_0C..13, 0x2a0..0x2ab VSINF_00..0B (the firmware's names: its debug
//             table of the file at 0x50330098, D; docs/hle-gaps/4.9.md 4.9.12): storage. 0x39 is written by the open of a
//             480p or 576p format alone (kind 0, 0x501d2ad6..0x501d2ae7: 8, after 32 to 0x32, X); 0x22c..0x231 are read
//             and written back with the AVI infoframe's other bytes by the colorimetry change 0x501d6110 (0x501d21af,
//             0x501d20e8; its one caller 0x501dad41, for a through request whose byte +22 is 255); 0x2a0..0x2ab hold the
//             HDMI vendor packet that the open of a format 3840 or 4096 wide fills (kind 2, 0x501d270c..0x501d27ce). The
//             rest of the vendor and source product packets (0x214 VSIPAGE, 0x240..0x25e SPDINF, 0x2ac..0x2bf VSINF_0C..1F)
//             is filled only for a sink of one maker (0x501d3db9, a recorder, I), which the lab has none of: UNKNOWN
//   the other registers of the words the driver's path uses (WORDS): storage, reset 0 (I). The HDMI open writes
//             most of them once per open and reads few, each read back to be modified (D: the reads' callers)
// Any other word, width or alignment, a write to a read-only register and a lane word of another form are UNKNOWN
// (bus error, printed for a CPU access).
//
// A-HDMIDDCW (docs/hle-gaps/4.1.md 4.1.22): the DDC write completes inside the poll that follows its command. The
// HDMI open's SCDC write (0x501d5186) stores command 128 and polls 0x94 for any of bits 5..7 with no timeout
// (0x501d51c9..0x501d51f5), then writes 0xff to it (D). IRQ 239's handler (0x501d508a, level 5) takes the 0x94 bits
// that 0x9c enables and writes them back (the status reader 0x501d1985, D); the EDID read enabled 0x9c's bits 5..7
// (0x501d3135, flags 0x70) and nothing disables them before the open (the only disable of all, 0x501d5f17, is in the
// close, D); neither the driver nor the open masks interrupts (no PSW write in 0x501d1381..0x501d6ad0, D), and the
// DISPLAY task runs at PSW 0xf00 (the kernel's exit sets it, kernel spec section 9, D; X under control camapp 3). Had
// the bits been set before the poll's first read, the handler would take them first and the poll would never end; the
// camera's HDMI output opens (manual), so on the camera the read that sees the write done comes before the interrupt
// is taken (I from D). A DDC transaction takes bus time (a write of the slave, the offset and one byte is 27 SCL
// cycles, about 0.3 ms at 100 kHz; the bus rate is not read, ?) while the poll's read comes a few instructions after the
// command, so the model completes the write at that read: the read returns the bits, IRQ 239 rises with it and is taken
// after the read where the PSW admits it (the handler then clears the bits and sets the DDC flag's pattern 2), and
// where it does not (IM 0, the lab's DISPLAY runs) the poll's write of 0xff clears them as before. The E-DDC read
// (command 130) keeps its completion at once: its caller waits for the interrupt and reads 0x94 only in the handler.
//
// A-HDMINACK (docs/hle-gaps/4.9.md 4.9.14): an E-DDC read that nothing on the bus acknowledges, with a sink that
// refuses the block (the window's word DDC_REFUSE) or with the cable out, is done at once with 0x94 bits 7 and 6, as
// the SCDC write the sink refuses, and leaves the DDC buffer as it was. D: the IRQ 239 handler turns those bits into
// the DDC wait's pattern 2 (0x501d510d..0x501d5118). E147's EDID read waits for it and tries again ("DDC RETRY",
// 0x501e0854); E143's and E146's waits for pattern 1 alone (0x501d319a) and so sleeps its 1000 ticks out. I: that the
// transmitter raises the bits for a read as for a write, that it raises them without a cable, and the buffer.
//
// The PHY / PLL words beside the lane word (board hdmi.lanes + PHY_WORDS; D: the power step 0x501d174f, the clock
// steps 0x500640db / 0x500640ec, the format's PLL settings 0x501d5205): storage, reset 0 (I); the lab stub's before
// the open was reached, which kept the same bytes. Any other word of the lane page is UNKNOWN.
//
// The hot-plug pin (D: the GIO driver's pin read, its group handler and the HPD pin's record in the GIO table; the same
// words, bit and IRQ on E143, E146 and E147): the pin's level is bit hpd.level_bit of its level word (read-only; its
// other bits read 0). The group's status word has the pin's bit hpd.bit set while the pin is high: the interrupt is
// set up with type 0, whose bit that is, and type 0 is the high level (A-LINKPINS-1, linkpins.mjs, the same GIO unit
// and functions; docs/hle-gaps/4.9.md 4.9.15). A write clears the bits it names where the pin is low by then. The
// enable word is storage. IRQ hpd.irq is high while status & enable is not 0. That it is a level (I), from D: the
// GIO enable writes the bit back before it enables (0x500523e2..0x500523ec), so a rise that came before is dropped;
// the HDMI close turns the pin's interrupt on with the cable in (0x501d5fa0), then looks at the pin and acts on a low
// one alone (0x501d5fa5..0x501d5fb2), leaving a high one to the interrupt; and the handler turns the interrupt off
// before it returns (0x501d6949), as a level needs. A low pin sets nothing (A-HDMI-1: type 1's bit is not read; an
// unplug is seen through the transmitter, below).
//
// The unplug (A-HDMI-1, I): the sink's lines (0x08 bits 3, 4) and the pin fall, and the transmitter sets 0x92 bits 0
// and 2, one of the hot-plug detect pair (0..1) and one of the receiver sense pair (2..3). A line that changes with
// the cable in (the doorbell's LINES) sets its pair's low bit when it falls and its high bit when it rises; the pin
// is the detect line's own. I, from D: E146 and E147, which wait out a short drop of detect with its interrupt off,
// write 2 to 0x92 once they have read it high again and only then turn the interrupt on (0x501dc70f..0x501dc71c with
// 0x501d8a16, 0x501e4071..0x501e407e with 0x501e0b59), so bit 1 is what the rise left; the sense pair by its
// likeness. The plug sets none: the transmitter has no power then (the pin's handler starts it), and its path needs
// none (X). D: the driver enables all four in 0x9a once the cable is in, the status reader takes and clears each pair
// whole (0x501d1985), and both pairs' callbacks (0x501d648c "hpd_intr_proc", 0x501d64b6 "rxsence_intr_proc") defer
// the same hot-plug handler, which reads the lines from 0x08; so the bit chosen within a pair does not change the
// unplug's path.
//
// The lab's window (K_ROMD, written by the debugger): the magic 'HDMI', the cable state, the count of E-DDC reads
// answered, the length of the sink's EDID, the count of SCDC writes not acknowledged, the 128-byte blocks of the EDID
// the sink refuses to send (bit b for block b), the count of E-DDC reads not acknowledged and the EDID itself at EDID
// (up to EDID_MAX bytes). The doorbell takes (PLUG << 24) from a CPU store: the cable goes in, the sink's lines and
// the pin go high (the sink's EDID must be in the window by then); (UNPLUG << 24) takes it out (above); (LINES << 24)
// | levels, the cable in, puts the sink's lines at levels (0x08's bits 3 and 4); any other store, a second plug, an
// unplug or LINES without a cable, LINES that change nothing, or a read, is a bus error.
import { BUS, K_MMIO, K_ROMD, addRegion, allocWindow, buf, ctx } from '../core/mem.mjs';
import { BOARD } from '../fw/board.mjs';
import { hex8 } from '../util/hex.mjs';

export const W_MAGIC = 0x00, W_CABLE = 0x04, W_DDC_READS = 0x08, W_EDID_LEN = 0x0c, W_SCDC_WRITES = 0x10;
export const W_DDC_REFUSE = 0x14, W_DDC_REFUSED = 0x18, EDID = 0x100, EDID_MAX = 0x400;
const WINDOW_SIZE = 0x1000, MAGIC = [...'HDMI'].reduce((v, c, i) => v | c.charCodeAt(0) << (8 * i), 0) >>> 0;
// the doorbell's commands (bits 31..24)
export const PLUG = 1, UNPLUG = 2, LINES = 3;
// 0x92's bits a change of the sink's lines sets (A-HDMI-1), [the line's bit of 0x08, falling, rising]
const LINE_CHANGES = [[0x08, 0x01, 0x02], [0x10, 0x04, 0x08]];
// the transmitter's registers (byte offsets) with a behaviour of their own
const SINK = 0x08, SUMMARY = 0x90, STATUS = [0x92, 0x94, 0x96], MASK = [0x9a, 0x9c, 0x9e], IRQ_MASK = 0x98;
const DDC_SEGMENT = 0xa80, DDC_OFFSET = 0xa81, DDC_COUNT = 0xa82, DDC_COMMAND = 0xa83, DDC_BUFFER = 0xc00, DDC_BUFFER_END = 0xc80;
const DDC_READ = 130, DDC_DONE_OK = 0xa0;
// the sink's lines, 0x08's bits 3 and 4: hot-plug detect and receiver sense
export const HPD = 0x08, RX_SENSE = 0x10;
const DDC_WRITE = 128, DDC_DONE_NACK = 0xc0, SCDC_SLAVE = 0xa8, SCDC_TMDS_CONFIG = 0x20, UPDCTRL = 0x11, UPDATE_REQUEST = 0x80;
const UPDATE_DONE = 0x80;
// the words of the driver's path (X: every word the HDMI init, the hot-plug handler, the EDID read and the IRQ 239
// handler touch on E143, E146 and E147, and the HDMI open on E143; 0xea0..0xebc the Dynamic Range and Mastering
// infoframe's, which the menu's entry or its end writes on the three; 0x38, 0x22c, 0x230 and 0x2a0..0x2a8, D on the
// three and X as the header says), the DDC buffer's apart
const WORDS = new Set([0x04, 0x08, 0x0c, 0x10, 0x18, 0x20, 0x24, 0x28, 0x2c, 0x30, 0x38, 0x40, 0x4c, 0x5c, 0x70, 0x74,
  0x90, 0x94, 0x98, 0x9c, 0xa8, 0xac, 0xb0, 0xb4, 0xb8, 0xc0, 0xc4, 0x200, 0x204, 0x210, 0x224, 0x228, 0x22c, 0x230,
  0x264, 0x268, 0x2a0, 0x2a4, 0x2a8, 0xa80, 0xa9c, 0xe00, 0xe04, 0xea0, 0xea4, 0xea8, 0xeac, 0xeb0, 0xeb4, 0xeb8, 0xebc,
  0xec0]);
// the lane page's other words (offsets from the lane word; X: the HDMI init's and the open's)
const PHY_WORDS = new Set([0x04, 0x40, 0x44, 0x48, 0x54, 0xfc]), LANE_PAGE = 0x100;
const READ_ONLY = new Set([SINK, SUMMARY]);
const HPD_WORDS = ['level', 'status', 'enable'];

export class Hdmi {
  constructor(machine, intc, windowBase, doorbell) {
    this.m = machine;
    this.intc = intc;
    const { tx, lanes, irq, hpd } = BOARD.hdmi;
    this.cfg = { tx, lanes, irq, hpd: { ...hpd } };
    this.reg = new Uint8Array(0x1000);
    this.lanes = 1;
    this.plugged = false;
    this.lines = 0;            // the sink's lines, HPD | RX_SENSE, 0 with the cable out
    this.pin = 0;
    this.status = 0;
    this.enable = 0;
    this.ddcPending = 0;       // A-HDMIDDCW: a DDC write's done bits, set in 0x94 at the next CPU read of its word
    const off = allocWindow(WINDOW_SIZE);
    this.win = new Uint32Array(buf, off, WINDOW_SIZE / 4);
    this.winBytes = new Uint8Array(buf, off, WINDOW_SIZE);
    this.win[W_MAGIC >> 2] = MAGIC;
    addRegion({ base: tx, size: 0x1000, kind: K_MMIO, name: 'om1.hdmi',
      dev: { read: (a, w, dbg) => this.read(a - tx, w, dbg), write: (a, v, w, dbg) => this.write(a - tx, v, w, dbg) } });
    this.phy = new Map([...PHY_WORDS].map((o) => [o, 0]));
    addRegion({ base: lanes, size: LANE_PAGE, kind: K_MMIO, name: 'om1.hdmi-lanes',
      dev: { read: (a, w, dbg) => (a === lanes ? this.laneRead(w, dbg) : this.phyRead(a - lanes, w, dbg)),
        write: (a, v, w, dbg) => (a === lanes ? this.laneWrite(v, w, dbg) : this.phyWrite(a - lanes, v, w, dbg)) } });
    for (const word of HPD_WORDS) {
      addRegion({ base: hpd[word], size: 4, kind: K_MMIO, name: `om1.hdmi-hpd-${word}`,
        dev: { read: (a, w, dbg) => this.hpdRead(word, w, dbg), write: (a, v, w, dbg) => this.hpdWrite(word, v, w, dbg) } });
    }
    addRegion({ base: windowBase, size: WINDOW_SIZE, kind: K_ROMD, off, name: 'om1.lab-hdmi-sink',
      dev: { romdWrite: (a, v, w) => this.unknown('om1.lab-hdmi-sink', 'write', a, w, v, false) } });
    addRegion({ base: doorbell, size: 4, kind: K_MMIO, name: 'om1.lab-hdmi-doorbell',
      dev: { read: (a, w, dbg) => this.unknown('om1.lab-hdmi-doorbell', 'read', a, w, 0, dbg), write: (a, v, w, dbg) => this.doorbell(a, v, w, dbg) } });
    intc.drive(irq);
    intc.drive(hpd.irq);
  }
  unknown(name, kind, a, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: ${name} UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  txUnknown(kind, off, size, value, dbg) { return this.unknown('om1.hdmi', kind, this.cfg.tx + off, size, value, dbg); }
  summary() {
    const r = this.reg;
    return ((r[STATUS[0]] & r[MASK[0]]) ? 0x04 : 0) | ((r[STATUS[1]] & r[MASK[1]]) ? 0x10 : 0) | ((r[STATUS[2]] & r[MASK[2]]) ? 0x40 : 0);
  }
  update() {
    this.intc.setLine(this.cfg.irq, (this.summary() & this.reg[IRQ_MASK]) !== 0);
    this.intc.setLine(this.cfg.hpd.irq, (this.status & this.enable) !== 0);
  }
  byte(r) {
    if (r === SINK) return this.lines;
    if (r === SUMMARY) return this.summary();
    return this.reg[r];
  }
  // the SCDC writes the transmitter took (A-HDMIDDCW applies from the first)
  scdcWrites() { return this.win[W_SCDC_WRITES >> 2]; }
  // the E-DDC reads nothing acknowledged (A-HDMINACK applies from the first)
  ddcRefused() { return this.win[W_DDC_REFUSED >> 2]; }
  inBuffer(off) { return off >= DDC_BUFFER && off < DDC_BUFFER_END; }
  read(off, size, dbg) {
    if (this.inBuffer(off) && (size === 1 || (size === 4 && !(off & 3)))) {
      let v = 0;
      for (let i = 0; i < size; i++) v |= this.reg[off + i] << (8 * i);
      return v >>> 0;
    }
    if (size !== 4 || (off & 3) || !WORDS.has(off)) return this.txUnknown('read', off, size, 0, dbg);
    if (!dbg && off === (STATUS[1] & ~3) && this.ddcPending) {     // A-HDMIDDCW: the write completes at this read
      this.reg[STATUS[1]] |= this.ddcPending;
      this.ddcPending = 0;
      this.update();
    }
    let v = 0;
    for (let i = 0; i < 4; i++) v |= this.byte(off + i) << (8 * i);
    return v >>> 0;
  }
  write(off, value, size, dbg) {
    if (dbg || size !== 4 || (off & 3) || !(WORDS.has(off) || this.inBuffer(off))) return this.txUnknown('write', off, size, value, dbg);
    const keep = (this.lanes >>> 16) & 15;
    for (let i = 0; i < 4; i++) {
      if (keep & (1 << i)) continue;
      const r = off + i, b = (value >>> (8 * i)) & 0xff;
      if (READ_ONLY.has(r) || (r === DDC_COMMAND && ((b !== DDC_READ && b !== DDC_WRITE) || this.ddcPending))) return this.txUnknown('write', off, size, value, dbg);
    }
    for (let i = 0; i < 4; i++) {
      if (keep & (1 << i)) continue;
      const r = off + i, b = (value >>> (8 * i)) & 0xff;
      if (r === DDC_COMMAND) {
        if (b === DDC_READ) this.ddcRead();
        else this.ddcWrite();
        this.reg[r] = b;
      } else if (STATUS.includes(r)) this.reg[r] &= ~b;
      else {
        this.reg[r] = b;
        if (r === UPDCTRL && (b & UPDATE_REQUEST)) this.reg[STATUS[2]] |= UPDATE_DONE;
      }
    }
    this.update();
  }
  // the DDC write the command starts: only the SCDC's TMDS configuration, which the lab sink, having no SCDC, does not
  // acknowledge (done and failure), completing at the next CPU read of 0x94's word (A-HDMIDDCW)
  ddcWrite() {
    const r = this.reg;
    if (!this.plugged || r[DDC_SEGMENT] !== SCDC_SLAVE || r[DDC_OFFSET] !== SCDC_TMDS_CONFIG || r[DDC_COUNT] !== 0) {
      this.m.stderr(`om-emu: om1.hdmi UNKNOWN DDC write to slave 0x${r[DDC_SEGMENT].toString(16)} offset 0x${r[DDC_OFFSET].toString(16)} of ${r[DDC_COUNT] + 1} bytes (cable ${this.plugged ? 'in' : 'out'}) pc ${hex8(ctx.pc())}`);
      throw BUS;
    }
    this.ddcPending = DDC_DONE_NACK;
    this.win[W_SCDC_WRITES >> 2] += 1;
  }
  // the E-DDC read the command starts: the sink's bytes into the buffer, done and success at once; done and failure
  // where no one acknowledges it (A-HDMINACK)
  ddcRead() {
    const at = 256 * this.reg[DDC_SEGMENT] + this.reg[DDC_OFFSET], n = this.reg[DDC_COUNT] + 1;
    const len = this.win[W_EDID_LEN >> 2];
    if (!this.plugged || (at < 32 * 128 && (this.win[W_DDC_REFUSE >> 2] >>> (at >> 7)) & 1)) {
      this.reg[STATUS[1]] |= DDC_DONE_NACK;
      this.win[W_DDC_REFUSED >> 2] += 1;
      return;
    }
    if (at + n > len || n > DDC_BUFFER_END - DDC_BUFFER) {
      this.m.stderr(`om-emu: om1.hdmi UNKNOWN E-DDC read of ${n} bytes at ${at} (sink EDID ${len} bytes) pc ${hex8(ctx.pc())}`);
      throw BUS;
    }
    this.reg.set(this.winBytes.subarray(EDID + at, EDID + at + n), DDC_BUFFER);
    this.reg[STATUS[1]] |= DDC_DONE_OK;
    this.win[W_DDC_READS >> 2] += 1;
  }
  // the hot-plug pin's words: 'level', 'status', 'enable'
  hpdRead(word, size, dbg) {
    if (size !== 4) return this.unknown(`om1.hdmi-hpd-${word}`, 'read', this.cfg.hpd[word], size, 0, dbg);
    return word === 'level' ? this.pin : word === 'status' ? this.status : this.enable;
  }
  hpdWrite(word, value, size, dbg) {
    if (dbg || size !== 4 || word === 'level') return this.unknown(`om1.hdmi-hpd-${word}`, 'write', this.cfg.hpd[word], size, value, dbg);
    if (word === 'status') this.status = (this.status & ~value) >>> 0;
    else this.enable = value >>> 0;
    this.hold();
    this.update();
  }
  phyRead(off, size, dbg) {
    if (size !== 4 || !this.phy.has(off)) return this.unknown('om1.hdmi-lanes', 'read', this.cfg.lanes + off, size, 0, dbg);
    return this.phy.get(off);
  }
  phyWrite(off, value, size, dbg) {
    if (dbg || size !== 4 || !this.phy.has(off)) return this.unknown('om1.hdmi-lanes', 'write', this.cfg.lanes + off, size, value, dbg);
    this.phy.set(off, value >>> 0);
  }
  laneRead(size, dbg) { return size === 4 ? this.lanes : this.unknown('om1.hdmi-lanes', 'read', this.cfg.lanes, size, 0, dbg); }
  laneWrite(value, size, dbg) {
    if (dbg || size !== 4 || (value & ~0xF0000) !== 1) return this.unknown('om1.hdmi-lanes', 'write', this.cfg.lanes, size, value, dbg);
    this.lanes = value >>> 0;
  }
  doorbell(a, value, size, dbg) {
    const len = this.win[W_EDID_LEN >> 2], cmd = value >>> 24, levels = value & 0xFFFFFF;
    if (!dbg && size === 4 && cmd === LINES && this.plugged && !(levels & ~(HPD | RX_SENSE)) && levels !== this.lines) {
      this.setLines(levels);
      return;
    }
    if (dbg || size !== 4 || levels || !(cmd === PLUG ? !this.plugged && len !== 0 && len <= EDID_MAX : cmd === UNPLUG && this.plugged)) {
      return this.unknown('om1.lab-hdmi-doorbell', 'write', a, size, value, dbg);
    }
    if (cmd === UNPLUG) {             // the cable out: the sink's lines and the pin fall, the transmitter flags the change
      this.plugged = false;
      this.win[W_CABLE >> 2] = 0;
      this.setLines(0);
      return;
    }
    this.plugged = true;
    this.win[W_CABLE >> 2] = 1;
    this.lines = HPD | RX_SENSE;
    this.setPin(true);
    this.update();
  }
  // the pin at the detect line's level; its status bit is set while it is high (A-LINKPINS-1)
  setPin(high) {
    this.pin = high ? this.cfg.hpd.level_bit : 0;
    this.hold();
  }
  hold() { if (this.pin) this.status = (this.status | this.cfg.hpd.bit) >>> 0; }
  // the sink's lines to levels, 0x92's bits for each that changes (A-HDMI-1), the pin with detect
  setLines(levels) {
    for (const [line, fell, rose] of LINE_CHANGES) {
      if ((levels ^ this.lines) & line) this.reg[STATUS[0]] |= levels & line ? rose : fell;
    }
    this.lines = levels;
    this.setPin((levels & HPD) !== 0);
    this.update();
  }
}
