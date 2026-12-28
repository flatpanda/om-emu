// S-LENSMCU: the lens's own microcontroller at the far end of the lens serial controller (src/dev/lensssc.mjs;
// docs/hle-gaps/4.4.md 4.4.2, the evidence), a model of the frames the body's lens driver sends and of the replies its
// parsers read. The lens is one of lenses.mjs, the session's lens model (the M.Zuiko 12-40mm F2.8 PRO by default, the
// lens S-LENS stood for): its identity, name, focal lengths and apertures at each zoom step are the values S-LENS
// writes into the driver's record (I: the lens's published specification), here carried by the protocol's replies; a
// field the lab has no value for is 0 (A-LENSMCU-1). This module needs no firmware (the tests).
//
// The seam (what a later model of the lens's firmware puts in its place): frame(f) -> the reply's bytes on the wire
// (or null for none), f = {cls, code, p1, p2, tx, mode, count, dma} as the controller sees the frame: its header's class,
// code and two parameter bytes, its data bytes, the mode word, the packet's count and whether the reply goes by DMA.
// A frame the model does not know throws a LensError naming it; the controller stops the session there.
//
// The protocol (D unless tagged; the body's addresses, E143): the lens driver turns a request (type, command id,
// sub-code) into a frame: type 6 requests through the table 0x602f33bc (0x502ba920: command id -> class and code, the
// class 0xc0 or 0xc1 and 0xb0 or 0xb1 by the lens's protocol version, 0x502af723, and its block mode, 0x502ac8b4; the
// sub-code's two bytes the header's parameters), type 5 and type 3 through their own builders (0x502ba64e,
// 0x502b861d). The reply of a frame of class 0x8x or 0xcx carries one byte more than its parser reads (the driver
// takes the controller's count less one, 0x502c1ea7; I: a check byte, its value ? and unread: 0 here). The parsers by
// command id are dispatched at 0x502bacaf; multi-byte fields are little-endian (0x5012b3e3, 0x5012b3fb). The frames
// the lens's start sends, in order (X, docs/hle-gaps/4.4.md 4.4.2):
//   (initial)  header 0, mode 7: the wake-up (0x502c545b), no reply
//   b0 f2      type 5 (0x502ba64e, code 0xf2 for its first form): no reply is parsed (0x502ba7d9)
//   c0 f6      id 1: u16 the protocol version (0x6296c924..: 0x0b0a is an old lens, read as 0x1000; bits 1 or 3 set
//              mark the newer protocol, 0x502af723), u16 the lens's serial clock (0x502c12a4 turns it into the
//              controller's divider; 500 gives the divider the driver starts with, 575) (0x502af357)
//   c0 f4      id 9: u16 a, u16 b: a > 1 and 0 < b < 13 put the lens in a block mode (0x502ac85f)
//   a0 f5      id 6, sub-code 1: no reply
//   c1 f9      id 3: the lens ID (6 bytes, 0x6296cd2e), 12 bytes (0x6296cd34; a serial number, I), u16 (0x6296cd40;
//              the lens firmware's version, I) (0x502af58d)
//   c1 02      id 80, sub-code 0: a count n of function words, n u32 (record +119096, +119104) (0x502b1522)
//   c3 f0      id 64: the lens's characteristics block (0x502affc2, below)
//   c2 f3      id 7: n records of 8 u32 and a u16 per zoom step, column by column (record +8256, 36 bytes each;
//              0x502acbd1)
//   c1 fe      id 71: (record +1140) x n bytes (record +9445; 0x502b0b7d), unless the lens ID is in the built-in table
//              0x60214d4c (13 lenses, 0x502b0bce)
//   81 e4      id 76: n u16 (record +11494; 0x502b114c), unless the ID is in 0x60216758 (6 lenses)
//   c1 01      id 77: 32 u16 (record +117810; 0x502b120a)
//   c1 2f      id 89: 2 bytes (record +117808; 0x502b10a9)
//   81 10      id 83, to a lens whose ID begins with 2 (the Panasonic and Leica lenses of lenses.mjs): two bytes not
//              read and a u16 whose bits 0 and 1 the driver keeps in the record (docs/hle-gaps/4.4.md 4.4.2 has the
//              addresses); what they mean is ?, 0 here (A-LENSMCU-1)
//   60 f0      type 3, command 101 with 5 data bytes: no reply
//   c1 80      id 69 (and 75): the lens's state (0x502b263d, below), polled from then on; at a capture id 75 asks for it
//              with the second parameter 2 (0x506eedb6), the reply that also fills the driver's capture snapshot
// and, sent later (docs/hle-gaps/4.1.md 4.1.8):
//   a0 b0      type 1 (0x502b7e8a; a0 b1 [00 00] for command id 0): the AF library's mode set (0x50974553 -> the lens
//              job 0x502c2635 -> 0x502c29ca: id 1, sub-code 0xfe, a value byte) at TAKE_FOCUS's MODE_UPDATE; data
//              count 0 and its completion 0x502b7efe reads only the status: no reply
// n is the zoom steps' count of the characteristics block. A-LENSMCU-1 (A): the lens's flags (record +1096), its
// function words and its tables beyond the characteristics S-LENS wrote are 0; so are its serial number and firmware
// version. A-LENSMCU-2 (A): the protocol version is 0x130a, the newest the driver tests for (0x50122ad9), with no block
// mode; which version the 12-40 reports is ?.
//
// The focus (docs/hle-gaps/4.4.md 4.4.15; the names are the record dump's, 0x50118662 and 0x50118ab7, D). The driver
// counts it in pulses, signed 16 bits: L_PULSE_M[0] (record +40) is where the focus group stands, LAF_DIS_M[0..7]
// (+22..+36) the range it can take, of which the body reads the first as one end and the last as the other (Focus
// BKT's step 0x508c20b9 and Focus Stacking's plan 0x508c24eb, D). Focus BKT's step (0x508c27a6, D) is
//   LAF_TH_PLS[zoom step] (+1776) x 255 / LIFT_K_M[zoom step][L_FCENC] (+9445) x F(now) / F(wide open) x the setting
// and is taken from the position: the bracket runs toward LAF_DIS_M[0]. The frames that move the focus:
//   a0 b9      type 4, command 4 (0x502ba247; the synchronous drive's 0x502bfa73): the parameters are the target, s16;
//              no reply is parsed
//   b2 d1      type 4, command 7 (0x502bfb96): the aperture drive that goes with it, as id 33's b1 d1
//   b1 a2      type 3, command 96 with its mode byte 3 (0x502beb02, the builder 0x502b8899): the target, s16 (Focus
//              BKT's way back to its first position, 0x508c233b); the completion 0x502b90a9 reads two bytes, not named
//   c1 fa      id 4 (0x502baa48), sub-code the aperture: 16 u16 to 0x6296c548 (0x502ad32c), asked by the aperture
//              module after its drive (0x506ee785); what they mean is not read, 0 here (A-LENSMCU-1)
// The state frame also carries the distance the lens is focused at, which the driver keeps in mm (record +12, L_OBJdst,
// 0x501186e0; its getter 0x502bc49f, which a still reads at 0x503bcf58) and nothing in the body computes: here the
// focus group's position turned back by the same thin lens (docs/hle-gaps/4.4.md 4.4.19), counted from where S-SCENE
// counts the subject's distance (A-LENSMCU-4).
// The driver then polls the state (id 69) until its status has bit 0x8000 and not bit 2 (0x502bebdf).
// A-LENSMCU-4 (A): what no published figure gives. The focus group stands in proportion to the image distance beyond
// the focal length, f^2 / (u - f) of a thin lens at f focused at u: position 0 is infinity and LAF_DIS_M[0], and the
// other end a magnification of 1/4 (LAF_DIS_M[7]; the six between them evenly spaced). A pulse is 1 um of it, or as
// many um as keep a longer lens's range in 16 bits. LAF_TH_PLS is a tenth of the depth of focus N x 15 um at the widest
// aperture (so the setting's 10 is about one depth of focus), LIFT_K_M 255 (the factor 1). A drive ends at once.
// A-LENSMCU-5 (A; the E118 family, constructor's margin): two lenses read on an E-M5 Mark II (X, docs/hle-gaps/4.4.md
// 4.4.23) report infinity as LAF_DIS_M[1] and their nearest focus as [6]; [0] and [7] are travel past both, the same at
// each end (63 % of the range on one, 12 % on the other: an eighth here). Without a margin the table is A-LENSMCU-4's.
import { FirmwareError } from './errors.mjs';
import { lensOf, stepOf, apertures, focalOf, fnumberOf } from './lenses.mjs';

