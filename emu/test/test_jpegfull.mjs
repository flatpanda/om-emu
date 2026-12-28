#!/usr/bin/env node
// A saved picture with all its detail, --jpeg full (docs/hle-gaps/4.3.md 4.3.113; src/fw/facts-jpeg.mjs,
// src/lab/jpegfull.mjs, src/lab/stillrows.mjs, src/lab/rec.mjs full_stream).
//   jpegFullUnits    (no firmware) the encoder against refs/jpeg.mjs: columns a pixel wide come back, (control) from
//                    jpegOfFrame's block means they do not; a table's scale; the library's next scale at its branches; the
//                    length brought under a limit; how coarsely a picture is drawn; a frame at another size; a focus
//                    stack and a merge drawn by tiles as in one piece
//   jpegFullRules    (the image alone, every body with its blocks) the codec's tables, told in their two orders to be T.81
//                    K.1 and K.2 but for one entry, and the rate function; controls: a changed copy and a second one refused
//   jpegFullSession  (E143, E146, E147, E142, E118) the native rate function run on made-up records gives nextScale's
//                    answer; a shot at each JPEG quality: the file's size, its tables as the record's and the rule give
//                    them, its length under the limit, and columns a pixel wide in it by refs/jpeg.mjs; on the OM-1 family
//                    the qualities differ. Control: with --jpeg blocks the file has none of the columns
//   jpegFullSeries   (E143) a series' pictures by H-JPEGHALF; PLAY shows the last file
//   jpegFullKinds    (E143; E146 too) two cards on Dual Independent, SF and N, one picture, a white-balance bracket and a series: each
//                    file with its own record's limit, scale and tables; RAW + JPEG: lines a pixel of the preview wide in the .ORF's; HDR1 at N,
//                    then at SF: drawn at half, no series, SF not at N's scale
//   node emu/test/test_jpegfull.mjs [units|rules|session|series|kinds]
import fs from 'node:fs';
import { MODEL } from '../src/fw/model.mjs';
import { coefficients, jpegOf, scaled, nextScale, underLimit } from '../src/lab/jpegfull.mjs';
import { drawnScale, sceneRows, frameRows } from '../src/lab/stillrows.mjs';
import { stillTables, stillRate } from '../src/fw/facts-jpeg.mjs';
import { jpegOfFrame, DC_LUMA, DC_CHROMA, ROW_AC } from '../src/lab/jpeg.mjs';
import { keepPhoto } from '../src/lab/scenephoto.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { testScene, showScene } from './testscene.mjs';

const E143_FAMILY = ['E143', 'E146', 'E147'];
const J = (v) => JSON.stringify(v), counted = () => { const t = { checks: 0, bad: [], ok: (c, what) => { t.checks++; if (!c) t.bad.push(what); } }; return t; };
const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
// how strong a pattern of `f` periods a pixel is along x (or y) round a place of a decoded luma plane, in levels
function strength({ samples, width: W }, x, y, f, down = false) {
  let a = 0, b = 0;
  for (let i = -100; i < 100; i++) { let v = 0; for (let j = -20; j < 20; j++) v += down ? samples[(y + i) * W + x + j] : samples[(y + j) * W + x + i]; a += v * Math.cos(2 * Math.PI * f * i); b += v * Math.sin(2 * Math.PI * f * i); }
  return Math.hypot(a, b) / 200 / 40;
}
const planesNext = (w, at) => { let y = 0; return (Y, Cb, Cr) => { for (let x = 0; x < w; x++) Y[x] = at(x, y)[0]; for (let x = 0; x < w; x += 2) { Cb[x >> 1] = at(x, y)[1]; Cr[x >> 1] = at(x, y)[2]; } y += 1; }; };
const rowsOf = (next, w, h) => Array.from({ length: h }, () => { const r = [w, w >> 1, w >> 1].map((n) => new Uint8Array(n)); next(...r); return r; });

