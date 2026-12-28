// The firmware's setting names (src/fw/setnames.mjs, host/setnames.mjs; docs/om1-settings-spec.md section 10):
//   setnamesUnits    (firmware-free) the rule on synthetic block bodies: a table found by its form wherever it lies,
//                    its count up to MODE_LABEL_PLAT_END; refused: no table, two tables, a run that does not end at
//                    MODE_LABEL_PLAT_END, a MODE_DRIVE with no MODE_ record after it and no 72-byte table header; a
//                    record's padding not NUL, lower case; the reader; the older bodies' 72-byte form (a synthetic
//                    table: found, its names by the record's id with gaps, refused without the descriptor lists and
//                    with them a step off, a tie no refusal and no id taken, the ids taken by the evidence around them
//                    (a lone record a step off, a stretch a step off, no evidence, fewer than four above); refused: ids
//                    not rising, a kind over 2, the id table not the records' ids, a byte after the last record, a
//                    record's last words, both forms; the descriptor DB's reader); the default table filling the holes
//                    the DB leaves, and only those; the value names of both forms (the 52-byte one's by a synthetic
//                    index in a main block; refused: no index, two, ids that fall, an index that does not end with the
//                    value table); SettingNames by id and by name, an
//                    id past the table (no name), a name the body lacks, one checkIds72 did not take and one the
//                    table gives twice refused
//                    the ids of a 52-byte table with no index (checkedNames): the value table's own ids, the descriptor
//                    DB's window and the loader's language id; a name where the ids part refused; controls: the rule
//                    off, each witness left out; ids that fall and witnesses apart refused
//   setnamesChecked  (the user's firmware, no session) E130 and E133: 1446 names, MODE_LANGUAGE at the language loader's
//                    1709 (the rule off: its record 1616), 230 names refused; the seven bodies with an index: the same
//                    rule gives no name another id than the index
//   setnamesSession  (the process's model, E143, E146, E147 or E122; bin/test.mjs runs each in a process of its own)
//                    a session through host/session.mjs: setting:MODE_MOVIE and setting:44 the same setting, its value
//                    by the getter equal to play's GET:44 (E122: MODE_EXPOSE and 24, 3 at P); 897's name the body's
//                    (E147 MODE_COLORTONE_DIAL, E143 and E146 MODE_COLORTONE_DIAL_NEUTRAL, E122
//                    MODE_TONE_CONTROL_LOW_GENERAL); on E122 the 72-byte form's sparse ids (2 no name, MODE_ISO 6,
//                    770 names to id 1109; MODE_ACCESSORIES, which the table gives 15130 with no evidence there,
//                    refused by name, GET:15130 read with no name); expect:setting by name; SET:MODE_SLEEP=60 read
//                    back by name;
//                    MODE_EXPOSE's 3 and MODE_SLEEP's 60 with the value's own name in setting:, expect:setting:, GET:
//                    and SET:, and for every setting that reads neither 0 nor 1; an id with no name (3265) read; on the newer
//                    bodies the ids past the first range (EXPOSE_TV 4000, MODE_RESET_TYPE set and read
//                    at 10003) and MODE_LANGUAGE, whose id the firmware's list does not give, refused by name; on E147 MODE_MOVIE 1 at the still / movie
//                    switch's position 0 and 0 at 2, MODE_ACTION_DIAL 2 at 0; the live route's setting op through
//                    input(): read false, an unknown name refused (BadRequest), a malformed request refused; a token
//                    naming a setting the body lacks a usage error before the boot (bin/session.mjs exit 2)
//   node emu/test/test_setnames.mjs [--units] [--checked] [--session]       (OM_EMU_MODEL=E146, E147 or E122 for those bodies)
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { recordAt, nameTable, readNames, checkIds72, descriptorLists, defaultValues, valueIndex, placeNames, checkedNames, bodyNames, SettingNames, SettingNameError, NAME_RECORD, NAME_RECORD_72 } from '../src/fw/setnames.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };

// a body of `size` bytes with 52-byte records of `names` at `at`
const body = (size, at, names) => {
  const b = new Uint8Array(size);
  names.forEach((s, i) => b.set(new TextEncoder().encode(s), at + i * NAME_RECORD));
  return b;
};
const TABLE = ['MODE_DRIVE', 'MODE_AE', 'MODE_EXPREV', 'MODE_MOVIE', 'MODE_LABEL_PLAT_END'];

// The older bodies' 72-byte form (docs/hle-gaps/4.6.md 4.6.23): a body with a header at `h` ({u32 a count, u32 0x20,
// u32 values' count, u32 their offset, u32 ids' count, u32 their offset}), records {u16 id, u16 kind, name in 52, u32
// its values' offset, u32 their count, 0, 0}, the value table (56-byte {i32 value, name}) and the id table ({u16 id,
// u16 flag}, flag 1 at each record's id, 0 at `unnamed`)
const REC72 = [
  [0, 1, 'MODE_DRIVE', [0, 1, 2, 3, 4, 5]], [1, 1, 'MODE_AE', [0, 1, 2, 3, 4]], [5, 1, 'MODE_AUTOBKT', [0, 1, 2, 3, 4, 5, 6]],
  [6, 1, 'MODE_ISO', [1194, 0, 1, 768, 853]], [9, 2, 'MODE_DPI_VALUE', []], [24, 1, 'MODE_EXPOSE', [3, 4, 5, 6]], [3000, 2, 'EXPOSE_TV', []],
  [15130, 1, 'MODE_ACCESSORIES', [0, 1, 7]],
];
const body72 = (recs = REC72, { h = 0x3e0, unnamed = [2, 3, 4, 7, 8], size = 0x2000 } = {}) => {
  const b = new Uint8Array(size), dv = new DataView(b.buffer), enc = new TextEncoder();
  const nv = recs.reduce((n, r) => n + r[3].length, 0), valoff = 0x20 + 72 * (recs.length + 1) + 0x20, ids = [...recs.map((r) => [r[0], 1]), ...unnamed.map((i) => [i, 0])];
  const idoff = valoff + 56 * nv + 0x40;
  [recs.length + 3, 0x20, nv, valoff, ids.length + 2, idoff].forEach((v, k) => dv.setUint32(h + 4 * k, v, true));
  let v = 0;
  recs.forEach(([id, kind, name, values], i) => {
    const p = h + 0x20 + 72 * i;
    dv.setUint16(p, id, true); dv.setUint16(p + 2, kind, true); b.set(enc.encode(name), p + 4);
    dv.setUint32(p + 56, values.length ? 56 * v : 0, true); dv.setUint32(p + 60, values.length, true);
    for (const x of values) { dv.setInt32(h + valoff + 56 * v, x, true); b.set(enc.encode(`${name}_${x < 0 ? 'M' : ''}${Math.abs(x)}`), h + valoff + 56 * v + 4); v++; }
  });
  ids.forEach(([id, f], k) => { dv.setUint16(h + idoff + 4 * k, id, true); dv.setUint16(h + idoff + 4 * k + 2, f, true); });
  return b;
};
// the allowed lists a descriptor DB gives (descriptorLists' result) for the records' ids, shifted by `d`
const allowedFor = (recs, d = 0) => new Map(recs.filter((r) => r[3].length).map((r) => [r[0] + d, r[3].map((x) => x & 0xffff)]));

