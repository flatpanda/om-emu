// The USB device side behind --usb host (docs/hle-gaps/4.10.md 4.10.8): the controller's model (src/dev/dwc3.mjs S-DWC3),
// the USB tasks' start (src/lab/usbdev.mjs H-USBSTART), the connection up to the wait for a host and its end:
//   usbDevUnits()   (no firmware) the model with a recording interrupt controller and a memory of its own, driven in
//               the order of E143's start 0x510242ac (the glue's reset and ready poll, the soft reset, the GUID walk, the
//               event ring, the five endpoint commands, EP0's SETUP transfer, DALEPENA, run) and of its off path
//               0x5102448d: every poll's bit reads as the driver waits for it; the link state is never 0; the end of
//               the transfer raises the command-complete word into the ring, IRQ 223 high until its 4 bytes are taken.
//               Refused, a bus error counted: a transfer whose TRB the core does not own, one on an endpoint without a
//               resource, another transfer's index, the stall, update and device commands, a FIFO size, a test mode,
//               more bytes taken than pending, an unknown reset word or word at +0x30, a halfword, a debugger access. The start-row rule
//               on a composed image: ids, inits and children; a name twice, a second row or another call are refused
//   usbStartSession()  (the body of OM_EMU_MODEL: E143, E146 or E147) --usb host: after the start the USB tasks wait, the
//               two I2C writes made and the controller stopped; OK on Storage: command 1 goes to TPC_CONTROL, whose
//               task passes the connect mode to PTPCOM_EXEC, and UAM_ON to PC_UAM, the controller runs with EP0's SETUP transfer armed and the GUI stays at "One Moment"; on
//               E143 also the VID 0x33a2 and PID 314 at the start 0x510242ac, PC_USB's reply 0 and state 1, and the start's
//               commands in the firmware's own trace ring. Then the lever's off and the unplug: StopComm and UAM_OFF,
//               the controller stopped, the power-off to its last write
//   usbNoHostSession() (as above) left alone, the firmware restarts the controller twice, 5 s apart, and the third
//               expiry's reboot request is refused by name
//   usbCableSession()  (control) --usb cable: no USB task started, no controller on the machine, none of the labels
//   node emu/test/test_usbdev.mjs [units|start|nohost|cable]     (OM_EMU_MODEL=E146, E147 for the others)
const h8 = (v) => '0x' + (v >>> 0).toString(16);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
// E143's words and functions (disassembly notation, D; docs/hle-gaps/4.10.md 4.10.8): PC_USB's state, the trace ring and
// its index, the start, the reply's writer
const STATE = 0x62B2D1B8, TRACE = 0xB6D5CF00, TRACE_N = 0x62B2D2D8, USB_START = 0x510242AC, REPLY = 0x510246B1;
const GUI_WARNING = 0x0105, GUI_USB_MENU = 0x0A01, LABELS = ['H-USBSTART', 'S-DWC3', 'A-USBLINK', 'S-USBPD', 'S-USBI2C'];
const RING = 0xB6D2E000, SETUP_TRB = 0xB6D2F000, SETUP_BUF = 0xB6D2D000;

