// The picture S-PLAYVIEW and S-PLAYSEQ's histogram show in playback without the native play module (control camapp 1;
// docs/hle-gaps/4.8.md 4.8.53): the file the DCF database names, read back from the card and decoded, whoever put it
// there. A picture the lab took in the session is its file too: its 8 x 8 blocks are their means (jpeg.mjs jpegOfFrame),
// so S-SCENE's frame, shown for it before, was sharper than what E143's native module decodes from the same file (X).
//   the turn      E143's native module turns a picture by its Orientation less the camera's own at that time, as the
//                 file of a shot taken then would have it (X, 4 orientations at 4 attitudes, PER_ROTATE's getter), and
//                 only with setting 89, MODE_ORIENTATION_ROTATE_ONOFF, at 1, its default (X); a file with another
//                 Orientation (0, 2, 4, 5, 7, 9) it does not show at all (X: ID_ST_NO_PICTURE)
//   the chroma    a pixel pair takes its Cb and Cr from the file's samples over its even pixel, turned too (I, as
//                 src/dev/imgpipe.mjs A-IMGPIPE-16); an odd width's last column is left out, as E143's requests do
//                 (4.8.43)
// Pure JS. A frame is [w, h, rows of YC 4:2:2] as the live-view bank's: Y Cb Y Cr.
import { decodeJpeg } from './jpeg.mjs';
import { cardFile, openCardFs, cardDevice, CardFsError } from './cardfs.mjs';
import { MovieError, readMovie } from './playmovie.mjs';
import { drawnSize } from './stillrows.mjs';

// the quarter turns clockwise that show a picture of an Orientation upright (CP-3451; the native module's, X)
export const QUARTERS = new Map([[1, 0], [6, 1], [3, 2], [8, 3]]);
const ORIENTATION = 0x112, SHORT = 3, MOVIE = 4;                                     // (MOVIE: the DCF kind of a .MOV)

// The Orientation of a JPEG's Exif header (its first Exif APP1, wherever it is before the scan; IFD0), or 1 for a file
// without the header or the tag
export const exifOrientation = (b) => { const x = exifOf(b), at = x && x.entry(x.ifd0, ORIENTATION, SHORT); return at ? x.u16(at + 8) : 1; };
// The exposure in the Exif IFD of the same header, as still information: { time, f_number: [numerator, denominator], bias:
// the same, signed, iso }, each null where the file has none (no tag, another type, a denominator, time, f-number or ISO of 0)
const EXIF_IFD = 0x8769, LONG = 4, RATIONAL = 5, SRATIONAL = 10, TIME = 0x829a, F_NUMBER = 0x829d, BIAS = 0x9204, ISO = 0x8827;
export function exifExposure(b) {
  const x = exifOf(b), sub = x && x.entry(x.ifd0, EXIF_IFD, LONG), none = { time: null, f_number: null, bias: null, iso: null };
  if (!sub) return none;
  const ifd = x.base + x.u32(sub + 8), iso = x.entry(ifd, ISO, SHORT);
  const pair = (tag, type) => { const at = x.entry(ifd, tag, type), v = at ? x.base + x.u32(at + 8) : 0; return v ? [x.u32(v), x.u32(v + 4)] : [0, 0]; };
  const above = (p) => (p[0] && p[1] ? p : null), bias = pair(BIAS, SRATIONAL);
  return { time: above(pair(TIME, RATIONAL)), f_number: above(pair(F_NUMBER, RATIONAL)), bias: bias[1] ? bias.map((v) => v | 0) : null, iso: (iso && x.u16(iso + 8)) || null };
}
// The header: { base: the TIFF header's place, ifd0, u16, u32: numbers in its byte order, 0 past its end, entry(ifd, tag,
// type): the place of a tag's entry of that type, or 0 }; null for a file without one
function exifOf(b) {
  for (let at = 2; at + 4 <= b.length && b[at] === 0xff && b[at + 1] !== 0xda;) {
    if (b[at + 1] === 0xff) { at += 1; continue; }                                 // T.81 B.1.1.2: a fill byte before the marker
    const end = Math.min(b.length, at + 2 + (b[at + 2] << 8 | b[at + 3])), t = at + 10;
    if (end < at + 4) return null;
    if (b[at + 1] === 0xe1 && String.fromCharCode(...b.subarray(at + 4, t)) === 'Exif\0\0') {
      const le = b[t] === 0x49, u16 = (o) => (o + 2 > end ? 0 : le ? b[o] | b[o + 1] << 8 : b[o] << 8 | b[o + 1]);
      const u32 = (o) => (le ? u16(o) + u16(o + 2) * 65536 : u16(o) * 65536 + u16(o + 2));
      const entry = (ifd, tag, type) => {
        for (let k = 0, n = u16(ifd); k < n && ifd + 14 + 12 * k <= end; k++) { const e = ifd + 2 + 12 * k; if (u16(e) === tag && u16(e + 2) === type) return e; }
        return 0;
      };
      return { base: t, ifd0: t + u32(t + 4), u16, u32, entry };
    }
    at = end;
  }
  return null;
}

