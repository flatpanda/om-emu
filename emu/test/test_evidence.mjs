// The numbers of a camera's own files that may be sent (docs/owner-evidence.md; docs/hle-gaps/4.3.md 4.3.120):
//   noteUnits      (firmware-free) refs/makernote.mjs on made-up files: a JPEG and an .ORF with a negative pulse, a serial
//                  number, a name and a place in them. The numbers as written, signed where the type says so; the output
//                  of bin/evidence.mjs has none of the three. Controls: the same bytes hold them; the pulse as an unsigned
//                  number is another; the header OLYMPUS, a file saved again without the note, another file: refused by name
//   settingUnits   (firmware-free) host/setevidence.mjs on a made-up settings text with a serial number and a name over
//                  63 lines: neither is in what it gives. Another form of file and an unknown model are refused
//   settingFile    (E143) the settings text the lab's camera writes (H-SETTEXT): its numbers by its own list of names
//   noteSession    (E143, E146, E147) stills of the lab with the lens at infinity, at 3 m and at its near end: the file's
//                  FocusStepCount, FocusStepInfinity and FocusStepNear are where the lens stood and the ends of its range,
//                  and the file has the attitude's two numbers. Control: LAF_DIS_M evenly spaced, as the lab had it
//   node emu/test/test_evidence.mjs [units|settings|session] [--file PATH...]     (--file: a camera's files, their numbers)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cameraNumbers } from '../refs/makernote.mjs';
import { settingsEvidence, bodyOf } from '../host/setevidence.mjs';

const tester = () => { const t = { checks: 0, bad: [], ok: (c, what) => { t.checks++; if (!c) t.bad.push(what); } }; return t; };
const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
const TOOL = fileURLToPath(new URL('../bin/evidence.mjs', import.meta.url)), SECRET = { serial: 'BHXA00012345', name: 'JANE EXAMPLE', place: 'NORTHPOLE' };

// a directory {tag: [type, values or bytes]} at `at` of a block whose offsets count from its start: its bytes and data
const WIDTH = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 8: 2, 13: 4 };
function directory(at, tags) {
  const list = Object.entries(tags), head = Buffer.alloc(2 + 12 * list.length + 4), data = [];
  let to = at + head.length;
  head.writeUInt16LE(list.length, 0);
  list.forEach(([tag, [type, v]], k) => {
    const b = typeof v === 'string' ? Buffer.from(`${v}\0`) : Buffer.isBuffer(v) ? v : Buffer.alloc(v.flat().length * (type === 5 ? 4 : WIDTH[type]));
    if (Array.isArray(v)) v.flat().forEach((x, i) => { if (type === 3) b.writeUInt16LE(x, 2 * i); else if (type === 8) b.writeInt16LE(x, 2 * i); else b.writeUInt32LE(x, 4 * i); });
    const e = 2 + 12 * k;
    head.writeUInt16LE(Number(tag), e); head.writeUInt16LE(type, e + 2); head.writeUInt32LE(b.length / WIDTH[type], e + 4);
    if (b.length <= 4) b.copy(head, e + 8);
    else { const pad = b.length & 1 ? Buffer.concat([b, Buffer.alloc(1)]) : b; head.writeUInt32LE(to, e + 8); data.push(pad); to += pad.length; }
  });
  return Buffer.concat([head, ...data]);
}
// a camera's picture, made up: {jpg, orf}. pulse: FocusStepCount's; header: the note's
export function madePicture({ pulse = -7, header = 'OM SYSTEM\0\0\0II\x04\0', note = true } = {}) {
  const dirs = (at) => {
    const eq = directory(at, { 0x0100: [2, 'S0119'], 0x0101: [2, SECRET.serial], 0x0202: [2, SECRET.serial] });
    const cs = directory(at + eq.length, { 0x0903: [8, [-199, 1]], 0x0904: [8, [99, 1]] });
    const ip = directory(at + eq.length + cs.length, { 0x0600: [3, [255, 254, 254, 255]], 0x0654: [4, [171]], 0x0805: [8, [4095, 281]] });
    const fi = directory(at + eq.length + cs.length + ip.length, { 0x0301: [8, [pulse]], 0x0303: [3, [4376]], 0x0304: [3, [7415]], 0x0305: [5, [[3225, 10]]], 0x1500: [8, [27, 27, 0]] });
    return [eq, cs, ip, fi];
  };
  const main = 2 + 12 * 4 + 4, parts = dirs(16 + main), at = parts.map((_, i) => 16 + main + parts.slice(0, i).reduce((n, b) => n + b.length, 0));
  const mn = Buffer.concat([Buffer.from(header, 'latin1'), directory(16, { 0x2010: [13, [at[0]]], 0x2020: [13, [at[1]]], 0x2040: [13, [at[2]]], 0x2050: [13, [at[3]]] }), ...parts]);
  const i0 = (ex, gps) => directory(8, { 0x010F: [2, 'OM Digital Solutions'], 0x0110: [2, 'OM-1MarkII'], 0x0131: [2, 'Version 1.0'], 0x013B: [2, SECRET.name], 0x8298: [2, SECRET.name], 0x8769: [4, [ex]], 0x8825: [4, [gps]] });
  const ex = 8 + i0(0, 0).length, exif = directory(ex, { 0x829A: [5, [[1, 60]]], 0x829D: [5, [[80, 10]]], 0x8827: [3, [200]], 0x920A: [5, [[25, 1]]], ...(note && { 0x927C: [7, mn] }), 0x9286: [7, Buffer.from(SECRET.name)], 0xA434: [2, 'OLYMPUS M.12-40mm F2.8'] });
  const gps = directory(ex + exif.length, { 0x001B: [2, SECRET.place] }), body = Buffer.concat([i0(ex, ex + exif.length), exif, gps]), tiff = (magic) => Buffer.concat([Buffer.from(magic, 'latin1'), Buffer.from([8, 0, 0, 0]), body]);
  const app1 = Buffer.concat([Buffer.from('Exif\0\0'), tiff('II*\0')]), n = app1.length + 2;
  return { jpg: Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE1, n >> 8, n & 255]), app1, Buffer.from([0xFF, 0xDA, 0, 2, 0xFF, 0xD9])]), orf: tiff('IIRO') };
}
const tool = (...a) => { const r = spawnSync(process.execPath, [TOOL, ...a], { encoding: 'utf8' }); return { status: r.status, out: r.stdout, err: r.stderr }; };

