// S-A53ISC (src/lab/a53isc.mjs) against exchanges recorded live in the QEMU oracle (tools/a53-oracle run-isc.sh with
// iscpeer.mjs rec=: the A53's own Linux on a patched QEMU, an MN-side peer playing CPU 1; docs/a53-spec.md 9.1, 10).
// Each case feeds the MN's recorded message to the service and compares what it sends with what the A53 sent:
// sccore's start-complete and kind-3 reply; isc_socket's socket, bind, listen, accept, recv, send, close, getsockerr
// and setsockerr records byte for byte; isc_cgi's GET and POST exchange field by field (the A53 also sends stack bytes
// and its own user address, which the MN does not read), the info block it writes and the reply it assembles. Then
// the UDP run's select and recvfrom (and sendto) records byte for byte, the select buffer as the A53 left it. Then
// the refusals: unobserved ports, kinds and ops throw, a thirteenth concurrent socket op is dropped as the A53 drops
// it, a CGI message out of order throws (and leaves the request to go on), and no CGI step that throws leaks a pool
// buffer. isc_file's GET (ports 5/6) against the oracle's recorded records field by field, with the misses, a
// directory, the slot's drive letter, long and short reads and the refusals; isc_olnet's requests (ports 20/19)
// against the recorded answers, the answer header kept between requests, and its events (port 21). The wifi run's
// wifi_upnp (24), wifi_mdns (25), wifi_remocon (1/2, with the RTP datagrams it sent) and blebridge (28/29) records
// against what the A53 sent, the waits for a child, and the refusals.
//   node emu/test/test_a53isc.mjs
import {
  A53Isc, PORT, NODE_CPU0, NODE_CPU1, SOCK, PENDING, SLOTS,
  CGI_INFO, CGI_CHUNK, CGI_REPLY, CGI_DATA, POOL_MN, HHHR_REQ, HHHR_REP, SEL,
  FILE_CMD, FILE_TOKEN, FILE_WIN, FILE_DATA, FILE_MODE, FILE_SDRW, OLNET_CMD, OLNET_EVT, OLNET_EXTRA,
  REMO_WIN, REMO_TS_STEP,
} from '../src/lab/a53isc.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h, n = h.length / 2) => { const b = new Uint8Array(n); for (let i = 0; i < h.length / 2; i++) b[i] = parseInt(h.substr(2 * i, 2), 16); return b; };
const u32 = (b, o) => new DataView(b.buffer, b.byteOffset).getUint32(o, true);
const i32 = (b, o) => new DataView(b.buffer, b.byteOffset).getInt32(o, true);
const put32 = (b, o, v) => new DataView(b.buffer, b.byteOffset).setUint32(o, v >>> 0, true);
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const throwsWith = (fn, what) => { try { fn(); return false; } catch (e) { return e.message.includes(what); } };
const latin1 = (b) => String.fromCharCode(...b);

// The recorded messages (trailing zero bytes trimmed; n is the length on the wire). From rec-socket.json /
// rec-cgi.json of the 2026-11-08 oracle runs; udp from rec-udp.json of the 2026-12-13 run (iscpeer.mjs scenario=udp:
// socket, bind :8098, select read / write / except-only, a second socket's two sendto's, select read, recvfrom 8,
// close twice).
const REC = {
  start: { p: 27, n: 4, h: '01' },
  kind3: [{ p: 26, n: 8, h: '0300000040' }, { p: 27, n: 4, h: '40' }],
  sock: [
    ['010000000001000000000000000000000200000001', '0100000000010000000000000100000002000000010000000000000005'],
    ['020000000101000000000000000000000500000002001fa300000000000000000000000010',
      '020000000101000000000000010000000500000002001fa300000000000000000000000010'],
    ['040000000201000000000000000000000500000001', '040000000201000000000000010000000500000001'],
    ['05000000030100000000000000000000050000000000000000000000000000000000000010',
      '0500000003010000000000000100000005000000020087ae7f00000100000000000000001000000006'],
    ['08000000040100000000000000000000060000000020fe6301', '08000000040100000000000001000000060000000020fe63010000000000000001'],
    ['06000000560100000000000000000000060000000030fe6344', '06000000560100000000000001000000060000000030fe63440000000000000044'],
    ['0b00000057010000000000000000000006', '0b00000057010000000000000100000006'],
    ['0b00000058010000000000000000000005', '0b00000058010000000000000100000005'],
    ['0f0000005901', '0f000000590100000000000001'],
    ['100000005a01', '100000005a0100000000000001'],
  ],
  udp: [
    ['010000000002000000000000000000000200000002', '0100000000020000000000000100000002000000020000000000000005'],
    ['020000000102000000000000000000000500000002001fa200000000000000000000000010',
      '020000000102000000000000010000000500000002001fa200000000000000000000000010'],
    ['0c000000020200000000000000000000020000000010', '0c00000002020000000000000100000002000000001000000020fea3020000000000e0f7'],
    ['0c000000030200000000000000000000020000000010', '0c00000003020000000000000100000002000000001000000020fea3020000000000e0f70000000001'],
    ['0c000000040200000000000000000000020000000010', '0c00000004020000000000000100000002000000001000000020fea3020000000000e0f7'],
    ['010000000502000000000000000000000200000002', '0100000005020000000000000100000002000000020000000000000006'],
    ['07000000060200000000000000000000060000000030fe63050000000000000002001fa27f000001000000000000000010',
      '07000000060200000000000001000000060000000030fe63050000000000000002001fa27f00000100000000000000001000000005'],
    ['07000000070200000000000000000000060000000030fe63030000000000000002001fa27f000001000000000000000010',
      '07000000070200000000000001000000060000000030fe63030000000000000002001fa27f00000100000000000000001000000003'],
    ['0c000000080200000000000000000000020000000010', '0c00000008020000000000000100000002000000001000000020fea3020000000000e0f70000000001'],
    ['09000000090200000000000000000000050000000040fe630800000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1000000044332211',
      '09000000090200000000000001000000050000000040fe630800000000000000080000007f00000100000000000000001000000044332211'],
    ['0b0000000a020000000000000000000005', '0b0000000a020000000000000100000005'],
    ['0b0000000b020000000000000000000006', '0b0000000b020000000000000100000006'],
  ],
  // the GET of /get_commandlist.cgi?a=1: A53 p12, MN p16, A53 p11, MN p13, MN p12, A53 p16, MN p11, A53 p13
  cgi: {
    inquire: '02007af7004000002e4e3df6000000000a000000f13c90f7', note: '02007af7004000000020fea302',
    ack: '02007af7004000000020fea302000000009091f7',
  },
};
// isc_file's GET of /DCIM/100OLYMP/P1010001.JPG (rec-file.json, 2026-12-13, run-isc.sh scenario=file): per call the
// A53's port-5 record and the MN peer's port-6 answer (attributes, size, open, read, close), then the attributes
// call of the miss P9999999.JPG and its answer. +4 is the A53's stack address; the A53's other unset fields are
// stack bytes.
const REC_FILE = {
  get: [
    ['00001300f077f6ff0040dfa30042dfa3ffffffff1478f6ffe82501000062',
      '01001300f077f6ff0040dfa320000000000000001478f6ffe82501000062'],
    ['000001009077f6ff0040dfa30000000000000000ffffffff0040dfa30066',
      '010001009077f6ff0040dfa3000000001a000000000000000040dfa30066'],
    ['000002009077f6ff0040dfa30042dfa300000000b477f6ff0040dfa30062',
      '010002009077f6ff0040dfa30042dfa351000000b477f6ff0040dfa30062'],
    ['000003008c77f6ff0048dfa3010000001a00000051000000000000000040dfa3',
      '010003008c77f6ff0048dfa3010000001a000000510000001a0000000040dfa3'],
    ['000000009077f6ff51000000ffffffff0b0000001e600d00581f01009002',
      '010000009077f6ff51000000000000000b0000001e600d00581f01009002'],
  ],
  miss: ['00001300f077f6ff0040dfa30042dfa3ffffffff1478f6ffe82501000062',
    '01001300f077f6ff0040dfa300000000ffffffff1478f6ffe82501000062'],
  body: 'JPEGDATA-from-the-MN-peer\n',
};
// The fields a record carries that FILEISCAM reads (MN 0x5089b613..0x5089b7eb) or that isc_file sets before the call
// (its builders), by cmd; the rest are the A53's stack bytes.
const FILE_FIELDS = { 19: [8, 0x10], 1: [8, 0xc, 0x10, 0x14], 2: [8, 0xc, 0x10], 3: [8, 0xc, 0x10, 0x14, 0x18], 0: [8, 0xc] };
// isc_olnet's requests (rec-olnet.json, 2026-12-13, run-isc.sh scenario=olnet): cmd, data, the 32-byte answer the A53
// wrote into the buffer (trailing zeros trimmed), and the result the back end gives here. The port-19 handle is
// '02000000001000000020fea30200000000c0dbf700000000' each time (+0x10 the A53's user address).
const REC_OLNET = [
  { cmd: 0x3e6, data: '03000000', ans: '0080', rep: { result: 0 } },
  { cmd: 0x131, data: '', ans: '0080000001', rep: { result: 1 } },
  { cmd: 0x65, data: '', ans: '008000001300000006', rep: { result: 19, data: new Uint8Array(6) } },
  { cmd: 0x66, data: '', ans: '008000000000000010', rep: { result: 0, data: new Uint8Array(16) } },
  { cmd: 0x1, data: '', ans: '008000000000000010', rep: { result: 0 } },
];
// The wifi run (rec-wifi.json, 2026-12-13, run-isc.sh scenario=wifi; docs/a53-spec.md 9.3): [port, node, the MN's
// record, the A53's answer] (trailing zeros trimmed; 32 bytes, blebridge 56). The upnp / mdns answers to kinds that
// attach carry the A53 process's user address at +0x18 (here 0xf7c92000 / 0xf799e000), which the service leaves 0.
const REC_WIFI = {
  upnp: [
    [24, 1, '00005a5a01005a5a020000000010', '0000000001005a5a02000000001000000020fea3020000000020c9f7'],
    [24, 1, '01005a5a01005a5a020000000010', '0100ffff01005a5a020000000010'],
    [24, 2, '07005a5a02005a5a020000000010', '0700ffff02005a5a020000000010'],
  ],
  mdns: [
    [25, 1, '00005a5a01005a5a030000000010', '0000000001005a5a03000000001000000030fea30200000000e099f7'],
    [25, 1, '02005a5a01005a5a030000000010', '0200000001005a5a03000000001000000030fea30200000000e099f7'],
    [25, 3, '01005a5a03005a5a030000000010', '0100000003005a5a030000000010'],
    [25, 1, '09005a5a01005a5a030000000010', '0900ffff01005a5a030000000010'],
  ],
  // wifi_remocon: open 127.0.0.1:50000, a frame (the data buffer at 0x63fe5000: 12 bytes 0xee, then 'EXT-HDR!';
  // the payload 3000 bytes i & 0xff at 0xb69ec080), the same with no payload twice, a payload outside the window,
  // close, cmd 9, a frame after close; every answer 32 zero bytes (port 2 for the frames)
  remoOpen: '010000000000000050c300000100007f',
  remoFrame: '03000000000000000050fe631400000080c09eb6b80b000001',
  remoFrame2: '03000000000000000050fe631400000080c09eb60000000002',
  remoOutside: '03000000000000000050fe63140000000000fe631000000001',
  // the datagrams as the raw socket caught them, without the UDP header (50c3c350 len sum): length, the RTP header and
  // what follows it up to 32 bytes
  datagrams: [
    [32, '9060000000000000000000004558542d48445221000102030405060708090a0b'],
    [1472, '8060000100000000000000000c0d0e0f1011121314151617'],
    [1472, '806000020000000000000000c0c1c2c3c4c5c6c7c8c9cacb'],
    [80, '80e0000300000000000000007475767778797a7b7c7d7e7f8081828384858687'],
    [20, '90e0000400000bb8000000004558542d48445221'],
    [20, '90e0000500001770000000004558542d48445221'],
  ],
  ble: [
    ['010000001100000001000000010000004' + '24c4544415441', 29, '010000009affffff0100000001000000424c4544415441', -102],
    ['03000000220000000100000001000000424c4544415441', 29, '03000000000000000100000001000000424c4544415441', null],
    ['01000000330000000100000000000000424c4544415441', 28, '010000009affffff0100000000000000424c4544415441', -102],
    ['02000000000000000100000001000000424c4544415441', 29, '02000000000000000100000001000000424c4544415441', 0],
    ['01000000000000000000000001000000424c4544415441', 0, '', -102],
    ['14000000440000000100000001000000424c4544415441', 29, '14000000000000000100000001000000424c4544415441', null],
  ],
};
const SOCK_RESULTS = [5, 0, 0, { fd: 6, addr: unhex('020087ae7f000001', 16), len: 16 }, unhex('47'), 0x44, 0, 0];

