// COMPOSE(c) of the kind-2 VSC (E144, src/fw/board.mjs) and of the kind-3 one (the E118 family): the latched registers
// of channel c mixed into the output RAM as vsccompose.mjs does for E143 (u32 Cr << 16 | Cb << 8 | Y per pixel of the
// video area, the same debug-window header and plane records). The register meanings below were read from E144's code
// and from the values its display stack writes (D: code, X: a lab run's register dump):
//   video area     AREA22 {hstart << 16 | width}, AREA23 {vstart << 16 | vstart}, AREA24 height (0x5002293c, D)
//   background     BG1, Cr << 16 | Cb << 8 | Y (X: 0x80800b)
//   DMA enable     DMA7, bit 5 - p for plane p (IMG1..IMG3, OSD1..OSD3; the commit 0x50187cad, D)
//   OSD plane q    address DMA12 + q (a byte address, 0x501879e9 stores it unshifted, D), stride DMA18 + q in 64-byte
//                  units (X: 18 for the 1152-byte records), area AREA10 + 3q in the video area's three-word form,
//                  enable word OSD7 + q (0 = not drawn, I by analogy with E143's PLANC), scaler RSZ18/24/30 (0 = 1:1, X)
//   OSD scaler     six words from RSZ18 + 0x18 q in E143's OSDnRSZ1..6 layout (I, by the values): the control's bits 0
//                  and 4 scale horizontally and vertically, +4 and +12 the source steps per output pixel in 1/4096,
//                  +8, +16 and +20 zero; sampled as E143's OSD planes (A6: columns rounded half up, rows floor). The
//                  EVF's (X: E144, E139, E137, E125) are 0x11, 0x9fc, 0, 0x9fc, 0, 0 for a 640 x 480 canvas on a
//                  1024 x 768 area: 0x9fc is E143's OSD step form 4 ceil((src - 1) 1024 / dst) for 640 -> 1024 and
//                  for 480 -> 768 (docs/om1-vsc-spec.md section 3)
//   IMG plane p    (kind 2; p 0 IMG1 .. 2 IMG3; X: the writes of E137's Color Creator screen, whose colour wheel its
//                  vector GPU draws into IMG2) address DMA9 + p, stride DMA15 + p in 64-byte units (0x10: 1024-byte
//                  rows), area AREA1 + 3p in the video area's three-word form (0x1ce0100, 0x780078, 0x100: 256 x 256 at
//                  (432, 112) of the TFT's 720 x 480), control IMGCTL + p (+0x194): format (x >> 20) & 0xf, bit 12
//                  per-pixel alpha, the low 9 bits the level (0x301100; IMG1's 0x100 is format 0, YC). Format 3 is a
//                  32-bit word a pixel: byte 0 alpha (0 transparent .. 255 opaque, not premultiplied: colour stays
//                  above alpha where alpha is low, X in the camera's buffer), bytes 1..3 B, G, R; drawn through the
//                  firmware's integer BT.601 and blended over what is below. On the EVF the plane is scaled, by the
//                  writers format 0's scaler words have, which take no format (E140 0x500242fd: bit 0 and RSZ2,
//                  0x50024444: bit 4 and RSZ4, D; X: RSZ1 0x11, RSZ2 0x9fe, RSZ4 0x9fc for 640 x 480 onto 1024 x 768 at
//                  the ART and SCN selections of E140, E130 and E125). How the scaler mixes pixels with an alpha is ?,
//                  so a scaled plane is taken while every pixel the steps reach has alpha 0, which shows nothing under
//                  any mixing (PLANE_CLEAR), and refused at the first other one (RSZ_UNMODELLED), as kind 1's
//                  A-IMGARGB-1; with the opt-in A-IMGARGB-2 it is scaled and drawn as kind 1's. Another format than 0
//                  and 3 is refused (FMT_UNMODELLED; I for the split of the control word), and so is a level other than
//                  0 (not drawn, PLANC_ZERO) and 0x100 (PLANC_UNOBSERVED, as kind 1's PLANC: Color Creator writes 0x100,
//                  X; what the chip does with another level is ?)
//   IMG plane p in format 0 (the live view; X: the words E144's own TH API, its place of E143's 0x501c3f4d, writes for
//                  1620 x 1080 of a 1920 x 1080 element onto 720 x 480: DMA9 the start, DMA21 0x33, RSZ1 0x11, RSZ2
//                  0x2407, RSZ4 0x23f8, over the open's DMA15 0x3c, DMA27 0 and IMGPLANE1 0x100). Two bytes a pixel
//                  (the setter 0x500237b0 takes stride, x and burst as 2 x the width / 64, D) as Y0 Cb Y1 Cr (A8, I).
//                  The scaler's words are laid out as the OSD planes' and hold E143's IMG forms: RSZ2 = ((sw << 12) -
//                  4097) / (dw - 1) (0x50187fa3), RSZ4 = 4 ceil((sh - 1) 1024 / dh) (0x5018804e), D; sampled as E143's
//                  IMG planes, two-tap linear both ways (A6, I: RSZ2's form ends just short of the last source column,
//                  so its second tap is that column). DMA21 + p counts the row's 64-byte bursts and DMA27's byte p
//                  the start's pixels past a 64-byte boundary ((address & 63) / 2, five bits, 0x50023a5c..0x50023ae3,
//                  D): a row the bursts do not cover is refused (DMABN_SHORT), and so is a start off the boundary
//                  (SPOS_UNMODELLED: whether the chip adds the two is ?) and a control word with bits beside format and
//                  level (FMT_UNMODELLED). Kind 3 takes the same path without the burst words, which its attach
//                  (S-K3IMG) does not write
//   IMG3 in format 2 (kind 2; A-AFPLANE-2, opt-in, CH_ASSUME bit 2; docs/hle-gaps/4.2.md 4.2.26; D unless tagged, E144's
//                  addresses) the AF frame's plane, which DISP_FRAME draws over the live view: rows of 8-bit indices into
//                  the eight words at +0x2e00, Cr << 16 | Cb << 8 | Y, which the channel's set-up converts from
//                  DISP_FRAME's colour table (0x50183940..0x501839c9, the writer 0x5002372d) after it has set the plane
//                  up. X, on the bodies that start DISP_FRAME:
//                  control 0x201100, 448-byte rows, 360 x 240 of them on the TFT and 320 x 240 on the EVF, scaled by
//                  the words format 0's scaler has (RSZ2 0x7fd and RSZ4 0x7f8; 0x4fd and 0x4fc). Read as kind 1's A19
//                  reads its plane: index 0 shows the pixel below (the erased plane, all 0, stays on over the whole live
//                  view, X), 1..7 replace it (I). An index is not mixed with its neighbour: the pixel is taken as the
//                  OSD planes' are (A6, I). An index of 8 or more or a word never written is counted (PAL_FIELD,
//                  PAL_UNWRITTEN); another level than 0x100, steps that shrink and what format 0 refuses of the row are
//                  refused
//   palette q      128 words at +0x800 + 0x800 q, the second bank +0x200 when bit 4 of OSD14 / OSD16 / OSD18 is set
//                  (the writer 0x50023685 fills the other bank, the commit 0x50187eda flips the bit, D); a word is
//                  tra << 24 | Cr << 16 | Cb << 8 | Y with tra 0..31 as on E143 (X); a word with
//                  bits 31..29 set is not drawn and is counted (PAL_FIELD, as E143's)
//   pixel index    the low 7 bits of the 8-bit pixel (I: the GUI fills with 255 and 127, entry 127 is transparent in
//                  all three palettes, X)
//   mix            OSD4 must hold 0x111111 (the value every open writes, X)
//   OSD order      OSD1 (+0x1a4) holds the OSD planes' order code, 0..5 (ORDER_CODES below; both kinds). The
//                  OSD-plane open writes it (E144 2, E139 3, D), and the layer-custom path replaces its low bits with
//                  the custom record's osd_mixorder (E144's setter the low nibble, for a value of 5 or less; kind 3's
//                  below), the code the GUI's GPISetOsdOrder takes from its table of six orders (D; the addresses are
//                  in docs/model-survey.md finding 96). A build's commit takes OSD1's address from the display
//                  record's osd word 2 where its open writes 3 (E139) and from word 0 where it writes 2 (E144, D), so
//                  both give the GUI layers from the top 0, 2, 1: layer 1 at the bottom, under layer 2 (I,
//                  ORDER_CODES; X: the menus' background is layer 1, an opaque fill under layer 2's rows, on E139 and
//                  E144). 3 on every body of the family, 2 on E144 and E148 (X); another value is refused (ORDER). The
//                  addresses are in docs/om1-vsc-spec.md section 12
// Kind 3 keeps every word above at its kind-2 offset (read from E122's code, docs/om1-vsc-spec.md section 12 has the
// sites; X: the TFT's and the EVF's opens leave E144's values there, e.g. AREA22 0x1e02d0 / 0x300400, BG1 0x80800b,
// the EVF's scaler 0x11, 0x9fc, 0, 0x9fc): the video area from the device's getters, BG1, DMA7 and the OSD planes'
// addresses from the commit (OSD1..OSD3 = DMA12..DMA14, enabled for an area width of 16 or more), the strides
// DMA18..DMA20 (14: the GUI canvas's 896-byte rows), the scaler words (bit 0 and +4 horizontal, bit 4 and +12
// vertical, each 4 ceil((src - 1) 1024 / dst)), D; its scaler has four words a plane (+8 zero). It differs in:
//   palettes       three groups by the palette writer's id, each the palette of one GUI layer (the palette set uploads
//                  id 0 from GUI layer 2's palette, 256 entries, id 1 from layer 1's, 32, id 2 from layer 0's, 32, D):
//                  id 0 128 words at +0x800, the other bank +0xa00 while bit 4 of 0x1b8 is set (the writer fills
//                  +0x800 while the bit is set and +0xa00 while it is clear, `btst 16` at 0x50307af4, and the commit
//                  flips the bit after an upload, 0x50309f14..0x50309f24, D; that the bank shown is the one not written
//                  is I, as kinds 1 and 2), id 1 32 words at +0x680 and id 2 32 words at +0x600, single (the commit
//                  copies them whole, D). The plane of a GUI layer: the GUI's update puts layer 2 - k's buffer in the
//                  display record's osd word k (0x506c0aa3..0x506c0b25, each word with that layer's dirty flag, D) and
//                  the commit takes OSD1's address from word 2 and OSD3's from word 0 (D), so OSD1 shows GUI layer 0
//                  with palette id 2, OSD2 layer 1 with id 1 and OSD3 layer 2 with id 0 (X: E122's clock warning, layer
//                  2's indices 13..33 and its fill 255 in OSD3, layer 0's fill 31 in OSD1, layer 1's 5 in OSD2)
//   pixel index    OSD3's the low 7 bits (I, as kind 2: layer 2's fill 255 takes entry 127, transparent, X); OSD1's
//                  and OSD2's below 32, a larger one is not drawn and is counted (PAL_FIELD: the firmware uploads 32
//                  entries for layers 0 and 1 and its palette setter refuses an index of 32 or more there, the bounds
//                  {32, 32, 256}, D, docs/model-survey.md finding 97; what the chip does with such a pixel is ?)
//   OSD order      as kind 2's, the code in the low 3 bits (the setter `and -8`, called by the layer-custom path when
//                  the custom record's osd_mixorder at +40 is not 255, on all three bodies, D: finding 96). The GUI's
//                  default is 3 (152 of the 154 calls of its screens' mode function ask mode 1, D), as
//                  the opens write: from the top OSD1 (layer 0), OSD3 (layer 2), OSD2 (layer 1) (I, finding 96; X:
//                  E122's clock warning dims the screen with layer 1's fill 5 under layer 2's clock and Y/M/D)
//   formats        0x1b0 = 0x111 and 0x1b4 = 0x11, the values every open writes (D); E143's OSDFMT1 and OSDFMT2 hold
//                  the same, kind 2's mix word 0x1b0 another (I): checked as kind 2's mix
//   level          OSD7..OSD9 as kind 2's enable words; the opens write 0x100 and the percentage writer sets them to
//                  2 floor(p 128 / 100) for a level of p percent when its device argument is 0 (D, finding 98; 0x100
//                  at 100 %, E143's PLANC form; its callers are the EVF panel's command scheduler, with bytes of its
//                  command records, and two others, one of them passing 70): on E122's EVF 0xb2 (70 %) after the
//                  open, then 0xcc (80 %) at the shooting screen and 0x100 at PLAY (X). A build whose code
//                  names no level word (BOARD.vsc.levels false, src/fw/facts.mjs vscLevels: E118's open writes none,
//                  D) has its planes drawn at the full level with the plane's ASSUMED bit (what the chip's unwritten
//                  level word holds is ?; I: E118's clock warning then shows as E122's does)
//   level < 0x100  (both kinds; A-EVFLEVEL-2, opt-in, CH_ASSUME bit 5; docs/model-survey.md finding 181) the plane's
//                  palette colours scaled toward black by level / 0x100, each pixel still blended by its own tra, as
//                  A-EVFLEVEL-1 has it (vsccompose.mjs evfLevelWord). The percentage writers are the EVF's alone (E144
//                  0x501892e3, E122 0x502f93f9 and 0x50309f62, D), and E144's EVF brightness table 0x601fac14 gives a
//                  smaller percentage with more light of the panel (D: 88 % to 70 %), E143's trade; that the level is
//                  the OSD's own brightness, not its opacity, is I. X: 0xcc on E144's EVF, 0xb2 and 0xcc on E122's;
//                  no TFT session has one below 0x100. Without the opt-in the plane is drawn as full. A level above
//                  0x100 is drawn as full too (I; X: 0x146, 128 %, after E139's EVF open; I: the stack byte its
//                  brightness routine passes, 0x50174b6f, and leaves unwritten on the branch 0x50174b30). Each such
//                  plane has its ASSUMED bit; a level the writers' & 510 cannot give is refused (PLANC_UNOBSERVED)
// Kind-3 IMG planes use the same format-3 path as kind 2 (E118's Color Creator writes IMGCTL = 0x301000 with
// LEVELS false, so the unwritten low 9 bits are assumed full level). That kind 3's IMG registers sit at kind 2's
// offsets is X for E118's IMG2 only (the Color Creator wheel at its place); for IMG1, IMG3 and the other kind-3
// bodies it is I.
//   highlight and shadow unit (A-HILIGHT-3, opt-in, CH_ASSUME bit 7; docs/model-survey.md finding 181; D unless
//                  tagged, E144's addresses). HILIGHT1 (+0x250; kind 2's name table names the four) holds the
//                  highlight's mode [9:8] and the shadow's [5:4], 0 off, 1 steady, 2 blinking (DISPLAY cmd 8,
//                  0x50187504), and the layer in bit 0 (0x5018746c); HILIGHT2 the low-pass filter [23:16] and the two
//                  levels [15:8] and [7:0], as they are where E143's are the low byte of 4 x the level (0x5018748e);
//                  HILIGHT3 and HILIGHT4 the two colours, Cr << 16 | Cb << 8 | Y (0x501874aa, 0x501874c6). The callers
//                  take a highlight level of 192..255 and a shadow level of 0..63 (0x508442f9, 0x50844373;
//                  0x50953038, 0x509530c7). Kind 2's window is AREA28..AREA30 (+0x320..+0x328) in the video area's
//                  three-word form and coordinates (0x50187408..0x5018744b; X: the video area itself on every body),
//                  its blink's half period in frames BC3 [7:0] (+0x350, 0x5018730e). Read as kind 1's A-HILIGHT-2
//                  (I): IMG1's scaled Y compared, a marked pixel replaced whole under the planes above, layer 0 IMG1
//                  and layer 1 IMG2 (the rec view with playback's INFO at Detail, X: 0x221 on E122),
//                  a blinking mode shown first. The kind-3 set-up writes the four HILIGHT words alone (E122
//                  0x50308b9d, 0x50308c04) and nothing read names a window or a period there: the window is taken as
//                  the video area (I) and a blinking mode is held in its shown half (the period is ?). With the modes
//                  0 the unit is not looked at; on in any other form, or without the opt-in, the composite is refused
//                  (FEATURE_UNOBSERVED)
//   peaking unit   (kind 2; A-PEAK-2, opt-in, CH_ASSUME2 bit 3; docs/hle-gaps/4.2.md 4.2.22; D unless tagged, E144's
//                  addresses, all of them the unit's only writers) kind 1's unit (vsccompose.mjs, A-PEAK-1) under the
//                  same numbers of the firmware's own names: PEAK1 (+0x32c) bit 0 on, for IMG1 (0x50188894: the layer
//                  is or'ed into the same bit); PEAK2, 3 (+0x338, +0x33c) T and T ^ 0x1fffff (0x50188b06); PEAK4, 5
//                  (+0x340, +0x344) the colour twice, 8 bits each of Cr, Cb and Y (0x501888c8..0x501888e2: kind 1's are
//                  these times 4); PEAK6-8 (+0x3c8..) and PEAK10-14 (+0x3d8..) kind 1's filter and curve word for word
//                  (0x50188a0f..0x50188a95); PEAK9 (+0x3d4) the brightness offset in 9 bits, +-40 (0x501888de,
//                  0x501888e8; kind 1's is +-160, on its 10-bit scale). AREA25-27 (+0x314..+0x31c) are the request's
//                  area less 2 pixels on each side and IMG1's own area starts two lines earlier and has two more
//                  (0x50188742..0x501887ab, 0x50188812..0x5018884e). Read as A-PEAK-1 reads kind 1's (I). On in any
//                  other form, or without the opt-in, the composite is refused (FEATURE_UNOBSERVED); PEAK1 0 is not
//                  looked at. The 13 bodies' writers name the same registers with the same words. Kind 3 has no such
//                  unit: its peaking is drawn into the picture by the image engine (E122 0x504793bc)
import { BOARD } from '../fw/board.mjs';
import { E, NOTE, D, CH, OUTPUT_SIZE, STORE_BASE, chanDbg } from './vscdefs.mjs';
import { A_IMGSCALE_BIT, A_PEAK_BIT, HIST2_ALWAYS, HIST2_FIELDS, HIST_BIN_COUNTS, HIST_WHY, OSD, PEAK_LINES, argbRow, argbRows, blinkOn, drawOsdPlane, evfLevelWord, histBins, histCounts, imgRows, lastTap, optIns, osdClass, osdCol, peakFilter, peakPlane, signed } from './vsccompose.mjs';

