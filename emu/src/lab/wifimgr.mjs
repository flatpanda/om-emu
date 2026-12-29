// The wireless manager natively (--wifi native; docs/hle-gaps/4.10.md 4.10.15; E143, E146 and E147, where CPUs 1, 2 and
// 3 are native). WIFI_MNGR, BLE_MAIN_HDLR and SYS_CA53_PWR_MNG run on CPU 1; the A53 they start is the lab's node 4
// (src/lab/a53node.mjs), which has no Bluetooth controller, or a peer of the lab's in its place (--ble,
// src/lab/blepeer.mjs).
//   H-WIFISTART  USTART5's start of the wireless side, made when the application first waits for the manager's ready
//                byte (S-WIFIMNGR's wait, wifi_mngr_start 0x50a6bf22) instead of at the boot, from the lab task: the
//                doorbells' handlers (IRQ 323, the boot's call 0x5002cd53 of 0x50039e4b), then the stretch
//                0x501ea63c..0x501ea70e in the boot's order, its log marks left out: BLE_HDLR's init 0x518f353e, which
//                starts BLE_MAIN_HDLR; WIFI_REMP; 0x517fd4ec and WIFI_REMO (CPU 0's); 0x517f5da1 and WIFI_PUSH;
//                0x51802a1d, which starts WIFI_S_M, WIFI_S_P and WIFI_S_S; 0x50a6be6f; 0x517e8142 (the module's supply
//                and clocks on and off again, PTPIP's three tasks and TSK_WIFI_MNGR started, the manager's queue made);
//                WIFI_CGI, WIFI_CGI_MAIN and WIFI_CGI_TX. WIFI_MNGR then sets the ready byte itself (0x517eb20d). The
//                manager posts to WIFI_S_M, WIFI_PUSH and WIFI_REMO and waits for each one's answer once an access
//                point is up (0x517ecc0a..0x517ecc22, D; without them it never came back, X; docs/hle-gaps/4.10.md
//                4.10.18). The init's pin writes and waits run while lab time does
//   A-WIFIPERMIT setting 449 reads 1 where the wireless side asks for its permit (after 0x518f394d for the Bluetooth,
//                after 0x517eb3e1 and 0x517eb4de for the access point). The code also permits a camera whose setting
//                3505 is 1 and whose destination area, property 4508, is not 0 (0x518f3922..0x518f3941, D): factory
//                data the lab's settings do not have, and a sold camera does (I). The switch of the Bluetooth's mode
//                0x518f3bee asks on CPU 0 (its call 0x518f3c2e), the others on CPU 1. On CPU 0 the permit is given only
//                with a peer (--ble): without one the switch is refused, since its start (command 12) could only fail,
//                and E147's manager repeats a failed 12 with no limit in that path (0x51910809 -> 0x519103b6, D), in
//                which the application never comes to its shutDown (X, the mutant switch-permit)
//   S-WIFISIO    the registers of PER_SIO's channel 1 (controller index 1, 0x98300000), which the end of the Bluetooth
//                supply stops and closes on CPU 0 (0x517eed04..0x517eed0f), keep what is written: nothing is sent on it
//   S-CA53LOAD   the load of the A53's images 0x5003b819 returns at once: no A53 runs them here
//   The tasks' own synchronous sends (0x5002e39d) run: WIFI_REMO's to WIFI_REMP, which connects, opens and closes the
//   live view for a station (0x517fce4b), and the application's to WIFI_PUSH, WIFI_S_M and PTPIP. S-MODACK answered
//   those with 0 without sending them (owns; docs/hle-gaps/4.10.md 4.10.20)
//   K-CFLUSH1..3 the ISC library's four data-cache operations (all of it 0x50aa495f, a range 0x50aa497f, 0x50aa49de and
//                0x50aa4a33: the tag windows 0x28900000..0x28bfffff and the second level's 0x98100000) return 0 at
//                once: the lab has no caches
import { A, fact } from '../fw/model.mjs';
import { SIO_E143 } from '../fw/facts-const.mjs';
import { windowFlushReturns, wirelessQueues } from '../fw/facts-wireless.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FirmwareError } from './errors.mjs';
import { runtime, disasm } from './hle.mjs';
import { NativeKernel } from './kernel.mjs';
import { startsFor, OLY_TA_ST } from './cpu1.mjs';
import { A53Node } from './a53node.mjs';
import { allowIndexPage } from './shoe.mjs';
import { RemoteView } from './ptpview.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const CALL_D32 = 0xDD, CALL_LEN = 7, WAIT_MS = 5000, WAI = 4, DORMANT = 0x10;
const PERMIT_SETTING = 449, WIFI_CHANNEL = 1;
// E146's and E147's WIFI_MNGR fills 1024 random bytes at its start, whose four seeds take 128 readings of the free
// timer with a sine and a print each (E146 0x517e01dd, 0x517e0281, 0x517e040b, D): more than the four million instructions
// core 1's own bound allows at one idle point (X)
const WIFI_IDLE_TURNS = 20000;
// the firmware's places, read when a session takes the native manager (a body without it has none to read)
const places = () => ({
  proxy1: A(0x5002CF4D),           // CPUCONN's proxy for a call from CPU 1 (cores spec 5.1), on cores 2 and 3
  bell_init: A(0x50039E4B),
  kernel_cflush: A(0x5004E68A),    // K-CFLUSH's function (menu.mjs)
  // CPU 0's doorbell handler's cache flush (bit 0x100): the power-off rings it on every CPU (0x50039def)
  bell_flush_return: A(0x50039CF2),
  cflush: [A(0x50AA495F), A(0x50AA497F), A(0x50AA49DE), A(0x50AA4A33)],
  ca53: [A(0xA32A8748), A(0xA32A8749)],   // the A53's running byte, SYS_CA53_start's end
  ca53_load: A(0x5003B819),
  setting_get: A(0x500417DA), permit_from: [A(0x518F3954), A(0x517EB3E8), A(0x517EB4E5)],
});
// USTART5's stretch: a start by its log name, or a call by its place beside a start's id load: BLE_HDLR's init 0x14
// bytes before WIFI_REMP's (0x501ea63c), 0x501ea66b, 0x501ea68d and 0x501ea6af right after a start's log mark, the other
// two right before WIFI_CGI's (0x501ea6b6, 0x501ea6bd); the same on E146 and E147 (D)
const AFTER_MARK = 0x1b;
const USTART5 = [['WIFI_REMP', -0x14], 'WIFI_REMP', ['WIFI_REMP', AFTER_MARK], 'WIFI_REMO', ['WIFI_REMO', AFTER_MARK], 'WIFI_PUSH', ['WIFI_PUSH', AFTER_MARK],
  ['WIFI_CGI', -2 * CALL_LEN], ['WIFI_CGI', -CALL_LEN], 'WIFI_CGI', 'WIFI_CGI_MAIN', 'WIFI_CGI_TX'];
