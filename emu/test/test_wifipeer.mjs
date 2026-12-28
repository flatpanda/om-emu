#!/usr/bin/env node
// S-WIFIPEER, a station of the lab's on the camera's own access point (--wifi native: src/lab/wifipeer.mjs,
// src/lab/memblock.mjs, src/lab/ptpview.mjs RemoteView; docs/hle-gaps/4.10.md 4.10.20), sessions with no kept state on
// the process's model (bin/test.mjs: E143 here, E146 and E147 in children):
//   wifipeerUnits  (firmware-free) the shared pool's allocator by a second reading of its structure, over 3000 random
//                  allocations and frees; the requests refused before they are sent and those let through; the
//                  station's order; the limits of a relay that takes nothing and of an answer that does not come; the
//                  relay's refusal on port 13 told to the station; the live view's datagrams joined, and broken ones
//   rulesRead      the rules of src/fw/facts-wireless.mjs on the body's image, and that they refuse none and two
//   remoteAll      one session: the join, what the relay answers, play to rec, properties, the live view's stream, AF,
//                  the shots of each take mode, a movie, play again with the list and a thumbnail against the card, a leave
//                  and a second join, the power's end; each with the events that reach the application
//   syncControl    control: the wireless tasks' synchronous sends swallowed, as S-MODACK did: no property buffer, two
//                  properties of the list, no stream behind a 200
//   heldControl    control: port 2's answer held back: one picture, none of the next stream either until it comes
//   remoteControl  control: no REMOTE_ADDR gives the stream no destination; a socket that cannot be bound is a 200 with
//                  no picture
//   refusedNext    an unknown CGI is 520/1001, the next request is refused on port 13 (its word is the last one's), and
//                  the answer that comes all the same ends the session by name; the same for a wrong method with a body,
//                  and for a refused take, whose answer comes with the next request in flight or after a leave
//   leftBody       a body that no handler took is the next request's (X), with the camera's own answers
//   resizeWall     get_resizeimg ends the session at CPU 1's memory window, which is not modelled
//   node emu/test/test_wifipeer.mjs [NAME ...]   (OM_EMU_MODEL=E146 or E147 for those; exit 1 on a failure)
import path from 'node:path';
import fs from 'node:fs';
import { Memblock } from '../src/lab/memblock.mjs';
import { A53Isc, CGI_BUF } from '../src/lab/a53isc.mjs';
import { ACK_NS, ANSWER_NS, REMOTE_CGIS, StreamReceiver, TAKE_NS, WifiPeer, extensionItems, requestRefusal } from '../src/lab/wifipeer.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const WIFIPEER_BODIES = ['E146', 'E147'];
const latin1 = (b) => Buffer.from(b).toString('latin1'), J2 = JSON.stringify;
const thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };

