// The camera's USB device side behind --usb host (docs/hle-gaps/4.10.md 4.10.8): the USB tasks the boot starts, started
// (H-USBSTART), with what they reach that the lab has no model of answered by name. E143's addresses, disassembly
// notation, D unless tagged; every place is read from the body's own image by its form, so E146 and E147 need none.
//
// H-USBSTART. USTART5's marks 5_m and 5_n (0x501ea4c9..0x501ea5a1) start TSK_PTPCOM (60), TSK_PTPACY (61), TSK_LANG
// (62), TSK_TPC (36), PC_UAM (97) and PC_PD_COM (127), each by one form: a call of the task's init (PC_UAM has none),
// `movhu (id word),d0; exth d0; call act; mov name,a0; call report`. PC_UAM's task starts PC_USB (98) and the other
// PC_ tasks by the same form (0x51023eed), and PC_USB starts PC_USBSRV (99) (0x51023fc9). The lab, ending the init task,
// started none of them, so S-MODACK answered the application's StartComm (command 1 to TSK_TPC's queue TPC_CONTROL,
// 0x503ec117) with nothing done. Here the inits and act_tsk run natively in the boot's order after the application's
// start (USTART5 waits for CA_MAIN's), and the synchronous sends to TPC_CONTROL, PC_UAM, PC_USB and PTPCOM_EXEC go to
// their receivers (the last: TSK_TPC's connect mode, command 1 at 0x5189895b, without which PTPCOM pads each response to
// 64 bytes, 0x51899069..0x51899092; X). PC_PD_COM stays dormant: it passes each request to the sub-CPU (PER_SCPU
// command 0x40), whose USB PD side is not modelled.
// S-USBPD: the three requests of PC_USB's start to PC_PD_COM's queue, answered with the values the callers take when
// their send fails: command 4 (0x5102b3f4, +2 of the request) 2048, the value the start wants (0x510242e8; anything
// else raises event 0x0100002c), command 6 (0x5102b4e9) voltage 0, command 9 (0x5102b5aa) E_OK, its result unused.
// S-USBI2C: the part at the 7-bit address 0x6a on PER_SIO's channel 9, which PC_USB writes before its loop and at each
// start and off (0x50004246: registers 0x1c, 0x1d and 0x24), waiting for each transfer for ever. What it is, ?; its
// writes are taken and kept (S-SIOIIC serves the channel), a read or another address stops the session.
// The controller itself is S-DWC3 (src/dev/dwc3.mjs). The lab has no host on the bus: no reset, no connect. PC_USB
// gives a host 5 s, three times (its timer's callback 0x51024925: two restarts through PC_USBSRV, 0x09000005), and
// then calls the reboot request 0x50038bd7 with 0x00800000: refused by name there.
import { IMAGE_BASE } from '../fw/model.mjs';
import { FirmwareError, where } from './hle.mjs';
import { SioBus } from './sio.mjs';
import { allowIndexPage } from './shoe.mjs';
import { queueIds } from '../fw/facts-play.mjs';
import { bytesHex, pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import * as K from './kernel.mjs';

export class UsbDevError extends FirmwareError {}

const BOOT = ['TSK_PTPCOM', 'TSK_PTPACY', 'TSK_LANG', 'TSK_TPC', 'OBJ_NAME_P_PC_UAM'];
const CHILD = 'OBJ_NAME_P_PC_', DORMANT = 'OBJ_NAME_P_PC_PD_COM', FIRST = 'OBJ_NAME_P_PC_USB';
const QUEUES = ['TPC_CONTROL', 'PC_UAM', 'PC_USB', 'PTPCOM_EXEC'];
const NO_HOST = 0x00800000, PD_NONE = 2048, TRACE_LINES = [0x18010056, 0x18010062];
export const USB_I2C = { channel: 9, addr: 0x6a };   // 0x500041c4 and 0x50004248; E146 0x500041ca, E147 0x500041be

const latin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
function places(image, bytes) {
  const out = [];
  for (let i = image.indexOf(bytes[0]); i >= 0; i = image.indexOf(bytes[0], i + 1)) {
    let k = 1;
    while (k < bytes.length && image[i + k] === bytes[k]) k++;
    if (k === bytes.length) out.push(i);
  }
  return out;
}
// The boot's start of the task `name`: {name, word, act, report, before}, word the task id's halfword (run-time), act
// and report the two calls' targets, before the call ahead of the row (image offsets). Another count than one is refused
export function taskRow(image, name, base = IMAGE_BASE) {
  const u32 = (o) => (image[o] | image[o + 1] << 8 | image[o + 2] << 16 | image[o + 3] << 24) >>> 0;
  const target = (o) => (image[o] === 0xDD ? (o + (u32(o + 1) | 0)) >>> 0 : null);   // call rel32
  const at = places(image, latin(`\0${name}\0`));
  if (at.length !== 1) throw new UsbDevError(`H-USBSTART: the name ${name} is in the image ${at.length} times`);
  // `movhu (word),d0` 6, `exth d0` 1, `call act` 7, `mov name,a0` 6, `call report`
  const rows = places(image, [0xFC, 0xDC, ...pack('<I', base + at[0] + 1)]).map((o) => o - 14)
    .filter((o) => image[o] === 0xFC && image[o + 1] === 0xAC && image[o + 6] === 0x18 && target(o + 7) !== null && target(o + 20) !== null);
  if (rows.length !== 1) throw new UsbDevError(`H-USBSTART: ${rows.length} places start the task ${name}`);
  // the call before it, if it takes no argument: with `mov imm32,a0` it is the boot's mark (0x500039f7, "5_n")
  const o = rows[0], marked = image[o - 13] === 0xFC && image[o - 12] === 0xDC, before = marked ? null : target(o - 7);
  return { name, word: u32(o + 2), act: target(o + 7), report: target(o + 20), before };
}
// The start rows of the USB tasks: {boot: [{name, word, init}], children: [{name, word}]}: word the task id's halfword
// (run-time), init the function called just before the row, or null. A name, or a row for it, found other than once is refused
export function usbTaskRows(image, base = IMAGE_BASE) {
  const row = (name) => taskRow(image, name, base);
  const names = places(image, latin(`\0${CHILD}`)).map((o) => String.fromCharCode(...image.subarray(o + 1, image.indexOf(0, o + 1))));
  const boot = BOOT.map(row), children = names.filter((n) => !BOOT.includes(n) && n !== DORMANT).map(row);
  const one = boot[0];
  const odd = [...boot, ...children].find((r) => r.act !== one.act || r.report !== one.report);
  if (odd) throw new UsbDevError(`H-USBSTART: the start of ${odd.name} calls other functions than ${one.name}'s`);
  if (!children.some((r) => r.name === FIRST)) throw new UsbDevError(`H-USBSTART: no task ${FIRST}`);
  return { boot: boot.map(({ name, word, before }) => ({ name, word, init: before === null || before === one.report ? null : before + 0x50000000 })),
    children: children.map(({ name, word }) => ({ name, word })) };
}
// The reboot request (0x50038bd7): `mov d0,(0x97f00114); mov 0xffff0000,d1; mov (0x97f00114),d0`, one place
export function rebootRequest(image) {
  const at = places(image, [0xFC, 0x81, 0x14, 0x01, 0xF0, 0x97, 0xFC, 0xCD, 0x00, 0x00, 0xFF, 0xFF, 0xFC, 0xA4, 0x14, 0x01, 0xF0, 0x97]);
  if (at.length !== 1) throw new UsbDevError(`H-USBSTART: ${at.length} places of the image are the reboot request`);
  return at[0] + 0x50000000;
}

class UsbPart {
  constructor() { this.label = 'S-USBI2C'; this.address = USB_I2C.addr; this.writes = []; }
  write(addr, data) {
    if (addr !== USB_I2C.addr) throw new UsbDevError(`S-USBI2C: a write to the address 0x${addr.toString(16)} on PER_SIO's channel ${USB_I2C.channel}`);
    this.writes.push(bytesHex(data));
  }
  read(addr, n) { throw new UsbDevError(`S-USBI2C: a read of ${n} bytes from the address 0x${addr.toString(16)} on PER_SIO's channel ${USB_I2C.channel}: what the part answers is not known`); }
  status() { return { writes: this.writes.length, last: this.writes.at(-1) ?? null }; }
}

export class UsbDevice {
  // session: the PlaySession; names: the queue-name run's address (src/lab/take.mjs); pd: PC_PD_COM's queue
  constructor(session, { names, pd }) {
    this.session = session; this.lab = session.lab; this.pd = pd;
    this.dev = this.lab.sim.m.devices.usb;
    if (!this.dev) throw new UsbDevError('H-USBSTART: the machine has no USB device controller (its usb option)');
    const image = this.lab.image;
    this.rows = usbTaskRows(image); this.reboot = rebootRequest(image);
    this.queues = queueIds(image, names, QUEUES);
    this.sent = []; this.asked = [];               // the sends passed on {queue, command}, S-USBPD's answers' commands
  }
  tid(row) { const b = this.lab.sim.read(row.word, 2); return b[0] | b[1] << 8; }
  bring_up() {
    const { lab, session } = this, sim = lab.sim;
    this.part = new UsbPart();
    if (session.sio) session.sio.attach(USB_I2C.channel, this.part);
    else {
      session.sio = new SioBus(lab, [{ channel: USB_I2C.channel, device: this.part }]);
      session.sio.bring_up(!!sim.u32(session.sio.f.channels));
    }
    allowIndexPage(sim, session.sio.indices[USB_I2C.channel], (what) => new UsbDevError(`S-USBI2C: ${what}`));
    this.sync_install();
    lab.observe(this.reboot, (l, r) => {
      if ((r.d0 >>> 0) === NO_HOST) throw new UsbDevError(`S-DWC3: no USB host enumerates the camera: PC_USB's third 5 s wait for one asks for a reboot (${h8(this.reboot)}, code ${h8(NO_HOST)}, from ${where(r.mdr)}), which the lab does not follow (docs/hle-gaps/4.10.md 4.10.8)`);
    }, 'obs-usb-reboot');
    const e0 = lab.kernel.errors.length, all = [...this.rows.boot, ...this.rows.children].map((row) => ({ ...row, tid: this.tid(row) }));
    const tasks = new Map(lab.nk.tasks());
    for (const { name, tid } of all) {
      if (!tasks.has(tid) || lab.nk.state(tid) !== 0x10) throw new UsbDevError(`H-USBSTART: ${name}'s task ${tid} is not a dormant static task`);
      lab.lt.allow.add(tasks.get(tid)[0]);
    }
    for (const { name, tid, init } of all.slice(0, this.rows.boot.length)) {
      if (init !== null) lab.call(init, null, null, null, 2000000);
      const [rc] = lab.nk.svc('act_tsk', { d0: tid });
      if (rc !== K.E_OK) throw new UsbDevError(`H-USBSTART: act_tsk(${tid}), ${name}, = ${rc}`);
      session.settle(`H-USBSTART ${name}`);
    }
    const idle = all.filter(({ tid }) => lab.nk.state(tid) !== 4), errlog = lab.kernel.errors.slice(e0);
    if (idle.length || errlog.length) {
      throw new UsbDevError(`H-USBSTART: not waiting after the start: ${idle.map(({ name, tid }) => `${name} (${tid}) 0x${lab.nk.state(tid).toString(16)}`).join(', ') || 'none'}; errlog ${errlog.map(([c]) => h8(c)).join(', ') || 'none'}`);
    }
    this.tasks = Object.fromEntries(all.map(({ name, tid }) => [name, tid]));
  }
  sync_install() {
    const lab = this.lab, sim = lab.sim, prev = lab._sync_send.bind(lab), own = new Set(Object.values(this.queues));
    lab._sync_send = (h, r) => {
      const q = r.d0 & 0xFFFF, cmd = r.d1 >>> 0;
      if (own.has(q)) { this.sent.push({ queue: q, command: cmd }); return lab.passthrough(r); }
      if (q === this.pd && (cmd === 4 || cmd === 6 || cmd === 9)) {   // S-USBPD
        const body = (r.a0 >>> 0) + (cmd === 4 ? 8 : 0), b = sim.read(body, 1)[0];   // 4's request has a reply pair first
        if (b !== cmd) throw new UsbDevError(`S-USBPD: command ${cmd} from ${where(r.mdr)} has the request byte ${b}`);
        if (cmd !== 9) sim.write(body + 2, pack('<H', cmd === 4 ? PD_NONE : 0));
        this.asked.push(cmd);
        h.finish(r, { d0: 0 });
        return;
      }
      return prev(h, r);
    };
  }
  // the two lines the unplug's normal path writes to the firmware's error log, both at level 3: 0x18010062 where the
  // cable's release is told to PC_USB (0x5102667c), 0x18010056 before and after the stop's wait for the halted bit
  // (0x5102acfa, 0x5102ad5b). Every other code of the module stays an error
  trace_line(code, level) { return TRACE_LINES.includes(code >>> 0) && level === 3; }
  status() { return { tasks: this.tasks, queues: this.queues, sent: this.sent.length, pd: this.asked.length, i2c: this.part.status(), core: this.dev.info() }; }
}
