// The rules of facts.mjs for playback, sound, touch shooting, the GUI's connections and the heaps.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import {
  API_DUMMY_TARGET, API_TARGETS_E143, API_TARGETS_MORE, EVF_PROP_VALUE, K_CRT_CALL_E143, MDET_E143, PLAY_TASK_NAMES,
  STILL_CONVERT_E143, STILL_WRAPPER_E143, cached, dramSize,
} from './facts-const.mjs';
import {
  HEAP_GET_SPAN, HEAP_IDS, HEAP_ID_SPAN, HEAP_INDEX_SPAN, HEAP_POOLS, OBJECT_NAME, OBJECT_RECORD, PLAY_START,
  PLAY_START_NAME, PLAY_START_STEP, PLAY_TASKS_SMALL, aePlanCommit, bytesAt, callAt, callsTo, callsWhere, dialScale,
  entryOf, findString, halfLoads, imageBase, isRet, le32, loadAt, loadsOf, oneAt, resetHead, runsTo, wholeTo,
  wordsOf,
} from './facts-scan.mjs';

// The event broker's init (fact 'broker.init', and through bin/port.mjs the place of E143's BROKER_E143 0x502a48b6,
// src/lab/camapp.mjs BROKER_INIT, which the lab calls as the boot chain's wrapper does): it opens with its queue's id
// word, `movhu (W),d0; exth d0; call` (fc ac W 18, then call d16 or d32), and clears its slots in a loop that starts
// `clr d0; clr d1; setlb` right after the call and ends `cmp 100,d1; llt` (a5 64 d0) within BROKER_LOOP bytes (E143
// 0x502a48b6: W 0x600431d0, 20-byte slots, its wrapper 0x502a48a0; E139 0x501ee6f6, W 0x600415d4, 16 bytes, its hand
// override's place; E137 0x501dbcdb, W 0x60040f24, 12 bytes, its wrapper 0x501dbcc5 calling it, then 0x502b8a82 on 0
// as E143's calls 0x503e049a, D). Exactly one such opening on each of the 18 expanded images, the place the maps gave
// on E146, E147, E144, E134 and E145 (X, a byte scan; the maps place none on the other bodies but E139). An opening of
// the same queue right before it (`movhu (W),d0; exth d0; call`, d16 or d32) is the init's own first: E122's init
// 0x501a8270 makes two calls with the queue's id before its loop (0x501a8314, 0x501a831e), its wrapper 0x501a825a
// calls it (D); the init is then the first opening. Returns the entry (disassembly notation); throws for none or two.
const BROKER_OPEN = [0xfc, 0xac, null, null, null, null, 0x18], BROKER_START = [0x00, 0x04, 0xdb], BROKER_END = [0xa5, 0x64, 0xd0];
const BROKER_LOOP = 0x40;
export function brokerInit(img) {
  const found = [];
  for (let o = img.indexOf(0xfc); o >= 0 && o + 0x60 < img.length; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, BROKER_OPEN)) continue;
    const c = callAt(img, o + BROKER_OPEN.length), p = c ? o + BROKER_OPEN.length + c.len : -1;
    if (!c || !bytesAt(img, p, BROKER_START)) continue;
    // the first of the openings of the same queue that run up to it
    const before = (e) => [5, 7].map((n) => e - BROKER_OPEN.length - n).find((b) => bytesAt(img, b, BROKER_OPEN)
      && u32(img, b + 2) === u32(img, o + 2) && callAt(img, b + BROKER_OPEN.length)?.len === e - b - BROKER_OPEN.length);
    let e = o;
    for (let b = before(e); b !== undefined; b = before(e)) e = b;
    for (let k = p; k < p + BROKER_LOOP; k++) if (bytesAt(img, k, BROKER_END)) { found.push(0x50000000 + e); break; }
  }
  if (found.length !== 1) throw new Error(`brokerInit: ${found.length} event broker inits (${found.map(h8).join(', ')}), want one`);
  return found[0];
}

// The shooting state's function direct start, past its checks (fact 'func_direct', and through bin/port.mjs the place
// of E143's FUNC_DIRECT_E143 0x51068e37, src/lab/camapp.mjs S-RELSEQ, whose observer reads the function's id there):
// the function opens after a return with register moves, among them the one that keeps its id d0, and then copies
// its argument's six words onto its frame, `mov sp,a0; inc4 a0; mov -6,d1; setlb; mov (aN),d0; inc4 aN; mov d0,(a0);
// inc4 a0; inc d1; lne` (E143 0x51068e05; aN a1, or a2 on E147 0x510815dc, D). It keeps the id at `mov d0,(d8,sp)`
// (42 d8: id {sp: d8}) or in a register, `mov d0,dN` (id {reg: 'dN'}), once among the moves; E118's also keeps its
// argument a1 at (28,sp), `mov a1,(d8,sp)` (47 d8, 0x50b78a14, D), which keeps no id. Its checks
// each return on failure, `bne +5; ret` (c9 05 df/de ..); the start is the last check's branch target before the
// first return past the checks that is not a check's: E143 0x51068e37 (the id at (28,sp), entry 0x51068e01, trace
// "startFuncDirectSubAppStateShootingFuncDirect %d %d %d" loaded at 0x51068e46), E139 0x50ca35f0 (the id at (28,sp),
// its hand override's place), E144 0x50cf85ca (the id in d3, entry 0x50cf85a5; its map's place), E137 0x50c4413f (the
// id in d3, entry 0x50c440ef; its "..FuncDirect 1 " loaded at 0x50c4410c before the checks, "..FuncDirect 2 " at
// 0x50c44150 after the start), E142 0x50cc0285 (the id in d2, entry 0x50cc024a; no such trace, and its range checks
// after the start, `cmp 1,d2; bge +5; ret` and `cmp 90,d2`, index a jump table by d2 - 1), each then calling the
// start's function (E143 0x5104cd3c; E144 0x50cdeca7, E139 0x50c8b4ff, E137 0x50c31d39, E142 0x50ca93ee), D. One
// function has this shape on each of the 18 expanded images (X, a byte scan; E118's 0x50b78a3a, the id in d3, entry
// 0x50b78a12, its range check `cmp 84,d3`, D, since its a1 store is taken); on the eight that hold the
// trace (E143, E146, E147, E144, E139, E134, E137, E125) the start is the one the trace's load after it chose before
// (X, a byte scan of each image). That the id stays where the entry kept it until the start is read on E143, E139,
// E144, E137 and E142 (D: no write of it in between), not checked by the rule. Returns {run, id} (disassembly
// notation), or undefined where no function has this shape; throws for two.
const FD_COPY = [0x3c, 0x50, 0x85, 0xfa, 0xdb], FD_COPY_TAIL = [0x60, 0x50, 0x44, 0xd9], FD_MOVES = 5, FD_WALK = 64;
const isCopy = (img, p) => bytesAt(img, p, FD_COPY) && (img[p + 5] & 0xfc) === 0x70 && img[p + 6] === (0x50 | (img[p + 5] & 3))
  && bytesAt(img, p + 7, FD_COPY_TAIL);
export function funcDirect(img) {
  const found = [];
  for (let e = 3; e + 32 <= img.length; e++) {
    if (!isRet(img, e - 3)) continue;
    // the moves before the copy: Am -> An (9x), Dm -> Dn (8x, m != n), An <-> Dn (f1 dx / f1 ex), An -> (d8,sp) (43 /
    // 47 / 4b / 4f d8); the id's keep
    let p = e, id = null, keeps = 0;
    for (let k = 0; k < FD_MOVES && !isCopy(img, p); k++) {
      const x = img[p];
      if (x === 0x42) { id = { sp: img[p + 1] }; keeps++; p += 2; } else if ((x & 0xf3) === 0x43) p += 2;
      else if ((x & 0xf0) === 0x80 && (x >> 2 & 3) !== (x & 3)) {
        if ((x & 0xfc) === 0x80) { id = { reg: `d${x & 3}` }; keeps++; }
        p++;
      } else if ((x & 0xf0) === 0x90 && (x >> 2 & 3) !== (x & 3)) p++;
      else if (x === 0xf1 && img[p + 1] >= 0xd0 && img[p + 1] <= 0xef) p += 2;
      else break;
    }
    if (keeps !== 1 || !isCopy(img, p)) continue;
    let run = null;
    for (let k = 0; k < FD_WALK; k++) {
      if (img[p] === 0xc9 && img[p + 1] === 0x05 && isRet(img, p + 2)) { run = p + 5; p = run; continue; }
      if (isRet(img, p)) { if (run !== null) found.push({ run: 0x50000000 + run, id }); break; }
      const c = callAt(img, p);
      p += c ? c.len : insnLength(img[p], img[p + 1]);
    }
  }
  if (found.length > 1) throw new Error(`funcDirect: function direct starts at ${found.map((f) => h8(f.run)).join(', ')}, want one`);
  return found[0];
}

// The recording's seconds counted by the audio record's once-a-second callback, on the bodies whose movie module keeps
// the recorded time itself (fact 'movie_second', src/lab/camapp.mjs S-MOVLEFT; docs/hle-gaps/4.3.md 4.3.77): E144's
// addresses, D unless tagged:
// - fn: the callback (0x5031308e) where it reads the movie context (`call G`, G `mov X,d0; mov d0,(a0); retf`), leaves
//   both counts alone with the audio record's mode byte at 3 (`movbu (M),d0; cmp 3,d0; beq`: the video's file step
//   counts them then, 0x503263c9) and else adds 600 to the context's +8 (`mov (8,a0),d0; add 600,d0; mov d0,(8,a0)`)
//   and takes 1 off the time left, its +16. Its entry is the opening before that (`add -N,sp; clr d0; mov d0,(M,sp);
//   mov 64,d0; mov imm32,a0`, on most after `movm [d2,d3],(sp)`), whose run-time address one store puts into the audio
//   record (`mov F,dN; mov dN,(d16,a0)`, 0x50312a8e, +592 there)
// - time: the context's +8, the recorded time in 1/600 s, which the movie time query's fill reads: `mov (time),d0`,
//   times 1000 (over 600) into its record's +12 (0x50328218), or on the E118 family `mov (time),d1; mov d1,(8,a2)`
//   (E118 0x50535c15)
// - rec: the recording byte (0xa269ad70, the context less 24; less 20 on others), which holds the poll's store of the
//   time left back: the remain query puts the card's movie time at the context's +20 and, only where the byte is 0, at
//   +16 (`mov (20,aN),dM; mov dM,(16,aN)`, 0x50325947, the byte read just before by its getter 0x503282bb; one getter
//   at every such store of a body). A frame's set-up copies it from the next request's byte, one above it
//   (0x50328a8c), which the recorder's setter writes (E144 0x503281b5; the E118 family's, 0x50535bbf, the byte itself)
// - run: the byte's value while an ordinary movie runs: the constant at the setter's one call where the recorder takes
//   the encoder's start (its note 2) with status 0: 3 on nine bodies (E144 0x503387d5, E130 0x50332c39), 2 on E125,
//   E145, E129, E132 (E125 0x50345881) and the E118 family (0x50547e14). 1 is a recorder's error on all 16 (E144
//   0x5033d12b, E118 0x50547bd4), 0 the end. The call has three forms: after a test of the slow or quick start's byte
//   (`mov 53,a2; add a3,a2; mov d0,d3; movbu (a2),d0; clr d2; cmp d2,d0; bne; mov N,d0`, seven bodies), in a function
//   of its own which then clears the start conditions' byte (`mov N,d0; call; clr d0; movbu d0,(52,a2); ret`, six), or
//   after the status's test alone (`cmp 0,d1; bne; mov N,d0; call; mov d0,d2; call`, the E118 family)
// X, a scan of the images: one such callback on every ported body but E146 and E147 (where it takes 1 off two words
// and the time is the video's frames, movieLeft and movieFrames). E143 has one too, but its query reads no word of it:
// the one reader divides it by 600 (0x5044c56f). Returns undefined where no callback or no reader is; throws for two
// of either and where the callback is not entered or stored as above
const SECOND_ENTRY_SPAN = 0x80, SECOND_FILL_SPAN = 0x28;   // (E144: the core 0x4f bytes after the entry; the fill's store 0x20 bytes after its load)
const SECOND_GATE_SPAN = 0x28, SECOND_REC_SPAN = 0x40;     // (E144: the store 0x1d bytes after the getter's call; the byte 24 before the context)
const RUN_CALL = [0xdd, null, null, null, null, null, null];   // a long call, as every one of the 16
const RUN_FORMS = [                                            // [before the constant, after it]
  [[0x9a, 0x35, 0xf1, 0x7e, 0x83, 0xf0, 0x42, 0x08, 0xa8, 0xc9, 0x0d], RUN_CALL],
  [[0xde, 0x00, 0x00, 0x96], [...RUN_CALL, 0x00, 0xf8, 0x52, 0x34, 0xdf, 0x20, 0x08]],
  [[0xa5, 0x00, 0xc9, 0x13], [...RUN_CALL, 0x82, 0xdd]],
];
const RUN_SETTER_SPAN = 0x30;                                  // (E144: the setter's store 0x17 bytes after its entry)
export function movieSecond(img) {
  const rule = 'movieSecond', n = null, D = (o) => h8(0x50000000 + o), cores = [];
  for (let o = 0; o + 22 <= img.length; o++) {
    if (img[o] === 0xfc && bytesAt(img, o, [0xfc, 0xa8, n, n, n, n, 0xa0, 0x03, 0xc8, 0x32, 0x5c, n, 0xf8, 0x00, 0x08, 0xfa, 0xc0, 0x58, 0x02, 0xf8, 0x10, 0x08])) cores.push(o);
  }
  if (!cores.length) return undefined;
  if (cores.length > 1) throw new Error(`${rule}: ${cores.length} functions add 600 to a context's +8 (${cores.map(D)}), want one`);
  const [core] = cores, get = callAt(img, core - 7);
  if (!get || !bytesAt(img, get.to, [0xfc, 0xcc, n, n, n, n, 0x60, 0xde, 0x00, 0x00])) throw new Error(`${rule}: no call of the movie context's getter before ${D(core)}`);
  const time = (u32(img, get.to + 2) + 8) >>> 0;
  // the query's fill: the readers of the time (mov (time),d0 or d1)
  const fills = [];
  for (let o = 0; o + SECOND_FILL_SPAN <= img.length; o++) {
    if (img[o] !== 0xfc || (img[o + 1] !== 0xa4 && img[o + 1] !== 0xa5) || u32(img, o + 2) !== time) continue;
    if (img[o + 1] === 0xa5) { if (bytesAt(img, o + 6, [0xf8, 0x16, 0x08])) fills.push(o); continue; }
    let thousand = false, kept = false;
    for (let k = o + 6; k < o + SECOND_FILL_SPAN; k++) {
      if (bytesAt(img, k, [0x24, 0xe8, 0x03]) || bytesAt(img, k, [0xfb, 0x14, 0xe8, 0x03])) thousand = true;
      if (thousand && (bytesAt(img, k, [0xf8, 0x12, 0x0c]) || bytesAt(img, k, [0xf8, 0x10, 0x0c]))) kept = true;
    }
    if (kept) fills.push(o);
  }
  if (!fills.length) return undefined;
  if (fills.length > 1) throw new Error(`${rule}: ${fills.length} fills read the recorded time ${h8(time)} (${fills.map(D)}), want one`);
  let entry = core;
  while (core - entry < SECOND_ENTRY_SPAN && !bytesAt(img, entry, [0xf8, 0xfe, n, 0x00, 0x42, n, 0x80, 0x40, 0xfc, 0xdc])) entry--;
  if (core - entry >= SECOND_ENTRY_SPAN) throw new Error(`${rule}: no opening within ${SECOND_ENTRY_SPAN} bytes before ${D(core)}`);
  if (bytesAt(img, entry - 2, [0xcf, 0xc0])) entry -= 2;
  const run = (imageBase(img).base + entry) >>> 0, stores = [];
  for (let o = 0; o + 10 <= img.length; o++) {
    if (img[o] === 0xfc && (img[o + 1] & 0xfc) === 0xcc && u32(img, o + 2) === run && img[o + 6] === 0xfa && img[o + 7] === (0x10 | (img[o + 1] & 3) << 2)) stores.push(o);
  }
  // the recording byte: its getter (movbu (X),d0; movbu d0,(a0); retf, or with d1 after a test of a0) before a store
  const recs = new Map();
  for (let o = 0; o + 6 <= img.length; o++) {
    if (img[o] !== 0xf8 || img[o + 3] !== 0xf8 || img[o + 2] !== 0x14 || img[o + 5] !== 0x10 || (img[o + 1] & 0xf0) !== 0 || img[o + 4] !== (0x10 | img[o + 1])) continue;
    for (let k = o - 1; k > o - SECOND_GATE_SPAN && k > 0; k--) {
      const c = callAt(img, k);
      if (!c) continue;
      const x = bytesAt(img, c.to, [0xfc, 0xa8, n, n, n, n, 0xf0, 0x50, 0xde]) ? u32(img, c.to + 2)
        : bytesAt(img, c.to, [n, 0xb0, 0x00, 0xc9, 0x0a, 0xfc, 0xcc, n, n, n, n, 0xca, n, 0xfc, 0xa9, n, n, n, n, 0xf0, 0x54]) ? u32(img, c.to + 15) : null;
      if (x === null || x >= time - 8 || x < time - 8 - SECOND_REC_SPAN) continue;
      recs.set(x, [...(recs.get(x) ?? []), o]);
      break;
    }
  }
  if (recs.size !== 1) throw new Error(`${rule}: ${recs.size} bytes hold the time left's store back (${[...recs].map(([x, at]) => `${h8(x)} at ${at.map(D)}`).join('; ')}), want one`);
  if (stores.length !== 1) throw new Error(`${rule}: the callback ${D(entry)} is stored into a record at ${stores.map(D)}, want one`);
  // the running value: the setter's call in one of the forms
  const rec = [...recs.keys()][0], runs = [];
  const sets = (f) => { for (let k = f; k < f + RUN_SETTER_SPAN && !isRet(img, k); k++) if (bytesAt(img, k, [0xfc, 0x8a]) && (u32(img, k + 2) === rec || u32(img, k + 2) === rec + 1)) return true; return false; };
  for (const [before, after] of RUN_FORMS) {
    const pat = [...before, 0x80, n, ...after];
    for (let o = img.indexOf(pat[0]); o >= 0 && o + pat.length <= img.length; o = img.indexOf(pat[0], o + 1)) {
      if (bytesAt(img, o, pat) && sets(callAt(img, o + before.length + 2).to)) runs.push(o + before.length);
    }
  }
  if (runs.length !== 1) throw new Error(`${rule}: ${runs.length} calls set the recording byte at a movie's start (${runs.map(D)}), want one`);
  return { fn: 0x50000000 + entry, time, rec, run: img[runs[0] + 1] };
}

// The rate of S-RELSEQ's recording on the same bodies (fact 'movie_second_rate', src/lab/camapp.mjs movsecond_rate;
// docs/model-survey.md finding 203). E144's addresses, D unless tagged:
// - true24: when the movie mode's rate code 24 is 24.00 pictures a second and not 23.976, by the function that turns the
//   code into the row of the rates (0x5032655d; its rows' doubles are 23.97, 24, 25, 29.97, 50 and 59.94): 'c4k' at the
//   picture size code 9 (4096 x 2160) alone, 'always' on E148, which has a code 23 for the other, 'never' on the E118
//   family, whose rows have no 24.00
// - speed: the setting of a slow or quick movie, read by the mode in the getters after the rate's (0x5032a069): 61554,
//   the speed in percent, 100 (normal) in an ordinary movie's modes (X), and on E148 27682, the rate it is recorded at,
//   0 in them (0x5032e739 takes 0 as 100 percent)
// X, a scan of the 16 images: one of each on every one. Throws for none or two
const RATE_TRUE24 = {                                                                 // from what the code 24 gives, or from the bra before it
  c4k: [0x1d, 0xa5, 0x09, 0xc9, 0x06, 0x80, 0x01, 0xca, 0x13, 0x00, 0xca, 0x10, 0x80, 0x02],
  always: [0xca, 0x1b, 0x00, 0xca, 0x14, 0x80, 0x01, 0xca, 0x10, 0x80, 0x02, 0xca, 0x0c, 0x80, 0x03],
  never: [0xca, 0x17, 0x00, 0xca, 0x10, 0x80, 0x01, 0xca, 0x0c, 0x80, 0x02, 0xca, 0x08, 0x80, 0x03],
};
const RATE_GETTER = [0x81, 0xfc, 0xcc, 0x61, 0xf0, 0x00, 0x00, 0x90, 0x00, 0x1d, 0xdd, null, null, null, null, 0xc0, 0x0c, 0x14, 0xdf, 0x00, 0x04], RATE_SPEED_SPAN = 0x160;   // (E148: 0x150 bytes between the two)
export function movieSecondRate(img) {
  const rule = 'movieSecondRate', n = null, D = (o) => h8(0x50000000 + o);
  const film = Object.entries(RATE_TRUE24).flatMap(([k, pat]) => { const o = oneAt(img, pat, rule, `functions of the rate's row (${k})`); return o === null ? [] : [[o, k]]; });
  if (film.length !== 1) throw new Error(`${rule}: ${film.length} functions of the rate's row (${film.map(([o, k]) => `${k} ${D(o)}`)}), want one`);
  const rate = oneAt(img, RATE_GETTER, rule, 'getters of the movie mode\'s rate'), speeds = [];
  if (rate === null) throw new Error(`${rule}: no getter of the movie mode's rate`);
  for (let o = rate + 1; o < rate + RATE_SPEED_SPAN; o++) {
    const [setting, p] = bytesAt(img, o, [0x81, 0xfc, 0xcc, n, n, 0x00, 0x00]) ? [u32(img, o + 3), o + 7] : bytesAt(img, o, [0x81, 0x2c]) ? [img[o + 2] | img[o + 3] << 8, o + 4] : [null, o];
    if (setting !== null && bytesAt(img, p, [0x90, 0x00, 0x1d, 0xdd, n, n, n, n, 0xc0, 0x0c, 0x1c, 0xdf, 0x00, 0x04])) speeds.push([o, setting]);
  }
  if (speeds.length !== 1) throw new Error(`${rule}: ${speeds.length} getters of the movie mode's speed (${speeds.map(([o]) => D(o))}), want one`);
  const [[, setting]] = speeds, zero = [];
  if (setting !== 61554) for (let o = rate; o < speeds[0][0]; o++) if (bytesAt(img, o, [0x1c, 0xa0, 0x00, 0xc9, 0x07, 0x80, 0x64])) zero.push(o);
  if (setting !== 61554 && zero.length !== 1) throw new Error(`${rule}: the setting ${setting} is not known to be an ordinary movie's at 0`);
  return { true24: film[0][1], speed: { setting, normal: zero.length ? 0 : 100 } };
}

// The time code of S-RELSEQ's recording (fact 'movie_second_timecode', src/lab/camapp.mjs movtc_run; docs/model-survey.md
// finding 203) on the bodies whose movie module keeps the recorded time (movieSecond, given as second), by the users of
// the trace strings its functions open with. D from E144's code and E118's; the others' by the same forms:
// - begin (E144 0x50327b3f, "*RS", no argument): the setting 884's time code (or in Free Run the clock's) through the
//   library's operation 4 into the raw count, the movie context's +32: raw
// - update (0x50327a4b, "*CT", no argument): with the recording byte not 0 the raw count through operation 1 into the
//   context's +24, seconds, and +28, the frame, which the movie time query hands to the GUI
// - end (0x50327bda, "*RE", d0 the last picture's count): in Rec Run alone, one more than it kept in the setting 884 and
//   in +24 and +28
// - the raw count itself is counted as each picture is sent, in line in the picture's function ("*E0" 0x50326a69 and
//   "*EI" 0x50326a86): one more, at the rate codes 50 and 60 only for every second picture
// X, a scan of the 16 images: one user of each on eleven of them; E129, E130, E132, E133 and E145 hold *RS, *CT and *RE
// without a user and the other two not at all, and show no time code while recording. Returns undefined where none has a
// user; throws where some have, for two users of one and for another form
const TC_TRACE = [0x2c, 0x00, 0x20, 0xfc, 0xdc, null, null, null, null, 0xdd];         // mov 8192,d0; mov STRING,a0; call
const TC_BEGIN_SPAN = 0x9c, TC_COUNT = [0xa0, 0x32, 0xc8, 0x06, 0xa0, 0x3c, 0xc9, null], TC_COUNT_SPAN = 0x50;
export function movieSecondTimecode(img, second) {
  const rule = 'movieSecondTimecode', n = null, D = (o) => h8(0x50000000 + o), { base } = imageBase(img), context = second.time - 8;
  const loads = (s) => findString(img, s, { nul: true, after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0)).filter((p) => img[p + 1] === 0xdc);
  const users = ['*RS', '*CT', '*RE', '*E0', '*EI'].map((s) => [s, loads(s)]);
  if (users.every(([, l]) => !l.length)) return undefined;
  if (users.some(([, l]) => l.length !== 1)) throw new Error(`${rule}: the time code's traces are loaded at ${users.map(([s, l]) => `${s} ${l.map(D)}`).join('; ')}, want one each`);
  const [begin, update, ending, half, whole] = users.map(([, [p]]) => p), end = ending - 4;
  for (const [s, at, o] of [['*RS', begin - 3, begin - 3], ['*CT', update - 3, update - 3], ['*RE', end, end + 1]]) {
    if (!isRet(img, at - 3) || !bytesAt(img, o, TC_TRACE)) throw new Error(`${rule}: no function opens with the trace ${s} at ${D(at)}`);
  }
  if (img[end] !== 0x82) throw new Error(`${rule}: the time code's end at ${D(end)} does not keep its count, d0`);
  // begin's store of the raw count: the context's getter, `mov (d8,sp),a0; mov (d8,sp),d0; mov d0,(32,a0)`
  const stores = [];
  for (let o = begin; o < begin + TC_BEGIN_SPAN; o++) {
    if (bytesAt(img, o, [0x5c, n, 0x58, n, 0xf8, 0x10, 0x20]) && bytesAt(img, callAt(img, o - 5)?.to ?? -1, [0xfc, 0xcc, ...le32(context), 0x60])) stores.push(o);
  }
  if (stores.length !== 1) throw new Error(`${rule}: the time code's start at ${D(begin - 3)} puts the context's +32 at ${stores.map(D)}, want one`);
  // the count: both traces after one halving at 50 and 60, each with the context's +32 counted up beside it
  const from = [...Array(TC_COUNT_SPAN).keys()].map((k) => half - k).filter((o) => bytesAt(img, o, TC_COUNT));
  const counted = (p) => bytesAt(img, p - 10, [0xf8, 0x05, 0x20, 0x2c, 0x00, 0x20, 0x44, 0xf8, 0x15, 0x20]) || (bytesAt(img, p - 3, [0xf8, 0x02, 0x20]) && bytesAt(img, p + 6, [0x40, 0xf8, 0x12, 0x20]));
  if (from.length !== 1 || !counted(half) || !counted(whole) || whole - half > TC_COUNT_SPAN || whole < half) {
    throw new Error(`${rule}: no count of a picture, halved at 50 and 60, at ${D(half)} and ${D(whole)}`);
  }
  return { begin: 0x50000000 + begin - 3, update: 0x50000000 + update - 3, end: 0x50000000 + end, raw: (context + 32) >>> 0 };
}