export async function jpegFullUnits() {
  const t = counted(), { ok } = t;
  const dht = Uint8Array.from([0xff, 0xc4, 0, 0, ...[[0x00, DC_LUMA], [0x10, ROW_AC], [0x01, DC_CHROMA], [0x11, ROW_AC]].flatMap(([k, [bits, vals]]) => [k, ...bits, ...vals])]);
  dht[2] = (dht.length - 2) >> 8; dht[3] = (dht.length - 2) & 255;
  const w = 250, h = 101, one = new Uint8Array(64).fill(1), at = (x, y) => [x & 1 ? 235 : 20, (x * 3 + y) & 255, y < 50 ? 90 : 200];
  const C = coefficients([w, h], planesNext(w, at)), pic = decodeJpeg(jpegOf(C, [one, one], dht)), [Y, Cb, Cr] = pic.components;
  let far = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [, b, c] = at(x & ~1, y); far = Math.max(far, Math.abs(Y.samples[y * Y.width + x] - at(x, y)[0]), Math.abs(Cb.samples[y * Cb.width + (x >> 1)] - b), Math.abs(Cr.samples[y * Cr.width + (x >> 1)] - c)); }
  ok(pic.width === w && pic.height === h && far <= 2, `${pic.width} x ${pic.height}, columns a pixel wide at tables of ones: at most ${far} levels off`);
  const frame = [w, h, Array.from({ length: h }, (_, y) => Uint8Array.from({ length: 2 * w }, (_, i) => at(i >> 1, y)[i & 1 ? 1 : 0]))], means = decodeJpeg(jpegOfFrame(frame)).components[0];
  ok(strength(Y, 120, 50, 0.5) > 100 && strength(means, 120, 50, 0.5) < 1, `the columns' strength ${strength(Y, 120, 50, 0.5).toFixed(1)}, (control) in the file of block means ${strength(means, 120, 50, 0.5).toFixed(1)}`);
  // tables: scale 0 as 1, rounded, held to 1..255
  ok(J([...scaled([16, 99, 255], 256)]) === '[16,99,255]' && J([...scaled([16, 99, 255], 5)]) === '[1,2,5]' && J([...scaled([16, 99, 255], 0)]) === '[1,1,1]' && J([...scaled([16, 99], 60000)]) === '[255,255]', 'a table times a scale');
  // the next scale by hand: taken between 0.7 of the limit and it; too short, too long, the third try, the ends
  const rate = { limit: 1000000, scale: 44, bounds: [256, 1311], powers: [4, 2, 2] }, n = (len, tries = 0, more = {}) => nextScale(len, { ...rate, ...more }, tries);
  ok(J(n(800000)) === '{"scale":44,"tries":1}' && J(n(1000000)) === '{"scale":44,"tries":1}', 'a stream of 0.8 of the limit and one of the limit are taken');
  ok(n(475000).scale === 11 && n(1900000).scale === 704 && n(1000001).scale === Math.trunc(44 / (950000 / 1000001) ** 4), `half and twice 0.95 of the limit: ${n(475000).scale} and ${n(1900000).scale}`);
  ok(n(100, 2).scale === 44 && n(1000001, 2, { powers: [0, 2, 2] }).scale === 47 && n(1000001, 0, { powers: [0, 2, 2] }).scale === 45, 'the third try is taken when short; too long, a scale that stays goes up by 1, from the third try by 3');
  ok(n(1e9).scale === 65535 && n(100, 0, { scale: 2 }).scale === 2 && n(1000, 0).scale === 1 && n(1, 20) === null, 'the ends: 65535, below 3, 1, and past 20 tries none');
  let seed = 1;
  const noise = coefficients([320, 240], (...p) => p.forEach((r) => { for (let i = 0; i < r.length; i++) { seed = Math.imul(seed, 1103515245) + 12345 | 0; r[i] = seed >>> 24; } })), quant = [Uint8Array.from({ length: 64 }, (_, i) => 16 + i), Uint8Array.from({ length: 64 }, (_, i) => 17 + i)];
  for (const limit of [90000, 40000, 20000]) {
    const r = underLimit(noise, { quant, dht }, { ...rate, limit }), a = r.stream, back = decodeJpeg(a);
    ok(a.length <= limit && back.width === 320 && r.passes > 1 && a[7] === scaled(quant[0], r.scale)[0], `noise under ${limit}: ${a.length} bytes at the scale ${r.scale}, ${r.passes} passes`);
    const again = underLimit(noise, { quant, dht }, { ...rate, limit }, r.scale);
    ok(again.passes === 1 && again.stream.length === a.length && underLimit(noise, { quant, dht }, { ...rate, limit }, 1).passes === r.passes, 'a series\' first try is its answer where it is not too long, else the record\'s scale goes first');
  }
  // how coarsely, whether in a series and since when: alone, two in a second, the fourth of a series, no view; a merge's and
  // a stack's four near captures (control: the same times without) and a picture made of Bayer frames
  const S = (v, times) => J(Object.values(drawnScale(v, times)));
  ok(S({ t: 5 }, [1, 5, 7]) === '[1,false,null]' && S({ t: 5 }, [5, 5.5]) === '[2,true,5]' && S({ t: 3 }, [1, 1.5, 2, 2.5, 3]) === '[4,true,1]' && S({ t: 2.5 }, [0, 1.5, 2, 2.5, 3]) === '[2,true,1.5]' && S(null, []) === '[1,false,null]', 'H-JPEGHALF\'s scales');
  const four = [4, 4.1, 4.2, 4.3], kinds = [{ merge: [] }, { stack: [] }, { picture: [] }, {}].map((v) => S({ t: 4.3, ...v }, four));
  ok(J(kinds) === J(['[2,false,null]', '[2,false,null]', '[1,false,null]', '[4,true,4]']), `a merge, a stack and a picture of Bayer frames among their own captures, (control) a series: ${kinds}`);
  const ramp = [8, 4, Array.from({ length: 4 }, (_, y) => Uint8Array.from({ length: 16 }, (_, i) => (i & 1 ? 128 : 10 * (i >> 1) + 20 * y)))], half = rowsOf(frameRows(ramp, [4, 2]), 4, 2), twice = rowsOf(frameRows(ramp, [16, 8]), 16, 8);
  ok(J(half.map(([v]) => [...v])) === '[[15,35,55,75],[55,75,95,115]]' && twice[0][0][0] === 0 && twice[7][0][15] === 130 && twice[2][0][5] === 38 && twice.every(([, b]) => b.every((v) => v === 128)), `a frame at half and at twice its size: ${J(half.map(([v]) => [...v]))}, ${[...twice[2][0]]}`);
  // by tiles as in one piece, without noise, which is each tile's own
  const view = (focus_m, ev = 0) => ({ scene: testScene('still', { noise: 'off', focus_m, comp_ev: ev, ...(ev && { mode: 'auto' }) }), t: 1, window: null, frame_no: 3 });
  const near = view(2), away = view(30);
  for (const [what, v] of [['one scene', near], ['a stack', { ...near, stack: [near, away] }], ['a merge', { ...near, merge: [near, view(2, -2)] }]]) {
    const draw = (tile, of = v) => rowsOf(sceneRows(of, [640, 480], 640, { scale: 2, tile }), 640, 480), a = draw(64), b = draw(1024), c = draw(1024, v === near ? away : near), diff = (p, q) => { let m = 0, k = 0; p.forEach(([r], y) => r.forEach((s, x) => { const d = Math.abs(s - q[y][0][x]); m = Math.max(m, d); k += d > 2; })); return [m, k]; };
    ok(diff(a, b)[1] < 640 * 480 * 0.002 && diff(b, c)[1] > 640 * 480 * 0.02, `${what} by tiles of 64 and in one: [most, pixels over 2 levels] ${diff(a, b)}, (control) another view ${diff(b, c)}`);
  }
  return t;
}

