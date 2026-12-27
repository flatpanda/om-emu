// S-QRPAGE: the page with the QR code of Device Connection's setup under control camapp 1 and 2 (E137 to E148;
// docs/hle-gaps/4.10.md 4.10.17). The GUI draws the page's texts itself and asks the shooting component for what lies under
// them: a background draw (facts-ui.mjs backgroundSync) whose arguments name a ROM picture and, by a word of 1, the
// code in a rectangle. S-TRAACK answers the request and no component runs, so the lab paints both, in the plane that holds
// the live view:
//   the code     the firmware's own: its text (the SSID, the password, the Bluetooth name and the passcode, from the
//                application's getters) and its modules are made by the functions the component calls (facts-ui.mjs
//                pairingCode), with a module's size and the place of the component's painter: the middle of the rectangle.
//                Black on white, as the renderer's library writes it (0x8000 and 0x80ff; D)
//   the picture  E143's, as its native component shows it (X, control camapp 3: picture 579 of 800 x 600 on 900 x 600):
//                white from line 62 to 537, black above and Y 28 below, at the same part of the height on every display.
//                Assumed for the other bodies, whose ROM pictures are in blocks the lab does not read
import { pack } from '../util/bytes.mjs';

// the request's arguments from their start: the word that asks for the code, the display's far corner, the rectangle's
// near and far corners, and the number of the set of Wi-Fi's name and password (X, E143, E144 and E148)
const ASKED = 16, SCREEN = 56, NEAR = 64, FAR = 88, SET = 96;
const WHITE = [62 / 600, 538 / 600], LUMA = { above: 0, white: 255, below: 28, black: 0 }, NEUTRAL = 128;
const LIMIT = 50000000, WORK = 16384, PASSCODE_END = 9, NAME_END = 6;

// what a background draw asks: null, or {set, screen: [w, h], rect: [x, y, w, h]}, in the display's pixels
export function qrAsked(u32, args) {
  if (u32(args + ASKED) !== 1) return null;
  const at = (o) => [u32(args + o) >>> 0, u32(args + o + 4) >>> 0], [sx, sy] = at(SCREEN), [x0, y0] = at(NEAR), [x1, y1] = at(FAR);
  return { set: u32(args + SET) & 0xFFFF, screen: [sx + 1, sy + 1], rect: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] };
}

// the code by the firmware's functions (q: pairingCode): {text, side, modules: a byte a module, 0 white}, or {why} where
// one of them refuses, with which the component's painter draws none (D)
export function qrCode(lab, q, set) {
  const call = (at, regs) => lab.call(at, regs, null, null, LIMIT).d0 >>> 0;
  const made = new Uint8Array(q.sizes.made), text = lab.alloc(new Uint8Array(q.sizes.text));
  const until0 = (at, n) => { const b = lab.sim.read(at, n), end = b.indexOf(0); return b.slice(0, end < 0 ? n : end); };
  for (const [name, at, size, regs, end] of [['ssid', 0, 34, { d0: set }], ['password', q.at.password, q.sizes.password, { d0: set }],
    ['passcode', q.at.passcode, 24, {}, PASSCODE_END], ['name', q.at.name, 9, {}, NAME_END]]) {
    const to = lab.alloc(new Uint8Array(size)), failed = call(q[name], { a0: to, ...regs }) & 0xFFFF;
    if (failed) return { why: `the ${name}'s getter answers ${failed}` };
    made.set(until0(to, Math.min(size, end ?? size)), at);
  }
  if (q.encryption) made[q.encryption.at] = call(q.encryption.get, { d0: q.encryption.prop }) === 1 ? 2 : 4;
  const failed = call(q.text, { a0: text, a1: lab.alloc(made) }) & 0xFFFF;
  if (failed) return { why: `the text's function answers ${failed}` };
  const chars = until0(text, q.sizes.text), work = lab.alloc(new Uint8Array(WORK), 64), [first, version, third, level] = q.words;
  const job = lab.alloc(Uint8Array.from(pack('<8I', first, version, level, third, chars.length, text, 0, work)));
  const refused = call(q.modules, { a0: job }) | 0, side = lab.sim.u32(job + 24);
  if (refused < 0 || !(side >= 21 && side * side <= WORK)) return { why: `the modules' function answers ${refused}, ${side} modules on a side` };
  return { text: String.fromCharCode(...chars), side, modules: lab.sim.read(work, side * side) };
}

// the page's lines (YC422) on a display of w x h: asked: qrAsked's, code: qrCode's (none: the picture alone), q:
// pairingCode's, pixel: a pixel's width by its height
export function qrPage([w, h], asked, code, q, pixel = 1) {
  const [sw, sh] = asked.screen, [rx, ry, rw, rh] = asked.rect, fx = w / sw, fy = h / sh, [top, end] = WHITE.map((v) => Math.round(v * h));
  const line = (luma) => { const r = new Uint8Array(2 * w).fill(luma); for (let x = 1; x < r.length; x += 2) r[x] = NEUTRAL; return r; };
  const rows = Array.from({ length: h }, (_, y) => line(y < top ? LUMA.above : y < end ? LUMA.white : LUMA.below));
  if (!code?.modules) return rows;
  const size = code.side * q.words[4] / q.scale, cw = Math.round(size * fy / pixel), ch = Math.round(size * fy);
  const x0 = Math.round((rx + rw / 2) * fx - cw / 2), y0 = Math.round((ry + rh / 2) * fy - ch / 2);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const m = code.modules[Math.floor(y * code.side / ch) * code.side + Math.floor(x * code.side / cw)];
    if (rows[y0 + y] && x0 + x >= 0 && x0 + x < w) rows[y0 + y][2 * (x0 + x)] = m ? LUMA.black : LUMA.white;
  }
  return rows;
}