// The movie recorder's file on the same bodies, as S-MOVFILE makes it (fact 'movie_second_file'; docs/model-survey.md
// finding 203): movieFile's steps, which these bodies' AVM recorder makes with E143's blocks and codes but other code.
// D from E144's code, E142's and E118's; the others' by the same forms:
// - open (E144 0x503e747f, d0 the path, 0 or 1, d1 the file's index, a0 the name's buffer) fills the block at block +
//   S * path + 64 * index (+0 op 1, +2 the drive's byte, +4 the folder's name, +16 and +20 the clock's time), has the
//   file module open the next DCF number's fnode (code 58) and answers the name in a0's buffer, with the extension MOV;
//   0 is its good answer. Three forms, by the index's bound and by S: 200 files and 12800 bytes (E144, E148), 13 and
//   832, 5 and 320 (the E118 family)
// - drive: the byte of path 0 it takes the drive from; null on the E118 family, which has one slot and reads a setting
// - fill, kind: the stop's completion, for each file (0x503e6a5f..0x503e6ae1): the fnode's cluster and size filled from
//   the file, op 2 in the block, kind in the fnode's +88, the registration (code 51)
// - remove: a cancelled recording's (0x503e6b9b..): the file removed by its name, then op 8 and code 56
// - quality: the setting of 96 kHz sound (7521, MODE_AUDIO_QUALITY), where the image reads one (E144 0x5030f92a; five
//   bodies: E144, E148, E139, E134, E137), else null: 48 kHz and 16 bits
// A recording's least length is no table here: the stop is taken from the first picture on, and the completion drops
// only a file with nothing but its header (0x503e88da)
// X, a scan of the 16 images: one of each on every one. Throws for none or two
const FILE_OPEN = [
  [[0xfa, 0xc9, 0xc8, 0x00, 0xc0, 0x05, 0xcc, null, 0x01], 12800], [[0xa5, 0x0d, 0xc0, 0x05, 0xcc, null, 0x01], 832], [[0xa5, 0x05, 0xc0, 0x05, 0xcc, null, 0x01], 320],
];
const FILE_OPEN_SPAN = 0x98, FILE_DONE_SPAN = 0x40, FILE_FILL_SPAN = 0x68;            // (code 58 0x87 bytes in, code 51 0x31 bytes after the op, the fill 0x4f before it)
export function movieSecondFile(img) {
  const rule = 'movieSecondFile', n = null, D = (o) => h8(0x50000000 + o), ID = [0xfc, 0xac, n, n, n, n];
  const one = (l, what) => { if (l.length !== 1) throw new Error(`${rule}: ${l.length} ${what} (${l.map(D)}), want one`); return l[0]; };
  // a request of the file module's queue in img[from, to): its id, then the code and the call
  const asks = (from, to, code) => { for (let o = from; o < to; o++) if (bytesAt(img, o, [0x18, 0x85, code]) && callAt(img, o + 3)) { for (let k = o - 9; k < o - 5; k++) if (bytesAt(img, k, ID)) return true; } return false; };
  const opens = [];
  for (let o = img.indexOf(0x43); o >= 0; o = img.indexOf(0x43, o + 1)) {
    if (!bytesAt(img, o, [0x43, 0x14, 0x9f, 0x00, 0x15, 0x46, n]) || !isRet(img, o - 3)) continue;
    for (const [bound, stride] of FILE_OPEN) if (bytesAt(img, o + 7, bound)) opens.push([o, o + 7 + bound.length, stride]);
  }
  const open = one(opens.map(([o]) => o), 'openings of a recording\'s file'), [, body, stride] = opens[0], fields = [];
  for (let o = body; o < body + 0x28; o++) {
    if (!bytesAt(img, o, [0xfc, 0xce, n, n, n, n, 0xe6, 0xe2, 0xf1, 0xe8, 0x80, 0x01, 0xf0, 0x70])) continue;            // mov BLOCK,d2; add; add; mov d2,a0; mov 1,d0; movhu d0,(a0)
    fields.push([o, u32(img, o + 2), bytesAt(img, o + 14, [0x58, 0x18, 0xfc, 0xdc, n, n, n, n, 0xf4, 0x00]) ? u32(img, o + 18) : bytesAt(img, o + 14, [0x9c, 0xfc, 0xcc]) ? null : undefined]);
  }
  one(fields.map(([o]) => o), `blocks of the opening at ${D(open)}`);
  const [, block, drive] = fields[0], strided = [...Array(0x20).keys()].some((k) => bytesAt(img, body + k, [0xfb, 0x15, stride & 255, stride >> 8]));
  if (!strided || drive === undefined || (drive === null) !== (stride === 320) || !asks(open, open + FILE_OPEN_SPAN, 58)) throw new Error(`${rule}: the opening at ${D(open)} is not the form with ${stride} bytes a path`);
  // the completion and the cancelled recording's
  const dones = [], gone = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (bytesAt(img, o, [0x80, 0x02, 0xf0, 0x72, 0xf8, 0x26, 0x18, 0x80, n, 0xf8, 0x51, 0x58]) && asks(o, o + FILE_DONE_SPAN, 51)) dones.push(o);
    if (bytesAt(img, o, [0x80, 0x08, 0xf0, 0x72, 0xf8, 0x22, 0x18, 0xf1, 0xdd, 0x80, n, 0xf8, 0x50, 0x58]) && asks(o, o + FILE_DONE_SPAN, 56)) gone.push(o);
  }
  const done = one(dones, 'registrations of a recording\'s file'), cancel = one(gone, 'cancelled recordings');
  const fills = [], removes = [];
  for (let o = done - FILE_FILL_SPAN; o < done; o++) if (callAt(img, o) && (bytesAt(img, o - 4, [0xf8, 0x20, 0x18, 0x99]) || bytesAt(img, o - 4, [0xf8, 0x21, 0x18, 0x99]))) fills.push(o);
  for (let o = cancel - 0x20; o < cancel; o++) { const c = callAt(img, o); if (c && bytesAt(img, o + c.len, [0xf1, 0xe0, 0xb0, 0x00, 0xc9])) removes.push(o); }
  const fill = callAt(img, one(fills, `fills of the fnode before ${D(done)}`)).to, remove = callAt(img, one(removes, `removals before ${D(cancel)}`)).to;
  if (img[done + 8] !== img[cancel + 10]) throw new Error(`${rule}: the kinds at ${D(done)} and ${D(cancel)} are ${img[done + 8]} and ${img[cancel + 10]}`);
  let quality = null;
  for (let o = img.indexOf(0x2c); o >= 0 && quality === null; o = img.indexOf(0x2c, o + 1)) if (bytesAt(img, o, [0x2c, 0x61, 0x1d, 0x90, 0x00])) quality = 7521;
  return { open: 0x50000000 + open, block, drive, fill: 0x50000000 + fill, remove: 0x50000000 + remove, kind: img[done + 8], quality };
}

// The touch shutter's two transactions (fact 'touch_shoot', src/lab/camapp.mjs S-MOVAREA and S-RELSEQ;
// docs/hle-gaps/4.3.md 4.3.84), by the traces of three functions, each held and loaded once on all 19 images (X, the
// rule on each). D from E143's code, the others' by the same forms:
// - OlyHfwOpeShoot::getMovableArea (its start trace loaded at 0x50adac35), the GUI's question which part of the screen
//   a touch may name: it builds the request (0x50adacb6 -> 0x50ac13f8: `mov N,d0; movhu d0,(4,a0); mov d2,(32,a0)`, N
//   the transaction's id, +32 the zoom type), calls the synchronous exec (0x50adacc0 -> 0x50af7cbe) and reads 16 bytes
//   of its reply. area.tra is N: 988 on E143, E146 and E147, 994 on E144 and E139, 990 on E148, 989 on E137, E140 and
//   E142, 999 on E145 and 16456 on the other nine; exec is the exec.
// - The exec keeps a reply in its object (0x50af7d05..0x50af7d28): `mov STR,a0; mov 129,d1; call NEW; mov 16,a1; add
//   a3,a1; mov a0,(a1); movhu (24,sp),d0; movhu d0,(28,a3)`: a block of the reply's length from NEW at +16, the length
//   at +28 (what the reply's reader 0x50af7c75 takes, and the object's destructor 0x50af7c19 frees). area.alloc is NEW.
// - CapThr_ThroughImage::getMovableArea(d0 the zoom type, a0 the object, a1 -> eight words) computes the area
//   (0x50bcd19d, its start trace loaded in its first instructions): the shooting component's answer is its eight words
//   as halfwords (0x50af4fe2..0x50af502e). area.fn is its entry, right after the `mov (W),a0; ret [a2,a3],12` that ends
//   the class's instance getter; area.object is W.
// - OlyHfwOpeShoot::notifyGesture(d0 the gesture, 0 the touch and 1 its end) builds the request of the same form with a
//   second word at +36 (0x50ac132f), all its builders one id: gesture.tra, 984 on E143. A touch's is sent where
//   OlyHfwOpeShoot::isTouchShootExc (named by its own trace) allows the shot. On E143, E146, E147, E144, E148, E139,
//   E134, E137, E140 and E142 that test is asked for the second argument 1 alone (`mov (12,sp),d0; cmp 1,d0; bne`,
//   0x50ade8df; +36 holds it): gesture.kind is 1. On the others every touch it notifies passes the test: kind null.
// Returns undefined where an image holds none of the traces; throws for a trace held or loaded twice, or another form.
const TOUCH_TRACES = { area: 'OlyHfwOpeShoot::getMovableArea start pArea = 0x%08x', fn: 'CapThr_ThroughImage::getMovableArea start movableArea = 0x%08x',
  gesture: 'OlyHfwOpeShoot::notifyGesture start gesture = %d', test: 'OlyHfwOpeShoot::isTouchShootExc Not SHOOTING_TYPE_NORMAL' };
const TOUCH_SPAN = 0x200, TOUCH_REQUEST = [0x60, 0x2c, null, null, 0xf8, 0x70, 0x04, 0xf8, 0x18, 0x20], TOUCH_HEAD = 0x10, TOUCH_FN_HEAD = 8;
const TOUCH_INSTANCE = [0xfc, 0xa0, null, null, null, null, 0xdf, 0x30, 0x0c];
const TOUCH_REPLY = [0xfc, 0xdc, null, null, null, null, 0x2d, null, null, 0xdd, null, null, null, null, null, null, 0x95, 0x10, 0xf1, 0x7d, 0xf0, 0x11, 0xf8, 0xbc, 0x18,
  0xf8, 0x73, 0x1c];
export function touchShoot(img) {
  const { base } = imageBase(img), D = (o) => h8(0x50000000 + o), rule = 'touchShoot';
  const load = {};
  for (const [k, t] of Object.entries(TOUCH_TRACES)) {
    const held = findString(img, t, { nul: true, after: true }), at = held.flatMap((o) => loadsOf(img, base + o));
    if (!held.length) continue;
    if (held.length > 1 || at.length !== 1) throw new Error(`${rule}: "${t}" is held ${held.length} times and loaded at ${at.map(D).join(', ')}, want once each`);
    load[k] = at[0];
  }
  if (!Object.keys(load).length) return undefined;
  for (const k of Object.keys(TOUCH_TRACES)) if (load[k] === undefined) throw new Error(`${rule}: the image does not hold "${TOUCH_TRACES[k]}"`);
  // the request builders called within a function's span: {at, len, id}
  const builders = (from) => {
    const out = [];
    for (let p = from; p < from + TOUCH_SPAN; p++) {
      const c = callAt(img, p);
      if (!c || c.to < 0 || c.to + 0x20 > img.length) continue;
      for (let b = c.to; b < c.to + TOUCH_HEAD; b++) if (bytesAt(img, b, TOUCH_REQUEST)) out.push({ at: p, len: c.len, id: img[b + 2] | img[b + 3] << 8 });
    }
    return out;
  };
  // getMovableArea: its first builder; the exec is the next call after it
  const ask = builders(load.area)[0];
  if (!ask) throw new Error(`${rule}: no request built within 0x${TOUCH_SPAN.toString(16)} bytes after ${D(load.area)}`);
  let exec = null;
  for (let p = ask.at + ask.len; p < ask.at + 0x20 && exec === null; p += insnLength(img[p], img[p + 1])) exec = callAt(img, p);
  if (exec === null) throw new Error(`${rule}: no call after the request's at ${D(ask.at)}`);
  const kept = oneAt(img, TOUCH_REPLY, rule, 'reply copies in the exec', exec.to, exec.to + 0x100);
  if (kept === null) throw new Error(`${rule}: the exec ${D(exec.to)} does not keep a reply at +16 and +28`);
  let fn = null;
  for (let p = load.fn; p >= load.fn - TOUCH_FN_HEAD && fn === null; p--) if (bytesAt(img, p - TOUCH_INSTANCE.length, TOUCH_INSTANCE)) fn = p;
  if (fn === null) throw new Error(`${rule}: no instance getter ends within ${TOUCH_FN_HEAD} bytes before ${D(load.fn)}`);
  const told = builders(load.gesture), ids = new Set(told.map((b) => b.id));
  if (ids.size !== 1) throw new Error(`${rule}: notifyGesture builds the requests ${[...ids].join(', ') || 'none'}, want one id`);
  const tests = [];
  for (let p = load.gesture; p < load.gesture + TOUCH_SPAN; p++) { const c = callAt(img, p); if (c && load.test >= c.to && load.test < c.to + 0x20) tests.push(p); }
  if (tests.length !== 1) throw new Error(`${rule}: notifyGesture calls isTouchShootExc at ${tests.map(D).join(', ') || 'no place'}, want one`);
  // `mov (12,sp),d0; cmp K,d0`, a branch and `mov a2,a0` right before the test's call
  const k = [7, 10].map((n) => tests[0] - n).find((o) => bytesAt(img, o, [0x58, 0x0c, 0xa0]));
  return { exec: 0x50000000 + exec.to, area: { tra: ask.id, fn: 0x50000000 + fn, object: u32(img, fn - TOUCH_INSTANCE.length + 2), alloc: 0x50000000 + callAt(img, kept + 9).to },
    gesture: { tra: told[0].id, kind: k === undefined ? null : img[k + 3] } };
}

// The sound component's level readout (fact 'sound_level', src/lab/camapp.mjs S-SNDLEVEL; docs/model-survey.md finding
// 179), E143's addresses, D unless tagged:
// - end: the function that notifies its end (0x50b8398e; no arguments): the category registry's notify 0x50ab8390 with
//   category 96 twice and 302, CBS_END_SOUND_LEVEL: `clr d0; mov d0,(4,sp); mov 96,d0; mov d0,d1; mov 302,a1; call`
//   after the call of the registry's getter. 303, ABORT, has a function of its own beside it
// - request: the id of the request that asks for a readout, which the component sends itself again after it: the step
//   (0x50ce60ae) calls the readout (0x50b8365d, which calls end within SOUND_READ_SPAN bytes), tests its answer
//   (`cmp 0,d0; beq`) and builds the request (0x50ac0021: a call, `mov imm32,d0; mov d0,(a0); mov ID,d0;
//   movhu d0,(4,a0)`), the application's too
// X, the images of all 19 bodies: one of each. Returns undefined where no function notifies the end; throws for two
// of either or a step without the request
const SOUND_READ_SPAN = 0x50, SOUND_STEP_SPAN = 0x60;
const SOUND_END = [0x00, 0x42, 0x04, 0x80, 0x60, 0x81, 0x25, 0x2e, 0x01];
export function soundLevel(img) {
  const rule = 'soundLevel', n = null, D = (o) => h8(0x50000000 + o), ends = [], ids = new Map();
  for (let o = img.indexOf(0xdd); o >= 0 && o + 23 <= img.length; o = img.indexOf(0xdd, o + 1)) {
    if (bytesAt(img, o + 7, SOUND_END) && callAt(img, o + 16)) ends.push(o);
  }
  if (!ends.length) return undefined;
  if (ends.length > 1) throw new Error(`${rule}: ${ends.length} functions notify the sound level's end (${ends.map(D)}), want one`);
  const [end] = ends, reads = callsTo(img, end);
  for (const c of callsWhere(img, (to) => reads.some((r) => r >= to && r < to + SOUND_READ_SPAN))) {
    if (!bytesAt(img, c.at + c.len, [0xa0, 0x00, 0xc8])) continue;
    for (let p = c.at + c.len; p < c.at + SOUND_STEP_SPAN; p += insnLength(img[p], img[p + 1])) {
      const make = callAt(img, p), base = make && callAt(img, make.to);
      if (!base || !bytesAt(img, make.to + base.len, [0xfc, 0xcc, n, n, n, n, 0x60, 0x2c, n, n, 0xf8, 0x70, 0x04])) continue;
      const at = make.to + base.len + 8;
      ids.set(img[at] | img[at + 1] << 8, c.at);
    }
  }
  if (ids.size !== 1) throw new Error(`${rule}: ${ids.size} requests of the readout's step (${[...ids].map(([id, at]) => `${id} at ${D(at)}`).join('; ')}), want one`);
  return { request: [...ids.keys()][0], end: 0x50000000 + end };
}

// RECORDING_MOVIE's function direct id (fact 'func_movie', src/lab/camapp.mjs S-RELSEQ, whose observer at funcDirect's
// start takes it as the recording): the id of its row in the function name table, rows of three words {id, 2, name}
// after a row {0, 0, "NONE"} (E143 0x612c303c, its row 27 at 0x612c3180; the ids rise but need not be the row's index:
// E125's table skips 13, D). Its row is the one whose name is the string "RECORDING_MOVIE" and from which the rows of
// kind 2 run back to NONE's, their ids falling. 26 on the E118 family, E129, E130, E132, E133, E137, E140, E142 and
// E145, 27 on E125, E134, E139, E143, E144, E146 and E148, 28 on E147 (D); REC starts the function of that id on all
// but E129, E132 and E133, where no REC of the lab's started one (X, docs/hle-gaps/4.5.md 4.5.2, 4.5.3). The rows are
// word aligned (D, every body). Returns undefined where no such row is found; throws for two.
const FUNC_NAME_KIND = 2, FUNC_NAME_ROWS = 256;
export function funcMovie(img) {
  const { base } = imageBase(img), at = (a) => (a >= base && a + 12 <= base + img.length ? a - base : null);
  const cstr = (a) => { const o = at(a); if (o === null) return null; const e = img.indexOf(0, o); return e < 0 || e - o > 64 ? null : String.fromCharCode(...img.subarray(o, e)); };
  const found = [];
  for (const s of findString(img, 'RECORDING_MOVIE', { nul: true, after: true })) {
    const name = (base + s) >>> 0;
    for (let p = 8; p + 4 <= img.length; p += 4) {
      if (u32(img, p) !== name || u32(img, p - 4) !== FUNC_NAME_KIND) continue;
      const row = p - 8, id = u32(img, row);
      let r = row, last = id, rising = true, k = 0;
      for (; k < FUNC_NAME_ROWS && r >= 12 && u32(img, r - 8) === FUNC_NAME_KIND; k++) {
        r -= 12;
        if (u32(img, r) >= last) rising = false;
        last = u32(img, r);
      }
      r -= 12;
      if (r >= 0 && rising && u32(img, r) === 0 && u32(img, r + 4) === 0 && cstr(u32(img, r + 8)) === 'NONE' && last >= 1) found.push(id);
    }
  }
  if (found.length > 1) throw new Error(`funcMovie: ${found.length} RECORDING_MOVIE rows in function name tables (ids ${found.join(', ')}), want one`);
  return found[0];
}

// The PC state's USB-disconnect power-off (fact 'power_off.usb_disconnect'; S-NOPOWEROFF stepped over it through
// MODEL_INFO.call_skips until the idle image's switch states kept the starts out of the PC state, src/fw/models.mjs,
// and no stand-in reads it now): the call that posts the power-off in the function traced "UsbDisconnectSubAppStatePc",
// the first call after its "startPowerOff" trace that `mov imm8,d0; mov a2,a0` (80 nn 98) directly precedes (E143
// 0x510617bd, its trace loaded at 0x5106174a, `mov 8,d0; mov a2,a0; call 0x5105cdf8`; E144 0x50cf0e21 and E139
// 0x50c9bdcc, their S-NOPOWEROFF sites by hand before the rule; E137 0x50c3ef76, its trace at 0x50c3ef0f, `mov 7,d0;
// call 0x50c3b781`; D). One on each of the 18 expanded images but E118's, which holds no "startPowerOff" (X, a byte
// scan); the event is 8 on E143, E146, E147, E144, E139, E140 and E142, 7 on the others (X). Returns the call's address
// (disassembly notation), or undefined where the traces are not held; throws for a trace held or loaded twice, or a
// walk that meets the return first.
const USB_OFF_TRACE = 'UsbDisconnectSubAppStatePc', POWER_OFF_TRACE = 'startPowerOff', POWER_OFF_WALK = 80;
export function usbPowerOff(img) {
  const { base } = imageBase(img), held = (s) => findString(img, s, { nul: true, after: true }).map((o) => base + o);
  const usb = held(USB_OFF_TRACE), off = held(POWER_OFF_TRACE);
  if (!usb.length || !off.length) return undefined;
  const loads = loadsOf(img, usb[0]);
  if (usb.length > 1 || off.length > 1 || loads.length !== 1) throw new Error(`usbPowerOff: "${USB_OFF_TRACE}" ${usb.length} times, loaded ${loads.length} times, "${POWER_OFF_TRACE}" ${off.length} times, want one each`);
  let p = loads[0], traced = false;
  for (let k = 0; k < POWER_OFF_WALK && !isRet(img, p); k++) {
    if (loadAt(img, p) === off[0]) traced = true;
    const c = callAt(img, p);
    if (traced && c && img[p - 3] === 0x80 && img[p - 1] === 0x98) return 0x50000000 + p;
    p += c ? c.len : insnLength(img[p], img[p + 1]);
  }
  throw new Error(`usbPowerOff: no power-off post after the trace at ${h8(0x50000000 + loads[0])}`);
}

// The GUI canvas, its OSD layer banks and the kind-3 record (fact 'gui', src/lab/osd.mjs STRIDE, HEIGHT,
// EXPECTED_RECORDS, KIND3_AREA): {stride, height, banks, kind3}, read from two places:
// - the layer record creator: its kind-3 branch fills the one static record, `movbu (4,sp),d0; mov d0,(K+4); mov
//   base,d0; mov d0,(K); mov stride,d0; movhu d0,(K+8); mov height,d0; movhu d0,(K+10)` (kind3: [base, height]), and
//   its other branch gives each record it takes from a bank its stride and height, `mov stride,d0; movhu d0,(8,a2);
//   mov height,d0; movhu d0,(10,a2)`, within GUI_RECORD_SPAN bytes after (E143 0x5101146b and 0x510114fa, {0xb6ecc800,
//   1664, 2400} and 1664 x 1200; E144 0x50ca4d4a and 0x50ca4dd8, {0xaf3c3000, 1152, 1536} and 1152 x 768; E139
//   0x50c5253f, {0xaf270000, 1152, 1536} and 1152 x 768; D);
// - the OSD bank setup: one block per bank 0x0b, 0x0c, 0x0d, `mov count,d0; mov d0,(4,sp); clr d0; mov d0,(8..20,sp);
//   mov imm32,a0; mov base,d0; mov size,d1; mov 0x0b00 (0x0c00, 0x0d00),a1; call` (banks: [base, size, count] in that
//   order; E143 0x50533df2.., two of 0x1e7800 each; E144 0x503ebfd0.. and E139 0x503e9115.., four of 0xd8000; D).
// Kind k's records are bank 0x0b + k's elements in order, base + element * size (X: E143's records, and E134's
// registry after its GUI's creation: 12 records, kind k's at 4k..4k+3, from 0xafca0000/0xaf940000/0xaf5e0000 by
// 0xd8000), each bank's element one stride x height canvas. One creator and one block per bank on each of the 18
// expanded images, the kind-3 stride the records' and each bank's size stride x height (X, a byte scan): 1664 x 1200,
// two per bank, on E143, E146 and E147 (E147's are E143's, which the lab ran it on before the rule); 1152 x 768, four,
// on E144, E139 and E134; 896 x 600, four on E137 and E125, two on the other ten (the E118 family's kind-3 area is
// 600 rows, every other 896-wide body's 1200). The GUI's 168-byte screen descriptor (E143 0x510bbd38: 1600 x 1200) is
// not the canvas: it gives E147 1024 x 768 and E137 800 x 1200 (X). Throws where the creator is not found once, a bank
// block is missing or doubled, or the sizes disagree.
const GUI_KIND3 = [0xf8, 0xb8, 0x04, 0xfc, 0x81, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0x81, null, null, null, null,
  0x2c, null, null, 0xfc, 0x83, null, null, null, null, 0x2c, null, null, 0xfc, 0x83];