const IMAGES = new URL('../../unpacked/', import.meta.url);
export async function jpegFullRules() {
  const t = counted(), { ok } = t, { MODELS } = await import('../src/fw/models.mjs');
  // T.81 K.2, zigzag: 17 18 18 24 21 24 47 26 26 47 99 66 56 66 99, then 99
  const K2 = [17, 18, 18, 24, 21, 24, 47, 26, 26, 47, 99, 66, 56, 66, 99, ...new Array(49).fill(99)], K1 = [16, 11, 12, 14, 12, 10, 16, 14, 13, 14, 18, 17, 16, 19, 24, 40];
  let n = 0;
  for (const m of Object.keys(MODELS)) {
    const dir = new URL(`${m}/`, IMAGES), name = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.startsWith(`OLY_E_${m.slice(1)}_`) && f.endsWith('blk00000000.OE.0100.bin'));
    if (!name || !(Number(m.slice(1)) >= 118)) continue;
    n += 1;
    const img = Uint8Array.from(fs.readFileSync(new URL(name, dir))), T = stillTables(img), R = stillRate(img), columns = !['E134', 'E140', 'E142', 'E143', 'E146', 'E147'].includes(m);
    ok(T.order === (columns ? 'columns' : 'zigzag') && J([...T.quant[1]]) === J(K2) && J([...T.quant[0].subarray(0, 16)]) === J(K1) && T.dht.length === 420, `${m}: the tables at ${T.at.toString(16)} by ${T.order}: ${[...T.quant[0].subarray(0, 16)]}`);
    const old = ['E118', 'E120', 'E122'].includes(m);
    ok(R.limit === -4 && R.scale === 4 && J([R.bounds, R.powers]) === (old ? '[[6,8],[10,11,12]]' : '[[8,10],[12,13,14]]'), `${m}: the rate function at ${R.at.toString(16)}: ${J(R)}`);
    if (m !== MODEL) continue;
    const p = T.at - 0x50000000, q = R.at - 0x50000000, change = (o, v, f) => { const was = img[o]; img[o] = v; const r = thrown(() => f(img)); img[o] = was; return r ?? 'read'; };
    ok(/^stillTables: 0 places/.test(change(p, 1, stillTables)) && /not told/.test(change(p + 9, 77, (b) => { b[p + 10] ^= 1; b[p + 11] ^= 1; b[p + 12] ^= 1; try { return stillTables(b); } finally { b[p + 10] ^= 1; b[p + 11] ^= 1; b[p + 12] ^= 1; } })) && /Huffman table 0/.test(change(p + 136 + 2, 2, stillTables)), `${m}: controls of the tables: ${change(p, 1, stillTables)}`);
    ok(/^stillRate: 0 functions/.test(change(q + 17, 21, stillRate)), `${m}: control of the rate function: ${change(q + 17, 21, stillRate)}`);
    const two = new Uint8Array(img.length + 512); two.set(img); two.set(img.subarray(p, p + 488), img.length); 
    ok(/^stillTables: 2 places/.test(thrown(() => stillTables(two)) ?? 'read'), `${m}: control, two places`);
  }
  ok(n > 0, 'no body\'s main block in unpacked/');
  return { ...t, notes: [`${n} bodies`] };
}

