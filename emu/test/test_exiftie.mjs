// Every tag of a picture's file against the shot's record, through the body's own tag lists (docs/hle-gaps/4.3.md
// 4.3.98; E143, E146 and E147, the bodies whose TAKE makes its own fills). The EXIF module's serializer (E143
// 0x50429935) lays the record out as the file's TIFF block: a list is an array of pointers, each to {u16 tag, u16 type,
// u32 bytes, u32 offset in the record}, and a value goes out as the record's own bytes (D).
//   exifLists(img)  the lists a JPEG's block is written from, read from the serializer's kind-0 branch by rule
//   tieUnits        (the blocks of the three bodies) the rule's lists: their places in the block and entry counts, one
//                   writer; controls: an image without the serializer, and one with two of them
//   tieSession      (the process's model) one picture in the default session. Each IFD of the file has the entries of
//                   the body's list for it, in order; each value's place in the file is the list's offset plus the
//                   list's constant and its bytes are the record's at the serializer's entry; the offset tags are the
//                   places the code gives the lists. Then per list how many tags no fill wrote (T: the template's
//                   value, no CPU write from the template's copy to the serializer), how many were written with the
//                   value that was there (S) and how many changed (W): COUNTS, X. A copy by the ROM's memcpy is not seen by
//                   the watch, so a tag it leaves unchanged counts as T.
//                   The control: one offset moved by 4 in each of the six lists from Exif to FocusInfo, in the camera's
//                   memory; the next picture's file fails the comparison at those six tags and at no other
//   node emu/test/test_exiftie.mjs [--units] [--session] [--list]      (OM_EMU_MODEL=E143 | E146 | E147; --list: each tag)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openVolume } from '../refs/volume.mjs';
import { insnLength } from '../src/core/cpu.mjs';
import { imageBase, callAt } from '../src/fw/facts-scan.mjs';
import { notRun } from './testrun.mjs';

const BASE = 0x50000000, hex = (v, n = 4) => (v >>> 0).toString(16).padStart(n, '0');
const u16 = (b, o) => b[o] | b[o + 1] << 8, u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const s8 = (v) => v << 24 >> 24, s16 = (v) => v << 16 >> 16;
const is = (b, o, pat) => pat.every((x, k) => b[o + k] === x);
// the lists by the order the serializer writes them in; SIX: the lists a camera's fills are read from
export const NAMES = ['ifd0', 'exif', 'ifd1', 'gps', 'interop', 'main', 'equip', 'cam', 'raw', 'img', 'foc'], SIX = ['exif', 'equip', 'cam', 'raw', 'img', 'foc'];
// a tag whose value is another IFD's place: the tag and the list it points to, from its own IFD's base
const POINTERS = { ifd0: { 0x8769: 'exif', 0x8825: 'gps' }, exif: { 0xa005: 'interop' }, main: { 0x2010: 'equip', 0x2020: 'cam', 0x2030: 'raw', 0x2040: 'img', 0x2050: 'foc' } };
// NOTE_HEADS: the maker note's bytes before its list: "OM SYSTEM" 0 0 0 II and a version, or "OLYMPUS" 0 II and one
const NOTE_TAG = 0x927c, NOTE_HEADS = [16, 12], SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 13: 4 };

