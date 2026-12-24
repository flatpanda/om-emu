// The firmware's own setting names (docs/om1-settings-spec.md section 10), read from the user's firmware at run time:
// the repository publishes no firmware bytes, so no name table is committed, and a name is resolved per body from that
// body's own block. Container block 2 (the OE block with flags 0x0106, the large-data block: load 0x458c0000 on E143,
// E146 and E147), which the lab does not load, holds the names in one of two forms (X, a scan of the 19 MODELS bodies'
// block 2: each holds one record MODE_DRIVE or none; test/test_facts.mjs NAMES_FOUND):
// - 52-byte records (nine bodies, E130 onwards), each one name NUL-padded: MODE_DRIVE (id 0) to MODE_LABEL_PLAT_END,
//   then other name groups (EXPOSE_TV, COUNT_STB_LIGHT, ...). Found by its form, never by an offset: the one place in
//   the block where a record MODE_DRIVE is followed by records that start with MODE_, the run ending at the first
//   record that is not one, and its last record MODE_LABEL_PLAT_END. A record's index is its setting id through the
//   first id range only (X on E143, E146 and E147, test/test_setnames.mjs: MODE_MOVIE is 44, the setting E147's still /
//   movie switch moves, with MODE_ACTION_DIAL 2188; MODE_EXPOSE 24 reads the mode; MODE_SLEEP 32 the value SET wrote):
//   to 2126 on E143, 2147 on E146, 2253 on E147, 2262 on E148, 1874 on E139, 1892 on E144 and 1838 on E134, whose
//   record 1840 is id 1839 (D, the firmware's own id list, valueIndex). Past it the ids jump (E143's record 2142 is id
//   3013, 2227 EXPOSE_TV is 4000), so on these seven bodies a name stands at the id that list gives it (placeNames).
//   E130 and E133 have no such list. Their names stand at their index where the body's own tables confirm it, to 1443,
//   and MODE_LANGUAGE (record 1616) at 1709, the id the language loader reads (D, facts text.lang_setting); the rest
//   have no id (checkedNames, docs/hle-gaps/4.6.md 4.6.28).
// - 72-byte records (E118, E122, E125, E129, E132 and E137; docs/hle-gaps/4.6.md 4.6.23): a table whose 32-byte
//   header holds a count (not the records', and not read), the records' offset from the header (0x20), the count and
//   offset of a value table and the count and offset of an id table. A record is {u16 id, u16 kind, the name
//   NUL-padded in 52 bytes, u32 its value names' offset in the value table, u32 their count, 0, 0}, its ids strictly
//   rising, the first MODE_DRIVE with id 0, the bytes from the first empty record to the value table zero. The id
//   table's entries {u16 id, u16 flag} give flag 1 to exactly the records' ids. That the record's id is the store's id:
//   D (the ids the descriptor table pins as step-keyed hold the keyed names where they are named, every name below 252
//   shared with E143 stands at E143's id) and X on E122 (test/test_setnames.mjs: MODE_EXPOSE 24 reads 3, the value
//   its record's list names MODE_EXPOSE_PROGRAM, at P; MODE_SLEEP 32 the value SET wrote). The ids are sparse (E122:
//   1116 records over ids 0..15130): an id with no record has no name. Not at every id: E132's table (the same bytes
//   as E129's) and E137's run off the store's ids past an id, though the firmware's own reader (E132 0x502840b3: the
//   property read 0x5029d6ec and the record search 0x50284aa5 take the id table's id as it stands, D) maps nothing. So
//   readNames takes the form only checked against the body's descriptor DB and default table (checkIds72): a record's
//   name only where that evidence around its id is for it (none past about 1500; to 621 on E132, 233 on E137).
// The values' own names (MODE_EXPOSE 3 is MODE_EXPOSE_PROGRAM) are 56-byte records {i32 value, the name NUL-padded in 52
// bytes} in the same block: the 72-byte form's records point at theirs, the 52-byte form's are found by an index in the
// main code block (valueIndex; docs/hle-gaps/4.6.md 4.6.24).
// E120, E140, E142 and E145 hold neither form. A name longer than 51 characters is cut to 51 in its record, so several
// ids can read one name (E147's 1120 and 1125..1129): such a name is refused by name, its ids still name it.
// Worker-safe: pure functions of the block's bytes.
export const NAME_RECORD = 52;
const NAME_FIRST = 'MODE_DRIVE', NAME_LAST = 'MODE_LABEL_PLAT_END', NAME_PREFIX = 'MODE_';
export const NAMES_BLOCK_FLAGS = 0x0106;
// the older bodies' form: 72-byte records after a 32-byte header, an id table of 4-byte entries
export const NAME_RECORD_72 = 72;
const HEADER_72 = 0x20, ID_ENTRY = 4, NAME_AT_72 = 4, VALUE_RECORD = 56;
// E143's descriptor DB (docs/om1-settings-spec.md section 2) and default table (section 6), at their ports on a body
export const DESCRIPTORS_E143 = 0x60615de4, DEFAULTS_E143 = 0x605f9200;
const NAME_CHARS = /^[A-Z][A-Z0-9_]*$/;
const hx = (v) => '0x' + v.toString(16);
// What the rule or a lookup refuses: no table of the form in the block, two of them, a name or an id the body does
// not have
export class SettingNameError extends Error {}

