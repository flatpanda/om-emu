// S-PTPHOST: a computer that speaks PTP, at the transport of the camera's PTP task (docs/hle-gaps/4.10.md 4.10.11). It
// stands above the USB device side (src/lab/usbdev.mjs, whose tasks run natively) and in place of the bus and of the
// USB class code (E143 0x5102bcc3): nothing is enumerated and no packet is made. E143's addresses, disassembly
// notation, D unless tagged. Set by tests (play.mjs ptp_host_install); no option of the players turns it on.
//
// The transport. PTPCOM (0x51898780) knows the host only as a queue id (word 0x62cdf974) that it sends synchronous
// messages to, with no time limit. With USB that is PC_USB's queue, whose class code answers from the bulk endpoints:
//   the start  a command container has arrived: PC_USB's queue id, one word, to TPC_REQUEST (0x5102c24a); TSK_TPC
//              stores it as the transport and wakes PTPCOM (0x518840b1..0x518840ba)
//   0x08000001 {u32 size, u8 *to, u32 *rest}    the command container, at most 64 bytes (0x5102c388)
//   0x08000002 {u32 size, u8 *to, u32 *rest}    data from the host: first its 12-byte header, then the pieces
//   0x08000004 {u32 size, u8 *from, u32 *rest}  data to the host: first the 12-byte header with the total, then pieces
//   0x08000010 {u32 n, {size, from, rest}[n]}   the same as a list, header and data at once (0x518991c1, 0x5102c677)
//   0x08000008 {u16 0, u32 rest, u32 size, u8 *from}  the response container (0x518990ba)
//   0x08000018 the operation's code as the parameter: no response, both bulk endpoints are stalled (0x5102c3c6)
// each answered 0 (0x510246b1), `rest` being what was not moved: 0 here. Every message is checked against the phase and
// the sizes PTPCOM announced; anything else stops the session. Events (0x08010001, a block of 24 bytes, 0x518992a0) go
// to PC_EVENT's queue and are kept in `events` instead of the interrupt endpoint.
//
// A-PTPLINK: PC_USB gives a host 5 s, three times, and only a connect done ends the wait (0x510245e3). connect() posts
// it the two messages its IRQ path makes of a bus reset and a connect done (0x03070011, 0x03070012), after which it is
// in state 3 with its own code; the speed it reads is the model's, high speed. The class state stays 0, not set.
// The camera ends the connection by stopping its controller (as the card is taken out: docs/hle-gaps/4.10.md 4.10.16):
// the host sees the device gone. An operation is then refused by name until a row is chosen again and connect() called.
// H-CAMCSTART: TPC_CAMC (task 4), the shooting control, which USTART5 starts (0x501ea0bd) and the lab did not: act_tsk
// natively; its own entry runs its init (0x518846d5). Its queue's synchronous sends go to it instead of S-MODACK.
// H-FADDSTART (docs/hle-gaps/4.10.md 4.10.13): TPC_CAMC_FADD, the next one, the same way: ObjectAdded for each file during
// the shooting control; without it they wait for the control's end.
import { FirmwareError, where } from './hle.mjs';
import { OLYQEWR } from './display.mjs';
import { queueIds } from '../fw/facts-play.mjs';
import { taskRow } from './usbdev.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import * as K from './kernel.mjs';

export class PtpHostError extends FirmwareError {}

export const COMMAND = 1, DATA = 2, RESPONSE = 3, HEADER = 12;
const M_COMMAND = 0x08000001, M_DATA_OUT = 0x08000002, M_DATA_IN = 0x08000004, M_RESPONSE = 0x08000008, M_DATA_LIST = 0x08000010,
  M_ABORT = 0x08000018, M_EVENT = 0x08010001;
const COMMAND_SIZE = 64, MAX_PARAMETERS = 5, LIST_MAX = 16, EVENT_SIZE = 24;
const BUS_RESET = 0x03070011, CONNECT_DONE = 0x03070012, CONNECTED = 3;
const SLICE_NS = 20e6, LIMIT_MS = 15000;
const LIVE_VIEW = 0x9484;                              // the operation that sends the newest live view picture
const h4 = (v) => '0x' + (v >>> 0).toString(16).padStart(4, '0');
const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);

