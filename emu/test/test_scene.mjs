// S-SCENE, the image sensor stand-in (src/lab/scene.mjs) and its live view in the player (src/lab/play.mjs scene_*):
//   sceneUnits (pure)  the exposure triangle (auto puts mid-grey at mid-grey, a stop of aperture is a stop of exposure,
//                      manual over- and underexposes), the circle of confusion (zero at the focus distance, growing
//                      away from it, smaller stopped down), the S1 focus on the layer under the AF point, every change
//                      checked (a refused change names its field), the light a meter sees (sceneLight) of a
//                      flat, a half-and-half and a window scene, a frame the same for the same lab time and frame
//                      number and another for another time when a layer moves, the scene key (sceneKey) by value and
//                      recomputed after touchScene; the noise seed: a still scene's by its key alone, a capture's by its
//                      number, neither by the frames rendered before (which a --replay has fewer of); the merged pictures of an HDR
//                      merge and of a focus stack (mergeFrame, stackFrame)
//   renderUnits (pure) renderFrame's bytes: the digests of eight frames (test_scenenoise.mjs has the noise), and the
//                      bytes of its plain form (scene_ref.mjs) over every preset at many sizes, scales,
//                      times, lenses and exposures, one of them full size; frames rendered one after another into one
//                      buffer (frameBuffer), a buffer of another size left alone; what a nearer layer hides is not
//                      drawn, with the same bytes; the control: with an extent cut
//                      the comparison fails
//   sceneBench         (--bench) the CPU time of one 1620 x 1080 frame, plain form and renderFrame in turn
//   sceneSession       bin/play.mjs with --a15 on: a scene input turns the live view on and the composite stays clean,
//                      the frame changes; S1 focuses (AF ok), S2 records a capture, REC twice a clip; a bad change is refused; the
//                      session log holds the accepted scene inputs, and --replay of it ends on the same frame
//   node emu/test/test_scene.mjs [--pure | --bench]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import * as SC from '../src/lab/scene.mjs';
import { stackWindow } from '../src/lab/focusstack.mjs';
import { keepPhoto } from '../src/lab/scenephoto.mjs';
import { PlaySession } from '../src/lab/play.mjs';
import { renderFrame as plainFrame } from './scene_ref.mjs';
import { testScene } from './testscene.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

