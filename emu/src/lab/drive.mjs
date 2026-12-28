// The settings S-RELSEQ's release follows (camapp.mjs, control camapp 1; docs/hle-gaps/4.3.md 4.3.83): the drive's
// group, the custom self timer's three settings and the AE bracket's, found in the body's descriptor DB, since their
// ids differ (the drive is 3265 on eight of the nineteen bodies, 2075, 2081 or 3281 on the others; the custom timer
// starts at 468 or 469, the AE bracket at 475 or 476). D, X. The rec view's time (19) and the shutter time (4) have one
// id on every body (their names in the block of names of the bodies that have one: MODE_RECVIEW, MODE_SHUTTER;
// src/fw/setnames.mjs).
import { A, IMAGE_BASE } from '../fw/model.mjs';
import { FirmwareError } from './hle.mjs';

const DESCRIPTORS = A(0x60615DE4), RECORD = 20, GROUP = 6;
export const MODE_SHUTTER = 4, MODE_RECVIEW = 19;
// MODE_SHUTTER's values that are no time: BULB, LIVE TIME and LIVE COMP, at the dial's B or, on the bodies without
// one, past 60 s in M (X: E130 and E122; docs/hle-gaps/4.3.md 4.3.76 for E143's)
export const SHUTTER_BULB = -32768, SHUTTER_TIME = 32767, SHUTTER_COMP = -32767;
// An exposure that the shutter keys end, and no shutter time: which of the three by MODE_EXPOSE (setting 24 on the 19
// bodies, X) and MODE_SHUTTER, as the application's own tests have it (D, their places in src/fw/facts-live.mjs): 6 (M,
// and the dial's B) with MODE_SHUTTER's value, or a value of the dial's AP or the scene modes: MODE_EXPOSE_BULB,
// _LIVE_TIME_SPECIAL, _LIVE_COMPOSITE, _LIVE_COMPOSITE_SCN and _LIVE_COMPOSITE_SPECIAL
const MODE_EXPOSE = 24, EXPOSE_MANUAL = 6;
const OPEN_MODES = new Map([[58, 'BULB'], [210, 'LIVE TIME'], [200, 'LIVE COMP'], [204, 'LIVE COMP'], [209, 'LIVE COMP']]);
const OPEN_SHUTTERS = new Map([[SHUTTER_BULB, 'BULB'], [SHUTTER_TIME, 'LIVE TIME'], [SHUTTER_COMP, 'LIVE COMP']]);
// {kind, what: its name with the setting that makes it one, plan: whether its mode sets the exposure}, or null; get: a
// setting's value by its id
export function openExposure(get) {
  const mode = get(MODE_EXPOSE), tv = (get(MODE_SHUTTER) << 16) >> 16, special = OPEN_MODES.get(mode);
  const kind = special ?? (mode === EXPOSE_MANUAL ? OPEN_SHUTTERS.get(tv) : undefined);
  if (!kind) return null;
  const by = special ? `MODE_EXPOSE, setting ${MODE_EXPOSE}, ${mode}` : `MODE_SHUTTER, setting ${MODE_SHUTTER}, ${tv}`;
  return { kind, what: `a ${kind} shot (${by})`, plan: !!special };
}
// MODE_RECVIEW's values: 0 none, 3 to 200 its time in 0.1 s (MODE_RECVIEW_0_3S .. _20S), 255 MODE_RECVIEW_AUTO (the
// playback opens). MODE_DRIVE's in the group: 0 MODE_DRIVE_NORMAL, 1 _SELF, 5 _SELF_CUSTOM (D, the value names)
export const RECVIEW_AUTO = 255, RECVIEW_UNIT_MS = 100, DRIVE_NORMAL = 0, DRIVE_SELF = 1, DRIVE_CUSTOM = 5;
// The members of the drive's records: MODE_TAKE (1 a sequential), MODE_CONTINUE_TAKE, MODE_CONTINUE_TAKE_SPEED_ONOFF,
// MODE_DRIVE and MODE_SELF_TIMER (s) (docs/om1-shutter-spec.md section 7 item 61: E143's names; the same first five
// values under the same codes on the others, X)
const TAKE = 0, CONTINUE = 1, DRIVE = 3, SELF_TIMER = 4, DRIVE_RECORD = 64, MEMBERS = 16, NO_MEMBER = 3200;
const SELF_12S = [0, 0, 0, DRIVE_SELF, 12];                  // a record only the drive's groups hold
// MODE_SELF_CUSTOM_COUNT, _INTERVAL_TIMER (0.1 s) and _TIMER (s): three ids in a row with these allowed lists
const CUSTOM = [Array.from({ length: 10 }, (_, k) => k + 1), [5, 10, 20, 30], Array.from({ length: 30 }, (_, k) => k + 1)].map(String);
// The AE bracket: MODE_BRACKET_AE's group, the lowest whose records hold 5 frames of 1/3 EV (85 / 256) with no kind,
// and MODE_BRACKET_MENU, its switch. The bodies with MODE_AUTOBKT (5), the bracket in effect, take the AE group only
// with the switch on; on E143, E146, E147 and E148, which have no 5, the AE group alone is the bracket (X: the BKT
// sign on the shooting screen of E118, E130, E133, E142, E144 and E148, docs/hle-gaps/4.3.md 4.3.83)
const AE_5F_13EV = [5, 85, 0, 0, 0], MODE_AUTOBKT = 5;
// The HDR bracket: MODE_BRACKET_HDR's records are {frames, step (EV x 256), kind}, the kind 3 a bracketing (a file a
// frame), 1 and 2 HDR1 and HDR2, four frames merged into one file. MODE_AUTOBKT holds each under the same value as
// {frames, step, 4, kind}, 4 where the AE bracket's have 1 (D, the 15 bodies with it). Both groups are found by the
// setting's own id
const HDR_BRACKETING = 3, AUTO_HDR = 4;
export const HDR_BRACKET = 'MODE_BRACKET_HDR';
// The property of each setting: a table of rows {u16 property, u16 index}, one a setting id, in the main block (E143
// 0x606217e4, E144 0x60514fec; D). A property has one number on all nineteen bodies where the setting's id differs
// (MODE_CONTINUE_TAKE_SPEED_LOW is 428 or 429, its property 30658), so the settings below are named by theirs, with
// the names E143's and E144's name tables give their ids. The table is found by three rows whose ids are the same on
// each body, MODE_DRIVE 0, MODE_AUTOBKT 5 and MODE_SELF_TIMER 87: once in each block (X)
const PROPERTY_ROWS = [[0, 32897], [5, 33409], [87, 36449]], PROPERTY_IDS = 2300;
// of the drive's members: MODE_ELECTRIC_SHUTTER_ONOFF, MODE_PIXSHIFT_SR (High Res Shot), MODE_ZERO_TIME_LAG (Pro
// Capture)
const MEMBER = { silent: 61697, highres: 61633, procap: 21489 }, HANDHELD = 7729;   // (HANDHELD: MODE_PIXSHIFT_SR_HANDHELD)
// The frames a second x 10 of a sequential drive, mechanical and electronic: MODE_CONTINUE_TAKE_SPEED_LOW / _HIGH and
// MODE_ELECTRIC_SHUTTER_SPEED_LOW / _HIGH, the four TAKE's own choice reads (E144 0x502a5448, E143 0x503b96ff; D; the
// value names: 100 CONTINUE_TAKE_SPEED_10FPS), and the frame limiters, _LIMIT_LOW / _HIGH with their _ONOFF
const SPEED = { low: [30658, 61762], high: [30674, 61778] };
const LIMIT = { low: [[21697, 21714], [21633, 21650]], high: [[21729, 21746], [21665, 21682]] };
// Pro Capture's own settings, of its record's row: MODE_ZERO_TIME_LAG_SPEED_LOW / _HIGH, which TAKE's speed choice reads
// before the electronic shutter's (E144 0x502a5470 and 0x502a5454; D), _LIMIT_LOW / _HIGH with their _ONOFF, and
// _BUFFER_LOW / _HIGH, the pre-shutter frames (E144 0x50297cc1, 0x50297c7f; E145 0x5027e716, 0x5027e71b; D). The
// descriptor DB has not all of them, though the store does (X), so they are taken by the property table alone
const PROCAP = { low: [21506, [21537, 21554], 21602], high: [21522, [21569, 21586], 21618] };
export const CONTINUE_LOW = 0, CONTINUE_HIGH = 2;              // MODE_CONTINUE_TAKE: _NORMAL, _HIGH_SPEED (the value names)
const BRACKET_MENU = 37873;                                    // MODE_BRACKET_MENU
const BULB_LIMIT = 39586;                                      // MODE_BULB_LIMITTER, in minutes (E144 0x502a4856)
const HDR_PROPERTY = 56785;
// Multiple Exposure's Auto Gain (E144 0x502a77d7), and whether the application has one on (0x502a8585; X: 1 with the
// frames set at 2, on E129, E132 and E145, whose menus have no row for it, 0)
export const MULTI_AUTO = 6225, MULTI_ON = 10401, MULTI_SET = 6209;
// Focus BKT: its switch, its number of shots, MODE_BRACKET_MF, where the application puts that number as the bracket
// goes on (read by the AF library's plan on E144, which on E148 reads the switch itself; D), and its charge time (ms)
export const FOCUS_BRACKET = 'MODE_BRACKET_MF_ONOFF', MULTI_FRAMES = 'MODE_MULTI_EXPOSURE_FRAME';
const FOCUS = { onoff: 36241, shots: 36274, taken: 38626, charge: 62274 };
// The other settings that make S2 more than one picture: [name, property, the property of its row in the bracket menu]
const OTHERS = [['MODE_BRACKET_WB', 35217, 59777], ['MODE_BRACKET_WB_G', 38737, 59825], ['MODE_BRACKET_ISO', 40401, 59745],
  ['MODE_BRACKET_FL', 38593, 59873], ['MODE_BRACKET_PICT_ONOFF', 53649, 59905], [HDR_BRACKET, HDR_PROPERTY, null],
  [FOCUS_BRACKET, FOCUS.onoff, null], ['MODE_FOCUS_STACKING_ONOFF', 37665, null], [MULTI_FRAMES, MULTI_SET, null]];
