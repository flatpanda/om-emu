// The camera application's button map: from a UI_IN key's code to the application's button index and the button's
// settings, read from each build by rule (docs/hle-gaps/4.7.md 4.7.38). Pure functions of the run-time image (img:
// the main block expanded at its base, an offset into it a disassembly address - 0x50000000, as src/fw/facts.mjs's
// rules read it); no model state, so the tests can run it on any body at the port's places. D unless tagged, E143's
// addresses:
//   1. UI_IN posts the code (0x0200XXXX press, 0x0201XXXX release); the HFW's event conversion (0x50b793eb) looks
//      it up in the code table 0x60e48e60 ({code, EV id}, the first match; src/lab/play.mjs XLAT) for the EV id
//      (0x02001230 -> 0x1b9, EV_PRESS_CUSTOM13_KEY; X: its return 0x50b796e6 with ISO's press).
//   2. The application's event function 0x51086e42 looks the EV id up in its table 0x6130a960 ({EV id, application
//      event}, 426 entries, `cmp 426,d1`) for the application's event 0x0100XXXX (0x1b9 -> 0x0100005b,
//      OLY_PRESS_CUSTOM13_KEY by the build's name table 0x61311870; X: a read watch on the table at ISO's press).
//   3. The button lookup 0x5104d084 maps the event through the alias table of 0x5104de87 (0x612c5c94, 12-byte
//      {event, alias, ?}, 29 entries: an alias is answered as its event) and then the event table 0x612c4714
//      (20-byte {event, button index, phase, mask, ?}, 259 entries) to the entry's button index (+4): 0x0100005b ->
//      0x1b (X: ISO's press, 0x5104d0a3). The phase is 0 press, 1 release, 2 long press, 3 repeat by the names.
//   4. The button setting getter 0x5104bd2b finds the index in the button table 0x612c36bc (16-byte {index, still
//      setting, movie setting, flag}, 29 entries) and answers the still setting (+4) or, in movie mode, the movie one
//      (+8); the setting's value is the function the value-to-function step (0x5104be42, table 0x612c388c) maps.
//   The default of a button's setting is the store's default table entry (defaultsTable); its value is the
//   function, a setting id the build names (6 MODE_ISO on E143's ISO button) or a function number past them (3341).
//   The HFW's own key table 0x60dcc230 ({code, key id}, ending at code 0) gives each code the same number as its
//   button index: the application asks the HFW for a button's level by its index (0x50aba8f4 -> 0x50aba9dd, the
//   table read from key id to code -> UI_IN's level read 0x50424f9a; X: index 0x1b -> 0x02001230 at ISO's press).
// The E144 and E118 families' lookup has no alias call; the E118 family's button table has 12-byte rows {index,
// setting, flag} (its getter reads +4 only). The tables are found by their code, never by an address of E143's.
import { callAt } from './facts-scan.mjs';

const BASE_CODE = 0x50000000;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
export class ButtonMapError extends Error {}
const fail = (m) => { throw new ButtonMapError(m); };

// The imm32 of the first `mov imm32,aN` (fc dc..df) in [o, o + span): {at, reg, value}, or null
function movA(img, o, span) {
  for (let p = o; p < o + span; p++) if (img[p] === 0xfc && img[p + 1] >= 0xdc && img[p + 1] <= 0xdf) return { at: p, reg: img[p + 1] - 0xdc, value: u32(img, p + 2) };
  return null;
}
// A table loop's step and count after o: `inc d2; add S,aN; cmp C,d2; lcs` (48, 2n S, aa C | fa ca C16, d4) in
// [o, o + span): {size, count}, or null
function loopOf(img, o, span) {
  for (let p = o; p < o + span; p++) {
    if (img[p] !== 0x48 || (img[p + 1] & 0xfc) !== 0x20) continue;
    const size = img[p + 2], q = p + 3;
    if (img[q] === 0xaa && img[q + 2] === 0xd4) return { size, count: img[q + 1] };
    if (img[q] === 0xfa && img[q + 1] === 0xca && img[q + 4] === 0xd4) return { size, count: img[q + 2] | img[q + 3] << 8 };
  }
  return null;
}
const LOOKUP_SPAN = 0x30, GETTER_SPAN = 0x30, LOOP_SPAN = 0x80;

