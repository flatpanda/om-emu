// S-WIFIPEER: a station that has joined S-A53AP's access point (--wifi native; docs/hle-gaps/4.10.md 4.10.20). It is an
// object of the session, told what to do by a script (play.mjs wifi_input): join, leave, ask for a CGI. It opens no
// socket and cannot reach a camera; what it asks is the script's, and it does not claim to be a phone's application.
// On the A53's side of the ISC a join is isc_olnet's Connected event, a leave its Disconnected one, a request isc_cgi's
// relay of it, and the live view wifi_remocon's datagrams (src/lab/a53isc.mjs), taken here as a receiver takes them.
// The addresses are E143's.
//
// Assumed: the station's address, 192.168.0.11 where the script gives none (in the net of the access point's own); no
// time between the join and the first request, where a real one asks for its address first (the camera is not told who
// joined: the event's four bytes are not read, 0x517f1828, D); each datagram arrives, at once and in order.
//
// What it refuses before anything is sent, because the camera would be silent, damage its memory or misread it (D):
//   a request while nobody has joined: before the first join the relay has no buffer and refuses it (0x517dc4d6);
//     after a leave the buffer is freed and its pointer kept (0x517dbe66)
//   a URI without ".cgi", or with it more than 255 characters from the start: 0x517d5fc6..0x517d5fd7 log it and answer
//     nothing. 1023 characters are what isc_cgi relays
//   a "%" that two hexadecimal digits do not follow, the first a capital if it is a letter: it becomes another byte
//     (0x517db38f)
//   a sixth parameter for one of the remote control's ten: written behind the buffer of five (0x517fa8f8)
//   a POST with nothing in it: its handler waits for the body for ever (0x517dc2ca)
//   a body over 1024 bytes for OLYSetConnectPCInfo: copied unchecked into 1024 (0x517d9d25)
//   a second request while one runs: the camera has one task and one buffer for them
// Everything else goes to the camera and its answer is the result: an unknown name, a wrong method, parameters in the
// wrong order.
//
// Limits, in lab time (harness choices from the firmware's own): the relay has 5 s to take a request's block, which it
// does at once or never (0x517dc3a3 sends nothing after a failure, and no later request is read either); an answer has
// 220 s, over the 214 s the remote control gives its longest event but one (0x517fa97a), and 2150 s where the take's
// event is the self-timer's with 2140 s: exec_takemotion's starttake. At a limit the session stops by name.
import { FirmwareError, ValueError } from './errors.mjs';

export const PEER_IP = '192.168.0.11', ACK_NS = 5e9, ANSWER_NS = 220e9, TAKE_NS = 2150e9;
const CONNECTED = 0x4002, DISCONNECTED = 0x4003;                     // isc_olnet's events (a53isc.mjs OLNET_EVT)
const URI_MAX = 1023, CGI_WITHIN = 255, PARAMS = 5, PC_INFO_MAX = 1024;
// the CGIs of the remote control's task (0x517f6a2e; the rows of 0x6191ccc8 with that handler)
export const REMOTE_CGIS = ['switch_cammode', 'set_takemode', 'exec_takemotion', 'exec_takemisc', 'get_camprop', 'set_camprop', 'debugshell', 'get_mcon', 'get_mcon_list', 'set_mcon'];
const latin1 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return s; };

const dotted = (ip) => { const p = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip); return !!p && p.slice(1).every((x) => Number(x) <= 255 && String(Number(x)) === x) && !/^0\.|^127\.|\.0$|\.255$/.test(ip); };
// why a station cannot have the address ip, or null. net: the access point's own address and mask, eight bytes
export function addressRefusal(ip, net) {
  if (!dotted(ip)) return `${JSON.stringify(ip)} is no station's address (a.b.c.d)`;
  const own = net.slice(0, 4), mask = net.slice(4, 8);
  if (ip === own.join('.')) return `${ip} is the camera's own address`;
  return ip.split('.').every((x, k) => (x & mask[k]) === (own[k] & mask[k])) ? null : `${ip} is outside the access point's net, ${own.join('.')}/${mask.join('.')}`;
}