// The name of the 52-byte record at o of a block: its characters (A-Z, 0-9, _), then NUL to the record's end; or null
export function recordAt(b, o) {
  if (o < 0 || o + NAME_RECORD > b.length) return null;
  let n = 0;
  while (n < NAME_RECORD && b[o + n] !== 0) n++;
  if (n === 0 || n === NAME_RECORD) return null;
  for (let k = o + n; k < o + NAME_RECORD; k++) if (b[k] !== 0) return null;
  const s = String.fromCharCode(...b.subarray(o, o + n));
  return NAME_CHARS.test(s) ? s : null;
}

// The table in a block 2 body (descrambled): {offset, count} for the 52-byte form (the first record's offset in the
// body), {offset, count, record: 72} for the 72-byte form (the first record's offset; count records,
// their ids sparse). Throws SettingNameError where the block holds no such table, more than one, or a 72-byte table
// whose form is broken.
export function nameTable(b) {
  const first = [...NAME_FIRST].map((c) => c.charCodeAt(0)), found = [], old = [];
  for (let o = b.indexOf(first[0]); o >= 0; o = b.indexOf(first[0], o + 1)) {
    if (!first.every((c, k) => b[o + k] === c) || recordAt(b, o) !== NAME_FIRST) continue;
    if (oldHeaderAt(b, o - NAME_AT_72 - HEADER_72)) { old.push(o - NAME_AT_72); continue; }
    if (!recordAt(b, o + NAME_RECORD)?.startsWith(NAME_PREFIX)) continue;
    let n = 0;
    for (let p = o; recordAt(b, p)?.startsWith(NAME_PREFIX); p += NAME_RECORD) n++;
    found.push({ offset: o, count: n, last: recordAt(b, o + (n - 1) * NAME_RECORD) });
  }
  if (found.length && old.length) throw new SettingNameError(`a table of ${NAME_RECORD}-byte names at ${hx(found[0].offset)} and one of ${NAME_RECORD_72}-byte records at ${hx(old[0])}; want one`);
  if (old.length > 1) throw new SettingNameError(`${old.length} tables of ${NAME_RECORD_72}-byte records from ${NAME_FIRST}, at ${old.map(hx).join(', ')}; want one`);
  if (old.length) return { offset: old[0], count: oldRecords(b, old[0]).length, record: NAME_RECORD_72 };
  if (!found.length) throw new SettingNameError(`no table of ${NAME_RECORD}-byte names from ${NAME_FIRST} in the block (${b.length} bytes)`);
  if (found.length > 1) throw new SettingNameError(`${found.length} tables of ${NAME_RECORD}-byte names from ${NAME_FIRST}, at ${found.map((f) => hx(f.offset)).join(', ')}; want one`);
  const [t] = found;
  if (t.last !== NAME_LAST) throw new SettingNameError(`the table at ${hx(t.offset)} ends at its record ${t.count - 1}, ${t.last}, not ${NAME_LAST}`);
  return { offset: t.offset, count: t.count };
}

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
// The names of n value records at o: Map value -> name. A value given twice keeps its first name, the one the
// firmware's search answers (E143 0x519c8d57, E132 0x50284c0a: from the first record, up to a match; D)
function valueNames(b, o, n) {
  const out = new Map();
  for (let k = 0; k < n; k++, o += VALUE_RECORD) {
    const v = u32(b, o) | 0, name = recordAt(b, o + 4);
    if (name !== null && !out.has(v)) out.set(v, name);
  }
  return out;
}

