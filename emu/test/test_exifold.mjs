// The Exif of a picture's file on the bodies before the OM-1, tag by tag against the shot's record by the body's own
// tag lists (test_exiftie.mjs exifLists and compare), and TAKE's own fills there: on the E118 family (E118, E120, E122;
// src/fw/facts-takeold.mjs, docs/model-survey.md finding 211) and on the 13 after it (src/fw/facts-takemid.mjs, finding
// 221); src/lab/rec.mjs take_fills_old.
//   foldUnits      (the unpacked blocks) the lists of the 16 older bodies: their places in the block and entry counts;
//                  each of the two rules' places on its bodies, {skip} on the other's; controls: a block without the
//                  shot-record fill, without the last fill, with a lookup of another form, without the preset table's
//                  builder, without the widest aperture's derivation; IMG_PRECON's init by its form also on E143,
//                  where it is known
//   recordOf(lab)  the record the serializer was given last, seen at its entry
//   foldFile       one picture's block: every value in it is the record's (PrintIM apart on the E118 family, whose
//                  entries the module makes in the block after the copy, E122 0x5052ea44..0x5052eb8d, X); the tags of
//                  FILLED are what TAKE's fills give for S-LENS's lens and the default settings, and no divide by 0 was
//                  met but the record time's (IMG_PRECON's table is there); those of NOT_FILLED are still the template's,
//                  as H-TAKEFILLS's text says (its words: test_standins.mjs); the control: a record made with the fills
//                  taken away has none of them; and a record made for a bulb shot keeps its measured time
//   foldSession    (the process's model) one picture and foldFile; test_storage.mjs calls foldFile in its own session
//                  of the other bodies, so that only E139 and E140 need one here
//   foldFlash      (in foldSession and foldPoints) the strobe sequence's own fill for a shot without a flash
//                  (src/fw/facts-strobefill.mjs, docs/hle-gaps/4.7.md 4.7.74): Flash and the maker notes' flash mode by
//                  every value of the flash mode's setting; the control: without the fill 0
//   foldPoints     (one of the 16) on E118, E120 and E122 a picture after the focus point was moved: the record holds the
//                  selected point's place; then on each body pictures at the three metering modes, and every value of
//                  every setting the session can set, the fills run at each: none logs, and the exposure program and the
//                  white balance follow. The controls: on the family with the AF module's table of points empty, as it was
//                  before 2026-12-27's rework, the fill logs 0x0f814001 at the moved point; on those with the AE module's
//                  marks (E144, E148, E139, E142, E140) the fill without the mark logs
//   node emu/test/test_exifold.mjs [--units] [--session] [--points]            (OM_EMU_MODEL: any body)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openVolume } from '../refs/volume.mjs';
import { imageBase } from '../src/fw/facts-scan.mjs';
import { takeFillsOld, lensWidest, preconInit, pointsInit } from '../src/fw/facts-takeold.mjs';
import { takeFillsMid } from '../src/fw/facts-takemid.mjs';
import { strobeExif } from '../src/fw/facts-strobefill.mjs';
import { fact } from '../src/fw/model.mjs';
import { div0Sites } from '../src/core/cpufaults.mjs';
import { exifLists, entriesOf, compare, NAMES } from './test_exiftie.mjs';
import { notRun } from './testrun.mjs';

