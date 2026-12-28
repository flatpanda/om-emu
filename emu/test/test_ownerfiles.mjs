// What a camera owner's files say against the lab's assumptions (docs/owner-evidence.md; docs/hle-gaps/4.3.md 4.3.120): the
// comparisons, and their own check without any file of a camera. No firmware is needed.
//   pairUnits    two RAW frames of the same light: per Bayer colour the mean above black, half the variance of their
//                difference and the ratio. Frames made with the lab's own noise (A-SCENENOISE-1) give its two numbers back
//                (electrons at full scale at ISO 1, electrons of read noise); a frame gained by 269 / 256 its ratio.
//                Controls: another ISO's noise and an ungained frame give other numbers
//   editUnits    a JPEG edit beside its source: the constant chroma of Black & White and Sepia, the 3 x 3 matrix of
//                Saturation, the taps of Resize, the tone curve of Shadow Adj with its spread. Edits made with the lab's own
//                functions (src/dev/imgpipe.mjs) give their numbers back; controls: another edit's do not. And what a
//                file's coding says: restart markers, Annex K's Huffman tables, a quantizer entry of 0
//   levelUnits   the viewfinder's text level read as brightness (A-EVFLEVEL-1, -2) and as opacity: alike over black,
//                apart over white at every level of the table
//   turnUnits    a picture with a border, touching stripes and letters turned by a quarter, the chroma of a pair from its
//                even pixel's source (A-IMGPIPE-16), its odd one's, or their mean: alike on flat colour, apart at the edges
//   node emu/test/test_ownerfiles.mjs                              the units
//   node emu/test/test_ownerfiles.mjs --pair A.ORF B.ORF [X,Y,W,H] (the middle half by default; X, Y, W, H in pixels)
//   node emu/test/test_ownerfiles.mjs --edit mono|saturation|resize|tone SOURCE.JPG RESULT.JPG
//   node emu/test/test_ownerfiles.mjs --levels                     the two readings of the text level, in numbers
//   node emu/test/test_ownerfiles.mjs --turned DIR                 the test picture and its three quarter turns, as .ppm
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cameraNumbers } from '../refs/makernote.mjs';
import { jpegSegments } from '../refs/exif.mjs';
import { PARAMS, decode } from '../src/dev/ciccodec.mjs';
import { unpackRow } from '../src/dev/imgraw.mjs';
import { TURN_CW, chromaMatrix, prefilter, resample, turn } from '../src/dev/imgpipe.mjs';
import { EVF_LEVELS, drawOsdPlane, evfLevelWord, osdClass } from '../src/dev/vsccompose.mjs';
import { decodeJpeg } from '../src/lab/jpeg.mjs';
import { blackRaw, sceneRaw } from '../src/lab/rawscene.mjs';
import { ifd } from './test_raw.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (c, what) => { t.checks++; if (!c) t.bad.push(what); } }; return t; };
const near = (a, b, d) => Math.abs(a - b) <= d, SITES = ['R', 'G1', 'G2', 'B'], round = (v, n = 3) => +v.toFixed(n);

