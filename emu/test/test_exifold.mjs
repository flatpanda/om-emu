// The Exif of a picture's file on the bodies before the OM-1, tag by tag against the shot's record by the body's own
// tag lists (test_exiftie.mjs exifLists and compare), and TAKE's own fills on the E118 family (E118, E120, E122;
// src/fw/facts-takeold.mjs, src/lab/rec.mjs take_fills_old; docs/model-survey.md finding 211).
//   foldUnits      (the unpacked blocks) the lists of the 16 older bodies: their places in the block and entry counts;
//                  the rules' places on E118, E120 and E122, {skip} on the other 13; controls: a block without the
//                  shot-record fill, without the last of the three last fills, with a lookup of another form, and
//                  without the preset table's builder; IMG_PRECON's init by its form also on E143, where it is known
//   recordOf(lab)  the record the serializer was given last, seen at its entry
//   foldFile       one picture's block: every value in it is the record's (PrintIM apart on the E118 family, whose
//                  entries the module makes in the block after the copy, E122 0x5052ea44..0x5052eb8d, X); on that
//                  family the tags of FILLED are what TAKE's fills give for S-LENS's lens and the default settings, and
//                  no divide by 0 was met but the record time's (IMG_PRECON's table is there); on the others the tags
//                  are the template's, still (finding 211, Open); the control: a record made with the fills taken away
//                  has none of them; and a record made for a bulb shot keeps its measured time
//   foldSession    (the process's model) one picture and foldFile; test_storage.mjs calls foldFile in its own session
//                  of the other bodies, so that only E139 and E140 need one here
//   foldPoints     (E118, E120 or E122) a picture after the focus point was moved: the record holds the selected point's
//                  place; then every value of every setting the session can set, the fills run at each: none logs.
//                  The control: with the AF module's table of points empty, as it was before 2026-12-27's rework, the
//                  fill logs 0x0f814001 at the moved point
//   node emu/test/test_exifold.mjs [--units] [--session] [--points]            (OM_EMU_MODEL: any body)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openVolume } from '../refs/volume.mjs';
import { imageBase } from '../src/fw/facts-scan.mjs';
import { takeFillsOld, lensWidest, preconInit, pointsInit } from '../src/fw/facts-takeold.mjs';
import { fact } from '../src/fw/model.mjs';
import { div0Sites } from '../src/core/cpufaults.mjs';
import { exifLists, compare, NAMES } from './test_exiftie.mjs';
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
    if (!FILLS[m]) { const r = rule(img); ok(typeof r.skip === 'string', `${m}: a body of another form is skipped: ${J(r)}`); continue; }
    const at = (a) => PORTS[m][a], f = rule(img), wide = lensWidest(img, at(0x50129A3E), at(0x501299A2));
    ok(J(flat(f, wide)) === J(FILLS[m]), `${m}: TAKE's fills ${J(flat(f, wide), (k, v) => (typeof v === 'number' ? h8(v) : v))}`);
    ok(f.lookup.entry === 20 && f.lookup.flag === 4 && f.lookup.at === 12 && f.kind.at === 52 && f.kind.value === 11 && f.ring.flags === 256, `${m}: the lookup, the packet's kind and the ring slot's flags ${J([f.lookup, f.kind, f.ring.flags])}`);
    const with_ = (edit) => { const b = img.slice(); edit(b); return b; }, o = (a) => a - BASE;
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
// what TAKE's fills give for S-LENS's 12-40mm F2.8 PRO (X, E118, E120 and E122), and the template's value, which the
// file had before and the other bodies' still has: [list, tag, filled, template's]
export const FILLED = [
  ['ifd0', 0x011a, '350/1', '0/0'], ['exif', 0x9205, '761/256', '300/100'], ['exif', 0x9207, '5', '0'], ['exif', 0xa432, '12/1 40/1 28/10 28/10', '0/0 0/0 0/0 0/0'],
  ['exif', 0xa434, '12-40mm F2.8 PRO', ''], ['equip', 0x0203, '12-40mm F2.8 PRO', ''], ['equip', 0x0207, '12', '0'], ['equip', 0x0208, '40', '0'], ['cam', 0x0202, '5', '0'],
];
export const PRINTIM = 'ifd0 c4a5';
export function foldFile(ok, { model, lab, rec, block, seen }) {
  const { L } = seen, c = compare(block, seen.record, L, lab.image), family = !!FILLS[model];
  const wrong = c.wrong.filter((x, k) => !(family && c.at[k] === PRINTIM));
  ok(seen.runs === 1 && wrong.length === 0 && NAMES.every((n) => c.tags[n]?.length), `the file's Exif against the shot's record by the body's tag lists (${seen.runs} runs of the serializer): ${wrong.length} wrong: ${wrong.slice(0, 5).join('; ')}`);
  const read = (record) => FILLED.flatMap(([n, tag]) => { const e = c.tags[n]?.find((x) => x.tag === tag); return e ? [`${n} ${tag.toString(16)} ${VALUE[e.type](record.subarray(e.off, e.off + e.bytes))}`] : []; });
  const want = (k) => FILLED.flatMap((f) => (c.tags[f[0]]?.some((x) => x.tag === f[1]) ? [`${f[0]} ${f[1].toString(16)} ${f[k]}`] : []));
  const got = read(seen.record);
  if (family) {
    ok(J(got) === J(want(2)) && got.length === FILLED.length, `TAKE's fills in the file: ${J(got)}, want ${J(want(2))}`);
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
  } else if (!['E143', 'E146', 'E147'].includes(model)) ok(got.every((x, k) => x === want(3)[k] || x.startsWith('exif 9205')), `the tags TAKE's fills would give are still the template's here (finding 211, Open): ${J(got)}`);
  return c;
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
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return t;
}

