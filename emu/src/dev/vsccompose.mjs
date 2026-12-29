// COMPOSE(c) of the OM-1 VSC model: the latched mirror bank of channel c mixed
// into the output RAM (u32 Cr << 16 | Cb << 8 | Y per pixel of the active window): the A13 feature check over the name
// table and reg_class[]/features[], the A15 CTRL3 opt-in with its ASSUMED note, the plane geometry (A6, A7 PLANC 0,
// A12, A16 bus spans, A18 start position), the OSDFMT/OSDCP2 rules, the lab view mask and plane order, the OSD planes
// (8-bit index, nearest sampling, palette bank by OSDCP2, linear blend in tra / 31) and the IMG planes (format 0: YC
// 4:2:2 Y0 Cb Y1 Cr, two-tap linear, opaque; imgRow, imgRows, drawImg), and with the A19 opt-in the face/AF frame
// plane: IMG format 2, an 8-bit index into the eight YCbCr words at +0xD00..+0xD1C, index 0 transparent (drawFace);
// with the A-IMGARGB-1 opt-in IMG2 in format 3, 32 bits a pixel with its own alpha (argbRow, drawArgb);
// with the A-VSCHIST-3 opt-in the histogram unit's registers in their writers' form (histForm); with the A-EVFLEVEL-1
// opt-in the EVF's OSD planes at a level of its level table (evfLevelWord); with A-EVFFIELDS-1 the EVF's two-field scan
// (scanForm, Compose.lines); with A-PEAK-1 the peaking unit (peakForm, peakPlane); with A-HILIGHT-1 and A-HILIGHT-2
// the highlight and shadow unit, off and on (hilightForm, hilightRow). histMeasure: the histogram unit's bins of a
// frame, counted from the IMG plane the unit's source field names, sampled as drawImg samples it (imgRows).
import { MODEL_INFO } from '../fw/model.mjs';
import { BOARD } from '../fw/board.mjs';
import { E, NOTE, D, CH, FACE_FIRST, FACE_LAST, PAL_BASE, OUTPUT_SIZE, chanDbg, udiv } from './vscdefs.mjs';
import { sameWords } from '../util/bytes.mjs';

const R = { INTEN1: 0x00C, INTST1: 0x010, DMAEN: 0x060, IMG_DMASADR: 0x390, OSD_DMASADR: 0x39C, IMG_DMALD: 0x3A8,
  OSD_DMALD: 0x3B4, IMG_DMABN: 0x3C0, OSD_DMABN: 0x3CC, IMGDMASPOS: 0x3D8, OSDDMASPOS: 0x3DC, IMG_FMT: 0x400,
  OSDFMT1: 0x40C, OSDFMT2: 0x410, VIDEOAREA1: 0x420, VIDEOAREA2: 0x424, IMG_AREA1: 0x42C, OSD_AREA1: 0x450,
  OSDRESO: 0x4C0, IMG2BC: 0x4C4, O1BC: 0x4D0, OSDCP2: 0x4E0, IMG1RSZ1: 0x4F0, IMG2RSZ1: 0x504, IMG3RSZ1: 0x51C,
  OSD_RSZ1: 0x534, PEAK1: 0x5E0, MIXODR1: 0x618, MIXODR2: 0x61C, IMG_PLANC: 0x620, OSD_PLANC: 0x62C, OSDMIX: 0x638,
  BG: 0x63C, SYNC1: 0x720, SYNC2: 0x728, SYNC4: 0x730, MONI3: 0xE80 };
const BC_V19 = 0x10F;
// The same count at 50 Hz (docs/hle-gaps/4.9.md 4.9.12): [7:0] is half the blink's cycle over the frame's whole ms
// (0x501e1993..0x501e19a7, D), so 250 / 16 = 15 at 16683 us and 250 / 20 = 12 at 20000 us (X, a 1080p50 sink: format
// 14). Taken on the HDMI channel alone: the panels run at 60 Hz. As 15, it changes nothing in a picture (A13)
const BC_50HZ = 0x10C;
const HDR = { CHANNEL: 0, WIDTH: 1, HEIGHT: 2, FRAME: 3, ERRORS: 4, PAL_UNWRITTEN: 5, SKIPPED: 6, DRAWN: 7, OX: 8, OY: 9,
  MIX_FLAGS: 10, T_LO: 11, T_HI: 12, STATUS: 13, ASSUMED: 14, VIEW: 15 };
const UNW = 0xFFFFFFFF;
const RC_NONE = 0, RC_MODEL = 1, RC_STORED = 2;
const REG_CLASS = [[0x00C, 0x010, RC_MODEL], [0x014, 0x018, RC_STORED], [0x030, 0x038, RC_STORED], [0x05C, 0x05C, RC_STORED],
  [0x060, 0x060, RC_MODEL], [0x068, 0x068, RC_STORED], [0x084, 0x33C, RC_STORED], [0x368, 0x38C, RC_STORED],
  [0x390, 0x3DC, RC_MODEL], [0x400, 0x410, RC_MODEL], [0x420, 0x424, RC_MODEL], [0x42C, 0x430, RC_MODEL],
  [0x438, 0x43C, RC_MODEL], [0x444, 0x448, RC_MODEL], [0x450, 0x454, RC_MODEL], [0x45C, 0x460, RC_MODEL],
  [0x468, 0x46C, RC_MODEL], [0x4C0, 0x4C8, RC_MODEL], [0x4D0, 0x4E0, RC_MODEL], [0x4F0, 0x578, RC_MODEL],
  [0x5E0, 0x5E0, RC_MODEL], [0x618, 0x63C, RC_MODEL], [0x660, 0x6D8, RC_STORED], [0x6E4, 0x6F8, RC_STORED],
  [0x720, 0x720, RC_MODEL], [0x724, 0x724, RC_STORED], [0x728, 0x728, RC_MODEL], [0x72C, 0x72C, RC_STORED],
  [0x730, 0x730, RC_MODEL], [0x734, 0x73C, RC_STORED], [0xE80, 0xE80, RC_MODEL]];
const FEATURES = [[0x004, 0x1C0, 0x1C0], [0x008, 1, 1], [0x03C, 0x4000, 0x4000], [0x044, 0x4000, 0x4000], [0x428, 0x29, 0x08],
  [0x580, 0x2E, 0x2E], [0x584, 0x2E, 0x2E], [0x588, 0x2E, 0x2E], [0x58C, 0x2E, 0x2E], [0x590, 0x30, 0x30], [0x594, 0x32, 0x32],
  [0x598, 0x2E, 0x2E], [0x5A0, 0x100, 0x100], [0x5A8, 0x100, 0x100], [0x5AC, 0x100, 0x100], [0x5B0, 0x100, 0x100],
  [0x5B4, 0x100, 0x100]];
