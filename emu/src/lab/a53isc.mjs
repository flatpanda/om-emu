// S-A53ISC: the Cortex-A53's half of ISC node 4 as a JS service, for the records whose replies were
// observed live in the QEMU oracle (tools/a53-oracle; docs/a53-spec.md 9, 9.1 and 10; docs/hle-gaps/4.11.md 4.11). It
// answers what CPU 1 sends to node 4 as the A53's daemons do, and plays isc_cgi's client role for an HTTP request
// the lab injects, isc_file's client role for an HTTP file GET, isc_olnet's request framing, and the records of
// wifi_upnp, wifi_mdns, wifi_remocon (with its RTP datagrams) and blebridge. A session with
// --wifi native builds it (src/lab/a53node.mjs) with the back ends of isc_olnet (src/lab/a53ap.mjs) and blebridge, and
// with a station that has joined (src/lab/wifipeer.mjs) isc_cgi's requests and wifi_remocon's; the others are tested
// alone (test/test_a53isc.mjs). The transport (FIFOs, doorbells, the hardware lock) is not here; the
// caller hands in each MN -> node 4 message and takes each reply through send().
//
//   new A53Isc({ send, mem, net, pool, hhhr, olnet, upnp, mdns, remocon, ble })
//     send(node, port, bytes)   a node-4 -> MN message (Uint8Array)
//     mem.read(addr, n) / mem.write(addr, bytes)   the MN's view of memory (the shared pool at 0x63fe0000 and the
//                               socket buffers the MN names)
//     net                       the socket back end (below); pool  { alloc(size) -> { block, size, addr }, free(h) }
//                               for isc_cgi's 16 KiB buffer, addr the MN's view of the block (the memblock allocator
//                               itself is the caller's: its policy is not checked against the A53's here),
//                               { attach(block, size) -> addr | null, detach(block) } for select's MN-allocated
//                               buffer (iscdrv's attach: an allocated run of that length, not attached already), and
//                               pool.at(block) the MN's view of a block the MN allocated (isc_olnet's port 20)
//     hhhr(req)                 the hhhr back end (ports 30/31): takes the 48-byte request, returns the 112-byte reply
//     olnet(cmd, data)          isc_olnet's command back end (ports 20/19): returns { result, data, extra } (below)
//     bleSeen(cmd, rec)         told of a command blebridge answers 0 by its default (129, the standby)
//     upnp, mdns, remocon, ble  the back ends of wifi_upnp (24), wifi_mdns (25), wifi_remocon (1/2) and blebridge
//                               (28/29): what their system() calls, sockets and BSA calls do (below)
//   start()                     sccore's start-complete
//   receive(port, bytes)        one MN -> node 4 message
//   cgiRequest(req, done, refused)   an HTTP request as isc_cgi relays it; done({ slot, data }) with the MN's reply;
//                               refused(code) when the MN answers its block with a code on port 13 (else that throws)
//   fileRequest(req, done)      an HTTP GET as isc_file serves it from the MN's files; done({ path, out }) at the end
//   olnetEvent(code, data)      an isc_olnet event on port 21
//   childExit(name)             wifi_upnp's or wifi_mdns's child ended ('upnp' / 'mdns'; below)
//   bleDone(value)              blebridge's pending command finished with value (below)
//
// Evidence (X: tools/a53-oracle run-isc.sh with iscpeer.mjs's scenarios, the recorded exchanges in
// test/test_a53isc.mjs; D: the daemons' armhf code at the offsets given). What the A53 does that is not listed here
// throws: an unknown or unverified port (dbgterm_server, isc_test, sccore ports 14/32, isc_file's MN-initiated kind 2
// and its port 8, blebridge's unsolicited port-28 sends), and sccore's kind 2.

export const PORT = {
  SOCK_REQ: 3, SOCK_REP: 4, CGI_DATA: 11, CGI_HANDLE: 12, CGI_RESULT: 13, CGI_ACK: 16,
  PWR_REQ: 26, PWR_REP: 27, HHHR_REQ: 30, HHHR_REP: 31,
  FILE_REQ: 5, FILE_REP: 6, FILE_CB: 8, OLNET_ANS: 19, OLNET_REQ: 20, OLNET_EVT: 21,
  REMO_REQ: 1, REMO_FRAME: 2, UPNP: 24, MDNS: 25, BLE: 28, BLE_REP: 29,
};
export const NODE_CPU0 = 0, NODE_CPU1 = 1;
// The pool's two views (D, iscdrv.ko .data config_isc_mem_addr; isc_socket 0x12b3c maps an MN address as
// (addr & 0x3fffffff) | 0x2_80000000): the MN's 0x63fe0000 and the A53's 0x2_a3fe0000, the same bytes.
export const POOL_MN = 0x63fe0000, POOL_A53_LO = 0xa3fe0000, POOL_A53_HI = 2, POOL_SIZE = 0x20000;

// sccore (D: its port-26 thread; X: run-isc.sh). A 4-byte start-complete {1, 0, 0, 0} on port 27 at its start, and
// for a port-26 request (8 bytes, byte 0 the kind): kind 1 runs the Wi-Fi script with no reply; kind 3 forks a child
// that mallocs the u32 at +4 and replies that u32 on port 27.
export const PWR = { WIFI_START: 1, WIFI_STOP: 2, SURVIVAL: 3 };

// isc_socket (D: receive loop 0x10e48, dispatch 0x11068, handlers 0x111a8..0x12a6c; names from its strings). A
// 64-byte record on port 3, the same record back on port 4 with the result written in place: +0 u32 op, +4..+0xb
// the MN's request id (echoed, X), +0xc the A53's slot-busy byte (it copies the request into one of 12 slots and
// sets it to 1, 0x10f64, so every reply carries 1 there; X), then per op (all u32 unless said):
//   1 socket    +0x10 domain, +0x14 type, +0x18 protocol           -> +0x1c fd                       (X)
//   2 bind      +0x10 fd, +0x14 sockaddr[16], +0x24 length         -> +0x28                          (X)
//   3 connect   +0x10 fd, +0x14 sockaddr[16], +0x24 length         -> +0x28                          (D)
//   4 listen    +0x10 fd, +0x14 backlog                            -> +0x18                          (X)
//   5 accept    +0x10 fd, +0x24 length in                          -> +0x14 sockaddr[16], +0x24 length, +0x28 fd (X)
//   6 send      +0x10 fd, +0x14 MN buffer, +0x18 length, +0x1c flags -> +0x20: the length once all is sent, in
//               chunks of at most 128 KiB (0x130d4), or the failing send's return                     (X; D)
//   7 sendto    +0x10 fd, +0x14 MN buffer, +0x18 length, +0x1c flags, +0x20 sockaddr[16], +0x30 addrlen -> +0x34 (D)
//   8 recv      +0x10 fd, +0x14 MN buffer, +0x18 length, +0x1c flags -> +0x20: it loops until the whole length
//               has come (0x11c2c), so the result is the length, or less at end of stream, or the failing
//               recv's return                                                                         (X; D)
//   9 recvfrom  recv's record and loop (0x11e44), each recvfrom(2) given +0x20 sockaddr[16] and +0x30 addrlen
//               -> the last datagram's source at +0x20 and its length at +0x30, then the result at +0x20 over
//               the address's first word (family and port); +0x34 comes back as the MN sent it   (X; D)
//  10 shutdown  +0x10 fd, +0x14 how                                -> +0x18                          (D)
//  11 close     +0x10 fd                                           -> +0x14                          (X)
//  12 select    +0x10 a 24-byte ISC handle {u16 block, u32 size} of a 4 KiB buffer the MN allocated and
//               detached (MN 0x517ddace): +0 nfds, +4 readfds[128], +0x84 its MN pointer (0: none), +0x88
//               writefds[128], +0x108 its pointer, +0x10c exceptfds[128], +0x18c its pointer, +0x190 timeval
//               -> +0x28; the A53 attaches it (0x123fc), passes exceptfds as the write set and its flag
//               (0x12458), so the kernel's except result overwrites the write result, and never reads the
//               MN's exceptfds; the timeval is always passed and gets the time left. The reply carries the
//               handle as the A53's attach left it: +0x18 u64 the A53 physical address, +0x20 its user
//               address (0 here; the MN reads neither, I)                                       (X; D)
//  13 getsockopt +0x10 fd, +0x14 level, +0x18 name, +0x1c MN buffer, +0x20 length -> +0x20 length, +0x24 ret (D)
//  14 setsockopt +0x10 fd, +0x14 level, +0x18 name, +0x1c MN buffer, +0x20 length -> +0x24 ret       (D)
//  15 getsockerr  "NOT SUPPORTED": +0x10 the errno of the op's own new thread, 0                      (X 0; D)
//  16 setsockerr  "NOT SUPPORTED": the record comes back unchanged but for +0xc                       (X)
// A request that finds all 12 slots busy is dropped with no reply (0x10f1c, D). The MN's buffers are its own
// addresses; the A53 reaches them through /dev/mem (D), here mem.read / mem.write.
export const SOCK = {
  socket: 1, bind: 2, connect: 3, listen: 4, accept: 5, send: 6, sendto: 7, recv: 8, recvfrom: 9,
  shutdown: 10, close: 11, select: 12, getsockopt: 13, setsockopt: 14, getsockerr: 15, setsockerr: 16,
};
// select's buffer (D, MN 0x517ddace; isc_socket 0x123cc): the offsets above and the bytes the A53 touches.
export const SEL = { NFDS: 0, READ: 4, READ_P: 0x84, WRITE: 0x88, WRITE_P: 0x108, EXCEPT: 0x10c, EXCEPT_P: 0x18c,
  TV: 0x190, SIZE: 0x198, SET: 128 };
