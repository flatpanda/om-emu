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
// the exposure time. The noise is a sensor's, shot and read noise by the light and the ISO, in each colour by itself
// (A-SCENENOISE-1, scenenoise.mjs), seeded by the frame number; noise 'off' leaves it out. In auto, once the
// camera has planned (camapp.mjs S-EXPOSE sets exposure.camera), the shutter time, f-number and ISO are the camera's:
// the firmware's own exposure plan for the scene's EV, and the scene's aperture, ISO and compensation are not used.
// With a lens asked for (mountLens: the lens model option's, lenses.mjs) the thin lens keeps to that lens: its focal
// length to the lens's range, its widest f-number to the lens's at the zoom step nearest the focal length (a variable-
// aperture zoom's follows the focal length), and a set aperture wider than that is held at it.
// A picture of the user's own can be the scene instead of the patterns (a change's photo, the preset 'photo';
// scenephoto.mjs): one opaque layer at PHOTO_M metres, the picture on a mid-grey wall, as wide as fills the frame at the
// focal length the lens then has (or photo_mm). The scene holds its digest and size, never its pixels.
// Any scene can be given subjects of its own (a change's subject; scenesubjects.mjs: a racing car, an airliner, a
// locomotive, a bird, a dog, a cat, a person), each a layer more, at a distance, a place in the frame and a speed; in the
// user's picture a box can be marked instead, as holding a subject of a kind. The added layers come after the scene's
// own, whose numbers stay, and once there is one the layers are drawn, metered and focused on by their distances.

import { stepOf } from './lenses.mjs';
import { NORMAL, rootNoise, blotches } from './scenenoise.mjs';
import { PARK, PARK_EXTENTS } from './scenepark.mjs';
import { RACE, RACE_EXTENTS, RACERS } from './scenerace.mjs';
import { FocusMerge, stackWindow } from './focusstack.mjs';
import { SURROUND, photoDoc, photoKept, photoKey, drawPhoto } from './scenephoto.mjs';
import { DRAWN, drawnFor } from './scenesubjects.mjs';

const SENSOR_MM = [17.4, 13.0];                  // Four Thirds image area (17.4 x 13.0 mm)
const sensorOf = (scene) => scene.lens.mount?.sensor_mm ?? SENSOR_MM;   // (a built-in lens's body: its own)
const MIN_FOCUS_M = 0.25;
export const LIVE_VIEW_SHUTTER = [1 / 8000, 1 / 30];    // the auto exposure's shutter range for the live view

const PHOTO_M = 3;                               // the user's picture stands where the test chart does

