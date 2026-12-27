// playzoom.mjs -- the enlarged view of playback as the play module computes it, for S-PLAYSEQ, S-PLAYCOMP and
// S-PLAYVIEW (camapp.mjs, play.mjs) where the lab runs no play module (docs/hle-gaps/4.8.md 4.8.48).
//
// The GUI keeps no magnification of its own: it asks getEnlargeInfo for the part of the picture shown (the play
// component's method, or the synchronous request 18), computes the magnification it prints and the next one from the
// answer, and sends zoomImage, scrollImage or startSingleFrame (0x50b6f751 converts the record, D). The arithmetic
// below is the native module's on E143 (camapp 3): the steps, their limits and what a new magnification makes of them
// as its position class has them (D), the roundings of the centre and the sizes as fitted to its answers: 373 records of
// getEnlargeInfo and getZoomFrame, six sizes of picture at 1 to 14 times and moved, all equal (X; some are in
// test/test_playzoom1.mjs). That the other bodies' modules compute alike is an inference (I) from
// the same requests, record and step table (fact play.zoom_steps: the same six rows on all 19, X).
//
// A zoom: { mag, pos: [x, y] }: the magnification against the whole picture in the view, and the part's place in steps
// from the picture's centre. view: the display's size in square pixels, size: the picture's. screen: the display's size
// as the GUI's requests name it, which is the view but on the TGs, whose displays' pixels are not square.

// a display's size in square pixels. pixel: a panel pixel's width by its height (lvarea.mjs pixelShape: the shape the
// firmware's view getter gives). The GUI reckons with it: a 4:3 picture's place in INFO's detail view is 688 x 258 on
// E145 (pixel 0.5), 459 x 258 on E129 and E132 (0.75) and 344 x 258 on E118 and E144 (1) (X). Not the OSD scaler's
// step, which is 2/3 on E129 and E132: their canvas of 640 x 480 has no square pixels
export function squareView([w, h], pixel) { return [2 * Math.round(w * pixel / 2), h]; }

// the picture's scale in the view at 1x, as [numerator, denominator]
const fit = ([vw, vh], [w, h]) => (vw * h <= vh * w ? [vw, w] : [vh, h]);

// the steps {x, y} on each side of the centre at a magnification: the row of the module's table, read from memory
// (read(at, n): bytes), that holds ten times it. null: no row
export function zoomLimit(read, { table, rows }, mag) {
  const u16 = (b, o) => b[o] | b[o + 1] << 8, s16 = (b, o) => u16(b, o) << 16 >> 16;
  for (let k = 0; k < rows; k++) {
    const r = read(table + 8 * k, 8);
    if (10 * mag < u16(r, 0) || 10 * mag > u16(r, 2)) continue;
    const s = read((u16(r, 4) | u16(r, 6) << 16) >>> 0, 4);
    return [s16(s, 0), s16(s, 2)];
  }
  return null;
}

// the part of the picture shown: its centre and size in the picture's pixels, the size cut to whole pixels and to the
// picture; the centre moves in equal steps up to the picture's edge
export function zoomPart(view, size, { mag, pos }, limit) {
  const [num, den] = fit(view, size);
  const part = [0, 1].map((k) => Math.min(size[k], Math.floor(view[k] * den / (num * mag))));
  const centre = [0, 1].map((k) => {
    const off = Math.floor(((size[k] >> 1) - (part[k] >> 1)) * Math.abs(pos[k]) / limit[k]);
    return (size[k] >> 1) + (pos[k] < 0 ? -off : off);
  });
  return { centre, part };
}

// another magnification keeps the place: the steps in the new limits' proportion, cut toward 0
export function zoomTo(zoom, limit, mag, to) {
  return { mag, pos: zoom.pos.map((p, k) => (zoom.mag === 1 ? 0 : Math.trunc(p * to[k] / limit[k]))) };
}

