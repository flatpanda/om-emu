// S-SCENE's own subjects: what a scene input can put into any scene (scene.mjs applySceneChange `subject`), one drawing
// for each kind the subject detection of E143, E146 and E147 has (subject.mjs KINDS), with the class a camera's
// detection would put it in, its extent and its parts. Like the rest of S-SCENE the harness's own drawings, no firmware
// evidence. Pure JS, no imports.
//   DRAWN       the drawings by name: { subject: the class, label, pattern(X, Y, o), extent, parts }, and for the person
//               face: { middle, size, eyes }, what a face detector gives of it (face.mjs S-FACEENG)
//   drawnFor(kind)   a drawing by its name, or a RangeError that lists them
// A drawing is a list of shapes, back to front, each an ellipse, a tapered bar or a polygon in metres, with a colour
// (reflectance, linear), a light from the upper left and a texture. It is seen from its side (the person from the
// front), looks to the right, and its middle is at (0, 0). The extent and the parts' are the shapes' own bounds, so the
// box the detection is given is the box of what is drawn. A pattern writes o[0..3] as scene.mjs PATTERNS do.

const LIGHT = [-0.5, 0.78];                      // towards the light, on the picture's plane
const wave = (x, y) => Math.sin(x * 1.7 + 2.1 * Math.sin(y * 0.9)) * Math.sin(y * 1.3 - 1.4 * Math.sin(x * 0.7));    // -1..1, no visible period
const dark = [0.02, 0.02, 0.022];

// ---- shapes: { box: [x0, y0, x1, y1], at(x, y) -> the light on it there, or -1 outside, col, tex, part }
const lit = (nx, ny) => 0.78 + 0.34 * (nx * LIGHT[0] + ny * LIGHT[1]);
// an ellipse of half axes rx, ry turned by deg (anticlockwise)
function oval(cx, cy, rx, ry, col, { deg = 0, ...more } = {}) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = Math.hypot(rx * c, ry * s), h = Math.hypot(rx * s, ry * c);
  return { box: [cx - w, cy - h, cx + w, cy + h], col, ...more, at(x, y) {
    const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry, r = u * u + v * v;
    return r > 1 ? -1 : lit(u * c - v * s, u * s + v * c);
  } };
}
// a bar with round ends, of radius r0 at (x0, y0) and r1 at (x1, y1)
function bar(x0, y0, x1, y1, r0, r1, col, more = {}) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
  return { box: [Math.min(x0 - r0, x1 - r1), Math.min(y0 - r0, y1 - r1), Math.max(x0 + r0, x1 + r1), Math.max(y0 + r0, y1 + r1)], col, ...more, at(x, y) {
    const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2)), r = r0 + t * (r1 - r0);
    const ex = (x - x0 - t * dx) / r, ey = (y - y0 - t * dy) / r;
    return ex * ex + ey * ey > 1 ? -1 : lit(ex, ey);
  } };
}
// a flat polygon [x, y, x, y, ...], lighter at its top
function poly(pts, col, more = {}) {
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2), n = xs.length;
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], h = box[3] - box[1];
  return { box, col, ...more, at(x, y) {
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) if ((ys[i] > y) !== (ys[j] > y) && x < (xs[j] - xs[i]) * (y - ys[i]) / (ys[j] - ys[i]) + xs[i]) inside = !inside;
    return inside ? 0.72 + 0.34 * (y - box[1]) / h : -1;
  } };
}
// a line of bars through the points [x, y, r, x, y, r, ...]
const limb = (pts, col, more) => Array.from({ length: pts.length / 3 - 1 }, (_, i) => bar(pts[3 * i], pts[3 * i + 1], pts[3 * i + 3], pts[3 * i + 4], pts[3 * i + 2], pts[3 * i + 5], col, more));
const wheel = (cx, cy, r, rim) => [oval(cx, cy, r, r, [0.035, 0.035, 0.04]), oval(cx, cy, 0.62 * r, 0.62 * r, rim, {
  tex: (x, y) => (Math.abs(Math.sin(2.5 * Math.atan2(y - cy, x - cx))) < 0.35 ? 0.35 : 1) }), oval(cx, cy, 0.14 * r, 0.14 * r, [0.5, 0.5, 0.52])];

