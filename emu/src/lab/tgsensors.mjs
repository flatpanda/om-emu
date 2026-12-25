// The TG bodies' field sensors (src/fw/models.mjs field_sensors: E129, E132, E145; docs/model-survey.md finding 195):
// the pressure sensor's module started as the boot does, and the chips on the sensors' IIC bus, which S-SIOIIC
// (src/lab/sio.mjs) serves by address. PER_SIO's channel map gives every sensor channel one controller, index 3 (E145
// channels 4 to 7, the TG-5s' 3 to 5, D), so a served sensor needs all the bus's chips here: a transfer to an address
// with no chip stops the session. The addresses of what is read here are at the bodies' field_sensors (src/fw/models.mjs)
// and in the pressure module's rule (src/fw/facts.mjs pressureSensor), since a literal in this directory is an E143 one.
//   H-PRESSINIT  PER_IN's init natively, then its task (fact 'pressure', src/fw/facts.mjs pressureSensor), in the
//                boot's order; then the pressure module's start, which the boot's Usr3 calls (D)
//   S-PRESSCHIP  the pressure chip, by what the firmware reads and writes: Ms5849 (E145), Abs5 (E129, E132)
//   S-COMPASSCHIP the compass chip's identification, its sensitivity bytes and its mode (Compass)
//   S-ACCCHIP    the TG-5s' accelerometer: its identification and its set-up (Lis331)
//   A-PRESS-1    the air: 1013.25 hPa at 20 degrees C, which no camera's recording gives; a session's to change
//                (chip.air)
import { MODEL_INFO, fact } from '../fw/model.mjs';
import { FirmwareError } from './hle.mjs';
import { SioBus } from './sio.mjs';
import { bytesHex } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { show } from '../util/show.mjs';

export class SensorError extends FirmwareError {}

// the air the pressure chips measure (A-PRESS-1); 1013.25 hPa is also the firmware's sea-level reference at its reset
export const AIR = { hpa: 1013.25, celsius: 20 };
const be16 = (v) => [v >> 8 & 0xff, v & 0xff];

// What the chips share: one address, a register pointer that a write segment's first byte sets
class Chip {
  constructor(label, address) { this.label = label; this.address = address; this.ptr = null; }
  fail(what) { throw new SensorError(`${this.label}: ${what}: not what the firmware's driver does (src/lab/tgsensors.mjs)`); }
  check(addr, what) { if (addr !== this.address) this.fail(`${what} address 0x${addr.toString(16)}, not 0x${this.address.toString(16)}`); }
  // the register a read answers: the one the write segment before it named, taken once
  pointer(n) {
    if (this.ptr === null) this.fail(`a read of ${n} bytes with no register named`);
    const reg = this.ptr;
    this.ptr = null;
    return reg;
  }
}

// E145's pressure chip (channel 4, address 0x76). The firmware (D): the init reads the calibration, 16 big-endian words
// from the registers 0xe0 + 2i, one a transfer, and writes 0xff to 0x18 and 0x0600, low byte first, to 0x20. A
// measurement wants bit 0 of the status 0x1e clear, sends the command 0x4c alone, sleeps 20 ms and wants the bit set; it
// then reads 6 bytes from 0x5c, the temperature's and the pressure's 24-bit counts, and writes 1 to 0x1c, after which
// the next one wants the bit clear again: a write there clears it (I). The conversion's own time is not modelled: the
// bit is set from the command on. The formula (on a board byte below 2, as the lab's): dT = Dt - C5 * 2^8; TEMP = 2000 +
// dT * C6 / 2^23 (1/100 degree); OFF = C2 * 2^16 + C4 * dT / 2^7; SENS = C1 * 2^15 + C3 * dT / 2^8; P = (Dp * SENS /
// 2^21 - OFF) / 2^13 (1/10 hPa), C1..C6 the words 3 to 8. The calibration is the model's own (a camera's differs from
// chip to chip), the counts its inverse for the air, so the record holds the air whatever the calibration is
const MS_PROM = 0xe0, MS_WORDS = 16, MS_STATUS = 0x1e, MS_CONVERT = 0x4c, MS_DATA = 0x5c, MS_CLEAR = 0x1c;
const MS_SETUP = { 0x18: 'ff', 0x20: '0006', [MS_CLEAR]: '01' };
const MS_CAL = [0x8000, 0x8000, 0x4000, 0x4000, 0x8000, 0x6000];        // C1..C6
export class Ms5849 extends Chip {
  constructor(address = 0x76, air = AIR) {
    super('S-PRESSCHIP', address);
    this.air = { ...air };
    this.prom = new Uint16Array(MS_WORDS);
    this.prom.set(MS_CAL, 3);
    this.ready = false;
    this.conversions = 0;
  }
  counts() {
    const [c1, c2, c3, c4, c5, c6] = MS_CAL, dT = (this.air.celsius * 100 - 2000) * 2 ** 23 / c6;
    const off = c2 * 2 ** 16 + c4 * dT / 2 ** 7, sens = c1 * 2 ** 15 + c3 * dT / 2 ** 8;
    const out = [Math.round(dT + c5 * 2 ** 8), Math.round((this.air.hpa * 10 * 2 ** 13 + off) * 2 ** 21 / sens)];
    if (out.some((v) => !(v >= 0 && v < 2 ** 24))) throw new SensorError(`${this.label}: the air ${show(this.air)} is outside the chip's 24-bit counts (${out.join(', ')})`);
    return out;
  }
  write(addr, data) {
    this.check(addr, 'a write to');
    const [reg, ...value] = data;
    if (value.length) {
      if (MS_SETUP[reg] !== bytesHex(value)) this.fail(`a write of ${bytesHex(data)}`);
      if (reg === MS_CLEAR) this.ready = false;
    } else if (reg === MS_CONVERT) { this.data = this.counts(); this.ready = true; this.conversions += 1; } else {
      if (!(reg === MS_STATUS || reg === MS_DATA || (reg >= MS_PROM && !(reg & 1)))) this.fail(`a write of ${bytesHex(data)}`);
      this.ptr = reg;
    }
  }
  read(addr, n) {
    this.check(addr, 'a read from');
    const reg = this.pointer(n);
    if (reg >= MS_PROM && n === 2) return be16(this.prom[(reg - MS_PROM) / 2]);
    if (reg === MS_STATUS && n === 1) return [this.ready ? 1 : 0];
    if (reg === MS_DATA && n === 6 && this.ready) return this.data.flatMap((v) => [v >> 16, ...be16(v)]);
    return this.fail(`a read of ${n} bytes from 0x${reg.toString(16)}${this.ready ? '' : ' with no measurement'}`);
  }
  status() { return { air: this.air, conversions: this.conversions, ready: this.ready }; }
}