const BASE = 0x50000000, h8 = (v) => (v >>> 0).toString(16).padStart(8, '0'), J = JSON.stringify;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
// the lists of each older body (D): the places in the block of exif, ifd1, gps, interop, main, equip, cam, raw, img and
// foc (ifd0's is 8), then the entries of all eleven (a list with more forms: the first)
const LISTS = {
  E144: [[230,740,818,1028,5548,5638,5956,7114,7288,8986],[18,41,6,1,2,7,26,96,14,141,102]],
  E148: [[230,740,818,1028,5548,5638,5956,7114,7288,8986],[18,41,6,1,2,7,26,96,14,141,102]],
  E139: [[218,728,806,1016,3228,3318,3636,4746,4920,6534],[17,41,6,1,2,7,26,92,14,134,102]],
  E134: [[218,728,806,1016,3228,3318,3636,4746,4920,6534],[17,41,6,1,2,7,26,92,14,134,102]],
  E137: [[218,680,758,968,3180,3270,3576,4662,4836,6438],[17,37,6,1,2,7,25,90,14,133,97]],
  E142: [[218,680,758,968,3148,3238,3556,4666,4840,6382],[17,37,6,1,2,7,26,92,14,128,98]],
  E140: [[218,680,758,968,3148,3238,3544,4630,4804,6346],[17,37,6,1,2,7,25,90,14,128,98]],
  E125: [[218,644,722,932,3092,3182,3488,4586,4760,6362],[17,34,6,1,2,7,25,91,14,133,97]],
  E145: [[230,728,806,1016,5472,5562,5652,6774,6948,8454],[18,40,6,1,2,7,7,93,14,125,70]],
  E133: [[218,680,758,968,3148,3238,3544,4618,4792,6334],[17,37,6,1,2,7,25,89,14,128,97]],
  E130: [[218,680,758,968,3148,3238,3544,4618,4792,6334],[17,37,6,1,2,7,25,89,14,128,96]],
  E129: [[218,716,794,1004,3152,3242,3332,4394,4568,5990],[17,40,6,1,2,7,7,88,14,118,69]],
  E132: [[218,716,794,1004,3152,3242,3332,4814,4988,6410],[17,40,6,1,2,7,7,123,14,118,69]],
  E118: [[230,656,734,944,3632,3722,4028,4934,5108,6566],[18,34,6,1,2,7,25,75,14,121,97]],
  E122: [[230,656,734,944,3632,3722,4028,5018,5192,6650],[18,34,6,1,2,7,25,82,14,121,97]],
  E120: [[230,656,734,944,3632,3722,4028,4922,5096,6530],[18,34,6,1,2,7,25,74,14,119,97]],
};
// the rules' answers, as read in each body's code by hand (D)
const FILLS = {
  E118: { context: 0x61847a9c, packet: 0x61847a94, build: 0x5021b813, ring: [0x5021e50f, 0x50222bc3, 0x5021e578], strobe: 0x5021c0d9, record: 0x5021e9bc, lookup: 0x50215b02,
    take: [0x5021f623, 0x5021e27a, 0x5021f1ac], pic: [0x5021fa56, 0x5021fe96, 0x50220355], set: 0x5051456b, fired: 0x61869414, precon: 0x501b4572, points: 0x5044b5a7, widest: [0x50128af4, 0x50128b22, 0x50128aa9] },
  E120: { context: 0x61847418, packet: 0x61847410, build: 0x50213055, ring: [0x50215bd8, 0x5021a1a7, 0x50215c41], strobe: 0x5021393f, record: 0x50216085, lookup: 0x5020d487,
    take: [0x50216cc2, 0x502157cc, 0x50216875], pic: [0x502170ef, 0x502174ee, 0x502179ad], set: 0x504ed767, fired: 0x61868a9c, precon: 0x501a6872, points: 0x50428065, widest: [0x50126eb4, 0x50126ee2, 0x50126e69] },
  E122: { context: 0x61868d18, packet: 0x61868d10, build: 0x5022f24b, ring: [0x5023200b, 0x50237625, 0x50232074], strobe: 0x5022fb68, record: 0x502324ec, lookup: 0x50228c02,
    take: [0x5023322c, 0x50231d76, 0x50232db3], pic: [0x50233645, 0x50233aae, 0x50233f96], set: 0x5052b51e, fired: 0x6188f260, precon: 0x501a8328, points: 0x504654b7, widest: [0x50139b66, 0x50139b94, 0x50139b1b] },
};
// the rule's answers on the 13 after them (E144's as read in its code by hand, D; the others' by the rule): modes {build,
// bytes, copy, record, standby}, ring {get, fill, free}, take {capture, key, count, after}, exposed {table, index}
const FILLS_MID = {
  E144: { context: 0x620d0528, packet: 0x620d0520, modes: [0x502aced7, 0x620d1ccc, 0x502aeb03, 0x620d1ce0, 0x5029c5fb], build: 0x502a3872, ring: [0x502a6a41, 0x502aaad1, 0x502a6aae], flags: 0x40000000,
    strobe: 0x502a424a, record: 0x502a72c1, take: [0x502a81d8, 0x502a6632, 0x620d0b9c, 0x502a7c7c], pic: [0x502a8412, 0x502a875c, 0x502a8814], set: 0x5030b3cc,
    fired: null, exposed: [0x62127df4, 0x62127df1], widest: 0x501f3e96, precon: 0x501ed0e2, preset: null, pools: null },
  E148: { context: 0x620d1590, packet: 0x620d1588, modes: [0x502acda2, 0x620d2d94, 0x502ae9f3, 0x620d2daa, 0x5029c1ca], build: 0x502a3587, ring: [0x502a6874, 0x502aa91b, 0x502a68e1], flags: 0x40000000,
    strobe: 0x502a3f90, record: 0x502a7119, take: [0x502a8034, 0x502a63d8, 0x620d1c04, 0x502a7ad4], pic: [0x502a826e, 0x502a85a6, 0x502a865e], set: 0x5030f834,
    fired: null, exposed: [0x6212b9c0, 0x6212b9bd], widest: 0x501f6996, precon: 0x501efbca, preset: null, pools: null },
  E139: { context: 0x6210ff1c, packet: 0x6210ff14, modes: [0x502a76c8, 0x62111e3c, 0x502a9259, 0x62111e52, 0x50297032], build: 0x5029e2fd, ring: [0x502a1293, 0x502a52c9, 0x502a1300], flags: 0x40000000,
    strobe: 0x5029eb36, record: 0x502a1b14, take: [0x502a2a16, 0x502a0eb7, 0x62110590, 0x502a24ca], pic: [0x502a2c44, 0x502a2f6d, 0x502a3018], set: 0x50308864,
    fired: null, exposed: [0x621660e8, 0x621660e5], widest: 0x501f5262, precon: 0x501ee79b, preset: null, pools: null },
  E134: { context: 0x62326e4c, packet: 0x62326e44, modes: [0x502c2447, 0x62328e5c, 0x502c3ff2, 0x62328e70, 0x502b028c], build: 0x502b7dc0, ring: [0x502baf78, 0x502bfff3, 0x502bafe5], flags: 0x00010000,
    strobe: 0x502b861b, record: 0x502bb734, take: [0x502bc657, 0x502bab81, 0x623274c0, 0x502bc0cb], pic: [0x502bcb43, 0x502bcf0e, 0x502bcfd4], set: 0x50323e84,
    fired: null, exposed: null, widest: 0x501eaac3, precon: 0x501e3f38, preset: null, pools: null },
  E137: { context: 0x6210fb74, packet: 0x6210fb6c, modes: [0x502a207c, 0x62111b44, 0x502a3c9b, 0x62111b52, 0x502911d7], build: 0x50297e2a, ring: [0x5029acf6, 0x5029fc90, 0x5029ad63], flags: 0x40000000,
    strobe: 0x5029880d, record: 0x5029b5f9, take: [0x5029c415, 0x5029a9a0, 0x621101e8, 0x5029bf64], pic: [0x5029c83c, 0x5029cbf7, 0x5029ccbd], set: 0x502fa6ea,
    fired: null, exposed: null, widest: 0x501e2865, precon: 0x501dbd7d, preset: null, pools: null },
  E142: { context: 0x6223d41c, packet: 0x6223d414, modes: [0x5028f4a7, 0x6223eca0, 0x5028f5c0, 0x6223ecb0, 0x5027c6a3], build: 0x502846fd, ring: [0x50287536, 0x5028b5c4, 0x502875a3], flags: 0x00010000,
    strobe: 0x502850e9, record: 0x50287e80, take: [0x50288d9d, 0x502871bb, 0x6223da98, 0x50288857], pic: [0x502891ce, 0x50289594, 0x50289627], set: 0x502e0048,
    fired: null, exposed: [0x62293d44, 0x62293d41], widest: 0x501ce092, precon: 0x501c7725, preset: null, pools: null },
  E140: { context: 0x6223d2dc, packet: 0x6223d2d4, modes: [0x5029f490, 0x6223eb5c, 0x5029f5a9, 0x6223eb6c, 0x5028b6b6], build: 0x50293744, ring: [0x502965e2, 0x5029b5a3, 0x5029664f], flags: 0x00010000,
    strobe: 0x5029413a, record: 0x50296f2c, take: [0x50297da1, 0x50296267, 0x6223d958, 0x50297904], pic: [0x502981c8, 0x5029858e, 0x50298621], set: 0x502ee484,
    fired: null, exposed: [0x62292710, 0x6229270d], widest: 0x501cdd3e, precon: 0x501c73d1, preset: null, pools: null },
  E125: { context: 0x6224aee8, packet: 0x6224aee0, modes: [0x502b772d, 0x6224cea8, 0x502b92e4, 0x6224ceb8, 0x502a6bec], build: 0x502ad88b, ring: [0x502b053e, 0x502b5357, 0x502b05ab], flags: 0x40000000,
    strobe: 0x502ae136, record: 0x502b0dac, take: [0x502b1bd5, 0x502b01e8, 0x6224b568, 0x502b172d], pic: [0x502b1ffc, 0x502b23b7, 0x502b247d], set: 0x50316769,
    fired: null, exposed: null, widest: 0x50205851, precon: 0x501fb898, preset: null, pools: null },
  E130: { context: 0x62654c60, packet: 0x62654c58, modes: [null, null, null, null, 0x50299ef9], build: 0x502a0a38, ring: [0x502a3873, 0x502a8443, 0x502a38dc], flags: 0x00010000,
    strobe: 0x502a13e0, record: 0x502a3f5e, take: [0x502a4d59, 0x502a350b, 0x62655360, 0x502a48c9], pic: [0x502a516f, 0x502a552a, 0x502a55bc], set: 0x5030363e,
    fired: null, exposed: null, widest: 0x501e0ee5, precon: 0x501d83af, preset: null, pools: null },
  E133: { context: 0x6261d1b8, packet: 0x6261d1b0, modes: [null, null, null, null, 0x502881f5], build: 0x5028fe3a, ring: [0x50292d16, 0x50297bd4, 0x50292d7f], flags: 0x00010000,
    strobe: 0x5029082c, record: 0x5029360c, take: [0x5029446a, 0x502929ae, 0x6261d828, 0x50293fcd], pic: [0x50294886, 0x50294c49, 0x50294cdc], set: 0x502f53e4,
    fired: null, exposed: null, widest: 0x501d2a50, precon: 0x501ca034, preset: null, pools: null },
  E129: { context: 0x62622994, packet: 0x6262298c, modes: [null, null, null, null, 0x5026aefc], build: 0x5027145a, ring: [0x50273f26, 0x502791b3, 0x50273f8f], flags: 0x00000100,
    strobe: 0x50271d7b, record: 0x50274552, take: [0x50275380, 0x50273baf, 0x62623088, 0x50274ed3], pic: [0x502756d2, 0x50275aa5, 0x50275b1e], set: 0x502d6b6c,
    fired: null, exposed: null, widest: null, precon: null, preset: 0x50259b4c, pools: 0x500fb2d9 },
  E132: { context: 0x62624ad0, packet: 0x62624ac8, modes: [null, null, null, null, 0x5026b04f], build: 0x50271589, ring: [0x50274057, 0x5027959b, 0x502740c0], flags: 0x00000100,
    strobe: 0x50271eac, record: 0x50274683, take: [0x502754f7, 0x50273ce0, 0x626251c4, 0x50275046], pic: [0x50275849, 0x50275c1c, 0x50275c95], set: 0x502d8cb1,
    fired: null, exposed: null, widest: null, precon: null, preset: 0x50259b4c, pools: 0x500fb295 },
  E145: { context: 0x61cdd950, packet: 0x61cdd948, modes: [null, null, null, null, 0x5027bfef], build: 0x502825a1, ring: [0x50285099, 0x5028a484, 0x50285106], flags: 0x00000100,
    strobe: 0x50282eb8, record: 0x502856c9, take: [0x5028652a, 0x50284cf4, 0x61cddfc4, 0x5028608c], pic: [0x50286deb, 0x50286989, 0x50286d72, 0x50286e44], set: 0x502eae07,
    fired: null, exposed: null, widest: null, precon: null, preset: 0x5026a814, pools: 0x5010e2aa },
};
const flatMid = (f) => { const M = f.modes, X = f.exposed; return { context: f.context, packet: f.packet, modes: [M.build, M.bytes, M.copy, M.record, M.standby], build: f.build, ring: [f.ring.get, f.ring.fill, f.ring.free], flags: f.ring.flags,
  strobe: f.strobe, record: f.record, take: [f.take.capture, f.take.key, f.take.count, f.take.after], pic: f.pic, set: f.set, fired: f.fired, exposed: X && [X.table, X.index], widest: f.widest, precon: f.precon, preset: f.preset, pools: f.pools }; };
