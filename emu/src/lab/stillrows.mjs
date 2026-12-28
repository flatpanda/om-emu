// A still's picture row by row at the size of its file, for jpegfull.mjs (--jpeg full; docs/hle-gaps/4.3.md 4.3.113):
// the scene of the capture drawn again at the file's own pixels, a row of tiles at a time (hiresscene.mjs sensorBands),
// so that a 5184 x 3888 picture is never held whole. The lab's own arithmetic, no firmware evidence. Each gives
// next(y, cb, cr) of jpeg.mjs jpegOfRows: the next row's samples, Cb and Cr one for two pixels.
import { sensorBands } from './hiresscene.mjs';
import { mergeFrame, stackFrame } from './scene.mjs';
import { stackWindow, BLOCK } from './focusstack.mjs';

const TILE = 1024, STACK_WIDE = 800;             // (S-FOCUSMERGE's blocks are 8 pixels of a drawing this wide)

// H-JPEGHALF: how many of the file's pixels a side a drawn one takes. 1, which takes seconds a capture; 2 for an HDR merge,
// a focus stack and a picture of a series, one with another capture less than SERIES_S from it; 4 from the series'
// fourth on. A merge's and a stack's own captures, near each other, make no series of it. A picture made of Bayer frames
// (view.picture) is not drawn here. times: the lab times of the captures kept, s. from: the time of the series' first,
// which tells one series from another; null outside one
export const SERIES_S = 1;
export function drawnScale(view, times) {
  if (!view || view.picture) return { scale: 1, series: false, from: null };
  if (view.merge || view.stack) return { scale: 2, series: false, from: null };
  const near = (a, b) => Math.abs(a - b) < SERIES_S, at = [...times].sort((a, b) => a - b), k = at.indexOf(view.t);
  let before = 0;
  while (k - before > 0 && near(at[k - before], at[k - before - 1])) before += 1;
  const series = before > 0 || (k >= 0 && k + 1 < at.length && near(at[k], at[k + 1]));
  return { scale: before >= 3 ? 4 : series ? 2 : 1, series, from: series ? at[k - before] : null };
}

// the size a picture of [w, h] is drawn at for the display: with --jpeg full, whose files are larger than any, 1600 wide
export const drawnSize = (size, full) => (full && size?.[0] > 1600 ? [1600, Math.round(1600 * size[1] / size[0])] : size);

// view: the capture's (play.mjs scene_capture), one scene, an HDR merge's captures or a focus stack's; [w, h] the file's
// size, `full` the width of the live view's frame at its height, whose middle the picture keeps (play.mjs picture_frame).
// scale: drawnScale's; tile: a tile's side in drawn pixels (the test's); one: a stack's first capture alone (the mutant stack-one)
export function sceneRows(view, [w, h], full, { scale = 1, one = false, tile = TILE } = {}) {
  const size = { full, high: h, w, h }, how = { scale, tile: tile * scale };
  let of = view;
  if (view.stack) {
    const block = BLOCK * Math.max(1, Math.round(full / scale / STACK_WIDE));       // (pixels of the drawing)
    of = { ...view, window: stackWindow(view.window) };
    Object.assign(how, { scenes: view.stack.map((v) => v.scene), grid: 2 * scale * block, draw: (W, H, frame, k, window, into) => stackFrame(view.stack, W, H, frame, k, one, { window, into, block })[2] });
  } else if (view.merge) Object.assign(how, { scenes: view.merge.map((v) => v.scene), draw: (W, H, frame, k, window, into) => mergeFrame(view.merge, W, H, frame, k, window, into)[2] });
  const bands = sensorBands(of, size, [0, 0], how);
  let rows = [], at = 0;
  return (Y, Cb, Cr) => {
    if (at === rows.length) { rows = bands.next().value; at = 0; }
    const r = rows[at++];
    for (let x = 0, c = 0, p = 0; x < w; x += 2, c++, p += 4) { Y[x] = r[p]; Cb[c] = r[p + 1]; Y[x + 1] = r[p + 2]; Cr[c] = r[p + 3]; }
  };
}

// which samples of `from` make each of `to`, and their shares: the mean over its area where they get fewer, else the two
// it lies between
function shares(from, to) {
  const k = from / to, first = new Int32Array(to), parts = [];
  for (let i = 0; i < to; i++) {
    if (k <= 1) {
      const p = Math.min(from - 1, Math.max(0, (i + 0.5) * k - 0.5)), a = Math.min(Math.floor(p), Math.max(0, from - 2));
      first[i] = a; parts.push(from > 1 ? [1 - (p - a), p - a] : [1]);
      continue;
    }
    const a = i * k, b = Math.min(from, a + k), list = [];
    first[i] = Math.floor(a);
    for (let j = first[i]; j < b - 1e-9; j++) list.push((Math.min(j + 1, b) - Math.max(j, a)) / (b - a));
    parts.push(list);
  }
  return { first, parts };
}
// a frame [w, h, rows of Y Cb Y Cr] at another size
export function frameRows([fw, fh, rows], [w, h]) {
  const cw = fw >> 1, wide = shares(fw, w), narrow = shares(cw, w + 1 >> 1), down = shares(fh, h), kept = new Map();
  const line = (y) => {                          // the frame's row y at the new width
    let l = kept.get(y);
    if (l) return l;
    const r = rows[y], one = ({ first, parts }, step, o) => Float32Array.from(parts, (p, i) => { let s = 0; for (let j = 0; j < p.length; j++) s += p[j] * r[step * (first[i] + j) + o]; return s; });
    kept.set(y, l = [one(wide, 2, 0), one(narrow, 4, 1), one(narrow, 4, 3)]);
    return l;
  };
  let y = 0;
  return (...to) => {
    const from = down.first[y], part = down.parts[y++];
    for (const k of kept.keys()) if (k < from) kept.delete(k);
    const lines = part.map((_, j) => line(from + j));
    to.forEach((out, c) => {
      for (let x = 0, n = c ? w + 1 >> 1 : w; x < n; x++) { let s = 0.5; for (let j = 0; j < part.length; j++) s += part[j] * lines[j][c][x]; out[x] = s; }
    });
  };
}