// A decoded JPEG (jpeg.mjs decodeJpeg) as a frame; RangeError for one of other than 1 or 3 components
export function jpegFrame({ width, height: h, components: [Y, Cb, Cr], components }) {
  const w = width & ~1;
  if (components.length !== 1 && components.length !== 3) throw new RangeError(`${components.length} components, not 1 or 3`);
  if (!w) throw new RangeError(`${width} pixel wide`);
  const col = (c, step) => Int32Array.from({ length: w / step }, (_, i) => Math.floor(step * i * c.width / width));
  const ys = col(Y, 1), cs = Cb && col(Cb, 2), rs = Cr && col(Cr, 2), row = (c, y) => Math.floor(y * c.height / h) * c.width;
  return [w, h, Array.from({ length: h }, (_, y) => {
    const out = new Uint8Array(2 * w).fill(128), oy = row(Y, y);
    for (let x = 0; x < w; x++) out[2 * x] = Y.samples[oy + ys[x]];
    if (Cb) {
      const ob = row(Cb, y), or = row(Cr, y);
      for (let i = 0; i < cs.length; i++) { out[4 * i + 1] = Cb.samples[ob + cs[i]]; out[4 * i + 3] = Cr.samples[or + rs[i]]; }
    }
    return out;
  })];
}

// A frame turned q quarters clockwise; a quarter turn's odd last row is left out (its width is whole pairs)
export function turnFrame(frame, q) {
  const [w, h0, rows] = frame, h = q & 1 ? h0 & ~1 : h0;
  if (!q) return frame;
  const [tw, th] = q & 1 ? [h, w] : [w, h];
  const from = q === 1 ? (x, y) => [y, h - 1 - x] : q === 2 ? (x, y) => [w - 1 - x, h - 1 - y] : (x, y) => [w - 1 - y, x];
  return [tw, th, Array.from({ length: th }, (_, y) => {
    const out = new Uint8Array(2 * tw);
    for (let x = 0; x < tw; x++) {
      const [sx, sy] = from(x, y), r = rows[sy];
      out[2 * x] = r[2 * sx];
      if (!(x & 1)) { const p = 2 * (sx & ~1); out[2 * x + 1] = r[p + 1]; out[2 * x + 3] = r[p + 3]; }
    }
    return out;
  })];
}