// ---- without firmware
// The pool read from its bytes as the camera's attach and its allocator take it (0x50aa57fc, 0x50aa5789), written apart
// from src/lab/memblock.mjs: the free runs along the list, the allocated blocks, and what is inconsistent
function poolState(v, live) {
  const u16 = (o) => v.getUint16(o, true), n = u16(2), bm = 8 + 4 * n, len = u16(4), bad = [];
  const bit = (at, i) => v.getUint8(at + (i >> 3)) >> (i & 7) & 1;
  const length = (i) => (bit(bm + len, i) ? 1 : u16(8 + 4 * (i + 1)));
  const free = [], seen = new Set();
  for (let i = u16(10), from = 0; i !== 0; from = i, i = u16(10 + 4 * i)) {
    if (seen.has(i) || i >= n) { bad.push(`the list goes to ${i} again`); break; }
    seen.add(i);
    if (u16(8 + 4 * i) !== from) bad.push(`block ${i}'s previous link`);
    const l = length(i);
    if (l > 1 && u16(8 + 4 * (i + l - 1)) !== l) bad.push(`free run ${i}: its last block's length`);
    if (free.length && free.at(-1)[1] > l) bad.push(`free run ${i} of ${l} behind one of ${free.at(-1)[1]}`);
    for (let b = i; b < i + l; b++) if (bit(bm, b)) bad.push(`block ${b} is free and allocated`);
    free.push([i, l]);
  }
  const used = new Set();
  for (const { block, nblocks } of live) {
    if (length(block) !== nblocks || (nblocks > 1 && u16(8 + 4 * (block + nblocks - 1)) !== nblocks)) bad.push(`allocated run ${block}: its length`);
    for (let b = block; b < block + nblocks; b++) { if (!bit(bm, b) || used.has(b)) bad.push(`allocated block ${b}`); used.add(b); }
  }
  for (let b = 0; b < n; b++) if (bit(bm, b) && !used.has(b)) bad.push(`block ${b} is allocated for nobody`);
  const ends = new Set(free.map(([i, l]) => i + l));
  if (free.some(([i]) => ends.has(i))) bad.push('two free runs side by side');
  if (free.reduce((s, [, l]) => s + l, 0) + used.size !== n - 1) bad.push('blocks lost');
  return { free, bad };
}
function memblockUnits(ok) {
  const mem = new DataView(new ArrayBuffer(0x20000)), m = { getU16: (a) => mem.getUint16(a, true), setU16: (a, x) => mem.setUint16(a, x, true), getU32: (a) => mem.getUint32(a, true), setU32: (a, x) => mem.setUint32(a, x, true) };
  const p = new Memblock(m, 0), meta = p.init(0x20000);
  let seed = 7;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 16) % n; };
  const live = [], bad = [];
  let none = 0;
  for (let k = 0; k < 3000 && !bad.length; k++) {
    if (live.length && rnd(2)) { const [h] = live.splice(rnd(live.length), 1); if (!p.free(h.block, h.nblocks)) bad.push(`free ${h.block}`); }
    else {
      const need = 1 + rnd(9), fits = poolState(mem, live).free.filter(([, l]) => l >= need), h = p.alloc(need * 4096 - rnd(4095));
      if (h === null) { none++; if (fits.length) bad.push(`no ${need} blocks where ${J2(fits)} are free`); }
      else if (h.nblocks !== need || h.block !== fits[0]?.[0]) bad.push(`${need} blocks at ${J2(h)}, the first run that fits is ${J2(fits[0])}`); else live.push(h);
    }
    bad.push(...poolState(mem, live).bad);
  }
  for (const h of live.splice(0)) p.free(h.block, h.nblocks);
  const end = poolState(mem, []);
  ok(meta === 1 && !bad.length && none > 0 && !end.bad.length && J2(end.free) === '[[1,31]]', `the pool's allocator: ${J2([meta, bad.slice(0, 3), none, end])}`);
  const h = p.alloc(4 * 4096), no = [p.free(h.block, 3), p.free(h.block + 2, 2), p.free(0, 1), p.free(20, 4)];
  mem.setUint16(8 + 4 * (h.block + 1), 9, true);                       // control: a wrong length is seen by the second reading
  ok(no.every((x) => x === false) && poolState(mem, [h]).bad.length > 0, `runs that are not allocated are not freed: ${J2(no)}`);
}
function refusalUnits(ok) {
  const get = (uri) => requestRefusal('GET', uri, null), post = (uri, n) => requestRefusal('POST', uri, n === null ? null : new Uint8Array(n));
  const five = '/exec_takemisc.cgi?a=1&b=2&c=3&d=4&e=5', long = `/x.cgi?${'a'.repeat(1016)}`;
  const refused = [get('/get_caminfo'), get(`/${'a'.repeat(255)}.cgi`), get('/get_imglist.cgi?DIR=%2'), get('/get_imglist.cgi?DIR=%c3'), get('/get_imglist.cgi?DIR=%G0'), get(`${five}&f=6`), get(`${long}a`),
    get('get_caminfo.cgi'), get('/a b.cgi'), requestRefusal('PUT', '/x.cgi', null), post('/set_camprop.cgi?com=set', 0), post('/set_camprop.cgi?com=set', null), post('/OLYSetConnectPCInfo.cgi', 1025)];
  const sent = [get('/get_caminfo.cgi'), get('/nosuch.cgi'), get('/get_imglist.cgi?DIR=%2FDCIM'), get('/get_imglist.cgi?DIR=/%C3%9f'), get(five), get('/get_imglist.cgi?a&b&c&d&e&f'), get(long), get(`/${'a'.repeat(254)}.cgi`),
    get('/switch_cammode.cgi?lvqty=0640x0480&mode=rec'), post('/OLYSetConnectPCInfo.cgi', 1024), post('/get_caminfo.cgi', 1)];
  ok(refused.every((x) => typeof x === 'string') && sent.every((x) => x === null) && REMOTE_CGIS.length === 10, `the requests refused before they are sent: ${J2(refused.map((x) => x !== null))}, ${J2(sent)}`);
}
// a station with the access point up, its events, and a relay that keeps the request it is given
function station() {
  const x = { t: 0, events: [], relayed: null };
  x.peer = new WifiPeer({ now: () => x.t, note: () => {}, send: (code, data) => x.events.push([code, [...data]]) });
  x.peer.ap = { up: false, stations: 0, config: { ssid: 'NET', addr: [192, 168, 0, 10, 255, 255, 255, 0] } };
  x.start = () => x.peer.start((req, done, refused) => { x.relayed = { req, done, refused }; });
  return x;
}
function stationUnits(ok) {
  const x = station(), { peer: p } = x, no = [];
  const refuse = (fn, re) => no.push(re.test(thrown(fn) ?? 'let through'));
  refuse(() => p.join(), /no access point is up/);
  p.ap.up = true;
  for (const ip of ['192.168.0', '192.168.0.256', '192.168.0.255', '192.168.00.11']) refuse(() => p.join(ip), /is no station's address/);
  refuse(() => p.join('192.168.0.10'), /the camera's own/);
  refuse(() => p.join('192.168.1.11'), /outside the access point's net/);
  refuse(() => p.leave(), /no station has joined/);
  refuse(() => p.request('GET', '/get_caminfo.cgi'), /no station has joined/);
  p.join();
  refuse(() => p.join(), /has joined already/);
  refuse(() => p.request('GET', '/get_caminfo'), /no "\.cgi"/);
  p.request('GET', '/get_caminfo.cgi');
  refuse(() => p.request('GET', '/get_caminfo.cgi'), /has no answer yet/);
  refuse(() => p.leave(), /has no answer yet/);
  x.start(); x.t = 2e6;
  x.relayed.done({ slot: 0, data: Buffer.from('HTTP/1.1 520 Vendor Internal Error\r\nContent-Type: text/xml\r\n\r\n<errorcode>1004</errorcode>') });
  const { status, error, ns, head } = p.result;
  p.leave();
  refuse(() => p.request('GET', '/get_caminfo.cgi'), /no station has joined/);
  ok(no.every(Boolean) && J2(x.events) === J2([[0x4002, [1, 0, 0, 0]], [0x4003, [0, 0, 0, 0]]]) && x.relayed.req.remote === '192.168.0.11' && J2([status, error, ns, head, p.ap.stations]) === '[520,1004,2000000,["Content-Type: text/xml"],0]',
    `the station's order: ${J2([no, x.events, x.relayed.req, p.result])}`);
  // the limits: a relay that never takes the block, an answer that never comes, the self-timer's
  const late = (uri, state, t) => { const y = station(); y.peer.ap.up = true; y.peer.join(); y.peer.request('GET', uri); y.start(); const c = { state, sent: 0, got: [] }; y.peer.watch(c); y.t = t; return thrown(() => y.peer.watch(c)); };
  const lim = [late('/get_caminfo.cgi', 'ack', ACK_NS), late('/get_caminfo.cgi', 'ack', ACK_NS + 1), late('/get_caminfo.cgi', 'chunk', ANSWER_NS), late('/get_caminfo.cgi', 'chunk', ANSWER_NS + 1),
    late('/exec_takemotion.cgi?com=starttake', 'chunk', TAKE_NS), late('/exec_takemotion.cgi?com=starttake', 'chunk', TAKE_NS + 1)];
  ok(lim[0] === null && /did not take the request's block in 5 s/.test(lim[1]) && lim[2] === null && /no answer in 220 s/.test(lim[3]) && lim[4] === null && /no answer in 2150 s/.test(lim[5]), `the limits: ${J2(lim)}`);
}
// isc_cgi's relay against an MN that never answers port 12, and one that refuses the block on port 13
function relayUnits(ok) {
  const out = [], frees = [], mem = { read: (a, n) => new Uint8Array(n), write: () => {} };
  const isc = new A53Isc({ send: (node, port, b) => out.push([node, port, b.length]), mem, pool: { alloc: (size) => ({ block: 1, nblocks: 4, size, addr: 0x63fe1000 }), free: (h) => frees.push(h.block), at: () => 0x63fe1000 } });
  const y = station(); y.peer.ap.up = true; y.peer.join(); y.peer.request('GET', '/get_caminfo.cgi');
  const waits = y.peer.waiting();
  y.peer.start((req, done, refused) => isc.cgiRequest(req, done, refused));
  y.peer.watch(isc.cgi); y.t = 6e9;
  const silent = thrown(() => y.peer.watch(isc.cgi)), state = isc.cgi.state;
  isc.receive(16, new Uint8Array(32));
  const no = new Uint8Array(32); no[4] = 1;
  isc.receive(13, no);
  const after = thrown(() => isc.receive(12, new Uint8Array(32)));
  ok(waits && !y.peer.waiting() && /did not take/.test(silent) && state === 'ack' && J2(out) === '[[1,12,32],[1,11,16]]' && y.peer.result?.refused === 1 && y.peer.asked === null && J2(frees) === '[1]' && isc.cgi === null
    && /no request in flight: the MN answers a request that it refused on port 13/.test(after), `a relay that is silent, and one that refuses: ${J2([waits, silent, state, out, y.peer.result, frees, after])}`);
}
// a refused request's answer that comes while the next request is in flight, before and after that one's port 13: it is
// not the next one's. Control: with no refusal before it the same record is the request's own
function lateUnits(ok) {
  const run = (refuse, accepted) => {
    const isc = new A53Isc({ send: () => {}, mem: { read: (a, n) => new Uint8Array(n), write: () => {} }, pool: { alloc: (size) => ({ block: 1, nblocks: 4, size, addr: 0x63fe1000 }), free: () => {}, at: () => 0x63fe1000 } });
    const told = [], ask = (uri) => isc.cgiRequest({ method: 'GET', uri, remote: '192.168.0.11' }, () => told.push(`${uri} answered`), (code) => told.push(`${uri} ${code}`));
    const word = (x) => { const b = new Uint8Array(32); b[4] = x; isc.receive(16, new Uint8Array(32)); isc.receive(13, b); };
    if (refuse) { ask('/a.cgi'); word(1); }
    ask('/b.cgi');
    if (accepted) word(0); else isc.receive(16, new Uint8Array(32));
    const handle = new Uint8Array(32); handle[0] = 1;
    return [thrown(() => isc.receive(12, handle)), isc.cgi.state, told];
  };
  const late = [run(true, true), run(true, false)], own = [run(false, true), run(false, false)];
  ok(late.every(([stop, , told]) => /with \/b\.cgi in flight: the MN answers a request that it refused on port 13 \(\/a\.cgi\)/.test(stop) && J2(told) === '["/a.cgi 1"]') && J2(own) === '[[null,"data",[]],[null,"accepted",[]]]',
    `a refused request's answer with the next one in flight: ${J2([late, own])}`);
}
// an answer on port 12 before port 13's word waits for it
function earlyUnits(ok) {
  const run = (word) => {
    const out = [], isc = new A53Isc({ send: (node, port) => out.push(port), mem: { read: (a, n) => new Uint8Array(n), write: () => {} }, pool: { alloc: (size) => ({ block: 1, nblocks: 4, size, addr: 0x63fe1000 }), free: () => {}, at: () => 0x63fe1000 } });
    let refused = null;
    isc.cgiRequest({ method: 'POST', uri: '/x.cgi', body: Uint8Array.of(1), remote: '192.168.0.11' }, () => {}, (code) => { refused = code; });
    const handle = new Uint8Array(32), said = new Uint8Array(32); handle[0] = 1; said[4] = word;
    isc.receive(16, new Uint8Array(32)); isc.receive(12, handle);
    const before = [isc.cgi.state, [...out]], stop = thrown(() => isc.receive(13, said));
    return [before, stop !== null, isc.cgi?.state ?? null, out, refused];
  };
  const both = [run(0), run(1)];
  ok(J2(both) === J2([[['accepted', [12, 11]], false, 'data', [12, 11, 16], null], [['accepted', [12, 11]], true, null, [12, 11], 1]]), `an early answer: ${J2(both)}`);
}
const datagram = (seq, { ext = null, last = false, body = [] }) => { const g = Buffer.concat([Buffer.from([ext ? 0x90 : 0x80, last ? 0xe0 : 0x60, seq >> 8, seq & 255, 0, 0, 0, 9, 0, 0, 0, 0]), ext ?? Buffer.alloc(0), Buffer.from(body)]); return new Uint8Array(g); };
const extension = (...items) => { const w = items.flatMap(([id, v]) => [id << 16 | v.length, ...v]), b = Buffer.alloc(4 + 4 * w.length); b.writeUInt16BE(1, 0); b.writeUInt16BE(w.length, 2); w.forEach((x, k) => b.writeUInt32BE(x >>> 0, 4 + 4 * k)); return b; };
function streamUnits(ok) {
  const r = new StreamReceiver(), e = extension([1, [5]], [26, [640, 480, 0, 0, 0, 0]]);
  r.take(datagram(0xffff, { ext: e, body: [1, 2] })); r.take(datagram(0, { body: [3, 4] })); r.take(datagram(1, { body: [5], last: true }));
  const one = r.last;
  ok(J2([...one.jpeg]) === '[1,2,3,4,5]' && J2(one.items) === J2({ 1: [5], 26: [640, 480, 0, 0, 0, 0] }) && one.stamp === 9 && J2(one.sizes) === '[54,14,13]' && r.broken.length === 0, `a picture of three datagrams: ${J2([one, r.broken])}`);
  r.take(datagram(3, { body: [1] })); r.take(datagram(4, { ext: e, body: [1] })); r.take(datagram(5, { ext: e, body: [1], last: true }));
  ok(r.pictures === 1 && r.broken.length === 4 && /3 after 1/.test(r.broken[0]) && /of no picture/.test(r.broken[1]) && /without its marker/.test(r.broken[2]) && /of 1 bytes whose item 1 says 5/.test(r.broken[3]), `control: datagrams lost: ${J2(r.broken)}`);
  const cut = [extension([1, [5]]).subarray(0, 8), Buffer.from([0, 2, 0, 0]), extension([1, [5]], [1, [6]])].map((b) => thrown(() => extensionItems(new Uint8Array(b))));
  ok(cut.every(Boolean), `an extension that does not add up is refused: ${J2(cut)}`);
}
export function wifipeerUnits() {
  const bad = [], r = { checks: 0, bad }, ok = (cond, what) => { r.checks++; if (!cond) bad.push(what); };
  for (const f of [memblockUnits, refusalUnits, stationUnits, relayUnits, lateUnits, earlyUnits, streamUnits]) f(ok);
  ok(CGI_BUF === 0x4000, `isc_cgi's buffer: ${CGI_BUF}`);
  return r;
}

// ---- in a session
const SETUP = ['menu', 'right', 'right', 'right', 'down', 'down', 'down', 'ok', 'ok', 'ok', 'ok', 'wait:500'];
async function open(name, { mutant = null, scene = 'chart' } = {}) {
  const { MODEL } = await import('../src/fw/model.mjs'), { openSession } = await import('../host/session.mjs');
  const { remotePost } = await import('../src/fw/facts-wireless.mjs'), { runtime } = await import('../src/lab/hle.mjs');
  const dir = path.join(J, 'out/test-wifipeer', `${MODEL}-${name}-${process.pid}`);
  fs.mkdirSync(dir, { recursive: true });
  const s = await openSession({ settle: 450, nvram: 'off', wifi: 'native', out: dir, say: () => {} });
  if (s.failed) throw new Error(`${MODEL} ${name}: the session's start: ${s.failed.message}`);
  const play = s.player.session, w = play.camapp.wifi_native, events = [], { F } = w.view;
  if (mutant) play.lab.mutant = mutant;
  play.cpu1.add_stops([[runtime(remotePost(play.lab.image)), 'watch', (api) => { events.push((api.R[0] & 0xff).toString(16).padStart(2, '0')); return 'step'; }]]);
  const bad = [], r = { checks: 0, bad }, ok = (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const go = (...tokens) => { let rec = null; for (const t of tokens) { rec = s.step(t); if (!rec.ok) throw new Error(`${MODEL} ${name}: ${t}: ${String(rec.error).slice(0, 600)}`); } return rec; };
  const u16 = (a) => w.view.u16(a), sim = play.lab.sim;
  // a request: [status, error, the events posted meanwhile], and the answer
  const ask = (token) => { events.length = 0; const rec = go(token), a = { ...w.node.peer.result, body: w.node.peer.result.body ?? new Uint8Array(0) }; return { ...a, rec, ev: events.join(' '), says: `${a.status}${a.error ? `/${a.error}` : ''}`, text: latin1(a.body) }; };
  const get = (what) => ask(`wifi:get:/${what}`);
  const set = (prop, value) => { fs.writeFileSync(path.join(dir, 'body.xml'), `<?xml version="1.0"?><set><value>${value}</value></set>`); return ask(`wifi:post:/set_camprop.cgi?com=set&propname=${prop}=body.xml`); };
  const until = (what, pred, ms = 6000) => { for (let t = 0; t < ms; t += 50) { if (pred()) return true; go('wait:50'); } throw new Error(`${MODEL} ${name}: ${what}: not in ${ms} ms`); };
  // the relay's words beside the size's (E143 0xa320be98, 0xa320beac, 0xa320beb0, 0xa320bef0; the family has one
  // layout, X)
  const words = { mode: () => u16(F.size - 0x10), on: () => u16(F.on), take: () => u16(F.size + 4), motion: () => u16(F.size + 8), props: () => sim.u32(F.size + 0x48) >>> 0 };
  // the card's folders by the independent reader
  const { openVolume } = await import('../refs/volume.mjs');
  const files = () => { const card = play.storage.card, v = openVolume((lba, n) => card.read(lba, n)), dcim = v.find('DCIM'); return (dcim ? v.list(dcim) : []).filter((e) => e.dir && /^1\d\d/.test(e.name)).flatMap((d) => v.list(d).filter((e) => !e.dir && e.size > 0).map((e) => ({ ...e, folder: d.name, data: () => v.data(e) }))); };
  go(`scene:preset=${scene}`);
  return { MODEL, s, play, w, F, peer: w.node.peer, ok, r, go, get, set, until, words, files, u16, sim, dir };
}
const LV = 'exec_takemisc.cgi?com=startliveview&port=5555', REC = 'switch_cammode.cgi?mode=rec&lvqty=0640x0480', MOTION = 'exec_takemotion.cgi?com=';

export async function remoteAll() {
  const T = await open('all'), { MODEL, s, play, w, F, peer, ok, r, go, get, set, until, words, files, u16, sim, dir } = T;
  const { decodeJpeg } = await import('../refs/jpeg.mjs'), { readExif } = await import('../refs/exif.mjs');
  try {
    const early = thrown(() => peer.join());
    const props0 = words.props();
    play.set_group(10, [2, 0]); play.settle('the picture quality');        // (another than the shots', for the pictures left)
    go(...SETUP);
    const none = thrown(() => peer.request('GET', '/get_caminfo.cgi')), runs = J2(w.node.blocks().runs()), named = s.summary().stand_ins;
    ok(/no access point is up/.test(early) && /no station has joined/.test(none) && !named.includes('S-WIFIPEER') && !named.includes('S-HOSTVIEW'), `nothing of the station before a join: ${J2([early, none])}`);
    ok(props0 === 0 && words.props() !== 0, `the access point's start makes the property buffer: the wireless tasks' synchronous sends run (${props0}, ${words.props()})`);
    // the manager's state and stations and the relay's buffer (E143 0xa33ebf3c, 0xa33eed74, 0xa33ebc90)
    const link = () => (MODEL === 'E143' ? [sim.u32(0xa33ebf3c) & 0xffff, sim.u32(0xa33eed74) & 0xffff, sim.u32(0xa33ebc90) >>> 0 !== 0] : null);
    const l0 = link(), sta0 = w.node.ap.command(0x67, new Uint8Array(0)).data[0], join = go('wifi:join'), l1 = link(), sta1 = w.node.ap.command(0x67, new Uint8Array(0)).data[0];
    ok(join.wifi.station === '192.168.0.11' && sta0 === 0 && sta1 === 1 && (l0 === null || (l0[1] === 0 && l0[2] === false && J2(l1) === '[5,1,true]')), `the join: ${J2([join.wifi, l0, l1, sta0, sta1])}`);

    const cm = get('get_connectmode.cgi'), ci = get('get_caminfo.cgi'), cl = get('get_commandlist.cgi');
    ok(cm.says === '200' && /<connectmode>private</.test(cm.text) && ci.says === '200' && /<model>OM-/.test(ci.text) && cl.says === '200' && /switch_cammode/.test(cl.text) && cl.head.includes(`Content-Length: ${cl.body.length}`),
      `what the camera is: ${J2([cm.text, ci.text.slice(0, 80), cl.head, cl.body.length])}`);
    const order = get('switch_cammode.cgi?lvqty=0640x0480&mode=rec'), cc0 = get('get_mcon.cgi?mode=CC1');
    ok(order.says === '520/1004' && order.ev === '' && cc0.says === '520/1004' && words.mode() === 0, `parameters by their place, and the remote control's own only in rec: ${J2([order.says, order.ev, cc0.says])}`);

    // play to rec
    const rec = get(REC);
    ok(rec.says === '200' && rec.ev === '12 01 15 12 12' && words.mode() === 1 && u16(F.size) === 1, `play to rec: ${J2([rec.says, rec.ev, words.mode(), u16(F.size)])}`);
    const list = get('get_camprop.cgi?com=desc&propname=desclist'), n = (list.text.match(/<desc>/g) ?? []).length;
    const iso0 = play.lab.get(6), iso = set('isospeedvalue', '400'), iso1 = get('get_camprop.cgi?com=get&propname=isospeedvalue');
    ok(list.says === '200' && n >= 18 && iso.says === '200' && iso.ev.startsWith('11') && /<value>400</.test(iso1.text) && play.lab.get(6) !== iso0, `the properties: ${n} of the list, the ISO ${iso0} to ${play.lab.get(6)} (${iso.says} ${iso.ev} ${iso1.text})`);
    const blind = get(`${MOTION}starttake`), cc = get('get_mcon.cgi?mode=CC1');
    ok(blind.says === '520/1004' && blind.ev === '' && cc.says === '200' && parseInt(/<value>([0-9A-Fa-f]{8})</.exec(cc.text)?.[1], 16) === play.lab.get(3265) >>> 0, `no take without the live view; setting 3265 by its number: ${J2([blind.says, cc.text])}`);

    // the stream
    const lv = get(LV), v1 = go('wifi:frame:a.jpg').wifi, sent = w.view.jpeg, a = new Uint8Array(fs.readFileSync(path.join(dir, 'a.jpg'))), pic = decodeJpeg(a);
    ok(lv.says === '200' && lv.ev.endsWith('03') && /<funcid name="framesize"\/>/.test(lv.text) && peer.stream.ip === 0xc0a8000b && peer.stream.port === 5555 && words.on() === 1 && u16(F.open) === 1,
      `the stream goes to the station that asked: ${J2([lv.says, lv.ev, peer.stream, words.on()])}`);
    const same = Buffer.compare(Buffer.from(a), Buffer.from(sent)) === 0;
    ok(same && pic.width === 640 && pic.height === 480 && v1.items[1][0] === a.length && J2(v1.items[26]) === '[640,480,0,0,0,0]' && v1.items[28][0] === 400 && v1.items[14] && peer.receiver.broken.length === 0,
      `its picture, whole, with its items: ${J2([same, pic.width, pic.height, v1, peer.receiver.broken])}`);
    ok(J2(peer.receiver.last.sizes.slice(1, -1).map((x) => x === 1472)) === J2(peer.receiver.last.sizes.slice(1, -1).map(() => true)) && peer.receiver.last.sizes.length > 2, `its datagrams: ${J2(peer.receiver.last.sizes)}`);

    // AF, a still, the review picture
    const n0 = files().length, af = get(`${MOTION}assignafframe&point=0400x0200`), m1 = words.motion(), shot = get(`${MOTION}starttake`), n1 = files().length;
    ok(af.says === '200' && af.ev === '06' && m1 === 1 && /<affocus>ok<.*<afframepoint>\d{4}x\d{4}</.test(af.text), `AF at a point: ${J2([af.says, af.ev, m1, af.text])}`);
    ok(shot.says === '200' && shot.ev === '05' && /<take>ok</.test(shot.text) && n1 === n0 + 1 && /\.JPG$/.test(files().at(-1).name), `a still: ${J2([shot.says, shot.ev, shot.text, n0, n1])}`);
    const review = get('exec_takemisc.cgi?com=getrecview'), rv = decodeJpeg(review.body), v2 = go('wifi:frame:b.jpg').wifi;
    ok(review.says === '200' && review.head.includes('Content-Type: image/jpeg') && rv.width > 0 && v2.items[2][3] > 0 && v1.items[2][3] === 0, `the review picture, and the AF frame in the stream's items: ${J2([review.head, rv.width, v1.items[2], v2.items[2]])}`);
    const rel = get(`${MOTION}releaseafframe`), lens = get('exec_takemisc.cgi?com=checklens'), zoom = get('exec_takemisc.cgi?com=ctrlzoom&move=widemove'), stop = get('exec_takemisc.cgi?com=ctrlzoom&move=off');
    ok(rel.ev === '07' && words.motion() === 0 && /<lensmount>ok</.test(lens.text) && zoom.says === '520/1004' && zoom.ev === '1a' && stop.ev === '1d', `the AF point let go, the lens, no power zoom: ${J2([rel.ev, lens.text, zoom.says, zoom.ev, stop.says, stop.ev])}`);

    // the relay's own take mode, then the camera's, with the shots of each
    const modes = ['normal', 'continuous', 'selftimer', 'livebulb', 'livetime', 'movie'].map((x) => { const a2 = get(`set_takemode.cgi?takemode=${x}`); return `${a2.says}${a2.ev} ${words.take()}`; }), wrong = get('set_takemode.cgi?takemode=x');
    get('set_takemode.cgi?takemode=normal');
    const empty = get(`${MOTION}stoptake`);
    ok(J2(modes) === J2(['200 0', '200 1', '200 2', '200 3', '200 3', '200 4']) && wrong.says === '520/1004' && empty.says === '200' && empty.body.length === 0 && empty.ev === '', `the relay's take modes, and a command without a function: ${J2([modes, wrong.says, empty.says, empty.body.length, empty.ev])}`);
    set('drivemode', 'continuous');
    const c0 = files().length, cs = get(`${MOTION}starttake`), c3 = words.motion();
    until('two pictures of the burst', () => files().length >= c0 + 2);
    const ce = get(`${MOTION}stoptake`);
    until('the burst\'s end', () => words.motion() === 0);
    ok(cs.says === '200' && cs.ev === '0f' && c3 === 3 && ce.ev === '10' && words.take() === 1, `continuous shooting: ${J2([cs.says, cs.ev, c3, ce.ev, words.take(), files().length - c0])}`);
    set('drivemode', 'selftimer');
    const t0 = files().length, tr = get(`${MOTION}takeready`), t2 = words.motion(), ts = get(`${MOTION}starttake`);
    until('the self-timer\'s picture', () => files().length === t0 + 1);
    ok(tr.ev === '08' && t2 === 2 && ts.ev === '0a' && /<take>ok</.test(ts.text), `the self-timer: ${J2([tr.ev, t2, ts.ev, ts.text, ts.ns / 1e9])}`);
    // in M the exposure is the one the properties name: 1/N s is {1, N}, the F number times 10 (in P the items have the
    // camera's own choice and the properties the settings)
    set('drivemode', 'normal'); set('takemode', 'M'); set('shutspeedvalue', '100'); set('focalvalue', '8.0');
    const said = (p) => /<value>([^<]*)</.exec(get(`get_camprop.cgi?com=get&propname=${p}`).text)?.[1], tv = said('shutspeedvalue'), fv = said('focalvalue'), now = () => peer.receiver.last.items;
    until('the exposure in the stream', () => now()[8][2] === ((1 << 16) | 100) && now()[9][2] === 80);
    ok(tv === '100' && fv === '8.0', `the exposure set in M: ${J2([tv, now()[8], fv, now()[9]])}`);
    set('takemode', 'B');
    const b0 = files().length, bulb = play.lab.get(4) | 0, bs = get(`${MOTION}starttake`), b3 = words.motion();
    go('wait:1000');
    const be = get(`${MOTION}stoptake`);
    until('the bulb\'s picture', () => files().length === b0 + 1 && words.motion() === 0);
    ok(bulb < 0 && bs.ev === '0d' && b3 === 3 && be.ev === '0e', `a bulb exposure: ${J2([bulb, bs.ev, b3, be.ev])}`);
    set('takemode', 'P');
    const mv = get(`${MOTION}startmovietake`), m3 = words.motion(), v3 = (go('wait:1500'), go('wifi:frame:c.jpg').wifi), me = get(`${MOTION}stopmovietake`);
    until('the movie\'s file', () => files().some((e) => /\.MOV$/.test(e.name)));
    ok(mv.says === '200' && mv.ev === '2d' && m3 === 3 && me.says === '200' && me.ev === '2e' && v3.items[19], `a movie: ${J2([mv.says, mv.ev, m3, me.says, me.ev, v3.items])}`);

    // the pictures left, made new with every 30th picture: more than at the stream's start, whose picture quality took
    // more room (X: 551 and 803 on E143). The files' own bytes do not show in it: the lab's stills and this movie are
    // less than one picture's room together
    until('the pictures left at the shots\' quality', () => peer.receiver.last.items[5][0] > v1.items[5][0]);

    // the shutter mode cannot be entered, and closes the stream; play again
    const sh = get('switch_cammode.cgi?mode=shutter');
    ok(sh.says === '520/3001' && sh.ev === '' && !peer.stream.open && u16(F.open) === 0, `the shutter mode is refused and the stream closed: ${J2([sh.says, sh.ev, peer.stream])}`);
    get(LV);
    get(`${MOTION}assignafframe&point=0320x0240`);
    const back = get('switch_cammode.cgi?mode=play');
    ok(back.says === '200' && back.ev === '02 07' && words.mode() === 0 && !peer.stream.open, `play with an AF point held: ${J2([back.says, back.ev, words.mode()])}`);
    const all = files(), folder = all[0].folder, imgs = get(`get_imglist.cgi?DIR=/DCIM/${folder}`), want = ['VER_100', ...all.map((e) => `/DCIM/${folder},${e.name},${e.size},${e.attr & ~0x20},${e.date},${e.time}`)];
    const got = imgs.text.trim().split('\r\n').map((l) => l.replace(/^((?:[^,]*,){3})(\d+)/, (_, h, x) => h + (Number(x) & ~0x20)));
    ok(imgs.says === '200' && J2(got) === J2(want) && all.length >= 6, `the list of the folder is the card's: ${J2([got, want])}`);
    const jpg = all.find((e) => /JPG$/.test(e.name)), file = jpg.data(), ifd1 = readExif(file).ifd1, thumb = get(`get_thumbnail.cgi?DIR=/DCIM/${folder}/${jpg.name}`), at = Buffer.from(file).indexOf(Buffer.from(thumb.body));
    ok(thumb.says === '200' && thumb.body.length === ifd1.get(0x202) && thumb.body[0] === 0xff && thumb.body[1] === 0xd8 && at > 0, `a thumbnail is the file's: ${J2([thumb.says, thumb.body.length, ifd1.get(0x202), at])}`);
    const nodir = get('get_imglist.cgi?DIR=/NONE');
    ok(nodir.says.startsWith('404'), `no such folder: ${nodir.says}`);

    const asked = peer.requests, after = J2(w.node.blocks().runs());
    ok(asked > 40 && runs === after && peer.receiver.broken.length === 0, `the pool's free runs after ${asked} requests: ${after}, before ${runs}`);
    go('wifi:leave');
    const l2 = link(), gone = thrown(() => peer.request('GET', '/get_caminfo.cgi'));
    go('wifi:join:192.168.0.42');
    const again = get('get_connectmode.cgi');
    ok((l2 === null || l2[1] === 0) && /no station has joined/.test(gone) && again.says === '200' && peer.ip === '192.168.0.42', `a leave and another join: ${J2([l2, gone, again.says, peer.ip])}`);
    const used = s.summary().stand_ins;
    ok(['S-WIFIPEER', 'S-HOSTVIEW', 'S-A53AP', 'S-A53ISC'].every((k) => used.includes(k)), `the session names them: ${used.filter((k) => /WIFI|A53|VIEW/.test(k))}`);
    const off = get('exec_pwoff.cgi');
    for (let k = 0; k < 40 && s.player.session !== null; k++) go('wait:500');
    ok(off.says === '202' && off.body.length === 0 && s.player.session === null && peer.ip === null, `exec_pwoff turns the camera off: ${J2([off.says, off.late, s.player.session === null, peer.ip])}`);
  } catch (e) { ok(false, `${e.message}`); } finally { s.close(); }
  return r;
}

export async function syncControl() {
  const T = await open('sync', { mutant: 'wifisync-swallowed' }), { s, peer, ok, r, go, get, words } = T;
  try {
    go(...SETUP, 'wifi:join');
    const props = words.props(), rec = get(REC), list = get('get_camprop.cgi?com=desc&propname=desclist'), n = (list.text.match(/<desc>/g) ?? []).length, iso = get('get_camprop.cgi?com=get&propname=isospeedvalue'), lv = get(LV);
    go('wait:500');
    ok(props === 0 && rec.says === '200' && n < 10 && iso.says === '520/1005' && lv.says === '200' && peer.stream.opens === 0 && peer.receiver.datagrams === 0, `control: the synchronous sends swallowed: ${J2([props, rec.says, list.says, n, iso.says, lv.says, peer.stream])}`);
  } catch (e) { ok(false, e.message); } finally { s.close(); }
  return r;
}
export async function heldControl() {
  const T = await open('held'), { s, w, peer, ok, r, go, get } = T;
  try {
    go(...SETUP, 'wifi:join'); get(REC);
    w.node.hold_frames = true;
    get(LV); go('wait:1000');
    const one = [peer.receiver.pictures, w.view.made > 3];
    get('exec_takemisc.cgi?com=stopliveview'); get(LV); go('wait:1000');
    const still = [peer.receiver.pictures, peer.stream.opens];
    w.node.hold_frames = false; w.node.release_frames(); go('wait:500');
    ok(J2(one) === '[1,true]' && J2(still) === '[1,2]' && peer.receiver.pictures > 3, `control: port 2 held back: ${J2([one, still, peer.receiver.pictures])}`);
  } catch (e) { ok(false, e.message); } finally { s.close(); }
  return r;
}
export async function remoteControl() {
  const T = await open('remote'), { s, w, peer, ok, r, go, get } = T;
  try {
    go(...SETUP, 'wifi:join');
    peer.remote = '';
    get(REC);
    const lv = get(LV), ip = peer.stream.ip;
    ok(lv.says === '200' && ip === 0 && peer.stream.port === 5555, `control: no REMOTE_ADDR, no destination: ${J2([lv.says, peer.stream])}`);
    peer.remote = null; peer.refuse_open = true;
    get('exec_takemisc.cgi?com=stopliveview');
    const n = peer.receiver.datagrams, again = get(LV);
    go('wait:500');
    ok(again.says === '200' && !peer.stream.open && peer.stream.opens === 2 && peer.stream.ip === 0xc0a8000b && peer.receiver.datagrams === n && w.view.u16(w.view.F.open) === 1, `control: a socket that is not bound: ${J2([again.says, peer.stream, n, peer.receiver.datagrams])}`);
  } catch (e) { ok(false, e.message); } finally { s.close(); }
  return r;
}
export async function refusedNext() {
  const T = await open('refused'), { s, peer, ok, r, go, get } = T;
  try {
    go(...SETUP, 'wifi:join');
    const x = get('nosuch.cgi'), y = s.step('wifi:get:/get_connectmode.cgi');
    ok(x.says === '520/1001' && !y.ok && peer.result?.refused === 1 && /no request in flight: the MN answers a request that it refused on port 13/.test(y.error), `an unknown name, and the request behind it: ${J2([x.says, peer.result, String(y.error).slice(0, 300)])}`);
  } catch (e) { ok(false, e.message); } finally { s.close(); }
  // with a body the word is the request's own: a wrong method is refused at once, though its 520 is on its way
  const S = await open('method');
  try {
    S.go(...SETUP, 'wifi:join');
    fs.writeFileSync(path.join(S.dir, 'x.bin'), 'x');
    const y = S.s.step('wifi:post:/get_caminfo.cgi=x.bin');
    ok(!y.ok && S.peer.result?.refused === 1 && /no request in flight/.test(y.error), `a wrong method with a body: ${J2([S.peer.result, String(y.error).slice(0, 300)])}`);
  } catch (e) { ok(false, e.message); } finally { S.s.close(); }
  // a refused take runs on, and its answer comes with the next request in flight or after the station's leave
  for (const next of ['wifi:get:/exec_takemotion.cgi?com=starttake', 'wifi:leave']) {
    const L = await open('late');
    try {
      L.go(...SETUP, 'wifi:join'); L.get(REC); L.get(LV);
      const x = L.get('nosuch.cgi'), a = L.get(`${MOTION}starttake`);
      let y = L.s.step(next);
      if (y.ok && next === 'wifi:leave') y = L.s.step('wait:2000');
      ok(x.says === '520/1001' && a.refused === 1 && a.ns < 100e6 && !y.ok && L.peer.result?.status === undefined
        && y.error.includes(`with ${next === 'wifi:leave' ? 'no request' : '/exec_takemotion.cgi?com=starttake'} in flight: the MN answers a request that it refused on port 13 (/exec_takemotion.cgi?com=starttake)`),
      `a refused take, then ${next}: ${J2([x.says, a.refused, a.ns, L.peer.result, String(y.error).slice(0, 300)])}`);
    } catch (e) { ok(false, e.message); } finally { L.s.close(); }
  }
  return r;
}
export async function leftBody() {
  const T = await open('body'), { s, ok, r, go, get, set } = T;
  try {
    go(...SETUP, 'wifi:join'); get(REC);
    const iso = () => /<value>([^<]*)</.exec(get('get_camprop.cgi?com=get&propname=isospeedvalue').text)?.[1];
    const a = set('isospeedvalue', '200'), i0 = iso(), no = set('nosuch', '800'), b = set('isospeedvalue', '400'), i1 = iso();
    ok(a.says === '200' && i0 === '200' && no.says === '520/1004' && b.says === '200' && i1 === '800', `a body that no handler took goes to the next: ${J2([a.says, i0, no.says, no.ns / 1e6, b.says, i1])}`);
  } catch (e) { ok(false, e.message); } finally { s.close(); }
  return r;
}
export async function resizeWall() {
  const T = await open('resize'), { s, ok, r, go, get, files } = T;
  try {
    go(...SETUP, 'wifi:join'); get(REC); get(LV); get(`${MOTION}starttake`); get('switch_cammode.cgi?mode=play');
    const [f] = files(), uri = `get_resizeimg.cgi?DIR=/DCIM/${f.folder}/${f.name}&size=`, bad = get(`${uri}1000`), y = s.step(`wifi:get:/${uri}1024`);
    ok(bad.says === '520/1004' && !y.ok && /core 1 fault 2 .* address 0x98100458/.test(y.error), `get_resizeimg: ${J2([bad.says, String(y.error).slice(0, 300)])}`);
  } catch (e) { ok(false, e.message); } finally { s.close(); }
  return r;
}
// the rules (src/fw/facts-wireless.mjs) on the body's image: what they read, and that they refuse none and two
export async function rulesRead() {
  const { MODEL } = await import('../src/fw/model.mjs'), { loadImage } = await import('../checks/lib/env.mjs'), { A } = await import('../src/fw/model.mjs');
  const F = await import('../src/fw/facts-wireless.mjs'), img = loadImage(), bad = [], r = { checks: 0, bad }, ok = (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const v = F.remoteView(img), post = F.remotePost(img), flush = A(0x5004E68A), windows = F.windowFlushReturns(img, flush), hex = (x) => x.toString(16);
  const says = [v.free, v.publish, v.table, v.open, v.size, v.on, post, ...windows].map(hex).join(' ');
  ok(J2(v.sizes) === '[[320,240],[640,480],[800,600],[1024,768],[1280,960]]' && v.buffers[1] - v.buffers[0] === 0x25800 && v.buffers[2] - v.buffers[1] === 0x25800 && v.on === v.size - 2, `the live view for a station: ${J2(v)}`);
  if (MODEL === 'E143') ok(says === '517fd804 517fd860 a320c040 a320c026 a320bea8 a320bea6 517fa97a 5004e871 5004edf3' && hex(v.buffers[0]) === 'b69ec480', `E143's places, as the disassembly has them: ${says}`);
  const at = (a) => a - 0x50000000, gone = img.slice(), twice = img.slice(), form = img.slice(at(v.free), at(v.free) + 0x40), room = 0x1000;
  gone[at(v.free)] ^= 1;
  let o = at(v.publish) + room;                                                    // a copy over other code
  while (o % 2) o++;
  twice.set(form, o);
  const no = [thrown(() => F.remoteView(gone)), thrown(() => F.remoteView(twice)), thrown(() => F.windowFlushReturns(img, flush + 1)), thrown(() => F.wirelessQueues(img, { X: v.free, Y: v.free }))];
  ok(/0 takers/.test(no[0]) && /2 takers/.test(no[1]) && /0 calls/.test(no[2]) && /two tasks receive on one queue's word/.test(no[3]), `none and two are refused: ${J2(no)}`);
  return r;
}
const ALL = { wifipeerUnits, rulesRead, remoteAll, syncControl, heldControl, remoteControl, refusedNext, leftBody, resizeWall };
// the other bodies: the units are the same, the controls' code too
export async function wifiPeer(names = null) {
  const { MODEL } = await import('../src/fw/model.mjs'), out = { checks: 0, bad: [] };
  for (const k of names ?? (MODEL === 'E143' ? Object.keys(ALL) : ['rulesRead', 'remoteAll', 'syncControl', 'resizeWall'])) { const r = await ALL[k](); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const names = process.argv.slice(2), no = names.filter((k) => !ALL[k]);
  if (no.length) { console.error(`${no.join(', ')}: one of ${Object.keys(ALL).join(', ')}`); process.exit(2); }
  const r = await wifiPeer(names.length ? names : null);
  console.log(`a station on the camera's Wi-Fi: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
