// S-BLEPEER: the other end of the camera's Bluetooth, as a peer inside the lab (--wifi native with --ble shutter or
// phone; docs/hle-gaps/4.10.md 4.10.21). It stands in blebridge's place on ISC port 28 (src/lab/a53node.mjs,
// src/lab/a53isc.mjs), the A53's daemon that turns the radio's traffic into 56-byte records; above that port
// everything is the camera's own code: BLE_HDLR (0x518f353e..0x518f6750), the wireless manager and the application.
// There is no radio in it: it opens no Bluetooth device of the computer, and no camera, remote or phone can reach it or
// be reached by it. MN addresses are E143's, bb: is E143's blebridge (E146's code is at the same addresses, D).
//
// The camera is the peripheral in every mode and only answers. What a script's ble: tokens do is a record each:
//   record  +0 the number, +4 a value, +8 0 (no answer record is wanted; a result comes back as the command of the
//           same number, 0x518f6076), +0x10 the data
//   3 a connection, 4 its end, 6 the pass key was right (0) or wrong (1), 7 "go on", 9 a button (1..6), 10 the movie
//   button, 11 the phone wants the remote control over Bluetooth (1) or the access point (2), 15 a part of a new bond,
//   16 the bonded remote's link is up, 17 the remote sleeps (1) or is awake (2), 18 the position on or off, 19 a
//   position, 20 (E147) the remote's version (D, their senders bb:0x144c0, 0x14570, 0x12b3c, 0x12c04, 0x12d10,
//   0x12e4c, 0x12c8c, 0x13354, 0x12f88, 0x1300c, 0x13080)
// The commands the camera sends:
//   1 and 12  the start (12 after a switch), with what is to be advertised at +0x10 (0x518f3602, bb:0x18ab0): 0
//   2         the stop: 0, and the link is gone without a record 4 (bb:0x15f00 clears the flag 0x14584 tests)
//   129       the standby: blebridge answers 0 by its default; the A53 then goes off and the module stays powered
//   14        a part of the bond the camera kept: 0
//   5, 13     the battery's level, and whether the controller lives: no answer is wanted
//   9, 10, 11, 17, 18, 19  the result of the record of that number: 0 done, 1 a bad value, 2 the wrong mode, 3 not
//             passed
//
// Assumed (A-BLEPEER): the peer is in reach and everything succeeds at once: no time passes in the radio or in
// blebridge; the remote is the same one in every session, with keys made up here from a fixed seed, so a camera that
// kept its bond finds it again; E147's version is made up too. A link that the camera would not get (keys that differ,
// a mode that advertises something else) is refused by name before anything is sent.
import { FirmwareError, ValueError } from './errors.mjs';
import { packetOf } from './phonepos.mjs';

export const BLE_CHOICES = ['none', 'shutter', 'phone'];
export const BLE_REC_BYTES = 56, DATA_AT = 0x10;
const START = 1, STOP = 2, BATTERY = 5, RESTART = 12, ALIVE = 13, KEY_PART = 14, STANDBY = 129;
export const REC = { open: 3, close: 4, pass: 6, go: 7, button: 9, movie: 10, want: 11, bond: 15, bonded: 16, sleep: 17, locate: 18, position: 19, version: 20 };
const RESULTS = [REC.button, REC.movie, REC.want, REC.sleep, REC.locate, REC.position];
const BOND_PARTS = [[1, 16], [2, 24], [3, 22]], ADDRESS = 4, ADDRESS_BYTES = 6;   // record 15's types and lengths (0x518f5216)
const KEEP_AWAY = 'docs/hle-gaps/4.10.md 4.10.21';

const u32 = (b, o) => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(o, true);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const text = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

// the remote's address, a locally administered one that no device is sold with (the pairing's last page shows it), and
// the three parts of its bond, from a fixed seed
export function remoteKeys() {
  let x = 0x0B1E;
  const take = (n) => Uint8Array.from({ length: n }, () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x >>> 16 & 0xff; });
  return { address: Uint8Array.of(0x02, 0x4C, 0x41, 0x42, 0x00, 0x02), parts: new Map(BOND_PARTS.map(([type, n]) => [type, take(n)])) };
}
// what commands 1 and 12 have the module advertise (0x518f3602..0x518f37f8, bb:0x18ab0). as: what the service's UUID
// says, by +0x34 (pairing) and +0x35 (accessory); position: modes 3 and 4, the ones that take a position
export function advertised(rec) {
  const pairing = rec[0x34] === 1, accessory = rec[0x35] === 1;
  return { as: accessory ? (pairing ? 'pairing' : 'accessory') : 'phone', position: rec[0x36] === 1, reserved: rec[0x33] === 1,
    name: text(rec, 0x10, Math.min(16, u32(rec, 0x20))), key: text(rec, 0x24, Math.min(8, u32(rec, 0x2c))) };
}

