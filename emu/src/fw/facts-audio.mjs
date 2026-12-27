// The rules of facts.mjs' kind for the sound IC's driver, asked at a session's start (src/lab/audiohw.mjs, through
// ruleOf); a subject of its own, as facts.mjs asks for. Addresses are E143's.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { N4, bytesAt, findBytes, imageBase } from './facts-scan.mjs';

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

// The sound path of a movie recording on the bodies whose audio driver the lab does not run (docs/model-survey.md
// finding 205; S-MOVFILE's sound track there, src/lab/camapp.mjs movsecond_sound). E142's addresses, D; every body before
// the OM-1 has the same four parts (X, the scan of the 16 images), in the image as it runs (E144, E148 and E139 keep the
// driver compressed, src/fw/expand.mjs):
// - record: the movie module fills the recorder's request to AUD_EXEC (command 130, REC_INIT) in its context
//   (0x502e6411..0x502e645a): 48000 at +24, 2 channels at +28, 16 bits at +30, or where the recording asks for it 96000
//   and 24; then the mute at +32: 0 where the byte `choice` is 1, else 1 (the choice's form, SOUND_CHOICE, is what is
//   looked for). formats: the one or the two as {rate, channels, bytes}
// - gate: that byte is made from the property 35729, MODE_MOVIE_RECORD_SOUND (0x502e67fb): 1 where it is 1, else 2
// - receive: the driver's receive start of the audio port (0x5073e475): RX enable, bit 2 of the port's +0x0c; the same
//   form at +0x30 is the transmit's. port: 0x9bf00000 on the 16, a block with E143's registers (src/dev/audio.mjs,
//   there at 0x9b700000)
// - level: the driver's input volume for the built-in microphone (0x5074495c) reads the input PGA's code from the
//   properties 14353 (left) and 14369 (right) at the recording level + 10. The level is the property 60665's row 0
//   (0x507441c3), MODE_MIC_LEVEL's value (X)
// Null where a part is missing (such a body's movie keeps its silence, by name); throws for two of one part.
const SOUND_CHOICE = [0xfc, null, ...N4, null, 0x01, 0xc9, 0x07, null, null, 0x00, 0xca, 0x06, null, null, 0x80, 0x01, 0xfa, null, null, null];
const SOUND_RECORD_SPAN = 0x60, SOUND_GATE_SPAN = 0x40, SOUND_LEVEL_AROUND = 14, SOUND_LEVEL_SPAN = 0x28;
export function movieSound(img) {
  const rule = 'movieSound', D = (o) => 0x50000000 + o, h16 = (v) => [v & 255, v >> 8];
  const one = (at, what) => { if (at.length > 1) throw new Error(`${rule}: ${at.length} ${what} (${at.map((o) => h8(D(o)))}), want one`); return at[0]; };
  // the choice, right behind the stores of a rate, the channels and the bits in the same record
  const stores = (from, to, field, value, op) => {                                      // `mov value,d0`, op the store's: d0 at field
    const load = value < 128 ? [0x80, value] : [0xfc, 0xcc, value & 255, value >> 8 & 255, value >> 16 & 255, 0];
    let loaded = false, stored = false;
    for (let o = from; o < to; o++) {
      if (bytesAt(img, o, load)) loaded = true;
      else if (loaded && bytesAt(img, o, [0xfa, null, ...h16(field)]) && (img[o + 1] & 0xfe) === op) stored = true;
    }
    return stored;
  };
  const records = [];
  for (const o of findBytes(img, SOUND_CHOICE)) {
    const mute = img[o + 21] | img[o + 22] << 8, from = o - SOUND_RECORD_SPAN;
    if ((img[o + 1] & 0xfc) !== 0xa8 || (img[o + 20] & 0xfe) !== 0x70 || mute < 8) continue;
    const formats = [[48000, 16], [96000, 24]].filter(([rate, bits]) => stores(from, o, mute - 8, rate, 0x10) && stores(from, o, mute - 4, 2, 0x70) && stores(from, o, mute - 2, bits, 0x70))
      .map(([rate, bits]) => ({ rate, channels: 2, bytes: bits / 8 }));
    if (formats[0]?.rate === 48000) records.push({ at: o, choice: u32(img, o + 2), formats });
  }
  const at = one(records.map((r) => r.at), 'records of a recording\'s sound');
  if (at === undefined) return null;
  const { choice, formats } = records[0];
  const gate = one(findBytes(img, [0xfc, 0xcc, 0x91, 0x8b, 0, 0]).filter((o) => {
    for (let p = o; p < o + SOUND_GATE_SPAN; p++) if (img[p] === 0xfc && (img[p + 1] & 0xf3) === 0x82 && u32(img, p + 2) === choice) return true;
    return false;
  }), 'readers of MODE_MOVIE_RECORD_SOUND for it');
  // `mov REG,a0; mov (a0),d0; or 4,d0; mov d0,(a0)`: the receive's enable alone, then a return or its run bit in the port's
  // +0x00. The start of both sides at once (E125 0x5077e65b) goes on with the transmit's at +0x30 instead
  const enable = [0xfc, 0xdc, ...N4, 0x70, 0xf8, 0xe4, 0x04, 0x60], regAt = (o) => u32(img, o + 2);
  const receive = one(findBytes(img, enable).filter((o) => regAt(o) >= 0x98000000 && regAt(o) < 0xa0000000 && (regAt(o) & 0xffff) === 0x0c &&
    (img[o + enable.length] === 0xde || (bytesAt(img, o + enable.length, [0xfc, 0xdc]) && regAt(o + enable.length) === regAt(o) - 0x0c))), 'receive starts of the audio port');
  // the read at level + 10: `add 10,Dn` about the left one's load, or `mov 10,Dn; add Am,Dn` before it; the right one's
  // behind it. (The other loads of 14353 are of the function that fills an unset table, 0x5073aac4: they read row 10)
  const level = one(findBytes(img, [0x2c, 0x11, 0x38]).filter((o) => {
    let ten = false, right = false;
    for (let p = o - SOUND_LEVEL_AROUND; p < o + SOUND_LEVEL_AROUND; p++) if (img[p + 1] === 10 && ((img[p] & 0xfc) === 0x28 || ((img[p] & 0xf0) === 0x80 && img[p + 2] === 0xf1 && (img[p + 3] & 0xf0) === 0x50))) ten = true;
    for (let p = o; p < o + SOUND_LEVEL_SPAN; p++) if (bytesAt(img, p, [0x2c, 0x21, 0x38])) right = true;
    return ten && right;
  }), 'input volumes of the built-in microphone');
  if (gate === undefined || receive === undefined || level === undefined) return null;
  return { record: D(at), choice, formats, gate: D(gate), receive: D(receive), port: (u32(img, receive + 2) - 0x0c) >>> 0, level: D(level) };
}
