// The Exif size and the thumbnail of a recorded picture, and S-JPEGENC's points inside rec_jpeg_make_image, on the 16
// bodies before the OM-1 (src/lab/rec.mjs jpegResultFields, jpegPoints and encode_points; docs/model-survey.md
// findings 178 and 197):
//   exifForm     (the image alone, any of the 16) jpegResultFields finds rec_ImgPro_Jpeg_Result as the last but one of
//                rec_jpeg_make_image's calls and the shot record's fields it writes, and jpegPoints the set's call, the
//                run, the release, the handle's place, the destination records, the PlayPic test and the crop area
//                ImageParam divides by, each this file's own value for the body. Controls: the area's divide changed is
//                no area; the height's store moved by 2, ImageParam's call of the set aimed one
//                byte further, and the thumbnail's length read at another place than the primary's, are refused by name
//   exifSession  (E144, E148, E139, E142, E130 and E118 in bin/test.mjs) a picture at 4:3 and one at 3:2, each read back
//                from the card: its ExifImageWidth and ExifImageHeight are the size its picture data decodes to, and
//                IFD1's thumbnail is ThumbnailLength bytes at ThumbnailOffset, from its SOI to its one EOI, which decode
//                to 160 x 120 in the header area (what follows is not looked at: the firmware leaves the last picture's
//                header there), where the library's destination record had put it. The records' own size is the request's,
//                and the packet asks for a view, so ImageParam and Jpeg_Result ran (on SMALL's bodies it asks for none:
//                their record has TAKE's own size and quality, finding 211, and rec_jpeg_exec makes the view only of an
//                image of 4990464 bytes or more by its table, E118 0x50502d73, D and X). The mutant: the lengths
//                written past the word Jpeg_Result reads leave Size the header's alone, and the session stops on it
//   node emu/test/test_exif_old.mjs [--form] [--session]       (OM_EMU_MODEL=E144 | another of the 16)
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { MODEL, fact } from '../src/fw/model.mjs';
import { jpegResultFields, jpegPoints } from '../src/lab/rec.mjs';

// each body's rec_ImgPro_Jpeg_Result (less 0x50000000; its name in REC's trace table, where the build has one), the
// record's thumbnail length and width (the height at + 4); then ImageParam's call of the set, the run's wrapper, the
// release (less 0x50000000) and the destination records' place in the context (docs/model-survey.md finding 197)
const BODY = { E144: [0x3f98bc, 4376, 3948, 0x3f9885, 0x3f90a5, 0x3f9d4b, 4720], E148: [0x3fe1bf, 4376, 3948, 0x3fe188, 0x3fd96d, 0x3fe64e, 4720],
  E139: [0x3f8427, 2072, 1644, 0x3f83f0, 0x3f7c10, 0x3f88c2, 4720], E134: [0x40e606, 2072, 1644, 0x40e5cf, 0x40ddef, 0x40ea9a, 4780],
  E137: [0x3e1b25, 2072, 1644, 0x3e1aee, 0x3e1356, 0x3e2008, 4720], E142: [0x3c68b5, 2040, 1644, 0x3c687e, 0x3c6198, 0x3c6c6d, 4720],
  E140: [0x3d3726, 2040, 1644, 0x3d36ef, 0x3d3015, 0x3d3ade, 4720], E125: [0x3fd61d, 2020, 1644, 0x3fd5e6, 0x3fce35, 0x3fdb6d, 4720],
  E145: [0x3d174b, 4312, 3948, 0x3d1714, 0x3d107f, 0x3d1b0b, 4720], E130: [0x3da6cc, 2040, 1644, 0x3da696, 0x3da040, 0x3daa84, 3948],
  E133: [0x3cec13, 2040, 1644, 0x3cebdd, 0x3ce58e, 0x3cefcb, 3948], E129: [0x3aa442, 2008, 1644, 0x3aa40c, 0x3a9de0, 0x3aa7fd, 3948],
  E132: [0x3ae116, 2008, 1644, 0x3ae0e0, 0x3adab2, 0x3ae4d7, 3948], E122: [0x5115a4, 2548, 2172, 0x51156e, 0x510eb1, 0x5119f1, 5196],
  E118: [0x4f829c, 2548, 2172, 0x4f8266, 0x4f7bc9, 0x4f87f0, 5196], E120: [0x4d1dcb, 2548, 2172, 0x4d1d95, 0x4d1743, 0x4d220c, 5196] };
