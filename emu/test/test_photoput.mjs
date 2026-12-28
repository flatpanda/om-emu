// Pictures put on the running camera's card (the Player's cardput input, POST /api/card/file, a session's card-put: and
// card-photo: tokens, the pages' Add pictures).
//   photoputUnits    without firmware: the next DCF name (src/lab/cardfs.mjs nextDcfPath) on FAT32 and exFAT: an empty
//                    card, after the highest number whatever its extension, in the highest directory, after 9999, none
//                    left after 999-9999; a put that does not replace; the input's checks before the card is touched
//                    (Player.put_files); a saved session and its replay's note (src/lab/sessionfile.mjs)
//   photoputSession  (firmware; E143 by default, OM_EMU_MODEL E146 or E147) a session script (host/session.mjs) that
//                    starts with the slot empty: a put on the blank card refused; with the card in, a JPEG put while
//                    the camera shoots, which PLAY shows (the view the independent decoder's, as test_playphoto.mjs
//                    compares it; control: another picture's view differs); a second one put during playback, under the
//                    next number, and shown; the camera's own next picture numbered after them; the volume whole by
//                    the independent reader; a taken name refused with the card as it was; the log's entry without
//                    the files' bytes
//   addphotoUnits    without firmware: web/addphotos.mjs (the pages' Add pictures): the Huffman tables' numbers of codes,
//                    a picture of the test's own encoded and read back by the independent decoder, the size a picture is
//                    converted at, the Exif date read (either byte order; a header cut anywhere gives none and does not
//                    throw), what goes as it is and what is converted and why, a file no browser reads
//   photoputBrowser  (firmware E143 and Chrome) play.html on bin/play.mjs and index.html in headless Chrome: files
//                    dropped on the page as the browser delivers them (CDP Input.dispatchDragEvent) and chosen with the
//                    button: a PNG, a JPEG with a restart interval and one the camera takes as it is are added, listed
//                    and each shown by PLAY (the screen's pixels against the picture's; control: another's); the page
//                    is still there and prevents the browser's answer to a drop (control: without its handlers); a file
//                    that is no picture named with its reason; the kept card holds them after a restart; a saved
//                    session replays without them and says so
//   cardmoveUnits    without firmware: web/zip.mjs read back by a reader of this test's own (the central directory, each
//                    local header, the CRC-32 by node's zlib; control: a changed byte), its refusals; the copy of the
//                    card read in parts (Player.card_copy, card_part): a camera that writes, a copy that is gone
//   cardmoveBrowser  (firmware E143 and Chrome) both pages: Download all's zip holds the files as /api/card/file gives
//                    them, and unzip -t agrees where the computer has it; Save the card's file lists the same files with
//                    bin/card.mjs and starts bin/session.mjs --card, whose PLAY shows the picture. index.html: a card
//                    made with bin/card.mjs new and put starts it (Card file), is played and kept; a damaged one is
//                    refused with the kept card as it was; with a card kept it asks: kept, or saved and replaced;
//                    Forget the kept card saves it first when asked to
//   node emu/test/test_photoput.mjs [--session] [--browser] [--move]      (no part named: the units)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { SdCard, SECTOR, cardImage } from '../src/lab/sdcard.mjs';
import { openCardFs, cardPut, nextDcfPath } from '../src/lab/cardfs.mjs';
import { sessionFile, replayCards } from '../src/lab/sessionfile.mjs';
import { cameraPhoto } from '../web/photo.mjs';
import { ZipWriter } from '../web/zip.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { jpegSegments } from '../refs/exif.mjs';
import { jpegOfRgba, HUFF, fitted, exifDate, fileDate, cardPicture } from '../web/addphotos.mjs';
import { pngRgba } from '../host/server.mjs';
import { notRun } from './testrun.mjs';
import { buildFat32, buildExfat } from './test_storage.mjs';
import { picture, expectedView, rows420 } from './test_imgpipe.mjs';
import { encodeJpeg } from './test_playphoto.mjs';
import { testCards } from '../checks/lib/cardenv.mjs';

export const EMU = path.resolve(new URL('..', import.meta.url).pathname);
export const tester = () => { const bad = []; let checks = 0; return { bad, notes: [], get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); return !!c; } }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify, sha = (b) => createHash('sha256').update(b).digest('hex');
const said = (fn) => { try { fn(); return 'no error'; } catch (e) { return e.message; } };
// the files' paths by the independent reader
export const tree = (vol, at = null, dir = '') => vol.list(at).flatMap((e) => (['.', '..'].includes(e.short) ? [] : e.dir ? tree(vol, e, `${dir}${e.name}/`) : [dir + e.name]));
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const NAMES = { folder: 'OMSYS', file: 'P101' };

