// S-C3DDRAW: the pictures C3D_EXE draws with OpenVG on the camera's GPU, drawn by a small painter of the lab's from the
// firmware's own formulas and sprites (docs/hle-gaps/4.2.md 4.2.19, 4.2.28; src/lab/c3dtask.mjs calls it at each
// drawing). Pure functions of the request's parameter, the layer's size and a reader of the firmware's sprite tables
// and atlases; no table or picture of the firmware is kept here.
//   A surface holds 4 bytes a pixel, alpha, B, G, R, not premultiplied (X: the atlases'; I: the buffer's, by the
// library's default). Coordinates are OpenVG's: the origin at the lower left, pixel centres at one half, and memory row
// 0 the top row (I). A sprite's atlas has its rows bottom first (X), so its first row is drawn lowest. Drawing is
// source-over. A stroke's edge is the pixel's distance from it, a line 1 pixel wide unless the firmware sets a width
// (I: OpenVG's default; how the GPU smooths an edge is ?). A polygon and the strokes along its sides are covered by 4 x 4
// samples a pixel instead (Shape; I, the grid A-C3D-SAMPLE has for the older boards' core).
import { u16, u32 } from '../util/bytes.mjs';

export class Surface {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Uint8Array(4 * w * h); }
  // one pixel of the colour [r, g, b] (0..255) at alpha a (0..1) over what is there
  blend(x, y, r, g, b, a) {
    if (!(a > 0) || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = 4 * ((this.h - 1 - y) * this.w + x), px = this.px, under = px[o] / 255 * (1 - a), all = a + under;
    const mix = (c, d) => Math.round((c * a + d * under) / all);
    px[o + 1] = mix(b, px[o + 1]); px[o + 2] = mix(g, px[o + 2]); px[o + 3] = mix(r, px[o + 3]); px[o] = Math.round(255 * all);
  }
  // a sprite {w, h, at(x, y): the pixel's offset in bytes, bytes} with its lower left corner at (x, y)
  sprite(s, x, y) {
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const o = s.at(i, j), b = s.bytes;
      this.blend(x + i, y + j, b[o + 3], b[o + 2], b[o + 1], b[o] / 255);
    }
  }
  // a stroke of the given width along the points where distance(x, y) is 0
  stroke(distance, width, [r, g, b]) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const a = 0.5 + width / 2 - Math.abs(distance(x + 0.5, y + 0.5));
      if (a > 0) this.blend(x, y, r, g, b, Math.min(1, a));
    }
  }
  // a Shape of this surface's size in one colour and alpha
  paint(shape, [r, g, b], alpha) {
    for (let k = 0; k < shape.bits.length; k++) {
      let n = 0;
      for (let v = shape.bits[k]; v; v &= v - 1) n++;
      if (n) this.blend(k % this.w, Math.floor(k / this.w), r, g, b, alpha * n / 16);
    }
  }
}

// What a drawing covers of w x h pixels: per pixel, row 0 the lowest, a bit for each of its 4 x 4 sample centres inside
// one of the polygons added, so that where two of them meet nothing is laid twice
export class Shape {
  constructor(w, h) { this.w = w; this.h = h; this.bits = new Uint16Array(w * h); }
  // a polygon [[x, y], ..], closed, its inside by the even-odd rule
  add(points) {
    const ys = points.map(([, y]) => y), first = Math.max(0, Math.floor(4 * Math.min(...ys))), last = Math.min(4 * this.h, Math.ceil(4 * Math.max(...ys)));
    for (let j = first; j < last; j++) {
      const y = (j + 0.5) / 4, at = [];
      points.forEach(([x0, y0], k) => {
        const [x1, y1] = points[(k + 1) % points.length];
        if ((y0 <= y) !== (y1 <= y)) at.push(x0 + (y - y0) * (x1 - x0) / (y1 - y0));
      });
      at.sort((a, b) => a - b);
      for (let k = 0; k + 1 < at.length; k += 2) {
        const to = Math.min(4 * this.w, Math.ceil(4 * at[k + 1] - 0.5));
        for (let i = Math.max(0, Math.ceil(4 * at[k] - 0.5)); i < to; i++) this.bits[(j >> 2) * this.w + (i >> 2)] |= 1 << 4 * (j & 3) + (i & 3);
      }
    }
    return this;
  }
}
// The polygons a stroke of `width` along the open path of straight parts through `points` covers: a rectangle a part,
// ended square at its ends (butt), and at each point between two parts the corner outside them, to its tip where that is
// at most `limit` widths long (mitre), else cut off (bevel): OpenVG's defaults
export function strokeParts(points, width, limit = 4) {
  const parts = [], half = width / 2, way = points.slice(1).map(([x, y], k) => { const [dx, dy] = [x - points[k][0], y - points[k][1]], n = Math.hypot(dx, dy); return [dx / n, dy / n]; });
  way.forEach(([dx, dy], k) => {
    const [[x0, y0], [x1, y1]] = [points[k], points[k + 1]], a = -dy * half, b = dx * half;
    parts.push([[x0 + a, y0 + b], [x1 + a, y1 + b], [x1 - a, y1 - b], [x0 - a, y0 - b]]);
    if (!k) return;
    const [ex, ey] = way[k - 1], turn = ex * dy - ey * dx, straight = ex * dx + ey * dy;
    if (!turn) return;
    const side = turn > 0 ? -half : half, u = [-ey * side, ex * side], v = [-dy * side, dx * side], corner = [[x0, y0], [x0 + u[0], y0 + u[1]]];
    // the corner's length over the width is 1 / sin(half the angle between the parts)
    if (2 <= limit * limit * (1 + straight)) corner.push([x0 + (u[0] + v[0]) / (1 + straight), y0 + (u[1] + v[1]) / (1 + straight)]);
    parts.push([...corner, [x0 + v[0], y0 + v[1]]]);
  });
  return parts;
}