// the packet's: [the handle, the primary's index, PlayPic; the lengths' place in a record], ImageParam's slot of the
// packet: by version (the E144 family's; E130's; the E118 family's, whose E122 has a shorter packet)
const OLD = ['E130', 'E133', 'E129', 'E132'], PLACE = { E122: [128, 156, 138, 28, 28], E118: [192, 220, 202, 28, 28], E120: [192, 220, 202, 28, 28] };
const places = OLD.includes(MODEL) ? [156, 188, 166, 36, 28] : PLACE[MODEL] ?? [36, 287, 285, 36, 24];
// the crop area of the shot's record that ImageParam divides by (D), none on the other six
const AREA = { E145: 27752, E129: 25590, E132: 33810, E130: 26182, E133: 25636, E118: 19948, E120: 19866, E122: 21942, E140: 26804, E142: 27180 };
const THUMB = [160, 120], WIDTH = 0xA002, HEIGHT = 0xA003, THUMB_AT = 0x201, THUMB_LEN = 0x202, TIFF = 12;

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export async function exifForm() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = Uint8Array.from(loadImage()), J = fact('rec_file').jpeg, F = jpegResultFields(img, J), [at, thumb, width, set_call, run, release, base] = BODY[MODEL];
  const got = JSON.stringify(F), want = JSON.stringify({ result: 0x50000000 + at, tags: { thumb, width, height: width + 4 } });
  ok(got === want, `${MODEL}: ${got}, want ${want}`);
  if (F.skip) return t;
  // the height's store: the last movhu's destination in the function, mov d0,(H,a0)
  const store = [0xfa, 0x10, F.tags.height & 0xFF, F.tags.height >> 8];
  let s = at;
  while (s < at + 0x400 && !store.every((v, k) => img[s + k] === v)) s++;
  img[s + 2] += 2;
  ok(s < at + 0x400 && /^rec_ImgPro_Jpeg_Result 0x\w+ stores .* after its add 41984/.test(jpegResultFields(img, J).skip ?? ''), `(control) the height's store moved by 2: ${JSON.stringify(jpegResultFields(img, J))}`);
  img[s + 2] -= 2;
  // S-JPEGENC's points
  const P = jpegPoints(img, J, F.result), [id, prim, play, len, packet] = places, B = 0x50000000;
  const pts = JSON.stringify(P.skip ? P : [P.set_call - B, P.run - B, P.release - B, P.base, P.id, P.prim, P.view, P.thumb, P.play.at, P.len, P.packet, P.ctx, P.size]);
  ok(pts === JSON.stringify([set_call, run, release, base, id, prim, prim + 1, prim + 2, play, len, packet, 36, 56]), `${MODEL}: S-JPEGENC's points ${pts}`);
  if (P.skip) return t;
  ok(P.area === (AREA[MODEL] ?? null), `${MODEL}: ImageParam's crop area ${P.area}, want ${AREA[MODEL] ?? 'none'}`);
  if (P.area !== null) {
    // (inc d0; udf00 WIDTH,d0; ext d0; div d1,d0, the width's: the height's follows it)
    const div = [0x40, 0xFB, 0x00, null, null, 0xF2, 0xD0, 0xF2, 0x64];
    let d = set_call - 0x200, r;
    while (d < set_call && !div.every((v, k) => v === null || img[d + k] === v)) d++;
    img[d + 8] = 0x74; r = jpegPoints(img, J, F.result).area; img[d + 8] = 0x64;
    ok(d < set_call && r === null, `(control) the area's divide made another: ${r}`);
  }
  const refused = (p, to, form, what) => { const was = img[p]; img[p] = to; const r = jpegPoints(img, J, F.result).skip ?? ''; img[p] = was; ok(form.test(r), `(control) ${what}: ${r || 'not refused'}`); };
  refused(set_call + 1, img[set_call + 1] + 1 & 0xFF, /^rec_ImgPro_ImageParam 0x\w+ .* calls the function after the getter 0x\w+ 0 times/, "ImageParam's call of the set aimed elsewhere");
  // the thumbnail's length: the first mov (LEN,An),Dm after the test's two arms have met
  let q = P.play.none - B;
  while (q < at + 0x200 && !(img[q] === 0xf8 && img[q + 1] < 0x10 && img[q + 2] === len)) q++;
  refused(q + 2, len + 4, /the lengths at .*and /, "the thumbnail's length read elsewhere");
  return t;
}

