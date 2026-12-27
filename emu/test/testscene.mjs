// Scenes of the tests' own, for a test that has to know what the picture shows and for which the lab's fixed charts
// (S-SCENE's presets chart, grey and window) are too flat. The presets of the park (static, moving, race) may be drawn
// anew at any time: no test may depend on what they look like (test_parkfree.mjs). Not used by the lab.
//   testScene(name, change)  a scene for a unit: still or moving, with an applySceneChange of `change`
//   showScene(s, name)       the scene of an open session (in this process) replaced by it: lens, exposure and live
//                            view stay, and so do the layers at a later scene input that names no preset
//   otherPark(run)           run() with the park's drawings swapped for others, then the park's own again
//   node --import ./emu/test/otherpark.mjs ...   the same for a whole process, its children and workers
// still: a banded backdrop at 200 m, a row of round and square signs with gaps between them at 8 m, a board at
// 1.5 m right of the middle. moving: the backdrop, a cart crossing at 8 m to the right and a ring at 1.5 m to the left
import * as SC from '../src/lab/scene.mjs';

const put = (o, r, g, b, a) => { o[0] = r; o[1] = g; o[2] = b; o[3] = a; };
const DRAWN = {
  // (opaque) dark ground with stripes 7 m wide, over it a light wall that darkens upwards in bands of 5 m
  'test-backdrop': [(X, Y, o) => {
    if (Y < -8) return Math.floor(X / 7) & 1 ? put(o, 0.1, 0.16, 0.08, 1) : put(o, 0.2, 0.26, 0.12, 1);
    const k = 0.08 * Math.min(8, Math.floor((Y + 8) / 5));
    put(o, 0.9 - k, 0.85 - k, 0.8 - 0.5 * k, 1);
  }],
  'test-signs': [(X, Y, o) => {
    const n = Math.floor(X / 1.5), x = X - 1.5 * n - 0.75, y = Y + 0.4;
    if (Math.abs(x) < 0.05 && Y > -1.5 && y < 0) return put(o, 0.3, 0.3, 0.32, 1);
    if (n & 1 ? x * x + y * y < 0.2 : Math.abs(x) < 0.4 && Math.abs(y) < 0.4) return n & 2 ? put(o, 0.6, 0.1, 0.08, 1) : put(o, 0.1, 0.2, 0.55, 1);
    put(o, 0, 0, 0, 0);
  }, [[-Infinity, -1.51, Infinity, 0.06]]],
  'test-board': [(X, Y, o) => {
    if (Math.abs(X - 0.35) > 0.2 || Y < 0.05 || Y > 0.3) return put(o, 0, 0, 0, 0);
    Math.floor((X + 1) * 40) & 1 ? put(o, 0.9, 0.9, 0.85, 1) : put(o, 0.05, 0.05, 0.06, 1);
  }, [[0.14, 0.04, 0.56, 0.31]]],
  'test-cart': [(X, Y, o) => {
    if (Math.abs(X) < 1.1 && Y > -0.9 && Y < 0.5) return X > 0.3 ? put(o, 0.7, 0.12, 0.08, 1) : put(o, 0.04, 0.06, 0.2, 1);
    if (Math.hypot(Math.abs(X) - 0.7, Y + 1.1) < 0.3) return put(o, 0.03, 0.03, 0.03, 1);
    put(o, 0, 0, 0, 0);
  }, [[-1.11, -1.41, 1.11, 0.51]]],
  'test-ring': [(X, Y, o) => { const d = Math.hypot(X, Y - 0.12); d < 0.12 && d > 0.06 ? put(o, 0.9, 0.7, 0.1, 1) : put(o, 0, 0, 0, 0); }, [[-0.13, -0.01, 0.13, 0.25]]],
};
for (const [name, [draw, extent]] of Object.entries(DRAWN)) {
  SC.PATTERNS[name] = draw;
  if (extent) SC.EXTENTS[name] = extent;
}
const BACK = { name: 'background', depth_m: 200, speed: 0, pattern: 'test-backdrop' };
const SCENES = {
  still: [BACK, { name: 'midground', depth_m: 8, speed: 0, pattern: 'test-signs' }, { name: 'foreground', depth_m: 1.5, speed: 0, pattern: 'test-board' }],
  moving: [BACK, { name: 'midground', depth_m: 8, speed: 3, x_m: -1.2, pattern: 'test-cart' }, { name: 'foreground', depth_m: 1.5, speed: -0.6, pattern: 'test-ring' }],
};
const placed = (scene, name) => {
  if (!Object.hasOwn(SCENES, name)) throw new RangeError(`testscene: ${name}: one of ${Object.keys(SCENES).join(', ')}`);
  scene.preset = `test-${name}`; scene.layers = SCENES[name].map((l) => ({ ...l }));
  return scene;
};
export const testScene = (name, change = {}) => SC.applySceneChange(placed(SC.defaultScene(), name), change);
export function showScene(s, name) {
  if (!s.scene) throw new Error('testscene: showScene comes after a scene input');
  SC.touchScene(placed(s.scene, name));
}

// ---- another park: the start scene's layers, whatever its patterns are called, drawn as nothing a park would be: the
// first a dim wall lit from the right, the nearest a bar across the middle, so that S1 at the start's AF point focuses on
// it, and those between nothing at all. The presets moving and race have the first of them behind their subjects
const OTHER = [
  [(X, Y, o) => { const v = 0.06 + 0.1 * Math.min(1, Math.max(0, X / 140 + 0.5)); put(o, 1.3 * v, v, 0.7 * v, 1); }],
  [(X, Y, o) => put(o, 0, 0, 0, 0)],
  [(X, Y, o) => (Math.abs(X) < 0.06 ? put(o, 0.02, 0.3, 0.3, 1) : put(o, 0, 0, 0, 0)), [[-0.07, -Infinity, 0.07, Infinity]]],
];
// (renderFrame keeps a still layer's drawing by the pattern's name: a frame of other layers takes its place)
const forget = () => { SC.renderFrame(testScene('still'), 8, 6, 0, 1, 1); };
export function swapPark() {
  const kept = [];
  const { layers } = SC.defaultScene(), near = layers.reduce((k, l, i) => (l.depth_m < layers[k].depth_m ? i : k), 0);
  layers.forEach(({ pattern }, i) => {
    const [draw, extent] = OTHER[i === 0 ? 0 : i === near ? 2 : 1];
    kept.push([pattern, SC.PATTERNS[pattern], SC.EXTENTS[pattern]]);
    SC.PATTERNS[pattern] = draw;
    if (extent) SC.EXTENTS[pattern] = extent; else delete SC.EXTENTS[pattern];
  });
  forget();
  return () => {
    for (const [pattern, draw, extent] of kept) { SC.PATTERNS[pattern] = draw; if (extent) SC.EXTENTS[pattern] = extent; else delete SC.EXTENTS[pattern]; }
    forget();
  };
}
export function otherPark(run) {
  const back = swapPark();
  try { return run(); } finally { back(); }
}
