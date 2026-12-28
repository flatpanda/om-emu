// The user's own picture as S-SCENE's scene (scene.mjs, preset 'photo'): its pixels, their digest and how they are
// drawn. The scene object, the session log and a saved session carry only what photoDoc gives, {sha256, w, h} and,
// where the host read a file, the file's own sha256: the pixels stay here, in the lab's memory, and leave it only as
// the picture the lens sees. Like the rest of S-SCENE the harness's own, no firmware evidence. Pure JS.
//   keepPhoto({ w, h, rgb, file_sha256 })  keeps a picture (rgb: 3 bytes a pixel, rows from the top) -> its photoDoc
//   takePhoto(change)    a scene change as the page sends it, its photo's pixels (base64) kept and left out of the result
//   photoDoc(photo)      a photo field checked, without its pixels
//   photoKept(doc)       the kept picture by its digest, else one read from the same file (another decoder's pixels), or null
//   photoOfJpeg(bytes)   a baseline JPEG by the lab's decoder (jpeg.mjs), scaled to PHOTO_MAX
//   drawPhoto(...)       the picture on its layer, into scene.mjs's planes
import { createHash } from '../util/sha256.mjs';
import { base64Bytes } from '../util/bytes.mjs';
import { decodeJpeg } from './jpeg.mjs';

export const PHOTO_MAX = 1600;                   // the longest side: the live view and a picture's file draw at most 810 columns
export const PHOTO_KEPT = 8;                     // pictures kept at once (at most 7.3 MiB each), the oldest dropped first
// A code's linear light is the inverse of the renderer's transfer curve (scene.mjs enc, gamma 1/2.2), not sRGB's own
// curve: at the exposure that puts mid-grey at mid-grey the picture comes out with the codes it went in with
const LINEAR = Float64Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
export const SURROUND = 0.18;                    // round the picture: a mid-grey wall
const kept = new Map();                          // sha256 -> { sha256, w, h, rgb, file_sha256 }, the newest last

const isDict = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const refuse = (why) => { throw new RangeError(`scene: photo ${why}`); };
const HEX64 = /^[0-9a-f]{64}$/;
// the digest of a picture: its size with its bytes, so that two of one colour differ by their shape
const digest = (w, h, rgb) => createHash('sha256').update(new TextEncoder().encode(`${w}x${h}:`)).update(rgb).digest('hex');
const docOf = ({ sha256, w, h, file_sha256 }) => ({ sha256, w, h, ...(file_sha256 ? { file_sha256 } : {}) });

function checked(photo) {
  if (!isDict(photo)) refuse('is an object: {w, h, rgb} or {sha256, w, h}');
  for (const k of Object.keys(photo)) if (!['w', 'h', 'rgb', 'sha256', 'file_sha256'].includes(k)) refuse(`has no field ${JSON.stringify(k)}`);
  for (const k of ['w', 'h']) if (!Number.isInteger(photo[k]) || photo[k] < 1 || photo[k] > PHOTO_MAX) refuse(`${k} ${JSON.stringify(photo[k])}: an integer from 1 to ${PHOTO_MAX}`);
  if (photo.file_sha256 !== undefined && !HEX64.test(photo.file_sha256)) refuse('file_sha256: 64 hex digits');
  return photo;
}
function pixels({ w, h, rgb }) {
  const want = 3 * w * h;                        // (the length before the decode: a text of any size is refused at once)
  const b = rgb instanceof Uint8Array ? rgb : typeof rgb === 'string' && rgb.length === 4 * Math.ceil(want / 3) ? base64Bytes(rgb) : null;
  return b?.length === want ? b : refuse(`rgb: the base64 of ${want} bytes, 3 a pixel of ${w} x ${h}`);
}
export function photoDoc(photo) {
  const { rgb, ...p } = checked(photo);
  if (rgb !== undefined) return docOf({ ...p, sha256: digest(p.w, p.h, pixels(photo)) });
  if (!HEX64.test(p.sha256 ?? '')) refuse('needs its pixels (rgb) or its digest (sha256, 64 hex digits)');
  return docOf(p);
}
export function keepPhoto(photo) {
  const { w, h, file_sha256 } = checked(photo), rgb = pixels(photo), p = { sha256: digest(w, h, rgb), w, h, rgb, file_sha256 };
  kept.delete(p.sha256);
  kept.set(p.sha256, p);
  if (kept.size > PHOTO_KEPT) kept.delete(kept.keys().next().value);
  return docOf(p);
}
export function takePhoto(change) {
  return isDict(change) && isDict(change.photo) && change.photo.rgb !== undefined ? { ...change, photo: keepPhoto(change.photo) } : change;
}
export function photoKept(doc) {
  return kept.get(doc.sha256) ?? (doc.file_sha256 ? [...kept.values()].findLast((p) => p.file_sha256 === doc.file_sha256) : undefined) ?? null;
}
export const dropPhotos = () => kept.clear();    // (a test's: a process that never had them)