const flat = (f, widest) => ({ context: f.context, packet: f.packet, build: f.build, ring: [f.ring.get, f.ring.fill, f.ring.free], strobe: f.strobe, record: f.record, lookup: f.lookup.fn,
  take: [f.take.capture, f.take.key, f.take.after], pic: f.pic, set: f.set, fired: f.fired, precon: f.precon, points: f.points, widest });

export async function foldUnits({ list = false } = {}) {
  const t = tester(), { ok } = t;
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { FACTS, PORTS } = await import('../src/fw/ports.mjs');
  const thrown = (fn) => { try { return J(fn()); } catch (e) { return e.message; } };
  const e143 = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS.E143));
  if (fs.existsSync(e143)) { const a = preconInit(new Uint8Array(fs.readFileSync(e143))); ok(a === 0x502a49b3, `E143: IMG_PRECON's init by its form ${h8(a)}, known 502a49b3`); } else notRun('IMG_PRECON\'s init on E143', 'its main block is not unpacked');
  for (const m of Object.keys(MODELS).filter((k) => !['E143', 'E146', 'E147'].includes(k))) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`the Exif tag lists on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), L = exifLists(img), { base } = imageBase(img), copy = FACTS[m].rec_file.exif.copy;
    const got = L && [NAMES.slice(1).map((n) => L.lists[n].at), NAMES.map((n) => L.lists[n].forms[0].count)];
    if (list) console.log(`  ${m}: ${J(got)},`);
    ok(J(got) === J(LISTS[m]), `${m}: the serializer's lists ${J(got)}, pinned ${J(LISTS[m])}`);
    const rule = (b) => takeFillsOld(b, { base, copy });
    const mid = (b) => takeFillsMid(b, { base, copy }), with_ = (edit) => { const b = img.slice(); edit(b); return b; }, o = (a) => a - BASE;
    const asked = (FILLS[m] ?? FILLS_MID[m]).strobe, E = strobeExif(img, asked);
    ok(J([E.fn, E.at, E.record, E.mode]) === J(STROBE[m]), `${m}: the strobe sequence's fill without a flash ${J(E, (k, v) => (typeof v === 'number' ? h8(v) : v))}`);
    ok(/: 0 fills|blocks of the flash's mode/.test(thrown(() => strobeExif(with_((b) => { b[o(E.fn)] = 0; }), asked))), `${m}: control: without that fill's head`);
    if (!FILLS[m]) {
      const r = rule(img), f = mid(img);
      ok(typeof r.skip === 'string', `${m}: a body of another form is skipped: ${J(r)}`);
      ok(J(flatMid(f)) === J(FILLS_MID[m]) && f.kind.at === 52 && f.kind.value === 11, `${m}: TAKE's fills ${J(flatMid(f), (k, v) => (typeof v === 'number' ? h8(v) : v))}`);
      ok(typeof mid(with_((b) => { b[o(f.record)] = 0xff; })).skip === 'string', `${m}: control: without the shot-record fill the rule skips`);
      ok(/does not call the EXIF set/.test(thrown(() => mid(with_((b) => { b.fill(0, o(f.pic.at(-1)), o(f.pic.at(-1)) + 0x600); })))), `${m}: control: without the third fill's code`);
      ok(/0 frees of the ring's slots/.test(thrown(() => mid(with_((b) => { b[o(f.ring.free)] = 0xff; })))), `${m}: control: without the ring's free`);
      if (f.widest) ok(mid(with_((b) => { b[o(f.widest)] = 0xff; })).widest === null, `${m}: control: without the derivation of the widest apertures`);
      if (f.preset) ok(/0 functions that only build/.test(thrown(() => mid(with_((b) => { b[o(f.preset)] = 0xff; })))), `${m}: control: without the preset table's function`);
      continue;
    }
    ok(typeof mid(img).skip === 'string', `${m}: the later bodies' rule skips it`);
    const at = (a) => PORTS[m][a], f = rule(img), wide = lensWidest(img, at(0x50129A3E), at(0x501299A2));
    ok(J(flat(f, wide)) === J(FILLS[m]), `${m}: TAKE's fills ${J(flat(f, wide), (k, v) => (typeof v === 'number' ? h8(v) : v))}`);
    ok(f.lookup.entry === 20 && f.lookup.flag === 4 && f.lookup.at === 12 && f.kind.at === 52 && f.kind.value === 11 && f.ring.flags === 256, `${m}: the lookup, the packet's kind and the ring slot's flags ${J([f.lookup, f.kind, f.ring.flags])}`);
    ok(typeof rule(with_((b) => { b[o(f.record)] = 0xff; })).skip === 'string', `${m}: control: without the shot-record fill the rule skips`);
    ok(/0 rows of three fills/.test(thrown(() => rule(with_((b) => { b[o(f.pic[2])] = 0; })))), `${m}: control: without the last fill`);
    ok(/not the family's form/.test(thrown(() => rule(with_((b) => { b[o(f.lookup.fn)] = 0; })))), `${m}: control: a lookup of another form`);
    ok(/0 inits/.test(thrown(() => rule(with_((b) => { b[o(f.precon)] = 0; })))), `${m}: control: without IMG_PRECON's init`);
    ok(/0 inits of the AF module's focus points/.test(thrown(() => pointsInit(with_((b) => { b[o(f.points)] = 1; })))), `${m}: control: without the focus points' init`);
    ok(/0 rows of five calls/.test(thrown(() => lensWidest(img, at(0x501299A2), at(0x50129A3E)))), `${m}: control: the derivations' ends the other way round`);
  }
  return t;
}

// the serializer's entry: a0 is still the record where it writes the byte-order mark (X: the 16 bodies' files)
export function recordOf(lab, size) {
  const seen = { L: exifLists(lab.image), record: null, runs: 0 };
  lab.observe(seen.L.entry, (l, r) => { seen.at = r.a0 >>> 0; seen.record = l.sim.read(seen.at, size).slice(); seen.runs += 1; }, 'obs-test: the serializer');
  return seen;
}
const SHOT_TV = 41002, TV_BULB = -32768;           // the shot's Tv setting, and BULB's value of it
const u16 = (b, o) => b[o] | b[o + 1] << 8, u32 = (b, o) => (u16(b, o) | u16(b, o + 2) << 16) >>> 0;
const text = (b) => String.fromCharCode(...b).replace(/\0[^]*$/, '');
const VALUE = { 2: text, 3: (b) => Array.from({ length: b.length / 2 }, (_, k) => u16(b, 2 * k)).join(' '), 5: (b) => Array.from({ length: b.length / 8 }, (_, k) => `${u32(b, 8 * k)}/${u32(b, 8 * k + 4)}`).join(' ') };
// what TAKE's fills give for S-LENS's 12-40mm F2.8 PRO (X, the 13 bodies with a mount), and the template's value, which
// the file had before: [list, tag, filled, template's]
export const FILLED = [
  ['ifd0', 0x011a, '350/1', '0/0'], ['exif', 0x9205, '761/256', '300/100'], ['exif', 0x9207, '5', '0'], ['exif', 0xa432, '12/1 40/1 28/10 28/10', '0/0 0/0 0/0 0/0'],
  ['exif', 0xa434, '12-40mm F2.8 PRO', ''], ['equip', 0x0203, '12-40mm F2.8 PRO', ''], ['equip', 0x0207, '12', '0'], ['equip', 0x0208, '40', '0'], ['cam', 0x0202, '5', '0'],
];
// on the three without a mount no lens tag, the built-in lens's widest aperture as S-EXIFPRM's, the resolution by the
// picture's size (E132 stops at its clock setting, whose picture is smaller, finding 175), and the field sensors' pressure
const COMPACT = (dpi) => [['ifd0', 0x011a, `${dpi}/1`, '0/0'], ['exif', 0x9207, '5', '0'], ['exif', 0xa405, '25', '0'], ['exif', 0x9402, '1013/1', '0/4294967295'], ['cam', 0x0202, '5', '0'], ['cam', 0x0900, '1013', '0']];
const FILLED_ON = { E129: COMPACT(314), E145: COMPACT(314), E132: COMPACT(160) };
// what no fill the lab runs gives on the 16 (H-TAKEFILLS's text names them; finding 221): REC_PREPRO's white balance gains
const NOT_FILLED = [['img', 0x0100, '256 256 256 256']];
// the flash mode's setting, and at its first value Flash and cam 0400 of a file (X; null: the fill leaves cam 0400 at 0)
const FLASH_MODE = 16, FLASH_FILE = { E118: [24, 0], E120: [24, 0], E122: [16, 0], E144: [8, 2], E148: [8, 2], E139: [8, 2], E134: [8, 2], E137: [8, 2], E142: [8, 2], E140: [8, 2], E125: [8, 2], E130: [8, 2], E133: [8, 2],
  E129: [24, null], E132: [24, null], E145: [16, null] };
// the strobe sequence's fill: its address, the request in TAKE's context, the record in the request and the mode's
// words by strobeExif (D; E144's, E130's, E122's, E118's and E120's read by hand, the others' by the rule)
const STROBE = {
  E118: [0x50294d8e, 1292, 24, 0x61869e44], E120: [0x50289fe2, 1272, 24, 0x6186922c], E122: [0x502abfe6, 1292, 16, null],
  E144: [0x50162b2a, 1708, 28, null], E148: [0x50163433, 1708, 28, null], E139: [0x50163f79, 1704, 28, null], E134: [0x5015ce89, 1708, 28, null],
  E137: [0x50150b2a, 1708, 28, null], E142: [0x501461bb, 1712, 28, null], E140: [0x50146238, 1712, 28, null], E125: [0x50162d54, 1716, 28, null],
  E130: [0x5014dcfc, 1848, 20, null], E133: [0x5014ad20, 1704, 24, null], E129: [0x50146c5c, 1836, 20, null], E132: [0x50146cc4, 1836, 20, null],
  E145: [0x5015871b, 1708, 20, null],
};
export const PRINTIM = 'ifd0 c4a5';
export function foldFile(ok, { model, lab, rec, block, seen }) {
  const { L } = seen, c = compare(block, seen.record, L, lab.image), family = !!FILLS[model], filled = FILLED_ON[model] ?? FILLED;
  const wrong = c.wrong.filter((x, k) => !(family && c.at[k] === PRINTIM));
  ok(seen.runs === 1 && wrong.length === 0 && NAMES.every((n) => c.tags[n]?.length), `the file's Exif against the shot's record by the body's tag lists (${seen.runs} runs of the serializer): ${wrong.length} wrong: ${wrong.slice(0, 5).join('; ')}`);
  const read = (record) => filled.flatMap(([n, tag]) => { const e = c.tags[n]?.find((x) => x.tag === tag); return e ? [`${n} ${tag.toString(16)} ${VALUE[e.type](record.subarray(e.off, e.off + e.bytes))}`] : []; });
  const want = (k) => filled.flatMap((f) => (c.tags[f[0]]?.some((x) => x.tag === f[1]) ? [`${f[0]} ${f[1].toString(16)} ${f[k]}`] : []));
  const got = read(seen.record);
  if (!['E143', 'E146', 'E147'].includes(model)) {
    ok(J(got) === J(want(2)) && got.length === filled.length, `TAKE's fills in the file: ${J(got)}, want ${J(want(2))}`);
    const left = NOT_FILLED.map(([n, tag]) => [n, tag, ...(c.tags[n] ?? []).filter((x) => x.tag === tag).map((e) => VALUE[e.type](seen.record.subarray(e.off, e.off + e.bytes)))]);
    ok(J(left) === J(NOT_FILLED), `the white balance gains, which H-TAKEFILLS's text says are not a camera's: ${J(left)}, want ${J(NOT_FILLED)} (a fill that gives them now: change the text too)`);
    const [flash, mode] = [['exif', 0x9209], ['cam', 0x0400]].map(([n, tag]) => c.tags[n].filter((x) => x.tag === tag).map((e) => u16(seen.record, e.off))[0]);
    ok(flash === FLASH_FILE[model][0] && mode === (FLASH_FILE[model][1] ?? 0), `the file's Flash ${flash} and flash mode ${mode}, want ${J(FLASH_FILE[model])}`);
    const rate = fact('card.movie_rate', null)?.div, zeros = div0Sites().map(([pc]) => pc - imageBase(lab.image).base + BASE).filter((pc) => pc !== rate);
    ok(!zeros.length, `the fills divide by 0 at ${zeros.map(h8)}`);
    const O = rec.fills_old;
    rec.fills_old = { skip: 'taken away by the test' };
    try { const x = rec.exif_param().x, none = read(lab.sim.read(x, seen.record.length)); ok(J(none) === J(want(3)), `the control: without them the record has the template's: ${J(none)}`); } finally { rec.fills_old = O; }
    // a bulb shot's time, put back over the fills': the record alone, S-EXIFPRM's read of the Tv answered with BULB
    // (the fills keep the session's own, and would leave its time)
    const p = rec.s, L0 = p.lab, E = fact('exif_shot'), call = L0.call, held = p.camapp.held_ms;
    L0.call = function (fn, regs, ...a) { return fn === E.settings && regs?.d0 === SHOT_TV ? { d0: TV_BULB } : call.call(this, fn, regs, ...a); };
    p.camapp.held_ms = 2500;
    try { const x = rec.exif_param().x, time = VALUE[5](lab.sim.read(x + E.tv.at, 8)); ok(time === '250/100' && rec.exif_shot.tv === TV_BULB, `a bulb shot of 2500 ms has the time ${time}`); } finally { delete L0.call; p.camapp.held_ms = held; }
  }
  return c;
}

// Flash (9209) and the flash mode (cam 0400, foc 1200) of a shot without a flash at each value of the flash mode, the
// setting group 16, set as the menu sets it. What the fill reads of it: whether the flash is to fire (the setting 16 of
// the store), red-eye, slow sync and the second curtain, all by one getter; and on the 13 after the E118 family the
// strobe module's property that the mode is not off (E144's 62, 0x50162a1d). The values 5, 6 and 10 are fill-in, fill-in
// with red-eye and off. (E129, E132 and E145 leave cam 0400 at 0, X)
export async function foldFlash(ok, { model, p, lab, rec, seen }) {
  const { setGroup } = await import('./test_seqframes.mjs');
  const img = lab.image, F = rec.fills_old, at = F.strobe_exif.fn - BASE, by = new Map(), call = (o) => (img[o] === 0xdd ? o + (u32(img, o + 1) | 0) : -1);
  for (let o = at - 0x200; o < at + 0x600; o++) for (const [n, id] of [[2, img[o] === 0x80 ? img[o + 1] : null], [3, img[o] === 0x2c ? u16(img, o + 1) : null]]) {
    if (id !== null && call(o + n) > 0) { const g = call(o + n); by.set(g, (by.get(g) ?? new Set()).add(id)); }
  }
  const all = [...by].filter(([, ids]) => ids.has(FLASH_MODE) && ids.size >= 4);
  ok(all.length === 1, `${model}: one getter of the flash's settings: ${J(all.map(([g, ids]) => [h8(g + BASE), [...ids]]))}`);
  const [g, had] = all[0], ids = [...had].slice(0, 4), get = (id) => lab.call(g + BASE, { d0: id }, null, null, 200000).d0 & 0xFFFF;
  const off = (n, tag) => seen.L.lists[n].forms.flatMap((f) => entriesOf(img, f)).find((e) => e.tag === tag)?.off, flash = off('exif', 0x9209), modes = [off('foc', 0x1200), ...(FLASH_FILE[model][1] === null ? [] : [off('cam', 0x0400)])];
  const file = () => { const { x } = rec.exif_param(), r = lab.sim.read(x, rec.R.exif.size); return [u16(r, flash), ...new Set(modes.map((a) => u16(r, a)))]; };
  const d = lab.descriptor(FLASH_MODE).address, w = (a) => lab.sim.u32(a) >>> 0, size = w(d + 12), values = Array.from({ length: (size & 0xFFFF) / (size >>> 16) }, (_, k) => w(w(d + 8) + 4 * k)), was = lab.get(FLASH_MODE);
  // (E148 has no red-eye and no first-curtain slow sync)
  const later = !FILLS[model], red = model !== 'E148', got = {}, wrong = [];
  try {
    for (const v of values) {
      setGroup(p, FLASH_MODE, v); p.settle('the flash mode');
      const [fires, eye, slow, second] = ids.map((id) => get(id) === 1), none = later && [10, 29].includes(v);
      const want = [(none ? 16 : fires ? 8 : model === 'E122' ? 16 : 24) + (eye ? 64 : 0), (fires ? 2 : 0) + (eye ? 4 : 0) + (slow ? 8 : 0) + (second ? 32 : 0)];
      got[v] = file();
      if (J(got[v]) !== J(want)) wrong.push(`${v}: ${J(got[v])}, want ${J(want)}`);
    }
    ok(!wrong.length && values.length >= 4, `${model}: Flash and the flash mode at ${values.length} values of the flash mode: ${wrong.join('; ')}`);
    ok(J([got[5], got[6], got[10]?.[0]]) === J([[8, 2], red ? [72, 6] : undefined, later || model === 'E122' ? 16 : 24]), `${model}: fill-in, with red-eye and off: ${J([got[5], got[6], got[10]])}`);
    setGroup(p, FLASH_MODE, 5); p.settle('the flash mode');
    rec.fills_old = { ...F, strobe_exif: null };
    ok(J(file()) === '[0,0]', `${model}: the control: without the strobe sequence's fill ${J(file())}`);
  } finally { rec.fills_old = F; setGroup(p, FLASH_MODE, was); p.settle('the flash mode'); }
}

export async function foldSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  t.model = MODEL;
  const s = await openSession({ settle: 600 });
  try {
    const step = (x) => { const r = s.step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); return r; };
    const p = s.player.session, lab = p.lab, rec = p.storage.rec, seen = recordOf(lab, rec.R.exif.size);
    for (const x of ['s1:down', 'wait:700', 's2:down', 'wait:1000', 's2:up', 's1:up', 'wait:1500']) step(x);
    const name = p.camapp.images.at(-1)?.file?.path, vol = openVolume((lba, k) => p.storage.card.read(lba, k)), b = vol.data(vol.find(name.split('\\').slice(1).join('/')));
    foldFile(ok, { model: MODEL, lab, rec, block: b.subarray(12), seen });
    if (rec.old_fills()) await foldFlash(ok, { model: MODEL, p, lab, rec, seen });
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return t;
}

