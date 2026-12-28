// The scans of a build's bytes that the rules share (calls, immediates, tables, references), and the rules that
// rules of more than one facts-*.mjs file use. Pure functions of the bytes, as in facts.mjs.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import {
  BASE_PAGE_OFFSET, FLASH_VIEW, HEAD_COPY_MODE, RESET_HEAD, SECTION_SWITCH, STORAGE_LIB, cached,
} from './facts-const.mjs';

export const s32 = (b, o) => u32(b, o) | 0;
// The call at offset o of img, in its four forms (call d16 / d32, calls d16 / d32): {len, to}, to the callee's offset
// (o + the displacement), or null. The rules here, src/fw/place.mjs and src/fw/knobs.mjs decode calls with it;
// src/fw/xmap.mjs transferTarget decodes the same forms and the jumps for the map, a copy of its own because its bytes
// are the map cache's key (bin/port.mjs cachedMap).
export function callAt(img, o) {
  if (o < 0 || o >= img.length) return null;
  const op = img[o], o2 = img[o + 1], s16 = (k) => (img[k] | img[k + 1] << 8) << 16 >> 16;
  if (op === 0xdd && o + 7 <= img.length) return { len: 7, to: o + s32(img, o + 1) };
  if (op === 0xcd && o + 5 <= img.length) return { len: 5, to: o + s16(o + 1) };
  if (op === 0xfc && o2 === 0xff && o + 6 <= img.length) return { len: 6, to: o + s32(img, o + 2) };
  if (op === 0xfa && o2 === 0xff && o + 4 <= img.length) return { len: 4, to: o + s16(o + 2) };
  return null;
}

// The run-time base of a main code block (MODELS image_base): {base, at, target}. The reset head runs in place from
// flash and leaves it with one absolute jump into its run-time copy, `mov imm32,a0; jmp (a0)` (fc dc imm32 f0 f4),
// exactly once in the block's first 0x400 bytes (X, all 33 unpacked bodies; D, e.g. E143 0x50000082 -> 0x600210c5,
// E144 0x500000b6 -> 0x600210f9, E129 0x500000b6 -> 0x604000f9). The target lies in the copy's first page and the
// copy starts at page offset 0x020: base = (target & ~0xfff) | 0x020, which gives bin/fw-survey.mjs's statistical
// base on all 33 (X). Why 0x020: the 32-byte container head before the body at a 64 KiB-aligned flash load (I).
// Throws when the head has no such jump, more than one, or a target below the page offset.
export function imageBase(rom) {
  const hits = [];
  for (let o = 0; o + 8 <= Math.min(RESET_HEAD, rom.length); o++) {
    if (rom[o] === 0xfc && rom[o + 1] === 0xdc && rom[o + 6] === 0xf0 && rom[o + 7] === 0xf4) hits.push(o);
  }
  if (hits.length !== 1) throw new Error(`imageBase: ${hits.length} 'mov imm32,a0; jmp (a0)' in the reset head's first 0x${RESET_HEAD.toString(16)} bytes, want 1`);
  const at = hits[0], target = u32(rom, at + 2);
  if ((target & 0xfff) < BASE_PAGE_OFFSET) throw new Error(`imageBase: the reset jump at 0x${at.toString(16)} targets ${h8(target)}, below its page's offset 0x${BASE_PAGE_OFFSET.toString(16)}`);
  return { base: ((target & ~0xfff) | BASE_PAGE_OFFSET) >>> 0, at, target };
}

export const UTF8_ENC = new TextEncoder();
export const bytesAt = (b, o, pat) => o >= 0 && o + pat.length <= b.length && pat.every((x, k) => x === null || b[o + k] === x);
// a ret or a retf (df / de, three bytes: a rule's "after a return" looks three bytes back); rets (f0 fc), which no
// rule has met at a function's end, is not counted
export const isRet = (img, o) => img[o] === 0xdf || img[o] === 0xde;
// How often each byte value stands in an image, counted at every COUNT_STEP-th byte (odd, so that a table's words do
// not alias) and once per image. It only chooses which byte of a pattern findBytes looks for: a wrong count costs time,
// not a result, so an image changed in place (the tests' controls) is searched as it is now
const COUNT_STEP = 61, COUNT_MIN = 0x100000, byteCounts = new WeakMap();
const countsOf = (img) => {
  let n = byteCounts.get(img);
  if (!n) {
    n = new Uint32Array(256);
    for (let o = 0; o < img.length; o += COUNT_STEP) n[img[o]]++;
    byteCounts.set(img, n);
  }
  return n;
};
// onSearch(f): from now on f(img, pat, at) is called with each of findBytes' searches and its answer; onSearch(null)
// ends it (test/test_facts.mjs checks the rules' searches against a plain loop)
let searched = null;
export const onSearch = (f) => { searched = f; };
// the offsets, ascending, where a pattern (bytes; null: any) stands in an image. It looks for the pattern's rarest byte
// in the image (its first in an image under COUNT_MIN bytes), four bytes at a time (a word of x = bytes ^ that byte has
// a zero byte exactly when x - 0x01010101 & ~x & 0x80808080 is not 0), and compares the rest at each. On E143's 32 MB a
// byte's search takes some 7 ms so and 36 ms with Uint8Array's indexOf, which reads byte by byte; 0x00, 4,870,985 times
// in the image, takes 27 and 145 ms (X, node 26 on an M4 Max)
export const findBytes = (img, pat) => {
  const at = [], n = img.length >= COUNT_MIN ? countsOf(img) : null, last = img.length - pat.length;
  let k = -1;
  for (let i = 0; i < pat.length; i++) if (pat[i] !== null && (k < 0 || (n && n[pat[i]] < n[pat[k]]))) k = i;
  if (k < 0) throw new Error('findBytes: a pattern without a byte');
  const b = pat[k], mask = Math.imul(b, 0x01010101);
  const scan = (from, to) => {
    for (let p = from; p < to; p++) {
      if (img[p] !== b || p < k || p - k > last) continue;
      let i = 0;
      while (i < pat.length && (pat[i] === null || img[p - k + i] === pat[i])) i++;
      if (i === pat.length) at.push(p - k);
    }
  };
  const lead = Math.min(-img.byteOffset & 3, img.length);
  const words = new Uint32Array(img.buffer, img.byteOffset + lead, img.length - lead >>> 2);
  scan(0, lead);
  for (let i = 0; i < words.length; i++) {
    const x = words[i] ^ mask;
    if ((x - 0x01010101 & ~x & 0x80808080) !== 0) scan(lead + 4 * i, lead + 4 * i + 4);
  }
  scan(lead + 4 * words.length, img.length);
  searched?.(img, pat, at);
  return at;
};
const wordBytes = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24];
// the offsets of a string's bytes in an image: nul, also its terminating NUL; after, also a NUL before it (a string of
// its own, not the tail of another)
export const findString = (img, str, { nul = false, after = false } = {}) => {
  const at = findBytes(img, UTF8_ENC.encode(nul ? str + '\0' : str));
  return after ? at.filter((o) => img[o - 1] === 0) : at;
};
export const hasString = (img, str) => findString(img, str).length > 0;
// the value a `mov imm32,Rn` (fc cc..cf: Dn, fc dc..df: An) at p loads, or null; the offsets of the loads of v
export const loadAt = (img, p) => (p >= 0 && p + 6 <= img.length && img[p] === 0xfc && (img[p + 1] & 0xec) === 0xcc ? u32(img, p + 2) : null);
export const loadsOf = (img, v) => findBytes(img, [0xfc, null, ...wordBytes(v)]).filter((p) => loadAt(img, p) === v);
// the offsets of the words (u32, any alignment) that hold v
export const wordsOf = (img, v) => findBytes(img, wordBytes(v)).filter((p) => u32(img, p) === v);
// the offsets of the `movhu (abs32),Dn` loads (fc ac..af) of word (null: of any word): of d0 only, or with anyReg,
// of any Dn
export const halfLoads = (img, word, anyReg = false) => {
  const isLoad = (p) => (anyReg ? img[p + 1] & 0xfc : img[p + 1]) === 0xac;
  if (word !== null) return findBytes(img, [0xfc, null, ...wordBytes(word)]).filter((p) => isLoad(p) && u32(img, p + 2) === word);
  const at = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) if (isLoad(p)) at.push(p);
  return at;
};
// the calls (callAt) whose callee's offset want(to) accepts, as {at, len, to}, in the order of at; callsTo: the
// offsets of the calls of the offset to. An image's calls are found once (callScan; the rules do not change an image)
const callScans = new WeakMap();
export function callScan(img) {
  if (callScans.has(img)) return callScans.get(img);
  const at = [], len = [], to = [];
  for (let p = 0; p + 7 <= img.length; p++) {
    const op = img[p];
    if (op !== 0xdd && op !== 0xcd && op !== 0xfc && op !== 0xfa) continue;               // callAt's first bytes
    const c = callAt(img, p);
    if (c) { at.push(p); len.push(c.len); to.push(c.to); }
  }
  const scan = { at: Int32Array.from(at), len: Uint8Array.from(len), to: Float64Array.from(to) };
  callScans.set(img, scan);
  return scan;
}
export const callsWhere = (img, want) => {
  const { at, len, to } = callScan(img), out = [];
  for (let i = 0; i < at.length; i++) if (want(to[i])) out.push({ at: at[i], len: len[i], to: to[i] });
  return out;
};
export const callsTo = (img, to) => callsWhere(img, (t) => t === to).map((c) => c.at);

// The reset head's copies out of the main block, for a board whose head copies with a flash-copy routine
// (src/fw/board.mjs reset_head 'flash-copy'): {entry, flash_base, copies, library, preload}. The rule (X, all 15
// E144- and E118-family bodies; test/test_facts.mjs checks it against E144's library and preload as given by hand
// before its port, D, and the board survey's rows of the 14 tier A-C bodies, X):
// - the init function is the reset jump's target (imageBase); it is walked straight through to its ret, tracking the
//   immediate register forms it uses (mov imm, mov to/from abs32, add imm, register moves) and every call's a0/a1/d0/d1;
// - each call with a0 in flash (0x40000000..0x48000000) and a1 in RAM is a flash copy [a0 -> a1], all to one routine;
//   its length is d0, or d1 when every such call passes d0 = 0 (E125, E129, E130, E132, E133, E118, E120, E122);
// - the first copy into the image's run-time span fixes the flash address of block byte 0, `flash_base`, which sits
//   at a 64 KiB boundary + 0x020 like the run-time base (X, all 15); a copy whose destination is base + its file offset
//   lands in place (E144 0x500001d9: flash 0x4078f000 -> 0x60030000); one whose source lies outside the block is
//   'outside' (E118/E120/E122's flash 0x40060000: no .BIN block holds it, the lab cannot load it);
// - the word loop `mov (a1),d2; inc4 a1; mov d2,(a2); inc4 a2; sub d1,d0; bgt` over d0 = a0 - a1 bytes (E144
//   0x50000111) copies image data to RAM: preload row 0; every other flash copy within the block is a further row;
// - the loop `setlb; mov (a1),d0; inc4 a1; mov d0,(a0); inc4 a0; inc d1; cmp N,d1; lcs` (E144 0x50000284, N 1536)
//   copies the RAM copy of one flash copy (the library's) into the flash library's window: library {base:
//   destination & ~0xFFFF (I: the window E144's early stack 0x470007fc shares), size: page offset + length, image:
//   [file offset, length, page offset]}.
// copies: [{at, flash, file, dst, len, kind: 'in-place' | 'preload' | 'library' | 'outside'}] (at: the call's block
// offset; flash null for the word loop); library null when the head has no setlb loop; preload [[file offset, length,
// run-time address]] (src/fw/expand.mjs relocate). Throws when the walk finds no ret, no flash copy into the image,
// copies to more than one routine, or a library copy it cannot pair.
const HEAD_WALK = 400;
const WORD_LOOP = [0x79, 0x51, 0x6a, 0x52, 0xf1, 0x04, 0xc1, 0xfa];
const SETLB_LOOP = [0xdb, 0x71, 0x51, 0x60, 0x50, 0x44, 0xfa, 0xc9, null, null, 0xd4];
export function resetHead(img) {
  const { base, target, calls, words, setlb } = headWalk(img, 'resetHead');
  const flash = calls.filter((c) => c.a0 !== null && c.a1 !== null && c.a0 >= 0x40000000 && c.a0 < 0x48000000);
  if (!flash.length) throw new Error('resetHead: no flash copy');
  if (new Set(flash.map((c) => c.to)).size !== 1) throw new Error(`resetHead: flash copies to ${new Set(flash.map((c) => c.to)).size} routines, want 1`);
  const lenReg = flash.every((c) => c.d0 === 0) ? 'd1' : 'd0';
  const rows = flash.map((c) => ({ at: c.at, flash: c.a0, dst: cached(c.a1), len: c[lenReg] }));
  const first = rows.find((r) => r.dst >= base && r.dst < base + img.length);
  if (!first) throw new Error('resetHead: no flash copy into the run-time image, so no flash address for block byte 0');
  const flash_base = (first.flash - (first.dst - base)) >>> 0;
  if ((flash_base & 0xffff) !== BASE_PAGE_OFFSET) throw new Error(`resetHead: flash address of block byte 0 ${h8(flash_base)} is not at a 64 KiB boundary + 0x${BASE_PAGE_OFFSET.toString(16)}`);
  if (setlb.length > 1 || words.length > 1) throw new Error(`resetHead: ${words.length} word loops and ${setlb.length} setlb loops, want at most 1 each`);
  const lib = setlb[0] && rows.filter((r) => r.dst === cached(setlb[0].src));
  if (lib && lib.length !== 1) throw new Error(`resetHead: ${lib.length} flash copies to the library loop's source ${h8(setlb[0].src)}, want 1`);
  const copies = [], preload = [];
  for (const w of words) {
    if (w.src === null || w.end === null || w.dst === null || w.src < base || w.end > base + img.length) throw new Error(`resetHead: the word loop at ${h8(0x50000000 + w.at)} copies no image span`);
    const row = { at: w.at, flash: null, file: w.src - base, dst: cached(w.dst), len: w.end - w.src, kind: 'preload' };
    copies.push(row); preload.push([row.file, row.len, row.dst]);
  }
  for (const r of rows) {
    const file = (r.flash - flash_base) >>> 0;
    const kind = lib?.[0] === r ? 'library' : r.dst === base + file ? 'in-place' : file + r.len > img.length ? 'outside' : 'preload';
    copies.push({ ...r, file, kind });
    if (kind === 'preload') preload.push([file, r.len, r.dst]);
  }
  let library = null;
  if (lib) {
    const { dst, len } = setlb[0], at = dst & 0xffff, file = copies.find((c) => c.kind === 'library').file;
    library = { base: (dst - at) >>> 0, size: at + len, image: [file, len, at] };
  }
  return { entry: target, flash_base, copies, library, preload };
}
// The walk of the reset jump's target (imageBase) to its ret that resetHead and headCopies read: {base, target, calls:
// [{at, to, a0, a1, d0, d1}] (the registers at each call, null where not known), words, setlb (the two copy loops'
// registers), stores: Map(abs32 word -> {at, value}) (each `mov Dm,(abs32)`, the last one kept), loads: Set(abs32
// word) (each `mov (abs32),Dn`)}. A call ends what it may clobber (d0, d1, a0, a1), not the stores the walk tracks.
function headWalk(img, rule) {
  const { base, target } = imageBase(img);
  const s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const R = { d0: null, d1: null, d2: null, d3: null, a0: null, a1: null, a2: null, a3: null };
  const D = ['d0', 'd1', 'd2', 'd3'], An = ['a0', 'a1', 'a2', 'a3'], mem = new Map(), stores = new Map(), loads = new Set();
  const kill = (...rs) => rs.forEach((r) => { R[r] = null; });
  const add = (r, k) => { R[r] = R[r] === null ? null : (R[r] + k) >>> 0; };
  const calls = [], words = [], setlb = [];
  let p = target - base, done = false;
  for (let n = 0; n < HEAD_WALK; n++) {
    const op = img[p], o2 = img[p + 1], call = callAt(img, p);
    let len;
    if (bytesAt(img, p, WORD_LOOP)) {
      words.push({ at: p, src: R.a1, end: R.a0, dst: R.a2 }); kill('d0', 'd1', 'd2'); len = WORD_LOOP.length;
    } else if (bytesAt(img, p, SETLB_LOOP)) {
      setlb.push({ at: p, src: R.a1, dst: R.a0, len: (img[p + 8] | img[p + 9] << 8) * 4 }); kill('d0', 'd1', 'a0', 'a1'); len = SETLB_LOOP.length;
    } else if (op === 0xfc && (o2 & 0xfc) === 0xcc) { R[D[o2 & 3]] = u32(img, p + 2); len = 6; }                  // mov imm32,Dn
    else if (op === 0xfc && (o2 & 0xfc) === 0xdc) { R[An[o2 & 3]] = u32(img, p + 2); len = 6; }                   // mov imm32,An
    else if (op === 0xfc && (o2 & 0xf3) === 0x81) { mem.set(u32(img, p + 2), R[D[o2 >> 2 & 3]]); stores.set(u32(img, p + 2), { at: p, value: R[D[o2 >> 2 & 3]] }); len = 6; }   // mov Dm,(abs32)
    else if (op === 0xfc && (o2 & 0xf3) === 0x82) len = 6;                                                        // movbu Dm,(abs32)
    else if (op === 0xfc && (o2 & 0xfc) === 0xa4) { R[D[o2 & 3]] = mem.get(u32(img, p + 2)) ?? null; loads.add(u32(img, p + 2)); len = 6; }   // mov (abs32),Dn
    else if (op === 0xfc && (o2 & 0xfc) === 0xc0) { add(D[o2 & 3], u32(img, p + 2)); len = 6; }                   // add imm32,Dn
    else if (op === 0xfc && (o2 & 0xfc) === 0xd0) { add(An[o2 & 3], u32(img, p + 2)); len = 6; }                  // add imm32,An
    else if (op >= 0x2c && op <= 0x2f) { R[D[op & 3]] = s16(p + 1) >>> 0; len = 3; }                              // mov imm16,Dn
    else if (op >= 0x24 && op <= 0x27) { R[An[op & 3]] = img[p + 1] | img[p + 2] << 8; len = 3; }                 // mov imm16,An
    else if (op >= 0x80 && op <= 0x9f && (op >> 2 & 3) === (op & 3)) { R[(op < 0x90 ? D : An)[op & 3]] = (img[p + 1] << 24 >> 24) >>> 0; len = 2; }   // mov imm8
    else if (op >= 0x80 && op <= 0x9f) { const r = op < 0x90 ? D : An; R[r[op & 3]] = R[r[op >> 2 & 3]]; len = 1; } // mov Rm,Rn
    else if (op <= 0x0c && (op & 3) === 0) { R[D[op >> 2]] = 0; len = 1; }                                        // clr Dn
    else if (op === 0xf1 && o2 === 0xd0) { R.d0 = R.a0; len = 2; }                                                // mov a0,d0
    else if (op === 0xf1 && o2 === 0x14) { R.d0 = R.d0 === null || R.a1 === null ? null : (R.d0 - R.a1) >>> 0; len = 2; }   // sub a1,d0
    else if (op === 0xf1 && o2 === 0x10) { R.d0 = R.d0 === null || R.a0 === null ? null : (R.d0 - R.a0) >>> 0; len = 2; }   // sub a0,d0
    else if (call) {                                                                                              // call, calls
      calls.push({ at: p, to: call.to, a0: R.a0, a1: R.a1, d0: R.d0, d1: R.d1 });
      kill('d0', 'd1', 'a0', 'a1'); len = call.len;
    } else if ((op === 0xf0 && (o2 === 0xfc || o2 === 0xfd)) || op === 0xde || op === 0xdf) { done = true; break; }   // rets, retf, ret
    else if ((op >= 0x40 && op <= 0x4f && (op & 3) >= 2) || (op >= 0xc0 && op <= 0xca) || op === 0xce || op === 0xcf) len = 2;   // mov to (d8,sp), branches, movm
    else if (op === 0xcb) len = 1;
    else if (op === 0xf8 && o2 === 0xfe) len = 3;                                                                 // add imm8,sp
    else if (op === 0xfa && o2 === 0xfe) len = 4;                                                                 // add imm16,sp
    else { len = insnLength(op, o2); kill('d0', 'd1'); }
    p += len;
  }
  if (!done) throw new Error(`${rule}: no ret within ${HEAD_WALK} instructions of the init function at ${h8(target)}`);
  return { base, target, calls, words, setlb, stores, loads };
}