// The 52-byte form's index of its value names, in the main code block (D, E143 v1.9; X, found on E134, E139, E144,
// E146, E147 and E148 too). The firmware's reader looks a setting id up in a list of u16 ids (0x619ea1fc, 1562 of
// them, rising; 0x519c8c2e) and takes the 16-byte record of the same place (0x619eae30): {u8 type, 3 zero bytes, u32
// the name's offset in the name table (52 a name), u32 its first value record's offset in the value table, u32 their
// count}; type 1 is a number, with no value names (0x519c8d67). Found by its form in an image: the one run of such
// records from name offset 0, name offsets rising, directly after (4-aligned) a rising u16 list from 0 as long as the
// run. Returns {at, ids, recs: [{type, name, values, count}]} (at: the run's offset in the image), or SettingNameError
// on none (E130 and E133, which hold the names but no reader of them) or two.
export const VALUE_INDEX_MIN = 64;
export function valueIndex(img, min = VALUE_INDEX_MIN) {
  const found = [], rec = (o) => ({ type: u32(img, o), name: u32(img, o + 4), values: u32(img, o + 8), count: u32(img, o + 12) });
  for (let o = 0; o + 32 <= img.length; o += 4) {
    if (img[o] || img[o + 4] || img[o + 20] % NAME_RECORD || u32(img, o) || u32(img, o + 4) || u32(img, o + 8) % VALUE_RECORD) continue;
    const recs = [];
    for (let p = o; p + 16 <= img.length; p += 16) {
      const r = rec(p);
      if (r.type > 1 || r.name % NAME_RECORD || (recs.length && r.name <= recs.at(-1).name) || r.values % VALUE_RECORD || r.count > 0xffff) break;
      recs.push(r);
    }
    if (recs.length < min) continue;
    const n = recs.length, s = (o - 2 * n) & ~3, ids = Array.from({ length: n }, (_, i) => (s >= 0 ? u16(img, s + 2 * i) : 0));
    if (ids[0] === 0 && ids.every((id, i) => i === 0 || id > ids[i - 1])) found.push({ at: o, ids, recs });
  }
  if (found.length !== 1) throw new SettingNameError(`${found.length ? `${found.length} indexes` : 'no index'} of the setting names' values in the main code block${found.length ? `, at offsets ${found.map((f) => hx(f.at)).join(', ')}; want one` : ''}`);
  return found[0];
}
// The value table after the 52-byte names at `offset`: {at, count}, its first record's offset and how many there are
function valueTable(b, offset) {
  let v = offset;
  while (recordAt(b, v) !== null) v += NAME_RECORD;
  while (v < b.length && b[v] === 0) v++;
  v -= 4;
  let n = 0;
  while (recordAt(b, v + n * VALUE_RECORD + 4) !== null) n++;
  return { at: v, count: n };
}
// The value names of a 52-byte table nameTable found: Map id -> (Map value -> name), by the index `x` (valueIndex). The
// value table is the first bytes after the names that are not zero, a record {0, a name} (E143: 0x24ff0 after the
// first name, the distance between the reader's two bases 0xb58c6790 and 0xb58eb780, D). Checked: every value the
// index gives is a record there, and the last one it gives is the table's last (X on the seven bodies); else refused.
export function indexedValues(b, { offset }, x) {
  const { at: v, count: n } = valueTable(b, offset);
  const end = x.recs.reduce((m, r) => (r.type === 0 ? Math.max(m, r.values / VALUE_RECORD + r.count) : m), 0);
  if (!n || n !== end) throw new SettingNameError(`the value table at ${hx(v)} holds ${n} records, the main code block's index gives ${end}`);
  const out = new Map();
  x.recs.forEach((r, i) => { if (r.type === 0 && r.count) out.set(x.ids[i], valueNames(b, v + r.values, r.count)); });
  return out;
}

// The setting ids of a 52-byte table's names, by the firmware's own list `x` (valueIndex): {names: the array whose
// index is the id, null where no name is known, unplaced: Map name -> why its id is not known}. `list` is readNames'
// names by record. A listed record stands at its listed id, those of the groups past MODE_LABEL_PLAT_END too. The
// list leaves records out (E143: 839 of the 2205); one between two listed records whose ids are as far apart as the
// records stands at the id between them, the ids rising with the records (D: the list and its name offsets both rise);
// where the listed ids around it part otherwise, or none follows, its id is not known and it is not placed.
export function placeNames(b, { offset }, list, x) {
  const names = new Array(x.ids.at(-1) + 1).fill(null), unplaced = new Map(), at = x.recs.map((r) => r.name / NAME_RECORD);
  at.forEach((k, i) => {
    const s = recordAt(b, offset + k * NAME_RECORD);
    if (s === null) throw new SettingNameError(`the main code block's index gives setting ${x.ids[i]} the name record ${k}, which is not a name`);
    names[x.ids[i]] = s;
  });
  let i = 0;                                     // the listed record at or below k
  for (let k = 0; k < list.length; k++) {
    while (i + 1 < at.length && at[i + 1] <= k) i++;
    if (at[i] === k) continue;
    const id = x.ids[i] + k - at[i];
    if (i + 1 < at.length && x.ids[i + 1] - x.ids[i] === at[i + 1] - at[i]) names[id] = list[k];
    else unplaced.set(list[k], `its record ${k} is not in the firmware's own list of setting ids, which ${i + 1 < at.length ? `goes from ${x.ids[i]} (record ${at[i]}) to ${x.ids[i + 1]} (record ${at[i + 1]})` : `ends at ${x.ids[i]} (record ${at[i]})`} there`);
  }
  return { names, unplaced };
}

