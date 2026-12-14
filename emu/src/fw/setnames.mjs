// The firmware's own setting names (docs/om1-settings-spec.md section 10), read from the user's firmware at run time:
// the repository publishes no firmware bytes, so no name table is committed, and a name is resolved per body from that
// body's own block. Container block 2 (the OE block with flags 0x0106, the large-data block: load 0x458c0000 on E143,
// E146 and E147), which the lab does not load, holds the names in one of two forms (X, a scan of the 19 MODELS bodies'
// block 2: each holds one record MODE_DRIVE or none; test/test_facts.mjs NAMES_FOUND):
// - 52-byte records (nine bodies, E130 onwards), each one name NUL-padded, whose index is the setting id: MODE_DRIVE
//   (id 0) to MODE_LABEL_PLAT_END, then other name groups (COUNT_STB_LIGHT, ...) whose ids are not checked and which
//   this module does not read. Found by its form, never by an offset: the one place in the block where a record
//   MODE_DRIVE is followed by records that start with MODE_, the run ending at the first record that is not one, and
//   its last record MODE_LABEL_PLAT_END. That the index is the setting id: X on E143, E146 and E147
//   (test/test_setnames.mjs: MODE_MOVIE is 44, the setting E147's still / movie switch moves, with MODE_ACTION_DIAL
//   2188; MODE_EXPOSE 24 reads the mode; MODE_SLEEP 32 the value SET wrote).
// - 72-byte records (E118, E122, E125, E129, E132 and E137; docs/hle-gaps/4.6.md 4.6.23): a table whose 32-byte
//   header holds a count (not the records', and not read), the records' offset from the header (0x20), the count and
//   offset of a value table and the count and offset of an id table. A record is {u16 id, u16 kind, the name
//   NUL-padded in 52 bytes, u32 its value names' offset in the value table, u32 their count, 0, 0}, its ids strictly
//   rising, the first MODE_DRIVE with id 0, the bytes from the first empty record to the value table zero. The id
//   table's entries {u16 id, u16 flag} give flag 1 to exactly the records' ids. That the record's id is the store's id:
//   D (the ids the descriptor table pins as step-keyed hold the keyed names where they are named, every name below 252
//   shared with E143 stands at E143's id) and X on E122 (test/test_setnames.mjs: MODE_EXPOSE 24 reads 3, the value
//   its record's list names MODE_EXPOSE_PROGRAM, at P; MODE_SLEEP 32 the value SET wrote). The ids are sparse (E122:
//   1116 names over ids 0..15130): an id with no record has no name. Not on every body: E132's table (the same bytes
//   as E129's) and E137's run a step off the store's ids past an id, so readNames takes the form only checked against
//   the body's descriptor DB (checkIds72), which E118, E122, E125 and E129 pass and E132 and E137 fail.
// E120, E140, E142 and E145 hold neither form. A name longer than 51 characters is cut to 51 in its record, so several
// ids can read one name (E147's 1120 and 1125..1129): such a name is refused by name, its ids still name it.
// Worker-safe: pure functions of the block's bytes.
export const NAME_RECORD = 52;
const NAME_FIRST = 'MODE_DRIVE', NAME_LAST = 'MODE_LABEL_PLAT_END', NAME_PREFIX = 'MODE_';
export const NAMES_BLOCK_FLAGS = 0x0106;
// the older bodies' form: 72-byte records after a 32-byte header, an id table of 4-byte entries
export const NAME_RECORD_72 = 72;
const HEADER_72 = 0x20, ID_ENTRY = 4, NAME_AT_72 = 4, VALUE_RECORD = 56;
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
// body; ids 0..count-1), {offset, count, record: 72} for the 72-byte form (the first record's offset; count records,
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
    recs.push({ id, kind, name, values: values_ });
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
// Whether the 72-byte records' ids are the ids of the body's descriptor DB (allowed: descriptorLists): the records of
// kind 1 with two values or more, in id order, taken 64 at a time; in each run the records whose value list is the
// allowed list of the descriptor at their id (the same length, every value in it, as u8 where every allowed value is
// below 256, else as u16) must outnumber those whose list is the allowed list at their id less one and at their id
// plus one. X on the six bodies: E118, E122, E125 and E129 pass in every run (E122: 30 of 64 at the id, 15 and 13 a
// step off, in its first run), E132's table (the same bytes as E129's) fails in its run from id 463 (33 at the id, 40
// at the id plus one), E137's in its run from 226 (37 at the id, 41 at the id less one). SettingNameError where a run
// fails.
export const IDS_RUN = 64;
export function checkIds72(recs, allowed) {
  const same = (r, id) => {
    const a = allowed.get(id);
    if (!a || a.length !== r.values.length) return false;
    const mask = a.every((x) => x < 256) ? 0xff : 0xffff, set = new Set(a);
    return r.values.every((v) => set.has(v & mask));
  };
  const listed = recs.filter((r) => r.kind === 1 && r.values.length >= 2);
  for (let i = 0; i < listed.length; i += IDS_RUN) {
    const run = listed.slice(i, i + IDS_RUN), [less, at, more] = [-1, 0, 1].map((d) => run.filter((r) => same(r, r.id + d)).length);
    if (less > at || more > at) throw new SettingNameError(`the ${NAME_RECORD_72}-byte records from id ${run[0].id} (${run[0].name}) to ${run.at(-1).id}: ${at} of their ${run.length} value lists are the descriptor DB's at their id, ${less} at their id less one, ${more} at their id plus one; their ids are not the store's`);
  }
}

// The names of a table nameTable found: the array whose index is the setting id. For the 72-byte form (null at an id
// no record names) `allowed` must be given, the body's descriptor DB's allowed lists (descriptorLists), and the
// records' ids must pass checkIds72 against it: on two of the six bodies the table's ids are not the store's.
export function readNames(b, { offset, count, record = NAME_RECORD }, { allowed = null } = {}) {
  if (record === NAME_RECORD_72) {
    const recs = oldRecords(b, offset);
    if (recs.length !== count) throw new SettingNameError(`the ${NAME_RECORD_72}-byte table at ${hx(offset)} holds ${recs.length} records, not ${count}`);
    if (!allowed) throw new SettingNameError(`the ${NAME_RECORD_72}-byte table at ${hx(offset)}: its ids are taken only checked against the body's descriptor DB (readNames' allowed)`);
    checkIds72(recs, allowed);
    const out = new Array(recs.at(-1).id + 1).fill(null);
    for (const r of recs) out[r.id] = r.name;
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
// or at such an id, such as 3265 or 4000 on the newer bodies, 2 on E122), id(name)
// (SettingNameError for a name the body does not have), resolve(text) (an id given as a number or a name; what the
// tools take: setting:44 and setting:MODE_MOVIE).
export class SettingNames {
  constructor(names, { model = null, offset = null, source = null } = {}) {
    this.names = names;
    this.model = model; this.offset = offset; this.source = source;
    this.ids = new Map();
    for (const [i, s] of names.entries()) {
      if (s === null) continue;
      // a name given twice (a long name cut to the record) is ambiguous: refused at its lookup
      this.ids.set(s, this.ids.has(s) ? -1 : i);
    }
  }
  get count() { return this.names.length; }
  name(id) { return Number.isInteger(id) && id >= 0 && id < this.names.length ? this.names[id] ?? null : null; }
  id(name) {
    const i = this.ids.get(name);
    if (i === undefined) {
      const n = this.names.filter((x) => x !== null).length;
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
