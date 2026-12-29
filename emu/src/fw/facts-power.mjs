// The heat module PER_CCD_TEMP and what it measures (docs/hle-gaps/4.7.md 4.7.77; src/lab/heat.mjs), read from a body's
// image. E143's addresses, D. Asked at a session's start, so no table of bin/port.mjs holds them.
import { hex8 as h8 } from '../util/hex.mjs';
import { bytesAt, callAt, findBytes, imageBase, isRet } from './facts-scan.mjs';

const N = null, W = [N, N, N, N], NOTATION = 0x50000000;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
function one(img, pat, rule, what, test = () => true) {
  const at = findBytes(img, pat).filter(test);
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} ${what}${at.length ? ` (${at.slice(0, 4).map((o) => h8(NOTATION + o)).join(', ')})` : ''}, want one`);
  return at[0];
}
// - the static task (0x5004f2bb): `add -4,sp; call INIT; L: call PERIOD; call DELAY; call DUE; extbu d0; cmp 1,d0;
//   bne L; mov 3,d0; call REQUEST; bra L`
const TASK = [0xf8, 0xfe, 0xfc, 0xcd, N, N, 0x00, 0x04, 0xcd, N, N, 0x00, 0x04, 0xdd, ...W, 0x80, 0x08, 0xcd, N, N, 0x80, 0x08, 0x14, 0xa0, 0x01, 0xc9, 0xec, 0x80, 0x03, 0xcd];
// - sensor 4's request (0x5004f86f): `mov 51,d0; movhu d0,(REC); mov DONE,d0; mov d0,(REC+4); clr d0; mov d0,(REC+8);
//   mov VALUE,d0; mov d0,(REC+12); mov a0,a3; mov REC,a0; call API`; sensor 5's on E147 (0x50051042's sibling
//   0x500510ec) is the same with command 56
const ASK = (command) => [0x80, command, 0xfc, 0x83, ...W, 0xfc, 0xcc, ...W, 0xfc, 0x81, ...W, 0x00, 0xfc, 0x81, ...W, 0xfc, 0xcc, ...W, 0xfc, 0x81, ...W, 0x93, 0xfc, 0xdc, ...W, 0xdd];
const COMMANDS = [51, 56], ASK_CALL = 46;
// - the API (0x5013e7be): `movhu (a0),d0; cmp 2,d0; bge; jmp; cmp LAST,d0; ble; jmp; add -2,d0; asl2 d0; mov TABLE,a1;
//   mov (d0,a1),a1; jmp (a1)`, each case `call HANDLER; bra`
const API = [0xf0, 0x60, 0xa0, 0x02, 0xc2, 0x05, 0xcc, N, N, 0xa0, N, 0xc3, 0x05, 0xcc, N, N, 0x28, 0xfe, 0x54, 0xfc, 0xdd, ...W, 0xf3, 0x91, 0xf0, 0xf5];
// - the state's setter (0x5004f3ca): `mov d0,d3; call OBJECT; movhu d3,(STATE); movbu (LEVEL,a0),d2; mov 0x2271,d0`;
//   the on word is the halfword before it, set by `movhu d0,(ON); retf` (0x5004f4be); sensor 4's kept reading and its degrees
//   by `mov d0,d2; movhu d2,(RAW); mov 0x2262,d0` (0x5004f485) and the halfword after it
const STATE = [0x83, 0xcd, N, N, 0x00, 0x00, 0xfc, 0x8f, ...W, 0xf8, 0x48, N, 0x2c, 0x71, 0x22], RAW = [0x82, 0xfc, 0x8b, ...W, 0x2c, 0x62, 0x22];
// - a reading's degrees (0x5004fd27): `movhu (PAIRS+2),d1; exthu d0; mov d0,a2; cmp d1,d0; mov PAIRS,a3; bgt;
//   movhu (END-2),d1`: {degrees, reading} pairs of u16 from the coldest, the readings falling
const DEGREES = [0xfc, 0xad, ...W, 0x1c, 0xf1, 0xe2, 0xa4, 0xfc, 0xdf, ...W, 0xc1, 0x0b, 0xfc, 0xad, ...W];
export function heatModule(img) {
  const rule = 'heatModule', { base } = imageBase(img), at = (a) => a - base;
  const task = one(img, TASK, rule, 'tasks of PER_CCD_TEMP\'s form'), request = callAt(img, task + TASK.length - 1)?.to;
  if (request === undefined) throw new Error(`${rule}: the task ${h8(NOTATION + task)} calls no request`);
  const handlers = {};
  for (const command of COMMANDS) {
    const asks = findBytes(img, ASK(command)).filter((o) => u32(img, o + 14 + 2) === u32(img, o + 4) + 4);
    if (!asks.length && command !== COMMANDS[0]) continue;                                  // (sensor 5: E147's alone)
    if (asks.length !== 1) throw new Error(`${rule}: ${asks.length} requests of the IS controller's command ${command}, want one`);
    const api = callAt(img, asks[0] + ASK_CALL)?.to;
    if (api === undefined || !bytesAt(img, api, API) || img[api + 10] < command) throw new Error(`${rule}: the request at ${h8(NOTATION + asks[0])} calls no BC API of the form read`);
    const to = callAt(img, at(u32(img, at(u32(img, api + 21)) + 4 * (command - 2))))?.to;
    if (to === undefined) throw new Error(`${rule}: BC's command ${command} is no call`);
    handlers[command] = NOTATION + to;
  }
  const s = one(img, STATE, rule, 'setters of the state'), state = u32(img, s + 8), on = state - 2, raw = u32(img, one(img, RAW, rule, 'keepers of sensor 4\'s reading') + 3);
  one(img, [0xfc, 0x83, on & 0xff, on >>> 8 & 0xff, on >>> 16 & 0xff, on >>> 24], rule, `setters of the on word ${h8(on)}`, (o) => isRet(img, o + 6));
  return { task: NOTATION + task, request: NOTATION + request, handlers, state, on, raw, degrees: raw + 2 };
}
// The pairs {degrees, reading} of that table, read from the image: [[degrees, reading], ...], the coldest first
export function thermistorPairs(img) {
  const rule = 'thermistorPairs', { base } = imageBase(img);
  const p = one(img, DEGREES, rule, 'readings of the thermistor\'s table', (o) => u32(img, o + 2) === u32(img, o + 12) + 2);
  const from = u32(img, p + 12) - base, to = u32(img, p + 20) + 2 - base, s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16, pairs = [];
  for (let o = from; o < to; o += 4) pairs.push([s16(o), s16(o + 2)]);
  if ((to - from) % 4 || pairs.length < 2 || pairs.some(([c, r], i) => i && (c !== pairs[i - 1][0] + 1 || r >= pairs[i - 1][1]))) throw new Error(`${rule}: the table at ${h8(from + base)} does not rise by a degree a row with falling readings`);
  return pairs;
}