// The TG-5s' pressure chip (channel 3, address 0x28). The firmware (D): a measurement sends the command 0xac
// alone, waits 10 ms and reads 5 bytes with no register named; the first must be 0x40, then two big-endian halves, the
// pressure 1000 + (P - 16712) * 0.084015 hPa and the temperature (T - 16384) * 0.003052 degrees C. A read with no command before it stops the session
const ABS_CONVERT = 0xac, ABS_OK = 0x40;
export class Abs5 extends Chip {
  constructor(address = 0x28, air = AIR) { super('S-PRESSCHIP', address); this.air = { ...air }; this.ready = false; this.conversions = 0; }
  write(addr, data) {
    this.check(addr, 'a write to');
    if (data.length !== 1 || data[0] !== ABS_CONVERT) this.fail(`a write of ${bytesHex(data)}`);
    this.ready = true;
    this.conversions += 1;
  }
  read(addr, n) {
    this.check(addr, 'a read from');
    if (n !== 5 || !this.ready) this.fail(`a read of ${n} bytes${this.ready ? '' : ' with no measurement'}`);
    this.ready = false;
    const p = Math.round((this.air.hpa - 1000) / 0.084015 + 16712), t = Math.round(this.air.celsius / 0.003052 + 16384);
    if ([p, t].some((v) => !(v >= 0 && v < 2 ** 16))) throw new SensorError(`${this.label}: the air ${show(this.air)} is outside the chip's 16-bit counts (${p}, ${t})`);
    return [ABS_OK, ...be16(p), ...be16(t)];
  }
  status() { return { air: this.air, conversions: this.conversions, ready: this.ready }; }
}

// The compass chip (address 0x0c; E145 channel 5, the TG-5s 3 and 4). The firmware (D): WHOAMI, the registers 0 and 1,
// must read 48 0d (E145) or 48 04 (the TG-5s); the init sets the mode 0x31 to 31, reads three
// sensitivity bytes from 0x60 and sets the mode to 0; the start sets the mode to 6 and bit 7 of 0x30. The sensitivity
// bytes are 128, no adjustment, as an AK09912's (I). The field's measurement is not modelled: its data-ready pin 103 never
// moves, so the firmware does not read the data (0x10), and a read of it stops the session
const COMPASS_MODES = [0, 6, 31], COMPASS_ASA = [128, 128, 128];
export class Compass extends Chip {
  constructor(address = 0x0c, id = [0x48, 0x0d]) { super('S-COMPASSCHIP', address); this.id = id; this.regs = new Map([[0x30, 0], [0x31, 0]]); }
  write(addr, data) {
    this.check(addr, 'a write to');
    if (data.length === 1) { this.ptr = data[0]; return; }
    if (data.length !== 2 || !this.regs.has(data[0]) || (data[0] === 0x31 && !COMPASS_MODES.includes(data[1]))) this.fail(`a write of ${bytesHex(data)}`);
    this.regs.set(data[0], data[1]);
  }
  read(addr, n) {
    this.check(addr, 'a read from');
    const reg = this.pointer(n);
    if (reg + n <= 2) return this.id.slice(reg, reg + n);
    if (reg >= 0x60 && reg + n <= 0x63 && this.regs.get(0x31) === 31) return COMPASS_ASA.slice(reg - 0x60, reg - 0x60 + n);
    if (n === 1 && this.regs.has(reg)) return [this.regs.get(reg)];
    return this.fail(`a read of ${n} bytes from 0x${reg.toString(16)} in mode ${this.regs.get(0x31)}`);
  }
  status() { return { id: bytesHex(this.id), mode: this.regs.get(0x31) }; }
}