// A frame at another size, its samples the nearest, a pair's Cb and Cr its even pixel's
export function scaleFrame([w, h, rows], fw, fh) {
  const from = Array.from({ length: fw }, (_, x) => Math.min(w - 1, Math.floor((x + 0.5) * w / fw)));
  return [fw, fh, Array.from({ length: fh }, (_, y) => {
    const r = rows[Math.min(h - 1, Math.floor((y + 0.5) * h / fh))], out = new Uint8Array(2 * fw);
    for (let x = 0; x < fw; x++) { out[2 * x] = r[2 * from[x]]; out[2 * x + 1] = r[2 * (from[x & ~1] & ~1) + 1 + 2 * (x & 1)]; }
    return out;
  })];
}
// the size of a w x h picture in a cell of the display (its width even), pixel: a display pixel's width by its height
export function cellSize([w, h], [cw, ch], pixel = 1) {
  const k = Math.min(cw * pixel / w, ch / h);
  return [Math.max(2, 2 * Math.round(w * k / pixel / 2)), Math.max(1, Math.round(h * k))];
}
// a file's bytes as a number, with their length (FNV-1a): what tells the cells' files apart without keeping them
function print(b) {
  let n = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) n = Math.imul(n ^ b[i], 0x01000193);
  return `${b.length} ${n >>> 0}`;
}

