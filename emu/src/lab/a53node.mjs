// S-A53ISC on the ISC: node 4 of the MN's inter-CPU messages (docs/hle-gaps/4.10.md 4.10.15, docs/a53-spec.md 9). The
// Cortex-A53 has no model here; while the firmware has it out of reset (src/dev/ca53.mjs) this gives its side of the
// transport, and src/lab/a53isc.mjs the daemons' answers. What the MN's library (0x50aa3595 send, 0x50aa377e receive)
// and the A53's iscdrv.ko have in common (D; tools/a53-oracle/iscpeer.mjs X):
//   the control block at 0x97f00c00, built by the MN's start (0x50aa5aac): +0 u16 magic, +2 u8 the nodes, +8 one u16
//     per node, its receive FIFO's offset from the block
//   a FIFO: +0 u16 state (bits 0x3000: 0x2000 runs), +2 u16 size, +4 u16 read, +6 u16 write, +8 u32 the page number of
//     the node's view of the shared pool, data from +12. A message is {u8 port, u8 length} and at most 128 bytes, and
//     a FIFO holds one byte less than its size; port 0xff is skipped by the receiver
//   the lock: bit n of the ISC's semaphore group 7 is held over an access to node n's FIFO
//   the doorbell: 0x4000 into the receiver's word (src/dev/intc.mjs A-BELL; node 4's is +0x880 of the
//     sender's own bank)
// The node runs at CPU 0's idle points (its own time is not known: at once there). It starts its FIFO when the A53
// leaves reset, as isc_start does, and sccore's start-complete goes out on port 27; the stop doorbell 0x8000 is
// answered with 0x8000 to CPU 0, whose handler clears the A53's running byte (0x50039c8b, 0x5003bf6b). It has no radio
// (A-A53NORADIO): blebridge answers a stop 0 (X in the oracle), and a start (command 1) and the start after a switch
// (command 12) -102 once it has not opened bsa_server: on E143 and E146 after 50 tries 100 ms apart, 5 s (X for
// command 1; command 12's 0x16214 calls the same open 0x18228, whose count is at 0x18310, and gives -102 at 0x1623c,
// D), on E147 after 10, 1 s (its open 0x18458, the count at 0x18540, the answers at 0x1605c and 0x1645c, D). E147's
// manager sends command 12 1 s after the -102 (X), with +4 = 1: a failed open or a stop has ended bsa_server there
// (0x16468, 0x1613c), so blebridge starts it again and waits 500 ms before its tries (0x163f4..0x16420, D). A failure
// ends the pairing there as the -102 does on E143 and E146 (X). With --ble shutter or phone a peer of the lab's
// answers in blebridge's place (S-BLEPEER, src/lab/blepeer.mjs).
// isc_olnet, the Wi-Fi daemon, has an access point that comes up (S-A53AP, src/lab/a53ap.mjs), and a station of the
// lab's may join it (S-WIFIPEER, src/lab/wifipeer.mjs): isc_cgi then relays its requests and wifi_remocon has its live
// view. isc_cgi takes its 16 KiB from the shared pool with the MN's own allocator (src/lab/memblock.mjs), under the
// pool's lock: bit 5 of the same semaphore group (0x50aa5110..0x50aa5118, D). Where a core holds it, or the pool has no
// such run free, the node looks again at the next idle point; the buffer goes back in the same way.
import { FirmwareError } from './errors.mjs';
import { A53Isc, CGI_BUF, PENDING, POOL_MN, POOL_SIZE, PORT } from './a53isc.mjs';
import { AccessPoint } from './a53ap.mjs';
import { BlePeer } from './blepeer.mjs';
import { Memblock } from './memblock.mjs';
import { WifiPeer } from './wifipeer.mjs';
import { MODEL } from '../fw/model.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const NODE = 4, LOCK_GROUP = 7, FIFO_HEAD = 12, MESSAGE_MAX = 128, STATE_MASK = 0x3000, STATE_RUN = 0x2000;
export const POOL_LOCK = 5;                              // the pool's bit of LOCK_GROUP
export const BELL_ISC = 0x4000, BELL_STOP = 0x8000;
export const BLE_START = 1, BLE_STOP = 2, BLE_ADVERTISE = 12, BLE_STANDBY = 129, BLE_NO_RADIO = -102;
// the time of blebridge's tries, and E147's wait for a server it starts again in command 12
export const BLE_OPEN_NS = (model) => (model === 'E147' ? 10 : 50) * 100e6, BLE_SERVER_NS = (model) => (model === 'E147' ? 500e6 : 0);
const CONTROL = 0x97F00C00, LOCKS = 0x97000000, LOCK_STRIDE = 0x40, NODES = 5, POOL_PAGE = 0x2a3fe0, POOL_BLOCK = 4096;