// ---- textures: a factor on the light at (x, y)
const fur = (k, depth = 0.22) => (x, y) => 1 + depth * wave(x * k, y * k * 0.45) + 0.5 * depth * wave(x * k * 2.7 + 5, y * k * 1.2);
const tabby = (x, y) => (Math.sin(95 * x + 14 * Math.sin(17 * y)) > 0.35 ? 0.42 : 1) * fur(170)(x, y);
const barred = (x, y) => (Math.sin(150 * (x + 0.55 * y)) > 0.45 ? 0.45 : 1) * (1 + 0.12 * wave(260 * x, 90 * y));
const cloth = (k) => (x, y) => 1 + 0.12 * wave(k * x, 0.5 * k * y) + (Math.sin(9 * k * (x + y)) > 0 ? 0.04 : -0.04);
const every = (x, step, open) => x - Math.floor(x / step) * step < open;      // the first `open` of each `step`

// ---- the drawings, each in coordinates of its own with the ground at y = 0
function dog() {
  const coat = [0.42, 0.22, 0.09], far = [0.2, 0.105, 0.045], pale = [0.66, 0.5, 0.33], ear = [0.17, 0.08, 0.035], t = fur(120);
  const hind = (x, col) => limb([x, 0.44, 0.105, x + 0.05, 0.26, 0.058, x - 0.035, 0.14, 0.034, x - 0.005, 0.035, 0.032], col, { tex: t });
  const fore = (x, col) => limb([x, 0.42, 0.075, x + 0.012, 0.22, 0.043, x + 0.005, 0.04, 0.032], col, { tex: t });
  return [...hind(-0.27, far), ...fore(0.31, far), oval(-0.255, 0.026, 0.05, 0.026, far), oval(0.335, 0.026, 0.05, 0.026, far),
    ...limb([-0.42, 0.6, 0.04, -0.53, 0.7, 0.034, -0.585, 0.83, 0.02], coat, { tex: t }),
    ...hind(-0.35, coat), bar(-0.31, 0.53, 0.2, 0.55, 0.145, 0.165, coat, { tex: t }), oval(0.23, 0.505, 0.15, 0.175, coat, { tex: t }),
    ...fore(0.24, coat), oval(-0.34, 0.026, 0.055, 0.026, pale), oval(0.265, 0.026, 0.055, 0.026, pale),
    bar(0.29, 0.61, 0.43, 0.8, 0.125, 0.088, coat, { tex: t }), bar(0.36, 0.55, 0.4, 0.64, 0.04, 0.04, pale, { tex: t }),
    bar(0.3, 0.765, 0.475, 0.675, 0.017, 0.017, [0.5, 0.03, 0.03]), oval(0.47, 0.655, 0.018, 0.018, [0.7, 0.55, 0.15]),
    oval(0.48, 0.865, 0.115, 0.1, coat, { tex: t, part: 'head' }), bar(0.55, 0.835, 0.675, 0.81, 0.063, 0.043, pale, { tex: t, part: 'head' }),
    bar(0.575, 0.79, 0.69, 0.782, 0.007, 0.006, ear, { part: 'head' }), oval(0.71, 0.828, 0.023, 0.02, dark, { part: 'head' }),
    oval(0.415, 0.845, 0.048, 0.1, ear, { deg: -14, tex: t, part: 'head' }),
    oval(0.53, 0.893, 0.018, 0.017, dark, { part: 'eye' }), oval(0.525, 0.899, 0.005, 0.005, [0.9, 0.9, 0.9])];
}
function cat() {
  const coat = [0.33, 0.27, 0.2], far = [0.16, 0.13, 0.1], pale = [0.62, 0.57, 0.5], pink = [0.5, 0.25, 0.22], t = tabby;
  const leg = (x, bend, col) => [...limb([x, 0.2, 0.052, x + bend, 0.11, 0.026, x, 0.02, 0.019], col, { tex: t }), oval(x + 0.012, 0.014, 0.028, 0.014, pale)];
  return [...leg(-0.13, 0.02, far), ...leg(0.19, 0.008, far),
    ...limb([-0.2, 0.25, 0.024, -0.28, 0.31, 0.022, -0.31, 0.41, 0.021, -0.28, 0.5, 0.016], coat, { tex: t }),
    bar(-0.14, 0.235, 0.13, 0.235, 0.078, 0.07, coat, { tex: t }), oval(-0.15, 0.225, 0.082, 0.085, coat, { tex: t }),
    ...leg(-0.17, 0.028, coat), ...leg(0.14, 0.01, coat), bar(0.15, 0.255, 0.22, 0.33, 0.06, 0.048, coat, { tex: t }), oval(0.195, 0.235, 0.032, 0.05, pale, { deg: 20 }),
    poly([0.182, 0.4, 0.178, 0.462, 0.226, 0.425], coat, { part: 'head' }), poly([0.245, 0.424, 0.283, 0.466, 0.29, 0.4], coat, { part: 'head' }),
    poly([0.253, 0.424, 0.279, 0.452, 0.284, 0.41], pink, { part: 'head' }),
    oval(0.238, 0.373, 0.066, 0.058, coat, { tex: t, part: 'head' }), oval(0.277, 0.35, 0.033, 0.024, pale, { part: 'head' }), oval(0.303, 0.358, 0.009, 0.007, pink, { part: 'head' }),
    oval(0.267, 0.386, 0.013, 0.0125, [0.5, 0.58, 0.12], { part: 'eye' }), oval(0.27, 0.386, 0.0038, 0.0105, dark), oval(0.264, 0.391, 0.003, 0.003, [0.9, 0.9, 0.9])];
}
// a kestrel-like bird in flight, its wings up
function bird() {
  const back = [0.45, 0.2, 0.075], pale = [0.68, 0.53, 0.33], slate = [0.2, 0.23, 0.28], tip = [0.07, 0.065, 0.065], speck = (x, y) => (wave(240 * x, 170 * y) > 0.45 ? 0.35 : 1);
  return [poly([-0.03, 0.055, -0.2, 0.36, -0.115, 0.335, -0.01, 0.25, 0.05, 0.15, 0.06, 0.05], [0.2, 0.15, 0.1], { tex: barred }),                             // the far wing
    poly([-0.12, 0.01, -0.34, -0.062, -0.36, -0.03, -0.345, 0.003, -0.13, 0.045], slate, { tex: (x, y) => (every(x + 0.4, 0.035, 0.008) ? 0.4 : 1) * (1 + 0.1 * wave(90 * x, 200 * y)) }),
    poly([-0.335, -0.06, -0.372, -0.052, -0.372, -0.01, -0.34, 0.0], tip),
    oval(-0.005, 0.005, 0.145, 0.057, pale, { deg: 9, tex: speck }), oval(-0.02, 0.026, 0.125, 0.036, back, { deg: 9, tex: speck }),
    ...limb([-0.05, -0.045, 0.01, -0.085, -0.066, 0.006], [0.6, 0.45, 0.06]),
    poly([-0.075, 0.03, -0.04, 0.17, 0.0, 0.3, 0.065, 0.405, 0.085, 0.38, 0.095, 0.3, 0.1, 0.2, 0.09, 0.1, 0.075, 0.035], back, { tex: barred }),           // the near wing
    poly([-0.013, 0.262, 0.065, 0.405, 0.088, 0.385, 0.095, 0.305, 0.045, 0.25], tip, { tex: (x, y) => 1 + 0.8 * (Math.sin(210 * (x - 0.45 * y)) > 0.6) }),
    bar(0.1, 0.035, 0.14, 0.052, 0.045, 0.04, slate, { part: 'head' }), oval(0.157, 0.058, 0.043, 0.038, slate, { part: 'head', tex: fur(260, 0.1) }),
    oval(0.17, 0.042, 0.022, 0.016, pale, { part: 'head' }), poly([0.192, 0.068, 0.212, 0.064, 0.224, 0.05, 0.221, 0.041, 0.21, 0.05, 0.193, 0.048], [0.16, 0.15, 0.14], { part: 'head' }),
    poly([0.186, 0.07, 0.198, 0.069, 0.199, 0.052, 0.187, 0.05], [0.7, 0.55, 0.08], { part: 'head' }),
    oval(0.171, 0.067, 0.0105, 0.01, [0.72, 0.56, 0.08], { part: 'eye' }), oval(0.172, 0.067, 0.0075, 0.0072, dark), oval(0.169, 0.07, 0.0022, 0.0022, [0.9, 0.9, 0.9])];
}
// an airliner on its approach, the wheels out
function airplane() {
  const white = [0.78, 0.79, 0.8], belly = [0.42, 0.44, 0.47], blue = [0.04, 0.12, 0.42], metal = [0.4, 0.41, 0.43], glass = [0.03, 0.04, 0.055];
  const skin = (x, y) => (Math.abs(y - 0.35) < 0.24 && x > -12.5 && x < 13.2 && every(x + 30, 0.72, 0.4) ? 0.07 : every(x + 30, 3.6, 0.05) ? 0.86 : 1);
  const door = (x) => poly([x, -0.95, x, 0.95, x + 0.85, 0.95, x + 0.85, -0.95], [0.66, 0.67, 0.69]);
  const gear = (x, y) => [bar(x, -1.7, x, y + 0.4, 0.14, 0.11, metal), oval(x - 0.42, y, 0.5, 0.5, [0.03, 0.03, 0.035]), oval(x + 0.42, y, 0.5, 0.5, [0.03, 0.03, 0.035]), oval(x - 0.42, y, 0.2, 0.2, metal), oval(x + 0.42, y, 0.2, 0.2, metal)];
  return [poly([-13.6, 1.0, -19.0, 2.1, -20.2, 2.15, -17.2, 0.9], belly), ...gear(-1.6, -3.7), ...gear(12.2, -3.7),
    poly([-11.8, 1.6, -17.0, 8.2, -19.6, 8.3, -17.8, 1.4], blue, { tex: (x, y) => (every(y + 0.42 * x + 40, 2.4, 0.45) ? 3.2 : 1) }),
    poly([-9.5, -1.95, -18.6, 0.55, -18.9, 1.15, -17.5, 1.75, -9.5, 2.0], white), bar(-10, 0, 13.6, 0, 2.0, 2.0, white, { tex: skin }),
    oval(14, -0.12, 4.0, 1.88, white, { part: 'cockpit' }), poly([-15, -0.95, -15, -0.6, 17.7, -0.6, 17.4, -0.95], blue),
    bar(-8.5, -1.42, 10.5, -1.42, 0.5, 0.5, belly), door(12.6), door(-12.2),
    poly([15.2, 0.62, 15.35, 1.2, 16.15, 1.1, 16.75, 0.55, 16.7, 0.42], glass, { part: 'cockpit' }), poly([15.85, 0.45, 15.9, 1.12, 16.0, 1.11, 15.97, 0.45], white),
    bar(2.8, -2.35, 6.0, -2.3, 0.95, 1.1, metal), bar(4.6, -2.32, 5.9, -2.3, 1.08, 1.14, blue), oval(6.95, -2.3, 0.28, 0.98, glass), poly([1.0, -2.3, 2.8, -1.6, 2.8, -3.0], [0.2, 0.2, 0.21]),
    poly([5.6, -0.9, 3.2, -1.55, -7.8, -0.35, -9.4, 0.75, -9.1, 1.0, -6.6, -0.05, 1.2, -0.65], [0.5, 0.52, 0.55], { tex: (x) => (every(x + 30, 2.7, 0.09) ? 0.7 : 1) })];
}
// an electric locomotive with its driver's cab
function train() {
  const red = [0.5, 0.035, 0.03], cream = [0.7, 0.64, 0.5], grey = [0.24, 0.25, 0.27], glass = [0.035, 0.05, 0.065], black = [0.05, 0.05, 0.055], steel = [0.42, 0.43, 0.45];
  const ribs = (x, y) => (every(y + 10, 0.13, 0.045) ? 0.45 : 1), panel = (x) => (every(x + 20, 2.05, 0.045) ? 0.6 : 1);
  const bogie = (x) => [poly([x - 2.2, 0.55, x - 1.9, 1.15, x + 1.9, 1.15, x + 2.2, 0.55, x + 0.4, 0.45, x - 0.4, 0.45], black), ...[-1.35, 1.35].flatMap((d) => [...wheel(x + d, 0.55, 0.55, steel), bar(x + d - 0.3, 0.92, x + d + 0.3, 0.92, 0.1, 0.1, grey)])];
  const vent = (x) => poly([x, 2.35, x, 3.15, x + 1.45, 3.15, x + 1.45, 2.35], grey, { tex: ribs });
  const rod = (...p) => bar(...p, 0.045, 0.045, steel);
  return [rod(-4.6, 4.05, -3.2, 4.65), rod(-3.2, 4.65, -4.5, 5.2), bar(-5.1, 5.24, -3.9, 5.24, 0.06, 0.06, steel), bar(-5.3, 4.02, -2.7, 4.02, 0.09, 0.09, black), ...[-5.0, -3.0].map((x) => oval(x, 3.95, 0.16, 0.2, [0.4, 0.15, 0.08])),
    poly([-6.8, 3.7, -6.5, 4.0, 5.9, 4.0, 6.5, 3.7], grey, { tex: panel }),
    ...bogie(-5.2), ...bogie(5.2), poly([-2.6, 0.55, -2.6, 1.2, 2.6, 1.2, 2.6, 0.55], black, { tex: panel }),
    poly([-8.9, 1.05, -9.0, 2.0, -8.45, 3.6, -8.2, 3.75, 8.2, 3.75, 8.45, 3.6, 9.0, 2.0, 8.9, 1.05], red, { tex: panel }),
    poly([-8.97, 1.75, -9.0, 2.0, -8.97, 2.1, 8.97, 2.1, 9.0, 2.0, 8.97, 1.75], cream), poly([-8.9, 1.05, -8.92, 1.25, 8.92, 1.25, 8.9, 1.05], grey),
    ...[-5.2, -3.2, -1.2, 0.8, 2.8].map(vent),
    poly([-8.55, 2.35, -8.28, 3.25, -7.6, 3.25, -7.6, 2.35], glass), poly([6.5, 1.3, 6.5, 3.4, 7.15, 3.4, 7.15, 1.3], [0.36, 0.025, 0.022]), bar(6.38, 1.4, 6.38, 2.6, 0.03, 0.03, steel),
    poly([7.3, 1.2, 7.3, 3.7, 8.2, 3.73, 8.45, 3.6, 9.0, 2.0, 8.92, 1.2], red, { part: 'cab' }), poly([7.3, 1.75, 7.3, 2.1, 8.97, 2.1, 9.0, 2.0, 8.97, 1.75], cream),
    poly([7.5, 2.4, 7.5, 3.3, 7.95, 3.3, 7.95, 2.4], glass), poly([8.1, 2.35, 8.1, 3.35, 8.4, 3.35, 8.72, 2.35], [0.09, 0.13, 0.16], { tex: (x, y) => (Math.abs(y - 2.35 - 3 * (x - 8.1)) < 0.12 ? 3 : 1) }),
    oval(8.83, 1.5, 0.09, 0.14, [0.95, 0.93, 0.8]), oval(8.3, 3.56, 0.1, 0.08, [0.95, 0.93, 0.8]),
    bar(8.9, 1.0, 9.18, 1.0, 0.09, 0.09, steel), bar(9.22, 0.85, 9.22, 1.15, 0.05, 0.05, black), bar(-9.18, 1.0, -8.9, 1.0, 0.09, 0.09, steel), bar(-9.22, 0.85, -9.22, 1.15, 0.05, 0.05, black)];
}
// a single-seater on the track
function car() {
  const paint = [0.02, 0.16, 0.5], trim = [0.85, 0.5, 0.03], carbon = [0.045, 0.045, 0.05], rim = [0.3, 0.3, 0.32], white = [0.82, 0.82, 0.8];
  return [bar(-1.5, 0.36, 2.3, 0.3, 0.025, 0.02, carbon), ...wheel(1.62, 0.355, 0.335, [0.13, 0.13, 0.14]),
    poly([-2.62, 0.6, -2.62, 0.98, -2.02, 0.92, -2.05, 0.6], carbon), poly([-2.6, 0.84, -2.6, 0.99, -2.0, 0.94, -2.05, 0.82], trim), bar(-2.2, 0.35, -2.25, 0.82, 0.04, 0.04, carbon),
    poly([2.25, 0.07, 2.3, 0.2, 2.86, 0.17, 2.9, 0.07], trim), poly([2.62, 0.06, 2.55, 0.31, 2.92, 0.3, 2.95, 0.06], carbon),
    poly([-1.95, 0.1, -2.05, 0.42, -1.2, 0.62, -0.62, 0.93, -0.42, 0.94, -0.3, 0.66, 0.42, 0.62, 1.1, 0.53, 2.45, 0.3, 2.62, 0.2, 2.3, 0.17, 1.0, 0.12], paint, { tex: (x, y) => (Math.abs(y - 0.4 + 0.07 * x) < 0.028 ? 2.6 : 1) }),
    poly([-1.3, 0.1, -1.35, 0.34, -0.5, 0.52, 0.5, 0.5, 0.62, 0.36, 0.55, 0.1], [0.03, 0.2, 0.6]), poly([0.4, 0.2, 0.44, 0.46, 0.57, 0.44, 0.6, 0.22], carbon), poly([-1.5, 0.05, -1.5, 0.11, 1.0, 0.11, 1.05, 0.05], carbon),
    oval(-0.85, 0.36, 0.15, 0.13, white), bar(-0.88, 0.29, -0.81, 0.43, 0.018, 0.018, dark), bar(-0.92, 0.38, -0.81, 0.43, 0.014, 0.014, dark), oval(-0.52, 0.86, 0.09, 0.055, carbon),
    oval(0.0, 0.76, 0.135, 0.14, trim, { part: 'helmet', tex: (x, y) => (Math.abs(y - 0.85) < 0.018 ? 0.1 : 1) }), poly([0.02, 0.715, 0.01, 0.8, 0.122, 0.812, 0.136, 0.74, 0.12, 0.712], [0.05, 0.06, 0.09], { part: 'helmet', tex: (x, y) => (Math.abs(y - 0.785) < 0.009 ? 5 : 1) }),
    ...limb([-0.4, 0.86, 0.026, 0.12, 0.915, 0.024, 0.5, 0.8, 0.022, 0.62, 0.6, 0.022], carbon), poly([-0.3, 0.6, -0.3, 0.67, 0.55, 0.65, 0.95, 0.55], paint),
    ...wheel(-1.68, 0.36, 0.36, rim), ...wheel(1.72, 0.345, 0.345, rim)];
}
// a person standing, from the front, looking at the camera. PERSON_FACE: the face as a detector gives one, its middle and
// its size (I: from the brows to the chin, as wide as it is high), and two points of each eye, its corners, the outer
// first; the eye on the picture's left (the person's right) first
const EYE = [0.032, 1.645, 0.0155];
const PERSON_FACE = { middle: [0, 1.62], size: 0.15, eyes: [-1, 1].map((s) => [[s * (EYE[0] + EYE[2]), EYE[1]], [s * (EYE[0] - EYE[2]), EYE[1]]]) };
function person() {
  const skin = [0.6, 0.36, 0.25], hair = [0.06, 0.035, 0.02], coat = [0.42, 0.07, 0.05], coatDark = [0.3, 0.05, 0.036], jeans = [0.06, 0.1, 0.2], shoe = [0.2, 0.12, 0.06], shirt = [0.75, 0.74, 0.7];
  const c = { tex: cloth(28) }, j = { tex: cloth(45) };
  return [oval(-0.13, 0.04, 0.065, 0.04, shoe), oval(0.13, 0.04, 0.065, 0.04, shoe),
    ...limb([-0.095, 0.88, 0.1, -0.11, 0.5, 0.07, -0.12, 0.09, 0.055], jeans, j), ...limb([0.095, 0.88, 0.1, 0.11, 0.5, 0.07, 0.12, 0.09, 0.055], jeans, j),
    oval(-0.3, 0.8, 0.042, 0.06, skin), oval(0.3, 0.8, 0.042, 0.06, skin),
    ...limb([-0.2, 1.36, 0.075, -0.265, 1.1, 0.06, -0.295, 0.86, 0.048], coatDark, c), ...limb([0.2, 1.36, 0.075, 0.265, 1.1, 0.06, 0.295, 0.86, 0.048], coatDark, c),
    bar(0, 1.4, 0, 1.53, 0.06, 0.055, [0.48, 0.28, 0.19]), poly([-0.2, 0.82, -0.19, 1.1, -0.235, 1.4, -0.15, 1.455, 0.15, 1.455, 0.235, 1.4, 0.19, 1.1, 0.2, 0.82], coat, c),
    poly([-0.075, 1.455, 0, 1.24, 0.075, 1.455], shirt), bar(0, 0.84, 0, 1.25, 0.006, 0.006, [0.6, 0.6, 0.6]), poly([-0.16, 0.95, -0.15, 1.06, -0.06, 1.05, -0.06, 0.94], coatDark), poly([0.16, 0.95, 0.15, 1.06, 0.06, 1.05, 0.06, 0.94], coatDark),
    oval(0, 1.665, 0.098, 0.115, hair, { tex: fur(190, 0.3) }), oval(-0.083, 1.625, 0.014, 0.026, skin), oval(0.083, 1.625, 0.014, 0.026, skin), oval(0, 1.63, 0.08, 0.108, skin),
    poly([-0.083, 1.66, -0.075, 1.735, 0, 1.765, 0.075, 1.735, 0.083, 1.66, 0.045, 1.705, -0.02, 1.712], hair, { tex: fur(190, 0.3) }),
    ...[-1, 1].flatMap((s) => [oval(EYE[0] * s, EYE[1], EYE[2], 0.0085, [0.85, 0.83, 0.8]), oval(EYE[0] * s, EYE[1], 0.0075, 0.0078, [0.07, 0.04, 0.02]), bar(0.018 * s, 1.669, 0.048 * s, 1.667, 0.004, 0.003, hair)]),
    poly([-0.013, 1.602, 0, 1.64, 0.013, 1.602], [0.5, 0.28, 0.19]), bar(-0.024, 1.573, 0.024, 1.573, 0.006, 0.006, [0.45, 0.13, 0.11])];
}

