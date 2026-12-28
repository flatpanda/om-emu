// A picture of the user's own as S-SCENE's scene (src/lab/scenephoto.mjs, scene.mjs's preset 'photo'; emu/README.md
// "The live view"), with a picture of twelve flat patches of known colour (4 x 3, 640 x 480):
//   scenePhotoUnits (firmware-free)
//     the frame: at the fitting focal length and the metered exposure each patch is where the picture has it, its codes
//         within NOISY (controls: the picture mirrored fails; half a stop more light fails); twice the focal length shows the
//         middle, half of it the wall round the picture; a wide and a tall picture fill the frame, their aspect kept; a
//         shrunk checkerboard is its mean light, no pattern; defocus and stopping down change an edge as the chart's
//     the pixels: a page's input loses them for the digest, which depends on shape and content; sizes, lengths and
//         fields refused by name; PHOTO_KEPT pictures kept; a picture the process does not have is the grey card, and is
//         drawn once it is given (the scene's key changes); the same file by another decoder found by its file's digest
//     the files: a JPEG by the lab's decoder with each Exif orientation; the session token; a saved session and
//         session.jsonl name the picture and hold no pixels; play.mjs's option; the pages' side (web/ui.mjs)
//   scenePhotoSession (OM_EMU_MODEL: E143, E118) a scripted session: the token's picture in the live view, on the display
//         where the live view is, each patch's codes within TOL of the picture's own; zoom and focus change it; S2's file
//         on the card has it; the log holds no pixels. On E143 the log played back by bin/play.mjs: with --scene-photo it
//         ends on the same frame, without it says what is missing and ends on another
//   scenePhotoBrowser HOST (E143 and Chrome), HOST play (bin/play.mjs and play.html) or web (index.html): the file input
//         and a drop on the scene panel, the page's canvas with the patches, the menu's entry, another file's drop left to
//         the page; the saved session without pixels, the event log and the page's own list of its inputs too; another lens:
//         the page loads again and the new session has the picture, nothing of it left in the browser's Cache (control:
//         without a Cache the grey card, and the page asks for the file)
//   node emu/test/test_scenephoto.mjs [--units] [--session] [--browser play|web]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as SC from '../src/lab/scene.mjs';
import * as PH from '../src/lab/scenephoto.mjs';
import * as F from '../src/lab/sessionfile.mjs';
import { jpegOfFrame } from '../src/lab/jpeg.mjs';
import { bytesBase64 } from '../src/util/bytes.mjs';
import { notRun } from './testrun.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tester = () => {
  const bad = [], notes = [];
  let checks = 0;
  return { bad, notes, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };

// ---- the picture: 4 x 3 patches of 160 x 160
export const COLS = 4, ROWS = 3, SIDE = 160, W = COLS * SIDE, H = ROWS * SIDE;
export const PATCHES = [[200, 40, 40], [40, 170, 60], [50, 70, 190], [210, 200, 60], [120, 120, 120], [60, 60, 60], [190, 190, 190], [150, 90, 60],
  [60, 160, 170], [160, 70, 150], [90, 120, 60], [30, 30, 30]];
const patchPicture = () => {
  const rgb = new Uint8Array(3 * W * H);
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++) for (const v of PATCHES[Math.floor(y / SIDE) * COLS + Math.floor(x / SIDE)]) rgb[o++] = v;
  return { w: W, h: H, rgb };
};
// the same as a JPEG (patches of whole 16 x 8 blocks: the lab's block-mean encoder loses only the YCbCr rounding)
export const patchJpeg = () => {
  const { rgb } = patchPicture(), clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const rows = Array.from({ length: H }, (_, y) => {
    const row = new Uint8Array(2 * W);
    for (let x = 0; x < W; x++) {
      const [r, g, b] = rgb.subarray(3 * (y * W + x));
      row[2 * x] = clamp(0.299 * r + 0.587 * g + 0.114 * b);
      row[2 * x + 1] = clamp(128 + (x & 1 ? 0.5 * r - 0.418688 * g - 0.081312 * b : -0.168736 * r - 0.331264 * g + 0.5 * b));
    }
    return row;
  });
  return jpegOfFrame([W, H, rows]);
};
const rgbOf = (y, cb, cr) => [y + 1.402 * (cr - 128), y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128), y + 1.772 * (cb - 128)].map((v) => Math.max(0, Math.min(255, v)));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
// the mean RGB of a frame's (YCbCr 4:2:2 rows) pixels round (u, v), fractions of it
const near = ([w, h, rows], u, v, r = 6) => {
  const s = [[], [], []], cx = Math.round(u * w) & ~1, cy = Math.round(v * h);
  for (let y = cy - r; y < cy + r; y++) for (let x = cx - r; x < cx + r; x += 2) [rows[y][2 * x], rows[y][2 * x + 1], rows[y][2 * x + 3]].forEach((q, i) => s[i].push(q));
  return rgbOf(...s.map(mean));
};
const worst = (got, want) => Math.max(...got.map((v, i) => Math.abs(v - want[i])));
const centre = (i) => [(i % COLS + 0.5) / COLS, (Math.floor(i / COLS) + 0.5) / ROWS];
// the largest error of a patch, each at its own place
const patchError = (frame, want = PATCHES) => Math.max(...want.map((p, i) => worst(near(frame, ...centre(i)), p)));