// The reset head's own copies into the run-time image on the E143 family, whose head runs from the flash view at
// 0x50000000 (src/fw/board.mjs reset_head null; fact 'sections.head', src/fw/sections.mjs bootLoads): the walk
// (headWalk) of the init function to its ret, and each call with a0 in DRAM (either view), a1 in the block's flash
// view and d1 = 0x10200, the flash driver's copy mode that the section loader passes too (E143 0x50000155..0x500001dc,
// E147 0x50000144..0x500001cb, five calls of 0x50002320 / 0x5000230f, D). Each copies d0 bytes in place: the
// destination is the run-time address of the source's block offset, flash address - 0x50000020 (X: E143, E146 and
// E147, the five rows each). Four of the lengths are end words the same walk stores with constants and then loads,
// less the destination (E147: the stores 0x500000e5..0x5000011f, the loads at 0x50000126..0x5000018f; no other
// instruction names the words, X: a byte scan of the block for each word and its other view). Returns {copies: [{at,
// to, dst, len}], ends: [{at, word, end}]}: ends are the end words the walk stores and never loads whose value lies in
// the run-time image (E147 0x629607a0 = 0x603a3804, stored at 0x50000103: a range ends there that no copy of the head
// names; ? who loads it). Throws for no such copy, copies to two routines, an unknown length, or one not in place.
// The E144 and E118 families' heads copy with the other routine and no mode word: a0 the flash source at
// 0x40000000.., a1 the destination, d0 (or d1) the length, the rows resetHead reads (E142 0x500001d9..0x50000261, calls
// of 0x5000142e, D). Those that land in place are the block's first piece and the flash library (E142
// 0x60030000..0x600d0800, 0x6143ca00..0x6143e200); the .data pieces go out to RAM past the block (resetHead's preload),
// so the bytes they come from are never put in DRAM at their own address: copies holds the first two, out the rest
// ([{at, file, dst, len}]; the word loop's source, which the head reads from DRAM, not among them). A head with copies
// of both forms is refused. flash: the flash address of block byte 0 (0x50000020; E142 0x406a0020), which the section
// table's sources count from (src/fw/sections.mjs).
export function headCopies(img) {
  const { base, calls, stores, loads } = headWalk(img, 'headCopies');
  const flash = (a) => a !== null && a >= FLASH_VIEW + BASE_PAGE_OFFSET && a < FLASH_VIEW + BASE_PAGE_OFFSET + img.length;
  const dram = (a) => a !== null && cached(a) >= base && cached(a) < base + img.length;
  const rows = calls.filter((c) => dram(c.a0) && flash(c.a1) && c.d1 === HEAD_COPY_MODE);
  const other = calls.filter((c) => c.a0 !== null && c.a1 !== null && c.a0 >= 0x40000000 && c.a0 < 0x48000000);   // resetHead's
  if (rows.length && other.length) throw new Error(`headCopies: copies of both forms, at ${h8(FLASH_VIEW + rows[0].at)} and ${h8(FLASH_VIEW + other[0].at)}`);
  const unloaded = () => [...stores].filter(([w, s]) => !loads.has(w) && s.value !== null && cached(s.value) > base && cached(s.value) <= base + img.length)
    .map(([word, s]) => ({ at: FLASH_VIEW + s.at, word, end: cached(s.value) }));
  if (other.length) {
    const r = resetHead(img), flashed = r.copies.filter((c) => c.flash !== null), inside = (c) => c.dst === base + c.file && c.dst + c.len <= base + img.length;
    for (const c of flashed) if (!c.len) throw new Error(`headCopies: the copy at ${h8(FLASH_VIEW + c.at)} has length ${c.len === null ? 'unknown' : h8(c.len)}`);
    const copies = flashed.filter(inside).map((c) => ({ at: FLASH_VIEW + c.at, to: FLASH_VIEW + other[0].to, dst: c.dst, len: c.len }));
    return { flash: r.flash_base, copies, out: flashed.filter((c) => !inside(c)).map((c) => ({ at: FLASH_VIEW + c.at, file: c.file, dst: c.dst, len: c.len })),
      ends: unloaded().filter((e) => !copies.some((c) => c.dst + c.len === e.end)) };
  }
  if (!rows.length) throw new Error('headCopies: no copy from the flash view into the run-time image');
  if (new Set(rows.map((c) => c.to)).size !== 1) throw new Error(`headCopies: copies to ${new Set(rows.map((c) => c.to)).size} routines, want 1`);
  const copies = rows.map((c) => {
    const dst = cached(c.a0), file = c.a1 - FLASH_VIEW - BASE_PAGE_OFFSET;
    if (c.d0 === null || c.d0 === 0 || dst + c.d0 > base + img.length) throw new Error(`headCopies: the copy at ${h8(FLASH_VIEW + c.at)} has length ${c.d0 === null ? 'unknown' : h8(c.d0)}`);
    if (dst !== base + file) throw new Error(`headCopies: the copy at ${h8(FLASH_VIEW + c.at)} moves block offset ${h8(file)} to ${h8(dst)}, not in place (${h8(base + file)})`);
    return { at: FLASH_VIEW + c.at, to: FLASH_VIEW + c.to, dst, len: c.d0 };
  });
  return { flash: FLASH_VIEW + BASE_PAGE_OFFSET, copies, out: [], ends: unloaded() };
}

// The entry of the function that holds offset `at`: the lowest called offset within `span` bytes before it that
// follows a ret or retf and from which the instructions run to it with no return between; undefined where none.
export function entryOf(img, at, span) {
  const called = new Set(callsWhere(img, (t) => t < at && t >= at - span && isRet(img, t - 3)).map((c) => c.to));
  return [...called].sort((x, y) => x - y).find((e) => runsTo(img, e, at));
}
// Whether the instructions from offset `from` run to offset `to` with no ret or retf between (calls stepped over).
export function runsTo(img, from, to) {
  let p = from;
  while (p < to && !isRet(img, p)) p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
  return p === to;
}

// CPU 0's init task (fact 'rtos.init_task', and through bin/port.mjs the place of E143's INIT_TASK_E143 0x5002cca5,
// src/lab/kernel.mjs INIT_TASK_ENTRY, the task LabTask.start ends), read at the port's place of E143's CPU 0 kcb
// 0x6004381c: kcb+124 points to its static task table, 28-byte rows {id, atr, exinf, task, pri, stksz, stk} that end
// at a row of id 0, and kcb+128 past that row (docs/om1-cores-spec.md section 2; kernel spec kcb+124). The init task
// BOOT_CPU0 is task id 1 (atr 2, priority 1, stack 0x800), its entry the row's task, a run-time address (E143 row 6 at
// 0x600390e0 of the table 0x60039038, 159 rows; E144 row 1 at 0x60038b78 of 0x60038b5c, 157 rows, its hand override's
// place before the rule, D). One row of id 1 on each of the 18 expanded images, row 6 on the E143 family and row 1 on
// the others, each with E143's atr, priority and stack size and its entry after a retf (X, a read of each at the
// port's place of the kcb). Returns the entry (disassembly notation); throws for a table without its row of id 0
// before kcb+128, or without exactly one row of id 1.
const TASK_ROW = 28;
// CPU 0's static task table at the kcb, as {id, entry (disassembly notation)} rows up to the row of id 0; throws where
// that row does not come before kcb+128.
export function taskRows(img, kcb, rule) {
  const { base } = imageBase(img), word = (a) => u32(img, a - base), table = word(kcb + 124), end = word(kcb + 128), rows = [];
  let p = table;
  for (; p < end && word(p) !== 0; p += TASK_ROW) rows.push({ id: word(p), entry: (word(p + 12) - base + 0x50000000) >>> 0 });
  if (p >= end) throw new Error(`${rule}: CPU 0's static task table ${h8(table)} (kcb ${h8(kcb)}) has no row of id 0 before kcb+128`);
  return rows;
}
// whether the instructions from offset `from` end exactly at offset `to`
export const wholeTo = (img, from, to) => { let p = from; while (p < to) p += insnLength(img[p], img[p + 1]); return p === to; };
// The entry of the one static task (taskRows) whose instructions run from its entry, with no return between, to one
// of the sites (image offsets) within span bytes; throws unless exactly one.
export function taskRunningTo(img, kcb, sites, span, rule, what) {
  const found = taskRows(img, kcb, rule).filter(({ entry }) => {
    const e = entry - 0x50000000;
    return sites.some((at) => at > e && at - e <= span && runsTo(img, e, at));
  });
  if (found.length !== 1) throw new Error(`${rule}: ${found.length} static tasks (${found.map((r) => h8(r.entry)).join(', ')}) run to ${what} (${sites.map((at) => h8(0x50000000 + at)).join(', ')}), want one`);
  return found[0].entry;
}

export const LATER_SPAN = 0x100, EVENT9 = [0x80, 0x09, 0x42, 0x18];
// `asl k,Dn` or `udfu01 k,Dn` at p: the factor it multiplies Dn by and its length, or null
export const dialScale = (img, p) => (img[p] === 0xf8 && (img[p + 1] & 0xfc) === 0xc0 ? { by: 1 << img[p + 2], len: 3 }
  : img[p] === 0xf9 && (img[p + 1] & 0xfc) === 0x14 ? { by: img[p + 2], len: 3 } : null);
// Where the exposure plan keeps Tv, Sv and Av (fact 'ae_plan', src/lab/camapp.mjs PLAN, S-EXPOSE's read of its result;
// docs/hle-gaps/4.4.md 4.4.10, 4.4.11): the plan's publish sets the property of each from its field, `movhu (n,a2),Dn`
// or `mov n,An; add a2,An; [mov An,(m,sp);] movhu (An),d0`, then `mov (W),a0; exth d0; mov d0,a1; mov ID,d0` (Sv's
// 0xc55a and Av's 0xa03a), and Tv's 0xa02a from the field where a test before it takes it, `beq; movhu (n,a2),Dn; exth
// Dn; mov Dn,a1` (D: E143 0x505989bb, 0x505989f2, 0x50598a30; E118 0x505bb826, 0x505bb85f, 0x505bb893). One publish on
// each of the 19 bodies (X, a byte scan): +6, +10 and +14 on E143 and most; +2, +6 and +10 on E118, E122 and E120; +4,
// +8 and +12 on E145, E129 and E132. The BV they were planned for is published just before Tv (0xa07a): from +2 where
// Tv is at +6, from +0, `movhu (a2),d0`, on the other six (D: E143 0x5059898a, E118 0x505bb7f3, E145 0x50404402).
// Returns {bv, tv, sv, av}; throws where one publish is not found.
const PLAN_IDS = { bv: 0xa07a, tv: 0xa02a, sv: 0xc55a, av: 0xa03a }, PLAN_SPAN = 0xe0, PLAN_TV_SPAN = 12;
export const aePlan = (img) => planPublish(img).fields;
// (the publish: {at: the offset of its Av's id load, fields: aePlan's answer})
function planPublish(img) {
  const load = (id) => [0xfc, 0xcc, id & 0xff, id >> 8, 0, 0];
  const last = (id, from, to) => { for (let p = to; p >= from; p--) if (bytesAt(img, p, load(id))) return p; return null; };
  // the field Sv's or Av's property value is loaded from, id's load at p
  const field = (p) => {
    let q = p - 9;                                                               // mov (W),a0; exth d0; mov d0,a1
    if (!bytesAt(img, q, [0xfc, 0xa0, null, null, null, null, 0x18, 0xf1, 0xe1])) return null;
    if (bytesAt(img, q - 3, [0xf8, 0x62])) return img[q - 1];
    const n = img[q - 1] & 3;                                                      // movhu (An),d0
    if (img[q - 2] !== 0xf0 || img[q - 1] !== (0x60 | n)) return null;
    q -= 2;
    if (img[q - 2] === (0x43 | n << 2)) q -= 2;                                      // mov An,(m,sp)
    return bytesAt(img, q - 4, [0x90 | n << 2 | n, null, 0xf1, 0x78 | n]) ? img[q - 3] : null;
  };
  const found = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, load(PLAN_IDS.av))) continue;
    const av = field(o), t = av === null ? null : last(PLAN_IDS.tv, o - PLAN_SPAN, o), s = t === null ? null : last(PLAN_IDS.sv, t, o);
    if (s === null || field(s) === null) continue;
    let tv = null;
    for (let p = t - PLAN_TV_SPAN; p < t && tv === null; p++) if (bytesAt(img, p, [0xc8, 0x05, 0xf8]) && (img[p + 3] & 0xf3) === 0x62) tv = img[p + 4];
    const b = last(PLAN_IDS.bv, t - PLAN_SPAN, t), bv = b === null ? null : bytesAt(img, b - 11, [0xf0, 0x62, 0xfc]) ? 0 : field(b);
    if (tv !== null && bv !== null) found.push({ at: o, fields: { bv, tv, sv: field(s), av } });
  }
  if (found.length !== 1) throw new Error(`aePlan: ${found.length} publishes of the exposure plan, want one`);
  return found[0];
}