// A13 on the HDMI channel 0: the A13 registers whose HDMI-open value differs from the TFT's (X: SRAM3 0x2000 where
// both panels have 0x4000), the others as the TFT's (docs/om1-vsc-spec.md A13). VIDEOAREA3 is the window's first line, as
// its one writer stores it beside VIDEOAREA2 (0x501dfc56..0x501dfc5e, D; X: 41 for 1080p, 25 for 720p, 36 for 480p; the
// panels' 0x29 and 8 are their own first lines). On a board of the E143 family's compositor (BOARD.vsc kind 1: the panels on channels 1 and 2, channel 0 the HDMI's
// alone), where the HDMI open runs: E143, and since 2026-11-23 E146 and E147 (X: the same state after their open of
// format 13, test_hdmi.mjs; docs/hle-gaps/4.9.md 4.9.2)
const FEATURES_HDMI = new Map([[0x044, 0x2000]]);
const HDMI_A13 = BOARD.vsc.kind === 1;
// The class of channel register offset off in these tables: [class, [EVF value, TFT value] or null] with class
// MODEL, STORED, FEATURES or UNWRITTEN (test_dev's vsc-classes compares it with check_display's parse of
// checks/fixtures/om1-vsc-tables.c)
export function registerClass(off) {
  const f = FEATURES.find(([o]) => o === off);
  if (f) return ['FEATURES', [f[1], f[2]]];
  const c = regClassOf(off);
  return [c === RC_MODEL ? 'MODEL' : c === RC_STORED ? 'STORED' : 'UNWRITTEN', null];
}
function regClassOf(off) {
  for (const [first, last, cls] of REG_CLASS) if (off >= first && off <= last) return cls;
  return RC_NONE;
}
// IMG2AREA3 = 0 under progressive scan (A13): 0x501e2484(channel) copies IMG1's area, scaler and format registers onto
// IMG2's when a panel is opened again with the through image on it (X: the TFT at the HDMI cable's plug with the live
// view on, docs/hle-gaps/4.9.md 4.9.9), and with them IMG1AREA3, never written, which reads 0. The register is field
// mode's: its setters write it only with SYNC1 bit 24 clear (0x501dfdba..0x501dfe27, D)
const IMG2AREA3 = 0x440, PROGRESSIVE = 1 << 24;
// A-EVFFIELDS-1 (opt-in, bit 0 of CH_ASSUME2, bit 8 of the header's ASSUMED; docs/hle-gaps/4.2.md 4.2.14): the EVF's
// two-field scan, which EVF Frame Rate High opens it in. D and X, against the progressive scan: SYNC1 bit 24 clear,
// SYNC2 and SYNC4 the two fields' lines (657 and 658 for 1315; E147 409 and 410 for 819), each area's height and its y
// inside the window halved (VIDEOAREA2, IMGn and OSDn AREA2; 0x501dfd65, 0x501dfeb4, 0x501dfc18), AREA3 the second
// field's first line (0x501dfe0b, 0x501dff33), and the DMA address, stride and vertical steps as they were. I: each
// field shows every other row of the progressive picture, the first the even ones, so a plane's row is 2 i + field, and
// the picture of the two is the progressive one (steps left as they were show the whole source in half the lines only
// if a field takes two of them a line). Any other form, AREA3 not AREA2's y among them, stays FIELD_MODE
const A_FIELDS_BIT = 256, VIDEOAREA3 = 0x428, BC_FIELDS = 0x11F;
// The registers a change of the scan leaves otherwise than an open does, taken to change nothing under the opt-in, in
// either scan (D, 0x501e298b): CTRL2 1, CTRL3 8 and VLFRM 0x1110 (0x501e29dd, 0x501e2bc7), CTRL2 and CTRL3 with the bits
// 0x501e04b7 ORs in (0x40, or 0xc0 in two fields); a plane's AREA3, which the progressive setters do not write, so that a
// two-field scan's stays; and, with HILIGHT1 never written (its reset 0 is both modes off), HIBC and a highlight window
// of no width and no height (X). E146 and E147 work that window out from the one they read, 0 while it was never written:
// its y becomes (y - start) / 2 + start on the way in and (y - start) * 2 + start on the way back (E146 0x501e8dc7..
// 0x501e8dfc and 0x501e9070..0x501e9095, start 41; E147 0x501f0958..0x501f098e, start 34, then 17), so E146 leaves y 20,
// 0xffff and 0x8014 in turn and E147 0; E143 writes none. Where a window without rows stands is taken to change nothing
const AREA3_REGS = new Set([0x434, 0x440, 0x44C, 0x458, 0x464, 0x470]), VLFRM = 0x02C;
const fieldsFeature = (off, x, lit) => {
  if (HI_OFFS.has(off)) return !lit && (off === HI.HIBC ? !(x & ~0xFF) : off === HI.HIAREA1 ? x === 0 : off === HI.HIAREA2 ? !(x & 0xFFFF) : off === HI.HIAREA3 && !(x >>> 16));
  if (off === VLFRM) return x === 0x1110;
  const set = x & ~0xC0;
  return off === 0x004 ? set === 1 : off === 0x008 && (set === 1 || set === 8);
};
// the opt-ins of channel c, both bytes
export const optIns = (v, c) => v.dbg[chanDbg(c, CH.ASSUME)] | v.dbg[chanDbg(c, CH.ASSUME2)] << 8;
const P_IMG1 = 0, P_IMG2 = 1, P_IMG3 = 2, P_OSD1 = 3, PLANES = 6;
const UNAPPLIED = BOARD.vsc.unapplied;
// The highlight and shadow unit (docs/hle-gaps/4.2.md 4.2.10; D, E143's addresses): the window HIAREA1 {x, width},
// HIAREA2 {y, height}, HIAREA3 y (0x501e1bff), the blink half period in frames HIBC [7:0] (0x501e1a3e), HILIGHT1 with
// the highlight's mode [9:8] and the shadow's [5:4] (0x501e1b8f, DISPLAY cmd 8: 0 off, 1 steady, 2 blinking, from
// api_disp 0x503e6bc6's API_DISP_SELECT_HILIGHT and _SHADOW 2, 1, 0) and the picture layer (bit 0, 0x501e1b2c),
// HILIGHT2 {lpf, highlight threshold, shadow threshold} (0x501e1b52), HILIGHT3 and 4 the two colours {Cr, Cb, Y}
// (0x501e1b6e, 0x501e1b8a), all of them but the mode by DISPLAY cmd 7 (0x501dcd8f, 0x501e1ac2)
const HI = { HIAREA1: 0x48C, HIAREA2: 0x490, HIAREA3: 0x494, HIBC: 0x4CC, HILIGHT1: 0x5D0, HILIGHT2: 0x5D4, HILIGHT3: 0x5D8, HILIGHT4: 0x5DC };
const HI_OFFS = new Set(Object.values(HI)), HILIGHT1 = HI.HILIGHT1;
// A-HILIGHT-1 (opt-in, CH_ASSUME bit 6): with HILIGHT1 written 0 (both modes off) the unit's other registers leave the
// picture as it is, whatever layer its bit 0 names. DISPLAY cmd 7 writes them, before cmd 8 sets a mode, and the end (cmd 8 with both modes 0) leaves
// them written (D); that the chip looks at none of them while both modes are 0 is I
const A_HILIGHT_OFF_BIT = 64;
// A-HILIGHT-2 (opt-in, CH_ASSUME bit 7): the unit on, its registers in their writers' forms (hilightForm), drawn over
// the picture layer. D: the modes; the thresholds, which the two starts (playback's 0x50ac4b40, the live view's
// 0x50bd1de0..0x50bd2102) take from 192..255 for the highlight and 0..63 for the shadow (0x50ac4c9c, 0x50ac4d16;
// 0x50bd1f65, 0x50bd1ff4) and the setter stores as the low byte of 4 x the level, so as the low byte of a 10-bit level
// whose top bits are 11 and 00 (that split is I); the colours, full-range BT.601 YCbCr as every colour of the VSC
// (0x501dcdd0..0x501dcee3); the blink half period, (cycle in ms / 2) / the frame's ms (0x501e1983..0x501e19a7; 31
// frames of the default 1000 ms cycle at 60 Hz, X). I: the level compared is the plane's Y as the resizer puts it on
// the output, at or above the highlight's (its top value 255 could mark nothing otherwise) and at or below the
// shadow's (its 0 likewise); a marked pixel is replaced whole by its colour, under the planes above; layer 0 is IMG1
// and layer 1 IMG2, where the rec view with playback's INFO at Detail has its picture and sets the bit (X, HILIGHT1
// 0x221; docs/hle-gaps/4.3.md 4.3.124); a blinking mode shows the colour for the first half period of the channel's frame count, then not for the next (the
// chip's phase is ?)
// The window's x is the screen's less a lead that the channel's open pairs with the registers 0x580..0x58c: these 46 and
// no lead (E143 0x501df800, E146 0x501e597b, every channel; E147's others), or 0 and a lead of 46 (E147's channel of
// output 2, 0x501ed351..0x501ed38f, taken off by the setter 0x501ef8fc..0x501ef902 in 13 bits; X: 0x1fe60400 on its EVF,
// whose window starts at 20). So the screen's x is the register's + 46 - [0x580] (I: that the chip's two are one delay)
const A_HILIGHT_ON_BIT = 128, HI_MODES = 0x330, HI_LAYER = 1, HI_DELAY = 0x580, HI_LEAD = 46, HI_X_MASK = 0x1FFF;
// A-PEAK-1 (opt-in, bit 3 of CH_ASSUME2, bit 11 of the header's ASSUMED; docs/hle-gaps/4.2.md 4.2.16): the peaking
// unit, which outlines the sharp edges of IMG1. D, E143's addresses, all of them the unit's only writers:
//   PEAK1       bit 0 on, bit 4 the plane, 0 for IMG1 (0x501e27ae)
//   IMG1AREA2   two lines earlier and two more than the request's (0x501e2656, 0x501e2662), the lines the filter's
//               window holds back; PEAKAREA1-3 the request's area less 2 pixels on each side (0x501e2671..0x501e26b8),
//               its x less the channel's lead as the highlight's window has it (E147 0x501f0460..0x501f0478: 46 on its
//               EVF, where register 0x580 is 0)
//   PEAK2, 3    the threshold T in 20 bits and T ^ 0x1fffff, so -T - 1 in 21 (0x501e2967)
//   PEAK4, 5    the colour, twice: Cr, Cb and Y of 10 bits each (0x501e27c8; red 1020, 336, 304)
//   PEAK6-8     nine signed bytes (0x501e2832), a 5 x 5 filter's quadrant in zigzag order (I): with the mirrored places
//               counted both sets the firmware has, {36, -6, -6, -2, -1, -2, 0, 0, 0} and {24, 12, 12, -8, 4, -8,
//               -6, -6, -2} (0x501dd7ca, 0x501dd7f6), sum to 0, as an edge filter's do; in row order neither does
//   PEAK9       a signed offset of 11 bits, 0 with 'Image Brightness Adj.' off: -160 for white and yellow, +160 for
//               black and red (0x501e27f2, 0x501e27fd, 0x501e2818)
//   PEAK10-14   a curve of five straight pieces over 0..255: a slope in 1/128, then {y, x, slope} at each knee; the
//               firmware's one curve is continuous so: 209 x 77 / 128 = 126, 126 + 46 x 22 / 128 = 134 (0x501dd820)
// I: the plane is shown at the request's place, as without the unit; its Y goes through the curve and then the filter;
// a pixel of PEAKAREA whose sum is above T or below -T - 1 is replaced by its colour, one per sign; the offset is in the
// colours' 10-bit scale (so +-40) and moves the Y of the plane's other pixels; and with PEAK1 0 the registers the unit
// was left with change nothing. In a two-field scan (A-EVFFIELDS-1) the setter halves the request's y and height and holds
// back the same two lines and the same 2 pixels in each field (0x501e265a..0x501e266d, 0x501e269e..0x501e26b6, D), so
// the filter is taken to see one field's lines, those two rows apart in the picture (I). ?: the chip's rounding, and
// whether it widens the line
export const A_PEAK_BIT = 0x800, PEAK_LINES = 2;
const PEAKAREA1 = 0x480, PEAK_EDGE = 2;
const PEAK_ORDER = [[0, 0], [0, 1], [1, 0], [0, 2], [1, 1], [2, 0], [1, 2], [2, 1], [2, 2]];
const PEAK_OFFS = new Set([0, 4, 8].map((o) => PEAKAREA1 + o));
for (let i = 0; i < 14; i++) PEAK_OFFS.add(R.PEAK1 + 4 * i);
export const signed = (x, bits) => x << 32 - bits >> 32 - bits;
// PEAK6-8 and PEAK10-14 (P(n) the word of PEAKn; kind 2's are the same words, vsccompose2.mjs) as taps, [column, row,
// weight] of the filter, and curve, 256 values
export function peakFilter(P) {
  const taps = [], curve = new Int32Array(256);
  PEAK_ORDER.forEach(([dy, dx], i) => {
    const k = signed(P(6 + (i >> 2)) >>> 8 * (i & 3) & 0xFF, 8);
    if (k) for (const r of dy ? [-dy, dy] : [0]) for (const c of dx ? [-dx, dx] : [0]) taps.push([c, r, k]);
  });
  const knees = [11, 12, 13, 14].map((n) => ({ y: P(n) >>> 24, x: P(n) >>> 16 & 0xFF, slope: P(n) >>> 1 & 0x3FF }));
  for (let v = 0; v < 256; v++) {
    let at = { x: 0, y: 0, slope: P(10) >>> 1 & 0x3FF };
    for (const n of knees) if (v >= n.x) at = n;
    curve[v] = at.y + ((v - at.x) * at.slope >> 7);
  }
  return { taps, curve };
}
// A-PEAK-1 and A-PEAK-2: IMG1, the plane pl, with the unit u on, from out (vw words a row) as drawn: luma its Y of
// before (and before the highlight unit), lines the picture's rows per line of the scan
export function peakPlane(u, pl, luma, out, vw, lines = 1) {
  const { w, h } = pl, lum = new Int32Array(w * h);
  const at = new Int32Array(u.taps.length), k = new Int32Array(u.taps.length), edge = PEAK_EDGE * lines;
  for (let i = 0; i < lum.length; i++) lum[i] = u.curve[luma[i]];
  u.taps.forEach(([c, r, weight], n) => { at[n] = r * lines * w + c; k[n] = weight; });
  for (let j = 0; j < h; j++) {
    const inside = j >= edge && j < h - edge, d0 = (pl.y0 + j) * vw + pl.x0;
    for (let i = 0; i < w; i++) {
      const p = j * w + i;
      if (inside && i >= PEAK_EDGE && i < w - PEAK_EDGE) {
        let sum = 0;
        for (let n = 0; n < at.length; n++) sum += k[n] * lum[p + at[n]];
        if (sum > u.above) { out[d0 + i] = u.upColour; continue; }
        if (sum < u.below) { out[d0 + i] = u.downColour; continue; }
      }
      const word = out[d0 + i], y = word & 0xFF;
      if (u.offset && y === luma[p]) out[d0 + i] = word - y + Math.max(0, Math.min(255, y + u.offset));
    }
  }
}
export const blinkOn = (frames, half) => Math.floor(frames / half) % 2 === 0;
// Whether channel c's latched bank blinks and, if so, whether its frame shows the colours (true, false), else null: a
// frame of the same planes differs from the last at each turn, which the player publishes (src/lab/player.mjs)
export function hilightBlink(v, c) {
  const ch = v.ch[c], mf = v.mFlags(c), modes = ch.m[HILIGHT1 / 4], half = ch.m[HI.HIBC / 4];
  if (!ch.latched || !(v.dbg[chanDbg(c, CH.ASSUME)] & A_HILIGHT_ON_BIT) || !v.dbg[mf + HILIGHT1 / 4] || !v.dbg[mf + HI.HIBC / 4]) return null;
  return half && ((modes >>> 8 & 3) === 2 || (modes >>> 4 & 3) === 2) ? blinkOn(ch.frames, half) : null;
}
// A-OSDBLINK-1 (opt-in, bit 4 of CH_ASSUME2, bit 12 of the header's ASSUMED; docs/hle-gaps/4.10.md 4.10.19): bit 7 of
// an OSD plane's pixel is a blink. The palettes hold 128 entries and nothing fills an index above (0x501dc54b, D), yet
// the GUI draws the empty battery's sign in 0x81..0x86, whose low seven bits are its orange and black in the palette
// on show (X), and each OSD plane has a blink's half period of its own, O1BC..O3BC [7:0] (0x501e195f, D). So such a
// pixel takes entry index & 127 for the half period and nothing for the next (I: the pixel's bit, and that the shown
// half comes first)
const A_OSDBLINK_BIT = 0x1000, OSD_BLINK_PIXEL = 128;
export function osdBlink(v, c) {
  const half = v.osdBlinkHalf?.[c] ?? 0;
  return half && v.ch[c].latched ? blinkOn(v.ch[c].frames, half) : null;
}
// A19's PLANC values: bit 12, the per-pixel alpha flag the format setter 0x501e1e95 sets for format 2, with the level
// field [8:1] at 0 (an EVF or TFT start: planc[2] never set) or at 128, A7's full level (after a cmd 28 or a re-open),
// or at 58 (0x1074): the application's face-layer request on the EVF, whose transmittance api_disp's 0x503e69b8 forces
// to 70 for output 32 (layer 0xFACE, 0x503e6a18..44; E146 0x503e2b4d, E147 0x503f0853), which DISPLAY cmd 6 maps to
// 128 - 70 (0x501db0f0..0x501db10a; docs/hle-gaps/4.3.md 4.3.41). What the level does to a bit-12 plane is ? (A19
// draws all three alike)
export const FACE_PLANCS = [0x1000, 0x1100, 0x1074];
const A15_BIT = 1, A_IMGARGB_BIT = 2, A19_BIT = 4, A20_BIT = 8, FACE_FMT = 2, FACE_COLOURS = 8;
const PLANE_NOT_DRAWN = 0x1000;
// A-IMGARGB-1 (opt-in, CH_ASSUME bit 1; docs/hle-gaps/4.2.md 4.2.14): IMG2 in format 3, which the format setter's names
// call R8G8B8a8 (0x501e1e95, dump 0x501cf852, D), with PLANC 0x1100, the setter's per-pixel alpha bit at the full level:
// the plane the GUI has C3D's GPU draw into (E146's and E147's Live GND, 800 x 600, stride 3200; E147's colour wheel,
// 900 x 600; X). I: a pixel's bytes are alpha, B, G, R, as kind 2's drawn buffer holds them (vsccompose2.mjs, X), its
// colour goes through the firmware's BT.601 and is blended by alpha / 255 over the planes below. Drawn at 1:1 alone:
// how the scaler mixes pixels that have an alpha is ?, so a scaled plane (Live GND's on the EVF, 800 x 600 onto
// 1024 x 768, X) is accepted while every pixel in it has alpha 0, which shows nothing under any mixing, and refused
// with the first other one, unless A-IMGARGB-2 is on
// A-IMGARGB-2 (opt-in, bit 2 of CH_ASSUME2, bit 10 of the header's ASSUMED; docs/hle-gaps/4.2.md 4.2.28): the scaled
// plane, on kind 2 too (vsccompose2.mjs). I: the scaler takes two taps, linear, across and down, on each of the four
// stored bytes alone, the alpha's as a colour's, by the steps the registers hold, as A6 has the YC planes; the result is
// blended as a pixel of A-IMGARGB-1. The setters of the steps (0x501e0ef5, 0x501e1013) take no format and write
// nothing that would choose another mix (D). A tap past the source's last column or row takes that one again (I): 800
// onto 1024 ends at column 799.2, and the plane's bursts hold 800 pixels
export const A_IMGSCALE_BIT = 0x400;
const IMG2_PLANC = R.IMG_PLANC + 4, ARGB_FMT = 3, ARGB_PLANC = 0x1100;
// A-VSCHIST-3 (opt-in, CH_ASSUME bit 4; docs/om1-vsc-spec.md section 13): the histogram unit's six registers, written
// in the forms of their only writers (the set-up 0x501e127f, 0x501e1488 and the start 0x501e14a4, D), leave the mixer
// output unchanged. The unit is a measurement the CPU reads back (bins at +0x4000, 0x501e150e) and the histogram the
// camera shows is drawn by CPU 2's OSD_DRAW_CPU2 into a GUI layer from those bins (D, X); that the unit adds nothing to
// the output is I (a photo of the panel settles it)
const A_VSCHIST3_BIT = 16;
// A-EVFLEVEL-1 (opt-in, CH_ASSUME bit 5; docs/om1-vsc-spec.md section 7, docs/hle-gaps/4.3.md 4.3.29): on the EVF's
// channel 1, an OSD plane whose PLANC is exactly 2 x a level of the EVF level table 0x602ae4b4 below 128 (EVF_LEVELS;
// the 15 entries {index, panel, level} read the same on E143, E146 and E147, X) shows its palette colours scaled
// toward black by level / 128 (evfLevelWord), each pixel still blended by its own tra. The level's writers on these
// planes are the EVF's brightness path alone: the table pairs a rising panel byte with a falling level, the menu's
// dim (DISPLAY cmd 30 mode 2) writes level 89 (the table's entry 9) and the burn-in routine 32 beside an SIO brightness
// send; the TFT's brightness writes no level (D). That the level is the OSD's own brightness, not its opacity, is I
// (DISPLAY cmd 5 / 6 name the IMG request's field a transmittance). Any other level, plane or channel stays
// PLANC_UNOBSERVED
const A_EVFLEVEL_BIT = 32, EVF_CHANNEL = 1;
export const EVF_LEVELS = [126, 124, 122, 119, 114, 110, 101, 97, 89, 80, 66, 53, 38];
const EVF_PLANCS = new Set(EVF_LEVELS.map((l) => l << 1));
// A-EVFLEVEL-1: a palette word's colour (Cr << 16 | Cb << 8 | Y, the tra byte kept) scaled toward black (Y 0, Cb Cr
// 128) by level / 128, rounded half up: Y' = (Y L + 64) >> 7, C' = 128 + (((C - 128) L + 64) >> 7) (an RGB colour
// scaled by L / 128 is this in full-range YCbCr, whose offsets are those of black)
export function evfLevelWord(word, level) {
  const y = ((word & 0xFF) * level + 64) >> 7;
  const cb = 128 + ((((word >>> 8) & 0xFF) - 128) * level + 64 >> 7), cr = 128 + ((((word >>> 16) & 0xFF) - 128) * level + 64 >> 7);
  return ((word & 0xFF000000) | cr << 16 | cb << 8 | y) >>> 0;
}
// A-IMGLEVEL-1 (opt-in, bit 1 of CH_ASSUME2, bit 9 of the header's ASSUMED; docs/hle-gaps/4.3.md 4.3.80): IMG2
// with a PLANC of 2 x a level 1..127 is blended over the planes below it, (a L + b (128 - L) + 64) >> 7 per component.
// The level is 128 - the image request's img_trans, a transmittance by its name (DISPLAY cmds 5 and 6, D; their
// addresses are in 4.3.80, as the port would vote with them). Multiple Exposure's overlay of the last frame on the live
// view writes 39 (PLANC 0x4e, X). The curve is I. IMG1, IMG3, an odd PLANC and one above 0x100 stay PLANC_UNOBSERVED
const A_IMGLEVEL_BIT = 512;
export function levelBlend(a, b, level) {
  const k = 128 - level, f = (n) => ((a >>> n & 0xFF) * level + (b >>> n & 0xFF) * k + 64 >> 7) << n;
  return (f(0) | f(8) | f(16)) >>> 0;
}
const HIST = { HIST1: 0x04C, HISTAREA1: 0x474, HISTAREA2: 0x478, HISTAREA3: 0x47C, HIST2: 0x748, HIST3: 0x74C };
const HIST_OFFS = new Set(Object.values(HIST));
// HIST2's fields the set-up writes in progressive scan: the bin count's code [1:0], the clip and scale enables (bits 4,
// 8), the source plane [17:16] and bit 20, which it always sets (0x501e12cb); the component [25:24], which 0x501e1488
// stores (its mask ~0x03000000; 0 from the live start 0x501d6e01, the playback kind - 1 = 0..3 from 0x501d6fd8, D).
// Bit 12 (two-field scan) is in the form in that scan alone (hist2Always)
export const HIST2_FIELDS = 0x3030113, HIST2_ALWAYS = 0x100000, HIST2_TWO = 0x1000;
// histMeasure (below): the bin counts HIST2[1:0] codes (0x501e12b1..cb: 3 for 256, 2 for 128, 1 for 64, else 0; the
// request's count is clamped to 32..128, 0x501d6aa6..cb, so 3 is never written and 0 is 32 in every request read, D
// for the codes, X for INFO's 32, I for the unit's count at code 0), and why a run's bins are not known (the
// HIST_UNMODELLED record's first argument at a read of them)
export const HIST_BIN_COUNTS = [32, 64, 128];
export const HIST_WHY = { FORM: 1, UNWRITTEN: 2, FIELD_MODE: 3, WINDOW: 4, PLANE: 5, PLANE_KIND: 6, AREA: 7, OVERFLOW: 8 };
// A-VSCHIST-6: the component HIST2[25:24] of a YC word (Cr << 16 | Cb << 8 | Y): 0 its Y; 1, 2, 3 the R, G, B of
// A9's inverse full-range BT.601 (the JFIF integers the lab's PNG uses, src/lab/display.mjs ycc_to_rgb), clamped to
// 0..255. The firmware names the four Y, R, G, B (CapPlh::execute's four starts, 0x50be06ff..0x50be0955, D); the
// unit's own conversion is ? (no constant for it in the VSC's code)
export function histComponent(word, comp) {
  const y = word & 0xFF, cb = ((word >>> 8) & 0xFF) - 128, cr = ((word >>> 16) & 0xFF) - 128;
  const x = comp === 0 ? y : comp === 1 ? y + ((91881 * cr + 32768) >> 16)
    : comp === 2 ? y + ((-22554 * cb - 46802 * cr + 32768) >> 16) : y + ((116130 * cb + 32768) >> 16);
  return x < 0 ? 0 : x > 255 ? 255 : x;
}