// --- Two RAW files ---------------------------------------------------------------------------------------------------
// an .ORF's pixels {w, h, px, black: the four sites' levels of the file's 0x0600, on the pixels' scale}
export function rawOf(b) {
  const i0 = ifd(b, new DataView(b.buffer, b.byteOffset, b.length).getUint32(4, true)), w = i0[0x100].v, h = i0[0x101].v, at = i0[0x111].v, n = i0[0x117].v;
  if (n >= w * h * 1.5) throw new Error(`the .ORF's image is not compressed (${n} bytes for ${w} x ${h}): not read`);
  const own = cameraNumbers(b).note.ImageProcessing?.BlackLevel2;
  return { w, h, px: decode(b.subarray(at, at + n), { width: w, height: h, depth: 12 }, PARAMS), black: own?.some((v) => v) ? own : [256, 256, 256, 256] };
}
// per Bayer colour of the part [x, y, w, h]: {mean: a's above black, half: half the variance of a - b, ratio: a's mean over
// b's}. Half the difference's variance is one frame's noise, without the wall's own unevenness
export function pairNumbers(a, b, [x0, y0, w, h] = [a.w >> 2, a.h >> 2, a.w >> 1, a.h >> 1]) {
  if (a.w !== b.w || a.h !== b.h) throw new Error(`${a.w} x ${a.h} against ${b.w} x ${b.h}: not a pair`);
  if (x0 < 0 || y0 < 0 || w < 2 || h < 2 || x0 + w > a.w || y0 + h > a.h) throw new Error('the part is not inside the picture');
  const s = SITES.map(() => ({ n: 0, a: 0, b: 0, d: 0, dd: 0 }));
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const k = 2 * (y & 1) + (x & 1), u = a.px[y * a.w + x], v = b.px[y * b.w + x], t = s[k], d = u - v;
    t.n++; t.a += u; t.b += v; t.d += d; t.dd += d * d;
  }
  return s.map((t, k) => ({ site: SITES[k], mean: t.a / t.n - a.black[k], half: (t.dd / t.n - (t.d / t.n) ** 2) / 2, ratio: (t.a / t.n - a.black[k]) / (t.b / t.n - b.black[k]) }));
}
// the sensor's two numbers from a lit pair and a dark one, of the range white - black: the electrons of a full site times
// the ISO, and the read noise in electrons. The rounding to 12 bits has a variance of 1/12
export function sensorOf(lit, dark, range, iso) {
  const shot = (lit.half - dark.half) / lit.mean, full = range / shot;
  return { full: full * iso, read: Math.sqrt(Math.max(0, dark.half - 1 / 12)) / range * full };
}
const GEOMETRY = { stride: 400, width: 400, height: 300, crop: [388, 288] };
function made(value, iso, seed) {
  const G = GEOMETRY, P = { black: 256, white: 4095, wb: [128, 128, 128, 128] }, bytes = G.stride / 10 * 16;
  const row = Uint8Array.from({ length: 2 * 194 }, (_, i) => (i & 1 ? 128 : value)), noise = { iso, seed };
  const d = value === null ? blackRaw(G, P, noise) : sceneRaw([194, 144, Array(144).fill(row)], G, P, noise), px = new Uint16Array(G.width * G.height), line = new Uint16Array(G.width);
  for (let y = 0; y < G.height; y++) { unpackRow(d.subarray(y * bytes, (y + 1) * bytes), line); px.set(line, y * G.width); }
  return { w: G.width, h: G.height, px, black: [256, 256, 256, 256] };
}
export function pairUnits() {
  const t = tester(), { ok } = t, range = 4095 - 256, of = (iso) => {
    const lit = pairNumbers(made(150, iso, 1), made(150, iso, 2)), dark = pairNumbers(made(null, iso, 3), made(null, iso, 4));
    return lit.map((l, k) => sensorOf(l, dark[k], range, iso)).reduce((s, v) => ({ full: s.full + v.full / 4, read: s.read + v.read / 4 }), { full: 0, read: 0 });
  };
  for (const iso of [3200, 12800]) {
    const { full, read } = of(iso);
    ok(near(full / 5e6, 1, 0.05) && near(read, 2.5, 0.15), `ISO ${iso}: ${Math.round(full)} electrons x ISO and ${round(read)} electrons, A-SCENENOISE-1's 5000000 and 2.5`);
  }
  const a = pairNumbers(made(150, 3200, 1), made(150, 3200, 2)), b = pairNumbers(made(150, 6400, 1), made(150, 6400, 2));
  ok(b.every((v, k) => v.half > 1.7 * a[k].half), '(control) twice the ISO has another noise');
  const p = made(150, 200, 1), gained = { ...p, px: p.px.map((v) => Math.round((v - 256) * 269 / 256 + 256)) };
  ok(pairNumbers(gained, p).every((v) => near(v.ratio, 269 / 256, 0.001)) && pairNumbers(made(150, 200, 5), p).every((v) => near(v.ratio, 1, 0.002)), `a frame gained by 269 / 256 against its own, and (control) another as it was: ${pairNumbers(gained, p).map((v) => round(v.ratio, 4))}`);
  let why = '';
  try { pairNumbers(p, { ...p, w: 200, h: 600 }); } catch (e) { why = e.message; }
  ok(/not a pair/.test(why), `pictures of two sizes: ${why}`);
  return t;
}