// the focus point's number as its place in the picture, in the maker notes' 320 x 240: nine columns and nine rows (X)
const pointAt = (n) => [Math.round(159 + 28.5 * (n % 9 - 4)), Math.round(119 + 18.5 * (Math.floor(n / 9) - 4))];
const POINT = 34994, POINT_MIDDLE = 40, DESCRIPTORS_E143 = 0x60615de4;
// the tags that must follow the settings: MeteringMode, ExposureProgram, ExposureMode, WhiteBalance, the maker note's
const FOLLOW = [['exif', 0x9207], ['exif', 0x8822], ['exif', 0xa402], ['exif', 0xa403], ['cam', 0x0200], ['cam', 0x0202], ['cam', 0x0500], ['cam', 0x0520]];
// the metering object's values (test_expose.mjs), the Exif MeteringMode and the maker note's low byte of it
const METERED = [[0, 2, 2], [1, 3, 3], [2, 5, 5]], PROPERTY_SET = 0x5004188B, METERING = 0x80a1;
export async function foldPoints() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  t.model = MODEL;
  const s = await openSession({ settle: 400 });
  try {
    const step = (x) => { const r = s.step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); return r; };
    for (const x of ['s2', 'wait:1500']) step(x);
    const p = s.player.session, lab = p.lab, { sim } = lab, rec = p.storage.rec, seen = recordOf(lab, rec.R.exif.size);
    const family = !!FILLS[MODEL];
    if (family) {
      const point = () => lab.call(fact('exif_shot').settings, { d0: POINT, d1: 0, a0: 0 }, null, null, 2000000).d0;
      const places = (b, [x, y]) => Array.from({ length: b.length / 2 - 1 }, (_, k) => 2 * k).filter((o) => u16(b, o) === x && u16(b, o + 2) === y);
      const middle = places(sim.read(rec.exif_param().x, rec.R.exif.size), pointAt(POINT_MIDDLE));
      ok(point() === POINT_MIDDLE && middle.length === 1, `the middle point ${point()} at ${J(pointAt(POINT_MIDDLE))}: ${middle.length} places in the record`);
      // (E122's first LEFT brings the point's frame up alone)
      for (const x of ['left', 'left', 's2', 'wait:1500']) step(x);
      const moved = point(), got = [u16(seen.record, middle[0]), u16(seen.record, middle[0] + 2)], files = p.camapp.images.filter((i) => i.file).length;
      ok(files === 2 && moved !== POINT_MIDDLE && J(got) === J(pointAt(moved)), `a picture with the point ${moved}: ${files} files, the record's place ${J(got)}, want ${J(pointAt(moved))}`);
    }
    const offOf = (n, tag) => seen.L.lists[n].forms.flatMap((f) => entriesOf(lab.image, f)).find((e) => e.tag === tag).off;
    // MeteringMode, whose setting is none of the sweep's: a picture at each of its three values, ESP last; before the
    // sweep, for a picture after every setting was changed can stop (E134: the kernel's break -109 at S2, X)
    const metered = [];
    for (const [value] of METERED) {
      lab.call(A(PROPERTY_SET), { d0: METERING, d1: 0, a0: 0, a1: value }, null, null, 2000000);
      for (const x of ['s2', 'wait:1500']) step(x);
      metered.push([value, u16(seen.record, offOf('exif', 0x9207)), u16(seen.record, offOf('cam', 0x0202)) & 0xFF]);
    }
    ok(J(metered) === J(METERED), `pictures at the metering modes centre-weighted, spot and ESP have ${J(metered)}, want ${J(METERED)}`);
    await foldFlash(ok, { model: MODEL, p, lab, rec, seen });
    // every setting of the descriptor DB (setnames.mjs descriptorLists) at its values, of a long list some 16
    const rd16 = (a) => u16(sim.read(a, 2), 0), rd32 = (a) => sim.u32(a) >>> 0, { base } = imageBase(lab.image), inImage = (a) => a >= base && a - base < lab.image.length;
    const follow = FOLLOW.map(([n, tag]) => [`${n} ${tag.toString(16)}`, offOf(n, tag), new Set()]);
    const stops = [], had = new Set(), S = p.constructor, hooks = S.SET_HOOKS;
    S.SET_HOOKS = 1000000;
    let runs = 0;
    for (let a = PORTS[MODEL][DESCRIPTORS_E143]; ; a += 20) {
      const id = rd16(a), allowed = rd32(a + 4), values = rd32(a + 8), size = rd16(a + 14), n = size ? Math.floor(rd16(a + 12) / size) : 0;
      if (!inImage(allowed) || (values && !inImage(values))) break;
      if (had.has(id) || !n) continue;
      had.add(id);
      const all = Array.from({ length: n }, (_, k) => (values ? rd32(values + 4 * k) : size === 1 ? sim.read(allowed + k, 1)[0] : rd16(allowed + 2 * k))), was = lab.get(id);
      const set = (v) => { try { p.step(`SET:${id}=${v}`); if (!family) p.settle('the setting'); return true; } catch { return false; } };        // (one the lab's setter does not take)
      for (const v of new Set(all.filter((_, k) => n <= 48 || k === n - 1 || k % Math.ceil(n / 16) === 0))) {
        if (!set(v)) continue;
        runs += 1;
        try { const { x } = rec.exif_param(); for (const [, off, had_] of follow) had_.add(rd16(x + off)); } catch (e) { stops.push(`setting ${id} at ${v}: ${e.message}`); }
      }
      set(was);
    }
    S.SET_HOOKS = hooks;
    ok(['exif 8822', 'cam 500'].every((n) => follow.find(([k]) => k === n)[2].size > 1), `ExposureProgram and the maker note's white balance follow the settings: ${J(follow.map(([k, , v]) => [k, [...v]]))}`);
    if (process.env.OM_FOLD_ALL) console.log(`${MODEL} ${J(follow.map(([k, , v]) => [k, [...v].sort((a, b) => a - b).join(' ')]))}`);
    ok(runs > 3000 && !stops.length, `the fills at every value of ${had.size} settings: ${runs} runs, ${stops.length} stop: ${stops.slice(0, process.env.OM_FOLD_ALL ? 200 : 3).join('; ')}`);
    if (!family) {
      // (the AE module's mark, which the lab holds for the last fills: without it the AF maker-note fill logs)
      const F = rec.fills_old, X = F.exposed;
      if (X) {
        F.exposed = null;
        let why = 'nothing';
        try { rec.exif_param(); } catch (e) { why = e.message; } finally { F.exposed = X; }
        ok(/H-TAKEFILLS: the shot's last fills, 1 of 3, .* logged 0x0e00(3403|00ff)/.test(why), `the control: without the AE module's mark: ${why}`);
      }
      return t;
    }
    // the first table, by the init's code: `mov TABLE,a0; clr d0; mov 162,d1`
    const code = sim.read(pointsInit(lab.image), 0x60), at = code.findIndex((_, k) => J([...code.subarray(k + 6, k + 10)]) === J([0x00, 0x2d, 0xa2, 0x00])), table = u32(code, at + 2), kept = sim.read(table, 162).slice();
    sim.write(table, new Uint8Array(162));
    let why = 'nothing';
    try { rec.exif_param(); } catch (e) { why = e.message; } finally { sim.write(table, kept); }
    ok(/H-TAKEFILLS: the shot's last fills, 1 of 3, .* logged 0x0f814001/.test(why), `the control: with no table of the points: ${why}`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const has = (x) => process.argv.includes(x), both = !has('--units') && !has('--session') && !has('--points');
  let fail = 0;
  const say = (what, r) => { console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (both || has('--units')) say('the older bodies\' tag lists and TAKE\'s fills', await foldUnits({ list: has('--list') }));
  if (both || has('--session')) { const r = await foldSession(); say(`a file's Exif against the shot's record (${r.model})`, r); }
  if (has('--points')) { const r = await foldPoints(); say(`TAKE's fills at each focus point and setting (${r.model})`, r); }
  process.exit(fail ? 1 : 0);
}