async function open(extra = {}, host = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs'), { Player } = await import('../src/lab/player.mjs'), { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, jpeg: 'full', ...extra }, { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...host });
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (id, action, ms) => { pl.run_input({ type: 'key', id, action }); idle(ms); };
  const shot = (held = 800) => { key('s1', 'down', 500); key('s2', 'down', held); key('s2', 'up', 0); key('s1', 'up', 2500); return ca.images.at(-1); };
  const { openVolume } = await import('../refs/volume.mjs'), file = (path) => { const v = openVolume((lba, n) => s.storage.card.read(lba, n)), e = v.find(path.replace(/^[A-Z]:\\/, '').replaceAll('\\', '/')); return v.data(e).subarray(0, e.size); };
  // columns (left) and rows (right) one pixel of the file wide, 1600 x 1200 of them round the middle
  const lines = (wide) => {
    const w = 1600, h = 1200, rgb = new Uint8Array(3 * w * h);
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 3) rgb.fill((x < w / 2 ? x : y) & 1 ? 235 : 20, o, o + 3);
    pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } });
    const mm = s.scene.lens.focal_mm;
    pl.run_input({ type: 'scene', change: { liveview: true, photo: keepPhoto({ w, h, rgb }), photo_mm: wide * mm / w, focus_m: 3 } }); idle(400);
  };
  idle(1200);
  return { pl, s, lab, ca, idle, key, shot, file, lines };
}
const tablesOf = (b) => { for (let p = 2; b[p] === 0xff && b[p + 1] !== 0xda; p += 2 + (b[p + 2] << 8 | b[p + 3])) if (b[p + 1] === 0xdb) return [b.subarray(p + 5, p + 69), b.subarray(p + 70, p + 134)]; return null; };

