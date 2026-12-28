// The user's own photos in playback (docs/hle-gaps/4.8.md 4.8.43): web/photo.mjs, and the firmware's play module on
// files put on a card it formatted. Every picture is generated here.
//   photoUnits        without firmware: cameraPhoto's file read by the independent readers (refs/exif.mjs,
//                     refs/jpeg.mjs): the APP1 right after SOI, the picture's size and the date in it, the thumbnail of
//                     160 x 120 near the picture's own means, the scan's bytes untouched; a file with an Exif header
//                     returned as it is; a 4:4:4, a progressive and a cut file, one with other Huffman tables than the
//                     camera's parse takes, one with a fill byte before a segment, one with no room for the header and
//                     a wrong date refused
//   playPhotoSession  (firmware; E143 by default, OM_EMU_MODEL E146 or E147) under control camapp 3, PLAY and the left
//                     arrow over six files: a 4:2:0 one through the helper; a 4:2:2 one above 0x80000 bytes through
//                     the helper, decoded in at least three parts, so that the go on with a part that is not the last
//                     runs (4.1.51); bin/card.mjs put --photo on that card; a 4:2:0 one of 1023 x 683, which
//                     MAIN+1 then enlarges; a 4:2:2 one of 1000 x 667, whose full-size decode OK runs; each view's
//                     bytes the test's own computation from the independent decoder's samples (rows420, expectedView).
//                     Controls: the first file as it was, without the header, shows no picture (ID_ST_NO_PICTURE), and
//                     a 4:4:4 one behind the helper's header stops the session by the codec's name
//   node emu/test/test_playphoto.mjs [--session]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cameraPhoto } from '../web/photo.mjs';
import { readExif, jpegSegments } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { encodeJpeg as encodeOneTable, picture, expectedView, rows420 } from './test_imgpipe.mjs';

const DATE = '2026:12:23 10:20:30', BIG = 0x80000, PIECE = 0x40000;
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
// a helper's file cut behind its APP1: the segments of the picture itself
const app1End = (file) => { const s = jpegSegments(file)[1]; return s.at + 2 + s.length; };
// the encoder's stream with its two Huffman tables under the ids 1 too: the camera's parse asks for all four
export function encodeJpeg(...a) {
  const b = encodeOneTable(...a), segs = jpegSegments(b), sos = segs.at(-1).at;
  const more = segs.filter((s) => s.marker === 0xc4).flatMap((s) => { const c = [...b.subarray(s.at, s.at + 2 + s.length)]; c[4] |= 1; return c; }), out = new Uint8Array(b.length + more.length);
  out.set(b.subarray(0, sos)); out.set(more, sos); out.set(b.subarray(sos), sos + more.length);
  return out;
}
// the picture with noise of n levels in Y, so that its stream is long
export function noisy(w, h, n) {
  const p = picture(w, h);
  let seed = 12345;
  for (let i = 0; i < p[0].length; i++) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; p[0][i] = Math.max(0, Math.min(255, p[0][i] + (seed >>> 24) % n - (n >> 1))); }
  return p;
}