// Where the exposure calculation of the row form's bodies keeps its plan (fact 'ae' plan, aeRows; through bin/port.mjs
// the place of E143's AE_PLAN_E143, how 'plan-commit'; src/lab/camapp.mjs AE_PLAN, S-EXPOSE; docs/model-survey.md
// finding 175). E143's AE library copies the plan to the first region its init clears (0x62a919dc: the clear at
// 0x50560b2a, the copy at 0x50561089), and S-EXPOSE reads it there. The init of E145, E129 and E132 clears no region
// (aeRegions), and their maps' answers for that word are named by no instruction (E145 0x61d319fa: X, a byte scan).
// Their calculation makes the plan on its stack, publishes it from there (aePlan's publish, called with a0 = sp + n)
// and ends with its copy to a static block: `mov sp,a1; add n,a1; mov W,a0; mov -19,d1; setlb; mov (a1),d0; inc4 a1;
// mov d0,(a0); inc4 a0; inc d1; lne; add m,sp; ret`, 76 bytes (D: E145 0x5040398a, W 0x61d3aa34, after the publish's
// call at 0x50403949; E129 0x503d9aed, W 0x6267a520; E132 0x503de0f8, W 0x6267e920). The other bodies but E143, E146
// and E147 end theirs with the same copy to a block of their own (X, a byte scan), which nothing here reads. Returns
// W; throws where the image does not hold one such copy, or where no call within PLAN_COMMIT_SPAN bytes before it
// goes to the publish.
const PLAN_COMMIT = [0x3d, 0xfa, 0xd1, null, null, 0xfc, 0xdc, null, null, null, null, 0x85, null, 0xdb, 0x71, 0x51, 0x60, 0x50, 0x44, 0xd9, 0xfa, 0xfe, null, null, 0xdf];
const PLAN_COMMIT_SPAN = 0x100, PLAN_COMMIT_WORD = 7, PUBLISH_SPAN = 0x200;
export function aePlanCommit(img) {
  const at = oneAt(img, PLAN_COMMIT, 'aePlanCommit', 'copies of the exposure plan'), pub = planPublish(img).at;
  if (at === null) throw new Error('aePlanCommit: 0 copies of the exposure plan, want one');
  let called = false;
  for (let p = at - PLAN_COMMIT_SPAN; p < at && !called; p++) { const c = callAt(img, p); called = c !== null && c.to <= pub && pub - c.to < PUBLISH_SPAN; }
  if (!called) throw new Error(`aePlanCommit: no call of the plan's publish within ${PLAN_COMMIT_SPAN} bytes before the copy at ${h8(0x50000000 + at)}`);
  return u32(img, at + PLAN_COMMIT_WORD);
}

// The card slots' detect states (fact 'card.detect', src/lab/camapp.mjs S-CARD): the file layer's drive status (E143
// 0x508a8327) sets its card-present bit 0x80 where `call T; exthu d0; cmp 0,d0; beq; or 128,d2` (1c a0 00 c8 05 f8 e6
// 80, E143 at 0x508a83bb) finds the drive's state 2 or 3: T (E143 0x5087bc22) is `mov d0,d1; exthu d1; cmp N,d1; bge`,
// then the drive's halfword in the table T loads, `mov imm32,a0` (fc dc), `movhu (d0,a0),d0; cmp 2,d0; beq; cmp
// 3,d0` (D). The driver's init writes 1 to every drive (E143 0x5087bc5e) and its insertion handler 2 where it finds 1
// (0x5087bd4c), the card's init then 3 (0x5087be64, D); which event runs the handler is not read. On E143, E146, E139,
// E134 and E125 N is 2, on the other 13 images 1, the bodies with two card slots and with one (D; the number of slots
// is the bodies', not read from the firmware). The GUI's shooting-screen count asks for a slot's count only where the
// media control reports the slot present (E143's updater 0x511ff915 through 0x5120054d, getMediaStateInfo +4, which
// is the status bit 0x80, D), so with every drive at 1 the E143 and E144 families showed no count or an orange 0 (X).
// Exactly one such test on each of the 18 expanded images, T of the same form on all (X, a byte scan). Returns {table
// (the run-time address of drive 0's halfword), drives (N)}; throws unless one.
export const DETECT_TEST = [0x1c, 0xa0, 0x00, 0xc8, 0x05, 0xf8, 0xe6, 0x80];
// The second card slot (fact 'card.slots', src/lab/storage.mjs S-SDDETECT and S-SDCARD's ports, src/lab/camapp.mjs
// S-CARD's save slot; docs/hle-gaps/4.8.md 4.8.12). D, E143's addresses:
// - detect: the SD driver's card detect of a port (0x508b0221: `mov d0,d2; mov 0x1301,d0; movhu d0,(4,sp); exthu d2;
//   mov d2,d0; mov sp,a0; inc4 a0; call H`), which the drive status (0x508a8327: 1, no card, where it is not 0), the
//   sdmem request's card check (0x508b3acf) and logsec's init (0x508ac195) call. Its helper H (0x508b0859) reads a GIO
//   pin by the port, `cmp 0,d0; beq; cmp 1,d0; beq; ..; mov G0,d0; ..; mov G1,d0; call R`, stores 0 where the pin
//   reads 0 and 1 otherwise, and always returns 1, so the function's answer is that word (0: a card in the slot) and
//   the UI_IN levels it reads where H returns 0 (`mov 0x1506,d0; call L` at +0x1f, `mov 0x1518,d0; call L` at +0x2f:
//   0 a card in the slot too, the fact's switches) are never asked. G0 and G1 are 0x0200000f and 0x02000010: the GIO
//   read R (0x5000297f) maps the code (0x500029ad: class 2's row of the map table 0x6034db0c has no board table, so
//   the code is the pin) and calls its class's reader from the table 0x60118f30, class 2's 0x50052e28: `exthu d0;
//   asl2 d0; mov MT,a0; mov (d0,a0),d0; call P` with the pin's mask of the table MT (0x601190c4: 1 << pin) to P
//   (0x5005605b), which tests the mask's byte in the word of that index of the body IO expander's input shadow
//   (0xa32c5310, three words: `extbu d0; asl2 d0; mov SH,a0; mov (d0,a0),d0; asl 3,d1; lsr d1,d2; and d0,d2`). The
//   expander's driver fills the shadow from the chip's three input ports (0x50056e2e, called by its init 0x50055e10
//   and its task's refresh 0x50056514). pins: for each port, the shadow word's address and the bit
// - port: the offset of the port index in a command of the SD command layer (storage.command, 0x508ad03c: `mov
//   P,d2; add a3,d2; mov d2,a0; movhu (a0),d0`, its index of the ports' busy words)
// - record: the settings the HLS record controller picks a still's card by (CmpSts_RecordController 0x50c73f16:
//   `mov a0,(8,sp); mov MODE,d0; call G; mov d0,d3; mov SLOT,d0; call G; movhu d0,(12,sp)`): mode 1129 (0 and 1:
//   the card of slot, 1 + its value; 2 to 5: both cards where both are usable) and slot 1130
// The other bodies with two slots (card.detect drives 2: E139, E134, E125; docs/hle-gaps/4.8.md 4.8.17) detect by UI_IN's
// level alone, in one of two forms (D):
// - E139: the detect of E143's form (0x5066466d) whose helper is `clr d0; retf` (0x50664a3d), so the UI_IN path is
//   always taken: port 0 answers 0 where the level of 0x1506 (+0x1f) is 0, port 1 where that of 0x1518 (+0x2f) is,
//   else the word's 0x1301 (the level getter 0x5011091b, the media fact's switch_level)
// - E134 and E125: a detect of its own (E134 0x50678449, E125 0x50622561; the drive status's call), `exthu d0; cmp
//   2,d0; beq; cmp 0,d0; beq; cmp 1,d0; beq; bra; mov 0x1506,d0; call L; cmp 0,d0; bne; bra; mov 0x1518,d0; call L;
//   cmp 0,d0; bne; clr d0; bra; mov 0x1301,d0; ret`: 0 for port 2 and for a slot whose level is 0, else 0x1301
// pins is then null (no expander pin: the level is UI_IN's image's, S-KEYBITS). Their record controller has no
// counterpart of E143's form (X: the scan finds none on the three); record is then the settings the remaining-shots
// query (fact card.shots_query) reads, in E143's query's order: the save mode, the auto switch, the save slot (E143
// 0x50419164: 1129, 1134, 1130, the controller's own; E139 1129, 1134, 1130; E134 1130, 1135, 1131; E125 1137, 1142,
// 1138; the firmware's own name table, src/fw/setnames.mjs, names E139's and E134's MODE_PICTURE_RECORD_MEDIA and
// _SLOT so, X; E125's table is not read). Single-slot bodies hold the same detect forms (E144, E148, E142, E140 E139's;
// E137, E129, E132 E134's, X): drives below 2 give none.
// Returns undefined where the card driver's detect table has fewer than two drives, or the image has no helper of
// H's form and no UI_IN form; throws where it has one and a later form differs.
export const N4 = [null, null, null, null];
export const SLOT_HELPER = [0x92, 0x1c, 0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x01, 0xc8, 0x0c, 0xca, 0x19, 0xfc, 0xcc, ...N4, 0xca, 0x08, 0xfc, 0xcc, ...N4,
  0xdd, ...N4, 0x00, 0x04, 0xca, 0x04, 0x80, 0x01, 0xa0, 0x00, 0xc8, 0x06, 0x80, 0x01, 0xca, 0x03, 0x00, 0xf0, 0x72, 0x80, 0x01, 0xdf, 0x20, 0x08];
export const SLOT_DETECT = [0x82, 0x2c, 0x01, 0x13, 0xf8, 0x93, 0x04, 0x1e, 0x88, 0x3c, 0x50];
export const SLOT_GIO_READ = [0xcd, null, null, 0xf0, 0x1c, 0xfa, 0xc8, 0xff, 0x00, 0xc9, 0x0a, 0xfc, 0xcc, 0xff, 0xff, 0x00, 0x00, 0xca, 0x1a, 0x81, 0xf8,
  0xc5, 0x18, 0xf8, 0xe1, 0x0f, 0x15, 0x55, 0xfc, 0xdc, ...N4, 0xf3, 0x84, 0xfa, 0xe0, 0xff, 0xff, 0x1c, 0xf0, 0xf0];
export const SLOT_GIO_MAP = [0xf9, 0x15, 0x0c, 0xf1, 0xe7, 0xfc, 0xd3], SLOT_GIO_MAP_SPAN = 0x30;
export const SLOT_PIN_READ = [0xf8, 0xfe, 0xfc, 0x1c, 0x54, 0xfc, 0xdc, ...N4, 0xf3, 0x00, 0xcd, null, null, 0x80, 0x14, 0xdf, 0x00, 0x04];
export const SLOT_SHADOW = [0x14, 0x54, 0xfc, 0xdc, ...N4, 0xf3, 0x00, 0xf8, 0xc1, 0x03, 0xf2, 0xa6, 0xf2, 0x02], SLOT_SHADOW_SPAN = 0x50;
export const SLOT_PORT = [0x93, 0xbf, 0x00, 0xc9, 0x05, 0xdf, 0xf0, 0x14, 0x8a, null, 0xf1, 0x5e, 0xf1, 0xe8, 0xf0, 0x60];
export const SLOT_RECORD = [0x43, 0x08, 0x2c, null, null, 0xdd, ...N4, 0x00, 0x04, 0x83, 0x2c, null, null, 0xdd, ...N4, 0x00, 0x04, 0xf8, 0x93, 0x0c];
// E139's helper (`clr d0; retf`), E134's and E125's detect (the switch codes at +0x10 and +0x20, L's calls after them)
export const SLOT_HELPER_NONE = [0x00, 0xde, 0x00, 0x00];
export const SLOT_LEVEL = [0x1c, 0xa0, 0x02, 0xc8, null, 0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x01, 0xc8, 0x14, 0xca, null, 0x2c, null, null, 0xdd, ...N4,
  0xf0, 0x18, 0xa0, 0x00, 0xc9, null, 0xca, null, 0x2c, null, null, 0xdd, ...N4, 0xf0, 0x18, 0xa0, 0x00, 0xc9, null, 0x00, 0xca,
  null, 0x2c, 0x01, 0x13];