export const SLOTS = 12;
// What a back-end call returns when its answer comes later (a blocking accept or recv): the back end calls
// finish(token, value) then; token is the call's last argument.
export const PENDING = Symbol('pending');

// isc_cgi (D: 0x10e30..0x11914 and the MN's 0x517dc330..0x517dc7d1; X: run-isc.sh scenario=cgi with wget GET and
// POST). Per request isc_cgi ISC_alloc_mem's 16 KiB and:
//   node 4 -> p12  {handle[24], +0x18 0}        handle: +0 u16 block, +4 u32 size (the rest: stack bytes, X)
//   MN     -> p16  32 B, +0x18 0                 (MN 0x517dc3a3; isc_cgi reads only +0x18, 0x10fa8. The MN sends no
//                  other value: when its attach or its cache step fails it sends nothing, 0x517dc3d8..0x517dc40b, D)
//   node 4 writes the info block (CGI_INFO bytes) into the buffer, then
//   node 4 -> p11  the handle's first 16 bytes   +8 u64 the buffer's A53 physical address after attach (X)
//   MN     -> p13  32 B, +4 0 accepted           (isc_cgi 0x11538; the MN's word is the dispatcher's of the request
//                  before when this one has no body: 0x517dc610, docs/hle-gaps/4.10.md 4.10.20)
//   per reply chunk until their lengths reach the total:
//   MN     -> p12  {handle[24], +0x18 0}         (MN 0x517dc330; the MN has written the chunk into the buffer)
//   node 4 -> p16  the record, +8 u64 the A53 physical address, +0x10 its own user address, +0x18 0 ok / 1 an
//                  error (0x10ff4); the MN reads only +0x18 (0x517dc389, D), so +0x10 is 0 here
//   MN     -> p11  16 B                          (MN 0x517dc718)
//   node 4 reads the chunk: +4 u32 total, +8 u32 chunk length, +0xc u32 slot, +0x10 data (CGI_REPLY bytes in all)
//   node 4 -> p13  {+0 0, +4 0 ok / 1 a short FastCGI write}  (0x11844)
// The info block (0x1119c): +0 1 for the first chunk (with the URI) / 2 for a later one, +4 content length, +8 chunk
// length, +0xc method (1 GET, 2 POST), +0x10 URI length (at most 0x3ff), +0x14 URI, +0x414 body (at most 0x3000),
// +0x3414 REMOTE_ADDR[16], +0x3424 the log name[32] (from isc_olnet's shared memory; empty in the oracle).
export const CGI_BUF = 0x4000, CGI_INFO = 0x3444, CGI_REPLY = 0x3080, CGI_CHUNK = 0x3000, CGI_DATA = 0x10;
export const CGI_METHOD = { GET: 1, POST: 2 };

// hhhr (D: docs/a53-spec.md §9, hhhr.dis 0x133a0; X: tools/a53-oracle run-isc.sh). Receives a 48-byte request on
// port 30 (matrix sizes + buffer handle; internal field layout not decoded in docs/a53-spec.md), mmaps /dev/mem,
// runs ISC_dcache_clean_range over the result, and replies 112 bytes on port 31 to node 0 (CPU 0, IMGPRO_HHHR) —
// the one daemon that replies to CPU 0 instead of CPU 1. Because the 48-byte / 112-byte payload fields are not
// decoded, this service enforces the framing and delegates payload handling to the caller's hhhr(req) back end.
export const HHHR_REQ = 48, HHHR_REP = 112;

// isc_file (D: isc_file 0x11b64..0x12698 and its port-6 thread 0x12c48; the MN's FILEISCAM 0x5089b3f0; X:
// run-isc.sh scenario=file with wget GETs; docs/a53-spec.md 9.2). A lighttpd FastCGI child for the media extensions
// that serves a GET from the MN's files: the A53 is the client of the MN's fileif. Each call is a 32-byte record on
// port 5 to node 1, {+0 u16 0, +2 u16 cmd, +4 the record's own address, +8.. the arguments}; FILEISCAM runs the call,
// writes the results in place, sets +0 to 1 and returns the record on port 6 (MN send 0x5089b5bd); isc_file copies the
// cmd's result fields into the record +4 names (the handlers 0x156cc..0x16218 by the jump table 0x12d04, the MN's
// table at 0x60a14330 the same order). A GET uses five of the 40 cmds (isc_file 0x12608, 0x11c08..0x11fa8):
//   19 attributes  +8 path                                  -> +0xc attribute bits, +0x10 result (0 ok)
//    1 size        +8 path                                  -> +0xc ?, +0x10 size, +0x14 result (0 ok)
//    2 open        +8 path, +0xc mode ("dr")                -> +0x10 the handle (0 failed)
//    3 read        +8 buffer, +0xc 1, +0x10 count, +0x14 handle -> +0x18 count read
//    0 close       +8 handle                                -> +0xc
// The addresses are in isc_file's window, /dev/mem at A53 0x2_a3df4000 for 0x80800 bytes (0x11784) named to the MN
// as 0xa3df4000 + offset (0x1186c) and used by FILEISCAM as is (MN 0x5089b318): the path at +0 (512 bytes cleared
// per request), the mode at +0x200, the data at +0x800 in reads of at most SDRW_BUF_SIZE, 0x80000 (.data 0x2911c; no
// SDRW_BUF_SIZE in lighttpd's environment, X). The other fields of a record are stack bytes on the wire (X), which
// FILEISCAM does not read (its handlers 0x5089b613..0x5089b7eb read the arguments above only); the fields the
// A53 sets before the call (results -1 or 0) are set here too, +4 is FILE_TOKEN here (the A53's stack address, X).
export const FILE_CMD = { close: 0, size: 1, open: 2, read: 3, attributes: 19 };
export const FILE_REC = 32, FILE_TOKEN = 0;
export const FILE_WIN = 0xa3df4000, FILE_PATH = 0, FILE_MODE = 0x200, FILE_DATA = 0x800, FILE_SDRW = 0x80000;
export const FILE_ATTR_DIR = 0x10;
// The Content-type by the path's last '.' (0x1193c: exact, upper or lower case only), else text/plain.
export const FILE_TYPES = {
  '.JPG': 'image/jpeg', '.jpg': 'image/jpeg', '.WAV': 'audio/wav', '.wav': 'audio/wav',
  '.ORI': 'application/octet-stream', '.ori': 'application/octet-stream', '.ORF': 'image/x-olympus-orf',
  '.orf': 'image/x-olympus-orf', '.MPO': 'application/octet-stream', '.mpo': 'application/octet-stream',
  '.MOV': 'video/quicktime', '.mov': 'video/quicktime', '.AVI': 'video/x-msvideo', '.avi': 'video/x-msvideo',
};