const R = { DMA7: 0x030, DMA9: 0x038, DMA12: 0x044, DMA15: 0x050, DMA18: 0x05C, DMA21: 0x068, DMAPOS: 0x080, AREA1: 0x0A4, AREA10: 0x0C8,
  AREA22: 0x0F8, AREA23: 0x0FC, AREA24: 0x100,
  HILIGHT1: 0x250, HILIGHT2: 0x254, HILIGHT3: 0x258, HILIGHT4: 0x25C, BG1: 0x190, IMGCTL: 0x194, OSD1: 0x1A4, OSD7: 0x2E0, RSZ: [0x104, 0x118, 0x130, 0x148, 0x160, 0x178] };
// PEAKn's offset, and AREA25's (kind 2's peaking unit)
const PEAK = [null, 0x32C, 0x338, 0x33C, 0x340, 0x344, 0x3C8, 0x3CC, 0x3D0, 0x3D4, 0x3D8, 0x3DC, 0x3E0, 0x3E4, 0x3E8], PEAK_AREA = 0x314;
const PEAK_REGS = [PEAK_AREA, PEAK_AREA + 4, PEAK_AREA + 8, ...PEAK.slice(1)];
const HDR = { CHANNEL: 0, WIDTH: 1, HEIGHT: 2, FRAME: 3, ERRORS: 4, PAL_UNWRITTEN: 5, SKIPPED: 6, DRAWN: 7, OX: 8, OY: 9,
  MIX_FLAGS: 10, T_LO: 11, T_HI: 12, STATUS: 13, ASSUMED: 14, VIEW: 15 };
