// The position a phone sends and the camera's attitude in a picture's file (S-PHONEPOS, src/lab/phonepos.mjs;
// docs/hle-gaps/4.3.md 4.3.98), E143, E146 and E147, and since 2026-12-27 E144, E148 and E145 (docs/model-survey.md finding 221):
//   positionUnits    (no firmware) the packet of a position, its rounding, the refused inputs
//   positionRules    (the blocks) phonePosition's places on each of the six; controls: no conversion on the other 13,
//                    and in an image without one; two conversions and a changed end are refused
//   positionSession  (the process's model) pictures in one session, each file's GPS IFD: without a position GPSVersionID
//                    alone; switched on and none there yet, the status V alone; a position, the references, degrees,
//                    minutes, seconds and the status A, in both signs; after `off` the version alone again. By
//                    set_locate itself, called with positions no packet gives: state 2 with a place (V, and the
//                    place), and an empty latitude or longitude reference (the status alone). The maker note's RollAngle
//                    and PitchAngle (CameraSettings 0x0903, 0x0904: {0.1 degree, valid}) level, tilted, tilted the other
//                    way. The live view's satellite sign, with a position alone. The control: a position whose
//                    conversion is not run leaves the file as before
//   node emu/test/test_position.mjs [--units] [--session]      (OM_EMU_MODEL=E143 | E146 | E147 | E144 | E148 | E145)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openVolume } from '../refs/volume.mjs';
import { packetOf, positionOf } from '../src/lab/phonepos.mjs';
import { phonePosition } from '../src/fw/facts.mjs';
import { exifLists } from './test_exiftie.mjs';
import { notRun } from './testrun.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const J = JSON.stringify, hex = (v) => (v >>> 0).toString(16);
const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

export function positionUnits() {
  const t = tester(), { ok } = t, packet = (...x) => Array.from(packetOf(...x)).join();
  // 35 41.375' N, 139 30.99999' W: 4137500 and 3099999 in 1/100000 minute
  ok(packet(35 + 41.375 / 60, -(139 + 30.99999 / 60)) === [0, 35, 0x1c, 0x22, 0x3f, 0, 139, 0x5f, 0x4d, 0x2f, 1].join(), `35 41.375 N, 139 30.99999 W: ${packet(35 + 41.375 / 60, -(139 + 30.99999 / 60))}`);
  ok(packet(-90, 180) === '0,90,0,0,0,1,180,0,0,0,0' && packet(0, 0) === '0,0,0,0,0,0,0,0,0,0,0', `the ends: ${packet(-90, 180)}, ${packet(0, 0)}`);
  ok(packet(9.99999999, 0) === '0,10,0,0,0,0,0,0,0,0,0', `a last digit past the packet's carries into the degree: ${packet(9.99999999, 0)}`);
  for (const [x, re] of [[{}, /lat undefined/], [{ lat: 1 }, /lon undefined/], [{ lat: 90.1, lon: 0 }, /from -90 to 90/], [{ lat: 0, lon: -181 }, /from -180 to 180/], [{ lat: '1', lon: 2 }, /lat "1"/],
    [{ lat: NaN, lon: 2 }, /lat/], [{ state: 'on' }, /search or off/], [{ state: 'off', lat: 1 }, /alone/]]) ok(re.test(thrown(() => positionOf(x))), `${J(x)}: ${thrown(() => positionOf(x)) || 'taken'}`);
  return t;
}

const PLACES = {
  E143: { convert: 0x518f61b3, check: 0x518f6115, set: 0x518f7ed4, on: 0xa32121fc, packet: 0xa32121ee, block: 0xa33f17ac },
  E146: { convert: 0x51908de6, check: 0x51908d48, set: 0x5190af12 },
  E147: { convert: 0x51911012, check: 0x51910f74, set: 0x5191325e },
  E144: { convert: 0x514fac75, check: 0x514fabd7, set: 0x514fc15d, on: 0xa25fc460, packet: 0xa25fc452, block: 0xa272ee94 },
  E148: { convert: 0x514fd6f1, check: 0x514fd653, set: 0x514fecfa, on: 0xa264aa68, packet: 0xa264aa5c, block: 0xa277e774 },
  E145: { convert: 0x50bf0a77, check: 0x50bf09d9, set: 0x5017cf29, on: 0xa21415a8, packet: 0xa214159a, block: 0x61cd3628 },
};
const NONE = ['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E134', 'E137', 'E139', 'E140', 'E142'];
const imageOf = async (m) => {
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
  if (!fs.existsSync(file)) { notRun(`the phone's position on ${m}`, 'its main block is not unpacked'); return null; }
  return new Uint8Array(fs.readFileSync(file));
};
export async function positionRules() {
  const t = tester(), { ok } = t;
  for (const [m, want] of Object.entries(PLACES)) {
    const img = await imageOf(m);
    if (!img) continue;
    const f = phonePosition(img);
    ok(f && Object.entries(want).every(([k, v]) => f[k] === v) && [f.on, f.packet].every((a) => a >>> 29 === 5), `${m}: ${J(f, (k, v) => (typeof v === 'number' ? hex(v) : v))}`);
    if (m !== 'E143') continue;
    const c = f.convert - 0x50000000, with_ = (edit) => { const b = img.slice(); edit(b); return b; };
    ok(phonePosition(with_((b) => { b[c] = 0; })) === undefined, 'control: an image without the conversion');
    ok(/2 conversions/.test(thrown(() => phonePosition(with_((b) => b.copyWithin(0x1000, c, c + 0x100))))), 'control: two conversions');
    ok(/set_locate/.test(thrown(() => phonePosition(with_((b) => { b[f.set - 0x50000000] = 0; })))), 'control: an end that is not set_locate');
  }
  for (const m of NONE) { const old = await imageOf(m); if (old) ok(phonePosition(old) === undefined, `${m} has no such conversion`); }
  return t;
}

