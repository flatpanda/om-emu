// S-RAWSCENE for a High Res Shot on a tripod: each of its eight Bayer frames of the scene at the sensor's own
// resolution and at the place the body IS moved the sensor to for it (docs/hle-gaps/4.3.md 4.3.102; the firmware's part
// is facts-system.mjs stageShifts). hirescomp.mjs composes them.
//   the unit      (D) the firmware sends x and y to the controller as they stand, in thirds of a micrometre (docs/
//                 hle-gaps/4.7.md 4.7.73): a pixel of 3.3 um is 9.9 of them. The lab takes 10, which is at most 0.03
//                 pixel off at the farthest place, 25. So the eight frames are complete: the first, third, fifth
//                 and sixth lie whole pixels apart and see every pixel's place once in red, once in blue and twice in
//                 green, the other four the same half a pixel further each way
//   A-HIRESCOMP-3 (I) the sense of the axes. Which way the stage's x and y point on the picture is not known: a frame's
//                 pixel (x, y) sees here what an unmoved sensor's pixel (x + X / 10, y + Y / 10) would, and as the
//                 composition takes the same, the picture does not depend on it
// A thing finer than a pixel is in one frame as false detail, and in the eight together as it is. The frames that lie
// whole pixels apart see the same points of a scene that stands still: those are drawn once and kept until the last
// frame, without noise: each of the eight takes the sensor's own, site by site (A-SCENENOISE-1, rawscene.mjs). A scene
// that moves is drawn for each frame at its own time, at half the sensor's resolution each way: eight drawings that cost
// what the two of a still scene do. An ordinary still's RAW frame (rec.mjs orf_scene, docs/hle-gaps/4.3.md 4.3.114) is one
// such frame of the unmoved sensor, at half the resolution too: a quad of four sites sees one point of the scene.
import { packRow, RAW_MAX, WB_ONE } from '../dev/imgraw.mjs';
import { light, grainOf, grainRow } from './rawscene.mjs';
import { STEP } from './hirescomp.mjs';
import { renderFrame, frameBuffer, exposureOf, cocMm, sceneKey, moves } from './scene.mjs';

const PAD = 4, TILE = 1024, SENSOR_MM = 17.4;    // pixels drawn round the frame; a tile's side (the renderer's planes: 32 bytes a pixel)

// how far, in drawn pixels of `mm` on the sensor, a layer's defocus and smear carry light: a tile is drawn with so much
// round it (scene.mjs drawLayer: three passes of the blur, one of the smear)
function reach(scene, mm) {
  const exp = exposureOf(scene), lens = { ...scene.lens, aperture: exp.aperture };
  const far = scene.layers.map((l) => 3 * (cocMm(lens, l.depth_m) / mm / 2 / Math.sqrt(3) + 1) + Math.abs(l.speed * exp.shutter_s) * lens.focal_mm / l.depth_m / mm / 2 + 2);
  return 4 * Math.ceil(Math.max(...far) / 4);
}
// The drawings a w x h part of the sensor is made of: { m, across, down }, in pixels: parts of across x down, each
// with m of its surroundings round it. The margin goes with the smear and the defocus, which have no limit (a
// motorcycle in a picture of 30 s: 55880 pixels), and with it a tile's work and memory. Where it is long against a
// tile the frame is one drawing without it, as the .JPG's is (play.mjs picture_frame): by its edges the light from
// outside the frame is then missing, and the blur repeats the last pixel. At the whole resolution that takes 1.5 to
// 1.8 GB (X), so there it begins at twice the margin
// An HDR merge's or a focus stack's (draw; scenes: its captures, all drawn for each part) is one only where a tile would
// be no smaller, and its margin has two of the drawing's blocks (grid) more
export function partsOf({ scene, window }, { full, w, h }, scale = 1, tile = TILE, { grid = 4 * scale, scenes = [scene], draw = null } = {}) {
  const far = Math.max(...scenes.map((s) => scale * reach(s, (s.lens.mount?.sensor_mm?.[0] ?? SENSOR_MM) * (window?.part ?? 1) / full * scale)));
  const m = grid * Math.ceil(far / grid) + (draw ? 2 * grid : 0), one = far > TILE / (scale > 1 ? 4 : 2) && (!draw || (tile + 2 * m) ** 2 >= w * h);
  return one ? { m: 0, across: w, down: h } : { m, across: tile, down: tile };
}

