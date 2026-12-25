// The body IO expander's chip at the far end of PER_SIO's channel 10 (S-IOEXPCHIP, behind S-SIOIIC, src/lab/sio.mjs;
// E143, E146 with H-IOEXPTASK, src/lab/play.mjs ioexp_task_bring_up; docs/hle-gaps/4.7.md 4.7.44, which gives E143's
// addresses for what is read here). D unless tagged:
// - The driver's register access (0x50056c3b: the transfer 0x50057d30 and the wait 0x50056c48) queues a record {+0 the
//   operation, +8 the register, +12 the data's buffer, +16 the count, +20 the end callback} in an 8-deep ring
//   (0x62964bc4, 32 bytes a row, head 0x62964e00, tail 0x62964e01, busy 0x62964e02), opens PER_SIO's channel 10
//   (0x5005f0f7(10, 0x50057e68): 1 back, busy, retries in 2 ms through 0x5005899c) and, from the open's callback
//   through a deferred call (0x500503d4 of 0x50057e7d), builds the frame at 0x62964cdc (0x5005800d): the address byte
//   0x8a, the register, then the operation's bytes, and runs it through PER_SIO's IIC layer on the channel's
//   configuration 0x62964cc4 (channel 10, 400000 Hz; 0x50057cad): a write (0x50: one byte; 0x52: the count's bytes,
//   at most 16) is the IIC write [0x8a, register, data...] (0x50053863); a read (0x41, 0x21: one byte, 0x21 keeps its
//   low byte; 0x43: the count's bytes) the write-read [0x8a, register], restart, [0x8b] and the bytes (0x500538bf with
//   the restart list {1, [2]} set through 0x5005384b). The end (0x50057fa0 for a write, 0x50057fce for a read) calls
//   the record's callback and starts the next record, or closes the channel (0x5005f25f) when the ring is empty. So
//   the chip answers at the 7-bit address 0x45.
// - The registers as the driver uses them: 0x62 a mark the driver writes 0x5a once it has configured the chip and
//   tests at its init (0x50055f44: 0x5a, a shorter re-configuration 0x500579e8; else the full one 0x500573cc, then
//   0x5a); 0x91 the interrupt status (bit 6 a key event, bit 0 a GPIO event), 0x07 bit 3 the FIFO read's error, 0x10
//   the key event FIFO (A-IOEXP-1, 4.7.31); 0x0b..0x0e the keys held (the key read 0x50056462: a byte 0x7f ends the
//   read, any other is an event, its bit 7 set when another follows); 0xc0, 0xc2, 0xc4 the three ports' registers
//   (0x601199a0: the input read 0x50056e2e reads one byte of each into the shadow 0xa32c5310, the GIO write 0x500563e1
//   writes two bytes at each, {the level, the port's bits}); 0xd9..0xdb three latches the init reads before any write
//   (0x50055eed, through 0x50057036: their bits give the expander's wake factor 0xa32c5440); 0xdc..0xde written with
//   the 24 pins' mask 0x7bc060 (0x50056e83); 0x08 written 2 by the FIFO's recovery (0x50056ed8, the configuration's
//   end); the configuration writes 0x01..0x03, 0x08, 0x09, 0x82..0x8e, 0xa8..0xaf, 0xc0..0xc8, 0xc9..0xd4,
//   0xdc..0xde, 0xe8..0xef, 0xf2, 0xf3 from the table 0x6034e128 (and reads 0xc4 first, keeping its bit 7 in 0xc4 and
//   0xc5). The chip is not named in the image; its address, its registers and their use are those of Toshiba's TC3589x
//   keypad and GPIO expanders as Linux's driver names them (include/linux/mfd/tc3589x.h, drivers/gpio/gpio-tc3589x.c;
//   I): 0x91 IRQST (bit 0 GPIIRQ, bit 6 KBDIRQ), 0x10 EVTCODE_FIFO, and per 8 pins, port by port, 0xc0 / 0xc2 / 0xc4
//   GPIODATA (a mask beside each), 0xc6.. GPIODIR (1 an output), 0xc9.. GPIOIS (1 level-sensitive), 0xcc.. GPIOIBE (1
//   both edges), 0xcf.. GPIOIEV, 0xd2.. GPIOIE (the enable), 0xd9.. GPIOMIS (the masked status), 0xdc.. GPIOIC (a 1
//   clears). The driver agrees (D): its configuration writes IS 0, IBE its 24 pins' mask 0x7bc060 and IE 0x79c000.
// - The GPIO event (0x50056f03, run where 0x91 has bit 0; docs/hle-gaps/4.7.md 4.7.51): the three ports into the shadow,
//   the three GPIOMIS bytes, the lowest pin with a bit there cleared at GPIOIC (0x50056e83), the ports again, then the
//   pin's callback (its record's +4 at 0xa32c531c + 12 x pin, while the record is enabled, +0 1) deferred; the
//   handler reads 0x91 at its end and posts itself event 4 again while a bit is left (0x50056632).
// The model (A-IOEXP-2, A-IOEXP-1): every register keeps what is written to it, a write of several bytes the next
// registers in turn and a read of several bytes so (I: the configuration's two-byte writes at 0xc0, 0xc2, 0xc4); a
// GPIODATA read has the levels the session gives its input pins (pins, set_pin) and, for the others, the last write's
// bits; a given pin's change latches its raw status on the edges GPIOIBE or GPIOIEV select (a pin set level-sensitive or
// to an output is refused), GPIOMIS is that with GPIOIE, and 0x91 has bit 0 while GPIOMIS is not 0 (A-IOEXP-3); any other
// read answers the register's last write, but for the status, FIFO and keys registers (A-IOEXP-1, and 0x0b..0x0e the
// keys held at the start, held_keys) and the four registers the driver reads before it writes them: 0x62, 0xd9, 0xda,
// 0xdb read 0 and 0xc4 its write's value or 0 (A-IOEXP-2: a chip not configured since its power-up, no pin latched);
// any other register read before it is written, another address or another form of transfer stops the session. The
// interrupt line (line(low), the SCPU's port the IRQ 320 callback tests) is low while 0x91 is not 0 (I).
import { FirmwareError } from './hle.mjs';
import { bytesHex } from '../util/bytes.mjs';
import { FIFO_DEPTH } from './power.mjs';

