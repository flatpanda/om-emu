// The scene in a still's RAW file (S-ORFSCENE; src/lab/rec.mjs orf_scene, src/lab/hiresscene.mjs; docs/hle-gaps/4.3.md
// 4.3.114). The file is read by refs/orf.mjs, which has nothing of the lab's: the strip, and the black levels and the
// white-balance gains the firmware wrote into the maker note. The scene is this test's own, patches of 48 colours.
//   orfUnits    (firmware-free) refs/orf.mjs' reading of a strip that src/dev/ciccodec.mjs coded, whose own decoder it does
//               not share; a frame of ShiftedFrames at half the resolution as the scene, each quad one point of it, by the
//               levels and gains; a flash gives a frame of its own. Controls: a changed byte of the strip, another
//               gain. The drawing of a whole sensor stays small however far the smear or the defocus carries light (a
//               picture of 30 s of a race, a tele lens), and its picture is that of the renderer with the
//               surroundings drawn too
//   orfSession  (E143, E146, E147) three RAW + JPEG shots, one with hot pixels and a multiple exposure:
//     the camera's own exposure   the .ORF's patches are the .JPG's within 2 codes of luma and of each colour; the black
//               levels in the file are the frame's, the gains those of the shot's record; the sites' noise is what the ISO
//               of the file gives at the patch's light. Controls: read with no black level, with the two gains swapped,
//               and a patch aside, they are not
//     half the exposure time, at 16:9 with the Digital Tele-converter on   the .ORF has the whole sensor's picture as
//               before, with half the light; the .JPG is the middle of it
//     hot pixels, 2 s   the frame the picture was made of, with them; without them none
//     a multiple exposure without the live view   its .ORF is black, and the picture's sentence says so
//   node emu/test/test_orfscene.mjs [units|session]...        (OM_EMU_MODEL for the body)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import * as SC from '../src/lab/scene.mjs';
import { ShiftedFrames, partsOf, sensorLight } from '../src/lab/hiresscene.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';
import { pictureSource } from '../src/lab/sources.mjs';
import { PARAMS, encode } from '../src/dev/ciccodec.mjs';
import { unpackRow } from '../src/dev/imgraw.mjs';
import { decodeStrip, readOrf, quadsOf } from '../refs/orf.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { readExif } from '../refs/exif.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); return !!cond; } }; return t; };
const COLS = 8, ROWS = 6, SENSOR_MM = 17.4, FAR = 3;
// the light of the patch in the column i and the row j for a colour, by 1 for the full scale at the scene's level; one row grey
const STEPS = [0.03, 0.08, 0.18, 0.4];
const patch = (i, j, c) => STEPS[j === 2 ? i & 3 : (i * (c + 1) + j * (3 - c) + (i * j >> 1) * c) & 3];
function patches(scene) {
  const wide = SENSOR_MM / scene.lens.focal_mm * FAR, side = wide / COLS;
  SC.PATTERNS['test-orf'] = (X, Y, o) => {
    const i = Math.min(COLS - 1, Math.max(0, Math.floor(X / side + COLS / 2))), j = Math.min(ROWS - 1, Math.max(0, Math.floor(ROWS / 2 - Y / side)));
    for (let c = 0; c < 3; c++) o[c] = patch(i, j, c);
    o[3] = 1;
  };
  scene.layers = [{ name: 'patches', depth_m: FAR, speed: 0, pattern: 'test-orf' }];
  SC.touchScene(scene);
}
const shown = (v) => 255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2);
const ycc = ([r, g, b]) => [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b];