// the directions of scrollImage and moveZoomFrame, in steps: 1 up, 2 down, 3 left, 4 right, and the diagonals the
// joystick sends, 20 up and right, 21 up and left, 22 down and right, 23 down and left (X on E143's module)
const DIRECTIONS = { 1: [0, -1], 2: [0, 1], 3: [-1, 0], 4: [1, 0], 20: [1, -1], 21: [-1, -1], 22: [1, 1], 23: [-1, 1] };

// one step in a direction, no axis past its limit. null: another direction
export function zoomMove({ mag, pos: [x, y] }, limit, direction) {
  const d = DIRECTIONS[direction];
  if (d === undefined) return null;
  return { mag, pos: [x + d[0], y + d[1]].map((p, k) => Math.max(-limit[k], Math.min(limit[k], p))) };
}

// getEnlargeInfo's record from +4 (status: where its status word is, fact play.enlarge_status): u16 picture size, the
// part's centre and size (its left edge and width even; all 0 at 1x), at +24 whether it can move up, down, left and
// right and, on a record that has them (status 56), the four diagonals, each where one of its two can; the status 0.
// +16 to +23 (the index view's area) the module leaves unwritten (X). Returns [[offset, bytes], ...]
export function enlargeRecord(view, size, zoom, limit, status) {
  const u16 = (...v) => Uint8Array.from(v.flatMap((n) => [n & 0xff, n >> 8 & 0xff]));
  const u32 = (...v) => u16(...v.flatMap((n) => [n, 0]));
  let area = [0, 0, 0, 0], can = [1, 1, 1, 1];
  if (zoom.mag > 1) {
    const { centre: [cx, cy], part: [w, h] } = zoomPart(view, size, zoom, limit);
    const left = (cx - (w >> 1)) & ~1;
    area = [left + (w >> 1), cy, w & ~1, h];
    const free = [0, 1].map((k) => (size[k] >> 1) - ([w, h][k] >> 1) >= limit[k]), [x, y] = zoom.pos;
    can = [free[1] && y > -limit[1], free[1] && y < limit[1], free[0] && x > -limit[0], free[0] && x < limit[0]];
    can = can.map(Number);
  }
  const [up, down, left, right] = can;
  const both = status === 56 ? [up | left, up | right, down | left, down | right] : [];
  return [[4, u16(...size, ...area)], [24, u32(...can, ...both)], [status, u32(0)]];
}

// getZoomFrame's response (synchronous request 342): the part, and its place on the screen with the whole picture there,
// each u16 centre x, y, width, height (the picture widened to the view's shape in whole pixels first); then a word 0
export function zoomFrame(view, size, zoom, limit, screen = view) {
  const { centre, part } = zoomPart(view, size, zoom, limit), [vw, vh] = view, [w, h] = size;
  const whole = [Math.max(w, Math.floor(h * vw / vh)), Math.max(h, Math.floor(w * vh / vw))];
  const on = (n, k) => Math.floor(n * screen[k] / whole[k]), at = centre.map((c, k) => on(c + ((whole[k] - size[k]) >> 1), k));
  const words = [...centre, ...part, ...at, ...part.map(on), 0, 0];
  return Uint8Array.from(words.flatMap((n) => [n & 0xff, n >> 8 & 0xff]));
}

// what S-PLAYVIEW draws: the window in the picture's pixels, as wide and high as the view shows at the magnification,
// around the part getEnlargeInfo names (its left edge even); it passes the picture's edges on an axis the picture does
// not fill. nav: the navigator's place on the screen [centre x, y, width, height], where the whole picture goes, or null
export function zoomWindow(view, size, zoom, limit, nav = null, screen = view) {
  const [num, den] = fit(view, size), { centre: [cx, cy], part: [w, h] } = zoomPart(view, size, zoom, limit);
  const window = view.map((n) => n * den / (num * zoom.mag)), from = [(cx - (w >> 1)) & ~1, cy - (h >> 1)];
  return { at: from.map((c, k) => c + ([w, h][k] - window[k]) / 2), size: window, view, screen, nav };
}
