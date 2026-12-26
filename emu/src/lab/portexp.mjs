// The body's IO expander on PER_SIO's channel 12 of the E144 family's later bodies (E144, E148; docs/hle-gaps/4.7.md
// 4.7.63), behind S-SIOIIC (src/lab/sio.mjs). Its driver switches device supplies; the power-off and the sleep go
// through it, and with no chip answering, the driver's failure path resets the camera (E144, X). The chips
// are not named in the images (?); each model is what the driver's accesses show (D):
//
//   S-PORTEXP      E148 (address 0x20): four registers, 0 the inputs, 1 the outputs, 2 the polarity, 3 the direction (a set
//                  bit an input), one byte a transfer: the layout common 8-bit expanders share (I). A register keeps
//                  what is written; register 0 reads the pins, an output's at its level.
//                  E144 (address 0x0e): another chip, whose registers keep what is written.
//                  Another address, register or length stops the session
//   A-PORTEXP-1    E148: every pin not driven reads high (?: what is wired to it is not known)
//   A-PORTEXP-2    E144: the three registers the driver reads before it writes them (0x08, 0x10, 0x11) read 0
//   H-PORTEXPTASK  the driver's task, which the boot starts, started at the play bring-up (portExpanderStart)
import { FirmwareError } from './hle.mjs';
import * as K from './kernel.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesHex } from '../util/bytes.mjs';

export class PortExpanderError extends FirmwareError {}

export const PORT_EXPANDER_CHANNEL = 12, PORT_EXPANDER_ADDRESS = 0x20;
const INPUT = 0, OUTPUT = 1, POLARITY = 2, CONFIG = 3;

// H-PORTEXPTASK (f: the fact): the driver's init as the boot calls it, which starts its task, or, where the task's
// own entry runs the init, that task started. settle: the caller's. Returns the bus transfers it made
export function portExpanderStart(lab, f, sio, settle) {
  const Err = PortExpanderError, u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
  const n0 = sio.transfers.length, e0 = lab.kernel.errors.length;
  const ids = f.task === undefined ? [u16(f.id_word)] : [...lab.nk.tasks()].filter(([, [e]]) => e === f.task).map(([t]) => t);
  const entry = ids.length === 1 ? lab.nk.entry(ids[0]) : undefined;
  if (!entry || lab.nk.state(ids[0]) !== 0x10) throw new Err(`H-PORTEXPTASK: the expander's static task: ${ids.join(', ') || 'none'}, not one dormant`);
  lab.lt.allow.add(entry);
  if (f.init !== undefined) lab.step(`H-PORTEXPTASK the expander's driver init ${h8(f.init)}`, () => lab.call(f.init, null, null, null, 2000000));
  else {
    const [rc] = lab.nk.svc('act_tsk', { d0: ids[0] });
    if (rc !== K.E_OK) throw new Err(`H-PORTEXPTASK: act_tsk(${ids[0]}) = ${rc}`);
  }
  settle('H-PORTEXPTASK');
  const errlog = lab.kernel.errors.slice(e0).map(([c, , , w]) => `${h8(c)} from ${w}`);
  if (errlog.length || sio.transfers.length === n0 || lab.nk.state(ids[0]) !== 4) {
    throw new Err(`H-PORTEXPTASK: after the driver's start: task ${ids[0]} state ${lab.nk.state(ids[0])}, ${sio.transfers.length - n0} transfers, errlog ${errlog.join('; ') || 'none'}`);
  }
  return sio.transfers.length - n0;
}

export class PortExpander {
  constructor(pins = 0xFF) {
    this.label = 'S-PORTEXP';
    this.assumption = 'A-PORTEXP-1';
    this.address = PORT_EXPANDER_ADDRESS;              // its own on a controller index shared with the power IC's channel
    this.pins = pins;                                  // the levels outside, for the pins set as inputs (A-PORTEXP-1)
    this.regs = [null, 0xFF, 0x00, 0xFF];              // output, polarity and configuration at power-up (I)
    this.ptr = null;                                   // the register a following read answers
    this.log = [];                                     // [op, register, value]
  }
  fail(what) { throw new PortExpanderError(`S-PORTEXP: ${what}: not what the body expander's driver does (src/lab/portexp.mjs)`); }
  input() {
    const inputs = this.regs[CONFIG], level = (this.pins & inputs) | (this.regs[OUTPUT] & ~inputs);
    return (level ^ (this.regs[POLARITY] & inputs)) & 0xFF;
  }
  write(addr, data) {
    if (addr !== PORT_EXPANDER_ADDRESS) this.fail(`a write to address 0x${addr.toString(16)}`);
    if (!(data.length === 1 || data.length === 2) || data[0] > CONFIG || (data.length === 2 && data[0] === INPUT)) this.fail(`a write of ${bytesHex(data)}`);
    this.ptr = data[0];
    if (data.length === 1) return;
    this.regs[data[0]] = data[1]; this.ptr = null; this.log.push(['write', data[0], data[1]]);
  }
  read(addr, n) {
    if (addr !== PORT_EXPANDER_ADDRESS) this.fail(`a read from address 0x${addr.toString(16)}`);
    if (n !== 1 || this.ptr === null) this.fail(`a read of ${n} bytes ${this.ptr === null ? 'with no register named' : `of register ${this.ptr}`}`);
    const reg = this.ptr, value = reg === INPUT ? this.input() : this.regs[reg];
    this.ptr = null; this.log.push(['read', reg, value]);
    return [value];
  }
  status() { return { output: this.regs[OUTPUT], polarity: this.regs[POLARITY], config: this.regs[CONFIG], ops: this.log.length, last: this.log.at(-1) ?? null }; }
}

export const WIDE_EXPANDER_ADDRESS = 0x0E;
const WIDE_RESET_READS = new Map([[0x08, 0], [0x10, 0], [0x11, 0]]);   // A-PORTEXP-2
export class WidePortExpander {
  constructor() {
    this.label = 'S-PORTEXP';
    this.assumption = 'A-PORTEXP-2';
    this.address = WIDE_EXPANDER_ADDRESS;
    this.regs = new Map(WIDE_RESET_READS);
    this.ptr = null;
    this.log = [];
  }
  fail(what) { throw new PortExpanderError(`S-PORTEXP: ${what}: not what the body expander's driver does (src/lab/portexp.mjs)`); }
  write(addr, data) {
    if (addr !== WIDE_EXPANDER_ADDRESS) this.fail(`a write to address 0x${addr.toString(16)}`);
    if (!(data.length === 1 || data.length === 2)) this.fail(`a write of ${bytesHex(data)}`);
    this.ptr = data[0];
    if (data.length === 1) return;
    this.regs.set(data[0], data[1]); this.ptr = null; this.log.push(['write', data[0], data[1]]);
  }
  read(addr, n) {
    if (addr !== WIDE_EXPANDER_ADDRESS) this.fail(`a read from address 0x${addr.toString(16)}`);
    const reg = this.ptr, value = this.regs.get(reg);
    if (n !== 1 || value === undefined) this.fail(`a read of ${n} bytes ${reg === null ? 'with no register named' : `of register 0x${reg.toString(16)}${value === undefined ? ', not written before' : ''}`}`);
    this.ptr = null; this.log.push(['read', reg, value]);
    return [value];
  }
  status() { return { regs: Object.fromEntries(this.regs), ops: this.log.length, last: this.log.at(-1) ?? null }; }
}