// blend(): per component ((a * tra + b * (31 - tra) + 15) / 31), unsigned. A table of every (tra, a, b), built once.
let LUT = null;
export function blendLut() {
  if (LUT === null) {
    LUT = new Uint8Array(32 << 16);
    for (let t = 0; t < 32; t++) for (let a = 0; a < 256; a++) for (let b = 0; b < 256; b++) {
      LUT[(t << 16) | (a << 8) | b] = Math.floor((a * t + b * (31 - t) + 15) / 31);
    }
  }
  return LUT;
}
export function blend(src, dst, tra) {
  const L = blendLut(), t = tra << 16;
  return (L[t | (src & 0xFF) << 8 | (dst & 0xFF)] | L[t | (src >>> 8 & 0xFF) << 8 | (dst >>> 8 & 0xFF)] << 8
    | L[t | (src >>> 16 & 0xFF) << 8 | (dst >>> 16 & 0xFF)] << 16) >>> 0;
}
// argbRow: w pixels of 4 bytes [alpha, B, G, R] over the YC words of out from at on, through the firmware's BT.601; a pixel
// of alpha 0 leaves the word below, perPixel false takes every pixel as opaque (kind 2's planes without the alpha bit)
export function argbRow(row, w, perPixel, out, at) {
  for (let i = 0; i < w; i++) {
    const a = perPixel ? row[4 * i] : 255;
    if (!a) continue;
    const b = row[4 * i + 1], g = row[4 * i + 2], r = row[4 * i + 3];
    const y = ((19595 * r + 38470 * g + 7471 * b) >> 16) & 0xFF;
    const cb = (((-11056 * r - 21712 * g + (b << 15)) >> 16) + 128) & 0xFF;
    const cr = ((((r << 15) - 27440 * g - 5328 * b) >> 16) + 128) & 0xFF;
    if (a === 255) { out[at + i] = cr << 16 | cb << 8 | y; continue; }
    const dst = out[at + i], k = 255 - a;
    out[at + i] = (((cr * a + ((dst >>> 16) & 0xFF) * k + 127) / 255) | 0) << 16 |
      (((cb * a + ((dst >>> 8) & 0xFF) * k + 127) / 255) | 0) << 8 |
      (((y * a + (dst & 0xFF) * k + 127) / 255) | 0);
  }
}
// A-IMGARGB-2: the last source column or row that the taps of n output pixels take at step / unit, and no further than
// the source, whose size is n steps rounded up
export const lastTap = (n, step, unit) => Math.min(Math.ceil((n - 1) * step / unit), Math.ceil(n * step / unit) - 1);
// argbRows: the plane pl (base, stride, output size w x h, steps sh / 4096 across and sv / uv down) of 4-byte pixels
// scaled so, put(j, row) for each output row that has a pixel of alpha above 0 (row is reused). Returns the count of
// those rows
export function argbRows(bus, pl, put) {
  const { w, h, sh, sv, uv } = pl, cols = lastTap(w, sh, 4096), rows = lastTap(h, sv, uv), src = new Uint8Array(4 * (cols + 1)), mix = new Uint8Array(4 * w);
  const seen = (row) => { for (let i = 0; i < row.length; i += 4) if (row[i]) return true; return false; };
  const held = () => ({ r: -1, on: false, row: new Uint8Array(4 * w) });
  let top = held(), bot = held(), shown = 0;
  const take = (r, to) => {
    bus.read((pl.base + r * pl.stride) >>> 0, src, 0, src.length);
    to.r = r; to.on = seen(src);
    if (!to.on && src.every((x) => x === 0)) { to.row.fill(0); return; }    // (the most of a plane)
    for (let i = 0; i < w; i++) {
      const pos = i * sh, s = Math.floor(pos / 4096), f = pos % 4096, a = 4 * s, b = 4 * Math.min(s + 1, cols);
      for (let k = 0; k < 4; k++) to.row[4 * i + k] = src[a + k] * (4096 - f) + src[b + k] * f + 2048 >> 12;
    }
  };
  for (let j = 0; j < h; j++) {
    const pos = j * sv, r = Math.floor(pos / uv), g = pos % uv, next = g ? Math.min(r + 1, rows) : r;
    if (r === bot.r) [top, bot] = [bot, top];
    if (r !== top.r) take(r, top);
    if (next !== r && next !== bot.r) take(next, bot);
    const low = next === r ? top : bot;
    if (!top.on && !low.on) continue;
    for (let i = 0; i < mix.length; i++) mix[i] = Math.floor((top.row[i] * (uv - g) + low.row[i] * g + uv / 2) / uv);
    if (seen(mix)) { put(j, mix); shown++; }
  }
  return shown;
}
export const osdCol = (i, sh) => Math.floor((i * sh + 2048) / 4096);
// What a source byte of an OSD plane does to the pixel under it, by its palette word: tra 0 leaves it (blend: (31 b +
// 15) / 31 is b), tra 31 replaces it, else blend; the last three are not drawn and are counted: a word never written, a
// word with bits 31..29 set, a byte past the palette (kind 3). HIDDEN: a blinking pixel in its other half (A-OSDBLINK-1)
export const OSD = { CLEAR: 0, SOLID: 1, BLEND: 2, UNWRITTEN: 3, FIELD: 4, OUTSIDE: 5, HIDDEN: 6 };
export function osdClass(word, written) {
  if (!written) return OSD.UNWRITTEN;
  if (word >>> 29) return OSD.FIELD;
  const tra = word >>> 24;
  return tra === 0 ? OSD.CLEAR : tra === 31 ? OSD.SOLID : OSD.BLEND;
}
// drawOsdPlane: the plane pl (its area w x h at (x0, y0), source base and stride, steps sh, sv / uv) of 8-bit pixels
// mixed into out, vw words a row: output pixel (i, j) takes the byte at column osdCol(i, sh) of row j * sv / uv, whose
// palette word is words[byte] and whose class (osdClass) is cls[byte]. Returns the output pixels of each class not drawn
// (count), the byte of the first one (first) and the pixels with bit 7 set that have a colour (blinks: A-OSDBLINK-1).
// Most of a plane is one transparent byte: where a row begins with one, only the pixels from the first other byte to the
// last are looked at.
export function drawOsdPlane(bus, out, vw, pl, words, cls) {
  const { w, h, x0, y0, base, stride, sh, sv, uv } = pl, L = blendLut(), count = new Uint32Array(7), first = new Uint8Array(7);
  const cols = new Int32Array(w);
  for (let i = 0; i < w; i++) cols[i] = osdCol(i, sh);
  const n = cols[w - 1] + 1, quads = new Uint32Array(n + 3 >>> 2), row = new Uint8Array(quads.buffer);
  const from = new Int32Array(n + 1);                 // the first output pixel at source column s or after it
  for (let i = 0, s = 0; i < w; i++) while (s <= cols[i]) from[s++] = i;
  from[n] = w;
  let blinks = 0, held = -1, i0 = 0, i1 = w;          // the source row in row, its output pixels to look at
  for (let j = 0; j < h; j++) {
    const r = udiv(j * sv, uv) % 4294967296;
    if (r !== held) {
      bus.read((base + r * stride) >>> 0, row, 0, n);
      held = r; i0 = 0; i1 = w;
      const fill = row[0];
      if (cls[fill] === OSD.CLEAR) {
        const quad = Math.imul(fill, 0x01010101) >>> 0;
        let a = 0, b = quads.length;
        row.fill(fill, n);
        while (a < b && quads[a] === quad) a++;
        while (b > a && quads[b - 1] === quad) b--;
        i0 = a === b ? w : from[4 * a]; i1 = a === b ? w : from[Math.min(n, 4 * b)];
      }
    }
    for (let i = i0, d = (y0 + j) * vw + x0 + i0; i < i1; i++, d++) {
      const x = row[cols[i]], c = cls[x];
      if (c === OSD.CLEAR) continue;
      if (x >= OSD_BLINK_PIXEL && (c === OSD.SOLID || c === OSD.BLEND || c === OSD.HIDDEN)) blinks++;
      const word = words[x];
      if (c === OSD.SOLID) { out[d] = word & 0xFFFFFF; continue; }
      if (c !== OSD.BLEND) { if (!count[c]++) first[c] = x; continue; }
      const t = word >>> 24 << 16, dst = out[d];
      out[d] = L[t | (word & 0xFF) << 8 | (dst & 0xFF)] | L[t | (word >>> 8 & 0xFF) << 8 | (dst >>> 8 & 0xFF)] << 8
        | L[t | (word >>> 16 & 0xFF) << 8 | (dst >>> 16 & 0xFF)] << 16;
    }
  }
  return { count, first, blinks };
}
// imgRow: a row b of YC 4:2:2 bytes (Y of pixel x at byte 2x, Cb and Cr of its pair at 4 (x >> 1) + 1 and + 3) as w
// words Cr << 16 | Cb << 8 | Y: output pixel i from source column s = i * sh >> 12 and the fraction f = i * sh & 4095
// (S and F precomputed per plane), two taps when f != 0: (a * (4096 - f) + b * f + 2048) >> 12 per component
const IMG_HALF = 2048;
export function imgRow(b, w, S, F, out) {
  for (let i = 0; i < w; i++) {
    const s = S[i], f = F[i], p = 4 * (s >>> 1);
    if (f === 0) { out[i] = b[2 * s] | b[p + 1] << 8 | b[p + 3] << 16; continue; }
    const q = 4 * (s + 1 >>> 1), k = 4096 - f;
    out[i] = (b[2 * s] * k + b[2 * s + 2] * f + IMG_HALF >> 12) | (b[p + 1] * k + b[q + 1] * f + IMG_HALF >> 12) << 8
      | (b[p + 3] * k + b[q + 3] * f + IMG_HALF >> 12) << 16;
  }
}
// imgRows: the plane's output rows j0 .. j1 - 1 as YC words (Cr << 16 | Cb << 8 | Y), put(j, row) for each (row is
// reused): per output row j, source row r = j * sv / uv with remainder g; row r through imgRow, and for g != 0 row
// r + 1 too, mixed per component (a * (uv - g) + c * g + uv / 2) / uv. uv is 4096 or 8192 (planeGeometry), so every
// sum stays below 2^22. A row r + 1 that is the next output row's r is not taken again, and of two source rows with the
// same bytes (S-SCENE's come in pairs) one is scaled, and their mix is the row itself.
export function imgRows(bus, pl, j0, j1, put) {
  const { w, sh, sv, uv } = pl, hpos = (w - 1) * sh;
  const last = Math.floor(hpos / 4096) + ((hpos % 4096) ? 1 : 0);
  const quads = Math.floor(last / 2) + 1, mix = new Uint32Array(w);
  const S = new Int32Array(w), F = new Int32Array(w);
  for (let i = 0; i < w; i++) { const pos = i * sh; S[i] = Math.floor(pos / 4096); F[i] = pos % 4096; }
  const half = uv / 2, shift = uv === 8192 ? 13 : 12;
  // the two source rows held, by number, scaled (words) and as read (bytes, quads); same: their bytes are equal
  const held = () => { const q = new Uint32Array(quads); return { r: -1, words: new Uint32Array(w), quads: q, bytes: new Uint8Array(q.buffer) }; };
  let top = held(), bot = held(), same = false;
  const take = (r, to, other) => {
    bus.read((pl.base + r * pl.stride) >>> 0, to.bytes, 0, to.bytes.length);
    to.r = r;
    same = other.r >= 0 && sameWords(to.quads, other.quads, quads);
    if (same) to.words.set(other.words); else imgRow(to.bytes, w, S, F, to.words);
  };
  for (let j = j0; j < j1; j++) {
    const vpos = j * sv, r = Math.floor(vpos / uv), g = vpos % uv;
    if (r === bot.r) [top, bot] = [bot, top];
    if (r !== top.r) take(r, top, bot);
    if (g === 0) { put(j, top.words); continue; }
    if (r + 1 !== bot.r) take(r + 1, bot, top);
    if (same) { put(j, top.words); continue; }        // (a uv + uv / 2) / uv is a
    const k = uv - g, A = top.words, C = bot.words;
    for (let i = 0; i < w; i++) {
      const a = A[i], c = C[i];
      mix[i] = ((a & 0xFF) * k + (c & 0xFF) * g + half >> shift) | ((a >>> 8 & 0xFF) * k + (c >>> 8 & 0xFF) * g + half >> shift) << 8
        | ((a >>> 16 & 0xFF) * k + (c >>> 16 & 0xFF) * g + half >> shift) << 16;
    }
    put(j, mix);
  }
}