export function orfUnits() {
  const t = tester(), { ok } = t;
  const W = 120, H = 40, px = Uint16Array.from({ length: W * H }, (_, i) => { const x = i % W, y = i / W | 0; return y < 20 ? (300 + 7 * x + 11 * y + (x * y * 7919 >> 3 & 15)) & 4095 : (i * 2654435761 >>> 9) & 4095; });
  const strip = encode(px, { width: W, height: H, depth: 12 }, PARAMS), same = (a) => a.every((v, i) => v === px[i]), bent = strip.slice();
  bent[60] ^= 0x10;
  ok(same(decodeStrip(strip, W, H)), 'the reader gives a coded frame back, smooth rows and noise');
  let back = false;
  try { back = same(decodeStrip(bent, W, H)); } catch { /* a site out of range */ }
  ok(!back, '(control) not with a bit of the strip changed');
  // a sensor of 208 x 156, 192 x 144 of it developed, at half the resolution
  const G = { stride: 220, width: 208, height: 156, crop: [192, 144] }, levels = { black: 256, white: 4095, wb: [264, 128, 128, 225] }, scene = SC.applySceneChange(SC.defaultScene(), { focus_m: FAR, noise: 'off', mode: 'manual', shutter_s: 1 / 125 });
  scene.ev = Math.log2(scene.lens.aperture ** 2 * 125 / (scene.exposure.iso / 100));
  patches(scene);
  const view = { scene, t: 0, frame_no: 1, window: null }, light = new ShiftedFrames(), take = (v, wb = levels.wb) => {
    const data = light.frame(v, { full: 192, high: 144 }, G, { ...levels, wb }, [0, 0], null, 2), pixels = new Uint16Array(G.width * G.height), row = new Uint16Array(G.stride);
    for (let y = 0; y < G.height; y++) { unpackRow(data.subarray(y * 352, (y + 1) * 352), row); pixels.set(row.subarray(0, G.width), y * G.width); }
    return { pixels, quads: quadsOf({ width: G.width, pixels, black: [256, 256, 256, 256], rb: [264 / 128, 225 / 128], crop: { x: 8, y: 6, w: 192, h: 144 } }) };
  };
  // the middle of each patch against its light
  const off = ({ quads: q }) => { let worst = 0; for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) ['r', 'g', 'b'].forEach((k, c) => { worst = Math.max(worst, Math.abs(shown(q[k][(12 * j + 6) * q.w + 12 * i + 6]) - shown(patch(i, j, c)))); }); return worst; };
  const a = take(view), drawn = light.drawn;
  ok(off(a) < 2, `each patch has its light, by the black level and the gains: ${off(a).toFixed(2)} codes off at most`);
  ok(a.pixels.every((v, i) => { const x = i % G.width, y = i / G.width | 0; return (x & 1) === (y & 1) || v === a.pixels[(y ^ 1) * G.width + (x ^ 1)]; }), 'the two greens of a quad see one point of the scene');
  ok(off(take(view, [225, 128, 128, 264])) > 10 && light.drawn === drawn, `(control) with the gains of red and blue changed about: ${off(take(view, [225, 128, 128, 264])).toFixed(1)}; the scene is not drawn again`);
  const f = take({ ...view, scene: { ...scene, flash: { gv: 40 } } });
  ok(light.drawn === drawn + 1 && f.pixels.some((v, i) => v !== a.pixels[i]), 'a flash on the same scene is a frame of its own');
  farLight(ok);
  // the Digital Tele-converter's row says of the RAW file what S-ORFSCENE's does
  ok(!/shows no scene/.test(STAND_INS['A-LVZOOM']) && /whole sensor's scene, without the converter's crop \(S-ORFSCENE/.test(STAND_INS['A-LVZOOM']) && /whatever the aspect ratio and the Digital Tele-converter/.test(STAND_INS['S-ORFSCENE']), 'A-LVZOOM and S-ORFSCENE say the same of a RAW file with the converter on');
  return t;
}