export function sceneUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const base = SC.defaultScene();
  // exposure
  for (const [ev, N, iso] of [[12, 2.8, 200], [8, 1.4, 1600], [15, 8, 100]]) {
    const e = SC.exposureOf(SC.applySceneChange(base, { ev, aperture: N, iso }));
    const inRange = e.shutter_s > SC.LIVE_VIEW_SHUTTER[0] && e.shutter_s < SC.LIVE_VIEW_SHUTTER[1];
    ok(!inRange || near(e.exposure, 1, 1e-12), `auto exposure at EV ${ev} f/${N} ISO ${iso}: ${e.exposure} (shutter ${e.shutter_s})`);
  }
  const m = (c) => SC.exposureOf(SC.applySceneChange(base, { mode: 'manual', ...c }));
  ok(near(m({ aperture: 2.8, shutter_s: 1 / 125 }).exposure / m({ aperture: 4, shutter_s: 1 / 125 }).exposure, (4 / 2.8) ** 2), 'one stop of aperture is (4 / 2.8)^2 of exposure');
  ok(m({ ev: 12, aperture: 2.8, shutter_s: 1 }).clipped === 'over' && m({ ev: 2, aperture: 22, shutter_s: 1 / 8000 }).clipped === 'under', 'manual over- and underexposure are reported');
  // circle of confusion
  const lens = base.lens;
  ok(SC.cocMm(lens, lens.focus_m) === 0, 'no blur at the focus distance');
  ok(SC.cocMm(lens, 2) > SC.cocMm(lens, 4) && SC.cocMm(lens, 4) > 0, 'nearer than the focus: more blur closer in');
  ok(SC.cocMm({ ...lens, aperture: 8 }, 2) < SC.cocMm(lens, 2), 'stopped down: less blur');
  // S1's focus
  const aim = (...af_point) => SC.focusAt(testScene('still', { af_point }));
  ok(aim(0.72, 0.35) === 1.5 && aim(0.64, 0.65) === 8, `the AF point on the board focuses at 1.5 m, on a sign behind it at 8 m, got ${aim(0.72, 0.35)}, ${aim(0.64, 0.65)}`);
  ok(aim(0.1, 0.05) === 200, 'the AF point past them focuses at the background');
  // refused changes
  for (const [c, want] of [[{ aperture: 0.9 }, /aperture 0\.9/], [{ preset: 'x' }, /preset "x"/], [{ bogus: 1 }, /unknown field "bogus"/],
    [{ layer: { index: 9, speed: 1 } }, /layer index 9/], [{ af_point: [2, 0] }, /af_point x 2/], [{ meter: 'spot' }, /meter "spot"/], [[1], /a change is an object/]]) {
    let got = 'accepted';
    try { SC.applySceneChange(base, c); } catch (e) { got = e.message; }
    ok(want.test(got), `refused ${JSON.stringify(c)}: ${got}`);
  }
  // the light a meter sees (S-METER): a flat scene, one half bright and half dark, the bright window, a layer that moves
  const G = { cols: 18, rows: 18, field: [0.94, 0.94], spot: [0.14, 0.18] }, light = (sc, t = 0, g = G) => SC.sceneLight(sc, t, 0.75, g);
  const flat = light(SC.applySceneChange(base, { preset: 'grey' }));
  ok(flat.cells.length === 324 && [...flat.cells, flat.spot].every((v) => near(v, 1, 1e-12)), `a grey card is at the scene's level in each cell and the spot: ${flat.cells[0]}, ${flat.spot}`);
  SC.PATTERNS.halves = (X, Y, o) => { o[0] = o[1] = o[2] = X < 0 ? 0.09 : 0.72; o[3] = 1; };
  const two = light({ ...SC.applySceneChange(base, { preset: 'grey' }), layers: [{ name: 'background', depth_m: 3, speed: 0, x_m: 0, pattern: 'halves' }] });
  delete SC.PATTERNS.halves;
  ok(two.cells.every((v, k) => near(v, k % 18 < 9 ? 0.5 : 4, 1e-12)) && near(two.spot, 2.25, 1e-12), `half dark, half bright: the left cells at 0.5, the right at 4, the spot between: ${two.cells[0]}, ${two.cells[17]}, ${two.spot}`);
  const win = light(SC.applySceneChange(base, { preset: 'window' })), corners = [0, 17, 306, 323].map((k) => win.cells[k]);
  ok(near(win.spot, 4, 1e-12) && near(win.cells[9 * 18 + 9], 4, 1e-12) && corners.every((v) => near(v, 0.25, 1e-12)), `the window: the spot and the middle at 4, the corners at 0.25: ${win.spot}, ${corners}`);
  // a second area at a place, moved into the frame at its edge
  const linkedAt = (sc, x, y) => light(SC.applySceneChange(base, { preset: sc }), 0, { ...G, at: [x, y] }).linked;
  ok(win.linked === null && linkedAt('window', 0, 0) === win.spot && near(linkedAt('window', -0.6, -0.6), 0.25, 1e-12) && near(linkedAt('grey', 0.5, 0.5), 1, 1e-12), `an area at a place: ${linkedAt('window', 0, 0)} in the middle, ${linkedAt('window', -0.6, -0.6)} in the corner`);
  // the same places as in the picture: a pixel is bright where its cell of the whole frame's grid is
  const pic = SC.renderFrame(SC.applySceneChange(base, { preset: 'window' }), 180, 136, 0, 1, 1)[2];
  const whole = light(SC.applySceneChange(base, { preset: 'window' }), 0, { ...G, field: [1, 136 / 180 / 0.75] }).cells;
  const off = [...whole].filter((v, k) => (v > 3.99 || v < 0.26) && (pic[Math.floor((Math.floor(k / 18) + 0.5) * 136 / 18)][2 * (k % 18 * 10 + 5)] > 140) !== (v > 3.99));
  ok(off.length === 0 && whole.filter((v) => v > 3.99).length > 20, `the light lies where the picture shows it: ${off.length} cells differ`);
  ok(new Set(win.cells).size > 2, 'a cell on the window\'s edge lies between its two levels');
  // the user's picture (scenephoto.mjs) is metered as it is drawn: its left half black, its right half white
  // (the two columns of cells at the edge between them take the drawing's interpolation)
  const photo = keepPhoto({ w: 64, h: 48, rgb: Uint8Array.from({ length: 64 * 48 * 3 }, (_, i) => (Math.floor(i / 3) % 64 < 32 ? 0 : 255)) });
  const shot = light(SC.applySceneChange(base, { photo }));
  ok(shot.cells.every((v, k) => k % 18 === 8 || k % 18 === 9 || near(v, k % 18 < 9 ? 0 : 1 / 0.18, 1e-9)) && near(shot.spot, 0.5 / 0.18, 0.1), `the user's picture, half black and half white: ${shot.cells[0]}, ${shot.cells[17]}, the spot ${shot.spot}`);
  const run = SC.applySceneChange(base, { preset: 'race' });
  ok(String(light(run, 1).cells) === String(light(run, 1).cells) && String(light(run, 1).cells) !== String(light(run, 1.2).cells), 'moving layers: the same light at the same time, another at another');
  ok(String(light(base).cells) === String(light(SC.applySceneChange(base, { ev: 5, aperture: 8, iso: 3200 })).cells), 'the light is relative to the scene\'s level: neither its EV nor the exposure changes it');
  ok(!('meter' in base) && SC.applySceneChange(base, { meter: 'frame' }).meter === 'frame' && !('meter' in SC.applySceneChange(SC.applySceneChange(base, { meter: 'frame' }), { meter: 'ev' })),
    'meter: absent by default, frame, and ev takes it away');
  // frames
  const sha = (f) => f[2].reduce((h, r) => { for (let i = 0; i < r.length; i += 97) h = (Math.imul(h, 31) + r[i]) >>> 0; return h; }, 7);
  const a = SC.renderFrame(base, 162, 108, 1, 3, 1), b = SC.renderFrame(base, 162, 108, 1, 3, 1);
  ok(a[2].length === 108 && a[2][0].length === 324, 'a 162 x 108 frame is 108 rows of 324 bytes (4:2:2)');
  ok(sha(a) === sha(b), 'the same scene, time and frame number give the same frame');
  const moving = SC.applySceneChange(base, { preset: 'moving' });
  ok(sha(SC.renderFrame(moving, 162, 108, 0.5, 3, 1)) !== sha(SC.renderFrame(moving, 162, 108, 1.5, 3, 1)), 'a moving layer: another frame at another time');
  // an HDR merge's picture (A-HDRMERGE-1): four captures of the chart, a stop apart from -1 EV up: what a
  // single frame at 1.5 EV has white keeps shades, no pixel gets white; the same bytes again, in any order; captures of one exposure in range are the single frame
  const at = (up) => ({ scene: SC.applySceneChange(base, { preset: 'chart', mode: 'manual', shutter_s: SC.exposureOf(base).shutter_s * 2 ** up }), t: 1 });
  const lum = (f) => f[2].flatMap((r) => Array.from(r).filter((_, i) => !(i & 1))), views = [-1, 0, 1, 2].map(at);
  const single = lum(SC.renderFrame(at(1.5).scene, 162, 108, 1, 3, 1)), merged = lum(SC.mergeFrame(views, 162, 108, 3, 1));
  const white = [...single.keys()].filter((i) => single[i] >= 254), kept = new Set(white.map((i) => merged[i]));
  ok(white.length > 1000 && kept.size > 10 && Math.max(...merged) < 254, `mergeFrame: ${white.length} pixels white at 1.5 EV have ${kept.size} shades in the merge, its brightest ${Math.max(...merged)}`);
  ok(sha(SC.mergeFrame(views, 162, 108, 3, 1)) === sha(SC.mergeFrame(views, 162, 108, 3, 1)) && sha(SC.mergeFrame(views.toReversed(), 162, 108, 3, 1)) === sha(SC.mergeFrame(views, 162, 108, 3, 1)), 'mergeFrame: the same captures, in any order, give the same frame');
  ok(sha(SC.mergeFrame([at(-1), at(-1)], 162, 108, 3, 1)) === sha(SC.renderFrame(at(-1).scene, 162, 108, 1, 3, 1)), 'mergeFrame: captures of one exposure: the frame itself');
  const window = { at: [0.5, 0.5], part: 0.5 }, part = (ev) => ({ ...at(ev), window });
  ok(sha(SC.mergeFrame([part(-1), part(-1)], 162, 108, 3, 1)) === sha(SC.renderFrame(at(-1).scene, 162, 108, 1, 3, 1, window))
    && sha(SC.mergeFrame([part(-1), part(-1)], 162, 108, 3, 1)) !== sha(SC.mergeFrame([at(-1), at(-1)], 162, 108, 3, 1)), 'mergeFrame: captures of a part of the frame (the Digital Tele-converter): that part');
  // a focus stack's picture (S-FOCUSMERGE): captures of one scene at two focus distances, checks near on the left and far on
  // the right: each half as sharp as the capture focused there has it, in any order; captures of one focus are the single
  // frame of the middle 4480 / 5184; the first capture alone (the control) is not sharp in both
  const NEAR = 1, FAR = 50, wide = 17.4 / 25, side = 4 * wide / 320;
  for (const [name, z, half] of [['far', FAR, false], ['near', NEAR, true]]) SC.PATTERNS[`unit-${name}`] = (X, Y, o) => {
    if (half && X >= 0) { o.fill(0); return; }
    o.fill((Math.floor(X / (side * z)) + Math.floor(Y / (side * z))) & 1 ? 0.5 : 0.1, 0, 3); o[3] = 1;
  };
  const focused = (m) => {
    const c = SC.applySceneChange(base, { aperture: 2, focus_m: m });
    c.layers = [['far', FAR], ['near', NEAR]].map(([name, z]) => ({ name, depth_m: z, speed: 0, pattern: `unit-${name}` }));
    return { scene: c, t: 1 };
  };
  const halves = (f) => [[10, 140], [180, 310]].map(([from, to]) => {
    const v = f[2].flatMap((r) => Array.from({ length: to - from }, (_, k) => r[2 * (from + k)])), mean = v.reduce((q, y) => q + y, 0) / v.length;
    return Math.sqrt(v.reduce((q, y) => q + (y - mean) ** 2, 0) / v.length);
  });
  const middle = stackWindow(), one = [NEAR, FAR].map((m) => halves(SC.renderFrame(focused(m).scene, 320, 240, 1, 3, 1, middle)));
  const both = [NEAR, FAR].map(focused), stacked = halves(SC.stackFrame(both, 320, 240, 3, 1)), turned = halves(SC.stackFrame(both.toReversed(), 320, 240, 3, 1)), alone = halves(SC.stackFrame(both, 320, 240, 3, 1, true));
  const asSharp = (v) => v[0] > 0.9 * one[0][0] && v[1] > 0.9 * one[1][1];
  ok(one[0][1] < 0.5 * one[1][1] && one[1][0] < 0.5 * one[0][0] && asSharp(stacked) && asSharp(turned) && !asSharp(alone), `stackFrame: the halves' contrast ${stacked.map((v) => v.toFixed(1))} and ${turned.map((v) => v.toFixed(1))}, of captures with ${one.map((v) => v.map((q) => q.toFixed(1)))}; the first alone ${alone.map((v) => v.toFixed(1))}`);
  ok(sha(SC.stackFrame([focused(NEAR), focused(NEAR)], 320, 240, 3, 1)) === sha(SC.renderFrame(focused(NEAR).scene, 320, 240, 1, 3, 1, middle)), 'stackFrame: captures of one focus: the middle of the frame itself');
  const tele = stackWindow({ at: [0.4, 0.5], part: 0.5 });
  ok(middle.part === 4480 / 5184 && tele.at.join() === '0.4,0.5' && tele.part === 0.5 * 4480 / 5184, `stackWindow: the middle of the part a capture was taken with: ${JSON.stringify([middle, tele])}`);
  for (const k of ['far', 'near']) delete SC.PATTERNS[`unit-${k}`];
  // the scene's key: by value, recomputed after touchScene, the version kept off the object
  const ks = SC.applySceneChange(base, {}), k0 = SC.sceneKey(ks);
  ok(k0 === JSON.stringify([ks.preset, ks.layers, ks.ev, ks.lens, ks.exposure]) && SC.sceneKey(ks, 'subject') === JSON.stringify([ks.preset, ks.layers, ks.lens]), 'sceneKey is the JSON of the fields a frame depends on');
  ks.lens.focus_m = 1.5;
  ok(SC.sceneKey(ks) === k0, 'an in-place change without touchScene keeps the cached key');
  SC.touchScene(ks);
  const k1 = SC.sceneKey(ks);
  ok(k1 !== k0 && k1 === JSON.stringify([ks.preset, ks.layers, ks.ev, ks.lens, ks.exposure]), 'touchScene: the key follows the change');
  SC.touchScene(ks);
  ok(SC.sceneKey(ks) === k1, 'touchScene with the same values: an equal key');
  // the noise seed (play.mjs scene_render, scene_capture on a session's fields): the same after more frames
  const seeds = (preset, before) => {
    const s = { scene: { ...SC.applySceneChange(base, { preset }), liveview: true, captures: [], clips: [], frame_no: 0 }, lab: { lab_time: () => 5e8 }, lv_frame: () => [162, 108], lv_window: () => null, tele_window: () => null,
      scene_render: PlaySession.prototype.scene_render };
    for (let i = 0; i < before; i++) s.scene_render();
    const one = PlaySession.prototype.scene_capture.call(s), rec = s.capture_frame;
    return { live: sha(s.scene_render()), one: one.frame_no, rec: sha(rec), two: PlaySession.prototype.scene_capture.call(s).frame_no, native: PlaySession.prototype.scene_capture.call(s, 9).frame_no, count: s.scene.frame_no };
  };
  const st1 = seeds('chart', 1), st4 = seeds('chart', 4), mv1 = seeds('moving', 1), mv4 = seeds('moving', 4);
  ok(st1.live === st4.live && st1.count === st4.count - 3, `a still scene's frame does not follow the ${st1.count} or ${st4.count} frames rendered`);
  ok([st1, st4, mv1, mv4].every((x) => x.one === 1 && x.two === 2 && x.native === 9) && st1.rec === st4.rec && mv1.rec === mv4.rec, `a capture's noise is its number, on the held frame too: ${JSON.stringify([st4, mv4])}`);
  ok(mv1.live !== mv4.live, 'the control: a moving scene\'s frame follows the count');
  ok(SC.stillSeed(ks) !== SC.stillSeed(base) && SC.stillSeed(base) === SC.stillSeed(SC.applySceneChange(base, {})) && SC.stillSeed(ks) >= 1 && SC.stillSeed(ks) <= 2 ** 20, 'the still seed is the key\'s own');
  ok(!JSON.stringify(ks).includes('"v"') && Object.keys(ks).join() === Object.keys(base).join(), 'the version is not on the scene object');
  return { checks, bad };
}