export class LensError extends FirmwareError {}

// the builder 0x502b7f40's codes under class 0xb0 / 0xb1 (LensMcu drive)
const DRIVE_CODES = new Set([0xd0, 0xd1, 0xd2, 0xd7, 0xdc, 0xdd]);

const hx = (v, n = 2) => (v >>> 0).toString(16).padStart(n, '0');
export const frameName = (f) => `${hx(f.cls)} ${hx(f.code)} [${hx(f.p1)} ${hx(f.p2)}]${f.tx.length ? ` data ${Array.from(f.tx, (b) => hx(b)).join(' ')}` : ''}`;

// the protocol version (A-LENSMCU-2) and the serial clock in kHz the lens reports, the same for every lens of
// lenses.mjs
const MCU_VERSION = 0x130a, MCU_CLOCK_KHZ = 500;

// a little-endian writer
class Out {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 0xff); return this; }
  u16(v) { this.b.push(v & 0xff, (v >>> 8) & 0xff); return this; }
  u32(v) { this.u16(v & 0xffff); this.u16(v >>> 16); return this; }
  bytes(a, n = a.length) { for (let i = 0; i < n; i++) this.u8(a[i] ?? 0); return this; }
  zeros(n) { for (let i = 0; i < n; i++) this.u8(0); return this; }
  done() { return Uint8Array.from(this.b); }
}
// A-LENSMCU-3 (A): one byte a zoom step in id 71's table (record +1140; the driver logs a frame of class 0xcx with no
// data as an error, 0x40, 0x502c1558, X: with 0 bytes a step the reply of c1 fe was refused)
const BYTES_PER_STEP = 1;
// A-LENSMCU-4: the near end's magnification, the most pulses a range may take, the circle of confusion (um), the part
// of the depth of focus LAF_TH_PLS is, LIFT_K_M's 1, and the distance position 0 stands for (the scene's farthest, m)
const NEAR_MAGNIFICATION = 0.25, RANGE_MAX = 30000, CIRCLE_UM = 15, TH_PART = 0.1, LIFT_ONE = 255, FAR_M = 10000;
// the state frame's distance field: its unit and its infinity (0x502b26bb..0x502b26be, 0x502b26af..0x502b26b7; D)
const DISTANCE_MM = 5, INFINITY_U16 = 0xffff;
const s16 = (lo, hi) => ((lo | hi << 8) << 16) >> 16;
// the check byte the classes 0x8x and 0xcx carry after their data (0x502c1ea7; its value is ?, unread)
const CHECKED = (cls) => (cls & 0xf0) === 0xc0 || (cls & 0xf0) === 0x80;