export function photoUnits() {
  const t = tester(), { ok } = t;
  const [w, h] = [320, 180], pic = picture(w, h);
  for (const [sampling, name] of [[[2, 2], '4:2:0'], [[2, 1], '4:2:2']]) {
    const plain = encodeJpeg(w, h, pic, sampling, 3), r = cameraPhoto(plain, { date: DATE }), segs = jpegSegments(r.bytes), x = readExif(r.bytes);
    ok(r.sampling === name && r.width === w && r.height === h && !r.had_exif && segs[1].marker === 0xe1 && segs[1].at === 2 && same(r.bytes.subarray(app1End(r.bytes)), plain.subarray(2)),
      `${name}: the APP1 follows SOI (${segs.slice(0, 3).map((s) => s.marker.toString(16))}) and the picture's own segments are untouched`);
    ok(x.exif.get(0xa002) === w && x.exif.get(0xa003) === h && x.exif.get(0x9003) === DATE && x.ifd0.get(0x132) === DATE && x.ifd0.get(0x112) === 1 && x.makernote === null,
      `${name}: the header's size ${x.exif.get(0xa002)} x ${x.exif.get(0xa003)}, dates ${x.exif.get(0x9003)}, ${x.ifd0.get(0x132)}`);
    // the thumbnail: 160 x 90 of the picture from row 15, black above and below, each sample near its 2 x 2 pixels'
    // mean
    const at = 12 + x.ifd1.get(0x201), th = decodeJpeg(r.bytes.subarray(at, at + x.ifd1.get(0x202))), y = th.components[0].samples, src = decodeJpeg(plain).components[0];
    let err = 0, bars = 0;
    for (let j = 0; j < 90; j++) for (let i = 0; i < 160; i++) { const o = 2 * j * w + 2 * i, m = (src.samples[o] + src.samples[o + 1] + src.samples[o + w] + src.samples[o + w + 1]) / 4; err += Math.abs(y[(15 + j) * 160 + i] - m); }
    for (let i = 0; i < 160 * 8; i++) bars = Math.max(bars, y[i], y[y.length - 1 - i]);
    ok(th.width === 160 && th.height === 120 && err / 14400 < 6 && bars < 8, `${name}: the thumbnail ${th.width} x ${th.height}, ${(err / 14400).toFixed(2)} levels from the picture on average, its bars at most ${bars}`);
    const again = cameraPhoto(r.bytes, { date: '2001:01:01 00:00:00' });
    ok(again.had_exif && again.bytes === r.bytes, `${name}: a file with an Exif header is returned as it is`);
  }
  // a JFIF APP0 goes, another segment stays; without a date no date tag
  const plain = encodeJpeg(w, h, pic, [2, 2], 3), app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0], com = [0xff, 0xfe, 0, 4, 0x68, 0x69];
  const j = cameraPhoto(Uint8Array.from([0xff, 0xd8, ...app0, ...com, ...plain.subarray(2)])), xj = readExif(j.bytes);
  ok(same(j.bytes.subarray(app1End(j.bytes)), Uint8Array.from([...com, ...plain.subarray(2)])) && !xj.exif.has(0x9003) && !xj.ifd0.has(0x132), 'the JFIF APP0 is left out, a comment kept, and no date is made up');
  const refused = (bytes, re, o) => { try { cameraPhoto(bytes, o); return 'no error'; } catch (e) { return e instanceof RangeError && re.test(e.message) ? '' : e.message; } };
  const prog = Uint8Array.from(plain); prog[prog.indexOf(0xc0, 2)] = 0xc2;
  for (const [name, r] of [['a 4:4:4 file', refused(encodeJpeg(w, h, pic, [1, 1], 3), /sampling 1x1,1x1,1x1/)], ['a progressive file', refused(prog, /SOF2/)], ['a cut file', refused(plain.subarray(0, 5000), /the data ends before/)],
    ['a file with two Huffman tables', refused(encodeOneTable(w, h, pic, [2, 2], 3), /DC 1: none; AC 1: none.*jpegtran/)], ['a file with a fill byte before its scan', refused(Uint8Array.from([...plain.subarray(0, jpegSegments(plain).at(-1).at), 0xff, ...plain.subarray(jpegSegments(plain).at(-1).at)]), /fill byte before the segment.*jpegtran/)],
    ['a file with an Exif header and one', refused((() => { const b = cameraPhoto(plain).bytes; return Uint8Array.from([0xff, 0xd8, 0xff, ...b.subarray(2)]); })(), /fill byte before the segment at 2,/)], ['a header area without room', refused(Uint8Array.from([0xff, 0xd8, 0xff, 0xfe, 0xff, 0xff, ...new Array(65533).fill(0), ...plain.subarray(2)]), /bytes for the Exif header/)],
    ['a file that is no JPEG', refused(new Uint8Array(100), /no SOI/)], ['a date in another form', refused(plain, /the date/, { date: '2026-12-23' })]]) ok(r === '', `${name} is refused: ${r}`);
  // a file with an Exif header of its own whose scan starts past the header area: the camera would show its thumbnail
  const own = cameraPhoto(plain).bytes, e = app1End(own), app2 = new Uint8Array(40000).fill(0x20), put2 = (n) => Uint8Array.from([...own.subarray(0, e), ...new Array(n).fill(app2).flatMap((x) => [...x]), ...own.subarray(e)]);
  app2.set([0xff, 0xe2, 0x9c, 0x3e]);
  ok(cameraPhoto(put2(1)).had_exif && refused(put2(2), /scan starts at byte \d+, past the header area of 66560/) === '', `a long header of the file's own is refused: ${refused(put2(2), /past the header area/)}`);
  return { checks: t.checks, bad: t.bad };
}