// In place of a picture this process does not have (a replay of a log, which holds only the digest): a card of its
// shape, a lighter grey than the wall with a dark border and diagonals
const cards = new Map();
function missingCard(w, h) {
  const k = 200 / Math.max(w, h), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k)), key = `${cw}x${ch}`;
  if (!cards.has(key)) {
    const rgb = new Uint8Array(3 * cw * ch).fill(150);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const d = x * ch / cw, line = Math.min(x, y, cw - 1 - x, ch - 1 - y) < 3 || Math.abs(d - y) < 2 || Math.abs(ch - 1 - d - y) < 2;
        if (line) rgb.fill(60, 3 * (y * cw + x), 3 * (y * cw + x) + 3);
      }
    }
    if (cards.size >= PHOTO_KEPT) cards.clear();
    cards.set(key, { w: cw, h: ch, rgb });
  }
  return cards.get(key);
}
// What a layer's drawing depends on beside its geometry (scene.mjs renderFrame's key of a layer that stands still):
// the document's shape too, which the grey card and the picture's height on the layer are drawn by
export const photoKey = ({ photo, width_m }) => `${photoKept(photo)?.sha256 ?? 'missing'} ${photo.w}x${photo.h} ${width_m}`;

// How the output pixels of one axis take the texels: for pixel i the first texel, the number, their weights (sum 1) and
// the share of the pixel the picture covers. at(i): the pixel's two edges in texels. The window is the pixel, and no
// narrower than a texel, which makes it linear interpolation where the picture is magnified; past the edge it repeats
// the edge's texel, so that the wall comes in by the covered share alone
function taps(n, texels, at) {
  const first = new Int32Array(n), count = new Int32Array(n), cover = new Float64Array(n), weights = [];
  for (let i = 0; i < n; i++) {
    const [u0, u1] = at(i), share = Math.min(1, Math.max(0, Math.min(u1, texels) - Math.max(u0, 0)) / (u1 - u0));
    const mid = (u0 + u1) / 2, half = Math.max(1, u1 - u0) / 2, a = mid - half, b = mid + half, ws = [];
    cover[i] = share > 1 - 1e-9 ? 1 : share;
    if (share > 0) {
      const lo = Math.floor(a), hi = Math.ceil(b) - 1;
      first[i] = Math.min(texels - 1, Math.max(0, lo));
      for (let k = lo; k <= hi; k++) {
        const j = Math.min(texels - 1, Math.max(0, k)) - first[i], w = (Math.min(b, k + 1) - Math.max(a, k)) / (b - a);
        ws[j] = (ws[j] ?? 0) + w;
      }
    }
    count[i] = ws.length;
    weights.push(ws);
  }
  return { first, count, cover, weights };
}
// The layer's picture over a w x h frame, into planes [r, g, b, opacity] (linear light, opaque everywhere): line[x] is
// the world X (m, on the layer's plane) of column x's left edge, mPerPx a pixel's width, oy the world Y of the frame's
// middle (0, or that of renderFrame's window). The picture is width_m wide with its own aspect, centred
export function drawPhoto(layer, w, h, mPerPx, line, [lr, lg, lb, la], oy = 0) {
  const { photo, width_m } = layer, p = photoKept(photo) ?? missingCard(photo.w, photo.h), { w: tw, h: th, rgb } = p;
  const perM = tw / width_m, perMv = th / (width_m * photo.h / photo.w);
  const tx = taps(w, tw, (x) => { const u = line[x] * perM + tw / 2; return [u, u + mPerPx * perM]; });
  const ty = taps(h, th, (y) => { const v = th / 2 - ((h / 2 - y) * mPerPx + oy) * perMv; return [v, v + mPerPx * perMv]; });
  // the texture's rows drawn across the frame's columns, as many kept as one output row takes
  const depth = Math.max(1, ...ty.count), across = Array.from({ length: depth }, () => new Float64Array(3 * w)), held = new Int32Array(depth).fill(-1);
  const row = (j) => {
    const at = j % depth, out = across[at];
    if (held[at] === j) return out;
    held[at] = j;
    for (let x = 0; x < w; x++) {
      const ws = tx.weights[x], n = tx.count[x];
      let r = 0, g = 0, b = 0;
      for (let k = 0, o = 3 * (j * tw + tx.first[x]); k < n; k++, o += 3) { const m = ws[k]; r += m * LINEAR[rgb[o]]; g += m * LINEAR[rgb[o + 1]]; b += m * LINEAR[rgb[o + 2]]; }
      out[3 * x] = r; out[3 * x + 1] = g; out[3 * x + 2] = b;
    }
    return out;
  };
  la.fill(1, 0, w * h);
  for (const q of [lr, lg, lb]) q.fill(SURROUND, 0, w * h);
  for (let y = 0; y < h; y++) {
    const cy = ty.cover[y];
    if (cy === 0) continue;
    const rows = ty.weights[y].map((m, k) => [m, row(ty.first[y] + k)]);
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const c = cy * tx.cover[x];
      if (c === 0) continue;
      let r = 0, g = 0, b = 0;
      for (const [m, src] of rows) { r += m * src[3 * x]; g += m * src[3 * x + 1]; b += m * src[3 * x + 2]; }
      const wall = (1 - c) * SURROUND;
      lr[i] = c * r + wall; lg[i] = c * g + wall; lb[i] = c * b + wall;
    }
  }
}