// 540 x 360 frames of the renderer: [scene, change, lab time, frame number, scale, sha256 of the rows]: the lab's chart
// and the scenes of testscene.mjs, whose drawings the pins hold too. None of the park (static, moving, race), which may
// be drawn anew: its frames are compared with the plain form's below. Recorded again on 2026-12-27 with A-SCENENOISE-1,
// whose noise is in every byte; until then they were the frames of the renderer before 2026-12-23 (master 018a6ae4)
const FRAMES = [
  ['still', {}, 1.5, 3, 2, '10ed11b516890451'],
  ['still', { focal_mm: 60, aperture: 1.2, focus_m: 1.5 }, 0, 1, 2, '2baf62721d5ac4f9'],
  ['moving', {}, 0.5, 4, 2, '2277b9c6db21c571'],
  ['moving', { focus_m: 1.5, aperture: 1.2, ev: 3, mode: 'manual', shutter_s: 1 / 8 }, 2.2, 9, 1, '9f64e43818944ffe'],
  ['moving', { focal_mm: 12, ev: 4, iso: 6400 }, 7.9, 120, 3, '0d1c7b3390c67baa'],
  ['moving', { focal_mm: 150, focus_m: 14, ev: 7, mode: 'manual', shutter_s: 1 / 30 }, 0.3, 6, 1, 'e0e3abfe6805fb59'],
  ['chart', { focus_m: 1 }, 0, 2, 2, '44675185fe919f26'],
  ['chart', { ev: 15, mode: 'manual' }, 0, 7, 1.5, '65629fead47641b9'],
];
const PRESETS = ['static', 'moving', 'race', 'chart'];
const sameRows = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2].length === b[2].length && a[2].every((r, y) => Buffer.compare(r, b[2][y]) === 0);