const PLANES = 6, P_IMG1 = 0, P_IMG2 = 1, P_IMG3 = 2, P_OSD1 = 3;
const A_FRAME_BIT = 4, A_EVFLEVEL_BIT = 32, A_HILIGHT_BIT = 128, HILIGHT_MODES = 0x330, HILIGHT_LAYER = 1;
// A-AFPLANE-2: IMG3's control word, its eight colours' place in the channel and in its storage
const FRAME_CTL = 0x201100, FRAME_WORDS = 0x2E00, FRAME_FIRST = (FRAME_WORDS - STORE_BASE) / 4, FRAME_COLOURS = 8;
const PLANE_CLEAR = 0x101;   // a plane record's word for one that shows nothing: its level 0, or scaled and transparent
// The OSD order codes: code k's three OSD planes (0 OSD1, 1 OSD2, 2 OSD3) from the top. The table is the GUI's
// (GPISetOsdOrder's six {code, plane, plane, plane} records, the same 24 bytes in E143, E144, E122, E118, E120 and
// E130, D: docs/model-survey.md finding 96), the code the layer-custom path writes into OSD1. Reading a record as the
// planes in their order is I: E144's open writes 2 with GUI layer 2 in OSD1 where E139's and the E118 family's write 3
// with layer 0 there, and only that reading gives the same GUI layers' order for both (from one end 0, 2, 1). That its
// first plane is the top one is I, from what the GUI puts on the layers: layer 1 holds the menus' opaque background on
// E139 and E144 and the clock warning's dimming on E122, each under a figure on layer 2 (X: the planes' contents)
export const ORDER_CODES = [[2, 1, 0], [1, 2, 0], [2, 0, 1], [0, 2, 1], [1, 0, 2], [0, 1, 2]];
const ORDER_STACK = new Map(ORDER_CODES.map((top, k) => [k, top.map((q) => P_OSD1 + q).reverse()]));
// What differs by kind (see the head): mix, the words every open writes, [offset, value]; rszZero, the scaler words
// after the control that must be zero (of IMG1's block, which has five words, not the sixth: that is IMG2's control;
// the writers' word indices 65, 70 and 76, D, docs/model-survey.md finding 212); palette(q), OSD plane q's palette:
// sel, the word holding its bank bit (null: one bank), bit, banks [shown while the bit is clear, while it is set] (byte
// offsets in the channel), entries, mask (the pixel bits that index it; null: a pixel of entries or more is not drawn);
// stack, OSD1's values and the OSD planes each puts from the bottom up (the order codes on both kinds); hilight, the
// highlight unit's window (its first word) and blink register, null where the kind's code names none
const KINDS = {
  2: { mix: [[0x1B0, 0x111111]], burst: true, rszZero: [8, 16, 20], stack: ORDER_STACK, hilight: { area: 0x320, blink: 0x350 },
    palette: (q) => ({ sel: 0x364 + 8 * q, bit: 0x10, banks: [0x800 + 0x800 * q, 0xA00 + 0x800 * q], entries: 128, mask: 0x7F }) },
  3: { mix: [[0x1B0, 0x111], [0x1B4, 0x11]], rszZero: [8], stack: ORDER_STACK, hilight: { area: null, blink: null },
    palette: (q) => (q === 2 ? { sel: 0x1B8, bit: 0x10, banks: [0x800, 0xA00], entries: 128, mask: 0x7F }
      : { sel: null, bit: 0, banks: [q === 1 ? 0x680 : 0x600], entries: 32, mask: null }) },
};
const K = KINDS[BOARD.vsc.kind] ?? null;
// kind 3: whether the build sets the level words (a build that names none draws its planes at the full level)
const LEVELS = BOARD.vsc.kind !== 3 || BOARD.vsc.levels;
const FULL_LEVEL = 0x100, LEVEL_BITS = 0x1FE;

