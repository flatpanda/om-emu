// The recorded picture's aspect where REC_IMAGE does not run natively (S-RECIMAGE's 16 bodies; src/lab/rec.mjs
// aspectFill and RecFile's aspect(), picture_size(); docs/model-survey.md finding 178):
//   aspectForm     (the image alone, any of the 16) aspectFill finds TAKE's copy of the setting 12417 to the shot's
//                  record once: its settings read is the one another rule found (fact exif_shot, exifShot) or, on E144
//                  and E148, which have a read for each type of setting, the one that asks the id's type of 1; the
//                  record's byte is this file's own value for the body. Controls: the form broken in one byte, and a second copy
//                  of it, are refused by name
//   aspectSession  (E144, E130, E118 in bin/test.mjs) MODE_ASPECT_RATIO set to each value its descriptor allows and a
//                  picture each: the file read back from the card (refs/volume.mjs, refs/jpeg.mjs) has the size this
//                  file gives for the aspect and the packet's ImgAspect is the setting's value; at 4:3 the picture data
//                  is what the lab made before it read the setting. The mutant: aspect() answering 1, as the constant
//                  did, records 1600 x 1200 at 3:2. An aspect without a size in the firmware's list is refused by name
//   node emu/test/test_aspect_old.mjs [--form] [--session]       (OM_EMU_MODEL=E144 | E130 | E118 | another of the 16)
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { MODEL, fact } from '../src/fw/model.mjs';
import { aspectFill } from '../src/lab/rec.mjs';

// the shot record's aspect byte on each body (read by hand at the copy's store, movbu d0,(AT,a0))
const RECORD_AT = { E144: 28812, E148: 28820, E139: 26172, E134: 26172, E137: 25032, E142: 24138, E140: 24130, E125: 24288, E145: 25148, E130: 23012,
  E133: 23040, E129: 22420, E132: 30640, E122: 18672, E118: 18580, E120: 18524 };
// MODE_ASPECT_RATIO's values and the picture's size at each: 3:2, 3:4, 16:9, 1:1, 4:3 (the store's default last)
const SIZES = [[2, 1584, 1056, 3 / 2], [9, 864, 1152, 3 / 4], [3, 1536, 864, 16 / 9], [4, 1216, 1216, 1], [1, 1600, 1200, 4 / 3]];
const FORM_BYTES = 25, SETTING = 12417, NO_SIZE = 10;

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };

export async function aspectForm() {
  const t = tester(), { ok } = t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const img = Uint8Array.from(loadImage()), F = aspectFill(img), E = fact('exif_shot', null);
  ok(!F.skip && F.id === SETTING && F.at === RECORD_AT[MODEL], `${MODEL}: the setting ${F.id} to the record's +${F.at} (want ${SETTING}, +${RECORD_AT[MODEL]}) ${F.skip ?? ''}`);
  // (the typed reads: `mov 15,d1; and d3,d1; cmp TYPE,d1` on the id at +4)
  const typed = ['E144', 'E148'].includes(MODEL), kind = [0x85, 0x0f, 0xf2, 0x0d, 0xa5, SETTING & 15].every((v, k) => img[F.settings - 0x50000000 + 4 + k] === v);
  ok(E !== null && kind === typed && (F.settings === E.settings) === !typed, `${MODEL}: the settings read ${F.settings?.toString(16)}, exifShot's ${E?.settings.toString(16)}, a read of the type ${SETTING & 15} alone: ${kind}`);
  // the site: the one place of the form's first bytes with its store's offset
  let at = -1;
  for (let p = img.indexOf(0x2c); p >= 0; p = img.indexOf(0x2c, p + 1)) if (img[p + 1] === 0x81 && img[p + 2] === 0x30 && img[p + 6] === 0xdd && img[p + 15] === 0xfa && (img[p + 17] | img[p + 18] << 8) === F.at) at = p;
  const form = img.slice(at, at + FORM_BYTES), b16 = img[at + 16];
  img[at + 16] = 0x60;
  ok(at > 0 && /^0 copies of the setting 12417 /.test(aspectFill(img).skip ?? ''), `(control) the store made a halfword's: ${JSON.stringify(aspectFill(img))}`);
  img[at + 16] = b16;
  img.set(form, 0x100);
  ok(/^2 copies of the setting 12417 /.test(aspectFill(img).skip ?? ''), `(control) a second copy: ${JSON.stringify(aspectFill(img))}`);
  return t;
}

