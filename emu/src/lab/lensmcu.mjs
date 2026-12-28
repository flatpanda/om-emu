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
//   c2 f3      id 7: the lens's optics, per zoom step 8 binary32 and a u16, column by column (record +8256, 36 bytes
//              each; 0x502acbd1): L_FLact K0..K2 (mm), L_LatMAG K1 and K2, L_ObjPRINC K0..K2 (mm), L_LDinf (pulses).
//              The parser then sets the byte that makes the body use them (record +119058, 0x502acc5f): it computes
//              from them the focal length and the magnification it gives the IS controller (0x5013d1cb; zoomRecords)
//   c1 fe      id 71: LIFT_K_M, L_FCENCdiv (record +1140) x n bytes, all zoom steps of focus step 0 first (record
//              +9445 + 64 x zoom step + focus step; 0x502b0b7d), unless the lens ID is in the built-in table
//              0x60214d4c (13 lenses, 0x502b0bce)
//   81 e4      id 76: n u16 (record +11494; 0x502b114c), unless the ID is in 0x60216758 (6 lenses)
//   c1 01      id 77: 32 u16 (record +117810; 0x502b120a)
//   c1 2f      id 89: 2 bytes (record +117808; 0x502b10a9)
//   81 10      id 83, to a lens whose ID begins with 2 (the Panasonic and Leica lenses of lenses.mjs): two bytes not
//              read and a u16 whose bits 0 and 1 the driver keeps in the record (0x502b0aad). Bit 0 decides how such a
//              lens is polled: set, by id 84 (81 e3; 0x502c3649, 0x502af786), for which the model has no answer;
//              clear, as every other lens. What bit 1 means is ?; both 0 here (A-LENSMCU-1)
//   60 f0      type 3, command 101 with 5 data bytes: no reply
//   c1 80      id 69 (and 75): the lens's state (0x502b263d, below), polled from then on; at a capture id 75 asks for it
//              with the second parameter 2 (0x506eedb6), the reply that also fills the driver's capture snapshot
// and, sent later (docs/hle-gaps/4.1.md 4.1.8):
//   a0 b0      type 1 (0x502b7e8a; a0 b1 [00 00] for command id 0): the AF library's mode set (0x50974553 -> the lens
//              job 0x502c2635 -> 0x502c29ca: id 1, sub-code 0xfe, a value byte) at TAKE_FOCUS's MODE_UPDATE; data
//              count 0 and its completion 0x502b7efe reads only the status: no reply
// n is the zoom steps' count of the characteristics block. A-LENSMCU-1 (A): the lens's flags (record +1096), its
// function words and its tables beyond the characteristics S-LENS wrote are 0; so are its serial number and firmware
// version. A-LENSMCU-2 (A): the protocol version is 0x130a (tested for at 0x50122ad9; the driver knows newer ones, up
// to 0x140a), with no block mode; which version the 12-40 reports is ?.
//
// The focus (docs/hle-gaps/4.4.md 4.4.15; the names are the record dump's, 0x50118662 and 0x50118ab7, D). The driver
// counts it in pulses, signed 16 bits: L_PULSE_M[0] (record +40) is where the focus group stands, LAF_DIS_M[0..7]
// (+22..+36) the range it can take: [0] and [7] are its mechanical ends (Focus BKT's step 0x508c20b9 and Focus
// Stacking's plan 0x508c24eb hold their targets there, D), [1] and [6] the positions of infinity and of the closest
// distance (the AF library's getters 0x5094d1c3 and 0x5094d1f3 and its near limit 0x5094e558, the distance scale
// 0x5012932f..0x501293e8, and the lens fill 0x5011fe7f, which gives them to a picture's maker note as FocusStepInfinity
// and FocusStepNear, 0x50120032, 0x50120039; D); who reads [2]..[5] is ?. Focus BKT's step (0x508c27a6, D) is
//   LAF_TH_PLS[zoom step] (+1776) x 255 / LIFT_K_M[zoom step][L_FCENC] (+9445) x F(now) / F(wide open) x the setting
// and is taken from the position: the bracket runs toward LAF_DIS_M[0]. The frames that move the focus:
//   a0 b9      type 4, command 4 (0x502ba247; the synchronous drive's 0x502bfa73): the parameters are the target, s16;
//              no reply is parsed
//   b2 d1      type 4, command 7 (0x502bfb96): the aperture drive that goes with it, to the Av of its parameter
//              (0x502bfbf8), as id 33's b1 d1. Its completion 0x502ba58f reads u16 the aperture and u16 the focus
//              position, and puts them in the record as L_APACTnow and L_PULSE_M[0] (0x502b2bcf, 0x502b2baa)
//   b1 a2      type 3, command 96 with its mode byte 3 (0x502beb02, the builder 0x502b8899): the target, s16 (Focus
//              BKT's way back to its first position, 0x508c233b). Its completion 0x502b90a9 puts the reply's first u16
//              into the record as L_PULSE_M[0] (0x502b936c..0x502b9379; X: Focus BKT's way back gets there)
//   c1 fa      id 4 (0x502baa48), sub-code the aperture: L_Shade, 16 u16 to 0x6296c548 (0x502ad32c), asked by the
//              aperture module after its drive (0x506ee785). 8192 is 1.0: with no lens, or a failed read, the driver
//              fills the 16 with it (0x502af340). The model's lens does not shade: 8192 (A-LENSMCU-5)
// The state frame also carries the distance the lens is focused at, which the driver keeps in mm (record +12, L_OBJdst,
// 0x501186e0; its getter 0x502bc49f, which a still reads at 0x503bcf58) and nothing in the body computes: here the
// focus group's position turned back by the same thin lens (docs/hle-gaps/4.4.md 4.4.19), counted from where S-SCENE
// counts the subject's distance (A-LENSMCU-4).
//   60 80      type 3, command 96 (0x502b86e3 -> 0x502b9823), what the driver sends in place of the others once the lens
//              is in sync (docs/hle-gaps/4.2.md 4.2.27): the first parameter the operation (| 0x20 for 1..31 with a
//              protocol from 0x121a on, 0x502b987e), the second the aperture's, 254 for none; the data u16, u16, two bytes
//              and the operation's own (6: the AF mode, +6, 7 bytes; 3, 0x502b998b, and 4, 0x502b99b0: the AF's drives,
//              afnative.mjs, +6 the target, s16, 10 bytes, one less for 3 with the newer protocol; 0xff: 10 zeros,
//              0x502b9ad0). No reply; operation 6 is type 1's mode set (0x502c2716) and 0xff its opposite (0x502c273f),
//              and the driver then waits, state by state, for the status's bit 0x80 to be 1 or 0 (0x502c28a0..
//              0x502c28bc): so the lens sets it at the one and clears it at the other. The other operations, and a drive
//              with an aperture, are not known here
//   b1 88      type 6, id 73 (0x502c7c7d, the request built at 0x502c7c52): sent once the front end has frames and the
//              mechanism unit's wave outputs are programmed (docs/hle-gaps/4.2.md 4.2.27), so the lens's sync with them
//              (I); its parser reads nothing of the reply (0x502bb164..0x502bb171), so none is sent. What the lens then
//              does with its parameters ([03 02], X) is ?: nothing here (A-LENSMCU-1)
//   b1 89      type 6, id 74: at the front end's power-off (X: [00 80]), the sync's end (I); no reply for the same reason
//              (0x502bb15e..0x502bb171)
// The driver then polls the state (id 69) until its status has bit 15 (0x8000) and not bit 1 (mask 2, not yet at the
// target; 0x502bebdf..0x502bec06).
// A-LENSMCU-4 (A): what no published figure gives. The focus group stands in proportion to the image distance beyond
// the focal length, f^2 / (u - f) of a thin lens at f focused at u: position 0 is infinity and LAF_DIS_M[0], and the
// other end a magnification of 1/4 (LAF_DIS_M[7]). LAF_DIS_M[1] is infinity too: E146 and E147 take it for the infinity
// of the 12-40 and three more lenses, and E143 for one, in L_LDinf's place (E146 0x5013ee01, E143 0x5013e318; D). So
// the lens has no overrun behind infinity, nor travel past the closest distance: [6] is [7]. The body's focus scale of
// 1..100 (0x5012930f, D), which gives its first 10 to the way from [0] to [1] and its last 10 to that from [6] to [7],
// then reads 11 at infinity and 91 at the near end (X). The four places between [1] and [6] are evenly spaced
// (rangeEntry). The closest distance (record +1178) is then f + 4 f. A pulse is 1 um of it, or as many um as keep a longer lens's range in 16 bits. LAF_TH_PLS is
// a tenth of the depth of focus N x 15 um at the widest aperture (so the setting's 10 is about one depth of focus),
// LIFT_K_M 255 (the factor 1). A drive ends at once.
// A-LENSMCU-5 (A): the lens is A-LENSMCU-4's thin lens for the image stabiliser too, and does not shade. The zoom
// step's focal length f does not change with the focus; the magnification is the focus group's distance from infinity
// over f; the principal point's distance (L_ObjPRINC) is 0, so the camera turns about the lens's own middle; infinity
// is pulse 0. (E146 and E147 then take a figure of their own table off the focal length for the lenses they know, the
// 12-40 among them, by its zoom and focus steps: 2 % or less here; E146 0x5013ce57, D and X.) A real lens's curves are
// not known: those the firmware has built in for 19 older lenses (0x60211bdc) are of this size, and have a principal
// point of 30 to 130 mm for the most part (docs/hle-gaps/4.7.md 4.7.73).
// A-LENSMCU-6 (A; the E118 family, constructor's margin): two lenses read on an E-M5 Mark II (X, docs/hle-gaps/4.4.md
// 4.4.26) report infinity as LAF_DIS_M[1] and their nearest focus as [6]; [0] and [7] are travel past both, the same at
// each end (63 % of the range on one, 12 % on the other: an eighth here). Without a margin [0] is [1] and [7] is [6]
// (A-LENSMCU-4).
import { FirmwareError } from './errors.mjs';
import { lensOf, stepOf, apertures, focalOf, fnumberOf } from './lenses.mjs';

