// S-RAWSCENE: a multiple exposure's frames as the camera's Bayer frames, and the picture of their sum (docs/hle-gaps/4.3.md
// 4.3.89). REC adds the frames in RAW (its combine step 0x5054ccb5, multiexp.mjs), natively in the lab with the pipeline
// block's raw programs (src/dev/imgraw.mjs); on the camera the sensor's capture fills the frames' buffers and the
// development makes the picture, and the lab runs neither. So S-SCENE's frame at the capture, at the size the lab records
// (H-PICSIZE), goes into the shot's buffer as the sensor would leave it, and the summed buffer comes back by the same
// steps turned round. In a frame of S-RAWFRAME's geometry and packing (rawframe.mjs, A-RAWFRAME-1):
//   A-RAWSCENE-1 (I)
//     the light   the renderer's R, G and B through its transfer curve (a gamma of 1/2.2) to linear light; a pixel's
//                 value is the black level + light x (white - black), the white REC's clip level of the shot's record,
//                 4095 here: the full scale of 12 bits at every sensitivity stands for the camera's calibrated
//                 saturation levels, which the lab does not have (rec.mjs multi_raw)
//     the colour  the site's value divided by the record's gain for it over 128, which REC's own white-balance step
//                 computed for the shot (H-RECWB; X: 264, 128, 128 and 225 on E143): light that this white balance makes
//                 the renderer's neutral. RGGB, the record's gains in the sites' order (+0 R, +2 and +4 the greens, +6 B)
//     the noise   each photosite's own (A-SCENENOISE-1, scenenoise.mjs): the scene's frame is drawn without noise for this,
//                 and a site's value takes shot noise by its own light, before the white balance, and read noise. A site at
//                 the scene's white is full and takes none; the mean of n frames (A-NDSUM-1) has an nth of the variance, by
//                 the mean's light, and their sum times a gain (A-GNDSUM-1) that of the frames' sum times its square.
//                 A dark frame has the read noise alone
//     the place   the picture on the largest rectangle of its shape in the middle of the developed 5184 x 3888, itself
//                 the middle of the frame's 5208 x 3912; each quad of four sites takes the picture's pixel its middle lies
//                 in, and each pixel comes back from the quad its own middle lies in (no filter, no interpolation of the
//                 colours: those are the development's). The rest of the frame is black
// A High Res Shot's frames on a tripod have the same light, colour and levels, but each site its own pixel of the scene
// (hiresscene.mjs, hiresfile.mjs).
// So one frame through both is the renderer's picture but for the noise and the 12 bits: with a clip level of 4000 a luma
// below 16 is up to 5 off (X, a ramp of all levels at 1600 x 1200, without noise).
import { packRow, unpackRow, RAW_MAX, WB_ONE } from '../dev/imgraw.mjs';
import { NORMAL, WHITE, siteNoise } from './scenenoise.mjs';

// the black level the image library brings a multiple exposure's sources to (0x504843c1, D), on its 14-bit scale; the
// lab's frames have it
export const COMMON_BLACK = 1024;
const GAMMA = 2.2, FINE = 16;
const clip = (v) => (v < 0 ? 0 : v > 255 ? 255 : v), byte = (v) => clip(Math.round(v));
const LIGHT = Float64Array.from({ length: 255 * FINE + 1 }, (_, i) => (i / (255 * FINE)) ** GAMMA);
export const light = (v) => LIGHT[(clip(v) * FINE + 0.5) | 0];
export const shown = (v) => 255 * (v <= 0 ? 0 : v >= 1 ? 1 : v) ** (1 / GAMMA);

// where a w x h picture lies in the frame G (rawframe.mjs geometry): its first quad and its size in quads
export function placeOf(G, w, h) {
  const [cw, ch] = G.crop, qw = Math.floor(Math.min(cw, ch * w / h) / 2), qh = Math.floor(Math.min(ch, cw * h / w) / 2);
  if (qw < w || qh < h) throw new RangeError(`S-RAWSCENE: a picture of ${w} x ${h} on ${qw} x ${qh} quads of the frame`);
  return { qx: (G.width - 2 * qw) >> 2, qy: (G.height - 2 * qh) >> 2, qw, qh };
}