class Compose {
  constructor(v, c) {
    this.v = v; this.c = c; this.m = v.ch[c].m; this.mf = v.mFlags(c); this.out = v.out;
    this.ox = 0; this.oy = 0; this.vw = 0; this.vh = 0; this.errors = 0; this.palUnwritten = 0; this.blinkHalf = 0; this.face = false; this.argb = false; this.argbScale = !!(optIns(v, c) & A_IMGSCALE_BIT);
    this.fieldsOn = !!(optIns(v, c) & A_FIELDS_BIT); this.lines = 1;     // A-EVFFIELDS-1; 2 in two fields (scanForm)
    this.evfLevel = false; this.levelPlanes = 0;    // A-EVFLEVEL-1: the opt-in on this channel, the planes it drew
    // quiet (histMeasure): the geometry's errors and notes are counted and returned, not recorded: the unit's
    // measurement is no composite, and its refusal is recorded once, at the read of its bins
    this.quiet = false;
    this.imgLevel = false; this.imgLevelDrawn = false;   // A-IMGLEVEL-1
    this.hilight = null;                            // A-HILIGHT-2: the unit's state for this frame (hilightForm)
    this.peak = optIns(v, c) & A_PEAK_BIT ? this.peakForm() : null;   // A-PEAK-1: the unit's state, null for off
  }
  mw(i) { return this.v.dbg[this.mf + i]; }
  cerror(code, off, value, a0, a1, a2) { this.errors++; if (!this.quiet) this.v.recordError(code, this.c, off, value, a0, a1, a2); }
  cnote(kind, off, value) { if (!this.quiet) this.v.noteRecord(kind, this.c, off, value); }
  need(off) {                  // a consumed register: never written -> error (null), the caller skips
    if (!this.mw(off / 4)) { this.cerror(E.UNWRITTEN, off, 0, 0, 0, 0); return null; }
    return this.m[off / 4];
  }
  zeroReg(off) {               // must hold 0 in the modelled domain: never written counts as 0 and is noted
    if (!this.mw(off / 4)) { if (!this.quiet) this.v.note(NOTE.COMPOSE_RESET, this.c, off, 0); return 0; }
    return this.m[off / 4];
  }
  // The latched scan: true with lines 1 (progressive, SYNC4 0 or, as a panel's period setter 0x501def57 leaves it, SYNC2's
  // total) or, under A-EVFFIELDS-1, 2 (two fields: rows of the picture per line of an area register); false for any other
  // form
  scanForm(sync1, sync4) {
    const progressive = !!(sync1 & PROGRESSIVE), second = (sync4 & 0x7FFF) !== 0;
    this.lines = 1;
    if (progressive && (!second || (!!this.mw(R.SYNC2 / 4) && ((sync4 ^ this.m[R.SYNC2 / 4]) & 0x7FFF) === 0))) return true;
    if (progressive || !second || !this.fieldsOn || !this.mw(R.VIDEOAREA2 / 4) || !this.mw(VIDEOAREA3 / 4)) return false;
    this.lines = 2;
    return this.m[VIDEOAREA3 / 4] === this.m[R.VIDEOAREA2 / 4] >>> 16;
  }
  // A-VSCHIST-3: the latched histogram register off in its writers' form (D, docs/om1-vsc-spec.md section 13): HIST1 0
  // (the set-up's & ~0xf, 0x501e142b / 0x501e145e) or 1 (the start, 0x501e14c8); HIST2 HIST2_ALWAYS with the fields
  // HIST2_FIELDS, the source plane 0..2 (0x501e130c..53 searches three); HIST3 any (the clip [31:16], 0x501e141b, and
  // twice the scale [15:0], 0x501e144e); HISTAREA1 / HISTAREA2 a non-empty area inside the window (x << 16 | width,
  // y << 16 | height from the window's start, 0x501e1396 / 0x501e13f6); HISTAREA3 HISTAREA2's y (0x501e13c6).
  // With A-EVFFIELDS-1 a set-up made in the other scan is in its own: HIST2 bit 12 tells which it was, and its area,
  // in that scan's lines, is taken as it is (X: playback's histogram, then EVF Frame Rate back to Normal)
  histForm(off) {
    const x = this.m[off / 4], h2 = this.m[HIST.HIST2 / 4], other = this.fieldsOn && !!this.mw(HIST.HIST2 / 4) &&
      !!(h2 & HIST2_TWO) !== (this.lines === 2);
    switch (off) {
      case HIST.HIST1: return x === 0 || x === 1;
      case HIST.HIST2: return ((x & ~HIST2_FIELDS) >>> 0) === (other ? this.hist2Always() ^ HIST2_TWO : this.hist2Always()) && ((x >>> 16) & 3) !== 3;
      case HIST.HIST3: return true;
      case HIST.HISTAREA1: return (x & 0xFFFF) > 0 && x >>> 16 >= this.ox && (x >>> 16) + (x & 0xFFFF) <= this.ox + this.vw;
      case HIST.HISTAREA2:
        return (x & 0xFFFF) > 0 && (other || (x >>> 16 >= this.oy && ((x >>> 16) - this.oy + (x & 0xFFFF)) * this.lines <= this.vh));
      case HIST.HISTAREA3: return !!this.mw(HIST.HISTAREA2 / 4) && x === this.m[HIST.HISTAREA2 / 4] >>> 16;
      default: return false;
    }
  }
  // HIST2's bits the set-up always writes: with bit 12 in a two-field scan (0x501e12e3)
  hist2Always() { return this.lines === 2 ? HIST2_ALWAYS | HIST2_TWO : HIST2_ALWAYS; }
  // A-HILIGHT-2: the latched highlight unit on and in its writers' forms, as { high, low, highColour, lowColour, x0, y0,
  // x1, y1, plane } (a level is null where its mode is off or its blink hides it in this frame; the window in output pixels),
  // else null: HILIGHT1 modes 0..2, not both 0, on the layer 0 (playback's start writes 0, 0x50ac4b4a; the live
  // view's its caller's, 0, X) or 1 (the rec view's start, 0x50bcfe1e, X); HILIGHT2 without the low-pass filter [23:16] (both starts' is 0, 0x50ac4b6d,
  // 0x50bd1e3e) and each level a multiple of 4; the colours 24 bits; the window not empty and inside the panel's
  // (x << 16 | width, x with its lead; y << 16 | height), HIAREA3 its y; HIBC the half period alone, not 0 where a mode
  // blinks
  hilightForm(frames) {
    for (const off of [...HI_OFFS, HI_DELAY]) if (!this.mw(off / 4)) return null;
    const m = (off) => this.m[off / 4], modes = m(HI.HILIGHT1), high = modes >>> 8 & 3, low = modes >>> 4 & 3, levels = m(HI.HILIGHT2);
    const a1 = m(HI.HIAREA1), a2 = m(HI.HIAREA2), half = m(HI.HIBC), delay = m(HI_DELAY);
    if (a1 >>> 16 > HI_X_MASK || (delay !== 0 && delay !== HI_LEAD)) return null;
    const x0 = ((a1 >>> 16) + HI_LEAD - delay & HI_X_MASK) - this.ox, y0 = ((a2 >>> 16) - this.oy) * this.lines;
    const x1 = x0 + (a1 & 0xFFFF), y1 = y0 + (a2 & 0xFFFF) * this.lines;
    if ((modes & ~(HI_MODES | HI_LAYER)) || !(modes & HI_MODES) || high === 3 || low === 3 || (levels & ~0xFCFC) || m(HI.HILIGHT3) >>> 24 || m(HI.HILIGHT4) >>> 24) return null;
    if (x0 < 0 || y0 < 0 || x1 <= x0 || y1 <= y0 || x1 > this.vw || y1 > this.vh || m(HI.HIAREA3) !== a2 >>> 16) return null;
    if (half & ~0xFF || (!half && (high === 2 || low === 2))) return null;
    const shown = (mode) => mode === 1 || (mode === 2 && blinkOn(frames, half));
    return { high: shown(high) ? 192 + (levels >>> 10) : null, low: shown(low) ? (levels & 0xFF) >>> 2 : null,
      highColour: m(HI.HILIGHT3), lowColour: m(HI.HILIGHT4), x0, y0, x1, y1, plane: modes & HI_LAYER ? P_IMG2 : P_IMG1 };
  }
  // A-HILIGHT-2: output row j of the layer's plane, its marked pixels replaced
  hilightRow(u, pl, j, row) {
    const y = pl.y0 + j, high = u.high ?? 256, low = u.low ?? -1;
    if (y < u.y0 || y >= u.y1) return;
    for (let i = Math.max(0, u.x0 - pl.x0), end = Math.min(pl.w, u.x1 - pl.x0); i < end; i++) {
      const level = row[i] & 0xFF;
      if (level >= high) row[i] = u.highColour; else if (level <= low) row[i] = u.lowColour;
    }
  }
  // A-PEAK-1: the latched peaking unit on for IMG1 and in its writers' forms, as { above, below, upColour, downColour
  // (Cr << 16 | Cb << 8 | Y), taps ([column, row, weight]), curve (256 values), offset }, else null: PEAKAREA is IMG1's
  // area as shown less 2 pixels on each side
  peakForm() {
    for (const off of [...PEAK_OFFS, HI_DELAY]) if (!this.mw(off / 4)) return null;
    const m = (off) => this.m[off / 4], P = (n) => m(R.PEAK1 + 4 * (n - 1));
    const a1 = m(R.IMG_AREA1), a2 = m(R.IMG_AREA1 + 4);
    if (P(1) !== 1) return null;
    const delay = m(HI_DELAY);
    if (delay !== 0 && delay !== HI_LEAD) return null;
    const x = (a1 >>> 16) + 2 - HI_LEAD + delay & HI_X_MASK, y = (a2 >>> 16) + PEAK_LINES, w = a1 & 0xFFFF, h = (a2 & 0xFFFF) - PEAK_LINES;
    if (w <= 4 || h <= 4 || m(PEAKAREA1) !== (x << 16 | w - 4) || m(PEAKAREA1 + 4) !== (y + 2 << 16 | h - 4)) return null;
    if (m(PEAKAREA1 + 8) !== y + 2) return null;
    if (P(3) !== ((P(2) ^ 0x1FFFFF) >>> 0) || P(2) >>> 20 || P(4) >>> 30 || P(5) >>> 30) return null;
    if (P(7) >>> 24 || P(8) >>> 16 || P(9) >>> 11) return null;
    const word = (c) => (c >>> 22 & 0xFF) << 16 | (c >>> 12 & 0xFF) << 8 | c >>> 2 & 0xFF;
    return { above: P(2), below: signed(P(3), 21), upColour: word(P(4)), downColour: word(P(5)), ...peakFilter(P), offset: signed(P(9), 11) >> 2 };
  }
  // Returns 0, PLANE_NOT_DRAWN or an error code; fills pl.
  planeGeometry(pl) {
    const p = pl.p, q = p >= P_OSD1 ? p - P_OSD1 : p, osd = p >= P_OSD1;
    const rsz = osd ? R.OSD_RSZ1 + 0x18 * q : (p === P_IMG1 ? R.IMG1RSZ1 : p === P_IMG2 ? R.IMG2RSZ1 : R.IMG3RSZ1);
    const a1off = (osd ? R.OSD_AREA1 : R.IMG_AREA1) + 12 * q;
    const sadrOff = (osd ? R.OSD_DMASADR : R.IMG_DMASADR) + 4 * q, ldOff = (osd ? R.OSD_DMALD : R.IMG_DMALD) + 4 * q;
    const bnOff = (osd ? R.OSD_DMABN : R.IMG_DMABN) + 4 * q, plancOff = (osd ? R.OSD_PLANC : R.IMG_PLANC) + 4 * q;
    let area1, area2, sadr, ld, bn, planc, rsz1;
    if ((area1 = this.need(a1off)) === null || (area2 = this.need(a1off + 4)) === null || (sadr = this.need(sadrOff)) === null ||
        (ld = this.need(ldOff)) === null || (bn = this.need(bnOff)) === null || (planc = this.need(plancOff)) === null ||
        (rsz1 = this.need(rsz)) === null) return E.UNWRITTEN;
    const held = p === P_IMG1 && this.peak ? PEAK_LINES : 0;         // A-PEAK-1: the lines the filter holds back
    const xs = area1 >>> 16, ys = (area2 >>> 16) + held;
    pl.w = area1 & 0xFFFF; pl.h = ((area2 & 0xFFFF) - held) * this.lines; pl.y0 = (ys - this.oy) * this.lines;
    if (this.lines === 2 && this.need(a1off + 8) !== area2 >>> 16) {    // the second field's first line: the setters write one y
      this.cerror(E.FIELD_MODE, a1off + 8, this.m[a1off / 4 + 2], area2 >>> 16, p, 0);
      return E.FIELD_MODE;
    }
    if (xs < this.ox || ys < this.oy || !pl.w || !pl.h || xs - this.ox + pl.w > this.vw || pl.y0 + pl.h > this.vh) {
      this.cerror(E.WINDOW, a1off, area1, area2, ((this.ox << 16) | this.vw) >>> 0, ((this.oy << 16) | this.vh) >>> 0);
      return E.WINDOW;
    }
    pl.x0 = xs - this.ox;
    if (planc === 0) { this.cnote(NOTE.PLANC_ZERO, plancOff, p); return PLANE_NOT_DRAWN; }
    pl.fmt = 0;
    if (p === P_IMG3 && this.face && FACE_PLANCS.includes(planc)) {   // A19 (opt-in): the face/AF frame plane
      const fmt = this.need(R.IMG_FMT + 4 * q);
      if (fmt === null) return E.UNWRITTEN;
      if (fmt !== FACE_FMT) { this.cerror(E.FMT_UNMODELLED, R.IMG_FMT + 4 * q, fmt, p, 0, 0); return E.FMT_UNMODELLED; }
      pl.fmt = FACE_FMT;
    } else if (p === P_IMG2 && this.argb && this.hilight?.plane !== p && planc === ARGB_PLANC) {   // A-IMGARGB-1 (opt-in): the plane C3D draws into
      const fmt = this.need(R.IMG_FMT + 4 * q);
      if (fmt === null) return E.UNWRITTEN;
      if (fmt !== ARGB_FMT) { this.cerror(E.FMT_UNMODELLED, R.IMG_FMT + 4 * q, fmt, p, 0, 0); return E.FMT_UNMODELLED; }
      pl.fmt = ARGB_FMT;
    } else if (osd && this.evfLevel && EVF_PLANCS.has(planc)) {      // A-EVFLEVEL-1 (opt-in): the EVF's OSD level
      pl.level = planc >>> 1;
    } else {
      if (p === P_IMG2 && this.imgLevel && this.hilight?.plane !== p && planc < 0x100 && !(planc & 1)) pl.level = planc >>> 1;   // A-IMGLEVEL-1 (opt-in; no marks under a level)
      else if (planc !== 0x100) { this.cerror(E.PLANC_UNOBSERVED, plancOff, planc, p, 0, 0); return E.PLANC_UNOBSERVED; }
      if (!osd) {
        const fmt = this.need(R.IMG_FMT + 4 * q);
        if (fmt === null) return E.UNWRITTEN;
        if (fmt !== 0) { this.cerror(E.FMT_UNMODELLED, R.IMG_FMT + 4 * q, fmt, p, 0, 0); return E.FMT_UNMODELLED; }
      }
    }
    if (sadr >>> 28) { this.cerror(E.DMA_FIELD, sadrOff, sadr, p, 0, 0); return E.DMA_FIELD; }
    const sposOff = osd ? R.OSDDMASPOS : R.IMGDMASPOS;
    const spos = (this.zeroReg(sposOff) >>> (8 * q)) & 0xFF;
    const addr = (sadr << 4) >>> 0, sbytes = spos * (osd ? 1 : 2);
    if (pl.fmt !== 0 && (spos || (addr & 0x7F))) { this.cerror(E.SPOS_UNMODELLED, sposOff, spos, addr, p, 0); return E.SPOS_UNMODELLED; }
    if (spos || (addr & 0x7F)) {
      if ((addr & 0x70) !== (sbytes & 0x70) || sbytes >= 128 || (!osd && (spos & 1))) {
        this.cerror(E.SPOS_UNMODELLED, sposOff, spos, addr, p, 0);
        return E.SPOS_UNMODELLED;
      }
      this.cnote(NOTE.SPOS_A18, sposOff, (p << 8) | spos);
    }
    pl.base = ((addr & ~127) + sbytes) >>> 0;
    pl.sposBytes = sbytes;
    if ((ld & 7) || (ld >>> 15) || (bn & 7)) { this.cerror(E.DMA_FIELD, ldOff, ld, bn, p, 0); return E.DMA_FIELD; }
    pl.stride = (ld >>> 3) * 128;
    pl.burst = ((bn >>> 3) * 128) >>> 0;
    const nrsz = p === P_IMG1 ? 5 : 6;
    if (rsz1 & ~0x11) { this.cerror(E.RSZ_UNMODELLED, rsz, rsz1, p, 0, 0); return E.RSZ_UNMODELLED; }
    for (const i of [3, 5, 6]) {
      const value = i <= nrsz ? this.zeroReg(rsz + 4 * (i - 1)) : 0;
      if (value) { this.cerror(E.RSZ_UNMODELLED, rsz + 4 * (i - 1), value, p, i, 0); return E.RSZ_UNMODELLED; }
    }
    pl.uv = (this.c === 2 && p === P_IMG1) ? 8192 : 4096;
    pl.sh = 4096; pl.sv = pl.uv;
    if (rsz1 & 1) { const x = this.need(rsz + 4); if (x === null) return E.UNWRITTEN; pl.sh = x; }
    if (rsz1 & 0x10) { const x = this.need(rsz + 12); if (x === null) return E.UNWRITTEN; pl.sv = x; }
    if (!pl.sh || !pl.sv || ((pl.sh | pl.sv) >>> 16)) { this.cerror(E.RSZ_UNMODELLED, rsz, pl.sh, pl.sv, p, 0); return E.RSZ_UNMODELLED; }
    const peak = this.zeroReg(R.PEAK1);
    if ((p === P_IMG1 || p === P_IMG2) && (peak & 0x11) && !this.peak) { this.cerror(E.PEAK_BC, R.PEAK1, peak, p, 0, 0); return E.PEAK_BC; }
    if (p !== P_IMG1) {
      const bcoff = osd ? R.O1BC + 4 * q : R.IMG2BC + 4 * (p - P_IMG2), bc = this.need(bcoff);
      if (bc === null) return E.UNWRITTEN;
      // ([7:0] a blink's half period in vertical periods, 0x501e195f: 15 of 16683 us, 31 of 8341 us)
      if (bc !== BC_V19 && !(this.fieldsOn && bc === BC_FIELDS) && !(this.c === 0 && HDMI_A13 && bc === BC_50HZ)) { this.cerror(E.PEAK_BC, bcoff, bc, p, 0, 0); return E.PEAK_BC; }
    }
    const hpos = (pl.w - 1) * pl.sh, vpos = (pl.h - 1) * pl.sv;
    let lastCol = Math.floor(hpos / 4096), lastRow = udiv(vpos, pl.uv), bytes;
    if (osd) { lastCol = Math.floor((hpos + 2048) / 4096); bytes = lastCol + 1; }
    else if (pl.fmt === FACE_FMT) {                                // A19: the indices nearest-neighbour scaled
      if (pl.sh > 4096 || pl.sv > pl.uv) { this.cerror(E.RSZ_UNMODELLED, rsz, pl.sh, pl.sv, p, 0); return E.RSZ_UNMODELLED; }
      bytes = lastCol + 1;
    } else if (pl.fmt === ARGB_FMT) {
      if (this.argbScale) { lastCol = lastTap(pl.w, pl.sh, 4096); lastRow = lastTap(pl.h, pl.sv, pl.uv); }   // A-IMGARGB-2
      bytes = 4 * (lastCol + 1);
    }
    else {
      lastCol += (hpos % 4096) ? 1 : 0;
      lastRow += (vpos % pl.uv) ? 1 : 0;
      bytes = 4 * (Math.floor(lastCol / 2) + 1);
    }
    if (bytes + pl.sposBytes > pl.burst) {
      this.cerror(E.DMABN_SHORT, bnOff, bn, (bytes + pl.sposBytes) % 4294967296, pl.burst, p);
      return E.DMABN_SHORT;
    }
    const span = lastRow * pl.stride + bytes;
    if (!this.v.bus.span(pl.base, span)) { this.cerror(E.DMA_RANGE, sadrOff, pl.base, span % 4294967296, p, 0); return E.DMA_RANGE; }
    return 0;
  }
  imgRows(pl, j0, j1, put) { imgRows(this.v.bus, pl, j0, j1, put); }
  drawImg(pl) {
    const out = this.out, vw = this.vw;
    const u = pl.p === this.hilight?.plane ? this.hilight : null, peak = pl.p === P_IMG1 ? this.peak : null;
    const luma = peak ? new Uint8Array(pl.w * pl.h) : null;
    this.imgRows(pl, 0, pl.h, (j, row) => {
      const at = (pl.y0 + j) * vw + pl.x0;
      if (pl.level) { for (let i = 0; i < pl.w; i++) out[at + i] = levelBlend(row[i], out[at + i], pl.level); return; }   // A-IMGLEVEL-1
      out.set(row, at);
      if (luma) luma.set(row, j * pl.w);                             // (each word's low byte, Y)
      if (u) this.hilightRow(u, pl, j, out.subarray(at, at + pl.w));   // (in the output: imgRows takes its row again)
    });
    if (peak) peakPlane(peak, pl, luma, out, vw, this.lines);
  }
  // A-IMGARGB-1: the plane at 1:1 through argbRow (true); a scaled one is not drawn while it is transparent throughout
  // (false), else scaled (A-IMGARGB-2, true) or refused (null)
  drawArgb(pl) {
    const scaled = pl.sh !== 4096 || pl.sv !== pl.uv, cols = Math.floor((pl.w - 1) * pl.sh / 4096) + 1;
    const rows = Math.floor((pl.h - 1) * pl.sv / pl.uv) + 1, row = new Uint8Array(4 * cols);
    if (scaled && this.argbScale) return argbRows(this.v.bus, pl, (j, mix) => argbRow(mix, pl.w, true, this.out, (pl.y0 + j) * this.vw + pl.x0)) > 0;
    for (let j = 0; j < rows; j++) {
      this.v.bus.read((pl.base + j * pl.stride) >>> 0, row, 0, row.length);
      if (!scaled) { argbRow(row, pl.w, true, this.out, (pl.y0 + j) * this.vw + pl.x0); continue; }
      for (let i = 0; i < row.length; i += 4) {
        if (row[i]) { this.cerror(E.RSZ_UNMODELLED, R.IMG2RSZ1, pl.sh, pl.sv, pl.p, row[i]); return null; }
      }
    }
    return !scaled;
  }
  // A19: rows of 8-bit indices; output pixel (i, j) takes source column floor(i * sh / 4096) of source row
  // floor(j * sv / uv) (nearest neighbour: an index is not interpolated; unscaled on the TFT, twice the size on the
  // EVF, sh = sv = 2048); index 0 leaves the pixel, 1..7 replace it with the YCbCr word at +0xD00 + 4 * index of the
  // latched bank; an index of 8 or more, or an unwritten word, is an error.
  drawFace(pl) {
    const cols = Math.floor((pl.w - 1) * pl.sh / 4096) + 1, out = this.out, base = FACE_FIRST / 4;
    const quads = new Uint32Array(cols + 3 >>> 2), row = new Uint8Array(quads.buffer), none = new Uint32Array(quads.length);
    const S = new Int32Array(pl.w);
    for (let i = 0; i < pl.w; i++) S[i] = Math.floor(i * pl.sh / 4096);
    let bad = 0, firstBad = 0;
    for (let j = 0; j < pl.h; j++) {
      this.v.bus.read((pl.base + Math.floor(j * pl.sv / pl.uv) * pl.stride) >>> 0, row, 0, cols);
      if (sameWords(quads, none, quads.length)) continue;           // (most rows are empty)
      const d0 = (pl.y0 + j) * this.vw + pl.x0;
      for (let i = 0; i < pl.w; i++) {
        const idx = row[S[i]];
        if (!idx) continue;
        if (idx >= FACE_COLOURS || !this.mw(base + idx)) { if (!bad++) firstBad = idx; continue; }
        out[d0 + i] = this.m[base + idx] & 0xFFFFFF;
      }
    }
    if (bad) this.cerror(E.PAL_UNWRITTEN, FACE_FIRST, bad, pl.p, firstBad, 0);
  }
  drawOsd(pl, osdcp2) {
    const v = this.v, ch = v.ch[this.c], q = pl.p - P_OSD1;
    const bank = (0x800 * q + (((osdcp2 >>> (4 * q)) & 1) ? 0x400 : 0)) / 4, pal = ch.pal, pf = v.palFlags(this.c) + bank;
    v.dset(D.PLANE + 32 * pl.p + 28, PAL_BASE + 4 * bank);
    const words = new Uint32Array(256), cls = new Uint8Array(256);
    // A-OSDBLINK-1: the blinking pixels' entries, and whether this frame shows them (planeGeometry has read OnBC)
    const half = optIns(v, this.c) & A_OSDBLINK_BIT ? this.m[(R.O1BC + 4 * q) / 4] & 0xFF : 0, on = half && blinkOn(ch.frames, half);
    for (let i = 0; i < 256; i++) {
      const blinks = half && i >= OSD_BLINK_PIXEL, e = blinks ? i - OSD_BLINK_PIXEL : i, word = pal[bank + e];
      cls[i] = osdClass(word, v.dbg[pf + e]);
      if (blinks && !on && (cls[i] === OSD.SOLID || cls[i] === OSD.BLEND)) cls[i] = OSD.HIDDEN;
      words[i] = pl.level ? evfLevelWord(word, pl.level) : word;    // A-EVFLEVEL-1 (the tra byte stays)
    }
    const { count, first, blinks } = drawOsdPlane(v.bus, this.out, this.vw, pl, words, cls);
    const unwritten = count[OSD.UNWRITTEN], field = count[OSD.FIELD];
    if (half && blinks) this.blinkHalf = half;
    if (unwritten) {
      this.cerror(E.PAL_UNWRITTEN, PAL_BASE + 4 * bank, unwritten, pl.p, first[OSD.UNWRITTEN], 0);
      this.palUnwritten = (this.palUnwritten + unwritten) >>> 0;
    }
    if (field) this.cerror(E.PAL_FIELD, PAL_BASE + 4 * bank, field, pl.p, pal[bank + first[OSD.FIELD]], 0);
  }
}

