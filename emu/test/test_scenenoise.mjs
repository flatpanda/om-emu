// A-SCENENOISE-1, the noise of the lab's sensor (src/lab/scenenoise.mjs), in S-SCENE's frames and in the Bayer frames made
// of them (src/lab/rawscene.mjs), on a grey card and on flat frames, so that no drawn scene matters:
//   noiseUnits  (pure)  the light's mean with the noise is the light without; its variance in each colour by the light and
//                       the ISO, from the electrons written out here; red and blue uncorrelated, green held against the
//                       blotches as much as keeps the luminance; the blotches in the colour alone; what the eye gets at
//                       ISO 200, 6400 and 25600; the same bytes for the same frame number, others for another; noise=off;
//                       a Bayer frame's sites, each with its own, none where a site is full or outside the picture, an
//                       eighth of the variance in a mean of eight, and in a sum behind a gain (Live GND's) that of the
//                       frames' own, summed; a dark frame's, and a frame's brought to its white balance later. Controls: twice the ISO's variance and the noise of one value for the
//                       three colours, as it was until 2026-12-27, are found out
//   node emu/test/test_scenenoise.mjs
import * as SC from '../src/lab/scene.mjs';
import { NORMAL, BLOTCH } from '../src/lab/scenenoise.mjs';
import { sceneRaw, meanRaw, gainedRaw, blackRaw, levelled } from '../src/lab/rawscene.mjs';
import { unpackRow } from '../src/dev/imgraw.mjs';

const GAINS = [2, 1, 1.75], LUMA = [0.299, 0.587, 0.114];
const electrons = (iso) => 5e6 / iso, READ = 2.5;
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const cov = (a, b, ma = mean(a), mb = mean(b)) => a.reduce((s, v, i) => s + (v - ma) * (b[i] - mb), 0) / a.length;
const corr = (a, b) => cov(a, b) / Math.sqrt(cov(a, a) * cov(b, b));
const within = (a, b, part) => Math.abs(a / b - 1) < part;
const same = (a, b) => a.every((r, y) => Buffer.compare(r, b[y]) === 0);

