// The strobe module's fill of a still's shot record where no flash fires, on the 16 bodies before the OM-1: Flash, the
// maker note's flash mode and the exposure as the strobe saw it. Read by the lab after its TAKE fills
// (src/lab/rec.mjs take_fills_old; docs/hle-gaps/4.7.md 4.7.74). D unless tagged; X: every form below is in the image it
// is for once.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt } from './facts-scan.mjs';
import { allAt, call } from './facts-takeold.mjs';

const D = (o) => h8(0x50000000 + o), any = (n) => Array(n).fill(null);
// strobeExif(img, request): request the function with which TAKE asks the strobe sequence (the TAKE rules' `strobe`).
// {fn, at, record, mode}: fn the fill; at the strobe's request in TAKE's context, which `request` builds
// (`mov a0,a2; mov AT,a3; add a0,a3`, E144 0x502a424c: 1708); record the offset of the shot record's pointer in it;
// mode, on E118 and E120, the word block of the flash's mode that the fill reads by d1.
// - the 13 after the E118 family: STB_SEQ's exposure calls it alone where neither the shoe nor the built-in tube is to fire
//   (E144 0x5016bac2..0x5016bae3, `mov a3,a0; call`: 0x50162b2a). Flash comes from a function of `fired` (E144
//   0x50162a1c: 16 where the strobe property 62 is 0, as it is with the flash mode off (X); else by setting 16 8 for 1,
//   24 for 0, 0 for another; plus 64 for red-eye; plus d0), whose end is the same on the 13: `and 1,d0; asl 6,d0; and
//   1,d3; or d3,d0; and 3,d2; asl 3,d2; or d2,d0; exthu d0; ret`. The fill is the one function that opens with the
//   request's keep, the record's load and that call with d0 0; the three others that call it are for a flash that fires
//   or was asked to
// - E122: the same place (0x502b67f7: 0x502abfe6) with Flash made in the fill: 8 for setting 16 at 1, else 16
// - E118 and E120: one function for every case (0x50294d8e, 0x50289fe2), d0 the select, which is 0 without a flash, a1 a
//   block it reads with bit 3 of the select alone, d1 the mode's words, `mov MODE,d1; call` (0x50295e93, 0x50296423).
//   Flash is 8 or 24 (0x50294fef..0x50295023)
const FLAGS_HEAD = [0x83, 0x80], FLAGS_END = [0xf8, 0xe0, 0x01, 0xf8, 0xc0, 0x06, 0xf8, 0xe3, 0x01, 0xf2, 0x1c, 0xf8, 0xe2, 0x03, 0xf8, 0xc2, 0x03, 0xf2, 0x18, 0x1c, 0xdf, 0xc0, 0x0c], FLAGS_SPAN = 0x60;
const LATER = [[0x43, 0x04, 0xf8, null, null, 0x00], [0x43, 0x08, 0xf8, 0x00, null, 0x0c, 0x42, 0x04, 0x00]];
const E122 = [0x43, 0x08, 0xf8, 0x00, null, 0x8a, 0x01, 0x42, 0x04, 0x80, 0x10, 0xdd];
const FAMILY = [0x47, 0x14, 0x43, 0x18, 0xf1, 0xe6, 0x82, 0x00, 0xf8, 0x92, 0x24, 0xdd, ...any(6), 0x58, null, 0x93, 0x28, null];
const RECORD_AT = 4, FAMILY_RECORD_AT = 22;
export function strobeExif(img, request) {
  const rule = 'strobeExif', q = request - 0x50000000;
  const one = (found, what) => {
    if (found.length !== 1) throw new Error(`${rule}: ${found.length} ${what}${found.length ? ` (${found.map(D).join(', ')})` : ''}, want one`);
    return found[0];
  };
  const m = [1, 2].find((k) => img[q + k] === 0x92 && [0x27, 0x2e].includes(img[q + k + 1]));
  if (m === undefined) throw new Error(`${rule}: the request ${D(q)} does not open with its place in TAKE's context`);
  const at = img[q + m + 2] | img[q + m + 3] << 8, made = (o, record, mode = null) => ({ fn: 0x50000000 + o, at, record: img[record], mode });
  const ends = allAt(img, FLAGS_END);
  if (ends.length) {
    const end = one(ends, 'ends of the function that makes Flash'), flags = allAt(img, FLAGS_HEAD, end - FLAGS_SPAN, end).at(-1);
    if (flags === undefined) throw new Error(`${rule}: no head of the function that ends at ${D(end)}`);
    const o = one(LATER.flatMap((f) => allAt(img, f, flags, flags + 0x400).filter((k) => call(img, k + f.length)?.to === flags)), `fills that open with the call of ${D(flags)}`);
    return made(o, o + RECORD_AT);
  }
  const own = allAt(img, E122);
  if (own.length) { const o = one(own, 'fills of E122\'s form'); return made(o, o + RECORD_AT); }
  const o = one(allAt(img, FAMILY), 'fills of the E118 family\'s form'), modes = new Set();
  for (let k = o; k < o + 0x4000; k++) if (call(img, k)?.to === o && bytesAt(img, k - 6, [0xfc, 0xcd])) modes.add(u32(img, k - 4));
  if (modes.size !== 1) throw new Error(`${rule}: the calls of ${D(o)} name ${modes.size} blocks of the flash's mode, want one`);
  return made(o, o + FAMILY_RECORD_AT, [...modes][0]);
}