// The scene of a capture's view {scene, t, window, frame_no, light: its colour (scene.mjs A-SCENELIGHT-1), or none} on
// w x h pixels of the sensor round its middle, moved by dx and dy pixels, as rows of Y Cb Y Cr. The picture, `full` pixels
// wide and `high` high, has its middle at the sensor's. scale: 1, or 2 for a drawing of half the resolution. tile: a tile's
// side (the test's)
export function sensorLight(view, size, shift, scale = 1, tile = TILE) {
  return [...sensorBands(view, size, shift, { scale, tile })].flat();
}
// The same a row of tiles at a time, from the top: arrays of rows, each good until the next. draw(W, H, frame, scale,
// window, into): the drawing of a part of the picture, W x H pixels of it (the default: the view's one scene).
// scenes: the captures `draw` takes, whose light a tile's margin is wide enough for; grid: the drawing's blocks, in
// pixels, that all tiles have in the same places
export function* sensorBands({ scene, t, window, frame_no, light = null }, { full, high, w, h }, [dx, dy], { scale = 1, tile = TILE, grid = 4 * scale, scenes = [scene], draw = null } = {}) {
  const { at: [u, v], part } = window ?? { at: [0.5, 0.5], part: 1 };
  const { m, across, down } = partsOf({ scene, window }, { full, w, h }, scale, tile, { grid, scenes, draw });
  const W = across + 2 * m, H = down + 2 * m, into = frameBuffer(W, H, scale);
  const drawn = draw ?? ((a, b, frame, k, part_of, to) => renderFrame(scene, a, b, t, frame, k, part_of, to, light)[2]);
  let seed = Math.imul(frame_no, 97) + (dx % 1 ? 48 : 0);             // (a seed a tile: the noise does not repeat)
  for (let y0 = 0; y0 < h; y0 += down) {
    const th = Math.min(down, h - y0), rows = Array.from({ length: th }, () => new Uint8Array(2 * w));
    for (let x0 = 0; x0 < w; x0 += across) {
      const tw = Math.min(across, w - x0);
      // the tile's middle from the picture's, in pixels: the window's own terms (scene.mjs composite)
      const cx = x0 - m + W / 2 - w / 2 + dx, cy = y0 - m + H / 2 - h / 2 + dy, share = part * W / full;
      const at = [u + part * cx / full, 0.5 + share / H * ((v - 0.5) * high / part + cy)];
      const lines = drawn(W, H, (seed++ & 0xFFFFF) + 1, scale, { at, part: share }, into);
      for (let y = 0; y < th; y++) rows[y].set(lines[m + y].subarray(2 * m, 2 * (m + tw)), 2 * x0);
    }
    yield rows;
  }
}

// The frames of one High Res Shot after another: frame() gives the packed Bayer frame of the geometry G (rawframe.mjs)
// for a view, by the levels {black, white, wb} (rawscene.mjs sitesOf), at the stage's place `shift`, [x, y] in its own
// unit. noise: the frame's {iso, seed} for a view drawn without (scene.mjs rawView), or null. scale: sensorLight's
export class ShiftedFrames {
  constructor() { this.kept = new Map(); this.drawn = 0; }
  drop() { this.kept.clear(); }
  frame(view, { full, high }, G, { black, white, wb }, shift, noise = null, scale = moves(view.scene) ? 2 : 1) {
    const whole = shift.map((v) => Math.floor(v / STEP)), part = shift.map((v, i) => (v - STEP * whole[i]) / STEP), moving = moves(view.scene);
    if (whole.some((v) => Math.abs(v) > PAD)) throw new RangeError(`S-RAWSCENE: the sensor moved by ${shift.join(', ')} thirds of a um, more than ${PAD} pixels`);
    const key = [sceneKey(view.scene), JSON.stringify([view.window ?? null, view.scene.flash ?? null, view.light?.gains ? view.light : null]), full, high, scale, part.join(), ...(moving ? [view.t, whole.join()] : [])].join('|');
    let rows = this.kept.get(key);
    if (!rows) {
      if (moving || this.kept.size >= 2) this.kept.clear();
      rows = sensorLight(view, { full, high, w: G.width + 2 * PAD, h: G.height + 2 * PAD }, part, scale);
      this.kept.set(key, rows); this.drawn += 1;
    }
    const bytes = G.stride / 10 * 16, out = new Uint8Array(bytes * G.height), row = new Uint16Array(G.stride);
    const range = wb.map((g) => (white - black) * WB_ONE / g), value = (l, s) => Math.min(RAW_MAX, Math.round(black + light(l) * range[s]));
    const [ox, oy] = [PAD + whole[0], PAD + whole[1]], grain = grainOf(noise, { black, white, wb });
    for (let y = 0; y < G.height; y++) {
      const r = rows[y + oy];
      for (let x = 0; x < G.width; x += 2) for (let k = 0; k < 2; k++) {
        const p = x + k + ox, l = r[2 * p], c = 4 * (p >> 1), s = 2 * (y & 1) + k;
        row[x + k] = value(s === 0 ? l + 1.402 * (r[c + 3] - 128) : s === 3 ? l + 1.772 * (r[c + 1] - 128) : l - 0.344136 * (r[c + 1] - 128) - 0.714136 * (r[c + 3] - 128), s);
      }
      if (grain) grainRow(row, G.width, 2 * (y & 1), grain);
      packRow(row, out, y * bytes);
    }
    return out;
  }
}