export async function usbDevUnits() {
  const t = tester(), { ok } = t;
  const { Dwc3 } = await import('../src/dev/dwc3.mjs');
  const { BUS } = await import('../src/core/mem.mjs');
  const { usbTaskRows, rebootRequest } = await import('../src/lab/usbdev.mjs');
  const mem = new Map(), lines = new Map(), errs = [];
  const bus = { span: (a, n) => (a >>> 0) >= 0xA0000000 && (a >>> 0) + n <= 0xC0000000,
    read: (a, out) => { for (let k = 0; k < out.length; k++) out[k] = mem.get(a + k) ?? 0; }, write: (a, b) => { b.forEach((x, k) => mem.set(a + k, x)); } };
  const word = (a) => [0, 1, 2, 3].reduce((v, k) => (v | (mem.get(a + k) ?? 0) << 8 * k) >>> 0, 0);
  const poke = (a, v) => bus.write(a, Uint8Array.of(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24));
  const driven = new Set();
  const dev = new Dwc3({ stderr: (x) => errs.push(x) }, { drive: (n) => driven.add(n), setLine: (n, v) => lines.set(n, v) }, bus,
    { core: 0x8F200000, glue: 0x8F220000, phy: 0x8F218000, irq: 223 });
  const { findRegion } = await import('../src/core/mem.mjs');
  const io = (a, v, size = 4, dbg = false) => {
    const d = findRegion(a).dev;
    try { return v === undefined ? d.read(a, size, dbg) : (d.write(a, v, size, dbg), 'ok'); } catch (e) { if (e === BUS) return 'BUS'; throw e; }
  };
  const c = (o, v, ...x) => io(0x8F200000 + o, v, ...x), g = (o, v) => io(0x8F220000 + o, v), p = (o, v) => io(0x8F218000 + o, v);
  // 0x5102aea3: the link read, PAR2, PAR1, PAR0, DEPCMD, then DEPCMD until bit 10 reads 0
  const cmd = (n, par2, par1, par0, w) => [c(0xc800 + 16 * n, par2), c(0xc804 + 16 * n, par1), c(0xc808 + 16 * n, par0), c(0xc80c + 16 * n, w), c(0xc80c + 16 * n)];
  const link = () => c(0xc70c) >>> 18 & 15;
  ok(driven.has(223), 'the device drives IRQ 223');
  ok(c(0xc70c) === (0x400000 | 4 << 18), `stopped: DSTS halted, the link disabled: ${h8(c(0xc70c))}`);
  // 0x50004324, 0x50004400, 0x5102ad65, 0x5102ad6f: the glue
  const before = g(0x74), top = [g(0x30, 0xcd033333), g(0, 0x70000), g(0, 0x30000), g(0, 0x10000), g(0, 49)];
  ok(before === 0 && top.every((x) => x === 'ok') && g(0x74) === 1 && [g(0x74, 2), g(4, 0x3333), p(0x10, 0), p(0x18, 3)].every((x) => x === 'ok'), `the glue: ready 0 in reset, 1 once released: ${before}, ${top.join()}, ${g(0x74)}`);
  // 0x5102ad80, 0x5102ada6, 0x5102adf9
  c(0xc110, 0x800); c(0xc110, 0x2000); c(0xc704, 0x40000000);
  ok(!(c(0xc704) & 0x40000000) && dev.info().resets === 1, `the soft reset's bit reads 0: ${h8(c(0xc704))}`);
  let walk = 0;
  for (let n = 0; n < 32; n++) { const v = 2 ** n; c(0xc128, v); if (c(0xc128) === v) walk++; }
  ok(walk === 32, `the GUID holds each of the 32 bits: ${walk}`);
  // 0x5102ae4f, 0x5102ae40, 0x5102ae75, 0x5102ae8e
  const ring = [c(0xc404, 0), c(0xc400, RING), c(0xc408, 2048), c(0xc40c, 0), c(0xc110, 0x182004), c(0xc700, 0x480004), c(0xc708, 0x20e)];
  ok(ring.every((x) => x === 'ok') && c(0xc40c) === 0 && lines.get(223) === false, `the event ring empty, IRQ 223 low: ${ring.join()}`);
  const cmds = [cmd(0, 0, 0, 0, 0x409), cmd(0, 0, 0x500, 0x1000, 0x401), cmd(1, 0, 0x2000500, 0x1000, 0x401), cmd(0, 0, 0, 1, 0x402), cmd(1, 0, 0, 1, 0x402)];
  ok(cmds.every((x) => x.slice(0, 4).every((y) => y === 'ok') && !(x[4] & 0x400)) && dev.info().commands === 5, `the five commands of the start, each done: ${cmds.map((x) => x.join('/')).join(' ')}`);
  // 0x51028b80: the SETUP TRB; without its owner bit the start is refused (control)
  poke(SETUP_TRB, SETUP_BUF); poke(SETUP_TRB + 4, 0); poke(SETUP_TRB + 8, 8); poke(SETUP_TRB + 12, 0x822);
  ok(cmd(0, 0, SETUP_TRB, 0, 0x406)[3] === 'BUS', 'control: a TRB the core does not own is refused');
  poke(SETUP_TRB + 12, 0x823);
  const start = cmd(0, 0, SETUP_TRB, 0, 0x406), index = start[4] >>> 16 & 127;
  ok(start[3] === 'ok' && !(start[4] & 0x400) && index !== 0 && dev.info().setup?.buffer === SETUP_BUF && dev.info().setup.size === 8, `EP0's SETUP transfer: index ${index}, ${JSON.stringify(dev.info().setup)}`);
  // 0x5102ae9a, 0x5102b18b, 0x5102acba
  c(0xc720, 3); c(0xc704, ((c(0xc704) & 0x9ff01e00) | 0xf00000) >>> 0); c(0xc12c, (c(0xc12c) & ~8192) >>> 0);
  c(0xc704, ((c(0xc704) & 0x9ff01e00) | 0x80000000) >>> 0);
  ok(dev.info().running && !(c(0xc70c) & 0x400000) && link() !== 0 && lines.get(223) === false && dev.info().events === 0, `running: DSTS ${h8(c(0xc70c))}, no event without a host`);
  // refused with the core running (each with no effect on the transfer), then the transfer's end and its event
  const n0 = dev.errors.length;
  const refused = { 'another index': c(0xc80c, 0xd08 | (index + 1) << 16), stall: c(0xc80c, 0x404), update: c(0xc80c, 0x407 | index << 16),
    'a second transfer': c(0xc80c, 0x406), 'no resource': c(0xc80c + 32, 0x406), 'device command': c(0xc714, 0x402), 'FIFO size': c(0xc37c, 1), 'test mode': c(0xc704, 0x80000002),
    'too many bytes': c(0xc40c, 4), 'reset word': g(0, 0x50000), 'another +0x30': g(0x30, 0xcd033332), 'a zero +0x30': g(0x30, 0), halfword: c(0xc704, 0, 2), debugger: c(0xc704, undefined, 4, true) };
  ok(Object.values(refused).every((x) => x === 'BUS') && dev.errors.length === n0 + Object.keys(refused).length - 1 && dev.info().setup !== null && dev.running, `refused: ${JSON.stringify(refused)}, ${dev.errors.length - n0} counted`);
  ok(cmd(3, 0, 0, 0, 0x405)[3] === 'ok' && cmd(2, 0, 0, 0, 0xc05)[3] === 'ok' && dev.info().events === 0, 'the end of a stall that is not set (the unplug\'s UAM_OFF): taken, no event');
  const end = cmd(0, 0, 0, 0, 0xd08 | index << 16), event = word(RING);
  ok(end[3] === 'ok' && lines.get(223) === true && c(0xc40c) === 4 && (event & 1) === 0 && (event >>> 6 & 15) === 7 && (event >>> 1 & 31) === 0 && (event >>> 12 & 15) === 0, `the transfer's end: the command-complete word ${h8(event)}, ${c(0xc40c)} bytes pending`);
  c(0xc40c, 4);
  ok(lines.get(223) === false && c(0xc40c) === 0, 'IRQ 223 low once the 4 bytes are taken');
  c(0xc704, 0x40000000);                          // 0x5102acd1: stop, then DSTS bit 22
  ok((c(0xc70c) & 0x400000) !== 0 && !dev.running, `the off path: halted: ${h8(c(0xc70c))}`);
  ok([g(0, 0x10000), g(0, 0x30000), g(0, 0x70000), g(0, 0xf0000), g(4, 0x2022)].every((x) => x === 'ok') && g(0x74) === 0, 'the glue back in reset');

  // the start rows' rule on a composed image
  const BASE = 0x60000000, ACT = 0x40, REPORT = 0x50, le = (v) => [0, 8, 16, 24].map((s) => v >>> s & 255);
  const NAMES = ['TSK_PTPCOM', 'TSK_PTPACY', 'TSK_LANG', 'TSK_TPC', 'OBJ_NAME_P_PC_UAM', 'OBJ_NAME_P_PC_PD_COM', 'OBJ_NAME_P_PC_USB', 'OBJ_NAME_P_PC_EVENT'];
  const build = (o = {}) => {
    const img = new Uint8Array(0x1000), at = {};
    let s = 0x800;
    for (const n of [...NAMES, ...(o.twice ? ['TSK_TPC'] : [])]) { s++; at[n] ??= s; for (const ch of n) img[s++] = ch.charCodeAt(0); }
    let q = 0x100;
    const call = (to) => { img.set([0xDD, ...le(to - q), 0, 4], q); q += 7; };
    const rowOf = (n, k, init) => {
      if (init) call(init);
      img.set([0xFC, 0xAC, ...le(BASE + 0x2000 + 2 * k), 0x18], q); q += 7;
      call(o.act === n ? 0x60 : ACT);
      img.set([0xFC, 0xDC, ...le(BASE + at[n])], q); q += 6;
      call(REPORT);
    };
    NAMES.slice(0, 4).forEach((n, k) => rowOf(n, k, 0x10 + k));
    img.set([0xFC, 0xDC, ...le(BASE)], q); q += 6; call(0x70);      // the mark before PC_UAM's row, no init
    NAMES.slice(4).forEach((n, k) => rowOf(n, 4 + k, null));
    if (o.second) rowOf('TSK_TPC', 3, null);
    return img;
  };
  const why = (o) => { try { usbTaskRows(build(o), BASE); return null; } catch (e) { return e.message; } };
  const rows = usbTaskRows(build(), BASE);
  ok(JSON.stringify(rows.boot.map((r) => [r.word - BASE - 0x2000, r.init === null ? null : r.init - 0x50000000])) === '[[0,16],[2,17],[4,18],[6,19],[8,null]]'
    && rows.children.map((r) => r.name).join() === 'OBJ_NAME_P_PC_USB,OBJ_NAME_P_PC_EVENT', `the rows: ${JSON.stringify(rows)}`);
  ok(/TSK_TPC is in the image 2 times/.test(why({ twice: true })) && /2 places start the task TSK_TPC/.test(why({ second: true })) && /OBJ_NAME_P_PC_EVENT calls other functions/.test(why({ act: 'OBJ_NAME_P_PC_EVENT' })),
    `refused: ${[why({ twice: true }), why({ second: true }), why({ act: 'OBJ_NAME_P_PC_EVENT' })].join(' | ')}`);
  let none = null;
  try { rebootRequest(build()); } catch (e) { none = e.message; }
  ok(/0 places/.test(none ?? ''), `no reboot request in the composed image: ${none}`);
  return t;
}