// A baseline JPEG as a picture to keep: decoded by the lab's own decoder, which refuses what it does not decode
// (jpeg.mjs: a progressive one among them), averaged down to PHOTO_MAX in linear light. The chroma is taken at its own
// sampling, nearest sample, full-range BT.601 (JFIF's). turn: the Exif Orientation (1 to 8) the picture is stored in
export function photoOfJpeg(bytes, turn = 1) {
  const { width, height, components: cs } = decodeJpeg(bytes);
  if (cs.length !== 1 && cs.length !== 3) throw new RangeError(`a JPEG of ${cs.length} components (1 or 3 read)`);
  const k = Math.min(1, PHOTO_MAX / Math.max(width, height)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
  const hmax = Math.max(...cs.map((c) => c.h)), vmax = Math.max(...cs.map((c) => c.v)), sum = new Float64Array(3 * w * h), n = new Uint32Array(w * h);
  const u8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const cols = cs.map((c) => Int32Array.from({ length: width }, (_, x) => Math.min(c.width - 1, Math.floor(x * c.h / hmax))));
  for (let y = 0; y < height; y++) {
    const oy = Math.min(h - 1, Math.floor(y * h / height)) * w, at = cs.map((c) => Math.min(c.height - 1, Math.floor(y * c.v / vmax)) * c.width);
    for (let x = 0; x < width; x++) {
      const i = oy + Math.min(w - 1, Math.floor(x * w / width)), Y = cs[0].samples[at[0] + cols[0][x]];
      let r = Y, g = Y, b = Y;
      if (cs.length === 3) {
        const cb = cs[1].samples[at[1] + cols[1][x]] - 128, cr = cs[2].samples[at[2] + cols[2][x]] - 128;
        r = u8(Y + 1.402 * cr); g = u8(Y - 0.344136 * cb - 0.714136 * cr); b = u8(Y + 1.772 * cb);
      }
      sum[3 * i] += LINEAR[u8(r)]; sum[3 * i + 1] += LINEAR[u8(g)]; sum[3 * i + 2] += LINEAR[u8(b)]; n[i]++;
    }
  }
  // Exif's orientations: 5 to 8 swap the sides; from says which stored pixel the shown (x, y) is
  const swap = turn >= 5, W = swap ? h : w, H = swap ? w : h, rgb = new Uint8Array(3 * W * H);
  const from = [null, (x, y) => [x, y], (x, y) => [w - 1 - x, y], (x, y) => [w - 1 - x, h - 1 - y], (x, y) => [x, h - 1 - y],
    (x, y) => [y, x], (x, y) => [y, h - 1 - x], (x, y) => [w - 1 - y, h - 1 - x], (x, y) => [w - 1 - y, x]][turn];
  if (!from) throw new RangeError(`an Exif orientation ${turn}: 1 to 8`);
  for (let y = 0, o = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [sx, sy] = from(x, y), i = sy * w + sx;
      for (let c = 0; c < 3; c++) rgb[o++] = Math.round(255 * (sum[3 * i + c] / n[i]) ** (1 / 2.2));
    }
  }
  return { w: W, h: H, rgb };
}