export function renderUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const make = (preset, change = {}) => SC.applySceneChange(SC.defaultScene(), { preset, ...change });
  for (const [name, change, t, n, scale, want] of FRAMES) {
    const h = createHash('sha256'), scene = name === 'chart' ? make(name, change) : testScene(name, change);
    for (const r of SC.renderFrame(scene, 540, 360, t, n, scale)[2]) h.update(r);
    const got = h.digest('hex').slice(0, 16);
    ok(got === want, `${name} ${JSON.stringify(change)} at ${t} s, frame ${n}, scale ${scale}: ${got}, pinned ${want}`);
  }
  // against the plain form: a fixed pseudo-random walk, each scene rendered at two times and frame numbers in a row (the
  // second from the kept layers), the sizes changing under the kept buffers
  let seed = 20261223;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 2 ** 24; };
  const pick = (a) => a[Math.floor(rnd() * a.length)], geo = (lo, hi) => lo * (hi / lo) ** rnd();
  const compare = (sc, w, h, t, n, scale) => sameRows(SC.renderFrame(sc, w, h, t, n, scale), plainFrame(sc, w, h, t, n, scale));
  for (let i = 0; i < 160; i++) {
    const all = { focal_mm: geo(7, 400), aperture: geo(1.2, 22), focus_m: geo(0.25, 1000), ev: -6 + 26 * rnd(), iso: geo(64, 102400), mode: pick(['auto', 'manual']), shutter_s: geo(1 / 32000, pick([0.2, 60])) };
    let sc = make(PRESETS[i % 4], Object.fromEntries(Object.entries(all).filter(() => rnd() < 0.5)));
    sc.layers.forEach((l, index) => { if (rnd() < 0.3) sc = SC.applySceneChange(sc, { layer: { index, speed: pick([0, 3, -20]), depth_m: pick([l.depth_m, geo(0.25, 100)]) } }); });
    const [w, h] = pick([[162, 108], [160, 120], [121, 81], [324, 216], [7, 5]]), scale = pick([1, 1.5, 2, 3]);
    for (const [t, n] of [[5 * rnd(), i], [1e4 * rnd(), i + 1]]) ok(compare(sc, w, h, t, n, scale), `not the plain form's bytes: ${w} x ${h}, scale ${scale}, ${t} s, frame ${n}, ${JSON.stringify(sc)}`);
  }
  ok(compare(make('moving'), 1620, 1080, 1 / 3, 5, 2), 'moving at 1620 x 1080: not the plain form\'s bytes');
  // the live view's frames, in one buffer: each has its own bytes, and one of another size gets a new buffer
  const kept = SC.frameBuffer(324, 216), sc = make('moving');
  for (const t of [0, 0.4, 0.8]) {
    const f = SC.renderFrame(sc, 324, 216, t, 1 + 10 * t, 2, null, SC.frameBuffer(324, 216, 2, kept));
    ok(f[2][0].buffer === kept.buffer && sameRows(f, plainFrame(sc, 324, 216, t, 1 + 10 * t, 2)), `a frame at ${t} s in the kept buffer: not the plain form's bytes`);
  }
  const before = kept.slice(), other = SC.renderFrame(sc, 162, 108, 0, 1, 2, null, kept);
  ok(other[2][0].buffer !== kept.buffer && Buffer.compare(before, kept) === 0 && sameRows(other, plainFrame(sc, 162, 108, 0, 1, 2)), 'a frame of another size is written into the kept buffer');
  // what a nearer layer hides is not drawn: a wall over a far layer that counts the points it is asked for, in several
  // places, in and out of focus. The bytes are the plain form's, and so are those with the wall moving, which hides nothing
  let asked = 0;
  const FAR = 'test-far', WALL = 'test-wall', NEAR = 'test-post';
  SC.PATTERNS[FAR] = (x, y, o) => { asked++; const v = 0.2 + 0.15 * Math.sin(x / 7) * Math.cos(y / 5); o[0] = v; o[1] = v * 1.2; o[2] = 0.4 - v / 2; o[3] = 1; };
  SC.PATTERNS[NEAR] = (x, y, o) => { o[0] = 0.5; o[1] = 0.1; o[2] = 0.1; o[3] = Math.abs(x) < 0.05 && Math.abs(y) < 2 ? 1 : 0; };
  SC.PATTERNS[WALL] = (x, y, o) => { o[0] = 0.4; o[1] = 0.3; o[2] = 0.2; o[3] = Math.abs(x) < 1 && Math.abs(y) < 0.5 ? 1 : 0; };
  SC.EXTENTS[NEAR] = [[-0.05, -2, 0.05, 2]]; SC.EXTENTS[WALL] = [[-1, -0.5, 1, 0.5]];
  try {
    const wall = (focal_mm, focus_m, over = {}) => { const s = make('static', { focal_mm, focus_m, mode: 'manual', aperture: 2.8 }); s.layers = [{ name: 'far', pattern: FAR, depth_m: 200, speed: 0 }, { name: 'post', pattern: NEAR, depth_m: 8, speed: 0 }, { name: 'wall', pattern: WALL, depth_m: 1.5, speed: 0, ...over }]; return s; };
    const points = (s) => { asked = 0; SC.renderFrame(s, 324, 216, 0, 1, 1); const n = asked; ok(compare(s, 324, 216, 0, 1, 1) && compare(s, 324, 216, 0.4, 2, 1), `not the plain form's bytes behind a wall: ${JSON.stringify(s)}`); return n / (324 * 216); };
    const got = [points(wall(300, 1.5)), points(wall(14, 1.5)), points(wall(26, 200)), points(wall(26, 8)), points(wall(300, 1.5, { speed: 0.01 }))];
    ok(got[0] === 0 && got[4] === 1, `the far layer behind a wall that fills the frame: ${got[0]} of its points asked for, ${got[4]} behind a moving one`);
    ok(got[1] > 0 && got[1] < 1, `the far layer above and below a wall: ${got[1].toFixed(2)} of its points asked for`);
  } finally { for (const k of [FAR, NEAR, WALL]) { delete SC.PATTERNS[k]; delete SC.EXTENTS[k]; } }
  // the control: without the cart's wheels in its extent the frames differ
  const cart = SC.EXTENTS['test-cart'];
  ok(compare(testScene('moving'), 324, 216, 0, 1, 1), 'the test\'s moving scene: not the plain form\'s bytes');
  try { SC.EXTENTS['test-cart'] = [[-1.11, -0.9, 1.11, 0.51]]; ok(!compare(testScene('moving'), 324, 216, 0, 1, 1), 'the cart\'s extent cut, and the comparison still passes'); } finally { SC.EXTENTS['test-cart'] = cart; }
  return { checks, bad };
}

