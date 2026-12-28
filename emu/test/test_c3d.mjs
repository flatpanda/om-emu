// C3D on the OM-1's board (src/lab/c3dtask.mjs, docs/hle-gaps/4.2.md 4.2.19): the module that has the GPU draw the GUI's
// wheels, dials and lines, its task native and CPU 1's part in the lab
//   c3dDrawUnits  (no firmware) src/lab/c3ddraw.mjs: Live GND's place by the firmware's formulas, its line and marker on
//                 a surface with a made sprite table (the line through the marker, turned by the angle, mirrored; the
//                 sprite's first row the lowest), a pixel over nothing and over another; S-C3D's wheel
//                 (src/lab/c3d.mjs): the marker at the track's end at the largest vividness, a value past it not drawn
//                 and named; the corners of Color Creator's and Partial Color's markers; without the sprite, and for a
//                 kind it has no drawing of, no picture. Control: the hue turned the other way puts the marker
//                 elsewhere
//   c3dRuleUnits  (the blocks of E143, E146 and E147, and E118's where it is unpacked) src/fw/facts.mjs c3dModule and
//                 c3dSprites against the addresses read in the disassembly; undefined on E118. Controls: a second copy
//                 of a look-up and a changed form are refused
//   c3dSession    (the process's model: E143, E146 or E147) requests sent to C3D's queue in a play session as the GUI
//                 sends them: a START of kind 5, which the firmware's gate refuses, answers 0 and leaves the module idle
//                 with nothing drawn and its buffers cleared (control: the mutant c3d-uncleared); kind 1's UPDATEs are drawn into START's two buffers in turn, the first one first,
//                 each cleared whole, and the drawn buffer's word follows; one of another kind draws nothing; END makes
//                 the module idle, and a START after it begins with the first buffer again; a START while a drawing
//                 is on waits for its END. Control: with the lab's turn held the word does not change
//   wheelSession  (the process's model: E143 or E147) Color Creator by the camera's own controls, E143's on the Super
//                 Control Panel's Picture Mode, E147's the creative dial at CRT: the GUI asks for {hue, vivid} {0, 4},
//                 the main dial's step for {0, 5} and the sub dial's for {29, 5}; each picture has the firmware's
//                 marker at the formula's corner and not at the two others', and the screen shows the plane. With
//                 --wheel-evf in the viewfinder, whose plane is scaled (A-IMGARGB-2)
//   profileUnits  (no firmware) Profile Select's drawing (4.2.28): the corners at the settings' 0, a spoke's ends, the
//                 middle by the display and the filter's marker, by hand; a stroke's corners and the even-odd rule by
//                 area; the colour figure and the filters' wheel with sprites of one pixel. Controls: the other turn, the
//                 other middle, a corner cut off, parameters without a drawing, HDMI, a sprite missing
//   profileSession (E147; --profile, --profile-evf) the creative dial at MONO and at COLOR on the monitor and in the
//                 viewfinder: what the GUI asks for at each dial step, the chosen hue's marker at the formula's place and
//                 not at the step's before, nor where the other display's middle is; the screen changes; S-C3DREQ is not
//                 listed
//   coreFinder    (E137, E144, E148; --core-evf) Color Creator in the viewfinder drawn by the firmware on the C3D core's
//                 model (--c3d model): the plane is scaled and shown (A-IMGARGB-2), IMG2 alone has the wheel's colours
//                 round its middle, and each dial changes them. Control: without the assumption no frame is made
//   node emu/test/test_c3d.mjs [--draw] [--profile-units] [--rules] [--session] [--wheel] [--wheel-evf] [--profile]
//     [--profile-evf] [--core-evf]       (OM_EMU_MODEL=E146, E147 for the other bodies, E137, E144, E148 for --core-evf)
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const h = (x) => '0x' + (x >>> 0).toString(16), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

// the module's words and the sprite tables (D, tools/mn10300dis.sh: the functions named at the rules)
const WORDS = {
  E143: { drawn: 0x62b28be8, status: 0xa320b1f0, device: 0xa320b1ec, width: 0xa320b1e8, height: 0xa320b1ea, layer: 0x62b28bd0, buffers: 0xa320b110 },
  E146: { drawn: 0x62b80db4, status: 0xa320f1e8, device: 0xa320f1e4, width: 0xa320f1e0, height: 0xa320f1e2, layer: 0xa341ecc4, buffers: 0xa320f104 },
  E147: { drawn: 0x62b7a2ac, status: 0xa320e838, device: 0xa320e834, width: 0xa320e830, height: 0xa320e832, layer: 0xa3405af4, buffers: 0xa320e778 },
};
const SPRITES = {
  E143: { sets: 0x612b2a18, count: 9, rects: 0x612b2910, lists: 0x612b2b10, listCount: 9, hues: 0x612b2a60 },
  E146: { sets: 0x612cb0ec, count: 10, rects: 0x612cafd4, lists: 0x612cb1f4, listCount: 10, hues: 0x612cb13c },
  E147: { sets: 0x612e07c4, count: 11, rects: 0x612e055c, lists: 0x612e090c, listCount: 21, hues: 0x612e081c },
};
const LOOKUPS = { E143: 0x101ce87, E146: 0x1027141, E147: 0x103070e };
const FORMS = { E143: 0x101d985, E146: 0x1027c99, E147: 0x103106e };   // the drawn-buffer function in the block