// REC_IMAGE's own loop makes the frames of these three from one shot (docs/hle-gaps/4.3.md 4.3.70)
export const REC_BRACKETS = ['MODE_BRACKET_WB', 'MODE_BRACKET_WB_G', 'MODE_BRACKET_ISO'];
// What a refusal calls three of them. The ART bracket counts with the bracket's switch on, where the body has one (X: the
// BKT sign on E130 and E144 with it on, no change of the screen with it off); the HDR bracket (X: E130, the BKT sign and
// a quarter of the shots left with the switch off; HDR1 on E148) and Multiple Exposure (X: its sign on E118, E144 and
// E148; none on E130 and E133, where it counts at the dial's AP alone: camapp.mjs multi_unasked) count without it
export const ART_BRACKET = 'MODE_BRACKET_PICT_ONOFF';
export const REFUSED_AS = { [ART_BRACKET]: 'an ART bracket', [HDR_BRACKET]: 'an HDR bracket', [MULTI_FRAMES]: 'a multiple exposure' };

// The setting id of a property (index 0) by the image's table, or null
export function settingIds(image, base = IMAGE_BASE) {
  const u16 = (o) => image[o] | image[o + 1] << 8, found = [];
  const row = (o, id, property) => u16(o + 4 * id) === property && u16(o + 4 * id + 2) === 0;
  const last = image.length - 4 * PROPERTY_IDS;
  for (let o = (4 - base % 4) % 4; o < last; o += 4) if (PROPERTY_ROWS.every(([id, p]) => row(o, id, p))) found.push(o);
  if (found.length !== 1) throw new FirmwareError(`S-RELSEQ: ${found.length} places for the settings' property table in the main block, want one`);
  return (property) => { for (let id = 0; id < PROPERTY_IDS; id++) if (row(found[0], id, property)) return id; return null; };
}