// ms of CPU per 1620 x 1080 frame at 15 frames a second: the plain form and renderFrame in turn, the first four frames
// of each not counted
export function sceneBench(frames = 14) {
  const cpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };
  for (const preset of PRESETS) {
    const sc = SC.applySceneChange(SC.defaultScene(), { preset }), ms = [0, 0];
    for (let i = 0; i < frames; i++) {
      for (const k of i % 2 ? [0, 1] : [1, 0]) {
        const c = cpu();
        [plainFrame, SC.renderFrame][k](sc, 1620, 1080, i / 15, i);
        if (i >= 4) ms[k] += (cpu() - c) / (frames - 4);
      }
    }
    console.log(`${preset}: plain ${ms[0].toFixed(1)} ms, renderFrame ${ms[1].toFixed(1)} ms of CPU a frame (${(ms[0] / ms[1]).toFixed(1)} x)`);
  }
}

export async function sceneSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const out = path.join(J, 'out/test-scene');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  process.env.OM_CHECK_OUT = out;
  const { withPlay } = await import('../checks/lib/playhttp.mjs');
  const sha = (b) => Buffer.from(b).toString('base64').length + ':' + Buffer.from(b).subarray(-64).toString('hex');
  let last = null, dir = null;
  try {
    await withPlay('scene', ['--idle', 'off', '--a15', 'on', '--debug-api'], async (pl) => {
      dir = pl.out;
      const [f0] = await pl.frame();
      await pl.input({ type: 'scene', change: { liveview: true } });
      await pl.input({ type: 'token', token: 'WAIT:100' });
      let s = await pl.status();
      const [f1] = await pl.frame();
      ok(s.frame_error === null && s.scene?.liveview === true, `live view on: frame_error ${s.frame_error}, scene ${JSON.stringify(s.scene ?? null).slice(0, 200)}`);
      ok(sha(f0) !== sha(f1), 'the frame shows the live view');
      ok(s.stand_ins.includes('S-SCENE') && s.stand_ins.includes('H-REQ'), `the status lists S-SCENE and H-REQ: ${s.stand_ins}`);
      await pl.input({ type: 'scene', change: { preset: 'chart', layer: { index: 0, depth_m: 1.5 }, aperture: 1.2, mode: 'manual' } });   // auto: the camera's plan
      await pl.key('s1', 'down');
      await pl.key('s2', 'down');
      await pl.key('s2', 'up');
      await pl.key('s1', 'up');
      await pl.key('rec', 'down'); await pl.key('rec', 'up');
      await pl.input({ type: 'token', token: 'WAIT:500' });
      await pl.key('rec', 'down'); await pl.key('rec', 'up');
      s = await pl.status();
      const clip = s.scene.clips?.[0];
      ok(s.scene.clips?.length === 1 && clip.end_ns !== null && clip.seconds >= 0.5, `REC twice makes one clip of at least 0.5 s: ${JSON.stringify(s.scene.clips)}`);
      ok(s.scene.af === 'ok' && s.scene.lens.focus_m === 1.5, `S1 focuses on the chart, 1.5 m away: AF ${s.scene.af}, focus ${s.scene.lens.focus_m}`);
      ok(s.scene.captures.length === 1 && s.scene.captures[0].aperture === 1.2, `S2 records one capture at f/1.2: ${JSON.stringify(s.scene.captures)}`);
      const r = await pl.input({ type: 'scene', change: { iso: 3 } }, true);
      ok(/scene: iso 3: a number from 64 to 102400/.test(r.error ?? ''), `a bad change is refused: ${r.error}`);
      await pl.input({ type: 'token', token: 'WAIT:100' });
      [last] = await pl.frame();
    });
    const log = path.join(dir, 'session.json');
    const doc = JSON.parse(fs.readFileSync(log, 'utf8'));
    ok(doc.inputs.filter((x) => x.input?.type === 'scene').length === 2, `the session log holds the 2 accepted scene inputs: ${doc.inputs.filter((x) => x.input?.type === 'scene').length}`);
    await withPlay('scene-replay', ['--a15', 'on', '--debug-api', '--replay', log], async (pl) => {
      await pl.wait_phase((st) => st.phase === 'stopped' || st.phase === 'running', 120);
      const [f] = await pl.frame();
      ok(sha(f) === sha(last), 'the replay ends on the same frame');
    });
  } catch (e) { bad.push(`session: ${e.message.slice(0, 600)}`); }
  fs.rmSync(out, { recursive: true, force: true });
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--bench')) { sceneBench(); process.exit(0); }
  const rs = [['scene units', sceneUnits()], ['renderFrame against its plain form', renderUnits()]];
  if (!process.argv.includes('--pure')) rs.push(['scene session', await sceneSession()]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
