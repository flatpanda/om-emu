// The A53's program for the handheld High Res Shot as a function (src/dev/homography.mjs, S-HHHR), the block search in
// front of it (src/dev/ems1match.mjs, A-EMS1-5) and the luma both read (src/lab/hireshand.mjs, A-HANDLUMA-1):
// docs/hle-gaps/4.3.md 4.3.123. No firmware.
//   the request    the 48 bytes as CPU 0 sends them (X, E143), another form refused
//   the planes     blocks that did not move: one plane, the unit matrix in the answer's words; moved, turned and scaled
//                  ones: the matrix they were made by; with bad blocks among them, the same; a subject that moves by
//                  itself: two planes
//   the refusals   random vectors and vectors past the limits: no plane; a later frame before the first
//   the pictures   a picture moved by whole pixels, through the search: the shift, the other way round; noise without
//                  detail stays where it is, and (control) does not without A-EMS1-5; along an edge the place is the
//                  nearest; a block without detail beside others with some, and every block of another picture, does
//                  not count
//
//   node emu/test/test_homography.mjs
import { pathToFileURL } from 'node:url';

// the request in play (E143, X), and the frames after the first
const REQUEST = [0xab0bd800, 0, 0x10000, 0x5100580, 0x403cc, 0x200004, 0x400040, 0x360036, 0x100016, 0, 0x100016, 0xa345d180], LATER = [0, 0xab35e400, 0x10001, 0x5100000, ...REQUEST.slice(4)];
const bytes = (w) => new Uint8Array(Uint32Array.from(w).buffer), PITCH = 1408, W = 1296, H = 972, N = 352, ONE = 16384;