// the frame's codes against the picture's, with the noise of ISO 200 (A-SCENENOISE-1: X, a flat card of code 30 reads
// 29.97 in the mean; with the noise until 2026-12-27 it read 29.1); the light drawn before the noise is exact
const NOISY = 3;
export async function scenePhotoUnits() {
  const t = tester(), { ok } = t;
  PH.dropPhotos();
  const pic = patchPicture(), doc = PH.keepPhoto(pic), base = SC.defaultScene();
  const scene = (change, from = base) => SC.applySceneChange(from, change);
  const render = (sc, w = 720, h = 540) => SC.renderFrame(sc, w, h, 0, 1, 1);
  const fit = scene({ photo: doc, focus_m: 3 });
  // ---- the frame
  ok(fit.preset === 'photo' && fit.layers.length === 1 && J(fit.layers[0].photo) === J(doc) && Math.abs(SC.exposureOf(fit).exposure - 1) < 1e-9, `the scene: ${J(fit.layers)}`);
  const e0 = patchError(render(fit));
  ok(e0 < NOISY, `each patch in its place, its codes within ${e0.toFixed(2)} (${NOISY})`);
  const planes = [0, 1, 2, 3].map(() => new Float32Array(720 * 540));
  PH.drawPhoto(fit.layers[0], 720, 540, fit.layers[0].width_m / 720, Float64Array.from({ length: 720 }, (_, x) => (x - 360) * fit.layers[0].width_m / 720), planes);
  const light = PATCHES.map((_, i) => { const [u, v] = centre(i), at = Math.round(v * 540) * 720 + Math.round(u * 720); return planes.slice(0, 3).map((p) => 255 * p[at] ** (1 / 2.2)); });
  ok(light.every((p, i) => worst(p, PATCHES[i]) < 0.01), `the light drawn is the codes' own: ${J(light[11])}`);
  const mirror = { ...pic, rgb: new Uint8Array(pic.rgb.length) };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mirror.rgb.set(pic.rgb.subarray(3 * (y * W + x), 3 * (y * W + x) + 3), 3 * (y * W + W - 1 - x));
  ok(patchError(render(scene({ photo: PH.keepPhoto(mirror), focus_m: 3 }))) > 40, 'control: the picture mirrored is found out');
  ok(patchError(render(scene({ mode: 'manual', shutter_s: SC.exposureOf(fit).shutter_s * Math.SQRT2 }, fit))) > 15, 'control: half a stop more light is found out');
  // the frame's edges: no wall at the fitting focal length, on the 4:3 frame and the 3:2 one
  const wall = 255 * PH.SURROUND ** (1 / 2.2), corner = (sc, w, h) => near(render(sc, w, h), 0.012, 0.016, 4);
  ok(worst(corner(fit, 720, 540), PATCHES[0]) < 4 && worst(corner(fit, 810, 540), PATCHES[0]) < 4, `the picture reaches the frame's corner: ${corner(fit, 720, 540)}, ${corner(fit, 810, 540)}`);
  const tele = render(scene({ focal_mm: 50 }, fit)), wide = render(scene({ focal_mm: 12.5 }, fit));
  ok(worst(near(tele, 0.05, 0.4), PATCHES[5]) < 3 && worst(near(tele, 0.95, 0.4), PATCHES[6]) < 3, `at twice the focal length the middle fills the frame: ${near(tele, 0.05, 0.4)}`);
  ok(worst(near(wide, 0.1, 0.5), [wall, wall, wall]) < 3 && worst(near(wide, 0.25 + 0.125 / 2, 0.25 + 1 / 12), PATCHES[0]) < 3, `at half of it the wall is round the picture: ${near(wide, 0.1, 0.5)}`);
  ok(J(scene({ photo: doc, focal_mm: 50, focus_m: 3 }).layers) !== J(fit.layers) && patchError(render(scene({ photo: doc, focal_mm: 50, focus_m: 3 }))) < NOISY && patchError(render(scene({ photo_mm: 100, focal_mm: 100 }, fit))) < NOISY,
    'the picture fills the frame at the focal length it is chosen at, or at photo_mm');
  // other shapes: the frame is filled and a square stays a square
  for (const [w, h] of [[1200, 200], [150, 900]]) {
    const rgb = new Uint8Array(3 * w * h).fill(200), sq = 40, cx = w >> 1, cy = h >> 1;
    for (let y = cy - sq; y < cy + sq; y++) for (let x = cx - sq; x < cx + sq; x++) rgb.fill(20, 3 * (y * w + x), 3 * (y * w + x) + 3);
    const f = render(scene({ photo: PH.keepPhoto({ w, h, rgb }), focus_m: 3 })), dark = (x, y) => f[2][y][2 * x] < 100;
    const across = Array.from({ length: 720 }, (_, x) => dark(x, 270)).filter(Boolean).length, down = Array.from({ length: 540 }, (_, y) => dark(360, y)).filter(Boolean).length;
    ok(Math.abs(across - down) <= 2 && across > 40 && [[0.012, 0.016], [0.985, 0.98]].every(([u, v]) => worst(near(f, u, v, 4), [200, 200, 200]) < 4), `${w} x ${h} fills the frame, its square ${across} x ${down} pixels`);
  }
  // shrunk: a one-texel checkerboard is the mean of its light, not a pattern
  const check = new Uint8Array(3 * 1600 * 1200);
  for (let y = 0, o = 0; y < 1200; y++) for (let x = 0; x < 1600; x++, o += 3) check.fill((x + y) & 1 ? 255 : 0, o, o + 3);
  const cf = render(scene({ photo: PH.keepPhoto({ w: 1600, h: 1200, rgb: check }), focus_m: 3, focal_mm: 25, ev: 11 }), 400, 300), ys = cf[2].slice(100, 200).flatMap((r) => [...r].filter((_, i) => !(i & 1)).slice(100, 300));
  ok(Math.abs(mean(ys) - 255 * 0.5 ** (1 / 2.2)) < 3 && Math.max(...ys) - Math.min(...ys) < 16, `a fine checkerboard: ${mean(ys).toFixed(1)}, ${Math.min(...ys)} to ${Math.max(...ys)}`);
  // defocus: how wide the edge between two patches is drawn, against the chart's circle of confusion
  const edge = (change) => {        // (the luma of columns 100..259, the mean of 80 rows: the noise averaged out)
    const f = render(scene(change, fit)), row = Array.from({ length: 160 }, (_, i) => mean(f[2].slice(50, 130).map((q) => q[2 * (100 + i)]))), a = mean(row.slice(0, 20)), b = mean(row.slice(-20));
    return row.filter((v) => (v - a) / (b - a) > 0.1 && (v - a) / (b - a) < 0.9).length;
  };
  const sharp = edge({}), soft = edge({ focus_m: 1, aperture: 1.2 }), stopped = edge({ focus_m: 1, aperture: 8 });
  const chart = scene({ preset: 'chart' }), coc = (sc) => SC.sceneReport(sc).layers[0].coc_mm;
  ok(sharp <= 3 && soft > 3 * stopped && stopped > sharp && coc(scene({ focus_m: 1, aperture: 1.2 }, fit)) === coc(scene({ focus_m: 1, aperture: 1.2 }, chart)), `an edge in focus, at f/8 and at f/1.2 with the focus at 1 m: ${sharp}, ${stopped}, ${soft} pixels; the chart's circle of confusion`);
  ok(SC.focusAt(fit) === 3 && SC.subjectsAt(fit).length === 0 && SC.sceneReport(fit).photo.sha256 === doc.sha256 && !('photo' in SC.sceneReport(base)), 'S1 focuses on it at 3 m, it has no subjects, the report names it');
  // ---- the pixels
  const sent = { photo: { w: W, h: H, rgb: bytesBase64(pic.rgb), file_sha256: 'ab'.repeat(32) }, ev: 3 }, kept = PH.takePhoto(sent);
  ok(J(kept) === J({ photo: { ...doc, file_sha256: 'ab'.repeat(32) }, ev: 3 }) && 'rgb' in sent.photo, `an input's pixels are left out for the digest: ${J(kept).slice(0, 200)}`);
  ok(PH.takePhoto(kept) === kept && PH.takePhoto({ ev: 1 }).ev === 1 && PH.takePhoto(null) === null, 'a change without pixels passes');
  const flat = (w, h) => PH.photoDoc({ w, h, rgb: new Uint8Array(3 * w * h) }).sha256;
  ok(flat(4, 2) !== flat(2, 4) && flat(4, 2) === flat(4, 2), 'the digest holds the shape');
  for (const [c, re] of [[{ w: 0, h: 1, rgb: '' }, /photo w 0: an integer from 1 to 1600/], [{ w: 1601, h: 1, rgb: '' }, /photo w 1601/], [{ w: 2, h: 2, rgb: 'AAAA' }, /the base64 of 12 bytes/], [{ w: 2, h: 2, rgb: '!'.repeat(16) }, /base64/],
    [{ w: 2, h: 2 }, /needs its pixels/], [{ w: 2, h: 2, sha256: 'x' }, /needs its pixels/], [{ w: 2, h: 2, name: 'me.jpg' }, /no field "name"/], ['x.jpg', /is an object/]]) {
    const got = thrown(() => scene(PH.takePhoto({ photo: c })));
    ok(re.test(got ?? ''), `refused ${J(c)}: ${got}`);
  }
  ok(/comes with its own field, photo/.test(thrown(() => scene({ preset: 'photo' })) ?? '') && /the scene is no picture/.test(thrown(() => scene({ photo_mm: 25 })) ?? ''), 'the preset by name and photo_mm without a picture are refused');
  PH.dropPhotos();
  const gone = scene({ photo: doc, focus_m: 3 });
  ok(gone.layers[0].photo.missing === true && patchError(render(gone)) > 40, 'a picture the process does not have: the grey card');
  const card = near(render(gone), 0.5, 0.25);
  ok(worst(card, [150, 150, 150]) < 4, `the card's grey: ${card}`);
  // (one after another at one width: each has the card of its own shape)
  const land = { sha256: 'a'.repeat(64), w: 1600, h: 1200 }, port = { sha256: 'b'.repeat(64), w: 1200, h: 1600 }, seen = (...list) => { let f; for (const photo of list) f = SC.renderFrame(scene({ ...(photo && { photo, focus_m: 3 }) }), 640, 480, 0, 1, 2); return createHash('sha256').update(Buffer.concat(f[2])).digest('hex'); };
  const first = seen(null, port), after = seen(null, land, port), width = [land, port].map((photo) => scene({ photo, focus_m: 3 }).layers[0].width_m);
  ok(width[0] === width[1] && after === first && seen(null, land) !== first, `a missing picture after another of the same width: the card of its own shape: ${width}, ${after === first}`);
  PH.keepPhoto(pic);
  const back = scene({ photo: doc, focus_m: 3 }, gone);
  ok(SC.sceneKey(back) !== SC.sceneKey(gone) && patchError(render(back)) < NOISY, 'given again, it is drawn: another key, the patches');
  for (let i = 0; i < PH.PHOTO_KEPT; i++) PH.keepPhoto({ w: 1, h: 1, rgb: Uint8Array.of(i, 0, 0) });
  ok(PH.photoKept(doc) === null, `${PH.PHOTO_KEPT} pictures later it is dropped`);
  // ---- the files
  const jpg = patchJpeg(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scenephoto-'));
  try {
    const { readScenePhoto, orientation } = await import('../host/scenephoto.mjs');
    const file = path.join(dir, 'private-name.jpg'), sum = createHash('sha256').update(jpg).digest('hex');
    fs.writeFileSync(file, jpg);
    const read = readScenePhoto(file);
    ok(read.w === W && read.h === H && read.file_sha256 === sum && patchError(render(scene({ photo: PH.keepPhoto(read), focus_m: 3 }))) < 4, 'the JPEG by the lab\'s decoder has the patches');
    ok(PH.photoKept({ sha256: '0'.repeat(64), w: W, h: H, file_sha256: sum })?.w === W && PH.photoKept({ sha256: '0'.repeat(64), w: W, h: H }) === null, 'another decoder\'s pixels of the file are found by the file\'s digest');
    // the corners of the stored picture [top left, top right, bottom right, bottom left] as each orientation shows them
    const TURNS = [null, [0, 1, 2, 3], [1, 0, 3, 2], [2, 3, 0, 1], [3, 2, 1, 0], [0, 3, 2, 1], [3, 0, 1, 2], [2, 1, 0, 3], [1, 2, 3, 0]], AT = [0, COLS - 1, PATCHES.length - 1, PATCHES.length - COLS];
    for (let turn = 1; turn <= 8; turn++) {
      const app1 = [0xff, 0xe1, 0, 34, ...Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0', 'latin1'), turn, 0, 0, 0, 0, 0, 0], turned = path.join(dir, 't.jpg');
      app1[3] = app1.length - 2;
      const bytes = Uint8Array.from([...jpg.subarray(0, 2), ...app1, ...jpg.subarray(2)]);
      fs.writeFileSync(turned, bytes);
      const p = readScenePhoto(turned), px = (x, y) => p.rgb.subarray(3 * (y * p.w + x), 3 * (y * p.w + x) + 3), m = 20;
      const seen = [px(m, m), px(p.w - m, m), px(p.w - m, p.h - m), px(m, p.h - m)];
      fs.writeFileSync(turned, Uint8Array.from([0xff, 0xd8, 0xff, 0xff, ...bytes.subarray(2)]));
      const f = readScenePhoto(turned);
      ok(orientation(fs.readFileSync(turned)) === turn && f.w === p.w && f.h === p.h && Buffer.compare(f.rgb, p.rgb) === 0, `orientation ${turn} behind fill bytes, the same picture`);
      ok(orientation(bytes) === turn && (p.w === W) === (turn < 5) && seen.every((v, k) => worst([...v], PATCHES[AT[TURNS[turn][k]]]) < 4), `Exif orientation ${turn}: ${p.w} x ${p.h}, corners ${J(seen.map((v) => [...v]))}`);
    }
    fs.writeFileSync(path.join(dir, 'x.jpg'), 'no picture');
    ok(/not a picture the lab reads: decodeJpeg: no SOI.*jpegtran/.test(thrown(() => readScenePhoto(path.join(dir, 'x.jpg'))) ?? '') && /ENOENT/.test(thrown(() => readScenePhoto(path.join(dir, 'none.jpg'))) ?? ''), 'a file that is no JPEG and none at all are refused');
    // the token; the log and the saved session
    const { parseToken, stepInputs } = await import('../host/session.mjs');
    ok(J(stepInputs(parseToken('scene:photo=a/b.jpg,ev=3,liveview=1'))) === J([{ type: 'scene', change: { photo: 'a/b.jpg', ev: 3, liveview: true } }]), 'the token scene:photo=FILE.jpg');
    const inputs = [{ idx: 1, lab_ns: 5, input: { type: 'scene', change: { photo: { ...doc, file_sha256: sum } } } }, { idx: 2, lab_ns: 6, input: { type: 'scene', change: { photo: { ...doc, file_sha256: sum }, ev: 2 } } }];
    const { MODEL } = await import('../src/fw/model.mjs');
    const saved = F.sessionFile({ model: MODEL, firmware: F.firmwareDoc(), args: {}, inputs }, { phase: 'running', entry: null, lens: null });
    ok(saved.pictures.photos.length === 1 && saved.pictures.photos[0].sha256 === doc.sha256 && /not in this document/.test(saved.pictures.note) && !('pictures' in F.sessionFile({ model: MODEL, firmware: F.firmwareDoc(), args: {}, inputs: [] }, { phase: 'running', entry: null, lens: null })),
      `the saved session says that it needs the picture: ${J(saved.pictures)}`);
    ok(F.replayPhotos('a.json', J(saved)).length === 1 && F.replayPhotos('a.jsonl', inputs.map((e) => J(e)).join('\n') + '\n').length === 1 && F.replayPhotos('a.json', '{').length === 0, 'the pictures a log names, from both forms');
    const { parsePlayArgs } = await import('../host/playcli.mjs');
    const a = parsePlayArgs(['--replay', 'x.json', '--scene-photo', 'p.jpg']);
    ok(a.scene_photo.length === 1 && !('scene_photo' in JSON.parse(J(a))) && /goes with --replay/.test(thrown(() => parsePlayArgs(['--scene-photo', 'p.jpg'])) ?? ''), 'play.mjs --scene-photo, beside the session\'s options and with --replay alone');
    // the pages
    const U = await import('../web/ui.mjs');
    ok(U.PHOTO_SIDE === PH.PHOTO_MAX && J(U.photoSize(4000, 3000)) === '[1600,1200]' && J(U.photoSize(300, 200)) === '[300,200]' && J(U.photoSize(9000, 2)) === '[1600,1]', 'the size a page sends a picture at');
    const rgba = Uint8Array.from({ length: 4 * 20001 }, (_, i) => (i * 37) & 255), rgb = rgba.filter((_, i) => i % 4 !== 3);
    ok(U.rgbBase64(rgba) === bytesBase64(rgb), 'the page\'s base64 of the pixels');
    ok(J(U.withoutPixels({ type: 'scene', change: sent })).length < 300 && U.withoutPixels(inputs[0].input) === inputs[0].input, 'the page\'s event log without them');
    ok(/your own picture, which is not in the file/.test(U.savedText(saved, 'n.json')) && /only its size and digests/.test(U.SAVE_NOTE), `the line after a save: ${U.savedText(saved, 'n.json')}`);
    const carry = U.sceneCarry({ ...SC.sceneReport(SC.applySceneChange(gone, { layer: { index: 0, depth_m: 6 } })), liveview: true }, 14);
    const carried = carry.reduce((s, { liveview: _, ...c }) => SC.applySceneChange(s, c), base);
    PH.keepPhoto(pic);
    ok(carried.layers[0].photo.sha256 === doc.sha256 && carried.layers[0].depth_m === 6 && patchError(render({ ...carried, lens: { ...carried.lens, focus_m: 6 } })) < NOISY, `a lens change carries it by its digest, filling the frame at the new focal length: ${J(carry[0].photo)}`);
    for (const page of ['play.html', 'index.html']) {
      const h = fs.readFileSync(path.join(EMU, 'web', page), 'utf8');
      ok(['id="sc-photo"', 'id="sc-photofile"', 'id="sc-photonote"', '<option value="photo" disabled>', 'Nothing looks for subjects in it', 'only\n  its size and digests'].every((x) => h.split(x).length === 2) && !/after the LLPSW firmware key/.test(h), `${page} has the picture's controls and what they do`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); PH.dropPhotos(); }
  return t;
}

// ---- a scripted session
// a patch on the display against the picture's own codes. The camera's plan is no exact mid-grey (E143 1/250 f/5.6 at EV
// 12: +0.06 EV), the frame is YCbCr 4:2:2 in 8 bits, and its noise is averaged
const TOL = 8, FILE_TOL = 8;
// the median colour of the middle of each patch, of an RGB picture in which the scene's frame lies at [x, y, w, h]
const patchesIn = (raw, W0, n, [x0, y0, w, h], half = 0.3) => PATCHES.map((_, i) => {
  const [u, v] = centre(i), s = [[], [], []];
  for (let y = Math.round(y0 + (v - half / ROWS) * h); y < y0 + (v + half / ROWS) * h; y += 2) {
    for (let x = Math.round(x0 + (u - half / COLS) * w); x < x0 + (u + half / COLS) * w; x += 2) for (let c = 0; c < 3; c++) s[c].push(raw[n * (y * W0 + x) + c]);
  }
  return s.map(median);
});
// how many columns the edge between patches 5 and 6 takes from a tenth to nine tenths (the middle row of patches, above
// the marks of the display's middle)
const edgeWidth = (raw, W0, [x0, y0, w, h]) => {
  const col = (x) => median(Array.from({ length: Math.floor(0.06 * h) }, (_, k) => raw[3 * (Math.round(y0 + 0.35 * h + k) * W0 + x) + 1])), at = Math.round(x0 + w / 2), row = Array.from({ length: 121 }, (_, i) => col(at - 60 + i));
  return row.filter((v) => (v - row[0]) / (row[120] - row[0]) > 0.1 && (v - row[0]) / (row[120] - row[0]) < 0.9).length;
};
const errors = (got) => got.map((p, i) => worst(p, PATCHES[i]));
// the whole of a frame [w, h] of which a crop shows at an area: where it would lie on the display
const placed = ({ frame, crop, src, size, at }) => { const kx = size[0] / src[0], ky = size[1] / src[1]; return [at[0] - crop[0] * kx, at[1] - crop[1] * ky, frame[0] * kx, frame[1] * ky]; };

const run = (args, ms = 240000) => new Promise((resolve) => {
  const c = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], env: testCards() });
  const o = { child: c, log: '' };
  for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { o.log += d; });
  const timer = setTimeout(() => c.kill('SIGKILL'), ms);
  c.on('close', (code) => { clearTimeout(timer); o.code = code; });             // ('close': its output is read to the end)
  o.exited = new Promise((r) => c.on('close', r));
  resolve(o);
});
// a log played back by bin/play.mjs to its end: its lines, the last frame's sha and that frame
async function replay(file, out, more = []) {
  const p = await run([path.join(EMU, 'bin/play.mjs'), '--model', 'E143', '--no-browser', '--replay', file, '--out', out, ...more]);
  try {
    let u = null;
    for (let i = 0; i < 600 && !(u = /http:\/\/127\.0\.0\.1:(\d+)\/\?t=(\S+)/.exec(p.log)); i++) { if (p.code !== undefined) throw new Error(`play.mjs ended: ${p.log.slice(-600)}`); await sleep(100); }
    const get = (q) => fetch(`http://127.0.0.1:${u[1]}${q}`, { headers: { 'X-Token': u[2] } });
    for (let i = 0; i < 1200; i++) { const s = await (await get('/api/status')).json(); if (!s.replaying && ['running', 'error', 'stopped'].includes(s.phase)) break; await sleep(200); }
    const r = await get('/api/frame?after=0');
    return { log: p.log, sha: r.headers.get('X-Frame-Sha'), status: await (await get('/api/status')).json() };
  } finally { p.child.kill('SIGTERM'); await Promise.race([p.exited, sleep(10000)]); p.child.kill('SIGKILL'); }
}

