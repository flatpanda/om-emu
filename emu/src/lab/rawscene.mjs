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
//     the place   the picture on the largest rectangle of its shape in the middle of the developed 5184 x 3888, itself
//                 the middle of the frame's 5208 x 3912; each quad of four sites takes the picture's pixel its middle lies
//                 in, and each pixel comes back from the quad its own middle lies in (no filter, no interpolation of the
//                 colours: those are the development's). The rest of the frame is black
// So one frame through both is the renderer's picture but for the 12 bits: with a clip level of 4000 a luma below 16 is
// up to 5 off (X, a ramp of all levels at 1600 x 1200).
import { packRow, unpackRow, RAW_MAX, WB_ONE } from '../dev/imgraw.mjs';

const GAMMA = 2.2, FINE = 16;
const clip = (v) => (v < 0 ? 0 : v > 255 ? 255 : v), byte = (v) => clip(Math.round(v));
const LIGHT = Float64Array.from({ length: 255 * FINE + 1 }, (_, i) => (i / (255 * FINE)) ** GAMMA);
const light = (v) => LIGHT[(clip(v) * FINE + 0.5) | 0];
const shown = (v) => 255 * (v <= 0 ? 0 : v >= 1 ? 1 : v) ** (1 / GAMMA);

// where a w x h picture lies in the frame G (rawframe.mjs geometry): its first quad and its size in quads
export function placeOf(G, w, h) {
  const [cw, ch] = G.crop, qw = Math.floor(Math.min(cw, ch * w / h) / 2), qh = Math.floor(Math.min(ch, cw * h / w) / 2);
  if (qw < w || qh < h) throw new RangeError(`S-RAWSCENE: a picture of ${w} x ${h} on ${qw} x ${qh} quads of the frame`);
  return { qx: (G.width - 2 * qw) >> 2, qy: (G.height - 2 * qh) >> 2, qw, qh };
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
// around it
function placed(G, w, h, black, row_of) {
  const { qx, qy, qw, qh } = placeOf(G, w, h), bytes = G.stride / 10 * 16, out = new Uint8Array(bytes * G.height);
  const from = Uint16Array.from({ length: qw }, (_, q) => Math.floor((q + 0.5) * w / qw)), row = new Uint16Array(G.stride).fill(black, 0, G.width);
  packRow(row, out);
  for (let y = 1; y < G.height; y++) out.copyWithin(y * bytes, 0, bytes);
  const site = [0, 1, 2, 3].map(() => new Uint16Array(w));
  for (let q = 0, done = -1; q < qh; q++) {
    const p = Math.floor((q + 0.5) * h / qh), at = 2 * (qy + q) * bytes;
    if (p === done) { out.copyWithin(at, at - 2 * bytes, at); continue; }
    done = p;
    row_of(p, site);
    for (let k = 0; k < 2; k++) {
      for (let c = 0; c < qw; c++) { row[2 * (qx + c)] = site[2 * k][from[c]]; row[2 * (qx + c) + 1] = site[2 * k + 1][from[c]]; }
      packRow(row, out, at + k * bytes);
    }
  }
  return out;
}

// the frame [w, h, rows of Y Cb Y Cr] as the packed Bayer frame of G, by levels {black, white, wb} (sitesOf)
export function sceneRaw([w, h, rows], G, levels) {
  const sites = sitesOf(levels);
  return placed(G, w, h, levels.black, (p, site) => sites(rows[p], w, site));
}
// The mean of n such frames, rounded a half up (A-NDSUM-1, src/lab/dspeng.mjs), as one packed Bayer frame of G: frame(k)
// is the k-th, asked for once and in order, so that only one is held
export function meanRaw(n, frame, G, levels) {
  const sites = sitesOf(levels);
  let size = null, sum = null, one = null;
  for (let k = 0; k < n; k++) {
    const [w, h, rows] = frame(k);
    if (!size) { size = [w, h]; sum = [0, 1, 2, 3].map(() => new Uint32Array(w * h)); one = [0, 1, 2, 3].map(() => new Uint16Array(w)); }
    if (w !== size[0] || h !== size[1]) throw new RangeError(`S-NDSUM: the frame ${k} is ${w} x ${h}, the first ${size.join(' x ')}`);
    for (let y = 0; y < h; y++) {
      sites(rows[y], w, one);
      for (let s = 0; s < 4; s++) { const to = sum[s], from = one[s]; for (let x = 0, at = y * w; x < w; x++, at++) to[at] += from[x]; }
    }
  }
  const [w, h] = size, half = n >> 1;
  return placed(G, w, h, levels.black, (p, site) => {
    for (let s = 0; s < 4; s++) { const from = sum[s], to = site[s]; for (let x = 0, at = p * w; x < w; x++, at++) to[x] = Math.floor((from[at] + half) / n); }
  });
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