// The lists of kind 0, the JPEG. The serializer is the one function with `mov 0x4949,d0; movhu d0,(a2)` whose next
// 64 bytes have `mov 0x4f52,d0` (the RAW file's magic). `movhu (a3),d0; cmp d2,d0; beq` after `mov 8,d0; mov d0,(a2)` is
// kind 0's branch. On the bodies before E144's line a1 holds the block and the kind is tested from a0, against d3 or 0
// (E122 0x5052b52e), and the constant may come by d2 (MAGIC_TO, KIND_0; D: one of the forms on each of
// the 19 images). From there each call of the list writer takes d0 the entries, a1 the place in the block (d3 its
// start), (4,sp) the list and (8,sp) the constant from a record offset to a file offset; a `bra` to a call is the same
// list's other form (Adobe RGB, or a GPS IFD with fewer tags); the last call stands behind a jmp. Returns {entry,
// writer, lists: {name: {at, delta, forms: [{count, table}]}}}, undefined without a serializer; throws on two
const MAGIC_TO = [0x72, 0x71];
const KIND_0 = [[0x80, 0x08, 0x62, 0xf0, 0x63, 0xa8, 0xc8], [0x80, 0x08, 0x61, 0xf0, 0x60, 0xac, 0xc8], [0x80, 0x08, 0x61, 0xf0, 0x60, 0xa0, 0x00, 0xc8]];
export function exifLists(img) {
  const at = [];
  for (let p = img.indexOf(0x2c); p >= 0; p = img.indexOf(0x2c, p + 1)) {
    if (!is(img, p, [0x2c, 0x49, 0x49, 0xf0]) || !MAGIC_TO.includes(img[p + 4])) continue;
    for (let q = p + 5; q < p + 64; q++) if (is(img, q, [0x2c, 0x52, 0x4f])) { at.push(p); break; }
  }
  if (!at.length) return undefined;
  if (at.length > 1) throw new Error(`exifLists: ${at.length} serializers (${at.map((o) => hex(BASE + o, 8)).join(', ')}), want one`);
  let p = at[0];
  const end = p + 0x100;
  while (p < end && !KIND_0.some((f) => is(img, p, f))) p += insnLength(img[p], img[p + 1]);
  if (p >= end) throw new Error('exifLists: no branch of kind 0');
  p += KIND_0.find((f) => is(img, p, f)).length - 1;
  p += s8(img[p + 1]);
  const R = { d0: null, d1: null, d2: null, a1: null, a2: null, s4: null, s8: null }, calls = [];
  let writer = null, jumped = false, others = [];
  for (let n = 0; n < 400; n++) {
    const b0 = img[p], b1 = img[p + 1], call = callAt(img, p);
    let len = insnLength(img[p], img[p + 1]);
    if (b0 === 0xfc && b1 === 0xcc) R.d0 = u32(img, p + 2);
    else if (b0 === 0x2c || b0 === 0x2d) R[b0 === 0x2c ? 'd0' : 'd1'] = s16(u16(img, p + 1));
    else if (b0 === 0x2e) R.d2 = s16(u16(img, p + 1));
    else if (b0 === 0x80) R.d0 = s8(b1);
    else if (b0 === 0x00) R.d0 = 0;
    else if (b0 === 0x95) R.a1 = b1;
    else if (b0 === 0x25 || b0 === 0x26) R[b0 === 0x25 ? 'a1' : 'a2'] = u16(img, p + 1);
    else if (b0 === 0x99) R.a1 = R.a2;                                             // mov a2,a1
    else if (b0 === 0x42 && b1 === 4) R.s4 = R.d0;
    else if ((b0 === 0x42 || b0 === 0x4a) && b1 === 8) R.s8 = b0 === 0x42 ? R.d0 : R.d2;
    else if (b0 === 0xca && R.s4 !== null) { others.push({ count: R.d0, table: R.s4 }); R.s4 = null; }
    else if (call && R.s4 !== null) {
      if (writer !== null && call.to !== writer) throw new Error(`exifLists: a list to ${hex(BASE + call.to, 8)}, not the writer ${hex(BASE + writer, 8)}`);
      writer = call.to;
      calls.push({ at: R.a1, delta: R.s8, forms: [...others, { count: R.d0, table: R.s4 }] });
      R.s4 = null; others = [];
      if (jumped) break;
    } else if (b0 === 0xcc) { len = s16(u16(img, p + 1)); jumped = true; }
    p += len;
  }
  // the calls of one place are one list's forms
  const lists = [];
  for (const c of calls) { const same = lists.find((l) => l.at === c.at); if (same) same.forms.push(...c.forms); else lists.push(c); }
  if (!jumped || lists.length !== NAMES.length) throw new Error(`exifLists: ${lists.length} lists of kind 0, want ${NAMES.length}`);
  return { entry: BASE + at[0], writer: BASE + writer, lists: Object.fromEntries(lists.map((l, k) => [NAMES[k], l])) };
}
// a form's entries: {tag, type, bytes, off, ptr: the entry's run-time address}; bytes 0 is a tag a function of its own answers
export function entriesOf(img, { count, table }) {
  const base = imageBase(img).base;
  return Array.from({ length: count }, (_, k) => {
    const ptr = u32(img, table - base + 4 * k), o = ptr - base;
    return { tag: u16(img, o), type: u16(img, o + 2), bytes: u32(img, o + 4), off: u32(img, o + 8), ptr };
  });
}