// Whether a 72-byte table's header stands at h: its records' offset 0x20 and its first record id 0 (the record
// MODE_DRIVE itself is the caller's to check)
function oldHeaderAt(b, h) {
  return h >= 0 && h + HEADER_72 + NAME_RECORD_72 <= b.length && u32(b, h + 4) === HEADER_72 && u16(b, h + HEADER_72) === 0;
}
// The records of the 72-byte table whose first record is at r: [{id, kind, name}], or SettingNameError where its form
// is broken (an id not above the one before, a kind not 0..2, a record's words past its value list not 0, a byte
// between the last record and the value table not zero, the id table's flags not the records' ids). The records end at
// the first empty one; the header's first word is not their count on all six bodies (E122 1116 for 1116 records, E129
// 505 for 501) and is not read.
function oldRecords(b, r) {
  const h = r - HEADER_72, values = h + u32(b, h + 12), at = (i) => r + i * NAME_RECORD_72;
  const bad = (what) => new SettingNameError(`the ${NAME_RECORD_72}-byte table at ${hx(r)}: ${what}`);
  if (values > b.length || values < at(1)) throw bad(`its value table's offset ${hx(values - h)} is not past its first record and in the block`);
  const recs = [];
  for (let i = 0; at(i + 1) <= values; i++) {
    const p = at(i);
    if (b.subarray(p, p + NAME_RECORD_72).every((x) => x === 0)) {
      for (let k = p; k < values; k++) if (b[k] !== 0) throw bad(`record ${i} is empty but the byte at ${hx(k)}, before the value table at ${hx(values)}, is not zero`);
      break;
    }
    const id = u16(b, p), kind = u16(b, p + 2), name = recordAt(b, p + NAME_AT_72);
    if (name === null) throw bad(`record ${i} at ${hx(p)} holds no name`);
    if (recs.length && id <= recs.at(-1).id) throw bad(`record ${i} (${name}) has id ${id}, not above ${recs.at(-1).id}`);
    if (kind > 2) throw bad(`record ${i} (${name}) has kind ${kind}, not 0..2`);
    if (u32(b, p + 64) || u32(b, p + 68)) throw bad(`record ${i} (${name}): its last two words are not 0`);
    // its value names: w1 records of 56 bytes {i32 value, the name NUL-padded in 52 bytes} at w0 in the value table
    const w0 = u32(b, p + 56), w1 = u32(b, p + 60), values_ = [];
    if (values + w0 + w1 * VALUE_RECORD > b.length) throw bad(`record ${i} (${name}): its ${w1} values at ${hx(w0)} run past the block's end`);
    for (let k = 0; k < w1; k++) values_.push(u32(b, values + w0 + k * VALUE_RECORD) | 0);
    recs.push({ id, kind, name, values: values_, value_names: valueNames(b, values + w0, w1) });
  }
  if (!recs.length) throw bad('no record');
  // the id table: an entry {u16 id, u16 flag} per id (the zero entries after the first are its unused end)
  const n = u32(b, h + 16), t = h + u32(b, h + 20), flagged = [];
  if (t + n * ID_ENTRY > b.length) throw bad(`its id table (${n} entries at ${hx(t)}) runs past the block's end`);
  for (let i = 0; i < n; i++) {
    const id = u16(b, t + i * ID_ENTRY), flag = u16(b, t + i * ID_ENTRY + 2);
    if (i > 0 && id === 0 && flag === 0) continue;
    if (flag > 1) throw bad(`id table entry ${i} (id ${id}) has flag ${flag}, not 0 or 1`);
    if (flag) flagged.push(id);
  }
  flagged.sort((x, y) => x - y);
  if (flagged.length !== recs.length || flagged.some((id, i) => id !== recs[i].id)) throw bad(`its id table flags ${flagged.length} ids, not the ${recs.length} records' ids`);
  return recs;
}