export async function c3dDrawUnits() {
  const t = tester('C3D pictures'), { ok } = t;
  const { Surface, Sprites, drawPicture, liveGndPlace, creatorPlace, partPlace } = await import('../src/lab/c3ddraw.mjs');
  const param = (x, y, angle, mirror) => new Uint8Array([x & 0xFF, y & 0xFF, angle & 0xFF, angle >> 8, mirror, 0]);
  // the places by hand: W (X + 60) / 120, (600 - H + 1) + (H - 1) (60 - Y) / 120, each quotient cut
  for (const [p, w, hh, want] of [[param(0, 0, 0, 0), 800, 600, { x: 400, y: 300, turn: 90, sprite: [380, 280] }], [param(30, -20, 45, 0), 800, 600, { x: 600, y: 400, turn: 45, sprite: [580, 380] }],
    [param(30, -20, 45, 1), 800, 600, { x: 200, y: 400, turn: -225, sprite: [180, 380] }], [param(-7, 11, 359, 0), 640, 480, { x: 282, y: 316, turn: -269, sprite: [262, 296] }]]) {
    ok(same(liveGndPlace(p, w, hh, 600), want), `the place of ${p} on ${w} x ${hh}: ${JSON.stringify(liveGndPlace(p, w, hh, 600))}, want ${JSON.stringify(want)}`);
  }
  // the hue wheels' markers: {hue, vivid} as the GUI sends them (X), 160 + R(-12 hue) of 20 vivid, less 20
  const corners = (sign) => [[0, 4], [0, 5], [29, 5]].map(([hue, vivid]) => creatorPlace(sign * hue, vivid));
  ok(same(corners(1), [[140, 220], [140, 240], [119, 238]]) && same(corners(-1), [[140, 220], [140, 240], [161, 238]]), `Color Creator's marker: ${JSON.stringify(corners(1))}, turned the other way ${JSON.stringify(corners(-1))}`);
  ok(same([0, 1, 9].map(partPlace), [[112, 207], [144, 201], [112, 17]]), `Partial Color's marker: ${JSON.stringify([0, 1, 9].map(partPlace))}`);
  // S-C3D's wheel. E118's own drawing leaves the circle out at a vividness of 7 (0x50ae70c5: cmp 7; bge), makes eight
  // places (the loop 0x50ae7165..0x50ae71c5: cmp 8; blt) and takes the marker's by the vividness (0x50ae7219, 0x50ae7231), D
  const { C3dStandIn } = await import('../src/lab/c3d.mjs'), ram = new Map([[0x10, 0x1000], [0x14, 0x2000]]);
  let wheel = null;
  const c3d = new C3dStandIn({ u32: (a) => ram.get(a) ?? 0, write: (a, b) => { wheel = b; } });
  const turn = (hue, vivid) => { wheel = null; ram.set(0x20, vivid << 16 | hue); return c3d.sync(6, 0x20); }, spot = (x, y) => (wheel ? [...wheel.subarray(4 * (256 * y + x), 4 * (256 * y + x) + 4)] : null);
  c3d.sync(5, 0x10);
  ok(turn(0, 7) && same([spot(128, 24), spot(128, 18), spot(128, 30)], [[255, 0, 0, 242], [255, 255, 255, 255], [255, 255, 255, 255]]), `vividness 7: the marker's middle 104 from the wheel's, its colour full: ${JSON.stringify([spot(128, 24), spot(128, 18), spot(128, 30)])}`);
  ok(turn(0, 0) && spot(128, 60)[0] === 255 && spot(128, 54)[3] === 255 && !c3d.undrawn.length && c3d.draws === 2, `vividness 0: 68 from it: ${spot(128, 60)}`);
  ok(!turn(0, 8) && wheel === null && !turn(30, 4) && wheel === null && !turn(0, 8) && same(c3d.undrawn, ['COLOR_CREATOR {0, 8}', 'COLOR_CREATOR {30, 4}']) && c3d.draws === 2, `a vividness of 8 and a hue of 30 are not drawn, and named once: ${c3d.undrawn}`);
  // pixels: alpha, B, G, R
  const s = new Surface(2, 2);
  s.blend(0, 0, 200, 100, 50, 0.5); s.blend(1, 1, 0, 0, 0, 1); s.blend(1, 1, 255, 255, 255, 0.25); s.blend(2, 0, 9, 9, 9, 1);
  ok(same([...s.px], [0, 0, 0, 0, 255, 64, 64, 64, 128, 50, 100, 200, 0, 0, 0, 0]), `two pixels: ${[...s.px]}`);
  // a table with sprite 349 in set 9 at (8, 0) of a 64 x 64 atlas 3: opaque, its colour the row and the column
  const mem = new Uint8Array(0x400), dv = new DataView(mem.buffer), AT = { sets: 0, rects: 0x80, lists: 0x100, entries: 0x200, rect: 0x240, rows: 0x280 };
  dv.setUint32(AT.sets + 72, AT.entries, true); dv.setUint16(AT.sets + 76, 1, true);
  dv.setUint32(AT.entries, 349, true); dv.setUint32(AT.entries + 4, 3 << 16 | 1, true);
  dv.setUint32(AT.rects + 24, AT.rect, true); [8, 0, 40, 40].forEach((x, k) => dv.setUint16(AT.rect + 8 + 2 * k, x, true));
  dv.setUint32(AT.lists + 72, AT.rows, true); dv.setUint16(AT.lists + 76, 1, true); [3, 64, 64].forEach((x, k) => dv.setUint16(AT.rows + 2 * k, x, true));
  const atlas = new Uint8Array(4 * 64 * 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) atlas.set([255, 1, y, x], 4 * (64 * y + x));
  const sprites = (record) => new Sprites({ sets: AT.sets, count: 10, rects: AT.rects, lists: AT.lists, listCount: 10 }, (a, n) => mem.subarray(a, a + n), record);
  const all = sprites((id) => (id === 3 ? atlas : null)), layer = { w: 800, h: 600 };
  const draw = (...p) => { const px = drawPicture(9, param(...p), 800, 600, layer, all); return { px, alpha: (x, row) => px[4 * (800 * row + x)], at: (x, row) => [...px.subarray(4 * (800 * row + x), 4 * (800 * row + x) + 4)] }; };
  const flat = draw(0, 0, 0, 0), near = (a, b) => a.every((x, k) => Math.abs(x - b[k]) <= 1);       // (half a pixel each side)
  ok([10, 379, 420, 799].every((x) => near([298, 299, 300, 301].map((y) => flat.alpha(x, y)), [0, 128, 128, 0])) && same(flat.at(10, 299).slice(1), [255, 255, 255]), `angle 0: a level white line: ${[298, 299, 300, 301].map((y) => flat.at(10, y))}`);
  ok(same(flat.at(380, 319), [255, 1, 0, 8]) && same(flat.at(419, 280), [255, 1, 39, 47]) && flat.alpha(379, 319) === 0, `the marker's lower left and upper right: ${flat.at(380, 319)}, ${flat.at(419, 280)}`);
  const upright = draw(0, 0, 90, 0);
  ok(near([398, 399, 400, 401].map((x) => upright.alpha(x, 5)), [0, 128, 128, 0]), 'angle 90: an upright line');
  // turned by 20 degrees the left end is higher; 30 to the right and mirrored it is the picture's mirror image, but for
  // the marker, which is drawn as it is
  const middle = (d, x) => { let sum = 0, n = 0; for (let y = 0; y < 600; y++) { sum += y * d.alpha(x, y); n += d.alpha(x, y); } return n ? sum / n + 0.5 : null; };
  const tilt = draw(0, 0, 20, 0), rise = (middle(tilt, 700) - middle(tilt, 100)) / 600;
  ok(Math.abs(rise - Math.tan(20 * Math.PI / 180)) < 0.002 && Math.abs((middle(tilt, 100) + middle(tilt, 699)) / 2 - 300) < 0.5, `angle 20: the line falls by ${rise} a pixel to the right, through the marker's middle`);
  const one = draw(30, 10, 20, 0), two = draw(30, 10, 20, 1);
  let off = 0, seen = 0;
  for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) if (Math.abs(x - 600) > 21 || Math.abs(y - 350) > 71) { seen += one.alpha(x, y) > 0; off += Math.abs(one.alpha(x, y) - two.alpha(799 - x, y)) > 1; }
  ok(off === 0 && seen > 700 && middle(one, 100) !== middle(two, 100), `mirror: ${off} of ${seen} line pixels are not the mirror image`);
  // no sprite, no picture
  ok(drawPicture(9, param(0, 0, 0, 0), 800, 600, layer, sprites(() => null)) === null && drawPicture(9, param(0, 0, 0, 0), 800, 600, layer, null) === null, 'without the atlas: no picture');
  ok(drawPicture(9, param(0, 0, 0, 0), 800, 600, layer, sprites(() => atlas.subarray(0, 8192))) === null, 'with an atlas too short: no picture');
  ok(drawPicture(5, new Uint8Array(52), 928, 600, layer, all) === null, 'a kind without a drawing: no picture');
  return { checks: t.checks, bad: t.bad };
}

