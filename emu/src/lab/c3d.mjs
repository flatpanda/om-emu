// S-C3D: Color Creator stand-in for bodies whose C3D module queue (apiQueues().C3D, e.g. E118 0xA2) is answered by
// S-MODACK without running CPU 1's SMAPH-H / K3000 GPU tasks.
//
// E118's GUI sends synchronous requests to the C3D queue via 0x602d5d14:
//   cmd 5 (C3D_CMD_START):  a0+0 = display buffer (256 x 256 32-bit R8G8B8a8, IMG2), a0+4 = back buffer
//   cmd 6 (C3D_CMD_UPDATE): a0+0 = (sat << 16) | hue, where hue is 0..29 (30 hue steps) and sat is 0..8 (4 = +/-0)
//   cmd 7 (C3D_CMD_END):    a0 = 0
//
// Each cmd 6 renders a 256 x 256 colour wheel with the selected hue/saturation marker into the IMG2 buffer in the
// firmware's little-endian [A, B, G, R] byte layout expected by src/dev/vsccompose2.mjs drawImg2.
//
// Evidence: the three commands' layout is X on E118 (a start, then an update at each dial step, in the Color
// Creator session of flatpanda/om-emu#17). The stand-in is set up on every body with a C3D queue; that another
// body's commands 5..7 mean the same is I. The wheel's colours and geometry are the lab's own, not the firmware's
// OpenVG drawing (I: close to the camera's screen by eye, not by pixel).
//
// S-C3DREQ: the same queue on the OM-1's board (VSC kind 1: E143, E146, E147), whose requests S-MODACK answers with
// nothing drawn. The commands are 0 START, 1 UPDATE and 2 END (3 UPDATE_POST, 4 END_POST), a request's first word
// points at {kind u8, .., the parameter's address at +4}, and the kinds are the firmware's own list of draw kinds
// (C3D_KINDS; D: c3d_debug.c's two name tables, X: the function key of Live GND sends START, UPDATE and END of kind
// 9, docs/hle-gaps/4.2.md 4.2.14). The GUI shows the buffer as IMG2 (A-IMGARGB-1, src/dev/vsccompose.mjs) and the
// lab leaves it as the session has it: nothing writes it, and its bytes read 0 (X), transparent, the live view under
// it.
import { BOARD } from '../fw/board.mjs';

export const C3D_KINDS = ['PART_COLOR', 'COLOR_CREATOR', 'COLOR_CREATOR2', 'MONOCHROME_CREATOR', 'SHADING_CONTROL',
  'ART_FILTER', 'TOUGH_GEAR', 'SCN_TOP', 'SELECT_SHOOTING', 'LIVE_GND', 'PROFILE_SELECT'];
const START = 0;

const W = 256, H = 256, CX = 128, CY = 128;
const R_IN = 60, R_OUT = 112;
const HUES = 30, SAT_STEPS = 8, SAT_MID = 4;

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

// Render the 256 x 256 Color Creator wheel for (hue 0..29, sat 0..8) into a Uint8Array ([A, B, G, R] per pixel).
export function renderColorCreatorWheel(hue, sat) {
  const px = new Uint8Array(W * H * 4);
  const hIdx = ((hue % HUES) + HUES) % HUES;
  const sIdx = Math.max(0, Math.min(SAT_STEPS, sat | 0));
  // Selected marker centre: hue 0 at top (-90 deg), clockwise; sat 0..8 mapped across [R_IN+8, R_OUT-8]
  const selAngle = (-Math.PI / 2) + (hIdx * 2 * Math.PI) / HUES;
  const selR = R_IN + 8 + ((R_OUT - R_IN - 16) * sIdx) / SAT_STEPS;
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
          const [sr, sg, sb] = hsvToRgb((hIdx * 360) / HUES, 0.4 + 0.6 * (sIdx / SAT_STEPS), 0.95);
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
      const isSelected = sector === hIdx;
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
  constructor(sim) {
    this.sim = sim;
    this.buf = 0;
    this.backBuf = 0;
    this.draws = 0;
    this.last = null;
    this.undrawn = [];               // S-C3DREQ: the kinds started, by name, each once
  }

  // S-C3DREQ: a request's draw kind by name where it is a START on the OM-1's board, else null
  started(cmd, a0) {
    if (BOARD.vsc.kind !== 1 || cmd !== START || !a0) return null;
    const kind = this.sim.read(this.sim.u32(a0 >>> 0) >>> 0, 1)[0], name = C3D_KINDS[kind] ?? `kind ${kind}`;
    if (!this.undrawn.includes(name)) this.undrawn.push(name);
    return name;
  }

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