// The sprites of a build. tables: src/fw/facts.mjs c3dSprites; read(address, n): the image's bytes at a run-time address;
// record(atlas): the atlas's bytes (resource 0x8006, atlas), null where the host has them not
export class Sprites {
  constructor(tables, read, record) { this.t = tables; this.read = read; this.record = record; this.kept = new Map(); }
  // sprite id of a set: {atlas, x, y, w, h}, its rectangle in the atlas; null where the set has it not
  rect(set, id) {
    const { sets, count, rects } = this.t;
    if (set >= count) return null;
    const s = this.read(sets + 8 * set, 6), list = u32(s, 0), n = u16(s, 4), entries = this.read(list, 8 * n);
    for (let k = 0; k < n; k++) {
      if (u32(entries, 8 * k) !== id) continue;
      const v = u32(entries, 8 * k + 4), atlas = v >>> 16;
      const r = this.read(u32(this.read(rects + 8 * atlas, 4), 0) + 8 * (v & 0xFFFF), 8);
      return { atlas, x: u16(r, 0), y: u16(r, 2), w: u16(r, 4), h: u16(r, 6) };
    }
    return null;
  }
  // an atlas of the list a drawing loads: {w, h, bytes}, or null
  atlas(list, atlas) {
    const key = `${list}.${atlas}`;
    if (this.kept.has(key)) return this.kept.get(key);
    const { lists, listCount } = this.t;
    let out = null;
    if (list < listCount) {
      const s = this.read(lists + 8 * list, 6), n = u16(s, 4), rows = this.read(u32(s, 0), 6 * n);
      for (let k = 0; k < n && !out; k++) {
        if (u16(rows, 6 * k) !== atlas) continue;
        const w = u16(rows, 6 * k + 2), h = u16(rows, 6 * k + 4), bytes = this.record(atlas);
        if (bytes && bytes.length >= 4 * w * h) out = { w, h, bytes };
      }
    }
    this.kept.set(key, out);
    return out;
  }
  // Partial Color's marker by the hue
  hue(k) { return u16(this.read(this.t.hues + 2 * k, 2), 0); }
  // the sprite for Surface.sprite, or null
  get(set, id, list) {
    const r = this.rect(set, id), a = r && this.atlas(list, r.atlas);
    if (!a || r.x + r.w > a.w || r.y + r.h > a.h) return null;
    return { w: r.w, h: r.h, bytes: a.bytes, at: (i, j) => 4 * ((r.y + j) * a.w + r.x + i) };
  }
}

const WHITE = [255, 255, 255], GREY = [128, 128, 128], RAD = Math.PI / 180;

// LIVE_GND's place (D: E146 and E147, kind 9's drawing): the parameter {centre X s8, centre Y s8, angle u16 in degrees,
// mirror u8} on a layer of W x H pixels at the top of a surface `height` high. {x, y: the point the line goes through,
// turn: the line's turn from the vertical in degrees, sprite: the marker's lower left corner}
export function liveGndPlace(p, W, H, height) {
  const s8 = (v) => v << 24 >> 24, div = (a, b) => Math.trunc(a / b), mirror = p[4] === 1;
  const X = mirror ? -s8(p[0]) : s8(p[0]), Y = s8(p[1]), angle = mirror ? 360 - u16(p, 2) : u16(p, 2);
  const x = div(W * (X + 60), 120), y = height - H + 1 + div((H - 1) * (60 - Y), 120);
  return { x, y, turn: 90 - angle, sprite: [x - 20, y - 20] };
}
const GND_SET = 9, GND_LIST = 9, GND_MARKER = 349;
function liveGnd(surface, p, layer, sprites) {
  const marker = sprites.get(GND_SET, GND_MARKER, GND_LIST), { x, y, turn, sprite } = liveGndPlace(p, layer.w, layer.h, surface.h);
  if (!marker) return false;
  // a line of 1000 to each side of the point, more than the surface's diagonal from any point of it
  const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD);
  surface.stroke((px, py) => (px - x) * c + (py - y) * s, 1, WHITE);
  surface.sprite(marker, ...sprite);
  return true;
}

