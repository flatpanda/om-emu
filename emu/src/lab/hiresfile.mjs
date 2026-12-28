// The development of a High Res Shot's composed frame (hirescomp.mjs) with all its detail, in the pipeline's place
// (S-JPEGENC; docs/hle-gaps/4.3.md 4.3.102): the lab's own arithmetic, no firmware evidence. A row at a time, as a
// frame has 81 million pixels: the levels and gains of rawscene.mjs A-RAWSCENE-1 turned round, each site brought to the
// picture's scale (gamma 1/2.2); green at the red and blue sites from the two green ones beside or above and below,
// along whichever way the green round the site changes less; red and blue by their difference from green, the mean of
// the nearest sites' of their colour; for a file smaller than the frame the mean over the area of each of its pixels;
// full-range BT.601, one Cb and Cr for two pixels.
import { WB_ONE } from '../dev/imgraw.mjs';
import { packing } from '../dev/ciccodec.mjs';
import { shown } from './rawscene.mjs';
import { jpegOfRows } from './jpeg.mjs';

const ONE = 16;                                  // the steps in a level of 0..255 that the rows are kept in
const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : (v + 0.5) | 0);

// The developed part of the composed frame G ({stride, width, height, crop, bits}; the levels in its own values) as
// rows of R, G and B, one after another: next() gives the next row's three planes, good until the next call. line(y): the
// packed row y of the frame
export function developed(line, G, [w, h], { black, white, wb }) {
  const [cw, ch] = G.crop, pw = 2 * Math.floor(Math.min(cw, ch * w / h) / 2), ph = 2 * Math.floor(Math.min(ch, cw * h / w) / 2);
  const x0 = (G.width - pw) >> 2 << 1, y0 = (G.height - ph) >> 2 << 1;
  const curve = wb.map((g) => Int16Array.from({ length: 1 << G.bits }, (_, v) => Math.round(ONE * shown((v - black) * g / WB_ONE / (white - black)))));
  const kept = (n, make) => { const rows = Array.from({ length: n }, () => ({ y: -1, v: new Int16Array(G.width) })); return (y) => { const r = rows[y % n]; if (r.y !== y) { r.y = y; make(y, r.v); } return r.v; }; };
  const raw = new Uint16Array(G.stride), { unpack } = packing(G.bits);
  const site = kept(5, (y, v) => {
    unpack(line(y), raw);
    const a = curve[2 * (y & 1)], b = curve[2 * (y & 1) + 1];
    for (let x = 0; x < G.width; x += 2) { v[x] = a[raw[x]]; v[x + 1] = b[raw[x + 1]]; }
  });
  const from = x0 - 2, to = x0 + pw + 2;                                           // (the rest of the frame is not looked at)
  const green = kept(3, (y, v) => {
    const [t, up, s, down, f] = [-2, -1, 0, 1, 2].map((d) => site(y + d)), k = y & 1;
    for (let x = from; x < to; x += 2) {
      const o = x + k, l = s[o - 1], r = s[o + 1], a = up[o], b = down[o];
      const side = Math.abs(l - r) + Math.abs(a - up[o - 2]) + Math.abs(a - up[o + 2]) + Math.abs(b - down[o - 2]) + Math.abs(b - down[o + 2])
        - Math.abs(a - b) - Math.abs(l - t[o - 1]) - Math.abs(l - f[o - 1]) - Math.abs(r - t[o + 1]) - Math.abs(r - f[o + 1]);
      v[o] = side < 0 ? (l + r) >> 1 : side > 0 ? (a + b) >> 1 : (l + r + a + b) >> 2;
      v[x + 1 - k] = s[x + 1 - k];
    }
  });
  // red less green in the even rows, blue less green in the odd ones, at their sites
  const apart = kept(3, (y, v) => { const g = green(y), s = site(y); for (let o = from + (y & 1); o < to; o += 2) v[o] = s[o] - g[o]; });
  const planes = [0, 1, 2].map(() => new Int16Array(pw));
  let y = y0;
  return { width: pw, height: ph, next() {
    const up = apart(y - 1), own = apart(y), down = apart(y + 1), g = green(y), k = y & 1, [R, V, B] = planes, near = k ? B : R, far = k ? R : B;
    for (let i = 0, x = x0; i < pw; i += 2, x += 2) {
      const o = x + k, n = x + 1 - k, a = i + k, b = i + 1 - k;                    // the row's own site and the green one
      V[a] = g[o]; V[b] = g[n];
      near[a] = g[o] + own[o]; near[b] = g[n] + ((own[n - 1] + own[n + 1]) >> 1);
      far[a] = g[o] + ((up[o - 1] + up[o + 1] + down[o - 1] + down[o + 1]) >> 2); far[b] = g[n] + ((up[n] + down[n]) >> 1);
    }
    y += 1;
    return planes;
  } };
}