// The TG-5s' accelerometer (channel 5, address 0x18). The firmware (D): WHO_AM_I, the register 0x0f,
// must read 0x32; it then writes 0x2f to 0x20 and 2 to 0x22 and closes the channel. On another answer it closes channel 3
// and not its own, and the controller all the sensors share stays held for good. The samples are not
// modelled: the pin 105 that announces them never moves (the gauge's are S-ACCSAMPLE's, src/lab/acc.mjs, where a body has it)
const ACC_SETUP = { 0x20: 0x2f, 0x22: 0x02 };
export class Lis331 extends Chip {
  constructor(address = 0x18, id = 0x32) { super('S-ACCCHIP', address); this.id = id; this.regs = new Map(); }
  write(addr, data) {
    this.check(addr, 'a write to');
    if (data.length === 1) { this.ptr = data[0]; return; }
    if (data.length !== 2 || ACC_SETUP[data[0]] !== data[1]) this.fail(`a write of ${bytesHex(data)}`);
    this.regs.set(data[0], data[1]);
  }
  read(addr, n) {
    this.check(addr, 'a read from');
    const reg = this.pointer(n);
    if (reg !== 0x0f || n !== 1) this.fail(`a read of ${n} bytes from 0x${reg.toString(16)}`);
    return [this.id];
  }
  status() { return { regs: Object.fromEntries(this.regs) }; }
}

const CHIPS = { ms5849: () => new Ms5849(), abs5: () => new Abs5(), compass0d: () => new Compass(0x0c, [0x48, 0x0d]), compass04: () => new Compass(0x0c, [0x48, 0x04]), lis331: () => new Lis331() };
export const sensorLabels = () => [...new Set(Object.values(CHIPS).map((make) => make().label))];

export class FieldSensors {
  constructor(session, mutant = null) {
    this.s = session;
    this.lab = session.lab;
    this.f = fact('pressure');
    this.chips = new Map(MODEL_INFO.field_sensors.map(({ channel, device }) => {
      if (!CHIPS[device]) throw new SensorError(`field_sensors: ${device} on channel ${channel} is not a chip the lab has (${Object.keys(CHIPS).join(', ')})`);
      const chip = CHIPS[device]();
      if (mutant === 'acc-id' && chip.label === 'S-ACCCHIP') chip.id = 0;   // the control: the bus held for good
      return [channel, chip];
    }));
    this.sends = 0;                       // the synchronous sends to PER_PRESSURE that ran natively
  }
  get pressure() { return [...this.chips.values()].find((c) => c.label === 'S-PRESSCHIP'); }
  // the bus: the session's SioBus (the TG-5s' charger's), or one of its own
  bus_bring_up() {
    const s = this.s, list = [...this.chips].map(([channel, device]) => ({ channel, device }));
    if (s.sio) for (const { channel, device } of list) s.sio.attach(channel, device);
    else { s.sio = new SioBus(this.lab, list); s.sio.bring_up(!!s.sio_map); }
  }
  bring_up() {
    const lab = this.lab, { init, task, start, queue } = this.f;
    this.bus_bring_up();
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === task).map(([t]) => t);
    if (ids.length !== 1 || lab.nk.state(ids[0]) !== 0x10) throw new SensorError(`H-PRESSINIT: static tasks with entry ${h8(task)}: ${show(ids)}, not one dormant`);
    lab.lt.allow.add(task);
    // PER_PRESSURE's own task answers the start's and the stop's synchronous sends
    const own = lab._sync_send.bind(lab);
    lab._sync_send = (h, r) => {
      if ((r.d0 & 0xFFFF) !== lab._queue(queue)) return own(h, r);
      this.sends += 1;
      return lab.passthrough(r);
    };
    lab.call(init, null, null, null, 2000000);           // it starts the task itself
    this.s.settle('H-PRESSINIT PER_IN');
    if (lab.nk.state(ids[0]) !== 4) throw new SensorError(`H-PRESSINIT: PER_IN's task ${ids[0]} is ${show(lab.task_states())} after its start, not waiting`);
    this.tid = ids[0];
    lab.call(start, null, null, null, 2000000);
    this.s.settle('H-PRESSINIT start');
  }
  // the record's first halfwords: whether above water, and the pressure (halfword 1, hPa)
  record() {
    const b = this.lab.sim.read(this.f.record, 4), i = this.lab.sim.read(this.f.interval, 2);
    return { above: b[0] | b[1] << 8, hpa: (b[2] | b[3] << 8) << 16 >> 16, interval: i[0] | i[1] << 8 };
  }
  status() { return { tid: this.tid, sends: this.sends, record: this.record(), chips: Object.fromEntries([...this.chips].map(([ch, c]) => [ch, { label: c.label, ...c.status() }])) }; }
}
