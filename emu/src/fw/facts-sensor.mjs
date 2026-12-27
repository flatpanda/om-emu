// The rules of facts.mjs for the camera driver's sensor timing (cam_param.c, cam_expcal.c).
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, findBytes, imageBase, oneAt } from './facts-scan.mjs';

// The timing of Live ND's sensor mode (src/lab/take.mjs S-UHSCAP, ndPeriod; docs/hle-gaps/4.3.md 4.3.101). Read on
// E143, E146 and E147, the bodies that have the first function; D, the same code on the three but for registers and
// addresses.
// - pick, the function that looks for a frame rate the exposure of a frame fits in (E143 0x5018cf28, E146 0x501918c5,
//   E147 0x5019950d), names the mode and everything the timing is made of: `mov MODE,d0; call VARIANT; mov d0,d2; call
//   REGS; mov d2,d0; mov a0,a3; call BLOCK`, ..., `mov (24,a3),d0; mov d3,a0; and 32767,d0; exthu d0; mov d0,(a2); mov
//   (16,a3),d0; and 32767,d0; exthu d0; mov d0,(4,a2); call NEED`
// - frame: VARIANT (0x5018ca44, which the driver itself calls for a request whose packet has the bit 1024, 0x5018cd25)
//   looks {variant, mode, rate, flag} up, entries of 12 bytes: first for the packet's rate, then, with the mode and
//   the flag alone, in a second table; the variant NONE, `mov NONE,a2` at its start, is as good as not listed. REGS
//   and BLOCK (0x5072fa24, 0x5072fa10) give the variant's sensor registers and its mode block, `call INDEX; extbu d0;
//   asl2 d0; mov TABLE,a0; mov (d0,a0),a0; ret`; INDEX is the variant less the first one, `mov FIRST,d2; mov d0,d1;
//   sub d2,d1; asl2 d1`. lines is the frame in lines (the registers' +16, 15 bits), line the line's time in 1/256
//   microseconds (the block's +16). The block names its mode (+4), the frames of the sensor to one of the picture
//   (+10) and a frame's microseconds (+12): they must make the table's rate and the lines' time, so the index is the
//   one the firmware takes
// - NEED (0x5016eb16) finds the mode's record, `call MODE_RECORD; mov a0,a1; mov a1,(KEEP,a3)`, a table of COUNT
//   entries of 92 bytes, and an exposure's lines, `call LINES`: top and low are the greatest and the least Tv (the
//   record's +10 and +12), blank the lines a frame keeps after an exposure (+14), and columns the two tables {lines,
//   ..} in steps of 1/16 EV from top down that LINES (0x5016c734) takes by the exposure's flag (0x5016ec5d)
// - calc, the calculation itself (0x5016d823, for a request with the bit 1024): `sub BLANK,FRAME; cmp ..; bhi` over
//   the frame as it is, else the exposure and the blank, in more than one frame past LIMIT lines
// Returns {pick, calc, mode, top, low, blank, columns, frame: [{lines, line} by the flag, for a request without a
// rate]}; undefined on a body without pick; throws where a part has another form or is there twice.
const PICK_HEAD = [0xf8, 0x97, 0x1a, 0xf1, 0xd1, 0xf8, 0x97, 0x18, 0xf8, 0x93, 0x1c, 0x1c, 0x42, 0x14, 0xa0, 0x78];
const PICK_FORM = [0x80, null, 0xcd, null, null, 0xf0, 0x20, 0x82, 0xdd, null, null, null, null, null, null, 0x88, 0x93, 0xdd];
const PICK_USE = [0xf8, 0x03, 0x18, 0xf1, 0xec, 0xfa, 0xe0, 0xff, 0x7f, 0x1c, 0x62, 0xf8, 0x03, 0x10, 0xfa, 0xe0, 0xff, 0x7f, 0x1c, 0xf8, 0x12, 0x04, 0xdd];
const PICK_SPAN = 0x140, VARIANT_SPAN = 0x60, VARIANT_LOOK = [0xfc, 0xdc, null, null, null, null, 0xdb, 0xf8, 0x08, 0x04, 0xf1, 0x9e, 0xc9], VARIANT_COUNT = [0x4c, 0x20, 0x0c, 0xaf, null, 0xd4];
const TABLE_GET = [0xdd, null, null, null, null, null, null, 0x14, 0x54, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x80, 0xdf];
const INDEX_FIRST = [0x81, 0xf1, 0x09, 0x55, 0xfc, 0xdc], INDEX_SPAN = 0x40;
const NEED_FORM = [0x93, 0xf8, 0x03, 0x04, 0xdd, null, null, null, null, null, null, 0x91, 0xfa, 0x37, null, null], NEED_LINES = 0x26;
const RECORD_FORM = [0x08, 0xfc, 0xdc, null, null, null, null, 0xdb, 0x74, 0xa1, 0xc8, null, 0x48, 0x20, 92, 0xaa, null, 0xd4], RECORD_BYTES = 92;
const LINES_STEP = [0x2a, 0x2b].map((r) => [r, 0x08, 0xf2, null, 0x80, 0x10, 0xf2]), LINES_COLUMN = [0xf8, null, 0x04, 0xfc, null, null, null, null, null, 0x1d, 0x55], LINES_SPAN = 0x90;
const CALC_FORMS = [
  [0x72, 0xf8, 0x64, 0x0e, 0x1a, 0xf1, 0x04, 0xa3, 0xc5, null, 0x72, 0xf1, 0x0c, 0xfc, 0x81],
  [0x76, 0xf8, 0x60, 0x0e, 0x1a, 0xf1, 0x01, 0xa7, 0xc5, null, 0x72, 0xf1, 0x0c, 0xfc, 0x81]];