// a receive FIFO in the machine's memory (sim: read, write)
export class Fifo {
  constructor(sim, at) { this.sim = sim; this.at = at >>> 0; }
  u16(o) { const b = this.sim.read(this.at + o, 2); return b[0] | b[1] << 8; }
  put16(o, v) { this.sim.write(this.at + o, Uint8Array.of(v & 0xff, v >>> 8 & 0xff)); }
  get size() { return this.u16(2); }
  get runs() { return (this.u16(0) & STATE_MASK) === STATE_RUN; }
  bytes(o, n) { const size = this.size, out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = this.sim.read(this.at + FIFO_HEAD + (o + i) % size, 1)[0]; return out; }
  // false: no room (isc_send's -4)
  push(port, data) {
    const size = this.size, rd = this.u16(4), wr = this.u16(6), used = (wr - rd + size) % size;
    if (data.length > MESSAGE_MAX) throw new FirmwareError(`S-A53ISC: a ${data.length}-byte message to port ${port}, at most ${MESSAGE_MAX}`);
    if (size - used - 1 < data.length + 2) return false;
    [port, data.length, ...data].forEach((b, i) => this.sim.write(this.at + FIFO_HEAD + (wr + i) % size, Uint8Array.of(b)));
    this.put16(6, (wr + data.length + 2) % size);
    return true;
  }
  // {port, data}, or null when empty
  pop() {
    const size = this.size, rd = this.u16(4);
    if (rd === this.u16(6)) return null;
    const [port, len] = this.bytes(rd, 2), data = this.bytes(rd + 2, len);
    this.put16(4, (rd + len + 2) % size);
    return { port, data };
  }
}