export async function profileUnits() {
  const t = tester('Profile Select'), { ok } = t;
  const { Shape, drawPicture, filterPlace, huePlace, profileMiddle, strokeParts, turnedPlace } = await import('../src/lab/c3ddraw.mjs');
  // the settings' 0 (vivid 5, radius 87): by hand, 87 sin 30 = 43.5 and 87 sin 60 = 75.34, a half up
  const RING = [[694, 387], [738, 375], [769, 344], [781, 300], [769, 257], [738, 225], [694, 213], [651, 225], [619, 257], [607, 300], [619, 344], [651, 375]];
  const ring = (cx) => RING.map((_, i) => huePlace(cx, i, 5));
  ok(same(ring(694), RING) && same(ring(614), RING.map(([x, y]) => [x - 80, y])), `the twelve corners at 0: ${JSON.stringify(ring(694))}`);
  ok(same([[0, 0], [0, 10], [3, 10]].map(([i, v]) => huePlace(694, i, v)), [[694, 330], [694, 444], [838, 300]]), 'the ends of a spoke');
  ok(same([0, 4, 5, 1, 2, 3, 6, 7].map(profileMiddle), [694, 694, 694, 614, 614, 614, 614, 614]), `the middle by the device: ${[0, 4, 5, 1, 2, 3, 6, 7].map(profileMiddle)}`);
  ok(same([[3, 0], [1, 0], [7, 0]].map(([l, f]) => filterPlace(694, l, f)), [[674, 420], [674, 328], [674, 374]]) && same(filterPlace(694, 0, 5), [674, 280]), `the filter's marker: ${JSON.stringify([[3, 0], [1, 0], [7, 0]].map(([l, f]) => filterPlace(694, l, f)))}`);
  // what a shape covers, in pixels: a right angle's two parts and its corner; cut off at a limit below 1.41; an even-odd hole
  const area = (points, polygons) => { const s = new Shape(40, 40); for (const p of polygons ?? [points]) s.add(p); return s.bits.reduce((n, v) => { for (; v; v &= v - 1) n++; return n; }, 0) / 16; };
  const bend = [[10, 10], [20, 10], [20, 20]];
  ok(area(null, strokeParts(bend, 2)) === 40 && area(null, strokeParts(bend, 2, 1)) < 39.7 && area(null, strokeParts([[10, 10], [30, 10]], 3)) === 60, `strokes: ${area(null, strokeParts(bend, 2))}, cut off ${area(null, strokeParts(bend, 2, 1))}`);
  ok(area(null, strokeParts([[5, 5], [35, 5], [5, 6]], 2)) < 125, 'a sharp point past the limit is cut off');
  ok(area([[10, 10], [30, 10], [30, 30], [10, 30], [10, 10], [15, 15], [25, 15], [25, 25], [15, 25], [15, 15]]) === 300, 'a square with a hole, by the even-odd rule');
  // the drawing with sprites of one pixel, whose colour names them: B the id's low byte, G the load list, R the set
  const sprites = { get: (set, id, list) => ({ w: 1, h: 1, bytes: new Uint8Array([255, id & 0xFF, list, set]), at: () => 0 }) }, layer = (device) => ({ w: device ? 800 : 900, h: 600, jump: 928, device });
  const draw = (bytes, device = 0, from = sprites) => {
    const px = drawPicture(10, new Uint8Array(bytes), 928, 600, layer(device), from);
    return px && ((x, y) => [...px.subarray(4 * (928 * (599 - y) + x), 4 * (928 * (599 - y) + x) + 4)]);
  };
  const vivid = (f) => Array.from({ length: 12 }, (_, i) => f(i)), name = (id, list, set) => [255, id & 0xFF, list, set];
  const none = draw([...vivid(() => 5), 255, 1]);
  ok(same(none(538, 144), name(350, 11, 2)) && RING.every(([x, y], i) => same(none(x - 10, y - 14), name(351 + i, 11, 2))), `no hue chosen: the wheel ${none(538, 144)}, the corners ${RING.map(([x, y], i) => none(x - 10, y - 14)[1] - (351 + i & 0xFF))}`);
  ok(same(none(700, 320), [128, 255, 255, 255]) && same(none(690, 420), [0, 0, 0, 0]) && same(none(716, 381), [255, 0, 255, 229]), `inside ${none(700, 320)}, outside ${none(690, 420)}, the line ${none(716, 381)}`);
  // the hue 3 chosen, on the finder: its eleven steps from the middle outwards and its marker, the line black at 0.8
  const three = draw([...vivid((i) => (i === 3 ? 8 : 5)), 3, 1], 3);
  ok(Array.from({ length: 11 }, (_, k) => huePlace(614, 3, k)).every(([x, y]) => same(three(x - 5, y - 11), name(375, 11, 2))) && same(three(614 + 121 - 10, 286), name(366, 11, 2)) && same(three(614 - 156, 144), name(350, 11, 2)), `the hue 3: its marker ${three(614 + 121 - 10, 286)}`);
  const line = three(636, 380);
  ok(line[0] > 204 && line[3] < 60 && line[1] === line[3], `the line with a hue chosen: ${line}`);
  // controls: the spokes turned the other way put hue 3 at the left; the monitor's middle is not the finder's
  ok(same(turnedPlace(614, 300, 121, -90), [493, 300]) && !same(three(493 - 10, 286), name(366, 11, 2)) && !same(three(694 - 156, 144), name(350, 11, 2)), 'control: the other turn and the other middle');
  // a star: the spokes of 0 are inside to 144, those between them to 30
  const star = draw([...vivid((i) => (i & 1 ? 0 : 10)), 255, 1]);
  const at = (i, r) => star(...turnedPlace(694, 300, r, 30 * i));
  ok([0, 2, 4, 6, 8, 10].every((i) => at(i, 60)[0] === 128) && [1, 3, 5, 7, 9, 11].every((i) => at(i, 60)[0] === 0), `a star: ${vivid((i) => at(i, 60)[0])}`);
  // monochrome: the wheel of filter 0 or of the others, the ring by the level, the filter's ring, the marker
  const mono = (level, filter, device = 0) => draw([level, filter, ...Array(11).fill(0), 2], device);
  const m = mono(2, 0), g = mono(1, 4), o = mono(0, 1), deep = mono(3, 8);
  ok(same(m(538, 144), name(378, 12, 3)) && same(g(538, 144), name(382, 16, 3)) && same(m(674, 374), name(387, 10, 3)) && same(g(...filterPlace(694, 1, 4)), name(387, 10, 3)), `monochrome's sprites: ${m(538, 144)}, ${g(538, 144)}, ${m(674, 374)}`);
  const ringed = (d, r) => d(694 + r, 300);
  ok(ringed(m, 94)[0] > 120 && ringed(m, 94)[3] === 255 && ringed(g, 48)[3] === 128 && ringed(g, 94)[0] === 0 && ringed(o, 48)[0] === 0 && [48, 94, 140].every((r) => ringed(deep, r)[0] === 0), `the circle: ${ringed(m, 94)}, ${ringed(g, 48)}, ${ringed(o, 48)}`);
  const asked = [];
  draw([0, 5, ...Array(11).fill(0), 2], 0, { get: (set, id, list) => { asked.push([set, id, list]); return sprites.get(set, id, list); } });
  ok(same(asked, [[3, 377, 17], [3, 383, 17], [3, 387, 10]]) , `filter 5 loads ${JSON.stringify(asked)}`);
  // nothing for what the firmware's converter never sends, on HDMI, or without a sprite
  const zero = vivid(() => 5);
  ok([[...zero, 255, 0], [...zero, 255, 3], [...zero.slice(1), 11, 255, 1], [...zero, 12, 1], [0, 9, ...Array(11).fill(0), 2]].every((b) => draw(b) === null) && draw([...zero, 255, 1], 9) === null, 'another parameter, or HDMI: no picture');
  ok(draw([...zero, 0, 1], 0, { get: (set, id, list) => (id === 363 ? null : sprites.get(set, id, list)) }) === null, 'without one sprite: no picture');
  return { checks: t.checks, bad: t.bad };
}