async function open(usb) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off', usb }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (id) => { for (const action of ['down', 'up']) { const r = pl.run_input({ type: 'key', id, action }); if (r.error) throw new Error(`${id}: ${r.error}`); } };
  return { pl, s, lab, idle, press, MODEL };
}
// OK on the select screen's first row, Storage
function connect({ pl, lab, idle, press }) {
  const plug = pl.run_input({ type: 'usb', action: 'plug' });
  idle(300);
  const gui = lab.state();
  press('ok');
  return { error: plug.error ?? null, gui };
}

export async function usbStartSession() {
  const t = tester(), { ok } = t, x = await open('host'), { pl, s, lab, idle, MODEL } = x, u = s.usb_dev, sim = lab.sim, tag = `USB start (${MODEL})`;
  const waiting = () => Object.values(u.tasks).every((tid) => lab.nk.state(tid) === 4);
  const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
  ok(waiting() && Object.keys(u.tasks).length >= 13 && u.part.writes.length === 2 && !u.dev.running && u.dev.info().commands === 0 && !u.sent.length,
    `${tag}: the tasks wait, two I2C writes, the controller stopped: ${JSON.stringify(u.status())}`);
  const e0 = lab.kernel.errors.length, seen = [], replies = [];
  if (MODEL === 'E143') {
    ok(u.rows.boot.map((r) => r.init && h8(r.init)).join() === '0x518986b3,0x518985d7,0x51894896,0x51883e5b,', `${tag}: the inits the boot calls: ${u.rows.boot.map((r) => r.init && h8(r.init))}`);
    lab.observe(USB_START, (l, r) => { const q = sim.u32((r.a0 >>> 0) + 12); seen.push([u16(q), u16(q + 2)]); }, 'test: the USB start');
    lab.observe(REPLY, (l, r) => replies.push(r.d0 & 0xFFFF), 'test: the reply');
  }
  const c = connect(x);
  idle(1000);
  const info = u.dev.info(), used = pl.stand_ins_in_use(), doc = s.usb_host_doc();
  ok(!c.error && c.gui === GUI_USB_MENU && lab.state() === GUI_WARNING, `${tag}: the select screen, then "One Moment": ${h8(c.gui)}, ${h8(lab.state())} ${c.error ?? ''}`);
  ok(u.sent[0]?.queue === u.queues.TPC_CONTROL && u.sent[0].command === 1 && u.sent[1]?.queue === u.queues.PTPCOM_EXEC && u.sent[1].command === 1
    && u.sent[2]?.queue === u.queues.PC_UAM && u.sent[2].command === 0x09000001,
    `${tag}: command 1 to TPC_CONTROL and from there to PTPCOM_EXEC, UAM_ON to PC_UAM: ${JSON.stringify(u.sent)}`);
  ok(info.running && info.endpoints === 3 && info.setup?.size === 8 && info.released && info.errors === 0 && u.asked.slice(0, 2).join() === '4,9',
    `${tag}: the controller runs, EP0's SETUP armed: ${JSON.stringify(info)}, S-USBPD's answers ${u.asked}`);
  // (0x39000903, a movie frame rate's lookup given another value, 0x504494ed: the plug logs it without the USB tasks too, X)
  const logged = lab.kernel.errors.slice(e0).filter(([e]) => (e >>> 0) !== 0x39000903);
  ok(waiting() && !logged.length, `${tag}: the tasks wait again, no errlog: ${logged.map(([e]) => h8(e))}`);
  ok(LABELS.every((l) => used.includes(l)), `${tag}: the labels: ${LABELS.filter((l) => !used.includes(l))} missing`);
  ok(doc.choice === 'Storage' && /controller runs \(S-DWC3\)/.test(doc.end), `${tag}: the status: ${JSON.stringify(doc)}`);
  if (MODEL === 'E143') {
    ok(seen.length === 1 && seen[0][0] === 0x33A2 && seen[0][1] === 314, `${tag}: VID 0x33a2, PID 314 at the start: ${JSON.stringify(seen)}`);
    ok(replies[0] === 0 && u16(STATE) === 1, `${tag}: UAM_ON answered 0, state 1: ${replies}, ${u16(STATE)}`);
    const n = sim.u32(TRACE_N), rec = [...Array(Math.min(n, 64)).keys()].map((k) => sim.u32(TRACE + 16 * k + 4) >>> 0);
    const eps = rec.filter((w) => w >>> 24 === 4).map((w) => w & 0xFFFFFF);
    ok(rec[0] >>> 24 === 2 && eps.join() === '0,0,65536,0,65536,0' && rec.some((w) => w === 0x03000000), `${tag}: the firmware's trace: the message, six endpoint commands (EP 0, 0, 1, 0, 1, 0), the reply: ${rec.map(h8)}`);
  }
  const lever = pl.power('off'), rec = pl.run_input({ type: 'usb', action: 'unplug' });
  ok(lever?.kept_on && !rec.error && rec.power_off?.frames?.some((f) => f.cmd === '0x85') && pl.session === null, `${tag}: the lever's off and the unplug power the camera off: ${JSON.stringify(rec.power_off?.frames)} ${rec.error ?? ''}`);
  ok(u.sent.some((m) => m.queue === u.queues.TPC_CONTROL && m.command === 2) && !u.dev.running && !u.dev.info().released && u.dev.errors.length === 0,
    `${tag}: StopComm, the controller stopped and its glue in reset: ${JSON.stringify(u.sent)}, ${JSON.stringify(u.dev.info())}`);
  return t;
}