export async function jpegFullSession() {
  const t = counted(), { ok } = t, { setRow } = await import('./test_highres.mjs'), notes = [];
  const x = await open(), { pl, s, lab, ca, file } = x, rec = s.storage.rec, F = { ...stillTables(lab.image), rate: stillRate(lab.image) };
  try {
    // the firmware's function on made-up records against nextScale
    const { runtime } = await import('../src/lab/hle.mjs'), at = lab.alloc(new Uint8Array(96), 4), tries = lab.alloc(new Uint8Array(4), 4), len = at + 48, wrong = [];
    const put = (a, v, n) => lab.sim.write(a, Uint8Array.from({ length: n }, (_, k) => v >>> 8 * k & 255));
    let asked = 0;
    for (const [limit, scale, bounds, powers] of [[14929920, 5, [256, 602], [4, 1, 1]], [10077696, 44, [256, 1311], [4, 2, 2]], [5039104, 101, [256, 1332], [3, 1, 1]], [9728, 86, [256, 725], [4, 2, 2]], [1920000, 400, [300, 474], [9, 3, 1]]]) for (const part of [0.0001, 0.05, 0.31, 0.5, 0.69, 0.7, 0.701, 0.9, 1, 1.00001, 1.04, 1.3, 2, 3.7, 20]) for (const had of [0, 1, 2, 3, 19]) {
      const length = Math.round(limit * part);
      put(len + F.rate.limit, limit, 4); put(len + F.rate.scale, scale, 2); bounds.forEach((v, k) => put(len + F.rate.bounds[k], v, 2)); powers.forEach((v, k) => put(len + F.rate.powers[k], v, 1)); put(tries, had, 1);
      const r = lab.call(F.rate.at, { a0: (len + F.rate.in) >>> 0, a1: tries, d0: length }, null, null, 2000000), got = [r.d0 & 0xffff, lab.sim.read(tries, 1)[0]], mine = nextScale(length, { limit, scale, bounds, powers }, had);
      asked += 1;
      if (got[0] !== mine.scale || got[1] !== mine.tries) wrong.push([length, limit, scale, had, got, mine]);
    }
    ok(asked === 375 && !wrong.length && runtime(F.rate.at) > 0, `${MODEL}: the firmware's next scale on ${asked} records: ${wrong.length} differ, ${J(wrong.slice(0, 4))}`);
    x.lines(E143_FAMILY.includes(MODEL) ? 5184 : { E118: 4608 }[MODEL] ?? 5184);
    const family = E143_FAMILY.includes(MODEL), Q = family ? 10 : null, seen = [];
    for (const q of family ? [10, 11, 12] : [null]) {
      if (q !== null && lab.get(Q) !== q) setRow({ s, lab, ca, idle: x.idle }, Q, q);
      const n = rec.full.length, img = x.shot(), b = file(img.file.path), R = rec.full.slice(n), P = R.find((r) => r.what === 'picture'), T = tablesOf(b), tag = `${MODEL}, quality ${q ?? 'the default'}`;
      const want = F.quant.map((k) => scaled(k, P.last)), stream = b.subarray(b.length - P.bytes);
      ok(R.length === 2 && b.length === img.file.size && P.bytes <= P.limit && T && T.every((v, k) => J([...v]) === J([...want[k]])), `${tag}: ${b.length} bytes, ${J(P)}, tables ${T && [...T[0].subarray(0, 6)]}`);
      const pic = decodeJpeg(b), { width: w, height: h } = pic, Y = pic.components[0], across = strength(Y, w / 2 - 300, h / 2, 0.5), down = strength(Y, w / 2 + 300, h / 2, 0.5, true);
      ok(J(img.size) === J([w, h]) && w === P.w && h === P.h && across > 40 && down > 40 && strength(Y, w / 2 - 300, h / 2, 0.3) < 4 && stream.length > 0, `${tag}: ${w} x ${h}, lines a pixel wide: ${across.toFixed(1)} upright, ${down.toFixed(1)} level, at another frequency ${strength(Y, w / 2 - 300, h / 2, 0.3).toFixed(1)}`);
      seen.push([b.length, T[0].reduce((a, v) => a + v), P.limit]);
      notes.push(`${tag}: ${w} x ${h}, ${b.length} bytes, the scale ${P.scale} to ${P.last} in ${P.passes} passes, lines ${across.toFixed(1)} and ${down.toFixed(1)}`);
    }
    if (family) ok(seen[0][0] > seen[1][0] && seen[1][0] > seen[2][0] && seen[0][1] < seen[1][1] && seen[1][1] < seen[2][1], `${MODEL}: SF, F and N: [bytes, the luma table's sum, the limit] ${J(seen)}`);
    const used = pl.stand_ins_in_use();
    ok(used.includes('A-JPEGQ-1') && !used.includes('H-JPEGHALF'), `${MODEL}: in use ${used.filter((v) => /JPEG/.test(v))}`);
  } finally { pl.close_session(); }
  const c = await open({ jpeg: 'blocks' });
  try {
    c.lines(5184);
    const img = c.shot(), Y = decodeJpeg(c.file(img.file.path)).components[0], f = 0.5 * 5184 / Y.width % 1, most = Math.max(...[f, 1 - f, 0.5, 0.25].map((v) => strength(Y, Y.width / 2 - 110, Y.height / 2, v)));
    ok(Y.width === 1600 && most < 5 && !c.pl.stand_ins_in_use().includes('A-JPEGQ-1'), `${MODEL}, control --jpeg blocks: ${Y.width} x ${Y.height}, the lines' strength ${most.toFixed(1)}`);
  } finally { c.pl.close_session(); }
  return { ...t, notes };
}