// The charge program of the bodies whose main CPU charges the pack itself (E137, E140, E142, E144, E148; E144's addresses,
// D; src/lab/charge.mjs). The power task calls STEP once a second while the word RUN is 1:
// - `movbu (ON),d1; mov d0,d2; exthu d2; cmp d1,d2; bne; jmp`: the application's switch (0x50040f45)
const CHARGE_ON = [0xfc, 0xa9, ...W, 0x82, 0x1e, 0xa6, 0xc9, 0x05, 0xcc];
// - `clr d2; clr d3; L: exthu d2; asl 3,d2; movhu (STATE),d0; mov TABLE,a0`: STEP (0x50040cec), the state 4 below ON
const CHARGE_STEP = [0x08, 0x0c, 0x1e, 0xf8, 0xc2, 0x03, 0xfc, 0xac, ...W, 0xfc, 0xdc];
// - the thermistor's ratio (0x5003fe16): `mov 4,d0; call READ; movhu d0,(A); movhu (A),d2; mov 6,d0; asr 2,d2; extbu d2; call
//   READ; movhu d0,(B); udf00 100,d2`
const RATIO = [0x80, 0x04, 0xcd, N, N, N, N, 0xfc, 0x83, ...W, 0xfc, 0xae, ...W, 0x80, 0x06, 0xf8, 0xca, 0x02, 0x16, 0xcd, N, N, N, N, 0xfc, 0x83, ...W, 0xf9, 0x02, 0x64];
// - the two pins it asks the GIO driver for: `movbu (ON),d1; mov 2,d2; cmp 1,d1; bne; mov SUPPLY,d0; call LEVEL`, the supply
//   is there, and `mov PACK,d0; call LEVEL; cmp; bne; mov 10,d2`, 0 is a fault; RUN is the byte its caller (0x50041adf) tests
//   (set by 0x500419f9, which the boot calls after the first battery check, 0x5004196c)
// The class of the source is ON + 4 (made by 0x50040fd9), the state ON + 2 (published by 0x50040449 as event 0x040a0075);
// it starts at a ratio of 51 to 142 (0x5004020c), goes on from 49 (0x50040134), and 180 or more is no pack (0x500414c5).
// RATIO drops the two low bits of both readings before it divides: 922 of 512 is 230 * 100 / 128 = 179
const CHARGE_RUN = [0xfc, 0xa8, ...W, 0xa0, 0x01, 0xc9], RUN_SPAN = 24;
export function chargeProgram(img) {
  const rule = 'chargeProgram', w = (a) => [a & 0xff, a >>> 8 & 0xff, a >>> 16 & 0xff, a >>> 24];
  const enable = one(img, CHARGE_ON, rule, 'switches of the charge'), on = u32(img, enable + 2);
  const step = one(img, CHARGE_STEP, rule, 'steps of the charge', (o) => u32(img, o + 8) === on - 4), ratio = one(img, RATIO, rule, 'ratios of the thermistor');
  const adc = callAt(img, ratio + 2).to, supply = one(img, [0xfc, 0xa9, ...w(on), 0x8a, 0x02, 0xa5, 0x01, 0xc9, N, 0x2c, N, N, 0xdd], rule, 'tests of the supply\'s pin');
  const level = callAt(img, supply + 15)?.to, u16 = (o) => img[o] | img[o + 1] << 8;
  const pack = one(img, [0x2c, N, N, 0xdd, ...W, N, N, N, 0xc9, N, 0x8a, 0x0a], rule, 'tests of the pack\'s pin', (o) => callAt(img, o + 3)?.to === level);
  const calls = (o) => { for (let k = o + 10; k < o + RUN_SPAN; k += 5) if (callAt(img, k)?.to === step) return true; return false; };
  const run = u32(img, one(img, CHARGE_RUN, rule, 'callers of the step', calls) + 2);
  const start = one(img, [0xfc, 0x82, ...w(run), 0xde, 0x00, 0x00], rule, 'setters of its run word');
  return { enable: NOTATION + enable, start: NOTATION + start, step: NOTATION + step, adc: NOTATION + adc, level: NOTATION + level, on, run,
    place: on - 4, state: on + 2, source: on + 4, pins: { supply: u16(supply + 13), pack: u16(pack + 1) } };
}