export async function usbNoHostSession() {
  const t = tester(), { ok } = t, x = await open('host'), { s, lab, idle, MODEL } = x, u = s.usb_dev, tag = `USB, no host (${MODEL})`;
  connect(x);
  const t0 = lab.lab_time(), starts = [];
  let err = null, last = 0;
  for (let k = 0; k < 200 && err === null; k++) {
    try { idle(100); } catch (e) { err = e; }
    const n = u.dev.info().starts;
    if (n !== last) { starts.push(Math.round((lab.lab_time() - t0) / 1e8) / 10); last = n; }
  }
  const at = (lab.lab_time() - t0) / 1e9;
  ok(/S-DWC3: no USB host enumerates the camera: .*reboot.*code 0x00800000/i.test(err?.message ?? '') && at > 14 && at < 17, `${tag}: the third expiry's reboot request refused by name at ${at.toFixed(1)} s: ${err?.message?.split('\n')[0] ?? 'no error'}`);
  ok(starts.length === 3 && u.dev.info().starts === 3, `${tag}: the controller started three times, at ${starts.join(', ')} s`);
  ok((u.dev.regs.get(0xc700) & 7) === 0 && u.dev.errors.length === 0, `${tag}: the restarts ask for high speed: DCFG ${h8(u.dev.regs.get(0xc700) ?? 0)}, ${u.dev.errors.length} UNKNOWN`);
  return t;
}