// The descriptor DB (docs/om1-settings-spec.md section 2; E143 0x60615de4, on another body its port) of a main code
// image `img` (its bytes from the run-time address `base`) at `at`: Map id -> the allowed list of its first record
// (the one the firmware's lookup 0x503da999 returns), for the scalar records (type at +17 not 6, element size 1 or 2;
// the others map to null). Records are {u16 id, u16 key, u32 *allowed, u32 *values or 0, u16 bytes, u16 element
// size, u8, u8 type}, 20 bytes; the DB ends at the first record whose pointers are not in the image (X: E143's walk
// stops after its 1607 records, the spec's count).
export const DESCRIPTOR_RECORD = 20;
export function descriptorLists(img, base, at) {
  const inImg = (a) => a >= base && a - base < img.length, rd16 = (a) => u16(img, a - base), rd32 = (a) => u32(img, a - base);
  if (!inImg(at) || !inImg(at + DESCRIPTOR_RECORD - 1)) throw new SettingNameError(`the descriptor DB at ${hx(at)} is not in the image (${hx(base)}, ${img.length} bytes)`);
  const out = new Map();
  for (let a = at; inImg(a + DESCRIPTOR_RECORD - 1); a += DESCRIPTOR_RECORD) {
    const id = rd16(a), data = rd32(a + 4), table = rd32(a + 8), bytes = rd16(a + 12), elem = rd16(a + 14), type = img[a - base + 17];
    if (!inImg(data) || (table && !inImg(table))) break;
    if (out.has(id)) continue;
    const n = elem ? Math.floor(bytes / elem) : 0;
    if (type === 6 || (elem !== 1 && elem !== 2) || !inImg(data + n * elem - 1)) { out.set(id, null); continue; }
    out.set(id, Array.from({ length: n }, (_, i) => (elem === 1 ? img[data - base + i] : rd16(data + 2 * i))));
  }
  if (!out.size) throw new SettingNameError(`no descriptor record at ${hx(at)}`);
  return out;
}
// The value names `values` (Map id -> (Map the property's value -> name)) by the value the settings getter answers.
// The firmware's reader names the property's own value (E132 0x50284131 reads it by 0x5029d6ec), and the getter
// answers that value but for two kinds of descriptor (E143 0x503c5c26, 0x503da5dc; settings spec section 2; D): a
// scalar record with a value table (+8, u32 an allowed value) answers the table's entry (X: ISO settings of the older
// bodies, E122's 6, 112 and 172), so its name is the allowed value's of that entry, none where two of them differ; a
// group (type 6) answers its record's index, which names no property value, so it has none.
export function getterValueNames(img, base, at, values) {
  const inImg = (a) => a >= base && a - base < img.length, rd16 = (a) => u16(img, a - base), rd32 = (a) => u32(img, a - base);
  const out = new Map(values), mapped = new Map();
  for (let a = at; inImg(a + DESCRIPTOR_RECORD - 1); a += DESCRIPTOR_RECORD) {
    const id = rd16(a), data = rd32(a + 4), table = rd32(a + 8), elem = rd16(a + 14);
    if (!inImg(data) || (table && !inImg(table))) break;
    const names = values.get(id);
    if (!names) continue;
    if (img[a - base + 17] === 6) { out.delete(id); continue; }
    if (elem !== 1 && elem !== 2) continue;
    if (!mapped.has(id)) mapped.set(id, { tables: false, pairs: [] });
    const m = mapped.get(id), n = Math.floor(rd16(a + 12) / elem), mask = elem === 1 ? 0xff : 0xffff;
    if (table) m.tables = true;
    for (let i = 0; i < n; i++) {
      const raw = elem === 1 ? img[data - base + i] : rd16(data + 2 * i), name = [...names].find(([v]) => (v & mask) === raw)?.[1] ?? null;
      m.pairs.push([table ? rd32(table + 4 * i) | 0 : raw, name]);
    }
  }
  for (const [id, { tables, pairs }] of mapped) {
    if (!tables || !out.has(id)) continue;       // no value table: the getter's value is the property's
    const by = new Map();
    for (const [v, name] of pairs) by.set(v, by.has(v) && by.get(v) !== name ? null : name);
    out.set(id, new Map([...by].filter(([, name]) => name !== null)));
  }
  return out;
}
// The settings' default values (docs/om1-settings-spec.md section 6; E143 0x605f9200, on another body its port) of a
// main code image at `at`: (id) -> the u32 of the id, null outside the image. The table is the store's, by its id; the
// firmware's own reader of the 72-byte records takes the same one (E132 0x502875e4: 0x60827d78, the port; D).
export function defaultValues(img, base, at) {
  return (id) => { const o = at - base + 4 * id; return id >= 0 && o >= 0 && o + 4 <= img.length ? u32(img, o) : null; };
}
// Which of the 72-byte records' ids are the ids of the body's store, by its descriptor DB (allowed: descriptorLists) and
// its default table (defaults: defaultValues, or null). A record of kind 1 with two values or more is compared with
// the allowed list of the descriptor at its id, at its id less one and at its id plus one (the same length, every
// value in it, as u8 where every allowed value is below 256, else as u16). It is evidence where its list is the
// allowed list at its id only (for the id) or a step off only (against it); a list equal at the id and a step off
// ([0, 1] at most ids), or nowhere, says nothing.
// - First by the DB alone: a record's id is taken where among the 4 such records nearest at or above it (all 4 there)
//   and among the 4 nearest at or below it (fewer near the table's start, both the table and the store beginning at
//   MODE_DRIVE 0) those for the id are at least twice those against. So no id past the last evidence is taken (X: the
//   3000s, 4000s and 15000s on all six bodies), nor one among evidence against (E129's records from 887 to 1430,
//   E132's from 668, E137's from 264), while a lone record a step off among records at the id (MODE_FILE 21, on all
//   six) leaves its neighbours taken. X: 608 on E118 (to id 892), 723 on E122 (1109), 903 on E125 (1451), 294 on E129
//   (1482), 196 on E132 (621), 160 on E137 (233).
// - Then the holes below the last id so taken, by the DB and the defaults: a record on which the DB says nothing is
//   evidence for its id where the id's default, not 0 or 1 (which most lists hold), is in its list and neither
//   neighbour's such default is, and against it where only a neighbour's is; the same window over both. Nothing past
//   the DB's last id is taken by a default.
// Returns the Set of the ids taken.
export const IDS_WINDOW = 4;
export function checkIds72(recs, allowed, defaults = null) {
  const same = (r, id) => {
    const a = allowed.get(id);
    if (!a || a.length !== r.values.length) return false;
    const mask = a.every((x) => x < 256) ? 0xff : 0xffff, set = new Set(a);
    return r.values.every((v) => set.has(v & mask));
  };
  const holds = (s) => s.filter((e) => e.at).length >= 2 * s.filter((e) => !e.at).length;
  const sorted = [...recs].sort((x, y) => x.id - y.id), listed = sorted.filter((r) => r.kind === 1 && r.values.length >= 2);
  const window = (says) => {
    const ev = [], taken = new Set();
    for (const r of listed) { const at = says(r); if (at !== null) ev.push({ id: r.id, at }); }
    let j = 0; // the evidence at or below the record: ev[0..j-1]
    for (const r of sorted) {
      while (j < ev.length && ev[j].id <= r.id) j++;
      const from = j > 0 && ev[j - 1].id === r.id ? j - 1 : j, above = ev.slice(from, from + IDS_WINDOW), below = ev.slice(Math.max(0, j - IDS_WINDOW), j);
      if (above.length === IDS_WINDOW && holds(above) && holds(below)) taken.add(r.id);
    }
    return taken;
  };
  const byDb = (r) => { const at = same(r, r.id), off = same(r, r.id - 1) || same(r, r.id + 1); return at === off ? null : at; };
  const taken = window(byDb);
  if (!defaults || !taken.size) return taken;
  const last = Math.max(...taken);
  // whether the default at id is in the record's list: null where it is 0, 1 or none
  const has = (r, id) => { const v = defaults(id); return v === null || v === 0 || v === 1 ? null : r.values.some((x) => (x & 0xffff) === (v & 0xffff)); };
  const byDefault = (r) => {
    const at = has(r, r.id), off = has(r, r.id - 1) === true || has(r, r.id + 1) === true;
    return at === null || at === off ? null : at;
  };
  for (const id of window((r) => (r.id > last ? null : byDb(r) ?? byDefault(r)))) if (id < last) taken.add(id);
  return taken;
}