// The file's block (from the TIFF header) against the record, by the lists: {counts: {list: entries}, tags: {list:
// entries}, own: the tags with a function of their own, wrong: [text], at: [`list tag` of each wrong value]}
export function compare(block, record, L, img) {
  const wrong = [], at = [], own = [], tags = {};
  const note = L.lists.main.at - NOTE_HEADS.find((n) => 'IM'.includes(String.fromCharCode(block[L.lists.main.at - 4])) && block[L.lists.main.at - n] === 0x4f);
  for (const [name, l] of Object.entries(L.lists)) {
    const base = NAMES.indexOf(name) >= NAMES.indexOf('main') ? note : 0, n = u16(block, l.at), form = l.forms.find((f) => f.count === n);
    if (!form) { wrong.push(`${name} at ${l.at}: ${n} entries, the lists have ${l.forms.map((f) => f.count).join(', ')}`); at.push(name); continue; }
    tags[name] = entriesOf(img, form);
    tags[name].forEach((e, k) => {
      const o = l.at + 2 + 12 * k, id = `${name} ${hex(e.tag)}`, say = (what) => { wrong.push(`${id}: ${what}`); at.push(id); };
      const got = { tag: u16(block, o), type: u16(block, o + 2), count: u32(block, o + 4) };
      if (got.tag !== e.tag || got.type !== e.type) return say(`the file has tag ${hex(got.tag)} of type ${got.type}, the list type ${e.type}`);
      if (e.bytes === 0) { own.push(id); if (e.tag === NOTE_TAG && u32(block, o + 8) !== note) say(`the maker note at ${u32(block, o + 8)}, its list at ${note}`); return undefined; }
      if (got.count * SIZE[e.type] !== e.bytes) return say(`${got.count} values of type ${e.type}, the list ${e.bytes} bytes`);
      const to = POINTERS[name]?.[e.tag];
      if (to) { const want = L.lists[to].at - base; return u32(block, o + 8) === want ? undefined : say(`the ${to} list at ${u32(block, o + 8)}, the code ${want}`); }
      const from = e.bytes > 4 ? u32(block, o + 8) : null;
      if (from !== null && from !== e.off + l.delta) return say(`its value at ${from}, the list's offset gives ${e.off + l.delta}`);
      const a = from === null ? o + 8 : base + from, v = block.subarray(a, a + e.bytes), w = record.subarray(e.off, e.off + e.bytes);
      return v.length === e.bytes && v.every((x, i) => x === w[i]) ? undefined : say(`${Buffer.from(v).toString('hex').slice(0, 40)}, the record's +${e.off} ${Buffer.from(w).toString('hex').slice(0, 40)}`);
    });
  }
  return { tags, own, wrong, at };
}