export async function homographyUnits() {
  const { requestOf, Homographies, mapsOf } = await import('../src/dev/homography.mjs'), { matchBlocks, nearestBlocks } = await import('../src/dev/ems1match.mjs'), { lumaOf, FRAME } = await import('../src/lab/hireshand.mjs');
  const { packing, rowBytes } = await import('../src/dev/ciccodec.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  let seed = 77;
  const rnd = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; const t = Math.imul(seed ^ seed >>> 12, 0x297a2d39); return ((t ^ t >>> 15) >>> 0) / 2 ** 32; };
  const first = requestOf(bytes(REQUEST)), later = requestOf(bytes(LATER)), changed = (k, v) => requestOf(bytes(REQUEST.map((w, i) => (i === k ? v : w)))).skip;
  ok(first.skip === null && later.skip === null && first.frame === 1 && later.frame === 2 && first.pitch === PITCH && first.block === 32 && later.records === LATER[1], `the requests: ${JSON.stringify([first, later])}`);
  ok(/grid/.test(changed(10, 0x80016)) && /blocks/.test(changed(8, 0x140016)) && /scales/.test(changed(5, 0x200002)) && /is 0/.test(changed(11, 0)), 'another window, a grid past the picture, two scales, no place for the answer: refused');

  // a textured picture, four pixels to a value
  const grain = Array.from({ length: 400 * 400 }, () => Math.floor(40 + 180 * rnd()));
  const picture = (dx, dy, noise = 0) => { const p = new Uint8Array(PITCH * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p[y * PITCH + x] = grain[((y - dy + 64) >> 2) * 400 + ((x - dx + 64) >> 2)] + noise * rnd(); return p; };
  const flat = (v, noise) => Uint8Array.from({ length: PITCH * H }, () => v + noise * rnd()), base = picture(0, 0);
  // the answer to a frame's vectors, of(b, x, y): [dx, dy] of the block with its middle at x, y from the picture's
  // middle, or null for a block that does not count
  const middle = (b) => [64 + (b % 22) * 54 + 16 - 647.5, 64 + Math.floor(b / 22) * 54 + 16 - 485.5];
  const records = (of) => { const r = new Uint8Array(64 + 64 * N), v = new DataView(r.buffer); for (let b = 0; b < N; b++) { const m = of(b, ...middle(b)); if (!m) { v.setUint32(64 + 64 * b, 1, true); continue; } m.forEach((d, i) => v.setUint32(68 + 64 * b + 4 * i, Math.round(256 * d) & 0x1ffff, true)); } return r; };
  const answer = (rec, luma = base) => { const A = new Homographies(), one = A.answer(first, () => luma); return [new Int32Array(A.answer(later, () => rec).buffer), one, A]; };
  const show = (a) => JSON.stringify(Array.from(a.slice(0, 19)));

  const [still, zero] = answer(records(() => [0, 0]));
  ok(zero.length === 112 && zero.every((v) => v === 0), 'the first frame\'s answer is not 112 bytes of 0');
  ok(still.join() === [1, ONE, 0, 0, 0, ONE, 0, 0, 0, ONE, ...Array(18).fill(0)].join(), `a frame that did not move: ${show(still)}`);
  const [moved] = answer(records(() => [3, -2]));
  ok(moved.slice(0, 10).join() === [1, ONE, 0, -3 * 64, 0, ONE, 2 * 64, 0, 0, ONE].join(), `every block found 3 to the right and 2 up: the matrix takes it back, in sixteenths of the sensor's pixels: ${show(moved)}`);
  // turned by a degree about, scaled and moved; the vectors rounded to 1/256
  const a = 0.012, s = 1.004, turn = (x, y) => [s * (Math.cos(a) * x - Math.sin(a) * y) + 5 - x, s * (Math.sin(a) * x + Math.cos(a) * y) - 7 - y];
  const back = [Math.cos(a) / s, Math.sin(a) / s, -(Math.cos(a) * 5 - Math.sin(a) * 7) / s, -Math.sin(a) / s, Math.cos(a) / s, (Math.sin(a) * 5 + Math.cos(a) * 7) / s], want = back.map((v, i) => v * (i % 3 === 2 ? 64 : ONE));
  const near = (got, by = 2) => got[0] >= 1 && want.every((v, i) => Math.abs(got[1 + i] - v) <= by) && Math.abs(got[9] - ONE) <= 1;
  const [turned] = answer(records((b, x, y) => turn(x, y)));
  ok(near(turned) && turned[0] === 1, `turned, scaled and moved: ${show(turned)}, want ${want.map((v) => v.toFixed(1))}`);
  ok(!near(moved), 'control: the moved frame\'s matrix is taken for the turned one\'s');
  const off = new Set(Array.from({ length: 60 }, () => Math.floor(N * rnd()))), wild = records((b, x, y) => (off.has(b) ? (b & 1 ? null : [60 * rnd() - 30, 60 * rnd() - 30]) : turn(x, y))), [mixed] = answer(wild), [again] = answer(wild);
  ok(near(mixed) && mixed.join() === again.join(), `with ${off.size} bad blocks among them: ${show(mixed)}, and again the same`);
  const subject = (b) => b % 22 >= 8 && b % 22 < 15 && b >= 22 * 5 && b < 22 * 12;
  const [two, , A2] = answer(records((b) => (subject(b) ? [6, 0] : [2, 0])));
  ok(two[0] === 2 && two[3] === -128 && two[12] === -384 && A2.last.map((p) => p.members).join() === `${N - 49},49`, `a subject of 49 blocks that moves by itself: ${show(two)}, ${JSON.stringify(A2.last.map((p) => p.members))}`);

  const [none] = answer(records(() => [60 * rnd() - 30, 60 * rnd() - 30])), [wide] = answer(records((b, x, y) => [0.03 * x, 0.03 * y])), [few] = answer(records((b) => (b < 3 ? [0, 0] : null)));
  ok(none[0] === 0 && wide[0] === 0 && few[0] === 0 && [none, wide, few].every((v) => v.every((x) => x === 0)), `no plane: random vectors ${show(none)}, a scale of 1.03 ${show(wide)}, three blocks ${show(few)}`);
  ok(/before the first/.test(thrown(() => new Homographies().answer(later, () => records(() => [0, 0])))), 'a later frame before the first');

  // the maps: a bright upper band without texture over a dark rest with some
  const scene = base.slice();
  for (let y = 0; y < 330; y++) scene.fill(200, y * PITCH, y * PITCH + W);
  for (let y = 330; y < H; y++) for (let x = 0; x < W; x++) scene[y * PITCH + x] >>= 1;
  const maps = mapsOf(scene, first), plain = mapsOf(base, first);
  ok(maps.sky?.slice(0, 22 * 5).every((v) => v === 1) && maps.sky.slice(22 * 8).every((v) => v === 0) && maps.texture.slice(0, 22 * 4).every((v) => v === 0) && maps.texture.slice(22 * 8).every((v) => v === 1), 'the sky\'s blocks and the others\' texture');
  ok(plain.sky === null && plain.texture.every((v) => v === 1), 'control: a picture with texture all over has no sky');
  ok(mapsOf(scene, { ...first, side: 2 }).sky === null, 'control: the same upside down has none');
  const [clouds, , AS] = answer(records((b) => (b < 22 * 5 ? [9, 0] : [1, 1])), scene);
  ok(clouds[0] === 1 && clouds[3] === -64 && clouds[6] === -64 && AS.last[0].members <= N - 110, `the sky's blocks do not count: ${show(clouds)}, ${AS.last[0]?.members}`);

  // through the search
  const J = { pitch: PITCH, cols: 22, rows: 16, x: 64, y: 64, across: 54, below: 54 }, vectors = (r) => { const v = new DataView(r.buffer); return Array.from({ length: r.length / 64 - 1 }, (_, b) => [4, 8].map((o) => v.getUint32(64 + 64 * b + o, true) << 15 >> 15)); };
  const found = nearestBlocks(base, picture(4, -8, 3), J), [through] = answer(found);
  ok(through.slice(0, 10).every((v, i) => Math.abs(v - [1, ONE, 0, -256, 0, ONE, 512, 0, 0, ONE][i]) <= [0, 8, 8, 8, 8, 8, 8, 1000, 1000, 1][i]), `a picture moved 4 to the right and 8 up: ${show(through)}`);
  const quiet = vectors(nearestBlocks(flat(90, 6), flat(90, 6), J)), free = vectors(matchBlocks(flat(90, 6), flat(90, 6), { ...J, cols: 6, rows: 4 }).records);
  ok(quiet.every(([x, y]) => x === 0 && y === 0) && free.filter(([x, y]) => x || y).length > 12, `noise alone does not move; control: without A-EMS1-5 ${free.filter(([x, y]) => x || y).length} of 24 blocks do`);

  const counts = (r) => { const v = new DataView(r.buffer); return Array.from({ length: N }, (_, b) => v.getUint32(64 + 64 * b, true) === 0); };
  const half = (p, noise) => p.map((v, i) => (i < 500 * PITCH ? 90 + noise * rnd() : v)), part = nearestBlocks(half(base, 3), half(picture(4, -8), 3), J), [below] = answer(part);
  ok(counts(part).slice(0, 22 * 7).every((v) => !v) && counts(part).slice(22 * 9).every((v) => v) && Math.abs(below[3] + 256) <= 8 && Math.abs(below[6] - 512) <= 8, `half a picture without detail: its blocks do not count, the others give the shift: ${show(below)}`);
  const edges = (dy) => Uint8Array.from({ length: PITCH * H }, (_, i) => ((Math.floor(i / PITCH) - dy) % 54 < 30 ? 60 : 160) + 3 * rnd()), along = vectors(nearestBlocks(edges(0), edges(3), J));
  ok(along.every(([x, y]) => x === 0 && Math.abs(y - 768) <= 32), `edges across the picture, moved 3 down: ${JSON.stringify(along.slice(0, 4))}`);
  const strange = nearestBlocks(base, Uint8Array.from({ length: PITCH * H }, (_, i) => base[PITCH * H - 1 - i]), J);
  ok(counts(strange).filter(Boolean).length < 16 && answer(strange)[0][0] === 0 && counts(found).every((v) => v), `another picture: ${counts(strange).filter(Boolean).length} blocks count`);

  // the luma of a frame: light where the picture has light, each of its pixels from its own sixteen sites
  const frame = new Uint8Array(rowBytes(FRAME) * FRAME.height), { pack } = packing(FRAME.bits), levels = { black: 256, white: 4095, wb: [264, 128, 128, 225] }, row = new Uint16Array(FRAME.stride), GREY = 0.5;
  for (let y = 12 + 400; y < 12 + 404; y++) {
    row.fill(256);
    for (let x = 12 + 800; x < 12 + 804; x++) row[x] = Math.round(256 + (4095 - 256) * GREY * 128 / levels.wb[2 * (y & 1) + (x & 1)]);
    pack(row, frame.subarray(y * rowBytes(FRAME), (y + 1) * rowBytes(FRAME)));
  }
  const luma = lumaOf(frame, levels), at = 100 * PITCH + 200;
  ok(luma.length === PITCH * H && Math.abs(luma[at] - 255 * GREY ** (1 / 2.2)) <= 1 && luma.every((v, i) => i === at || v === 0), `the luma of sixteen lit sites is one pixel at (200, 100): ${luma[at]}, and ${luma.reduce((n, v) => n + (v > 0), 0)} lit`);
  return { checks, bad };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { checks, bad } = await homographyUnits();
  for (const b of bad) console.log(`  FAIL ${b}`);
  console.log(`handheld High Res Shot alignment: ${checks - bad.length}/${checks}`);
  process.exit(bad.length ? 1 : 0);
}
