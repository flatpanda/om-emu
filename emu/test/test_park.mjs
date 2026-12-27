// The park of S-SCENE's presets static and moving (src/lab/scenepark.mjs), pure:
//   parkDrawingUnits  each pattern is transparent outside its EXTENTS at the pixel sizes of 7 to 300 mm; no crown ends
//                     in a straight upright edge anywhere along 60 m of trees (the control: the crowns drawn until
//                     2026-12-27, cut at the edges of their cells, do); what the AF tests aim at: the signpost's boards
//                     round the AF point, the sky, and through the trees' shadows the meadow; a lettered board in the
//                     frame's middle at every focal length and the other two distances beside it (the control: the
//                     signpost moved aside); a subject added without a place is not behind the signpost (the control:
//                     in the middle it is); the mean light of the frame within 0.1 EV of the flat park's at 14 to 40
//                     mm (the control: with a darker sky it is not); a strip of points gives each point's own result
//   node emu/test/test_park.mjs
import * as SC from '../src/lab/scene.mjs';
import { parkStrip } from '../src/lab/scenepark.mjs';
import { DRAWN } from '../src/lab/scenesubjects.mjs';

// The crowns until 2026-12-27: a disc in each cell of 2.2 m, drawn inside the cell alone
const wave = (x) => { let h = Math.imul(x | 0, 0x9E3779B1) ^ 0x85EBCA6B; h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
function cutTrees(X, Y, o) {
  const cell = Math.floor(X / 2.2), cx = (cell + 0.5) * 2.2 + (wave(cell) - 0.5), h = 1.4 + 1.6 * wave(cell + 77), r = 0.7 + 0.5 * wave(cell + 13);
  o[3] = (X - cx) ** 2 + (Y - h + r * 0.4) ** 2 < r * r ? 1 : 0;
}
// The longest upright edge (m) of a pattern over X -30..30 m, Y above the trunks' lower halves
function longestEdge(pattern) {
  const D = 0.03, W = 2000, o = new Float64Array(4), run = new Int32Array(W);
  let before = new Uint8Array(W), best = 0;
  for (let Y = 0.3; Y < 3.8; Y += D) {
    const now = new Uint8Array(W);
    for (let i = 0; i < W; i++) { pattern((i - W / 2 + 0.5) * D, Y, o, D / 4); now[i] = o[3] > 0.5 ? 1 : 0; }
    for (let i = 1; i < W; i++) {
      // an edge on the same side of the same column as in the row below
      run[i] = now[i] !== now[i - 1] ? (before[i] === now[i] && before[i - 1] === now[i - 1] ? run[i] + 1 : 1) : 0;
      best = Math.max(best, run[i]);
    }
    before = now;
  }
  return best * D;
}

export function parkDrawingUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const base = SC.defaultScene(), o = new Float64Array(4), DEPTH = { trees: 8, post: 1.5, rider: 8, ball: 1.5 };
  for (const [name, z] of Object.entries(DEPTH)) {
    const out = [];
    let inside = 0;
    for (const mm of [7, 12, 25, 60, 150, 300]) {
      const s = 17.4 / 201 * z / mm;
      for (let y = -76; y <= 76; y++) for (let x = -101; x <= 101; x++) {
        const X = x * s, Y = y * s;
        SC.PATTERNS[name](X, Y, o, s);
        if (o[3] === 0) continue;
        if (SC.EXTENTS[name].some(([x0, y0, x1, y1]) => X >= x0 && X <= x1 && Y >= y0 && Y <= y1)) inside++; else out.push(`${mm} mm: ${X.toFixed(3)}, ${Y.toFixed(3)}`);
      }
    }
    ok(inside > 1000 && !out.length, `${name}: opaque outside its extents at ${out.length} places: ${out.slice(0, 3).join('; ')}`);
  }
  const edge = longestEdge(SC.PATTERNS.trees), cut = longestEdge(cutTrees);
  ok(edge < 0.36, `an upright edge of ${edge.toFixed(2)} m in the crowns`);
  ok(cut > 0.7, `the control: the cut crowns' longest upright edge is ${cut.toFixed(2)} m`);
  // the signpost: opaque in a patch round the AF point of the AF tests, [0.72, 0.35] at 25 mm, in both aspects
  const patch = [];
  for (const aspect of [2 / 3, 3 / 4]) for (const dx of [-0.02, 0, 0.02]) for (const dy of [-0.01, 0, 0.01]) patch.push(SC.focusAt({ ...base, af_point: [0.72 + dx, 0.35 + dy] }, 0, aspect));
  ok(patch.every((z) => z === 1.5), `the AF point on the signpost: ${patch}`);
  // the frame's middle: on a board from 7 to 300 mm, with both paint and bare wood in the picture of 300 mm (the control:
  // with the signpost 0.23 m to the right, its place until 2026-12-27, neither); beside it at 25 mm the other two
  // distances; the ball and the cyclist cross it
  const at = (mm, x, y, preset = 'static', t = 0) => SC.focusAt(SC.applySceneChange(base, { preset, focal_mm: mm, af_point: [x, y] }), t, 0.75);
  const middle = () => {
    const w = 17.4 * 1.5 / 300, shades = { ink: 0, wood: 0 };
    for (let y = -20; y <= 20; y++) for (let x = -27; x <= 27; x++) { SC.PATTERNS.post(x * w / 54, y * w / 54, o, w / 1620); if (o[3] === 1) shades[o[0] < 0.1 ? 'ink' : 'wood']++; }
    return [7, 12, 25, 60, 150, 300].every((mm) => at(mm, 0.5, 0.5) === 1.5) && shades.ink > 200 && shades.wood > 1000;
  };
  ok(middle(), 'the frame\'s middle is not on a lettered board at every focal length');
  const post = SC.PATTERNS.post;
  try { SC.PATTERNS.post = (X, Y, p, s) => post(X - 0.23, Y, p, s); ok(!middle(), 'the control: the signpost moved aside, and the middle is still on it'); } finally { SC.PATTERNS.post = post; }
  const beside = new Set();
  for (let x = 0.05; x < 1; x += 0.05) beside.add(at(25, x, 0.5));
  ok([1.5, 8, 200].every((z) => beside.has(z)), `the distances along the middle of the picture at 25 mm: ${[...beside]}`);
  const crossing = new Set(Array.from({ length: 400 }, (_, i) => at(25, 0.5, 0.5, 'moving', i / 20)));
  ok([1.5, 8, 200].every((z) => crossing.has(z)), `the distances in the middle of the moving picture: ${[...crossing]}`);
  // an added subject without a place stands beside the signpost: at 14 to 40 mm the park hides a quarter of it at most
  // (the control: in the frame's middle, where it went until 2026-12-27, more than half of each at 25 mm)
  const seen = (kind, mm, place) => {
    const s = SC.applySceneChange(base, { focal_mm: mm, subject: { kind, ...place } }), l = s.layers.at(-1), w = 17.4 * l.depth_m / mm, [X0, Y0, X1, Y1] = SC.SUBJECTS[kind].extent;
    let on = 0, all = 0;
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
      const X = X0 + (X1 - X0) * (i + 0.5) / 40, Y = Y0 + (Y1 - Y0) * (j + 0.5) / 40;
      SC.PATTERNS[kind](X, Y, o, 0);
      if (o[3] === 0) continue;
      all++;
      if (SC.focusAt({ ...s, af_point: [0.5 + (X + l.x_m) / w, 0.5 - (Y + l.y_m) / (w * 0.75)] }, 0, 0.75) === l.depth_m) on++;
    }
    return on / all;
  };
  for (const kind of Object.keys(DRAWN)) {
    const shares = [14, 25, 40].map((mm) => seen(kind, mm, {})), mid = seen(kind, 25, { at: [0.5, 0.5] });
    ok(shares.every((v) => v > 0.75) && mid < 0.5, `${kind} without a place, seen at 14, 25 and 40 mm: ${shares.map((v) => v.toFixed(2))}; the control, in the middle: ${mid.toFixed(2)}`);
  }
  // the darkest a shadow gets is under half opaque
  const under = [];
  let dark = 0;
  for (let X = -9; X < 9; X += 0.03) for (const Y of [-1.5, -1.4, -1.3]) { SC.PATTERNS.trees(X, Y, o, 0); if (o[3] > 0 && o[1] < 0.031 && o[1] > 0.029 && o[0] < 0.0121) { dark++; under.push(o[3]); } }
  ok(dark > 50 && Math.max(...under) < 0.5, `the shadows on the ground: ${dark} places, up to ${Math.max(...under)}`);
  // the light: log2 of the frame's mean over mid-grey, the flat park's figures (measured with sceneLight at 848defd4)
  const mean = (mm) => { const { cells } = SC.sceneLight(SC.applySceneChange(base, { focal_mm: mm }), 0, 0.75, { cols: 18, rows: 18, field: [1, 1], spot: [0.14, 0.18] }); return Math.log2(cells.reduce((a, b) => a + b) / cells.length); };
  const FLAT = { 14: 0.929, 25: 1.066, 40: 1.114 }, off = () => Object.entries(FLAT).map(([mm, v]) => +(mean(+mm) - v).toFixed(3));
  const now = off(), sky = SC.PATTERNS.sky;
  ok(now.every((v) => Math.abs(v) < 0.1), `the frame's mean light at 14, 25 and 40 mm against the flat park's: ${now} EV`);
  try { SC.PATTERNS.sky = (X, Y, p, s) => { sky(X, Y, p, s); for (const c of [0, 1, 2]) p[c] *= 0.8; }; ok(off().every((v) => Math.abs(v) > 0.1), 'the control: a sky a fifth darker, and the light still agrees'); } finally { SC.PATTERNS.sky = sky; }
  // a strip against its points
  for (const name of ['sky', ...Object.keys(DEPTH)]) {
    const s = 17.4 / 200 * (DEPTH[name] ?? 200) / 12, xs = Float64Array.from({ length: 200 }, (_, i) => (i - 100) * s), planes = Array.from({ length: 4 }, () => new Float64Array(200));
    let differ = 0;
    for (let y = -70; y < 70; y += 3) {
      parkStrip(name, xs, 0, 200, y * s, s, planes, 0);
      for (let i = 0; i < 200; i++) { SC.PATTERNS[name](xs[i], y * s, o, s); if (planes.some((p, c) => Math.abs(p[i] - (c < 3 ? o[c] * o[3] : o[3])) > 1e-12)) differ++; }
    }
    ok(differ === 0, `${name}: ${differ} points of a strip are not the points asked alone`);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t = performance.now(), r = parkDrawingUnits();
  console.log(`the park: ${r.checks - r.bad.length}/${r.checks} (${((performance.now() - t) / 1000).toFixed(1)} s)`); r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