// isc_olnet (D: RecvOLNETReqInfo 0x11a60, SendOLNETEvtInfo 0x116f8 and its event senders 0x11f50..0x123a8; the
// MN's request helper 0x517dc986 and event reader 0x517f17aa; X: run-isc.sh scenario=olnet; docs/a53-spec.md 9.2).
// A request: the MN ISC_alloc_mem's 4 KiB, writes {+0 u32 cmd, +4 u32 length, +8 data} (360 bytes) into it and sends
// the 24-byte handle on port 20. isc_olnet attaches it, runs the cmd through its command thread (the table at
// 0x1abc0, OLNET_CMD), writes its answer header (32 bytes: +0 0x8000, +4 result, +8 length, +0xc data) into the same
// buffer, for cmds 7 and 0x68 also 1446 bytes from its global block 0x2e210 at +0x20, and returns the handle on port
// 19 (+8 u64 the buffer's A53 physical address after its attach, X). The header is one stack buffer cleared once
// (0x11ab8) before the loop: a cmd that sets no answer leaves the previous length and data in it (X: CONFIG after
// GET_IP answered length 16). The MN reads +4 and, when it is 0, +8 bytes from +0xc (MN 0x517dc986, after its port-19 receive 0x517dca7f).
// An event: 24 bytes on port 21, {+0 u32 code, +4 u32 length, +8 data}, at most 16 bytes of data (0x11770).
export const OLNET_REQ = 360, OLNET_ANS = 32, OLNET_ANS_DATA = 20, OLNET_EXTRA = 1446, OLNET_EXTRA_CMDS = [7, 0x68];
export const OLNET_CMD = {
  CONFIG: 1, OPEN: 2, START: 3, CLOSE: 4, STOP: 5, SCAN: 6, SCAN_RESULTS: 7, WPS: 8, GET_MAC: 0x65, GET_IP: 0x66,
  STA_ENUM: 0x67, AP_INFO: 0x68, IP_RENEW: 0x69, TTCP: 0x12d, RSSI: 0x12e, THROUGHPUT: 0x12f, MFG_COMMAND: 0x130,
  HEARTBEAT: 0x131, LIMIT_CHANGE: 0x3e5, LOG_LEVEL: 0x3e6,
};
// The event codes and the data length each sender passes (0x11f50..0x123a8).
export const OLNET_EVT = {
  OPENED: [0x4001, 0], CONNECTED: [0x4002, 4], DISCONNECTED: [0x4003, 4], CLOSED: [0x4004, 0], SCAN_RESULTS: [0x4005, 0],
  STA_ENUM: [0x4006, 4], TIMEOUTED: [0x4007, 0], IP_CHANGED: [0x4008, 16], WPS_ERROR: [0x4009, 0],
};

// wifi_upnp (port 24) and wifi_mdns (port 25) (D: wifi_upnp main 0x1094c, wifi_mdns main 0x109b8; the MN callers
// 0x51804203 / 0x51804342 and 0x517e7dc9 / 0x517e7ee2; X: run-isc.sh scenario=wifi; docs/a53-spec.md 9.3). One
// 32-byte record each way: +0 u16 kind, +2 u16 the result the A53 writes, +4 u16 the node to answer (the MN's own
// cpu, (0x8050), 0x518043ce / 0x517e8003), +8 a 24-byte ISC handle of a 4 KiB pool buffer the MN allocated, filled
// and detached. The answer is the record as received with +2 set, on the same port to that node; a kind that
// attaches the buffer leaves the handle as the attach filled it (+0x10 u64 the A53 physical address, +0x18 its user
// address, left 0 here). After the answer to a kind that forks a child (upnp 0, mdns 2) the daemon waits for the
// child (waitpid, upnp 0x10ab4, mdns 0x10bc4) before it takes the next record (X: upnp's next answer after 36 s, mdns's
// after 26 s, with no wlan0).
//   upnp 0 start: attach, write the two strings at +0 and +0x20 to /tmp/upnp.dat (0x10cfc; X), fork a child that
//          polls wlan0's address 300 times 100 ms apart and runs "/etc/init.d/miniupnpd start <ip> &" (0x10ad0);
//          result 0 (the parent's, whatever the attach did)
//   upnp 1 stop: system("/etc/init.d/miniupnpd stop"), result 0 when it returns 0, else 0xffff (X: 0xffff)
//   mdns 0 start: attach (failing: 0xffff), copy 264 bytes {+0 name, +0x100 u32 pid, +0x104 u32 vid}, run mdnsd
//          and register "dns-sd -R <name> _ptp._tcp. local. 15740 vid=%08lX pid=%08lX guid=<wlan0's MAC> &"; result 0
//          (both steps return 0 whatever their system() calls return, 0x10f7c / 0x1112c; X)
//   mdns 1 stop: unregister, sleep 2 s, stop mdnsd; result 0 (0x10d5c)
//   mdns 2 restart: attach (failing: 0xffff), copy the 264 bytes, fork a child that waits for wlan0's address (200 x
//          100 ms) and registers again; result 0 (0x10e1c)
//   any other kind: 0xffff (X)
export const KIND_REC = 32;
export const UPNP = { START: 0, STOP: 1 }, MDNS = { START: 0, STOP: 1, RESTART: 2 };
export const MDNS_INFO = 264, MDNS_PID = 0x100, MDNS_VID = 0x104, UPNP_STR2 = 0x20;

// wifi_remocon (D: wifi_remocon 0x10d88..0x11d54; the MN's open / close / frame senders 0x517feb6f, 0x517febd8,
// 0x517fec1e and its port-2 receive 0x517fd7e4; X: run-isc.sh scenario=wifi, the datagrams caught by a raw IPPROTO_UDP
// socket through isc_socket; docs/a53-spec.md 9.3). The live view's RTP sender. A 32-byte record on port 1: +0 u32 cmd;
//   1 open   +8 u32 port, +0xc u32 the IPv4 address (host order): a UDP socket bound to 0.0.0.0:port, sending to
//            address:port (SO_SNDTIMEO 10 ms; 0x10f98)
//   2 close  (0x11124)
//   3 frame  +8 the data buffer (an MN address), +0xc its length, +0x10 the payload (an MN address in the frame window
//            0xb69ec000, the A53's /dev/mem map of 0x2_b69ec000 for 0x72000 bytes made at its start; E146's and E147's
//            daemons, otherwise the same code, map 0x2_b6e5c000 for as many, 0x10dac: D), +0x14 its length,
//            +0x18 a count (0: 1). The datagrams: the payload behind a 12-byte RTP header, the first datagram with the
//            data buffer's bytes from +12 (the extension, the X bit set) and at most 12 payload bytes, the others at
//            most 1460 payload bytes, the marker on the last; the sequence counts the datagrams sent since the start,
//            the timestamp steps 3000 per frame, SSRC 0, payload type 96 (0x10a40, remo_send 0x1137c); the frame is
//            sent count times (0x11198). A payload outside the window sends nothing (remo_conv_addr 0x11b28; X)
// The answer is a separate 32-byte buffer, all zero but +0 u32 the result (X): 0 for 1 and 2 whatever the socket
// did; for 3 0, or 1 / 2 when the cache maintenance over the payload / the data fails (not modelled: it does not
// fail here); on port 2 for 3, on port 1 for the others, to node 1. Any other cmd answers on port 1 with the last
// result (0x10ed8; X).
export const REMO = { OPEN: 1, CLOSE: 2, FRAME: 3 };
export const REMO_WIN = 0xb69ec000, REMO_WIN_SIZE = 0x72000, REMO_SKIP = 12, REMO_FIRST = 12, REMO_MTU = 1460;
export const REMO_TS_STEP = 3000, RTP_PT = 96;

// blebridge (D: its port-28 loop 0x15cc4..0x16480, the dispatch 0x15da0; the MN's sender 0x518f5326 and its stop
// caller 0x518f4359; X: run-isc.sh scenario=wifi with no Bluetooth controller; docs/a53-spec.md 9.3). A 56-byte record
// on port 28: +0 u32 cmd (1..19), +4 the argument in, the result out, +8 u32 0: no answer, +0xc u32 1: answer on 29,
// else 28, +0x10 the cmd's data. The answer is the record as received with +4 0 when the command succeeded, else its
// negative code, to node 1 (0x16404..0x16478). cmds 3, 4, 6, 7, 15, 16 and any outside 1..19 are not handled (the
// jump table's default 0x163d0) and answer 0 (X: 3 and 20). The others drive BSA (the Bluetooth stack in
// bsa_server): their results are the back end's. With no controller (X): 1 (start) answers -102 after its 50 tries of
// BSA_MgtOpen 100 ms apart (0x18228), 2 (stop) answers 0.
export const BLE_REC = 56;
export const BLE_UNHANDLED = [3, 4, 6, 7, 15, 16];