function units72({ ok }) {
  const h = 0x3e0, b = body72();
  const tb = nameTable(b);
  ok(JSON.stringify(tb) === JSON.stringify({ offset: h + 0x20, count: REC72.length, record: NAME_RECORD_72 }), `72-byte form: nameTable ${JSON.stringify(tb)}`);
  const e0 = thrown(() => readNames(b, tb));
  ok(e0 instanceof SettingNameError && /its ids are taken only checked against the body's descriptor DB/.test(e0.message), `72-byte form: readNames without the descriptor lists refused: ${e0?.message}`);
  // the six value lists all at their id: ids 0, 1 and 5 have four of them at or above, 6 on fewer and are not taken
  const names = readNames(b, tb, { allowed: allowedFor(REC72) });
  ok(names.length === 15131 && names[0] === 'MODE_DRIVE' && names[1] === 'MODE_AE' && names[5] === 'MODE_AUTOBKT' && names[2] === null && names[6] === null && names[15130] === null && names.filter((x) => x !== null).length === 3,
    `72-byte form: readNames by the record's id, null between and where checkIds72 takes no id: ${names.length} ${names[0]} ${names[5]} ${names[2]} ${names[6]} ${names.filter((x) => x !== null).length}`);
  const full = new Array(15131).fill(null);
  for (const [id, , name] of REC72) full[id] = name;
  const n = new SettingNames(full, { model: 'EX', unchecked: new Map([['MODE_RESET_TYPE', 10003]]) });
  const gap = thrown(() => n.id('MODE_NOPE')), un = thrown(() => n.id('MODE_RESET_TYPE'));
  ok(n.id('MODE_ISO') === 6 && n.name(2) === null && n.name(24) === 'MODE_EXPOSE' && JSON.stringify(n.resolve('MODE_ACCESSORIES')) === '{"id":15130,"name":"MODE_ACCESSORIES"}' && JSON.stringify(n.resolve('2')) === '{"id":2,"name":null}'
    && gap instanceof SettingNameError && /\(its table: 8 names, ids 0\.\.15130 with gaps\)/.test(gap.message), `72-byte form: SettingNames over a sparse table: ${gap?.message}`);
  ok(un instanceof SettingNameError && /EX's 72-byte table names MODE_RESET_TYPE at id 10003, which its descriptor DB does not confirm there \(checkIds72\): not taken/.test(un.message), `72-byte form: a name checkIds72 did not take refused with its id: ${un?.message}`);
  // the ids checked against the descriptor DB: lists a step off (the negative control: E132's and E137's tables)
  for (const d of [1, -1]) {
    const e = thrown(() => readNames(b, tb, { allowed: allowedFor(REC72, d) }));
    ok(e instanceof SettingNameError && /the body's descriptor DB confirms none of its 8 records' ids; their ids are not the store's/.test(e.message), `72-byte form: descriptor lists at the id ${d > 0 ? 'plus' : 'less'} one refused: ${e?.message}`);
  }
  // a list equal at its id and a step off: no refusal, and no evidence, so no id taken (the negative control of the
  // window: a tie takes nothing)
  let tie;
  ok(thrown(() => { tie = checkIds72([{ id: 0, kind: 1, name: 'MODE_DRIVE', values: [0, 1] }], new Map([[0, [0, 1]], [1, [0, 1]]])); }) === null && tie.size === 0, `checkIds72: a tie at the next id no refusal and no id taken: ${tie && [...tie]}`);
  // the window: 0..9 at their id but 5 (a step off), 10..13 a step off, 14..19 in no list (no evidence), 20..23 at
  // their id, 24 kind 2, 40 in no list. Taken: 0..7 (5 among four for at or below and above); not 8 and 9 (two
  // against among the four above), 10..21 (evidence against at or below), 22 and 23 (fewer than four above), 24, 40
  const L = (i) => [i, i + 100], al = new Map(), wr = [];
  for (let i = 0; i < 10; i++) { wr.push({ id: i, kind: 1, name: `M${i}`, values: i === 5 ? L(6) : L(i) }); al.set(i, L(i)); }
  for (let i = 10; i < 14; i++) { wr.push({ id: i, kind: 1, name: `M${i}`, values: L(i) }); al.set(i + 1, L(i)); }
  for (let i = 14; i < 20; i++) wr.push({ id: i, kind: 1, name: `M${i}`, values: [i + 500, i + 600] });
  for (let i = 20; i < 24; i++) { wr.push({ id: i, kind: 1, name: `M${i}`, values: L(i) }); al.set(i, L(i)); }
  wr.push({ id: 24, kind: 2, name: 'M24', values: [] }, { id: 40, kind: 1, name: 'M40', values: [900, 901] });
  const win = [...checkIds72(wr, al)];
  ok(JSON.stringify(win) === '[0,1,2,3,4,5,6,7]', `checkIds72: the ids taken by the evidence around them: ${JSON.stringify(win)}`);
  // the default table: records 0..19 of distinct lists, the DB with 0..7 and 12..19 at their ids, 8 and 9 a step off
  // and nothing on 10 and 11. The DB alone leaves 6..13; the defaults of 10 and 11 at their ids add 12 and 13 (9 against,
  // three for), and 17..19 stay past the DB's last id. The controls: defaults a step off, and defaults of 1, add none
  const dr = Array.from({ length: 20 }, (_, i) => ({ id: i, kind: 1, name: `M${i}`, values: [10 * i + 10, 10 * i + 11] })), da = new Map();
  for (const r of dr) if (r.id < 8 || r.id > 11) da.set(r.id, r.values);
  da.set(9, dr[8].values); da.set(10, dr[9].values);
  const dflt = (d) => (id) => (id >= 0 && id < 20 ? 10 * (id - d) + 10 : null), took = (f) => [...checkIds72(dr, da, f)].sort((x, y) => x - y).join(' ');
  ok(took(null) === '0 1 2 3 4 5 14 15 16', `checkIds72 by the DB alone: ${took(null)}`);
  ok(took(dflt(0)) === '0 1 2 3 4 5 12 13 14 15 16', `checkIds72: the defaults fill a hole: ${took(dflt(0))}`);
  ok(took(dflt(1)) === took(null) && took(() => 1) === took(null), `checkIds72: defaults a step off, or 1, fill none: ${took(dflt(1))} | ${took(() => 1)}`);
  const di = new Uint8Array(16); new DataView(di.buffer).setUint32(8, 85, true);
  const dv = defaultValues(di, 0x1000, 0x1004);
  ok(dv(1) === 85 && dv(0) === 0 && dv(3) === null && dv(-1) === null, `defaultValues: ${[dv(1), dv(0), dv(3), dv(-1)]}`);
  // the form's refusals
  const r72 = (what, blk, re) => { const e = thrown(() => nameTable(blk)); ok(e instanceof SettingNameError && re.test(e.message), `72-byte form refused, ${what}: ${e?.message ?? 'taken'}`); };
  r72('ids not rising', body72([REC72[0], [9, 1, 'MODE_AE', [0, 1]], [5, 1, 'MODE_ISO', [0, 2]]]), /record 2 \(MODE_ISO\) has id 5, not above 9/);
  r72('a kind over 2', body72([REC72[0], [1, 3, 'MODE_AE', [0, 1]]]), /record 1 \(MODE_AE\) has kind 3, not 0\.\.2/);
  const flags = body72(); new DataView(flags.buffer).setUint16(h + new DataView(flags.buffer).getUint32(h + 20, true) + 2, 0, true);
  r72('the id table not the records\' ids', flags, /its id table flags 7 ids, not the 8 records' ids/);
  const tail = body72(); tail[h + 0x20 + 72 * (REC72.length + 1) + 5] = 1;
  r72('a byte after the last record', tail, /record 8 is empty but the byte at .* is not zero/);
  const words = body72(); words[h + 0x20 + 72 * 1 + 64] = 1;
  r72('a record\'s last words not 0', words, /record 1 \(MODE_AE\): its last two words are not 0/);
  const both = body72(REC72, { size: 0x3000 }); both.set(body(0x3000, 0x2400, TABLE).subarray(0x2400, 0x2400 + 5 * 52), 0x2400);
  r72('both forms', both, /a table of 52-byte names at 0x2400 and one of 72-byte records at 0x400; want one/);
  // descriptorLists: {u16 id, u16 key, u32 *allowed, u32 *values, u16 bytes, u16 element size, u8, u8 type}, the first
  // record per id, groups and other element sizes null, the end at a record whose pointers are not in the image
  const base = 0x60021020, img = new Uint8Array(0x400), iv = new DataView(img.buffer);
  const rec = (i, id, key, data, bytes, elem, type) => { const a = 0x100 + 20 * i; iv.setUint16(a, id, true); iv.setUint16(a + 2, key, true); iv.setUint32(a + 4, data, true); iv.setUint16(a + 12, bytes, true); iv.setUint16(a + 14, elem, true); img[a + 17] = type; };
  img.set([0, 1, 2], 0x300); iv.setUint16(0x310, 1194, true); iv.setUint16(0x312, 768, true);
  rec(0, 0, 0, base + 0x300, 3, 1, 1); rec(1, 6, 85, base + 0x310, 4, 2, 2); rec(2, 6, 128, base + 0x300, 2, 1, 2); rec(3, 140, 0, base + 0x300, 128, 64, 6); rec(4, 7, 0, 0x1000, 2, 1, 1); rec(5, 8, 0, base + 0x300, 2, 1, 1);
  const dl = descriptorLists(img, base, base + 0x100);
  ok(JSON.stringify([...dl]) === '[[0,[0,1,2]],[6,[1194,768]],[140,null]]', `descriptorLists: ${JSON.stringify([...dl])}`);
  ok(thrown(() => descriptorLists(img, base, base + 0x500)) instanceof SettingNameError, 'descriptorLists: a DB outside the image refused');
}

// The value names: the 52-byte form's by an index in the main code block, the 72-byte form's by its records
function unitsValues({ ok }) {
  const enc = new TextEncoder(), N = 70, names = Array.from({ length: N }, (_, i) => (i === 0 ? 'MODE_DRIVE' : i === N - 1 ? 'MODE_LABEL_PLAT_END' : `MODE_N${i}`));
  const b = body(0x4000, 0x100, names), bv = new DataView(b.buffer), V = 0x100 + N * NAME_RECORD + 0x40;
  // id 0: 0 OFF, 1 ON; id 2 (its values from the fourth record): -7 M7, 3 THREE, 3 again; the others none
  [[0, 'MODE_OFF'], [1, 'MODE_ON'], [5, 'MODE_UNUSED'], [-7, 'MODE_M7'], [3, 'MODE_THREE'], [3, 'MODE_THREE_AGAIN']].forEach(([v, s], k) => { bv.setInt32(V + 56 * k, v, true); b.set(enc.encode(s), V + 56 * k + 4); });
  const main = ({ at = 0x200, img = new Uint8Array(0x2000), fall = false, end = 3, table = false, type = 2 } = {}) => {
    const iv = new DataView(img.buffer);
    for (let i = 0; i < N; i++) {
      iv.setUint16(at - 2 * N + 2 * i, fall && i === 5 ? 1 : i, true);
      iv.setUint8(at + 16 * i, i === 1 ? 1 : 0); iv.setUint32(at + 16 * i + 4, 52 * i, true);
      iv.setUint32(at + 16 * i + 8, i === 2 ? 56 * 3 : 0, true); iv.setUint32(at + 16 * i + 12, i === 0 ? 2 : i === 2 ? end : 0, true);
    }
    iv.setUint32(at + 16 * N, 0xffffffff, true);
    // the descriptor DB at 0x1c00: id 2 with a value table (its allowed -7, 3 answered as 200 and 400); no more
    iv.setUint16(0x1c00, 2, true); iv.setUint32(0x1c04, 0x60021020 + 0x1c40, true); iv.setUint32(0x1c08, table ? 0x60021020 + 0x1c50 : 0, true);
    iv.setUint16(0x1c0c, 4, true); iv.setUint16(0x1c0e, 2, true); iv.setUint8(0x1c11, type);
    iv.setUint16(0x1c40, 0xfff9, true); iv.setUint16(0x1c42, 3, true); iv.setUint32(0x1c50, 200, true); iv.setUint32(0x1c54, 400, true);
    return { image: img, base: 0x60021020, descriptors: 0x60021020 + 0x1c00 };
  };
  const x = valueIndex(main().image), n = bodyNames(b, main(), { model: 'EX', source: 'X.BIN' });
  ok(x.at === 0x200 && x.recs.length === N && x.ids[2] === 2 && n.valuesError === null, `valueIndex: ${JSON.stringify([x.at, x.recs.length])} ${n.valuesError}`);
  ok(n.valueName(0, 1) === 'MODE_ON' && n.valueName(2, -7) === 'MODE_M7' && n.valueName(2, 0xfff9) === 'MODE_M7' && n.valueName(2, 3) === 'MODE_THREE', `value names: ${[n.valueName(0, 1), n.valueName(2, -7), n.valueName(2, 0xfff9), n.valueName(2, 3)]}`);
  ok(n.valueName(0, 5) === null && n.valueName(1, 0) === null && n.valueName(3, 0) === null && n.valueName(999, 0) === null, 'no name: a value another setting has, a number (type 1), a setting with none, an id past the table');
  const tb = bodyNames(b, main({ table: true })), gr = bodyNames(b, main({ type: 6 }));
  ok(tb.valueName(2, 200) === 'MODE_M7' && tb.valueName(2, 400) === 'MODE_THREE' && tb.valueName(2, 3) === null && tb.valueName(0, 1) === 'MODE_ON', `a descriptor's value table: the getter's 200 names the property's -7, 3 no name: ${[tb.valueName(2, 200), tb.valueName(2, 400), tb.valueName(2, 3)]}`);
  ok(gr.valueName(2, 3) === null && gr.valueName(0, 1) === 'MODE_ON', `a group's value (a record's index) has no name: ${gr.valueName(2, 3)}`);
  // (with a main block that holds no index a name stands only where the body's tables confirm its id, here nowhere)
  const without = (what, m, re, named = true) => {
    const w = bodyNames(b, m, { model: 'EX', source: 'X.BIN' }), no = thrown(() => w.id('MODE_N2'));
    ok((named ? w.name(2) === 'MODE_N2' : w.count === 0 && /EX's setting id of MODE_N2 is not known: the body holds no list of setting ids/.test(no?.message)) && w.valueName(0, 1) === null && re.test(w.valuesError), `names without value names, ${what}: ${w.valuesError}, ${no?.message}`);
  };
  without('no main block', null, /was not given/);
  without('no index', { ...main({ fall: true }), image: main().image.fill(0, 0, 0x1c00) }, /^no index of the setting names' values/, false);
  without('two indexes', main({ at: 0x1000, img: main().image }), /^2 indexes .* at offsets 0x200, 0x1000; want one/, false);
  without('ids that fall', main({ fall: true }), /^no index/, false);
  without('an index past the value table', main({ end: 4 }), /holds 6 records, the main code block's index gives 7/);
  // the ids by the index's list (placeNames): records 0..5 at their index, 8 at id 8, 10 at id 9 (the table holds one
  // name more than the store there), 20 and 24 at 3000 and 3004, 69 (MODE_LABEL_PLAT_END) not listed, 70 (EXPOSE_TV,
  // past the table) at 4000; the control: the names by record, without an index, are at other ids
  const E = body(0x4000, 0x100, [...names, 'EXPOSE_TV']), px = { ids: [0, 1, 2, 3, 4, 5, 8, 9, 3000, 3004, 4000], recs: [0, 1, 2, 3, 4, 5, 8, 10, 20, 24, 70].map((k) => ({ name: 52 * k })) };
  const pn = placeNames(E, { offset: 0x100 }, names, px), sn = new SettingNames(pn.names, { model: 'EX', unplaced: pn.unplaced }), no9 = thrown(() => sn.id('MODE_N9')), no30 = thrown(() => sn.id('MODE_N30'));
  ok(sn.id('MODE_N6') === 6 && sn.id('MODE_N7') === 7 && sn.id('MODE_N10') === 9 && sn.name(9) === 'MODE_N10' && sn.id('MODE_N22') === 3002 && sn.id('EXPOSE_TV') === 4000 && sn.name(20) === null && pn.unplaced.size === 69 - 24 + 1 + 9,
    `placeNames: ${JSON.stringify([sn.id('MODE_N6'), sn.name(9), sn.id('MODE_N22'), sn.id('EXPOSE_TV'), sn.name(20), pn.unplaced.size])}`);
  ok(no9 instanceof SettingNameError && /EX's setting id of MODE_N9 is not known: its record 9 .* goes from 8 \(record 8\) to 9 \(record 10\) there/.test(no9.message) && no30 instanceof SettingNameError && /from 3004 \(record 24\) to 4000 \(record 70\)/.test(no30.message) && names.indexOf('MODE_N10') === 10,
    `placeNames: a name between ids that part refused: ${no9?.message} | ${no30?.message}`);
  const cut = thrown(() => placeNames(b, { offset: 0x100 }, names, { ids: [0, 1], recs: [{ name: 0 }, { name: 52 * (N + 1) }] }));
  ok(cut instanceof SettingNameError && /gives setting 1 the name record 71, which is not a name/.test(cut.message), `placeNames: an index past the names refused: ${cut?.message}`);
  const end = placeNames(E, { offset: 0x100 }, names, { ids: [0, 1], recs: [{ name: 0 }, { name: 52 }] });
  ok(end.unplaced.size === N - 2 && /ends at 1 \(record 1\)/.test(end.unplaced.get('MODE_N2')), `placeNames: names after the list's end not placed: ${end.unplaced.get('MODE_N2')}`);
  // the 72-byte form: the records' own lists, but not where the descriptor allows mostly other values
  const b7 = body72(), im = new Uint8Array(0x1000), dv = new DataView(im.buffer), base = 0x1000;
  let at = 0x800;
  REC72.filter((r) => r[3].length).forEach(([id, , , vals], i) => {
    // MODE_AE (1): the DB's list has two of the record's five values and three others
    const l = id === 1 ? [0, 1, 7, 8, 9] : vals, o = 0x100 + 20 * i;
    dv.setUint16(o, id, true); dv.setUint32(o + 4, base + at, true); dv.setUint16(o + 12, 2 * l.length, true); dv.setUint16(o + 14, 2, true); im[o + 17] = 1;
    l.forEach((v) => { dv.setUint16(at, v & 0xffff, true); at += 2; });
  });
  const o7 = bodyNames(b7, { image: im, base, descriptors: base + 0x100, defaults: base + 0xc00 }, { model: 'EX', source: 'X.BIN' });
  ok(o7.name(0) === 'MODE_DRIVE' && o7.valueName(0, 5) === 'MODE_DRIVE_5' && o7.valueName(0, 6) === null && o7.name(1) === 'MODE_AE' && o7.valueName(1, 0) === null && o7.valueName(6, 0) === null,
    `72-byte value names: ${[o7.name(0), o7.valueName(0, 5), o7.name(1), o7.valueName(1, 0), o7.valueName(6, 0)]}`);
}

// The ids of a 52-byte table with no index, by the body's own tables (checkedNames): 60 names, MODE_N1..50 with a list
// of their own each in the value table, the descriptor DB's at their index to 30 and five ids up past it; the values
// that name a setting give 5 and 28 at their index, 40 and 48 five up; the loader's language id 100 at record 57
function unitsChecked({ ok }) {
  const N = 60, names = Array.from({ length: N }, (_, i) => ({ 0: 'MODE_DRIVE', 57: 'MODE_LANGUAGE', 59: 'MODE_LABEL_PLAT_END' })[i] ?? `MODE_N${i}`);
  const lists = Array.from({ length: 50 }, (_, i) => [i + 1, [2, 60 + i]]), OWN = [[5, 'MODE_N5'], [28, 'MODE_N28'], [45, 'MODE_N40'], [53, 'MODE_N48']];
  const block = (own = OWN) => {
    const b = body(0x4000, 0x100, names), dv = new DataView(b.buffer), V = 0x100 + N * NAME_RECORD + 0x40;
    [[0, 'MODE_OFF'], ...lists.flatMap(([i, l]) => l.map((v) => [v, `MODE_N${i}_V${v}`])), ...own].forEach(([v, s], k) => { dv.setInt32(V + 56 * k, v, true); b.set(new TextEncoder().encode(s), V + 56 * k + 4); });
    return b;
  };
  const allowed = new Map(lists.map(([i, l]) => [i > 30 ? i + 5 : i, l]));
  const run = (own, { language = 100, db = allowed } = {}) => { const r = checkedNames(block(own), { offset: 0x100 }, names, { allowed: db, language }); return new SettingNames(r.names, { model: 'EX', unplaced: r.unplaced }); };
  const n = run(), id = (x, s) => { try { return x.id(s); } catch (e) { if (!(e instanceof SettingNameError)) throw e; return e.message; } };
  ok(n.count === 29 + 9 + 1 && n.unplaced.size === N - 39 && [0, 5, 28].every((k) => n.id(names[k]) === k) && n.id('MODE_N40') === 45 && n.id('MODE_N44') === 49 && n.id('MODE_LANGUAGE') === 100 && n.name(44) === null && n.name(57) === null,
    `checkedNames: ${JSON.stringify([n.count, n.unplaced.size, id(n, 'MODE_N44'), id(n, 'MODE_LANGUAGE')])}`);
  ok(/EX's setting id of MODE_N33 is not known: .* do not confirm one for record 33 \(known around it: record 28 at 28, record 40 at 45\)/.test(id(n, 'MODE_N33')) && /record 58 \(known around it: record 57 at 100\)/.test(id(n, 'MODE_N58')),
    `checkedNames: a name where the ids part, and one past the last known, refused: ${id(n, 'MODE_N33')} | ${id(n, 'MODE_N58')}`);
  // the controls: the rule off (no main block), the language at its record; no value that names a setting, only the DB's
  // window (to 27: four above); nothing but the language where the DB says nothing either
  const off = bodyNames(block(), null, { model: 'EX' }), db = run([]), bare = run([], { db: new Map([[0, null]]) });
  ok(off.id('MODE_LANGUAGE') === 57 && off.id('MODE_N44') === 44, `the rule off: names at their index, ${[off.id('MODE_LANGUAGE'), off.id('MODE_N44')]}`);
  ok(db.count === 28 + 1 && db.id('MODE_N27') === 27 && /not known/.test(id(db, 'MODE_N28')) && bare.count === 1 && bare.id('MODE_LANGUAGE') === 100, `checkedNames by the DB alone, and by neither: ${db.count}, ${bare.count}`);
  const nolang = run(OWN, { language: null });
  ok(/not known/.test(id(nolang, 'MODE_LANGUAGE')), `checkedNames without the loader's id: MODE_LANGUAGE refused: ${id(nolang, 'MODE_LANGUAGE')}`);
  const twice = run([...OWN, [6, 'MODE_N5']]), fall = thrown(() => run([[28, 'MODE_N28'], [20, 'MODE_N40']])), apart = thrown(() => run([[25, 'MODE_N20']]));
  ok(twice.id('MODE_N5') === 5 && twice.count === 39, `a setting two values number: not a witness, the DB's stands: ${twice.count}`);
  ok(fall instanceof SettingNameError && /record 40 \(MODE_N40\) has id 20, not above record 28's 28/.test(fall.message), `ids that fall refused: ${fall?.message}`);
  ok(apart instanceof SettingNameError && /record 20 \(MODE_N20\) stands at id 25 by the value table's own ids and at 20 by the descriptor DB/.test(apart.message), `the two witnesses apart refused: ${apart?.message}`);
}

// The names the body's own tables confirm (checkedNames; the user's firmware, no session): on E130 and E133 the count,
// MODE_LANGUAGE at the loader's 1709 and not at its record 1616 (the control: the rule off), MODE_INFO_NULL 2000, the
// names where the ids part refused; on the seven bodies whose main block lists the ids, the rule against that list
export async function setnamesChecked() {
  const t = tester(), { ok } = t;
  const { block2, mainBlock, settingNames } = await import('../host/setnames.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS, FACTS } = await import('../src/fw/ports.mjs');
  const { DESCRIPTORS_E143, DEFAULTS_E143 } = await import('../src/fw/setnames.mjs');
  for (const code of ['E130', 'E133']) {
    const block = block2(code), n = settingNames(code, { block }), off = bodyNames(block.body, null), last = n.names.length - 1, no = ['MODE_AF', 'MODE_CONTROL_PC', 'MODE_VIDEO_TYPE', 'MODE_LABEL_PLAT_END'].map((s) => thrown(() => n.id(s)));
    ok(n.count === 1446 && n.unplaced.size === 230 && last === 2000 && n.name(1443) === 'MODE_SP_HDR_TYPE_HDR' && n.name(1444) === null && n.id('MODE_EXPOSE') === 24 && n.id('MODE_SLEEP') === 32 && n.id('MODE_INFO_NULL') === 2000,
      `${code}: ${n.count} names to ${last}, ${n.unplaced.size} refused; 1443 ${n.name(1443)}, 1444 ${n.name(1444)}`);
    ok(n.id('MODE_LANGUAGE') === 1709 && FACTS[code].text.lang_setting === 1709 && n.name(1616) === null && off.id('MODE_LANGUAGE') === 1616, `${code}: MODE_LANGUAGE ${n.id('MODE_LANGUAGE')}, the loader's ${FACTS[code].text.lang_setting}; the rule off ${off.id('MODE_LANGUAGE')}`);
    ok(no.every((e) => e instanceof SettingNameError && /is not known: the body holds no list of setting ids/.test(e.message)), `${code}: names past the evidence refused: ${no.map((e) => e?.message ?? 'taken').join(' | ')}`);
  }
  for (const code of ['E134', 'E139', 'E143', 'E144', 'E146', 'E147', 'E148']) {
    const block = block2(code), b = block.body, tb = nameTable(b), list = readNames(b, tb), img = mainBlock(code), base = MODELS[code].image_base, at = (a) => (code === 'E143' ? a : PORTS[code][a]);
    const r = checkedNames(b, tb, list, { allowed: descriptorLists(img, base, at(DESCRIPTORS_E143)), defaults: defaultValues(img, base, at(DEFAULTS_E143)), language: FACTS[code]?.text?.lang_setting ?? 3009 });
    const want = settingNames(code, { block }), both = [...r.names.keys()].filter((i) => r.names[i] !== null && !want.unplaced.has(r.names[i])), wrong = both.filter((i) => want.name(i) !== r.names[i]);
    ok(both.length > 1600 && !wrong.length, `${code}: of ${both.length} names the rule gives an id, at another than the firmware's list: ${wrong.slice(0, 5).map((i) => `${r.names[i]} ${i}`).join(', ') || 'none'}`);
  }
  return t;
}

export function setnamesUnits() {
  const t = tester(), { ok } = t;
  const b = body(4096, 0x3f0, [...TABLE, 'COUNT_STB_LIGHT', 'DAMAGE_INFO']);
  ok(recordAt(b, 0x3f0) === 'MODE_DRIVE' && recordAt(b, 0x3f0 + 52) === 'MODE_AE' && recordAt(b, 0) === null && recordAt(b, 0x3f1) === null, 'recordAt: a record, an empty one, one off its start');
  const tb = nameTable(b);
  ok(tb.offset === 0x3f0 && tb.count === 5, `nameTable: ${JSON.stringify(tb)}`);
  ok(JSON.stringify(readNames(b, tb)) === JSON.stringify(TABLE), `readNames: ${JSON.stringify(readNames(b, tb))}`);
  // found by its form wherever it lies
  ok(nameTable(body(4096, 0x804, TABLE)).offset === 0x804, 'found at another offset');
  // refusals
  const refused = (what, blk, re) => { const e = thrown(() => nameTable(blk)); ok(e instanceof SettingNameError && re.test(e.message), `refused, ${what}: ${e?.message ?? 'taken'}`); };
  refused('no table', new Uint8Array(4096), /no table of 52-byte names from MODE_DRIVE/);
  const two = body(8192, 0x100, TABLE); two.set(body(8192, 0x1000, TABLE).subarray(0x1000, 0x1000 + 5 * 52), 0x1000);
  refused('two tables', two, /2 tables of 52-byte names from MODE_DRIVE, at 0x100, 0x1000; want one/);
  refused('a run that ends elsewhere', body(4096, 0x100, ['MODE_DRIVE', 'MODE_AE', 'MODE_X']), /ends at its record 2, MODE_X, not MODE_LABEL_PLAT_END/);
  // 72-byte-looking records with no table header before them: MODE_DRIVE with no 52-byte MODE_ record after it
  const old = new Uint8Array(4096);
  old.set(new TextEncoder().encode('MODE_DRIVE'), 0x404); old.set([0x38, 0x3b, 1, 0, 6], 0x434); old.set(new TextEncoder().encode('MODE_AE'), 0x44c);
  refused('72-byte records without their header', old, /no table/);
  units72(t);
  unitsValues(t);
  unitsChecked(t);
  const pad = body(4096, 0x100, TABLE); pad[0x100 + 52 + 40] = 1;
  ok(recordAt(pad, 0x100 + 52) === null, 'a record whose padding is not NUL is no name');
  ok(recordAt(body(64, 0, ['Mode_x']), 0) === null && recordAt(body(64, 0, ['X'.repeat(52)]), 0) === null, 'lower case, and 52 characters with no NUL, are no name');
  // SettingNames
  const n = new SettingNames(['MODE_DRIVE', 'MODE_AE', 'MODE_LONG_NAME_CUT', 'MODE_LONG_NAME_CUT', 'MODE_LABEL_PLAT_END'], { model: 'EX' });
  ok(n.count === 5 && n.name(1) === 'MODE_AE' && n.name(5) === null && n.name(-1) === null && n.id('MODE_AE') === 1, 'name(id), id(name), past the table');
  ok(JSON.stringify(n.resolve('MODE_AE')) === '{"id":1,"name":"MODE_AE"}' && JSON.stringify(n.resolve('1')) === '{"id":1,"name":"MODE_AE"}'
    && JSON.stringify(n.resolve('0x4')) === '{"id":4,"name":"MODE_LABEL_PLAT_END"}' && JSON.stringify(n.resolve('4000')) === '{"id":4000,"name":null}', 'resolve: a name, an id, a hex id, an id past the table');
  const u = thrown(() => n.resolve('MODE_NOPE')), d = thrown(() => n.id('MODE_LONG_NAME_CUT')), big = thrown(() => n.resolve('70000'));
  ok(u instanceof SettingNameError && /EX has no setting named MODE_NOPE \(its table: 5 names, ids 0\.\.4\)/.test(u.message), `an unknown name refused: ${u?.message}`);
  ok(d instanceof SettingNameError && /names MODE_LONG_NAME_CUT more than once/.test(d.message), `a name given twice refused: ${d?.message}`);
  ok(big instanceof SettingNameError, 'an id over 16 bits refused');
  return t;
}

// The process's model through the scripted session's module (host/session.mjs) and bin/session.mjs
export async function setnamesSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession, TokenError } = await import('../host/session.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const names = settingNames(MODEL);
  // E122: the 72-byte form, its ids sparse (docs/hle-gaps/4.6.md 4.6.23); MODE_MOVIE is not among its names
  const OLD = MODEL === 'E122', [NAME, ID, VALUE] = OLD ? ['MODE_EXPOSE', 24, 3] : ['MODE_MOVIE', 44, 0];
  const FAMILY = { E143: 'MODE_COLORTONE_DIAL_NEUTRAL', E146: 'MODE_COLORTONE_DIAL_NEUTRAL', E147: 'MODE_COLORTONE_DIAL', E122: 'MODE_TONE_CONTROL_LOW_GENERAL' };
  ok(names.name(ID) === NAME && names.name(897) === FAMILY[MODEL], `${MODEL}: ${ID} ${names.name(ID)}, 897 ${names.name(897)}`);
  if (OLD) {
    const acc = thrown(() => names.id('MODE_ACCESSORIES')), named = [...names.names.keys()].filter((i) => names.names[i] !== null);
    ok(names.name(2) === null && names.name(6) === 'MODE_ISO' && named.length === 770 && named.at(-1) === 1109 && names.name(15130) === null && names.name(3000) === null
      && acc instanceof SettingNameError && /names MODE_ACCESSORIES at id 15130, which its descriptor DB does not confirm there/.test(acc.message),
      `E122: 2 ${names.name(2)}, 6 ${names.name(6)}, ${named.length} names to ${named.at(-1)}, MODE_ACCESSORIES ${acc?.message}`);
  }
  const s = await openSession({ model: MODEL });
  try {
    const rec = (tok) => s.step(tok);
    const a = rec(`setting:${NAME}`), b = rec(`setting:${ID}`), g = rec(`GET:${ID}`);
    ok(a.ok && b.ok && JSON.stringify(a.setting) === JSON.stringify(b.setting) && a.setting.id === ID && a.setting.name === NAME && a.setting.value === VALUE,
      `${MODEL}: setting:${NAME} and setting:${ID}: ${JSON.stringify(a.setting)} ${JSON.stringify(b.setting)}`);
    ok(g.ok && g.setting?.value === a.setting?.value && g.setting?.name === NAME, `${MODEL}: GET:${ID} names its setting and reads the same: ${JSON.stringify(g.setting)}`);
    const f = rec('setting:897');
    ok(f.ok && f.setting?.name === FAMILY[MODEL], `${MODEL}: setting:897 ${JSON.stringify(f.setting)}`);
    if (OLD) {
      // an id between the records reads with no name; MODE_ACCESSORIES's record id 15130 (no descriptor-DB evidence
      // there) reads by id with no name and is refused by name
      const hole = rec('setting:2'), acc2 = rec('GET:15130'), acc = thrown(() => s.step('setting:MODE_ACCESSORIES'));
      ok(hole.ok && hole.setting?.name === null && Number.isInteger(hole.setting?.value), `E122: setting:2 ${JSON.stringify(hole.setting)}`);
      ok(acc2.ok && acc2.setting?.id === 15130 && acc2.setting?.name === null && Number.isInteger(acc2.setting?.value) && acc instanceof TokenError && /does not confirm there/.test(acc.message),
        `E122: GET:15130 ${JSON.stringify(acc2.setting)}, setting:MODE_ACCESSORIES ${acc?.message}`);
    }
    const x = rec('setting:MODE_EXPOSE'), xg = rec('GET:24');
    ok(x.setting?.value === 3 && x.setting?.hex === '0x00000003' && x.setting?.value_name === 'MODE_EXPOSE_PROGRAM' && xg.setting?.value === 3 && xg.setting?.value_name === 'MODE_EXPOSE_PROGRAM',
      `${MODEL}: MODE_EXPOSE's value by its name: ${JSON.stringify(x.setting)} ${JSON.stringify(xg.setting)}`);
    const e = rec('expect:setting:MODE_EXPOSE=3');
    ok(e.ok && e.setting?.id === 24 && e.setting?.value === 3 && e.setting?.value_name === 'MODE_EXPOSE_PROGRAM', `${MODEL}: expect:setting:MODE_EXPOSE=3 at P: ${JSON.stringify(e)}`);
    const set = rec('SET:MODE_SLEEP=60'), back = rec('setting:32');
    ok(set.ok && set.setting?.id === 32 && set.setting?.value === 60 && set.setting?.value_name === 'MODE_SLEEP_1' && back.setting?.value_name === 'MODE_SLEEP_1' && back.setting?.value === 60 && back.setting?.name === 'MODE_SLEEP', `${MODEL}: SET:MODE_SLEEP=60 read back: ${JSON.stringify(set.setting)} ${JSON.stringify(back.setting)}`);
    const past = rec('setting:3265');
    ok(past.ok && past.setting?.name === null && past.setting?.value_name === null && Number.isInteger(past.setting?.value), `${MODEL}: an id with no name: ${JSON.stringify(past.setting)}`);
    if (!OLD) {
      // past the first id range the ids are the firmware's own list's (docs/hle-gaps/4.6.md 4.6.24)
      const ev = rec('setting:4000'), id = names.id('MODE_ANTI_SHAKE_ORIGINALLY'), as = rec('setting:MODE_ANTI_SHAKE_ORIGINALLY'), st = rec('SET:MODE_RESET_TYPE=1'), sb = rec('GET:10003'), lang = thrown(() => s.step('setting:MODE_LANGUAGE'));
      ok(ev.ok && ev.setting?.name === 'EXPOSE_TV' && id === (MODEL === 'E147' ? 3028 : 3026) && as.setting?.id === id && st.ok && st.setting?.id === 10003 && sb.setting?.value === 1 && sb.setting?.name === 'MODE_RESET_TYPE'
        && lang instanceof TokenError && /setting id of MODE_LANGUAGE is not known/.test(lang.message), `${MODEL}: ids past the first range: ${JSON.stringify([ev.setting, id, as.setting, st.error ?? st.setting, sb.setting])}, ${lang?.message}`);
    }
    if (MODEL === 'E147') {
      // the name and the role: the still / movie switch moves MODE_MOVIE and MODE_ACTION_DIAL (docs/hle-gaps/4.1.md 4.1.13)
      const sw = rec('switch:still_movie=0'), m0 = rec('setting:MODE_MOVIE'), ad = rec('setting:MODE_ACTION_DIAL'), sw2 = rec('switch:still_movie=2'), m2 = rec('setting:MODE_MOVIE');
      ok(sw.ok && sw2.ok && m0.setting?.value === 1 && ad.setting?.id === 2188 && ad.setting?.value === 2 && m2.setting?.value === 0,
        `E147: MODE_MOVIE at the switch's 0 ${m0.setting?.value}, MODE_ACTION_DIAL ${JSON.stringify(ad.setting)}, MODE_MOVIE at 2 ${m2.setting?.value}`);
    }
    // the live route's op through input()
    const op = (q) => s.input({ type: 'debug', op: 'setting', ...q }).debug;
    const r0 = op({ setting: NAME, read: false }), nope = op({ setting: 'MODE_NOPE' }), bad = op({ setting: -1 }), badRead = op({ setting: ID, read: 'no' });
    ok(r0?.ok && JSON.stringify(r0.setting) === JSON.stringify({ id: ID, name: NAME }) && r0.steps === undefined, `${MODEL}: setting read false: ${JSON.stringify(r0)}`);
    ok(nope && !nope.ok && nope.error?.type === 'BadRequest' && new RegExp(`${MODEL} has no setting named MODE_NOPE`).test(nope.error.message), `${MODEL}: an unknown name refused: ${JSON.stringify(nope)}`);
    ok(bad && !bad.ok && badRead && !badRead.ok, `${MODEL}: malformed requests refused: ${JSON.stringify(bad?.error)} ${JSON.stringify(badRead?.error)}`);
    // every setting with value names, read by the getter: each value but 0 and 1 (which most lists hold) has its name
    // (X: 257 values on E143, 180 on E122); the control: the names of the setting next to it, for fewer
    let many = 0, byNext = 0;
    const none = [], ids = [...names.values.keys()].filter((i) => names.values.get(i).size);
    ids.forEach((id, i) => {
      const r = op({ setting: id }).setting;
      if (r.value === 0 || r.value === 1) return;
      many++;
      if (r.value_name === null) none.push(`${id}=${r.value}`);
      if (names.valueName(ids[(i + 1) % ids.length], r.value) !== null) byNext++;
    });
    ok(many > 100 && !none.length && byNext < 0.75 * many, `${MODEL}: ${many} settings read neither 0 nor 1, without a value name: ${none.join(' ') || 'none'}; by the next setting's names ${byNext}`);
    // a token naming a setting the body lacks: a usage error, from the module and from the command line before the boot
    ok(thrown(() => s.step('setting:MODE_NOPE')) instanceof TokenError, `${MODEL}: setting:MODE_NOPE a TokenError`);
    // last: a failed expect ends the session's script
    const en = rec('expect:setting:MODE_EXPOSE=4');
    ok(!en.ok && /setting 24 \(MODE_EXPOSE\) reads 3 \(MODE_EXPOSE_PROGRAM\), want 4/.test(en.error ?? ''), `${MODEL}: expect:setting:MODE_EXPOSE=4 fails with the value's name: ${en.error}`);
  } finally { s.close(); }
  const c = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', MODEL, 'wait:100', 'expect:setting:MODE_NOPE=1'], { encoding: 'utf8', timeout: 120000 });
  ok(c.status === 2 && /expect:setting:MODE_NOPE=1: .*has no setting named MODE_NOPE/.test(c.stderr) && !c.stdout.trim(), `${MODEL}: bin/session.mjs with an unknown name: rc ${c.status} ${c.stderr.slice(0, 300)}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !['--units', '--checked', '--session'].some((x) => process.argv.includes(x));
  let bad = 0;
  const report = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); bad += r.bad.length; };
  if (all || process.argv.includes('--units')) report('setting names: the rule and the lookups', setnamesUnits());
  if (all || process.argv.includes('--checked')) report('setting names: the ids the body\'s own tables confirm', await setnamesChecked());
  if (all || process.argv.includes('--session')) report(`setting names in a session (${process.env.OM_EMU_MODEL ?? 'E143'})`, await setnamesSession());
  process.exit(bad ? 1 : 0);
}