// The button lookup (E143 0x5104d084, the port's place): {alias: {table, size, count} | null, table, size, count}.
// Its first `mov imm32,a0` is the event table; a call before it is the alias step, whose own first load and loop
// are the alias table's. Throws where the code is not of that form.
export function eventTable(img, lookup) {
  const o = lookup - BASE_CODE, t = movA(img, o, LOOKUP_SPAN);
  if (!t) fail(`eventTable: no mov imm32,aN in ${h8(lookup)}'s first 0x${LOOKUP_SPAN.toString(16)} bytes`);
  const loop = loopOf(img, t.at, LOOP_SPAN);
  if (!loop || loop.size !== 20) fail(`eventTable: ${h8(lookup)}'s loop after ${h8(BASE_CODE + t.at)} ${loop ? `steps ${loop.size}` : 'not found'}, want 20-byte rows`);
  let alias = null;
  for (let p = o; p < t.at; p++) {
    const c = callAt(img, p);
    if (!c) continue;
    const a = movA(img, c.to, LOOKUP_SPAN), al = a && loopOf(img, a.at, LOOP_SPAN);
    if (!al || al.size !== 12) fail(`eventTable: ${h8(lookup)}'s call of ${h8(BASE_CODE + c.to)} is not an alias step over 12-byte rows`);
    alias = { table: a.value, size: al.size, count: al.count };
    break;
  }
  return { alias, table: t.value, size: loop.size, count: loop.count };
}
// The button setting getter (E143 0x5104bd2b): {table, size, count}, its first `mov imm32,aN` after its call of the
// lookup and that register's loop (16-byte rows on most bodies, 12 on the E118 family)
export function buttonTable(img, getter, lookup) {
  const o = getter - BASE_CODE;
  let after = null;
  for (let p = o; p < o + GETTER_SPAN && after === null; p++) { const c = callAt(img, p); if (c && BASE_CODE + c.to === lookup) after = p + c.len; }
  if (after === null) fail(`buttonTable: ${h8(getter)} calls no ${h8(lookup)} in its first 0x${GETTER_SPAN.toString(16)} bytes`);
  const t = movA(img, after, GETTER_SPAN), loop = t && loopOf(img, t.at, LOOP_SPAN);
  if (!loop || (loop.size !== 16 && loop.size !== 12)) fail(`buttonTable: ${h8(getter)}'s table loop ${loop ? `steps ${loop.size}` : 'not found'}, want 12- or 16-byte rows`);
  return { table: t.value, size: loop.size, count: loop.count };
}
// The application's EV id -> event table (E143 0x6130a960): the one run of 8-byte {EV id < 0x1000, event 0x01..1f
// XXXXXX} rows that starts {_, 0x01000000}, {_, 0x01000001}, loaded by one `mov imm32,a0` whose loop counts the
// run's rows (`add 8,a0; cmp N,d1; lcs`). base: the image's run-time base. Throws on none, two, or a count that differs
export function evEventTable(img, base) {
  const found = [];
  const row = (o) => u32(img, o) < 0x1000 && (u32(img, o + 4) >>> 24) >= 1 && (u32(img, o + 4) >>> 24) < 0x20;
  for (let o = 0; o + 16 <= img.length; o += 4) {
    if (u32(img, o + 4) !== 0x01000000 || u32(img, o + 12) !== 0x01000001 || !row(o) || !row(o + 8)) continue;
    let n = 0;
    while (o + 8 * n + 8 <= img.length && row(o + 8 * n)) n++;
    found.push({ table: base + o, count: n });
  }
  if (found.length !== 1) fail(`evEventTable: ${found.length} runs of {EV id, event} rows from 0x01000000, want 1`);
  const [t] = found, b = [t.table & 255, t.table >>> 8 & 255, t.table >>> 16 & 255, t.table >>> 24];
  const loads = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) if (img[p + 1] === 0xdc && img[p + 2] === b[0] && img[p + 3] === b[1] && img[p + 4] === b[2] && img[p + 5] === b[3]) loads.push(p);
  if (loads.length !== 1) fail(`evEventTable: ${loads.length} loads of the table ${h8(t.table)}, want 1`);
  let count = null;
  for (let p = loads[0]; p < loads[0] + LOOP_SPAN && count === null; p++) {
    if (img[p] === 0x20 && img[p + 1] === 0x08 && img[p + 2] === 0xfa && img[p + 3] === 0xc9 && img[p + 6] === 0xd4) count = img[p + 4] | img[p + 5] << 8;
  }
  if (count !== t.count) fail(`evEventTable: the reader at ${h8(BASE_CODE + loads[0])} counts ${count} rows, the run has ${t.count}`);
  return { ...t, reader: BASE_CODE + loads[0] };
}
// The HFW's key table (E143 0x60dcc230): the one run of 8-byte {code, key id} rows from {0x0200000c, 1},
// {0x0201000c, 1}, ending at code 0, whose first word and address one function loads (`mov (T),d1; mov T,a1`: fc a5
// T, fc dd T) twice, the code -> id and the id -> code lookups. Throws on none or two
export function hfwKeyTable(img, base) {
  const found = [];
  for (let o = 0; o + 16 <= img.length; o += 4) {
    if (u32(img, o) !== 0x0200000c || u32(img, o + 4) !== 1 || u32(img, o + 8) !== 0x0201000c || u32(img, o + 12) !== 1) continue;
    let n = 0;
    while (o + 8 * n + 8 <= img.length && u32(img, o + 8 * n) !== 0) n++;
    found.push({ table: base + o, count: n });
  }
  if (found.length !== 1) fail(`hfwKeyTable: ${found.length} runs of {code, key id} rows from 0x0200000c, want 1`);
  const [t] = found, b = [t.table & 255, t.table >>> 8 & 255, t.table >>> 16 & 255, t.table >>> 24];
  let pairs = 0;
  for (let p = img.indexOf(0xfc); p >= 0 && p + 12 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] === 0xa5 && img[p + 6] === 0xfc && img[p + 7] === 0xdd && [0, 1, 2, 3].every((k) => img[p + 2 + k] === b[k] && img[p + 8 + k] === b[k])) pairs++;
  }
  if (pairs < 2) fail(`hfwKeyTable: ${pairs} loads of the table ${h8(t.table)} as mov (T),d1; mov T,a1, want 2`);
  return t;
}