export class LensMcu {
  constructor(lens = lensOf(), { margin = 0 } = {}) {
    this.lens = lens;
    this.margin = margin;          // the travel past each end of the focus range, a part of it (A-LENSMCU-5)
    this.um = Math.max(1, Math.ceil(Math.max(...this.lens.zoom) * 1000 * NEAR_MAGNIFICATION * (1 + margin) / RANGE_MAX));   // um a pulse
    this.position = 0;             // the focus group, pulses from infinity (A-LENSMCU-4)
    this.asked = null;             // the last setFocus's {focus_m, position}
    this.stuck = false;            // a lens that takes the focus drives and does not move (a test's control)
    this.stopped = null;           // the Av the aperture is stopped down to, null: wide open (stopTo)
    this.zoom = 0;                 // the zoom step the ring is at (S-SCENE's focal length, the nearest step)
    this.frames = [];              // every frame: [name, reply length] (the last ones: PlaySession.trim cuts it)
    this.frames_n = 0;             // the frames, all of them
    this.counts = new Map();       // frame name -> times seen
  }
  // the zoom ring set to the step nearest focal_mm; true when the step changed
  setFocal(focal_mm) {
    const z = stepOf(this.lens, focal_mm);
    if (z === this.zoom) return false;
    const focus_m = this.focus_m();
    this.zoom = z;
    if (this.asked) this.setFocus(focus_m);
    return true;
  }
  // the near end of the focus range at this zoom step, pulses (LAF_DIS_M[7]; [0] is 0)
  near() { return Math.round(this.focal() * 1000 * NEAR_MAGNIFICATION / this.um); }
  // the travel past each end, pulses, and LAF_DIS_M[0..7]
  past() { return Math.round(this.near() * this.margin); }
  range() {
    const near = this.near(), past = this.past();
    return this.margin ? [-past, 0, 1, 2, 3, 4, 5, near + past].map((v, i) => (i > 1 && i < 7 ? Math.round(near * v / 5) : v)) : Array.from({ length: 8 }, (_, i) => Math.round(near * i / 7));
  }
  // the focus group where the thin lens is focused at focus_m (the AF's result, S-SCENE's focus distance); true when it
  // moved
  setFocus(focus_m) {
    const f = this.focal(), at = Math.min(this.near(), Math.round(f * f / Math.max(focus_m * 1000 - f, 1e-3) * 1000 / this.um)), moved = at !== this.position;
    this.position = at;
    this.asked = { focus_m, position: at };
    return moved;
  }
  // the distance the lens is focused at, m
  focus_m() {
    if (this.asked?.position === this.position) return this.asked.focus_m;
    const f = this.focal();
    return this.position <= 0 ? FAR_M : Math.min(FAR_M, (f + f * f / (this.position * this.um / 1000)) / 1000);
  }
  // the state frame's distance: 5 mm a unit, 0xffff for infinity, which the body keeps as mm and -1 (0x502b26af..
  // 0x502b26bf); a distance past the field's range (327 m) is infinity too
  distance() {
    const v = Math.round(this.focus_m() * 1000 / DISTANCE_MM);
    return this.position <= 0 || v >= INFINITY_U16 ? INFINITY_U16 : v;
  }
  // a focus drive to the target pulse; a target outside the range the lens reported is refused
  focusTo(f) {
    const to = s16(f.p1, f.p2), past = this.past();
    if (to < -past || to > this.near() + past) throw new LensError(`S-LENSMCU: the focus drive ${frameName(f)} asks for the position ${to}, outside the lens's range ${-past}..${this.near() + past}`);
    if (!this.stuck) this.position = to;
  }
  focal() { return this.lens.zoom[this.zoom]; }
  frame(f) {
    const name = frameName(f), h = this.handler(f);
    if (!h) throw new LensError(`S-LENSMCU: the lens has no answer for the frame ${name} (mode ${f.mode}${f.dma ? ', DMA' : ''})`);
    const data = h.call(this, f);
    const reply = data === null ? null : CHECKED(f.cls) ? Uint8Array.from([...data, 0]) : data;
    this.frames.push([name, reply ? reply.length : 0]);
    this.frames_n += 1;
    const k = `${hx(f.cls)} ${hx(f.code)}`;
    this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
    return reply;
  }
  handler(f) {
    const { cls, code, p1, p2 } = f;
    if (cls === 0x00 && code === 0x00 && f.mode === 7) return () => null;                  // the wake-up
    if ((cls === 0xb0 || cls === 0xb1) && code === 0xf2) return () => null;                // type 5's first form
    if (cls === 0xb1 && code === 0xff && !p2 && p1 <= 1) return this.type5ff;              // type 5's 0xff form
    if ((cls === 0xc0 || cls === 0xc1) && code === 0xf6) return this.version;              // id 1
    if ((cls === 0xc0 || cls === 0xc1) && code === 0xf4) return this.blockMode;            // id 9
    if (cls === 0xa0 && code === 0xf5 && p1 === 1 && p2 === 0) return () => null;          // id 6, sub-code 1
    if ((cls === 0xc0 || cls === 0xc1) && code === 0xf9) return this.identity;             // id 3
    if (cls === 0xc1 && code === 0x02 && p1 === 0 && p2 === 0) return this.functions;      // id 80, sub-code 0
    if (cls === 0xc3 && code === 0xf0) return this.characteristics;                        // id 64
    if (cls === 0xc2 && code === 0xf3) return this.zoomRecords;                            // id 7
    if (cls === 0xc1 && code === 0xfe) return this.zoomBytes;                              // id 71
    if (cls === 0x81 && code === 0xe4) return this.zoomWords;                              // id 76
    if (cls === 0xc1 && code === 0x01) return () => new Out().zeros(64).done();            // id 77: 32 u16
    if (cls === 0xc1 && code === 0x2f) return () => new Out().zeros(2).done();            // id 89: 2 bytes
    if (cls === 0x81 && code === 0x10 && !p1 && !p2) return () => new Out().zeros(4).done();   // id 83: 2 bytes, a u16
    if (cls === 0x60 && code === 0xf0 && f.tx.length === 5) return () => null;             // type 3, command 101
    if (cls === 0x60 && code === 0x80 && f.tx.length >= 6) return this.exposureDrive;      // the E118 family's aperture and focus in one
    if (cls === 0xc1 && code === 0x80) return this.state;                                  // id 69, 75
    if (cls === 0xa0 && ((code === 0xb0 && p1 === 0xfe) || (code === 0xb1 && !p1 && !p2))) return () => null;   // type 1
    if ((cls === 0xb0 || cls === 0xb1) && DRIVE_CODES.has(code)) {                   // ids 0, 1, 33, 34, 36, 37
      return (x) => { this.stopTo(x); return this.drive(); };
    }
    if (cls === 0xb2 && code === 0xd1) return this.drive;                                  // type 4, command 7
    if (cls === 0xa0 && code === 0xb9) return (x) => { this.focusTo(x); return null; };    // type 4, command 4
    if ((cls === 0xb0 || cls === 0xb1) && code === 0xa2) return (x) => { this.focusTo(x); return new Out().zeros(2).done(); };   // type 3, command 96
    if ((cls === 0xb0 || cls === 0xb1) && code === 0xa3) return this.distanceDrive;        // type 3, command 3: to a distance
    if (cls === 0xc1 && code === 0xfa) return () => new Out().zeros(32).done();            // id 4: 16 u16
    return null;
  }
  // type 5's 0xff form (0x502ba70a..0x502ba71e, [01 00]; 0x502ba78a..0x502ba79c, [00 00]; class 0xb1 with the newer
  // protocol), which LENS_MAIN's camera-off sends (X: at the power-off on the native TAKE route, docs/hle-gaps/4.1.md
  // 4.1.32): its completion 0x502ba7d9 reads 5 bytes of the reply (0x502ba802..0x502ba85b): u8 property 20289, u8
  // 20305, u16 20330, u8 20337 (0x5004188b); what they mean is not read, 0 here (A-LENSMCU-1)
  type5ff() { return new Out().u8(0).u8(0).u16(0).u8(0).done(); }
  // the builder 0x502b7f40's frames of class 0xb0 or 0xb1 (by the block mode, 0x502b7f96..0x502b7fa7; its id table
  // 0x602f3010, the request's u16 the two parameter bytes, 0x502b7f6d..0x502b7f82): id 0 code 0xd0, id 33 0xd1, id 34
  // 0xd2, id 1 0xd7 (or 0xd1 with the value's bit 15 set, 0x502b8029..0x502b8064), id 36 0xdc, id 37 0xdd. The native
  // TAKE route sends id 33 [fc 04] and then id 1's 0xd7 [00 00] at the preview button (X: front2, function 106;
  // docs/hle-gaps/4.1.md 4.1.32). Their completion 0x602d9296 (0x502b8276) reads 4 bytes of the reply for every id
  // but 2 and 96 (0x502b8334..0x502b835c): u16 to the request's +6, u8 +8, u8 +9, and for ids 1, 33, 34, 8192 and
  // 8193 hands the u16 to 0x502b2bcf, which only records it (0xa32caa8c +16, when 0x50126a08 says so); what the
  // fields mean is not read, 0 here (A-LENSMCU-1)
  // Where the aperture then stands: id 33 (0xd1) closes it to its parameter, an Av in 1/256 (X: the plan's, 1276 for
  // F5.6), held between the step's widest and narrowest; id 1 (0xd7) opens it, as id 33 with bit 15 set does (the
  // widest Av with 0x8000, 0x502b804f..0x502b806a, D). The other codes' parameters are not read and leave it (?)
  stopTo(f) {
    if (f.code !== 0xd1 && f.code !== 0xd7) return;
    const av = f.p1 | f.p2 << 8, [wide, narrow] = apertures(this.lens, this.zoom);
    this.stopped = f.code === 0xd7 || av & 0x8000 || av <= wide ? null : Math.min(av, narrow);
  }
  // the f-number the aperture stands at, and as an Av (L_APACTnow)
  apact() { return this.stopped ?? apertures(this.lens, this.zoom)[0]; }
  fnumber() { return fnumberOf(this.apact()); }
  drive() { return new Out().u16(0).u8(0).u8(0).done(); }
  // the E118 family's live-view command (docs/hle-gaps/4.4.md 4.4.23): p1 the focus
  // action, the data u16 the aperture, u16, two bytes, then u16 the target pulse for action 3 (D). Action 0xfe leaves the
  // focus as it is (X with one lens on a camera, 4.4.23); an action the driver was not seen to send stops the session
  exposureDrive(f) {
    if (f.p1 === 0xfe || f.p1 === 0) return null;
    if ((f.p1 & 0x1f) === 3 && f.tx.length >= 8) { this.focusTo({ ...f, p1: f.tx[6], p2: f.tx[7] }); return null; }
    throw new LensError(`S-LENSMCU: the focus action ${f.p1} of ${frameName(f)} is not modelled`);
  }
  // type 3, command 3 (E118: LENS_FOCUS_MODE_DST_ABS): the focus to a distance, 5 mm a unit, 0xffff infinity (D: the
  // body's own log text). The reply's first u16 is the position it stands at then (X: the RESULT the shell's `lens focus 3`
  // prints on a camera, 4.4.23)
  distanceDrive(f) {
    const v = f.p1 | f.p2 << 8;
    if (!this.stuck) this.setFocus(v === INFINITY_U16 ? FAR_M : v * DISTANCE_MM / 1000);
    return new Out().u16(this.position).done();
  }
  version() { return new Out().u16(MCU_VERSION).u16(MCU_CLOCK_KHZ).done(); }
  blockMode() { return new Out().u16(0).u16(0).done(); }
  identity() { return new Out().bytes(this.lens.id, 6).zeros(12).u16(0).done(); }
  functions() { return new Out().u8(0).done(); }
  // id 64 (0x502affc2): u32 flags (+1096), the ID (+1100), the name (32 bytes, +1106), n the zoom steps (<= 32,
  // +1138), a byte (+1139), c (<= 64, +1140: id 71's bytes per step), two bytes (+1141, +1142), k (<= 15, +1143),
  // u16 the wide and the tele focal length (+1144, +1146), 12 bytes (+1148), u16 (+1160); then the zoom steps' entries
  // (+1164 + 16 i) column by column, 8 u16 each (+0 the focal length, +2 / +4 the apertures, +6 / +8 the actual ones,
  // the record dump's L_FLenc, L_APmin, L_APmax, L_APACTmin, L_APACTmax, 0x50118d20; +10..+14 not named); 65 bytes
  // (+1680), a byte, 3 u16 (+1745..); n u16 (+1776); n u16, or n bytes when bit 0 of the header's second parameter is
  // clear (+1840); n bytes (+1904); 4 bytes (+1936); for n > 1 four groups (+164, +344, +524, +704 of +1776's base, at
  // record +1776) of 5 x 18 u16, for n = 1 four of 5 x 3 u16 and 30 bytes; then for m = k + 1: 3 x 4m u16 and 5 x 4m
  // bytes (+3620); u32 and 21 u16 and 12 bytes (+8184..+8252: u32, 4, 4, 4 and 3 u16, 3 x 4 bytes, 3 x 3 u16, 2 u16,
  // a byte); and, when the reply is as long as the driver's size check wants (0x502b0a2c), a byte and a u16 (+8253,
  // +8254). The values are S-LENS's (I) and 0 elsewhere (A-LENSMCU-1)
  characteristics(f) {
    const L = this.lens, n = L.zoom.length, k = 0, m = k + 1, o = new Out();
    o.u32(0).bytes(L.id, 6);
    const name = new Array(32).fill(0);
    for (let i = 0; i < L.record.length && i < 32; i++) name[i] = L.record.charCodeAt(i);
    o.bytes(name).u8(n).u8(0).u8(BYTES_PER_STEP).u8(0).u8(0).u8(k).u16(focalOf(L, 0)).u16(focalOf(L, n - 1)).zeros(12).u16(0);
    const col = (fn) => { for (let i = 0; i < n; i++) o.u16(fn(i)); };
    col((i) => focalOf(L, i));                                // +0 the focal length
    const ap = (i, k) => apertures(L, i)[k];                  // the step's widest (0) and narrowest (1)
    col((i) => ap(i, 0)); col((i) => ap(i, 1));               // +2, +4
    col((i) => ap(i, 0)); col((i) => ap(i, 1));               // +6, +8
    // +10; +12 the whole travel LAF_DIS_M[7] - [0], +14 the nearest focus in mm (X: 2631 and 300 on the zoom read,
    // A-LENSMCU-5; without a margin 0, A-LENSMCU-1)
    const um = (i) => L.zoom[i] * 1000 * NEAR_MAGNIFICATION, travel = (i) => { const k = Math.round(um(i) / this.um); return k + 2 * Math.round(k * this.margin); };
    col(() => 0); col((i) => (this.margin ? travel(i) : 0)); col((i) => (this.margin ? Math.round(L.zoom[i] * (1 + 1 / NEAR_MAGNIFICATION)) : 0));
    o.zeros(65).u8(0).u16(0).u16(0).u16(0);
    col((i) => Math.max(1, Math.round(fnumberOf(ap(i, 0)) * CIRCLE_UM * TH_PART / this.um)));   // +1776 LAF_TH_PLS (A-LENSMCU-4)
    if (f.p2 & 1) col(() => 0); else o.zeros(n);              // +1840
    o.zeros(n).zeros(4);                                      // +1904, +1936
    if (n === 1) o.zeros(4 * 5 * 3 * 2 + 30); else o.zeros(4 * 5 * 18 * 2);
    o.zeros(3 * 4 * m * 2 + 5 * 4 * m);                       // +3620
    o.u32(0).zeros(2 * (4 + 4 + 4 + 3)).zeros(12).zeros(2 * 9).u16(0).u16(0).u8(0);   // +8184..+8252
    o.u8(0).u16(0);                                           // +8253, +8254
    return o.done();
  }
  zoomRecords() { const n = this.lens.zoom.length; return new Out().zeros(n * (8 * 4 + 2)).done(); }
  zoomBytes() { return new Out().bytes(new Array(BYTES_PER_STEP * this.lens.zoom.length).fill(LIFT_ONE)).done(); }   // LIFT_K_M (A-LENSMCU-4)
  zoomWords() { return new Out().zeros(2 * this.lens.zoom.length).done(); }
  // id 69 (0x502b263d; the sync layer's poll, its sub-code 0x0600 from 0x502c3669..0x502c369c: the header's second
  // parameter 6): u32 the lens's status (record +4, the record dump's L_STATUS_M, 0x50118662), the zoom step (+8,
  // L_ZMENC), a byte (+9), u16 the distance the lens is focused at (+12, L_OBJdst in mm, distance()), u16 the actual
  // aperture (+16, L_APACTnow; its copy at +18 is left alone for this sub-code, bit 0x400), two bytes (+20, +21), 8 u16
  // for the parameter's bit 1 (+22, LAF_DIS_M), and a list of (first parameter, 0 here, + 1) u16 (+40, L_PULSE_M;
  // 0x8000 ends it). The values S-LENS wrote (status 0x8000, the zoom step, the aperture, apact()), the
  // focus group's distance, range and position (A-LENSMCU-4) and 0 elsewhere (A-LENSMCU-1); another parameter is not
  // decoded.
  // id 75 with the sub-code 0x0200 (the second parameter 2), a capture's (camapp.mjs lens_snapshot): bit 1 is set, so
  // the same fields at the same places, and with bit 0x400 clear the actual aperture's copy at +18 is taken from +16
  // (0x502b263d, D). The dispatcher 0x502bacaf parses its reply twice, into the capture snapshot 0x6296c8dc and into
  // the current state (0x502badc4, D)
  state(f) {
    if (f.p1 !== 0 || (f.p2 !== 6 && f.p2 !== 2)) throw new LensError(`S-LENSMCU: the state frame ${frameName(f)} is not decoded (only [00 06] and [00 02])`);
    const o = new Out().u32(0x8000).u8(this.zoom).u8(0).u16(this.distance()).u16(this.apact()).u8(0).u8(0);
    for (const v of this.range()) o.u16(v);   // the parameter's bit 1: 8 u16
    o.u16(this.position);                                 // the list: one entry
    return o.done();
  }
}