// {drive, records, custom, speed, limit, bracket: {ae, menu, auto, frames, hdr}, focus, others}: the drive group's id
// (the lowest of those with a 12 s self timer's record: the others are the button's and the menu's subsets of it), its
// records by the value its getter answers, {take, drive, seconds, cont (MODE_CONTINUE_TAKE), silent, highres, procap};
// the custom self timer's count id (interval and timer follow it); bulb_limit: the bulb limit's id or null; speed:
// {low, high}, the ids [mechanical, electronic]; limit: the same, each [switch, count] or null; procap: {low, high},
// Pro Capture's {speed, limit, buffer}, ids or null; highres: the setting that has High Res Shot in effect, the
// drive's member or, on E148, which has no such drive, MODE_PIXSHIFT_SR_MENU's alone; handheld: its handheld form's
// switch, or null (E125, E137); the bracket's ids, menu
// and auto null where the AE group alone decides, and its values' {count, step (EV x 256)}; hdr: MODE_BRACKET_HDR's id,
// its bracketings by their value, {count, step, hdr: true}, merges, the values of HDR1 and HDR2 with their names, and
// merged, their records, {count, step, hdr: true, merge: the name}; multi_auto, multi_on: Multiple
// Exposure's Auto Gain and its switch; focus: Focus BKT's ids (FOCUS); others: [name, id, the bracket menu's id or
// null]. image: the body's main block, base its address. Throws for no drive group, a value of two different records,
// no or two custom timers, no member list of the drive's group, an AE bracket elsewhere than its property's setting, or
// an HDR bracket that MODE_AUTOBKT holds otherwise
export function driveIds(image, base = IMAGE_BASE, at = DESCRIPTORS) {
  const inImage = (a) => a >= base && a - base < image.length;
  const u16 = (a) => image[a - base] | image[a - base + 1] << 8, u32 = (a) => (u16(a) | u16(a + 2) << 16) >>> 0;
  const lists = new Map(), groups = new Map(), brackets = new Map(), rows = new Map(), known = new Set();
  let auto = false;
  for (let a = at; inImage(a + RECORD - 1); a += RECORD) {
    const id = u16(a), allowed = u32(a + 4), values = u32(a + 8), bytes = u16(a + 12), size = u16(a + 14), type = image[a - base + 17];
    if (!inImage(allowed) || (values && !inImage(values))) break;               // the DB's end (setnames.mjs descriptorLists)
    known.add(id);
    if (type !== GROUP) {
      if (size === 1 && !lists.has(id)) lists.set(id, String(Array.from(image.subarray(allowed - base, allowed - base + bytes))));
      continue;
    }
    if (size !== DRIVE_RECORD || !values) continue;
    const recs = Array.from({ length: bytes / size }, (_, k) => [u32(values + 4 * k), Array.from({ length: MEMBERS }, (_x, m) => u32(allowed + size * k + 4 * m))]);
    const is = (want) => recs.some(([, r]) => String(r.slice(0, want.length)) === String(want));
    if (id === MODE_AUTOBKT) auto = true;
    if (!rows.has(id)) rows.set(id, recs);
    if (is(AE_5F_13EV)) brackets.set(id, [...(brackets.get(id) ?? []), ...recs]);
    if (is(SELF_12S)) groups.set(id, [...(groups.get(id) ?? []), ...recs]);
  }
  if (!groups.size) throw new FirmwareError('S-RELSEQ: no drive group in the descriptor DB (a group with a 12 s self timer\'s record)');
  const drive = Math.min(...groups.keys()), records = new Map(), idOf = settingIds(image, base);
  // a setting the descriptor DB has (the property table names more on some bodies)
  const id = (property) => { const x = property === null ? null : idOf(property); return x !== null && known.has(x) ? x : null; };
  const places = memberPlaces(image, base, drive, idOf), on = (r, k) => (places[k] === null ? 0 : r[places[k]]);
  for (const [value, r] of groups.get(drive)) {
    const rec = { take: r[TAKE], drive: r[DRIVE], seconds: r[SELF_TIMER], cont: r[CONTINUE], silent: on(r, 'silent'), highres: on(r, 'highres'), procap: on(r, 'procap') }, had = records.get(value);
    if (had && String(Object.values(had)) !== String(Object.values(rec))) throw new FirmwareError(`S-RELSEQ: two different records for the drive's value ${value} (group ${drive})`);
    records.set(value, rec);
  }
  const custom = [...lists.keys()].filter((id) => CUSTOM.every((list, k) => lists.get(id + k) === list));
  if (custom.length !== 1) throw new FirmwareError(`S-RELSEQ: ${custom.length} places for the custom self timer's three settings in the descriptor DB, want one`);
  const ae = brackets.size ? Math.min(...brackets.keys()) : null, menu = id(BRACKET_MENU);
  if (ae === null || menu === null) throw new FirmwareError(`S-RELSEQ: the AE bracket's group is ${ae ?? 'none'}, its switch ${menu ?? 'none'} in the descriptor DB`);
  const frames = new Map(brackets.get(ae).map(([value, r]) => [value, { count: r[0], step: r[1] }]));
  const hdr = hdrBracket(id(HDR_PROPERTY), rows, auto);
  const pair = (l) => { const p = l.map(id); return p.includes(null) ? null : p; };
  return { drive, records, custom: custom[0], bulb_limit: id(BULB_LIMIT), speed: { low: SPEED.low.map(id), high: SPEED.high.map(id) },
    limit: { low: LIMIT.low.map(pair), high: LIMIT.high.map(pair) },
    highres: idOf(MEMBER.highres), handheld: idOf(HANDHELD),
    procap: Object.fromEntries(Object.entries(PROCAP).map(([row, [speed, limit, buffer]]) =>
      [row, { speed: idOf(speed), limit: limit.map(idOf), buffer: idOf(buffer) }])),
    multi_auto: idOf(MULTI_AUTO), multi_on: idOf(MULTI_ON),
    bracket: { ae, menu: auto ? menu : null, auto: auto ? MODE_AUTOBKT : null, frames, hdr },
    focus: Object.fromEntries(Object.entries(FOCUS).map(([k, p]) => [k, idOf(p)])),                      // (two have no descriptor)
    others: OTHERS.map(([name, p, m]) => [name, id(p), auto ? id(m) : null]).filter(([, x]) => x !== null) };
}