export function noteUnits() {
  const t = tester(), { ok } = t, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-evidence-'));
  try {
    const { jpg, orf } = madePicture();
    for (const [name, b] of [['P1010001.JPG', jpg], ['Jane-0002.ORF', orf]]) {
      const n = cameraNumbers(b), f = n.note.FocusInfo;
      ok(n.model === 'OM-1MarkII' && n.firmware === 'Version 1.0' && n.iso === 200 && n.seconds === 1 / 60 && n.fnumber === 8 && n.focal_mm === 25 && n.lens === 'OLYMPUS M.12-40mm F2.8', `${name}: the picture's own: ${JSON.stringify({ ...n, note: null })}`);
      ok(f.FocusStepCount === -7 && f.FocusStepInfinity === 4376 && f.FocusStepNear === 7415 && f.FocusDistance.join() === '3225,10' && f.SensorTemperature.join() === '27,27,0' && !('FocusStepStart' in f), `${name}: FocusInfo ${JSON.stringify(f)}`);
      ok(n.note.ImageProcessing.SensorCalibration.join() === '4095,281' && n.note.ImageProcessing.BlackLevel2.join() === '255,254,254,255' && n.note.ImageProcessing.CodecWord === 171 && n.note.CameraSettings.RollAngle.join() === '-199,1' && n.note.CameraSettings.PitchAngle.join() === '99,1', `${name}: the other two: ${JSON.stringify(n.note)}`);
      const file = path.join(dir, name);
      fs.writeFileSync(file, b);
      const r = tool(file), all = r.out + r.err;
      ok(r.status === 0 && /FocusStepCount -7/.test(r.out) && /SensorCalibration 4095 281/.test(r.out), `${name}: bin/evidence.mjs prints the numbers: ${r.status} ${all.slice(0, 300)}`);
      ok(!Object.values(SECRET).some((v) => all.includes(v)) && !/jane/i.test(all) && !all.includes(dir), `${name}: no serial number, name or place, in the file or its path: ${all.slice(0, 300)}`);
      ok(Object.values(SECRET).every((v) => b.includes(v)), `(control) ${name} holds all three`);
    }
    ok(cameraNumbers(madePicture({ pulse: 65529 - 65536 }).jpg).note.FocusInfo.FocusStepCount !== 65529, '(control) an unsigned reading of the pulse is another number');
    const old = thrown(() => cameraNumbers(madePicture({ header: 'OLYMPUS\0II\x03\0\0\0\0\0' }).jpg)), bare = thrown(() => cameraNumbers(madePicture({ note: false }).jpg));
    ok(/the maker note's header "OLYMPUS II" is not known/.test(old ?? ''), `the older header is refused by name: ${old}`);
    ok(/no maker note: a program saved it again/.test(bare ?? '') && /neither a \.JPG nor an \.ORF/.test(thrown(() => cameraNumbers(Buffer.from('GIF89a..'))) ?? '') && /no Exif part/.test(thrown(() => cameraNumbers(Buffer.from([0xFF, 0xD8, 0xFF, 0xDA, 0, 2]))) ?? ''), `a file saved again, another file: ${bare}`);
    const cut = thrown(() => cameraNumbers(orf.subarray(0, orf.length - 200)));
    ok(/makernote: .* past the file's/.test(cut ?? ''), `a file cut short is refused: ${cut}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return t;
}

export function settingUnits() {
  const t = tester(), { ok } = t, letters = [...SECRET.name], of = (k) => letters.map((c, i) => `2,${k}${i + 1},MODE_ASCII_${c === ' ' ? 'SPACE' : c}\r\n`).join('') + Array.from({ length: 63 - letters.length }, (_, i) => `2,${k}${letters.length + i + 1},MODE_ASCII_NULL\r\n`).join('');
  const names = ['MODE_DRIVE', 'MODE_EXPREV', 'MODE_LONGPRESS_EXPREV', 'MODE_FILENAME_CUSTOM_SRGB1', 'MODE_OWNER', ...Array.from({ length: 63 }, (_, i) => [`MODE_PHOTOGRAPHER_NAME${i + 1}`, `MODE_COPYRIGHT_NAME${i + 1}`]).flat()];
  const head = `1,OM-1,1900,${SECRET.serial},Current,current\r\n`, tail = '2,MODE_LONGPRESS_EXPREV,7\r\n3\r\n';
  const text = `${head}4,${SECRET.serial}\r\n2,MODE_DRIVE,MODE_DRIVE_NORMAL\r\n2,MODE_EXPREV,-3\r\n${of('MODE_PHOTOGRAPHER_NAME')}${of('MODE_COPYRIGHT_NAME')}2,MODE_FILENAME_CUSTOM_SRGB1,65\r\n2,MODE_OWNER,Jane Example\r\n2,MODE_OWNER,MODE_ASCII_J\r\n2,MODE_NOT_KNOWN,5\r\n${tail}1,OM-1,1900,${SECRET.serial},Myset1,current\r\n2,MODE_DRIVE,1\r\n3\r\n`;
  const r = settingsEvidence(text, new Set(names));
  ok(r.model === 'OM-1' && r.version === '1900' && r.lines.join('|') === '2,MODE_DRIVE,MODE_DRIVE_NORMAL|2,MODE_EXPREV,-3|2,MODE_LONGPRESS_EXPREV,7', `the settings alone: ${r.lines.join(' ')}`);
  ok(!JSON.stringify(r).includes(SECRET.serial) && !/NAME|ASCII|Jane/.test(r.lines.join()) && r.left === text.split('\r\n').length - 1 - 3, `no serial number and no letter; ${r.left} lines left out`);
  ok(text.includes(SECRET.serial) && text.includes('2,MODE_PHOTOGRAPHER_NAME1,MODE_ASCII_J'), '(control) the text has both');
  for (const [what, bad, why] of [['a line of settings alone', tail, /not the head/], ['a picture', '\xff\xd8\xff\xe1', /not the head/], ['a custom mode first', head.replace('Current', 'Myset1') + tail, /not the head/], ['no setting', `${head}3\r\n`, /no setting/]]) ok(why.test(thrown(() => settingsEvidence(bad, new Set(names))) ?? ''), `refused: ${what}`);
  ok(/none that the lab knows/.test(thrown(() => settingsEvidence(head.replace('OM-1', 'X-9') + tail)) ?? '') && bodyOf('OM-1MarkII') === 'E146' && bodyOf('OM-3') === 'E147' && bodyOf('OM-1') === 'E143' && bodyOf('E-M1MarkIII') === 'E139', `the model of a head: ${bodyOf('OM-1MarkII')} ${bodyOf('E-M1MarkIII')}`);
  return t;
}

export async function settingFile() {
  const t = tester(), { ok } = t, { openSession } = await import('../host/session.mjs'), { MODEL } = await import('../src/fw/model.mjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-evidence-')), file = path.join(dir, 'set.txt');
  const s = await openSession({ settle: 400 });
  try {
    const step = s.step(`settings-save:${file}`);
    ok(step.ok, `the settings text: ${step.error}`);
    const text = fs.readFileSync(file, 'latin1'), r = settingsEvidence(text), all = text.split('\r\n').filter((l) => l.startsWith('2,')).length;
    ok(bodyOf(text.split(',')[1]) === MODEL && r.lines.length > 0.8 * (all - 126) && r.lines.length < all - 126 && !r.lines.some((l) => /_NAME\d|ASCII/.test(l)), `${MODEL} ("${text.split(',')[1]}"): ${r.lines.length} of ${all} settings`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return t;
}

export async function noteSession() {
  const t = tester(), { ok } = t, { openSession } = await import('../host/session.mjs'), { openVolume } = await import('../refs/volume.mjs'), { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ settle: 600 }), p = s.player.session, lens = p.lens.mcu, own = lens.rangeEntry;
  const shot = (what, ...tokens) => {
    const n = p.camapp.images.length;
    for (const k of [...tokens, 'wait:400', 's1:down', 'wait:700', 's2:down', 'wait:1200', 's2:up', 's1:up', 'wait:1200']) { const r = s.step(k); if (!r.ok) throw new Error(`${what}: ${k}: ${r.error}`); }
    if (p.camapp.images.length !== n + 1) throw new Error(`${what}: ${p.camapp.images.length - n} pictures`);
    const vol = openVolume((lba, k) => p.storage.card.read(lba, k));
    return { ...cameraNumbers(vol.data(vol.find(p.camapp.images.at(-1).file.path.split('\\').slice(1).join('/')))), at: lens.position, near: lens.near() };
  };
  const say = (n) => JSON.stringify([n.note.FocusInfo, n.at, n.near]);
  try {
    const mid = shot('3 m', 'scene:on', 'scene:preset=chart', 'scene:layer.0.depth_m=3'), f = mid.note.FocusInfo;
    ok(f.FocusStepCount === mid.at && mid.at > 0 && mid.at < mid.near && f.FocusStepInfinity === 0 && f.FocusStepNear === mid.near && Math.abs(f.FocusDistance[0] - 3000) <= 5, `${MODEL}, 3 m: ${say(mid)}`);
    const far = shot('far away', 'scene:layer.0.depth_m=9999').note.FocusInfo;
    ok(far.FocusStepCount === 0 && far.FocusStepInfinity === 0, `${MODEL}, at infinity FocusStepCount is FocusStepInfinity: ${JSON.stringify(far)}`);
    lens.setFocus = (m) => { const moved = lens.position !== lens.near(); lens.position = lens.near(); lens.asked = { focus_m: m, position: lens.position }; return moved; };   // (nearer than a scene may be)
    const close = shot('close', 'scene:layer.0.depth_m=0.25');
    delete lens.setFocus;
    ok(close.note.FocusInfo.FocusStepCount === close.near && close.note.FocusInfo.FocusStepNear === close.near, `${MODEL}, at the near end FocusStepCount is FocusStepNear: ${say(close)}`);
    ok(mid.model.length > 3 && mid.iso >= 80 && mid.lens && mid.note.CameraSettings.RollAngle.length === 2, `${MODEL}: the rest: ${JSON.stringify({ ...mid, note: mid.note.CameraSettings })}`);
    lens.rangeEntry = function even(i) { return Math.round(this.near() * i / 7); };
    const even = shot('evenly spaced', 'scene:layer.0.depth_m=9999').note.FocusInfo;
    ok(even.FocusStepCount === 0 && even.FocusStepInfinity > 0 && even.FocusStepNear < close.near, `(control) ${MODEL}, LAF_DIS_M evenly spaced: infinity is elsewhere: ${JSON.stringify(even)}`);
  } catch (e) { ok(false, `${MODEL}: threw ${e.stack ?? e}`); } finally { lens.rangeEntry = own; s.close(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { units: [['the maker note\'s numbers', noteUnits], ['the settings\' numbers', settingUnits]], settings: [['the lab\'s settings text', settingFile]], session: [['the lab\'s stills', noteSession]] };
  const at = process.argv.indexOf('--file'), which = process.argv.slice(2, at < 0 ? undefined : at);
  let failed = 0;
  for (const [k, runs] of Object.entries(parts)) {
    if ((at > 0 && !which.length) || (which.length && !which.includes(k))) continue;
    for (const [name, run] of runs) { const r = await run(); console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); failed += r.bad.length; }
  }
  if (at > 0) for (const f of process.argv.slice(at + 1)) console.log(JSON.stringify(cameraNumbers(fs.readFileSync(f))));
  process.exit(failed ? 1 : 0);
}