export async function scenePhotoSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { png_rgb } = await import('../checks/lib/playhttp.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scenephoto-')), photo = path.join(tmp, 'patches.jpg'), out = path.join(tmp, 'out');
  fs.writeFileSync(photo, patchJpeg());
  let s = null, edge = null;
  try {
    s = await openSession({ nvram: 'off', out, say: () => {} });
    const step = (tok) => { const r = s.step(tok); if (!r.ok) throw new Error(`${tok}: ${r.error}`); return r; };
    const shot = (name) => { step(`shot:${name}.png`); const [w, h, raw] = png_rgb(fs.readFileSync(path.join(out, `${name}.png`))); edge = edgeWidth(raw, w, where(w, h)); return patchesIn(raw, w, 3, where(w, h)); };
    // (kind 3, E118: S-K3IMG's frame fills the panel, whatever the request's geometry says)
    const where = (w, h) => (s.player.session.lv_native() ? placed(s.player.session.lv.geometry) : [0, 0, w, h]);
    step('wait:1500');
    step('s1'); step('wait:800');         // (E118: the start's date prompt lies over the live view, and S1 closes it)
    const r = step(`scene:photo=${photo},focus_m=3,liveview=1`);
    step('wait:500');
    const rep = s.status().scene;
    ok(r.scene.preset === 'photo' && r.scene.photo.w === W && rep.photo.sha256 === r.scene.photo.sha256 && !rep.photo.missing, `the scene is the picture: ${J(r.scene)}`);
    // the display's own marks lie over some patches: the median holds where they are thin
    const live = shot('live'), e = errors(live), sharp = edge;
    t.notes.push(`${MODEL}: ${J(rep.exposure)}; live view at ${J(where(720, 480))}, errors by patch ${J(e.map((x) => Math.round(x)))}`);
    ok(e.filter((x) => x <= TOL).length >= 10 && median(e) <= 5, `the patches on the display, codes off by ${J(e.map(Math.round))} (${TOL})`);
    const mm = rep.lens.focal_mm;
    step(`scene:focal_mm=${2 * mm}`); step('wait:300');
    const tele = shot('tele');
    ok(worst(tele[4], PATCHES[5]) <= TOL + 2 || worst(tele[5], PATCHES[5]) <= TOL + 2, `at twice the focal length the middle's patches are larger: ${J(tele.slice(4, 8))}`);
    ok(errors(tele).filter((x) => x <= TOL).length < 6, 'control: the patches are no longer where they were');
    step(`scene:focal_mm=${mm},focus_m=0.3`); step('wait:300');
    shot('soft');
    ok(edge >= sharp + 3, `the focus at 0.3 m blurs it: the edge between two patches ${sharp} and ${edge} pixels wide`);
    step('scene:focus_m=3'); step('wait:300');
    // S2: the file on the card
    step('s1:down'); step('wait:600'); step('s2:down'); step('wait:700'); step('s2:up'); step('s1:up'); step('wait:3000');
    const files = (s.summary().card ?? []).filter((f) => /\.JPG$/i.test(f.path));
    ok(files.length === 1, `one picture on the card: ${J(files.map((f) => f.path))}`);
    if (files.length) {
      step(`card-get:${files[0].path}=taken.jpg`);
      const d = decodeJpeg(new Uint8Array(fs.readFileSync(path.join(out, 'taken.jpg')))), [Y, B, R] = d.components, rgb = new Uint8Array(3 * d.width * d.height);
      for (let y = 0, o = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) { const at = (c) => c.samples[Math.floor(y * c.height / d.height) * c.width + Math.floor(x * c.width / d.width)]; for (const v of rgbOf(at(Y), at(B), at(R))) rgb[o++] = v; }
      // (the file's field: the picture_frame's, the whole sensor frame's part of its aspect)
      const [fw, fh] = s.player.session.lv_frame(), full = Math.max(d.width, d.height * fw / fh), tall = full * fh / fw;
      const f = errors(patchesIn(rgb, d.width, 3, [(d.width - full) / 2, (d.height - tall) / 2, full, tall]));
      ok(f.every((x) => x <= FILE_TOL), `${files[0].path}, ${d.width} x ${d.height}, has the patches, codes off by ${J(f.map(Math.round))}`);
    }
    step('wait:500');
    const last = s.player.frame?.[3];
    ok(s.close().ok, 'the session closes');
    s = null;
    const logs = fs.readdirSync(out).filter((f) => /^session-1\.json/.test(f)), text = Object.fromEntries(logs.map((f) => [f, fs.readFileSync(path.join(out, f), 'utf8')]));
    ok(logs.length === 2 && Object.values(text).every((x) => !x.includes('"rgb"') && !x.includes('patches.jpg') && x.includes('"file_sha256"') && x.length < 300000), `the logs hold the digest and no pixels: ${J(Object.entries(text).map(([k, v]) => [k, v.length]))}`);
    if (MODEL === 'E143') {
      const log = path.join(out, 'session-1.json');
      const given = await replay(log, path.join(tmp, 'r1'), ['--debug-api', '--scene-photo', photo]);
      ok(given.sha === last && given.log.includes(`the scene's picture is ${photo}`) && !given.log.includes('decoded again'), `played back with the picture: the frame ${given.sha}, the session's ${last}; ${given.log.slice(-500)}`);
      const without = await replay(log, path.join(tmp, 'r2'), ['--debug-api']);
      ok(without.sha !== last && /the scene was a picture of the user's own \(640 x 480.*which the log does not hold: a grey card/.test(without.log) && without.status.scene.photo.missing === true, `without it: ${without.sha}; ${without.log.slice(-500)}`);
      fs.writeFileSync(path.join(tmp, 'other.jpg'), jpegOfFrame([16, 8, Array.from({ length: 8 }, () => new Uint8Array(32).fill(90))]));
      const no = await run([path.join(EMU, 'bin/play.mjs'), '--model', 'E143', '--no-browser', '--replay', log, '--out', path.join(tmp, 'r3'), '--debug-api', '--scene-photo', path.join(tmp, 'other.jpg')], 60000);
      ok(await no.exited === 1 && /not a picture of the log/.test(no.log), `another picture is refused: ${no.log.slice(-300)}`);
    }
  } catch (e) { ok(false, `${MODEL}: ${e.stack?.slice(0, 900) ?? e}`); } finally { s?.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  return t;
}

// ---- the pages in Chrome
export async function scenePhotoBrowser(host) {
  const t = tester(), { ok } = t;
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const chrome = defaultChrome();
  if (!chrome) { t.not_run = NO_CHROME; return t; }
  const { bin } = MODELS.E143, file143 = [process.env.OM_BIN, process.env.OM_FW_DIR && path.join(process.env.OM_FW_DIR, bin), path.join(EMU, '../fw', bin)].find((f) => f && fs.existsSync(f));
  if (host === 'web' && !file143) { t.not_run = `no ${bin} ($OM_BIN, $OM_FW_DIR or fw/)`; return t; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scenephoto-')), photo = path.join(tmp, 'my-holiday.jpg');
  fs.writeFileSync(photo, patchJpeg());
  let c = null, server = null, play = null;
  try {
    let url;
    if (host === 'play') {
      play = await run([path.join(EMU, 'bin/play.mjs'), '--model', 'E143', '--no-browser', '--nvram', 'off', '--card', 'off'], 900000);     // (with --out it takes no lens change)
      for (let i = 0; i < 1200 && !(url = /http:\/\/127\.0\.0\.1:\d+\/\?t=\S+/.exec(play.log)?.[0]); i++) { if (play.code !== undefined) throw new Error(`play.mjs ended: ${play.log.slice(-600)}`); await sleep(100); }
    } else {
      const { serveSite } = await import('../bin/site.mjs');
      const s = await serveSite(EMU, '/');
      server = s.server; url = `${s.origin}/web/index.html?model=E143&card=0&nvram=0`;
    }
    c = await startChrome({ chrome, prof: path.join(tmp, 'chrome'), name: 'scenephoto' });
    await c.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(tmp, 'downloads') });
    const p = await openPage(c, url, { waitLoad: true });
    const until = async (expr, what, ms = 600000) => {
      for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { const v = await p.ev(expr); if (v) return v; } catch { /* loading */ } await sleep(200); }
      throw new Error(`${what}: not within ${ms / 1000} s: ${await p.ev(`document.getElementById('sc-photonote')?.textContent`).catch(() => '')}`);
    };
    const choose = async (id, file) => {
      const { root } = await p.S('DOM.getDocument'), { nodeId } = await p.S('DOM.querySelector', { nodeId: root.nodeId, selector: id });
      await p.S('DOM.setFileInputFiles', { nodeId, files: [file] });
    };
    if (host === 'web') { await until(`!!window.__playPage`, 'the page'); await choose('#fwfile', file143); }
    await until(`document.getElementById('phase').textContent === 'running' && document.getElementById('s-gui').textContent.includes('0x0108')`, 'the shooting screen');
    // the canvas's patches: the live view is the 4:3 picture as large as fits the canvas
    const seen = async () => {
      const [w, h, b64] = await p.ev(`(() => { const c = document.getElementById('cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = ''; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return [c.width, c.height, btoa(s)]; })()`);
      const lw = Math.min(w, h * 4 / 3), lh = lw * 3 / 4;
      return errors(patchesIn(Buffer.from(b64, 'base64'), w, 4, [(w - lw) / 2, (h - lh) / 2, lw, lh]));
    };
    const drawn = async (what) => {
      let e = [];
      for (let i = 0; i < 100; i++) { e = await seen(); if (e.filter((x) => x <= TOL).length >= 10) break; await sleep(200); }
      ok(e.filter((x) => x <= TOL).length >= 10, `${what}: the patches on the canvas, codes off by ${J(e.map(Math.round))}`);
    };
    const note = () => p.ev(`document.getElementById('sc-photonote').textContent`), preset = () => p.ev(`document.getElementById('sc-preset').value`);
    ok((await seen()).filter((x) => x <= TOL).length < 4, 'control: no patches before the picture is chosen');
    ok(await p.ev(`document.querySelector('#sc-preset option[value=photo]').disabled`) === true, 'the menu\'s entry is off before a picture');
    const focus = async (m) => { await p.ev(`(() => { const e = document.getElementById('sc-focus'); e.value = String(Math.round(100 * Math.log(${m} / 0.25) / Math.log(4000))); e.dispatchEvent(new Event('change')); return true; })()`); };
    await choose('#sc-photofile', photo);
    await until(`document.getElementById('sc-photonote').textContent === 'my-holiday.jpg: 640 x 480'`, 'the file taken');
    await focus(3);
    await drawn(`${host}: the file input`);
    await until(`document.getElementById('sc-preset').value === 'photo'`, 'the menu shows the picture');
    const unmarked = () => p.ev(`document.getElementById('sc-subject').textContent.includes('no subject is marked')`);
    ok(await unmarked(), 'the panel says that no subject is marked in it');
    // a subject added by the panel's controls, and a box drawn on the small copy: both taken, and taken away again
    const click = (id) => p.ev(`(() => { document.getElementById('${id}').click(); return true; })()`), layersText = () => p.ev(`document.getElementById('sc-layers').textContent`);
    const mark = () => p.ev(`(() => { const c = document.getElementById('sc-mark'), r = c.getBoundingClientRect(), at = (type, u, v) => c.dispatchEvent(new PointerEvent(type, { pointerId: 1, bubbles: true, clientX: r.left + u * r.width, clientY: r.top + v * r.height }));
      c.setPointerCapture = () => {}; at('pointerdown', 0.7, 0.6); at('pointermove', 0.5, 0.5); at('pointerup', 0.4, 0.3); return [r.width, r.height]; })()`);
    ok(await p.ev(`document.getElementById('sc-subnone').disabled`), 'control: nothing to take away yet');
    await click('sc-subadd');
    await until(`document.getElementById('sc-layers').textContent.includes('dog')`, 'the dog added');
    await click('sc-subnone');
    await until(`!document.getElementById('sc-layers').textContent.includes('dog')`, 'the dog taken away');
    const size = await mark();
    await until(`!document.getElementById('sc-subject').textContent.includes('no subject is marked')`, 'the mark taken');
    ok(size[0] > 100 && Math.abs(size[0] / size[1] - 4 / 3) < 0.02 && await p.ev(`document.getElementById('sc-subnote').textContent`) === '' && !/dog/.test(await layersText()), `a box drawn on the copy (${size}) is a mark, no layer`);
    await click('sc-subnone');
    await until(`document.getElementById('sc-subject').textContent.includes('no subject is marked')`, 'the mark taken away');
    // the chart and back by the menu, without the pixels
    const pick = (v) => p.ev(`(() => { const e = document.getElementById('sc-preset'); e.value = ${J(v)}; e.dispatchEvent(new Event('change')); return true; })()`);
    await pick('chart');
    await until(`document.getElementById('sc-layers').textContent.includes('background')`, 'the chart');
    for (let i = 0; i < 50 && (await seen()).filter((x) => x <= TOL).length >= 6; i++) await sleep(200);
    ok((await seen()).filter((x) => x <= TOL).length < 6, 'control: the chart has no patches');
    await pick('photo');
    await until(`document.getElementById('sc-layers').textContent.includes('picture')`, 'the picture again');
    await drawn(`${host}: the menu's entry`);
    // a drop on the panel: a picture (the page's own PNG, larger than is sent) is taken there; another file is left to the page
    const drop = (make) => p.ev(`(async () => { const f = await (${make})(), d = new DataTransfer(); d.items.add(f); const e = new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true });
      let up = false; const on = (x) => { up = true; x.preventDefault(); x.stopImmediatePropagation(); }; addEventListener('drop', on); document.body.addEventListener('drop', on); document.getElementById('sc-read').dispatchEvent(e); document.body.removeEventListener('drop', on); removeEventListener('drop', on); return up; })()`);
    const up = await drop(`async () => { const c = document.createElement('canvas'); c.width = 2000; c.height = 1500; const x = c.getContext('2d'); x.fillStyle = 'rgb(180,60,60)'; x.fillRect(0, 0, 2000, 1500); return new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'red.png', { type: 'image/png' }); }`);
    await until(`document.getElementById('sc-photonote').textContent.startsWith('red.png: 2000 x 1500, scaled to 1600 x 1200')`, 'the drop taken');
    ok(up === false && await preset() === 'photo', 'a picture dropped on the panel is the scene\'s alone');
    ok(await drop(`async () => new File(['x'], 'a.BIN')`) === true && /^red\.png/.test(await note()), 'another file dropped there is left to the page');
    await choose('#sc-photofile', path.join(EMU, 'web/ui.css'));
    await until(`document.getElementById('sc-photonote').textContent === 'ui.css: not a picture this browser decodes'`, 'a file that is no picture');
    ok(true, 'a file that is no picture is refused in words');
    // nothing of it in what the session keeps
    // (the Save session button's own file, its download caught)
    await p.ev(`(() => { const f = URL.createObjectURL; URL.createObjectURL = (b) => { if (b.type !== 'image/png') window.__saved = b; return f.call(URL, b); }; document.getElementById('save-session').click(); return true; })()`);
    const text = await until(`window.__saved ? window.__saved.text() : null`, 'the saved session');
    ok(/your own picture, which is not in the file/.test(await until(`(/^Saved/.exec(document.getElementById('save-state').textContent) ?? {}).input`, 'the line after the save')), 'the line after the save says that the file needs the picture');
    const doc = JSON.parse(text), sum = createHash('sha256').update(fs.readFileSync(photo)).digest('hex');
    ok(doc.pictures?.photos.length === 2 && doc.pictures.photos[0].file_sha256 === sum && !text.includes('"rgb"') && !text.includes('my-holiday') && text.length < 200000, `the saved session names 2 pictures and holds neither: ${text.length} characters, ${J(doc.pictures)?.slice(0, 500)}`);
    ok(await p.ev(`document.getElementById('eventlog').textContent.length`) < 40000 && /\(the picture\)/.test(await p.ev(`document.getElementById('eventlog').textContent`)), 'the event log shows the input without them');
    if (host === 'web') ok(await p.ev(`JSON.stringify(__player.sent).length`) < 100000, 'the page\'s list of its inputs too');
    // another lens: the page loads again on a new session
    const lens = async (key, what) => {
      await p.ev(`(() => { window.__old = true; const e = document.getElementById(${J(host === 'web' ? 'opt-lensmodel' : 'lens')}); e.value = ${J(key)}; e.dispatchEvent(new Event('change')); return true; })()`);
      await until(`!window.__old && document.getElementById('phase').textContent === 'running' && document.getElementById('sc-preset').value === 'photo'`, `${what}: the new session with the picture's scene`, 120000);
    };
    await choose('#sc-photofile', photo);
    await until(`document.getElementById('sc-photonote').textContent === 'my-holiday.jpg: 640 x 480'`, 'the file taken again');
    await focus(3);
    await drawn(`${host}: before the lens change`);
    await mark();
    await until(`!document.getElementById('sc-subject').textContent.includes('no subject is marked')`, 'the mark before the lens change');
    for (const key of ['olympus-12-50-3.5-6.3', 'olympus-12-40-2.8']) {
      await lens(key, key);
      await drawn(`${host}: after the change to ${key}`);
      ok(!await unmarked(), `${key}: the mark is carried`);
      ok(await note() === '' && J(await p.ev(`caches.keys()`)) === '[]', `${key}: no word of a missing picture, and nothing left in the Cache: ${await note()} ${J(await p.ev(`caches.keys()`))}`);
    }
    await p.ev(`(() => { caches.open = () => Promise.reject(new Error('a test')); return true; })()`);
    await lens('olympus-12-50-3.5-6.3', 'without a Cache');
    await until(`document.getElementById('sc-photonote').textContent.includes('choose the file again')`, 'control: without a Cache the page asks for the file');
    ok((await seen()).filter((x) => x <= TOL).length < 6, 'control: and the grey card has no patches');
    ok(p.thrown.length === 0, `thrown on the page, caught by nothing: ${J(p.thrown)}`);
  } catch (e) { ok(false, `${host}: ${e.stack?.slice(0, 900) ?? e}`); } finally {
    c?.cleanup(); server?.close(); server?.closeAllConnections?.();
    if (play && play.code === undefined) { play.child.kill('SIGTERM'); await Promise.race([play.exited, sleep(20000)]); play.child.kill('SIGKILL'); }
    for (const [, dir] of play?.log.matchAll(/^play: stopped; session log (.*)\/session\.json$/gm) ?? []) fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), b = argv.indexOf('--browser'), all = !argv.length, runs = [];
  if (all || argv.includes('--units')) runs.push(['units', scenePhotoUnits]);
  if (all || argv.includes('--session')) runs.push([process.env.OM_EMU_MODEL ?? 'E143', scenePhotoSession]);
  for (const h of all ? ['play', 'web'] : b >= 0 ? [argv[b + 1]] : []) {
    if (!['play', 'web'].includes(h)) { console.error('test_scenephoto.mjs [--units] [--session] [--browser play|web]'); process.exit(2); }
    runs.push([h, () => scenePhotoBrowser(h)]);
  }
  let n = 0;
  for (const [name, f] of runs) {
    const r = await f();
    console.log(`the user's picture as the scene, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.notes.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.not_run) notRun(`the user's picture as the scene, ${name} in Chrome`, r.not_run);
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