// A-PEAK-2: whether the latched peaking unit is on (kind 2; a word never written is off)
const peakOn2 = (v, c) => BOARD.vsc.kind === 2 && !!v.dbg[v.mFlags(c) + PEAK[1] / 4] && v.ch[c].m[PEAK[1] / 4] !== 0;
// The unit as peakPlane takes it, or the offset of the first register that is not in its writers' form
function peakForm2(v, c) {
  const m = (off) => v.ch[c].m[off / 4], P = (n) => m(PEAK[n]), missing = PEAK_REGS.find((off) => !v.dbg[v.mFlags(c) + off / 4]);
  if (missing !== undefined) return missing;
  const [a1, a2, a3] = [0, 4, 8].map((k) => m(R.AREA1 + k)), y = (a2 >>> 16) + PEAK_LINES + 2;
  if (P(1) !== 1 || !(optIns(v, c) & A_PEAK_BIT)) return PEAK[1];
  if ((a1 & 0xFFFF) <= 4 || m(PEAK_AREA) !== a1 + 0x20000 - 4) return PEAK_AREA;
  if (m(PEAK_AREA + 4) !== (y << 16 | y)) return PEAK_AREA + 4;
  if (a3 <= PEAK_LINES + 4 || m(PEAK_AREA + 8) !== a3 - PEAK_LINES - 4) return PEAK_AREA + 8;
  const wide = [[2, 20], [4, 24], [5, 24], [8, 16], [9, 9]].find(([n, bits]) => P(n) >>> bits);
  if (wide) return PEAK[wide[0]];
  if (P(3) !== (P(2) ^ 0x1FFFFF)) return PEAK[3];
  return { above: P(2), below: signed(P(3), 21), upColour: P(4), downColour: P(5), ...peakFilter(P), offset: signed(P(9), 9) };
}

// IMG1 (p 0; IMG2 1, IMG3 2) as channel c shows it from its latched bank (kinds 2 and 3), as vsccompose.mjs's imgPlane
// gives it: a plane in format 0 inside the view at the full level. on: whether DMA7 must have it on (kind 3's own GUI
// redraws take it off and the lab puts it back at the next composite, src/lab/play.mjs scene_frame)
export function imgPlane2(v, c, on = true, p = P_IMG1) {
  const m = v.ch[c].m, mf = v.mFlags(c), mw = (off) => v.dbg[mf + off / 4], at = (off) => m[off / 4];
  const [a1, rsz, dma, ld, ctlOff] = [R.AREA1 + 12 * p, R.RSZ[p], R.DMA9 + 4 * p, R.DMA15 + 4 * p, R.IMGCTL + 4 * p];
  if (!v.ch[c].latched || ![R.AREA22, R.AREA23, R.AREA24, R.DMA7, dma, ld, a1, a1 + 4, a1 + 8, ctlOff].every(mw)) return null;
  const ctl = at(ctlOff), k = mw(rsz) ? at(rsz) : 0;
  if ((on && !(at(R.DMA7) & (0x20 >>> p))) || ctl & ~0x1FF || (LEVELS && ctl !== FULL_LEVEL)) return null;
  const vw = at(R.AREA22) & 0xFFFF, vh = at(R.AREA24) & 0xFFFF, w = at(a1) & 0xFFFF, held = p === P_IMG1 && peakOn2(v, c) ? PEAK_LINES : 0, h = (at(a1 + 8) & 0xFFFF) - held;
  const x0 = (at(a1) >>> 16) - (at(R.AREA22) >>> 16), y0 = (at(a1 + 4) >>> 16) - (at(R.AREA23) >>> 16) + held;
  if (x0 < 0 || y0 < 0 || !w || h <= 0 || x0 + w > vw || y0 + h > vh) return null;
  return { vw, vh, x0, y0, w, h, base: at(dma), stride: at(ld) * 64, sh: k & 1 ? at(rsz + 4) : 4096, sv: k & 0x10 ? at(rsz + 12) : 4096, uv: 4096 };
}