// The drawing where a layer's smear or defocus carries light far (hiresscene.mjs partsOf)
function farLight(ok) {
  const S = { full: 5184, high: 3888, w: 5216, h: 3920 }, of = (change) => SC.applySceneChange(SC.defaultScene(), { noise: 'off', ...change }), race = (shutter_s) => of({ preset: 'race', mode: 'manual', shutter_s, ev: Math.log2(2.8 ** 2 / shutter_s) - 1 });
  // the drawn points of one drawing, whose planes take 32 bytes each, and of all
  const cost = (scene, scale) => { const { m, across, down } = partsOf({ scene, window: null }, S, scale), one = (across + 2 * m) * (down + 2 * m) / scale ** 2; return { m, one, all: one * Math.ceil(S.w / across) * Math.ceil(S.h / down) }; };
  const whole = S.w * S.h, far = [['a race, 0.5 s', race(0.5)], ['2 s', race(2)], ['30 s', race(30)], ['60 s', race(60)], ['150 mm', of({ focal_mm: 150, focus_m: 8 })], ['400 mm at 1 m', of({ focal_mm: 400, focus_m: 1 })]];
  let small = true;
  for (const scale of [2, 1]) {
    const got = far.map(([what, scene]) => [what, cost(scene, scale)]), good = got.every(([, c]) => c.one <= whole / scale ** 2 && c.all <= whole / scale ** 2);
    ok(good, `light carried far, at 1 / ${scale} of the resolution, is one drawing of the sensor's size at the most: ${got.map(([what, c]) => `${what} ${(c.one / 1e6).toFixed(1)} of ${(c.all / 1e6).toFixed(1)} million points`).join(', ')}`);
    small &&= good;
  }
  const near = [of({ preset: 'chart' }), of({}), of({ preset: 'moving' })].map((s) => cost(s, 2));
  ok(near.every((c) => c.m > 0 && c.one < 0.4e6), `(control) light that stays near is drawn in tiles with it round them: margins ${near.map((c) => c.m)}`);
  if (!small) return;                                                              // (30 s would not come to an end)
  // on a sensor of 1304 x 980, against the renderer's frame of so much more round it as the light comes from
  const [w, h] = [1304, 980], full = 1296, mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  for (const [what, scene, m] of [['2 s of a race', race(2), 1100], ['a lens of 150 mm', of({ focal_mm: 150, focus_m: 2 }), 1100]]) {
    const view = { scene, t: 0.3, window: null, frame_no: 1 }, one = partsOf(view, { full, w, h }, 2), rows = sensorLight(view, { full, high: 972, w, h }, [0, 0], 2);
    const wide = SC.renderFrame(scene, w + 2 * m, h + 2 * m, 0.3, 1, 2, { at: [0.5, 0.5], part: (w + 2 * m) / full })[2], off = [], aside = [];
    for (let y = 200; y < h - 200; y += 10) for (let x = 200; x < w - 200; x += 10) { const v = rows[y][2 * x]; off.push(Math.abs(v - wide[y + m][2 * (x + m)])); aside.push(Math.abs(v - wide[y + m][2 * (x + 100 + m)])); }
    ok(one.m === 0 && mean(off) < 3 && mean(aside) > 2 * mean(off) + 1, `${what} in one drawing: ${mean(off).toFixed(2)} codes from the renderer's with the surroundings, ${Math.max(...off)} at most; (control) 100 pixels aside: ${mean(aside).toFixed(2)}`);
  }
  const long = sensorLight({ scene: race(30), t: 0.3, window: null, frame_no: 1 }, { full, high: 972, w, h }, [0, 0], 2);
  ok(long.length === h && long.every((r) => r[0] > 0), 'a picture of 30 s of a race comes to an end');
}

