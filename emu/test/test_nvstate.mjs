// What a body keeps in its flash beside the settings (docs/hle-gaps/4.7.md 4.7.76; src/lab/nvstate.mjs,
// src/fw/facts-nvram.mjs):
//   storesSession   in the lab, on the process's model: H-F1BLANK binds the factory stores and a kind of theirs answers
//                   the count its layout gives; the damage recorder is on; the controls no-f1 and no-damageinit. On
//                   the bodies whose error report runs natively, a level 1 report on CPU 0 leaves one record in M, a
//                   second none, level 2 and an unknown module none; the control errlog-answered leaves none
//   banksSession    E143, E146, E147: the stores' two banks in flash (src/lab/nvareas.mjs, A-NVAREA). A blank camera's first
//                   save of M is number 1 at 0x4eb60000; a menu's close writes the other bank, one number up, also where
//                   the values are back at what the flash holds, and the lever's off then writes nothing; a start loads the
//                   newer bank, the older where the newer is spoiled or was only erased (a cut save); an earlier
//                   version's document loads and takes the next save; at number 39,999 the slot is kept, the next save
//                   goes to slot 1 with number 40,000 and the page's count 1, and the start after it loads that; the
//                   control: 39,999 alone in slot 0 starts at the template, and the status and the host's note name the store,
//                   as with both banks damaged and with B's words damaged. An earlier version's image that is damaged
//                   stops the session by name, and the document stays as it was. A document's block that is none is
//                   refused
//   endSession      the last power state (A-BCUT), on a body whose start has the step: with the start factor 1 a session
//                   closed without the power-off leaves 10 in B's kind 0xa011 and the next start says so; the control:
//                   the lever's off leaves 1 and nothing is said; at the default 0 a start stores nothing; the numbers 9,
//                   16, 18 and 19, which the start has other branches for, reach the shooting screen (18 and 19, and 16 on
//                   E134, by A-BCUT's ordinary start, named). The record of a session at the factor 1 names it, and a
//                   replay without it is refused
//   summarySession  a scripted run's summary (host/session.mjs) after its session has gone: a level 1 report's record and
//                   the statement of a last end that was none are in it after a restart, after power:off and after the
//                   end; the control: a run without either has neither key. On the bodies with the family's error report
//   countersSession E143, E146, E147: the counters in E that the firmware steps itself. Two shots: the shutter's 0x8344 and
//                   the stabiliser's 0x3874 at 2; two more with S-IS Off, chosen in the control panel: 0x8344 at 4, 0x3874
//                   still 2; two with a flash on the shoe (S-SHOEFLASH): 0x8354 at 2, before them 0; the dust
//                   reduction's 0x38b4 at 1 from the start on (a second one: test_menupages.mjs, Pixel Mapping)
//   maskSession     the record of the kept state (src/lab/nvmask.mjs): a network's name and password and the camera's
//                   passphrase put into E and saved by the lever's off are in the user's document (the control) and
//                   not in what the next session writes to session.nvram.json, whose image keeps a sum of 0 and is
//                   loaded by a replay ('ElR.'), the values as zeros of the same length; every kind of E lies where
//                   the firmware's own getter has it. On a body with the getter of errorRecord
//   imageRules      the three rules on every unpacked image: how many factory stores, the damage recorder's switch, the
//                   last power state's step, store E's layout; the control: a changed byte is refused or not found
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { partNamed } from './testrun.mjs';

const J = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, done: () => ({ checks, bad }) };
};
const labBase = async () => {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  return { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })), wallClock: () => performance.now() / 1000 };
};
const h = (v) => `0x${(v >>> 0).toString(16)}`;
// a session of the player's on the process's model, without the host's files
async function opened(mutant = null, nvram = null, env = {}) {
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: path.join(J, 'out/test-nvstate'), no_wait_on_error: true, x_mutant: mutant }, { ...await labBase(), ...env, ...(nvram ? { nvram } : {}) });
  pl.open_session();
  pl.session.idle_slice(pl.session.lab.lab_time() + 500e6);
  return pl;
}

