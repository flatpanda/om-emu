// The Exif size and the thumbnail of a recorded picture where REC_IMAGE does not run natively (S-RECIMAGE's 16 bodies;
// src/lab/rec.mjs jpegResultFields and image_lab; docs/model-survey.md finding 178):
//   exifForm     (the image alone, any of the 16) jpegResultFields finds rec_ImgPro_Jpeg_Result as the last but one of
//                rec_jpeg_make_image's calls, the shot record's fields it writes and the thumbnail's place, each this
//                file's own value for the body. Controls: the height's store moved by 2, and a second copy of the
//                thumbnail record's builder, are refused by name
//   exifSession  (E144, E148, E139 in bin/test.mjs) a picture at 4:3 and one at 3:2, each read back from the card: its
//                ExifImageWidth and ExifImageHeight are the size its picture data decodes to, and IFD1's thumbnail is
//                ThumbnailLength bytes at ThumbnailOffset, from its SOI to its one EOI, which decode to 160 x 120 in the
//                header area (what follows is not looked at: the firmware leaves the last picture's header there). The mutant: the fields written past the ones the firmware reads leave the
//                size and the length 0, as the lab's files had them, and these checks refuse that
//   node emu/test/test_exif_old.mjs [--form] [--session]       (OM_EMU_MODEL=E144 | E148 | E139 | another of the 16)
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { MODEL, fact } from '../src/fw/model.mjs';
import { jpegResultFields } from '../src/lab/rec.mjs';

// each body's rec_ImgPro_Jpeg_Result (less 0x50000000; its name in REC's trace table, where the build has one), the
// record's thumbnail length and width (the height at + 4) and the record's word that holds the thumbnail's place
const BODY = { E144: [0x3f98bc, 4376, 3948, 28584], E148: [0x3fe1bf, 4376, 3948, 28592], E139: [0x3f8427, 2072, 1644, 25944], E134: [0x40e606, 2072, 1644, 25944],
  E137: [0x3e1b25, 2072, 1644, 24804], E142: [0x3c68b5, 2040, 1644, 23908], E140: [0x3d3726, 2040, 1644, 23900], E125: [0x3fd61d, 2020, 1644, 24060],
  E145: [0x3d174b, 4312, 3948, 24920], E130: [0x3da6cc, 2040, 1644, 22784], E133: [0x3cec13, 2040, 1644, 22812], E129: [0x3aa442, 2008, 1644, 22192],
  E132: [0x3ae116, 2008, 1644, 30412], E122: [0x5115a4, 2548, 2172, 18480], E118: [0x4f829c, 2548, 2172, 18416], E120: [0x4d1dcb, 2548, 2172, 18360] };
const THUMB = [160, 120], WIDTH = 0xA002, HEIGHT = 0xA003, THUMB_AT = 0x201, THUMB_LEN = 0x202, TIFF = 12;

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export async function exifForm() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = Uint8Array.from(loadImage()), J = fact('rec_file').jpeg, F = jpegResultFields(img, J), [at, thumb, width, place] = BODY[MODEL];
  const got = JSON.stringify(F), want = JSON.stringify({ result: 0x50000000 + at, tags: { thumb, width, height: width + 4 }, place, w: THUMB[0], h: THUMB[1] });
  ok(got === want, `${MODEL}: ${got}, want ${want}`);
  if (F.skip) return t;
  // the height's store: the last movhu's destination in the function, mov d0,(H,a0)
  const store = [0xfa, 0x10, F.tags.height & 0xFF, F.tags.height >> 8];
  let s = at;
  while (s < at + 0x400 && !store.every((v, k) => img[s + k] === v)) s++;
  img[s + 2] += 2;
  ok(s < at + 0x400 && /^rec_ImgPro_Jpeg_Result 0x\w+ stores .* after its add 41984/.test(jpegResultFields(img, J).skip ?? ''), `(control) the height's store moved by 2: ${JSON.stringify(jpegResultFields(img, J))}`);
  img[s + 2] -= 2;
  // the thumbnail record's builder: its first add, the place's
  let p = -1;
  for (let q = img.indexOf(0xfa); q >= 0 && p < 0; q = img.indexOf(0xfa, q + 1)) if (img[q + 1] === 0xd2 && (img[q + 2] | img[q + 3] << 8) === place && img[q + 4] === 0xfa && img[q + 5] === 0x04 && img[q + 9] === 0xfc) p = q;
  img.set(img.slice(p, p + 64), 0x100);
  ok(p > 0 && jpegResultFields(img, J).skip === '2 builders of the thumbnail\'s destination record, want 1', `(control) a second copy of the builder: ${JSON.stringify(jpegResultFields(img, J))}`);
  return t;
}

export async function exifSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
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
    ok(!rec.fills, `${MODEL}: rec_jpeg_make_image is stood in as a whole here`);
    // one picture read back: {size: what its data decodes to, exif: the two tags, thumb: what is wrong with it, or ''}
    const shoot = () => {
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(1200);
      const v = openVolume((lba, n) => card.read(lba, n)), e = v.find(s.storage.files.at(-1).path.slice(3).replaceAll('\\', '/')), b = v.data(e).subarray(0, e.size);
      const x = readExif(b), px = decodeJpeg(b), at = TIFF + (x.ifd1?.get(THUMB_AT) ?? 0), n = x.ifd1?.get(THUMB_LEN) ?? 0, th = b.subarray(at, at + n);
      let thumb = '';
      if (!n || at + n > header) thumb = `${n} bytes at ${at}`;
      else if (th[0] !== 0xff || th[1] !== 0xd8 || th.findIndex((c, i) => c === 0xff && th[i + 1] === 0xd9) !== n - 2) thumb = `${n} bytes at ${at} are not one JPEG from its SOI to its EOI`;
      else { const d = decodeJpeg(th); if (d.width !== THUMB[0] || d.height !== THUMB[1]) thumb = `${d.width} x ${d.height}`; }
      return { size: `${px.width} x ${px.height}`, exif: `${x.exif.get(WIDTH)} x ${x.exif.get(HEIGHT)}`, thumb, len: n };
    };
    idle(1500);
    const id = settingNames(MODEL).names.indexOf('MODE_ASPECT_RATIO');
    for (const [aspect, want] of [[1, '1600 x 1200'], [2, '1584 x 1056']]) {
      s.set(id, aspect); idle(300);
      const p = shoot();
      ok(p.size === want && p.exif === want, `${MODEL}: the picture is ${p.size}, its Exif says ${p.exif}, want ${want}`);
      ok(p.thumb === '' && p.len > 0, `${MODEL}: the thumbnail of ${p.len} bytes: ${p.thumb || 'one 160 x 120 JPEG'}`);
    }
    // the mutant: the three fields written to the record's last word instead
    const F = rec.result_at, end = rec.R.exif.size - 4;
    rec.result_at = { ...F, tags: { thumb: end, width: end, height: end } };
    const m = shoot();
    ok(m.exif === '0 x 0' && m.len === 0 && m.exif !== m.size, `(the mutant) with the fields not where the firmware reads them the Exif says ${m.exif} and the thumbnail has ${m.len} bytes, which the checks above refuse`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--form') && !process.argv.includes('--session');
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--form')) say(`Jpeg_Result's fields and the thumbnail's place (${MODEL})`, await exifForm());
  if (all || process.argv.includes('--session')) say(`the Exif size and the thumbnail without REC_IMAGE (${MODEL})`, await exifSession());
  process.exit(fail ? 1 : 0);
}
