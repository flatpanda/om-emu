// What a release of several frames leaves in the shot's record and in REC's packet on the 16 bodies before the OM-1:
// HDR1 and HDR2, Multiple Exposure and the ART bracket (src/lab/rec.mjs old_several; docs/model-survey.md finding 219).
// Asked by the lab at the first such picture (src/fw/rules.mjs), so no table of bin/port.mjs holds it. The addresses in
// the comments are E144's, D unless tagged; X: every form below read once on each of the 16 images.
//
// severalFields(img): {kind, hdr, auto, frames, mode, on, list, size, fill, count, shots, lookup, modes}
// - hdr, kind: TAKE's shot-record fill writes the merge's kind byte 11 where the record's HDR kind (the property 59665:
//   1 HDR1, 2 HDR2, 3 a bracketing) is neither 0 nor 3: `add HDR,a0; movhu (a0),d0; cmp 0,d0; beq; movhu (a0),d0; cmp
//   3,d0; beq; [mov (n,sp),a0;] mov 11,d0; movbu d0,(KIND,a0)` (0x502a7e96..0x502a7eaa: +28808, +29456); on E145, E129
//   and E132 the field's address is `mov HDR,a0; add a2,a0`
// - auto, frames: the same fill's stores of Auto Gain (property 6225) and of the frames set (6209), each `mov ID,d0;
//   mov 0,a0; clr d1; call SETTINGS; mov dN,a0; movbu d0,(AT,a0)` (0x502a77d7: +28815, 0x502a77ea: +28814)
// - mode: the maker note's MultipleExposureMode (tag 0x101c, the table row 0x504f9fb8), whose bit 1 the EXIF set sets
//   where the property 10401 is 1: `mov MODE,a2; ..; mov 10401,d0; ..; call SETTINGS; cmp 1,d0; bne; movhu (a2),d0; or
//   2,d0; movhu d0,(a2)` (0x502a8578, 0x502a8585..0x502a859c: +7462; the E118 family's `add MODE,a3`)
// - on, list, fill: the same fill's call of the ART bracket's fill (record in a0): the switch (property 53649) at ON
//   and the list of the picture modes right behind it, entries of SIZE bytes whose first is the mode, entry 0 the
//   camera's own (0x502a8f84: +29488, +29490, 44). Two forms: `mov a0,(16,sp); mov 1,d0; movbu d0,(ON,a0); mov
//   38017,d0`, called with the switch on, and `mov a0,a3` or `mov a0,(4,sp)`, then `mov 53649,d0; ..; call SETTINGS;
//   movbu d0,(ON,a3)`, which returns with it off (E125 0x502b2d01: +24976); on E142 (0x503d1e61) `mov a0,(20,sp); cmp
//   0,a0; bne; ret; ..; mov 53649,d0; ..; mov (20,sp),a0; movbu d0,(ON,a0)`, the entry's place `udfu01 SIZE,d3; add
//   d0,d3`. SIZE is the fill's `udf00 SIZE,d0` (0x502a902c)
// - count: where REC_IMAGE's bracket entry takes the number of a merge's frames from the packet: `cmp 4108,d0; bne; mov
//   (n,sp),a0; movhu (COUNT,a0),d0; movbu d0,(m,a0)` (0x503f2af9: +236)
// - shots: the packet's list of a merge's shots, words, from which the Exif maker takes the one of the HDR kind for
//   Mode 4108 and the kind 11: `movbu (KIND,a0),d0; cmp 11,d0; bne; ..; exthu d0; asl2 d0; add SHOTS,a0; mov
//   (d0,a0),d0`, on the E118 family in a1 (0x503f928f..0x503f92c1: +56). lookup: TAKE's lookup of a shot's record,
//   called there next (0x503f92c3: 0x5029b9cb; id in d0, the record in a0)
// - modes: null, or on E118 and E120, whose bracket entry counts the ART bracket's frames in the packet and not in the
//   record, the packet's list of picture modes, halfwords up to a 0: `cmp 4106,d0; bne; mov (n,sp),a0; clr d1; add
//   MODES,a0; movhu (a0),d0; cmp d1,d0` (E118 0x504f2d25: +108)
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt, callAt } from './facts-scan.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null);
function allAt(img, pat, from = 0, to = img.length) {
  const at = [];
  for (let o = img.indexOf(pat[0], from); o >= 0 && o + pat.length <= to; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
  return at;
}

const KIND_MERGE = 11, HDR_REACH = 24;
const fill = (id) => [0x2c, id & 0xff, id >> 8, 0x90, 0x00, 0x04, 0xdd, ...any(6), 0xf1, null, 0xfa, 0x50];
const AUTO = fill(6225), FRAMES = fill(6209), SWITCH = [0xfc, 0xcc, 0x91, 0xd1, 0, 0, 0x90, 0x00, 0x04, 0xdd, ...any(6)];
const MULTI_ON = [0x2c, 0xa1, 0x28, 0x90, 0x00, 0x04, 0xdd, ...any(6)];
const LISTED = [0x43, 0x10, 0x80, 0x01, 0xfa, 0x50, null, null, 0xfc, 0xcc, 0x81, 0x94, 0, 0];
const CHECKED = [0x43, 0x14, 0xb0, 0x00, 0xc9, 0x05, 0xdf, 0xf0, null, 0x04, 0xfc, 0xcc, 0x91, 0xd1, 0, 0, 0x90, 0x00, 0xdd,
  ...any(6), 0x5c, 0x14, 0xfa, 0x50];
// (the place of the list's next entry)
const ENTRY = [0xf9, 0x00, null], ENTRY_CHECKED = [0xf9, 0x17, null, 0xe3], FILL_SPAN = 0x200;
const COUNT = [0xfa, 0xc8, 0x0c, 0x10, 0xc9, null, 0x5c, null];
const SHOTS = [[0x20, null, 0xf3, 0x00], [0x21, null, 0xf3, 0x01]], SHOTS_REACH = 0x50;
const MODES = [0xfa, 0xc8, 0x0a, 0x10, 0xc9, null, 0x5c, null, 0x04, 0x20, null, 0xf0, 0x60, 0xa4];
export function severalFields(img) {
  const rule = 'severalFields', u16 = (o) => img[o] | img[o + 1] << 8;
  const one = (found, what) => {
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} ${what}${found.length ? ` (${found.map((x) => D(x.o ?? x)).join(', ')})` : ''}, want one`);
    return found[0];
  };
  // TAKE's fill of the kind
  const kinds = [];
  for (const o of allAt(img, [0x80, KIND_MERGE, 0xfa])) {
    if (img[o + 3] !== 0x50 && img[o + 3] !== 0x52) continue;
    const c = o - (img[o - 2] === 0x5c ? 2 : 0);
    if (!bytesAt(img, c - 4, [0xa0, 3, 0xc8])) continue;
    for (let p = c - 4; p > c - HDR_REACH; p--) {
      const at = bytesAt(img, p, [0xfa, 0xd0]) ? p + 2 : img[p] === 0x24 && img[p + 3] === 0xf1 ? p + 1 : null;
      if (at !== null) { kinds.push({ o, kind: u16(o + 4), hdr: u16(at) }); break; }
    }
  }
  const { kind, hdr } = one(kinds, 'fills of the kind byte of an HDR merge\'s frame');
  const store = (form, what) => { const o = one(allAt(img, form), what); return u16(o + form.length); };
  const auto = store(AUTO, 'fills of Auto Gain'), frames = store(FRAMES, 'fills of a multiple exposure\'s frames');
  // MultipleExposureMode: the store's register, and what it was made of
  const marks = allAt(img, MULTI_ON).flatMap((o) => {
    const t = o + MULTI_ON.length + (img[o + MULTI_ON.length] === 0x14 ? 1 : 0), r = img[t + 5] & 3;
    if (!bytesAt(img, t, [0xa0, 0x01, 0xc9, null, 0xf0, 0x60 | r, 0xf8, 0xe4, 0x02, 0xf0, 0x70 | r])) return [];
    if (img[o - 13] === (0x24 | r) && bytesAt(img, o - 10, [0xf1])) return [{ o, at: u16(o - 12) }];
    return bytesAt(img, o - 11, [0xfa, 0xd0 | r]) ? [{ o, at: u16(o - 9) }] : [];
  });
  const mode = one(marks, 'marks of a multiple exposure in the maker note').at;
  // the ART bracket's fill
  const fills = [];
  for (const o of allAt(img, LISTED)) fills.push({ o, fill: o, on: u16(o + 6) });
  for (const o of allAt(img, CHECKED)) fills.push({ o, fill: o, on: u16(o + CHECKED.length), entry: ENTRY_CHECKED });
  for (const o of allAt(img, SWITCH)) {
    const s = o + SWITCH.length, own = bytesAt(img, s, [0xfa, 0x53]) ? s + 2 : bytesAt(img, s, [0x5c, 0x04, 0xfa, 0x50]) ? s + 4 : null;
    if (own === null) continue;
    const e = img[o - 1] === 0x93 ? o - 1 : bytesAt(img, o - 2, [0x43, 0x04]) ? o - 2 : null;
    if (e !== null) fills.push({ o, fill: e, on: u16(own) });
  }
  const f = one(fills, 'fills of the ART bracket\'s list'), next = allAt(img, f.entry ?? ENTRY, f.o, f.o + FILL_SPAN)[0];
  if (next === undefined) throw new Error(`${rule}: no size of an entry in the fill ${D(f.fill)} of the ART bracket's list`);
  const art = { on: f.on, list: f.on + 2, size: img[next + 2], fill: 0x50000000 + f.fill };
  // the packet's fields
  const counts = allAt(img, COUNT).flatMap((o) => {
    const p = o + COUNT.length;
    if (bytesAt(img, p, [0xfa, 0x60, null, 0x00, 0xfa, 0x50])) return [{ o, at: img[p + 2] }];
    return bytesAt(img, p, [0xf8, 0x60, null, 0xfa, 0x50]) ? [{ o, at: img[p + 2] }] : [];
  });
  const lists = allAt(img, [0xfa, 0x40, kind & 0xff, kind >> 8, 0xa0, KIND_MERGE, 0xc9]).flatMap((o) =>
    allAt(img, [0x1c, 0x54], o, o + SHOTS_REACH).filter((p) => SHOTS.some((s) => bytesAt(img, p + 2, s))).map((p) => ({ o: p, at: img[p + 3], lookup: callAt(img, p + 6)?.to })));
  const list = one(lists, 'lists of a merge\'s shots in the Exif maker');
  if (list.lookup === undefined) throw new Error(`${rule}: no lookup of a merge's shot at ${D(list.o)}`);
  const modes = allAt(img, MODES);
  return { kind, hdr, auto, frames, mode, ...art, count: one(counts, 'counts of a merge\'s frames in REC_IMAGE\'s bracket entry').at, shots: list.at, lookup: 0x50000000 + list.lookup, modes: modes.length ? img[one(modes, 'lists of picture modes in the packet') + 10] : null };
}

// mergeBracket(img): {flag, mode, mode_ref}, what TAKE's exposure calculation asks before it adds a merge frame's step to
// the plan, with its own limits after it: the byte flag, 1 between the start and the end of the bracket that TAKE_MAIN
// calls (0x504415c6, 0x50441657), and the phase byte, whose low four bits are to be 5 or 6 (0x50443eb8). `cmp 1,d0; bne;
// movbu (FLAG),d0; cmp 0,d0; beq; movbu (MODE),d0; call` (0x50441dbb..0x50441dcf: 0x62134e04, 0x62134a96); the E118
// family has no such byte, flag null, and the phase byte behind a pointer, mode_ref: `cmp 1,d0; bne; movbu (a2),d2; mov
// (MODE_REF),a0; extbu d3; movbu (a0),d0; call` (E118 0x505bb452..0x505bb461: 0x618acb00). The step is TAKE's table's by
// the frame's place and the HDR kind (0x50413641..0x50413657), in 1/256 EV: HDR1 -384 -128 128 384, HDR2 -512 -128 128
// 512, on the E118 family -256 0 256 512 and -512 0 512 1024 (X, read in a session of each of the 16)
const FLAGGED = [0xa0, 0x01, 0xc9, null, 0xfc, 0xa8, ...any(4), 0xa0, 0x00, 0xc8, null, 0xfc, 0xa8, ...any(4)];
const PHASED = [0xa0, 0x01, 0xc9, null, 0xf0, 0x4a, 0xfc, 0xa0, ...any(4), 0x17, 0xf0, 0x40];
const EXPOSES = [0x81, 0xf8, 0xe1, 0x0f, 0xa5, 0x05, 0xc8, null, 0x00, 0xa5, 0x06];            // (the phase's test)
export function mergeBracket(img) {
  const u32 = (o) => (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0;
  const tests = (form) => allAt(img, form).filter((o) => { const c = callAt(img, o + form.length); return c && bytesAt(img, c.to, EXPOSES); });
  const flagged = tests(FLAGGED), phased = tests(PHASED);
  if (flagged.length + phased.length !== 1) throw new Error(`mergeBracket: ${flagged.length + phased.length} tests of the bracket of HDR1's and HDR2's frames in the exposure calculation, want one`);
  return flagged.length ? { flag: u32(flagged[0] + 6), mode: u32(flagged[0] + 16), mode_ref: null } : { flag: null, mode: null, mode_ref: u32(phased[0] + 8) };
}

// mergedExposure(img): {tv, tv_range, av, av_range, step, sv, ev}, or null on the E118 family: the record's fields from
// which REC_IMAGE makes the exposure of a merge's file, at the kind 11 and the HDR kinds 1 and 2, over the ones the
// EXIF set left: `movhu (LOW,a0),d1; add TV,a2; movhu (a2),d0; movhu (HIGH,a0),d2; mov a0,a3; add STEP,a3; ..; call`
// (the conversion to the Exif time, 0x503ffedb..0x503ffefc), Av's the same with TV + 2, the ISO's from TV + 4, and the
// exposure compensation's `movhu (EV,a0),d0; exth d1` (0x503fff46). TAKE's fill writes the first three there from what
// the plan was as the bracket started (0x50443608..0x50443624, D)
const MERGED = [0xfa, 0x64, null, null, 0xfa, 0xd2, null, null, 0xf0, 0x62, 0xfa, 0x68, null, null, 0x93, 0xfa, 0xd3];
const MERGED_AV = [[0xfa, 0x68, null, null, 0xfa, 0x64], [0x5c, 0x08, 0xf0, 0x67, 0xfa, 0x60], [0x5c, 0x0c, 0xf0, 0x67, 0xfa, 0x60]], MERGED_SPAN = 0x78;
export function mergedExposure(img) {
  const at = allAt(img, MERGED), u16 = (o) => img[o] | img[o + 1] << 8;
  if (!at.length) return null;
  if (at.length !== 1) throw new Error(`mergedExposure: ${at.length} writes of a merged file's exposure, want one`);
  const o = at[0], tv = u16(o + 6), next = (forms) => {
    const p = forms.flatMap((f) => allAt(img, f, o + MERGED.length, o + MERGED_SPAN).map((q) => q + f.length));
    if (p.length !== 1) throw new Error(`mergedExposure: ${p.length} places behind ${D(o)} for the limits of Av or the compensation, want one`);
    return p[0];
  };
  const a = next(MERGED_AV.slice(0, 1)), e = next(MERGED_AV.slice(1));
  return { tv, tv_range: [u16(o + 2), u16(o + 12)], av: tv + 2, av_range: [u16(a), u16(a - 4)], step: u16(o + MERGED.length), sv: tv + 4, ev: u16(e) };
}