const u32 = (b, o) => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(o, true);
const i32 = (b, o) => new DataView(b.buffer, b.byteOffset, b.byteLength).getInt32(o, true);
const put32 = (b, o, v) => new DataView(b.buffer, b.byteOffset, b.byteLength).setUint32(o, v >>> 0, true);
const ascii = (s) => Uint8Array.from(s, (c) => {
  const x = c.charCodeAt(0);
  if (x > 0xff) throw new Error(`A53 ISC: non-latin1 ${s}`);
  return x;
});
const fail = (what) => { throw new Error(`A53 ISC: ${what}`); };

export class A53Isc {
  constructor({ send, mem = null, net = null, pool = null, hhhr = null, olnet = null, upnp = null, mdns = null,
    remocon = null, remoWin = REMO_WIN, ble = null, bleSeen = null }) {
    this.send = send; this.mem = mem; this.net = net; this.pool = pool; this.hhhr = hhhr; this.olnet = olnet;
    this.upnp = upnp; this.mdns = mdns; this.remocon = remocon; this.remoWin = remoWin; this.ble = ble; this.bleSeen = bleSeen;
    this.kinds = { upnp: { busy: false, queue: [] }, mdns: { busy: false, queue: [] } };
    this.remo = { open: false, ip: 0, port: 0, seq: 0, ts: 0, result: 0 };   // wifi_remocon's globals (0x10f58)
    this.bleBusy = null; this.bleQueue = [];
    this.file = null; this.fileQueue = [];
    this.cgiSlot = 0;                            // the shared slot word isc_cgi sets and isc_file reads (fileRequest)
    this.olnetAns = new Uint8Array(OLNET_ANS);   // isc_olnet's answer header, kept between requests (olnetReq)
    this.slots = new Array(SLOTS).fill(null);   // in-flight socket records
    this.dropped = 0;
    this.cgi = null; this.cgiQueue = [];
    this.cgiRefused = [];                        // the URIs refused on port 13 (cgiRequest's refused): the MN answers them
  }

  start() { this.send(NODE_CPU1, PORT.PWR_REP, Uint8Array.of(1, 0, 0, 0)); }

  receive(port, data) {
    const d = Uint8Array.from(data);
    if (port === PORT.PWR_REQ) return this.power(d);
    if (port === PORT.SOCK_REQ) return this.sock(d);
    if (port === PORT.HHHR_REQ) return this.runHhhr(d);
    if (port === PORT.FILE_REP) return this.fileStep(d);
    if (port === PORT.OLNET_REQ) return this.olnetReq(d);
    if (port === PORT.UPNP) return this.kindStep('upnp', d);
    if (port === PORT.MDNS) return this.kindStep('mdns', d);
    if (port === PORT.REMO_REQ) return this.remoStep(d);
    if (port === PORT.BLE) return this.bleStep(d);
    if ([PORT.CGI_HANDLE, PORT.CGI_ACK, PORT.CGI_DATA, PORT.CGI_RESULT].includes(port)) return this.cgiStep(port, d);
    fail(`no service on port ${port}`);
  }

  power(d) {
    if (d.length !== 8) fail(`port-26 request of ${d.length} bytes`);
    if (d[0] === PWR.WIFI_START) return;          // the script runs; no reply (X)
    if (d[0] === PWR.SURVIVAL) {
      const r = new Uint8Array(4); put32(r, 0, u32(d, 4));
      return this.send(NODE_CPU1, PORT.PWR_REP, r);
    }
    fail(`port-26 kind ${d[0]} (not observed live)`);
  }

  // --- hhhr ---------------------------------------------------------------------------------------------------------
  runHhhr(d) {
    if (d.length !== HHHR_REQ) fail(`port-30 request of ${d.length} bytes`);
    if (!this.hhhr) fail('hhhr without a back end');
    const rep = this.hhhr(d);
    if (!(rep instanceof Uint8Array) || rep.length !== HHHR_REP) {
      fail(`hhhr reply of ${rep ? rep.length : rep} bytes (expected ${HHHR_REP})`);
    }
    return this.send(NODE_CPU0, PORT.HHHR_REP, rep);
  }

  // --- isc_socket -------------------------------------------------------------------------------------------------
  sock(d) {
    if (d.length !== 64) fail(`port-3 record of ${d.length} bytes`);
    const op = u32(d, 0);
    if (!Object.values(SOCK).includes(op)) fail(`socket op ${op}`);
    const slot = this.slots.indexOf(null);
    if (slot < 0) { this.dropped++; return; }    // all slots busy: no reply (D)
    const r = Uint8Array.from(d); r[0xc] = 1;
    this.slots[slot] = { op, r };
    try {
      if (op === SOCK.getsockerr) { put32(r, 0x10, 0); return this.reply(slot); }
      if (op === SOCK.setsockerr) return this.reply(slot);
      if (!this.net) fail(`socket op ${op} without a back end`);
      const fd = i32(r, 0x10);
      let v;
      switch (op) {
        case SOCK.socket: v = this.net.socket(i32(r, 0x10), i32(r, 0x14), i32(r, 0x18), slot); break;
        case SOCK.bind: v = this.net.bind(fd, r.slice(0x14, 0x24), i32(r, 0x24), slot); break;
        case SOCK.connect: v = this.net.connect(fd, r.slice(0x14, 0x24), i32(r, 0x24), slot); break;
        case SOCK.listen: v = this.net.listen(fd, i32(r, 0x14), slot); break;
        case SOCK.accept: v = this.net.accept(fd, i32(r, 0x24), slot); break;
        case SOCK.send: {
          const n = i32(r, 0x18);
          if (n < 0) fail(`send with negative length ${n}`);
          if (!this.mem) fail('send without memory');
          v = this.net.send(fd, this.mem.read(u32(r, 0x14), n), i32(r, 0x1c), slot);
          break;
        }
        case SOCK.sendto: {
          const n = i32(r, 0x18);
          if (n < 0) fail(`sendto with negative length ${n}`);
          if (!this.mem) fail('sendto without memory');
          v = this.net.sendto(fd, this.mem.read(u32(r, 0x14), n), i32(r, 0x1c), r.slice(0x20, 0x30), i32(r, 0x30), slot);
          break;
        }
        case SOCK.recv: {
          const n = i32(r, 0x18);
          if (n < 0) fail(`recv with negative length ${n}`);
          if (!this.mem) fail('recv without memory');
          v = this.net.recv(fd, n, i32(r, 0x1c), slot);
          break;
        }
        case SOCK.recvfrom: {
          const n = i32(r, 0x18);
          if (n < 0) fail(`recvfrom with negative length ${n}`);
          // with length 0 the loop never runs and the result is an uninitialised stack word (0x11f48 -> 0x12000)
          if (n === 0) fail('recvfrom of length 0 (the A53 answers with an uninitialised word)');
          if (!this.mem) fail('recvfrom without memory');
          v = this.net.recvfrom(fd, n, i32(r, 0x1c), r.slice(0x20, 0x30), i32(r, 0x30), slot);
          break;
        }
        case SOCK.select: v = this.select(r, slot); break;
        case SOCK.shutdown: v = this.net.shutdown(fd, i32(r, 0x14), slot); break;
        case SOCK.close: v = this.net.close(fd, slot); break;
        case SOCK.getsockopt: {
          const n = i32(r, 0x20);
          if (n < 0) fail(`getsockopt with negative length ${n}`);
          if (!this.mem) fail('getsockopt without memory');
          v = this.net.getsockopt(fd, i32(r, 0x14), i32(r, 0x18), n, slot);
          break;
        }
        case SOCK.setsockopt: {
          const n = i32(r, 0x20);
          if (n < 0) fail(`setsockopt with negative length ${n}`);
          if (!this.mem) fail('setsockopt without memory');
          v = this.net.setsockopt(fd, i32(r, 0x14), i32(r, 0x18), this.mem.read(u32(r, 0x1c), n), slot);
          break;
        }
      }
      if (v !== PENDING) this.finish(slot, v);
    } catch (e) {
      this.release(slot);
      throw e;
    }
  }

