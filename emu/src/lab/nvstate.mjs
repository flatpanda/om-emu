// What the boot does for the camera's kept state beside the settings stores (docs/hle-gaps/4.7.md 4.7.76): steps the
// lab's start left out, run natively in their place in the store init (src/lab/menu.mjs store_init). The addresses are
// E143's, D; each body's are read from its image (src/fw/facts-nvram.mjs).
//   H-F1BLANK     the factory stores (F1, 0x400c0000: 59 kinds, the sensor's and the focus's factory values; two such
//                 stores on the bodies from E125 to E148 outside the E143 family, none on E118, E120 and E122) bound by
//                 the firmware's own function 0x50040d78, which the boot calls in USTART_L3 (0x50024d6c) after its read
//                 of the flash. The update holds no such values, so the mirror is left as an erased or unread flash
//                 leaves it, without the format: the function prints 'F1lD.' and writes the format and zeros
//                 (0x50041313). A getter then finds its kind with the count the layout gives and the value 0, where the
//                 unbound store (its record's pointer 0) answered count 0 and an error log
//   H-DAMAGEINIT  the damage recorder switched on, 0x50003cf9, the boot's call at 0x500249d8: without it every check of
//                 a damage code printed "damage_info uninitialized!" and no code was kept. On the bodies with
//                 H-STAGE0 (E143, E146, E147), whose operation setting is then 1, CPU 0's own error reports of level 1
//                 run natively from here on (0x50047313; src/lab/rtos.mjs _errlog): the first of a start leaves the
//                 record of 15 words in M's kind 0x1cb4, as the cores 1 to 3's did already. errorRecords() below says at
//                 a session's end what came into the places where the firmware keeps its errors
//   A-BCUT        the start's step for the last power state (0x5004e53f, called at 0x50024c05), with a kept state: it
//                 copies B's kind 0xa011, the way the last session ended, to (0x629641b0), and at a start factor other
//                 than 0, 5 and 11 stores 10 and saves B, which the lever's off turns into 1. What factor a start after a
//                 battery change has is not known, so it is an input: env.start_factor, node's OM_EMU_START_FACTOR, by
//                 default 0, with which nothing is stored; 1 is the power lever's. After an end with Wi-Fi and
//                 Bluetooth on (18) or Bluetooth alone (19) the application's start waits for them before it makes its
//                 GUI (X: E143, E146, E147 no GUI task; E139 at 18 stops at an unmodelled pin), so for these two the copy
//                 is set back to 0, with which the lab started before: an ordinary start, and last_end says so. E134 the
//                 same after the emergency end with Wi-Fi (16): its GUI stays in state 0x102 (X)
import { factoryStores, damageSwitch, errorRecord, lastPower } from '../fw/facts-nvram.mjs';
import { MODEL } from '../fw/model.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { u32, sameBytes } from '../util/bytes.mjs';
import { FirmwareError } from './hle.mjs';
import { ValueError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { show } from '../util/show.mjs';

export const factoryStoresOf = (rom, boot) => ruleOf(rom, `factoryStores ${boot}`, () => factoryStores(rom, boot));
export const damageSwitchOf = (rom) => ruleOf(rom, 'damageSwitch', () => damageSwitch(rom));

// H-F1BLANK. The mutant no-f1 leaves the stores unbound, as the lab was before 2026-12-28
export function bindFactoryStores(lab, boot) {
  if (lab.mutant === 'no-f1') return [];
  return factoryStoresOf(lab.env.rom, boot).map((f) => {
    const r = lab.native(f.bind, null, `H-F1BLANK factory store ${h8(f.nand)}: its binding ${h8(f.bind)}`);
    const record = lab.sim.u32(f.record), head = lab.sim.u32(f.mirror);
    if (r.prints.length !== 1 || !/^.*lD\.$/.test(r.prints[0]) || r.errlog.length || record === 0 || (head & 0xffff) !== f.format) {
      throw new FirmwareError(`H-F1BLANK ${h8(f.bind)}: prints ${show(r.prints)}, errlog ${show(r.errlog)}, record ${h8(record)}, head ${h8(head)}; want one 'lD.' print, a record and the format ${f.format}`);
    }
    return { nand: h8(f.nand), record: h8(record), print: r.prints[0] };
  });
}

// H-DAMAGEINIT. The mutant no-damageinit leaves the recorder off
export function startDamageRecorder(lab) {
  const f = lab.mutant === 'no-damageinit' ? null : damageSwitchOf(lab.env.rom);
  if (f === null) return null;
  const r = lab.native(f.init, null, `H-DAMAGEINIT the damage recorder ${h8(f.init)}`);
  const on = lab.sim.u32(f.word) & 0xffff;
  if (on !== 1 || r.prints.length || r.errlog.length) throw new FirmwareError(`H-DAMAGEINIT ${h8(f.init)}: (${h8(f.word)}) = ${on}, prints ${show(r.prints)}`);
  return { init: h8(f.init), word: h8(f.word) };
}

// A-BCUT. restored: the bootstrap took the kept B. {copy: how the last session ended by the firmware's number, or null
// for a B at its template; factor; stored}, or null where the image has no such step or keeps B elsewhere than in the
// sub-CPU's window. The factor's halfword is back at 0 after it, where S-WAKEFACTOR (play.mjs) expects it
const ORDINARY_END = 1, WIRELESS_ENDS = MODEL === 'E134' ? [16, 18, 19] : [18, 19];
export function lastPowerStep(lab, restored, asked) {
  const factor = Number(asked);
  if (!Number.isInteger(factor) || factor < 0 || factor > 0xff || asked === '') throw new ValueError(`A-BCUT: the start factor ${show(asked)}: a whole number from 0 to 255`);
  const f = lab.scpu_link ? ruleOf(lab.env.rom, 'lastPower', () => lastPower(lab.env.rom)) : null;
  if (f === null) { if (factor) throw new ValueError(`A-BCUT: the start factor ${factor}: this body's start has no step for the last power state that the lab runs`); return null; }
  const { sim } = lab;
  if ((sim.u32(f.factor) & 0xffff) !== 0) throw new FirmwareError(`A-BCUT: the start factor (${h8(f.factor)}) is ${sim.u32(f.factor) & 0xffff} before the step`);
  sim.write(f.factor, Uint8Array.of(factor, 0));
  const r = lab.native(f.fn, null, `A-BCUT the last power state ${h8(f.fn)}`), copy = sim.read(f.copy, 1)[0], stored = ![0, 5, 11].includes(factor);
  sim.write(f.factor, Uint8Array.of(0, 0));
  if (JSON.stringify(r.prints) !== JSON.stringify(stored ? ['BS.'] : []) || r.errlog.length) throw new FirmwareError(`A-BCUT ${h8(f.fn)}: prints ${show(r.prints)}, errlog ${show(r.errlog)}`);
  if (stored) lab.keep_scpu();
  if (WIRELESS_ENDS.includes(copy)) sim.write(f.copy, Uint8Array.of(0));
  return { copy: restored ? copy : null, factor, stored };
}
// the statement for a session whose kept state does not end with an ordinary end, or null. 10 is what a cut session
// leaves, and some deliberate ends too, so no more than this is said
export function lastEnd(lab) {
  const p = lab.last_power;
  return p && p.copy !== null && p.copy !== 0 && p.copy !== ORDINARY_END ? `the last session did not store an ordinary end (B 0xa011 = ${p.copy})${WIRELESS_ENDS.includes(p.copy) ? '; its wireless start is not modelled, so the camera starts as after an ordinary one (A-BCUT)' : ''}` : null;
}

// The places of the firmware's own error records in the stores' RAM copies: M 0x1cb4 (76 words: the next record's
// number, 0 read as 1, then five records of 15 words) and M 0x8072 (the last five damage codes, u16). Not watched: E
// 0x8cb1, the file layer's four records of 24 bytes, which every start on an unformatted card writes twice (X, E143 and
// E147: 0x50, 2, the status 0x0e08, S-CARD's insertion before it formats the card)
const KEPT_ERRORS = [['errors', 0x1CB4, 304], ['damage', 0x8072, 10]];
const RECORD_WORDS = 15;
// the watch of them, from the store init on: {places, start}, or null where the report makes no record
export function watchErrorRecords(lab) {
  const f = ruleOf(lab.env.rom, 'errorRecord', () => errorRecord(lab.env.rom));
  if (f === null) return null;
  const places = KEPT_ERRORS.map(([name, kind, size]) => ({ name, kind, size, at: lab.native(f.pointer, { d0: kind }, `the kept errors' kind 0x${kind.toString(16)}`).d0 >>> 0 }));
  if (places.some((p) => p.at === 0)) throw new FirmwareError(`the kept errors: kinds without a place: ${show(places.map((p) => [h8(p.kind), h8(p.at)]))}`);
  if (lab.stage0 && lab.mutant !== 'errlog-answered') lab.kernel.native_report = true;   // (the mutant: as before 2026-12-28)
  return { places, start: places.map((p) => lab.sim.read(p.at, p.size).slice()) };
}
// a kind's count and place by the firmware's own getters (a test's and the pixel map's view of the stores): the pointer's
// and, right behind it, the count's (0x500417b0, 0x500417c7: 23 bytes on)
export function recordKinds(lab) {
  const { pointer } = ruleOf(lab.env.rom, 'errorRecord', () => errorRecord(lab.env.rom)), ask = (fn, kind) => lab.call(fn, { d0: kind }, null, null, 20000).d0 >>> 0;
  return { at: (kind) => ask(pointer, kind), count: (kind) => ask(pointer + 23, kind) & 0xffff };
}
// one record of M 0x1cb4 (0x500473d3..0x50047523): the version, the date word, the code, its source line, the task,
// the interrupt level, the further values
function errorOf(b, o) {
  const w = (k) => u32(b, o + 4 * k), date = w(1);
  return { code: h8(w(2)), line: w(3), task: `0x${w(4).toString(16)}`, level: w(5), values: Array.from({ length: Math.min(w(6), 8) }, (_, k) => h8(w(7 + k))),
    version: `0x${w(0).toString(16)}`, date: `${1980 + (date >>> 25)}-${date >>> 21 & 15}-${date >>> 16 & 31}` };
}
// what a session added to them: {errors: [records], damage: [codes]}, or null for nothing
export function errorRecords(lab) {
  const k = lab.kept_errors;
  if (!k) return null;
  const out = {};
  k.places.forEach((p, i) => {
    const was = k.start[i], now = lab.sim.read(p.at, p.size);
    if (sameBytes(was, now)) return;
    if (p.name === 'errors') {
      out.errors = [];
      for (let r = 0; r < 5; r++) {
        const o = 4 + 4 * RECORD_WORDS * r;
        if (!sameBytes(was.subarray(o, o + 4 * RECORD_WORDS), now.subarray(o, o + 4 * RECORD_WORDS))) out.errors.push(errorOf(now, o));
      }
    } else out.damage = [0, 2, 4, 6, 8].map((o) => `0x${(now[o] | now[o + 1] << 8).toString(16)}`);
  });
  return Object.keys(out).length ? out : null;
}

// What a session has to say of its kept state, read before its lab goes (Player.close_session) or while it is open:
// {errors, damage (errorRecords), last_end (lastEnd), rejected (menu.mjs nvram_load)}, or null for nothing
export function keptNotes(lab) {
  const last_end = lastEnd(lab), rejected = lab.store_log?.nvram?.rejected ?? [];
  const out = { ...errorRecords(lab), ...(last_end ? { last_end } : {}), ...(rejected.length ? { rejected: [...rejected] } : {}) };
  return Object.keys(out).length ? out : null;
}
// a run's sessions' together, as its summary has them: {firmware_errors: {errors: every session's in order, damage: the
// last's}, last_end: [each session's statement of the one before it], nvram_rejected: [store letters]}, each only where
// there is something
export function keptOfRun(notes) {
  const errors = notes.flatMap((n) => n.errors ?? []), damage = notes.findLast((n) => n.damage)?.damage;
  const ends = notes.flatMap((n) => n.last_end ?? []), rejected = [...new Set(notes.flatMap((n) => n.rejected ?? []))];
  return { ...(errors.length || damage ? { firmware_errors: { ...(errors.length ? { errors } : {}), ...(damage ? { damage } : {}) } } : {}),
    ...(ends.length ? { last_end: ends } : {}), ...(rejected.length ? { nvram_rejected: rejected } : {}) };
}
// the line a player says for rejected stores
export const rejectedText = (names) => `S-NVRAM: no good image of store ${names.join(' and ')} in the kept state: the camera starts with its defaults there, and its next save writes over what was kept`;