function harness() {
  const out = [], mem = new Map();
  const read = (a, n) => Uint8Array.from({ length: n }, (_, i) => mem.get(a + i) ?? 0);
  const write = (a, b) => b.forEach((x, i) => mem.set(a + i, x));
  const pool = {
    freed: [], attached: new Set(), log: [],
    alloc: (size) => ({ block: 2, size, addr: POOL_MN + 0x2000 }), free(h) { this.freed.push(h); },
    // iscdrv's attach refuses a block already attached (-3, isc_attach_mem 0x2ce4); 4 KiB blocks (X: block 2 at 0x2000)
    attach(block, size) { this.log.push(['attach', block, size]); if (this.attached.has(block)) return null; this.attached.add(block); return POOL_MN + (block << 12); },
    detach(block) { this.log.push(['detach', block]); this.attached.delete(block); },
    at: (block) => POOL_MN + (block << 12),
  };
  const net = { calls: [], queue: [] };
  for (const op of ['socket', 'bind', 'connect', 'listen', 'accept', 'send', 'sendto', 'recv', 'recvfrom', 'select', 'shutdown', 'close', 'getsockopt', 'setsockopt']) {
    net[op] = (...a) => { net.calls.push([op, ...a]); return net.queue.length ? net.queue.shift() : PENDING; };
  }
  const hhhr = { calls: [], queue: [] };
  const hhhrFn = (req) => { hhhr.calls.push(Uint8Array.from(req)); return hhhr.queue.length ? hhhr.queue.shift() : new Uint8Array(HHHR_REP); };
  const olnet = { calls: [], queue: [] };
  const olnetFn = (cmd, data) => { olnet.calls.push([cmd, Uint8Array.from(data)]); return olnet.queue.shift(); };
  const svc = new A53Isc({ send: (node, port, b) => out.push({ node, port, b: Uint8Array.from(b) }), mem: { read, write }, net, pool, hhhr: hhhrFn, olnet: olnetFn });
  return { svc, out, net, pool, hhhr, olnet, read, write };
}