// A point at radius r on the spoke turned counter-clockwise by `degrees` from the top, about a centre (c, c), rounded as
// the firmware rounds (a half up; no point here is negative)
const spoke = (c, r, degrees) => [c - r * Math.sin(degrees * RAD), c + r * Math.cos(degrees * RAD)].map((v) => Math.floor(v + 0.5));

// COLOR_CREATOR (D: kind 1's drawing): the parameter {hue u16 0..29, vivid u16 0..7, 4 the GUI's 0} on
// 320 x 320: the wheel, the circle of the vivid (white at 4, else grey; none at 7), eight dots up the hue's spoke and the
// marker on it. creatorPlace: the marker's lower left corner
const CREATOR = { set: 1, list: 1, wheel: [326, 327], at: [4, 3], centre: 160, step: 20, dot: 329, marker: 328, hues: 30, vivids: 8 };
export function creatorPlace(hue, vivid) { return spoke(CREATOR.centre, CREATOR.step * vivid, -12 * hue).map((v) => v - 20); }
function colorCreator(surface, p, layer, sprites) {
  const C = CREATOR, hue = u16(p, 0), vivid = u16(p, 2), get = (id) => sprites.get(C.set, id, C.list);
  const wheel = get(C.wheel[hue ? 1 : 0]), dot = get(C.dot), marker = get(C.marker);
  if (!wheel || !dot || !marker || hue >= C.hues || vivid >= C.vivids) return false;
  surface.sprite(wheel, ...C.at);
  if (vivid < 7) surface.stroke((x, y) => Math.hypot(x - C.centre, y - C.centre) - (C.step * vivid + 1), 1, vivid === 4 ? WHITE : GREY);
  for (let k = 0; k < C.vivids; k++) { const [x, y] = spoke(C.centre, C.step * k, -12 * hue); surface.sprite(dot, x - 5, y - 11); }
  surface.sprite(marker, ...creatorPlace(hue, vivid));
  return true;
}
// PART_COLOR (D: kind 0's drawing): the parameter {hue u16 0..17} on 256 x 256: the wheel and the hue's
// own marker
const PART = { set: 0, list: 0, wheel: 330, at: [13, 11], centre: 128, radius: 95, hues: 18 };
export function partPlace(hue) { return spoke(PART.centre, PART.radius, -20 * hue).map((v) => v - 16); }
function partColor(surface, p, layer, sprites) {
  const hue = u16(p, 0), wheel = sprites.get(PART.set, PART.wheel, PART.list);
  const marker = hue < PART.hues ? sprites.get(PART.set, sprites.hue(hue), PART.list) : null;
  if (!wheel || !marker) return false;
  surface.sprite(wheel, ...PART.at);
  surface.sprite(marker, ...partPlace(hue));
  return true;
}

