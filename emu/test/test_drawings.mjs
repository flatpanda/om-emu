// The drawings made of shapes (src/lab/scenedraw.mjs): the race's two motorcycles and its track (scenerace.mjs) and the
// subjects that can be added (scenesubjects.mjs), pure:
//   drawingUnits  each pattern is transparent outside its EXTENTS at the pixel sizes of 7 to 300 mm (the control: outside
//                 half of them it is not); a row of points gives each point's own result, whichever way it runs, and again
//                 after rows of another size (the control: a pixel further on it is another); each part's box is that of
//                 the shapes that show there; the track lies under both motorcycles, which keep their numbers, and is
//                 opaque at their wheels, and the subjects added have the numbers after them; the rows of the view shown
//                 are kept (drawn and counted: see there); a motorcycle that moves is whole at a long lens, one at a time
//                 (the control: the park's cyclist is not)
// Nothing here depends on what they look like.
//   node emu/test/test_drawings.mjs
import * as SC from '../src/lab/scene.mjs';
import { area, patternOf } from '../src/lab/scenedraw.mjs';
import { sceneCarry } from '../web/ui.mjs';

const SENSOR = 17.4, RACERS = ['racer', 'chaser'];

export function drawingUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const o = new Float64Array(4), made = Object.keys(SC.SUBJECTS).filter((k) => SC.PATTERNS[k].partAt), base = SC.defaultScene();
  ok(RACERS.every((k) => made.includes(k)) && made.length > RACERS.length, `the drawings made of shapes: ${made}`);
  // the distance each is seen from at 25 mm, as an added subject: 0.45 of the frame
  const sizeOf = (k) => { const [x0, y0, x1, y1] = SC.SUBJECTS[k].extent; return Math.max(x1 - x0, (y1 - y0) / 0.75) / 0.45; };
  for (const name of [...made, 'track']) {
    const wide = name === 'track' ? SENSOR * 12 / 25 : sizeOf(name), out = [];
    let inside = 0, half = 0;
    for (const mm of [7, 12, 25, 60, 150, 300]) for (const w of [162, 54]) {
      const s = wide * 25 / mm / w;
      for (let y = -60; y <= 60; y++) for (let x = -90; x <= 90; x++) {
        const X = x * s * 0.9, Y = y * s * 0.9, within = (k) => SC.EXTENTS[name].some(([x0, y0, x1, y1]) => X >= k * x0 && X <= k * x1 && Y >= k * y0 && Y <= k * y1);
        SC.PATTERNS[name](X, Y, o, s);
        if (o[3] === 0) continue;
        if (within(1)) inside++; else out.push(`${mm} mm: ${X.toFixed(3)}, ${Y.toFixed(3)}`);
        if (!within(0.5)) half++;
      }
    }
    ok(inside > 1000 && !out.length && (half > 100 || name === 'track'), `${name}: opaque outside its extents at ${out.length} places: ${out.slice(0, 3).join('; ')}; the control, half of them: ${half}`);
  }
  // rows against points
  for (const name of made) {
    const n = 200, planes = () => Array.from({ length: 4 }, () => new Float64Array(n)), { strip } = SC.PATTERNS[name];
    let differ = 0, moved = 0;
    for (const s of [0, sizeOf(name) / 160, sizeOf(name) / 90, sizeOf(name) / 160]) for (const way of [1, -1]) {
      const step = s || sizeOf(name) / 160, xs = Float64Array.from({ length: n }, (_, i) => way * (i - n / 2 + 0.37) * step), next = xs.map((x) => x + step);
      for (let y = -60; y < 60; y += 7) {
        const a = planes(), b = planes();
        strip(xs, 0, n, y * step, s, a, 0); strip(next, 0, n, y * step, s, b, 0);
        for (let i = 0; i < n; i++) { SC.PATTERNS[name](xs[i], y * step, o, s); const far = (p) => p.some((v, c) => Math.abs(v[i] - (c < 3 ? o[c] * o[3] : o[3])) > 1e-12); if (far(a)) differ++; if (far(b)) moved++; }
      }
    }
    ok(differ === 0 && moved > 500, `${name}: ${differ} points of its rows are not the points asked alone; the control, a pixel on: ${moved}`);
  }
  // the rows kept, counted by the texture of a drawing of the test's own, asked at each point that is shaded: a view
  // moved up and down at one size, over more rows by far than are kept, then at rest, is drawn from the rows kept again
  // (the control: on its way each is drawn); a frame of more rows than are kept has a part of them kept, and not each
  // one dropped for the next; two sizes in turn, as of two dogs at different distances, are both kept
  {
    let shaded = 0;
    const box = [0, 0, 4, 4], view = patternOf([area([[0, 0, 1], [4, 0, 1], [4, 4, 1], [0, 4, 1]], { c: [0.5, 0.5, 0.5], tex: () => { shaded++; return 1; } })], box, [0, 0], 0.2);
    const n = 10, planes = Array.from({ length: 4 }, () => new Float64Array(n)), xs = Float64Array.from({ length: n }, (_, i) => i * 0.001);
    const drawn = (at, high, s = 0.001) => { let rows = 0; for (let j = 0; j < high; j++) { const was = shaded; view.strip(xs, 0, n, at + j * 0.001, s, planes, 0); if (shaded > was) rows++; } return rows; };
    let way = 0, rest = 0;
    for (let k = 0; k < 20; k++) way += drawn(0.5 + k * 0.1003, 100);
    for (let k = 0; k < 60; k++) rest = drawn(2.6, 100);
    ok(way === 2000 && rest === 0, `a view at rest after a move: ${rest} of its 100 rows drawn again; the control, on the way there: ${way} of 2000`);
    const turns = () => drawn(2.6, 100) + drawn(2.6, 100, 0.002), both = turns(), next = turns();
    ok(both === 100 && next === 0, `two sizes in turn: ${both} rows drawn at first, for the second size alone, then ${next}`);
    drawn(0.2, 1500); drawn(0.2, 1500); drawn(0.2, 1500); drawn(0.2, 1500);
    const again = drawn(0.2, 1500);
    ok(again > 0 && again < 1200, `a frame of more rows than are kept: ${again} of 1500 drawn again`);
  }
  // the parts: where a shape of the part is in front, over the part's box and as much again round it
  for (const name of made) for (const [part, box] of Object.entries(SC.SUBJECTS[name].parts)) {
    if (SC.SUBJECTS[name].face) continue;                            // (a face's box is the detector's, not a shape's)
    const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0, n = 160, seen = [Infinity, Infinity, -Infinity, -Infinity];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const X = x0 - w / 2 + 2 * w * (i + 0.5) / n, Y = y0 - h / 2 + 2 * h * (j + 0.5) / n;
      if (SC.PATTERNS[name].partAt(X, Y) === part) { seen[0] = Math.min(seen[0], X); seen[1] = Math.min(seen[1], Y); seen[2] = Math.max(seen[2], X); seen[3] = Math.max(seen[3], Y); }
    }
    ok(seen.every((v, i) => Math.abs(v - box[i]) < 0.04 * (i & 1 ? h : w)), `${name}: its ${part} shows in ${seen.map((v) => v.toFixed(3))}, the box is ${box.map((v) => v.toFixed(3))}`);
  }
  // the race: the track under both, and there where their wheels stand
  const race = SC.applySceneChange(base, { preset: 'race' }), order = SC.layersByDepth(race).map((l) => l.pattern), z = (p) => race.layers.find((l) => l.pattern === p).depth_m;
  ok(order.join() === 'sky,track,chaser,racer' && race.layers.slice(1, 3).map((l) => l.name).join() === 'far,near', `the race's layers from the back: ${order}, by number ${race.layers.map((l) => l.name)}`);
  const dog = SC.layersByDepth(SC.applySceneChange(race, { subject: { kind: 'dog', depth_m: 20 } })).map((l) => l.pattern);
  ok(dog.join() === 'sky,track,dog,chaser,racer', `with a dog farther away than the track's plane: ${dog}`);
  // the numbers of before there was a track, which logs and scripts have: a subject added to the race is 3, the next 4;
  // the page's own way to carry a scene over (sceneCarry, by number too) gives the same layers
  const J = JSON.stringify, change = (s, ...c) => c.reduce((x, y) => SC.applySceneChange(x, y), s), names = (s) => s.layers.map((l) => l.name).join();
  const two = change(race, { subject: { kind: 'dog', depth_m: 5 } }, { subject: { kind: 'cat', depth_m: 6 } }), put = change(two, { layer: { index: 3, depth_m: 9, speed: 2, x_m: 1 } });
  const by = (s, name) => { const l = s.layers.find((x) => x.name === name); return [l.depth_m, l.speed]; };
  ok(names(two) === 'background,far,near,dog,cat,track' && J(by(put, 'dog')) === '[9,2]' && put.layers[3].x_m === 1 && J(by(put, 'track')) === J(by(race, 'track')), `layer 3 of the race with a dog and a cat, set to 9 m, 2 m/s: ${J(put.layers)}`);
  ok(names(change(two, { subject: null })) === names(race) && names(change(two, { subject: null }, { subject: { kind: 'cat' } })) === 'background,far,near,cat,track', 'the race with its subjects taken away, and one added again');
  const moved = change(put, { layer: { index: 5, depth_m: 13 } }), again = sceneCarry({ ...SC.sceneReport(moved), liveview: true }).reduce((s, { liveview, ...c }) => SC.applySceneChange(s, c), base);
  ok(by(moved, 'track')[0] === 13 && J(again.layers) === J(moved.layers), `the race carried over: ${J(again.layers)}, was ${J(moved.layers)}`);
  for (const p of RACERS) {
    SC.PATTERNS.track(0.3, SC.SUBJECTS[p].extent[1] * z('track') / z(p), o, 0.01);
    ok(o[3] === 1, `the track where the ${p}'s wheels stand: opacity ${o[3]}`);
  }
  // whole, and one at a time, at 150 mm; the same count for the cyclist of the preset moving
  const shows = (preset, mm, patterns) => {
    const s = SC.applySceneChange(SC.applySceneChange(base, { preset }), { focal_mm: mm }), cut = [];
    let n = 0;
    for (let i = 0; i < 80; i++) for (const layer of s.layers.filter((l) => patterns.includes(l.pattern))) {
      const width = SENSOR * layer.depth_m / mm, [X0, , X1] = SC.SUBJECTS[layer.pattern].extent, found = SC.subjectsAt(s, i / 20, 0.75).filter((x) => x.layer === layer.name);
      n += found.length;
      // (a box with both its ends inside the frame has all of the thing between them, or it is cut)
      for (const { box } of found) if (box[0] > 0 && box[2] < 1 && Math.abs((box[2] - box[0]) * width - X1 + X0) > 1e-6) cut.push(i);
      if (found.length > 1) cut.push(i);
    }
    return { n, cut: cut.length };
  };
  const own = shows('race', 150, RACERS), rider = shows('moving', 150, ['rider']);
  ok(own.n > 40 && own.cut === 0 && rider.cut > 0, `at 150 mm: ${own.cut} of ${own.n} motorcycles cut or there twice; the control, the cyclist: ${rider.cut} of ${rider.n}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t = performance.now(), r = drawingUnits();
  console.log(`the drawings made of shapes: ${r.checks - r.bad.length}/${r.checks} (${((performance.now() - t) / 1000).toFixed(1)} s)`); r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