const GUI_RECORD = [0x2c, null, null, 0xf8, 0x72, 0x08, 0x2c, null, null, 0xf8, 0x72, 0x0a], GUI_RECORD_SPAN = 0x100;
const GUI_BANK = [0x80, null, 0x42, 0x04, 0x00, 0x42, 0x08, 0x42, 0x0c, 0x42, 0x10, 0x42, 0x14, 0xfc, 0xdc, null, null, null, null,
  0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x25, 0x00], GUI_BANK_IDS = [0x0b, 0x0c, 0x0d];
export function guiCanvas(img) {
  const u16 = (o) => img[o] | img[o + 1] << 8, creators = [], banks = GUI_BANK_IDS.map(() => []);
  for (let o = img.indexOf(0xf8); o >= 0 && o + GUI_KIND3.length <= img.length; o = img.indexOf(0xf8, o + 1)) {
    if (!bytesAt(img, o, GUI_KIND3)) continue;
    const k = u32(img, o + 17);
    if (u32(img, o + 5) === k + 4 && u32(img, o + 26) === k + 8 && u32(img, o + 35) === k + 10) creators.push(o);
  }
  if (creators.length !== 1) throw new Error(`guiCanvas: ${creators.length} kind-3 record branches${creators.length ? ': ' + creators.map((o) => h8(0x50000000 + o)).join(', ') : ''}, want 1`);
  const [c] = creators, kind3 = { base: u32(img, c + 11), stride: u16(c + 22), height: u16(c + 31) };
  let r = c + GUI_KIND3.length;
  while (r < c + GUI_RECORD_SPAN && !bytesAt(img, r, GUI_RECORD)) r++;
  if (r === c + GUI_RECORD_SPAN) throw new Error(`guiCanvas: no record stride and height within ${GUI_RECORD_SPAN} bytes after the kind-3 branch at ${h8(0x50000000 + c)}`);
  const stride = u16(r + 1), height = u16(r + 7);
  for (let o = img.indexOf(0x25); o >= 0; o = img.indexOf(0x25, o + 1)) {
    const b = o - (GUI_BANK.length - 2), k = GUI_BANK_IDS.indexOf(img[o + 2]);
    if (img[o + 1] === 0x00 && k >= 0 && b >= 0 && bytesAt(img, b, GUI_BANK)) banks[k].push([u32(img, b + 21), u32(img, b + 27), img[b + 1]]);
  }
  const bad = banks.findIndex((x) => x.length !== 1);
  if (bad >= 0) throw new Error(`guiCanvas: ${banks[bad].length} setups of bank 0x${GUI_BANK_IDS[bad].toString(16)}, want 1`);
  const sizes = banks.map(([[, size]]) => size);
  if (kind3.stride !== stride || sizes.some((s) => s !== stride * height)) throw new Error(`guiCanvas: records ${stride} x ${height}, kind-3 stride ${kind3.stride}, bank sizes ${sizes.map(h8).join(', ')}`);
  return { stride, height, banks: banks.map(([x]) => x), kind3: [kind3.base, kind3.height] };
}

// The DRAM's size (board fact 'dram_size', src/machine.mjs, the 0x60000000 and 0xa0000000 regions): the end of the
// GUI's first OSD bank (guiCanvas), taken as the DRAM's end (I: the bank is placed at the top). E143's ends at
// 0xb8000000 (D: 0x50533df2), the 384 MiB the lab has mapped for E143 since its first runs; the E144 family's at
// 0xb0000000 or, on E133, E130, E129, E132, E118 and E120, 0xc0000000 (X, the facts of the 17 ported bodies), whose
// GUIs use DRAM above 384 MiB (E130's application start, with 384 MiB mapped, faulted in a word copy at 0x50b0c026
// whose last destination was 0xbfc59440, and runs on with 512 MiB, X). The banks sit below it, the first one ending
// there, on all 18 expanded images (X). Returns the size in bytes. On the E143 family (board dram_rule 'mm-bank0')
// the lab's DRAM is read from MM's bank 0 instead (mmBank0, mmDramSize, below).

// MM's bank 0 (the memory manager's first pool: MM kind 0, the still's Bayer and its kind-3 pair, docs/hle-gaps/4.3.md
// 4.3.14): MM's init constructs each bank's pool with `mov POOL,a0; mov BASE,d0; mov BLOCK,d1; mov HANDLE,a1; call`
// (fc dc imm32, fc cc imm32, fc cd imm32, then `mov 0,a1` 95 00 for bank 0 and `mov 256,a1` 25 00 01 for bank 1, the
// handle the bank << 8; E143 0x50533ba4: pool 0xa31f4e9c, base 0xb8000000, block 0x1ffec00, bank 1 at 0x50533bdc, D).
// X (E143, live view): the bank table 0x606dc498's entry 0 holds that pool (+4), whose +8 is the base and +12 the
// block, as rawframe.mjs reads them. The rule takes the one such site whose base lies in the DRAM's uncached view
// (0xa0000000..0xc0000000) with bank 1's `mov 256,a1` within 0x40 bytes after it (E143 0x50533ba4, E146 0x50510d83,
// E147 0x5051ff0c: each base 0xb8000000, block 0x1ffec00, X). Returns {pool, base, block, at}; throws for none or
// several.
const MM_BANK0_CALL = [0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x95, 0x00, 0xcd];
export function mmBank0(img) {
  const hits = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 + MM_BANK0_CALL.length <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xdc || !bytesAt(img, p + 6, MM_BANK0_CALL)) continue;
    const base = u32(img, p + 8), block = u32(img, p + 14);
    if (base < 0xA0000000 || base >= 0xC0000000 || !block) continue;
    const next = img.subarray(p + 6 + MM_BANK0_CALL.length, p + 6 + MM_BANK0_CALL.length + 0x40);
    if (!next.some((_, k) => bytesAt(next, k, [0x25, 0x00, 0x01]))) continue;
    hits.push({ pool: u32(img, p + 2), base, block, at: 0x50000000 + p });
  }
  if (hits.length !== 1) throw new Error(`mmBank0: ${hits.length} pool constructions of MM's bank 0 in the DRAM's uncached view, want 1${hits.length ? `: ${hits.map((h) => h8(h.at)).join(', ')}` : ''}`);
  return hits[0];
}

// The lab's DRAM on the E143 family (board fact 'dram_size' where the family's dram_rule is 'mm-bank0'): the bus DRAM
// from 0xa0000000 to the end of the 128 MiB bus segment holding MM's bank 0's first block. The CPU reaches bus
// 0xb8000000.. through its window, which shows one segment of 2^27 bytes (src/dev/bus.mjs, A17), at reset segment 0x17
// (bus 0xb8000000..0xc0000000); MM's own address classifier splits the bus at the same places (0x50533a98:
// classes 9, 10 and 11 below 0xa0000000, 0 from there to 0xb8000000, 1 below 0xc0000000, then 2 to 7, one per
// 0x08000000, up to 0xf0000000, and 8 above, D). E143, E146 and E147:
// bank 0 at 0xb8000000, so 0xa0000000..0xc0000000, 512 MiB, the end of the DRAM's uncached view (cached(), the lab's
// largest DRAM, src/core/mem.mjs DRAM_MAX). It holds bank 0's first four blocks (the shot's handles 1..3 end at
// 0xbdffc400, X) and the play module's buffer 0xbc857f00 on E146 and E147 (X, docs/hle-gaps/4.8.md 4.8.18). MM's banks
// reach much further (bus 0x08000000.. and 0xc0000000..0xff0d9c00, X: 4.3.14), so the camera's DRAM is larger (I):
// this is the part the CPU's uncached view and the window's reset segment show, not the camera's size. Throws where
// bank 0 lies below the GUI's banks' end (dramSize; E143 family: both 0xb8000000) or its first block crosses the
// segment's end. Returns the size in bytes.
const BUS_SEGMENT = 2 ** 27;
export function mmDramSize({ base, block }, gui) {
  const end = (Math.floor(base / BUS_SEGMENT) + 1) * BUS_SEGMENT;
  if (0x60000000 + dramSize(gui) > cached(base)) throw new Error(`mmDramSize: MM's bank 0 at ${h8(base)} lies below the GUI's banks' end ${h8(0xa0000000 + dramSize(gui))}`);
  if (base + block > end || end > 0xC0000000) throw new Error(`mmDramSize: MM's bank 0 block ${h8(base)}+0x${block.toString(16)} past its bus segment's end ${h8(end)} or the uncached view's`);
  return end - 0xA0000000;
}

// The live view's bank, MM's 0x0a (board fact 'lv_bank': src/dev/bus.mjs backs it, src/lab/display.mjs puts S-SCENE's
// frame in its first element). MM's init constructs each picture bank from its count and geometry: `mov COUNT,d0; mov
// d0,(4,sp); clr d0; mov d0,(8,sp); mov WIDTH,d0; mov d0,(12,sp); mov HEIGHT,d0; mov d0,(16,sp); mov BYTES,d0; mov
// d0,(20,sp); mov POOL,a0; mov BASE,d0; mov SIZE,d1; mov 0xa00,a1; call`, the handle the bank << 8 (D: E143 0x50533dc1,
// E144 0x503ebfa1). One such site in each of the 19 images (X): 5568 x 2160 at 0x98d4d800 on E143, E146 and E147, 4128 x
// 2160 at 0xfaaf7400 on E139, E134 and E125, 1920 x 1080 on the others, at 0xdec39800 (E144, E148, E137, E142, E140,
// E145), 0xbe33d3c0 (E133, E130), 0xbe2ab3c0 (E129), 0xbe2773c0 (E132), 0xbe47d3c0 (E118, E120) and 0xae47d3c0 (E122).
// The size is the picture's own, WIDTH x HEIGHT x BYTES with two bytes a pixel, on all of them. Returns {base, size,
// count, area: [width, height]}; throws for none or several, or where the size is not the picture's.
const LV_BANK_CALL = [0x80, null, 0x42, 0x04, 0x00, 0x42, 0x08, 0x2c, null, null, 0x42, 0x0c, 0x2c, null, null, 0x42, 0x10,
  0x80, 0x02, 0x42, 0x14, 0xfc, 0xdc, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null,
  0x25, 0x00, 0x0a];
export function lvBank(img) {
  const hits = [];
  for (let p = img.indexOf(0x80); p >= 0 && p + LV_BANK_CALL.length < img.length; p = img.indexOf(0x80, p + 1)) {
    if (bytesAt(img, p, LV_BANK_CALL) && (img[p + LV_BANK_CALL.length] === 0xcd || img[p + LV_BANK_CALL.length] === 0xdd)) hits.push(p);
  }
  if (hits.length !== 1) throw new Error(`lvBank: ${hits.length} constructions of MM's bank 0x0a, want 1${hits.length ? `: ${hits.map((p) => h8(0x50000000 + p)).join(', ')}` : ''}`);
  const [p] = hits, area = [img[p + 8] | img[p + 9] << 8, img[p + 13] | img[p + 14] << 8];
  const base = u32(img, p + 29), size = u32(img, p + 35), count = img[p + 1];
  if (!count || size !== 2 * area[0] * area[1] || base + count * size > 2 ** 32) throw new Error(`lvBank: ${h8(0x50000000 + p)} constructs ${count} x 0x${size.toString(16)} at ${h8(base)} for ${area.join(' x ')} pixels of two bytes`);
  return { base, size, count, area };
}

// MM's bank 0x0e, whose element the application takes for the rec view's image and has the imgpro unit fill before it
// asks REC for the picture (fact 'view_bank': src/dev/bus.mjs backs it; docs/model-survey.md finding 192). Its
// construction is the live view's (LV_BANK_CALL) with 0 bytes a pixel given and the handle 0x0e00: two elements of
// bank 0x0a's size that end at its base (D: E144 0x503ec045 and E148, 0xde450800; E139 0x503e918a, 0xf88f3c00). E143's
// (0x95f6c800, D) lies in the bus's own ranges. Returns {base, size, count}, or undefined where not one site has it
const VIEW_BANK_CALL = [0x80, null, 0x42, 0x04, 0x00, 0x42, 0x08, 0x2c, null, null, 0x42, 0x0c, 0x2c, null, null, 0x42, 0x10,
  0x00, 0x42, 0x14, 0xfc, 0xdc, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x25, 0x00, 0x0e];
export function viewBank(img) {
  const hits = [];
  for (let p = img.indexOf(0x80); p >= 0 && p + VIEW_BANK_CALL.length < img.length; p = img.indexOf(0x80, p + 1)) if (bytesAt(img, p, VIEW_BANK_CALL)) hits.push(p);
  if (hits.length !== 1) return undefined;
  const [p] = hits, base = u32(img, p + 28), size = u32(img, p + 34), count = img[p + 1];
  return count && size === 2 * (img[p + 8] | img[p + 9] << 8) * (img[p + 13] | img[p + 14] << 8) ? { base, size, count } : undefined;
}

// The banks playback decodes into and reads its work from (fact 'play_spans': src/dev/bus.mjs backs them;
// docs/model-survey.md finding 213): MM's bank 0x22, the decoded pictures, and the codec's own, one element of the same
// size, which has the number 0x5a on E144, E148, E139 and E134 and the OM-1 family, 0x56 on E125 (X: its index view's
// thumbnails, 0xeb883c00) and E137; the other bodies construct none so. Each is constructed as bank 0x0a is
// (LV_BANK_CALL), with no bytes a pixel, the handle the number << 8; E144's, E148's and E137's bank 0x22 lies in two
// pieces, the first element at the base and `mov BASE2,d0; mov d0,(24,sp); mov 3,d0; mov d0,(28,sp); mov 32,d0; mov
// d0,(32,sp)` before the pool's load give the place and the number of the rest (D: E144 0x503ec188, one of 0x5f40600
// bytes at 0xb5f40600 and three at 0xc9f40600; X: its index view's thumbnails lie at 0xb5f40600 and 0xcfe80c00, the
// first and the third). Returns [[first, end], ...], a bank's pieces and the banks in that order; undefined where bank
// 0x22 has not one site
const PLAY_BANK_HEAD = [0x80, null, 0x42, 0x04, 0x00, 0x42, 0x08, 0x2c, null, null, 0x42, 0x0c, 0x2c, null, null, 0x42, 0x10, 0x00, 0x42, 0x14];
const PLAY_BANK_REST = [0xfc, 0xcc, null, null, null, null, 0x42, 0x18, 0x80, null, 0x42, 0x1c, 0x80, null, 0x42, 0x20];
const PLAY_BANK_POOL = [0xfc, 0xdc, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x25, 0x00];
export function playSpans(img) {
  const sites = [], work = [];
  for (let p = img.indexOf(0x80); p >= 0 && p + 64 < img.length; p = img.indexOf(0x80, p + 1)) {
    if (!bytesAt(img, p, PLAY_BANK_HEAD)) continue;
    const q = p + PLAY_BANK_HEAD.length, split = bytesAt(img, q, PLAY_BANK_REST), at = q + (split ? PLAY_BANK_REST.length : 0);
    if (!bytesAt(img, at, PLAY_BANK_POOL)) continue;
    const base = u32(img, at + 8), size = u32(img, at + 14), count = img[p + 1], rest = split ? img[q + 9] : 0;
    if (rest >= count) throw new Error(`playSpans: ${h8(0x50000000 + p)} constructs ${count} elements, ${rest} of them elsewhere`);
    const bank = img[at + PLAY_BANK_POOL.length], at0 = [base, base + (count - rest) * size];
    if (bank === 0x22) sites.push({ size, spans: [at0, ...(split ? [[u32(img, q + 2), u32(img, q + 2) + rest * size]] : [])] });
    else if ([0x56, 0x5a].includes(bank) && count === 1) work.push({ size, at0 });
  }
  if (sites.length !== 1) return undefined;
  const own = work.filter((b) => b.size === sites[0].size);
  return own.length > 1 ? undefined : [...sites[0].spans, ...own.map((b) => b.at0)];
}

// MM's variable pool of kind 0x25 (E125: 0x1b) below the bus DRAM (fact 'edit_pool', the board's name for E143's:
// src/fw/board.mjs), the work buffers of the play module: `mov 4096,d0; mov d0,(4,sp); mov POOL,a0; mov BASE,d0; mov
// SIZE,d1; mov 0x301,a1` (D: E143 0x505360c0, E139 0x503eb582, E125 0x503f0c08) with the entry {0x25, POOL} in the
// kinds' table (E139 0x505251bc; E125's numbers its kinds otherwise, {0x1b, POOL} at 0x50532494). On E125, E134 and
// E139 0x84000000, 0x3000000 bytes: the picture of a thumbnail or of the navigator between its two scales, and on E125
// INFO's view of a file of 4000 x 3000 (X). The others before the OM-1 construct none so; E144, E148 and E137 take
// that buffer in the DRAM (X). [base, end), or undefined
const EDIT_POOL_AT = [0x2c, 0x00, 0x10, 0x42, 0x04, 0xfc, 0xdc, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x25, 0x01, 0x03], EDIT_POOL_KINDS = [0x25, 0x1b];
export function editPool(img) {
  const found = [];
  for (let p = img.indexOf(0x2c); p >= 0 && p + EDIT_POOL_AT.length < img.length; p = img.indexOf(0x2c, p + 1)) {
    if (!bytesAt(img, p, EDIT_POOL_AT)) continue;
    const pool = img.subarray(p + 7, p + 11), base = u32(img, p + 13);
    if (base >= 0xa0000000) continue;
    const listed = (kind) => { for (let q = img.indexOf(kind); q >= 0; q = img.indexOf(kind, q + 1)) if (q % 4 === 0 && bytesAt(img, q, [kind, 0, 0, 0, ...pool])) return true; return false; };
    if (EDIT_POOL_KINDS.some(listed)) found.push([base, base + u32(img, p + 19)]);
  }
  return found.length === 1 ? found[0] : undefined;
}

// Where an edit in playback puts its pictures on the bodies before the OM-1 (fact 'play_edits': src/dev/bus.mjs backs it;
// docs/model-survey.md finding 223). First the edited picture's bank, a fixed one of one element, constructed as the
// banks above by `mov POOL,a0; mov BASE,d0; mov SIZE,d1; mov NUMBER << 8,a1`: 0x54 where its size holds a picture (D:
// E145 0x503c6226, 0x18b0700 bytes at 0xbe74f900; X: its Resize's scale goes there), else 0x51 (E144 0x503ec835,
// 0x5f40600 bytes at 0xb0000000; X). E137's and E125's bank 0x54 holds 0x70800 bytes. Then the variable pool of kind
// 0x24, Red-eye Fix's second picture, by EDIT_POOL_AT's form where it has a size (D: E139 0x503eb563, 0x9a00000 bytes
// at 0xb99c6000, and E134 0x50401b22; E144's and E148's have the size 0). [[first, end], ...], or undefined where the
// bank is not at one site
const EDIT_BANKS = [0x54, 0x51], EDIT_LEAST = 0x1000000, REDEYE_KIND = 0x24;
export function playEdits(img) {
  const banks = new Map(EDIT_BANKS.map((n) => [n, []])), more = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + PLAY_BANK_POOL.length < img.length; p = img.indexOf(0xfc, p + 1)) {
    if (!bytesAt(img, p, PLAY_BANK_POOL)) continue;
    const base = u32(img, p + 8), size = u32(img, p + 14), found = banks.get(img[p + PLAY_BANK_POOL.length]);
    if (found && size >= EDIT_LEAST) found.push([base, base + size]);
  }
  for (let p = img.indexOf(0x2c); p >= 0 && p + EDIT_POOL_AT.length < img.length; p = img.indexOf(0x2c, p + 1)) {
    if (!bytesAt(img, p, EDIT_POOL_AT)) continue;
    const entry = [REDEYE_KIND, 0, 0, 0, ...img.subarray(p + 7, p + 11)], base = u32(img, p + 13), size = u32(img, p + 19);
    let listed = false;
    for (let q = img.indexOf(REDEYE_KIND); size && q >= 0 && !listed; q = img.indexOf(REDEYE_KIND, q + 1)) listed = q % 4 === 0 && bytesAt(img, q, entry);
    if (listed) more.push([base, base + size]);
  }
  const own = banks.get(EDIT_BANKS.find((n) => banks.get(n).length));
  return own?.length === 1 && more.length < 2 ? [...own, ...more] : undefined;
}

// The display driver's setter of IMG1's vertical scaler for a through image (fact 'play_rows', src/lab/playmod.mjs
// display_message; docs/model-survey.md finding 213): `mov a0,a2; call CHANNEL; mov (4,a2),a0; movhu (2,a0),d1; mov
// (12,a2),a0; movhu (2,a0),d3; cmp d3,d1; bne; asl 12,d0; asl2 d0; mov 0x9c000104,a0`: d0 the device mask, +4 and +12
// of the record (a0) the source's and the area's {width, height}; two equal heights clear RSZ1's bit 4 (D: E139
// 0x50188c1f, the bit at 0x50188c43; one such function in each of the 13 images). On E144 and E148 the attach of a
// still picture clears it too: it calls the planes' setter of RSZ1 and RSZ4 (the words 65 and 68 for plane 0, with the
// same `and -17,d0`) for plane 0 as for the planes 1 and 2, `mov (4,a0),a0; mov (12,a1),a1; mov (n,sp),d0; clr d1;
// call` (E144 0x50183661 -> 0x50023ee5, E148 0x50184750). E139's attach does so for the planes 1 and 2 alone
// (0x501841f1; plane 0's part ends at 0x50184190), and no other body has the call. Returns the function where there is
// none, else undefined
const ROWS_OPEN = [0x92, 0xdd, null, null, null, null, null, null, 0xf8, 0x22, 0x04, 0xf8, 0x64, 0x02, 0xf8, 0x22, 0x0c, 0xf8, 0x6c, 0x02, 0xad, 0xc9, null,
  0xf8, 0xc0, 0x0c, 0x54, 0xfc, 0xdc, 0x04, 0x01, 0x00, 0x9c];
const ROWS_CALL = [0xf8, 0x20, 0x04, 0xf8, 0x25, 0x0c, 0x58, null, 0x04], ROWS_SPAN = 0x40;
export function imgRows(img) {
  const at = [];
  for (let p = img.indexOf(0x92); p >= 0; p = img.indexOf(0x92, p + 1)) if (bytesAt(img, p, ROWS_OPEN)) at.push(p);
  for (let p = img.indexOf(0xf8); p >= 0; p = img.indexOf(0xf8, p + 1)) {
    const c = bytesAt(img, p, ROWS_CALL) ? callAt(img, p + ROWS_CALL.length) : null;
    if (!c) continue;
    const sets = (n) => { for (let q = c.to; q < c.to + ROWS_SPAN; q++) if ([0x80, 0x85, 0x8a, 0x8f].includes(img[q]) && img[q + 1] === n) return true; return false; };
    if (sets(65) && sets(68)) return undefined;               // (mov 65,dn; mov 68,dm: the words RSZ1 and RSZ4)
  }
  return at.length === 1 ? 0x50000000 + at[0] : undefined;
}

// The through-image API of the bodies with the kind-2 VSC (fact 'display.through', src/lab/display.mjs live_view): the
// function that takes the live view's request (a0) and hands it to each open channel's worker, and the display state
// record its attach fills, whose first word is the channel's IMG1 address. The API opens `mov a0,a3; mov (a3),d3; cmp
// 0,d3; beq; btst -256,d3; beq` (the device mask, refused outside 1..0xff) and, for the HDMI bit, reads the request's
// word at N beside its bytes at N + 4 (`mov (N,a3),d0; mov N+4,a1; add a3,a1`; D: E144 0x5017256e with N 96, E130
// 0x5015debe with 92, E125 0x50170eec with 88): one such function in each of the 13 images, none in the other six (X).
// N tells the request's layout, E143's where it is 96: the coordinate, the element's size, the source, the target and its
// place at 40, 44, 48, 52 and 56 (D: E144 0x50184223). At 92 the coordinates start `cut` = 4 bytes earlier (D: E130's
// scaled attach 0x502040ae reads them at 36, 40, 44, 48 and 52), at 88 they do and the element's size is not among them
// (`area` false; D: E125's 0x5017ee53 reads 36, 40, 44 and 48, and nothing it defaults to 1920 x 1080). The state record is indexed by the channel as `udfu01 STRIDE,dn; add STATE,..`:
// the one of 3000 to 4200 bytes with 40 places or more (62 to 77 of them; the next has 16, X), 3624 bytes or 3648 where
// E143's has 3112. Returns {api, state, stride, cut, area}, or undefined where no function has the form; throws for several,
// or for no one record.
const THROUGH_OPEN = [0x93, 0x7f, 0xaf, 0x00, 0xc8, null, 0xfc, 0xef, 0x00, 0xff, 0xff, 0xff, 0xc8, null];
export function throughApi(img) {
  const hits = [];
  for (let p = img.indexOf(0x93); p >= 0 && p + 0x90 < img.length; p = img.indexOf(0x93, p + 1)) {
    if (!bytesAt(img, p, THROUGH_OPEN)) continue;
    const at = new Set();
    for (let q = p + THROUGH_OPEN.length; q < p + 0x90; q++) if (bytesAt(img, q, [0x95, null, 0xf1, 0x7d])) at.add(img[q + 1]);
    for (let q = p + THROUGH_OPEN.length; q < p + 0x90; q++) if (bytesAt(img, q, [0xf8, 0x03, null]) && at.has(img[q + 2] + 4)) { hits.push([p, img[q + 2]]); break; }
  }
  if (!hits.length) return undefined;
  if (hits.length > 1 || ![96, 92, 88].includes(hits[0][1])) throw new Error(`throughApi: ${hits.map(([p, n]) => `${h8(0x50000000 + p)} (${n})`).join(', ')} have the form, want one with the word at 96, 92 or 88`);
  const records = new Map();
  for (let p = img.indexOf(0xfb); p >= 0 && p + 20 < img.length; p = img.indexOf(0xfb, p + 1)) {
    const stride = img[p + 2] | img[p + 3] << 8;
    if ((img[p + 1] & 0xfc) !== 0x14 || stride < 3000 || stride > 4200) continue;
    for (let q = p + 4; q < p + 14; q++) {
      if (img[q] !== 0xfc || ((img[q + 1] & 0xf8) !== 0xd0 && (img[q + 1] & 0xfc) !== 0xc0)) continue;
      const state = u32(img, q + 2);
      if (state >>> 28 === 0xA) records.set(`${stride} ${state}`, (records.get(`${stride} ${state}`) ?? 0) + 1);
      break;
    }
  }
  const state = [...records].filter(([, n]) => n >= 40).map(([k]) => k.split(' ').map(Number));
  if (state.length !== 1) throw new Error(`throughApi: ${state.length} state records the display driver indexes by its channel, want 1`);
  return { api: 0x50000000 + hits[0][0], state: state[0][1], stride: state[0][0], cut: hits[0][1] === 96 ? 0 : 4, area: hits[0][1] !== 88 };
}

