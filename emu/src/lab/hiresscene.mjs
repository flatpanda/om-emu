// S-RAWSCENE for a High Res Shot on a tripod: each of its eight Bayer frames of the scene at the sensor's own
// resolution and at the place the body IS moved the sensor to for it (docs/hle-gaps/4.3.md 4.3.102; the firmware's part
// is facts-system.mjs stageShifts). hirescomp.mjs composes them.
//   A-HIRESCOMP-3 (I) the unit and the sense of the stage's amounts. The firmware sends x and y to the controller and
//                 does not convert them. In tenths of a pixel, from the centre, the eight frames are complete: the
//                 first, third, fifth and sixth lie whole pixels apart and see every pixel's place once in red, once in
//                 blue and twice in green, the other four the same half a pixel further each way. Moves an odd number
//                 of times as large would do so too: the smallest are taken. No other unit does, nor do amounts that
//                 add up. Which way the stage's x and y point on the picture is not known: a frame's pixel (x, y) sees here
//                 what an unmoved sensor's pixel (x + X / 10, y + Y / 10) would, and as the composition takes the same,
//                 the picture does not depend on it
// A thing finer than a pixel is in one frame as false detail, and in the eight together as it is. The frames that lie
// whole pixels apart see the same points of a scene that stands still: those are drawn once and kept until the last
// frame, without noise: each of the eight takes the sensor's own, site by site (A-SCENENOISE-1, rawscene.mjs). A scene
// that moves is drawn for each frame at its own time, at half the sensor's resolution each way: eight drawings that cost
// what the two of a still scene do.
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

// The scene of a capture's view {scene, t, window, frame_no} on w x h pixels of the sensor round its middle, moved by
// dx and dy pixels, as rows of Y Cb Y Cr. The picture, `full` pixels wide and `high` high, has its middle at the
// sensor's. scale: 1, or 2 for a drawing of half the resolution. tile: a tile's side (the test's)
export function sensorLight({ scene, t, window, frame_no }, { full, high, w, h }, [dx, dy], scale = 1, tile = TILE) {
  const { at: [u, v], part } = window ?? { at: [0.5, 0.5], part: 1 }, rows = Array.from({ length: h }, () => new Uint8Array(2 * w));
  const m = scale * reach(scene, (scene.lens.mount?.sensor_mm?.[0] ?? SENSOR_MM) * part / full * scale);
  const W = tile + 2 * m, H = W, into = frameBuffer(W, H, scale);
  let seed = Math.imul(frame_no, 97) + (dx % 1 ? 48 : 0);             // (a seed a tile: the noise does not repeat)
  for (let y0 = 0; y0 < h; y0 += tile) for (let x0 = 0; x0 < w; x0 += tile) {
    const tw = Math.min(tile, w - x0), th = Math.min(tile, h - y0);
    // the tile's middle from the picture's, in pixels: the window's own terms (scene.mjs composite)
    const cx = x0 - m + W / 2 - w / 2 + dx, cy = y0 - m + H / 2 - h / 2 + dy, share = part * W / full;
    const at = [u + part * cx / full, 0.5 + share / H * ((v - 0.5) * high / part + cy)];
    const [, , drawn] = renderFrame(scene, W, H, t, (seed++ & 0xFFFFF) + 1, scale, { at, part: share }, into);
    for (let y = 0; y < th; y++) rows[y0 + y].set(drawn[m + y].subarray(2 * m, 2 * (m + tw)), 2 * x0);
  }
  return rows;
}

// The frames of one High Res Shot after another: frame() gives the packed Bayer frame of the geometry G (rawframe.mjs)
// for a view, by the levels {black, white, wb} (rawscene.mjs sitesOf), at the stage's place `shift`, [x, y] in its own
// unit. noise: the frame's {iso, seed} for a view drawn without (scene.mjs rawView), or null
export class ShiftedFrames {
  constructor() { this.kept = new Map(); this.drawn = 0; }
  drop() { this.kept.clear(); }
  frame(view, { full, high }, G, { black, white, wb }, shift, noise = null) {
    const whole = shift.map((v) => Math.floor(v / STEP)), part = shift.map((v, i) => (v - STEP * whole[i]) / STEP), moving = moves(view.scene);
    if (whole.some((v) => Math.abs(v) > PAD)) throw new RangeError(`S-RAWSCENE: the sensor moved by ${shift.join(', ')} tenths of a pixel`);
    const key = [sceneKey(view.scene), JSON.stringify(view.window ?? null), full, high, part.join(), ...(moving ? [view.t, whole.join()] : [])].join('|');
    let rows = this.kept.get(key);
    if (!rows) {
      if (moving || this.kept.size >= 2) this.kept.clear();
      rows = sensorLight(view, { full, high, w: G.width + 2 * PAD, h: G.height + 2 * PAD }, part, moving ? 2 : 1);
      this.kept.set(key, rows); this.drawn += 1;
    }
    const bytes = G.stride / 10 * 16, out = new Uint8Array(bytes * G.height), row = new Uint16Array(G.stride);
    const scale = wb.map((g) => (white - black) * WB_ONE / g), value = (l, s) => Math.min(RAW_MAX, Math.round(black + light(l) * scale[s]));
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
