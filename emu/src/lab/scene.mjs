// S-SCENE: a stand-in for the image sensor and the image pipeline in front of the live-view bank. The camera's own
// path (sensor -> SLVS -> binning -> PRO -> YC bank, docs/om1-shutter-plan.md section 3) is not modelled; this module
// renders what that path would deliver: a YCbCr 4:2:2 frame of a synthetic scene, as seen through a thin lens on a
// Four Thirds sensor at a given exposure. Nothing here is firmware evidence: the picture, the exposure model and the
// focus model are the harness's own, chosen to be plausible and cheap. Pure JS (no node imports): it runs in the
// browser Worker as well as in node.
//
// The scene is a stack of layers, back to front, each at one distance from the camera, with a procedural pattern, an
// opacity mask, a horizontal speed (m/s; lab time drives the motion, so a replay renders the same frames) and, where a
// preset gives one, a horizontal offset x_m (m on the layer's plane at lab time 0; none: the pattern centred). The
// lens is a thin lens of focal length f at f-number N focused at distance s; a layer at distance z is blurred by its
// circle of confusion c = f^2 / (N (s - f)) * |z - s| / z on the sensor. The exposure is the exposure triangle:
// a mid-grey surface of a scene at EV100 e reaches mid-grey on the sensor when N^2 / t = 2^e * ISO / 100; the
// relative exposure is 2^e * t * (ISO / 100) / N^2. A moving layer is also smeared over the distance it travels in
// the exposure time. Noise grows with the square root of ISO; it is seeded by the frame number. In auto, once the
// camera has planned (camapp.mjs S-EXPOSE sets exposure.camera), the shutter time, f-number and ISO are the camera's:
// the firmware's own exposure plan for the scene's EV, and the scene's aperture, ISO and compensation are not used.
// With a lens asked for (mountLens: the lens model option's, lenses.mjs) the thin lens keeps to that lens: its focal
// length to the lens's range, its widest f-number to the lens's at the zoom step nearest the focal length (a variable-
// aperture zoom's follows the focal length), and a set aperture wider than that is held at it.
// A picture of the user's own can be the scene instead of the patterns (a change's photo, the preset 'photo';
// scenephoto.mjs): one opaque layer at PHOTO_M metres, the picture on a mid-grey wall, as wide as fills the frame at the
// focal length the lens then has (or photo_mm). The scene holds its digest and size, never its pixels.

import { stepOf } from './lenses.mjs';
import { SURROUND, photoDoc, photoKept, photoKey, drawPhoto } from './scenephoto.mjs';

const SENSOR_MM = [17.4, 13.0];                  // Four Thirds image area (17.4 x 13.0 mm)
const sensorOf = (scene) => scene.lens.mount?.sensor_mm ?? SENSOR_MM;   // (a built-in lens's body: its own)
const MIN_FOCUS_M = 0.25;
export const LIVE_VIEW_SHUTTER = [1 / 8000, 1 / 30];    // the auto exposure's shutter range for the live view

const PHOTO_M = 3;                               // the user's picture stands where the test chart does

const PRESETS = {
  // a park: sky and hills far away, a tree line in the middle, a signpost close by
  static: [
    { name: 'background', depth_m: 200, speed: 0, pattern: 'sky' },
    { name: 'midground', depth_m: 8, speed: 0, pattern: 'trees' },
    { name: 'foreground', depth_m: 1.5, speed: 0, pattern: 'post' },
  ],
  // the same with a cyclist crossing in the middle distance and a ball passing close by
  moving: [
    { name: 'background', depth_m: 200, speed: 0, pattern: 'sky' },
    { name: 'midground', depth_m: 8, speed: 3, pattern: 'rider' },
    { name: 'foreground', depth_m: 1.5, speed: -0.6, pattern: 'ball' },
  ],
  // a test chart at one distance: the depth of field and the exposure without other layers
  chart: [
    { name: 'background', depth_m: 3, speed: 0, pattern: 'chart' },
  ],
  // two motorcycles with their riders, one farther away and to the left, both moving: several subjects of one kind,
  // each with a part (the rider's helmet) for subject detection
  race: [
    { name: 'background', depth_m: 200, speed: 0, pattern: 'sky' },
    { name: 'far', depth_m: 14, speed: 3, x_m: -2.4, pattern: 'racer' },
    { name: 'near', depth_m: 8, speed: 4, x_m: 1.2, pattern: 'racer' },
  ],
  // a grey card over the whole frame, every part at the scene's level: each metering mode reads the same
  grey: [
    { name: 'background', depth_m: 3, speed: 0, pattern: 'grey' },
  ],
  // a bright window in a dark wall, for the metering modes: at 25 mm the middle third of the frame
  window: [
    { name: 'background', depth_m: 3, speed: 0, pattern: 'window' },
  ],
};

