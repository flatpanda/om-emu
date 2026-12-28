// RAW and RAW + JPEG on the 16 bodies before the OM-1 (src/lab/rec.mjs typeFill and RecFile's
// file_type(), record(); docs/model-survey.md finding 178). The lab makes no .ORF there:
//   typeForm    (the image alone, any of the 16) typeFill finds TAKE's making of the shot's file type from the settings
//               33089 and 33329 once, the record's halfword this file's own value for the body, and gives the type the
//               firmware's tests do for each quality and MODE_RAW. Controls: the form broken in one byte, and a second
//               copy of it, are refused by name
//   rawSession  (E144, E130, E118 in bin/test.mjs) MODE_QUALITY and MODE_RAW set as a group. A JPEG quality records a
//               .JPG and lists no S-NOORF; the same quality with RAW records its .JPG (read back from the card and
//               decoded), its header made with the JPEG frame's 0 in the shot's record, lists S-NOORF, says so in the
//               record log and in the picture's sentence, and makes no .ORF; RAW alone stops with the file type in
//               the message and no file. The mutant: file_type() answering 0, as the lab took every
//               picture before, records RAW alone as a .JPG without a word
//   node emu/test/test_raw_old.mjs [--form] [--session]       (OM_EMU_MODEL=E144 | E130 | E118 | another of the 16)
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { MODEL } from '../src/fw/model.mjs';
import { typeFill } from '../src/lab/rec.mjs';
import { SOURCES, pictureSource } from '../src/lab/sources.mjs';

// the shot record's file type on each body (read by hand at the four stores of TAKE's fill)
const RECORD_AT = { E144: 28596, E148: 28604, E139: 25956, E134: 25956, E137: 24816, E142: 23920, E140: 23912, E125: 24072, E145: 24932, E130: 22796,
  E133: 22824, E129: 22204, E132: 30424, E122: 18492, E118: 18428, E120: 18372 };