// the factory stores' format, objects and bytes per body (X, a walk of each layout, the task's reading 2026-12-28),
// and a kind of theirs with a count to ask for on E143 (0xd02a, the focus's AF_ZAF_R_TABLE)
const F1_PRINTS = { E143: ['F1lD.'], E146: ['F1lD.'], E147: ['F1lD.'] };
export async function storesSession() {
  const { ok, done } = tester();
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { errorRecords, damageSwitchOf } = await import('../src/lab/nvstate.mjs');
  let pl = await opened(), lab = pl.session.lab;
  const none = ['E118', 'E120', 'E122'].includes(MODEL), family = ['E143', 'E146', 'E147'].includes(MODEL);
  const st = lab.factory_stores;
  ok(st.length === (none ? 0 : family ? 1 : 2) && st.every((x) => /lD\.$/.test(x.print)) && (!family || st[0].print === F1_PRINTS[MODEL][0]), `the factory stores bound: ${JSON.stringify(st)}`);
  ok(pl.stand_ins_in_use().includes('H-F1BLANK') === !none, 'H-F1BLANK is named where a store was bound');
  const damage = !['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E134'].includes(MODEL);
  ok((lab.damage_recorder !== null) === damage && pl.stand_ins_in_use().includes('H-DAMAGEINIT') === damage, `the damage recorder: ${JSON.stringify(lab.damage_recorder)}`);
  if (family) {
    const { recordKinds } = await import('../src/lab/nvstate.mjs');
    const get = recordKinds(lab), log = A(0x50047313), n = get.count(0xD02A);
    ok(n === 49152, `kind 0xd02a's count: ${n}`);
    ok(errorRecords(lab) === null, `no error kept by the start: ${JSON.stringify(errorRecords(lab))}`);
    // the report: code, level, then the words from (4,sp): the count (one: the line alone), the line in hex digits' form
    const report = (code, level, line) => lab.call(log, { d0: code, d1: level }, new Uint8Array(new Uint32Array([1, line]).buffer), null, 200000);
    report(0x14010001, 2, 400);
    report(0x48010001, 1, 400);
    ok(errorRecords(lab) === null, `level 2, and module 72 at level 1, leave no record: ${JSON.stringify(errorRecords(lab))}`);
    report(0x14010001, 1, 400);
    const one = errorRecords(lab);
    ok(one?.errors?.length === 1 && one.errors[0].code === '0x14010001' && one.errors[0].line === 400, `a level 1 report leaves one record: ${JSON.stringify(one)}`);
    report(0x14010002, 1, 401);
    ok(JSON.stringify(errorRecords(lab)) === JSON.stringify(one), `the second of a start none: ${JSON.stringify(errorRecords(lab))}`);
    // the damage recorder keeps a code once
    const { record } = damageSwitchOf(lab.env.rom);
    lab.call(record, { d0: 0 }, null, null, 200000);
    ok(errorRecords(lab).damage === undefined, 'damage code 0 is none');
    pl.close_session();
    for (const m of ['no-f1', 'errlog-answered']) {
      pl = await opened(m); lab = pl.session.lab;
      if (m === 'no-f1') ok(recordKinds(lab).count(0xD02A) === 0, 'control: without H-F1BLANK the kind is unknown');
      else { lab.call(log, { d0: 0x14010001, d1: 1 }, new Uint8Array(new Uint32Array([1, 400]).buffer), null, 200000); ok(errorRecords(lab) === null, 'control: with the report answered CPU 0 leaves no record'); }
      pl.close_session();
    }
    return done();
  }
  pl.close_session();
  return done();
}