  // select (op 12): attach the MN's buffer and hand the back end its sets. net.select(nfds, read, write, except,
  // { sec, usec }, slot), each set a 128-byte copy or null, returns an integer (an error: no set written back) or
  // { n, read, write, except, timeout } with the result sets of the ones passed and the time left.
  select(r, slot) {
    const block = u32(r, 0x10) & 0xffff, size = u32(r, 0x14);
    if (!this.pool || !this.pool.attach || !this.pool.detach || !this.mem) {
      fail('select without a pool to attach or memory');
    }
    if (size < SEL.SIZE) fail(`select buffer of ${size} bytes`);
    const addr = this.pool.attach(block, size);
    // a failed ISC_attach_mem returns a negative code, which 0x12408 takes for a pointer: isc_socket faults
    if (addr == null) fail(`select: ISC_attach_mem of block ${block} fails, and isc_socket would fault on it`);
    const b = this.mem.read(addr, SEL.SIZE);
    const set = (o) => b.slice(o, o + SEL.SET);
    const hasW = u32(b, SEL.WRITE_P) !== 0;
    const s = this.slots[slot];
    s.sel = { block, addr, read: u32(b, SEL.READ_P) !== 0, write: hasW };
    put32(r, 0x18, POOL_A53_LO + (addr - POOL_MN)); put32(r, 0x1c, POOL_A53_HI);
    put32(r, 0x20, 0); put32(r, 0x24, 0);
    return this.net.select(i32(b, SEL.NFDS), s.sel.read ? set(SEL.READ) : null, hasW ? set(SEL.WRITE) : null,
      hasW ? set(SEL.WRITE) : null, { sec: i32(b, SEL.TV), usec: i32(b, SEL.TV + 4) }, slot);
  }

  // A socket op's result: an integer, accept's { fd, addr, len }, recv/getsockopt's bytes, recvfrom's
  // { data, addr, addrlen }, or select's { n, read, write, except, timeout }.
  finish(slot, v) {
    const s = this.slots[slot];
    if (!s) fail(`no socket op in flight in slot ${slot}`);
    const { op, r } = s;
    const int = (o) => { if (!Number.isInteger(v)) fail(`socket op ${op}: result ${v}`); put32(r, o, v); };
    try {
      switch (op) {
        case SOCK.socket: int(0x1c); break;
        case SOCK.bind:
        case SOCK.connect: int(0x28); break;
        case SOCK.listen:
        case SOCK.shutdown: int(0x18); break;
        case SOCK.close: int(0x14); break;
        case SOCK.send: int(0x20); break;
        case SOCK.sendto: int(0x34); break;
        case SOCK.setsockopt: int(0x24); break;
        case SOCK.accept:
          if (Number.isInteger(v)) put32(r, 0x28, v);
          else { r.set(v.addr.subarray(0, 16), 0x14); put32(r, 0x24, v.len); put32(r, 0x28, v.fd); }
          break;
        case SOCK.recv:
          if (Number.isInteger(v)) put32(r, 0x20, v);
          else {
            if (v.length > i32(r, 0x18)) fail(`recv returned ${v.length} of ${i32(r, 0x18)}`);
            this.mem.write(u32(r, 0x14), v); put32(r, 0x20, v.length);
          }
          break;
        case SOCK.recvfrom:
          if (Number.isInteger(v)) put32(r, 0x20, v);
          else {
            const { data, addr, addrlen } = v;
            if (!(data instanceof Uint8Array) || data.length > i32(r, 0x18)) {
              fail(`recvfrom returned ${data && data.length} of ${i32(r, 0x18)}`);
            }
            if (!(addr instanceof Uint8Array) || addr.length > 16 || !Number.isInteger(addrlen)) {
              fail('recvfrom without its source address');
            }
            this.mem.write(u32(r, 0x14), data);
            r.set(addr, 0x20); put32(r, 0x30, addrlen);
            put32(r, 0x20, data.length);         // over the address's first word (0x12030)
          }
          break;
        case SOCK.select: {
          const { sel } = s;
          if (Number.isInteger(v)) put32(r, 0x28, v);
          else {
            const { n, read, write, except, timeout } = v;
            if (!Number.isInteger(n) || !timeout) fail('select result without its count or time left');
            const put = (want, x, o, what) => {
              if (!want) return;
              if (!(x instanceof Uint8Array) || x.length !== SEL.SET) fail(`select result without its ${what} set`);
              this.mem.write(sel.addr + o, x);
            };
            put(sel.read, read, SEL.READ, 'read');
            put(sel.write, write, SEL.WRITE, 'write');
            put(sel.write, except, SEL.WRITE, 'except');   // the same buffer, written after the write set
            const tv = new Uint8Array(8); put32(tv, 0, timeout.sec); put32(tv, 4, timeout.usec);
            this.mem.write(sel.addr + SEL.TV, tv);
            put32(r, 0x28, n);
          }
          break;
        }
        case SOCK.getsockopt:
          if (Number.isInteger(v)) put32(r, 0x24, v);
          else {
            if (v.length > i32(r, 0x20)) fail(`getsockopt returned ${v.length} of ${i32(r, 0x20)}`);
            this.mem.write(u32(r, 0x1c), v); put32(r, 0x20, v.length); put32(r, 0x24, 0);
          }
          break;
        default: fail(`socket op ${op} has no result`);
      }
      this.reply(slot);
    } catch (e) {
      this.release(slot);
      throw e;
    }
  }

  // Free a slot, detaching select's buffer as the A53 does after its select (0x12508).
  release(slot) {
    const s = this.slots[slot];
    this.slots[slot] = null;
    if (s && s.sel) this.pool.detach(s.sel.block);
    return s;
  }

  reply(slot) {
    const { r } = this.release(slot);
    this.send(NODE_CPU1, PORT.SOCK_REP, r);
  }

  // --- isc_cgi ------------------------------------------------------------------------------------------------------
  // Errors: a request the service cannot encode throws from cgiRequest and is never queued, so no later step fails
  // on it. A message that does not fit the exchange (wrong port, wrong length, a reply for another block) throws and
  // changes nothing: the request stays in flight with its buffer, and the right message continues it. A message
  // that ends the request (the MN's refusal on p16 or p13, a reply chunk longer than the buffer) frees its buffer,
  // starts the next queued request and throws. A step that allocated a buffer and then failed frees that buffer.
  cgiRequest(req, done, refused = null) {
    const method = CGI_METHOD[req.method];
    if (!method) fail(`CGI method ${req.method}`);
    if (typeof req.uri !== 'string') fail(`CGI URI ${req.uri}`);
    const body = req.body ? (typeof req.body === 'string' ? ascii(req.body) : Uint8Array.from(req.body)) : null;
    const uri = ascii(req.uri).subarray(0, 0x3ff);
    const remote = req.remote ? ascii(req.remote).subarray(0, 16) : null;
    const log = req.log ? ascii(req.log).subarray(0, 32) : null;
    if (!this.pool || !this.mem) fail('CGI without a pool or memory');
    this.cgiQueue.push({ req, done, refused, method, body, uri, remote, log });
    if (!this.cgi) this.cgiNext();
  }

  cgiNext() {
    this.cgi = null;
    const job = this.cgiQueue.shift();
    if (!job) return;
    const h = this.pool.alloc(CGI_BUF);
    if (!h) fail('CGI: the pool has no 16 KiB');
    this.cgi = { ...job, h, state: 'ack', sent: 0, chunkLen: 0, got: [], total: -1 };
    try {
      const rec = new Uint8Array(32); rec.set(this.handle(false));
      this.send(NODE_CPU1, PORT.CGI_HANDLE, rec);
    } catch (e) {
      this.pool.free(h); this.cgi = null;
      throw e;
    }
  }

  // The request in flight cannot go on: free its buffer, start the next one, throw (with the next one's error too).
  cgiAbort(what) {
    this.pool.free(this.cgi.h); this.cgi = null;
    let next = null;
    try { this.cgiNext(); } catch (e) { next = e; }
    fail(next ? `${what} (and the next request: ${next.message})` : what);
  }