// ---- PTP's containers (little-endian): {u32 length, u16 type, u16 code, u32 transaction} and the parameters or data
export function container(type, code, transaction, body = new Uint8Array(0)) {
  const out = new Uint8Array(HEADER + body.length);
  out.set(pack('<IHHI', out.length, type, code, transaction >>> 0));
  out.set(body, HEADER);
  return out;
}
export const parameters = (list) => pack(`<${list.length}I`, ...list.map((v) => v >>> 0));
export function header(b) {
  if (b.length < HEADER) throw new PtpHostError(`S-PTPHOST: a container of ${b.length} bytes, less than its header`);
  const v = view(b);
  return { length: v.getUint32(0, true), type: v.getUint16(4, true), code: v.getUint16(6, true), transaction: v.getUint32(8, true) };
}
// GetDeviceInfo's dataset: {version, vendor, vendor_version, extension, mode, operations, events, properties,
// capture_formats, image_formats, manufacturer, model, device_version, serial}; every byte must be used
export function deviceInfo(b) {
  const v = view(b);
  let o = 0;
  const take = (n) => { if (o + n > b.length) throw new PtpHostError(`S-PTPHOST: the DeviceInfo ends at ${b.length}, inside a field at ${o}`); o += n; return o - n; };
  const u16 = () => v.getUint16(take(2), true), u32 = () => v.getUint32(take(4), true);
  const list = () => { const n = u32(); take(2 * n); return Array.from({ length: n }, (_, k) => v.getUint16(o - 2 * n + 2 * k, true)); };
  const text = () => { let s = ''; for (let n = b[take(1)]; n > 0; n--) { const c = u16(); if (c) s += String.fromCharCode(c); } return s; };
  const out = { version: u16(), vendor: u32(), vendor_version: u16(), extension: text(), mode: u16(), operations: list(), events: list(), properties: list(),
    capture_formats: list(), image_formats: list(), manufacturer: text(), model: text(), device_version: text(), serial: text() };
  if (o !== b.length) throw new PtpHostError(`S-PTPHOST: the DeviceInfo has ${b.length - o} bytes after its last field`);
  return out;
}