export function compose(v, c) {
  const ch = v.ch[c], k = new Compose(v, c), t = v.clock.t;
  const hdr = new Uint32Array(16);
  hdr[HDR.CHANNEL] = c; hdr[HDR.FRAME] = ch.frames; hdr[HDR.T_LO] = t % 4294967296; hdr[HDR.T_HI] = Math.floor(t / 4294967296);
  let status = 0, osdCode = 0, osdcp2 = 0;
  for (let i = 0; i < 16; i++) v.dset(D.HDR + 4 * i, 0);
  for (let i = 0; i < 6 * 8; i++) v.dset(D.PLANE + 4 * i, 0);
  run: {
    if (!ch.latched) { k.cerror(E.NOT_LATCHED, 0, 0, 0, 0, 0); status = E.NOT_LATCHED; break run; }
    const sync1 = k.need(R.SYNC1);
    if (sync1 === null) { status = E.UNWRITTEN; break run; }
    const sync4 = k.zeroReg(R.SYNC4);
    if (!k.scanForm(sync1, sync4)) { k.cerror(E.FIELD_MODE, R.SYNC1, sync1, sync4, 0, 0); status = E.FIELD_MODE; break run; }
    let va1, va2, bg, dmaen;
    if ((va1 = k.need(R.VIDEOAREA1)) === null || (va2 = k.need(R.VIDEOAREA2)) === null || (bg = k.need(R.BG)) === null ||
        (dmaen = k.need(R.DMAEN)) === null) { status = E.UNWRITTEN; break run; }
    k.ox = va1 >>> 16; k.vw = va1 & 0xFFFF; k.oy = va2 >>> 16; k.vh = (va2 & 0xFFFF) * k.lines;
    if (k.lines === 2) hdr[HDR.ASSUMED] |= A_FIELDS_BIT;
    if (!k.vw || !k.vh || k.vw * k.vh * 4 > OUTPUT_SIZE) { k.cerror(E.WINDOW, R.VIDEOAREA1, va1, va2, 0, 0); status = E.WINDOW; break run; }
    if (bg >>> 24) { k.cerror(E.BG_FIELD, R.BG, bg, 0, 0, 0); status = E.BG_FIELD; break run; }
    if (dmaen & ~0x3F) { k.cerror(E.DMA_FIELD, R.DMAEN, dmaen, 0, 0, 0); status = E.DMA_FIELD; break run; }
    const order = [];
    let seen = 0;
    for (let i = 0; i < PLANES; i++) {
      order.push(v.dbg[chanDbg(c, CH.ORDER) + i]);
      seen |= order[i] < PLANES ? 1 << order[i] : 0x80;
    }
    if (seen !== 0x3F) {
      k.cerror(E.ORDER, 0, (order[0] | order[1] << 8 | order[2] << 16 | order[3] << 24) >>> 0, order[4] | order[5] << 8, 0, 0);
      status = E.ORDER; break run;
    }
    const mix = [[R.MIXODR2, 8], [R.OSDMIX, 0x111111], [R.OSDRESO, 0]];
    for (let i = 0; i < mix.length; i++) {
      const [off, value] = mix[i];
      if (!k.mw(off / 4) || k.m[off / 4] !== value) {
        hdr[HDR.MIX_FLAGS] |= 1 << i;
        k.cerror(E.MIX_UNOBSERVED, off, k.m[off / 4], k.mw(off / 4), 0, 0);
      }
    }
    if (k.mw(R.MIXODR1 / 4)) { hdr[HDR.MIX_FLAGS] |= 1 << 3; k.cerror(E.MIX_UNOBSERVED, R.MIXODR1, k.m[R.MIXODR1 / 4], 1, 0, 0); }
    // A13 on channel 0 (the HDMI of E143, and since 2026-11-23 of E146 and E147): the state the HDMI open leaves the
    // A13 registers in, the TFT's but for SRAM3 (FEATURES_HDMI; X, E143's opens of formats 0, 4, 13 and 14, the other
    // two's of 13) and VIDEOAREA3, the window's first line; channel 0 of a body outside the E143 family is not
    // composed and stays FEATURE_UNOBSERVED
    const hdmi = c === 0 && HDMI_A13;
    if (c !== 1 && c !== 2 && !hdmi) { k.cerror(E.FEATURE_UNOBSERVED, 0, c, 0, 0, 0); status = E.FEATURE_UNOBSERVED; break run; }
    const hiOff = !!(v.dbg[chanDbg(c, CH.ASSUME)] & A_HILIGHT_OFF_BIT) && !!k.mw(HILIGHT1 / 4) && !(k.m[HILIGHT1 / 4] & ~HI_LAYER);
    k.hilight = v.dbg[chanDbg(c, CH.ASSUME)] & A_HILIGHT_ON_BIT ? k.hilightForm(ch.frames) : null;
    const peakOff = !!(optIns(v, c) & A_PEAK_BIT) && !!k.mw(R.PEAK1 / 4) && k.m[R.PEAK1 / 4] === 0;
    let f = 0;
    for (const off of v.chanRegs) {                  // ascending offsets
      let want = UNW;
      const w = off / 4;
      while (f < FEATURES.length && FEATURES[f][0] < off) f++;
      if (f < FEATURES.length && FEATURES[f][0] === off) want = c === 1 ? FEATURES[f][1] : hdmi && off === VIDEOAREA3 ? k.oy : hdmi && FEATURES_HDMI.has(off) ? FEATURES_HDMI.get(off) : FEATURES[f][2];
      // a ported model's observed feature values for its own panels (MODEL_INFO.vsc_features: {off: [EVF, TFT]})
      const mf = MODEL_INFO.vsc_features?.[off];
      if (mf && mf[c === 1 ? 0 : 1] !== undefined) want = mf[c === 1 ? 0 : 1];
      else if (regClassOf(off) !== RC_NONE) continue;
      // A20 (opt-in): HILIGHT1 written 0. Its setters only change bit 0 (the layer, 0x501e1b2c; 0 from the zebra's
      // set-up 0x501e1e08) and bits 0x330 (the highlight's and the shadow's mode, 0x501e1bb1; cleared by 0x501e1e64),
      // each a read-modify-write, so 0 is both off over the 0 an unwritten register reads (playback's entry writes it)
      if (off === HILIGHT1 && (v.dbg[chanDbg(c, CH.ASSUME)] & A20_BIT) && k.mw(w) && k.m[w] === 0) {
        hdr[HDR.ASSUMED] |= A20_BIT;
        v.noteRecord(NOTE.ASSUMED, c, off, 0);
        continue;
      }
      // A-VSCHIST-3 (opt-in): a histogram register written in its writers' form (histForm); any other value stays
      // FEATURE_UNOBSERVED
      if (HIST_OFFS.has(off) && (v.dbg[chanDbg(c, CH.ASSUME)] & A_VSCHIST3_BIT) && k.mw(w) && k.histForm(off)) {
        hdr[HDR.ASSUMED] |= A_VSCHIST3_BIT;
        v.noteRecord(NOTE.ASSUMED, c, off, k.m[w]);
        continue;
      }
      // A-HILIGHT-1 and A-HILIGHT-2 (opt-in): the unit's registers while it is off, and on in its writers' forms
      if ((hiOff || k.hilight) && HI_OFFS.has(off)) {
        if (k.mw(w)) { hdr[HDR.ASSUMED] |= hiOff ? A_HILIGHT_OFF_BIT : A_HILIGHT_ON_BIT; v.noteRecord(NOTE.ASSUMED, c, off, k.m[w]); }
        continue;
      }
      // A-PEAK-1 (opt-in): the peaking unit's registers, on for IMG1 in their writers' forms, or left by it and off
      if ((k.peak || peakOff) && PEAK_OFFS.has(off)) {
        if (k.mw(w)) { hdr[HDR.ASSUMED] |= A_PEAK_BIT; v.noteRecord(NOTE.ASSUMED, c, off, k.m[w]); }
        continue;
      }
      // A21: a register block the board's compositor does not apply (BOARD.vsc.unapplied; E146's and E147's NV
      // block, src/fw/models.mjs VSC_UNAPPLIED): the composite shows the planes without it
      if (UNAPPLIED.some(([lo, hi]) => off >= lo && off <= hi)) {
        if (k.mw(w)) v.noteRecord(NOTE.ASSUMED, c, off, k.m[w]);
        continue;
      }
      if (off === 0x008 && (v.dbg[chanDbg(c, CH.ASSUME)] & A15_BIT) && k.mw(w) && k.m[w] === 0x41) {   // A15 (opt-in)
        hdr[HDR.ASSUMED] |= 1;
        v.noteRecord(NOTE.ASSUMED, c, off, k.m[w]);
        continue;
      }
      if (off === IMG2AREA3 && k.mw(w) && k.m[w] === 0 && (k.m[R.SYNC1 / 4] & PROGRESSIVE)) continue;
      if (want === UNW ? k.mw(w) : (!k.mw(w) || k.m[w] !== want)) {
        if (k.fieldsOn && k.mw(w) && (off === VIDEOAREA3 ? k.lines === 2 : AREA3_REGS.has(off) || fieldsFeature(off, k.m[w], k.mw(HILIGHT1 / 4)))) {
          hdr[HDR.ASSUMED] |= A_FIELDS_BIT;                          // A-EVFFIELDS-1 (scanForm holds VIDEOAREA3)
          v.noteRecord(NOTE.ASSUMED, c, off, k.m[w]);
          continue;
        }
        k.cerror(E.FEATURE_UNOBSERVED, off, k.m[w], k.mw(w), want, 0);
        status = E.FEATURE_UNOBSERVED;
      }
    }
    if (hdr[HDR.ASSUMED] & A_FIELDS_BIT) v.dset(D.FIELDS_ASSUMED, v.dget(D.FIELDS_ASSUMED) + 1);
    if (hdr[HDR.ASSUMED] & A_VSCHIST3_BIT) v.dset(D.HIST_ASSUMED, v.dget(D.HIST_ASSUMED) + 1);
    if (hdr[HDR.ASSUMED] & A_HILIGHT_OFF_BIT) v.dset(D.HILIGHT_OFF, v.dget(D.HILIGHT_OFF) + 1);
    if (hdr[HDR.ASSUMED] & A_HILIGHT_ON_BIT) v.dset(D.HILIGHT_ON, v.dget(D.HILIGHT_ON) + 1);
    if (hdr[HDR.ASSUMED] & A_PEAK_BIT) v.dset(D.PEAKING, v.dget(D.PEAKING) + 1);
    k.face = !!(v.dbg[chanDbg(c, CH.ASSUME)] & A19_BIT);
    k.evfLevel = c === EVF_CHANNEL && !!(v.dbg[chanDbg(c, CH.ASSUME)] & A_EVFLEVEL_BIT);
    k.imgLevel = !!(optIns(v, c) & A_IMGLEVEL_BIT);
    if (k.face) { hdr[HDR.ASSUMED] |= A19_BIT; v.noteRecord(NOTE.ASSUMED, c, FACE_FIRST, FACE_FMT); }
    else for (let off = FACE_FIRST; off <= FACE_LAST; off += 4) {
      if (k.mw(off / 4)) { k.cerror(E.FEATURE_UNOBSERVED, off, k.m[off / 4], 1, UNW, 0); status = E.FEATURE_UNOBSERVED; }
    }
    k.argb = !!(v.dbg[chanDbg(c, CH.ASSUME)] & A_IMGARGB_BIT);
    if (status) break run;
    {
      let fmt1, fmt2;
      if ((fmt1 = k.need(R.OSDFMT1)) === null || (fmt2 = k.need(R.OSDFMT2)) === null) osdCode = E.UNWRITTEN;
      else {
        if (fmt1 !== 0x111) { k.cerror(E.FMT_UNMODELLED, R.OSDFMT1, fmt1, 0, 0, 0); osdCode = E.FMT_UNMODELLED; }
        if (fmt2 !== 0x11) { k.cerror(E.FMT_UNMODELLED, R.OSDFMT2, fmt2, 0, 0, 0); osdCode = E.FMT_UNMODELLED; }
      }
    }
    const cp2 = k.need(R.OSDCP2);
    if (cp2 === null) osdCode = osdCode || E.UNWRITTEN;
    else {
      osdcp2 = cp2;
      if (osdcp2 & ~0x111) { k.cerror(E.OSDCP2_FIELD, R.OSDCP2, osdcp2, 0, 0, 0); osdCode = osdCode || E.OSDCP2_FIELD; }
    }
    const view = v.dbg[chanDbg(c, CH.VIEW)] & 0x3F;
    hdr[HDR.VIEW] = view;
    if (view !== 0x3F) v.noteRecord(NOTE.VIEW, c, 0, view);
    hdr[HDR.WIDTH] = k.vw; hdr[HDR.HEIGHT] = k.vh; hdr[HDR.OX] = k.ox; hdr[HDR.OY] = k.oy;
    k.out.fill(bg, 0, k.vw * k.vh);
    for (let n = 0; n < PLANES; n++) {
      const pl = { p: order[n], x0: 0, y0: 0, w: 0, h: 0, base: 0, stride: 0, burst: 0, sh: 0, sv: 0, uv: 0, sposBytes: 0, level: 0 };
      const info = D.PLANE + 32 * pl.p;
      if (!(dmaen & (0x20 >>> pl.p)) || !(view & (1 << pl.p))) continue;
      const code = (pl.p >= P_OSD1 && osdCode) ? osdCode : k.planeGeometry(pl);
      v.dset(info, code === PLANE_NOT_DRAWN ? 0x101 : code ? code : 0x100);
      if (code === PLANE_NOT_DRAWN) continue;
      if (code) { hdr[HDR.SKIPPED] |= 1 << pl.p; continue; }
      const rec = [pl.x0, pl.y0, pl.w, pl.h, pl.base, pl.stride];
      for (let i = 0; i < 6; i++) v.dset(info + 4 + 4 * i, rec[i]);
      if (pl.p >= P_OSD1) {
        k.drawOsd(pl, osdcp2);
        if (pl.level) { k.levelPlanes++; k.cnote(NOTE.ASSUMED, R.OSD_PLANC + 4 * (pl.p - P_OSD1), pl.level << 1); }
      }
      else if (pl.fmt === FACE_FMT) k.drawFace(pl);
      else if (pl.fmt === ARGB_FMT) {                                // A-IMGARGB-1: counted for the player's list
        const drawn = k.drawArgb(pl);
        if (drawn === null) { v.dset(info, E.RSZ_UNMODELLED); hdr[HDR.SKIPPED] |= 1 << pl.p; continue; }
        hdr[HDR.ASSUMED] |= A_IMGARGB_BIT;
        v.noteRecord(NOTE.ASSUMED, c, IMG2_PLANC, ARGB_PLANC);
        v.dset(D.ARGB_ASSUMED, v.dget(D.ARGB_ASSUMED) + 1);
        if (!drawn) { v.dset(info, 0x101); continue; }
        if (pl.sh !== 4096 || pl.sv !== pl.uv) {                     // A-IMGARGB-2
          hdr[HDR.ASSUMED] |= A_IMGSCALE_BIT;
          v.dset(D.ARGB_SCALED, v.dget(D.ARGB_SCALED) + 1);
        }
      }
      else {
        k.drawImg(pl);
        if (pl.level) { k.imgLevelDrawn = true; k.cnote(NOTE.ASSUMED, R.IMG_PLANC + 4 * pl.p, pl.level << 1); }
      }
      hdr[HDR.DRAWN] |= 1 << pl.p;
    }
    // A-EVFLEVEL-1: the composites that drew a plane at an EVF table level (the player's list)
    if (k.levelPlanes) { hdr[HDR.ASSUMED] |= A_EVFLEVEL_BIT; v.dset(D.LEVEL_ASSUMED, v.dget(D.LEVEL_ASSUMED) + 1); }
    v.osdBlinkHalf[c] = k.blinkHalf;                                 // A-OSDBLINK-1: its turns are new frames (osdBlink)
    if (k.blinkHalf) { hdr[HDR.ASSUMED] |= A_OSDBLINK_BIT; v.dset(D.OSD_BLINK, v.dget(D.OSD_BLINK) + 1); }
    if (k.imgLevelDrawn) { hdr[HDR.ASSUMED] |= A_IMGLEVEL_BIT; v.dset(D.IMG_LEVEL, v.dget(D.IMG_LEVEL) + 1); }   // A-IMGLEVEL-1
  }
  hdr[HDR.ERRORS] = k.errors;
  hdr[HDR.PAL_UNWRITTEN] = k.palUnwritten;
  hdr[HDR.STATUS] = status;
  for (let i = 0; i < 16; i++) v.dset(D.HDR + 4 * i, hdr[i]);
  v.dset(chanDbg(c, CH.COMPOSE), status ? status : (k.errors ? 0x200 | k.errors : 0x100));
  return status;
}