  // isc_cgi's 24-byte handle: +0 u16 block, +4 u32 size; after its attach +8 u64 the A53 physical address (and +0x10
  // its user address, 0 here).
  handle(attached) {
    const { h } = this.cgi, b = new Uint8Array(24), v = new DataView(b.buffer);
    v.setUint16(0, h.block, true); v.setUint32(4, h.size, true);
    if (attached) { v.setUint32(8, POOL_A53_LO + (h.addr - POOL_MN), true); v.setUint32(12, POOL_A53_HI, true); }
    return b;
  }

  info() {
    const { method, body, sent, uri, remote, log } = this.cgi, b = new Uint8Array(CGI_INFO);
    const first = sent === 0;
    put32(b, 0, first ? 1 : 2);
    if (body) {
      const chunk = body.subarray(sent, sent + CGI_CHUNK);
      put32(b, 4, body.length);
      put32(b, 8, chunk.length);
      b.set(chunk, 0x414);
      this.cgi.chunkLen = chunk.length;
    } else {
      this.cgi.chunkLen = 0;
    }
    put32(b, 0xc, method);
    if (first) {
      put32(b, 0x10, uri.length);
      b.set(uri, 0x14);
    }
    if (remote) b.set(remote, 0x3414);
    if (log) b.set(log, 0x3424);
    return b;
  }

  cgiStep(port, d) {
    const c = this.cgi;
    // The MN runs a request that it refused, and its answer comes when that is done (a take: some 0.2 s later, X), when
    // the next request may be in flight. Nothing in the record tells the two apart: the block is the same one, given
    // back and taken again. So the first record here after a refusal is nobody's
    if (port === PORT.CGI_HANDLE && this.cgiRefused.length) fail(`CGI port ${port} with ${c ? c.req.uri : 'no request'} in flight: the MN answers a request that it refused on port 13 (${this.cgiRefused.join(', ')}), and what isc_cgi does with that answer is not known`);
    if (!c) fail(`CGI port ${port} with no request in flight`);
    // an answer that comes before port 13's word: the MN waits up to 5 s for a body to be taken before it sends that
    // word (0x517dc5dc), and a CGI that fails without a look at the body has answered by then (X). isc_cgi reads port
    // 13 there, so the record on port 12 waits its turn (I)
    if (c.state === 'accepted' && port === PORT.CGI_HANDLE && !c.early) { c.early = Uint8Array.from(d); return; }
    const want = { ack: PORT.CGI_ACK, accepted: PORT.CGI_RESULT, chunk: PORT.CGI_HANDLE, data: PORT.CGI_DATA }[c.state];
    if (port !== want) fail(`CGI port ${port} in state ${c.state} (expected ${want})`);
    if (c.state === 'ack') {                       // the MN took the inquiry
      if (d.length !== 32) fail(`CGI p16 of ${d.length} bytes`);
      if (u32(d, 0x18) !== 0) this.cgiAbort(`CGI inquiry refused: ${u32(d, 0x18)}`);
      this.mem.write(c.h.addr, this.info());
      c.state = 'accepted';
      return this.send(NODE_CPU1, PORT.CGI_DATA, this.handle(true).subarray(0, 16));
    }
    if (c.state === 'accepted') {                  // the MN accepted the request chunk
      if (d.length !== 32) fail(`CGI p13 of ${d.length} bytes`);
      if (u32(d, 4) !== 0) {
        if (!c.refused) this.cgiAbort(`CGI request refused: ${u32(d, 4)}`);
        this.pool.free(c.h); this.cgi = null; this.cgiRefused.push(c.req.uri);
        const early = c.early;
        try { this.cgiNext(); } finally { c.refused(u32(d, 4)); }
        if (early) this.cgiStep(PORT.CGI_HANDLE, early);
        return;
      }
      c.sent += c.chunkLen;
      if (c.body && c.sent < c.body.length) {
        c.state = 'ack';
        const rec = new Uint8Array(32); rec.set(this.handle(false));
        return this.send(NODE_CPU1, PORT.CGI_HANDLE, rec);
      }
      c.state = 'chunk';
      const { early } = c;
      c.early = null;
      return early ? this.cgiStep(PORT.CGI_HANDLE, early) : undefined;
    }
    if (c.state === 'chunk') {                     // a reply chunk is in the buffer
      if (d.length !== 32) fail(`CGI p12 of ${d.length} bytes`);
      if ((u32(d, 0) & 0xffff) !== c.h.block) fail(`CGI reply for block ${u32(d, 0) & 0xffff}, not ${c.h.block}`);
      const r = Uint8Array.from(d); r.set(this.handle(true).subarray(8, 24), 8); put32(r, 0x18, 0);
      c.state = 'data';
      return this.send(NODE_CPU1, PORT.CGI_ACK, r);
    }
    // state data: read the chunk, answer, and finish once the chunks reach the total
    if (d.length !== 16) fail(`CGI p11 of ${d.length} bytes`);
    const R = this.mem.read(c.h.addr, CGI_REPLY);
    const total = u32(R, 4), n = u32(R, 8);
    if (n > CGI_REPLY - CGI_DATA) this.cgiAbort(`CGI chunk of ${n} bytes`);   // the MN wrote it and waits for p13
    c.total = total; c.slot = u32(R, 0xc); c.got.push(R.slice(CGI_DATA, CGI_DATA + n));
    this.send(NODE_CPU1, PORT.CGI_RESULT, new Uint8Array(32));
    const have = c.got.reduce((a, x) => a + x.length, 0);
    if (have < total) { c.state = 'chunk'; return; }
    const data = new Uint8Array(have); let o = 0;
    for (const x of c.got) { data.set(x, o); o += x.length; }
    this.pool.free(c.h); this.cgi = null;
    this.cgiSlot = c.slot;     // the last chunk's slot word, once the chunks are in (isc_cgi 0x118ec -> 0x10c24)
    const { done } = c;
    try { this.cgiNext(); } finally { if (done) done({ slot: c.slot, data }); }
  }
  // --- isc_file -----------------------------------------------------------------------------------------------------
  // One request at a time, as /sem_fileif serializes isc_file's processes (0x12850, 0x16b3c); a request names its
  // GET; done({ path, out }): out the FastCGI output isc_file writes (the header lines and the data), or null when it
  // writes none (not a GET, the attributes call failing, a directory: lighttpd answered such a GET 500, X).
  // Errors: what the A53 would not survive throws and leaves the request in flight (a port-6 record for another
  // call or token: isc_file's handler would write into the record +4 names and wake the caller; a kind other than 1:
  // isc_file drops it and its port-6 thread waits for a semaphore no one posts, 0x12c64; kind 2 is FILEISCAM's
  // call-back, which runs an A53 function the MN names, 0x162a8, and is not served).
  fileRequest(req, done) {
    if (typeof req.uri !== 'string') fail(`file URI ${req.uri}`);
    if (!this.mem) fail('file request without memory');
    const uri = ascii(req.uri);
    this.fileQueue.push({ method: req.method ?? 'GET', uri, done });
    if (!this.file) this.fileNext();
  }

  fileNext() {
    this.file = null;
    const job = this.fileQueue.shift();
    if (!job) return;
    if (job.method !== 'GET') {                  // "reqest != GET": nothing written (0x12688)
      try { if (job.done) job.done({ path: null, out: null }); } finally { this.fileNext(); }
      return;
    }
    // The path (0x12454..0x125d4): the drive letter 'C' + slot, ':', the URI (one '/' of a leading '//' dropped) up
    // to 255 bytes, '/' made '\', one trailing '\' dropped.
    const p = [(0x43 + this.cgiSlot) & 0xff, 0x3a];
    const u = job.uri[0] === 0x2f && job.uri[1] === 0x2f ? job.uri.subarray(1) : job.uri;
    for (const x of u.subarray(0, 255)) { if (x === 0) break; p.push(x === 0x2f ? 0x5c : x); }
    if (p[p.length - 1] === 0x5c) p.pop();
    const path = Uint8Array.from(p);
    this.file = { ...job, path, state: FILE_CMD.attributes, out: [], size: 0, left: 0, chunk: 0, handle: 0 };
    const buf = new Uint8Array(0x200); buf.set(path);
    this.mem.write(FILE_WIN + FILE_PATH, buf);
    this.fileCall(FILE_CMD.attributes, { 8: FILE_WIN + FILE_PATH, 0x10: -1 });
  }