// The application's module-9 state reads (fact 'app.module9_readers', src/lab/camapp.mjs S-TAKEOVER): the return
// addresses of the calls of MODULE_STATE_GET (E143's 0x50ab5780, at its place in the build) that `mov 9,d0` (80 09)
// directly precedes, call or calls, d16 or d32. E144 22 and E139 22, each the list src/fw/models.mjs gave by hand (D,
// checked one by one); E143 33, all 11 of its lab lists among them (src/lab/camapp.mjs CA_MODULE9_READERS,
// src/lab/menu.mjs TAKEOVER_READERS); 20 to 32 on each other body (X, a byte scan of each expanded image).
export const MODULE_STATE_GET = 0x50AB5780, MOV_9_D0 = [0x80, 0x09];
export function moduleReaders(img, getter) {
  const out = [];
  for (let o = MOV_9_D0.length; o + 7 <= img.length; o++) {
    const c = callAt(img, o);
    if (c && 0x50000000 + c.to === getter && bytesAt(img, o - MOV_9_D0.length, MOV_9_D0)) out.push(0x50000000 + o + c.len);
  }
  return out;
}

// The display switch's own module-9 reads (fact 'app.module9_switch', src/lab/play.mjs live_switch): the two methods of
// the camera application that ask a status first and module 9 after it, `clr d2; cmp d2,d0; bne; mov 1,d2; mov 9,d0;
// call MODULE_STATE_GET; cmp 2,d0; beq; cmp 4,d0; bne; mov 1,d2; mov d2,d0; ret`: they answer 1 where the status is 0
// or module 9 is 2 or 4. The first follows the test of the status 0x02020501 (E144 0x5083cb7d, its read 0x5083cb8f),
// the second some 0x400 bytes on another one (0x5083cf66, 0x5083cf7c); E144, E139, E134 and E125 keep the second's 1 in
// d3 (`mov d3,d2`, ret [d2,d3]), the others both in the first form (D). E143, E146, E147 and E148 hold the same two
// methods without the module-9 half (E143 0x50abdbb5, 0x50abdf63: the status alone, D), so no such read. X: a switch
// reads module 9 at both on E144, E139, E134, E137, E125, E140 and E130, at the second on E118, E122 and E120
// (docs/hle-gaps/4.9.md 4.9.5, docs/model-survey.md finding 170). Returns the reads' return addresses in address order,
// [] where the build has none; throws where it has not two.
const SWITCH_READER_HEADS = [[0x08, 0xa8, 0xc9, 0x04, 0x8a, 0x01], [0x08, 0xa8, 0xc9, 0x03, 0x8e]];
const SWITCH_READER_TAILS = [[0xa0, 0x02, 0xc8, 0x06, 0xa0, 0x04, 0xc9, 0x04, 0x8a, 0x01, 0x88, 0xdf, 0x80, 0x08],
  [0xa0, 0x02, 0xc8, 0x06, 0xa0, 0x04, 0xc9, 0x03, 0x8e, 0x88, 0xdf, 0xc0]];
export function switchReaders(img, readers) {
  const hits = readers.filter((a) => SWITCH_READER_TAILS.some((tail, k) => bytesAt(img, a - 0x50000000, tail)
    // the call's length, d16 or d32
    && [5, 7].some((n) => bytesAt(img, a - 0x50000000 - n - MOV_9_D0.length - SWITCH_READER_HEADS[k].length, SWITCH_READER_HEADS[k]))));
  if (hits.length !== 0 && hits.length !== 2) throw new Error(`switchReaders: ${hits.length} module-9 reads of the switch's form (${hits.map(h8).join(', ')}), want two or none`);
  return hits;
}

// The gestures of the GUI's screen up (fact 'gui_touch', src/lab/play.mjs tp_mask_check): the word that holds the GUI's
// screen object and the table of the screens' records, read at the port's places of E143's gesture set for a screen
// (GUI_TOUCH_SET_E143 0x5126dcec; docs/model-survey.md finding 115) and of the getter it calls (GUI_SCREEN_RECORD_E143
// 0x5125f139). The set asks its touch setting first (`mov ID,d0; call; ...; cmp 1,d0; beq; ret`, E143 0x5126dcf2: 425;
// 425 or 426, MODE_TOUCH_PANEL_ONOFF, D on 19) and returns unless it is 1. With it at 1 the set takes, on the TFT, the eight flags at the record's +12 of the screen
// object's record, table[halfword at the object's +12], and gives them to HFW's mask builder (E143 0x50b76b93: flags 0
// to 5 are the mask's 0x10, 0x80, 1, 0x20, 0x100 and 0x40, flag 7 0x1000, flag 6 none; the same on all 19 images). It
// tests the object just before the getter's call: `mov (word),a0; cmp 0,a0; bne; ret` or, on E118, `beq` (D). Returns
// {screen, table, setting}; throws where the getter or the set is not of that form.
const TOUCH_SETTING_FORM = [0x2c, null, null, 0xdd, null, null, null, null, null, null, 0x58, null, 0xa0, 0x01, 0xc8, 0x05, 0xdf];
const SCREEN_GETTER_HEAD = [0xf8, 0x60, 0x0c, 0xfc, 0xdc], SCREEN_GETTER_TAIL = [0x54, 0xf3, 0x80, 0xde, 0x00, 0x00];
const TOUCH_SET_SPAN = 0xC0;
export function guiTouch(img, set, getter) {
  const g = getter - 0x50000000, from = set - 0x50000000, words = [];
  if (!bytesAt(img, g, SCREEN_GETTER_HEAD) || !bytesAt(img, g + 9, SCREEN_GETTER_TAIL)) throw new Error(`guiTouch: ${h8(getter)} is not the getter of a screen's record`);
  for (let p = from; p < from + TOUCH_SET_SPAN; p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p);
    if (!c || 0x50000000 + c.to !== getter) continue;
    for (const [n, tail] of [[13, [0xb0, 0x00, 0xc9, 0x05, 0xdf]], [10, [0xb0, 0x00, 0xc8]]]) {
      if (bytesAt(img, p - n, [0xfc, 0xa0]) && bytesAt(img, p - n + 6, tail)) words.push(u32(img, p - n + 2));
    }
  }
  if (words.length !== 1) throw new Error(`guiTouch: ${words.length} calls of ${h8(getter)} with the screen object in ${h8(set)}, want one`);
  const at = [];
  for (let p = from; p < from + 0x10; p += insnLength(img[p], img[p + 1])) if (bytesAt(img, p, TOUCH_SETTING_FORM)) at.push(p);
  if (at.length !== 1) throw new Error(`guiTouch: ${at.length} tests of a setting at the start of ${h8(set)}, want one`);
  return { screen: words[0], table: u32(img, g + 5), setting: img[at[0] + 1] | img[at[0] + 2] << 8 };
}

// The application's two tests that read module 9 a second time after `cmp 2,d0; beq` (`mov 9,d0; call MODULE_STATE_GET;
// cmp 2,d0; beq; mov 9,d0; call; cmp K,d0`), told apart by what follows, each the place of an E143 address through
// bin/port.mjs. ChangeOutline's (fact 'app.module9_outline', E143's 0x50abcfd7, src/lab/menu.mjs TAKEOVER_READERS):
// `cmp 3,d0; beq; jmp`, one on each of the 19 expanded images (X); the map leaves E125's 0x5079425e unplaced, whose two
// calls are `call d32` where the other bodies' are d16 (D). The one of the method at E143's 0x50abb032 (fact
// 'app.module9_pair', E143's 0x50abb039, src/lab/camapp.mjs CA_MODULE9_READERS): `cmp 1,d0; bne; clr d0; bra`, which
// answers 0 for the states 2 and 1, on E143, E146, E147 and E148 alone (X; E148's 0x5083a98d, which the map leaves
// unplaced); on the others the method asks a word instead (E144 0x5083a00d, src/fw/overrides-E144.mjs). Returns the
// first read's return address, or undefined where no reader has the form; throws where two have.
export const OUTLINE_SECOND = [0xa0, 0x03, 0xc8, 0x05, 0xcc], PAIR_SECOND = [0xa0, 0x01, 0xc9, 0x05, 0x00, 0xca];
export function twoReads(img, readers, second) {
  const hits = readers.filter((a, i) => {
    const o = a - 0x50000000, next = readers[i + 1] - 0x50000000, c = callAt(img, o + 6);
    return bytesAt(img, o, [0xa0, 0x02, 0xc8, null, ...MOV_9_D0]) && c && o + 6 + c.len === next && bytesAt(img, next, second);
  });
  if (hits.length > 1) throw new Error(`twoReads: ${hits.length} module-9 tests of one two-read form (${hits.map(h8).join(', ')}), want one`);
  return hits[0];
}

// The connect state's offset in the common display record (fact 'connect_state.at', src/lab/menu.mjs b2_snapshot): the
// GUI's SetConnectState (E143's 0x510c4946, at its place in the build) opens by storing its state d0 into the record
// a0 at that offset and into a global word: `mov d0,d3; mov a0,a3; mov d0,(N,a3); mov d3,(W)` (E143 +16, E118
// 0x50ba678b, E122 0x50bb24cc and E120 0x509274fd +12, D) or `mov d0,d2; mov a0,a3; mov d2,(N,a3); mov d2,(W)` (E142,
// E140, E133 and E130 +16, E145, E129 and E132 +20, D). Throws where the function placed opens otherwise.
const CONNECT_OPENINGS = [[0x83, 0x93, 0xf8, 0x13, null, 0xfc, 0x8d], [0x82, 0x93, 0xf8, 0x1b, null, 0xfc, 0x89]];
export function connectStateAt(img, set) {
  const o = set - 0x50000000;
  if (!CONNECT_OPENINGS.some((f) => bytesAt(img, o, f))) throw new Error(`connectStateAt: ${h8(set)} does not open with the store of the connect state`);
  return img[o + 4];
}

// The play component's wrappers (fact 'play.wrappers', src/lab/camapp.mjs S-PLAYCOMP): every caller of the component
// getter (E143's 0x50d7570b, at its place in the build), each a function of its own that gets the component and calls
// one of its methods: {entry, method} for a `call`, {entry, slot} for a `calls (An)` through the vtable slot `mov
// (slot,Am),An` (d8 or d16) before it. The entry is the first instruction after a return, within COMPONENT_HEAD bytes
// before the getter's call, from which the code runs straight to that call with no return on the way (the first, not
// the nearest: a call's displacement can hold a return's byte, E147 0x50ae3acc in `call 0x50d91abd`, D); the callee
// is the first call or `calls` after it, before a return. E143 16, the lab's PLAY_COMPONENT one by one; E146, E147,
// E144, E139 and E134 16 or 18, among them each place their maps and E144's two former overrides gave E143's (D:
// E144 0x5084e75c, 0x5084e87d); E125 17, E142 and E140 10, E137 10, E132 and E133 9, E129, E130 and E145 8; the E118
// family places no getter (X, a byte scan of each expanded image at the port's place of the getter): it has no
// wrappers, and the port places none of E143's (its map had put getActualMagnification on E122's 0x506ab4fd, a
// constructor, D). E137's ten:
// 0x507bc059 .. 0x507bc178, each `mov 0,a0; call 0x50a4ee46; call 0x50a4eddb` then its method (D); of them
// 0x507bc0ab (method 0x50915d1a) has no E143 counterpart the port finds, and 0x507bc119 takes a1 and returns a u16
// where E143's isMovementAllowed, which the port pairs with it by its method's 'align' place, takes d0 (D; that they
// are the same is I). E125's 0x507a4581 calls 0x502ca3dd and tests the component for null before its method (D).
// Through bin/port.mjs also the places of E143's wrappers (how 'component-method'). Throws where a caller has no such
// entry or callee.
const COMPONENT_HEAD = 0x40, COMPONENT_TAIL = 12;
export function componentWrappers(img, getter) {
  const g = getter - 0x50000000, out = [], here = (o) => `componentWrappers: the getter call at ${h8(0x50000000 + o)}`;
  for (const c of callsWhere(img, (t) => t === g)) {
    const o = c.at;
    let entry = -1;
    for (let e = o; e >= o - COMPONENT_HEAD; e--) if (isRet(img, e - 3) && runsTo(img, e, o)) entry = e;
    if (entry < 0) throw new Error(`${here(o)} has no entry after a return within ${COMPONENT_HEAD} bytes`);
    let p = o + c.len, slot = null, w = null;
    for (let k = 0; k < COMPONENT_TAIL && w === null && !isRet(img, p); k++) {
      const op = img[p], o2 = img[p + 1], d = callAt(img, p);
      if (d) w = { entry: 0x50000000 + entry, method: 0x50000000 + d.to };
      else if (op === 0xf0 && (o2 & 0xfc) === 0xf0 && slot !== null) w = { entry: 0x50000000 + entry, slot };
      else if (op === 0xf8 && (o2 & 0xf0) === 0x20) slot = img[p + 2];
      else if (op === 0xfa && (o2 & 0xf0) === 0x20) slot = img[p + 2] | img[p + 3] << 8;
      p += d ? d.len : insnLength(op, o2);
    }
    if (w === null) throw new Error(`${here(o)}: no method call within ${COMPONENT_TAIL} instructions after it`);
    out.push(w);
  }
  return out;
}

// The still information's layout (fact 'play.still', src/lab/camapp.mjs S-PLAYSEQ and S-PLAYCOMP): OlyHfwOpePlyCom's
// getStillInfo hands the play component's still information (E143 0x50ace3a9, the component's buffer) or the play
// module's answer to the synchronous request 3 (0x50ace3d4, the response block; the E118 family's getStillInfo sends
// the request alone, E122 0x506aae96) to one converter (E143 0x50acc981, E122 0x506a9cc9), d0 the information, a1 the
// GUI's record, whose dump (0x50acd02d) names the record's fields: +0 createDate.year .. +56 focalLength. The converter
// is the same code on both, the date (+8 u16 year, then month, day, hour, minute, second bytes), the picture size (+16
// u16 x 2), the exposure time (+48), f-number (+56) and bias (+72) rationals at the same offsets, but later fields
// moved: E143's focal length is its u32 +148, E122's +136, E143's ISO (the GUI's +88) its u32 +100, E122's u16 +90
// (D, the two converters side by side; X: the GUI drew E122's ISO 200 and 2.5mm for 25 at those, the focal length in
// tenths of a mm). The converter copies such a field by `mov (d,Am),d0` or `movhu (d,Am),d0` (d8 or d16; Am a3, or a0
// reloaded from the stack, E129 0x5068af64), then `mov G,a0; add d3,a0`, G the GUI record's offset. E134's and E132's
// converters keep the GUI record on the stack instead and form each field's address in d1: the load and `mov
// (12,sp),d1` in either order, then `add G,d1` (E134 0x5082c3b9..0x5082c3be with the information in d3, `movhu
// (98,a0),d0` to the GUI's +88; E132 0x5068b193..0x5068b19a with it at (16,sp), `movhu (90,a0),d0`; D); the rule takes
// both forms, the second from one stack slot. It walks the converter from its entry to its first return and reads the
// copies to the GUI's STILL_GUI offsets. The converter is the one the port places (stillConverter), else the first
// call after the one call of the getStillInfo wrapper (E143 0x50acf1fa, S-PLAYCOMP's; E144's converter 0x5084c88b,
// which the port leaves unplaced, D). E143, E146 and E147 {focal 148/4, iso 100/4}; the E118 family, E137, E142, E140,
// E145, E133, E130, E129 {136/4, 90/2}; E144, E139, E125 {144/4, 98/2} (X, the rule at each port's converter); E134
// {144/4, 98/2} and E132 {136/4, 90/2} by the second form (X; before 2026-11-02 null, the form not read). Returns
// {focal: {at, size}, iso: {at, size}} (the fact adds the converter, convert), or null where the walk finds no such
// copy; throws where a field is copied twice or not at all while the other is, the second form reads the record from
// two slots, or the walk finds no return within STILL_WALK instructions.
const STILL_GUI = { focal: 56, iso: 88 }, GUI_OFFSETS = new Set(Object.values(STILL_GUI)), STILL_WALK = 2000, STILL_AFTER = 12;
export function stillFields(img, convert) {
  let p = convert - 0x50000000, last = [];
  const copies = new Map(), slots = new Set();
  const copy = (g, load) => copies.set(g, [...(copies.get(g) ?? []), { at: load.at, size: load.size }]);
  for (let k = 0; k < STILL_WALK; k++) {
    if (isRet(img, p)) {
      if (!copies.size) return null;
      const out = {};
      for (const [name, g] of Object.entries(STILL_GUI)) {
        const c = copies.get(g) ?? [];
        if (c.length !== 1) throw new Error(`stillFields: the converter ${h8(convert)} copies ${c.length} fields to the GUI record's +${g} (${name}), want 1`);
        out[name] = c[0];
      }
      return out;
    }
    const op = img[p], o2 = img[p + 1], c = callAt(img, p);
    // mov (d8,Am),d0 f8 0m d8 / (d16) fa 0m d16; movhu f8 6m / fa 6m
    const load = (op === 0xf8 || op === 0xfa) && ((o2 & 0xfc) === 0x00 || (o2 & 0xfc) === 0x60)
      ? { at: op === 0xf8 ? img[p + 2] : img[p + 2] | img[p + 3] << 8, size: (o2 & 0xfc) === 0x00 ? 4 : 2, len: op === 0xf8 ? 3 : 4 } : null;
    if (load && img[p + load.len] === 0x90 && img[p + load.len + 2] === 0xf1 && img[p + load.len + 3] === 0x6c) copy(img[p + load.len + 1], load);
    // the record form: `add G,d1` (29 G, G one of STILL_GUI's) right after the load and `mov (S,sp),d1` (59 S), in
    // either order
    if (op === 0x29 && GUI_OFFSETS.has(o2) && last.length === 2) {
      const ld = last.find((x) => x.load)?.load, slot = last.find((x) => x.slot !== null)?.slot;
      if (ld && slot !== undefined) {
        slots.add(slot);
        if (slots.size > 1) throw new Error(`stillFields: the converter ${h8(convert)} reads the GUI record from the stack at ${[...slots].join(' and ')}, want one slot`);
        copy(o2, ld);
      }
    }
    last = [last.at(-1), { load, slot: op === 0x59 ? o2 : null }].filter(Boolean);
    p += c ? c.len : insnLength(op, o2);
  }
  throw new Error(`stillFields: no return within ${STILL_WALK} instructions of the converter ${h8(convert)}`);
}
// the converter at the port's place, or after the getStillInfo wrapper's one call (null: neither)
export function stillConverter(img, at) {
  const placed = at(STILL_CONVERT_E143), wrapper = at(STILL_WRAPPER_E143);
  if (placed !== null) return placed;
  if (wrapper === null) return null;
  const calls = callsTo(img, wrapper - 0x50000000);
  if (calls.length !== 1) throw new Error(`stillConverter: the getStillInfo wrapper ${h8(wrapper)} has ${calls.length} callers, want 1`);
  let p = calls[0] + callAt(img, calls[0]).len;
  for (let k = 0; k < STILL_AFTER; k++, p += insnLength(img[p], img[p + 1])) { const d = callAt(img, p); if (d) return 0x50000000 + d.to; }
  throw new Error(`stillConverter: no call within ${STILL_AFTER} instructions after the getStillInfo wrapper's call at ${h8(0x50000000 + calls[0])}`);
}

// The enlarged view's limits and record (facts 'play.zoom_steps' and 'play.enlarge_status', src/lab/playzoom.mjs,
// S-PLAYSEQ and S-PLAYCOMP). zoomSteps: the table of the play module's position class: how many steps the part shown
// moves from the picture's centre at a magnification. The class's getter (E143 0x50bc0468, d0 ten times the
// magnification) tests two flag bytes and, with both 0, walks six rows {u16 from, u16 to, pointer to {s16 x, s16 y}}
// for the magnification, then keeps {magnification, x, y} in three halfwords, whose address it returns (D; X: the
// native module's positions on E143). Read by the getter's two forms: the tail that keeps the three, `mov (a1),a0;
// movhu (a0)..(2,a0)` around `movhu d0,(X+2)` and `(X+4)` (E143 0x50bc04f7), and at most ZOOM_GETTER bytes before it
// the tests `cmp 0,Dn; bne; movbu (abs32),Dm; cmp 0,Dm; bne` (0x50bc0471), which are before the standard table's loop
// alone; the table is the first `add imm32,a1` after them (0x50bc048b, 0x60e636d8). One of each on the 19 bodies
// (X), the port not needed. A second table of half the steps belongs to the function before it, and the tables behind
// the flags to pictures and views the lab has none of (I). Throws on none or two.
// enlargeStatus: where getEnlargeInfo's record ends in its status word. The GUI side's converter of the record (E143
// 0x50b6f751, E122 0x50732dfa) copies the four directions' words from +24, +28, +32 and +36 by `mov (d8,a1),d0`, then
// the status: +56 after four diagonals' words on E143, E146, E147, E144, E148, E139, E134 and E125, +40 with no
// diagonals on the other eleven (D, X). null where the port places no converter
const ZOOM_GETTER = 0x180, ZOOM_ROWS = 6, ENLARGE_WALK = 0x100, ENLARGE_DIRECTIONS = [24, 28, 32, 36];
export function zoomSteps(img) {
  const u32 = (o) => (img[o] | img[o + 1] << 8 | img[o + 2] << 16 | img[o + 3] << 24) >>> 0;
  const store = (o) => img[o] === 0xfc && img[o + 1] === 0x83, zero = (o) => (img[o] & 0xf0) === 0xa0 && (img[o] & 3) === (img[o] >> 2 & 3) && img[o + 1] === 0;
  const tails = [], out = [];
  for (let o = img.indexOf(0x51); o >= 0; o = img.indexOf(0x51, o + 1)) {
    if (store(o + 1) && img[o + 7] === 0xf0 && img[o + 8] === 0x01 && img[o + 9] === 0xf0 && img[o + 10] === 0x60 && store(o + 11) && u32(o + 13) === u32(o + 3) + 2
      && img[o + 17] === 0xf0 && img[o + 18] === 0x01 && img[o + 19] === 0xf8 && img[o + 20] === 0x60 && img[o + 21] === 2 && store(o + 22) && u32(o + 24) === u32(o + 3) + 4) tails.push(o);
  }
  if (tails.length !== 1) throw new Error(`zoomSteps: ${tails.length} getters of the enlarged view's steps (${tails.map((t) => h8(0x50000000 + t)).join(', ')}), want 1`);
  for (let o = Math.max(0, tails[0] - ZOOM_GETTER); o < tails[0]; o++) {
    if (!zero(o) || img[o + 2] !== 0xc9 || img[o + 4] !== 0xfc || (img[o + 5] & 0xfc) !== 0xa8 || !zero(o + 10) || img[o + 12] !== 0xc9) continue;
    let k = o + 14;
    while (k < tails[0] && !(img[k] === 0xfc && img[k + 1] === 0xd1)) k++;
    if (k < tails[0]) out.push(u32(k + 2));
  }
  if (out.length !== 1) throw new Error(`zoomSteps: ${out.length} tables behind the flags' tests before ${h8(0x50000000 + tails[0])}, want 1`);
  return { table: out[0], rows: ZOOM_ROWS };
}
export function enlargeStatus(img, convert) {
  const from = [];
  for (let p = convert - 0x50000000, end = p + ENLARGE_WALK; p < end && from.length <= ENLARGE_DIRECTIONS.length;) {
    if (img[p] === 0xf8 && img[p + 1] === 0x01) from.push(img[p + 2]);              // mov (d8,a1),d0
    const c = callAt(img, p);
    p += c ? c.len : insnLength(img[p], img[p + 1]);
  }
  const status = from.pop();
  if (from.join() !== ENLARGE_DIRECTIONS.join() || (status !== 40 && status !== 56)) throw new Error(`enlargeStatus: the converter ${h8(convert)} copies the words +${[...from, status].join(', +')}, want +24, +28, +32, +36 and +40 or +56`);
  return status;
}