// The photosites' noise, {iso, seed}, for the values of a frame (n: of the mean of so many), or null for none: the
// four sites' deviations at each value, their full values, and the state of the draws (xorshift32, one for two
// neighbours). balanced: the frame's values are light after the white balance, its levels' gains all 1.0 (rec.mjs
// still_raw): the sites' noise is then as the gains WHITE leave it
export function grainOf(noise, { black, white, wb }, n = 1) {
  if (!noise) return null;
  const { shot, read } = siteNoise(noise.iso), range = white - black, gains = noise.balanced ? [WHITE[0], WHITE[1], WHITE[1], WHITE[2]] : [1, 1, 1, 1];
  const table = (g) => Float64Array.from({ length: RAW_MAX + 1 }, (_, v) => range * Math.sqrt((g * shot * Math.max(0, v - black) / range + g * g * read) / n)), of = new Map(gains.map((g) => [g, table(g)]));
  return { sd: gains.map((g) => of.get(g)),
    full: wb.map((g) => Math.min(RAW_MAX, Math.round(black + range * WB_ONE / g))), seed: (noise.seed * 2654435761) | 0 || 1 };
}
const held = (v) => (v < 0 ? 0 : v > RAW_MAX ? RAW_MAX : v);
// ... and on the sum of n frames' light times a gain, gain[p] at the picture's pixel p of the row at hand (gainedRaw):
// the variance of that sum, by its light and n read noises, times the gain's square. Full where each of the frames is
function gainedGrain(noise, { black, white, wb }, n, gain) {
  if (!noise) return null;
  const { shot, read } = siteNoise(noise.iso), range = white - black, G = grainOf(noise, { black, white, wb });
  return { ...G, sums: G.full.map((v) => n * (v - black)), black, gain, of: (v, g) => range * Math.sqrt(g * (shot * Math.max(0, v - black) / range + g * n * read)) };
}
function gainedLine(row, at, one, two, from, s, G) {
  const { black, gain, sums, of } = G;
  let seed = G.seed;
  for (let c = 0, x = at; c < from.length; c++, x += 2) {
    const p = from[c], a = one[p], b = two[p], g = gain[p];
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    row[x] = a >= RAW_MAX || a >= Math.round(black + sums[s] * g) ? a : held(a + of(a, g) * NORMAL[seed & 1023] + 0.5);
    row[x + 1] = b >= RAW_MAX || b >= Math.round(black + sums[s + 1] * g) ? b : held(b + of(b, g) * NORMAL[seed >>> 10 & 1023] + 0.5);
  }
  G.seed = seed;
}
// a line of sites from the column at: the values one and two of its two colours (the sites s and s + 1) by from, each with
// its noise; a full one keeps its value
function grainLine(row, at, one, two, from, s, G) {
  const { [s]: sd1, [s + 1]: sd2 } = G.sd, full1 = G.full[s], full2 = G.full[s + 1];
  let seed = G.seed;
  for (let c = 0, x = at; c < from.length; c++, x += 2) {
    const a = one[from[c]], b = two[from[c]];
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    row[x] = a >= full1 ? a : held(a + sd1[a] * NORMAL[seed & 1023] + 0.5);
    row[x + 1] = b >= full2 ? b : held(b + sd2[b] * NORMAL[seed >>> 10 & 1023] + 0.5);
  }
  G.seed = seed;
}
// ... and on a frame's own row of n sites, in place, the sites s and s + 1 by turns
export function grainRow(row, n, s, G) {
  const { [s]: sd1, [s + 1]: sd2 } = G.sd, full1 = G.full[s], full2 = G.full[s + 1];
  let seed = G.seed;
  for (let x = 0; x < n; x += 2) {
    const a = row[x], b = row[x + 1];
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    if (a < full1) row[x] = held(a + sd1[a] * NORMAL[seed & 1023] + 0.5);
    if (b < full2) row[x + 1] = held(b + sd2[b] * NORMAL[seed >>> 10 & 1023] + 0.5);
  }
  G.seed = seed;
}