// The boot's section loader, which the lab does not run (fact 'sections', src/fw/sections.mjs bootLoads, src/lab/menu.mjs
// S-SECLOADED, the loaded-ranges mode; docs/om1-cores-spec.md 3.6, docs/hle-gaps/4.6.md 4.6.3). CPU 2's USTART_L2 copies
// the main block's sections from flash to DRAM one by one, load_section(n) for n = 1..count (E143 0x50024e6b, E147
// 0x50024eb5, D):
//   mov d0,a3; mov -1,d3; add d0,d3; call END,[],0; mov d0,d2; mov d3,d0; extbu d0; mul 12,d0; mov d0,a2;
//   add TABLE,a2 ... call flash driver (d0 = end - dest, d1 = 0x10200, a0 = dest, a1 = (4,a2)) ...
//   extbu d3; mov 1,d0; asl d3,d0; mov (COPIED),d1; or d1,d0; mov d0,(COPIED)
// - TABLE: count rows of {dest, flash source, flag} (12 bytes), the sections in order (E143 0x60029b1c, E147 0x60029b28);
// - END(n), the section's end: a switch `clr d1; cmp 1,d0; blt; cmp count,d0; bgt; add -1,d0; asl2 d0; mov JT,a0;
//   mov (d0,a0),a0; jmp (a0)` whose case n is `mov imm32,d0` (E143 0x50024e02, E147 0x50024e4c): the end is that
//   immediate, the only place the build keeps it (the word a patch raises to grow a section: E147's section 6 at
//   0x60045e9c, caduceus-om3's v0.29 and its camera probes GX1..GX4, their report);
// - COPIED, the "copied" mask: bit n - 1 ORed in after section n's copy; load_section's read-modify-write is the only
//   instruction that names the word (E143 0xa32df1f8, E146 0xa32df2d0, E147 0xa32de590; X: a byte scan of each block
//   for the word and its other view). The per-section init ORs the same bits into the stages' ready word (fact
//   boot.stage, S-BOOTSTAGE), which has readers.
// The E-family bodies whose reset head copies with the flash-copy routine (src/fw/board.mjs reset_head 'flash-copy')
// hold the same loader in another register allocation, `mov d0,(4,sp); mov d0,d3; add -1,d3; call END,[],0; mov d0,d2;
// mov d3,d0; extbu d0; mul 12,d0; mov d0,a3; add TABLE,a3` and the same mask store (E142 0x500257c7, its END
// 0x50025766 with 9 cases, TABLE 0x60027068, COPIED 0xa272e420, the stages' ready word 0xa272e41c just before it; two
// tasks call it, USTART_L1 for sections 1 and 7 (0x50024f0d, 0x50024f46) and USTART_L2 for 2 to 6, 8 and 9
// (0x50024fe7..0x500251b0), and wait for each other's flags in 0xa272e3e8, so the copies come in the order 1 to 9: 7
// only after 6's flag (0x50024f27, set at 0x50025151), 8 only after 7's (0x5002516d, set at 0x50024f51); the
// per-section step 0x5002584c(n) waits for bit n - 1 of COPIED (0x50025854), runs the section's work and ORs bit n - 1
// into the stages' ready word (0x50025921), called by the start tasks, sectionOrder below; COPIED is named by those
// two functions alone, X: a byte scan; D). Their END lacks
// the leading `clr d1` on E130 and E133 (0x50022879, 0x500229bf: a case out of range returns d0 as it came, D), the
// switch's only other form. X, a byte scan of the 18 expanded images: E125, E130, E133, E137, E140 and E142 hold this
// form, E143, E146 and E147 the first. Their reset head's copies are headCopies' second form (since 2026-12-23; head
// was null there before), so what the boot loads (bootLoads, the loaded-ranges mode) is read for both; the order their
// start tasks go through the sections in is sectionOrder's.
// Three more forms since 2026-12-24, all with the flash-copy head, one loader on each body (X, the byte scan; D):
// - E139 0x500255b7, E144 0x5002533c and E148 0x500253f8 compare the section with 6 and 7 first and take those two on
//   another way (E139 0x500255c4..ef): expand(dest, source) 0x5003a218 copies the source's first 2048 bytes to dest,
//   reads the packed size at +16 of them (the olycompress head, src/fw/expand.mjs), copies the packed part to a work
//   buffer and gives the decompressor's registers source + 32, dest, the packed size and the raw size at +20
//   (0x8ff00b80..8c, 0x5003a30b..a325). END is not called there: the loaded end is dest + the raw size, whatever the end
//   word holds (E139 section 6: END 0x60c62000, loaded to 0x60c6c000). packed lists the two sections, and only here;
// - E134 0x50022605 returns at once where bit n - 1 of a third word (0xa28bd8fc) is set, and ORs COPIED from a kept
//   mask. That word is a second loader's, 0x5002269d, called for section 6 alone (0x50022751), which copies the same
//   row up to the same END through another routine and sets the same COPIED bit (0x5002273e);
// - E145 0x500221b1, E129 0x50022ec0 and E132 0x50022f7c write a trace code first, then go as the flash-copy form.
// COPIED is named by these loaders and by the per-section step's wait alone (E139 0x50025677, E144 0x500253fc, E148
// 0x500254b8, E134 0x50022763, E145 0x5002224e, E129 0x50022f59, E132 0x50023015; X, a scan for the word in both views).
// The E118 family (E118, E120, E122) holds no end switch and no stage test, so no form and no fact.
// Returns {loader, switch (disassembly notation), table, copied, ends: [the run-time address of each case's immediate,
// section 1 first], head: [the call sites of the reset head's copies into the block, headCopies]}, with packed: [the
// sections expanded, not copied] on the bodies whose loader has them, or null where the build holds no such loader;
// throws for two, or for a switch or case of another form.
const SECTION_LOAD = [0xf1, 0xe3, 0x8f, 0xff, 0xe3, 0xcd, null, null, 0x00, 0x00, 0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe2, 0xfc, 0xd2];
const SECTION_LOAD_FC = [0x42, 0x04, 0x83, 0x2b, 0xff, 0xcd, null, null, 0x00, 0x00, 0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3];
const _ = null, CALL_D = [0xdd, _, _, _, _, 0x80, 0x04];      // call d32,[d2],4 (the address mapper)
const SECTION_LOAD_PACKED = [0x42, 0x04, 0x83, 0x2b, 0xff, 0xa0, _, 0xc8, 0x06, 0xa0, _, 0xc9, 0x2f, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3, _, _, _, _,
  0x73, ...CALL_D, 0xf1, 0xe2, 0xf8, 0x03, 0x04, ...CALL_D, 0xf1, 0xe1, 0x98, 0xdd, _, _, _, _, 0xf0, 0x24, 0xca, _,
  0xcd, _, _, 0x00, 0x00, 0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3, _, _, _, _, 0x73];
const SECTION_LOAD_ONCE = [0x42, 0x04, 0x82, 0x2a, 0xff, 0x88, 0x14, 0x8f, 0x01, 0xf2, 0x93, 0x4e, 0x08, 0xfc, 0xa4, _, _, _, _, 0xf2, 0x0c, 0xc8, 0x05, 0xdf, 0xf0, 0x1c, 0x58, 0x04,
  0xcd, _, _, 0x00, 0x00, 0x83, 0x16, 0xf9, 0x16, 0x0c, 0xf1, 0xeb, 0xfc, 0xd3, _, _, _, _, 0xf8, 0x03, 0x08];
const SECTION_LOAD_TRACED = [0x42, 0x04, 0x83, 0x2b, 0xff, 0x2c, 0x8d, 0x00, 0xdd, _, _, _, _, 0x80, _, 0x58, 0x04,
  0xcd, _, _, 0x00, 0x00, 0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3, _, _, _, _, 0xf8, 0x03, 0x08];