const CALC_LIMIT = [[0x2d, 0xfe, 0x7f, 0xfc, 0x81, null, null, null, null, 0xe3, 0xa7, 0xc7], [0xe3, 0x2c, 0xfe, 0x7f, 0xa3, 0xc7]], CALC_SPAN = 0x60;
export function ndTiming(img) {
  const rule = 'ndTiming', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8, s16 = (o) => u16(o) << 16 >> 16;
  const heads = findBytes(img, PICK_HEAD);
  if (!heads.length) return undefined;
  if (heads.length > 1) throw new Error(`${rule}: ${heads.length} functions that pick a frame rate for an exposure (${heads.map(D).join(', ')}), want one`);
  const [pick] = heads, base = imageBase(img).base;
  const need = (o, what, by) => { if (o === null) throw new Error(`${rule}: no ${what} in ${D(by)}`); return o; };
  const form = (o, f, what) => { if (!bytesAt(img, o, f)) throw new Error(`${rule}: ${what} at ${D(o)} has another form`); return o; };
  const at = (a, what) => { const o = a - base; if (o < 0 || o >= img.length) throw new Error(`${rule}: ${what} ${h8(a)} is not in the image`); return o; };
  // the first of pick's three places that ask for a variant: the one its use follows
  const use = need(oneAt(img, PICK_USE, rule, 'uses of the registers', pick, pick + PICK_SPAN), 'use of the registers', pick);
  const ask = findBytes(img.subarray(pick, use), PICK_FORM).map((o) => pick + o);
  if (ask.length !== 1) throw new Error(`${rule}: ${ask.length} variants asked for before ${D(use)}, want one`);
  const [q] = ask, mode = img[q + 1], to = (o) => callAt(img, o).to;
  // the variants of the mode: the packet's rate, then the flag alone
  const variant = to(q + 2), looks = findBytes(img.subarray(variant, variant + VARIANT_SPAN), VARIANT_LOOK).map((o) => variant + o);
  if (looks.length !== 2) throw new Error(`${rule}: ${looks.length} tables of variants in ${D(variant)}, want two`);
  if (!bytesAt(img, variant + 7, [0x9a, null, 0x0c])) throw new Error(`${rule}: the number of no variant in ${D(variant)} has another form`);
  const none = img[variant + 8];
  const listed = looks.map((o, k) => {
    const end = need(oneAt(img, VARIANT_COUNT, rule, 'lengths of a table of variants', o, looks[k + 1] ?? o + VARIANT_SPAN), 'length of a table of variants', o);
    const count = img[end + 4], table = at(u32(img, o + 2), 'the table of variants');
    return Array.from({ length: count }, (_, i) => table + 12 * i).filter((e) => u32(img, e + 4) === mode).map((e) => ({ variant: u32(img, e), rate: u16(e + 8), flag: u16(e + 10) })).filter((e) => e.variant !== none);
  });
  const [regs, block] = [q + 8, q + 17].map((o) => form(to(o), TABLE_GET, 'the getter of a variant\'s table')), index = to(regs);
  if (to(block) !== index) throw new Error(`${rule}: the registers ${D(regs)} and the mode block ${D(block)} number the variants by two functions`);
  const f = need(oneAt(img, INDEX_FIRST, rule, 'first variants', index, index + INDEX_SPAN), 'first variant', index);
  const first = img[f - 2] === 0x8a ? img[f - 1] : img[f - 3] === 0x2e ? u16(f - 2) : null;
  if (first === null) throw new Error(`${rule}: the first variant at ${D(f)} has another form`);
  const entry = (get, v) => at(u32(img, at(u32(img, get + 11), 'a variant\'s table') + 4 * (v - first)), `the variant ${v}'s entry`);
  const timing = (v) => { const b = entry(block, v), r = entry(regs, v); return { of: u32(img, b + 4), frames: u16(b + 10), us: u16(b + 12), line: u16(b + 16), lines: u16(r + 16) & 0x7FFF }; };
  const rows = [...listed[0], ...listed[1].map((e) => ({ ...e, rate: 0 }))].map((e) => ({ ...e, ...timing(e.variant) }));
  for (const e of rows) {
    if (e.of !== mode || (e.rate && Math.abs(1e6 / (e.us * e.frames) - e.rate) >= 1) || Math.abs(e.lines * e.line / 256 / e.us - 1) > 0.001) throw new Error(`${rule}: the variant ${e.variant} of the mode ${mode} at ${e.rate} a second is the mode ${e.of}, ${e.frames} times ${e.us} microseconds of ${e.lines} lines of ${e.line} / 256`);
  }
  const frame = [0, 1].map((flag) => rows.filter((e) => !e.rate && e.flag === flag)).map((e, flag) => {
    if (e.length !== 1) throw new Error(`${rule}: ${e.length} variants of the mode ${mode} without a rate for the flag ${flag}, want one`);
    return { lines: e[0].lines, line: e[0].line };
  });
  // the mode's record and the lines of an exposure
  const want = form(to(use + PICK_USE.length - 1), NEED_FORM, 'the lines an exposure needs'), find = form(to(want + 4), RECORD_FORM, 'the search of the mode\'s record');
  const count = img[find + 16], list = at(u32(img, find + 3), 'the mode records'), recs = Array.from({ length: count }, (_, i) => list + RECORD_BYTES * i).filter((o) => u32(img, o) === mode);
  if (recs.length !== 1) throw new Error(`${rule}: ${recs.length} records of the mode ${mode}, want one`);
  const lines = to(want + NEED_LINES), step = LINES_STEP.map((s) => oneAt(img, s, rule, 'steps of an exposure', lines, lines + LINES_SPAN)).filter((o) => o !== null);
  if (step.length !== 1) throw new Error(`${rule}: the lines of an exposure ${D(lines)} count no steps of 1/16 EV`);
  const col = need(oneAt(img, LINES_COLUMN, rule, 'tables of lines', lines, lines + LINES_SPAN), 'table of lines', lines), by = at(u32(img, col + 5), 'the tables of lines') + 16 * mode;
  // the calculation
  const calcs = CALC_FORMS.map((c, k) => findBytes(img, c).filter((o) => oneAt(img, CALC_LIMIT[k], rule, 'limits of a frame', o, o + CALC_SPAN) !== null)).flat();
  if (calcs.length !== 1) throw new Error(`${rule}: ${calcs.length} calculations of the frame (${calcs.map(D).join(', ')}), want one`);
  return {
    pick: 0x50000000 + pick, calc: 0x50000000 + calcs[0], mode, top: s16(recs[0] + 10), low: s16(recs[0] + 12), blank: u16(recs[0] + 14), columns: [u32(img, by), u32(img, by + 4)],
    frame,
  };
}