// a host in memory, over doc
async function memHost(doc = null) {
  const D = await import('../src/lab/nvramdoc.mjs');
  const h = { file: 'memory', d: doc === null ? null : JSON.parse(JSON.stringify(doc)), log: [], doc: () => h.d, load: () => D.nvramDecode(h.d, 'memory'), now: () => 1767225600,
    save: (n, b) => { h.d = D.nvramSave(h.d, n, b); }, saveScpu: (w) => { h.d = D.nvramSaveScpu(h.d, w); }, saveScpuMemory: (m) => { h.d = D.nvramSaveScpuMemory(h.d, m); },
    saveAreas: (c) => { h.log.push(c.map(([a, b]) => `${h8(a)} ${b === null ? 'erased' : 'written'}`)); h.d = D.nvramSaveAreas(h.d, c); } };
  return h;
}
const h8 = (v) => (v >>> 0).toString(16).padStart(8, '0');
const SID = 32;                       // a setting of 0, 60, 180 or 300 on each body, 60 by default
export async function banksSession() {
  const { ok, done } = tester();
  const { areaUnpack, areaPack, nvramDecode } = await import('../src/lab/nvramdoc.mjs');
  const { withSequence } = await import('../src/lab/nvareas.mjs');
  const { u32, base64Bytes, bytesBase64 } = await import('../src/util/bytes.mjs');
  const M = [0x4EB20000, 0x4EB60000], E = [0x41620000, 0x41660000], PAGE = 0x4F8A0000;
  const seq = (d, at) => { const l = d.areas?.[h8(at)]; return l ? u32(areaUnpack(l), 4) : null; };
  const seqs = (d, at) => at.map((a) => seq(d, a));
  const image = (d, at, n) => { const out = new Uint8Array(n).fill(0xFF); for (let o = 0; o < n; o += 0x20000) { const l = d.areas[h8(at + o)]; if (l) out.set(areaUnpack(l).subarray(0, n - o), o); } return out; };
  const put = (d, at, img) => { const n = 0x40000, b = new Uint8Array(n).fill(0xFF); if (img) b.set(img); for (let o = 0; o < n; o += 0x20000) { const x = b.subarray(o, o + 0x20000); if (x.every((v) => v === 0xFF)) delete d.areas[h8(at + o)]; else d.areas[h8(at + o)] = areaPack(x); } };
  const copy = (d) => JSON.parse(JSON.stringify(d));
  const press = (s, k) => { s.key(k, 'down'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 150e6); s.key(k, 'up'); s.camapp.pump(); s.idle_slice(s.lab.lab_time() + 1200e6); };
  const menu = (s) => { press(s, 'menu'); press(s, 'menu'); };
  const boot = (s) => s.lab.store_log.phases.find((p) => p.label.startsWith('registry bootstrap')).prints;
  let host = await memHost(), pl = await opened(null, host), s = pl.session;
  ok(JSON.stringify(seqs(host.d, M)) === '[null,1]' && seqs(host.d, E).includes(1) && seq(host.d, PAGE) === null, `a blank camera's first saves: M ${seqs(host.d, M)}, E ${seqs(host.d, E)}`);
  ok(pl.stand_ins_in_use().includes('A-NVAREA'), 'A-NVAREA is named');
  const was = s.get(SID), value = s.lab.descriptor(SID).keys.find((k) => k !== was);
  let n = host.log.length;
  s.set(SID, value);
  menu(s);
  ok(JSON.stringify(seqs(host.d, M)) === '[2,1]' && s.lab.store_log.nvram.saves.at(-1).posted === true, `the menu's close saves number 2 in the other bank, through the flash task: ${seqs(host.d, M)}, ${host.log.slice(n)}`);
  const two = copy(host.d);
  s.set(SID, was); s.set(SID, value);
  menu(s);
  ok(JSON.stringify(seqs(host.d, M)) === '[2,3]', `a close with the values back writes too: ${seqs(host.d, M)}`);
  pl.close_session();
  const three = copy(host.d);
  // a start on the document d: {value, bootstrap prints, document, player}
  let notes = [];
  const start = async (d) => { host = await memHost(d); notes = []; pl = await opened(null, host, { note: (t) => notes.push(t) }); s = pl.session; return { v: s.get(SID), b: boot(s), l: s.lab.store_log.nvram }; };
  let r = await start(three);
  ok(r.v === value && r.b.includes('MlR.') && r.b.includes('ElR.') && r.l.adopted.length === 0, `the next start loads both: ${JSON.stringify([r.v, r.b, r.l.adopted])}`);
  const lost = () => JSON.stringify([s.lab.store_log.nvram.rejected, pl.status_doc.nvram.rejected ?? null, notes.length]);
  ok(lost() === '[[],null,0]', `control: and says nothing of a store without a good image: ${lost()}`);
  s.set(SID, was);
  menu(s);
  ok(JSON.stringify(seqs(host.d, M)) === '[4,3]', `and goes on at number 4: ${seqs(host.d, M)}`);
  pl.close_session();
  const four = copy(host.d);
  // the lever's off after a start with nothing changed writes no bank of M; E goes one number up, for its counters (a
  // start steps the dust reduction's, 0x38b4, countersSession)
  r = await start(host.d);
  pl.power('off');
  const offs = copy(host.d);
  r = await start(offs);
  pl.power('off');
  ok(JSON.stringify(seqs(host.d, M)) === JSON.stringify(seqs(offs, M)) && Math.max(...seqs(host.d, E)) === Math.max(...seqs(offs, E)) + 1, `the lever's off with nothing changed: M ${seqs(offs, M)}, then ${seqs(host.d, M)}, E ${seqs(offs, E)}, then ${seqs(host.d, E)}`);
  // the newer bank spoiled (one byte), and erased with no program after it
  const img = image(four, M[0], 0x40000);
  img[0x9000] ^= 1;
  const spoiled = copy(four);
  put(spoiled, M[0], img);
  r = await start(spoiled);
  ok(r.v === value && r.b.includes('MlR.'), `a spoiled bank: the one before it, setting ${r.v}, ${r.b}`);
  pl.close_session();
  const cut = copy(four);
  put(cut, M[0], null); cut.M = three.M;
  r = await start(cut);
  ok(r.v === value && r.b.includes('MlR.') && r.l.adopted.length === 0, `a save cut after its erase: the one before it, setting ${r.v}, ${r.b}`);
  pl.close_session();
  // an earlier version's document: no areas; and one it saved to since (its M newer than the banks)
  const old = copy(two);
  delete old.areas;
  r = await start(old);
  ok(r.v === value && r.b.includes('MlR.') && r.b.includes('ElR.') && r.l.adopted.join() === 'M,E', `an earlier version's document: ${JSON.stringify([r.v, r.b, r.l.adopted])}`);
  menu(s);
  s.set(SID, was); menu(s);
  ok(seqs(host.d, M).includes(3), `and its next save: ${seqs(host.d, M)}`);
  pl.close_session();
  // one of its images damaged: the session stops by name before the document changes
  for (const name of ['M', 'E']) {
    const d = copy(two), b = base64Bytes(d[name]);
    delete d.areas;
    b[0x9000] ^= 1; d[name] = bytesBase64(b);
    let e = null;
    try { await start(d); } catch (x) { e = x; }
    ok(new RegExp(`the saved store ${name} is damaged .*not a blank camera`).test(e?.message ?? '') && JSON.stringify(host.d) === JSON.stringify(d), `an earlier version's document with a damaged ${name}: ${e?.message}, the document ${JSON.stringify(host.d) === JSON.stringify(d) ? 'as it was' : 'changed'}`);
    if (e === null) pl.close_session();
  }
  // both banks of M damaged, and B's words
  const both = copy(four), other = image(four, M[1], 0x40000);
  other[0x9000] ^= 1;
  put(both, M[0], img); put(both, M[1], other); delete both.M;
  r = await start(both);
  ok(r.b.includes('MlD.') && r.v === was && lost() === '[["M"],["M"],1]' && /no good image of store M /.test(notes[0]), `both banks damaged: ${r.b}, ${r.v}, ${lost()}, ${notes}`);
  pl.close_session();
  const words = copy(four), w = Object.keys(words.scpu).map(Number).sort((a, b) => a - b).at(-1);
  words.scpu[w] = (words.scpu[w] ^ 1) >>> 0;
  r = await start(words);
  ok(r.b.includes('BlD.') && r.v === was && lost() === '[["B"],["B"],1]', `B's words damaged: ${r.b}, ${lost()}`);
  pl.close_session();
  const mixed = { ...copy(two), M: four.M };
  r = await start(mixed);
  ok(r.v === was && r.l.adopted.join() === 'M' && JSON.stringify(seqs(host.d, M)) === '[4,3]', `an earlier version saved to it since: ${JSON.stringify([r.v, r.l.adopted, seqs(host.d, M)])}`);
  pl.close_session();
  // the slot's last number
  const full = copy(two), m = image(two, M[0], 0x40000);
  put(full, M[0], withSequence(m, 39998)); put(full, M[1], withSequence(m, 39997)); delete full.M;
  r = await start(full);
  s.set(SID, was); menu(s);
  ok(r.v === value && JSON.stringify(seqs(host.d, M)) === '[39998,39999]' && !host.d.areas[h8(PAGE)], `number 39,999 stays in slot 0: ${seqs(host.d, M)}`);
  s.set(SID, value); menu(s);
  const S1 = [0x4EBA0000, 0x4EBE0000];
  ok(JSON.stringify(seqs(host.d, S1)) === '[40000,null]' && host.d.areas[h8(PAGE)] && areaUnpack(host.d.areas[h8(PAGE)])[0] === 1, `the next goes to slot 1: ${seqs(host.d, S1)}`);
  pl.close_session();
  r = await start(host.d);
  s.set(SID, was); menu(s);
  ok(r.v === value && JSON.stringify(seqs(host.d, S1)) === '[40000,40001]', `and the start after it stays there: ${r.v}, ${seqs(host.d, S1)}`);
  pl.close_session();
  const alone = copy(two);
  put(alone, M[0], null); put(alone, M[1], withSequence(m, 39999)); delete alone.M;
  r = await start(alone);
  ok(r.b.includes('MlD.') && r.v === was && lost() === '[["M"],["M"],1]', `control: 39,999 alone in slot 0: ${r.b}, ${r.v}, ${lost()}`);
  pl.close_session();
  let e = null;
  try { nvramDecode({ ...two, areas: { '4eb20000': [[0, 5]] } }, 'x'); } catch (x) { e = x; }
  ok(/areas 4eb20000 is not a flash block/.test(e?.message ?? ''), `a block of 5 bytes: ${e?.message}`);
  return done();
}