const PRESETS = {
  // a park (scenepark.mjs): a lake under hills far away, trees in the middle, a signpost close by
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
  // each with a part (the rider's helmet) for subject detection; the track is under both (layersByDepth), and last in the
  // list, after the added subjects too (putSubject), so that every other layer has the number it had before there was a
  // track: a session's log and a script change a layer by its number
  race: [
    { name: 'background', depth_m: 200, speed: 0, pattern: 'sky' },
    { name: 'far', depth_m: 14, speed: 3, x_m: -2.4, pattern: 'chaser' },
    { name: 'near', depth_m: 8, speed: 4, x_m: 1.2, pattern: 'racer' },
    { name: 'track', depth_m: 12, speed: 0, pattern: 'track', ground: true },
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
    // (exposure.noise: 'off': frames without the sensor's noise; absent: with it)
    // (meter: 'frame': the camera meters the frame itself, S-METER; without it, 'ev', it reads the scene's EV)
    // (hot_pixels: true: a still has the lab's hot pixels, A-HOTPIX-1, hotpix.mjs)
    // (light: the colour temperature of the scene's light in K, A-SCENELIGHT-1; absent: a picture has no cast)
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
// The scene with its mounted lens at focal_mm at lab time t_s, as S-ZOOMDRV moves it (play.mjs zoom_tick): a new scene, so
// that the one a step has recorded keeps its focal length
export function zoomTo(scene, focal_mm, t_s = 0) {
  return goOn(mountFollow({ ...scene, lens: { ...scene.lens, focal_mm, mount: { ...scene.lens.mount } }, exposure: { ...scene.exposure } }), scene, t_s);
}
const num = (v, lo, hi, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new RangeError(`scene: ${what} ${JSON.stringify(v)}: a number from ${lo} to ${hi}`);
  return v;
};
// A copy of scene with the changes of `change` applied, every value checked (an input from the page). t_s: the lab time
// of the change (s), where an added subject that moves is at the place asked for.
export function applySceneChange(scene, change, t_s = 0) {
  if (change === null || typeof change !== 'object' || Array.isArray(change)) throw new RangeError('scene: a change is an object');
  const s = structuredClone(scene);
  for (const [k, v] of Object.entries(change)) {
    if (k === 'photo') {
      const photo = photoDoc(v);
      s.preset = 'photo';
      s.layers = [{ name: 'picture', depth_m: PHOTO_M, speed: 0, pattern: 'photo', photo: { ...photo, ...(photoKept(photo) ? {} : { missing: true }) }, width_m: 0 }];
    } else if (k === 'photo_mm') num(v, 1, 2000, 'photo_mm');              // (the picture's width: after the loop)
    else if (k === 'subject') subjectDoc(v);                                 // (added after the loop: at the lens's focal length)
    else if (k === 'preset' && v === 'photo') throw new RangeError('scene: preset "photo": the user\'s picture comes with its own field, photo');
    else if (k === 'preset') {
      if (!Object.hasOwn(PRESETS, v)) throw new RangeError(`scene: preset ${JSON.stringify(v)}: one of ${Object.keys(PRESETS).join(', ')}`);
      s.preset = v; s.layers = PRESETS[v].map((l) => ({ ...l }));
    } else if (k === 'ev') s.ev = num(v, -6, 20, 'ev');
    else if (k === 'focal_mm') s.lens.focal_mm = s.lens.mount ? num(v, 1, 2000, 'focal_mm') : num(v, 7, 400, 'focal_mm');   // (a mounted lens: held to its range below)
    else if (k === 'aperture') s.lens.aperture = s.lens.mount ? num(v, 0.7, 64, 'aperture') : num(v, s.lens.max_aperture, s.lens.min_aperture, 'aperture');
    else if (k === 'focus_m') { s.lens.focus_m = num(v, MIN_FOCUS_M, 10000, 'focus_m'); s.af = 'idle'; }
    else if (k === 'hot_pixels') { if (v !== 'on' && v !== 'off' && typeof v !== 'boolean') throw new RangeError(`scene: hot_pixels ${JSON.stringify(v)}: on or off`); if (v === 'on' || v === true) s.hot_pixels = true; else delete s.hot_pixels; }
    else if (k === 'light') { const K = v === 'neutral' ? null : kelvinOf(v); if (K === null) delete s.light; else s.light = K; }
    else if (k === 'meter') { if (v !== 'ev' && v !== 'frame') throw new RangeError(`scene: meter ${JSON.stringify(v)}: ev or frame`); if (v === 'ev') delete s.meter; else s.meter = v; }
    else if (k === 'mode') { if (v !== 'auto' && v !== 'manual') throw new RangeError(`scene: mode ${JSON.stringify(v)}: auto or manual`); s.exposure.mode = v; }
    else if (k === 'shutter_s') s.exposure.shutter_s = num(v, 1 / 32000, 60, 'shutter_s');
    else if (k === 'iso') s.exposure.iso = num(v, 64, 102400, 'iso');
    else if (k === 'comp_ev') s.exposure.comp_ev = num(v, -5, 5, 'comp_ev');
    else if (k === 'noise') { if (v !== 'on' && v !== 'off') throw new RangeError(`scene: noise ${JSON.stringify(v)}: on or off`); if (v === 'on') delete s.exposure.noise; else s.exposure.noise = v; }
    else if (k === 'af_point') {
      if (!Array.isArray(v) || v.length !== 2) throw new RangeError('scene: af_point is [x, y]');
      s.af_point = [num(v[0], 0, 1, 'af_point x'), num(v[1], 0, 1, 'af_point y')];
    } else if (k === 'layer') {
      const { index, ...f } = v ?? {};
      if (!Number.isInteger(index) || index < 0 || index >= s.layers.length) throw new RangeError(`scene: layer index ${JSON.stringify(index)}`);
      for (const [lk, lv] of Object.entries(f)) {
        if (lk === 'depth_m') s.layers[index].depth_m = num(lv, MIN_FOCUS_M, 10000, 'depth_m');
        else if (lk === 'speed') s.layers[index].speed = num(lv, -50, 50, 'speed');
        else if ((lk === 'x_m' || lk === 'y_m') && s.layers[index].subject) s.layers[index][lk] = num(lv, -1e6, 1e6, lk);
        else throw new RangeError(`scene: layer field ${JSON.stringify(lk)}`);
      }
    } else throw new RangeError(`scene: unknown field ${JSON.stringify(k)}`);
  }
  mountFollow(s, Object.hasOwn(change, 'aperture') ? s.lens.aperture : undefined);
  goOn(s, scene, t_s);
  if (Object.hasOwn(change, 'photo') || Object.hasOwn(change, 'photo_mm')) fitPhoto(s, change.photo_mm ?? s.lens.focal_mm);
  if (Object.hasOwn(change, 'subject')) putSubject(s, change.subject, t_s);
  return s;
}
// A change's subject, checked: null or 'none' (takes the added ones and the marks away), or { kind (scenesubjects.mjs
// DRAWN), depth_m (without it: as far as shows it in SUBJECT_SHARE of the frame), speed (m/s, 0), at: [u, v] (its middle
// in fractions of the frame, v down: SUBJECT_AT; the middle of its face where it has one and is higher than the frame) or
// in its place x_m, y_m (m from the frame's middle on its plane, at lab time 0) }; or, where the scene is the user's
// picture, { kind, box: [u0, v0, u1, v1] } in fractions of the picture: a subject of that kind which the picture shows
const SUBJECT_SHARE = 0.45, SUBJECTS_MAX = 8;    // (8: the subjects MDET keeps, src/fw/models.mjs subject.table)
export const SUBJECT_AT = [0.25, 0.7];           // on the park's meadow: the signpost stands in the middle (the pages' sliders start there too)
function subjectDoc(v) {
  if (v === null || v === 'none') return null;
  if (typeof v !== 'object' || Array.isArray(v)) throw new RangeError('scene: subject is an object {kind, ...} or none');
  const { kind, ...f } = v, pair = (a, n, what) => { if (!Array.isArray(a) || a.length !== n) throw new RangeError(`scene: ${what}`); a.forEach((x) => num(x, 0, 1, what)); };
  drawnFor(kind);
  for (const [k, x] of Object.entries(f)) {
    if (k === 'depth_m') num(x, MIN_FOCUS_M, 10000, 'subject depth_m');
    else if (k === 'speed') num(x, -50, 50, 'subject speed');
    else if (k === 'x_m' || k === 'y_m') num(x, -1e6, 1e6, `subject ${k}`);
    else if (k === 'at') pair(x, 2, 'subject at is [x, y], fractions of the frame');
    else if (k === 'box') {
      pair(x, 4, 'subject box is [x0, y0, x1, y1], fractions of the picture');
      if (!(x[2] > x[0] && x[3] > x[1])) throw new RangeError(`scene: subject box ${JSON.stringify(x)}: left, top, right, bottom`);
    } else throw new RangeError(`scene: subject field ${JSON.stringify(k)}`);
  }
  if (f.at && (f.x_m !== undefined || f.y_m !== undefined)) throw new RangeError('scene: subject at and x_m, y_m: one of the two');
  if (f.box && Object.keys(f).length > 1) throw new RangeError('scene: subject box: a mark in the picture has no other field than its kind');
  return v;
}
function putSubject(s, change, t_s) {
  const v = subjectDoc(change), photo = s.layers.find((l) => l.photo);
  if (v === null) {
    s.layers = s.layers.filter((l) => !l.subject);
    if (photo) delete photo.marks;
    return;
  }
  const n = s.layers.filter((l) => l.subject).length + (photo?.marks?.length ?? 0), { kind, speed = 0 } = v;
  if (n >= SUBJECTS_MAX) throw new RangeError(`scene: ${n} subjects: no more than ${SUBJECTS_MAX}`);
  if (v.box) {
    if (!photo) throw new RangeError('scene: subject box: the scene is no picture (photo)');
    photo.marks = [...(photo.marks ?? []), { kind, box: [...v.box] }];
    return;
  }
  const [X0, Y0, X1, Y1] = DRAWN[kind].extent, [sw] = sensorOf(s), mm = (m) => Math.round(m * 1000) / 1000;
  const depth_m = v.depth_m ?? clamp(+(Math.max(X1 - X0, (Y1 - Y0) / 0.75) * s.lens.focal_mm / (sw * SUBJECT_SHARE)).toPrecision(3), MIN_FOCUS_M, 10000);
  const width = sw * depth_m / s.lens.focal_mm, [u, w] = v.at ?? SUBJECT_AT;
  const same = s.layers.filter((l) => l.subject === kind).length, { face } = DRAWN[kind], [mx, my] = face && Y1 - Y0 > width * 0.75 ? face.middle : [0, 0];
  // (before the ground, which stays the last of the list: PRESETS.race)
  const ground = s.layers.findIndex((l) => l.ground);
  s.layers.splice(ground < 0 ? s.layers.length : ground, 0, { name: same ? `${kind} ${same + 1}` : kind, depth_m, speed, pattern: kind, subject: kind,
    x_m: v.x_m ?? mm((u - 0.5) * width - mx - speed * t_s), y_m: v.y_m ?? mm((0.5 - w) * width * 0.75 - my) });
}
// The layers from the farthest to the nearest: as they are listed, until the scene has a subject of its own; then by
// their distances, the first (the background, which fills the frame) at the bottom. A layer that is the ground others
// stand on (ground: true, the race's track) comes next after it, whatever its distance: it shows what lies nearer and
// farther than that too
export function layersByDepth({ layers }) {
  if (!layers.some((l) => l.subject || l.ground)) return layers;
  const [under, over] = [true, false].map((is) => layers.slice(1).filter((l) => !!l.ground === is));
  return [layers[0], ...under, ...(layers.some((l) => l.subject) ? over.sort((a, b) => b.depth_m - a.depth_m) : over)];
}
// How far a moving layer goes until it comes round again (m), where the frame is `width` m wide on it: 1.25 frame widths,
// and an added subject, or one of the race's motorcycles, at least the frame's width and its own, so that it is never cut nor there twice. A copy is drawn from half of
// that before the pattern's middle to half of it after (onRound, a place X m to the right of the middle)
export const roundOf = (layer, width) => {
  const own = layer.subject ? DRAWN[layer.subject].extent : Object.hasOwn(RACERS, layer.pattern) ? RACE_EXTENTS[layer.pattern][0] : null;
  return own ? Math.max(width * 1.25, width + 2 * Math.max(-own[0], own[2])) : width * 1.25;
};
const onRound = (X, span) => ((X % span) + span * 1.5) % span - span / 2;
// After a change of the speed, the distance or the focal length: an added subject that moves or moved goes on from where
// the scene before, `from`, showed it at lab time t_s, however often it had gone round
function goOn(s, from, t_s) {
  s.layers = s.layers.map((l, i) => {
    const was = from.layers[i];
    if (!l.subject || !was?.subject || l.x_m !== was.x_m || !(l.speed || was.speed)) return l;
    if (l.speed === was.speed && l.depth_m === was.depth_m && s.lens.focal_mm === from.lens.focal_mm) return l;
    const x = was.speed ? onRound(was.speed * t_s + was.x_m, roundOf(was, sensorOf(from)[0] * was.depth_m / from.lens.focal_mm)) : was.x_m;
    return { ...l, x_m: x - l.speed * t_s };
  });
  return s;
}
// The way a layer's drawing looks: an added subject that moves to the left is drawn mirrored (-1)
const facing = (layer) => (layer.subject && layer.speed < 0 ? -1 : 1);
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

// A capture's view ({scene, frame_no, ..}, play.mjs scene_capture) for a Bayer frame, where each photosite has its own
// noise (rawscene.mjs): { view: the same without the picture's noise, noise: { iso, seed }, null with noise off }
export function rawView(view) {
  if (!view) return { view, noise: null };
  const { exposure } = view.scene;
  return { view: { ...view, scene: { ...view.scene, exposure: { ...exposure, noise: 'off' } } },
    noise: exposure.noise === 'off' ? null : { iso: exposureOf(view.scene).iso, seed: view.frame_no } };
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
  const exposure = 2 ** scene.ev * t * (iso / 100) / (N * N) * 2 ** (cam?.ease ?? 0);    // (ease: on its way to the plan's, S-AESMOOTH)
  const ev = Math.log2(exposure);
  return { shutter_s: t, aperture: N, iso, exposure, ev_offset: ev, clipped: ev < -2 ? 'under' : ev > 2 ? 'over' : null, ...(scene.exposure.noise ? { noise: scene.exposure.noise } : {}) };
}

// An exposure from the camera's APEX codes (Tv and Sv in 1/256, Av in 1/256 of a step of F^2): { shutter_s, aperture, iso }
export const apexExposure = (tv, av, sv) => ({ shutter_s: 2 ** (-tv / 256), aperture: 2 ** (av / 512), iso: 3.125 * 2 ** (sv / 256) });

// The shutter time that puts mid-grey at mid-grey at an aperture and ISO, held to the live view's range
export const meteredShutter = (scene, N, iso) => clamp(N * N / (2 ** scene.ev * iso / 100), ...LIVE_VIEW_SHUTTER);

// The lens as it is used: the f-number of the exposure in use (the camera's in auto once it has planned), or where the
// body's lens driver runs the one the aperture stands at (exposure.camera.open, play.mjs aperture_follow: wide open in
// the live view until the driver stops it down, docs/hle-gaps/4.7.md 4.7.70). The brightness stays the plan's: the live
// view's gain makes up for the open aperture (I).
const lensInUse = (scene) => {
  const { mode, camera } = scene.exposure;
  return { ...scene.lens, aperture: (mode === 'auto' && camera?.open) || exposureOf(scene).aperture };
};
// The circle of confusion of a layer at z (m), in mm on the sensor.
export function cocMm(lens, z) {
  const f = lens.focal_mm, s = Math.max(lens.focus_m * 1000, f + 1), zz = z * 1000;
  return f * f / (lens.aperture * (s - f)) * Math.abs(zz - s) / zz;
}

// ---- patterns: reflectance [r, g, b] in 0..1 and opacity, at world coordinates (m) on the layer's plane, written
// into o[0..3] (r, g, b, opacity; a transparent point writes 0, 0, 0, 0). They write into a caller's buffer rather
// than return arrays: renderFrame calls them once per pixel per layer, and one that has a `strip` a row at a time (the
// same result). A fourth argument, the size of a pixel there (m; none: a point), is for those that draw finer than that.
export const MID_GREY = 0.18;                           // the reflectance of the scene's level: what EV100 is measured on
const put = (o, r, g, b, a) => { o[0] = r; o[1] = g; o[2] = b; o[3] = a; };
// (Math.hypot, slow, only inside the circle's square: a hypotenuse is no shorter than a side)
const disc = (dx, dy, r) => Math.abs(dx) < r && Math.abs(dy) < r && Math.hypot(dx, dy) < r;
const ring = (X, Y, cx, cy, r0, r1) => { const dx = X - cx, dy = Y - cy; return disc(dx, dy, r1) && Math.hypot(dx, dy) > r0; };
export const PATTERNS = {
  ...PARK,                                       // sky, trees, post, rider, ball (scenepark.mjs)
  ...RACE,                                       // racer, chaser, track (scenerace.mjs)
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
  ...Object.fromEntries(Object.entries(DRAWN).map(([k, d]) => [k, d.pattern])),     // the added subjects' (scenesubjects.mjs)
};

// Where a pattern can be opaque: rectangles [X0, Y0, X1, Y1] (m, the pattern's coordinates, a centimetre wider than the
// shapes above) outside which it is transparent, so renderFrame does not ask it there. None: opaque everywhere.
const INF = Infinity;
export const EXTENTS = {
  ...PARK_EXTENTS,
  ...RACE_EXTENTS,
  ...Object.fromEntries(Object.entries(DRAWN).map(([k, { extent, pattern: { reach } }]) => [k, [extent.map((v, i) => v + (i < 2 ? -reach : reach))]])),
};

// Separable box blur of radius r >= 0.5 (pixels, fractional by blending) of a w x h float plane, src into dst: along x
// (blurX) or y (blurY), the edge pixels repeated. Per line: sum the running sum over [i - ri, i + ri], plus frac of the
// two next ones. A line's operations and their order are fixed (the frames are pinned by their bytes). blurY keeps one
// sum per column and goes row by row, for the cache, four rows at a time, so that a column's sum is read and written once
// for the four; past the last row it writes that row again, the right one last.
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
  for (let y = 0; y < h; y += 4) {
    const o0 = y * w, o1 = row(y + 1), o2 = row(y + 2), o3 = row(y + 3), a = row(y - ri - 1), p0 = row(y - ri), p1 = row(y - ri + 1), p2 = row(y - ri + 2), p3 = row(y - ri + 3);
    const q0 = row(y + ri + 1), q1 = row(y + ri + 2), q2 = row(y + ri + 3), q3 = row(y + ri + 4);
    for (let x = 0; x < w; x++) {
      const b0 = src[q0 + x], b1 = src[q1 + x], b2 = src[q2 + x], b3 = src[q3 + x], c0 = src[p0 + x], c1 = src[p1 + x], c2 = src[p2 + x];
      const s0 = sums[x], s1 = s0 + (b0 - c0), s2 = s1 + (b1 - c1), s3 = s2 + (b2 - c2);
      dst[o3 + x] = (s3 + frac * (c2 + b3)) * norm; dst[o2 + x] = (s2 + frac * (c1 + b2)) * norm;
      dst[o1 + x] = (s1 + frac * (c0 + b1)) * norm; dst[o0 + x] = (s0 + frac * (src[a + x] + b0)) * norm;
      sums[x] = s3 + (b3 - src[p3 + x]);
    }
  }
}

// renderFrame's buffers, kept between frames: the composite R, G, B, five planes (a layer's r, g, b, opacity and the
// blur's other side), a line of sums and columns. And the blurred planes of the layers that stand still, by the
// layer's place in the stack: such a layer is drawn again only when its key (all it is drawn from) changes.
let buf = null;
const still = [];
let seen = null;            // seenOf of those layers, by their keys
function buffers(w, h) {
  if (buf === null || buf.w !== w || buf.h !== h) {
    const f32 = () => new Float32Array(w * h);
    buf = { w, h, R: f32(), G: f32(), B: f32(), planes: [f32(), f32(), f32(), f32(), f32()], line: new Float64Array(w) };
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
// core, for the bottom layer: the part [x0, y0, x1, y1] of the frame that is asked for (seenOf). It is drawn with the
// blur's reach round it, and only the part itself is right then.
function drawLayer(layer, whole, w, h, mPerPx, shift, blurR, smearR, [ox, oy, part], core = null) {
  const { planes, line } = buf, pat = PATTERNS[layer.pattern], px = new Float64Array(4);
  // wrap moving layers so they keep crossing the frame
  const span = roundOf(layer, w * mPerPx / part), face = facing(layer);
  for (let x = 0; x < w; x++) {
    let X = (x - w / 2) * mPerPx + ox - shift;
    if (layer.speed) X = onRound(X, span);
    line[x] = face < 0 ? -X : X;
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
  if (whole) [x0, y0, x1, y1] = core ?? [0, 0, w, h];
  if (x0 >= x1) return null;
  const reach = (r) => (r < 0.5 ? 0 : Math.floor(r) + 1), my = 3 * reach(blurR) + 1, mx = my + reach(smearR);
  x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(w, x1 + mx); y1 = Math.min(h, y1 + my);
  const cw = x1 - x0, ch = y1 - y0, [lr, lg, lb, la] = planes;
  for (const p of [lr, lg, lb, la]) p.fill(0, 0, cw * ch);
  if (layer.photo) drawPhoto(layer, w, h, mPerPx, line, planes, oy);      // (the bottom layer: the whole frame)
  else for (const box of boxes) {
    const xa = Math.max(box[0], x0), ya = Math.max(box[1], y0), xb = Math.min(box[2], x1), yb = Math.min(box[3], y1);
    if (xa >= xb) continue;
    for (let y = ya; y < yb; y++) {
      const Y = (h / 2 - y) * mPerPx + oy, o = (y - y0) * cw - x0;
      if (pat.strip) { pat.strip(line, xa, xb, Y, mPerPx, planes, o, y > ya); continue; }
      for (let x = xa; x < xb; x++) {
        pat(line[x], Y, px, mPerPx);
        const a = px[3], i = o + x;
        lr[i] = px[0] * a; lg[i] = px[1] * a; lb[i] = px[2] * a; la[i] = a;
      }
    }
  }
  // defocus (box blur x3 ~ a Gaussian of the circle of confusion's radius) and motion smear over the exposure (the bottom
  // layer's opacity: nobody asks for it)
  for (let p = 0; p < (whole ? 3 : 4); p++) {
    if (blurR >= 0.5) for (let k = 0; k < 3; k++) { blurX(planes[p], planes[4], cw, ch, blurR); blurY(planes[4], planes[p], cw, ch, blurR, line); }
    if (smearR >= 0.5) { blurX(planes[p], planes[4], cw, ch, smearR); [planes[p], planes[4]] = [planes[4], planes[p]]; }
  }
  return { x0, y0, cw, ch, planes: planes.slice(0, 4) };
}
// What the layers that stand still, drawn[n] with the nearest last, leave to see: { from, parts }. The layers below `from`
// are hidden whole. parts: the parts of the frame where something of the bottom layer is seen, or null for all of it. A
// pixel is hidden where a nearer layer's opacity is 1: overlay takes nothing of what is under it then, bit for bit. A
// part is a run of rows with something to see, as wide as that is; runs nearer than `apart` rows are one, as each is drawn
// with the blur's reach round it.
function seenOf(drawn, w, h, apart) {
  const hidden = new Uint8Array(w * h), parts = [];
  let left = w * h, from = drawn.length - 1;
  for (; from > 0 && left > 0; from--) {
    const d = drawn[from];
    if (!d) continue;
    for (let y = 0; y < d.ch; y++) for (let i = y * d.cw, j = (d.y0 + y) * w + d.x0, end = i + d.cw; i < end; i++, j++) if (d.planes[3][i] === 1 && hidden[j] === 0) { hidden[j] = 1; left--; }
  }
  if (left === 0) return { from: from + 1, parts: [] };
  for (let y = 0; y < h; y++) {
    const at = y * w;
    let a = 0, b = w;
    while (a < w && hidden[at + a]) a++;
    if (a === w) continue;
    while (hidden[at + b - 1]) b--;
    const run = parts.at(-1);
    if (run && y - run[3] < apart) { run[0] = Math.min(run[0], a); run[2] = Math.max(run[2], b); run[3] = y + 1; } else parts.push([a, y, b, y + 1]);
  }
  return { from: 0, parts: parts.reduce((n, [a, c, b, d]) => n + (b - a) * (d - c), 0) > 0.7 * w * h ? null : parts };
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

// The transfer curve 255 v^(1/2.2), held to 0..1, for the light v = s^2 - lift by its root s with the noise on it
// (scenenoise.mjs rootNoise): a table over s in LEVELS steps of one, to white, each value in single precision. The step is a
// tenth of a code at the most. The colours' tables at the ISO of the last frame are kept.
export const LEVELS = 4096;
let kept = null;
function curves(iso) {
  if (kept?.iso === iso) return kept;
  const noise = rootNoise(iso);
  return kept = { iso, noise, tables: noise.map(({ lift }) => Float32Array.from({ length: Math.ceil(LEVELS * Math.sqrt(1 + lift)) + 1 }, (_, j) => 255 * Math.pow(clamp((j / LEVELS) ** 2 - lift, 0, 1), 1 / 2.2))) };
}

// A-FLASHLIGHT (docs/hle-gaps/4.7.md 4.7.68; the lab's own arithmetic, no firmware evidence): the light of a flash at the
// camera, for a scene with `flash` {gv}, the guide value of the light command in eighths of an EV (shoeflash.mjs). In
// APEX a guide value is Av + Dv at ISO 100, so the guide number (m, ISO 100) is GN = 2^(gv / 16): 80 is 32. A layer at
// d metres takes GN^2 (ISO / 100) / (N d)^2 of mid-grey from it, the inverse square law, whatever the shutter time.
// flashGain: that over the ambient light's exposure, for each layer in layersByDepth's order; null without a flash
export const guideNumber = (gv) => 2 ** (gv / 16);
export function flashGain(scene, exp = exposureOf(scene)) {
  if (!scene.flash) return null;
  const at1m = guideNumber(scene.flash.gv) ** 2 * (exp.iso / 100) / exp.aperture ** 2;
  return layersByDepth(scene).map((l) => at1m / l.depth_m ** 2 / exp.exposure);
}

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
// light: the view's (A-SCENELIGHT-1), null or without gains: no cast
export function renderFrame(scene, width, height, t_s, frame, scale = 2, window = null, into = null, light = null) {
  const exp = composite(scene, Math.ceil(width / scale), Math.ceil(height / scale), t_s, window, Infinity, light);
  return [width, height, develop(exp, frame, width, height, scale, frameBuffer(width, height, scale, into))];
}
// The scene's layers at lab time t_s, or the window of them, into the buffers' linear R, G, B (w x h); returns the
// exposure they take. longest: the time (s) a moving layer is smeared over at most. With a flash (A-FLASHLIGHT) its light
// is a second stack of the same layers, each by its gain and without the motion's smear, on top of the ambient one
// light: the view's, whose cast each stack gets for its own light (A-SCENELIGHT-1)
function composite(scene, w, h, t_s, window = null, longest = Infinity, light = null) {
  const exp = exposureOf(scene), gains = flashGain(scene, exp);
  const tint = (signal) => { if (light?.gains) castOf(signal, light.gains).forEach((f, c) => { const p = [buf.R, buf.G, buf.B][c]; if (f !== 1) for (let i = 0; i < w * h; i++) p[i] *= f; }); };
  stack(scene, exp, w, h, t_s, window, longest);
  tint(light?.ambient);
  if (gains) {
    const { R, G, B } = buf, ambient = [R, G, B].map((p) => p.slice());
    stack(scene, exp, w, h, t_s, window, longest, gains);
    tint(light?.flash);
    [R, G, B].forEach((p, c) => { for (let i = 0; i < p.length; i++) p[i] += ambient[c][i]; });
  }
  return exp;
}
function stack(scene, exp, w, h, t_s, window, longest, gains = null) {
  const { R, G, B } = buffers(w, h);
  const { focal_mm: f } = scene.lens, lens = lensInUse(scene);
  const { at: [u, v], part } = window ?? { at: [0.5, 0.5], part: 1 };
  const mmPerPx = sensorOf(scene)[0] * part / w;
  const layers = layersByDepth(scene).map((layer, n) => {
    const z = layer.depth_m, shift = layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s;
    // world metres per pixel at this layer's distance (pinhole projection)
    const mPerPx = mmPerPx * z / f;
    const blurPx = cocMm(lens, z) / mmPerPx / 2;
    const smearPx = gains ? 0 : Math.abs(layer.speed * Math.min(exp.shutter_s, longest)) / mPerPx;
    const origin = [(u - 0.5) * (w / part) * mPerPx, (0.5 - v) * (h / part) * mPerPx - (layer.y_m ?? 0), part];
    const key = layer.speed ? null : [layer.pattern, w, h, mPerPx, shift, blurPx, n === 0, ...origin, ...(layer.photo ? [photoKey(layer)] : [])].join();
    return { key, blurPx, draw: (core = null) => drawLayer(layer, n === 0, w, h, mPerPx, shift, blurPx / Math.sqrt(3), smearPx / 2, origin, core), all: !!layer.photo };
  });
  const keep = (d) => { if (d) d.planes = d.planes.map((p) => p.slice(0, d.cw * d.ch)); return d; };
  // the layers that stand still, the nearest first, then what they leave to see of the bottom one
  const keys = layers.map((l) => l.key).join(';');
  if (seen?.keys !== keys) {
    for (let n = layers.length - 1; n > 0; n--) {
      const { key, draw } = layers[n];
      if (key === null) still[n] = null;
      else if (still[n]?.key !== key) still[n] = { key, drawn: keep(draw()) };
    }
    still.length = layers.length;
    const { key, blurPx, draw, all } = layers[0];
    seen = { keys, ...seenOf(layers.map((l, n) => (n > 0 && still[n]?.drawn) || null), w, h, 6 * (blurPx / Math.sqrt(3) + 1) + 2) };
    if (all || key === null) seen.parts = null;
    const cores = seen.parts ?? [[0, 0, w, h]], bottom = `${key}|${cores.join()}`;
    if (key === null) still[0] = null;
    else if (still[0]?.key !== bottom) still[0] = { key: bottom, drawn: cores.map((core) => ({ core, ...keep(draw(core)) })) };
  }
  layers.forEach(({ key, draw }, n) => {
    if (n < seen.from) return;
    const drawn = key === null ? draw() : still[n].drawn;
    if (n > 0) { if (drawn) overlay(gains ? lit(drawn, gains[n]) : drawn); return; }
    for (const d of key === null ? [{ core: [0, 0, w, h], ...drawn }] : drawn) {
      const [xa, ya, xb, yb] = d.core, gain = gains ? gains[0] : 1;
      [R, G, B].forEach((p, c) => {
        for (let y = ya; y < yb; y++) {
          const o = (y - d.y0) * d.cw - d.x0, line = d.planes[c].subarray(o + xa, o + xb);
          p.set(gain === 1 ? line : line.map((v) => v * gain), y * w + xa);
        }
      });
    }
  });
}
// a drawn layer with its light times `gain`, its opacity as it is
const lit = (drawn, gain) => ({ ...drawn, planes: drawn.planes.map((p, c) => (c < 3 ? p.map((v) => v * gain) : p)) });
// A-HDRMERGE-1 (docs/hle-gaps/4.3.md 4.3.79; the lab's own arithmetic, no firmware evidence): one picture of a merge's
// captures views ({scene, t, window}: the scene at the capture's exposure, its lab time, the part of the frame taken, the
// Digital Tele-converter's, null: all of it), as renderFrame's result. Each capture
// is composited and held to the sensor's range, 0 to 1; a pixel is the sum of the captures that do not clip it over the
// sum of their exposures (a clipped capture has a channel at 1 or more; the shortest always counts, held at 1), times
// the captures' mean exposure in EV. That reaches past 1 by mean / shortest at most, M, and the brightest channel v
// goes through v (1 + v / M^2) / (1 + v), which is v near 0 and 1 at M, the other two with it. Then renderFrame's noise (one
// frame's, by the merged light and the ISO of the first) and transfer curve
export function mergeFrame(views, width, height, frame, scale = 2, window = null, into = null) {
  const w = Math.ceil(width / scale), h = Math.ceil(height / scale), n = w * h;
  const sum = [0, 1, 2].map(() => new Float32Array(n)), weight = new Float32Array(n);
  const exps = views.map((v) => exposureOf(v.scene)), low = Math.min(...exps.map((e) => e.exposure));
  const mean = 2 ** (exps.reduce((a, e) => a + Math.log2(e.exposure), 0) / exps.length), M = mean / low;
  const order = views.map((_, k) => k).sort((a, b) => exps[a].exposure - exps[b].exposure);
  for (const [j, k] of order.entries()) {
    const g = composite(views[k].scene, w, h, views[k].t, window ?? views[k].window, Infinity, views[k].light).exposure, { R, G, B } = buf;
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
  return [width, height, develop({ ...exps[0], exposure: 1 }, frame, width, height, scale, frameBuffer(width, height, scale, into))];
}
// S-FOCUSMERGE (focusstack.mjs; docs/hle-gaps/4.3.md 4.3.105): one picture of a Focus Stacking's captures views ({scene,
// t, window}: the scene focused where the frame's lens stood), as renderFrame's result: each composited over the middle
// of the frame that the merge keeps and merged by its pixels' local contrast, the first capture first, at its exposure.
// one: the first capture alone, cropped alike (the control of test/test_focusbkt.mjs)
export function stackFrame(views, width, height, frame, scale = 2, one = false, { window = null, into = null, block = undefined } = {}) {
  const w = Math.ceil(width / scale), h = Math.ceil(height / scale), M = new FocusMerge(w, h, block), first = exposureOf(views[0].scene);
  for (const v of one ? views.slice(0, 1) : views) {
    const g = composite(v.scene, w, h, v.t, window ?? stackWindow(v.window), Infinity, v.light).exposure / first.exposure;
    M.add([buf.R, buf.G, buf.B].map((p) => p.subarray(0, w * h)), g);
  }
  [buf.R, buf.G, buf.B].forEach((p, c) => p.set(M.planes[c]));
  return [width, height, develop(first, frame, width, height, scale, frameBuffer(width, height, scale, into))];
}
// A-NDLV-1 (ndlive.mjs; docs/hle-gaps/4.2.md 4.2.20): the mean of the scene's frames `numbers`, the frame k at the lab time
// k period (s), as renderFrame's result: each is composited, smeared over the period at most, exposed and held to the
// sensor's range in 16 bits, and the noise is one frame's. kept: what the last call returned as kept, or null: with the
// same scene, window and size only the frames that came and went since are composited. The sums are whole numbers, so the
// picture is the same without it
const MEAN_ONE = 65535;
export function meanFrame(kept, scene, width, height, numbers, period, frame, scale = 2, window = null, into = null) {
  const w = Math.ceil(width / scale), h = Math.ceil(height / scale), n = w * h, key = JSON.stringify([w, h, window, sceneKey(scene)]);
  let { sum, has } = kept?.key === key ? kept : { sum: null, has: [] };
  const wanted = new Set(numbers), had = new Set(has);
  let gone = has.filter((k) => !wanted.has(k)), come = numbers.filter((k) => !had.has(k));
  if (sum === null || gone.length + come.length > numbers.length) { sum = [0, 1, 2].map(() => new Uint32Array(n)); gone = []; come = numbers; }
  const exp = exposureOf(scene), g = exp.exposure * MEAN_ONE;
  for (const [list, sign] of [[gone, -1], [come, 1]]) for (const k of list) {
    composite(scene, w, h, k * period, window, period);
    [buf.R, buf.G, buf.B].forEach((from, c) => { const to = sum[c]; for (let i = 0; i < n; i++) to[i] += sign * Math.round(Math.min(Math.max(from[i] * g, 0), MEAN_ONE)); });
  }
  const { R, G, B } = buffers(w, h), one = 1 / (numbers.length * MEAN_ONE);
  [R, G, B].forEach((to, c) => { const from = sum[c]; for (let i = 0; i < n; i++) to[i] = from[i] * one; });
  return { kept: { key, sum, has: [...numbers] }, picture: [width, height, develop({ ...exp, exposure: 1 }, frame, width, height, scale, frameBuffer(width, height, scale, into))] };
}
// the buffer of a width x height frame's rows: kept, where it is one of that size, else a new one
export function frameBuffer(width, height, scale = 2, kept = null) {
  const bytes = 2 * width * Math.ceil(height / scale);
  return kept?.length === bytes ? kept : new Uint8Array(bytes);
}
// The composite's exposure, noise (A-SCENENOISE-1), transfer curve (gamma 1/2.2) and full-range BT.601, a row at a time:
// the output rows. The three colours' grain is one 32-bit draw a pixel, ten bits each.
function develop(exp, frame, width, height, scale, bytes) {
  const { w, h, R, G, B } = buf, gain = exp.exposure, N = NORMAL, L = LEVELS;
  const { noise, tables: [TR, TG, TB] } = curves(exp.noise === 'off' ? null : exp.iso), slow = blotches(w, h, frame, noise), [red, green, blue] = slow.lines;
  const [{ root: kr, floor: fr }, { root: kg, floor: fg }, { root: kb, floor: fb }] = noise, mr = TR.length - 1, mg = TG.length - 1, mb = TB.length - 1;
  const Yp = new Uint8Array(w), Cb = new Float64Array(w), Cr = new Float64Array(w);
  const col = Int32Array.from({ length: width + 1 }, (_, x) => Math.min(w - 1, Math.floor(x / scale)));
  const rows = [], paired = scale === 2 && width % 2 === 0;       // paired: the two pixels of an output pair are one
  let seed = (frame * 2654435761) | 0 || 1;           // xorshift32
  for (let sy = 0, y = 0; sy < h; sy++) {
    const o = sy * w, row = bytes.subarray(2 * width * sy, 2 * width * (sy + 1));
    if (!(sy & 1)) slow.next(sy);
    for (let x = 0; x < w; x++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const i = o + x, k = x >> 1;
      const sr = (Math.sqrt(R[i] * gain + fr) + (kr * N[seed & 1023] + red[k])) * L + 0.5;
      const sg = (Math.sqrt(G[i] * gain + fg) + (kg * N[seed >>> 10 & 1023] + green[k])) * L + 0.5;
      const sb = (Math.sqrt(B[i] * gain + fb) + (kb * N[seed >>> 20 & 1023] + blue[k])) * L + 0.5;
      const r = TR[sr > 0 ? sr < mr ? sr | 0 : mr : 0], g = TG[sg > 0 ? sg < mg ? sg | 0 : mg : 0], b = TB[sb > 0 ? sb < mb ? sb | 0 : mb : 0];
      const l = 0.299 * r + 0.587 * g + 0.114 * b + 0.5 | 0, u = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, v = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (!paired) { Yp[x] = l; Cb[x] = u; Cr[x] = v; continue; }
      row[4 * x] = row[4 * x + 2] = l;
      row[4 * x + 1] = u + 0.5 > 255 ? 255 : u + 0.5;
      row[4 * x + 3] = v + 0.5 > 255 ? 255 : v + 0.5;
    }
    if (!paired) for (let x = 0; x < width; x += 2) {
      const x0 = col[x], x1 = col[x + 1];
      row[2 * x] = Yp[x0]; row[2 * x + 2] = Yp[x1];
      row[2 * x + 1] = clamp(Math.floor((Cb[x0] + Cb[x1]) / 2 + 0.5), 0, 255); row[2 * x + 3] = clamp(Math.floor((Cr[x0] + Cr[x1]) / 2 + 0.5), 0, 255);
    }
    for (; y < height && Math.min(h - 1, Math.floor(y / scale)) === sy; y++) rows.push(row);     // its output rows
  }
  return rows;
}

// a picture's layer as a pattern: its light where drawPhoto puts it in a frame `width` m wide
function photoLight(layer, width, aspect) {
  const w = PHOTO_COLS, h = Math.round(w * aspect), m = width / w, planes = Array.from({ length: 4 }, () => new Float64Array(w * h));
  drawPhoto(layer, w, h, m, Float64Array.from({ length: w }, (_, x) => (x - w / 2) * m), planes);
  return (X, Y, o) => {
    const i = clamp(Math.floor(h / 2 - Y / m), 0, h - 1) * w + clamp(Math.floor(X / m + w / 2), 0, w - 1);
    for (let c = 0; c < 4; c++) o[c] = planes[c][i];
  };
}

// A-SCENELIGHT-1 (I; docs/hle-gaps/4.3.md 4.3.117): the scene's light has a colour temperature (scene:light=2850K; absent,
// as before: no colour, and every picture as if balanced). The sensor's signal of a white surface under light of T is
// R : G : B = 1 / gR(T) : 1 : 1 / gB(T), gR and gB the gains the camera's own white balance has for T (scenelight.mjs
// signal), so a picture balanced for the light's own temperature is the one the lab drew before. The flash's light
// is FLASH_K. A capture's view holds both signals and, once the firmware has found them, the shot's gains
// (view.light = {K, ambient, flash, gains}, scenelight.mjs know and found): the colour of its picture
export const LIGHT_K = [2000, 14000], FLASH_K = 5500;
function kelvinOf(v) {
  const m = typeof v === 'string' ? /^(\d+)K?$/i.exec(v) : null;
  return num(m ? Number(m[1]) : v, ...LIGHT_K, 'light, a colour temperature in K or neutral:');
}
// the factors on the picture's linear R, G, B of light with the sensor signal [r, b] under the gains [r, b]
const castOf = ([r, b], [gr, gb]) => [r * gr, 1, b * gb];
// the sensor's linear signal of a capture's view ({scene, t, window, light}) in w x h cells: {R, G, B}, before any gain:
// a grey of MID_GREY at the metered exposure has MID_GREY in G, nothing is held to a full scale
export function sensorLight(view, w, h) {
  const { exposure: g } = composite(view.scene, w, h, view.t, view.window, Infinity, view.light && { ...view.light, gains: [1, 1] });
  const [R, G, B] = [buf.R, buf.G, buf.B].map((p) => Float64Array.from(p.subarray(0, w * h), (v) => v * g));
  return { R, G, B };
}

// The light a meter sees at lab time t_s (camapp.mjs S-METER): {cells, spot, linked}, the mean linear light of rows x
// cols cells over the middle `field` ([width, height], fractions of the frame), row by row from the top left, and of
// the middle area `spot` (the same), each relative to the scene's level (1: mid-grey under the scene's EV). linked: an
// area of the spot's size with its middle at `at` ([x, y], fractions of the frame from its middle, x to the right, y
// down), moved into the frame where it would leave it; null without one. aspect: the rendered frame's height over its
// width. The layers' patterns are sampled METER_TAPS x METER_TAPS times a cell and SPOT_TAPS x SPOT_TAPS times the
// spot, without the blur, which moves no light at this scale, and without exposure or noise. The three colours count as
// in the AE unit's Y: its gains for R, Gr, Gb and B, 119, 117, 117 and 41 (E143 0x50554f20..0x50554f37, D). The user's
// picture is drawn once, PHOTO_COLS columns over the frame, and read there. A flash's light (scene.flash) counts by its
// gain over the ambient light at the exposure in use.
const METER_TAPS = 6, SPOT_TAPS = 24, PHOTO_COLS = 640, Y_GAIN = [119, 234, 41].map((g) => g / 394);
export function sceneLight(scene, t_s, aspect, { cols, rows, field, spot, at: place = null }) {
  const gains = flashGain(scene), px = new Float64Array(4), layers = layersByDepth(scene).map((l, n) => {
    const width = sensorOf(scene)[0] * l.depth_m / scene.lens.focal_mm;          // the frame's width on this layer, m
    return { gain: gains ? 1 + gains[n] : 1, pat: l.photo ? photoLight(l, width, aspect) : PATTERNS[l.pattern], moves: !!l.speed, face: facing(l), y: l.y_m ?? 0, width, span: roundOf(l, width), shift: l.x_m ? l.speed * t_s + l.x_m : l.speed * t_s };
  }).reverse();
  // the light at each u (to the right, from the frame's middle) of a row v (down), the layers from the front to the back
  const rowAt = (us, v) => {
    const n = us.length, sum = new Float64Array(n), through = new Float64Array(n).fill(1), xs = new Float64Array(n), planes = Array.from({ length: 4 }, () => new Float64Array(n));
    for (const { gain, pat, moves, face, y, width, span, shift } of layers) {
      for (let i = 0; i < n; i++) { xs[i] = us[i] * width - shift; if (moves) xs[i] = onRound(xs[i], span); xs[i] *= face; }
      const Y = -v * width * aspect - y, strip = !!pat.strip;
      if (strip) pat.strip(xs, 0, n, Y, 0, planes, 0);
      for (let i = 0; i < n; i++) {
        if (through[i] <= 0) continue;
        if (strip) { sum[i] += gain * through[i] * (Y_GAIN[0] * planes[0][i] + Y_GAIN[1] * planes[1][i] + Y_GAIN[2] * planes[2][i]); through[i] *= 1 - planes[3][i]; continue; }
        pat(xs[i], Y, px);
        sum[i] += gain * through[i] * px[3] * (Y_GAIN[0] * px[0] + Y_GAIN[1] * px[1] + Y_GAIN[2] * px[2]);
        through[i] *= 1 - px[3];
      }
    }
    return sum;
  };
  // the means of nx x ny areas of w x h side by side from u0, v0 on, n x n points each
  const means = (u0, v0, w, h, n, nx = 1, ny = 1) => {
    const us = Float64Array.from({ length: nx * n }, (_, i) => u0 + w * Math.floor(i / n) + w * (i % n + 0.5) / n), out = new Float64Array(nx * ny);
    for (let j = 0; j < ny * n; j++) {
      const light = rowAt(us, v0 + h * Math.floor(j / n) + h * (j % n + 0.5) / n), o = Math.floor(j / n) * nx;
      for (let i = 0; i < us.length; i++) out[o + Math.floor(i / n)] += light[i];
    }
    return out.map((sum) => sum / (n * n) / MID_GREY);
  };
  const [w, h] = [field[0] / cols, field[1] / rows];
  const cells = means(-field[0] / 2, -field[1] / 2, w, h, METER_TAPS, cols, rows);
  const area = (at) => means(...at.map((c, i) => clamp(c - spot[i] / 2, -0.5, 0.5 - spot[i])), spot[0], spot[1], SPOT_TAPS)[0];
  return { cells, spot: area([0, 0]), linked: place && area(place) };
}

// Whether a layer is opaque at a place of the frame [u, v] (fractions of it) at lab time t_s; aspect as below
const spotOf = new Float64Array(4);
function opaqueAt(scene, layer, [u, v], t_s, aspect) {
  const width = sensorOf(scene)[0] * layer.depth_m / scene.lens.focal_mm;      // the frame's width on this layer, m
  let X = (u - 0.5) * width - (layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s);
  if (layer.speed) X = onRound(X, roundOf(layer, width));
  PATTERNS[layer.pattern](facing(layer) * X, (0.5 - v) * width * aspect - (layer.y_m ?? 0), spotOf);
  return spotOf[3] > 0.5;
}
// the nearest opaque layer at a place of the frame, or undefined
export const layerAt = (scene, at, t_s, aspect = 3 / 4) => [...layersByDepth(scene)].reverse().find((l) => opaqueAt(scene, l, at, t_s, aspect));
// The S1 stand-in's focus at lab time t_s: the nearest opaque layer under the AF point (its distance), or null when
// nothing is there closer than infinity that the lens can focus on (nearer than the minimum focus distance). aspect:
// the rendered frame's height over its width. window: renderFrame's; the AF point is a fraction of what it shows.
export function focusAt(scene, t_s = 0, aspect = 2 / 3, window = null) {
  const at = window === null ? scene.af_point : scene.af_point.map((c, i) => window.at[i] + (c - 0.5) * window.part);
  const layer = layerAt(scene, at, t_s, aspect);
  return layer && layer.depth_m >= MIN_FOCUS_M ? layer.depth_m : null;
}

// The subjects of the patterns, for subject.mjs (S-DML's records, S-SUBJECT): the class a camera's subject detection
// would put the pattern in and its extent on the layer's plane [X0, Y0, X1, Y1] (m, the pattern's own coordinates),
// and the extents of its parts, by name. The rider's two-wheeler stands for a motorsport subject (the harness's choice:
// the scene is synthetic); its extent runs from the wheels' outer edges and their bottom to the top of the head,
// without the ground strip; it has no part. The racer and the chaser are motorcycles with their riders, motorsport
// subjects too, from the tyres' outer edges and bottom to the helmet's top, with the helmet as their part (their shapes'
// own bounds, without the shadow: scenerace.mjs). The ball is no class's.
// The added subjects are scenesubjects.mjs's drawings, with their parts there. The user's picture has those marked in it
// (its layer's marks), and nothing looks for another.
export const SUBJECTS = {
  ...DRAWN,
  rider: { subject: 'motorsports', extent: [-0.9, -1.6, 0.9, 0.29] },
  ...RACERS,
};
const mirrored = ([X0, Y0, X1, Y1]) => [-X1, Y0, -X0, Y1];
function subjectsOf(layer) {
  if (layer.photo) {
    const w = layer.width_m, h = w * layer.photo.h / layer.photo.w;
    return (layer.marks ?? []).map(({ kind, box: [u0, v0, u1, v1] }) => ({ subject: DRAWN[kind].subject, extent: [(u0 - 0.5) * w, (0.5 - v1) * h, (u1 - 0.5) * w, (0.5 - v0) * h] }));
  }
  const sub = SUBJECTS[layer.pattern];
  if (!sub || facing(layer) > 0) return sub ? [sub] : [];
  // (a face looks at the camera, the same from both sides)
  return [{ subject: sub.subject, face: sub.face, extent: mirrored(sub.extent), parts: Object.fromEntries(Object.entries(sub.parts).map(([k, e]) => [k, mirrored(e)])) }];
}
// The subjects visible at lab time t_s: for each layer whose pattern is a subject, each copy of it (a moving layer
// wraps around, so two copies can be in the frame at once) that overlaps the frame, as { layer, depth_m, subject, box,
// area, parts } with box [u0, v0, u1, v1] in fractions of the frame (u to the right, v down), clipped to it, area its clipped
// area, and parts {name: box} of the parts that overlap the frame, each clipped the same way (none: {}).
// A subject with a face (scenesubjects.mjs) has `face` besides where the face's middle is in the frame and nothing nearer
// covers it, facesAt's; without that its face and its eyes are no parts of it, and it is a body alone.
// aspect: the rendered frame's height over its width. The projection is renderFrame's and focusAt's.
export function subjectsAt(scene, t_s = 0, aspect = 2 / 3) {
  const out = [], order = layersByDepth(scene), nearer = (layer) => order.slice(order.indexOf(layer) + 1);
  for (const layer of scene.layers) for (const sub of subjectsOf(layer)) {
    const y = layer.y_m ?? 0;
    const width = sensorOf(scene)[0] * layer.depth_m / scene.lens.focal_mm, height = width * aspect;   // the frame on this layer, m
    const shift = layer.x_m ? layer.speed * t_s + layer.x_m : layer.speed * t_s, span = roundOf(layer, width);
    // the pattern at X shows at frame X + shift + k span for the k that wrap it into view (k = 0 for a still layer)
    const ks = layer.speed ? [-1, 0, 1].map((d) => Math.round(-shift / span) + d) : [0];
    // a copy is drawn from -span / 2 to span / 2 of its own coordinates alone (drawLayer's wrap): what of the pattern
    // lies past that, once the frame is narrower on the layer than about its extent, is not in the picture (the park's
    // rider's: an added subject and the race's never do, roundOf)
    const half = layer.speed ? span / 2 : Infinity;
    for (const k of ks) {
      const off = shift + k * span;
      const place = ([X0, Y0, X1, Y1]) => {
        const u0 = 0.5 + (Math.max(X0, -half) + off) / width, u1 = 0.5 + (Math.min(X1, half) + off) / width;
        const v0 = 0.5 - (Y1 + y) / height, v1 = 0.5 - (Y0 + y) / height;
        return [clamp(u0, 0, 1), clamp(v0, 0, 1), clamp(u1, 0, 1), clamp(v1, 0, 1)];
      };
      const box = place(sub.extent), area = (box[2] - box[0]) * (box[3] - box[1]);
      if (!(area > 0)) continue;
      const on = ([X, Y]) => [0.5 + (X + off) / width, 0.5 - (Y + y) / height], middle = sub.face && on(sub.face.middle), parts = {};
      const seen = !!middle && middle.every((c) => c > 0 && c < 1) && !nearer(layer).some((l) => opaqueAt(scene, l, middle, t_s, aspect));
      const face = seen ? { layer: layer.name, depth_m: layer.depth_m, middle, size: [sub.face.size / width, sub.face.size / height], eyes: sub.face.eyes.map((e) => e.map(on)) } : null;
      if (seen || !sub.face) for (const [name, extent] of Object.entries(sub.parts ?? {})) {
        const p = place(extent);
        if (p[2] > p[0] && p[3] > p[1]) parts[name] = p;
      }
      out.push({ layer: layer.name, depth_m: layer.depth_m, subject: sub.subject, box, area, parts, ...(face ? { face } : {}) });
    }
  }
  return out;
}

// The faces to be seen at lab time t_s, for face.mjs (S-FACEENG): { layer, depth_m, middle: [u, v], size: [w, h], eyes },
// in fractions of the frame (u to the right, v down; not clipped), eyes the two points of each eye.
export const facesAt = (scene, t_s = 0, aspect = 2 / 3) => subjectsAt(scene, t_s, aspect).flatMap((x) => x.face ?? []);

// What the page shows next to the frame: the exposure in use and the circle of confusion of each layer.
export function sceneReport(scene) {
  const e = exposureOf(scene), lens = lensInUse(scene);
  return {
    preset: scene.preset, ev: scene.ev, ...(scene.meter ? { meter: scene.meter } : {}), ...(scene.hot_pixels ? { hot_pixels: true } : {}), ...(scene.light ? { light: scene.light } : {}), af: scene.af, af_point: scene.af_point,
    ...(scene.layers[0]?.photo ? { photo: { ...scene.layers[0].photo } } : {}),       // the user's picture: its digest and size
    lens: { ...scene.lens },
    exposure: { mode: scene.exposure.mode, shutter_s: e.shutter_s, aperture: e.aperture, iso: e.iso, comp_ev: scene.exposure.comp_ev, ev_offset: +e.ev_offset.toFixed(2), clipped: e.clipped, ...(e.noise ? { noise: e.noise } : {}) },
    layers: scene.layers.map((l) => ({ name: l.name, depth_m: l.depth_m, speed: l.speed, coc_mm: +cocMm(lens, l.depth_m).toFixed(4),
      ...(l.subject ? { subject: l.subject, x_m: l.x_m, y_m: l.y_m } : {}), ...(l.marks ? { marks: l.marks } : {}) })),
  };
}
