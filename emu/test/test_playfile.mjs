#!/usr/bin/env node
// S-PLAYVIEW's picture without the native play module (src/lab/playpic.mjs, src/lab/camapp.mjs play_show, src/lab/play.mjs
// scene_playview; docs/hle-gaps/4.8.md 4.8.53): a file of the card, decoded, whoever put it there.
//   playFileUnits    (firmware-free) the Orientation and the exposure read, the YC frame against refs/jpeg.mjs's decode in three
//                    samplings, the turns, one decode while the file stays the same, the reasons for no picture
//   playFileSession  control camapp 1 on the body of OM_EMU_MODEL, without S-SCENE's live view: a picture taken in an
//                    earlier session on the same card and six copied onto it, each on the display in PLAY and in INFO's
//                    detail view. The picture expected there is this file's: refs/jpeg.mjs's decode, turned by
//                    refs/exif.mjs's Orientation, in the display's 3:2 (or INFO's box), between bars. The controls are
//                    the same comparison with the picture turned otherwise and with another file. Then the same files in
//                    the index view's cells, INFO's box again behind it, and the turned one at two times. Before it the
//                    arrows with no picture on the card, and the sizes INFO reads for pictures nothing has shown yet;
//                    after it, where PER_ROTATE runs, shots with the camera on its side: the file's Orientation says
//                    so, and PLAY shows them as taken, and upright with the camera level
//   node emu/test/test_playfile.mjs --units | [--out DIR]   (the session; DIR: every frame compared, as a PNG)
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { cameraPhoto } from '../web/photo.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { readExif, jpegSegments } from '../refs/exif.mjs';
import { exifOrientation, exifExposure, jpegFrame, turnFrame, cellSize, PlayPictures } from '../src/lab/playpic.mjs';
import { encodeJpeg } from './test_playphoto.mjs';
import { buildMov, screenOf, thumbOf } from './test_playmovie.mjs';
import { SdCard } from '../src/lab/sdcard.mjs';
import { cardDevice } from '../src/lab/cardfs.mjs';

// a picture no turn or mirror maps on itself: Y a ramp in x and y with a bright corner upper left and a dark one upper
// right, on squares of 32 pixels; Cb a ramp in y, Cr one in x
export function cornerPicture(w, h) {
  const Y = new Uint8Array(w * h), cb = new Uint8Array(w * h), cr = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = x / w, v = y / h, corner = v < 0.25 ? (u < 0.25 ? 235 : u > 0.75 ? 30 : 0) : 0;
    Y[i] = corner || 60 + Math.round(100 * u + 40 * v) + (((x >> 5) + (y >> 5)) & 1) * 12;
    cb[i] = 90 + Math.round(76 * v); cr[i] = 90 + Math.round(76 * u);
  }
  return [Y, cb, cr];
}
// the file with another Orientation (web/photo.mjs writes 1, a SHORT in IFD0)
function withOrientation(bytes, n) {
  const b = Uint8Array.from(bytes), le = b[12] === 0x49, tag = le ? [0x12, 1, 3, 0] : [1, 0x12, 0, 3];
  const at = b.findIndex((_, i) => i > 12 && tag.every((v, k) => b[i + k] === v));
  b[at + 8 + (le ? 0 : 1)] = n;
  if (at < 0 || readExif(b).ifd0.get(0x112) !== n) throw new Error('withOrientation: no Orientation in the file');
  return b;
}
// the file called progressive, which no baseline decoder takes: its SOF0 a SOF2
function progressive(bytes) { const b = Uint8Array.from(bytes); b[jpegSegments(b).find((s) => s.marker === 0xC0).at + 1] = 0xC2; return b; }
const photo = (w, h, s) => cameraPhoto(encodeJpeg(w, h, cornerPicture(w, h), s, 4), { date: '2026:12:23 10:20:30' }).bytes;
// clockwise quarter turns that show an Orientation upright (CP-3451 4.6.4), and a decoded picture's pixel [Y, Cb, Cr]
// at (u, v), each 0 .. 1 of the picture turned by q
const UPRIGHT = { 1: 0, 6: 1, 3: 2, 8: 3 };
// the bodies whose firmware has no PER_ROTATE for the lab to run (no fact acc): no camera on its side there
const NO_ROTATE = new Set(['E118', 'E120', 'E122', 'E125', 'E130', 'E133', 'E134']);
function pixelAt(d, q, u, v) {
  const [a, b] = q === 0 ? [u, v] : q === 1 ? [v, 1 - u] : q === 2 ? [1 - u, 1 - v] : [1 - v, u];
  return d.components.map((c) => c.samples[Math.min(c.height - 1, Math.floor(b * c.height)) * c.width + Math.min(c.width - 1, Math.floor(a * c.width))]);
}

