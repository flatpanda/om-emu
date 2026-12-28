// S-C3D: Color Creator stand-in for bodies whose C3D module queue (apiQueues().C3D, e.g. E118 0xA2) is answered by
// S-MODACK without running CPU 1's SMAPH-H / K3000 GPU tasks.
//
// E118's GUI sends synchronous requests to the C3D queue via 0x602d5d14:
//   cmd 5 (C3D_CMD_START):  a0+0 = display buffer (256 x 256 32-bit R8G8B8a8, IMG2), a0+4 = back buffer
//   cmd 6 (C3D_CMD_UPDATE): a0+0 = (sat << 16) | hue, where hue is 0..29 (30 hue steps) and sat is 0..7 (4 = +/-0):
//     E118's own drawing makes eight places a hue and takes the marker's from them by sat (D; the instructions are at
//     test/test_c3d.mjs c3dDrawUnits)
//   cmd 7 (C3D_CMD_END):    a0 = 0
//
// Each cmd 6 renders a 256 x 256 colour wheel with the selected hue/saturation marker into the IMG2 buffer in the
// firmware's little-endian [A, B, G, R] byte layout expected by src/dev/vsccompose2.mjs drawImg2.
//
// Evidence: the three commands' layout is X on E118 (a start, then an update at each dial step, in the Color
// Creator session of flatpanda/om-emu#17) and on E125 (the same by the same keys, test/test_evfselect.mjs --creator).
// The stand-in is set up on every body with a C3D queue; that another body's commands 5..7 mean the same is I. The
// wheel's colours and geometry are the lab's own, not the firmware's OpenVG drawing (I: close to the camera's screen by
// eye, not by pixel).
//
// S-C3DREQ: the same queue on the older boards (VSC kinds 2 and 3), whose requests S-MODACK answers with nothing drawn,
// in one of two forms, by the build's C3D task (docs/hle-gaps/4.2.md 4.2.17). Five commands a kind, 5 kind + 0 START,
// + 1 UPDATE, + 2 END, + 3 UPDATE_POST, + 4 none: the task's jump table (E125 0x50c8d211, to command 28; E130
// 0x50ba12cd, to 48) or its compares (E118 0x50ae7990, to 8), D; X: E125's ART selection sends 25, 26 and 27, E118's
// Color Creator 5, 6 and 7. Where the table goes to 48 the commands from 45 are START .. for any kind, the kind in the
// request as on the OM-1, whose first word points at {kind u8, .., the parameter's address at +4} (E130 0x50ba1781, D;
// X: 5 ART, 7 SCN, 8 the ADV and Movie selections). A kind-2 board without the table has the OM-1's commands, 0 START, 1
// UPDATE and 2 END, by the task's compares (E134 0x50ca0e9b, E140 0x50c312bf, E142 0x50c33153, E145 0x50b6c97b, D) and by
// what the GUI sends (E140, E144, X; E139's, E144's and E148's task was not found by either form). The kinds are the
// firmware's own list of draw kinds (C3D_KINDS; D: c3d_debug.c's two name tables; E140, E142, E145, E133, E134 and E137
// hold its names, D), but for E142's ninth, PROFILE_SELECT.
// A START's parameter begins with the addresses of two buffers, one after the other, the first of them the plane the GUI
// shows (X: ART and SCN on E125, E130, E140 and E144, the ADV and Movie selections on E130 and E140; E143's kinds 5 and
// 9 the same). The still pipe uses the same memory, and after a picture it held that picture's bytes (X, E125, E140 and
// E144). The stand-in clears both at a START, as the drawing it replaces begins (D on the OM-1's board, I here).
// The OM-1's board (VSC kind 1: E143, E146, E147) runs the module's task itself, src/lab/c3dtask.mjs; this file gives it
// the names of the draw kinds.
import { BOARD } from '../fw/board.mjs';

export const C3D_KINDS = ['PART_COLOR', 'COLOR_CREATOR', 'COLOR_CREATOR2', 'MONOCHROME_CREATOR', 'SHADING_CONTROL',
  'ART_FILTER', 'TOUGH_GEAR', 'SCN_TOP', 'SELECT_SHOOTING', 'LIVE_GND', 'PROFILE_SELECT'];