// --- A JPEG edit and its source ----------------------------------------------------------------------------------------
const planesOf = (p) => p.components.map((c) => ({ w: c.width, h: c.height, s: c.samples }));
const same = (a, b) => { if (a.some((p, k) => p.w !== b[k].w || p.h !== b[k].h)) throw new Error('the two pictures have other sizes or another sampling: not this edit'); };
const spread = (s) => { let lo = 255, hi = 0, n = 0; for (const v of s) { if (v < lo) lo = v; if (v > hi) hi = v; n += v; } return { mean: round(n / s.length), lo, hi }; };
// how far two luma planes are apart
const apart = (a, b) => { let max = 0, n = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); n += d; if (d > max) max = d; } return { max, mean: round(n / a.length) }; };
// the source's pixel (x, y) filtered with the taps, each axis's three sums (centre, next two, outer two) kept apart
function tapSums(p, x, y) {
  const at = (i, j) => p.s[Math.min(p.h - 1, Math.max(0, y + j)) * p.w + Math.min(p.w - 1, Math.max(0, x + i))], out = [];
  for (const J of [[0], [-1, 1], [-2, 2]]) for (const I of [[0], [-1, 1], [-2, 2]]) out.push(J.reduce((n, j) => n + I.reduce((m, i) => m + at(i, j), 0), 0));
  return out;
}
export const EDITS = {
  // Black & White, Sepia (A-IMGPIPE-18): the chroma's level, the luma's change
  mono: (a, b) => { same(a, b); return { luma: apart(a[0].s, b[0].s), cb: spread(b[1].s), cr: spread(b[2].s) }; },
  // Shadow Adj (S-SATMAP): for each luma of the source the result's mean and how far it spreads. One curve has no spread
  tone: (a, b) => {
    same(a, b);
    const n = new Uint32Array(256), sum = new Float64Array(256), sq = new Float64Array(256);
    a[0].s.forEach((v, i) => { const r = b[0].s[i]; n[v]++; sum[v] += r; sq[v] += r * r; });
    return { curve: Array.from({ length: 256 }, (_, v) => v).filter((v) => n[v] >= 64).map((v) => [v, round(sum[v] / n[v], 1), round(Math.sqrt(Math.max(0, sq[v] / n[v] - (sum[v] / n[v]) ** 2)), 1)]) };
  },
  // Saturation (A-IMGPIPE-19): the matrix on R, G, B in 1/128, by least squares over the pairs without a sample at an end
  saturation: (a, b) => {
    same(a, b);
    const [Y, B, R] = a, [Y2, B2, R2] = b, m = [0, 0, 0], rhs = [[0, 0], [0, 0], [0, 0]], inside = (v) => v > 8 && v < 247;
    // (a chroma sample covers kx x ky of the luma's: 2 x 1 in the camera's 4:2:2, 2 x 2 in 4:2:0)
    const kx = Math.round(Y.w / B.w), ky = Math.round(Y.h / B.h), cover = Array.from({ length: kx * ky }, (_, n) => (n / kx | 0) * Y.w + n % kx);
    for (let y = 0; y < Math.floor(Y.h / ky); y++) for (let x = 0; x < Math.floor(Y.w / kx); x++) {
      const i = y * B.w + x, j = ky * y * Y.w + kx * x, cb = B.s[i] - 128, cr = R.s[i] - 128;
      if (![B2.s[i], R2.s[i]].every(inside) || !cover.every((o) => inside(Y2.s[j + o]))) continue;
      const dy = cover.reduce((n, o) => n + Y2.s[j + o] - Y.s[j + o], 0) / cover.length;
      m[0] += cb * cb; m[1] += cb * cr; m[2] += cr * cr;
      [dy, B2.s[i] - 128, R2.s[i] - 128].forEach((v, q) => { rhs[q][0] += v * cb; rhs[q][1] += v * cr; });
    }
    const det = m[0] * m[2] - m[1] * m[1];
    if (!(det > 1e-6 * m[0] * m[2]) || !det) throw new Error('the source has too little colour for a matrix');
    const N = rhs.map(([p, q]) => [(p * m[2] - q * m[1]) / det, (q * m[0] - p * m[1]) / det]);
    // (what it does to pure R, G and B, back from Y, Cb, Cr of full-range BT.601)
    const col = [[0.299, -0.168736, 0.5], [0.587, -0.331264, -0.418688], [0.114, 0.5, -0.081312]].map(([y, cb, cr]) => {
      const y2 = y + N[0][0] * cb + N[0][1] * cr, b2 = N[1][0] * cb + N[1][1] * cr, r2 = N[2][0] * cb + N[2][1] * cr;
      return [y2 + 1.402 * r2, y2 - 0.344136 * b2 - 0.714136 * r2, y2 + 1.772 * b2];
    });
    return { matrix: [0, 1, 2].map((r) => col.map((c) => round(c[r] * 128, 1))) };
  },
  // Resize (A-IMGPIPE-2): the taps next and outer, and the start, that bring the source's luma nearest to the result's,
  // over the result's middle
  resize: (a, b) => {
    const [S] = a, [T] = b, ax = S.w / T.w, ay = S.h / T.h, n = Math.min(96, T.w >> 1, T.h >> 1), x1 = (T.w - n) >> 1, y1 = (T.h - n) >> 1;
    if (ax < 1 || Math.abs(ax / ay - 1) > 0.02) throw new Error(`${S.w} x ${S.h} to ${T.w} x ${T.h}: not a Resize`);
    let best = null;
    for (const start of [0, 0.5]) {
      const sums = [], want = [];
      for (let y = y1; y < y1 + n; y++) for (let x = x1; x < x1 + n; x++) {
        const sx = start * (ax - 1) + x * ax, sy = start * (ay - 1) + y * ay, xi = Math.floor(sx), yi = Math.floor(sy), fx = sx - xi, fy = sy - yi;
        const four = [tapSums(S, xi, yi), tapSums(S, xi + 1, yi), tapSums(S, xi, yi + 1), tapSums(S, xi + 1, yi + 1)], w = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
        sums.push(four[0].map((_, k) => four.reduce((v, f, i) => v + f[k] * w[i], 0)));
        want.push(T.s[y * T.w + x]);
      }
      for (let next = 0; next <= 44; next++) for (let outer = -12; outer <= 26; outer++) {
        const c = [128 - 2 * next - 2 * outer, next, outer].map((v) => v / 128), by = c.flatMap((p) => c.map((q) => p * q));
        let e = 0;
        for (let i = 0; i < want.length; i++) { let v = 0; for (let k = 0; k < 9; k++) v += sums[i][k] * by[k]; const d = v - want[i]; e += d * d; if (best && e > best.e) break; }
        if (!best || e < best.e) best = { e, taps: [outer, next, 128 - 2 * next - 2 * outer, next, outer], start: start ? 'centred' : 'first pixel on first pixel' };
      }
    }
    return { scale: round(ax), taps: best.taps, start: best.start, rms: round(Math.sqrt(best.e / n / n)) };
  },
};
// Annex K.3's four tables by how many codes each length has
const K3 = { '0,0': [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], '0,1': [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], '1,0': [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], '1,1': [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119] };
// what a file's coding says (A-IMGPIPE-11, -13, A-JPEGDHT-1)
export function codingOf(b) {
  const parts = jpegSegments(b), of = (m) => parts.filter((s) => s.marker === m).map((s) => b.subarray(s.at + 4, s.at + 2 + s.length));
  const own = new Map(), quant = [];
  for (const d of of(0xC4)) for (let i = 0; i < d.length;) { const n = [...d.subarray(i + 1, i + 17)]; own.set(`${d[i] >> 4},${d[i] & 15}`, n); i += 17 + n.reduce((x, v) => x + v, 0); }
  for (const d of of(0xDB)) for (let i = 0; i < d.length;) { const wide = d[i] >> 4, n = 64 << wide; quant.push(Array.from({ length: 64 }, (_, k) => (wide ? d[i + 1 + 2 * k] << 8 | d[i + 2 + 2 * k] : d[i + 1 + k]))); i += 1 + n; }
  return { restart: of(0xDD).some((d) => d[0] << 8 | d[1]), standard: Object.entries(K3).every(([k, v]) => own.get(k)?.join() === v.join()), zeros: quant.flat().filter((v) => !v).length, smallest: Math.min(...quant.flat()) };
}
// a picture with colours, a ramp and edges, 4:2:2, as the planes of a decoded one
function subject(w = 256, h = 192) {
  const y = new Uint8Array(w * h), cb = new Uint8Array(w * h / 2), cr = new Uint8Array(w * h / 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    y[j * w + i] = 60 + ((i * 7 + j * 3) % 90) + ((i >> 3) + (j >> 4) & 1 ? 40 : 0);
    if (!(i & 1)) { cb[(j * w + i) >> 1] = 128 + Math.round(38 * Math.sin(i / 19)); cr[(j * w + i) >> 1] = 128 + Math.round(38 * Math.cos(j / 23)); }
  }
  return [{ w, h, s: y }, { w: w / 2, h, s: cb }, { w: w / 2, h, s: cr }];
}
const saturated = ([Y, B, R], M) => {
  const { yb, yr, bb, br, rb, rr } = chromaMatrix(M), out = [Y, B, R].map((p) => ({ ...p, s: new Uint8Array(p.s.length) }));
  for (let i = 0; i < B.s.length; i++) {
    const cb = B.s[i] - 128, cr = R.s[i] - 128, ky = Y.h / B.h, j0 = ky * (i / B.w | 0) * Y.w + 2 * (i % B.w);
    for (const j of ky === 2 ? [j0, j0 + 1, j0 + Y.w, j0 + Y.w + 1] : [j0, j0 + 1]) out[0].s[j] = Math.round(Y.s[j] + yb * cb + yr * cr);
    out[1].s[i] = Math.round(128 + bb * cb + br * cr); out[2].s[i] = Math.round(128 + rb * cb + rr * cr);
  }
  return out;
};
export function editUnits() {
  const t = tester(), { ok } = t, a = subject(), flat = (cb, cr) => [a[0], { ...a[1], s: a[1].s.map(() => cb) }, { ...a[2], s: a[2].s.map(() => cr) }];
  const sepia = EDITS.mono(a, flat(117, 141)), plain = EDITS.mono(a, a);
  ok(sepia.cb.lo === 117 && sepia.cb.hi === 117 && sepia.cr.mean === 141 && sepia.luma.max === 0 && plain.cb.hi > plain.cb.lo, `mono: Sepia's 117 and 141, (control) the source's own chroma is no constant: ${JSON.stringify([sepia, plain])}`);
  const M = [100, 20, 8, 10, 110, 8, 10, 20, 98], sat = EDITS.saturation(a, saturated(a, M)).matrix.flat(), one = EDITS.saturation(a, a).matrix.flat();
  ok(sat.every((v, i) => near(v, M[i], 1.5)) && one.every((v, i) => near(v, i % 4 ? 0 : 128, 0.1)), `saturation: the matrix ${M} as ${sat}; (control) no edit: ${one}`);
  const low = a.map((p, k) => (k ? { ...p, h: p.h / 2, s: p.s.filter((_, i) => !((i / p.w | 0) & 1)) } : p)), at420 = EDITS.saturation(low, saturated(low, M)).matrix.flat();
  ok(at420.every((v, i) => near(v, M[i], 1.5)), `saturation, 4:2:0: ${at420}`);
  const curve = EDITS.tone(a, [{ ...a[0], s: a[0].s.map((v) => v + (255 - v >> 3)) }, a[1], a[2]]).curve, local = EDITS.tone(a, [{ ...a[0], s: a[0].s.map((v, i) => v + ((i / 256 | 0) < 96 ? 20 : 0)) }, a[1], a[2]]).curve;
  ok(curve.length > 50 && curve.every(([v, r, s]) => r === v + (255 - v >> 3) && s === 0) && local.some(([, , s]) => s > 8), `tone: one curve has no spread, (control) an edit by place has: ${JSON.stringify([curve[0], local[0]])}`);
  // (the lab's own filter and map, 256 x 192 to 160 x 120; the start at the first pixel)
  const taps = [70, 22, 7], cut = [160, 120], [Y, B, R] = a, f = (p) => prefilter(prefilter(p.s, p.w, p.h, taps, true), p.w, p.h, taps, false);
  const rows = resample(f(Y), f(B), f(R), Y.w, B.w, { dw: cut[0], dh: cut[1], ax: 4096 * 1.6, ay: 4096 * 1.6, x0: 0, y0: 0, bytes: 2 * cut[0] }), small = [{ w: 160, h: 120, s: rows.filter((_, i) => !(i & 1)) }];
  const r = EDITS.resize(a, small);
  ok(near(r.taps[2], 70, 2) && near(r.taps[1], 22, 1) && near(r.taps[0], 7, 1) && r.start.startsWith('first') && r.rms < 1, `resize: the taps 7 22 70 22 7: ${JSON.stringify(r)}`);
  let why = '';
  try { EDITS.mono(a, small); } catch (e) { why = e.message; }
  ok(/not this edit/.test(why), `another size is no Black & White: ${why}`);
  // the coding: a file of the lab's own encoder with Annex K's lengths, then with a restart interval and with a 0
  const quant = (v) => [Array(64).fill(v), Array(64).fill(v)], seg = (m, d) => [0xFF, m, d.length + 2 >> 8, d.length + 2 & 255, ...d];
  const file = (q, dri) => Buffer.from([0xFF, 0xD8, ...quant(q).flatMap((v, i) => seg(0xDB, [i, ...v])), ...Object.entries(K3).flatMap(([k, n]) => seg(0xC4, [k.split(',')[0] * 16 + +k.split(',')[1], ...n, ...Array(n.reduce((x, v) => x + v, 0)).fill(0)])), ...(dri ? seg(0xDD, [0, 8]) : []), ...seg(0xDA, [0]), 0xFF, 0xD9]);
  const good = codingOf(file(3)), odd = codingOf(file(0, true));
  ok(good.standard && !good.restart && good.zeros === 0 && good.smallest === 3 && odd.restart && odd.zeros === 128, `the coding: ${JSON.stringify([good, odd])}`);
  ok(!codingOf(Buffer.concat([file(3).subarray(0, 2), file(3).subarray(2 + 2 * 69)])).zeros && !codingOf(Buffer.from(file(3)).fill(1, 145, 146)).standard, '(control) a table of other lengths is not Annex K\'s');
  return t;
}

