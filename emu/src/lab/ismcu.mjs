// The body IS controller on the MN's serial link (S-ISMCU, opt-in is_mcu native; docs/hle-gaps/4.7.md 4.7.61), and the
// BC driver's own start before it (H-ISINIT, H-ISTASK). The firmware calls the controller "bc_scpu"; its firmware is in
// none of the blocks the lab reads, so this is a model of what the MN's driver expects of it, read from the driver
// (E143's addresses, D unless tagged). The link: PER_SIO channel 15 (E147: 14; controller index 10) and the six GIO
// pins of src/dev/ispins.mjs.
//
// One transaction ("bc_ssc_low", 0x501448a8..0x50144f60):
// - the MN waits for RDY high (0x50144925), starts the first chunk, [the command's length][up to 15 command bytes], and
//   then takes CS low (0x50144b2d before 0x50144b44), so CS is looked at when the bytes have gone;
// - it then waits for RDY low (0x50144a57); each later chunk, up to 255 command bytes with no length, waits for RDY high
//   (0x50144a16), then low again (0x50144c45);
// - a reply of n bytes is read as n + 1 in one more transfer with RDY armed high (0x50144ca6); the driver skips byte 0;
// - CS high ends it (0x50144e8f).
// A command of kind 3 or 4 is answered later: the controller raises RQ, the MN sends opcode a0 and reads {the command's
// opcode, its status} (0x501442b3).
//
// The controller's side here (A-ISMCU-1, I): RDY rises once the reset is released with mosi high; it falls after the
// first chunk; after a later chunk it rises, then falls; it rises when a reply has gone and at the release. RQ rises
// after the release of a command of kind 3 or 4 and falls at the release of the a0 that took its answer. Each change
// comes at an idle point of its own (A-SIOIIC-1's rule), so the MN's side of it runs first. miso's strap is high: the
// 8 MHz link (0 is 1 MHz, 0x50141c20). Byte 0 of a reply is the payload's length (I: the driver does not read it).
// The values are a camera at rest: every answer's status 0, every field 0 (versions, temperatures without --heat,
// whose words S-CAMTEMP gives, src/lab/heat.mjs; angles, deflection),
// but the words the MN wrote itself, which read back (opcode 81 what 80 wrote, 83 what 82 wrote), and the handheld High
// Res Shot's moves.
//
// Those moves (docs/hle-gaps/4.7.md 4.7.73). After each of the twelve frames but the last the MN sends 27 with two
// signed bytes, a relative step in thirds of a micrometre (0x50147036..0x501470b7, the table 0x6022299c). Its reply
// carries the words 72, 73, 74, 81 and 82 of opcode 83 after StopCorr's (0x50142387..0x501423c6). The last two are how
// far the frame just taken lies from the one before it, not the step just ordered (I: the MN throws the first reply's
// away, 0x5014727d, adds up the later ones, 0x5014728c..0x501472a8, and reads them once more with 83 after the last
// frame, where no 27 was sent, 0x501473ef). A-ISMCU-2 (A): an ideal stage at rest. It goes exactly where it is sent, so
// 81 and 82 are the last step ordered before the frame, and no correction is left over: 72 to 74 (STAB_REM_COR) are 0.
// A correction's start (24) clears the step (I). With a lens that shares the correction the MN sends the same 27 and 83
// (0x50130b47..0x50130b6d, 0x50130d3e..0x50130d8a), and the lens a frame b1 0f, which S-LENSMCU refuses by name.
// Not modelled, and stopping the session by name: an opcode the table does not have, a length other than the driver's
// builder gives, the boot with mosi low (the controller's loader, I), an a0 with no answer waiting, a transfer with CS
// high or the reset held, and a release in the middle of a command or a reply.
import { callAt } from '../fw/facts-scan.mjs';
import { BOARD } from '../fw/board.mjs';
import { IMAGE_BASE } from '../fw/model.mjs';
import { FirmwareError } from './hle.mjs';
import { SioBus } from './sio.mjs';
import { allowIndexPage } from './shoe.mjs';
import * as K from './kernel.mjs';
import * as N from './nav.mjs';
import { bytesHex } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export class IsMcuError extends FirmwareError {}