  fileCall(cmd, fields) {
    const r = new Uint8Array(FILE_REC), v = new DataView(r.buffer);
    v.setUint16(2, cmd, true); v.setUint32(4, FILE_TOKEN, true);
    for (const [o, x] of Object.entries(fields)) v.setUint32(+o, x >>> 0, true);
    this.file.state = cmd;
    this.send(NODE_CPU1, PORT.FILE_REQ, r);
  }

  fileStep(d) {
    if (d.length !== FILE_REC) fail(`port-6 record of ${d.length} bytes`);
    const f = this.file;
    if (!f) fail('port-6 record with no file request in flight');
    const kind = d[0] | (d[1] << 8), cmd = d[2] | (d[3] << 8);
    if (kind === 2) fail('port-6 kind 2 (FILEISCAM call-back) not served');
    if (kind !== 1) fail(`port-6 kind ${kind}: isc_file drops it and stops receiving`);
    if (cmd !== f.state) fail(`port-6 reply to cmd ${cmd}, not ${f.state}`);
    if (u32(d, 4) !== FILE_TOKEN) fail(`port-6 reply for record 0x${u32(d, 4).toString(16)}`);
    const end = (out) => {
      this.file = null;
      try { this.fileNext(); } finally { if (f.done) f.done({ path: f.path, out }); }
    };
    const text = (s) => f.out.push(ascii(s));
    switch (cmd) {
      case FILE_CMD.attributes:                    // 0x12608: a failure or a directory writes nothing
        if (i32(d, 0x10) !== 0 || (u32(d, 0xc) & FILE_ATTR_DIR)) return end(null);
        return this.fileCall(FILE_CMD.size, { 8: FILE_WIN + FILE_PATH, 0xc: 0, 0x10: 0, 0x14: -1 });
      case FILE_CMD.size: {                        // 0x11c08: "Error filesize_get" writes nothing
        if (i32(d, 0x14) !== 0) return end(null);
        f.size = f.left = u32(d, 0x10);
        const dot = f.path.lastIndexOf(0x2e);
        const ext = dot < 0 ? null : String.fromCharCode(...f.path.subarray(dot));
        text(`Content-type: ${FILE_TYPES[ext] ?? 'text/plain'}\nContent-Length: ${f.size}\n\n`);
        this.mem.write(FILE_WIN + FILE_MODE, Uint8Array.of(0x64, 0x72, 0));    // "dr" (0x11c8c)
        return this.fileCall(FILE_CMD.open, { 8: FILE_WIN + FILE_PATH, 0xc: FILE_WIN + FILE_MODE, 0x10: 0 });
      }
      case FILE_CMD.open:                          // 0x11d24: "Error fopen", the header lines only, no close
        f.handle = u32(d, 0x10);
        if (f.handle === 0) return end(this.fileOut());
        return this.fileRead();
      case FILE_CMD.read: {                        // 0x11dd4: a short read ends the data
        const n = u32(d, 0x18);
        if (n !== f.chunk) return this.fileClose();
        f.out.push(this.mem.read(FILE_WIN + FILE_DATA, n));
        f.left -= n;
        return this.fileRead();
      }
      case FILE_CMD.close:
        return end(this.fileOut());
    }
    fail(`port-6 cmd ${cmd}`);
  }

  fileRead() {
    const f = this.file;
    if (f.left === 0) return this.fileClose();
    f.chunk = Math.min(f.left, FILE_SDRW);
    this.fileCall(FILE_CMD.read, { 8: FILE_WIN + FILE_DATA, 0xc: 1, 0x10: f.chunk, 0x14: f.handle, 0x18: 0 });
  }

  fileClose() { this.fileCall(FILE_CMD.close, { 8: this.file.handle, 0xc: -1 }); }

  fileOut() {
    const n = this.file.out.reduce((a, x) => a + x.length, 0), b = new Uint8Array(n);
    let o = 0;
    for (const x of this.file.out) { b.set(x, o); o += x.length; }
    return b;
  }

  // --- isc_olnet ----------------------------------------------------------------------------------------------------
  // The command itself is the back end's: olnet(cmd, data) returns { result, data, extra }: result the u32 at +4;
  // data, when given, the answer's bytes (at most 20, its length to +8), when not, the header keeps the previous
  // answer's length and data as the A53's does; extra the 1446 bytes cmds 7 and 0x68 copy to +0x20 (required for
  // those, refused for others). The service checks the framing only: a block the MN's pool did not allocate as the
  // handle says makes the A53's attach fail and isc_olnet send nothing (X: before iscpeer.mjs kept the allocated
  // run's length markers), which the caller's pool.at does not check.
  olnetReq(d) {
    if (d.length !== 24) fail(`port-20 handle of ${d.length} bytes`);
    if (!this.olnet) fail('isc_olnet without a back end');
    if (!this.mem || !this.pool || !this.pool.at) fail('isc_olnet without memory or pool.at');
    const block = d[0] | (d[1] << 8), size = u32(d, 4);
    if (size < OLNET_REQ) fail(`port-20 buffer of ${size} bytes`);
    const addr = this.pool.at(block);
    const req = this.mem.read(addr, OLNET_REQ);
    const cmd = u32(req, 0), len = u32(req, 4);
    if (len > OLNET_REQ - 8) fail(`isc_olnet request of ${len} bytes`);
    const rep = this.olnet(cmd, req.slice(8, 8 + len));
    if (!rep || !Number.isInteger(rep.result)) fail(`isc_olnet cmd 0x${cmd.toString(16)}: result ${rep && rep.result}`);
    const big = OLNET_EXTRA_CMDS.includes(cmd);
    if (big !== (rep.extra != null) || (big && rep.extra.length !== OLNET_EXTRA)) {
      fail(`isc_olnet cmd 0x${cmd.toString(16)}: extra block ${rep.extra ? rep.extra.length : rep.extra}`);
    }
    if (rep.data != null && rep.data.length > OLNET_ANS_DATA) fail(`isc_olnet answer of ${rep.data.length} bytes`);
    const a = this.olnetAns;
    put32(a, 0, 0x8000); put32(a, 4, rep.result);
    if (rep.data != null) { put32(a, 8, rep.data.length); a.set(rep.data, 12); }
    this.mem.write(addr, a);
    if (big) this.mem.write(addr + OLNET_ANS, rep.extra);
    const h = Uint8Array.from(d), v = new DataView(h.buffer);
    v.setUint32(8, POOL_A53_LO + (addr - POOL_MN), true); v.setUint32(12, POOL_A53_HI, true);
    v.setUint32(16, 0, true); v.setUint32(20, 0, true);
    this.send(NODE_CPU1, PORT.OLNET_ANS, h);
  }

  olnetEvent(code, data = new Uint8Array(0)) {
    const e = Object.values(OLNET_EVT).find(([c]) => c === code);
    if (!e) fail(`isc_olnet event 0x${code.toString(16)}`);
    if (data.length !== e[1]) fail(`isc_olnet event 0x${code.toString(16)} with ${data.length} bytes, not ${e[1]}`);
    const r = new Uint8Array(24); put32(r, 0, code); put32(r, 4, data.length); r.set(data, 8);
    this.send(NODE_CPU1, PORT.OLNET_EVT, r);
  }