// The language's settings-store id (fact 'text.lang_setting', src/lab/text.mjs LANG_SETTING): the language loader
// (E143's 0x51257bfb, at its place in the build) gets the settings object with a call and reads the language through
// the object's vtable, `mov imm16,d0` then `calls (An)` (E143: mov 3009,d0 at 0x51257c0b, mov (12,a2),a2, calls (a2)
// at 0x51257c13, the read S-SET answers, D). The id is the last `mov imm16,d0` (2c imm16) before the first `calls (An)`
// (f0 f0..f3) within LANG_WALK instructions of the loader's entry, with no call between. 3009 on E143, E146, E144,
// E139, E134, E137, E142, E140 and E145, 3011 on E147, 1709 on E125, E129, E130, E132 and E133, 1509 on the E118
// family, each 0x10 bytes past the loader's place (X, a walk of each expanded image; D on E143, E144 0x50f1e9d0, E129
// 0x50db2655 and E118 0x50cd5a8b, which read it through vtable +8 where E143 reads +12). Throws where the walk finds
// no such read.
export const LANG_LOADER = 0x51257BFB, LANG_WALK = 16;
export function langSetting(img, loader) {
  let p = loader - 0x50000000, id = null;
  for (let k = 0; k < LANG_WALK; k++) {
    const op = img[p], o2 = img[p + 1], call = callAt(img, p);
    if (op === 0xf0 && (o2 & 0xfc) === 0xf0) {
      if (id === null) break;
      return id;
    }
    if (op === 0x2c) id = img[p + 1] | img[p + 2] << 8;
    else if (call) id = null;
    p += call ? call.len : insnLength(op, o2);
  }
  throw new Error(`langSetting: no 'mov imm16,d0; ..; calls (An)' within ${LANG_WALK} instructions of the language loader at ${h8(loader)}`);
}

// The AE interpolation's init and form (fact 'ae', src/lab/play.mjs H-AEINIT; through bin/port.mjs also the place of
// E143's AE init AE_INIT_E143, how 'ae-wrapper'), read at the place of E143's interpolation 0x50563138:
// - table: whether the interpolation divides (`div`, f2 6x, before its first return), the table form: it reads a1 and
//   a2 from a u16 step table and divides by a2 - a1, which only the init fills (E143 0x50563138, div at 0x5056319c;
//   E139 0x50414400, div at 0x50414464, D). The other form clamps its input to 1116..3328 and reads F-store kinds
//   6458 and 6730 itself, with no table and no division (E134 0x50429386, D);
// - init: the AE init, the function the interpolation's one wrapper `exth d0; call interp; ...` follows (its entry is
//   the nearest call target before the wrapper, from which the instructions run straight to the return just before
//   it; E143 0x50560b29 and its wrapper 0x50560c3e, E139 0x50411e84 / 0x50411f99, E134 0x50427066 / 0x5042709f, D);
// - regions: [address, length] of the init's opening memsets, `mov imm32,a0; clr d0; mov imm,d1; call memset` in
//   either order, up to its first other call (E143 80 / 88 / 16 / 104 bytes; E139 76 / 84 / 16 / 104; E134 76 / 84 /
//   16, then 0x50429171, D).
// The table form on E143, E146, E147, E144, E139, E137, E142 and E140, the other on E134, E125, E130 and E133; the
// init found is the port's place of E143's on all but E134, E125 and E137, whose map answers are other functions (X,
// a walk of each expanded image at the port's place of the interpolation; E145, E129, E132 and the E118 family have
// none, aeRows reads the first three). Throws where the interpolation has no return within AE_INSNS instructions, not
// one wrapper, or no init.
const AE_INSNS = 120, AE_WALK = 0x400;
export function aeInit(img, interp) {
  const io = interp - 0x50000000, here = `aeInit: the interpolation at ${h8(interp)}`;
  let p = io, k = 0, table = false;
  for (; k < AE_INSNS && !isRet(img, p); k++) {
    const op = img[p], o2 = img[p + 1], c = callAt(img, p);
    if (op === 0xf2 && (o2 & 0xf0) === 0x60) table = true;
    p += c ? c.len : insnLength(op, o2);
  }
  if (k === AE_INSNS) throw new Error(`${here} has no return within ${AE_INSNS} instructions`);
  const wrappers = [];
  for (const o of callsTo(img, io)) if (img[o - 1] === 0x18 && isRet(img, o - 4)) wrappers.push(o - 1);
  if (wrappers.length !== 1) throw new Error(`${here} has ${wrappers.length} wrappers (${wrappers.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  const [w] = wrappers;
  let init = -1;
  for (const { to: t } of callsWhere(img, (t) => t < w && w - t <= AE_WALK)) if (t > init) init = t;
  for (p = init; init >= 0 && p < w && !isRet(img, p);) { const c = callAt(img, p); p += c ? c.len : insnLength(img[p], img[p + 1]); }
  if (init < 0 || p !== w - 3) throw new Error(`${here}: no call target before its wrapper ${h8(0x50000000 + w)} runs straight to the return before it`);
  return { init: 0x50000000 + init, regions: aeRegions(img, init, w), table };
}
// The opening memsets of the AE init at offset init, up to offset end (aeInit's regions).
function aeRegions(img, init, end) {
  const regions = [];
  let a0 = null, d1 = null, zero = false, memset = null;
  for (let p = init; p < end;) {
    const op = img[p], o2 = img[p + 1], c = callAt(img, p);
    if (c) {
      if (memset !== null && c.to !== memset) break;
      if (a0 === null || d1 === null || !zero) break;
      memset = c.to;
      regions.push([a0, d1]);
      a0 = d1 = null; zero = false;
      p += c.len;
      continue;
    }
    if (op === 0xfc && o2 === 0xdc) a0 = u32(img, p + 2);
    else if (op === 0x85) d1 = img[p + 1] << 24 >> 24;
    else if (op === 0x2d) d1 = (img[p + 1] | img[p + 2] << 8) << 16 >> 16;
    else if (op === 0x00) zero = true;
    p += insnLength(op, o2);
  }
  return regions;
}

// The AE init of the row form (fact 'ae' where the port places no interpolation; through bin/port.mjs the place of
// E143's AE init AE_INIT_E143, how 'ae-rows'). Its interpolation is no function of its own but part of a larger one
// (E145 0x503e6914, called from 0x503e567b, X), and no port places E143's. It clamps its input to 1194..3072 and walks
// a table of eight u16 [x, y] rows, `mov <rows>,a0; .. movhu (d0,a0),d0` (E145 rows 0x61a31714 at 0x503e69c0), for the
// pair its input falls between; it divides by the difference of their x and skips the division where the two are equal
// (`cmp d2,d1; beq` at 0x503e6a19, before the `div` at 0x503e6a2b; E129 at 0x503be27c, D). The init fills only the y
// column: a run of AE_ROWS F-store kind 6458 reads, each `mov 6458,d0; mov 0,a0; clr d1 | mov k,d1; call R; movhu
// d0,(W)`, one after another with W 4 bytes apart (E145 0x503e4fce, its run at 0x503e4fee, indices 0, 1, 4, 7, 10, 13,
// 18 and 21; it is called from 0x503f0c84 in the boot path's place of E143's 0x50572574 and calls the place of E143's
// 0x50562f1b, 0x503e6829, as E143's init does, D). The x column is the image's preloaded data, 1195, 1280, 1536, 1792,
// 2048, 2304, 2731 and 2987 on all three bodies, and no store names its address (D: the reader's two loads are its only
// references, X). So the interpolation cannot divide by zero, whether the init ran or not: table false. The rule checks
// the guard: a `beq` past the first `div` within AE_ROWS_WALK instructions of each load of the rows' address (the div
// is 61 and 62 instructions after it on these, X). One run on E145, E129 and E132, none on the other fifteen bodies (X,
// a byte scan of each expanded image). Returns {init, regions, table: false, rows, plan} (the entry, entryOf the run
// within AE_ROWS_SPAN bytes; its opening memsets, none on these; the rows' address; the exposure plan's block,
// aePlanCommit), or undefined where no run is; throws
// where the run is not one, has no entry, no load of its rows, or a division after one with no such guard.
const AE_ROWS = 2, AE_ROWS_SPAN = 0x400, AE_ROWS_WALK = 80, AE_KIND_READ = [0x2c, 0x3a, 0x19, 0x90, 0x00];
export function aeRows(img) {
  const read = (p) => {
    const index = img[p + 5] === 0x04 ? 1 : img[p + 5] === 0x85 ? 2 : 0;
    if (!index || !bytesAt(img, p, AE_KIND_READ)) return null;
    let q = p + 5 + index;
    const c = callAt(img, q);
    if (!c || !bytesAt(img, (q += c.len), [0xfc, 0x83])) return null;
    return { end: q + 6, to: c.to, word: u32(img, q + 2) };
  };
  const runs = [];
  for (let p = img.indexOf(0x2c); p >= 0 && p + 20 <= img.length; p = img.indexOf(0x2c, p + 1)) {
    const first = read(p);
    if (!first) continue;
    const run = [first];
    for (let r; (r = read(run[run.length - 1].end)) && r.to === first.to && r.word === run[run.length - 1].word + 4;) run.push(r);
    if (run.length >= AE_ROWS) runs.push({ at: p, run });
    p = run[run.length - 1].end - 1;
  }
  if (!runs.length) return undefined;
  if (runs.length !== 1) throw new Error(`aeRows: ${runs.length} runs of F-store kind 6458 reads (${runs.map((r) => h8(0x50000000 + r.at)).join(', ')}), want one`);
  const [{ at, run }] = runs, init = entryOf(img, at, AE_ROWS_SPAN);
  if (init === undefined) throw new Error(`aeRows: no call target within 0x${AE_ROWS_SPAN.toString(16)} bytes before the run at ${h8(0x50000000 + at)} runs to it`);
  const rows = run[0].word - 2, loads = loadsOf(img, rows).filter((p) => img[p + 1] === 0xdc);
  for (const l of loads) {
    let p = l, guard = false;
    for (let k = 0; k < AE_ROWS_WALK && !isRet(img, p) && !(img[p] === 0xf2 && (img[p + 1] & 0xf0) === 0x60); k++) p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
    for (let q = l; q < p; q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1])) if (img[q] === 0xc8 && q + (img[q + 1] << 24 >> 24) > p) guard = true;
    if (img[p] === 0xf2 && !guard) throw new Error(`aeRows: the division at ${h8(0x50000000 + p)} after the rows' load at ${h8(0x50000000 + l)} has no beq past it`);
  }
  if (!loads.length) throw new Error(`aeRows: no 'mov ${h8(rows)},a0' loads the rows the run at ${h8(0x50000000 + at)} fills`);
  return { init: 0x50000000 + init, regions: aeRegions(img, init, at), table: false, rows, plan: aePlanCommit(img) };
}

// A display device's frame period word (fact 'frame_period', and through bin/port.mjs the places of E143's words
// FRAME_PERIOD_E143, src/lab/display.mjs DEVICE period, the period in us its line time is read from), read after the
// place of the device's vtotal function (DEVICE vtotal_fn): within PERIOD_SPAN bytes after it, the first run of
// getters `mov (W),d0; retf` that its setter follows at once (`mov d0,d2`, the period in d0, or the store of d0
// itself, `mov d0,(W)`: E125 0x5022abad after the run at 0x5022ab9b that its vtotal function 0x5022aaa8 calls, D), and
// of the run's words
// the first one a `mov dN,(W)` stores within PERIOD_STORE bytes after the setter's start (EVF: E143
// 0x50023ce3, W 0xa32db428, stored at 0x50023d18 by the setter that picks the vtotal by the period; E144 0x50021935,
// W 0x620bfb98, its setter `mov d0,d2; mov d2,(W); mov 825,d0; divu` 0x5002193e; E137 0x5002106f, W 0x620ff45c, the
// same setter as E144's at 0x50021078, D; TFT: E143 0x501d8c12, W 0xa32db47c, D). The getter lies 0xae..0x1bb bytes
// after the vtotal function, and the word is the one the maps (and E134's hand override, D) placed, for both devices
// on E143, E146, E147, E144, E139 and E134 and for the TFT on E137 and E133 (X, a scan at the port's places; the
// vtotal functions are not placed on the other bodies). An inference (I) that the first such pair is the device's:
// it is only checked there. E145's EVF getter run holds another word first, (0x61ccc980), which a store 0x39 bytes
// after its getter also writes, and its setter 0x501ec907 stores the second, (0x61ccc97c) (D); the rule had taken the
// first getter whose word is stored after it, and the display start read 150 there (X). Returns {tft, evf} (a device
// missing where its vtotal function is not placed); throws where a placed one has no such getter.
const PERIOD_SPAN = 0x200, PERIOD_STORE = 0x40;
const PERIOD_GETTER = [0xfc, 0xa4, null, null, null, null, 0xde, 0x00, 0x00];
// a vtotal function that returns a constant, `mov imm16,d0; retf`, with no such getter run after it: the rule answers
// null (E122's TFT 0x50302e5f returns 495 and its EVF's 0x502fa8eb a constant too, and no `mov (W),d0; retf` lies
// within 4 KiB of either, X; E144's 0x50021f23 also returns 495, but its period getter follows, D)
const VTOTAL_CONSTANT = [0x2c, null, null, 0xde, 0x00, 0x00];
export function framePeriod(img, vtotal) {
  for (let o = vtotal - 0x50000000, end = o + PERIOD_SPAN; o < end; o++) {
    if (!bytesAt(img, o, PERIOD_GETTER)) continue;
    const run = [];
    let p = o;
    for (; bytesAt(img, p, PERIOD_GETTER); p += 9) run.push(u32(img, p + 2));
    if (img[p] === 0x82 || (img[p] === 0xfc && img[p + 1] === 0x81)) {
      for (let q = p; q < p + PERIOD_STORE; q++) if (img[q] === 0xfc && (img[q + 1] & 0xf3) === 0x81 && run.includes(u32(img, q + 2))) return u32(img, q + 2);
    }
    o = p - 1;
  }
  if (bytesAt(img, vtotal - 0x50000000, VTOTAL_CONSTANT)) return null;
  throw new Error(`framePeriod: no 'mov (W),d0; retf' run with its setter storing one W within ${PERIOD_SPAN} bytes after the vtotal function at ${h8(vtotal)}`);
}

// The hardware-timer table the hardware-timer init walks (fact 'hw_timer', and through bin/port.mjs the place of
// E143's pointer word HW_TIMER_PTR_E143, src/lab/display.mjs HW_TIMER_PTR), read at the place of the init (E143
// 0x500642dd). E143's picks the board's table from a list by the board byte and keeps it in a word it reads back,
// `mov d1,(W); clr d3; mov (W),a0` (E143 W 0xa32ca47c at 0x500642f4, E144 0xa2681e2c at 0x50055de4, D): {ptr: W}.
// E125's has one table and indexes it in place, `mov d2,a0; add T,a0` (T 0x600cd6d0 at 0x50057693, 26 entries of 6
// bytes, D): {table: T}, and no pointer word. The pointer form on E143, E146, E147, E144, E139, E134, E137, E142,
// E140, E145, E133 and E130, its W the map's place of E143's where the map places it, the table form on E125 (X, a
// scan of HW_TIMER_SPAN bytes at the port's places; the init is not placed on E129 and E132). The E118 family's
// table form indexes entries of 8 bytes with the enable word at +4 (E122 0x5006eda3 `asl 3,d2`, then `movhu (4,a0),d0;
// cmp 1,d0`, 10 entries at 0x6012fa78, D; E143's and E125's 6 bytes, enable at +2, `udfu01 6,d2`): {table, entry,
// enable} where the entry is not 6 bytes. Throws unless exactly one form.
const HW_TIMER_SPAN = 0x30, HW_TIMER_ENABLE_SPAN = 0x10;
export function hwTimer(img, init) {
  const found = [];
  for (let o = init - 0x50000000, end = o + HW_TIMER_SPAN; o < end; o++) {
    if (bytesAt(img, o, [0xfc, 0x85]) && bytesAt(img, o + 6, [0x0c, 0xfc, 0xa0]) && u32(img, o + 2) === u32(img, o + 9)) found.push({ ptr: u32(img, o + 2) });
    if (!bytesAt(img, o, [0xf1, 0xe8, 0xfc, 0xd0])) continue;
    if (bytesAt(img, o - 3, [0xf9, 0x16, 0x06])) { found.push({ table: u32(img, o + 4) }); continue; }
    if (!bytesAt(img, o - 3, [0xf8, 0xc2, 0x03])) throw new Error(`hwTimer: the table walk at ${h8(0x50000000 + o)} indexes its entries by neither 'udfu01 6,d2' nor 'asl 3,d2'`);
    let enable = null;
    for (let q = o + 8; q < o + 8 + HW_TIMER_ENABLE_SPAN && enable === null; q++) if (bytesAt(img, q, [0xf8, 0x60, null, 0xa0, 0x01])) enable = img[q + 2];
    if (enable === null) throw new Error(`hwTimer: no 'movhu (k,a0),d0; cmp 1,d0' after the table walk at ${h8(0x50000000 + o)}`);
    found.push({ table: u32(img, o + 4), entry: 8, enable });
  }
  if (found.length !== 1) throw new Error(`hwTimer: ${found.length} table pointer or fixed table forms within ${HW_TIMER_SPAN} bytes after the hardware-timer init at ${h8(init)}, want 1`);
  return found[0];
}

// The C-runtime clock read (fact 'crt.clock_read', and through bin/port.mjs the place of E143's K_CRT_134D_E143,
// src/lab/menu.mjs K-CRT-134D): the flash library function the boot's one read of the SCPU counter calls, the target of
// the 7-byte call at the place of E143's call K_CRT_CALL_E143 (E143 0x3ffe134d, D). The library is outside the image
// and only the maps' paired calls into it place it, which the maps did not do for E125 (its call 0x50052444 to
// 0x36fdfd0b, D). The target is the map's place of E143's on E146, E147, E144, E139, E134, E137, E142, E140, E145,
// E133, E130, E129 and E132 (X, a call read at each port's place of the call); the call is not placed on the E118
// family. Throws where the place holds no call.
export function crtClockRead(img, site) {
  const c = callAt(img, site - 0x50000000);
  if (!c || c.len !== 7) throw new Error(`crtClockRead: no 7-byte call at ${h8(site)}, the place of E143's ${h8(K_CRT_CALL_E143)}`);
  return (0x50000000 + c.to) >>> 0;
}

// The frame display mode set (fact 'frame_mode.set', and through bin/port.mjs the place of E143's FRAME_MODE_SET_E143,
// src/lab/camapp.mjs S-TAKEFRAME), read at the place of the TAKE module's frame-mode request TAKE_FRAME_E143. E143's
// request maps its request bits to the mode mask and calls the set last (0x5039f622, D). On the E144 family the
// request is a clamp to a mode number 0..3, `exthu d0`, then `cmp k,d0; beq` up to k = 3, `clr d0` and the call of
// the set (E144 0x5028dd7e -> 0x500257d4, E125 0x5029ae2b -> 0x50021e55, D; on E125 a `bra` to the next instruction
// before the clr; E133's place is the first cmp, 0x5027c52f, after the exthu, D). The set stores the number in the
// mode byte that the AF upload compares with 3 (E144 0x500257d4 / 0x50025902, E125 0x50021e87 / 0x50021f60, D).
// E125's set opens without the trace call the others' open with (E144 `clr d0; mov d3,d1; call 0x50025bd7`, D), and
// no map placed it. The clamp form on E144, E139, E134, E137, E142, E140, E133 and E125, its set the map's place of
// E143's on all but E125; the request is not placed on E145, E130, E129, E132 and the E118 family (X, a read of the
// clamp at each port's place of the request). E143's AF-frames bit 4 is no number this set knows: it stores 0 (E125
// 0x50021ea7, D), so S-TAKEFRAME asks these bodies for 3, the mode their AF upload acts in (src/lab/camapp.mjs
// frameModeAf; docs/model-survey.md finding 165).
// Returns the set, or undefined where the request is not a clamp (the E143 family's).
const FRAME_MODE_MAX = 3;
export function frameModeSet(img, request) {
  let p = request - 0x50000000;
  if (img[p] === 0x1c) p++;
  const ks = [];
  for (; img[p] === 0xa0 && img[p + 2] === 0xc8; p += 4) ks.push(img[p + 1]);
  if (img[p] === 0xca) p += img[p + 1] << 24 >> 24;
  const c = img[p] === 0x00 ? callAt(img, p + 1) : null;
  if (!c || ks.at(-1) !== FRAME_MODE_MAX || ks.some((k) => k > FRAME_MODE_MAX)) return undefined;
  return (0x50000000 + c.to) >>> 0;
}

// The frame plane's uploads on the clamp form (fact 'frame_plane', and through bin/port.mjs the place of E143's
// AF_UPLOAD_E143, src/lab/camapp.mjs S-AFOSD), read after the frame display mode set (the TAKE clamp's, frameModeSet,
// else the port's place of E143's). The set compares the requested number with 1, 2 and 3 (`cmp k,d3`, E142
// 0x50025c1b..0x50025c45, E145 0x50022663..0x5002268d, D) and keeps it in the mode byte (E142 0xa26a367c, E145
// 0xa213a48c); each upload that follows it opens, after a return and at most two register moves, with `movbu
// (mode),Dn` and acts only while the byte is k, the first `cmp k,Dn` within TEST_SPAN bytes (after a trace call on
// E142, `mov k,d0; mov Dn,d1; call`; at once on E134; E142 mode 1 0x50025ca1, mode 2 0x50025ce4, mode 3 0x50025d21;
// E145 mode 1 0x500226e9, mode 2 0x5002272c; D). Mode 1 posts the plane's flag 16 and carries nothing (the place of E143's
// UP_FACE, 0x50025747), mode 2 copies five halfwords (E143's UP_LOCKON 0x50025764 has that copy and the same four
// callers' places, take_mov, the through-image helpers and the TAKE piece: E145 0x5027453c, 0x502749da, 0x50311913,
// 0x504e256c, D) and mode 3 is the AF upload (a frame count and frames of 8 bytes, the place of E143's UP_AF
// 0x500257ce; E130's 0x50022dd8, called only by its AF module's 0x50605bc1 with `mov 3,d0`, its body E142's without
// the opening trace call 0x50025e99, D). E145 (the TG-7) has modes 1 and 2 only: its set takes 3 (`mov 3,d0` at
// 0x5026da0d in its TAKE module) and CPU 3's DISP_FRAME reads the mode-3 count and frames (0xa213a860, 0xa213a498 at
// 0x50ae07ae, 0x50ae07da, D), but no code stores to either in either DRAM view (X, a byte scan of the image for the
// addresses), and its AF is TAKE_FOCUS's, with no FCS layer and no "osd:upload_af_info()" (X, a string scan). The
// mask form (the E143 family's set, a bit per request) is not read. Returns {mode, uploads: [mode 1, mode 2, mode 3]}
// (null for a mode with no upload), or undefined where set is not the clamp form; throws where a mode has two uploads.
const PLANE_SPAN = 0x200, CLAMP_SPAN = 0x60, TEST_SPAN = 0x18, PLANE_PREFIX = new Set([0x86, 0x92]);   // mov d1,d2; mov a0,a2
// `movbu (abs32),Dn` (fc a8..ab) at o: n, else -1; `cmp imm8,Dn` (a0, a5, aa, af) at o: [n, imm8], else null
const byteLoad = (img, o) => (img[o] === 0xfc && (img[o + 1] & 0xfc) === 0xa8 ? img[o + 1] & 3 : -1);
const cmpImm = (img, o) => (img[o] >= 0xa0 && img[o] <= 0xaf && (img[o] - 0xa0) % 5 === 0 ? [(img[o] - 0xa0) / 5, img[o + 1]] : null);
export function framePlane(img, set) {
  const p = set - 0x50000000;
  let mi = p;
  while (mi < p + CLAMP_SPAN && byteLoad(img, mi) < 0) mi++;
  const ks = new Set();
  for (let o = p; o < p + CLAMP_SPAN; o++) { const c = cmpImm(img, o); if (c) ks.add(c[1]); }
  if (mi === p + CLAMP_SPAN || ![1, 2, 3].every((k) => ks.has(k))) return undefined;
  const mode = u32(img, mi + 2), uploads = [null, null, null];
  for (let o = p; o < p + PLANE_SPAN; o++) {
    const n = byteLoad(img, o);
    if (n < 0 || u32(img, o + 2) !== mode) continue;
    let e = o;
    while (e > o - 2 && PLANE_PREFIX.has(img[e - 1]) && !isRet(img, e - 3)) e--;
    if (!isRet(img, e - 3)) continue;
    let k = null;
    for (let q = o + 6; q < o + TEST_SPAN && k === null; q++) { const c = cmpImm(img, q); if (c && c[0] === n) k = c[1]; }
    if (k === null || k < 1 || k > FRAME_MODE_MAX) continue;
    if (uploads[k - 1] !== null) throw new Error(`framePlane: two mode-${k} uploads after ${h8(set)}: ${h8(uploads[k - 1])}, ${h8(0x50000000 + e)}`);
    uploads[k - 1] = (0x50000000 + e) >>> 0;
  }
  return { mode, uploads };
}

// The id of the output-device property (fact 'prop.device', src/lab/display.mjs DisplayLab prop_device, S-PROP), the
// immediate of the `mov imm16,d0` just before each property read whose return the lab answers
// (PROP_DEVICE_SITES_E143, the GUI's and the application's; E143 4513 at 0x503eff59 and 0x50b76db4, D). E125 and E145
// read 4013 there (E125 0x502dc5fb and 0x5083e0d3, E145 0x502af089 and 0x50758962, D), so S-PROP did not answer them
// and the GUI read no output device (E145, docs/model-survey.md). 4513 on E143, E146, E147, E144, E139, E134, E137, E142
// and E140, 4013 on E125, E145, E133, E130, E129 and E132 (X, a byte read before each port's place of the two sites),
// 4014 on the E118 family (the first site placed by src/fw/overrides-E122.mjs). Throws where a placed site has no such
// read before it or the sites disagree.
export function propDevice(img, sites) {
  const ids = sites.map((site) => {
    const o = site - 0x50000000, len = [5, 7].find((n) => callAt(img, o - n)?.len === n && img[o - n - 3] === 0x2c);
    if (len === undefined) throw new Error(`propDevice: no 'mov imm16,d0; call' returning to ${h8(site)}`);
    return img[o - len - 2] | img[o - len - 1] << 8;
  });
  if (new Set(ids).size !== 1) throw new Error(`propDevice: the reads returning to ${sites.map(h8).join(', ')} load ${ids.join(', ')}`);
  return ids[0];
}