const BUFFER_MOST = 4 << 20;                 // (the largest plane seen is 900 x 600 of 4 bytes)
const START = 0, PER_KIND = 5, BY_REQUEST = 45, COLOR_CREATOR = 1;

// The last command of the C3D task's jump table in a run-time image at base (28 or 48, see the head), or null where the
// task has none: `cmp N,d0; bls; jmp; asl2 d0; mov TABLE,a0; mov (d0,a0),a0; jmp (a0)` with every fifth entry, the
// command no kind has, the same target. Refuses on two places
export function c3dTableEnd(image, base) {
  const dv = new DataView(image.buffer, image.byteOffset, image.byteLength), found = [];
  const is = (o, ...b) => b.every((x, k) => x === null || image[o + k] === x);
  for (let i = image.indexOf(0xDC); i >= 0 && i + 10 <= image.length; i = image.indexOf(0xDC, i + 1)) {
    if (i < 9 || !is(i - 9, 0xA0, null, 0xC7, 0x05, 0xCC, null, null, 0x54, 0xFC)) continue;
    if (!is(i + 5, 0xF3, 0x80, 0xF0, 0xF4)) continue;
    const n = image[i - 8], t = dv.getUint32(i + 1, true) - base;
    if (n < 2 * PER_KIND || n % PER_KIND !== 3 || t < 0 || t + 4 * (n + 1) > image.length) continue;
    const entry = (k) => dv.getUint32(t + 4 * k, true), none = entry(4);
    let same = true;
    for (let k = 0; k <= n; k++) if ((entry(k) === none) !== (k % PER_KIND === 4)) same = false;
    if (same) found.push(n);
  }
  if (found.length > 1) throw new Error(`C3D: ${found.length} jump tables of five commands a kind in the image`);
  return found[0] ?? null;
}

// S-C3DREQ: the two buffers a START's parameter names, cleared. Returns how many of their bytes were not 0, or null where
// the parameter does not begin with two buffers in a row: then nothing is written
export function clearStart(sim, param) {
  const [front, back] = param ? [0, 4].map((o) => sim.u32(param + o) >>> 0) : [0, 0];
  if (!front || back <= front || back - front > BUFFER_MOST) return null;
  let held = 0;
  for (const x of sim.read(front, 2 * (back - front))) if (x) held++;
  if (held) sim.write(front, new Uint8Array(2 * (back - front)));
  return held;
}

const W = 256, H = 256, CX = 128, CY = 128;
const R_IN = 60, R_OUT = 112;
const HUES = 30, VIVIDS = 8;