export class LensError extends FirmwareError {}

// the builder 0x502b7f40's codes under class 0xb0 / 0xb1 (LensMcu drive)
const DRIVE_CODES = new Set([0xd0, 0xd1, 0xd2, 0xd7, 0xdc, 0xdd]);

const SYNC_TO = [3, 4], SYNC_NEW = 32;   // command 96 in step: the drives to a position, and the newer protocol's bit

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
  f32(v) { return this.u32(new Uint32Array(Float32Array.of(v).buffer)[0]); }
  bytes(a, n = a.length) { for (let i = 0; i < n; i++) this.u8(a[i] ?? 0); return this; }
  zeros(n) { for (let i = 0; i < n; i++) this.u8(0); return this; }
  done() { return Uint8Array.from(this.b); }
}
// A-LENSMCU-3 (A): 16 focus steps (L_FCENCdiv, record +1140), id 71's bytes a zoom step, evenly spaced over the range;
// the lenses the firmware has built in have 16 or 17 (0x60214d4c; I). None is refused: the driver logs a frame of class
// 0xcx with no data as an error (0x40, 0x502c1558, X)
const FOCUS_STEPS = 16;
// A-LENSMCU-4: the near end's magnification, the most pulses a range may take, the circle of confusion (um), the part
// of the depth of focus LAF_TH_PLS is, LIFT_K_M's 255 (a factor of 1), and the distance position 0 stands
// for (the scene's farthest, m)
const NEAR_MAGNIFICATION = 0.25, RANGE_MAX = 30000, CIRCLE_UM = 15, TH_PART = 0.1, LIFT_ONE = 255, FAR_M = 10000;
// the state frame's distance field: its unit and its infinity (0x502b26bb..0x502b26be, 0x502b26af..0x502b26b7; D)
const DISTANCE_MM = 5, INFINITY_U16 = 0xffff;
const SHADE_ONE = 8192;          // L_Shade's 1.0 (0x502af347; D)
const s16 = (lo, hi) => ((lo | hi << 8) << 16) >> 16;
// the check byte the classes 0x8x and 0xcx carry after their data (0x502c1ea7; its value is ?, unread)
const CHECKED = (cls) => (cls & 0xf0) === 0xc0 || (cls & 0xf0) === 0x80;