// --- The viewfinder's text level -----------------------------------------------------------------------------------------
// a white figure drawn over a luma by the compositor at a level of 128, read as brightness (the lab's) or as opacity (the
// colour as it is, its own transmission scaled)
export function figureOver(under, level, as) {
  const white = 0x1F8080FF, word = as === 'opacity' ? ((white & 0xFFFFFF) | Math.round(31 * level / 128) << 24) >>> 0 : evfLevelWord(white, level), out = new Uint32Array(4).fill(0x808000 | under);
  const words = new Uint32Array(256).fill(word), cls = new Uint8Array(256).fill(osdClass(word, 1));
  drawOsdPlane({ read: (_, row) => { row.fill(1); } }, out, 4, { w: 4, h: 1, x0: 0, y0: 0, base: 0, stride: 4, sh: 4096, sv: 4096, uv: 4096 }, words, cls);
  return out[0] & 0xFF;
}
// (the other bodies' percentages, docs/model-survey.md finding 181, as levels of 128)
const LEVELS = [128, ...EVF_LEVELS, ...[88, 83, 80, 74, 70].map((p) => Math.floor(p * 128 / 100))];
export function levelUnits() {
  const t = tester(), { ok } = t, all = LEVELS.map((l) => [l, ...['brightness', 'opacity'].flatMap((as) => [figureOver(255, l, as), figureOver(0, l, as)])]);
  ok(all.every(([, , black, , black2]) => near(black, black2, 5)), `over black the two readings agree within a step of the transmission: ${JSON.stringify(all)}`);
  ok(all.every(([l, white, , white2]) => white2 === 255 && (l === 128 ? white === 255 : white === (255 * l + 64) >> 7)), 'over white brightness turns the figure grey, opacity leaves it white');
  ok(all.filter(([l]) => l <= 101).every(([, white, , white2]) => white2 - white > 50), 'and they are apart at the level of brightness 0 and below');
  return t;
}