export async function aspectSession() {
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
    const s = pl.session, lab = s.lab, rec = s.storage.rec, sim = lab.sim, R = rec.R, header = R.jpeg.header;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); s.camapp.pump(); };
    ok(!rec.fills, `${MODEL}: TAKE's own fill does not write the shot's record here`);
    const packets = [];
    lab.observe(R.jpeg.exec, (l, r) => { const a = r.a0 >>> 0; packets.push([sim.read(a + R.packet.fields.ImgAspect, 1)[0], sim.read((sim.u32(a + R.packet.fields.pExifParam) >>> 0) + RECORD_AT[MODEL], 1)[0]]); }, 'test: rec_jpeg_exec');
    // one picture: its size and its bytes, read back from the card
    const shoot = () => {
      const n = s.storage.files.length;
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(1200);
      const f = s.storage.files.slice(n), v = openVolume((lba, k) => card.read(lba, k)), e = f.length === 1 ? v.find(f[0].path.slice(3).replaceAll('\\', '/')) : null;
      const b = e ? v.data(e).subarray(0, e.size) : null, px = b ? decodeJpeg(b) : null;
      return { b, size: px ? `${px.width} x ${px.height}` : `${f.length} files` };
    };
    const id = settingNames(MODEL).names.indexOf('MODE_ASPECT_RATIO');
    idle(1500);
    let last = null;
    for (const [v, w, h, ratio] of SIZES) {
      s.set(id, v); idle(300);
      last = shoot();
      ok(last.size === `${w} x ${h}` && Math.abs(w / h / ratio - 1) < 0.03, `${MODEL}: at the aspect ${v} the file is ${last.size}, want ${w} x ${h}`);
      ok(JSON.stringify(packets.at(-1)) === `[${v},${v}]`, `${MODEL}: rec_jpeg_exec gets ImgAspect and the record's aspect ${JSON.stringify(packets.at(-1))}, want ${v} twice`);
    }
    // the mutant: the aspect the lab kept before, 1. 4:3 is unchanged by the read, 3:2 is not
    const own = rec.aspect;
    rec.aspect = function () { own.call(this); return 1; };
    const before = shoot();
    ok(before.b && last.b && Buffer.compare(before.b.subarray(header), last.b.subarray(header)) === 0, `${MODEL}: the 4:3 picture's data is the lab's before (${before.b?.length}, ${last.b?.length} bytes)`);
    s.set(id, 2); idle(300);
    const kept = shoot();
    ok(kept.size === '1600 x 1200', `(the mutant) with the aspect kept at 1 a 3:2 picture is ${kept.size}, which the check above refuses`);
    // an aspect the list has no size for
    rec.aspect = () => NO_SIZE;
    let why = null;
    try { rec.picture_size(); } catch (e) { why = e.message; }
    ok(why === `H-PICSIZE: the image aspect ${NO_SIZE} has no size in the firmware's list`, `an aspect without a size is refused by name: ${why}`);
    rec.aspect = own;
    ok(pl.stand_ins_in_use().includes('H-PICSIZE') && pl.stand_ins_in_use().includes('S-JPEGENC'), 'H-PICSIZE and S-JPEGENC are listed');
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`);
  } finally { try { pl.close_session(); } catch { /* closed */ } }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--form') && !process.argv.includes('--session');
  let fail = 0;
  const say = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (all || process.argv.includes('--form')) say(`the shot's aspect, TAKE's copy (${MODEL})`, await aspectForm());
  if (all || process.argv.includes('--session')) say(`the picture's shape by the aspect setting (${MODEL})`, await aspectSession());
  process.exit(fail ? 1 : 0);
}