export async function usbCableSession() {
  const t = tester(), { ok } = t, { pl, s, lab, MODEL } = await open('cable'), { usbTaskRows } = await import('../src/lab/usbdev.mjs');
  const rows = usbTaskRows(lab.image), tid = ({ word }) => { const b = lab.sim.read(word, 2); return b[0] | b[1] << 8; };
  const plug = pl.run_input({ type: 'usb', action: 'plug' }), states = [...rows.boot, ...rows.children].map((r) => lab.nk.state(tid(r)));
  const used = pl.stand_ins_in_use().filter((l) => LABELS.includes(l));
  ok(!plug.error && !s.usb_dev && !lab.sim.m.devices.usb && states.every((v) => v === 0x10) && !used.length,
    `--usb cable (${MODEL}): no USB task started, no controller, no label: ${states.map(h8)}, ${used} ${plug.error ?? ''}`);
  pl.close_session();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2);
  const parts = [['units', usbDevUnits], ['start', usbStartSession], ['nohost', usbNoHostSession], ['cable', usbCableSession]];
  const { partNamed } = await import('./testrun.mjs');
  partNamed(which, parts.map(([name]) => name));
  let checks = 0, bad = [];
  for (const [name, fn] of parts) {
    if (which.length && !which.includes(name)) continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    checks += r.checks; bad = bad.concat(r.bad);
  }
  for (const b of bad) console.log('FAIL', b);
  console.log(`${checks - bad.length}/${checks} ok`);
  process.exit(bad.length ? 1 : 0);
}