export class LensMcu {
  constructor(lens = lensOf(), { margin = 0 } = {}) {
    this.lens = lens;
    this.margin = margin;          // the travel past each end of the focus range, a part of it (A-LENSMCU-6)
    this.um = Math.max(1, Math.ceil(Math.max(...this.lens.zoom) * 1000 * NEAR_MAGNIFICATION * (1 + margin) / RANGE_MAX));   // um a pulse
    this.position = 0;             // the focus group, pulses from infinity (A-LENSMCU-4)
    this.asked = null;             // the last setFocus's {focus_m, position}
    this.driven = null;            // the target of the last focus drive, null: none since a series asked
    this.stuck = false;            // a lens that takes the focus drives and does not move (a test's control)
    this.zeros = false;            // the optics, the shading and the drives' replies 0 (a test's control, lens-noopt)
    this.stopped = null;           // the Av the aperture is stopped down to, null: wide open (stopTo)
    this.zoom = 0;                 // the zoom step the ring is at (S-SCENE's focal length, the nearest step)
    this.af_sync = false;          // the status's bit 0x80 (60 80's operation 6)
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
  // the near end of the focus range at this zoom step, pulses (LAF_DIS_M[6]; [1] is 0)
  near(z = this.zoom) { return Math.round(this.lens.zoom[z] * 1000 * NEAR_MAGNIFICATION / this.um); }
  // the travel past each end, pulses (A-LENSMCU-6)
  past(z = this.zoom) { return Math.round(this.near(z) * this.margin); }
  // LAF_DIS_M[i]: infinity at 1, the near end at 6, and at 0 and 7 the travel past them, none without a margin
  // (A-LENSMCU-4, A-LENSMCU-6; docs/hle-gaps/4.3.md 4.3.120)
  rangeEntry(i) { return i === 0 ? 0 - this.past() : i === 7 ? this.near() + this.past() : Math.round(this.near() * (i - 1) / 5); }
  // the closest distance of a zoom step, mm: the thin lens at the near end's magnification, 5 f (record +1178)
  closest_mm(z = this.zoom) { return Math.round(this.lens.zoom[z] * (1 + 1 / NEAR_MAGNIFICATION)); }
  // where the focus group stands for the thin lens to be focused at focus_m, pulses
  positionOf(focus_m) {
    const f = this.focal();
    return Math.min(this.near(), Math.round(f * f / Math.max(focus_m * 1000 - f, 1e-3) * 1000 / this.um));
  }
  // the focus group where the thin lens is focused at focus_m (the AF's result, S-SCENE's focus distance); true when it
  // moved
  setFocus(focus_m) {
    const at = this.positionOf(focus_m), moved = at !== this.position;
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
  focusTo(f, to = s16(f.p1, f.p2)) {
    const past = this.past();
    if (to < -past || to > this.near() + past) throw new LensError(`S-LENSMCU: the focus drive ${frameName(f)} asks for the position ${to}, outside the lens's range ${0 - past}..${this.near() + past}`);
    this.driven = to;
    if (!this.stuck) this.position = to;
  }
  // Whether the focus is right for a series' further frame, the group at `from` for the frame before and driven cleared
  // since: a drive came and the group is at its target, elsewhere than before or at an end of the range. There the
  // firmware holds its targets and sends the drive all the same: Focus BKT's at position 0 (E144 0x506b4bb3..0x506b4c1c,
  // D), and the first of a list's with the lens at the near end (E142 0x50640116..0x50640120, D)
  took(from) { return this.driven !== null && this.position === this.driven && (this.position !== from || this.position <= 0 || this.position >= this.near()); }
  focal() { return this.lens.zoom[this.zoom]; }
  // the focus step the group stands in, 0 at infinity (L_FCENC; A-LENSMCU-3)
  focusStep() { return Math.min(FOCUS_STEPS - 1, Math.max(0, Math.floor(this.position * (FOCUS_STEPS - 1) / this.near()))); }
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
    if (cls === 0xb1 && (code === 0x88 || code === 0x89)) return () => null;              // ids 73, 74: the sync (above)
    if ((cls === 0xc0 || cls === 0xc1) && code === 0xf6) return this.version;              // id 1
    if ((cls === 0xc0 || cls === 0xc1) && code === 0xf4) return this.blockMode;            // id 9
    if (cls === 0xa0 && code === 0xf5 && p1 === 1 && p2 === 0) return () => null;          // id 6, sub-code 1
    if ((cls === 0xc0 || cls === 0xc1) && code === 0xf9) return this.identity;             // id 3
    if (cls === 0xc1 && code === 0x02 && p1 === 0 && p2 === 0) return this.functions;      // id 80, sub-code 0
    if (cls === 0xc3 && code === 0xf0) return this.characteristics;                        // id 64
    if (cls === 0xc2 && code === 0xf3) return this.zoomRecords;                            // id 7
    if (cls === 0xc1 && code === 0xfe) return this.liftFactors;                            // id 71
    if (cls === 0x81 && code === 0xe4) return this.zoomWords;                              // id 76
    if (cls === 0xc1 && code === 0x01) return () => new Out().zeros(64).done();            // id 77: 32 u16
    if (cls === 0xc1 && code === 0x2f) return () => new Out().zeros(2).done();            // id 89: 2 bytes
    if (cls === 0x81 && code === 0x10 && !p1 && !p2) return () => new Out().zeros(4).done();   // id 83: 2 bytes, a u16
    if (cls === 0x60 && code === 0xf0 && f.tx.length === 5) return () => null;             // type 3, command 101
    if (cls === 0x60 && code === 0x80 && (p1 & ~SYNC_NEW) === 6 && f.tx.length === 7) return () => { this.af_sync = true; return null; };
    if (cls === 0x60 && code === 0x80 && p1 === 0xff && f.tx.length === 10 && f.tx.every((b) => b === 0)) return () => { this.af_sync = false; return null; };   // no drive: a move here is over at once
    if (cls === 0x60 && code === 0x80 && p2 === 0xfe) {                                          // type 3, command 96 in step: the AF's drives
      const mode = p1 & ~SYNC_NEW, short = mode === 3 && p1 & SYNC_NEW ? 1 : 0;
      if (SYNC_TO.includes(mode) && f.tx.length === 10 - short) return (x) => { this.focusTo(x, s16(x.tx[6], x.tx[7])); return null; };
    }
    if (cls === 0x60 && code === 0x80 && this.margin && f.tx.length >= 6) return this.exposureDrive;   // the E118 family's
    if (cls === 0xc1 && code === 0x80) return this.state;                                  // id 69, 75
    if (cls === 0xa0 && ((code === 0xb0 && p1 === 0xfe) || (code === 0xb1 && !p1 && !p2))) return () => null;   // type 1
    if ((cls === 0xb0 || cls === 0xb1) && DRIVE_CODES.has(code)) {                   // ids 0, 1, 33, 34, 36, 37
      return (x) => { this.stopTo(x); return this.drive(); };
    }
    if (cls === 0xb2 && code === 0xd1) return this.driveWithFocus;                         // type 4, command 7
    if (cls === 0xa0 && code === 0xb9) return (x) => { this.focusTo(x); return null; };    // type 4, command 4
    if ((cls === 0xb0 || cls === 0xb1) && code === 0xa2) return (x) => { this.focusTo(x); return new Out().u16(this.zeros ? 0 : this.position).done(); };   // type 3, command 96
    if ((cls === 0xb0 || cls === 0xb1) && code === 0xa3) return this.distanceDrive;        // type 3, command 3: to a distance
    if (cls === 0xc1 && code === 0xfa) return this.shade;                                  // id 4: 16 u16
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
  // but 2 and 96 (0x502b8334..0x502b835c): u16 AV_EFFECT to the request's +6, u8 ZM_ENCODER +8, u8 LENS_STATUS +9, and
  // for ids 1, 33, 34, 8192 and 8193 hands the u16 to 0x502b2bcf, which puts it in the record as L_APACTnow (+16, when
  // 0x50126a08 says so). When the drive fails the driver puts the Av it asked for there itself (0x502b83da). The answer
  // is the Av the aperture took, the zoom step and the status 0 (what its bits mean is ?, A-LENSMCU-1)
  // Where the aperture then stands: id 33 (0xd1) closes it to its parameter, an Av in 1/256 (X: the plan's, 1276 for
  // F5.6), held between the step's widest and narrowest; id 1 (0xd7) opens it, as id 33 with bit 15 set does (the
  // widest Av with 0x8000, 0x502b804f..0x502b806a, D). The other codes' parameters are not read and leave it (?)
  stopTo(f) {
    if (f.code !== 0xd1 && f.code !== 0xd7) return;
    const av = f.p1 | f.p2 << 8, [wide, narrow] = apertures(this.lens, this.zoom);
    this.stopped = f.code === 0xd7 || av & 0x8000 || av <= wide ? null : Math.min(av, narrow);
  }
  // the f-number the aperture stands at, and as an Av (L_APACTnow): stopped down, but no wider than the zoom step's
  // widest (the ring turned since the drive)
  apact() { const [wide] = apertures(this.lens, this.zoom); return this.stopped === null ? wide : Math.max(this.stopped, wide); }
  fnumber() { return fnumberOf(this.apact()); }
  drive() { return this.zeros ? new Uint8Array(4) : new Out().u16(this.apact()).u8(this.zoom).u8(0).done(); }
  // type 4, command 7, b2 d1: the aperture's drive in a focus series, with the focus position in its reply
  // (0x502ba5da..0x502ba60a). Commands 8 to 10 (b2 d2, b2 d7, b2 07), parsed alike, are refused
  driveWithFocus(f) { this.stopTo(f); return this.zeros ? new Uint8Array(4) : new Out().u16(this.apact()).u16(this.position).done(); }
  shade() { const o = new Out(); for (let i = 0; i < 16; i++) o.u16(this.zeros ? 0 : SHADE_ONE); return o.done(); }
  // the E118 family's live-view command (docs/hle-gaps/4.4.md 4.4.26): p1 the focus action, the data u16 the
  // aperture, u16, two bytes, then u16 the target pulse for action 3 (D). Action 0xfe leaves the focus as it is (X with
  // one lens on a camera, 4.4.26); an action the driver was not seen to send stops the session. The aperture is not taken
  exposureDrive(f) {
    if (f.p1 === 0xfe || f.p1 === 0) return null;
    if ((f.p1 & 0x1f) === 3 && f.tx.length >= 8) { this.focusTo(f, s16(f.tx[6], f.tx[7])); return null; }
    throw new LensError(`S-LENSMCU: the focus action ${f.p1} of ${frameName(f)} is not modelled`);
  }
  // type 3, command 3 (E118: LENS_FOCUS_MODE_DST_ABS): the focus to a distance, 5 mm a unit, 0xffff infinity (D: the
  // body's own log text). The reply's first u16 is the position it stands at then (X: the RESULT the shell's `lens focus 3`
  // prints on a camera, 4.4.26)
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
  // the record dump's L_FLenc, L_APmin, L_APmax, L_APACTmin, L_APACTmax, 0x50118d20, then L_AFjdg, L_LDmaxmin and
  // L_DSTmin, the closest distance in mm, below); 65 bytes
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
    o.bytes(name).u8(n).u8(0).u8(FOCUS_STEPS).u8(0).u8(0).u8(k).u16(focalOf(L, 0)).u16(focalOf(L, n - 1)).zeros(12).u16(0);
    const col = (fn) => { for (let i = 0; i < n; i++) o.u16(fn(i)); };
    col((i) => focalOf(L, i));                                // +0 the focal length
    const ap = (i, k) => apertures(L, i)[k];                  // the step's widest (0) and narrowest (1)
    col((i) => ap(i, 0)); col((i) => ap(i, 1));               // +2, +4
    col((i) => ap(i, 0)); col((i) => ap(i, 1));               // +6, +8
    // +10 L_AFjdg, +12 L_LDmaxmin: with a margin the whole travel LAF_DIS_M[7] - [0] (X: 2631 on the zoom read,
    // A-LENSMCU-6), else 0
    col(() => 0); col((i) => (this.margin ? this.near(i) + 2 * this.past(i) : 0));
    // +14 (record +1178 + 16 i), the closest distance in mm (D): the AF library makes the distance in m of a position
    // from it, it / 1000 x ([6] - [1]) / (position - [1]) of LAF_DIS_M (0x509726ef..0x50972763), and it and the driver
    // compare it with the distance the lens is focused at (L_OBJdst; 0x5094e159..0x5094e17e, 0x502b38a0..0x502b38da).
    // The AF's near limit is [1] + ([6] - [1]) x it / 20 (0x5094e558..0x5094e573): with 0 there no drive passes [1]
    col((i) => this.closest_mm(i));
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
  // id 7, by A-LENSMCU-5: the body takes x = max(0, L_PULSE_M[0] - L_LDinf) pulses, FL = K0 + K1 x + K2 x^2 of L_FLact,
  // the magnification b = K1 x + K2 x^2 of L_LatMAG and P = K0 + K1 x + K2 x^2 of L_ObjPRINC, and gives the IS
  // controller 32 (FL (1 + b) + b P) and 2048 b (0x5013d1cb..0x5013d2a9, 0x5013d386). A thin lens focused nearer moves
  // out by b f, which the position counts in um a pulse
  zoomRecords() {
    const Z = this.lens.zoom;
    if (this.zeros) return new Uint8Array(Z.length * (8 * 4 + 2));
    const o = new Out(), col = (fn) => { for (const f of Z) o.f32(fn(f)); }, zero = () => 0;
    col((f) => f); col(zero); col(zero);                      // L_FLact K0..K2
    col((f) => this.um / (1000 * f)); col(zero);              // L_LatMAG K1, K2
    col(zero); col(zero); col(zero);                          // L_ObjPRINC K0..K2
    for (let i = 0; i < Z.length; i++) o.u16(0);              // L_LDinf
    return o.done();
  }
  liftFactors() { return new Out().bytes(new Array(FOCUS_STEPS * this.lens.zoom.length).fill(LIFT_ONE)).done(); }   // LIFT_K_M (A-LENSMCU-4)
  zoomWords() { return new Out().zeros(2 * this.lens.zoom.length).done(); }
  // id 69 (0x502b263d; the sync layer's poll, its sub-code 0x0600 from 0x502c3669..0x502c369c: the header's second
  // parameter 6): u32 the lens's status (record +4, the record dump's L_STATUS_M, 0x50118662), the zoom step (+8,
  // L_ZMENC), the focus step (+9, L_FCENC), u16 the distance the lens is focused at (+12, L_OBJdst in mm, distance()),
  // u16 the actual aperture (+16, L_APACTnow; its copy at +18 is left alone for this sub-code, bit 0x400), two bytes
  // (+20, +21), 8 u16 for the parameter's bit 1 (+22, LAF_DIS_M), and a list of as many u16 as the first
  // parameter says, one for 0 (+40, L_PULSE_M; 0x8000 ends it; 0x502b2759..0x502b281c). With the front end's frames the
  // driver asks once a frame for 4 (docs/hle-gaps/4.2.md 4.2.27): the group's position at 4 times (I), here where it
  // stands (A-LENSMCU-1). The values S-LENS wrote (status 0x8000, the zoom step, the aperture, apact()), the focus
  // group's distance, range and position (A-LENSMCU-4) and 0 elsewhere (A-LENSMCU-1); another parameter is not decoded.
  // id 75 with the sub-code 0x0200 (the second parameter 2), a capture's (camapp.mjs lens_snapshot): bit 1 is set, so
  // the same fields at the same places, and with bit 0x400 clear the actual aperture's copy at +18 is taken from +16
  // (0x502b263d, D). The dispatcher 0x502bacaf parses its reply twice, into the capture snapshot 0x6296c8dc and into
  // the current state (0x502badc4, D)
  state(f) {
    if ((f.p1 !== 0 || (f.p2 !== 6 && f.p2 !== 2)) && (f.p1 !== 4 || f.p2 !== 6)) {
      throw new LensError(`S-LENSMCU: the state frame ${frameName(f)} is not decoded (only [00 06], [04 06] and [00 02])`);
    }
    const o = new Out().u32(this.af_sync ? 0x8080 : 0x8000).u8(this.zoom).u8(this.focusStep()).u16(this.distance()).u16(this.apact()).u8(0).u8(0);
    // the parameter's bit 1: 8 u16, LAF_DIS_M (A-LENSMCU-4)
    for (let i = 0; i < 8; i++) o.u16(this.rangeEntry(i));
    for (let i = 0; i < Math.max(1, f.p1); i++) o.u16(this.position);     // the list
    return o.done();
  }
}