// a default picture's tags of each list left at the template, stored with the same value, changed (X)
export const COUNTS = {
  E143: { ifd0: [10, 1, 4], exif: [11, 11, 19], ifd1: [4, 0, 1], gps: [1, 0, 0], interop: [2, 0, 0], main: [5, 2, 0], equip: [14, 5, 7], cam: [46, 24, 26], raw: [14, 0, 0], img: [76, 44, 32], foc: [62, 20, 23] },
  E146: { ifd0: [10, 1, 4], exif: [11, 11, 19], ifd1: [4, 0, 1], gps: [1, 0, 0], interop: [2, 0, 0], main: [5, 2, 0], equip: [14, 5, 7], cam: [46, 24, 26], raw: [14, 0, 0], img: [77, 41, 31], foc: [62, 19, 24] },
  E147: { ifd0: [10, 1, 4], exif: [11, 10, 20], ifd1: [4, 0, 1], gps: [1, 0, 0], interop: [2, 0, 0], main: [5, 2, 0], equip: [14, 5, 7], cam: [44, 26, 26], raw: [14, 0, 0], img: [77, 41, 31], foc: [61, 20, 24] },   // (0x0313 has a value here since 2026-12-28, as on E146)
};
// the entries of each list (D): 4.3.98
export const ENTRIES = {
  E143: [15, 42, 6, 1, 2, 7, 26, 97, 14, 152, 106], E146: [15, 42, 6, 1, 2, 7, 26, 97, 14, 149, 106], E147: [15, 42, 6, 1, 2, 7, 26, 97, 14, 149, 106],
};
const AT = { E143: [8, 230, 752, 830, 1040, 5564, 5654, 5972, 7142, 7316, 9146], E146: [8, 230, 752, 830, 1040, 5564, 5654, 5972, 7142, 7316, 9110] };
AT.E147 = AT.E146;
const GPS_FORMS = [1, 3, 2, 4, 8, 10];

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
export async function tieUnits() {
  const t = tester(), { ok } = t;
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  for (const m of ['E143', 'E146', 'E147']) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`the serializer's lists on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), L = exifLists(img), l = Object.values(L?.lists ?? {});
    ok(l.map((x) => x.at).join() === AT[m].join(), `${m}: the lists' places ${l.map((x) => x.at)}`);
    ok(NAMES.every((n, k) => L.lists[n].forms.some((f) => f.count === ENTRIES[m][k])) && L.lists.gps.forms.map((f) => f.count).join() === GPS_FORMS.join(),
      `${m}: the entries ${NAMES.map((n) => `${n} ${L.lists[n].forms.map((f) => f.count).join('/')}`).join(', ')}`);
    const all = l.flatMap((x) => x.forms.flatMap((f) => entriesOf(img, f)));
    ok(all.every((e) => SIZE[e.type] && e.bytes % SIZE[e.type] === 0 && e.off < 38000), `${m}: an entry of another form: ${JSON.stringify(all.find((e) => !SIZE[e.type] || e.bytes % SIZE[e.type]))}`);
    const o = L.entry - BASE, without = img.slice(), twice = img.slice();
    without[o] = 0xff;
    twice.set(img.subarray(o, o + 0x100), 0x1000);
    let why = null;
    try { exifLists(twice); } catch (e) { why = e.message; }
    ok(exifLists(without) === undefined && /2 serializers/.test(why ?? ''), `${m}: the controls: ${why}`);
  }
  return t;
}