export async function c3dRuleUnits() {
  const t = tester('C3D rules'), { ok } = t;
  const { c3dModule, c3dSprites } = await import('../src/fw/facts.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const skipped = [], thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
  for (const m of ['E143', 'E146', 'E147', 'E118']) {
    const file = path.join(REPO, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { skipped.push(m); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), got = c3dModule(img);
    ok(same(got, WORDS[m]), `${m}: the words ${JSON.stringify(got, (k, v) => (typeof v === 'number' ? h(v) : v))}`);
    ok(same(c3dSprites(img), SPRITES[m]), `${m}: the sprite tables ${JSON.stringify(c3dSprites(img), (k, v) => (typeof v === 'number' ? h(v) : v))}`);
    if (!WORDS[m]) continue;
    const at = FORMS[m], c = img.slice();
    c[at + 29] ^= 4;                                       // it answers another word than the one it hands to the hook
    ok(/answers one word/.test(thrown(() => c3dModule(c)) ?? ''), `control, ${m}: another answer: ${thrown(() => c3dModule(c))}`);
    c.set(img); c[at + 36 + 6] = 1;                        // the status question in another form
    ok(/no status question/.test(thrown(() => c3dModule(c)) ?? ''), `control, ${m}: another status question: ${thrown(() => c3dModule(c))}`);
    c.set(img); c.copyWithin(0x1000, LOOKUPS[m], LOOKUPS[m] + 0x83);
    ok(/2 sprite look-ups and 1 atlas loads/.test(thrown(() => c3dSprites(c)) ?? ''), `control, ${m}: a second look-up: ${thrown(() => c3dSprites(c))}`);
  }
  return { checks: t.checks, bad: t.bad, skipped };
}

export async function c3dSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} C3D`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SYNC_SEND, OLYQEWR } = await import('../src/lab/display.mjs');
  const { pack } = await import('../src/util/bytes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'tft' }, env);
  const START = 0, UPDATE = 1, END = 2, BUFFERS = [0xab0c0000, 0xab220000], SIDE = 320, LABELS = ['H-C3DSTART', 'S-C3DEXE'];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, c3d = s.camapp.c3d, queue = c3d.queue;
    const used = () => LABELS.filter((x) => pl.stand_ins_in_use().includes(x));
    ok(c3d.tid === 0 && !used().length, `before a request: task ${c3d.tid}, in use ${used()}`);
    // {the info pointers, the info {kind, the parameter's address}, the parameter}, as the play API builds them
    const send = (cmd, kind, param) => {
      const p = lab.nk.packet(new Uint8Array(32), 0x700);
      sim.write(p, pack('<IIIIII', p + 8, 0, kind, p + 16, param[0], param[1]));
      return lab.call(SYNC_SEND, { d0: queue, d1: cmd, a0: p }, null, null, 20000000).d0 >>> 0;
    };
    const state = () => ({ status: sim.u32(WORDS[MODEL].status), drawn: h(sim.u32(WORDS[MODEL].drawn)), pictures: c3d.pictures });
    const words = (b) => [sim.u32(b), sim.u32(b + 4 * SIDE * SIDE - 4), sim.u32(b + 4 * SIDE * SIDE)];
    const marked = () => { for (const b of BUFFERS) sim.write(b, new Uint8Array(4 * SIDE * SIDE + 4).fill(0x5A)); };
    const MARK = 0x5A5A5A5A, first = state();
    marked();
    const said = () => s.camapp.log.map((x) => x.join(' ')).filter((x) => /C3D refuses/.test(x));
    const refused = [send(START, 5, BUFFERS), send(UPDATE, 5, [0, 0])];
    ok(same(refused, [0, 0]) && same(state(), first) && first.status === 0 && first.pictures === 0 && c3d.tid > 0 && same(c3d.refused, ['ART_FILTER']) && pl.stand_ins_in_use().includes('S-C3DREQ')
      && same(BUFFERS.map((b) => words(b)[0]), [0, 0]), `kind 5: ${refused}, ${JSON.stringify(state())}, before ${JSON.stringify(first)}, task ${c3d.tid}`);
    ok(same(used(), ['H-C3DSTART']), `after it: in use ${used()}`);
    const cleared = Number(/^c3d C3D refuses ART_FILTER: .*\(S-C3DREQ\), cleared of (\d+) bytes the memory held$/.exec(said()[0])?.[1] ?? NaN);
    ok(said().length === 1 && cleared >= 2 * (4 * SIDE * SIDE + 4), `the log's line of the refusal: ${said()}`);
    // its buffers are cleared, as the GUI shows them; control: the mutant c3d-uncleared leaves them
    marked();
    c3d.mutant = 'c3d-uncleared'; send(START, 5, BUFFERS); c3d.mutant = null;
    ok(BUFFERS.every((b) => words(b)[0] === MARK), `kind 5 under the mutant: ${BUFFERS.map((b) => h(words(b)[0]))}`);
    // the hue 0 at the GUI's 0 of vivid
    const started = send(START, 1, BUFFERS), on = state();
    marked();
    ok(started === 0 && on.status === 2 && on.pictures === 0, `START of kind 1: ${started}, ${JSON.stringify(on)}`);
    // the refusal before it stays in use, and the accepted kind is none
    ok(same(c3d.refused, ['ART_FILTER']) && !c3d.undrawn.length && pl.stand_ins_in_use().includes('S-C3DREQ') && said().length === 1, `after it: refused ${c3d.refused}, not drawn ${c3d.undrawn}, ${said().length} lines in the log`);
    const turns = (n) => Array.from({ length: n }, (_, k) => [send(UPDATE, 1, [(4 + (k & 1)) << 16, 0]), state().drawn]);
    const three = turns(3), [A, B] = BUFFERS.map(h);
    ok(same(three, [[0, A], [0, B], [0, A]]) && state().pictures === 3, `three UPDATEs: ${JSON.stringify(three)}`);
    ok(BUFFERS.every((b) => { const w = words(b); return w[0] === 0 && w[1] === 0 && w[2] === MARK; }), `the buffers' ends: ${BUFFERS.map((b) => words(b).map(h))}`);
    const other = [send(UPDATE, 0, [0, 0]), send(END, 0, [0, 0])];
    ok(same(other, [0, 0]) && state().status === 2 && state().pictures === 3, `UPDATE and END of kind 0 meanwhile: ${other}, ${JSON.stringify(state())}`);
    // a START while it is on, posted without a reply asked for: C3D sleeps and sends it to itself until the END
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const post = (cmd, kind, param) => {
      const p = lab.nk.packet(new Uint8Array(64), 0x600 + 0x40 * cmd);
      sim.write(p, pack('<IIIIIIIIIIII', p + 8, 16, 0, 0, cmd, p + 24, p + 32, 0, kind, p + 40, ...param));
      return lab.call(OLYQEWR, { d0: queue, d1: 0xFFFFFFFF, a0: p }, null, null, 200000).d0 | 0;
    };
    const first1 = () => h(sim.u32(WORDS[MODEL].buffers)), early = post(START, 1, [BUFFERS[1], BUFFERS[0]]);
    idle(350);
    ok(early === 0 && state().status === 2 && first1() === A, `a START while it is on: ${early}, ${JSON.stringify(state())}, the first buffer ${first1()}`);
    const ended = post(END, 1, [0, 0]);
    idle(350);
    ok(ended === 0 && state().status === 2 && first1() === B && same(turns(2), [[0, B], [0, A]]), `after the END: ${ended}, ${JSON.stringify(state())}, the first buffer ${first1()}`);
    const last = send(END, 1, [0, 0]);
    ok(last === 0 && state().status === 0, `END: ${last}, ${JSON.stringify(state())}`);
    send(START, 1, BUFFERS);
    ok(same(turns(2), [[0, A], [0, B]]), 'the next drawing begins with the first buffer');
    Object.defineProperty(c3d, 'turn', { get: () => 0, set: () => {} });
    const held = turns(2);
    ok(same(held, [[0, A], [0, A]]), `control, the turn held: ${JSON.stringify(held)}`);
    send(END, 1, [0, 0]);
    ok(same(used(), LABELS) && pl.stand_ins_in_use().includes('S-C3DREQ') && same(c3d.refused, ['ART_FILTER']) && said().length === 1, `at the end: in use ${used()}, not drawn ${c3d.undrawn}, refused ${c3d.refused}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

export async function wheelSession(device = 'tft') {
  const { MODEL } = await import('../src/fw/model.mjs');
  const evf = device === 'evf', t = tester(`${MODEL} Color Creator, ${device}`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device }, env);
  const SIDE = 320, PLACES = [[[0, 4], [140, 220]], [[0, 5], [140, 240]], [[29, 5], [119, 238]]];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, c3d = s.camapp.c3d;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const send = (input) => { pl.run_input(input); if (pl.error) throw pl.error; };
    const key = (k, rest) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(rest); };
    const dial = (id) => { send({ type: 'dial', id, detents: 1 }); idle(400); };
    // the marker's opaque pixels in the last picture with its lower left corner at (x, y): how many are not there
    const missing = ([x, y]) => {
      const m = c3d.tables().get(1, 328, 1), px = lab.sim.read(c3d.last.buffer, 4 * SIDE * SIDE);
      let n = 0;
      for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
        const o = m.at(i, j), q = 4 * ((SIDE - 1 - y - j) * SIDE + x + i);
        if (m.bytes[o] === 255 && !same([...m.bytes.subarray(o, o + 4)], [...px.subarray(q, q + 4)])) n += 1;
      }
      return n;
    };
    const screen = () => Array.from(lab.compose(device, false, false).words);
    idle(500);
    if (MODEL === 'E147') send({ type: 'switch', id: 'creative_dial', value: 4 });
    else { key('ok', 600); for (let i = 0; i < 6; i++) dial('main'); key('ok', 800); key('down', 500); }
    idle(500);
    const shown = [];
    for (const [k, [want]] of PLACES.entries()) {
      if (k) dial(k === 1 ? 'main' : 'sub');
      const p = lab.sim.read(c3d.last?.param ?? 0, 4), asked = [p[0] | p[1] << 8, p[2] | p[3] << 8], off = PLACES.map(([, at]) => missing(at));
      ok(c3d.last?.kind === 1 && same(asked, want), `picture ${k}: kind ${c3d.last?.kind}, {hue, vivid} ${asked}, want ${want}`);
      ok(off.every((n, i) => (i === k ? n === 0 : n > 50)), `picture ${k}: the marker's pixels missing at the places of ${JSON.stringify(PLACES.map(([a]) => a))}: ${off}`);
      pl.publish_frame();
      ok(!pl.frame_error, `picture ${k}: ${pl.frame_error?.slice(0, 200)}`);
      shown.push(screen());
    }
    const moved = (a, b) => a.filter((x, i) => x !== b[i]).length;
    ok(moved(shown[0], shown[1]) > 1000 && moved(shown[1], shown[2]) > 1000, `the screen: ${moved(shown[0], shown[1])} and ${moved(shown[1], shown[2])} pixels change`);
    const used = pl.stand_ins_in_use();
    ok(['H-C3DSTART', 'S-C3DEXE', 'S-C3DDRAW', 'A-IMGARGB-1'].every((x) => used.includes(x)) && used.includes('A-IMGARGB-2') === evf && !used.includes('S-C3DREQ') && !used.includes('S-C3D'), `in use: ${used.filter((x) => /C3D|IMGARGB/.test(x))}, not drawn ${c3d.undrawn}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

export async function profileSession(device = 'tft') {
  const { MODEL } = await import('../src/fw/model.mjs');
  const evf = device === 'evf', t = tester(`${MODEL} Profile Select, ${device}`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { filterPlace, huePlace } = await import('../src/lab/c3ddraw.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device }, env);
  const W = 928, H = 600, MONO = 0, COLOR = 1, [cx, other] = evf ? [614, 694] : [694, 614];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, c3d = s.camapp.c3d;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const send = (input, ms = 600) => { pl.run_input(input); if (pl.error) throw pl.error; idle(ms); };
    const dial = (id, detents = 1) => send({ type: 'dial', id, detents });
    // the opaque pixels of a sprite that the last picture does not have with its lower left corner at (x, y)
    const missing = ([set, id, list], [x, y]) => {
      const m = c3d.tables().get(set, id, list), px = lab.sim.read(c3d.last.buffer, 4 * W * H);
      let n = 0;
      for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
        const o = m.at(i, j), q = 4 * ((H - 1 - y - j) * W + x + i);
        if (m.bytes[o] === 255 && !same([...m.bytes.subarray(o, o + 4)], [...px.subarray(q, q + 4)])) n += 1;
      }
      return n;
    };
    const asked = () => [...lab.sim.read(c3d.last?.param ?? 0, 14)], five = (v = {}) => Array.from({ length: 12 }, (_, i) => v[i] ?? 5);
    const screens = [], look = (what) => {
      pl.publish_frame();
      ok(!pl.frame_error, `${what}: ${pl.frame_error?.slice(0, 200)}`);
      screens.push(Array.from(lab.compose(device, false, false).words));
      if (screens.length > 1) { const [a, b] = screens.slice(-2), n = a.filter((x, i) => x !== b[i]).length; ok(n > 300, `${what}: ${n} pixels of the screen change`); }
    };
    const corner = (i, v, mid = cx) => { const [x, y] = huePlace(mid, i, v); return [x - 10, y - 14]; };
    idle(500);
    // (the session starts at COLOR, so the dial goes to MONO first)
    send({ type: 'switch', id: 'creative_dial', value: MONO }, 1200);
    const FILTER = [3, 387, 10], level = asked()[0];
    ok(c3d.last.kind === 10 && asked()[1] === 0 && asked()[13] === 2 && level > 0 && missing(FILTER, filterPlace(cx, level, 0)) === 0 && missing(FILTER, filterPlace(other, level, 0)) > 50, `the dial at MONO: ${asked()}, the filter's marker ${missing(FILTER, filterPlace(cx, level, 0))}`);
    look('MONO');
    dial('sub');
    ok(asked()[1] === 8 && missing(FILTER, filterPlace(cx, level, 8)) === 0 && missing(FILTER, filterPlace(cx, level, 0)) > 50, `the sub dial: ${asked()}, the marker ${missing(FILTER, filterPlace(cx, level, 8))}, where it was ${missing(FILTER, filterPlace(cx, level, 0))}`);
    look('a filter');
    send({ type: 'switch', id: 'creative_dial', value: COLOR }, 1200);
    ok(c3d.last?.kind === 10 && same(asked(), [...five(), 0, 1]), `the dial at COLOR: kind ${c3d.last?.kind}, ${asked()}`);
    const MARK = [2, 363, 11];
    ok(missing(MARK, corner(0, 5)) === 0 && missing(MARK, corner(0, 5, other)) > 50 && missing([2, 354, 11], corner(3, 5)) === 0 && missing([2, 354, 11], corner(9, 5)) > 20,
      `its marker ${missing(MARK, corner(0, 5))}, at the other display's middle ${missing(MARK, corner(0, 5, other))}, the corner of hue 3 ${missing([2, 354, 11], corner(3, 5))}, turned the other way ${missing([2, 354, 11], corner(9, 5))}`);
    look('COLOR');
    dial('main');
    ok(same(asked(), [...five({ 0: 6 }), 0, 1]) && missing(MARK, corner(0, 6)) === 0 && missing(MARK, corner(0, 5)) > 50 && missing([2, 354, 11], corner(3, 5)) === 0, `the main dial: ${asked()}, the marker ${missing(MARK, corner(0, 6))}, where it was ${missing(MARK, corner(0, 5))}`);
    look('the main dial');
    dial('sub');
    ok(same(asked(), [...five({ 0: 6 }), 255, 1]) && missing([2, 351, 11], corner(0, 6)) === 0 && missing(MARK, corner(0, 6)) > 20, `the sub dial: ${asked()}, the hue's corner ${missing([2, 351, 11], corner(0, 6))}, its marker ${missing(MARK, corner(0, 6))}`);
    look('no hue chosen');
    const used = pl.stand_ins_in_use();
    ok(['H-C3DSTART', 'S-C3DEXE', 'S-C3DDRAW', 'A-IMGARGB-1'].every((x) => used.includes(x)) && used.includes('A-IMGARGB-2') === evf && !used.includes('S-C3DREQ'), `in use: ${used.filter((x) => /C3D|IMGARGB/.test(x))}, not drawn ${c3d.undrawn}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

export async function coreFinder() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} Color Creator on its C3D core, evf`), { ok } = t;
  const { SCREEN } = await import('./test_c3dcore.mjs'), { memoryCard } = await import('../src/lab/sdcard.mjs');
  const { loadImage, loadBlock, loadNandBin, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: await loadNandBin({ any: true }), createHash, wallClock: () => performance.now() / 1000, card: memoryCard({}) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, c3d: 'model', device: 'evf' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6);
    const press = (id) => { for (const [edge, ms] of [['down', 150], ['up', 500]]) { s.key(id, edge); s.camapp.pump(); idle(ms); } };
    const publish = () => { const n = pl.frame_seq; pl.publish_frame(); return { fresh: pl.frame_seq - n, error: pl.frame_error?.slice(0, 200) ?? null }; };
    // IMG2 alone: its window, and the colours at twelve directions near its edge, none for one without a colour
    const alone = () => {
      lab.vsc.set_view(0, 2);
      try {
        const c = lab.compose('evf', false, false), p = c.planes.IMG2, W = c.header.width;
        const at = (r, d) => c.words[Math.round(p.y0 + p.h / 2 - r * Math.cos(d)) * W + Math.round(p.x0 + p.w / 2 + r * Math.sin(d))];
        const hue = (v) => { const [cb, cr] = [(v >>> 8 & 255) - 128, (v >>> 16 & 255) - 128]; return Math.hypot(cb, cr) < 12 ? null : Math.atan2(cr, cb); };
        return { words: Array.from(c.words), p, hues: Array.from({ length: 12 }, (_, k) => hue(at(p.w * 110 / 256, Math.PI * (15 + 30 * k) / 180))) };
      } finally { lab.vsc.set_view(0, 0x3F); }
    };
    idle(1500);
    ok(!pl.stand_ins_in_use().includes('A-IMGARGB-2'), 'A-IMGARGB-2 is listed before the screen');
    for (const k of SCREEN[MODEL].keys) if (typeof k === 'number') idle(k); else press(k);
    const shown = publish(), seen = [alone()], used = pl.stand_ins_in_use();
    ok(shown.fresh === 1 && !shown.error && used.includes('A-IMGARGB-2') && used.includes('H-C3DBOOT') && !used.includes('S-C3DREQ'), `the screen: ${JSON.stringify(shown)}, in use ${used.filter((x) => /C3D|ARGB/.test(x))}`);
    const { p, hues } = seen[0], turns = hues.map((x, i) => { const y = hues[(i + 1) % 12]; return x === null || y === null ? NaN : ((y - x) / Math.PI + 3) % 2 - 1; });
    ok(p.result === 'drawn' && p.w > 256 && p.h > 256 && hues.every((x) => x !== null) && Math.abs(Math.abs(turns.reduce((a, b) => a + b, 0)) - 2) < 1e-6,
      `the wheel, ${p.w} x ${p.h}: the colours go round once: ${hues.map((x) => x?.toFixed(2))}, ${JSON.stringify(p)}, ${seen[0].words.filter((v) => v !== seen[0].words[0]).length} pixels`);
    for (const id of ['main', 'sub']) {
      s.dial_input(id, 1); s.camapp.pump(); idle(900);
      const f = publish(), a = alone(), n = a.words.filter((x, i) => x !== seen.at(-1).words[i]).length;
      ok(f.fresh === 1 && !f.error && n > 100, `the ${id} dial: ${JSON.stringify(f)}, ${n} pixels of the drawing change`);
      seen.push(a);
    }
    lab.assume('A-IMGARGB-2', false, [0]);
    const refused = publish();
    ok(refused.fresh === 0 && /RSZ_UNMODELLED/.test(refused.error ?? ''), `control, without A-IMGARGB-2: ${JSON.stringify(refused)}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--draw', '--profile-units', '--rules', '--session', '--wheel', '--wheel-evf', '--profile', '--profile-evf', '--core-evf']);
  const only = process.argv.slice(2), runs = [['--draw', 'C3D\'s pictures', c3dDrawUnits], ['--profile-units', 'Profile Select\'s drawing', profileUnits], ['--rules', 'the C3D module\'s rules', c3dRuleUnits], ['--session', 'C3D\'s requests', c3dSession], ['--wheel', 'Color Creator in play', wheelSession],
    ['--wheel-evf', 'Color Creator in the viewfinder', () => wheelSession('evf')], ...(process.env.OM_EMU_MODEL === 'E147' ? [['--profile', 'Profile Select in play', profileSession], ['--profile-evf', 'Profile Select in the viewfinder', () => profileSession('evf')]] : []),
    ...(['E137', 'E144', 'E148'].includes(process.env.OM_EMU_MODEL) ? [['--core-evf', 'Color Creator on the C3D core in the viewfinder', coreFinder]] : [])];
  let bad = 0;
  for (const [flag, what, run] of runs) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.skipped?.length ? `, not unpacked: ${r.skipped}` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