// the tasks the wireless side starts, WIFI_REMO on CPU 0 and the others on CPU 1, by the log names of their starts
// (cpu1.mjs startsFor)
export const WIFI_TASKS = ['TSK_BLE_MAIN_HDLR', 'BLE_HANDLER_MAIN', 'PTPIP', 'PTPIP_CDC', 'PTPIP_EVC', 'TSK_WIFI_MNGR',
  'WIFI_REMP', 'WIFI_REMO', 'WIFI_PUSH', 'WIFI_S_M', 'WIFI_S_P', 'WIFI_S_S', 'WIFI_CGI', 'WIFI_CGI_MAIN', 'WIFI_CGI_TX',
  'WIFI_MNGR_REC_MAIN', 'WIFI_REMO2', 'WIFI_BRX', 'WIFI_BTX', 'ISCCGI_RX', 'WIFI_MNGR_REBOOT', 'ASH_REC_SHELL', 'FILEISCAM'];
const FIRST_TASKS = ['TSK_BLE_MAIN_HDLR', 'PTPIP', 'PTPIP_CDC', 'PTPIP_EVC', 'TSK_WIFI_MNGR', 'WIFI_REMP', 'WIFI_REMO', 'WIFI_PUSH', 'WIFI_S_M', 'WIFI_S_P', 'WIFI_S_S',
  'WIFI_CGI', 'WIFI_CGI_MAIN', 'WIFI_CGI_TX'];
const CPU0_TASKS = ['WIFI_REMO'];
// the tasks that take a synchronous send on their queue
const SYNC_TASKS = ['WIFI_REMP', 'WIFI_PUSH', 'WIFI_CGI', 'WIFI_S_M', 'WIFI_S_S', 'WIFI_S_P', 'PTPIP', 'PTPIP_CDC', 'PTPIP_EVC'];
export const WIFI_NATIVE_STAND_INS = ['H-WIFISTART', 'A-WIFIPERMIT', 'S-WIFISIO', 'S-CA53LOAD', 'S-A53ISC', 'S-A53AP'];