// the four sites' values of a row of Y Cb Y Cr, into site; black and white in the frame's 12-bit pixels, wb the sites'
// gains (128: 1.0)
function sitesOf({ black, white, wb }) {
  const scale = wb.map((g) => (white - black) * WB_ONE / g), value = (l, s) => Math.min(RAW_MAX, Math.round(black + l * scale[s]));
  return (r, w, site) => {
    for (let x = 0; x < w; x++) {
      const l = r[2 * x], pair = 4 * (x >> 1), cb = r[pair + 1] - 128, cr = r[pair + 3] - 128, g = light(l - 0.344136 * cb - 0.714136 * cr);
      site[0][x] = value(light(l + 1.402 * cr), 0); site[1][x] = value(g, 1); site[2][x] = value(g, 2); site[3][x] = value(light(l + 1.772 * cb), 3);
    }
  };
}
// the packed Bayer frame of G whose picture part, w x h, has the site values row_of(p, site) writes for its row p; black
// around it. grain: grainOf's or gainedGrain's noise for each site of the picture, or null
function placed(G, w, h, black, row_of, grain = null) {
  const { qx, qy, qw, qh } = placeOf(G, w, h), bytes = G.stride / 10 * 16, out = new Uint8Array(bytes * G.height);
  const from = Uint16Array.from({ length: qw }, (_, q) => Math.floor((q + 0.5) * w / qw)), row = new Uint16Array(G.stride).fill(black, 0, G.width);
  packRow(row, out);
  for (let y = 1; y < G.height; y++) out.copyWithin(y * bytes, 0, bytes);
  const site = [0, 1, 2, 3].map(() => new Uint16Array(w));
  for (let q = 0, done = -1; q < qh; q++) {
    const p = Math.floor((q + 0.5) * h / qh), at = 2 * (qy + q) * bytes;
    if (p === done && !grain) { out.copyWithin(at, at - 2 * bytes, at); continue; }
    if (p !== done) row_of(p, site);
    done = p;
    for (let k = 0; k < 2; k++) {
      const one = site[2 * k], two = site[2 * k + 1];
      if (!grain) for (let c = 0; c < qw; c++) { row[2 * (qx + c)] = one[from[c]]; row[2 * (qx + c) + 1] = two[from[c]]; }
      else (grain.gain ? gainedLine : grainLine)(row, 2 * qx, one, two, from, 2 * k, grain);
      packRow(row, out, at + k * bytes);
    }
  }
  return out;
}