// the loader's forms: {pat, call, table: the offsets of the call of END and of the table's address, packed: those of
// the section numbers its expanding branch compares with, and the table's address there}
const SECTION_FORMS = [
  { what: "E143's form", pat: SECTION_LOAD, call: 5, table: 20 },
  { what: 'the flash-copy family\'s form', pat: SECTION_LOAD_FC, call: 5, table: 20 },
  { what: "E139's form", pat: SECTION_LOAD_PACKED, call: 58, table: 73, packed: [6, 10], packedTable: 22 },
  { what: "E134's form", pat: SECTION_LOAD_ONCE, call: 28, table: 42 },
  { what: "E145's form", pat: SECTION_LOAD_TRACED, call: 17, table: 32 },
];
const SECTION_MASK_KEPT = [0xfc, 0xa4, _, _, _, _, 0x59, 0x08, 0xf2, 0x14, 0xfc, 0x81];   // mov (W),d0; mov (8,sp),d1; or d1,d0; mov d0,(W) (E134)
const SECTION_MASK = [0x17, 0x80, 0x01, 0xf2, 0x9c, 0xfc, 0xa5, null, null, null, null, 0xf2, 0x14, 0xfc, 0x81];
const SECTION_SWITCH_BARE = SECTION_SWITCH.slice(1);    // the same without the leading clr d1 (E130, E133)
const SECTION_SPAN = 0xc0;     // load_section's mask store after its head (E143 0x50024e6b -> 0x50024ec9, E139 0x500255b7 -> 0x50025659, D)
export function sectionLoader(img) {
  const held = SECTION_FORMS.map((form) => ({ form, at: oneAt(img, form.pat, 'sectionLoader', `section loads (${form.what})`) })).filter((x) => x.at !== null);
  if (held.length > 1) throw new Error(`sectionLoader: section loads of ${held.length} forms, at ${held.map((x) => h8(0x50000000 + x.at)).join(' and ')}`);
  if (!held.length) return null;
  const [{ form, at }] = held;
  const { base } = imageBase(img);
  let mask = null;
  for (let q = at; q < at + SECTION_SPAN && mask === null; q++) {
    if (bytesAt(img, q, SECTION_MASK) && u32(img, q + 7) === u32(img, q + 15)) mask = u32(img, q + 7);
    else if (bytesAt(img, q, SECTION_MASK_KEPT) && u32(img, q + 2) === u32(img, q + 12)) mask = u32(img, q + 2);
  }
  if (mask === null) throw new Error(`sectionLoader: no 'mov (W),Dn; or d1,d0; mov d0,(W)' within 0x${SECTION_SPAN.toString(16)} bytes of load_section ${h8(0x50000000 + at)}`);
  const sw = callAt(img, at + form.call).to, table = u32(img, at + form.table);
  const ends = sectionEnds(img, base, 0x50000000 + sw, 'sectionLoader');
  const packed = form.packed?.map((o) => img[at + o]);
  if (packed && (u32(img, at + form.packedTable) !== table || packed.some((n) => n < 1 || n > ends.length))) throw new Error(`sectionLoader: the expanding branch of ${h8(0x50000000 + at)} reads ${h8(u32(img, at + form.packedTable))} for sections ${packed}, the copying one ${h8(table)} of ${ends.length}`);
  const head = headCopies(img).copies.map((c) => c.at);
  return { loader: 0x50000000 + at, switch: 0x50000000 + sw, table, copied: mask, ends, head, ...(packed ? { packed } : {}) };
}
// The run-time addresses of the end switch's case immediates (sectionLoader) at sw (disassembly notation), read from img
// (run-time base `base`); also src/fw/sections.mjs's check of an image in use. Throws for another form.
export function sectionEnds(img, base, sw, rule) {
  const s = sw - 0x50000000, bare = bytesAt(img, s, SECTION_SWITCH_BARE), o = bare ? s - 1 : s;   // o: the offsets below as with clr d1
  if (!bare && !bytesAt(img, s, SECTION_SWITCH)) throw new Error(`${rule}: the section end switch at ${h8(sw)} is not '[clr d1;] cmp 1,d0; blt; cmp N,d0; bgt; add -1,d0; asl2 d0; mov JT,a0; mov (d0,a0),a0; jmp (a0)'`);
  const count = img[o + 6], jt = u32(img, o + 14) - base, ends = [];
  for (let n = 1; n <= count; n++) {
    const c = u32(img, jt + 4 * (n - 1)) - base;
    if (!(c >= 0 && c + 6 <= img.length) || img[c] !== 0xfc || img[c + 1] !== 0xcc) throw new Error(`${rule}: the end switch ${h8(sw)}'s case ${n} at ${h8(base + c)} is not 'mov imm32,d0'`);
    ends.push(base + c + 2);
  }
  return ends;
}
// The register immediates a straight run of code leaves at offset `to` (from `from`): {d0..d3, a0..a3}, a value or
// null. Tracked: mov imm32 / imm16 / imm8 to Dn or An, clr Dn, mov Rm,Rn within Dn or An, and the compares and
// branches, which change no register; any other instruction forgets every register, so a value is only one the run
// loads and keeps in plain sight (the storage rule's NAND access calls).
function immediatesAt(img, from, to) {
  const s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const R = { d0: null, d1: null, d2: null, d3: null, a0: null, a1: null, a2: null, a3: null };
  const D = ['d0', 'd1', 'd2', 'd3'], An = ['a0', 'a1', 'a2', 'a3'];
  for (let p = from; p < to;) {
    const op = img[p], o2 = img[p + 1], len = callAt(img, p)?.len ?? insnLength(op, o2);
    if (op === 0xfc && (o2 & 0xfc) === 0xcc) R[D[o2 & 3]] = u32(img, p + 2);                                  // mov imm32,Dn
    else if (op === 0xfc && (o2 & 0xfc) === 0xdc) R[An[o2 & 3]] = u32(img, p + 2);                             // mov imm32,An
    else if (op >= 0x2c && op <= 0x2f) R[D[op & 3]] = s16(p + 1) >>> 0;                                       // mov imm16,Dn
    else if (op >= 0x24 && op <= 0x27) R[An[op & 3]] = img[p + 1] | img[p + 2] << 8;                           // mov imm16,An
    else if (op >= 0x80 && op <= 0x9f && (op >> 2 & 3) === (op & 3)) R[(op < 0x90 ? D : An)[op & 3]] = (o2 << 24 >> 24) >>> 0;   // mov imm8
    else if (op >= 0x80 && op <= 0x9f) { const r = op < 0x90 ? D : An; R[r[op & 3]] = R[r[op >> 2 & 3]]; }   // mov Rm,Rn
    else if (op <= 0x0c && (op & 3) === 0) R[D[op >> 2]] = 0;                                                  // clr Dn
    else if (!((op >= 0xa0 && op <= 0xbf) || (op >= 0xc0 && op <= 0xca))) for (const k of Object.keys(R)) R[k] = null;   // cmp, branches: none
    p += len;
  }
  return R;
}
// The offset of the one hit of pat in img[from, to) (null bytes match any), or null for none; throws for two or more.
export function oneAt(img, pat, rule, what, from = 0, to = img.length) {
  const at = [];
  for (let o = img.indexOf(pat[0], from); o >= 0 && o + pat.length <= to; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
  if (at.length > 1) throw new Error(`${rule}: ${at.length} ${what} (${at.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return at.length ? at[0] : null;
}
export const le32 = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24];

// The card's file system (fact 'storage', src/lab/storage.mjs; docs/hle-gaps/4.8.md 4.8.2): the seams the lab runs it at,
// in a library the bodies share instruction for instruction but for addresses, registers' allocation and a few
// immediate forms (X: every pattern below on each expanded image). D unless tagged, from E143's code:
// - FILECLBK, the file module's task, opens its loop with `clr d0; mov d0,(busy); movhu (Q),d0; mov a2,a0; exth d0;
//   mov 16,d1` (E143 0x5088fd0b; the receive of its queue, whose id is the halfword Q of the static queue-id table),
//   one per image; its entry is the `movm [a2],(sp); add -20,sp` (cf 20 f8 fe ec) within FCB_HEAD bytes before it
//   (E143 0x5088fcfc; on nine images a `mov 1,d0; movbu d0,(abs32)` follows it, not on E134, E125, E133, E130, E129,
//   E132 and the E118 family, X), and the file system's bring-up ends right before that entry with `clr d0; mov
//   d0,(busy); ret [],4` (E143 0x5088fcf2). The bring-up (init) opens with the queue's creation, `movhu (Q),d0; mov
//   imm32,a0; exth d0; mov 16,d1; mov 10,a1` (E143 0x5088fc8d, the boot task's call), within FS_INIT bytes before its
//   end. fileclbk {entry, queue (the id: 0x1f on the E143 family, E145, E129 and E132, 0x22 on the others, X), busy
//   (the word that holds the message FILECLBK handles), reply (the reply to the message's sender, `mov (a0),d1; cmp
//   0,d1; beq` with the status in d0, which the loop calls after its dispatch, `mov a2,a0; exthu d0; call`, within
//   FCB_REPLY bytes: E143 0x508900c4 from 0x5088fd6b, E122 0x50577e41 from 0x50577a79)}
// - fat_error: where dosfat leaves its error for the requester, the request block's +48 (`movhu Dm,(48,An)` before the
//   error return's `mov imm32,a0; ... mov imm16,d1`, three places on each of 15 images, E143 0x508813e4, 0x5088163f,
//   0x50881736, X), or null where it does not (the E118 family: E122's dosfat ends 0x5056958e without it, D), where
//   only FILECLBK's reply carries it
// - tasks: the tasks the bring-up's callees start, each callee ending `movhu (W),d0; exth d0; call OlyTaSt; clr d0;
//   ret` (E143 0x50894d42 FILEFGND's id word 0x60042d42, 0x5087cd68 DCFPROC_SUB's 0x60042d2a; a third, 0x44..0x47, on
//   E125, E133, E130, E129, E132 and the E118 family, X), all through one OlyTaSt: their id words (run-time addresses;
//   the static queue and task ids are data of the image)
// - nand: the file layer's NAND area read (E143 0x5088d075) opens `movbu (flag),d1; mov d0,d2; cmp 0,d1; bne` and
//   calls the NAND access with a1 the area, d0 its size and d1 the read operation, then sets the flag (`exthu d0; cmp
//   0,d0; bne; mov 1,d0; movbu d0,(flag)`); its writer is the next function, which adds the area to its offset (`add
//   imm32,d2`) and calls the same access with its write operation in d1. access, area [address, size], read, write:
//   E143 0x500022c2, [0x41a00000, 0x80000], 0x10200, 0x10100; the E144 family's flash access 0x5003b76c (E144),
//   [0x406a0000, 0x60000], 0x102, 0 (D; the others X: 384 or 256 KiB, read 0x102 or 0x103, write 0). The immediates
//   by a straight-line walk (immediatesAt): E143's `mov imm32` forms, E144's `mov imm16,d1` and `clr d1`
//   (0x50682537 `mov 258,d1`, 0x50682572 `clr d1`). The E118 family has no such read: its file layer keeps a record in
//   flash, which the drive status reads (E122 0x5056482c from 0x50562cf8): `call G; mov M,a0; mov AREA,a1; add
//   511,d0; and -512,d0; mov 259,d1; call ACCESS`, G returning the record's size (0x50579b21 `mov 47480,d0`), then the
//   record after it, 1024 bytes at the rounded size (`add AREA,d1; mov d1,a1; mov 1024,d0; mov 259,d1`, 0x5056492e,
//   0x50564e61, which checks it for "OLYM") and the write `mov AREA,a1; clr d1` (0x50564d94); its area is the two
//   records (nandRecord: E122 0x500510c1, [0x402a0000, 0xbe00], 0x103, 0; E118 and E120 at 0x40280000, X)
// - command: the SD command layer, `mov a0,aN; cmp 0,aN; bne; ret`, then its busy test, whose completion is `mov
//   (8,aN),a1; mov 0x1403,d0; movhu d0,(S,aN)` and `calls (a1)`, then the command's clear before it is issued, `clr d0;
//   movhu d0,(S,aN); movhu d0,(S-2,aN); mov R,aM; add aN,aM` and the four words from (aM) zeroed (E143 0x508ad03c: a3,
//   a port's busy word in a table, S 74, R 32; E122 0x50581242: a2, one busy word, S 62, R 28; one on each of the 18
//   images, X). command_fields: the command's status S, its response R (the four words the card's response goes in),
//   and the fields around R in the same order on both forms (code R - 8, argument R - 4, buffer R + 16, block count
//   R + 20, block size R + 24; E143 0x508ad560 (24,a0), 0x508ad581 (52,a0); E122 0x50581563.. and 0x505814dc..: the
//   argument's halves to SD_ARG0/1, the code to SD_CMD, the buffer, count and size to the DMA wrapper and SD_SIZE)
// - album_init: the album manager's per-drive init (E143 0x508b67e8), `mov d0,d3; mov d3,d2; extbu d2; mov d2,d0;
//   call; exthu d0; cmp 0,d0; beq; movhu (abs32),d0; cmp 1,d0; bge +5; ret`, which starts ALBM_MAIN once
//   (`movbu (F),d1; cmp 0,d1; bne; call; mov 1,d0; movbu d0,(F)`, E143 0x508b681e); on the E118 family the init
//   (E122 0x505885df, from the DCF numbering mount 0x50563142) tests its state byte, `movbu (S),d0; cmp 1,d0; bne`,
//   and in state 1 logs "[ALBM]init exec" (the one load of that trace), else starts TSK_ALBM_MAIN (0x5058d097) unless
//   in state 2, then sends it command 1 synchronously (0x5058d14d, queue 201); null where none is found: on E145,
//   E129 and E132 (whose DCF numbering mount was not read: whether they have an album manager is ?), X
// - status: the file layer's drive status (E143 0x508a8327), `exthu d0; mov d0,a2; cmp 7,a2; beq; cmp 2,a2; beq; cmp
//   0,a2; beq; cmp 1,a2; beq` (on the E118 family `mov d0,d3; exthu d3` and the compares with 2, 1, 0 and 7, E122
//   0x5057e8e3), the function that holds cardDetect's card-present test within STATUS_SPAN bytes; its entry is after
//   the return before it, whole instructions within STATUS_HEAD bytes (E125's `clr d2` first, 0x5061cb03, X)
// - card_power: the SD driver's request for the card's supply (E143 0x508b0301, E144 0x506a3fb5) builds an 8-byte
//   request `mov 8,d0; call (alloc); mov a0,a2; mov imm8,d0; movbu d0,(1,a2); exthu d2; cmp 0,d2; beq; mov 255,d0;
//   bra; clr d0; movbu d0,(2,a2)`, after a return; its calls are the alloc, on some a check, the send and the free
//   (`mov a2,a0` before it): {send: the send's callee, ret: its return address} (E143 0x50059656 / 0x508b033c, E144
//   0x5004fea9 / 0x506a3ff0, the send a synchronous one to a queue, 0x60041854; null on E145, E133, E129 and E132, X)
// - card_switch: the SD driver's switch of a card line it sets right after the supply (on and off, the byte d0 == 1
//   kept in a word after it): E122 and E120 set a GIO pin (E122 0x50582b1b: pin 74 through 0x50582ace; E120 pin 59), E118
//   asks its sub-CPU through the body control's request entry (0x5015ee69, the request's u16 code from 2 to 44 through
//   the table 0x601b14dc), whose request 42 goes out over the sub-CPU's serial link and calls the request's callback
//   when the sub-CPU answers (D): the driver (0x5057e30c, from the SD init's 0x5057e083) builds a 24-byte request `mov
//   24,d0; call (alloc); mov a0,a2; mov 20,a3; add a0,a3; clr d0; movhu d0,(a3); mov CODE,d0; movhu d0,(a2); mov
//   CB,d0; mov d0,(4,a2); mov 16,a0; add a2,a0; mov a0,(12,a2); mov a2,(8,a2)`, the byte at +16 the switch, sends it
//   and, sent, sleeps 1 ms at a time until its callback (0x5057e2fe: the status to +18, 1 to +20) has run, `exthu d0;
//   cmp 0,d0; bne; movhu (a3),d0; cmp 0,d0; bne` (0x5057e34a). {send, ret: the send's return, callback, code}, or null
//   where no driver builds such a request (the other 17, X); which line it is, ?
// - cflush: the return address of the file system's one call of the cache flush (K-CFLUSH, src/lab/menu.mjs), in
//   the FAT's free count: `mov 1,d0; call (lock); mov d0,d2; call (flush); mov d2,d0; call (unlock); mov (12,sp),a0;
//   mov -1,d0; mov d0,(8164,a0)` (E143 0x508881e9, return 0x508881fa; the flush is the place the port gives E143's
//   0x5004e68a on all 15 images that hold it, X); the E118 family loads the object with `mov (abs32),a0` (E122
//   0x5056f46f, return 0x5056f480, the object word 0x618c0ff0)
// - names: the DCF module's initial folder and file names (E143 0x508749a2 / 0x508749ca: `mov 8,a0; add a3,a0; mov
//   imm32,a1; call` before `mov 100,d0; movhu d0,(22,a3)`, and `mov 12,a0; add a2,a0; mov imm32,a1; call` before
//   `mov 1,d0; mov d0,(40,a2)`): '100OMSYS' (the E143 family, E144 and E145) or '100OLYMP', and 'P1010001JPG' on all
//   18 (X), as {folder: the folder's name past its number, file: the file name's first four letters, ext}
// Found on all 18 expanded images (X; the E118 family's since its forms above, 2026-10-30).
// Returns undefined where FILECLBK's loop is not found or a seam is missing; throws for a seam found twice or a
// bring-up, a task start or a NAND call of another shape.
// The storage library's own numbers, which the seams above share on every body that has them (src/lab/storage.mjs;
// D on E143, from its code; the same on the others is X: their sessions mount, format, count and write with them).
// FILECLBK's message is {reply queue (0: none), word, code, parameter} (16 bytes, as the API's senders post it,
// 0x503f08fb), the code's class by code & 0xffff0000, then by code & 0xf0 through the table 0x60a10578 (0x5088fd8a).
// codes: 0x51 the FAT mount (dosfat op 0, 0x5088167d -> 0x50882ebd: sdmem command 2, the MBR and the boot sector),
// 0x55 the format (op 5, 0x508816ad -> 0x508848ba), the dosfat block's +4 op, +6 drive, +48 the error (0x5088fde0,
// 0x508812f2); unformatted, the mount's error on a card with no file system; 0xf0 a DCF process command {u16 command,
// u16 drive} (0x5089009d -> 0x5087bce9: 1 the card in, detect 1 -> 2; 3 the card's lists, 2 -> 3); card_out, its
// command 2 (0x5087bd75: for a drive in detect state 2, 3 or 4 it sets 1 and, from 2, unmounts, 0x5087c987,
// 0x508748f5, 0x5087c9dd; X: the drive status loses 0x80, 0x13780 -> 0x13700, the card-in after it mounts again);
// 0x31 the DCF numbering mount (dcfnum op 0, 0x5088ff40 -> 0x50877ea8 -> 0x5087825a; its block's +2 drive, +42 the
// next folder, +44 the next file), which sets the DCF state word's bit 16, the drive status's mount bit 0x1000
// (0x508a83e7; X). card_info: of the sdmem class (codes 0x10..0x1e, 0x50890114, the table 0x60a105f8; the block a
// 128-byte sdmem request sent through logsec's synchronous call 0x508ac1dd), 0x12 is sdmem command 1, which clears
// the port's card info (0x508b2b51); without it a mount after a removal reads the removed card's state and fails (X:
// CMD17, CMD13 four times and CMD0 unanswered by the card that came back, the FAT mount 0x1405); which component sends
// it on a body is not read (I). fileif, the file requests S-RECFILE makes (FILECLBK's codes 0x10000 + n through
// fileif's table 0x60a125dc, 0x50894eb3; the block +0 the result, +4.. the arguments): 1 fopen(path, mode) -> FILE
// (0x508a5da9; the mode letters through 0x60a16b20: r w a + b c d e h), 3 fwrite(buffer, size, count, FILE) -> count
// (0x508a6b87), 2 fclose(FILE) (0x508a63ce), as the FlashAir configuration writer calls them ('wb' / 'ab',
// 0x5101efe0); 12 mkdir(path) (0x508a7c61; X: it made C:\DCIM). drive: the letter of drive 0 (0x508a8149, X). The SD
// command the command layer takes: +8 the completion (by `calls`, a0 the command, d0 the status), +24 the command
// code, +28 the argument, +32..+44 the response, +48 the buffer, +52 the block count, +56 the block size, +74 the
// status (0x508b1a41, 0x508b1a7d, 0x508b23d1 build it; 0x508b3fcf completes). rec: the requests REC_FILE's
// recording modules send the file module to record a file (the recorder, fact 'recorder'), by FILECLBK's dispatch
// (0x5088fd8a; X, traced): open 0x32, dcfnum op 1 (0x5088ff61 -> 0x50878ec8), the fnode of the next DCF number in
// the current folder or a new one; reserve 0xf1, dosfat's free-cluster reservation (0x508886d6 -> 0x50881ba5); write
// 0x54, dosfat op 4, the chain write; entry 0x66, the directory entry (dosfile 0x50888c9f); register 0x33, dcfnum op
// 2 (0x5087979a), the fnode into the DCF database; cancel 0x36, dcfnum op 6, an fnode given up on an error
// (0x519f9ea7). kind: the DCF kind of a JPEG file, which the database counts it under (rec's table 0x606e03ac by the
// file's type, 1 for its JPEG; 0x50879bc7 counts the fnode's +88; the media API's image count of type 1 reads it,
// 0x502d17e3)
const FAT_ERROR = 48, FAT_ERROR_SPAN = 10;
const FCB_HEAD = 0x14, FCB_REPLY = 0x80, FS_INIT = 0x100, ALBM_SPAN = 0x60, STATUS_HEAD = 8, FS_WALK = 64, STATUS_SPAN = 0x100, NAND_SPAN = 0x40;
const FCB_LOOP = [0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0xac, null, null, null, null, 0x98, 0x18, 0x85, 0x10];
const FCB_ENTRY = [0xcf, 0x20, 0xf8, 0xfe, 0xec];
const SD_BUSY = 0x30, SD_CLEAR = 0x60;
const SD_OPEN = (n) => [0x90 | n, 0xb0 | n << 2 | n, 0x00, 0xc9, 0x05, 0xdf];              // mov a0,aN; cmp 0,aN; bne +5; ret
const SD_DONE = (n) => [0xf8, 0x24 | n, 0x08, 0x2c, 0x03, 0x14, 0xf8, 0x70 | n];           // mov (8,aN),a1; mov 0x1403,d0; movhu d0,(S,aN)
// clr d0; movhu d0,(S,aN); movhu d0,(S-2,aN); mov R,aM; add aN,aM; mov d0,(12,aM); mov d0,(8,aM); mov d0,(4,aM); mov d0,(aM)
const SD_CLEAR_AT = (img, p, n, s) => {
  const m = img[p + 7] & 3;
  if (!bytesAt(img, p, [0x00, 0xf8, 0x70 | n, s, 0xf8, 0x70 | n, s - 2, 0x90 | m << 2 | m, null, 0xf1, 0x70 | n << 2 | m])) return null;
  return bytesAt(img, p + 11, [0xf8, 0x10 | m, 0x0c, 0xf8, 0x10 | m, 0x08, 0xf8, 0x10 | m, 0x04, 0x60 | m]) ? img[p + 8] : null;
};
const ALBM_INIT = [0x83, 0x8e, 0x16, 0x88, 0xdd, null, null, null, null, null, null, 0x1c, 0xa0, 0x00, 0xc8, null, 0xfc, 0xac,
  null, null, null, null, 0xa0, 0x01, 0xc2, 0x05, 0xdf];
const ALBM_ONCE = [0xfc, 0xa9, null, null, null, null, 0xa5, 0x00, 0xc9];
const ALBM_TRACE = '[ALBM]init exec\n', ALBM_STATE = [0xfc, 0xa8, null, null, null, null, 0xa0, 0x01, 0xc9, null];
const DRIVE_STATUS = [[0x1c, 0xf1, 0xe2, 0xba, 0x07, 0xc8, null, 0xba, 0x02, 0xc8, null, 0xba, 0x00, 0xc8, null, 0xba, 0x01, 0xc8],
  [0x83, 0x1f, 0xaf, 0x02, 0xc8, null, 0xaf, 0x01, 0xc8, null, 0xaf, 0x00, 0xc8, null, 0xaf, 0x07, 0xc8]];
const FS_FLUSH_CALLS = [0x80, 0x01, 0xdd, null, null, null, null, null, null, 0x82, 0xdd, null, null, null, null, null, null, 0x88, 0xdd,
  null, null, null, null, null, null];
const FS_FLUSH = [[...FS_FLUSH_CALLS, 0x5c, 0x0c, 0x80, 0xff, 0xfa, 0x10, 0xe4, 0x1f],
  [...FS_FLUSH_CALLS, 0xfc, 0xa0, null, null, null, null, 0x80, 0xff, 0xfa, 0x10, 0xe4, 0x1f]];
// the E118 family's area: the record read and the record after it (NAND_RECORD, NAND_NEXT) and the write
const NAND_RECORD = [0xfc, 0xdc, null, null, null, null, 0xfc, 0xdd, null, null, null, null, 0xfa, 0xc0, 0xff, 0x01, 0xfc, 0xe0,
  0x00, 0xfe, 0xff, 0xff, 0x2d, null, null, 0xdd];
const NAND_SIZE = [0xfc, 0xcc, null, null, null, null, 0xde, 0x00, 0x00];
const DCF_FOLDER = [0x90, 0x08, 0xf1, 0x7c, 0xfc, 0xdd, null, null, null, null, 0xdd, null, null, null, null, null, null, 0x80, 0x64, 0xf8, 0x73, 0x16];
const DCF_FILE = [0x90, 0x0c, 0xf1, 0x78, 0xfc, 0xdd, null, null, null, null, 0xdd, null, null, null, null, null, null, 0x80, 0x01, 0xf8, 0x12, 0x28];
const NAND_OPEN = [0x82, 0xa5, 0x00, 0xc9];
const FLUSH_RETURN = 17;                // FS_FLUSH's second call, the flush (at +10, 7 bytes), returns here
const SD_POWER = [0xdf, null, null, 0x82, 0x80, 0x08, 0xdd, null, null, null, null, null, null, 0x92, 0x80, null, 0xf8, 0x52, 0x01, 0x1e, 0xaa, 0x00, 0xc8,
  null, 0x2c, 0xff, 0x00, 0xca, null, 0x00, 0xf8, 0x52, 0x02];
// the E118 form of card_switch: the request's build up to its callback, then its fields (CARD_SWITCH_TAIL after CB)
const CARD_SWITCH = [0x80, 0x18, 0xdd, null, null, null, null, null, null, 0x92, 0x9f, 0x14, 0xf1, 0x73, 0x00, 0xf0, 0x73, 0x80, null, 0xf0, 0x72,
  0xfc, 0xcc];
const CARD_SWITCH_TAIL = [0xf8, 0x12, 0x04, 0x90, 0x10, 0xf1, 0x78, 0xf8, 0x32, 0x0c, 0xf8, 0x3a, 0x08];
const CARD_SWITCH_POLL = [0x1c, 0xa0, 0x00, 0xc9, null, 0xf0, 0x63, 0xa0, 0x00, 0xc9], CARD_SWITCH_SPAN = 0x30;
// The E118 family's area (fileSystem's nand, its second form): the record read `call G; mov M,a0; mov AREA,a1; add
// 511,d0; and -512,d0; mov READ,d1; call ACCESS`, G `mov N,d0; retf` (the record's size), once; the record after it,
// `add AREA,d1; mov d1,a1; mov LEN,d0; mov READ,d1; call ACCESS`, and the write, `mov AREA,a1; clr d1; call ACCESS`.
// Returns the nand fact, its size the record's rounded to 512 bytes and the next's, or undefined where no record read
// is found; throws for two, or a record read without its next record or its write.
function nandRecord(img, rule) {
  const D = (o) => h8(0x50000000 + o), at = [];
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) {
    const r = o - 12, c = r >= 7 ? callAt(img, r - 7) : null;
    if (c?.len === 7 && bytesAt(img, r, NAND_RECORD) && bytesAt(img, c.to, NAND_SIZE)) at.push({ r, size: u32(img, c.to + 2) });
  }
  if (at.length > 1) throw new Error(`${rule}: ${at.length} NAND record reads (${at.map((a) => D(a.r)).join(', ')}), want one`);
  if (!at.length) return undefined;
  const { r, size } = at[0], area = u32(img, r + 8), read = img[r + 23] | img[r + 24] << 8, access = callAt(img, r + 25).to;
  const ends = (pat, k) => { const v = []; for (let o = img.indexOf(pat[0]); o >= 0; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat) && callAt(img, o + k)?.to === access) v.push(o); return v; };
  const next = ends([0xfc, 0xc1, ...le32(area), 0xf1, 0xe5, 0x2c, null, null, 0x2d, read & 0xff, read >> 8, 0xdd], 14);
  const lens = new Set(next.map((o) => img[o + 9] | img[o + 10] << 8)), write = ends([0xfc, 0xdd, ...le32(area), 0x04, 0xdd], 7);
  if (lens.size !== 1 || !write.length) throw new Error(`${rule}: the NAND record read ${D(r)} has ${lens.size} next record sizes and ${write.length} writes, want one and some`);
  return { access: 0x50000000 + access, area: [area, (size + 511 & ~511) + [...lens][0]], read, write: 0 };
}
export function fileSystem(img) {
  const rule = 'fileSystem', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const loop = oneAt(img, FCB_LOOP, rule, "FILECLBK loop tops");
  if (loop === null) return undefined;
  const busy = u32(img, loop + 3), qw = u32(img, loop + 9);
  let entry = -1;
  for (let o = loop - FCB_ENTRY.length; o >= loop - FCB_HEAD && entry < 0; o--) if (bytesAt(img, o, FCB_ENTRY)) entry = o;
  if (entry < 0 || !bytesAt(img, entry - 10, [0x00, 0xfc, 0x81, ...le32(busy), 0xdf, 0x00, 0x04])) throw new Error(`${rule}: FILECLBK's loop at ${D(loop)} has no entry after the bring-up's end`);
  const init = oneAt(img, [0xfc, 0xac, ...le32(qw), 0xfc, 0xdc, null, null, null, null, 0x18, 0x85, 0x10, 0x95, 0x0a], rule, 'bring-up openings', entry - FS_INIT, entry);
  if (init === null) throw new Error(`${rule}: no bring-up creating FILECLBK's queue (${h8(qw)}) before ${D(entry)}`);
  // the reply: the loop's first `mov a2,a0; exthu d0; call R` after its dispatch
  let reply = null;
  for (let p = loop; p < loop + FCB_REPLY && reply === null; p++) if (img[p] === 0x98 && img[p + 1] === 0x1c && callAt(img, p + 2)) reply = 0x50000000 + callAt(img, p + 2).to;
  if (reply === null) throw new Error(`${rule}: FILECLBK's loop at ${D(loop)} makes no reply within 0x${FCB_REPLY.toString(16)} bytes`);
  const fileclbk = { entry: 0x50000000 + entry, queue: img[qw - base] | img[qw - base + 1] << 8, busy, reply };
  // the bring-up's callees that start a task
  const tasks = [], taSt = new Set();
  for (let p = init; p < entry;) {
    const c = callAt(img, p);
    if (c) {
      for (let q = c.to, n = 0; n < FS_WALK && !isRet(img, q); n++) {
        const t = img[q] === 0xfc && img[q + 1] === 0xac && img[q + 6] === 0x18 ? callAt(img, q + 7) : null;
        if (t && img[q + 7 + t.len] === 0x00 && isRet(img, q + 8 + t.len)) { tasks.push(u32(img, q + 2)); taSt.add(t.to); break; }
        q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1]);
      }
    }
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (tasks.length < 2 || taSt.size !== 1) throw new Error(`${rule}: the bring-up ${D(init)} starts ${tasks.length} tasks through ${taSt.size} functions, want two or more through one`);
  // the NAND area's read and its writer
  const reads = [];
  for (let o = img.indexOf(0xa9); o >= 0; o = img.indexOf(0xa9, o + 1)) {
    const at = o - 1;
    if (img[at] !== 0xfc || !bytesAt(img, at + 6, NAND_OPEN)) continue;
    const flag = u32(img, at + 2), set = [0x1c, 0xa0, 0x00, 0xc9, null, 0x80, 0x01, 0xfc, 0x82, ...le32(flag)];
    for (let p = at + 6 + NAND_OPEN.length + 1, n = 0; n < 12; n++) {
      const c = callAt(img, p);
      if (c && bytesAt(img, p + c.len, set)) { reads.push({ at, call: p, to: c.to }); break; }
      p += c?.len ?? insnLength(img[p], img[p + 1]);
    }
  }
  if (reads.length > 1) throw new Error(`${rule}: ${reads.length} NAND area reads (${reads.map((r) => D(r.at)).join(', ')}), want one`);
  const rd = reads[0];
  let nand;
  if (rd) {
    const R = immediatesAt(img, rd.at + 6 + NAND_OPEN.length + 1, rd.call), area = R.a1;
    if (area === null || R.d0 === null || R.d1 === null) throw new Error(`${rule}: the NAND area read ${D(rd.at)} calls ${D(rd.to)} with a1 ${R.a1}, d0 ${R.d0}, d1 ${R.d1}, not all immediates`);
    const add = [0xfc, 0xc2, ...le32(area)];
    let write = null, p = rd.call + callAt(img, rd.call).len;
    for (let c = callAt(img, p); p < rd.call + 2 * NAND_SPAN && c?.to !== rd.to; c = callAt(img, p)) p += c?.len ?? insnLength(img[p], img[p + 1]);
    const at = oneAt(img, add, rule, 'adds of the NAND area', rd.call, p);
    if (callAt(img, p)?.to === rd.to && at !== null) write = immediatesAt(img, at, p).d1;
    if (write === null) throw new Error(`${rule}: no writer of the NAND area ${h8(area)} after its read ${D(rd.at)}`);
    nand = { access: 0x50000000 + rd.to, area: [area, R.d0], read: R.d1, write };
  } else nand = nandRecord(img, rule);
  // the SD command layer: its opening, the busy port's completion and the command's clear, of either form
  const layers = [];
  for (let o = img.indexOf(0xc9); o >= 0; o = img.indexOf(0xc9, o + 1)) {
    const at = o - 3, n = img[at] & 3;
    if (at < 3 || !isRet(img, at - 3) || !bytesAt(img, at, SD_OPEN(n)) || n === 0) continue;
    let done = -1;
    for (let p = at + 6; p < at + SD_BUSY && done < 0; p++) if (bytesAt(img, p, SD_DONE(n))) done = p;
    if (done < 0) continue;
    const status = img[done + SD_DONE(n).length];
    for (let p = done; p < done + SD_CLEAR; p++) {
      const resp = SD_CLEAR_AT(img, p, n, status);
      if (resp !== null) { layers.push({ at, status, resp }); break; }
    }
  }
  if (layers.length > 1) throw new Error(`${rule}: ${layers.length} SD command layers (${layers.map((l) => D(l.at)).join(', ')}), want one`);
  const command = layers.length ? layers[0].at : null;
  // the command's fields around its response, in the same order on both forms (E143 0x508ad4fa and 0x508ad560..,
  // E122 0x50581563.. and 0x505814dc..: the code 8 bytes before it, the argument 4, the buffer, the block count and
  // the block size 16, 20 and 24 after it, D)
  const fields = layers.length ? ((s, r) => ({ code: r - 8, arg: r - 4, resp: r, buffer: r + 16, count: r + 20, block: r + 24, status: s }))(layers[0].status, layers[0].resp) : null;
  let albm = oneAt(img, ALBM_INIT, rule, 'album manager inits');
  if (albm !== null && oneAt(img, ALBM_ONCE, rule, 'album manager start flags', albm, albm + ALBM_SPAN) === null) throw new Error(`${rule}: the album manager init ${D(albm)} has no start-once flag`);
  if (albm === null) {                           // the E118 family's: its trace's load, ALBM_STATE before it
    const loads = findString(img, ALBM_TRACE, { nul: true, after: true }).flatMap((o) => loadsOf(img, base + o)).filter((p) => img[p + 1] === 0xdc);
    if (loads.length > 1) throw new Error(`${rule}: "${ALBM_TRACE.trim()}" loaded ${loads.length} times, want one`);
    if (loads.length && !bytesAt(img, loads[0] - ALBM_STATE.length, ALBM_STATE)) throw new Error(`${rule}: the load of "${ALBM_TRACE.trim()}" at ${D(loads[0])} does not follow the album manager's state test`);
    if (loads.length) albm = loads[0] - ALBM_STATE.length;
  }
  const status = [];
  const test = (() => { for (let o = img.indexOf(0xf8); o >= 0; o = img.indexOf(0xf8, o + 1)) if (o >= 5 && bytesAt(img, o - 5, DETECT_TEST)) return o - 5; return -1; })();
  for (const form of DRIVE_STATUS) for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form) && test > o && test - o <= STATUS_SPAN) status.push(o);
  // its entry: after the return before it, a few whole instructions before the test of the drive (E125's `clr d2`, X)
  if (status.length === 1) {
    const whole = (from, to) => { let p = from; while (p < to) p += insnLength(img[p], img[p + 1]); return p === to; };
    const at = status[0], k = [...Array(STATUS_HEAD).keys()].find((n) => isRet(img, at - n - 3) && whole(at - n, at));
    if (k === undefined) throw new Error(`${rule}: the drive status at ${D(at)} follows no return within ${STATUS_HEAD} bytes`);
    status[0] = at - k;
  }
  if (status.length > 1) throw new Error(`${rule}: ${status.length} drive status functions, want one`);
  const flushes = FS_FLUSH.map((form) => oneAt(img, form, rule, 'cache flushes in the free count')).filter((o) => o !== null);
  if (flushes.length > 1) throw new Error(`${rule}: cache flushes in the free count of both forms (${flushes.map(D).join(', ')}), want one`);
  const flush = flushes[0] ?? null;
  const power = oneAt(img, SD_POWER, rule, "SD card power requests");
  let card_power = null;
  if (power !== null) {                          // its calls: the request's alloc, a check (some bodies), the send, the free
    const calls = [];
    for (let p = power + 3, n = 0; n < FS_WALK && !isRet(img, p); n++) {
      const c = callAt(img, p);
      if (c) calls.push({ at: p, ...c });
      p += c?.len ?? insnLength(img[p], img[p + 1]);
    }
    const send = calls[calls.length - 2];
    if (calls.length < 3 || img[calls[calls.length - 1].at - 1] !== 0x98) throw new Error(`${rule}: the SD card power request ${D(power + 3)} makes ${calls.length} calls, the last not the request's free`);
    card_power = { send: 0x50000000 + send.to, ret: 0x50000000 + send.at + send.len };
  }
  // the card line's switch by a request (E118's form): its send the first call after the request's fields, then the poll
  let card_switch = null;
  const sw = oneAt(img, CARD_SWITCH, rule, 'card line switch requests');
  if (sw !== null) {
    const cb = u32(img, sw + CARD_SWITCH.length), tail = sw + CARD_SWITCH.length + 4;
    if (!bytesAt(img, tail, CARD_SWITCH_TAIL)) throw new Error(`${rule}: the card line switch request ${D(sw)} does not keep its callback, self and switch pointer`);
    let p = tail + CARD_SWITCH_TAIL.length, c = null;
    for (; p < tail + CARD_SWITCH_SPAN && !(c = callAt(img, p)); p += insnLength(img[p], img[p + 1]));
    if (!c || !bytesAt(img, p + c.len, CARD_SWITCH_POLL)) throw new Error(`${rule}: the card line switch request ${D(sw)} is not sent and polled`);
    card_switch = { send: 0x50000000 + c.to, ret: 0x50000000 + p + c.len, callback: cb - base + 0x50000000, code: img[sw + 18] };
  }
  // dosfat's error in its request's block: `movhu Dm,(48,An)`, then the error return's file and line loads
  let fatError = null;
  for (let o = img.indexOf(0xf8); o >= 0 && fatError === null; o = img.indexOf(0xf8, o + 1)) {
    if ((img[o + 1] & 0xf0) !== 0x70 || img[o + 2] !== FAT_ERROR) continue;
    for (let k = 3; k < FAT_ERROR_SPAN; k++) if (img[o + k] === 0xfc && img[o + k + 1] === 0xdc && img[o + k + 6] === 0x2d) { fatError = FAT_ERROR; break; }
  }
  const folder = oneAt(img, DCF_FOLDER, rule, "DCF folder names"), file = oneAt(img, DCF_FILE, rule, 'DCF file names');
  const str = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  if ([nand, command, status[0], flush, folder, file].some((v) => v === undefined || v === null)) return undefined;
  const fname = str(u32(img, folder + 6) - base), name = str(u32(img, file + 6) - base);
  if (!/^\d{3}[A-Z_]{5} *$/.test(fname) || !/^[A-Z_][0-9A-Z]{3}\d{4}[A-Z]{3}$/.test(name)) throw new Error(`${rule}: the DCF names ${JSON.stringify([fname, name])} are not a folder's and a file's`);
  return {
    init: 0x50000000 + init, tasks, fileclbk, fat_error: fatError, nand, command: 0x50000000 + command, command_fields: fields,
    album_init: albm === null ? null : 0x50000000 + albm,
    status: 0x50000000 + status[0], cflush: 0x50000000 + flush + FLUSH_RETURN, card_power, card_switch,
    names: { folder: fname.slice(3).trimEnd(), file: name.slice(0, 4), ext: name.slice(8) },
  };
}