export class WifiManager {
  // facts: S-WIFIMNGR's reads (camapp.mjs wifiManager)
  constructor(session, facts, note) {
    this.at = places();
    this.s = session; this.lab = session.lab; this.facts = facts; this.note = note;
    this.asked = false;            // the application waits for the ready byte
    this.started = false;
    this.tasks = [];               // [id, name] of WIFI_TASKS
    this.kernels = [0, 1].map((cpu) => new NativeKernel(session.lab, cpu));
    this.queues = new Map();       // SYNC_TASKS' queue ids and names, once started
    this.permits = 0; this.switch_permits = 0; this.loads = 0; this.flushes = 0;
    this.start_ns = 0;             // the lab time the start took
    this.node = new A53Node(session);
    this.view = new RemoteView(session);   // S-HOSTVIEW for the station (ptpview.mjs)
    // the window that the body's own wifi_remocon maps begins at the page of the first of the three buffers (the
    // daemons of E143, E146 and E147, D; src/lab/a53isc.mjs REMO_WIN)
    this.node.remo_window = (this.view.F.buffers[0] & ~0xFFF) >>> 0;
  }
  ready() { return this.lab.sim.read(this.facts.ready, 1)[0]; }
  // the A53 as the firmware holds it: [its receiver runs (set by the start-complete, cleared by the stop's doorbell),
  // SYS_CA53_start's end, cleared at SYS_CA53_stop's]
  a53() { return this.at.ca53.map((a) => this.lab.sim.read(a, 1)[0]); }
  // the call at a site of the boot's code: [the function, its CALL's frame]
  site(at) {
    const c = this.lab.sim.read(runtime(at), CALL_LEN);
    if (c[0] !== CALL_D32) throw new FirmwareError(`H-WIFISTART: ${h8(at)} is not a call d32`);
    return [disasm((runtime(at) + (c[1] | c[2] << 8 | c[3] << 16 | c[4] << 24)) >>> 0), [c[5], c[6]]];
  }
  install() {
    const { cpu1, cpu2, cpu3 } = this.s, lab = this.lab, starts = startsFor(lab.image);
    this.steps = USTART5.map((row) => {
      const [name, off] = typeof row === 'string' ? [row, null] : row, hits = starts.filter((x) => x.name === name);
      if (hits.length !== 1) throw new FirmwareError(`H-WIFISTART: ${hits.length} starts of ${name}`);
      return off === null ? { name } : { call: this.site(hits[0].site + off) };
    });
    const entries = {};
    for (const name of WIFI_TASKS) {
      const ids = new Set(starts.filter((x) => x.name === name).map((x) => { if (x.word === null) return x.id; const b = lab.sim.read(x.word, 2); return b[0] | b[1] << 8; }));
      const cpu = CPU0_TASKS.includes(name) ? 0 : 1, k = this.kernels[cpu];
      const [id] = ids, entry = ids.size === 1 && ((id >> 12) & 3) === cpu ? k.entry(id) : null;
      if (entry === null || k.state(id) !== DORMANT) throw new FirmwareError(`H-WIFISTART: ${name}: ${ids.size} ids (${[...ids].map((x) => '0x' + x.toString(16)).join(', ')}), not one dormant task of CPU ${cpu}`);
      if (cpu === 0) lab.lt.allow.add(entry); else cpu1.on_demand.set(entry, name);
      this.tasks.push([id, name]);
      if (SYNC_TASKS.includes(name)) entries[name] = entry;
    }
    this.queue_words = ruleOf(lab.image, `wirelessQueues:${JSON.stringify(entries)}`, () => wirelessQueues(lab.image, entries));
    const map = lab.sim.u32(fact('sio', SIO_E143).channels) >>> 0;
    if (!map) throw new FirmwareError('S-WIFISIO: PER_SIO\'s channel map is not made');
    this.sio_page = allowIndexPage(lab.sim, lab.sim.read(map + 2 * WIFI_CHANNEL, 1)[0], (what) => new FirmwareError(`S-WIFISIO: ${what}`));
    for (const c of [cpu2, cpu3]) c.on_demand.set(this.at.proxy1, 'CPUCONN proxy (CPU 1)');
    const flush = (core) => this.at.cflush.map((fn) => [runtime(fn), `K-CFLUSH${core}`, (api) => { this.flushes += 1; return [cpu1, cpu2, cpu3][core - 1].finish(api, 0); }]);
    cpu1.add_stops([...flush(1),
      [runtime(this.at.ca53_load), 'S-CA53LOAD', (api) => { this.loads += 1; return cpu1.finish(api); }],
      [runtime(this.at.setting_get), 'A-WIFIPERMIT', (api) => {
        if ((api.R[0] & 0xFFFF) !== PERMIT_SETTING || !this.at.permit_from.includes(disasm(api.R[11] >>> 0)) || this.lab.mutant === 'no-wifipermit') return 'step';
        this.permits += 1;
        return cpu1.finish(api, 1);
      }]]);
    // the same setting where CPU 0 asks: at the getter's return in the permit's code, which runs there for the mode
    // switch alone; not without a peer (the header's A-WIFIPERMIT)
    lab.hook(this.at.permit_from[0], (h, r) => {
      if (this.node.ble_peer ? lab.mutant !== 'no-wifipermit' : lab.mutant === 'switch-permit') { this.switch_permits += 1; lab.sim.set_registers({ ...r, d0: 1, fault: 0 }); }
      lab.passthrough(r);
    }, 'A-WIFIPERMIT');
    cpu1.idle_turns = Math.max(cpu1.idle_turns, WIFI_IDLE_TURNS);
    // and the two of the memory window that get_resizeimg opens and ends (X); CPU 1's own window, which it needs next,
    // is not modelled (0x98100458, src/dev/bus.mjs): the request ends in that fault
    const { kernel_cflush } = this.at, windows = ruleOf(lab.image, `windowFlushReturns:${kernel_cflush}`, () => windowFlushReturns(lab.image, kernel_cflush));
    lab.cflush_listed ??= new Set();
    for (const at of [this.at.bell_flush_return, ...windows]) lab.cflush_listed.add(at);
    cpu2.add_stops(flush(2)); cpu3.add_stops(flush(3));
    lab.lt.idle_steps.push(() => (this.node.step() ? 'again' : false));
    return this;
  }
  // a call on the lab task whose code sleeps or waits for a task: at an idle point with a task in a timed wait, lab
  // time runs to the next event (as S-OUTDEV's)
  call(fn, frame, what) {
    const lab = this.lab, lt = lab.lt, prev = lt.on_idle, end = lab.lab_time() + WAIT_MS * 1e6;
    lt.on_idle = (x) => {
      const p = prev ? prev(x) : false;
      if (p !== false || !lab.nk.timed_waiters().length) return p;
      if (lab.lab_time() >= end) throw new FirmwareError(`H-WIFISTART: ${what} ${h8(fn)} had not returned after ${WAIT_MS} ms of lab time`);
      lab.run_to_event(end);
      return 'again';
    };
    try { return lab.call(fn, null, null, frame, 50000000); } finally { lt.on_idle = prev; }
  }
  state(id) { return this.kernels[(id >> 12) & 3].state(id); }
  start() {
    const lab = this.lab, t = lab.lab_time();
    this.started = true;
    if (this.ready()) throw new FirmwareError(`H-WIFISTART: the ready byte ${h8(this.facts.ready)} is set before the start`);
    for (const { call, name } of [{ call: [this.at.bell_init, null] }, ...this.steps]) {
      const what = name ?? `the init ${h8(call[0])}`;
      if (call) this.call(call[0], call[1], 'the init');
      else {
        const [id] = this.tasks.find(([, n]) => n === name), r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
        if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-WIFISTART: ${name}: OlyTaSt(0x${id.toString(16)}) = ${r.d0 | 0}`);
      }
      this.s.settle(`H-WIFISTART ${what}`);
      const p = this.s.cpu1.problem();
      if (p) throw new FirmwareError(`H-WIFISTART: ${what}: ${p}`);
    }
    const bad = this.tasks.filter(([id, name]) => FIRST_TASKS.includes(name) && (this.state(id) & 0xF) !== WAI);
    if (bad.length || this.ready() !== 1) throw new FirmwareError(`H-WIFISTART: after the start the ready byte is ${this.ready()}, not waiting: ${bad.map(([id, n]) => `${n} (state 0x${this.state(id).toString(16)})`).join(', ') || 'none'}`);
    for (const [name, word] of Object.entries(this.queue_words)) {
      const b = lab.sim.read(word, 2), q = b[0] | b[1] << 8;
      if (!q || this.queues.has(q)) throw new FirmwareError(`H-WIFISTART: ${name}'s queue word ${h8(word)} holds ${q}${q ? `, ${this.queues.get(q)}'s` : ''}`);
      this.queues.set(q, name);
    }
    this.start_ns = lab.lab_time() - t;
    this.note(`H-WIFISTART: ${this.steps.map(({ call, name }) => name ?? h8(call[0])).join(', ')} in ${(this.start_ns / 1e6).toFixed(1)} ms; WIFI_MNGR waits, its ready byte set by itself`);
  }
  // whether queue q is a started task's, which takes a synchronous send itself (camapp.mjs _sync_send)
  owns(q) { return this.queues.has(q) && this.lab.mutant !== 'wifisync-swallowed'; }
  // between steps, on the lab task (camapp.mjs tick)
  tick() {
    if (this.asked && !this.started) this.start();
    const log = this.node.log;
    for (const [kind, detail] of log.splice(0)) this.note(`A53 ${kind}: ${detail}`);
    if (this.node.peer.stream.open) this.view.tick();
  }
}
// whether this session can run it: null, or why not
export function wifiNativeWhy(session, facts) {
  if (!facts) return 'the body gives no wireless manager (src/fw/facts.mjs wifiManager)';
  if (!session.cpu1 || !session.cpu2 || !session.cpu3) return 'CPUs 1, 2 and 3 are not all native';
  if (!session.lab.sim.m.devices.ca53) return 'the board gives no A53 power words (src/dev/ca53.mjs)';
  return null;
}
