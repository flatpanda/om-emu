// The ART bracket (MODE_BRACKET_PICT_ONOFF and a setting a picture mode; src/lab/artbkt.mjs, src/lab/camapp.mjs
// multi_request; docs/hle-gaps/4.3.md 4.3.80): one S2, one record request of Mode 4106, and a file in the picture mode
// set and one in each mode that is on (TAKE's list in the shot's record, X):
//   artUnits        (firmware-free) the form of REC's count of the modes and the list read by it
//   bracketSession  three modes on: no file before the request, four files after it, whose headers differ (each its own
//                   mode's, as REC_IMAGE's update writes the record for it); the shot free again
//   silentSession   the bracket in silent Sequential (drive 32): a request of Mode 4106 and the four files for each frame
//   rawSession      the bracket at RAW + JPEG (docs/hle-gaps/4.3.md 4.3.109): the first mode's .JPG with the shot's
//                   .ORF under its number, a .JPG for each other mode, one run of the RAW codec. Control: RAW alone,
//                   which the camera's menu does not offer with the bracket, stops by name
//   controlSession  the bracket off with the same modes on: one file, Mode 4097
// The settings are written, not chosen in the camera's menu
//   node emu/test/test_artbkt.mjs [units|bracket|silent|raw|control]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { ART_MODE, artList, artModes } from '../src/lab/artbkt.mjs';
import { settingNames } from '../host/setnames.mjs';
import { openVolume } from '../refs/volume.mjs';
import { DRIVE, setGroup } from './test_seqframes.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
const ONOFF = 'MODE_BRACKET_PICT_ONOFF', ON = ['MODE_BRACKET_PICT_VIVID', 'MODE_BRACKET_PICT_MONOCHROME', 'MODE_BRACKET_PICT_TOY_PHOTO'];
const LIST = [105, 1, 5];                                // Toy Photo, Vivid, Monochrome, behind the mode set (X)
const REC_STILL = 16, MODE_AT = 72, QUALITY = 10;
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

export function artUnits() {
  const t = tester(), { ok } = t;
  const form = (at) => [0xfa, 0xc8, 0x0a, 0x10, 0xc9, 0x4e, 0xfc, 0xd2, at & 255, at >> 8, 0, 0, 0xf8, 0x42, 44, 4, 0xa8, 0x40, 0xf9, 0, 44, 0xf4, 2, 0xa0, 0, 0xd9];
  const image = (...parts) => { const b = new Uint8Array(4096).fill(0xfa); parts.forEach((p, i) => b.set(p, 256 * (i + 1))); return b; };
  const F = artList(image(form(0x9002)));
  ok(F.list === 0x9002 && F.size === 44 && F.at === 0x50000100, `the list's place: ${JSON.stringify(F)}`);
  ok(/0 places/.test(artList(image()).skip) && /2 places/.test(artList(image(form(2), form(2))).skip), 'no place, or two: refused');
  const mem = new Uint8Array(2000), read = (a, n) => mem.subarray(a, a + n);
  [2, 101, 5].forEach((m, k) => { mem[100 + 44 * k] = m; });
  mem[100 + 44 * 4] = 7;
  ok(artModes(read, 100, F).join() === '2,101,5' && artModes(read, 101, F).length === 0, 'the modes up to the first empty entry; none where the first is empty');
  return { checks: t.checks, bad: t.bad };
}

async function open(on, drive = null, hold = 1000, quality = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, asked = [], multi_request = ca.multi_request.bind(ca);
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, d) => { s.key(k, d); ca.pump(); };
  ca.multi_request = (q, w, ...rest) => {
    if (/^REC_EXEC_MAIN/.test(ca.queue_name(q)) && w[2] === REC_STILL) {
      const u32 = (o) => lab.sim.u32((w[3] >>> 0) + o) >>> 0;
      asked.push({ mode: u32(MODE_AT) & 0xffff, shot: u32(8), files: ca.images.length, modes: s.storage.rec.art_modes(u32(8)) });
    }
    return multi_request(q, w, ...rest);
  };
  idle(1500);
  const N = settingNames(MODEL), id = (n) => N.id(n), all = [];
  for (let i = 0; i < 5000; i++) { let n = null; try { n = N.name(i); } catch { continue; } if (/^MODE_BRACKET_PICT_/.test(n ?? '') && !/ONOFF/.test(n)) all.push(n); }
  // (the setting's rules read more values than set's budget allows, as MODE_BRACKET_HDR's in test_hdrshot.mjs)
  const S = s.constructor, budget = S.SET_HOOKS;
  S.SET_HOOKS = 1000000;
  try {
    for (const [n, v] of [...all.map((m) => [m, ON.includes(m) ? 1 : 0]), [ONOFF, on ? 1 : 0]]) {
      if (lab.get(id(n)) === v) continue;
      const r = s.step(`SET:${id(n)}=${v}`);
      if (r && r.ok === false) throw new Error(`SET ${n}=${v}: ${r.error}`);
    }
  } finally { S.SET_HOOKS = budget; }
  idle(300);
  if (quality !== null) { s.set_group(QUALITY, quality); idle(500); }
  if (drive !== null) { setGroup(s, DRIVE, drive); ca.pump(); idle(500); }
  for (let k = 0; k < 2; k++) { key('menu', 'down'); key('menu', 'up'); idle(500); }
  pl.run_input({ type: 'scene', change: { liveview: true } });
  idle(400);
  key('s1', 'down'); idle(700); key('s2', 'down'); idle(hold); key('s2', 'up'); key('s1', 'up'); idle(3500);
  const card = s.storage.card, v = openVolume((lba, n) => card.read(lba, n));
  const list = v.list(v.find('DCIM/100OMSYS')).filter((e) => !e.dir), files = list.map((e) => v.data(e)), names = list.map((e) => e.name);
  return { pl, s, lab, ca, asked, files, names };
}
const flags = (x, id) => { const T = x.s.storage.rec.shot.record; return x.lab.sim.u32(T.table + T.entry * id) & 0xffff; };

