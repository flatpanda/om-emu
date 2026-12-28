// The rules of facts.mjs' kind for the sound IC's driver, asked at a session's start (src/lab/audiohw.mjs, through
// ruleOf); a subject of its own, as facts.mjs asks for. Addresses are E143's.
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import { N4, bytesAt, callAt, findBytes, imageBase } from './facts-scan.mjs';

// The sound IC's reset values and the driver's shadow of its registers (docs/hle-gaps/4.5.md 4.5.9): the driver's init
// (the copy at 0x50a63660) and its power-off, after the list (0x50a63840), copy halfwords from a table of the image to
// the shadow (D): `mov TABLE,a1; mov SHADOW,a0; mov -(COUNT + 1),d1; setlb; movhu (a1),d0; add 2,a1; movhu d0,(a0);
// add 2,a0; inc d1; lne`, COUNT + 1 halfwords. With COUNT 768 E143, E146, E147, E134, E137, E139, E144 and E148 have
// such copies, all of a body with one table and one shadow, and the other bodies have none (X): their sound IC is
// another (I). Null for them. The lab uses the first 768, R0 to R767; the one more, R768's place, is 0 on E143 (D).
const RESET_COPY = [0xfc, 0xdd, ...N4, 0xfc, 0xdc, ...N4, 0x2d, 0xff, 0xfc, 0xdb, 0xf0, 0x61, 0x21, 0x02, 0xf0, 0x70, 0x20, 0x02, 0x44, 0xd9];
export const SOUND_IC_REGS = 768;
export function soundIcReset(img) {
  const rule = 'soundIcReset', at = [];
  for (let o = img.indexOf(RESET_COPY[0]); o >= 0; o = img.indexOf(RESET_COPY[0], o + 1)) if (bytesAt(img, o, RESET_COPY)) at.push(o);
  if (!at.length) return null;
  const [table, shadow] = [2, 8].map((k) => u32(img, at[0] + k)), off = table - imageBase(img).base;
  if (at.some((o) => u32(img, o + 2) !== table || u32(img, o + 8) !== shadow)) throw new Error(`${rule}: the copies of ${SOUND_IC_REGS + 1} halfwords at ${at.map((o) => h8(0x50000000 + o)).join(', ')} are not all of one table to one place`);
  if (off < 0 || off + 2 * SOUND_IC_REGS > img.length) throw new Error(`${rule}: the table ${h8(table)} is not in the image`);
  return { table, shadow };
}
// the table's values, register 0 first
export function soundIcResetValues(img, { table }) {
  const o = table - imageBase(img).base;
  return Uint16Array.from({ length: SOUND_IC_REGS }, (_, i) => img[o + 2 * i] | img[o + 2 * i + 1] << 8);
}

// PER_SIO's channel of the sound IC (E143's addresses, D): the driver's register access exec_data 0x50a632c5 opens it
// near its start, `mov CHANNEL,d0; mov CALLBACK,a0; mov a2,a1; call 0x5005f0f7`. at and open: the body's places of the
// two (0x5... notation). 14 on E143 and E146, 13 on E147, 3 on E134, E137, E139, E144 and E148 (X)
const CHANNEL_OPEN = [0x80, null, 0xfc, 0xdc, ...N4, 0x99], CHANNEL_SPAN = 0x60;
export function soundIcChannel(img, at, open) {
  const from = at - 0x50000000, found = [];
  for (let o = from; o < from + CHANNEL_SPAN; o++) if (bytesAt(img, o, CHANNEL_OPEN) && callAt(img, o + CHANNEL_OPEN.length)?.to === open - 0x50000000) found.push(img[o + 1]);
  if (found.length !== 1) throw new Error(`soundIcChannel: ${found.length} opens of a PER_SIO channel in ${h8(at)}, want one`);
  return found[0];
}
// The stage of the image AUD_MAIN waits for (E143's addresses, D): its entry 0x50a62a05 calls 0x50024de8, the wait for
// a stage's bit, once, `mov STAGE,d0` right before. 6 on E143, E146, E147, E139, E144 and E148, 5 on E134 and E137 (X)
const STAGE_SPAN = 0x80;
export function audioStage(img, main, wait) {
  const from = main - 0x50000000, found = [];
  for (let o = from; o < from + STAGE_SPAN; o++) if (img[o] === 0x80 && callAt(img, o + 2)?.to === wait - 0x50000000) found.push(img[o + 1]);
  if (found.length !== 1 || found[0] < 1 || found[0] > 32) throw new Error(`audioStage: ${h8(main)} waits for the stages ${found.join(', ') || 'none'}, want one`);
  return found[0];
}

