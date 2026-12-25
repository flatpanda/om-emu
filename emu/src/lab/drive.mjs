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
// MODE_RECVIEW's values: 0 none, 3 to 200 its time in 0.1 s (MODE_RECVIEW_0_3S .. _20S), 255 MODE_RECVIEW_AUTO (the
// playback opens). MODE_DRIVE's in the group: 0 MODE_DRIVE_NORMAL, 1 _SELF, 5 _SELF_CUSTOM (D, the value names)
export const RECVIEW_AUTO = 255, RECVIEW_UNIT_MS = 100, DRIVE_NORMAL = 0, DRIVE_SELF = 1, DRIVE_CUSTOM = 5;
// The members of the drive's records: MODE_TAKE (1 a sequential), MODE_CONTINUE_TAKE, MODE_CONTINUE_TAKE_SPEED_ONOFF,
// MODE_DRIVE and MODE_SELF_TIMER (s) (docs/om1-shutter-spec.md section 7 item 61: E143's names; the same first five
// values under the same codes on the others, X)
const TAKE = 0, DRIVE = 3, SELF_TIMER = 4, DRIVE_RECORD = 64;
const SELF_12S = [0, 0, 0, DRIVE_SELF, 12];                  // a record only the drive's groups hold
// MODE_SELF_CUSTOM_COUNT, _INTERVAL_TIMER (0.1 s) and _TIMER (s): three ids in a row with these allowed lists
const CUSTOM = [Array.from({ length: 10 }, (_, k) => k + 1), [5, 10, 20, 30], Array.from({ length: 30 }, (_, k) => k + 1)].map(String);
// The AE bracket: MODE_BRACKET_AE's group, the lowest whose records hold 5 frames of 1/3 EV (85 / 256) with no kind,
// and MODE_BRACKET_MENU, its switch. The bodies with MODE_AUTOBKT (5), the bracket in effect, take the AE group only
// with the switch on; on E143, E146, E147 and E148, which have no 5, the AE group alone is the bracket (X: the BKT
// sign on the shooting screen of E118, E130, E133, E142, E144 and E148, docs/hle-gaps/4.3.md 4.3.83)
const AE_5F_13EV = [5, 85, 0, 0, 0], BRACKET_MENU = { 475: 603, 476: 605 }, MODE_AUTOBKT = 5;
// The other functions of several frames, at one distance from the AE group's id on all nineteen bodies (D, with the
// names of the bodies that have them: MODE_MULTI_EXPOSURE_FRAME 266, MODE_BRACKET_PICT_ONOFF 404 and MODE_BRACKET_HDR
// 471 beside 475, or each one more), checked by their allowed lists. The ART bracket counts with the bracket's switch
// on, where the body has one (X: the BKT sign on E130 and E144 with it on, no change of the screen with it off); the
// HDR bracket (X: E130, the BKT sign and a quarter of the shots left with the switch off; HDR1 on E148) and Multiple
// Exposure (X: its sign on E118, E144 and E148; none on E130 and E133, where what the setting does is not read) count
// without it
const SEVERAL = { multi: [-209, '0,2'], art: [-71, '0,1'], hdr: [-4, null] };

// {drive, records, custom, bracket: {ae, menu, auto}}: the drive group's id (the lowest of those with a 12 s self
// timer's record: the others are the button's and the menu's subsets of it), its records by the value its getter
// answers, {take, drive, seconds}, and the custom self timer's count id (interval and timer follow it), and the
// bracket's ids, menu and auto null where the AE group alone decides, and SEVERAL's by name. image: the body's main
// block, base its address. Throws for no drive group, a value of two different records, no or two custom timers, an AE
// bracket or one of SEVERAL's settings elsewhere
export function driveIds(image, base = IMAGE_BASE, at = DESCRIPTORS) {
  const inImage = (a) => a >= base && a - base < image.length;
  const u16 = (a) => image[a - base] | image[a - base + 1] << 8, u32 = (a) => (u16(a) | u16(a + 2) << 16) >>> 0;
  const lists = new Map(), groups = new Map(), brackets = [], recorded = new Set();
  let auto = false;
  for (let a = at; inImage(a + RECORD - 1); a += RECORD) {
    const id = u16(a), allowed = u32(a + 4), values = u32(a + 8), bytes = u16(a + 12), size = u16(a + 14), type = image[a - base + 17];
    if (!inImage(allowed) || (values && !inImage(values))) break;               // the DB's end (setnames.mjs descriptorLists)
    if (type !== GROUP) {
      if (size === 1 && !lists.has(id)) lists.set(id, String(Array.from(image.subarray(allowed - base, allowed - base + bytes))));
      continue;
    }
    if (size !== DRIVE_RECORD || !values) continue;
    recorded.add(id);
    const recs = Array.from({ length: bytes / size }, (_, k) => [u32(values + 4 * k), Array.from({ length: 5 }, (_x, m) => u32(allowed + size * k + 4 * m))]);
    if (id === MODE_AUTOBKT) auto = true;
    if (recs.some(([, r]) => String(r) === String(AE_5F_13EV))) brackets.push(id);
    if (recs.some(([, r]) => String(r) === String(SELF_12S))) groups.set(id, [...(groups.get(id) ?? []), ...recs]);
  }
  if (!groups.size) throw new FirmwareError('S-RELSEQ: no drive group in the descriptor DB (a group with a 12 s self timer\'s record)');
  const drive = Math.min(...groups.keys()), records = new Map();
  for (const [value, r] of groups.get(drive)) {
    const rec = { take: r[TAKE], drive: r[DRIVE], seconds: r[SELF_TIMER] }, had = records.get(value);
    if (had && String(Object.values(had)) !== String(Object.values(rec))) throw new FirmwareError(`S-RELSEQ: two different records for the drive's value ${value} (group ${drive})`);
    records.set(value, rec);
  }
  const custom = [...lists.keys()].filter((id) => CUSTOM.every((list, k) => lists.get(id + k) === list));
  if (custom.length !== 1) throw new FirmwareError(`S-RELSEQ: ${custom.length} places for the custom self timer's three settings in the descriptor DB, want one`);
  const ae = Math.min(...brackets), menu = BRACKET_MENU[ae];
  if (menu === undefined) throw new FirmwareError(`S-RELSEQ: the AE bracket's group is ${brackets.length ? ae : 'none'} in the descriptor DB, want ${Object.keys(BRACKET_MENU).join(' or ')}`);
  const several = Object.fromEntries(Object.entries(SEVERAL).map(([k, [d, list]]) => {
    if (list === null ? !recorded.has(ae + d) : lists.get(ae + d) !== list) throw new FirmwareError(`S-RELSEQ: the setting ${ae + d} is not ${k}'s in the descriptor DB (its list ${lists.get(ae + d) ?? 'none'})`);
    return [k, ae + d];
  }));
  return { drive, records, custom: custom[0], bracket: { ae, menu: auto ? menu : null, auto: auto ? MODE_AUTOBKT : null, ...several } };
}