// PROFILE_SELECT (D: E147's kind 10, its addresses in docs/hle-gaps/4.2.md 4.2.28): the parameter {twelve bytes: a
// colour profile's saturations -5..+5 as 0..10, or monochrome's {level 0..3, filter 0..8}; the chosen hue 0..11, 255 for
// none; 1 colour, 2 monochrome; more the drawing does not read} on 928 x 600, of which the plane shows 900 columns on
// the monitor and the device kinds 4 and 5 and 800 on the others, the picture's middle (cx, 300) by the same question.
// On HDMI the middle and a factor on x go by the output's format: not drawn
const PROFILE = { hdmi: 9, wide: [0, 4, 5], cx: [614, 694], cy: 300, wheel: [156, 144], hues: 12, none: 255, colour: 1, mono: 2 };
const COLOUR = { set: 2, list: 11, wheel: 350, corner: 351, chosen: 363, dot: 375, steps: 11, inner: 30, step: Math.fround(11.4), fill: 0.5, line: { width: 2, rgb: [0, 0, 0], alpha: 0.8 }, idle: { width: 3, rgb: [229, 255, 0], alpha: 1 } };
const MONO = { set: 3, list: 12, wheel: [376, 377], ring: 378, filters: 9, marker: 387, markers: 10, radius: [0, 48, 94, 140], levels: { 1: GREY, 2: WHITE } };
// The point `up` above (cx, cy) in the plane turned clockwise by `degrees`, in the library's single precision
// (vgTranslate, vgRotate, vgTranslate) and rounded as the drawing rounds a positive number, a half up: at the settings'
// 0 the sines and cosines of 30 and 60 degrees put eight of the twelve corners on a half
const F = Math.fround, PI = F(Math.PI);
export function turnedPlace(cx, cy, up, degrees) {
  const a = F(F(-degrees * PI) / 180), to = (m, c) => { const v = F(F(m * up) + c), n = Math.trunc(v); return v - n >= 0.5 ? n + 1 : n; };
  return [to(-F(Math.sin(a)), cx), to(F(Math.cos(a)), cy)];
}
export const profileMiddle = (device) => PROFILE.cx[PROFILE.wide.includes(device) ? 1 : 0];
// the place of saturation v (0..10) on hue i's spoke
export const huePlace = (cx, i, v) => turnedPlace(cx, PROFILE.cy, F(F(v * COLOUR.step) + COLOUR.inner), 30 * i);
// a monochrome filter's marker: its lower left corner at the level's radius (94 for a level past the table)
export const filterPlace = (cx, level, filter) => turnedPlace(cx, PROFILE.cy, MONO.radius[level] ?? 94, 40 * filter).map((v) => v - 20);
function profileColour(surface, p, cx, sprites) {
  const C = COLOUR, get = (id) => sprites.get(C.set, id, C.list), vivid = [...p.subarray(0, PROFILE.hues)], hue = p[12], chosen = hue !== PROFILE.none;
  if (vivid.some((v) => v >= C.steps) || (chosen && hue >= PROFILE.hues)) return false;
  const wheel = get(C.wheel), dot = get(C.dot), corners = vivid.map((_, i) => get(C.corner + i)), marker = chosen ? get(C.chosen + hue) : wheel;
  if (![wheel, dot, marker, ...corners].every(Boolean)) return false;
  surface.sprite(wheel, cx - PROFILE.wheel[0], PROFILE.wheel[1]);
  // the profile: twelve corners and back to the first, filled, then stroked, the path not closed (D)
  const places = vivid.map((v, i) => huePlace(cx, i, v)), line = chosen ? C.line : C.idle, stroke = new Shape(surface.w, surface.h);
  surface.paint(new Shape(surface.w, surface.h).add(places), WHITE, C.fill);
  for (const part of strokeParts([...places, places[0]], line.width)) stroke.add(part);
  surface.paint(stroke, line.rgb, line.alpha);
  places.forEach(([x, y], i) => surface.sprite(corners[i], x - 10, y - 14));
  if (!chosen) return true;
  // the chosen hue's eleven steps and its marker (the firmware asks the library for these points along a line, D)
  for (let k = 0; k < C.steps; k++) { const [x, y] = huePlace(cx, hue, k); surface.sprite(dot, x - 5, y - 11); }
  surface.sprite(marker, places[hue][0] - 10, places[hue][1] - 14);
  return true;
}
function profileMono(surface, p, cx, sprites) {
  const M = MONO, [level, filter] = p, get = (id, list = M.list + filter) => sprites.get(M.set, id, list);
  if (filter >= M.filters) return false;
  const wheel = get(M.wheel[filter ? 1 : 0]), ring = get(M.ring + filter), marker = get(M.marker, M.markers), at = [cx - PROFILE.wheel[0], PROFILE.wheel[1]];
  if (!wheel || !ring || !marker) return false;
  surface.sprite(wheel, ...at);
  // the circle: one arc to 0.01 beside its start (D), drawn whole
  if (M.levels[level]) surface.stroke((x, y) => Math.hypot(x - cx, y - PROFILE.cy) - M.radius[level], 1, M.levels[level]);
  surface.sprite(ring, ...at);
  surface.sprite(marker, ...filterPlace(cx, level, filter));
  return true;
}
function profileSelect(surface, p, layer, sprites) {
  if (layer.device === PROFILE.hdmi) return false;
  const draw = { [PROFILE.colour]: profileColour, [PROFILE.mono]: profileMono }[p[13]];
  return draw ? draw(surface, p, profileMiddle(layer.device), sprites) : false;
}

// the kinds drawn, by kind: the parameter's bytes read and the drawing (surface, parameter, layer, sprites), which
// answers false where the host has not the kind's sprites or the lab no drawing of the parameter
const DRAWINGS = { 0: [4, partColor], 1: [4, colorCreator], 9: [6, liveGnd], 10: [14, profileSelect] };
export const parameterBytes = (kind) => DRAWINGS[kind]?.[0] ?? 0;
// One picture of w x h pixels for a layer that shows layer.w x layer.h of it on the device kind layer.device: the
// surface's bytes, or null where the lab has no drawing of the kind or not its sprites
export function drawPicture(kind, param, w, h, layer, sprites) {
  const surface = new Surface(w, h);
  return DRAWINGS[kind] && sprites && DRAWINGS[kind][1](surface, param, layer, sprites) ? surface.px : null;
}