// A histogram's counts and bins (A-VSCHIST-4), for the unit's model below and for the stand-ins that answer where no
// unit runs (src/lab/livehist.mjs, playhist.mjs). histTally: the pixels x0 .. x1 - 1 of a row of YC words, their
// component comp (histComponent) of value v counted in bin v * n >> 8 of the n counts. histCounts: those of the plane
// pl (imgRows' {w, sh, sv, uv, base, stride}) in the area [x, y, w, h] of its output. histBins: each count * factor >>
// 17 (null: not scaled) and at most clip (null: not clipped). histFactor: the factor the drivers set for a sum of
// total over an area, twice s = total << 16 / (w * h), s at most 8190
export function histTally(counts, row, x0, x1, comp) {
  const shift = 8 - Math.log2(counts.length);
  if (comp === 0) for (let i = x0; i < x1; i++) counts[(row[i] & 0xFF) >>> shift]++;
  else for (let i = x0; i < x1; i++) counts[histComponent(row[i], comp) >>> shift]++;
}
export function histCounts(bus, pl, [x, y, w, h], comp, n) {
  const counts = new Uint32Array(n);
  imgRows(bus, pl, y, y + h, (j, row) => histTally(counts, row, x, x + w, comp));
  return counts;
}
export const histBins = (counts, factor, clip) =>
  Array.from(counts, (n) => Math.min(factor === null ? n : Math.floor(n * factor / 131072), clip ?? Infinity));