const FIRST = 15, LATER = 255, REPLY = 254;      // the most command bytes in a chunk, payload bytes in a reply
const ANSWER = 0xa0;                             // the RQ answer's opcode
const op2 = (n) => n.toString(16).padStart(2, '0');
// The commands (the driver's table 0x602221dc, 16 bytes an index: opcode, kind, builder; the lengths are what each
// builder asks for, 0x5014370a the command's and 0x5014371e the reply's, D; 31's builder asks for 6 and sends 3,
// 0x501424d9, D): tx the command bytes with the opcode, rx the reply's payload (a number, or a function of the
// command's length; for kind 3 the two bytes come with a0; 0a's length is the body's, isMcuCode status_rx); kinds: 1 a
// write, 2 a write and a read, 3 a write answered through RQ, 4 a write and a read, then the answer through RQ. The
// names are the driver's own: SetMode, StartCorr and StopCorr its log's (0x50143b50 on), the others the headings of its
// request printer (0x50138f5f), translated; in brackets: not read
const words = (n) => (n > 1 && (n - 1) % 3 === 0 ? 0 : null), addrs = (n) => (n > 1 ? 2 * (n - 1) : null);
export const COMMANDS = new Map([
  [0x02, { name: 'prototype phase', kind: 2, tx: 2, rx: 8 }],
  [0x08, { name: 'analogue power control', kind: 1, tx: 2, rx: 0 }],
  [0x09, { name: '(?, one byte)', kind: 1, tx: 2, rx: 0 }],
  [0x0a, { name: 'hardware status', kind: 2, tx: 1, rx: 'status' }],
  [0x10, { name: 'shake detection start', kind: 1, tx: 1, rx: 0 }],
  [0x11, { name: 'shake detection end', kind: 1, tx: 1, rx: 0 }],
  [0x12, { name: 'SetMode', kind: 1, tx: 3, rx: 0 }],
  [0x20, { name: 'centring drive', kind: 3, tx: 1, rx: 0 }],
  [0x21, { name: 'drive stop', kind: 1, tx: 1, rx: 0 }],
  [0x22, { name: 'target position drive', kind: 3, tx: 7, rx: 0 }],
  [0x23, { name: 'super-resolution drive', kind: 3, tx: 5, rx: 0 }],
  [0x24, { name: 'StartCorr', kind: 1, tx: 11, rx: 0 }],
  [0x25, { name: 'StopCorr', kind: 4, tx: 1, rx: 30 }],
  [0x26, { name: 'correction switch', kind: 2, tx: 11, rx: 30 }],
  [0x27, { name: 'handheld super-resolution drive', kind: 2, tx: 3, rx: 40 }],
  [0x30, { name: 'correction state, focus sensor sync', kind: 2, tx: 1, rx: 47 }],
  [0x31, { name: 'correction state, centre of exposure', kind: 2, tx: 3, rx: 27 }],
  [0x40, { name: 'correction parameters', kind: 1, tx: 37, rx: 0 }],
  [0x80, { name: 'set', kind: 1, tx: words, rx: 0, write: 'adjust' }],
  [0x81, { name: 'get', kind: 2, tx: addrs, read: 'adjust' }],
  [0x82, { name: 'set 2', kind: 1, tx: words, rx: 0, write: 'state' }],
  [0x83, { name: 'get 2', kind: 2, tx: addrs, read: 'state' }],
  [0x8b, { name: 'zero-point table temperatures', kind: 2, tx: 1, rx: 12 }],
  [ANSWER, { name: 'request communication', kind: 2, tx: 1, rx: 2 }],
  [0xf6, { name: 'checksum error', kind: 2, tx: 1, rx: 1 }],
]);
// the words 81 and 82 of opcode 83, the way from the frame before, and where 27's reply has them: behind StopCorr's 30
// bytes and the three words 72 to 74 (0x501423ba, 0x501423c6)
const STEP_TAGS = [81, 82], STEP_AT = 36;
const s8 = (v) => v << 24 >> 24;