export async function photoputUnits() {
  const t = tester(), { ok } = t;
  for (const [kind, build] of [['FAT32', buildFat32], ['exFAT', buildExfat]]) {
    const v = build(), dev = { read: v.read, write: (lba, b) => v.disk.set(b, lba * SECTOR) }, w = openCardFs(dev), one = new Uint8Array(700).fill(7);
    for (const e of w.names('DCIM')) for (const f of w.names(`DCIM/${e.name}`)) w.rm(`DCIM/${e.name}/${f.name}`);
    const top = w.names('DCIM').filter((e) => e.dir).map((e) => e.name), clean = top.length === 0 || top.every((n) => /^100/.test(n));
    const dir = top.at(-1) ?? '100OMSYS', next = () => nextDcfPath(w, NAMES);
    ok(clean && next() === `DCIM/${dir}/P1010001.JPG`, `${kind}: a card with no picture: ${next()} (${top})`);
    w.put(`DCIM/${dir}/P1010007.ORF`, one); w.put(`DCIM/${dir}/ABCD0003.JPG`, one); w.put(`DCIM/${dir}/README.TXT`, one);
    ok(next() === `DCIM/${dir}/P1010008.JPG`, `${kind}: after the highest number, whatever its extension: ${next()}`);
    const listed = tree(openVolume(dev.read)).filter((p) => p.startsWith(`DCIM/${dir}/`)).map((p) => p.split('/').pop()).sort();
    ok(J(w.names(`DCIM/${dir}`).map((e) => e.name).sort()) === J(listed) && w.names('NOPE').length === 0, `${kind}: names() is the independent reader's list: ${w.names(`DCIM/${dir}`).map((e) => e.name)} / ${listed}`);
    w.put('DCIM/123ABCDE/XYZ_0041.JPG', one); w.put('DCIM/099OTHER/P1019000.JPG', one);
    ok(next() === 'DCIM/123ABCDE/P1010042.JPG', `${kind}: in the highest DCF directory: ${next()}`);
    w.put('DCIM/123ABCDE/P1019999.JPG', one);
    ok(next() === 'DCIM/124OMSYS/P1010001.JPG', `${kind}: after 9999: ${next()}`);
    const at = sha(v.disk), no = said(() => w.put('DCIM/123ABCDE/P1019999.JPG', new Uint8Array(3), { replace: false }));
    ok(/P1019999\.JPG is on the card already/.test(no) && sha(v.disk) === at, `${kind}: a put that does not replace: ${no}`);
    w.put('DCIM/999OMSYS/P1019999.JPG', one);
    ok(/no DCF number left/.test(said(next)) && openVolume(dev.read).check().length === 0, `${kind}: none after 999-9999: ${said(next)}`);
  }
  ok(/blank/.test(said(() => cardPut(new SdCard(), [{ bytes: new Uint8Array(3) }], { names: NAMES }))), 'a blank card is refused');
  // the input's checks
  const { Player } = await import('../src/lab/player.mjs');
  const files = (f, more) => Player.prototype.put_files.call({ env: { createHash } }, { type: 'cardput', files: f, ...more }), b64 = (b) => Buffer.from(b).toString('base64');
  const good = files([{ base64: b64('abc') }, { path: 'A/B.TXT', base64: b64('d'), date: '2026:12:01 09:08:07' }]);
  ok(good.length === 2 && good[0].path === null && Buffer.from(good[0].bytes).toString() === 'abc' && good[0].sha256 === sha('abc') && good[1].path === 'A/B.TXT' && good[1].stamp.date === ((46 << 9) | (12 << 5) | 1), `the files read: ${J(good.map((f) => [f.path, f.bytes.length, f.stamp]))}`);
  for (const [f, re] of [[null, /a list of 1 to 100/], [[], /a list of 1 to 100/], [new Array(101).fill({ base64: 'YQ==' }), /a list of 1 to 100/], [[{ path: 3, base64: 'YQ==' }], /not a card path/], [[{ path: 'A' }], /A: base64 is not/], [[{ base64: '%%' }], /file 1: base64 is not/], [[{ base64: '' }], /base64 is not/],
    [[{ base64: b64(new Uint8Array((16 << 20) + 1)) }], /past the 16777216 of one file/], [new Array(5).fill({ base64: b64(new Uint8Array(15 << 20)) }), /more than 67108864 bytes together/], [[{ base64: 'YQ==', date: '2026-12-01' }], /is not YYYY:MM:DD/], [[{ base64: 'YQ==', date: '1979:01:01 00:00:00' }], /1980 to 2107/]]) {
    const e = said(() => files(f));
    ok(re.test(e), `refused, ${re}: ${e.slice(0, 200)}`);
  }
  // the saved session: the names and digests go into it, a replay says what is not there
  const entry = { seq: 1, idx: 1, lab_ns: 5, input: { type: 'cardput', files: [{ path: 'DCIM/100OMSYS/P1010001.JPG', size: 3, sha256: sha('abc') }], client: 'x' }, record: null, frame: null };
  const doc = sessionFile({ args: {}, model: 'E143', card: { sectors: 100, blank: true }, inputs: [entry] }, { phase: 'running', entry: null }), r = replayCards('s.json', J(doc));
  ok(J(doc.inputs[0].input) === J({ type: 'cardput', files: entry.input.files }) && /^1 file\(s\) put on the running camera's card are not in the log/.test(r.put) && r.note === null, `the saved session: ${J(doc.inputs[0].input)}; ${r.put}`);
  ok(replayCards('s.json', J({ ...doc, inputs: [] })).put === null, 'and says nothing without one');
  return t;
}

// ---- web/addphotos.mjs ----------------------------------------------------------------------------------------------
// a picture of four fields, each a flat colour of its own (k turns them round) with a ramp across it, as RGBA
const FIELDS = [[210, 40, 40], [40, 170, 60], [50, 70, 200], [220, 200, 60]];
export function fourFields(w, h, k = 0) {
  const p = new Uint8Array(4 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = FIELDS[((x * 2 >= w ? 1 : 0) + (y * 2 >= h ? 2 : 0) + k) % 4], o = 4 * (y * w + x);
    for (let i = 0; i < 3; i++) p[o + i] = c[i] + Math.round(30 * x / w);
    p[o + 3] = 255;
  }
  return p;
}
// the same picture as a JPEG with a restart interval of one row of MCUs: each row coded by itself, RSTn between them
export function restartJpeg(w, h, rgba) {
  const rows = Array.from({ length: h / 8 }, (_, i) => jpegOfRgba(w, 8, rgba.subarray(4 * w * 8 * i, 4 * w * 8 * (i + 1))));
  const head = (b) => { const s = jpegSegments(b).at(-1); return s.at + 2 + s.length; }, first = rows[0], sof = jpegSegments(first).find((s) => s.marker === 0xc0).at, sos = jpegSegments(first).at(-1).at;
  const start = Uint8Array.from(first.subarray(0, head(first)));
  start[sof + 5] = h >> 8; start[sof + 6] = h & 255;
  return Uint8Array.from(Buffer.concat([start.subarray(0, sos), Uint8Array.from([0xff, 0xdd, 0, 4, (w / 16) >> 8, (w / 16) & 255]), start.subarray(sos),
    ...rows.flatMap((b, i) => [b.subarray(head(b), b.length - 2), Uint8Array.from([0xff, i === rows.length - 1 ? 0xd9 : 0xd0 + i % 8])])]));
}
// the largest difference of a decoded JPEG's samples at the fields' middles from the picture's own Y
function lumaOff(jpeg, w, h, rgba) {
  const y = decodeJpeg(jpeg).components[0];
  return Math.max(...[1, 3].flatMap((a) => [1, 3].map((b) => { const i = Math.floor(h * a / 4) * w + Math.floor(w * b / 4), o = 4 * i; return Math.abs(y.samples[i] - (0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2])); })));
}
export async function addphotoUnits() {
  const t = tester(), { ok } = t, w = 160, h = 120, rgba = fourFields(w, h);
  const plain = jpegOfRgba(w, h, rgba), d = decodeJpeg(plain);
  ok(J([...HUFF].map(([id, [bits, vals]]) => [id, vals.length, new Set(vals).size, bits.reduce((a, b) => a + b)])) === '[[0,12,12,12],[1,12,12,12],[16,162,162,162],[17,162,162,162]]', 'the four tables have the 12 and 162 codes the camera asks for');
  ok(d.width === w && d.height === h && lumaOff(plain, w, h, rgba) < 3 && cameraPhoto(plain).sampling === '4:2:2', `jpegOfRgba: read back, ${lumaOff(plain, w, h, rgba).toFixed(1)} levels off at most, and one the camera takes`);
  const [cb, cr] = [1, 2].map((i) => d.components[i].samples[Math.floor(h / 4) * (w / 2) + w / 8]), [r, g, b] = rgba.subarray(4 * (Math.floor(h / 4) * w + w / 4));
  ok(Math.abs(cb - (128 - 0.168736 * r - 0.331264 * g + 0.5 * b)) < 3 && Math.abs(cr - (128 + 0.5 * r - 0.418688 * g - 0.081312 * b)) < 3, `and its chroma: ${cb}, ${cr}`);
  ok(J([[6000, 4000], [4000, 6000], [101, 77], [1, 1], [9000, 10]].map(([a, c]) => fitted(a, c))) === '[[4096,2728],[2736,4096],[96,80],[32,32],[4096,32]]', `the sizes: ${J([[6000, 4000], [4000, 6000], [101, 77], [1, 1], [9000, 10]].map(([a, c]) => fitted(a, c)))}`);
  const dated = cameraPhoto(plain, { date: '2025:06:07 08:09:10' }).bytes, be = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x32, 0, 2, 0, 0, 0, 20, 0, 0, 0, 26, 0, 0, 0, 0, ...Buffer.from('2024:02:03 04:05:06\0')];
  const big = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, be.length + 8, ...Buffer.from('Exif\0\0'), ...be, ...plain.subarray(2)]);
  ok(exifDate(dated) === '2025:06:07 08:09:10' && exifDate(big) === '2024:02:03 04:05:06' && exifDate(plain) === null && exifDate(new Uint8Array(9)) === null, `the Exif dates: ${exifDate(dated)}, ${exifDate(big)}`);
  const filled = (jpeg) => Uint8Array.from([0xff, 0xd8, 0xff, 0xff, 0xff, ...jpeg.subarray(2)]);      // three fill bytes before the first marker
  ok(exifDate(filled(dated)) === '2025:06:07 08:09:10' && exifDate(filled(big)) === '2024:02:03 04:05:06', `the dates behind fill bytes: ${exifDate(filled(dated))}, ${exifDate(filled(big))}`);
  let thrown = 0;
  for (let n = 0; n < 400; n++) try { exifDate(dated.slice(0, n)); exifDate(big.slice(0, n)); } catch { thrown += 1; }
  ok(thrown === 0 && fileDate(new Date(2026, 0, 2, 3, 4, 5).getTime()) === '2026:01:02 03:04:05' && fileDate(0) === null, 'a header cut anywhere does not throw; a file\'s time');
  let draws = 0;
  const draw = async (fit) => { draws += 1; const [width, height] = fit(w, h); return { width, height, rgba }; }, modified = new Date(2026, 0, 2, 3, 4, 5).getTime();
  const as = await cardPicture('a.jpg', plain, { modified, draw });
  ok(as.converted === null && draws === 0 && same(as.bytes, cameraPhoto(plain, { date: '2026:01:02 03:04:05' }).bytes) && as.date === '2026:01:02 03:04:05', `a JPEG the camera takes goes as it is: ${as.converted}`);
  const rst = restartJpeg(w, h, rgba), pic = await cardPicture('r.jpg', rst, { modified, draw }), png = await cardPicture('p.png', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), { draw });
  ok(/^a restart interval$/.test(pic.converted) && draws === 2 && lumaOff(pic.bytes, w, h, rgba) < 3 && png.converted === 'not a JPEG' && png.date === null && cameraPhoto(png.bytes).had_exif, `what is converted, and why: ${pic.converted}; ${png.converted}`);
  // one with fill bytes, which the camera's parse refuses (web/photo.mjs): converted, with the date from behind them
  const fill = await cardPicture('f.jpg', filled(dated), { modified, draw });
  ok(/^a fill byte before the segment at 2, which the camera's parse refuses$/.test(fill.converted) && fill.date === '2025:06:07 08:09:10' && exifDate(fill.bytes) === fill.date && cameraPhoto(fill.bytes).had_exif, `a JPEG with fill bytes: ${fill.converted}; ${fill.date}`);
  const cut = Uint8Array.from(plain), sof = jpegSegments(cut).find((s) => s.marker === 0xc0).at; cut[sof + 8] = w - 1;    // the same MCUs, a column less
  const odd = await cardPicture('o.jpg', cut, { draw });
  ok(cameraPhoto(cut).width === w - 1 && odd.converted === `an odd size, ${w - 1} x ${h}` && odd.width === w, `a JPEG of an odd size is converted: ${odd.converted}`);
  const no = await cardPicture('x.bin', new Uint8Array(50), { draw: async () => { throw new Error('The source image could not be decoded.'); } }).then(() => 'no error', (e) => e.message);
  ok(no === 'x.bin: this browser does not read it as a picture (The source image could not be decoded.)', `a file that is no picture: ${no}`);
  // a body with no card on its HLS media side; a locked card
  const { PlaySession } = await import('../src/lab/play.mjs');
  const refusal = (self) => said(() => PlaySession.prototype.card_put_check.call(self));
  const slot = (card) => ({ storage: { card }, camapp: { media: { f: { slots: [{}] } } } });
  ok(/has no card in the lab with its file system/.test(refusal({ storage: null, camapp: null })) && /has no card switch here/.test(refusal({ storage: {}, camapp: { media: { f: { slots: [null] } } } })) && refusal(slot({})) === 'no error' && /lock switch is set/.test(refusal(slot({ locked: true }))), `without a card switch: ${refusal({ storage: null, camapp: null })}`);
  return t;
}