export function a53iscUnits() {
  const t = tester(), { ok } = t;

  { // sccore
    const { svc, out } = harness();
    svc.start();
    ok(out.length === 1 && out[0].node === 1 && out[0].port === REC.start.p && hex(out[0].b) === hex(unhex(REC.start.h, 4)), 'the port-27 start-complete {01 00 00 00} to node 1, as recorded');
    svc.receive(26, unhex(REC.kind3[0].h, 8));
    ok(out.length === 2 && out[1].port === 27 && hex(out[1].b) === hex(unhex(REC.kind3[1].h, 4)), 'a kind-3 request for 0x40 bytes is answered {40 00 00 00} on port 27, as recorded');
    svc.receive(26, unhex('01', 8));
    ok(out.length === 2, 'kind 1 (the Wi-Fi script) sends nothing, as recorded');
    ok(throws(() => svc.receive(26, unhex('02', 8))), 'kind 2 (not observed live) throws');
    ok(throws(() => svc.receive(26, unhex('03', 4))), 'a port-26 request that is not 8 bytes throws');
  }

  { // isc_socket, the recorded server sequence
    const { svc, out, net, write, read } = harness();
    write(0x63fe3000, Uint8Array.from('HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\n\r\nhello from the MN peer\n', (c) => c.charCodeAt(0)));
    let bad = 0;
    REC.sock.forEach(([req, rep], i) => {
      net.queue = i < SOCK_RESULTS.length ? [SOCK_RESULTS[i]] : [];
      const before = out.length;
      svc.receive(3, unhex(req, 64));
      const got = out[before];
      if (!(out.length === before + 1 && got.node === 1 && got.port === 4 && hex(got.b) === hex(unhex(rep, 64)))) { bad++; t.bad.push(`socket record ${i}: ${got ? hex(got.b) : 'no reply'} != ${hex(unhex(rep, 64))}`); }
    });
    ok(bad === 0, `the ${REC.sock.length} recorded socket replies, byte for byte`);
    ok(latin1(read(0x63fe2000, 1)) === 'G', 'recv wrote the byte into the MN buffer the record names');
    const sendCall = net.calls.find((c) => c[0] === 'send');
    ok(sendCall && sendCall[1] === 6 && sendCall[2].length === 0x44 && latin1(sendCall[2]).startsWith('HTTP/1.0 200 OK'), 'send took its 0x44 bytes from the MN buffer at +0x14');
    const bindCall = net.calls.find((c) => c[0] === 'bind');
    ok(bindCall && hex(bindCall[2]) === '02001fa3000000000000000000000000' && bindCall[3] === 16, 'bind passed the record\'s sockaddr (0.0.0.0:8099) and length');
  }

  { // a pending accept, other ops meanwhile, the 12 slots, the refusals
    const { svc, out, net } = harness();
    svc.receive(3, unhex('0500000001', 64));
    ok(out.length === 0, 'an accept with no client yet sends nothing');
    net.queue = [0];
    svc.receive(3, unhex('0b00000002', 64));
    ok(out.length === 1 && u32(out[0].b, 4) === 2, 'another op meanwhile is answered first (request id 2)');
    const slot = svc.slots.findIndex((s) => s && s.op === 5);
    svc.finish(slot, { fd: 9, addr: unhex('0200abcd0a000001', 16), len: 16 });
    ok(out.length === 2 && u32(out[1].b, 4) === 1 && u32(out[1].b, 0x28) === 9 && out[1].b[0xc] === 1, 'the accept completes later with its own request id, the fd at +0x28');
    for (let i = 0; i < SLOTS; i++) svc.receive(3, unhex('0500000010', 64));
    svc.receive(3, unhex('0b00000011', 64));
    ok(out.length === 2 && svc.dropped === 1, 'with 12 ops in flight a thirteenth is dropped, no reply');
    ok(throws(() => svc.receive(3, unhex('01000000', 32))), 'a port-3 record that is not 64 bytes throws');
    ok(throws(() => svc.receive(9, unhex('00', 8))), 'a port with no service throws');
  }

  { // isc_socket: the recorded UDP run, select and recvfrom (and sendto) byte for byte
    const { svc, out, net, write, read, pool } = harness();
    const fdset = (fd) => { const x = new Uint8Array(SEL.SET); if (fd >= 0) x[fd >> 3] |= 1 << (fd & 7); return x; };
    // the select buffer as iscpeer.mjs wrote it at block 2 before each select: nfds 6, the chosen sets with fd 5 and a
    // nonzero pointer word, the timeval
    const selBuf = (rd, wr, ex, sec) => {
      const b = new Uint8Array(SEL.SIZE); put32(b, SEL.NFDS, 6);
      if (rd) { b.set(fdset(5), SEL.READ); put32(b, SEL.READ_P, 0x5eed0084); }
      if (wr) { b.set(fdset(5), SEL.WRITE); put32(b, SEL.WRITE_P, 0x5eed0108); }
      if (ex) { b.set(fdset(5), SEL.EXCEPT); put32(b, SEL.EXCEPT_P, 0x5eed018c); }
      put32(b, SEL.TV, sec); return b;
    };
    const B = POOL_MN + 0x2000;
    const zero = fdset(-1);
    // per record: the MN's memory before, the back end's answer, and what the MN read back live (X)
    const steps = [
      { res: 5 }, { res: 0 },
      { pre: () => write(B, selBuf(true, false, false, 1)), res: { n: 0, read: zero, timeout: { sec: 0, usec: 0 } }, rd: 0, wr: 0, ex: 0, tv: [0, 0] },
      { pre: () => write(B, selBuf(false, true, false, 1)), res: { n: 1, write: fdset(5), except: zero, timeout: { sec: 0, usec: 999937 } }, rd: 0, wr: 0, ex: 0, tv: [0, 999937] },
      { pre: () => write(B, selBuf(false, false, true, 1)), res: { n: 0, timeout: { sec: 0, usec: 0 } }, rd: 0, wr: 0, ex: 0x20, tv: [0, 0] },
      { res: 6 },
      { pre: () => write(POOL_MN + 0x3000, Uint8Array.from('hello', (c) => c.charCodeAt(0))), res: 5 },
      { pre: () => write(POOL_MN + 0x3000, Uint8Array.from('abc', (c) => c.charCodeAt(0))), res: 3 },
      { pre: () => write(B, selBuf(true, false, false, 30)), res: { n: 1, read: fdset(5), timeout: { sec: 29, usec: 999795 } }, rd: 0x20, wr: 0, ex: 0, tv: [29, 999795] },
      { res: { data: Uint8Array.from('helloabc', (c) => c.charCodeAt(0)), addr: unhex('0200d4317f000001', 16), addrlen: 16 } },
      { res: 0 }, { res: 0 },
    ];
    let bad = 0;
    REC.udp.forEach(([req, rep], i) => {
      const st = steps[i];
      if (st.pre) st.pre();
      net.queue = [st.res];
      const before = out.length;
      svc.receive(3, unhex(req, 64));
      const got = out[before], want = unhex(rep, 64);
      // select's +0x20 is the A53 process's own mmap address for the buffer (0xf7e00000 live): not modelled, 0 here
      if (u32(want, 0) === SOCK.select) want.fill(0, 0x20, 0x28);
      if (!(out.length === before + 1 && got.port === 4 && hex(got.b) === hex(want))) { bad++; t.bad.push(`udp record ${i}: ${got ? hex(got.b) : 'no reply'} != ${hex(want)}`); }
      if ('rd' in st) {
        const a = read(B, SEL.SIZE);
        if (!(a[SEL.READ] === st.rd && a[SEL.WRITE] === st.wr && a[SEL.EXCEPT] === st.ex && u32(a, SEL.TV) === st.tv[0] && u32(a, SEL.TV + 4) === st.tv[1])) {
          bad++; t.bad.push(`udp select ${i}: the buffer reads rd ${a[SEL.READ]} wr ${a[SEL.WRITE]} ex ${a[SEL.EXCEPT]} tv ${u32(a, SEL.TV)}.${u32(a, SEL.TV + 4)}`);
        }
      }
    });
    ok(bad === 0, `the ${REC.udp.length} recorded UDP replies byte for byte, and the select buffer as the MN read it back`);
    const sels = net.calls.filter((c) => c[0] === 'select');
    ok(sels.length === 4 && sels[0][1] === 6 && sels[0][2][0] === 0x20 && sels[0][3] === null && sels[0][4] === null && sels[0][5].sec === 1,
      'select: nfds, the read set, no write or except set, the timeval from the buffer');
    ok(sels[1][2] === null && sels[1][3][0] === 0x20 && sels[1][4] && sels[1][4][0] === 0x20,
      'select with only a write set passes it as the except set too (0x12458)');
    ok(sels[2][2] === null && sels[2][3] === null && sels[2][4] === null,
      'select with only an except set passes none: the MN\'s exceptfds is never read');
    ok(pool.attached.size === 0 && pool.log.filter((x) => x[0] === 'attach').length === 4 && pool.log.filter((x) => x[0] === 'detach').length === 4
      && pool.log[0][1] === 2 && pool.log[0][2] === 0x1000, 'each select attaches block 2 (the record\'s handle, 4 KiB) and detaches it');
    const rf = net.calls.find((c) => c[0] === 'recvfrom');
    ok(rf && rf[1] === 5 && rf[2] === 8 && rf[3] === 0 && hex(rf[4]) === 'aa'.repeat(16) && rf[5] === 16, 'recvfrom: fd, length, flags, the record\'s sockaddr and addrlen');
    ok(latin1(read(POOL_MN + 0x4000, 8)) === 'helloabc', 'recvfrom wrote both datagrams into the MN buffer at +0x14');
    const st = net.calls.filter((c) => c[0] === 'sendto');
    ok(st.length === 2 && latin1(st[0][2]) === 'hello' && latin1(st[1][2]) === 'abc' && hex(st[0][4]) === '02001fa27f000001' + '00'.repeat(8),
      'sendto took the datagrams from the MN buffer and 127.0.0.1:8098 from +0x20');
  }

  { // select and recvfrom: pending, errors, refusals (each with its control)
    const { svc, out, net, write, read, pool } = harness();
    const read8 = (a) => read(a, 1)[0];
    const selReq = (id, block = 2, size = 0x1000) => { const r = new Uint8Array(64); put32(r, 0, SOCK.select); put32(r, 4, id); put32(r, 0x10, block); put32(r, 0x14, size); return r; };
    const b = new Uint8Array(SEL.SIZE); put32(b, SEL.NFDS, 4); b[SEL.READ] = 8; put32(b, SEL.READ_P, 1); put32(b, SEL.TV, 5);
    write(POOL_MN + 0x2000, b);
    svc.receive(3, selReq(1));
    ok(out.length === 0 && pool.attached.has(2), 'a select that waits sends nothing and holds the buffer attached');
    ok(throws(() => svc.receive(3, selReq(2))) && out.length === 0, 'a second select on the attached block throws (the A53 would fault on the failed attach)');
    const slot = svc.slots.findIndex((x) => x && x.op === SOCK.select);
    svc.finish(slot, -1);
    ok(out.length === 1 && i32(out[0].b, 0x28) === -1 && !pool.attached.size && read8(POOL_MN + 0x2000 + SEL.READ) === 8,
      'a select error: -1 at +0x28, no set written back, the buffer detached');
    svc.receive(3, selReq(3));
    const slot2 = svc.slots.findIndex((x) => x && x.op === SOCK.select);
    ok(throws(() => svc.finish(slot2, { n: 1, timeout: { sec: 0, usec: 0 } })) && !pool.attached.size,
      'a select result without the read set it was given throws, and detaches');
    ok(throws(() => svc.receive(3, selReq(4, 2, 0x100))), 'a select buffer smaller than the 0x198 bytes the A53 reads throws');
    const noPool = new A53Isc({ send: () => {}, net, mem: { read: () => new Uint8Array(SEL.SIZE), write: () => {} } });
    ok(throws(() => noPool.receive(3, selReq(5))), 'select without a pool to attach throws');

    const rfReq = (id, n) => { const r = new Uint8Array(64); put32(r, 0, SOCK.recvfrom); put32(r, 4, id); put32(r, 0x10, 5); put32(r, 0x14, POOL_MN + 0x5000); put32(r, 0x18, n); put32(r, 0x30, 16); put32(r, 0x34, 7); return r; };
    net.queue = [-1];
    svc.receive(3, rfReq(6, 4));
    ok(i32(out.at(-1).b, 0x20) === -1 && u32(out.at(-1).b, 0x34) === 7, 'a recvfrom error: the return at +0x20, +0x34 as the MN sent it');
    net.queue = [{ data: new Uint8Array(5), addr: new Uint8Array(16), addrlen: 16 }];
    ok(throws(() => svc.receive(3, rfReq(7, 4))), 'recvfrom returning more bytes than asked throws');
    net.queue = [{ data: new Uint8Array(4) }];
    ok(throws(() => svc.receive(3, rfReq(8, 4))), 'recvfrom data without its source address throws');
    ok(throws(() => svc.receive(3, rfReq(9, 0))) && throws(() => svc.receive(3, rfReq(10, -1))), 'recvfrom of length 0 (an uninitialised result) or negative throws');
    const before = out.length;
    net.queue = [];
    svc.receive(3, rfReq(11, 4));
    ok(out.length === before, 'control: a valid recvfrom with no data yet waits (PENDING), no reply');
    const rs = svc.slots.findIndex((x) => x && x.op === SOCK.recvfrom);
    svc.finish(rs, { data: Uint8Array.of(1, 2, 3, 4), addr: unhex('0200abcd0a000002', 16), addrlen: 16 });
    const rr = out.at(-1).b;
    ok(i32(rr, 0x20) === 4 && hex(rr.subarray(0x24, 0x28)) === '0a000002' && u32(rr, 0x30) === 16 && u32(rr, 4) === 11,
      'it completes later: 4 at +0x20 over family and port, the source address at +0x24, addrlen at +0x30');
  }

  { // isc_socket: D-evidenced ops (connect, sendto, shutdown, getsockopt, setsockopt)
    const { svc, out, net, write, read } = harness();
    const rec64 = (op, id) => { const r = new Uint8Array(64); put32(r, 0, op); put32(r, 4, id); return r; };
    const sa = unhex('02000050c0a80001', 16); // AF_INET 192.168.0.1:80

    // connect (op 3): +0x10 fd, +0x14 sockaddr[16], +0x24 len -> +0x28 ret
    const cReq = rec64(SOCK.connect, 0x201);
    put32(cReq, 0x10, 7); cReq.set(sa, 0x14); put32(cReq, 0x24, 16);
    net.queue = [0];
    svc.receive(3, cReq);
    const cCall = net.calls.at(-1), cRep = out.at(-1);
    ok(cCall[0] === 'connect' && cCall[1] === 7 && hex(cCall[2]) === hex(sa) && cCall[3] === 16, 'connect forwards fd, sockaddr[16], len');
    ok(cRep.port === 4 && u32(cRep.b, 4) === 0x201 && cRep.b[0xc] === 1 && i32(cRep.b, 0x28) === 0, 'connect writes ret 0 at +0x28');
    // connect pending + error return (-1)
    svc.receive(3, cReq);
    const cSlot = svc.slots.findIndex((s) => s && s.op === SOCK.connect);
    svc.finish(cSlot, -1);
    ok(i32(out.at(-1).b, 0x28) === -1, 'connect error return (-1) written at +0x28');

    // sendto (op 7): +0x10 fd, +0x14 MN buf, +0x18 len, +0x1c flags, +0x20 sockaddr[16], +0x30 addrlen -> +0x34 ret
    write(0x63fe4000, Uint8Array.from('ping', (c) => c.charCodeAt(0)));
    const stReq = rec64(SOCK.sendto, 0x202);
    put32(stReq, 0x10, 8); put32(stReq, 0x14, 0x63fe4000); put32(stReq, 0x18, 4); put32(stReq, 0x1c, 0x40);
    stReq.set(sa, 0x20); put32(stReq, 0x30, 16);
    net.queue = [4];
    svc.receive(3, stReq);
    const stCall = net.calls.at(-1), stRep = out.at(-1);
    ok(stCall[0] === 'sendto' && stCall[1] === 8 && latin1(stCall[2]) === 'ping' && stCall[3] === 0x40 && hex(stCall[4]) === hex(sa) && stCall[5] === 16,
      'sendto reads MN buf and forwards fd, data, flags, sockaddr, addrlen');
    ok(stRep.port === 4 && u32(stRep.b, 4) === 0x202 && stRep.b[0xc] === 1 && i32(stRep.b, 0x34) === 4, 'sendto writes ret at +0x34');
    net.queue = [-1];
    svc.receive(3, stReq);
    ok(i32(out.at(-1).b, 0x34) === -1, 'sendto error return (-1) written at +0x34');

    // shutdown (op 10): +0x10 fd, +0x14 how -> +0x18 ret
    const shReq = rec64(SOCK.shutdown, 0x203);
    put32(shReq, 0x10, 7); put32(shReq, 0x14, 2);
    net.queue = [0];
    svc.receive(3, shReq);
    const shCall = net.calls.at(-1), shRep = out.at(-1);
    ok(shCall[0] === 'shutdown' && shCall[1] === 7 && shCall[2] === 2 && i32(shRep.b, 0x18) === 0 && shRep.b[0xc] === 1,
      'shutdown forwards fd, how and writes ret at +0x18');
    net.queue = [-1];
    svc.receive(3, shReq);
    ok(i32(out.at(-1).b, 0x18) === -1, 'shutdown error return (-1) written at +0x18');

    // setsockopt (op 14): +0x10 fd, +0x14 level, +0x18 name, +0x1c MN buf, +0x20 len -> +0x24 ret
    write(0x63fe4100, unhex('01000000'));
    const ssReq = rec64(SOCK.setsockopt, 0x204);
    put32(ssReq, 0x10, 7); put32(ssReq, 0x14, 1); put32(ssReq, 0x18, 2); put32(ssReq, 0x1c, 0x63fe4100); put32(ssReq, 0x20, 4);
    net.queue = [0];
    svc.receive(3, ssReq);
    const ssCall = net.calls.at(-1), ssRep = out.at(-1);
    ok(ssCall[0] === 'setsockopt' && ssCall[1] === 7 && ssCall[2] === 1 && ssCall[3] === 2 && hex(ssCall[4]) === '01000000',
      'setsockopt reads MN buf and forwards fd, level, name, optval');
    ok(u32(ssRep.b, 4) === 0x204 && ssRep.b[0xc] === 1 && i32(ssRep.b, 0x24) === 0, 'setsockopt writes ret at +0x24');
    net.queue = [-1];
    svc.receive(3, ssReq);
    ok(i32(out.at(-1).b, 0x24) === -1, 'setsockopt error return (-1) written at +0x24');

    // getsockopt (op 13): +0x10 fd, +0x14 level, +0x18 name, +0x1c MN buf, +0x20 len -> +0x20 len, +0x24 ret
    const gsReq = rec64(SOCK.getsockopt, 0x205);
    put32(gsReq, 0x10, 7); put32(gsReq, 0x14, 1); put32(gsReq, 0x18, 4); put32(gsReq, 0x1c, 0x63fe4200); put32(gsReq, 0x20, 8);
    net.queue = [unhex('05000000')];
    svc.receive(3, gsReq);
    const gsCall = net.calls.at(-1), gsRep = out.at(-1);
    ok(gsCall[0] === 'getsockopt' && gsCall[1] === 7 && gsCall[2] === 1 && gsCall[3] === 4 && gsCall[4] === 8,
      'getsockopt forwards fd, level, name, len');
    ok(hex(read(0x63fe4200, 4)) === '05000000' && u32(gsRep.b, 0x20) === 4 && i32(gsRep.b, 0x24) === 0,
      'getsockopt writes optval to MN buf, updates +0x20 len, and writes 0 at +0x24');
    net.queue = [-1];
    svc.receive(3, gsReq);
    ok(i32(out.at(-1).b, 0x24) === -1, 'getsockopt error return (-1) written at +0x24');
    net.queue = [new Uint8Array(9)];
    ok(throws(() => svc.receive(3, gsReq)), 'getsockopt returning more bytes than requested len throws');

    // memory-required ops throw without mem
    const noMem = new A53Isc({ send: () => {}, net });
    ok(throws(() => noMem.receive(3, stReq)) && throws(() => noMem.receive(3, ssReq)) && throws(() => noMem.receive(3, gsReq)),
      'sendto, setsockopt and getsockopt throw without memory');
  }

  { // isc_cgi: the recorded GET
    const { svc, out, write, read, pool } = harness();
    let res = null;
    svc.cgiRequest({ method: 'GET', uri: '/get_commandlist.cgi?a=1', remote: '127.0.0.1' }, (r) => { res = r; });
    const rec = (h, n) => unhex(h, n);
    const inq = out[0], A = rec(REC.cgi.inquire, 32);
    ok(inq.port === 12 && inq.b.length === 32 && hex(inq.b.subarray(0, 2)) === hex(A.subarray(0, 2)) && u32(inq.b, 4) === u32(A, 4) && u32(inq.b, 0x18) === 0,
      'the inquiry on port 12: block 2, size 0x4000, +0x18 0, as recorded (the A53\'s other bytes are stack)');
    svc.receive(16, rec(REC.cgi.inquire, 32));            // the MN's accept: the record back, +0x18 0
    const info = read(POOL_MN + 0x2000, CGI_INFO), note = out[1];
    ok(u32(info, 0) === 1 && u32(info, 4) === 0 && u32(info, 0xc) === 1 && latin1(info.subarray(0x14, 0x14 + u32(info, 0x10))) === '/get_commandlist.cgi?a=1' && latin1(info.subarray(0x3414, 0x341d)) === '127.0.0.1',
      'the info block in the buffer: kind 1, no body, GET, the URI, REMOTE_ADDR, as the MN read it live');
    const N = rec(REC.cgi.note, 16);
    ok(note.port === 11 && note.b.length === 16 && hex(note.b.subarray(0, 2)) === hex(N.subarray(0, 2)) && hex(note.b.subarray(4, 16)) === hex(N.subarray(4, 16)),
      'port 11: the handle\'s first 16 bytes with +8 the A53 physical address 0x2_a3fe2000, as recorded');
    svc.receive(13, new Uint8Array(32));
    ok(out.length === 2, 'the MN\'s acceptance on port 13 is not answered');
    const body = 'Content-Type: text/plain\r\n\r\nMN peer answered /get_commandlist.cgi?a=1\n';
    const R = new Uint8Array(0x10 + body.length);
    new DataView(R.buffer).setUint32(4, body.length, true); new DataView(R.buffer).setUint32(8, body.length, true);
    R.set(Uint8Array.from(body, (c) => c.charCodeAt(0)), 0x10);
    write(POOL_MN + 0x2000, R);
    svc.receive(12, rec(REC.cgi.inquire, 32));
    const ack = out[2], K = rec(REC.cgi.ack, 32);
    ok(ack.port === 16 && hex(ack.b.subarray(0, 2)) === hex(K.subarray(0, 2)) && hex(ack.b.subarray(4, 16)) === hex(K.subarray(4, 16)) && u32(ack.b, 0x18) === 0,
      'the reply chunk\'s port-16 ack: block, size, +8 the physical address, +0x18 0, as recorded (+0x10 is the A53\'s user address)');
    ok(res === null, 'no result before the chunk\'s port-11 notice');
    svc.receive(11, rec(REC.cgi.inquire, 16));
    ok(out[3].port === 13 && hex(out[3].b) === hex(new Uint8Array(32)), 'port 13 {0, 0}, as recorded');
    ok(res && res.slot === 0 && latin1(res.data) === body && pool.freed.length === 1, 'the request completes with the chunk\'s data and slot, the buffer freed');
    ok(throws(() => svc.receive(11, new Uint8Array(16))), 'a CGI message with no request in flight throws');
  }

  { // isc_cgi: the recorded POST's info block, chunks, order
    const { svc, out, write, read } = harness();
    let res = null;
    svc.cgiRequest({ method: 'POST', uri: '/set_utctimediff.cgi', body: 'k=v&x=yz', remote: '127.0.0.1' }, (r) => { res = r; });
    ok(throws(() => svc.receive(13, new Uint8Array(32))), 'a port-13 message while the inquiry waits for port 16 throws');
    svc.receive(16, out[0].b);
    const info = read(POOL_MN + 0x2000, CGI_INFO);
    ok(u32(info, 0) === 1 && u32(info, 4) === 8 && u32(info, 8) === 8 && u32(info, 0xc) === 2 && latin1(info.subarray(0x414, 0x41c)) === 'k=v&x=yz',
      'the POST info block: kind 1, content length 8, chunk 8, method 2, the body at +0x414, as the MN read it live');
    svc.receive(13, new Uint8Array(32));
    const two = (s, total) => { const R = new Uint8Array(0x10 + s.length), v = new DataView(R.buffer); v.setUint32(4, total, true); v.setUint32(8, s.length, true); v.setUint32(12, 3, true); R.set(Uint8Array.from(s, (c) => c.charCodeAt(0)), 0x10); return R; };
    write(POOL_MN + 0x2000, two('abc', 6)); svc.receive(12, out[0].b); svc.receive(11, out[0].b.subarray(0, 16));
    ok(res === null, 'a first chunk short of the total does not finish');
    write(POOL_MN + 0x2000, two('def', 6)); svc.receive(12, out[0].b); svc.receive(11, out[0].b.subarray(0, 16));
    ok(res && latin1(res.data) === 'abcdef' && res.slot === 3, 'the chunks are joined up to the total');
    ok(throws(() => svc.cgiRequest({ method: 'PUT', uri: '/x.cgi' }, null)), 'a method other than GET and POST throws');
  }

  { // isc_cgi: multi-chunk POST (3 chunks) and multi-chunk reply (3 chunks)
    const { svc, out, write, read, pool } = harness();
    const totalReq = CGI_CHUNK * 2 + 17;
    const reqBody = Uint8Array.from({ length: totalReq }, (_, i) => (i * 37 + 11) & 0xff);
    let res = null;
    svc.cgiRequest({ method: 'POST', uri: '/upload.cgi?n=3', body: reqBody, remote: '10.0.0.2', log: 'oi' }, (r) => { res = r; });

    // Chunk 1: kind 1, URI present, first 0x3000 bytes
    const inq1 = out.at(-1);
    ok(inq1.port === PORT.CGI_HANDLE && inq1.b.length === 32, 'multi-chunk POST chunk 1 sends p12 inquiry');
    svc.receive(PORT.CGI_ACK, inq1.b);
    const info1 = read(POOL_MN + 0x2000, CGI_INFO);
    ok(u32(info1, 0) === 1 && u32(info1, 4) === totalReq && u32(info1, 8) === CGI_CHUNK && u32(info1, 0xc) === 2,
      'chunk 1 info: kind 1, total content length, chunk 0x3000, POST');
    ok(latin1(info1.subarray(0x14, 0x14 + u32(info1, 0x10))) === '/upload.cgi?n=3', 'chunk 1 carries URI');
    ok(info1[0x414] === reqBody[0] && info1[0x414 + CGI_CHUNK - 1] === reqBody[CGI_CHUNK - 1], 'chunk 1 carries bytes [0..0x3000)');
    ok(out.at(-1).port === PORT.CGI_DATA && out.at(-1).b.length === 16, 'chunk 1 sends p11 notice');
    svc.receive(PORT.CGI_RESULT, new Uint8Array(32));

    // Chunk 2: kind 2, no URI, next 0x3000 bytes
    const inq2 = out.at(-1);
    ok(inq2.port === PORT.CGI_HANDLE && inq2.b.length === 32, 'after chunk 1 p13, sends p12 inquiry for chunk 2');
    svc.receive(PORT.CGI_ACK, inq2.b);
    const info2 = read(POOL_MN + 0x2000, CGI_INFO);
    ok(u32(info2, 0) === 2 && u32(info2, 4) === totalReq && u32(info2, 8) === CGI_CHUNK && u32(info2, 0xc) === 2 && u32(info2, 0x10) === 0,
      'chunk 2 info: kind 2, total content length, chunk 0x3000, POST, uriLen 0');
    ok(info2[0x414] === reqBody[CGI_CHUNK] && info2[0x414 + CGI_CHUNK - 1] === reqBody[CGI_CHUNK * 2 - 1], 'chunk 2 carries bytes [0x3000..0x6000)');
    svc.receive(PORT.CGI_RESULT, new Uint8Array(32));

    // Chunk 3: kind 2, final 17 bytes
    const inq3 = out.at(-1);
    ok(inq3.port === PORT.CGI_HANDLE, 'after chunk 2 p13, sends p12 inquiry for chunk 3');
    svc.receive(PORT.CGI_ACK, inq3.b);
    const info3 = read(POOL_MN + 0x2000, CGI_INFO);
    ok(u32(info3, 0) === 2 && u32(info3, 4) === totalReq && u32(info3, 8) === 17 && u32(info3, 0x10) === 0,
      'chunk 3 info: kind 2, total content length, chunk 17, uriLen 0');
    let bodyMatch = true;
    for (let i = 0; i < 17; i++) if (info3[0x414 + i] !== reqBody[CGI_CHUNK * 2 + i]) bodyMatch = false;
    ok(bodyMatch, 'chunk 3 carries final 17 bytes verbatim');
    const beforeFinalTaken = out.length;
    svc.receive(PORT.CGI_RESULT, new Uint8Array(32));
    ok(out.length === beforeFinalTaken, 'after final request chunk p13, no further p12 inquiry is sent');

    // Multi-chunk reply: 3 chunks (2 full 0x3070 chunks + 23-byte tail)
    const maxReply = CGI_REPLY - CGI_DATA;
    const totalRep = maxReply * 2 + 23;
    const repData = Uint8Array.from({ length: totalRep }, (_, i) => (i * 19 + 5) & 0xff);
    const sendReplyChunk = (slice) => {
      const R = new Uint8Array(CGI_DATA + slice.length);
      put32(R, 4, totalRep); put32(R, 8, slice.length); put32(R, 0xc, 5);
      R.set(slice, CGI_DATA);
      write(POOL_MN + 0x2000, R);
      svc.receive(PORT.CGI_HANDLE, inq1.b);
      ok(out.at(-1).port === PORT.CGI_ACK && u32(out.at(-1).b, 0x18) === 0, 'reply chunk acked on p16 with +0x18 0');
      svc.receive(PORT.CGI_DATA, inq1.b.subarray(0, 16));
      ok(out.at(-1).port === PORT.CGI_RESULT && u32(out.at(-1).b, 4) === 0, 'reply chunk completed on p13 with +4 0');
    };
    sendReplyChunk(repData.subarray(0, maxReply));
    ok(res === null, 'not done after reply chunk 1 of 3');
    sendReplyChunk(repData.subarray(maxReply, maxReply * 2));
    ok(res === null, 'not done after reply chunk 2 of 3');
    sendReplyChunk(repData.subarray(maxReply * 2));
    ok(res && res.slot === 5 && res.data.length === totalRep && pool.freed.length === 1, '3-chunk reply completes with full length, slot 5, buffer freed');
    let repMatch = true;
    for (let i = 0; i < totalRep; i++) if (res.data[i] !== repData[i]) repMatch = false;
    ok(repMatch, '3-chunk reply bytes reassembled verbatim');
  }

  { // isc_cgi: no step that throws leaks a pool buffer (a pool that counts its live handles and refuses a double free)
    const counting = (out) => {
      const mem = new Map(), live = new Set(); let next = 0, room = Infinity, sendFails = false;
      const pool = { live, alloc: (size) => { if (!room--) return null; const h = { block: ++next, size, addr: POOL_MN + next * 0x4000 }; live.add(h); return h; },
        free: (h) => { if (!live.delete(h)) throw new Error('double free'); }, set room(n) { room = n; } };
      const read = (a, n) => Uint8Array.from({ length: n }, (_, i) => mem.get(a + i) ?? 0);
      const write = (a, b) => b.forEach((x, i) => mem.set(a + i, x));
      const svc = new A53Isc({ send: (node, port, b) => { if (sendFails) throw new Error('send'); out.push({ node, port, b: Uint8Array.from(b) }); }, mem: { read, write }, pool });
      return { svc, pool, write, failSend: (v) => { sendFails = v; } };
    };
    const reply = (s, total) => { const R = new Uint8Array(CGI_DATA + s.length), v = new DataView(R.buffer); v.setUint32(4, total, true); v.setUint32(8, s.length, true); R.set(Uint8Array.from(s, (c) => c.charCodeAt(0)), CGI_DATA); return R; };
    const toChunk = (svc, out) => { svc.receive(PORT.CGI_ACK, out.at(-1).b); svc.receive(PORT.CGI_RESULT, new Uint8Array(32)); };

    { // a message out of place changes nothing: the request goes on with the one buffer and frees it at the end
      const out = [], { svc, pool, write } = counting(out);
      let res = null;
      svc.cgiRequest({ method: 'GET', uri: '/a.cgi' }, (r) => { res = r; });
      ok(throws(() => svc.receive(PORT.CGI_RESULT, new Uint8Array(32))) && throws(() => svc.receive(PORT.CGI_ACK, new Uint8Array(16))),
        'a wrong port or length on the inquiry throws');
      ok(pool.live.size === 1 && svc.cgi && svc.cgi.state === 'ack', 'the out-of-place message leaves the request and its one buffer in flight');
      toChunk(svc, out);
      const h = svc.cgi.h, wrong = Uint8Array.from(out[0].b); wrong[0] ^= 0xff;
      ok(throws(() => svc.receive(PORT.CGI_HANDLE, wrong)) && pool.live.size === 1 && svc.cgi.state === 'chunk', 'a reply for another block throws and changes nothing');
      write(h.addr, reply('ok', 2)); svc.receive(PORT.CGI_HANDLE, out[0].b); svc.receive(PORT.CGI_DATA, out[0].b.subarray(0, 16));
      ok(res && latin1(res.data) === 'ok' && pool.live.size === 0 && svc.cgi === null, 'the request still completes and frees its buffer');
    }

    { // a request the service cannot encode throws up front, idle or queued, and never takes a buffer
      const out = [], { svc, pool, write } = counting(out);
      ok(throws(() => svc.cgiRequest({ method: 'GET', uri: '/a.cgi', remote: '一' }, null)) && pool.live.size === 0 && svc.cgi === null,
        'a non-latin1 REMOTE_ADDR throws from cgiRequest with no buffer taken');
      ok(throws(() => svc.cgiRequest({ method: 'GET' }, null)) && pool.live.size === 0, 'a request with no URI throws with no buffer taken');
      let res = null;
      svc.cgiRequest({ method: 'GET', uri: '/a.cgi' }, (r) => { res = r; });
      ok(throws(() => svc.cgiRequest({ method: 'PUT', uri: '/b.cgi' }, null)) && throws(() => svc.cgiRequest({ method: 'GET', uri: '/一' }, null)),
        'a bad request behind one in flight throws at once');
      toChunk(svc, out);
      write(svc.cgi.h.addr, reply('ok', 2)); svc.receive(PORT.CGI_HANDLE, out[0].b); svc.receive(PORT.CGI_DATA, out[0].b.subarray(0, 16));
      ok(res && pool.live.size === 0 && svc.cgi === null && svc.cgiQueue.length === 0, 'the request in flight completes, frees its buffer, and nothing bad is left queued');
    }

    { // a reply chunk longer than the buffer ends the request: its buffer freed, the next request started
      const out = [], { svc, pool, write } = counting(out);
      svc.cgiRequest({ method: 'GET', uri: '/a.cgi' }, null);
      svc.cgiRequest({ method: 'GET', uri: '/b.cgi' }, null);
      toChunk(svc, out);
      const first = svc.cgi.h;
      write(first.addr, reply('', CGI_REPLY)); write(first.addr + 8, Uint8Array.of(0, 0x40));   // chunk length 0x4000
      svc.receive(PORT.CGI_HANDLE, out[0].b);
      ok(throws(() => svc.receive(PORT.CGI_DATA, out[0].b.subarray(0, 16))), 'a reply chunk over 0x3070 bytes throws');
      ok(!pool.live.has(first) && pool.live.size === 1 && svc.cgi && svc.cgi.h !== first && out.at(-1).port === PORT.CGI_HANDLE,
        'the oversized chunk frees the request\'s buffer and starts the queued one with a buffer of its own');
    }

    { // a refusal whose next request finds the pool empty: both buffers accounted for, nothing in flight
      const out = [], { svc, pool } = counting(out);
      svc.cgiRequest({ method: 'GET', uri: '/a.cgi' }, null);
      svc.cgiRequest({ method: 'GET', uri: '/b.cgi' }, null);
      pool.room = 0;
      const bad = Uint8Array.from(out[0].b); put32(bad, 0x18, 1);
      ok(throws(() => svc.receive(PORT.CGI_ACK, bad)) && pool.live.size === 0 && svc.cgi === null, 'a refused inquiry frees its buffer even when the next request cannot start');
    }

    { // completion: the done callback runs even when the next request cannot start
      const out = [], { svc, pool, write } = counting(out);
      let res = null;
      svc.cgiRequest({ method: 'GET', uri: '/a.cgi' }, (r) => { res = r; });
      svc.cgiRequest({ method: 'GET', uri: '/b.cgi' }, null);
      toChunk(svc, out);
      write(svc.cgi.h.addr, reply('ok', 2)); svc.receive(PORT.CGI_HANDLE, out[0].b);
      pool.room = 0;
      ok(throws(() => svc.receive(PORT.CGI_DATA, out[0].b.subarray(0, 16))) && res && latin1(res.data) === 'ok' && pool.live.size === 0 && svc.cgi === null,
        'a completed request reports its data and frees its buffer though the next one finds no buffer');
    }

    { // a failed send of the inquiry frees the buffer that step took
      const out = [], { svc, pool, failSend } = counting(out);
      failSend(true);
      ok(throws(() => svc.cgiRequest({ method: 'GET', uri: '/a.cgi' }, null)) && pool.live.size === 0 && svc.cgi === null, 'an inquiry whose send throws frees its buffer');
    }
  }

  { // isc_cgi: error on chunk ack / chunk result frees buffer and advances queue
    const { svc, out, pool } = harness();
    svc.cgiRequest({ method: 'POST', uri: '/a.cgi', body: 'a'.repeat(CGI_CHUNK + 5) }, null);
    svc.cgiRequest({ method: 'GET', uri: '/b.cgi' }, null);
    // Accept chunk 1, then refuse chunk 2's p16 inquiry ack
    svc.receive(PORT.CGI_ACK, out[0].b);
    svc.receive(PORT.CGI_RESULT, new Uint8Array(32));
    const inq2 = out.at(-1);
    const badAck = Uint8Array.from(inq2.b); put32(badAck, 0x18, 1);
    ok(throws(() => svc.receive(PORT.CGI_ACK, badAck)), 'non-zero p16 ack on chunk 2 throws');
    ok(pool.freed.length === 1 && out.at(-1).port === PORT.CGI_HANDLE, 'refused p16 frees buffer and starts queued request');

    // Accept queued GET's inquiry, then refuse its p13 result
    svc.receive(PORT.CGI_ACK, out.at(-1).b);
    const badRes = new Uint8Array(32); put32(badRes, 4, 1);
    ok(throws(() => svc.receive(PORT.CGI_RESULT, badRes)), 'non-zero p13 result throws');
    ok(pool.freed.length === 2 && svc.cgi === null, 'refused p13 frees buffer and clears in-flight CGI');
  }

  { // hhhr (ports 30/31 -> node 0; docs/a53-spec.md §9, hhhr.dis 0x133a0 D, run-isc.sh X)
    const { svc, out, hhhr } = harness();
    ok(PORT.HHHR_REQ === 30 && PORT.HHHR_REP === 31 && NODE_CPU0 === 0 && NODE_CPU1 === 1 && HHHR_REQ === 48 && HHHR_REP === 112,
      'hhhr port, node and length constants match docs/a53-spec.md §9');

    // Live-evidenced 48-byte all-zero request (count 0) -> 112-byte reply on port 31 to node 0
    const zeroReq = new Uint8Array(HHHR_REQ);
    svc.receive(PORT.HHHR_REQ, zeroReq);
    ok(hhhr.calls.length === 1 && hhhr.calls[0].length === HHHR_REQ && hex(hhhr.calls[0]) === hex(zeroReq),
      'port-30 count-0 request forwards 48 bytes to hhhr back end');
    ok(out.length === 1 && out[0].node === NODE_CPU0 && out[0].port === PORT.HHHR_REP && out[0].b.length === HHHR_REP,
      'hhhr replies 112 bytes on port 31 to node 0 (CPU 0)');

    // Non-zero 48-byte request and custom 112-byte reply forwarded verbatim
    const req = Uint8Array.from({ length: HHHR_REQ }, (_, i) => (i * 7 + 3) & 0xff);
    const rep = Uint8Array.from({ length: HHHR_REP }, (_, i) => (i * 13 + 1) & 0xff);
    hhhr.queue.push(rep);
    svc.receive(PORT.HHHR_REQ, req);
    ok(hhhr.calls.length === 2 && hex(hhhr.calls[1]) === hex(req), 'port-30 payload forwarded verbatim');
    ok(out.length === 2 && out[1].node === NODE_CPU0 && out[1].port === PORT.HHHR_REP && hex(out[1].b) === hex(rep),
      'hhhr 112-byte reply forwarded verbatim to node 0 port 31');

    // Refusal cases: wrong request length, missing back end, wrong reply length/type
    ok(throws(() => svc.receive(PORT.HHHR_REQ, new Uint8Array(47))) && throws(() => svc.receive(PORT.HHHR_REQ, new Uint8Array(49))),
      'a port-30 request that is not 48 bytes throws');
    const noHhhr = new A53Isc({ send: () => {} });
    ok(throws(() => noHhhr.receive(PORT.HHHR_REQ, zeroReq)), 'port-30 request without hhhr back end throws');
    hhhr.queue.push(new Uint8Array(111));
    ok(throws(() => svc.receive(PORT.HHHR_REQ, zeroReq)), 'hhhr reply shorter than 112 bytes throws');
    hhhr.queue.push(new Uint8Array(113));
    ok(throws(() => svc.receive(PORT.HHHR_REQ, zeroReq)), 'hhhr reply longer than 112 bytes throws');
    hhhr.queue.push(null);
    ok(throws(() => svc.receive(PORT.HHHR_REQ, zeroReq)), 'non-Uint8Array hhhr reply throws');

    // Unverified daemon ports in docs/a53-spec.md §9 remain refused, and the A53's own sending ports have no service
    const unverifiedPorts = [2, 8, 14, 15, 19, 21, 29, 32, 47, 49];
    ok(unverifiedPorts.every((p) => throwsWith(() => svc.receive(p, new Uint8Array(8)), 'no service')),
      'unverified daemon ports (dbgterm, isc_test, sccore 14/32) and the A53\'s sending ports 2, 8, 19, 21, 29 have no service');
  }

  { // isc_file: the recorded GET, field by field (docs/a53-spec.md 9.2)
    const { svc, out, read, write } = harness();
    const fieldsMatch = (b, h) => {
      const R = unhex(h, 32), cmd = R[2] | (R[3] << 8);
      return b.length === 32 && hex(b.subarray(0, 4)) === hex(R.subarray(0, 4)) && FILE_FIELDS[cmd].every((o) => u32(b, o) === u32(R, o));
    };
    const answer = (h) => { const a = unhex(h, 32); put32(a, 4, FILE_TOKEN); return a; };
    let res = null;
    svc.fileRequest({ uri: '/DCIM/100OLYMP/P1010001.JPG' }, (r) => { res = r; });
    let bad = 0;
    REC_FILE.get.forEach(([req, ans], i) => {
      const got = out[i];
      if (!(got && got.node === NODE_CPU1 && got.port === PORT.FILE_REQ && fieldsMatch(got.b, req))) { bad++; t.bad.push(`file record ${i}: ${got ? hex(got.b) : 'none'} != ${req}`); }
      if (i === 3) write(FILE_WIN + FILE_DATA, Uint8Array.from(REC_FILE.body, (c) => c.charCodeAt(0)));
      svc.receive(PORT.FILE_REP, answer(ans));
    });
    ok(bad === 0 && out.length === 5, 'the five calls of a GET (attributes, size, open, read, close) carry the recorded fields, port 5 to node 1');
    ok(latin1(read(FILE_WIN, 30)) === 'C:\\DCIM\\100OLYMP\\P1010001.JPG\0' && latin1(read(FILE_WIN + FILE_MODE, 3)) === 'dr\0',
      'the path (drive C for slot 0, backslashes) and the mode "dr" in the window, as FILEISCAM read them live');
    ok(res && latin1(res.path) === 'C:\\DCIM\\100OLYMP\\P1010001.JPG' && latin1(res.out) === `Content-type: image/jpeg\nContent-Length: 26\n\n${REC_FILE.body}`,
      'the output: the header lines and the 26 bytes, as wget received them live');
    const altered = Uint8Array.from(out[3].b); put32(altered, 0x10, 25);
    ok(!fieldsMatch(altered, REC_FILE.get[3][0]), 'negative control: a read count off by one does not match the record');

    res = null;
    svc.fileRequest({ uri: '/DCIM/100OLYMP/P9999999.JPG' }, (r) => { res = r; });
    ok(fieldsMatch(out[5].b, REC_FILE.miss[0]), 'the miss\'s attributes call as recorded');
    svc.receive(PORT.FILE_REP, answer(REC_FILE.miss[1]));
    ok(res && res.out === null && out.length === 6, 'a failed attributes call ends the GET with no output and no further call (lighttpd answered 500, X)');

    res = null;
    svc.fileRequest({ uri: '//DCIM/100OLYMP/P1010001.JPG' }, (r) => { res = r; });
    ok(latin1(read(FILE_WIN, 30)) === 'C:\\DCIM\\100OLYMP\\P1010001.JPG\0' && fieldsMatch(out[6].b, REC_FILE.get[0][0]), 'a leading // gives the same path (X)');
    const dir = answer(REC_FILE.get[0][1]); put32(dir, 0xc, 0x10);
    svc.receive(PORT.FILE_REP, dir);
    ok(res && res.out === null && out.length === 7, 'a directory (attribute bit 0x10) ends the GET with no output');
  }

  { // isc_file: slot, long and short reads, open failure, queue, method, refusals
    const { svc, out, read, write } = harness();
    const reply = (fields) => { const b = Uint8Array.from(out.at(-1).b); b[0] = 1; for (const [o, v] of Object.entries(fields)) put32(b, +o, v); return b; };
    // a CGI request whose reply carries slot 1: the next GET names drive D (isc_cgi 0x118ec, isc_file 0x13d24)
    svc.cgiRequest({ method: 'GET', uri: '/x.cgi' }, null);
    svc.receive(16, out[0].b); svc.receive(13, new Uint8Array(32));
    const R = new Uint8Array(0x12); put32(R, 4, 2); put32(R, 8, 2); put32(R, 0xc, 1); write(POOL_MN + 0x2000, R);
    svc.receive(12, out[0].b); svc.receive(11, out[0].b.subarray(0, 16));
    ok(svc.cgiSlot === 1, 'the CGI reply\'s slot word is kept');
    let res = null;
    const n0 = out.length;
    svc.fileRequest({ uri: '/DCIM/A.ORF/' }, (r) => { res = r; });
    ok(latin1(read(FILE_WIN, 14)) === 'D:\\DCIM\\A.ORF\0', 'slot 1 gives drive D; one trailing backslash dropped');
    let queued = null;
    svc.fileRequest({ uri: '/B.MOV' }, (r) => { queued = r; });
    ok(out.length === n0 + 1, 'a second GET waits for the one in flight');
    svc.receive(PORT.FILE_REP, reply({ 0xc: 0x20, 0x10: 0 }));
    const size = FILE_SDRW + 5;
    svc.receive(PORT.FILE_REP, reply({ 0x10: size, 0x14: 0 }));
    svc.receive(PORT.FILE_REP, reply({ 0x10: 0x77 }));
    ok(u32(out.at(-1).b, 0x10) === FILE_SDRW && u32(out.at(-1).b, 0x14) === 0x77, 'a file over SDRW_BUF_SIZE is read 0x80000 bytes first, with the open\'s handle');
    write(FILE_WIN + FILE_DATA, Uint8Array.of(0xaa, 0xbb));
    svc.receive(PORT.FILE_REP, reply({ 0x18: FILE_SDRW }));
    ok(u32(out.at(-1).b, 2) === FILE_CMD.read && u32(out.at(-1).b, 0x10) === 5, 'then the remaining 5 bytes');
    const k2 = reply({ 0x18: 5 }); k2[0] = 2;
    ok(throwsWith(() => svc.receive(PORT.FILE_REP, k2), 'kind 2'), 'a kind-2 record (the call-back) throws');
    const k0 = reply({ 0x18: 5 }); k0[0] = 0;
    ok(throwsWith(() => svc.receive(PORT.FILE_REP, k0), 'kind 0'), 'a kind-0 record throws');
    const other = reply({ 0x18: 5 }); other[2] = 2;
    ok(throwsWith(() => svc.receive(PORT.FILE_REP, other), 'cmd 2, not 3'), 'an answer to another call throws');
    const tok = reply({ 0x18: 5 }); put32(tok, 4, 0x1234);
    ok(throwsWith(() => svc.receive(PORT.FILE_REP, tok), 'record 0x1234') && throwsWith(() => svc.receive(PORT.FILE_REP, new Uint8Array(31)), '31 bytes'),
      'an answer for another record, or not 32 bytes, throws');
    svc.receive(PORT.FILE_REP, reply({ 0x18: 4 }));
    ok(u32(out.at(-1).b, 0) >>> 16 === FILE_CMD.close && u32(out.at(-1).b, 8) === 0x77, 'after the refusals the request goes on; a short read closes the file');
    svc.receive(PORT.FILE_REP, reply({ 0xc: 0 }));
    ok(res && res.out.length === `Content-type: image/x-olympus-orf\nContent-Length: ${size}\n\n`.length + FILE_SDRW && res.out.at(-FILE_SDRW) === 0xaa,
      'the output: the header (ORF) and the full first chunk, not the short one');
    ok(out.at(-1).port === PORT.FILE_REQ && u32(out.at(-1).b, 0) >>> 16 === FILE_CMD.attributes && latin1(read(FILE_WIN, 9)) === 'D:\\B.MOV\0', 'the queued GET starts');
    svc.receive(PORT.FILE_REP, reply({ 0xc: 0x20, 0x10: 0 }));
    svc.receive(PORT.FILE_REP, reply({ 0x10: 3, 0x14: 0 }));
    const n1 = out.length;
    svc.receive(PORT.FILE_REP, reply({ 0x10: 0 }));
    ok(queued && latin1(queued.out) === 'Content-type: video/quicktime\nContent-Length: 3\n\n' && out.length === n1, 'a failed open: the header lines only, no close');
    res = null;
    svc.fileRequest({ uri: '/C.JPG', method: 'POST' }, (r) => { res = r; });
    ok(res && res.out === null && out.length === n1, 'not a GET: no output, no call');
    ok(throws(() => svc.receive(PORT.FILE_REP, new Uint8Array(32))), 'a port-6 record with no GET in flight throws');
  }

  { // isc_olnet: the recorded requests and answers (docs/a53-spec.md 9.2)
    const { svc, out, olnet, read, write } = harness();
    let bad = 0;
    REC_OLNET.forEach(({ cmd, data, ans, rep }, i) => {
      const req = new Uint8Array(360); put32(req, 0, cmd); put32(req, 4, data.length / 2); req.set(unhex(data), 8);
      write(POOL_MN + 0x2000, req);
      olnet.queue.push(rep);
      svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24));
      const call = olnet.calls[i], got = out[i];
      if (!(call[0] === cmd && hex(call[1]) === data)) { bad++; t.bad.push(`olnet ${i}: back end called with ${call[0]} ${hex(call[1])}`); }
      if (hex(read(POOL_MN + 0x2000, 32)) !== hex(unhex(ans, 32))) { bad++; t.bad.push(`olnet ${i}: answer ${hex(read(POOL_MN + 0x2000, 32))}`); }
      if (!(got.node === NODE_CPU1 && got.port === PORT.OLNET_ANS && hex(got.b.subarray(0, 16)) === '02000000001000000020fea302000000')) { bad++; t.bad.push(`olnet ${i}: handle ${hex(got.b)}`); }
    });
    ok(bad === 0, 'five recorded requests: the back end gets cmd and data, the answer header and the port-19 handle are as recorded');
    ok(u32(read(POOL_MN + 0x2000, 12), 8) === 16, 'a cmd with no answer keeps the previous length (CONFIG after GET_IP, X)');
    { // the kept answer with data that is not zero
      const r = new Uint8Array(360); put32(r, 0, OLNET_CMD.GET_IP); write(POOL_MN + 0x2000, r);
      olnet.queue.push({ result: 0, data: Uint8Array.from({ length: 16 }, (_, k) => k + 1) });
      svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24));
      put32(r, 0, OLNET_CMD.LOG_LEVEL); write(POOL_MN + 0x2000, r);
      olnet.queue.push({ result: 5 });
      svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24));
      ok(hex(read(POOL_MN + 0x2000, 28)) === '008000000500000010000000' + '0102030405060708090a0b0c0d0e0f10',
        'the next cmd\'s header keeps that length and those bytes, with its own result');
    }
    const req = new Uint8Array(360); put32(req, 0, OLNET_CMD.SCAN_RESULTS); write(POOL_MN + 0x2000, req);
    olnet.queue.push({ result: 0, data: Uint8Array.of(1), extra: new Uint8Array(OLNET_EXTRA).fill(0x5a) });
    svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24));
    ok(read(POOL_MN + 0x2000 + 0x20, OLNET_EXTRA).every((x) => x === 0x5a) && read(POOL_MN + 0x2000 + 0x20 + OLNET_EXTRA, 1)[0] === 0, 'SCAN_RESULTS: the 1446-byte block at +0x20');
    write(POOL_MN + 0x2000, req);               // the answer overwrote the request in the buffer
    olnet.queue.push({ result: 0 });
    ok(throws(() => svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24))), 'SCAN_RESULTS without its block throws');
    put32(req, 0, OLNET_CMD.GET_IP); write(POOL_MN + 0x2000, req);
    olnet.queue.push({ result: 0, extra: new Uint8Array(OLNET_EXTRA) });
    ok(throws(() => svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24))), 'a block for another cmd throws');
    olnet.queue.push({ result: 0, data: new Uint8Array(21) });
    ok(throws(() => svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24))), 'an answer over 20 bytes throws');
    put32(req, 4, 353); write(POOL_MN + 0x2000, req);
    ok(throws(() => svc.receive(PORT.OLNET_REQ, unhex('020000000010', 24))) && throws(() => svc.receive(PORT.OLNET_REQ, new Uint8Array(16))),
      'a request over 352 bytes, or a handle not 24 bytes, throws');
    ok(throws(() => new A53Isc({ send: () => {} }).receive(PORT.OLNET_REQ, new Uint8Array(24))), 'without a back end it throws');
    const n = out.length;
    svc.olnetEvent(OLNET_EVT.CONNECTED[0], Uint8Array.of(1, 2, 3, 4));
    svc.olnetEvent(OLNET_EVT.OPENED[0]);
    ok(out.length === n + 2 && out[n].port === PORT.OLNET_EVT && out[n].node === NODE_CPU1 && hex(out[n].b) === hex(unhex('024000000400000001020304', 24)) && hex(out[n + 1].b) === hex(unhex('01400000', 24)),
      'events on port 21: {code, length, data}');
    ok(throws(() => svc.olnetEvent(OLNET_EVT.CONNECTED[0])) && throws(() => svc.olnetEvent(0x400a)), 'an event with the wrong length, or an unknown code, throws');
  }

  { // wifi_upnp and wifi_mdns: the recorded records, the waits for a child (docs/a53-spec.md 9.3)
    const upnp = { calls: [], stop: [] }, mdns = { calls: [] };
    const be = {
      upnp: { start: (s) => { upnp.calls.push(['start', s]); return PENDING; }, stop: () => { upnp.calls.push(['stop']); return upnp.stop.shift(); } },
      mdns: { start: (i) => { mdns.calls.push(['start', i]); }, stop: () => { mdns.calls.push(['stop']); }, restart: (i) => { mdns.calls.push(['restart', i]); return PENDING; } },
    };
    const { out, read, write, pool } = harness();
    const harnessMem = { read, write };
    const svc = new A53Isc({ send: (node, port, b) => out.push({ node, port, b: Uint8Array.from(b) }), mem: harnessMem, pool, ...be });
    const str = (s, n) => { const b = new Uint8Array(n); [...s].forEach((c, i) => { b[i] = c.charCodeAt(0); }); return b; };
    harnessMem.write(POOL_MN + 0x2000, str('upnp-string-at-0', 0x20));
    harnessMem.write(POOL_MN + 0x2020, str('upnp-string-at-0x20', 0x40));
    const info = new Uint8Array(264); info.set(str('OM-1-mdns-name', 14)); put32(info, 0x100, 0x130); put32(info, 0x104, 0x7b4);
    harnessMem.write(POOL_MN + 0x3000, info);
    const same = (got, port, node, h) => got && got.port === port && got.node === node && hex(got.b.subarray(0, 0x18)) === hex(unhex(h, 32).subarray(0, 0x18)) && got.b.subarray(0x18).every((x) => x === 0);
    const U = REC_WIFI.upnp, M = REC_WIFI.mdns;
    svc.receive(PORT.UPNP, unhex(U[0][2], 32));
    ok(same(out[0], 24, 1, U[0][3]) && upnp.calls.length === 1 && upnp.calls[0][1].join('|') === 'upnp-string-at-0|upnp-string-at-0x20',
      'upnp start: answer 0 to node 1 with the handle as the attach filled it, the two strings the A53 wrote to /tmp/upnp.dat (X)');
    upnp.stop.push(false);
    svc.receive(PORT.UPNP, unhex(U[1][2], 32));
    ok(out.length === 1 && upnp.calls.length === 1, 'while the start\'s child runs the next record waits (X: 36 s with no wlan0)');
    svc.childExit('upnp');
    ok(same(out[1], 24, 1, U[1][3]) && upnp.calls[1][0] === 'stop', 'after the child: stop, its script failing, answers 0xffff (X)');
    svc.receive(PORT.UPNP, unhex(U[2][2], 32));
    ok(same(out[2], 24, 2, U[2][3]) && upnp.calls.length === 2, 'kind 7 answers 0xffff, to node 2 as +4 names it, with no back end call (X)');
    upnp.stop.push(true);
    svc.receive(PORT.UPNP, unhex(U[1][2], 32));
    ok(out[3].b[2] === 0 && out[3].b[3] === 0, 'a stop whose script returns 0 answers 0 (D, 0x10bd8)');
    ok(throwsWith(() => svc.childExit('upnp'), 'no wifi_upnp child'), 'childExit with no child running throws');
    const n = out.length;
    svc.receive(PORT.MDNS, unhex(M[0][2], 32));
    ok(same(out[n], 25, 1, M[0][3]) && mdns.calls[0][0] === 'start' && mdns.calls[0][1].name === 'OM-1-mdns-name' && mdns.calls[0][1].pid === 0x130 && mdns.calls[0][1].vid === 0x7b4,
      'mdns start: answer 0, the back end gets the name, pid and vid (X: "reg_ptpip_service IN name=OM-1-mdns-name")');
    svc.receive(PORT.MDNS, unhex(M[1][2], 32));
    svc.receive(PORT.MDNS, unhex(M[2][2], 32));
    ok(same(out[n + 1], 25, 1, M[1][3]) && out.length === n + 2 && mdns.calls[1][0] === 'restart', 'mdns restart answers 0 and the stop after it waits for its child (X: 26 s)');
    svc.childExit('mdns');
    svc.receive(PORT.MDNS, unhex(M[3][2], 32));
    ok(same(out[n + 2], 25, 3, M[2][3]) && mdns.calls[2][0] === 'stop' && same(out[n + 3], 25, 1, M[3][3]) && mdns.calls.length === 3,
      'then stop answers 0 to node 3, and kind 9 0xffff with no back end call (X)');
    ok(throws(() => svc.receive(PORT.MDNS, new Uint8Array(24))) && throws(() => svc.receive(PORT.UPNP, unhex('00000000040000000200000000100000', 32))),
      'a record not 32 bytes, or an answer to node 4, throws');
    const noName = new Uint8Array(264).fill(0x41); harnessMem.write(POOL_MN + 0x3000, noName);
    ok(throwsWith(() => svc.receive(PORT.MDNS, unhex(M[0][2], 32)), 'the name has no end'), 'an mdns name with no NUL in its 256 bytes throws');
    ok(throwsWith(() => new A53Isc({ send: () => {} }).receive(PORT.UPNP, new Uint8Array(32)), 'without a back end'), 'without a back end it throws');
  }

  { // wifi_remocon: the recorded records and the RTP datagrams (docs/a53-spec.md 9.3)
    const { out, read, write } = harness();
    const sent = [], log = [];
    let udpOk = true;
    const remocon = { open: (ip, port) => { log.push(['open', ip, port]); return true; }, close: () => { log.push(['close']); }, udp: (ip, port, b) => { sent.push({ ip, port, b: Uint8Array.from(b) }); return udpOk; } };
    const svc = new A53Isc({ send: (node, port, b) => out.push({ node, port, b: Uint8Array.from(b) }), mem: { read, write }, remocon });
    const zero32 = (o, port) => o && o.node === NODE_CPU1 && o.port === port && o.b.length === 32 && o.b.every((x) => x === 0);
    write(0x63fe5000, new Uint8Array(12).fill(0xee)); write(0x63fe500c, Uint8Array.from('EXT-HDR!', (c) => c.charCodeAt(0)));
    write(REMO_WIN + 0x80, Uint8Array.from({ length: 3000 }, (_, i) => i & 0xff));
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoOpen, 32));
    ok(zero32(out[0], 1) && log[0].join() === `open,${0x7f000001},50000`, 'open: the back end binds 0.0.0.0:50000 for 127.0.0.1:50000; the answer is 32 zero bytes on port 1 (X)');
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoFrame, 32));
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoFrame2, 32));
    const D = REC_WIFI.datagrams;
    const dg = sent.every((g) => g.ip === 0x7f000001 && g.port === 50000) && sent.length === D.length && D.every(([len, h], i) => sent[i].b.length === len && hex(sent[i].b.subarray(0, h.length / 2)) === h);
    let pat = true, k = 0;                          // the payload, in order, over the first frame's four datagrams
    for (const [i, skip] of [[0, 20], [1, 12], [2, 12], [3, 12]]) for (const x of sent[i].b.subarray(skip)) { if (x !== (k & 0xff)) pat = false; k++; }
    ok(zero32(out[1], 2) && zero32(out[2], 2) && dg && pat && k === 3000,
      'two frames: answers on port 2, the six datagrams as caught, header and length, the payload in order (X)');
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoOutside, 32));
    ok(zero32(out[3], 2) && sent.length === 6, 'a payload outside the window: answer 0, nothing sent (X: remo_conv_addr ERR)');
    svc.receive(PORT.REMO_REQ, unhex('02', 32));
    svc.receive(PORT.REMO_REQ, unhex('09', 32));
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoFrame2.slice(0, -2) + '01', 32));
    ok(zero32(out[4], 1) && zero32(out[5], 1) && zero32(out[6], 2) && log[1][0] === 'close' && sent.length === 6,
      'close, cmd 9 (port 1, the last result) and a frame after close (nothing sent) answer 0 (X)');
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoOpen, 32));
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoFrame2.slice(0, -2) + '01', 32));
    const g = sent[6].b, ts = new DataView(g.buffer).getUint32(4);
    ok(sent.length === 7 && new DataView(g.buffer).getUint16(2) === 6 && ts === 3 * REMO_TS_STEP,
      'reopened: the sequence goes on from 6 and the timestamp from the three frames sent, the closed one not counted (D, 0x113c8)');
    udpOk = false;
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoFrame, 32));
    udpOk = true;
    svc.receive(PORT.REMO_REQ, unhex(REC_WIFI.remoFrame2.slice(0, -2) + '01', 32));
    const h = sent.at(-1).b, v = new DataView(h.buffer);
    ok(sent.length === 9 && v.getUint16(2) === 7 && v.getUint32(4) === 5 * REMO_TS_STEP && h[0] === 0x90,
      'a failing sendto ends the frame, the sequence counting only datagrams sent, the timestamp stepping anyway (D, 0x11580)');
    const over = unhex(REC_WIFI.remoFrame, 32); put32(over, 0x10, REMO_WIN + 0x71000); put32(over, 0x14, 0x2000);
    const short = unhex(REC_WIFI.remoFrame, 32); put32(short, 0xc, 8);
    ok(throwsWith(() => svc.receive(PORT.REMO_REQ, over), 'runs past its window') && throwsWith(() => svc.receive(PORT.REMO_REQ, short), 'data buffer of 8'),
      'a payload running past the window, or a data buffer under 12 bytes, throws');
    ok(throws(() => svc.receive(PORT.REMO_REQ, new Uint8Array(16))) && throwsWith(() => new A53Isc({ send: () => {} }).receive(PORT.REMO_REQ, new Uint8Array(32)), 'without a back end'),
      'a record not 32 bytes, or no back end, throws');
  }

  { // blebridge with no Bluetooth controller: the recorded records (docs/a53-spec.md 9.3)
    const out = [], calls = [];
    let pend = false;
    const queue = REC_WIFI.ble.filter((x) => x[3] !== null).map((x) => x[3]);
    const svc = new A53Isc({ send: (node, port, b) => out.push({ node, port, b: Uint8Array.from(b) }), ble: (cmd, rec) => { calls.push([cmd, hex(rec)]); return pend ? PENDING : queue.shift(); } });
    let bad = 0, o = 0;
    for (const [req, port, ans] of REC_WIFI.ble) {
      svc.receive(PORT.BLE, unhex(req, 56));
      if (!port) continue;
      const got = out[o++];
      if (!(got && got.node === NODE_CPU1 && got.port === port && hex(got.b) === hex(unhex(ans, 56)))) { bad++; t.bad.push(`ble ${req.slice(0, 8)}: ${got && hex(got.b)}`); }
    }
    ok(bad === 0 && out.length === 5, 'six records: answers on 29 or 28 as +0xc says, the record echoed with +4 set, none when +8 is 0 (X)');
    ok(calls.map((c) => c[0]).join() === '1,1,2,1', 'cmds 3 and 20 answer 0 without a back end call (X; D the jump table\'s default)');
    pend = true;
    svc.receive(PORT.BLE, unhex(REC_WIFI.ble[0][0], 56));
    pend = false; queue.push(0);
    svc.receive(PORT.BLE, unhex(REC_WIFI.ble[3][0], 56));
    ok(out.length === 5 && calls.length === 5, 'while a command is pending the next record waits');
    svc.bleDone(-102);
    ok(out.length === 7 && i32(out[5].b, 4) === -102 && u32(out[6].b, 0) === 2 && i32(out[6].b, 4) === 0, 'bleDone answers it, then the waiting one runs');
    ok(throwsWith(() => svc.bleDone(0), 'no blebridge command pending') && throws(() => svc.receive(PORT.BLE, new Uint8Array(32))),
      'bleDone with nothing pending, or a record not 56 bytes, throws');
    queue.push(1);
    ok(throwsWith(() => svc.receive(PORT.BLE, unhex(REC_WIFI.ble[0][0], 56)), 'result 1'), 'a positive result throws (the A53 answers 0 or a negative code)');
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = a53iscUnits();
  console.log(`S-A53ISC: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