// the frame [w, h, rows of Y Cb Y Cr] as the packed Bayer frame of G, by levels {black, white, wb} (sitesOf). noise:
// {iso, seed} for a frame drawn without (scene.mjs rawView), or null
export function sceneRaw([w, h, rows], G, levels, noise = null) {
  const sites = sitesOf(levels);
  return placed(G, w, h, levels.black, (p, site) => sites(rows[p], w, site), grainOf(noise, levels));
}
// a frame of G with nothing but the black level: a dark frame's (docs/hle-gaps/4.3.md 4.3.108). noise: with the read
// noise (sceneRaw's) by its levels, on the developed part; n: of the mean of so many
export function blackRaw(G, levels, noise = null, n = 1) {
  if (noise) return placed(G, G.crop[0] >> 1, G.crop[1] >> 1, levels.black, (p, site) => { for (const s of site) s.fill(levels.black); }, grainOf(noise, levels, n));
  const { black } = levels, bytes = G.stride / 10 * 16, out = new Uint8Array(bytes * G.height);
  packRow(new Uint16Array(G.stride).fill(black, 0, G.width), out);
  for (let y = 1; y < G.height; y++) out.copyWithin(y * bytes, 0, bytes);
  return out;
}
// the packed frame `data` of G with the light it holds by the levels `from` brought to the levels `to` (sitesOf's), in
// place
export function levelled(data, G, from, to) {
  const bytes = G.stride / 10 * 16, row = new Uint16Array(G.stride), scale = (l, s) => (l.white - l.black) / l.wb[s];
  const T = from.wb.map((_, s) => Uint16Array.from({ length: RAW_MAX + 1 }, (_, v) => Math.max(0, Math.min(RAW_MAX, Math.round(to.black + (v - from.black) * scale(to, s) / scale(from, s))))));
  for (let y = 0; y < G.height; y++) {
    const t0 = T[2 * (y & 1)], t1 = T[2 * (y & 1) + 1];
    unpackRow(data.subarray(y * bytes, (y + 1) * bytes), row);
    for (let x = 0; x < G.width; x += 2) { row[x] = t0[row[x]]; row[x + 1] = t1[row[x + 1]]; }
    packRow(row, data, y * bytes);
  }
  return data;
}
// the sums of n such frames' site values: [the picture's width, its height, the four sites' sums]. frame(k) is the
// k-th, asked for once and in order, so that only one is held
function summed(n, frame, levels, who) {
  const sites = sitesOf(levels);
  let size = null, sum = null, one = null;
  for (let k = 0; k < n; k++) {
    const [w, h, rows] = frame(k);
    if (!size) { size = [w, h]; sum = [0, 1, 2, 3].map(() => new Uint32Array(w * h)); one = [0, 1, 2, 3].map(() => new Uint16Array(w)); }
    if (w !== size[0] || h !== size[1]) throw new RangeError(`${who}: the frame ${k} is ${w} x ${h}, the first ${size.join(' x ')}`);
    for (let y = 0; y < h; y++) {
      sites(rows[y], w, one);
      for (let s = 0; s < 4; s++) { const to = sum[s], from = one[s]; for (let x = 0, at = y * w; x < w; x++, at++) to[at] += from[x]; }
    }
  }
  return [...size, sum];
}
// The mean of n such frames (summed), rounded a half up (A-NDSUM-1, src/lab/dspeng.mjs), as one packed Bayer frame of G.
// noise: one frame's, as sceneRaw's
export function meanRaw(n, frame, G, levels, noise = null) {
  const [w, h, sum] = summed(n, frame, levels, 'S-NDSUM'), half = n >> 1;
  return placed(G, w, h, levels.black, (p, site) => {
    for (let s = 0; s < 4; s++) { const from = sum[s], to = site[s]; for (let x = 0, at = p * w; x < w; x++, at++) to[x] = Math.floor((from[at] + half) / n); }
  }, grainOf(noise, levels, n));
}
// The sum of the light of n such frames times gain(x, y) of the frame's pixel, on the frames' black level and cut at
// the full scale (A-GNDSUM-1, src/lab/gndsum.mjs), as one packed Bayer frame of G. One gain for each pixel of the
// picture, that of its middle. noise: one frame's, as sceneRaw's
export function gainedRaw(n, frame, G, levels, gain, noise = null) {
  const [w, h, sum] = summed(n, frame, levels, 'S-GNDSUM'), { qx, qy, qw, qh } = placeOf(G, w, h), { black } = levels;
  const xs = Float64Array.from({ length: w }, (_, x) => 2 * (qx + (x + 0.5) * qw / w) - 0.5), g = new Float64Array(w);
  return placed(G, w, h, black, (p, site) => {
    const y = 2 * (qy + (p + 0.5) * qh / h) - 0.5;
    for (let x = 0; x < w; x++) g[x] = gain(xs[x], y);
    for (let s = 0; s < 4; s++) { const from = sum[s], to = site[s]; for (let x = 0, at = p * w; x < w; x++, at++) to[x] = Math.min(RAW_MAX, Math.round(black + (from[at] - n * black) * g[x])); }
  }, gainedGrain(noise, levels, n, g));
}