export function playFileUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, J = JSON.stringify;
  const base = photo(96, 64, [2, 2]), plain = encodeJpeg(96, 64, cornerPicture(96, 64), [2, 1], 4);
  // the Orientation, in both byte orders; no header, no tag, a cut segment
  const app1 = (tiff) => Uint8Array.of(0xFF, 0xD8, 0xFF, 0xE1, 0, 8 + tiff.length, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xFF, 0xDA, 0, 2);
  const MM = [0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0], II = [0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0];
  const got = [app1(MM), app1(II), plain, app1(MM.with(11, 0x13)), app1(MM).subarray(0, 24), Uint8Array.of(0xFF, 0xD8), withOrientation(base, 3)].map(exifOrientation);
  ok(J(got) === '[6,8,1,1,1,1,3]', `the Orientations read: ${J(got)}`);
  // behind fill bytes and behind segments that are no APPn, as refs/exif.mjs reads it
  const lead = (bytes, ...more) => Uint8Array.of(0xFF, 0xD8, ...more, ...bytes.subarray(2)), COM = [0xFF, 0xFE, 0, 5, 0x61, 0x62, 0x63], DQT = [0xFF, 0xDB, 0, 67, ...new Array(65).fill(1)];
  const behind = [[0xFF], [0xFF, 0xFF, 0xFF], COM, DQT, [0xFF, ...COM, 0xFF]].map((more) => lead(withOrientation(base, 6), ...more));
  ok(behind.every((b) => exifOrientation(b) === 6 && readExif(b).ifd0.get(0x112) === 6 && decodeJpeg(b).width === 96), `behind fill bytes, COM and DQT: ${J(behind.map(exifOrientation))}`);
  // the exposure in the Exif IFD, in both byte orders; without the IFD, a zero denominator, a segment cut before the values
  const exposed = (le, time = [8, 10]) => {
    const n = (v, k) => { const b = Array.from({ length: k }, (_, i) => v >>> 8 * i & 255); return le ? b : b.reverse(); };
    const entry = (tag, type, v) => [...n(tag, 2), ...n(type, 2), ...n(1, 4), ...(type === 3 ? [...n(v, 2), 0, 0] : n(v, 4))];
    return app1([...(le ? [0x49, 0x49] : [0x4D, 0x4D]), ...n(42, 2), ...n(8, 4), ...n(1, 2), ...entry(0x8769, 4, 26), ...n(0, 4),
      ...n(4, 2), ...entry(0x829A, 5, 80), ...entry(0x829D, 5, 88), ...entry(0x8827, 3, 250), ...entry(0x9204, 10, 96), ...n(0, 4), ...[...time, 56, 10, -7, 10].flatMap((v) => n(v, 4))]);
  };
  const full = J({ time: [8, 10], f_number: [56, 10], bias: [-7, 10], iso: 250 }), empty = J({ time: null, f_number: null, bias: null, iso: null });
  const ex = [exposed(true), exposed(false), plain, app1(MM), exposed(true, [8, 0]), exposed(true).subarray(0, 95)].map((b) => J(exifExposure(b)));
  ok(ex[0] === full && ex[1] === full && ex[2] === empty && ex[3] === empty && ex[4] === J({ ...JSON.parse(full), time: null }) && ex[5] === J({ ...JSON.parse(empty), iso: 250 })
    && [true, false].every((le) => { const r = readExif(exposed(le)).exif; return J([r.get(0x829A), r.get(0x829D), r.get(0x9204), r.get(0x8827)]) === J([[8, 10], [56, 10], [-7, 10], 250]); }), `the exposures read: ${ex.join(' ')}`);
  // the frame: every pixel's Y, and the pair's Cb and Cr of its even pixel; an odd width
  for (const [w, h, s] of [[96, 64, [1, 1]], [96, 64, [2, 1]], [96, 64, [2, 2]], [97, 65, [2, 2]]]) {
    const d = decodeJpeg(encodeJpeg(w, h, cornerPicture(w, h), s, 4)), [fw, fh, rows] = jpegFrame(d), [Y, Cb, Cr] = d.components;
    let off = 0;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const e = x & ~1, c = (p) => p.samples[Math.floor(y / s[1]) * p.width + Math.floor(e / s[0])];
      if (rows[y][2 * x] !== Y.samples[y * w + x] || rows[y][2 * e + 1] !== c(Cb) || rows[y][2 * e + 3] !== c(Cr)) off++;
    }
    ok(fw === (w & ~1) && fh === h && !off, `${w} x ${h}, sampling ${s}: a frame of ${fw} x ${fh}, ${off} pixels differ`);
  }
  // the turns, against the pixel each takes; a grey file; four quarters are none
  const d = decodeJpeg(encodeJpeg(96, 64, cornerPicture(96, 64), [1, 1], 4)), frame = jpegFrame(d);
  for (const q of [0, 1, 2, 3]) {
    const [w, h, rows] = turnFrame(frame, q);
    let off = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y][2 * x] !== pixelAt(d, q, (x + 0.5) / w, (y + 0.5) / h)[0]) off++;
    ok(J([w, h]) === J(q & 1 ? [64, 96] : [96, 64]) && !off, `${q} quarter turns: ${w} x ${h}, ${off} luma samples differ`);
  }
  const grey = jpegFrame({ width: 2, height: 1, components: [{ width: 2, height: 1, samples: Uint8Array.of(7, 9) }] });
  ok(J([...grey[2][0]]) === '[7,128,9,128]', `a file of Y alone: ${J([...grey[2][0]])}`);
  // the file: decoded once while the card has the same bytes; the reasons
  const card = { bytes: withOrientation(base, 6) }, pictures = new PlayPictures({ storage: null, picture_frame: () => 'own' });
  const none = pictures.shown({ number: 1 }, false, 1), own = pictures.shown({ number: 1, release: 2, size: [4, 2] }, false, 1);
  ok(!none.frame && /no file/.test(none.why) && own.frame === 'own' && /no file/.test(own.why), `no card: ${J(none)}, a capture ${J(own)}`);
  pictures.read = () => card.bytes;
  const img = { path: 'A:\\DCIM\\100OMSYS\\P1010001.JPG' }, size = (pose) => pictures.shown(img, false, pose).frame?.slice(0, 2);
  const sizes = [size(1), size(6), size(3), size(null)];
  ok(J(sizes) === '[[64,96],[96,64],[64,96],[96,64]]' && pictures.decodes === 1, `Orientation 6 with the camera at 1, 6, 3 and no turning: ${J(sizes)}, ${pictures.decodes} decode`);
  // a page's cells: each file decoded once for its cell, the picture turned and in its shape; a file changed; no scene
  const files = { A: withOrientation(base, 6), B: base }, page = new PlayPictures({ storage: null, picture_frame: (v, size) => [...size, v] });
  page.read = (path) => files[path] ?? null;
  const cell = (path, more = {}, view = false) => page.cell({ path, ...more }, view, 1, [60, 40], 1), draw = () => [cell('A'), cell('B')].map((c) => [c.size, c.frame.slice(0, 2)]);
  const drawn = [draw(), draw()].map(J), upright = turnFrame(jpegFrame(decodeJpeg(files.A)), 1)[2], [cw, ch, small] = cell('A').frame;
  ok(drawn[0] === '[[[96,64],[26,40]],[[96,64],[60,40]]]' && drawn[1] === drawn[0] && page.decodes === 2, `two cells drawn twice: ${drawn}, ${page.decodes} decodes`);
  ok(small.every((r, y) => Array.from({ length: cw }, (_, x) => r[2 * x] === upright[Math.floor((y + 0.5) * 96 / ch)][2 * Math.floor((x + 0.5) * 64 / cw)]).every(Boolean)), 'a cell\'s samples are the turned picture\'s nearest');
  files.B = photo(64, 96, [2, 2]);
  const changed = cell('B'), scene = cell('C', { release: 1, size: [96, 64] }, 'own'), dark = cell('C', { release: 1, size: [96, 64] });
  ok(J(changed.frame.slice(0, 2)) === '[26,40]' && page.decodes === 3 && J(scene.frame) === '[60,40,"own"]' && !dark.frame && !!dark.why, `another file, a scene, none: ${J([changed.frame.slice(0, 2), scene, dark])}`);
  // on a card: a page drawn again reads no file while no sector changed, a movie's neither; a sector written by the camera,
  // by the lab's own writer or erased, and another card, make each read again, a file that is the same decoded no more
  {
    const grey12 = new Array(12).fill([90, 120, 130]), mov = buildMov({ thumb: thumbOf(grey12), screen: screenOf(grey12), frames: 30 }), kept = { A: base, M: mov }, card = new SdCard(), storage = { card };
    const list = new PlayPictures({ storage, picture_frame: () => null }); let reads = 0;
    list.read = (path) => { reads += 1; return kept[path]?.slice() ?? null; };
    const page2 = () => { reads = 0; const c = [{ path: 'A' }, { path: 'M', kind: 4 }].map((i) => list.cell(i, false, 1, [60, 40], 1)); return [reads, c]; };
    const [r1, first] = page2(), d1 = list.decodes, [r2, again] = page2();
    ok(r1 === 2 && r2 === 0 && first.every((c, i) => c.frame && c === again[i]), `a page on a card drawn twice: ${r1}, then ${r2} files read (${first.map((c) => c.why ?? 'drawn')})`);
    const sector = new Uint8Array(512).fill(1);
    const after = [() => card.writeSector(9, sector), () => cardDevice(card).write(9, new Uint8Array(512).fill(2)), () => { card.state = 'tran'; for (const [c, a] of [[32, 9], [33, 9], [38, 0]]) card.exec(c, a); }, () => { storage.card = new SdCard(); }].map((f) => { f(); return [page2()[0], page2()[0]]; });
    ok(J(after) === '[[2,0],[2,0],[2,0],[2,0]]' && list.decodes === d1, `after a sector written, one of the lab's writer, one erased, another card: ${J(after)} files read, ${list.decodes - d1} decoded again`);
    kept.A = photo(64, 96, [2, 2]); storage.card.writeSector(9, sector);
    ok(J(page2()[1][0].size) === '[64,96]' && list.decodes === d1 + 1, 'a file changed on the card is drawn new');
    // the movie shown, asked for by the view and the player: read and parsed once
    reads = 0; const [m1, m2] = [list.movie({ path: 'M' }), list.movie({ path: 'M' })];
    ok(m1 === m2 && m1.movie && reads <= 1, `the movie shown, asked twice: ${reads} reads`);
  }
  ok(J([cellSize([1600, 1200], [172, 129], 1), cellSize([1600, 1200], [344, 129], 0.5), cellSize([1200, 1600], [172, 129], 0.75)]) === '[[172,129],[344,129],[130,129]]', `cells on square, half and three quarter pixels: ${J([cellSize([1600, 1200], [172, 129], 1), cellSize([1600, 1200], [344, 129], 0.5), cellSize([1200, 1600], [172, 129], 0.75)])}`);
  // one pixel high: a frame as it lies, none on its side (no pair of pixels is left of its width)
  const line = cameraPhoto(encodeJpeg(16, 8, cornerPicture(16, 8), [2, 2], 4)).bytes, low = [1, 3, 6, 8].map((n) => {
    const b = withOrientation(line, n), sof = jpegSegments(b).find((s) => s.marker === 0xC0).at;
    b[sof + 6] = 1; card.bytes = b;
    const p = pictures.shown(img, false, 1);
    return p.frame ? p.frame.slice(0, 2).join('x') : p.why;
  });
  ok(J(low) === J(['16x1', '16x1', '1 pixel high, on its side', '1 pixel high, on its side']), `16 x 1 at Orientation 1, 3, 6, 8: ${J(low)}`);
  const why = [];
  for (const b of [progressive(base), withOrientation(base, 2), base.subarray(0, 900), Uint8Array.of(1, 2, 3)]) { card.bytes = b; why.push(pictures.shown(img, false, 1)); }
  ok(why.every((p) => !p.frame && p.why) && /Orientation is 2/.test(why[1].why) && new Set(why.map((p) => p.why)).size === 4, `progressive, mirrored, cut short, no JPEG: ${J(why.map((p) => p.why))}`);
  return { checks, bad };
}