export class BlePeer {
  // kind: 'shutter' or 'phone'; version: whether this body's blebridge sends record 20 (E147's); note(text); send(rec,
  // value, data): a record to the camera
  constructor({ kind, version = false, note, send }) {
    this.kind = kind; this.version = version; this.note = note; this.send = send;
    this.keys = remoteKeys();
    this.air = null;                 // advertised()'s while the module advertises
    this.standby = false;            // command 129 came: the module is powered, the A53 off
    this.link = 'none';              // none, open (record 3 went), up (the camera takes the peer's records)
    this.passed = false;             // a phone's right pass key went on this link
    this.held = 0;                   // the remote's shutter button: 0, 1 half, 2 full
    this.located = false;            // record 18 with 1 went on this link
    this.camera_keys = new Map();    // command 14's parts, type to bytes
    this.asked = [];                 // the records whose result is to come: [number, value]
    this.results = [];               // the last token's: [number, value, result]
    this.starts = 0; this.pairings = 0; this.battery = null;
    this.used = false;
  }
  no(what) { throw new ValueError(`ble: ${what} (S-BLEPEER, ${KEEP_AWAY})`); }
  unlink() { this.link = 'none'; this.passed = this.located = false; this.held = 0; this.asked = []; }
  // ---- the camera's side: command cmd's answer (its +4). rec: the whole record
  command(cmd, rec) {
    if (cmd === START || cmd === RESTART) {
      this.unlink();
      this.air = advertised(rec); this.standby = false; this.starts += 1;
      this.note(`command ${cmd}: "${this.air.name}" advertises ${{ phone: 'to a phone', pairing: 'for a remote to pair', accessory: 'to its remote' }[this.air.as]}${this.air.position ? ', which may give a position' : ''}`);
      return 0;
    }
    if (cmd === STOP) { this.unlink(); this.air = null; this.standby = false; this.note('command 2: the module stops'); return 0; }
    if (cmd === STANDBY) { this.unlink(); this.standby = true; this.note('command 129: the module stands by for its remote'); return 0; }
    if (cmd === KEY_PART) {
      const type = rec[DATA_AT], n = BOND_PARTS.find(([t]) => t === type)?.[1];
      if (n === undefined) throw new FirmwareError(`S-BLEPEER: command 14 with a bond's part ${type}, 1 to 3 are known`);
      const at = DATA_AT + 1;
      if (type === 1) this.camera_address = rec.slice(at, at + ADDRESS_BYTES);
      this.camera_keys.set(type, type === 1 ? rec.slice(at + ADDRESS_BYTES, at + ADDRESS_BYTES + n) : rec.slice(at, at + n));
      return 0;
    }
    if (cmd === BATTERY) { this.battery = u32(rec, DATA_AT) & 0xffff; return 0; }
    if (cmd === ALIVE) return 0;
    if (RESULTS.includes(cmd)) {
      const k = this.asked.findIndex(([r]) => r === cmd);
      if (k < 0) throw new FirmwareError(`S-BLEPEER: the camera gives a result ${u32(rec, 4)} for record ${cmd}, which was not sent`);
      const [[r, value]] = this.asked.splice(k, 1);
      this.results.push([r, value, u32(rec, 4)]);
      return 0;
    }
    throw new FirmwareError(`S-BLEPEER: blebridge's command ${cmd} is not modelled (${KEEP_AWAY})`);
  }
  // the A53's end: blebridge is gone. In standby the module stays, with what it advertises (0x518f5b51, command 37)
  end() { if (this.standby) this.asked = []; else { this.unlink(); this.air = null; } }
  // ---- the peer's side
  record(number, value = 0, data = null) {
    if (RESULTS.includes(number)) this.asked.push([number, value]);
    this.send(number, value, data);
  }
  // a script's token begins: what the module must be doing, or a refusal by name
  begin(kind, what) {
    if (this.kind !== kind) this.no(`${what} is a ${kind === 'phone' ? "phone's" : "remote's"}, and the peer is a ${this.kind === 'phone' ? 'phone' : 'remote'} (--ble ${this.kind})`);
    if (this.standby) this.no(`${what}: the camera's processor for the radio is off, only ble:wake reaches the camera`);
    if (!this.air) this.no(`${what}: the camera's Bluetooth is off`);
    if (this.asked.length) this.no(`${what}: record ${this.asked[0][0]} has no result yet`);
    this.used = true; this.results = [];
  }
  linked(kind, what) {
    this.begin(kind, what);
    if (this.link !== 'up') this.no(`${what}: no link is up`);
  }
  // Start Pairing's other end: the connection, then the bond's parts, the address last (it ends the pairing,
  // 0x518f5c79; E147's bond is stored by the version that comes within a second of it, 0x51910ad5)
  pair() {
    this.begin('shutter', 'pair');
    if (this.air.as !== 'pairing') this.no('pair: the camera does not wait for a new remote (Wireless Shutter Setting, Start Pairing)');
    if (this.link !== 'none') this.no('pair: the remote is connected already');
    this.record(REC.open);
    for (const [type, bytes] of this.keys.parts) this.record(REC.bond, 0, Uint8Array.of(type, ...bytes));
    this.record(REC.bond, 0, Uint8Array.of(ADDRESS, ...this.keys.address));
    if (this.version) this.record(REC.version, 1, Uint8Array.of(1, 0, 0, 0));
    this.link = 'up'; this.pairings += 1;
  }
  // why the camera's bond is not this remote's, or null
  strange() {
    for (const [type, bytes] of this.keys.parts) {
      const got = this.camera_keys.get(type);
      if (!got) return 'the camera has no bond';
      if (!same(got, bytes)) return `part ${type} of the camera's bond is not this remote's`;
    }
    return same(this.camera_address, this.keys.address) ? null : 'the address of the camera\'s bond is not this remote\'s';
  }
  connect() {
    this.begin('shutter', 'connect');
    if (this.air.as !== 'accessory') this.no(`connect: the camera ${this.air.as === 'pairing' ? 'waits for a new remote (ble:pair)' : 'waits for a phone'}`);
    if (this.link !== 'none') this.no('connect: the remote is connected already');
    const why = this.strange();
    if (why) this.no(`connect: ${why}, so its encrypted link does not come up`);
    this.record(REC.open); this.record(REC.bonded);
    this.link = 'up';
  }
  // the remote's shutter button as a hand moves it (values: 0x518f5dc0): to 1 half, 2 full, 0 up
  shutter(to) {
    const names = ['up', 'half', 'full'];
    this.linked('shutter', names[to]);
    if (this.held === to) this.no(`${names[to]}: the button is ${['not pressed', 'half pressed', 'fully pressed'][to]} already`);
    this.record(REC.button, to === 0 ? 6 : to === 1 ? (this.held === 2 ? 4 : 1) : this.held === 1 ? 3 : 5);
    this.held = to;
  }
  movie() { this.linked('shutter', 'movie'); this.record(REC.movie, 1); }
  rest(asleep) { this.linked('shutter', asleep ? 'sleep' : 'awake'); this.record(REC.sleep, asleep ? 1 : 2); }
  drop() {
    this.begin(this.kind, 'drop');
    if (this.link === 'none') this.no('drop: nothing is connected');
    this.unlink();
    this.record(REC.close);
  }
  // the phone's pass key, which blebridge compares itself (bb:0x14b24): right, or wrong
  key(right) {
    this.begin('phone', 'key');
    if (this.air.as !== 'phone') this.no('key: the camera waits for a remote, not for a phone');
    if (this.link === 'none') { this.record(REC.open); this.link = 'open'; }
    this.record(REC.pass, right ? 0 : 1);
    this.passed = right;
    if (this.air.position && right) this.link = 'up';      // modes 3 and 4 connect by the key alone (0x518f564f)
  }
  go() {
    this.begin('phone', 'go');
    if (!this.passed) this.no('go: the pass key was not given on this link (ble:key), so the camera drops it (0x518f5689)');
    this.record(REC.go);
    this.link = 'up';
  }
  // the phone asks for another kind of link: 1 the remote control over Bluetooth (the application's
  // OLY_BLE_REQ_START_BLE_REMOCON), 2 the camera's access point (OLY_BLE_REQ_START_WIFI_AP; 0x518f5e9d)
  want(wifi) {
    const what = wifi ? 'wifi' : 'remote';
    this.linked('phone', what);
    if (!this.passed) this.no(`${what}: the pass key was not right, so the camera drops it (0x518f58d6)`);
    this.record(REC.want, wifi ? 2 : 1);
  }
  // want: positionOf()'s (phonepos.mjs). The switch goes again on each link: the camera takes it back at a right pass
  // key and at every end of a link (0x518f5686, 0x518f582f)
  position(want) {
    this.linked('phone', 'position');
    if (!this.air.position) this.no('position: the camera takes one in its remote control modes alone (Bluetooth for a phone, 0x518f5939); in this one it answers 2');
    if (want.state === 'off') { this.record(REC.locate, 0); this.located = false; return; }
    if (want.state === 'search' || !this.located) { this.record(REC.locate, 1); this.located = true; }
    if (want.state === 'fix') this.record(REC.position, 0, packetOf(want.lat, want.lon));
  }
  // the line that the module raises for its remote (UI_IN's 0x1229), with the A53 off
  wake() {
    if (this.kind !== 'shutter') this.no('wake: a phone does not wake the camera from its sleep: the camera ends Bluetooth before it');
    if (!this.standby) this.no('wake: the module does not stand by for its remote (the camera sleeps with its remote\'s Bluetooth on first)');
    this.used = true; this.results = [];
  }
  doc() {
    return { peer: this.kind, camera: this.standby ? 'standby' : this.air?.as ?? 'off', link: this.link, ...(this.kind === 'shutter' ? { held: ['up', 'half', 'full'][this.held] } : { position: this.located }),
      ...(this.results.length ? { results: this.results.map(([record, value, result]) => ({ record, value, result })) } : {}) };
  }
}