// The brightest value of each pixel in packed Bayer frames of one size (A-LIVECOMP-1, src/lab/dspeng.mjs), into the first of
// them: a pair of 12-bit pixels in three bytes, five pairs in 16 bytes (rawframe.mjs A-RAWFRAME-1)
export function brightestRaw([out, ...rest]) {
  if (rest.some((b) => b.length !== out.length)) throw new RangeError(`S-LIVECOMP: frames of ${[out, ...rest].map((b) => b.length).join(', ')} bytes`);
  for (const b of rest) for (let o = 0; o < out.length; o += 16) for (let q = o; q < o + 15; q += 3) {
    const m = out[q + 1], n = b[q + 1], p = out[q] | (m & 0xF) << 8, r = b[q] | (n & 0xF) << 8, s = m >> 4 | out[q + 2] << 4, t = n >> 4 | b[q + 2] << 4;
    if (r <= p && t <= s) continue;
    const u = r > p ? r : p, v = t > s ? t : s;
    out[q] = u; out[q + 1] = u >> 8 | (v & 0xF) << 4; out[q + 2] = v >> 4;
  }
  return out;
}

// the packed Bayer frame `data` of G (its bytes, or a function of a row's number that gives that row's) as a w x h picture
// [w, h, rows of Y Cb Y Cr]
export function rawPicture(data, G, [w, h], { black, white, wb }) {
  const { qx, qy, qw, qh } = placeOf(G, w, h), bytes = G.stride / 10 * 16, two = [0, 1].map(() => new Uint16Array(G.stride));
  const line = typeof data === 'function' ? data : (y) => data.subarray(y * bytes, (y + 1) * bytes);
  const at = Uint16Array.from({ length: w }, (_, x) => 2 * (qx + Math.floor((x + 0.5) * qw / w)));
  const curve = wb.map((g) => Float64Array.from({ length: RAW_MAX + 1 }, (_, v) => (v - black) * g / WB_ONE / (white - black)));
  const rows = Array.from({ length: h }, (_, y) => {
    const top = 2 * (qy + Math.floor((y + 0.5) * qh / h)), row = new Uint8Array(2 * w);
    for (let k = 0; k < 2; k++) unpackRow(line(top + k), two[k]);
    for (let x = 0; x < w; x += 2) {
      let cb = 0, cr = 0;
      for (let p = 0; p < 2; p++) {
        const o = at[x + p], R = shown(curve[0][two[0][o]]), B = shown(curve[3][two[1][o + 1]]), g = shown((curve[1][two[0][o + 1]] + curve[2][two[1][o]]) / 2);
        row[2 * (x + p)] = byte(0.299 * R + 0.587 * g + 0.114 * B);
        cb += -0.168736 * R - 0.331264 * g + 0.5 * B; cr += 0.5 * R - 0.418688 * g - 0.081312 * B;
      }
      row[2 * x + 1] = byte(128 + cb / 2); row[2 * x + 3] = byte(128 + cr / 2);
    }
    return row;
  });
  return [w, h, rows];
}

// a picture at another size (a later view of it): the nearest pixels, the chroma of the pair's first
export function resized([w, h, rows], [dw, dh]) {
  const at = (x) => Math.floor((x + 0.5) * w / dw);
  return [dw, dh, Array.from({ length: dh }, (_, y) => {
    const r = rows[Math.floor((y + 0.5) * h / dh)], row = new Uint8Array(2 * dw);
    for (let x = 0; x < dw; x++) row[2 * x] = r[2 * at(x)];
    for (let x = 0; x < dw; x += 2) { const p = 4 * (at(x) >> 1); row[2 * x + 1] = r[p + 1]; row[2 * x + 3] = r[p + 3]; }
    return row;
  })];
}