export async function jpegFullSeries() {
  const t = counted(), { ok } = t, { setRow } = await import('./test_highres.mjs'), { driveIds } = await import('../src/lab/drive.mjs'), notes = [];
  const x = await open(), { pl, s, lab, ca, file } = x, rec = s.storage.rec;
  try {
    pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } }); showScene(s, 'still'); x.idle(400);
    setRow({ s, lab, ca, idle: x.idle }, driveIds(lab.image).drive, 11);
    x.shot(900);
    const made = rec.full.filter((r) => r.what === 'picture'), files = s.storage.files.slice();
    ok(files.length > 4 && made.length === files.length && made.slice(2).every((r) => r.passes === 1 && r.last === made[1].last) && pl.stand_ins_in_use().includes('H-JPEGHALF'), `a series of ${files.length}: passes ${made.map((r) => r.passes)}, scales ${made.map((r) => r.last)}`);
    // the fourth is drawn four pixels at a time: neighbours in such a cell are nearly alike, those across two are not
    const { decodeJpeg: fast } = await import('../src/lab/jpeg.mjs'), steps = (path) => { const { samples: v, width: w } = fast(file(path)).components[0], d = [0, 0, 0, 0]; for (let y = 1000; y < 2800; y += 7) for (let i = 800; i < 4000; i++) d[i & 3] += Math.abs(v[y * w + i + 1] - v[y * w + i]); return d.map((n) => n / d[3]); };
    const [a, b] = [steps(files[0].path), steps(files[4].path)];
    ok(Math.min(...a.slice(0, 3)) > 0.5 && Math.max(...b.slice(0, 3)) < 0.8 * Math.min(...a.slice(0, 3)), `the first and the fifth: a step inside a cell of 4 by one between cells ${[a, b].map((v) => v.map((n) => n.toFixed(2)))}`);
    // PLAY shows the last file: the display's pixels are the file's, (control) not the file's turned over
    x.key('play', 'down', 100); x.key('play', 'up', 3000);
    const pic = decodeJpeg(file(files.at(-1).path)), [W, H, words] = s.frame(), far = (over) => {
      let n = 0, off = 0;
      for (let y = H >> 2; y < 3 * H >> 2; y += 3) for (let i = W >> 2; i < 3 * W >> 2; i += 3) {
        // (4:3 on a display that is 3:2 whatever its pixels: src/lab/lvarea.mjs pixelShape; the picture fills its height)
        const k = pic.height / H, px = pic.width / 2 + (i + 0.5 - W / 2) * k * 1.5 * H / W, py = (y + 0.5) * k, at = over ? [pic.width - 1 - px, pic.height - 1 - py] : [px, py], c = words[y * W + i];
        n += 1; off += Math.abs(pic.components[0].samples[Math.floor(at[1]) * pic.width + Math.floor(at[0])] - (c & 255)) > 12;
      }
      return off / n;
    };
    ok(pl.phase === 'running' && s.status().gui_name === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && pic.width === 5184 && far(false) < 0.15 && far(true) > 0.3,
      `PLAY after the series: ${pl.phase}, ${s.status().gui_name}, ${far(false).toFixed(3)} of the display's pixels off the file's, (control) turned over ${far(true).toFixed(3)}`);
  } finally { pl.close_session(); }
  return { ...t, notes };
}