// the focus point's number as its place in the picture, in the maker notes' 320 x 240: nine columns and nine rows (X)
const pointAt = (n) => [Math.round(159 + 28.5 * (n % 9 - 4)), Math.round(119 + 18.5 * (Math.floor(n / 9) - 4))];
const POINT = 34994, POINT_MIDDLE = 40, DESCRIPTORS_E143 = 0x60615de4;
export async function foldPoints() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  t.model = MODEL;
  const s = await openSession({ settle: 400 });
  try {
    const step = (x) => { const r = s.step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); return r; };
    for (const x of ['s2', 'wait:1500']) step(x);
    const p = s.player.session, lab = p.lab, { sim } = lab, rec = p.storage.rec, seen = recordOf(lab, rec.R.exif.size);
    const point = () => lab.call(fact('exif_shot').settings, { d0: POINT, d1: 0, a0: 0 }, null, null, 2000000).d0;
    const places = (b, [x, y]) => Array.from({ length: b.length / 2 - 1 }, (_, k) => 2 * k).filter((o) => u16(b, o) === x && u16(b, o + 2) === y);
    const middle = places(sim.read(rec.exif_param().x, rec.R.exif.size), pointAt(POINT_MIDDLE));
    ok(point() === POINT_MIDDLE && middle.length === 1, `the middle point ${point()} at ${J(pointAt(POINT_MIDDLE))}: ${middle.length} places in the record`);
    // (E122's first LEFT brings the point's frame up alone)
    for (const x of ['left', 'left', 's2', 'wait:1500']) step(x);
    const moved = point(), got = [u16(seen.record, middle[0]), u16(seen.record, middle[0] + 2)], files = p.camapp.images.filter((i) => i.file).length;
    ok(files === 2 && moved !== POINT_MIDDLE && J(got) === J(pointAt(moved)), `a picture with the point ${moved}: ${files} files, the record's place ${J(got)}, want ${J(pointAt(moved))}`);
    // every setting of the descriptor DB (setnames.mjs descriptorLists) at its values, of a long list some 16
    const rd16 = (a) => u16(sim.read(a, 2), 0), rd32 = (a) => sim.u32(a) >>> 0, { base } = imageBase(lab.image), inImage = (a) => a >= base && a - base < lab.image.length;
    const stops = [], had = new Set(), S = p.constructor, hooks = S.SET_HOOKS;
    S.SET_HOOKS = 1000000;
    let runs = 0;
    for (let a = PORTS[MODEL][DESCRIPTORS_E143]; ; a += 20) {
      const id = rd16(a), allowed = rd32(a + 4), values = rd32(a + 8), size = rd16(a + 14), n = size ? Math.floor(rd16(a + 12) / size) : 0;
      if (!inImage(allowed) || (values && !inImage(values))) break;
      if (had.has(id) || !n) continue;
      had.add(id);
      const all = Array.from({ length: n }, (_, k) => (values ? rd32(values + 4 * k) : size === 1 ? sim.read(allowed + k, 1)[0] : rd16(allowed + 2 * k))), was = lab.get(id);
      const set = (v) => { try { p.step(`SET:${id}=${v}`); return true; } catch { return false; } };        // (one the lab's setter does not take)
      for (const v of new Set(all.filter((_, k) => n <= 48 || k === n - 1 || k % Math.ceil(n / 16) === 0))) {
        if (!set(v)) continue;
        runs += 1;
        try { rec.exif_param(); } catch (e) { stops.push(`setting ${id} at ${v}: ${e.message}`); }
      }
      set(was);
    }
    S.SET_HOOKS = hooks;
    ok(runs > 3000 && !stops.length, `the fills at every value of ${had.size} settings: ${runs} runs, ${stops.length} stop: ${stops.slice(0, 3).join('; ')}`);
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