const SMALL = ['E118'];
export async function exifSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { areaFns } = await import('../src/lab/lvarea.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, rec = s.storage.rec, header = rec.R.jpeg.header;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); s.camapp.pump(); };
    ok(!rec.fills, `${MODEL}: TAKE's own fill does not write the shot's record here`);
    // one picture read back: {size: what its data decodes to, exif: the two tags, thumb: what is wrong with it, or ''}
    const shoot = () => {
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(1200);
      const v = openVolume((lba, n) => card.read(lba, n)), e = v.find(s.storage.files.at(-1).path.slice(3).replaceAll('\\', '/')), b = v.data(e).subarray(0, e.size);
      const x = readExif(b), px = decodeJpeg(b), at = TIFF + (x.ifd1?.get(THUMB_AT) ?? 0), n = x.ifd1?.get(THUMB_LEN) ?? 0, th = b.subarray(at, at + n);
      let thumb = '';
      if (!n || at + n > header) thumb = `${n} bytes at ${at}`;
      else if (th[0] !== 0xff || th[1] !== 0xd8 || th.findIndex((c, i) => c === 0xff && th[i + 1] === 0xd9) !== n - 2) thumb = `${n} bytes at ${at} are not one JPEG from its SOI to its EOI`;
      else { const d = decodeJpeg(th); if (d.width !== THUMB[0] || d.height !== THUMB[1]) thumb = `${d.width} x ${d.height}`; }
      return { left: rec.result, at: x.ifd1?.get(THUMB_AT), size: `${px.width} x ${px.height}`, exif: `${x.exif.get(WIDTH)} x ${x.exif.get(HEIGHT)}`, thumb, len: n };
    };
    idle(1500);
    // (the setting's id from the code that reads it: E142, E140, E137, E145 and E120 have no table of setting names)
    const id = areaFns(lab.image)?.aspect;
    ok(Number.isInteger(id), `${MODEL}: the aspect setting's id is read from the image: ${id}`);
    for (const [aspect, want] of [[1, '1600 x 1200'], [2, '1584 x 1056']]) {
      s.set(id, aspect);
      idle(300);
      const p = shoot(), L = p.left;
      ok(p.size === want && p.exif === want, `${MODEL}: the picture is ${p.size}, its Exif says ${p.exif}, want ${want}`);
      ok(p.thumb === '' && p.len > 0, `${MODEL}: the thumbnail of ${p.len} bytes: ${p.thumb || 'one 160 x 120 JPEG'}`);
      ok(L && L.asked[0] >= 4000 && L.asked[0] > L.w && L.asked[1] > L.h && L.view === (SMALL.includes(MODEL) ? 0 : 1) && L.thumb.at === p.at + TIFF && L.thumb.len === p.len && `${L.w} x ${L.h}` === want,
        `${MODEL}: the library's destination records: the request's ${L?.asked.join(' x ')}, PlayPic ${L?.view}, the thumbnail's ${JSON.stringify(L?.thumb)} (the file's IFD1 at ${p.at} + ${TIFF}, ${p.len} bytes)`);
    }
    // the mutant: the lengths written to the records' next word
    rec.points_at = { ...rec.points_at, len: rec.points_at.len + 4 };
    let stop = null;
    try { shoot(); } catch (e) { stop = e.message; }
    ok(new RegExp(`S-JPEGENC: rec_ImgPro_Jpeg_Result 0x\\w+ left Size ${header} and`).test(stop ?? ''), `(the mutant) with the lengths where Jpeg_Result does not read them the session stops: ${(stop ?? 'it did not').slice(0, 240)}`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--form') && !process.argv.includes('--session');
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--form')) say(`Jpeg_Result's fields and S-JPEGENC's points (${MODEL})`, await exifForm());
  if (all || process.argv.includes('--session')) say(`the Exif size and the thumbnail (${MODEL})`, await exifSession());
  process.exit(fail ? 1 : 0);
}