// The setting ids of a 52-byte table's names on a body whose main code block holds no index of them (E130, E133), by
// what the body's own tables confirm: {names, unplaced} as placeNames returns them. `list` is readNames' names by
// record; allowed and defaults as checkIds72 takes them; language the id the language loader reads (fact
// text.lang_setting), or null. Three witnesses:
// - a value record whose name is a setting's own: its value is that setting's id (E130: MODE_OWB 84, MODE_PIXELSIZE_SR2
//   1109, the values of settings that hold a setting id). X: on the seven bodies with the index each of the 651 such
//   values whose setting's id the index gives is that id; 30 of E130's 31 are the record's index, to 1435, and
//   MODE_INFO_NULL (record 1629) is 2000;
// - the loader's id: MODE_LANGUAGE;
// - checkIds72 at the record's index, a record's list the one run of the value table whose names start with its name (a
//   run under the longest setting name that fits, two values or more; a run more says nothing).
// A record between two of the first two kinds as far apart in id as in record stands at the id between them, as in
// placeNames; one checkIds72 takes stands at its index; no other has an id. X: on the seven bodies with the index this
// gives 1692 to 2272 names an id, and none another than the index does.
export function checkedNames(b, { offset }, list, { allowed, defaults = null, language = null }) {
  const at = new Map(), twice = new Set();
  list.forEach((s, k) => (at.has(s) ? twice.add(s) : at.set(s, k)));
  const owner = (s) => { for (let p = s.lastIndexOf('_'); p > 0; p = s.lastIndexOf('_', p - 1)) if (at.has(s.slice(0, p))) return s.slice(0, p); return null; };
  const t = valueTable(b, offset), known = new Map(), clash = new Set(), runs = new Map();
  const pin = (name, id) => { const k = at.get(name); if (known.has(k) && known.get(k) !== id) clash.add(k); known.set(k, id); };
  let run = null;
  for (let i = 0; i < t.count; i++) {
    const o = t.at + i * VALUE_RECORD, v = u32(b, o) | 0, s = recordAt(b, o + 4), of = owner(s);
    if (at.has(s) && !twice.has(s)) pin(s, v);
    if (run?.of !== of || run.values.includes(v)) { run = { of, values: [] }; if (of !== null) runs.set(of, [...runs.get(of) ?? [], run]); }
    run.values.push(v);
  }
  if (language !== null && at.has('MODE_LANGUAGE')) pin('MODE_LANGUAGE', language);
  const pins = [...known].filter(([k]) => !clash.has(k)).sort(([x], [y]) => x - y);
  const recs = list.map((name, id) => {
    const r = twice.has(name) ? [] : (runs.get(name) ?? []).filter((x) => x.values.length >= 2);
    return { id, kind: r.length === 1 ? 1 : 2, name, values: r.length === 1 ? r[0].values : [] };
  });
  const ids = new Map([...checkIds72(recs, allowed, defaults)].map((k) => [k, k]));
  const place = (k, id) => {
    if (ids.has(k) && ids.get(k) !== id) throw new SettingNameError(`the setting name record ${k} (${list[k]}) stands at id ${id} by the value table's own ids and at ${ids.get(k)} by the descriptor DB`);
    ids.set(k, id);
  };
  pins.forEach(([k, id], i) => {
    if (i && id <= pins[i - 1][1]) throw new SettingNameError(`the setting name record ${k} (${list[k]}) has id ${id}, not above record ${pins[i - 1][0]}'s ${pins[i - 1][1]}`);
    place(k, id);
    if (i && id - pins[i - 1][1] === k - pins[i - 1][0]) for (let q = pins[i - 1][0] + 1; q < k; q++) place(q, id - k + q);
  });
  const names = [], unplaced = new Map(), sorted = [...ids].sort(([x], [y]) => x - y), end = ([k, id]) => `record ${k} at ${id}`;
  for (const [k, id] of sorted) names[id] = list[k];
  for (let k = 0, i = 0; k < list.length; k++) {
    while (i < sorted.length && sorted[i][0] < k) i++;
    if (ids.has(k) || at.get(list[k]) !== k) continue;
    unplaced.set(list[k], `the body holds no list of setting ids, and its own tables do not confirm one for record ${k} (known around it: ${[sorted[i - 1], sorted[i]].filter(Boolean).map(end).join(', ') || 'none'})`);
  }
  return { names: Array.from(names, (s) => s ?? null), unplaced };
}