// the mean of a patch's middle in the developed quads, as Y, Cb and Cr of what is shown; of the middle half of the cell
// that the picture's fractions [u, v] are the middle of
function cellOf(q, u, v, size) {
  const x0 = Math.round((u - size / 4) * q.w), n = Math.round(size / 2 * q.w), y0 = Math.round(v * q.h - n / 2), sum = [0, 0, 0], linear = [0, 0, 0];
  for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) ['r', 'g', 'b'].forEach((k, c) => { const l = q[k][y * q.w + x]; linear[c] += l; sum[c] += shown(l); });
  return { ycc: ycc(sum.map((s) => s / n / n)), light: linear.map((s) => s / n / n) };
}
// the same of the .JPG's samples: each component's mean, at its own resolution
function jpegCell({ width, height, components }, u, v, size) {
  return components.map((c) => {
    const sx = components[0].h / c.h, sy = components[0].v / c.v, cols = Math.round(size / 2 * width / sx), rows = Math.round(size / 2 * width / sy);
    const x0 = Math.round(u * width / sx - cols / 2), y0 = Math.round(v * height / sy - rows / 2);
    let sum = 0;
    for (let y = y0; y < y0 + rows; y++) for (let x = x0; x < x0 + cols; x++) sum += c.samples[y * c.width + x];
    return sum / cols / rows;
  });
}
// a button and its setting, for the Digital Tele-converter's value (test_lvloupe.mjs)
const TELE = { E143: [571, 2108, 'front1'], E146: [571, 2108, 'front1'], E147: [49, 2136, 'ael'] };
const GRID = Array.from({ length: COLS * ROWS }, (_, k) => [k % COLS, k / COLS | 0]);