export class IsMcu {
  // pins: the MN's side of the lines, src/dev/ispins.mjs (or a test's: {level: {mosi}, isOutput(name), setInput(name,
  // level), connect(far)}); statusRx: 0a's reply (E143's and E146's 3, E147's 9); two controls: readyLow, a controller
  // that never raises RDY, and noStep, one that reports no move of 27
  constructor(pins, { statusRx = 3, readyLow = false, noStep = false, temperature = () => 0 } = {}) {
    this.label = 'S-ISMCU';
    this.rawLink = true;                 // src/lab/sio.mjs: transfers of plain bytes, not IIC segments
    this.pins = pins;
    this.statusRx = statusRx;
    this.readyLow = readyLow;
    this.noStep = noStep;
    this.temperature = temperature;      // the words of 0a: {u8 error, u16 cam_temp_ad} (E143 0x50142035), on E147 four words
    this.select = 1;
    this.reset = 0;
    this.resets = 0;                     // releases of the reset
    this.log = [];                       // every transaction released: {command, reply} in hex
    this.clear();
    pins.connect(this);
  }
  clear() {
    this.t = null;                       // the transaction: {command, left, chunk, first, reply, sent}
    this.lines = [];                     // line changes due, one an idle point: [name, level]
    this.answers = [];                   // answers waiting for a0: [opcode, status]
    this.words = { adjust: new Map(), state: new Map() };
    this.mode = null;                    // SetMode's last {drv_mode, det_mode} as sent
    this.corr = null;                    // StartCorr's last fields
    this.step27 = [0, 0];                // the last step 27 ordered (A-ISMCU-2)
  }
  fail(what) { throw new IsMcuError(`S-ISMCU: ${what}`); }
  // the MN's outputs (IsPins connect)
  output(name, level) {
    if (name === 'reset') this._reset(level);
    else if (name === 'select') { this.select = level; if (level) this._release(); }
  }
  _reset(level) {
    this.reset = level;
    if (!level) {
      this.clear();
      for (const n of ['ready', 'request']) this.pins.setInput(n, 0);
      return;
    }
    this.resets += 1;
    if (this.readyLow) return;
    if (!this.pins.isOutput('mosi') || !this.pins.level.mosi) this.fail('the reset released with mosi low, the controller\'s loader (I): not modelled');
    this.pins.setInput('miso', 1);
    this.lines.push(['ready', 1]);
  }
  // one line change due (an idle point's): whether there was one
  step() {
    const next = this.lines.shift();
    if (!next) return false;
    this.pins.setInput(...next);
    return true;
  }
  // a full-duplex transfer's bytes, at its end: what the controller sent meanwhile
  exchange(tx) {
    if (!this.reset || this.readyLow) this.fail(`a transfer ${bytesHex(tx)} with the controller ${this.reset ? 'silent' : 'in reset'}`);
    if (this.select) this.fail(`a transfer ${bytesHex(tx)} with CS high`);
    this.t ??= { command: [], left: null, chunk: 0, first: true, reply: null, sent: 0 };
    const t = this.t, rx = new Uint8Array(tx.length);
    if (t.reply) {
      if (t.sent + tx.length > t.reply.length) this.fail(`${tx.length} bytes clocked with ${t.reply.length - t.sent} of the reply to ${op2(t.command[0])} left`);
      rx.set(t.reply.subarray(t.sent, t.sent + tx.length));
      t.sent += tx.length;
      if (t.sent === t.reply.length) this.lines.push(['ready', 1]);
      return rx;
    }
    let i = 0;
    if (t.left === null) {
      t.left = tx[i++];
      if (!t.left) this.fail('a command of length 0');
      t.chunk = Math.min(FIRST, t.left);
    }
    if (tx.length - i > t.chunk) this.fail(`${tx.length - i} command bytes where the chunk has ${t.chunk} left (${bytesHex(tx)})`);
    t.command.push(...tx.subarray(i));
    t.chunk -= tx.length - i;
    t.left -= tx.length - i;
    if (t.chunk) return rx;
    if (!t.first) this.lines.push(['ready', 1]);
    this.lines.push(['ready', 0]);
    t.first = false;
    if (t.left) t.chunk = Math.min(LATER, t.left);
    else this._command(t);
    return rx;
  }
  // the whole command has come: its reply, if it has one
  _command(t) {
    const c = Uint8Array.from(t.command), op = c[0], d = COMMANDS.get(op);
    if (!d) this.fail(`opcode ${op2(op)} (${bytesHex(c)}): not modelled`);
    const n = typeof d.tx === 'function' ? d.tx(c.length) : d.tx === c.length ? (d.rx === 'status' ? this.statusRx : d.rx) : null;
    if (n === null) this.fail(`opcode ${op2(op)} ${d.name} with ${c.length} bytes (${bytesHex(c)}): not what the driver builds`);
    t.def = d;
    const u16 = (at) => c[at] | c[at + 1] << 8;
    if (d.write) for (let i = 1; i < c.length; i += 3) this.words[d.write].set(c[i], u16(i + 1));
    if (op === 0x12) this.mode = [c[1], c[2]];
    if (op === 0x24) { this.corr = bytesHex(c.subarray(1)); this.step27 = [0, 0]; }
    if (!n) return;
    if (n > REPLY) this.fail(`a reply of ${n} bytes to ${op2(op)}: more than one read`);
    const p = new Uint8Array(1 + n);
    p[0] = n;
    const put = (at, v) => { p[1 + at] = v & 0xFF; p[2 + at] = v >> 8 & 0xFF; };
    if (d.read) c.subarray(1).forEach((tag, i) => put(2 * i, this.words[d.read].get(tag) ?? (d.read === 'state' ? this._stepWord(tag) : 0)));
    if (d.rx === 'status') for (let at = 1; at + 1 < n; at += 2) put(at, this.temperature(at < 7 ? 51 : 56));   // (the fourth: command 56's)
    if (op === 0x27) {
      STEP_TAGS.forEach((tag, k) => put(STEP_AT + 2 * k, this._stepWord(tag)));   // (the step before this one)
      this.step27 = [s8(c[1]), s8(c[2])];
    }
    if (op === ANSWER) {
      if (!this.answers.length) this.fail('opcode a0 with no answer waiting');
      p.set(this.answers[0], 1);
    }
    t.reply = p;
  }
  // A-ISMCU-2: the word of a tag that 82 did not write
  _stepWord(tag) { const k = STEP_TAGS.indexOf(tag); return k < 0 || this.noStep ? 0 : this.step27[k]; }
  _release() {
    const t = this.t;
    if (!t) return;
    if (!t.def || (t.reply && t.sent !== t.reply.length)) {
      this.fail(`CS high in the middle of ${t.def ? `the reply to ${op2(t.command[0])} (${t.sent} of ${t.reply.length} bytes)` : `a command (${bytesHex(Uint8Array.from(t.command))}, ${t.left} bytes left)`}`);
    }
    const op = t.command[0];
    this.t = null;
    this.log.push({ command: bytesHex(Uint8Array.from(t.command)), reply: t.reply && bytesHex(t.reply.subarray(1)) });
    this.lines.push(['ready', 1]);
    if (t.def.kind >= 3) this.answers.push([op, 0]);
    if (op === ANSWER) { this.answers.shift(); this.pins.setInput('request', 0); }
    if (this.answers.length && (t.def.kind >= 3 || op === ANSWER)) this.lines.push(['request', 1]);
  }
  status() { return { resets: this.resets, transactions: this.log.length, last: this.log.at(-1) ?? null, mode: this.mode, answers: this.answers.length }; }
}

