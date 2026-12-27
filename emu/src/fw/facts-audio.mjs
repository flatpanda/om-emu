// The rules of facts.mjs' kind for the sound IC's driver, asked at a session's start (src/lab/audiohw.mjs, through
// ruleOf); a subject of its own, as facts.mjs asks for. Addresses are E143's.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { N4, bytesAt, imageBase } from './facts-scan.mjs';

// The sound IC's reset values and the driver's shadow of its registers (docs/hle-gaps/4.5.md 4.5.9): the driver's init
// (the copy at 0x50a63660) and its power-off, after the list (0x50a63840), copy halfwords from a table of the image to
// the shadow (D): `mov TABLE,a1; mov SHADOW,a0; mov -(COUNT + 1),d1; setlb; movhu (a1),d0; add 2,a1; movhu d0,(a0);
// add 2,a0; inc d1; lne`. With COUNT 768 E143, E146, E147, E134, E137, E139, E144 and E148 have such copies, all of a
// body with one table and one shadow, and the other bodies have none (X): their sound IC is another (I). Null for them.
const RESET_COPY = [0xfc, 0xdd, ...N4, 0xfc, 0xdc, ...N4, 0x2d, 0xff, 0xfc, 0xdb, 0xf0, 0x61, 0x21, 0x02, 0xf0, 0x70, 0x20, 0x02, 0x44, 0xd9];
export const SOUND_IC_REGS = 768;
export function soundIcReset(img) {
  const rule = 'soundIcReset', at = [];
  for (let o = img.indexOf(RESET_COPY[0]); o >= 0; o = img.indexOf(RESET_COPY[0], o + 1)) if (bytesAt(img, o, RESET_COPY)) at.push(o);
  if (!at.length) return null;
  const [table, shadow] = [2, 8].map((k) => u32(img, at[0] + k)), off = table - imageBase(img).base;
  if (at.some((o) => u32(img, o + 2) !== table || u32(img, o + 8) !== shadow)) throw new Error(`${rule}: the copies of ${SOUND_IC_REGS} halfwords at ${at.map((o) => h8(0x50000000 + o)).join(', ')} are not all of one table to one place`);
  if (off < 0 || off + 2 * SOUND_IC_REGS > img.length) throw new Error(`${rule}: the table ${h8(table)} is not in the image`);
  return { table, shadow };
}
// the table's values, register 0 first
export function soundIcResetValues(img, { table }) {
  const o = table - imageBase(img).base;
  return Uint16Array.from({ length: SOUND_IC_REGS }, (_, i) => img[o + 2 * i] | img[o + 2 * i + 1] << 8);
}

// The end interrupt of a PER_SIO channel (docs/hle-gaps/4.5.md 4.5.9; E143's addresses, D): the channel's unit is the
// first byte of its pair at (0xa32c9e48) (0x5005f3dc), and the unit's row {level, IRQ, handler} of the table
// 0x6011bc18 is what its init (0x5005d66f) and the choice of its core (0x5005f48d -> 0x5005d6db) give the kernel's
// 0x5002e84e. The handler calls one function with the unit, 0x5005e8db, for the receive's and the transmit's end. As
// {units: the word that points at the pairs, table, and rows, set: the choice reads whether the unit is in use through
// the pointer at rows, (0xa32c9868), which PER_SIO's init 0x5005d5c7 loads from set, (0xa32c9e4c)}; null where the
// image has not this code.
const UNIT_OF = [0x14, 0xfc, 0xa0, ...N4, 0xe0, 0xf4, 0x00, 0xde, 0x00, 0x00, 0xfc, 0xa0, ...N4, 0xde, 0x00, 0x00];
const UNIT_CORE = [0xfc, 0xa0, ...N4, 0x82, 0x16, 0x87, 0x89, 0x55, 0xf1, 0x09, 0xf4, 0x14, 0xa5, 0x01];
const UNIT_ROW = [0xf9, 0x16, 0x0c, 0xf1, 0xea, 0x98, 0xfc, 0xd0, ...N4, 0xf8, 0x00, 0x04, 0x74, 0xf8, 0x20, 0x08, 0xf1, 0xed];
export function sioUnits(img) {
  const values = (pattern, at) => {
    const out = new Set();
    for (let o = img.indexOf(pattern[0]); o >= 0; o = img.indexOf(pattern[0], o + 1)) if (bytesAt(img, o, pattern)) out.add(u32(img, o + at));
    return [...out];
  };
  const found = { units: values(UNIT_OF, 3), table: values(UNIT_ROW, 8), rows: values(UNIT_CORE, 2), set: values(UNIT_OF, 15) }, n = Object.entries(found).map(([k, v]) => `${k} ${v.length}`);
  if (Object.values(found).some((v) => !v.length)) return null;
  if (Object.values(found).some((v) => v.length !== 1)) throw new Error(`sioUnits: not one place of each: ${n.join(', ')}`);
  return Object.fromEntries(Object.entries(found).map(([k, [v]]) => [k, v]));
}
// a unit's {irq, handler: the function its interrupt's handler calls with it (a run-time address)}: the handler is
// `add -4,sp; mov UNIT,d0; call FN; ret`
export function sioUnitIrq(img, { table }, unit) {
  const { base } = imageBase(img), row = table + 12 * unit - base, irq = u32(img, row + 4), at = u32(img, row + 8), o = at - base;
  if (!bytesAt(img, o, [0xf8, 0xfe, 0xfc, 0x80, unit, 0xcd]) || !bytesAt(img, o + 10, [0xdf, 0x00, 0x04])) throw new Error(`sioUnitIrq: the handler ${h8(at)} of unit ${unit}'s interrupt ${irq} is not a call with the unit`);
  return { irq, handler: at + 5 + ((img[o + 6] | img[o + 7] << 8) << 16 >> 16) };
}