// What the play module's record component asks of REC for a sound memo (docs/hle-gaps/4.5.md 4.5.11; E143's addresses,
// D; E134, E137, E139, E144, E146, E147 and E148 have the same forms, X; the five older ones in test_audioold.mjs), as
// 0x5... addresses:
// - can: the API that says whether the picture shown can have one (0x50c168f1: d0 the drive, d1 the picture's index)
// - record, quality: the start (0x50c1484f: a0 the record {u16 30 (the longest time in s), u8 1, u8, u16 2 where the
//   setting `quality` is 1, else 1}); the setting is 1608 on E143, 1610 on the bodies before it
// - save: 0x50c149e0, d0 the drive, d1 the index; abort: 0x50c1617b, the stop (REC's command 26)
// - steps: the progress bar's nine limits in ms and their values, u16 (0x50c147ad)
// null where a form is missing (the other 11 bodies); throws for two of one.
const MEMO = {
  record: [0x80, 0x01, 0xf8, 0x92, 0x12, 0x2c, null, null, 0xdd, ...N4, null, null, 0x1c, 0xa0, 0x01, 0xc9, 0x06, 0x80, 0x02, 0xca, 0x04, 0x80, 0x01, 0xf8, 0x93, 0x14, 0x98, 0xdd],
  // E137's: no exthu, and two more calls before the start's (0x5085f3ec, 0x5085f506), which pass the format to the API
  // 0x502c0904 where the output devices are 16 and another at once (0x507a4ab9 answers 16; what for is ?)
  record_137: [0x80, 0x01, 0xf8, 0x92, 0x12, 0x2c, null, null, 0xdd, ...N4, null, null, 0xa0, 0x01, 0xc9, 0x06, 0x80, 0x02, 0xca, 0x04, 0x80, 0x01, 0xf8, 0x93, 0x14, 0xdd, ...N4, null, null, 0xdd, ...N4, null, null, 0xdd, ...N4, null, null, 0x98, 0xdd],
  can: [0x88, 0x1c, 0x59, 0x10, 0xdd, ...N4, null, null, 0xa0, 0x00, 0xc9, 0x04, 0x42, 0x18],
  save: [0x8c, 0x89, 0xdd, ...N4, null, null, 0x82, 0xfc, 0xdf, ...N4, 0x9c, 0x80, 0x2c],
  abort: [0xa5, 0x4b, 0xc9, 0x04, 0x80, 0x01, 0xa0, 0x00, 0xc8, 0x0b, 0xdd],
  steps: [0x8e, 0xdb, 0xfc, 0xdc, ...N4, 0xf4, 0x98, 0xa1, 0xc5, 0x10, 0xfc, 0xdc, ...N4, 0xf4, 0x98, 0xfc, 0x87],
};
const MEMO_CALL = { record: 30, record_137: 50, can: 4, save: 2, abort: 10 }, MEMO_STEPS = 9;
export function soundMemo(img) {
  const at = {};
  for (const [name, form] of Object.entries(MEMO)) {
    const found = findBytes(img, form);
    if (found.length > 1) throw new Error(`soundMemo: ${found.length} places of the form '${name}' (${found.map((o) => h8(0x50000000 + o))}), want one`);
    if (found.length) at[name] = found[0];
  }
  const start = ['record', 'record_137'].filter((name) => at[name] !== undefined);
  if (start.length > 1) throw new Error('soundMemo: both forms of the record\'s start');
  if (!start.length || ['can', 'save', 'abort', 'steps'].some((name) => at[name] === undefined)) return null;
  const { base } = imageBase(img), u16 = (o) => img[o] | img[o + 1] << 8;
  const row = (k) => { const o = u32(img, at.steps + k) - base; return Array.from({ length: MEMO_STEPS }, (_, i) => u16(o + 2 * i)); };
  const calls = [start[0], 'can', 'save', 'abort'].map((name) => [name === start[0] ? 'record' : name, 0x50000000 + callAt(img, at[name] + MEMO_CALL[name]).to]);
  const limits = row(4), values = row(15);
  return { ...Object.fromEntries(calls), quality: u16(at[start[0]] + 6), steps: limits.map((ms, i) => [ms, values[i]]) };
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

// The microphone jack's stage in front of the sound IC (docs/hle-gaps/4.5.md 4.5.10; E143's addresses, D). The driver's
// input volume (0x50aaf769) takes for the jack a level from the property 7297 at the recording level + 10 (0x50aaf8ac:
// `mov 7297,d0; mov 0,a0; call`) and keeps it as a byte, (0xa33dd379); where the recording level is above the last one,
// (0xa33dd374), a second byte, (0xa33dd378), says that the pin takes it only after the transfer (0x50a63e53). As
// {level, pending, last}, the three words' addresses. E143, E146 and E147 have the code once, and E134 has it too (X);
// null where the image has it not.
const JACK_LEVEL = [0x2c, 0x81, 0x1c, 0x90, 0x00, 0xdd, ...N4, 0xc0, 0x0c, 0xfc, 0x82, ...N4, 0xfc, 0xa4, ...N4, 0xac, 0xc0];
const JACK_PENDING = [0x80, 0x01, 0xfc, 0x82, ...N4, 0xfc, 0x8d, ...N4], JACK_SPAN = 0x60;
export function jackStage(img) {
  const rule = 'jackStage', at = findBytes(img, JACK_LEVEL);
  if (!at.length) return null;
  if (at.length > 1) throw new Error(`${rule}: ${at.length} places read the jack's level (${at.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  const level = u32(img, at[0] + 14), last = u32(img, at[0] + 20), ends = [];
  for (let o = at[0] + JACK_LEVEL.length; o < at[0] + JACK_SPAN; o++) if (bytesAt(img, o, JACK_PENDING) && u32(img, o + 10) === last) ends.push(o);
  if (ends.length !== 1) throw new Error(`${rule}: ${ends.length} places behind ${h8(0x50000000 + at[0])} keep the level and what is to be done, want one`);
  return { level, pending: u32(img, ends[0] + 4), last };
}