const HIST_SCALE_MAX = 8190;
export const histFactor = (total, w, h) => 2 * Math.min(HIST_SCALE_MAX, Math.floor(total * 65536 / (w * h)));
// IMG1 as channel c shows it from its latched bank (kind 1): {vw, vh, x0, y0, w, h, base, stride, sh, sv, uv}, the
// view's size and the plane's place in it; null with IMG1 off or not a YC 4:2:2 plane the compositor draws. Records
// no error and no note. In a two-field scan (A-EVFFIELDS-1) the places and heights are the picture's, as compose has them
export function imgPlane(v, c) {
  const k = new Compose(v, c), m = k.m;
  k.quiet = true;
  if (!v.ch[c].latched || !(m[R.DMAEN / 4] & 0x20) || ![R.SYNC1, R.VIDEOAREA1, R.VIDEOAREA2].every((off) => k.mw(off / 4))) return null;
  if (!k.scanForm(m[R.SYNC1 / 4], k.zeroReg(R.SYNC4))) return null;
  const va1 = m[R.VIDEOAREA1 / 4], va2 = m[R.VIDEOAREA2 / 4];
  k.ox = va1 >>> 16; k.vw = va1 & 0xFFFF; k.oy = va2 >>> 16; k.vh = (va2 & 0xFFFF) * k.lines;
  const pl = { p: P_IMG1, x0: 0, y0: 0, w: 0, h: 0, base: 0, stride: 0, burst: 0, sh: 0, sv: 0, uv: 0, sposBytes: 0 };
  return k.planeGeometry(pl) || pl.fmt !== 0 ? null : { ...pl, vw: k.vw, vh: k.vh };
}