// The settings store's default table for ids 0..N (E143 0x503da453: `cmp N,d0; bgt; ... asl2 d0; mov T,a0` and
// `mov (d0,a0),d2`): {table, last}, or null where the build has no reader of that form (E129, E130, E132, E133,
// E140, E142, E145). An entry is the raw value the store's blank reset starts from (docs/om1-settings-spec.md);
// a region row or a rule of the store can change it (E143's |o|, docs/hle-gaps/4.3.md 4.3.26). Throws on two readers
const DEFAULTS_READ = [0x81, 0x08, 0x1c, 0xa8, 0xc0, 0x13, 0xfa, 0xc8, null, null, 0xc1, 0x0d, 0x1d, 0x84, 0x54, 0xfc, 0xdc];
export function defaultsTable(img) {
  const hits = [];
  for (let p = img.indexOf(0x81); p >= 0 && p + DEFAULTS_READ.length + 4 <= img.length; p = img.indexOf(0x81, p + 1)) {
    if (DEFAULTS_READ.every((x, k) => x === null || img[p + k] === x)) hits.push(p);
  }
  if (hits.length > 1) fail(`defaultsTable: ${hits.length} default readers, want at most 1`);
  return hits.length ? { table: u32(img, hits[0] + 17), last: img[hits[0] + 8] | img[hits[0] + 9] << 8, reader: BASE_CODE + hits[0] } : null;
}

// The map of a body: {events, buttons, ev_event, hfw} and resolve(code) for a UI_IN code (0xXXXX or 0x0200XXXX):
// {ev, event, index, row, keys, default} (row: the button table's words after the index; keys: every key id the
// HFW's table gives the code; default: the default table's entry of the row's first setting; null where a step
// finds nothing). at: {lookup, getter, xlat} the places of E143's 0x5104d084, 0x5104bd2b and the code table
// 0x60e48e60 (data, run-time); base: the image's run-time base
export function buttonMap(img, { lookup, getter, xlat }, base) {
  const events = eventTable(img, lookup), buttons = buttonTable(img, getter, lookup);
  const ev_event = evEventTable(img, base), hfw = hfwKeyTable(img, base), defaults = defaultsTable(img);
  const d = (a) => a - base;
  const first = (table, n, size, key, val, want) => {
    for (let i = 0; i < n; i++) { const o = d(table) + size * i; if (u32(img, o + key) === want) return u32(img, o + val); }
    return null;
  };
  const xlatOf = (code) => { for (let o = d(xlat); u32(img, o); o += 8) if (u32(img, o) === code) return u32(img, o + 4); return null; };
  const hfwOf = (code) => { const k = []; for (let o = d(hfw.table); u32(img, o); o += 8) if (u32(img, o) === code) k.push(u32(img, o + 4)); return k; };
  const defaultOf = (sid) => (defaults && sid <= defaults.last ? u32(img, d(defaults.table) + 4 * sid) : null);
  const resolve = (c) => {
    const code = c < 0x10000 ? (0x02000000 | c) >>> 0 : c >>> 0;
    const ev = xlatOf(code);
    const event = ev === null ? null : first(ev_event.table, ev_event.count, 8, 0, 4, ev);
    const aliased = event === null || !events.alias ? event : first(events.alias.table, events.alias.count, 12, 4, 0, event) ?? event;
    const index = aliased === null ? null : first(events.table, events.count, 20, 0, 4, aliased);
    let row = null;
    if (index !== null) {
      for (let i = 0; i < buttons.count && row === null; i++) {
        const o = d(buttons.table) + buttons.size * i;
        if (u32(img, o) === index) row = Array.from({ length: buttons.size / 4 - 1 }, (_, k) => u32(img, o + 4 + 4 * k));
      }
    }
    return { ev, event, index, row, keys: hfwOf(code), default: row ? defaultOf(row[0]) : null };
  };
  return { events, buttons, ev_event, hfw, defaults, resolve };
}