// bracket.hdr of driveIds: MODE_BRACKET_HDR's records (its id, rows the groups' records), or null without the setting
function hdrBracket(id, rows, auto) {
  if (id === null || !rows.has(id)) return null;
  const frames = new Map(), merges = new Map(), merged = new Map();
  for (const [value, [count, step, kind]] of rows.get(id)) {
    if (kind === HDR_BRACKETING) frames.set(value, { count, step, hdr: true });
    else if (count) { merges.set(value, `HDR${kind}`); merged.set(value, { count, step, hdr: true, merge: `HDR${kind}` }); }
    if (auto && count && String(new Map(rows.get(MODE_AUTOBKT)).get(value)?.slice(0, 4)) !== String([count, step, AUTO_HDR, kind])) {
      throw new FirmwareError(`S-RELSEQ: MODE_AUTOBKT (setting ${MODE_AUTOBKT}) does not hold the HDR bracket ${value} (setting ${id}) under its value`);
    }
  }
  return { id, frames, merges, merged };
}

// The places in the drive's records of the members of MEMBER, null for one the group has not: from the group's row of
// member ids, {u16 group, u16 member[16]} (E143 0x605c3518, E144 0x6046c30c; D), found by its first five members
function memberPlaces(image, base, drive, idOf) {
  const u16 = (o) => image[o] | image[o + 1] << 8, head = [drive, idOf(33681), idOf(34225), idOf(39425), 0, 87], found = [];
  for (let o = 0; o + 2 * (MEMBERS + 1) <= image.length; o += 2) if (head.every((v, k) => u16(o + 2 * k) === v)) found.push(o);
  if (found.length !== 1) throw new FirmwareError(`S-RELSEQ: ${found.length} member lists of the drive's group ${drive}, want one`);
  const ids = Array.from({ length: MEMBERS }, (_, k) => u16(found[0] + 2 + 2 * k)), end = ids.indexOf(NO_MEMBER);
  if (end >= 0) ids.length = end;
  return Object.fromEntries(Object.entries(MEMBER).map(([k, p]) => { const x = ids.indexOf(idOf(p)); return [k, x < 0 ? null : x]; }));
}