export async function tieSession({ list = false } = {}) {
  const t = tester(), { ok } = t;
  const { openSession } = await import('../host/session.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { Debugger } = await import('../src/debug/debugger.mjs');
  t.model = MODEL;
  const s = await openSession({ settle: 600 });
  const step = (x) => { const r = s.step(x); if (!r.ok) throw new Error(`${x}: ${r.error}`); return r; };
  try {
    const p = s.player.session, lab = p.lab, sim = lab.sim, X = p.storage.rec.R.exif, L = exifLists(lab.image), dbg = Debugger.attach(sim, { lab });
    // the two ways the template gets into the record: the CPU's copy, and right after it the image unit's (shot 1, or
    // a mode whose d1 is not 0: 0x503bba5e..0x503bba67)
    const COPY = X.copy, UNIT = COPY + 0x13, SERIALIZER = A(0x50429935);
    let seen = null;
    const arm = (l, r) => {
      const at = r.a0 >>> 0, written = new Uint8Array(X.size);
      seen = { at, written, writes: 0, copies: (seen?.copies ?? 0) + 1, runs: 0 };
      const now = seen, copyPc = [COPY, UNIT].map((a) => a - BASE + imageBase(lab.image).base);
      dbg.probes({ mem: [{ lo: at, len: X.size, kind: 'w' }] }, (h) => {
        if (h.pc >= copyPc[0] && h.pc < copyPc[1]) return;
        now.writes += 1;
        for (let k = 0; k < h.size; k++) if (h.addr + k - at < written.length) written[h.addr + k - at] = 1;
      });
    };
    lab.observe(COPY, arm, 'obs-test: the template copied by the CPU');
    lab.observe(UNIT, arm, 'obs-test: the template copied by the image unit');
    lab.observe(SERIALIZER, (l, r) => {
      if (!seen) return;
      seen.runs += 1; seen.kept = (r.a0 >>> 0) === seen.at;
      seen.record = sim.read(r.a0 >>> 0, X.size).slice(); seen.template = sim.read(X.template, X.size).slice();
      dbg.probes();
    }, 'obs-test: the serializer');
    const shoot = () => {
      const n = p.camapp.images.length;
      seen = null;
      for (const x of ['s1:down', 'wait:700', 's2:down', 'wait:1000', 's2:up', 's1:up', 'wait:1200']) step(x);
      const images = p.camapp.images.slice(n), vol = openVolume((lba, k) => p.storage.card.read(lba, k)), name = images[0]?.file?.path;
      if (images.length !== 1 || !seen || seen.runs !== 1 || seen.copies !== 1 || !seen.kept) throw new Error(`${images.length} pictures, ${seen?.copies} template copies and ${seen?.runs} runs of the serializer on the record (${seen?.kept}), want one of each`);
      const b = vol.data(vol.find(name.split('\\').slice(1).join('/')));
      if (!is(b, 0, [0xff, 0xd8, 0xff, 0xe1]) || !is(b, 6, [0x45, 0x78, 0x69, 0x66, 0, 0])) throw new Error(`${name}: the file does not start with an Exif APP1`);
      return b.subarray(12);
    };
    const block = shoot(), c = compare(block, seen.record, L, lab.image);
    ok(c.wrong.length === 0, `the file against the record: ${c.wrong.length} wrong: ${c.wrong.slice(0, 6).join('; ')}`);
    ok(NAMES.map((n) => c.tags[n]?.length).join() === ENTRIES[MODEL].join(), `the file's entries ${NAMES.map((n) => c.tags[n]?.length)}`);
    // T, S, W of each list, without the tags with a function of their own
    const kinds = Object.fromEntries(NAMES.map((n) => {
      const k = { T: [], S: [], W: [] };
      for (const e of c.tags[n] ?? []) {
        if (c.own.includes(`${n} ${hex(e.tag)}`)) continue;
        const span = (b) => b.subarray(e.off, e.off + e.bytes), a = span(seen.record), b = span(seen.template);
        k[a.some((x, i) => x !== b[i]) ? 'W' : span(seen.written).some((x) => x) ? 'S' : 'T'].push(hex(e.tag));
      }
      return [n, k];
    }));
    const counts = Object.fromEntries(NAMES.map((n) => [n, ['T', 'S', 'W'].map((x) => kinds[n][x].length)]));
    t.note = `${seen.writes} writes; own function: ${c.own.join(', ')}; T/S/W ${NAMES.map((n) => `${n} ${counts[n].join('/')}`).join(', ')}`;
    if (list) for (const n of NAMES) for (const x of ['S', 'W']) console.log(`   ${n} ${x}: ${kinds[n][x].join(' ')}`);
    ok(JSON.stringify(counts) === JSON.stringify(COUNTS[MODEL]), `T/S/W: ${JSON.stringify(counts)}, pinned ${JSON.stringify(COUNTS[MODEL])}`);
    // the control: in each of the six lists the first value longer than 4 bytes (else the first tag) moved by 4
    const moved = SIX.map((n) => [n, c.tags[n].find((e) => e.bytes > 4) ?? c.tags[n].find((e) => e.bytes)]);
    for (const [, e] of moved) sim.write(e.ptr + 8, Uint8Array.of(...[0, 8, 16, 24].map((k) => (e.off + 4) >>> k & 0xff)));
    const c2 = compare(shoot(), seen.record, L, lab.image), want = moved.map(([n, e]) => `${n} ${hex(e.tag)}`);
    ok(c2.at.join() === want.join(), `the control: ${want.join(', ')} moved, wrong ${c2.at.join(', ') || 'none'}`);
    t.note += `; moved ${want.join(', ')}`;
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); } finally { s.close(); }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const has = (x) => process.argv.includes(x), both = !has('--units') && !has('--session');
  let fail = 0;
  const say = (what, r) => { console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`); if (r.note) console.log('  ', r.note); r.bad.forEach((x) => console.log('  ', x)); fail += r.bad.length; };
  if (both || has('--units')) say('the serializer\'s tag lists', await tieUnits());
  if (both || has('--session')) { const r = await tieSession({ list: has('--list') }); say(`every tag against the shot's record (${r.model})`, r); }
  process.exit(fail ? 1 : 0);
}