export const REC_ALLOC = [[0x80, 0x40, 0xdd], [0x80, 0x64, 0xdd], [0x80, 0x74, 0xdd]], REC_ALLOC_GAP = 16, REC_CALLS = 10, REC_SPAN = 0x100;
export const REC_BUILD = 0x1c0;
export function recorder(img) {
  const rule = 'recorder', D = (o) => h8(0x50000000 + o), found = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (!bytesAt(img, o, REC_ALLOC[0])) continue;
    let p = o;
    for (const pat of REC_ALLOC.slice(1)) {
      let q = -1;
      for (let k = p + 3; k < p + REC_ALLOC_GAP && q < 0; k++) if (bytesAt(img, k, pat)) q = k;
      p = q;
      if (p < 0) break;
    }
    if (p < 0) continue;
    // the calls from the last allocation on, by whole instructions
    const calls = [];
    for (let q = p + 2; q < p + REC_SPAN && calls.length < REC_CALLS; q += insnLength(img[q], img[q + 1])) { const c = callAt(img, q); if (c) calls.push(c.to); }
    found.push({ at: o, calls });
  }
  if (found.length > 1) throw new Error(`${rule}: ${found.length} recorders (${found.map((f) => D(f.at)).join(', ')}), want one`);
  if (!found.length) return null;
  const { at, calls } = found[0];
  if (calls.length < REC_CALLS) throw new Error(`${rule}: the recorder at ${D(at)} makes ${calls.length} calls after its blocks, want ${REC_CALLS}`);
  const [, , time, open, , , entry, register] = calls, c = STORAGE_LIB.rec.codes;
  for (const [fn, code, what] of [[open, c.open, 'open'], [entry, c.entry, 'entry'], [register, c.register, 'registration']]) {
    let sends = 0;
    for (let o = fn; o < fn + REC_BUILD; o++) if (img[o] === 0x85 && img[o + 1] === code && (callAt(img, o + 2) || (img[o + 2] === 0x18 && callAt(img, o + 3)))) sends += 1;
    if (sends !== 1) throw new Error(`${rule}: the recorder's ${what} ${D(fn)} sends code 0x${code.toString(16)} ${sends} times within 0x${REC_BUILD.toString(16)} bytes, want once`);
  }
  return { time: 0x50000000 + time };
}