// bin/card.mjs put --photo on a card (its file) the caller made: the file on it is the helper's, dated by the stamp
function photoCli(ok, card, plain, wrong) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'om-emu-photo-')), P = (n) => path.join(tmp, n);
  const run = (...args) => { const r = spawnSync(process.execPath, [new URL('../bin/card.mjs', import.meta.url).pathname, ...args], { encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
  try {
    fs.writeFileSync(P('c.omsd'), card); fs.writeFileSync(P('a.jpg'), plain); fs.writeFileSync(P('b.jpg'), wrong);
    const put = run('put', P('c.omsd'), P('a.jpg'), 'DCIM/100OMSYS/P1010001.JPG', '--photo', '--stamp', '2026-12-23T10:20:30'), get = run('get', P('c.omsd'), 'DCIM/100OMSYS/P1010001.JPG', P('o.jpg'));
    ok(put[0] === 0 && /, 4:2:0, an Exif header and a thumbnail put before it/.test(put[1]) && get[0] === 0 && same(new Uint8Array(fs.readFileSync(P('o.jpg'))), cameraPhoto(plain, { date: DATE }).bytes), `card.mjs put --photo: ${put[0]} ${put[1].trim()}`);
    const no = run('put', P('c.omsd'), P('b.jpg'), 'DCIM/100OMSYS/P1010002.JPG', '--photo');
    ok(no[0] === 1 && /sampling 1x1/.test(no[1]), `card.mjs put --photo refuses a 4:4:4 file: ${no[0]} ${no[1].trim()}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

export async function playPhotoSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { cardImage } = await import('../src/lab/sdcard.mjs');
  const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', NONE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE';
  const { card } = await formatCard();
  const plain = encodeJpeg(960, 720, picture(960, 720), [2, 2], 4), small = picture(480, 360), full = encodeJpeg(480, 360, small, [1, 1], 12);
  photoCli(ok, cardImage(card), plain, full);
  const photo = cameraPhoto(plain, { date: DATE }).bytes, big = cameraPhoto(encodeJpeg(1080, 720, noisy(1080, 720, 40), [2, 1], 5), { date: DATE }).bytes;
  const odd = cameraPhoto(encodeJpeg(1023, 683, picture(1023, 683), [2, 2], 4), { date: DATE }).bytes;
  const tall = cameraPhoto(encodeJpeg(1000, 667, picture(1000, 667), [2, 1], 4), { date: DATE }).bytes;
  // (the 4:4:4 file behind the header of a 4:2:0 one of its size)
  const half = cameraPhoto(encodeJpeg(480, 360, small, [2, 2], 12), { date: DATE }).bytes, files = [Uint8Array.from([...half.subarray(0, app1End(half)), ...full.subarray(2)]), plain, tall, odd, big, photo];
  cardPut(card, files.map((bytes, i) => ({ path: `DCIM/100OMSYS/P101000${i + 1}.JPG`, bytes })));
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, pm = ca.play_native, unit = pm.unit, bus = lab.sim.m.devices.bus;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    // the module shows the thumbnail first and decodes the file once it is read (X), so a view is waited for by its
    // size
    const shown = (w) => { for (let k = 0; k < 40 && !([w, w & ~1].includes(pm.decodes.at(-1)?.width) && !unit.busy()); k++) idle(100); idle(200); };
    const press = (k) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(400); };
    const cut = (pic, w, h) => ({ ...pic, width: w, height: h, components: pic.components.map((c, i) => { const cw = i ? w >> 1 : w; return { ...c, width: cw, height: h, samples: Uint8Array.from({ length: cw * h }, (_, k) => c.samples[Math.floor(k / cw) * c.width + k % cw]) }; }) });
    for (const [key, file, name, label, size, parts, width] of [['play', photo, 'the 4:2:0 photo', 'A-IMGPIPE-20', [800, 600], 1, 960], ['left', big, `the file of ${big.length} bytes`, null, [900, 600], 3, 1080], ['left', odd, 'the 1023 x 683 photo', 'A-IMGPIPE-21', [898, 600], 1, 1023], ['left', tall, 'the 1000 x 667 photo', null, [900, 600], 1, 1000]]) {
      const before = pl.stand_ins_in_use().includes(label);
      press(key); shown(width);
      const dec = pm.decodes.at(-1), run = unit.last(), row = 2 * run.dst_width, got = new Uint8Array(row * run.dst_height);
      for (let y = 0; y < run.dst_height; y++) bus.read(run.dst + y * run.pitch, got, y * row, row);
      const raw = decodeJpeg(file), as = file === big || file === tall ? raw : rows420(raw), oddx = raw.width & 1, pic = oddx || run.height !== raw.height ? cut(as, raw.width - oddx, run.height) : as;
      const want = expectedView(pic, ...size, run.taps[0], run.reduction ?? null, false, null, [0, run.height & 1]).out, wrong = want.length === got.length ? got.reduce((a, b, i) => a + (b !== want[i] ? 1 : 0), 0) : -1;
      ok(s.status().gui_name === SINGLE && (parts > 1 ? dec.parts >= parts && file.length > BIG && run.stops === dec.parts - 1 : (dec.parts ?? 1) <= Math.ceil(file.length / PIECE)) && run.bytes === file.length && wrong === 0,
        `${MODEL}: ${key}, ${name}: ${s.status().gui_name}, ${dec.width} x ${dec.height} (format ${dec.format}) in ${dec.parts ?? 1} part(s) to ${run.dst_width} x ${run.dst_height}, ${run.bytes} of ${file.length} bytes; ${wrong} of ${want.length} bytes differ from the reference's`);
      if (label) ok(!before && pl.stand_ins_in_use().includes(label), `${MODEL}: ${name}: ${label} in use with it (${before}, ${pl.stand_ins_in_use().includes(label)})`);
      if (file === odd) {                          // MAIN+1 and back: from the work buffer, which holds the pairs
        const n = unit.log.length;
        s.dial_input('main', 1); idle(1500);
        const z = unit.log.slice(n), zoom = s.status().gui_name;
        s.dial_input('main', -1); idle(1500);
        ok(/ZOOM_MODE2/.test(zoom) && z.some((r) => r.memory && r.width === 1024) && z.some((r) => JSON.stringify(r.reduced) === '[256,170]') && s.status().gui_name === SINGLE, `${MODEL}: MAIN+1 on ${name}: ${zoom}, ${JSON.stringify(z.map((r) => [r.width, r.height, r.reduced]))}, back at ${s.status().gui_name}`);
      }
      if (file === tall) {                         // OK: the full-size decode, every row of it, and out again
        const n = unit.log.length, Y = raw.components[0];
        press('ok'); idle(1200);
        const f = unit.log.slice(n).find((r) => r.full), got1 = new Uint8Array(2000), off = f ? [0, 665, 666].map((y) => { bus.read(f.dst + y * f.pitch, got1); return got1.reduce((a, b, i) => a + (i % 2 === 0 && b !== Y.samples[y * 1000 + (i >> 1)] ? 1 : 0), 0); }) : null;
        const wizard = s.status().gui_name;
        press('menu'); idle(1200);
        ok(/WIZARD/.test(wizard) && f.dst_height === 667 && off.every((x) => x === 0) && s.status().gui_name === SINGLE, `${MODEL}: OK on ${name}: ${wizard}, the full-size decode ${f?.dst_width} x ${f?.dst_height}, its rows 0, 665 and 666 (${off} samples differ), back at ${s.status().gui_name}`);
      }
    }
    const runs = unit.runs;
    press('left'); idle(1500);
    ok(s.status().gui_name === NONE && unit.runs === runs, `${MODEL}: the control, the first file without the header: ${s.status().gui_name}, ${unit.runs - runs} decodes`);
    let stop = '';
    try { press('left'); shown(480); } catch (e) { stop = e.message; }
    ok(/the stream's sampling 1x1,1x1,1x1 is not 4:2:2/.test(stop), `${MODEL}: the control, a 4:4:4 file, stops by name: ${stop ? stop.slice(-400) : s.status().gui_name}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.message.slice(-800)}`); }
  finally { try { pl.close_session(); } catch { /* stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const u = photoUnits(), r = process.argv.includes('--session') ? await playPhotoSession() : null;
  console.log(`a plain JPEG for playback (web/photo.mjs): ${u.checks - u.bad.length}/${u.checks}${r ? `; the user's photos in play: ${r.checks - r.bad.length}/${r.checks}` : ''}`);
  [...u.bad, ...(r?.bad ?? [])].forEach((x) => console.log('  ', x));
  process.exit(u.bad.length || r?.bad.length ? 1 : 0);
}