// The 72-byte table's records nameTable found ({offset, count, record: 72}): [{id, kind, name, values, value_names}] in id order,
// SettingNameError where its form is broken or it holds not `count` records
export function records72(b, { offset, count }) {
  const recs = oldRecords(b, offset);
  if (recs.length !== count) throw new SettingNameError(`the ${NAME_RECORD_72}-byte table at ${hx(offset)} holds ${recs.length} records, not ${count}`);
  return recs;
}

// The names of a table nameTable found: for the 52-byte form the array by record (placeNames gives the ids), for the
// 72-byte form the array whose index is the setting id, null at an id no record names and at one checkIds72 does not
// take. The latter needs `allowed`, the body's descriptor DB's allowed lists (descriptorLists), with `defaults` its
// default table (defaultValues); a table none of whose ids checkIds72 takes is refused.
export function readNames(b, { offset, count, record = NAME_RECORD }, { allowed = null, defaults = null } = {}) {
  if (record === NAME_RECORD_72) {
    const recs = records72(b, { offset, count });
    if (!allowed) throw new SettingNameError(`the ${NAME_RECORD_72}-byte table at ${hx(offset)}: its ids are taken only checked against the body's descriptor DB (readNames' allowed)`);
    const taken = checkIds72(recs, allowed, defaults);
    if (!taken.size) throw new SettingNameError(`the ${NAME_RECORD_72}-byte table at ${hx(offset)}: the body's descriptor DB confirms none of its ${recs.length} records' ids; their ids are not the store's`);
    const out = new Array(recs.at(-1).id + 1).fill(null);
    for (const r of recs) if (taken.has(r.id)) out[r.id] = r.name;
    return out;
  }
  if (record !== NAME_RECORD) throw new SettingNameError(`records of ${record} bytes: not a form this module reads`);
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    const s = recordAt(b, offset + i * NAME_RECORD);
    if (s === null) throw new SettingNameError(`record ${i} at ${hx(offset + i * NAME_RECORD)} is not a name`);
    out[i] = s;
  }
  return out;
}