// what `full` gives where one shot makes several streams, and where a merge follows a merge
export async function jpegFullKinds() {
  const t = counted(), { ok } = t, { setRow } = await import('./test_highres.mjs'), { SdCard } = await import('../src/lab/sdcard.mjs'), { openVolume } = await import('../refs/volume.mjs'), { preview } = await import('./test_raw.mjs'), hdr = await import('./test_hdrshot.mjs'), { driveIds } = await import('../src/lab/drive.mjs'), notes = [];
  const stopped = (what, e) => ok(false, `${what}: the session stopped: ${String(e?.message ?? e).slice(0, 900)}`);
  const QUALITY = 10, QUALITY_SLOT2 = 1096, SAVE_MODE = 1129, WB = 90, DUAL_INDEPENDENT = 3, SF = 10, N = 12;
  const read = (card, path) => { const v = openVolume((lba, n) => card.read(lba, n)), e = v.find(path.replace(/^[A-Z]:\\/, '').replaceAll('\\', '/')); return v.data(e).subarray(0, e.size); };
  // RAW + JPEG, on the card the next session has in its second slot (the firmware formats none there)
  const first = new SdCard();
  let x = await open({}, { card: { open: () => first, save() {} } });
  try {
    const { s, ca } = x, rec = s.storage.rec, WIDE = 3200;
    x.lines(WIDE);
    s.set_group(QUALITY, [1, 1]); ca.pump(); x.idle(500);
    x.shot();
    const [p, ...more] = rec.full.filter((r) => r.what === 'preview'), orf = s.storage.files.find((f) => /ORF$/.test(f.path)), b = orf && read(first, orf.path), at = b && preview(b), pic = at && decodeJpeg(b.subarray(at.at, at.at + at.n)), Y = pic?.components[0];
    const [across, down, other] = Y ? [strength(Y, Y.width / 2 - 300, Y.height / 2, 0.5), strength(Y, Y.width / 2 + 300, Y.height / 2, 0.5, true), strength(Y, Y.width / 2 - 300, Y.height / 2, 0.3)] : [];
    ok(p && !more.length && p.w === WIDE && pic?.width === p.w && pic.height === p.h && at.n === p.bytes && p.bytes <= p.limit && across > 40 && down > 40 && other < 4, `RAW + JPEG's preview: ${J(p)}, in the .ORF ${J(at)} of ${pic?.width} x ${pic?.height}, lines a pixel wide: ${across?.toFixed(1)} upright, ${down?.toFixed(1)} level, at another frequency ${other?.toFixed(1)}`);
    notes.push(`RAW + JPEG's preview: ${p?.w} x ${p?.h}, ${p?.bytes} bytes of at most ${p?.limit}`);
  } catch (e) { stopped('RAW + JPEG', e); } finally { x.pl.close_session(); }
  // Dual Independent: SF in the first slot, N in the second; the same with three frames of the white-balance bracket
  first.state = 'idle'; first.selected = false; first.bus4 = false;
  const cards = [new SdCard(), first];
  x = await open({}, { card: { open: () => cards[0], save() {} }, card2: { open: () => cards[1], save() {} } });
  try {
    const { s, lab, ca } = x, rec = s.storage.rec, own = { s, lab, ca, idle: x.idle }, F = stillTables(lab.image);
    x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    const S = s.constructor, bracket = (v) => { const budget = S.SET_HOOKS; S.SET_HOOKS = 20000; try { s.set_group(WB, v); } finally { S.SET_HOOKS = budget; } x.idle(300); };   // (its setter reads more than play's budget)
    s.set(SAVE_MODE, DUAL_INDEPENDENT); x.idle(300);
    setRow(own, QUALITY, SF); setRow(own, QUALITY_SLOT2, N);
    for (const frames of [1, 3]) {
      if (frames > 1) bracket([1, 3, 4]);
      const n = s.storage.files.length, k = rec.full.length;
      x.shot();
      const files = s.storage.files.slice(n), made = rec.full.slice(k).filter((r) => r.what === 'picture'), bytes = files.map((f, i) => read(cards[i % 2], f.path));
      ok(files.map((f) => f.path[0]).join('') === 'CD'.repeat(frames) && made.length === files.length && made.every((r, i) => r.limit === made[i % 2].limit && r.last === made[i % 2].last) && made[0].limit > made[1].limit,
        `Dual Independent, ${frames} frames: ${files.map((f) => f.path)}, ${J(made)}`);
      ok(bytes.every((b, i) => { const T = tablesOf(b), r = made[i]; return b.length === files[i].size && r.bytes <= r.limit && T.every((v, q) => J([...v]) === J([...scaled(F.quant[q], r.last)])); }) && bytes[0].length > 1.2 * bytes[1].length,
        `Dual Independent, ${frames} frames: each file has its own slot's tables: ${bytes.map((b) => b.length)} bytes`);
    }
    // a series: from its third picture on each slot tries first what its own last one ended with (the first is taken alone)
    bracket([0, 1, 0]); setRow(own, driveIds(lab.image).drive, 11);
    const k = rec.full.length;
    x.shot(400);
    const made = rec.full.slice(k).filter((r) => r.what === 'picture');
    ok(made.length >= 6 && made.length % 2 === 0 && made.every((r, i) => r.limit === made[i % 2].limit && r.first === (i < 4 ? null : made[i - 2].last)) && made.at(-2).last < made.at(-1).last, `Dual Independent, a series: [limit, first, last] ${J(made.map((r) => [r.limit, r.first, r.last]))}`);
    notes.push(`Dual Independent: ${rec.full.filter((r) => r.what === 'picture').slice(0, 2).map((r) => r.bytes)} bytes`);
  } catch (e) { stopped('Dual Independent', e); } finally { x.pl.close_session(); }
  // HDR1 at N, then at SF: neither is a series for its own four captures, and SF's scale is its own record's
  const h = await hdr.open(30, { jpeg: 'full' });
  try {
    h.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } }); h.idle(300);
    const stops = [N, SF].map((q) => { setRow(h, QUALITY, q); return hdr.press(h, 1200); }), [a, b, ...more] = h.s.storage.rec.full.filter((r) => r.what === 'picture');
    ok(stops.every((v) => v === null) && h.ca.takepic_merges === 2 && a && b && !more.length && [a, b].every((r) => r.drawn === 2 && r.first === null) && a.scale > b.scale && b.last < a.last && b.bytes > a.bytes, `HDR1 at N, then at SF: ${J([a, b])} ${stops}`);
    notes.push(`HDR1 at N, then SF: ${a?.bytes} and ${b?.bytes} bytes, drawn at 1/${a?.drawn}`);
  } catch (e) { stopped('HDR1', e); } finally { h.pl.close_session(); }
  return { ...t, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { units: jpegFullUnits, rules: jpegFullRules, session: jpegFullSession, series: jpegFullSeries, kinds: jpegFullKinds };
  let bad = 0;
  for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
    if (!parts[k]) { console.error(`test_jpegfull.mjs: ${k}: not ${Object.keys(parts).join(', ')}`); process.exit(2); }
    const r = await parts[k]();
    console.log(`a picture's file with all its detail, ${k} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    [...r.bad, ...(r.notes ?? [])].forEach((v) => console.log('  ', v));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