// The EVF's device code (fact 'prop.evf_code', src/lab/display.mjs DEVICE: the parameter of the lab's DISPLAY OPEN of
// the EVF), the display's code that the output-device property's writer turns into the EVF's value 8 (the value the
// lab's S-PROP answers for the EVF): every `mov prop,d0; mov 8,d1` inside a `mov (abs32),d0; cmp imm8,d0; bne` that
// skips it, the imm8. E143's writer is `cmp 2` (0x501e8ad4, then 4513 = 8 at 0x501e8ae5, D), the open's EVF
// parameter 2; E122's is `cmp 6` (0x5018494d, then 4014 = 8; 5 gives 4, else 1, D), and 6 is the built-in EVF in its
// display's device codes (the name switch 0x502fbf76: 1 TFT, 2 NTSC, 3 PAL, 4 HDMI, 5 VF-2, 6 BI_EVF, 13 VF-3, D),
// which take 2 as the NTSC video output: its timing 262 lines of 858 (0x50302567), its encoder block 0x99100000
// (0x502fe38a) and an AUD_EXEC request (0x502f6ba0), where 6 takes BI_EVF's 825 lines (0x502fa8eb, D). 2 on the 15
// bodies of the E143 and E144 families, 6 on E118, E120 and E122 (X). Throws where two such writers disagree; undefined
// where there is none.
const EVF_GUARD_SPAN = 0x40;
export function evfCode(img, propId) {
  const codes = new Set();
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) {
    if ((img[o + 1] | img[o + 2] << 8) !== propId || img[o + 3] !== 0x85 || img[o + 4] !== EVF_PROP_VALUE) continue;
    for (let g = o - 10; g >= o - EVF_GUARD_SPAN; g--) {
      if (img[g] !== 0xfc || img[g + 1] !== 0xa4 || img[g + 6] !== 0xa0 || img[g + 8] !== 0xc9) continue;
      const bne = g + 8, to = bne + (img[bne + 1] << 24 >> 24);
      if (to > o) { codes.add(img[g + 7]); break; }
    }
  }
  if (codes.size > 1) throw new Error(`evfCode: the writers of property ${propId} = ${EVF_PROP_VALUE} test the codes ${[...codes].join(', ')}`);
  return codes.size ? [...codes][0] : undefined;
}

// The module queues of the API target table (fact 'api', src/lab/camapp.mjs module_queues, S-MODACK). The
// application's API sender takes a target id and posts to the queue id its target table holds at that index
// (docs/om1-shutter-spec.md 2.2): the last `add imm32,An` before its OlyQeWr call is the table, `mov (An),Dm` its
// entry, and before it a `mov imm32,a0; mov (Dn,a0),d0` loads the target's word of the table that follows it, so
// its count is their distance / 4 (E143 0x503eb9b2 0x606214a0 and 0x503eb984 0x60621550, 44; E122 0x502cd985
// 0x603f957c and 0x502cd942 0x603f9628, 43; D). The rule walks the sender's instructions whole from at most
// API_SENDER_SPAN bytes before the call returning to `ret` (API_SEND_RETURN_E143's place) and gives {table, count,
// queues}: queues has each module queue of E143's table S-MODACK answers by its name, the body's entry at E143's
// target (API_TARGETS_E143), or null where that target is past the body's table (E120's C3D, target 42 of 42). Each
// entry is the queue its name in the object-name table names (X, the 19 images: the five of the E118 family the
// port's queue-id words read as another queue's, XTC_APP_EXEC, TFT_EXEC, LENS_COMMAND, FCS_EXEC and PWR_EXEC, and
// those of E146, E147, E134, E137, E125, E145, E133, E130, E129 and E132). Throws where the walk finds no such pair.
const API_SENDER_SPAN = 0x100, API_TABLE_MAX = 64;
export function apiTargets(img, ret) {
  const { base } = imageBase(img), end = ret - 0x50000000;
  let s = end - API_SENDER_SPAN;
  while (s < end && !wholeTo(img, s, end)) s++;
  let table = null, next = null;
  const nexts = [];
  for (let p = s; p < end; p += insnLength(img[p], img[p + 1])) {
    if (img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xd0) table = u32(img, p + 2);
    if (img[p] === 0xfc && img[p + 1] === 0xdc && img[p + 6] === 0xf3) nexts.push(u32(img, p + 2));
  }
  if (table !== null) next = nexts.find((v) => v > table && v <= table + 4 * API_TABLE_MAX && !((v - table) % 4)) ?? null;
  if (table === null || next === null) throw new Error(`apiTargets: no target table and following table (${table === null ? 'none' : h8(table)}, ${nexts.map(h8).join(', ') || 'none'}) before the API sender's return ${h8(ret)}`);
  const count = (next - table) / 4, queues = {};
  for (const [name, t] of Object.entries(API_TARGETS_E143)) queues[name] = t < count ? u32(img, table + 4 * t - base) : null;
  return { table, count, queues };
}
// The module queues of a body's API target table (apiTargets' {table, count}) that E143's has no counterpart of, as
// [[queue id, name]] in target order; S-MODACK answers them too (src/lab/camapp.mjs module_queues, src/lab/menu.mjs
// _sync_send). Of E143's 15 targets of API_DUMMY two hold a queue of another body's: 38 CATEGORY_MAIN on E132 (0xe6)
// and E145 (0xe3), 43 LOGGER_MAIN, the field sensors' log, on E129 and E132 (0xdf), E145 (0xdd) and E134 (0xd5); the
// 13 others, and the two on the 15 other bodies, hold API_DUMMY (X, the 19 images, each entry by its name in the
// queues' run of the object-name table; E120's table ends before 43). base: the image's run-time base.
// What asks them (D unless tagged). E132's CATEGORY_MAIN: its start's error factor check (0x50be0796, setErrorFactor)
// asks isCategoryUpdate first (0x50be13b8), which on this body (an industrial TG-5, OlyHfwOpeIndustrial, the CALS
// quality) is a real check: the synchronous DISPLAY cmd 43 (0x5029c9e9 -> 0x50299470), whose status 0 reads as "update"
// (the DISPLAY loop's reply word (36,sp), cleared at 0x501ecf4f, is not set by cmd 43's handler 0x501ed607; that the
// send returns it, I); so the start shows "Update folder Allocation"'s progress screen (factor 22 -> request 267 -> GUI
// 0x10c, "Busy") and updateCategoryInfo (0x50710d83) posts its request to CATEGORY_MAIN; unanswered, the screen stayed
// (X). E145 has the same check as a stub that returns 0 (0x50743489). E132's LOGGER_MAIN: a request at the start;
// unanswered, the session stopped after the clock was set, the application's queue 6 full (X; why is ?); it no longer
// does (X, 2026-11-10: docs/hle-gaps/4.3a.md 4.3.2). E134's LOGGER_MAIN: the power-off's OlyHfwOpeLogOperation asks API
// 0x190032 (0x502e8ed3), the module's command 5, logger_main_prepare_pwoff, and waits without a timeout for its answer
// (0x508d3f5d); LOGGER_MAIN (its loop 0x514edf87, the commands 0 to 30 through the table 0x615f085c) answers commands
// below 29 with {status, the request's word 1, its word 3} to the queue of word 0 (0x514eefc8, 0x514efef5),
// S-MODACK's layout. Unanswered, the lever's off stopped there and the settings were not saved (X, finding 183)
export function moreModuleQueues(img, { table, count }, base) {
  const entry = (t) => u32(img, table + 4 * t - base), dummy = entry(API_DUMMY_TARGET);
  return Object.entries(API_TARGETS_MORE).filter(([, t]) => t < count && entry(t) !== dummy).map(([name, t]) => [entry(t), name]);
}
// The logger module's started flag (src/lab/play.mjs H-LOGGERINIT), the byte its init sets to 1 after the task's start
// and each function of its interface (logger_if.c) tests first, giving 1, "yet init", where it is 0 (E134: the init
// 0x514ed70f, its act_tsk of LOGGER_MAIN at 0x514ed749 and the store 0x514ed75f; the test 0x514edc83, D). The rule:
// the interface names its file, `logger_if.c`, in each of its error lines; the byte `movbu (abs32),Dn; cmp imm8,Dn`
// tests at most LOGGER_IF_SPAN bytes before a load of that name is the flag, one for all of them, and one place alone
// stores 1 there, `mov 1,Dn; movbu Dn,(abs32)`. Returns the flag's run-time address, null where the image has no such
// name: E134 0xa293e3ec (19 tests), E145 0xa2226004 (16), E129 0xa2b7b1f4 and E132 0xa2b7b770 (17 each); null on the
// 15 others (X). Throws for two flags, or none or two stores.
// E134's boot calls the init at 0x50182109. With the flag 0 its startShutDown (0x50854d15) got 1 from API 0x19002a
// (0x502e87ce; the interface's 0x514edc83, the synchronous command 21), took it as an event's number and waited for it
// without a timeout (0x508551bb -> 0x508cf87b, which 0 passes), just before its settings' flash save 0x508551d8 (X).
// Its LOGGER_MAIN (task 136, 0x514edf4c) does not start in the lab: its init (0x514eefd0) asks the sub-CPU for the
// log's state through 0x514ea75a, command 0xb1, which S-SCPUDEV does not model (X)
const LOGGER_IF = 'logger_if.c', LOGGER_IF_SPAN = 0x40;
export function loggerFlag(img, base) {
  const names = findString(img, LOGGER_IF, { nul: true, after: true });
  if (!names.length) return null;
  const flags = new Set();
  for (const name of names) for (const at of loadsOf(img, (base + name) >>> 0)) {
    for (let p = Math.max(0, at - LOGGER_IF_SPAN); p < at; p++) {
      if (img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xa8 && img[p + 6] === 0xa0 + 5 * (img[p + 1] & 3)) flags.add(u32(img, p + 2));
    }
  }
  if (flags.size !== 1) throw new Error(`loggerFlag: the functions that name ${LOGGER_IF} test ${flags.size} bytes (${[...flags].map(h8).join(', ')}), want 1`);
  const [flag] = flags, sets = wordsOf(img, flag).filter((o) => img[o - 2] === 0xfc && (img[o - 1] & 0xf3) === 0x82
    && img[o - 4] === 0x80 + 5 * ((img[o - 1] >> 2) & 3) && img[o - 3] === 1);
  if (sets.length !== 1) throw new Error(`loggerFlag: ${sets.length} stores of 1 to ${h8(flag)}, want 1`);
  return flag;
}

// The CPU 0 queues by name (src/lab/take.mjs bind_queues; docs/hle-gaps/4.1.md 4.1.34). A name is held by several of
// objectNameId's records (a task, a flag and a queue may share it), so its queue id is read in the queue run alone: the
// records {char name[24], u16 id} by id from 1 at `table` (disassembly notation; E143's 0x51a220b2, E146's 0x51a31822,
// E147's 0x51a3c330, A(): ids 1..218 on E143, X). queueIds(img, table, names) walks the run while each record's id is
// its ordinal and gives {name: id} for each name of `names` (TAKE_FUNC 0x5e on E143, 0x5f on E146 and E147; X);
// throws where the run is shorter than QUEUE_RUN_MIN or a name is not in it or twice
const QUEUE_RUN_MIN = 100;
export function queueIds(img, table, names) {
  const at = table - 0x50000000, byName = new Map(), twice = new Set();
  let n = 0;
  for (;; n++) {
    const o = at + OBJECT_RECORD * n;
    if (o < 0 || o + OBJECT_RECORD > img.length || (img[o + OBJECT_NAME] | img[o + OBJECT_NAME + 1] << 8) !== n + 1) break;
    let k = 0;
    while (k < OBJECT_NAME && img[o + k] >= 0x20 && img[o + k] < 0x7f) k++;
    const name = String.fromCharCode(...img.subarray(o, o + k));
    if (byName.has(name)) twice.add(name);
    byName.set(name, n + 1);
  }
  if (n < QUEUE_RUN_MIN) throw new Error(`queueIds: ${n} records by id from ${h8(table)}, not a queue run`);
  const out = {};
  for (const name of names) {
    if (!byName.has(name) || twice.has(name)) throw new Error(`queueIds: ${name} ${twice.has(name) ? 'twice' : 'not'} in the run of ${n} at ${h8(table)}`);
    out[name] = byName.get(name);
  }
  return out;
}

// The GUI event that forwards a touch to the camera application, read at the CA caller (its place, disassembly
// notation; E143 0x51084994, the vt+4 method PostEventToCA calls): it looks the event up in a table of {event, code}
// rows, `mov (a1),d3; mov <table>,a2; setlb; ... cmp <rows>,d1; lcs`, and sends one code, `cmp <code>,d2`, to an object
// of its own instead of the application's queue; the row of that code is the touch forward. The ids are the build's: 35
// on E143, E146, E147 and E148, 33 on E144, 32 on E139, E142 and E140, 31 on E134, 30 on E137, E125, E130 and E133, 38
// on E145, 36 on E129, 37 on E132 and 28 on the E118 family (D; E133's PostEventToCA tests `cmp 30,d3` at 0x50e1b310
// where E143's tests 35 at 0x5124f5e7). The opening is there once on each of the 19 images (X, a byte scan;
// test/test_moviestop.mjs). Throws where it is not at the place, or no row or two hold the code
const CA_CALLER = [0xcf, 0xe0, 0xf8, 0xfe, 0xcc, 0x08, 0x89, 0x7d, 0xfc, 0xde, null, null, null, null, 0xdb, 0x72, 0xa3, 0xc9, 0x07,
  0xf8, 0x0a, 0x04, 0xca, 0x08, 0x44, 0x22, 0x08, 0xa5, null, 0xd4, 0xfc, 0xca];
export function caTouchEvent(img, caller) {
  const o = caller - 0x50000000, { base } = imageBase(img);
  if (!bytesAt(img, o, CA_CALLER)) throw new Error(`caTouchEvent: no event table's lookup at ${h8(caller)}`);
  const t = u32(img, o + 10) - base, rows = img[o + 28], code = u32(img, o + CA_CALLER.length), events = [];
  if (t < 0 || t + 8 * rows > img.length) throw new Error(`caTouchEvent: the table ${h8(t + base)} is not in the image`);
  for (let k = 0; k < rows; k++) if (u32(img, t + 8 * k + 4) === code) events.push(u32(img, t + 8 * k));
  if (events.length !== 1) throw new Error(`caTouchEvent: ${events.length} of ${rows} events at ${h8(t + base)} give ${h8(code)}, want one`);
  return events[0];
}

// Pixel Mapping's exposure (fact 'pixel_map', src/lab/pixclean.mjs; docs/hle-gaps/4.4.md 4.4.18): from, the return
// address of the camera driver's call that starts it (E143 0x503a8e55, D): `clr d0; mov (64,a0),a0; movhu d0,(a0)`, the
// packet's phase 0, `mov (N,sp),a0; call; mov -1,d0; mov d0,(4,sp); movhu (flag),d0`, then the wait for its completion;
// the phases 1 and 6 of the same request have `mov n,d0` for the `clr`. refused: the status that the mapping's detection
// (within PIXEL_MAP_SPAN after it, E143 0x503a91b2) keeps as the mapping's result: `cmp S,d1; beq; cmp S+1,d1; bne`.
// One such call on E143, E146 (0x503a8326) and E147 (0x503b24df), none on the other 16 images (X, a byte scan):
// undefined there. Throws on two, or without the detection's compare
const PIXEL_MAP_SPAN = 0x400;
export function pixelMapping(img) {
  const at = [];
  for (let o = img.indexOf(0xf8); o >= 0; o = img.indexOf(0xf8, o + 1)) {
    const c = img[o - 1] === 0x00 && bytesAt(img, o, [0xf8, 0x20, 0x40, 0xf0, 0x70, 0x5c, null]) ? callAt(img, o + 7) : null;
    if (c && bytesAt(img, o + 7 + c.len, [0x80, 0xff, 0x42, 0x04, 0xfc, 0xac])) at.push(o + 7 + c.len);
  }
  if (!at.length) return undefined;
  const keeps = [];
  for (let p = at[0]; p < at[0] + PIXEL_MAP_SPAN; p++) {
    if (bytesAt(img, p, [0xfa, 0xc9, null, null, 0xc8, null, 0xfa, 0xc9, null, img[p + 3], 0xc9]) && img[p + 8] === img[p + 2] + 1) keeps.push(img[p + 2] | img[p + 3] << 8);
  }
  if (at.length !== 1 || keeps.length !== 1) throw new Error(`pixelMapping: ${at.length} exposures (${at.map((o) => h8(0x50000000 + o)).join(', ')}) and ${keeps.length} detections' statuses, want one of each`);
  return { from: 0x50000000 + at[0], refused: keeps[0] };
}

// malloc's three compares: [{limit, name: the bytes that load the pool's name}], and the call they run into
function heapMalloc(img, malloc, no) {
  const pools = [];
  let o = malloc - 0x50000000, end = 0;
  for (let k = 0; k < HEAP_POOLS; k++) {
    if (!bytesAt(img, o, [0xfa, 0xc8, null, null, 0xc5, null])) no(`no 'cmp <limit>,d0; bhi' for pool ${k}`);
    const p = o + 6, form = bytesAt(img, p, [0xfc, 0xdc]) ? 'get' : bytesAt(img, p, [0xfc, 0xcc]) ? 'id' : 'index';
    if (form === 'index' ? !bytesAt(img, p, k ? [0x80, k] : [0x00]) : form === 'id' && loadAt(img, p) !== HEAP_IDS[k]) no(`pool ${k} is neither an index, a get nor an id`);
    if (k && form !== pools[0].form) no(`pool ${k} is named by its ${form}, pool 0 by its ${pools[0].form}`);
    end = p + (form !== 'index' ? 6 : k ? 2 : 1);
    pools.push({ limit: img[o + 2] | img[o + 3] << 8, form, name: img.slice(p, end) });
    o += 4 + (img[o + 5] << 24 >> 24);
  }
  return { pools, call: callAt(img, end) ?? no('no call after the pools') };
}
export function heapBlocks(img, malloc) {
  const no = (why) => { throw new Error(`heapBlocks: malloc ${h8(malloc)}: ${why}`); };
  const { base } = imageBase(img), at = (v) => (v >= base && v - base < img.length ? v - base : no(`${h8(v)} is not in the image`));
  const { pools, call } = heapMalloc(img, malloc, no), limits = pools.map((p) => p.limit), form = pools[0].form;
  let blocks = [];
  if (form === 'get') {
    blocks = pools.map(({ name }, k) => {
      const get = at(loadAt(name, 0)), found = [];
      for (let p = get; p < get + HEAP_GET_SPAN && !(p > get && isRet(img, p - 3)); p++) {
        if (img[p] === 0xfb && img[p + 1] < 4 && bytesAt(img, p + 4, [0xfc, 0xc0 | img[p + 1]])) found.push(img[p + 2] | img[p + 3] << 8);
      }
      if (found.length !== 1) no(`pool ${k}'s get ${h8(0x50000000 + get)} scales its index ${found.length} times, want one`);
      return found[0];
    });
  } else if (form === 'index') {
    let t = null;
    for (let p = call.to; t === null && p < call.to + HEAP_INDEX_SPAN; p++) if (bytesAt(img, p, [0xfc, 0xdd])) t = at(loadAt(img, p));
    if (t === null) no(`${h8(0x50000000 + call.to)} loads no table of block sizes`);
    for (let k = 0; k < HEAP_POOLS; k++) blocks.push(u32(img, t + 4 * k));
  } else {
    let get = null;
    for (let p = call.to; get === null && p < call.to + HEAP_INDEX_SPAN; p++) if (bytesAt(img, p, [0xf1, 0xd8])) get = callAt(img, p + 2)?.to ?? null;
    if (get === null) no(`${h8(0x50000000 + call.to)} hands the id to no get`);
    const scales = [], loads = [];
    for (let p = get; p < get + HEAP_ID_SPAN && !(p > get && isRet(img, p - 3)); p++) {
      const n = img[p] - 0x28;                              // add <imm8>,Dn; udf00 Dm,Dn
      if (n >= 0 && n < 4 && img[p + 2] === 0xf6 && (img[p + 3] & 0xf3) === n) scales.push([p, n, img[p + 1]]);
      if (img[p] >= 0x2c && img[p] < 0x30 && limits.includes(img[p + 1] | img[p + 2] << 8)) loads.push(img[p + 1] | img[p + 2] << 8);
    }
    if (scales.length !== 1) no(`the get ${h8(0x50000000 + get)} scales its index ${scales.length} times, want one`);
    if (`${loads}` !== `${limits}`) no(`the get ${h8(0x50000000 + get)} loads the sizes ${loads}, want ${limits}`);
    blocks = limits.map((l) => l + scales[0][2]);
  }
  if (blocks.some((b, k) => b < limits[k] || (k && limits[k] <= limits[k - 1]))) no(`limits ${limits}, blocks ${blocks}`);
  return limits.map((l, k) => [l, blocks[k]]);
}

// The pools' own memory and their get and release: [{limit, block, lo, hi, get, put}], from malloc and free (their
// places). free finds a block's pool by its address, `cmp <lo>,d0; bcs <next>; cmp <hi>,d0; bcc <next>` (bhi on E118
// and E120) three times in malloc's order, then loads the pool's name as malloc does (its release in a1 in the get
// form) and runs into one call. lo and hi are run-time addresses; hi - lo is a whole number of the pool's blocks on
// each of the 19 (X: E143 3973, 526 and 153; the count is the firmware's for all its cores). Code that wants a block of
// one pool calls that pool's own pair and not malloc and free: `<the pool's name>; call <malloc's or free's callee>; ret
// [],4` (E143 pool 2 0x5000314c / 0x50003156, E125 0x5000239e / 0x500023ac), once each in the functions after malloc.
// The cores share each pool, CPU 0 the first blocks of it, and each core's malloc gives blocks of its own share alone
// (D): cpu0 is the end of CPU 0's, lo and its count of blocks (heapShare)
const HEAP_PAIR_SPAN = 0x300;
// CPU 0's count of pool k's blocks (get: heapMalloc's answer, lo: the pool's memory), where the get for the core's
// number 0 (the word 0x8050) loads it, in malloc's three forms:
// - index: the callee's one `mov <lo>,a3; mov <count>,d0` (E143 0x500031ed: 3013, 430 and 57; the other cores' shares
//   start past lo and load another address);
// - get: in the pool's get `cmp 0,Dn; beq <X>` once, at X `mov <map>,a0; mov <count>,d0; call` (E125 0x5000248f: 3072,
//   480 and 64);
// - id: the get's one `asl2 d1; mov <table>,a1; mov (d1,a1),d0` (E130 0x50002617, d1 = 3k for CPU 0), a table of nine
//   words, the pools' three cores each, in the reset head's preloaded data (E130 0x6238a984: 3072, 320, 320, 480, ..)
function heapShare(img, { pools, call }, k, lo, no) {
  const imm = (p) => (img[p] === 0x2c ? img[p + 1] | img[p + 2] << 8 : img[p] === 0x80 ? img[p + 1] : 0);
  const { form, name } = pools[k], found = [];
  const one = (what) => (found.length === 1 ? found[0] : no(`pool ${k}: ${found.length} ${what}, want one`));
  if (form === 'index') {
    for (let p = call.to; p < call.to + HEAP_ID_SPAN; p++) {
      if (bytesAt(img, p, [0xfc, 0xdf]) && loadAt(img, p) === lo && imm(p + 6)) found.push(imm(p + 6));
    }
    return one('counts for CPU 0');
  }
  if (form === 'get') {
    const get = loadAt(name, 0) - imageBase(img).base;
    for (let p = get; p < get + HEAP_GET_SPAN && !(p > get && isRet(img, p - 3)); p++) {
      if (img[p] < 0xa0 || img[p] > 0xaf || (img[p] & 3) !== (img[p] >> 2 & 3) || img[p + 1] !== 0 || img[p + 2] !== 0xc8) continue;
      const x = p + 2 + (img[p + 3] << 24 >> 24), n = bytesAt(img, x, [0xfc, 0xdc]) ? imm(x + 6) : 0;
      if (n && callAt(img, x + (img[x + 6] === 0x2c ? 9 : 8))) found.push(n);
    }
    return one('counts for CPU 0');
  }
  for (let p = call.to; p < call.to + 2 * HEAP_ID_SPAN; p++) {
    if (bytesAt(img, p, [0x55, 0xfc, 0xdd, null, null, null, null, 0xf3, 0x05])) found.push(loadAt(img, p + 1));
  }
  const table = one('tables of the cores\' counts');
  const row = resetHead(img).preload.find(([, len, dst]) => table >= dst && table + 4 * HEAP_POOLS ** 2 <= dst + len);
  return row ? u32(img, row[0] + table - row[2] + 4 * HEAP_POOLS * k) : no(`the cores' counts at ${h8(table)} are not in the preloaded data`);
}
export function heapMemory(img, malloc, free) {
  const no = (why) => { throw new Error(`heapMemory: malloc ${h8(malloc)}, free ${h8(free)}: ${why}`); };
  const blocks = heapBlocks(img, malloc), get = heapMalloc(img, malloc, no), mems = [];
  let o = free - 0x50000000, end = 0;
  if (!bytesAt(img, o, [0xf1, 0xd0])) no("free does not start with 'mov a0,d0'");
  o += 2;
  for (let k = 0; k < HEAP_POOLS; k++) {
    if (!bytesAt(img, o, [0xfc, 0xc8, null, null, null, null, 0xc4, null, 0xfc, 0xc8]) || ![0xc5, 0xc6].includes(img[o + 14])) no(`no range for pool ${k}`);
    const lo = u32(img, o + 2), hi = u32(img, o + 10), p = o + 16, { form, name } = get.pools[k];
    if (form === 'get' ? !bytesAt(img, p, [0xfc, 0xdd]) : !bytesAt(img, p, [...name])) no(`pool ${k}'s range ${h8(lo)} names another pool`);
    if (hi <= lo || (hi - lo) % blocks[k][1]) no(`pool ${k}'s ${h8(lo)}..${h8(hi)} is no whole number of ${blocks[k][1]}-byte blocks`);
    end = p + name.length;
    mems.push({ lo, hi, name: img.slice(p, end) });
    o += 6 + (img[o + 7] << 24 >> 24);
  }
  const put = callAt(img, end) ?? no('no call after the pools'), from = malloc - 0x50000000;
  const pair = (name, to, what) => {
    const found = [];
    for (let p = from; p < from + HEAP_PAIR_SPAN; p++) {
      if (bytesAt(img, p, [...name]) && img[p + name.length] === 0xcd && callAt(img, p + name.length).to === to && bytesAt(img, p + name.length + 5, [0xdf, 0x00, 0x04])) found.push(0x50000000 + p);
    }
    return found.length === 1 ? found[0] : no(`${what}: ${found.length} functions, want one`);
  };
  const cpu0 = blocks.map(([, block], k) => {
    const n = heapShare(img, get, k, mems[k].lo, no);
    return n > 0 && n * block <= mems[k].hi - mems[k].lo ? mems[k].lo + n * block : no(`CPU 0 has ${n} blocks of pool ${k}`);
  });
  return blocks.map(([limit, block], k) => ({ limit, block, lo: mems[k].lo, hi: mems[k].hi, cpu0: cpu0[k],
    get: pair(get.pools[k].name, get.call.to, `pool ${k}'s get`), put: pair(mems[k].name, put.to, `pool ${k}'s release`) }));
}