// and how far behind it TAKE's fill puts its copy: 4 with the second card's type between them, 2 on the E118 family
const COPY_BEHIND = { E118: 2, E120: 2, E122: 2 };
const FORM_BYTES = 0x100, QUALITY = 10, HQ = 1, RAW = 4;

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export async function typeForm() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = Uint8Array.from(loadImage()), T = typeFill(img);
  ok(!T.skip && T.at === RECORD_AT[MODEL] && T.copy === T.at + (COPY_BEHIND[MODEL] ?? 4) && T.quality.id === 33089 && T.raw.id === 33329, `${MODEL}: the file type at the record's +${T.at} (want +${RECORD_AT[MODEL]}), its copy +${T.copy} ${T.skip ?? ''}`);
  if (T.skip) return t;
  // quality 4 RAW, 3 TIFF, another 5 with MODE_RAW 1, else 0
  const got = [[4, 1], [4, 0], [3, 0], [3, 1], [1, 1], [2, 1], [1, 0], [0, 0]].map(([q, m]) => T.type(q, m)).join();
  ok(got === '2,2,1,1,5,5,0,0', `${MODEL}: the types ${got}`);
  // the site: the setting's read whose fill holds the RAW store's offset
  const off = [T.at & 0xFF, T.at >> 8], raw = [0x80, 0x02];
  let at = -1, two = -1;
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xcc || img[p + 2] !== 0x41 || img[p + 3] !== 0x81 || img[p + 4] || img[p + 5]) continue;
    for (let q = p; q < p + 0x90; q++) if (img[q] === off[0] && img[q + 1] === off[1] && [3, 4].some((n) => img[q + n] === raw[0] && img[q + n + 1] === raw[1])) { at = p; two = q + (img[q + 3] === raw[0] ? 4 : 5); }
  }
  const form = img.slice(at, at + FORM_BYTES);
  img[two] = 0x07;
  ok(at > 0 && /^0 makings of the shot's file type /.test(typeFill(img).skip ?? ''), `(control) RAW's type made 7: ${JSON.stringify(typeFill(img))}`);
  img[two] = 0x02;
  let copy = at; while (img[copy] !== 0xfa || img[copy + 2] !== (T.copy & 0xFF) || img[copy + 3] !== T.copy >> 8) copy += 1;
  img[copy] = 0xfb;
  ok(/^0 copies of the shot's file type /.test(typeFill(img).skip ?? ''), `(control) without the copy's store: ${JSON.stringify(typeFill(img))}`);
  img[copy] = 0xfa;
  img.set(form, 0x100);
  ok(/^2 makings of the shot's file type /.test(typeFill(img).skip ?? ''), `(control) a second copy: ${JSON.stringify(typeFill(img))}`);
  return t;
}

export async function rawSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, rec = s.storage.rec, sim = lab.sim, R = rec.R;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); s.camapp.pump(); };
    const used = () => pl.stand_ins_in_use(), said = () => s.storage.log.filter(([, m]) => /S-NOORF/.test(m)).length;
    const onCard = () => { const v = openVolume((lba, n) => card.read(lba, n)); return v.list(v.find(`DCIM/100${s.storage.f.names.folder}`)).map((e) => e.name).filter((n) => /\.(JPG|ORF|TIF)$/.test(n)).sort().join(); };
    const types = [];
    lab.observe(R.jpeg.exec, (l, r) => { const b = sim.read((sim.u32((r.a0 >>> 0) + R.packet.fields.pExifParam) >>> 0) + RECORD_AT[MODEL], 2); types.push(b[0] | b[1] << 8); }, 'test: rec_jpeg_exec');
    const shoot = () => { key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(1200); };
    // (TAKE's own fills write it, but for the file type: rec.mjs take_fills_old)
    const from = SOURCES.picture[rec.old_fills() ? 'fills' : 'exifprm'];
    ok(!rec.fills, `${MODEL}: TAKE's own fill does not write the file type in the shot's record here`);
    idle(1500);
    s.set_group(QUALITY, [HQ, 0]); idle(300); shoot();
    ok(onCard() === 'P1010001.JPG' && types.join() === '0' && !used().includes('S-NOORF') && said() === 0 && pictureSource(used()) === from,
      `${MODEL}: a JPEG quality: the card holds ${onCard()}, the record's type ${types.join()}, nothing said of an .ORF`);
    s.set_group(QUALITY, [HQ, 1]); idle(300); shoot();
    const f = s.storage.files.at(-1), v = openVolume((lba, n) => card.read(lba, n)), e = v.find(f.path.slice(3).replaceAll('\\', '/')), px = decodeJpeg(v.data(e).subarray(0, e.size));
    ok(onCard() === 'P1010001.JPG,P1010002.JPG' && types.join() === '0,0' && px.width === 1600 && px.height === 1200, `${MODEL}: RAW + JPEG: the card holds ${onCard()}, the record's type ${types.join()}, the .JPG ${px.width} x ${px.height}`);
    ok(used().includes('S-NOORF') && said() === 1 && pictureSource(used()) === `${from} ${SOURCES.no_orf}`, `${MODEL}: RAW + JPEG without its .ORF is said: listed ${used().includes('S-NOORF')}, ${said()} log entries, ${pictureSource(used()).slice(-90)}`);
    // the mutant: every picture taken for a JPEG
    const own = rec.file_type;
    rec.file_type = function () { own.call(this); return 0; };
    s.set_group(QUALITY, [RAW, 1]); idle(300); shoot();
    ok(onCard() === 'P1010001.JPG,P1010002.JPG,P1010003.JPG' && said() === 1, `(the mutant) a RAW picture taken for a JPEG: the card holds ${onCard()}, nothing said`);
    rec.file_type = own;
    let why = null;
    try { shoot(); } catch (x) { why = String(x?.message ?? x); }
    ok(/^S-REC(IMAGE|REQ): a picture of the file type 2 \(RAW\) is not made on this body/.test(why ?? '') && onCard() === 'P1010001.JPG,P1010002.JPG,P1010003.JPG', `${MODEL}: RAW alone is refused by name and records nothing (${onCard()}): ${why?.slice(0, 200)}`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--form') && !process.argv.includes('--session');
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--form')) say(`the shot's file type, TAKE's making (${MODEL})`, await typeForm());
  if (all || process.argv.includes('--session')) say(`RAW and RAW + JPEG without REC_IMAGE (${MODEL})`, await rawSession());
  process.exit(fail ? 1 : 0);
}