// One transaction at a time against a memory {read(address, n), write(address, bytes)}: the host's side of the messages
export class PtpTransport {
  constructor(mem) { this.mem = mem; this.next = 0; this.now = null; }
  // a new link: no operation of the last one is under way, and its transactions count from 0
  reset() { this.next = 0; this.now = null; }
  // the command container is ready; data: what the host sends, or null where it sends none
  begin(code, params = [], data = null) {
    if (this.now && !this.now.done) throw new PtpHostError(`S-PTPHOST: operation ${h4(code)} while ${h4(this.now.code)} is under way (${this.now.phase})`);
    if (params.length > MAX_PARAMETERS) throw new PtpHostError(`S-PTPHOST: ${params.length} parameters, PTP has ${MAX_PARAMETERS}`);
    const transaction = this.next++;
    this.now = { code, transaction, phase: 'command', done: false, messages: [], out: data === null ? null : container(DATA, code, transaction, data), sent: 0,
      expected: null, chunks: [], received: 0, data: null, response: null, params: null, aborted: null,
      command: container(COMMAND, code, transaction, parameters(params)) };
    return this.now;
  }
  bad(what) { return new PtpHostError(`S-PTPHOST: ${what}${this.now ? ` (operation ${h4(this.now.code)}, ${this.now.phase})` : ''}`); }
  u32(a) { return view(this.mem.read(a, 4)).getUint32(0, true); }
  // a {size, buffer, rest} record: `rest` written 0
  record(a) {
    const [size, buffer, rest] = [this.u32(a), this.u32(a + 4), this.u32(a + 8)];
    return { size, buffer, end: () => this.mem.write(rest, pack('<I', 0)) };
  }
  received(size, buffer) {
    const t = this.now, b = this.mem.read(buffer, size);
    if (t.phase === 'command') throw this.bad('data before the command was read');
    if (t.expected === null) {
      const h = header(b);
      if (size !== HEADER || h.type !== DATA || h.code !== t.code || h.transaction !== t.transaction || h.length < HEADER) throw this.bad(`the data's header is ${size} bytes, ${JSON.stringify(h)}`);
      if (t.out !== null) throw this.bad('data to the host in an operation whose data the host sends');
      t.expected = h.length - HEADER;
      t.phase = 'data in';
      return;
    }
    if (t.received + size > t.expected) throw this.bad(`${t.received + size} bytes of data, ${t.expected} announced`);
    t.chunks.push(Uint8Array.from(b)); t.received += size;
  }
  // one message of PTPCOM's; a: its parameter
  message(code, a) {
    const t = this.now;
    if (!t || t.done) throw this.bad(`message ${h8(code)} with no operation under way`);
    if (code === M_COMMAND) {
      const r = this.record(a);
      if (t.phase !== 'command' || r.size !== COMMAND_SIZE) throw this.bad(`the command read again, or with a size of ${r.size}`);
      this.mem.write(r.buffer, t.command); r.end();
      t.phase = 'taken';
    } else if (code === M_DATA_OUT) {
      const r = this.record(a);
      if (t.phase === 'command' || t.out === null || t.sent + r.size > t.out.length) throw this.bad(`${r.size} bytes asked of the host, which has ${t.out === null ? 'no data' : t.out.length - t.sent}`);
      this.mem.write(r.buffer, t.out.subarray(t.sent, t.sent + r.size)); r.end();
      t.sent += r.size; t.phase = 'data out';
    } else if (code === M_DATA_IN) {
      const r = this.record(a);
      this.received(r.size, r.buffer); r.end();
    } else if (code === M_DATA_LIST) {
      const n = this.u32(a), list = this.u32(a + 4);
      if (!n || n > LIST_MAX) throw this.bad(`a list of ${n} buffers`);
      for (let k = 0; k < n; k++) { const r = this.record(list + 12 * k); this.received(r.size, r.buffer); r.end(); }
    } else if (code === M_RESPONSE) {
      const size = this.u32(a + 8), b = Uint8Array.from(this.mem.read(this.u32(a + 12), size)), h = header(b);
      if (t.phase === 'command' || h.type !== RESPONSE || h.transaction !== t.transaction || h.length !== size || (size - HEADER) % 4 || size > HEADER + 4 * MAX_PARAMETERS) throw this.bad(`a response of ${size} bytes, ${JSON.stringify(h)}`);
      if (t.expected !== null && t.received !== t.expected) throw this.bad(`a response after ${t.received} of ${t.expected} bytes of data`);
      const v = view(b);
      t.response = h.code;
      t.params = Array.from({ length: (size - HEADER) / 4 }, (_, k) => v.getUint32(HEADER + 4 * k, true));
      this.end();
    } else if (code === M_ABORT) {
      if (t.phase === 'command') throw this.bad('an abort before the command was read');
      t.aborted = a & 0xffff;
      this.end();
    } else throw this.bad(`message ${h8(code)}, which the class code does not take`);
    t.messages.push(code >>> 0);
  }
  end() {
    const t = this.now;
    if (t.expected !== null) {
      t.data = new Uint8Array(t.received);
      t.chunks.reduce((o, c) => { t.data.set(c, o); return o + c.length; }, 0);
    }
    t.done = true; t.phase = 'done';
  }
}