export function playTasks(img) {
  const rule = 'playTasks', { base } = imageBase(img);
  const starts = PLAY_TASK_NAMES.map((name) => {
    const loads = findString(img, name, { nul: true }).flatMap((o) => loadsOf(img, base + o)).filter((p) => img[p + 1] === 0xdc && bytesAt(img, p - PLAY_START_NAME, PLAY_START));
    if (loads.length > 1) throw new Error(`${rule}: ${name} logged after ${loads.length} task starts (${loads.map((p) => h8(0x50000000 + p - PLAY_START_NAME)).join(', ')}), want one`);
    return loads.length ? loads[0] - PLAY_START_NAME : null;
  });
  if (starts.every((p) => p === null)) return undefined;
  if (starts.slice(PLAY_TASKS_SMALL).every((p) => p === null)) starts.length = PLAY_TASKS_SMALL;
  const missing = PLAY_TASK_NAMES.filter((n, k) => starts[k] === null);
  if (missing.length) throw new Error(`${rule}: no task start logged as ${missing.join(', ')}`);
  const apart = starts.findIndex((p, k) => k > 0 && p !== starts[k - 1] + PLAY_START_STEP);
  if (apart > 0) throw new Error(`${rule}: ${PLAY_TASK_NAMES[apart]}'s start ${h8(0x50000000 + starts[apart])} is not ${PLAY_START_STEP} bytes after ${PLAY_TASK_NAMES[apart - 1]}'s`);
  const callees = new Set(starts.map((p) => callAt(img, p + 7).to));
  if (callees.size !== 1) throw new Error(`${rule}: the starts call ${[...callees].map((o) => h8(0x50000000 + o)).join(', ')}, want one function`);
  return starts.map((p, k) => [u32(img, p + 2), PLAY_TASK_NAMES[k]]);
}
// The two tasks that draw playback's effects, the slideshow's fade among them (fact 'play_effects', src/lab/playmod.mjs
// H-EFFECTSTART; docs/model-survey.md finding 223): USTART5 calls each one's init and starts it, `call INIT; movhu
// (W),d0; exth d0; call OlyTaSt; mov <name>,a0`, EFFECT_EXE first and EFFECT after its log call (D: E130 0x50171972 and
// 0x50171994, E142 0x50171c9a). The two starts call one function, 0x22 bytes apart. EFFECT's init
// opens with the id word of its queue, `movhu (Q),d0` (E130 0x50bc6c5e). Returns {tasks: [[init, W, name], ...] in that
// order, queue: Q}; undefined where neither name is logged so; throws for one alone, two starts of a name or another form
const EFFECT_TASK_NAMES = ['EFFECT_EXE', 'EFFECT'], EFFECT_STEP = 0x22;
export function effectTasks(img) {
  const rule = 'effectTasks', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const at = EFFECT_TASK_NAMES.map((name) => {
    const starts = findString(img, name, { nul: true, after: true }).flatMap((o) => loadsOf(img, base + o)).filter((p) => img[p + 1] === 0xdc && bytesAt(img, p - PLAY_START_NAME, PLAY_START)).map((p) => p - PLAY_START_NAME);
    if (starts.length > 1) throw new Error(`${rule}: ${name} logged after ${starts.length} task starts (${starts.map(D).join(', ')}), want one`);
    return starts[0] ?? null;
  });
  if (at.every((p) => p === null)) return undefined;
  if (at[0] === null || at[1] !== at[0] + EFFECT_STEP) throw new Error(`${rule}: the starts of ${EFFECT_TASK_NAMES.join(' and ')} at ${at.map((p) => (p === null ? 'none' : D(p))).join(' and ')}, want them 0x${EFFECT_STEP.toString(16)} bytes apart`);
  const inits = at.map((p) => { const c = callAt(img, p - 7); if (c?.len !== 7) throw new Error(`${rule}: no call right before the start at ${D(p)}`); return c.to; });
  const to = at.map((p) => callAt(img, p + 7).to);
  if (to[0] !== to[1]) throw new Error(`${rule}: the two starts call ${to.map(D).join(' and ')}, want one function`);
  const q = inits[1];
  if (!bytesAt(img, q, [0xfc, 0xac])) throw new Error(`${rule}: EFFECT's init ${D(q)} does not open with its queue's id word`);
  return { tasks: at.map((p, k) => [0x50000000 + inits[k], u32(img, p + 2), EFFECT_TASK_NAMES[k]]), queue: u32(img, q + 2) };
}

// The camera application's event ring (fact 'event_ring', src/lab/playmod.mjs H-EVENTRING; docs/model-survey.md finding
// 223): the application's receive parks the messages of its queue there, and the first call of the settings init chain's
// step 10 (E143 0x503ea27e -> 0x503eb3df, docs/hle-gaps/4.6.md 4.6.10) empties it and gives it its size: `mov 300,d0;
// mov RING,a0; mov a0,(BASE); mov a0,(HEAD); mov a0,(TAIL); movhu d0,(SIZE)` (2c 2c 01 .. fc dc .. fc 80 .. x 3, fc 83).
// While the size is 0 every push is dropped. One such function on each of the 19 bodies (X, a byte scan), also on those
// whose chain facts-ui.mjs settingsChain does not read. Returns {init (disassembly notation), size (run time)}, or
// undefined where the image holds none; throws for two
const EVENT_RING = [0x2c, 0x2c, 0x01, 0xfc, 0xdc, null, null, null, null, ...[0, 1, 2].flatMap(() => [0xfc, 0x80, null, null, null, null]), 0xfc, 0x83];
export function eventRing(img) {
  const at = oneAt(img, EVENT_RING, 'eventRing', 'inits of the event ring');
  return at === null ? undefined : { init: 0x50000000 + at, size: u32(img, at + EVENT_RING.length) };
}
// The play module's view decode at the image library (fact 'play.decode', src/lab/playmod.mjs S-IMGPIPE, A-IMGPIPE-8;
// docs/hle-gaps/4.8.md 4.8.11, 4.8.13, 4.8.18, 4.1.md 4.1.45), from the library's issue (the place of E143's
// 0x5048f331). D unless tagged, from E143's code and E146's and E147's:
// - issue_from: the issue's two calls, both the play module's (E143 0x518b446f, 0x518b478b; E146 0x518c2dce,
//   0x518c3180; E147 0x518cacb3, 0x518cb065), their return addresses in their order;
// - wait, wait_from: after each the first call whose a0 is set by the same instruction as the issue's, the one byte
//   `mov a3,a0` (9c) on E143, `mov <block>,a0` (fc dc) on E146 and E147, where the calls between are the play
//   module's traces (E146 0x51a240a4 with `mov <line>,a0`); the same function after both (E143 0x5048f6e4, E146
//   0x50481d2a, E147 0x50490620), its returns in the same order;
// - request: the request's fields, from the builder before the second call: the source format's store, the u16
//   `movhu d0,(F,An)` (f8 70..73) right after `mov 7170,d0` (2c 02 1c; E143 0x518b4606, F 8; E146 0x518c2fd8, F 16:
//   the source address is 64-bit there, the fields after it 8 bytes on), the padded width, the width and height and
//   the size the library scales from stored at F + 2 .. F + 10 after it; the work buffer, `mov (8,a0),d0; mov d0,(An)`
//   (f8 00 08 6x), An set by `mov W,a2` (9a W) or `add W,a2` (22 W) before it (E143 28, E146 36), and its bytes the
//   `mov d0,(K,a2)` (f8 12 K) right before the 7170 load at W + K (E143 36, E146 48); src at +0;
// - dest: the destination's fields, the u16 store right after `mov 3074,d0` (2c 02 0c): its format at G (E143 8,
//   E146 16), the pitch and the size at G + 2 .. G + 6, its address at +0; x and y, the view's offsets in the
//   destination, the u16 stores at G + 8 and G + 10 after them (E143 0x518b4687, 0x518b4697; E146 0x518c3065,
//   0x518c3073): the caller's view centre less half the view's size, x rounded down to even (docs/hle-gaps/4.1.md
//   4.1.49). The library adds y rows to the unit's destination (E143 0x5047f15d..0x5047f256: (address >> 4) + y x
//   the row's 16-byte units, the job's +236; E146 0x50471028..0x50471122, E147 0x5047f894..0x5047f98e) and keeps x
//   apart (the resizer page's +0xb588, docs/hle-gaps/4.1.md 4.1.51; INFO's 24). The destination's stores lie within
//   0x60 bytes of its 3074 load (the offsets' 0x50 to 0x54 bytes on), from any data register (E143's y from d1), the
//   source's within 0x40 of its 7170 load, from d0.
// The E144 family's thirteen bodies have the same builder with the library's older format numbers, 1794 (2c 02 07) for
// 7170 and 770 (2c 02 03) for 3074, and E143's fields at E143's offsets (D; docs/model-survey.md finding 193). The work
// buffer's address and bytes are written through other registers there (read by one form, E143's among them):
// - its address: `mov (8,Am),d0; mov d0,(An)`, An the address register `mov W,An` (90/95/9a/9f W) or `add W,An` (20..23 W)
//   set before it: E144 0x514b4001 `mov 28,a2`, 0x514b400f; E130 0x50bb9a3d `mov 28,a0`, 0x50bb9a47; E129 with `mov d3,a1`
//   (f1 ed) between the two (0x50b55914..0x50b55919);
// - its bytes: `mov Dm,(K,An)` right before the format's load, a 2-byte load of an address register between them or not:
//   E144 0x514b40a4 `mov d1,(8,a2); mov d3,a2`, E145 0x50b82f10 `mov d0,(8,a0)`, E130 0x50bb9ab0 `mov d1,(8,a0)`.
// Returns PLAY_DECODE_E143's shape; throws where the issue has not two callers or a part is not found.
const PLAY_WAIT_SPAN = 0x40, PLAY_FIELDS_SPAN = 0x40, PLAY_DEST_SPAN = 0x60, PLAY_WORK_SPAN = 0x12;
const PLAY_FORMATS = [[7170, 3074], [1794, 770]];         // [source, destination]: the OM-1's library, the E144 family's
export function playDecode(img, issue) {
  const rule = 'playDecode', D = (o) => h8(0x50000000 + o);
  const calls = callsTo(img, issue - 0x50000000);
  if (calls.length !== 2) throw new Error(`${rule}: ${calls.length} calls of the image library's issue ${h8(issue)}, want two`);
  // the instruction that sets a0 right before a call: `mov imm32,a0` (fc dc) or `mov Am,a0` (9x, one byte)
  const setA0 = (c) => (img[c - 6] === 0xfc && img[c - 5] === 0xdc ? img.subarray(c - 6, c) : (img[c - 1] & 0xf3) === 0x90 && (img[c - 1] >> 2 & 3) !== 0 ? img.subarray(c - 1, c) : null);
  const waits = calls.map((c) => {
    const a0 = setA0(c);
    if (a0 === null) throw new Error(`${rule}: the issue's call ${D(c)} sets a0 in no form the rule reads`);
    const next = callsWhere(img, () => true).find((x) => x.at > c && x.at < c + PLAY_WAIT_SPAN && setA0(x.at)?.length === a0.length && bytesAt(img, x.at - a0.length, [...a0]));
    if (!next) throw new Error(`${rule}: no call within 0x${PLAY_WAIT_SPAN.toString(16)} bytes after the issue's ${D(c)} takes its a0`);
    return next;
  });
  if (waits[0].to !== waits[1].to || waits[0].to === issue - 0x50000000) throw new Error(`${rule}: the calls after the issue's go to ${waits.map((w) => D(w.to)).join(', ')}, want one function besides the issue`);
  // the request's builder: between the two calls
  const [c1, c2] = calls, from = c1 + 7;
  const [form, ...others] = PLAY_FORMATS.map(([src, dst]) => {
    const load = (v) => oneAt(img, [0x2c, v & 0xff, v >> 8], rule, `loads of ${v}`, from, c2);
    return { src, dst, fs: load(src), fd: load(dst) };
  }).filter((f) => f.fs !== null || f.fd !== null);
  if (form === undefined || others.length) throw new Error(`${rule}: ${form === undefined ? 'no source format' : 'the formats of two libraries'} (${PLAY_FORMATS.map(([v]) => v).join(', ')}) between the issue's calls ${D(c1)} and ${D(c2)}`);
  const { fs, fd } = form;
  if (fs === null || fd === null) throw new Error(`${rule}: no ${fs === null ? `source format ${form.src}` : `destination format ${form.dst}`} between the issue's calls ${D(c1)} and ${D(c2)}`);
  // `movhu d0,(d8,An)` (f8 70..73), or of any Dm with anyD (f8 70..7f: E143's y offset is d1's, f8 76)
  const stores = (p, span = PLAY_FIELDS_SPAN, anyD = false) => { const out = [], mask = anyD ? 0xf0 : 0xfc; for (let q = p; q < p + span; q++) if (img[q] === 0xf8 && (img[q + 1] & mask) === 0x70) out.push([q, img[q + 2]]); return out; };
  const firstStore = (p, what) => {
    const s = stores(p)[0];
    if (!s || s[0] > p + 8) throw new Error(`${rule}: no u16 store of the ${what} right after its load ${D(p)}`);
    return s[1];
  };
  const F = firstStore(fs + 3, 'source format'), G = firstStore(fd + 3, 'destination format');
  const has = (p, offs, what, span, anyD) => { const got = stores(p, span, anyD).map(([, o]) => o); const lost = offs.filter((o) => !got.includes(o)); if (lost.length) throw new Error(`${rule}: no u16 store of the ${what} at ${lost.join(', ')} after ${D(p)}`); };
  has(fs, [F + 2, F + 4, F + 6, F + 8, F + 10], 'source\'s sizes');
  has(fd, [G + 2, G + 4, G + 6, G + 8, G + 10], 'destination\'s pitch, size and offsets', PLAY_DEST_SPAN, true);
  // the work buffer: `mov (8,Am),d0` (f8 00..03 08), a `mov Dm,An` (f1 e0..ef) or not, `mov d0,(An)` (60..63)
  const works = [];
  for (let q = from; q < fs; q++) {
    if (img[q] !== 0xf8 || img[q + 1] > 3 || img[q + 2] !== 8) continue;
    const p = img[q + 3] === 0xf1 && (img[q + 4] & 0xf0) === 0xe0 ? q + 5 : q + 3, an = img[p] & 3;
    if ((img[p] & 0xfc) !== 0x60 || (p > q + 3 && (img[q + 4] & 3) === an)) continue;
    for (let w = q - 2; w >= q - PLAY_WORK_SPAN; w--) if ((img[w] === (0x90 | 5 * an) || img[w] === (0x20 | an)) && wholeTo(img, w, q)) { works.push([q, an, img[w + 1]]); break; }
  }
  if (works.length !== 1) throw new Error(`${rule}: ${works.length} stores of the work buffer behind \`mov W,An\` or \`add W,An\` before ${D(fs)}${works.map(([q]) => ` ${D(q)}`).join('')}, want one`);
  const [[, an, W]] = works;
  // its bytes: `mov Dm,(K,An)` (f8 10..1f) with the same An, then the format's load or a 2-byte load of an address register
  // (`mov (d8,sp),An` 5c..5f, `mov Dm,An` f1 e0..ef)
  const setAn = (q) => (img[q] & 0xfc) === 0x5c || (img[q] === 0xf1 && (img[q + 1] & 0xf0) === 0xe0);
  const K = [fs - 5, fs - 3].find((q) => img[q] === 0xf8 && (img[q + 1] & 0xf3) === (0x10 | an) && (q + 3 === fs || setAn(q + 3)));
  if (K === undefined) throw new Error(`${rule}: no \`mov Dm,(K,a${an})\` of the work buffer's bytes right before ${D(fs)}`);
  const ret = (c) => 0x50000000 + c.at + c.len;
  return {
    issue, issue_from: calls.map((c) => 0x50000000 + c + 7), wait: 0x50000000 + waits[0].to, wait_from: waits.map(ret),
    request: { src: 0, format: F, width: F + 4, height: F + 6, area_width: F + 8, area_height: F + 10, work: W, bytes: W + img[K + 2] },
    dest: { addr: 0, format: G, pitch: G + 2, width: G + 4, height: G + 6, x: G + 8, y: G + 10 },
  };
}

// The JPEG header maker's Huffman tables (fact 'play.dht', src/lab/playmod.mjs A-JPEGDHT-1): the run-time address of the
// image's one whole DHT segment, ff c4 01 a2 and then four tables, each a class and id byte, 16 counts and as many codes
// as they add up to: 0x00 and 0x01 of 12, 0x10 and 0x11 of 162 (E143 0x60626338: its op 0 copies the 420 bytes,
// 0x50428f7f, D; the same bytes on all 19, X). Throws on none or two.
const DHT_HEAD = [0xff, 0xc4, 0x01, 0xa2], DHT_CODES = new Map([[0x00, 12], [0x10, 162], [0x01, 12], [0x11, 162]]);
export const PLAY_DHT_BYTES = 420;
export function playDht(img) {
  const found = [];
  for (let o = img.indexOf(0xff); o >= 0; o = img.indexOf(0xff, o + 1)) {
    if (img[o + 1] !== DHT_HEAD[1] || !bytesAt(img, o, DHT_HEAD)) continue;
    const ids = new Set();
    let p = o + DHT_HEAD.length;
    while (p < o + PLAY_DHT_BYTES) {
      const n = img.subarray(p + 1, p + 17).reduce((a, b) => a + b, 0);
      if (DHT_CODES.get(img[p]) !== n) break;
      ids.add(img[p]);
      p += 17 + n;
    }
    if (p === o + PLAY_DHT_BYTES && ids.size === DHT_CODES.size) found.push(imageBase(img).base + o);
  }
  if (found.length !== 1) throw new Error(`playDht: ${found.length} DHT segments of the four tables${found.map((a) => ` ${h8(a)}`).join('')}, want one`);
  return found[0];
}

