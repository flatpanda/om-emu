// Facts of a build read from its firmware by a rule, as pure functions of the bytes (no model state: this module
// imports nothing from model.mjs, so bin/port.mjs and the tests can run each rule on any body). readFacts runs them
// all for one body: bin/port.mjs writes its result as src/fw/ports.mjs FACTS[code], and test/test_facts.mjs checks the
// rules against values found without them. readPlacedFacts runs the rules that also need an E143 function's place in
// the build (the port's), which bin/port.mjs adds to FACTS[code].
import { insnLength } from '../core/cpu.mjs';
import {
  RESET_HEAD, BASE_PAGE_OFFSET, cached, alias, HEAD_COPY_MODE, FLASH_VIEW, RES_TABLES_SPAN, RES_SUB_SPAN,
  INDEX_READ, LOADER_SPAN, GUI_TAKE_E143, GUICALLER_E143, GUI_TASK_E143, STATE_LOG_E143, STATE_TABLE_E143,
  SET_CONNECT_E143, GUI_TOUCH_SET_E143, GUI_SCREEN_RECORD_E143,
  MODULE9_OUTLINE_E143, MODULE9_PAIR_E143, PALETTE_RESEND_E143, DISPLAY_SYNC_SEND_E143, SYNC_SEND_E143, RESEND_RETURN_E143,
  MENU_STATE_NAMES, ICON_RETURN_E143, ICON_TABLE_E143, ICON_AUX_E143, FONT_ATTRS_E143, API_METHODS_E143, API_OBJECT_E143, GUI_DEVICES_E143,
  GPI_TEXT_CALLBACK_E143, DISPLAY_TASK_INIT_E143, THROUGH_E143, OLYQEWR_E143, VSC_LEVEL_WORDS, CBS_E143, ERRLOG_E143,
  HANDLER_TABLE_E143, IPI_DESC_E143, IPI_REGS_E143, IPI_POST_E143, MUTEX_E143,
  LEVEL_POST_RETURN_E143, LEVEL_FUNC_E143, KCB0_E143, INIT_TASK_E143, OLYQERD_E143, DISPLAY_LOOP_E143, DISPLAY_REPLIES_E143,
  UI_IN_E143, UI_INJECT_E143, UI_IN_FLAG_E143, UI_IN_POST_E143, UI_IN_SINK_E143, POWER_OFF_E143, POWER_LATER_E143, POWER_SLEEP_E143,
  TOUCH_INIT_E143, TOUCH_TASK_E143, TOUCH_TASK_ID_E143, OLYTAST_E143, OLYEVWT_E143, TP_FLAG_E143,
  WUP_TSK_E143, OLYTAWU_E143, TSND_DTQ_E143, DB_INIT_E143, FLASH_SAVE_E143, DB_SAVE_RETURN_E143,
  SETTING_GET_E143, SETTING_SET_E143, DIAL_INIT_E143, DIAL_TABLE_PTR_E143, TOUCH_E143, TOUCH_WALK, TP_OPEN_E143, TP_MASK_E143, TP_MASK_WORD_E143,
  LENS_COMMAND_QUEUE_E143, LENS_DRIVER_E143, LENS_APERTURE_E143, LENS_STATE_E143, LENS_FOCAL_NOW_E143, LENS_RECORD_E143,
  FACE_COLOUR_SET_E143, SHOOTING_E143,
  SHOTS_QUERY_E143, AD_E143, SECTION_SWITCH, STORAGE_LIB, MEDIA_STATUS_E143, MOUNT_STATE_E143, REC_FILE_E143,
  REC_IMAGE_E143, IMGPRO_UNIT_E143, DUAL_SLOT_E143, TAKE_API_POST_E143, TAKE_SEND_E143, TAKE_CONTROL_40_E143,
  TAKE_FUNC29_E143, TAKE_API_E143, TAKE_PACKET_KEEP_E143, TAKE_EVENT_POST_E143, TAKE_REPLY_E143,
  TAKE_MAIN_E143, TAKE_COMMANDS, TAKE_COMPLETE_POST_E143, TAKE_COMPLETE_KEEP_E143, AF_RESULT_CB_E143, AF_RESULT_OK_E143,
  AF_RESULT_NG_E143, AF_PUBLISH_E143, AF_TAKE_CB_E143, HALF_AF_TEST_E143, HALF_AF_STAR_E143, HALF_AF_PROP_GET_E143,
  TAKE_FREE_E143, TAKE_FREE_COPY_E143, TAKE_FREE_HANDLE_E143,
  TAKE_FREE_POST_E143, MODULE_EVENT_POST_E143, MOVIE_SETUP_E143, MOVIE_COPY_OUT_E143, MOVIE_RATE_GETTER_E143,
  MOVIE_RATE_CODES_E143, MOVIE_RATE_TABLE_E143, MOVIE_INCREMENT_E143, MOVIE_START_POST_E143, MOVIE_STOP_POST_E143,
  MOVIE_RATE_CODES, MOVIE_RATES, MOVIE_SECOND_E143, MOVIE_REC_SET_E143, MOVIE_TIMECODE_E143, MOVIE_FRAME_FILE_E143, MOVIE_FILE_E143, MOVIE_DRIVE_E143,
  MOVIE_LEAST_E143, MOVIE_SETTINGS_E143, MOVIE_TC_E143, MOVIE_DROP_E143, TAKE_COPY_E143, TAKE_FILL_E143, AF_MKNT_E143, BROKER_E143, FUNC_DIRECT_E143,
  dramSize, COMPONENT_GETTER_E143, STILL_CONVERT_E143, STILL_WRAPPER_E143, ENLARGE_CONVERT_E143, AE_INTERP, AE_INIT_E143, AE_PLAN_E143, AE_RESULT_IDS,
  FRAME_PERIOD_E143, HW_TIMER_INIT_E143, HW_TIMER_PTR_E143, K_CRT_CALL_E143, K_CRT_134D_E143,
  TAKE_FRAME_E143, FRAME_MODE_SET_E143, AF_UPLOAD_E143, PROP_DEVICE_SITES_E143, EVF_PROP_VALUE,
  MDET_E143, API_SEND_RETURN_E143, API_TARGETS_E143, API_TARGETS_MORE, API_DUMMY_TARGET, REGISTRY_INIT_E143, STORE_SAVE_E143, NAND_WRITE_E143, K_CFLUSH_E143, PC_PD_NAME, PLAY_TASK_NAMES, PLAY_DECODE_E143, PLAY_ISSUE_E143, REACTIVE_VT_E143,
} from './facts-const.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
export * from './facts-const.mjs';

const s32 = (b, o) => u32(b, o) | 0;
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
// exactly once in the block's first 0x400 bytes (X, all 32 unpacked bodies; D, e.g. E143 0x50000082 -> 0x600210c5,
// E144 0x500000b6 -> 0x600210f9, E129 0x500000b6 -> 0x604000f9). The target lies in the copy's first page and the
// copy starts at page offset 0x020: base = (target & ~0xfff) | 0x020, which gives bin/fw-survey.mjs's statistical
// base on all 32 (X). Why 0x020: the 32-byte container head before the body at a 64 KiB-aligned flash load (I).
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

const UTF8_ENC = new TextEncoder();
const bytesAt = (b, o, pat) => o >= 0 && o + pat.length <= b.length && pat.every((x, k) => x === null || b[o + k] === x);
// a ret or a retf (df / de, three bytes: a rule's "after a return" looks three bytes back); rets (f0 fc), which no
// rule has met at a function's end, is not counted
const isRet = (img, o) => img[o] === 0xdf || img[o] === 0xde;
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
const findBytes = (img, pat) => {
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
const findString = (img, str, { nul = false, after = false } = {}) => {
  const at = findBytes(img, UTF8_ENC.encode(nul ? str + '\0' : str));
  return after ? at.filter((o) => img[o - 1] === 0) : at;
};
const hasString = (img, str) => findString(img, str).length > 0;
// the value a `mov imm32,Rn` (fc cc..cf: Dn, fc dc..df: An) at p loads, or null; the offsets of the loads of v
const loadAt = (img, p) => (p >= 0 && p + 6 <= img.length && img[p] === 0xfc && (img[p + 1] & 0xec) === 0xcc ? u32(img, p + 2) : null);
const loadsOf = (img, v) => findBytes(img, [0xfc, null, ...wordBytes(v)]).filter((p) => loadAt(img, p) === v);
// the offsets of the words (u32, any alignment) that hold v
const wordsOf = (img, v) => findBytes(img, wordBytes(v)).filter((p) => u32(img, p) === v);
// the offsets of the `movhu (abs32),Dn` loads (fc ac..af) of word (null: of any word): of d0 only, or with anyReg,
// of any Dn
const halfLoads = (img, word, anyReg = false) => {
  const isLoad = (p) => (anyReg ? img[p + 1] & 0xfc : img[p + 1]) === 0xac;
  if (word !== null) return findBytes(img, [0xfc, null, ...wordBytes(word)]).filter((p) => isLoad(p) && u32(img, p + 2) === word);
  const at = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) if (isLoad(p)) at.push(p);
  return at;
};
// the calls (callAt) whose callee's offset want(to) accepts, as {at, len, to}, in the order of at; callsTo: the
// offsets of the calls of the offset to. An image's calls are found once (callScan; the rules do not change an image)
const callScans = new WeakMap();
function callScan(img) {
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
const callsWhere = (img, want) => {
  const { at, len, to } = callScan(img), out = [];
  for (let i = 0; i < at.length; i++) if (want(to[i])) out.push({ at: at[i], len: len[i], to: to[i] });
  return out;
};
const callsTo = (img, to) => callsWhere(img, (t) => t === to).map((c) => c.at);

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

// The OSD palettes' entry setter (src/fw/strict-allow.mjs: a stock store into the image's code sections), set(palette
// d0, entry d1, colour a0): `exthu d0; asl2 d0; mov TABLE,a1; mov (d0,a1),a1; exthu d1; mov (4,a1),a1; asl2 d1; mov
// a0,(d1,a1); retf` (E143 0x510bb065, TABLE 0x603708ec; E142 0x50cf0bbe, 0x61fc1644, D). Found once on each of the 16
// E143- and E144-family bodies and on none of the three E118-family ones (X, a byte scan of the 19 images). TABLE's
// row n points to palette n's object {count, words, ...}, its count words right before it (words + 4 count = the
// object, count 256); row 0 is null and the rows run to the next null one: 130 palettes on E143, E146 and E147, 136 on
// E148, 61 on E144, 60 on E139, 59 on the ten others, every one of them inside the block (X). img is the run-time image
// (src/fw/expand.mjs: on the E144 family TABLE lies in a preload row's copy). The setter checks neither index (D), so
// what stock code gives it is palettes' words alone, and a store of it elsewhere is a caller's error. Returns {at,
// store (the store's address), table (disassembly notation but table), palettes: [[lo, hi)] run-time, in address
// order}, or null where the build holds no such setter; throws for two, or for a table without a palette in row 1.
const PALETTE_SET = [0x1c, 0x54, 0xfc, 0xdd, null, null, null, null, 0xf3, 0x91, 0x1d, 0xf8, 0x25, 0x04, 0x55, 0xf3, 0xc5, 0xde, 0x00, 0x00];
const PALETTE_WORDS = 256;
export function paletteSetter(img) {
  const at = oneAt(img, PALETTE_SET, 'paletteSetter', 'palette setters');
  if (at === null) return null;
  const { base } = imageBase(img), table = u32(img, at + 4), palettes = [];
  const word = (a) => (a >= base && a + 4 <= base + img.length ? u32(img, a - base) : null);
  for (let n = 1; ; n++) {
    const object = word(table + 4 * n), count = object ? word(object) : null, words = object ? word(object + 4) : null;
    if (count !== PALETTE_WORDS || words === null || words < base || words + 4 * count !== object) break;
    palettes.push([words, object]);
  }
  if (!palettes.length) throw new Error(`paletteSetter: row 1 of ${h8(table)} (the setter at ${h8(0x50000000 + at)}) names no palette of ${PALETTE_WORDS} words`);
  return { at: 0x50000000 + at, store: 0x50000000 + at + 15, table, palettes: palettes.sort((a, b) => a[0] - b[0]) };
}
// The menu page whose list a page's opening edits in place (src/fw/strict-allow.mjs): the opening tests the page's id
// (E139 67 at 0x50e997b1), takes the page's list, and where a value is 10003 sets its item 4 to the halfwords 4 and
// 196, else clears them: `cmp 10003,d0; bne; mov d3,a0; mov (a0),a0; mov 196,d0; movhu d0,(34,a0); .. mov 4,d0; bra;
// .. clr d0; movhu d0,(34,a0); ..; movhu d0,(32,a0)` (E139 0x50e997b7, D). Found once on nine bodies, E144, E139, E134,
// E137, E142, E140, E125, E133 and E130, on none of the ten others (X, a byte scan of the 19 images). The list is a
// static table in a section of the block, and it is named by word +20 of the page's 24-byte row {id, .., .., 0, ..,
// list} in a static page table: the rows with that id whose list's item 4 holds the word 0x00c40004, the value the
// opening sets, are three on E144, E139 and E134, one in each of three page tables, and two on the six others (X). On
// E144, E139 and E134 the code before it also points the row at another list and back, `mov (12,sp),a0; mov (a2),d0;
// mov (1280,a0),a0; mov d0,(20,a0); bra` .. `mov (12,sp),a0; mov (1284,a0),a1; mov (1280,a0),a0; mov a1,(20,a0)`
// (E139 0x50e98676, 0x50e98694, D). img: the image expanded in place. Returns {at, id, items: {stores: [the three
// stores], ranges: [[lo, hi)] the item's word in each list}, rows: {stores: [the two], ranges: the rows' word +20} or
// null}, or null where the build holds no such code; throws for two, or for one without such a row. (The two branches'
// displacements are left open.)
// E145, E129 and E132 have the opening's other form at the same place of the same function: `cmp 10002,d0; beq` to the
// next instruction, then the clearing half alone, `mov d3,a0; mov (a0),a0; clr d0; movhu d0,(34,a0); ..; movhu
// d0,(32,a0); bra` (E145 0x50dd5860, id 65; E129 0x50d92aca and E132 0x50da6be2, id 63; D), once each and on none of
// the 16 others (X). Their lists hold item 4 as 0 already, between the 0x00c00004 and 0x00c50004 items 3 and 5 have on
// all twelve bodies, so the stock store changes nothing; two rows each, a third match in a table of another kind being
// told apart by its word +12 (X).
const PAGE_ITEM = [0xfa, 0xc8, 0x13, 0x27, 0xc9, null, 0xf1, 0xec, 0xf0, 0x00, 0x2c, 0xc4, 0x00, 0xf8, 0x70, 0x22, 0xf1, 0xec, 0xf0, 0x00, 0x80, 0x04, 0xca, null,
  0xf1, 0xec, 0xf0, 0x00, 0x00, 0xf8, 0x70, 0x22, 0xf1, 0xec, 0xf0, 0x00, 0xf8, 0x70, 0x20];
const PAGE_LIST = [0x5c, 0x0c, 0x72, 0xfa, 0x20, null, null, 0xf8, 0x10, 0x14, 0xca, null, ...Array(18).fill(null), 0x5c, 0x0c, 0xfa, 0x24, null, null, 0xfa, 0x20, null, null, 0xf8, 0x34, 0x14];
const PAGE_ITEM_CLEAR = [0xfa, 0xc8, 0x12, 0x27, 0xc8, 0x02, 0xf1, 0xec, 0xf0, 0x00, 0x00, 0xf8, 0x70, 0x22, 0xf1, 0xec, 0xf0, 0x00, 0xf8, 0x70, 0x20, 0xca, null];
const PAGE_ITEM_WORD = 0x00c40004, PAGE_ITEM_3 = 0x00c00004, PAGE_ITEM_5 = 0x00c50004;
export function pageItem(img) {
  const both = oneAt(img, PAGE_ITEM, 'pageItem', 'page item edits'), clear = oneAt(img, PAGE_ITEM_CLEAR, 'pageItem', 'page item clears');
  if (both !== null && clear !== null) throw new Error('pageItem: both forms of the page item edit');
  const at = both ?? clear, item4 = both !== null ? PAGE_ITEM_WORD : 0;
  if (at === null) return null;
  if (!bytesAt(img, at - 6, [0xa5, null, 0xc9, null, 0x58])) throw new Error(`pageItem: no 'cmp id,d1; bne; mov (d8,sp),d0' before ${h8(0x50000000 + at)}`);
  const { base } = imageBase(img), id = img[at - 5], items = [], rows = [];
  for (let o = 0; o + 24 <= img.length; o += 4) {
    if (img[o] !== id || u32(img, o) !== id || u32(img, o + 12) !== 0) continue;
    const list = u32(img, o + 20) - base;
    if (list < 0 || list + 44 > img.length || u32(img, list + 32) !== item4 || u32(img, list + 24) !== PAGE_ITEM_3 || u32(img, list + 40) !== PAGE_ITEM_5) continue;
    items.push([base + list + 32, base + list + 36]); rows.push([base + o + 20, base + o + 24]);
  }
  if (!rows.length) throw new Error(`pageItem: no page row {${id}, .., list} whose list's item 4 is ${h8(item4)}`);
  const dis = (o) => 0x50000000 + o, l = oneAt(img, PAGE_LIST, 'pageItem', 'page list edits'), order = (r) => r.sort((a, b) => a[0] - b[0]);
  return { at: dis(at), id, items: { stores: (both !== null ? [13, 29, 36] : [11, 18]).map((k) => dis(at + k)), ranges: order(items) },
    rows: l === null ? null : { stores: [dis(l + 7), dis(l + 40)], ranges: order(rows) } };
}
// The block's own `.data` where the boot leaves it inside the run-time image (src/fw/strict-allow.mjs): the reset
// head's copies that lie between section 1's loaded end and section 2's start, [{at, start, end}]. On the E143 family
// they are three, in place (E143 0x6034d000..0x60379fc0, 0x60391800..0x60398bd4, 0x6039a000..0x603ad6d4, copied at
// 0x50000178, 0x5000019b and 0x500001ba, D), and stock code names them in its own stores: `mov / movbu / movhu
// Rn,(abs32)` into them 4451, 199 and 4 times on E143, 4513, 199 and 4 on E146, 4550, 199 and 4 on E147 (X, a byte
// scan), against none into the head's last copy and one to five byte matches in the 0xef000 bytes of its first. The
// E144 and E118 families' heads copy the rows from the same place in the block out to RAM (resetHead's preload), so
// there it is []; so it is where the build has no section loader the rule reads.
export function inPlaceData(img) {
  const f = sectionLoader(img);
  if (f === null) return [];
  const { base } = imageBase(img), end1 = u32(img, f.ends[0] - base), start2 = u32(img, f.table + 12 - base);
  return headCopies(img).copies.filter((c) => c.dst >= end1 && c.dst + c.len <= start2).map((c) => ({ at: c.at, start: c.dst, end: c.dst + c.len }));
}

// CPU 0's data cache as the kernel's flush walks it (src/core/dcache.mjs A-DCACHE; E143 0x5004e68a, D): with the cache
// off in the word 0x8070 the flush reads two areas word by word, `mov 0x28a00000,a0; clr dN; mov 1024,dM; setlb; mov
// (a0),..; ..; inc4 a0; ..; lcs` and the same from 0x28a80000: 4 KiB each, two ways (I: the areas are the ways' purge
// windows). On the 16 E143- and E144-family bodies it then writes one word to every 16th byte of 0x28900000..
// 0x28901000 and of 0x28980000..0x28981000 (E143 0x5004e76c, `mov d1,(a0); add 16,a0; cmp END,a0; lcs`), a tag a line
// (I); the three E118-family ones end without it. One flush on each of the 19 images, 1,024 words an area on all (X, a
// byte scan). Returns {at, ways, kib, line (null without the tag loops)}, or null where the build holds no such loop;
// throws for two, for one way alone, or for loops that differ.
const CACHE_PURGE = [[0xfc, 0xdc, 0x00, 0x00, 0xa0, 0x28], [0xfc, 0xdc, 0x00, 0x00, 0xa8, 0x28]];
const CACHE_TAGS = [[0xfc, 0xdc, 0x00, 0x00, 0x90, 0x28, 0xfc, 0xcd, null, null, null, null, 0xdb, 0x64, 0x20, null, 0xfc, 0xd8, null, null, 0x90, 0x28, 0xd4],
  [0xfc, 0xdc, 0x00, 0x00, 0x98, 0x28, 0xdb, 0x64, 0x20, null, 0xfc, 0xd8, null, null, 0x98, 0x28, 0xd4]];
export function dcacheFlush(img) {
  const ways = CACHE_PURGE.map((p) => oneAt(img, p, 'dcacheFlush', 'purge loops of one area')), tags = CACHE_TAGS.map((p) => oneAt(img, p, 'dcacheFlush', 'tag loops of one area'));
  if (ways[0] === null && ways[1] === null) return null;
  if (ways[0] === null || ways[1] === null || (tags[0] === null) !== (tags[1] === null)) throw new Error('dcacheFlush: a loop over one way alone');
  const at = ways[0], u16 = (o) => img[o] | img[o + 1] << 8;
  if ((img[at + 7] & 0xfc) !== 0x2c || img[at + 10] !== 0xdb) throw new Error(`dcacheFlush: no 'clr dN; mov COUNT,dM; setlb' at ${h8(0x50000000 + at + 6)}`);
  const way = 4 * u16(at + 8);
  if (tags[0] !== null && (img[tags[0] + 15] !== img[tags[1] + 9] || tags.some((o, k) => u16(o + [18, 12][k]) !== way))) throw new Error('dcacheFlush: the tag loops do not cover the ways the purge loops read');
  return { at: 0x50000000 + at, ways: 2, kib: 2 * way / 1024, line: tags[0] === null ? null : img[tags[0] + 15] };
}

// The address of the board's core byte (src/fw/board.mjs core_byte, which the lab's core-id getter returns): the
// operand of the one getter `movbu (abs32),d0; retf` (fc a8 abs32 de 00 00) whose abs32 lies in the SRAM sram..sram +
// size (E144 0x5000276d: movbu (0x8ff00198),d0, D; one per body on the E144 and E118 families, X). Throws unless
// exactly one.
export function coreByte(img, sram, size) {
  const hits = [];
  for (let o = img.indexOf(0xfc); o >= 0 && o + 9 <= img.length; o = img.indexOf(0xfc, o + 1)) {
    if (img[o + 1] !== 0xa8 || img[o + 6] !== 0xde || img[o + 7] !== 0 || img[o + 8] !== 0) continue;
    const a = u32(img, o + 2);
    if (a >= sram && a < sram + size) hits.push({ at: o, a });
  }
  if (hits.length !== 1) throw new Error(`coreByte: ${hits.length} 'movbu (abs32),d0; retf' getters of the SRAM ${h8(sram)}+0x${size.toString(16)}, want 1${hits.length ? ': ' + hits.map((h) => `${h8(0x50000000 + h.at)} -> ${h8(h.a)}`).join(', ') : ''}`);
  return hits[0].a;
}

// The interrupt vectors' page (src/fw/board.mjs vector_page, the high half an accepted interrupt's vector takes over
// its IVAR's low half, src/core/cpu.mjs execInterrupt): the high half of the level slots' run-time addresses the
// vector init loads, seven `mov imm32,Dn; movhu Dn,(0x80LL)` (fc cc+n imm32 03+4n 4L 80) for levels 0..6 in a row,
// then the last one's whole word to `(0x801c)` (01+4n 1c 80). E143's vector init writes 0x60030020..0x60030080
// (0x5000f09b..0x5000f0da, called by reset at 0x500001ec, D); E144's and E133's reset heads write them inline at
// 0x5000006c..0x500000ab, E144's in page 0x6003, E133's in 0x6041 (D). One such run on the E143 family; three on the
// E144 and E118 families, the reset head's first, and two later ones in other pages (E133 0x6043, 0x604b) in code past
// the head that sets its own stack and interrupt registers (E133 0x50006067..0x5000609c, D) and that the lab does not
// run; which CPU runs it is not read. The first run's page holds the level slots the port places on every ported
// body (X). Which register gives the core the high half is not known (docs/om1-intc-timer-spec.md A-VEC). Returns the
// page; throws where no run is found or the run's seven words lie in more than one page.
const IVAR_RUN = 7, IVAR_PAIR = 9;
export function vectorPage(img) {
  const pairAt = (o, level) => {
    const n = img[o + 1] - 0xcc;
    return img[o] === 0xfc && n >= 0 && n < 4 && img[o + 6] === 0x03 + 4 * n && img[o + 7] === 4 * level && img[o + 8] === 0x80 ? n : -1;
  };
  for (let o = img.indexOf(0xfc); o >= 0 && o + IVAR_RUN * IVAR_PAIR + 3 <= img.length; o = img.indexOf(0xfc, o + 1)) {
    const regs = Array.from({ length: IVAR_RUN }, (_, level) => pairAt(o + level * IVAR_PAIR, level));
    const last = o + IVAR_RUN * IVAR_PAIR, n = regs[IVAR_RUN - 1];
    if (regs.includes(-1) || img[last] !== 0x01 + 4 * n || img[last + 1] !== 0x1c || img[last + 2] !== 0x80) continue;
    const pages = new Set(regs.map((_, level) => u32(img, o + level * IVAR_PAIR + 2) & 0xffff0000));
    if (pages.size !== 1) throw new Error(`vectorPage: the IVAR run at ${h8(0x50000000 + o)} loads the pages ${[...pages].map(h8).join(', ')}, want one`);
    return [...pages][0] >>> 0;
  }
  throw new Error('vectorPage: no run of the seven IVAR stores and the store to (0x801c)');
}

// The resource API's tables as USTART_L's loader reads them from the NAND (src/lab/resnand.mjs H-RESINIT, S-RESNAND;
// docs/hle-gaps/4.5.md 4.5), read from the loader's own bytes at `loader` (disassembly notation; MODELS res_nand.loader).
// The loader (E143 0x501a8ca0, E146 0x501ada65, E147 0x501b5a59, D) clears three words, the second res_read's type-2
// last entry (`clr d0; mov d0,(abs32) x3`), then reads four indexes in this order, each `mov <size>,d0; call alloc;
// mov <nand>,a0; mov d0,a1; mov <len>,d0; mov 1,d1; call read; mov a0,(<buffer>); mov a0,d0; add 32,d0;
// mov d0,(<table>)` (fc dc .. f1 e1 2c .. 85 01 cd .. fc 80 .. f1 d0 28 20 fc 81 ..): the sound index (type 2), the
// images block's (type 3), the large-data block's (type 0x8000) and the resource block's (types 0 and 1); between the
// third and the fourth, the loop over the large-data index's sub-indexes: `mov (<0x8000 table>),a0` .. `mov
// <sizes>,a0; mov (d0,a0),d3` (the read lengths, words) .. `mov <buffers>,a1; mov a0,(d0,a1)` .. `mov <tables>,a0;
// mov d0,(d1,a0)` .. `cmp <count>,d0; blt` (E143: 12 sub-indexes, sizes at 0x602a49f4; E146 and E147: 11, at
// 0x602b9f58 and 0x602cb264; D). Returns {last, read, sound, images, large, resource: {nand, len, buffer, table, at},
// sub: {count, sizes, buffers, tables, at}} (at: disassembly addresses). Throws unless the span holds exactly that.
export function resTables(img, loader) {
  const at = (loader - 0x50000000) >>> 0, end = Math.min(at + RES_TABLES_SPAN, img.length - 40);
  if (!bytesAt(img, at, [0x00, 0xfc, 0x81]) || !bytesAt(img, at + 7, [0xfc, 0x81]) || !bytesAt(img, at + 13, [0xfc, 0x81])) {
    throw new Error(`resTables: ${h8(loader)} does not begin with 'clr d0; mov d0,(abs32)' three times`);
  }
  const reads = [], subs = [];
  let read = null;
  for (let o = at; o < end; o++) {
    if (bytesAt(img, o, [0xfc, 0xdc]) && bytesAt(img, o + 6, [0xf1, 0xe1, 0x2c]) && bytesAt(img, o + 11, [0x85, 0x01, 0xcd]) &&
        bytesAt(img, o + 18, [0xfc, 0x80]) && bytesAt(img, o + 24, [0xf1, 0xd0, 0x28, 0x20, 0xfc, 0x81])) {
      const fn = (0x50000000 + o + 13 + ((img[o + 14] | img[o + 15] << 8) << 16 >> 16)) >>> 0;
      if (read !== null && fn !== read) throw new Error(`resTables: the index reads at ${h8(loader)} call ${h8(read)} and ${h8(fn)}, want one function`);
      read = fn;
      reads.push({ nand: u32(img, o + 2), len: img[o + 9] | img[o + 10] << 8, buffer: u32(img, o + 20), table: u32(img, o + 30), at: 0x50000000 + o });
    }
    if (bytesAt(img, o, [0xfc, 0xdc]) && bytesAt(img, o + 6, [0xf3, 0x30])) {
      const s = { sizes: u32(img, o + 2), at: 0x50000000 + o };
      for (let q = o; q < Math.min(o + RES_SUB_SPAN, end); q++) {
        if (bytesAt(img, q, [0xfc, 0xdd]) && bytesAt(img, q + 6, [0xf3, 0xc1])) s.buffers = u32(img, q + 2);
        if (bytesAt(img, q, [0xfc, 0xdc]) && bytesAt(img, q + 6, [0xf3, 0x44])) s.tables = u32(img, q + 2);
        if (img[q] === 0xa0 && img[q + 2] === 0xc0 && s.count === undefined && s.tables !== undefined) s.count = img[q + 1];
      }
      subs.push(s);
    }
  }
  const [sound, images, large, resource] = reads, sub = subs[0];
  if (reads.length !== 4 || subs.length !== 1 || sub.buffers === undefined || sub.tables === undefined || sub.count === undefined || !(large.at < sub.at && sub.at < resource.at)) {
    throw new Error(`resTables: at ${h8(loader)}: ${reads.length} index reads (want 4) and ${subs.length} sub-index loops (want 1, with its buffers, tables and count, between the third read and the fourth)`);
  }
  return { last: u32(img, at + 9), read, sound, images, large, resource, sub };
}

// The NAND driver's bad-block table and controller (src/lab/nandctl.mjs H-NANDBBM, S-NANDCTL; docs/hle-gaps/4.6.md
// 4.6.35), read from the driver in the reset head (E143's and E146's addresses the same, E147's 0x11 lower; D):
// - the replacement of a bad block (E143 0x500009de) opens its search of the spares `mov <first spare>,d2; mov <end>,d3;
//   mov <table>,a2; mov <first spare x 8>,d1; setlb` (2e, 2f, fc de, 2d, db): user blocks below the first spare
// - the table's sum (E143 0x50000bcf: `clr d1; mov d1,d2; mov <table>,a0; setlb`, a loop over both words of an entry to
//   `cmp <blocks>,d2; lcs`, then `not d1; inc d1; mov d1,(<sum>)`) names the entries, and the word that makes the whole
//   sum 0, which each write and erase checks first (0x50000b6e)
// - the page read (E143 0x50000e3a: `add 0x08000000,d1; mov d1,(<address>); mov 0x01402001,d0; mov d0,(<data>)`) names
//   the controller's command registers, at +0x800 and +0x804
// - each interrupt attach `mov <irq>,d0; mov 5,d1; mov <handler>,a0` (E143 0x50000ddb and three more) after an enable
//   `mov 4,d0; mov d0,(<base + 0x108>); mov (0x8050),d2`: one IRQ and handler
// - the access's dispatch (E143 0x500022cd: `mov 0x300,d1; mov d3,d0; and d1,d0; cmp 0x100,d0; bne; ..; call <write>`)
//   names the write function, whose third call (E143 0x5003f097, 0x10 into it) is the kernel's cache flush, between the
//   interrupts' save and restore: {fn, ret} its function and return address
// Returns {table, blocks, spares: [first, end], sum, sum_set (its function), base, irq, handler, flush}; undefined where the
// head has neither the spare search nor the sum (every body but E143, E146 and E147: E144's, E148's and five more have
// the page read alone, in another driver, X); throws where one is missing or there are two answers.
const NAND_HEAD_SPAN = 0x10000;
const NAND_SPARES = [0x2e, null, null, 0x2f, null, null, 0xfc, 0xde, null, null, null, null, 0x2d, null, null, 0xdb];
const NAND_SUM = [0x04, 0x86, 0xfc, 0xdc, null, null, null, null, 0xdb, 0x70, 0x48, 0xe4, 0xf8, 0x04, 0x04, 0x20, 0x08, 0xe1, 0xfa, 0xca, null, null, 0xd4,
  0xf2, 0x31, 0x44, 0xfc, 0x85, null, null, null, null, 0xde];
const NAND_READ = [0xfc, 0xc1, 0x00, 0x00, 0x00, 0x08, 0xfc, 0x85, null, null, null, null, 0xfc, 0xcc, 0x01, 0x20, 0x40, 0x01, 0xfc, 0x81];
const NAND_IRQ = [0x80, 0x04, 0xfc, 0x81, null, null, null, null, 0x32, 0x50, 0x80, 0x2c, null, null, 0x85, 0x05, 0xfc, 0xdc];
const NAND_DISPATCH = [0x2d, 0x00, 0x03, 0x8c, 0xf2, 0x04, 0xfa, 0xc8, 0x00, 0x01, 0xc9, 0x0f, 0x8d, 0x88, 0x9d, 0x98, 0xdd];
const NAND_WRITE = [0x92, 0xf1, 0xe7, 0x42, 0x10, 0x47, 0x14, 0x00, 0xdd, null, null, null, null, null, null, 0x82, 0xdd, null, null, null, null, null, null, 0x88, 0xdd];
export function nandDriver(img) {
  const all = (form) => {
    const out = [], end = Math.min(NAND_HEAD_SPAN, img.length - form.length);
    for (let o = img.indexOf(form[0]); o >= 0 && o < end; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) out.push(o);
    return out;
  };
  const u16 = (o) => img[o] | img[o + 1] << 8, spares = all(NAND_SPARES), sums = all(NAND_SUM), reads = all(NAND_READ), irqs = all(NAND_IRQ);
  if (!spares.length && !sums.length) return undefined;
  if (spares.length !== 1 || sums.length !== 1 || reads.length !== 1 || !irqs.length) throw new Error(`nandDriver: ${spares.length} spare searches, ${sums.length} table sums, ${reads.length} page reads and ${irqs.length} interrupt attaches in the reset head, want one, one, one and some`);
  const [p] = spares, [s] = sums, [r] = reads, first = u16(p + 1), end = u16(p + 4), table = u32(img, p + 8), blocks = u16(s + 20);
  const base = (u32(img, r + 8) - 0x800) >>> 0, one = new Set(irqs.map((o) => `${u32(img, o + 4)} ${u16(o + 12)} ${u32(img, o + 18)}`));
  if (u16(p + 13) !== 8 * first || u32(img, s + 4) !== table || !(first < end && end < blocks) || u32(img, r + 20) !== base + 0x804 || one.size !== 1 || u32(img, irqs[0] + 4) !== base + 0x108) {
    throw new Error(`nandDriver: the spare search ${h8(0x50000000 + p)} (blocks ${first}..${end}, table ${h8(table)}), the sum ${h8(0x50000000 + s)} (${blocks} entries of ${h8(u32(img, s + 4))}), the page read ${h8(0x50000000 + r)} (${h8(base)}) and the interrupt attaches (${[...one].join('; ')}) do not agree`);
  }
  const calls = all(NAND_DISPATCH), w = calls.length === 1 ? calls[0] + 16 + s32(img, calls[0] + 17) : -1;
  if (w < 0 || !bytesAt(img, w, NAND_WRITE)) throw new Error(`nandDriver: ${calls.length} dispatches of the NAND access (want one), its write function ${w < 0 ? 'not read' : `${h8(0x50000000 + w)} not of the form with the cache flush`}`);
  const flush = { fn: 0x50000000 + w + 16 + s32(img, w + 17), ret: 0x50000000 + w + 23 };
  return { table, blocks, spares: [first, end], sum: u32(img, s + 28), sum_set: 0x50000000 + s, base, irq: u16(irqs[0] + 12), handler: u32(img, irqs[0] + 18), flush };
}

// The resource loader's slots: where it copies a language's font and string records and the two image records
// (src/lab/resources.mjs FONT_SLOT, STRING_SLOT, BLOB_LOADS) and the slots' size limits. The loader reads the
// block's 32-byte head and index as INDEX_READ bytes from the block's load address, `mov <load>,a0; ..; mov
// 2048,d0` (E143 0x501a8dc7, E134 0x501511cd, E118 0x50280327, D); the functions after it hold, in this order (E143:
// D; the same order and shapes on the 4 committed models, the 11 E144-family and the 3 E118-family bodies, X):
// - the font slot: `mov slot,d0; call F; mov d0,(abs32); mov (abs32),d0; cmp limit,d0` (fc cc slot dd .. fc 81 ..
//   fc a4 .. fc c8 limit; E143 0x501a8f1c, limit at 0x501a8f35);
// - the image records' destinations, chosen by the record number: `cmp 0,dK; bne L; ..; mov first,dR; bra M;
//   L: ..; mov last,dR` (E143 0x501a8fdd: 0xa403d000 for record 0, 0xa45fd000 for the last);
// - the string slot, the same shape as the font slot's with the same F (E143 0x501a917e, limit at 0x501a9197).
// resLoad: the block's load address (src/lab/resources.mjs loadAddress). Returns {at, font: {slot, limit, at},
// images: {first, last, at}, string: {slot, limit, at}} (at: block offsets). Throws unless the index read is found
// once and the span after it holds exactly these three shapes in this order.
export function resLoader(img, resLoad) {
  const anchors = [];
  const mov = [0xfc, 0xdc, resLoad & 0xff, resLoad >>> 8 & 0xff, resLoad >>> 16 & 0xff, resLoad >>> 24];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, mov)) continue;
    // the length within the next three instructions: mov 2048,d0 (2c 00 08)
    for (let q = o + 6, k = 0; k < 3; k++, q += insnLength(img[q], img[q + 1])) if (bytesAt(img, q, [0x2c, INDEX_READ & 0xff, INDEX_READ >> 8])) { anchors.push(o); break; }
  }
  if (anchors.length !== 1) throw new Error(`resLoader: ${anchors.length} index reads 'mov ${h8(resLoad)},a0; mov 2048,d0', want 1`);
  const at = anchors[0], end = Math.min(at + LOADER_SPAN, img.length - 32), slots = [], images = [];
  for (let o = at; o < end; o++) {
    if (img[o] === 0xfc && img[o + 1] === 0xcc && img[o + 6] === 0xdd && bytesAt(img, o + 13, [0xfc, 0x81]) && bytesAt(img, o + 19, [0xfc, 0xa4]) && bytesAt(img, o + 25, [0xfc, 0xc8])) {
      slots.push({ slot: u32(img, o + 2), limit: u32(img, o + 27), call: o + 6 + s32(img, o + 7), at: o });
    }
    const c = img[o];
    if (c >= 0xa0 && c <= 0xaf && (c >> 2 & 3) === (c & 3) && img[o + 1] === 0 && img[o + 2] === 0xc9 && img[o + 3] === 0x0b &&
        img[o + 5] === 0xfc && (img[o + 6] & 0xfc) === 0xcc && img[o + 11] === 0xca && img[o + 12] === 0x0a &&
        img[o + 15] === 0xfc && img[o + 16] === img[o + 6]) {
      images.push({ first: u32(img, o + 7), last: u32(img, o + 17), at: o });
    }
  }
  if (slots.length !== 2 || images.length !== 1 || !(slots[0].at < images[0].at && images[0].at < slots[1].at) || slots[0].call !== slots[1].call) {
    throw new Error(`resLoader: after the index read at ${h8(0x50000000 + at)}: ${slots.length} slot loads (want 2, one call) and ${images.length} image-record selects (want 1, between them)`);
  }
  const [font, string] = slots.map(({ slot, limit, at: o }) => ({ slot, limit, at: o }));
  return { at, font, images: images[0], string };
}

// Whether the build's menus are the ListMenu framework, whose tab and page tables src/lab/menudata.mjs decodes
// (src/lab/menu.mjs, fact 'menu.list_menu'): the image holds the trace strings of its tab menu's classes,
// "Menu_ListMenu_Tab_Menu_VM_Actuator::Initialize .." and "Menu_ListMenu_Tab_Menu_Viewer not supprt .." (E143 block
// offsets 0x1506274 and 0x150c7ca, D; the first lies 0x68 bytes past E143's tab table at 0x6152722c). E143, E146 and
// E147 hold both, and so does E148, the family's second ListMenu build (D: its 0x11c3798 and 0x11ca476); the other 12
// E144-family bodies and the 3 E118-family bodies hold no "ListMenu" string at all, their menus being the older
// Menu_Viewer / Cursor_2CNL classes (X, a string count over each expanded image).
export const listMenu = (img) => hasString(img, 'Menu_ListMenu_Tab_Menu_');

// The ListMenu open's tab and page memories (facts 'menu.tab_memory', 'menu.page_memory'; src/lab/menu.mjs
// MENU_MEMORY): opening at the remembered place, it reads the tab's store id, then the page's, each through the
// settings object's vtable into a stack word and stores it less one, `mov sp,a1; mov (slot,a2),a2; add 8,a1; mov
// tab,d0; calls (a2); mov (8,sp),d0; mov 1,d1; sub d1,d0`, and 0x20 bytes on the same for the page, whose add and load
// are 4 higher (E143 0x511bd15d: slot 12, 1881, 1882, the tab index stored at (86,a3), D). Found once on E143 (1881,
// 1882), E146 (1881, 1882, at 0x511cbf58) and E147 (1909, 1910, at 0x511ddabc, D), the bodies with ListMenu, and on none
// of the 16 others (X, a byte scan of each expanded image); E148, the second ListMenu build of the E144 family, reads
// the getter at slot 8 (0x50e77adb: 1909, 1910, the page at 0x50e77afb, D), so the slot is tried at both 12 and 8, the
// tab and the page at the same one. Returns {tab_memory, page_memory}, or undefined where no such pair is found;
// throws for two.
const memRead = (sp, slot) => [0x3d, 0xf8, 0x2a, slot, 0x21, sp, 0x2c, null, null, 0xf0, 0xf2, 0x58, sp, 0x85, 0x01, 0xf1, 0x04];
const MEM_SLOTS = [0x0c, 0x08], MEM_GAP = 0x20;
export function menuMemory(img) {
  const found = [];
  for (const slot of MEM_SLOTS) {
    const tab = memRead(0x08, slot), page = memRead(0x0c, slot);
    for (let o = img.indexOf(0x3d); o >= 0; o = img.indexOf(0x3d, o + 1)) {
      if (bytesAt(img, o, tab) && bytesAt(img, o + MEM_GAP, page)) found.push({ o, slot });
    }
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`menuMemory: tab and page memory reads at ${found.map((x) => h8(0x50000000 + x.o)).join(', ')}, want one`);
  const id = (o) => img[o + 7] | img[o + 8] << 8;
  return { tab_memory: id(found[0].o), page_memory: id(found[0].o + MEM_GAP) };
}

// The GUI task's take of a message (fact 'menu.take', and through bin/port.mjs the place of E143's take GUI_TAKE_E143
// 0x510c2a2e, src/lab/menu.mjs DISPATCH, whose observer reads the message at (396,sp)): the task receives into its
// frame in a loop, `mov sp,a3; add 396,a3; mov 32768,dN; mov a3,a0; mov -1,d0; call; exth d0; cmp 0,d0; beq` back to
// the `mov a3,a0`, and then loads the message, `mov (396,sp),d0`. The take is the instruction after that load: E143's
// call 0x510c2a2e (loop 0x510c2a1b..28), E144's call 0x50d1c54d, E139's 0x50cc49a6, E134's `cmp d3,d0` 0x50d04704,
// which has no call between the load and the compare (D). dN is d3, or d2 on E144, E145 and E122. The E118 family's
// GUI task (its loop at E118 0x50b93362, E120 0x509140cb, D) sets a3 earlier in its function, `mov sp,a3` before a vtable call and
// `add 396,a3` after it (E118 0x50b932e9 / 0x50b932ec), first waits in a loop of its own for message 38401 (`cmp
// 38401,d0; bne`, E118 0x50b93344) and then runs the same loop from `mov 32768,d3` on, with no a3 set-up before it:
// so the loop is matched from its `mov 32768,dN`, and a3 = sp + 396 either right before it or as the last `add
// 396,a3` within 0x100 bytes before it, with a `mov sp,a3` in the 4 bytes before that add (calls keep a3, the ABI's
// callee-saved register). One such loop on each of the 18 expanded images (X, a byte scan): on E146, E147, E144 and
// E139 the take is where their maps placed E143's, on E118 and E120 it is the `cmp d3,d0` after the load, as E134's
// (E118 0x50b93379, E120 0x509140e2). Returns the take (disassembly notation), or undefined for none; throws for two.
const TAKE_LOOP = [0xfc, null, 0x00, 0x80, 0x00, 0x00, 0x9c, 0x80, 0xff], TAKE_A3 = [0x3f, 0xfa, 0xd3, 0x8c, 0x01];
const TAKE_TEST = [0x18, 0xa0, 0x00, 0xc8], TAKE_LOAD = [0xfa, 0xb4, 0x8c, 0x01], TAKE_A3_SPAN = 0x100;
// whether a3 holds sp + 396 at the loop head h: `mov sp,a3; add 396,a3` right before it, or the last `add 396,a3`
// within TAKE_A3_SPAN bytes before it with a `mov sp,a3` in the 4 bytes before that
const takeA3 = (img, h) => {
  if (bytesAt(img, h - TAKE_A3.length, TAKE_A3)) return true;
  for (let p = h - TAKE_A3.length + 1; p >= Math.max(1, h - TAKE_A3_SPAN); p--) {
    if (bytesAt(img, p, TAKE_A3.slice(1))) return img.subarray(Math.max(0, p - 4), p).includes(0x3f);
  }
  return false;
};
export function guiTake(img) {
  const found = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, TAKE_LOOP) || (img[o + 1] & 0xfc) !== 0xcc) continue;
    const head = o + 6, c = callAt(img, o + TAKE_LOOP.length), t = c && o + TAKE_LOOP.length + c.len;
    // `exth d0; cmp 0,d0; beq` back to the loop's `mov a3,a0` (the branch's displacement is from its own address)
    if (!c || !bytesAt(img, t, TAKE_TEST) || t + 3 + (img[t + 4] << 24 >> 24) !== head) continue;
    if (!bytesAt(img, t + 5, TAKE_LOAD) || !takeA3(img, o)) continue;
    found.push(t + 5 + TAKE_LOAD.length);
  }
  if (found.length > 1) throw new Error(`guiTake: message takes at ${found.map((o) => h8(0x50000000 + o)).join(', ')}, want one`);
  return found.length ? 0x50000000 + found[0] : undefined;
}
// Where GESetEvent (E143 0x510ba2c2, src/lab/menu.mjs SET_EVENT, given as `fn`) finds the event it is given: its caller
// passes the seven words by value from (4,sp) on, so the first, the event's id, lies the call's frame + 4 bytes above
// the function's sp. The function reads it at its entry and then again four times before its first return as `mov
// sp,a0; add N,a0; mov (a0),dM`: E143 N 28 (0x510ba2dc; the return 0x510ba36c, `ret [d2,d3,a2,a3],24`), E148 32
// (0x50d31201; the return 0x50d31291, 28: its frame holds one word more), 28 on the 17 others (D, X: each expanded
// image, test/test_facts.mjs). Returns N; throws where the function reads none, two or one its return's frame does
// not give
const EVENT_SPAN = 0x140;
export function eventSlot(img, fn) {
  const slots = new Set();
  let p = fn - 0x50000000;
  for (const end = p + EVENT_SPAN; p < end && !isRet(img, p); p += insnLength(img[p], img[p + 1])) {
    if (bytesAt(img, p, [0x3c, 0x20, null]) && (img[p + 3] & 0xf3) === 0x70) slots.add(img[p + 2]);
  }
  const frame = isRet(img, p) ? img[p + 2] : null, [slot] = slots;
  if (slots.size !== 1 || slot !== frame + 4) {
    throw new Error(`eventSlot: GESetEvent ${h8(fn)} reads its event at ${[...slots].map((n) => `(${n},sp)`).join(', ') || 'no place'}, its first return's frame ${frame ?? 'not found'}: want one place, the frame + 4`);
  }
  return slot;
}
// The adjust screens' holds on the display (docs/hle-gaps/4.9.md 4.9.11): getOutputDisplay (E143 0x5104fd44, given as
// `fn`) answers a fixed display while one of three flags is 1, before it looks at the monitor position and the eye
// sensor. Each test is a call of the flag's getter (`mov (abs32),d0; retf`), then `cmp 1,d0; bne; mov N,dM` or, in
// other builds, `mov N,dM; cmp 1,d0; bne|beq` (D: E143 0x5104fd93, 0x5104fdaf, 0x5104fdcb). E143's debug texts beside
// them name the three: ExternalEvfAdjust (N 5), InternalEvfAdjust (6) and MonitorAdjust (2: E143, E146, E147, E148,
// E142 and E140; no such test on the other bodies). Returns {external, internal, monitor (null for none)}, the flags'
// run-time addresses; throws where the function does not test 5, then 6, then at most 2
const HOLDS_SPAN = 0x140, HOLD_ANSWERS = [5, 6, 2];
export function outputHolds(img, fn) {
  const at = fn - 0x50000000, found = [];
  for (let p = at; p < at + HOLDS_SPAN; p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p);
    if (!c) continue;
    const t = c.to, q = p + c.len;
    if (!bytesAt(img, t, [0xfc, 0xa4, null, null, null, null, 0xde, 0, 0])) continue;
    // `mov imm8,dM` is 0x80 | M << 2 | M
    const mov = (o) => [0x80, 0x85, 0x8a, 0x8f].includes(img[o]);
    const answer = bytesAt(img, q, [0xa0, 1, 0xc9]) && mov(q + 4) ? img[q + 5]
      : mov(q) && (bytesAt(img, q + 2, [0xa0, 1, 0xc9]) || bytesAt(img, q + 2, [0xa0, 1, 0xc8])) ? img[q + 1] : null;
    if (answer !== null) found.push([answer, u32(img, t + 2)]);
    else if (found.length) break;                      // the tests stand together: the next getter is another test's
  }
  if (found.length < 2 || found.length > 3 || found.some(([n], k) => n !== HOLD_ANSWERS[k])) {
    throw new Error(`outputHolds: getOutputDisplay ${h8(fn)} tests flags for the answers ${found.map(([n]) => n).join(', ') || 'none'}: want 5, 6 and at most 2`);
  }
  return { external: found[0][1], internal: found[1][1], monitor: found[2]?.[1] ?? null };
}
// The GUI caller's word (fact 'menu.caller', and through bin/port.mjs the place of E143's GUICALLER_E143 0x60368b88,
// src/lab/menu.mjs GUICALLER, whose object's first two bytes are the GUI state): the GUI task, after its take, hands
// the message to the caller object, `mov (396,sp),d0; mov (408,sp),a1; mov (412,sp),d1; mov (abs32),a0; call` (E143
// 0x510c2ab7, 0x89 bytes after the take; E122 0x50b98363, E118 0x50b933c8, 0x4f after it, D). Found once after the
// take within GUI_CALLER_SPAN bytes on each of the 18 expanded images, at the place every port had for E143's but
// E118's and E120's, which their maps placed by a section delta at no word their code loads (E118 0x615e9af4, where
// their GUI task loads 0x615e9970; E120 0x615e8358, where it loads 0x615e81d4; X, a byte scan). Returns the word, or
// undefined without a take; throws for a take with no hand-over after it.
const GUI_CALLER = [0xfa, 0xb4, 0x8c, 0x01, 0xfa, 0xb1, 0x98, 0x01, 0xfa, 0xb5, 0x9c, 0x01, 0xfc, 0xa0], GUI_CALLER_SPAN = 0x100;
export function guiCaller(img, take) {
  if (take === undefined) return undefined;
  const t = take - 0x50000000;
  for (let o = t; o < t + GUI_CALLER_SPAN; o++) if (bytesAt(img, o, GUI_CALLER)) return u32(img, o + GUI_CALLER.length);
  throw new Error(`guiCaller: no hand-over to the caller object within 0x${GUI_CALLER_SPAN.toString(16)} bytes after the take ${h8(take)}`);
}
// The GUI task's entry (fact 'menu.task', and through bin/port.mjs the place of E143's GUI_TASK_E143 0x5115ba0c,
// src/lab/menu.mjs GUI_TASK, the entry the GUI creator starts): `add -8,sp; mov <"[GUI App]:Start Gui Task">,d0; mov
// d0,(4,sp); call <trace>; call <the GUI loop>; ret` (E143 0x5115ba0c, E122 0x50c51e56, E118 0x50b93162, which E118's
// application starts, X; D). Held and loaded once at such an opening on the 15 of the 18 expanded images that hold
// the string, at the place every port had for E143's but E118's and E120's (E120 0x50913ecb), whose maps put it on
// another task's opening of that form (E118 0x50c3d339, E120 0x509bd6e4, which call no GUI loop; X, a byte scan);
// E137, E142 and E140 hold no such string (X). Returns the entry (disassembly notation), or undefined where the string is not held; throws for
// a string loaded more than once or not at such an opening.
const GUI_TASK_TRACE = '[GUI App]:Start Gui Task', GUI_TASK_OPEN = [0xf8, 0xfe, 0xf8, 0xfc, 0xcc];
export function guiTask(img) {
  const { base } = imageBase(img);
  const loads = findString(img, GUI_TASK_TRACE, { nul: true }).flatMap((o) => loadsOf(img, base + o));
  if (!loads.length) return undefined;
  if (loads.length > 1 || !bytesAt(img, loads[0] - 3, GUI_TASK_OPEN)) throw new Error(`guiTask: "${GUI_TASK_TRACE}" loaded at ${loads.map((p) => h8(0x50000000 + p)).join(', ')}, want one, after \`add -8,sp\``);
  return 0x50000000 + loads[0] - 3;
}
// The registers the GUI state log takes the old and the new GUI state in (fact 'state_log.regs', src/lab/menu.mjs
// STATE_LOG's observer): the log's one caller, in the GUI task after the hand-over, stores the new state, `mov d0,(W)`
// (fc 81 W), and before the call loads the old one, W - 4, and the new one, W, into the log's arguments, `mov
// (abs32),Rn` (fc a0..a3: An, fc a4..a7: Dn) (E143 0x510c2af0..0x510c2b0a: a0 and a1, the third and fourth arguments
// after the event in d0 and the message's (408,sp) in d1; E122 0x50b9838a..0x50b983a0, E118 0x50b933ef..0x50b93405 and
// E120 0x50914158..0x5091416e: d1 and a0, after the event in d0; E139 0x50cc4a41..0x50cc4a51, as E122's, its value by
// hand before the rule; D). Returns [old, new], or undefined where the log has not one call; throws where its one
// call has no such store within STATE_LOG_SPAN bytes before it, or no load of the two words between them.
const STATE_LOG_SPAN = 0x30;
export function stateLog(img, log) {
  const sites = callsTo(img, log - 0x50000000);
  if (sites.length !== 1) return undefined;
  const call = sites[0];
  for (let s = call - 6; s >= Math.max(0, call - STATE_LOG_SPAN); s--) {
    if (img[s] !== 0xfc || img[s + 1] !== 0x81) continue;
    const w = u32(img, s + 2), regs = new Map();
    let p = s + 6;
    for (; p < call; p += insnLength(img[p], img[p + 1])) {
      if (img[p] === 0xfc && (img[p + 1] & 0xf8) === 0xa0) regs.set(u32(img, p + 2), `${img[p + 1] & 4 ? 'd' : 'a'}${img[p + 1] & 3}`);
    }
    if (p !== call) continue;
    const from = regs.get((w - 4) >>> 0), to = regs.get(w);
    if (from === undefined || to === undefined) throw new Error(`stateLog: the call ${h8(0x50000000 + call)} after the store of ${h8(w)} at ${h8(0x50000000 + s)} loads ${from === undefined ? 'not the old state' : 'not the new state'}`);
    return [from, to];
  }
  throw new Error(`stateLog: no store of the new state within 0x${STATE_LOG_SPAN.toString(16)} bytes before the call ${h8(0x50000000 + call)}`);
}

// The GUI state table's length (fact 'gui_states.parents', src/lab/menu.mjs state_names): the table of parents (12
// bytes a row: u16 parent, name, the children's table) at the port's place of E143's STATE_TABLE_E143. The firmware's
// name lookup loads the table (E143 0x5124b459: `mov 0x61596fb8,a1` at 0x5124b467) and ends its search at the bound,
// `cmp N,d3; lcs; cmp N,d3; bcc` (af N d4 af N; E143 12 at 0x5124b478, E145 18 at 0x50de87bf, D). The rule reads N
// after each load of the table's address, walking STATES_SPAN bytes of instructions. Returns N, or undefined where no
// load is followed by the bound; throws where two loads give two bounds.
const STATES_SPAN = 0x30;
export function stateTableBound(img, table) {
  const found = new Set();
  for (const l of loadsOf(img, table)) {
    for (let p = l; p < l + STATES_SPAN; p += insnLength(img[p], img[p + 1])) {
      if (img[p] === 0xaf && img[p + 2] === 0xd4 && img[p + 3] === 0xaf && img[p + 4] === img[p + 1]) { found.add(img[p + 1]); break; }
    }
  }
  if (found.size > 1) throw new Error(`stateTableBound: the loads of the state table ${h8(table)} end at ${[...found].join(' and ')}, want one bound`);
  return found.size ? [...found][0] : undefined;
}

// The menu's GUI state (fact 'gui_states.menu', src/lab/menu.mjs STATE_MENU): the state the firmware's own table names
// SS_MENU/ID_ST_MENU, parent << 8 | child, among the table's first `parents` rows (stateTableBound; the rows as
// src/lab/menu.mjs state_names reads them: u16 parent, its name, its children's table of {u16 child, name} rows ending
// at 0xffff). E143's and E148's ListMenu `0x0b02`, E144's Menu_Viewer `0x1102` (X: the state each menu open reaches,
// docs/model-survey.md findings 66 to 68 and 160). Returns undefined where no row holds the two names.
export function menuState(img, table, parents) {
  const { base } = imageBase(img), at = (a) => (a >= base && a + 4 <= base + img.length ? a - base : null);
  const cstr = (a) => { const o = at(a); if (o === null) return null; const e = img.indexOf(0, o); return e < 0 ? null : String.fromCharCode(...img.subarray(o, e)); };
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const found = [];
  for (let i = 0; i < parents; i++) {
    const r = at(table + 12 * i);
    if (r === null || cstr(u32(img, r + 4)) !== MENU_STATE_NAMES[0]) continue;
    const sub = at(u32(img, r + 8));
    for (let j = 0; sub !== null && u16(sub + 8 * j) !== 0xFFFF && j < 0x100; j++) {
      if (cstr(u32(img, sub + 8 * j + 4)) === MENU_STATE_NAMES[1]) found.push((u16(r) << 8 | u16(sub + 8 * j)) >>> 0);
    }
  }
  if (found.length > 1) throw new Error(`menuState: ${found.length} states named ${MENU_STATE_NAMES.join('/')} in the table at ${h8(table)}, want one`);
  return found[0];
}

// The GUI's icon words (fact 'icons', src/lab/text.mjs check_init; through bin/port.mjs the places of E143's
// ICON_TABLE_E143 and ICON_AUX_E143, how 'icon-store'): the GUI's icon load takes the icons record's address from the
// resource API (`calls (a1)`, E143 0x51257d3b through vt+56; ICON_RETURN_E143 its return, one of src/lab/text.mjs
// RES_GET_CALLERS) and stores two words of it. The rule walks from that call to `mov d0,a0`, then reads the next two
// stores of a data register to an absolute word, each with what it holds: `mov (a0),Dn` (70+) word 0 of the record,
// `mov (d8,a0),Dn` (f8 0n d8) its word at d8, or d0 itself, the record's address ('record'). Two forms (D): E143's,
// E146's, E147's and E148's store word 0 and word 4 (E143 0x51257d46..53: `mov (a0),d0; mov d0,(0x62b3e364); mov
// (4,a0),d0; mov d0,(0x60370af8)`; E148 0x50ef8e7e..88 the same to its own words); the other E144-family bodies' and
// the E118 family's store the record's address and its word 16 (E144 0x50f1eb09..14: `mov d0,a0; mov
// d0,(0x62319a80); mov (16,a0),d1; mov d1,(0x61e5bb80)`; E122 0x50cfbcf5..00 the same). The method is one (E148 and
// the E144 and E118 families call vt+52, their API vtable lacking E143's slot 0, src/fw/overrides-E144.mjs). Returns
// {table, table_at, aux, aux_at}, or undefined where the return does not follow `calls (a1)` or the walk meets another
// instruction.
const ICON_SPAN = 0x20;
export function iconStores(img, ret) {
  const c = ret - 2 - 0x50000000;
  if (img[c] !== 0xf0 || img[c + 1] !== 0xf1) return undefined;
  let p = c + 2;
  for (; p < c + ICON_SPAN && !(img[p] === 0xf1 && img[p + 1] === 0xe0); p += insnLength(img[p], img[p + 1]));
  if (p >= c + ICON_SPAN) return undefined;
  const regs = ['record', null, null, null], stores = [];
  for (p += 2; p < c + ICON_SPAN && stores.length < 2;) {
    if ((img[p] & 0xf3) === 0x70) { regs[img[p] >> 2 & 3] = 0; p += 1; continue; }
    if (img[p] === 0xf8 && (img[p + 1] & 0xf3) === 0) { regs[img[p + 1] >> 2 & 3] = img[p + 2]; p += 3; continue; }
    if (img[p] === 0xfc && (img[p + 1] & 0xf3) === 0x81 && regs[img[p + 1] >> 2 & 3] !== null) { stores.push([u32(img, p + 2), regs[img[p + 1] >> 2 & 3]]); p += 6; continue; }
    return undefined;
  }
  if (stores.length !== 2) return undefined;
  return { table: stores[0][0], table_at: stores[0][1], aux: stores[1][0], aux_at: stores[1][1] };
}

// The word that holds the font attribute table (fact 'font_attrs', and through bin/port.mjs the place of E143's
// 0x62b3e3bc, src/lab/text.mjs ATTR_TABLE): the text module's init allocates 24 bytes a font for it and stores the
// pointer, `mov 4,d0; exth d2; udfu01 24,d2; mov d2,a0; clr d1; call <alloc>; mov a0,(abs32)` (E143 0x510be93c, the store
// 0x510be94a; the 12-byte table before it is stored in the word before, D). Once on each of the 19 bodies (X, a byte scan
// of the expanded images). On E148 E144's hand override, carried through the map between the two, gave that word before
// it, 0x62353f40 for 0x62353f44 (D: 0x50d3577e). Returns the run-time address, or undefined where the form is not met;
// throws for two.
const FONT_ATTRS_FORM = [0x80, 0x04, 0x1a, 0xf9, 0x16, 0x18, 0xf1, 0xe8, 0x04, 0xcd, null, null, null, null, 0xfc, 0x80];
export function fontAttrs(img) {
  const o = oneAt(img, FONT_ATTRS_FORM, 'fontAttrs', 'allocations of 24 bytes a font');
  return o === null ? undefined : u32(img, o + FONT_ATTRS_FORM.length);
}

// The resource/settings API's object word (fact 'api_object', src/lab/text.mjs check_init; through bin/port.mjs the
// place of E143's API_OBJECT_E143, how 'api-getter'): the icon load (iconStores) gets the API object from its getter
// just before its method call, `call <getter>; mov (a0),a1` (E143 0x51257d2a: `call 0x50b4e3f0`), and the getter's
// first instruction loads the object's word, `mov (abs32),a0` (fc a0; E143 0x50b4e3f0: 0x603613b0). The map placed
// E143's word 8 bytes off on E144 (an override since, src/fw/overrides-E144.mjs) and 4 to 16 bytes off on 14 others
// (X: the word held 0 after the GUI's creation; D: E148's getter 0x508cddb3 loads 0x61e44380, the port gave
// 0x61e44378). Returns {getter, word}, or undefined where the form is not met within API_SPAN bytes before the call.
const API_SPAN = 0x18;
export function apiObject(img, ret) {
  const c = ret - 2 - 0x50000000;
  if (img[c] !== 0xf0 || img[c + 1] !== 0xf1) return undefined;
  for (let p = c - 1; p >= c - API_SPAN; p--) {
    const call = callAt(img, p);
    if (!call || img[p + call.len] !== 0xf0 || img[p + call.len + 1] !== 0x04) continue;
    const g = call.to;
    if (img[g] !== 0xfc || img[g + 1] !== 0xa0) return undefined;
    return { getter: 0x50000000 + g, word: u32(img, g + 2) };
  }
  return undefined;
}

// Two methods of the application's API objects, each by the id it sends its request under (fact 'api_methods', and through
// bin/port.mjs the places of E143's): write, the menu's setting write (E143 0x50b4f28b, src/lab/menu.mjs API_WRITE; id
// 0x10202), and draw, the question the GUI asks before it paints (E143 0x50b3dcca, src/lab/play.mjs BGDRAW; id 0x10301).
// A method here is a function that opens with `movm [..],(sp); add -n,sp`, runs straight to the load of its id within
// API_METHOD_HEAD bytes, and is held as a pointer in a class's table (D: E143 0x50b4f2a7 and 0x50b3dcdb). E145's ids of
// the write's class are one less, with no method of id 0x10202: its write sends 0x10201, an id no other body loads (D:
// 0x5073154f). One method each on each of the 19 bodies (X, a scan of the expanded images). The map answers by the
// table's slot or by a walk, and the methods of a class differ in little but the id, which it masks: it took E148's
// write to the method of id 0x10235, 0x508cf4b8 for 0x508cec33, so the observer of the menu's writes never ran there,
// and E145's draw to that of id 0x1030c, 0x5071fd75 for 0x5071f836, so S-BGDRAW never did (X, traced sessions of both).
// Returns {write, draw} (disassembly notation; one not found left out); throws for two of one.
const API_METHOD_HEAD = 0x20, API_METHOD_IDS = { write: [0x10202, 0x10201], draw: [0x10301] };
export function apiMethods(img) {
  const { base } = imageBase(img), out = {};
  for (const [k, ids] of Object.entries(API_METHOD_IDS)) {
    const at = [...new Set(ids.flatMap((id) => apiEntries(img, id, API_METHOD_HEAD)))]
      .filter((e) => bytesAt(img, e, [0xcf, null, 0xf8, 0xfe]) && wordsOf(img, (base + e) >>> 0).length > 0);
    if (at.length > 1) throw new Error(`apiMethods: ${at.length} methods send ${ids.map(h8).join(' or ')} (${at.map((e) => h8(0x50000000 + e)).join(', ')}), want one`);
    if (at.length) out[k] = 0x50000000 + at[0];
  }
  return out;
}

// The GUI's device records (fact 'gui_devices', src/lab/text.mjs check_init; through bin/port.mjs the place of E143's
// GUI_DEVICES_E143, how 'device-loop'): the GUI's set-up fills a callbacks struct on its stack, among them its text
// callback (`mov <callback>,d0; mov d0,(slot,sp)`; E143 0x510bbc8a, the struct at sp + 44 of 76 bytes, its memset
// `add 44,d3; mov d3,a0; clr d0; mov 76,d1` at 0x510bbc4c), then for each device clears its record and copies the
// struct into it: `mov <devices>,a2` ... `mov <stride>,d1` (the record's memset) ... `mov <at>,a0; add a2,a0` (the
// struct's place in the record) ... `cmp <count>,d2; blt` (E143 0x510bbcc7..0x510bbd1d: 0x62b3dc94, 168, 76, 3). The
// rule reads them from the place of the text callback: E143's records of 168 bytes, the text callback at +108; E137's
// of 164 with a struct of 72 bytes, E122's of 160 with a struct of 68 at sp + 40 (D: 0x50c730a6, 0x50baacfc), where
// E143's stride left the check reading other words (X). Returns {devices, stride, count, callback_at}, or undefined
// where the form is not met.
const DEVICES_BACK = 0x80, DEVICES_SPAN = 0x100;
export function guiDevices(img, cb) {
  const { base } = imageBase(img), rt = (base + cb - 0x50000000) >>> 0, found = [];
  for (const l of loadsOf(img, rt)) {
    if (img[l + 1] !== 0xcc || img[l + 6] !== 0x42) continue;
    const slot = img[l + 7];
    let struct = null;
    for (let p = l - 7; p >= l - DEVICES_BACK && struct === null; p--) {
      if (bytesAt(img, p, [0x2b, null, 0xf1, 0xec, 0x00, 0x85, null])) struct = { sp: img[p + 1], size: img[p + 6] };
    }
    if (struct === null) continue;
    let devices = null, stride = null, at = null, count = null;
    for (let p = l + 8; p < l + DEVICES_SPAN && count === null; p += insnLength(img[p], img[p + 1])) {
      if (devices === null && img[p] === 0xfc && img[p + 1] === 0xde) devices = u32(img, p + 2);
      else if (devices !== null && stride === null && img[p] === 0x2d) stride = img[p + 1] | img[p + 2] << 8;
      else if (stride !== null && at === null && img[p] === 0x90 && img[p + 2] === 0xf1 && img[p + 3] === 0x78) at = img[p + 1];
      else if (at !== null && img[p] === 0xaa) count = img[p + 1];
    }
    if (count === null || slot < struct.sp || slot + 4 > struct.sp + struct.size) continue;
    found.push({ devices, stride, count, callback_at: at + slot - struct.sp });
  }
  if (found.length > 1) throw new Error(`guiDevices: ${found.length} device loops after loads of the text callback ${h8(cb)}, want one`);
  return found[0];
}

// Whether the SCPU keeps the camera's backup words and clock (fact 'scpu.backup'): the image holds the trace names of
// those requests, "ScpuBkupW" (with "ScpuBkupR", "SctimeWrite"; E143's poster 0x5005cd17 sends them, D). E143, E146,
// E147, E139 and E134 hold all three; E144 and the other 12 E144- and E118-family bodies none (X, a string count over
// each expanded image), E144's settings-DB init saving its backup store itself (D, src/fw/models.mjs E144).
export const scpuBackup = (img) => hasString(img, 'ScpuBkupW');

// The sub-CPU's watchdog (fact 'scpu.watchdog'): {set, word, inline?}. set(n) is the one function that gives it n
// seconds: it waits for the SCPU window's command word to read 0, puts n in the low bits of the window's watchdog word
// (word: bits 5..0 in seconds on the compact map, E144 0x50001a27 on +0x8c; bits 13..0 in 1/1024 s on E143's, n << 10,
// 0x5000275e on +0xdc) and sends the command 0x20041001 (D). Its own traces name it: "WDT_SET_TIME_OVER :" for an n
// over 15 and "WDT_CHECK_ERROR" for n = 0 with no time set (E143 0x60025eac, 0x60025ec0; E139's has the second, D). The
// command alone is no sign of it: a dozen and more other places of an image send it. n = 0 stops the watchdog, 10 is
// the running system's, and after a 1 every caller branches to itself (D, the 19 ported bodies' callers), so a 1 is the
// firmware's way to a reset; E130's 0x500498ed gives 2 and E118's 0x500fca1f 10 before such a branch (D;
// src/lab/verdicts.mjs).
// The rule: the word's address loaded into an An, read, the count's extension, `and ~mask` with the mask of either map,
// and within 16 bytes the command's load; the entry is the called function that runs to it (entryOf).
// inline: the command loads of the places that write the word and send the command themselves and then branch to
// themselves (`mov 0x20041001,d0; mov d0,(command); bra self`, E144 0x500006cc after `mov 129,d0; mov
// d0,(0x98e0008c)`, E118 0x500fc904 after 138: 1 s and 10 s with bit 7, D); no key where there is none.
const WDT_COMMAND = [0xfc, 0xcc, 0x01, 0x10, 0x04, 0x20], WDT_MASKS = [~63 >>> 0, ~16383 >>> 0], WDT_SPAN = 0x60;
export function scpuWatchdog(img) {
  const rule = 'scpuWatchdog', D = (o) => h8(0x50000000 + o), found = [], inline = [];
  for (let c = img.indexOf(0xfc); c >= 0; c = img.indexOf(0xfc, c + 1)) {
    if (!bytesAt(img, c, WDT_COMMAND)) continue;
    if (bytesAt(img, c + 6, [0xfc, 0x81, null, null, 0xe0, 0x98, 0xca, 0x00])) { inline.push(0x50000000 + c); continue; }
    for (let p = c - 16; p < c; p++) {
      if (img[p] !== 0xfc || img[p + 1] !== 0xe1 || !WDT_MASKS.includes(u32(img, p + 2))) continue;
      const w = p - 8;                                   // mov word,An; mov (An),d1; exthu / extbu of the count
      if (w >= 0 && img[w] === 0xfc && (img[w + 1] & 0xfc) === 0xdc && (img[w + 6] & 0xfc) === 0x74) found.push({ at: c, word: u32(img, w + 2) });
    }
  }
  if (found.length !== 1) throw new Error(`${rule}: ${found.length} sets of the sub-CPU's watchdog (${found.map((f) => D(f.at)).join(', ')}), want one`);
  const set = entryOf(img, found[0].at, WDT_SPAN);
  if (set === undefined) throw new Error(`${rule}: the set at ${D(found[0].at)} is in no called function`);
  return { set: 0x50000000 + set, word: found[0].word, ...(inline.length && { inline }) };
}

// Whether the display's device changes run in a task of their own, E143's DISPLAY_CHANGE (fact
// 'display.change_task'): the image holds that task's start trace "[CHG] CHG MAIN S", which its loop loads after
// each receive from the CHANGE queue (E143 0x501c6dc2, D). E143, E146 and E147 hold it, the 15 other bodies not (X,
// a string count over each expanded image), the same split as the ports' places of E143's change task 0x501c6d8c
// (placed on E146 and E147 only, X). A build whose DISPLAY task runs the changes itself logs them as "[CHG] START" ..
// "[CHG] END" (E144 0x501711a4..0x50171cc6, D); E125, E129, E132 and the E118 family hold no "[CHG]" string at all,
// and E125's static task table has no task of E143's change task's priority and stack (0x36, 0x400; D, kcb+124)
export const displayChangeTask = (img) => hasString(img, '[CHG] CHG MAIN S');

// The change task a build creates at run time (fact 'display.change_entry', src/lab/menu.mjs: the lab task lets the
// kernel start it): where the DISPLAY task runs the changes itself (no static change task, displayChangeTask), the
// EVF's first open powers the TFT down, the EVF up and then creates a task named "DISPLAY_CHANGE" (priority 26, stack
// 1024; X: E144, the create through 0x50185903 at 0x501747fd in the open's power-up 0x50174786). The creation loads the
// name, `mov <"DISPLAY_CHANGE">,a0` (fc dc), with the entry either loaded next, `mov <entry>,a1` (fc dd: E144
// 0x501747ee, entry 0x50173b55; E142, E140, D), or taken from the creation packet, `mov (d8,sp),a1` within
// CHANGE_SPAN bytes before the name's load and `mov <entry>,d0; mov d0,(d8,sp)` (fc cc .. 42 d8) within twice that
// (E139 0x50175c07, entry 0x50174f55 stored at 0x50175bde, slot 28; E137's slot 40; E134, E130, E133, D). The E143
// family loads the name for its static change task with no entry near; E125, E145, E129 and E132 hold no such name (X,
// a byte scan of the 15 expanded images; the entries are the ones the EVF starts of E144, E139, E134, E137, E140 and
// E130 ask the kernel for, X). Returns the entry (disassembly notation), or null; throws for two.
const CHANGE_NAME = 'DISPLAY_CHANGE', CHANGE_SPAN = 0x30;
export function displayChangeEntry(img) {
  const { base } = imageBase(img), found = new Set();
  for (const o of findString(img, CHANGE_NAME, { nul: true, after: true })) for (const p of loadsOf(img, base + o)) {
    if (img[p + 1] !== 0xdc) continue;
    if (img[p + 6] === 0xfc && img[p + 7] === 0xdd) { found.add(u32(img, p + 8)); continue; }
    let slot = null;
    for (let q = p - 2; q >= p - CHANGE_SPAN && slot === null; q--) if (img[q] === 0x5d) slot = img[q + 1];
    if (slot === null) continue;
    for (let q = p - 8; q >= p - 2 * CHANGE_SPAN; q--) {
      if (img[q] === 0xfc && img[q + 1] === 0xcc && img[q + 6] === 0x42 && img[q + 7] === slot) { found.add(u32(img, q + 2)); break; }
    }
  }
  if (found.size > 1) throw new Error(`displayChangeEntry: "${CHANGE_NAME}" created with entries ${[...found].map(h8).join(', ')}, want one`);
  return found.size ? (0x50000000 + [...found][0] - base) >>> 0 : null;
}

// The DISPLAY task's message queue (facts 'display.queue_word', 'display.queue_id'; src/lab/play.mjs play_init): the
// display init creates it under the name "DISPLAY" from its id word in the static queue-id table, `movhu (abs32),d0;
// exth d0; mov <"DISPLAY">,a0` (E143 0x501c3003, word 0x600432d4, D) or with the exth after the name (E139
// 0x500212b9, word 0x600416e0; E144 0x500214ad, D), then `mov 16,d1; mov 5,a1; call`. The id is the word's value in
// the image, the table holding id n at entry n - 1 (E143 0x600431c6: 1, 2, 3, .., D). One such site on each of the 18
// expanded images, its word the map's DISPLAY_QUEUE on all 18 and its id the one src/lab/play.mjs gave by hand on
// E143 (0x88), E146 and E147 (0x89) and E144 (0x8c) (X, a byte scan; the name matched as a whole string). Returns
// {queue_word, queue_id}. Throws unless exactly one site.
const DISPLAY_NAME = new TextEncoder().encode('DISPLAY\0');
const wordChar = (c) => (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a) || c === 0x5f;
function displayQueueSite(img) {
  const { base } = imageBase(img), names = new Set(), sites = [];
  for (let o = img.indexOf(DISPLAY_NAME[0]); o >= 0; o = img.indexOf(DISPLAY_NAME[0], o + 1)) {
    if (bytesAt(img, o, DISPLAY_NAME) && !wordChar(img[o - 1])) names.add(base + o);
  }
  for (let p = img.indexOf(0xfc); p >= 0 && p + 7 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xdc || !names.has(u32(img, p + 2))) continue;
    const k = bytesAt(img, p - 7, [0xfc, 0xac]) && img[p - 1] === 0x18 ? p - 7 : bytesAt(img, p - 6, [0xfc, 0xac]) && img[p + 6] === 0x18 ? p - 6 : -1;
    if (k >= 0) sites.push({ at: k, word: u32(img, k + 2) });
  }
  if (sites.length !== 1) throw new Error(`displayQueue: ${sites.length} 'movhu (abs32),d0; mov <"DISPLAY">,a0' sites${sites.length ? ': ' + sites.map((x) => h8(0x50000000 + x.at)).join(', ') : ''}, want 1`);
  return { ...sites[0], base };
}
export function displayQueue(img) {
  const { word, base } = displayQueueSite(img), w = word - base;
  return { queue_word: word, queue_id: img[w] | img[w + 1] << 8 };
}

// The display task init (fact 'display.task_init', and through bin/port.mjs the place of E143's DISPLAY_TASK_INIT
// 0x501c2f13, src/lab/display.mjs, which the lab calls and whose frame is its one call site's): the function that
// creates the DISPLAY queue (displayQueue's site). Its entry is the lowest called offset within TASK_INIT_SPAN bytes
// before the site that follows a ret or retf and from which the instructions run to the site with no return between.
// E143's 0x501c2f13, called from its boot at 0x50024a6c, and the places the ports gave on E146, E147, E144, E139, E137,
// E142 and E140, and E144's and E134's, which src/fw/models.mjs gave by hand before the rule (D), are the rule's (X, a
// byte scan of each expanded image). On E145, E125, E133, E130, E129 and E132 the maps had placed E143's first
// instruction 13 bytes past the entry, after a trace call these builds make first (`mov 1,d0; mov <name>,a0; call`,
// E130 0x501fef3d, D), as E134 does; E145's init 0x501eb17f is called once, from 0x50022054 (X). On the E118 family the
// entry found is not checked. Undefined where none.
const TASK_INIT_SPAN = 0x400;
export function displayTaskInit(img) {
  const e = entryOf(img, displayQueueSite(img).at, TASK_INIT_SPAN);
  return e === undefined ? undefined : 0x50000000 + e;
}
// The entry of the function that holds offset `at`: the lowest called offset within `span` bytes before it that
// follows a ret or retf and from which the instructions run to it with no return between; undefined where none.
function entryOf(img, at, span) {
  const called = new Set(callsWhere(img, (t) => t < at && t >= at - span && isRet(img, t - 3)).map((c) => c.to));
  return [...called].sort((x, y) => x - y).find((e) => runsTo(img, e, at));
}
// Whether the instructions from offset `from` run to offset `to` with no ret or retf between (calls stepped over).
function runsTo(img, from, to) {
  let p = from;
  while (p < to && !isRet(img, p)) p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
  return p === to;
}

// The display init's second part (fact 'display.init_2nd', src/lab/display.mjs H-DISPINIT2): a build whose display
// init leaves the devices' setup to the first DISPLAY OPEN calls it from the OPEN's case, once, behind a guard word,
// `mov (F),d0; cmp d2,d0; bne; mov 1,d0; mov d0,(F); call I` (d2 cleared in the DISPLAY loop: E125 0x50228cc7, F
// 0x61f8f0c4, I 0x50170a21, d2 cleared at 0x50228b6e, D). I opens with the trace "[DISP] <COM> :display_init_2nd"
// and sets the EVF's frame period word (its call 0x501724f4, the setter 0x50172b10 with 16683, D), which E143's
// display task init sets itself (0x501c2fd5 -> 0x50023ab6 -> 0x50023cec, D). E125, E129 and E132 hold the trace, the
// 15 other bodies not, and on those three one guarded call calls I (E129 I 0x5015137b, E132 0x50151369, both F
// 0x6238cc34; X, a byte scan). Returns {entry: I, once: F}, or null where the trace is not held; throws
// unless one function loads it and one guarded call calls it.
const INIT_2ND = '[DISP] <COM> :display_init_2nd', INIT_2ND_SPAN = 0x40, INIT_2ND_GUARD = 0x10;
export function displayInit2nd(img) {
  const at = findString(img, INIT_2ND, { nul: true, after: true });
  if (!at.length) return null;
  const { base } = imageBase(img), loads = at.flatMap((o) => loadsOf(img, base + o));
  const entries = [...new Set(loads.map((p) => entryOf(img, p, INIT_2ND_SPAN)))];
  if (entries.length !== 1 || entries[0] === undefined) throw new Error(`displayInit2nd: ${loads.length} loads of the trace in ${entries.length} functions, want one function`);
  const entry = entries[0], guarded = [];
  for (const p of callsTo(img, entry)) {
    if (!bytesAt(img, p - 8, [0x80, 0x01, 0xfc, 0x81])) continue;
    const once = u32(img, p - 4);
    for (let q = p - 8 - INIT_2ND_GUARD; q < p - 8; q++) if (bytesAt(img, q, [0xfc, 0xa4]) && u32(img, q + 2) === once) { guarded.push(once); break; }
  }
  if (guarded.length !== 1) throw new Error(`displayInit2nd: ${guarded.length} guarded calls of ${h8(0x50000000 + entry)}, want 1`);
  return { entry: 0x50000000 + entry, once: guarded[0] };
}

// The asynchronous DISPLAY requests (fact 'dispq.sends', src/lab/play.mjs S-DISPQ): every OlyQeWr (E143's 0x5002c151,
// at its place in the build) whose queue id is the DISPLAY queue word's (displayQueue): `movhu (word),d0` and, within
// DQ_WALK instructions after it, a call of OlyQeWr as the first call; its return address. Those read send a 16-byte
// DISPLAY message with timeout -1, the size at the descriptor's +4 (E137's loads at 0x5015ebe5, 0x5015fff8,
// 0x501690b2, 0x5017a39f, 0x505bd14b and 0x50c14748, E144's 0x5017247f, D). E137's 0x5016000b sends cmd 19 (`mov
// 19,d0; mov d0,(12,sp)`) after the trace "DISPLAY_STATIC_ELECTRICITY_CTRL2" (0x5015ffce, D), every 200 ms from about
// 5 s of idle on (X), as E144's 0x50172492 (src/fw/models.mjs gave it by hand before the rule, D: the same bytes) and
// E134's 0x5016b14e. 10 on E143 (its lab's own request, 0x503eba07, reads the queue id from the target table instead
// and is not among them, D), E146 and E147, 12 on E137, E139, E140, E142, E144 and E118, 13 to 15 on the other bodies
// (X, a byte scan of each expanded image at the port's place of OlyQeWr).
const DQ_WALK = 8;
// The DISPLAY queue's calls of fn: each `movhu (word),d0` whose first call within DQ_WALK instructions is fn, as
// {at: the load's offset, call: the call's address, ret: its return's}.
function queueCalls(img, fn) {
  const out = [];
  for (const p of halfLoads(img, displayQueue(img).queue_word)) {
    for (let q = p, k = 0; k < DQ_WALK; k++) {
      const c = callAt(img, q);
      if (c) { if (0x50000000 + c.to === fn) out.push({ at: p, call: 0x50000000 + q, ret: 0x50000000 + q + c.len }); break; }
      q += insnLength(img[q], img[q + 1]);
    }
  }
  return out;
}
const displaySends = (img, qewr) => queueCalls(img, qewr).map((c) => c.ret);

// The display sync (fact 'display.sync', src/lab/camapp.mjs S-DISPSYNC): two functions of the display manager's API,
// each found by the API id its first trace call loads, `mov id,Dn|An` (fc cc..cf / fc dc..df imm32) within API_HEAD
// bytes of its entry, the entry a call target after a return from which the code runs straight to the load, and the
// application's sync-word setter its release calls:
// - request (id 0x10035; E143 0x503e4dd5, E137 0x502bd2d2: `mov 4,d0; mov 1,d1; mov 0x10035,a0; call` after three
//   register moves, D): the GUI's display update (E137 0x507d5375 and 18 more calls of it) with d0 the request type
//   and d1 the device code (1 the TFT: mask 1 by the jump table after its trace, D). Type 3 is a synced update: the
//   request handler (0x505b98fa) puts the device's manager block in state 4, whose path (0x505ba446) only marks it
//   pending (0x505ba502: byte 3) and commits nothing (D). E137's GUI asks for it while the application's sync word
//   for the TFT (0x61e99838, read by getDispSync 0x507a28b6) is set: the GUI's mode for the device is then 4
//   (0x507d4ec8), whose update sends type 3 (0x507d5370, D). CameraCommon::setDispSync (0x507ebdff, API 0x1012d) sets
//   the word when the GUI's guiUtility::setDispSync (0x50dfd47d, 155 calls) asks, which it does at the start (X);
// - image sync (id 0x10037; E143 0x503e50ec, E137 0x502bd5bc, D): d0 the kind, d1 the device code, a0 1 for the
//   image events (handlers 0x505b9bac, 0x505b9c0d, 0x505b9c6e for kinds 1, 2, 0; a0 0 picks three others), which
//   pass the manager events 9, 10 and 11 (0x505b9c3a: `mov 10,d0; movhu d0,(4,a2)`). The manager takes an event
//   only where its table, 9 states a row from event 6 (E137 0x6071f064, read by 0x505bb140 from 0x505ba70f; E125
//   0x607182cc, 0x505b5829), admits the block's state: event 9 in states 1 and 3, 10 in 2 and 4, 11 in 1 to 4 (D),
//   and then commits as 0x505bb3ef(1) for states 1 and 3, (2) for 2 and 4 (0x505ba735, 0x505ba757). A type-3
//   request leaves the block in state 3 from 0 or 3 (E125 0x505b4c25; E137 0x505ba502, D; X on both), so kind 1
//   commits it and stopRecView's kind 2 does not (X: E137's block stays in state 3 and 0x505bb3ef is not called).
//   The table's 108 bytes from event 6 are the same on every body but the E118 and E120 ones (X, a byte scan of
//   each expanded image), and E125's image sync and manager have E137's form (D);
// - sync_set: the image sync has one caller, the shooting sequence's stopRecView (E137 0x5097983b, E143 0x50cb34be),
//   which first clears both panels' sync words, `clr d0; mov 2,d1; call` within RELEASE_SPAN bytes before it (E137
//   0x509797eb, D), and then sends kind 2 with a0 1. The setter (E137 0x507a2fa4, E143 0x50ab43cd) stores d0 into the
//   TFT's word for d1 0, the EVF's (0x61e9983c) for 1, both for 2 (D). The release (kind, panels): kind 1, the
//   setter called once with d1 2.
// One request, one image sync with one caller and that caller's setter on each of E143, E146, E147, E144, E139, E134,
// E137, E142, E140, E145, E125, E133, E130, E129 and E132 (X, a byte scan of each expanded image; a second candidate
// after a return inside the image sync, at +14, is no call target).
// The E118 family has a display sync module of another form (E122, D): its request is api_disp_Disp_Update_Osd
// (0x502c9c6c), whose trace loads its name, `mov "api_disp_Disp_Update_Osd",a0` (fc dc imm32), where the others load
// the id (by name only where no entry loads the id): d0 the sync type, d1 the device code (1 the TFT, 2 the
// EVF: the GUI's 0x506c09e4..0x506c0a04). Type 3 queues the OSD update in the device's manager block (0x618a37f4 +
// 56 n, set up by MODELS mm_init) as command 4 (0x50483cda), which leaves the block in state 3 from 0 or 3 and
// commits nothing (0x50484370..0x504843ae; the commit 0x50309dc5 not called after the GUI's update, X); an image
// update (commands 1, 3, 5, the through image's) commits both. The GUI sends type 3 while the TFT's sync word
// (0x61600a24, getDispSync 0x50694c65) is set and neither layer-custom word is (0x506c0d01..0x506c0dd4, D); the
// application's setDispSync (API 0x1012d, 0x506d5889 -> 0x5069cc64 -> 0x50695318) sets it at the start (X, 1.5 s).
// Its image sync (id 0x10037, 0x502c9f95, D) takes d0 the kind, d1 the device code, a0 1 for the display sync's own
// blocks; kind 1 passes the block's command 12 (0x50483e97), which the handler 0x50484490 does not take (X: the state
// stays 3, nothing committed), kind 2 command 16, the image's commit, and kind 0 command 17 (0x50483f11), which
// commits the OSD in states 1 and 3 and the image in 2 and 4 (0x504844dd..0x504844f7, D; X: kind 0 commits the
// pending OSD), so the family's release kind is 0. The image sync's one caller is a wrapper (0x502c07ea, by the
// release's codes 15, 16, 18 for kinds 1, 2, 0), whose two callers are stopRecView's (0x508119af, 0x508119d5): each
// after a clear of one panel's sync word, `clr d0; mov d0,d1; call` (the TFT) and `clr d0; mov 1,d1; call` (the EVF,
// 0x5081199c, 0x508119bf), for its setter takes d1 1 for the EVF and any other value for the TFT (0x50695318, D). The
// release: kind 0, the setter called with d1 0 and 1. E118 has the same API (D): the request 0x502b147a by its name
// (0x502b1480) and an image sync with no id load, read by the name its trace loads (0x502b16f2, `mov
// "api_disp_dummy_Disp_Update_Force_Disp_Sync",a0`; E122's 0x502c9fad loads it too, after the id), with E122's argument
// checks and codes (0x502b173e..0x502b1801), the wrapper 0x502a9281 and stopRecView's two calls of it after the
// per-panel clears through the setter 0x506a6b0f (0x5082200b, 0x5082202f). Its display sync module is another one
// (2026-10-30, D): the request maps type 3 to the module's async OSD update (exec 5, 0x502b1513..0x502b1521; with bit
// 31 set exec 3, which waits), which from the idle state 8 leaves the device's state byte at 2 and commits nothing
// (0x5046af6d -> 0x5046b691, 0x5046b7c7..0x5046b7cb); code 18 (kind 0, a0 1: 0x5046b188 -> 0x5046b1a2), admitted in
// states 0..3 (0x5046bb6e), commits the OSD in states 0 and 2 and the image in 1 and 3 (0x5046b281..0x5046b2b2, the
// commit 0x5046c0c0 with 1 or 2) and leaves state 8: the same release, kind 0 (X: the GUI's type-3 updates at 0.22 s
// and 2.2 s committed by the VSC commit 0x502e2174 after it). E120 has neither name and the same module (its force path
// 0x5044737e is E118's 0x5046b1a2, D) behind the API's record form (2026-10-30, D): the request
// api_disp_Disp_Sync_Update_Osd_Multi_Ext (0x502a6042, its name loaded 0x13 bytes in, NAME_HEAD) takes a0 a record of
// the OSD handles, the u16 type at +16 and the device code at +20 (1 the TFT; 0x502a6062..0x502a607b), and passes the
// type to the module as the exec (3 waits, 5 is the async update, else 1; 0x502a608b..0x502a6097 -> 0x50447127); the
// GUI's synced update sends type 5 (0x5067b98e, X: at 0x0108 with the OSD handles, nothing committed after it). The
// image sync api_disp_Disp_Sync_Force_Update_Multi_Ext (0x502a663b) takes a0 a record of the u16 code at +0 and the
// device code at +4 (0x502a664b..0x502a665e), the codes the other forms' wrapper passes, 15, 16 and 18 (the compares
// 0x502a6689..0x502a6693, which the rule checks), 18 into the force path's a0 0 (0x502a66a4 -> 0x50447364): kind 0's
// release. Its two callers are stopRecView's own (0x507ccd72, 0x507ccd98), each after a clear of one panel through the
// setter 0x50653b0f (d1 1 the EVF, else the TFT; 0x507ccd5f, 0x507ccd82). The fact gains the record's fields
// (MULTI_EXT; X: with the movie time answered and the GUI's 0xf001 posted by hand, exploration only, E120's TFT start
// composed its shooting screen after one release of code 18 for device 1).
// Returns {request, image_sync, sync_set, kind, panels} (and record on the record form), or undefined where the request
// or the image sync is missing; throws for two candidates of one id or name, a request and an image sync of two forms,
// a record form's image sync without the three code compares, an image sync of another form without exactly one caller,
// or a caller without exactly one clear of both panels or, through a wrapper (the record form: directly), one clear of
// each panel.
const DISPLAY_API = { request: 0x10035, image_sync: 0x10037 }, API_HEAD = 16, RELEASE_SPAN = 0x80, WRAPPER_SPAN = 0x80;
// the names a trace loads where no entry loads the id, in order: the E118 family's register form, then E120's record
// form (MULTI_EXT names the record's fields)
const DISPLAY_API_NAMES = {
  request: ['api_disp_Disp_Update_Osd', 'api_disp_Disp_Sync_Update_Osd_Multi_Ext'],
  image_sync: ['api_disp_dummy_Disp_Update_Force_Disp_Sync', 'api_disp_Disp_Sync_Force_Update_Multi_Ext'],
};
const MULTI_EXT = { type: 16, device: 20, synced: 5, code: 18, code_at: 0, device_at: 4 }, MULTI_EXT_HEAD = 0x60;
const CMP_D0 = (n) => [0xa0, n];
const CLEAR_BOTH = [0x00, 0x85, 0x02], CLEAR_TFT = [0x00, 0x81], CLEAR_EVF = [0x00, 0x85, 0x01];
// the entries (call targets after a return) from which the code runs straight to a `mov imm32,Rn` of value within
// head bytes (API_HEAD for an id; NAME_HEAD for a name, which E120's request loads after clearing its locals, 0x13
// bytes in, 0x502a6042..0x502a6055, D)
const NAME_HEAD = 0x20;
function apiEntries(img, value, head = API_HEAD) {
  const at = [];
  for (const p of loadsOf(img, value)) {
    for (let e = p - 1; e >= p - head; e--) {
      if (!isRet(img, e - 3)) continue;
      let q = e;
      while (q < p) q += insnLength(img[q], img[q + 1]);
      if (q === p) at.push(e);
    }
  }
  return at;
}
export function displaySync(img) {
  const cand = new Map(Object.entries(DISPLAY_API).map(([k, id]) => [k, apiEntries(img, id)]));
  const { base } = imageBase(img), named = {};
  for (const [k, names] of Object.entries(DISPLAY_API_NAMES)) {
    for (const name of cand.get(k).length ? [] : names) {
      const at = findString(img, name, { nul: true, after: true }).flatMap((o) => apiEntries(img, base + o, NAME_HEAD));
      if (at.length) { cand.set(k, at); named[k] = name; break; }
    }
  }
  const all = new Set([...cand.values()].flat()), callers = new Map();
  for (const c of callsWhere(img, (t) => all.has(t))) callers.set(c.to, [...(callers.get(c.to) ?? []), c.at]);
  const out = {};
  for (const [k, at] of cand) {
    const hits = at.filter((e) => callers.has(e));
    if (hits.length > 1) throw new Error(`displaySync: ${hits.length} ${k} entries (API id 0x${DISPLAY_API[k].toString(16)} or its name): ${hits.map((e) => h8(0x50000000 + e)).join(', ')}, want 1`);
    if (hits.length) out[k] = 0x50000000 + hits[0];
  }
  if (out.request === undefined || out.image_sync === undefined) return undefined;
  const multi = named.request === DISPLAY_API_NAMES.request[1];
  if (multi !== (named.image_sync === DISPLAY_API_NAMES.image_sync[1])) throw new Error(`displaySync: the request ${h8(out.request)} by ${named.request ?? 'its id'} and the image sync ${h8(out.image_sync)} by ${named.image_sync ?? 'its id'}, want one form`);
  const record = multi ? { record: MULTI_EXT } : {};
  if (multi) {
    const head = img.subarray(out.image_sync - 0x50000000, out.image_sync - 0x50000000 + MULTI_EXT_HEAD);
    const codes = [15, 16, MULTI_EXT.code].filter((n) => head.some((x, k) => bytesAt(head, k, CMP_D0(n))));
    if (codes.length !== 3) throw new Error(`displaySync: the image sync ${h8(out.image_sync)} compares the code with ${codes.join(', ') || 'none'} of 15, 16, ${MULTI_EXT.code} within 0x${MULTI_EXT_HEAD.toString(16)} bytes, want all three`);
  }
  const release = callers.get(out.image_sync - 0x50000000);
  if (!multi && release.length !== 1) throw new Error(`displaySync: the image sync ${h8(out.image_sync)} has ${release.length} callers, want 1`);
  // the setters a pattern's calls reach within RELEASE_SPAN bytes before c, the nearest first
  const clears = (c, pat) => {
    const sets = [];
    for (let p = c - pat.length; p >= c - RELEASE_SPAN; p--) {
      const s = bytesAt(img, p, pat) && callAt(img, p + pat.length);
      if (s) sets.push({ at: p, to: 0x50000000 + s.to });
    }
    return sets;
  };
  const both = multi ? [] : clears(release[0], CLEAR_BOTH);
  if (both.length > 1) throw new Error(`displaySync: ${both.length} 'clr d0; mov 2,d1; call' within 0x${RELEASE_SPAN.toString(16)} bytes before the image sync's call at ${h8(0x50000000 + release[0])}, want 1`);
  if (both.length) return { ...out, sync_set: both[0].to, kind: 1, panels: [2] };
  // the E118 family's form: the call is a wrapper's (the nearest entry before it, a call target after a return), whose
  // callers each follow their nearest clear of one panel; on the record form the image sync's own callers do
  let w = release[0];
  while (!multi && w > release[0] - WRAPPER_SPAN && !(isRet(img, w - 3) && callsTo(img, w).length)) w--;
  const wcalls = multi ? release : w > release[0] - WRAPPER_SPAN ? callsTo(img, w) : [];
  const panels = new Map();
  for (const c of wcalls) {
    const near = [[0, clears(c, CLEAR_TFT)[0]], [1, clears(c, CLEAR_EVF)[0]]].filter(([, s]) => s).sort((a, b) => b[1].at - a[1].at)[0];
    if (near) panels.set(near[0], [...(panels.get(near[0]) ?? []), near[1].to]);
  }
  const sets = new Set([...panels.values()].flat());
  if (!wcalls.length || panels.size !== 2 || sets.size !== 1) {
    throw new Error(`displaySync: no 'clr d0; mov 2,d1; call' within 0x${RELEASE_SPAN.toString(16)} bytes before the image sync's call at ${h8(0x50000000 + release[0])}, and ${wcalls.length ? `${multi ? 'its' : `its wrapper ${h8(0x50000000 + w)}'s`} ${wcalls.length} callers follow clears of panels [${[...panels.keys()].join(', ')}] through ${[...sets].map(h8).join(', ') || 'no setter'}` : 'no wrapper entry before it'}, want both panels through one setter`);
  }
  return { ...out, sync_set: [...sets][0], kind: 0, panels: [0, 1], ...record };
}

// The kind-3 VSC's OSD level words (fact 'board.vsc.levels', src/dev/vsccompose2.mjs): channel 0's OSD7..OSD9
// (+0x2e0..+0x2e8), which E122's TFT open sets to 0x100 (`mov 256,d0` and the three stores 0x503097b7..0x503097c6)
// and its level setter to 2 floor(p 128 / 100) for p percent (0x502f9408.., the EVF's 70 %), E120's at 0x502d6c9c and
// 0x502c6d90 (D). E118's open (0x502e1b48) has no such stores, and no word of E118's image holds any of the three
// addresses (X, a byte scan): its code names no level word. Whether the build names them, all three or none: true on
// E122 and E120, false on E118 (X). Throws for a build that names some of them only.
export function vscLevels(img, base) {
  const named = VSC_LEVEL_WORDS.map((o) => wordsOf(img, base + o).length > 0);
  if (named.some((n) => n !== named[0])) throw new Error(`vscLevels: the build names the level words ${VSC_LEVEL_WORDS.filter((o, k) => named[k]).map((o) => h8(base + o)).join(', ')} only, want all three or none`);
  return named[0];
}

// The rec view component's state word and its standby value (fact 'recview', src/lab/camapp.mjs S-RVSTANDBY): each
// state entry of the shooting components' RecView stores its state through `mov a0,a2; mov d0,d2; call S`, S the
// application's `mov d0,(W); retf`; entryStandby does so with `mov n,d0` after its trace, `mov "[RecView]
// entryStandby ",d0` (fc cc imm32) and the trace call (E142 0x508f1cee -> 0x508f2721 -> 0x5074b31c, W 0x61fa73a0;
// E143 0x50c65ff2 -> 0x50c66a25 -> 0x50ab5fe7, W 0x6035e9c8; n 1, D). The application's getRecViewState (E142
// 0x5076f065, API 0x20146) reports a rec view whenever W is not 1 (its gate 0x5074b283, D), and W starts at 0 (X, the
// expanded image). The name is held once, loaded once and the chain found on each of E143, E146, E147, E144, E139,
// E134, E137, E142, E140, E125, E145, E133, E130, E129 and E132, n 1 on all; the E118 family does not hold it (X, a
// byte scan of each expanded image). There the component is the same code without its traces (E120: the helper
// 0x50791b40 and its entries 0x507913b3.. in E143's order, the standby entry third, `mov 1,d0` as E143's 0x50c65ff2,
// D), and the word and value are read by form (recViewByForm): W is the one word whose setter `mov d0,(W); retf` the
// helpers call (each `mov a0,a2; mov d0,d2; call S; mov d2,d0; mov a2,a0`; two per build, entries 2, 3, 1, 4, 5, 6
// and 2, 3, 1, 4 after `mov n,d0`, X on all 18), and the standby value is the state the application's rec view gate
// takes for none, `clr d2; call G; cmp n,d0; beq`, G `mov (W),d0; retf` (E120 0x50654ba2, the first call of
// getRecViewState's inner function 0x50672f5e, n 1, D; E118's 0x506a7c75 and E122's 0x50696381 take 0 for none as
// well). On the 15 bodies holding the trace the form gives the trace rule's word, and the gate's value is its n (X;
// E144 holds a second gate, of 2). Returns {word, standby}, or undefined where neither the name nor the form is
// held; throws for a name held or loaded twice, a chain other than the above, or a form that is not one word with
// one gate.
const RECVIEW_TRACE = '[RecView] entryStandby ', RECVIEW_WALK = 8, RECVIEW_STATE = [0x92, 0x82];
function recViewByForm(img) {
  const words = new Map();                                    // W -> the helpers' offsets
  for (const c of callsWhere(img, (t) => img[t] === 0xfc && img[t + 1] === 0x81 && img[t + 6] === 0xde)) {
    const r = c.at - RECVIEW_STATE.length, e = c.at + c.len;
    if (!bytesAt(img, r, RECVIEW_STATE) || img[e] !== 0x88 || img[e + 1] !== 0x98) continue;
    const w = u32(img, c.to + 2);
    words.set(w, [...(words.get(w) ?? []), r]);
  }
  if (!words.size) return undefined;
  if (words.size !== 1) throw new Error(`recViewByForm: setters of ${[...words.keys()].map(h8).join(', ')} called through 'mov a0,a2; mov d0,d2; call S; mov d2,d0; mov a2,a0', want one word`);
  const [[word, helpers]] = words;
  const states = new Set(helpers.flatMap((r) => callsTo(img, r).filter((p) => img[p - 2] === 0x80).map((p) => img[p - 1])));
  const gates = callsWhere(img, (t) => img[t] === 0xfc && img[t + 1] === 0xa4 && u32(img, t + 2) === word && img[t + 6] === 0xde)
    .filter((c) => img[c.at - 1] === 0x08 && img[c.at + c.len] === 0xa0 && img[c.at + c.len + 2] === 0xc8);
  const standby = gates.length === 1 ? img[gates[0].at + gates[0].len + 1] : null;
  if (standby === null || !states.has(standby)) throw new Error(`recViewByForm: ${gates.length} gates 'clr d2; call G; cmp n,d0; beq' of ${h8(word)}${gates.length === 1 ? ` (n ${standby}, not an entry's state of ${[...states].join(', ')})` : ''}, want one`);
  return { word, standby };
}
export function recViewStandby(img) {
  const { base } = imageBase(img), at = findString(img, RECVIEW_TRACE, { nul: true });
  if (!at.length) return recViewByForm(img);
  const loads = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc);              // mov <name>,d0
  if (at.length > 1 || loads.length !== 1) throw new Error(`recViewStandby: "${RECVIEW_TRACE}" ${at.length} times, loaded ${loads.length} times, want one each`);
  let q = loads[0], traced = false;
  for (let k = 0; k < RECVIEW_WALK; k++, q += insnLength(img[q], img[q + 1])) {
    if (!traced) { traced = !!callAt(img, q); continue; }
    const c = img[q] === 0x80 && callAt(img, q + 2);                                         // mov n,d0; call R
    if (!c) continue;
    const r = c.to, s = bytesAt(img, r, RECVIEW_STATE) && callAt(img, r + RECVIEW_STATE.length);
    const o = s ? s.to : -1;
    if (!s || img[o] !== 0xfc || img[o + 1] !== 0x81 || img[o + 6] !== 0xde) throw new Error(`recViewStandby: entryStandby's call at ${h8(0x50000000 + q + 2)} is not 'mov a0,a2; mov d0,d2; call' to 'mov d0,(abs32); retf'`);
    return { word: u32(img, o + 2), standby: img[q + 1] };
  }
  throw new Error(`recViewStandby: no 'mov n,d0; call' within ${RECVIEW_WALK} instructions after the trace at ${h8(0x50000000 + loads[0])}`);
}

// The ids of the shooting callbacks S-RELSEQ posts (fact 'cbs', src/lab/camapp.mjs CBS): each name's code in the
// build's CBS name table, the one run of CBS_TABLE_MIN or more 8-byte entries {u32 code, u32 address of "CBS_<name>"}
// (E143 0x60dcfb68, 289 entries, the names in alphabetical order, CBS_ABORT_ZOOM first; docs/om1-shutter-spec.md item
// 20, D). The application's callback handler takes the code: E142's (0x50cd6b5a) looks the code less 2 up in a hashed
// table of [code - 2, case] (0x60f6bd24) and posts nothing for a code it does not hold (D). On E142, E140 and E133
// CBS_END_SHOOTING_PICTURE is 369 where it is 211 on E143 and the 14 other bodies, and E142's handler table holds no
// 211: S2's END_SHOOTING_PICTURE reached no state, the still state stayed in 0x5101 and PLAY found no key to take (X).
// Every other name S-RELSEQ posts has E143's code on all 18 expanded images (X, a scan of each). Returns {NAME: code} for the names of CBS_E143, or undefined where the build holds no such table; throws for
// two tables or a name the table lacks.
const CBS_TABLE_MIN = 200, CBS_PREFIX = [0x43, 0x42, 0x53, 0x5f];                          // "CBS_"
export function cbsIds(img) {
  const { base } = imageBase(img);
  const nameAt = (o) => { const a = u32(img, o + 4) - base; return a >= 0 && a + 4 < img.length && bytesAt(img, a, CBS_PREFIX) ? a : -1; };
  const tables = [];
  for (let o = 0; o + 8 <= img.length; o += 4) {
    if (nameAt(o) < 0 || (o >= 8 && nameAt(o - 8) >= 0)) continue;
    let n = 0;
    while (o + 8 * (n + 1) <= img.length && nameAt(o + 8 * n) >= 0) n++;
    if (n >= CBS_TABLE_MIN) tables.push({ o, n });
  }
  if (!tables.length) return undefined;
  if (tables.length > 1) throw new Error(`cbsIds: ${tables.length} CBS name tables (${tables.map((t) => h8(base + t.o)).join(', ')}), want one`);
  const codes = new Map(), { o, n } = tables[0];
  for (let k = 0; k < n; k++) {
    const a = nameAt(o + 8 * k), z = img.indexOf(0, a);
    let name = '';
    for (let p = a + CBS_PREFIX.length; p < z; p++) name += String.fromCharCode(img[p]);
    codes.set(name, u32(img, o + 8 * k));
  }
  const out = {};
  for (const name of Object.keys(CBS_E143)) {
    if (!codes.has(name)) throw new Error(`cbsIds: the CBS name table at ${h8(base + o)} holds no CBS_${name}`);
    out[name] = codes.get(name);
  }
  return out;
}

// The mode dial's positions (fact 'mode_dial', src/lab/play.mjs MODE_DIAL): UI_IN's dial query answers the position
// k (the dial's k-th 0x1901 entry in its group's entry order) with the k-th word of a code table, `cmp 6401,d2` ...
// `mov imm32,a0` (fa ca 01 19 .. fc dc imm32 f3 94) at E143 0x5014c10b, the table 0x602243a0 (3, 4, 62, 53, 54, 55,
// 56, 10, 1, 2 for positions 0..9, then 0; D), and the build names the codes in two tables of its own: MODEDIAL_<name>
// pairs {u32 code, u32 *name} (E143 0x51a389fb: P 1, A 2, S 3, M 4, B 62, MOVIE 10, MY_MODE1..4 53..56, ...) and the
// modedial_to_code table {u32 *name, u32 code} from NON 0 and P 1 (E143 0x5034416c, which has no B; E147's
// 0x5034c894 has MY_MODE5 63, which its MODEDIAL_ pairs lack). The reader is held once on each of 17 unpacked bodies;
// E118's and E120's reads the table in a function of its own, `cmp 6401,d1` ... `extbu d0; call H` (fa c9 01 19 .. 14
// cd; E118 0x5016761f and 0x50167629, H 0x5016a090; E120 0x5015e33a and 0x5015e344, H 0x50160c54), H `extbu d0; asl2
// d0; mov imm32,a0; mov (d0,a0),d0; retf`, once on each of the two and on no other (X, a byte scan of each; D). A few codes have no name in their build (E134's
// 62, which E143 names B; the 61 of E142, E140, E133 and E130; the 60 of E129 and E132, X). The application takes the
// code as its dial state: on E143 the HLS changeMode gets it as modeDial and the GUI's getModeDialState answers the
// API enum's value of its name for each of the ten positions (P 9, A 10, S 11, M 12, B 28, MY_SET1..4 15..18,
// MOVIE 5; X, docs/om1-input-spec.md section 9). Returns {table, names: [[code, name]]}: the table's run-time address
// and the name of each code of its run (up to its first 0, at most MODE_DIAL_RUN words) that the build names, by
// code; table null and no names where the build holds no reader; throws for two readers or two names of one code.
const MODE_DIAL_QUERY = [0xfa, 0xca, 0x01, 0x19], MODE_DIAL_LOAD = 24, MODE_DIAL_RUN = 16, MODE_DIAL_QUERY_D1 = [0xfa, 0xc9, 0x01, 0x19],
  MODE_DIAL_CALL = [0x14, 0xcd], MODE_DIAL_GET = [0x14, 0x54, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x00, 0xde], MODEDIAL = 'MODEDIAL_';
export function modeDial(img) {
  const { base } = imageBase(img), at = [];
  for (let o = img.indexOf(MODE_DIAL_QUERY[0]); o >= 0; o = img.indexOf(MODE_DIAL_QUERY[0], o + 1)) {
    if (!bytesAt(img, o, MODE_DIAL_QUERY)) continue;
    for (let k = o + MODE_DIAL_QUERY.length; k < o + MODE_DIAL_LOAD; k++) if (img[k] === 0xfc && img[k + 1] === 0xdc && img[k + 6] === 0xf3 && img[k + 7] === 0x94) at.push(k);
  }
  if (!at.length) {
    for (let o = img.indexOf(MODE_DIAL_QUERY_D1[0]); o >= 0; o = img.indexOf(MODE_DIAL_QUERY_D1[0], o + 1)) {
      if (!bytesAt(img, o, MODE_DIAL_QUERY_D1)) continue;
      for (let k = o + MODE_DIAL_QUERY_D1.length; k < o + MODE_DIAL_LOAD; k++) {
        const c = bytesAt(img, k, MODE_DIAL_CALL) ? callAt(img, k + 1) : null;
        if (c && bytesAt(img, c.to, MODE_DIAL_GET)) at.push(c.to + 2);
      }
    }
  }
  if (!at.length) return { table: null, names: [] };
  if (at.length > 1) throw new Error(`modeDial: dial table reads at ${at.map((k) => h8(0x50000000 + k)).join(', ')}, want one`);
  const table = u32(img, at[0] + 2), codes = [];
  for (let k = 0; k < MODE_DIAL_RUN; k++) {
    const o = table - base + 4 * k;
    if (o < 0 || o + 4 > img.length) throw new Error(`modeDial: the dial table ${h8(table)} is not in the image`);
    const c = u32(img, o);
    if (c === 0) break;
    codes.push(c);
  }
  // the build's names: a string at the run-time address a, or null
  const cstr = (a) => {
    const o = a - base;
    if (o < 0 || o >= img.length) return null;
    let e = o;
    while (e < img.length && e - o < 64 && img[e] >= 0x20 && img[e] < 0x7f) e++;
    return img[e] === 0 && e > o ? String.fromCharCode(...img.subarray(o, e)) : null;
  };
  const names = new Map(), name = (code, n) => {
    if (names.has(code) && names.get(code) !== n) throw new Error(`modeDial: code ${code} is both ${names.get(code)} and ${n}`);
    names.set(code, n);
  };
  for (const s of findString(img, MODEDIAL + 'P', { nul: true, after: true })) {
    for (const p of wordsOf(img, base + s)) {
      if (u32(img, p - 4) !== 1) continue;
      for (let q = p - 4; q + 8 <= img.length; q += 8) {
        const n = cstr(u32(img, q + 4));
        if (n === null || !n.startsWith(MODEDIAL)) break;
        name(u32(img, q), n.slice(MODEDIAL.length));
      }
    }
  }
  for (let o = 0; o + 16 <= img.length; o += 4) {
    if (u32(img, o + 12) !== 1 || u32(img, o + 4) !== 0 || cstr(u32(img, o)) !== 'NON' || cstr(u32(img, o + 8)) !== 'P') continue;
    for (let q = o; q + 8 <= img.length; q += 8) {
      const n = cstr(u32(img, q));
      if (n === null || !/^[A-Z][A-Z0-9_]*$/.test(n)) break;
      name(u32(img, q + 4), n);
    }
  }
  return { table, names: [...new Set(codes)].filter((c) => names.has(c)).sort((x, y) => x - y).map((c) => [c, names.get(c)]) };
}

// The property store's module init (fact 'prop_store', src/lab/menu.mjs H-STOREINIT): the fifth init of the settings
// init chain (E143 0x503dae30, called once from the boot at 0x501e9060, before the settings-DB init at 0x501e907b), at
// E143 0x503ee2d6 (the chain's call 0x503dae75). It clears the store's object caches, sets id 6000's cell and keeps the
// data pointers of three objects in three words at P, P + 4, P + 8: `mov imm32,d0; call R; mov a0,(abs32)` three times
// back to back (fc cc K .. dd .. fc 80 P, 19 bytes each; E143 0x503ee368: kinds 0x85d4, 0x8b64, 0x8b54 through the
// registry's 0x500417b0, P 0x62a65e0c), then reads its cache switch, `mov imm16,d0; mov 0,a0; clr d1` (2c .. .. 90 00 04;
// kind 3505), and clears the staged-write flag. The three are the mode store: the nine banks (P, 0x503ee82b), the two
// rows of every id 0..2128 that the mode recall lists 0x605f9134 select (P + 4, 0x503ee85c / 0x503ee885) and the
// working copy of every id (P + 8, 0x503ee8b1 / 0x503ee8d7), whose data a mode change copies with its pointer (the stage
// 0x503eeba1, docs/om1-settings-spec.md section 2.2; D). One such run on each of the 18 unpacked bodies, preceded by a
// called entry (X, a byte scan of each). Returns {init, objects}: the init's entry (disassembly notation) and P (run
// time), or undefined where the build holds no such run; throws for two runs or a run with no entry.
// The read of the factory calibration word 2164 in the HDMI connect check's predicate (fact 'hdmi.calib';
// docs/hle-gaps/4.9.md 4.9.1, 4.9.2): E146's and E147's predicate (E146 0x50409695, E147 0x5041779c; E143's
// 0x5040dad7 has no such read, D) reads data object kind 0x874 through a wrapper of the settings read and answers 0
// when the value is above 0xfe000000: `mov 2164,d0; mov 0,a0; clr d1` (2c 74 08 90 00 04), the call of the wrapper
// (dd rel32 00 04), `mov d0,d2` (82), `cmp -33554432,d2` (fc ca 00 00 00 fe), `bls +3` (c7 03), `clr d3` (0c) (E146
// 0x504096c5..0x504096db, E147 0x504177cc..0x504177e2, D). The wrapper is `exthu d0; exthu d1; call read,[d2,d3],12;
// ret [],4` (1c 1d dd rel32 c0 0c df 00 04; E146 0x503eb4a0, E147 0x503f91d9). {call, read}: the wrapper call's
// address and the settings read's (disassembly notation), or null where the build has no such run (E143); throws for
// two runs or a wrapper of another shape.
const CALIB_READ = [0x2c, 0x74, 0x08, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, 0x00, 0x04, 0x82, 0xfc, 0xca, 0x00, 0x00, 0x00, 0xfe, 0xc7, 0x03, 0x0c];
const CALIB_WRAPPER = [0x1c, 0x1d, 0xdd, null, null, null, null, 0xc0, 0x0c, 0xdf, 0x00, 0x04];
export function hdmiCalib(img) {
  const at = [];
  for (let o = img.indexOf(0x2c); o >= 0 && o + CALIB_READ.length <= img.length; o = img.indexOf(0x2c, o + 1)) if (bytesAt(img, o, CALIB_READ)) at.push(o);
  if (!at.length) return null;
  if (at.length > 1) throw new Error(`hdmiCalib: ${at.length} reads of the calibration word 2164 compared with 0xfe000000 (${at.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  const call = at[0] + 6, wrapper = callAt(img, call).to;
  if (!bytesAt(img, wrapper, CALIB_WRAPPER)) throw new Error(`hdmiCalib: the callee ${h8(0x50000000 + wrapper)} of ${h8(0x50000000 + call)} is not the settings read's wrapper`);
  return { call: 0x50000000 + call, read: 0x50000000 + callAt(img, wrapper + 2).to };
}

// The sizes of a picture of the firmware's 1600 x 1200 size, one an image aspect (fact 'pic_sizes', H-PICSIZE in
// src/lab/rec.mjs; docs/hle-gaps/4.3.md 4.3.69). Each picture size has a list of 8-byte records {u32 the aspect, u16
// width, u16 height}, ended by the aspect 128; a table of {u32 the size, u32 its list} names them, and a getter answers
// the size of (size, aspect) (D: E143 the getter 0x50be6229, the table 0x60362eb4, this list 0x60e77190 of its size 8,
// which the setting names of the older bodies call PS_2M). The aspect is MODE_ASPECT_RATIO's value: 1 4:3, 2 3:2, 3
// 16:9, 4 1:1, 9 3:4 (the setting names; 5 to 8 are 5:4, 7:6, 6:5 and 7:5 by their sizes). Found by its first three
// records and the fourth's aspect, one place on each of the 19 bodies (X, a byte scan); the fourth is 1200 x 1200 on
// E143, E146 and E147 and 1216 x 1216 on the others. Returns its address in disassembly notation; throws for none or two
const PIC_SIZES = [[1, 1600, 1200], [2, 1584, 1056], [3, 1536, 864]]
  .flatMap(([a, w, h]) => [a, 0, 0, 0, w & 0xff, w >> 8, h & 0xff, h >> 8]);
export function picSizes(img) {
  const at = oneAt(img, [...PIC_SIZES, 4, 0, 0, 0], 'picSizes', 'size lists of 1600 x 1200');
  if (at === null) throw new Error('picSizes: no size list of 1600 x 1200');
  return 0x50000000 + at;
}

const PROP_STORE_UNIT = 19, PROP_STORE_SPAN = 0x100;
export function propStore(img) {
  const unit = (k, want) => img[k] === 0xfc && img[k + 1] === 0xcc && img[k + 6] === 0xdd && img[k + 13] === 0xfc && img[k + 14] === 0x80 &&
    (want === null || u32(img, k + 15) === want);
  const callee = (k) => callAt(img, k + 6).to, found = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!unit(o, null)) continue;
    const p = u32(img, o + 15), u2 = o + PROP_STORE_UNIT, u3 = u2 + PROP_STORE_UNIT, tail = u3 + PROP_STORE_UNIT;
    if (!unit(u2, p + 4) || !unit(u3, p + 8) || callee(u2) !== callee(o) || callee(u3) !== callee(o)) continue;
    if (bytesAt(img, tail, [0x2c, null, null, 0x90, 0x00, 0x04])) found.push([o, p]);
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`propStore: object-pointer runs at ${found.map(([o]) => h8(0x50000000 + o)).join(', ')}, want one`);
  const [[at, objects]] = found, e = entryOf(img, at, PROP_STORE_SPAN);
  if (e === undefined) throw new Error(`propStore: no called entry within ${PROP_STORE_SPAN} bytes before the run at ${h8(0x50000000 + at)}`);
  return { init: 0x50000000 + e, objects };
}

// The settings init chain (src/lab/menu.mjs settingsChainOf; docs/hle-gaps/4.6.md 4.6.8, 4.6.9), read from the
// property store's init (propStore's `init`, disassembly notation), the chain's sixth call. The chain is a flat run of
// calls: the first `call S1; mov d0,d2; exthu d0; cmp 0,d0; bne` (call, 82 1c a0 00 c9 nn), each next one behind the
// guard `mov d2,d0; exthu d0; cmp 0,d0; bne` (88 1c a0 00 c9 nn) and followed by `mov d0,d2`, every bne skipping its
// call and that mov; then `call T1; clr d0; call T2; call T3; mov d2,d0; exthu d0; ret` (00 between the first two,
// 88 1c df after the third). It has no prologue of its own (the boot's `call` saves d2) and follows a return. E143
// 0x503dae30: 14 steps (the init the sixth, at 0x503dae75), T 0x503e8e8f, 0x50421080, 0x503ed455; E146 0x503d6f01
// and E147 0x503e4c08 in the same form, 14 steps, the init the sixth (D, their disassembly); the rule reads one on
// E144, E148 and E139 too (0x502bdb43, 0x502c0f11, 0x502bb7d1, 14 steps each) and none on the other 12 unpacked bodies
// (X). Returns {entry, steps, tail} (disassembly notation), or undefined where no call to the init sits in that form;
// throws for two such calls.
const CHAIN_FIRST = [0x82, 0x1c, 0xa0, 0x00, 0xc9], CHAIN_GUARD = [0x88, 0x1c, 0xa0, 0x00, 0xc9], CHAIN_MAX = 64;
export function settingsChain(img, init) {
  const callOf = (p) => { const c = callAt(img, p); return c && (c.len === 7 || c.len === 5) ? c : null; };
  // the chain from entry e, or null where its bytes leave the form
  const parse = (e) => {
    if (!isRet(img, e - 3)) return null;
    const steps = [];
    let p = e, c = callOf(p);
    if (!c || !bytesAt(img, p + c.len, CHAIN_FIRST)) return null;
    steps.push(c.to);
    p += c.len + 4;                                      // at the first bne (c9)
    for (;;) {
      const bne = p, q = bne + 2;                        // q: the call the bne skips
      const k = callOf(q);
      if (!k || img[q + k.len] !== 0x82 || bne + ((img[bne + 1] << 24) >> 24) !== q + k.len + 1) return null;
      steps.push(k.to);
      p = q + k.len + 1;
      if (!bytesAt(img, p, CHAIN_GUARD)) break;
      p += 4;
      if (steps.length > CHAIN_MAX) return null;
    }
    const t1 = callOf(p);
    if (!t1 || img[p + t1.len] !== 0x00) return null;
    const t2 = callOf(p + t1.len + 1), t3 = t2 && callOf(p + t1.len + 1 + t2.len);
    if (!t3 || !bytesAt(img, p + t1.len + 1 + t2.len + t3.len, [0x88, 0x1c, 0xdf])) return null;
    return { entry: 0x50000000 + e, steps: steps.map((s) => 0x50000000 + s), tail: [t1.to, t2.to, t3.to].map((s) => 0x50000000 + s) };
  };
  const target = init - 0x50000000, found = new Map();
  for (const at of callsTo(img, target)) {
    // back from the init's call over the guarded steps to the first, then the whole chain read forward from there
    let u = at, e = null;
    for (let n = 0; n <= CHAIN_MAX && e === null; n++) {
      const back = (end) => [7, 5].filter((l) => callOf(end - l)?.len === l).map((l) => end - l);
      if (bytesAt(img, u - 6, CHAIN_GUARD) && img[u - 7] === 0x82) {
        const prev = back(u - 7);
        if (prev.length !== 1) break;
        u = prev[0];
      } else if (bytesAt(img, u - 6, CHAIN_FIRST)) {
        const first = back(u - 6);
        if (first.length === 1) e = first[0];
        break;
      } else break;
    }
    const chain = e === null ? null : parse(e);
    if (chain && chain.steps.includes(init)) found.set(chain.entry, chain);
  }
  if (found.size > 1) throw new Error(`settingsChain: ${found.size} chains call the property store's init ${h8(init)}, at ${[...found.keys()].map(h8).join(', ')}; want one`);
  return found.size ? [...found.values()][0] : undefined;
}

// The exposure module's parameter init (src/lab/menu.mjs exposureParamsOf; docs/hle-gaps/4.3.md 4.3.76), which the boot
// calls right after the settings init chain and before the settings-DB init (E143 0x501e9067 -> 0x502d03a7, D). It
// clears the module's movie byte, caches the data addresses of its camera state kinds and hands the module's parameter
// getter to the shutter limiter: `clr d0; movbu d0,(abs32); call; mov G,a0; call R; ret [],4` (00 fc 82 .. dd|cd ..
// fc dc G dd|cd .. df 00 04), where R, or the function R calls first, is `clr d0; mov d0,(abs32); mov a0,(W); retf`
// (00 fc 81 .. fc 80 W de 00 00; E143 0x502cea01 -> 0x502ced31, W 0xa333f7bc). The limiter's functions (E143
// 0x502cee70, the step and clamp, and 0x502ced7a, whether a setting moves the limits) read every parameter through the
// getter at W, and none while W is 0 (0x502ced70, D). One such init on E143, E146, E147, E144, E148, E139, E134, E137,
// E140, E142, E125, E130 and E133, none in this form on the other unpacked bodies (X, a byte scan of each). Returns
// {init, getter, word} (the init in disassembly notation, the getter and W run time), or undefined where the build
// holds none; throws for two.
export function exposureParams(img) {
  const call = (o) => { const c = callAt(img, o); return c && (c.len === 7 || c.len === 5) ? c : null; }, found = [];
  const keeper = (o) => (o >= 0 && bytesAt(img, o, [0x00, 0xfc, 0x81]) && bytesAt(img, o + 7, [0xfc, 0x80]) && bytesAt(img, o + 13, [0xde, 0x00, 0x00]) ? u32(img, o + 9) : null);
  for (const o of findBytes(img, [0x00, 0xfc, 0x82])) {
    const c1 = call(o + 7), g = c1 && o + 7 + c1.len;
    if (!c1 || !bytesAt(img, g, [0xfc, 0xdc])) continue;
    const c2 = call(g + 6);
    if (!c2 || !bytesAt(img, g + 6 + c2.len, [0xdf, 0x00, 0x04])) continue;
    const word = keeper(c2.to) ?? keeper(call(c2.to)?.to ?? -1);
    if (word !== null) found.push({ init: 0x50000000 + o, getter: u32(img, g + 2), word });
  }
  if (found.length > 1) throw new Error(`exposureParams: inits at ${found.map((f) => h8(f.init)).join(', ')}, want one`);
  return found[0];
}
// E143's (D, its disassembly)
export const EXPOSURE_PARAMS_E143 = { init: 0x502D03A7, getter: 0x602F240B, word: 0xA333F7BC };

// The boot's firmware version step (src/lab/menu.mjs S-FWVERSION; docs/hle-gaps/4.7.md 4.7.58), in its two parts (D, X:
// one of each on all 19 bodies of MODELS):
//   the flash read  32 bytes from the last 32 of the main block's place in flash (its container head's load address +
//                   the body's length + 32: where the block's tail lies, X on the 19 .BINs) into a buffer: `mov FLASH,a1;
//                   mov 32,d0; mov MODE,d1; call` (fc dd .. 80 20 2d|fccd .. dd), the buffer given just before, `mov
//                   BUF,d0; call; mov d0,a0` (fc cc .. dd .. f1 e0; E143 0x50024626..0x50024643) or `mov BUF,a0` (fc dc
//                   ..; E118 0x50176a85)
//   the store       the camera state's write of kind 0xc082, index 0, with the version, the u16 at the buffer's +16: from
//                   a copy of the buffer on the stack, `call COPY; movbu (21,sp),d2; movbu (20,sp),d3; asl 8,d2; or
//                   d3,d2; mov d2,a1; mov 0xc082,d0; mov 0,a0; clr d1; call SET` (E143 0x501e9983..0x501e99a0; COPY
//                   0x5012a7dc takes the 32 bytes at BUF), or from the buffer, `mov (BUF + 16),a1` beside the same
//                   arguments (E125 0x5018a4a1, E118 0x50176aa5)
// Returns {at (the store's state write), flash, buffer (run time), set (SET)}, or undefined where the image holds no
// such store; throws for two, or for a store whose buffer no such read fills.
export const VERSION_KIND = 0xC082;
const VERSION_ARG = [0xfc, 0xcc, 0x82, 0xc0, 0x00, 0x00], VERSION_STACK = [0xf8, 0xba, 0x15, 0xf8, 0xbb, 0x14, 0xf8, 0xc2, 0x08, 0xf2, 0x1e, 0xf1, 0xe9];
const VERSION_COPY = [0xb0, 0x00, 0xc9, 0x11, 0xfc, 0xdc, null, null, null, null, 0xdd, null, null, null, null, null, null, 0xca, 0x11, 0xfc, 0xdd, null, null, null, null, 0x80, 0x20, 0xdd];
export function versionStore(img) {
  const found = [], index = [0x90, 0x00, 0x04];           // mov 0,a0; clr d1
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (img[o + 2] !== 0x82 || !bytesAt(img, o, VERSION_ARG)) continue;
    const after = bytesAt(img, o + 6, index), set = callAt(img, o + (after ? 9 : 6));
    if (!set) continue;
    let buffer = null;
    if (after && bytesAt(img, o - VERSION_STACK.length, VERSION_STACK)) {
      const copy = callAt(img, o - VERSION_STACK.length - 7);
      if (copy?.len === 7 && bytesAt(img, copy.to, VERSION_COPY)) buffer = u32(img, copy.to + 21);
    } else if (bytesAt(img, o - 6, [0xfc, 0xa1]) && (after || bytesAt(img, o - 9, [0x04, 0x90, 0x00]))) buffer = u32(img, o - 4) - 16;
    if (buffer !== null) found.push({ at: 0x50000000 + o, buffer, set: 0x50000000 + set.to });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`versionStore: ${found.length} stores of state kind 0xc082, at ${found.map((f) => h8(f.at)).join(', ')}; want one`);
  const [{ at, buffer, set }] = found, reads = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (img[o + 1] !== 0xdd || img[o + 6] !== 0x80 || img[o + 7] !== 0x20) continue;
    const mode = img[o + 8] === 0x2d ? 3 : bytesAt(img, o + 8, [0xfc, 0xcd]) ? 6 : 0;
    if (!mode || callAt(img, o + 8 + mode)?.len !== 7) continue;
    if ((bytesAt(img, o - 6, [0xfc, 0xdc]) && u32(img, o - 4) === buffer)
      || (bytesAt(img, o - 15, [0xfc, 0xcc]) && u32(img, o - 13) === buffer && callAt(img, o - 9)?.len === 7 && bytesAt(img, o - 2, [0xf1, 0xe0]))) reads.push(u32(img, o + 2));
  }
  if (reads.length !== 1) throw new Error(`versionStore: ${reads.length} flash reads of 32 bytes into ${h8(buffer)}, which the store at ${h8(at)} takes the version from; want one`);
  return { at, flash: reads[0], buffer, set };
}
// E143's (D, its disassembly)
export const VERSION_STORE_E143 = { at: 0x501E9997, flash: 0x51FFFFE0, buffer: 0x61A92600, set: 0x5004188B };

// The settings store's reset (docs/hle-gaps/4.7.md 4.7.35), read from the settings-DB init (E143 0x503c5473,
// disassembly notation): where the store reads blank, the init keeps setting 15260 and resets the store, `mov
// 15260,d0` (2c 9c 3b), the getter's call (7 bytes), `mov d0,d2; clr d0; mov d0,d1` (82 00 81), the reset's call (E143
// 0x503c54a0 -> 0x503d9cdd, E146 0x503c5e4b -> 0x503d5dae, E147 0x503cfdc3 -> 0x503e38a3; D, their disassembly). The
// reset writes every id's default into the property, the working copy and both rows, fills the custom banks and
// writes the defaults again (4.7.35). The run is looked for in the init's first STORE_RESET_SPAN bytes. Returns the
// reset's entry (disassembly notation); throws where the init holds no such run or more than one.
const STORE_RESET_SPAN = 0x80, STORE_RESET_RUN = [0x2c, 0x9c, 0x3b, 0xdd, null, null, null, null, null, null, 0x82, 0x00, 0x81];
export function storeReset(img, dbInit) {
  const o0 = dbInit - 0x50000000, at = [];
  for (let o = o0; o < o0 + STORE_RESET_SPAN; o++) if (bytesAt(img, o, STORE_RESET_RUN) && callAt(img, o + STORE_RESET_RUN.length)?.len === 7) at.push(o + STORE_RESET_RUN.length);
  if (at.length !== 1) throw new Error(`storeReset: ${at.length} runs of setting 15260's read and the reset's call in the settings-DB init ${h8(dbInit)}'s first ${STORE_RESET_SPAN} bytes, want one`);
  return 0x50000000 + callAt(img, at[0]).to;
}

// The modules' static constructor tables (fact 'ctors', src/lab/osd.mjs MM_CTOR_TABLE and src/lab/menu.mjs
// CTOR_TABLES), as the module loader's constructor runner reads them: for a module, `mov N,d2; cmp 0,d2; beq; mov
// T,a2` and on to the loop `mov (a2),a0; add -32,sp; calls (a0); add 32,sp; inc4 a2; add -4,d2; bgt` (directly or by a
// `jmp`), which calls the N / 4 run-time pointers from T. E143's loader calls one block per module after loading it
// (0x50024f8d.., the module number in d0: 2 -> 0x501e60ae, 4, 6 -> 0x501e60d8, 7 -> 0x501e60ed, 9, and 8 -> 0x501e6124,
// which has a loop of its own) and sets the module's bit in 0xa32df1f4 (D); E122's runner selects the block itself
// (0x5004ca6c: 2, 3 -> 0x5004ca97, 4 -> 0x5004caac, 5 -> 0x5004cac1, 6 -> 0x5004cad6; D). The tables with N > 0 in the
// order of their blocks: E143's [0x60714e78, 15] (the memory managers'), [0x60ef9ad0, 48], [0x615c71d4, 64] and
// [0x617d0310, 6]; E122's [0x6069b240, 11], [0x60a4fdd0, 39], [0x60fdc1a0, 63] and [0x610f1e1c, 14], each table ended
// by 0xffffffff after its N pointers (D). The lab runs the first three by their rank, as on E143 (the fourth is
// E143's module 8, which the lab's start does not load; that E122's is its counterpart is I). Returns [[T, N / 4]]
// (run time), or throws where no block reaches a loop.
const CTOR_LOOP = [0xf0, 0x02, 0xf8, 0xfe, 0xe0, 0xf0, 0xf0, 0xf8, 0xfe, 0x20, 0x52, 0x2a, 0xfc, 0xc1, 0xf3];
const CTOR_BLOCK = [0xfc, 0xce, null, null, null, null, 0xaa, 0x00, 0xc8, null, 0xfc, 0xde];
export function ctorTables(img) {
  const loops = new Set();
  for (let o = img.indexOf(0xf0); o >= 0; o = img.indexOf(0xf0, o + 1)) if (bytesAt(img, o, CTOR_LOOP)) loops.add(o);
  const out = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, CTOR_BLOCK)) continue;
    const next = o + CTOR_BLOCK.length + 4, to = img[next] === 0xdc ? next + s32(img, next + 1) : next;
    if (loops.has(to) && u32(img, o + 2) > 0) out.push([u32(img, o + CTOR_BLOCK.length), u32(img, o + 2) / 4]);
  }
  if (!out.length) throw new Error('ctorTables: no constructor block reaches the runner\'s loop');
  return out;
}

// The flag the display's device open waits on once per frame (fact 'display.frame_wait', src/lab/menu.mjs S-FRAMEWAIT):
// the open loops over its frame count, each pass a 28 ms wait on the flag, `mov 28,d0; mov d0,(4,sp); movhu (abs32),d0;
// mov (d8,sp),a0; exth d0; mov 1,d1; mov 1,a1; call OlyEvWt` (E143 0x501d7e74, word 0x60043088; E144 0x50181d06 and
// 0x50181dbb, word 0x600416ac; E139 0x50182648 and 0x501826fd, word 0x600414b6; E134 0x50211243, word 0x6004172e, D),
// or with `mov Am,a0` for the a0 (E129 0x501ee0ea: mov a3,a0, word 0x604211f4, D), and a frame callback sets it, `movhu
// (abs32),d0; mov 1,d1; exth d0; call` once for each of its two set calls (E144 0x5018220c: 0x5018221b, 0x5018222d,
// registered by 0x50185044 on the channel of the device opened, D; E143 0x501d8ee8, 0x501d8efa; E134 0x50211701,
// 0x50211713, D). Every load of the word is one of these. A wait on each of E143, E146, E147, E144, E139, E134, E137,
// E142, E140, E145, E125, E133, E130, E129, E132, E118 and E122, one word each (E144, E139 and E137 wait at two sites;
// E129 and E132 with `mov a3,a0`); E120 has no such wait (X, a byte scan of each expanded image). Returns the word (in
// the image), or undefined where no such wait is found. Throws for two words, or a load of the word that is neither a
// wait nor a set.
const FRAME_WAIT = [0x80, 0x1c, 0x42, 0x04, 0xfc, 0xac], FRAME_WAIT_TAIL = [0x18, 0x85, 0x01, 0x95, 0x01];
const FRAME_SET = [0x85, 0x01, 0x18];
// the wait's a0, `mov (d8,sp),a0` (5c d8) or `mov Am,a0` (90 + 4m), then its tail and the call: the call's offset or -1
const frameWaitCall = (img, o) => {
  const a0 = o + FRAME_WAIT.length + 4, len = img[a0] === 0x5c ? 2 : (img[a0] & 0xf3) === 0x90 ? 1 : 0;
  const call = a0 + len + FRAME_WAIT_TAIL.length;
  return len && bytesAt(img, a0 + len, FRAME_WAIT_TAIL) && callAt(img, call) ? call : -1;
};
export function frameWait(img) {
  const words = new Set();
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (bytesAt(img, o, FRAME_WAIT) && frameWaitCall(img, o) >= 0) words.add(u32(img, o + 6));
  }
  if (!words.size) return undefined;
  if (words.size > 1) throw new Error(`frameWait: per-frame waits on the flags at ${[...words].map(h8).join(', ')}, want one`);
  const [word] = words, load = [0xfc, 0xac, word & 0xff, word >>> 8 & 0xff, word >>> 16 & 0xff, word >>> 24];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, load)) continue;
    const wait = bytesAt(img, o - 4, FRAME_WAIT) && frameWaitCall(img, o - 4) >= 0, set = bytesAt(img, o + 6, FRAME_SET) && callAt(img, o + 6 + FRAME_SET.length);
    if (!wait && !set) throw new Error(`frameWait: the flag word ${h8(word)} is loaded at ${h8(0x50000000 + o)}, neither a per-frame wait nor a set`);
  }
  return word;
}

// The display code's sleep on the software timer (fact 'display.timer_sleep', src/lab/menu.mjs S-TIMERSLEEP): it
// opens `mov a0,a3; mov d0,d3; clr d2; exthu d3; mov 10,d0; mov d3,d1; ext d1; div d0,d1; mov mdr,d1; cmp d2,d1; bne;
// mov 1,d2` (the timer kind: whether d0 is a multiple of 10) and `mov imm32,a2`, its default callback, which a0
// replaces when not null; it starts a software-timer slot with d0 and the callback and, given no callback, waits on
// the flag the default callback sets with no timeout (E134 0x5020ea33: the start 0x5004f469 at 0x5020ea61, the slot
// written by 0x5004f54e in the table 0xa28a3f7c, OlyEvWt with timeout -1 at 0x5020ea87 on (0x60041700), which the
// callback 0x5020fee3 sets, D; E143 0x501c2e94, E144 0x50170f80, E139 0x50172271, D). E134's TFT open calls it with
// a0 null for its command list's wait (0x50211363, d0 the command's value + 1, D). Found once on each of the 18
// expanded images, after a ret or retf (X, a byte scan). Returns the entry (disassembly notation), or undefined for
// none; throws for two.
const TIMER_SLEEP = [0x93, 0x83, 0x08, 0x1f, 0x80, 0x0a, 0x8d, 0xf2, 0xd1, 0xf2, 0x61, 0xf2, 0xe1, 0xa9, 0xc9, 0x04, 0x8a, 0x01, 0xfc, 0xde];
export function timerSleep(img) {
  const found = [];
  for (let o = img.indexOf(0x93); o >= 0; o = img.indexOf(0x93, o + 1)) {
    if (bytesAt(img, o, TIMER_SLEEP) && isRet(img, o - 3)) found.push(o);
  }
  if (found.length > 1) throw new Error(`timerSleep: software-timer sleeps at ${found.map((o) => h8(0x50000000 + o)).join(', ')}, want one`);
  return found.length ? 0x50000000 + found[0] : undefined;
}

// Whether the hardware-timer start loads a channel's reload with the period it is given less one (fact
// 'timer.reload_less_one'; the software tick asks for 2000, so it runs 2000 us, or 2001 us with the period as the
// reload): after the start's errlog for a null callback, `mov 0x19000401,d0; call errlog` with a `mov n,d1` between
// on some bodies (the image's one load of that code), it either clamps the period to at least 1, `cmp 1,a2; bcc; mov
// 1,a2` (E143 0x500644bb, E139 0x50058c47, D), or takes one off, `cmp 1,a2; bcs; mov 1,d0; sub d0,a2` (E144
// 0x50055f4d, D). E144, E145, E146 and E147 take one off; E143, E139, E134, E137, E142, E140, E125, E129, E130, E132
// and E133 clamp (X, a byte scan of each expanded image). The E118 family has no such errlog: not read (undefined).
// Throws for two errlog sites or a tail that is neither.
const TIMER_NO_CALLBACK = [0xfc, 0xcc, 0x01, 0x04, 0x00, 0x19];
const RELOAD_CLAMP = [0xba, 0x01, 0xc6, 0x04, 0x9a, 0x01], RELOAD_LESS_ONE = [0xba, 0x01, 0xc4, 0x06, 0x80, 0x01, 0xf1, 0x22];
function timerReloadLessOne(img) {
  const at = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (bytesAt(img, o, TIMER_NO_CALLBACK)) at.push(o);
  if (!at.length) return undefined;
  const call = at[0] + 6 + (img[at[0] + 6] === 0x85 ? 2 : 0), t = call + 7;
  if (at.length > 1 || img[call] !== 0xdd || !(bytesAt(img, t, RELOAD_CLAMP) || bytesAt(img, t, RELOAD_LESS_ONE))) throw new Error(`timerReloadLessOne: the timer start's errlog at ${at.map((o) => h8(0x50000000 + o)).join(', ')}, want one followed by a reload clamp`);
  return bytesAt(img, t, RELOAD_LESS_ONE);
}

// The error log errlog(id, ...) (fact 'errlog.entry', and through bin/port.mjs the place of E143's ERRLOG_E143
// 0x50047313, src/lab/rtos.mjs ERRLOG, which the lab hooks while it builds the kernel): the callee of a call right
// after `mov imm32,d0` (fc cc, the id; a `mov imm8,d1`, 85, may come between) whose first ERRLOG_SPAN bytes take the
// id's module, `lsr 24,Dn` (f8 c4..c7 18), and compare it with the module count, `cmp imm8,Dn` (a0 + 5n), right after
// or one 2-byte instruction later. E143's prints "dbg_put() start\n" first and tests the module at 0x5004735c (`lsr
// 24,d0; mov d0,(36,sp); cmp 72,d0`, D); E125's prints the same and tests at 0x50041a2c (`lsr 24,d2; cmp 67,d2`, D);
// E133's holds no such print and tests at 0x5004012e (`lsr 24,d1; cmp 67,d1`, D), as E130's, E129's, E132's and the
// E118 family's (66) do. OlyTaWu's failure path does not lead to it on every body (taWu below). One such callee on
// each of the 18 expanded images, the port's place on the 11 bodies whose map placed one; on each it is also the
// callee most often called right after `mov imm32,d0` (E143 5067 such calls, the next callee 2230; E118 2929, the next
// 1834), and on the 15 bodies that have the hardware-timer start's errlog (0x19000401, above) it is that call's callee
// (X, a byte scan of each expanded image). Returns the entry (disassembly notation); throws unless exactly one.
const ERRLOG_SPAN = 0x60;
const moduleTest = (img, e) => {
  for (let p = e; p < e + ERRLOG_SPAN; p++) {
    if (img[p] === 0xf8 && (img[p + 1] & 0xfc) === 0xc4 && img[p + 2] === 0x18 && [3, 5].some((k) => img[p + k] === 0xa0 + 5 * (img[p + 1] & 3))) return true;
  }
  return false;
};
export function errlogEntry(img) {
  const idCallees = new Set(callsWhere(img, () => true).filter(({ at }) => {
    const q = img[at - 2] === 0x85 ? at - 2 : at;
    return img[q - 6] === 0xfc && img[q - 5] === 0xcc;
  }).map((c) => c.to));
  const found = [...idCallees].filter((e) => moduleTest(img, e));
  if (found.length !== 1) throw new Error(`errlogEntry: ${found.length} callees after 'mov imm32,d0' test the id's module (${found.map((e) => h8(0x50000000 + e)).join(', ')}), want one`);
  return 0x50000000 + found[0];
}

// The kernel's CPU count (fact 'kernel.cpus'): its entry has one stub per CPU that sets the CPU's stack and goes on
// into the kernel, `mov 512,a0; add imm32,a0; mov a0,sp` (24 00 02 fc d0 imm32 f2 f0) then a bra or jmp, all in one
// run (E143 0x5001184c..0x50011875, 4 stubs, the last entering CPU 3's kernel at 0x500128d6; E144 0x50011676..
// 0x50011691, 3 stubs, D, with kcb[380] = 3). The E143 family has 4, the 12 E144-family and the 3 E118-family bodies 3
// (X, a byte scan of each expanded image). Throws unless the stubs found are one run.
const CPU_STUB = [0x24, 0x00, 0x02, 0xfc, 0xd0, null, null, null, null, 0xf2, 0xf0];
function kernelCpus(img) {
  const at = [];
  for (let o = img.indexOf(0x24); o >= 0 && o + CPU_STUB.length <= img.length; o = img.indexOf(0x24, o + 1)) if (bytesAt(img, o, CPU_STUB)) at.push(o);
  // each stub is 11 bytes and its bra (2) or jmp (3)
  if (!at.length || at.some((o, i) => i > 0 && o - at[i - 1] > CPU_STUB.length + 3)) throw new Error(`kernelCpus: kernel-entry stubs at ${at.map((o) => h8(0x50000000 + o)).join(', ') || 'none'}, want one run`);
  return at.length;
}

// The kernel's interrupt handler tables (fact 'kernel.handlers', and through bin/port.mjs the place of E143's
// HANDLER_TABLE_E143 0xa32600c0, src/lab/irq.mjs and src/lab/rtos.mjs HANDLER_TABLE, which the attach observer checks
// after each attach): one table per CPU, which the kernel's attach writes the handler into at the irq's slot, `mov
// imm32,An; mov d0,(d3,An)` for each CPU's table in a run (d3 the irq x 4), the tables a fixed stride apart in the
// uncached view of DRAM (E143 0x5002e95b: 0xa32600c0 + k x 0x590 for its 4 CPUs; E144 0x5003408b: 0xa262ead8 + k x
// 0x2d8; E122 0x5004c82e: 0xa1bf3984 + k x 0x1e8, D). One such run of kernel.cpus stores on each of the 18 expanded
// images, at the place every port had for E143's (the E118 family's map gave E118 and E120 none: E143's address was
// kept, where their attach writes 0xa1bb3994, D; X, a byte scan; the other runs of the form are of 2 stores, of MMIO,
// of the cached view or of a stride below 0x100). Returns the first table, or undefined where none is found; throws
// for two.
const handlerStore = (img, o) => img[o] === 0xfc && (img[o + 1] & 0xfc) === 0xdc && img[o + 6] === 0xf3 && img[o + 7] === (0x4c | (img[o + 1] & 3));
export function handlerTables(img, cpus) {
  const found = new Set();
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!handlerStore(img, o) || handlerStore(img, o - 8)) continue;
    let n = 1; while (handlerStore(img, o + 8 * n)) n++;
    const t = Array.from({ length: n }, (_, k) => u32(img, o + 8 * k + 2)), stride = t[1] - t[0];
    if (n !== cpus || stride < 0x100 || t.some((v, k) => v !== t[0] + k * stride || v < 0xA0000000 || v >= 0xC0000000)) continue;
    found.add(t[0]);
  }
  if (found.size > 1) throw new Error(`handlerTables: handler-table stores of ${[...found].map(h8).join(', ')}, want one`);
  return found.size ? [...found][0] : undefined;
}

// The inter-CPU post's tables (fact 'kernel.ipi' {desc, regs}, and through bin/port.mjs the places of E143's IPI_DESC_E143
// 0x60092cd4 and IPI_REGS_E143 0x60092dd4, src/lab/irq.mjs IPI_DESC, which S-CPU2 reads its rings through): the post
// (E143 0x50035afd) indexes its ring descriptors, 16 bytes each, by target and by its own CPU number from (0x8050), in
// one run `asl 6,d1` (4 CPUs) or `mul 48,d1` (3); `mov d1,a0; add imm32,a0; asl 4,dN; add dN,a0` (E143 0x50035b2f, N 0;
// E144 0x50035372, N 0; E125 0x5003707a and E118 0x500507e0, N 2: D), and rings the doorbell through a word table that
// follows the descriptors, one register per CPU (E143 `mov 0x60092dd4,a0` at 0x50035bc7; E118 0x50050886). One such run
// on each of the 19 expanded images (X, a byte scan). The map had placed the table 0x20 off on E125 and E133 and at
// other data on E118, E120, E122, E129, E130 and E132 (D). Checked: the row is 16 x kernel.cpus bytes, the table is
// word-aligned in the image, each row's descriptors hold the doorbell bits 8, 16, 32 (, 64) in CPU order, and the
// post loads the word table's address within IPI_POST_SPAN. Returns undefined where the run is not found; throws for
// two, or where a check fails.
const IPI_POST_SPAN = 0x100;
export function ipiTables(img, cpus) {
  const found = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xd0 || !bytesAt(img, p - 2, [0xf1, 0xe4])) continue;                                // mov d1,a0; add imm32,a0
    const row = bytesAt(img, p - 5, [0xf8, 0xc1, 6]) ? 64 : bytesAt(img, p - 5, [0xf9, 0x15, 48]) ? 48 : 0;  // asl 6,d1 / mul 48,d1
    const n = img[p + 7] & 3;
    if (row && bytesAt(img, p + 6, [0xf8, 0xc0 | n, 4, 0xf1, 0x60 | n << 2])) found.push({ at: p, row, desc: u32(img, p + 2) });   // asl 4,dN; add dN,a0
  }
  if (found.length > 1) throw new Error(`ipiTables: descriptors indexed at ${found.map((f) => h8(0x50000000 + f.at)).join(', ')}, want one place`);
  if (!found.length) return undefined;
  const { at, row, desc } = found[0], regs = desc + row * cpus, o = desc - imageBase(img).base;
  if (row !== 16 * cpus) throw new Error(`ipiTables: rows of ${row} bytes at ${h8(0x50000000 + at)}, want 16 for each of ${cpus} CPUs`);
  if (desc & 3 || o < 0 || o + row * cpus + 4 * cpus > img.length) throw new Error(`ipiTables: the table ${h8(desc)} is not word-aligned in the image`);
  for (let k = 0; k < cpus * cpus; k++) {
    if (img[o + 16 * k + 12] !== 8 << k % cpus) throw new Error(`ipiTables: descriptor ${k} of ${h8(desc)} has the bit 0x${img[o + 16 * k + 12].toString(16)}, want 0x${(8 << k % cpus).toString(16)}`);
  }
  if (!loadsOf(img.subarray(at, at + IPI_POST_SPAN), regs).length) throw new Error(`ipiTables: the post at ${h8(0x50000000 + at)} does not load ${h8(regs)}, the word after its descriptors`);
  return { desc, regs };
}

// The kernel's mutex lock and unlock (fact 'mutex', and through bin/port.mjs the places of E143's loc_mtx 0x500112f2 and
// unl_mtx 0x500168fb, src/lab/kernel.mjs SVC). Each opens with its argument and the test of its own context check, the
// byte its CPU's kcb points to at +16 for the lock and at +28 for the unlock: `exth d0; mov 0,a3; mov (0x8050),d1;
// asl2 d1; mov <kcbs>,a0; mov (d1,a0),a0; mov (16,a0),a0; movbu (a0),d2; mov 1,d1; cmp 0,d2; bne`, and `exth d0; clr d1;
// mov d1,(4,sp); mov (0x8050),d1; mov <kcbs>,a3; asl2 d1; mov (d1,a3),a0; mov (28,a0),a0; ..` (D). Each form once on each
// of the 19 bodies (X, a byte scan of the expanded images). The map places them so on every body but
// E148, where it put the unlock on the wait on a flag 0x5001648e (E143's wai_flg 0x500169d6) and the lock in another
// function, 0x50011228 (D): its own are 0x50016ec3 and 0x500174af, E144's addresses. Returns {loc, unl} (disassembly
// notation; null where the form is not met); throws for two.
const LOC_MTX = [0x18, 0x9f, 0x00, 0x31, 0x50, 0x80, 0x55, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x84, 0xf8, 0x20, 0x10, 0xf0, 0x48, 0x85, 0x01, 0xaa, 0x00, 0xc9];
const UNL_MTX = [0x18, 0x04, 0x46, 0x04, 0x31, 0x50, 0x80, 0xfc, 0xdf, null, null, null, null, 0x55, 0xf3, 0x87, 0xf8, 0x20, 0x1c, 0xf0, 0x48, 0x85, 0x01, 0xaa, 0x00, 0xc9];
export function kernelMutex(img) {
  const [loc, unl] = [[LOC_MTX, 'mutex locks'], [UNL_MTX, 'mutex unlocks']].map(([form, what]) => oneAt(img, form, 'kernelMutex', what));
  return { loc: loc === null ? null : 0x50000000 + loc, unl: unl === null ? null : 0x50000000 + unl };
}

// The function the audio level's request posts to CPU 2 (fact 'xcpu.level_func', and through bin/port.mjs the place of
// E143's LEVEL_FUNC_E143 0x50aaa173, src/lab/play.mjs XCPU_FUNC, the one post S-CPU2 serves), read at the port's place
// of the return of E143's post 0x50aa9d4e: `mov imm32,a0; call` of the inter-CPU post ends there, and the immediate is
// the function's run-time address (E143 0x60acb193; E118 0x60b24c1f at 0x50b0380f, D). It wakes AUD_LEVEL_MONITOR with
// 3 through its queue (E143 0x50aaa17c), on E129, E130, E132, E133, E145 and the E118 family with 4, there bit 2 of
// its event flag (E118 0x50b03c08; its test at 0x50b046e3); the monitor's branch for it is the same copy, word and
// reply (E143 0x50aaaced, E118 0x50b046eb: D). The maps placed none on the E118 family. Returns the function
// (disassembly notation); throws where the load or the call is not there, or the function lies outside the image.
function levelFunc(img, ret, post) {
  const o = ret - 0x50000000, v = loadAt(img, o - 13), c = callAt(img, o - 7), { base } = imageBase(img);
  if (img[o - 12] !== 0xdc || v === null || c === null || c.len !== 7 || c.to !== post - 0x50000000) throw new Error(`levelFunc: no 'mov imm32,a0; call ${h8(post)}' before ${h8(ret)}`);
  if (v < base || v >= base + img.length) throw new Error(`levelFunc: the function ${h8(v)} posted before ${h8(ret)} is not in the image`);
  return 0x50000000 + v - base;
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
function taskRows(img, kcb, rule) {
  const { base } = imageBase(img), word = (a) => u32(img, a - base), table = word(kcb + 124), end = word(kcb + 128), rows = [];
  let p = table;
  for (; p < end && word(p) !== 0; p += TASK_ROW) rows.push({ id: word(p), entry: (word(p + 12) - base + 0x50000000) >>> 0 });
  if (p >= end) throw new Error(`${rule}: CPU 0's static task table ${h8(table)} (kcb ${h8(kcb)}) has no row of id 0 before kcb+128`);
  return rows;
}
function initTask(img, kcb) {
  const ones = taskRows(img, kcb, 'initTask').filter((r) => r.id === 1);
  if (ones.length !== 1) throw new Error(`initTask: CPU 0's static task table (kcb ${h8(kcb)}) has ${ones.length} rows of task 1, want one`);
  return ones[0].entry;
}

// The DISPLAY task's loop (fact 'dispq.loop', and through bin/port.mjs the place of E143's DISPLAY_LOOP_E143
// 0x501c3035, src/lab/display.mjs DISPLAY_LOOP, which the lab runs for each DISPLAY command), read at the port's places
// of E143's CPU 0 kcb (KCB0_E143) and OlyQeRd (0x5002c067, OLYQERD_E143): the entry of the static task (taskRows)
// whose instructions run, with no return between, to the DISPLAY queue's receive, a `movhu (word),d0` that OlyQeRd
// follows as the first call (queueCalls), within LOOP_SPAN bytes. Task entries are not called, so the entry is the
// task table's. E143's task 54 (priority 26, the receive at 0x501c3080, +0x4b, D), E144's 59 (0x50170fff, its hand
// override's place before the rule, the receive at 0x50171030), and the places the maps or the carry gave on E146,
// E147, E139, E134, E137, E142 and E140 are the rule's (X); one task on each of the 18 expanded images, priority 26 on
// all but the E118 family (55), the receive 0x31..0x5d bytes past its entry (E145's task 58 at 0x501eb256, the
// receive at 0x501eb289, X, a read of each at the port's places). Returns the entry (disassembly notation); throws
// unless exactly one.
const LOOP_SPAN = 0x100;
function displayLoop(img, kcb, qerd) {
  return taskRunningTo(img, kcb, queueCalls(img, qerd).map((c) => c.at), LOOP_SPAN, 'displayLoop', 'a receive on the DISPLAY queue');
}
// The DISPLAY task's receive (fact 'dispq.receive', src/lab/disptask.mjs K-DISPTASK): the call of OlyQeRd its loop
// (displayLoop) makes for each message, and its return. The one queueCalls receive that the entry runs to: E143's
// 0x501c308b, returning to 0x501c3092 (D); on E118, E122 and E120, where no map placed E143's, 0x502cf5b8, 0x502f512f
// and 0x502c2bcb (D); one on each of the 18 expanded images (X). The call's a0 is a stack packet {buffer, 16}, so
// where the message lies in the task's frame (sp + 36 on E148 to sp + 72 on E134) is read there at run time. Returns
// [call, return] (disassembly notation); throws unless exactly one.
function displayReceive(img, entry, qerd) {
  const e = entry - 0x50000000, found = queueCalls(img, qerd).filter(({ at }) => at > e && at - e <= LOOP_SPAN && runsTo(img, e, at));
  if (found.length !== 1) throw new Error(`displayReceive: the DISPLAY task's entry ${h8(entry)} runs to ${found.length} receives on the DISPLAY queue within ${LOOP_SPAN} bytes, want one`);
  return [found[0].call, found[0].ret];
}
// The DISPLAY task's start-up (fact 'dispq.start', src/lab/display.mjs S-DISPSTART): the calls its entry (displayLoop)
// makes before it first reaches its receive, which the task makes once, when it starts, and then loops on the
// receive. E143's entry calls 0x500239c9 at 0x501c3075, which starts the task in (0x60042db2) (OlyTaSt 0x5002c546 at
// 0x500239fb, D). E125's calls its trace (0x50228b02) and, at 0x50228b15, 0x50229c1a, which opens the TFT
// (0x50229c5c(1) -> 0x5022a2bf), the case of DISPLAY cmd 42 too (0x50228d5f, the jump table 0x60255828's entry 40,
// D): the open powers the panel on, which waits 150 ms for the touch panel's interrupt and, once the first open has
// set the touch word (0x61f9390c), posts cmd 4 to the touch task's queue (0x5022a568 -> 0x5022d4d4, 0x5022a5c6, D).
// One call on 15 of the 18 expanded images, two on E137 and E125 (each a trace call first), none on E118 (X, a walk
// from each entry at the port's places). Returns the call sites (disassembly notation), in order; throws where the
// entry does not run to a receive within LOOP_SPAN bytes.
function displayStart(img, entry, qerd) {
  const e = entry - 0x50000000, receives = queueCalls(img, qerd).map((c) => c.at).filter((at) => at > e && at - e <= LOOP_SPAN && runsTo(img, e, at));
  if (!receives.length) throw new Error(`displayStart: the DISPLAY task's entry ${h8(entry)} runs to no receive on the DISPLAY queue within ${LOOP_SPAN} bytes`);
  const end = Math.min(...receives), sites = [];
  for (let p = e; p < end;) {
    const c = callAt(img, p);
    if (c) sites.push(0x50000000 + p);
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  return sites;
}
// The DISPLAY loop's replies (fact 'dispq.replies', and through bin/port.mjs the places of E143's
// DISPLAY_REPLIES_E143, src/lab/play.mjs DISPQ_REPLY_RETURNS, the returns S-DISPQ answers): the two sends (OlyQeWr) by
// which the loop answers a request's sender, for status 0 and status 4 (status 2 keeps the sender's words for the
// status-4 reply), each a 12-byte message `mov 12,d0; mov d0,(length word)` with `mov -1,d1` (the send's wait) within
// REPLY_WINDOW bytes before the call, the two within REPLY_PAIR bytes of each other. E143's are in a function of their
// own, 0x501c48bf, which the loop calls at 0x501c38a3 (the sends at 0x501c490c and 0x501c496d, D); E122's in the loop
// itself, 0x502f5ac0 and 0x502f5b1f, its message block 0xa1c5a7d0 (D); E120's message is on the stack (0x502c34e9,
// 0x502c352d, D). The same pair of sends serves other tasks' replies too (two to five such pairs on each of the 18
// expanded images, X): the loop's is the pair that lies within LOOP_BODY bytes after the loop's entry or within
// REPLY_FN bytes after the callee of a call made there. It is the pair the maps placed on all 15 bodies they placed it
// on, and one on E118, E120 and E122, which no map placed (X). Returns the two sends' returns (disassembly notation);
// throws unless exactly one such pair.
const REPLY_WINDOW = 0x30, REPLY_PAIR = 0x70, LOOP_BODY = 0x1800, REPLY_FN = 0x80;
function displayReplies(img, loop, qewr) {
  const e = loop - 0x50000000, sends = [];
  for (const c of callsWhere(img, (t) => t === qewr - 0x50000000)) {
    let s = c.at - REPLY_WINDOW;
    while (s < c.at && !wholeTo(img, s, c.at)) s++;
    let length = false, wait = false;
    for (let p = s; p < c.at; p += insnLength(img[p], img[p + 1])) {
      if (img[p] === 0x80 && img[p + 1] === 0x0c && (img[p + 2] === 0x42 || (img[p + 2] === 0xfc && img[p + 3] === 0x81))) length = true;
      if (img[p] === 0x85 && img[p + 1] === 0xff) wait = true;
    }
    if (length && wait) sends.push(c);
  }
  const scan = callScan(img), callees = [];
  for (let i = 0; i < scan.at.length; i++) if (scan.at[i] >= e && scan.at[i] < e + LOOP_BODY) callees.push(scan.to[i]);
  const near = (at) => (at > e && at < e + LOOP_BODY) || callees.some((t) => at > t && at < t + REPLY_FN);
  const pairs = [];
  for (let i = 0; i + 1 < sends.length; i++) {
    const [a, b] = [sends[i], sends[i + 1]];
    if (b.at - a.at <= REPLY_PAIR && near(a.at)) pairs.push([a, b].map((c) => 0x50000000 + c.at + c.len));
  }
  if (pairs.length !== 1) throw new Error(`displayReplies: ${pairs.length} pairs of reply sends (${pairs.map((p) => p.map(h8).join('/')).join(', ')}) at the DISPLAY loop ${h8(loop)}, want one`);
  return pairs[0];
}
// The return of the palette request's synchronous DISPLAY send (fact 'dispq.resend', and through bin/port.mjs the place
// of E143's 0x503ec117, src/lab/display.mjs RESEND_SEND_RETURN, H-RESEND's check): the palette request (E143's
// 0x503e52c7, at its place) sends cmd 4 through the display interface's synchronous send (0x503ec094, one call of it,
// 0x503e54a7), which makes one call of the kernel's synchronous send (0x5002e39d) before its first return (D). The
// senders differ (E143's, E144's and E148's log the send around it, E139's and the others' keep the entry in a3), so the
// map leaves the return unplaced on ten bodies; the calls are the same (X, the 19 expanded images: one and one on each
// that places the request, none does on the E118 family). Returns the return address (disassembly notation); throws
// where the request has not one call of the send, or the send not one of the kernel's.
const RESEND_SPAN = 0x300, SEND_SPAN = 0x100;
export function resendReturn(img, request, send, sync) {
  const calls = (from, span, to, ends) => {
    const out = [], end = from - 0x50000000 + span;
    for (let p = from - 0x50000000; p < end; p += insnLength(img[p], img[p + 1])) {
      if (ends && (img[p] === 0xdf || img[p] === 0xde)) break;
      const c = callAt(img, p);
      if (c && 0x50000000 + c.to === to) out.push(0x50000000 + p + c.len);
    }
    return out;
  };
  const sends = calls(request, RESEND_SPAN, send, false), posts = calls(send, SEND_SPAN, sync, true);
  if (sends.length !== 1) throw new Error(`resendReturn: ${sends.length} calls of the synchronous send ${h8(send)} in the palette request ${h8(request)}, want one`);
  if (posts.length !== 1) throw new Error(`resendReturn: ${posts.length} calls of the kernel's send ${h8(sync)} in ${h8(send)}, want one`);
  return posts[0];
}
// whether the instructions from offset `from` end exactly at offset `to`
const wholeTo = (img, from, to) => { let p = from; while (p < to) p += insnLength(img[p], img[p + 1]); return p === to; };
// The entry of the one static task (taskRows) whose instructions run from its entry, with no return between, to one
// of the sites (image offsets) within span bytes; throws unless exactly one.
function taskRunningTo(img, kcb, sites, span, rule, what) {
  const found = taskRows(img, kcb, rule).filter(({ entry }) => {
    const e = entry - 0x50000000;
    return sites.some((at) => at > e && at - e <= span && runsTo(img, e, at));
  });
  if (found.length !== 1) throw new Error(`${rule}: ${found.length} static tasks (${found.map((r) => h8(r.entry)).join(', ')}) run to ${what} (${sites.map((at) => h8(0x50000000 + at)).join(', ')}), want one`);
  return found[0].entry;
}

// The UI_IN task (fact 'ui_in.task', and through bin/port.mjs the place of E143's UI_IN_E143 0x5014b736,
// src/lab/play.mjs UI_IN, the static task the lab starts in the play bring-up), read at the port's places of E143's
// CPU 0 kcb (KCB0_E143) and UI_IN's event flag word (UI_IN_FLAG_E143 0x60043010, play.mjs UI_IN_FLAG): the static task
// whose instructions run, with no return between, to a `movhu (word),Dn` of the flag word within UI_IN_SPAN bytes, the
// load of the flag id its wait loop waits on. E143's task 0x54 (priority 0x2c, stack 0x800) loads it at 0x5014b74a,
// 0x14 bytes in, then waits (0x5014b756) and runs its two steps, 0x5014c763 and 0x5014b895 (D); E125's task 0x5e,
// 0x500febde, the one of its static tasks with that priority and stack, first polls 0x50045f7f every 16 ms (`mov
// 16,d0; call 0x50030a16`) and loads the flag word (0x60040eb4) at 0x500fec10, 0x32 bytes in, then runs the same loop
// (its steps 0x5010007e and 0x500ff03d, D): no map placed its entry. Returns the entry (disassembly notation); throws
// unless exactly one.
const UI_IN_SPAN = 0x80;
function uiInTask(img, kcb, flag) {
  return taskRunningTo(img, kcb, halfLoads(img, flag, true), UI_IN_SPAN, 'uiInTask', `a load of the flag word ${h8(flag)}`);
}

// UI_IN's code entry (fact 'ui_in.inject', and through bin/port.mjs the place of E143's 0x5014c12e, src/lab/play.mjs
// UIIN_INJECT): the function that takes a code and a value from outside the key matrix. It follows the mode dial's
// readers: the loop that looks for the dial's code in its group, `setlb; mov (a0),Dn; cmp 0x1901,Dn; bne` (E143
// 0x5014c109, d2; E118 0x5016761d, d1; once on each of the 19 bodies, X, a byte scan of the expanded images), and, on
// E147, E134, E125, E130, E129, E132, E133 and E122, the reader of the dials' value table, which calls nothing (E129
// 0x500f5b31, D). So it is the first function after the loop's that makes a call before its return (D on the 19). On E125,
// E129, E130, E132, E133 and E122 the map placed it on the value table's reader, which posts nothing (X: E129 0x500f5b31
// returns after 16 instructions with no call), and on E118 and E120 nowhere (their own 0x50167640 and 0x5015e35b, D).
// Returns the entry (disassembly notation), or undefined where there is no such loop; throws for two loops, or where no
// function of INJECT_AFTER after the loop's calls.
const INJECT_AFTER = 2, INJECT_SPAN = 0x400;
export function uiInject(img) {
  const loops = [];
  for (let o = img.indexOf(0xdb); o >= 0; o = img.indexOf(0xdb, o + 1)) {
    const n = img[o + 1] >> 2 & 3;
    if ((img[o + 1] & 0xf3) === 0x70 && bytesAt(img, o + 2, [0xfa, 0xc8 | n, 0x01, 0x19, 0xc9])) loops.push(o);
  }
  if (!loops.length) return undefined;
  if (loops.length > 1) throw new Error(`uiInject: loops over the mode dial's code at ${loops.map((o) => h8(0x50000000 + o)).join(', ')}, want one`);
  // from p to the function's return: whether it calls, and the offset after the return
  const body = (p) => {
    let calls = false, q = p;
    for (; q < p + INJECT_SPAN && !isRet(img, q); q += insnLength(img[q], img[q + 1])) if (callAt(img, q)) calls = true;
    return { calls, end: q + 3 };
  };
  let e = body(loops[0] + 1).end;
  for (let k = 0; k < INJECT_AFTER; k++) {
    const { calls, end } = body(e);
    if (calls) return 0x50000000 + e;
    e = end;
  }
  throw new Error(`uiInject: none of the ${INJECT_AFTER} functions after the mode dial's loop ${h8(0x50000000 + loops[0])} makes a call`);
}

// The setting write (fact 'setting_set', and through bin/port.mjs the place of E143's 0x503c49b4, src/lab/menu.mjs
// SETTING_SET), read at the port's place of the getter 0x503c49ab: the settings API is a row of wrappers, `exthu d0; call;
// ret [],4` of 9 bytes each, and the write is the one after the getter. The two differ in what they save: the getter's
// call names [d2,d3,a2,a3] and 20 bytes, the write's [d2,d3,a2] and 16 (E143 0x503c49ac, 0x503c49b5), on all 19 bodies (D).
// On E144, E139 and E134 the map placed the write 18 bytes before the getter, on the wrapper that steps a setting to its
// next value whatever d1 holds (X: E144 0x502aedfe with 32 and 60 makes setting 32 180, then 300; 0x502aee19 makes it 60).
// Returns the write (disassembly notation), or undefined where the getter's place does not hold the two.
const SETTING_WRAPPERS = [0x1c, 0xcd, null, null, 0xf0, 0x14, 0xdf, 0x00, 0x04, 0x1c, 0xcd, null, null, 0xe0, 0x10, 0xdf, 0x00, 0x04];
export function settingSet(img, getter) {
  return bytesAt(img, getter - 0x50000000, SETTING_WRAPPERS) ? getter + 9 : undefined;
}

// UI_IN's forward sites (fact 'ui_in.forward', src/lab/play.mjs obs-uiin-fwd), read at the port's places of E143's
// post (UI_IN_POST_E143 0x5014c956, play.mjs UI_IN_POST) and its sink word (UI_IN_SINK_E143 0xa32daba4): the places
// where a code the post passes on is tested against the sink, `mov (sink),Dn; cmp 0,Dn; beq; mov Rx,d0` (and the
// module event post with d0 after it), each with the register Rx that holds the code there. E143's post calls its
// forward 0x5014c3eb at three places (0x5014ca0d, 0x5014ca52, 0x5014ca72), whose test at 0x5014c402 passes on its
// argument (d0 at the entry, kept in d2, D): a callee of the post with the test within FWD_SPAN bytes of its entry,
// with no return between, is one site at its entry with the code in d0. E122's post 0x50178f5e has no such callee and
// the test inline at three places, the code in d2 at 0x5017919f (the S1 press after S2) and in a2 at 0x50179230
// and 0x501792ba (D). The post's body runs to the next function a call enters (POST_SPAN at most). Returns [{at,
// reg}] in the order of the body (disassembly notation); throws for none.
const POST_SPAN = 0x800, FWD_SPAN = 0x40;
// the register a sink test at offset p passes on: the source of the last `mov Dm,d0` ('d1'..'d3') or `mov Am,d0`
// ('a0'..'a3') between the beq and the first call within SINK_ARGS bytes after it, or null
const SINK_ARGS = 0x10;
function sinkTest(img, p, sink) {
  if (img[p] !== 0xfc || (img[p + 1] & 0xfc) !== 0xa4 || cached(u32(img, p + 2)) !== cached(sink)) return null;
  const n = img[p + 1] & 3;
  if (img[p + 6] !== (0xa0 | n << 2 | n) || img[p + 7] !== 0 || img[p + 8] !== 0xc8) return null;
  let reg = null;
  for (let q = p + 10; q < p + 10 + SINK_ARGS; q += insnLength(img[q], img[q + 1])) {
    if (callAt(img, q)) return reg;
    if ((img[q] & 0xf3) === 0x80 && (img[q] & 0x0c) !== 0) reg = 'd' + (img[q] >> 2 & 3);
    else if (img[q] === 0xf1 && (img[q + 1] & 0xf3) === 0xd0) reg = 'a' + (img[q + 1] >> 2 & 3);
  }
  return null;
}
export function uiInForward(img, post, sink) {
  const e = post - 0x50000000, { to } = callScan(img);
  let end = e + POST_SPAN;
  for (const t of to) if (t > e && t < end && isRet(img, t - 3)) end = t;
  const sites = [], callees = new Set();
  for (let p = e; p < end;) {
    const c = callAt(img, p), reg = c ? null : sinkTest(img, p, sink);
    if (reg !== null) sites.push({ at: 0x50000000 + p, reg });
    if (c && !callees.has(c.to)) {
      callees.add(c.to);
      for (let q = c.to; q < c.to + FWD_SPAN && !isRet(img, q); q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1])) {
        if (sinkTest(img, q, sink) !== null) { sites.push({ at: 0x50000000 + c.to, reg: 'd0' }); break; }
      }
    }
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (!sites.length) throw new Error(`uiInForward: no test of the sink ${h8(sink)} in the post ${h8(post)}..${h8(0x50000000 + end)} or its callees`);
  return sites;
}

// The power task (fact 'power.task', src/lab/play.mjs H-PWRTASK), read at the port's place of E143's CPU 0 kcb
// (KCB0_E143): the static task whose entry first calls the power module's init, which calls the internal charger's
// init, the function that loads the name "PWR_INTCHA_IICWAIT" for the event flag its transfers complete with and sets
// the charger's IIC channel up (E132: task 11, entry 0x500400b7, its call of 0x5003f48d at 0x500400bc, which calls the
// charger init 0x5003fa04 at 0x5003f4dd; the init's channel 9 at 400 kHz with the completion callbacks 0x5003fe46
// and 0x5003fe5a in 0xa2b1610c.., D). The boot starts the task; the lab, ending the init task, does not. The name on
// E144, E142, E140, E137, E145, E129 and E132, not on the other 11 images (X, a byte scan). Returns the entry
// (disassembly notation), null where the name is not held; throws unless one load of it (of its copies: two on
// each, X) and one such task.
const PWR_NAME = 'PWR_INTCHA_IICWAIT', PWR_SPAN = 0x200, PWR_TASK_SPAN = 0x40;
function powerTask(img, kcb) {
  const names = findString(img, PWR_NAME, { nul: true, after: true });
  if (!names.length) return null;
  const { base } = imageBase(img), loads = names.flatMap((o) => loadsOf(img, (base + o) >>> 0));
  if (loads.length !== 1) throw new Error(`powerTask: ${loads.length} loads of the name ${PWR_NAME}, want one`);
  const init = entryOf(img, loads[0], PWR_SPAN);
  if (init === undefined) throw new Error(`powerTask: the load of ${PWR_NAME} at ${h8(0x50000000 + loads[0])} is in no called function`);
  const modules = new Set(callsTo(img, init).map((at) => entryOf(img, at, PWR_SPAN)).filter((e) => e !== undefined));
  return taskRunningTo(img, kcb, [...modules].flatMap((m) => callsTo(img, m)), PWR_TASK_SPAN, 'powerTask', `a call of the power init calling ${h8(0x50000000 + init)}`);
}

// The body IO expander's driver of the E144 family's later bodies (fact 'port_expander', src/lab/portexp.mjs
// H-PORTEXPTASK; docs/hle-gaps/4.7.md 4.7.63), read from the set-up of its PER_SIO channel, D: `mov 12,d0; movbu d0,(C);
// clr d0; movbu d0,(C+1); mov cb,d0; mov d0,(C+16); mov cb2,d0; mov d0,(C+20); mov 1,d0; movbu d0,(C+4)` (E148
// 0x5004e62e, E144 0x5004dd7a). Either the task's own entry runs to it (E144: entry 0x5004cb07, through its init
// 0x5004d49e): {task}; or a driver init the boot calls does, and starts the task whose id the word it loads after it
// holds, `movhu (W),d0; exth d0; call` (E148: 0x5004d821, W 0x6004144e): {init, id_word}. Returns null where the image
// has no such set-up or starts it another way (E146 0x50059b00); throws where more than one start runs to it.
const PORT_EXPANDER_SETUP = [0x80, 0x0c, 0xfc, 0x82, null, null, null, null, 0x00, 0xfc, 0x82, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0x80, 0x01, 0xfc, 0x82];
const EXPANDER_SPAN = 0x40, EXPANDER_START_SPAN = 0x80;
function portExpander(img, kcb) {
  const rule = 'portExpander', at = oneAt(img, PORT_EXPANDER_SETUP, rule, 'set-ups of the expander\'s channel');
  if (at === null) return null;
  const direct = callsTo(img, at), inits = [...new Set(direct.map((c) => (callsTo(img, c).length ? c : entryOf(img, c, EXPANDER_SPAN))).filter((e) => e !== undefined))];
  const sites = [...direct, ...inits.flatMap((e) => callsTo(img, e))];
  const tasks = taskRows(img, kcb, rule).filter(({ entry }) => {
    const e = entry - 0x50000000;
    return sites.some((c) => c > e && c - e <= EXPANDER_SPAN && runsTo(img, e, c));
  });
  if (tasks.length === 1) return { task: tasks[0].entry };
  const starts = inits.flatMap((init) => {
    const from = direct.find((c) => c >= init && c - init <= EXPANDER_SPAN && runsTo(img, init, c));
    for (let p = from; p < from + EXPANDER_START_SPAN && !isRet(img, p); p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
      if (img[p] === 0xfc && img[p + 1] === 0xac && img[p + 6] === 0x18 && callAt(img, p + 7)) return [{ init: 0x50000000 + init, id_word: u32(img, p + 2) }];
    }
    return [];
  });
  if (!tasks.length && !starts.length) return null;
  if (tasks.length || starts.length !== 1) throw new Error(`${rule}: the set-up ${h8(0x50000000 + at)}: ${tasks.length} tasks and ${starts.length} inits that start one run to it, want one`);
  return starts[0];
}

// The built-in strobe's charge task STB_CHARGE (fact 'strobe_charge', src/lab/play.mjs H-STBCHARGE; docs/model-survey.md
// finding 172), read by the task's name, which each of the 19 images loads twice (X). D, E140's addresses:
// - id_word: the boot's start of the task, `movhu (W),d0; exth d0; call OlyTaSt; mov "STB_CHARGE",a0` (USTART2's stage
//   2_g, 0x50170d59..0x50170d67: W 0x600408f8, which holds the static task's id, 38; E143 0x501e8fd8, 0x60042d6c)
// - init: the charge module's init, which opens `clr d0; movhu d0,(ready count); movbu d0,(charge on)`, creates the
//   task's queue under the same name, `movhu (Q),d0; mov "STB_CHARGE",a0; exth d0; mov 16,d1; mov 8,a1; call`, then its
//   flag, and binds bit 2 of the flag to the queue (0x5014120b: Q 0x60040d62, called once, by the strobe module's boot
//   init 0x5015384e at 0x50153855; E143 0x501af518). Without the bind the task never takes a request (X)
// - props {fill, table, count}: the strobe module's fill of its property table's pointers, as takeFills reads E143's,
//   `clr d2; mov TABLE,a2; movhu (a2),d0; call; mov a0,(4,a2); inc d2; add 8,a2; cmp COUNT,d2` (0x501536c6: 117 rows at
//   0x61f9aedc), with `mov d0,d3` before it but on E145, E129, E132 and E122; null where the image has no such function
//   (E118, E120: their strobe module reads no such table, X: a byte scan)
// Returns {init, id_word, props}; throws where the start, the init or the init's call is missing or found twice.
const STB_CHARGE_NAME = 'STB_CHARGE';
const STB_INIT_HEAD = [0x00, 0xfc, 0x83, null, null, null, null, 0xfc, 0x82, null, null, null, null, 0xfc, 0xac, null, null, null, null];
const STB_INIT_QUEUE = [0x18, 0x85, 0x10, 0x95, 0x08];
const STB_FILL = [0x08, 0xfc, 0xde, null, null, null, null, 0xf0, 0x62, 0xdd, null, null, null, null, null, null, 0xf8, 0x32, 0x04, 0x48, 0x22, 0x08, 0xaa, null];
export function strobeCharge(img) {
  const rule = 'strobeCharge', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const starts = [], inits = [];
  for (const p of findString(img, STB_CHARGE_NAME, { nul: true, after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0))) {
    if (img[p + 1] !== 0xdc) continue;
    const c = [7, 5].map((n) => callAt(img, p - n)).find((x, k) => x?.len === 7 - 2 * k), s = c ? p - c.len : -1;
    if (c && img[s - 1] === 0x18 && img[s - 7] === 0xfc && img[s - 6] === 0xac) starts.push(u32(img, s - 5));
    if (bytesAt(img, p - STB_INIT_HEAD.length, STB_INIT_HEAD) && bytesAt(img, p + 6, STB_INIT_QUEUE)) inits.push(p - STB_INIT_HEAD.length);
  }
  if (starts.length !== 1 || inits.length !== 1) throw new Error(`${rule}: ${starts.length} starts and ${inits.length} inits of ${STB_CHARGE_NAME} (${inits.map(D).join(', ')}), want one of each`);
  const called = callsTo(img, inits[0]).length;
  if (called !== 1) throw new Error(`${rule}: the init ${D(inits[0])} is called ${called} times, want once`);
  const at = oneAt(img, STB_FILL, rule, 'fills of the strobe module\'s property table');
  const fill = at === null ? null : [at - 1, at].find((e) => callsTo(img, e).length);
  if (fill === undefined) throw new Error(`${rule}: the property table's fill at ${D(at)} is called by nothing`);
  const props = fill === null ? null : { fill: 0x50000000 + fill, table: u32(img, at + 3), count: img[at + STB_FILL.length - 1] };
  return { init: 0x50000000 + inits[0], id_word: starts[0], props };
}

// The power manager and the power-off natively (fact 'power.off', src/lab/power.mjs; docs/hle-gaps/4.7.md 4.7.4), read
// at the port's place of E143's flash save (FLASH_SAVE_E143) and the file system's NAND access (fileSystem). E143's
// values (POWER_OFF_E143) with their evidence, D unless tagged; each part below is read by its shape, the same on E146
// and E147 (X: read on each, test/test_facts.mjs POWER_OFF_FOUND):
// - pwr: the boot starter 0x50023eca's start of the power manager, `call init; movhu (W),d0; exth d0; call OlyTaSt;
//   mov NAME,a0` with NAME the task's name "PWR_MAIN" (0x500240c4..0x500240d9): {init, id_word}, the init 0x50044eb6
//   (which runs the start-up message {0x100, 0x20} through the task's handler 0x5004408f) and W 0x60042d3a, which
//   holds PWR_MAIN's static task id (10; entry 0x50043cdb, which waits on its flag, the word 0x60042f86, for its
//   queue's messages, the word 0x600431d8)
// - end: the SCPU window's last write, `mov 127,d0; mov d0,(0x98e0009c)` (0x5004dfe0 in 0x5004dfd0), whose one call
//   right after another call is api_system's power-off sequence's (0x5041fa85 -> 0x50044ca8); that call sends the
//   sub-CPU its 0x85 (0x5005cdfd at 0x50044de0: `{1, 1, 0}` for setting 19, `{3}` for 9, else `{1, 0, 0}`), and end
//   is the address after the last write's call (0x50044de7, end 0x50044dee)
// - poll: in the 0x85 sender, up to its first return, the wait for the ready pin after the send, `mov pin,d0; call;
//   cmp 0,d0; bne` back to the mov (0x5005ceaf..ba, the GIO read 0x5000297f): {at, pin}, pin 102
// - ioexp: the IO expanders' power-off commands the sequence calls before the 0x85 sender (by setting 0xa011, 9: the
//   body's 5 and the PBH's 4, else 6 and 5; 0x50044da8..0x50044ddd), each `mov imm8,d0; mov 0,a0; call post; call
//   wait; ret`, the wait opening `mov imm16,d0; mov d0,(4,sp); movhu (flag),d0` (the timeout, then the completion
//   flag's id word, whose bit 1 the caller waits for): {body, pbh}: {post, flag} in the order the sequence first calls
//   them (the body's commands 0x50055fe4 / 0x50055fd3 send 6 or 5 through the post 0x50056a85, PER_IOEXP's data queue
//   0x600431be, and wait in 0x50056c93 on 0x60043170; the PBH's 0x500541d9 / 0x500541c8 send 5 or 4 through
//   0x50054ede, PER_IOEXP_PBH's 0x600431c0, and wait in 0x500550f4 on 0x60043180; I: that the order names them on
//   another body), or null where the sequence calls none (E147: no IO expander code, X)
// - shutdown: the shell's "sdk api shutdown mode reason", the function that loads the usage text
//   "API_SHUTDOWN_NORMAL ..." (0x50b05071), calls the HFW's CameraCommon getter and a slot of the object's vtable
//   within SHELL_SPAN bytes: `call getter; mov (a0),a1; mov (12,sp),d0; mov (16,sp),d1; mov (N,a1),a1; calls (a1);
//   mov d0,d2; mov ID,d0` (0x50b05169..0x50b0517c: the getter 0x50afccd5, its singleton 0x60361140 made by 0x50afd238
//   with the vtable 0x60e02ea4, slot 2, ID 0x10102,
//   the trace id "CameraCommon::shutDown" has in the name table 0x6035f100). entry: the one function whose opening
//   (after a return, with none before the load) loads ID within SHUTDOWN_HEAD bytes, CameraCommon::shutDown
//   0x50afd2d7 (the load at +0x10), whose run-time address the image holds as a word (the vtable 0x60e02ea4's slot 2);
//   mode and reason: the usage text's values of API_SHUTDOWN_NORMAL and API_SHUTDOWN_REASON_BUTTON (1 and 1; the
//   text 0x60e10b2c..0x60e10b6f; that the lever is BUTTON is I)
// - flash_save: the return address of the one call of the flash save in OlyHfwPower's startShutDown 0x50af654b
//   (reached from shutDown through 0x50abe7e0), the function that loads its trace "OlyHfwPower::startShutDown
//   nextShootTime = %d" (0x50af6c52): the call at 0x50af6a0e, return 0x50af6a15
// - start_shutdown: that function's entry, OlyHfwPower's startShutDown 0x50af654b, which the application reaches
//   itself at the lever's off with no USB cable (src/lab/power.mjs, the follow; docs/hle-gaps/4.10.md 4.10.3, X)
// - log: the RAM log's save (api 0xc0036 0x50420fd4 -> 0x518f7381: the callbacks of the table 0x60379ef0, 50 ms,
//   0x50039def writing 0x100 to +0x800 of the four interrupt-controller banks, a checksum of 2 MiB from 0x63ae0000)
//   to the NAND: the one call of the NAND access after `mov area,a1; mov size,d0; mov op,d1` with the access's write
//   operation and an area other than the file system's whose function, before it, compares a sum's index with `cmp
//   size-64,Dn` (the area's words but its last 64 bytes; 0x518f73ec `cmp 0x1fffc0,d3`; the NAND's three other such
//   writes, two in 0x5180a8.. and the shell's 1 MiB at 0x518f7b2d, sum nothing, X): the call 0x518f7428, 0x4e820000,
//   0x200000: {nand: [area, size], ret}
// Returns null where no load of "PWR_MAIN" starts a task; throws where a part is missing or found twice.
// The power-off's library numbers, the same on every body that runs it (src/lab/power.mjs): ioexp_write, the PBH
// expander's request the GIO extension's write sends (E143 0x500541f3: request 1 with {+0 the pins' mask, +4 a byte,
// +8 its request's first word, +16 the request's callback, +20 its argument}, 0x50054237..0x5005425a, D; E146's, X:
// its power manager's start sends it), whose callback the API calls itself while the PBH's state 0xa32c4915 is 5
// (0x5005421d..33, D); ioexp_held, the body expander's request UI_IN's key read 0x5014d97a sends through 0x50055f8c
// (`mov 2,d0` before the post 0x50056a85 at 0x50055fc3; E146 0x50057a0e the same bytes), which the task's state
// machine takes in its state 1 (the table 0x60119990: state 1's event 2 is 0x60077482, run-time of the handler
// 0x50056462, D; docs/hle-gaps/4.7.md 4.7.27)
const PWR_MAIN_NAME = 'PWR_MAIN', SCPU_LAST_WRITE = [0x80, 0x7f, 0xfc, 0x81, 0x9c, 0x00, 0xe0, 0x98];   // 0x98e0009c: src/dev/scpu.mjs
const LAST_WRITE_HEAD = 0x40, LOG_SPAN = 0x100, SEQUENCE_SPAN = 0x200, SENDER_SPAN = 0x200, SHELL_SPAN = 0x200, SHUTDOWN_HEAD = 0x20, START_SPAN = 0x800;
const SHUTDOWN_USAGE = 'API_SHUTDOWN_NORMAL', SHUTDOWN_BUTTON = 'API_SHUTDOWN_REASON_BUTTON', START_SHUTDOWN = 'OlyHfwPower::startShutDown nextShootTime';
// `mov area,a1; mov size,d0; mov op,d1` before the NAND access's call (the RAM log's, E143 0x518f7416)
const LOG_LOADS = [0xfc, 0xdd, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0xfc, 0xcd, null, null, null, null];
const SLOT_CALL = [0xf0, 0x04, 0x58, null, 0x59, null, 0xf8, 0x25, null, 0xf0, 0xf1, 0x82, 0xfc, 0xcc];
function powerOff(img, save) {
  const rule = 'powerOff', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const callBefore = (p) => [callAt(img, p - 7), callAt(img, p - 5)].find((c, k) => c?.len === 7 - 2 * k);
  const walk = (from, to, each) => { for (let p = from; p < to && !isRet(img, p);) { const c = callAt(img, p); each(p, c); p += c?.len ?? insnLength(img[p], img[p + 1]); } };
  // pwr
  const starts = [];
  for (const o of findString(img, PWR_MAIN_NAME, { nul: true, after: true })) {
    for (const p of loadsOf(img, (base + o) >>> 0)) {
      const taSt = img[p + 1] === 0xdc ? callBefore(p) : undefined, s = taSt ? p - taSt.len : -1;
      if (!taSt || img[s - 1] !== 0x18 || img[s - 7] !== 0xfc || img[s - 6] !== 0xac) continue;
      const init = callBefore(s - 7);
      if (init) starts.push({ init: 0x50000000 + init.to, id_word: u32(img, s - 5) });
    }
  }
  if (!starts.length) return null;
  if (starts.length > 1) throw new Error(`${rule}: ${starts.length} starts of ${PWR_MAIN_NAME}, want one`);
  // end, and the 0x85 sender before it
  const hit = oneAt(img, SCPU_LAST_WRITE, rule, 'last writes of the SCPU window\'s request word');
  const last = hit === null ? undefined : entryOf(img, hit, LAST_WRITE_HEAD);
  if (last === undefined) throw new Error(`${rule}: no called function writes 127 to the SCPU window's request word`);
  const seqs = callsTo(img, last).map((at) => ({ at, len: callAt(img, at).len, sender: callBefore(at) })).filter((c) => c.sender);
  if (seqs.length !== 1) throw new Error(`${rule}: ${seqs.length} calls of the last write ${D(last)} right after a call, want one`);
  const [{ at: lastCall, len, sender }] = seqs, sendAt = lastCall - sender.len;
  // poll, in the sender
  const polls = [];
  walk(sender.to, sender.to + SENDER_SPAN, (p, c) => {
    if (img[p] !== 0x80 || !(c = callAt(img, p + 2)) || !bytesAt(img, p + 2 + c.len, [0xa0, 0x00, 0xc9])) return;
    const br = p + 2 + c.len + 2;
    if (br + (img[br + 1] << 24 >> 24) === p) polls.push({ at: 0x50000000 + p, pin: img[p + 1] });
  });
  if (polls.length !== 1) throw new Error(`${rule}: the 0x85 sender ${D(sender.to)} polls a pin ${polls.length} times, want once`);
  // ioexp, in the sequence before the sender
  const seq = entryOf(img, sendAt, SEQUENCE_SPAN), posts = new Map();
  if (seq === undefined) throw new Error(`${rule}: the 0x85 send at ${D(sendAt)} is in no called function`);
  walk(seq, sendAt, (p, c) => {
    const t = c?.to;
    if (!c || !bytesAt(img, t, [0x80, null, 0x90, 0x00])) return;
    const post = callAt(img, t + 4), wait = post && callAt(img, t + 4 + post.len);
    if (!wait || !isRet(img, t + 4 + post.len + wait.len) || !bytesAt(img, wait.to, [0x2c, null, null, 0x42, 0x04, 0xfc, 0xac])) return;
    const flag = u32(img, wait.to + 7), was = posts.get(post.to);
    if (was !== undefined && was !== flag) throw new Error(`${rule}: the expander post ${D(post.to)} waits on two flags`);
    posts.set(post.to, flag);
  });
  if (posts.size !== 0 && posts.size !== 2) throw new Error(`${rule}: the sequence ${D(seq)} sends ${posts.size} IO expanders their power-off commands, want none or two`);
  const ex = [...posts].map(([post, flag]) => ({ post: 0x50000000 + post, flag }));
  // shutdown
  const text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const value = (name) => {
    const at = findString(img, name + ' ', { after: true }), m = at.length === 1 ? /= 0x([0-9a-f]+)$/i.exec(text(at[0])) : null;
    if (!m) throw new Error(`${rule}: ${at.length} usage lines of ${name} with a value, want one`);
    return { at: at[0], value: parseInt(m[1], 16) };
  };
  const usage = value(SHUTDOWN_USAGE), button = value(SHUTDOWN_BUTTON), shell = loadsOf(img, (base + usage.at) >>> 0);
  if (shell.length !== 1) throw new Error(`${rule}: ${shell.length} loads of the shutdown usage text, want one`);
  const slots = [];
  walk(shell[0], shell[0] + SHELL_SPAN, (p, c) => { if (c && bytesAt(img, p + c.len, SLOT_CALL)) slots.push({ getter: c.to, at: p + c.len }); });
  if (!slots.length) throw new Error(`${rule}: the shell's shutdown ${D(shell[0])} calls no getter's vtable slot within ${SHELL_SPAN} bytes`);
  const { getter, at: slotAt } = slots[0], id = u32(img, slotAt + SLOT_CALL.length);
  const entries = new Set();
  for (const l of loadsOf(img, id)) {
    for (let e = l - SHUTDOWN_HEAD; e < l; e++) if (isRet(img, e - 3) && runsTo(img, e, l)) { entries.add(e); break; }
  }
  const entry = [...entries][0], word = [0, 8, 16, 24].map((k) => (base + entry) >>> k & 0xff);
  if (entries.size !== 1 || oneAt(img, word, rule, 'words of the shutdown entry') === null) throw new Error(`${rule}: ${entries.size} functions open with the shutdown's trace id ${h8(id)}${entries.size === 1 ? ', none held as a word' : ''}, want one in a vtable`);
  // flash_save, in startShutDown
  const traces = findString(img, START_SHUTDOWN, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0));
  const start = traces.length === 1 ? entryOf(img, traces[0], START_SPAN) : undefined, saves = [];
  if (start === undefined) throw new Error(`${rule}: ${traces.length} loads of startShutDown's trace${traces.length === 1 ? ' in no called function' : ''}, want one`);
  walk(start, start + START_SPAN * 2, (p, c) => { if (c && c.to === save - 0x50000000) saves.push(0x50000000 + p + c.len); });
  if (saves.length !== 1) throw new Error(`${rule}: startShutDown ${D(start)} calls the flash save ${h8(save)} ${saves.length} times, want once`);
  // log
  const nand = fileSystem(img)?.nand, logs = [];
  if (!nand) throw new Error(`${rule}: fileSystem reads no NAND access`);
  for (const c of callsWhere(img, (t) => t === nand.access - 0x50000000)) {
    const at = c.at - LOG_LOADS.length, area = u32(img, at + 2);
    if (!bytesAt(img, at, LOG_LOADS) || u32(img, at + 14) !== nand.write || area === nand.area[0]) continue;
    // the save's checksum: `cmp size-64,Dn`, the area's words but its last 64 bytes, before the write
    const size = u32(img, at + 8), fn = entryOf(img, at, LOG_SPAN);
    let sums = false;
    if (fn !== undefined) walk(fn, at, (p) => { sums ||= img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xc8 && u32(img, p + 2) === size - 64; });
    if (sums) logs.push({ nand: [area, size], ret: 0x50000000 + c.at + c.len });
  }
  if (logs.length !== 1) throw new Error(`${rule}: ${logs.length} NAND writes of an area its function sums, want one`);
  return {
    pwr: starts[0], shutdown: { object: 0x50000000 + getter, slot: img[slotAt + 8] / 4, entry: 0x50000000 + entry, mode: usage.value, reason: button.value },
    flash_save: saves[0], start_shutdown: 0x50000000 + start, log: logs[0], end: 0x50000000 + lastCall + len,
    ioexp: ex.length ? { body: ex[0], pbh: ex[1] } : null, poll: polls[0],
  };
}

// The API's fill of an image buffer (its trace word 0x60025; fact 'sleep', src/lab/standby.mjs S-SLEEPFILL), with
// which the application blackens its frames before the sleep, read by its entry's shape, D (E143 0x504223a4, E148
// 0x50307806): `mov d1,(32,sp); mov a0,(28,sp); mov d0,(40,sp); mov 0x60025,d0; mov a1,a3; call`. Returns {fill: its
// entry}, null where the image has none; throws where it has two.
const SLEEP_FILL = [0x46, 0x20, 0x43, 0x1c, 0x42, 0x28, 0xfc, 0xcc, 0x25, 0x00, 0x06, 0x00, 0x97, 0xdd];
export const SLEEP_E143 = { fill: 0x504223a4 };
function sleepFill(img) {
  const at = oneAt(img, SLEEP_FILL, 'sleepFill', 'entries of the image buffer\'s fill');
  return at === null ? null : { fill: 0x50000000 + at };
}

// The E144 family's power-off's last step (fact 'power_cut', src/lab/power.mjs SupplyCut; docs/hle-gaps/4.7.md 4.7.63), read by
// its shape, D (E148's file offset 0x168232f, E144's the same): `mov 0x19721030,d0; mov d0,(0x98e00044); mov
// 0x20041001,d0; mov d0,(a2); mov d3,d0; call unlock; nop; bra back to the nop`: the supply-control word, the commit to
// the power block's 0x98e000a4 (a2), then an endless loop the camera leaves only with its supply. It runs from the
// on-chip library's window where the head copies it there (board.library), else in the image (the E118 family: E122
// 0x5005c388). Returns {end: the loop's run-time address}, null where the image has no such step; throws where it has two.
const CUT_STEP = [0xfc, 0xcc, 0x30, 0x10, 0x72, 0x19, 0xfc, 0x81, 0x44, 0x00, 0xe0, 0x98, 0xfc, 0xcc, 0x01, 0x10, 0x04, 0x20, 0x62, 0x8c, 0xdd, null, null, null, null, null, null, 0xcb, 0xca, 0xff];
const CUT_LOOP = 27;
function powerCut(img, library) {
  const at = oneAt(img, CUT_STEP, 'powerCut', 'last steps of the power-off');
  if (at === null) return null;
  const [file, len, to] = library?.image ?? [0, 0, 0], loop = at + CUT_LOOP;
  const inLibrary = loop >= file && loop < file + len;
  return { end: (inLibrary ? library.base + to + loop - file : imageBase(img).base + loop) >>> 0 };
}

// The power manager's two later inits at the bring-up (fact 'power.later', src/lab/power.mjs H-PWRLATER;
// docs/hle-gaps/4.7.md 4.7.6, 4.7.10 and 4.7.16), read from power.off's init (pwr.init). E143's values
// (POWER_LATER_E143), D unless tagged:
// - handler: the task's message handler, the call that ends the init after it builds the start-up message {0x100,
//   0x20} on its stack, `mov 256,d0; movhu d0,(4,sp); mov 32,d0; movbu d0,(6,sp); mov a2,a0; call handler; ret`
//   (0x50044ec3..0x50044ed4: 0x5004408f)
// - early, late: the two functions that build the source check {0x10, 2} the same way, `mov 16,d0; movhu d0,(4,sp);
//   mov 2,d0; movbu d0,(6,sp)` with `mov a2,a0` before or after it, and call the handler (E143 0x50044ef5 in
//   0x50044ed7, called by the boot at 0x50024d43; 0x50044f8b in 0x50044f7d, called at 0x501e9943). late is the one
//   that ends `mov 1,d0; call c_set; mov 1,d0; call a_set; ret` (0x50044fcf..0x50044fdd), after it posts event 9 to
//   the power manager's queue (`mov 9,d0; mov d0,(24,sp)`, 0x50044fa2); early is the other (E143's also asks UI_IN
//   and the timer API, E147's sends the check only, D)
// - a, c: the bytes the setters write, each `movbu d0,(abs); retf` (A 0x50043c63 -> 0xa32bfb58, C 0x50043c6c ->
//   0xa32bfb59), which the task's tick reads (4.7.6)
// Read the same on E146 and E147 (test/test_facts.mjs POWER_LATER_FOUND). Throws where a part is missing or found
// twice.
const START_MSG = [0x2c, 0x00, 0x01, 0xf8, 0x93, 0x04, 0x80, 0x20, 0xf8, 0x92, 0x06, 0x98];
const SOURCE_CHECK_MSG = [0x80, 0x10, 0xf8, 0x93, 0x04, 0x80, 0x02, 0xf8, 0x92, 0x06];
const LATER_SPAN = 0x100, EVENT9 = [0x80, 0x09, 0x42, 0x18];
function powerLater(img, init) {
  const rule = 'powerLater', D = (o) => h8(0x50000000 + o), i = init - 0x50000000;
  // handler, at the end of the init
  let handler;
  for (let p = i; p < i + LATER_SPAN && !isRet(img, p);) {
    const c = callAt(img, p);
    if (bytesAt(img, p, START_MSG) && (c === null)) {
      const h = callAt(img, p + START_MSG.length);
      if (h && isRet(img, p + START_MSG.length + h.len)) handler = h.to;
    }
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (handler === undefined) throw new Error(`${rule}: the power init ${h8(init)} does not end calling a handler with {0x100, 0x20}`);
  // the {0x10, 2} senders
  const fns = new Set();
  for (let o = img.indexOf(SOURCE_CHECK_MSG[0]); o >= 0; o = img.indexOf(SOURCE_CHECK_MSG[0], o + 1)) {
    if (!bytesAt(img, o, SOURCE_CHECK_MSG)) continue;
    const q = o + SOURCE_CHECK_MSG.length, after = img[q] === 0x98, c = callAt(img, after ? q + 1 : q);
    if (c?.to !== handler || (!after && img[o - 1] !== 0x98)) continue;
    const e = entryOf(img, o, LATER_SPAN);
    if (e === undefined) throw new Error(`${rule}: the source check {0x10, 2} at ${D(o)} is in no called function`);
    fns.add(e);
  }
  if (fns.size !== 2) throw new Error(`${rule}: ${fns.size} functions send the handler ${D(handler)} the source check {0x10, 2}, want two`);
  // late: the one that posts event 9 and ends with the two setters
  const setter = (t) => (img[t] === 0xfc && img[t + 1] === 0x82 && isRet(img, t + 6) ? u32(img, t + 2) : null);
  const ends = [...fns].map((e) => {
    let p = e, ev9 = false;
    while (p < e + LATER_SPAN && !isRet(img, p)) { ev9 ||= bytesAt(img, p, EVENT9); p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]); }
    const c1 = callAt(img, p - 5), c0 = callAt(img, p - 12), one = (q) => img[q] === 0x80 && img[q + 1] === 0x01;
    const ok = ev9 && c1?.len === 5 && c0?.len === 5 && one(p - 7) && one(p - 14);
    return { e, set: ok ? { c: setter(c0.to), a: setter(c1.to) } : null };
  });
  const late = ends.filter((x) => x.set && x.set.a !== null && x.set.c !== null);
  if (late.length !== 1) throw new Error(`${rule}: ${late.length} of the senders ${[...fns].map(D).join(', ')} post event 9 and end setting C and A, want one`);
  const early = ends.find((x) => x !== late[0]).e;
  if (!callsTo(img, early).length || !callsTo(img, late[0].e).length) throw new Error(`${rule}: ${D(early)} or ${D(late[0].e)} is called by nothing`);
  return { handler: 0x50000000 + handler, early: 0x50000000 + early, late: 0x50000000 + late[0].e, a: late[0].set.a, c: late[0].set.c };
}

// The camera's own sleep (fact 'power.sleep', src/lab/sleep.mjs; docs/hle-gaps/4.7.md 4.7.59), read at the port's place
// of E143's CPU 0 kcb and flash save, on the bodies whose power-off the rule above reads. E143's values
// (POWER_SLEEP_E143), D:
// - task: SC_TTIMER's entry, the software timer module's static task (task 33, 0x5012abfd): the last task entry before
//   the one place that divides 500000 by its 25000 us tick, `add 500000,d2; .. mov 25000,d0` (0x5012acf8, +0xfb)
// - save: the return address of the settings' save OlyHfwPower::startSleep makes before the camera sleeps: the one call
//   of the flash save with both calls of sleepForSystem in the SLEEP_SPAN bytes after it (0x50af709c, the function that
//   loads its trace "OlyHfwPower::sleepForSystem factor=%d"; called at 0x50af778d and 0x50af77a5): the call at
//   0x50af752b, return 0x50af7532
// - queue: the id word of the sleep task's queue: api_system's sleep call (0x5041f9b0), the one function sleepForSystem
//   calls that sends command 1 with the ms to sleep, `movhu (W),d0; mov sp,a0; exth d0; add 28,a0; mov 1,d1; mov X,a1;
//   call` (0x5041fa1b, the synchronous send 0x503ec094; W 0x6004324c)
// Read the same on E146 and E147 (test/test_facts.mjs POWER_SLEEP_FOUND). Throws where a part is missing or found twice.
const TTIMER_TICK = [0xfc, 0xca, 0x20, 0xa1, 0x07, 0x00, null, null, 0x2e, 0xa8, 0x61], TTIMER_SPAN = 0x200, SLEEP_SPAN = 0x400;
const SLEEP_TRACE = 'OlyHfwPower::sleepForSystem factor=', SLEEP_SEND = [0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x1c, 0x85, 0x01, 0xfc, 0xdd];
function powerSleep(img, kcb, save) {
  const rule = 'powerSleep', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  // task
  const tick = oneAt(img, TTIMER_TICK, rule, 'ticks of 25000 us');
  const task = tick === null ? undefined : taskRows(img, kcb, rule).map((r) => r.entry).filter((e) => e - 0x50000000 <= tick && e - 0x50000000 > tick - TTIMER_SPAN).sort((x, y) => y - x)[0];
  if (task === undefined) throw new Error(`${rule}: no static task's entry within ${TTIMER_SPAN} bytes before the timer module's 25000 us tick`);
  // sleepForSystem, and the settings' save before its first call
  const traces = findString(img, SLEEP_TRACE, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0));
  const fn = traces.length ? entryOf(img, traces[0], SLEEP_SPAN) : undefined;
  if (traces.length !== 1 || fn === undefined) throw new Error(`${rule}: ${traces.length} loads of sleepForSystem's trace${traces.length === 1 ? ' in no called function' : ''}, want one`);
  const sleeps = callsTo(img, fn);
  const saves = callsTo(img, save - 0x50000000).filter((o) => sleeps.filter((c) => c > o && c <= o + SLEEP_SPAN).length === 2);
  if (saves.length !== 1) throw new Error(`${rule}: ${saves.length} calls of the flash save ${h8(save)} with two of sleepForSystem ${D(fn)} in the ${SLEEP_SPAN} bytes after them, want one`);
  // queue
  const queues = new Set();
  for (let p = fn; p < fn + SLEEP_SPAN && !isRet(img, p);) {
    const c = callAt(img, p);
    if (c) for (let q = c.to; q < c.to + LATER_SPAN && !isRet(img, q); q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1])) if (bytesAt(img, q, SLEEP_SEND) && callAt(img, q + 18)) queues.add(u32(img, q + 2));
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (queues.size !== 1) throw new Error(`${rule}: sleepForSystem ${D(fn)} reaches ${queues.size} sends of the sleep's command 1, want one`);
  return { task, save: 0x50000000 + saves[0] + callAt(img, saves[0]).len, queue: [...queues][0] };
}

// The touch task's start in the boot (fact 'touch_start', and through bin/port.mjs the places of E143's touch init
// TOUCH_INIT_E143 0x501e3dca and the touch task's id word TOUCH_TASK_ID_E143 0x60042dcc, src/lab/play.mjs H-TPINIT,
// which calls the init and starts the task by the id it reads there), read at the port's places of E143's CPU 0 kcb
// (KCB0_E143), its touch task (TOUCH_TASK_E143 0x501e3eac) and OlyTaSt (OLYTAST_E143 0x5002c546): the boot calls the
// init and starts the task at once, `call init; movhu (word),d0; exth d0; call OlyTaSt`, where the word holds the id
// of the static task (taskRows) at the touch task's place. E143's boot does so at 0x50024ca6 (task 0x53, D). The
// boot starts most static tasks so, each after its init and with its own id word, the words one array in id order
// (E143's 0x60042dcc holds 0x53, the word after it 0x54, D); E125's map took the word before the touch task's, which
// holds the id of the task after its other init (0x60040ca8: task 0x5c, entry 0x5077f11c), and its map and E134's
// placed the init at the boot's call before that other start (E125 0x5022da65, its call at 0x5002190b starting task
// 0x75; E134 0x5021881b, at 0x500223eb, task 0x73), where the touch task's are 0x5022d065 with 0x60040caa (task 0x5d,
// at 0x5002198a) and 0x50217d43 with 0x6004145e (task 0x5b, at 0x5002246a, D). Returns {init, id_word} (disassembly
// notation and the word), undefined where no such start is; throws for two.
function touchStart(img, kcb, task, taSt) {
  const { base } = imageBase(img), row = taskRows(img, kcb, 'touchStart').filter((r) => r.entry === task), found = [];
  if (row.length !== 1) throw new Error(`touchStart: ${row.length} static tasks at the touch task's place ${h8(task)}, want one`);
  for (const p of halfLoads(img, null)) {
    if (img[p + 6] !== 0x18 || 0x50000000 + (callAt(img, p + 7)?.to ?? -1) !== taSt) continue;
    const word = u32(img, p + 2), at = word - base;
    if (at < 0 || at + 2 > img.length || (img[at] | img[at + 1] << 8) !== row[0].id) continue;
    const init = [callAt(img, p - 7), callAt(img, p - 5)].find((c, k) => c?.len === 7 - 2 * k);
    if (init) found.push({ init: 0x50000000 + init.to, id_word: word });
  }
  if (found.length > 1) throw new Error(`touchStart: ${found.length} starts of the touch task (${found.map((f) => h8(f.init)).join(', ')}), want one`);
  return found[0];
}

// UI_OUT's start in the boot (fact 'ui_out_start', src/lab/play.mjs H-UIOUTSTART, on the bodies whose MODELS entry
// starts it: ui_out), read at the port's places of E143's CPU 0 kcb (KCB0_E143) and OlyTaSt (OLYTAST_E143): the boot
// calls the module's init, starts its task at once and names the start, `call init; movhu (word),d0; exth d0; call
// OlyTaSt; mov <"UI_OUT">,a0` (E143 0x501e8f31..0x501e8f46, E134 0x50180afd..0x50180b12, D), touchStart's form with the
// name behind it; the word holds the static task's id, whose row (taskRows) has the entry. E143's init 0x5014f4e9 and
// task 0x5014f56c (38), E134's 0x5010cb57 and 0x5010cbda (41, D), E146's 0x5015324a and 0x501532cd, E147's 0x5015a6c7
// and 0x5015a74a (39, X). Returns {init, task} (disassembly notation), undefined where no such start is; throws for
// two, and for a word that names no one static task.
const UI_OUT_NAME = 'UI_OUT';
function uiOutStart(img, kcb, taSt) {
  const rule = 'uiOutStart', { base } = imageBase(img);
  const found = findString(img, UI_OUT_NAME, { nul: true }).flatMap((o) => loadsOf(img, base + o)).map((p) => p - PLAY_START_NAME)
    .filter((p) => img[p + PLAY_START_NAME + 1] === 0xdc && bytesAt(img, p, PLAY_START) && 0x50000000 + callAt(img, p + 7).to === taSt);
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`${rule}: ${found.length} starts named ${UI_OUT_NAME} (${found.map((p) => h8(0x50000000 + p)).join(', ')}), want one`);
  const p = found[0], word = u32(img, p + 2), at = word - base, D = h8(0x50000000 + p);
  const init = [callAt(img, p - 7), callAt(img, p - 5)].find((c, k) => c?.len === 7 - 2 * k);
  if (!init) throw new Error(`${rule}: no call before the start ${D}`);
  if (at < 0 || at + 2 > img.length) throw new Error(`${rule}: the id word ${h8(word)} of the start ${D} is not in the image`);
  const id = img[at] | img[at + 1] << 8, rows = taskRows(img, kcb, rule).filter((r) => r.id === id);
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} static tasks of the id ${id} at ${h8(word)}, want one`);
  return { init: 0x50000000 + init.to, task: rows[0].entry };
}

// The touch task's command queue (fact 'touch_task', src/lab/play.mjs S-TPSEND, and through bin/port.mjs the place of
// E143's touch flag word TP_FLAG_E143 0x6004306c, play.mjs TP_FLAG), read at the port's places of E143's touch task
// (TOUCH_TASK_E143), OlyEvWt (OLYEVWT_E143 0x5002bdd8) and OlyQeRd (OLYQERD_E143): the task's loop waits on its event
// flag, the `movhu (flag),d0` before its first OlyEvWt, and where the bit of the `btst bit,d0` before its first OlyQeRd
// is set it receives a 16-byte message from its queue, the `movhu (queue),d0` before that call, runs the command in
// word 2 and, where word 0 names a reply queue, replies there; with word 0 at 0 it waits again (E143: the flag
// 0x6004306c with mask 11 at 0x501e3ef2, bit 8 at 0x501e4038, the queue 0x600432e8 received at 0x501e4053, word 0
// tested at 0x501e4099, the reply 0x501e40bc; E134: 0x60041710 with mask 9 at 0x50217e68, the queue 0x60041972 at
// 0x50217eb2, its 13 commands through the jump table 0x602424f4, word 0 tested at 0x50217fd8, the reply 0x50217ffa,
// D). The walk from the entry runs straight, calls stepped over, with no return before the receive, which lies
// 0x71..0x230 bytes in, bit 8 on all twelve bodies with a touch task at the port's places (E143, E146, E147, E144,
// E139, E134, E137, E142, E140, E125, E130, E133, X). On E125, E130 and E133 the flag is not the map's place of
// TP_FLAG (E130: 0x60420d54, the map's 0x60420d46, X), so the rule places it. Returns {flag, queue, bit} (the words
// and the bit's mask); throws where the walk meets a return or TOUCH_TASK_SPAN bytes before the receive, or finds no
// wait, load or test before it, or the wait's mask (its `mov imm8,d1`) lacks the bit.
const TOUCH_TASK_SPAN = 0x300;
function touchQueue(img, task, evWt, qerd) {
  let flag, mask, load, d1, bit;
  for (let p = task - 0x50000000, end = p + TOUCH_TASK_SPAN; p < end && !isRet(img, p);) {
    const c = callAt(img, p), to = c ? 0x50000000 + c.to : null;
    if (to === evWt && flag === undefined) [flag, mask] = [load, d1];
    else if (to === qerd) {
      if (flag === undefined || load === undefined || bit === undefined || !(mask & bit)) {
        throw new Error(`touchQueue: the touch task ${h8(task)} receives at ${h8(0x50000000 + p)} after flag ${flag && h8(flag)} mask ${mask}, queue ${load && h8(load)}, bit ${bit}`);
      }
      return { flag, queue: load, bit };
    } else if (!c && bytesAt(img, p, [0xfc, 0xac])) load = u32(img, p + 2);
    else if (!c && bytesAt(img, p, [0xf8, 0xec])) bit = img[p + 2];
    else if (!c && img[p] === 0x85) d1 = img[p + 1];
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  throw new Error(`touchQueue: the touch task ${h8(task)} runs to no receive within ${TOUCH_TASK_SPAN} bytes`);
}

// The RTOS wrapper OlyTaWu (fact 'rtos.ta_wu', and through bin/port.mjs the place of E143's OLYTAWU_E143 0x5002c6a7,
// src/lab/rtos.mjs RTOS, which the lab hooks while it builds the kernel): the caller of wup_tsk (E143's 0x50016bf0, at
// its place in the build) that opens right after a return with `mov d0,Dn; clr Dm; exth d0` (81..83, 00/04/08/0c, 18:
// the task id kept, the result cleared, the id extended) and then calls it (E143 0x5002c6a7 `mov d0,d2; clr d3`; E144
// 0x5003099b `mov d0,d3; clr d2`, its hand override's place before the rule, D). On failure it logs the id with errlog
// 0x43005005 (E143 0x5002c6da, E144 0x500309c8) or, on E125 and E129, prints it (E125 0x500309df: `mov <format>,a0;
// mov d3,d0; call 0x50002137`, D). wup_tsk has 6 callers on the E143- and E144-family bodies and 13 on the E118
// family; one has this opening on each of the 18 expanded images (X, a byte scan at the port's place of wup_tsk); the
// other opening right after a return and calling it at once is `mov (a0),d0; clr d2; exth d0` (E143 0x51788936, D).
// Returns the entry (disassembly notation); throws unless exactly one.
function taWu(img, wup) {
  const found = [];
  for (const o of callsTo(img, wup - 0x50000000)) {
    const e = o - 3;
    if (isRet(img, e - 3) && img[e] >= 0x81 && img[e] <= 0x83 && (img[e + 1] & 0xf3) === 0 && img[e + 2] === 0x18) found.push(0x50000000 + e);
  }
  if (found.length !== 1) throw new Error(`taWu: ${found.length} callers of wup_tsk ${h8(wup)} open 'mov d0,Dn; clr Dm; exth d0' after a return (${found.map(h8).join(', ')}), want one`);
  return found[0];
}

// The calls of the RTOS service tsnd_dtq (fact 'rtos.tsnd_sites', src/lab/play.mjs TSND_SITES, the sites the guard on
// blocked sends observes), read at the port's place of E143's tsnd_dtq 0x50016578 (docs/om1-kernel-spec.md, the
// service under OlyQeWr): every call of it, as the call's address (disassembly notation). E143's 11, the lab's list (a
// byte scan, docs/om1-input-spec.md S-DISPQ), are the rule's, and so are the places the ports gave the 11 on E146,
// E147, E144, E139, E134, E137, E142, E140 and E125. E145 has 9: it has no counterpart of the two sends E143 makes at
// 0x5100b7ec and 0x5100b880 (E142's 0x50b887cc and 0x50b88860, with timeout 1000 to the queue in (0x60040e88) from a
// loop that copies a quoted string of up to 128 bytes, D), and its port had placed them on code that calls none; E133,
// E130, E129, E132 and the E118 family have 8 (X, a byte scan of each expanded image at the port's place). Every call
// there is a 7-byte `call`, the form the guard checks.
function tsndSites(img, tsnd) {
  return callsTo(img, tsnd - 0x50000000).map((p) => 0x50000000 + p);
}

// The settings-DB init's flash save (fact 'store.db_save', and through bin/port.mjs the place of E143's
// DB_SAVE_RETURN_E143 0x503c5537, src/lab/menu.mjs FLASH_SAVE_RETURN, the one return S-FLASHSAVE takes from the DB
// init), read at the port's places of E143's DB init 0x503c5473 (menu.mjs SETTINGS_DB_INIT) and flash save 0x503eee94
// (FLASH_SAVE): the return address of the one call of the flash save among the DB init's instructions from its entry
// to its first ret or retf. E143's init ends with the save (`call 0x503eee94` before `mov a2,d0; ret` at 0x503c5539,
// D); E142's makes it early, after a check (`call 0x502ac7cc; exthu d0; cmp 0,d0; beq`, then `call 0x502ac6bd` at
// 0x5029039c, D), which the map does not pair with E143's. The rule gives the port's place on E147, E144, E146, E139,
// E134, E125 and E137, and E142's 0x502903a3, the save S-FLASHSAVE met there (X, a walk of each at the port's places;
// the other bodies' ports place no DB init or flash save). Returns the return address (disassembly notation); throws
// for no return within DB_INIT_SPAN bytes or not exactly one call of the flash save before it.
const DB_INIT_SPAN = 0x200;
function dbSave(img, init, save) {
  const saves = [];
  let p = init - 0x50000000;
  for (; p < init - 0x50000000 + DB_INIT_SPAN && !isRet(img, p); p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p);
    if (c && c.to === save - 0x50000000) saves.push(0x50000000 + p + c.len);
  }
  if (!isRet(img, p) || saves.length !== 1) throw new Error(`dbSave: the DB init ${h8(init)} ${isRet(img, p) ? `calls the flash save ${h8(save)} ${saves.length} times` : `has no return within 0x${DB_INIT_SPAN.toString(16)} bytes`}, want once`);
  return saves[0];
}

// The settings stores as S-NVRAM keeps them (fact 'nvram', src/lab/menu.mjs), read at the port's places of E143's
// registry bootstrap 0x50040aeb, store save 0x5003f5dd, NAND write 0x5003d9da, cache flush 0x5004e68a and DB init
// (dbInit; dbSave: its flash save's return). One form each on all 19 expanded images (D, X: test/test_facts.mjs):
// - the bootstrap creates the stores F, B, E, M and a fifth one after another, each `call create` (E143 0x5003f2f9),
//   then setters: format (d0 the halfword at the store's template), mirror(d0 slot, a1 address), template(a1), data(a1)
//   and size(d0); F has one mirror slot, B none (its image is the SCPU window's words), E and M two, the second null.
//   M's and E's {mirror, size}: 256 KiB and 192 KiB on the E143 family, 256 and 64 KiB on the E144 family, 128 and 64
//   KiB on the E118 family (X);
// - B's format is its template's halfword and its size four bytes a word of the SCPU window, whose getter clamps the
//   index and loads the window's address: `cmp N-1,d1; ble; mov N-1,d0; extbu d0; asl2 d0; mov 0x98e000xx,a0; mov
//   (d0,a0),d0; retf` (E143 0x5004e4e0: 14 words from 0x08; E129, E132 and E145 13 from 0x0c; the E118 family 15 from
//   0x04; each ends at 0x3c, D);
// - the save calls the NAND write once, with d1 its op (E143 0x10100, the others 0), and where the function takes a
//   callback a `bra` after that call skips the second branch, whose last call posts the write to the flash task with
//   the same op, the callback at (4,sp) (E143 0x5003d95c, E144 0x5003b841, E134 0x5003ceed); the later E144-family
//   bodies and the E118 family have the first branch alone (post null). It flushes the cache once before it, or not at
//   all (the E118 family: cflush_return null);
// - the replace-info set-up `mov W,a2; mov a2,(P); [mov a2,a1;] mov W+4,d0; mov d0,(Q)` (E143 0x5003e4da, E144
//   0x5003affb): the pointer pair and the page it leaves for a NAND whose M log has no replaced area (its word 0
//   cleared); none on the bodies without that log (replace_info []);
// - restore_saves: whether the DB init saves the stores also when the bootstrap restored them: where it does not, a
//   `bne` or `beq` goes past its flash save to the save's return (E143 0x503c5524, E144 0x502af8f5, E130 0x502acc1f);
//   the E118 family's `beq` goes to the save's call itself, past the reset alone (E118 0x50284826, D);
// - damage_check: whether the flash save calls the damage check, which prints "damage_info uninitialized!" while the
//   boot has not set its flag (E143 0x50003d04, called at 0x504209f5, D): the ten images that hold the text print it in
//   the DB init's save, the nine others not (X).
// Returns {write_op, post, cflush_return, mirrors: {M, E: [address, size]}, b: {format, at, words}, replace_info,
// restore_saves, damage_check}; throws where a part has another form.
const NV_CREATE_SPAN = 0x200, NV_SAVE_SPAN = 0x140;
export function nvramStores(img, { boot, save, write, cflush, dbInit, dbSave: saved }) {
  const rule = 'nvramStores', base = imageBase(img).base, D = (o) => h8(0x50000000 + o);
  // the bootstrap's calls up to the fifth store's creation, with the d0 and a1 each is given
  const calls = [];
  let p = boot - 0x50000000, d0 = null, a1 = null, create = null, made = 0;
  for (const end = p + NV_CREATE_SPAN; p < end && made < 5; p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p), op = img[p], o2 = img[p + 1];
    if (isRet(img, p)) break;
    if (c) {
      create ??= c.to;
      if (c.to === create) made++;
      calls.push({ to: c.to, d0, a1, store: made });
      d0 = a1 = null;
    } else if (op === 0x00) d0 = 0;                                           // clr d0
    else if (op === 0x80) d0 = img[p + 1];                                    // mov imm8,d0
    else if (op === 0xfc && o2 === 0xcc) d0 = u32(img, p + 2);                // mov imm32,d0
    else if (op === 0xfc && o2 === 0xac) d0 = { at: u32(img, p + 2) };        // movhu (abs32),d0
    else if (op === 0x95) a1 = img[p + 1];                                    // mov imm8,a1
    else if (op === 0xfc && o2 === 0xdd) a1 = u32(img, p + 2);                // mov imm32,a1
  }
  if (made !== 5) throw new Error(`${rule}: the registry bootstrap ${h8(boot)} creates ${made} stores within 0x${NV_CREATE_SPAN.toString(16)} bytes, want 5`);
  const [F, B, E, M] = [1, 2, 3, 4].map((k) => calls.filter((c) => c.store === k && c.to !== create));
  const [format, mirror, template, data, size] = E.length === 6 ? [E[0].to, E[1].to, E[3].to, E[4].to, E[5].to] : [];
  const store = (name, s, slots) => {
    const form = [format, ...slots.map(() => mirror), template, data, size], z = s.at(-1);
    if (E.length !== 6 || s.length !== form.length || s.some((c, k) => c.to !== form[k]) || s[0].d0?.at === undefined || s[0].d0.at !== s.at(-3).a1 ||
        !Number.isInteger(z.d0) || slots.some((n, k) => s[k + 1].d0 !== k || (n ? !(s[k + 1].a1 > 0xff) : s[k + 1].a1 !== 0))) {
      throw new Error(`${rule}: the registry bootstrap ${h8(boot)} sets store ${name} up by ${s.map((c) => `${D(c.to)}(${typeof c.d0 === 'number' ? h8(c.d0) : c.d0 ? `(${h8(c.d0.at)})` : '-'}, ${c.a1 === null ? '-' : h8(c.a1)})`).join(' ')}, not in E143's form`);
    }
    const f = s[0].d0.at - base;
    if (f < 0 || f + 2 > img.length) throw new Error(`${rule}: store ${name}'s format word ${h8(s[0].d0.at)} lies outside the image`);
    return { format: img[f] | img[f + 1] << 8, mirror: slots.length ? s[1].a1 : null, size: z.d0 };
  };
  store('F', F, [true]);
  const b = store('B', B, []), e = store('E', E, [true, false]), m = store('M', M, [true, false]);
  // B's words
  const getters = [];
  for (let q = img.indexOf(0xa5); q >= 0; q = img.indexOf(0xa5, q + 1)) {
    if (bytesAt(img, q, [0xa5, null, 0xc3, 0x04, 0x80, img[q + 1], 0x14, 0x54, 0xfc, 0xdc, null, 0x00, 0xe0, 0x98, 0xf3, 0x00, 0xde])) getters.push([img[q + 10], img[q + 1] + 1, q]);
  }
  if (getters.length !== 1 || getters[0][1] * 4 !== b.size) throw new Error(`${rule}: ${getters.length} getters of the SCPU window's backed-up words (${getters.map(([o, n, q]) => `${n} from 0x${o.toString(16)} at ${D(q)}`).join(', ')}), want one of store B's ${b.size} bytes`);
  // the save, to its last return (the first two are its refusal's and its unchanged store's)
  const w = write - 0x50000000, sites = [], flushes = [];
  let d1 = null, last = null, post = null;
  for (let q = save - 0x50000000, end = q + NV_SAVE_SPAN; q < end; q += insnLength(img[q], img[q + 1])) {
    const c = callAt(img, q);
    if (c) {
      last = { to: c.to, d1, at: q, next: q + c.len };
      d1 = null;
      if (c.to === w) sites.push(last);
      if (cflush !== null && c.to === cflush - 0x50000000) flushes.push(0x50000000 + last.next);
    } else if (img[q] === 0x04) d1 = 0;                                       // clr d1
    else if (img[q] === 0xfc && img[q + 1] === 0xcd) d1 = u32(img, q + 2);    // mov imm32,d1
    if (sites.length && isRet(img, q)) break;
    if (sites.length === 1 && img[sites[0].next] === 0xca) {                  // the bra over the post's branch
      const to = sites[0].next + (img[sites[0].next + 1] << 24 >> 24);
      if (q + insnLength(img[q], img[q + 1]) === to && last !== sites[0] && last.next === to) post = last;
    }
  }
  const branch = sites.length === 1 && img[sites[0].next] === 0xca;
  if (sites.length !== 1 || !Number.isInteger(sites[0].d1) || flushes.length > 1 || (branch ? post === null || post.d1 !== sites[0].d1 : !bytesAt(img, sites[0].next, [0x1c]))) {
    throw new Error(`${rule}: the store save ${h8(save)} calls the NAND write ${h8(write)} at ${sites.map((s) => `${D(s.at)} (d1 ${s.d1})`).join(', ') || 'no place'}, its other branch ${post ? `${D(post.to)} (d1 ${post.d1})` : 'none'}, the cache flush ${flushes.length} times: not in E143's form`);
  }
  // the replace-info words
  const info = [];
  for (let q = img.indexOf(0xfc); q >= 0; q = img.indexOf(0xfc, q + 1)) {
    if (img[q + 1] !== 0xde || img[q + 6] !== 0xfc || img[q + 7] !== 0x88) continue;
    const W = u32(img, q + 2), n = img[q + 12] === 0xfc ? q + 12 : q + 13;
    if (img[n] === 0xfc && img[n + 1] === 0xcc && u32(img, n + 2) === ((W + 4) >>> 0) && img[n + 6] === 0xfc && img[n + 7] === 0x81) info.push([[u32(img, q + 8), W], [u32(img, n + 8), (W + 4) >>> 0], [W, 0]]);
  }
  if (info.length > 1) throw new Error(`${rule}: ${info.length} set-ups of the replace-info words, want one or none`);
  // the DB init's branch past its flash save
  let skips = 0;
  for (let q = dbInit - 0x50000000; q < saved - 0x50000000; q += insnLength(img[q], img[q + 1])) if ((img[q] === 0xc9 || img[q] === 0xc8) && q + (img[q + 1] << 24 >> 24) === saved - 0x50000000) skips++;
  return {
    write_op: sites[0].d1, post: post ? 0x50000000 + post.to : null, cflush_return: flushes[0] ?? null,
    mirrors: { M: [m.mirror, m.size], E: [e.mirror, e.size] }, b: { format: b.format, at: getters[0][0], words: getters[0][1] },
    replace_info: info[0] ?? [], restore_saves: skips === 0, damage_check: hasString(img, 'damage_info uninitialized!'),
  };
}

// The application's flash saves besides the DB init's (fact 'store.app_saves', src/lab/menu.mjs S-FLASHSAVE), read at
// the port's place of E143's flash save 0x503eee94 (FLASH_SAVE): the return addresses of its calls that a trace call
// follows at once, `mov imm32,a0; mov -1,d1; call T` (fc dc imm32, 85 ff, dd). E144's power-on sequence saves the
// store so (the call at 0x508766e1, then the trace record 0x602f2270 through 0x508fdb51, D; its hand
// flash_save_returns before the rule), E139's (0x50831121, D) and E142's (0x50789498 and 0x50789958, record
// 0x602cc6d8 through 0x50808c4f, D; S-FLASHSAVE met their returns 0x5078949f and 0x5078995f in the application's
// start, X). The flash save has 14 to 18 callers on the 18 expanded images; 3 of them are followed so on E143, E147,
// E146, E144, E139 and E134 and 5 on the other twelve, each body's with one record and one T (X, a byte scan at the
// port's places); the others, the DB init's among them, are followed by no trace call. Returns the return addresses
// (disassembly notation), in image order; throws where the followers' records or trace functions differ.
function appSaves(img, save) {
  const out = [], traces = new Set();
  for (const c of callsWhere(img, (to) => to === save - 0x50000000)) {
    const t = c.at + c.len;
    if (img[t] !== 0xfc || img[t + 1] !== 0xdc || img[t + 6] !== 0x85 || img[t + 7] !== 0xff || callAt(img, t + 8)?.len !== 7) continue;
    out.push(0x50000000 + t);
    traces.add(`${h8(u32(img, t + 2))} ${h8(0x50000000 + callAt(img, t + 8).to)}`);
  }
  if (traces.size > 1) throw new Error(`appSaves: the flash save ${h8(save)}'s calls are followed by the trace calls ${[...traces].join(', ')}, want one record and function`);
  return out;
}

// The dial-table select (fact 'dial', src/lab/menu.mjs dial_init): the function that indexes the board table of
// {dial-id table, channel-config table} pairs by the core byte and stores the selected id table's address. It opens
// with the core-id getter, `call getter,[],0`, optionally keeps the byte (`movbu d0,(abs32)`), then `extbu d0; asl
// 3,d0`, names the board table in an imm32 (`mov imm32,a0`, `add imm32,a0` or `add imm32,d0`) and stores the word it
// loads, `mov Dn,(abs32)`, before any call or return. E143's 0x5014b7c7 also clears the dial slots after the store (D);
// E139 folds the select into its encoder init 0x5010f9a1 (store at 0x5010f9bc, D), whose rest writes the encoder's
// registers (0x50113c2b: mov d0,(0x9bd00000), which stops the lab, X), and its slot clear 0x5010f984 is a function of
// its own; E143's other opening of this shape, the encoder init 0x5014b7fd, reads the table's second word and stores
// nothing (D). The select is found once on E143, E146, E147, E144, E139, E137, E142, E140, E145, E133, E130, E129 and
// E132 (X, a byte scan of each expanded image; on each but E139 it is the function the map pairs with E143's dial init,
// and its pointer is the map's wherever the map places one); E125 (whose dial init 0x500fec8d searches a byte-pair
// table instead, D), E134 and the E118 family have none (X; dialStore reads E134's and E125's). Returns {select,
// select_end, table_ptr, table0}: the select's entry (disassembly notation; the opening must follow a ret or retf), the
// offset from it of the instruction after the store, the pointer it stores, and board 0's id table, the board table's
// first word (in the image); undefined where no opening indexes a table. Throws for two selects.
const DIAL_INDEX = [0x14, 0xf8, 0xc0, 0x03], DIAL_WALK = 6;
export function dialSelect(img) {
  const { base } = imageBase(img), found = [];
  for (let o = img.indexOf(0xdd); o >= 0 && o + 32 < img.length; o = img.indexOf(0xdd, o + 1)) {
    if (img[o + 5] !== 0 || img[o + 6] !== 0) continue;
    let q = o + 7;
    if (img[q] === 0xfc && img[q + 1] === 0x82) q += 6;
    if (!bytesAt(img, q, DIAL_INDEX)) continue;
    let table = null, store = null;
    for (let k = 0, p = q + DIAL_INDEX.length; k < DIAL_WALK; k++) {
      const op = img[p], o2 = img[p + 1];
      if (callAt(img, p) || isRet(img, p)) break;
      if (op === 0xfc && (o2 === 0xdc || o2 === 0xd0 || o2 === 0xc0)) table = u32(img, p + 2);
      if (op === 0xfc && (o2 & 0xf3) === 0x81) { store = { ptr: u32(img, p + 2), end: p + 6 }; break; }
      p += insnLength(op, o2);
    }
    if (table !== null && store !== null) found.push({ o, table, ...store });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`dialSelect: table selects at ${found.map((f) => h8(0x50000000 + f.o)).join(', ')}, want one`);
  const [{ o, table, ptr, end }] = found;
  const at = table - base, table0 = at >= 0 && at + 4 <= img.length ? u32(img, at) : null;
  if (!isRet(img, o - 3) || table0 === null || table0 < base || table0 >= base + img.length) {
    throw new Error(`dialSelect: the select at ${h8(0x50000000 + o)} follows no return or its board table ${h8(table)} holds no image address`);
  }
  return { select: 0x50000000 + o, select_end: end - o, table_ptr: ptr, table0 };
}

// The dial-table select of the forms dialSelect does not read (fact 'dial' where it reads none, and through
// bin/port.mjs the place of E143's DIAL_INIT_E143, src/lab/menu.mjs DIAL_INIT), found by its store to
// the port's place of E143's dial table pointer DIAL_TABLE_PTR_E143 (src/lab/menu.mjs DIAL_TABLE_PTR): a function that
// opens as dialSelect's, `call getter,[],0`, after a ret or retf, and runs to a `mov Dn,(ptr)` within DIAL_STORE_SPAN
// bytes. Its board index is either the core byte itself, `extbu d0; asl2 d0`, a board table of one word per board
// (E134's 0x501092da: `mov 0x601bcbac,a0; mov (d0,a0),d1; clr d2; mov d1,(0xa28b9ec8)`, D; E134 has two other board
// selects of this opening, 0x5005a860 and 0x5010947e, which store elsewhere, D, so dialSelect's byte scan cannot take
// the form), or a byte the select looks up, DIAL_SEARCH: it clears an index word, walks N {board byte, index} pairs
// for the core byte and keeps the matching pair's index, then indexes a word table by it (E125's 0x500fec8d: 16 pairs
// at 0x601c521a, every one with index 0; `mov 0x61f8c914,a0; asl2 d0; mov (d0,a0),d1` into 0xa2764308, the table in
// its preloaded data, D). After the index, the walk takes the `mov imm32,a0` before the indexed load `mov (d0,a0),Dn`
// and the store of that Dn, within DIAL_WALK instructions and before any call or return. On both bodies the select is
// the dial init itself (E143's 0x5014b7c7: E134 0x501092da, E125 0x500fec8d, D) and board 0's id table holds
// slot id and index pairs as E143's 0x60223dbc does (E134 0x601bcb8c, E125 0x601c523c: 0x2032105, 0; 0x2032104, 1, D).
// Returns {select, select_end, table_ptr, table0, init} as dialSelect does plus init (the dial init entry, equal to
// select here; dialSelect omits init because E139 folds its select into its encoder init, not its dial init; table0 the
// word board 0 selects; img must hold the preloaded data, as bin/port.mjs's run-time image does), or undefined where no
// store has such an opening or its select has dialSelect's form (`asl 3,d0`, read there). Throws for two selects, or a
// table0 outside the image.
const DIAL_STORE_SPAN = 0x60;
const DIAL_SEARCH = [0x04, 0xfc, 0x85, null, null, null, null, 0x08, 0x14, 0xdb, 0x1d, 0xe5, 0xf1, 0xe4, 0xfc, 0xd0, null, null, null, null,
  0xf0, 0x44, 0xa1, 0xc9, 0x0d, 0xf8, 0x40, 0x01, 0xfc, 0x81, null, null, null, null, 0xca, 0x08, 0x48, 0x89, 0x1e, 0xaa, null, 0xd0,
  0xfc, 0xa4, null, null, null, null];
function dialOpening(img, base, e) {
  if (img[e] !== 0xdd || img[e + 5] !== 0 || img[e + 6] !== 0 || !isRet(img, e - 3)) return null;
  let q = e + 7;
  if (img[q] === 0xfc && img[q + 1] === 0x82) q += 6;
  if (bytesAt(img, q, DIAL_INDEX)) return { form: 'dialSelect' };
  if (img[q] === 0x14 && img[q + 1] === 0x54) return { p: q + 2, index: 0, scale: 4 };
  const index = u32(img, q + 3);
  if (!bytesAt(img, q, DIAL_SEARCH) || u32(img, q + 30) !== index || u32(img, q + 44) !== index) return null;
  const pairs = u32(img, q + 16) - base, pair = [...Array(img[q + 40]).keys()].find((k) => img[pairs + 2 * k] === 0);
  return { p: q + DIAL_SEARCH.length, index: pair === undefined ? 0 : img[pairs + 2 * pair + 1], scale: 1 };
}
export function dialStore(img, ptr) {
  const { base } = imageBase(img), found = new Map(), b = [ptr & 0xff, ptr >>> 8 & 0xff, ptr >>> 16 & 0xff, ptr >>> 24];
  for (let s = img.indexOf(b[0], 2); s >= 0; s = img.indexOf(b[0], s + 1)) {
    if (!bytesAt(img, s, b) || img[s - 2] !== 0xfc || (img[s - 1] & 0xf3) !== 0x81) continue;
    for (let e = s - 2 - 7; e >= s - 2 - DIAL_STORE_SPAN; e--) {
      const op = dialOpening(img, base, e);
      if (!op || !runsTo(img, e, s - 2)) continue;
      if (op.form === 'dialSelect') return undefined;
      let { p, scale } = op, a0 = null, load = null;
      for (let k = 0; k < DIAL_WALK && p < s - 2 && !callAt(img, p) && !isRet(img, p); k++) {
        if (img[p] === 0x54) scale *= 4;
        if (img[p] === 0xfc && img[p + 1] === 0xdc) a0 = u32(img, p + 2);
        if (img[p] === 0xf3 && (img[p + 1] & 0xcf) === 0 && a0 !== null) load = { table: a0, reg: img[p + 1] >> 4 & 3 };
        p += insnLength(img[p], img[p + 1]);
      }
      if (p !== s - 2 || load === null || load.reg !== (img[s - 1] >> 2 & 3)) continue;
      const at = load.table + scale * op.index - base, table0 = at >= 0 && at + 4 <= img.length ? u32(img, at) : null;
      if (table0 === null || table0 < base || table0 >= base + img.length) {
        throw new Error(`dialStore: the select at ${h8(0x50000000 + e)} indexes ${h8(load.table)}, whose board-0 word is not an image address`);
      }
      found.set(e, { select: 0x50000000 + e, select_end: s + 4 - e, table_ptr: ptr, table0, init: 0x50000000 + e });
      break;
    }
  }
  if (found.size > 1) throw new Error(`dialStore: table selects at ${[...found.keys()].map((e) => h8(0x50000000 + e)).join(', ')} store ${h8(ptr)}, want one`);
  return found.values().next().value;
}

// The dial slots (src/lab/play.mjs apply_uiin_layout, H-DIALSTEP; docs/hle-gaps/4.7.md 4.7.42, 4.7.57): the lookup that
// the counter writer (E143's 0x5014bae6), UI_IN's count getter (0x5014ba1c) and its position getter (0x5014ba93) call
// with a dial code walks N rows {u32 code, u8 channel, ...} of the dial table and returns the index of the row whose
// code it is, 255 for none; the callers take the slot of that index (dialCounters below). E143's 0x5014bb88: `mov
// d0,d3; clr d0; clr d2; mov (ptr),a0; setlb; extbu d0; asl 3,d0; mov (d0,a0),d1; cmp d3,d1; bne; mov d2,d0; bra; inc
// d2; mov d2,d0; extbu d2; cmp N,d2; llt; mov 255,d0` (D): rows of 8 bytes from the pointer the dial-table select
// stored (fact 'dial' table_ptr). So a dial's slot is its row's index, not its channel byte (E148's rows: sub index 0
// channel 1, main index 1 channel 2, D). Three parts differ by body (D): the row's size, `asl 3` or, on the E118
// family, `udfu01 36,d0` (a multiply; rows of 36 bytes); the table, through the pointer or, on E118 and E120, which
// keep no pointer (table_ptr null), `mov table0,a0`; the loop's end, `llt` or, on the E118 family and E125, `lcs`.
// Found by these bytes with the body's pointer or table, once on each of E143 (N 4), E146 (4), E147 (2), E144 (3), E148
// (2), E139 (4), E134 (0x50109139, 4), E137 (3), E142, E140, E130 (2), E145, E133, E129, E132 (1), E125 (0x500ff568,
// 4), E118 (0x50166503, 5), E122 (0x50177987, 2) and E120 (0x5015dd8e, 2) (X, a byte scan of each expanded image).
// Returns {lookup, rows: [{code, channel}]}: the lookup (disassembly notation) and the first N rows of table0, the
// table the body's board selects (img the run-time image), or undefined where no lookup reads the pointer or the table.
// Throws for two lookups.
const DIAL_LOOKUP = [0x83, 0x00, 0x08, 0xfc, null, null, null, null, null, 0xdb, 0x14], DIAL_LOOKUP_TAIL = [0xf3, 0x10, 0xad, 0xc9, 0x05,
  0x88, 0xca, 0x0b, 0x48, 0x88, 0x16, 0xaa, null, null, 0x2c, 0xff, 0x00];
// `asl k,Dn` or `udfu01 k,Dn` at p: the factor it multiplies Dn by and its length, or null
const dialScale = (img, p) => (img[p] === 0xf8 && (img[p + 1] & 0xfc) === 0xc0 ? { by: 1 << img[p + 2], len: 3 }
  : img[p] === 0xf9 && (img[p + 1] & 0xfc) === 0x14 ? { by: img[p + 2], len: 3 } : null);
export function dialRows(img, ptr, table0) {
  if (!(Number.isInteger(ptr) || ptr === null) || !Number.isInteger(table0)) return undefined;
  const { base } = imageBase(img), found = [];
  const want = DIAL_LOOKUP.map((x, i) => (i === 4 ? (ptr === null ? 0xdc : 0xa0) : i >= 5 && i < 9 ? ((ptr ?? table0) >>> 8 * (i - 5)) & 0xff : x));
  for (let o = img.indexOf(0x83); o >= 0 && o + 32 <= img.length; o = img.indexOf(0x83, o + 1)) {
    if (!bytesAt(img, o, want)) continue;
    const scale = dialScale(img, o + want.length), t = o + want.length + (scale?.len ?? 0);
    if (scale && bytesAt(img, t, DIAL_LOOKUP_TAIL) && [0xd0, 0xd4].includes(img[t + 13])) found.push({ o, size: scale.by, n: img[t + 12] });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`dialRows: dial lookups of ${h8(ptr ?? table0)} at ${found.map((f) => h8(0x50000000 + f.o)).join(', ')}, want one`);
  const [{ o, size, n }] = found, at = table0 - base;
  if (at < 0 || at + size * n > img.length) throw new Error(`dialRows: the dial table ${h8(table0)} (${n} rows) is not in the image`);
  return { lookup: 0x50000000 + o, rows: [...Array(n).keys()].map((k) => ({ code: u32(img, at + size * k), channel: img[at + size * k + 4] })) };
}

// The dial slots' counter words (src/lab/play.mjs dial_input, src/lab/nav.mjs dial; docs/hle-gaps/4.7.md 4.7.57), from
// the counter writer (E143's 0x5014bae6(dial code, count)): it calls the lookup above (`mov d1,d3; call lookup; movbu
// d0,(4,sp); mov d3,d0; exth d0; cmp 0,d0; blt`), and each of its two arms, a count of 0 or more and one below 0, takes
// the slot's address as base + stride x index and adds the count to the u16 at the slot's `up` or `down` (D). The
// stride is 16 (`asl 4`), the words at +8 and +10, on 15 bodies; 28 (`udfu01 28`) with the words at +20 and +22 on E125
// (0x500ff2b1), E118 (0x501660ff), E122 (0x50177583) and E120 (0x5015d98a), whose slots hold 12 bytes more in front of
// them (D). An arm names the word before the scale (`mov 8,a1`: E143) or after the base (`mov 8,a0`, with no position
// kept: E146, E147, E144, E148, E145), read either way. Returns {writer, base, stride, up, down} (writer in disassembly
// notation), or undefined where no writer of this opening calls the lookup. Throws for two writers, an arm that is not
// scale, base and word once each before its load, or arms of two slots.
const DIAL_WRITER = [0x87, 0xcd, null, null, 0xc0, 0x08, 0xf8, 0x92, 0x04, 0x8c, 0x18, 0xa0, 0x00, 0xc0, null, 0xf8, 0xb8, 0x04];
const DIAL_ARM = 9;
function dialArm(img, p, what) {
  const got = { stride: [], base: [], word: [] };
  for (let k = 0; k < DIAL_ARM && !(img[p] === 0xf0 && (img[p + 1] & 0xfe) === 0x64); k++) {      // to `movhu (a0 / a1),d1`
    const op = img[p], o2 = img[p + 1], scale = dialScale(img, p);
    if (scale) got.stride.push(scale.by);
    if (op === 0xfc && [0xc0, 0xc1, 0xd0, 0xd1].includes(o2)) got.base.push(u32(img, p + 2));      // add imm32,Dn / An
    if (op === 0x90 || op === 0x95) got.word.push(o2);                                              // mov imm8,a0 / a1
    p += insnLength(op, o2);
  }
  if (img[p] !== 0xf0 || Object.values(got).some((x) => x.length !== 1)) throw new Error(`dialCounters: ${what} is not one scale, base and word: ${JSON.stringify(got)}`);
  return { stride: got.stride[0], base: got.base[0], word: got.word[0] };
}
export function dialCounters(img, lookup) {
  const found = [];
  for (let o = img.indexOf(0x87); o >= 0 && o + DIAL_WRITER.length <= img.length; o = img.indexOf(0x87, o + 1)) {
    if (bytesAt(img, o, DIAL_WRITER) && callAt(img, o + 1)?.to === lookup - 0x50000000) found.push(o);
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`dialCounters: counter writers calling ${h8(lookup)} at ${found.map((o) => h8(0x50000000 + o)).join(', ')}, want one`);
  const [o] = found, writer = 0x50000000 + o, neg = o + 13 + img[o + 14];
  const up = dialArm(img, o + DIAL_WRITER.length, `${h8(writer)}'s arm of a count from 0`), down = dialArm(img, neg, `${h8(writer)}'s arm of a count below 0`);
  if (up.stride !== down.stride || up.base !== down.base) throw new Error(`dialCounters: the arms of ${h8(writer)} name two slots: ${JSON.stringify([up, down])}`);
  return { writer, base: up.base, stride: up.stride, up: up.word, down: down.word };
}

// Where UI_IN's dial step posts a dial's code (src/lab/play.mjs uiin_codes' observer; docs/hle-gaps/4.7.md 4.7.57): the
// return address of its call of UI_IN's external post (E143's 0x50025095, `post`), E143's 0x5014bc0c in
// 0x5014bbcf(code, kind), called from the callback 0x5014bbb0 with the code's low half or'ed with 0x02030000 (D). The
// step lies after the lookup on 15 bodies, its return 119 to 161 bytes on, and between the writer and the lookup on
// E125 (0x500ff399), E118 (0x50166294), E122 (0x50177718) and E120 (0x5015db1f), D; the map places E143's return 8
// bytes early or not at all on 12 of them. It is the one call of `post` from the writer to DIAL_STEP_SPAN bytes past
// the lookup; the next one, the post of UI_IN's sink, is 1300 bytes on or more (X, a scan of each image). Throws for
// none or two.
const DIAL_STEP_SPAN = 0x100;
export function dialPost(img, { writer, lookup }, post) {
  const at = [];
  for (let o = writer - 0x50000000; o < lookup - 0x50000000 + DIAL_STEP_SPAN; o++) {
    const c = callAt(img, o);
    if (c?.to === post - 0x50000000) at.push(0x50000000 + o + c.len);
  }
  if (at.length !== 1) throw new Error(`dialPost: ${at.length} calls of ${h8(post)} between the counter writer ${h8(writer)} and the lookup ${h8(lookup)} + 0x${DIAL_STEP_SPAN.toString(16)}, want one`);
  return at[0];
}

// MODE_LV_STATE's setting id (src/lab/play.mjs H-LVSTATE; docs/model-survey.md finding 180), read where the application's
// getOutputDisplay (E143's 0x5104fd44 by the port) asks for it: its last question before the TFT is `mov ID,d0; call the
// setting getter; cmp 0,d0; bne; call isRecording; ...; mov 3,Dn`, 3 being LEGACY_SCP (E143 0x5104ff6f, ID 452; E118
// 0x50b6cfa0.., 453; D). ID is the only 16-bit number the function loads into d0 there: the other settings it asks for
// (42) are 8-bit loads or answer another output (E140's 305). Returns the id, or null where the function has no such
// question (E130, E133, E140, E142: it never answers LEGACY_SCP); throws on two.
const LV_STATE_SPAN = 0x2a0, MOV_3 = [0x80, 0x85, 0x8a, 0x8f];
export function lvStateSetting(img, outputDisplay) {
  const o = outputDisplay - 0x50000000, ids = [];
  for (let p = o; p < o + LV_STATE_SPAN; p++) {
    const get = img[p] === 0x2c ? callAt(img, p + 3) : null, q = get ? p + 3 + get.len : 0;
    if (!get || !bytesAt(img, q, [0xa0, 0x00, 0xc9])) continue;
    const rec = callAt(img, q + 4), r = rec ? q + 4 + rec.len : 0;
    if (rec && [...Array(8).keys()].some((k) => MOV_3.includes(img[r + k]) && img[r + k + 1] === 3)) ids.push(img[p + 1] | img[p + 2] << 8);
  }
  if (ids.length > 1) throw new Error(`lvStateSetting: ${ids.length} settings asked before LEGACY_SCP in ${h8(outputDisplay)} (${ids.join(', ')}), want one`);
  return ids.length ? ids[0] : null;
}

// The monitor positions (the codes of MONITOR_POSITION) at which getOutputDisplay's eye sensor branches refuse the EVF
// (src/lab/play.mjs A-MONPINS-2; docs/model-survey.md finding 180): the function's one callee that starts with a list of
// `cmp N,Dn; beq` and a last `cmp N,Dn; bne` past `clr`, 1 being its answer for every other position. E143 0x510517a1:
// 4, 6 and, by a setting, 3; E118 0x50b6e311: 4, 3; E122 0x50b776c0: 4, 3, 2; E140 0x50ca9f49: 2, 3 (D). Position 2 is
// refused on the bodies whose monitor tilts (E120, E122, E130, E133, E140, E142): there it is the monitor lifted.
// Returns the codes, sorted; throws unless exactly one callee has the form
const OUTPUT_SPAN = 0x2a0;
export function evfRefused(img, outputDisplay) {
  const o = outputDisplay - 0x50000000, found = new Map();
  for (let p = o; p < o + OUTPUT_SPAN; p++) {
    const c = callAt(img, p);
    if (!c || found.has(c.to) || !(c.to >= 0 && c.to + 24 < img.length)) continue;
    let t = bytesAt(img, c.to, [0x81, 0x80, 0x01]) ? c.to + 3 : bytesAt(img, c.to, [0x8a, 0x01]) ? c.to + 2 : -1;
    if (t < 0) continue;
    const codes = [];
    for (; (img[t] === 0xa0 || img[t] === 0xa5) && img[t + 2] === 0xc8; t += 4) codes.push(img[t + 1]);
    if (!codes.length || !(img[t] === 0xa0 || img[t] === 0xa5) || img[t + 2] !== 0xc9) continue;
    found.set(c.to, [...codes, img[t + 1]].sort());
  }
  if (found.size !== 1) throw new Error(`evfRefused: ${found.size} position checks called from ${h8(outputDisplay)}, want one`);
  return [...found.values()][0];
}

// The word of the output the application has fixed (0 none), which getOutputDisplay returns before its eye sensor
// branches (src/lab/camapp.mjs S-OUTDISP; docs/model-survey.md finding 180): of its callees that only load a word
// (`mov (abs32),d0; retf [],0`), the one whose value it keeps, not 0, as its answer: `mov d0,Dn` before the test for 0
// or right after it. E143 0x510501bf (0x62b2e0a4), E144 0x50cdcf70 (0x621b93c4), written 2 (the TFT) at MENU by
// 0x50d06896 (D). Returns the word's address; throws unless exactly one call has the form
const LOADS_WORD = [0xde, 0x00], keepsD0 = (b) => b >= 0x81 && b <= 0x83;
export function fixedOutput(img, outputDisplay) {
  const o = outputDisplay - 0x50000000, words = new Set();
  for (let p = o; p < o + OUTPUT_SPAN; p++) {
    const c = callAt(img, p);
    if (!c || !(c.to >= 0 && c.to + 8 < img.length) || !bytesAt(img, c.to, [0xfc, 0xa4]) || !bytesAt(img, c.to + 6, LOADS_WORD)) continue;
    const q = p + c.len, before = keepsD0(img[q]), t = before ? q + 1 : q;
    if (!(img[t] === 0xa0 || (before && [0xa5, 0xaa, 0xaf].includes(img[t]))) || img[t + 1] !== 0 || img[t + 2] !== 0xc8) continue;
    if (before || keepsD0(img[t + 4])) words.add((img[c.to + 2] | img[c.to + 3] << 8 | img[c.to + 4] << 16 | img[c.to + 5] << 24) >>> 0);
  }
  if (words.size !== 1) throw new Error(`fixedOutput: ${words.size} fixed outputs read in ${h8(outputDisplay)}, want one`);
  return [...words][0];
}

// The id of the HLS request ChangeOutline sends for its output device (E143's TRA 588; src/lab/camapp.mjs S-TRAACK),
// from the return of its first module-9 read (E143 0x50abcfd7, fact app.module9_outline): the one callee in the rest of
// the function that builds a request with the device at +32, `mov ID,d0; movhu d0,(4,a0); mov d2,(32,a0)` (E143
// 0x50abf14d; E122 0x5069d053, 12963; D). Throws unless there is exactly one
const OUTLINE_SPAN = 0x200, REQUEST_SPAN = 0x20;
export function outputDeviceRequest(img, outline) {
  const o = outline - 0x50000000, ids = new Map();
  for (let p = o; p < o + OUTLINE_SPAN; p++) {
    const c = callAt(img, p);
    if (!c || !(c.to >= 0 && c.to + 64 < img.length)) continue;
    for (let q = c.to; q < c.to + REQUEST_SPAN; q++) {
      if (img[q] === 0x2c && bytesAt(img, q + 3, [0xf8, 0x70, 0x04, 0xf8, 0x18, 0x20])) ids.set(c.to, img[q + 1] | img[q + 2] << 8);
    }
  }
  if (ids.size !== 1) throw new Error(`outputDeviceRequest: ${ids.size} device requests built after ${h8(outline)}, want one`);
  return [...ids.values()][0];
}

// The dial encoder's init (fact 'encoder' and board encoder: src/lab/encoder.mjs H-ENCINIT, src/dev/encoder.mjs;
// docs/hle-gaps/4.7.md 4.7.41, docs/model-survey.md finding 182). The rule (D, each image):
// - the driver's init, ENC_DRIVER: clears its in-use byte and its four callback words and attaches the block's IRQ, `mov
//   irq,d0; mov level,d1; mov isr,a0; call ATTACH` (E143 0x50059ec1: 318; E144 0x501126ca: 165; E122 0x5017c1c5: 116).
//   Once on every image but E134's, which has none and names no word of the block (X, a scan of the 19 images): its
//   dials hang on the sub-CPU (I);
// - its one caller is the encoder init. Two forms (D): E143's (0x5014b7fd; E146, E147, E144 0x5010f10d, E148 0x5010f849,
//   E137 0x500fea7f, E142 0x500f614b, E140 0x500f618b, E145 0x50108627) takes the channels' configuration records of the
//   core byte, ENC_RECORDS; the other (E133 0x500f3b11, E130 0x500faa9e, E129 0x500f52bd, E132 0x500f5260) also stores
//   the dial table's pointer, ENC_SELECT: there it is the dial-table select itself (dialSelect above), which the lab's
//   start runs as the dial init (src/lab/menu.mjs dial_init). Both call the driver's init and the ring's clear, then for
//   each of `count` slots, ENC_SLOTS: clear it, take the channel from the slot's row of the dial table (byte +4), attach
//   the encoder reader as its callback, write its configuration, enable it and keep the position at the slot's +6. A call
//   is `call d16` or `call d32` (E143's driver is far from its init, the others' are near);
// - the position read the init calls, ENC_READ: the counters at the block's +0x38 and, for channels 2 and 3, +0xb8;
// - the init's one caller is the boot's step, `call START; call INIT; ret [],4`, START UI_IN's start stage.
// Returns {step, start, init, selects (whether the init is the dial-table select), count, slots, table, callback, driver,
// in_use, callbacks, base, irq, level, isr, register}: code in disassembly notation, but callback and isr, the pointers
// the image holds (run-time). Or {refused: why} on a body of another form (D; docs/model-survey.md finding 182): E134 (no
// driver); E139, whose init 0x5010f9a1 sets up row 0 alone (`cmp 1,a2` at 0x5010fa4c) and asks the sub-CPU (command
// 0x21) for the other dials' counts; E125, E118, E122 and E120, whose 28-byte slots keep a copy of a symbolic record the
// driver translates (E125 0x500fec8d, 0x5010330e). Throws for two driver inits
export const ENCODER_E143 = { step: 0x5014B729, start: 0x5014BFC6, init: 0x5014B7FD, selects: false, count: 4, slots: 0xA32DAAB4,
  table: 0xA32DAAB0, callback: 0x6016CD80, driver: 0x50059EC1, in_use: 0xA32C64EC, callbacks: 0x62965114, base: 0x9BA80000,
  irq: 318, level: 5, isr: 0x6007B041, register: 0x50053F76 };
const W = (name) => ({ w: name }), B = (name) => ({ b: name }), CALL = (name) => ({ call: name });
// the instructions of `form` at p: bytes (null: any), W a u32, B a byte, CALL a call's target (as an offset); {end, at:
// the values by name}, or null. A name met twice must hold one value
function formAt(img, p, form) {
  const at = {};
  for (const x of form) {
    if (x === null || typeof x === 'number') { if (x !== null && img[p] !== x) return null; p += 1; continue; }
    const c = x.call !== undefined ? callAt(img, p) : null, name = x.w ?? x.b ?? x.call;
    if (x.call !== undefined && c === null) return null;
    const v = c !== null ? c.to : x.w !== undefined ? u32(img, p) : img[p];
    if (Object.hasOwn(at, name) && at[name] !== v) return null;
    at[name] = v;
    p += c !== null ? c.len : x.w !== undefined ? 4 : 1;
  }
  return p <= img.length ? { end: p, at } : null;
}
const ENC_DRIVER = [0x00, 0xfc, 0x82, W('in_use'), 0x04, 0xfc, 0xdc, W('callbacks'), 0xdb, 0x14, 0x54, 0x08, 0xf3, 0x60, 0x44, 0x84, 0x15, 0xa5, 0x04, 0xd0];
const ENC_ATTACH = [0x85, B('level'), 0xfc, 0xdc, W('isr'), CALL('register'), 0xdf, 0x80, 0x08];
const ENC_RECORDS = [CALL('core'), 0x14, 0xf8, 0xc0, 0x03, 0xfc, 0xc0, W('tables'), 0xf1, 0xe0, 0xf8, 0x04, 0x04, 0x0c, 0x46, 0x04, CALL('driver'), CALL('ring'), 0x9f, 0x00];
const ENC_SELECT = [CALL('core'), 0x14, 0xf8, 0xc0, 0x03, 0xf1, 0xe0, 0xfc, 0xd0, W('tables'), 0x70, 0x0c, 0xfc, 0x81, W('table'), 0xf8, 0x00, 0x04, 0x9f, 0x00, 0x42, 0x04,
  CALL('driver'), CALL('ring')];
const ENC_SLOTS = [0x17, 0x8c, 0xf8, 0xc0, 0x04, 0xf1, 0xe2, 0xfc, 0xd2, W('slots'), 0x90, 0x08, 0xf1, 0x78, 0x00, 0xf8, 0x70, 0x02, 0xf0, 0x70, 0xf8, 0x12, 0x0c, 0x62, 0xf8, 0x52, 0x04,
  0xfc, 0xa0, W('table'), 0x8c, 0xf8, 0xc0, 0x03, 0xf1, 0x60, 0xf8, 0x48, 0x04, 0xfc, 0xdc, W('callback'), 0x88, CALL('attach'), 0x5c, 0x04, 0x88, 0xf9, 0x17, 0x0c, 0xf1, 0x6c,
  CALL('configure'), 0x88, CALL('enable'), 0x88, CALL('read'), 0xf8, 0x72, 0x06, 0xf1, 0xdf, 0x4c, 0x17, 0xf1, 0xef, 0xbf, B('count'), 0xc0, null];
const ENC_READ = [0x81, 0x1c, 0xa0, 0x02, 0xc2, null, 0x1d, 0x55, 0xfc, 0xdc, W('low'), 0xf3, 0x04, 0xca, null, 0x28, 0xfe, 0x1c, 0x54, 0xfc, 0xdc, W('high'), 0xf3, 0x00];
const ENC_HEADS = [[ENC_RECORDS, false], [ENC_SELECT, true]], ENC_HEAD_SPAN = 0x28;
export function encoderInit(img) {
  const rule = 'encoderInit', D = (o) => h8(0x50000000 + o), drivers = [];
  for (let o = img.indexOf(0x82); o >= 0; o = img.indexOf(0x82, o + 1)) {            // the store of the in-use byte, `movbu d0,(abs32)`
    const open = img[o - 1] === 0xfc ? formAt(img, o - 2, ENC_DRIVER) : null;
    if (!open) continue;
    const p = open.end, wide = img[p] === 0x2c, tail = wide || img[p] === 0x80 ? formAt(img, p + (wide ? 3 : 2), ENC_ATTACH) : null;
    if (tail) drivers.push({ at: o - 2, ...open.at, ...tail.at, irq: wide ? img[p + 1] | img[p + 2] << 8 : img[p + 1] });
  }
  if (!drivers.length) return { refused: 'the image has no encoder driver init' };
  if (drivers.length > 1) throw new Error(`${rule}: encoder driver inits at ${drivers.map((d) => D(d.at)).join(', ')}, want one`);
  const [d] = drivers, callers = callsTo(img, d.at);
  if (callers.length !== 1) return { refused: `the encoder driver init ${D(d.at)} has ${callers.length} callers, not one` };
  const heads = [];
  for (const [head, selects] of ENC_HEADS) {
    for (let p = callers[0] - ENC_HEAD_SPAN; p < callers[0]; p++) {
      const h = formAt(img, p, head);
      if (h && h.at.driver === d.at) heads.push({ p, selects, ...h });
    }
  }
  const h = heads.length === 1 ? heads[0] : null, loop = h && formAt(img, h.end, ENC_SLOTS);
  if (!loop || (h.selects && h.at.table !== loop.at.table)) return { refused: `the encoder init that calls the driver init ${D(d.at)} at ${D(callers[0])} is of another form` };
  const steps = callsTo(img, h.p), start = steps.length === 1 ? callAt(img, steps[0] - 5) : null;
  if (start?.len !== 5 || !isRet(img, steps[0] + 5)) return { refused: `the encoder init ${D(h.p)} is not called once, by the boot's step after UI_IN's start stage (${steps.map(D).join(', ')})` };
  const read = formAt(img, loop.at.read, ENC_READ), base = read && read.at.low - 0x38;
  if (!read || read.at.high !== base + 0xb8) return { refused: `the encoder's position read ${D(loop.at.read)} is of another form` };
  return { step: 0x50000000 + steps[0] - 5, start: 0x50000000 + start.to, init: 0x50000000 + h.p, selects: h.selects, count: loop.at.count, slots: loop.at.slots, table: loop.at.table,
    callback: loop.at.callback, driver: 0x50000000 + d.at, in_use: d.in_use, callbacks: d.callbacks, base, irq: d.irq, level: d.level, isr: d.isr, register: 0x50000000 + d.register };
}

// The joystick init of a build whose multi-selectors hang on the sub-CPU (src/lab/play.mjs H-JSINIT; docs/hle-gaps/4.7.md
// 4.7.49), from UI_IN's code entry (E143's 0x5014c12e by the port). The entry's first `call d16` after its last `cmp
// imm16,d1; beq / bne` is the joystick decoder (E134 0x5010968f, E139 0x50110473), the decoder's first the code
// lookup (E134 0x50109a29, E139 0x50110814), which walks N 12-byte entries {u32 press code, u32 direction code, u32}
// through a pointer word. The one init of JS_INIT_FORM that stores the word (E134 0x5010947e, E139 0x5011029c, D) takes the
// table by the core id from 8 pointers and sends the sub-CPU a read command (0xa1) for N bytes, one a selector; the
// function after it, JS_START_FORM (E134 0x501094e6, E139 0x50110304, D), waits for the reply and turns each byte into the
// selector's state. Returns {word, init, start, command, reply, state, codes: [[press, direction], ...]} (init and start
// in disassembly notation), or null where the entry has no decoder or its lookup reads a table at a fixed address
// (E143, E146: `add imm32,a0`). Throws where a word is read and the init or the start is not of these forms.
const JS_LOOKUP_COUNT = 0x24, JS_VARIANTS = 8, JS_ENTRY = 12;
const JS_CALL = [0xdd, null, null, null, null, null, null], JS_ABS = [null, null, null, null];
const jsInitForm = (word) => [...JS_CALL, 0x14, 0x54, 0xfc, 0xdc, ...JS_ABS, 0xf3, 0x10, 0xfc, 0xdc, ...JS_ABS, 0xfc, 0x85, ...le32(word),
  0x00, 0x85, 0x0a, ...JS_CALL, 0x3c, 0x50, 0x00, 0xfc, 0x82, ...JS_ABS, 0xfc, 0x82, ...JS_ABS, 0xfc, 0x82, ...JS_ABS, 0x2c, null, 0x00, 0xf8, 0x92, 0x04,
  0x00, 0x42, 0x08, 0x42, 0x0c, 0x80, null, 0x42, 0x10, 0xfc, 0xcc, ...JS_ABS, 0x42, 0x14, 0xfc, 0xcc, ...JS_ABS, 0x42, 0x18, 0x00, 0x42, 0x1c, ...JS_CALL,
  0xdf, 0x00, 0x20];
const jsStartForm = (reply) => [0x00, 0xfc, 0x82, ...JS_ABS, 0x80, 0xff, 0x42, 0x04, 0xfc, 0xac, ...JS_ABS, 0x3c, 0x18, 0x20, 0x08, 0x85, 0x01, 0x95, 0x01,
  ...JS_CALL, 0xfc, 0xdc, ...JS_ABS, ...JS_CALL, 0x08, 0x0c, 0xfc, 0xdd, ...JS_ABS, 0xdb, 0x16, 0xf1, 0xe8, 0xfc, 0xd0, ...le32(reply)];
export function joystickInit(img, entry) {
  const rule = 'joystickInit', call16 = (from, span) => { for (let o = from; o < from + span; o++) if (img[o] === 0xcd) return callAt(img, o).to; return null; };
  const e = entry - 0x50000000;
  let tail = null;
  for (let o = e; o < e + 0x30; o++) if (img[o] === 0xfa && img[o + 1] === 0xc9 && [0xc8, 0xc9].includes(img[o + 4])) tail = o + 6;
  const decoder = tail === null ? null : call16(tail, 0x10), lookup = decoder === null ? null : call16(decoder, 0x20);
  if (lookup === null) return null;
  let word = null;
  for (let o = lookup; o < lookup + 0x12 && word === null; o++) if (img[o] === 0xfc && img[o + 1] === 0xa0) word = u32(img, o + 2);
  if (word === null) return null;
  if (img[lookup + JS_LOOKUP_COUNT] !== 0xa5) throw new Error(`${rule}: the lookup ${h8(0x50000000 + lookup)} of ${h8(word)} does not end in \`cmp N,d1\``);
  const n = img[lookup + JS_LOOKUP_COUNT + 1], form = jsInitForm(word), o = oneAt(img, form, rule, `inits of the joystick table word ${h8(word)}`);
  if (o === null) throw new Error(`${rule}: no init stores the joystick table word ${h8(word)}`);
  const cmd = form.indexOf(0x2c), len = form.indexOf(0x80, cmd), command = img[o + cmd + 1], reply = u32(img, o + len + 6), start = o + form.length;
  if (img[o + len + 1] !== n) throw new Error(`${rule}: the init ${h8(0x50000000 + o)} asks for ${img[o + len + 1]} bytes, its table has ${n} entries`);
  const sf = jsStartForm(reply);
  if (!bytesAt(img, start, sf)) throw new Error(`${rule}: the function ${h8(0x50000000 + start)} after the init is not the start stage that reads ${h8(reply)}`);
  const { base } = imageBase(img), sel = u32(img, o + 11) - base, tables = [...Array(JS_VARIANTS).keys()].map((k) => u32(img, sel + 4 * k));
  if (new Set(tables).size !== 1 || tables[0] < base || tables[0] - base + JS_ENTRY * n > img.length) throw new Error(`${rule}: the joystick tables ${tables.map(h8).join(', ')} are not one table in the image`);
  const at = tables[0] - base;
  return { word, init: 0x50000000 + o, start: 0x50000000 + start, command, reply, state: u32(img, start + sf.length - 14),
    codes: [...Array(n).keys()].map((k) => [u32(img, at + JS_ENTRY * k), u32(img, at + JS_ENTRY * k + 4)]) };
}

// The touch panel's I2C write and read on a build whose driver traces them (fact 'touch', and through bin/port.mjs
// the places of E143's TP_I2C_WRITE 0x501e4dfd and TP_I2C_READ 0x501e4f2a, src/lab/display.mjs, which trace nothing):
// a function that logs "[TP_I2C] write start" / "[TP_I2C] read start" as its first call, `mov <name>,a0; call` a few
// instructions after its entry, which follows a ret or retf (E134 0x5021842d, the trace at 0x5021843d, and 0x5017ca2a,
// at 0x5017ca38, D). The entry is the instruction after the last return within TOUCH_WALK bytes before the trace, from
// which the instructions run to it with no call between. E134 holds both names and both functions; E125, E129, E130,
// E132, E133 and E137 hold the names too, the other 11 bodies neither (X, a string count over each expanded image);
// E137 logs "write start" inside a loop of a larger function, not as its first call (0x50177445, D), and its write is
// not read. Returns {i2c_write, i2c_read} with the functions found (disassembly notation), or undefined for none;
// throws for a name found twice or traced twice.
const TOUCH_TRACE = { i2c_write: '[TP_I2C] write start', i2c_read: '[TP_I2C] read start' };
export function touchI2c(img) {
  const { base } = imageBase(img), out = {};
  for (const [k, name] of Object.entries(TOUCH_TRACE)) {
    const at = findString(img, name, { nul: true });
    if (!at.length) continue;
    const sites = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xdc && callAt(img, o + 6));   // mov <name>,a0; call
    if (at.length > 1 || sites.length > 1) throw new Error(`touchI2c: "${name}" ${at.length} times, traced ${sites.length} times, want one each`);
    if (!sites.length) continue;
    const o = sites[0];
    for (let e = o - 1; e >= o - TOUCH_WALK; e--) {
      if (!isRet(img, e - 3)) continue;
      let p = e;
      while (p < o && !callAt(img, p)) p += insnLength(img[p], img[p + 1]);
      if (p === o) { out[k] = 0x50000000 + e; break; }
    }
  }
  return Object.keys(out).length ? out : undefined;
}

// The touch panel's open (fact 'touch_api.open', and through bin/port.mjs the place of E143's TP_OPEN 0x501e40da,
// src/lab/play.mjs H-TPSTART) on a build that traces it: the function that loads its trace's name, "[TP]open" or
// "[TP]OPEN \n", before its first call, from a called entry within TOUCH_WALK bytes before the load (E143 0x501e40da:
// `mov 4,d0; mov d0,d1; mov a1,a3; mov <name>,a1; mov a0,a2; mov <format>,a0; call`, D; E125 0x5018504a: `mov 3,d0;
// mov a1,a3; mov a0,a2; mov <name>,a0; call`, D; then both store the callback a0 when the driver's open flag is clear).
// "[TP]open" is held by the E143 family, "[TP]OPEN \n" by E125, E134, E137, E133, E130, E129 and E132, once each, and
// neither by E144, E139, E142, E140, E145 and the E118 family (X, a string count over each expanded image); E129 and
// E132 load theirs nowhere (X, a scan for its address); on E146, E147, E125, E134 and E137 the open found is where
// their cross-build maps place E143's, and E133's and E130's maps place none (X). On a build that holds neither name
// the open is read by its form (touchOpenForm below). Returns the entry (disassembly notation), or undefined where a
// name is held but not loaded or neither name nor the form is held; throws for a name held twice or loaded at other
// than one such opening.
const TP_OPEN_TRACES = ['[TP]open', '[TP]OPEN \n'];
export function touchOpen(img) {
  const { base } = imageBase(img), at = TP_OPEN_TRACES.flatMap((name) => findString(img, name, { nul: true }));
  if (!at.length) return touchOpenForm(img);
  const loads = at.length === 1 ? loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xdc || img[o + 1] === 0xdd) : [];
  if (at.length === 1 && !loads.length) return undefined;
  // the called offset within TOUCH_WALK bytes before the load whose instructions run to it with no call or return
  const opening = (o) => {
    const called = new Set(callsWhere(img, (t) => t <= o && t > o - TOUCH_WALK).map((c) => c.to));
    return [...called].sort((x, y) => x - y).find((e) => {
      let p = e;
      while (p < o && !callAt(img, p) && !isRet(img, p)) p += insnLength(img[p], img[p + 1]);
      return p === o;
    }) ?? null;
  };
  const entries = loads.map(opening);
  if (at.length !== 1 || entries.length !== 1 || entries[0] === null) throw new Error(`touchOpen: the open's trace name held ${at.length} times, loaded ${loads.length} times, ${entries.filter((e) => e !== null).length} at a function's opening, want one each`);
  return 0x50000000 + entries[0];
}
// The open without a trace, by its form (E144 0x5018a04b, E122 0x5030bb4c, D): `movbu (F),d1; clr d0; cmp d0,d1;
// bne; cmp 0,a0; beq; mov a0,(C)`, then three stores (a1 and two cleared words) and, TP_OPEN_SET bytes in, `movbu
// d1,(F)` with d1 1: where the open byte F is clear and the callback a0 is not null it keeps the callback in C, a1 and
// sets F, else it returns 2 (the traced opens' body after their trace, D). One called function of the form on E148,
// E144, E139, E142 and E140, where the cross-build maps place E143's open at it (X), and on E118 (0x502e3efc, F
// 0x6187b778), E120 (0x502d9242, F 0x618795f0) and E122 (F 0x6189f36c), which the maps leave unplaced; none on the
// traced bodies, E145, E129 and E132 (X, a byte scan of each expanded image). On E122 the HFW's touch init passes its
// callback through the API wrapper 0x502f4a80 (API 0xd001c, E143's 0x50425240 and 0x50425ec7 in one), which calls it
// (0x502f4ad2, D). Returns the entry, or undefined for none; throws for two.
const TP_OPEN_FORM = [0xfc, 0xa9, null, null, null, null, 0x00, 0xa1, 0xc9, 0x2b, 0xb0, 0x00, 0xc8, 0x25, 0xfc, 0x80];
const TP_OPEN_SET = 0x29;
function touchOpenForm(img) {
  const found = [];
  for (let o = img.indexOf(0xfc); o >= 0 && o + TP_OPEN_SET + 6 <= img.length; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, TP_OPEN_FORM) || !bytesAt(img, o + TP_OPEN_SET, [0xfc, 0x86])) continue;
    if (u32(img, o + TP_OPEN_SET + 2) === u32(img, o + 2) && callsTo(img, o).length) found.push(o);
  }
  if (found.length > 1) throw new Error(`touchOpenForm: ${found.length} touch opens of the form (${found.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return found.length ? 0x50000000 + found[0] : undefined;
}

// The touch driver's register list written over its I2C transport outside the touch I2C write (fact 'touch_regs',
// src/lab/display.mjs S-TPREGLIST), read at the port's places of E143's touch I2C write and read (TOUCH_E143): the
// write's transport opens with `movhu (S),d0`, a semaphore wait and a call of the transport's open H (E118's write
// 0x502e488e: S 0x60040e40, H 0x502e4d50; E120 0x502d9ca6 and E122 0x5030c5a9 alike, D). A function besides the
// read and the write that calls H after `movhu (S),d0` and one other call is such a list: E118's 0x502e4eee, the
// power-up command list's op 9 (0x502e4065, which both of the list's paths run, D), sends {slave, reg, b0, b1} for
// each of count 2-byte entries {b0, b1} of a table T (`mov d2,a0; add T,a0`, `mov <slave>,d0; movbu d0,(4,sp); mov
// <reg>,d0; movbu d0,(5,sp)`, `cmp <count>,d3; blt`: slave 0x48, register 0x1c<b0> given b1, ten entries from
// 0x615de290) through the transport's own calls and completion waits (0x50068418, 0x50068506, 0x5006851a, the flag
// 0x60040fe2, D), the register writes the driver's 0x502e471a makes one at a time through the write (D). H's other
// callers are the read and the write on E118, E120 and E122 (X: their call sites), so the rule reads none on E120
// and E122; the E144 family's write has no such opening. fn is the semaphore load, which src/lab/display.mjs hooks as
// the function: it must be a called function's opening (E118's 0x502e4eee, called at 0x502e4065, D). Returns {fn,
// table, count, slave, reg}, or undefined; throws for two, or for a caller of H whose function does not have the
// list's form or does not open with the load.
const TP_REGS_SPAN = 0x80;
function touchRegList(img, write, read) {
  const w = write - 0x50000000, inFn = (p, f) => p >= f - 0x50000000 && p < f - 0x50000000 + TOUCH_ARGS_SPAN;
  let sem = null, calls = [];
  for (let p = w; p < w + TOUCH_WALK * 2 && calls.length < 2 && !isRet(img, p);) {
    const c = callAt(img, p);
    if (c && sem !== null) calls.push(c.to);
    else if (!c && sem === null && bytesAt(img, p, [0xfc, 0xac])) sem = u32(img, p + 2);
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  if (sem === null || calls.length < 2) return undefined;
  const found = [];
  for (const at of callsTo(img, calls[1])) {
    if (inFn(at, write) || inFn(at, read)) continue;
    let f = -1;
    for (let p = at - 1; p >= at - TOUCH_WALK && f < 0; p--) if (bytesAt(img, p, [0xfc, 0xac]) && u32(img, p + 2) === sem) f = p;
    let table = null, slave = null, reg = null, count = null;
    for (let p = at; f >= 0 && p < at + TP_REGS_SPAN && !isRet(img, p);) {
      if (bytesAt(img, p, [0xfc, 0xd0])) table = u32(img, p + 2);
      else if (img[p] === 0x80 && bytesAt(img, p + 2, [0xf8, 0x92, 0x04])) slave = img[p + 1];
      else if (img[p] === 0x80 && bytesAt(img, p + 2, [0xf8, 0x92, 0x05])) reg = img[p + 1];
      else if (img[p] === 0xaf && img[p + 2] === 0xc0) count = img[p + 1];
      p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
    }
    if (f < 0 || [table, slave, reg, count].includes(null)) throw new Error(`touchRegList: ${h8(0x50000000 + at)} opens the touch transport ${h8(0x50000000 + calls[1])} outside the touch I2C read and write without the register list's form`);
    if (!callsTo(img, f).length) throw new Error(`touchRegList: the register list's semaphore load ${h8(0x50000000 + f)} before ${h8(0x50000000 + at)} is no called function's opening`);
    found.push({ fn: 0x50000000 + f, table, count, slave, reg });
  }
  if (found.length > 1) throw new Error(`touchRegList: ${found.length} register lists (${found.map((x) => h8(x.fn)).join(', ')}), want one`);
  return found[0];
}

// The word the touch panel's gesture mask is kept in (fact 'touch_mask.word', and through bin/port.mjs the place of
// E143's TP_MASK_WORD 0x62a3ebc0, src/lab/play.mjs, which reads the mask H-TPSTART sets), read at the port's place of
// E143's mask set TP_MASK_E143 0x501e41d1: its `mov (Am),d0; mov d0,(W)`, the first `mov d0,(abs32)` before its return
// (E143 0x501e41f1 `mov (a2),d0; mov d0,(0x62a3ebc0)`; E122 0x5030bd11 `mov (a0),d0; mov d0,(0x6189f370)`, D). On the
// 16 bodies with a touch panel W is the word after the open's byte (E143 0x62a3ebbc, E122 0x6189f36c, X); the maps
// placed E143's word elsewhere on E130 (0x6264b0d6, W 0x6264b22c), E133, E118, E120 and E122 (X). Returns W; throws
// where no such store comes before a return within TP_MASK_SPAN bytes.
const TP_MASK_SPAN = 0x40;
function touchMask(img, fn) {
  for (let p = fn - 0x50000000, end = p + TP_MASK_SPAN; p < end && !isRet(img, p);) {
    if (bytesAt(img, p, [0xfc, 0x81]) && (img[p - 1] & 0xfc) === 0x70) return u32(img, p + 2);
    p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]);
  }
  throw new Error(`touchMask: the mask set ${h8(fn)} stores no mov (Am),d0 to a word within ${TP_MASK_SPAN} bytes before a return`);
}

// The touch controller's wake and the sleeps after it (src/lab/play.mjs chain_sleeps, H-CHAINREST; docs/hle-gaps/4.4.md
// 4.4.4, 4.4.5), read at the places of E143's touch I2C write (TOUCH_E143.i2c_write) and OlyTaSS (OLYTASS_E143
// 0x5002c6e5) given as `write` and `sleep`: the call of the write that sets the power mode register 0xa5 of slave 0x70
// to 0, `clr d0; movbu d0,(8,sp); mov 1,d0; mov d0,(4,sp); mov 112,d0; mov 165,d1; mov sp,a0; add 8,a0; mov <name>,a1;
// call write` (E143 0x501e446f, E146 0x501eaaaa, E147 0x501f267d, D), and each `mov N,d0; call sleep` from that call to
// the function's return: E143's wake 0x501e4459 returns after its power state call (0x501e448b), E146's 0x501eaa94 and
// E147's 0x501f2667 call OlyTaSS(1) there (0x501eaacd, 0x501f26a0, D), the sleeps H-CHAINREST runs lab time through
// (src/fw/models.mjs set them by hand until 2026-12-13). The driver's power function calls the wake at the end of the
// panel's open, its close and each set of the gesture mask (4.4.4), which the GUI task and the application's event
// tasks call. One such call on the E143 family, none on the other 16 bodies, which hold no `mov 112,d0; mov 165,d1` at
// all (X, a scan of each expanded image): the E144 and E118 families' controller is slave 0x48, and the sleeps after
// its writes (E144's 35 ms at 0x5018b392 and 100 ms polls at 0x5018b3d9) are the driver's power-up under 0x50189dc3,
// which the boot calls (0x500251a8, D), not the open's or the mask set's (X: a walk from the port's places of E143's
// open and mask set through their branches and five calls deep meets no OlyTaSS and no kernel wait on any of the 16;
// E145, E129 and E132, with no touch driver (touchDriver), place no open). Returns {wake: the function's entry (the
// instruction after the last return before the form from which the instructions run to it), sleeps: [N, ...] in
// order}, or undefined where no call of the form is held; throws for two such calls, a call of sleep there without
// `mov N,d0` before it, or no return within WAKE_SPAN bytes after the write.
const WAKE_FORM = [0x00, 0xf8, 0x92, 0x08, 0x80, 0x01, 0x42, 0x04, 0x80, 0x70, 0x2d, 0xa5, 0x00, 0x3c, 0x20, 0x08, 0xfc, 0xdd, null, null, null, null];
const WAKE_ANCHOR = 11, WAKE_HEAD = 0x40, WAKE_SPAN = 0x40;
export function touchWake(img, write, sleep) {
  const w = write - 0x50000000, z = sleep - 0x50000000, found = [];
  for (let o = img.indexOf(0xa5); o >= 0; o = img.indexOf(0xa5, o + 1)) {
    const f = o - WAKE_ANCHOR;
    if (bytesAt(img, f, WAKE_FORM) && callAt(img, f + WAKE_FORM.length)?.to === w) found.push(f);
  }
  if (found.length > 1) throw new Error(`touchWake: ${found.length} writes of the power mode register 0 (${found.map((f) => h8(0x50000000 + f)).join(', ')}), want one`);
  if (!found.length) return undefined;
  const f = found[0], sleeps = [];
  let p = f + WAKE_FORM.length;
  for (const end = p + WAKE_SPAN; !isRet(img, p); ) {
    if (p >= end) throw new Error(`touchWake: no return within ${WAKE_SPAN} bytes after the wake's write ${h8(0x50000000 + f + WAKE_FORM.length)}`);
    const c = callAt(img, p);
    if (c?.to === z) {
      if (img[p - 2] !== 0x80) throw new Error(`touchWake: the sleep at ${h8(0x50000000 + p)} after the wake's write takes no mov N,d0 before it`);
      sleeps.push(img[p - 1]);
    }
    p += c?.len ?? insnLength(img[p], img[p + 1]);
  }
  let wake = null;
  for (let e = f; e > f - WAKE_HEAD && wake === null; e--) if (isRet(img, e - 3) && runsTo(img, e, f)) wake = 0x50000000 + e;
  if (wake === null) throw new Error(`touchWake: no return within ${WAKE_HEAD} bytes before the wake's write ${h8(0x50000000 + f)} from which the instructions run to it`);
  return { wake, sleeps };
}

// The ListMenu viewers' records (src/lab/nav.mjs menuRecord, bin/nav.mjs's menu fields; docs/model-survey.md finding
// 163), read at the place of E143's variable setter (0x51090ea1, given as `setter`): a ListMenu viewer writes its
// record, its scroll state and its label record through three calls of the setter in a row: `mov d3,a0; mov (a0),d2;
// mov <id>,d0; mov <offset>,a0; add a3,a0; exth d2; mov d2,a1; mov <size>,d1; call setter`, the same for the scroll
// state with an `add <n>,a3` before its size, then `mov d3,a0; mov (a0),d2; mov a3,a0; exth d2; mov d2,a1; mov
// <id>,d0; mov <n>,d1; call setter` for the label record (D). Two such viewers on each of the E143 family and E148,
// none on the 15 others (X, a scan of each expanded image; their menu is the Menu_Viewer, fact gui_states.menu
// 0x1102): E143 0x511bc4b3 184 (1708 bytes) and 0x511be1bc 226 (2428), both at offset 4476 with scroll state 181 and
// label record 277 (108 bytes); E146 185 / 227, E148 192 / 234, same sizes, label 278 / 285 of 108; E147 190 (1932)
// and 232 (2684) at offset 5084, label 283 of 124. The Setup menu's open and DOWN set the second (226, 227, 234, 232;
// X, bin/nav.mjs on each). Returns [{site (the record's call, disassembly notation), id, offset, size, label: {id,
// size}}] in address order, empty where none is held
const MENU_RECORD_HEAD = [0xf1, 0xec, 0x78, 0x2c, null, null, 0x24, null, null, 0xf1, 0x7c, 0x1a, 0xf1, 0xe9, 0x2d, null, null];
const MENU_LABEL_HEAD = [0xf1, 0xec, 0x78, 0x9c, 0x1a, 0xf1, 0xe9, 0x2c, null, null, 0x85, null];
export function menuRecords(img, setter) {
  const z = setter - 0x50000000, found = [];
  const imm16 = (o) => img[o] | img[o + 1] << 8;
  for (let o = img.indexOf(0x2d); o >= 0; o = img.indexOf(0x2d, o + 1)) {
    const f = o - 14;
    if (!bytesAt(img, f, MENU_RECORD_HEAD) || callAt(img, o + 3)?.to !== z) continue;
    const scroll = f + 17 + callAt(img, o + 3).len, sc = scroll + 3 + 3 + 3 + 2 + 1 + 2 + 4;   // the scroll state's head, its add a3 then mov size,d1
    if (!bytesAt(img, scroll, [0xf1, 0xec, 0x78, 0x2c]) || img[sc] !== 0x2d || callAt(img, sc + 3)?.to !== z) continue;
    const label = sc + 3 + callAt(img, sc + 3).len;
    if (!bytesAt(img, label, MENU_LABEL_HEAD) || callAt(img, label + MENU_LABEL_HEAD.length)?.to !== z) continue;
    found.push({ site: 0x50000000 + o + 3, id: imm16(f + 4), offset: imm16(f + 7), size: imm16(f + 15),
      label: { id: imm16(label + 8), size: img[label + 11] } });
  }
  return found;
}

// The Menu_Viewer's info record (src/lab/nav.mjs menuRecord and decode_viewer, bin/nav.mjs's menu fields on the 15
// bodies whose menu is the Menu_Viewer, fact gui_states.menu 0x1102; docs/model-survey.md finding 164), read from three
// places of the viewer's code (D, E144 and E122 the references; the traces name it, E144 0x61271ed2.. "Menu_Viewer::"):
// - the row part, which clears the rows' cursor arrays and their label and value records at its start: `mov a0,d0;
//   add <rec>,d0; mov d0,(n,sp); add <r1>,d0; ...; mov 14,d1; call; mov (n,sp),d0; mov 14,d1; add <r2>,d0; ...;
//   call; mov (n,sp),d0; mov 518,d1; add <labels>,d0; ...; call; mov (n,sp),d0; mov 518,d1; add <values>,d0` (E144
//   0x50e6a03c: rec 5752, r1 94, r2 108, labels 122, values 640; E122 0x50c821ea: 4992, 66, 80, 94, 612). Its loop
//   over the seven rows writes, at the row whose item is the cursor's, the cursor's style to r1 on layer 1 and to r2
//   on layer 2 (u16 each; the other rows and every row on layer 0, the tab column's, get 0: E144
//   0x50e6a2be..0x50e6a2f3, E122 0x50c82489..0x50c824b8, D); the label and value records are seven of 518 / 7 = 74
//   bytes;
// - the setter's call for the record, `mov (a0),d2; add <rec>,a2; mov a2,a0; exth d2; mov d2,a1` (E144, E139, E134)
//   or `mov (a0),d2; add <rec>,a3; exth d2; mov d2,a1; mov a3,a0` (the others), then `mov <id>,d0; mov <size>,d1;
//   call setter`, with the row part's rec, within SET_SPAN bytes before the row part (the viewer's update: E144
//   0x50e69b65, 0x4d7 bytes before, 49 of 4484 bytes; E122 0x50c81dba, 0x430 before, 49 of 3742; E142 and E140 47 of
//   4304). The 12 others hold a second call of the form with the same offset, another viewer's (E122 0x50c6adb9: 56
//   of 3182, 0x17431 bytes before; E137 56 of 3202), which the open does not make (X, a probe of the setter on each);
// - the tab part, in one of two forms. Tab flags (E144, E139, E134): `mov <tabs>,a0; add a1,a0; mov 1,d0; movhu
//   d0,(d3,a0)` within TAB_SPAN bytes after an `add <rec>,dn`: the u16 array whose entry for the current tab is 1 on
//   every layer, 0 for the others (E144 0x50e69fb8..0x50e6a00c, D). Tab icons (the other 12): the part's start clears
//   a pair of u16 arrays per tab count, `add <rec>,dn; ...; mov <flags>,a0; add dn,a0; setlb; ...; cmp N,dn; llt`
//   with a2 at rec + <icons> (the last `mov imm8,a2` before; E122 and E137: flags 6, 14, 24 and icons 36, 44, 54 for
//   four, five and six tabs), then one branch per count loops over the tab table, entries of 8 (`asl 3`, E122) or 10
//   bytes (`mul 10`, E137) at `add <table>,an` (N entries, the loop's `cmp N,dn; lcs`) of {id, icons...}. On layer 0
//   E122's write the layer-0 icon and the flag 1 for the current tab, 0 for the others; on the other layers the
//   current tab's icon of one column and the others' of another, and no flag (E122 0x50c8204c..0x50c820a4, D); E137's
//   six-tab branch writes no flag on any layer and the current tab's icon from a column of its own on each
//   (0x50d70c06..0x50d70c53, D). Returns {site (the setter's call, disassembly notation), id, offset (rec), size,
//   rows: {r1, r2}, labels, values, stride, tab: {kind: 'flags', at} | {kind: 'icons', branches: [{flags, icons, n}],
//   table: [[icon, ...] per entry]}, sub: {at, n, scroll}}, or undefined where no row part is held (the ListMenu
//   bodies); throws for two row parts, a setter call or tab part not found once, a clear loop without its count or icon
//   array, other than one tab table read, a table whose icons are not distinct, or a sub-tab part or scroll
//   words not found once;
// - the Custom Menu's sub-tab part (docs/model-survey.md finding 167), whose start clears the sub-tabs' u16 array: `mov
//   <2n>,d1; add <rec>,d0; mov d0,(m,sp); add <at>,d0; mov d0,(k,sp); mov d0,a0; clr d0; call` (one on each of the 15;
//   E144 0x50e6a3e0: 3230, eight; E137 0x50d71145 and the eight others of its form: 3202, eight; E122 0x50c8258a, E118,
//   E120: 3202, seven, D), and the scroll bar's words, written together where the list of layer 1 is longer than seven,
//   else 0: `mov 1,d1; add <rec>,a2; movhu d1,(a2); movhu d0,(<scroll>,a2); movhu d2,(<parts>,a2)`: d0 layer 1's cursor
//   / 7, d2 the list's length / 7 rounded up (E144 0x50e69e2c..0x50e69e7c, E122 0x50c81f5f: 4 and 2, D)
const VIEWER_ROWS = [0xf1, 0xd0, 0xfa, 0xc0, null, null, 0x42, null, 0x28, null, 0x42, null, 0xf1, 0xe0, 0x00, 0x85, 0x0e];
const VIEWER_ROWS_R2 = [0x58, null, 0x85, 0x0e, 0x28, null, 0x42, null, 0xf1, 0xe0, 0x00];
const VIEWER_ROWS_REC = [0x58, null, 0x2d, 0x06, 0x02, 0x28, null];
const VIEWER_SETS = [[0x78, 0xfa, 0xd2, null, null, 0x98, 0x1a, 0xf1, 0xe9], [0x78, 0xfa, 0xd3, null, null, 0x1a, 0xf1, 0xe9, 0x9c]];
const VIEWER_TAB_FLAGS = [0x24, null, null, 0xf1, 0x74, 0x80, 0x01, 0xf4, 0xcc];
const SET_SPAN = 0x1000, TAB_SPAN = 0xc0, TAB_LOOP_SPAN = 0x80, TAB_CLEAR_SPAN = 0x30, TAB_PART_SPAN = 0x300, VIEWER_ROW_RECORDS = 7, VIEWER_RECORDS_SIZE = 518;
const VIEWER_SUB = [0x85, null, 0xfa, 0xc0, null, null, 0x42, null, 0xfa, 0xc0, null, null, 0x42, null, 0xf1, 0xe0, 0x00];
const VIEWER_SCROLL = [0x85, 0x01, 0xfa, 0xd2, null, null, 0xf0, 0x76, 0xf8, 0x72, null, 0xf8, 0x7a, null], VIEWER_SUB_SIZES = [14, 16];
export function menuViewerRecord(img, setter) {
  const imm16 = (o) => img[o] | img[o + 1] << 8, z = setter - 0x50000000, { base } = imageBase(img);
  const heads = [];
  for (let o = img.indexOf(0xf1); o >= 0; o = img.indexOf(0xf1, o + 1)) {
    if (!bytesAt(img, o, VIEWER_ROWS)) continue;
    const c1 = callAt(img, o + VIEWER_ROWS.length);
    if (!c1) continue;
    const p2 = o + VIEWER_ROWS.length + c1.len, c2 = callAt(img, p2 + VIEWER_ROWS_R2.length);
    if (!bytesAt(img, p2, VIEWER_ROWS_R2) || img[p2 + 1] !== img[o + 7] || !c2) continue;
    const p3 = p2 + VIEWER_ROWS_R2.length + c2.len;
    if (!bytesAt(img, p3, VIEWER_ROWS_REC) || img[p3 + 1] !== img[o + 7]) continue;
    const p4 = p3 + VIEWER_ROWS_REC.length + 12, c3 = callAt(img, p4 - 7);      // mov d0,(m,sp); mov d0,a0; clr d0; call
    if (c3?.len !== 7 || !bytesAt(img, p4, VIEWER_ROWS_REC.slice(0, 5)) || img[p4 + 1] !== img[o + 7]) continue;
    heads.push({ at: o, rec: imm16(o + 4), r1: img[o + 9], r2: img[p2 + 5], labels: img[p3 + 6], values: null, p4 });
  }
  if (heads.length > 1) throw new Error(`menuViewerRecord: ${heads.length} Menu_Viewer row parts (${heads.map((h) => h8(0x50000000 + h.at)).join(', ')}), want one`);
  if (!heads.length) return undefined;
  const h = heads[0], rec = h.rec;
  // the values' add: imm8 (28 nn) or imm16 (fa c0 nnnn)
  const v = h.p4 + 5;
  h.values = img[v] === 0x28 ? img[v + 1] : img[v] === 0xfa && img[v + 1] === 0xc0 ? imm16(v + 2) : null;
  if (h.values === null) throw new Error(`menuViewerRecord: the row part ${h8(0x50000000 + h.at)} adds no immediate for the value records at ${h8(0x50000000 + v)}`);
  const sets = [];
  for (let o = img.indexOf(0x78); o >= 0; o = img.indexOf(0x78, o + 1)) {
    if (!VIEWER_SETS.some((f) => bytesAt(img, o, f)) || imm16(o + 3) !== rec) continue;
    let p = o + 9, id;
    if (img[p] === 0x80) { id = img[p + 1]; p += 2; } else if (img[p] === 0x2c) { id = imm16(p + 1); p += 3; } else continue;
    if (img[p] !== 0x2d) continue;
    const size = imm16(p + 1), c = callAt(img, p + 3);
    if (c?.to === z && o < h.at && h.at - o <= SET_SPAN) sets.push({ site: 0x50000000 + p + 3, id, size });
  }
  if (sets.length !== 1) throw new Error(`menuViewerRecord: ${sets.length} setter calls for the record at ${rec} of the viewer (${sets.map((s) => `${h8(s.site)} ${s.id}/${s.size}`).join(', ')}), want one`);
  const adds = [];                                     // add rec,dn (fa c0..c3 rec)
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) if (img[o + 1] >= 0xc0 && img[o + 1] <= 0xc3 && imm16(o + 2) === rec) adds.push(o);
  const near = (o) => adds.some((a) => a < o && o - a <= TAB_SPAN);
  const flags = [];
  for (let o = img.indexOf(0x24); o >= 0; o = img.indexOf(0x24, o + 1)) if (bytesAt(img, o, VIEWER_TAB_FLAGS) && near(o)) flags.push(imm16(o + 1));
  let tab;
  if (flags.length) {
    if (new Set(flags).size !== 1) throw new Error(`menuViewerRecord: tab flag arrays at ${[...new Set(flags)].join(', ')}, want one`);
    tab = { kind: 'flags', at: flags[0] };
  } else {
    // the clear loops at the tab part's start: `add <rec>,dn; [mov <icons>,a2;] add dn,a2; mov <flags>,a0; add dn,a0;
    // setlb; ...; movhu dz,(d1,a0); movhu dz,(d1,a2); ...; cmp N,dn; llt`, <icons> the last `mov imm8,a2` before
    const branches = [];
    let first = null;
    for (const a of adds) {
      for (let p = a + 4; p < a + 4 + 8; p++) {
        if (img[p] !== 0x90 || img[p + 2] !== 0xf1 || (img[p + 3] & 0xf0) !== 0x60 || img[p + 4] !== 0xdb) continue;
        let n = null, icons = null;
        for (let q = p + 5; q < p + 5 + 0x14 && n === null; q++) if ((img[q] & 0xf0) === 0xa0 && (img[q] & 3) === (img[q] >> 2 & 3) && img[q + 2] === 0xd0) n = img[q + 1];
        for (let q = p - 2; q > p - TAB_CLEAR_SPAN && icons === null; q--) if (img[q] === 0x9a) icons = img[q + 1];
        if (n === null || icons === null) throw new Error(`menuViewerRecord: the tab clear loop ${h8(0x50000000 + p)} has no ${n === null ? 'count' : 'icon array'}`);
        branches.push({ flags: img[p + 1], icons, n });
        first ??= p;
      }
    }
    if (!branches.length) throw new Error(`menuViewerRecord: no tab part for the record at ${rec} of the viewer (neither tab flags nor tab clear loops)`);
    const tables = new Map();
    for (let p = first; p < first + TAB_PART_SPAN; p++) {
      const stride = img[p] === 0xf8 && (img[p + 1] & 0xfc) === 0xc0 && img[p + 2] === 0x03 ? 8 : img[p] === 0xf9 && (img[p + 1] & 0xfc) === 0x14 && img[p + 2] === 0x0a ? 10 : 0;
      if (!stride || img[p + 3] !== 0xf1 || (img[p + 4] & 0xf0) !== 0xe0 || img[p + 5] !== 0xfc || (img[p + 6] & 0xfc) !== 0xd0) continue;
      let count = null;
      for (let q = p + 11; q < p + 11 + TAB_LOOP_SPAN && count === null; q++) if ((img[q] & 0xf0) === 0xa0 && (img[q] & 3) === (img[q] >> 2 & 3) && img[q + 2] === 0xd4) count = img[q + 1];
      const at = u32(img, p + 7);
      tables.set(`${h8(at)} ${stride} ${count}`, { at, stride, count });
    }
    const table = tables.size === 1 ? [...tables.values()][0] : null;
    if (table === null || table.count === null) throw new Error(`menuViewerRecord: the tab part ${h8(0x50000000 + first)} reads ${tables.size} tab tables (${[...tables.keys()].join(', ')}), want one with its count`);
    const at = table.at - base, icons = [];
    for (let k = 0; k < table.count; k++) icons.push(Array.from({ length: table.stride / 2 - 1 }, (_, c) => imm16(at + table.stride * k + 2 + 2 * c)));
    const all = icons.flat();
    if (new Set(all).size !== all.length) throw new Error(`menuViewerRecord: the tab table ${h8(table.at)}'s icons ${JSON.stringify(icons)} are not distinct`);
    tab = { kind: 'icons', branches: branches.sort((x, y) => x.flags - y.flags), table: icons };
  }
  const subs = [], scrolls = [];
  for (let o = img.indexOf(0x85); o >= 0; o = img.indexOf(0x85, o + 1)) {
    if (imm16(o + 4) !== rec) continue;
    if (bytesAt(img, o, VIEWER_SUB) && VIEWER_SUB_SIZES.includes(img[o + 1]) && callAt(img, o + VIEWER_SUB.length)) subs.push({ at: imm16(o + 10), n: img[o + 1] / 2 });
    if (bytesAt(img, o, VIEWER_SCROLL)) scrolls.push(img[o + 10]);
  }
  if (subs.length !== 1 || scrolls.length !== 1) throw new Error(`menuViewerRecord: ${subs.length} sub-tab parts and ${scrolls.length} scroll word stores for the record at ${rec} of the viewer, want one of each`);
  return { ...sets[0], offset: rec, rows: { r1: h.r1, r2: h.r2 }, labels: h.labels, values: h.values,
    stride: VIEWER_RECORDS_SIZE / VIEWER_ROW_RECORDS, tab, sub: { ...subs[0], scroll: scrolls[0] } };
}

// The touch panel controller's interrupt wait (fact 'touch_int', src/lab/menu.mjs S-TPINTWAIT): the touch driver
// waits for the controller's INT, a GIO pin, with a function of its own that clears a word W when called with d0 1,
// then sleeps 2 ms at a time until `mov (W),d1; cmp 1,d1; beq` finds W 1 or d1 ms have passed on the us clock, and
// returns 1 on the timeout. Two forms of its opening (D):
// - `mov d1,d2; clr d1; mov d1,(4,sp); cmp 1,d0; bne; mov d1,(W)`: E120 0x502d9b0c (W 0x61879784, the poll
//   0x502d9b4c), E122 0x5030c426 (W 0x6189f508), E125 0x5022d4d4, E130 0x50207caf, E133 0x501f8a85; the pin's
//   callback, which the driver's set-up attaches to pin 30 (E120 0x502d99a2: the GIO class-0 set-up and attach
//   0x500647b6 / 0x500647ed, the callback 0x502da12c), stores 1 in W while the driver waits for the INT, and otherwise
//   sets bit 1 of the touch task's flag;
// - `mov d1,a3; mov d0,d2; clr d0; mov d0,(4,sp); mov <pin>,d0; call <enable>; cmp 1,d2; bne; clr d0; mov d0,(W)`,
//   which enables the pin's interrupt first: E144 0x5018a924 (pin 120, W 0x620c662c, the poll 0x5018a972), E148, E137,
//   E142 and E140 pin 120, E139 and E134 pin 88; the callback (E144 0x5018b191, attached to pin 120 by the driver's
//   init 0x5018a7e7 at 0x5018a809) stores 1 in W while the word after it (0x620c6630) is 0, the driver waiting, and
//   otherwise disables the pin and sets bit 1 of the touch task's flag.
// The device open's command list ends in such a wait, 150 ms (E120 0x502d0296, E122 0x50302930, which log "TP INT
// TIME OUT\n" on the timeout; E144 0x50181efb, E125 0x5022a568, E130 0x5020176c, E133 0x501f24be, E134 0x5021139c,
// which log a numbered error, E144 0x37005206 through 0x50041d51), and the touch task's power-up commands wait 40 or
// 100 ms (E144 0x5018a0ca, 0x5018a0fa, 0x5018a158, D). One function of either form with its poll within TP_INT_SPAN
// bytes on each of the 14 bodies named and on E129 and E132 (the first form; the TG-5s' driver has no panel to open,
// src/fw/facts.mjs touchDriver), none on the E143 family, E145 and E118 (X, a byte scan of each expanded image).
// E118's waits are inline, in the loops of its touch task's power-up command list (cmd 4, 0x502e3f5f: 6-byte entries
// from 0x603f1ca4, D): 2 ms sleeps until its INT word getter G, `mov (W),d0; retf`, returns 1 or the entry's ms have
// passed on the us clock, the timeout loading "TP INT TIME OUT\n" (op 5, the call of G at 0x502e3ffd, the load at
// 0x502e400c), and the same polls of G in its bootload and calibration entries (0x502e4028, 0x502e40b0; G 0x502e4764,
// W 0x6187b7e4; G's only callers, X); its pin's callback 0x502e4d0a, which the driver's set-up 0x502e4601 attaches
// to pin 30 at 0x502e462e, stores 1 in W while the word after it (0x6187b7e8) is 0, as E144's (D). The third form is that one: a call of such a getter followed by `cmp 1,d0` within TP_INT_SPAN bytes before a load of
// the trace (wait the call, poll G). Returns {wait, poll, word} (code in disassembly notation, W at run time), or
// undefined where no form is held; throws for two waits.
const TP_INT_SPAN = 0x60;
const TP_INT_OPENINGS = [
  [0x86, 0x04, 0x46, 0x04, 0xa0, 0x01, 0xc9, 0x08, 0xfc, 0x85],                         // ... mov d1,(W)
  [0xf1, 0xe7, 0x82, 0x00, 0x42, 0x04, 0x80, null, 0xdd, null, null, null, null, null, null, 0xaa, 0x01, 0xc9, 0x09, 0x00, 0xfc, 0x81],
];
const TP_INT_TRACE = 'TP INT TIME OUT\n', TP_INT_GETTER = [0xfc, 0xa4, null, null, null, null, 0xde, 0x00, 0x00];
export function touchIntWait(img) {
  const found = [], { base } = imageBase(img);
  for (const s of findString(img, TP_INT_TRACE, { nul: true })) {
    for (const l of loadsOf(img, base + s)) {
      for (let p = l - 1; p >= l - TP_INT_SPAN; p--) {
        const c = callAt(img, p);
        if (!c || p + c.len > l || !bytesAt(img, c.to, TP_INT_GETTER) || !bytesAt(img, p + c.len, [0xa0, 0x01])) continue;
        found.push({ wait: 0x50000000 + p, poll: 0x50000000 + c.to, word: u32(img, c.to + 2) });
        break;
      }
    }
  }
  for (const opening of TP_INT_OPENINGS) {
    for (let w = img.indexOf(opening[0]); w >= 0 && w + opening.length + 4 <= img.length; w = img.indexOf(opening[0], w + 1)) {
      if (!bytesAt(img, w, opening)) continue;
      const word = u32(img, w + opening.length);
      for (let p = w; p < w + TP_INT_SPAN; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
        if (img[p] === 0xfc && img[p + 1] === 0xa5 && u32(img, p + 2) === word && bytesAt(img, p + 6, [0xa5, 0x01, 0xc8])) {
          found.push({ wait: 0x50000000 + w, poll: 0x50000000 + p, word });
          break;
        }
      }
    }
  }
  if (found.length > 1) throw new Error(`touchIntWait: ${found.length} touch INT waits (${found.map((f) => h8(f.wait)).join(', ')}), want one`);
  return found[0];
}

// The touch panel controller's INT pin and its GIO interrupt record (board fact tp_int and fact 'touch_pin',
// src/lab/play.mjs A-TPINT; docs/hle-gaps/4.4.md 4.4.7) on the E144 and E118 families, from the touch driver's set-up
// (D, E144's 0x5018a7e7 and E122's 0x5030c2bc): `mov P,d0; mov 5,d1; call M` (the pin's mode at interrupt level 5), the
// handler record {type 1, 0, C, 0} on the stack with `mov C,d0`, and `mov P,d0; [mov a2,a0;] call R` (its
// registration), C the INT's callback, the function that stores 1 in touchIntWait's word W (`mov 1,d0; mov d0,(W)`).
// The GIO driver's class-0 mode (M itself, or the first entry of the class table M dispatches through, `lsr 24; and 15;
// mov T,a0; mov (Dn,a0),a0; calls (a0)`) maps the pin (its first call), takes its slot (the second) and attaches the
// record's IRQ and handler, with the records at `asl 5,d1; mov d1,a0; add Rec,a0` (32 bytes a slot) and the slot states
// at `udfu01 24,d0; add S,d0` (24 bytes a slot). The pin map in its two forms: E144's reads a variant byte and the
// table T + 8 x variant = {pairs, count} of {from, to} words (`movbu (V),d0` then `add T,a2`), read at variant 0 (the
// byte is BSS, 0 in the lab, as on E139, src/fw/models.mjs); E118's the halfword T + 8 x pin + 2 x core (`asl 3,d2; add
// T,d2`), read at core 0, the core the touch init runs on in the lab. The slot in its two forms: the byte table at `mov
// Tab,a0; movbu (d0,a0),d0` indexed by pin (E144, E122, E118), or the first of N records whose +0 byte is the pin
// (E120, `cmp N,d0; lcs`). The record: {pin, its pin word, IRQ, handler, status, enable, type-0 bit, type-1 bit} (as
// E139's pin 77's, src/fw/models.mjs); +0 must name the mapped pin. shared: another record of the table (as many as the
// slot reset clears) names its status word, a group's. The slot reset, the GIO init's end the lab runs as H-GIOSLOTS:
// `clr d0; clr d1; setlb; extbu d0; udfu01 24,d0; mov d0,a0; add S,a0; mov 255,d0; mov d0,(a0); clr d0; mov
// d0,(4..20,a0)` up to `cmp N,d1; llt` (E139's is 0x500022c3, the override src/fw/models.mjs gives it). preload: the
// reset head's preload rows (resetHead), which hold the data the run-time addresses above name outside the image
// (E144's pair table, E120's records). Returns {board: {pin, word, status, enable, bits, irq, shared}, callback,
// gio_slots} (code in disassembly notation), or undefined where no registration is found (the E143 family, whose driver
// arms pin 110 by another form, given by hand in src/fw/board.mjs; E145, E129, E132: no panel); throws where a step
// finds none or two.
export function touchIntPin(img, preload) {
  const wait = touchIntWait(img);
  if (!wait) return undefined;
  const { base } = imageBase(img), at = (v) => {
    for (const [file, len, dst] of preload) if (v >= dst && v < dst + len) return file + (v - dst);
    return v - base;
  };
  const word = (v) => u32(img, at(v)), byte = (v) => img[at(v)], what = (o) => h8(0x50000000 + o);
  const store1 = [0x80, 0x01, 0xfc, 0x81, ...le32(wait.word)], sites = [];
  for (let o = img.indexOf(0x85); o >= 0; o = img.indexOf(0x85, o + 1)) {
    const mode = img[o + 1] === 5 && img[o - 2] === 0x80 ? callAt(img, o + 2) : null;
    if (!mode) continue;
    const pin = img[o - 1];
    for (let q = o + 2 + mode.len; q < o + 0x40; q++) {
      if (img[q] !== 0xfc || img[q + 1] !== 0xcc) continue;
      const cb = u32(img, q + 2) - base;
      if (cb < 0 || cb >= img.length || !Array.from({ length: 0x60 }, (_, k) => cb + k).some((k) => bytesAt(img, k, store1))) continue;
      let reg = null;
      for (let r = q + 6; r < q + 0x20 && !reg; r++) {
        if (img[r] !== 0x80 || img[r + 1] !== pin) continue;
        reg = callAt(img, r + 2) ?? (img[r + 2] === 0x98 ? callAt(img, r + 3) : null);
      }
      if (reg) sites.push({ at: o - 2, pin, cb, mode: mode.to });
    }
  }
  if (!sites.length) return undefined;
  if (sites.length > 1) throw new Error(`touchIntPin: ${sites.length} registrations of a callback storing 1 in the INT word ${h8(wait.word)} (${sites.map((s) => what(s.at)).join(', ')}), want one`);
  const { pin, cb, mode } = sites[0];
  let c0 = mode;
  if (bytesAt(img, mode, [null, 0xf8, null, 0x18, 0xf8, null, 0x0f])) {
    let t = null;
    for (let k = mode; k < mode + 0x50 && t === null; k++) if (img[k] === 0xfc && (img[k + 1] & 0xfc) === 0xdc && img[k + 6] === 0xf3) t = u32(img, k + 2);
    if (t === null) throw new Error(`touchIntPin: the mode ${what(mode)} dispatches through no class table`);
    c0 = word(t) - base;
  }
  const calls = [];
  let records = null, states = null;
  for (let k = c0; k < c0 + 0x60; k++) {
    const c = calls.length < 2 ? callAt(img, k) : null;
    if (c) { calls.push(c.to); k += c.len - 1; continue; }
    if (records === null && bytesAt(img, k, [0xf8, 0xc1, 0x05, 0xf1, 0xe4, 0xfc, 0xd0])) records = u32(img, k + 7);
    if (states === null && bytesAt(img, k, [0xf9, 0x14, 0x18, 0xfc, 0xc0])) states = u32(img, k + 5);
  }
  if (calls.length < 2 || records === null || states === null) throw new Error(`touchIntPin: the class-0 mode ${what(c0)}: ${calls.length} calls, records ${records === null ? 'none' : h8(records)}, states ${states === null ? 'none' : h8(states)}`);
  const [map, slotOf] = calls;
  let mapped = null;
  if (bytesAt(img, map + 3, [0xfc, 0xa8])) {
    for (let k = map; k < map + 0x20 && mapped === null; k++) {
      if (img[k] !== 0xfc || img[k + 1] !== 0xd2) continue;
      const t = u32(img, k + 2), pairs = word(t), n = byte(t + 4);
      mapped = pin;
      for (let i = 0; i < n; i++) if (word(pairs + 8 * i) === pin) { mapped = word(pairs + 8 * i + 4); break; }
    }
  }
  for (let k = map; k < map + 0x20 && mapped === null; k++) {
    if (bytesAt(img, k, [0xf8, 0xc2, 0x03, 0xfc, 0xc2])) { const e = at(u32(img, k + 5) + 8 * pin); mapped = img[e] | img[e + 1] << 8; }
  }
  if (mapped === null) throw new Error(`touchIntPin: the pin map ${what(map)} in neither form`);
  const look = callAt(img, slotOf)?.to ?? slotOf;
  let slot = null;
  if (bytesAt(img, look, [0xfc, 0xdc, null, null, null, null, 0xf4, 0x00])) slot = byte(u32(img, look + 2) + mapped);
  else if (bytesAt(img, look, [0xf1, 0xe1, 0xfc, 0xcf, 0xff, 0xff, 0x00, 0x00, 0xfc, 0xdc, ...le32(records)])) {
    let k = look + 14;
    while (k < look + 0x40 && !bytesAt(img, k, [0xfa, 0xc8])) k++;
    const n = k < look + 0x40 ? img[k + 2] | img[k + 3] << 8 : 0;
    for (let i = 0; i < n && slot === null; i++) if (byte(records + 32 * i) === mapped) slot = i;
  }
  if (slot === null || slot === 255) throw new Error(`touchIntPin: pin ${mapped}: no slot by the lookup ${what(look)}`);
  const rec = records + 32 * slot, f = (i) => word(rec + 4 * i);
  if (f(0) !== mapped) throw new Error(`touchIntPin: the record ${h8(rec)} of slot ${slot} names pin ${f(0)}, not ${mapped}`);
  const reset = [0x00, 0x04, 0xdb, 0x14, 0xf9, 0x14, 0x18, 0xf1, 0xe0, 0xfc, 0xd0, ...le32(states), 0x2c, 0xff, 0x00, 0x60, 0x00,
    0xf8, 0x10, 0x04, 0xf8, 0x10, 0x08, 0xf8, 0x10, 0x0c, 0xf8, 0x10, 0x10, 0xf8, 0x10, 0x14, 0x44, 0x84, 0x15, 0xfa, 0xc9];
  const resets = [];
  for (let o = img.indexOf(0xdb); o >= 0; o = img.indexOf(0xdb, o + 1)) if (bytesAt(img, o - 2, reset)) resets.push(o - 2);
  if (resets.length !== 1) throw new Error(`touchIntPin: ${resets.length} resets of the slot states ${h8(states)}, want one`);
  const count = img[resets[0] + reset.length] | img[resets[0] + reset.length + 1] << 8;
  let shared = false;
  for (let i = 0; i < count && !shared; i++) shared = i !== slot && word(records + 32 * i + 16) === f(4);
  return {
    board: { pin: mapped, word: f(1), status: f(4), enable: f(5), bits: [f(6), f(7)], irq: f(2), shared },
    callback: 0x50000000 + cb, gio_slots: 0x50000000 + resets[0],
  };
}

// Whether the build holds a touch-panel driver (fact 'touch_panel.driver'; src/lab/display.mjs HAS_TOUCH, which hooks
// the touch I2C functions only on such a build, and src/lab/play.mjs, which runs one without as --touch off): the
// driver's debug callback logs "--- tp_drv_dbg_callback ---", which its code loads (`mov imm32,Rn` of the string's
// run-time address). 17 of the 18 expanded images hold the string once; on 15 one load reads it, on E129 and E132
// (TG-5) none, and E145 (TG-7) holds no "tp_drv_" string at all (X, a string and load count over each image). E145's
// boot calls no touch init where E142's does (E142 0x5002562d `call 0x5016bc11`, the touch init; E145's boot at the
// paired place 0x50021bb4 calls 0x50003014, D), nor do its ports through E142, E140 or E144 place E143's touch I2C
// write and read (X); E129 and E132 hold the open's trace "[TP]OPEN \n" but load it nowhere either (X, touchOpen). A
// proxy (I) for the driver, as those three cameras have no touch panel (their specifications); what a load misses is
// not read.
export const touchDriver = (img) => {
  const { base } = imageBase(img);
  return findString(img, '--- tp_drv_dbg_callback ---').some((o) => loadsOf(img, base + o).length > 0);
};

// Whether the build has a lens mount whose lens the lens driver keeps a record of (fact 'lens.mount'; src/lab/camapp.mjs
// S-LENS, which mounts a lens through that record only on such a build): the camera application's getLensConnection
// (E143 0x504106f8, API 0x20041) answers whether lens 0's record is there, `clr d0; call F,[],4; clr d2; cmp 0,a0;
// beq; mov 1,d2`, through F = `exthu d0; call G,[d2],8; ret [],4`, G the driver's record getter (E143 0x502a96b9 ->
// 0x502ac58c, which reads the record pointer 0xa32caa8c, D). One such test on 15 of the 18 expanded images, none on
// E145 (TG-7), E129 and E132 (TG-5), the three bodies with a built-in lens (X, a byte scan of each image), whose
// application has no API 0x20041 (E145's API entries run 0x2003f, 0x20040, 0x20043, X) and whose images hold none of
// the record dump's field names (L_ZMENCdiv, L_FLwide, L_NAME, X). Throws where two tests are found.
export function lensMount(img) {
  return lensRecordGetter(img) !== undefined;
}
// The driver's record getter G of getLensConnection's test (lensMount's rule; image offset), undefined where no test
// is found; throws for two
function lensRecordGetter(img) {
  const test = [0x08, 0xb0, 0x00, 0xc8, 0x04, 0x8a, 0x01], sites = [];
  for (let o = img.indexOf(0xdd, 1); o >= 0 && o + 7 + test.length <= img.length; o = img.indexOf(0xdd, o + 1)) {
    if (img[o - 1] !== 0x00 || img[o + 5] !== 0x00 || img[o + 6] !== 0x04) continue;
    if (!test.every((b, k) => img[o + 7 + k] === b)) continue;
    const f = callAt(img, o).to;
    if (f >= 0 && img[f] === 0x1c && callAt(img, f + 1) && img[f + 1 + callAt(img, f + 1).len] === 0xdf) sites.push({ at: o - 1, getter: callAt(img, f + 1).to });
  }
  if (sites.length > 1) throw new Error(`lensMount: ${sites.length} lens record tests (${sites.map((s) => (0x50000000 + s.at).toString(16)).join(', ')})`);
  return sites[0]?.getter;
}

// The built-in lens's focal length now, as a still's Exif takes it (fact 'lens.focal'; src/lab/camapp.mjs lens_focal,
// S-ZOOMNO, S-ZOOMDRV): {getter, table: {first, row}, zoom?: {word, init}, position?: {word, table}}, null where the rule reads none (the 16 bodies with a lens mount, X). The
// EXIF set stores FocalLength from one call, `call G,[],4; mov (8,sp),a0; add F,a0; mov d0,(a0); mov 100,d0; mov
// d0,(4,a0)`, F the EXIF tag table's FocalLength (0x920a) offset in its parameter block: G answers the focal length in
// hundredths of a mm (D: E145 G 0x500f4e9d at 0x502edd6c, F 4184; E129 0x500e476b at 0x502d9732 and E132 0x500e470e at
// 0x502dba13, F 1880). E145's G (through 0x500f4943) looks up the zoom number of the position word 0x61c67b3e
// (0x500f1bea: the count of the table 0x601b1f38's 21 positions 0, 3, 8 .. 100 at or below it, 1 at 0) in the table
// 0x601b278c, 56 bytes a zoom number, its column by setting 17649 (0x500f4ba1: the converter lenses, I); the lens's setup
// writes the word 0 (0x500e8bf8, 0x500e8d23), its zoom commands others (0x500e91dd, 0x500e92c2). The TG-5's G reads the
// zoom number itself, a byte (`movbu (Z),d0` before its first return: E129 and E132 0x625af788) times 52 into the table
// 0x6058365c (E132 0x605836bc), its column by setting 17649; zoom gives Z and the function that stores 1 there first,
// `mov 1,d0; movbu d0,(Z)` at a call's target (E129 0x500e5a69, E132 0x500e5a0c, D: the lens module's variable init,
// which the lens init calls, E129 0x500e41af and E132 0x500e4152, the boot's calls at 0x50022c6c and 0x50022d28 after
// its trace "1_p"). E145's G loads no byte in that form (a one-call wrapper): no zoom, but position, the position word and
// the table of the zoom numbers' positions (21 halfwords), read along its calls: G's first call (0x500f4943), that
// function's first (0x500e95f3), which opens `movhu (P),d0; call N`, and N's `mov T,a0`. table gives where the focal
// lengths themselves are, a u32 a zoom number, first the zoom number 1's and row the bytes to the next: the lookup's last
// arm, the one no value of setting 17649 picks (the camera's own lens, column 0), `mul R,dn; add T,dn; mov dn,a0; mov
// (D,a0),d0` right before its return, first = T + D + R (E145 0x500f4993 in 0x500f4943, E129 0x500e47c1, E132
// 0x500e4764, D). The values are the firmware's: the lab reads them there when a session starts (play.mjs builtinSteps).
// Throws where two stores of the form are found, or two such inits, or where the lookup does not end in that arm.
export function builtinFocal(img) {
  const u16 = (o) => img[o] | img[o + 1] << 8, dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) return null;
  let lo = dtTag[0], focal;
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12 && focal === undefined; o += 12) if (u16(o) === 0x920a) focal = u32(img, o + 8);
  if (focal === undefined || focal > 0xffff) return null;
  const store = [0x5c, 0x08, 0xfa, 0xd0, focal & 0xff, focal >> 8, 0x60, 0x80, 0x64, 0xf8, 0x10, 0x04], sites = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    if (img[o + 5] === 0x00 && img[o + 6] === 0x04 && bytesAt(img, o + 7, store)) sites.push({ at: o, to: callAt(img, o).to });
  }
  if (sites.length > 1) throw new Error(`builtinFocal: ${sites.length} FocalLength stores from a call (${sites.map((s) => h8(0x50000000 + s.at)).join(', ')}), want one`);
  if (!sites.length) return null;
  const g = sites[0].to;
  let word;
  // the lookup's last arm: `mul R,dn; add T,dn; mov dn,a0; mov (D,a0),d0`, then at most one instruction and the return
  const focalTable = (fn) => {
    let p = fn;
    while (p >= 0 && p < fn + 0x100 && !isRet(img, p)) {
      const n = img[p + 1] & 3;
      if (bytesAt(img, p, [0xf9, n, null, 0xfc, 0xc0 | n, null, null, null, null, 0xf1, 0xe0 | n << 2, 0xf8, 0x00, null])) {
        const end = p + 14, after = isRet(img, end) ? end : end + insnLength(img[end], img[end + 1]), row = img[p + 2];
        if (isRet(img, after)) return { first: (u32(img, p + 5) + (img[p + 13] << 24 >> 24) + row) >>> 0, row };
      }
      p += insnLength(img[p], img[p + 1]);
    }
    throw new Error(`builtinFocal: the zoom table's lookup ${h8(0x50000000 + fn)} does not end in a read of its first column`);
  };
  for (let p = g; p < g + 0x100 && !isRet(img, p) && word === undefined; p += insnLength(img[p], img[p + 1])) if (img[p] === 0xfc && img[p + 1] === 0xa8) word = u32(img, p + 2);
  if (word === undefined) {
    const lookup = callAt(img, g)?.to ?? -1, at = callAt(img, lookup)?.to ?? -1, count = at >= 0 && bytesAt(img, at, [0xfc, 0xac]) ? callAt(img, at + 6)?.to ?? -1 : -1;
    let table;
    for (let p = count; count >= 0 && p < count + 0x20 && !isRet(img, p) && table === undefined; p += insnLength(img[p], img[p + 1])) if (img[p] === 0xfc && img[p + 1] === 0xd0) table = u32(img, p + 2);
    return { getter: 0x50000000 + g, table: focalTable(lookup), ...(table !== undefined && { position: { word: u32(img, at + 2), table } }) };
  }
  const set = [0x80, 0x01, 0xfc, 0x82, ...le32(word)], inits = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) if (bytesAt(img, o, set) && callsTo(img, o).length) inits.push(o);
  if (inits.length > 1) throw new Error(`builtinFocal: ${inits.length} called functions that open storing 1 at the zoom byte ${h8(word)}, want one`);
  return { getter: 0x50000000 + g, table: focalTable(g), ...(inits.length && { zoom: { word, init: 0x50000000 + inits[0] } }) };
}

// How a still's Exif gets its exposure and its focal length where the EXIF set does not run whole (fact 'exif_shot',
// src/lab/rec.mjs exif_values; docs/model-survey.md finding 175): the E144 family, the E118 family, the TG-7 and TG-5s
// (recFileQueue's, recFileInline's and recFileFrame's bodies; on E143, E146 and E147 the set runs natively, so the
// fact is not read there). D on every one of the 16 images, addresses E144's unless named:
// - the EXIF set stores ExposureTime for a bulb shot from the measured time, `mov (8,sp),a0; mov 10,d1; mov
//   (T,a0),d0; add ET,a0; clr d2; mov d2,mdr; divu d1,d0; mov d0,(a0); mov 100,d0; mov d0,(4,a0); bra END` (0x5030de9a;
//   E122 0x5052debd, E145 0x502edb79), ET the tag table's 0x829a, and else from the record's Tv by the last call before
//   END: tv.fn (0x5042357d; a0 the tag, d0 Tv, d1 the lower and a1 the upper limit, (4,sp) the exposure step), whose
//   limits are the record's halfwords, `movhu (LO,a0),d1; movhu (HI,a0),d2`
// - FNumber, the tag table's 0x829d, by the first call after its address is made behind END: av.fn (0x5042360a, the
//   same arguments with Av: d1 the lens's open aperture and a1 the one shown for it, which it takes for an Av at the first
//   or not above the second, E145 0x503f1862), the two the record's in the same form, or on the bodies with a built-in
//   lens what two functions without arguments answer, a1's first, stored at the same two halfwords (E145 0x500f4f3c,
//   0x500f4efb at 0x502edbe5 and 0x502edbf4; X: 512 and 530, F2.0)
// - who writes those limits: TAKE's shot-record fill, in one run (0x502a7739; E122 0x50232883): settings 49418 and
//   50026 by the settings read S into Av's, then `mov LO,a0; add; mov HI,a1; add; call RANGE` for Tv's (TAKE_EXPOSE's shutter
//   range, 0x50442d5e: two halfword copies); the offsets must be the set's
// - the step is setting 35818's, which the same fill keeps in the record (0x502a847a, +28892, the halfword the set
//   reads: on all but the E118 family, whose set reads the setting itself into its frame)
// - ISO, 0x8827, by rec_bracket_after_trig: `exth d2; mov d2,d0; call C; mov d0,dn; movhu dn,(ISO,am)`, C (0x5043acb0)
//   the nominal ISO of an Sv: the record's (+28866), which TAKE's shot-record fill takes from its own state, not from a
//   setting (0x502a845a; E122 0x502336e9)
// - FocalLength, 0x920a, is TAKE's lens step's where the lens is on a mount: `call G,[],4; <a0 = record + FL>; mov
//   d0,(a0)` and the denominator 1 (0x500e5270, d2 1 from 0x500e5234; E122 0x501552e1 and three more, one for a kind of
//   lens), G (0x500ee2b5) the focal length in mm of the lens status record in a0, whose twin behind it (0x500ee2bd)
//   takes the first mount's record itself: focal.getter. On a built-in lens it is the EXIF set's, hundredths of a mm
//   (builtinFocal)
// - Orientation, 0x0112, on all but the E118 family's three (no such code; they have no accelerometer the lab knows):
//   the set keeps 6, 3 and 8 of the record's halfword F and writes 1 for anything else, `add F,a0; movhu (a0),d0; cmp
//   6,d0; beq; cmp 3,d0; beq; cmp 8,d0; bne` into the block at the tag's offset (0x5030df0e..0x5030df2e; E143's own at
//   0x5042c428), as takepic stored it: `call G; movhu d0,(F,a3)` (0x502a871b, or `mov d2,a0` between them, E139
//   0x502a3610), G PER_ROTATE's getter (0x50050843, fact 'acc' rotate.get): every store of F right after a call is
//   after one of G.
//   (A halfword of 115 in another of the record's fields, a setting's, makes it 1 after that; E143 0x5042c44c: its
//   meaning is not read)
// Returns {settings, step, tv: {at, fn}, range, av: {at, fn, limits}, iso: {at, fn}, focal: {at, getter, den},
// orientation: {at, field, getter} or none}, limits the two settings' ids [d1's, a1's] or the two functions {open,
// shown}; undefined where the image holds no bulb store of the form.
// Throws where a form is missing or found twice, or where the set's limits are not at the fill's offsets.
const SHOT_TAGS = { tv: 0x829a, av: 0x829d, iso: 0x8827, focal: 0x920a }, SHOT_LIMITS = [0xc10a, 0xc36a], SHOT_STEP = 0x8bea;
const SHOT_BULB = [0x5c, 0x08, 0x85, 0x0a, 0xfa, 0x00, null, null, 0xfa, 0xd0, null, null, 0x08, 0xf2, 0xfa, 0xf2, 0x74, 0x60, 0x80, 0x64,
  0xf8, 0x10, 0x04, 0xca, null];
const SHOT_FILL = [0xfc, 0xcc, SHOT_LIMITS[0] & 0xff, SHOT_LIMITS[0] >> 8, 0, 0, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf1, null, 0xfa, 0x70, null, null,
  0xfc, 0xcc, SHOT_LIMITS[1] & 0xff, SHOT_LIMITS[1] >> 8, 0, 0, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf1, null, 0xfa, 0x70, null, null,
  0x24, null, null, 0xf1, null, 0x25, null, null, 0xf1, null, 0xdd];
const SHOT_AV_SPAN = 0x180, SHOT_TURN_TAG = 0x112;
const SHOT_TURN = [0xfa, 0xd0, null, null, 0xf0, 0x60, 0xa0, 0x06, 0xc8, 0x0a, 0xa0, 0x03, 0xc8, 0x06, 0xa0, 0x08, 0xc9, 0x0a, 0xf0, 0x60, 0x5c, null, 0x20, null,
  0xca, 0x08, 0x5c, null, 0x80, 0x01, 0x20, null, 0xf0, 0x70];
function shotTurn(img, at, rule) {
  const D = (o) => h8(0x50000000 + o), o = oneAt(img, SHOT_TURN, rule, 'choices of the Orientation');
  if (o === null) return undefined;
  if (img[o + 23] !== at || img[o + 31] !== at) throw new Error(`${rule}: the Orientation's choice ${D(o)} writes at +${img[o + 23]} and +${img[o + 31]}, not the tag's +${at}`);
  const field = img[o + 2] | img[o + 3] << 8, getters = new Set();
  for (let p = img.indexOf(0xfa); p >= 0; p = img.indexOf(0xfa, p + 1)) {
    if ((img[p + 1] & 0xfc) !== 0x70 || img[p + 2] !== img[o + 2] || img[p + 3] !== img[o + 3]) continue;
    for (const end of [p, ...(img[p - 2] === 0xf1 && img[p - 1] === 0xe8 ? [p - 2] : [])]) {
      for (const n of [7, 5]) { const c = callAt(img, end - n); if (c?.len === n && c.to > 0 && c.to < img.length) getters.add(c.to); }
    }
  }
  if (getters.size !== 1) throw new Error(`${rule}: the record's orientation +${field} is stored from ${getters.size} functions (${[...getters].map(D).join(', ')}), want one`);
  return { at, field, getter: 0x50000000 + [...getters][0] };
}
export function exifShot(img) {
  const rule = 'exifShot', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8, half = (v) => [v & 0xff, v >> 8];
  const dt = oneAt(img, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0], rule, 'EXIF DateTime tag entries');
  if (dt === null) return undefined;
  let lo = dt;
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dt - lo < REC_TAG_SPAN * 12) lo -= 12;
  const tag = {};
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) for (const [k, id] of [...Object.entries(SHOT_TAGS), ['turn', SHOT_TURN_TAG]]) if (tag[k] === undefined && u16(o) === id) tag[k] = u32(img, o + 8);
  if (Object.keys(SHOT_TAGS).some((k) => !(tag[k] <= 0xffff))) return undefined;
  const bulb = oneAt(img, SHOT_BULB.with(10, tag.tv & 0xff).with(11, tag.tv >> 8), rule, 'bulb stores of ExposureTime');
  if (bulb === null) return undefined;
  // the last call that ends at END, and the first behind the f-number's address
  const end = bulb + SHOT_BULB.length - 2 + img[bulb + SHOT_BULB.length - 1], from = bulb + SHOT_BULB.length;
  const inImage = (c) => c && c.to > 0 && c.to < img.length, tvs = [5, 7].map((n) => end - n).filter((o) => o >= from && inImage(callAt(img, o)) && callAt(img, o).len === end - o);
  if (tvs.length !== 1) throw new Error(`${rule}: ${tvs.length} calls end where the bulb store ${D(bulb)} goes on, ${D(end)}, want one`);
  let fn = end;
  while (fn < end + SHOT_AV_SPAN && !(img[fn] === 0xfa && (img[fn + 1] & 0xec) === 0xc0 && u16(fn + 2) === tag.av)) fn++;
  let av = fn + 4;
  while (av < end + SHOT_AV_SPAN && !((img[av] === 0xdd || img[av] === 0xcd) && inImage(callAt(img, av)))) av++;
  if (av >= end + SHOT_AV_SPAN) throw new Error(`${rule}: no conversion of the f-number behind ${D(end)}`);
  const tvFn = callAt(img, tvs[0]).to, avFn = callAt(img, av).to;
  if (tvFn === avFn) throw new Error(`${rule}: Tv and Av go through one function ${D(tvFn)}`);
  // TAKE's fill of the limits, and the set's reads of them
  const fill = oneAt(img, SHOT_FILL, rule, 'fills of the exposure limits');
  if (fill === null) throw new Error(`${rule}: no fill of the exposure limits`);
  const S = callAt(img, fill + 9).to, avLimits = [u16(fill + 20), u16(fill + 42)], tvLimits = [u16(fill + 45), u16(fill + 50)];
  if (callAt(img, fill + 31).to !== S) throw new Error(`${rule}: the limits' fill ${D(fill)} reads its settings by two functions`);
  const reads = ([a, b], x, y) => oneAt(img, [0xfa, 0x64, ...half(a), 0xfa, 0x68, ...half(b)], rule, 'reads of the limits', x, y) !== null;
  if (!reads(tvLimits, from, end)) throw new Error(`${rule}: the EXIF set does not read Tv's limits +${tvLimits.join(', +')} before ${D(end)}`);
  let limits = SHOT_LIMITS;
  if (!reads(avLimits, end, av)) {
    const own = oneAt(img, [0xdd, null, null, null, null, 0x00, 0x04, 0x5e, 0x08, 0xfa, 0xd2, ...half(avLimits[1]), 0xf0, 0x72, 0xdd, null, null, null, null, 0x00, 0x04, 0x5c, 0x08, 0x81,
      0xfa, 0x74, ...half(avLimits[0])], rule, 'stores of the lens\'s Av limits', end, av);
    if (own === null) throw new Error(`${rule}: the EXIF set neither reads Av's limits +${avLimits.join(', +')} nor stores them before ${D(av)}`);
    limits = { open: 0x50000000 + callAt(img, own + 15).to, shown: 0x50000000 + callAt(img, own).to };
  }
  // the ISO's store, and the focal length's
  const isos = [], focals = [];
  for (let o = img.indexOf(0x1a); o >= 0; o = img.indexOf(0x1a, o + 1)) {
    const c = img[o + 1] === 0x88 ? callAt(img, o + 2) : null, p = c && o + 2 + c.len;
    if (inImage(c) && (img[p] & 0xfc) === 0x80 && img[p + 1] === 0xfa && (img[p + 2] & 0xf0) === 0x70 && u16(p + 3) === tag.iso) isos.push({ at: o, fn: c.to });
  }
  if (isos.length !== 1) throw new Error(`${rule}: ${isos.length} stores of an Sv's ISO (${isos.map((x) => D(x.at)).join(', ')}), want one`);
  const turn = shotTurn(img, tag.turn, rule), own = builtinFocal(img);
  if (!own) {
    // (one store for each kind of lens: every one of them after a call of the one function)
    const F = half(tag.focal), forms = [[0x24, ...F, 0xf1, null, 0x60, 0xf8, 0x18, 0x04], [0x5c, null, 0xfa, 0xd0, ...F, 0x60, 0x80, 0x01, 0xf8, 0x10, 0x04]];
    for (const f of forms) {
      for (let o = img.indexOf(f[0]); o >= 0; o = img.indexOf(f[0], o + 1)) {
        if (!bytesAt(img, o, f) || img[o - 1] !== 0x04 || img[o - 2] !== 0x00) continue;
        const c = img[o - 7] === 0xdd ? callAt(img, o - 7) : img[o - 5] === 0xcd ? callAt(img, o - 5) : null;
        if (inImage(c) && !focals.includes(c.to)) focals.push(c.to);
      }
    }
    if (focals.length !== 1) throw new Error(`${rule}: the lens's focal length is stored from ${focals.length} functions (${focals.map(D).join(', ')}), want one`);
    if (!bytesAt(img, focals[0], [0xcd, null, null, null, null, 0xdf, 0x00, 0x04, 0x00, 0xdd])) throw new Error(`${rule}: no first mount's focal length behind ${D(focals[0])}`);
  }
  return {
    settings: 0x50000000 + S, step: SHOT_STEP,
    tv: { at: tag.tv, fn: 0x50000000 + tvFn }, range: 0x50000000 + callAt(img, fill + 54).to,
    av: { at: tag.av, fn: 0x50000000 + avFn, limits }, iso: { at: tag.iso, fn: 0x50000000 + isos[0].fn },
    focal: own ? { at: tag.focal, getter: own.getter, den: 100 } : { at: tag.focal, getter: 0x50000000 + focals[0] + 8, den: 1 },
    ...(turn && { orientation: turn }),
  };
}

// The peripheral rails' power control, PER_PCNT, that a body's lens power-on asks for its power (fact 'rail_control',
// src/lab/rails.mjs; docs/hle-gaps/4.4.md 4.4.21): init, the called function, right after another's end, that names its
// queue QPERPCONT (E148 0x60070c86 at run time, called by the boot, the load 0x60070d37), task, the static task whose
// entry is the next after it (0x60070e3e), and sio_regs [table, stride], the serial driver's register addresses by
// channel index, from its receive enable `extbu d0; udfu01 N,d0; mov d0,a0; add TABLE,a0; mov (a0),a1; mov (a0),a0;
// mov (a0),d0; or 0x100,d0; mov d0,(a1)` (0x600729c0). undefined without the queue's name
const RAIL_QUEUE = 'QPERPCONT', RAIL_SPAN = 0x200;
const SIO_ROW = [[0x14, 0xf9, 0x14], [0xf1, 0xe0, 0xfc, 0xd0], [0xf0, 0x04, 0xf0, 0x00, 0x70, 0xfa, 0xe4, 0x00, 0x01, 0x61]];
export function railControl(img, kcb) {
  const { base } = imageBase(img), names = findString(img, RAIL_QUEUE, { nul: true }).map((o) => (base + o) >>> 0);
  if (!names.length) return undefined;
  const loads = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) if (names.includes(loadAt(img, p))) loads.push(p);
  if (loads.length !== 1) throw new Error(`railControl: ${loads.length} loads of ${RAIL_QUEUE}, want one`);
  const at = loads[0], calls = callsWhere(img, (t) => t < at && at - t <= RAIL_SPAN && isRet(img, t - 3)), init = Math.max(...calls.map((c) => c.to));
  const tasks = taskRows(img, kcb, 'railControl').map((r) => r.entry).filter((e) => e - 0x50000000 > at && e - 0x50000000 - at <= RAIL_SPAN);
  if (!calls.length || tasks.length !== 1) throw new Error(`railControl: ${calls.length} calls of the init before ${h8(0x50000000 + at)} and ${tasks.length} static tasks after it, want some and one`);
  const rows = [];
  for (let p = img.indexOf(0x14); p >= 0 && p + 22 <= img.length; p = img.indexOf(0x14, p + 1)) {
    if (bytesAt(img, p, SIO_ROW[0]) && bytesAt(img, p + 4, SIO_ROW[1]) && bytesAt(img, p + 12, SIO_ROW[2])) rows.push([u32(img, p + 8), img[p + 3]]);
  }
  if (rows.length !== 1) throw new Error(`railControl: ${rows.length} receive enables of the serial driver, want one`);
  return { init: 0x50000000 + init, task: tasks[0], sio_regs: rows[0] };
}

// The lens driver's entry points and flags that the native lens runs (fact 'lens_driver', src/lab/lens.mjs; docs/
// hle-gaps/4.4.md 4.4.2), read at the port's places of E143's CPU 0 kcb (KCB0_E143), OlyTaSt (OLYTAST_E143), OlyQeRd
// (OLYQERD_E143) and LENS_COMMAND's queue-id word (LENS_COMMAND_QUEUE_E143 0x60043226, the module queue 0x31 of the
// target table, src/lab/camapp.mjs MODULE_QUEUE_WORDS). D on E143, from its code:
// - tasks [LENS_MAIN, LENS_COMMAND, LENS_ASKDATA]: the boot starts LENS_MAIN and LENS_ASKDATA right after the lens
//   module init, each `movhu (W),d0; [mov imm32,a2;] exth d0; call OlyTaSt; mov <its name>,a0` (E143 0x50024aca and
//   0x50024ae9, the names "LENS_MAIN" and "LENS_ASKDATA" with their NUL, the trace's), W the task's id word: the entry
//   of the static task (taskRows) of the id W holds (0x5c 0x502a5e37 and 0x5a 0x502a8193, the table's rows at
//   0x50018ac0 and 0x50018a88). LENS_COMMAND, which another init starts by its id word alone (0x501e9b6e), is the
//   static task that runs, with no return between, to a receive on its queue, the queue-id word's `movhu (Q),d0` with
//   OlyQeRd its first call (task 0x5b, 0x50115a08, the row at 0x50018aa4: the load at 0x50115a2a); exec_queue:
//   LENS_MAIN's queue LENS_EXEC, its entry's first such receive (0x502a5e55)
// - module_init: the call before LENS_MAIN's start and the trace before it, `call I; mov T,a0; call; movhu (W),d0`
//   (0x50024ab6); cache_init, task_vars: USTART_L's lens data cache load and task variables, `call C; mov T,a0; call;
//   call V` (0x5002420e, 0x50024222), V the function whose instructions run to the return that ends right before
//   LENS_MAIN's entry (0x502a5dff, its `ret [],8` at 0x502a5e34)
// - flags {valid, attach, ready, lock}: lens 0's data-valid and attach flags (byte arrays by lens), whose accessors
//   lie four in a row, valid's setter and getter, then attach's, `extbu d0; mov F,a0; movbu d1,(d0,a0)` to set and `movbu
//   (d0,a0),d0` to get, each then `retf` (0x501269fc..0x50126a2b); the attach getter is the first call of the record
//   getter that getLensConnection's test calls (lensRecordGetter, 0x502ac597). ready, the sync layer's lens-ready
//   byte: its getter and clearer, `movbu (R),d0; retf; clr d0; movbu d0,(R); retf` (0x502c41a7, 0x502c41b0), end
//   right before the predicate on the lens (0x502c41ba) that the state poll's completion calls before it writes 1 to
//   R, `mov 1,d0; movbu d0,(R)` within READY_SPAN bytes of the call (0x502c38ef, the store 0x502c3944)
//   lock, the halfword the lens power-on path keeps the lens lock switch in (0x502c091e: 1 where LLPSW, 0x5014c015
//   (0x121c), does not answer 0; 0x502c0a8f and 0x502c0a29 set and clear it later): its getter and that of the byte
//   after it, `movhu (L),d0; retf; movbu (L+2),d0; retf` (0x502c0af8, 0x502c0b01), the one such pair of which a caller
//   goes on to the attach getter for lens 0, `clr d0; call` within LOCK_SPAN bytes (the lens state 0x50127ba2, at
//   0x50127bd3 and 0x50127bdf)
// - cache_area [base, size]: the lens data caches' NAND, the rows {u32 base, u32 size, 0, 0} of the flash area
//   driver's lens-cache table that follow one another from its first, `asl 4,d2; mov d2,a1; add T,a1; mov a1,(abs32)`
//   (0x501a9597, T 0x602a4a24: 7 areas of 0x40000 from 0x416e0000; a string follows the table)
// On E146 and E147 every one of them reads (X: their code at the places, the boot starts and USTART_L's calls in
// E143's shapes; the same 15 frames of the lens's start, docs/hle-gaps/4.4.md 4.4.2). Returns {module_init, cache_init,
// task_vars, tasks, exec_queue, flags, cache_area} (disassembly notation, run-time words), or undefined where a part
// is not found in E143's shape; throws for a part found twice.
const LENS_FLAG_GET = [0x14, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x00, 0xde, 0x00, 0x00];
const LENS_FLAG_SET = [0x14, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x50, 0xde, 0x00, 0x00];
const LENS_READY_PAIR = [0xfc, 0xa8, null, null, null, null, 0xde, 0x00, 0x00, 0x00, 0xfc, 0x82, null, null, null, null, 0xde, 0x00, 0x00];
const LENS_LOCK_PAIR = [0xfc, 0xac, null, null, null, null, 0xde, 0x00, 0x00, 0xfc, 0xa8, null, null, null, null, 0xde, 0x00, 0x00], LOCK_SPAN = 20;
const LENS_CACHE_TABLE = [0xf8, 0xc2, 0x04, 0xf1, 0xe9, 0xfc, 0xd1, null, null, null, null, 0xfc, 0x84];
const LENS_TASK_SPAN = 0x80, LENS_VARS_SPAN = 0x100, READY_SPAN = 0x80, RECEIVE_WALK = 6;
// Whether the `movhu (Q),d0` at offset p is a receive: its first call within RECEIVE_WALK instructions is OlyQeRd
function isReceive(img, p, qerd) {
  if (!bytesAt(img, p, [0xfc, 0xac])) return false;
  for (let q = p, k = 0; k < RECEIVE_WALK; k++) {
    const c = callAt(img, q);
    if (c) return 0x50000000 + c.to === qerd;
    q += insnLength(img[q], img[q + 1]);
  }
  return false;
}
export function lensDriver(img, { kcb, taSt, qerd, commandQueue }) {
  const { base } = imageBase(img), rows = taskRows(img, kcb, 'lensDriver'), byId = new Map(rows.map((r) => [r.id, r.entry]));
  // the boot's starts: the name's load right after `movhu (W),d0; [mov imm32,a2 or a3;] exth d0; call OlyTaSt`
  const names = ['LENS_MAIN', 'LENS_ASKDATA'], addr = new Map(names.flatMap((n) => findString(img, n, { nul: true, after: true }).map((o) => [(base + o) >>> 0, n])));
  // one walk of the fc-prefixed instructions: the names' loads, LENS_COMMAND's queue word's loads and the getter-clearer
  // pairs of a byte (the ready byte's candidates) and the getter pairs of a halfword and the byte after it (the lock's)
  const loads = new Map(names.map((n) => [n, []])), commandLoads = [], pairs = [], lockGets = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    const v = loadAt(img, p), o2 = img[p + 1];
    if (v !== null && addr.has(v)) loads.get(addr.get(v)).push(p);
    else if (o2 === 0xac && u32(img, p + 2) === commandQueue) commandLoads.push(p);
    else if (o2 === 0xac && bytesAt(img, p, LENS_LOCK_PAIR) && u32(img, p + 11) === u32(img, p + 2) + 2) lockGets.push(p);
    else if (o2 === 0xa8 && bytesAt(img, p, LENS_READY_PAIR) && u32(img, p + 2) === u32(img, p + 12)) pairs.push(p);
  }
  const start = (name) => {
    const found = [];
    for (const p of loads.get(name)) {
      const c = [5, 7].map((len) => [p - len, callAt(img, p - len)]).find(([at, x]) => x?.len === p - at && 0x50000000 + x.to === taSt);
      if (!c || img[c[0] - 1] !== 0x18) continue;
      const w = [c[0] - 7, c[0] - 13].find((q) => bytesAt(img, q, [0xfc, 0xac]) && (q === c[0] - 7 || (img[q + 6] === 0xfc && (img[q + 7] === 0xde || img[q + 7] === 0xdf))));
      if (w !== undefined) found.push({ at: w, word: u32(img, w + 2) });
    }
    if (found.length > 1) throw new Error(`lensDriver: ${found.length} starts of ${name} (${found.map((f) => h8(0x50000000 + f.at)).join(', ')}), want one`);
    if (!found.length) return undefined;
    const { at, word } = found[0], id = img[word - base] | img[word - base + 1] << 8;
    return byId.has(id) ? { at, entry: byId.get(id) } : undefined;
  };
  const main = start('LENS_MAIN'), ask = start('LENS_ASKDATA');
  if (!main || !ask) return undefined;
  // the module init: `call I,[],8; mov T,a0; call` before LENS_MAIN's start, T an immediate or, as E148 has it, a data
  // register the trace's text was loaded into before (`mov d2,a0`). E129, E132 and E145 have that second form and more
  // than one candidate for a task or a flag below (X): what theirs are is not read, so no lens driver is given for them
  const later = !bytesAt(img, main.at - 13, [0xfc, 0xdc]);
  const init = [[20, 13, [0xfc, 0xdc]], [16, 9, [0xf1, 0xe8]]].filter(([, load, pat]) => bytesAt(img, main.at - load, pat)).map(([at]) => callAt(img, main.at - at))[0];
  if (init?.len !== 7 || callAt(img, main.at - 7)?.len !== 7) return undefined;
  // the receives: LENS_MAIN's queue (its entry's first receive), and the task that runs to LENS_COMMAND's
  const e = main.entry - 0x50000000;
  let q = e;
  while (q < e + LENS_TASK_SPAN && !isRet(img, q) && !isReceive(img, q, qerd)) q += callAt(img, q)?.len ?? insnLength(img[q], img[q + 1]);
  if (!isReceive(img, q, qerd)) return undefined;
  const exec = u32(img, q + 2), sites = commandLoads.filter((p) => isReceive(img, p, qerd));
  const command = rows.filter(({ entry }) => { const t = entry - 0x50000000; return sites.some((at) => at > t && at - t <= LENS_TASK_SPAN && runsTo(img, t, at)); });
  if (command.length > 1 && later) return undefined;
  if (command.length > 1) throw new Error(`lensDriver: ${command.length} static tasks (${command.map((r) => h8(r.entry)).join(', ')}) run to a receive on LENS_COMMAND's queue ${h8(commandQueue)}, want one`);
  // USTART_L's calls: `call C; mov T,a0; call; call V`, V ending right before LENS_MAIN's entry
  const vars = !isRet(img, e - 3) ? [] : callsWhere(img, (t) => t < e && e - t <= LENS_VARS_SPAN && runsTo(img, t, e - 3))
    .filter((c) => c.len === 7 && callAt(img, c.at - 7)?.len === 7 && bytesAt(img, c.at - 13, [0xfc, 0xdc]) && callAt(img, c.at - 20)?.len === 7);
  if (vars.length > 1) throw new Error(`lensDriver: ${vars.length} calls of a function ending before LENS_MAIN's entry after a call and a trace (${vars.map((c) => h8(0x50000000 + c.at)).join(', ')}), want one`);
  // the flags: the attach getter is the record getter's first call, the other three accessors before it
  const g = lensRecordGetter(img);
  let p = g, att;
  for (let k = 0; g !== undefined && k < 16 && att === undefined; k++) { const c = callAt(img, p); if (c) att = c.to; else p += insnLength(img[p], img[p + 1]); }
  const flag = (o, pat) => (o !== undefined && bytesAt(img, o, pat) ? u32(img, o + 3) : null);
  const attach = flag(att, LENS_FLAG_GET), valid = flag(att - 24, LENS_FLAG_GET);
  const flagsHold = attach !== null && valid !== null && flag(att - 12, LENS_FLAG_SET) === attach && flag(att - 36, LENS_FLAG_SET) === valid;
  // the ready byte: the getter-clearer pair before the predicate whose caller then writes the byte 1
  const ready = [];
  for (const o of pairs) {
    const r = u32(img, o + 2), set = [0x80, 0x01, 0xfc, 0x82, ...le32(r)];
    if (callsTo(img, o + LENS_READY_PAIR.length).some((c) => { for (let k = c; k < c + READY_SPAN; k++) if (bytesAt(img, k, set)) return true; return false; })) ready.push(r);
  }
  if (ready.length > 1) throw new Error(`lensDriver: ${ready.length} lens-ready bytes (${ready.map(h8).join(', ')}), want one`);
  // the lock halfword: the getter pair one of whose callers then asks for lens 0's attach flag
  const locks = lockGets.filter((o) => callsTo(img, o).some((c) => {
    for (let k = c + 1; k < c + LOCK_SPAN; k++) if (img[k] === 0x00 && callAt(img, k + 1)?.to === att) return true;
    return false;
  })).map((o) => u32(img, o + 2));
  if (locks.length > 1 && later) return undefined;
  if (locks.length > 1) throw new Error(`lensDriver: ${locks.length} lens lock halfwords (${locks.map(h8).join(', ')}), want one`);
  // the lens caches' NAND: the table's rows that follow one another
  const t = oneAt(img, LENS_CACHE_TABLE, 'lensDriver', 'lens-cache table reads');
  if (command.length !== 1 || vars.length !== 1 || !flagsHold || ready.length !== 1 || locks.length !== 1 || t === null) return undefined;
  const table = u32(img, t + 7) - base, area = [u32(img, table), 0];
  for (let k = table; u32(img, k) === area[0] + area[1] && u32(img, k + 4) > 0 && !u32(img, k + 8) && !u32(img, k + 12); k += 16) area[1] += u32(img, k + 4);
  return {
    module_init: 0x50000000 + init.to, cache_init: 0x50000000 + callAt(img, vars[0].at - 20).to, task_vars: 0x50000000 + vars[0].to,
    tasks: [main.entry, command[0].entry, ask.entry], exec_queue: exec, flags: { valid, attach, ready: ready[0], lock: locks[0] }, cache_area: area,
  };
}

// The lens lock halfword (fact 'lens_lock', src/lab/camapp.mjs LENS_LOCK; docs/hle-gaps/4.4.md 4.4.14, docs/model-survey.md
// finding 188), read at the port's place of E143's driver lens state (LENS_STATE_E143 0x50127ba2) on every body with a
// lens mount: lensDriver's flags.lock, for the bodies that rule does not read. The state asks the halfword's getter
// `movhu (L),d0; retf` within LENS_STATE_CALLS calls of its entry, `call G; exthu d0; cmp 1,d0; bne N`, and N asks it
// again, `call G; exthu d0; cmp d2,d0; beq` (d2 0): at 0 the state is not 0 (E143 0x50127bac and 0x50127bd3, L 0xa32caac0;
// E144 0x500ec82c and 0x500ec853, L 0x62061366; E118 0x5012c793 and 0x5012c7ba, L 0x6182dcd6; D). The getter is the
// state's first call on the E118 family, E130 and E133 and its second on the others, after the record getter's. Returns L
// (run-time), or null where the state has no such pair; throws where its first test has no second of the same getter.
const LENS_LOCK_GET = [0xfc, 0xac, null, null, null, null, 0xde, 0x00, 0x00], LENS_LOCK_TEST = [0x1c, 0xa0, 0x01, 0xc9];
const LENS_LOCK_AGAIN = [0x1c, 0xa8, 0xc8], LENS_STATE_CALLS = 2;
export function lensLock(img, state) {
  let p = state - 0x50000000;
  for (let n = 0; n < LENS_STATE_CALLS;) {
    if (isRet(img, p)) return null;
    const c = callAt(img, p);
    if (!c) { p += insnLength(img[p], img[p + 1]); continue; }
    n += 1; p += c.len;
    if (!bytesAt(img, c.to, LENS_LOCK_GET) || !bytesAt(img, p, LENS_LOCK_TEST)) continue;
    const again = p + 3 + (img[p + 4] << 24 >> 24), d = callAt(img, again);
    if (d?.to !== c.to || !bytesAt(img, again + d.len, LENS_LOCK_AGAIN)) throw new Error(`lensLock: the lens state ${h8(state)} asks ${h8(0x50000000 + c.to)} for 1 and does not ask it again for 0`);
    return u32(img, c.to + 2);
  }
  return null;
}

// Where the lens record keeps its zoom table (fact 'lens_record.zoom_table', src/lab/camapp.mjs S-LENS, which writes
// the 12-40's zoom steps there), read at the port's place of E143's current-focal-length read (LENS_FOCAL_NOW_E143
// 0x50129980, camapp.mjs LENS_FOCAL_NOW): it takes the record from the driver's getter and reads the focal length of the
// current zoom step's 16-byte entry, `add T,a0; asl 4,d0; movhu (d0,a0),d0`, within LENS_READ_SPAN bytes of its entry
// (E143 0x5012998f, D). The focal-length interpolation beside it indexes the same table (E143 `add 1164,a2` at
// 0x501298de) and divides by the difference of two neighbouring entries' focal lengths (0x5012994f, D). T is 1164 on
// E143, E146 and E147, 1156 on E144, E139, E134, E137, E142, E140 and E125, 644 on E130 and E133, 640 on E118 and
// E122 and 628 on E120 (X, the read at each port's place; the interpolation's index agrees on the twelve E143- and
// E144-family bodies with a lens mount, X); none on the three bodies with a built-in lens. S-LENS wrote the steps at
// E143's 1164, so E140's interpolation at S1's END_FOCUS divided by zero (0x500d96d1, X). Returns T, or undefined where
// the place does not hold that sequence.
const LENS_READ_SPAN = 0x20, LENS_INDEX = [0xfa, 0xd0, null, null, 0xf8, 0xc0, 0x04, 0xf4, 0x80];
export function lensZoomTable(img, fn) {
  const e = fn - 0x50000000;
  for (let p = e; p < e + LENS_READ_SPAN; p++) if (bytesAt(img, p, LENS_INDEX)) return img[p + 2] | img[p + 3] << 8;
  return undefined;
}

// The lens record's static buffer (fact 'lens_record.static', src/lab/camapp.mjs S-LENS, which points the record at it
// and fills it), read at the port's place of E143's record pointer (LENS_RECORD_E143 0xa32caa8c): on the E144 family
// the lens driver's init points the record at a static buffer aligned to 64 bytes, `mov -64,d1; mov S,d0; add 63,d0;
// and d1,d0; mov d0,(W); mov d0,(record)` (E140 0x501d2284, S 0xa2682cc8, D), once on each of the ten E144-family
// and the three E118-family bodies with a lens mount (E140 and E142 0xa2682d00, E144 0xa25988c0, E134 0xa27cf940, X, a
// byte scan at each port's place), on none of the E143 family. The lab does not run that init. S-LENS had put E143's buffer (0xa3193780; E143's driver picks one of two
// slots of a run-time area at the lens's attach, 0x502b3c5f and 0x502b3c9e, D) in the pointer on every body: on E140
// the bytes there held a nonzero flag (the record's +35366) that sent S1's focal-length interpolation down the path
// that divides by zero (X). Returns the buffer's address, or null where no such init stores the pointer (the E143
// family, whose S-LENS keeps E143's buffer); throws for two.
const LENS_ALIGN = [0x85, 0xc0, 0xfc, 0xcc, null, null, null, null, 0x28, 0x3f, 0xf2, 0x04], LENS_ALIGN_SPAN = 24;
export function lensStatic(img, record) {
  const found = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0x81 || u32(img, p + 2) !== record) continue;
    for (let q = p - LENS_ALIGN_SPAN; q < p; q++) if (q >= 0 && bytesAt(img, q, LENS_ALIGN)) { found.push(((u32(img, q + 4) + 63) & ~63) >>> 0); break; }
  }
  if (found.length > 1) throw new Error(`lensStatic: ${found.length} aligned inits of the lens record pointer ${h8(record)}, want one`);
  return found[0] ?? null;
}

// The lens driver's attach and valid words on a build whose driver keeps two lenses' (fact 'lens.flags', and through
// bin/port.mjs the places of E143's flag bytes LENS_DRIVER_E143 flags.attach and flags.valid; src/lab/camapp.mjs
// S-LENS, which writes a 1 to each; docs/hle-gaps/4.4.md 4.4.8, 4.4.11). D, E118's addresses:
// - attach, the connection words: the first call of the record getter that getLensConnection's test calls
//   (lensRecordGetter, 0x5012eefb) is `exthu d0; add d0,d0; mov W,a0; movhu (d0,a0),d0; retf` (0x50126f64, W
//   0xa1c00364), and the getter answers lens 0's record only where lens 0's word is not 0
// - valid, the mount slots: the function that answers which lenses are mounted, 1 for lens 0 alone, 2 for lens 1 alone
//   and 3 for both, opens `movhu (S),d0; cmp 1,d0; bne; movhu (S+2),d0; cmp 0,d0; bne; mov 1,d0` (0x5012a866, S
//   0x6182d0cc), right after the slots' own getter, of the attach getter's form (0x5012a859)
// The form on E118, E122, E120, E133 and E130 (X, a byte scan of each expanded image: one slot function each); the
// other bodies with a lens mount keep a byte per lens (lensDriver), which the maps place. Returns {attach, valid}
// (lens 0's words), or null where the getter's first call is not of the form; throws where the slots are not read.
const LENS_WORD_GET = [0x1c, 0xe0, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x80, 0xde, 0x00, 0x00];
const LENS_SLOTS = [0xfc, 0xac, null, null, null, null, 0xa0, 0x01, 0xc9, 0x10, 0xfc, 0xac, null, null, null, null, 0xa0, 0x00, 0xc9, 0x06, 0x80, 0x01];
export function lensWords(img) {
  let p = lensRecordGetter(img), att;
  for (let k = 0; p !== undefined && k < 16 && att === undefined; k++) { const c = callAt(img, p); if (c) att = c.to; else p += insnLength(img[p], img[p + 1]); }
  if (att === undefined || !bytesAt(img, att, LENS_WORD_GET)) return null;
  const s = oneAt(img, LENS_SLOTS, 'lensWords', 'mount slot tests');
  if (s === null) throw new Error(`lensWords: a word per lens at ${h8(u32(img, att + 4))} and no mount slot test`);
  const valid = u32(img, s + 2), get = s - LENS_WORD_GET.length;
  if (u32(img, s + 12) !== valid + 2 || !bytesAt(img, get, LENS_WORD_GET) || u32(img, get + 4) !== valid) throw new Error(`lensWords: the mount slot test ${h8(0x50000000 + s)} does not follow its slots' getter`);
  return { attach: u32(img, att + 4), valid };
}

// The lens driver's aperture derive (fact 'lens.aperture', and through bin/port.mjs the place of E143's
// LENS_APERTURE_E143, src/lab/camapp.mjs LENS_DERIVE; docs/hle-gaps/4.4.md 4.4.10, 4.4.11): it clears a few words, takes
// the state block (0) and the zoom entry (2) from the driver's block getter and copies the live aperture (state +12) and
// the entry's two (+2, +4) to three halfwords that follow one another, `call P; mov a0,a2; add 12,a2; mov 2,d0; call P;
// movhu (a2),d0; mov 2,a1; movhu d0,(W); add a0,a1; movhu (a1),d0; add 6,a0; movhu d0,(W+2)` (E143 0x502a63db, W
// 0xa32ca5e6; E118 0x50127e12, W 0x6182d09c, D). Its entry is the `clr d0` of the stores to absolute words before the
// first call, after a return. One on each of the 16 bodies with a lens mount, none on E145, E129 and E132 (X, a byte
// scan). The maps had the E118 family's on another function (E118 0x501277fa, E122 0x50138857, E120 0x50125c59, D: it
// clears three words and stores a pointer). Returns the entry (disassembly notation), or null where none is found;
// throws for two, or where the opening is another.
const APERTURE_COPY = [0xf0, 0x62, 0x95, 0x02, 0xfc, 0x83, null, null, null, null, 0xf1, 0x71, 0xf0, 0x61, 0x20, 0x06, 0xfc, 0x83];
export function lensAperture(img) {
  const at = oneAt(img, APERTURE_COPY, 'lensAperture', 'aperture copies');
  if (at === null) return null;
  const second = [5, 7].find((n) => callAt(img, at - n)?.len === n), args = at - second - 5;
  const first = second === undefined || !bytesAt(img, args, [0x92, 0x22, 0x0c, 0x80, 0x02]) ? undefined
    : [5, 7].find((n) => callAt(img, args - n)?.len === n && callAt(img, args - n).to === callAt(img, at - second).to);
  let p = args - first;
  while (img[p - 6] === 0xfc && img[p - 5] >= 0x81 && img[p - 5] <= 0x83) p -= 6;        // mov, movbu, movhu d0,(abs32)
  if (first === undefined || u32(img, at + 18) !== u32(img, at + 6) + 2 || img[p - 1] !== 0x00 || !isRet(img, p - 4)) {
    throw new Error(`lensAperture: the copy at ${h8(0x50000000 + at)} has not the derive's opening`);
  }
  return 0x50000000 + p - 1;
}

// Where the lens driver's state block keeps the focus distance (fact 'lens.focus', src/lab/camapp.mjs LENS_FOCUS;
// docs/hle-gaps/4.4.md 4.4.9, 4.4.11): the driver's distance getter answers the record's +12, 0xffffffff at the top,
// and where no record is there the state block's own word, `clr d0; call G; cmp 0,a0; beq; mov (12,a0),d0; cmp -1,d0;
// bcs; mov -1,d0; bra; clr d0; call P; mov (n,a0),d0; ret`, G the record getter (lensRecordGetter), P the block getter
// (0: the state block) (D: E118 0x50149760, E120 0x50145c1f, E122 0x5015ad55, E143 0x502bc49f). n is 8 on each of the
// 16 bodies with a lens mount (X, a byte scan), the record being the block from +4 (the state commit). The drivers'
// own dumps name the word, from the record's +4 on: "L_OBJdst(mm)" for its +8 on E143 (0x501186d3, the load
// 0x501186e0), "L_OBJdst" on E118 (0x5013b2b5) and E122 (0x5014c134) (D). Returns n, or null where the build has no lens
// record; throws where the getter is not found or found twice.
const FOCUS_GET = [0xb0, 0x00, 0xc8, 0x0d, 0xf8, 0x00, 0x0c, 0xa0, 0xff, 0xc4, 0x11, 0x80, 0xff, 0xca, 0x0d, 0x00];
export function lensFocus(img) {
  const g = lensRecordGetter(img), found = [];
  if (g === undefined) return null;
  for (let o = img.indexOf(0xb0); o >= 0; o = img.indexOf(0xb0, o + 1)) {
    if (!bytesAt(img, o, FOCUS_GET) || ![5, 7].some((n) => callAt(img, o - n)?.len === n && callAt(img, o - n).to === g && img[o - n - 1] === 0x00)) continue;
    const q = o + FOCUS_GET.length, c = callAt(img, q);
    if (c && bytesAt(img, q + c.len, [0xf8, 0x00, null, 0xdf])) found.push(img[q + c.len + 2]);
  }
  if (found.length !== 1) throw new Error(`lensFocus: ${found.length} focus distance getters, want one`);
  return found[0];
}

// Where the exposure plan keeps Tv, Sv and Av (fact 'ae_plan', src/lab/camapp.mjs PLAN, S-EXPOSE's read of its result;
// docs/hle-gaps/4.4.md 4.4.10, 4.4.11): the plan's publish sets the property of each from its field, `movhu (n,a2),Dn`
// or `mov n,An; add a2,An; [mov An,(m,sp);] movhu (An),d0`, then `mov (W),a0; exth d0; mov d0,a1; mov ID,d0` (Sv's
// 0xc55a and Av's 0xa03a), and Tv's 0xa02a from the field where a test before it takes it, `beq; movhu (n,a2),Dn; exth
// Dn; mov Dn,a1` (D: E143 0x505989bb, 0x505989f2, 0x50598a30; E118 0x505bb826, 0x505bb85f, 0x505bb893). One publish on
// each of the 19 bodies (X, a byte scan): +6, +10 and +14 on E143 and most; +2, +6 and +10 on E118, E122 and E120; +4,
// +8 and +12 on E145, E129 and E132. Returns {tv, sv, av}; throws where one publish is not found.
const PLAN_IDS = { tv: 0xa02a, sv: 0xc55a, av: 0xa03a }, PLAN_SPAN = 0xe0, PLAN_TV_SPAN = 12;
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
    if (tv !== null) found.push({ at: o, fields: { tv, sv: field(s), av } });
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

// The writer of the AE result and where its record keeps each value (fact 'ae_result', src/lab/camapp.mjs S-EXPOSE;
// docs/hle-gaps/4.3.md 4.3.88): EXP's callback gives it the record of an evaluation and it sets eleven property objects,
// for each `movhu (n,Ar),d0; mov (W),a0; exth d0; mov d0,a1; mov ID,d0; clr d1; call SET`, the number of faces as a byte
// without the exth, Ar the record from its first instructions, `mov a0,Ar; mov a1,(4,sp)` (D: E143 0x50596187, E118
// 0x505b9845). One on each of the 19 bodies (X, a byte scan), Ar a3, on E129, E132 and E145 a2. The record has four
// forms: ESP at +2 and without faces at +128 on E143; at +4 and +130 on E144, E146, E147 and E148, whose record keeps
// a second ESP at +2; at +2 and +124 on the others, whose number of faces is at +204, on E129, E132 and E145 at +202.
// Returns {writer, and the offset of each of AE_RESULT_IDS}; throws where one writer is not found.
const AE_WRITER_SPAN = 0x140;
export function aeResult(img) {
  // the offset n the value of the object whose id load is at p comes from, or null
  const field = (p, r, byte) => {
    const q = p - (byte ? 8 : 9);
    if (!bytesAt(img, q, [0xfc, 0xa0, null, null, null, null, ...(byte ? [] : [0x18]), 0xf1, 0xe1])) return null;
    const op = (byte ? 0x40 : 0x60) | r;
    if (bytesAt(img, q - 4, [0xfa, op, null, null])) return img[q - 2] | img[q - 1] << 8;
    if (bytesAt(img, q - 3, [0xf8, op])) return img[q - 1];
    return bytesAt(img, q - 2, [0xf0, op]) ? 0 : null;
  };
  const load = (id) => [0xfc, 0xcc, id & 0xff, id >> 8, 0, 0, 0x04], found = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, load(AE_RESULT_IDS.spot))) continue;
    const entry = o - 14, r = img[entry] & 3;
    if (!bytesAt(img, entry, [0x90 | r, 0x47, 0x04]) || field(o, r, false) !== 0) continue;
    const set = callAt(img, o + 7)?.to, out = { writer: 0x50000000 + entry };
    for (const [name, id] of Object.entries(AE_RESULT_IDS)) {
      let at = null;
      for (let p = o; p < o + AE_WRITER_SPAN && at === null; p++) if (bytesAt(img, p, load(id)) && callAt(img, p + 7)?.to === set) at = p;
      const n = at === null || set === undefined ? null : field(at, r, name === 'faces');
      if (n !== null) out[name] = n;
    }
    if (Object.keys(AE_RESULT_IDS).every((k) => out[k] !== undefined)) found.push(out);
  }
  if (found.length !== 1) throw new Error(`aeResult: ${found.length} writers of the AE result, want one`);
  return found[0];
}

// EXP's metering job and its request (fact 'ae_meter', src/lab/camapp.mjs S-METER; docs/hle-gaps/4.3.md 4.3.88): CPU 2's
// function that makes the AE result's record from a frame's grid of brightness and its areas (E143 0x5058391c, E146
// 0x505630cf, E147 0x505733a9). Its four places are read by their bytes, each once on these three bodies and on none of
// the others (X, a byte scan), whose job has another form:
//   the job       `mov (a0),d0; cmp 1,d0; beq; jmp; mov 2,d0; mov d0,(a0)`, its state word's test (E143 0x5058392b),
//                 after the entry `movm; add -n,sp` and the load of the state's offset, before that of the record's;
//                 then CPU 2's three buffers' offset in the record, `add n,d0` after the record's own at +116 to +124
//   the request   the copy to the evaluation's arguments (E143 0x5058349b): the grid's cells and address, the areas,
//                 std, the grid's offset, the counts of the areas in use (faces' block + the load after it)
//   the zoom      `movhu (n,a2),d0; mov a3,a0; movhu d0,(12,sp)` (E143 0x505833d4)
//   an area       the offsets of its sums, geometry rows (+20) and gains (E143 0x50583f06): 16 rows lie between the
//                 rows' start and the gains, of 10 bytes on E143, 14 on E146 and E147, whose rows begin with the place
// black: the selection of the optical black, 16 bytes after the grid's address (D: E143 0x5058434b, E146 0x505645e9).
// Returns the offsets, or undefined where the body has no such job; throws where it has only a part of the four.
const METER_STATE = [0x70, 0xa0, 0x01, 0xc8, 0x05, 0xcc, null, null, 0x80, 0x02, 0x60];
const METER_FILL = [0x9a, null, 0xf1, 0x6a, 0xf8, 0x62, null, 0x97, 0xf0, 0x73, 0xf8, 0x62, null, 0x95, 0x12, 0xf8, 0x73, 0x02, 0xf8, 0x02, null, 0xf1, 0x7d,
  0xf8, 0x13, 0x04, 0x00, 0xf8, 0x13, 0x08, 0x70, 0xfa, 0xd2, null, null, 0xf8, 0x13, 0x0c, 0xfa, 0x44, null, null, 0x90, 0x10, 0xf1, 0x7c, 0xcd, null, null, null, null,
  0xf1, 0xe8, 0x95, 0x14, 0xf1, 0x7d, 0x2c, 0xb8, 0x00, 0xe8, 0x61, 0x70, 0x23, 0x28, 0xf8, 0x11, 0x04, 0xf8, 0x60, null, 0x85, null, 0xf8, 0x71, 0x0a, 0xf8, 0x60, null, 0xf8, 0x71, 0x0c,
  0xfa, 0x00, null, null, 0xf8, 0x71, 0x08];
// (after `mov FACES,a1`, the counts' place behind it an 8-bit or, on E147, a 16-bit immediate)
const METER_SPOTS = [[0x90, null], [0x24, null, null]].map((n) => [0xf1, 0x69, 0xf0, 0x41, ...n, 0xfa, 0x53, null, null, 0xf1, 0x74, 0xf8, 0x40, 0x01]);
const METER_ZOOM = [0xfa, 0x62, null, null, 0x9c, 0xf8, 0x93, 0x0c];
const METER_AREA = [0xf1, null, 0xfa, 0xc0, null, 0x00, 0x42, null, 0xf1, null, 0x28, 0x14, 0x42, null, 0xf1, null, 0xfa, 0xc0, null, 0x00, 0x42, null, 0xfa];
export function aeMeter(img) {
  const u16 = (o) => img[o] | img[o + 1] << 8, one = (pat, what) => oneAt(img, pat, 'aeMeter', what);
  const at = { state: one(METER_STATE, 'metering jobs'), fill: one(METER_FILL, 'copies of the metering request'), zoom: one(METER_ZOOM, 'reads of the metered zoom'), area: one(METER_AREA, 'readers of the metered areas') };
  if (at.state === null && at.fill === null) return undefined;
  const no = (what) => { throw new Error(`aeMeter: the metering job at ${h8(0x50000000 + (at.state ?? at.fill))} without ${what}`); };
  for (const [k, v] of Object.entries(at)) if (v === null) no(`its ${k}`);
  // the job: E143 loads an offset, `mov n,a0; add d3,a0`; E146 and E147 add it, `add n,d0`
  const first = (from, to, pats) => { for (let p = from; p < to; p++) for (const [pat, k] of pats) if (bytesAt(img, p, pat)) return u16(p + k); return null; };
  let entry = null;
  for (let p = at.state - 0x20; p < at.state; p++) if (bytesAt(img, p, [0xcf, 0xf0, 0xfa, 0xfe])) entry = p;
  if (entry === null) no('its entry');
  const own = [[[0x24, null, null, 0xf1, 0x6c], 1], [[0xfa, 0xc0, null, null, 0x42], 2]], after = at.state + METER_STATE.length;
  const state = first(entry, at.state, own), record = first(after, after + 0x10, own);
  let buffers = null;
  for (let p = after; p < after + 0x80 && buffers === null; p++) if (bytesAt(img, p, [0x28, 0x7c, 0x42])) buffers = first(p + 3, p + 0x18, [[[0xfa, 0xc0, null, null, 0x42], 2]]);
  if (state === null || record === null || buffers === null) no('its offsets');
  const f = at.fill, win = img[f + 1], cells = win + img[f + 6], grid = win + img[f + 20], std = METER_FILL.indexOf(0x60, 60) + 1;
  let spots = null;
  for (let p = f + METER_FILL.length; p < f + METER_FILL.length + 0x40 && spots === null; p++) {
    if (img[p] !== 0x25) continue;
    if (bytesAt(img, p + 3, METER_SPOTS[0])) spots = u16(p + 1) + img[p + 8];
    else if (bytesAt(img, p + 3, METER_SPOTS[1])) spots = u16(p + 1) + u16(p + 8);
  }
  if (img[f + 12] !== img[f + 6] + 2 || spots === null) no('the request it copies');
  const gains = img[at.area + 18], sums = img[at.area + 4], row = (gains - 20) / 16;
  if (!Number.isInteger(row) || row < 10 || sums !== gains + 8) no('the areas it reads');
  return { job: 0x50000000 + entry, state, record, buffers, std: img[f + std], cells, grid, black: grid + 16, areas: win + u16(f + 33), area: { row, gains, sums },
    zoom: u16(at.zoom + 2), offset: u16(f + METER_FILL.length - 5), spots };
}

// The event that ends a GUI animation (fact 'gui_events.animation_end', src/lab/camapp.mjs S-ANIMATION; docs/hle-gaps/
// 4.1.md 4.1.50, 4.4.md 4.4.11): the number the firmware's event-name table, {u32 number, u32 name} (src/lab/play.mjs
// EV_NAMES), gives "EVT_END_ANIMATION" (E118: the entry 0x60fa79f0, D). One string and one entry on each of the 19
// bodies, 0x9ac9 on all (X). Throws where there is not one.
export function animationEnd(img) {
  const { base } = imageBase(img), at = findString(img, 'EVT_END_ANIMATION', { nul: true, after: true });
  const entries = at.flatMap((o) => wordsOf(img, (base + o) >>> 0));
  if (entries.length !== 1) throw new Error(`animationEnd: ${entries.length} table entries name EVT_END_ANIMATION, want one`);
  return u32(img, entries[0] - 4);
}

// The IIC bus driver's completion waits (fact 'iic.waits', src/lab/play.mjs S-IICWAIT, which answers them at once as a
// bus with no device would): a blocking transfer is `mov C,a1; call S; call W`, S the transfer's start, which keeps
// the run-time callback C for the controller's completion, and W the wait for C's flag F with no timeout, `mov -1,d0;
// mov d0,(4,sp); movhu (F),d0; mov sp,a0; exth d0; add 8,a0; mov 1,d1; mov 1,a1; call OlyEvWt`; C sets F, `movhu
// (F),d0; mov 1,d1; exth d0; call` within IIC_CALLBACK_SPAN bytes of its entry (E145: the WHOAMI read of the compass,
// bus channel 5, `mov 0x60065d1f,a1; call 0x50044ae8; call 0x50044d60` at 0x50044c8c, C 0x50044cff, F (0x60041508),
// D; its start writes the controller at 0x9a200080..0x9a200094, X; E143's W 0x5004cbf6, C 0x5004cb95, F (0x60043086),
// D). One W on each of the 18 bodies but E134, which has another driver (its transfers send a message and wait inline,
// 0x50042df1, D): reached from 4 transfers on E145, 3 on E129 and E132, 2 on the others (X, a byte scan of each
// expanded image). Returns the waits found (disassembly notation), [] for none.
const IIC_WAIT = [0x80, 0xff, 0x42, 0x04, 0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x08, 0x85, 0x01, 0x95, 0x01];
const IIC_SET = [0x85, 0x01, 0x18], IIC_CALLBACK_SPAN = 0x30;
export function iicWaits(img) {
  const { base } = imageBase(img), waits = new Set();
  for (let p = img.indexOf(0xfc); p >= 0 && p + 6 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xdd) continue;                                           // mov imm32,a1
    const c = u32(img, p + 2) - base, s = callAt(img, p + 6), w = s && callAt(img, p + 6 + s.len);
    if (c < 0 || c >= img.length || !w || !bytesAt(img, w.to, IIC_WAIT) || !callAt(img, w.to + IIC_WAIT.length)) continue;
    const f = u32(img, w.to + 6);
    let sets = false;
    for (let q = c; q < c + IIC_CALLBACK_SPAN && !sets; q++) sets = img[q] === 0xfc && img[q + 1] === 0xac && u32(img, q + 2) === f && bytesAt(img, q + 6, IIC_SET) && !!callAt(img, q + 6 + IIC_SET.length);
    if (sets) waits.add(0x50000000 + w.to);
  }
  return [...waits].sort((a, b) => a - b);
}

// Where the touch panel's I2C write and read take their length (fact 'touch_args', src/lab/display.mjs tp_i2c_write
// and tp_i2c_read, src/lab/play.mjs S-TPREG), read at the port's places of E143's TOUCH_E143 functions: {sp: k}, the
// u16 at the entry's sp + k, or {reg: 'a1'}. The rule walks a function from its entry to its first ret or retf
// (`ret [regs],F`: the call frame F, its return address at the entry's sp + F), past an opening `add -X,sp`: a
// `movhu (N,sp),Dn` (f8 bc..bf N / fa bc..bf N16) at N - X > F loads a stack argument, the length, and every such load
// must agree. E143's write loads it at 20 (`add -252,sp; ... movhu (272,sp),d2` at 0x501e4e10, F 16) and its read
// takes it in a1 (`mov a1,a2` at 0x501e4f2e, then `mov a2,d2; exthu d2; mov d2,(4,sp)`, the transfer's length, at
// 0x501e4f75, D); the E144 driver's write at 24 (E142 0x5016c8bc: `add -268,sp; ... movhu (292,sp),d2`, F 16, a byte
// argument at 20) and its read at 40 (E142 0x5016cbe8: `movhu (40,sp),d0` at 0x5016cc87, F 36; a1 is a register
// byte, stored at (12,sp), D). E142's player wrote a1 = 6 zero bytes for a 1-byte read into a 12-byte frame and
// returned through the clobbered address to 0x60180000 (X). Found on the 13 bodies whose ports place the functions:
// as E143's on E146 and E147, at 24 and 40 on E144, E139, E137 and E142, at 152 and 36 on E134, E125, E129, E130,
// E132 and E133 (X, a walk at each port's places). A part is missing where the function at the place loads no stack
// argument and (a read) keeps no a1 at its entry (E140's write place 0x5016c56e, not checked as its driver's);
// throws where loads disagree or no ret follows within TOUCH_ARGS_SPAN bytes. The read's register address too
// (read_addr, touchAddr below).
const TOUCH_ARGS_SPAN = 0x400, TOUCH_KEEP = 8;
function touchLength(img, fn, read) {
  const e = fn - 0x50000000;
  let p = e, x = 0;
  if (img[p] === 0xf8 && img[p + 1] === 0xfe) x = -((img[p + 2] << 24) >> 24);
  else if (img[p] === 0xfa && img[p + 1] === 0xfe) x = -((img[p + 2] | img[p + 3] << 8) << 16 >> 16);
  const loads = [];
  let keep = false;
  for (let k = 0; p < e + TOUCH_ARGS_SPAN && !isRet(img, p); k++) {
    const op = img[p], o2 = img[p + 1];
    if (op === 0xf8 && (o2 & 0xfc) === 0xbc) loads.push(img[p + 2] - x);
    if (op === 0xfa && (o2 & 0xfc) === 0xbc) loads.push((img[p + 2] | img[p + 3] << 8) - x);
    if (k < TOUCH_KEEP && (op & 0xfc) === 0x94 && (op & 3) !== 1) keep = true;   // mov a1,An (An != a1)
    p += callAt(img, p)?.len ?? insnLength(op, o2);
  }
  if (!isRet(img, p)) throw new Error(`touchArgs: no return within 0x${TOUCH_ARGS_SPAN.toString(16)} bytes of ${h8(fn)}`);
  const args = [...new Set(loads.filter((n) => n > img[p + 2]))];
  if (args.length > 1) throw new Error(`touchArgs: ${h8(fn)} loads the u16 stack arguments ${args.join(', ')} (frame ${img[p + 2]}), want one`);
  if (args.length) return { sp: args[0] };
  return read && keep ? { reg: 'a1' } : undefined;
}
// The read's register address (read_addr, src/lab/play.mjs S-TPREG): the registers that hold its bytes, the high
// byte first. E143's read takes one byte in d1 (its length in a1); the E144 driver's (and E125's, E120's) opens with
// `mov a1,d0; movbu d0,(N,sp); movbu d1,(N+1,sp)` and sends the two as the address [d1, a1] (E144 0x5018adf5..0x5018adfa,
// the transfer's bytes at 0x5018ae80..0x5018ae8f; E142 0x5016cbea, E125 0x50185999, E120 0x502d9bd4, D): ['d1', 'a1'].
const TOUCH_ADDR16 = [0xf1, 0xd4, 0xf8, 0x92];
function touchAddr(img, read, len) {
  for (let p = read - 0x50000000, k = 0; k < TOUCH_KEEP && !isRet(img, p); k++, p += insnLength(img[p], img[p + 1])) {
    if (bytesAt(img, p, TOUCH_ADDR16) && bytesAt(img, p + 5, [0xf8, 0x96, img[p + 4] + 1])) return ['d1', 'a1'];
  }
  return len?.reg === 'a1' ? ['d1'] : undefined;
}
function touchArgs(img, write, read) {
  const w = write === null ? undefined : touchLength(img, write, false), r = read === null ? undefined : touchLength(img, read, true);
  const a = read === null ? undefined : touchAddr(img, read, r);
  return { ...(w !== undefined && { write_len: w }), ...(r !== undefined && { read_len: r }), ...(a !== undefined && { read_addr: a }) };
}

// The face plane's colour setter, display_vscdrv_extosd_cpdata_set(channel d0, index d1, word a0) (fact
// 'display.face_colour', and through bin/port.mjs the place of E143's FACE_COLOUR_SET_E143 0x501e061a, src/lab/camapp.mjs
// S-DISPFRAME, which the lab calls for each of the eight colours on both channels): where its trace "[DISP] <DRV>
// :display_vscdrv_extosd_cpdata_set CH=" is held, the entry of the function that loads it, `mov <name>,a0` (fc dc
// imm32) after `mov 3,d0` (entryOf, within FACE_COLOUR_SPAN bytes). Such a setter maps the channel first, prints the
// trace, then stores the word at 4 * index + 0x9c002e00 in the channel's bank (E137 0x50023161, its load 0x5002316b;
// E145 0x5016dc26, after a `ret`, its load 0x5016dc32, D), where E143's stores it untraced (0x501e061a, at 4 * index +
// 0x9bb80d00, D). The name is held once and loaded once on E134, E137, E125, E145, E133, E130, E129 and E132, and on
// none of the other ten (X, a byte scan of each expanded image); the entry is the port's place on E134, E137, E125,
// E129 and E132, and the maps placed none on E145, E133 and E130 (X). Returns the entry (disassembly notation), or
// undefined where the name is not held; throws for a name held or loaded twice, held and not loaded, or no entry.
const FACE_COLOUR_TRACE = '[DISP] <DRV> :display_vscdrv_extosd_cpdata_set CH=', FACE_COLOUR_SPAN = 0x20;
function faceColourSet(img) {
  const { base } = imageBase(img), at = findString(img, FACE_COLOUR_TRACE, { nul: true });
  if (!at.length) return undefined;
  const loads = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xdc && img[o - 2] === 0x80 && img[o - 1] === 0x03);   // mov 3,d0; mov <name>,a0
  if (at.length > 1 || loads.length !== 1) throw new Error(`faceColourSet: "${FACE_COLOUR_TRACE}" ${at.length} times, loaded ${loads.length} times, want one each`);
  const e = entryOf(img, loads[0], FACE_COLOUR_SPAN);
  if (e === undefined) throw new Error(`faceColourSet: no function entry within 0x${FACE_COLOUR_SPAN.toString(16)} bytes before the load at ${h8(0x50000000 + loads[0])}`);
  return 0x50000000 + e;
}

// The application's shooting service, entered and left (fact 'shooting', and through bin/port.mjs the places of E143's
// SHOOTING_START 0x50ae1124 and SHOOTING_END 0x50ad7e8a, src/lab/camapp.mjs S-RELSEQ): the load of each one's opening
// trace, `mov <name>,d0` (fc cc imm32) of "OlyHfwOpeShoot::startShootingService start" / "...::endShooting Service
// start" before `mov d0,(4,sp); clr d0; call` (E143 0x50ae1124 / 0x50ad7e8a, E139 0x5081c17b / 0x5081271b, E134
// 0x5084050b / 0x50836b06, D). Each name is held once and loaded once on each of the 18 expanded images; the sites are
// the port's places wherever its map placed one, and the map placed no start on E134, E125, E129, E132 and the E118
// family (X, a byte scan). The same for the application's through-image control OlyHfwOpeShoot::ctrlAutoThrough(ctrl)
// (auto_through, the place of E143's 0x50abd373, src/lab/camapp.mjs S-THROUGH, which reads ctrl in d0 at the entry),
// the function that loads "OlyHfwOpeShoot::ctrlAutoThrough() s ctrl[%d]": the entry of the function holding the load
// (entryOf, within SHOOTING_SPAN bytes; E143 0x50abd373, its load 0x50abd384; E145 0x506aad24, `mov d1,d2; mov d0,d3`
// and the trace prints d3, its load 0x506aad33, called from 0x506ecc3f, D). The name is held once and loaded once on
// each of the 18 expanded images; the entry is the port's place on every body whose map placed one, and the maps placed
// none on E145, E129, E132 and the E118 family (X, a byte scan). Returns {start, end, auto_through} (disassembly
// notation; a part missing where its name is not held); throws for a name held or loaded twice, held and not loaded, or
// an auto_through load with no entry.
const SHOOTING_TRACE = { start: 'OlyHfwOpeShoot::startShootingService start', end: 'OlyHfwOpeShoot::endShootingService start',
  auto_through: 'OlyHfwOpeShoot::ctrlAutoThrough() s ctrl[%d]' };
const SHOOTING_ENTRY = new Set(['auto_through']), SHOOTING_SPAN = 0x40;
export function shootingService(img) {
  const { base } = imageBase(img), out = {};
  for (const [k, name] of Object.entries(SHOOTING_TRACE)) {
    const at = findString(img, name, { nul: true });
    if (!at.length) continue;
    const sites = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc);                    // mov <name>,d0
    if (at.length > 1 || sites.length !== 1) throw new Error(`shootingService: "${name}" ${at.length} times, loaded ${sites.length} times, want one each`);
    const o = SHOOTING_ENTRY.has(k) ? entryOf(img, sites[0], SHOOTING_SPAN) : sites[0];
    if (o === undefined) throw new Error(`shootingService: no function entry within 0x${SHOOTING_SPAN.toString(16)} bytes before the load of "${name}" at ${h8(0x50000000 + sites[0])}`);
    out[k] = 0x50000000 + o;
  }
  return Object.keys(out).length ? out : undefined;
}

// What S-RELSEQ's rec view and self timer take from the application's shooting service (fact 'release', src/lab/camapp.mjs;
// docs/hle-gaps/4.3.md 4.3.83): cancel_recview, the load of cancelRecview's opening trace (`mov <name>,d0`, E143
// 0x50ad6a15), which the application calls to end a rec view; self_timer, the halfword its getSelfTimerCount answers
// with, the time left in ms: the one call before the load of the result's trace, `call F; mov d0,d2; mov <name>,d0`
// (E143 0x50adcf0b..0x50adcf13), of a getter `movhu (W),d0; retf` (fc ac W, de 00 00; E143 0x50ab57d7, W 0x6035ef3e;
// E144 0x50834e71, W 0x61e416fe; D). Each trace is held once and loaded once on each of the 19 expanded images (X, a
// byte scan). abort_timer: the camera application's own abort of a running timer, which MENU and OK call (X on E143,
// E144, E130 and E118): the one load of the name "abortSelfTimer" into a2 that a method's call follows, `mov <name>,a2;
// mov a2,a0; call; mov (a0),a1; mov (n,a1),a1` (E143 0x5107bbd2, E144 0x50d0a0b8; D). Returns {cancel_recview,
// abort_timer (disassembly notation), self_timer (run-time)}; undefined where neither trace is held; throws for a
// trace held or loaded twice, one alone, or another form at one of them.
const RELEASE_TRACE = { cancel_recview: 'OlyHfwOpeShoot::cancelRecview start', self_timer: '[FWK]getSelfTimerCount ret %d' };
const RELEASE_ABORT = 'abortSelfTimer', RELEASE_ABORT_CALL = [0x20, 0x0c, 0xf0, 0x04, 0xfa, 0x25];
export function releaseCalls(img) {
  const { base } = imageBase(img), site = {};
  for (const [k, name] of Object.entries(RELEASE_TRACE)) {
    const at = findString(img, name, { nul: true });
    if (!at.length) continue;
    const sites = loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc);                    // mov <name>,d0
    if (at.length > 1 || sites.length !== 1) throw new Error(`releaseCalls: "${name}" ${at.length} times, loaded ${sites.length} times, want one each`);
    site[k] = sites[0];
  }
  const held = Object.keys(site);
  if (!held.length) return undefined;
  if (held.length !== Object.keys(RELEASE_TRACE).length) throw new Error(`releaseCalls: only "${RELEASE_TRACE[held[0]]}" is held`);
  const o = site.self_timer, c = [7, 5].map((len) => callAt(img, o - 1 - len)).find((x, i) => x && x.len === [7, 5][i]);
  if (img[o - 1] !== 0x82 || !c || !bytesAt(img, c.to, [0xfc, 0xac]) || !bytesAt(img, c.to + 6, [0xde, 0, 0])) {
    throw new Error(`releaseCalls: no 'call F; mov d0,d2' of a halfword getter before ${h8(0x50000000 + o)}`);
  }
  const abort = findString(img, RELEASE_ABORT, { nul: true }).flatMap((at) => loadsOf(img, base + at))
    .filter((p) => bytesAt(img, p, [0xfc, 0xde]) && bytesAt(img, p + 6, [0x98, 0xdd]) && bytesAt(img, p + 12, RELEASE_ABORT_CALL));
  if (abort.length !== 1) throw new Error(`releaseCalls: "${RELEASE_ABORT}" loaded ${abort.length} times before a method's call, want one`);
  return { cancel_recview: 0x50000000 + site.cancel_recview, self_timer: u32(img, c.to + 2), abort_timer: 0x50000000 + abort[0] };
}

// The standby gate of OlyHfwOpeShoot::endShootingService on the bodies whose shooting phase is a word (fact
// 'shooting_end', src/lab/camapp.mjs S-SEQSTANDBY): the one call within SHOOTING_END_SPAN bytes after the function's
// opening trace (shootingService's end), before the load of the refusal it guards (0xf0000058, returned with the service
// left running), of a plain word getter `mov (W),d0; retf` (fc a4 W, de 00 00) followed by `cmp n,d0; beq`. E142
// 0x5076a800 calls 0x5074aab2 (the port's place of E143's phase query 0x50ab57e9; W 0x61fa748c) and wants 1, the
// number the sequence's standby stores there (its setter 0x5074b69a, trace "SEQ=%d"; CmpShc_ShootingSequenceBase at
// 0x508e63fd, D); the same form on E140, E137, E133, E130, E145, E129 and E132 (D, X: the rule on each image). The
// bodies whose query asks a sequence controller (E143 0x50ab57e9: E146, E147, E144, E148, E139, E134, E125) compare
// 101 and then 100, the query's answer with no controller, so their end passes without one (their
// compared word, the service's own, comes after the refusal); the E118 family's end asks no phase (D). Returns {gate:
// the call's return address, query, word, standby} (disassembly notation, W run-time), or undefined where there is no
// such call; throws for two.
const SHOOTING_END_SPAN = 0x100, END_REFUSED = 0xf0000058;
export function shootingEnd(img) {
  const end = shootingService(img)?.end;
  if (end === undefined) return undefined;
  const from = end - 0x50000000, got = [];
  for (let p = from; p < from + SHOOTING_END_SPAN && loadAt(img, p) !== END_REFUSED; p += insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p), q = c && p + c.len;
    if (!c || !bytesAt(img, c.to, [0xfc, 0xa4]) || !bytesAt(img, c.to + 6, [0xde, 0, 0])) continue;
    if (img[q] === 0xa0 && img[q + 2] === 0xc8) got.push({ gate: 0x50000000 + q, query: 0x50000000 + c.to, word: u32(img, c.to + 2), standby: img[q + 1] });
  }
  if (got.length > 1) throw new Error(`shootingEnd: ${got.length} compared word getters after ${h8(end)} (${got.map((g) => h8(g.gate)).join(', ')}), want one`);
  return got[0];
}

// The remaining-shots query (fact 'card.shots_query', and through bin/port.mjs the place of E143's SHOTS_QUERY_E143
// 0x50419164, src/lab/camapp.mjs S-CARD, which answers it in d0): the function the application's
// OlyHfwOpeShoot::getAvailableShootCount calls for the count, the callee of the call between the method's start and end
// traces ("OlyHfwOpeShoot::getAvailableShootCount start", "... end = available %d waitSave %d") that is followed by
// `movhu d0,(An)` (f0 70..73), the method's store of the count, but for a callee the method also calls right after a
// `mov imm,d0`: its settings read, through which the bodies with a gate read a kept count (E143 `mov 1436,d0; call
// 0x503c4ba8; movhu d0,(a3)` at 0x50ad89bf, taken where setting 477 is 1 and 484 is not 0, D; not taken in a session,
// X). The callee is a module request of one of three forms (D): the query proper on the E143 family and E144, E139,
// E134, E137 and E125 (E143 0x50419164, called at 0x50ad89d6 and 0x50ad8a51; it opens with the trace `mov 4,d0; mov
// 1,d1; mov 0x200f0,a0; call`, reads settings 1129 and 1134 and calls the count 0x50416d9a per slot); the module
// 0x2800c's three-argument wrapper of the count (`mov a0,a2; mov d1,d2; mov d0,d3; mov 4,d0; mov 1,d1; mov 0x2800c,a0`)
// on E142, E140 and E145 (E142 0x502c79db, called at 0x5076b263, calling the count 0x502d0a38) and on E133, E130, E129
// and E132 (E133 0x502dab10); a wrapper with no trace on the E118 family (E118 0x502c2877). Before this rule the place
// was the callee the store `mov d0,d2; mov -1,d0; call d16 [d2,d3],16; mov d2,(abs32)` follows: E143's 0x517fdb32
// stores the count to 0xa320c08c under the lock 0x517fddbc, a component whose init message is sent at 0x517ecc22,
// amid the Wi-Fi manager's app-protocol sequence (D), and which no session runs (X); on E142, E140 and E145 it calls
// the query proper (E142 0x502d2e89), which their application does not, so S-CARD answered nothing there, their count
// was the count function's own, 0, and the GUI's card-full test (E143 0x51055c38, through the HLS API 0x20116 whose
// handler calls the method) showed "Card Full" (X: S-CARD's hook counts per session; with this place E142, E140 and
// E145 ask it 27, 27 and 10 times and E142 and E140 show 999 shots). Each trace is held and loaded once on each of the
// 18 expanded images, and exactly one callee is left on each (X, a byte scan). Returns the entry (disassembly
// notation); throws for a trace not held or loaded once, or for none or two callees.
const SHOTS_TRACE = ['OlyHfwOpeShoot::getAvailableShootCount start', 'OlyHfwOpeShoot::getAvailableShootCount end = available %d waitSave %d'];
// mov imm8,d0 (80 xx), mov imm16,d0 (2c xx xx), mov imm32,d0 (fc cc imm32)
const movImmD0 = (img, p) => img[p] === 0x80 || img[p] === 0x2c || (img[p] === 0xfc && img[p + 1] === 0xcc);
export function shotsQuery(img) {
  const { base } = imageBase(img);
  const [from, to] = SHOTS_TRACE.map((name) => {
    const at = findString(img, name, { nul: true }), sites = at.length === 1 ? loadsOf(img, base + at[0]).filter((o) => img[o + 1] === 0xcc) : [];
    if (sites.length !== 1) throw new Error(`shotsQuery: "${name}" held ${at.length} times, loaded ${sites.length} times, want one each`);
    return sites[0];
  });
  const stored = new Set(), settings = new Set();
  for (let p = from, prev = -1; p < to; prev = p, p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
    const c = callAt(img, p);
    if (!c) continue;
    if (prev >= 0 && movImmD0(img, prev)) settings.add(c.to);
    if (img[p + c.len] === 0xf0 && (img[p + c.len + 1] & 0xfc) === 0x70) stored.add(c.to);
  }
  const q = [...stored].filter((t) => !settings.has(t));
  if (q.length !== 1) throw new Error(`shotsQuery: ${q.length} callees whose result getAvailableShootCount stores (${q.map((t) => h8(0x50000000 + t)).join(', ')}), want one`);
  return 0x50000000 + q[0];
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
const DETECT_TEST = [0x1c, 0xa0, 0x00, 0xc8, 0x05, 0xf8, 0xe6, 0x80];
const DETECT_FORM = [0x81, 0x1d, 0xa5, null, 0xc2, null, 0x1c, 0xe0, 0xfc, 0xdc, null, null, null, null, 0xf4, 0x80, 0xa0,
  0x02, 0xc8, null, 0xa0, 0x03];
export function cardDetect(img) {
  const tests = [];
  for (let o = img.indexOf(0xf8); o >= 0; o = img.indexOf(0xf8, o + 1)) {
    const at = o - 5;
    if (at < 7 || !bytesAt(img, at, DETECT_TEST)) continue;
    const c = [7, 5].map((n) => ({ n, c: callAt(img, at - n) })).find(({ n, c }) => c?.len === n);
    if (c) tests.push(c.c.to);
  }
  if (tests.length !== 1) throw new Error(`cardDetect: ${tests.length} card-present tests in the drive status, want one`);
  const t = tests[0];
  if (!bytesAt(img, t, DETECT_FORM)) throw new Error(`cardDetect: the test ${h8(0x50000000 + t)} is not the detect-state read`);
  return { table: u32(img, t + 10), drives: img[t + 3] };
}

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
const N4 = [null, null, null, null];
const SLOT_HELPER = [0x92, 0x1c, 0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x01, 0xc8, 0x0c, 0xca, 0x19, 0xfc, 0xcc, ...N4, 0xca, 0x08, 0xfc, 0xcc, ...N4,
  0xdd, ...N4, 0x00, 0x04, 0xca, 0x04, 0x80, 0x01, 0xa0, 0x00, 0xc8, 0x06, 0x80, 0x01, 0xca, 0x03, 0x00, 0xf0, 0x72, 0x80, 0x01, 0xdf, 0x20, 0x08];
const SLOT_DETECT = [0x82, 0x2c, 0x01, 0x13, 0xf8, 0x93, 0x04, 0x1e, 0x88, 0x3c, 0x50];
const SLOT_GIO_READ = [0xcd, null, null, 0xf0, 0x1c, 0xfa, 0xc8, 0xff, 0x00, 0xc9, 0x0a, 0xfc, 0xcc, 0xff, 0xff, 0x00, 0x00, 0xca, 0x1a, 0x81, 0xf8,
  0xc5, 0x18, 0xf8, 0xe1, 0x0f, 0x15, 0x55, 0xfc, 0xdc, ...N4, 0xf3, 0x84, 0xfa, 0xe0, 0xff, 0xff, 0x1c, 0xf0, 0xf0];
const SLOT_GIO_MAP = [0xf9, 0x15, 0x0c, 0xf1, 0xe7, 0xfc, 0xd3], SLOT_GIO_MAP_SPAN = 0x30;
const SLOT_PIN_READ = [0xf8, 0xfe, 0xfc, 0x1c, 0x54, 0xfc, 0xdc, ...N4, 0xf3, 0x00, 0xcd, null, null, 0x80, 0x14, 0xdf, 0x00, 0x04];
const SLOT_SHADOW = [0x14, 0x54, 0xfc, 0xdc, ...N4, 0xf3, 0x00, 0xf8, 0xc1, 0x03, 0xf2, 0xa6, 0xf2, 0x02], SLOT_SHADOW_SPAN = 0x50;
const SLOT_PORT = [0x93, 0xbf, 0x00, 0xc9, 0x05, 0xdf, 0xf0, 0x14, 0x8a, null, 0xf1, 0x5e, 0xf1, 0xe8, 0xf0, 0x60];
const SLOT_RECORD = [0x43, 0x08, 0x2c, null, null, 0xdd, ...N4, 0x00, 0x04, 0x83, 0x2c, null, null, 0xdd, ...N4, 0x00, 0x04, 0xf8, 0x93, 0x0c];
// E139's helper (`clr d0; retf`), E134's and E125's detect (the switch codes at +0x10 and +0x20, L's calls after them)
const SLOT_HELPER_NONE = [0x00, 0xde, 0x00, 0x00];
const SLOT_LEVEL = [0x1c, 0xa0, 0x02, 0xc8, null, 0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x01, 0xc8, 0x14, 0xca, null, 0x2c, null, null, 0xdd, ...N4,
  0xf0, 0x18, 0xa0, 0x00, 0xc9, null, 0xca, null, 0x2c, null, null, 0xdd, ...N4, 0xf0, 0x18, 0xa0, 0x00, 0xc9, null, 0x00, 0xca,
  null, 0x2c, 0x01, 0x13];
const SLOT_SHOTS_SPAN = 0x100, SLOT_SHOTS_IDS = 3;
export function cardSlots(img, command, { drives = 2, shots = null } = {}) {
  const rule = 'cardSlots', D = (o) => h8(0x50000000 + o);
  const scan = (form) => { const at = []; for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) at.push(o); return at; };
  if (drives < 2) return undefined;
  // the helpers of H's form (E143 has two: the write-protect read's, cardProtect below, reads pins 21 and 22 so)
  const helpers = new Set(scan(SLOT_HELPER));
  if (!helpers.size) return levelSlots(img, command, shots);
  const fns = scan(SLOT_DETECT).filter((o) => helpers.has(callAt(img, o + SLOT_DETECT.length)?.to));
  if (fns.length !== 1) throw new Error(`${rule}: ${fns.length} functions of the detect's form call a helper (${[...helpers].map(D).join(', ')}), want one`);
  const F = fns[0], H = callAt(img, F + SLOT_DETECT.length).to;
  const switches = [0x1f, 0x2f].map((k) => (img[F + k] === 0x2c ? img[F + k + 1] | img[F + k + 2] << 8 : null));
  if (switches.includes(null)) throw new Error(`${rule}: the detect ${D(F)} does not load its two switch codes at +0x1f and +0x2f`);
  const pins = slotPins(img, H, rule).map(({ word, bit }) => [word, bit]);
  const C = command - 0x50000000;
  if (!bytesAt(img, C, SLOT_PORT)) throw new Error(`${rule}: the SD command layer ${h8(command)} does not index its ports by a field of the command`);
  const rec = scan(SLOT_RECORD).filter((o) => callAt(img, o + 5).to === callAt(img, o + 16).to);
  if (rec.length !== 1) throw new Error(`${rule}: ${rec.length} functions of the record controller's card choice's form, want one`);
  const id = (o) => img[o] | img[o + 1] << 8;
  return { port: img[C + 9], detect: { fn: 0x50000000 + F, switches, pins }, record: { mode: id(rec[0] + 3), slot: id(rec[0] + 14) } };
}
// The pins of a helper of H's form (SLOT_HELPER at H, an offset): for port 0 and port 1 {word (its word of the body IO
// expander's input shadow), bit, pin (the expander's)}
function slotPins(img, H, rule) {
  const { base } = imageBase(img), D = (o) => h8(0x50000000 + o), word = (a) => u32(img, a - base);
  const gio = [u32(img, H + 14), u32(img, H + 22)], R = callAt(img, H + 26).to;
  if (!bytesAt(img, R, SLOT_GIO_READ)) throw new Error(`${rule}: ${D(R)} is not the GIO read`);
  const readers = u32(img, R + 30), M = callAt(img, R).to;
  let mapAt = -1;
  for (let o = M; o < M + SLOT_GIO_MAP_SPAN; o++) if (bytesAt(img, o, SLOT_GIO_MAP)) { mapAt = o; break; }
  if (mapAt < 0) throw new Error(`${rule}: the GIO code map ${D(M)} has no class table`);
  const map = u32(img, mapAt + SLOT_GIO_MAP.length);
  return gio.map((code, port) => {
    const cls = code >>> 24, pin = code & 0xffff;
    if (word(map + 12 * cls + 4) !== 0 || code >= word(map + 12 * cls + 8)) throw new Error(`${rule}: port ${port}'s GIO code ${h8(code)} is not a pin of a class without a board table (${h8(map)})`);
    const rd = word(readers + 4 * cls) - base;
    if (!bytesAt(img, rd, SLOT_PIN_READ)) throw new Error(`${rule}: class ${cls}'s reader ${D(rd)} is not the masked shadow read`);
    const mask = word(u32(img, rd + 7) + 4 * pin), P = callAt(img, rd + 13).to;
    let sh = -1;
    for (let o = P; o < P + SLOT_SHADOW_SPAN; o++) if (bytesAt(img, o, SLOT_SHADOW)) { sh = o; break; }
    if (sh < 0) throw new Error(`${rule}: ${D(P)} reads no input shadow`);
    const index = mask & 0xff ? 0 : mask & 0xff00 ? 1 : mask & 0xff0000 ? 2 : -1, bits = index < 0 ? 0 : (mask >>> (8 * index)) & 0xff;
    if (index < 0 || (bits & (bits - 1)) !== 0) throw new Error(`${rule}: port ${port}'s pin ${pin} has the mask ${h8(mask)}, not one bit of the shadow's three bytes`);
    return { word: (u32(img, sh + 4) + 4 * index) >>> 0, bit: Math.log2(bits), pin };
  });
}
// The card's lock switch (fact 'card.protect', absent where the rule reads none; src/lab/storage.mjs S-SDCARD's
// write-protect pins; docs/hle-gaps/4.8.md 4.8.50): the SD driver's write-protect read of a port, beside its detect
// (E143 0x508b01f7, E146 0x508c9ff3, E147 0x508ce817: `mov d0,d2; mov 2,d0; movhu d0,(4,sp); exthu d2; mov d2,d0; mov
// sp,a0; inc4 a0; call H`, then where H returns 0 `mov d2,d0; call B`, and 1 for an answer that is not 0). Its one
// caller (E143 0x508b360f, from sdmem's card init 0x508b2af7) puts the answer in bit 0 of the port's card info +8
// beside the card's own marks (the SD Status's card type, the CSD's PERM_ and TMP_WRITE_PROTECT), and sdmem's write
// commands end with 0x1410 where that bit is set (0x508b2323, 0x508b2189, D). Two forms (D):
// - E143, E146: H is a helper of the card detect's form (E143 0x508b0824) over the body IO expander's pins 21 and 22,
//   so B (`mov 1,d0`) is never asked: pins, each port's shadow word and bit, and expander, their numbers on the chip
// - E147: H is `clr d0; retf` and B (0x508cec25) reads a pin of the SoC for port 0 and answers 1 for any other:
//   `mov C,d0; mov d0,(A+4); mov (A),d0; mov 0x100,d1; and d0,d1`: pins [[A, 8]], expander null
// In both a pin that reads 1 is a protected card. E139, E140, E142, E144 and E148 have the same opening and H `clr d0`,
// then ask the GIO driver for a pin by its number (`mov N,d0` at +0x14: 9 and 94 on E139, 142 on E140 and E142, 99 on
// E144 and E148, D); the other eleven images have no such opening (X, a byte scan). Undefined for both.
const PROTECT_READ = [0x82, 0x80, 0x02, 0xf8, 0x93, 0x04, 0x1e, 0x88, 0x3c, 0x50], PROTECT_ELSE = [0x1c, 0xa0, 0x00, 0xc9, null, 0x88];
const PROTECT_PIN = [0x85, 0x01, 0x1c, 0xa0, 0x00, 0xc9, 0x19, 0xfc, 0xcc, ...N4, 0xfc, 0x81, ...N4, 0xfc, 0xa4, ...N4, 0x2d, 0x00, 0x01, 0xf2, 0x01, 0x84, 0x1c];
export function cardProtect(img) {
  const rule = 'cardProtect', D = (o) => h8(0x50000000 + o), fns = [];
  for (let o = img.indexOf(PROTECT_READ[0]); o >= 0; o = img.indexOf(PROTECT_READ[0], o + 1)) if (bytesAt(img, o, PROTECT_READ) && callAt(img, o + PROTECT_READ.length)) fns.push(o);
  if (!fns.length) return undefined;
  if (fns.length > 1) throw new Error(`${rule}: ${fns.length} functions of the write-protect read's form (${fns.map(D).join(', ')}), want one`);
  const F = fns[0], at = F + PROTECT_READ.length, H = callAt(img, at), fn = 0x50000000 + F;
  if (bytesAt(img, H.to, SLOT_HELPER)) {
    const pins = slotPins(img, H.to, rule);
    return { fn, pins: pins.map(({ word, bit }) => [word, bit]), expander: pins.map(({ pin }) => pin) };
  }
  if (!bytesAt(img, H.to, SLOT_HELPER_NONE)) throw new Error(`${rule}: the write-protect read ${D(F)} calls ${D(H.to)}, neither a pin helper nor one that answers 0`);
  const other = at + H.len, B = bytesAt(img, other, PROTECT_ELSE) ? callAt(img, other + PROTECT_ELSE.length) : null;
  if (!B) return undefined;                                                 // (E144's and its siblings': a GIO pin by number)
  const word = u32(img, B.to + 21);
  if (!bytesAt(img, B.to, PROTECT_PIN) || u32(img, B.to + 15) !== word + 4) throw new Error(`${rule}: the write-protect read ${D(F)} asks ${D(B.to)}, which is not the read of a pin's word`);
  return { fn, pins: [[word, 8]], expander: null };
}
// cardSlots' UI_IN forms (E139, E134, E125): the detect, the port index, and record by the remaining-shots query's
// settings (shots: fact card.shots_query, disassembly notation). Returns undefined where neither form is held
function levelSlots(img, command, shots) {
  const rule = 'cardSlots', D = (o) => h8(0x50000000 + o), id = (o) => img[o] | img[o + 1] << 8;
  const scan = (form) => { const at = []; for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) at.push(o); return at; };
  // E139's: the detect of E143's form with the helper that answers 0; E134's and E125's own
  const a = scan(SLOT_DETECT).filter((o) => { const c = callAt(img, o + SLOT_DETECT.length); return c && bytesAt(img, c.to, SLOT_HELPER_NONE); });
  const b = scan(SLOT_LEVEL);
  if (!a.length && !b.length) return undefined;
  if (a.length + b.length !== 1) throw new Error(`${rule}: ${a.length} detects of E143's form with a helper that answers 0 and ${b.length} UI_IN-level detects, want one`);
  const F = a.length ? a[0] : b[0], at = a.length ? [0x1f, 0x2f] : [0x0f, 0x1f];
  const switches = at.map((k) => (img[F + k] === 0x2c ? id(F + k + 1) : null));
  const levels = at.map((k) => callAt(img, F + k + 3)?.to);
  if (switches.includes(null) || levels[0] === undefined || levels[0] !== levels[1]) throw new Error(`${rule}: the detect ${D(F)} does not ask one level getter for two switch codes at +0x${at[0].toString(16)} and +0x${at[1].toString(16)}`);
  const C = command - 0x50000000;
  if (!bytesAt(img, C, SLOT_PORT)) throw new Error(`${rule}: the SD command layer ${h8(command)} does not index its ports by a field of the command`);
  // the settings the remaining-shots query loads, `mov ID,d0; call G` with one G, in first-load order
  if (shots === null) throw new Error(`${rule}: the UI_IN-level detect ${D(F)} needs the remaining-shots query for the save settings`);
  const ids = [], getters = new Set();
  for (let p = shots - 0x50000000, end = p + SLOT_SHOTS_SPAN; p < end && ids.length < SLOT_SHOTS_IDS; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) {
    const c = img[p] === 0x2c ? callAt(img, p + 3) : null;
    if (!c) continue;
    getters.add(c.to);
    if (!ids.includes(id(p + 1))) ids.push(id(p + 1));
  }
  if (ids.length !== SLOT_SHOTS_IDS || getters.size !== 1) throw new Error(`${rule}: the remaining-shots query ${h8(shots)} loads ${ids.length} settings through ${getters.size} getters within 0x${SLOT_SHOTS_SPAN.toString(16)} bytes, want ${SLOT_SHOTS_IDS} through one`);
  return { port: img[C + 9], detect: { fn: 0x50000000 + F, switches, pins: null }, record: { mode: ids[0], slot: ids[2] } };
}

// The movie record time's division by the movie info's frame rate (fact 'card.movie_rate'; bin/modelcheck.mjs
// CPU_FAULTS and test/test_cpufaults.mjs movieRateSession place A-CPU-DIV0's hit there, S-MOVRATE's until 2026-12-14):
// the movie time query (E143's MOVIE_TIME_QUERY 0x5042da58, the place E118 0x5051875a) fills the movie
// module's record time into its caller's struct through a function (E118 0x50535bf4) that opens `mov a0,a2; clr d2;
// cmp 0,a2; bne; mov E,d2` (E: its answer for no struct) and divides a frame count by the frame rate byte R without a
// test, `mov (W),d1; movbu (R),d0; divu d0,d1; mul 1000,d1` (0x50535c34..0x50535c42, D), the quotient stored at +20.
// The rate is the movie recorder's set-up's (0x50535c83, its +6), which runs on CPU 2 at a movie take's start or a
// movie's playback (docs/model-survey.md finding 59, D): until then it is 0 on the camera too, and the divide is the
// MN103's DIVU by 0 (emu/FIDELITY-NOTES.md 3.2). One such division on E118, none on the other 17 images (X, a byte
// scan: E122's and E120's record time multiplies a word by 1000 there). Returns {div (the divu), rate} or null where
// none; throws where the division is not in a function of that opening.
const MOVIE_RATE_DIV = [0xfc, 0xa8, null, null, null, null, 0xf2, 0x71, 0xfb, 0x15, 0xe8, 0x03];
const MOVIE_RATE_OPEN = [0x92, 0x08, 0xba, 0x00, 0xc9, 0x0a, 0xfc, 0xce], MOVIE_RATE_SPAN = 0x80;
export function movieRate(img) {
  const at = oneAt(img, MOVIE_RATE_DIV, 'movieRate', 'divisions by a frame rate byte');
  if (at === null) return null;
  for (let o = at; o > at - MOVIE_RATE_SPAN; o--) {
    if (bytesAt(img, o, MOVIE_RATE_OPEN)) return { div: 0x50000000 + at + 6, rate: u32(img, at + 2) };
  }
  throw new Error(`movieRate: the division by the frame rate at ${h8(0x50000000 + at)} has no opening within 0x${MOVIE_RATE_SPAN.toString(16)} bytes`);
}

// The deferred calls (board dpc, src/dev/dpc.mjs; fact 'dpc.init', src/lab/play.mjs H-DPCINIT): a post puts a call on
// its core's ring, enables the ring's IRQ for that core and writes 1 to the IRQ's trigger word, and the IRQ's handler
// runs the ring (E143 0x500503d4, IRQ 53; E132 0x5004a236: the ring 0x5004a34c, the enable 0x5004be41(29, core), the
// word 0x9b800030, D). The init, which the boot head calls before the kernel (E143 0x50050279 from 0x50000270, E132
// 0x5004a115 from 0x500002ea, D), clears the rings, writes 0 to the first two words, `mov d0,(W); mov d0,(W+4)`,
// attaches their IRQs on every core and disables them, then writes 0 to the other four, `mov d0,(W+8)` .. `(W+20)`,
// and attaches theirs on its own core, each IRQ loaded by `mov N,d0` before its attach (E143: W 0x9b880044, IRQs
// 53..58; E132: W 0x9b800030, IRQs 29..34, on three cores, D). The E118 family's init has four words, two of each kind:
// W 0x9b8000f4 and W+4 with IRQs 30 and 31 on every core, W+8 and W+12 with 32 and 33 on its own (E122 0x5005f419,
// E118 0x50061d01; its posts write 1 to them, E118 0x50061e42, and the handlers of 30 and 31 disable their IRQ, those
// of 32 and 33 write 0, 0x50061f37..0x50061fcb, as E143's, D). One such init on each of the 18 expanded images (X, a
// byte scan: W 0x9b880044 and IRQs 53..58 on the E143 family, W 0x9b8000f4 and 30..33 on the E118 family, W
// 0x9b800030 and 29..34 on the others). Returns {init (disassembly notation), triggers: W, irqs: the IRQs in their
// words' order}, or undefined where no init stores four or six words so and loads as many consecutive IRQs; throws
// for two, or one that no call enters.
const DPC_WORDS = 6, DPC_FORMS = [4, 6], DPC_SPAN = 0x180, MMIO = [0x90000000, 0xA0000000];
export function deferredCalls(img) {
  const store = (o, w) => img[o] === 0xfc && img[o + 1] === 0x81 && u32(img, o + 2) === w;
  const found = [];
  for (let p = img.indexOf(0xfc); p >= 0 && p + 12 <= img.length; p = img.indexOf(0xfc, p + 1)) {
    const w = u32(img, p + 2);
    if (img[p + 1] !== 0x81 || w < MMIO[0] || w >= MMIO[1] || !store(p + 6, w + 4) || store(p - 6, w - 4) || store(p + 12, w + 8)) continue;
    // the run of the other words' stores, from W+8: four on the E143 and E144 families, two on the E118 family's
    let q = p + 12;
    const end = Math.min(img.length, p + DPC_SPAN);
    while (q + 12 <= end && !(store(q, w + 8) && store(q + 6, w + 12))) q++;
    if (q + 12 > end) continue;
    let k = 2;
    while (k < DPC_WORDS - 2 && store(q + 6 * k, w + 8 + 4 * k)) k++;
    // the IRQs: the operands of `mov imm8,d0` (80 NN) from the first store to the init's return, in first-load order
    const irqs = [];
    let r = p;
    for (; r - p <= DPC_SPAN && (r < q + 6 * k || !isRet(img, r)); r += callAt(img, r)?.len ?? insnLength(img[r], img[r + 1])) {
      if (img[r] === 0x80 && !irqs.includes(img[r + 1])) irqs.push(img[r + 1]);
    }
    // the words' IRQs are as many consecutive lines (E143 53..58, E132 29..34, E122 30..33, D)
    if (r - p <= DPC_SPAN && irqs.length === 2 + k && DPC_FORMS.includes(irqs.length) && irqs.every((n, i) => n === irqs[0] + i)) found.push({ p, w, irqs });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`deferredCalls: ${found.length} trigger inits (${found.map((f) => h8(0x50000000 + f.p)).join(', ')}), want one`);
  const { p, w, irqs } = found[0], init = entryOf(img, p, DPC_SPAN);
  if (init === undefined) throw new Error(`deferredCalls: the trigger init's stores at ${h8(0x50000000 + p)} have no entry a call reaches`);
  return { init: 0x50000000 + init, triggers: w, irqs };
}
// The queue bind tables' init (H-QUEUEBIND, src/lab/display.mjs boot_time; docs/hle-gaps/4.6.md 4.6.20): the call the
// boot makes between its marks "QIS" and "QIE" at stage 0_3..0_l, `mov QIS,a0; call MARK; call INIT; mov QIE,a0` (E143
// 0x50023f85..0x50023f99: INIT 0x5002bfb9, D). The mark string is found in the block (once, NUL-ended, on every unpacked
// body), its one `mov imm32,a0` (fc dc) gives the site and the second call after it the init. Two forms (D): the E143
// and E144 families' sets the per-CPU pointers of the queue-to-flag records (`call GETTER; mov a0,(PTR)` per CPU, then
// `ret`: E143 0x5002bfb9, four, PTR 0xa3258350..5c; E144 0x50030320, three, PTR 0xa2627690..98), which OlyQeWr and the
// bind (E143 0x5002c246, 0x5002c285) read; E134's, E125's and the E118 family's clears the bound flag word (+4) of 255
// 12-byte records for each of three CPUs of a fixed array (`clr d1; mov BASE+4,a1; ...; add 3060,a1; cmp 3,d1`: E134
// 0x500302c9, E129 0x5003133b, E118 0x5004827f), where their binds index the array itself (E129 0x50031600: BASE
// 0xa2ac1700 + 3060 x the id's bits 12..14). Returns {init, site, form: 'pointers' | 'clear', ptrs (the pointers' words,
// form 'pointers'), base (the first cleared word, form 'clear')}, disassembly notation and words; undefined where the
// block has no "QIS" mark; throws where the mark's site or the init has neither form.
const QIS_MARK = 'QIS';
export function queueBindInit(img) {
  const rule = 'queueBindInit', D = (o) => h8(0x50000000 + o);
  const at = findString(img, QIS_MARK, { nul: true, after: true });
  if (!at.length) return undefined;
  if (at.length !== 1) throw new Error(`${rule}: ${at.length} "${QIS_MARK}" marks, want one`);
  const { base } = imageBase(img), sites = loadsOf(img, base + at[0]).filter((p) => img[p + 1] === 0xdc);
  if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} loads of the mark ${h8(base + at[0])} into a0, want one`);
  const site = sites[0], mark = callAt(img, site + 6), call = mark && callAt(img, site + 6 + mark.len);
  if (!mark || !call) throw new Error(`${rule}: the mark's load at ${D(site)} is not followed by two calls`);
  const o = call.to;
  if (img[o] === 0xcd) {
    const ptrs = [];
    let p = o;
    for (; img[p] === 0xcd && img[p + 5] === 0xfc && img[p + 6] === 0x80; p += 11) ptrs.push(u32(img, p + 7));
    if (!ptrs.length || !isRet(img, p) || ptrs.some((w, i) => w !== ptrs[0] + 4 * i)) throw new Error(`${rule}: the init ${D(o)} (called at ${D(site + 6 + mark.len)}) has the getter form only in part`);
    return { init: 0x50000000 + o, site: 0x50000000 + site + 6 + mark.len, form: 'pointers', ptrs };
  }
  if (bytesAt(img, o, [0x04, 0xfc, 0xdd]) && bytesAt(img, o + 7, [0x00, 0x94, 0xdb, 0x08, 0x68, 0x40, 0x20, 0x0c, 0xfa, 0xc8, 0xff, 0x00, 0xd4, 0x44, 0xfa, 0xd1, 0xf4, 0x0b, 0xa5, 0x03])) {
    return { init: 0x50000000 + o, site: 0x50000000 + site + 6 + mark.len, form: 'clear', base: u32(img, o + 3) };
  }
  throw new Error(`${rule}: the init ${D(o)} (called at ${D(site + 6 + mark.len)}) has neither form`);
}

// The live view's image area on the display as the application computes it (src/lab/lvarea.mjs; docs/hle-gaps/4.9.md
// 4.9.8; D, the addresses E143's). CapHis asks DISPLAY cmd 13 for a histogram of the live view's image: 0x50bb6092
// takes the display's image view from its display component (the virtual at +24 of the object at +280: 0x50d85921(d0
// the area, a1 {width, height}, d1 {ratio}); CapHis is the only reader followed), fits the aspect ratio into it
// (0x50bb6a08, `fit` below) and centres the result. Two forms, each found once or not at all (no more than one, else a
// throw):
// - fit (0x50bb6a08, on all 19 images read, the E118 family's too): `mov d1,d2; mov a1,(4,sp); mov d0,d3; mov a0,a3;
//   mov d2,a0; mov (a0),d0; cmp 0,d0; bne; mov (280,a3),a0`, and at +0x37 `cmp 2,d1; bne; mov ID,d0; call GETTER`: the still
//   aspect's property (269 MODE_ASPECT_RATIO; the E118 family 270) and the property getter;
// - view (0x50d85921, the `movm` its virtual call enters, five bytes before `mov d1,a3; mov a1,(24,sp); mov d0,d3; mov
//   a0,a2; call; cmp 0,d0; beq`), and in it `cmp 32,d0; bne; mov a2,a0; call STYLE; cmp 0,d0; beq; mov sp,a2; add N,a2;
//   mov 4,d0; mov a2,a0; call CORNERS`: on the EVF (32) with the finder style that leaves room for the shooting data
//   (STYLE 0x50d85a63) the view is record 4 of the layout table (CORNERS 0x503e42e0), else the whole display.
// The eight bodies E143, E146, E147, E139, E140, E142, E144 and E148 hold that view. The other eleven hold it in an
// older form (AREA_VIEW_8), the same virtual at +24 of the same component's vtable (D: E118 0x5092995d, the vtable
// 0x60a5aca8; E125 0x50a57d36; E134 0x50ad5dfb), whose EVF is the device 8: `movm; add -N,sp; mov d1,a3; mov a1,Dn`
// and within AREA_VIEW_SPAN bytes `cmp 8,Dn; bne; mov a2,a0; call STYLE` and the same reads of record 4. A few other
// functions open so; none has that branch. An image holds one view, of one form.
// Returns {fit, view, style, corners, getter, aspect, finder} (disassembly notation; aspect and finder the ids of the
// two properties, finder MODE_FINDER_STYLE_MENU, `mov ID,d0; call; cmp 1,d0; beq; cmp 2,d0; bne` in STYLE), undefined
// without a view
const AREA_FIT = [0x86, 0x47, 0x04, 0x83, 0x93, 0xf1, 0xe8, 0x70, 0xa0, 0x00, 0xc9, 0x12, 0xfa, 0x23, 0x18, 0x01];
const AREA_FIT_ASPECT = [0xa5, 0x02, 0xc9, 0x0c, 0x2c, null, null, 0xdd];
const AREA_VIEW = [0xcf, 0xf0, 0xf8, 0xfe, null, 0xf1, 0xe7, 0x47, 0x18, 0x83, 0x92, 0xdd, null, null, null, null, null, null, 0xa0, 0x00, 0xc8];
const AREA_VIEW_EVF = [0xa0, 0x20, 0xc9, null, 0x98, 0xcd, null, null, null, null, 0xa0, 0x00, 0xc8, null, 0x3e, 0x22, null, 0x80, 0x04, 0x98, 0xdd];
const AREA_VIEW_8 = [0xcf, 0xf0, 0xf8, 0xfe, null, 0xf1, 0xe7, 0xf1], AREA_VIEW_SPAN = 0x60;
// (the device in d0 or d2: cmp 8,d0 on seven bodies and E134, cmp 8,d2 on the E118 family)
const AREA_VIEW_EVF_8 = [[0xa0, 0x08], [0xaa, 0x08]].map((cmp) => [...cmp, ...AREA_VIEW_EVF.slice(2)]);
const AREA_STYLE = [0x2c, null, null, 0xdd, null, null, null, null, null, null, 0xa0, 0x01, 0xc8, null, 0xa0, 0x02, 0xc9];
export function liveArea(img) {
  const rule = 'liveArea', D = (o) => h8(0x50000000 + o);
  const find = (pat, from, to) => { const out = []; for (let p = img.indexOf(pat[0], from); p >= 0 && p < to; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) out.push(p); return out; };
  // each view with its EVF branch's place
  const evfOf = (v, forms) => forms.flatMap((f) => find(f, v, v + AREA_VIEW_SPAN));
  const views = [...find(AREA_VIEW, 0, img.length).map((v) => [v, evfOf(v, [AREA_VIEW_EVF])]),
    ...find(AREA_VIEW_8, 0, img.length).map((v) => [v, evfOf(v, AREA_VIEW_EVF_8)]).filter(([, evf]) => evf.length)];
  if (!views.length) return undefined;
  const fits = find(AREA_FIT, 0, img.length);
  if (views.length !== 1 || fits.length !== 1) throw new Error(`${rule}: ${views.length} view getters (${views.map(([v]) => D(v))}) and ${fits.length} aspect fits (${fits.map(D)}), want one of each`);
  const [[view, evf]] = views, [fit] = fits, ids = find(AREA_FIT_ASPECT, fit, fit + 0x60);
  if (ids.length !== 1 || evf.length !== 1) throw new Error(`${rule}: ${ids.length} reads of the aspect's property in ${D(fit)} and ${evf.length} EVF branches in ${D(view)}, want one of each`);
  const n = (o) => 0x50000000 + callAt(img, o).to, style = n(evf[0] + 5), menu = find(AREA_STYLE, style - 0x50000000, style - 0x50000000 + 0x40);
  if (menu.length !== 1) throw new Error(`${rule}: ${menu.length} tests of the finder style in ${h8(style)}, want one`);
  return { fit: 0x50000000 + fit, view: 0x50000000 + view, style, corners: n(evf[0] + 20), getter: n(ids[0] + 7),
    aspect: img[ids[0] + 5] | img[ids[0] + 6] << 8, finder: img[menu[0] + 1] | img[menu[0] + 2] << 8 };
}

// The part of the sensor the live view shows (src/lab/lvarea.mjs lvWindow; docs/hle-gaps/4.2.md 4.2.12; D, the addresses
// E143's): magnify's area and the Digital Tele-converter's ratio. Undefined for the half an image has no form of; a form
// found twice throws.
// magnify, four forms:
// - store: the capture driver keeps what the application's setMagnifyAfFrame hands it (0x50418dab -> 0x503a04da ->
//   0x50599836): `movbu d2,(ON); movhu d3,(X); mov a2,d0; movhu d0,(Y); mov a3,d0; movhu d0,(RATE); ret` (0x50599874; ON
//   0x62abdb38, X, Y and RATE the halfwords at +2, +4, +6);
// - unit: that driver's conversion of X and Y into the sensor's pixels (0x50572c7c): X * 5184 / 200 + 2592 and Y * 3888 /
//   200 + 1944, that is the area's middle in half percents of the whole frame from its middle: a `mov 200,dn` with the
//   products `udf00 W` and `udf00 H` (W : H 4 : 3) within 40 bytes;
// - shown: the word the LiveViewZoomController sets to 1 once it gave the through image its rate (setZoomImage 0x50c82d45:
//   `exthu d2; mov 1,d0; call SET; mov 1403,d0; mov d2,d1; call`, 0x50c82df1; SET 0x50ab5f9a `mov d0,(WORD); retf`) and to
//   0 where the area's frame alone is shown (0x50c82e98) or magnify ends (0x50c82d1a). The store does not tell the two
//   apart: it is on from the first press.
// E118, E120 and E122 (docs/model-survey.md finding 187) move the area and change its rate without telling that driver
// (its words are the first press's until setMagnifyAfFrame runs again, X, E118) and keep all three in settings, which
// the application reads for the through image: `settings` in the answer, not the words:
// - shown (979, 961 and 1207): `exthu d2; mov ID,d0; mov 1,d1; call; mov ID,d0; mov 1,d1; call` (E118 0x508001c1, E120
//   0x507ac16e, E122 0x507efd5a), cleared where it reads 1 at the end and at the area's frame (E118 0x50800109,
//   0x5080022a);
// - at (336 on the three): the middle, X in the high half and Y in the low, `mov ID,d0; call GET; mov d0,d1; lsr 16,d1;
//   movhu d1,(a3); movhu d0,(2,a3)` (E118 0x507966c8, E120 0x50742dac, E122 0x507872be);
// - rate (156 on the three): what setMagnifyAfFrame hands the driver with that middle, `mov ID,d0; call GET; mov
//   a2,a0; mov 4,d1; mov d0,d2; clr d0; call` (E118 0x5079241f and five more, all of one ID).
// On E118 a movie, and a word of the capability's object (+312), have the middle kept elsewhere (0x5079666f,
// 0x5079669d): not read.
// tele (0x50bcde95): `mov ON,d0; call GET; cmp 1,d0; bne; mov RATIO,d0; call GET; cmp 100,d0; bls; mov 1,d0; bra; clr d0`:
//   whether the converter is on, by the settings 34 and 33, the second its ratio in percent (0x50bd300c); once on every
//   image (on E139, E144 and E148 in a container of the block, as `shown`: the run-time image has them). GET's inner
//   function (0x503ee3c8) asks two others for the camera state a setting is kept in, its kind and its index there:
//   `mov d2,d0; mov sp,a0; inc4 a0; call KIND; mov d0,d3; mov d2,d0; call INDEX` (0x503ee3e5: 0x503ee4f0, 0x503ee740),
//   once in its first 64 bytes: a write of the setting is a write of that state
// Returns {magnify: {on, x, y, rate, shown, unit: 200} or {settings: {shown, at, rate}, unit: 200}, tele: {active,
// get, kind, index, on, ratio}} (run-time addresses of the words; disassembly notation for the functions; the ids of
// the settings)
const ZOOM_STORE = [0xfc, 0x8a, null, null, null, null, 0xfc, 0x8f, null, null, null, null, 0xf1, 0xd8, 0xfc, 0x83, null, null, null, null,
  0xf1, 0xdc, 0xfc, 0x83, null, null, null, null, 0xdf, 0xf0];
const ZOOM_SHOWN = [0x1e, 0x80, 0x01, 0xdd, null, null, null, null, 0x00, 0x00, 0x2c, null, null, 0x89, 0xdd];
const ZOOM_SETTING = [0x1e, 0x2c, null, null, 0x85, 0x01, 0xdd, null, null, null, null, 0x00, 0x04, 0x2c, null, null, 0x85, 0x01, 0xdd];
const ZOOM_AT = [0x2c, null, null, 0xdd, null, null, null, null, 0x00, 0x04, 0x81, 0xf8, 0xc5, 0x10, 0xf0, 0x77, 0xf8, 0x73, 0x02];
const ZOOM_RATE = [0x2c, null, null, 0xdd, null, null, null, null, 0x00, 0x04, 0x98, 0x85, 0x04, 0x82, 0x00, 0xdd];
const ZOOM_UNIT = 200, ZOOM_TELE = [0x80, null, 0xdd, null, null, null, null, 0x00, 0x04, 0xa0, 0x01, 0xc9, null,
  0x80, null, 0xdd, null, null, null, null, 0x00, 0x04, 0xa0, 0x64, 0xc7, null, 0x80, 0x01, 0xca, 0x03, 0x00];
export function liveZoom(img) {
  const rule = 'liveZoom', D = (o) => h8(0x50000000 + o), u16 = (b, o) => b[o] | b[o + 1] << 8;
  // the one place of a form, looked for by the byte at `by`; undefined for none
  const one = (what, pat, by, also = () => true) => {
    const out = [];
    for (let p = img.indexOf(pat[by], by); p >= 0; p = img.indexOf(pat[by], p + 1)) if (bytesAt(img, p - by, pat) && also(p - by)) out.push(p - by);
    if (out.length > 1) throw new Error(`${rule}: ${out.length} places of the form ${what} (${out.map(D)}), want one`);
    return out[0];
  };
  const store = one('store', ZOOM_STORE, 13, (o) => [8, 16, 24].every((k, i) => u32(img, o + k) === u32(img, o + 2) + 2 * (i + 1)));
  // the products `udf00 imm16,dn` within 40 bytes of the divisor
  const products = (o) => { const out = []; for (let p = o - 40; p < o + 40; p++) if (img[p] === 0xfb && img[p + 1] < 4 && p + 4 <= img.length) out.push(img[p + 2] | img[p + 3] << 8); return out; };
  const unit = [0x2c, 0x2d, 0x2e, 0x2f].map((op) => one('unit', [op, ZOOM_UNIT, 0x00], 1,
    (o) => { const n = products(o); return n.some((w) => w > 1024 && w % 4 === 0 && n.includes(w / 4 * 3)); })).filter((o) => o !== undefined);
  if (unit.length > 1) throw new Error(`${rule}: ${unit.length} places of the form unit (${unit.map(D)}), want one`);
  const shown = one('shown', ZOOM_SHOWN, 13), set = shown === undefined ? null : callAt(img, shown + 3).to;
  if (set !== null && !(img[set] === 0xfc && img[set + 1] === 0x81 && img[set + 6] === 0xde)) throw new Error(`${rule}: ${D(set)}, called at ${D(shown + 3)}, does not store one word`);
  const setting = set !== null ? undefined : one('setting', ZOOM_SETTING, 18, (o) => u16(img, o + 2) === u16(img, o + 14));
  const ids = (pat) => { const out = new Set(); for (let p = img.indexOf(pat[0]); p >= 0; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) out.add(u16(img, p + 1)); return [...out]; };
  let area = null;
  if (set !== null) { if (store !== undefined) area = { on: u32(img, store + 2), x: u32(img, store + 8), y: u32(img, store + 16), rate: u32(img, store + 24), shown: u32(img, set + 2) }; }
  else if (setting !== undefined) {
    const at = one('at', ZOOM_AT, 11), rate = ids(ZOOM_RATE);
    if (at === undefined || rate.length !== 1) throw new Error(`${rule}: a setting for the picture (${D(setting)}), ${at === undefined ? 'none' : 'one'} for the area's middle and ${rate.length} for its rate (${rate}), want one of each`);
    area = { settings: { shown: u16(img, setting + 2), at: u16(img, at + 1), rate: rate[0] } };
  }
  const tele = one('tele', ZOOM_TELE, 23), get = tele === undefined ? null : [2, 15].map((k) => callAt(img, tele + k).to);
  if (get !== null && get[0] !== get[1]) throw new Error(`${rule}: ${D(tele)} reads its two settings with ${get.map(D)}`);
  const state = [];
  if (get !== null) {
    const inner = callAt(img, get[0] + 1)?.to ?? -1;
    for (let p = inner; inner >= 0 && p < inner + 64; p++) {
      if (!bytesAt(img, p, [0x88, 0x3c, 0x50])) continue;
      const kind = callAt(img, p + 3), index = kind && bytesAt(img, p + 3 + kind.len, [0x83, 0x88]) ? callAt(img, p + 5 + kind.len) : null;
      if (index) state.push([kind.to, index.to]);
    }
    if (state.length !== 1) throw new Error(`${rule}: ${state.length} pairs of state calls in ${D(get[0])}, want one`);
  }
  return {
    magnify: area === null || !unit.length ? undefined : { ...area, unit: ZOOM_UNIT },
    tele: get === null ? undefined : { active: 0x50000000 + tele, get: 0x50000000 + get[0], kind: 0x50000000 + state[0][0], index: 0x50000000 + state[0][1], on: img[tele + 1], ratio: img[tele + 14] },
  };
}

// The shooting component's part in magnify (S-LVMAGNIFY, src/lab/lvmagnify.mjs; docs/model-survey.md finding 187; D,
// the addresses E143's, E118's in brackets). OlyHfwOpeShoot sends the component five requests, each built by a
// constructor of its own (`mov ID,d0; movhu d0,(4,a0)`, the arguments at +32 and +36), and the component hands them to
// CtrLVZoomController (its functions' traces "(CMP)startZoomFrame", "(CMP)endZoomFrame", "(CMP)setThroughTypeZoom",
// "(CMP)zoomThrough" and "(CMP)scrollZoomThrough" are loaded at 0x50cba488, 0x50cb9966, 0x50cba162, 0x50cbae20 and
// 0x50cba8b9 [0x50826cdf, 0x50826284, 0x508269b9, 0x5082754d and 0x50827108]):
// - ids: start (966 [16433], startZoomFrame), end (967, endZoomFrame), through (968, zoomThrough: the rate's index) and
//   type (989 [16457], setThroughType) by the function's own trace, whose request's constructor is the first call after
//   the first `calls (a1)` behind the trace's load; scroll (969: the direction, a pointer) is through's id + 1, the one
//   constructor that stores it with two arguments (0x50ac105c);
// - instance: the controller's getter with its word (0x50c641be, 0x603645bc [0x507e2acd, 0x615e2614]): `mov (WORD),d1;
//   cmp 0,d1; bne; mov 196,d0` and the allocation of 196 bytes, a0 the parent (stored, 0 taken);
// - create: its createLiveViewParts() (0x50c64040 [0x507e294f]), called by one method of its own (at [0x507e31dd]),
//   which joins the controller's parts to the capability: `call PARTS; mov a0,(188,a2); mov (192,a2),a1; call; clr d0; clr d0;
//   ret`; until then the word at +188 is 0 and every method works on a null capability;
// - normal, frame, zoom, rate, scroll: its methods, each `mov N,d0; call REQUEST; mov a2,a0; call TABLE; asl 3,d0`
//   with N 1 to 5 (0x50c640dc, 0x50c64076, 0x50c64143, 0x50c63fd5, 0x50c64310 [0x507e29eb, 0x507e2985, 0x507e2a52,
//   0x507e28e4, 0x507e2c1f]): zoom and rate take the rate's index in d0, scroll the direction and the pointer in a1;
// - mode: `mov (188,a0),a0; mov (a1),d0; call` (0x50c6438a [0x507e2c99]), which stores who asked, 1 for these requests;
// - state: the state word of the through image's capability CapThr_ThroughImage (0x60362b38 [0x615e1d70]), the last
//   word its setCapThrState stores: `mov (A),d1; mov d0,(STATE); cmp 1,d1; bne`, up to `ret [],12; mov d0,(308,a0);
//   retf; mov d0,(312,a0); retf` right before setMagnifyAfFrame (0x50bcecec [0x50792383]).
// A function is {fn, mask, size}: its entry (disassembly notation) and its CALL's register mask and frame size, as its
// own `ret` has them. Returns {ids, instance: {fn, mask, size, word}, create, normal, frame, zoom, rate, scroll, mode,
// state}; each found once on the 19 bodies; undefined where the image has no trace of startZoomFrame, a throw for
// anything else.
const MAGNIFY_TRACES = { start: 'OlyHfwOpeShoot::startZoomFrame start', end: 'OlyHfwOpeShoot::endZoomFrame start',
  through: 'OlyHfwOpeShoot::zoomThrough start rate =%d', type: 'OlyHfwOpeShoot::setThroughType start = %d' };
const MAGNIFY_METHODS = { normal: 1, frame: 2, zoom: 3, rate: 4, scroll: 5 };
const MAGNIFY_INSTANCE = [0xfc, 0xa5, null, null, null, null, 0xa5, 0x00, 0xc9, null, 0x2c, 0xc4, 0x00, 0x2d];
const MAGNIFY_CREATE = [0x08, 0xfa, 0x32, 0xbc, 0x00, 0xfa, 0x26, 0xc0, 0x00, 0xdd, null, null, null, null, 0x00, 0x00, 0xdf];
const MAGNIFY_MODE = [0xfa, 0x20, 0xbc, 0x00, 0x71];
const MAGNIFY_STATE = [0xfc, 0xa5, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xa5, 0x01, 0xc9];
const MAGNIFY_STATE_END = [0xdf, 0x00, 0x0c, 0xfa, 0x10, 0x34, 0x01, 0xde, 0x00, 0x00, 0xfa, 0x10, 0x38, 0x01, 0xde, 0x00, 0x00];
export function liveMagnify(img) {
  const rule = 'liveMagnify', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8, step = (o) => insnLength(img[o], img[o + 1]);
  const places = (pat, from = 0, to = img.length) => { const out = []; for (let p = img.indexOf(pat[0], from); p >= 0 && p < to; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) out.push(p); return out; };
  const one = (what, list) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} places of ${what}${list.length ? ` (${list.slice(0, 8).map(D)})` : ''}, want one`); return list[0]; };
  if (!hasString(img, MAGNIFY_TRACES.start)) return undefined;
  const { base } = imageBase(img), ids = {};
  for (const [name, trace] of Object.entries(MAGNIFY_TRACES)) {
    const at = one(`the trace ${trace}`, findString(img, trace, { nul: true, after: true }));
    let p = one(`${trace}'s load`, loadsOf(img, base + at)), end = p + 0x140, ctor = null;
    for (; p < end && !bytesAt(img, p, [0xf0, 0xf1]); p += step(p));         // calls (a1): the reply handler
    for (p += 2; p < end && ctor === null; p += step(p)) ctor = callAt(img, p);
    const id = ctor === null ? [] : places([0x2c, null, null, 0xf8, 0x70, 0x04], ctor.to, ctor.to + 32);
    ids[name] = u16(one(`the id in ${trace}'s request`, id) + 1);
  }
  const next = ids.through + 1;
  one('the constructor of the scroll request', places([0x2c, next & 0xff, next >> 8, 0xf8, 0x70, 0x04, 0xf8, 0x18, 0x20, 0xf8, 0x38, 0x24, 0xdf]));
  ids.scroll = next;
  // the function around `site`: its first `ret` from there on, and the nearest place at or before it that calls with
  // that ret's mask and size reach
  const func = (what, site) => {
    let e = site;
    while (e < site + 0x100 && img[e] !== 0xdf) e += step(e);
    const mask = img[e + 1], size = img[e + 2], entries = new Set();
    const look = (op, len, from, to) => { for (let p = img.indexOf(op, Math.max(0, from)); p >= 0 && p < to; p = img.indexOf(op, p + 1)) {
      if (img[p + len - 2] !== mask || img[p + len - 1] !== size) continue;
      const { to: t } = callAt(img, p) ?? {}; if (t <= site && t >= site - 0x60) entries.add(t); } };
    look(0xcd, 5, site - 0x8100, site + 0x8100); look(0xdd, 7, 0, img.length - 7);
    if (!entries.size) throw new Error(`${rule}: no call reaches ${what} (${D(site)}) with [0x${mask?.toString(16)}],${size}`);
    return { fn: 0x50000000 + Math.max(...entries), mask, size };
  };
  // call REQUEST with [d2,a2],28; mov an,a0; call TABLE with [a2],20; asl 3,d0
  const method = (p) => { const c = callAt(img, p + 2); if (!c || c.len < 5 || !bytesAt(img, p + c.len, [0xa0, 0x1c])) return false;
    const q = p + 3 + c.len, t = callAt(img, q); return !!t && t.len >= 5 && bytesAt(img, q + t.len - 2, [0x20, 0x14, 0xf8, 0xc0, 0x03]); };
  const out = { ids };
  for (const [name, n] of Object.entries(MAGNIFY_METHODS)) out[name] = func(name, one(`the method ${name}`, places([0x80, n]).filter(method)));
  const inst = one('the controller\'s getter', places(MAGNIFY_INSTANCE)), create = one('createLiveViewParts', places(MAGNIFY_CREATE)), mode = one('the mode\'s setter', places(MAGNIFY_MODE).filter((o) => callAt(img, o + 5)));
  const last = one('the end of setCapThrState', places(MAGNIFY_STATE_END));
  return { ...out, instance: { ...func('the getter', inst), word: u32(img, inst + 2) }, create: func('createLiveViewParts', create + 1), mode: func('mode', mode), state: u32(img, one('setCapThrState', places(MAGNIFY_STATE, last - 48, last)) + 8) };
}

// The other calls of the boot's stage 0_3..0_l, next to the queue bind tables' init (H-STAGE0, src/lab/display.mjs
// boot_time; docs/hle-gaps/4.6.md 4.6.22). The stage is a row of marks, `mov MARK,a0; call LOG` with MARK the run-time
// address of a string of its own ("0_3", "0_5", "0_7", "0_9", "0_c", "0_j", "0_k", "QIS", "QIE", "0_l"), each followed
// by its step's calls up to the next mark's load, `clr d0` the only other instruction (0_j's argument) (E143
// 0x50023ede..0x50023fb7, E146 0x50023fbd..0x50024090, E147 0x50023f53..0x50024026, D). The rule reads three of the
// calls' forms (D, the same on E143, E146 and E147); the lab runs the empty functions, the pool and dbg_init, whose
// operation setting opens the system error report's full path (docs/hle-gaps/4.6.md 4.6.22, 4.6.33):
// - dbg_init, 0_7's one call (E143 0x50047287, its first string "dbg_init() start\n" at 0x60116d60 for the compiled-out
//   print 0x50047b3b): `clr d0; mov d0,(W0); mov d0,(W1); mov d0,(W2); mov 1,d2; mov d2,(SET); movbu d0,(GUARD)` (E143
//   W0..W2 0xa31936b8, 0xa31936c0, 0xa31936c4, SET 0xa31936c8 "gdbg_put_operation_setting", GUARD 0xa32bfb5c, the
//   system error report's once-only byte, 0x500473b0), then a 568-byte copy and the log slots' registration
//   0x50047cad; W1, "gdbg_put_exec_state", is set to 1 after it when the SCPU word's bit 10 is set (0x500472cc);
// - the empty functions among 0_9's five calls, `retf` or `clr d0; retf` (E143 0x5005f404, 0x500647e9, 0x5005373b);
//   the other two are PER_SIO's channel init (E143 0x5005f03f) and the serial channels' init (0x5005f464);
// - pool, 0_l's one call (E143 0x5002e30d): count halfword ids from a table copied to words, `movhu (SRC),d0; ...;
//   exth d0; mov d0,(DST)` per id (E143 SRC 0x60042d14.., DST 0x62963bec..), then a loop `setlb; ...; add REC,a0;
//   ...; cmp count,d3; llt` that writes each id and a free byte 0 to count 8-byte records (E143 REC 0xa325ea3c,
//   count 8: the ids 0x80f5..0x80fc), the reply queues the inter-module call 0x5002e39d takes for an id with bit 15
//   (`0x5002e457..0x5002e4bd`).
// Returns {steps: {mark: [{at, to, d0}]} (to the callee in disassembly notation, d0 0 after a `clr d0`, else null),
// dbg_init: {init, zero: [W0, W2], exec: W1, set: SET, guard: GUARD}, empty: [callee], skipped: [0_9's other callees],
// pool: {init, src: [...], dst: [...], records: REC, count}}, undefined where the block lacks one of the marks (the
// E144 family has no "0_k", D: a string scan of E144, E129 and E134); throws where a mark is doubled or out of order, a
// step's calls are not as above, or a form is not met.
const STAGE0_MARKS = ['0_3', '0_5', '0_7', '0_9', '0_c', '0_j', '0_k', 'QIS', 'QIE', '0_l'];
export function stageZeroCalls(img) {
  const rule = 'stageZeroCalls', D = (o) => h8(0x50000000 + o);
  // three searches, not twenty: the strings that begin as the marks do ("0_", "QI"), and the loads of a0
  const heads = new Map([...new Set(STAGE0_MARKS.map((m) => m.slice(0, 2)))].map((h) => [h, findString(img, h, { after: true })]));
  const found = STAGE0_MARKS.map((m) => { const s = UTF8_ENC.encode(m + '\0'); return heads.get(m.slice(0, 2)).filter((o) => bytesAt(img, o, s)); });
  if (found.some((at) => !at.length)) return undefined;
  const { base } = imageBase(img), sites = [], a0Loads = findBytes(img, [0xfc, 0xdc]);
  for (const [i, m] of STAGE0_MARKS.entries()) {
    const at = found[i];
    if (at.length !== 1) throw new Error(`${rule}: ${at.length} "${m}" marks, want one`);
    const loads = a0Loads.filter((p) => loadAt(img, p) === base + at[0]);
    if (loads.length !== 1) throw new Error(`${rule}: ${loads.length} loads of the mark "${m}" into a0, want one`);
    sites.push(loads[0]);
  }
  for (let i = 1; i < sites.length; i++) if (sites[i] <= sites[i - 1]) throw new Error(`${rule}: the mark "${STAGE0_MARKS[i]}" at ${D(sites[i])} is not after "${STAGE0_MARKS[i - 1]}"`);
  const steps = {};
  STAGE0_MARKS.forEach((m, i) => {
    const log = callAt(img, sites[i] + 6);
    if (!log) throw new Error(`${rule}: the mark "${m}"'s load at ${D(sites[i])} is not followed by a call`);
    const calls = [];
    let p = sites[i] + 6 + log.len, d0 = null;
    for (; !(img[p] === 0xfc && img[p + 1] === 0xdc); ) {
      if (img[p] === 0x00) { d0 = 0; p += 1; continue; }
      const c = callAt(img, p);
      if (!c || p - sites[i] > 0x80) throw new Error(`${rule}: step "${m}" has an instruction other than a call or clr d0 at ${D(p)}`);
      calls.push({ at: 0x50000000 + p, to: 0x50000000 + c.to, d0 });
      d0 = null;
      p += c.len;
    }
    if (i + 1 < sites.length && p !== sites[i + 1]) throw new Error(`${rule}: step "${m}" ends at ${D(p)}, not at the next mark's load ${D(sites[i + 1])}`);
    steps[m] = calls;
  });
  const one = (m) => { if (steps[m].length !== 1) throw new Error(`${rule}: step "${m}" has ${steps[m].length} calls, want one`); return steps[m][0].to - 0x50000000; };
  // dbg_init
  const g = one('0_7'), st = [1, 7, 13];
  if (!(img[g] === 0x00 && st.every((k) => bytesAt(img, g + k, [0xfc, 0x81])) && bytesAt(img, g + 19, [0x8a, 0x01, 0xfc, 0x89]) && bytesAt(img, g + 27, [0xfc, 0x82]))) {
    throw new Error(`${rule}: 0_7's call ${D(g)} has not the form of dbg_init`);
  }
  const w = (k) => u32(img, g + k + 2);
  const dbg_init = { init: 0x50000000 + g, zero: [w(1), w(13)], exec: w(7), set: u32(img, g + 23), guard: w(27) };
  // 0_9's empty functions
  const isEmpty = (o) => bytesAt(img, o, [0xde, 0x00, 0x00]) || bytesAt(img, o, [0x00, 0xde, 0x00, 0x00]);
  const empty = steps['0_9'].filter((c) => isEmpty(c.to - 0x50000000)).map((c) => c.to);
  const skipped = steps['0_9'].filter((c) => !isEmpty(c.to - 0x50000000)).map((c) => c.to);
  // the reply queue pool
  const q = one('0_l'), src = [], dst = [];
  let p = q, a1 = null;
  for (; img[p] !== 0xdb && p < q + 0x100; ) {
    if (bytesAt(img, p, [0xfc, 0xac])) { src.push(u32(img, p + 2)); p += 6; }
    else if (bytesAt(img, p, [0xfc, 0x81])) { dst.push(u32(img, p + 2)); p += 6; }
    else if (bytesAt(img, p, [0xfc, 0xdd])) { a1 = u32(img, p + 2); p += 6; }
    else if (img[p] === 0x18 || img[p] === 0x08 || img[p] === 0x0c) p += 1;
    else throw new Error(`${rule}: 0_l's call ${D(q)} has an instruction out of the pool init's form at ${D(p)}`);
  }
  let records = null, count = null;
  for (let k = p; k < p + 0x20; k++) {
    if (records === null && bytesAt(img, k, [0xfc, 0xd0])) records = u32(img, k + 2);
    if (bytesAt(img, k, [0xaf]) && img[k + 2] === 0xd0) { count = img[k + 1]; break; }
  }
  if (img[p] !== 0xdb || records === null || count === null || src.length !== count || dst.length !== count || a1 !== dst[0] || dst.some((x, i) => x !== dst[0] + 4 * i)) {
    throw new Error(`${rule}: 0_l's call ${D(q)} has the pool init's form only in part (${src.length} ids, ${dst.length} copies, records ${records && h8(records)}, count ${count})`);
  }
  return { steps, dbg_init, empty, skipped, pool: { init: 0x50000000 + q, src, dst, records, count } };
}

// The boot's and the modules' task starts by the tasks' own names (src/lab/cpu1.mjs H-CPU1TASKS, H-CPU1AVM;
// docs/hle-gaps/4.6.md 4.6.27). A start is `movhu (WORD),d0; exth d0` or, for an id given as an immediate, `mov
// imm16,d0`, then `call OlyTaSt` and the log mark of the start, `mov NAME,a0; call MARK,[d2],8`, whose string is the
// task's name (E143 0x501e917a: WORD 0x60043476, "DSP0", MARK 0x5002cdb7; D, the same form on E143, E146 and E147). A
// start without the mark, or with the stages' other mark (`call 0x500039f7,[],4`), is not listed. taSt: OlyTaSt's place
// (disassembly notation). Returns [{site: the id's load, word (null for an immediate), id (null for a word), name,
// next: the address after the mark's call}] in the block's order; throws where the marks go to more than one function,
// or where no start has the form.
export function taskStarts(img, taSt) {
  const rule = 'taskStarts', to = taSt - 0x50000000, { base } = imageBase(img), out = [], marks = new Set();
  const nameAt = (v) => {
    const o = v - base;
    if (o < 0 || o >= img.length) return null;
    let s = '';
    for (let k = o; k < img.length && img[k] >= 0x20 && img[k] < 0x7f && s.length < 64; k++) s += String.fromCharCode(img[k]);
    return s.length && img[o + s.length] === 0 ? s : null;
  };
  for (let p = img.indexOf(0xdd, 7); p >= 0 && p + 20 <= img.length; p = img.indexOf(0xdd, p + 1)) {
    if (p + s32(img, p + 1) !== to) continue;
    const word = bytesAt(img, p - 7, [0xfc, 0xac]) && img[p - 1] === 0x18, imm = !word && img[p - 3] === 0x2c;
    if (!(word || imm) || !bytesAt(img, p + 7, [0xfc, 0xdc]) || !bytesAt(img, p + 13, [0xdd]) || !bytesAt(img, p + 18, [0x80, 0x08])) continue;
    const name = nameAt(u32(img, p + 9));
    if (name === null) continue;
    marks.add(p + 13 + s32(img, p + 14));
    const site = p - (word ? 7 : 3);
    out.push({ site: 0x50000000 + site, word: word ? u32(img, site + 2) : null, id: word ? null : img[site + 1] | img[site + 2] << 8, name, next: 0x50000000 + p + 20 });
  }
  if (marks.size !== 1) throw new Error(`${rule}: the starts through ${h8(taSt)} log their names with ${marks.size} functions (${[...marks].map((m) => h8(0x50000000 + m)).join(', ')}), want one`);
  return out;
}

// The face detector's two CPU 3 tasks, their boot step and their queues (src/lab/face.mjs H-CPU3FACE; docs/hle-gaps/4.6.md
// 4.6.30), read from the block. starts: taskStarts' of the block. All of it is D, E143's addresses:
//   - the starts are those of the names "TSK_FACE_FD" (0x501e9685) and "TSK_FACE_MAIN" (0x501e96a7);
//   - the boot step (0x505171ae, its one call at 0x5002427b in USTART_L, mark FDS) reads the dictionary, the two items
//     of resource 0x800b, each to a constant place (`mov ITEM's size + 1024 on the stack; mov 0x800b,d0; ...; mov DEST,a0;
//     mov 0,a1; call res_read`), attaches the detector's interrupt and binds FACE_FD's queue to its flag (0x50524e30:
//     `movhu (QUEUE),d0; movhu (FLAG),d1`), without which a message there wakes nobody;
//   - the queues' id words are those of the object creates by name (0x5052489f: `movhu (WORD),d0; mov NAME,a0; exth d0`)
//     for "FACE_EXEC" (FACE_MAIN's) and "FACE_FD".
// What the tasks do, for face.mjs and src/dev/faceeng.mjs: FACE_FD (0x505174e7) dispatches 17 commands through
// 0x606d6d3c, FACE_MAIN (0x50510b2d) takes 1, 2, 4, 5 and 11; TAKE_FUNC sends FACE_EXEC 1 at 0x506d95be and 2 at
// 0x506d95ee; TAKE_MAIN sends FACE_FD 16 or 15 by the test at 0x503c29d6. An image comes through FACE_FD's ring
// (0x50523aa5; the live view's frame path 0x506de80c -> 0x5052183d). The engines: 0x99600000's driver is
// 0x505201eb..0x50520f36, IRQ 287 (0x50524c5a), its handler 0x50520e84 with the acknowledge 0x50520e7b; 0x99a00000's
// 0x50524ff7..0x50525480, IRQ 286 (0x50524cfb), 0x5052554e with 0x5052548f. The init between the two starts, 0x50510afd
// at 0x501e96a0, is SDET's row's (src/lab/cpu2.mjs)
// Returns {fd, main: {site, word}, init, call, loads: [the two calls of res_read], queues: {exec, fd, flag}}, or null
// for a build that starts neither task (E146 and E147: X, and none of the names is in their blocks). Throws where one
// of the parts is there without the others, twice, or in another form
const FACE_CALL = (regs, size) => [0xdd, null, null, null, null, regs, size], FACE_RES = [0xfc, 0xcc, 0x0b, 0x80, 0, 0], FACE_A0 = [0xfc, 0xdc, null, null, null, null];
const FACE_INIT_FORM = [...FACE_RES, 0x85, 1, ...FACE_CALL(0xe0, 0x10), 0x2e, 0, 4, 0xe8, 0x42, 4,
  ...FACE_RES, 0x85, 1, ...FACE_A0, 0x95, 0, ...FACE_CALL(0xf0, 0x28),
  ...FACE_RES, 0x04, ...FACE_CALL(0xe0, 0x10), 0xe8, 0x42, 4,
  ...FACE_RES, 0x04, ...FACE_A0, 0x95, 0, ...FACE_CALL(0xf0, 0x28),
  ...FACE_A0, ...FACE_CALL(0, 4), ...FACE_CALL(0xc0, 0x0c), 0xdf, 0x80, 0x0c];
const FACE_LOADS = [0x25, 0x4c], FACE_BIND = 0x60;
export function faceTasks(img, starts) {
  const rule = 'faceTasks', { base } = imageBase(img), D = (o) => 0x50000000 + o;
  const one = (hits, what) => { if (hits.length !== 1) throw new Error(`${rule}: ${what}: ${hits.length} of them (${hits.slice(0, 4).map((x) => h8(x)).join(', ') || 'none'}), want one`); return hits[0]; };
  const start = (name) => starts.filter((x) => x.name === name && x.word !== null);
  const [fds, mains] = [start('TSK_FACE_FD'), start('TSK_FACE_MAIN')];
  if (!fds.length && !mains.length) return null;
  const at = (hits, name) => { const s = one(hits.map((x) => x.site), `the starts of ${name}`), x = hits.find((y) => y.site === s); return { site: x.site, word: x.word }; };
  const fd = at(fds, 'TSK_FACE_FD'), main = at(mains, 'TSK_FACE_MAIN');
  const inits = [];
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (img[p + 1] === 0xcc && img[p + 2] === 0x0b && bytesAt(img, p, FACE_INIT_FORM)) inits.push(p);
  const init = one(inits.map(D), 'the dictionary steps') - 0x50000000, calls = [];
  for (let p = img.indexOf(0xdd); p >= 0 && p + 5 <= img.length; p = img.indexOf(0xdd, p + 1)) if (p + s32(img, p + 1) === init) calls.push(D(p));
  const call = one(calls, `the calls of ${h8(D(init))}`);
  const bind = init + FACE_BIND + s32(img, init + FACE_BIND + 1);
  if (!bytesAt(img, bind, [0xfc, 0xac, null, null, null, null, 0xfc, 0xad, null, null, null, null, 0x18, 0x19])) throw new Error(`${rule}: ${h8(D(bind))} does not bind a queue to a flag`);
  const words = { FACE_EXEC: [], FACE_FD: [] };
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) {
    if (img[p + 1] !== 0xac || !bytesAt(img, p + 6, [0xfc, 0xdc, null, null, null, null, 0x18])) continue;
    const o = u32(img, p + 8) - base;
    for (const [name, out] of Object.entries(words)) if (o > 0 && o + name.length < img.length && img[o + name.length] === 0 && [...name].every((c, k) => img[o + k] === c.charCodeAt(0))) out.push(u32(img, p + 2));
  }
  const exec = one(words.FACE_EXEC, 'the creates of the queue FACE_EXEC'), queue = one(words.FACE_FD, 'the creates of the queue FACE_FD');
  if (u32(img, bind + 2) !== queue) throw new Error(`${rule}: ${h8(D(bind))} binds the queue at ${h8(u32(img, bind + 2))}, not FACE_FD's ${h8(queue)}`);
  return { fd, main, init: D(init), call, loads: FACE_LOADS.map((o) => D(init + o)), queues: { exec, fd: queue, flag: u32(img, bind + 8) } };
}

// The boot stage of the OM-1 generation's four ISEQ tasks (src/lab/take.mjs H-ISEQ; docs/hle-gaps/4.3.md 4.3.85): the
// module's init, `call INIT,[],4`, right before the first of four starts in a row, ISEQ_MAIN, ISEQ_PROC, ISEQ_COMP and
// ISEQ_COMP2 (E143 0x501e9ad3: INIT 0x50863cb5; D, the same form on E146 and E147). starts: taskStarts' list. Returns
// {init, tasks: [{name, word}]}; undefined on a body without an ISEQ_PROC (the older ones name other tasks, ISEQ_MAI and
// its like); throws where the four are not in a row or no call stands before them.
const ISEQ_TASKS = ['ISEQ_MAIN', 'ISEQ_PROC', 'ISEQ_COMP', 'ISEQ_COMP2'];
export function iseqTasks(img, starts) {
  const rule = 'iseqTasks', D = (o) => h8(0x50000000 + o);
  if (!starts.some((x) => x.name === ISEQ_TASKS[1])) return undefined;
  const k = starts.findIndex((x) => x.name === ISEQ_TASKS[0]), four = k < 0 ? [] : starts.slice(k, k + ISEQ_TASKS.length);
  if (four.map((x) => x.name).join() !== ISEQ_TASKS.join() || four.some((x, i) => x.word === null || (i > 0 && x.site !== four[i - 1].next))) {
    throw new Error(`${rule}: the starts ${four.map((x) => `${x.name} ${h8(x.site)}`).join(', ')} are not ${ISEQ_TASKS.join(', ')} in a row by id words`);
  }
  const at = four[0].site - 0x50000000 - 7, c = callAt(img, at);
  if (!c || c.len !== 7 || img[at + 5] !== 0 || img[at + 6] !== 4) throw new Error(`${rule}: ${D(at)}, before ISEQ_MAIN's start, is not call INIT,[],4`);
  return { init: 0x50000000 + c.to, tasks: four.map(({ name, word }) => ({ name, word })) };
}
// The two functions a frame of the pixel-shift merge goes through, from the tasks' entries (disassembly notation):
// main_frame, ISEQ_MAIN's for its message 2 with the kind 1 (E143 0x50867d4f), and proc_frame, ISEQ_PROC's for its own
// with the kind 2 (0x50867ddf), both with the frame's number in d0. ISEQ_MAIN reads its queue with the function it calls
// for its flag's bit 1, `btst 1,d0; beq; movhu (WORD),d0; exth d0; call` (0x508651b8 -> 0x5086554d); there, and in
// ISEQ_PROC's own loop, stands `mov (a2),d0; cmp KIND,d0; bne` and, within 0x28 bytes, `mov (4,a2),d0; call` (0x508655bc,
// 0x50864faa; D, the same forms on E146 and E147). One place each, or it throws.
export function iseqFrames(img, main, proc) {
  const rule = 'iseqFrames', D = (o) => h8(0x50000000 + o);
  const one = (what, list) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} places of ${what} (${list.map((o) => D(o)).join(', ')}), want one`); return list[0]; };
  const within = (from, len, f) => Array.from({ length: len }, (_, k) => from + k).map(f).filter((x) => x !== null);
  const read = one(`ISEQ_MAIN's queue read after ${h8(main)}`, within(main - 0x50000000, 0x80, (p) => {
    const c = bytesAt(img, p, [0xf8, 0xec, 0x01, 0xc8]) && bytesAt(img, p + 5, [0xfc, 0xac]) && img[p + 11] === 0x18 ? callAt(img, p + 12) : null;
    return c && c.to;
  }));
  const frame = (from, len, kind) => one(`kind ${kind} after ${D(from)}`, within(from, len, (p) => {
    if (!bytesAt(img, p, [0x72, 0xa0, kind, 0xc9])) return null;
    for (let q = p + 5; q < p + 0x28; q++) if (bytesAt(img, q, [0xf8, 0x02, 0x04])) return callAt(img, q + 3)?.to ?? null;
    return null;
  }));
  return { main_frame: 0x50000000 + frame(read, 0x100, 1), proc_frame: 0x50000000 + frame(proc - 0x50000000, 0x180, 2) };
}
// The image library's two steps that name a pipeline job (src/lab/take.mjs H-ISEQ; 4.3.85; D, the same bytes on E143, E146
// and E147): dispatch, `movbu (KIND,a0),d0; mov TABLE,a1; asl2 d0; mov (d0,a1),a1; calls (a1); exthu d0; ret [],4`, which
// calls the handler of the request's kind (a0 the request, KIND 16; E143 0x5046d814), and go, `mov (8,a0),a1; mov
// (4,a1),d0; btst 0xb00000,d0; beq`, which starts the program the set-up wrote (0x504814d2). Returns {dispatch, kind_at,
// go}; undefined where neither is there; throws on one alone, or on two places of either.
const LIB_DISPATCH = [0xf8, 0x40, null, 0xfc, 0xdd, null, null, null, null, 0x54, 0xf3, 0x91, 0xf0, 0xf1, 0x1c, 0xdf, 0x00, 0x04];
const LIB_GO = [0xf8, 0x24, 0x08, 0xf8, 0x01, 0x04, 0xfc, 0xec, 0x00, 0x00, 0xb0, 0x00, 0xc8];
export function imageLibrary(img) {
  const rule = 'imageLibrary', D = (o) => h8(0x50000000 + o);
  const find = (form) => { const r = []; for (let p = img.indexOf(form[0]); p >= 0; p = img.indexOf(form[0], p + 1)) if (img[p + 1] === form[1] && bytesAt(img, p, form)) r.push(p); return r; };
  const d = find(LIB_DISPATCH), g = find(LIB_GO);
  if (!g.length && d.length <= 1) return undefined;
  if (d.length !== 1 || g.length !== 1) throw new Error(`${rule}: ${d.length} dispatches (${d.map(D).join(', ')}) and ${g.length} goes (${g.map(D).join(', ')}), want one of each`);
  return { dispatch: 0x50000000 + d[0], kind_at: img[d[0] + 2], go: 0x50000000 + g[0] };
}

// The C3D module's words (src/lab/c3d.mjs S-C3DEXE; docs/hle-gaps/4.2.md 4.2.19), by the play API's drawn-buffer
// function, the one place that loads its log id 0x30063 into d0. The function it asks lies in the module and has one
// form: `movhu (H),d0; movhu (W),d1; mov d0,a0; mov (DRAWN),d0; call HOOK; mov (DRAWN),d0; ret [],4`. DISPLAY's
// question follows it at once: `mov (STATUS),d1; clr d0; cmp d0,d1; beq; mov (DEVICE),d1; mov 2,d0; cmp 9,d1; bne`.
// The layer info function before it stores its argument in DEVICE and loads the 24-byte record it answers in:
// `mov d1,(DEVICE); exth d1; cmp 9,d1; bne; mov LAYER,a2`. The copy of START's two buffers is a function of its own,
// `mov BUFFERS,a1; mov (a0),d0; mov (4,a0),d1; mov d0,(a1); mov d1,(4,a1); retf`. All D: E143 0x504085a7, 0x5101d985,
// 0x5101d9a9, 0x5101d902 and 0x510193de; E146 0x50403e4e, 0x51027c99; E147 0x50411e4d, 0x5103106e. Returns {drawn,
// status, device, width, height, layer, buffers} (run-time addresses); undefined on a body whose drawn-buffer function
// calls none of that form; throws where a part is met in part or twice.
const C3D_DRAWN_ID = 0x30063, C3D_API_SPAN = 0x60, C3D_LAYER_SPAN = 0xa0;
const C3D_DRAWN = [0xfc, 0xac, null, null, null, null, 0xfc, 0xad, null, null, null, null, 0xf1, 0xe0, 0xfc, 0xa4, null, null, null, null,
  0xdd, null, null, null, null, null, null, 0xfc, 0xa4, null, null, null, null, 0xdf, 0x00, 0x04];
const C3D_STATUS = [0xfc, 0xa5, null, null, null, null, 0x00, 0xa1, 0xc8, 0x11, 0xfc, 0xa5, null, null, null, null, 0x80, 0x02, 0xa5, 0x09, 0xc9];
const C3D_LAYER = [0xfc, 0x81, null, null, null, null, 0x15, 0xa5, 0x09, 0xc8, null, 0xfc, 0xde];
const C3D_BUFFERS = [0xfc, 0xdd, null, null, null, null, 0x70, 0xf8, 0x04, 0x04, 0x61, 0xf8, 0x15, 0x04, 0xde, 0x00, 0x00];
export function c3dModule(img) {
  const rule = 'c3dModule', D = (o) => h8(0x50000000 + o);
  const apis = loadsOf(img, C3D_DRAWN_ID).filter((p) => img[p + 1] === 0xcc);
  if (apis.length !== 1) { if (!apis.length) return undefined; throw new Error(`${rule}: ${apis.length} loads of the log id ${h8(C3D_DRAWN_ID)}, want one`); }
  const asked = new Set();
  for (let p = apis[0]; p < apis[0] + C3D_API_SPAN; p++) { const c = callAt(img, p); if (c && bytesAt(img, c.to, C3D_DRAWN)) asked.add(c.to); }
  if (!asked.size) return undefined;
  const [q] = asked, end = q + C3D_DRAWN.length, drawn = u32(img, q + 16);
  if (asked.size !== 1 || u32(img, q + 29) !== drawn) throw new Error(`${rule}: the drawn-buffer function ${D(apis[0])} asks ${[...asked].map(D).join(', ')}, want one that answers one word`);
  if (!bytesAt(img, end, C3D_STATUS)) throw new Error(`${rule}: no status question after ${D(q)}`);
  const status = u32(img, end + 2), device = u32(img, end + 12), layers = [], copies = [];
  for (let p = q - C3D_LAYER_SPAN; p < q; p++) if (bytesAt(img, p, C3D_LAYER) && u32(img, p + 2) === device) layers.push(u32(img, p + 13));
  for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (bytesAt(img, p, C3D_BUFFERS)) copies.push(u32(img, p + 2));
  if (layers.length !== 1 || copies.length !== 1) throw new Error(`${rule}: ${layers.length} layer records before ${D(q)} and ${copies.length} copies of two buffers in the block, want one of each`);
  return { drawn, status, device, width: u32(img, q + 8), height: u32(img, q + 2), layer: layers[0], buffers: copies[0] };
}

// The C3D module's sprite tables (src/lab/c3ddraw.mjs; docs/hle-gaps/4.2.md 4.2.19), by the two functions that index them
// (D: E143 0x5101ce87 and 0x5101cd04, E146 0x51027141 and 0x51026fbe, E147 0x5103070e and 0x5103050c). The look-up of a
// sprite is found by the three places it takes a number from, one before the other: `cmp COUNT,d2; bge` (E143
// 0x5101ce8f); within 0x20 bytes `asl 3,d0; mov d0,a0; add SETS,a0` (0x5101cea3); within 0x40 more `lsr 16,d0; asl 3,d0;
// mov RECTS,a0; mov (d0,a0),a1` (0x5101ced5). The load of a drawing's atlases, `cmp LISTS,d1; blt; ret; .. add
// LISTS,d0`. SETS holds {u32 entries, u16 count} of 8 bytes a set, an entry {u32 id, u32 atlas << 16 | rectangle}; RECTS
// {u32 rectangles} of 8 bytes an atlas, a rectangle {x, y, w, h} u16; the lists {u32 rows, u16 count} of 8 bytes, a row
// {atlas, width, height} u16. Partial Color's drawing takes its marker's id from a table of u16 by the hue, `movhu
// (a2),d1; mov HUES,a0; add d1,d1; movhu (d1,a0),d0; mov -16.0,d1` (D: E143 0x5101b86a, E146 0x510259da, E147
// 0x5102f75b). Returns {sets, count, rects, lists, listCount, hues} (run-time addresses); undefined where the block has
// neither function; throws for one alone, two of one, or without that one load of HUES.
const C3D_COUNT = [0xaa, null, 0xc2], C3D_SETS = [0xf8, 0xc0, 0x03, 0xf1, 0xe0, 0xfc, 0xd0], C3D_RECTS = [0xf8, 0xc4, 0x10, 0xf8, 0xc0, 0x03, 0xfc, 0xdc, null, null, null, null, 0xf3, 0x90];
const C3D_SETS_SPAN = 0x40, C3D_COUNT_SPAN = 0x20;
const C3D_ATLASES = [0x04, 0x46, 0x28, 0x46, 0x2c, 0x46, 0x30, 0x81, 0x1d, 0xa5, null, 0xc0, 0x05, 0xdf, 0xf0, 0x44, 0x1c, 0xf8, 0xc0, 0x03, 0xfc, 0xc0];
const C3D_HUES = [0xf0, 0x66, 0xfc, 0xdc, null, null, null, null, 0xe5, 0xf4, 0x84, 0xfc, 0xcd, 0x00, 0x00, 0x80, 0xc1];
export function c3dSprites(img) {
  const rule = 'c3dSprites', places = (form) => {
    const at = [];
    for (let o = img.indexOf(form[0]); o >= 0; o = img.indexOf(form[0], o + 1)) if (bytesAt(img, o, form)) at.push(o);
    return at;
  };
  const within = (form, from, to) => { const at = []; for (let o = Math.max(from, 0); o < to; o++) if (bytesAt(img, o, form)) at.push(o); return at; };
  const look = places(C3D_RECTS).flatMap((rects) => within(C3D_SETS, rects - C3D_SETS_SPAN, rects).flatMap((sets) => within(C3D_COUNT, sets - C3D_COUNT_SPAN, sets).map((count) => ({ rects, sets, count }))));
  const load = places(C3D_ATLASES);
  if (!look.length && !load.length) return undefined;
  if (look.length !== 1 || load.length !== 1) throw new Error(`${rule}: ${look.length} sprite look-ups and ${load.length} atlas loads, want one of each`);
  const hues = places(C3D_HUES);
  if (hues.length !== 1) throw new Error(`${rule}: ${hues.length} loads of a marker's id by the hue, want one`);
  const { rects, sets, count } = look[0];
  return { sets: u32(img, sets + C3D_SETS.length), count: img[count + 1], rects: u32(img, rects + 8), lists: u32(img, load[0] + C3D_ATLASES.length), listCount: img[load[0] + 10],
    hues: u32(img, hues[0] + 4) };
}

// The A/D driver's init (fact 'adc', src/lab/play.mjs H-ADINIT; docs/hle-gaps/4.7.md 4.7.20), which the boot calls at
// stage 0_3..0_l (E143 0x5004d3c3 from 0x50023f55, D) and which alone fills the channel table the driver's requests
// look their channel up in (0x5004d62d). Its form (E143 0x5004d3c3..0x5004d42b, D): `clr d0` and three stores of the
// driver's state, the core byte's getter, `extbu d0; asl 4,d0; mov d0,a1; add CONFIGS,a1` (16-byte records by the
// core byte), `mov (4,a1),d0; mov RING,a0; mov d0,(TABLE); movbu (8,a1),d0; movbu d0,(COUNT)` (the table of 3-byte
// entries {channel, converter channel, completion kind} and its count), the request ring cleared, `mov (12,a1),d0;
// call CONV; ret [],4`, where the converter's init CONV opens `mov d0,d1; clr d0; movbu d0,(abs); mov IRQ,d0` and
// attaches the converter's IRQ (E143 0x5004ccc7, 319). E143's (AD_E143): CONFIGS 0x60118724, TABLE 0xa32bff10, COUNT
// 0xa32bff14, IRQ 319. One such init on every expanded image of the E143 and E144 families (X, a byte scan of the
// table's load and stores: E143 0x5004d3e9, E146 0x5004ee6b, E147 0x5004ec07, E144 0x500474c8, E145 0x50045536,
// E148 0x50048228, E142 0x50046262, E140 0x5004583b, E132 0x50045243; none on E122). Returns {init, configs, table,
// count, irq} (disassembly notation and the words), undefined where no init has the form; throws for two.
const AD_TABLE_LOAD = [0xf8, 0x01, 0x04, 0xfc, 0xdc, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xf8, 0x41, 0x08, 0xfc, 0x82];
const AD_HEAD = [0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0x81, null, null, null, null, 0xfc, 0x82, null, null, null, null];
const AD_SPAN = 0x80;
export function adDriver(img) {
  const rule = 'adDriver', D = (o) => h8(0x50000000 + o), found = [];
  for (let o = img.indexOf(0xf8); o >= 0 && o + AD_TABLE_LOAD.length + 4 <= img.length; o = img.indexOf(0xf8, o + 1)) {
    if (!bytesAt(img, o, AD_TABLE_LOAD)) continue;
    // before it: `extbu d0; asl 4,d0; mov d0,a1; add imm32,a1` (14 f8 c0 04 f1 e1 fc d1 imm32), after the head and the
    // core byte's call (d32 call, 7 bytes)
    const add = o - 6, getter = add - 6 - 7;
    if (!bytesAt(img, add - 6, [0x14, 0xf8, 0xc0, 0x04, 0xf1, 0xe1]) || !bytesAt(img, add, [0xfc, 0xd1]) || img[getter] !== 0xdd) continue;
    const init = getter - AD_HEAD.length;
    if (!bytesAt(img, init, AD_HEAD)) continue;
    found.push({ init, configs: u32(img, add + 2), table: u32(img, o + 11), count: u32(img, o + 20) });
  }
  if (!found.length) return undefined;
  if (found.length > 1) throw new Error(`${rule}: ${found.length} A/D inits (${found.map((f) => D(f.init)).join(', ')}), want one`);
  const f = found[0];
  if (!callsTo(img, f.init).length) throw new Error(`${rule}: the A/D init ${D(f.init)} is called by nothing`);
  // the converter's init: the init's last call, `mov (12,a1),d0; call CONV; ret [],4`
  let conv;
  for (let p = f.init; p < f.init + AD_SPAN; p++) {
    if (bytesAt(img, p, [0xf8, 0x01, 0x0c])) { const c = callAt(img, p + 3); if (c && bytesAt(img, p + 3 + c.len, [0xdf, 0x00, 0x04])) conv = c.to; break; }
  }
  if (conv === undefined) throw new Error(`${rule}: the A/D init ${D(f.init)} does not end calling the converter's init with the record's word +12`);
  if (!bytesAt(img, conv, [0x81, 0x00, 0xfc, 0x82, null, null, null, null, 0x2c])) throw new Error(`${rule}: the converter's init ${D(conv)} does not open mov d0,d1; clr d0; movbu d0,(abs); mov imm16,d0`);
  return { init: 0x50000000 + f.init, configs: f.configs, table: f.table, count: f.count, irq: img[conv + 9] | img[conv + 10] << 8 };
}
// The serial controller's driver under PER_SIO's channels (fact 'sio', src/lab/sio.mjs S-SIOBUS), the layer that
// PER_SIO's IIC calls start their transfers through (E132: the IIC write 0x5004ba70 and write-read 0x5004bac8 call
// the transfer start 0x500506cb, the write-read the receive start 0x500509be before it, D):
// - tx_start and rx_start, the controller index's transfer and receive starts: the index's mode byte from its record
//   picks the start of that mode, `mov d0,d2; extbu d2; <scale> d2; mov a1,d3; mov d2,a1; add REC,a1; clr d2; movbu
//   d2,(2,a1); movbu (1,a1),d2; mov TX,a1; asl2 d2; mov (d2,a1),a2; extbu d0; exthu d1; extbu d3; mov d3,a1; calls
//   (a2)`, and the receive start the same with `mov 1,d2` and its own table (E132 0x500506cb and 0x500509be, records
//   of 8 bytes, `asl 3,d2`; E143 0x5005dc03 and 0x5005def6, of 20, `udfu01 20,d2`; D);
// - done, the two completion tables [transfer, receive], by the index, that the registration `extbu d1; cmp 1,d1;
//   bne; ... mov T1,a1; mov a0,(d2,a1); cmp 2,d1; bne; ... mov T2,a1; mov a0,(d0,a1); retf` fills (E132 0x50051145,
//   which PER_SIO's IIC configuration 0x5004b96e calls with its own completions; the other registration of that form
//   before it, 0x50051124, fills tables no dispatch reads so, D), and dispatch, the function the controller's
//   interrupt calls a completion through, `mov T1,a0; call D` with d0 the index and d1 the status, 0 or 0xffff (E132
//   0x50051814 from 0x5005176c and 0x5005166c; it reads the table's entry with interrupts locked and calls it with
//   d0 and d1, D);
// - restart, the table of each index's restart list {count, positions} (the control 0x500505e1's mode 2 stores it,
//   `extbu d0; asl2 d0; mov RS,a1; mov a0,(d0,a1); ret`, E132 0x50050644; a transfer's loop restarts before the
//   byte at each position, 0x50050866, and the interrupt clears the entry at the transfer's end, 0x5005171d, D);
// - channels, the word that points to the channel map, a byte per channel's halfword: PER_SIO's channel to its
//   controller index, `extbu d0; mov (M),a0; add d0,d0; movbu (d0,a0),d0; retf` (E132 0x5005238c, M 0xa2b1c84c, D),
//   and map_init, the function that sets the word, the one store `mov d0,(M)`: it picks the running core's map from
//   the board's table (E132 0x50052089, its store at 0x500520bc; the end of PER_SIO's channel init 0x50052016, which
//   the boot calls at 0x50022205; E143 0x5005f0b2 and 0x5005f03f, D).
// Each part exactly once on each of the 15 expanded images but the E118 family's, whose driver has the starts and
// registration but no such dispatch, restart store or map (X, a byte scan of the 18). Returns {tx_start, rx_start,
// done, dispatch, restart, channels, map_init} (code in disassembly notation, the tables and the word run-time
// addresses), or undefined where a part is missing; throws for two of one.
const SIO_W = [null, null, null, null];
const SIO_REG = [0x15, 0xa5, 0x01, 0xc9, 0x0d, 0x82, 0x16, 0x56, 0xfc, 0xdd, ...SIO_W, 0xf3, 0xc9, 0xa5, 0x02, 0xc9, 0x0c, 0x14, 0x54, 0xfc, 0xdd, ...SIO_W, 0xf3, 0xc1, 0xde, 0x80, 0x04];
const SIO_TX = [0xf1, 0xd7, 0xf1, 0xe9, 0xfc, 0xd1, ...SIO_W, 0x08, 0xf8, 0x59, 0x02, 0xf8, 0x49, 0x01, 0xfc, 0xdd, ...SIO_W, 0x56, 0xf3, 0xa9, 0x14, 0x1d, 0x17, 0xf1, 0xed, 0xf0, 0xf2];
const SIO_RX = [0xf1, 0xea, 0xfc, 0xd2, ...SIO_W, 0x8a, 0x01, 0xf8, 0x5a, 0x02, 0xf8, 0x4a, 0x01, 0xfc, 0xde, ...SIO_W, 0x56, 0xf3, 0xaa, 0x14, 0x19, 0xf1, 0xd6, 0x1a, 0xf1, 0xe9, 0xf0, 0xf2];
const SIO_RESTART = [0x14, 0x54, 0xfc, 0xdd, ...SIO_W, 0xf3, 0xc1, 0xdf, 0x00, 0x04];
const SIO_MAP = [0x14, 0xfc, 0xa0, ...SIO_W, 0xe0, 0xf4, 0x00, 0xde, 0x00, 0x00];
const SIO_HEAD = [0x82, 0x16], SIO_SCALE = 3;          // a start's `mov d0,d2; extbu d2` and its 3-byte scale before the pattern
const SIO_MAP_SPAN = 0x80;
export function sioDriver(img) {
  const all = (pat) => { const at = []; for (let p = img.indexOf(pat[0]); p >= 0 && p + pat.length <= img.length; p = img.indexOf(pat[0], p + 1)) if (bytesAt(img, p, pat)) at.push(p); return at; };
  const one = (what, at) => { if (at.length > 1) throw new Error(`sioDriver: ${at.length} ${what} (${at.map((p) => h8(0x50000000 + p)).join(', ')}), want one`); return at[0]; };
  // the registrations whose first table a dispatch is called with: `mov T1,a0` (fc dc T1) then a call
  const dispatches = (t) => new Set(loadsOf(img, t).filter((p) => img[p + 1] === 0xdc).map((p) => callAt(img, p + 6)?.to).filter((to) => to !== undefined));
  const regs = all(SIO_REG).map((p) => ({ p, done: [u32(img, p + 10), u32(img, p + 24)] })).map((r) => ({ ...r, to: dispatches(r.done[0]) })).filter((r) => r.to.size);
  const reg = one('completion registrations with a dispatch', regs.map((r) => r.p));
  const tx = one('transfer starts', all(SIO_TX)), rx = one('receive starts', all(SIO_RX));
  const restart = one('restart-list stores', all(SIO_RESTART)), map = one('channel maps', all(SIO_MAP));
  if ([reg, tx, rx, restart, map].includes(undefined)) return undefined;
  const r = regs.find((x) => x.p === reg);
  if (r.to.size !== 1) throw new Error(`sioDriver: the completion table ${h8(r.done[0])} is dispatched through ${r.to.size} functions, want one`);
  const start = (p, what) => {
    const e = p - SIO_SCALE - SIO_HEAD.length;
    if (!bytesAt(img, e, SIO_HEAD)) throw new Error(`sioDriver: the ${what} at ${h8(0x50000000 + p)} does not open with mov d0,d2; extbu d2`);
    return 0x50000000 + e;
  };
  if (u32(img, tx + 6) !== u32(img, rx + 4)) throw new Error(`sioDriver: the transfer and receive starts index records ${h8(u32(img, tx + 6))} and ${h8(u32(img, rx + 4))}`);
  const channels = u32(img, map + 3), set = all([0xfc, 0x81, ...[0, 8, 16, 24].map((s) => (channels >>> s) & 0xff)]);   // mov d0,(M)
  if (set.length !== 1) throw new Error(`sioDriver: ${set.length} stores of d0 to the channel map's word ${h8(channels)}, want one`);
  const mapInit = entryOf(img, set[0], SIO_MAP_SPAN);
  if (mapInit === undefined) throw new Error(`sioDriver: the store of the channel map's word at ${h8(0x50000000 + set[0])} is in no called function`);
  return { tx_start: start(tx, 'transfer start'), rx_start: start(rx, 'receive start'), done: r.done, dispatch: 0x50000000 + [...r.to][0],
    restart: u32(img, restart + 4), channels, map_init: 0x50000000 + mapInit };
}
// The boot's state that the lab's start leaves unset because the boot steps that set it do not run (fact 'boot',
// src/lab/menu.mjs S-BOOTSTAGE, src/lab/play.mjs S-BOOTKEY):
// - stage, the ready word of the image's stages: the boot readies the run-time image in stages, and code that needs a
//   stage's part waits for or tests its bit, n - 1 for stage n, through the one test `mov (W),d1; add -1,d0; mov 1,d2;
//   asl d0,d2; mov d2,d0; and d1,d0; beq; mov 1,d0; bra; clr d0; retf [d2],4` (E143 0x50024dcf, W 0xa32df1f4, which
//   the per-segment step 0x50024eda sets after CPU 2's overlay loader has read the segment, docs/om1-cores-spec.md
//   3.6; E129 0x50022e30, W 0xa2b4d2cc, which the stage step 0x50022f51(n) sets once the loader 0x50022ec0 has marked
//   the stage's part read in 0xa2b4d2d0, D);
// - key, UI_IN's boot key, the code of the key that started the camera: UI_IN's init (E143 0x5014e3ab, from its start
//   stage) takes it from its key table at the sub-CPU's wake factor, `asl2 d0; mov (d0,a0),d0; mov d0,(W); cmp
//   0x1000003,d0`, or stores 0x1000001 for a factor past the table (E143 0x5014e4bb..d4, W 0xa32dab30; E133
//   0x500f5e8c..ba, W 0xa2ae718c, D), and UI_IN's getter answers it (E143 0x5014c3bf, E133 0x500f45ce: the camera
//   application's wake-up judgement, the display start and the power path read it, D).
// Each test and store exactly once on each of the 15 expanded images but the E118 family's, which hold neither (X, a
// byte scan of the 18). Returns {key, stage}, the two run-time words, both null where neither is held (the lab then
// sets neither: no code of the build tests a stage bit or reads a boot key of this form); throws for two of either,
// or one without the other.
const STAGE_TEST = [0xfc, 0xa5, null, null, null, null, 0x28, 0xff, 0x8a, 0x01, 0xf2, 0x92, 0x88, 0xf2, 0x04, 0xc8, 0x06,
  0x80, 0x01, 0xca, 0x03, 0x00, 0xde, 0x80, 0x04];
const BOOT_KEY_STORE = [0x54, 0xf3, 0x00, 0xfc, 0x81, null, null, null, null, 0xfc, 0xc8, 0x03, 0x00, 0x00, 0x01];
export function bootState(img) {
  const stage = oneAt(img, STAGE_TEST, 'bootState', 'stage-bit tests'), key = oneAt(img, BOOT_KEY_STORE, 'bootState', 'boot key stores');
  if (stage === null && key === null) return { key: null, stage: null };
  if (stage === null || key === null) throw new Error(`bootState: ${stage === null ? 'no stage-bit test' : 'no boot key store'}, but the other`);
  return { key: u32(img, key + 5), stage: u32(img, stage + 2) };
}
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
// The wait for the end of a serial NOR read in the flash driver's poll routine (src/dev/snor.mjs S-SNOR, src/lab/loader.mjs
// H-SNORPOLL; docs/hle-gaps/4.6.md 4.6.34): `mov START,a0; mov (a0),d0; btst 1,d0; beq END; L: nop; mov (a0),d0; btst 1,d0;
// bne L; END: mov 1,d0; mov d0,(DONE); clr d0; mov d0,(UNIT)` (E143 0x50001e7e, L 0x50001e8a; E146 one byte on, E147
// 0x50001e6d; D). Returns {loop: L (disassembly notation), start, done, unit: the registers}, or null where the build has no
// such wait (the bodies whose main block lies in NAND); throws for two.
const SNOR_POLL = [0xfc, 0xdc, null, null, 0xd0, 0x98, 0x70, 0xf8, 0xec, 0x01, 0xc8, 0x09, 0xcb, 0x70, 0xf8, 0xec, 0x01, 0xc9, 0xfb,
  0x80, 0x01, 0xfc, 0x81, null, null, 0xd0, 0x98, 0x00, 0xfc, 0x81, null, null, 0xd0, 0x98];
export function snorPoll(img) {
  const at = oneAt(img, SNOR_POLL, 'snorPoll', 'waits for the end of a serial NOR read');
  return at === null ? null : { loop: 0x50000000 + at + 12, start: u32(img, at + 2), done: u32(img, at + 23), unit: u32(img, at + 30) };
}
// What the section loader's task (E143's USTART_L2 0x50024572, entry) does after its tenth post: `call CREQ; call TAIL,[],8;
// mov imm,a0; call PRINT; mov imm,a0; call MARK; ret` (E143 0x50024889..0x500248b1, TAIL 0x504262b5, PRINT 0x50002dd8; D).
// entry, creq (the post, E143 0x50036120) and the answer {tail} in disassembly notation; throws on another form.
const LOADER_POSTS = 10, LOADER_TASK_SPAN = 0x600;
export function loaderTail(img, entry, creq) {
  const callee = (o) => (0x50000000 + o + u32(img, o + 1)) >>> 0, from = entry - 0x50000000, posts = [];
  for (let o = from; o < from + LOADER_TASK_SPAN && posts.length < LOADER_POSTS; o++) if (img[o] === 0xdd && callee(o) === creq) posts.push(o);
  const o = posts.at(-1) + 7;
  if (posts.length !== LOADER_POSTS || !bytesAt(img, o, [0xdd, null, null, null, null, 0, 8, 0xfc, 0xdc, null, null, null, null, 0xdd]) || !bytesAt(img, o + 20, [0xfc, 0xdc, null, null, null, null, 0xdd, null, null, null, null, 0, 4, 0xdf])) {
    throw new Error(`loaderTail: the task ${h8(entry)} posts ${posts.length} times to ${h8(creq)} and does not end as read`);
  }
  return { tail: callee(o) };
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
// The load tier of each section (fact 'section_tiers', src/lab/secready.mjs's audit): how far the boot's start tasks
// have come when they first need it. The five tasks, USTART to USTART5, each open with the trace mark "UsrN\n" and end
// with "PrN\n", each mark held and loaded once (X, a byte scan of the 16 images with a section loader: USTART4's
// E143 0x501e9d57 and 0x501e9e7d, E142 0x50171a62 and 0x50171b3d). Between its marks a task names its sections in one
// of two ways, `mov n,d0` and a call (D):
// - of the stage wait, the function after bootState's stage test, which sleeps until bit n - 1 of the stages' ready word
//   is set (E143, E146, E147, whose loader task posts the per-section steps to the cores: E143 USTART 1, USTART2 2,
//   USTART3 3 and 4, USTART4 6 and 7, USTART5 8, 9 and 10, 0x500248d0 .. 0x501e9eee);
// - of the per-section step itself, the function that runs to the one store of the ready word; it waits for the
//   section's bit of COPIED first (the flash-copy bodies: E142 USTART 1 0x50025287, USTART2 2 0x50170df8, USTART3 3 and
//   4 0x50171327, 0x5017133d, USTART4 5 and 6 0x50171a8b, 0x50171adb, USTART5 7, 8 and 9 0x50171b82 .. 1bae).
// Either way nothing after the call runs before the section is in RAM. The tier is the task's: 0 for USTART to USTART3,
// 1 for USTART4, 2 for USTART5, which USTART3 starts after its sections' stages (E142 0x501719ff, 0x50171a27). null for
// a section no start task names, its order not read: 5 on E143, E146 and E147 (posted by the loader task, no wait for
// it anywhere) and on E139, E144 and E148 (stepped by the loader task itself after the copy, E139 0x50024e55).
// sectionOrder(img): {wait, step (null where no start task calls it), sites: [{n, task, at, by: 'wait' | 'step'}],
// tiers: [section 1's first]}, in the disassembly notation, or null where the image holds no section loader or stage
// test (the E118 family); throws for a mark not held and loaded once, a second step, a section two tasks name, or tiers
// that fall with the section number (the sections are copied in number order).
const START_TIERS = [0, 0, 0, 1, 2];     // USTART .. USTART5
const STEP_SPAN = 0x140;                 // the step's store of the ready word after its entry (E142 0xdd, E145 0x10e)
export function sectionOrder(img, stage = bootState(img).stage, sections = sectionLoader(img)) {
  if (sections === null || stage === null) return null;
  const { base } = imageBase(img), test = oneAt(img, STAGE_TEST, 'sectionOrder', 'stage-bit tests'), wait = test + STAGE_TEST.length;
  if (callAt(img, wait + 2)?.to !== test) throw new Error(`sectionOrder: no stage wait after the stage test ${h8(0x50000000 + test)}`);
  const store = oneAt(img, [0xfc, 0x81, ...le32(stage)], 'sectionOrder', "stores of the stages' ready word");
  if (store === null) throw new Error(`sectionOrder: no store of the stages' ready word ${h8(stage)}`);
  const mark = (name) => {
    const held = findString(img, `${name}\n`, { nul: true, after: true }), at = held.flatMap((o) => loadsOf(img, base + o));
    if (held.length !== 1 || at.length !== 1) throw new Error(`sectionOrder: the start task mark "${name}" is held ${held.length} times and loaded ${at.length} times, want once`);
    return at[0];
  };
  const sites = [], tiers = sections.ends.map(() => null);
  let step = null;
  START_TIERS.forEach((tier, i) => {
    const from = mark(`Usr${i + 1}`), to = mark(`Pr${i + 1}`);
    if (to <= from) throw new Error(`sectionOrder: start task ${i + 1} ends at ${h8(0x50000000 + to)}, before its start ${h8(0x50000000 + from)}`);
    let n = null;                        // the constant of a `mov n,d0` right before
    for (let p = from; p < to;) {
      const c = callAt(img, p), len = c?.len ?? insnLength(img[p], img[p + 1]);
      if (c && n !== null) {
        const by = c.to === wait ? 'wait' : c.to < store && store - c.to <= STEP_SPAN && runsTo(img, c.to, store) ? 'step' : null;
        if (by === 'step' && step !== null && step !== c.to) throw new Error(`sectionOrder: the start tasks call two steps, ${h8(0x50000000 + step)} and ${h8(0x50000000 + c.to)}`);
        if (by === 'step') step = c.to;
        if (by !== null) {
          if (n < 1 || n > tiers.length) throw new Error(`sectionOrder: ${h8(0x50000000 + p)} names section ${n} of ${tiers.length}`);
          if (sites.some((s) => s.n === n)) throw new Error(`sectionOrder: section ${n} named twice, at ${h8(sites.find((s) => s.n === n).at)} and ${h8(0x50000000 + p)}`);
          sites.push({ n, task: i + 1, at: 0x50000000 + p, by });
          tiers[n - 1] = tier;
        }
      }
      n = img[p] === 0x80 ? img[p + 1] : null;
      p += len;
    }
  });
  const read = tiers.filter((t) => t !== null);
  if (!read.length || read.some((t, i) => i && t < read[i - 1])) throw new Error(`sectionOrder: the start tasks give the sections the tiers ${JSON.stringify(tiers)}, not one order`);
  return { wait: 0x50000000 + wait, step: step === null ? null : 0x50000000 + step, sites, tiers };
}

// The boot chain's stage-3 module init that the lab's start skips (fact 'mm_init', src/lab/osd.mjs H-MMINIT): the
// chain traces each step, `mov <"3_8">,a0; call trace`, and then starts the step. The E143 and E144 families start a
// task there, `movhu (id),d0; exth d0; call` (E143 0x501e96f1, E144 0x5018f813, D); the E118 family calls a module's
// init directly, the call right after the trace's (E122 0x50186771 -> 0x50483a1f, which sets up two slot managers at
// 0xa18a37f4 and 0xa18a382c, their ids from the static words 0x60040e58.., whose methods the application's property
// reads reach, 0x502caa17 -> 0x50483c43 -> 0x504854cf `calls ((36,a2))`: without it E122's application start called
// address 0, X; E118 0x501765c7 -> 0x5046ae65 and E120 0x5016c018 ->
// 0x50447041, the same module's init in another form, two slots set up and then the slots' calls, D; the three
// near one place of E143's code, 0x50532e62, X: bin/xwhere.mjs). "3_8" is held, NUL-led and loaded once, on E143,
// E146, E147, E144, E139, E142, E140 and the E118 family, on no other of the 18 (X, a byte scan). Returns the init
// (disassembly notation), or null where the string is not held or a task is started there; throws for a string
// loaded more than once or a load not followed by a call.
const MM_INIT_TRACE = '3_8';
export function mmInit(img) {
  const { base } = imageBase(img);
  const loads = findString(img, MM_INIT_TRACE, { nul: true, after: true }).flatMap((o) => loadsOf(img, base + o));
  if (!loads.length) return null;
  if (loads.length > 1) throw new Error(`mmInit: "${MM_INIT_TRACE}" loaded at ${loads.map((p) => h8(0x50000000 + p)).join(', ')}, want one`);
  const trace = callAt(img, loads[0] + 6);
  if (!trace) throw new Error(`mmInit: the load of "${MM_INIT_TRACE}" at ${h8(0x50000000 + loads[0])} is not followed by a call`);
  const step = callAt(img, loads[0] + 6 + trace.len);
  return step ? 0x50000000 + step.to : null;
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
function oneAt(img, pat, rule, what, from = 0, to = img.length) {
  const at = [];
  for (let o = img.indexOf(pat[0], from); o >= 0 && o + pat.length <= to; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) at.push(o);
  if (at.length > 1) throw new Error(`${rule}: ${at.length} ${what} (${at.map((o) => h8(0x50000000 + o)).join(', ')}), want one`);
  return at.length ? at[0] : null;
}
const le32 = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24];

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

// The HLS media side of the card on the bodies whose application runs the media control itself (fact 'media',
// src/lab/media.mjs S-MEDIA and S-MDAEND; docs/model-survey.md findings 124 to 129 and 151). D at E122's addresses
// unless tagged, the E144 family's forms at E144's; the others by the same rule (X). On E143, E146, E147 and E148 the
// HLS function component formats the card and src/fw/models.mjs gives their addresses by hand (card_fs.hls); here the
// application has an event manager's process for it (OlyHfwOpeMdaCtrlProcessEvFw, a class those four do not hold), so
// the rule starts there:
// - the process's event handler (E122 0x506a7d08, E144 0x5084a3a1): the one function that compares the event with the
//   file module's progress 0x04020011 (`cmp imm32,d0`, fc c8 11 00 02 04) within MDA_HEAD bytes after its `movm
//   [..],(sp); add -n,sp` and allocates (operator new with the process's source file, `mov FILE,a0`) within MDA_FILE
//   bytes after the compare; it ends at the first `ret` with its movm's registers and frame. new: operator new, the
//   call after that load and the line's `mov imm,d1` (E122 0x5092fa4e)
// - cab: the handler's sends of its requests to the camera base (Cab_CameraBase, an HLS component): `mov
//   0xdeadbeef,d1; call (its trace); mov a3,a0; call POST` (E122 0x506a8002, 0x506a8167; POST 0x5073c573, which gens
//   the event to the camera base's reactive, D), the return addresses of POST's calls so placed (sites) and of its
//   other calls in the handler (other: 0x506a8101's, on the path of another command or an error, 0x506a80a2). The
//   E144 family's handler has a third site, on that other path after its `other` send (E144 0x5084a8d9, after
//   0x5084a864), and its last send is shared with it (0x5084a995), so a format's two sends are still the first and the
//   last. start, the media control's start (E122 0x506a819b, E144 0x5084a9bb; X: d0 the command, 1 at Format, d1 the
//   media), which opens `mov a0,(N,sp); mov a1,(N+4,sp); movbu d0,(N+8,sp)` (N 24, and 28 on E144, E139, E134, E137
//   and E125, X; E144's start takes a second media on the stack, `movhu (104,sp),d0`, D) and allocates the process
//   with its file within MDA_FILE bytes; one such opening on each of the 15 images that hold the class (X)
// - reception: OlyHfwReception's singleton creator, which returns the object in a0. Either it allocates it, `mov
//   (S),a0; cmp 0,a0; bne; mov n,d0; mov FILE,a0` with the class's source file (E122 0x506d0e75; the application's
//   getter 0x5069b01c, E143's 0x50abc5a3, caches what it returns), or the object is static and constructed in place
//   once, `mov (F),d0; cmp 0,d0; bne; inc d0; mov d0,(F); mov OBJ,a0; call CTOR; mov OBJ,a0; ret` (E144 0x50878729,
//   the object 0x6218ae04; also E139, E142 and E140, X), where the class is told by its vtable: one of its first
//   MDA_VT slots loads the class's file within MDA_VT_FILE bytes (E144 slot 5, 0x50878ada, at 0x50878b37). sync_slot:
//   the slot of the vtable (the ctor's `mov a0,a2; mov VT,d0; mov d0,(a2)`, E144 0x5087868c) that calls the receive
//   body with `mov 1,d0` where another slot calls it with `clr d0` (E122 slot 2, 0x506d119e, E143's 0x50af8c96's form;
//   E144 slot 2, 0x50878a66, and slot 1, 0x508787b5)
// - events.mount: the media manager's mount notification (E143's 711, E122's 13596, E144's 712): of the constructors
//   of the form `mov a1,a2; mov d1,d3; mov d0,d2; call; mov VT,d0; mov d0,(a0); mov ID,d0; movhu d0,(4,a0); mov
//   d2,(28,a0); mov d3,(32,a0); mov a2,(36,a0); ret` called within MDA_SEND bytes after an operator new with
//   CapMed_MediaManager.cpp (two on E122, X: 0x506a670d and 0x50771482, id 5627), the one whose sends give it the
//   mount states 2, 4 and 8 (`mov N,a1` just before the call; E144 0x5084a059 from 0x509379c4, 0x50937930 and
//   0x50937841); with that new's size (`mov 40,d0`, E122 0x5076f154): [ctor, size]
// - mount: the HLS mount state's getter and setter by media kind (E122 0x506a7488, 0x506a7597; E143 0x50aca51d,
//   0x50aca6b1; E144 0x508491e1, 0x508493a5): `clr d2; call; cmp 4,d0; beq; cmp 1,d0; beq; cmp K,d0; beq ...; bra; mov
//   (W),d2` and `cmp 4,d0; beq; cmp 1,d0; beq; cmp K,d0; beq ...; bra; mov (a0),d0; mov imm32,d1; mov d0,(W)`, with
//   three kinds or four; one setter, and of the getters of the form (three or more tables, X) the one with the
//   setter's kinds whose first word W the setter writes; kinds [4, 1, 32] (E143's third is 8), and [4, 1, 32, 8] on
//   E144, E139, E134, E137 and E125, whose getter reads kind 8 from kind 1's word (E144 0x61e4336c)
// - slots: the first slot's card switch code, of those the file layer registers with UI_IN, `mov CODE,d0; mov 3,d1;
//   mov FN,a0; call` (E122 0x50562ce6, 0x1506; E143 0x50877e75 and 0x50877e87; E144 0x5066d7e5 and 0x5066d7f7), the
//   ones the SD driver asks UI_IN's level getter for, `mov CODE,d0; call LEVEL; cmp 0,d0` (E122 0x50582a1d ->
//   0x50177e44, E144 0x506a3e96 -> 0x5010f862, the port's place of E143's 0x5014c015), with the media kind 4 (SD, the
//   getter's first); switch_level: that getter, one. The SD driver's asks are the ones within MDA_SD bytes of the
//   storage rule's command layer (X, the 19 images: 0x17db to 0x3214 bytes after it; the bodies register 0x121c,
//   0x101 and 0x2006 with UI_IN the same way and ask for them, or not, at least 0x57616 bytes away, and E139, E125,
//   E130, E133, E129 and E132 register 0x80 with another module and ask other getters for it, E139 0x509c5579). The
//   second slot (0x1518) is not read
// Returns undefined where the image holds no OlyHfwOpeMdaCtrlProcessEvFw (E143, E146, E147, E148, X), no file system
// (storage: fileSystem's fact) or a part is not read; complete on the 15 images that hold the class (X: the E118
// family, E144, E139, E134, E137, E142, E140, E125, E130, E145, E133, E129 and E132); throws for two handlers or a
// handler without its end or its operator new.
// The library numbers the lab adds to the fact (src/lab/storage.mjs storageFacts; D at E122's addresses and at
// E144's, the sessions X on each body that runs the side): the mount states as E143's (unmounted 0,
// unmountPreprocess's; mounted 8, S-CARD's start value; 2 and 8 the states of notifyRecMountEnd and mountProcEnd,
// which the application's handler (E122 0x506a8722, E143's 0x50acaeb5 by the map) turns into 193 and 195 as E143's),
// UI_IN's switch event 0x02020000 | code; the request event's closure at +28 (its base constructor 0x50697afc, E144
// 0x508372d6, stores a1 there), the closure's argument at +12 and function at +16 (its constructor 0x506d164f; its
// vt[0] 0x506d1691 calls fn(arg) when fn is not 0; E144's 0x50878f17 and 0x50878f59, the same instruction for
// instruction), and the media control's command 1, the format (getMediaCtrlCBC's 1 -> 16 in the application,
// 0x506a844c)
const MDA_PROC_FILE = 'OlyHfwOpeMdaCtrlProcessEvFw.cpp', MDA_RECEPTION_FILE = 'OlyHfwReception.cpp', MDA_MANAGER_FILE = 'CapMed_MediaManager.cpp';
const MDA_HEAD = 0x20, MDA_FILE = 0x60, MDA_BODY = 0x1000, MDA_SEND = 0x40, MDA_SLOTS = 4, MDA_SLOT_SPAN = 0x30;
const MDA_VT = 6, MDA_VT_FILE = 0x80, MDA_SD = 0x8000;
const MDA_PROGRESS = [0xfc, 0xc8, 0x11, 0x00, 0x02, 0x04], MDA_TRACE = [0xfc, 0xcd, 0xef, 0xbe, 0xad, 0xde];
const MDA_START = (n) => [0x43, n, 0x47, n + 4, 0xf8, 0x92, n + 8];
const MDA_STATIC = [0xfc, 0xa4, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0x40, 0xfc, 0x81, null, null, null, null, 0xfc, 0xdc];
const MDA_MOUNT_CTOR = [0x96, 0x87, 0x82, 0xcd, null, null, null, null, 0xfc, 0xcc, null, null, null, null, 0x60, 0x2c, null, null, 0xf8, 0x70, 0x04,
  0xf8, 0x18, 0x1c, 0xf8, 0x1c, 0x20, 0xf8, 0x38, 0x24, 0xdf];
const MDA_KINDS = [0xa0, 0x04, 0xc8, null, 0xa0, 0x01, 0xc8, null, 0xa0, null, 0xc8], MDA_GET_HEAD = [0x08, 0xcd];
const MDA_GET_WORD = [0xca, null, 0xfc, 0xa6], MDA_SET_WORD = [0xca, null, 0x70, 0xfc, 0xcd, null, null, null, null, 0xfc, 0x81];
export function mediaHls(img, storage = fileSystem(img)) {
  const rule = 'mediaHls', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), A = (o) => (o === null ? null : 0x50000000 + o);
  const fileAt = (name) => {
    const at = findString(img, name, { nul: true });
    if (at.length > 1) throw new Error(`${rule}: "${name}" held ${at.length} times, want one`);
    return at.length ? base + at[0] : null;
  };
  const procFile = fileAt(MDA_PROC_FILE);
  if (procFile === null) return undefined;
  const one = (list) => (list.length === 1 ? list[0] : null);
  const loads = (file) => new Set(file === null ? [] : loadsOf(img, file).filter((p) => img[p + 1] === 0xdc));   // mov FILE,a0
  const procLoads = loads(procFile);
  const loadsIn = (set, from, to) => [...set].filter((p) => p >= from && p < to).sort((x, y) => x - y);
  const next = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // the handler: its compare with the progress event, its entry and its end
  const handlers = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, MDA_PROGRESS) || !loadsIn(procLoads, o, o + MDA_FILE).length) continue;
    let e = -1;
    for (let k = 5; k <= MDA_HEAD && e < 0; k++) if (img[o - k] === 0xcf && bytesAt(img, o - k + 2, [0xf8, 0xfe])) e = o - k;
    if (e >= 0) handlers.push(e);
  }
  if (handlers.length !== 1) throw new Error(`${rule}: ${handlers.length} media control process handlers (${handlers.map(D).join(', ')}), want one`);
  const entry = handlers[0], mask = img[entry + 1], nregs = [...Array(8).keys()].filter((k) => mask & (1 << k)).length;
  const ret = [0xdf, mask, (256 - img[entry + 4]) + 4 * nregs];
  let end = -1;
  for (let p = entry; p < entry + MDA_BODY && end < 0; p++) if (bytesAt(img, p, ret)) end = p;
  if (end < 0) throw new Error(`${rule}: the handler ${D(entry)} has no ret [${mask.toString(16)}],${ret[2]} within 0x${MDA_BODY.toString(16)} bytes`);
  const first = loadsIn(procLoads, entry, end)[0], newCall = callAt(img, next(next(first)));
  if (!newCall) throw new Error(`${rule}: the handler's allocation at ${D(first)} calls no operator new`);
  // its sends to the camera base
  const traced = new Set(), posts = new Set();
  for (let p = entry; p < end; p++) {
    if (!bytesAt(img, p, MDA_TRACE)) continue;
    const c = callAt(img, p + 6), q = c ? p + 6 + c.len : -1, post = q >= 0 && img[q] === 0x9c ? callAt(img, q + 1) : null;
    if (c?.len === 7 && post) { posts.add(post.to); traced.add(q + 1 + post.len); }
  }
  const post = one([...posts]), sites = [], other = [];
  if (post !== null) for (const c of callsWhere(img, (t) => t === post)) if (c.at >= entry && c.at < end) (traced.has(c.at + c.len) ? sites : other).push(0x50000000 + c.at + c.len);
  const starts = [];
  for (let o = img.indexOf(0x43); o >= 0; o = img.indexOf(0x43, o + 1)) if (bytesAt(img, o, MDA_START(img[o + 1])) && loadsIn(procLoads, o, o + MDA_FILE).length) starts.push(o);
  const start = one(starts);
  // the reception's creator and its synchronous slot
  const recLoads = loads(fileAt(MDA_RECEPTION_FILE));
  const syncOf = (ctor) => {
    if (ctor === null || !bytesAt(img, ctor, [0x92, 0xfc, 0xcc, null, null, null, null, 0x62])) return null;
    const vt = u32(img, ctor + 3) - base, bodies = [];
    for (let i = 0; i < MDA_SLOTS; i++) {
      const fn = u32(img, vt + 4 * i) - base;
      for (let p = fn; p < fn + MDA_SLOT_SPAN && !isRet(img, p); p = next(p)) {
        const c = callAt(img, p);
        if (c && img[p - 1] === 0x00) bodies.push({ i, to: c.to, sync: false });
        else if (c && [1, 3, 5].some((k) => bytesAt(img, p - k - 2, [0x80, 0x01]))) bodies.push({ i, to: c.to, sync: true });
      }
    }
    const slot = one(bodies.filter((x) => x.sync && bodies.some((y) => !y.sync && y.to === x.to)))?.i ?? null;
    return slot === null ? null : { slot, vt };
  };
  // a heap singleton (E122): the creator allocates it with the class's file
  let creator = one([...recLoads].map((p) => p - 12).filter((e) => bytesAt(img, e, [0xfc, 0xa0, null, null, null, null, 0xb0, 0x00, 0xc9, null, 0x80, null])));
  let syncSlot = null;
  if (creator !== null) {
    let ctor = null;
    for (let p = next(next(next(creator + 12))), n = 0; n < 8 && ctor === null; n++, p = next(p)) {
      const c = callAt(img, p);
      if (c && c.to !== newCall.to) ctor = c.to;
    }
    syncSlot = syncOf(ctor)?.slot ?? null;
  } else {
    // a static one (E144): the creator constructs it in place once; the class is told by a slot of its vtable that
    // loads its file
    const statics = [];
    for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
      if (!bytesAt(img, o, MDA_STATIC)) continue;
      const c = callAt(img, o + MDA_STATIC.length + 4);
      if (!c || !bytesAt(img, o + MDA_STATIC.length + 4 + c.len, [0xfc, 0xdc, ...img.subarray(o + MDA_STATIC.length, o + MDA_STATIC.length + 4), 0xdf])) continue;
      const sync = syncOf(c.to);
      if (sync === null) continue;
      const fns = [...Array(MDA_VT).keys()].map((i) => u32(img, sync.vt + 4 * i) - base);
      if (fns.some((fn) => loadsIn(recLoads, fn, fn + MDA_VT_FILE).length)) statics.push({ o, slot: sync.slot });
    }
    const st = one(statics);
    if (st !== null) { creator = st.o; syncSlot = st.slot; }
  }
  // the mount notification: of the constructors of its form called after an allocation with the media manager's file,
  // the one its sends give the mount states 2, 4 and 8 (`mov N,a1` within the five bytes before a call, E122
  // 0x5076f37b, 0x5076f426, 0x5076f48e); with that allocation's size
  const ctors = new Map();
  for (const p of loads(fileAt(MDA_MANAGER_FILE))) {
    const size = img[p - 2] === 0x80 ? img[p - 1] : null, at = next(next(p)), nw = callAt(img, at);
    if (size === null || nw?.to !== newCall.to) continue;
    for (let q = next(at); q < p + MDA_SEND; q = next(q)) {
      const c = callAt(img, q);
      if (c && bytesAt(img, c.to, MDA_MOUNT_CTOR)) { ctors.set(c.to, size); break; }
    }
  }
  const states = (to) => new Set(callsWhere(img, (t) => t === to).flatMap((c) => [0, 1, 2, 3].filter((k) => img[c.at - k - 2] === 0x95).map((k) => img[c.at - k - 1])));
  const mount = one([...ctors].filter(([to]) => [2, 4, 8].every((n) => states(to).has(n))));
  // the mount state's getter and setter, by their compares of the media kinds, three or four (several getters of the
  // form read as many tables, X: the one with the setter's kinds whose SD word, `mov (W),d2` after the compares, the
  // setter's `mov d0,(W)` writes)
  const gets = [], sets = [];
  for (let o = img.indexOf(0xa0); o >= 0; o = img.indexOf(0xa0, o + 1)) {
    if (!bytesAt(img, o, MDA_KINDS)) continue;
    const kinds = [];
    let p = o;
    for (; img[p] === 0xa0 && img[p + 2] === 0xc8; p += 4) kinds.push(img[p + 1]);
    if (bytesAt(img, p, MDA_SET_WORD)) sets.push({ o, kinds, word: u32(img, p + MDA_SET_WORD.length) });
    if (o >= 6 && bytesAt(img, o - 6, MDA_GET_HEAD) && bytesAt(img, p, MDA_GET_WORD)) gets.push({ o: o - 6, kinds, word: u32(img, p + MDA_GET_WORD.length) });
  }
  const set = one(sets);
  const get = set === null ? null : one(gets.filter((g) => g.word === set.word && g.kinds.join() === set.kinds.join()));
  // the card slots' switch codes: those the file layer registers with UI_IN and the SD driver, the code within MDA_SD
  // bytes of the storage rule's command layer, asks UI_IN's level getter for (the bodies' other switches registered
  // the same way are asked from elsewhere, X)
  const sd = storage ? storage.command - 0x50000000 : null, asks = new Map();
  for (let o = img.indexOf(0x2c); o >= 0 && sd !== null; o = img.indexOf(0x2c, o + 1)) {
    const c = callAt(img, o + 3), code = img[o + 1] | img[o + 2] << 8;
    if (c && Math.abs(o - sd) < MDA_SD && bytesAt(img, o + 3 + c.len, [0xa0, 0x00])) asks.set(code, [...(asks.get(code) ?? []), c.to]);
  }
  const codes = [];
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) {
    const code = img[o + 1] | img[o + 2] << 8;
    if (bytesAt(img, o + 3, [0x85, 0x03, 0xfc, 0xdc]) && callAt(img, o + 11) && asks.has(code) && !codes.includes(code)) codes.push(code);
  }
  const level = one([...new Set(codes.flatMap((code) => asks.get(code)))]);
  if ([creator, syncSlot, mount, get, level, post, start].includes(null)) return undefined;
  return {
    reception: A(creator), sync_slot: syncSlot, new: 0x50000000 + newCall.to, events: { mount: [0x50000000 + mount[0], mount[1]] },
    mount: { get: A(get.o), set: A(set.o), kinds: set.kinds },
    slots: [{ kind: 4, switch: codes[0] }], switch_level: A(level),
    cab: { start: A(start), post: A(post), sites, other },
  };
}

// REC's whole-file recorder (fact 'recorder', src/lab/storage.mjs S-RECFILE): the function that records a file from a
// buffer as REC_FILE's modules record one (E143 0x519f9dd7, D). It takes its requests' blocks, `mov 64,d0; call ALLOC;
// mov a0,(..,sp); mov 100,d0; call ALLOC; mov a0,(..,sp); mov 116,d0; call ALLOC` (the DCF numbering block, the
// directory entry's and the chain write's), then calls in turn the recorder's lock (E143 0x5054a850), the camera's
// clock read into its time record (0x5012b7cd: the sub-CPU's RTC through 0x5005a59e; X, the record {u16 year, month,
// day, hour, minute, second, pad, u16 status at +8} of the lab's clock, 2022-01-01 00:00:00 status 10501 while it is
// not set), the new file's fnode (0x5054a894: FILECLBK's code 0x32), the cluster reservation (0x5054a9e3), the chain
// write (0x5054aa51: 0x54), the directory entry (0x5054acea: 0x66), the fnode's registration (0x5054ae50: 0x33), on an
// error the fnode's cancel (0x5054af1d: 0x36) instead, and the unlock (0x5054a860). The open's, the entry's and the
// registration's builders each send their code by `mov CODE,d1; call` (85 CODE, then the call, on E144 and E148
// after an `exth d0`, 18) once within REC_BUILD bytes (E143 0x5054a947, 0x5054ae40, 0x5054aebc; E144's registration
// 0x50400745). One such recorder on E143, E146, E147, E144 and E148, none on the other 13
// images (X, a byte scan), whose recording modules build the same requests in their own functions (not read).
// Returns {time: the clock read's entry}, the one the lab calls for a picture's time stamp, or null where no recorder
// is found; throws for two, or for one whose builders do not send STORAGE_LIB's codes.
// The DCF database's picture counts (fact 'dcf.counts', src/lab/camapp.mjs S-CARD): a table of 52 bytes a slot, +0
// the total and +4 + 4 * type the count of each type 1..8 (+40 type 255, +44 type 9, +48 type 33), which the
// database's count update adds to (E143 0x50874b48, from the registration 0x50879bc7) and the media API's image count
// (0x503feea4) reads through its getter, `mov d1,d2; extbu d2; cmp 255,d2; bne; exthu d0; udfu01 52,d0; add
// T,d0; mov d0,a0; mov (40,a0),d0` (E143 0x502d1799, T 0xa33aa5b4, D). One such getter on each of the 18 expanded
// images (X, a byte scan). Returns T; throws for none or two.
const DCF_COUNT_GET = [0x86, 0x16, 0xfa, 0xca, 0xff, 0x00, 0xc9, null, 0x1c, 0xf9, 0x14, 0x34, 0xfc, 0xc0, null, null, null, null, 0xf1, 0xe0,
  0xf8, 0x00, 0x28];
export function dcfCounts(img) {
  const at = oneAt(img, DCF_COUNT_GET, 'dcfCounts', 'count getters');
  if (at === null) throw new Error('dcfCounts: no DCF count getter');
  return u32(img, at + 14);
}
// The picture file API's erase calls (fact 'erase', src/lab/camapp.mjs H-OBJDEL; docs/model-survey.md findings 137
// and 140). D on E143, api_picfile.c, whose functions each open by loading their own API id for the trace's enter
// call (`mov ID,d0; call`), the id its other trace calls carry in a0:
// - object_delete (id 0x7000f, 0x503fd974: d0 drive, d1 the picture's index, a0 the part) builds the DCF edit's
//   request: for a part 1, 2 or 3 the option 4, 2 or 1 and FILECLBK's code 40 (0x28, DCFED_OBJ_DEL_PART), else the
//   option 0 and the code 33 (0x21, DCFED_OBJ_DEL: `mov 33,d0; mov d0,(M,sp)`, 0x503fda48), then the fnode of the
//   index (0x50874bc9) to the block's +4 and the API's sender (0x503eb960, target 17: FILECLBK's queue, the reply to
//   the API's queue);
// - attribute (id 0x70012, 0x503fdcb1: d0 drive, d1 the index) answers the fnode's byte +89 (`movbu (89,aN),dM`,
//   0x503fdd28), whose bit 0 the DCF edit's lock sets and its unlock clears (0x50872e87, 0x50872ea8) and whose
//   object delete erases nothing where it is set (0x508728bc);
// - erase_all (id 0x70010, 0x503fdaf6: d0 the media; 2 or more returns 0) builds the DCF edit's ALL_DELETE request:
//   +2 the media, +12 0, FILECLBK's code 37 (0x25: `mov 37,d0; mov d0,(40,sp)`, 0x503fdba2), and posts it through
//   the API's sender with the API's reply queue (0x503fdbdc), returning the token (src/lab/media.mjs S-MDACTRL's
//   erase all; docs/hle-gaps/4.8.md 4.8.15). An image without it gives erase_all null;
// - unlock_all (id 0x70025, 0x503ff28b: d0 the media, d1 1 to lock, else unlock; a media 2 or more, or 0x8010,
//   returns 0) builds the DCF edit's request for every picture: +2 the media, +12 the option 0x40000 (the edit's
//   walk of all objects, 0x50872dfc: option bits 0x60000), FILECLBK's code 35 (0x23, OBJ_LOCK) for d1 1, else 36
//   (0x24, OBJ_UNLOCK: `mov 36,d0`, 0x503ff365), posted as the erase all's (src/lab/media.mjs S-MDACTRL's unlock
//   all, the media control's command 5). An image without it gives unlock_all null;
// - rating_erase (id 0x7004e, 0x5040263e: d0 the media) builds the erase all's ALL_DELETE request with +12 the option
//   0x10 (`or 16,d0`, 0x504026ad) and +20 1, FILECLBK's code 37 (`mov 37,d0`, 0x504026e6), posted as the erase
//   all's: with the option bit 0x10 the edit's walk keeps every picture whose Exif Rating (tag 0x4746) is +20 or
//   more (0x508734aa, 0x50873fbc; S-MDACTRL's rating-exclusive erase all, command 6). An image without it gives
//   rating_erase null.
// The entry of each is the greatest call target within API_ENTRY bytes before its id's load that starts a function. One
// load of each id in d0 on 17 images, none on E118 and E120 (X, a byte scan; E144's and E130's functions read as E143's, D: E144
// 0x502dfa9f.., E130 0x502d7450..).
// Those two builds trace with the function's name instead of the id (`mov 1,d0; mov NAME,a0; call`, D: E118
// 0x502babe1, "api_picfile_Erase_Object"), which the other images but E122 do not hold (X); E122 loads both, in the
// same functions. So where an image loads neither of the first two ids, each function is the one that loads its name:
// - api_picfile_Erase_Object (E118 0x502babdd, E120 0x502af026) is the object delete, E143's instruction for
//   instruction but for the traces: parts 1, 2, 3 to the options 4, 2, 1 and code 40, else 0 and 33 (0x502bac3a);
// - api_picfile_Get_AttrObject (0x502bad05, 0x502af15c) reads the byte +89 (0x502bad2b, 0x502af182; E120's clears
//   bit 0 on a medium whose state, its 0x502abde6, is 2);
// - api_picfile_EraseAll_Object (0x502bac7c, 0x502af0cc) sends 37 (0x502bacc5, 0x502af115);
// - api_picfile_LockAll_Object (0x502bb4f6, 0x502af9f1) sends 35 for d1 1, else 36, with the option 0x40000, in d1
//   (`mov 35,d1; bra; mov 36,d1`, 0x502bb55d, 0x502afa58), after a `mov 36,d1` that is its block's length.
// The rating's erase has no name there and is null.
// Returns {object_delete, attribute, erase_all, unlock_all, rating_erase}, or null where neither the first two ids nor
// their names are loaded; throws for an id or a name loaded twice, a load with no call target before it, or a function
// without its code or its read within API_BODY bytes of whole instructions.
const API_OBJECT_DELETE = 0x7000F, API_ATTRIBUTE = 0x70012, API_ERASE_ALL = 0x70010, API_UNLOCK_ALL = 0x70025, API_RATING_ERASE = 0x7004E,
  API_LOCK = 0x70013, API_SHARE_SET = 0x70036, API_SHARE_GET = 0x70038, API_ENTRY = 0x20, API_BODY = 0x200;
const API_NAMES = new Map([[API_OBJECT_DELETE, 'Erase_Object'], [API_ATTRIBUTE, 'Get_AttrObject'], [API_ERASE_ALL, 'EraseAll_Object'], [API_UNLOCK_ALL, 'LockAll_Object'],
  [API_LOCK, 'Lock_Object'], [API_SHARE_SET, 'ChangeSelect_ShareObject'], [API_SHARE_GET, 'Get_ShareObject']]);
const DCFED_OBJ_DEL = 0x21, DCFED_OBJ_UNLOCK = 0x24, DCFED_ALL_DELETE = 0x25, FNODE_ATTR = 89, FNODE_FLAGS = 86;
const LOCK_OR_UNLOCK = [0x85, DCFED_OBJ_UNLOCK - 1, 0xca, 0x04, 0x85, DCFED_OBJ_UNLOCK];   // mov 35,d1; bra; mov 36,d1
// The functions of the picture file API by their ids (pictureErase's comment): {named: whether the build traces with
// the names, fn(id, what, has): the function's address, null where its id or name is not loaded; has(q): the code it
// must hold, at offset q}
function pictureApi(img, rule) {
  const D = (o) => h8(0x50000000 + o);
  const idLoad = (id) => oneAt(img, [0xfc, 0xcc, ...le32(id)], rule, `loads of the API id 0x${id.toString(16)} in d0`);
  const nameLoad = (id) => {
    if (!API_NAMES.has(id)) return null;
    const { base } = imageBase(img), name = `api_picfile_${API_NAMES.get(id)}`;
    let at = findString(img, name, { nul: true, after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0));
    // (the share state's change of one picture and that of a selection trace with one name: the first is the picture's)
    if (id === API_SHARE_SET && at.length === 2) at = [Math.min(...at)];
    if (at.length > 1) throw new Error(`${rule}: ${at.length} loads of ${name} (${at.map(D).join(', ')}), want one`);
    return at.length ? at[0] : null;
  };
  const named = idLoad(API_OBJECT_DELETE) === null && idLoad(API_ATTRIBUTE) === null, loadOf = named ? nameLoad : idLoad;
  // a function's entry: right after another's return, or after its own `movm [..],(sp); add -n,sp` (callScan reads calls
  // at every byte, so a target can lie inside an instruction: E122's 0x502d735c, X)
  const starts = (o) => isRet(img, o - 3) || (img[o - 5] === 0xcf && img[o - 3] === 0xf8 && img[o - 2] === 0xfe);
  const fn = (id, what, has) => {
    const load = loadOf(id);
    if (load === null) return null;
    const { to } = callScan(img);
    let entry = -1;
    for (let i = 0; i < to.length; i++) if (to[i] <= load && to[i] > load - API_ENTRY && to[i] > entry && starts(to[i])) entry = to[i];
    if (entry < 0) throw new Error(`${rule}: no function's call target within 0x${API_ENTRY.toString(16)} bytes before the ${named ? 'name' : 'id'}'s load at ${D(load)}`);
    for (let q = entry; q < entry + API_BODY; q += insnLength(img[q], img[q + 1])) if (has(q)) return 0x50000000 + entry;
    throw new Error(`${rule}: the function at ${D(entry)} (API ${named ? API_NAMES.get(id) : `id 0x${id.toString(16)}`}) has no ${what} within 0x${API_BODY.toString(16)} bytes`);
  };
  return { named, fn };
}
export function pictureErase(img) {
  const { named, fn } = pictureApi(img, 'pictureErase');
  const del = fn(API_OBJECT_DELETE, "`mov 33,d0` (the DCF edit's object delete)", (q) => img[q] === 0x80 && img[q + 1] === DCFED_OBJ_DEL);
  const attr = fn(API_ATTRIBUTE, "`movbu (89,aN),dM` (the fnode's attribute)", (q) => img[q] === 0xf8 && (img[q + 1] & 0xf0) === 0x40 && img[q + 2] === FNODE_ATTR);
  const all = fn(API_ERASE_ALL, "`mov 37,d0` (the DCF edit's ALL_DELETE)", (q) => img[q] === 0x80 && img[q + 1] === DCFED_ALL_DELETE);
  const unlock = fn(API_UNLOCK_ALL, "`mov 36,d0` (the DCF edit's OBJ_UNLOCK)", (q) => (img[q] === 0x80 && img[q + 1] === DCFED_OBJ_UNLOCK) || (named && bytesAt(img, q, LOCK_OR_UNLOCK)));
  const rating = fn(API_RATING_ERASE, "`mov 37,d0` (the DCF edit's ALL_DELETE)", (q) => img[q] === 0x80 && img[q + 1] === DCFED_ALL_DELETE);
  return del === null || attr === null ? null : { object_delete: del, attribute: attr, erase_all: all, unlock_all: unlock, rating_erase: rating };
}
// The picture file API's calls behind the wizard's Protect and Share Order (fact 'picture_edit', src/lab/camapp.mjs
// H-PLAYEDIT), each by its id or its name as the erase calls above:
// - lock (id 0x70013, E143 0x503fdd97: d0 drive, d1 the picture's index, a0 1 to lock, else unlock) builds the DCF
//   edit's request for the index's fnode: +2 the drive, +4 the fnode, +12 the option 0x10000, FILECLBK's code 35 (0x23,
//   OBJ_LOCK) for a0 1, else 36 (0x24, OBJ_UNLOCK: `mov 36,d0`, 0x503fded7), posted with the API's reply queue; it
//   returns the token. D, X: E143's own Protect under control camapp 3 calls it (0x50c34c6d);
// - share_set (id 0x70036, E143 0x50400a78: d0 drive, d1 the index, a0 the state) changes the share state of one
//   picture. Two generations: E143, E146, E147, E144, E148 and E139 have a state for each image size, 0 none, 0x201,
//   0x301 and 0x101 (`cmp 0,d3; beq; cmp 513,d3`, 0x50400ada), the others 0 and 1 (E122 0x502d95aa, E130; D). It
//   answers 0, or 1 where it changed nothing (0x50400ad2, 0x50400b23);
// - share_get (id 0x70038, E143 0x50400cb4: d0 drive, d1 the index) answers the state from the fnode's flags (+86:
//   `mov 86,a3`, 0x50400d0c; the older form's bit 0x100, E130 0x502db20f).
// share_size: the setting whose value picks the state a mark sets, on the bodies with the sizes: 0 0x201, 1 0x301, 2
// 0x101 (the component's own choice, E143 0x50c3bfdb..: `mov ID,d0; call; cmp 1,d3; beq; cmp 2,d3; beq; cmp 0,d3; beq;
// bra; exthu d0; mov 513,d1; cmp 0,d0; beq; mov 769,d1; cmp 1,d0; beq; mov 257,d1; cmp 2,d0`; X: one on each of the six
// images, none on the other 13, a byte scan), else null.
// On E118 and E120 the selection's share function traces with the same name as the single picture's (E118 0x502bbfa6
// and 0x502bc038, D): the first is the picture's.
// Returns {lock, share_set, share_get, share_size}; throws where a call is not read, or where the two signs of the
// sizes disagree.
const SHARE_STATES = [0x201, 0x301, 0x101];
const SHARE_CHOICE = [0x2c, null, null, 0xdd, null, null, null, null, null, null, 0xaf, 0x01, 0xc8, null, 0xaf, 0x02, 0xc8, null, 0xaf, 0x00, 0xc8, null, 0xca, null, 0x1c,
  0x2d, 0x01, 0x02, 0xa0, 0x00, 0xc8, null, 0x2d, 0x01, 0x03, 0xa0, 0x01, 0xc8, null, 0x2d, 0x01, 0x01, 0xa0, 0x02, 0xc8];
export function pictureEdit(img) {
  const rule = 'pictureEdit', { fn } = pictureApi(img, rule), same = (b) => (b >> 2 & 3) === (b & 3);   // same: `op imm,Rn`'s byte
  let sized = false;
  const lock = fn(API_LOCK, "`mov 36,dN` (the DCF edit's OBJ_UNLOCK)", (q) => (img[q] & 0xf0) === 0x80 && same(img[q]) && img[q + 1] === DCFED_OBJ_UNLOCK);
  const share_set = fn(API_SHARE_SET, 'test of the states', (q) => {
    if ((img[q] & 0xf0) !== 0xa0 || !same(img[q]) || img[q + 1] !== 0 || img[q + 2] !== 0xc8) return false;           // cmp 0,dN; beq
    sized = img[q + 4] === 0xfa && (img[q + 5] & 0xfc) === 0xc8 && (img[q + 6] | img[q + 7] << 8) === SHARE_STATES[0];   // cmp 513,dN
    return sized || ((img[q + 4] & 0xf0) === 0xa0 && !same(img[q + 4])) || (same(img[q + 4]) && img[q + 5] === 1);       // cmp 1
  });
  const share_get = fn(API_SHARE_GET, "read of the fnode's flags (+86)", (q) => (img[q] === 0xf8 && (img[q + 1] & 0xf0) === 0x60 && img[q + 2] === FNODE_FLAGS)
    || ((img[q] & 0xf0) === 0x90 && same(img[q]) && img[q + 1] === FNODE_FLAGS));
  if (lock === null || share_set === null || share_get === null) throw new Error(`${rule}: no call of the API's ${lock === null ? 'lock' : 'share state'}`);
  const at = oneAt(img, SHARE_CHOICE, rule, 'choices of the share state by the size');
  if ((at !== null) !== sized) throw new Error(`${rule}: the API's share state ${sized ? 'has' : 'has no'} sizes and the component ${at === null ? 'chooses none' : 'chooses one'}`);
  return { lock, share_set, share_get, share_size: at === null ? null : img[at + 1] | img[at + 2] << 8 };
}
// The HLS media layer's status word of the SD card in the first slot (fact 'media_status', and through bin/port.mjs
// the place of E143's MEDIA_STATUS_E143; src/lab/camapp.mjs S-CARD's CARD_STATUS; docs/model-survey.md finding 138).
// D on E143: the status setter (0x50aca703, which the HLS media manager calls with OK after a mount, 0x50bb8183) opens
// `mov d0,d2; cmp 4,d2; beq; cmp 8,d0; beq; cmp 1,d0; beq` and stores d1 to the word of the medium d0: 4 the SD card
// (0x60360bec, the medium the mount state's setter also takes first, mediaHls), 8 the second slot's, 1 the internal
// one's. The E144 family's and the E118 family's setters have a fourth case, 32, and their four words lie 8 bytes
// apart (D on E130 0x506ff7fd: 4 0x62399b14, 8 0x62399b0c, 1 0x62399b04, 32 0x62399afc; E122 0x506a75e9); the map
// placed E143's word 8 bytes low, on the second slot's, on E137, E142, E140, E130, E145, E133, E129, E132, E122, E118
// and E120 (X: src/fw/ports.mjs before this rule). One such opening on each of the 19 expanded images, its medium-4
// branch to `mov d1,(abs32)` (X, a byte scan). Returns that word; throws unless one opening, or where its branch is not
// that store.
const MEDIA_STATUS_SET = [0x82, 0xaa, 0x04, 0xc8, null, 0xa0, 0x08, 0xc8, null, 0xa0, 0x01, 0xc8];
export function mediaStatus(img) {
  const at = oneAt(img, MEDIA_STATUS_SET, 'mediaStatus', 'media status setters');
  if (at === null) throw new Error('mediaStatus: no media status setter');
  const sd = at + 3 + (img[at + 4] << 24 >> 24);
  if (img[sd] !== 0xfc || img[sd + 1] !== 0x85) throw new Error(`mediaStatus: the setter ${h8(0x50000000 + at)}'s medium 4 branches to ${h8(0x50000000 + sd)}, not a \`mov d1,(abs32)\``);
  return u32(img, sd + 2);
}
// The HLS media layer's mount state word of the SD card in the first slot (fact 'mount_state', and through bin/port.mjs
// the place of E143's MOUNT_STATE_E143; src/lab/camapp.mjs S-CARD's first CARD_STATE word; docs/model-survey.md finding
// 155). D on E143: the mount state's setter (0x50aca6b1, mediaHls's `mount.set` form) compares the medium with 4, 1
// and 8 and branches each to its store, `mov (a0),d0; mov imm32,d1; mov d0,(W)`; medium 4's (the SD card) is the code
// right after the compares' `bra` (0x50aca6bf, W 0x60360bfc at 0x50aca6c6; E122 0x506a75ac, W 0x616022d8). One such
// setter on each of the 19 expanded images, with [4, 1, 8], [4, 1, 32] or [4, 1, 32, 8], medium 4 first and its
// branch to the code after the `bra` (X, a byte scan).
// The map had placed E143's word on E122's 0x601f1e06 and E118's 0x601dd7ca, data bytes it had paired as code, where
// the votes for E122's 0x616022d8 and 0x616022e4 (medium 1's) tied at 4 each (X: bin/port.mjs at master 4e08ef9; the
// earlier ports had 0x616022d8 and 0x615e04a4, the setter's). Returns W; throws unless one setter, or where medium 4
// is not its first medium or does not branch to the code after the compares.
export function mountState(img) {
  const found = [];
  for (let o = img.indexOf(0xa0); o >= 0; o = img.indexOf(0xa0, o + 1)) {
    if (!bytesAt(img, o, MDA_KINDS)) continue;
    const kinds = [];
    let p = o;
    for (; img[p] === 0xa0 && img[p + 2] === 0xc8; p += 4) kinds.push({ kind: img[p + 1], to: p + 2 + (img[p + 3] << 24 >> 24) });
    if (bytesAt(img, p, MDA_SET_WORD)) found.push({ o, p, kinds });
  }
  if (found.length !== 1) throw new Error(`mountState: ${found.length} mount state setters (${found.map((f) => h8(0x50000000 + f.o)).join(', ')}), want one`);
  const [{ o, p, kinds }] = found;
  if (kinds[0].kind !== 4 || kinds[0].to !== p + 2) {
    throw new Error(`mountState: the setter ${h8(0x50000000 + o)}'s first medium ${kinds[0].kind} branches to ${h8(0x50000000 + kinds[0].to)}, not medium 4 to the store after its \`bra\` (${h8(0x50000000 + p + 2)})`);
  }
  return u32(img, p + MDA_SET_WORD.length);
}
const REC_ALLOC = [[0x80, 0x40, 0xdd], [0x80, 0x64, 0xdd], [0x80, 0x74, 0xdd]], REC_ALLOC_GAP = 16, REC_CALLS = 10, REC_SPAN = 0x100;
const REC_BUILD = 0x1c0;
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

// REC_FILE's task natively (fact 'rec_file', src/lab/rec.mjs; docs/hle-gaps/4.8.md 4.8.10): the EXIF module's template,
// REC's module init, REC_FILE's task and the packet REC_IMAGE posts it, REC_IMAGE's rec_jpeg_exec with the image
// pipeline's seams, and REC_FILE's file contexts, read at the port's place of E143's CPU 0 kcb (KCB0_E143). D on E143
// (REC_FILE_E143: the values src/lab/rec.mjs gave by hand before the rule) unless tagged:
// - REC's functions by their traces: REC keeps a table of {name, id} pairs that opens {"ERROR TRACE ID", 1},
//   {"rec_main", 2} (E143 0x506bdb88; another module's table opens with the same string, E146 0x50a00f3c, X), and a
//   trace call loads `or K,d0; ...; mov (id - 1) << 16 | line,d1` (rec_jpeg_exec 0x505497f6: K 0x31000000,
//   0x00880069, its id 0x89).
//   K 0x31000000 in rec_jpeg_exec, rec_jpeg_make_image and rec_file_record, at their entries, 0x10020000 in "REC
//   post_msg" (0x50539943); each is the function that holds its trace (0x505497e5, 0x50549b42, 0x5053fec0,
//   0x5053990f; one each on E146 and E147, X; that the code is the id less one is X on these, not read in the call)
// - task {id, entry, flag, queue, handled}: REC_FILE receives its queue with the file name "rec_file.c", `movhu
//   (Q),d0; mov a2,a0; exth d0; mov SIZE,d1; mov "rec_file.c",a1; call; cmp 0,d0; bne; mov a2,a0; call H` (0x5053f1eb,
//   the one such receive), handled H's return (0x5053f20d), packet.size SIZE (316); the task, the static task
//   (taskRows) that runs to it (27, 0x5053f1a4); right before its entry the init that binds the queue to its flag,
//   `movhu (Q),d0; movhu (F),d1; exth d0; exth d1; mov 2,a0; call; clr d0; ret` (0x5053f189), flag F; init, REC's
//   module init, the one caller of that bind (0x50539665, the call 0x5053967f)
// - packet.post: "REC post_msg"'s function, which a load of Q outside REC_FILE's own leads to (REC_IMAGE's posts
//   0x50541f16 and 0x50542359; the object-name list's load leads to a print, 0x50002f6d)
// - packet.fields: by the packet dump (the function that loads the field name "pExifParam ", 0x50541561): each field
//   is read and its padded name loaded before the call that prints them, `mov`, `movhu` or `movbu` to d0 from a3, the
//   packet, a2, a3 + N (`mov N,a2; add a3,a2`), or a1, the record a3 points at once moved past the packet's fields
//   (`add P,a3; mov (a3),a1`: E146 and E147, after a return a conditional branch skips, X); the fields the lab writes
//   or reads with their widths, which must lie in the packet; and Command (4 bytes, +52; E146 and E147 +36), which
//   REC_MAIN copies from the requester's message and dispatches on, the still's handler being Command 16's case (D on
//   the three: its jump table's entry 16, for the request's Mode 4113, the handler that sets Mode 4097), and which
//   rec_ImgPro_CreateParam's extension reads for the size of its first buffer (S-RECREQ gives it 16; this version's
//   dump only: the other versions' rules do not read it); and RecordMediaMode (1 byte, +297; E146 and E147 +267), the
//   save mode REC_MAIN copies from the request and REC_FILE's double-slot test reads (0x5053dcf8; S-RECREQ gives it
//   the setting's value, docs/hle-gaps/4.8.md 4.8.14; this version's dump only too)
// - jpeg: make_image (S-JPEGENC) by its trace; rec_jpeg_exec by its trace too, read as the form but not given since
//   2026-11-11 (no stand-in reads it: REC_IMAGE's task runs it); header, the size rec_jpeg_exec clears before the
//   encode, the
//   first `mov H,d1` below 0x10000 in it (41984, 0x5054986f), its next call the header clear (0x5054c982), whose first
//   call into the image is the image engine's fill (0x5048ee61, its return 0x5054c9da: read as the form, not given,
//   since the imgpro unit runs the fill natively and no stand-in reads it, 2026-11-11); image: the dump's Addr and
//   Size, in the packet on E143 (188 and 192, record null), in the record on E146 and E147 (8 and 12; X: rec_jpeg_exec
//   stores the buffer there and reads the size from there after the header maker), with the record's init, the
//   function that ends `mov 1,d0; movbu d0,(48,a2); mov a2,(P,a3); ret` after clearing N bytes, `mov N,d1` (E146
//   0x5052b008, 52 bytes; REC_IMAGE calls it with a record on its stack, 0x5051ee45, D): {record: {init, bytes, at: P}}
// - contexts: rec_file_record's (by its trace) file contexts for Media 0 and Media 1 (the drive: the second where
//   Media is 1; not Media2's, as said before 2026-11-11), `movhu (Media,a3),d0; mov C0,a2; cmp 1,d0; bne; mov C1,a2`
//   (0x5053ff29)
// - exif: the template's copy, `mov T,a1; mov -N,d1; setlb; mov (a1),d0; inc4 a1; mov d0,(a0); inc4 a0; inc d1; lne;
//   retf` (0x504298f9; size 4N, 92252), right after the template init's `call cflush; ret` (cflush its return,
//   0x504298f6), a function that loads T into a0 first and that the module init `call; clr d0; ret` right before it
//   calls (init 0x504298bd); the EXIF set's dates, `add DTO,a2; add TIME,d3; mov a2,a0; mov d3,a1; mov CODE,d0; call
//   FORMAT`, then DTO copied twice, `mov (..,sp),a0; mov a2,a1; add TO,a0; call COPY` (0x5042c16a: time 37800, code
//   0x4200, original 4089, created 4109, modified 1364); tags: the EXIF module's tag table ({u16 tag, u16 type, u32
//   bytes, u32 offset}, the entries around DateTime's {0x0132, 2, 20}, body 0x6058e0): Make's, Model's and
//   DigitalZoomRatio's offsets, its three dates the date set's; crop, the crop areas of a JPEG and a RAW, `cmp 3,d0;
//   bne; mov (..,sp),a0; add RAW,a0; bra; mov (..,sp),a0; add JPEG,a0; movhu (a0),d0; movhu (4,a0),d1` after the
//   FileType's read (0x5053efd4 and 0x50542a3a, the same areas); set, the EXIF set as TAKE's takepic calls it
//   (0x503bd48e, a0 the shot's block): the module's wrapper `call S; ret [],4` (0x5042992d), the one call to S, the
//   function that holds the date set (S 0x5042b50d, its entry within EXIF_SET_SPAN bytes before it)
// - clock_set: the camera's clock setting, the function that ends right before the clock read (fact 'recorder') with
//   `mov 10499,d0; movhu d0,(8,a2); ret` (0x5012b7a7; the storage test sets the clock with it, X)
// E146 and E147 read every part (X: their sessions record S2's file natively with them; E146's values as read by hand
// before the rule, D). The E144 family's REC is another version (docs/hle-gaps/4.8.md 4.8.10: its REC_FILE receives without
// the file name, its EXIF init has no cache flush), where no part past the trace table reads (recFileQueue below
// reads that version). Returns the parts in
// E143's shape, or undefined where the trace table, the receive or a part is not found in its shape; throws for a
// trace table, a receive, a traced function, a template copy or a date set found twice.
const REC_TRACE_HEAD = 'ERROR TRACE ID', REC_TRACE_NEXT = 'rec_main', REC_FILE_SOURCE = 'rec_file.c', REC_DUMP_FIELD = 'pExifParam ';
const REC_ENTRY_TRACE = 0x3100, REC_POST_TRACE = 0x1002, REC_TRACE_GAP = 16, REC_FN_SPAN = 0x100, REC_TASK_SPAN = 0x100;
const REC_BIND = 27, REC_EXEC_SPAN = 0x400, REC_DUMP_SPAN = 0x1000, REC_CALL_WALK = 8, REC_TAG_SPAN = 200;
const REC_FIELDS = { pExifParam: 4, HandleTarget: 4, BuffAddr1: 4, BuffSize1: 4, HeaderSize: 4, Status: 2, Mode: 2, Media: 2,
  Media2: 2, RecordDevice: 2, ImgAspect: 1, Free: 1, FileType: 1 };
const REC_WIDTH = { 0: 4, 4: 1, 6: 2 };
const EXIF_COPY = [0xfc, 0xdd, null, null, null, null, 0x2d, null, null, 0xdb, 0x71, 0x51, 0x60, 0x50, 0x44, 0xd9, 0xde, 0x00, 0x00];
const EXIF_INIT = [0xcd, 0x09, 0x00, null, null, 0x00, 0xdf, 0x00, 0x04];
const EXIF_DATES = [0xfa, 0xd2, null, null, 0xfc, 0xc3, null, null, null, null, 0x98, 0xf1, 0xed, 0x2c, null, null, 0xdd];
const EXIF_DATE_COPY = [0x5c, null, 0x99, 0xfa, 0xd0, null, null, 0xdd];
// the EXIF set: its body's entry at most this far before the date set (E143 0xc5d, X), the wrapper's `ret [],4`
const EXIF_SET_SPAN = 0x1000, EXIF_SET_RET = [0xdf, 0x00, 0x04];
const EXIF_CROP = [0xa0, 0x03, 0xc9, 0x0c, 0x5c, null, 0xfc, 0xd0, null, null, null, null, 0xca, 0x0a, 0x5c, null, 0xfc, 0xd0, null, null,
  null, null, 0xf0, 0x60, 0xf8, 0x64, 0x04];
const REC_CONTEXTS = [0xfa, 0x63, null, null, 0xfc, 0xde, null, null, null, null, 0xa0, 0x01, 0xc9, 0x08, 0xfc, 0xde];
const CLOCK_UNSET = [0x2c, null, null, 0xf8, 0x72, 0x08];
const EXIF_TAG_TYPES = new Set([1, 2, 3, 4, 5, 7, 9, 10]);
// REC's trace table and the trace calls (recFile, recImage): {ids: name -> id, traces: 'kind:code' -> the offsets of
// their `or K,d0`}, read once per image; null where the image holds no trace table. Throws for two tables.
const recTraceScans = new WeakMap();
function recTraceScan(img, rule) {
  if (recTraceScans.has(img)) return recTraceScans.get(img);
  const { base } = imageBase(img), D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const heads = findString(img, REC_TRACE_HEAD, { nul: true, after: true }).flatMap((o) => wordsOf(img, (base + o) >>> 0))
    .filter((p) => u32(img, p + 4) === 1 && text(u32(img, p + 8) - base) === REC_TRACE_NEXT && u32(img, p + 12) === 2);
  if (heads.length > 1) throw new Error(`${rule}: ${heads.length} trace tables (${heads.map(D).join(', ')}), want one`);
  let scan = null;
  if (heads.length) {
    const ids = new Map();
    for (let p = heads[0]; ; p += 8) {
      const a = u32(img, p) - base, id = u32(img, p + 4);
      if (a < 0 || a >= img.length || id === 0 || id > 0xffff || !/^[ -~]+$/.test(text(a))) break;
      ids.set(text(a), id);
    }
    // the trace calls by kind and code (`or K,d0` with K's low half 0, then `mov code << 16 | line,d1`): offsets
    const traces = new Map();
    for (let o = img.indexOf(0xe4); o >= 0; o = img.indexOf(0xe4, o + 1)) {
      const t = o - 1;
      if (img[t] !== 0xfc || img[t + 2] || img[t + 3]) continue;
      for (let q = t + 6; q < t + REC_TRACE_GAP; q++) {
        if (img[q] !== 0xfc || img[q + 1] !== 0xcd) continue;
        const key = `${u16(t + 4)}:${u16(q + 4)}`;
        traces.set(key, [...(traces.get(key) ?? []), t]);
        break;
      }
    }
    scan = { ids, traces };
  }
  recTraceScans.set(img, scan);
  return scan;
}
// The function that holds REC's trace of name with kind K's high half (its entry's offset), undefined where the name
// or its trace is not found; throws for a trace in two functions.
function recTraced(img, scan, rule, name, kind) {
  const id = scan.ids.get(name);
  if (id === undefined) return undefined;
  const fns = new Set((scan.traces.get(`${kind}:${id - 1}`) ?? []).map((t) => entryOf(img, t, REC_FN_SPAN)));
  if (fns.size > 1 || fns.has(undefined)) throw new Error(`${rule}: the trace of "${name}" in ${fns.size} functions, want one`);
  return fns.size ? [...fns][0] : undefined;
}
// The packet's fields by REC's packet dump (the function that loads the field name "pExifParam ", E143 0x50541561;
// recFile, dualSlot): each field's read and its padded name's load before the call that prints them, a3 the packet,
// a2 a3 + N (`mov N,a2; add a3,a2`), a1 the record a3 points at once moved past the packet's last field (`add P,a3;
// mov (a3),a1`, or `mov (a3),a0` for its last field, SlotNo: E146 and E147's image record). Returns name -> {ptr, at, width} (ptr null: the packet's +at; else the
// record whose pointer is the packet's +ptr, its +at), or undefined where the dump is not found in its shape.
function recDump(img) {
  const { base } = imageBase(img), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const dumps = findString(img, REC_DUMP_FIELD, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0)).filter((p) => img[p + 1] === 0xdc);
  const dump = dumps.length === 1 ? entryOf(img, dumps[0], REC_FN_SPAN) : undefined;
  if (dump === undefined || img[dump] !== 0x93) return undefined;
  const named = new Map(), reg = { 0: null, 1: null, 2: null, 3: { ptr: null, at: 0 } };
  const read = (q) => {
    let x, d = 0;
    if (img[q] >= 0x70 && img[q] <= 0x73) x = img[q] & 3;
    else if (img[q] === 0xf0 && img[q + 1] >= 0x40) x = img[q + 1];
    else if (img[q] === 0xf8) { x = img[q + 1]; d = img[q + 2] << 24 >> 24; } else if (img[q] === 0xfa) { x = img[q + 1]; d = s16(q + 2); } else return null;
    const r = reg[x & 3], w = REC_WIDTH[x >> 4];
    return (x & 0x0c) || w === undefined || !r ? null : { ptr: r.ptr, at: r.at + d, width: w };
  };
  // (a return that a conditional branch right before it skips does not end the dump: E146's before its record's part)
  const skipped = (p) => img[p - 2] >= 0xc0 && img[p - 2] <= 0xca && p - 2 + (img[p - 1] << 24 >> 24) === p + 3;
  for (let p = dump + 1, name = null, f = null, pend = null; p < dump + REC_DUMP_SPAN && !(isRet(img, p) && !skipped(p)); p = step(p)) {
    const op = img[p], o2 = img[p + 1];
    if (op === 0x9a) pend = o2;
    else if (op === 0xf1 && o2 === 0x7e) reg[2] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + pend };
    else if (op === 0xfa && o2 === 0xd3) reg[3] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + s16(p + 2) };
    else if (op === 0xf0 && (o2 === 0x07 || o2 === 0x03)) reg[o2 >> 2] = reg[3]?.ptr === null ? { ptr: reg[3].at, at: 0 } : null;
    else if (op === 0xfc && o2 === 0xdc) name = text(u32(img, p + 2) - base).trim();
    else if (callAt(img, p)) { if (name !== null && f) named.set(name, f); name = null; f = null; } else f = read(p) ?? f;
  }
  return named;
}
export function recFile(img, kcb) {
  const rule = 'recFile', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // REC's trace table and the functions that hold its traces
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const traced = (name, kind) => recTraced(img, scan, rule, name, kind);
  // the task: its receive with "rec_file.c", its static task, the bind before its entry, REC's module init
  const recvs = [];
  for (const o of findString(img, REC_FILE_SOURCE, { nul: true, after: true })) {
    for (const p of loadsOf(img, (base + o) >>> 0)) {
      const r = p - 11, c = callAt(img, p + 6), after = c ? p + 6 + c.len : -1, h = after >= 0 ? callAt(img, after + 5) : null;
      if (img[p + 1] !== 0xdd || !bytesAt(img, r, [0xfc, 0xac, null, null, null, null, 0x98, 0x18, 0x2d]) || !h || !bytesAt(img, after, [0xa0, 0x00, 0xc9, null, 0x98])) continue;
      recvs.push({ at: r, queue: u32(img, r + 2), size: s16(r + 9), handled: after + 5 + h.len });
    }
  }
  if (recvs.length > 1) throw new Error(`${rule}: ${recvs.length} receives with "${REC_FILE_SOURCE}" (${recvs.map((r) => D(r.at)).join(', ')}), want one`);
  if (!recvs.length) return undefined;
  const [recv] = recvs, Q = recv.queue;
  const rows = taskRows(img, kcb, rule).filter(({ entry }) => { const t = entry - 0x50000000; return t < recv.at && recv.at - t <= REC_TASK_SPAN && runsTo(img, t, recv.at); });
  if (rows.length > 1) throw new Error(`${rule}: ${rows.length} static tasks run to REC_FILE's receive ${D(recv.at)}, want one`);
  if (!rows.length) return undefined;
  const task = rows[0], e = task.entry - 0x50000000, bind = e - REC_BIND;
  if (!bytesAt(img, bind, [0xfc, 0xac, ...le32(Q), 0xfc, 0xad, null, null, null, null, 0x18, 0x19, 0x90, 0x02, 0xdd, null, null, null, null, null, null, 0x00, 0xdf, 0x00, 0x04])) return undefined;
  const flag = u32(img, bind + 8), binders = callsTo(img, bind), init = binders.length === 1 ? entryOf(img, binders[0], REC_FN_SPAN) : undefined;
  if (init === undefined) return undefined;
  // the post: "REC post_msg"'s function, which a load of Q outside the task leads to (REC_IMAGE's posts)
  const post = traced('REC post_msg', REC_POST_TRACE);
  const posts = halfLoads(img, Q).filter((p) => p < bind || p >= e + REC_TASK_SPAN).filter((p) => {
    let q = p, c = null;
    for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q);
    return c?.to === post;
  });
  if (post === undefined || !posts.length) return undefined;
  // the packet's fields by its dump (recDump)
  const named = recDump(img);
  if (named === undefined) return undefined;
  const fields = {};
  for (const [name, width] of Object.entries({ ...REC_FIELDS, Command: 4, RecordMediaMode: 1 })) {
    const f = named.get(name);
    if (f?.width !== width || f.ptr !== null) return undefined;
    fields[name] = f.at;
  }
  const addr = named.get('Addr'), size = named.get('Size');
  if (addr?.width !== 4 || size?.width !== 4 || addr.ptr !== size.ptr) return undefined;
  // rec_jpeg_exec: the header clear and its fill
  const exec = traced('rec_jpeg_exec', REC_ENTRY_TRACE), make = traced('rec_jpeg_make_image', REC_ENTRY_TRACE);
  const record = traced('rec_file_record', REC_ENTRY_TRACE);
  if ([exec, make, record].includes(undefined)) return undefined;
  const ins = [];
  for (let p = exec; p < exec + REC_EXEC_SPAN; p = step(p)) ins.push(p);
  const h = ins.findIndex((p) => img[p] === 0xfc && img[p + 1] === 0xcd && u32(img, p + 2) < 0x10000), ci = ins.findIndex((p, k) => k > h && callAt(img, p));
  if (h < 0 || ci < 0 || !ins.some((p) => callAt(img, p)?.to === make)) return undefined;
  const header = u32(img, ins[h] + 2), clear = callAt(img, ins[ci]).to;
  // the image record's init (E146, E147): `mov 1,d0; movbu d0,(48,a2); mov a2,(P,a3); ret` after its clear of N bytes
  let image = { record: null, addr: addr.at, size: size.at };
  if (addr.ptr !== null) {
    const set = oneAt(img, [0x80, 0x01, 0xf8, 0x52, null, 0xfa, 0x3b, addr.ptr & 0xff, addr.ptr >> 8, 0xdf], rule, 'image record inits');
    const ri = set === null ? undefined : entryOf(img, set, REC_FN_SPAN);
    let bytes = null;
    for (let p = ri; ri !== undefined && p < set && !callAt(img, p); p = step(p)) if (img[p] === 0x85) bytes = img[p + 1];
    if (bytes === null) return undefined;
    image = { record: { init: 0x50000000 + ri, bytes, at: addr.ptr }, addr: addr.at, size: size.at };
  }
  let fill = null;
  for (let p = clear; p < clear + REC_FN_SPAN && !isRet(img, p) && fill === null; p = step(p)) {
    const c = callAt(img, p);
    if (c && c.to >= 0 && c.to < img.length) fill = { to: c.to, ret: p + c.len };
  }
  if (fill === null) return undefined;
  // the file contexts
  const cx = oneAt(img, REC_CONTEXTS, rule, 'file context picks', record, record + REC_FN_SPAN);
  if (cx === null || u16(cx + 2) !== fields.Media) return undefined;
  // the EXIF module: the template's copy after its init, the dates, the tag table, the crop areas
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const c = o - 1, t = u32(img, c + 2);
    if (!bytesAt(img, c, EXIF_COPY) || !bytesAt(img, c - 3, [0xdf, 0x00, 0x04]) || callAt(img, c - 10)?.len !== 7) continue;
    const inner = entryOf(img, c - 3, REC_FN_SPAN);
    if (inner !== undefined && bytesAt(img, inner, [0xfc, 0xdc, ...le32(t)]) && bytesAt(img, inner - EXIF_INIT.length, EXIF_INIT)) copies.push({ c, t, init: inner - EXIF_INIT.length });
  }
  if (copies.length > 1) throw new Error(`${rule}: ${copies.length} EXIF template copies after their init, want one`);
  const dt = oneAt(img, EXIF_DATES, rule, 'EXIF date sets');
  if (!copies.length || dt === null) return undefined;
  const [{ c: copy, t: template, init: exifInit }] = copies, fmt = callAt(img, dt + 16), c1 = dt + 16 + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) return undefined;
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + 14), copy: 0x50000000 + callAt(img, c1 + 7).to, original: u16(dt + 2), created: u16(c1 + 5), modified: u16(c2 + 5) };
  // the EXIF set: the module's wrapper, the one call to the function that holds the date set
  const body = entryOf(img, dt, EXIF_SET_SPAN), calls = body === undefined ? [] : callsTo(img, body);
  if (calls.length !== 1 || !bytesAt(img, calls[0] + callAt(img, calls[0]).len, EXIF_SET_RET) || !isRet(img, calls[0] - 3)) return undefined;
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) return undefined;
  const tag = new Map(), entry = (o) => ({ tag: u16(o), type: u16(o + 2), at: u32(img, o + 8) });
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) { const t = entry(o); if (!tag.has(t.tag)) tag.set(t.tag, t.at); }
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110, 0xa404].every((t) => tag.has(t))) return undefined;
  const crops = new Set();
  for (let o = img.indexOf(0xa0); o >= 0; o = img.indexOf(0xa0, o + 1)) if (bytesAt(img, o, EXIF_CROP)) crops.add(`${u32(img, o + 18)},${u32(img, o + 8)}`);
  if (crops.size !== 1) return undefined;
  // the clock setting before the recorder's clock read
  const time = recorder(img)?.time, t = time === undefined ? -1 : time - 0x50000000;
  const set = t > 0 && isRet(img, t - 3) && bytesAt(img, t - 3 - CLOCK_UNSET.length, CLOCK_UNSET) ? entryOf(img, t - 3, REC_FN_SPAN) : undefined;
  if (set === undefined) return undefined;
  return {
    exif: {
      init: 0x50000000 + exifInit, cflush: 0x50000000 + copy - 3, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4,
      time: u32(img, dt + 6), date, tags: { make: tag.get(0x010f), model: tag.get(0x0110), zoom: tag.get(0xa404) }, crop: [...crops][0].split(',').map(Number),
      set: 0x50000000 + calls[0],
    },
    init: 0x50000000 + init,
    task: { id: task.id, entry: task.entry, flag, queue: Q, handled: 0x50000000 + recv.handled },
    packet: { size: recv.size, post: 0x50000000 + post, fields },
    jpeg: { make_image: 0x50000000 + make, header, image },
    contexts: [u32(img, cx + 6), u32(img, cx + 16)], clock_set: 0x50000000 + set,
  };
}

// REC_IMAGE's task natively (fact 'rec_image', src/lab/rec.mjs H-RECSHARED, H-RECIMGPRO, H-RECIMAGE, S-RECREQ,
// S-EXIFPRM; docs/hle-gaps/4.3.md 4.3.3, 4.3.5), read where recFile reads REC_FILE's parts (rec, its result), at the port's
// place of E143's CPU 0 kcb. D on E143 (REC_IMAGE_E143: the values src/lab/rec.mjs gave by hand before the rule) unless
// tagged; REC's traced functions by recTraced (rec_bracket_entry 0x5053b1dc and rec_make_image_finish 0x50541ec5 with K
// 0x31010000, rec_bracket_update 0x5053b39c with 0x31000000, "REC post_msg_main" 0x5053984b with 0x11010000):
// - task {id, entry, queue}: the static task (taskRows) whose code runs to a call of rec_bracket_entry within
//   REC_IMAGE_SPAN bytes (28, 0x50541c45; the call 0x50541c95), opening `movm [d2,d3,a2,a3],(sp); add -N,sp; mov
//   (0x8050),d1; movhu (Q),Dn` (Q: the word of CPU 0's queue REC_EXEC_IMAGE 70, 0x60043250; the next `movhu` is CPU
//   2's, 0x6004369a, taken when (0x8050) is not 0), the packet at sp + 4 (`mov sp,a2; inc4 a2`), its first call REC's
//   receive of rec's packet.size bytes (`mov SIZE,d1` in its first REC_RECV_SPAN bytes: 0x505398bf, 316); where rec's
//   packet points at REC_IMAGE's image record (rec.jpeg.image.record), the task calls the record's init before
//   rec_bracket_entry (E146 0x5051ee45, D), else not
// - alive: pAlive's offset in the packet, the word REC_IMAGE clears after rec_make_image_finish, `mov (4 +
//   alive,sp),a0; clr d0; mov d0,(a0)` (0x50541d5f; the packet dump's first field on all three, D)
// - shared {init, done}: REC's shared objects' init, the function that binds REC_FILE's flag (rec.task.flag) to entry 7
//   of its bind table, `movhu (F),d2; mov 7,d0; exth d2; mov d2,a0; clr d1; mov 1,a1; call` (0x5054dcc4, in
//   0x5054dbe8), and its done byte, the one byte it sets to 1 after that, `mov 1,d0; movbu d0,(B)` (0xa332ce59)
// - imgpro [attach, clear, unit]: the imgpro unit's init, `mov 1,d2; mov d2,(U + 4); mov d2,(U + 0x30)` with U
//   IMGPRO_UNIT_E143 (src/fw/board.mjs imgpro; 0x5050a6b2), one function; the units' init, its one caller's function
//   (0x50481211); the image library's init, the one caller of that, `call A; call C; call UNITS; call; clr d0; ret`
//   after a return (0x5046d7ab): A the IRQ attach (0x5048c3a0) and C the id bitmap's clear (0x5048ba3a)
// - reply {fn, from}: REC_FILE's handler (the call that returns to rec.task.handled) ends with REC's reply to the
//   packet's ObjResponse when Free is set, `movbu (Free,a3),d1; cmp 0,d1; beq L; ...; call R; L:` (0x5053f3a5), R
//   "REC post_msg_main"'s function (0x5053984b) and from L (0x5053f3c0)
// - settings, take: the record fields REC_IMAGE reads that TAKE fills from the settings store, [id, offset, bytes]:
//   rec_bracket_entry's bracket test, `movhu (B0,a2),d0; cmp 0,d0; bne; movhu (B1,a2),d0; cmp 0,d0; bne; movbu
//   (B4,a2),d0; cmp 1,d0; beq` and after it `movhu (B2,a2),Dn; movhu (B3,a2),Dm; movbu (B4,a2),Dk` (0x5053b321,
//   0x5053b345), rec_bracket_update's aspect, `movbu (AS,An),d0; bra; mov 1,d0; mov (8,sp),a0; movbu
//   d0,(ImgAspect,a0)` (0x5053b45d); each one's TAKE fill, `mov ID,d0; mov 0,a0; call S; mov (4,sp),a0; clr d1;
//   movhu d0,(B,a0)` (`movbu` for a byte; 0x503bbd26..0x503bbd98, 0x503bc035), one site each, S one settings read
//   (0x500417da); then the picture mode and the two fields the library's format mapper reads with it, the record
//   offsets rec_ImgPro_CreateParam's format helper (its call after its trace) adds before its first call, `add
//   OFF,Rn` three times: the picture mode (+38037), the code (+38008) and the art parameter (+38772; E146 and E147
//   +37689, +37660, +38224, D on the three); TAKE fills the code and the parameter in the form above (`movhu` or
//   `movbu`, one site each), and the picture mode in its own, `mov ID,d0; mov 0,a0; call S; mov (4,sp),a2; add
//   OFF,a2; movbu d0,(a2); extbu d0; cmp W,d0; bne; mov ID2,d0; mov 0,a0; clr d1; call S; movbu d0,(a2)`, one site,
//   which reads ID2 instead where ID gives W: [ID, OFF, 1, W, ID2] (38017 and 40209 where it gives 6, D on the three)
// - encode {set_call, set, run, result, release, id, packet}: S-JPEGENC's points (src/lab/rec.mjs; docs/hle-gaps/4.3.md
//   4.3.4, 4.3.9; given there by hand for E143 before the rule, REC_ENCODE_E143). rec_jpeg_make_image (rec's
//   jpeg.make_image) calls, to its return, its trace, a clear, rec_ImgPro_CreateParam (by its trace, K 0x31000000),
//   the image library's create, rec_ImgPro_ImageParam (by its trace), an error log, the run, rec_ImgPro_Jpeg_Result
//   (by its trace) and the release: run the call before Jpeg_Result's, result Jpeg_Result, release the call after it,
//   the last (0x50542407, 0x50542ce1, 0x5054322e). id: where the create's handle is kept in the image (the packet, or
//   REC_IMAGE's image record where rec has one), `mov d0,(ID,a3)` right after the create's call (36, 0x50549b8d), with
//   a record `mov (P,a3),a1; mov d0,(a1)` (0; E146 0x50527c76). ImageParam opens `mov a0,(N,sp)`, packet N its frame
//   slot of the packet (24); its second call is the library's handle-to-context getter (0x50491c98), and set_call is
//   its one call, `mov (An),d0; call d32; mov d0,d2; mov d2,d1; exthu d1; cmp 0,d1; beq`, of the function right after
//   the getter's 7 bytes, set, the library's parameter set (0x50542c97, 0x50491c9f)
// - iso: REC_IMAGE's ISO converter (d0 an Sv in 1/256 EV, answering the nominal ISO), the function
//   rec_bracket_after_trig (by its trace, K 0x31000000; 0x5053bfe2) calls on the Sv in d2 before it writes the record's
//   ISO, `exth d2; mov d2,d0; call C; mov d0,d2; cmp 65535,d2` (0x5053c018), and once more on the base speed, `mov
//   1536,d0; call; exth d0; call C` (0x5053c047): C 0x50590ca6 (docs/hle-gaps/4.3.md 4.3.4, 4.3.56)
// E146 and E147 read every part (X: their sessions make S2's picture in REC_IMAGE's task with them; D: E146's task
// 0x5051ee03 and the rest at docs/hle-gaps/4.3.md 4.3.5; the encode's points D on E146: 0x5051ff50, 0x50484597,
// 0x5051f653, 0x5051ff9a, 0x50520568). Returns the parts in REC_IMAGE_E143's shape; throws where a part is not found
// in its shape or is found twice.
const REC_IMAGE_SPAN = 0x200, REC_RECV_SPAN = 0x20, REC_SHARED_SPAN = 0x200, IMGPRO_UNITS_SPAN = 0x200, REC_HANDLER_SPAN = 0x200;
const REC_PARAM_SPAN = 0x900, IMGPRO_GETTER = 7;
const REC_SET_TEST = [0x82, 0x89, 0x1d, 0xa5, 0x00, 0xc8];
const REC_TASK_OPEN = [0xcf, 0xf0, 0xfa, 0xfe, null, null, 0x31, 0x50, 0x80, 0xfc];
const REC_BRACKET = [0xfc, 0x62, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0xfc, 0x62, null, null, null, null, 0xa0, 0x00,
  0xc9, null, 0xfc, 0x42, null, null, null, null, 0xa0, 0x01, 0xc8];
export function recImage(img, kcb, rec) {
  const rule = 'recImage', D = (o) => h8(0x50000000 + o), s8 = (o) => img[o] << 24 >> 24;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const scan = recTraceScan(img, rule);
  if (scan === null) throw new Error(`${rule}: no REC trace table`);
  const traced = (name, kind) => {
    const fn = recTraced(img, scan, rule, name, kind);
    if (fn === undefined) throw new Error(`${rule}: no function holds the trace of "${name}" (kind 0x${kind.toString(16)})`);
    return fn;
  };
  const bracketEntry = traced('rec_bracket_entry', 0x3101), bracketUpdate = traced('rec_bracket_update', 0x3100);
  const finish = traced('rec_make_image_finish', 0x3101), reply = traced('REC post_msg_main', 0x1101);
  // the calls a function makes from `from` to its first return, within span bytes: [{at, to, len}]
  const callsIn = (from, span) => {
    const out = [];
    for (let p = from; p < from + span && !isRet(img, p); p = step(p)) { const c = callAt(img, p); if (c) out.push({ at: p, to: c.to, len: c.len }); }
    return out;
  };
  // the task
  const rows = taskRows(img, kcb, rule).filter(({ entry }) => callsIn(entry - 0x50000000, REC_IMAGE_SPAN).some((c) => c.to === bracketEntry));
  if (rows.length !== 1) throw new Error(`${rule}: ${rows.length} static tasks call rec_bracket_entry ${D(bracketEntry)} within 0x${REC_IMAGE_SPAN.toString(16)} bytes, want one`);
  const [task] = rows, e = task.entry - 0x50000000, calls = callsIn(e, REC_IMAGE_SPAN);
  if (!bytesAt(img, e, REC_TASK_OPEN) || (img[e + 10] & 0xfc) !== 0xac) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} does not open with its queue's read after (0x8050)`);
  const queue = u32(img, e + 11), recv = calls[0];
  let pk = -1;
  for (let p = e; p < recv.at && pk < 0; p = step(p)) if (img[p] === 0x3e && img[p + 1] === 0x52) pk = p;
  if (pk < 0) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} keeps no packet at sp + 4 before its receive ${D(recv.at)}`);
  let sized = false;
  for (let p = recv.to; p < recv.to + REC_RECV_SPAN; p = step(p)) if (img[p] === 0x2d && (img[p + 1] | img[p + 2] << 8) === rec.packet.size) sized = true;
  if (!sized) throw new Error(`${rule}: REC_IMAGE's receive ${D(recv.to)} does not take ${rec.packet.size}-byte packets`);
  const record = rec.jpeg.image.record, bi = calls.findIndex((c) => c.to === bracketEntry);
  const inits = record ? calls.slice(0, bi).filter((c) => c.to === record.init - 0x50000000).length : 0;
  if (inits !== (record ? 1 : 0)) throw new Error(`${rule}: REC_IMAGE's task calls the image record's init ${inits} times before rec_bracket_entry, want ${record ? 1 : 0}`);
  const fi = calls.findIndex((c) => c.to === finish), after = fi < 0 ? -1 : calls[fi].at + calls[fi].len;
  if (after < 0 || !bytesAt(img, after, [0x5c, null, 0x00, 0x60]) || img[after + 1] < 4) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} clears no word through the packet after rec_make_image_finish ${D(finish)}`);
  const alive = img[after + 1] - 4;
  // REC's shared objects' init and its done byte
  const binds = [];
  const bind = [0xfc, 0xae, ...le32(rec.task.flag), 0x80, 0x07, 0x1a, 0xf1, 0xe8, 0x04, 0x95, 0x01];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (bytesAt(img, o, bind)) binds.push(o);
  if (binds.length !== 1) throw new Error(`${rule}: ${binds.length} binds of REC_FILE's flag ${h8(rec.task.flag)} to entry 7, want one`);
  const shared = entryOf(img, binds[0], REC_SHARED_SPAN), dones = [];
  if (shared === undefined) throw new Error(`${rule}: the bind of REC_FILE's flag at ${D(binds[0])} is in no called function`);
  for (let p = binds[0]; !isRet(img, p); p = step(p)) if (bytesAt(img, p, [0x80, 0x01, 0xfc, 0x82])) dones.push(u32(img, p + 4));
  if (dones.length !== 1) throw new Error(`${rule}: REC's shared init ${D(shared)} sets ${dones.length} bytes to 1 after the bind, want one`);
  // the image library's IRQ attach, id bitmap clear and the imgpro unit's init
  const U = IMGPRO_UNIT_E143, unit = oneAt(img, [0x8a, 0x01, 0xfc, 0x89, ...le32(U + 4), 0xfc, 0x89, ...le32(U + 0x30)], rule, 'imgpro unit inits');
  const unitCalls = unit === null ? [] : callsTo(img, unit), units = unitCalls.length === 1 ? entryOf(img, unitCalls[0], IMGPRO_UNITS_SPAN) : undefined;
  const libCalls = units === undefined ? [] : callsTo(img, units), c = libCalls[0];
  if (libCalls.length !== 1) throw new Error(`${rule}: the imgpro unit's init ${unit === null ? 'is not found' : `${D(unit)} is called ${unitCalls.length} times`}, or its units' init ${units === undefined ? 'has no entry' : `${D(units)} ${libCalls.length} times`}, want one each`);
  const lib = [callAt(img, c - 14), callAt(img, c - 7), callAt(img, c), callAt(img, c + 7)];
  if (lib.some((x) => x?.len !== 7) || !isRet(img, c - 17) || img[c + 14] !== 0x00 || !isRet(img, c + 15)) throw new Error(`${rule}: the image library's init around ${D(c)} is not four calls and a return`);
  // REC_FILE's reply at its handler's end
  const hc = [callAt(img, rec.task.handled - 0x50000000 - 5), callAt(img, rec.task.handled - 0x50000000 - 7)].find((x, k) => x?.len === 5 + 2 * k);
  if (!hc) throw new Error(`${rule}: no call returns to REC_FILE's handled ${h8(rec.task.handled)}`);
  const F = rec.packet.fields.Free, frees = [];
  for (let p = hc.to; p < hc.to + REC_HANDLER_SPAN; p++) if (bytesAt(img, p, [0xfa, 0x47, F & 0xff, F >> 8, 0xa5, 0x00, 0xc8])) frees.push(p);
  if (frees.length !== 1) throw new Error(`${rule}: REC_FILE's handler ${D(hc.to)} tests Free (+${F}) ${frees.length} times, want once`);
  const from = frees[0] + 6 + s8(frees[0] + 7), rc = [callAt(img, from - 5), callAt(img, from - 7)].find((x, k) => x?.len === 5 + 2 * k);
  if (rc?.to !== reply) throw new Error(`${rule}: REC_FILE's handler's last call before ${D(from)} is ${rc ? D(rc.to) : 'none'}, not "REC post_msg_main" ${D(reply)}`);
  // the record fields REC_IMAGE reads and TAKE's fill of each from the settings store
  const bt = oneAt(img, REC_BRACKET, rule, 'bracket tests', bracketEntry, bracketEntry + REC_IMAGE_SPAN);
  if (bt === null) throw new Error(`${rule}: rec_bracket_entry ${D(bracketEntry)} has no bracket test`);
  const B4 = u32(img, bt + 22);
  let pair = -1;
  for (let p = bt + 29; p < bt + 0x40 && pair < 0; p++) if (img[p] === 0xfc && (img[p + 1] & 0xf3) === 0x62 && img[p + 6] === 0xfc && (img[p + 7] & 0xf3) === 0x62 && img[p + 12] === 0xfc && (img[p + 13] & 0xf3) === 0x42 && u32(img, p + 14) === B4) pair = p;
  if (pair < 0) throw new Error(`${rule}: rec_bracket_entry's bracket test at ${D(bt)} reads no product of its fields after it`);
  const IA = rec.packet.fields.ImgAspect;
  const as = oneAt(img, [0xfc, null, null, null, null, null, 0xca, 0x04, 0x80, 0x01, 0x5c, 0x08, 0xfa, 0x50, IA & 0xff, IA >> 8], rule, 'aspect reads', bracketUpdate, bracketUpdate + REC_IMAGE_SPAN);
  if (as === null || (img[as + 1] & 0xf0) !== 0x40) throw new Error(`${rule}: rec_bracket_update ${D(bracketUpdate)} sets ImgAspect (+${IA}) from no record field`);
  const fields = [[u32(img, bt + 2), 2], [u32(img, bt + 12), 2], [u32(img, pair + 2), 2], [u32(img, pair + 8), 2], [B4, 1], [u32(img, as + 2), 1]];
  const take = [], reads = new Set();
  // TAKE's fills of the record's +at in the plain form, of n bytes (null: either width, taken from the store)
  const fills = (at, n) => {
    const sites = [];
    for (let o = img.indexOf(0x90); o >= 0; o = img.indexOf(0x90, o + 1)) {
      for (const w of n === null ? [2, 1] : [n]) {
        if (!bytesAt(img, o, [0x90, 0x00, 0xdd, null, null, null, null, null, null, 0x5c, 0x04, 0x04, 0xfc, w === 2 ? 0x70 : 0x50, ...le32(at)])) continue;
        const id = img[o - 6] === 0xfc && img[o - 5] === 0xcc ? u32(img, o - 4) : img[o - 3] === 0x2c ? img[o - 2] | img[o - 1] << 8 : null;
        if (id !== null) sites.push({ o, id, n: w, read: callAt(img, o + 2).to });
      }
    }
    if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} fills of the record's +${at} from the settings store, want one`);
    take.push([sites[0].id, at, sites[0].n]); reads.add(sites[0].read);
  };
  for (const [at, n] of fields) fills(at, n);
  // the picture mode, the code and the art parameter (CreateParam's format helper's record offsets)
  const createParam = traced('rec_ImgPro_CreateParam', 0x3100), cpc = callsIn(createParam, REC_FN_SPAN);
  const helper = cpc[1]?.to, adds = [];
  for (let p = helper ?? 0; helper !== undefined && p < helper + REC_FN_SPAN && !callAt(img, p) && !isRet(img, p); p = step(p)) {
    if (img[p] === 0xfc && ((img[p + 1] & 0xfc) === 0xc0 || (img[p + 1] & 0xfc) === 0xd0)) adds.push(u32(img, p + 2));
  }
  if (adds.length !== 3) throw new Error(`${rule}: CreateParam's format helper ${helper === undefined ? 'is not called' : D(helper)} adds ${adds.length} record offsets before its first call, want three`);
  const [pm, code, param] = adds, pms = [];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) {
    if (!bytesAt(img, o, [0xfc, 0xcc, null, null, null, null, 0x90, 0x00, 0xdd, null, null, null, null, null, null, 0x5e, 0x04, 0xfc, 0xd2, ...le32(pm),
      0xf0, 0x52, 0x14, 0xa0, null, 0xc9, null, 0xfc, 0xcc, null, null, null, null, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf0, 0x52])) continue;
    if (o + 28 + s8(o + 29) !== o + 48) continue;
    pms.push(o);
  }
  if (pms.length !== 1) throw new Error(`${rule}: ${pms.length} fills of the picture mode (+${pm}) with its second read, want one`);
  const po = pms[0];
  take.push([u32(img, po + 2), pm, 1, img[po + 27], u32(img, po + 32)]);
  reads.add(callAt(img, po + 8).to); reads.add(callAt(img, po + 39).to);
  fills(code, null); fills(param, null);
  if (reads.size !== 1) throw new Error(`${rule}: TAKE's fills call ${reads.size} settings reads, want one`);
  // S-JPEGENC's points: rec_jpeg_make_image's calls, the create's handle in the image, ImageParam's call of the set
  const make = rec.jpeg.make_image - 0x50000000, mk = callsIn(make, REC_FN_SPAN);
  const imageParam = traced('rec_ImgPro_ImageParam', 0x3100);
  const result = traced('rec_ImgPro_Jpeg_Result', 0x3100);
  const ci = mk.findIndex((x) => x.to === createParam), ii = mk.findIndex((x) => x.to === imageParam), ri = mk.findIndex((x) => x.to === result);
  if (ci < 0 || ii !== ci + 2 || ri < ii + 2 || ri !== mk.length - 2) throw new Error(`${rule}: rec_jpeg_make_image ${D(make)} does not call CreateParam, the create, ImageParam, the run, Jpeg_Result and the release in turn (calls ${ci}, ${ii}, ${ri} of ${mk.length})`);
  const created = mk[ci + 1].at + mk[ci + 1].len;
  let id = null;
  if (record === null && bytesAt(img, created, [0xf8, 0x13, null]) && img[created + 2] < 0x80) id = img[created + 2];
  if (record !== null && bytesAt(img, created, [0xfa, 0x27, record.at & 0xff, record.at >> 8, 0x61])) id = 0;
  if (id === null) throw new Error(`${rule}: rec_jpeg_make_image keeps the create's handle at ${D(created)} in another form`);
  const ip = callsIn(imageParam, REC_PARAM_SPAN);
  if (img[imageParam] !== 0x43 || ip.length < 3) throw new Error(`${rule}: rec_ImgPro_ImageParam ${D(imageParam)} does not open with its packet's store, or makes ${ip.length} calls`);
  const getter = ip[1].to;
  const sets = ip.filter((x) => x.to === getter + IMGPRO_GETTER && x.len === 7 && (img[x.at - 1] & 0xfc) === 0x70 && bytesAt(img, x.at + 7, REC_SET_TEST));
  if (sets.length !== 1) throw new Error(`${rule}: rec_ImgPro_ImageParam ${D(imageParam)} calls the function after the library's getter ${D(getter)} ${sets.length} times in the set's form, want once`);
  // the ISO converter: rec_bracket_after_trig's call on the Sv, `exth d2; mov d2,d0; call C; mov d0,d2; cmp 65535,d2`,
  // one site, and C called once more there, on the base speed (`mov 1536,d0; call; exth d0; call C`)
  const afterTrig = traced('rec_bracket_after_trig', 0x3100), at = callsIn(afterTrig, REC_FN_SPAN);
  const convs = at.filter((x) => bytesAt(img, x.at - 2, [0x1a, 0x88]) && bytesAt(img, x.at + x.len, [0x82, 0xfc, 0xca, 0xff, 0xff, 0x00, 0x00]));
  if (convs.length !== 1) throw new Error(`${rule}: rec_bracket_after_trig ${D(afterTrig)} converts the Sv in d2 at ${convs.length} calls in the converter's form, want one`);
  const iso = convs[0].to, isos = at.filter((x) => x.to === iso);
  if (isos.length !== 2 || !bytesAt(img, isos[1].at - 1, [0x18]) || !bytesAt(img, isos[1].at - 11, [0x2c, 0x00, 0x06])) throw new Error(`${rule}: rec_bracket_after_trig ${D(afterTrig)} calls its converter ${D(iso)} ${isos.length} times, not once more on the base speed 1536`);
  return {
    task: { id: task.id, entry: task.entry, queue },
    shared: { init: 0x50000000 + shared, done: dones[0] },
    imgpro: [0x50000000 + lib[0].to, 0x50000000 + lib[1].to, 0x50000000 + unit],
    reply: { fn: 0x50000000 + reply, from: 0x50000000 + from },
    alive,
    settings: 0x50000000 + [...reads][0],
    take,
    encode: { set_call: 0x50000000 + sets[0].at, set: 0x50000000 + sets[0].to, run: 0x50000000 + mk[ri - 1].to, result: 0x50000000 + result,
      release: 0x50000000 + mk[ri + 1].to, id, packet: img[imageParam + 1] },
    iso: 0x50000000 + iso,
  };
}

// REC_IMAGE's task natively on the E144 family's REC version and the one before it (fact 'rec_image' where recFileQueue
// or recFileInline reads REC_FILE: rec, its result; src/lab/rec.mjs image_queue; docs/model-survey.md findings 177 and
// 186). D on E144 unless tagged; the functions by their traces, as recImage finds them:
// - task {id, entry, queue}: the one static task whose code calls rec_bracket_entry (0x503f2982) within
//   REC_IMAGE_SPAN bytes (32, 0x503f89f8; the call 0x503f8a32), the packet at sp + 4 (`mov sp,a2; inc4 a2`), its loop
//   opening `movhu (Q),d0; mov a2,a0; exth d0; call RECV` (0x503f8a06): one queue with no test of (0x8050) (E143's
//   REC runs on two CPUs, this one on one), RECV REC_FILE's own receive (0x503f1206)
// - alive: as recImage's, after rec_make_image_finish (0x503f8ad5)
// - reply {fn, from}: REC_FILE's task answers the packet's ObjResponse itself after its finish, `movbu (4 + Free,sp),
//   d1; cmp 0,d1; beq L; ..; mov a2,a0; mov d2,d0; exthu d0; call R; L:` (0x503f5e0c, the call 0x503f5e21), R "REC
//   post_msg_main"'s function (0x503f1192), L from. E145's loop, which inlines the start and the finish, keeps the
//   packet at sp + 8 and has the same test (0x503cf4e6, the call 0x503cf4fb). E129 and E132: recFileInline's reply and
//   its Dst, {fn, from, dst}: their loop answers where Free is set or Dst is 0 (E129 0x503a9165..0x503a9185, E132
//   0x503acb3e..0x503acb5e), so with Dst 0 each frame of a bracketed shot is answered
// - settings: the settings read TAKE's fills go through: each fill calls a wrapper for its type (0x5029b30d for a byte,
//   0x5029b3b2 for a signed halfword), which tests the id's low four bits and calls it with the id, a0 and d1 as given
//   (0x5003ea6d); one for all. E139's fills call it themselves (0x5003ea7c)
// - take: the bracket test's five fields and the aspect in recImage's order (0x503f2aa9, 0x503f2ac5; 0x503f2bc9), then
//   what the frames differ by: the white-balance steps' A-B and G-M (rec_bracket_update_wb's two bytes, 0x503f32e0,
//   0x503f32f8: +28761, +28762) and the ISO step (+28778, rec_bracket_set_sv's, 0x503f35c3: taken from the record's Sv
//   in the second frame, added in the third; the Sv first and the step taken from it, `sub d1,d0`, on E145 0x503cc57e,
//   E129 0x503a6db9 and E132 0x503a9e0d), each with TAKE's one fill of it, `mov ID,d0; mov 0,a0; clr d1; call S;
//   mov d3,a0; [extbu d0;] movhu d0,(B,a0)` (0x502a753d..0x502a75c1, 0x502a7810); last the record's exposed Sv
//   (+28864, which the ISO's digital gain is taken from, 0x503f3609), TAKE's exposure record's +8 (0x502a843a),
//   setting 41034 by StlRdy1's fill of the record (0x502aab8c)
// - sv: the record's Sv (+28866, 0x503f35bf), from which REC_IMAGE makes the ISO; TAKE fills it from its own state
// Its shared objects' init, the imgpro unit's init and S-JPEGENC's points are recFile's version's: null (REC_FILE waits
// on its queue alone, the header clear asks no image engine, and rec_jpeg_make_image is stood in as a whole). Returns
// the parts (E145 task 31 0x503d0a8e, E129 31 0x503a99c4, E132 31 0x503ad5e8, D), or undefined where the trace table is
// not found (E134, E137, E125: recTraceScan) or REC_IMAGE's task opens otherwise: E142 (0x503c5d37), E140
// (0x503d2bb4), E130 (0x503d9cf9), E133 (0x503ce195) and the E118 family (E122 0x50510a9f); throws where a part of it is
// not found in its shape or is found twice.
const REC_BRACKET_Q = [0xfa, null, null, null, 0xa0, 0x00, 0xc9, null, 0xfa, null, null, null, 0xa0, 0x00, 0xc9, null,
  0xfa, null, null, null, 0xa0, 0x01, 0xc8];
// the second ISO frame's Sv, `movhu (SV,a2),d1; movhu (STEP,a2),d0; sub d0,d1; movhu d1,(a0)` or `movhu (SV,a2),d0; movhu
// (STEP,a2),d1; sub d1,d0; movhu d0,(a0)` (E145 into (a3)); the exposed Sv after it, `mov EXPOSED,a0; add a2,a0; mov
// a0,(..,sp); ..; movhu (a0),d0; ..; sub d0,d2` in three orders (E144 0x503f3609, E145 0x503cc5bf, E129 0x503a6dff)
const REC_ISO_LESS = [[0xfa, 0x66, null, null, 0xfa, 0x62, null, null, 0xf1, 0x01, 0xf0, 0x74],
  [0xfa, 0x62, null, null, 0xfa, 0x66, null, null, 0xf1, 0x04, 0xf0, 0x70],
  [0xfa, 0x62, null, null, 0xfa, 0x66, null, null, 0xf1, 0x04, 0xf0, 0x73]];
const REC_ISO_BASE = [[0x24, null, null, 0xf1, 0x78, 0x43, null, 0xf0, 0x60, 0x5c, null, 0x1a, 0x18, 0xf1, 0x02],
  [0x24, null, null, 0xf1, 0x78, 0x43, null, 0xf0, 0x60, 0x1a, 0x18, 0xf1, 0x02],
  [0x24, null, null, 0xf1, 0x78, 0x43, null, 0x5b, null, 0xf0, 0x60, 0x2b, 0x08, 0xf1, 0xec, 0xf1, 0x02]];
// rec_bracket_update's aspect: `movbu (ASPECT,am),d0; bra; mov 1,d0; [mov (8,sp),a0;] movbu d0,(ImgAspect,an)`
const REC_ASPECT_Q = [[0xfa, null, null, null, 0xca, 0x04, 0x80, 0x01, 0x5c, 0x08, 0xfa],
  [0xfa, null, null, null, 0xca, 0x04, 0x80, 0x01, 0xfa]];
// takepic's `movhu (8,am),d0; mov B,a0; add an,a0`: am the exposure record, an the shot's (a2, a3; E139 a3, a2)
const TAKE_SV_COPY = [[0xf8, 0x62, 0x08, 0x24, null, null, 0xf1, 0x7c], [0xf8, 0x63, 0x08, 0x24, null, null, 0xf1, 0x78]];
const SHOT_SV_EXPOSED = 41034, REC_WRAPPER_SPAN = 0x40;
const TAKE_SV_FILL = [0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf8, 0x72, 0x08];
export function recImageQueue(img, kcb, rec) {
  const rule = 'recImageQueue', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const bracketEntry = recTraced(img, scan, rule, 'rec_bracket_entry', 0x3101);
  if (bracketEntry === undefined) return undefined;
  // the code from `from` to its first return, within span bytes: the instructions, and the calls among them
  const walk = (from, span) => { const v = []; for (let p = from; p < from + span && !isRet(img, p); p = step(p)) v.push(p); return v; };
  const callsIn = (from, span) => walk(from, span).filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) }));
  // the task
  const rows = taskRows(img, kcb, rule).filter(({ entry }) => callsIn(entry - 0x50000000, REC_IMAGE_SPAN).some((c) => c.to === bracketEntry));
  if (rows.length > 1) throw new Error(`${rule}: ${rows.length} static tasks call rec_bracket_entry ${D(bracketEntry)}, want one`);
  if (!rows.length) return undefined;
  const [task] = rows, e = task.entry - 0x50000000, calls = callsIn(e, REC_IMAGE_SPAN), recv = calls[0];
  // (REC_FILE's loop keeps the packet in a2 at sp + 4, or, where it inlines the start and the finish, in a3 at sp + 8)
  const file = rec.task.entry - 0x50000000, fileCalls = callsIn(file, REC_INLINE_SPAN), fr = fileCalls[0];
  const opens = (t, c, form) => !!c && c.to === recv.to && c.at - t >= 8 && bytesAt(img, c.at - 8, form);
  const inlined = opens(file, fr, REC_INLINE_RECV);
  if (!opens(e, recv, REC_QUEUE_RECV) || !(inlined || opens(file, fr, REC_QUEUE_RECV))) return undefined;
  // the one place of one of the forms from `from` to `to`, or null
  const oneOf = (forms, what, from, to) => {
    const at = forms.map((f) => oneAt(img, f, rule, what, from, to)).filter((o) => o !== null);
    if (at.length > 1) throw new Error(`${rule}: ${what} at ${at.map(D).join(', ')}, want one`);
    return at.length ? at[0] : null;
  };
  const traced = (name, kind) => {
    const fn = recTraced(img, scan, rule, name, kind);
    if (fn === undefined) throw new Error(`${rule}: no function holds the trace of "${name}" (kind 0x${kind.toString(16)})`);
    return fn;
  };
  const queue = u32(img, recv.at - 6);
  if (!walk(e, recv.at - e).some((p) => img[p] === 0x3e && img[p + 1] === 0x52)) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} keeps no packet at sp + 4 before its receive ${D(recv.at)}`);
  const finish = traced('rec_make_image_finish', 0x3101), fin = calls.find((c) => c.to === finish), after = fin ? fin.at + fin.len : -1;
  if (after < 0 || !bytesAt(img, after, [0x5c, null, 0x00, 0x60]) || img[after + 1] < 4) throw new Error(`${rule}: REC_IMAGE's task ${D(e)} clears no word through the packet after rec_make_image_finish ${D(finish)}`);
  // REC_FILE's reply in its task's loop
  const reply = traced('REC post_msg_main', 0x1101), body = walk(file, REC_INLINE_SPAN), rc = fileCalls.filter((c) => c.to === reply);
  let answer;
  if (rec.reply) {
    const end = body.filter((p) => bytesAt(img, p, REC_INLINE_END)), P = end.length === 1 ? img[end[0] + 2] - rec.packet.fields.Free : -1;
    if (P !== 8 || rc.length !== 1 || rec.reply.fn !== 0x50000000 + reply || rec.reply.from !== 0x50000000 + rc[0].at + rc[0].len) throw new Error(`${rule}: REC_FILE's task ${D(file)} ends ${end.length} times in the tests of Free (sp + ${8 + rec.packet.fields.Free}) and Dst and calls "REC post_msg_main" ${D(reply)} ${rc.length} times, want recFileInline's one reply ${h8(rec.reply.fn)}`);
    answer = { ...rec.reply, dst: img[end[0] + 9] - P };
  } else {
    const F = (inlined ? 8 : 4) + rec.packet.fields.Free, free = body.filter((p) => bytesAt(img, p, [0xfa, 0xb9, F & 0xff, F >> 8, 0xa5, 0x00, 0xc8]));
    // (the last test: E145's loop tests Free once more before it, with the packet's halfword +204, 0x503cf4af)
    const last = free[free.length - 1];
    if (rc.length !== 1 || free.length !== (inlined ? 2 : 1) || last + 6 + (img[last + 7] << 24 >> 24) !== rc[0].at + rc[0].len) throw new Error(`${rule}: REC_FILE's task ${D(file)} replies by "REC post_msg_main" ${D(reply)} ${rc.length} times and tests Free (sp + ${F}) ${free.length} times, want one reply that the test skips`);
    answer = { fn: 0x50000000 + reply, from: 0x50000000 + rc[0].at + rc[0].len };
  }
  // the record fields the task reads
  const bracketUpdate = traced('rec_bracket_update', 0x3100);
  // (An the record: a3 on E144, a2 on E139 0x503effa5)
  const tests = [2, 3].map((r) => oneAt(img, REC_BRACKET_Q.with(1, 0x60 | r).with(9, 0x60 | r).with(17, 0x40 | r), rule, 'bracket tests', bracketEntry, bracketEntry + REC_IMAGE_SPAN));
  const an = tests[0] !== null ? 2 : 3, bt = tests[0] !== null && tests[1] !== null ? null : tests[an - 2];
  // (the ISO count into d0; E129 and E132 into d1)
  const pair = bt === null ? null : oneOf([0x40 | an, 0x44 | an].map((r) => [0xfa, null, null, null, 0xfa, null, null, null, 0xfa, r, img[bt + 18], img[bt + 19]]), 'products of the bracket counts', bt + REC_BRACKET_Q.length, bt + 0x40);
  if (pair === null || (img[pair + 1] & 0xf3) !== (0x60 | an) || (img[pair + 5] & 0xf3) !== (0x60 | an)) throw new Error(`${rule}: rec_bracket_entry ${D(bracketEntry)} has no bracket test with a product of its counts after it`);
  const IA = rec.packet.fields.ImgAspect;
  const as = oneOf(REC_ASPECT_Q.map((f) => [...f, null, IA & 0xff, IA >> 8]), 'aspect reads', bracketUpdate, bracketUpdate + REC_IMAGE_SPAN);
  if (as === null || (img[as + 1] & 0xfc) !== 0x40) throw new Error(`${rule}: rec_bracket_update ${D(bracketUpdate)} sets ImgAspect (+${IA}) from no record field`);
  // the ISO frames: the record's Sv less its step, and the exposed Sv behind it; the white balance's: the two bytes of
  // the nine-frame part
  const setSv = traced('rec_bracket_set_sv', 0x3101), less = oneOf(REC_ISO_LESS, "ISO bracket's second frames", setSv, setSv + REC_IMAGE_SPAN);
  const base = less === null ? null : oneOf(REC_ISO_BASE, "ISO bracket's exposed Sv", less, setSv + REC_IMAGE_SPAN);
  if (base === null) throw new Error(`${rule}: rec_bracket_set_sv ${D(setSv)} has no ISO bracket's step`);
  const sv = u16(less + 2), wb = traced('rec_bracket_update_wb', 0x3101), steps = walk(wb, REC_IMAGE_SPAN).filter((p) => img[p] === 0xfa && img[p + 1] === 0x42).map((p) => u16(p + 2));
  if (steps.length !== 2 || steps[0] === steps[1]) throw new Error(`${rule}: rec_bracket_update_wb ${D(wb)} reads the steps +${steps.join(', +')} for its nine frames, want two`);
  const fields = [[u16(bt + 2), 2], [u16(bt + 10), 2], [u16(pair + 2), 2], [u16(pair + 6), 2], [u16(bt + 18), 1], [u16(as + 2), 1], [steps[0], 1], [steps[1], 1], [u16(less + 6), 2]];
  // TAKE's fill of each; the settings read, or the one a wrapper of it ends in: `exthu d2; mov d2,d1; mov a2,a0; mov
  // d3,d0; call`
  const reads = new Set(), take = [];
  const readOf = (w) => { const c = callsIn(w, REC_WRAPPER_SPAN).pop(); reads.add(c && bytesAt(img, c.at - 4, [0x1e, 0x89, 0x98, 0x8c]) ? c.to : w); };
  const idBefore = (o) => (img[o - 6] === 0xfc && img[o - 5] === 0xcc ? u32(img, o - 4) : img[o - 3] === 0x2c ? u16(o - 2) : null);
  for (const [at, n] of fields) {
    const sites = [];
    for (let o = img.indexOf(0x90); o >= 0; o = img.indexOf(0x90, o + 1)) {
      if (!bytesAt(img, o, [0x90, 0x00, 0x04, 0xdd, null, null, null, null, null, null, 0xf1, 0xec])) continue;
      const w = o + (img[o + 12] === 0x14 ? 13 : 12), id = idBefore(o);
      if (id !== null && bytesAt(img, w, [0xfa, n === 2 ? 0x70 : 0x50, at & 0xff, at >> 8])) sites.push({ id, wrapper: callAt(img, o + 3).to });
    }
    if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} fills of the record's +${at} from the settings store, want one`);
    take.push([sites[0].id, at, n]); readOf(sites[0].wrapper);
  }
  // the exposed Sv: takepic's copy of the exposure record's +8, which StlRdy1's fill takes from the settings store
  const exposed = u16(base + 1), copies = TAKE_SV_COPY.map((f) => oneAt(img, f.with(4, exposed & 0xff).with(5, exposed >> 8), rule, "copies of the exposure record's Sv")).filter((o) => o !== null);
  const svs = [];
  for (let o = img.indexOf(0x90); o >= 0; o = img.indexOf(0x90, o + 1)) if (bytesAt(img, o, TAKE_SV_FILL) && idBefore(o) === SHOT_SV_EXPOSED) svs.push(o);
  if (copies.length !== 1 || svs.length !== 1) throw new Error(`${rule}: ${copies.length} copies of the exposure record's +8 into the record's +${exposed}, and ${svs.length} fills of that +8 from setting ${SHOT_SV_EXPOSED}, want one each`);
  take.push([SHOT_SV_EXPOSED, exposed, 2]); readOf(callAt(img, svs[0] + 3).to);
  if (reads.size !== 1) throw new Error(`${rule}: TAKE's fills end in ${reads.size} settings reads, want one`);
  return {
    task: { id: task.id, entry: task.entry, queue }, shared: null, imgpro: null, reply: answer,
    alive: img[after + 1] - 4, settings: 0x50000000 + [...reads][0], take, sv, encode: null,
  };
}

// Dual Independent's second image (fact 'dual_slot', src/lab/rec.mjs record and image_native; docs/hle-gaps/4.8.md
// 4.8.24, 4.8.28), read where recFile reads REC_FILE (rec, its result: E143, E146, E147). D on E143 and E146 unless
// tagged:
// - one, two, types: REC_IMAGE's settings copy for a double-slot mode with Media 1 alone, `mov T2,a0; add a2,a0; movhu
//   (a0),d0; mov ET,d3; add d2,d3; mov d3,a1; movhu d0,(a1); movhu (a0),d0; movhu d0,(T1,a2); movhu (a0),d0; movhu
//   d0,(abs); movhu (B,a2),d0; movhu d0,(A,a2)` three times (E143 0x5053de93, E146 0x5051b739), one site: the shot
//   record's file types of the first and the second slot [T1, T2] (+37896, +37898; E146 +37548, +37550: TAKE's fill
//   writes 0 for a JPEG quality there, 0x503bbb19, E146 0x503bc446), the second slot's image settings two [B] and the
//   first slot's one [A] (+38000, +38016, +38020 and +37998, +38014, +38018; E146 +37652, +37668, +37672 and +37650,
//   +37666, +37670), ET the packet's ExifFileType
// - the double-slot test (E143 0x5053dd22, E146 0x5051b5c8): rec_jpeg_exec's (rec's traced) call of it that, where it
//   answers, reads SlotNo and tests it for 1, `call T; exthu d0; cmp 0,d0; beq; [mov d3,a0; mov (a0),a0;] movbu
//   (S,An),d0; cmp 1,d0; bne`, one call; T reads the shot record's two in turn, `movhu (B,a0),d2` (0x5053dd4a..), and
//   the packet's ExifFileType and ExifFileTypeDoubleSlot, `movhu (ET,a2),d1` (0x5053dd78, 0x5053dd80)
// - slot {record, at}, addr, size: SlotNo, BuffAddrDoubleSlot and BuffSizeDoubleSlot by the packet dump's names
//   (recDump): SlotNo the packet's +313 on E143 (record null), on E146 the image record's +49 (record: the packet's
//   word that points at it, +180, rec.jpeg.image.record.at; rec_jpeg_exec's d3 is the packet + 180, E146 0x50527887);
//   the SlotNo read above at the dump's offset, in the record's form (`mov d3,a0; mov (a0),a0`) where the dump's is
//   the record's; after it, up to rec_jpeg_exec's `jmp`, its two stores `mov Dm,(d16,An)` at the dump's
//   BuffAddrDoubleSlot and BuffSizeDoubleSlot (E143 0x505499a9, 0x505499ad: +172, +168; E146 0x50527a72, 0x50527a78:
//   +160, +156)
// Returns the parts in DUAL_SLOT_E143's shape; throws where a part is not found in its shape or is found twice.
const DUAL_COPY = [0x24, null, null, 0xf1, 0x78, 0xf0, 0x60, 0x2f, null, null, 0xeb, 0xf1, 0xed, 0xf0, 0x71, 0xf0, 0x60, 0xfc, 0x72, null, null, null, null,
  0xf0, 0x60, 0xfc, 0x83, null, null, null, null,
  0xfc, 0x62, null, null, null, null, 0xfc, 0x72, null, null, null, null, 0xfc, 0x62, null, null, null, null, 0xfc, 0x72, null, null, null, null,
  0xfc, 0x62, null, null, null, null, 0xfc, 0x72, null, null, null, null];
const DUAL_EXEC_SPAN = 0x800, DUAL_TEST_SPAN = 0x80, DUAL_STORE_SPAN = 0x20;
export function dualSlot(img, rec) {
  const rule = 'dualSlot', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // REC_IMAGE's settings copy: the types, two and one
  const cp = oneAt(img, DUAL_COPY, rule, 'settings copies for Media 1 alone');
  if (cp === null) throw new Error(`${rule}: no settings copy for Media 1 alone in REC_IMAGE's form`);
  const et = u16(cp + 8), types = [u32(img, cp + 19), u16(cp + 1)];
  const two = [0, 1, 2].map((k) => u32(img, cp + 33 + 12 * k)), one = [0, 1, 2].map((k) => u32(img, cp + 39 + 12 * k));
  // the dump's names
  const named = recDump(img), field = (name, width) => {
    const f = named?.get(name);
    if (f?.width !== width) throw new Error(`${rule}: the packet dump names no ${width}-byte ${name} (${JSON.stringify(f)})`);
    return f;
  };
  const slotNo = field('SlotNo', 1), addr = field('BuffAddrDoubleSlot', 4), size = field('BuffSizeDoubleSlot', 4);
  const ft = field('ExifFileType', 2), ft2 = field('ExifFileTypeDoubleSlot', 2);
  if ([addr, size, ft, ft2].some((f) => f.ptr !== null)) throw new Error(`${rule}: the dump's BuffAddrDoubleSlot, BuffSizeDoubleSlot, ExifFileType or ExifFileTypeDoubleSlot is not the packet's`);
  if (ft.at !== et || ft2.at !== et + 2) throw new Error(`${rule}: the settings copy ${D(cp)} writes ExifFileType at +${et}, the dump names +${ft.at} and +${ft2.at}`);
  const record = slotNo.ptr;
  if (record !== null && record !== rec.jpeg.image?.record?.at) throw new Error(`${rule}: the dump's SlotNo is in a record at the packet's +${record}, not REC_IMAGE's image record (+${rec.jpeg.image?.record?.at})`);
  // rec_jpeg_exec's call of the double-slot test before its SlotNo test, and the two stores after it
  const scan = recTraceScan(img, rule), exec = scan && recTraced(img, scan, rule, 'rec_jpeg_exec', REC_ENTRY_TRACE);
  if (exec == null) throw new Error(`${rule}: no rec_jpeg_exec by its trace`);
  const read = record === null ? [0xfa, null, slotNo.at & 0xff, slotNo.at >> 8] : [0xf1, 0xec, 0xf0, 0x00, 0xf8, 0x40, slotNo.at];
  const hits = [];
  for (let p = exec; p < exec + DUAL_EXEC_SPAN; p = step(p)) {
    const c = callAt(img, p);
    if (!c) continue;
    const q = p + c.len, r = q + 5;
    if (!bytesAt(img, q, [0x1c, 0xa0, 0x00, 0xc8, null]) || !bytesAt(img, r, read) || !bytesAt(img, r + read.length, [0xa0, 0x01, 0xc9])) continue;
    if (record === null && (img[r + 1] & 0xfc) !== 0x40) continue;          // movbu (d16,An),d0
    const stores = [];
    for (let s = r + read.length + 4; s < r + read.length + 4 + DUAL_STORE_SPAN && img[s] !== 0xcc; s = step(s)) if (img[s] === 0xfa && (img[s + 1] & 0xf0) === 0x10) stores.push(u16(s + 2));
    hits.push({ at: p, test: c.to, stores });
  }
  if (hits.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} tests SlotNo (+${slotNo.at}${record === null ? '' : ` of the record at +${record}`}) for 1 after ${hits.length} calls, want one`);
  const [{ test, stores }] = hits;
  if (stores.length !== 2 || !stores.includes(addr.at) || !stores.includes(size.at)) throw new Error(`${rule}: rec_jpeg_exec's stores after its SlotNo test are at +${stores.join(', +')}, not BuffAddrDoubleSlot +${addr.at} and BuffSizeDoubleSlot +${size.at}`);
  // the double-slot test's reads
  const reads = [], typeReads = [];
  for (let p = test; p < test + DUAL_TEST_SPAN && !isRet(img, p); p = step(p)) {
    if (img[p] === 0xfc && img[p + 1] === 0x68) reads.push(u32(img, p + 2));
    if (img[p] === 0xfa && img[p + 1] === 0x66) typeReads.push(u16(p + 2));
  }
  if (JSON.stringify(reads) !== JSON.stringify(two) || JSON.stringify(typeReads) !== JSON.stringify([ft.at, ft2.at])) {
    throw new Error(`${rule}: the double-slot test ${D(test)} reads the shot record's +${reads.join(', +')} and the packet's +${typeReads.join(', +')}, not the second slot's +${two.join(', +')} and ExifFileType +${ft.at}, +${ft2.at}`);
  }
  return { slot: { record, at: slotNo.at }, addr: addr.at, size: size.at, one, two, types };
}

// TAKE's request protocol as S-MODPOST and S-TAKERDY take it (fact 'take_requests', src/lab/camapp.mjs; docs/hle-gaps/4.1.md
// 4.1.11, 4.1.12, 4.1.13), read at the E143 functions' places where recFile reads REC_FILE (E143, E146, E147). D on
// E143 unless tagged; each site is E143's instructions with addresses, displacements and the values read left open
// (the direct post's first stack store too: no form here is a 32-byte run of the firmware's bytes, bin/pubaudit.mjs;
// X: E146 and E147 hold every form):
// - api_post: OlyQeWr's return in the API's direct post (TAKE_API_POST_E143, the call 36 bytes on), through which the
//   take API's control 0x40 posts TAKE_EXEC {0, 0, control_post, 0}: `mov (24,sp),d0; clr d1; mov imm8,a0; call` at
//   TAKE_CONTROL_40_E143 (control_post the imm8); take_send: OlyQeWr's return in TAKE's send (TAKE_SEND_E143, 10 on)
// - func29: TAKE_FUNC's command 29 from its one-shot sender (TAKE_FUNC29_E143): the start-up flag tested, set to 1
//   (the same byte), the command stored at (12,sp), the parameter's mov imm32 at (16,sp), and the call of TAKE's send
// - kind_at: the take API's (TAKE_API_E143) default branch `clr d0; mov d0,(44,sp); mov d0,(d8,a2); exthu d2; mov d2,d0;
//   call`, one in its first TAKE_API_SPAN bytes: the request's command (44,sp) and the packet's kind (+d8) both 0
// - queue_at: TAKE_MAIN's keep of the packet's event queue `mov (d8,a2),d1; mov d1,(abs32)` (TAKE_PACKET_KEEP_E143);
//   event: RdyFcsRdy2's post of its module event `mov (abs32),d0; mov imm32,d1; mov 0,a0; call` to TAKE's reply helper
//   (TAKE_EVENT_POST_E143, TAKE_REPLY_E143) from the word the keep wrote
// - TAKE_MAIN's state table, loaded at its loop's head (TAKE_MAIN_E143: 15 bytes of frame set-up, then `mov
//   imm32,a3`; 20 bytes a state, +4 its name, +12 its command table of 8-byte {u16 command, u16, handler} rows ended by
//   0xffff): Idle's table holds the take-ready and its stop (0, 7), RdyTrig2Wait's the stop, takePicture and High Res
//   Shot's take-picture request (7, 11, 18; TAKE_COMMANDS, docs/hle-gaps/4.3.md 4.3.75); X on E143 and E147: the rows the probe's TAKE_MAIN dispatches (docs/hle-gaps/4.1.md 4.1.7)
// Throws where a form or a command row is missing
const TAKE_API_SPAN = 0x400, TAKE_STATES = 35, TAKE_STATE_BYTES = 20, TAKE_ROWS_MAX = 64;
const API_POST_FORM = [0x93, 0x90, 0x10, 0xf1, 0x7c, 0x43, 0x10, 0x70, 0x95, 0x08, 0x42, null, 0xf1, 0x7d, 0x47, 0x0c, 0x71, 0x9d,
  0x42, 0x1c, 0x51, 0x71, 0x3c, 0x20, 0x18, 0x04, 0xa4, 0xc8, 0x08, 0x85, 0xff, 0xa4, 0xc8, 0x03, 0x75, 0x73, 0xdd, null, null, null, null, 0xf0, 0x30];
const TAKE_SEND_FORM = [0x83, 0x43, 0x18, 0x46, 0x1c, 0x3c, 0x20, 0x18, 0xf1, 0xd5, 0xdd, null, null, null, null, 0xf0, 0x30];
const CONTROL_POST_FORM = [0x58, 0x18, 0x04, 0x90, null, 0xdd, null, null, null, null, 0xe0, 0x10];
const FUNC29_FORM = [0xfc, 0xa8, null, null, null, null, 0xa0, 0x00, 0xc9, null, 0x80, 0x01, 0xfc, 0x82, null, null, null, null,
  0x80, 0x3f, 0xfc, 0x83, null, null, null, null, 0x80, null, 0x42, 0x0c, 0xfc, 0xcc, null, null, null, null, 0x42, 0x10, 0x00,
  0x42, 0x08, 0x42, 0x04, 0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x50, 0x85, 0x10, 0xfc, 0xdd, 0xff, 0xff, 0xff, 0xff,
  0xdd, null, null, null, null, 0xc0, 0x30];
const KIND_FORM = [0x00, 0x42, 0x2c, 0xf8, 0x12, null, 0x1e, 0x88, 0xcd];
const KEEP_FORM = [0xf8, 0x06, null, 0xfc, 0x85, null, null, null, null];
const EVENT_FORM = [0xfc, 0xa4, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0x90, 0x00, 0xdd, null, null, null, null, 0xe0, 0x1c];
const MAIN_FORM = [0xcf, 0xf0, 0xf8, 0xfe, 0xa8, 0x3c, 0x20, 0x28, 0x43, 0x24, 0x3c, 0x20, 0x2c, 0x43, 0x1c, 0xfc, 0xdf];
export function takeRequests(img, at, qewr) {
  const rule = 'takeRequests', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const site = (e143, back, form, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    const o = p - 0x50000000 - back;
    if (!bytesAt(img, o, form)) throw new Error(`${rule}: ${what} at ${D(o)} is not E143's form`);
    return o;
  };
  const callTo = (o, to, what) => { const c = callAt(img, o); if (!c || c.to !== to) throw new Error(`${rule}: ${what}'s call at ${D(o)} is not to ${D(to)}`); return o + c.len; };
  if (qewr === null) throw new Error(`${rule}: OlyQeWr is not placed`);
  const q = qewr - 0x50000000, post = site(TAKE_API_POST_E143, 0, API_POST_FORM, 'the API\'s direct post'), send = site(TAKE_SEND_E143, 0, TAKE_SEND_FORM, 'TAKE\'s send');
  const api_post = 0x50000000 + callTo(post + 36, q, 'the API\'s direct post'), take_send = 0x50000000 + callTo(send + 10, q, 'TAKE\'s send');
  const c40 = site(TAKE_CONTROL_40_E143, 0, CONTROL_POST_FORM, 'the take API\'s control-0x40 post');
  const f29 = site(TAKE_FUNC29_E143, 0, FUNC29_FORM, 'TAKE_FUNC 29\'s sender');
  if (u32(img, f29 + 2) !== u32(img, f29 + 14)) throw new Error(`${rule}: TAKE_FUNC 29's sender ${D(f29)} tests ${h8(u32(img, f29 + 2))} and sets ${h8(u32(img, f29 + 14))}`);
  callTo(f29 + 60, send, 'TAKE_FUNC 29\'s sender');
  const apiAt = at(TAKE_API_E143);
  if (apiAt === null) throw new Error(`${rule}: the take API (E143 ${h8(TAKE_API_E143)}) is not placed`);
  const kind = oneAt(img, KIND_FORM, rule, 'default kind stores in the take API', apiAt - 0x50000000, apiAt - 0x50000000 + TAKE_API_SPAN);
  if (kind === null) throw new Error(`${rule}: no default kind store in the take API ${h8(apiAt)}'s first 0x${TAKE_API_SPAN.toString(16)} bytes`);
  const keep = site(TAKE_PACKET_KEEP_E143, 3, KEEP_FORM, 'TAKE_MAIN\'s packet keep'), ev = site(TAKE_EVENT_POST_E143, 14, EVENT_FORM, 'TAKE_MAIN\'s event post');
  const reply = at(TAKE_REPLY_E143);
  if (reply === null) throw new Error(`${rule}: TAKE's reply helper (E143 ${h8(TAKE_REPLY_E143)}) is not placed`);
  callTo(ev + 14, reply - 0x50000000, 'TAKE_MAIN\'s event post');
  if (u32(img, ev + 2) !== u32(img, keep + 5)) throw new Error(`${rule}: TAKE_MAIN's event post ${D(ev)} reads ${h8(u32(img, ev + 2))}, its packet keep ${D(keep)} writes ${h8(u32(img, keep + 5))}`);
  const main = site(TAKE_MAIN_E143, 0, MAIN_FORM, 'TAKE_MAIN\'s loop'), table = u32(img, main + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const rows = (t) => { const out = []; for (let k = 0, p = t - base; k < TAKE_ROWS_MAX && p >= 0 && p + 2 <= img.length; k++, p += 8) { const c = img[p] | img[p + 1] << 8; if (c === 0xffff) return out; out.push(c); } return null; };
  for (const [name, want] of Object.entries(TAKE_COMMANDS)) {
    const n = [...Array(TAKE_STATES).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === name);
    if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${name} in TAKE_MAIN's table ${h8(table + base)}, want one`);
    const got = rows(u32(img, table + TAKE_STATE_BYTES * n[0] + 12));
    if (!got || !want.every((c) => got.includes(c))) throw new Error(`${rule}: TAKE_MAIN's ${name} takes the commands ${got?.join(', ') ?? '(no ended table)'}, not ${want.join(', ')}`);
  }
  return { api_post, take_send, control_post: img[c40 + 4], func29: { command: img[f29 + 27], param: u32(img, f29 + 32) },
    kind_at: img[kind + 5], queue_at: img[keep + 2], event: u32(img, ev + 8) };
}

// TAKE's take-complete module event as S-TAKECMPL posts it (fact 'take_complete', src/lab/camapp.mjs; docs/hle-gaps/4.1.md
// 4.1.17, 4.1.19), read at the E143 places where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; each
// site is E143's instructions with the addresses and values read left open (X: E146 and E147 hold both forms):
// - the post: StlEnd2's deferred function (0x503b409c) posts the event to the requester's queue, `mov 0,a0; mov
//   (W),d0; mov EVENT,d1; call` to TAKE's reply helper (TAKE_COMPLETE_POST_E143, TAKE_REPLY_E143: 0x503b41e1..ef), and
//   is one of the functions StlEnd2's entry registers (`mov F,a0` with F the function's run-time address, in the first
//   TAKE_CMPL_ENTRY_SPAN bytes of the entry TAKE_MAIN's state table names StlEnd2, the table as takeRequests reads it;
//   the post TAKE_CMPL_SPAN bytes after F at most)
// - queue_at: Standby's command 11 handler's keep of the take-picture request packet's queue word, `cmp 11,d0; beq;
//   cmp 18,d0; beq; jmp; mov (OFF,a3),d0; ..; mov d0,(W)` (TAKE_COMPLETE_KEEP_E143: 0x503b7901..0x503b7911), whose
//   word W must be the one the post reads
// Throws where a form is missing or the words differ
const TAKE_CMPL_STATE = 'StlEnd2', TAKE_CMPL_SPAN = 0x200, TAKE_CMPL_ENTRY_SPAN = 0x100;
const CMPL_POST_FORM = [0x90, 0x00, 0xfc, 0xa4, null, null, null, null, 0xfc, 0xcd, null, null, null, null, 0xdd];
const CMPL_KEEP_FORM = [0xa0, 0x0b, 0xc8, 0x09, 0xa0, 0x12, 0xc8, 0x05, 0xcc, null, null, 0xf8, 0x03, null, null, null, 0xfc, 0x81];
export function takeComplete(img, at) {
  const rule = 'takeComplete', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const site = (e143, form, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    const o = p - 0x50000000;
    if (!bytesAt(img, o, form)) throw new Error(`${rule}: ${what} at ${D(o)} is not E143's form`);
    return o;
  };
  const post = site(TAKE_COMPLETE_POST_E143, CMPL_POST_FORM, 'StlEnd2\'s take-complete post');
  const reply = at(TAKE_REPLY_E143), c = callAt(img, post + 14);
  if (reply === null || !c || c.to !== reply - 0x50000000) throw new Error(`${rule}: the take-complete post's call at ${D(post + 14)} is not to TAKE's reply helper`);
  const keep = site(TAKE_COMPLETE_KEEP_E143, CMPL_KEEP_FORM, 'Standby\'s keep of the packet\'s queue word');
  if (u32(img, keep + 18) !== u32(img, post + 4)) throw new Error(`${rule}: the take-complete post ${D(post)} reads ${h8(u32(img, post + 4))}, Standby's keep ${D(keep)} writes ${h8(u32(img, keep + 18))}`);
  // StlEnd2's entry registers the function that holds the post
  const main = site(TAKE_MAIN_E143, MAIN_FORM, 'TAKE_MAIN\'s loop'), table = u32(img, main + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const n = [...Array(TAKE_STATES).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === TAKE_CMPL_STATE);
  if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${TAKE_CMPL_STATE} in TAKE_MAIN's table ${h8(table + base)}, want one`);
  const entry = u32(img, table + TAKE_STATE_BYTES * n[0] + 8) - base, regs = [];
  for (let o = entry; o < entry + TAKE_CMPL_ENTRY_SPAN; o++) {
    if (img[o] !== 0xfc || img[o + 1] !== 0xdc) continue;
    const f = u32(img, o + 2) - base;
    if (f <= post && post < f + TAKE_CMPL_SPAN && img[f] === 0xcf) regs.push(f);
  }
  if (regs.length !== 1) throw new Error(`${rule}: ${TAKE_CMPL_STATE}'s entry ${D(entry)} registers ${regs.length} functions holding the post ${D(post)}, want one`);
  return { event: u32(img, post + 10), queue_at: img[keep + 13] };
}

// The movie module's copy as S-MOVFRAMES writes it (fact 'movie_frames', src/lab/camapp.mjs MOVFRAMES_E143;
// docs/hle-gaps/4.3.md 4.3.47, 4.3.53), read at the E143 places where recFile reads REC_FILE (E143, E146, E147). D on
// E143 unless tagged; each site is E143's instructions with the values read left open (X: E146 and E147 hold every form,
// their copy 32 bytes longer and E147's getters with two modes more):
// - copy, size: the copy's one reader (MOVIE_COPY_OUT_E143) `mov imm32,a1; mov imm16,d0; call` (the system's memcpy);
//   the take job's set-up (MOVIE_SETUP_E143) copies the same copy, the same size, into its frame at sp + B (`mov sp,a0;
//   mov a0,d2; add B,d2`, then `mov imm32,d3; mov d3,a1; mov imm16,d0`)
// - code_at, frames_at: the set-up's stores of the request's +12 and +28 into that frame, `movbu (12,a2),d0; movbu
//   d0,(L,sp)` and `mov (28,a2),d0; mov d0,(L,sp)`, each L - B, within MOVIE_SETUP_SPAN bytes
// - mode_ptr, rates: the rate getter (MOVIE_RATE_GETTER_E143), `mov (P),a0; movbu (a0),d0`, a run of `cmp MODE,d0;
//   beq T` and a `bra` to the answer 0, at each T `mov (W),a0` (the mode's word) and then `movbu (a0),d0` (a byte,
//   the rate code); each mode once
// - kinds, kind_form: the movie module's request fill, the one caller of the rate getter that stores its answer at
//   the request's +12 (`call; movbu d0,(12,a2)`), stores the kind at +8 (`call K; movhu d0,(8,a2)`) and +14 (`call V;
//   movhu d0,(14,a2)`) within MOVIE_FILL_SPAN bytes after it. kind_form 'getter' (E143 0x5044d5f0, E146): K is a
//   getter of the rate getter's form on the same P and modes answering `movhu (a0),d0`, kinds its words. kind_form
//   'speed' (E147 0x50451069): K is `call V; movhu d0,(20,sp); call` the rate getter `; extbu d0; movhu d0,(22,sp);
//   movhu (20,sp),d0; mov 100,a3; cmp 0,d0; mov 6,d3; bne; jmp E` and E `mov a3,d0; exthu d0; ret`: the kind is
//   100 where V answers 0, else the table below; V is a getter of that form, kinds its words
// - speed (docs/hle-gaps/4.3.md 4.3.64, 4.3.82): at, where the set-up stores the request's +14 in the copy (`movhu
//   (14,a2),d0; movhu d0,(L,sp)`, L - B); under kind_form 'getter' words, V's word per mode (E143 0x5044d649, a getter
//   of the kind getter's form on the same P and modes); under 'speed' kinds, a [V's answer, K's answer per
//   MOVIE_RATE_CODES] row for each of V's answers 1..240 K's table names (movieSpeeds below). The count's increment
//   (the place of MOVIE_INCREMENT_E143) must be the one that gives 1 for every kind but 100
// - the rate codes: the movie time query's conversion (MOVIE_RATE_CODES_E143) compares MOVIE_RATE_CODES in their
//   order (`cmp CODE,d1; beq`), and its rate table's accessor (MOVIE_RATE_TABLE_E143, `mov imm32,a0; retf`) holds
//   MOVIE_RATES (the lab's frame rates for the codes, MOVFRAMES_E143 fps, are those)
// - started, stop: api_movie's start after its post of TAKE_FUNC 30 (MOVIE_START_POST_E143: `mov 25,d0; mov 16,d1;
//   call S; mov d0,d2; mov d2,(4,sp); clr d0` and four stores, then the place) and its stop at its post of TAKE_FUNC
//   31 (MOVIE_STOP_POST_E143: `mov 977,d0; mov d0,(8,sp); mov 25,d0; mov 16,d1`, then `call S` at the place), S the
//   same API sender for both
// Throws where a site is not placed or not its form.
// E147's kind function K from its test of V's answer on (o: `cmp 1,d0`, E147 0x50451088): 1..240 are looked up in 32
// {answer, case} pairs, from the pair answer & 31 on to the next pair and round until the answer or a 0 is met; each case
// gives a row (`mov N,d0`, `clr d0` for 0, `mov d3,d0` for d3's 6) and goes on to the default's end, which finds the
// rate code's column (MOVIE_RATE_CODES in order) and answers the halfword at column * 2 + row * 12 of the kinds' table
const MOVIE_SPEED_MAX = 240, MOVIE_SPEED_PAIRS = 32;
function movieSpeeds(img, o, base, rule) {
  const D = (x) => h8(0x50000000 + x), n = null;
  const lookup = [0xa0, 0x01, 0xc0, n, 0xfa, 0xc8, MOVIE_SPEED_MAX, 0x00, 0xc1, n, 0x85, 0x1f, 0xf2, 0x01, 0xf8, 0xc1, 0x03, 0xfc, 0xdd, n, n, n, n, 0x94, 0xf1, 0x64,
    0x74, 0xa1, 0xc8, 0x15, 0xdb, 0xa5, 0x00, 0xc8, n, 0x20, 0x08, 0xfc, 0xd8, n, n, n, n, 0xc4, 0x03, 0x94, 0x74, 0xa1, 0xd9, 0xf8, 0x20, 0x04, 0xf0, 0xf4];
  if (!bytesAt(img, o, lookup)) throw new Error(`${rule}: the kind function's lookup at ${D(o)} is not E147's form`);
  const pairs = u32(img, o + 19) - base, none = o + 2 + img[o + 3], end = none + 2;
  if (u32(img, o + 39) - base !== pairs + 8 * MOVIE_SPEED_PAIRS || o + 8 + img[o + 9] !== none || o + 33 + img[o + 34] !== none) throw new Error(`${rule}: the kind function's lookup at ${D(o)} does not hold ${MOVIE_SPEED_PAIRS} pairs with one default`);
  const column = MOVIE_RATE_CODES.flatMap((c, k) => [...(k ? [0x8a, k] : [0x08]), 0xa5, c, 0xc8, n]);
  const e = end + 3 + column.length;
  if (!bytesAt(img, none, [0x80, 0x10, 0xf8, 0xbd, 0x16, ...column, 0x8e, 0xa0, 0x10, 0xc8, 0x05, 0xae, 0xc9, n])) throw new Error(`${rule}: the kind function's column at ${D(none)} does not compare ${MOVIE_RATE_CODES} in order`);
  const take = e + 6 + img[e + 7];
  if (!bytesAt(img, take, [0xea, 0xf9, 0x00, 0x0c, 0xfc, 0xc0, n, n, n, n, 0xf1, 0xe0, 0xf4, 0x98, 0xf1, 0xe7])) throw new Error(`${rule}: the kind function's answer at ${D(take)} is not a halfword of 12-byte rows`);
  const table = u32(img, take + 6) - base, rows = [];
  for (let v = 1; v <= MOVIE_SPEED_MAX; v++) {
    let k = v & MOVIE_SPEED_PAIRS - 1, left = MOVIE_SPEED_PAIRS;
    while (u32(img, pairs + 8 * k) !== v && u32(img, pairs + 8 * k) !== 0 && left--) k = (k + 1) % MOVIE_SPEED_PAIRS;
    if (u32(img, pairs + 8 * k) !== v) continue;
    const c = u32(img, pairs + 8 * k + 4) - base;
    const [row, len] = img[c] === 0x80 ? [img[c + 1], 2] : img[c] === 0x00 ? [0, 1] : img[c] === 0x8c ? [6, 1] : [null, 0];
    if (row === null || img[c + len] !== 0xca || c + len + (img[c + len + 1] << 24 >> 24) !== end) throw new Error(`${rule}: the kind function's case for ${v} at ${D(c)} is not a row`);
    rows.push([v, MOVIE_RATE_CODES.map((_, r) => img[table + 12 * row + 2 * r] | img[table + 12 * row + 2 * r + 1] << 8)]);
  }
  if (!rows.length) throw new Error(`${rule}: the kind function's pairs at ${h8(pairs + base)} name no answer`);
  return rows;
}
const MOVIE_SETUP_SPAN = 0x80, MOVIE_GETTER_MODES = 12, MOVIE_FILL_SPAN = 0x60;   // (E143: the stores within 0x6c and 0x33 bytes; E147's getters 8 modes)
export function movieFrames(img, at) {
  const rule = 'movieFrames', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const site = (e143, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    return p - 0x50000000;
  };
  const u16 = (o) => img[o] | img[o + 1] << 8, data = (a) => a - base;
  // the copy's reader
  const out = site(MOVIE_COPY_OUT_E143, 'the copy\'s reader');
  if (!bytesAt(img, out, [0xfc, 0xdd, null, null, null, null, 0x2c, null, null]) || !callAt(img, out + 9)) throw new Error(`${rule}: the copy's reader at ${D(out)} is not E143's form`);
  const copy = u32(img, out + 2), size = u16(out + 7);
  // the set-up's frame and copy, then its two stores
  const setup = site(MOVIE_SETUP_E143, 'the take job\'s set-up');
  let frame = null, copied = null;
  for (let o = setup; o < setup + MOVIE_SETUP_SPAN && (frame === null || copied === null); o++) {
    if (frame === null && bytesAt(img, o, [0x3c, 0xf1, 0xd2, 0x2a, null])) frame = img[o + 4];
    if (copied === null && bytesAt(img, o, [0xfc, 0xcf, null, null, null, null, 0xf1, 0xed, 0x2c, null, null])) copied = [u32(img, o + 2), u16(o + 9)];
  }
  if (frame === null || !copied || copied[0] !== copy || copied[1] !== size) {
    throw new Error(`${rule}: the take job's set-up at ${D(setup)} copies ${copied ? `${h8(copied[0])}, ${copied[1]} bytes` : 'nothing'} into ${frame === null ? 'no frame' : `sp + ${frame}`}, the reader ${h8(copy)}, ${size} bytes`);
  }
  const store = (pat, what) => {
    const hits = [];
    for (let o = setup; o < setup + MOVIE_SETUP_SPAN; o++) if (bytesAt(img, o, pat)) hits.push(u16(o + 5) - frame);
    if (hits.length !== 1) throw new Error(`${rule}: ${hits.length} stores of the request's ${what} in the set-up at ${D(setup)}, want one`);
    return hits[0];
  };
  const codeAt = store([0xf8, 0x42, 0x0c, 0xfa, 0x92, null, null], '+12 (movbu (12,a2),d0; movbu d0,(L,sp))');
  const framesAt = store([0xf8, 0x02, 0x1c, 0xfa, 0x91, null, null], '+28 (mov (28,a2),d0; mov d0,(L,sp))');
  if (codeAt < 0 || framesAt + 4 > size) throw new Error(`${rule}: the set-up's stores at ${codeAt} and ${framesAt} fall outside the ${size}-byte copy`);
  // the getters: the mode byte's pointer, each mode's word, the answer's width
  const getter = (o0, load, what) => {
    if (!bytesAt(img, o0, [0xfc, 0xa0, null, null, null, null, 0xf0, 0x40])) throw new Error(`${rule}: ${what} at ${D(o0)} is not E143's form`);
    const ptr = u32(img, o0 + 2), words = [];
    let o = o0 + 8, last = -1;
    while (img[o] === 0xa0 && img[o + 2] === 0xc8 && words.length < MOVIE_GETTER_MODES) {
      const t = o + 2 + (img[o + 3] << 24 >> 24);
      if (!bytesAt(img, t, [0xfc, 0xa0])) throw new Error(`${rule}: ${what}'s case for mode ${img[o + 1]} at ${D(t)} is not \`mov (W),a0\``);
      words.push([img[o + 1], u32(img, t + 2)]);
      last = Math.max(last, t);
      o += 4;
    }
    if (!words.length || img[o] !== 0xca || new Set(words.map(([m]) => m)).size !== words.length) throw new Error(`${rule}: ${what} at ${D(o0)} has no run of distinct modes ended by a bra`);
    // (the last case falls through to the load, the others branch to it)
    if (!bytesAt(img, last + 6, load)) throw new Error(`${rule}: ${what}'s answer at ${D(last + 6)} is not ${load.map((b) => b.toString(16)).join(' ')}`);
    return { ptr, words };
  };
  const rateAt = site(MOVIE_RATE_GETTER_E143, 'the rate getter'), rate = getter(rateAt, [0xf0, 0x40], 'the rate getter');
  // the request fill: the rate getter's one caller that stores its answer at +12, then its +8 and +14
  const fills = [];
  for (let o = 0; o + 8 < img.length; o++) {
    const c = callAt(img, o);
    if (c && c.to === rateAt && bytesAt(img, o + c.len, [0xf8, 0x52, 0x0c])) fills.push(o);
  }
  if (fills.length !== 1) throw new Error(`${rule}: ${fills.length} calls of the rate getter ${D(rateAt)} store its answer at the request's +12, want one`);
  const stored = (at) => {
    const hits = [];
    for (let o = fills[0]; o < fills[0] + MOVIE_FILL_SPAN; o++) {
      const c = callAt(img, o);
      if (c && bytesAt(img, o + c.len, [0xf8, 0x72, at])) hits.push(c.to);
    }
    if (hits.length !== 1) throw new Error(`${rule}: ${hits.length} calls stored at the request's +${at} within ${MOVIE_FILL_SPAN} bytes of the request fill's ${D(fills[0])}, want one`);
    return hits[0];
  };
  const K = stored(0x08), V = stored(0x0e);
  const inc = site(MOVIE_INCREMENT_E143, 'the count\'s increment');
  if (!bytesAt(img, inc, [0x95, 0x08, 0xf1, 0x71, 0xf8, 0x41, 0x08, 0x85, 0x01, 0xf8, 0x92, 0x04, 0x00, 0xf8, 0x92, 0x0c, 0xf8, 0x68, 0x06, 0xaa, 0x64, 0xc9]) ||
    !bytesAt(img, inc + 21 + img[inc + 22], [0x84, 0x14, 0xdf])) throw new Error(`${rule}: the count's increment at ${D(inc)} does not give 1 for every kind but 100`);
  const speedAt = store([0xf8, 0x62, 0x0e, 0xfa, 0x93, null, null], '+14 (movhu (14,a2),d0; movhu d0,(L,sp))');
  const recorded = getter(V, [0xf0, 0x60], 'the request\'s +14 getter');
  const sameModes = (g, what) => {
    if (rate.ptr !== g.ptr || rate.words.map(([m]) => m).join() !== g.words.map(([m]) => m).join()) {
      throw new Error(`${rule}: the rate getter reads ${h8(rate.ptr)} for the modes ${rate.words.map(([m]) => m)}, ${what} ${h8(g.ptr)} for ${g.words.map(([m]) => m)}`);
    }
  };
  sameModes(recorded, 'the request\'s +14\'s');
  let kind, kindForm, speed;
  if (bytesAt(img, K, [0xfc, 0xa0])) {
    kind = getter(K, [0xf0, 0x60], 'the kind getter');
    kindForm = 'getter';
    sameModes(kind, 'the kind\'s');
    speed = { at: speedAt, words: recorded.words };
  } else {
    const c1 = callAt(img, K), c2 = c1 && callAt(img, K + c1.len + 3), o = K + (c1?.len ?? 0) + 3 + (c2?.len ?? 0);
    const form = c1 && c2 && c1.to === V && c2.to === rateAt && bytesAt(img, K + c1.len, [0xf8, 0x93, 0x14]) &&
      bytesAt(img, o, [0x14, 0xf8, 0x93, 0x16, 0xf8, 0xbc, 0x14, 0x9f, 0x64, 0xa0, 0x00, 0x8f, 0x06, 0xc9, 0x05, 0xcc]);
    const end = form ? o + 15 + (u16(o + 16) << 16 >> 16) : -1;
    if (!form || !bytesAt(img, end, [0xf1, 0xdc, 0x1c, 0xdf])) throw new Error(`${rule}: the request's kind ${D(K)} is neither a getter nor 100 where ${D(V)} answers 0`);
    kind = recorded;
    kindForm = 'speed';
    speed = { at: speedAt, kinds: movieSpeeds(img, o + 18, base, rule) };
  }
  // the query's rate codes and its rate table
  const conv = site(MOVIE_RATE_CODES_E143, 'the movie time query\'s rate code conversion');
  const codes = MOVIE_RATE_CODES.flatMap((c) => [0xa5, c, 0xc8, null]);
  if (!bytesAt(img, conv, [0x08, 0x81, 0x1d, ...codes])) throw new Error(`${rule}: the rate code conversion at ${D(conv)} does not compare ${MOVIE_RATE_CODES} in order`);
  const acc = site(MOVIE_RATE_TABLE_E143, 'the rate table\'s accessor');
  if (!bytesAt(img, acc, [0xfc, 0xdc, null, null, null, null, 0xde, 0x00, 0x00])) throw new Error(`${rule}: the rate table's accessor at ${D(acc)} is not \`mov imm32,a0; retf\``);
  const table = data(u32(img, acc + 2)), dv = new DataView(img.buffer, img.byteOffset);
  const rates = MOVIE_RATE_CODES.map((c, k) => dv.getFloat64(table + 8 * k, true));
  if (rates.some((r, k) => r !== MOVIE_RATES[k])) throw new Error(`${rule}: the rate table ${h8(u32(img, acc + 2))} holds ${rates}, not ${MOVIE_RATES}`);
  // api_movie's start and stop posts, to the same API sender
  const started = site(MOVIE_START_POST_E143, 'api_movie\'s start after its post');
  if (!bytesAt(img, started - 21, [0x80, 0x19, 0x85, 0x10, 0xcd, null, null, null, null, 0x82, 0x4a, 0x04, 0x00, 0x42, 0x08, 0x42, 0x0c, 0x42, 0x10, 0x42, 0x14])) {
    throw new Error(`${rule}: api_movie's start before ${D(started)} is not E143's post of TAKE_FUNC 30`);
  }
  const stop = site(MOVIE_STOP_POST_E143, 'api_movie\'s stop at its post');
  if (!bytesAt(img, stop - 9, [0x2c, 0xd1, 0x03, 0x42, 0x08, 0x80, 0x19, 0x85, 0x10, 0xcd])) throw new Error(`${rule}: api_movie's stop at ${D(stop)} is not E143's post of TAKE_FUNC 31`);
  const s1 = callAt(img, started - 17), s2 = callAt(img, stop);
  if (!s1 || !s2 || s1.to !== s2.to) throw new Error(`${rule}: api_movie's start calls ${s1 ? D(s1.to) : 'nothing'}, its stop ${s2 ? D(s2.to) : 'nothing'}`);
  return { copy, size, copy_out: 0x50000000 + out, code_at: codeAt, frames_at: framesAt, mode_ptr: rate.ptr, rates: rate.words, kinds: kind.words,
    kind_form: kindForm, speed, started: 0x50000000 + started, stop: 0x50000000 + stop };
}

// The movie's time left counted down while recording as S-MOVLEFT runs it (fact 'movie_left', src/lab/camapp.mjs
// MOVLEFT_E143; docs/hle-gaps/4.3.md 4.3.65, 4.3.77), read where movieFrames reads. D on E143 unless tagged; each site is
// E143's instructions with the values read left open (X: E146 and E147 hold every form):
// - second: the audio record's once-a-second callback (MOVIE_SECOND_E143), whole: it returns for a0 0 and for the
//   record's mode byte at 3 (the video's frames count then), loads two words, takes 1 off each and stores them
// - words: the two words its load (`mov W,a1; mov 8,d0; call`) and its store (`mov d0,(W); mov d1,(W + 4); retf`) name
// - record: the callback's run-time address is written in one place, into the record's +56 (`mov F,d0; mov d0,(R + 56)`:
//   MOVIE_RECORD_SECOND, the slot the audio driver calls, E143 0x50aad4d4), and R is what the record's users hand on
//   (`mov R,d0; mov d0,(12,aN)`, one or more)
// - rec_at: the byte the take job's set-up copies the request's +11 to (`movbu (11,a2),d0; movbu d0,(L,sp)`, L less its
//   frame), and the same byte gates the words' store in the card's remain computation: of the store's callers one is
//   `mov (G,sp),d0; cmp 0,d0; bne` past it, in a function that keeps its d0 (`movbu d0,(K,sp)` at its entry, `movbu
//   (K,sp),d0; mov d0,(G,sp)`) and which one caller of the copy's reader hands the copy's +rec_at (`movbu
//   (rec_at,aN),d0`, on E143 a `mov (n,sp),a0` more, then the call)
// - rec: the recording byte's setter (MOVIE_REC_SET_E143) takes 0, 1 and 3; its callers pass one constant but 0
// - file_to: the words' third store is the movie file writer's (E143 0x5045a933, docs/hle-gaps/4.3.md 4.3.82): it takes
//   the seconds of a recording the callback keeps out of (`cmp 3,d0; beq` on the same mode byte), and only where the
//   file's recorded rate (the request's +14) passes `movhu (W,sp),d0; cmp N,d0` and a `beq` (N 0: E143, E146) or a
//   `ble` (E147, 60): file_to is N, the highest such rate. It must do what the callback does: load and store the same
//   words by the same functions, 1 off each, and call the same three functions after the store (the second word's
//   keeper, the log, the display event)
// Throws where a site is not placed or not its form
const MOVIE_FILE_MODE = 0x12e, MOVIE_FILE_RATE = 0x11b, MOVIE_FILE_LOAD = 0x21;      // (before the step's store: E143 0x5045a805, 0x5045a818, 0x5045a912)
const MOVIE_RECORD_SECOND = 56, MOVIE_REMAIN_SPAN = 0x900, MOVIE_REMAIN_CALL_SPAN = 0x40;   // (E143: the store 0x660 bytes into the computation, its call 0x2c after the reader's)
export function movieLeft(img, at, frames) {
  const rule = 'movieLeft', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), n = null;
  const site = (e143, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    return p - 0x50000000;
  };
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const second = site(MOVIE_SECOND_E143, 'the audio record\'s once-a-second callback');
  const load = callAt(img, second + 19), store = callAt(img, second + 44);
  if (!load || !store || !bytesAt(img, second, [0xf8, 0xfe, 0xf4, 0xb0, 0x00, 0xc8, 0x4e, 0xfc, 0xa8, n, n, n, n, 0xa0, 0x03, 0xc8, 0x44, 0x3c, 0x50, 0xdd, n, n, n, n, 0x00, 0x04,
    0x58, 0x04, 0x85, 0x01, 0xf1, 0x04, 0x42, 0x04, 0x59, 0x08, 0x80, 0x01, 0xf1, 0x01, 0x46, 0x08, 0x58, 0x04, 0xdd])) {
    throw new Error(`${rule}: the audio record's callback at ${D(second)} does not take 1 off two words`);
  }
  if (!bytesAt(img, load.to, [0xfc, 0xdd, n, n, n, n, 0x80, 0x08]) || !callAt(img, load.to + 8)) throw new Error(`${rule}: the words' load at ${D(load.to)} is not E143's form`);
  if (!bytesAt(img, store.to, [0xfc, 0x81, n, n, n, n, 0xfc, 0x85, n, n, n, n, 0xde, 0x00, 0x00])) throw new Error(`${rule}: the words' store at ${D(store.to)} is not E143's form`);
  const words = [u32(img, store.to + 2), u32(img, store.to + 8)];
  if (u32(img, load.to + 2) !== words[0] || words[1] !== words[0] + 4) throw new Error(`${rule}: the callback loads ${h8(u32(img, load.to + 2))} and stores ${words.map(h8)}`);
  // the copy's recording byte in the set-up
  const setup = site(MOVIE_SETUP_E143, 'the take job\'s set-up');
  let frame = null;
  const recs = [];
  for (let o = setup; o < setup + MOVIE_SETUP_SPAN; o++) {
    if (frame === null && bytesAt(img, o, [0x3c, 0xf1, 0xd2, 0x2a, n])) frame = img[o + 4];
    if (bytesAt(img, o, [0xf8, 0x42, 0x0b, 0xfa, 0x92, n, n])) recs.push(u16(o + 5) - frame);
  }
  if (frame === null || recs.length !== 1 || recs[0] < 0 || recs[0] >= frames.size) throw new Error(`${rule}: the set-up at ${D(setup)} stores the request's +11 at ${recs} of the ${frames.size}-byte copy, want one`);
  // one pass over the block: the callback's address, the callers of the store, of the copy's reader and of the setter
  const setter = site(MOVIE_REC_SET_E143, 'the recording byte\'s setter');
  if (!bytesAt(img, setter, [0x82, 0x00, 0x89, 0x15, 0xa5, 0x03, 0xc8, 0x09, 0xa5, 0x01, 0xc8, 0x05, 0xa1, 0xc9, 0x0a, 0xfc, 0x8a])) throw new Error(`${rule}: the recording byte's setter at ${D(setter)} does not take 0, 1 and 3`);
  const fn = (base + second) >>> 0, reader = frames.copy_out - 0x50000000, slots = [], stores = [], reads = [], sets = new Set();
  for (let o = 0; o + 8 < img.length; o++) {
    if (img[o] === (fn & 255) && u32(img, o) === fn) slots.push(o);
    const c = callAt(img, o);
    if (!c) continue;
    if (c.to === store.to) stores.push(o);
    if (c.to === reader) reads.push(o);
    if (c.to === setter && img[o - 2] === 0x80 && img[o - 1] !== 0) sets.add(img[o - 1]);
  }
  if (slots.length !== 1 || !bytesAt(img, slots[0] - 2, [0xfc, 0xcc, n, n, n, n, 0xfc, 0x81])) throw new Error(`${rule}: the callback ${h8(fn)} is named at ${slots.map(D)}, want one \`mov F,d0; mov d0,(abs)\``);
  const record = (u32(img, slots[0] + 6) - MOVIE_RECORD_SECOND) >>> 0;
  let handed = 0;
  for (let o = 0; o + 9 < img.length; o++) if (img[o] === 0xfc && img[o + 1] === 0xcc && u32(img, o + 2) === record && img[o + 6] === 0xf8 && (img[o + 7] & 0xfc) === 0x10 && img[o + 8] === 12) handed++;
  if (!handed) throw new Error(`${rule}: no user of the audio record hands on ${h8(record)}, the callback's slot less ${MOVIE_RECORD_SECOND}`);
  // the store's gate, and the copy's byte it tests
  const gates = stores.filter((o) => bytesAt(img, o - 9, [0x58, n, 0xa0, 0x00, 0xc9, 0x0c]));
  if (gates.length !== 1) throw new Error(`${rule}: ${gates.length} of the words' stores ${stores.map(D)} are behind a test of a frame word, want one`);
  const gate = gates[0], word = img[gate - 8], handedTo = [];
  for (const r of reads) for (let o = r; o < r + MOVIE_REMAIN_CALL_SPAN; o++) {
    if (img[o] !== 0xfa || (img[o + 1] & 0xfc) !== 0x40) continue;               // movbu (d16,aN),d0
    const c = callAt(img, o + 4) ?? (img[o + 4] === 0x5c ? callAt(img, o + 6) : null);
    if (c && c.to < gate && gate - c.to < MOVIE_REMAIN_SPAN) handedTo.push([u16(o + 2), c.to]);
  }
  if (handedTo.length !== 1 || handedTo[0][0] !== recs[0]) throw new Error(`${rule}: the remain computation before ${D(gate)} is handed the copy's ${handedTo.map(([k]) => `+${k}`)}, the set-up stores the recording byte at +${recs[0]}`);
  const calc = handedTo[0][1], kept = bytesAt(img, calc, [0xf8, 0x92, n]) ? img[calc + 2] : null;
  let passed = 0;
  for (let o = calc; o < gate; o++) if (bytesAt(img, o, [0xf8, 0xb8, kept, 0x42, word])) passed++;
  if (kept === null || passed !== 1) throw new Error(`${rule}: the remain computation ${D(calc)} does not test its d0 at ${D(gate - 9)}`);
  if (sets.size !== 1) throw new Error(`${rule}: the recording byte's setter ${D(setter)} is called with ${[...sets]}, want one constant but 0`);
  // the file writer's step
  const files = stores.filter((o) => o !== gate && o !== second + 44);
  if (files.length !== 1) throw new Error(`${rule}: the words' stores but the callback's and the poll's are at ${files.map(D)}, want one`);
  const step = files[0], after = (o) => { const to = []; for (let p = o; p < o + 0x30 && to.length < 3; p++) { const c = callAt(img, p); if (c) { to.push(c.to); p += c.len - 1; } } return to.join(); };
  if (!bytesAt(img, step - MOVIE_FILE_MODE, [0xf8, 0xb8, n, 0xa0, 0x03, 0xc8, 0x05]) || !bytesAt(img, step - MOVIE_FILE_RATE, [0xf8, 0xbc, n, 0xa0, n, n, 0x05, 0xcc])
    || ![0xc8, 0xc3].includes(img[step - MOVIE_FILE_RATE + 5]) || (img[step - MOVIE_FILE_RATE + 5] === 0xc8 && img[step - MOVIE_FILE_RATE + 4] !== 0)) {
    throw new Error(`${rule}: the movie file's step before ${D(step)} does not test the mode 3 and the recorded rate`);
  }
  if (callAt(img, step - MOVIE_FILE_LOAD)?.to !== load.to || !bytesAt(img, step - MOVIE_FILE_LOAD + 5, [0xfa, 0xb4, n, n, 0x85, 0x01, 0xf1, 0x04, 0xfa, 0x91, n, n, 0xfa, 0xb5, n, n, 0x80, 0x01, 0xf1, 0x01, 0xfa, 0x95])
    || after(step + 5) !== after(second + 44 + store.len)) throw new Error(`${rule}: the movie file's step at ${D(step)} does not take its second as the callback at ${D(second)}`);
  return { rec_at: recs[0], rec: [...sets][0], second: 0x50000000 + second, record, words, file_to: img[step - MOVIE_FILE_RATE + 4] };
}

// The time code of a recording as S-MOVFRAMES runs it (fact 'movie_timecode', src/lab/camapp.mjs movtc_run;
// docs/hle-gaps/4.3.md 4.3.82): the movie module's functions by E143's places, each checked by its form. D on E143, E146
// and E147:
// - begin (0x5044efa6, d0 the copy's +14): gives the raw count's word the time code's from the settings (the library's
//   command 4), or 0 where `cmp N,d2` and a `bne` (N 0: E143, E146) or a `bgt` (E147, 60) finds a recorded rate above N:
//   to. Its one caller hands on the copy's +14 on the recording's first frame (the copy's +74 at 1)
// - update (0x5044eee3, d0 the copy's recording byte): where that is not 0 the library's command 1 on the raw word, whose
//   seconds and frame it stores for the display; one caller hands on the byte on each frame
// - end (0x5044f02b, d0 the last frame's count): the raw count kept in the settings, in Rec Run alone (`cmp 1,d0`). Its
//   one caller tests the recorded rate against the same N
// - the raw word's count, by the file writer's frame function (0x50449c20, d1 the frame's number from 1): one per frame,
//   at the rate codes 50 and 60 one per even frame (`btst 1`), none at a recorded rate its test keeps out (E143 not 0,
//   E147 from 100 on), which must leave every rate up to N in
// Throws where a site is not placed or not its form
const MOVIE_FRAME_COUNT_SPAN = 0x140;
export function movieTimecode(img, at) {
  const rule = 'movieTimecode', D = (o) => h8(0x50000000 + o), n = null;
  const site = (e143, what) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    return p - 0x50000000;
  };
  const T = MOVIE_TIMECODE_E143, begin = site(T.begin, 'the time code\'s start'), update = site(T.update, 'the time code\'s frame'), end = site(T.end, 'the time code\'s end');
  const above = (o) => (img[o] === 0xc9 ? 0 : img[o] === 0xc1 ? 1 : null);                    // bne, bgt
  if (!bytesAt(img, begin, [0x82, 0x2c, 0x00, 0x20, 0xfc, 0xdc, n, n, n, n, 0xdd, n, n, n, n, 0x00, 0x04, 0x1e, 0xaa, n, n, n]) || above(begin + 20) === null || (above(begin + 20) === 0 && img[begin + 19] !== 0)) {
    throw new Error(`${rule}: the time code's start at ${D(begin)} does not test the recorded rate`);
  }
  const to = img[begin + 19], none = begin + 20 + img[begin + 21];
  if (!bytesAt(img, none, [0x00, 0xfc, 0x81])) throw new Error(`${rule}: the time code's start at ${D(begin)} does not give the raw count 0 at ${D(none)}`);
  const raw = u32(img, none + 3), rawBytes = [raw & 255, raw >>> 8 & 255, raw >>> 16 & 255, raw >>> 24];
  if (!bytesAt(img, update, [0x83, 0x2c, 0x00, 0x20, 0xfc, 0xdc]) || !bytesAt(img, update + 26, [0x17, 0xaf, 0x00, 0xc9, 0x25]) || !bytesAt(img, update + 82, [0xfc, 0xa4, ...rawBytes, 0x8a, 0x01])
    || !bytesAt(img, update + 147, [0xaf, 0x00, 0xc8, n, 0x58, n, 0xfc, 0x81, ...rawBytes])) throw new Error(`${rule}: the time code's frame at ${D(update)} does not take the raw count ${h8(raw)}`);
  if (!bytesAt(img, end, [0x3e, 0x22, 0x24, 0xfc, 0xdc]) || !bytesAt(img, end + 26, [0xf8, 0xb8, n, 0xa0, 0x01, 0xc8, 0x05, 0xdf])) throw new Error(`${rule}: the time code's end at ${D(end)} does not test the count up for Rec Run`);
  // their callers
  const calls = { [begin]: [], [update]: [], [end]: [] };
  for (let o = 0; o + 8 < img.length; o++) { const c = callAt(img, o); if (c && calls[c.to]) calls[c.to].push(o); }
  const [b] = calls[begin], frames = calls[update].filter((o) => bytesAt(img, o - 3, [0xf8, 0x43, 0x0b])), [e] = calls[end];
  if (calls[begin].length !== 1 || !bytesAt(img, b - 7, [0xa0, 0x01, 0xc9, 0x0c, 0xf8, 0x60, 0x0e])) throw new Error(`${rule}: the time code's start is called at ${calls[begin].map(D)}, want one with the copy's +14 on the first frame`);
  if (frames.length !== 1) throw new Error(`${rule}: the time code's frame is called with the copy's recording byte at ${frames.map(D)}, want one`);
  const bound = calls[end].length !== 1 ? null : bytesAt(img, e - 9, [0xf8, 0xbd, n, 0xa9, 0xc9, n, 0xf8, 0x02, 0x04]) ? 0 : bytesAt(img, e - 10, [0xf8, 0xbd, n, 0xa5, n, 0xc1, n, 0xf8, 0x02, 0x04]) ? img[e - 6] : null;
  if (bound !== to) throw new Error(`${rule}: the time code's end is called at ${calls[end].map(D)} up to the recorded rate ${bound}, its start counts up to ${to}`);
  // the raw count
  const file = site(MOVIE_FRAME_FILE_E143, 'the movie file\'s frame'), counts = [];
  for (let o = file; o < file + MOVIE_FRAME_COUNT_SPAN; o++) {
    if (bytesAt(img, o, [0xf8, 0x66, 0x0e, 0xa5, n, n, n, 0x22, 0x10, 0xf0, 0x62, 0xa0, 0x32, 0xc8, 0x08, 0xf0, 0x66, 0xa5, 0x3c, 0xc9, 0x24, 0x58, n, 0xf8, 0xec, 0x01, 0xc9, 0x12, 0x5c, n, 0x2c, 0x00, 0x20, 0x74, 0x44, 0x64])
      && bytesAt(img, o + 55, [0x5c, n, 0x2c, 0x00, 0x20, 0x74, 0x44, 0x64])) counts.push(o);
  }
  if (counts.length !== 1) throw new Error(`${rule}: ${counts.length} counts of a frame, halved at 50 and 60, in the movie file's frame at ${D(file)}, want one`);
  const out = img[counts[0] + 5], lim = img[counts[0] + 4];
  if (!((out === 0xc9 && lim === 0 && to === 0) || (out === 0xc2 && lim > to))) throw new Error(`${rule}: the raw count's test of the recorded rate at ${D(counts[0])} keeps out one up to ${to}`);
  return { begin: 0x50000000 + begin, update: 0x50000000 + update, end: 0x50000000 + end, raw, to };
}
// The movie recorder's file as S-MOVFILE makes it (fact 'movie_file'; docs/hle-gaps/4.3.md 4.3.81), read at the E143
// places on the three bodies of recFile (E143, E146, E147). D on E143; each site is E143's instructions with the values
// read left open:
// - open (0x5052ef51), the first file's opening of the AVM recorder's path callback 0x5052daec: for file index (its
//   byte) it fills the block at block + 64 * index (+0 op 1, +2 the drive's byte, +4 the folder's name, +16 and +20 the
//   camera's clock), has the file module's DCF number open the fnode (code 58) and answers the path in a0's buffer,
//   "%c:\\DCIM\\%s\\%s" with the extension MOV; 0 is its good answer
// - drive (0x5052d06f): the recorder's start clears three bytes, index the first, and stores its request's +3 in drive
// - least (0x5052d47a), the stop's completion: the frames recorded (0x50528221) below a number by the movie's rate code
//   (23, 24, 25, 30, 50, 60) and its record rate: [code, the least frames, the least where the record rate is 100, 120,
//   200 or 240 (the two of them the code has: 100 and 200 at 25 and 50, else 120 and 240; none at 24)]. Below it the
//   completion removes the file (remove, 0x5052d634) and cancels the fnode (op 8, code 56); else, for each file, it
//   opens the file again to read, fills the fnode's cluster and size from it (fill, 0x50876993), stores op 2 in the
//   block and kind in the fnode's +88, and registers it (code 51)
// - settings (0x504648aa; the slot's, stored at +40, 0x50464ad3): the property ids the movie module collects a
//   recording's settings by: the movie mode, the mode's picture size, and the slot movies are recorded to
// - tc (0x5044f290, 0x5044d6ad): the time code's store, whole seconds and at +4 the frame's byte, as it is copied, and
//   the pointer to the drop frame setting's byte
// Throws where a site is not placed or not its form
// (E143: the ladder to the completion's register, 0x5052d47a..0x5052d5f7; the settings to the slot's, 0x229 bytes)
const MOVIE_FEW_AT = 0x1BA, MOVIE_DONE_SPAN = 0x1C0, MOVIE_SET_SPAN = 0x2C0;
export function movieFile(img, at) {
  const rule = 'movieFile', n = null, D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const site = (e143, what, form) => {
    const p = at(e143);
    if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`);
    if (!bytesAt(img, p - 0x50000000, form)) throw new Error(`${rule}: ${what} at ${h8(p)} is not E143's form`);
    return p - 0x50000000;
  };
  const open = site(MOVIE_FILE_E143.open, 'the file\'s opening', [0x43, 0x14, 0xfc, 0xa8, n, n, n, n, 0xfc, 0xde, n, n, n, n, 0xf8, 0xc0, 0x06, 0x98, 0xf1, 0x60, 0x80, 0x01, 0xf0, 0x70,
    0xfc, 0xa8, n, n, n, n, 0x3f, 0xf8, 0x70, 0x02]);
  const index = u32(img, open + 4), block = u32(img, open + 10), drive = u32(img, open + 26);
  const start = site(MOVIE_DRIVE_E143, 'the recorder\'s start', [0xfc, 0x82, n, n, n, n, 0xfc, 0x82, n, n, n, n, 0xf8, 0x42, 0x03, 0x9b, 0xfc, 0x82, n, n, n, n]);
  if (u32(img, start + 2) !== index || u32(img, start + 18) !== drive) throw new Error(`${rule}: the recorder's start at ${D(start)} stores ${h8(u32(img, start + 2))} and ${h8(u32(img, start + 18))}, the opening reads ${h8(index)} and ${h8(drive)}`);
  // the ladder: at each code its record rates' two tests and the two numbers
  const pair = (a, least, b, few) => [0xf8, 0x04, 0x04, 0xfa, 0xc9, a, 0x00, 0xc8, 0x08, 0x8a, least, 0xa5, b, 0xc9, n, 0x8a, few];
  const l = site(MOVIE_LEAST_E143, 'the stop\'s least frames', [0xf8, 0x00, 0x08, 0xa0, 23, 0xc8, 0x1c, 0xfa, 0xc8, 0x5e, 0x09, 0xc8, 0x16, 0x8a, n, 0xa0, 24, 0xc8, 0x69, 0xa0, 25, 0xc8, 0x1d,
    0xa0, 30, 0xc8, 0x2a, 0xa0, 50, 0xc8, 0x39, 0xca, 0x4a, 0xf8, 0x04, 0x04, 0xfa, 0xc9, 240, 0x00, 0xc8, 0x17, 0x8a, n, 0xa5, 120, 0xc9, 0x4c, 0xca, 0x0f,
    0xf8, 0x04, 0x04, 0xfa, 0xc9, 200, 0x00, 0xc8, 0x06, 0xa5, 100, 0xc9, 0x3d, 0x8a, n, 0xca, 0x39, ...pair(240, n, 120, n), 0xca, 0x26, ...pair(200, n, 100, n), 0xca, 0x13, ...pair(240, n, 120, n)]);
  const least = [[23, img[l + 43], img[l + 64]], [24, img[l + 14], img[l + 14]], [25, img[l + 14], img[l + 64]], [30, img[l + 77], img[l + 83]], [50, img[l + 96], img[l + 102]], [60, img[l + 115], img[l + 121]]];
  const fill = site(MOVIE_FILE_E143.fill, 'the fnode\'s fill', [0x92, 0x97, 0x3c, 0x20, 0x08, 0x43, 0x04, 0x9c, 0x3d, 0x21, 0x0c, 0x4b, 0x14, 0x3e]);
  // the completion's register: the block's op 2, the fnode (the block's +24) its kind at +88; code 51
  const done = [0xf8, 0xc2, 0x06, 0xf1, 0xe8, 0xfc, 0xd0, n, n, n, n, 0x80, 0x02, 0xf0, 0x70, 0xf8, 0x24, 0x18, 0x80, n, 0xf8, 0x51, 0x58, 0xfc, 0xac, n, n, n, n, 0x85, 51], regs = [];
  let fills = 0;
  for (let o = l; o < l + MOVIE_DONE_SPAN; o++) {
    if (bytesAt(img, o, done) && u32(img, o + 7) === block) regs.push(img[o + 19]);
    if (callAt(img, o)?.to === fill) fills++;
  }
  if (regs.length !== 1 || fills !== 1) throw new Error(`${rule}: the stop's completion after ${D(l)} registers ${regs.length} files and fills ${fills} fnodes, want one of each`);
  // below the least: `mov imm32,a0; call` the remove, op 8 in the block and the fnode's kind
  const r = l + MOVIE_FEW_AT;
  if (!bytesAt(img, r, [0xfc, 0xdc, n, n, n, n, 0xdd, n, n, n, n, n, n, 0x82, 0x80, 0x08, 0xfc, 0x83, n, n, n, n, 0xfc, 0xa0, n, n, n, n, 0x80, regs[0], 0xf8, 0x50, 0x58]) || u32(img, r + 18) !== block) {
    throw new Error(`${rule}: the stop's removal at ${D(r)} is not E143's form`);
  }
  const remove = 0x50000000 + callAt(img, r + 6).to;
  const set = site(MOVIE_SETTINGS_E143, 'the movie\'s settings', [0x43, 0x08, 0x47, 0x04, 0xfc, 0xcc, n, n, 0x00, 0x00, 0x90, 0x00, 0x04, 0xdd, n, n, n, n, 0xc0, 0x0c, 0xf8, 0x92, 0x10, 0xf8, 0xba, 0x10,
    0xfc, 0xcc, n, n, 0x00, 0x00, 0x89, 0x90, 0x00, 0xdd, n, n, n, n, 0xc0, 0x0c, 0x5c, 0x04]);
  const asks = [0x2c, n, n, 0x90, 0x00, 0xdd, n, n, n, n, 0xc0, 0x0c, 0x5c, 0x04, 0x04, 0xf8, 0x50, 0x28], slots = [];
  for (let o = set; o < set + MOVIE_SET_SPAN; o++) if (bytesAt(img, o, asks)) slots.push(u16(o + 1));
  if (slots.length !== 1) throw new Error(`${rule}: the movie's settings at ${D(set)} store ${slots.length} answers at +40, want one`);
  const tc = site(MOVIE_TC_E143, 'the time code\'s copy', [0xfc, 0xa4, n, n, n, n, 0xf8, 0x12, 0x10, 0xfc, 0xa8, n, n, n, n]), store = u32(img, tc + 2);
  if (u32(img, tc + 11) !== store + 4) throw new Error(`${rule}: the time code's copy at ${D(tc)} reads ${h8(store)} and ${h8(u32(img, tc + 11))}`);
  const drop = u32(img, site(MOVIE_DROP_E143, 'the drop frame setting\'s getter', [0xfc, 0xa0, n, n, n, n, 0xf0, 0x40, 0xde, 0x00, 0x00]) + 2);
  return { open: 0x50000000 + open, index, drive, block, fill: 0x50000000 + fill, remove, kind: regs[0], least, tc: { store, drop }, settings: { mode: u16(set + 6), size: u16(set + 28), slot: slots[0] } };
}

// TAKE_FOCUS's AF result as S-AFRESULT publishes it (fact 'af_result', src/lab/camapp.mjs; docs/hle-gaps/4.1.md 4.1.18,
// 4.1.21), read at the E143 places where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; each site
// is E143's instructions with the values read left open (X: E146 and E147 hold both forms):
// - ok / ng: the AF library's result callback (AF_RESULT_CB_E143) publishes `mov CODE,d0; clr d1; call P` at
//   AF_RESULT_OK_E143 and AF_RESULT_NG_E143 (`call` d32 or d16), both to the place of E143's system publish
//   (AF_PUBLISH_E143), both within AF_RESULT_SPAN bytes after the callback's entry
// - the callback then calls TAKE_FOCUS's result callback (the place of AF_TAKE_CB_E143) within AF_RESULT_SPAN bytes
//   after the not-in-focus publish (`call` d16 or d32), as E143's does at 0x509aded9
// Throws where a form is missing or a call goes elsewhere
const AF_RESULT_SPAN = 0x600;
const AF_PUBLISH_FORM = [0xfc, 0xcc, null, null, null, null, 0x04];
export function afResult(img, at) {
  const rule = 'afResult', D = (o) => h8(0x50000000 + o);
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const cb = place(AF_RESULT_CB_E143, 'the AF library\'s result callback'), publish = place(AF_PUBLISH_E143, 'the system\'s publish');
  const take = place(AF_TAKE_CB_E143, 'TAKE_FOCUS\'s result callback');
  const site = (e143, what) => {
    const o = place(e143, what);
    if (!bytesAt(img, o, AF_PUBLISH_FORM)) throw new Error(`${rule}: ${what} at ${D(o)} is not E143's \`mov CODE,d0; clr d1\``);
    const c = callAt(img, o + 7);
    if (!c || c.to !== publish) throw new Error(`${rule}: ${what}'s call at ${D(o + 7)} is not to the system's publish ${D(publish)}`);
    if (o < cb || o >= cb + AF_RESULT_SPAN) throw new Error(`${rule}: ${what} at ${D(o)} is not in the result callback ${D(cb)}'s first 0x${AF_RESULT_SPAN.toString(16)} bytes`);
    return { o, code: u32(img, o + 2) };
  };
  const ok = site(AF_RESULT_OK_E143, 'the in-focus publish'), ng = site(AF_RESULT_NG_E143, 'the not-in-focus publish');
  if (ok.code === ng.code) throw new Error(`${rule}: the in-focus and the not-in-focus publishes both load ${h8(ok.code)}`);
  let hand = null;
  for (let o = ng.o + 7; o < ng.o + AF_RESULT_SPAN && hand === null; o++) { const c = callAt(img, o); if (c && c.to === take && (img[o] === 0xcd || img[o] === 0xdd)) hand = o; }
  if (hand === null) throw new Error(`${rule}: no call of TAKE_FOCUS's result callback ${D(take)} in the 0x${AF_RESULT_SPAN.toString(16)} bytes after the not-in-focus publish ${D(ng.o)}`);
  return { ok: ok.code, ng: ng.code };
}

// The wireless manager's request path as S-WIFIMNGR answers it (fact 'wifi_manager', src/lab/camapp.mjs;
// docs/hle-gaps/4.10.md 4.10.7): {wait, ready, queue, free, ble_off}. D on E143, each form once on E143 to E148 (X);
// undefined on a body without the wait (E118 to E142; E133 to E142 have a wifi_mngr_start without it), throws where
// the wait is there and another form is not:
// - wait: wifi_mngr_start (0x50a6bf00) sleeps `mov 100,d0; call OlyTaSS` (0x50a6bf22) and asks the manager-ready getter
//   (0x50a6c216) again while it answers 0: `call G; extbu d0; cmp 0,d0; beq WAIT`
// - ready: the byte the getter reads, `movbu (READY),d0; retf`. WIFI_MNGR's start alone sets it (0x517eb20d, the
//   setter 0x50a6c20d)
// - queue: the halfword with WIFI_MNGR_API_EXEC's id in the manager API's post (0x50a6be7d, the WIFI_POST_SPAN bytes
//   before the wait): `movhu (QUEUE),d0; mov sp,a0; exth d0; add 8,a0; call OlyQeWr`, then `mov d0,d3; mov a2,a0; call
//   FREE`
// - free: that FREE, the kernel memory's release, which the manager calls on a start's parameter block too (0x517eb2b8)
// - ble_off: the word with the application's callback for a Bluetooth that is off, `mov (BLE_OFF),a0; cmp 0,a0; beq;
//   mov S,a0` before each use of the text S of BLE_HDLR's handler_received (0x518f54ad and three more), all of one word
const WIFI_POST_SPAN = 0x200, WIFI_BLE_OFF_TEXT = '[BLE_HDLR] ble_disable_notify';
export function wifiManager(img) {
  const rule = 'wifiManager', D = (o) => h8(0x50000000 + o), waits = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (img[o + 1] !== 100) continue;
    const sleep = callAt(img, o + 2), get = sleep && callAt(img, o + 2 + sleep.len), q = get && o + 2 + sleep.len + get.len;
    if (!get || !bytesAt(img, q, [0x14, 0xa0, 0x00, 0xc8]) || q + 3 + (img[q + 4] << 24 >> 24) !== o) continue;
    if (bytesAt(img, get.to, [0xfc, 0xa8, null, null, null, null, 0xde])) waits.push({ o, ready: u32(img, get.to + 2) });
  }
  if (!waits.length) return undefined;
  if (waits.length > 1) throw new Error(`${rule}: ${waits.length} waits for a ready byte (${waits.map((w) => D(w.o)).join(', ')})`);
  const [{ o: wait, ready }] = waits, posts = [], words = new Set();
  for (let o = Math.max(0, wait - WIFI_POST_SPAN); o < wait; o++) {
    if (!bytesAt(img, o, [0xfc, 0xac, null, null, null, null, 0x3c, 0x18, 0x20, 0x08])) continue;
    const send = callAt(img, o + 10), p = send && o + 10 + send.len, free = send && bytesAt(img, p, [0x83, 0x98]) ? callAt(img, p + 2) : null;
    if (free) posts.push({ queue: u32(img, o + 2), free: 0x50000000 + free.to });
  }
  if (posts.length !== 1) throw new Error(`${rule}: ${posts.length} posts to the manager's queue before the wait ${D(wait)}`);
  const base = imageBase(img).base;
  for (const s of findString(img, WIFI_BLE_OFF_TEXT, { nul: true })) for (const p of loadsOf(img, base + s)) {
    if (!bytesAt(img, p - 10, [0xfc, 0xa0, null, null, null, null, 0xb0, 0x00, 0xc8, null])) throw new Error(`${rule}: the text's use at ${D(p)} does not follow a callback's test`);
    words.add(u32(img, p - 8));
  }
  if (words.size !== 1) throw new Error(`${rule}: the callback for a Bluetooth that is off in ${words.size} words (${[...words].map(h8).join(', ')})`);
  return { wait: 0x50000000 + wait, ready, ...posts[0], ble_off: [...words][0] };
}

// Whether S1 runs an AF as HALF_AF asks it (fact 'half_af', src/lab/camapp.mjs; docs/hle-gaps/4.1.md 4.1.24), read at
// the E143 places where recFile reads REC_FILE (E143, E146, E147). D on E143; the sites are E143's instructions with
// the ids read left open (X: E146 and E147 hold both forms, E147 with other setting ids):
// - the sequence parts' focus-mode test (HALF_AF_TEST_E143, 0x60 bytes): `mov PROP,d0` (imm8) and a call of the
//   property getter's place; the switch on 0 and 2; a call, a call of the star-mode test's place and its test; then
//   `mov SAF,d0`, `mov STAR,d0` and `mov CAF,d0` (imm16), each followed by a call of the setting getter, and E143's
//   compares (SAF with 1, STAR with 0, CAF with 1)
// - the star-mode test (HALF_AF_STAR_E143): `mov STORE,d0` (imm8), a call of the setting getter, `cmp A,d0; beq;
//   cmp B,d0; bne`: star = [A, B]
// The setting getter is the one function all four setting reads call, not the property getter (E143 0x503c4ba8; the
// port does not place it, D: E146 0x503c53db, E147 0x503cf37d). Throws where a form is missing or a call goes
// elsewhere
const HALF_AF_FORM = [
  0x80, null, ...Array(7).fill(null),                                   // +0 mov PROP,d0; +2 call the property getter
  0xa0, 0x00, 0xc8, 0x08, 0xa0, 0x02, 0xc8, 0x39, 0xca, 0x4b,           // +9 the switch on 0 and 2
  ...Array(14).fill(null),                                              // +19 a call; +26 call the star-mode test
  0xa0, 0x00, 0xc9, 0x14,                                               // +33
  0x2c, null, null, ...Array(7).fill(null), 0x81, 0x00, 0xa5, 0x01, 0xc9, 0x2a, 0xca, 0x23,   // +37 SAF, +40 its read
  0x2c, null, null, ...Array(7).fill(null), 0x81, 0x00, 0xa1, 0xc9, 0x19, 0xca, 0x12,         // +55 STAR, +58 its read
  0x2c, null, null, ...Array(7).fill(null), 0x81, 0x00, 0xa5, 0x01, 0xc9, 0x07,               // +72 CAF, +75 its read
  0x80, 0x01, 0xca, 0x03, 0x00, 0xdf, 0x00, 0x04,
];
const HALF_AF_STAR_FORM = [0x80, null, ...Array(7).fill(null), 0xa0, null, 0xc8, 0x06, 0xa0, null, 0xc9];
export function halfAf(img, at) {
  const rule = 'halfAf', D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const test = place(HALF_AF_TEST_E143, 'the sequence parts\' focus-mode test'), star = place(HALF_AF_STAR_E143, 'its star-mode test');
  const propGet = place(HALF_AF_PROP_GET_E143, 'the property getter'), setGet = callAt(img, test + 40)?.to;
  if (setGet === undefined || setGet === propGet) throw new Error(`${rule}: the S-AF setting read at ${D(test + 40)} is no call of a setting getter`);
  if (!bytesAt(img, test, HALF_AF_FORM)) throw new Error(`${rule}: the focus-mode test at ${D(test)} is not E143's form`);
  if (!bytesAt(img, star, HALF_AF_STAR_FORM)) throw new Error(`${rule}: the star-mode test at ${D(star)} is not E143's form`);
  const calls = [[test + 2, propGet, 'the property getter'], [test + 26, star, 'the star-mode test'], [test + 40, setGet, 'the setting getter'],
    [test + 58, setGet, 'the setting getter'], [test + 75, setGet, 'the setting getter'], [star + 2, setGet, 'the setting getter']];
  for (const [o, to, what] of calls) {
    const c = callAt(img, o);
    if (!c || c.len !== 7 || c.to !== to) throw new Error(`${rule}: the call at ${D(o)} is not to ${what} ${D(to)}`);
  }
  if (callAt(img, test + 19)?.len !== 7) throw new Error(`${rule}: no call at ${D(test + 19)} before the star-mode test's`);
  return { prop: img[test + 1], store: img[star + 1], star: [img[star + 10], img[star + 14]], saf: u16(test + 38), caf: u16(test + 73), star_start: u16(test + 56) };
}

// REC_IMAGE's take-free event for the application's still record request as S-TAKEFREE publishes it (fact 'take_free',
// src/lab/camapp.mjs; docs/hle-gaps/4.1.md 4.1.19, 4.1.21), read at the E143 places where recFile reads REC_FILE (E143,
// E146, E147). D on E143 unless tagged; the sites are E143's instructions with the offsets read left open (X: E146 and
// E147 hold every form; their packets differ, the parameter block's offsets do not):
// - REC_IMAGE's publish (TAKE_FREE_POST_E143): `mov d2,a0; movhu (a0),d0; add HT,a3; mov (a3),a0` (HT the packet's
//   HandleTarget), then within TAKE_FREE_SPAN bytes `mov (a3),d1; mov EVENT,d0; mov 0,a0; call` to the place of the
//   module event post (MODULE_EVENT_POST_E143); the gate before it, the last `movhu (FLAG,a3),d0; cmp 0,d0` within
//   TAKE_FREE_SPAN bytes, gives the packet's flag offset FLAG (E143 +220, E146 and E147 +196)
// - REC_MAIN's still handler (TAKE_FREE_HANDLE_E143): `mov HT,a3; add a2,a3; mov (SRC,a2),d0; mov d0,(a3)`, the same
//   HT, SRC the packet's word it takes HandleTarget from
// - REC_MAIN's receive (TAKE_FREE_COPY_E143): the copy loop of 15 words from the parameter block's +B to the packet's
//   +DST (`add B,a1` or `mov B,a1; add a2,a1`, then `mov DST,a0; add a3,a0; setlb; exthu d0; asl2 d0; mov (d0,a1),d1;
//   inc d2; mov d1,(d0,a0)`), SRC within its 15 words: handle_at = B + SRC - DST; and after it, within TAKE_FREE_COPY_SPAN
//   bytes, the one store `movhu d0,(FLAG,a3)` of the gate's FLAG, whose `movhu (OFF,aN),d0` at most 6 bytes before
//   gives flag_at = OFF
// command (16) stays E143's: the application's API sender asks it (X on each body in play). Throws where a form is
// missing, found twice or the offsets disagree
const TAKE_FREE_SPAN = 0x60, TAKE_FREE_COPY_SPAN = 0x200, TAKE_FREE_WORDS = 15;
const FREE_POST_FORM = [0xf1, 0xe8, 0xf0, 0x60, 0x23, null, 0xf0, 0x03];
const FREE_COPY_TAIL = [0x90, null, 0xf1, 0x7c, 0xdb, 0x1c, 0x54, 0xf3, 0x11, 0x48, 0xf3, 0x50];
export function takeFree(img, at) {
  const rule = 'takeFree', D = (o) => h8(0x50000000 + o);
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const post = place(TAKE_FREE_POST_E143, 'REC_IMAGE\'s take-free publish'), events = place(MODULE_EVENT_POST_E143, 'the module event post');
  if (!bytesAt(img, post, FREE_POST_FORM)) throw new Error(`${rule}: REC_IMAGE's take-free publish at ${D(post)} is not E143's form`);
  const ht = img[post + 5], calls = [];
  for (let o = post + 8; o < post + TAKE_FREE_SPAN; o++) {
    if (bytesAt(img, o, [0x77, 0xfc, 0xcc, null, null, null, null, 0x90, 0x00]) && callAt(img, o + 9)?.to === events) calls.push(u32(img, o + 3));
  }
  if (calls.length !== 1) throw new Error(`${rule}: ${calls.length} publishes of HandleTarget through the module event post in the 0x${TAKE_FREE_SPAN.toString(16)} bytes after ${D(post)}, want one`);
  let flagPk = null;
  for (let o = post - TAKE_FREE_SPAN; o < post; o++) if (bytesAt(img, o, [0xfa, 0x63, null, null, 0xa0, 0x00])) flagPk = img[o + 2] | img[o + 3] << 8;
  if (flagPk === null) throw new Error(`${rule}: no \`movhu (FLAG,a3),d0; cmp 0,d0\` in the 0x${TAKE_FREE_SPAN.toString(16)} bytes before the publish ${D(post)}`);
  const hd = place(TAKE_FREE_HANDLE_E143, 'REC_MAIN\'s still handler');
  if (!bytesAt(img, hd - 4, [0x9f, ht, 0xf1, 0x7b, 0xf8, 0x02, null, 0x63])) throw new Error(`${rule}: REC_MAIN's still handler at ${D(hd)} does not set HandleTarget +${ht} from a packet word`);
  const src = img[hd + 2];
  const cp = place(TAKE_FREE_COPY_E143, 'REC_MAIN\'s parameter copy'), loop = cp - 10;
  if (!bytesAt(img, loop, FREE_COPY_TAIL)) throw new Error(`${rule}: REC_MAIN's parameter copy at ${D(cp)} is not E143's loop`);
  const dst = img[loop + 1];
  const b = img[loop - 2] === 0x21 ? img[loop - 1] : bytesAt(img, loop - 4, [0x95, null, 0xf1, 0x79]) ? img[loop - 3] : null;
  if (b === null) throw new Error(`${rule}: REC_MAIN's parameter copy ${D(loop)} has no source offset (\`add B,a1\` or \`mov B,a1; add a2,a1\`) before it`);
  if (src < dst || src >= dst + 4 * TAKE_FREE_WORDS || (src - dst) % 4) throw new Error(`${rule}: HandleTarget's source +${src} is not one of the copy's words +${dst}..`);
  const stores = [];
  for (let o = cp; o < cp + TAKE_FREE_COPY_SPAN; o++) {
    if (!bytesAt(img, o, [0xfa, 0x73, flagPk & 0xff, flagPk >> 8])) continue;
    const r = [6, 5, 4, 3].map((k) => o - k).filter((k) => img[k] === 0xf8 && (img[k + 1] & 0xfc) === 0x60);
    stores.push(r.length ? img[r.at(-1) + 2] : null);
  }
  if (stores.length !== 1 || stores[0] === null) throw new Error(`${rule}: ${stores.length} stores of the packet's +${flagPk} after REC_MAIN's parameter copy ${D(cp)}${stores.length === 1 ? ' with no parameter load before it' : ''}, want one`);
  return { command: TAKE_FREE_E143.command, handle_at: b + src - dst, flag_at: stores[0], event: calls[0] };
}

// REC_MAIN's receive as S-RECREQ runs it for an HDR merge's request (fact 'rec_request', src/lab/rec.mjs
// request_packet; docs/hle-gaps/4.3.md 4.3.79): the function that holds the parameter copy takeFree reads
// (TAKE_FREE_COPY_E143), called with a0 the packet and d0 the wait. D on E143, E146 and E147: it opens with the receive
// of the 16-byte message {reply queue, token, command, parameter block} from REC_EXEC_MAIN's queue to its stack, `mov
// d0,(4,sp); mov N,d0; mov d0,(8,sp); movhu (QUEUE),d0; mov a0,a3; mov sp,a0; mov a0,d2; add 48,d2; exth d0; mov d2,a0;
// mov 16,d1; mov NAME,a1; call RECEIVE`, then `cmp 0,d0; beq` (E143 0x50539b9c..0x50539bc3, E146 0x50517142, E147
// 0x5052622a). Returns {build: the function, receive: RECEIVE, back: the call's return}; throws where the copy lies in
// no one function or the opening is another
const REC_REQUEST_SPAN = 0x200, REC_REQUEST_CALL = 30;
const REC_REQUEST_FORM = [0x42, 0x04, 0x2c, null, null, 0x42, 0x08, 0xfc, 0xac, null, null, null, null, 0x93, 0x3c, 0xf1, 0xd2, 0x2a, 0x30, 0x18,
  0xf1, 0xe8, 0x85, 0x10, 0xfc, 0xdd, null, null, null, null];
export function recRequest(img, at) {
  const rule = 'recRequest', D = (o) => h8(0x50000000 + o), p = at(TAKE_FREE_COPY_E143);
  if (p === null) throw new Error(`${rule}: REC_MAIN's parameter copy (E143 ${h8(TAKE_FREE_COPY_E143)}) is not placed`);
  const copy = p - 0x50000000, e = entryOf(img, copy, REC_REQUEST_SPAN);
  if (e === undefined) throw new Error(`${rule}: no called function runs to REC_MAIN's parameter copy ${D(copy)}`);
  const c = callAt(img, e + REC_REQUEST_CALL), back = e + REC_REQUEST_CALL + (c?.len ?? 0);
  if (!bytesAt(img, e, REC_REQUEST_FORM) || !c || !bytesAt(img, back, [0xa0, 0x00, 0xc8])) throw new Error(`${rule}: REC_MAIN's function at ${D(e)} does not open with E143's receive`);
  return { build: 0x50000000 + e, receive: 0x50000000 + c.to, back: 0x50000000 + back };
}

// TAKE's exposure for a still's record as S-EXIFPRM gives it (fact 'take_exposure', src/lab/rec.mjs; docs/hle-gaps/4.3.md
// 4.3.13), read where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; the single still's TAKE_MAIN
// states in order are StlRdy1, StlRdy2 and StlTake (the state table as takeRequests reads it, by name):
// - record {size, fill, flags, reads}: StlRdy1's entry takes an exposure record from TAKE's ring and fills it, `call G;
//   mov (P),a1; [mov F,d0;] mov a0,(60,a1); mov (P),a1; mov (60,a1),a0; call FILL` (0x503b12d5..0x503b12f4; P the word
//   that holds the take-picture request's packet, whose +60 keeps the record): size the ring's slot, G's `udfu01
//   N,d0` (96, 0x503baec2); fill FILL (0x503bf619) and flags F, the still's (0x40000000), or null where the call
//   passes none (E146, E147: their fill takes the record alone, X); reads, FILL's reads of the settings store into the
//   record, [id, offset] of each `mov ID,d0; mov 0,a0; clr d1; call S; movhu d0,(OFF,a2)` in its first
//   TAKE_EXP_FILL_SPAN bytes, which must hold the shutter's and the aperture's (41002 at +6, 41018 at +10)
// - range {fn, low, high}: StlRdy2's shot-record fill (0x503bba51) copies TAKE_EXPOSE's shutter range into the
//   record, `mov (4,sp),a0; mov (4,sp),a1; add LOW,a0; add HIGH,a1; call R` (0x503bbf75: 38166, 38168, R 0x50599812,
//   two halfword copies `movhu (W),d0; movhu d0,(a0); movhu (W2),d0; movhu d0,(a1); retf`), in the TAKE_RANGE_SPAN
//   bytes after its bracket's settings read (TAKE_FILL_E143, recImage's take); the EXIF set clamps Tv to it
//   (0x505735d4 from 0x50573517, I for the names)
// - copy [[from, to]]: StlTake's takepic copies the record into the shot's record (TAKE_COPY_E143, 0x503bcdac):
//   `movhu (6,a3),d0; mov TV,a0; add d2,a0; mov a0,(16,sp); movhu d0,(a0); movhu (8,a3),d0; mov d2,a0; movhu
//   d0,(B,a0); movhu (10,a3),d0; clr d1; movhu d0,(AV,a0)` (+6 to 38164, +8 to 38172, +10 to 38178), then `mov
//   (12,sp),d0; add N,a3` and `mov a3,(8,sp); mov a3,a0; movhu (a0),d3; movhu (D1,a0),d0; mov d0,a3; movhu (D2,a0),d0;
//   mov d2,a0; movhu d0,(28,sp); movhu d3,(X,a0); mov a3,d0; movhu d0,(Y,a0); movhu (28,sp),d0; movhu d0,(Z,a0)`
//   (0x503bce15: N 56, +56 to 38170, +60 to 38180, +58 to 38176)
// The offsets read are the instructions' displacements (none is assumed). Throws where a form is missing or found twice
const TAKE_EXP_SPAN = 0x600, TAKE_EXP_FILL_SPAN = 0x140, TAKE_RANGE_SPAN = 0x400, TAKE_COPY_SPAN = 0x80, TAKE_RING_SPAN = 0x20;
const TAKE_EXP_STATE = 'StlRdy1', TAKE_EXP_TV = 41002, TAKE_EXP_AV = 41018;
const EXP_COPY_FORM = [0xf8, 0x63, null, 0x24, null, null, 0xf1, 0x68, 0x43, 0x10, 0xf0, 0x70, 0xf8, 0x63, null, 0xf1, 0xe8, 0xfc, 0x70,
  null, null, null, null, 0xf8, 0x63, null, 0x04, 0xfc, 0x70, null, null, null, null];
const EXP_COPY_TAIL = [0x4f, 0x08, 0x9c, 0xf0, 0x6c, 0xf8, 0x60, null, 0xf1, 0xe3, 0xf8, 0x60, null, 0xf1, 0xe8, 0xf8, 0x93, 0x1c,
  0xfc, 0x7c, null, null, null, null, 0xf1, 0xdc, 0xfc, 0x70, null, null, null, null, 0xf8, 0xbc, 0x1c, 0xfc, 0x70, null, null, null, null];
const EXP_RANGE_FORM = [0x5c, 0x04, 0x5d, 0x04, 0xfc, 0xd0, null, null, null, null, 0xfc, 0xd1, null, null, null, null, 0xdd];
const EXP_RANGE_COPY = [0xfc, 0xac, null, null, null, null, 0xf0, 0x70, 0xfc, 0xac, null, null, null, null, 0xf0, 0x71, 0xde, 0x00, 0x00];
export function takeExposure(img, at) {
  const rule = 'takeExposure', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), u16 = (o) => img[o] | img[o + 1] << 8;
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  // StlRdy1's entry, from TAKE_MAIN's state table
  const main = place(TAKE_MAIN_E143, 'TAKE_MAIN\'s loop');
  if (!bytesAt(img, main, MAIN_FORM)) throw new Error(`${rule}: TAKE_MAIN's loop at ${D(main)} is not E143's form`);
  const table = u32(img, main + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const n = [...Array(TAKE_STATES).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === TAKE_EXP_STATE);
  if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${TAKE_EXP_STATE} in TAKE_MAIN's table ${h8(table + base)}, want one`);
  const entry = u32(img, table + TAKE_STATE_BYTES * n[0] + 8) - base;
  // its record: the ring's getter, the packet word's keep of the record at +60 and the fill's call, with or without
  // the flags' `mov imm32,d0`
  const sites = [];
  for (let o = img.indexOf(0xdd, entry); o >= 0 && o < entry + TAKE_EXP_SPAN; o = img.indexOf(0xdd, o + 1)) {
    if (!bytesAt(img, o + 7, [0xfc, 0xa1])) continue;
    const P = u32(img, o + 9), flagged = bytesAt(img, o + 13, [0xfc, 0xcc]), k = o + 13 + (flagged ? 6 : 0);
    if (bytesAt(img, k, [0xf8, 0x31, 0x3c, 0xfc, 0xa1, ...le32(P), 0xf8, 0x21, 0x3c, 0xdd])) sites.push({ o, getter: callAt(img, o).to, flags: flagged ? u32(img, o + 15) : null, fill: callAt(img, k + 12).to });
  }
  if (sites.length !== 1) throw new Error(`${rule}: ${sites.length} exposure-record fills in ${TAKE_EXP_STATE}'s entry ${D(entry)}, want one`);
  const [{ getter, flags, fill }] = sites;
  const ring = oneAt(img, [0xf9, 0x14], rule, 'slot strides in the ring\'s getter', getter, getter + TAKE_RING_SPAN);
  if (ring === null) throw new Error(`${rule}: the exposure ring's getter ${D(getter)} has no slot stride`);
  const reads = [];
  for (let o = img.indexOf(0xfc, fill); o >= 0 && o < fill + TAKE_EXP_FILL_SPAN; o = img.indexOf(0xfc, o + 1)) {
    if (img[o + 1] === 0xcc && bytesAt(img, o + 6, [0x90, 0x00, 0x04, 0xdd]) && bytesAt(img, o + 16, [0xf8, 0x72])) reads.push([u32(img, o + 2), img[o + 18]]);
  }
  for (const [id, what] of [[TAKE_EXP_TV, 'shutter'], [TAKE_EXP_AV, 'aperture']]) {
    if (reads.filter(([r]) => r === id).length !== 1) throw new Error(`${rule}: the exposure record's fill ${D(fill)} reads the ${what}'s setting ${id} ${reads.filter(([r]) => r === id).length} times, want once`);
  }
  // the shot-record fill's copy of TAKE_EXPOSE's shutter range
  const fillAt = place(TAKE_FILL_E143, 'the shot-record fill\'s bracket read');
  const rg = oneAt(img, EXP_RANGE_FORM, rule, 'shutter range copies', fillAt, fillAt + TAKE_RANGE_SPAN);
  if (rg === null) throw new Error(`${rule}: no shutter range copy in the ${TAKE_RANGE_SPAN} bytes after the shot-record fill's ${D(fillAt)}`);
  const rangeFn = callAt(img, rg + 16).to;
  if (!bytesAt(img, rangeFn, EXP_RANGE_COPY)) throw new Error(`${rule}: the shutter range's copy ${D(rangeFn)} is not two halfword copies`);
  // takepic's copy
  const cp = place(TAKE_COPY_E143, 'takepic\'s copy');
  if (!bytesAt(img, cp, EXP_COPY_FORM)) throw new Error(`${rule}: takepic's copy at ${D(cp)} is not E143's form`);
  const add = oneAt(img, [0x58, 0x0c, 0x23], rule, 'record steps after takepic\'s copy', cp + EXP_COPY_FORM.length, cp + EXP_COPY_FORM.length + TAKE_RING_SPAN);
  const tail = oneAt(img, EXP_COPY_TAIL, rule, 'second copies in takepic', cp, cp + TAKE_COPY_SPAN + EXP_COPY_TAIL.length);
  if (add === null || tail === null) throw new Error(`${rule}: takepic's copy at ${D(cp)} has no ${add === null ? 'record step' : 'second copy'}`);
  const N = img[add + 3];
  return {
    record: { size: img[ring + 2], fill: 0x50000000 + fill, flags, reads },
    range: { fn: 0x50000000 + rangeFn, low: u32(img, rg + 6), high: u32(img, rg + 12) },
    copy: [[img[cp + 2], u16(cp + 4)], [img[cp + 14], u32(img, cp + 19)], [img[cp + 25], u32(img, cp + 29)],
      [N, u32(img, tail + 20)], [N + img[tail + 7], u32(img, tail + 28)], [N + img[tail + 12], u32(img, tail + 37)]],
  };
}

// TAKE's shot for a still as H-SHOTALLOC allocates it (fact 'take_shot', src/lab/rec.mjs; docs/hle-gaps/4.3.md 4.3.13),
// read where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged (E146's and E147's callers, intake
// and still states read against E143's: docs/hle-gaps/4.3.md 4.3.13). A normal still's shot is not
// TAKE_MAIN's to allocate: its still states allocate one only under TAKE context bytes of other modes (StlRdy1
// 0x503b1365 kind 8, 0x503b1341, 0x503b1391), and keep the take-picture request's own id, the packet's +0, which
// api_rec's takePicture (0x5040ee43) stores from its second argument. The id is the take buffer the application's
// CapBuf_TakeBuff allocates through api_rec before the request and frees through it afterwards:
// - alloc, kind, take.alloc: api_rec's allocation (API 0x20019, the one function that opens `mov 0x20019,d0; call`, its
//   API trace's entry; 0x5040f43a, called by CapBuf_TakeBuff's 0x50b87891 alone, D). In its first TAKE_SHOT_SPAN bytes
//   `mov ID,d0; mov 0,a0; clr d1; call S; cmp V,d0; bne; mov 1,d0; bra; clr d0; call ALLOC` (0x5040f469): TAKE's
//   allocation ALLOC (0x503af59e) with the kind 1 where the setting ID (49698) reads V (2), else 0; it answers the
//   shot's id in d0, 0 where TAKE's allocation gave none (255). kind {setting, value}
// - free, take.free: api_rec's free (API 0x2001a, `mov d0,d2; mov 0x2001a,d0; call`; 0x5040f52e, CapBuf_TakeBuff's
//   0x50b84bb8 and 0x50b875c4 among its four callers), which hands its d0 to TAKE's free, `mov d2,d0; call FREE,[d2],28`
//   (0x5040f57c: 0x503af80b)
// - record {fn, table, entry, ids, flag, at}: TAKE's lookup of a shot's record by its id (0x503afc3e; REC's and TAKE's
//   own, takepic's 0x503bcd64 and the shot-record fill's 0x503bba54 among its callers), the one `mov d0,d1; asl K,d1;
//   mov d1,a0; add TABLE,a0; movhu (a0),d1; btst 4,d1; bne` of the image (0x503afc46: the entry's flags, bit 4 the
//   record's) whose branch goes to `mov (AT,a0),a0; ret [],24` and which follows the id's range test `cmp 1,d0; bcs;
//   cmp IDS,d0; bcc` (IDS an imm8 or an imm16: E146's 233): entry 1 << K bytes (32), ids IDS (116: the ids 1..115;
//   E146 233, E147 110), flag 4, at AT (20, the record's address). X: the allocation leaves the entry's flags 0x7d on
//   the three with the lab's settings (the Bayer and thumbnail handles, the record, and the buffers of the flags 8,
//   0x10, 0x20 and 0x40), and the free 0
// Throws where a form is missing or found twice
const TAKE_SHOT_SPAN = 0x60, API_SHOT_ALLOC = 0x20019, API_SHOT_FREE = 0x2001A;
const SHOT_KIND_FORM = [0xfc, 0xcc, null, null, null, null, 0x90, 0x00, 0x04, 0xdd, null, null, null, null, 0x00, 0x04, 0xa0, null, 0xc9, 0x06, 0x80, 0x01,
  0xca, 0x03, 0x00, 0xdd];
const SHOT_FREE_FORM = [0x88, 0xdd, null, null, null, null, 0x80, 0x1c];
const SHOT_LOOK_FORM = [0x81, 0xf8, 0xc1, null, 0xf1, 0xe4, 0xfc, 0xd0, null, null, null, null, 0xf0, 0x64, 0xf8, 0xed, 0x04, 0xc9];
const SHOT_LOOK_END = [0xf8, 0x20, null, 0xdf, 0x00, 0x18];
export function takeShot(img) {
  const rule = 'takeShot', D = (o) => h8(0x50000000 + o);
  const api = (id, head, what) => {
    const o = oneAt(img, [...head, 0xfc, 0xcc, ...le32(id), 0xdd], rule, `${what} (API ${h8(id)})`);
    if (o === null) throw new Error(`${rule}: no ${what} (API ${h8(id)}: no function opens with its trace's entry)`);
    return o;
  };
  const alloc = api(API_SHOT_ALLOC, [], 'api_rec allocations of a take buffer'), free = api(API_SHOT_FREE, [0x82], 'api_rec frees of a take buffer');
  const kind = oneAt(img, SHOT_KIND_FORM, rule, 'kind selections in the allocation', alloc, alloc + TAKE_SHOT_SPAN + SHOT_KIND_FORM.length);
  if (kind === null) throw new Error(`${rule}: api_rec's allocation ${D(alloc)} selects no kind by a setting in its first 0x${TAKE_SHOT_SPAN.toString(16)} bytes`);
  const hand = oneAt(img, SHOT_FREE_FORM, rule, 'calls of TAKE\'s free in the free', free, free + TAKE_SHOT_SPAN + SHOT_FREE_FORM.length);
  if (hand === null) throw new Error(`${rule}: api_rec's free ${D(free)} hands its id to no free in its first 0x${TAKE_SHOT_SPAN.toString(16)} bytes`);
  const look = oneAt(img, SHOT_LOOK_FORM, rule, 'lookups of a shot\'s record');
  if (look === null) throw new Error(`${rule}: no lookup of a shot's record by the entry's bit 4`);
  const end = look + 17 + (img[look + 18] << 24 >> 24);
  if (!bytesAt(img, end, SHOT_LOOK_END)) throw new Error(`${rule}: the record lookup ${D(look)} does not end with the record's load and return at ${D(end)}`);
  // the id's range test before it: cmp 1,d0; bcs; cmp IDS,d0 (imm8 or imm16); bcc
  const wide = bytesAt(img, look - 6, [0xfa, 0xc8]), head = look - (wide ? 10 : 8);
  if (img[look - 2] !== 0xc6 || !bytesAt(img, head, [0xa0, 0x01, 0xc4]) || !(wide || img[look - 4] === 0xa0)) throw new Error(`${rule}: the record lookup ${D(look)} has no id range test before it`);
  return {
    alloc: 0x50000000 + alloc, free: 0x50000000 + free, kind: { setting: u32(img, kind + 2), value: img[kind + 17] },
    take: { alloc: 0x50000000 + callAt(img, kind + 25).to, free: 0x50000000 + callAt(img, hand + 1).to },
    record: { fn: 0x50000000 + head, table: u32(img, look + 8), entry: 1 << img[look + 3], ids: wide ? img[look - 4] | img[look - 3] << 8 : img[look - 3], flag: img[look + 16], at: img[end + 2] },
  };
}

// TAKE's own fills of a still's shot as H-TAKEFILLS runs them (fact 'take_fills', src/lab/rec.mjs; docs/hle-gaps/4.3.md
// 4.3.13), read where recFile reads REC_FILE (E143, E146, E147). D on E143 unless tagged; the still states by name in
// TAKE_MAIN's state table (as takeExposure reads it), each fill a function of TAKE's context and the take-picture
// request's packet or its shot id:
// - context, packet: TAKE's context (StlTake's entry opens with `mov CTX,a2`, 0x503b1e3f: 0x62a4a358) and the word
//   that holds the packet (P, 0x62a4a350), the same in each of StlTake's three fill calls, StlRdy2's shot-record fill
//   call and Standby's store `mov d2,(P)` (0x503b0af3)
// - mode {build, bytes, copy, record, standby}: RdyStart's entry builds the Rdy states' mode bytes, `mov a2,a0; mov
//   BYTES,a1; call BUILD` (0x503c27be: 0x503c28c7 on 0x62a4ce68, a0 the request); RdyFcsTake's exit copies them into
//   the record it hands Standby, the one function that opens `movhu (BYTES),d0; movhu d0,(REC)` (0x503c4509: REC
//   0x62a4ce80; E146 and E147 put REC 26 bytes on, X); Standby's entry (STANDBY, 0x503b09dd) takes {packet, REC} by
//   d1, `movm [d2,a2],(sp); add -4,sp; mov d1,a1; mov (a1),a2; mov (4,a1),a1` (a function reached by `calls` from
//   TAKE_MAIN's table), and copies the record into TAKE's context (0x503b09e4..0x503b0af1)
// - ring {get, free}: the exposure ring's getter (takeExposure's G, the call before `mov (P),a1; [mov F,d0;] mov
//   a0,(60,a1)`, 0x503baeb6; its first `movbu (IDX),d0`) and its
//   free, the one function `clr d0; movbu d0,(92,a0); movbu (93,a0),d0; movbu d0,(IDX); retf` (0x503baf23, StlEnd's)
// - record {fn, modes}: StlRdy2's shot-record fill, `mov (P),a1; movbu (B1),d3; mov (a1),d0; mov d3,a0; movbu (B2),d1;
//   call FN` (0x503b14fa: 0x503bba51 with the shot's id and the context bytes 0x62a4b190 and 0x62a4b1bc)
// - take {capture, key, count, after}: StlTake's entry's three calls `mov (P),a0; mov (a0),d0; mov a2,a0; call F`, in
//   order its capture fill (0x503b22dc: 0x503bcaa2, the clock read into the record's +37800 among them), the shot's
//   key (0x503b23dc: 0x503baa2d) and its fill after the key (0x503b240b: 0x503bc4fe); after the key's call, `movhu
//   (C),d1; inc d1; movhu d1,(C)` steps the frame count C (0x503b23e3: 0x62a4af68, the context's +3088)
// - pic {fn, mode, af, crop, lens, third}: takepic and the lens fill, the two functions called `mov CTX,a0; mov (P),a1;
//   clr d0; call F` (StlTake's registered function 0x503b2e60 and its reply 37's 0x503b6be2, the only two): takepic
//   (0x503bcd51) the one whose code holds takeExposure's copy (placed, TAKE_COPY_E143) within TAKE_COPY_SPAN of its
//   entry, opening `mov d0,(4,sp); mov a0,(12,sp); movbu (MODE,a0),d0` (MODE the context's mode byte +3122, Standby's
//   copy of the mode record's +13; E146 and E147 +3324, X), with the one call of the AF maker-note fill (AF, placed,
//   AF_MKNT_E143: 0x509b08f0 from 0x503bceee) within TAKE_PIC_SPAN; AF opens `mov a0,a3; call F2` and F2's first two
//   `mov N,a0; add a2,a0` are the record's crop areas (crop: +40858, +40866; E146 +40312, +40320, E147 +40576,
//   +40584); the lens fill (0x503bd137) the other, reading settings 22257, 22289 and 22305 (`mov ID,d0`, imm16) in
//   that order within TAKE_LENS_SPAN; and TAKE's third fill (third, 0x503bd1fa), the one call of a function object's
//   `mov (4,a3),a2; mov (a2),d0; mov (8,a2),d1; mov d0,a0; mov (4,a2),a1; mov d1,d0; call T` (0x503b7e32), which
//   calls the EXIF set (exif.set, recFile's) once within TAKE_PIC_SPAN (0x503bd48e)
// - strobe {request, at, status, decision, props: {fill, table, count}} (2026-11-22, H-TAKEFILLS' strobe request and
//   H-STBPROP): StlRdy1's request to the strobe sequence, the one call `mov (P),a1; mov a3,a0; call REQ` in StlRdy1's
//   code (0x503b1396: 0x503b8126, StlRdy1's function's last call), REQ opening `mov a1,d3; mov a0,a2; mov AT,a3; add
//   a0,a3; mov a3,a0; mov a2,a1; mov d3,d0; clr d1` (AT the exposure request's offset in TAKE's context, +3144; E146
//   and E147 +3348, X), then its build call, `mov a3,a0`, the strobe sequence's still decision (DECISION,
//   0x501bc976) and `movhu d0,(STATUS,a2)` (the decision's status, +3140; E146 and E147 +3344); the decision's one
//   call of the strobe module's property read within TAKE_STB_SPAN (0x501bca10: 0x501c20e0, opening `cmp COUNT,d0;
//   bge; mov d0,d1; asl 3,d1; mov d1,a0; add TABLE,a0`: TABLE 0x60350410, rows of 8 bytes {id, size, pointer},
//   COUNT 122); and the module's fill of the table's pointers (fill, 0x501c20b0, the strobe module's boot init's call
//   at 0x501c225c), the one function `mov d0,d3; clr d2; mov TABLE,a2; movhu (a2),d0; call; mov a0,(4,a2); inc d2;
//   add 8,a2; cmp COUNT,d2`
// Throws where a form is missing or found twice
const TAKE_FILL_SPAN = 0x800, TAKE_CTX_SPAN = 0x80, TAKE_COUNT_SPAN = 0x20, TAKE_PIC_SPAN = 0x400, TAKE_LENS_SPAN = 0x60, TAKE_STB_SPAN = 0x100;
const STB_REQUEST_FORM = [0xf1, 0xd7, 0x92, 0x27, null, null, 0xf1, 0x73, 0x9c, 0x99, 0x8c, 0x04];
const TAKE_THIRD_CALL = [0xf8, 0x2b, 0x04, 0x72, 0xf8, 0x06, 0x08, 0xf1, 0xe0, 0xf8, 0x26, 0x04, 0x84];
const TAKE_LENS_IDS = [22257, 22289, 22305];
const STANDBY_FORM = [0xcf, 0xa0, 0xf8, 0xfe, 0xfc, 0xf1, 0xe5, 0xf0, 0x09, 0xf8, 0x25, 0x04];
export function takeFills(img, at, exif) {
  const rule = 'takeFills', { base } = imageBase(img), D = (o) => h8(0x50000000 + o);
  const main = at(TAKE_MAIN_E143);
  if (main === null) throw new Error(`${rule}: TAKE_MAIN's loop (E143 ${h8(TAKE_MAIN_E143)}) is not placed`);
  if (!bytesAt(img, main - 0x50000000, MAIN_FORM)) throw new Error(`${rule}: TAKE_MAIN's loop at ${h8(main)} is not E143's form`);
  const table = u32(img, main - 0x50000000 + 17) - base;
  const str = (a) => { let s = ''; for (let k = a - base; k >= 0 && k < img.length && img[k] && s.length < 32; k++) s += String.fromCharCode(img[k]); return s; };
  const entry = (name) => {
    const n = [...Array(TAKE_STATES).keys()].filter((k) => str(u32(img, table + TAKE_STATE_BYTES * k + 4)) === name);
    if (n.length !== 1) throw new Error(`${rule}: ${n.length} states named ${name} in TAKE_MAIN's table ${h8(table + base)}, want one`);
    return u32(img, table + TAKE_STATE_BYTES * n[0] + 8) - base;
  };
  const all = (pat, from, to) => { const out = []; for (let o = img.indexOf(pat[0], from); o >= 0 && o + pat.length <= to; o = img.indexOf(pat[0], o + 1)) if (bytesAt(img, o, pat)) out.push(o); return out; };
  // StlTake: its context and its three fill calls through P
  const st = entry('StlTake');
  const cx = oneAt(img, [0xfc, 0xde], rule, 'context loads in StlTake\'s entry', st, st + TAKE_CTX_SPAN);
  if (cx === null) throw new Error(`${rule}: StlTake's entry ${D(st)} loads no context into a2`);
  const context = u32(img, cx + 2);
  const calls = all([0xfc, 0xa0, null, null, null, null, 0x70, 0x98], st, st + TAKE_FILL_SPAN).filter((o) => callAt(img, o + 8));
  if (calls.length !== 3) throw new Error(`${rule}: StlTake's entry ${D(st)} makes ${calls.length} fill calls with the packet's id and the context, want 3`);
  const packet = u32(img, calls[0] + 2);
  if (calls.some((o) => u32(img, o + 2) !== packet)) throw new Error(`${rule}: StlTake's fill calls read the packet from ${calls.map((o) => h8(u32(img, o + 2))).join(', ')}`);
  const [capture, key, after] = calls.map((o) => callAt(img, o + 8).to);
  const kc = calls[1] + 8 + callAt(img, calls[1] + 8).len;
  const cnt = oneAt(img, [0xfc, 0xad, null, null, null, null, 0x44, 0xfc, 0x87], rule, 'frame count steps after the key', kc, kc + TAKE_COUNT_SPAN);
  if (cnt === null || u32(img, cnt + 2) !== u32(img, cnt + 9)) throw new Error(`${rule}: no step of the frame count after the key's call ${D(calls[1])}`);
  // StlRdy2's shot-record fill
  const s2 = entry('StlRdy2');
  const rf = oneAt(img, [0xfc, 0xa1, ...le32(packet), 0xfc, 0xab, null, null, null, null, 0x71, 0xf1, 0xec, 0xfc, 0xa9], rule, 'shot-record fill calls in StlRdy2\'s entry', s2, s2 + TAKE_FILL_SPAN);
  if (rf === null || !callAt(img, rf + 21)) throw new Error(`${rule}: StlRdy2's entry ${D(s2)} makes no shot-record fill call through ${h8(packet)}`);
  // the mode bytes: RdyStart's builder, RdyFcsTake's copy, Standby's entry
  const rs = entry('RdyStart');
  const bd = all([0x98, 0xfc, 0xdd], rs, rs + TAKE_FILL_SPAN).filter((o) => callAt(img, o + 7));
  if (bd.length !== 1) throw new Error(`${rule}: RdyStart's entry ${D(rs)} makes ${bd.length} calls with the request and a mode block, want 1`);
  const bytes = u32(img, bd[0] + 3);
  const cp = oneAt(img, [0xfc, 0xac, ...le32(bytes), 0xfc, 0x83], rule, 'copies of the mode bytes');
  if (cp === null) throw new Error(`${rule}: no copy of the mode bytes ${h8(bytes)}`);
  const sb = entry('Standby');
  if (!bytesAt(img, sb, STANDBY_FORM)) throw new Error(`${rule}: Standby's entry ${D(sb)} does not take {packet, record} by d1`);
  if (all([0xfc, 0x89, ...le32(packet)], sb, sb + TAKE_FILL_SPAN).length !== 1) throw new Error(`${rule}: Standby's entry ${D(sb)} does not store the packet word ${h8(packet)} once`);
  // the exposure ring's getter (StlRdy1's, as takeExposure reads it) and its free
  const s1 = entry('StlRdy1');
  const gs = all([0xfc, 0xa1, ...le32(packet)], s1, s1 + TAKE_EXP_SPAN).map((o) => o - 7)
    .filter((o) => img[o] === 0xdd && bytesAt(img, o + 13 + (bytesAt(img, o + 13, [0xfc, 0xcc]) ? 6 : 0), [0xf8, 0x31, 0x3c]));
  if (gs.length !== 1) throw new Error(`${rule}: StlRdy1's entry ${D(s1)} has ${gs.length} ring getter calls before its packet keep, want 1`);
  const get = callAt(img, gs[0]).to;
  if (!bytesAt(img, get, [0xfc, 0xa8])) throw new Error(`${rule}: the ring's getter ${D(get)} does not open with its index read`);
  const idx = u32(img, get + 2);
  const fr = oneAt(img, [0x00, 0xf8, 0x50, 0x5c, 0xf8, 0x40, 0x5d, 0xfc, 0x82, ...le32(idx), 0xde, 0x00, 0x00], rule, 'frees of the ring\'s slots');
  if (fr === null) throw new Error(`${rule}: no free of the ring's slots by its index ${h8(idx)}`);
  // takepic, the lens fill and the third fill
  const place = (e143, what) => { const p = at(e143); if (p === null) throw new Error(`${rule}: ${what} (E143 ${h8(e143)}) is not placed`); return p - 0x50000000; };
  const callsTo = (from, to, target) => { const out = []; for (let o = from; o < to; o++) if ((img[o] === 0xdd || img[o] === 0xcd) && callAt(img, o).to === target) out.push(o); return out; };
  const pics = all([0xfc, 0xdc, ...le32(context), 0xfc, 0xa1, ...le32(packet), 0x00], 0, img.length).filter((o) => img[o + 13] === 0xdd || img[o + 13] === 0xcd);
  if (pics.length !== 2) throw new Error(`${rule}: ${pics.length} calls with TAKE's context and the packet word's packet (${pics.map(D).join(', ')}), want 2`);
  const copyAt = place(TAKE_COPY_E143, 'takepic\'s copy'), afAt = place(AF_MKNT_E143, 'the AF maker-note fill');
  const holds = (t) => copyAt - t >= 0 && copyAt - t < TAKE_COPY_SPAN, fns = pics.map((o) => callAt(img, o + 13).to);
  const pic = fns.find(holds), lens = fns.find((t) => !holds(t));
  if (pic === undefined || lens === undefined) throw new Error(`${rule}: ${fns.filter(holds).length} of ${fns.map(D).join(' and ')} hold takepic's copy ${D(copyAt)}, want one`);
  if (!bytesAt(img, pic, [0x42, 0x04, 0x43, 0x0c, 0xfa, 0x40, null, null])) throw new Error(`${rule}: takepic ${D(pic)} does not open with its mode byte's read`);
  const mode = img[pic + 6] | img[pic + 7] << 8;
  if (callsTo(pic, pic + TAKE_PIC_SPAN, afAt).length !== 1) throw new Error(`${rule}: takepic ${D(pic)} does not call the AF maker-note fill ${D(afAt)} once`);
  const af2 = img[afAt] === 0x93 ? callAt(img, afAt + 1) : null;
  if (af2 === null) throw new Error(`${rule}: the AF maker-note fill ${D(afAt)} does not open with \`mov a0,a3; call\``);
  const crop = all([0x24, null, null, 0xf1, 0x78], af2.to, af2.to + TAKE_LENS_SPAN * 2).slice(0, 2).map((o) => img[o + 1] | img[o + 2] << 8);
  if (crop.length !== 2) throw new Error(`${rule}: the AF maker-note fill's first call ${D(af2.to)} stores no two areas`);
  const ids = []; for (let o = lens; o < lens + TAKE_LENS_SPAN; o++) if (img[o] === 0x2c) ids.push(img[o + 1] | img[o + 2] << 8);
  if (ids.filter((v) => TAKE_LENS_IDS.includes(v)).join() !== TAKE_LENS_IDS.join()) throw new Error(`${rule}: the lens fill ${D(lens)} does not read the settings ${TAKE_LENS_IDS.join(', ')} in order`);
  const thirds = all(TAKE_THIRD_CALL, 0, img.length).filter((o) => img[o + TAKE_THIRD_CALL.length] === 0xdd || img[o + TAKE_THIRD_CALL.length] === 0xcd);
  if (thirds.length !== 1) throw new Error(`${rule}: ${thirds.length} function-object calls of TAKE's third fill, want 1`);
  const third = callAt(img, thirds[0] + TAKE_THIRD_CALL.length).to;
  if (exif?.set === undefined || callsTo(third, third + TAKE_PIC_SPAN, exif.set - 0x50000000).length !== 1) throw new Error(`${rule}: TAKE's third fill ${D(third)} does not call the EXIF set ${exif?.set === undefined ? '(not read)' : h8(exif.set)} once`);
  // StlRdy1's request to the strobe sequence, the decision's property read and the module's fill of its table
  const rqs = all([0xfc, 0xa1, ...le32(packet), 0x9c], s1, s1 + TAKE_EXP_SPAN).filter((o) => img[o + 7] === 0xdd || img[o + 7] === 0xcd);
  if (rqs.length !== 1) throw new Error(`${rule}: StlRdy1's code from ${D(s1)} makes ${rqs.length} calls \`mov (P),a1; mov a3,a0; call\`, want 1`);
  const req = callAt(img, rqs[0] + 7).to;
  if (!bytesAt(img, req, STB_REQUEST_FORM)) throw new Error(`${rule}: StlRdy1's strobe request ${D(req)} does not open with its exposure request's setup`);
  const build = callAt(img, req + STB_REQUEST_FORM.length), dc = build && req + STB_REQUEST_FORM.length + build.len;
  const decide = dc && img[dc] === 0x9c ? callAt(img, dc + 1) : null, kept = decide && dc + 1 + decide.len;
  if (!decide || !bytesAt(img, kept, [0xfa, 0x72])) throw new Error(`${rule}: StlRdy1's strobe request ${D(req)} does not build, decide and keep the status`);
  const PROP_READ = [0xa0, null, 0xc2, null, 0x81, 0xf8, 0xc1, 0x03, 0xf1, 0xe4, 0xfc, 0xd0];
  const reads = []; for (let o = decide.to; o < decide.to + TAKE_STB_SPAN; o++) { const c = (img[o] === 0xdd || img[o] === 0xcd) && callAt(img, o); if (c && bytesAt(img, c.to, PROP_READ)) reads.push(c.to); }
  if (new Set(reads).size !== 1) throw new Error(`${rule}: the strobe decision ${D(decide.to)} calls ${new Set(reads).size} property reads in its first 0x${TAKE_STB_SPAN.toString(16)} bytes, want 1`);
  const ptab = u32(img, reads[0] + 12), count = img[reads[0] + 1];
  const fill = oneAt(img, [0x83, 0x08, 0xfc, 0xde, ...le32(ptab), 0xf0, 0x62, 0xdd, null, null, null, null, null, null, 0xf8, 0x32, 0x04, 0x48, 0x22, 0x08, 0xaa, count], rule, 'fills of the strobe module\'s property table');
  if (fill === null) throw new Error(`${rule}: no fill of the strobe module's property table ${h8(ptab)} (${count} rows)`);
  return {
    context, packet,
    mode: { build: 0x50000000 + callAt(img, bd[0] + 7).to, bytes, copy: 0x50000000 + cp, record: u32(img, cp + 8), standby: 0x50000000 + sb },
    ring: { get: 0x50000000 + get, free: 0x50000000 + fr },
    record: { fn: 0x50000000 + callAt(img, rf + 21).to, modes: [u32(img, rf + 8), u32(img, rf + 17)] },
    take: { capture: 0x50000000 + capture, key: 0x50000000 + key, count: u32(img, cnt + 2), after: 0x50000000 + after },
    pic: { fn: 0x50000000 + pic, mode, af: 0x50000000 + afAt, crop, lens: 0x50000000 + lens, third: 0x50000000 + third },
    strobe: { request: 0x50000000 + req, at: img[req + 4] | img[req + 5] << 8, status: img[kept + 2] | img[kept + 3] << 8, decision: 0x50000000 + decide.to,
      props: { fill: 0x50000000 + fill, table: ptab, count } },
  };
}

// REC_FILE's task natively, the E144 family's REC version (fact 'rec_file' in recFile's shape, read where recFile
// reads none; src/lab/rec.mjs; docs/hle-gaps/4.8.md 4.8.10, docs/model-survey.md findings 118 to 123). D on E144 unless
// tagged; at the port's place of E143's CPU 0 kcb (KCB0_E143):
// - REC's trace table and functions as recFile reads them, but the table's first name may follow other bytes than a
//   NUL (E134 0x6055d190, E137, E125: the word before it; X)
// - task {id, entry, flag: null, queue, handled}: REC_FILE waits on its queue alone, no event flag: the static task
//   (taskRows) whose loop, to its first return, makes its calls in this order: the receive RECV of the queue Q, `movhu
//   (Q),d0; mov a2,a0; exth d0; call RECV` before it; a trace; rec_file_start_process; for NoRecord the buffers'
//   free; the record step, whose return is handled (d0 the status: rec_file_destination_record on E144, rec_make_file
//   on E137); rec_file_finish_process (E144 task 31 0x503f5dc0: Q 0x60041864, its calls 0x503f5dd0, 0x503f5de1,
//   0x503f5de7, 0x503f5df5, 0x503f5e00, 0x503f5e07). packet.size: RECV's `mov SIZE,d1; mov FILE,a1` before its
//   kernel receive (0x503f1210: 300 bytes, "rec.c"), the same in the post's send (0x503f12ad). E145's loop inlines the
//   start and the finish, as E130's (recFileInline's version) does, in this version (the dump's string): the static
//   task whose own code holds the two traces (each once, in no function of its own), its packet in a3 at sp + 8 and
//   its loop opening `movhu (Q),d0; mov a3,a0; exth d0; call RECV`, the record step the last call before the finish's
//   trace with `mov d0,d2` after it (task 30 0x503cf34b: Q 0x60041682, RECV 0x503ca2b6, rec_file_destination_record
//   0x503cf915, handled 0x503cf432; its Free test and reply 0x503ca242 the family's, from 0x503cf500, D)
// - packet.post: "REC post_msg"'s function (0x503f1256), which REC_IMAGE's rec_make_image_finish calls with Q for a
//   still (`movhu (Q),d0; mov a3,a0; exth d0; call POST`, 0x503f8da9; at least one load of Q outside the task leads
//   to it); fields: recFile's packet dump read, every field in the packet (the image's address and size too: no
//   image record)
// - init: REC's module init, the function that ends `mov 8191,d0; ret` right before the function that holds the
//   "rec_main" trace (kind 0x1000: E144 0x503f0fa9 before 0x503f1010; E143's 0x50539665 has the same place, D)
// - jpeg: exec, make_image by their traces; header, rec_jpeg_make_header's `mov H,d0; mov d0,(HeaderSize,a0)`
//   (0x503fff59: 41984); fill null: rec_jpeg_exec clears no header area through the image engine before the encode
//   (its calls between the buffer's allocation 0x50401673 and the header maker: by Mode rec_ImgPro_Ycc2Jpeg
//   0x503f9e56, or the ePortrait test 0x50401033 and then rec_ePortrait_make_image 0x503f4b80 or the encode, then the
//   work area's free 0x50401965, D; on the seven others the same by their traces, E142 and E140 with an EXIF call for
//   Mode 4114 before rec_ImgPro_Ycc2Jpeg, X: a scan of the calls; not read by the rule)
// - contexts: rec_file_record's file contexts of 92 bytes (E143's layout: X, the file's fnode and folder read through
//   them match the card): where it picks one by Media (REC_CTX_PICK, the double-slot bodies E139, E134, E125) the
//   two, else the one `mov C,An` of a data address in it whose +52 and +78 it stores to by address (REC_CTX_STORES),
//   the one it passes on (0x503f60ff: C 0x62127124, a slot
//   of `udf00 92,d1; add C,d1` at 0x503f79ac, for Media 0 only; E142's `mov C,a2` its next call takes in a0): [C]
// - exif: the template's copy, recFile's form, right after the template init's `ret` with no cache flush before it
//   (0x5030b3b9, size 4 x 7925 = 31700; the init 0x5030b384, the template 0x620eb760 loaded first by 0x5030b38d;
//   cflush null); the EXIF set's dates, `add DTO,a2; mov a2,a0; add TIME,d3; mov d3,a1; mov CODE,d0; call FORMAT`
//   (16-bit adds; EXIF_DATES_Q's four forms), then DTO copied twice as recFile reads it (0x5030dc6a: time 28508,
//   code 0x4200, original 4089, created 4109, modified 1364); tags, recFile's tag table (Make 1480, Model 1504,
//   DigitalZoomRatio 4224); crop, the
//   area rec_jpeg_make_header and rec_raw_make_header each divide by, `add A,a0; movhu (a0),d0; movhu (4,a0),d1; add
//   OUT,a1; inc d0; udf00 W,d0` ({x, y, xden, yden}: 0x503ffa31 and 0x503ffa6e the JPEG's 31550, 0x50405d8c the
//   RAW's 31558): [JPEG, RAW], the RAW's where rec_raw_make_header holds it; [] for the inlined loop (E145), whose
//   header maker makes its area itself from ImgAspect and an aspect code it sets at the record's +7314 (from its
//   +25148, or 1), dividing by nothing where both are 1 (0x503d6c0e..0x503d6d12, D), and which must hold no such
//   divide
// - clock_set: the camera's clock setting, the one function of the image that ends `mov 10499,d0; movhu d0,(8,a2);
//   ret` (0x500f022e, the one recFile reads before the recorder's clock read); clock_read, the function right after
//   it, which opens with a call (0x500f024e; the port's place of E143's 0x5012b7cd on all 19 images, X), the
//   one S-EXIFPRM calls (src/lab/rec.mjs; recFile's facts leave it to the recorder's, fact 'recorder')
// Returns undefined where the trace table, the start, finish and post traces or the task of this form is not found;
// throws for a part of the task's form not found or found twice (for the inlined loop, a task that holds a trace but
// not the loop's opening and record step).
const CLOCK_UNSET_RET = [0x2c, 0x03, 0x29, 0xf8, 0x72, 0x08, 0xdf];   // mov 10499,d0; movhu d0,(8,a2); ret
const REC_QUEUE_RECV = [0xfc, 0xac, null, null, null, null, 0x98, 0x18], REC_QUEUE_CALLS = 6, REC_CTX_SLOT = 92;
// two fields of a file context rec_file_record stores, on E143 too (docs/model-survey.md finding 120: the size and the
// type)
const REC_CTX_STORES = [52, 78];
// rec_file_record's pick of Media's context, `mov C0,d0; mov d0,(..,sp); add Media,a0; movhu (a0),d0; cmp 1,d0; bne;
// mov C1,d0` (E139 0x503f4a61)
const REC_CTX_PICK = [0xfc, 0xcc, null, null, null, null, 0x42, null, 0xfa, 0xd0, null, null, 0xf0, 0x60, 0xa0, 0x01, 0xc9, null, 0xfc, 0xcc];
// the EXIF set's date formatting, `add DTO,a2` then the time record into a1 and `mov CODE,d0` before the call, of three
// forms: E144's `mov a2,a0; add TIME,d3; mov d3,a1` (0x5030dc6a), E137's `add TIME,a3; mov a2,a0; mov a3,a1`
// (0x502fcdfe), E142's `add TIME,d0; mov d0,(12,sp); mov a2,a0; mov d0,a1` (0x502e26c3), E145's E142's with the
// block reloaded first, `mov (8,sp),d0; add TIME,d0; ..` (0x502ed925; X, a scan: one hit of the four on each of the
// nine); code: CODE's offset
const EXIF_DATES_Q = [
  { pat: [0xfa, 0xd2, null, null, 0x98, 0xfa, 0xc3, null, null, 0xf1, 0xed, 0x2c, null, null], time: 7, code: 12 },
  { pat: [0xfa, 0xd2, null, null, 0xfa, 0xd3, null, null, 0x98, 0x9d, 0x2c, null, null], time: 6, code: 11 },
  { pat: [0xfa, 0xd2, null, null, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0x98, 0xf1, 0xe1, 0x2c, null, null], time: 6, code: 14 },
  { pat: [0xfa, 0xd2, null, null, 0x58, 0x08, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0x98, 0xf1, 0xe1, 0x2c, null, null], time: 8, code: 16 },
];
const EXIF_CROP_Q = [0xfa, 0xd0, null, null, 0xf0, 0x60, 0xf8, 0x64, 0x04, 0xfa, 0xd1, null, null, 0x40, 0xfb, 0x00];
export function recFileQueue(img, kcb) {
  const rule = 'recFileQueue', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // the instructions of the function from `from` to its first return (calls stepped over)
  const walk = (from, span = REC_DUMP_SPAN) => { const v = []; for (let p = from; p < from + span && !isRet(img, p); p = step(p)) v.push(p); return v; };
  const heads = findString(img, REC_TRACE_HEAD, { nul: true }).flatMap((o) => wordsOf(img, (base + o) >>> 0))
    .filter((p) => u32(img, p + 4) === 1 && text(u32(img, p + 8) - base) === REC_TRACE_NEXT && u32(img, p + 12) === 2);
  if (heads.length > 1) throw new Error(`${rule}: ${heads.length} trace tables (${heads.map(D).join(', ')}), want one`);
  if (!heads.length) return undefined;
  const ids = new Map();
  for (let p = heads[0]; ; p += 8) {
    const a = u32(img, p) - base, id = u32(img, p + 4);
    if (a < 0 || a >= img.length || id === 0 || id > 0xffff || !/^[ -~]+$/.test(text(a))) break;
    ids.set(text(a), id);
  }
  // the trace calls by kind and code, as recFile finds them
  const traces = new Map();
  for (let o = img.indexOf(0xe4); o >= 0; o = img.indexOf(0xe4, o + 1)) {
    const t = o - 1;
    if (img[t] !== 0xfc || img[t + 2] || img[t + 3]) continue;
    for (let q = t + 6; q < t + REC_TRACE_GAP; q++) {
      if (img[q] !== 0xfc || img[q + 1] !== 0xcd) continue;
      const key = `${u16(t + 4)}:${u16(q + 4)}`;
      traces.set(key, [...(traces.get(key) ?? []), t]);
      break;
    }
  }
  const traceAt = (kind, code) => traces.get(`${kind}:${code}`) ?? [];
  // the trace calls `or K,d0; ...; mov code << 16 | line,d1` of a name: the function that holds them, one or none
  const traced = (name, kind) => {
    const id = ids.get(name);
    if (id === undefined) return undefined;
    const fns = new Set(traceAt(kind, id - 1).map((t) => entryOf(img, t, REC_FN_SPAN)));
    if (fns.size > 1 || fns.has(undefined)) throw new Error(`${rule}: the trace of "${name}" in ${fns.size} functions, want one`);
    return fns.size ? [...fns][0] : undefined;
  };
  // the task: the static task whose loop calls the receive, a trace, the start, the free, the record, the finish
  // (a start or finish whose one trace lies in no function a walk back finds, inlined into a longer one, is not this
  // form's: E130's, in its REC_FILE loop; nor is a table that names no post: E118's loop has the form, its "REC
  // post_msg" holds no trace, the post's 0x1002 trace's code naming the name before it, X); any other set of its
  // traces that is not in one function throws (traced)
  const one = (name, kind = REC_ENTRY_TRACE) => {
    const id = ids.get(name), at = id === undefined ? [] : traceAt(kind, id - 1);
    return at.length === 1 && entryOf(img, at[0], REC_FN_SPAN) === undefined ? undefined : traced(name, kind);
  };
  const start = one('rec_file_start_process'), finish = one('rec_file_finish_process'), post = one('REC post_msg', REC_POST_TRACE);
  if (post === undefined) return undefined;
  // the loop that inlines the start and the finish (E145's), where each has one trace in no function a walk back
  // finds, in this version alone (the packet dump's string; recFileInline reads the version without it)
  const sites = (name) => { const id = ids.get(name); return id === undefined ? [] : traceAt(REC_ENTRY_TRACE, id - 1); };
  const inlined = start === undefined && finish === undefined && sites('rec_file_start_process').length === 1 && sites('rec_file_finish_process').length === 1 && hasString(img, REC_DUMP_FIELD);
  if (!inlined && (start === undefined || finish === undefined)) return undefined;
  const tasks = [];
  for (const row of taskRows(img, kcb, rule)) {
    const e = row.entry - 0x50000000;
    if (e < 0 || e >= img.length) continue;
    if (inlined) {
      // the task whose own code holds both traces; its loop opens `movhu (Q),d0; mov a3,a0; exth d0; call RECV`, and
      // its record step is the last call before the finish's trace, its status kept, `call RECORD; mov d0,d2`
      const body = walk(e, REC_INLINE_SPAN), at = new Set(body), [s] = sites('rec_file_start_process'), [f] = sites('rec_file_finish_process');
      if (!at.has(s) && !at.has(f)) continue;
      const calls = body.filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) })), recv = calls[0], r = calls.filter((c) => c.at < f).pop();
      if (!at.has(s) || !at.has(f) || !recv || recv.at - e < 8 || !bytesAt(img, recv.at - 8, REC_INLINE_RECV) || !r || img[r.at + r.len] !== 0x82) {
        throw new Error(`${rule}: REC_FILE's task ${D(e)} holds the start's or the finish's trace but not its loop's opening \`movhu (Q),d0; mov a3,a0; exth d0; call\` and a record step \`call; mov d0,d2\` before the finish`);
      }
      tasks.push({ row, e, calls, Q: u32(img, recv.at - 6), handled: r.at + r.len, end: body[body.length - 1] });
      continue;
    }
    const calls = walk(e, REC_TASK_SPAN).filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) }));
    const recv = calls[0], Q = recv && recv.at - e >= 8 && bytesAt(img, recv.at - 8, REC_QUEUE_RECV) ? u32(img, recv.at - 6) : null;
    // the record step: the call right before the finish's, its status kept, `mov d0,d2; mov a2,a0; call FINISH`
    const f = calls.findIndex((c) => c.to === finish), r = calls[f - 1];
    if (Q !== null && f >= REC_QUEUE_CALLS - 1 && calls[2].to === start && r.at + r.len === calls[f].at - 2 && bytesAt(img, calls[f].at - 2, [0x82, 0x98])) tasks.push({ row, e, calls, Q, handled: calls[f].at - 2 });
  }
  if (tasks.length > 1) throw new Error(`${rule}: ${tasks.length} static tasks of REC_FILE's loop (${tasks.map((t) => D(t.e)).join(', ')}), want one`);
  if (!tasks.length) {
    if (inlined) throw new Error(`${rule}: no static task holds the inlined start's and finish's traces`);
    return undefined;
  }
  const [{ row, e, calls, Q, handled, end: inlineEnd }] = tasks, recv = calls[0].to;
  // the size a send or receive passes the kernel with its file name: `mov SIZE,d1; mov FILE,a1`, one in the function
  const sizeIn = (fn, what) => {
    const at = walk(fn, REC_FN_SPAN).filter((p) => img[p] === 0x2d && img[p + 3] === 0xfc && img[p + 4] === 0xdd);
    if (at.length !== 1) throw new Error(`${rule}: ${at.length} sizes with a file name in ${what} ${D(fn)}, want one`);
    return s16(at[0] + 1);
  };
  const size = sizeIn(recv, "REC_FILE's receive");
  // the post's size, and REC_IMAGE's call of it with Q outside the task
  if (sizeIn(post, 'the post') !== size) throw new Error(`${rule}: the post ${D(post)} sends another size than REC_FILE's receive (${size})`);
  const span = walk(e, REC_TASK_SPAN), end = inlineEnd ?? span[span.length - 1];
  const posts = halfLoads(img, Q).filter((p) => p < e || p > end).filter((p) => {
    let q = p, c = null;
    for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q);
    return c?.to === post;
  });
  if (!posts.length) throw new Error(`${rule}: no post of REC_FILE's queue ${h8(Q)} through ${D(post)} outside its task`);
  // REC's module init: `mov 8191,d0; ret` right before the function of the "rec_main" trace
  const mainTrace = traceAt(0x1000, (ids.get(REC_TRACE_NEXT) ?? 0) - 1);
  let init;
  for (const t of mainTrace) for (let p = t; p > t - REC_FN_SPAN && init === undefined; p--) if (bytesAt(img, p - 6, [0x2c, 0xff, 0x1f]) && isRet(img, p - 3) && runsTo(img, p, t)) init = entryOf(img, p - 6, REC_FN_SPAN);
  if (mainTrace.length !== 1 || init === undefined) throw new Error(`${rule}: ${mainTrace.length} "rec_main" traces, no REC module init ending right before its function`);
  // the packet's fields by its dump (recFile's read; here every field is the packet's)
  const dumps = findString(img, REC_DUMP_FIELD, { after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0)).filter((p) => img[p + 1] === 0xdc);
  const dump = dumps.length === 1 ? entryOf(img, dumps[0], REC_FN_SPAN) : undefined;
  if (dump === undefined || img[dump] !== 0x93) throw new Error(`${rule}: ${dumps.length} loads of "${REC_DUMP_FIELD.trim()}", no packet dump`);
  const named = new Map(), reg = { 1: null, 2: null, 3: { ptr: null, at: 0 } };
  const read = (q) => {
    let x, d = 0;
    if (img[q] >= 0x70 && img[q] <= 0x73) x = img[q] & 3;
    else if (img[q] === 0xf0 && img[q + 1] >= 0x40) x = img[q + 1];
    else if (img[q] === 0xf8) { x = img[q + 1]; d = img[q + 2] << 24 >> 24; } else if (img[q] === 0xfa) { x = img[q + 1]; d = s16(q + 2); } else return null;
    const r = reg[x & 3], w = REC_WIDTH[x >> 4];
    return (x & 0x0c) || w === undefined || !r ? null : { ptr: r.ptr, at: r.at + d, width: w };
  };
  const skipped = (p) => img[p - 2] >= 0xc0 && img[p - 2] <= 0xca && p - 2 + (img[p - 1] << 24 >> 24) === p + 3;
  for (let p = dump + 1, name = null, f = null, pend = null; p < dump + REC_DUMP_SPAN && !(isRet(img, p) && !skipped(p)); p = step(p)) {
    const op = img[p], o2 = img[p + 1];
    if (op === 0x9a) pend = o2;
    else if (op === 0xf1 && o2 === 0x7e) reg[2] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + pend };
    else if (op === 0xfa && o2 === 0xd3) reg[3] = reg[3] && { ptr: reg[3].ptr, at: reg[3].at + s16(p + 2) };
    else if (op === 0xf0 && o2 === 0x07) reg[1] = null;
    else if (op === 0xfc && o2 === 0xdc) name = text(u32(img, p + 2) - base).trim();
    else if (callAt(img, p)) { if (name !== null && f) named.set(name, f); name = null; f = null; } else f = read(p) ?? f;
  }
  const fields = {};
  for (const [name, width] of Object.entries({ ...REC_FIELDS, Addr: 4, Size: 4 })) {
    const f = named.get(name);
    if (f?.width !== width || f.ptr !== null || f.at + width > size) throw new Error(`${rule}: the packet dump ${D(dump)} gives ${name} ${JSON.stringify(f)}, want a ${width}-byte field of the ${size}-byte packet`);
    fields[name] = f.at;
  }
  const { Addr: addr, Size: imageSize, ...packetFields } = fields;
  // rec_jpeg_exec, the encode, the header maker's HeaderSize and crop area, the RAW header's
  const exec = traced('rec_jpeg_exec', REC_ENTRY_TRACE), make = traced('rec_jpeg_make_image', REC_ENTRY_TRACE);
  const header = traced('rec_jpeg_make_header', REC_ENTRY_TRACE), raw = traced('rec_raw_make_header', REC_ENTRY_TRACE);
  if ([exec, make, header].includes(undefined) || !walk(exec).some((p) => callAt(img, p)?.to === make)) throw new Error(`${rule}: rec_jpeg_exec ${exec === undefined ? 'none' : D(exec)} does not call rec_jpeg_make_image (${make === undefined ? 'none' : D(make)}), or no header maker`);
  const sets = walk(header).filter((p) => img[p] === 0xfc && img[p + 1] === 0xcc && bytesAt(img, p + 6, [0xfa, 0x10, ...le32(packetFields.HeaderSize).slice(0, 2)]));
  if (sets.length !== 1) throw new Error(`${rule}: ${sets.length} stores of HeaderSize (+${packetFields.HeaderSize}) in rec_jpeg_make_header ${D(header)}, want one`);
  const areas = (fn) => new Set(walk(fn).filter((p) => bytesAt(img, p, EXIF_CROP_Q)).map((p) => u16(p + 2)));
  const jpegArea = areas(header), rawArea = raw === undefined ? new Set() : areas(raw);
  // (the inlined loop's header maker makes its crop area itself, as recFileInline's, and divides by none TAKE fills)
  if (inlined ? jpegArea.size || rawArea.size : jpegArea.size !== 1 || rawArea.size > 1) throw new Error(`${rule}: ${jpegArea.size} crop areas in rec_jpeg_make_header ${D(header)} and ${rawArea.size} in rec_raw_make_header, want ${inlined ? 'none (the inlined loop\'s form)' : 'one and at most one'}`);
  // the file contexts: Media's pick of two (E139's form), or the one rec_file_record passes (E144's)
  const record = traced('rec_file_record', REC_ENTRY_TRACE), recWalk = record === undefined ? [] : walk(record);
  const picks = recWalk.filter((p) => bytesAt(img, p, REC_CTX_PICK) && u16(p + 10) === packetFields.Media && u32(img, p + 20) - u32(img, p + 2) === REC_CTX_SLOT);
  // (E144's `mov C,a1; call`; E142's `mov C,a2`, which its next call takes in a0: the one data address C the record
  // loads with `mov imm32,An` whose +52 and +78 it also stores to by address, the fields E143's rec_file_record
  // stores in a context (REC_CTX_STORES; E144 0x503f6083 and 0x503f6093, E142 0x503c491f and 0x503c4919, D); X: the
  // file's fnode and folder read through it match the card)
  const stored = (v) => recWalk.some((p) => img[p] === 0xfc && (img[p + 1] & 0xf0) === 0x80 && u32(img, p + 2) === v);
  const ctxAt = [...new Set(recWalk.filter((p) => img[p] === 0xfc && (img[p + 1] & 0xfc) === 0xdc && u32(img, p + 2) >= base).map((p) => u32(img, p + 2)))]
    .filter((c) => REC_CTX_STORES.every((o) => stored(c + o)));
  let contexts = null;
  if (picks.length === 1) contexts = [u32(img, picks[0] + 2), u32(img, picks[0] + 20)];
  else if (!picks.length && ctxAt.length === 1) contexts = ctxAt;
  if (contexts === null) throw new Error(`${rule}: rec_file_record ${record === undefined ? 'none' : D(record)} picks ${picks.length} pairs of file contexts by Media and loads ${ctxAt.length} contexts whose +${REC_CTX_STORES.join(' and +')} it stores, want one of either`);
  // the EXIF module: the template's copy right after its init's return, no cache flush before it
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const c = o - 1, t = u32(img, c + 2);
    if (!bytesAt(img, c, EXIF_COPY) || !bytesAt(img, c - 3, [0xdf, 0x00, 0x04]) || callAt(img, c - 10)?.len === 7) continue;
    const inner = entryOf(img, c - 3, REC_FN_SPAN);
    if (inner !== undefined && bytesAt(img, inner, [0xfc, 0xdc, ...le32(t)]) && bytesAt(img, inner - EXIF_INIT.length, EXIF_INIT)) copies.push({ c, t, init: inner - EXIF_INIT.length });
  }
  const dts = [];
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) {
    for (const f of EXIF_DATES_Q) if (bytesAt(img, o, f.pat) && callAt(img, o + f.pat.length)) dts.push({ o, f });
  }
  if (copies.length !== 1 || dts.length !== 1) throw new Error(`${rule}: ${copies.length} EXIF template copies after an init without a cache flush and ${dts.length} date sets of the 16-bit forms, want one each`);
  const [{ c: copy, t: template, init: exifInit }] = copies, [{ o: dt, f: form }] = dts, fmt = callAt(img, dt + form.pat.length);
  const c1 = dt + form.pat.length + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) throw new Error(`${rule}: the date set ${D(dt)} does not copy its date twice`);
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + form.code), copy: 0x50000000 + callAt(img, c1 + 7).to, original: u16(dt + 2), created: u16(c1 + 5), modified: u16(c2 + 5) };
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) throw new Error(`${rule}: ${dtTag.length} EXIF DateTime tag entries, want one`);
  const tag = new Map(), entry = (o) => ({ tag: u16(o), type: u16(o + 2), at: u32(img, o + 8) });
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) { const t = entry(o); if (!tag.has(t.tag)) tag.set(t.tag, t.at); }
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110, 0xa404].every((t) => tag.has(t))) throw new Error(`${rule}: the EXIF tag table ${D(lo)} does not hold the date set's dates`);
  // the camera's clock setting, the one function that ends `mov 10499,d0; movhu d0,(8,a2); ret`, and its clock read,
  // the function right after it, which opens with its call of the RTC's read
  const unset = oneAt(img, CLOCK_UNSET_RET, rule, 'clock settings'), clockRead = unset === null ? -1 : unset + CLOCK_UNSET_RET.length + 2;
  const set = unset !== null && callAt(img, clockRead) ? entryOf(img, unset, REC_FN_SPAN) : undefined;
  if (set === undefined) throw new Error(`${rule}: no clock setting ending \`mov 10499,d0; movhu d0,(8,a2); ret\` before a clock read`);
  return {
    exif: {
      init: 0x50000000 + exifInit, cflush: null, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4,
      time: u16(dt + form.time), date, tags: { make: tag.get(0x010f), model: tag.get(0x0110), zoom: tag.get(0xa404) }, crop: [...jpegArea, ...rawArea],
    },
    init: 0x50000000 + init,
    task: { id: row.id, entry: row.entry, flag: null, queue: Q, handled: 0x50000000 + handled },
    packet: { size, post: 0x50000000 + post, fields: packetFields },
    jpeg: { exec: 0x50000000 + exec, make_image: 0x50000000 + make, header: u32(img, sets[0] + 2), fill: null, fill_return: null, image: { record: null, addr, size: imageSize } },
    contexts, clock_set: 0x50000000 + set, clock_read: 0x50000000 + clockRead,
  };
}
// REC_FILE's task natively, the REC version before the E144 family's (fact 'rec_file' in recFile's shape but for its
// file context and its reply, read where recFile and recFileQueue read none; src/lab/rec.mjs; docs/model-survey.md
// findings 131 to 136). D on E130 unless tagged; at the port's place of E143's CPU 0 kcb (KCB0_E143):
// - the version: REC's packet has no dump (no "pExifParam " string in the image, which recFileQueue's version holds:
//   undefined with one), REC_MAIN's request has one (usMode, usMedia, .., 0x503d53c8..0x503d5759, where it fills the
//   packet from the request: Mode +72 from usMode, Media +76, Media2 +78, RecordDevice +82, the shot's handle +148
//   and its record from TAKE's getter +152, 0x503d5a1b..0x503d5a4f); the packet's names here are E143's for the same
//   uses (I)
// - task {id, entry, flag: null, queue, handled}: the static task (taskRows) whose own code, to its first return,
//   holds the traces of rec_file_start_process and rec_file_finish_process (one each: inlined, where recFileQueue's
//   loop calls them; undefined where no task holds them). It keeps the packet at sp + P (`mov sp,a3; add P,a3`, P 8)
//   and opens its loop `movhu (Q),d0; mov a3,a0; exth d0; call RECV` (task 30 0x503d9350: Q 0x60420eae, RECV
//   0x503d50e5, no event flag); the record step is its last call before the finish's trace, after NoRecord's branch,
//   `movhu (Status + P,sp),d2; bra; mov a3,a0; call RECORD; mov d0,d2` (0x503d941e: Status 14, RECORD 0x503d94e1,
//   handled its return 0x503d9429), and RECORD is rec_make_file (below) or rec_file_destination_record, the function
//   of its trace (kind 0x3101), which keeps RecordDevice's address and calls rec_make_file for its bit 0 (E132
//   0x503acf1e: `mov a0,a3; ..; mov 82,a0; add a3,a0; mov 0,a1; ..; mov a0,(16,sp)` from 0x503acf1e, and `mov
//   (16,sp),a0; movhu (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call 0x503acb85` at 0x503ad015, D; bit 1 is
//   rec_file_wifi_record_start's part, 0x503acfb1; RecordDevice +82 is then read). packet.size: RECV's `mov SIZE,d1; mov "rec.c",a1` (0x503d50ef: 284), the
//   same in the post's send (E133's post loads it as its line number, `mov SIZE,d0; mov d0,(8,sp); mov d0,d1; mov
//   d2,d0; mov "rec.c",a1`, 0x503c9441)
// - reply {fn, from} and the fields Free and Mode: the loop ends `movhu (Free + P,sp),d1; cmp 0,d1; bne; movhu (Dst +
//   P,sp),d1; cmp 0,d1; bne SKIP; movhu (Mode + P,sp),d1; mov 62,d0; call; mov a3,a0; mov d2,d0; exthu d0; call
//   REPLY; SKIP: exthu d2; cmp 8064,d2` (0x503d949a: Free 168, Dst 84, Mode 72, REPLY 0x503d5071, the function of
//   the "REC post_msg_main" trace, from 0x503d94ba): REC_FILE answers the requester's ObjResponse queue (+8) with the
//   status where Free is set or Dst is 0. Free is REC_IMAGE's: its task stores rec_bracket_update's result there, 1
//   for the frame that ends a shot (0x503d9d3c..0x503d9d44, 0x503d6b93..0x503d6ba7)
// - packet.post: "REC post_msg"'s function (0x503d5134), which REC_IMAGE's task calls with Q after its image
//   (rec_make_image_finish inlined, 0x503d9e33 for Mode 4097; at least one load of Q outside the task leads to it)
// - packet.fields: pExifParam, the shot's record the loop loads before its finish trace, `movhu (Mode + P,sp),d0;
//   mov (pExifParam + P,sp),a2; or ..` (0x503d942a: 152), which rec_jpeg_exec takes from the packet before its first
//   call (`mov a0,a2`, then `mov (152,a2),a3`, 0x503df01e, or `mov 152,a0; add a2,a0`, E133 0x503d3777) and the
//   header maker serializes (0x503df1d4, 0x503df6db); HandleTarget, the receive's `mov (H,a2),d1; call` (0x503d5119:
//   148, the handle whose abort it tests, 1..27); Addr, Size, BuffAddr1 and BuffSize1 by rec_jpeg_exec: `mov
//   d0,(8,sp); mov d0,(Addr,a2)` after the buffer's allocation (0x503df064: 260) and after the header maker `mov
//   (Size,a2),d1; mov d1,(..,sp); movbu (R,a2),d0; cmp 0,d0; beq; mov d1,(..,a2); mov (8,sp),d0; mov d0,(..,a2); bra;
//   mov d1,(BuffSize1,a2); mov (8,sp),d0; mov d0,(BuffAddr1,a2)` (0x503df0cc: Size 264, the second buffer +224 / +228
//   where the byte +192 is set, else BuffAddr1 216 and BuffSize1 220); E132's rec_jpeg_exec keeps the packet in a3
//   and the buffer in d3 and has a third pair, +248 / +252 where the packet's +206 is 2 (0x503b3092, `mov a0,a3;
//   mov (152,a3),a2`; 0x503b30ea, 0x503b3186; REC_INLINE_EXEC; the lab's packet, zeroed, leaves +206 0, and what
//   sets it on the camera is not read); HeaderSize, rec_jpeg_make_header's `mov H,d0;
//   mov d0,(HeaderSize,a0)` (0x503df699: 41984 at +256); ImgAspect, rec_bracket_update's `mov 1,d0; movbu
//   d0,(ImgAspect,a3)` (0x503d6a46: 164), which the header maker reads (`movbu (ImgAspect,a0),d0`, 0x503df234); Media
//   and FileType, rec_make_file's fill of its context, `movhu (Media,a0),d0; movhu d0,(..,sp); movhu
//   (FileType,a0),d0; movhu d0,(..,sp)` (0x503d9566: 76 and 272; FileType 1 is JPG with DCF kind 1 by its tables
//   0x60911ee0 and 0x60911f08). Media2 null: this form's record path does not read it (rec_make_file takes Media
//   alone), nor RecordDevice where the record step is rec_make_file (null)
// - jpeg: exec, make_image and the header maker by their traces (0x503df01e, 0x503df122, 0x503df1d2); header H;
//   fill null (no header clear through the image engine: exec's calls are the size estimate 0x503e3bf7 and
//   0x503e3c1d, the buffer 0x503e0a4f, by Mode the encode, the work area's free 0x503e0bfa and the header maker);
//   image {record: null, addr, size}
// - context {at, dcf, fnode}, contexts null: rec_make_file keeps its file context on its own stack (84 bytes at sp +
//   28, 0x503d952d..0x503d957c: +8 the DCF block, +12 the chain write's and +28 the entry's blocks, +36 pExifParam,
//   +40 the time record, +44 HeaderSize, +48 the size, +56 / +60 this write's bytes and buffer, +68 Media, +70
//   FileType, +72 the colour space, +74 the status) and passes it to each builder in a0. The builders are the
//   whole-file recorder's (the one function with blocks of 64, 96 and 116 bytes, 0x512dd4a3: its calls after them
//   the lock 0x503df6e9, the clock read, the open 0x503df720, the reservation 0x503df8ee, the chain write
//   0x503df963, the entry 0x503dfabf and the registration 0x503dfbf1, whose three send FILECLBK's codes 0x32, 0x66
//   and 0x33 once each, to their first return); rec_make_file is the one other function that calls the open. at: the
//   registration's entry, where a0 is the context with the file's fnode; dcf: the DCF block's place in it, the
//   open's `mov 1,d0; mov (dcf,a0),a3; movhu d0,(a3)` (0x503df785: 8); fnode: `mov (24,a3),d1; mov d1,(fnode,a0)`
//   after its send (0x503df7f4: 32, the fnode the DCF block's +24 returns)
// - init: REC's module init as recFileQueue reads it (0x503d4eaa before REC_MAIN's task 0x503d4f08)
// - exif: the template's copy after its init with no cache flush, the tag table and the dates as recFileQueue reads
//   them (the copy 0x5030362b, 26320 bytes, the template 0x62667fe4); the date set in recFileQueue's third order,
//   E142's (E130 0x50305c65, time 22708, original 1785; E133 0x502f7a0b), or one more of the same instructions (E129
//   0x502d92ef, E132 0x502db5cc), EXIF_DATES_I (X, a scan of the four forms: one hit on each of the four); crop []: the header
//   maker divides by no crop area (it makes the area from ImgAspect and the image size's code, 0x503df290..)
// - clock_set, clock_read: as recFileQueue reads them (0x500de2c8, 0x500de2e8, the recorder's clock read)
// E130, E133, E129 and E132 read every part (X: their sessions record S2's file natively with them). Returns
// undefined where the image holds the E144 version's dump (E145, whose loop inlines the two as well: recFileQueue),
// no trace table or no task of this form (the E118 family); throws for a part of the task's form not found or found
// twice, and for a record step that is neither rec_make_file nor a destination record of E132's form.
const REC_ALLOC96 = [[0x80, 0x40, 0xdd], [0x80, 0x60, 0xdd], [0x80, 0x74, 0xdd]], REC_INLINE_SPAN = 0x400;
// the loop's open, record step, end and load of the shot's record; rec_jpeg_exec's buffer and results; rec_make_file's
// fill of Media and FileType
const REC_INLINE_RECV = [0xfc, 0xac, null, null, null, null, 0x9c, 0x18];
const REC_INLINE_STEP = [0xf8, 0xbe, null, 0xca, 0x09, 0x9c];
const REC_INLINE_END = [0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, 0x09, 0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, 0x14, 0xf8, 0xbd, null, 0x80, 0x3e, 0xcd, null,
  null, null, null, 0x9c, 0x88, 0x1c, 0xcd, null, null, null, null, 0x1e, 0xfa, 0xca, 0x80, 0x1f];
const REC_INLINE_SHOT = [0xf8, 0xbc, null, 0x5e, null, 0xfc, 0xe4];
// rec_jpeg_exec's keep of the file's buffer and its sets of the buffers from Size, in two forms: E130's, the packet in
// a2 and the buffer at (8,sp) (`mov d0,(8,sp); mov d0,(Addr,a2)`, 0x503df064; the set 0x503df0cc), and E132's, the
// packet in a3 and the buffer in d3 (`mov d0,(Addr,a3); mov (8,sp),a0; mov d0,d3`, 0x503b30ea), with a third pair
// where the packet's +206 is 2 (`mov (Size,a3),d1; mov d1,(12,sp); movbu (R,a3),d0; cmp 0,d0; beq; movhu (206,a3),d0;
// cmp 2,d0; beq; mov d1,(..,a3); mov d3,(..,a3); bra; movhu (206,a3),d0; cmp 2,d0; bne; mov d1,(252,a3); mov
// d3,(248,a3); bra; mov d1,(BuffSize1,a3); mov d3,(BuffAddr1,a3)`, 0x503b3186); {keep, addr: Addr's offset in it,
// buffs, size, bsize, baddr: the offsets of Size, BuffSize1 and BuffAddr1 in it}
const REC_INLINE_EXEC = [
  { keep: [0x42, 0x08, 0xfa, 0x12], addr: 4, what: 'mov d0,(8,sp); mov d0,(Addr,a2)', size: 2, bsize: 28, baddr: 34,
    buffs: [0xfa, 0x06, null, null, 0x46, null, 0xfa, 0x42, null, null, 0xa0, 0x00, 0xc8, 0x0e, 0xfa, 0x16, null, null, 0x58, 0x08,
      0xfa, 0x12, null, null, 0xca, 0x0c, 0xfa, 0x16, null, null, 0x58, 0x08, 0xfa, 0x12] },
  { keep: [0xfa, 0x13, null, null, 0x5c, 0x08, 0x83], addr: 2, what: 'mov d0,(Addr,a3); mov (8,sp),a0; mov d0,d3', size: 2, bsize: 52, baddr: 56,
    buffs: [0xfa, 0x07, null, null, 0x46, 0x0c, 0xfa, 0x43, null, null, 0xa0, 0x00, 0xc8, null, 0xfa, 0x63, null, null, 0xa0, 0x02, 0xc8, null,
      0xfa, 0x17, null, null, 0xfa, 0x1f, null, null, 0xca, null, 0xfa, 0x63, null, null, 0xa0, 0x02, 0xc9, null, 0xfa, 0x17, null, null,
      0xfa, 0x1f, null, null, 0xca, null, 0xfa, 0x17, null, null, 0xfa, 0x1f] },
];
const REC_INLINE_FILL = [0xf8, 0x60, null, 0xf8, 0x93, null, 0xfa, 0x60, null, null, 0xf8, 0x93];
// rec_file_destination_record's test of RecordDevice's bit 0 before its call of rec_make_file, `mov (K,sp),a0; movhu
// (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0` (E132 0x503ad015), K where it keeps the field's address, `mov a0,(K,sp)`
// within REC_DEST_KEEP bytes of `mov RD,a0; add a3,a0; mov 0,a1` (0x503acf26, 0x503acf30)
const REC_DEST_BIT0 = [0x5c, null, 0xf0, 0x60, 0xf8, 0xe0, 0x01, 0xa0, 0x01, 0xc9, null, 0x9c], REC_DEST_KEEP = 16;
// the EXIF set's date formatting in this version's two orders (the first is recFileQueue's third, E142's): `add DTO,a2;
// add TIME,d0; mov d0,(12,sp); mov a2,a0; mov d0,a1` (E130 0x50305c65) and `add DTO,a2; mov a2,a0; add TIME,d0; mov
// d0,(12,sp); mov d0,a1` (E129 0x502d92ef), then `mov CODE,d0` and the call
const EXIF_DATES_I = [
  { pat: [0xfa, 0xd2, null, null, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0x98, 0xf1, 0xe1, 0x2c, null, null], time: 6, code: 14 },
  { pat: [0xfa, 0xd2, null, null, 0x98, 0xfa, 0xc0, null, null, 0x42, 0x0c, 0xf1, 0xe1, 0x2c, null, null], time: 7, code: 14 },
];
export function recFileInline(img, kcb) {
  const rule = 'recFileInline', D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8;
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  // the instructions of the function from `from` to its first return (calls stepped over), and its calls
  const walk = (from, span = REC_DUMP_SPAN) => { const v = []; for (let p = from; p < from + span && !isRet(img, p); p = step(p)) v.push(p); return v; };
  const callsIn = (v) => v.filter((p) => callAt(img, p)).map((p) => ({ at: p, ...callAt(img, p) }));
  const hits = (v, pat) => v.filter((p) => bytesAt(img, p, pat));
  // the one hit of a form in a function's instructions, or a throw that names it
  const one = (v, pat, what) => {
    const at = hits(v, pat);
    if (at.length !== 1) throw new Error(`${rule}: ${at.length} ${what}${at.length ? ` (${at.map(D).join(', ')})` : ''}, want one`);
    return at[0];
  };
  if (hasString(img, REC_DUMP_FIELD)) return undefined;
  const scan = recTraceScan(img, rule);
  if (scan === null) return undefined;
  const sites = (name, kind) => { const id = scan.ids.get(name); return id === undefined ? [] : scan.traces.get(`${kind}:${id - 1}`) ?? []; };
  const traced = (name, kind) => {
    const fn = recTraced(img, scan, rule, name, kind);
    if (fn === undefined) throw new Error(`${rule}: no function holds the trace of "${name}" (kind 0x${kind.toString(16)})`);
    return fn;
  };
  // the task: the static task whose own code holds the start's and the finish's traces
  const starts = sites('rec_file_start_process', REC_ENTRY_TRACE), finishes = sites('rec_file_finish_process', REC_ENTRY_TRACE);
  const tasks = [];
  for (const row of taskRows(img, kcb, rule)) {
    const e = row.entry - 0x50000000;
    if (e < 0 || e >= img.length) continue;
    const body = walk(e, REC_INLINE_SPAN), at = new Set(body);
    const s = starts.filter((t) => at.has(t)), f = finishes.filter((t) => at.has(t));
    if (s.length || f.length) tasks.push({ row, e, body, s, f });
  }
  if (!tasks.length) return undefined;
  if (tasks.length > 1 || tasks[0].s.length !== 1 || tasks[0].f.length !== 1 || starts.length !== 1 || finishes.length !== 1) {
    throw new Error(`${rule}: ${tasks.length} static tasks hold ${starts.length} start and ${finishes.length} finish traces (${tasks.map((t) => D(t.e)).join(', ')}), want one task with one of each`);
  }
  const [{ row, e, body, f: [finish] }] = tasks, calls = callsIn(body), recv = calls[0];
  const pk = body.findIndex((p) => img[p] === 0x3f && img[p + 1] === 0x23);
  if (!recv || pk < 0 || body[pk] > recv.at || !bytesAt(img, recv.at - 8, REC_INLINE_RECV)) {
    throw new Error(`${rule}: REC_FILE's task ${D(e)} does not keep its packet at sp + P in a3 and open with \`movhu (Q),d0; mov a3,a0; exth d0; call\``);
  }
  const P = img[body[pk] + 2], Q = u32(img, recv.at - 6);
  // the record step: the last call before the finish's trace, its status kept
  const rc = calls.filter((c) => c.at < finish).pop();
  if (!rc || img[rc.at + rc.len] !== 0x82 || !bytesAt(img, rc.at - 6, REC_INLINE_STEP)) throw new Error(`${rule}: REC_FILE's task ${D(e)} has no record step \`movhu (Status + P,sp),d2; bra; mov a3,a0; call; mov d0,d2\` before its finish trace ${D(finish)}`);
  const Status = img[rc.at - 4] - P, handled = rc.at + rc.len;
  // the whole-file recorder's builders; the record step is rec_make_file, the one other function that calls its open
  const recs = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    if (!bytesAt(img, o, REC_ALLOC96[0])) continue;
    let p = o;
    for (const pat of REC_ALLOC96.slice(1)) {
      let q = -1;
      for (let k = p + 3; k < p + REC_ALLOC_GAP && q < 0; k++) if (bytesAt(img, k, pat)) q = k;
      p = q;
      if (p < 0) break;
    }
    if (p < 0) continue;
    const cs = [];
    for (let q = p + 2; q < p + REC_SPAN && cs.length < REC_CALLS; q = step(q)) { const c = callAt(img, q); if (c) cs.push({ at: q, to: c.to }); }
    recs.push({ at: o, calls: cs });
  }
  if (recs.length !== 1 || recs[0].calls.length < REC_CALLS) throw new Error(`${rule}: ${recs.length} whole-file recorders with blocks of 64, 96 and 116 bytes (${recs.map((r) => D(r.at)).join(', ')}), want one that makes ${REC_CALLS} calls after them`);
  const [, , clock, open, , , entry, register] = recs[0].calls, c = STORAGE_LIB.rec.codes;
  for (const [fn, code, what] of [[open, c.open, 'open'], [entry, c.entry, 'entry'], [register, c.register, 'registration']]) {
    const sends = walk(fn.to, REC_INLINE_SPAN).filter((o) => img[o] === 0x85 && img[o + 1] === code && (callAt(img, o + 2) || (img[o + 2] === 0x18 && callAt(img, o + 3)))).length;
    if (sends !== 1) throw new Error(`${rule}: the recorder's ${what} ${D(fn.to)} sends code 0x${code.toString(16)} ${sends} times to its first return, want once`);
  }
  const opens = callsTo(img, open.to).filter((p) => p !== open.at), mk = opens.length === 1 ? entryOf(img, opens[0], REC_INLINE_SPAN) : undefined;
  if (mk === undefined) throw new Error(`${rule}: ${opens.length} calls of the recorder's open ${D(open.to)} outside the recorder, want one in a called function (rec_make_file)`);
  // the record step: rec_make_file, or (E132's) rec_file_destination_record, the function of its trace, which takes
  // the packet in a3 and RecordDevice's address first, `mov a0,a3; .. mov RD,a0; add a3,a0`, keeps it at (16,sp) and
  // calls rec_make_file for its bit 0, `mov (16,sp),a0; movhu (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call MK`
  let RecordDevice = null;
  if (rc.to !== mk) {
    const dest = recTraced(img, scan, rule, 'rec_file_destination_record', 0x3101), dw = dest === rc.to ? walk(dest, REC_INLINE_SPAN) : [];
    const rd = dw.find((p) => img[p] === 0x90 && bytesAt(img, p + 2, [0xf1, 0x7c, 0x95, 0x00]));
    // (the call after the test, past the function's early return: the one call of rec_make_file in its span)
    const bit0 = callsTo(img, mk).filter((p) => p > dest && p < dest + REC_INLINE_SPAN && bytesAt(img, p - REC_DEST_BIT0.length, REC_DEST_BIT0));
    const kept = rd === undefined ? undefined : dw.find((p) => p > rd && p < rd + REC_DEST_KEEP && img[p] === 0x43);
    if (dest !== rc.to || img[dest] !== 0x93 || kept === undefined || bit0.length !== 1 || img[bit0[0] - REC_DEST_BIT0.length + 1] !== img[kept + 1]) {
      throw new Error(`${rule}: REC_FILE's record step ${D(rc.to)} is neither rec_make_file ${D(mk)} nor a rec_file_destination_record that keeps RecordDevice's address and calls it for its bit 0`);
    }
    RecordDevice = img[rd + 1];
  }
  const mf = walk(mk);
  // the loop's end: Free, the reply
  const end = one(body, REC_INLINE_END, `ends of REC_FILE's loop ${D(e)} (Free's and Dst's tests, the reply)`);
  const Free = img[end + 2] - P, Mode = img[end + 16] - P, replyFn = callAt(img, end + 27).to, replyFrom = end + 32;
  if (traced('REC post_msg_main', 0x1101) !== replyFn) throw new Error(`${rule}: REC_FILE's reply ${D(replyFn)} is not the function of the "REC post_msg_main" trace`);
  // the size a send or receive passes the kernel with its file name: `mov SIZE,d1; mov FILE,a1`, one in the function
  const sizeIn = (fn, what) => {
    const v = walk(fn, REC_FN_SPAN), names = v.filter((p) => img[p] === 0xfc && img[p + 1] === 0xdd);
    const sizes = names.map((p) => (img[p - 3] === 0x2d ? p - 3 : bytesAt(img, p - 2, [0x81, 0x88]) ? v.filter((q) => q < p && bytesAt(img, q, [0x2c, null, null, 0x42, 0x08])).pop() : undefined));
    if (sizes.length !== 1 || sizes[0] === undefined) throw new Error(`${rule}: ${sizes.length} sizes with a file name in ${what} ${D(fn)}, want one`);
    return s16(sizes[0] + 1);
  };
  const size = sizeIn(recv.to, "REC_FILE's receive"), post = traced('REC post_msg', REC_POST_TRACE);
  if (sizeIn(post, 'the post') !== size) throw new Error(`${rule}: the post ${D(post)} sends another size than REC_FILE's receive (${size})`);
  const last = body[body.length - 1];
  const posts = halfLoads(img, Q).filter((p) => p < e || p > last).filter((p) => {
    let q = p, c = null;
    for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q);
    return c?.to === post;
  });
  if (!posts.length) throw new Error(`${rule}: no post of REC_FILE's queue ${h8(Q)} through ${D(post)} outside its task`);
  const ht = one(walk(recv.to, REC_FN_SPAN), [0xfa, 0x06, null, null, 0xcd], `reads of the shot's handle before a call in REC_FILE's receive ${D(recv.to)}`);
  // REC's module init: `mov 8191,d0; ret` right before the function of the "rec_main" trace
  const mainTrace = sites(REC_TRACE_NEXT, 0x1000);
  let init;
  for (const t of mainTrace) for (let p = t; p > t - REC_FN_SPAN && init === undefined; p--) if (bytesAt(img, p - 6, [0x2c, 0xff, 0x1f]) && isRet(img, p - 3) && runsTo(img, p, t)) init = entryOf(img, p - 6, REC_FN_SPAN);
  if (mainTrace.length !== 1 || init === undefined) throw new Error(`${rule}: ${mainTrace.length} "rec_main" traces, no REC module init ending right before its function`);
  // rec_jpeg_exec: the packet's shot record and Mode, the buffer, the results; the header maker's HeaderSize
  const exec = traced('rec_jpeg_exec', REC_ENTRY_TRACE), make = traced('rec_jpeg_make_image', REC_ENTRY_TRACE), header = traced('rec_jpeg_make_header', REC_ENTRY_TRACE);
  const ex = walk(exec), hd = walk(header);
  if (!bytesAt(img, finish - 5, REC_INLINE_SHOT) || img[finish - 3] - P !== Mode) throw new Error(`${rule}: REC_FILE's finish trace ${D(finish)} does not follow \`movhu (Mode + P,sp),d0; mov (pExifParam + P,sp),a2\` with the loop's Mode (+${Mode})`);
  const pExifParam = img[finish - 1] - P, first = callsIn(ex)[0]?.at ?? exec;
  // (E130's form keeps the packet in a2, E132's in a3: REC_INLINE_EXEC)
  const takes = ex.filter((p) => p < first && ((img[p] === 0x92 && ((bytesAt(img, p + 1, [0xfa, 0x2e]) && s16(p + 3) === pExifParam) || bytesAt(img, p + 1, [0x90, pExifParam, 0xf1, 0x78])))
    || (img[p] === 0x93 && bytesAt(img, p + 1, [0xfa, 0x2b]) && s16(p + 3) === pExifParam)));
  if (takes.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} does not take the shot's record from the packet's +${pExifParam} (\`mov a0,a2\`, then \`mov (d16,a2),a3\` or \`mov imm8,a0; add a2,a0\`; or \`mov a0,a3; mov (d16,a3),a2\`) before its first call`);
  if (!callsIn(ex).some((c) => c.to === make) || !callsIn(ex).some((c) => c.to === header)) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} does not call rec_jpeg_make_image ${D(make)} and rec_jpeg_make_header ${D(header)}`);
  const xf = REC_INLINE_EXEC[img[takes[0]] === 0x92 ? 0 : 1];
  const keep = one(ex, xf.keep, `keeps of the file's buffer \`${xf.what}\` in rec_jpeg_exec ${D(exec)}`);
  const bf = one(ex, xf.buffs, `sets of the buffers from Size in rec_jpeg_exec ${D(exec)}`);
  const hs = one(hd.filter((p) => img[p] === 0xfc && img[p + 1] === 0xcc && u32(img, p + 2) < 0x10000 && bytesAt(img, p + 6, [0xfa, 0x10])), [0xfc], `stores of HeaderSize in rec_jpeg_make_header ${D(header)}`);
  const ia = one(walk(traced('rec_bracket_update', REC_ENTRY_TRACE)), [0x80, 0x01, 0xfa, 0x53], 'sets of ImgAspect to 1 in rec_bracket_update');
  const ImgAspect = s16(ia + 4);
  if (!hits(hd, [0xfa, 0x40, ImgAspect & 0xff, ImgAspect >> 8]).length) throw new Error(`${rule}: rec_jpeg_make_header ${D(header)} does not read ImgAspect (+${ImgAspect})`);
  const fl = one(mf, REC_INLINE_FILL, `fills of the file context's Media and FileType in rec_make_file ${D(mk)}`);
  if (img[fl + 12] !== img[fl + 5] + 2) throw new Error(`${rule}: rec_make_file ${D(mk)} does not store FileType right after Media in its context`);
  const ob = walk(open.to, REC_INLINE_SPAN);
  const dcf = one(ob, [0x80, 0x01, 0xf8, 0x2c, null, 0xf0, 0x73], `sets of the DCF block's op through the context in the open ${D(open.to)}`);
  const fn = one(ob, [0xf8, 0x07, 0x18, 0xf8, 0x14], `stores of the DCF block's fnode in the context in the open ${D(open.to)}`);
  // the EXIF module: the template's copy right after its init's return, no cache flush before it; the dates; the tags
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const cp = o - 1, t = u32(img, cp + 2);
    if (!bytesAt(img, cp, EXIF_COPY) || !bytesAt(img, cp - 3, [0xdf, 0x00, 0x04]) || callAt(img, cp - 10)?.len === 7) continue;
    const inner = entryOf(img, cp - 3, REC_FN_SPAN);
    if (inner !== undefined && bytesAt(img, inner, [0xfc, 0xdc, ...le32(t)]) && bytesAt(img, inner - EXIF_INIT.length, EXIF_INIT)) copies.push({ cp, t, init: inner - EXIF_INIT.length });
  }
  const dts = [];
  for (let o = img.indexOf(0xfa); o >= 0; o = img.indexOf(0xfa, o + 1)) {
    for (const form of EXIF_DATES_I) if (bytesAt(img, o, form.pat) && callAt(img, o + form.pat.length)) dts.push({ o, form });
  }
  if (copies.length !== 1 || dts.length !== 1) throw new Error(`${rule}: ${copies.length} EXIF template copies after an init without a cache flush and ${dts.length} date sets of this version's forms, want one each`);
  const [{ cp: copy, t: template, init: exifInit }] = copies, [{ o: dt, form }] = dts, fmt = callAt(img, dt + form.pat.length);
  const c1 = dt + form.pat.length + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) throw new Error(`${rule}: the date set ${D(dt)} does not copy its date twice`);
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + form.code), copy: 0x50000000 + callAt(img, c1 + 7).to, original: u16(dt + 2), created: u16(c1 + 5), modified: u16(c2 + 5) };
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) throw new Error(`${rule}: ${dtTag.length} EXIF DateTime tag entries, want one`);
  const tag = new Map();
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) if (!tag.has(u16(o))) tag.set(u16(o), u32(img, o + 8));
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110, 0xa404].every((t) => tag.has(t))) throw new Error(`${rule}: the EXIF tag table ${D(lo)} does not hold the date set's dates`);
  // the camera's clock setting and its clock read, the one the recorder calls
  const unset = oneAt(img, CLOCK_UNSET_RET, rule, 'clock settings'), clockRead = unset === null ? -1 : unset + CLOCK_UNSET_RET.length + 2;
  const set = unset !== null && callAt(img, clockRead) ? entryOf(img, unset, REC_FN_SPAN) : undefined;
  if (set === undefined || clock.to !== clockRead) throw new Error(`${rule}: no clock setting ending \`mov 10499,d0; movhu d0,(8,a2); ret\` before the recorder's clock read ${D(clock.to)}`);
  const fields = { pExifParam, HandleTarget: s16(ht + 2), BuffAddr1: s16(bf + xf.baddr), BuffSize1: s16(bf + xf.bsize), HeaderSize: s16(hs + 8), Status, Mode,
    Media: img[fl + 2], Media2: null, RecordDevice, ImgAspect, Free, FileType: s16(fl + 8) };
  for (const [name, at] of Object.entries(fields)) if (at !== null && (at < 0 || at + REC_FIELDS[name] > size)) throw new Error(`${rule}: ${name} (+${at}) does not lie in the ${size}-byte packet`);
  return {
    exif: {
      init: 0x50000000 + exifInit, cflush: null, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4,
      time: u16(dt + form.time), date, tags: { make: tag.get(0x010f), model: tag.get(0x0110), zoom: tag.get(0xa404) }, crop: [],
    },
    init: 0x50000000 + init,
    task: { id: row.id, entry: row.entry, flag: null, queue: Q, handled: 0x50000000 + handled },
    packet: { size, post: 0x50000000 + post, fields },
    jpeg: { exec: 0x50000000 + exec, make_image: 0x50000000 + make, header: u32(img, hs + 2), fill: null, fill_return: null, image: { record: null, addr: s16(keep + xf.addr), size: s16(bf + xf.size) } },
    contexts: null, context: { at: 0x50000000 + register.to, dcf: img[dcf + 4], fnode: img[fn + 5] },
    reply: { fn: 0x50000000 + replyFn, from: 0x50000000 + replyFrom },
    clock_set: 0x50000000 + set, clock_read: 0x50000000 + clockRead,
  };
}
// The E118 family's REC header maker (recFileFrame's part of fact 'rec_file', below; docs/model-survey.md findings 102
// to 104): REC_IMAGE's header maker of an older REC version than E143's, whose packet has no dump (no "pExifParam " in
// the image) and whose REC_FILE receives in another form than recFile's (no load of "rec_file.c", finding 93; rec.c
// has a 216-byte receive, 0x5050bbec with eight callers, of which recFileFrame reads REC_FILE's). D on E122 unless
// tagged:
// - REC's functions by their traces, as recFile reads them (the table {"ERROR TRACE ID", 1}, {"rec_main", 2}, E122
//   0x5061cde8, 165 names; a trace `or 0x31000000,d0; ...; mov (id - 1) << 16 | line,d1`): exec, the traced
//   rec_jpeg_exec that calls the traced rec_jpeg_make_image (E122 0x50515ab1, its call 0x50515b4f to 0x50515c18);
//   make_header, the traced rec_jpeg_make_header that exec calls (0x50515b67 -> 0x50515cbb, where the encode left the
//   packet's +14 0). E118 traces rec_jpeg_make_header in two functions and E120 rec_jpeg_exec and rec_jpeg_make_header
//   in two each; the second of each traces to another trace function, with a string in a0 (E120 0x504c15d8 ->
//   0x504b9a22, E118 0x504e732e; what they are, ?), so the calls tell them apart, not the traces (X)
// - packet.fields: rec_jpeg_exec opens `mov a0,a3; mov (P,a3),d3; mov M,a2; add a0,a2; movhu (a2),d0`, pExifParam P,
//   the shot's EXIF parameter block (124 on E122, 188 on E118 and E120), and Mode M (68), which rec_make_image
//   dispatches on (0x50510ca8: 4097 to rec_make_image_exec 0x50510d0e, which calls rec_jpeg_exec at 0x50510da6); it
//   keeps the file's buffer from REC's pool (0x50517600) at Addr, `mov d0,(8,sp); mov d0,(B,a3)` (200; 264), which the
//   header maker loads, `mov (S,sp),a0; mov (B,a0),d0`, and HeaderSize, the header maker's `mov H,d0; mov d0,(F,a0)`
//   (196; 260). The names are E143's for the same uses (I: no dump names them here). size, the bytes REC's post sends
//   (the function of the "REC post_msg_main" trace, `mov SIZE,d1; mov "rec.c",a1; call`: 216 on E122, 0x5050bcaf; 280
//   on E118 and E120)
// - jpeg.header: H (41984 on the three), after which the header maker writes SOI and APP1's head to the buffer, `mov
//   0xd8ff,d0; movhu d0,(a0)`, 0xe1ff at +2, the length 41982 at +4 and "Exif\0\0" (0x5051623c..0x5051626d), then has
//   the EXIF module's serializer write the TIFF data at +12 (0x5052b526, the port's place of E143's 0x50429935, X)
// - exif: the EXIF module's init `call; clr d0; ret` (0x5052b4d9), the template's init right after it, which loads the
//   template T into a0 first (`mov T,a0`, 0x5052b4e2; it ends in three stores, without E143's cache flush), and the
//   template's copy right after that one's ret, `mov T,a1; mov -N,d1; setlb; mov (a1),d0; inc4 a1; mov d0,(a0); inc4
//   a0; inc d1; lne; retf` (0x5052b50b; size 4N: 22080 on E122, 20084 on E118, 20004 on E120); the EXIF set's dates,
//   `mov (8,sp),a2; mov (8,sp),a3; add DTO,a2; add TIME,a3; mov a2,a0; mov a3,a1; mov CODE,d0; call FORMAT`
//   (0x5052dcff: the time record TIME 18404, E118 18340, E120 18284; CODE 0x4200, DateTimeOriginal 2313), then DTO
//   copied twice as E143's (CreateDate 2333, DateTime 1364); tags: Make's and Model's offsets in the EXIF tag table
//   (as recFile reads it: 1480 and 1504 on the three), whose three dates must be the date set's
// - clock: the camera's clock setting, the one function of the image that ends `mov 10499,d0; movhu d0,(8,a2); ret`
//   (E122 0x50167f55; E143's 0x5012b7a7 ends so), and the clock read right after it (0x50167f73, the port's place of
//   E143's 0x5012b7cd, X: one such end on each of the three)
// Found on E122, E118 and E120, none on the other 16 images (X). Returns undefined where no traced rec_jpeg_exec of
// that opening calls rec_jpeg_make_image; throws where one does and a part after it is not found, or found twice.
const REC_HDR_OPEN = [[0x93, 0xf8, 0x0f], [0x93, 0xfa, 0x0f]];       // mov a0,a3; mov (d8 / d16,a3),d3
const REC_HDR_SIZE = [0xfc, 0xcc, null, null, 0x00, 0x00, 0xfa, 0x10];   // mov H,d0 (H below 0x10000); mov d0,(d16,a0)
const REC_HDR_SOI = [0xfc, 0xcc, 0xff, 0xd8, 0x00, 0x00, 0xf0, 0x70], REC_HDR_APP1 = [0xfc, 0xcc, 0xff, 0xe1, 0x00, 0x00, 0xf8, 0x70, 0x02];
const EXIF_DATES_OLD = [0x5e, null, 0x5f, null, 0xfa, 0xd2, null, null, 0xfa, 0xd3, null, null, 0x98, 0x9d, 0x2c, null, null, 0xdd];
const CLOCK_SET_END = [0x2c, 0x03, 0x29, 0xf8, 0x72, 0x08];
const REC_HDR_SPAN = 0x700, REC_HDR_POST_SPAN = 0x60, REC_HDR_TEMPLATE_SPAN = 0x40;
export function recHeader(img) {
  const rule = 'recHeader', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const body = (fn, span = REC_HDR_SPAN) => { const at = []; for (let p = fn; p < fn + span && !isRet(img, p); p = step(p)) at.push(p); return at; };
  const calls = (fn) => body(fn).map((p) => callAt(img, p) && { at: p, to: callAt(img, p).to }).filter(Boolean);
  // REC's trace table, and the functions that hold each name's trace of a kind
  const heads = findString(img, REC_TRACE_HEAD, { nul: true, after: true }).flatMap((o) => wordsOf(img, (base + o) >>> 0))
    .filter((p) => u32(img, p + 4) === 1 && text(u32(img, p + 8) - base) === REC_TRACE_NEXT && u32(img, p + 12) === 2);
  if (heads.length > 1) throw new Error(`${rule}: ${heads.length} trace tables (${heads.map(D).join(', ')}), want one`);
  if (!heads.length) return undefined;
  const ids = new Map();
  for (let p = heads[0]; ; p += 8) {
    const a = u32(img, p) - base, id = u32(img, p + 4);
    if (a < 0 || a >= img.length || id === 0 || id > 0xffff || !/^[ -~]+$/.test(text(a))) break;
    ids.set(text(a), id);
  }
  const traced = (name, kind) => {
    const id = ids.get(name), out = new Set();
    if (id === undefined) return out;
    const pat = [0xfc, 0xcd, (id - 1) & 0xff, (id - 1) >> 8];
    for (let o = img.indexOf(0xe4); o >= 0; o = img.indexOf(0xe4, o + 1)) {
      const t = o - 1;
      if (img[t] !== 0xfc || img[t + 2] || img[t + 3] || u16(t + 4) !== kind) continue;
      for (let q = t + 6; q < t + REC_TRACE_GAP; q++) if (img[q] === 0xfc && img[q + 1] === 0xcd) { if (bytesAt(img, q + 4, pat.slice(2))) out.add(entryOf(img, t, REC_FN_SPAN)); break; }
    }
    return out;
  };
  const makes = [...traced('rec_jpeg_make_image', REC_ENTRY_TRACE)].filter((e) => e !== undefined);
  const execs = [...traced('rec_jpeg_exec', REC_ENTRY_TRACE)].filter((e) => e !== undefined && REC_HDR_OPEN.some((o) => bytesAt(img, e, o))
    && calls(e).some((c) => makes.includes(c.to)));
  if (execs.length > 1) throw new Error(`${rule}: ${execs.length} traced rec_jpeg_exec of the family's opening call rec_jpeg_make_image (${execs.map(D).join(', ')}), want one`);
  if (!execs.length) return undefined;
  const [exec] = execs, wide = img[exec + 1] === 0xfa, pParam = wide ? s16(exec + 3) : img[exec + 3] << 24 >> 24, m = exec + (wide ? 5 : 4);
  if (!bytesAt(img, m, [0x9a, null, 0xf1, 0x72, 0xf0, 0x62])) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} does not take Mode as \`mov M,a2; add a0,a2; movhu (a2),d0\` at ${D(m)}`);
  const pMode = img[m + 1] << 24 >> 24, make = calls(exec).find((c) => makes.includes(c.to)).to;
  const keep = body(exec).filter((p) => bytesAt(img, p, [0x42, 0x08, 0xfa, 0x13]));
  if (keep.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} keeps ${keep.length} results as \`mov d0,(8,sp); mov d0,(B,a3)\`, want one (the buffer)`);
  const pAddr = s16(keep[0] + 4);
  // the header maker: the traced rec_jpeg_make_header exec calls; its buffer, HeaderSize, SOI and APP1's head
  const headerFns = traced('rec_jpeg_make_header', REC_ENTRY_TRACE), mh = calls(exec).filter((c) => headerFns.has(c.to));
  if (mh.length !== 1) throw new Error(`${rule}: rec_jpeg_exec ${D(exec)} calls ${mh.length} traced rec_jpeg_make_header, want one`);
  const hdr = mh[0].to, hb = body(hdr);
  const sizes = hb.filter((p) => bytesAt(img, p, REC_HDR_SIZE)), sois = hb.filter((p) => bytesAt(img, p, REC_HDR_SOI));
  const bufs = hb.filter((p) => img[p] === 0x5c && bytesAt(img, p + 2, [0xfa, 0x00]) && s16(p + 4) === pAddr);
  const param = hb.slice(0, 4).some((p) => (bytesAt(img, p, [0xf1, 0xd0, 0x28]) && img[p + 3] << 24 >> 24 === pParam) || (bytesAt(img, p, [0xf1, 0xd0, 0xfa, 0xc0]) && s16(p + 4) === pParam));
  const app1 = sois.length === 1 && hb.some((p) => p > sois[0] && p < sois[0] + REC_TRACE_GAP && bytesAt(img, p, REC_HDR_APP1));
  if (sizes.length !== 1 || sois.length !== 1 || !app1 || !bufs.length || !param) {
    throw new Error(`${rule}: the header maker ${D(hdr)}: ${sizes.length} HeaderSize stores, ${sois.length} SOI writes${sois.length === 1 ? ` (APP1's head ${app1 ? '' : 'not '}after it)` : ''}, ${bufs.length} loads of Addr (+${pAddr}), the EXIF parameters ${param ? '' : 'not '}from +${pParam}`);
  }
  const header = u32(img, sizes[0] + 2), pHeader = s16(sizes[0] + 8);
  // the packet's size: what REC's post sends
  const posts = [...traced('REC post_msg_main', REC_POST_TRACE)];
  if (posts.length !== 1 || posts[0] === undefined) throw new Error(`${rule}: the trace of "REC post_msg_main" in ${posts.length} functions, want one`);
  const sends = body(posts[0], REC_HDR_POST_SPAN * 4).filter((p) => img[p] === 0x2d && bytesAt(img, p + 3, [0xfc, 0xdd]) && callAt(img, p + 9) && /\.c$/.test(text(u32(img, p + 5) - base)));
  if (sends.length !== 1) throw new Error(`${rule}: REC's post ${D(posts[0])} sends ${sends.length} times with \`mov SIZE,d1; mov FILE,a1; call\`, want once`);
  const size = s16(sends[0] + 1);
  if (Math.max(pParam + 4, pMode + 2, pAddr + 4, pHeader + 4) > size) throw new Error(`${rule}: the packet's fields (+${pParam}, +${pMode}, +${pAddr}, +${pHeader}) do not lie in its ${size} bytes`);
  // the EXIF module: its init, the template's init right after it, the template's copy right after that
  const copies = [];
  for (let o = img.indexOf(0xdd); o >= 0; o = img.indexOf(0xdd, o + 1)) {
    const c = o - 1, t = u32(img, c + 2);
    if (!bytesAt(img, c, EXIF_COPY) || !bytesAt(img, c - 3, [0xdf, 0x00, 0x04])) continue;
    const init = [...Array(REC_HDR_TEMPLATE_SPAN).keys()].map((k) => c - 3 - k).find((e) => bytesAt(img, e - EXIF_INIT.length, EXIF_INIT) && bytesAt(img, e, [0xfc, 0xdc, ...le32(t)]) && runsTo(img, e, c - 3));
    if (init !== undefined) copies.push({ c, t, init: init - EXIF_INIT.length });
  }
  if (copies.length !== 1) throw new Error(`${rule}: ${copies.length} EXIF template copies right after a template init that loads the template, want one`);
  const [{ c: copy, t: template, init: exifInit }] = copies;
  const dt = oneAt(img, EXIF_DATES_OLD, rule, 'EXIF date sets of the family\'s form');
  if (dt === null) throw new Error(`${rule}: no EXIF date set of the family's form`);
  const fmt = callAt(img, dt + 17), c1 = dt + 17 + fmt.len, c2 = c1 + EXIF_DATE_COPY.length + 6;
  if (!bytesAt(img, c1, EXIF_DATE_COPY) || !bytesAt(img, c2, EXIF_DATE_COPY) || callAt(img, c1 + 7).to !== callAt(img, c2 + 7).to) throw new Error(`${rule}: the EXIF date set ${D(dt)} is not followed by its two copies`);
  const date = { format: 0x50000000 + fmt.to, code: u16(dt + 15), copy: 0x50000000 + callAt(img, c1 + 7).to, original: s16(dt + 6), created: s16(c1 + 5), modified: s16(c2 + 5) };
  const time = s16(dt + 10);
  const dtTag = [];
  for (let o = img.indexOf(0x32); o >= 0; o = img.indexOf(0x32, o + 1)) if (bytesAt(img, o, [0x32, 0x01, 0x02, 0x00, 20, 0, 0, 0])) dtTag.push(o);
  if (dtTag.length !== 1) throw new Error(`${rule}: ${dtTag.length} EXIF tag tables' DateTime, want one`);
  const tag = new Map();
  let lo = dtTag[0];
  while (EXIF_TAG_TYPES.has(u16(lo - 10)) && dtTag[0] - lo < REC_TAG_SPAN * 12) lo -= 12;
  for (let o = lo; EXIF_TAG_TYPES.has(u16(o + 2)) && o - lo < REC_TAG_SPAN * 12; o += 12) if (!tag.has(u16(o))) tag.set(u16(o), u32(img, o + 8));
  if (tag.get(0x0132) !== date.modified || tag.get(0x9003) !== date.original || tag.get(0x9004) !== date.created || ![0x010f, 0x0110].every((t) => tag.has(t))) {
    throw new Error(`${rule}: the EXIF tag table's dates (${[0x0132, 0x9003, 0x9004].map((t) => tag.get(t)).join(', ')}) are not the date set's (${date.modified}, ${date.original}, ${date.created}), or it has no Make or Model`);
  }
  // the camera's clock setting and its clock read right after it
  const ends = [];
  for (let o = img.indexOf(0x2c); o >= 0; o = img.indexOf(0x2c, o + 1)) if (bytesAt(img, o, CLOCK_SET_END) && isRet(img, o + 6)) ends.push(o);
  if (ends.length !== 1) throw new Error(`${rule}: ${ends.length} clock settings' ends (\`mov 10499,d0; movhu d0,(8,a2); ret\`), want one`);
  const read = ends[0] + 9, set = entryOf(img, ends[0], REC_FN_SPAN);
  if (set === undefined || !callAt(img, read) || !isRet(img, read + callAt(img, read).len)) throw new Error(`${rule}: the clock setting's end ${D(ends[0])} has no entry, or no clock read (a call and a return) right after it`);
  return {
    exif: { init: 0x50000000 + exifInit, template, copy: 0x50000000 + copy, size: -s16(copy + 7) * 4, time, date, tags: { make: tag.get(0x010f), model: tag.get(0x0110) } },
    clock: { set: 0x50000000 + set, read: 0x50000000 + read },
    packet: { size, fields: { pExifParam: pParam, Mode: pMode, Addr: pAddr, HeaderSize: pHeader } },
    jpeg: { exec: 0x50000000 + exec, make_image: 0x50000000 + make, make_header: 0x50000000 + hdr, header },
  };
}
// The E118 family's REC_FILE task (fact 'rec_file' in recFile's shape, src/lab/rec.mjs; docs/model-survey.md findings
// 143 to 145), read where recHeader reads the family's header maker (its exif, clock, jpeg and the packet's
// pExifParam, Mode, Addr and HeaderSize are that rule's), at the port's place of E143's CPU 0 kcb. The family's REC is
// neither recFile's version (no "rec_file.c" receive, no flag) nor recFileQueue's (no packet dump, no "REC post_msg"
// trace, no static file context): REC_FILE keeps the packet on its task's stack and rec_file_record its file context
// in its own frame. D on E122 unless tagged (E118 and E120: X, the rule; their forms differ where said):
// - packet.size, the receive: REC's receive wrapper, `mov a0,a2; mov -1,d1; mov d1,(4,sp); mov LINE,d1; mov d1,(8,sp);
//   mov SIZE,d1; mov "rec.c",a1; call` (0x5050bbec: SIZE 216, recHeader's packet.size; REC's queue read below it
//   0x5051869e), one such function, which then tests the shot's abort word, `mov (HandleTarget,a2),d1; udfu01
//   N,d0` (0x5050bc20: the table 0x618b9be4 by the packet's +12 and HandleTarget - 1, so HandleTarget is from 1; N
//   320, a row of 40 shots, on E118 and E120 224)
// - task {id, entry, queue, handled}: the static task (taskRows) that opens `movm [d2,a2],(sp); add -N,sp; mov sp,a2;
//   inc4 a2` (E120 `add 8,a2`: the packet at sp + 4, E120 sp + 8) `; movhu (Q),d0; mov a2,a0; exth d0; call RECEIVE`
//   (33, 0x5050ff06; Q 0x60041136, the word of the queue the object-name table names REC_EXEC_FILE, 78, X) and whose
//   record step reaches the DCF open's builder within REC_FRAME_REACH calls. Its loop: `movhu (Mode,sp),d1; mov 60,d0;
//   call` (0x5051062a: a note of the running task), on E118 rec_file_start_process (0x504f70fd), then `movhu
//   (NoRecord,sp),d0; cmp 1,d0; bne L`: 1 frees the buffers and takes the packet's Status (`movhu (Status,sp),d2`),
//   else L: `mov a2,a0; call RECORD; mov d0,d2` (handled: that `mov`, d0 the status; RECORD rec_make_file 0x5050ff88,
//   on E118 rec_file_destination_record 0x504f6bae, which calls it); rec_file_finish_process (0x50510583; none on
//   E120); then the reply's test, `movhu (Free,sp),d1; cmp 0,d1; bne R; movhu (Dst,sp),d1; cmp 0,d1; bne SKIP; R:
//   movhu (Mode,sp),d1; mov 62,d0; call; mov a2,a0; mov d2,d0; exthu d0; call REPLY` (0x5050ff4b: the reply unless
//   Free is 0 and Dst is not; the names E143's for the same uses, I: E143's REC_FILE tests Free alone, 0x5053f3a5, and
//   its rec_bracket_update the word at Dst's place with Mode 4097 as the family's does, 0x5053b42f and 0x5050d14c);
//   the loop ends on a status of 8064 to 8191
// - reply {fn, from}: REPLY, REC's reply to the packet's ObjResponse, `mov (8,a2),d0` then 12 bytes {Status, the
//   packet's +16, +20} sent with "rec.c" (0x5050bb96, the send 0x505186eb), and its return in REC_FILE (0x5050ff6b)
// - packet.post: REC's post of a packet (a0) to a queue (d0), the one `mov d2,d0; mov SIZE,d1; mov "rec.c",a1; call`
//   (0x5050bc4a, the send at 0x5050bcae), which REC_IMAGE's task calls with Q for a still (0x50510c2b: every load of Q
//   outside REC_FILE's task but the object-name list's leads to it, X)
// - packet.fields past recHeader's: Status, NoRecord, Free and Dst from the task (less the packet's place in its
//   frame); HandleTarget from the receive; ImgAspect, rec_jpeg_exec's `movbu (ImgAspect,a3),d1` before its buffer's
//   size (0x50515ae1: the size's table takes ImgAspect - 1, 0x50519ec5); Size, its `mov (Size,a3),d1; mov d1,(12,sp)`
//   after the header maker, and BuffSize1 and BuffAddr1, `mov (12,sp),d0; mov d0,(BuffSize1,a3); mov (8,sp),d0; mov
//   d0,(BuffAddr1,a3)` (0x50515b6c, 0x50515ba0); Media and FileType, the two halfwords the record's code copies into
//   the file context, `movhu (Media,aN),d0; movhu d0,(S,sp); movhu (FileType,aN),d0; movhu d0,(S + 2,sp)` (0x505100ec:
//   the context's +64, which the open's builder makes the DCF block's drive, and +66, the index of the extension's
//   table 0x6063e664, 1 `JPG`); RecordDevice where the task's record step is rec_file_destination_record (E118),
//   `movhu (a2),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call rec_make_file` with a2 the packet's field, `mov N,a2; add
//   a0,a2` (0x504f6c22, N 74: bit 0 the card, as E143's 0x50540392; bit 2 another destination, 0x504f6ce0; the count
//   of its bits must be 1, 0x504f6bd7), none where the step is rec_make_file itself. E122: Status 14, Mode 68, Media
//   72, Dst 76, NoRecord 106, HandleTarget 120, pExifParam 124, ImgAspect 136, Free 140, BuffAddr1 172, BuffSize1 176,
//   HeaderSize 196, Addr 200, Size 204, FileType 208; E118 and E120 (X, the rule): the same to NoRecord, then
//   HandleTarget 184, pExifParam 188, ImgAspect 200, Free 204, BuffAddr1 236, BuffSize1 240, HeaderSize 260, Addr 264,
//   Size 268, FileType 272
// - record: the DCF steps rec_file_record makes with its file context (a0, `mov (K,sp),a0; call`): open, the one
//   function that loads `xxxO` (0x505162f8: the DCF block +2 Media, +4 `xxxOLYMP`, +16 and +20 the stamp packed from
//   the time record, sent synchronously with code 0x32 to the queue of the word file_queue, 0x600410de, the
//   file module's, through 0x5004c303; the fnode back at +24, its letter `_` where the record's +18594 is 1, its
//   extension by FileType); reserve, the call after it (0x50516481: mode 2 at the context's +72, then alloc, the file
//   system's own allocation, `mov 2,d0; mov d0,(a1); movhu (a3),d0; mov (48,a2),d1; mov (36,a2),a0; call`,
//   0x50566a01 -> 0x5056f91d in REC_FILE's task, with mode 0 where 2 finds none; the first cluster to the context's
//   +16 and +20, 0x50516911); write, the next (0x50516511: post, 0x50516530, builds the chain write's block, +6 Media,
//   +8 the cluster, +12 the sector in it, +16 the sectors, +20 the buffer, +28 the mode, +32 the cluster, +36 the
//   bytes, and sends {the id of the word reply_queue, , 0x54, the block} to file_queue with no wait, `mov 84,d0; mov
//   d0,(20,sp); movhu (reply_queue),d0`; wait, 0x5051661b, receives 12 bytes from reply_queue, 0x60041144, the queue
//   named REC_POST_FILE, 85, and returns their first halfword; the loop repeats while that is 0xbb01); entry and
//   register, the two that send 0x66 and 0x33 synchronously (0x50516667: the block of the 96-byte recorder's form,
//   docs/model-survey.md finding 122; 0x5051679a: the fnode's +88 kind, +44 first cluster, +48 size). FILECLBK
//   answers reply_queue: its reply (fact 'storage' fileclbk.reply, 0x50577e41) sends {status, the message's +4, its
//   block} to the message's +0 where that is not 0 (0x50577e41..0x50577e5e). On E120 rec_make_file holds the steps
//   itself (no rec_file_record function, 0x504d08f7)
// - init: REC's module init, the function that ends `mov 8191,d0; ret` right before REC_MAIN's task, the function of
//   the "rec_main" trace (0x5050b8d0 before 0x5050b912, recFileQueue's read with the family's trace kind 0x1001)
// - contexts null: the file context is rec_file_record's frame's (0x505100bb: sp + 20 of 364 bytes), so the lab takes
//   the file from the registration's block at FILECLBK's reply; exif.cflush, jpeg.fill null, exif.crop [] and
//   exif.tags.zoom null: no cache flush, no fill, and the header maker divides by none of the block's zeros (X)
// Returns undefined where recHeader reads no header maker; throws where it does and a part is not found in its form,
// or is found twice.
const REC_FRAME_RECV = [0x92, 0x85, 0xff, 0x46, 0x04, 0x2d, null, null, 0x46, 0x08, 0x2d, null, null, 0xfc, 0xdd];
const REC_FRAME_TASK = [0xcf, 0xa0, 0xfa, 0xfe, null, null, 0x3e], REC_FRAME_QUEUE = [0xfc, 0xac, null, null, null, null, 0x98, 0x18];
const REC_FRAME_OPEN = [0xfc, 0xcc, 0x78, 0x78, 0x78, 0x4f], REC_FRAME_ALLOC = [0x80, 0x02, 0x61, 0xf0, 0x63, 0xf8, 0x06, null, 0xf8, 0x22, null];
const REC_FRAME_WRITE = [0x80, 0x54, 0x42, 0x14, 0xfc, 0xac], REC_FRAME_REPLY = [0x80, 0x3e], REC_FRAME_REPLY_ARGS = [0x98, 0x88, 0x1c];
const REC_FRAME_SPAN = 0x400, REC_FRAME_LOOP = 0x100, REC_FRAME_REACH = 3, REC_FRAME_FILL = 0x80;
const REC_FRAME_FIELDS = { pExifParam: 4, Mode: 2, Addr: 4, HeaderSize: 4, Status: 2, NoRecord: 2, Free: 2, Dst: 2, HandleTarget: 4, ImgAspect: 1, Size: 4,
  BuffAddr1: 4, BuffSize1: 4, Media: 2, FileType: 2, RecordDevice: 2 };
export function recFileFrame(img, kcb) {
  const hdr = recHeader(img);
  if (hdr === undefined) return undefined;
  const rule = 'recFileFrame', { base } = imageBase(img), D = (o) => h8(0x50000000 + o), s16 = (o) => (img[o] | img[o + 1] << 8) << 16 >> 16;
  const u16 = (o) => img[o] | img[o + 1] << 8, text = (o) => { let e = o; while (img[e]) e++; return String.fromCharCode(...img.subarray(o, e)); };
  const step = (p) => p + (callAt(img, p)?.len ?? insnLength(img[p], img[p + 1]));
  const need = (v, what) => { if (v === undefined || v === null) throw new Error(`${rule}: ${what}`); return v; };
  // the instructions of a function (calls stepped over) to its end, the return that a called offset follows (an
  // error path's return in its middle does not end it: E118's rec_file_destination_record), and its calls
  const entries = new Set(callScan(img).to);
  const body = (fn, span = REC_FRAME_SPAN) => { const at = []; for (let p = fn; p < fn + span && !(isRet(img, p) && entries.has(p + 3)); p = step(p)) at.push(p); return at; };
  const called = new Map();
  const calls = (fn) => { if (!called.has(fn)) called.set(fn, body(fn).map((p) => callAt(img, p) && { at: p, to: callAt(img, p).to }).filter(Boolean)); return called.get(fn); };
  // a function's sends of a code, `mov CODE,d1; [exth d0;] call`: the offsets of their `mov`
  const sendsOf = (fn, code) => body(fn).filter((p) => img[p] === 0x85 && img[p + 1] === code && (callAt(img, p + 2) || (img[p + 2] === 0x18 && callAt(img, p + 3))));
  const off = (a) => a - 0x50000000, P = hdr.packet.fields, size = hdr.packet.size;
  const exec = off(hdr.jpeg.exec), makeHeader = off(hdr.jpeg.make_header);
  // REC's receive of the packet, and HandleTarget in its abort test
  const rv = need(oneAt(img, REC_FRAME_RECV, rule, 'receive wrappers'), 'no receive wrapper of REC\'s form');
  if (s16(rv + 11) !== size || text(u32(img, rv + 15) - base) !== 'rec.c') throw new Error(`${rule}: the receive ${D(rv)} takes ${s16(rv + 11)} bytes with "${text(u32(img, rv + 15) - base)}", want recHeader's ${size} with "rec.c"`);
  const recC = u32(img, rv + 15), queueRead = need(callAt(img, rv + 19), `the receive ${D(rv)} makes no call after its file name`).to;
  const udf = (p) => img[p + 1] === 0x14 && (img[p] === 0xfb || img[p] === 0xf9);          // udfu01 imm16 / imm8,d0
  const ht = body(rv, REC_FN_SPAN).filter((p) => (bytesAt(img, p, [0xf8, 0x06]) && udf(p + 3)) || (bytesAt(img, p, [0xfa, 0x06]) && udf(p + 4)));
  if (ht.length !== 1) throw new Error(`${rule}: the receive ${D(rv)} indexes its abort table by ${ht.length} fields (\`mov (HandleTarget,a2),d1; udfu01 N,d0\`), want one`);
  const HandleTarget = img[ht[0]] === 0xf8 ? img[ht[0] + 2] : u16(ht[0] + 2);
  // REC's post and reply, by what they send with "rec.c": the packet (`mov d2,d0; mov SIZE,d1`), 12 bytes (`mov 12,d1`)
  const sendAt = (pat, what) => {
    const at = need(oneAt(img, [...pat, 0xfc, 0xdd, ...le32(recC)], rule, what), `no ${what}`);
    return need(entryOf(img, at, REC_FN_SPAN), `the ${what} at ${D(at)} lies in no function`);
  };
  const post = sendAt([0x88, 0x2d, size & 0xff, size >> 8], 'post of a packet'), reply = sendAt([0x85, 0x0c], 'reply of 12 bytes');
  // the DCF open's builder, and the synchronous send of its code
  const C = STORAGE_LIB.rec.codes, openAt = need(oneAt(img, REC_FRAME_OPEN, rule, 'loads of `xxxO`'), 'no DCF open builder (no load of `xxxO`)');
  const open = need(entryOf(img, openAt, REC_FN_SPAN), `the load of \`xxxO\` at ${D(openAt)} lies in no function`);
  // a builder's synchronous send of code: `movhu (W),d0; ...; mov CODE,d1; [exth d0;] call`: {queue: W, send}
  const sends = (fn, code, what) => {
    const at = sendsOf(fn, code);
    if (at.length !== 1) throw new Error(`${rule}: the ${what} ${D(fn)} sends code 0x${code.toString(16)} ${at.length} times, want once`);
    const q = [...Array(16).keys()].map((k) => at[0] - 6 - k).find((p) => bytesAt(img, p, [0xfc, 0xac]));
    return { queue: u32(img, need(q, `the ${what} ${D(fn)} loads no queue word before its send`) + 2), send: (callAt(img, at[0] + 2) ?? callAt(img, at[0] + 3)).to };
  };
  const opened = sends(open, C.open, 'DCF open');
  // the task: REC's loop on a packet in its frame whose record step reaches the open's builder
  const reaches = (fn, depth) => fn === open || (depth > 0 && fn >= 0 && fn < img.length && calls(fn).some((c) => reaches(c.to, depth - 1)));
  const tasks = [];
  for (const row of taskRows(img, kcb, rule)) {
    const e = row.entry - 0x50000000;
    if (e < 0 || e >= img.length || !bytesAt(img, e, REC_FRAME_TASK)) continue;
    let p = e + REC_FRAME_TASK.length, at;
    if (img[p] === 0x52) { at = 4; p += 1; } else if (img[p] === 0x22) { at = img[p + 1]; p += 2; } else continue;
    if (!bytesAt(img, p, REC_FRAME_QUEUE) || callAt(img, p + 8)?.to !== rv) continue;
    const Q = u32(img, p + 2), loop = body(p + 8, REC_FRAME_LOOP);
    // `movhu (NoRecord,sp),d0; cmp 1,d0; bne L`, and at L `mov a2,a0; call RECORD; mov d0,d2`
    const nr = loop.filter((q) => bytesAt(img, q, [0xf8, 0xbc]) && bytesAt(img, q + 3, [0xa0, 0x01, 0xc9]));
    if (nr.length !== 1) continue;
    const L = nr[0] + 5 + (img[nr[0] + 6] << 24 >> 24), rec = img[L] === 0x98 ? callAt(img, L + 1) : null;
    if (!rec || img[L + 1 + rec.len] !== 0x82 || !reaches(rec.to, REC_FRAME_REACH)) continue;
    tasks.push({ row, e, at, Q, loop, nr: nr[0], record: rec.to, handled: L + 1 + rec.len });
  }
  if (tasks.length !== 1) throw new Error(`${rule}: ${tasks.length} static tasks of REC's loop whose record step reaches the DCF open ${D(open)} (${tasks.map((t) => D(t.e)).join(', ')}), want one`);
  const [T] = tasks, sp8 = (q, what) => { if (img[q + 2] < T.at) throw new Error(`${rule}: ${what} at ${D(q)} reads sp + ${img[q + 2]}, below the packet (sp + ${T.at})`); return img[q + 2] - T.at; };
  const NoRecord = sp8(T.nr, 'the NoRecord test');
  // the branch not taken: the packet's Status as the loop's status, `movhu (Status,sp),d2`
  const st = T.loop.filter((q) => q > T.nr && q < T.handled && bytesAt(img, q, [0xf8, 0xbe]));
  if (st.length !== 1) throw new Error(`${rule}: REC_FILE ${D(T.e)} takes ${st.length} halfwords of its frame as its status between its NoRecord test and its record step, want one`);
  const Status = sp8(st[0], 'the status');
  // the reply: `movhu (Free,sp),d1; cmp 0,d1; bne; movhu (Dst,sp),d1; cmp 0,d1; bne; movhu (Mode,sp),d1; mov 62,d0;
  // call; mov a2,a0; mov d2,d0; exthu d0; call REPLY`
  const rp = T.loop.filter((q) => q > T.handled && bytesAt(img, q, REC_FRAME_REPLY) && callAt(img, q + 2) && bytesAt(img, q + 2 + callAt(img, q + 2).len, REC_FRAME_REPLY_ARGS));
  if (rp.length !== 1) throw new Error(`${rule}: REC_FILE ${D(T.e)} has ${rp.length} replies of the form \`mov 62,d0; call; mov a2,a0; mov d2,d0; exthu d0; call\` after its record step, want one`);
  const rc = rp[0] + 2 + callAt(img, rp[0] + 2).len + REC_FRAME_REPLY_ARGS.length, replied = callAt(img, rc), t = rp[0] - 17;
  if (replied?.to !== reply) throw new Error(`${rule}: REC_FILE's reply call at ${D(rc)} is not of REC's reply ${D(reply)}`);
  if (!bytesAt(img, t, [0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, 0x09, 0xf8, 0xbd, null, 0xa5, 0x00, 0xc9, null, 0xf8, 0xbd]) || sp8(t + 14, 'the reply\'s Mode') !== P.Mode) {
    throw new Error(`${rule}: REC_FILE ${D(T.e)} does not test Free and Dst before its reply at ${D(rp[0])}`);
  }
  const Free = sp8(t, 'the Free test'), Dst = sp8(t + 7, 'the Dst test');
  // every other load of Q but one leads to the post (REC_IMAGE's), the one left is the object-name list's
  const end = T.loop[T.loop.length - 1], others = halfLoads(img, T.Q).filter((p) => p < T.e || p > end);
  const posts = others.filter((p) => { let q = p, c = null; for (let k = 0; k < REC_CALL_WALK && !(c = callAt(img, q)); k++) q = step(q); return c?.to === post; });
  if (!posts.length || others.length - posts.length > 1) throw new Error(`${rule}: of the ${others.length} loads of REC_FILE's queue word ${h8(T.Q)} outside its task ${posts.length} lead to the post ${D(post)}, want all but the name list's`);
  // rec_jpeg_exec's fields
  const eb = body(exec), keep = eb.find((p) => bytesAt(img, p, [0x42, 0x08, 0xfa, 0x13]) && s16(p + 4) === P.Addr), mh = eb.find((p) => callAt(img, p)?.to === makeHeader);
  const aspects = eb.filter((p) => p < keep && (bytesAt(img, p, [0xfa, 0x47]) || bytesAt(img, p, [0xf8, 0x47])));
  const sizes = eb.filter((p) => p > mh && bytesAt(img, p, [0xfa, 0x07]) && bytesAt(img, p + 4, [0x46, 0x0c]));
  const buffs = eb.filter((p) => p > mh && bytesAt(img, p, [0x58, 0x0c, 0xfa, 0x13]) && bytesAt(img, p + 6, [0x58, 0x08, 0xfa, 0x13]));
  if (keep === undefined || mh === undefined || aspects.length !== 1 || sizes.length !== 1 || buffs.length !== 1) {
    throw new Error(`${rule}: rec_jpeg_exec ${D(exec)}: ${aspects.length} reads of ImgAspect before its buffer, ${sizes.length} of Size and ${buffs.length} stores of BuffSize1 and BuffAddr1 after its header maker, want one each`);
  }
  const ImgAspect = img[aspects[0]] === 0xfa ? s16(aspects[0] + 2) : img[aspects[0] + 2], Size = s16(sizes[0] + 2), BuffSize1 = s16(buffs[0] + 4), BuffAddr1 = s16(buffs[0] + 10);
  // the record's code: the calls of the open's builder with the file context, `mov (K,sp),a0; call OPEN`, the two
  // steps after each, and before each the context's Media and FileType
  const sites = callsTo(img, open).filter((p) => img[p - 2] === 0x5c);
  if (!sites.length) throw new Error(`${rule}: no call of the DCF open ${D(open)} with a file context of the caller's frame (\`mov (K,sp),a0\`)`);
  // (the context's steps after the open's call at p: the calls with the same `mov (K,sp),a0` before them)
  const stepsAfter = (p) => body(step(p)).filter((q) => img[q - 2] === 0x5c && img[q - 1] === img[p - 1] && callAt(img, q)).map((q) => callAt(img, q).to);
  const next2 = sites.map((p) => stepsAfter(p).slice(0, 2).join());
  if (new Set(next2).size !== 1 || next2[0].split(',').length !== 2) throw new Error(`${rule}: the steps after the DCF open's ${sites.length} calls differ or are not two (${next2.join('; ')})`);
  const [reserve, write] = next2[0].split(',').map(Number);
  // (`movhu (d8 / d16,aN),d0` and `movhu d0,(d8 / d16,sp)` at q: [the register or 'sp', the displacement, the length])
  const half = (q) => (img[q] === 0xf8 && (img[q + 1] & 0xfc) === 0x60 ? [img[q + 1] & 3, img[q + 2], 3] : img[q] === 0xfa && (img[q + 1] & 0xfc) === 0x60 ? [img[q + 1] & 3, u16(q + 2), 4]
    : img[q] === 0xf8 && img[q + 1] === 0x93 ? ['sp', img[q + 2], 3] : img[q] === 0xfa && img[q + 1] === 0x93 ? ['sp', u16(q + 2), 4] : null);
  const fills = [];
  for (const p of sites) {
    for (let q = p - REC_FRAME_FILL; q < p; q++) {
      const a = half(q), b = a && half(q + a[2]), c = b && half(q + a[2] + b[2]), d = c && half(q + a[2] + b[2] + c[2]);
      if (d && a[0] !== 'sp' && b[0] === 'sp' && c[0] === a[0] && d[0] === 'sp' && d[1] === b[1] + 2) fills.push({ at: q, media: a[1], type: c[1] });
    }
  }
  if (fills.length !== 1) throw new Error(`${rule}: ${fills.length} copies of the packet's Media and FileType into a file context before the DCF open's calls, want one`);
  const [{ media: Media, type: FileType }] = fills;
  // the reservation's allocation, the chain write's post and wait
  const al = body(reserve, REC_FN_SPAN).filter((p) => bytesAt(img, p, REC_FRAME_ALLOC) && callAt(img, p + REC_FRAME_ALLOC.length));
  if (al.length !== 1) throw new Error(`${rule}: the reservation ${D(reserve)} makes ${al.length} allocations of the form \`mov 2,d0; mov d0,(a1); ...; call\`, want one`);
  const alloc = callAt(img, al[0] + REC_FRAME_ALLOC.length).to, wc = calls(write);
  if (wc.length !== 2) throw new Error(`${rule}: the chain write ${D(write)} makes ${wc.length} calls, want its post and its wait`);
  const [{ to: wpost }, { to: wait }] = wc, wm = oneAt(img, REC_FRAME_WRITE, rule, 'chain write messages', wpost, wpost + REC_BUILD);
  // (from the message's code to its send: the reply queue's word, then the file module's)
  const words = [];
  for (let q = wm === null ? -1 : wm + 4; q >= 0 && q < wm + REC_FRAME_FILL && !callAt(img, q); q = step(q)) if (bytesAt(img, q, [0xfc, 0xac])) words.push(u32(img, q + 2));
  if (words.length !== 2 || words[1] !== opened.queue) throw new Error(`${rule}: the chain write's post ${D(wpost)} does not send code 0x${C.write.toString(16)} with a reply queue to the open's queue ${h8(opened.queue)} (${words.map(h8).join(', ')})`);
  const replyQueue = words[0], wr = body(wait, REC_FN_SPAN);
  if (!wr.some((p) => bytesAt(img, p, [0xfc, 0xac, ...le32(replyQueue)])) || !wr.some((p) => callAt(img, p)?.to === queueRead)) throw new Error(`${rule}: the chain write's wait ${D(wait)} does not read the reply queue ${h8(replyQueue)} through REC's queue read ${D(queueRead)}`);
  // the entry and the registration: the context's steps that send their codes as the open sends its own
  const ctxCalls = [...new Set(sites.flatMap(stepsAfter))];
  const sender = (code, what) => {
    const fns = ctxCalls.filter((fn) => sendsOf(fn, code).length === 1);
    if (fns.length !== 1) throw new Error(`${rule}: ${fns.length} of the file context's steps send code 0x${code.toString(16)} (the ${what}), want one`);
    const s = sends(fns[0], code, what);
    if (s.queue !== opened.queue || s.send !== opened.send) throw new Error(`${rule}: the ${what} ${D(fns[0])} does not send as the DCF open does (queue ${h8(opened.queue)}, send ${D(opened.send)})`);
    return fns[0];
  };
  const entry = sender(C.entry, 'directory entry'), register = sender(C.register, 'registration');
  // REC's module init: `mov 8191,d0; ret` right before the function of the "rec_main" trace
  const scan = need(recTraceScan(img, rule), 'no REC trace table'), mainId = need(scan.ids.get(REC_TRACE_NEXT), 'the trace table names no "rec_main"') - 1;
  const mainTrace = [0x1000, 0x1001].flatMap((k) => scan.traces.get(`${k}:${mainId}`) ?? []);
  let init;
  for (const tr of mainTrace) for (let p = tr; p > tr - REC_FN_SPAN && init === undefined; p--) if (bytesAt(img, p - 6, [0x2c, 0xff, 0x1f]) && isRet(img, p - 3) && runsTo(img, p, tr)) init = entryOf(img, p - 6, REC_FN_SPAN);
  if (mainTrace.length !== 1 || init === undefined) throw new Error(`${rule}: ${mainTrace.length} "rec_main" traces, no REC module init ending right before its function`);
  // RecordDevice, where the task's record step is rec_file_destination_record (E118): its bit 0 the card, `movhu
  // (a2),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call rec_make_file`, a2 the packet's field (`mov N,a2; add a0,a2`)
  const rb = body(T.record), dev = rb.filter((p) => bytesAt(img, p, [0xf0, 0x62, 0xf8, 0xe0, 0x01, 0xa0, 0x01, 0xc9, null, 0x9c]) && callAt(img, p + 10));
  const devAt = rb.filter((p) => bytesAt(img, p, [0x9a, null, 0xf1, 0x72]));
  if (dev.length > 1 || (dev.length === 1 && (devAt.length !== 1 || devAt[0] > dev[0] || !reaches(callAt(img, dev[0] + 10).to, REC_FRAME_REACH - 1)))) {
    throw new Error(`${rule}: REC_FILE's record step ${D(T.record)} tests ${dev.length} device bits before a call and takes ${devAt.length} packet fields into a2, want none, or one of each before the record's call`);
  }
  const RecordDevice = dev.length ? img[devAt[0] + 1] : undefined;
  // (recFile's fields in its order, then the family's own)
  const fields = { pExifParam: P.pExifParam, HandleTarget, BuffAddr1, BuffSize1, HeaderSize: P.HeaderSize, Status, Mode: P.Mode, Media, ...(RecordDevice !== undefined && { RecordDevice }),
    ImgAspect, Free, FileType, NoRecord, Dst };
  for (const [name, at] of Object.entries({ ...fields, Addr: P.Addr, Size })) if (!(at >= 0 && at + REC_FRAME_FIELDS[name] <= size)) throw new Error(`${rule}: the packet's ${name} +${at} does not lie in its ${size} bytes`);
  const X = hdr.exif;
  return {
    exif: { init: X.init, cflush: null, template: X.template, copy: X.copy, size: X.size, time: X.time, date: X.date, tags: { ...X.tags, zoom: null }, crop: [] },
    init: 0x50000000 + init,
    task: { id: T.row.id, entry: T.row.entry, flag: null, queue: T.Q, handled: 0x50000000 + T.handled },
    packet: { size, post: 0x50000000 + post, fields },
    jpeg: { exec: hdr.jpeg.exec, make_image: hdr.jpeg.make_image, make_header: hdr.jpeg.make_header, header: hdr.jpeg.header, fill: null, fill_return: null, image: { record: null, addr: P.Addr, size: Size } },
    contexts: null, clock_set: hdr.clock.set, clock_read: hdr.clock.read,
    reply: { fn: 0x50000000 + reply, from: 0x50000000 + rc + replied.len },
    record: { open: 0x50000000 + open, reserve: 0x50000000 + reserve, alloc: 0x50000000 + alloc, write: 0x50000000 + write, post: 0x50000000 + wpost,
      wait: 0x50000000 + wait, entry: 0x50000000 + entry, register: 0x50000000 + register, file_queue: opened.queue, reply_queue: replyQueue },
  };
}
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
//   at every such store of a body). Its values are the recorder's (E144's setter 0x503281b5 of the next request's byte,
//   E118's 0x50535bbf of the byte): 0 at the end, 1 (E144 0x5033d12b, E118 0x50547bd4), 2 (0x5033b84f, 0x50547e14)
//   and on most bodies 3 and 4 (D); that 1 is the running recording's and 2 the stop's is from the handlers' order (I)
// X, a scan of the images: one such callback on every ported body but E146 and E147 (where it takes 1 off two words
// and the time is the video's frames, movieLeft and movieFrames). E143 has one too, but its query reads no word of it:
// the one reader divides it by 600 (0x5044c56f). Returns undefined where no callback or no reader is; throws for two
// of either and where the callback is not entered or stored as above
const SECOND_ENTRY_SPAN = 0x80, SECOND_FILL_SPAN = 0x28;   // (E144: the core 0x4f bytes after the entry; the fill's store 0x20 bytes after its load)
const SECOND_GATE_SPAN = 0x28, SECOND_REC_SPAN = 0x40;     // (E144: the store 0x1d bytes after the getter's call; the byte 24 before the context)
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
  return { fn: 0x50000000 + entry, time, rec: [...recs.keys()][0] };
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
// (bus 0xb8000000..0xc0000000); MM's own address classifier splits the bus at the same places (0x50533a98: below
// 0xb8000000 class 0, below 0xc0000000 class 1, then one class per 0x08000000 up to 0xf0000000, D). E143, E146 and E147:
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
const MODULE_STATE_GET = 0x50AB5780, MOV_9_D0 = [0x80, 0x09];
function moduleReaders(img, getter) {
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
const OUTLINE_SECOND = [0xa0, 0x03, 0xc8, 0x05, 0xcc], PAIR_SECOND = [0xa0, 0x01, 0xc9, 0x05, 0x00, 0xca];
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
function stillConverter(img, at) {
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
const LANG_LOADER = 0x51257BFB, LANG_WALK = 16;
function langSetting(img, loader) {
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
function aeInit(img, interp) {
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
function aeRows(img) {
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
function framePeriod(img, vtotal) {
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
function hwTimer(img, init) {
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
function crtClockRead(img, site) {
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
function frameModeSet(img, request) {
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
function framePlane(img, set) {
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
function propDevice(img, sites) {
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
function evfCode(img, propId) {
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
// does (X, 2026-11-10: docs/hle-gaps/4.3.md 4.3.2). E134's LOGGER_MAIN: the power-off's OlyHfwOpeLogOperation asks API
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

// The kernel objects' names: a run of {char name[24], u16 id} records (E143's 257 from 0x61a42f4c, those by id from 1
// at 0x61a430d2, src/lab/take.mjs TAKE_E143.names; E137's 250 from 0x6144108c, E125's 249 from 0x614385ac; X, the
// images). objectNameId(img, name) gives the id of the record whose name field is `name` padded with NULs, inside a
// run of at least OBJECT_RUN_MIN records (each a printable name, then NULs to 24 bytes), or null where none holds the
// name. Throws where two records do. S-MODACK's PC_PD_CMD_EXEC (fact 'api.pc_pd', src/lab/camapp.mjs module_queues)
// is read so: no API target names that queue (D: E143's, E137's and E125's tables, docs/model-survey.md finding
// 130), and the port's placement of E143's id word read REC_EXEC_PROGRESS on E137 and FMEMEXEC on E125, which hold no
// such name (finding 99)
const OBJECT_NAME = 24, OBJECT_RECORD = 26, OBJECT_RUN_MIN = 100, OBJECT_NAME_CACHE_MIN = 0x100000;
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

// Pixel Mapping's exposure (fact 'pixel_map', src/lab/take.mjs S-PIXMAP; docs/hle-gaps/4.4.md 4.4.18): from, the return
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

// The accelerometer's module, PER_SLOPE and PER_ROTATE (fact 'acc', src/lab/acc.mjs; docs/hle-gaps/4.7.md 4.7.3, 4.7.7,
// 4.4.md 4.4.18), read at the port's place of E143's CPU 0 kcb. E143's values (ACC_E143) with their evidence, D unless
// tagged:
// - dev, who_am_i, reg, setup: the probe 0x50048fd1, `mov CH,d0; mov DEV,d1; call open; mov sp,a0; add N,a0; mov CH,d0;
//   mov REG,d1; mov 1,a1; call read; movbu (N,sp),d0; cmp WHO,d0; bne`, then up to its close, `mov CH,d0; call close`,
//   each `mov CH,d0; mov REG,d1; mov V,a0; mov 1,a1 (or mov a0,a1); call write`: open (6, 107), register 0x0f, 0x6a,
//   then 0x10 = 0x10 and 0x0d = 1. One such probe on E143, E146, E147, E144, E148, E139, E137, E142 and E140, none on
//   the ten other images (X, a byte scan): undefined there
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
// Throws where a part is missing or found twice.
const ACC_PROBE_SPAN = 0x100, ACC_HEAD = 0x20, ACC_REFS_SPAN = 0x200, ACC_TASK_SPAN = 0x400, ACC_INIT_SPAN = 0x100, ACC_REMAP_SPAN = 0xa0;
export function accelerometer(img, kcb) {
  const rule = 'accelerometer', { base } = imageBase(img), D = (o) => 0x50000000 + o;
  const one = (list, what) => { if (list.length !== 1) throw new Error(`${rule}: ${list.length} ${what}${list.length ? ` (${list.map((x) => (typeof x === 'number' ? h8(D(x)) : JSON.stringify(x))).join(', ')})` : ''}, want one`); return list[0]; };
  const steps = (from, span, to = from + span) => { const at = []; for (let p = from; p < to; p += callAt(img, p)?.len ?? insnLength(img[p], img[p + 1])) { at.push(p); if (isRet(img, p)) break; } return at; };
  const caller = (to, what) => one(callsTo(img, to), `calls of ${what} ${h8(D(to))}`);
  // the probe
  const probes = [];
  for (let o = img.indexOf(0x80); o >= 0; o = img.indexOf(0x80, o + 1)) {
    const open = img[o + 2] === 0x85 ? callAt(img, o + 4) : null, ch = img[o + 1];
    if (!open || !bytesAt(img, o + 4 + open.len, [0x3c, 0x20, null, 0x80, ch, 0x85, null, 0x95, 0x01])) continue;
    const q = o + 4 + open.len, read = callAt(img, q + 9), r = read && q + 9 + read.len;
    if (read && bytesAt(img, r, [0xf8, 0xb8, img[q + 2], 0xa0, null, 0xc9, null])) probes.push({ at: o, ch, dev: img[o + 3], open: open.to, read: read.to, reg: img[q + 6], who: img[r + 4], next: r + 7 });
  }
  if (!probes.length) return undefined;
  const probe = one(probes, 'probes'), { ch } = probe, setup = [], writes = new Set();
  let close;
  for (const p of steps(probe.next, ACC_PROBE_SPAN)) {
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
  const loop = [];
  for (let p = first; p < first + ACC_PROBE_SPAN; p++) if (bytesAt(img, p, [0xfc, 0xa0]) && bytesAt(img, p + 6, [0xf0, 0xf0])) loop.push(p);
  const copyLoad = one(loop, 'calls through a word in ACC_MAIN'), slot = u32(img, copyLoad + 2);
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
  if (loads.length !== 4 || loads[1] !== loads[0] + 2 || loads[2] !== loads[0] + 4 || !steps(copy, ACC_HEAD).some((p) => bytesAt(img, p, [0xfc, 0xa4]) && u32(img, p + 2) === counter)) {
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
  // the two tasks beside it, by their names
  const named = (name) => {
    const starts = [];
    for (const p of findString(img, name, { nul: true, after: true }).flatMap((o) => loadsOf(img, (base + o) >>> 0))) {
      const s = [7, 5].map((n) => p - n).find((k) => callAt(img, k)?.len === p - k);
      if (img[p + 1] === 0xdc && s !== undefined && img[s - 1] === 0x18 && bytesAt(img, s - 7, [0xfc, 0xac])) starts.push(s - 7);
    }
    const at = one(starts, `starts of ${name}`), e = entryOf(img, at, ACC_INIT_SPAN), word = u32(img, at + 2) - base, id = img[word] | img[word + 1] << 8;
    if (e === undefined) throw new Error(`${rule}: the start of ${name} at ${h8(D(at))} is in no called function`);
    return { init: D(e), main: one(taskRows(img, kcb, rule).filter((r) => r.id === id).map((r) => r.entry - 0x50000000), `static tasks ${id} of ${name}`) };
  };
  const slope = named('PER_SLOPE_TSK'), rotate = named('PER_ROTATE_TSK'), within = (m) => callsWhere(img, () => true).filter((c) => c.at >= m && c.at < m + ACC_TASK_SPAN);
  const getters = [];
  for (let o = img.indexOf(0xf1); o >= 0; o = img.indexOf(0xf1, o + 1)) {
    const c = img[o + 1] === 0xd3 ? callAt(img, o + 2) : null;
    if (c && bytesAt(img, o + 2 + c.len, [0x82, 0xf1, 0xec, 0xf8, 0x50, 0x0a, 0x1e, 0xaa, 0x00, 0xc8])) getters.push(o);
  }
  const axes = one([...new Set(within(slope.main).map((c) => c.to))].filter((t) => bytesAt(img, t, [0xfc, 0xa4])).filter((t) => [4, 8].every((k) => {
    for (let p = t + 6; p < t + ACC_REMAP_SPAN; p++) if (bytesAt(img, p, [0xfc, 0xa4]) && u32(img, p + 2) === u32(img, t + 2) + k) return true;
    return false;
  })), 'remaps PER_SLOPE calls');
  const stored = steps(rotate.init - 0x50000000, ACC_INIT_SPAN).find((p) => bytesAt(img, p, [0xfc, 0x81])), exif = [];
  const EXIF = [0xfc, 0xa4, ...le32(stored === undefined ? 0 : u32(img, stored + 2)), 0xa0, 0x01, 0xc8, null, 0xfc, 0xa4, null, null, null, null, 0xfc, 0xdc, null, null, null, null,
    0xe0, 0xf4, 0x80, 0xca, null, 0x80, 0x01, 0xde, 0x00, 0x00, 0xfc, 0xac, null, null, null, null, 0xde];
  for (let o = img.indexOf(0xfc); o >= 0; o = img.indexOf(0xfc, o + 1)) if (bytesAt(img, o, EXIF)) exif.push(o);
  const get = one(exif, 'orientation getters');
  const turns = within(rotate.main).filter((c) => img[c.at - 1] === 0x04 && bytesAt(img, c.at - 7, [0xfc, 0xcc])), turn = one(turns.map((c) => c.at), 'events PER_ROTATE publishes');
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
    init: D(init), device: D(device), ptrs: [u32(img, set + 8), slot], main, probed: u32(img, after + 9),
    reg: { open: D(probe.open), read: D(probe.read), write: D([...writes][0]), close: D(close) },
    dev: [ch, probe.dev], who_am_i: [probe.reg, probe.who], setup, cycle_ms: cycle.ms,
    copy: D(copy), correct: D(correct.to), words: [loads[0], loads[3]], counter, refs, axes: u32(img, axes + 2),
    slope: { init: slope.init, main: D(slope.main), get: D(one(getters, 'gauge getters')) },
    rotate: { init: rotate.init, main: D(rotate.main), get: D(get), pose: u32(img, get + 34), index: u32(img, get + 12),
      publish: D(callAt(img, turn).to), event: u32(img, turn - 5) },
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
const HEAP_POOLS = 3, HEAP_GET_SPAN = 0xa0, HEAP_INDEX_SPAN = 0x40, HEAP_ID_SPAN = 0x180, HEAP_IDS = [0x10001, 0x10002, 0x10004];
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

// The play module's start (fact 'play.tasks', src/lab/playmod.mjs H-PLAYSTART; docs/hle-gaps/4.8.md 4.8.11, 4.8.18):
// USTART5 starts its six tasks one after the other, each as `movhu (W),d0; exth d0; call OlyTaSt` (fc ac W, 18, a
// 7-byte call) and then logs it by name, `mov <name>,a0` (fc dc) 14 bytes after the movhu, the names the six
// NUL-terminated strings of PLAY_TASK_NAMES (E143 0x501e9f10..0x501e9fab, the names from 0x602c55b8; E146
// 0x501f0514.., E147 0x501f82e4.., each start PLAY_START_STEP bytes after the one before, D). Returns [[W, name]] in
// that order (W the task's id word, run-time), or undefined where no name's string is loaded so; throws where a name
// has not one such load, the starts are not consecutive or call two functions.
const PLAY_START = [0xfc, 0xac, null, null, null, null, 0x18, 0xdd], PLAY_START_NAME = 14, PLAY_START_STEP = 0x1b;
export function playTasks(img) {
  const rule = 'playTasks', { base } = imageBase(img);
  const starts = PLAY_TASK_NAMES.map((name) => {
    const loads = findString(img, name, { nul: true }).flatMap((o) => loadsOf(img, base + o)).filter((p) => img[p + 1] === 0xdc && bytesAt(img, p - PLAY_START_NAME, PLAY_START));
    if (loads.length > 1) throw new Error(`${rule}: ${name} logged after ${loads.length} task starts (${loads.map((p) => h8(0x50000000 + p - PLAY_START_NAME)).join(', ')}), want one`);
    return loads.length ? loads[0] - PLAY_START_NAME : null;
  });
  if (starts.every((p) => p === null)) return undefined;
  const missing = PLAY_TASK_NAMES.filter((n, k) => starts[k] === null);
  if (missing.length) throw new Error(`${rule}: no task start logged as ${missing.join(', ')}`);
  const apart = starts.findIndex((p, k) => k > 0 && p !== starts[k - 1] + PLAY_START_STEP);
  if (apart > 0) throw new Error(`${rule}: ${PLAY_TASK_NAMES[apart]}'s start ${h8(0x50000000 + starts[apart])} is not ${PLAY_START_STEP} bytes after ${PLAY_TASK_NAMES[apart - 1]}'s`);
  const callees = new Set(starts.map((p) => callAt(img, p + 7).to));
  if (callees.size !== 1) throw new Error(`${rule}: the starts call ${[...callees].map((o) => h8(0x50000000 + o)).join(', ')}, want one function`);
  return starts.map((p, k) => [u32(img, p + 2), PLAY_TASK_NAMES[k]]);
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
// Returns PLAY_DECODE_E143's shape; throws where the issue has not two callers or a part is not found.
const PLAY_WAIT_SPAN = 0x40, PLAY_FIELDS_SPAN = 0x40, PLAY_DEST_SPAN = 0x60;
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
  const f7170 = oneAt(img, [0x2c, 0x02, 0x1c], rule, 'loads of 7170', from, c2);
  const f3074 = oneAt(img, [0x2c, 0x02, 0x0c], rule, 'loads of 3074', from, c2);
  if (f7170 === null || f3074 === null) throw new Error(`${rule}: no ${f7170 === null ? 'source format 7170' : 'destination format 3074'} between the issue's calls ${D(c1)} and ${D(c2)}`);
  // `movhu d0,(d8,An)` (f8 70..73), or of any Dm with anyD (f8 70..7f: E143's y offset is d1's, f8 76)
  const stores = (p, span = PLAY_FIELDS_SPAN, anyD = false) => { const out = [], mask = anyD ? 0xf0 : 0xfc; for (let q = p; q < p + span; q++) if (img[q] === 0xf8 && (img[q + 1] & mask) === 0x70) out.push([q, img[q + 2]]); return out; };
  const firstStore = (p, what) => {
    const s = stores(p)[0];
    if (!s || s[0] > p + 8) throw new Error(`${rule}: no u16 store of the ${what} right after its load ${D(p)}`);
    return s[1];
  };
  const F = firstStore(f7170 + 3, 'source format'), G = firstStore(f3074 + 3, 'destination format');
  const has = (p, offs, what, span, anyD) => { const got = stores(p, span, anyD).map(([, o]) => o); const lost = offs.filter((o) => !got.includes(o)); if (lost.length) throw new Error(`${rule}: no u16 store of the ${what} at ${lost.join(', ')} after ${D(p)}`); };
  has(f7170, [F + 2, F + 4, F + 6, F + 8, F + 10], 'source\'s sizes');
  has(f3074, [G + 2, G + 4, G + 6, G + 8, G + 10], 'destination\'s pitch, size and offsets', PLAY_DEST_SPAN, true);
  const K = [5, 3].map((k) => f7170 - k).find((q) => bytesAt(img, q, [0xf8, 0x12]) && (q + 3 === f7170 || bytesAt(img, q + 3, [0x5e, 0x08])));
  if (K === undefined) throw new Error(`${rule}: no \`mov d0,(K,a2)\` of the work buffer's bytes right before ${D(f7170)}`);
  const ws = oneAt(img, [0xf8, 0x00, 0x08, 0x62], rule, 'work buffer stores', from, f7170);
  let W = null;
  for (let q = ws - 2; ws !== null && q >= ws - 0x10 && W === null; q--) if ((img[q] === 0x9a || img[q] === 0x22) && wholeTo(img, q, ws)) W = img[q + 1];
  if (W === null) throw new Error(`${rule}: no \`mov W,a2\` or \`add W,a2\` before the work buffer's store ${ws === null ? '(none)' : D(ws)}`);
  const ret = (c) => 0x50000000 + c.at + c.len;
  return {
    issue, issue_from: calls.map((c) => 0x50000000 + c + 7), wait: 0x50000000 + waits[0].to, wait_from: waits.map(ret),
    request: { src: 0, format: F, width: F + 4, height: F + 6, area_width: F + 8, area_height: F + 10, work: W, bytes: W + img[K + 2] },
    dest: { addr: 0, format: G, pitch: G + 2, width: G + 4, height: G + 6, x: G + 8, y: G + 10 },
  };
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
      post,
      tasks: [{ ...req, flag: w.req, bit: 1 }, { ...ldl, flag: w.ldl, bit: 2 }, { ...send, flag: w.e_send, bit: 0xFE77003E }, { ...calc, queue: w.queue },
        { ...pdt, flag: w.pdt, bit: 1, core3: true }, { ...trc, flag: w.trc, bit: 0x100, core3: true }],
      flags: [w.req, w.ldl, w.dml_free, done, w.e_send, w.pdt, w.trc, w.nested],
      nested_wait: w.nested, queue_message: 16, events: all(K.events), posts: all(K.posts), init: all(K.init),
      cpu3_deferred: w.cpu3_deferred, cpu3_handlers: w.cpu3_handlers,
      laf: { observe: all(K.observe), area: w.area, candidates: w.candidates, tracking: w.tracking, tracking_seen: w.tracking_seen, main_state: w.main_state },
      status_cb: { set: callee(reg + 6, 'the registration of TAKE\'s callback'), take: 0x50000000 + take, record: w.cb_record },
      take: { posted: guard, queue, message: img[msg + 1], handler: code(u32(img, msg + 6)), ctx: w.ctx, sources: [0x50000000 + s0, 0x50000000 + s1],
        mask, laf_sources: lafSources, lv_kind: fn(K.lv_kind), mode_set: fn(K.mode_set), laf_mode: w.laf_mode, laf_wait: w.laf_wait },
      fcs: { init: all(K.fcs_init), target: w.target },
      dml_done: [done, 4], deferred: 53, dml: { irq_handler: fn(K.irq_handler), callback },
      learning: { read: callee(ln + 8, 'learning_data_load\'s read'), group: 0x800F, dest: u32(img, ln + 2), size: 0x8F3000 },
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

// What the rules that read code relative to an E143 function read from one body (src/fw/ports.mjs FACTS[code], with
// readFacts'; bin/port.mjs): img its run-time image, at(address) the build's address of an E143 one (the port's
// placement; null: not placed). Returns {app: {module9_readers, module9_switch, module9_outline, module9_pair}},
// {connect_state: {at}}, {gui_touch: {screen, table, setting}} (guiTouch, none where a place is missing), {state_log: {regs}}, {gui_states: {parents}}, {dispq: {sends, loop, start, replies, resend}},
// {play: {wrappers, still, index}}, {text: {lang_setting}}, {ae: {init, regions, table, rows (the row form's only)}}, {frame_period: {tft,
// evf}}, {rtos: {init_task, ta_wu, tsnd_sites}}, {store: {db_save, app_saves}}, {nvram: {write_op,
// post, cflush_return, mirrors, b, replace_info, restore_saves, damage_check}}, {hw_timer: {ptr} or {table}}, {crt:
// {clock_read}}, {touch_args: {write_len, read_len, read_addr}}, {dial: {select, select_end, table_ptr, table0, init}}, {ui_in: {task,
// forward}}, {touch_start: {init, id_word}}, {ui_out_start: {init, task}}, {touch_mask: {word}},
// {touch_regs}, {frame_mode: {set}}, {frame_plane: {mode, uploads}}, {prop: {device, evf_code}} and
// {lens_driver: {module_init, cache_init, task_vars, tasks, exec_queue, flags, cache_area}}, {lens_lock} (null where the
// lens state is not placed or has no lock), {reactives: {camera, still}} (none where a vtable is not placed) and {rec_file: {exif, init,
// task, packet, jpeg, contexts, clock_set}}, {movie_frames, movie_left, movie_timecode} (with rec_file), {api: {table, count, queues, pc_pd}} (no api part where the API sender's
// return is not placed; no connect_state part where SetConnectState is not placed; no state_log part where
// the GUI state log is not placed or has not one call; no gui_states part where the state table is not placed or
// stateTableBound reads no bound; no still where the getStillInfo converter is not found, still null where
// stillFields reads no copy; no app, text or
// frame_period part where MODULE_STATE_GET, the language loader or both vtotal functions are not placed, no play
// wrappers where the component getter is not, no ae part where AE_INTERP is not and aeRows finds no run; no sends where OlyQeWr is not, no loop or
// start where CPU 0's kcb or OlyQeRd is not, no replies without the loop and OlyQeWr, no resend where the palette
// request, the display's synchronous send or the kernel's is not, no dispq part without any;
// no init_task or ta_wu where CPU 0's kcb or wup_tsk is not, no
// tsnd_sites where tsnd_dtq is not; no store part where the flash save is not, no db_save where the DB init is not; no
// nvram part where one of the registry bootstrap, the store save, the NAND write and the DB init is not; no hw_timer
// part where the hardware-timer init is not, no crt part where the clock read's call is not; no touch_args
// part where touchArgs reads neither length; no dial part where the dial table pointer is not or dialStore reads none,
// as where readFacts' dialSelect reads the select; no touch_start part where CPU 0's kcb, the touch task or OlyTaSt is
// not or touchStart finds no start; no touch_mask part where the touch mask set is not placed or the build has no
// touch-panel driver (touchDriver: the TG-5s' and E145's maps place it on other code); touch_regs null where the
// touch I2C write or read is not placed, the build has no touch-panel driver or touchRegList reads none (every body
// but E118); no ui_in task where CPU 0's
// kcb or UI_IN's flag word is not, no forward where
// UI_IN's post or sink word is not; no frame_mode part where the TAKE frame-mode request is not placed or is not a
// clamp; no frame_plane part where neither it nor the port
// places the frame display mode set, or the set is not the clamp form; no prop part where a property read site is not;
// no lens_driver part where CPU 0's kcb, OlyTaSt, OlyQeRd or LENS_COMMAND's queue word is not or the boot starts no
// lens task; no rec_file part where CPU 0's kcb is not or none of recFile, recFileQueue, recFileInline and recFileFrame
// reads one; no exif_shot part where there is none either, or its exif has the EXIF set). Throws where both AE forms are
// found.
export function readPlacedFacts({ img, at }) {
  const facts = {}, getter = at(MODULE_STATE_GET), loader = at(LANG_LOADER), interp = at(AE_INTERP), component = at(COMPONENT_GETTER_E143);
  const qewr = at(OLYQEWR_E143), qerd = at(OLYQERD_E143), kcb = at(KCB0_E143), wup = at(WUP_TSK_E143), tsnd = at(TSND_DTQ_E143);
  const dbInit = at(DB_INIT_E143), flashSave = at(FLASH_SAVE_E143);
  const tpWrite = at(TOUCH_E143.i2c_write), tpRead = at(TOUCH_E143.i2c_read), hwInit = at(HW_TIMER_INIT_E143), crtCall = at(K_CRT_CALL_E143);
  const dialPtr = at(DIAL_TABLE_PTR_E143), uiFlag = at(UI_IN_FLAG_E143), tpTask = at(TOUCH_TASK_E143), taSt = at(OLYTAST_E143);
  const takeFrame = at(TAKE_FRAME_E143), propSites = PROP_DEVICE_SITES_E143.map(at), stateLogFn = at(STATE_LOG_E143);
  if (getter !== null) {
    const readers = moduleReaders(img, getter), outline = twoReads(img, readers, OUTLINE_SECOND), pair = twoReads(img, readers, PAIR_SECOND);
    facts.app = { module9_readers: readers, module9_switch: switchReaders(img, readers), ...(outline !== undefined && { module9_outline: outline }),
      ...(pair !== undefined && { module9_pair: pair }) };
  }
  const settingGet = at(SETTING_GET_E143), write = settingGet !== null ? settingSet(img, settingGet) : undefined;
  if (write !== undefined) facts.setting_set = write;
  const setConnect = at(SET_CONNECT_E143);
  if (setConnect !== null) facts.connect_state = { at: connectStateAt(img, setConnect) };
  const touchSet = [GUI_TOUCH_SET_E143, GUI_SCREEN_RECORD_E143].map(at);
  if (!touchSet.includes(null)) facts.gui_touch = guiTouch(img, ...touchSet);
  const stateRegs = stateLogFn !== null ? stateLog(img, stateLogFn) : undefined;
  if (stateRegs !== undefined) facts.state_log = { regs: stateRegs };
  const stateTable = at(STATE_TABLE_E143), parents = stateTable !== null ? stateTableBound(img, stateTable) : undefined;
  const menuSt = parents !== undefined ? menuState(img, stateTable, parents) : undefined;
  if (parents !== undefined) facts.gui_states = { parents, ...(menuSt !== undefined && { menu: menuSt }) };
  const iconRet = at(ICON_RETURN_E143), icons = iconRet !== null ? iconStores(img, iconRet) : undefined;
  if (icons !== undefined) facts.icons = icons;
  const api = iconRet !== null ? apiObject(img, iconRet) : undefined;
  if (api !== undefined) facts.api_object = api;
  const textCb = at(GPI_TEXT_CALLBACK_E143), devices = textCb !== null ? guiDevices(img, textCb) : undefined;
  if (devices !== undefined) facts.gui_devices = devices;
  const loop = kcb !== null && qerd !== null ? displayLoop(img, kcb, qerd) : null;
  const resend = [PALETTE_RESEND_E143, DISPLAY_SYNC_SEND_E143, SYNC_SEND_E143].map(at);
  const dispq = { ...(qewr !== null && { sends: displaySends(img, qewr) }), ...(loop !== null && { loop, receive: displayReceive(img, loop, qerd), start: displayStart(img, loop, qerd) }),
    ...(loop !== null && qewr !== null && { replies: displayReplies(img, loop, qewr) }),
    ...(!resend.includes(null) && { resend: resendReturn(img, ...resend) }) };
  if (Object.keys(dispq).length) facts.dispq = dispq;
  // (no wrappers where the getter is not placed: then bin/port.mjs places none of E143's, placedRulePlaces)
  const convert = stillConverter(img, at), still = convert !== null ? stillFields(img, convert) : null;
  const enlarge = at(ENLARGE_CONVERT_E143);
  facts.play = { wrappers: component !== null ? componentWrappers(img, component) : [], ...(convert !== null && { still: still && { convert, ...still } }), index: { record: indexRecord(img) },
    zoom_steps: zoomSteps(img), ...(enlarge !== null && { enlarge_status: enlargeStatus(img, enlarge) }) };
  if (loader !== null) facts.text = { lang_setting: langSetting(img, loader) };
  const rows = aeRows(img);
  if (interp !== null && rows) throw new Error(`readPlacedFacts: the AE interpolation is placed at ${h8(interp)} and aeRows finds a row form at ${h8(rows.init)}`);
  if (interp !== null || rows) facts.ae = rows ?? aeInit(img, interp);
  const period = {};
  for (const [dev, { vtotal }] of Object.entries(FRAME_PERIOD_E143)) {
    const fn = at(vtotal);
    if (fn !== null) period[dev] = framePeriod(img, fn);
  }
  if (Object.keys(period).length) facts.frame_period = period;
  if (hwInit !== null) facts.hw_timer = hwTimer(img, hwInit);
  if (crtCall !== null) facts.crt = { clock_read: crtClockRead(img, crtCall) };
  const levelRet = at(LEVEL_POST_RETURN_E143), ipiPost = at(IPI_POST_E143);
  if (levelRet !== null && ipiPost !== null) facts.xcpu = { level_func: levelFunc(img, levelRet, ipiPost) };
  const rtos = { ...(kcb !== null && { init_task: initTask(img, kcb) }), ...(wup !== null && { ta_wu: taWu(img, wup) }), ...(tsnd !== null && { tsnd_sites: tsndSites(img, tsnd) }) };
  if (Object.keys(rtos).length) facts.rtos = rtos;
  if (flashSave !== null) facts.store = { ...(dbInit !== null && { db_save: dbSave(img, dbInit, flashSave) }), app_saves: appSaves(img, flashSave) };
  const boot = at(REGISTRY_INIT_E143), save = at(STORE_SAVE_E143), nandWrite = at(NAND_WRITE_E143);
  if (![boot, save, nandWrite, dbInit].includes(null) && facts.store?.db_save !== undefined) {
    facts.nvram = nvramStores(img, { boot, save, write: nandWrite, cflush: at(K_CFLUSH_E143), dbInit, dbSave: facts.store.db_save });
  }
  const touchLen = touchArgs(img, tpWrite, tpRead);
  if (Object.keys(touchLen).length) facts.touch_args = touchLen;
  const dial = dialPtr !== null ? dialStore(img, dialPtr) : undefined;
  if (dial !== undefined) facts.dial = dial;
  const uiPost = at(UI_IN_POST_E143), uiSink = at(UI_IN_SINK_E143);
  const inject = uiInject(img);
  const uiIn = { ...(inject !== undefined && { inject }), ...(kcb !== null && uiFlag !== null && { task: uiInTask(img, kcb, uiFlag) }), ...(uiPost !== null && uiSink !== null && { forward: uiInForward(img, uiPost, uiSink) }) };
  if (Object.keys(uiIn).length) facts.ui_in = uiIn;
  if (kcb !== null) {
    const off = flashSave !== null ? powerOff(img, flashSave) : undefined;
    facts.power = { task: powerTask(img, kcb), ...(flashSave !== null && { off }), ...(off && { later: powerLater(img, off.pwr.init), sleep: powerSleep(img, kcb, flashSave) }) };
    const expander = portExpander(img, kcb);
    if (expander !== null) facts.port_expander = expander;
  }
  const pixmap = pixelMapping(img);
  if (pixmap !== undefined) facts.pixel_map = pixmap;
  const acc = kcb !== null ? accelerometer(img, kcb) : undefined;
  if (acc !== undefined) facts.acc = acc;
  const tpStart = kcb !== null && tpTask !== null && taSt !== null ? touchStart(img, kcb, tpTask, taSt) : undefined;
  if (tpStart !== undefined) facts.touch_start = tpStart;
  const uiOut = kcb !== null && taSt !== null ? uiOutStart(img, kcb, taSt) : undefined;
  if (uiOut !== undefined) facts.ui_out_start = uiOut;
  const hasTouch = touchDriver(img);
  const tpMask = hasTouch ? at(TP_MASK_E143) : null;
  if (tpMask !== null) facts.touch_mask = { word: touchMask(img, tpMask) };
  facts.touch_regs = (tpWrite !== null && tpRead !== null && hasTouch ? touchRegList(img, tpWrite, tpRead) : undefined) ?? null;
  const evWt = at(OLYEVWT_E143);
  if (tpTask !== null && evWt !== null && qerd !== null) facts.touch_task = touchQueue(img, tpTask, evWt, qerd);
  const modeSet = takeFrame !== null ? frameModeSet(img, takeFrame) : undefined;
  if (modeSet !== undefined) facts.frame_mode = { set: modeSet };
  const planeSet = modeSet ?? at(FRAME_MODE_SET_E143), plane = planeSet !== null ? framePlane(img, planeSet) : undefined;
  if (plane !== undefined) facts.frame_plane = plane;
  if (!propSites.includes(null)) {
    const device = propDevice(img, propSites), evf = evfCode(img, device);
    facts.prop = { device, ...(evf !== undefined && { evf_code: evf }) };
  }
  const focalNow = at(LENS_FOCAL_NOW_E143), zoomTable = focalNow !== null ? lensZoomTable(img, focalNow) : undefined;
  const lensRecord = at(LENS_RECORD_E143);
  if (zoomTable !== undefined && lensRecord !== null) facts.lens_record = { zoom_table: zoomTable, static: lensStatic(img, lensRecord) };
  const lensQueue = at(LENS_COMMAND_QUEUE_E143);
  const lens = kcb !== null && taSt !== null && qerd !== null && lensQueue !== null ? lensDriver(img, { kcb, taSt, qerd, commandQueue: lensQueue }) : undefined;
  if (lens !== undefined) facts.lens_driver = lens;
  const lensState = at(LENS_STATE_E143);
  facts.lens_lock = lensState !== null ? lensLock(img, lensState) : null;
  const reactiveVts = Object.entries(REACTIVE_VT_E143).map(([k, v]) => [k, at(v)]);
  if (reactiveVts.every(([, v]) => v !== null)) facts.reactives = Object.fromEntries(reactiveVts.map(([k, v]) => [k, reactive(img, v, k)]));
  const rails = lens !== undefined ? railControl(img, kcb) : undefined;
  if (rails !== undefined) facts.rail_control = rails;
  const recF = kcb !== null ? recFile(img, kcb) : undefined, rec = recF ?? (kcb !== null ? recFileQueue(img, kcb) ?? recFileInline(img, kcb) : undefined);
  if (rec !== undefined) facts.rec_file = rec;
  // the E118 family's REC version (recFileFrame: REC_FILE on its queue alone, the file context in the record's frame)
  const recFrame = rec === undefined && kcb !== null ? recFileFrame(img, kcb) : undefined;
  if (recFrame !== undefined) facts.rec_file = recFrame;
  // the exposure and the focal length of a still's Exif as S-EXIFPRM converts them, on the bodies whose EXIF set the
  // lab does not run (rec_file's exif without a set); null where exifShot reads none: the template's values stay
  if (facts.rec_file !== undefined && facts.rec_file.exif.set === undefined) facts.exif_shot = exifShot(img) ?? null;
  // REC_IMAGE's parts where REC is recFile's version (REC_FILE on its flag, which REC's shared init binds); the
  // versions with REC_FILE on its queue alone have their own rule, which reads E144, E148, E139 and E145 of
  // recFileQueue's and E129 and E132 of recFileInline's; null where neither reads the task (S-RECIMAGE)
  if (recF !== undefined) facts.rec_image = recImage(img, kcb, recF);
  else if (facts.rec_file !== undefined) facts.rec_image = (rec !== undefined ? recImageQueue(img, kcb, rec) : undefined) ?? null;
  // Dual Independent's second image (SlotNo, the double-slot buffer, the slots' settings and file types), on the same
  if (recF !== undefined) facts.dual_slot = dualSlot(img, recF);
  // TAKE's requests as S-MODPOST and S-TAKERDY take them, on the same bodies (E143, E146, E147)
  if (recF !== undefined) facts.take_requests = takeRequests(img, at, qewr);
  // TAKE's take-complete event as S-TAKECMPL posts it, on the same bodies
  if (recF !== undefined) facts.take_complete = takeComplete(img, at);
  // TAKE_FOCUS's AF result as S-AFRESULT publishes it, and REC_IMAGE's take-free event as S-TAKEFREE publishes it, on
  // the same bodies
  if (recF !== undefined) facts.af_result = afResult(img, at);
  // whether S1 runs an AF (the ids of the sequence parts' focus-mode test) as HALF_AF asks it, on the same bodies
  if (recF !== undefined) facts.half_af = halfAf(img, at);
  if (recF !== undefined) facts.take_free = takeFree(img, at);
  // REC_MAIN's receive of a request as S-RECREQ runs it for an HDR merge, on the same bodies
  if (recF !== undefined) facts.rec_request = recRequest(img, at);
  // the movie module's copy as S-MOVFRAMES writes it, on the same bodies
  if (recF !== undefined) facts.movie_frames = movieFrames(img, at);
  // the movie's time left counted down as S-MOVLEFT runs it, on the same bodies
  if (recF !== undefined) facts.movie_left = movieLeft(img, at, facts.movie_frames);
  if (recF !== undefined) facts.movie_timecode = movieTimecode(img, at);
  // the movie recorder's file as S-MOVFILE makes it, on the same bodies
  if (recF !== undefined) facts.movie_file = movieFile(img, at);
  // TAKE's exposure for a still's record as S-EXIFPRM gives it, on the same bodies
  if (recF !== undefined) facts.take_exposure = takeExposure(img, at);
  // TAKE's shot for a still as H-SHOTALLOC allocates it, on the same bodies
  if (recF !== undefined) facts.take_shot = takeShot(img);
  // TAKE's own fills of a still's shot as H-TAKEFILLS runs them, on the same bodies
  if (recF !== undefined) facts.take_fills = takeFills(img, at, recF.exif);
  // the play module's start and its view decode at the image library, on the same bodies
  const playIssue = recF !== undefined ? at(PLAY_ISSUE_E143) : null, playStarts = recF !== undefined ? playTasks(img) : undefined;
  if (playStarts !== undefined) facts.play.tasks = playStarts;
  if (playIssue !== null) facts.play.decode = playDecode(img, playIssue);
  // CPU 3's MDET and the subject frames, on the same bodies
  if (recF !== undefined) Object.assign(facts, mdetFacts(img, at));
  const apiReturn = at(API_SEND_RETURN_E143);
  if (apiReturn !== null) facts.api = { ...apiTargets(img, apiReturn), pc_pd: objectNameId(img, PC_PD_NAME) };
  return facts;
}

// What the rules read from one body (src/fw/ports.mjs FACTS[code], written by bin/port.mjs): img is its main block
// expanded in place (src/fw/expand.mjs with preload []), family its board family's facts (src/fw/board.mjs: reset_head,
// sram, sram_size, vsc), resLoad its resource block's load address (src/lab/resources.mjs loadAddress). Returns {board:
// {core_byte, library, preload, vector_page, dram_size}} for a family whose reset head copies with the flash-copy
// routine (only vector_page and dram_size for reset_head null, the E143 family's; and vsc: {levels} on a kind-3 VSC's), {res: {font_limit, string_limit}},
// {menu: {list_menu, tab_memory, page_memory, take, caller, task}}, {kernel: {cpus, handlers}}, {errlog: {entry}}, {scpu: {backup, watchdog}}, {display:
// {change_task, change_entry, queue_word, queue_id, task_init, frame_wait, timer_sleep, sync, face_colour}}, {timer:
// {reload_less_one}}, {dial: {select, select_end, table_ptr, table0}}, {touch_panel: {driver}}, {lens: {mount, focal, flags, aperture, focus}}, {ae_plan: {tv, sv, av}}, {ae_result: {writer, spot, esp, ..}}, {ae_meter: {job, state, record, ..}} (E143, E146 and E147 alone), {gui_events: {animation_end}}, {iic:
// {waits}}, {touch: {i2c_write, i2c_read}}, {touch_api: {open}}, {touch_int: {wait, poll, word}},
// {board: {tp_int}, touch_pin: {callback, gio_slots}}, {shooting: {start, end, auto_through}}, {release: {cancel_recview, self_timer}}, {func_direct:
// {run, id}}, {movie_second: {fn, time, rec}} (none on E143, E146 and E147), {touch_shoot: {exec, area: {tra, fn, object, alloc}, gesture: {tra, kind}}}, {sound_level: {request, end}}, {broker: {init}}, {card: {shots_query, detect, movie_rate, protect}}, {boot: {key, stage}}, {sections: {loader, switch, table, copied, ends, head}} (null where its rule reads none), {dpc: {init}} (with board.dpc), {sio: {tx_start, rx_start, done, dispatch, restart, channels}}, {storage: {init, tasks, fileclbk, nand, command, album_init, status, cflush, names}}, {power_off: {usb_disconnect}}, {gui: {stride, height,
// banks, kind3}}, {recview: {word, standby}}, {cbs: {NAME: code}}, {mode_dial: {table, names}}, {prop_store: {init,
// objects}}, {mm_init} and {ctors: [[table, count]]} (no memories, take, GUI task, handlers, task init, timer sleep, face colour, timer,
// dial, touch, touch_api, shooting, func_direct, boot, dpc, sio, power_off, cbs or prop_store part where its rule reads
// none; sync and recview null where their rules read none (none of the 18); touch_int null where its rule reads
// none, every body but E120 and E122; board.tp_int and touch_pin where touchIntPin reads them (the E144 and E118
// families' bodies with a touch panel), none elsewhere; the frame wait null where its rule reads none, E120's, which
// S-FRAMEWAIT then
// leaves out,
// src/lab/menu.mjs; mm_init null where its rule reads none, every body but the E118 family's). Throws for a reset_head with no rule here, and where a rule throws.
export function readFacts({ img, family, resLoad }) {
  const facts = {};
  if (family.reset_head === 'flash-copy') {
    const { library, preload } = resetHead(img);
    facts.board = { core_byte: coreByte(img, family.sram, family.sram_size), library, preload };
  } else if (family.reset_head !== null) throw new Error(`readFacts: board reset_head ${JSON.stringify(family.reset_head)} has no rule here`);
  facts.board = { ...facts.board, vector_page: vectorPage(img) };
  if (family.vsc.kind === 3) facts.board.vsc = { levels: vscLevels(img, family.vsc.base) };
  const { font, string } = resLoader(img, resLoad);
  facts.res = { font_limit: font.limit, string_limit: string.limit };
  const take = guiTake(img);
  const caller = guiCaller(img, take), task = guiTask(img);
  facts.menu = { list_menu: listMenu(img), ...menuMemory(img), ...(take !== undefined && { take, caller }), ...(task !== undefined && { task }) };
  const cpus = kernelCpus(img), handlers = handlerTables(img, cpus), ipi = ipiTables(img, cpus);
  facts.kernel = { cpus, ...(handlers !== undefined && { handlers }), ...(ipi !== undefined && { ipi }) };
  facts.mutex = kernelMutex(img);
  facts.errlog = { entry: errlogEntry(img) };
  facts.api_methods = apiMethods(img);
  const attrs = fontAttrs(img);
  if (attrs !== undefined) facts.font_attrs = attrs;
  facts.scpu = { backup: scpuBackup(img), watchdog: scpuWatchdog(img) };
  const cut = powerCut(img, facts.board.library ?? null), fill = sleepFill(img);
  if (cut !== null) facts.power_cut = cut;
  if (fill !== null) facts.sleep = fill;
  const frame = frameWait(img), sleep = timerSleep(img), sync = displaySync(img);
  const taskInit = displayTaskInit(img), faceColour = faceColourSet(img), through = throughApi(img);
  facts.display = {
    change_task: displayChangeTask(img), change_entry: displayChangeEntry(img), ...displayQueue(img),
    ...(taskInit !== undefined && { task_init: taskInit }),
    init_2nd: displayInit2nd(img),
    frame_wait: frame ?? null, ...(sleep !== undefined && { timer_sleep: sleep }),
    sync: sync ?? null, ...(faceColour !== undefined && { face_colour: faceColour }), through: through ?? null,
  };
  const lessOne = timerReloadLessOne(img);
  if (lessOne !== undefined) facts.timer = { reload_less_one: lessOne };
  const dial = dialSelect(img);
  if (dial !== undefined) facts.dial = dial;
  facts.touch_panel = { driver: touchDriver(img) };
  facts.lens = { mount: lensMount(img), focal: builtinFocal(img), flags: lensWords(img), aperture: lensAperture(img), focus: lensFocus(img) };
  facts.ae_plan = aePlan(img);
  facts.ae_result = aeResult(img);
  const meter = aeMeter(img);
  if (meter !== undefined) facts.ae_meter = meter;
  facts.gui_events = { animation_end: animationEnd(img) };
  facts.iic = { waits: iicWaits(img) };
  const touch = touchI2c(img);
  if (touch !== undefined) facts.touch = touch;
  const tpOpen = touchOpen(img);
  if (tpOpen !== undefined) facts.touch_api = { open: tpOpen };
  const shooting = shootingService(img);
  if (shooting !== undefined) facts.shooting = shooting;
  const shootEnd = shootingEnd(img);
  if (shootEnd !== undefined) facts.shooting_end = shootEnd;
  const release = releaseCalls(img);
  if (release !== undefined) facts.release = release;
  const direct = funcDirect(img);
  if (direct !== undefined) facts.func_direct = direct;
  const movie = funcMovie(img);
  if (movie !== undefined) facts.func_movie = movie;
  const second = movieSecond(img);
  if (second !== undefined) facts.movie_second = second;
  const touchShot = touchShoot(img);
  if (touchShot !== undefined) facts.touch_shoot = touchShot;
  const sound = soundLevel(img);
  if (sound !== undefined) facts.sound_level = sound;
  facts.broker = { init: brokerInit(img) };
  facts.card = { shots_query: shotsQuery(img), detect: cardDetect(img), movie_rate: movieRate(img) };
  facts.boot = bootState(img);
  facts.sections = sectionLoader(img);
  facts.section_tiers = sectionOrder(img, facts.boot.stage, facts.sections)?.tiers ?? null;
  facts.mm_init = mmInit(img);
  const wifi = wifiManager(img);                             // S-WIFIMNGR's reads
  if (wifi !== undefined) facts.wifi_manager = wifi;
  const dpc = deferredCalls(img);
  if (dpc !== undefined) { facts.board.dpc = { triggers: dpc.triggers, irqs: dpc.irqs }; facts.dpc = { init: dpc.init }; }
  facts.encoder = encoderInit(img);
  if (facts.encoder.refused === undefined) facts.board.encoder = { base: facts.encoder.base, irq: facts.encoder.irq };
  const adc = adDriver(img);
  if (adc !== undefined) facts.adc = adc;
  const sio = sioDriver(img);
  if (sio !== undefined) facts.sio = sio;
  const storage = fileSystem(img);
  if (storage !== undefined) facts.storage = storage;
  // the second card slot (cardSlots), on a body whose card driver has two drives (E143's detect form, or UI_IN's)
  const slots = storage !== undefined ? cardSlots(img, storage.command, { drives: facts.card.detect.drives, shots: facts.card.shots_query }) : undefined;
  if (slots !== undefined) facts.card.slots = slots;
  const protect = cardProtect(img);                                  // the card's lock switch, where the rule reads its pin
  if (protect !== undefined) facts.card.protect = protect;
  const media = mediaHls(img, storage);
  if (media !== undefined) facts.media = media;
  facts.recorder = recorder(img);
  facts.dcf = { counts: dcfCounts(img) };
  facts.erase = pictureErase(img);
  facts.picture_edit = pictureEdit(img);
  facts.media_status = mediaStatus(img);
  facts.mount_state = mountState(img);
  const usbOff = usbPowerOff(img);
  if (usbOff !== undefined) facts.power_off = { usb_disconnect: usbOff };
  facts.gui = guiCanvas(img);
  if (family.dram_rule !== 'mm-bank0' && family.dram_rule !== 'gui') throw new Error(`readFacts: board dram_rule ${JSON.stringify(family.dram_rule)} has no rule here`);
  facts.board.dram_size = family.dram_rule === 'mm-bank0' ? mmDramSize(mmBank0(img), facts.gui) : dramSize(facts.gui);
  facts.board.lv_bank = lvBank(img);
  const recview = recViewStandby(img);
  facts.recview = recview ?? null;
  facts.touch_int = touchIntWait(img) ?? null;
  const tpPin = touchIntPin(img, facts.board?.preload ?? []);
  if (tpPin !== undefined) { facts.board.tp_int = tpPin.board; facts.touch_pin = { callback: tpPin.callback, gio_slots: tpPin.gio_slots }; }
  const cbs = cbsIds(img);
  if (cbs !== undefined) facts.cbs = cbs;
  facts.mode_dial = modeDial(img);
  const propStoreInit = propStore(img);
  if (propStoreInit !== undefined) facts.prop_store = propStoreInit;
  facts.ctors = ctorTables(img);
  facts.hdmi = { calib: hdmiCalib(img) };
  facts.strobe_charge = strobeCharge(img);
  facts.pic_sizes = picSizes(img);
  facts.shoot_hist = shootHistogram(img);
  return facts;
}

// The E143 addresses the rules place in a body (bin/port.mjs rulePairs, src/fw/place.mjs placer): E143 address -> {to,
// how}. rulePlaces(facts), from readFacts' result: E143's touch-panel I2C functions at the traced ones (touchI2c, how
// 'touch-trace'); the shooting service's start and end at their traces' loads (shootingService, 'service-trace'); the
// GUI task's take after its receive loop (guiTake, 'take-loop') and its caller word after it (guiCaller,
// 'take-caller'); the GUI task's entry at its start trace's load (guiTask, 'task-trace'); the function direct start after its checks (funcDirect, 'direct-checks'); the event broker init by its opening and slot loop (brokerInit, 'broker-slots'); the
// error log by its test of the id's module (errlogEntry, 'module-test'); the interrupt handler tables at the attach's
// stores (handlerTables, 'attach-stores'); the inter-CPU post's descriptors and doorbell registers where the post
// indexes them (ipiTables, 'post-index'); the kernel's mutex lock and unlock by their openings (kernelMutex,
// 'mutex-opening'); the font attribute table's word at its allocation's store (fontAttrs, 'attr-store'); the
// menu's setting write and the GUI's paint question by the ids they send (apiMethods, 'api-id'); the
// remaining-shots query at the callee whose
// result the application's getAvailableShootCount stores (shotsQuery, 'shots-method'); the SD card's HLS media status
// word at the one its setter's medium 4 stores (mediaStatus, 'status-setter'), its mount state word at the one the
// mount state's setter stores for medium 4 (mountState, 'mount-setter'); the touch panel's open by its
// trace or its form (touchOpen, 'open-rule'); the display task init as the function that creates the DISPLAY queue
// (displayTaskInit, 'queue-init'); the face plane's colour setter at the one that loads its trace (faceColourSet,
// 'cpdata-trace'); the through-image API by its form and the display state at the record its driver indexes (throughApi,
// 'th-form'); the lens driver's attach and valid flags at lens 0's words where it keeps a word per lens
// (lensWords, 'lens-words'), its aperture derive at the function that copies the apertures (lensAperture,
// 'aperture-copy').
export function rulePlaces(facts) {
  return new Map([
    ...Object.entries(facts.touch ?? {}).map(([k, to]) => [TOUCH_E143[k], { to, how: 'touch-trace' }]),
    ...Object.entries(facts.shooting ?? {}).map(([k, to]) => [SHOOTING_E143[k], { to, how: 'service-trace' }]),
    ...(facts.menu.take !== undefined ? [[GUI_TAKE_E143, { to: facts.menu.take, how: 'take-loop' }]] : []),
    ...(facts.menu.caller !== undefined ? [[GUICALLER_E143, { to: facts.menu.caller, how: 'take-caller' }]] : []),
    ...(facts.menu.task !== undefined ? [[GUI_TASK_E143, { to: facts.menu.task, how: 'task-trace' }]] : []),
    ...(facts.func_direct ? [[FUNC_DIRECT_E143, { to: facts.func_direct.run, how: 'direct-checks' }]] : []),
    [BROKER_E143, { to: facts.broker.init, how: 'broker-slots' }],
    [ERRLOG_E143, { to: facts.errlog.entry, how: 'module-test' }],
    ...(facts.kernel.handlers !== undefined ? [[HANDLER_TABLE_E143, { to: facts.kernel.handlers, how: 'attach-stores' }]] : []),
    ...(facts.kernel.ipi !== undefined ? [[IPI_DESC_E143, { to: facts.kernel.ipi.desc, how: 'post-index' }], [IPI_REGS_E143, { to: facts.kernel.ipi.regs, how: 'post-index' }]] : []),
    ...['loc', 'unl'].filter((k) => facts.mutex?.[k] != null).map((k) => [MUTEX_E143[k], { to: facts.mutex[k], how: 'mutex-opening' }]),
    ...(facts.font_attrs !== undefined ? [[FONT_ATTRS_E143, { to: facts.font_attrs, how: 'attr-store' }]] : []),
    ...Object.entries(facts.api_methods ?? {}).map(([k, to]) => [API_METHODS_E143[k], { to, how: 'api-id' }]),
    [SHOTS_QUERY_E143, { to: facts.card.shots_query, how: 'shots-method' }],
    [MEDIA_STATUS_E143, { to: facts.media_status, how: 'status-setter' }],
    [MOUNT_STATE_E143, { to: facts.mount_state, how: 'mount-setter' }],
    ...(facts.touch_api ? [[TP_OPEN_E143, { to: facts.touch_api.open, how: 'open-rule' }]] : []),
    ...(facts.display.task_init !== undefined ? [[DISPLAY_TASK_INIT_E143, { to: facts.display.task_init, how: 'queue-init' }]] : []),
    ...(facts.display.face_colour !== undefined ? [[FACE_COLOUR_SET_E143, { to: facts.display.face_colour, how: 'cpdata-trace' }]] : []),
    ...(facts.display.through ? ['api', 'state'].map((k) => [THROUGH_E143[k], { to: facts.display.through[k], how: 'th-form' }]) : []),
    ...(facts.lens.flags ? ['attach', 'valid'].map((k) => [LENS_DRIVER_E143.flags[k], { to: facts.lens.flags[k], how: 'lens-words' }]) : []),
    ...(facts.lens.aperture !== null ? [[LENS_APERTURE_E143, { to: facts.lens.aperture, how: 'aperture-copy' }]] : []),
  ]);
}
// placedRulePlaces(facts, e143, place), from readPlacedFacts' result (e143: E143's main block; place: the port's
// place(), E143 address -> {to} or null): E143's AE init at the one the interpolation's wrapper follows (aeInit, how
// 'ae-wrapper') or at the row form's (aeRows, 'ae-rows'), and there the exposure plan at the block its calculation
// copies it to (aePlanCommit, 'plan-commit'); E143's frame period words at the words the getters after the
// vtotal functions read (framePeriod, 'period-getter'); each of E143's play component wrappers (componentWrappers,
// 'component-method') at the wrapper here that calls the place of its method, or the same vtable slot; where its method
// is not placed, at the wrapper the map placed it on if no other took that one; else, or where two of E143's would
// share one, unplaced (E137's map put getSelectPicNumber on 0x507bc194, which gets another object, D); CPU 0's init
// task at its static task table's row of task 1 (initTask, 'task-table'); OlyTaWu at the wup_tsk caller with its
// opening (taWu, 'wup-opening'); the DISPLAY task loop at the static task that runs to the DISPLAY queue's receive
// (displayLoop, 'queue-receive'); the UI_IN task at the static task that runs to its flag word's load (uiInTask,
// 'flag-wait'); the touch init and the touch task's id word at the boot's start of the touch task (touchStart,
// 'task-start'); the touch task's flag word at the word its loop waits on (touchQueue, 'touch-wait'); the touch
// gesture mask's word at the mask set's store (touchMask, 'mask-store'); the DB init's
// flash save return at the one call of the flash save in the DB init (dbSave, 'db-save'); the hardware-timer table
// pointer at the word the hardware-timer init keeps it in, unplaced where the init indexes a fixed table (hwTimer,
// 'timer-init'); the C-runtime clock read at the target of the call at the place of E143's
// (crtClockRead, 'call-target'); the frame display mode set at the one the TAKE request's clamp calls (frameModeSet,
// 'take-clamp'); the AF upload at the frame plane's mode-3 upload, unplaced where the plane has none (framePlane,
// 'plane-mode'); the function the audio level's request posts to CPU 2 at that post's load (levelFunc, 'post-load');
// the dial init at the dial-table store's select where dialStore reads it (dialStore, 'dial-store'); the setting write
// at the wrapper after the getter's (settingSet, 'after-getter'); UI_IN's code entry at the first calling function after
// the mode dial's loop (uiInject, 'after-dial').
export function placedRulePlaces(facts, e143, place) {
  const out = new Map();
  if (facts.store?.db_save !== undefined) out.set(DB_SAVE_RETURN_E143, { to: facts.store.db_save, how: 'db-save' });
  if (facts.setting_set !== undefined) out.set(SETTING_SET_E143, { to: facts.setting_set, how: 'after-getter' });
  if (facts.rtos?.init_task !== undefined) out.set(INIT_TASK_E143, { to: facts.rtos.init_task, how: 'task-table' });
  if (facts.rtos?.ta_wu !== undefined) out.set(OLYTAWU_E143, { to: facts.rtos.ta_wu, how: 'wup-opening' });
  if (facts.dispq?.loop !== undefined) out.set(DISPLAY_LOOP_E143, { to: facts.dispq.loop, how: 'queue-receive' });
  for (const [k, to] of (facts.dispq?.replies ?? []).entries()) out.set(DISPLAY_REPLIES_E143[k], { to, how: 'reply-pair' });
  if (facts.dispq?.resend !== undefined) out.set(RESEND_RETURN_E143, { to: facts.dispq.resend, how: 'sync-send' });
  if (facts.app?.module9_outline !== undefined) out.set(MODULE9_OUTLINE_E143, { to: facts.app.module9_outline, how: 'module9-pair' });
  if (facts.app?.module9_pair !== undefined) out.set(MODULE9_PAIR_E143, { to: facts.app.module9_pair, how: 'module9-pair' });
  if (facts.ui_in?.task !== undefined) out.set(UI_IN_E143, { to: facts.ui_in.task, how: 'flag-wait' });
  if (facts.ui_in?.inject !== undefined) out.set(UI_INJECT_E143, { to: facts.ui_in.inject, how: 'after-dial' });
  if (facts.touch_start) {
    out.set(TOUCH_INIT_E143, { to: facts.touch_start.init, how: 'task-start' });
    out.set(TOUCH_TASK_ID_E143, { to: facts.touch_start.id_word, how: 'task-start' });
  }
  if (facts.touch_task) out.set(TP_FLAG_E143, { to: facts.touch_task.flag, how: 'touch-wait' });
  if (facts.touch_mask) out.set(TP_MASK_WORD_E143, { to: facts.touch_mask.word, how: 'mask-store' });
  if (facts.ae) out.set(AE_INIT_E143, { to: facts.ae.init, how: facts.ae.rows === undefined ? 'ae-wrapper' : 'ae-rows' });
  if (facts.ae?.plan !== undefined) out.set(AE_PLAN_E143, { to: facts.ae.plan, how: 'plan-commit' });
  for (const [dev, to] of Object.entries(facts.frame_period ?? {})) out.set(FRAME_PERIOD_E143[dev].word, { to, how: 'period-getter' });
  if (facts.xcpu) out.set(LEVEL_FUNC_E143, { to: facts.xcpu.level_func, how: 'post-load' });
  if (facts.hw_timer) out.set(HW_TIMER_PTR_E143, { to: facts.hw_timer.ptr ?? null, how: 'timer-init' });
  if (facts.crt) out.set(K_CRT_134D_E143, { to: facts.crt.clock_read, how: 'call-target' });
  if (facts.frame_mode) out.set(FRAME_MODE_SET_E143, { to: facts.frame_mode.set, how: 'take-clamp' });
  if (facts.frame_plane) out.set(AF_UPLOAD_E143, { to: facts.frame_plane.uploads[2], how: 'plane-mode' });
  if (facts.dial?.init !== undefined) out.set(DIAL_INIT_E143, { to: facts.dial.init, how: 'dial-store' });
  if (facts.icons) {
    out.set(ICON_TABLE_E143, { to: facts.icons.table, how: 'icon-store' });
    out.set(ICON_AUX_E143, { to: facts.icons.aux, how: 'icon-store' });
  }
  if (facts.api_object) out.set(API_OBJECT_E143, { to: facts.api_object.word, how: 'api-getter' });
  if (facts.gui_devices) out.set(GUI_DEVICES_E143, { to: facts.gui_devices.devices, how: 'device-loop' });
  if (facts.play) {
    const here = facts.play.wrappers, pairs = new Map();
    for (const w of componentWrappers(e143, COMPONENT_GETTER_E143)) {
      const m = w.method === undefined ? null : place(w.method)?.to ?? null;
      const hits = here.filter((x) => (w.method === undefined ? x.slot === w.slot : m !== null && x.method === m));
      pairs.set(w.entry, hits.length === 1 ? hits[0].entry : w.method !== undefined && m === null ? { map: place(w.entry)?.to ?? null } : null);
    }
    const taken = new Set([...pairs.values()].filter((t) => typeof t === 'number'));
    const to = new Map([...pairs].map(([v, t]) => [v, typeof t === 'number' || t === null ? t : here.some((x) => x.entry === t.map) && !taken.has(t.map) ? t.map : null]));
    const claims = [...to.values()].filter((t) => t !== null);
    for (const [v, t] of to) out.set(v, { to: claims.indexOf(t) === claims.lastIndexOf(t) ? t : null, how: 'component-method' });
  }
  return out;
}