export const REC_BIND = 27, REC_EXEC_SPAN = 0x400, REC_DUMP_SPAN = 0x1000, REC_CALL_WALK = 8, REC_TAG_SPAN = 200;
export const EXIF_TAG_TYPES = new Set([1, 2, 3, 4, 5, 7, 9, 10]);
// The kernel objects' names: a run of {char name[24], u16 id} records (E143's 257 from 0x61a42f4c, those by id from 1
// at 0x61a430d2, src/lab/take.mjs TAKE_E143.names; E137's 250 from 0x6144108c, E125's 249 from 0x614385ac; X, the
// images). objectNameId(img, name) gives the id of the record whose name field is `name` padded with NULs, inside a
// run of at least OBJECT_RUN_MIN records (each a printable name, then NULs to 24 bytes), or null where none holds the
// name. Throws where two records do. S-MODACK's PC_PD_CMD_EXEC (fact 'api.pc_pd', src/lab/camapp.mjs module_queues)
// is read so: no API target names that queue (D: E143's, E137's and E125's tables, docs/model-survey.md finding
// 130), and the port's placement of E143's id word read REC_EXEC_PROGRESS on E137 and FMEMEXEC on E125, which hold no
// such name (finding 99)
export const OBJECT_NAME = 24, OBJECT_RECORD = 26, OBJECT_RUN_MIN = 100, OBJECT_NAME_CACHE_MIN = 0x100000;
const objectNameCache = new WeakMap();
export function objectNameId(img, name) {
  let cache = null;
  if (img.length >= OBJECT_NAME_CACHE_MIN) {
    cache = objectNameCache.get(img);
    if (!cache) { cache = new Map(); objectNameCache.set(img, cache); }
    if (cache.has(name)) return cache.get(name);
  }
  const looks = (o) => {
    if (o < 0 || o + OBJECT_RECORD > img.length) return false;
    let n = 0;
    while (n < OBJECT_NAME && img[o + n] >= 0x20 && img[o + n] < 0x7f) n++;
    if (n < 2) return false;
    for (let k = n; k < OBJECT_NAME; k++) if (img[o + k] !== 0) return false;
    return true;
  };
  const want = [...name].map((c) => c.charCodeAt(0)), hits = [];
  if (want.length) {
    for (const o of findBytes(img, [...want, 0])) {
      if (!looks(o)) continue;
      let run = 1;
      for (let p = o - OBJECT_RECORD; looks(p) && run < OBJECT_RUN_MIN; p -= OBJECT_RECORD) run++;
      for (let p = o + OBJECT_RECORD; looks(p) && run < OBJECT_RUN_MIN; p += OBJECT_RECORD) run++;
      if (run >= OBJECT_RUN_MIN) hits.push(o);
    }
  }
  if (hits.length > 1) throw new Error(`objectNameId: ${hits.length} records named ${name} (${hits.map(h8).join(', ')})`);
  const id = hits.length ? img[hits[0] + OBJECT_NAME] | img[hits[0] + OBJECT_NAME + 1] << 8 : null;
  if (cache) cache.set(name, id);
  return id;
}

// The accelerometer's module, PER_SLOPE and PER_ROTATE (fact 'acc', src/lab/acc.mjs; docs/hle-gaps/4.7.md 4.7.3, 4.7.7,
// 4.4.md 4.4.18), read at the port's place of E143's CPU 0 kcb. E143's values (ACC_E143) with their evidence, D unless
// tagged:
// - dev, who_am_i, reg, setup: the probe 0x50048fd1, `mov CH,d0; mov DEV,d1; call open; mov sp,a0; add N,a0; mov CH,d0;
//   mov REG,d1; mov 1,a1; call read; movbu (N,sp),d0; cmp WHO,d0; bne`, then up to its close, `mov CH,d0; call close`,
//   each `mov CH,d0; mov REG,d1; mov V,a0; mov 1,a1 (or mov a0,a1); call write`: open (6, 107), register 0x0f, 0x6a,
//   then 0x10 = 0x10 and 0x0d = 1. One such probe on E143, E146, E147, E144, E148, E139, E137, E142 and E140, none on
//   the ten other images (X, a byte scan): undefined there, but on E145, whose copy asks with a request (below)
// - probed: the one caller of the probe's wrapper 0x50048fc8 (`call; exthu d0; ret`), 0x50048ead, stores 1 there on
//   the probe's 0 (`exthu d0; cmp 0,d0; bne; mov 1,d1; movhu d1,(W)`)
// - main: ACC_MAIN, the static task that runs to its call of 0x50048ead. Its loop calls the cache copy through a word,
//   `mov (P),a0; calls (a0)`, and where that answers 0 (the branch after it) the correction, correct. cycle_ms: the wait
//   of a cycle, `mov N,d0; call` right before the load of P (E143 80), or the first one after the correction with a jump
//   back after it (E147 and E148 30)
// - init, device, ptrs, counter, copy: the module init 0x50048cad, whose device part's call is followed by `mov
//   counter,d0; mov d0,(ptrs[0]); mov copy (run-time),d0; mov d0,(P)`
// - words: the copy's first four halfword loads, x, y, z and the temperature: [x, temperature]
// - refs: the function two calls below the init that stores +-16384 in 17 of the 18 halfwords of the six pose
//   references (0x50048d14; which one it leaves out goes by the axis order): the lowest
// - slope, rotate: each init is the function that starts and names its task, `movhu (ID),d0; exth d0; call OlyTaSt; mov
//   "PER_SLOPE_TSK",a0` ("PER_ROTATE_TSK"), main the entry of the static task ID holds. slope.get, the gauge's getter,
//   opens `mov a0,d3; call; mov d0,d2; mov d3,a0; movbu d0,(10,a0); exthu d2; cmp 0,d2`. axes: the first of the three
//   words the remap PER_SLOPE calls tests, `mov (axes),d0 ... mov (axes+4),d0 ... mov (axes+8),d0`. rotate.get is `mov
//   (S),d0; cmp 1,d0; beq; mov (index),d0; mov TABLE,a0; add d0,d0; movhu (d0,a0),d0; bra; mov 1,d0; retf`, S the word
//   the init stores first, and the getter after it, `movhu (pose),d0; retf`, gives pose; publish and event, the task's
//   `mov event,d0; clr d1; call publish`
// - pool: the heap's block get and release of pool 2, which the sampling loop of Level Adjust calls instead of malloc
//   and free, `mov 2,d0; call; ret` one right after the other (0x5000314c, 0x50003156; a third such call follows them),
//   the get's callee loading the table of the pools' block sizes, whose third word is bytes (heapBlocks reads the same
//   table)
// E145's module (form 'request'; docs/model-survey.md finding 202) has no probe and no register API: its chip is
// another module's, which keeps the last sample in memory, and the copy asks for it with a request record that is
// answered at once (D: the copy 0x500418aa, `add -4,sp; mov REQ,a0; call route; movhu (RESULT),d0; ret`; the route
// 0x5010133c takes the record's code 36 to the answer 0x500faf8a). The rest of the module is E143's: the init with its
// two pointers, ACC_MAIN's loop, the correction, the references. Instead of reg, dev, who_am_i, setup and probed:
// - words, enable, status: the answer (0x500fafaa) copies x, y and z, the temperature, the enable byte and the status
//   out of the chip module's words, `movhu (X),d0; movhu d0,(2,a1) ... movbu (E),d0; .. movhu (S),d0; calls (a1)`:
//   words is [x, temperature] as above
// - reset, no_data: the chip module's reset (0x500faf50), called once, stores no_data (0x8203) in the status first and
//   clears the rest; the answer's callback, which the request names, stores the status for the copy to return
//   and counts a sample, in the counter the init names, only where it is 0 (0x50041a32, D)
// Throws where a part is missing or found twice.
const ACC_REQ_COPY = [0xf8, 0xfe, 0xfc, 0xfc, 0xdc, null, null, null, null, 0xdd, null, null, null, null, null, null, 0xfc, 0xac, null, null, null, null, 0xdf, 0x00, 0x04];
const W4 = [null, null, null, null];
const ACC_REQ_BUILD = [0x80, null, 0xfc, 0x83, ...W4, 0xfc, 0xcc, ...W4, 0xfc, 0x81, ...W4, 0x00, 0xfc, 0x81, ...W4, 0xfc, 0xcc, ...W4, 0xfc, 0x81, ...W4, 0xde];
const ACC_REQ_ANSWER = [0xf8, 0x24, null, 0xfc, 0xac, ...W4, 0xf8, 0x71, 0x02, 0xfc, 0xac, ...W4, 0xf8, 0x71, 0x04, 0xfc, 0xac, ...W4, 0xf8, 0x71, 0x06, 0xfc, 0xac, ...W4, 0xf8, 0x71, 0x08,
  0xfc, 0xa8, ...W4, 0xf8, 0x51, 0x0a, 0xf8, 0x24, null, 0xfc, 0xac, ...W4, 0xf0, 0xf1];