// CPU 3's MDET_DL and the subject frames (facts 'subject' and 'mdet', src/lab/subject.mjs and mdet.mjs; the parts are
// those of E143's entry in src/fw/models.mjs, which has their evidence), on the bodies whose MDET is E143's: E143, E146
// and E147. D, from E143's code and the two others' beside it; MDET_E143's functions at their places, and:
// - the RAM words: the operand of the instruction that uses each (MDET_E143.words)
// - api.start and api.end, which the map does not pair: the callers of the request poster that hand it the kinds 1 and
//   2 (`mov KIND,d0; movbu d0,(N,sp)`, the last before their call), entered after `movm; add -N,sp` as the call does;
//   kinds 3 and 5 must be the placed change_mode and offer. start's compares `cmp k,d1` for k = 1.. give the kinds it takes:
//   5 on E143, 6 on E146 and E147 (HUMAN, docs/om1-subject-spec.md 3.5)
// - record.size: the words offer copies, `mov -WORDS,d1; setlb`: 24 on E143, 28 on the others. The fields the lab fills
//   sit where E143's do (D: the handlers' reads and take_mov's packer, side by side). record.tail: what the longer
//   record adds, [offset, the byte take_mov reads for it, the value it is compared with or null for the byte itself],
//   from the packer's last instructions before its call of offer: `movbu (A),d0; movbu (B),d1; movbu d0,(N + 1,sp); clr
//   d0; cmp 1,d1; bne; mov d1,d0; movbu d0,(N,sp); mov (8,sp),a0`, the record at sp + R (`mov sp,a1; add R,a1; mov
//   a1,(8,sp)`)
// - tasks: the events each task waits for (bit), from its opening: `movhu (FLAG),d0; ..; mov MASK,d1; ..; call WAIT`.
//   MDET_E_SEND_CPU3's differ (E143 0x50801005: 0xfe77003e, E146 0x5080b117 and E147 0x50815125: 0xe037fffe), the other
//   tasks' do not
// - learning.group: `mov GROUP,d0; mov d2,d1` before the read's destination. size is E143's, each item's length in the
//   resource block, which the rule does not have
// - dml.callback: word 9 of the request image, `mov IMAGE,a1; mov REQUEST,a0; mov -11,d1; setlb; mov (a1),d0`
//   between the poster and MDET_DL_REQ's entry; its set
//   of the flag the offer waits on, `movhu (W),d0; mov 4,d1`, gives dml_done
// - result: `mov 1,d0; movbu d0,(END); mov WORD,a0; call` to LAF's setter: eight records from WORD + 4 to END, 32 bytes
//   each on E143 (a body and two parts of 10 bytes), 42 on the others (three parts)
// - take: its callback's `movbu (GUARD),d0`, message and handler, and queue; the callback's registration (set) the one
//   `mov CALLBACK,a0; call`; the tracking sources' bits the immediates the two builders return
// - table: the frame table's writer clears `main, part, count`, which lie one record of 16 bytes (four corners, E143) or
//   24 (E146, E147: the box as {cx, cy, w, h} at +16) after each other; the list follows them (its `mov LIST,a3`)
// - aspect_pairs: the getter's compares of the pair and the code each gives
// Throws where a form is missing
export function mdetFacts(img, at) {
  const rule = 'mdetFacts', K = MDET_E143, { base } = imageBase(img), D = (o) => h8(0x50000000 + o), N = null;
  const fail = (what) => { throw new Error(`${rule}: ${what}`); };
  const fn = (e143) => at(e143) ?? fail(`E143 ${h8(e143)} is not placed`), off = (e143) => fn(e143) - 0x50000000;
  const all = (v) => (Array.isArray(v) ? v.map(all) : typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, all(x)])) : fn(v));
  const need = (o, form, what) => (bytesAt(img, o, form) ? o : fail(`${what} at ${D(o)} is not E143's form`));
  const first = (from, span, form, what) => { for (let o = from; o < from + span; o++) if (bytesAt(img, o, form)) return o; return fail(`no ${what} from ${D(from)}`); };
  const callee = (o, what) => 0x50000000 + (callAt(img, o) ?? fail(`${what} at ${D(o)} is no call`)).to;
  const code = (rt) => rt - base + 0x50000000;
  const w = Object.fromEntries(Object.entries(K.words).map(([k, [site, op]]) => [k, u32(img, need(off(site), [0xfc, op], `the use of ${k}`) + 2)]));
  // the poster's callers by the request kind
  const poster = off(K.poster), callers = new Map();
  for (let o = 0x24; o + 7 < img.length; o++) {
    if ((img[o] !== 0xdd && img[o] !== 0xcd) || callAt(img, o)?.to !== poster) continue;
    let m = o;
    while (m > o - 0x24 && !bytesAt(img, m, [0x80, N, 0xf8, 0x92])) m--;
    if (m === o - 0x24) continue;
    const kind = img[m + 1];
    if (callers.has(kind)) fail(`two callers of the poster ${D(poster)} with the kind ${kind}`);
    callers.set(kind, o);
  }
  const entry = (kind) => {
    const c = callers.get(kind) ?? fail(`no caller of the poster ${D(poster)} with the kind ${kind}`);
    for (let o = c; o > c - 0x200; o--) if (bytesAt(img, o - 6, [0xcf, N, 0xfa, 0xfe])) return o;
    return fail(`no entry before the poster's call at ${D(c)}`);
  };
  const start = entry(1), api = { start: 0x50000000 + start, end: 0x50000000 + entry(2), ...all(K.api) };
  if (entry(3) !== api.change_mode - 0x50000000) fail(`the poster's kind 3 is ${D(entry(3))}'s, change_mode is at ${h8(api.change_mode)}`);
  let kinds = 0;
  for (let o = first(start, 0x80, [0xa5, 1, 0xc8], 'compare of the kind'); bytesAt(img, o, [0xa5, kinds + 1]); o += 4) kinds++;
  const offer = api.offer - 0x50000000, copy = first(offer, 0x100, [0x85, N, 0xdb], 'copy of the offer\'s record');
  const bytes = 4 * (256 - img[copy + 1]), tail = [];
  if (bytes !== 96) {
    const calls = [];
    for (let o = 0; o + 7 < img.length; o++) if ((img[o] === 0xdd || img[o] === 0xcd) && callAt(img, o)?.to === offer) calls.push(o);
    if (calls.length !== 1) fail(`${calls.length} calls of offer ${D(offer)}, want take_mov's`);
    const p = need(calls[0] - 26, [0xfc, 0xa8, N, N, N, N, 0xfc, 0xa9, N, N, N, N, 0xf8, 0x92, N, 0x00, 0xa5, 0x01, 0xc9, 0x03, 0x84, 0xf8, 0x92, N, 0x5c, 0x08], 'the packer\'s end');
    const R = img[first(p - 0xc0, 0xc0, [0x3d, 0x21, N, 0x47, 0x08], 'record of the packer') + 2];
    tail.push([img[p + 23] - R, u32(img, p + 8), 1], [img[p + 14] - R, u32(img, p + 2), null]);
    if (tail.some(([k]) => k <= 95 || k >= bytes)) fail(`the packer's last bytes are at ${tail.map(([k]) => k)} of a record of ${bytes}`);
  }
  // the poster's post: the request function and MDET's slot
  const pf = need(off(K.post_fn), [0xfc, 0xdc, N, N, N, N, 0xfc, 0xdd, N, N, N, N, 0x80, 0x03, 0xdd], 'the poster\'s post');
  const slot = u32(img, pf + 8), post = { ...all(K.post), fn: code(u32(img, pf + 2)), slot };
  // the engine's completion callback and its flag
  const image = oneAt(img, [0xfc, 0xdd, N, N, N, N, 0xfc, 0xdc, N, N, N, N, 0x85, 0xf5, 0xdb, 0x71], rule, 'copies of the request image', poster, off(K.tasks[0][1])) ?? fail('no copy of the request image');
  const callback = code(u32(img, u32(img, image + 2) - base + 36));
  const done = u32(img, first(callback - 0x50000000, 0x100, [0xfc, 0xac, N, N, N, N, 0x85, 4], 'set of the engine\'s flag') + 2);
  // the subjects' records
  const setter = off(K.setter), results = [];
  for (let o = offer; o < offer + 0x4000; o++) if (bytesAt(img, o, [0x80, 0x01, 0xfc, 0x82, N, N, N, N, 0xfc, 0xdc]) && callAt(img, o + 14)?.to === setter) results.push(o);
  if (results.length !== 1) fail(`${results.length} offers hand LAF's setter ${D(setter)} their result, want one`);
  const word = u32(img, results[0] + 10), size = (u32(img, results[0] + 4) - word - 4) / 8;
  if (size !== 32 && size !== 42) fail(`the subjects' records are ${size} bytes`);
  let release = results[0] - 0x40;
  for (let o = release; o < results[0]; o++) if (bytesAt(img, o, [0xf8, 0xbc, N, 0xdd, N, N, N, N, N, N, 0x1c])) release = o + 3;
  const lock = 2 + first(offer, 0x100, [0xf0, 0x63, 0xdd, N, N, N, N, N, N, 0x82], 'lock of the YC buffer');
  // TAKE's status callback and the tracking sources
  const take = off(K.take), guard = u32(img, first(take, 8, [0xfc, 0xa8], 'guard') + 2);
  const msg = first(take, 0x40, [0x80, N, 0x42, 0x0c, 0xfc, 0xcc, N, N, N, N, 0x42, 0x10], 'message');
  const queue = u32(img, first(msg, 0x30, [0xfc, 0xac], 'queue') + 2);
  const reg = oneAt(img, [0xfc, 0xdc, ...le32(take + base), 0xdd], rule, 'registrations of TAKE\'s callback') ?? fail('no registration of TAKE\'s callback');
  const s0 = off(K.source), s1 = 3 + first(s0, 0x80, [0xdf, N, N, 0xcd], 'second tracking source');
  if (callee(s1, 'the second tracking source') !== callee(s0 + 1, 'the first tracking source')) fail(`the tracking sources ${D(s0)} and ${D(s1)} ask two functions`);
  const bits = (o) => { let v = 0; for (o += callAt(img, o).len; img[o] !== 0xdf; o += insnLength(img[o], img[o + 1])) v |= img[o] === 0x80 ? img[o + 1] : img[o] === 0x2c ? u32(img, o) >>> 8 & 0xffff : 0; return v; };
  const lafSources = bits(s0 + 1), mask = lafSources | bits(s1);
  // learning_data_load's read
  const ln = need(off(K.learn), [0xfc, 0xdc, N, N, N, N, 0x95, 0x00, 0xdd], 'learning_data_load\'s read');
  const group = u32(img, need(ln - 7, [0xfc, 0xcc, N, N, N, N, 0x89], 'learning_data_load\'s group') + 2);
  // the frame table
  const writer = off(K.writer), t = first(writer, 0x140, [0x80, 0x01, 0xfc, 0x82, N, N, N, N, 0x00, 0xfc, 0x82, N, N, N, N, 0xfc, 0x82, N, N, N, N, 0xfc, 0x82], 'clear of the frame table');
  const [main, part, count] = [11, 17, 23].map((k) => u32(img, t + k)), rec = part - main - 1;
  const list = count + 2;
  if ((rec !== 16 && rec !== 24) || count !== part + 2 + rec) fail(`the frame table's flags ${[main, part, count].map(h8).join(', ')} are not E143's order`);
  first(writer, t - writer, [0xfc, 0xdf, ...le32(list)], `load of the frame table's list ${h8(list)}`);
  // the getter's aspect map
  const pairs = {}, A = off(K.aspect), pair = [u32(img, A + 2), u32(img, A + 2) + 1];
  for (let o = A; bytesAt(img, o, [0xfc, 0xa8, ...le32(pair[0]), 0xa0, N, 0xc9, N, 0xfc, 0xa8, ...le32(pair[1]), 0xa0, N, 0xc9]);) {
    const c = img[o + 20] === 0xcc ? o + 20 + (img[o + 21] | img[o + 22] << 8) : o + 20;
    pairs[img[need(c, [0x80], 'an aspect code') + 1]] = [img[o + 7], img[o + 17]];
    o += 8 + img[o + 9];
  }
  if (Object.keys(pairs).length !== 6) fail(`the getter's aspect map at ${D(A)} has ${Object.keys(pairs).length} codes, want 6`);
  const set = need(off(K.setting), [0x2c, N, N, 0x90, 0x00, 0x04, 0xdd], 'TAKE\'s read of the setting');
  const obj = need(off(K.object), [0xfc, 0xcc, N, N, N, N, 0xdd, N, N, N, N, N, N, 0xfc, 0x80], 'DISP_FRAME\'s object');
  const active = need(off(K.active), [0xfc, 0xa8, N, N, N, N, 0xde], 'the active byte\'s getter');
  const [req, ldl, send, calc, pdt, trc] = K.tasks.map(([name, e]) => ({ name, entry: fn(e) }));
  // the mask in d1 at a task's wait for its flag: `mov imm8,d1`, `mov imm16,d1` or `mov imm32,d1` before the first call
  const mask1 = ({ name, entry }, flag) => {
    const from = 6 + first(entry - 0x50000000, 0x40, [0xfc, 0xac, ...le32(flag)], `read of ${name}'s flag`);
    for (let o = from; o < from + 0x20 && !callAt(img, o); o += insnLength(img[o], img[o + 1])) {
      if (img[o] === 0x85) return img[o + 1] << 24 >> 24 >>> 0;
      if (img[o] === 0x2d) return (img[o + 1] | img[o + 2] << 8) << 16 >> 16 >>> 0;
      if (img[o] === 0xfc && img[o + 1] === 0xcd) return u32(img, o + 2);
    }
    return fail(`no mask before ${name}'s wait, from ${D(from)}`);
  };
  const waits = (task, flag) => ({ ...task, flag, bit: mask1(task, flag) });
  return {
    subject: {
      setting: img[set + 1] | img[set + 2] << 8, prop_read: fn(K.prop_read),
      table: { main: [main, main + 1], part: [part, part + 2], count, list, max: 8, size: rec },
      active: u32(img, active + 2), aspect: pair, aspect_pairs: pairs, up_face: fn(K.up_face), aspect_code: fn(K.aspect_code), state: fn(K.state),
      transform: { table: w.transform, index: fn(K.transform.index), object: [u32(img, obj + 2), u32(img, obj + 15)], device: fn(K.transform.device), row: fn(K.transform.row) },
    },
    mdet: {
      kinds, api,
      record: { size: bytes, buff_id: 4, w: 6, h: 8, movie: 13, zoom: 32, aspect: 34, tail },
      movie: { on: callee(off(K.aspect_code), 'DISP_FRAME\'s question for the movie position'), fcs: w.fcs_movie },
      post,
      tasks: [waits(req, w.req), waits(ldl, w.ldl), waits(send, w.e_send), { ...calc, queue: w.queue },
        { ...waits(pdt, w.pdt), core3: true }, { ...waits(trc, w.trc), core3: true }],
      flags: [w.req, w.ldl, w.dml_free, done, w.e_send, w.pdt, w.trc, w.nested],
      nested_wait: w.nested, queue_message: 16, events: all(K.events), posts: all(K.posts), init: all(K.init),
      cpu3_deferred: w.cpu3_deferred, cpu3_handlers: w.cpu3_handlers,
      laf: { observe: all(K.observe), area: w.area, candidates: w.candidates, tracking: w.tracking, tracking_seen: w.tracking_seen, main_state: w.main_state },
      status_cb: { set: callee(reg + 6, 'the registration of TAKE\'s callback'), take: 0x50000000 + take, record: w.cb_record },
      take: { posted: guard, queue, message: img[msg + 1], handler: code(u32(img, msg + 6)), ctx: w.ctx, sources: [0x50000000 + s0, 0x50000000 + s1],
        mask, laf_sources: lafSources, lv_kind: fn(K.lv_kind), mode_set: fn(K.mode_set), laf_mode: w.laf_mode, laf_wait: w.laf_wait },
      fcs: { init: all(K.fcs_init), target: w.target },
      dml_done: [done, 4], deferred: 53, dml: { irq_handler: fn(K.irq_handler), callback },
      learning: { read: callee(ln + 8, 'learning_data_load\'s read'), group, dest: u32(img, ln + 2), size: 0x8F3000 },
      yc: { lock: callee(lock, 'the lock'), address: fn(K.address), release: callee(release, 'the release') },
      result: { word, records: word + 4, count: 8, size, body: 2, parts: size === 32 ? [12, 22] : [12, 22, 32] },
      table_writer: 0x50000000 + writer,
    },
  };
}

// The size of a cell's record in getIndexInfo's answer (fact 'play.index', src/lab/camapp.mjs S-PLAYSEQ;
// docs/hle-gaps/4.8.md 4.8.47): OlyHfwOpePlyIxp::getIndexInfo sends the synchronous request 386 (`mov 386,d0; mov
// a0,a1; call`, E143 0x50b6b960) and hands the response block to convertIndexInfo (`mov a0,d0; mov d3,a0; mov a3,a1;
// call`, 0x50b6b984), whose loop steps the GUI's records and then the block's by a factor each, `udfu01 84,d0` and
// `udfu01 76,d2`, before it calls the record's converter (0x50b6c699..0x50b6c6a6); E139 and E144 `udfu01 72,d0` and
// `asl 6,d2` (E139 0x508a5bc3..0x508a5bd0). The factor nearest the call is the block's. D on the 19 bodies: 68 on the
// E118 family, E125, E129, E130, E132, E133, E134, E137, E140, E142 and E145, 64 on E139 and E144, 76 on E143, E146,
// E147 and E148; the fields the lab writes lie at the same offsets in all three. Throws on none or two such senders, or
// a loop without two factors before the call.
const INDEX_ASK = [0x2c, 0x82, 0x01, 0x91], INDEX_CONVERT = [0xf1, 0xd0, 0xf1, 0xec, 0x9d], INDEX_SPAN = 0x40, INDEX_WALK = 100;
export function indexRecord(img) {
  const found = [];
  for (let o = img.indexOf(INDEX_ASK[0]); o >= 0; o = img.indexOf(INDEX_ASK[0], o + 1)) {
    if (!bytesAt(img, o, INDEX_ASK) || !callAt(img, o + INDEX_ASK.length)) continue;
    for (let p = o; p < o + INDEX_SPAN; p++) if (bytesAt(img, p, INDEX_CONVERT) && callAt(img, p + INDEX_CONVERT.length)) found.push(callAt(img, p + INDEX_CONVERT.length).to);
  }
  if (found.length !== 1) throw new Error(`indexRecord: ${found.length} senders of request 386 hand its answer to a converter, want 1`);
  const by = [];
  for (let k = 0, p = found[0]; k < INDEX_WALK && !isRet(img, p); k++) {
    const scale = dialScale(img, p), c = callAt(img, p);
    if (scale) by.push(scale.by);
    if (c && by.length) { if (by.length === 2) return by[1]; break; }
    p += scale?.len ?? c?.len ?? insnLength(img[p], img[p + 1]);
  }
  throw new Error(`indexRecord: the converter ${h8(0x50000000 + found[0])} steps its records by ${by.length} factors before their call, want 2`);
}

// The record of a movie in getMovieInfo's answer (src/lab/camapp.mjs S-MOVPLAY, asked at the session's start;
// docs/model-survey.md finding 206): OlyHfwOpePlyCom::getMovieInfo sends the synchronous request 4 (`mov 4,d0; mov
// a0,a1; call`, E143 0x50ace0cf), waits (0x50ace0d8), and hands the response block (the getter's call 0x50ace0e3, `mov
// a0,d0` after it) to one converter (0x50ace0ee -> 0x50acc102; E144 0x5084db01 -> 0x5084c104, E118 0x506b9b89 ->
// 0x506b856b). The converter copies field by field and then traces each by its name ("get_movie_info ------->..."), D on
// the 19 bodies: up to +80 the fields lie alike, later ones moved:
// - code: the start's time code, 4 u16 and its kind at +8, a u32 on E143, E146, E147 and E148 (`mov 760,a2; add a3,a2;
//   mov (8,a2),d0`, 0x50acc323) and a byte on the others (byte: `mov C,a0; add Am,a0; movbu (8,a0),d0`, E144
//   0x5084c333): 760 there, on E144 and E139, 764 on E134, E125, E145, E129 and E132, 752 on the other seven
// - type: imageType, the field after isProtect, whose load is the converter's first with an offset over 511: 732 or 720
// - bytes and total: the file's size in 5 u16 (TB, GB, MB, KB, bytes) and the length in seconds: 788 and 800 with the
//   word form (`mov 788,a0; add a3,a0; movhu (8,a0),d0`), 780 and 796 on E144 (`add 780,a2` before the five loads,
//   0x5084c3ab), null on the 14 whose traces name neither
// Throws on none or two such senders, or where the walk finds no code or no type.
const MOVIE_ASK = [0x80, 0x04, 0x91], MOVIE_HAND = [0xf1, 0xd0], MOVIE_SPAN = 0x20, MOVIE_WALK = 0x480;
export function movieInfoLayout(img) {
  const found = new Set(), u16 = (o) => img[o] | img[o + 1] << 8;
  for (let o = img.indexOf(MOVIE_ASK[0]); o >= 0; o = img.indexOf(MOVIE_ASK[0], o + 1)) {
    const ask = bytesAt(img, o, MOVIE_ASK) && callAt(img, o + MOVIE_ASK.length), at = o + MOVIE_ASK.length, calls = [];
    if (!ask) continue;
    for (let p = at + ask.len; p < at + ask.len + MOVIE_SPAN && !isRet(img, p) && calls.length < 3;) { const c = callAt(img, p); if (c) calls.push({ p, ...c }); p += c?.len ?? insnLength(img[p], img[p + 1]); }
    if (calls.length === 3 && bytesAt(img, calls[1].p + calls[1].len, MOVIE_HAND)) found.add(calls[2].to);
  }
  if (found.size !== 1) throw new Error(`movieInfoLayout: ${found.size} senders of request 4 hand its answer to a converter, want 1`);
  const [from] = found, loads = [], groups = [], bases = [];
  for (let p = from; p < from + MOVIE_WALK;) {
    const op = img[p], o2 = img[p + 1], c = callAt(img, p);
    if (op === 0xfa && ((o2 & 0xfc) === 0 || (o2 & 0xfc) === 0x60)) loads.push({ at: u16(p + 2), size: (o2 & 0xfc) === 0 ? 4 : 2 });   // mov / movhu (d16,Am),d0
    if (op >= 0x24 && op <= 0x27 && img[p + 3] === 0xf1 && img[p + 5] === 0xf8 && img[p + 7] === 8) groups.push({ at: u16(p + 1), load: img[p + 6] & 0xfc });   // mov d16,An; add Am,An; a load of (8,An)
    if (op === 0xfa && (o2 & 0xfc) === 0xd0) bases.push(u16(p + 2));                                                                       // add d16,An
    p += c?.len ?? insnLength(op, o2);
  }
  const code = groups.find((g) => g.load === 0x00 || g.load === 0x40), first = loads.find((l) => l.at > 511), type = first && loads.find((l) => l.at === first.at + 4);
  if (!code || !type) throw new Error(`movieInfoLayout: the converter ${h8(0x50000000 + from)}: ${code ? 'no image type' : 'no time code'} found`);
  const byte = code.load === 0x40, sizes = byte ? bases.find((b) => b > code.at) : groups.find((g) => g.load === 0x60 && g.at > code.at)?.at, total = sizes === undefined ? undefined : sizes + (byte ? 16 : 12);
  const has = total !== undefined && loads.some((l) => l.at === total && l.size === 4);
  return { code: code.at, byte, type: type.at, bytes: has ? sizes : null, total: has ? total : null };
}

// The live view's histogram as the GUI asks for it and draws it (fact 'shoot_hist', src/lab/livehist.mjs;
// docs/hle-gaps/4.2.md 4.2.15). D, E143:
// - event: the id of the transaction OlyHfwOpeShoot::getHistogramData (0x50ada57e) sends: after its trace "...
//   start" (loaded at 0x50ada5e6) the one call within 0x60 bytes whose callee stores an id, `mov ID,d0; movhu
//   d0,(4,a0)` (0x50ac0be0, called at 0x50ada62e: 944). The callee keeps the caller's struct at +32 and a kind, 0 here,
//   at +36. X on the 19 expanded images: one trace, one load, one such call on each; ids 16410, 943, 944, 945, 948, 953.
// - off: bin 5's count where the driver finds IMG1 off after a run and writes the bins itself: a clear of the bins,
//   then `mov 64,d0; mov d0,(20,An)` (0x501d714b..54). One such place on every body but E118, E120 and E122, which have
//   none (null).
// - osd: OSD_DRAW_CPU2's command 1, the histogram's columns, in the task's loop (0x51015f1d): draw, the first
//   instruction after the request's check, up to the load of the plane's mask byte (34,request) (0x51015f9a; the
//   request at (16,sp), the two mask bytes at sp + 104, the two series' pointers at sp + 108); series and masks, the
//   slots of the frame the task keeps those two addresses in, read back before the columns, `mov d1,(20,sp); mov
//   (68,sp),a2; mov (60,sp),a1` (0x5101603d; 52 and 56 on E125); check, the call right
//   before it (0x51015e30); queue_word, the id of the queue the loop receives on (0x60043698); done, `clr d2; mov
//   (72,sp),d0; exthu d2` after the columns (0x5101608a). On E125, E134, E139, E143, E144, E146, E147 and E148; null on
//   the others, which have no such code (their GUI draws the columns itself, E122 0x50cf0e76).
// What fills the caller's struct on the camera: CapHis_HistogramFacade::getHistogramData (E143 0x50bb708f, E122
// 0x5076db53), from the bins of the areas CapHis asks the driver for (E143 0x50bb6092, E122 0x5076cd2f; the getter of
// the second area's place E143 0x5041613e, E122 0x502eafd3). Another view's call sends the kind 1 (E143 0x50adb3e7).
// Throws where a part is not found, or not once.
const HIST_TRACE = 'OlyHfwOpeShoot::getHistogramData start', HIST_EVENT_SPAN = 0x60, HIST_CTOR_SPAN = 0x20;
const HIST_OSD_DRAW = [0x5c, 0x10, 0xf0, 0x00, 0xf0, 0x04, 0x5c, 0x10, 0xf8, 0x40, 0x22, 0xf8, 0x92, 0x68, 0xf8, 0x20, 0x10, 0x43, 0x6c, 0x5c, 0x10, 0xf8, 0x20, 0x0c, 0x43, 0x70];
const HIST_OSD_CHECK = [0x42, 0x10, 0xf1, 0xe0], HIST_OSD_DONE = [0x08, 0x58, 0x48, 0x1e, 0xa0, 0x00];
const HIST_OSD_SLOTS = [0x46, 0x14, 0x5e, null, 0x5d, null];
const HIST_OSD_HEAD = 0x70, HIST_OSD_CHECKED = 0x30, HIST_OSD_BODY = 0x140;
export function shootHistogram(img) {
  const rule = 'shootHistogram', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const one = (list, what) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} ${what} (${list.map(String).join(', ')}), want one`); return list[0]; };
  const load = one(findString(img, HIST_TRACE).flatMap((o) => loadsOf(img, base + o)), `loads of "${HIST_TRACE}"`);
  const ids = [];
  for (let q = load + 6; q < load + HIST_EVENT_SPAN; q++) {
    const c = callAt(img, q);
    if (!c || c.to < 0 || c.to >= img.length) continue;
    for (let k = c.to; k < c.to + HIST_CTOR_SPAN; k++) if (bytesAt(img, k, [0x2c, null, null, 0xf8, 0x70, 0x04])) ids.push(img[k + 1] | img[k + 2] << 8);
  }
  const event = one(ids, `event ids after ${D(load)}`);
  const offs = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (bytesAt(img, o, [0x80, null, 0xf8, null, 0x14]) && (img[o + 3] & 0xfc) === 0x10 && bytesAt(img, o - 10, [0xf1, 0xd9, 0x55]) && callAt(img, o - 7)?.len === 7) offs.push(img[o + 1]);
  }
  const off = offs.length ? one(offs, 'counts written for IMG1 off') : null;
  const at = oneAt(img, HIST_OSD_DRAW, rule, 'histogram draws');
  if (at === null) return { event, off, osd: null };
  const words = halfLoads(img.subarray(at - HIST_OSD_HEAD, at), null).map((p) => u32(img, at - HIST_OSD_HEAD + p + 2));
  const chk = oneAt(img, HIST_OSD_CHECK, rule, 'request checks', at - HIST_OSD_CHECKED, at), check = chk === null ? null : callAt(img, chk + HIST_OSD_CHECK.length);
  const done = oneAt(img, HIST_OSD_DONE, rule, 'ends of the histogram draw', at, at + HIST_OSD_BODY);
  if (!check || done === null) throw new Error(`${rule}: the draw at ${D(at)} has no ${done === null ? 'end' : 'check before it'}`);
  const slots = oneAt(img, HIST_OSD_SLOTS, rule, 'reads of the two slots', at, done);
  if (slots === null) throw new Error(`${rule}: the draw at ${D(at)} reads no slots of its series and masks`);
  return { event, off, osd: { queue_word: one(words, 'queue words'), check: 0x50000000 + check.to, draw: 0x50000000 + at, done: 0x50000000 + done,
    series: img[slots + 3], masks: img[slots + 5] } };
}

// The two HLS reactives S-BOOTDONE watches (fact 'reactives', src/lab/camapp.mjs boot_objects; docs/model-survey.md
// finding 188): each is a member of a singleton, so its address follows from the code and no search is needed. vt: the
// reactive's vtable (the port's place of REACTIVE_VT_E143). D, E144's CtgStl_StillImageShooting:
// - its constructor (0x50b1a0fd) stores vt, `mov vt,d0; mov d0,(a3)` within REACTIVE_NEW bytes of its entry, and one
//   site calls it, for the member at N of the container in a2: `mov N,a3; add a2,a3; mov a3,a0; mov 0,a1; call`
//   (0x50b19f6d, N 508), in the container's constructor H (0x50b19f35)
// - the singleton's getter makes the container behind a guard and returns the member through its accessor, `add N,a0;
//   retf` (0x50b1a045), within REACTIVE_GET bytes after its call of H: `mov C,a0; call` where the container is static
//   (0x50b19f27, C 0x621b174c), `mov (P),a0; call` where it is allocated, P the word that holds it (E130 0x509b44ab, P
//   0x6239d87c)
// Returns {at: C + N} or {ptr: P, offset: N}; throws for none or two of any part.
const REACTIVE_NEW = 0x20, REACTIVE_GET = 0x40, REACTIVE_HOLD = 0x200;
const REACTIVE_MEMBER = [null, null, null, 0xf1, null, null, 0x95, 0x00];
export function reactive(img, vt, what) {
  const one = (list, part) => {
    if (list.length !== 1) throw new Error(`reactive: ${list.length} ${part} of ${what} (vtable ${h8(vt)})${list.length ? `: ${list.map((x) => h8(0x50000000 + x.at)).join(', ')}` : ''}, want one`);
    return list[0];
  };
  const stores = [], pat = [0xfc, 0xcc, ...le32(vt)];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (bytesAt(img, p, pat)) stores.push(p);
  const site = one(callsWhere(img, (t) => stores.some((s) => t < s && s - t <= REACTIVE_NEW && runsTo(img, t, s)))
    .filter((c) => (img[c.at - 8] & 0xfc) === 0x24 && bytesAt(img, c.at - 8, REACTIVE_MEMBER)), 'constructions');
  const lo = img[site.at - 7], hi = img[site.at - 6], N = lo | hi << 8, accessor = [0xfa, 0xd0, lo, hi, 0xde, 0x00, 0x00];
  const holder = (t) => t < site.at && site.at - t <= REACTIVE_HOLD && runsTo(img, t, site.at);
  const made = callsWhere(img, holder);
  const get = one(callsWhere(img, (t) => bytesAt(img, t, accessor)).filter((c) => bytesAt(img, c.at - 6, [0xfc]) && [0xdc, 0xa0].includes(img[c.at - 5])
    && made.some((m) => m.at < c.at && c.at - m.at <= REACTIVE_GET)), 'getters');
  const word = u32(img, get.at - 4);
  return img[get.at - 5] === 0xdc ? { at: word + N } : { ptr: word, offset: N };
}