export class IoexpChipError extends FirmwareError {}

export const IOEXP_ADDRESS = 0x45, IOEXP_CHANNEL = 10;
const STATUS = 0x91, ERROR = 0x07, FIFO = 0x10, KEYS = [0x0b, 0x0c, 0x0d, 0x0e], FIFO_END = 0x7f, MORE = 0x80;
// A-IOEXP-2: the registers the driver reads before it writes them, and the value each reads then
export const RESET_READS = new Map([[0x62, 0], [0xd9, 0], [0xda, 0], [0xdb, 0], [0xc4, 0]]);
const LOG_KEPT = 256;
// the GPIO registers, the first of each three ports' (a port's data register 2 on from the last one's, the others 1)
const DATA = 0xc0, DIR = 0xc6, IS = 0xc9, IBE = 0xcc, IEV = 0xcf, IE = 0xd2, MIS = 0xd9, IC = 0xdc, PORTS = 3;
const portOf = (first, reg, step = 1) => { const p = (reg - first) / step; return Number.isInteger(p) && p >= 0 && p < PORTS ? p : null; };

export class BodyExpanderChip {
  // line(low): the lab's level of the chip's interrupt line; held_keys: () => the events of the keys held (each the
  // byte the key read stores, bit 7 clear), for 0x0b..0x0e; pins: [[pin, level]] the input pins whose levels the
  // session gives, at their levels before the driver's init (set_pin changes them)
  constructor(line = () => {}, held_keys = () => [], pins = []) {
    this.label = 'S-IOEXPCHIP'; this.address = IOEXP_ADDRESS;
    this.line = line; this.held_keys = held_keys;
    this.regs = new Map();               // register -> the value last written
    this.fifo = [];                      // the key events not read yet
    this.ptr = null;                     // the register a following read starts at
    this.reset_reads = new Set();        // A-IOEXP-2's registers read before their write
    this.writes = 0; this.reads = 0;
    this.key_reads = 0;                  // reads of 0x0b (UI_IN's key read through the task)
    this.log = [];                       // the newest operations: [op, register, value]
    this.low = false;
    this.pins = new Map(pins);           // pin (0..23) -> its level
    this.raw = new Uint8Array(PORTS);    // the pins' latched changes (GPIORIS), cleared at GPIOIC
  }
  fail(what) { throw new IoexpChipError(`S-IOEXPCHIP: ${what}: not what the body expander's driver does (src/lab/ioexpchip.mjs)`); }
  note(op, reg, v) { this.log.push([op, reg, v]); if (this.log.length > LOG_KEPT) this.log.shift(); }
  bit(first, pin) { return ((this.regs.get(first + (pin >> 3)) ?? 0) >> (pin & 7)) & 1; }
  masked(port) { return this.raw[port] & (this.regs.get(IE + port) ?? 0); }
  irq_status() { return (this.fifo.length ? 0x40 : 0) | (this.masked(0) | this.masked(1) | this.masked(2) ? 0x01 : 0); }
  // an input pin's level, changed: its status latched on the edge the driver's configuration selects, and the line
  set_pin(pin, level) {
    if (!this.pins.has(pin)) this.fail(`a level on pin ${pin}, which the session gave none`);
    if (this.pins.get(pin) === level) return;
    if (this.bit(DIR, pin) || this.bit(IS, pin)) this.fail(`a change of pin ${pin}, ${this.bit(DIR, pin) ? 'an output' : 'level-sensitive'} (A-IOEXP-3)`);
    this.pins.set(pin, level);
    this.note('pin', pin, level);
    if (this.bit(IBE, pin) || this.bit(IEV, pin) === level) this.raw[pin >> 3] |= 1 << (pin & 7);
    this.set_line();
  }
  // a port's data register: the given pins' levels, the last write's bits elsewhere
  port_data(port) {
    let v = this.regs.get(DATA + 2 * port) ?? 0;
    for (const [pin, level] of this.pins) if (pin >> 3 === port) v = level ? v | 1 << (pin & 7) : v & ~(1 << (pin & 7));
    return v;
  }
  set_line() { const low = this.irq_status() !== 0; if (low !== this.low) { this.low = low; this.line(low); } }
  // events into the FIFO (the byte the FIFO read hands on: bit 7 the level, bits 6..4 the byte, 3..0 the bit)
  push(events) {
    for (const e of events) {
      if ((e & 0x7F) === FIFO_END || e !== (e & 0xFF)) this.fail(`an event 0x${e.toString(16)} (A-IOEXP-1: a byte other than the FIFO's end)`);
      if (this.fifo.length >= FIFO_DEPTH) this.fail(`a FIFO of ${FIFO_DEPTH} events already (A-IOEXP-1; the reader's error at the ninth is not modelled)`);
      this.fifo.push(e);
    }
    this.set_line();
  }
  // the IIC write segment: [register] names the register a read starts at; [register, data...] writes
  write(addr, data) {
    if (addr !== IOEXP_ADDRESS) this.fail(`a write to address 0x${addr.toString(16)}`);
    if (!data.length || data.length > 17) this.fail(`a write of ${bytesHex(data)}`);
    this.ptr = data[0];
    if (data.length === 1) return;
    for (let i = 1; i < data.length; i++) {
      const reg = data[0] + i - 1;
      if ([STATUS, FIFO, ...KEYS].includes(reg)) this.fail(`a write of 0x${data[i].toString(16)} to register 0x${reg.toString(16)}`);
      if (portOf(MIS, reg) !== null) this.fail(`a write of 0x${data[i].toString(16)} to the masked status 0x${reg.toString(16)}`);
      if (portOf(IC, reg) !== null) this.raw[portOf(IC, reg)] &= ~data[i];
      this.regs.set(reg, data[i]);
      this.writes += 1;
      this.note('write', reg, data[i]);
    }
    this.ptr = null;
    this.set_line();
  }
  read(addr, n) {
    if (addr !== IOEXP_ADDRESS) this.fail(`a read from address 0x${addr.toString(16)}`);
    if (this.ptr === null || n < 1 || n > 16) this.fail(`a read of ${n} bytes ${this.ptr === null ? 'with no register named' : `at register 0x${this.ptr.toString(16)}`}`);
    const out = [];
    for (let i = 0; i < n; i++) out.push(this.reg(this.ptr + i));
    this.ptr = null;
    this.set_line();
    return out;
  }
  reg(reg) {
    let v;
    const port = portOf(DATA, reg, 2), mis = portOf(MIS, reg);
    if (reg === STATUS) v = this.irq_status();
    else if (reg === ERROR && !this.regs.has(reg)) v = 0;
    else if (reg === FIFO) v = this.fifo.length ? this.fifo.shift() : FIFO_END;
    else if (KEYS.includes(reg)) {
      const ev = this.held_keys(), i = reg - KEYS[0];
      if (i === 0) this.key_reads += 1;
      if (ev.length >= KEYS.length || ev.some((e) => e !== (e & 0x7F) || e === FIFO_END)) this.fail(`held key events ${ev.map((e) => e.toString(16)).join(' ')}: not ${KEYS.length - 1} or fewer of 7 bits`);
      v = i < ev.length ? ev[i] | (i + 1 < ev.length ? MORE : 0) : FIFO_END;
    } else if (port !== null && (this.regs.has(reg) || RESET_READS.has(reg))) {
      v = this.port_data(port);
      if (!this.regs.has(reg)) this.reset_reads.add(reg);
    } else if (mis !== null && this.regs.has(IE + mis)) v = this.masked(mis);
    else if (this.regs.has(reg)) v = this.regs.get(reg);
    else if (RESET_READS.has(reg)) { v = RESET_READS.get(reg); this.reset_reads.add(reg); }
    else throw new IoexpChipError(`S-IOEXPCHIP: a read of register 0x${reg.toString(16)}, which was not written in this session: its value on the camera is not known (?)`);
    this.reads += 1;
    this.note('read', reg, v);
    return v;
  }
  status() { return { writes: this.writes, reads: this.reads, registers: this.regs.size, fifo: this.fifo.length, line_low: this.low, reset_reads: [...this.reset_reads], last: this.log.at(-1) ?? null }; }
}