const ACC_PROBE_SPAN = 0x100, ACC_HEAD = 0x20, ACC_REFS_SPAN = 0x200, ACC_TASK_SPAN = 0x400, ACC_INIT_SPAN = 0x100, ACC_REMAP_SPAN = 0xa0;
const accOne = (rule) => (list, what) => {
  if (list.length !== 1) throw new Error(`${rule}: ${list.length} ${what}${list.length ? ` (${list.map((x) => (typeof x === 'number' ? h8(0x50000000 + x) : JSON.stringify(x))).join(', ')})` : ''}, want one`);
  return list[0];
};
// the instructions' offsets from `from` on, a call one step, up to the first return or span bytes
export const accSteps = (img, from, span, to = from + span) => { const at = []; for (let p = from; p < to; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) { at.push(p); if (isRet(img, p)) break; } return at; };
// PER_SLOPE and PER_ROTATE (accelerometer's list above, slope and rotate), by the names slopeName and rotateName.
// `loose` (the TG-5s, accelerometerPin): PER_SLOPE's init loads its name first, for its semaphore, and ends with the
// start of its task, which it does not name (E129 0x50052b06, the start 0x50052b53, D): the start in the function that
// loads the name, by the OlyTaSt that PER_ROTATE's start calls
export function accTasks(img, kcb, rule, slopeName, rotateName, loose = false) {
  const { base } = imageBase(img), D = (o) => 0x50000000 + o, one = accOne(rule);
  const isStart = (s) => img[s - 1] === 0x18 && bytesAt(img, s - 7, [0xfc, 0xac]);
  const named = (name, taSt = null) => {
    const starts = new Set();
    for (const p of findString(img, name, { nul: true, after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0))) {
      if (taSt !== null) {
        const e = entryOf(img, p, ACC_HEAD);
        for (const s of e === undefined ? [] : accSteps(img, e, ACC_INIT_SPAN)) if (callAt(img, s)?.to === taSt && isStart(s)) starts.add(s);
        continue;
      }
      const s = [7, 5].map((n) => p - n).find((k) => callAt(img, k)?.len === p - k);
      if (img[p + 1] === 0xdc && s !== undefined && isStart(s)) starts.add(s);
    }
    const s = one([...starts], `starts of ${name}`), at = s - 7, e = entryOf(img, at, ACC_INIT_SPAN), word = u32(img, at + 2) - base, id = img[word] | img[word + 1] << 8;
    if (e === undefined) throw new Error(`${rule}: the start of ${name} at ${h8(D(at))} is in no called function`);
    return { init: D(e), start: callAt(img, s).to, main: one(taskRows(img, kcb, rule).filter((r) => r.id === id).map((r) => r.entry - 0x50000000), `static tasks ${id} of ${name}`) };
  };
  const rotate = named(rotateName), slope = named(slopeName, loose ? rotate.start : null), getters = [];
  for (let o = img.indexOf(0xf1); o >= 0; o = img.indexOf(0xf1, o + 1)) {
    const c = img[o + 1] === 0xd3 ? callAt(img, o + 2) : null;
    if (c && bytesAt(img, o + 2 + c.len, [0x82, 0xf1, 0xec, 0xf8, 0x50, 0x0a, 0x1e, 0xaa, 0x00, 0xc8])) getters.push(o);
  }
  const stored = accSteps(img, rotate.init - 0x50000000, ACC_INIT_SPAN).find((p) => bytesAt(img, p, [0xfc, 0x81])), exif = [];
  const EXIF = [0xfc, 0xa4, ...le32(stored === undefined ? 0 : u32(img, stored + 2)), 0xa0, 0x01, 0xc8, null, 0xfc, 0xa4, null, null, null, null, 0xfc, 0xdc, null, null, null, null,
    0xe0, 0xf4, 0x80, 0xca, null, 0x80, 0x01, 0xde, 0x00, 0x00, 0xfc, 0xac, null, null, null, null, 0xde];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (bytesAt(img, o, EXIF)) exif.push(o);
  const get = one(exif, 'orientation getters');
  const turns = callsWhere(img, () => true).filter((c) => c.at >= rotate.main && c.at < rotate.main + ACC_TASK_SPAN).filter((c) => img[c.at - 1] === 0x04 && bytesAt(img, c.at - 7, [0xfc, 0xcc]));
  const turn = one(turns.map((c) => c.at), 'events PER_ROTATE publishes');
  return {
    slope: { init: slope.init, main: D(slope.main), get: D(one(getters, 'gauge getters')) },
    rotate: { init: rotate.init, main: D(rotate.main), get: D(get), pose: u32(img, get + 34), index: u32(img, get + 12),
      publish: D(callAt(img, turn).to), event: u32(img, turn - 5) },
  };
}
// The request form's parts (the list above), or undefined where no copy has the form
function accRequest(img, rule) {
  const { base } = imageBase(img), D = (o) => 0x50000000 + o, one = accOne(rule), copies = findBytes(img, ACC_REQ_COPY);
  if (!copies.length) return undefined;
  const copy = one(copies, 'copies by a request'), req = u32(img, copy + 5), result = u32(img, copy + 18);
  const build = one(findBytes(img, ACC_REQ_BUILD).filter((p) => u32(img, p + 4) === req), `builders of the request ${h8(req)}`), callback = u32(img, build + 10) - base;
  const answer = one(findBytes(img, ACC_REQ_ANSWER), 'answers of a sample'), at = [3, 12, 21, 30, 39].map((o) => u32(img, answer + o + 2)), status = u32(img, answer + 53);
  if (at[1] !== at[0] + 2 || at[2] !== at[0] + 4) throw new Error(`${rule}: the answer ${h8(D(answer))} copies ${at.map(h8).join(', ')}, not three axes`);
  const reset = one(findBytes(img, [0xfc, 0xcc, null, null, 0x00, 0x00, 0xfc, 0x83, ...le32(status)]).filter((p) => callsTo(img, p).length === 1), `resets of the status ${h8(status)}`);
  // the pointers the init stores
  const set = one(loadsOf(img, (base + copy) >>> 0).filter((p) => bytesAt(img, p + 6, [0xfc, 0x81]) && bytesAt(img, p - 12, [0xfc, 0xcc]) && bytesAt(img, p - 6, [0xfc, 0x81])).map((p) => p - 12), 'stores of the copy'), counter = u32(img, set + 2);
  if (!bytesAt(img, callback, [0xfc, 0x83, ...le32(result)]) || !accSteps(img, callback, ACC_PROBE_SPAN).some((p) => (bytesAt(img, p, [0xfc, 0xa0]) || bytesAt(img, p, [0xfc, 0xa4])) && u32(img, p + 2) === counter)) {
    throw new Error(`${rule}: the request's callback ${h8(D(callback))} does not store its answer in ${h8(result)} and count in ${h8(counter)}`);
  }
  return { copy, set, words: [at[0], at[3]], enable: at[4], status, reset: D(reset), no_data: u32(img, reset + 2) };
}
// The probe form's parts (the list above: the probe, its register API, its success word and ACC_MAIN, with first the call
// in it that starts the probe), or undefined where no probe has the form
function accProbe(img, kcb, rule) {
  const D = (o) => 0x50000000 + o, one = accOne(rule), caller = (to, what) => one(callsTo(img, to), `calls of ${what} ${h8(D(to))}`), probes = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    const open = img[o + 2] === 0x85 ? callAt(img, o + 4) : null, ch = img[o + 1];
    if (!open || !bytesAt(img, o + 4 + open.len, [0x3c, 0x20, null, 0x80, ch, 0x85, null, 0x95, 0x01])) continue;
    const q = o + 4 + open.len, read = callAt(img, q + 9), r = read && q + 9 + read.len;
    if (read && bytesAt(img, r, [0xf8, 0xb8, img[q + 2], 0xa0, null, 0xc9, null])) probes.push({ at: o, ch, dev: img[o + 3], open: open.to, read: read.to, reg: img[q + 6], who: img[r + 4], next: r + 7 });
  }
  if (!probes.length) return undefined;
  const probe = one(probes, 'probes'), { ch } = probe, setup = [], writes = new Set();
  let close;
  for (const p of accSteps(img, probe.next, ACC_PROBE_SPAN)) {
    if (img[p] !== 0x80 || img[p + 1] !== ch) continue;
    const c = callAt(img, p + 2), n = img[p + 6] === 0x91 ? 1 : bytesAt(img, p + 6, [0x95, 0x01]) ? 2 : 0;
    if (c) { close = c.to; break; }
    const w = img[p + 2] === 0x85 && img[p + 4] === 0x90 && n ? callAt(img, p + 6 + n) : null;
    if (!w) throw new Error(`${rule}: the probe ${h8(D(probe.at))} loads its channel at ${h8(D(p))} for no write or close`);
    setup.push([img[p + 3], img[p + 5]]); writes.add(w.to);
  }
  if (close === undefined || writes.size !== 1) throw new Error(`${rule}: the probe ${h8(D(probe.at))} has ${writes.size} write functions and ${close === undefined ? 'no' : 'a'} close, want one of each`);
  // its success word, and ACC_MAIN
  const wrap = caller(probe.at, 'the probe'), start = caller(wrap, 'the probe\'s wrapper'), after = start + callAt(img, start).len;
  if (!bytesAt(img, after, [0x1c, 0xa0, 0x00, 0xc9, null, 0x85, 0x01, 0xfc, 0x87])) throw new Error(`${rule}: ${h8(D(start))} stores no 1 on the probe's success`);
  const first = caller(start, 'the probe\'s start'), main = taskRunningTo(img, kcb, [first], ACC_HEAD, rule, 'the call of the probe\'s start');
  return { first, main, probed: u32(img, after + 9), reg: { open: D(probe.open), read: D(probe.read), write: D([...writes][0]), close: D(close) }, dev: [ch, probe.dev], who_am_i: [probe.reg, probe.who], setup };
}
export function accelerometer(img, kcb) {
  const rule = 'accelerometer', { base } = imageBase(img), D = (o) => 0x50000000 + o, one = accOne(rule);
  const steps = (from, span) => accSteps(img, from, span);
  const probe = accProbe(img, kcb, rule), request = probe ? undefined : accRequest(img, rule);
  if (!probe && !request) return undefined;
  // ACC_MAIN's loop: in the probe form in the task itself, in the request form by the pointer the init stores
  const loop = [], isLoop = (p) => bytesAt(img, p, [0xfc, 0xa0]) && bytesAt(img, p + 6, [0xf0, 0xf0]);
  if (probe) { for (let p = probe.first; p < probe.first + ACC_PROBE_SPAN; p++) if (isLoop(p)) loop.push(p); } else for (const w of wordsOf(img, u32(img, request.set + 20))) if (isLoop(w - 2)) loop.push(w - 2);
  const copyLoad = one(loop, 'calls through a word in ACC_MAIN'), slot = u32(img, copyLoad + 2);
  const main = probe ? probe.main : D(one(taskRows(img, kcb, rule).map((r) => r.entry - 0x50000000).filter((e) => e < copyLoad && copyLoad - e <= 2 * ACC_HEAD), 'static tasks at the call through the copy\'s word'));   // (a return lies between)
  let b = copyLoad + 8;
  while (b < copyLoad + ACC_HEAD && img[b] !== 0xc8 && img[b] !== 0xc9) b += insnLength(img[b], img[b + 1]);
  const good = img[b] === 0xc9 ? b + 2 : b + (img[b + 1] << 24 >> 24), correct = callAt(img, good);
  if (b >= copyLoad + ACC_HEAD || !correct) throw new Error(`${rule}: ACC_MAIN ${h8(main)} calls no correction where the copy answers 0`);
  const waitOf = (p) => { const c = img[p] === 0x80 ? callAt(img, p + 2) : null; return c ? { ms: img[p + 1], end: p + 2 + c.len } : null; };
  const before = [7, 5].map((n) => waitOf(copyLoad - n - 2)).find((w) => w?.end === copyLoad);
  const cycle = before ?? steps(good + correct.len, ACC_PROBE_SPAN).map(waitOf).find((w) => w && (img[w.end] === 0xcc || img[w.end] === 0xca));
  if (!cycle) throw new Error(`${rule}: ACC_MAIN ${h8(main)} waits for no cycle`);
  // the module init
  const sets = [];
  for (const p of wordsOf(img, slot)) if (bytesAt(img, p - 8, [0xfc, 0xcc]) && bytesAt(img, p - 2, [0xfc, 0x81]) && bytesAt(img, p - 20, [0xfc, 0xcc]) && bytesAt(img, p - 14, [0xfc, 0x81])) sets.push(p - 20);
  const set = one(sets, 'stores of the copy\'s word'), counter = u32(img, set + 2), copy = u32(img, set + 14) - base;
  const device = [7, 5].map((n) => set - n).find((p) => callAt(img, p)?.len === set - p), init = device === undefined ? undefined : entryOf(img, device, ACC_HEAD);
  if (init === undefined || copy < 0 || copy >= img.length) throw new Error(`${rule}: the store at ${h8(D(set))} follows no device part's call in a module init, or its copy is not in the image`);
  // the copy's words
  const loads = steps(copy, ACC_PROBE_SPAN).filter((p) => bytesAt(img, p, [0xfc, 0xac])).slice(0, 4).map((p) => u32(img, p + 2));
  if (probe && (loads.length !== 4 || loads[1] !== loads[0] + 2 || loads[2] !== loads[0] + 4 || !steps(copy, ACC_HEAD).some((p) => bytesAt(img, p, [0xfc, 0xa4]) && u32(img, p + 2) === counter))) {
    throw new Error(`${rule}: the copy ${h8(D(copy))} loads ${loads.map(h8).join(', ')}, not three axes and a temperature after the counter ${h8(counter)}`);
  }
  // the pose references
  const callees = (from, span) => steps(from, span).map((p) => callAt(img, p)?.to).filter((t) => t !== undefined);
  const poses = [];
  for (const f of new Set(callees(set, ACC_INIT_SPAN).flatMap((t) => callees(t, ACC_INIT_SPAN)))) {
    const at = [];
    for (let p = f; p < f + ACC_REFS_SPAN; p++) if (img[p] === 0x2c && img[p + 1] === 0 && (img[p + 2] === 0x40 || img[p + 2] === 0xc0) && bytesAt(img, p + 3, [0xfc, 0x83])) at.push(u32(img, p + 5));
    const lo = Math.min(...at);
    if (new Set(at).size === 17 && Math.max(...at) === lo + 34) poses.push(lo);
  }
  const refs = one(poses.map((v) => ({ refs: h8(v), v })), 'functions of the pose references').v;
  // the two tasks beside it, by their names, and the remap's table
  const { slope, rotate } = accTasks(img, kcb, rule, 'PER_SLOPE_TSK', 'PER_ROTATE_TSK'), slopeMain = slope.main - 0x50000000;
  const axes = one([...new Set(callsWhere(img, () => true).filter((c) => c.at >= slopeMain && c.at < slopeMain + ACC_TASK_SPAN).map((c) => c.to))].filter((t) => bytesAt(img, t, [0xfc, 0xa4])).filter((t) => [4, 8].every((k) => {
    for (let p = t + 6; p < t + ACC_REMAP_SPAN; p++) if (bytesAt(img, p, [0xfc, 0xa4]) && u32(img, p + 2) === u32(img, t + 2) + k) return true;
    return false;
  })), 'remaps PER_SLOPE calls');
  // the heap's pool 2
  const pools = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    const g = img[o + 1] === 2 ? callAt(img, o + 2) : null, put = g ? o + 5 + g.len : 0, r = g && bytesAt(img, put - 3, [0xdf, 0x00, 0x04, 0x80, 0x02]) ? callAt(img, put + 2) : null;
    if (!r || !bytesAt(img, put + 2 + r.len, [0xdf, 0x00, 0x04])) continue;
    for (const p of steps(g.to, HEAP_INDEX_SPAN)) {
      const t = bytesAt(img, p, [0xfc, 0xdd]) ? u32(img, p + 2) - base : -1, [s0, s1, s2] = t >= 0 && t + 12 <= img.length ? [0, 4, 8].map((k) => u32(img, t + k)) : [];
      if (s0 >= 64 && s0 < s1 && s1 < s2 && s2 < 0x10000) { pools.push({ get: D(o), put: D(put), bytes: s2 }); break; }
    }
  }
  return {
    ...(request && { form: 'request' }), init: D(init), device: D(device), ptrs: [u32(img, set + 8), slot], main, ...(probe && { probed: probe.probed, reg: probe.reg,
      dev: probe.dev, who_am_i: probe.who_am_i, setup: probe.setup }), cycle_ms: cycle.ms,
    copy: D(copy), correct: D(correct.to), words: probe ? [loads[0], loads[3]] : request.words,
    ...(request && { enable: request.enable, status: request.status, no_data: request.no_data, reset: request.reset }), counter, refs, axes: u32(img, axes + 2), slope, rotate,
    pool: one(pools.filter((x) => !pools.some((y) => y.put === x.get)), 'pairs of pool 2\'s get and release'),
  };
}

// The firmware heap's three pools, [[limit, block]] in bytes: malloc (its place, disassembly notation) takes the first
// pool whose limit the request does not exceed, `cmp <limit>,d0; bhi <next>` three times, and every request gets that
// pool's whole block. After each compare it loads what names the pool, then all three run into one call. Three forms:
// - an index, `clr d0` / `mov 1,d0` / `mov 2,d0`; the callee loads the table of the block sizes, `mov <table>,a1`, a
//   run-time address of three words (E143 0x50002fdc, 0x5000319c, 0x60029908; the E143 family, E144, E148, E139,
//   E137, E142, E140 and E145, D);
// - the pool's own get, `mov <function>,a0`, which turns the block's index into its address, `udf00 <block>,Dn; add
//   <pool>,Dn` (E125 0x500021de: 0x5000247b, 0x5000260b, 0x5000255c; E129, E132 and the E118 family, D);
// - an id word, `mov 0x10001,d0`, 0x10002 and 0x10004 (the high half 2 names the uncached pools). The callee takes the
//   heap's lock and hands the word to the get, `mov a2,d0; call` (E134 0x500021ae: 0x500023de, 0x50002463; E130
//   0x500022d9: 0x500024fb, 0x50002580; E133 0x50002353: 0x50002575, 0x500025fa). The get loads the limit of the id's
//   low half, `mov <limit>,Dn` once each in the pools' order, and the block's address is the index times that and 64:
//   `add 64,Dn; udf00 Dm,Dn` (E134 0x500025cf, E130 0x500026c9, E133 0x50002743, D).
// A block is 64 bytes longer than its pool's limit on each of the 19 (X, test/test_scpok.mjs)
export const HEAP_POOLS = 3, HEAP_GET_SPAN = 0xa0, HEAP_INDEX_SPAN = 0x40, HEAP_ID_SPAN = 0x180, HEAP_IDS = [0x10001, 0x10002, 0x10004];
// The play module's start (fact 'play.tasks', src/lab/playmod.mjs H-PLAYSTART; docs/hle-gaps/4.8.md 4.8.11, 4.8.18):
// USTART5 starts its six tasks one after the other, each as `movhu (W),d0; exth d0; call OlyTaSt` (fc ac W, 18, a
// 7-byte call) and then logs it by name, `mov <name>,a0` (fc dc) 14 bytes after the movhu, the names the six
// NUL-terminated strings of PLAY_TASK_NAMES (E143 0x501e9f10..0x501e9fab, the names from 0x602c55b8; E146
// 0x501f0514.., E147 0x501f82e4.., each start PLAY_START_STEP bytes after the one before, D). Returns [[W, name]] in
// that order (W the task's id word, run-time), or undefined where no name's string is loaded so; throws where a name
// has not one such load, the starts are not consecutive or call two functions. The bodies before the OM-1 have the same
// sequence (D, all 16; docs/model-survey.md finding 193): six starts on the E144 family, the first four alone on the E118
// family (E118 0x50176e8c.., E122 0x5018704d.., E120 0x5016c88b..), whose module has no PLAY_DECODE and no PLAY_LOADDRAW
// (E118's PLAY_LOAD decodes, 0x50b1638e, and PLAY_IMAGE scales, 0x50b16cb2); any other set of names is refused.
export const PLAY_START = [0xfc, 0xac, null, null, null, null, 0x18, 0xdd], PLAY_START_NAME = 14, PLAY_START_STEP = 0x1b, PLAY_TASKS_SMALL = 4;

// The serial driver's register addresses by controller index, [table, stride], from its receive enable `extbu d0;
// udfu01 N,d0; mov d0,a0; add TABLE,a0; mov (a0),a1; mov (a0),a0; mov (a0),d0; or 0x100,d0; mov d0,(a1)` (E148
// 0x600729c0 at run time, D); rule names the asking rule in the error
const SIO_ROW = [[0x14, 0xf9, 0x14], [0xf1, 0xe0, 0xfc, 0xd0], [0xf0, 0x04, 0xf0, 0x00, 0x70, 0xfa, 0xe4, 0x00, 0x01, 0x61]];
export function sioRegs(img, rule) {
  const rows = [];
  for (let p = img.indexOf(0x14); p >= 0 && p + 22 <= img.length; p = img.indexOf(0x14, p + 1)) {
    if (bytesAt(img, p, SIO_ROW[0]) && bytesAt(img, p + 4, SIO_ROW[1]) && bytesAt(img, p + 12, SIO_ROW[2])) rows.push([u32(img, p + 8), img[p + 3]]);
  }
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} receive enables of the serial driver, want one`);
  return rows[0];
}