export class PtpHost {
  // session: the PlaySession with its usb_dev; names: the queue-name run's address (src/lab/take.mjs)
  constructor(session, { names }) {
    this.session = session; this.lab = session.lab; this.usb = session.usb_dev;
    if (!this.usb) throw new PtpHostError('S-PTPHOST: the session has no USB device side (--usb host)');
    this.queues = queueIds(this.lab.image, names, ['PC_USB', 'PC_EVENT_EXEC', 'TPC_REQUEST', 'TPC_CAMC_EXEC']);
    this.camc = taskRow(this.lab.image, 'TPC_CAMC_MAIN');
    this.fadd = taskRow(this.lab.image, 'TPC_CAMC_FADD');
    const sim = this.lab.sim;
    this.transport = new PtpTransport({ read: (a, n) => sim.read(a >>> 0, n), write: (a, b) => sim.write(a >>> 0, b) });
    this.view = null;              // S-HOSTVIEW (ptpview.mjs)
    this.events = []; this.linked = false; this.camc_tid = null; this.fadd_tid = null; this.camc_sends = [];
  }
  bring_up({ camc = true, fadd = camc } = {}) {
    const lab = this.lab, prev = lab._sync_send.bind(lab), q = this.queues;
    lab._sync_send = (h, r) => {
      const to = r.d0 & 0xFFFF, code = r.d1 >>> 0, a = r.a0 >>> 0;
      if (to === q.PC_USB && code >>> 16 === 0x0800) this.transport.message(code, a);
      else if (to === q.PC_EVENT_EXEC && code === M_EVENT) this.event(a);
      else if (to === q.TPC_CAMC_EXEC && this.camc_tid !== null) { this.camc_sends.push(code); return lab.passthrough(r); }
      else return prev(h, r);
      h.finish(r, { d0: 0 });
    };
    if (camc) this.camc_tid = this.task_start(this.camc, 'H-CAMCSTART');
    if (fadd) this.fadd_tid = this.task_start(this.fadd, 'H-FADDSTART');
  }
  // the start of the boot's task `row` (taskRow) as USTART5 makes it; its id, once it waits
  task_start(row, label) {
    const lab = this.lab, b = lab.sim.read(row.word, 2), tid = b[0] | b[1] << 8, task = new Map(lab.nk.tasks()).get(tid);
    if (!task || lab.nk.state(tid) !== 0x10) throw new PtpHostError(`${label}: ${row.name}'s task ${tid} is not a dormant static task`);
    lab.lt.allow.add(task[0]);
    const [rc] = lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new PtpHostError(`${label}: act_tsk(${tid}) = ${rc}`);
    this.session.settle(label);
    if (lab.nk.state(tid) !== 4) throw new PtpHostError(`${label}: task ${tid} is not waiting after its start: 0x${lab.nk.state(tid).toString(16)}`);
    return tid;
  }
  event(a) {
    const b = this.lab.sim.read(a, EVENT_SIZE), h = header(b), v = view(b);
    if (h.length !== EVENT_SIZE || h.type !== 4) throw new PtpHostError(`S-PTPHOST: an event block ${JSON.stringify(h)}`);
    this.events.push({ code: h.code, params: [12, 16, 20].map((o) => v.getUint32(o, true)), at: this.lab.lab_time() });
  }
  post(queue, bytes, what) {
    const lab = this.lab, desc = lab.alloc(pack('<II', lab.alloc(bytes, 4), bytes.length), 4);
    const rc = lab.call(OLYQEWR, { d0: queue, d1: 0xFFFFFFFF, a0: desc }, null, null, 2000000).d0 | 0;
    if (rc !== K.E_OK) throw new PtpHostError(`S-PTPHOST: the post of ${what} to queue ${queue} = ${rc}`);
    this.session.settle(`S-PTPHOST ${what}`);
  }
  // A-PTPLINK, once the camera has started its controller for the chosen row
  connect() {
    if (!this.usb.dev.running) throw new PtpHostError('A-PTPLINK: the USB controller does not run: no row of the select screen was chosen');
    for (const [code, what] of [[BUS_RESET, 'bus reset'], [CONNECT_DONE, 'connect done']]) this.post(this.queues.PC_USB, pack('<4I', 0, 0, code, 0), what);
    this.transport.reset();
    this.linked = true;
  }
  // whether the camera's controller still runs; a stopped one ends the link
  attached() { return (this.linked &&= this.usb.dev.running); }
  // one operation to its end; {response, params, data, aborted}: aborted the code of message 0x08000018 in place of a
  // response. The camera's application gets its deliveries between the slices of lab time
  transact(code, params = [], { data = null, limit_ms = LIMIT_MS } = {}) {
    const { lab, session } = this;
    if (this.linked && !this.attached()) throw new PtpHostError(`S-PTPHOST: operation ${h4(code)}: the camera has stopped its USB controller, the connection has ended`);
    if (!this.linked) throw new PtpHostError('S-PTPHOST: an operation before connect()');
    if (code === LIVE_VIEW) this.view?.frame();                                    // S-HOSTVIEW
    const t = this.transport.begin(code, params, data), to = lab.lab_time() + limit_ms * 1e6;
    this.post(this.queues.TPC_REQUEST, pack('<I', this.queues.PC_USB), `operation ${h4(code)}`);
    while (!t.done && lab.lab_time() < to && this.attached()) session.idle_slice(Math.min(to, lab.lab_time() + SLICE_NS));
    if (!t.done && !this.linked) throw new PtpHostError(`S-PTPHOST: operation ${h4(code)}: the camera has stopped its USB controller before the answer (${t.phase})`);
    if (!t.done) throw new PtpHostError(`S-PTPHOST: operation ${h4(code)} had no answer in ${limit_ms} ms of lab time (${t.phase})`);
    return { response: t.response, params: t.params, data: t.data, aborted: t.aborted, messages: t.messages };
  }
  status() { return { linked: this.linked, operations: this.transport.next, events: this.events.length, camc: this.camc_tid, fadd: this.fadd_tid }; }
}