// --- A turned picture --------------------------------------------------------------------------------------------------
const COLOURS = [[76, 85, 255], [150, 44, 21], [29, 255, 107], [226, 0, 149], [255, 128, 128], [16, 128, 128]];
// {out, w, h}: 3074 rows (Y Cb Y Cr) of a grey picture with a border one pixel wide, upright stripes of 1 to 4 pixels and an
// L and an F of touching colours, and a flat field
export function testPicture(w = 240, h = 160) {
  const out = new Uint8Array(2 * w * h), px = (x, y) => {
    if (!x || !y || x === w - 1 || y === h - 1) return COLOURS[0];
    if (y > 8 && y < 48 && x > 8 && x < 200) { const n = 1 + ((x - 8) / 48 | 0); return COLOURS[((x / n) | 0) % 4]; }
    if (y > 56 && y < 96 && x > 8 && x < 200) { const n = 1 + ((x - 8) / 48 | 0); return COLOURS[((y / n) | 0) % 4]; }
    const u = (x - 12) >> 2, v = (y - 104) >> 2;
    if (v >= 0 && v < 12 && u >= 0 && u < 8) return COLOURS[u < 2 || v > 9 ? 2 : 3];                       // L
    if (v >= 0 && v < 12 && u >= 12 && u < 20) return COLOURS[u < 14 || v < 2 || v === 5 ? 1 : 0];             // F
    return x > 120 && y > 104 && x < 200 && y < 150 ? COLOURS[3] : [128, 128, 128];
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) { const a = px(x, y), b = px(x + 1, y); out.set([a[0], (a[1] + b[1] + 1) >> 1, b[0], (a[2] + b[2] + 1) >> 1], 2 * (y * w + x)); }
  return { out, w, h };
}
// the quarter turn clockwise with a pair's chroma from its 'even' pixel's source pair, its 'odd' one's, or their 'mean'
export function turned({ out, w, h }, how) {
  const t = turn(out, w, h, TURN_CW), chroma = (x, y, c) => out[2 * ((h - 1 - x) * w + (y & ~1)) + c];
  if (how !== 'even') for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x += 2) for (const c of [1, 3]) {
    t.out[2 * (y * t.w + x) + c] = how === 'odd' ? chroma(x + 1, y, c) : (chroma(x, y, c) + chroma(x + 1, y, c) + 1) >> 1;
  }
  return t;
}
export function turnUnits() {
  const t = tester(), { ok } = t, p = testPicture(), [even, odd, mean] = ['even', 'odd', 'mean'].map((k) => turned(p, k)), chroma = (q, x, y) => [1, 3].map((c) => q.out[2 * (y * q.w + (x & ~1)) + c]).join();
  const differ = (a, b, part) => { let n = 0; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x += 2) if (part(x, y) && chroma(a, x, y) !== chroma(b, x, y)) n++; return n; };
  // (the flat field, x 121..199 and y 105..149 of the source, is x 11..54 and y 122..198 of the turned picture)
  const field = (x, y) => x > 13 && x < 52 && y > 124 && y < 196, all = () => true;
  ok(even.w === 160 && even.h === 240 && even.out[2 * (100 * 160 + 40)] === p.out[2 * ((160 - 1 - 40) * 240 + 100)], 'a quarter turn clockwise, by the pipeline\'s own function');
  ok([odd, mean].every((q) => differ(even, q, field) === 0) && differ(even, odd, all) > 500 && differ(even, mean, all) > 500 && differ(odd, mean, all) > 500, `the three agree on the flat field and differ at the edges: ${[differ(even, odd, all), differ(even, mean, all), differ(odd, mean, all)]}`);
  ok([odd, mean].every((q) => q.out.every((v, i) => (i & 1) || v === even.out[i])), 'the luma is the same in all three');
  return t;
}
const ppm = ({ out, w, h }) => {
  const b = Buffer.alloc(3 * w * h), c8 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < w * h; i++) { const Y = out[2 * i], q = 2 * (i & ~1), cb = out[q + 1] - 128, cr = out[q + 3] - 128; b.set([c8(Y + 1.402 * cr), c8(Y - 0.344136 * cb - 0.714136 * cr), c8(Y + 1.772 * cb)], 3 * i); }
  return Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), b]);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.on('uncaughtException', (e) => { console.error(`test_ownerfiles.mjs: ${e.message}`); process.exit(1); });
  const [what, ...rest] = process.argv.slice(2), usage = (why) => { console.error(`test_ownerfiles.mjs: ${why}`); process.exit(2); };
  if (what === '--pair') {
    if (rest.length < 2) usage('--pair A.ORF B.ORF [X,Y,W,H]');
    const [a, b] = rest.slice(0, 2).map((f) => rawOf(fs.readFileSync(f)));
    for (const s of pairNumbers(a, b, rest[2]?.split(',').map(Number))) console.log(`${s.site}: ${round(s.mean, 2)} above black, noise variance ${round(s.half)}, ratio ${round(s.ratio, 4)}`);
  } else if (what === '--edit') {
    if (!EDITS[rest[0]] || rest.length !== 3) usage(`--edit ${Object.keys(EDITS).join('|')} SOURCE.JPG RESULT.JPG`);
    const [a, b] = rest.slice(1).map((f) => fs.readFileSync(f));
    console.log(`the result's coding: ${JSON.stringify(codingOf(b))}`);
    console.log(JSON.stringify(EDITS[rest[0]](planesOf(decodeJpeg(a)), planesOf(decodeJpeg(b)))));
  } else if (what === '--levels') {
    console.log('level of 128: a white figure\'s code over white and over black, as brightness (the lab) | as opacity');
    for (const l of LEVELS) console.log(`${l}: ${figureOver(255, l, 'brightness')} ${figureOver(0, l, 'brightness')} | ${figureOver(255, l, 'opacity')} ${figureOver(0, l, 'opacity')}`);
  } else if (what === '--turned') {
    if (rest.length !== 1) usage('--turned DIR');
    fs.mkdirSync(rest[0], { recursive: true });
    const p = testPicture();
    for (const [n, q] of [['picture', p], ...['even', 'odd', 'mean'].map((k) => [`turned-${k}`, turned(p, k)])]) fs.writeFileSync(path.join(rest[0], `${n}.ppm`), ppm(q));
  } else if (what) usage(`${what}: --pair, --edit, --levels, --turned or nothing`);
  else {
    let failed = 0;
    for (const [n, run] of Object.entries({ 'a pair of RAW files': pairUnits, 'a JPEG edit and its source': editUnits, 'the viewfinder\'s text level': levelUnits, 'a turned picture': turnUnits })) { const r = run(); console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); failed += r.bad.length; }
    process.exit(failed ? 1 : 0);
  }
}