  // --- wifi_upnp and wifi_mdns ---------------------------------------------------------------------------------------
  // The back ends: upnp.start([s0, s1]) (the two strings it writes to /tmp/upnp.dat) and upnp.stop() -> true when
  // the script returned 0; mdns.start(info), mdns.stop() and mdns.restart(info), info { name, pid, vid }. start (upnp)
  // and restart (mdns) return PENDING while their child runs: the daemon then takes no record until childExit(name).
  kindStep(name, d) {
    if (d.length !== KIND_REC) fail(`port-${name === 'upnp' ? 24 : 25} record of ${d.length} bytes`);
    const k = this.kinds[name];
    if (k.busy) { k.queue.push(d); return; }
    const be = this[name];
    if (!be) fail(`wifi_${name} without a back end`);
    const r = Uint8Array.from(d), kind = r[0] | (r[1] << 8), node = r[4] | (r[5] << 8);
    if (node > 3) fail(`wifi_${name}: an answer to node ${node}`);
    const attach = () => {
      if (!this.mem || !this.pool || !this.pool.at) fail(`wifi_${name} without memory or pool.at`);
      const block = r[8] | (r[9] << 8), size = u32(r, 12), addr = this.pool.at(block);
      put32(r, 0x10, POOL_A53_LO + (addr - POOL_MN)); put32(r, 0x14, POOL_A53_HI); put32(r, 0x18, 0); put32(r, 0x1c, 0);
      return { addr, size };
    };
    const cstr = (b, what) => {
      const z = b.indexOf(0);
      if (z < 0) fail(`wifi_${name}: ${what} has no end`);
      return String.fromCharCode(...b.subarray(0, z));
    };
    let result = 0xffff, child = null;
    if (name === 'upnp') {
      if (kind === UPNP.START) {
        const { addr, size } = attach();
        if (size <= UPNP_STR2) fail(`wifi_upnp buffer of ${size} bytes`);
        const b = this.mem.read(addr, size);
        child = be.start([cstr(b, 'the string at +0'), cstr(b.subarray(UPNP_STR2), 'the string at +0x20')]);
        result = 0;
      } else if (kind === UPNP.STOP) {
        const ok = be.stop();
        if (typeof ok !== 'boolean') fail(`wifi_upnp stop: ${ok}`);
        result = ok ? 0 : 0xffff;
      }
    } else if (kind === MDNS.START || kind === MDNS.RESTART) {
      const { addr, size } = attach();
      if (size < MDNS_INFO) fail(`wifi_mdns buffer of ${size} bytes`);
      const b = this.mem.read(addr, MDNS_INFO);
      const info = { name: cstr(b.subarray(0, MDNS_PID), 'the name'), pid: u32(b, MDNS_PID), vid: u32(b, MDNS_VID) };
      if (kind === MDNS.START) be.start(info); else child = be.restart(info);
      result = 0;
    } else if (kind === MDNS.STOP) { be.stop(); result = 0; }
    r[2] = result & 0xff; r[3] = result >> 8;
    this.send(node, name === 'upnp' ? PORT.UPNP : PORT.MDNS, r);
    if (child === PENDING) k.busy = true;
  }

  childExit(name) {
    const k = this.kinds[name];
    if (!k || !k.busy) fail(`no wifi_${name} child running`);
    k.busy = false;
    while (!k.busy && k.queue.length) this.kindStep(name, k.queue.shift());
  }

  // --- wifi_remocon --------------------------------------------------------------------------------------------------
  // The back end: remocon.open(ip, port) -> true when the socket is bound (false: the A53 closes it and sends nothing
  // until the next open), remocon.close(), remocon.udp(ip, port, bytes) -> false when the sendto fails (the frame's
  // other datagrams are then not sent; the sequence counts only those sent).
  remoStep(d) {
    if (d.length !== 32) fail(`port-1 record of ${d.length} bytes`);
    const be = this.remocon;
    if (!be) fail('wifi_remocon without a back end');
    const cmd = u32(d, 0), m = this.remo;
    if (cmd === REMO.OPEN) {
      const ok = be.open(u32(d, 0xc), u32(d, 8) & 0xffff);
      if (typeof ok !== 'boolean') fail(`wifi_remocon open: ${ok}`);
      Object.assign(m, ok ? { open: true, ip: u32(d, 0xc), port: u32(d, 8) & 0xffff }
        : { open: false, ip: 0, port: 0 });
      m.result = 0;
    } else if (cmd === REMO.CLOSE) {
      if (m.open) be.close();
      m.open = false; m.result = 0;
    } else if (cmd === REMO.FRAME) {
      this.remoFrame(d); m.result = 0;
    }
    const a = new Uint8Array(32); put32(a, 0, m.result);
    this.send(NODE_CPU1, cmd === REMO.FRAME ? PORT.REMO_FRAME : PORT.REMO_REQ, a);
  }

  remoFrame(d) {
    const at = u32(d, 0x10), plen = u32(d, 0x14), dat = u32(d, 8), dlen = u32(d, 0xc);
    // remo_conv_addr: the A53 address (at & 0x3fffffff) | 0x2_80000000 within [base, base + size] (0x11b28)
    const off = (((at & 0x3fffffff) | 0x80000000) >>> 0) - this.remoWin;
    if (off < 0 || off > REMO_WIN_SIZE) return;
    if (off + plen > REMO_WIN_SIZE) {
      fail(`wifi_remocon payload of ${plen} bytes at 0x${at.toString(16)} runs past its window`);
    }
    if (dlen < REMO_SKIP) fail(`wifi_remocon data buffer of ${dlen} bytes`);
    if (!this.mem) fail('wifi_remocon without memory');
    const ext = this.mem.read(dat + REMO_SKIP, dlen - REMO_SKIP), pay = this.mem.read(at, plen);
    const m = this.remo;
    for (let n = u32(d, 0x18) || 1; n > 0; n--) {
      if (!m.open) continue;                       // remo_send returns at once, the timestamp kept (0x113c8)
      let x = true, left = plen, p = 0;
      for (;;) {
        const chunk = Math.min(left, x ? REMO_FIRST : REMO_MTU);
        const head = x ? ext : new Uint8Array(0);
        const g = new Uint8Array(12 + head.length + chunk), v = new DataView(g.buffer);
        g[0] = 0x80 | (x ? 0x10 : 0); g[1] = (chunk === left ? 0x80 : 0) | RTP_PT;
        v.setUint16(2, m.seq & 0xffff); v.setUint32(4, m.ts >>> 0);
        g.set(head, 12); g.set(pay.subarray(p, p + chunk), 12 + head.length);
        if (this.remocon.udp(m.ip, m.port, g) === false) break;
        x = false; m.seq = (m.seq + 1) & 0xffff; p += chunk; left -= chunk;
        if (left === 0) break;
      }
      m.ts = (m.ts + REMO_TS_STEP) >>> 0;
    }
  }

  // --- blebridge -----------------------------------------------------------------------------------------------------
  // The back end: ble(cmd, rec) -> the answer's +4 (0, or the command's negative code), or PENDING until
  // bleDone(value); blebridge takes no record meanwhile.
  bleStep(d) {
    if (d.length !== BLE_REC) fail(`port-28 record of ${d.length} bytes`);
    if (this.bleBusy) { this.bleQueue.push(d); return; }
    const cmd = u32(d, 0);
    if (cmd < 1 || cmd > 19 || BLE_UNHANDLED.includes(cmd)) { this.bleSeen?.(cmd, Uint8Array.from(d)); return this.bleAnswer(Uint8Array.from(d), 0); }
    if (!this.ble) fail('blebridge without a back end');
    const r = Uint8Array.from(d), v = this.ble(cmd, Uint8Array.from(d));
    if (v === PENDING) { this.bleBusy = r; return; }
    this.bleAnswer(r, v);
  }

  bleDone(v) {
    if (!this.bleBusy) fail('no blebridge command pending');
    const r = this.bleBusy;
    this.bleBusy = null;
    this.bleAnswer(r, v);
    while (!this.bleBusy && this.bleQueue.length) this.bleStep(this.bleQueue.shift());
  }

  // a record blebridge sends by itself (D: its senders in src/lab/blepeer.mjs): to node 1's port 28, no answer wanted
  bleSend(cmd, value, data = null) {
    const r = new Uint8Array(BLE_REC);
    put32(r, 0, cmd); put32(r, 4, value);
    if (data) { if (data.length > BLE_REC - 0x10) fail(`blebridge's record ${cmd} with ${data.length} bytes`); r.set(data, 0x10); }
    this.send(NODE_CPU1, PORT.BLE, r);
  }

  bleAnswer(r, v) {
    if (!Number.isInteger(v) || v > 0) fail(`blebridge cmd ${u32(r, 0)}: result ${v}`);
    put32(r, 4, v);
    if (u32(r, 8) !== 0) this.send(NODE_CPU1, u32(r, 0xc) === 1 ? PORT.BLE_REP : PORT.BLE, r);
  }
}