function hsvToRgb(hDeg, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((hDeg / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (hDeg < 60) { r = c; g = x; }
  else if (hDeg < 120) { r = x; g = c; }
  else if (hDeg < 180) { g = c; b = x; }
  else if (hDeg < 240) { g = x; b = c; }
  else if (hDeg < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

// Render the 256 x 256 Color Creator wheel for (hue 0..29, sat 0..7) into a Uint8Array ([A, B, G, R] per pixel).
export function renderColorCreatorWheel(hue, sat) {
  const px = new Uint8Array(W * H * 4);
  // Selected marker centre: hue 0 at top (-90 deg), clockwise; sat 0..7 mapped across [R_IN+8, R_OUT-8]
  const selAngle = (-Math.PI / 2) + (hue * 2 * Math.PI) / HUES;
  const selR = R_IN + 8 + ((R_OUT - R_IN - 16) * sat) / (VIVIDS - 1);
  const mx = CX + selR * Math.cos(selAngle);
  const my = CY + selR * Math.sin(selAngle);

  for (let y = 0; y < H; y++) {
    const dy = y - CY;
    for (let x = 0; x < W; x++) {
      const dx = x - CX;
      const dist = Math.hypot(dx, dy);
      const off = (y * W + x) * 4;

      // Selection crosshair dot
      const md = Math.hypot(x - mx, y - my);
      if (md <= 7.5) {
        if (md <= 4.5) {
          const [sr, sg, sb] = hsvToRgb((hue * 360) / HUES, 0.4 + 0.6 * (sat / (VIVIDS - 1)), 0.95);
          px[off] = 255; px[off + 1] = sb; px[off + 2] = sg; px[off + 3] = sr;
        } else if (md <= 6.5) {
          px[off] = 255; px[off + 1] = 255; px[off + 2] = 255; px[off + 3] = 255;
        } else {
          px[off] = 255; px[off + 1] = 0; px[off + 2] = 0; px[off + 3] = 0;
        }
        continue;
      }

      if (dist < R_IN - 1 || dist > R_OUT + 1) continue;

      // Soft 1 px anti-aliased ring edges
      const edgeIn = clamp01(dist - (R_IN - 1));
      const edgeOut = clamp01((R_OUT + 1) - dist);
      const alpha = Math.round(235 * Math.min(edgeIn, edgeOut));
      if (!alpha) continue;

      // Angle clockwise from 12 o'clock (0..360 deg), quantised to 30 sectors
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;
      const sector = Math.floor((deg * HUES) / 360) % HUES;
      const sectorDeg = (sector * 360) / HUES;
      const radialT = clamp01((dist - R_IN) / (R_OUT - R_IN));
      // Inner edge slightly muted, outer edge vivid; highlight the active sector
      const isSelected = sector === hue;
      const s = 0.55 + 0.45 * radialT;
      const v = isSelected ? 1.0 : 0.78 + 0.14 * radialT;
      const [r, g, b] = hsvToRgb(sectorDeg, s, v);

      px[off] = alpha;
      px[off + 1] = b;
      px[off + 2] = g;
      px[off + 3] = r;
    }
  }
  return px;
}

export class C3dStandIn {
  // image, base: the run-time image and its address, read at the first request on a kind-2 VSC's board
  constructor(sim, image = null, base = 0) {
    this.sim = sim;
    this.image = image; this.base = base;
    this.tableEnd = undefined;
    this.buf = 0;
    this.backBuf = 0;
    this.draws = 0;
    this.last = null;
    this.undrawn = [];               // S-C3DREQ: the kinds started, by name, each once
    this.held = null;                // and the bytes the last one's buffers held (clearStart)
  }

  // S-C3DREQ: a request's draw kind by name where it is a START the lab does not draw, else null
  started(cmd, a0) {
    if (!a0) return null;
    let kind = null;
    if (BOARD.vsc.kind === 2 && this.tableEnd === undefined) this.tableEnd = this.image ? c3dTableEnd(this.image, this.base) : null;
    let param = a0 >>> 0;
    const perKind = BOARD.vsc.kind === 3 || (BOARD.vsc.kind === 2 && this.tableEnd !== null);
    if (perKind && cmd < BY_REQUEST) {
      if (cmd % PER_KIND !== START || cmd === PER_KIND * COLOR_CREATOR) return null;   // (S-C3D draws that one)
      kind = cmd / PER_KIND;
    } else if (cmd === (perKind ? BY_REQUEST : START)) {
      const request = this.sim.u32(a0 >>> 0) >>> 0;
      kind = this.sim.read(request, 1)[0]; param = this.sim.u32(request + 4) >>> 0;
    } else return null;
    this.held = clearStart(this.sim, param);
    const name = (kind === 9 ? 'PROFILE_SELECT' : C3D_KINDS[kind]) ?? `kind ${kind}`;
    this.missing(name);
    return name;
  }
  missing(name) { if (!this.undrawn.includes(name)) this.undrawn.push(name); }

  // Handle a synchronous send to the C3D module queue (cmd 5 = start, cmd 6 = update, cmd 7 = end).
  sync(cmd, a0) {
    if (cmd === 5 && a0) {
      this.buf = this.sim.u32(a0 >>> 0) >>> 0;
      this.backBuf = this.sim.u32((a0 + 4) >>> 0) >>> 0;
      return true;
    }
    if (cmd === 6 && a0 && this.buf) {
      const w0 = this.sim.u32(a0 >>> 0) >>> 0;
      const hue = w0 & 0xFFFF;
      const sat = (w0 >>> 16) & 0xFFFF;
      // (values the drawing has no place for: not drawn, and said, as c3ddraw.mjs does on the OM-1's board)
      if (hue >= HUES || sat >= VIVIDS) { this.missing(`COLOR_CREATOR {${hue}, ${sat}}`); return false; }
      const px = renderColorCreatorWheel(hue, sat);
      this.sim.write(this.buf, px);
      this.draws += 1;
      this.last = { hue, sat, buf: this.buf };
      return true;
    }
    if (cmd === 7) {
      this.buf = 0;
      this.backBuf = 0;
      return true;
    }
    return false;
  }
}