// {name, params} of a URI that requestRefusal takes: the CGI's name and its parameters as written, the escapes undone
export function uriParts(uri) {
  const text = uri.replace(/%([0-9A-F][0-9A-Fa-f])/g, (_, h) => String.fromCharCode(parseInt(h, 16))), q = text.indexOf('?');
  const name = (q < 0 ? text : text.slice(0, q)).replace(/^\//, '').replace(/\.cgi$/, ''), query = q < 0 ? '' : text.slice(q + 1);
  return { text, name, params: query === '' ? [] : query.split('&') };
}
// why a request is not sent (the list above), or null. body: bytes, or null without one
export function requestRefusal(method, uri, body) {
  if (method !== 'GET' && method !== 'POST') return `the method ${method}`;
  if (typeof uri !== 'string' || !/^\/[\x21-\x7e]*$/.test(uri)) return 'the URI is not "/NAME.cgi?QUERY" in printable characters';
  if (uri.length > URI_MAX) return `a URI of ${uri.length} characters, isc_cgi relays ${URI_MAX}`;
  const bad = /%(?![0-9A-F][0-9A-Fa-f]).{0,2}/.exec(uri);
  if (bad) return `the escape ${JSON.stringify(bad[0])}: the camera reads "%" with two hexadecimal digits, the first in capitals (0x517db38f), and makes another byte of this`;
  const { text, name, params } = uriParts(uri), at = text.indexOf('.cgi');
  if (at < 0 || at > CGI_WITHIN) return `no ".cgi" in its first ${CGI_WITHIN} characters: the camera answers nothing (0x517d5fc6)`;
  if (REMOTE_CGIS.includes(name) && params.length > PARAMS) return `${name} with ${params.length} parameters: the camera has room for ${PARAMS} and writes the next behind it (0x517fa8f8)`;
  if (method === 'POST' && !body?.length) return 'a POST with no body: the camera waits for it for ever (0x517dc2ca)';
  if (name === 'OLYSetConnectPCInfo' && body && body.length > PC_INFO_MAX) return `a body of ${body.length} bytes: the camera copies it into ${PC_INFO_MAX} (0x517d9d25)`;
  return null;
}

// a CGI's answer taken apart: {status, reason, head: [lines], error: the XML's errorcode or null, body}
export function answerParts(data) {
  const n = Math.min(data.length, 4096), t = latin1(data.subarray(0, n)), end = t.indexOf('\r\n\r\n'), m = /^HTTP\/1\.\d (\d{3}) ?([^\r]*)\r\n/.exec(t);
  if (!m || end < 0) return { status: null, reason: null, head: [], error: null, body: data };
  const body = data.slice(end + 4), code = /<errorcode>\s*(\d+)\s*<\/errorcode>/.exec(latin1(body.subarray(0, 2048)));
  return { status: Number(m[1]), reason: m[2], head: t.slice(0, end).split('\r\n').slice(1), error: code ? Number(code[1]) : null, body };
}

// The live view's datagrams (wifi_remocon's RTP, docs/a53-spec.md 9.3) joined to pictures: the first of a picture has
// the header's extension, the last the marker. The extension (0x517fd092): u16 1, u16 the words that follow, then
// {u16 id, u16 words, u32 value[words]}, big-endian. Item 1 is the JPEG's length
export const extensionItems = (b) => {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), items = {};
  if (b.length < 4 || v.getUint16(0) !== 1 || 4 + 4 * v.getUint16(2) !== b.length) throw new RangeError(`the extension's head [${[...b.subarray(0, 4)].join(' ')}] with ${b.length} bytes`);
  for (let o = 4; o < b.length;) {
    const id = v.getUint16(o), n = v.getUint16(o + 2);
    if (o + 4 + 4 * n > b.length || id in items) throw new RangeError(`the extension's item ${id} of ${n} words at ${o} of ${b.length}`);
    items[id] = Array.from({ length: n }, (_, k) => v.getUint32(o + 4 + 4 * k));
    o += 4 + 4 * n;
  }
  return items;
};
export class StreamReceiver {
  constructor() { this.parts = null; this.seq = null; this.pictures = 0; this.datagrams = 0; this.broken = []; this.last = null; }
  take(g) {
    const v = new DataView(g.buffer, g.byteOffset, g.byteLength), seq = v.getUint16(2), first = (g[0] & 0x10) !== 0, last = (g[1] & 0x80) !== 0;
    this.datagrams += 1;
    if (this.seq !== null && seq !== ((this.seq + 1) & 0xffff)) this.broken.push(`datagram ${seq} after ${this.seq}`);
    this.seq = seq;
    let at = 12;
    if (first) {
      if (this.parts) this.broken.push(`a picture without its marker, before datagram ${seq}`);
      at += 4 + 4 * v.getUint16(14);
      this.parts = { items: extensionItems(g.slice(12, at)), stamp: v.getUint32(4), sizes: [], jpeg: [] };
    } else if (!this.parts) { this.broken.push(`datagram ${seq} of no picture`); return; }
    this.parts.sizes.push(g.length); this.parts.jpeg.push(g.slice(at));
    if (!last) return;
    const { items, stamp, sizes, jpeg } = this.parts, whole = new Uint8Array(jpeg.reduce((n, x) => n + x.length, 0));
    let o = 0;
    for (const x of jpeg) { whole.set(x, o); o += x.length; }
    this.parts = null;
    if (items[1]?.[0] !== whole.length) { this.broken.push(`a picture of ${whole.length} bytes whose item 1 says ${items[1]}`); return; }
    this.pictures += 1;
    this.last = { n: this.pictures, jpeg: whole, items, stamp, sizes };
  }
}