// The BC driver's places in a body's code block (img at 0x50000000), each by one form that must match once:
// - pins: the driver's pin variables, `mov RDY,d0; mov d0,(V1); mov RQ,d1; mov d1,(V2); mov d0,(V3); mov 1,d2; mov
//   d2,(V4)` (E143 0x50141849), RDY and RQ the board's;
// - init: the module init, the function with that one call of it, which opens with `clr d0; movbu d0,(F); movbu
//   d0,(F+1)` (E143 0x5013e4bd): F the driver's off byte, F+1 its error byte, which the firmware prints as "damage";
// - main, handshake, link_up: BC_MAIN, the function after the init, `movm; add -32,sp; mov 2,d0; call HANDSHAKE; mov
//   d0,d1; exthu d1; cmp 0,d1; bne; call LINK_UP` (E143 0x5013e603, 0x50141bd5, 0x50140ee7);
// - channel: PER_SIO's, the link's record init's `clr d0; mov d0,(R-4); mov CH,d0; movbu d0,(R); clr d0; movbu
//   d0,(R+1)` (E143 0x50143d48);
// - state, ready, disable: the state machine's words, state from its opening `movhu (REQ),d2; movhu (a3),d0; mov d2,a0;
//   movhu (STATE),d1; call` (E143 0x5014543a), link ready 6 below it from the way out of state 1 (E143 0x5014568a
//   `movhu (READY),d1; clr d2; cmp d2,d1; beq`), disable between them, 4 below, from the way into state 2 (E143
//   0x501456ba `movhu (DISABLE),d1; clr d0`) right behind that function
// - status_rx: the bytes the driver asks for with opcode 0a, from its table's builder ({u16 opcode, u16 kind, builder,
//   printer, parser}, an entry an index: 01, 02 and 08 at 1 to 3, 0a at 5; E143 0x5014201c), `mov 1,d0; call; mov N,d0;
//   mov a2,a0; call`
// Returns them, code in disassembly notation; throws on none or two of any
const INIT_SPAN = 0x100, MAIN_SPAN = 0x200;
export function isMcuCode(img, pins) {
  const u32 = (o) => (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0, at = (o) => h8(0x50000000 + o);
  // the offsets where pat (null: any byte) matches in [from, to) and test holds
  const find = (pat, test = () => true, from = 0, to = img.length) => {
    const lead = pat.findIndex((b) => b !== null), out = [];
    for (let o = img.indexOf(pat[lead], from + lead); o >= 0 && o - lead + pat.length <= to; o = img.indexOf(pat[lead], o + 1)) {
      if (pat.every((b, k) => b === null || img[o - lead + k] === b) && test(o - lead)) out.push(o - lead);
    }
    return out;
  };
  const one = (what, hits) => {
    if (hits.length !== 1) throw new IsMcuError(`isMcuCode: ${hits.length} of ${what}${hits.length ? ` (${hits.slice(0, 4).map(at).join(', ')})` : ''}, want one`);
    return hits[0];
  };
  const W = [null, null, null, null], imm = (v) => [0x2c, v & 0xFF, v >> 8];
  const set = one('the driver\'s pin variables', find([...imm(pins.ready.pin), 0xfc, 0x81, ...W, 0x2d, pins.request.pin & 0xFF, pins.request.pin >> 8, 0xfc, 0x85, ...W, 0xfc, 0x81, ...W, 0x8a, 0x01, 0xfc, 0x89, ...W]));
  const calls = [];
  for (let o = 0; o < img.length; o++) if ((img[o] === 0xcd || img[o] === 0xdd) && callAt(img, o)?.to === set) calls.push(o);
  const call = one('the calls of the pin variables\' set-up', calls);
  const init = one('the module init', find([0x00, 0xfc, 0x82, ...W, 0xfc, 0x82, ...W], (o) => u32(o + 9) === u32(o + 3) + 1 && img[o - 3] >= 0xde && img[o - 3] <= 0xdf, call - INIT_SPAN, call));
  const main = one('BC_MAIN', find([0xcf, null, 0xf8, 0xfe, 0xe0, 0x80, 0x02], (o) => {
    const c = callAt(img, o + 7), n = c && o + 7 + c.len;
    return c && [0x81, 0x1d, 0xa5, 0x00, 0xc9].every((b, k) => img[n + k] === b) && callAt(img, n + 6);
  }, call, call + MAIN_SPAN));
  const c1 = callAt(img, main + 7), c2 = callAt(img, main + 7 + c1.len + 6);
  const rec = one('the link\'s record init', find([0x00, 0xfc, 0x81, ...W, 0x80, null, 0xfc, 0x82, ...W, 0x00, 0xfc, 0x82, ...W], (o) => u32(o + 11) === u32(o + 3) + 4 && u32(o + 18) === u32(o + 11) + 1, set, set + 0x4000));
  const st = u32(one('the state machine\'s opening', find([0xfc, 0xae, ...W, 0xf0, 0x63, 0xf1, 0xe8, 0xfc, 0xad, ...W, 0xcd], (o) => u32(o + 12) === u32(o + 2) + 2, set, set + 0x8000)) + 12);
  const word = (v) => [v & 0xFF, v >>> 8 & 0xFF, v >>> 16 & 0xFF, v >>> 24];
  const out = one('the way out of state 1', find([0xfc, 0xad, ...word(st - 6), 0x08, 0xa9, 0xc8], undefined, set, set + 0x8000));
  one('the way into state 2', find([0xfc, 0xad, ...word(st - 4), 0x00], undefined, out, out + 0x40));
  const E = [null, null, null, null, null, null, null, null, null, null, null, null];
  const table = one('the command table', find([0x01, 0, 2, 0, ...E, 0x02, 0, 2, 0, ...E, 0x08, 0, 1, 0, ...E, null, null, null, null, ...E, 0x0a, 0, 2, 0]));
  const asks = u32(table + 4 * 16 + 4) - IMAGE_BASE;
  if (find([0xcf, 0x20, 0xf8, 0xfe, 0xfc, 0x96, 0x98, 0x80, 0x01, 0xcd, null, null, null, null, 0x80, null, 0x98, 0xcd], undefined, asks, asks + 18).length !== 1) throw new IsMcuError(`isMcuCode: opcode 0a's builder ${at(asks)} has another form`);
  // the lens driver's event 32 (E143 0x502a9fc1): kind 32 with its u16 d0 at +10 of a 60-byte record on the stack
  const event = one('the lens driver\'s event 32', find([0x85, 32, 0xf8, 0x96, 0x04, 0xf8, 0x93, 0x0e, 0x3c, 0x50, 0xdd]));
  const code = (o) => 0x50000000 + o;
  return {
    pin_vars: [u32(set + 5), u32(set + 14)], off: u32(init + 3), damage: u32(init + 9), init: code(init), main: code(main),
    handshake: code(c1.to), link_up: code(c2.to), channel: img[rec + 8], state: st, ready: st - 6, disable: st - 4, status_rx: img[asks + 15], event: code(event),
  };
}

// BC's API command 7, a still's start, ends after four joins (0x62987d60, 0x50146621, D); of these the lens-sync
// module's command 9 (0x50146340) waits for the lens driver's event 32 (0x50131663). The driver raises it at the drive
// to the still's f-number (0x502a93ac, 0x502b7fbf; allowed by 0x6296e240, which 0x506ee92d sets in the aperture
// sequence 0x506ee09e), and a plain still's sequence is ordered by the camera driver (0x501502a1), which the lab does
// not run (S-STLCAP, take.mjs). So S-STLCAP raises it through the driver's own sender: the event is D; its place, first
// of the still's events, and its u16, 0 (the drive request's +58, not read further), are I
export function lensEvent(session) {
  session.lab.call(session.is_mcu.code.event, { d0: 0 }, null, [0, 64], LIMIT);
  session.is_mcu.lens_events = (session.is_mcu.lens_events ?? 0) + 1;
}

// The BC driver's start natively, as the boot's stages 1_o and 1_k run it (E143 0x50024b37 calls the init, docs/
// hle-gaps/4.6.md 4.6.5), in the play bring-up after H-SIOMAP, H-DPCINIT and the GIO slots (the driver's timers and
// its CS check end through deferred calls, D) and, with the native lens, right after the lens module init (H-LENSINIT):
// that init clears the lens events' callback (0x502a5dc8) and BC's registers its own (0x5012e447, D), so the other way
// round the lens-sync module would hear no event of the lens.
// - H-ISINIT: the module init on the lab task (it sleeps some ms in the reset: RST low 1 ms, mosi high, RST high);
//   checked: the pin variables, the reset released and no errlog;
// - H-ISTASK: BC_MAIN's static task started; its handshake finds RDY high and its state machine enters state 1 over
//   the link, or it logs the failure and sets its error byte; lab time runs until one of the two, START_MS at most.
//   With the controller the end is checked: state 1, link ready, no error byte, no errlog, the task waiting.
// The mutant ismcu-ready-low is the control: a controller that never raises RDY, so the handshake gives 0x8284 after
// its tries (0x50141afb, D) and the driver's error byte is set. (ismcu-no-step is A-ISMCU-2's: no step in 27's reply.)
// BC_INDICATOR, the boot's other task there, does not run
const START_MS = 3000, SLICE_MS = 5, WAITING = 0x4, DORMANT = 0x10, LIMIT = 4000000;
export function isMcuBringUp(session) {
  const lab = session.lab, sim = lab.sim, pins = sim.m.devices.ispins;
  const fail = (what) => { throw new IsMcuError(`H-ISINIT: ${what}`); };
  if (!pins) fail('the machine has no IS controller pins (isPins)');
  if (!session.sio_map) fail('PER_SIO\'s channel map is not set (H-SIOMAP)');
  const readyLow = session.opts.mutant === 'ismcu-ready-low';
  const code = isMcuCode(lab.image, BOARD.is_link.pins), noStep = session.opts.mutant === 'ismcu-no-step';
  const mcu = new IsMcu(pins, { statusRx: code.status_rx, readyLow, noStep, temperature: (command) => session.heat?.reading(command) ?? 0 });
  if (session.sio) session.sio.attach(code.channel, mcu);
  else {
    session.sio = new SioBus(lab, [{ channel: code.channel, device: mcu }]);
    session.sio.bring_up(true);
  }
  const index = session.sio.indices[code.channel], page = allowIndexPage(sim, index, (what) => new IsMcuError(`S-ISMCU: ${what}`));
  const u8 = (a) => sim.read(a, 1)[0], u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
  const e0 = lab.kernel.errors.length, errlog = () => isErrors(lab.kernel.errors.slice(e0));
  const tid = [...lab.nk.tasks()].filter(([, [e]]) => e === code.main).map(([t]) => t);
  if (tid.length !== 1 || lab.nk.state(tid[0]) !== DORMANT) fail(`static tasks with BC_MAIN's entry ${h8(code.main)}: ${tid.join(', ') || 'none'}, not one dormant`);
  lab.step(`H-ISINIT the BC module init ${h8(code.init)}`, () => lab.call(code.init, null, null, null, LIMIT));
  const vars = code.pin_vars.map((a) => sim.u32(a)), want = [pins.cfg.pins.ready.pin, pins.cfg.pins.request.pin];
  if (vars.join() !== want.join() || pins.level.reset !== 1 || errlog().length) {
    fail(`after the init ${h8(code.init)}: pin variables ${vars.join(', ')} (want ${want.join(', ')}), RST ${pins.level.reset}, errlog ${errlog().join('; ') || 'none'}`);
  }
  const st = { tid: tid[0], code, mcu, index, page: h8(page), words: () => ({ state: u16(code.state), ready: u16(code.ready), disable: u16(code.disable), damage: u8(code.damage) }) };
  session.is_mcu = st;
  lab.lt.allow.add(code.main);
  const [rc] = lab.nk.svc('act_tsk', { d0: tid[0] });
  if (rc !== K.E_OK) fail(`act_tsk(${tid[0]}) = ${rc}`);
  session.settle('H-ISTASK');
  const t0 = lab.lab_time(), done = () => { const w = st.words(); return w.ready || w.damage; };
  while (!done()) {
    if (lab.lab_time() - t0 >= START_MS * 1e6) fail(`BC_MAIN's start: neither link ready nor an error after ${START_MS} ms (${JSON.stringify(st.words())}, pins ${JSON.stringify(pins.level)}, task state 0x${lab.nk.state(tid[0]).toString(16)}, ${JSON.stringify(mcu.status())})`);
    run(lab, SLICE_MS);
  }
  session.settle('H-ISTASK');
  st.start_ms = (lab.lab_time() - t0) / 1e6;
  st.errlog = errlog();
  if (readyLow) return st;
  const w = st.words();
  if (w.state !== 1 || w.ready !== 1 || w.damage || w.disable || st.errlog.length || lab.nk.state(tid[0]) !== WAITING) {
    fail(`BC_MAIN's start: ${JSON.stringify(w)}, errlog ${st.errlog.join('; ') || 'none'}, task state 0x${lab.nk.state(tid[0]).toString(16)}: not in state 1 with the link ready`);
  }
  return st;
}
// The error log's entries without the driver's own trace of a write: the completion of every command of kind 1 but
// SetMode, StartCorr and index 25 logs 0x2d000001 with the severity 3 and the command's index, whatever its status
// (0x50141e99..0x50141edd, no test of d0, D); a failure's severity is 1 (0x5013e631, 0x50144bba, D)
const TRACE = [0x2D000001, 3];
export const isTrace = ([c, severity]) => c >>> 0 === TRACE[0] && severity === TRACE[1];
export const isErrors = (errors) => errors.filter((e) => !isTrace(e)).map(([c, , , at]) => `${h8(c)} from ${at}`);
// lab time, ms of it, inside a step (as src/lab/lens.mjs run)
function run(lab, ms) {
  lab.step_storm += Math.ceil(ms * N.WAIT_STORM_PER_MS);
  lab.lt.elapse_until(lab.lab_time() + ms * 1e6, () => lab.lab_time(), (x) => lab.run_to_event(x), N.STEP_HOOKS * 4 + ms * N.WAIT_HOOKS_PER_MS);
}