// Kind 2's histogram unit: the bins of the frame channel c shows from its latched bank, as vsccompose.mjs's histMeasure
// gives kind 1's (A-VSCHIST-4; its answers and reasons). The driver is kind 1's with other offsets (E144's addresses,
// D): the set-up 0x50186d5c writes HIST2 (+0x248: bit 20 always, bit 12 in a two-field scan, the bin count's code
// [1:0], the clip and scale enables bits 4 and 8, the source plane [17:16], found by its DMA address; the component
// [25:24], 0x5018719e), HIST3 (+0x24c: the clip [31:16], twice the scale [15:0]) and the area in the video area's
// three-word form (HISTAREA1 +0x0ec x << 16 | width, HISTAREA2 +0x0f0 y << 16 | y, HISTAREA3 +0x0f4 the height), the
// start writes HIST1 (+0x244) = 1 (0x501871c2). A two-field scan is not modelled on kind 2. The six registers are not
// looked at by compose2, as A-VSCHIST-3 has it on kind 1: the unit reads the picture and changes nothing of it (I).
// A-VSCHIST-7: of an area that lies partly outside its plane the plane's pixels are counted alone (I). Under control
// camapp 3 the firmware's live-view runs in the movie mode measure 16:9, 720 x 404 at (0, 38) of the TFT, while the
// lab's plane stays the 4:3 one, 640 x 480 at (40, 0) (X: E144, E139, E137, E134, E125); an area with none of the plane
// in it stays unknown
export const HIST_REGS2 = { HIST1: 0x244, HIST2: 0x248, HIST3: 0x24C, HISTAREA1: 0x0EC, HISTAREA2: 0x0F0, HISTAREA3: 0x0F4 };
export function histMeasure2(v, c) {
  const H = HIST_REGS2, m = (off) => v.ch[c].m[off / 4], mw = (off) => v.dbg[v.mFlags(c) + off / 4];
  const unknown = (why, a0 = 0, a1 = 0) => ({ kind: 'unknown', why, a0: a0 >>> 0, a1: a1 >>> 0 });
  const h2 = m(H.HIST2), src = (h2 >>> 16) & 3;
  if (src === 3) return unknown(HIST_WHY.FORM, H.HIST2, h2);
  if (!(m(R.DMA7) & (0x20 >>> src))) return { kind: 'none' };
  const scaled = !!(h2 & 0x100), clipped = !!(h2 & 0x10);
  const lost = [H.HIST2, H.HISTAREA1, H.HISTAREA2, H.HISTAREA3, R.AREA22, R.AREA23, R.AREA24, ...(scaled || clipped ? [H.HIST3] : [])].find((off) => !mw(off));
  if (lost !== undefined) return unknown(HIST_WHY.UNWRITTEN, lost);
  if (((h2 & ~HIST2_FIELDS) >>> 0) === (HIST2_ALWAYS | 0x1000)) return unknown(HIST_WHY.FIELD_MODE, H.HIST2, h2);
  if (((h2 & ~HIST2_FIELDS) >>> 0) !== HIST2_ALWAYS || (h2 & 3) === 3) return unknown(HIST_WHY.FORM, H.HIST2, h2);
  if (!(m(R.AREA22) & 0xFFFF) || !(m(R.AREA24) & 0xFFFF)) return unknown(HIST_WHY.WINDOW, m(R.AREA22), m(R.AREA24));
  if ((m(R.IMGCTL + 4 * src) >>> 20) & 0xF) return unknown(HIST_WHY.PLANE_KIND, src, m(R.IMGCTL + 4 * src));
  const pl = imgPlane2(v, c, true, src);
  if (pl === null) return unknown(HIST_WHY.PLANE, src);
  // (the rows the area reads, on the bus's memory: the plane's own, two taps a pixel)
  const cols = 4 * ((Math.ceil((pl.w - 1) * pl.sh / 4096) >>> 1) + 1), rows = Math.ceil((pl.h - 1) * pl.sv / 4096);
  if (pl.stride < cols || !v.bus.span(pl.base, rows * pl.stride + cols)) return unknown(HIST_WHY.PLANE, src, E.DMA_RANGE);
  const a1 = m(H.HISTAREA1), a2 = m(H.HISTAREA2), aw = a1 & 0xFFFF, ah = m(H.HISTAREA3);
  if ((a2 & 0xFFFF) !== a2 >>> 16) return unknown(HIST_WHY.FORM, H.HISTAREA2, a2);
  const ax = (a1 >>> 16) - (m(R.AREA22) >>> 16) - pl.x0, ay = (a2 >>> 16) - (m(R.AREA23) >>> 16) - pl.y0;
  const x0 = Math.max(ax, 0), y0 = Math.max(ay, 0), w = Math.min(ax + aw, pl.w) - x0, h = Math.min(ay + ah, pl.h) - y0;
  if (w <= 0 || h <= 0) return unknown(HIST_WHY.AREA, a1, a2);
  const n = HIST_BIN_COUNTS[h2 & 3], comp = (h2 >>> 24) & 3, h3 = m(H.HIST3);
  const bins = histBins(histCounts(v.bus, pl, [x0, y0, w, h], comp, n), scaled ? h3 & 0xFFFF : null, clipped ? h3 >>> 16 : null);
  const over = bins.findIndex((x) => x > 0xFFFF);
  return over >= 0 ? unknown(HIST_WHY.OVERFLOW, over, bins[over]) : { kind: 'bins', n, bins, comp, part: w < aw || h < ah };
}

// A-HILIGHT-3: the latched HILIGHT1 where a mode is on, else 0 (a word never written is off, and one with the layer's
// bit alone)
const hilightModes = (v, c) => { const x = v.dbg[v.mFlags(c) + R.HILIGHT1 / 4] ? v.ch[c].m[R.HILIGHT1 / 4] : 0; return x & ~HILIGHT_LAYER ? x : 0; };
// Whether channel c's frame shows a blinking mode's colours, null where nothing blinks (vsccompose.mjs hilightBlink;
// null on kind 3, whose period is ?)
export function hilightBlink2(v, c) {
  const ch = v.ch[c], modes = hilightModes(v, c), at = K.hilight.blink;
  if (!ch.latched || !modes || at === null || !(v.dbg[chanDbg(c, CH.ASSUME)] & A_HILIGHT_BIT) || !v.dbg[v.mFlags(c) + at / 4]) return null;
  const half = ch.m[at / 4] & 0xFF;
  return half && ((modes >>> 8 & 3) === 2 || (modes >>> 4 & 3) === 2) ? blinkOn(ch.frames, half) : null;
}
// A-HILIGHT-3: the pixels i0 .. i1 - 1 of the layer's output row o, the marked ones replaced
function hilightRow2(u, o, i0, i1) {
  for (let i = i0; i < i1; i++) {
    const y = o[i] & 0xFF;
    if (y >= u.high) o[i] = u.highColour; else if (y <= u.low) o[i] = u.lowColour;
  }
}