// ---- the camera -------------------------------------------------------------------------------------------------------
// the view the play module drew last against the independent decoder's: [bytes that differ, all] (test_playphoto.mjs)
export function viewDiff(session, file) {
  const unit = session.camapp.play_native.unit, run = unit.last(), bus = session.lab.sim.m.devices.bus, row = 2 * run.dst_width, got = new Uint8Array(row * run.dst_height);
  for (let y = 0; y < run.dst_height; y++) bus.read(run.dst + y * run.pitch, got, y * row, row);
  const raw = decodeJpeg(file), pic = raw.components[0].v === 2 ? rows420(raw) : raw;
  const want = expectedView(pic, run.dst_width, run.dst_height, run.taps[0], run.reduction ?? null, false, null, [0, run.height & 1]).out;
  return want.length === got.length ? [got.reduce((a, b, i) => a + (b !== want[i] ? 1 : 0), 0), want.length, run.bytes] : [-1, want.length, run.bytes];
}

export async function photoputSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const out = path.join(EMU, `out/test-photoput-${MODEL}-${process.pid}`);
  fs.mkdirSync(out, { recursive: true });
  const w = 960, h = 720, flip = (p) => p.map((c) => c.slice().reverse());
  const one = encodeJpeg(w, h, picture(w, h), [2, 2], 4), two = encodeJpeg(w, h, flip(picture(w, h)), [2, 2], 4);
  fs.writeFileSync(path.join(out, 'one.jpg'), one); fs.writeFileSync(path.join(out, 'two.jpg'), two); fs.writeFileSync(path.join(out, 'bad.jpg'), encodeJpeg(64, 64, picture(64, 64), [1, 1], 4));
  let s = null;
  try {
    s = await openSession({ out, noCard: true });
    const step = (x) => s.step(x), run = (...l) => { for (const x of l) { const r = step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); } }, gui = () => s.player.status_doc.gui_name;
    const card = () => s.player.session.storage.card, vol = () => openVolume((lba, n) => card().read(lba, n)), P = (n) => `DCIM/100OMSYS/P101000${n}.JPG`;
    const base64 = Buffer.from(cameraPhoto(one).bytes).toString('base64'), put = (files, more = {}) => s.input({ type: 'cardput', files, ...more });
    run('wait:1000');
    let r = put([{ base64 }]);
    ok(/blank/.test(r.error ?? '') && !card().present && card().data.size === 0, `${MODEL}: a blank card is refused: ${r.error}`);
    run('card:in', 'wait:1500');
    // while the camera shoots
    const a = step('card-photo:one.jpg');
    ok(a.ok && a.put?.[0]?.path === P(1) && a.slot?.present === true && /ID_ST_CA_REQ_DISP/.test(gui()), `${MODEL}: the first picture: ${J([a.error, a.put, a.slot, gui()])}`);
    run('play', 'wait:2500');
    const d1 = viewDiff(s.player.session, cameraPhoto(one).bytes), dx = viewDiff(s.player.session, cameraPhoto(two).bytes);
    ok(/SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE/.test(gui()) && d1[0] === 0, `${MODEL}: PLAY shows it: ${gui()}, ${d1[0]} of ${d1[1]} bytes of the view differ`);
    ok(dx[0] > dx[1] / 4, `${MODEL}: control: the other picture's view differs (${dx[0]} of ${dx[1]} bytes)`);
    // during playback
    const b = step('card-photo:two.jpg');
    ok(b.ok && b.put?.[0]?.path === P(2), `${MODEL}: the second, put during playback: ${J([b.error, b.put])}`);
    if (!/SS_PLAY_SINGLE/.test(gui())) run('play');
    run('wait:2500');
    const d2 = viewDiff(s.player.session, cameraPhoto(two).bytes);
    ok(/SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE/.test(gui()) && d2[0] === 0, `${MODEL}: and shown: ${gui()}, ${d2[0]} of ${d2[1]} bytes differ`);
    // refusals: nothing done
    const at = sha(cardImage(card())), n0 = s.player.session.steps.length;
    r = put([{ base64 }, { path: P(1), base64 }]);
    ok(/P1010001\.JPG is on the card already/.test(r.error ?? '') && sha(cardImage(card())) === at && card().present, `${MODEL}: a taken name, none of the call's files put: ${r.error}`);
    const free = vol().free_bytes ?? null, filler = card().sectors;
    r = put([{ path: 'A/VERYLONGNAME.TEXT/X?', base64 }]);
    ok(r.error && sha(cardImage(card())) === at && s.player.session.steps.length === n0, `${MODEL}: a name the card does not take: ${r.error} (${free}, ${filler})`);
    // the camera's own next picture: after them
    run('play', 'wait:800', 's1:down', 's2:down', 'wait:300', 's2:up', 's1:up', 'wait:2500');
    const names = tree(vol()).filter((p) => /\.JPG$/.test(p));
    ok(J(names) === J([P(1), P(2), P(3)]) && vol().check().length === 0, `${MODEL}: the camera's own picture after them, the volume whole: ${J(names)} ${J(vol().check())}`);
    // the log
    const log = s.player.log.filter((e) => e.input.type === 'cardput'), textOf = J(s.player.log);
    ok(log.length === 2 && J(Object.keys(log[0].input.files[0])) === '["path","size","sha256"]' && log[0].input.files[0].sha256 === sha(cameraPhoto(one).bytes) && !textOf.includes(base64.slice(2000, 2060)), `${MODEL}: the log holds the names and digests: ${J(log.map((e) => e.input))}`);
    // a file that is no picture for the camera ends the step with the reason
    const bad = step('card-photo:bad.jpg');
    ok(!bad.ok && /sampling 1x1/.test(bad.error), `${MODEL}: a 4:4:4 JPEG: ${bad.error}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 1200)}`); } finally { s?.close(); fs.rmSync(out, { recursive: true, force: true }); }
  return t;
}