export async function bracketSession() {
  const t = tester(), { ok } = t, tag = `${ON.length} modes on`;
  let x = null;
  try {
    x = await open(true);
    const [a] = x.asked;
    ok(x.asked.length === 1 && a.mode === ART_MODE && a.files === 0, `${tag}: one record request, Mode ${ART_MODE}, no file before it: ${JSON.stringify(x.asked)}`);
    ok(a?.modes.length === LIST.length + 1 && a.modes[0] === (MODEL === 'E147' ? 11 : 2) && LIST.every((m, k) => a.modes[k + 1] === m), `${tag}: TAKE's list in the shot's record: ${a?.modes}`);
    ok(x.files.length === LIST.length + 1 && x.ca.images.length === LIST.length + 1, `${tag}: ${LIST.length + 1} files on the card: ${x.files.length} ${x.ca.images.length}`);
    // the header alone: the picture's stream is the lab's, the same in each
    const heads = new Set(x.files.map((b) => Buffer.from(b.subarray(0, 40000)).toString('latin1')));
    ok(heads.size === LIST.length + 1, `${tag}: each file's header is its own mode's: ${heads.size} different`);
    ok(flags(x, a.shot) === 0, `${tag}: the shot free again: ${flags(x, a.shot).toString(16)}`);
    ok(x.s.storage.rec.picture_mode === null, `${tag}: the next picture is a still's again`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function silentSession() {
  const t = tester(), { ok } = t, tag = `${ON.length} modes on in silent Sequential`, each = LIST.length + 1;
  let x = null;
  try {
    x = await open(true, 32, 150);
    ok(x.lab.get(DRIVE) === 32 && x.asked.length > 1 && x.asked.every((a, k) => a.mode === ART_MODE && a.modes.length === each && a.files === k * each), `${tag}: a request of Mode ${ART_MODE} a frame, its files after it: ${JSON.stringify(x.asked)}`);
    ok(x.files.length === x.asked.length * each && new Set(x.ca.images.map((im) => im.release)).size === x.asked.length, `${tag}: ${each} files a frame, of its own release: ${x.files.length}, ${x.ca.images.map((im) => im.release).join(' ')}`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function rawSession() {
  const t = tester(), { ok } = t, each = LIST.length + 1, no = (k) => String(k).padStart(4, '0');
  let tag = `${ON.length} modes on at RAW + JPEG`, x = null;
  try {
    x = await open(true, null, 1000, [1, 1]);
    const [a] = x.asked, im = x.s.storage.rec.images.at(-1), want = ['P1010001.JPG', 'P1010001.ORF', ...LIST.map((m, k) => `P101${no(k + 2)}.JPG`)];
    ok(x.asked.length === 1 && a.mode === ART_MODE && a.modes.length === each && a.files === 0, `${tag}: one record request, no file before it: ${JSON.stringify(x.asked)}`);
    ok([...x.names].sort().join() === want.join() && x.ca.images.length === each, `${tag}: the card holds ${x.names}, ${x.ca.images.length} pictures`);
    ok(im?.encodes.map((e) => e.kind).join() === ['jpeg', 'orf', ...LIST.map(() => 'jpeg')].join() && im.codec.length === 1 && im.codec[0].src === im.raw.address, `${tag}: the .ORF behind the first .JPG, one codec run on the shot's Bayer frame: ${im?.encodes.map((e) => e.kind)} ${JSON.stringify(im?.codec)}`);
    const orf = x.files[x.names.indexOf('P1010001.ORF')] ?? [], heads = new Set(x.files.map((b) => Buffer.from(b.subarray(0, 40000)).toString('latin1')));
    ok(String.fromCharCode(...orf.slice(0, 4)) === 'IIRO' && orf.length === im.encodes[1].size && heads.size === each + 1, `${tag}: the .ORF's header and size, each file's header its own: ${orf.length} ${heads.size}`);
    ok(flags(x, a.shot) === 0 && x.s.storage.rec.picture_mode === null, `${tag}: the shot free again: ${flags(x, a.shot).toString(16)}`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  tag = `${ON.length} modes on at RAW alone`; x = null;
  let why = 'no stop';
  try { x = await open(true, null, 1000, [4, 1]); } catch (e) { why = e.message; }
  ok(/S-RECREQ: the ART bracket with the file type 2 \(RAW\)/.test(why), `${tag}: ${why.slice(0, 300)}`);
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

export async function controlSession() {
  const t = tester(), { ok } = t, tag = 'the bracket off';
  let x = null;
  try {
    x = await open(false);
    ok(x.asked.length === 1 && x.asked[0].mode === 4097 && x.asked[0].modes.length === 0 && x.asked[0].files === 1, `${tag}: Mode 4097, no list, the file recorded at TAKE_MAIN's reply: ${JSON.stringify(x.asked)}`);
    ok(x.files.length === 1, `${tag}: one file: ${x.files.length}`);
  } catch (e) { t.bad.push(`${tag}: ${e.message.slice(0, 600)}`); t.checks++; }
  x?.pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: artUnits, bracket: bracketSession, silent: silentSession, raw: rawSession, control: controlSession }, which = process.argv[2] ?? 'all';
  if (which !== 'all' && !parts[which]) { console.error(`test_artbkt.mjs: ${which}: not units, bracket, silent, raw or control`); process.exit(2); }
  let failed = 0;
  for (const k of which === 'all' ? Object.keys(parts) : [which]) {
    const r = await parts[k]();
    console.log(`ART bracket on ${MODEL} ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