export async function endSession() {
  const { ok, done } = tester();
  const { lastEnd } = await import('../src/lab/nvstate.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const first = await memHost();
  let pl = await opened(null, first, { start_factor: 1 }), lab = pl.session.lab;
  ok(lab.last_power?.stored === true && lab.last_power.copy === null && lastEnd(lab) === null && pl.stand_ins_in_use().includes('A-BCUT'), `a blank camera's start at the factor 1 stores: ${JSON.stringify(lab.last_power)}`);
  const cut = { ...first.d.scpu }, doc = pl.session_doc();
  ok(doc.nvram.start_factor === '1', `the record names the factor: ${JSON.stringify(doc.nvram.start_factor)}`);
  // a replay of it, stopped by its reader where the factor does: the refusal comes before a session starts
  const replay = (env, d = doc) => { try { new Player({ ...pl.a, replay: 'd/session.json' }, { ...pl.env, start_factor: undefined, queue: undefined, ...env, readReplay: () => JSON.stringify({ ...d, inputs: [], nvram: { ...d.nvram, sessions: [] } }) }).run(); } catch (y) { return y.message; } return null; };
  ok(/ran with OM_EMU_START_FACTOR=1: refused with no OM_EMU_START_FACTOR \(set it the same\)/.test(replay({}) ?? '') && /the log records 0 session start/.test(replay({ start_factor: 1 }) ?? ''), `a replay without it is refused, one with it goes on: ${replay({})}; ${replay({ start_factor: 1 })}`);
  pl.close_session();
  let host = await memHost(first.d);
  pl = await opened(null, host); lab = pl.session.lab;
  const gui = lab.state(), plain = pl.session_doc();
  ok(!('start_factor' in plain.nvram) && /ran with no OM_EMU_START_FACTOR: refused with OM_EMU_START_FACTOR=1 \(unset it\)/.test(replay({ start_factor: 1 }, plain) ?? ''), `control: at 0 the record names none: ${replay({ start_factor: 1 }, plain)}`);
  ok(lab.last_power.copy === 10 && lab.last_power.stored === false && /did not store an ordinary end \(B 0xa011 = 10\)/.test(lastEnd(lab)), `after a session cut off: ${JSON.stringify(lab.last_power)}, ${lastEnd(lab)}`);
  ok(JSON.stringify(host.d.scpu) === JSON.stringify(cut), 'at the factor 0 the start leaves B as it was');
  pl.power('off');
  const off = { ...host.d.scpu };
  host = await memHost(host.d);
  pl = await opened(null, host, { start_factor: 1 }); lab = pl.session.lab;
  ok(lab.last_power.copy === 1 && lastEnd(lab) === null, `control: after the lever's off: ${JSON.stringify(lab.last_power)}`);
  pl.close_session();
  // the kind's byte in the words: the one that holds 10 after the cut and 1 after the off
  const bytes = (w) => new Uint8Array(new Uint32Array(Object.keys(w).map(Number).sort((a, b) => a - b).filter((k) => k !== 0).map((k) => w[k])).buffer);
  const a = bytes(cut), b = bytes(off), at = [...a.keys()].filter((i) => i >= 8 && a[i] === 10 && b[i] === 1);
  ok(at.length === 1, `one byte of B is the kind: ${at}`);
  for (const v of at.length === 1 ? [9, 16, 18, 19] : []) {
    const x = b.slice();
    let sum = 0;
    x[at[0]] = v; x[2] = x[3] = 0;
    for (let i = 0; i < x.length; i += 2) sum += x[i] | x[i + 1] << 8;
    x[2] = -sum & 0xff; x[3] = -sum >> 8 & 0xff;
    const w = new Uint32Array(x.buffer), keys = Object.keys(off).map(Number).sort((p, q) => p - q).filter((k) => k !== 0), d = JSON.parse(JSON.stringify(host.d));
    keys.forEach((k, i) => { d.scpu[k] = w[i]; });
    try { pl = await opened(null, await memHost(d)); } catch (y) { ok(false, `a last end ${v}: ${y.message.slice(0, 200)}`); continue; }
    lab = pl.session.lab;
    pl.session.idle_slice(lab.lab_time() + 1500e6);
    ok(lab.last_power.copy === v && lab.state() === gui && /wireless start is not modelled/.test(lastEnd(lab)) === (v > 16 || (v === 16 && MODEL === 'E134')), `a last end ${v}: read as ${lab.last_power.copy}, GUI state ${h(lab.state())}, want ${h(gui)}`);
    pl.close_session();
  }
  let e = null;
  try { await opened(null, await memHost(), { start_factor: 'lever' }); } catch (y) { e = y; }
  ok(/A-BCUT: the start factor/.test(e?.message ?? ''), `a factor that is no number: ${e?.message}`);
  return done();
}

export async function summarySession() {
  const { ok, done } = tester();
  const { openSession } = await import('../host/session.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const dir = path.join(J, `out/test-nvstate-${process.pid}`), nvram = path.join(dir, 'n.json'), was = process.env.OM_EMU_START_FACTOR;
  fs.mkdirSync(dir, { recursive: true });
  const seen = (x) => JSON.stringify([x.firmware_errors?.errors?.map((e) => e.code) ?? null, x.last_end?.length ?? null, x.start_factor ?? null]);
  let s = null;
  try {
    process.env.OM_EMU_START_FACTOR = '1';
    s = await openSession({ nvram, say: () => {} });
    ok(seen(s.summary()) === '[null,null,"1"]', `the first start: ${seen(s.summary())}`);
    s.player.session.lab.call(A(0x50047313), { d0: 0x14010001, d1: 1 }, new Uint8Array(new Uint32Array([1, 400]).buffer), null, 200000);
    ok(seen(s.summary()) === '[["0x14010001"],null,"1"]', `a level 1 report: ${seen(s.summary())}`);
    const want = '[["0x14010001"],1,"1"]';
    let r = s.step('restart');
    ok(r.ok && seen(s.summary()) === want, `after a restart, with the end that was none: ${r.error ?? ''} ${seen(s.summary())}, want ${want}`);
    r = s.step('power:off');
    ok(r.ok && s.player.session === null && seen(s.summary()) === want, `after power:off: ${r.error ?? ''} ${seen(s.summary())}, want ${want}`);
    const end = s.close();
    ok(end.ok && seen(end) === want && /B 0xa011 = 10/.test(end.last_end[0]), `at the end: ${seen(end)}, ${end.last_end}`);
    delete process.env.OM_EMU_START_FACTOR;
    s = await openSession({ nvram, say: () => {} });
    r = s.step('power:off');
    const none = s.close();
    ok(r.ok && !['firmware_errors', 'last_end', 'start_factor', 'nvram_rejected'].some((k) => k in none), `control: a run without them: ${seen(none)}`);
  } catch (e) { ok(false, `the session: ${e.message.slice(0, 300)}`); } finally {
    if (was === undefined) delete process.env.OM_EMU_START_FACTOR; else process.env.OM_EMU_START_FACTOR = was;
    try { s?.close(); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  return done();
}

export async function countersSession() {
  const { ok, done } = tester();
  const { openSession } = await import('../host/session.mjs');
  const { recordKinds } = await import('../src/lab/nvstate.mjs');
  const s = await openSession({ nvram: 'off', say: () => {} });
  try {
    const { lab } = s.player.session, K = recordKinds(lab);
    const counts = () => [0x8344, 0x3874, 0x8354, 0x38B4].map((k) => lab.sim.u32(K.at(k))).join();
    const run = (what, tokens, want) => {
      for (const t of tokens) { const r = s.step(t); if (!r.ok) return ok(false, `${what}: ${t}: ${r.error.slice(0, 300)}`); }
      return ok(counts() === want, `${what}: the counters 0x8344, 0x3874, 0x8354, 0x38b4 are ${counts()}, want ${want}`);
    };
    const shots = ['s2', 'wait:2000', 's2', 'wait:2000'];
    ok(counts() === '0,0,0,1', `after the start: ${counts()}, want 0,0,0,1`);
    run('two shots', shots, '2,2,0,1');
    run('S-IS Off', ['ok', 'wait:500', 'right', 'down', 'down', 'right', 'right', 'ok', 'wait:300', 'left', 'wait:200', 'ok', 'wait:300'], '2,2,0,1');
    ok(lab.sim.read(K.at(0x9891), 1)[0] === 0, `the stabiliser's setting 0x9891 is ${lab.sim.read(K.at(0x9891), 1)[0]}, want 0 (Off)`);
    run('two shots with S-IS Off', shots, '4,2,0,1');
    run('two shots with a flash', ['flash:on', 'wait:1000', ...shots], '6,2,2,1');
  } catch (e) { ok(false, `the session: ${e.message.slice(0, 300)}`); } finally { s.close(); }
  return done();
}

export async function maskSession() {
  const { ok, done } = tester();
  const { recordKinds } = await import('../src/lab/nvstate.mjs');
  const { layoutE } = await import('../src/fw/facts-nvram.mjs');
  const { areaUnpack, replayNvram } = await import('../src/lab/nvramdoc.mjs');
  const { base64Bytes } = await import('../src/util/bytes.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const host = await memHost(), NET = 'HOMENET-5G', PASS = 'hunter2-secret', CAM = '4711081547110815', secrets = [NET, PASS, CAM];
  let pl = await opened(null, host), lab = pl.session.lab, K = recordKinds(lab);
  const l = layoutE(lab.env.rom, A(0x50040AEB)), [first] = l.kinds.keys(), ram = K.at(first) - l.kinds.get(first)[0];
  const off = [...l.kinds].filter(([k, [o]]) => K.at(k) !== ram + o).map(([k]) => h(k));
  ok(l.kinds.size > 100 && off.length === 0, `${l.kinds.size} kinds of E from ${h(ram)}: ${off.slice(0, 8)} elsewhere`);
  const text = (t) => Uint8Array.from(t, (c) => c.charCodeAt(0));
  for (const [k, t] of [[0x46A9, NET], [0x46D9, PASS], [0x5C8D, CAM]]) lab.sim.write(K.at(k), text(t));
  pl.power('off');
  // every image of E in a document, and all its bytes as text
  const images = (d) => [d.E ? base64Bytes(d.E) : null, ...(d.areas ? [0x41620000, 0x41660000].map((a) => (d.areas[h8(a)] ? Uint8Array.from([0, 0x20000].flatMap((o) => (d.areas[h8(a + o)] ? [...areaUnpack(d.areas[h8(a + o)])] : Array(0x20000).fill(0xFF)))).subarray(0, 0x30000) : null)) : [])].filter(Boolean);
  const has = (d, t) => images(d).some((b) => Buffer.from(b).includes(t)), sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 2) s += b[i] | b[i + 1] << 8; return s & 0xffff; };
  ok(secrets.every((t) => has(host.d, t)), 'control: the user\'s document keeps all three');
  const before = JSON.stringify(host.d), logs = [];
  pl = await opened(null, host, { logSink: (name, body) => { if (name === 'session.nvram.json') logs.push(body); } });
  lab = pl.session.lab; K = recordKinds(lab);
  ok(Buffer.from(lab.sim.read(K.at(0x46D9), PASS.length)).toString() === PASS, 'the camera has its password at the next start');
  const rec = JSON.parse(logs[0]);
  ok(images(rec.start).length === images(host.d).length && !secrets.some((t) => has(rec.start, t)) && images(rec.start).every((b) => sum(b) === 0), `the record: ${images(rec.start).length} images of E, ${secrets.filter((t) => has(rec.start, t)).length} secrets, sums ${images(rec.start).map(sum)}`);
  const moved = Object.keys(rec.start).filter((k) => !['E', 'areas'].includes(k) && JSON.stringify(rec.start[k]) !== JSON.stringify(JSON.parse(before)[k]));
  ok(moved.length === 0, `the rest of the document as it was: ${moved}`);
  pl.close_session();
  pl = await opened(null, replayNvram(rec, 'the log')); lab = pl.session.lab; K = recordKinds(lab);
  const zero = (k, t) => Buffer.from(lab.sim.read(K.at(k), t.length + 1)).toString() === `${'0'.repeat(t.length)}\0`;
  ok(lab.store_log.nvram.loaded.includes('E') && zero(0x46A9, NET) && zero(0x46D9, PASS) && zero(0x5C8D, CAM), `a replay loads it: ${lab.store_log.nvram.loaded}, ${Buffer.from(lab.sim.read(K.at(0x5C8D), 17))}`);
  pl.close_session();
  return done();
}

// the rules on every image on disk
export async function imageRules() {
  const { ok, done } = tester();
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { factoryStores, damageSwitch, lastPower, errorRecord, layoutE } = await import('../src/fw/facts-nvram.mjs');
  const { imageBase } = await import('../src/fw/facts-scan.mjs');
  const dir = path.join(J, '../unpacked');
  let n = 0;
  const has = { net: [], cam: [], none: [] };        // the bodies whose E has the networks' passwords, the camera's passphrase, neither
  for (const code of Object.keys(MODELS)) {
    const d = path.join(dir, code), f = fs.existsSync(d) ? fs.readdirSync(d).find((x) => x.startsWith(`OLY_E_${code.slice(1)}_`) && x.endsWith('blk00000000.OE.0100.bin')) : null;
    if (!f) continue;
    n++;
    const img = expandImage(new Uint8Array(fs.readFileSync(path.join(d, f))), { base: MODELS[code].image_base, preload: [] });
    const boot = code === 'E143' ? 0x50040AEB : PORTS[code][0x50040AEB] ?? 0x50040AEB, st = factoryStores(img, boot);
    const family = ['E143', 'E146', 'E147'].includes(code), early = ['E118', 'E120', 'E122'].includes(code);
    const want = early ? [] : family ? [[0x400C0000, 0x80000]] : [[0x40080000, 0x60000], [0x400E0000, 0x160000]];
    ok(JSON.stringify(st.map((x) => [x.nand, x.size])) === JSON.stringify(want), `${code}: the factory stores ${st.map((x) => `${h(x.nand)} ${h(x.size)}`)}`);
    const text = !early && !['E125', 'E129', 'E130', 'E132', 'E133', 'E134'].includes(code);
    ok((damageSwitch(img) !== null) === text, `${code}: the damage recorder's switch ${JSON.stringify(damageSwitch(img))}`);
    ok((lastPower(img) !== null) === !['E129', 'E130', 'E132', 'E133', 'E137', 'E140'].includes(code), `${code}: the last power state ${JSON.stringify(lastPower(img))}`);
    ok((errorRecord(img) !== null) === ['E134', 'E139', 'E143', 'E144', 'E146', 'E147', 'E148'].includes(code), `${code}: the error record ${JSON.stringify(errorRecord(img))}`);
    let l = null, why = null;
    try { l = layoutE(img, boot); } catch (y) { why = y.message; }
    ok(l && l.kinds.has(0x5C8D) === ['E139', 'E142', 'E143', 'E144', 'E145', 'E146', 'E147', 'E148'].includes(code) && l.kinds.has(0x46D9) === ['E134', 'E139', 'E143', 'E144', 'E146', 'E147', 'E148'].includes(code) && (code !== 'E143' || (l.bytes === 0x26CC5 && l.format === 0x4A)), `${code}: E's layout ${why ?? [h(l.format), l.kinds.size, h(l.bytes), l.kinds.get(0x5C8D), l.kinds.get(0x46D9)].join(' ')}`);
    if (l?.kinds.has(0x46A9) && l.kinds.has(0x46D9)) has.net.push(code);
    if (l?.kinds.has(0x5C8D)) has.cam.push(code);
    if (l && ![0x46A9, 0x46D9, 0x5C8D].some((k) => l.kinds.has(k))) has.none.push(code);
    if (code === 'E143') {
      const x = img.slice(), o = st[0].bind - 0x50000000, l = st[0].layout - imageBase(img).base;
      ok(st[0].bind === 0x50040D78 && st[0].read === 0x50040D4D && st[0].format === 6 && l > 0, `E143's: ${JSON.stringify(st)}`);
      x[0x40DB1 + 2] ^= 1;                                                         // the binding's mirror, not the read's
      let e = null;
      try { factoryStores(x, boot); } catch (y) { e = y; }
      ok(/not in E143's form/.test(e?.message ?? ''), `control: a binding of another mirror than the read's (${h(o)}): ${e?.message}`);
    }
  }
  // the row of S-NVRAM promises the masking on the bodies where the layout has the kinds, and on no other
  const list = (c) => `${c.slice(0, -1).join(', ')} and ${c.at(-1)}`, { CAMAPP_STAND_INS } = await import('../src/lab/camapp.mjs'), row = CAMAPP_STAND_INS['S-NVRAM'];
  if (n === Object.keys(MODELS).length) {
    for (const c of Object.values(has)) c.sort();
    ok(row.includes(`names and passwords on ${list(has.net)};`) && row.includes(`passphrase on ${list(has.cam)};`) && row.includes('on E118 to E133, E137 and E140 where they are kept is not known')
      && has.none.join() === 'E118,E120,E122,E125,E129,E130,E132,E133,E137,E140', `the row's bodies: networks ${list(has.net)}; passphrase ${list(has.cam)}; neither ${has.none}`);
  }
  return { ...done(), images: n };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { stores: storesSession, banks: banksSession, end: endSession, summary: summarySession, counters: countersSession, mask: maskSession, images: imageRules }, which = process.argv[2] ?? 'all';
  partNamed(which, ['all', ...Object.keys(parts)]);
  let failed = 0;
  for (const [name, f] of Object.entries(parts)) {
    if (which !== 'all' && which !== name) continue;
    const r = await f();
    console.log(`kept state ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
