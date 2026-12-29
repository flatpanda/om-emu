#!/usr/bin/env node
// S-BLEPEER, a wireless shutter release or a phone of the lab's at the other end of the camera's Bluetooth (--wifi
// native --ble shutter|phone: src/lab/blepeer.mjs, src/lab/a53node.mjs; docs/hle-gaps/4.10.md 4.10.21), sessions on the
// process's model with no kept state of the user's (bin/test.mjs: E143 here, E146 and E147 in children):
//   blepeerUnits   (firmware-free) the start's data read; the records of each token; what is refused by name; a result
//                  nobody asked for; the bond's parts compared; the daemon's own records and the standby's answer
//   shutterAll     Start Pairing to its last page, the switch to the remote's mode with the bond's parts, the button's
//                  half and full press and a picture, a film, the remote's sleep, a drop with the button held, the
//                  button's values at the record level, Start Pairing refused while a remote is kept, Delete Pairing
//   pageEye        the eye sensor and the LV button on Start Pairing's page, before ble:pair and on "Pairing is complete."
//                  (which "down" does not close): refused by name, the session goes on and the pairing still comes; after
//                  OK, and after MENU in the wait for the remote, the eye is taken. Control: with pairing-unchecked it ends
//                  the session
//   bondKept       a restart with the settings kept: the start asks for the remote's mode by itself, the bond comes
//                  back, the remote connects and takes a picture; control: with MODE_BLE_ALWAYS_OPERATE at 0 nothing
//                  starts
//   phoneAll       a phone in Device Connection's setup (mode 0): the pass key, "go on", a position answered 2; from a
//                  start with MODE_BLE_ALWAYS_OPERATE at 1 (mode 4): positions by the camera's own handler and in a
//                  picture, a value out of range answered 1, a wrong key's silence, a drop; the access point at the
//                  phone's wish, a station on it, and back to the remote control (mode 3)
//   wakeAll        the camera asleep with the remote's Bluetooth in standby, left alone and then woken by the module's
//                  line, the remote's mode started again and a picture; no sleep while the remote is awake; the line
//                  just before the sleep; control: with the phone chosen the sleep ends Bluetooth
//   controls       without A-WIFIPERMIT the pairing ends in its own mode; the link's record withheld: a button has no
//                  result; the address first leaves a bond that is not the remote's; E147 without the version's record
//                  stores none
//   node emu/test/test_blepeer.mjs [NAME ...]   (OM_EMU_MODEL=E146 or E147 for those; exit 1 on a failure)
import fs from 'node:fs';
import path from 'node:path';
import { openVolume } from '../refs/volume.mjs';
import { A53Isc, BLE_REC } from '../src/lab/a53isc.mjs';
import { BlePeer, REC, advertised, remoteKeys } from '../src/lab/blepeer.mjs';
import { packetOf } from '../src/lab/phonepos.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const BLEPEER_BODIES = ['E146', 'E147'];
const J2 = JSON.stringify, thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
const tester = async () => {
  const { MODEL } = await import('../src/fw/model.mjs'), bad = [], r = { checks: 0, bad };
  return { MODEL, r, ok: (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); } };
};
const PAIR = ['menu', 'right', 'right', 'right', 'down', 'down', 'ok', 'ok'];
const SETUP = ['menu', 'right', 'right', 'right', 'down', 'down', 'down', 'ok', 'ok', 'ok', 'ok'];