export async function orfSession() {
  const t = tester(), { ok } = t;
  if (!['E143', 'E146', 'E147'].includes(MODEL)) return t.ok(false, `${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`), t;
  const { open } = await import('./test_takeproxy.mjs'), { settingNames } = await import('../host/setnames.mjs'), { openVolume } = await import('../refs/volume.mjs'), { PlaySession } = await import('../src/lab/play.mjs');
  const names = settingNames(MODEL), x = await open(), { pl, s, ca, idle } = x, rec = s.storage.rec;
  const set = (id, v) => { const hooks = PlaySession.SET_HOOKS; PlaySession.SET_HOOKS = 20000; try { s.step(`SET:${id}=${v}`); } finally { PlaySession.SET_HOOKS = hooks; } ca.pump(); idle(300); };
  const change = (c) => { pl.run_input({ type: 'scene', change: c }); ca.pump(); idle(300); };
  const files = (ext) => { const v = openVolume((lba, n) => s.storage.card.read(lba, n)), d = v.find('DCIM/100OMSYS'), e = v.list(d).filter((f) => new RegExp(`^P\\d{7}\\.${ext}$`).test(f.name)).sort((a, b) => (a.name < b.name ? -1 : 1)).at(-1); return e ? v.data(e).subarray(0, e.size) : null; };
  const shootOnly = () => {
    const key = (k, d, ms) => { s.key(k, d); ca.pump(); idle(ms); };
    key('s1', 'down', 600); key('s2', 'down', 200); key('s2', 'up', 100); key('s1', 'up', 2500);
  };
  const shoot = () => {
    shootOnly();
    const orf = files('ORF'), jpg = files('JPG');
    return { orf: readOrf(orf), jpg: decodeJpeg(jpg), exif: readExif(jpg).exif, raw: rec.images.at(-1).raw, wb: rec.images.at(-1).wb };
  };
  // how far the .ORF's patches are from the .JPG's: the most of the 48 in luma and in either colour. part: the share of
  // the frame's width the .JPG shows; dx: the .ORF's a patch aside
  const apart = (a, q, part = 1, dx = 0) => {
    const { width: w, height: h } = a.jpg, worst = [0, 0];
    let n = 0;
    for (const [i, j] of GRID) {
      const u = (i + 0.5) / COLS, v = 0.5 + (j + 0.5 - ROWS / 2) / COLS * q.w / q.h, U = 0.5 + (u - 0.5) / part, V = 0.5 + (v - 0.5) * q.h / q.w / part * w / h, m = 0.5 / COLS / part;
      if (Math.min(U, 1 - U) < m - 1e-9 || Math.min(V, 1 - V) < m * w / h - 1e-9 || i + dx >= COLS) continue;
      const one = cellOf(q, u + dx / COLS, v, 1 / COLS).ycc, two = jpegCell(a.jpg, U, V, 1 / COLS / part);
      worst[0] = Math.max(worst[0], Math.abs(one[0] - two[0])); worst[1] = Math.max(worst[1], Math.abs(one[1] - two[1]), Math.abs(one[2] - two[2])); n++;
    }
    return { n, worst, say: `${n} patches, luma ${worst[0].toFixed(2)}, colour ${worst[1].toFixed(2)}` };
  };
  // the sites far above the two of their own colour beside them
  const hot = ({ pixels: p, width: w, crop: c }) => { let n = 0; for (let y = c.y; y < c.y + c.h; y++) for (let k = c.x + 2; k < c.x + c.w - 2; k++) { const v = p[y * w + k]; if (v - p[y * w + k - 2] > 100 && v - p[y * w + k + 2] > 100) n++; } return n; };
  try {
    idle(1500);
    change({ liveview: true, preset: 'grey', focus_m: FAR });
    patches(s.scene); idle(300);
    s.set_group(names.id('MODE_QUALITY'), [1, 1]); idle(300);
    ok(!pl.stand_ins_in_use().includes('S-ORFSCENE'), 'S-ORFSCENE is not in use before a RAW picture');
    const a = shoot(), q = quadsOf(a.orf), d = apart(a, q), { black, white, wb } = a.raw.levels ?? {};
    ok(d.n === 48 && d.worst.every((v) => v <= 2), `the camera's own exposure: the .ORF's patches against the .JPG's: ${d.say}`);
    ok(a.orf.black.every((v) => v === black) && black === 256 && white === 4095 && a.orf.rb.join() === [wb?.[0] / 128, wb?.[3] / 128].join() && wb.join() === a.wb.gains.slice(0, 4).join(), `the file's black levels ${a.orf.black} and gains ${a.orf.rb}, the frame's ${black}, ${white}, ${wb}`);
    const bare = apart(a, quadsOf({ ...a.orf, black: [0, 0, 0, 0] })), turned = apart(a, quadsOf({ ...a.orf, rb: [...a.orf.rb].reverse() })), aside = apart(a, q, 1, 1);
    ok(bare.worst[0] > 10 && turned.worst[1] > 4 && aside.worst[0] > 20, `(control) read with no black level: ${bare.say}; the gains changed about: ${turned.say}; a patch aside: ${aside.say}`);
    ok(['S-ORFSCENE', 'A-RAWSCENE-1'].every((n) => pl.stand_ins_in_use().includes(n)), 'S-ORFSCENE and A-RAWSCENE-1 are in use');
    // the noise of the grey patches' sites: the electrons of A-SCENENOISE-1 (5000000 / ISO at full scale, 2.5 to read)
    const iso = a.exif.get(0x8827), full = 5e6 / iso, noise = [];
    for (const i of [1, 2, 3]) for (const [sx, sy] of [[0, 0], [1, 0], [1, 1]]) {
      const { crop: c, width: w, pixels: p } = a.orf, side = c.w / COLS, x0 = c.x + 2 * Math.round((i + 0.3) * side / 2) + sx, y0 = c.y + 2 * Math.round(2.3 * side / 2) + sy, v = [];
      for (let y = 0; y < side * 0.4; y += 2) for (let k = 0; k < side * 0.4; k += 2) v.push(p[(y0 + y) * w + x0 + k]);
      const mean = v.reduce((m, e) => m + e, 0) / v.length, sd = Math.sqrt(v.reduce((m, e) => m + (e - mean) ** 2, 0) / v.length), range = 4095 - 256, l = (mean - 256) / range;
      noise.push(sd / Math.sqrt(range ** 2 * (l / full + (2.5 / full) ** 2) + 1 / 12));
    }
    ok(noise.every((r) => Math.abs(r - 1) < 0.08), `the sites' noise at ISO ${iso} over what its electrons give: ${noise.map((r) => r.toFixed(3)).join(' ')}`);

    // an exposure set by hand, then half of it at 16:9 with the converter on
    const e = SC.exposureOf(s.scene), hand = { mode: 'manual', aperture: e.aperture, iso: 200, shutter_s: e.aperture ** 2 / (2 ** s.scene.ev * 2) };
    change(hand); const b = shoot(), qb = quadsOf(b.orf), db = apart(b, qb);
    ok(db.worst.every((v) => v <= 2), `an exposure by hand: ${db.say}`);
    set(names.id('MODE_ASPECT_RATIO'), 3); { const [id, v, button] = TELE[MODEL]; set(id, v); s.key(button, 'down'); ca.pump(); idle(100); s.key(button, 'up'); ca.pump(); idle(500); }
    change({ shutter_s: hand.shutter_s / 2 });
    const c = shoot(), qc = quadsOf(c.orf), zoom = c.exif.get(0xA404), part = zoom[1] / zoom[0], dc = apart(c, qc, part);
    ok(part === 0.5 && c.jpg.width * 9 === c.jpg.height * 16 && dc.n >= 6 && dc.worst.every((v) => v <= 2), `16:9 and the converter ${zoom}: the .JPG, ${c.jpg.width} x ${c.jpg.height}, is the middle of the .ORF: ${dc.say}`);
    const ratio = GRID.flatMap(([i, j]) => { const [u, v] = [(i + 0.5) / COLS, 0.5 + (j + 0.5 - ROWS / 2) / COLS * qb.w / qb.h], one = cellOf(qb, u, v, 1 / COLS).light, two = cellOf(qc, u, v, 1 / COLS).light; return one.map((l, k) => two[k] / l).filter((_, k) => one[k] > 0.1); });
    ok(ratio.length > 40 && ratio.every((r) => Math.abs(r - 0.5) < 0.02), `half the time, half the light over the whole sensor: ${Math.min(...ratio).toFixed(3)} to ${Math.max(...ratio).toFixed(3)} of ${ratio.length}`);

    // hot pixels, over two seconds
    change({ hot_pixels: 'on', shutter_s: 2, ev: Math.log2(hand.aperture ** 2 / 2 / 2) });
    const h = shoot(), n = hot(h.orf), none = hot(b.orf);
    ok(n > 300 && none < 20 && pl.stand_ins_in_use().includes('A-HOTPIX-1'), `hot pixels in the .ORF: ${n}, ${none} without them`);

    // a multiple exposure without the live view, whose frames are black: no pattern and no scene
    change({ hot_pixels: 'off', liveview: false }); set(266, 2);
    const shots = rec.images.length; shootOnly(); const m = shoot(), top = m.orf.pixels.reduce((a, v) => Math.max(a, v), 0), said = pictureSource(pl.stand_ins_in_use());
    ok(rec.images.length === shots + 1 && top <= 256 && b.orf.pixels.reduce((a, v) => Math.max(a, v), 0) > 1000, `a multiple exposure without the live view: ${rec.images.length - shots} file, its .ORF black, ${top} at the most`);
    ok(/where the live view was off S-RAWFRAME's pattern, or black for a picture made of frames of the lab's, as a multiple exposure is/.test(said), `the picture's sentence names it: ${said.slice(0, 420)}`);
  } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { units: ['the reader of an .ORF and the frame\'s sites', orfUnits], session: ['the scene in a RAW file', orfSession] };
  const asked = process.argv.slice(2), run = Object.entries(parts).filter(([k]) => !asked.length || asked.includes(k));
  let bad = run.length ? 0 : 1;
  for (const [k, [what, f]] of run) {
    const r = await f();
    console.log(`${k === 'units' ? '' : `${MODEL}: `}${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