export function compose2(v, c) {
  const ch = v.ch[c], m = ch.m, mf = v.mFlags(c), t = v.clock.t, out = v.out;
  const hdr = new Uint32Array(16);
  let errors = 0, palUnwritten = 0, status = 0, levelPlanes = 0;
  const cerror = (code, off, value, a0, a1, a2) => { errors++; v.recordError(code, c, off, value, a0, a1, a2); };
  const mw = (off) => v.dbg[mf + off / 4];
  const need = (off) => { if (!mw(off)) { cerror(E.UNWRITTEN, off, 0, 0, 0, 0); return null; } return m[off / 4]; };
  hdr[HDR.CHANNEL] = c; hdr[HDR.FRAME] = ch.frames; hdr[HDR.T_LO] = t % 4294967296; hdr[HDR.T_HI] = Math.floor(t / 4294967296);
  for (let i = 0; i < 16; i++) v.dset(D.HDR + 4 * i, 0);
  for (let i = 0; i < 6 * 8; i++) v.dset(D.PLANE + 4 * i, 0);
  run: {
    if (!ch.latched) { cerror(E.NOT_LATCHED, 0, 0, 0, 0, 0); status = E.NOT_LATCHED; break run; }
    let a22, a23, a24, bg, dmaen;
    if ((a22 = need(R.AREA22)) === null || (a23 = need(R.AREA23)) === null || (a24 = need(R.AREA24)) === null ||
        (bg = need(R.BG1)) === null || (dmaen = need(R.DMA7)) === null) { status = E.UNWRITTEN; break run; }
    const mix = [];
    for (const [off] of K.mix) { const x = need(off); if (x === null) { status = E.UNWRITTEN; break run; } mix.push(x); }
    const ox = a22 >>> 16, vw = a22 & 0xFFFF, oy = a23 >>> 16, vh = a24 & 0xFFFF;
    if (!vw || !vh || vw * vh * 4 > OUTPUT_SIZE || (a23 & 0xFFFF) !== oy) { cerror(E.WINDOW, R.AREA22, a22, a23, a24, 0); status = E.WINDOW; break run; }
    if (bg >>> 24) { cerror(E.BG_FIELD, R.BG1, bg, 0, 0, 0); status = E.BG_FIELD; break run; }
    if (dmaen & ~0x3F) { cerror(E.DMA_FIELD, R.DMA7, dmaen, 0, 0, 0); status = E.DMA_FIELD; break run; }
    K.mix.forEach(([off, want], k) => { if (mix[k] !== want) { hdr[HDR.MIX_FLAGS] |= 1 << k; cerror(E.MIX_UNOBSERVED, off, mix[k], k + 1, 0, 0); } });
    const order = [];
    let seen = 0;
    for (let i = 0; i < PLANES; i++) { order.push(v.dbg[chanDbg(c, CH.ORDER) + i]); seen |= order[i] < PLANES ? 1 << order[i] : 0x80; }
    if (seen !== 0x3F) { cerror(E.ORDER, 0, 0, 0, 0, 0); status = E.ORDER; break run; }
    // the OSD planes in the order code OSD1 holds (the lab's order with each OSD plane replaced by the one at its
    // level); a word other than a code 0..5 is refused
    const osd1 = need(R.OSD1);
    if (osd1 === null) { status = E.UNWRITTEN; break run; }
    const stack = K.stack.get(osd1);
    if (!stack) { cerror(E.ORDER, R.OSD1, osd1, 0, 0, 0); status = E.ORDER; break run; }
    for (let i = 0; i < PLANES; i++) if (order[i] >= P_OSD1) order[i] = stack[order[i] - P_OSD1];
    const view = v.dbg[chanDbg(c, CH.VIEW)] & 0x3F;
    hdr[HDR.VIEW] = view;
    if (view !== 0x3F) v.noteRecord(NOTE.VIEW, c, 0, view);
    hdr[HDR.WIDTH] = vw; hdr[HDR.HEIGHT] = vh; hdr[HDR.OX] = ox; hdr[HDR.OY] = oy;
    // the highlight unit where a mode is on: its window in output pixels, its levels (256 and -1 mark nothing: a mode
    // that is off, or in its blink's other half) and colours; refused in any other form than its writers'
    let hi = null;
    const modes = hilightModes(v, c);
    if (modes) {
      const refuse = (off) => { cerror(E.FEATURE_UNOBSERVED, off, m[off / 4], mw(off), 0, 0); };
      const high = modes >>> 8 & 3, low = modes >>> 4 & 3, levels = m[R.HILIGHT2 / 4], { area, blink } = K.hilight;
      const regs = [R.HILIGHT1, R.HILIGHT2, R.HILIGHT3, R.HILIGHT4, ...(area === null ? [] : [area, area + 4, area + 8, blink])];
      let bad = regs.find((off) => !mw(off)) ?? null, x0 = 0, y0 = 0, x1 = vw, y1 = vh, half = 0;
      if (area !== null) {
        const [a1, a2, a3] = [0, 4, 8].map((k) => m[(area + k) / 4]);
        x0 = (a1 >>> 16) - ox; y0 = (a2 >>> 16) - oy; x1 = x0 + (a1 & 0xFFFF); y1 = y0 + a3; half = m[blink / 4];
        if (x0 < 0 || y0 < 0 || x1 <= x0 || y1 <= y0 || x1 > vw || y1 > vh || (a2 & 0xFFFF) !== a2 >>> 16) bad ??= area;
        if (half & ~0xFF || (!half && (high === 2 || low === 2))) bad ??= blink;
      }
      if (levels >>> 16 || (levels >>> 8) < 192 || (levels & 0xFF) > 63) bad ??= R.HILIGHT2;
      if (m[R.HILIGHT3 / 4] >>> 24) bad ??= R.HILIGHT3;
      if (m[R.HILIGHT4 / 4] >>> 24) bad ??= R.HILIGHT4;
      if ((modes & ~(HILIGHT_MODES | HILIGHT_LAYER)) || high === 3 || low === 3 || !(v.dbg[chanDbg(c, CH.ASSUME)] & A_HILIGHT_BIT)) bad = R.HILIGHT1;
      if (bad !== null) { refuse(bad); status = E.FEATURE_UNOBSERVED; break run; }
      const shown = (mode) => mode === 1 || (mode === 2 && (!half || blinkOn(ch.frames, half)));
      hi = { high: shown(high) ? levels >>> 8 : 256, low: shown(low) ? levels & 0xFF : -1, highColour: m[R.HILIGHT3 / 4], lowColour: m[R.HILIGHT4 / 4], x0, y0, x1, y1, plane: modes & HILIGHT_LAYER ? P_IMG2 : P_IMG1 };
      hdr[HDR.ASSUMED] |= A_HILIGHT_BIT;
      for (const off of regs) v.noteRecord(NOTE.ASSUMED, c, off, m[off / 4]);
      v.dset(D.HILIGHT_ON, v.dget(D.HILIGHT_ON) + 1);
    }
    // the peaking unit where it is on (kind 2, A-PEAK-2)
    let peak = null;
    if (peakOn2(v, c)) {
      const u = peakForm2(v, c);
      if (typeof u === 'number') { cerror(E.FEATURE_UNOBSERVED, u, m[u / 4], mw(u), 0, 0); status = E.FEATURE_UNOBSERVED; break run; }
      peak = u;
      hdr[HDR.ASSUMED] |= A_PEAK_BIT;
      for (const off of PEAK_REGS) v.noteRecord(NOTE.ASSUMED, c, off, m[off / 4]);
      v.dset(D.PEAKING, v.dget(D.PEAKING) + 1);
    }
    out.fill(bg, 0, vw * vh);
    // A-AFPLANE-2: IMG3's 8-bit indices through the eight words at +0x2e00, 0 the pixel below
    const drawFrames = (pl) => {
      const words = new Uint32Array(256), cls = new Uint8Array(256).fill(OSD.OUTSIDE), pf = v.palFlags(c) + FRAME_FIRST;
      cls[0] = OSD.CLEAR;
      for (let i = 1; i < FRAME_COLOURS; i++) {
        words[i] = ch.store?.[FRAME_FIRST + i] ?? 0;
        cls[i] = !v.dbg[pf + i] ? OSD.UNWRITTEN : words[i] >>> 24 ? OSD.FIELD : OSD.SOLID;
      }
      const { count, first } = drawOsdPlane(v.bus, out, vw, pl, words, cls);
      if (count[OSD.UNWRITTEN]) { cerror(E.PAL_UNWRITTEN, FRAME_WORDS, count[OSD.UNWRITTEN], P_IMG3, first[OSD.UNWRITTEN], 0); palUnwritten = (palUnwritten + count[OSD.UNWRITTEN]) >>> 0; }
      for (const k of [OSD.FIELD, OSD.OUTSIDE]) if (count[k]) cerror(E.PAL_FIELD, FRAME_WORDS, count[k], P_IMG3, first[k], 0);
      hdr[HDR.ASSUMED] |= A_FRAME_BIT;
      v.noteRecord(NOTE.ASSUMED, c, FRAME_WORDS, FRAME_CTL);
      v.dset(D.FRAME_PLANE, v.dget(D.FRAME_PLANE) + 1);
    };
    // IMG plane p (kinds 2 and 3) in format 3 at 1:1 (the head's 'IMG plane p'); a code other than 0 skips the plane
    const drawImg2 = (p, info) => {
      let base, ld, w1, w2, w3, ctl, rsz;
      const a1 = R.AREA1 + 12 * p, ctlOff = R.IMGCTL + 4 * p;
      if ((base = need(R.DMA9 + 4 * p)) === null || (ld = need(R.DMA15 + 4 * p)) === null || (w1 = need(a1)) === null ||
          (w2 = need(a1 + 4)) === null || (w3 = need(a1 + 8)) === null || (ctl = need(ctlOff)) === null) return E.UNWRITTEN;
      rsz = mw(R.RSZ[p]) ? m[R.RSZ[p] / 4] : 0;
      const fmt = (ctl >>> 20) & 0xF;
      // format 0 (YC422, scaled by RSZ bits 0x01 / 0x10; the head's 'IMG plane p in format 0')
      const yc = fmt === 0 && !(ctl & ~0x1FF);
      // (the unit's layer in another format than YC: what it compares there is ?)
      if (p === P_IMG1 && (hi || peak) && !yc) { cerror(E.FEATURE_UNOBSERVED, ctlOff, ctl, p, 0, 0); return E.FEATURE_UNOBSERVED; }
      const frames = BOARD.vsc.kind === 2 && p === P_IMG3 && ctl === FRAME_CTL && (v.dbg[chanDbg(c, CH.ASSUME)] & A_FRAME_BIT) !== 0;   // A-AFPLANE-2
      if (fmt !== 3 && !yc && !frames) { cerror(E.FMT_UNMODELLED, ctlOff, ctl, p, 0, 0); return E.FMT_UNMODELLED; }
      const level = LEVELS ? (ctl & 0x1FF) : FULL_LEVEL;
      if (!level) { v.noteRecord(NOTE.PLANC_ZERO, c, ctlOff, p); return PLANE_CLEAR; }
      if (level !== FULL_LEVEL) { cerror(E.PLANC_UNOBSERVED, ctlOff, ctl, p, 0, 0); return E.PLANC_UNOBSERVED; }
      if (!LEVELS) { hdr[HDR.ASSUMED] |= 1 << p; v.noteRecord(NOTE.ASSUMED, c, ctlOff, p); }
      const held = p === P_IMG1 && peak ? PEAK_LINES : 0;               // A-PEAK-2: the lines the filter holds back
      const xs = w1 >>> 16, ys = (w2 >>> 16) + held, pw = w1 & 0xFFFF, ph = (w3 & 0xFFFF) - held, stride = ld * 64;
      if (xs < ox || ys < oy || !pw || ph <= 0 || xs - ox + pw > vw || ys - oy + ph > vh || (w2 & 0xFFFF) !== w2 >>> 16) {
        cerror(E.WINDOW, a1, w1, w2, w3, 0); return E.WINDOW;
      }
      const x0 = xs - ox, y0 = ys - oy;
      let sh = 4096, sv = 4096;
      if (rsz) {
        const zero = K.rszZero.find((k) => R.RSZ[p] + k !== R.RSZ[p + 1] && mw(R.RSZ[p] + k) && m[(R.RSZ[p] + k) / 4]);
        if ((rsz & ~0x11) || zero !== undefined) {
          cerror(E.RSZ_UNMODELLED, R.RSZ[p] + (zero ?? 0), zero === undefined ? rsz : m[(R.RSZ[p] + zero) / 4], p, 0, 0);
          return E.RSZ_UNMODELLED;
        }
        if ((rsz & 1 && (sh = need(R.RSZ[p] + 4)) === null) || (rsz & 0x10 && (sv = need(R.RSZ[p] + 12)) === null)) return E.UNWRITTEN;
        if (!sh || !sv || ((sh | sv) >>> 16)) { cerror(E.RSZ_UNMODELLED, R.RSZ[p], sh, sv, p, 0); return E.RSZ_UNMODELLED; }
      }
      if (frames && (sh > 4096 || sv > 4096)) { cerror(E.RSZ_UNMODELLED, R.RSZ[p], sh, sv, p, 0); return E.RSZ_UNMODELLED; }
      if (yc || frames) {
        // (of YC the second taps' column and row included)
        const needBytes = frames ? osdCol(pw - 1, sh) + 1 : 4 * ((Math.ceil((pw - 1) * sh / 4096) >>> 1) + 1);
        const lastRow = frames ? Math.floor((ph - 1) * sv / 4096) : Math.ceil((ph - 1) * sv / 4096);
        if (K.burst) {
          const pos = need(R.DMAPOS), bursts = need(R.DMA21 + 4 * p);
          if (pos === null || bursts === null) return E.UNWRITTEN;
          if ((pos >>> 8 * p & 0x1F) || base % 64) { cerror(E.SPOS_UNMODELLED, R.DMAPOS, pos, base, p, 0); return E.SPOS_UNMODELLED; }
          if (bursts * 64 < needBytes) { cerror(E.DMABN_SHORT, R.DMA21 + 4 * p, bursts, needBytes, p, 0); return E.DMABN_SHORT; }
        }
        if (!stride || stride < needBytes || !v.bus.span(base, lastRow * stride + needBytes)) {
          cerror(E.DMA_RANGE, R.DMA9 + 4 * p, base, stride, p, 0); return E.DMA_RANGE;
        }
        v.dset(info, 0x100);
        [x0, y0, pw, ph, base, stride, 0].forEach((x, i) => v.dset(info + 4 + 4 * i, x));
        if (frames) { drawFrames({ w: pw, h: ph, x0, y0, base, stride, sh, sv, uv: 4096 }); return 0; }
        const marks = p === hi?.plane, luma = p === P_IMG1 && peak ? new Uint8Array(pw * ph) : null;
        imgRows(v.bus, { base, stride, w: pw, sh, sv, uv: 4096 }, 0, ph, (j, row) => {
          const y = y0 + j, at = y * vw + x0;
          out.set(row, at);
          if (luma) luma.set(row, j * pw);                              // (each word's low byte, Y)
          if (marks && y >= hi.y0 && y < hi.y1) hilightRow2(hi, out.subarray(at, at + pw), Math.max(0, hi.x0 - x0), Math.min(pw, hi.x1 - x0));
        });                                            // (marked in the output: imgRows takes its row again)
        if (luma) peakPlane(peak, { x0, y0, w: pw, h: ph }, luma, out, vw);
        return 0;
      }
      const perPixel = (ctl & 0x1000) !== 0;
      // the source columns and rows the steps reach, a second tap's included (all of them at 1:1)
      const scale = (sh !== 4096 || sv !== 4096) && perPixel && (optIns(v, c) & A_IMGSCALE_BIT) !== 0;     // A-IMGARGB-2
      const cols = (scale ? lastTap(pw, sh, 4096) : Math.ceil((pw - 1) * sh / 4096)) + 1;
      const rows = (scale ? lastTap(ph, sv, 4096) : Math.ceil((ph - 1) * sv / 4096)) + 1;
      if (!stride || stride < 4 * cols || !v.bus.span(base, (rows - 1) * stride + 4 * cols)) {
        cerror(E.DMA_RANGE, R.DMA9 + 4 * p, base, stride, p, 0); return E.DMA_RANGE;
      }
      if (scale) {
        const pl = { base, stride, w: pw, h: ph, sh, sv, uv: 4096 };
        if (!argbRows(v.bus, pl, (j, mix) => argbRow(mix, pw, true, out, (y0 + j) * vw + x0))) return PLANE_CLEAR;
        hdr[HDR.ASSUMED] |= A_IMGSCALE_BIT;
        v.dset(D.ARGB_SCALED, v.dget(D.ARGB_SCALED) + 1);
        v.dset(info, 0x100);
        [x0, y0, pw, ph, base, stride, 0].forEach((x, i) => v.dset(info + 4 + 4 * i, x));
        return 0;
      }
      if (sh !== 4096 || sv !== 4096) {
        if (!perPixel) { cerror(E.RSZ_UNMODELLED, R.RSZ[p], rsz, p, 0, 0); return E.RSZ_UNMODELLED; }
        const row = new Uint8Array(4 * cols);
        for (let j = 0; j < rows; j++) {
          v.bus.read((base + j * stride) >>> 0, row, 0, row.length);
          for (let i = 0; i < row.length; i += 4) {
            if (row[i]) { cerror(E.RSZ_UNMODELLED, R.RSZ[p], rsz, p, row[i], j); return E.RSZ_UNMODELLED; }
          }
        }
        return PLANE_CLEAR;
      }
      v.dset(info, 0x100);
      [x0, y0, pw, ph, base, stride, 0].forEach((x, i) => v.dset(info + 4 + 4 * i, x));
      const row = new Uint8Array(4 * pw);
      for (let j = 0; j < ph; j++) {
        v.bus.read((base + j * stride) >>> 0, row, 0, 4 * pw);
        argbRow(row, pw, perPixel, out, (y0 + j) * vw + x0);
      }
      return 0;
    };
    for (let n = 0; n < PLANES; n++) {
      const p = order[n], info = D.PLANE + 32 * p;
      if (!(dmaen & (0x20 >>> p)) || !(view & (1 << p))) continue;
      if (p < P_OSD1) {                                                 // IMG planes (drawImg2)
        const code = drawImg2(p, info);
        if (code === PLANE_CLEAR) v.dset(info, code);
        else if (code) { v.dset(info, code); hdr[HDR.SKIPPED] |= 1 << p; } else hdr[HDR.DRAWN] |= 1 << p;
        continue;
      }
      const q = p - P_OSD1, P = K.palette(q);
      let base, ld, w1, w2, w3, planc, rsz, sel = 0;
      if ((base = need(R.DMA12 + 4 * q)) === null || (ld = need(R.DMA18 + 4 * q)) === null || (w1 = need(R.AREA10 + 12 * q)) === null ||
          (w2 = need(R.AREA10 + 12 * q + 4)) === null || (w3 = need(R.AREA10 + 12 * q + 8)) === null ||
          (planc = LEVELS ? need(R.OSD7 + 4 * q) : FULL_LEVEL) === null || (rsz = need(R.RSZ[p])) === null || (P.sel !== null && (sel = need(P.sel)) === null)) {
        v.dset(info, E.UNWRITTEN); hdr[HDR.SKIPPED] |= 1 << p; continue;
      }
      const xs = w1 >>> 16, ys = w2 >>> 16, pw = w1 & 0xFFFF, ph = w3 & 0xFFFF, stride = ld * 64;
      if (xs < ox || ys < oy || !pw || !ph || xs - ox + pw > vw || ys - oy + ph > vh || (w2 & 0xFFFF) !== ys) {
        cerror(E.WINDOW, R.AREA10 + 12 * q, w1, w2, w3, 0); v.dset(info, E.WINDOW); hdr[HDR.SKIPPED] |= 1 << p; continue;
      }
      if (planc === 0) { v.noteRecord(NOTE.PLANC_ZERO, c, R.OSD7 + 4 * q, p); v.dset(info, 0x101); continue; }
      if (planc & ~LEVEL_BITS) {
        cerror(E.PLANC_UNOBSERVED, R.OSD7 + 4 * q, planc, p, 0, 0); v.dset(info, E.PLANC_UNOBSERVED); hdr[HDR.SKIPPED] |= 1 << p; continue;
      }
      if (!LEVELS || planc !== FULL_LEVEL) { hdr[HDR.ASSUMED] |= 1 << p; v.noteRecord(NOTE.ASSUMED, c, R.OSD7 + 4 * q, p); }
      let sh = 4096, sv = 4096;
      if (rsz) {
        const zero = K.rszZero.find((k) => R.RSZ[p] + k !== R.RSZ[p + 1] && mw(R.RSZ[p] + k) && m[(R.RSZ[p] + k) / 4]);
        if ((rsz & ~0x11) || zero !== undefined) {
          cerror(E.RSZ_UNMODELLED, R.RSZ[p] + (zero ?? 0), zero === undefined ? rsz : m[(R.RSZ[p] + zero) / 4], p, 0, 0); v.dset(info, E.RSZ_UNMODELLED); hdr[HDR.SKIPPED] |= 1 << p; continue;
        }
        if ((rsz & 1 && (sh = need(R.RSZ[p] + 4)) === null) || (rsz & 0x10 && (sv = need(R.RSZ[p] + 12)) === null)) {
          v.dset(info, E.UNWRITTEN); hdr[HDR.SKIPPED] |= 1 << p; continue;
        }
        if (!sh || !sv || ((sh | sv) >>> 16)) { cerror(E.RSZ_UNMODELLED, R.RSZ[p], sh, sv, p, 0); v.dset(info, E.RSZ_UNMODELLED); hdr[HDR.SKIPPED] |= 1 << p; continue; }
      }
      if (sel & ~P.bit) { cerror(E.OSDCP2_FIELD, P.sel, sel, p, 0, 0); v.dset(info, E.OSDCP2_FIELD); hdr[HDR.SKIPPED] |= 1 << p; continue; }
      const sw = osdCol(pw - 1, sh) + 1, lastRow = Math.floor((ph - 1) * sv / 4096);
      if (!stride || !v.bus.span(base, lastRow * stride + sw)) { cerror(E.DMA_RANGE, R.DMA12 + 4 * q, base, stride, p, 0); v.dset(info, E.DMA_RANGE); hdr[HDR.SKIPPED] |= 1 << p; continue; }
      // the shown bank: its first word's index in the channel's storage and in its palette flags
      const bankOff = P.banks[sel & P.bit ? 1 : 0], first = (bankOff - STORE_BASE) / 4;
      const x0 = xs - ox, y0 = ys - oy, pal = ch.store, pf = v.palFlags(c) + first;
      v.dset(info, 0x100);
      [x0, y0, pw, ph, base, stride, BOARD.vsc.base + BOARD.vsc.stride * c + bankOff].forEach((x, i) => v.dset(info + 4 + 4 * i, x));
      // A-EVFLEVEL-2: the bank's words at the plane's level (the tra byte stays)
      const levelOn = planc !== FULL_LEVEL && (v.dbg[chanDbg(c, CH.ASSUME)] & A_EVFLEVEL_BIT) !== 0, dim = levelOn && planc < FULL_LEVEL;
      if (levelOn) levelPlanes += 1;
      const words = new Uint32Array(256), cls = new Uint8Array(256), entry = (x) => (P.mask !== null ? x & P.mask : x);
      for (let x = 0; x < 256; x++) {
        if (entry(x) >= P.entries) { cls[x] = OSD.OUTSIDE; continue; }
        const written = v.dbg[pf + entry(x)];                              // (nothing written yet: no storage either)
        if (written) words[x] = dim ? evfLevelWord(pal[first + entry(x)], planc >> 1) : pal[first + entry(x)];
        cls[x] = osdClass(words[x], written);                              // (bits above tra: refused as on E143)
      }
      const { count, first: at } = drawOsdPlane(v.bus, out, vw, { w: pw, h: ph, x0, y0, base, stride, sh, sv, uv: 4096 }, words, cls);
      const unwritten = count[OSD.UNWRITTEN], outside = count[OSD.OUTSIDE], field = count[OSD.FIELD];
      if (unwritten) { cerror(E.PAL_UNWRITTEN, bankOff, unwritten, p, entry(at[OSD.UNWRITTEN]), 0); palUnwritten = (palUnwritten + unwritten) >>> 0; }
      if (outside) cerror(E.PAL_FIELD, bankOff, outside, p, at[OSD.OUTSIDE], 0);
      if (field) cerror(E.PAL_FIELD, bankOff, field, p, pal[first + entry(at[OSD.FIELD])], 0);
      hdr[HDR.DRAWN] |= 1 << p;
    }
    // A-EVFLEVEL-2: the composites that drew a plane at another level than full (the player's list)
    if (levelPlanes) v.dset(D.LEVEL_ASSUMED, v.dget(D.LEVEL_ASSUMED) + 1);
  }
  hdr[HDR.ERRORS] = errors;
  hdr[HDR.PAL_UNWRITTEN] = palUnwritten;
  hdr[HDR.STATUS] = status;
  for (let i = 0; i < 16; i++) v.dset(D.HDR + 4 * i, hdr[i]);
  v.dset(chanDbg(c, CH.COMPOSE), status ? status : (errors ? 0x200 | errors : 0x100));
  return status;
}