// the file's GPS IFD and the maker note's CameraSettings, read at the places the serializer's code gives (exifLists)
function tagsOf(b, L) {
  const block = b.subarray(12), dv = new DataView(block.buffer, block.byteOffset, block.length), note = L.lists.main.at - 16;
  const W = { 1: 1, 2: 1, 3: 2, 5: 4, 7: 1, 8: 2 }, ifd = (at, base) => new Map(Array.from({ length: dv.getUint16(at, true) }, (_, k) => {
    const e = at + 2 + 12 * k, type = dv.getUint16(e + 2, true), w = W[type] ?? 4, n = dv.getUint32(e + 4, true) * (type === 5 || type === 10 ? 2 : 1), from = w * n > 4 ? base + dv.getUint32(e + 8, true) : e + 8;
    const v = Array.from({ length: n }, (__, i) => (w === 1 ? block[from + i] : w === 2 ? (type === 8 ? dv.getInt16(from + 2 * i, true) : dv.getUint16(from + 2 * i, true)) : dv.getUint32(from + 4 * i, true)));
    return [dv.getUint16(e, true), type === 2 ? String.fromCharCode(...v).replace(/\0.*$/s, '') : v.join()];
  }));
  return { gps: ifd(L.lists.gps.at, 0), cam: ifd(L.lists.cam.at, note) };
}
// GPSVersionID and GPSAltitudeRef, the template's (E147's and E148's are Exif 3.0's)
const VERSION = (m) => (m === 'E147' || m === 'E148' ? '2,4,0,0' : '2,3,0,0'), ALTITUDE_REF = (m) => (m === 'E147' || m === 'E148' ? '2' : '0');
// GPSAltitude without one: 0/0, E145's 0/10 (X)
const ALTITUDE = (m) => (m === 'E145' ? '0,10' : '0,0');