export function noiseUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // a grey card at the light v (1: full scale) and an ISO, by hand: 640 x 480, drawn at half the size
  const W = 640, H = 480, card = (v, iso, more = {}) => SC.applySceneChange(SC.defaultScene(), { preset: 'grey', mode: 'manual', ev: 5, aperture: 8, iso, shutter_s: v / 0.18 * 64 / (32 * iso / 100), ...more });
  const frame = (v, iso, n = 7, more = {}) => SC.renderFrame(card(v, iso, more), W, H, 0, n)[2];
  // its drawn pixels: the codes R, G and B, and their light
  const codes = (rows) => {
    const out = [[], [], []];
    for (let y = 0; y < H; y += 2) for (let i = 0; i < 2 * W; i += 4) {
      const [l, cb, , cr] = rows[y].subarray(i, i + 4);
      out[0].push(l + 1.402 * (cr - 128)); out[1].push(l - 0.344136 * (cb - 128) - 0.714136 * (cr - 128)); out[2].push(l + 1.772 * (cb - 128));
    }
    return out;
  };
  const light = (c) => c.map((p) => p.map((v) => (Math.max(0, v) / 255) ** 2.2));
  ok(Math.abs(mean([...NORMAL])) < 1e-12 && within(mean([...NORMAL].map((v) => v * v)), 1, 1e-3) && within(mean([...NORMAL].map((v) => v ** 4)), 3, 0.05), `the normal distribution's table: ${mean([...NORMAL])}, ${mean([...NORMAL].map((v) => v * v))}, ${mean([...NORMAL].map((v) => v ** 4))}`);
  // by the light and the ISO: the mean, and each colour's variance. (The codes are whole numbers: as light, their step's
  // twelfth is taken off, for each of the three planes)
  const slow = BLOTCH ** 2, green = slow * ((LUMA[0] / LUMA[1]) ** 2 * GAINS[0] + (LUMA[2] / LUMA[1]) ** 2 * GAINS[2]);
  const want = (v, iso, c) => (GAINS[c] * v / electrons(iso) + (GAINS[c] * READ / electrons(iso)) ** 2) * (c === 1 ? 1 + green : 1 + slow);
  const step = (v, c) => (2.2 * v / (255 * v ** (1 / 2.2))) ** 2 / 12 * [1 + 1.402 ** 2, 1 + 0.344136 ** 2 + 0.714136 ** 2, 1 + 1.772 ** 2][c];
  for (const iso of [1600, 6400, 25600]) for (const v of [0.1, 0.18, 0.5]) {
    const L = light(codes(frame(v, iso)));
    L.forEach((p, c) => {
      const m = mean(p), s = cov(p, p) - step(v, c), w = want(v, iso, c);
      // (a light less than three deviations over 0 is lifted a little: what falls below 0 is black)
      ok(within(m, v, v < 3 * Math.sqrt(w) ? 0.02 : 0.01), `ISO ${iso}, light ${v}, ${'RGB'[c]}: the mean light ${m.toFixed(5)}`);
      ok(within(s, w, 0.1), `ISO ${iso}, light ${v}, ${'RGB'[c]}: the variance ${s.toExponential(3)}, want ${w.toExponential(3)}`);
      ok(!within(s, want(v, 2 * iso, c), 0.1), 'control: the variance of twice the ISO is another');
    });
  }
  // the shadows (the read noise by itself: the Bayer frame without light, below)
  const dark = codes(frame(0.002, 25600)), clean = codes(frame(0.002, 200));
  ok(Math.sqrt(cov(dark[1], dark[1])) > 5 * Math.sqrt(cov(clean[1], clean[1])), `a shadow at ISO 25600 and at 200: ${Math.sqrt(cov(dark[1], dark[1])).toFixed(2)}, ${Math.sqrt(cov(clean[1], clean[1])).toFixed(2)} codes`);
  // the colours: red and blue by themselves; green takes the blotches' luminance off
  const C = codes(frame(0.18, 25600)), rb = corr(C[0], C[2]), rg = corr(C[0], C[1]), wantRg = -slow * LUMA[0] / LUMA[1] * GAINS[0] / Math.sqrt(GAINS[0] * (1 + slow) * (1 + green));
  const apiece = (b, g) => Math.abs(b) < 0.03 && Math.abs(g - wantRg) < 0.03;
  ok(apiece(rb, rg), `the colours' correlation: red and blue ${rb.toFixed(3)}, red and green ${rg.toFixed(3)}, want 0 and ${wantRg.toFixed(3)}`);
  // (the noise until 2026-12-27, one value for the three: a frame of it, in its luminance alone, measured the same way)
  const old = Array.from({ length: H }, (_, y) => Uint8Array.from({ length: 2 * W }, (_, i) => (i & 1 ? 128 : Math.round(117 + 12 * NORMAL[((y >> 1) * 7919 + (i >> 2) * 31) % NORMAL.length]))));
  const O = codes(old), orb = corr(O[0], O[2]), org = corr(O[0], O[1]);
  ok(orb > 0.99 && org > 0.99 && !apiece(orb, wantRg) && !apiece(0, org), `control: one value for the three colours is found out: red and blue ${orb.toFixed(3)}, red and green ${org.toFixed(3)}`);
  // the blotches: a pixel and the one 4 to the right are alike in colour, not in luminance
  const w = W / 2, apart = (p) => corr(p.filter((_, i) => i % w < w - 4), p.filter((_, i) => i % w >= 4)), Y = C[0].map((_, i) => LUMA[0] * C[0][i] + LUMA[1] * C[1][i] + LUMA[2] * C[2][i]), Cr = C[0].map((v, i) => v - Y[i]);
  ok(apart(Cr) > 0.08 && Math.abs(apart(Y)) < 0.02, `4 pixels apart: the colour ${apart(Cr).toFixed(3)}, the luminance ${apart(Y).toFixed(3)}`);
  // to the eye: under a code and a half in each colour at ISO 200, more at each step
  const seen = [200, 1600, 6400, 25600].map((iso) => codes(frame(0.18, iso)).map((p) => Math.sqrt(cov(p, p))));
  ok(Math.max(...seen[0]) < 1.6 && seen[2][1] > 3.5 && seen[3][1] > 7 && seen.every((s, k) => !k || s.every((v, c) => v > seen[k - 1][c])), `the deviation in codes at ISO 200, 1600, 6400 and 25600: ${seen.map((s) => s.map((v) => v.toFixed(2)).join(' ')).join('; ')}`);
  // the seed, and none
  ok(same(frame(0.18, 6400), frame(0.18, 6400)) && !same(frame(0.18, 6400), frame(0.18, 6400, 8)), 'the same frame number: the same bytes; another: others');
  const off = card(0.18, 25600, { noise: 'off' }), rows = SC.renderFrame(off, W, H, 0, 7)[2], grey = Math.round(255 * 0.18 ** (1 / 2.2));
  ok(rows.every((r) => r.every((v, i) => v === (i & 1 ? 128 : grey))), `noise=off: every pixel ${grey}: ${rows[0].subarray(0, 8)}`);
  let threw = '';
  try { SC.applySceneChange(off, { noise: 'some' }); } catch (e) { threw = e.message; }
  const on = SC.applySceneChange(off, { noise: 'on' });
  ok(/noise "some": on or off/.test(threw) && !('noise' in on.exposure) && SC.sceneReport(off).exposure.noise === 'off' && !('noise' in SC.sceneReport(on).exposure) && SC.sceneKey(on) !== SC.sceneKey(off), `the field: ${threw}`);
  // a capture's view for a Bayer frame: without noise in the picture, its ISO and number for the sites'
  const V = SC.rawView({ scene: card(0.18, 6400), frame_no: 3 });
  ok(V.view.scene.exposure.noise === 'off' && V.view.frame_no === 3 && JSON.stringify(V.noise) === '{"iso":6400,"seed":3}' && SC.rawView({ scene: off, frame_no: 3 }).noise === null && SC.rawView(null).noise === null, `rawView: ${JSON.stringify(V.noise)}`);
  // Bayer frames: 600 x 440 sites, the picture on the middle 480 x 360, 8 x 6 pixels of one level
  const G = { stride: 640, width: 600, height: 440, crop: [480, 360] }, P = { black: 256, white: 4000, wb: [256, 128, 128, 192] }, BYTES = 1024;
  const flat = (l) => [8, 6, Array.from({ length: 6 }, () => Uint8Array.from({ length: 16 }, (_, i) => (i & 1 ? 128 : l)))];
  const sites = (d) => { const s = [[], [], [], []], out = [], r = new Uint16Array(640); for (let y = 0; y < 440; y++) { unpackRow(d.subarray(y * BYTES, (y + 1) * BYTES), r); for (let x = 0; x < 600; x++) (x >= 60 && x < 540 && y >= 40 && y < 400 ? s[2 * (y & 1) + (x & 1)] : out).push(r[x]); } return { s, out }; };
  const noise = { iso: 6400, seed: 3 }, raw = sceneRaw(flat(128), G, P, noise), bare = sites(sceneRaw(flat(128), G, P)), got = sites(raw);
  const siteVar = (v, iso, n = 1) => ((v - 256) / 3744 / electrons(iso) + (READ / electrons(iso)) ** 2) / n * 3744 ** 2 + 1 / 12;
  got.s.forEach((p, k) => {
    const v = bare.s[k][0], m = mean(p), q = cov(p, p);
    ok(bare.s[k].every((x) => x === v) && Math.abs(m - v) < 1 && within(q, siteVar(v, 6400), 0.05), `the site ${k} at ${v}: the mean ${m.toFixed(2)}, the variance ${q.toFixed(1)}, want ${siteVar(v, 6400).toFixed(1)}`);
  });
  const pairs = [[0, 1], [1, 2], [0, 3], [2, 3]].map(([a, b]) => corr(got.s[a], got.s[b])), next = corr(got.s[1].slice(1), got.s[1].slice(0, -1));
  ok([...pairs, next].every((c) => Math.abs(c) < 0.03), `each site by itself, in a quad and from quad to quad: ${[...pairs, next].map((c) => c.toFixed(3))}`);
  ok(got.out.every((v) => v === 256), 'around the picture: black, without noise');
  const full = sites(sceneRaw(flat(255), G, P, noise)), none = sites(sceneRaw(flat(255), G, P));
  ok(full.s.every((p, k) => p.every((v) => v === none.s[k][0])), 'a full site has no noise');
  const black = sites(sceneRaw(flat(0), G, P, { iso: 25600, seed: 3 })).s[1], read = (READ / electrons(25600) * 3744) ** 2 + 1 / 12;
  ok(Math.abs(mean(black) - 256) < 1 && Math.min(...black) < 256 && within(cov(black, black), read, 0.05), `no light: the read noise about the black level: ${mean(black).toFixed(2)}, ${cov(black, black).toFixed(1)}, want ${read.toFixed(1)}`);
  ok(Buffer.compare(raw, sceneRaw(flat(128), G, P, noise)) === 0 && Buffer.compare(raw, sceneRaw(flat(128), G, P, { ...noise, seed: 4 })) !== 0, 'a Bayer frame of the same number: the same bytes');
  const eight = sites(meanRaw(8, () => flat(128), G, P, noise)).s[1], v8 = siteVar(bare.s[1][0], 6400, 8);
  ok(Math.abs(mean(eight) - bare.s[1][0]) < 1 && within(cov(eight, eight), v8, 0.05), `the mean of eight frames: the variance ${cov(eight, eight).toFixed(1)}, want ${v8.toFixed(1)}`);
  // a dark frame: the read noise, an eighth of its variance in a mean of eight
  for (const n of [1, 8]) {
    const d = sites(blackRaw(G, P, { iso: 25600, seed: 3 }, n)).s, v = (READ / electrons(25600) * 3744) ** 2 / n + 1 / 12;
    ok(d.every((s) => Math.abs(mean(s) - 256) < 0.3 && within(cov(s, s), v, 0.05)), `a dark frame, the mean of ${n}: ${d.map((s) => `${mean(s).toFixed(2)} ${cov(s, s).toFixed(1)}`)}, want 256 and ${v.toFixed(1)}`);
  }
  // a frame of light after the white balance, brought to levels with its gains: the noise of one made by those
  const even = { black: 256, white: 4000, wb: [128, 128, 128, 128] }, mine = { ...P, wb: [256, 128, 128, 224] }, moved = sites(levelled(sceneRaw(flat(128), G, even, { ...noise, balanced: true }), G, even, mine)).s, made = sites(sceneRaw(flat(128), G, mine, noise)).s;
  ok(moved.every((s, k) => Math.abs(mean(s) - mean(made[k])) < 1 && within(cov(s, s), cov(made[k], made[k]), 0.05)), `brought to its white balance later: the variances ${moved.map((s) => cov(s, s).toFixed(1))}, want ${made.map((s) => cov(s, s).toFixed(1))}`);
  // the sum of four frames behind a gain, against four frames with a noise each, added by hand
  const each = [3, 4, 5, 6].map((seed) => sites(sceneRaw(flat(90), G, P, { iso: 6400, seed })).s[1]), four = each[0].map((_, i) => each.reduce((a, s) => a + s[i] - 256, 0));
  for (const g of [1 / 8, 1 / 2, 1]) {
    const p = sites(gainedRaw(4, () => flat(90), G, P, () => g, noise)).s[1], q = cov(p, p) - 1 / 12, want = cov(four, four) * g * g;
    ok(Math.abs(mean(p) - 256 - mean(four) * g) < 1.5 && within(q, want, 0.06), `four frames behind the gain ${g}: the mean ${mean(p).toFixed(1)}, want ${(256 + mean(four) * g).toFixed(1)}, the variance ${q.toFixed(1)}, want ${want.toFixed(1)}`);
    if (g < 1) ok(!within(q, siteVar(256 + mean(four) * g, 6400), 0.1), `control: the variance of one frame of the light behind the gain ${g} is another`);
  }
  const top = (g, l) => sites(gainedRaw(4, () => flat(l), G, P, () => g, noise)).s[1];
  ok(top(1 / 8, 255).every((v) => v === 256 + 3744 / 2) && top(1, 255).every((v) => v === 4095), 'four full frames behind a gain have no noise');
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = noiseUnits();
  console.log(`the scene's noise: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