// ---- the pages in Chrome ----------------------------------------------------------------------------------------------
// What both pages' tests use: Chrome, a server of the repository's emu/ for index.html, and a page with
//   drop(files)       the files dropped on the page as the browser delivers a drag from outside
//   shows(rgba, w, h) seen, waited for until it is the picture (30 s at most)
//   seen(rgba, w, h)  the largest difference of the screen's pixels from the picture's at its fields' middles, the
//                     picture fitted into the 900 x 600 frame
export async function pagesHost(R, name) {
  const { startChrome, openPage, defaultChrome, NO_CHROME } = await import('../host/chrome.mjs');
  const { fwPaths } = await import('./test_unpack.mjs');
  const exe = defaultChrome(), bin = process.env.OM_BIN ?? fwPaths().bin;
  if (!exe || !bin || !fs.existsSync(bin)) { R.not_run = !exe ? NO_CHROME : `no .BIN (${bin}; set OM_BIN or OM_FW_DIR)`; return null; }
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `om-emu-${name}-`))), prof = path.join(tmp, 'chrome');
  fs.mkdirSync(prof);
  const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  const server = http.createServer((q, s) => {
    const p = path.normalize(path.join(EMU, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (!p.startsWith(EMU + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { s.writeHead(404).end(); return; }
    s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] ?? 'application/octet-stream' }).end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const chrome = await startChrome({ chrome: exe, prof, name: `test_${name}`, onCleanup: () => server.close() });
  const pages = [];
  const open = async (url) => {
    const page = await openPage(chrome, url, { waitLoad: true });
    pages.push(page);
    const until = async (x, ms = 120000) => { const end = Date.now() + ms; for (;;) { const v = await page.ev(x).catch(() => null); if (v) return v; if (Date.now() > end) return null; await sleep(200); } };
    const drop = async (files) => {
      const data = { items: [], files, dragOperationsMask: 1 }, at = { x: 300, y: 300 };
      for (const type of ['dragEnter', 'dragOver', 'drop']) { await page.S('Input.dispatchDragEvent', { type, ...at, data }); await sleep(150); }
    };
    const pixels = (spots) => page.ev(`(() => { const c = document.querySelector('#screen canvas'), g = c.getContext('2d'); return [c.width, c.height, ${J(spots)}.map(([x, y]) => [...g.getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data].slice(0, 3))]; })()`);
    const seen = async (rgba, w, h) => {
      const s = Math.min(900 / w, 600 / h), spots = [1, 3].flatMap((a) => [1, 3].map((b) => [w * a / 4, h * b / 4])), [cw, ch, got] = await pixels(spots.map(([x, y]) => [(450 + (x - w / 2) * s) / 900, (300 + (y - h / 2) * s) / 600]));
      return Math.max(...spots.flatMap(([x, y], i) => got[i].map((v, k) => Math.abs(v - rgba[4 * (y * w + x) + k]))), cw === 0 || ch === 0 ? 999 : 0);
    };
    // seen, once it is at most 14 (the page gets a frame some time after the lab has it), else as it is after ms
    const shows = async (rgba, w, h, ms = 30000) => { for (const end = Date.now() + ms; ;) { const d = await seen(rgba, w, h); if (d <= 14 || Date.now() > end) return d; await sleep(200); } };
    const added = () => page.ev(`document.getElementById('card-added').textContent`);
    const settled = () => until(`(() => { const t = document.getElementById('card-added').textContent; return t !== '' && !/^(reading|putting) .*…$/m.test(t) && !document.getElementById('card-add').disabled; })()`);
    return { ...page, until, drop, seen, shows, added, settled, listed: () => page.ev(`[...document.querySelectorAll('#card-files td:nth-child(2)')].map((x) => x.textContent).filter((x) => !x.endsWith('/'))`),
      choose: async (sel, files) => { const { root } = await page.S('DOM.getDocument'), { nodeId } = await page.S('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); await page.S('DOM.setFileInputFiles', { files, nodeId }); } };
  };
  return { tmp, bin: fs.realpathSync(bin), base: `http://127.0.0.1:${server.address().port}`, open, close: () => {
    for (const { thrown } of pages) R.ok(thrown.length === 0, `thrown on a page, caught by nothing: ${J(thrown)}`);
    chrome.cleanup(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } };
}
// The files a page's downloads leave in dir: next(re) the newest whose name matches, once it is whole
export function downloads(page, dir) {
  const had = new Set();
  return { start: async () => { fs.mkdirSync(dir, { recursive: true }); await page.S('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }); },
    next: async (re, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const n = fs.readdirSync(dir).find((x) => re.test(x) && !had.has(x)); if (n) { had.add(n); return path.join(dir, n); } } return null; } };
}
const PIC = [960, 720];
// the picture files of the pages' tests in dir: [name, its RGBA, the panel's word for it]
export function pictureFiles(dir) {
  const [w, h] = PIC, rgba = [0, 1, 2].map((k) => fourFields(w, h, k)), files = [['a picture.png', pngRgba(w, h, rgba[0]), 'not a JPEG'], ['restart.jpg', restartJpeg(w, h, rgba[1]), 'a restart interval'], ['plain.jpg', jpegOfRgba(w, h, rgba[2]), null]];
  return files.map(([name, bytes, why], i) => { fs.writeFileSync(path.join(dir, name), bytes); return { file: path.join(dir, name), name, rgba: rgba[i], why }; });
}
const DCF = (n) => `DCIM/100OMSYS/P101000${n}.JPG`;

// Files dropped and chosen on a page whose camera runs, listed, and each shown by PLAY; api(path, body) and the rest by
// the page's own means (input: POST /api/input?sync=1)
async function pageAdds(ok, page, pics, what, input) {
  const [w, h] = PIC, wait = (ms) => input({ type: 'token', token: `WAIT:${ms}` }), press = async (id) => { await input({ type: 'key', id, action: 'down' }); await input({ type: 'key', id, action: 'up' }); await wait(2500); };
  await page.ev(`window.__still = 1, document.getElementById('cardpanel').open = false, true`);
  await page.until(`!document.getElementById('card-add').disabled`);
  await page.drop([pics[0].file, pics[1].file]);
  await page.until(`document.getElementById('card-added').textContent !== ''`, 10000);
  await page.settled();
  const said1 = await page.added(), want = pics.slice(0, 2).map((p, i) => `${p.name}: added as ${DCF(i + 1)}, converted to a JPEG of ${w} x ${h} (${p.why})`).join('\n');
  ok(said1 === want && await page.ev(`window.__still === 1 && document.getElementById('cardpanel').open`), `${what}: two files dropped, the page still there: ${J(said1)}`);
  await page.choose('#card-addfile', [pics[2].file, path.join(EMU, 'package.json')].filter((f) => fs.existsSync(f)));
  await page.until(`document.getElementById('card-added').textContent.includes('plain.jpg: added')`, 60000);
  await page.settled();
  await page.ev(`window.__putAt = performance.now(), true`);
  const said2 = await page.added();
  ok(said2.includes(`plain.jpg: added as ${DCF(3)}`) && !/plain\.jpg.*converted/.test(said2) && /not added: package\.json: this browser does not read it as a picture/.test(said2), `${what}: a JPEG the camera takes, and a file that is no picture, by the button: ${J(said2)}`);
  const list = await page.until(`(() => { const l = [...document.querySelectorAll('#card-files td:nth-child(2)')].map((x) => x.textContent).filter((x) => /JPG$/.test(x)); return l.length === 3 ? l : null; })()`, 60000);
  ok(J(list) === J([1, 2, 3].map(DCF)), `${what}: listed: ${J(list)}`);
  await press('play');
  for (const [i, p] of [[2, pics[2]], [1, pics[1]], [0, pics[0]]]) {
    if (i < 2) await press('left');
    const off = await page.shows(p.rgba, w, h), other = await page.seen(pics[(i + 1) % 3].rgba, w, h);
    ok(off <= 14 && other > 60, `${what}: PLAY shows ${p.name}: its colours ${off} levels off at most (control: another picture's ${other})`);
  }
  await press('play');
}
// What the browser would do with a drag's events: whether the page prevented its default, the file opened in the page's
// place, for each dragover and drop it got. (Headless Chrome opens nothing even where nobody prevents it (X), so the
// events are asked, not the address.) kept: the page's own handlers kept from them, the control
async function dragEvents(page, file, kept = false) {
  await page.ev(`(() => { window.__drag = []; window.__stop?.abort(); window.__stop = new AbortController();
    for (const t of ['dragover', 'drop']) window.addEventListener(t, (e) => { if (${kept}) e.stopImmediatePropagation(); setTimeout(() => window.__drag.push([t, e.defaultPrevented]), 0); }, { capture: true, signal: window.__stop.signal }); return true; })()`);
  await page.drop([file]);
  await sleep(300);
  return page.ev(`(() => { window.__stop.abort(); return window.__drag; })()`);
}

export async function photoputBrowser() {
  const t = tester(), { ok } = t, H = await pagesHost(t, 'photoput');
  if (!H) return t;
  const { Play } = await import('../checks/lib/playhttp.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  try {
    const pics = pictureFiles(H.tmp), card = path.join(H.tmp, 'card.omsd');
    // play.html, on a kept card of the test's own
    const play = (tag, ...args) => Play.open(`photoput-${tag}-${process.pid}`, args, { env: { ...testCards(), OM_EMU_CARD: '' }, cardFromEnv: true });
    let pl = await play('one', '--card', card), log = null;
    try {
      const page = await H.open(`${pl.base}/?t=${pl.token}`);
      await pageAdds(ok, page, pics, 'play.html', (x) => pl.input(x));
      log = path.join(H.tmp, 'session.json');
      fs.writeFileSync(log, J(await pl.get('/api/session-log')));
      const off = await dragEvents(page, pics[2].file, true), on = await dragEvents(page, path.join(EMU, 'package.json'));
      ok(on.length >= 2 && on.at(-1)[0] === 'drop' && on.every(([, p]) => p), `play.html: the page prevents the browser's own answer to a drop: ${J(on)}`);
      ok(off.length > 0 && off.every(([, p]) => !p), `play.html: control: without the page's handlers nobody does: ${J(off)}`);
    } finally { await pl.close(); fs.rmSync(pl.out, { recursive: true, force: true }); }
    const files = async (p) => (await p.get('/api/card')).files.filter((f) => !f.dir).map((f) => f.path);
    pl = await play('two', '--card', card);
    try { ok(J(await files(pl)) === J([1, 2, 3].map(DCF)), `play.mjs: the kept card has them after a restart: ${J(await files(pl))}`); } finally { await pl.close(); fs.rmSync(pl.out, { recursive: true, force: true }); }
    ok(!fs.readFileSync(log, 'utf8').includes('base64') && !fs.readFileSync(log, 'utf8').includes('plain.jpg'), 'the saved session has neither the files nor their names here');
    pl = await Play.open(`photoput-replay-${process.pid}`, ['--replay', log]);
    try {
      const s = await pl.status();
      ok(pl.lines.some((l) => /^play: --replay: 3 file\(s\) put on the running camera's card are not in the log/.test(l)) && s.phase === 'running' && J(await files(pl)) === '[]', `the replay says what it lacks and runs: ${s.phase}, ${J(await files(pl))}, ${pl.lines.filter((l) => /replay/.test(l)).join(' | ')}`);
    } finally { await pl.close(); fs.rmSync(pl.out, { recursive: true, force: true }); }
    // index.html
    const url = `${H.base}/web/index.html?model=${MODEL}&debug_api=1&nvram=0`, page = await H.open(url), api = (p, b) => page.ev(`(async () => (await window.__player.api(${J(p)}${b === undefined ? '' : `, ${J(b)}`})).json())()`);
    const ready = () => page.until(`!!window.__player?.worker && document.getElementById('fwstatus').textContent !== ''`), running = () => page.until(`window.__playPage?.status?.phase === 'running'`);
    await ready();
    await page.ev(`(() => { const f = window.__player.onEvent; window.__kept = 0; window.__player.onEvent = (m) => { if (m.stage === 'card-kept') window.__kept = performance.now(); f(m); }; return true; })()`);
    await page.drop([H.bin]);                      // before the start a drop is the firmware's
    ok(await running() === true, `index.html: the .BIN dropped before the start: ${await page.ev(`document.getElementById('fwstatus').textContent`)}`);
    await pageAdds(ok, page, pics, 'index.html', async (x) => { const d = await api('/api/input?sync=1', x); if (d.error ?? d.result?.error) throw new Error(d.error ?? d.result.error); });
    const taken = await page.ev(`(async () => { const r = await window.__player.api('/api/card/file', { files: [{ path: '${DCF(1)}', base64: 'YQ==' }] }); return [r.status, (await r.json()).error]; })()`);
    ok(taken[0] === 409 && taken[1] === `${DCF(1)} is on the card already`, `POST /api/card/file on a taken name: ${J(taken)}`);
    const drag = await dragEvents(page, path.join(EMU, 'package.json'));
    ok(drag.length >= 2 && drag.every(([, p]) => p), `index.html: the same on a running camera: ${J(drag)}`);
    ok(await page.until(`window.__kept > window.__putAt`, 90000), `index.html: the running session kept the card with the last of them: ${J(await page.ev(`[window.__kept, window.__putAt, performance.now()]`))}`);
    await page.S('Page.navigate', { url }); await sleep(500); await ready();
    await page.until(`!document.getElementById('fwcache').disabled`, 20000);
    await page.ev(`document.getElementById('fwcache').click(), true`);
    const again = await running(), after = again ? (await api('/api/card')).files?.filter((f) => !f.dir).map((f) => f.path) : await page.ev(`document.getElementById('fwstatus').textContent`);
    ok(J(after) === J([1, 2, 3].map(DCF)), `index.html: the kept card has them after a restart: ${J(after)}`);
  } catch (e) { t.bad.push(e.stack.slice(0, 1500)); } finally { H.close(); }
  return t;
}

// ---- the card out and in as a file -----------------------------------------------------------------------------------
// a zip by its central directory: [{name, bytes, crc: whether the data has the CRC-32 it says}], each entry checked
// against its local header; an Error for one that does not hold together
export function readZip(b) {
  const v = Buffer.from(b.buffer, b.byteOffset, b.length), end = v.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('no end record');
  const n = v.readUInt16LE(end + 10), dir = v.readUInt32LE(end + 16), out = [];
  if (dir + v.readUInt32LE(end + 12) !== end || v.readUInt16LE(end + 8) !== n) throw new Error('the end record does not match the directory');
  let at = dir;
  for (let i = 0; i < n; i++) {
    if (v.readUInt32LE(at) !== 0x02014b50) throw new Error(`entry ${i}: no central header`);
    const len = v.readUInt16LE(at + 28), name = v.toString('utf8', at + 46, at + 46 + len), size = v.readUInt32LE(at + 24), local = v.readUInt32LE(at + 42);
    if (v.readUInt32LE(local) !== 0x04034b50 || v.compare(v, at + 6, at + 30, local + 4, local + 28) !== 0 || v.toString('utf8', local + 30, local + 30 + len) !== name) throw new Error(`${name}: the local header is not the directory's`);
    const bytes = v.subarray(local + 30 + len, local + 30 + len + size);
    out.push({ name, bytes: new Uint8Array(bytes), method: v.readUInt16LE(at + 10), crc: zlib.crc32(bytes) === v.readUInt32LE(at + 16), time: [v.readUInt16LE(at + 14), v.readUInt16LE(at + 12)] });
    at += 46 + len + v.readUInt16LE(at + 30) + v.readUInt16LE(at + 32);
  }
  if (at !== end) throw new Error('bytes behind the directory');
  return out;
}
export async function cardmoveUnits() {
  const t = tester(), { ok } = t, a = new Uint8Array(70000).map((_, i) => (i * 31) >> 3), z = new ZipWriter();
  z.add('DCIM/100OMSYS/P1010001.JPG', a, '2026-12-24 10:20:31'); z.add('LEER.TXT', new Uint8Array(0)); z.add('Bücher/ä.txt', Uint8Array.of(1, 2, 3), 'x');
  const whole = new Uint8Array(Buffer.concat(z.end())), r = readZip(whole);
  ok(r.length === 3 && r.every((f) => f.crc && f.method === 0) && same(r[0].bytes, a) && r[1].bytes.length === 0 && r[2].name === 'Bücher/ä.txt' && same(r[2].bytes, [1, 2, 3]), `the zip read back: ${J(r.map((f) => [f.name, f.bytes.length, f.crc]))}`);
  ok(J(r[0].time) === J([(46 << 9) | (12 << 5) | 24, (10 << 11) | (20 << 5) | 15]) && J(r[2].time) === J([33, 0]), `its dates: ${J(r.map((f) => f.time))}`);
  const hurt = whole.slice(); hurt[2000] ^= 1;
  ok(!readZip(hurt)[0].crc && readZip(hurt)[2].crc && readZip(new Uint8Array(Buffer.concat(new ZipWriter().end()))).length === 0, 'control: a changed byte fails its file\'s CRC-32; a zip of no files');
  for (const n of ['', '/A', 'A/../B', 'A//B', '..']) ok(/is no file name/.test(said(() => new ZipWriter().add(n, a))), `a name refused: ${J(n)}`);
  const full = new ZipWriter(); full.at = 0xffffffff - 1000;
  ok(/more than 65535 files or 4 GiB/.test(said(() => full.add('A', a))), 'past 4 GiB: refused');
  // the copy of a card, in parts
  const { Player } = await import('../src/lab/player.mjs'), { card_copy, card_part } = Player.prototype;
  const card = new SdCard(); for (let i = 0; i < 20000; i++) card.data.set(i * 3, new Uint8Array(SECTOR).fill(i % 251 + 1));
  const self = { env: { card: { torn: false } } }, st = { rest: false, settled() { return this.rest; } }, part = (id, at) => card_part.call(self, { type: 'cardfiles', op: 'part', id, at });
  ok(/writing to the card/.test(card_copy.call(self, st, card).busy) && /ended while/.test(card_copy.call({ env: { card: { torn: true } } }, null, card).busy) && /no longer held/.test(part(1, 0).error), 'no copy while the camera writes, or of a torn card');
  st.rest = true;
  const none = said(() => { const r = card_copy.call(self, st, { data: { size: 2 ** 40 } }); ok(/^no copy of the card could be made: /.test(r.error ?? '') && self.copy === null, `no memory for the copy: ${J(r)}`); });
  ok(none === 'no error', `no memory for the copy: thrown ${none}`);
  const image = cardImage(card), c = card_copy.call(self, st, card), got = [];
  card.data.clear();                              // (what comes later is not in it)
  ok(/none at/.test(part(c.id, c.size).error) && /none at/.test(part(c.id, 1.5).error) && /no longer held/.test(part(c.id + 1, 0).error), 'a part that is not there');
  for (let at = 0; at < c.size; at += c.part) got.push(Buffer.from(part(c.id, at).base64, 'base64'));
  ok(got.length === 2 && Buffer.concat(got).equals(Buffer.from(image)) && /no longer held/.test(part(c.id, 0).error), `the copy in ${got.length} parts is the card's image, and is let go after the last`);
  return t;
}

const tool = (name, args, env = {}) => { const r = spawnSync(process.execPath, [path.join(EMU, `bin/${name}`), ...args], { encoding: 'utf8', env: { ...testCards(), ...env }, timeout: 300000, maxBuffer: 1 << 28 }); return { status: r.status, text: `${r.stdout}${r.stderr}` }; };
// The card downloaded from a page whose camera has the pictures n on its card: the zip, and the whole card
async function pageSaves(ok, page, dl, files, what, dir, read) {
  const press = async (id) => { await page.until(`!document.getElementById('${id}').disabled`); await page.ev(`document.getElementById('${id}').click(), true`); };
  await press('card-zip');
  const zip = await dl.next(/^card-\w+-\d{8}-\d{6}\.zip$/), z = zip ? readZip(new Uint8Array(fs.readFileSync(zip))) : [];
  const want = []; for (const p of files) want.push([p, await read(p)]);
  ok(z.length === files.length && z.every((f, i) => f.name === want[i][0] && f.crc && same(f.bytes, want[i][1])), `${what}: Download all: ${zip && path.basename(zip)}, ${J(z.map((f) => [f.name, f.bytes.length, f.crc]))}, the files as /api/card/file gives them`);
  const u = spawnSync('unzip', ['-tq', zip ?? ''], { encoding: 'utf8' });
  if (u.error?.code === 'ENOENT') notRun(`${what}: unzip -t of the zip`, 'no unzip on this computer');
  else ok(!u.error && u.status === 0, `${what}: unzip -t: ${u.error?.message ?? u.status} ${u.stdout}${u.stderr}`);
  await page.settled();
  ok((await page.added()).startsWith(`Saved ${path.basename(zip ?? '')}: ${files.length} file(s)`), `${what}: its line: ${await page.added()}`);
  await press('card-save');
  const card = await dl.next(/^card-\w+-\d{8}-\d{6}\.omsd$/);
  await page.settled();
  const ls = tool('card.mjs', ['ls', card ?? '', path.dirname(files[0])]);
  ok(card && ls.status === 0 && files.every((f) => ls.text.includes(path.basename(f))), `${what}: Save the card, then card.mjs ls: ${ls.status} ${ls.text.slice(0, 400)}; ${await page.added()}`);
  return card;
}

export async function cardmoveBrowser() {
  const t = tester(), { ok } = t, H = await pagesHost(t, 'cardmove');
  if (!H) return t;
  const { Play } = await import('../checks/lib/playhttp.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  try {
    const pics = pictureFiles(H.tmp), [w, h] = PIC, two = [DCF(1), DCF(2)];
    const addTwo = async (page) => { await page.until(`!document.getElementById('card-add').disabled`); await page.ev(`document.getElementById('cardpanel').open = true`); await page.choose('#card-addfile', [pics[0].file, pics[2].file]); await page.until(`(document.getElementById('card-added').textContent.match(/added as/g) ?? []).length === 2`); await page.settled(); };
    // play.html
    const pl = await Play.open(`cardmove-${process.pid}`);
    try {
      const page = await H.open(`${pl.base}/?t=${pl.token}`), dl = downloads(page, path.join(H.tmp, 'dl-play'));
      await dl.start(); await addTwo(page);
      await pageSaves(ok, page, dl, two, 'play.html', H.tmp, async (p) => (await pl.req('GET', `/api/card/file?path=${p}`))[2]);
      const gone = await pl.req('GET', '/api/card/save?id=99&at=0');
      ok(gone[0] === 404, `GET /api/card/save of a copy that is gone: ${gone[0]}`);
    } finally { await pl.close(); fs.rmSync(pl.out, { recursive: true, force: true }); }
    // index.html
    const url = `${H.base}/web/index.html?model=${MODEL}&debug_api=1&nvram=0`, page = await H.open(url), dl = downloads(page, path.join(H.tmp, 'dl-index'));
    await dl.start();
    const get = (p) => page.ev(`(async () => (await window.__player.api(${J(p)})).json())()`), text = (id) => page.ev(`document.getElementById('${id}').textContent`);
    const input = async (x) => { const d = await page.ev(`(async () => (await window.__player.api('/api/input?sync=1', ${J(x)})).json())()`); if (d.error ?? d.result?.error) throw new Error(d.error ?? d.result.error); };
    const ready = async () => { await page.until(`!!window.__player?.worker && document.getElementById('fwstatus').textContent !== ''`); await page.ev(`(() => { if (window.__stages) return true; window.__stages = []; const f = window.__player.onEvent; window.__player.onEvent = (m) => { window.__stages.push(m.stage ?? m.type); f(m); }; return true; })()`); };
    const reload = async () => { await page.S('Page.navigate', { url }); await sleep(500); await ready(); await page.until(`!document.getElementById('fwcache').disabled`, 20000); };
    const start = () => page.ev(`document.getElementById('fwcache').click(), true`), settledStart = () => page.until(`window.__playPage?.status?.phase === 'running' || document.getElementById('ask').open || /could not start/.test(document.getElementById('fwstatus').textContent)`);
    const answer = async (a) => { const q = await page.until(`document.getElementById('ask').open && document.getElementById('ask-text').textContent`, 60000); await page.ev(`document.querySelector('#ask [data-answer="${a}"]').click(), true`); return q; };
    // the second question, after a save: the file's name in it
    const sure = async (a) => { const q = await page.until(`document.getElementById('ask').open && /in your downloads/.test(document.getElementById('ask-text').textContent) && document.getElementById('ask-text').textContent`, 60000); await page.ev(`document.querySelector('#ask [data-answer="${a}"]').click(), true`); return q || ''; };
    const listed = async () => (await get('/api/card')).files?.filter((f) => !f.dir).map((f) => f.path);
    await ready(); await page.choose('#fwfile', [H.bin]); await settledStart(); await addTwo(page);
    const read = async (p) => new Uint8Array(Buffer.from(await page.ev(`(async () => { const b = await (await window.__player.api('/api/card/file?path=${p}')).bytes(); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); })()`), 'base64'));
    const saved = await pageSaves(ok, page, dl, two, 'index.html', H.tmp, read);
    // the saved card in a session of its own
    if (saved) {
      const out = path.join(H.tmp, 'session'), copy = path.join(H.tmp, 'copy.omsd'); fs.mkdirSync(out); fs.copyFileSync(saved, copy);
      const s = tool('session.mjs', ['--model', MODEL, '--card', copy, '--out', out, 'wait:1500', 'play', 'wait:2000', 'expect:gui=SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', `expect:card:${DCF(2)}`]);
      ok(s.status === 0, `session.mjs --card with it: ${s.status} ${s.text.split('\n').slice(-3).join(' ').slice(-400)}`);
    }
    await page.until(`window.__stages.lastIndexOf('card-kept') > 0`, 90000); await sleep(1500);
    // a card made with bin/card.mjs, while one is kept here
    const made = path.join(H.tmp, 'made.omsd'), photo = path.join(H.tmp, 'photo.jpg'), mine = 'DCIM/123MINES/MINE0007.JPG';
    fs.writeFileSync(photo, jpegOfRgba(w, h, pics[1].rgba));
    const n1 = tool('card.mjs', ['new', made, '--model', MODEL]), n2 = tool('card.mjs', ['put', made, photo, mine, '--photo']);
    ok(n1.status === 0 && n2.status === 0, `card.mjs new and put: ${n1.status}, ${n2.status} ${n1.text.slice(-200)} ${n2.text.slice(-200)}`);
    const bad = path.join(H.tmp, 'bad.omsd'); fs.writeFileSync(bad, fs.readFileSync(made).subarray(0, -100));
    await reload(); await page.choose('#opt-cardfile', [bad]); await start(); await settledStart();
    const why = await text('fwstatus');
    ok(/could not start: the card file bad\.omsd is damaged/.test(why) && !(await page.ev(`document.getElementById('ask').open`)), `a damaged file: ${why}`);
    await page.choose('#opt-cardfile', [made]); await page.ev(`document.getElementById('fwstatus').textContent = 'again', true`); await start(); await settledStart();
    const q = await answer('no');
    ok(/this browser keeps a card already: made\.omsd was not used/.test(q) && /the kept card is as it was/.test(await page.until(`/is not used/.test(document.getElementById('fwstatus').textContent) && document.getElementById('fwstatus').textContent`)), `with a card kept it asks: ${q}`);
    await page.until(`!document.getElementById('fwcache').disabled`, 20000); await start(); await settledStart();
    ok(J(await listed()) === J(two), `refused and not replaced, the kept card is as it was: ${J(await listed())}`);
    await reload(); await page.choose('#opt-cardfile', [made]); await start(); await settledStart(); await answer('save');
    const old = await dl.next(new RegExp(`^card-${MODEL}-\\d{8}-\\d{6}\\.omsd$`)), oldLs = tool('card.mjs', ['ls', old ?? '', 'DCIM/100OMSYS']), oldQ = await sure('saved');
    ok(oldLs.status === 0 && oldQ.includes(path.basename(old ?? '?')) && two.every((f) => oldLs.text.includes(path.basename(f))), `the kept card saved before it is replaced: ${oldLs.status} ${oldLs.text.slice(0, 300)}`);
    await page.until(`window.__playPage?.status?.phase === 'running'`);
    ok(J(await listed()) === J([mine]) && /started with the card made\.omsd, which this browser now keeps/.test(await text('optnote')), `the card file in the slot: ${J(await listed())}; ${await text('optnote')}`);
    await input({ type: 'token', token: 'WAIT:1500' }); await input({ type: 'key', id: 'play', action: 'down' }); await input({ type: 'key', id: 'play', action: 'up' }); await input({ type: 'token', token: 'WAIT:2500' });
    const off = await page.shows(pics[1].rgba, w, h), other = await page.seen(pics[0].rgba, w, h);
    ok(off <= 14 && other > 60, `PLAY shows its picture: ${off} levels off at most (control: another's ${other})`);
    await reload(); await start(); await settledStart();
    ok(J(await listed()) === J([mine]), `and it is the kept card after a reload: ${J(await listed())}`);
    // forget it, saved first
    await reload(); await page.ev(`document.getElementById('cardclear').click(), true`); await answer('no'); await sleep(500);
    ok(!(await page.ev(`window.__stages.includes('card-cleared')`)), 'Forget the kept card, answered Keep it: kept');
    // the browser refuses the download: the page asks for the file, and without a yes the card stays (No, and Escape)
    await page.S('Page.setDownloadBehavior', { behavior: 'deny' });
    for (const how of ['no', 'Escape']) {
      await page.ev(`document.getElementById('cardclear').click(), true`); await answer('save');
      let q;
      if (how === 'no') q = await sure('no');
      else { q = await page.until(`document.getElementById('ask').open && /in your downloads/.test(document.getElementById('ask-text').textContent) && document.getElementById('ask-text').textContent`, 60000); await page.ev(`document.getElementById('ask').close(), true`); }
      await sleep(500);
      ok(new RegExp(`card-${MODEL}-\\d{8}-\\d{6}\\.omsd`).test(q) && !(await page.ev(`window.__stages.includes('card-cleared')`)) && /still kept/.test(await text('optnote')), `a download that is refused, ${how}: ${q}; ${await text('optnote')}`);
    }
    await dl.start();
    await page.ev(`document.getElementById('cardclear').click(), true`); await answer('save');
    const last = await dl.next(new RegExp(`^card-${MODEL}-\\d{8}-\\d{6}\\.omsd$`)), lastLs = tool('card.mjs', ['ls', last ?? '', path.dirname(mine)]);
    ok(!(await page.ev(`window.__stages.includes('card-cleared')`)), 'saved, and still kept until the second answer'); await sure('saved');
    ok(lastLs.status === 0 && lastLs.text.includes(path.basename(mine)) && await page.until(`window.__stages.includes('card-cleared')`, 20000), `and saved first: ${lastLs.status} ${lastLs.text.slice(0, 200)}`);
    await start(); await settledStart();
    ok(J(await listed()) === '[]', `then the card is blank: ${J(await listed())}`);
  } catch (e) { t.bad.push(e.stack.slice(0, 1500)); } finally { H.close(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = ['--session', '--browser', '--move'].some((x) => process.argv.includes(x));
  const parts = [['units', photoputUnits, !only], ['the pages\' conversion', addphotoUnits, !only], ['session', photoputSession, process.argv.includes('--session')], ['the pages', photoputBrowser, process.argv.includes('--browser')], ['the card as a file', cardmoveUnits, !only], ['the card as a file, in the pages', cardmoveBrowser, process.argv.includes('--move')]];
  for (const [name, fn, on] of parts) {
    if (!on) continue;
    const r = await fn();
    console.log(`pictures put on the running card, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    if (r.not_run) notRun(`pictures put on the running card, ${name}`, r.not_run);
    r.notes.forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    if (r.bad.length) process.exitCode = 1;
  }
}