// One body's names (an array whose index is the id; null where the table names no id): name(id) (null past the table
// or at such an id, such as 3265 on the newer bodies, 2 on E122), id(name)
// (SettingNameError for a name the body does not have, one in `unchecked`: Map name -> the id a 72-byte record
// gives it that checkIds72 did not take, or one in `unplaced`: Map name -> why placeNames or checkedNames has no id),
// resolve(text) (an id given as a number or a name; what the
// tools take: setting:44 and setting:MODE_MOVIE), valueName(id, value) (the firmware's name of a value the getter
// gave, `values` Map id -> (Map value -> name); null where it has none, or the body no value names: valuesError why).
export class SettingNames {
  constructor(names, { model = null, offset = null, source = null, unchecked = null, unplaced = null, values = null, valuesError = null } = {}) {
    this.names = names; this.unchecked = unchecked; this.unplaced = unplaced; this.values = values; this.valuesError = valuesError;
    this.model = model; this.offset = offset; this.source = source;
    this.ids = new Map();
    for (const [i, s] of names.entries()) {
      if (s === null) continue;
      // a name given twice (a long name cut to the record) is ambiguous: refused at its lookup
      this.ids.set(s, this.ids.has(s) ? -1 : i);
    }
  }
  // how many ids have a name (the array's length is the highest such id plus one)
  get count() { return this.names.reduce((n, s) => n + (s !== null), 0); }
  name(id) { return Number.isInteger(id) && id >= 0 && id < this.names.length ? this.names[id] ?? null : null; }
  // A value is looked up as it is; one of 0x8000..0xffff that has no name of its own as the s16 it holds (the
  // firmware's search takes d0's low half signed for E143's 263 and 2114, 0x519c8d88..0x519c8db2: D)
  valueName(id, value) {
    const v = this.values?.get(id);
    if (!v || !Number.isInteger(value)) return null;
    return v.get(value) ?? (value >= 0x8000 && value <= 0xffff ? v.get(value - 0x10000) : undefined) ?? null;
  }
  id(name) {
    const i = this.ids.get(name);
    if (this.unplaced?.has(name)) throw new SettingNameError(`${this.model ?? 'this body'}'s setting id of ${name} is not known: ${this.unplaced.get(name)}`);
    if (i === undefined && this.unchecked?.has(name)) throw new SettingNameError(`${this.model ?? 'this body'}'s 72-byte table names ${name} at id ${this.unchecked.get(name)}, which its descriptor DB does not confirm there (checkIds72): not taken`);
    if (i === undefined) {
      const n = this.count;
      throw new SettingNameError(`${this.model ?? 'this body'} has no setting named ${name} (its table: ${n} names, ids 0..${this.names.length - 1}${n < this.names.length ? ' with gaps' : ''})`);
    }
    if (i < 0) throw new SettingNameError(`${this.model ?? 'this body'}'s table names ${name} more than once`);
    return i;
  }
  // a setting given by id (decimal or 0x) or by name: {id, name}; name null for an id past the table
  resolve(text) {
    const s = String(text);
    if (/^(?:\d+|0x[0-9a-fA-F]+)$/.test(s)) {
      const id = Number(s);
      if (id > 0xffff) throw new SettingNameError(`setting ${s}: an id is 0..65535`);
      return { id, name: this.name(id) };
    }
    return { id: this.id(s), name: s };
  }
}

// One body's names and value names from its block 2 body `b`: SettingNames. main: the body's main code block as the
// .BIN holds it {image, base, descriptors, defaults, language} (descriptors and defaults the run-time addresses of
// DESCRIPTORS_E143 and DEFAULTS_E143 on the body, language the fact text.lang_setting, which only checkedNames reads),
// or null: then a 52-byte table gives names only, at their index, and a 72-byte one is
// refused. Names without value names are no refusal (E130, E133): valuesError says why. SettingNameError as nameTable
// and readNames throw, with the body and `source` before its message.
export function bodyNames(b, main, { model = null, source = null } = {}) {
  try {
    const t = nameTable(b);
    if (t.record === NAME_RECORD_72) {
      const allowed = main ? descriptorLists(main.image, main.base, main.descriptors) : null;
      const list = readNames(b, t, main ? { allowed, defaults: defaultValues(main.image, main.base, main.defaults) } : {});
      const recs = records72(b, t);
      // the names a record gives at an id checkIds72 did not take: refused by name with that reason
      const unchecked = new Map(recs.filter((r) => list[r.id] === null).map((r) => [r.name, r.id]));
      // the value names of a taken record, but where the descriptor allows more values its list lacks than has: that
      // list numbers the values as another build (X: E137's MODE_CUSTOM_SW_*, whose values are setting ids; on E118,
      // E122, E125 and E129 every allowed value of every taken id is in its record's list)
      const lists = (r) => {
        const a = allowed.get(r.id);
        if (!a) return true;
        const mask = a.every((x) => x < 256) ? 0xff : 0xffff, set = new Set(r.values.map((v) => v & mask));
        return 2 * a.filter((x) => set.has(x)).length >= a.length;
      };
      const values = new Map(recs.filter((r) => list[r.id] !== null && lists(r)).map((r) => [r.id, r.value_names]));
      const byGetter = getterValueNames(main.image, main.base, main.descriptors, values);
      return new SettingNames(list, { model, offset: t.offset, source, unchecked, values: byGetter });
    }
    const list = readNames(b, t);
    let x = null, values = null, valuesError = 'the main code block, which indexes them, was not given';
    if (main) try {
      x = valueIndex(main.image);
      values = getterValueNames(main.image, main.base, main.descriptors, indexedValues(b, t, x)); valuesError = null;
    } catch (e) {
      if (!(e instanceof SettingNameError)) throw e;
      valuesError = e.message;
    }
    // (no index: only what the body's own tables confirm, checkedNames; with no main block nothing can be)
    const own = () => checkedNames(b, t, list, { allowed: descriptorLists(main.image, main.base, main.descriptors), defaults: defaultValues(main.image, main.base, main.defaults), language: main.language ?? null });
    const { names, unplaced } = x ? placeNames(b, t, list, x) : main ? own() : { names: list, unplaced: null };
    return new SettingNames(names, { model, offset: t.offset, source, unplaced, values, valuesError });
  } catch (e) {
    if (e instanceof SettingNameError) e.message = `${model ?? 'this body'} (${source}): ${e.message}`;
    throw e;
  }
}