export class WifiPeer {
  // now(): lab ns; note(text): a line of the session's log; send(event, data): an isc_olnet event. ap: S-A53AP while
  // the A53 runs (a53node.mjs)
  constructor({ now, note, send }) {
    this.now = now; this.note = note; this.send = send;
    this.ap = null;
    this.ip = null;                  // while joined
    this.used = false;
    this.asked = null;               // the request that waits for the pool, or runs: {method, uri, body, name, began, taken, state}
    this.result = null;              // the last request's: {status, ...} (answerParts), {refused: code} or {ended: why}
    this.requests = 0;
    this.remote = null;              // a test's: REMOTE_ADDR in place of the address
    this.refuse_open = false;        // a test's: wifi_remocon cannot bind its socket
    this.stream = { open: false, opens: 0, ip: 0, port: 0 };
    this.receiver = new StreamReceiver();
    this.remocon = {
      open: (ip, port) => {
        Object.assign(this.stream, { open: !this.refuse_open, opens: this.stream.opens + 1, ip: ip >>> 0, port });
        this.receiver.parts = null;
        this.note(`the live view's socket: ${[24, 16, 8, 0].map((s) => ip >>> s & 255).join('.')}:${port}${this.refuse_open ? ', refused' : ''}`);
        return !this.refuse_open;
      },
      close: () => { this.stream.open = false; this.note('the live view\'s socket closed'); },
      udp: (ip, port, g) => { if (this.ip !== null) this.receiver.take(g); return true; },
    };
  }
  no(what) { throw new ValueError(`wifi: ${what} (S-WIFIPEER, docs/hle-gaps/4.10.md 4.10.20)`); }
  join(ip = PEER_IP) {
    if (!this.ap?.up) this.no('no access point is up: Device Connection\'s last page starts it');
    if (this.ip !== null) this.no(`the station has joined already, as ${this.ip}`);
    const bad = addressRefusal(ip, this.ap.config.addr);
    if (bad) this.no(bad);
    this.ip = ip; this.used = true; this.ap.stations = 1;
    this.note(`joined "${this.ap.config.ssid}" as ${ip}`);
    this.send(CONNECTED, Uint8Array.of(1, 0, 0, 0));
  }
  leave() {
    if (this.ip === null) this.no('no station has joined');
    if (this.asked) this.no(`${this.asked.name} has no answer yet: what isc_cgi does when its client leaves is not known`);
    this.ip = null; this.ap.stations = 0;
    this.note('left');
    this.send(DISCONNECTED, new Uint8Array(4));
  }
  // the access point's stop: the station is no longer joined. isc_cgi runs on, so a request that it has relayed still
  // gets its answer (exec_pwoff's comes behind the STOP it caused, X); the result says late then: whether the module
  // still sends it is not known
  stopped() {
    if (this.ip === null) return;
    this.ip = null;
    if (this.asked) this.asked.late = true;
    this.note('the access point was stopped: the station is alone');
  }
  // the A53's end: a request that runs has no answer
  end(why) {
    this.stopped();
    this.stream.open = false;
    if (this.asked) { this.result = { name: this.asked.name, ended: why }; this.asked = null; }
  }
  request(method, uri, body = null) {
    if (this.ip === null) this.no('no station has joined: before a join the camera refuses each request, after a leave it would write into memory it has freed (0x517dbe66)');
    if (this.asked) this.no(`${this.asked.name} has no answer yet, and the camera takes one request at a time`);
    const why = requestRefusal(method, uri, body);
    if (why) this.no(why);
    const { name, params } = uriParts(uri);
    this.asked = { method, uri, body, name, long: name === 'exec_takemotion' && /=starttake$/.test(params[0] ?? ''), began: this.now(), started: false, state: null, taken: 0 };
    this.result = null; this.requests += 1;
  }
  // whether a request waits for isc_cgi's buffer (a53node.mjs pool_step), and its start once it has one
  waiting() { return this.asked !== null && !this.asked.started; }
  start(relay) {
    const a = this.asked, end = (result) => { if (this.asked === a) { this.asked = null; this.result = { name: a.name, ...result, ...(a.late ? { late: true } : {}), ns: this.now() - a.began }; } };
    a.started = true;
    relay({ method: a.method, uri: a.uri, body: a.body, remote: this.remote ?? this.ip }, ({ slot, data }) => end({ slot, ...answerParts(data) }), (code) => end({ refused: code }));
  }
  // at each look of the node: the limits. cgi: isc_cgi's request in flight
  watch(cgi) {
    const a = this.asked;
    if (!a) return;
    const now = this.now(), state = cgi ? `${cgi.state} ${cgi.sent} ${cgi.got.length}` : null;
    if (state !== a.state) { a.state = state; a.taken = now; }
    if (cgi?.state === 'ack' && now - a.taken > ACK_NS) throw new FirmwareError(`S-WIFIPEER: ${a.name}: the relay did not take the request's block in ${ACK_NS / 1e9} s: it says nothing when it cannot (0x517dc3a3), and reads no later request`);
    const most = a.long ? TAKE_NS : ANSWER_NS;
    if (now - a.began > most) throw new FirmwareError(`S-WIFIPEER: ${a.name}: no answer in ${most / 1e9} s`);
  }
  doc() { return { station: this.ip, ...(this.stream.opens ? { stream: this.stream.open ? `port ${this.stream.port}` : 'closed', pictures: this.receiver.pictures } : {}) }; }
}