// The shapes moved so that their bounds' middle is (0, 0), as a pattern with its extent and its parts' (by name). A drawing
// with a face has the face and its two eyes, each as wide as high, as its parts
function drawing(subject, label, shapes, front_face = null) {
  const bounds = (list) => list.reduce((b, { box }) => [Math.min(b[0], box[0]), Math.min(b[1], box[1]), Math.max(b[2], box[2]), Math.max(b[3], box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const all = bounds(shapes), mx = (all[0] + all[2]) / 2, my = (all[1] + all[3]) / 2, moved = (b) => [b[0] - mx, b[1] - my, b[2] - mx, b[3] - my];
  const front = [...shapes].reverse(), names = [...new Set(shapes.map((s) => s.part).filter(Boolean))];
  const at = ([x, y]) => [x - mx, y - my], square = ([x, y], w) => [x - w / 2, y - w / 2, x + w / 2, y + w / 2];
  const face = front_face && { middle: at(front_face.middle), size: front_face.size, eyes: front_face.eyes.map((e) => e.map(at)) };
  const of_face = face && { face: square(face.middle, face.size), ...Object.fromEntries(face.eyes.map(([a, b], i) => [`eye_${i + 1}`, square([(a[0] + b[0]) / 2, a[1]], Math.abs(a[0] - b[0]))])) };
  return { subject, label, extent: moved(all), ...(face ? { face } : {}), parts: { ...Object.fromEntries(names.map((n) => [n, moved(bounds(shapes.filter((s) => s.part === n)))])), ...of_face },
    pattern(X, Y, o) {
      const x = X + mx, y = Y + my;
      for (const s of front) {
        const b = s.box;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
        const l = s.at(x, y);
        if (l < 0) continue;
        const k = s.tex ? l * s.tex(x, y) : l, c = s.col;
        o[0] = Math.min(1, c[0] * k); o[1] = Math.min(1, c[1] * k); o[2] = Math.min(1, c[2] * k); o[3] = 1;
        return;
      }
      o[0] = o[1] = o[2] = o[3] = 0;
    } };
}
export const DRAWN = {
  car: drawing('motorsports', 'racing car', car()), airplane: drawing('airplanes', 'airliner', airplane()), train: drawing('trains', 'locomotive', train()),
  bird: drawing('birds', 'bird in flight', bird()), dog: drawing('animals', 'dog', dog()), cat: drawing('animals', 'cat', cat()), person: drawing('humans', 'person', person(), PERSON_FACE),
};
export function drawnFor(kind) {
  if (typeof kind !== 'string' || !Object.hasOwn(DRAWN, kind)) throw new RangeError(`scene: subject ${JSON.stringify(kind)}: one of ${Object.keys(DRAWN).join(', ')}, or none`);
  return DRAWN[kind];
}