// The histogram unit's bins of the frame channel c shows from its latched bank (kind 1; docs/om1-vsc-spec.md section
// 13). The caller (vsc.mjs boundary) asks at the measured frame's end, before the next bank is latched: the registers
// are those the frame was scanned with, the source rows what memory holds then. D: the driver programs a bin count
// code, an area in output coordinates (HISTAREA1 x << 16 | width, HISTAREA2 y << 16 | height, HISTAREA3 y), a source
// IMG plane by its DMA address (HIST2[17:16]), a component (HIST2[25:24]), a clip (HIST2 bit 4, HIST3[31:16]) and a
// scale (HIST2 bit 8, HIST3[15:0] = 2 s, s = N << 16 / (width * height) with N the sum it wants of the bins, at most
// 8190), and reads count / 2 words of two 16-bit bins, the low half first. A-VSCHIST-4 (I) is what the unit counts,
// which no code says: the selected plane's pixels as its resizer puts them on the output inside the area (the area is
// in output pixels and the scale divides by its size in them), their component (histComponent, A-VSCHIST-6), value v
// in bin v * count >> 8, each bin count * HIST3[15:0] >> 17 where the scale is on (so the bins of a full area sum to
// about N) and then clipped. In a two-field scan (A-EVFFIELDS-1) the set-up halves the area's y and height
// (0x501e1398, 0x501e13c8) but the scale is still N over the whole height (X, E147: 85 for 1024 x 768), so the unit is
// taken to count the rows of both fields (I)
// Returns { kind: 'none' } where the source plane's DMAEN bit is clear (the unit has no source: A-VSCHIST-2 and
// A-VSCHIST-5, vsc.mjs), { kind: 'bins', n, bins, comp } or { kind: 'unknown', why, a0, a1 } (HIST_WHY: a register
// outside its writers' form or never written, two-field scan without A-EVFFIELDS-1, a plane the compositor does not
// draw as YC 4:2:2, an area not inside the plane, a count that does not fit a bin). Records no error and no note.
export function histMeasure(v, c) {
  const k = new Compose(v, c), m = k.m;
  k.quiet = true;
  const unknown = (why, a0 = 0, a1 = 0) => ({ kind: 'unknown', why, a0: a0 >>> 0, a1: a1 >>> 0 });
  const h2 = m[HIST.HIST2 / 4], src = (h2 >>> 16) & 3;
  if (src === 3) return unknown(HIST_WHY.FORM, HIST.HIST2, h2);
  if (!(m[R.DMAEN / 4] & (0x20 >>> src))) return { kind: 'none' };
  for (const off of [HIST.HIST2, HIST.HISTAREA1, HIST.HISTAREA2, HIST.HISTAREA3, R.SYNC1, R.VIDEOAREA1, R.VIDEOAREA2]) {
    if (!k.mw(off / 4)) return unknown(HIST_WHY.UNWRITTEN, off);
  }
  const scan = k.scanForm(m[R.SYNC1 / 4], k.zeroReg(R.SYNC4));
  if (((h2 & ~HIST2_FIELDS) >>> 0) !== k.hist2Always() || (h2 & 3) === 3) return unknown(HIST_WHY.FORM, HIST.HIST2, h2);
  const h3 = m[HIST.HIST3 / 4], scaled = !!(h2 & 0x100), clipped = !!(h2 & 0x10);
  if ((scaled || clipped) && !k.mw(HIST.HIST3 / 4)) return unknown(HIST_WHY.UNWRITTEN, HIST.HIST3);
  if (!scan) return unknown(HIST_WHY.FIELD_MODE, R.SYNC1, m[R.SYNC1 / 4]);
  const va1 = m[R.VIDEOAREA1 / 4], va2 = m[R.VIDEOAREA2 / 4];
  k.ox = va1 >>> 16; k.vw = va1 & 0xFFFF; k.oy = va2 >>> 16; k.vh = (va2 & 0xFFFF) * k.lines;
  if (!k.vw || !k.vh) return unknown(HIST_WHY.WINDOW, va1, va2);
  k.face = !!(v.dbg[chanDbg(c, CH.ASSUME)] & A19_BIT);
  k.argb = !!(v.dbg[chanDbg(c, CH.ASSUME)] & A_IMGARGB_BIT);
  const pl = { p: src, x0: 0, y0: 0, w: 0, h: 0, base: 0, stride: 0, burst: 0, sh: 0, sv: 0, uv: 0, sposBytes: 0 };
  const code = k.planeGeometry(pl);
  if (code === PLANE_NOT_DRAWN || (!code && pl.fmt !== 0)) return unknown(HIST_WHY.PLANE_KIND, src, code);
  if (code) return unknown(HIST_WHY.PLANE, src, code);
  const a1 = m[HIST.HISTAREA1 / 4], a2 = m[HIST.HISTAREA2 / 4];
  const ax = (a1 >>> 16) - k.ox - pl.x0, aw = a1 & 0xFFFF, ay = ((a2 >>> 16) - k.oy) * k.lines - pl.y0, ah = (a2 & 0xFFFF) * k.lines;
  if (m[HIST.HISTAREA3 / 4] !== a2 >>> 16) return unknown(HIST_WHY.FORM, HIST.HISTAREA3, m[HIST.HISTAREA3 / 4]);
  if (!aw || !ah || ax < 0 || ay < 0 || ax + aw > pl.w || ay + ah > pl.h) return unknown(HIST_WHY.AREA, a1, a2);
  const n = HIST_BIN_COUNTS[h2 & 3], comp = (h2 >>> 24) & 3;
  const bins = histBins(histCounts(v.bus, pl, [ax, ay, aw, ah], comp, n), scaled ? h3 & 0xFFFF : null, clipped ? h3 >>> 16 : null);
  const over = bins.findIndex((x) => x > 0xFFFF);
  if (over >= 0) return unknown(HIST_WHY.OVERFLOW, over, bins[over]);
  return { kind: 'bins', n, bins, comp };
}