export async function positionSession() {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  t.model = MODEL;
  const s = await openSession({ settle: 600 });
  const step = (x) => { const r = s.step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); return r; };
  try {
    const p = s.player.session, lab = p.lab, L = exifLists(lab.image), F = phonePosition(lab.image), notes = [];
    const shoot = () => {
      const n = p.camapp.images.length;
      for (const x of ['s1:down', 'wait:700', 's2:down', 'wait:1000', 's2:up', 's1:up', 'wait:1200']) step(x);
      const images = p.camapp.images.slice(n), vol = openVolume((lba, k) => p.storage.card.read(lba, k));
      if (images.length !== 1) throw new Error(`${images.length} pictures, not one`);
      return tagsOf(vol.data(vol.find(images[0].file.path.split('\\').slice(1).join('/'))), L);
    };
    const gps = (what, o, want) => {
      const got = J([...o.gps].map(([k, v]) => [hex(k), v])), w = J([['0', VERSION(MODEL)], ...want]);
      ok(got === w, `${what}: ${got}, want ${w}`);
    };
    const place = (ns, lat, ew, lon, status) => [['1', ns], ['2', lat], ['3', ew], ['4', lon], ['5', ALTITUDE_REF(MODEL)], ['6', ALTITUDE(MODEL)], ['9', status]];
    const used = () => s.player.stand_ins_in_use().includes('S-PHONEPOS');
    const angles = (o) => `${o.cam.get(0x903)} / ${o.cam.get(0x904)}`;
    const level = shoot();
    gps('no position', level, []);
    ok(!used() && angles(level) === '0,1 / 0,1', `level: RollAngle / PitchAngle ${angles(level)}, S-PHONEPOS ${used()}`);
    ok(step('position:search').position.camera.state === 2, 'the switch: state 2');
    gps('switched on', shoot(), [['9', 'V']]);
    // 35 41' 22.5" N, 139 30' 59.9994" W
    const r = step(`position:lat=${35 + 41.375 / 60},lon=${-(139 + 30.99999 / 60)}`);
    ok(J(r.position.camera) === J({ state: 3, lat: { sign: 1, degrees: 35, minutes: 41, microseconds: 22500000 }, lon: { sign: -1, degrees: 139, minutes: 30, microseconds: 59999400 } }) && used(), `the camera's position ${J(r.position.camera)}`);
    step('tilt:roll=10,pitch=-6');
    const a = shoot();
    gps('north, west', a, place('N', '35,1,41,1,22500,1000', 'W', '139,1,30,1,59999,1000', 'A'));
    step('position:lat=-33.5,lon=151.25');
    step('tilt:roll=-10,pitch=6');
    const b = shoot();
    gps('south, east', b, place('S', '33,1,30,1,0,1000', 'E', '151,1,15,1,0,1000', 'A'));
    notes.push(`angles at roll 10, pitch -6: ${angles(a)}; at -10, 6: ${angles(b)}`);
    // roll is the angle itself, pitch a third (4.7.3), each cut towards 0 after a table of 1 mg steps
    const near = (o, k, want) => { const [v, valid] = o.cam.get(k).split(',').map(Number); return valid === 1 && Math.abs(v - want) <= 2; };
    ok(near(a, 0x903, 100) && near(a, 0x904, -20) && near(b, 0x903, -100) && near(b, 0x904, 20), notes.at(-1));
    // positions no packet gives, by set_locate itself: {sign, degrees, minutes, microseconds} twice and the state
    const set = (la, lo, state) => {
      const dv = new DataView(new ArrayBuffer(28));
      for (const [at, [sign, deg, min, us]] of [[0, la], [12, lo]]) { dv.setInt8(at, sign); dv.setInt16(at + 2, deg, true); dv.setUint16(at + 4, min, true); dv.setUint32(at + 8, us, true); }
      dv.setUint16(24, state, true);
      lab.call(F.set, { a0: lab.alloc(new Uint8Array(dv.buffer), 4) }, null, null, 100000);
    };
    set([1, 1, 2, 3000000], [1, 4, 5, 6000000], 2);
    gps('state 2 with a place', shoot(), place('N', '1,1,2,1,3000,1000', 'E', '4,1,5,1,6000,1000', 'V'));
    set([0, 1, 2, 3000000], [1, 4, 5, 6000000], 3);
    gps('an empty latitude reference', shoot(), [['9', 'A']]);
    set([1, 1, 2, 3000000], [0, 4, 5, 6000000], 3);
    gps('an empty longitude reference', shoot(), [['9', 'A']]);
    step('position:off');
    gps('switched off', shoot(), []);
    // the display: the firmware's own satellite sign, with a position alone; E145's is a map pin and there from the switch on (X)
    const screen = (x) => { step(x); return step('wait:1500').frame; }, off = screen('wait:1500'), search = screen('position:search'), on = screen('position:lat=35.5,lon=139.5'), after = screen('position:off');
    ok(off && search === (MODEL === 'E145' ? on : off) && on !== off && after === off, `the display: off ${off}, switched on ${search}, a position ${on}, off again ${after}`);
    // the control: the packet and the switch written, and the conversion not run
    lab.hook(F.convert, (h, q) => h.finish(q, {}), 'test: the conversion not run');
    step('position:lat=1,lon=1');
    gps('control: without the conversion', shoot(), []);
    // a refused position leaves no step open; in the scripted session it ends the script, as any failed step does
    const steps = p.steps.length, refused = thrown(() => p.position_input({ lat: 91, lon: 0 }));
    ok(/from -90 to 90/.test(refused) && p.steps.length === steps && step('position:off').position.camera.state === 0, `a refused position: ${refused}, ${p.steps.length - steps} steps`);
    const no = s.step('position:lat=91,lon=0');
    ok(!no.ok && /from -90 to 90/.test(no.error), `lat 91: ${no.error}`);
    t.note = notes.join('; ');
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const has = (x) => process.argv.includes(x), both = !has('--units') && !has('--session');
  let fail = 0;
  const say = (what, r) => { console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`); if (r.note) console.log('  ', r.note); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (both || has('--units')) { say('the phone\'s packet', positionUnits()); say('the phone\'s position by rule', await positionRules()); }
  if (both || has('--session')) { const r = await positionSession(); say(`position and attitude in the file (${r.model})`, r); }
  process.exit(fail ? 1 : 0);
}