// ---- without firmware
const start = (cmd, { name = 'E-M', key = '123456', pairing = 0, accessory = 0, position = 0 } = {}) => {
  const b = new Uint8Array(BLE_REC), v = new DataView(b.buffer), put = (t, at, len) => { b.set(Buffer.from(t), at); v.setUint32(len, t.length, true); };
  v.setUint32(0, cmd, true); put(name, 0x10, 0x20); put(key, 0x24, 0x2c);
  b[0x34] = pairing; b[0x35] = accessory; b[0x36] = position;
  return b;
};
const part = (type, bytes) => { const b = new Uint8Array(BLE_REC); b[0] = 14; b[0x10] = type; b.set(bytes, 0x11); return b; };
const result = (cmd, value) => { const b = new Uint8Array(BLE_REC); b[0] = cmd; b[4] = value; return b; };
const peer = (kind, version = false) => { const sent = [], p = new BlePeer({ kind, version, note: () => {}, send: (r, v, d) => sent.push([r, v, d ? [...d] : null]) }); return { p, sent, take: () => sent.splice(0).map(([r, v]) => `${r}/${v}`).join(' ') }; };
export async function blepeerUnits() {
  const { ok, r } = await tester(), keys = remoteKeys();
  const ads = [start(1, { pairing: 1 }), start(1, { pairing: 1, accessory: 1 }), start(12, { accessory: 1 }), start(12, { position: 1 })].map((b) => { const a = advertised(b); return [a.as, a.position, a.name, a.key]; });
  ok(J2(ads) === J2([['phone', false, 'E-M', '123456'], ['pairing', false, 'E-M', '123456'], ['accessory', false, 'E-M', '123456'], ['phone', true, 'E-M', '123456']]), `what the start's data says: ${J2(ads)}`);
  ok(J2([keys.address.length, ...[...keys.parts].map(([t, b]) => [t, b.length])]) === '[6,[1,16],[2,24],[3,22]]' && J2([...remoteKeys().address]) === J2([...keys.address]), 'the remote is the same each time');
  // the remote
  const { p, sent, take } = peer('shutter'), no = [];
  const refuse = (fn, re) => { const why = thrown(fn) ?? 'let through'; no.push(re.test(why) || why); };
  refuse(() => p.pair(), /Bluetooth is off/);
  p.command(1, start(1, { pairing: 1, accessory: 1 }));
  refuse(() => p.connect(), /waits for a new remote/);
  refuse(() => p.shutter(1), /no link is up/);
  refuse(() => p.key(true), /is a phone's/);
  p.pair();
  const bond = sent.map(([, , d]) => d), said = take();
  refuse(() => p.pair(), /connected already/);
  p.command(2, result(2, 2));
  refuse(() => p.shutter(1), /Bluetooth is off/);
  p.command(12, start(12, { accessory: 1 }));
  refuse(() => p.pair(), /does not wait for a new remote/);
  refuse(() => p.connect(), /has no bond/);
  const give = (edit = (b) => b) => { for (const [t, b] of keys.parts) p.command(14, part(t, edit(t === 1 ? [...keys.address, ...b] : [...b], t))); };
  give((b, t) => (t === 3 ? b.map((x) => x ^ 1) : b));
  refuse(() => p.connect(), /part 3 of the camera's bond/);
  give((b, t) => (t === 1 ? b.map((x, k) => (k ? x : x ^ 1)) : b));
  refuse(() => p.connect(), /address of the camera's bond/);
  give();
  p.connect();
  const linked = take();
  p.shutter(1);
  refuse(() => p.shutter(2), /record 9 has no result yet/);
  p.command(9, result(9, 0));
  refuse(() => p.shutter(1), /half pressed already/);
  const press = [take()];
  for (const to of [2, 1, 0, 2, 0]) { p.shutter(to); p.command(9, result(9, 0)); press.push(take()); }
  p.shutter(2); p.command(9, result(9, 3));
  const got = J2(p.results);
  p.movie(); p.command(10, result(10, 0)); p.rest(true); p.command(17, result(17, 0)); p.rest(false); p.command(17, result(17, 0));
  take();
  p.drop();
  const end = [take(), p.held, p.link];
  refuse(() => p.wake(), /does not stand by/);
  refuse(() => p.position({ state: 'off' }), /is a phone's/);
  p.command(129, result(129, 0));
  p.end();
  refuse(() => p.connect(), /only ble:wake/);
  ok(no.every((x) => x === true), `what the remote's tokens refuse: ${J2(no)}`);
  ok(said === '3/0 15/0 15/0 15/0 15/0' && J2(bond.slice(1).map((d) => [d[0], d.length])) === '[[1,17],[2,25],[3,23],[4,7]]' && linked === '3/0 16/0', `the pairing's records and the link's: ${said}; ${linked}`);
  ok(press.join() === '9/1,9/3,9/4,9/6,9/5,9/6' && got === '[[9,5,3]]' && J2(end) === '["4/0",0,"none"]', `the button's values: ${press}; ${got}; ${J2(end)}`);
  ok(thrown(() => p.wake()) === null && p.air !== null, 'the standby outlives the A53: the line wakes the camera');
  const other = [thrown(() => p.command(9, result(9, 0))), thrown(() => p.command(8, result(8, 0))), thrown(() => p.command(14, part(5, [1])))];
  ok(/record 9, which was not sent/.test(other[0]) && /command 8 is not modelled/.test(other[1]) && /part 5/.test(other[2]), `a result nobody asked for and commands that are not known stop by name: ${J2(other)}`);
  const v = peer('shutter', true);
  v.p.command(1, start(1, { pairing: 1, accessory: 1 })); v.p.pair();
  ok(v.take() === '3/0 15/0 15/0 15/0 15/0 20/1', 'E147\'s version ends the pairing');
  // the phone
  const f = peer('phone'), q = f.p, no2 = [], refuse2 = (fn, re) => { const why = thrown(fn) ?? 'let through'; no2.push(re.test(why) || why); };
  q.command(1, start(1, { pairing: 1 }));
  refuse2(() => q.go(), /pass key was not given/);
  q.key(false);
  refuse2(() => q.go(), /pass key was not given/);
  refuse2(() => q.position({ state: 'search' }), /no link is up/);
  q.key(true); q.go();
  refuse2(() => q.position({ state: 'search' }), /remote control modes alone/);
  refuse2(() => q.pair(), /is a remote's/);
  refuse2(() => q.wake(), /a phone does not wake/);
  const setup = f.take();
  q.command(12, start(12, { position: 1 }));
  q.key(true);
  q.position({ state: 'fix', lat: 1.5, lon: -2 });
  const at = f.sent.at(-1);
  q.command(18, result(18, 0)); q.command(19, result(19, 0));
  q.position({ state: 'fix', lat: 1, lon: 1 }); q.command(19, result(19, 0));
  q.position({ state: 'off' }); q.command(18, result(18, 0)); q.position({ state: 'fix', lat: 1, lon: 1 });
  ok(no2.every((x) => x === true), `what the phone's tokens refuse: ${J2(no2)}`);
  ok(setup === '3/0 6/1 6/0 7/0' && J2(at) === J2([19, 0, [...packetOf(1.5, -2)]]) && f.take() === '3/0 6/0 18/1 19/0 19/0 18/0 18/1 19/0', `the phone's records: ${setup}; ${J2(at)}`);
  // the daemon: a record of its own wants no answer; the standby is answered 0 and told to the peer
  const out = [], seen = [], isc = new A53Isc({ send: (node, port, b) => out.push([node, port, b.length, b[0], b[4], b[8], b[0x10]]), mem: {}, ble: () => 0, bleSeen: (c) => seen.push(c) });
  isc.bleSend(REC.button, 5, Uint8Array.of(7));
  const ask = result(129, 0); ask[8] = 1;
  isc.receive(28, ask);
  ok(J2(out) === '[[1,28,56,9,5,0,7],[1,28,56,129,0,1,0]]' && J2(seen) === '[129]' && /with 41 bytes/.test(thrown(() => isc.bleSend(19, 0, new Uint8Array(41)))), `the daemon's records: ${J2([out, seen])}`);
  return r;
}

// ---- sessions
let opened = 0;
async function open(name, options = {}) {
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 450, nvram: 'off', wifi: 'native', ble: 'shutter', out: path.join(J, 'out/test-blepeer', `${name}-${process.pid}-${opened++}`), say: () => {}, ...options });
  if (s.failed) throw new Error(`${name}: the session's start: ${s.failed.message}`);
  const x = { s, get play() { return s.player.session; }, get node() { return x.play.camapp.wifi_native.node; }, get peer() { return x.node.ble_peer; }, sent: [] };
  // the tokens one by one, an error of the first that fails; .sent: blebridge's commands since the last call, .texts
  x.run = (...tokens) => {
    x.sent = []; x.texts = [];
    let rec = null;
    for (const t of tokens) {
      const before = x.play, n = before?.steps.length ?? 0;
      rec = s.step(t);
      for (const st of (x.play?.steps ?? []).slice(before === x.play ? n : 0)) {
        x.texts.push(...(st.texts ?? []));
        for (const [k, d] of st.camapp ?? []) { const m = k === 'wifi' && /^A53 from: port 28, 56 bytes: (..) 00 00 00 (..)/.exec(d); if (m) x.sent.push(parseInt(m[1], 16)); }
      }
      if (!rec.ok) throw new Error(`${name}: ${t}: ${String(rec.error).slice(0, 600)}`);
    }
    return rec;
  };
  x.value = (id) => x.play.get(id);
  x.files = () => {
    const v = openVolume((lba, n) => x.play.storage.card.read(lba, n)), d = v.find('DCIM');
    return d ? v.list(d).filter((e) => e.dir && /^\d/.test(e.name)).flatMap((e) => v.list(e)).filter((e) => !e.dir && e.size > 1000).map((e) => e.name.slice(-3)).join() : '';
  };
  // a record of the peer's as a test wants it, and the camera's result (null: none)
  x.raw = (number, value, data = null) => { const p = x.peer; p.results = []; p.asked = []; p.record(number, value, data); x.run('wait:400'); const got = p.results[0]?.[2] ?? null; p.asked = []; return got; };
  return x;
}
const kept = (name) => { const dir = path.join(J, 'out/test-blepeer', `nv-${name}-${process.pid}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); return path.join(dir, 'nv.json'); };
const attempt = (f) => async () => {
  const t = await tester();
  try { await f(t); } catch (e) { t.ok(false, `threw ${e.stack ?? e}`); }
  return t.r;
};
// the settings and the property: the paired remote, MODE_BLE_ALWAYS_OPERATE, and the accessory awake. E147 numbers the
// last two otherwise (D: the property's two stores, E143 0x50ceb1ba and 0x50ceb1db, E147 from 0x50d06e69)
const E147 = process.env.OM_EMU_MODEL === 'E147';
const PAIRED = 3034, ALWAYS = E147 ? 2059 : 2031, AWAKE = E147 ? 15320 : 15280, SWITCHED = '2,14,14,14,12';

export const shutterAll = attempt(async ({ MODEL, ok }) => {
  const x = await open(`${MODEL}-shutter`);
  try {
    x.run(...PAIR, 'wait:500');
    ok(x.sent.join() === '1' && x.peer.air?.as === 'pairing' && x.value(PAIRED) === 0, `Start Pairing has the module wait for a remote: ${x.sent}, ${J2(x.peer.air)}`);
    x.run('ble:pair');
    ok(x.sent.join() === SWITCHED && x.peer.air?.as === 'accessory' && x.peer.strange() === null, `the bond and the switch to the remote's mode: ${x.sent}, ${x.peer.strange()}`);
    x.run('wait:300');
    ok(x.value(PAIRED) === 1 && x.value(ALWAYS) === 2 && x.node.log !== null, `the settings of a paired remote: ${x.value(PAIRED)} ${x.value(ALWAYS)}`);
    const used = x.s.summary().stand_ins;
    ok(used.includes('S-BLEPEER') && used.includes('A-BLEPEER') && !used.includes('A-A53NORADIO') && x.play.camapp.wifi_native.switch_permits > 0, `the stand-ins: ${used.filter((k) => /BLE|A53/.test(k))}`);
    const page = x.play.steps.flatMap((q) => q.texts ?? []).filter((q) => q?.startsWith('Pairing is complete.')).length;
    ok(page > 0, 'the page says "Pairing is complete."');
    x.run('menu', 'wait:500', 'ble:connect');
    const half = x.run('ble:half').ble.results, none = x.files();
    x.run('wait:500');
    const full = x.run('ble:full').ble.results;
    x.run('wait:700', 'ble:up', 'wait:2000');
    ok(J2([half, full]) === '[[{"record":9,"value":1,"result":0}],[{"record":9,"value":3,"result":0}]]' && none === '' && x.files() === 'JPG', `half, full and up: one picture (${J2([half, full])}; "${none}" "${x.files()}")`);
    x.run('ble:movie', 'wait:2000', 'ble:movie', 'wait:2500');
    ok(x.files() === 'JPG,MOV', `the movie button twice: one film (${x.files()})`);
    x.run('ble:sleep'); const slept = x.value(AWAKE);
    x.run('ble:awake'); const awake = x.value(AWAKE);
    ok(slept === 0 && awake === 1, `the remote's sleep reaches the application: ${slept} ${awake}`);
    // with the button held the link's end lets it go: the next full press is a press again
    x.run('ble:full', 'wait:700', 'ble:drop', 'wait:1500', 'ble:connect', 'ble:full', 'wait:700', 'ble:up', 'wait:2000');
    ok(x.files() === 'JPG,MOV,JPG,JPG', `a drop with the button held, and a press after it: ${x.files()}`);
    const twice = [x.raw(9, 1), x.raw(9, 1), x.raw(9, 3)];
    x.run('wait:1500');
    ok(J2(twice) === '[0,0,0]' && x.files() === 'JPG,MOV,JPG,JPG' && x.raw(9, 7) === 1, `half given twice lets the button go, so 3 presses nothing: ${J2(twice)} ${x.files()}`);
    // Start Pairing with a remote kept is refused by the menu; Delete Pairing ends Bluetooth
    x.run('menu', 'ok', 'ok');
    ok(x.texts.some((q) => q === 'The wireless shutter is paired') && x.peer.air.as === 'accessory', `Start Pairing while a remote is paired is refused: ${x.sent}, ${x.peer.air?.as}`);
    x.run('ok', 'down', 'ok', 'wait:500', 'up', 'ok', 'wait:2000');
    ok(x.value(PAIRED) === 0 && x.value(ALWAYS) === 0 && x.sent.join() === '2' && x.peer.air === null, `Delete Pairing: ${x.value(PAIRED)} ${x.value(ALWAYS)}, ${x.sent}`);
    const off = x.run('power:off');
    ok(off.ok && x.play === null, 'the lever\'s off');
  } finally { x.s.close(); }
});
export const pageEye = attempt(async ({ MODEL, ok }) => {
  const page = /display switch refused: Start Pairing's page is up/;
  const x = await open(`${MODEL}-eye`, { goOn: true });
  try {
    const refused = (t) => { const r = x.s.step(t); return !r.ok && page.test(r.error) && x.s.player.phase === 'running' && x.play.device === 'tft' ? true : `${t}: ${String(r.error ?? 'taken').slice(0, 300)}, ${x.s.player.phase}`; };
    x.run(...PAIR, 'wait:500');
    const wait = [refused('switch:eye=1'), refused('lv')];
    x.run('ble:pair', 'wait:500');
    const done = [refused('switch:eye=1')];
    x.run('down');
    done.push(refused('switch:eye=1'));
    ok(J2([wait, done]) === '[[true,true],[true,true]]' && x.peer.air?.as === 'accessory', `the eye and LV on the page, before and after the pairing: ${J2([wait, done])}, ${x.peer.air?.as}`);
    x.run('ok', 'switch:eye=1', 'wait:500');
    ok(x.play.device === 'evf', `the eye after OK has closed the page: ${x.play.device}`);
  } finally { x.s.close(); }
  const y = await open(`${MODEL}-eye-menu`);
  try {
    y.run(...PAIR, 'wait:500', 'menu', 'wait:1000', 'switch:eye=1');
    ok(y.play.device === 'evf', `the eye after MENU has ended the wait for the remote: ${y.play.device}`);
  } finally { y.s.close(); }
  const z = await open(`${MODEL}-eye-control`, { goOn: true });
  try {
    z.run(...PAIR, 'wait:500');
    z.play.lab.mutant = 'pairing-unchecked';
    const r = z.s.step('switch:eye=1');
    ok(!r.ok && !page.test(r.error) && z.s.player.phase === 'error', `control: unchecked, the switch ends the session: ${String(r.error).slice(0, 200)}, ${z.s.player.phase}`);
  } finally { z.s.close(); }
});
export const bondKept = attempt(async ({ MODEL, ok }) => {
  const x = await open(`${MODEL}-bond`, { nvram: kept(MODEL) });
  try {
    x.run(...PAIR, 'wait:500', 'ble:pair', 'wait:500', 'menu', 'wait:500', 'power:off');
    x.run('restart', 'wait:3000');
    ok(x.value(PAIRED) === 1 && x.value(ALWAYS) === 2 && x.sent.join() === '14,14,14,1' && x.peer.air?.as === 'accessory', `the start asks for the remote's mode, with the bond: ${x.sent}, ${x.peer.air?.as}`);
    x.run('ble:connect', 'ble:full', 'wait:700', 'ble:up', 'wait:2500');
    ok(x.files() === 'JPG', `a picture by the remote after the restart: ${x.files()}`);
    x.run('SET:MODE_BLE_ALWAYS_OPERATE=0', 'wait:500', 'power:off', 'restart', 'wait:3000');
    ok(x.value(ALWAYS) === 0 && x.sent.length === 0 && !x.peer.air, `control: with 2031 at 0 the start asks for nothing: ${x.sent}`);
  } finally { x.s.close(); }
});
export const phoneAll = attempt(async ({ MODEL, ok }) => {
  const x = await open(`${MODEL}-setup`, { ble: 'phone' });
  try {
    x.run(...SETUP, 'wait:500', 'ble:key:wrong');
    const silent = x.raw(REC.locate, 1);
    x.run('ble:key');
    const early = x.raw(REC.locate, 1);
    x.run('ble:go');
    const mode = [x.raw(REC.locate, 1), x.raw(REC.button, 1)];
    ok(silent === null && early === null && J2(mode) === '[2,2]', `the setup's mode: nothing before "go on", then 2, the wrong mode: ${J2([silent, early, mode])}`);
  } finally { x.s.close(); }
  const y = await open(`${MODEL}-phone`, { ble: 'phone', nvram: kept(`${MODEL}p`) });
  try {
    y.run('SET:MODE_BLE_ALWAYS_OPERATE=1', 'wait:500', 'power:off', 'restart', 'wait:3000');
    ok(y.sent.join() === '1' && y.peer.air?.as === 'phone' && y.peer.air.position, `with 2031 at 1 the start asks for the phone's remote control: ${y.sent}, ${J2(y.peer.air)}`);
    y.run('ble:key:wrong');
    const wrong = y.raw(REC.locate, 1);
    const at = y.run('ble:key', `position:lat=${35 + 41.375 / 60},lon=${-(139 + 30.99999 / 60)}`).position.camera;
    ok(wrong === null && J2(at) === J2({ state: 3, lat: { sign: 1, degrees: 35, minutes: 41, microseconds: 22500000 }, lon: { sign: -1, degrees: 139, minutes: 30, microseconds: 59999400 } }), `a position by the camera's handler: ${J2([wrong, at])}`);
    ok(y.raw(REC.position, 0, packetOf(91, 0)) === 1 && !y.s.player.stand_ins_in_use().includes('S-PHONEPOS'), 'control: 91 degrees is a bad value; S-PHONEPOS is not used');
    y.run('s1:down', 'wait:500', 's2:down', 'wait:1000', 's2:up', 's1:up', 'wait:2000');
    ok(y.files() === 'JPG', `a picture with it: ${y.files()}`);
    const jpg = () => { const p = y.play.camapp.images.at(-1).file.path.split('\\').slice(1).join('/'), v = openVolume((lba, n) => y.play.storage.card.read(lba, n)); return v.data(v.find(p)); };
    // GPSLatitude 35, 41, 22.5: three rationals in the picture's GPS IFD
    const lat = new Uint8Array(new Uint32Array([35, 1, 41, 1, 22500, 1000]).buffer), file = Buffer.from(jpg());
    ok(file.includes(Buffer.from(lat)), 'the picture\'s GPS IFD has the latitude');
    y.run('ble:drop');
    const gone = y.run('ble:key', 'position:search').position.camera.state;
    y.run('ble:drop');
    ok(gone === 2 && y.play.phone_pos.block().state === 0, `the link's end puts the position off: ${gone} ${y.play.phone_pos.block().state}`);
    // the access point at the phone's wish (record 11 with 2), and the way back
    y.run('ble:key', 'ble:wifi', 'wait:3000');
    ok(y.sent.join() === '11,2,12' && y.node.ap?.up && y.peer.air?.position === false, `the phone's wish brings the access point up: ${y.sent}, ${y.node.ap?.up}`);
    y.run('wifi:join', 'ble:key', 'ble:go', 'wait:4000');
    ok(y.sent.join() === '2,12' && y.peer.air?.position === true, `"go on" there brings the remote control back: ${y.sent}, ${J2(y.peer.air)}`);
    ok(y.run('ble:key', 'position:lat=-1,lon=2').position.camera.state === 3, 'and it takes a position (mode 3)');
    ok(y.run('power:off').ok && y.play === null, 'the lever\'s off');
  } finally { y.s.close(); }
});
// the byte the module's signal sets for the sleep to come (E143 0x518f3bd8)
const SIGNAL = { E143: 0x97F005DC, E146: 0x97F0056C, E147: 0x97F0055C };
export const wakeAll = attempt(async ({ MODEL, ok }) => {
  const { A } = await import('../src/fw/model.mjs'), soon = (x) => x.play.lab.call(A(0x5041FD0D), { d0: 1, d1: 1000 }, null, null, 2000000);
  const x = await open(`${MODEL}-wake`, { sleep: 'on' });
  try {
    x.run(...PAIR, 'wait:500', 'ble:pair', 'wait:500', 'menu', 'wait:500', 'ble:connect');
    soon(x);
    x.run('wait:4000');
    const u = x.play.sleep.suspend;
    ok(x.sent.join() === '129' && x.play.sleeping() && x.peer.standby && x.node.isc === null, `the camera sleeps with the module in standby and the A53 off: ${x.sent}, ${x.play.sleeping()}`);
    x.run('wait:2000');
    ok(x.play.sleeping() && u.sleeps.length === 0, 'control: left alone it sleeps on');
    x.run('ble:wake', 'wait:2000');
    ok(!x.play.sleeping() && u.sleeps.length === 1 && u.sleeps[0].answer === 0 && x.sent.join() === '14,14,14,1' && x.peer.air?.as === 'accessory', `the module's line wakes it, and the remote's mode starts again: ${J2(u.sleeps)}, ${x.sent}`);
    x.run('ble:connect', 'ble:full', 'wait:700', 'ble:up', 'wait:2500');
    if (MODEL === 'E143') ok(x.play.lab.sim.u32(0x62b2e1a0) === 1, `the boot service after the wake is the shooting's: ${x.play.lab.sim.u32(0x62b2e1a0)}`);
    ok(x.files() === 'JPG', `a picture after the wake: ${x.files()}`);
    // a press says that the remote is awake (property 15280), and with it awake the camera does not sleep; the remote's
    // own sleep lets it
    soon(x);
    x.run('wait:4000');
    ok(x.value(AWAKE) === 1 && !x.play.sleeping() && !x.sent.includes(129), `with the remote awake the camera stays on: ${x.value(AWAKE)}, ${x.play.sleeping()}, ${x.sent}`);
    x.run('ble:sleep');
    // the signal between the standby and the sleep: noted by the camera, so the sleep ends at its first look
    soon(x);
    for (let n = 0; n < 200 && !x.peer.standby; n++) x.run('wait:20');
    const byte = () => x.play.lab.sim.read(SIGNAL[MODEL], 1)[0], before = [x.play.sleeping(), byte()];
    x.run('ble:wake');
    const after = byte();
    x.run('wait:3000');
    ok(J2(before) === '[false,0]' && after === 1 && !x.play.sleeping(), `the line before the sleep: ${J2([before, after, x.play.sleeping(), u.sleeps])}`);
  } finally { x.s.close(); }
  const y = await open(`${MODEL}-sleepphone`, { ble: 'phone', sleep: 'on', nvram: kept(`${MODEL}s`) });
  try {
    y.run('SET:MODE_BLE_ALWAYS_OPERATE=1', 'wait:500', 'power:off', 'restart', 'wait:3000', 'ble:key');
    soon(y);
    y.run('wait:4000');
    ok(y.sent.join() === '2' && y.play.sleeping() && !y.peer.air && !y.peer.standby, `control: with the phone chosen the sleep ends Bluetooth: ${y.sent}, ${y.play.sleeping()}`);
    const no = y.s.step('ble:wake');
    ok(!no.ok && /a phone does not wake/.test(no.error), `and a phone wakes nothing: ${no.error}`);
  } finally { y.s.close(); }
});
export const controls = attempt(async ({ MODEL, ok }) => {
  const x = await open(`${MODEL}-permit`);
  try {
    x.run(...PAIR, 'wait:500');
    const peer = x.peer;                                     // (the failed step closes the session)
    x.play.lab.mutant = 'no-wifipermit';
    const r = x.s.step('ble:pair');
    ok(!r.ok && /did not switch to its remote's mode/.test(r.error) && peer.starts === 1, `control: without A-WIFIPERMIT no switch: ${r.error}, ${peer.starts}`);
  } finally { x.s.close(); }
  const y = await open(`${MODEL}-order`);
  try {
    y.run(...PAIR, 'wait:500');
    const p = y.peer, parts = p.keys.parts;
    p.record(REC.open);
    p.record(REC.bond, 0, Uint8Array.of(4, ...p.keys.address));
    for (const [type, b] of parts) p.record(REC.bond, 0, Uint8Array.of(type, ...b));
    if (p.version) p.record(REC.version, 1, Uint8Array.of(1, 0, 0, 0));
    y.run('wait:4000', 'menu', 'wait:500');
    ok(p.air?.as === 'accessory' && /^part 1 /.test(p.strange()) && /part 1 of the camera's bond/.test(thrown(() => p.connect())), `control: the address first ends the pairing without the parts: ${p.air?.as}, ${p.strange()}`);
    p.link = 'up';
    ok(y.raw(REC.button, 1) === null, 'control: without the link\'s record a button has no result');
  } finally { y.s.close(); }
  if (MODEL !== 'E147') return;
  const z = await open(`${MODEL}-version`);
  try {
    z.run(...PAIR, 'wait:500');
    z.peer.version = false; z.peer.pair();
    z.run('wait:3000');
    ok(z.value(PAIRED) === 0 && !z.sent.includes(12), `control: without the version's record the pairing fails: ${z.value(PAIRED)}, ${z.sent}`);
  } finally { z.s.close(); }
});
const ALL = { blepeerUnits, shutterAll, pageEye, bondKept, phoneAll, wakeAll, controls };
// every session (the units have a place of their own)
export async function blePeer() {
  const out = { checks: 0, bad: [] };
  for (const [n, f] of Object.entries(ALL)) { if (n === 'blepeerUnits') continue; const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const names = process.argv.slice(2), unknown = names.filter((n) => !Object.hasOwn(ALL, n));
  if (unknown.length) { console.error(`no test ${unknown.join(', ')} (${Object.keys(ALL).join(', ')})`); process.exit(2); }
  let failed = 0;
  for (const n of names.length ? names : Object.keys(ALL)) {
    const r = await ALL[n]();
    console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
