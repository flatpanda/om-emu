// The peripheral rails' power on a body whose modules ask PER_PCNT for it (H-RAILSTART, S-PWRIC; fact rail_control,
// src/fw/facts.mjs railControl; docs/hle-gaps/4.4.md 4.4.21; D unless tagged). A module queues {channel, on or off} with
// a callback; PER_PCNT's task (its queue is named QPERPCONT) counts each channel's users, drives the channel's pin with
// the waits its table gives and calls back. The lens's power-on waits for that callback. Both run natively here:
//   H-RAILSTART  the task's init, which the boot calls, and the static task started, as the boot's task start would
//   S-PWRIC      the power IC at the far end of PER_SIO's channel for it (fact rail_control.channel, behind S-SIOIIC,
//                src/lab/sio.mjs), to which the task writes a table of registers when it starts. The model keeps what is
//                written, one register and one byte a write; a read, another address or another length stops the
//                session. What the registers do is not read (?), and no rail's voltage is modelled: a channel that is on
//                is a pin that is high
// On E134 the IC and three of the channels are its sub-CPU's, asked with commands 0x10 and 0x91 (S-SCPUDEV,
// src/lab/scpudev.mjs; docs/model-survey.md finding 220): no S-PWRIC there
import { FirmwareError, disasm } from './hle.mjs';
import { SioBus } from './sio.mjs';
import { indexPages, allowPage } from './shoe.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesHex } from '../util/bytes.mjs';

export class RailError extends FirmwareError {}

export const PWRIC_ADDRESS = 0x30;

export class PowerIc {
  constructor() { this.label = 'S-PWRIC'; this.address = PWRIC_ADDRESS; this.regs = new Map(); }
  fail(what) { throw new RailError(`S-PWRIC: ${what}: not what the driver's start does (src/lab/rails.mjs)`); }
  write(addr, data) {
    if (addr !== PWRIC_ADDRESS) this.fail(`a write to address 0x${addr.toString(16)}`);
    if (data.length !== 2) this.fail(`a write of ${bytesHex(data)}`);
    this.regs.set(data[0], data[1]);
  }
  read(addr, n) { return this.fail(`a read of ${n} bytes from address 0x${addr.toString(16)}`); }
  status() { return { registers: Object.fromEntries([...this.regs].map(([r, v]) => [r.toString(16), v])) }; }
}

// s: the PlaySession, its deferred calls and PER_SIO's channel map set (H-SIOMAP), its S-SIOIIC bus up where the body has
// sio_devices; f: fact rail_control {init, task, sio_regs, channel}; start(entry, label): starts the static task with that entry
// and gives its id. Returns {tid, chip}
export function startRails(s, f, start) {
  if (!s.sio && !s.sio_map) throw new RailError('H-RAILSTART: PER_SIO\'s channel map is not set (H-SIOMAP)');
  const { lab } = s, e0 = lab.kernel.errors.length, own = f.channel === null, chip = own ? null : new PowerIc();
  // E134's IC is its sub-CPU's (fact rail_control.channel null), which the task asks for it (S-SCPUDEV's 0x10 and 0x91)
  if (own) { if (!lab.scpu_dev) throw new RailError('H-RAILSTART: the rails are the sub-CPU\'s, and no sub-CPU runs'); }
  else if (s.sio) s.sio.attach(f.channel, chip);            // the bus of the body's own sio_devices (sio_bring_up)
  else { s.sio = new SioBus(lab, [{ channel: f.channel, device: chip }]); s.sio.bring_up(true); }
  // the channel's controller index's registers, which PER_SIO's IIC configuration writes, allowed in the lab stub: on the
  // E144 family's board a row holds two pages, the channel's own and its port's
  const { pages } = own ? { pages: [] } : indexPages(lab.sim, ...f.sio_regs, s.sio.indices[f.channel]);
  if (!own && !pages.length) throw new RailError(`H-RAILSTART: no registers for channel ${f.channel}`);
  for (const page of pages) allowPage(lab.sim, page, (what) => new RailError(`H-RAILSTART: ${what}`));
  lab.step(`H-RAILSTART PER_PCNT's init ${h8(f.init)}`, () => lab.call(f.init, null, null, null, 200000));
  const tid = start(f.task, 'H-RAILSTART');
  s.settle('H-RAILSTART');
  const errlog = lab.kernel.errors.slice(e0).map(([c, , , at]) => `${h8(c)} from ${at}`);
  const up = own ? lab.scpu_dev.railIc === 'start' : chip.regs.size > 0;
  if (lab.nk.state(tid) !== 0x4 || !up || errlog.length) {
    throw new RailError(`H-RAILSTART: after the start: task ${tid} in state 0x${lab.nk.state(tid).toString(16)} (want waiting), the power IC ${own ? lab.scpu_dev.railIc ?? 'not asked for' : JSON.stringify(chip.status().registers)}, error logs ${errlog.join(', ') || 'none'}`);
  }
  return { tid, chip };
}

// S-PWRSIO, E118's power chip (docs/hle-gaps/4.4.md 4.4.26; D, E118 4.1): PER_PCNT there reaches it by a serial transfer
// of its own (f.transfer) with a packet: +1 the operation, +4 the chip's word, +12 the data's address, +24 the
// completion (run time), +32 the status. A write is kept and completes at once; what the words do is not read (?), and
// any other transfer stops the session. f: models.mjs lens_driver's power {init, task, transfer}; start as startRails'
export const PWRSIO_WRITES = [0x30, 0x50];
export function startPower(s, f, start) {
  const { lab } = s, chip = new Map();
  lab.hook(f.transfer, (h, r) => {
    const p = r.a0 >>> 0, op = lab.sim.read(p + 1, 1)[0], done = lab.sim.u32(p + 24);
    if (!PWRSIO_WRITES.includes(op) || !done) throw new RailError(`S-PWRSIO: a transfer of operation 0x${op.toString(16)}, completion ${h8(done)}: only writes with a completion are modelled (src/lab/rails.mjs)`);
    chip.set(lab.sim.u32(p + 4), { op, value: lab.sim.u32(lab.sim.u32(p + 12)) });
    lab.sim.write(p + 32, new Uint8Array(4));
    h.finish_after(r, disasm(done), { a0: p });
  }, 'S-PWRSIO');
  lab.step(`H-RAILSTART PER_PCNT's init ${h8(f.init)}`, () => lab.call(f.init, null, null, null, 200000));
  start(f.task, 'H-RAILSTART');
  s.settle('H-RAILSTART');
  return chip;
}