const same = (a, b) => { if (a === b) return true; if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

// the path of img's file from the card's root, or null
const pathOf = (img) => (img.path ?? img.file?.path)?.replace(/^[A-Z]:/i, '').replaceAll('\\', '/').replace(/^\//, '') ?? null;

export class PlayPictures {
  // decodes: the files decoded so far; kept: the last one, decoded once while its bytes on the card stay the same;
  // cells: the index view's and the calendar's small frames by path (cell), until the play service ends. Each of them has
  // the card and its version (sdcard.mjs) its file's bytes were read or compared at: at the same version the bytes are
  // the same, and a movie of some 100 MB is not read again to learn it
  constructor(session) { this.s = session; this.kept = null; this.reel = null; this.last = null; this.decodes = 0; this.cells = new Map(); }
  // a file's bytes, or null without a card's file system
  read(path) { const card = this.s.storage?.card; return card ? cardFile(card, path) : null; }
  // what tells whether a file read before is still the card's: { card, version }, card null where the lab has none
  now() { const card = this.s.storage?.card ?? null; return { card, version: card?.version }; }
  current(held) { const { card, version } = this.now(); return card !== null && held?.card === card && held.version === version; }
  // the file of img: { path, bytes } or { path, why }
  bytes(img) {
    const path = pathOf(img);
    const held = [this.last, this.reel, this.kept].find((f) => f && f.path === path && this.current(f));
    if (held) return { path, bytes: held.bytes };
    let bytes;
    try { bytes = path && this.read(path); } catch (e) { if (!(e instanceof CardFsError)) throw e; return { path, why: e.message }; }
    if (!bytes) return { path, why: 'no file on a card the lab reads' };
    this.last = { ...this.now(), path, bytes };
    return { path, bytes };
  }
  // whether the card in the slot of img's drive has its file, by the card's own sectors and in no lab time; null where
  // there is no card to read
  on_card(img) {
    const card = this.s.storage?.card_of(img.drive), path = pathOf(img);
    if (!card?.present || path === null) return null;
    try { return openCardFs(cardDevice(card), { read: true }).head(path) !== null; } catch (e) { if (!(e instanceof CardFsError)) throw e; return null; }
  }
  // the exposure in the file of img (exifExposure), or null without a file
  exposure(img) { const { bytes } = this.bytes(img); return bytes ? exifExposure(bytes) : null; }
  // S-MOVPLAY: a movie's file: { path, bytes, movie (playmovie.mjs readMovie) } or { path, why }
  movie(img) {
    const { path, bytes, why } = this.bytes(img);
    if (why) return { path, why };
    if (this.reel?.path === path && same(this.reel.bytes, bytes)) return Object.assign(this.reel, this.now());
    let r;
    try { r = { ...this.now(), path, bytes, movie: readMovie(bytes) }; } catch (e) { if (!(e instanceof MovieError)) throw e; r = { ...this.now(), path, bytes, why: e.message }; }
    return this.reel = r;
  }
  // the small picture its view shows, the vendor data's first (X on E143: docs/hle-gaps/4.8.md 4.8.46), not turned: its
  // file has no Orientation
  still(img) {
    const { path, movie, why } = this.movie(img);
    if (!movie?.thumb) return { path, why: why ?? 'a movie without the camera\'s small picture in its file' };
    try { return { path, size: movie.size, orientation: null, frame: jpegFrame(decodeJpeg(movie.thumb)) }; } catch (e) { if (!(e instanceof RangeError)) throw e; return { path, why: `its small picture: ${e.message}` }; }
  }
  // the picture img (camapp.mjs shown()) from its file: { path, size: [w, h] of the JPEG, orientation, frame } or
  // { path, why } where there is none to show
  file(img) {
    if (img.kind === MOVIE) return this.still(img);
    const { path, bytes, why } = this.bytes(img);
    if (why) return { path, why };
    if (this.kept?.path === path && same(this.kept.bytes, bytes)) return Object.assign(this.kept, this.now()).picture;
    let picture;
    try {
      const d = decodeJpeg(bytes), orientation = exifOrientation(bytes);
      this.decodes += 1;
      picture = QUARTERS.has(orientation) ? { path, size: [d.width, d.height], orientation, frame: jpegFrame(d) }
        : { path, why: `its Orientation is ${orientation}, and E143's play module shows no picture for one but 1, 3, 6 and 8` };
      // (jpegFrame's 1 pixel wide, on its side: no whole pair of pixels is left of it)
      if (picture.frame && picture.orientation > 3 && d.height < 2) throw new RangeError('1 pixel high, on its side');
    } catch (e) { if (!(e instanceof RangeError)) throw e; picture = { path, why: e.message }; }
    this.kept = { ...this.now(), path, bytes, picture };
    return picture;
  }
  // what is shown for img, turned for a camera whose own shots would have the Orientation `pose` (null: no turning):
  // { path, size, frame, quarters } from its file (quarters: the turns made); for a picture of the session without one
  // the lab decodes (a RAW file, a card with no file system) the frame the lab made for it (view: its S-SCENE capture,
  // false for none), why with it; else { path, why }
  shown(img, view, pose = null) {
    const p = this.file(img);
    if (p.frame) {
      const q = pose === null || p.orientation === null ? 0 : (QUARTERS.get(p.orientation) - (QUARTERS.get(pose) ?? 0) + 4) & 3;
      if (p.turned?.q !== q) p.turned = { q, frame: turnFrame(p.frame, q) };
      return { path: p.path, size: p.size, frame: p.turned.frame, quarters: q };
    }
    return img.release === undefined ? p : { ...p, size: img.size, frame: this.s.picture_frame(view, drawnSize(img.size, this.s.jpeg_full)) };
  }
  // shown's picture in a cell of the display, [cw, ch], as { path, size, frame } or { path, why }: each file decoded once
  // for its cell while the card has the same bytes, however often the page is drawn
  cell(img, view, pose, box, pixel) {
    const form = [pose, box, pixel].join(), had = this.cells.get(pathOf(img));
    if (had?.form === form && this.current(had)) return had.cell;
    const { path, bytes } = this.bytes(img), key = bytes && print(bytes);
    if (key && had?.key === key && had.form === form) { this.last = null; return Object.assign(had, this.now()).cell; }
    let cell;
    if (!bytes && view && img.size) {             // no file: the scene's frame, made at the cell's size
      cell = { path, size: img.size, frame: this.s.picture_frame(view, cellSize(img.size, box, pixel)) };
    } else {
      const { size = img.size, frame, why } = this.shown(img, view, pose);
      cell = frame && (view || !why) ? { path, size, frame: scaleFrame(frame, ...cellSize(frame, box, pixel)) } : { path, size, why };
    }
    if (key) this.cells.set(path, { ...this.now(), key, form, cell });
    this.last = null;                             // (a page's files are not held; the movie's and the picture's shown are)
    return cell;
  }
}