// the rows of `source` (developed) as w x h: each pixel the mean over its area
function reduced(source, w, h) {
  const { width: pw, height: ph } = source;
  if (pw === w && ph === h) return source.next;
  const rx = pw / w, ry = ph / h, out = [0, 1, 2].map(() => new Int16Array(w)), sum = [0, 1, 2].map(() => new Float64Array(w)), part = [0, 1, 2].map(() => new Float64Array(w));
  let row = -1, y = 0;
  const load = () => {
    const planes = source.next();
    row += 1;
    for (let c = 0; c < 3; c++) {
      const s = planes[c], d = part[c];
      for (let x = 0; x < w; x++) {
        const a = x * rx, b = Math.min(pw, a + rx), i = a | 0;
        let v = s[i] * (Math.min(i + 1, b) - a);
        for (let k = i + 1; k < b; k++) v += s[k] * (Math.min(k + 1, b) - k);
        d[x] = v;
      }
    }
  };
  return () => {
    const a = y * ry, b = Math.min(ph, a + ry), norm = 1 / (rx * (b - a));
    for (const s of sum) s.fill(0);
    for (let k = Math.floor(a); k < b - 1e-9; k++) {
      while (row < k) load();
      const share = Math.min(k + 1, b) - Math.max(k, a);
      for (let c = 0; c < 3; c++) { const s = sum[c], d = part[c]; for (let x = 0; x < w; x++) s[x] += d[x] * share; }
    }
    for (let c = 0; c < 3; c++) for (let x = 0; x < w; x++) out[c][x] = sum[c][x] * norm;
    y += 1;
    return out;
  };
}

// The composed frame's file: {stream: a baseline JPEG of w x h with every coefficient, small: the picture of its
// blocks' means [w / 8, h / 8, rows of Y Cb Y Cr], for the thumbnail}. dht: the Huffman tables' segment (jpeg.mjs
// jpegOfRows)
export function hiresFile(line, G, [w, h], levels, dht = null) {
  const next = reduced(developed(line, G, [w, h], levels), w, h), clip = (v) => (v < 0 ? 0 : v > 255 * ONE ? 255 * ONE : v);
  const { bytes, means: [my, mb, mr], columns, lines } = jpegOfRows([w, h], (Y, Cb, Cr) => {
    const [r, g, b] = next();
    for (let x = 0; x < w; x += 2) {
      let cb = 0, cr = 0;
      for (let k = x; k < x + 2; k++) {
        const o = Math.min(k, w - 1), R = clip(r[o]) / ONE, V = clip(g[o]) / ONE, B = clip(b[o]) / ONE;
        if (k < w) Y[k] = byte(0.299 * R + 0.587 * V + 0.114 * B);
        cb += -0.168736 * R - 0.331264 * V + 0.5 * B; cr += 0.5 * R - 0.418688 * V - 0.081312 * B;
      }
      Cb[x >> 1] = byte(128 + cb / 2); Cr[x >> 1] = byte(128 + cr / 2);
    }
  }, dht);
  const small = [columns, lines, Array.from({ length: lines }, (_, y) => {
    const row = new Uint8Array(2 * columns);
    for (let x = 0; x < columns; x += 2) {
      const c = y * (columns >> 1) + (x >> 1);
      row[2 * x] = my[y * columns + x]; row[2 * x + 2] = my[y * columns + x + 1]; row[2 * x + 1] = mb[c]; row[2 * x + 3] = mr[c];
    }
    return row;
  })];
  return { stream: bytes, small };
}