// INFO's detail box on the TFT, [middle x, y, width, height] (X: the GUI's updateImage request, 4.8.53)
const TG5 = [271, 176, 459, 258], BOX_720 = [180, 176, 344, 258];
const BOX = { E143: [262, 220, 474, 338], E148: [210, 174, 380, 272], E145: [359, 176, 688, 258], E129: TG5, E132: TG5 };
// the key that enlarges the picture (test_playzoom1.mjs)
const ZOOM_KEYS = { E145: 'zoom_up', E129: 'zoom_up', E132: 'zoom_up', E133: 'custom_key' };
// the width and height in the still information (camapp.mjs STILL)
const SIZE_AT = 16;
// the display where no picture is (X, E143's native module)
const GREY = 0x0B, NEAR = 4, FAR = 12;
export async function playFileSession(out = null) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { START_KEYS } = await import('./test_playinfo.mjs');
  const { indexKeys } = await import('./test_playold.mjs');
  const dir = `DCIM/100${['E143', 'E146', 'E147', 'E144', 'E145', 'E148'].includes(MODEL) ? 'OMSYS' : 'OLYMP'}`;
  const { card } = await formatCard();
  const open = () => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, device: 'tft', camapp: '1' },
      { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
    pl.open_session();
    const s = pl.session, lab = s.lab, name = () => lab.state_names.get(lab.state());
    const press = (id, wait = 1200) => {
      const dial = /^(\w+)_dial:([+-]\d)$/.exec(id);
      if (dial) { pl.run_input({ type: 'dial', id: dial[1], detents: Number(dial[2]) }); s.idle_slice(lab.lab_time() + wait * 1e6); return; }
      for (const [action, ms] of [['down', 150], ['up', wait]]) { pl.run_input({ type: 'key', id, action }); s.idle_slice(lab.lab_time() + ms * 1e6); }
    };
    s.idle_slice(lab.lab_time() + 1500e6);
    for (const k of START_KEYS[MODEL] ?? []) press(k);
    return { pl, s, lab, name, press };
  };
  // the display's picture against a file's: over the pixels of the picture in the box (a few of them the GUI's own),
  // the part more than FAR from the file's in Y, Cb or Cr, and the mean of the rest; over the box around it (the
  // whole display in PLAY) the part that is the display's grey
  const compare = ([W, H, words], d, q, box) => {
    const [mx, my, bw, bh] = box ?? [W / 2, H / 2, W, H], ar = (q & 1 ? d.height / d.width : d.width / d.height) * W / (1.5 * H);   // (every body's display is 3:2 as its GUI reckons: src/lab/lvarea.mjs pixelShape)
    const w = Math.min(bw, bh * ar), h = Math.min(bh, bw / ar), x0 = mx - w / 2, y0 = my - h / 2;
    let sum = 0, n = 0, far = 0, bars = 0, level = 0;
    for (let y = Math.ceil(my - bh / 2) + 2; y < my + bh / 2 - 2; y += 3) for (let x = Math.ceil(mx - bw / 2) + 2; x < mx + bw / 2 - 2; x += 3) {
      const u = (x + 0.5 - x0) / w, v = (y + 0.5 - y0) / h, c = words[y * W + x], px = [c & 255, c >> 8 & 255, c >> 16 & 255];
      const edge = Math.max(3 / w, 3 / h);
      if (u > edge && u < 1 - edge && v > edge && v < 1 - edge) {
        const e = pixelAt(d, q, u, v).map((s, i) => Math.abs(s - px[i]));
        n++;
        if (Math.max(...e) > FAR) far++; else sum += Math.max(...e);
      } else if (u < -edge || u > 1 + edge || v < -edge || v > 1 + edge) { bars++; if (px[0] === GREY) level++; }
    }
    return { mean: sum / Math.max(1, n - far), far: far / n, bars: bars ? level / bars : 1, size: [w, h].map(Math.round) };
  };
  const good = (r) => r.mean < NEAR && r.far < 0.15 && r.bars > 0.85, wrong = (r) => r.far > 0.4;
  const say = (r) => `${r.size.join(' x ')}, mean ${r.mean.toFixed(2)}, ${(100 * r.far).toFixed(1)}% far, bars ${(100 * r.bars).toFixed(0)}%`;
  let one = open();
  try {
    // playback with no picture on the card, and its arrows (E145's DOWN asks for the marked pictures, with no play
    // service started; S-PLAYSEQ's response_block)
    one.press('play');
    ok(/NO_PICTURE/.test(one.name()), `${MODEL}: PLAY without a picture: ${one.name()}`);
    for (const k of ['down', 'up', 'left', 'right']) one.press(k, 400);
    ok(/NO_PICTURE/.test(one.name()), `${MODEL}: the arrows there: ${one.name()}`);
    // an earlier session's own picture
    one.press('s1');
    one.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    one.s.idle_slice(one.lab.lab_time() + 500e6);
    one.press('s1'); one.press('s2');
    ok(one.s.camapp.card_images() === 1, `${MODEL}: ${one.s.camapp.card_images()} pictures taken in the first session`);
  } catch (e) { ok(false, `${MODEL}, the first session: ${e.stack.slice(0, 500)}`); }
  one.pl.close_session();
  const four3 = photo(960, 720, [2, 2]), first = openVolume((lba, n) => card.read(lba, n)).find(`${dir}`);
  ok(!!first, `${MODEL}: ${dir} on the card`);
  const files = [null, four3, withOrientation(four3, 6), photo(1280, 720, [2, 1]), withOrientation(four3, 3), withOrientation(four3, 2), progressive(four3)];
  cardPut(card, files.flatMap((bytes, k) => (bytes ? [{ path: `${dir}/P101000${k + 1}.JPG`, bytes }] : [])));
  one = open();
  try {
    const { pl, s, lab, name, press } = one, cam = s.camapp;
    const card_file = (n) => { const vol = openVolume((lba, k) => card.read(lba, k)); return vol.data(vol.find(`${dir}/P101${String(n).padStart(4, '0')}.JPG`)); };
    // INFO's detail view blinks the highlight and shadow warning over the picture (A-HILIGHT-2, A-HILIGHT-3): the frame is
    // taken in the half of the blink that shows the picture
    const show = async (label) => {
      for (let k = 0; k < 60 && s.hilight_blink?.(); k++) { s.idle_slice(lab.lab_time() + 50e6); s.frame(); }
      ok(!s.hilight_blink?.(), `${MODEL}, ${label}: the highlight warning's blink never ends`);
      if (out) { const { pngRaw } = await import('../host/server.mjs'); fs.writeFileSync(`${out}/${MODEL}-${label}.png`, pngRaw(...s.frame('boundary', true))); }
      return s.frame();
    };
    // LEFT to the picture n of the seven
    const leftTo = (n, ms) => {
      for (let k = 0; k < 8 && cam.shown().number !== n; k++) press('left', ms);
      if (cam.shown().number !== n) throw new Error(`LEFT pressed 8 times: ${name()} shows file ${cam.shown().number}, not ${n}`);
    };
    press('s1');
    press('play', 1500);
    ok(cam.card_images() === 7 && s.scene === null, `${MODEL}: ${cam.card_images()} pictures in the second session, the scene ${s.scene}`);
    // INFO's detail view before PLAY has shown the pictures: the size its still information has for each, as LEFT
    // reaches it for the first time (0 x 0 for the two not shown)
    const sizes = [], still = cam.still_record;
    cam.still_record = function (info, img, kind) { still.call(this, info, img, kind); if (img) sizes.push([img.number, lab.sim.read(info + SIZE_AT, 4)]); };
    press('info');
    for (let k = 0; k < 7; k++) press('left', 600);
    delete cam.still_record;
    const first = new Map(sizes.map(([n, b]) => [n, `${b[0] | b[1] << 8}x${b[2] | b[3] << 8}`]).reverse()), size_of = (n) => { if (n >= 6) return '0x0'; const d = decodeJpeg(files[n - 1] ?? card_file(n)); return `${d.width}x${d.height}`; };
    ok(first.size === 7 && [...first].every(([n, v]) => v === size_of(n)), `${MODEL}, INFO before PLAY's walk: ${JSON.stringify([...first])}`);
    for (let k = 0; k < 6 && !/DISP_SIMPLE/.test(name()); k++) press('info');
    leftTo(7, 600);
    for (const info of [false, true]) {
      if (info) { press('info'); ok(/DISP_DETAIL/.test(name()), `${MODEL}: INFO: ${name()}`); }
      const box = info ? BOX[MODEL] ?? BOX_720 : null, where = info ? 'INFO' : 'PLAY';
      ok(JSON.stringify(cam.play_box?.box) === JSON.stringify(box ?? [cam.play_box.screen[0] / 2, cam.play_box.screen[1] / 2, ...cam.play_box.screen]), `${MODEL}, ${where}: the box asked ${JSON.stringify(cam.play_box)}`);
      for (let k = 0; k < 7; k++) {
        const img = cam.shown(), decodes = cam.pictures.decodes, vol = openVolume((lba, n) => card.read(lba, n)), n = img.number;
        const bytes = vol.data(vol.find(`${dir}/P101${String(n).padStart(4, '0')}.JPG`)), f = await show(`${where}-${n}`);
        if (n >= 6) {
          const dark = f[2].filter((c) => (c & 255) === GREY).length / f[2].length, u = pl.session.status().camapp.play_unshown;
          ok(dark > (info ? 0.7 : 0.9) && u && (n === 6 ? /Orientation is 2/ : /decodeJpeg/).test(u.why), `${MODEL}, ${where}: file ${n}: ${(100 * dark).toFixed(0)}% the display's grey, ${JSON.stringify(u)}`);
        } else {
          const d = decodeJpeg(bytes), q = UPRIGHT[readExif(bytes)?.ifd0.get(0x112) ?? 1];
          const [r, turned, again] = [q, (q + 2) & 3, q].map((turns) => compare(f, d, turns, box));
          console.log(`${MODEL} ${where} file ${n}: ${d.width} x ${d.height}, ${q} turns: ${say(r)}; turned over: ${say(turned)}`);
          // (twice in some 200, on a very busy computer, the first comparison came out as the second's, which no frame can
          // give; the cause is not known. The same calculation twice tells that from a wrong picture)
          ok(say(r) === say(again), `${MODEL}, ${where}: file ${n}: the same comparison twice: ${say(r)}, then ${say(again)}`);
          ok(good(r) && !pl.session.status().camapp.play_unshown, `${MODEL}, ${where}: file ${n}, ${q} quarter turns: ${say(r)}`);
          ok(n === 1 || wrong(turned), `${MODEL}, ${where}: control, file ${n} turned over: ${say(turned)}`);
        }
        s.idle_slice(lab.lab_time() + 300e6); s.frame();
        ok(cam.pictures.decodes === decodes, `${MODEL}, ${where}: file ${n} decoded again while shown (${decodes} to ${cam.pictures.decodes})`);
        press('left', 900);
      }
    }
    // the index view from INFO's detail view (4.8.47): the same files in the cells of its page, each decoded once however
    // often the page is drawn; then the detail view again, whose place the GUI's request 8 names there; then the picture
    // of Orientation 6 at two times (4.8.48): the middle of it as turned, which fills the display (900 x 1200 of E143's
    // 900 x 600). Six files are decoded: the progressive one is not, and Orientation 2 is refused after its decode
    const [into, back] = indexKeys(MODEL), plus = ZOOM_KEYS[MODEL] ?? 'main_dial:+1', at0 = cam.pictures.decodes;
    press(into);
    const ix = cam.play_index, page = await show('index'), images = ix.images(cam.play_list.length), at1 = cam.pictures.decodes;
    images.forEach((i, k) => {
      if (i === null) return;
      const { x, y, w, h } = ix.cells[k], n = cam.play_list[i].number, cell = [x + w / 2, y + h / 2, w, h];
      if (n >= 6) {                                                        // (refused: the cell is the grey one without a picture)
        let grey = 0, all = 0;
        for (let v = Math.ceil(y) + 2; v < y + h - 2; v++) for (let u = Math.ceil(x) + 2; u < x + w - 2; u++) { all++; if ((page[2][v * page[0] + u] & 255) === GREY) grey++; }
        ok(all > 1000 && grey / all > 0.9, `${MODEL}, the index view: file ${n} shows a picture: ${(100 * grey / all).toFixed(0)}% of its cell the grey`);
        return;
      }
      const bytes = files[n - 1] ?? card_file(n), d = decodeJpeg(bytes), q = UPRIGHT[readExif(bytes)?.ifd0.get(0x112) ?? 1], r = compare(page, d, q, cell), turned = compare(page, d, (q + 2) & 3, cell);
      console.log(`${MODEL} index view, file ${n}: ${say(r)}; turned over: ${say(turned)}`);
      ok(r.mean < 2 * NEAR && r.far < 0.2 && (n === 1 || wrong(turned)), `${MODEL}, the index view: file ${n}, ${q} quarter turns: ${say(r)}; turned over: ${say(turned)}`);
    });
    s.playview_again();
    ok(images.filter((i) => i !== null).length === 7 && at1 - at0 <= 6 && cam.pictures.decodes === at1, `${MODEL}, the index view: ${images} drawn with ${at1 - at0} decodes, again with ${cam.pictures.decodes - at1}`);
    press(back);
    leftTo(3, 900);
    const six = decodeJpeg(files[2]), box = BOX[MODEL] ?? BOX_720, again = compare(await show('INFO-again'), six, 1, box);
    ok(/DISP_DETAIL/.test(name()) && good(again), `${MODEL}: ${name()} after the index view: file 3 in INFO's box: ${say(again)}`);
    press(plus);
    const f2 = await show('zoom'), [ZW, ZH] = f2, nav = cam.play_nav ?? [0, 0, 0, 0], [vw, vh] = cam.play_view;
    let zn = 0, zfar = 0;
    for (let y = 1; y < ZH; y += 3) for (let x = 1; x < ZW; x += 3) {
      if (Math.abs((x + 0.5) * vw / ZW - nav[0]) <= nav[2] / 2 + 3 && Math.abs((y + 0.5) * vh / ZH - nav[1]) <= nav[3] / 2 + 3) continue;
      // two display heights are the turned picture's 960 lines
      const u = 0.5 + (x + 0.5 - ZW / 2) * (1.5 * ZH / ZW) * (960 / (2 * ZH)) / 720, v = 0.5 + (y + 0.5 - ZH / 2) / (2 * ZH), c = f2[2][y * ZW + x], px = [c & 255, c >> 8 & 255, c >> 16 & 255];
      if (u > 0.01 && u < 0.99) { zn++; if (pixelAt(six, 1, u, v).some((e, k) => Math.abs(e - px[k]) > 2 * FAR)) zfar++; }
    }
    console.log(`${MODEL} ${name()}, file 3 at ${cam.play_zoom.mag} times: ${(100 * zfar / zn).toFixed(1)}% far`);
    ok(/ZOOM_MODE/.test(name()) && cam.play_zoom.mag === 2 && zfar / zn < 0.15, `${MODEL}: ${name()}, file 3 at ${cam.play_zoom.mag} times: ${(100 * zfar / zn).toFixed(1)}% far from the turned picture's middle`);
    press('play', 1500);
    if (!/PLAY/.test(name())) press('play', 1500);
    for (let k = 0; k < 6 && !/DISP_SIMPLE/.test(name()); k++) press('info');
    ok(/DISP_SIMPLE/.test(name()), `${MODEL}: PLAY behind the enlarged view: ${name()}`);
    // PER_ROTATE's getter: the camera on its side (what a shot taken so would have, 8 or 6) turns the picture with it,
    // and setting 89, MODE_ORIENTATION_ROTATE_ONOFF, at 0 turns none
    ok(!!s.acc?.rotate === !NO_ROTATE.has(MODEL), `${MODEL}: PER_ROTATE ${s.acc?.rotate ? 'runs' : 'does not run'}`);
    if (s.acc?.rotate) {
      leftTo(3, 900);
      const d = decodeJpeg(files[2]);
      for (const [roll, pose, on, q] of [[52, 8, 1, 2], [-52, 6, 1, 0], [180, 3, 1, 3], [0, 1, 0, 0], [0, 1, 1, 1]]) {
        s.tilt_input(roll, 0); s.idle_slice(lab.lab_time() + 1200e6);
        s.set(89, on); press('left', 900); press('right', 900);
        const r = compare(await show(`roll${roll}-${on}`), d, q, null), got = s.acc.rotation().exif;
        console.log(`${MODEL} rolled ${roll}, setting 89 ${on}, ${name()}: Orientation 6 with the camera at ${got}, ${q} turns: ${say(r)}`);
        ok(got === pose && good(r), `${MODEL}, rolled ${roll}, setting 89 at ${on}: Orientation 6 with the camera at ${got}, ${q} turns: ${say(r)}`);
      }
    }
    ok(pl.stand_ins_in_use().some((x) => x === 'H-REQ' || x === 'S-K3IMG') && !pl.stand_ins_in_use().includes('S-SCENE'), `${MODEL}: the stand-ins: ${pl.stand_ins_in_use().filter((x) => /REQ|K3IMG|SCENE/.test(x))}`);
    press('play', 1500);
    const after = (await show('after'))[2], grey = after.filter((c) => (c & 255) === GREY).length / after.length;
    ok(!s.playview_hold && s.lv === null && grey > 0.8, `${MODEL}: after playback (${name()}) the plane is ${s.playview_hold ? 'held' : 'free'}, ${(100 * grey).toFixed(0)}% of the display its grey`);
  } catch (e) { ok(false, `${MODEL}, the second session: ${e.stack.slice(0, 900)}`); }
  const turns = !!one.s.acc?.rotate;
  try { one.pl.close_session(); } catch { /* closed */ }
  if (!turns) return { checks, bad };
  // shots of the camera on its side (PER_ROTATE's getter): the file's Orientation says it, so PLAY with the camera as
  // it was shows the picture as taken, and level upright
  one = open();
  try {
    const { pl, s, lab, press } = one, cam = s.camapp, tilt = (roll) => { s.tilt_input(roll, 0); s.idle_slice(lab.lab_time() + 1200e6); };
    press('s1');
    pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    s.idle_slice(lab.lab_time() + 500e6);
    for (const [roll, pose, level] of [[52, 8, 3], [-52, 6, 1], [0, 1, 0]]) {
      tilt(roll);
      press('s1'); press('s2');
      const im = cam.images.at(-1), vol = openVolume((lba, k) => card.read(lba, k)), bytes = vol.data(vol.find(im.file.path.split('\\').slice(1).join('/')));
      const tag = readExif(bytes).ifd0.get(0x112);
      press('play', 1500);
      const there = [s.acc.rotation().exif, cam.play_quarters, cam.shown().number === im.number], as = compare(s.frame(), decodeJpeg(bytes), 0, null);
      tilt(0);
      press('left', 900); press('right', 900);
      const flat = [cam.play_quarters, cam.shown().number === im.number], upright = compare(s.frame(), decodeJpeg(bytes), level, null);
      press('play', 1500);
      ok(tag === pose && JSON.stringify([there, flat]) === JSON.stringify([[pose, 0, true], [level, true]]) && good(as) && good(upright),
        `${MODEL}, a shot with the camera rolled ${roll}: Orientation ${tag}, want ${pose}; shown so ${there}: ${say(as)}; level ${flat}: ${say(upright)}`);
    }
  } catch (e) { ok(false, `${MODEL}, the shots on its side: ${e.stack.slice(0, 900)}`); }
  try { one.pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf('--out'), units = process.argv.includes('--units');
  const r = units ? playFileUnits() : await playFileSession(at > 0 ? process.argv[at + 1] : null);
  console.log(`playback's picture from its file${units ? ', units' : ''}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