export function defaultScene() {
  return {
    preset: 'static',
    layers: PRESETS.static.map((l) => ({ ...l })),
    ev: 12,                                   // scene brightness, EV100 (12: overcast daylight)
    // (meter: 'frame': the camera meters the frame itself, S-METER; without it, 'ev', it reads the scene's EV)
    lens: { focal_mm: 25, aperture: 2.8, focus_m: 8, max_aperture: 1.2, min_aperture: 22 },
    exposure: { mode: 'auto', shutter_s: 1 / 125, iso: 200, comp_ev: 0 },
    af_point: [0.5, 0.5],                     // where S1's focus stand-in measures, as a fraction of the frame
    af: 'idle',                               // 'idle', 'ok' (focused by the S1 stand-in), 'ng'
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// The lens on the mount (lenses.mjs: key, name, zoom steps, widest f-number per step and whether it is estimated,
// narrowest, the source of the widest f-numbers), kept on the scene's lens as `mount` with the step the focal length
// is at, the aperture asked for and the focal length it was asked at. A scene with none (no lens asked for) keeps its
// free focal length and aperture. The focal length is held to the lens's range; a built-in lens (BUILTIN_LENSES), whose
// zoom stops at its steps only, takes the step nearest it, and its body's sensor size comes with it. As on
// the camera (an OM-5 II with the Lumix 12-60 F3.5-5.6, by the user): the aperture asked for is a value the camera
// keeps, never wider than the lens allows where it is asked (at 60 mm nothing wider than F5.6 can be chosen), and the
// aperture in use is that value held to the step's widest and the lens's narrowest. So F3.5 asked at 12 mm follows the
// widest at every focal length, F5.6 asked at 60 mm stays F5.6 back at 12 mm, and a value asked between stays below and
// follows the widest up where the lens cannot open that wide, coming back to it on the way down (mountFollow, after
// every change). The value asked for stays as it was set (the page shows it with the focal length it was asked at);
// only the camera's display, the aperture in use, follows the focal length. A lens mounted takes the scene's aperture
// as asked at its focal length.
export function mountLens(scene, lens) {
  const s = structuredClone(scene);
  s.lens.mount = lens === null ? null : { key: lens.key, name: lens.name, zoom: [...lens.zoom], wide: [...lens.wide], est: [...lens.est], narrow: lens.narrow, source: lens.source, power: lens.power,
    ...(lens.builtin ? { builtin: true, sensor_mm: [...lens.sensor_mm] } : {}), step_mm: null, set_aperture: null, set_focal_mm: null };
  return mountFollow(s, s.lens.aperture);
}
// (asked: the aperture a change asks for, or undefined)
function mountFollow(s, asked) {
  const m = s.lens.mount;
  if (!m) return s;
  s.lens.focal_mm = clamp(s.lens.focal_mm, m.zoom[0], m.zoom.at(-1));
  const z = stepOf(m, s.lens.focal_mm);
  m.step_mm = m.zoom[z];
  if (m.builtin) s.lens.focal_mm = m.step_mm;
  s.lens.max_aperture = m.wide[z]; s.lens.min_aperture = m.narrow;
  if (asked !== undefined) { m.set_aperture = clamp(asked, m.wide[z], m.narrow); m.set_focal_mm = s.lens.focal_mm; }
  s.lens.aperture = clamp(m.set_aperture ?? s.lens.aperture, s.lens.max_aperture, s.lens.min_aperture);
  return s;
}
// The scene a session starts with: the lens asked for on its mount, or the body's built-in lens at its wide end, or neither
export function startScene(lens) {
  const s = defaultScene();
  if (!lens) return s;
  if (lens.builtin) s.lens.focal_mm = lens.zoom[0];
  return mountLens(s, lens);
}
// The scene with its mounted lens at focal_mm, as S-ZOOMDRV moves it (play.mjs zoom_tick): a new scene, so that the one a
// step has recorded keeps its focal length
export function zoomTo(scene, focal_mm) {
  return mountFollow({ ...scene, lens: { ...scene.lens, focal_mm, mount: { ...scene.lens.mount } }, exposure: { ...scene.exposure } });
}
const num = (v, lo, hi, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`scene: ${what} ${JSON.stringify(v)}: a number from ${lo} to ${hi}`);
  return v;
};
// A copy of scene with the changes of `change` applied, every value checked (an input from the page).
export function applySceneChange(scene, change) {
  if (change === null || typeof change !== 'object' || Array.isArray(change)) throw new RangeError('scene: a change is an object');
  const s = structuredClone(scene);
  for (const [k, v] of Object.entries(change)) {
    if (k === 'photo') {
      const photo = photoDoc(v);
      s.preset = 'photo';
      s.layers = [{ name: 'picture', depth_m: PHOTO_M, speed: 0, pattern: 'photo', photo: { ...photo, ...(photoKept(photo) ? {} : { missing: true }) }, width_m: 0 }];
    } else if (k === 'photo_mm') num(v, 1, 2000, 'photo_mm');              // (the picture's width: after the loop)
    else if (k === 'preset' && v === 'photo') throw new RangeError('scene: preset "photo": the user\'s picture comes with its own field, photo');
    else if (k === 'preset') {
      if (!Object.hasOwn(PRESETS, v)) throw new RangeError(`scene: preset ${JSON.stringify(v)}: one of ${Object.keys(PRESETS).join(', ')}`);
      s.preset = v; s.layers = PRESETS[v].map((l) => ({ ...l }));
    } else if (k === 'ev') s.ev = num(v, -6, 20, 'ev');
    else if (k === 'focal_mm') s.lens.focal_mm = s.lens.mount ? num(v, 1, 2000, 'focal_mm') : num(v, 7, 400, 'focal_mm');   // (a mounted lens: held to its range below)
    else if (k === 'aperture') s.lens.aperture = s.lens.mount ? num(v, 0.7, 64, 'aperture') : num(v, s.lens.max_aperture, s.lens.min_aperture, 'aperture');
    else if (k === 'focus_m') { s.lens.focus_m = num(v, MIN_FOCUS_M, 10000, 'focus_m'); s.af = 'idle'; }
    else if (k === 'meter') { if (v !== 'ev' && v !== 'frame') throw new RangeError(`scene: meter ${JSON.stringify(v)}: ev or frame`); if (v === 'ev') delete s.meter; else s.meter = v; }
    else if (k === 'mode') { if (v !== 'auto' && v !== 'manual') throw new RangeError(`scene: mode ${JSON.stringify(v)}: auto or manual`); s.exposure.mode = v; }
    else if (k === 'shutter_s') s.exposure.shutter_s = num(v, 1 / 32000, 60, 'shutter_s');
    else if (k === 'iso') s.exposure.iso = num(v, 64, 102400, 'iso');
    else if (k === 'comp_ev') s.exposure.comp_ev = num(v, -5, 5, 'comp_ev');
    else if (k === 'af_point') {
      if (!Array.isArray(v) || v.length !== 2) throw new RangeError('scene: af_point is [x, y]');
      s.af_point = [num(v[0], 0, 1, 'af_point x'), num(v[1], 0, 1, 'af_point y')];
    } else if (k === 'layer') {
      const { index, ...f } = v ?? {};
      if (!Number.isInteger(index) || index < 0 || index >= s.layers.length) throw new RangeError(`scene: layer index ${JSON.stringify(index)}`);
      for (const [lk, lv] of Object.entries(f)) {
        if (lk === 'depth_m') s.layers[index].depth_m = num(lv, MIN_FOCUS_M, 10000, 'depth_m');
        else if (lk === 'speed') s.layers[index].speed = num(lv, -50, 50, 'speed');
        else throw new RangeError(`scene: layer field ${JSON.stringify(lk)}`);
      }
    } else throw new RangeError(`scene: unknown field ${JSON.stringify(k)}`);
  }
  mountFollow(s, Object.hasOwn(change, 'aperture') ? s.lens.aperture : undefined);
  if (Object.hasOwn(change, 'photo') || Object.hasOwn(change, 'photo_mm')) fitPhoto(s, change.photo_mm ?? s.lens.focal_mm);
  return s;
}
// The picture as wide as fills the 4:3 frame at a focal length from where its layer stands, its aspect kept: what is
// longer than the frame is cut
function fitPhoto(s, focal_mm) {
  const layer = s.layers.find((l) => l.photo);
  if (!layer) throw new RangeError('scene: photo_mm: the scene is no picture (photo)');
  const width = sensorOf(s)[0] * layer.depth_m / focal_mm;
  layer.width_m = width * Math.max(1, 0.75 * layer.photo.w / layer.photo.h);
}

// A scene's version: a count kept beside the object (not on it, so it stays out of records, spreads and clones),
// bumped by touchScene. Code that changes a scene object in place (play.mjs scene_key's S1 focus, camapp.mjs
// S-EXPOSE's exposure.camera) calls touchScene after the change; applySceneChange returns a new object, which starts
// at version 0. sceneKey(scene, kind) is JSON of the fields a frame depends on ('frame': preset, layers, ev, lens,
// exposure; 'subject': preset, layers, lens), recomputed only when the object or its version changed: the live view
// and the player compare it every frame and every idle slice. The comparison stays by value (an in-place write of
// the same values, e.g. S-EXPOSE's plan again, gives an equal key and no new frame).
const versions = new WeakMap(), keys = new WeakMap();
export function touchScene(scene) { versions.set(scene, (versions.get(scene) ?? 0) + 1); }
export function sceneKey(scene, kind = 'frame') {
  const v = versions.get(scene) ?? 0;
  let c = keys.get(scene);
  if (c === undefined || c.v !== v) { c = { v }; keys.set(scene, c); }
  return c[kind] ??= JSON.stringify(kind === 'subject' ? [scene.preset, scene.layers, scene.lens] : [scene.preset, scene.layers, scene.ev, scene.lens, scene.exposure]);
}

// The noise seed of a scene that stands still: its frame key's own (FNV-1a), in 20 bits, so that develop's product with it
// is exact. Not a count of the frames rendered, which follows the composites taken, and a --replay takes fewer.
export const moves = (scene) => scene.layers.some((l) => l.speed);
export function stillSeed(scene) {
  let h = 0x811C9DC5;
  for (const c of sceneKey(scene)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 12) + 1;
}

// The exposure in use: { shutter_s, aperture, iso, exposure (relative to mid-grey), clipped: 'under' | 'over' | null }.
// Auto: the shutter time that puts mid-grey at mid-grey (plus compensation) at the set aperture and ISO, held to the
// live view's range; manual: the set shutter time.
export function exposureOf(scene) {
  const { mode, comp_ev } = scene.exposure, cam = mode === 'auto' ? scene.exposure.camera ?? null : null;
  const N = cam ? cam.aperture : scene.lens.aperture, iso = cam ? cam.iso : scene.exposure.iso;
  const ideal = N * N / (2 ** scene.ev * iso / 100) * 2 ** comp_ev;
  const t = cam ? cam.shutter_s : mode === 'auto' ? clamp(ideal, ...LIVE_VIEW_SHUTTER) : scene.exposure.shutter_s;
  const exposure = 2 ** scene.ev * t * (iso / 100) / (N * N);
  const ev = Math.log2(exposure);
  return { shutter_s: t, aperture: N, iso, exposure, ev_offset: ev, clipped: ev < -2 ? 'under' : ev > 2 ? 'over' : null };
}

// An exposure from the camera's APEX codes (Tv and Sv in 1/256, Av in 1/256 of a step of F^2): { shutter_s, aperture, iso }
export const apexExposure = (tv, av, sv) => ({ shutter_s: 2 ** (-tv / 256), aperture: 2 ** (av / 512), iso: 3.125 * 2 ** (sv / 256) });

// The shutter time that puts mid-grey at mid-grey at an aperture and ISO, held to the live view's range
export const meteredShutter = (scene, N, iso) => clamp(N * N / (2 ** scene.ev * iso / 100), ...LIVE_VIEW_SHUTTER);

// The lens as it is used: the f-number of the exposure in use (the camera's in auto once it has planned).
const lensInUse = (scene) => ({ ...scene.lens, aperture: exposureOf(scene).aperture });
// The circle of confusion of a layer at z (m), in mm on the sensor.
export function cocMm(lens, z) {
  const f = lens.focal_mm, s = Math.max(lens.focus_m * 1000, f + 1), zz = z * 1000;
  return f * f / (lens.aperture * (s - f)) * Math.abs(zz - s) / zz;
}

// ---- patterns: reflectance [r, g, b] in 0..1 and opacity, at world coordinates (m) on the layer's plane, written
// into o[0..3] (r, g, b, opacity; a transparent point writes 0, 0, 0, 0). They write into a caller's buffer rather
// than return arrays: renderFrame calls them once per pixel per layer.
const MID_GREY = 0.18;                           // the reflectance of the scene's level: what EV100 is measured on
const hash = (x) => { let h = Math.imul(x | 0, 0x9E3779B1) ^ 0x85EBCA6B; h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const put = (o, r, g, b, a) => { o[0] = r; o[1] = g; o[2] = b; o[3] = a; };
// (Math.hypot, slow, only inside the circle's square: a hypotenuse is no shorter than a side)
const disc = (dx, dy, r) => Math.abs(dx) < r && Math.abs(dy) < r && Math.hypot(dx, dy) < r;
const ring = (X, Y, cx, cy, r0, r1) => { const dx = X - cx, dy = Y - cy; return disc(dx, dy, r1) && Math.hypot(dx, dy) > r0; };
export const PATTERNS = {
  sky(X, Y, o) {
    const hill = 18 * Math.sin(X / 37) + 9 * Math.sin(X / 13 + 1.7) - 6;
    if (Y < hill) return put(o, 0.18, 0.32 + 0.06 * Math.sin(X / 5), 0.12, 1);
    const k = clamp((Y - hill) / 120, 0, 1);
    put(o, 0.45 - 0.2 * k, 0.6 - 0.15 * k, 0.85, 1);
  },
  trees(X, Y, o) {
    const cell = Math.floor(X / 2.2), cx = (cell + 0.5) * 2.2 + (hash(cell) - 0.5);
    const h = 1.4 + 1.6 * hash(cell + 77), r = 0.7 + 0.5 * hash(cell + 13);
    const trunk = Math.abs(X - cx) < 0.15 && Y > -1.6 && Y < h - r;
    const dx = X - cx, dy = Y - (h - r * 0.4);
    const crown = dx * dx + dy * dy < r * r;
    if (!(trunk || crown) || Y < -1.6) return put(o, 0, 0, 0, 0);
    if (trunk && !crown) return put(o, 0.25, 0.17, 0.1, 1);
    const leaf = 0.5 + 0.5 * Math.sin(X * 9 + Y * 7) * Math.sin(X * 5 - Y * 11);
    put(o, 0.08 + 0.06 * leaf, 0.28 + 0.15 * leaf, 0.07, 1);
  },
  post(X, Y, o) {
    if (Math.abs(X - 0.35) < 0.04 && Y > -1 && Y < 0.25) return put(o, 0.35, 0.3, 0.28, 1);
    if (Math.abs(X - 0.35) < 0.22 && Y >= 0.1 && Y < 0.3) {
      const stripe = Math.floor((X + 1) * 30) % 2;
      return stripe ? put(o, 0.85, 0.85, 0.82, 1) : put(o, 0.7, 0.12, 0.1, 1);
    }
    put(o, 0, 0, 0, 0);
  },
  rider(X, Y, o) {
    if (ring(X, Y, -0.55, -1.25, 0.29, 0.35) || ring(X, Y, 0.55, -1.25, 0.29, 0.35)) return put(o, 0.08, 0.08, 0.08, 1);   // the wheels
    if (Math.abs(Y + 0.85) < 0.04 && Math.abs(X) < 0.55) return put(o, 0.75, 0.15, 0.1, 1);
    if (disc(X - 0.05, Y - 0.15, 0.14)) return put(o, 0.85, 0.7, 0.55, 1);
    if (Math.abs(X + 0.05) < 0.17 && Y > -0.85 && Y < 0.02) return put(o, 0.15, 0.35, 0.75, 1);
    if (Y < -1.6) return put(o, 0.32, 0.3, 0.28, 1);
    put(o, 0, 0, 0, 0);
  },
  // a motorcycle with its rider, side on: two tyres, the fairing, the rider's suit and helmet (its visor dark)
  racer(X, Y, o) {
    if (ring(X, Y, -0.7, -1.28, 0.2, 0.32) || ring(X, Y, 0.7, -1.28, 0.2, 0.32)) return put(o, 0.06, 0.06, 0.06, 1);      // the tyres
    if (disc(X - 0.22, Y + 0.12, 0.15)) return Y > -0.15 && Y < -0.06 && X > 0.24 ? put(o, 0.08, 0.08, 0.1, 1) : put(o, 0.92, 0.92, 0.9, 1);
    if ((X / 0.75) ** 2 + ((Y + 0.98) / 0.24) ** 2 < 1) return put(o, 0.9, 0.55, 0.08, 1);
    if (Math.abs(X + 0.05) < 0.2 && Y > -0.85 && Y < -0.26) return put(o, 0.12, 0.15, 0.4, 1);
    if (Y < -1.6) return put(o, 0.32, 0.3, 0.28, 1);
    put(o, 0, 0, 0, 0);
  },
  ball(X, Y, o) {
    const d = Math.hypot(X, Y + 0.2);
    if (d > 0.11) return put(o, 0, 0, 0, 0);
    const seam = Math.abs(Math.sin((X + Y) * 40)) < 0.2;
    seam ? put(o, 0.1, 0.1, 0.1, 1) : put(o, 0.9, 0.8, 0.2, 1);
  },
  chart(X, Y, o) {
    const sq = (Math.floor(X * 10 + 100) + Math.floor(Y * 10 + 100)) % 2;
    const ramp = clamp((X + 0.6) / 1.2, 0, 1);
    if (Y < -0.25) return put(o, ramp, ramp, ramp, 1);
    if (Y > 0.3) return put(o, 0.18, 0.18, 0.18, 1);
    sq ? put(o, 0.9, 0.9, 0.9, 1) : put(o, 0.05, 0.05, 0.05, 1);
  },
  // the user's picture: the wall it is on, opaque, for focusAt; the picture itself is drawPhoto's (scenephoto.mjs)
  photo(X, Y, o) { put(o, SURROUND, SURROUND, SURROUND, 1); },
  grey(X, Y, o) { put(o, MID_GREY, MID_GREY, MID_GREY, 1); },
  window(X, Y, o) { const v = Math.abs(X) < 0.35 && Math.abs(Y) < 0.26 ? 0.72 : 0.045; put(o, v, v, v, 1); },
};

// Where a pattern can be opaque: rectangles [X0, Y0, X1, Y1] (m, the pattern's coordinates, a centimetre wider than the
// shapes above) outside which it is transparent, so renderFrame does not ask it there. None: opaque everywhere.
const INF = Infinity, GROUND = [-INF, -INF, INF, -1.6];
export const EXTENTS = {
  trees: [[-INF, -1.61, INF, 3.73]],
  post: [[0.12, -1.01, 0.58, 0.31]],
  rider: [[-0.91, -1.61, 0.91, 0.3], GROUND],
  racer: [[-1.03, -1.61, 1.03, 0.04], GROUND],
  ball: [[-0.12, -0.32, 0.12, -0.08]],
};

// Separable box blur of radius r >= 0.5 (pixels, fractional by blending) of a w x h float plane, src into dst: along x
// (blurX) or y (blurY), the edge pixels repeated. Per line: sum the running sum over [i - ri, i + ri], plus frac of the
// two next ones. A line's operations and their order are fixed (the frames are pinned by their bytes); blurY keeps one
// sum per column and goes row by row, for the cache.
function blurX(src, dst, w, h, r) {
  const ri = Math.floor(r), frac = r - ri, norm = 1 / (2 * r + 1), last = w - 1;
  const lo = Math.min(ri, w), hi = Math.max(lo, w - ri - 1);      // between them both taps lie inside the line
  for (let y = 0, o = 0; y < h; y++, o += w) {
    let sum = 0, a = src[o];                                      // a: the tap at i - ri - 1
    for (let k = -ri; k <= ri; k++) sum += src[o + (k < 0 ? 0 : k > last ? last : k)];
    for (let i = 0; i < lo; i++) {
      const b = src[o + Math.min(i + ri + 1, last)], c = src[o];
      dst[o + i] = (sum + frac * (a + b)) * norm;
      sum += b - c; a = c;
    }
    for (let i = lo; i < hi; i++) {
      const b = src[o + i + ri + 1], c = src[o + i - ri];
      dst[o + i] = (sum + frac * (a + b)) * norm;
      sum += b - c; a = c;
    }
    const b = src[o + last];
    for (let i = hi; i < w; i++) {
      const c = src[o + i - ri];
      dst[o + i] = (sum + frac * (a + b)) * norm;
      sum += b - c; a = c;
    }
  }
}
function blurY(src, dst, w, h, r, sums) {
  const ri = Math.floor(r), frac = r - ri, norm = 1 / (2 * r + 1), last = h - 1;
  const row = (y) => (y < 0 ? 0 : y > last ? last : y) * w;
  sums.fill(0, 0, w);
  for (let k = -ri; k <= ri; k++) { const o = row(k); for (let x = 0; x < w; x++) sums[x] += src[o + x]; }
  for (let y = 0, o = 0; y < h; y++, o += w) {
    const a = row(y - ri - 1), b = row(y + ri + 1), c = row(y - ri);
    for (let x = 0; x < w; x++) {
      const vb = src[b + x], sum = sums[x];
      dst[o + x] = (sum + frac * (src[a + x] + vb)) * norm;
      sums[x] = sum + (vb - src[c + x]);
    }
  }
}

// renderFrame's buffers, kept between frames: the composite R, G, B, five planes (a layer's r, g, b, opacity and the
// blur's other side), a line of sums, columns and noise. And the blurred planes of the layers that stand still, by the
// layer's place in the stack: such a layer is drawn again only when its key (all it is drawn from) changes.
let buf = null;
const still = [];
function buffers(w, h) {
  if (buf === null || buf.w !== w || buf.h !== h) {
    const f32 = () => new Float32Array(w * h);
    buf = { w, h, R: f32(), G: f32(), B: f32(), planes: [f32(), f32(), f32(), f32(), f32()], line: new Float64Array(w), noise: new Float64Array(w) };
  }
  return buf;
}
// One layer drawn and blurred: { x0, y0, cw, ch, planes } with planes r, g, b, opacity of cw x ch pixels at (x0, y0), or
// null where nothing of it is in the frame. The box is where the pattern can be opaque plus the blur's reach, at each
// pass its radius and one more pixel. Left of and above the box every plane is 0. Right of and below it the planes go
// on as the box's last column and row: a running sum past the last opaque pixel keeps its rounding error, a constant
// (often 0), and so does all that is blurred from it. So the blur of the box with its edges repeated is the blur of the
// whole frame, bit for bit. The bottom layer (whole: true) takes the whole frame.
// [ox, oy, part]: the middle of the picture on the layer's plane (m) and the share of the frame's width it shows
// (renderFrame's window); a blurred thing that lies outside the window by less than its blur leaves no halo in it.
function drawLayer(layer, whole, w, h, mPerPx, shift, blurR, smearR, [ox, oy, part]) {
  const { planes, line } = buf, pat = PATTERNS[layer.pattern], px = new Float64Array(4);
  // wrap moving layers so they keep crossing the frame
  const span = w * mPerPx / part * 1.25;
  for (let x = 0; x < w; x++) {
    let X = (x - w / 2) * mPerPx + ox - shift;
    if (layer.speed) X = ((X % span) + span * 1.5) % span - span / 2;
    line[x] = X;
  }
  const boxes = [];
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const [X0, Y0, X1, Y1] of EXTENTS[layer.pattern] ?? [[-INF, -INF, INF, INF]]) {
    let xa = 0, xb = w, ya = 0, yb = h;
    while (xa < w && !(line[xa] >= X0 && line[xa] <= X1)) xa++;
    while (xb > xa && !(line[xb - 1] >= X0 && line[xb - 1] <= X1)) xb--;
    while (ya < h && (h / 2 - ya) * mPerPx + oy > Y1) ya++;
    while (yb > ya && (h / 2 - (yb - 1)) * mPerPx + oy < Y0) yb--;
    if (xa >= xb || ya >= yb) continue;
    boxes.push([xa, ya, xb, yb]);
    x0 = Math.min(x0, xa); y0 = Math.min(y0, ya); x1 = Math.max(x1, xb); y1 = Math.max(y1, yb);
  }
  if (whole) { x0 = y0 = 0; x1 = w; y1 = h; }
  if (x0 >= x1) return null;
  const reach = (r) => (r < 0.5 ? 0 : Math.floor(r) + 1), my = 3 * reach(blurR) + 1, mx = my + reach(smearR);
  x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(w, x1 + mx); y1 = Math.min(h, y1 + my);
  const cw = x1 - x0, ch = y1 - y0, [lr, lg, lb, la] = planes;
  for (const p of [lr, lg, lb, la]) p.fill(0, 0, cw * ch);
  if (layer.photo) drawPhoto(layer, w, h, mPerPx, line, planes, oy);      // (the bottom layer: the whole frame)
  else for (const [xa, ya, xb, yb] of boxes) {
    for (let y = ya; y < yb; y++) {
      const Y = (h / 2 - y) * mPerPx + oy, o = (y - y0) * cw - x0;
      for (let x = xa; x < xb; x++) {
        pat(line[x], Y, px);
        const a = px[3], i = o + x;
        lr[i] = px[0] * a; lg[i] = px[1] * a; lb[i] = px[2] * a; la[i] = a;
      }
    }
  }
  // defocus (box blur x3 ~ a Gaussian of the circle of confusion's radius) and motion smear over the exposure
  for (let p = 0; p < 4; p++) {
    if (blurR >= 0.5) for (let k = 0; k < 3; k++) { blurX(planes[p], planes[4], cw, ch, blurR); blurY(planes[4], planes[p], cw, ch, blurR, line); }
    if (smearR >= 0.5) { blurX(planes[p], planes[4], cw, ch, smearR); [planes[p], planes[4]] = [planes[4], planes[p]]; }
  }
  return { x0, y0, cw, ch, planes: planes.slice(0, 4) };
}
// The layer over the composite so far. A pixel past the box takes the box's last column's and row's value (drawLayer);
// where that is 0 the composite stays.
function overlay({ x0, y0, cw, ch, planes: [lr, lg, lb, la] }) {
  const { w, h, R, G, B } = buf, end = ch * cw, zero = (i) => lr[i] === 0 && lg[i] === 0 && lb[i] === 0 && la[i] === 0;
  let below = false;
  for (let i = end - cw; i < end && !below; i++) below = !zero(i);
  for (let y = y0; y < (below ? h : y0 + ch); y++) {
    const o = Math.min(y - y0, ch - 1) * cw, j = y * w + x0;
    for (let x = 0; x < cw; x++) {
      const i = o + x, d = j + x, k = 1 - la[i];
      R[d] = R[d] * k + lr[i]; G[d] = G[d] * k + lg[i]; B[d] = B[d] * k + lb[i];
    }
    const i = o + cw - 1;
    if (x0 + cw === w || zero(i)) continue;
    const k = 1 - la[i], r = lr[i], g = lg[i], b = lb[i];
    for (let d = j + cw; d < (y + 1) * w; d++) { R[d] = R[d] * k + r; G[d] = G[d] * k + g; B[d] = B[d] * k + b; }
  }
}

// The transfer curve 255 v^(1/2.2) for v in 0..1, exactly (enc) and from a table over sqrt(v) in GAMMA_N cells with
// linear interpolation. Over s = sqrt(v) it is 255 s^(1/1.1), concave, so the table is never above it, and in cell j
// below it by no more than 255 / 8 GAMMA_N^-2 (1/1.1) (1 - 1/1.1) (j / GAMMA_N)^(1/1.1 - 2) = 0.0014 j^-1.09: under
// 7e-5 from cell GAMMA_LOW on; the cells before it take enc. A pixel's Y is a mean of its three values and its Cb and Cr
// weigh them with 0.5 at most on each side, so each is off by less than GAMMA_ERR, which also covers the float32 the
// plain form holds Cb and Cr in (2^-17). develop rounds what the table gives and takes the exact value where a rounding
// boundary is that near, so its bytes are the exact curve's.
const GAMMA_N = 4096, GAMMA_LOW = 16, GAMMA_ERR = 1e-4;
let gamma = null;
const enc = (v) => 255 * Math.pow(clamp(v, 0, 1), 1 / 2.2);
const gammaTable = () => Float64Array.from({ length: GAMMA_N + 2 }, (_, i) => 255 * Math.pow((i / GAMMA_N) ** 2, 1 / 2.2));

// Render the scene at lab time t_s (seconds) and frame number `frame` (the noise seed) as width x height linear RGB
// floats (premultiplied composite of the layers), then expose, add noise, apply the transfer curve and return
// [width, height, rows] with rows of YCbCr 4:2:2 bytes (Y0 Cb Y1 Cr), the live-view bank's format.
// scale: the frame is rendered at width/scale x height/scale and each pixel repeated (the live view's cost).
// The rows are parts of one buffer, and output rows drawn from one rendered row are the same array. into: a buffer
// (frameBuffer) for them, whose earlier frame is then gone; else a new one.
// The bytes are those of the plain form of this (test/scene_ref.mjs, which test_scene.mjs compares it with).
// window: the part of the frame to draw, { at: [u, v], part } (its middle in fractions of the frame, v down; its width
// and height as a share of the frame's), drawn at the full width x height, blur and smear enlarged with it (lvarea.mjs
// lvWindow: magnify, the Digital Tele-converter); null: all of it.
export function renderFrame(scene, width, height, t_s, frame, scale = 2, window = null, into = null) {
  const exp = composite(scene, Math.ceil(width / scale), Math.ceil(height / scale), t_s, window);
  return [width, height, develop(exp, frame, width, height, scale, frameBuffer(width, height, scale, into))];
}
// The scene's layers at lab time t_s, or the window of them, into the buffers' linear R, G, B (w x h); returns the
// exposure they take
function composite(scene, w, h, t_s, window = null) {
  const { R, G, B } = buffers(w, h);
  const { focal_mm: f } = scene.lens, exp = exposureOf(scene), lens = { ...scene.lens, aperture: exp.aperture };
  const { at: [u, v], part } = window ?? { at: [0.5, 0.5], part: 1 };
  const mmPerPx = sensorOf(scene)[0] * part / w;
  scene.layers.forEach((layer, n) => {
    const z = layer.depth_m, shift = layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s;
    // world metres per pixel at this layer's distance (pinhole projection)
    const mPerPx = mmPerPx * z / f;
    const blurPx = cocMm(lens, z) / mmPerPx / 2;
    const smearPx = Math.abs(layer.speed * exp.shutter_s) / mPerPx;
    const origin = [(u - 0.5) * (w / part) * mPerPx, (0.5 - v) * (h / part) * mPerPx, part];
    const key = layer.speed ? null : [layer.pattern, w, h, mPerPx, shift, blurPx, n === 0, ...origin, ...(layer.photo ? [photoKey(layer)] : [])].join();
    let drawn;
    if (key !== null && still[n]?.key === key) drawn = still[n].drawn;
    else {
      drawn = drawLayer(layer, n === 0, w, h, mPerPx, shift, blurPx / Math.sqrt(3), smearPx / 2, origin);
      if (key !== null && drawn) drawn.planes = drawn.planes.map((p) => p.slice(0, drawn.cw * drawn.ch));
      still[n] = key === null ? null : { key, drawn };
    }
    if (n === 0) [R, G, B].forEach((p, c) => p.set(drawn.planes[c]));
    else if (drawn) overlay(drawn);
  });
  return exp;
}
// A-HDRMERGE-1 (docs/hle-gaps/4.3.md 4.3.79; the lab's own arithmetic, no firmware evidence): one picture of a merge's
// captures views ({scene, t, window}: the scene at the capture's exposure, its lab time, the part of the frame taken, the
// Digital Tele-converter's, null: all of it), as renderFrame's result. Each capture
// is composited and held to the sensor's range, 0 to 1; a pixel is the sum of the captures that do not clip it over the
// sum of their exposures (a clipped capture has a channel at 1 or more; the shortest always counts, held at 1), times
// the captures' mean exposure in EV. That reaches past 1 by mean / shortest at most, M, and the brightest channel v
// goes through v (1 + v / M^2) / (1 + v), which is v near 0 and 1 at M, the other two with it. Then renderFrame's noise (one
// frame's, at the ISO of the first) and transfer curve
export function mergeFrame(views, width, height, frame, scale = 2) {
  const w = Math.ceil(width / scale), h = Math.ceil(height / scale), n = w * h;
  const sum = [0, 1, 2].map(() => new Float32Array(n)), weight = new Float32Array(n);
  const exps = views.map((v) => exposureOf(v.scene)), low = Math.min(...exps.map((e) => e.exposure));
  const mean = 2 ** (exps.reduce((a, e) => a + Math.log2(e.exposure), 0) / exps.length), M = mean / low;
  const order = views.map((_, k) => k).sort((a, b) => exps[a].exposure - exps[b].exposure);
  for (const [j, k] of order.entries()) {
    const g = composite(views[k].scene, w, h, views[k].t, views[k].window).exposure, { R, G, B } = buf;
    for (let i = 0; i < n; i++) {
      const r = R[i] * g, v = G[i] * g, b = B[i] * g;
      if (j && (r >= 1 || v >= 1 || b >= 1)) continue;
      sum[0][i] += Math.min(r, 1); sum[1][i] += Math.min(v, 1); sum[2][i] += Math.min(b, 1); weight[i] += g;
    }
  }
  const { R, G, B } = buf;
  for (let i = 0; i < n; i++) {
    const c = mean / weight[i], r = sum[0][i] * c, v = sum[1][i] * c, b = sum[2][i] * c, m = Math.max(r, v, b), k = (1 + m / (M * M)) / (1 + m);
    R[i] = r * k; G[i] = v * k; B[i] = b * k;
  }
  return [width, height, develop({ ...exps[0], exposure: 1 }, frame, width, height, scale, frameBuffer(width, height, scale))];
}
// the buffer of a width x height frame's rows: kept, where it is one of that size, else a new one
export function frameBuffer(width, height, scale = 2, kept = null) {
  const bytes = 2 * width * Math.ceil(height / scale);
  return kept?.length === bytes ? kept : new Uint8Array(bytes);
}
// The composite's exposure, noise, transfer curve (gamma 1/2.2) and full-range BT.601, a row at a time: the output rows.
const luma = (r, g, b) => clamp(Math.round(0.299 * r + 0.587 * g + 0.114 * b), 0, 255);
const cbOf = (r, g, b) => 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, crOf = (r, g, b) => 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
const exact = (i, gain, n, of) => of(enc(buf.R[i] * gain + n), enc(buf.G[i] * gain + n), enc(buf.B[i] * gain + n));
function develop(exp, frame, width, height, scale, bytes) {
  const { w, h, R, G, B, noise } = buf, T = gamma ??= gammaTable(), near = GAMMA_ERR, far = 1 - GAMMA_ERR;
  const sigma = 0.002 + 0.004 * Math.sqrt(exp.iso / 100), gain = exp.exposure;
  const Yp = new Uint8Array(w), Cb = new Float64Array(w), Cr = new Float64Array(w);
  const col = Int32Array.from({ length: width + 1 }, (_, x) => Math.min(w - 1, Math.floor(x / scale)));
  const rows = [], paired = scale === 2 && width % 2 === 0;       // paired: the two pixels of an output pair are one
  let seed = (frame * 2654435761) | 0 || 1;           // xorshift32, three draws a pixel
  for (let sy = 0, y = 0; sy < h; sy++) {
    const o = sy * w, row = bytes.subarray(2 * width * sy, 2 * width * (sy + 1));
    for (let x = 0; x < w; x++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      let sum = seed >>> 0;
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      sum += seed >>> 0;
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      sum += seed >>> 0;
      const n = (sum / 4294967296 - 1.5) * sigma, i = o + x;     // (the sum of three 32-bit draws is exact)
      noise[x] = n;
      const vr = R[i] * gain + n, vg = G[i] * gain + n, vb = B[i] * gain + n;
      const sr = vr <= 0 ? 0 : vr >= 1 ? GAMMA_N : Math.sqrt(vr) * GAMMA_N, jr = sr | 0;
      const sg = vg <= 0 ? 0 : vg >= 1 ? GAMMA_N : Math.sqrt(vg) * GAMMA_N, jg = sg | 0;
      const sb = vb <= 0 ? 0 : vb >= 1 ? GAMMA_N : Math.sqrt(vb) * GAMMA_N, jb = sb | 0;
      const r = jr >= GAMMA_LOW || sr === 0 ? T[jr] + (T[jr + 1] - T[jr]) * (sr - jr) : enc(vr);
      const g = jg >= GAMMA_LOW || sg === 0 ? T[jg] + (T[jg + 1] - T[jg]) * (sg - jg) : enc(vg);
      const b = jb >= GAMMA_LOW || sb === 0 ? T[jb] + (T[jb + 1] - T[jb]) * (sb - jb) : enc(vb);
      const l = 0.299 * r + 0.587 * g + 0.114 * b + 0.5, li = l | 0, lf = l - li;
      const luminance = lf > near && lf < far ? li : exact(i, gain, n, luma);
      const u = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, v = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (!paired) { Yp[x] = luminance; Cb[x] = u; Cr[x] = v; continue; }
      const cb = u + 0.5, bi = cb | 0, bf = cb - bi, cr = v + 0.5, ri = cr | 0, rf = cr - ri;
      row[4 * x] = row[4 * x + 2] = luminance;
      row[4 * x + 1] = bf > near && bf < far ? bi : exactMean(i, i, gain, n, n, cbOf);
      row[4 * x + 3] = rf > near && rf < far ? ri : exactMean(i, i, gain, n, n, crOf);
    }
    if (!paired) for (let x = 0; x < width; x += 2) {
      const x0 = col[x], x1 = col[x + 1];
      const cb = (Cb[x0] + Cb[x1]) / 2 + 0.5, bi = cb | 0, bf = cb - bi, cr = (Cr[x0] + Cr[x1]) / 2 + 0.5, ri = cr | 0, rf = cr - ri;
      row[2 * x] = Yp[x0];
      row[2 * x + 1] = bf > near && bf < far ? bi : exactMean(o + x0, o + x1, gain, noise[x0], noise[x1], cbOf);
      row[2 * x + 2] = Yp[x1];
      row[2 * x + 3] = rf > near && rf < far ? ri : exactMean(o + x0, o + x1, gain, noise[x0], noise[x1], crOf);
    }
    for (; y < height && Math.min(h - 1, Math.floor(y / scale)) === sy; y++) rows.push(row);     // its output rows
  }
  return rows;
}
const exactMean = (i0, i1, gain, n0, n1, of) => clamp(Math.round((Math.fround(exact(i0, gain, n0, of)) + Math.fround(exact(i1, gain, n1, of))) / 2), 0, 255);

// a picture's layer as a pattern: its light where drawPhoto puts it in a frame `width` m wide
function photoLight(layer, width, aspect) {
  const w = PHOTO_COLS, h = Math.round(w * aspect), m = width / w, planes = Array.from({ length: 4 }, () => new Float64Array(w * h));
  drawPhoto(layer, w, h, m, Float64Array.from({ length: w }, (_, x) => (x - w / 2) * m), planes);
  return (X, Y, o) => {
    const i = clamp(Math.floor(h / 2 - Y / m), 0, h - 1) * w + clamp(Math.floor(X / m + w / 2), 0, w - 1);
    for (let c = 0; c < 4; c++) o[c] = planes[c][i];
  };
}

// The light a meter sees at lab time t_s (camapp.mjs S-METER): {cells, spot, linked}, the mean linear light of rows x
// cols cells over the middle `field` ([width, height], fractions of the frame), row by row from the top left, and of
// the middle area `spot` (the same), each relative to the scene's level (1: mid-grey under the scene's EV). linked: an
// area of the spot's size with its middle at `at` ([x, y], fractions of the frame from its middle, x to the right, y
// down), moved into the frame where it would leave it; null without one. aspect: the rendered frame's height over its
// width. The layers' patterns are sampled METER_TAPS x METER_TAPS times a cell and SPOT_TAPS x SPOT_TAPS times the
// spot, without the blur, which moves no light at this scale, and without exposure or noise. The three colours count as
// in the AE unit's Y: its gains for R, Gr, Gb and B, 119, 117, 117 and 41 (E143 0x50554f20..0x50554f37, D). The user's
// picture is drawn once, PHOTO_COLS columns over the frame, and read there.
const METER_TAPS = 6, SPOT_TAPS = 24, PHOTO_COLS = 640, Y_GAIN = [119, 234, 41].map((g) => g / 394);
export function sceneLight(scene, t_s, aspect, { cols, rows, field, spot, at: place = null }) {
  const px = new Float64Array(4), layers = [...scene.layers].reverse().map((l) => {
    const width = sensorOf(scene)[0] * l.depth_m / scene.lens.focal_mm;          // the frame's width on this layer, m
    return { pat: l.photo ? photoLight(l, width, aspect) : PATTERNS[l.pattern], moves: !!l.speed, width, span: width * 1.25, shift: l.x_m ? l.speed * t_s + l.x_m : l.speed * t_s };
  });
  const at = (u, v) => {                                                          // u to the right, v down, from the frame's middle
    let sum = 0, through = 1;
    for (const { pat, moves, width, span, shift } of layers) {
      let X = u * width - shift;
      if (moves) X = ((X % span) + span * 1.5) % span - span / 2;
      pat(X, -v * width * aspect, px);
      sum += through * px[3] * (Y_GAIN[0] * px[0] + Y_GAIN[1] * px[1] + Y_GAIN[2] * px[2]);
      through *= 1 - px[3];
      if (through <= 0) break;
    }
    return sum;
  };
  const mean = (u0, v0, w, h, n) => {
    let sum = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum += at(u0 + w * (i + 0.5) / n, v0 + h * (j + 0.5) / n);
    return sum / (n * n) / MID_GREY;
  };
  const [w, h] = [field[0] / cols, field[1] / rows];
  const cells = Float64Array.from({ length: rows * cols }, (_, k) => mean(-field[0] / 2 + w * (k % cols), -field[1] / 2 + h * Math.floor(k / cols), w, h, METER_TAPS));
  const area = (at) => mean(...at.map((c, i) => clamp(c - spot[i] / 2, -0.5, 0.5 - spot[i])), spot[0], spot[1], SPOT_TAPS);
  return { cells, spot: area([0, 0]), linked: place && area(place) };
}

// The S1 stand-in's focus at lab time t_s: the nearest opaque layer under the AF point (its distance), or null when
// nothing is there closer than infinity that the lens can focus on (nearer than the minimum focus distance). aspect:
// the rendered frame's height over its width. window: renderFrame's; the AF point is a fraction of what it shows.
export function focusAt(scene, t_s = 0, aspect = 2 / 3, window = null) {
  const [fx, fy] = window === null ? scene.af_point : scene.af_point.map((c, i) => window.at[i] + (c - 0.5) * window.part);
  const px = new Float64Array(4);
  for (const layer of [...scene.layers].reverse()) {
    const width = sensorOf(scene)[0] * layer.depth_m / scene.lens.focal_mm;      // the frame's width on this layer, m
    let X = (fx - 0.5) * width - (layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s);
    const span = width * 1.25;
    if (layer.speed) X = ((X % span) + span * 1.5) % span - span / 2;
    const Y = (0.5 - fy) * width * aspect;
    PATTERNS[layer.pattern](X, Y, px);
    if (px[3] > 0.5) return layer.depth_m >= MIN_FOCUS_M ? layer.depth_m : null;
  }
  return null;
}

// The subjects of the patterns, for subject.mjs (S-DML's records, S-SUBJECT): the class a camera's subject detection
// would put the pattern in and its extent on the layer's plane [X0, Y0, X1, Y1] (m, the pattern's own coordinates),
// and the extents of its parts, by name. The rider's two-wheeler stands for a motorsport subject (the harness's choice:
// the scene is synthetic); its extent runs from the wheels' outer edges and their bottom to the top of the head,
// without the ground strip; it has no part. The racer is a motorcycle with its rider, a motorsport subject too, from
// the tyres' outer edges and bottom to the helmet's top, with the helmet as its part. The ball is no class's.
// The user's picture has none: nothing looks for one in it.
export const SUBJECTS = {
  rider: { subject: 'motorsports', extent: [-0.9, -1.6, 0.9, 0.29] },
  racer: { subject: 'motorsports', extent: [-1.02, -1.6, 1.02, 0.03], parts: { helmet: [0.07, -0.27, 0.37, 0.03] } },
};
// The subjects visible at lab time t_s: for each layer whose pattern is a subject, each copy of it (a moving layer
// wraps around, so two copies can be in the frame at once) that overlaps the frame, as { layer, subject, box, area,
// parts } with box [u0, v0, u1, v1] in fractions of the frame (u to the right, v down), clipped to it, area its clipped
// area, and parts {name: box} of the parts that overlap the frame, each clipped the same way (none: {}).
// aspect: the rendered frame's height over its width. The projection is renderFrame's and focusAt's.
export function subjectsAt(scene, t_s = 0, aspect = 2 / 3) {
  const out = [];
  for (const layer of scene.layers) {
    const sub = SUBJECTS[layer.pattern];
    if (!sub) continue;
    const width = sensorOf(scene)[0] * layer.depth_m / scene.lens.focal_mm, height = width * aspect;   // the frame on this layer, m
    const shift = layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s, span = width * 1.25;
    // the pattern at X shows at frame X + shift + k span for the k that wrap it into view (k = 0 for a still layer)
    const ks = layer.speed ? [-1, 0, 1].map((d) => Math.round(-shift / span) + d) : [0];
    // a copy is drawn from -span / 2 to span / 2 of its own coordinates alone (drawLayer's wrap): what of the pattern
    // lies past that, once the frame is narrower on the layer than about its extent, is not in the picture
    const half = layer.speed ? span / 2 : Infinity;
    for (const k of ks) {
      const off = shift + k * span;
      const place = ([X0, Y0, X1, Y1]) => {
        const u0 = 0.5 + (Math.max(X0, -half) + off) / width, u1 = 0.5 + (Math.min(X1, half) + off) / width;
        const v0 = 0.5 - Y1 / height, v1 = 0.5 - Y0 / height;
        return [clamp(u0, 0, 1), clamp(v0, 0, 1), clamp(u1, 0, 1), clamp(v1, 0, 1)];
      };
      const box = place(sub.extent), area = (box[2] - box[0]) * (box[3] - box[1]);
      if (!(area > 0)) continue;
      const parts = {};
      for (const [name, extent] of Object.entries(sub.parts ?? {})) {
        const p = place(extent);
        if (p[2] > p[0] && p[3] > p[1]) parts[name] = p;
      }
      out.push({ layer: layer.name, subject: sub.subject, box, area, parts });
    }
  }
  return out;
}

// What the page shows next to the frame: the exposure in use and the circle of confusion of each layer.
export function sceneReport(scene) {
  const e = exposureOf(scene), lens = { ...scene.lens, aperture: e.aperture };
  return {
    preset: scene.preset, ev: scene.ev, ...(scene.meter ? { meter: scene.meter } : {}), af: scene.af, af_point: scene.af_point,
    ...(scene.layers[0]?.photo ? { photo: { ...scene.layers[0].photo } } : {}),       // the user's picture: its digest and size
    lens: { ...scene.lens },
    exposure: { mode: scene.exposure.mode, shutter_s: e.shutter_s, aperture: e.aperture, iso: e.iso, comp_ev: scene.exposure.comp_ev, ev_offset: +e.ev_offset.toFixed(2), clipped: e.clipped },
    layers: scene.layers.map((l) => ({ name: l.name, depth_m: l.depth_m, speed: l.speed, coc_mm: +cocMm(lens, l.depth_m).toFixed(4) })),
  };
}