export class A53Node {
  constructor(session) {
    this.s = session; this.lab = session.lab; this.sim = session.lab.sim;
    const { ca53, intc } = this.sim.m.devices;
    if (!ca53) throw new FirmwareError('S-A53ISC: this board gives no A53 power words (src/dev/ca53.mjs)');
    this.power = ca53; this.intc = intc;
    this.isc = null;                 // the daemons, while the A53 runs
    this.out = [];                   // messages waiting for their FIFO: [node, port, bytes]
    this.ble_due = null;             // blebridge's answer to a start (lab ns)
    this.ble_down = false;           // blebridge ended its bsa_server, which the A53's start runs (E147, 0x16470)
    this.starts = 0; this.stops = 0;
    this.halted = 0;                 // the power's start count the stop doorbell ended: one node a start
    this.log = [];                   // [kind, detail], the last ones
    this.ap = null;                  // S-A53AP, while the A53 runs
    this.peer = new WifiPeer({ now: () => this.lab.lab_time(), note: (what) => this.note('station', what), send: (event, data) => this.isc.olnetEvent(event, data) });
    // S-BLEPEER (--ble shutter, phone), which outlives the A53's halts; E147's blebridge alone has record 20
    // (its 0x13010)
    const kind = session.opts.ble ?? 'none';
    this.ble_peer = kind === 'none' ? null : new BlePeer({ kind, version: MODEL === 'E147', note: (what) => this.note('Bluetooth', what), send: (rec, value, data) => this.isc.bleSend(rec, value, data) });
    this.frees = [];                 // isc_cgi's buffers to give back
    this.mutant = null;              // 'a53-silent': no start-complete (the start's 10 s timer runs out); 'no-wlan':
                                     // isc_olnet finds no wlan0
    this.remo_window = undefined;    // where wifi_remocon's window lies: the page of the live view's first buffer (wifimgr.mjs)
    this.hold_frames = false;        // a test's: port 2's answers wait in held_frames
    this.held_frames = [];
  }
  note(kind, detail) { this.log.push([kind, detail, this.lab.lab_time()]); if (this.log.length > 256) this.log.shift(); }
  u16(a) { const b = this.sim.read(a, 2); return b[0] | b[1] << 8; }
  fifo(node) { return new Fifo(this.sim, CONTROL + this.u16(CONTROL + 8 + 2 * node)); }
  // whether a core holds node n's FIFO: the node looks again at the next idle point
  held(node) { return ((this.sim.read(LOCKS + LOCK_STRIDE * LOCK_GROUP, 1)[0] >> node) & 1) !== 0; }
  mem() { return { read: (a, n) => this.sim.read(a, n), write: (a, b) => this.sim.write(a, b) }; }
  // the MN's view of a block it allocated from the shared pool (4 KiB blocks: the iscdrv's shift 12, D)
  pool() {
    const at = (block) => {
      if (block * POOL_BLOCK >= POOL_SIZE) throw new FirmwareError(`S-A53ISC: block ${block} is outside the shared pool`);
      return POOL_MN + block * POOL_BLOCK;
    };
    return { at, alloc: (size) => {
      const h = this.blocks().alloc(size);
      return h && { ...h, size, addr: at(h.block) };
    }, free: (h) => { this.frees.push(h); } };
  }
  // the pool's allocator over the machine's memory
  blocks() {
    const { sim } = this, m = new Memblock({ getU16: (a) => this.u16(a), setU16: (a, v) => sim.write(a, Uint8Array.of(v & 0xff, v >>> 8 & 0xff)),
      getU32: (a) => sim.u32(a) >>> 0, setU32: (a, v) => sim.write(a, Uint8Array.of(v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24)) }, POOL_MN);
    if (2 ** m.shift !== POOL_BLOCK || m.nblocks * POOL_BLOCK !== POOL_SIZE) throw new FirmwareError(`S-A53ISC: the shared pool at ${h8(POOL_MN)} has ${m.nblocks} blocks of 2^${m.shift} bytes`);
    return m;
  }
  // the pool's work, with its lock free: the buffers given back, and the station's next request once a buffer is there
  pool_step() {
    if ((!this.frees.length && !this.peer.waiting()) || this.held(POOL_LOCK)) return false;
    const m = this.blocks(), n = this.frees.length;
    for (const h of this.frees.splice(0)) if (!m.free(h.block, h.nblocks)) throw new FirmwareError(`S-A53ISC: the pool does not hold isc_cgi's buffer, block ${h.block}`);
    if (!this.peer.waiting() || this.isc.cgi || !m.find(m.blocksOf(CGI_BUF))) return n > 0;
    this.peer.start((req, done, refused) => this.isc.cgiRequest(req, done, refused));
    return true;
  }
  // a port-2 answer held back goes out (hold_frames)
  release_frames() { for (const m of this.held_frames.splice(0)) this.out.push(m); }
  start() {
    const nodes = this.sim.read(CONTROL + 2, 1)[0];
    if ((this.u16(CONTROL) & 0xf000) !== 0x1000 || nodes !== NODES) throw new FirmwareError(`S-A53ISC: the A53 is out of reset with no control block at ${h8(CONTROL)} (magic 0x${this.u16(CONTROL).toString(16)}, ${nodes} nodes)`);
    const f = this.fifo(NODE);
    f.put16(4, 0); f.put16(6, 0);
    this.sim.write(f.at + 8, Uint8Array.of(POOL_PAGE & 0xff, POOL_PAGE >>> 8 & 0xff, POOL_PAGE >>> 16, 0));
    f.put16(0, STATE_RUN);
    this.starts += 1;
    this.intc.far = 0;
    this.ap = new AccessPoint((what) => this.note('Wi-Fi', what));
    this.ap.mutant = this.mutant;
    this.ap.on_stop = () => this.peer.stopped();
    this.peer.ap = this.ap;
    this.isc = new A53Isc({ send: (node, port, bytes) => (this.hold_frames && port === PORT.REMO_FRAME ? this.held_frames : this.out).push([node, port, bytes]), mem: this.mem(), pool: this.pool(), ble: (cmd, rec) => this.ble(cmd, rec),
      olnet: (cmd, data) => this.ap.command(cmd, data), bleSeen: (cmd, rec) => { if (this.ble_peer && cmd === BLE_STANDBY) this.ble_peer.command(cmd, rec); }, remocon: this.peer.remocon, remoWin: this.remo_window });
    this.note('start', `the A53 runs: node ${NODE}'s FIFO at ${h8(f.at)}, ${f.size} bytes`);
    if (this.mutant !== 'a53-silent') this.isc.start();
  }
  halt(why) {
    if (this.isc === null) return;
    this.peer.end(why);
    this.ble_peer?.end();
    this.isc = null; this.ap = this.peer.ap = null; this.out = []; this.held_frames = []; this.frees = []; this.ble_due = null; this.ble_down = false;
    this.stops += 1;
    this.note('stop', why);
  }
  // blebridge's commands: S-BLEPEER's answers, or A-A53NORADIO, no Bluetooth controller (a53isc.mjs, X)
  ble(cmd, rec) {
    if (this.ble_peer) return this.ble_peer.command(cmd, rec);
    if (cmd === BLE_START || cmd === BLE_ADVERTISE) {
      const again = cmd === BLE_ADVERTISE && rec[4] === 1 && this.ble_down ? BLE_SERVER_NS(MODEL) : 0;
      this.ble_due = this.lab.lab_time() + again + BLE_OPEN_NS(MODEL);
      return PENDING;
    }
    if (cmd === BLE_STOP) { this.ble_down = true; return 0; }
    throw new FirmwareError(`S-A53ISC: blebridge's command ${cmd} [${[...rec].map((b) => b.toString(16).padStart(2, '0')).join('')}] without a Bluetooth controller was not observed (docs/a53-spec.md 9.3)`);
  }
  // a message to a daemon; one no daemon here answers stops the session by name
  receive(port, data) {
    try { this.isc.receive(port, data); } catch (e) {
      if (e instanceof FirmwareError) throw e;
      throw new FirmwareError(`S-A53ISC: a message to port ${port}: ${e.message}`);
    }
  }
  // one look at CPU 0's idle point: whether anything was done
  step() {
    const run = this.power.run;
    if (run && this.isc === null && this.halted !== this.power.starts) { this.start(); return true; }
    if (!run) { if (this.isc === null) return false; this.halt('the A53 is in reset'); return true; }
    if (this.isc === null) return false;
    let done = false;
    if (this.intc.far & BELL_STOP) {
      // the driver's end: the FIFO's state 0, then the doorbell to CPU 0
      this.intc.far = 0;
      this.fifo(NODE).put16(0, 0);
      this.halted = this.power.starts;
      this.halt('the stop doorbell');
      this.intc.ring(0, BELL_STOP);
      return true;
    }
    if (this.intc.far & BELL_ISC) this.intc.far &= ~BELL_ISC;
    if (!this.held(NODE)) {
      const f = this.fifo(NODE);
      for (let m = f.pop(); m !== null; m = f.pop()) {
        done = true;
        if (m.port === 0xff) continue;
        this.note('from', `port ${m.port}, ${m.data.length} bytes: ${[...m.data.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`);
        this.receive(m.port, m.data);
      }
    }
    if (this.ble_due !== null && this.lab.lab_time() >= this.ble_due) { this.ble_due = null; this.ble_down = true; this.isc.bleDone(BLE_NO_RADIO); }
    if (this.pool_step()) done = true;
    this.peer.watch(this.isc.cgi);
    while (this.out.length) {
      const [node, port, bytes] = this.out[0], f = this.fifo(node);
      if (this.held(node) || !f.runs || !f.push(port, bytes)) break;
      this.out.shift();
      this.intc.ring(node, BELL_ISC);
      this.note('to', `node ${node} port ${port}, ${bytes.length} bytes: ${[...bytes.subarray(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`);
      done = true;
    }
    return done;
  }
}
