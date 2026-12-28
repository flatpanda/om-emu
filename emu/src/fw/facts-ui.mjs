// The rules of facts.mjs for the screens and what they stand on: display, menus, settings, the kernel's tables.
import { insnLength } from '../core/cpu.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';
import {
  CBS_E143, INDEX_READ, LOADER_SPAN, MENU_STATE_NAMES, RES_SUB_SPAN, RES_TABLES_SPAN, VSC_LEVEL_WORDS, cached,
} from './facts-const.mjs';
import {
  EVENT9, LATER_SPAN, N4, bytesAt, callAt, callScan, callsTo, callsWhere, entryOf, fileSystem, findBytes, findString,
  halfLoads, hasString, headCopies, imageBase, isRet, loadAt, loadsOf, oneAt, runsTo, s32, sectionLoader, taskRows,
  taskRunningTo, wholeTo, wordsOf,
} from './facts-scan.mjs';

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

// The kernel's cache maintenance of a range (src/lab/menu.mjs K-CRANGE, src/lab/strict.mjs cache-range): services
// in a row, clean and invalidate, clean, and on 11 bodies invalidate, each `mov 128,d2; clr d3; mov d3,mdr; mov d0,d3; divu d2,d3; mov
// mdr,d3; cmp 0,d3; bne; ..the same on d1..; beq; mov -1,d0; bra; call BODY` (E148's first at 0x50823324, D): it refuses
// an address or a size that is not a multiple of 128 and calls its routine with both. Three on E143, E146, E147, E144,
// E148, E139, E134, E137, E142, E140 and E145; the first two alone on E125, E133, E130, E129 and E132, none on E118, E120
// and E122 (X, a byte scan). img is the run-time image. Returns {services, cleanInvalidate, clean, invalidate (null
// where the build has none)} (run-time addresses, the last three the routines), or null without one; throws for another
// count.
const RANGE_SERVICE = [0x2e, 0x80, 0x00, 0x0c, 0xf2, 0xfe, 0x83, 0xf2, 0x7b, 0xf2, 0xe3, 0xaf, 0x00, 0xc9, 0x0e, 0x0c, 0xf2, 0xfe, 0x87, 0xf2, 0x7b, 0xf2, 0xe3, 0xaf, 0x00, 0xc8, 0x06, 0x80, 0xff, 0xca, 0x07];
export function cacheRange(img) {
  const hits = [];
  for (let o = img.indexOf(RANGE_SERVICE[0]); o >= 0; o = img.indexOf(RANGE_SERVICE[0], o + 1)) if (bytesAt(img, o, RANGE_SERVICE)) hits.push(o);
  if (!hits.length) return null;
  if (hits.length !== 2 && hits.length !== 3) throw new Error(`cacheRange: ${hits.length} range services, want 2 or 3`);
  const { base } = imageBase(img);
  const [cleanInvalidate, clean, invalidate = null] = hits.map((o) => {
    const c = callAt(img, o + RANGE_SERVICE.length);
    if (c === null) throw new Error(`cacheRange: no call after the test at ${h8(base + o)}`);
    return base + c.to;
  });
  return { services: hits.map((o) => base + o), cleanInvalidate, clean, invalidate };
}

// The one long hold of the kernel's lock in stock firmware (src/fw/strict-allow.mjs irq-held): a function run four times at
// the start clears an 8 KiB table and fills it again with the lock held, `clr d0; mov 0x2000,d1; call; call; mov
// (16,sp),d0; call; mov (20,sp),d0; call UNLOCK` (E143 0x50040858, D). Once on each of the 19 bodies
// (X, a byte scan). img is the block. Returns the unlock's return address (disassembly notation), or null where
// the build has none; throws for two.
const HOLD_CLEAR = [0x00, 0x2d, 0x00, 0x20], HOLD_STEPS = [[], [], [0x58, 0x10], [0x58, 0x14]];
export function startHold(img) {
  const hits = [];
  for (let o = img.indexOf(HOLD_CLEAR[1]); o >= 0; o = img.indexOf(HOLD_CLEAR[1], o + 1)) {
    if (!bytesAt(img, o - 1, HOLD_CLEAR)) continue;
    let p = o - 1 + HOLD_CLEAR.length;
    if (HOLD_STEPS.every((args) => { const c = bytesAt(img, p, args) ? callAt(img, p + args.length) : null; p += args.length + (c?.len ?? 0); return c !== null; })) hits.push(p);
  }
  if (hits.length > 1) throw new Error(`startHold: ${hits.length} table clears under the lock, want 1`);
  return hits.length ? 0x50000000 + hits[0] : null;
}

// The display module's kind tables (src/lab/strict.mjs kind-swap): KIND_ROWS.length rows of KIND_MODES words, one word per
// window mode, functions of the image: a mode's plane, its start, its frame, its frame data and its end. Modes 1, 2 and 3
// share one kind, so a row's words 1 to 3 are equal; the others follow in the order the modes' functions lie in the
// block. Found by that shape once on E148, E144, E139 and E143 (X, a scan of the blocks) and named from E148's code (D);
// on none of the 15 others (X). img is the
// run-time image, base its address. Returns {at, end, modes} (run-time), or null; throws for two.
export const KIND_ROWS = ['plane', 'start function', 'frame function', 'frame data', 'end function'], KIND_MODES = 11;
const KIND_SPAN = 0x200;               // a row's functions lie within this many bytes
export function kindTables(img, base) {
  const end = base + img.length, total = 4 * KIND_ROWS.length * KIND_MODES, hits = [];
  const w = new Uint32Array(img.buffer.slice(img.byteOffset, img.byteOffset + (img.length & ~3)));
  const row = (i) => {
    const a = w[i];
    if (w[i + 1] !== w[i + 2] || w[i + 2] !== w[i + 3] || a < base || a >= w[i + 1] || w[i + 1] >= w[i + 4]) return false;
    for (let k = 4; k < KIND_MODES - 1; k++) if (w[i + k] >= w[i + k + 1]) return false;
    const last = w[i + KIND_MODES - 1];
    return last < end && last - a < KIND_SPAN;
  };
  for (let i = 0; i + total / 4 <= w.length; i++) {
    if (row(i) && KIND_ROWS.every((_, r) => row(i + r * KIND_MODES))) hits.push(base + 4 * i);
  }
  if (hits.length > 1) throw new Error(`kindTables: ${hits.length} sets of tables, want 1`);
  return hits.length ? { at: hits[0], end: hits[0] + total, modes: KIND_MODES } : null;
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
// 0x602b9f58 and 0x602cb264; D). The loaders of E139 (0x50158830), E144 (0x50157432), E148 (0x50157d16) and E134
// (0x50151018, whose reads pass `mov 257,d1` where the others pass 1) read two more between the images and the large
// data (D): the type 17's index with a length of 0 (`clr d0`; the read then has nothing to read), and the type 18's,
// 1024 bytes whose buffer is stored and no table (E144 0x40600000: an area the firmware writes itself, 0x501583f0; the
// ROM's default takes its place where 7 bytes at +1017 differ from the default's, 0x501574fc..0x50157524); their
// sub-index loop holds the counter in d1 (`mov (d1,a0),d3` .. `cmp 11,d1`). Returns {last, read, sound, images, large,
// resource: {nand, len, buffer, table, at}, sub: {count, sizes, buffers, tables, at}, none (the type 17's) and user
// (the type 18's, no table), null where the loader has not the read} (at: disassembly addresses). Throws unless the
// span holds exactly that.
const RES_READ_TAIL = [0xf1, 0xd0, 0x28, 0x20, 0xfc, 0x81];
// an index read at offset o: {nand, len, fn (its offset), buffer, table (null: none stored), at}, or null
function indexRead(img, o) {
  if (!bytesAt(img, o, [0xfc, 0xdc]) || !bytesAt(img, o + 6, [0xf1, 0xe1])) return null;
  let q = o + 8, len = 0;
  if (img[q] === 0x2c) { len = img[q + 1] | img[q + 2] << 8; q += 3; } else if (img[q] === 0x00) q += 1; else return null;
  if (bytesAt(img, q, [0x85, 0x01])) q += 2; else if (bytesAt(img, q, [0x2d, 0x01, 0x01])) q += 3; else return null;
  const call = callAt(img, q);
  if (!call) return null;
  q += call.len;
  if (!bytesAt(img, q, [0xfc, 0x80])) return null;
  return { nand: u32(img, o + 2), len, fn: call.to, buffer: u32(img, q + 2), table: bytesAt(img, q + 6, RES_READ_TAIL) ? u32(img, q + 12) : null, at: 0x50000000 + o };
}
export function resTables(img, loader) {
  const at = (loader - 0x50000000) >>> 0, end = Math.min(at + RES_TABLES_SPAN, img.length - 40);
  if (!bytesAt(img, at, [0x00, 0xfc, 0x81]) || !bytesAt(img, at + 7, [0xfc, 0x81]) || !bytesAt(img, at + 13, [0xfc, 0x81])) {
    throw new Error(`resTables: ${h8(loader)} does not begin with 'clr d0; mov d0,(abs32)' three times`);
  }
  const reads = [], subs = [];
  let read = null;
  for (let o = at; o < end; o++) {
    const r = indexRead(img, o);
    if (r) {
      const fn = (0x50000000 + r.fn) >>> 0;
      if (read !== null && fn !== read) throw new Error(`resTables: the index reads at ${h8(loader)} call ${h8(read)} and ${h8(fn)}, want one function`);
      read = fn;
      reads.push({ nand: r.nand, len: r.len, buffer: r.buffer, table: r.table, at: r.at });
    }
    if (bytesAt(img, o, [0xfc, 0xdc]) && img[o + 6] === 0xf3 && (img[o + 7] === 0x30 || img[o + 7] === 0x34)) {
      const s = { sizes: u32(img, o + 2), at: 0x50000000 + o };
      for (let q = o; q < Math.min(o + RES_SUB_SPAN, end); q++) {
        if (bytesAt(img, q, [0xfc, 0xdd]) && bytesAt(img, q + 6, [0xf3, 0xc1])) s.buffers = u32(img, q + 2);
        if (bytesAt(img, q, [0xfc, 0xdc]) && bytesAt(img, q + 6, [0xf3, 0x44])) s.tables = u32(img, q + 2);
        if (img[q] === (img[o + 7] === 0x30 ? 0xa0 : 0xa5) && img[q + 2] === 0xc0 && s.count === undefined && s.tables !== undefined) s.count = img[q + 1];
      }
      subs.push(s);
    }
  }
  const one = (list) => (list.length === 0 ? null : list.length === 1 ? list[0] : undefined);
  const none = one(reads.filter((r) => r.len === 0)), user = one(reads.filter((r) => r.len !== 0 && r.table === null));
  const [sound, images, large, resource, ...more] = reads.filter((r) => r.len !== 0 && r.table !== null), sub = subs[0];
  if (!resource || more.length || none === undefined || user === undefined || subs.length !== 1 || sub.buffers === undefined || sub.tables === undefined || sub.count === undefined || !(large.at < sub.at && sub.at < resource.at)) {
    throw new Error(`resTables: at ${h8(loader)}: ${reads.length} index reads (want 4, or with one of no bytes and one without a table 6) and ${subs.length} sub-index loops (want 1, with its buffers, tables and count, between the third read and the fourth)`);
  }
  return { last: u32(img, at + 9), read, sound, images, large, resource, sub, none, user };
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
//   names the write function, whose second call (E143 0x5003f097, 0x10 into it) is the kernel's cache flush, between
//   the interrupts' save and restore: {fn, ret} its function and return address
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
// the getter at slot 8 (0x50e56abb: 1909, 1910, the page at 0x50e56adb, D), so the slot is tried at both 12 and 8, the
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

// The two tables a ListMenu page's value column looks a menu mode up in (facts 'menu.custom_values', 'menu.mode_alias';
// src/lab/menudata.mjs custom_value_handlers, mode_alias), each with the bound its look-up loop compares its counter to:
// - the custom-value handlers, {u16 mode, u16, u32 handler} x count: `add TABLE,a0; movhu (a0),d0; cmp dN,d0; bne; mov
//   (4,a0),d0; mov d0,(a2); bra; inc; ..; cmp count,dN; lcs` (E143 0x511bebb1, 36 entries; E146 0x511cdad2, 37; E147
//   0x511df66b and E148 0x50e58654, 39, D). A second loop of the form reads a table of one entry whose handler is null
//   (E143 0x511bcb21, E146 0x511cb91c, E147 0x511dd478, E148 0x50e56479, D): it is told apart by that handler
// - the mode aliases of one of those handlers, {u16 mode, u16 store mode} x count, after its default 3200 for a mode not
//   listed: `mov 3200,a1; clr d1; clr d3; exthu d0; setlb; ..; add TABLE,a0; movhu (a0),d1; ..; cmp count,d3; lcs`
//   (E143 0x511bf0bc, 14 entries; E146 0x511cdfdd, E147 0x511dfbe0 and E148 0x50e58b5f, 15, D)
// Each found once on the four bodies with ListMenu (X, a byte scan of each expanded image). Returns {custom_values,
// mode_alias}, each {table (run-time), count}; throws where either is not found once.
const CUSTOM_LOOP = [0xfc, 0xd0, ...N4, 0xf0, 0x60, null, 0xc9, 0x08, 0xf8, 0x00, 0x04, 0x62, 0xca, 0x08, null, null, null, null, null, 0xd4];
const ALIAS_LOOP = [0x25, 0x80, 0x0c, 0x04, 0x0c, 0x1c, 0xdb, 0x1d, 0x55, 0xf1, 0xe4, 0xfc, 0xd0, ...N4, 0xf0, 0x64, 0xa4, 0xc9, 0x09, 0xf8, 0x60, 0x02, 0xf1, 0xe1, 0xca, 0x08,
  0x4c, 0x8d, 0x1f, 0xaf, null, 0xd4];
export function menuTables(img) {
  const { base } = imageBase(img), loops = (pat, at) => findBytes(img, pat).map((o) => ({ o, table: u32(img, o + at), count: img[o + pat.length - 2] }));
  const inside = (a) => a >= base && a < base + img.length;
  const handlers = ({ table, count }) => count > 0 && inside(table) && inside(table + 8 * count - 1)
    && Array.from({ length: count }, (_, i) => u32(img, table - base + 8 * i + 4)).every(inside);
  const one = (found, what) => {
    if (found.length !== 1) throw new Error(`menuTables: ${found.length} look-ups of ${what} (${found.map((x) => h8(0x50000000 + x.o)).join(', ')}), want one`);
    return { table: found[0].table, count: found[0].count };
  };
  return { custom_values: one(loops(CUSTOM_LOOP, 2).filter(handlers), 'the custom-value handlers'), mode_alias: one(loops(ALIAS_LOOP, 13), 'the mode aliases') };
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
// each receive from the CHANGE queue (E143 0x501c6dc2, D). E143, E146 and E147 hold it, the 16 other bodies not (X,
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
export const displaySends = (img, qewr) => queueCalls(img, qewr).map((c) => c.ret);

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

// The background draw whose answer clears the display sync words (src/lab/camapp.mjs background_sync; D, E118's
// addresses, docs/hle-gaps/4.9.md 4.9.13). OlyHfwOpeBGrCtl::draw (0x506cc22c) asks the shooting component for the GUI's
// background by a request whose arguments its constructor (0x506ae69c: `mov 12968,d0; movhu d0,(4,a0); mov sp,a2; add
// 12,a2; mov 32,a1; add a0,a1`) copies to +32 on. The component paints it, and where the arguments' word +20 is 1
// (`mov (20,a0),d0; cmp 1,d0; bne`, 0x5081884f) it calls the display capability's app_disp_view (0x507794cb) with type
// 2, before it builds the reply with the same constructor (0x508188a9). app_disp_view asks for each panel's sync word
// (0x507795b5, 0x507797cd) and, where it is 1, queues an image update and, the display's wait state being 0, clears the
// word through displaySync's setter: `exthu d0; cmp 0,d0; bne; clr d0`, then `mov d0,d1` for the TFT's (0x50779794,
// 0x507797c5) and `mov d3,d1` with d3 = 1, elsewhere `mov 1,d1`, for the EVF's (0x50779924, 0x50779984). The view's
// call has two forms, the E118 family's and the later one, which also clears a word of the call's stack (E137
// 0x5096dc3b..0x5096dc50, request 593; the view 0x50867d9e, its clears 0x5086805f, 0x5086808c, 0x50868239, 0x50868297).
// One place on each of the 19 bodies, the word +20 on all: request 12968 on E118, E120, E122, E125, E129, E130, E132,
// E133 and E134, 593 on the ten others (X, the rule on the expanded images).
// Returns {request, args: where they start in it, sync_at: the word in the request, panels: the setter's d1 for the TFT
// and the EVF, words: the two words it stores to (`mov d0,(abs32)`, E118 0x506a6b1b and 0x506a6b13)}, or null where neither form is held; throws
// for two, a view that does not clear both panels' words by four calls, a setter of other than two words, or an answer
// that builds no request of the form.
const GROUND_ASK = [0xf8, 0x00, null, 0xa0, 0x01, 0xc9, null, 0x5c, null];
const GROUND_VIEW = [[...GROUND_ASK, 0x95, 0x00, 0xfa, 0x20, null, null, 0x04, 0x80, 0x02],
  [...GROUND_ASK, 0x00, 0xfa, 0x20, null, null, 0x42, 0x04, 0x95, 0x00, 0x80, 0x02, 0x04]];
const GROUND_NEW = [0x2c, null, null, 0xf8, 0x70, 0x04, 0x3e, 0x22, 0x0c, 0x95, 0x20, 0xf1, 0x71], GROUND_ARGS = 32;
const GROUND_IDLE = [0x1c, 0xa0, 0x00, 0xc9, null, 0x00], GROUND_CLEARS = [[0x81], [0x8d], [0x85, 0x01]];
const GROUND_SETTER_SPAN = 0x30, GROUND_REPLY_SPAN = 0x90, GROUND_VIEW_SPAN = 0x700, GROUND_NEW_HEAD = 0x18;
export function backgroundSync(img, syncSet) {
  const found = GROUND_VIEW.map((f) => [oneAt(img, f, 'backgroundSync', 'views of a drawn background'), f.length]).filter(([o]) => o !== null);
  if (!found.length) return null;
  if (found.length > 1) throw new Error(`backgroundSync: views of a drawn background in both forms (${found.map(([o]) => h8(0x50000000 + o)).join(', ')}), want one`);
  const [at, len] = found[0], view = callAt(img, at + len), sets = [];
  for (let p = view?.to ?? 0; view && p < view.to + GROUND_VIEW_SPAN; p++) if (callAt(img, p)?.to === syncSet - 0x50000000) sets.push(p);
  // which of GROUND_CLEARS is at a call after the wait state's test: the first call's the TFT's, the last's the EVF's
  const how = (p) => GROUND_CLEARS.findIndex((c) => bytesAt(img, p - c.length - GROUND_IDLE.length, [...GROUND_IDLE, ...c]));
  if (sets.length !== 4 || how(sets[0]) !== 0 || how(sets[3]) < 1) throw new Error(`backgroundSync: the view called at ${h8(0x50000000 + at + len)} calls the sync words' setter ${h8(syncSet)} at [${sets.map((p) => h8(0x50000000 + p)).join(', ')}], want the TFT's and the EVF's clear, two each`);
  const words = new Set(), set = syncSet - 0x50000000;
  for (let p = set; p < set + GROUND_SETTER_SPAN && img[p] !== 0xde; p += insnLength(img[p], img[p + 1])) if (bytesAt(img, p, [0xfc, 0x81])) words.add(u32(img, p + 2));
  if (words.size !== 2) throw new Error(`backgroundSync: the setter ${h8(syncSet)} stores to ${words.size} words, want two`);
  const ids = new Set();
  for (let p = at + len; p < at + GROUND_REPLY_SPAN; p++) {
    const c = callAt(img, p);
    for (let q = c?.to ?? 0; c && c.to >= 0 && q < c.to + GROUND_NEW_HEAD; q++) if (bytesAt(img, q, GROUND_NEW)) ids.add(img[q + 1] | img[q + 2] << 8);
  }
  if (ids.size !== 1) throw new Error(`backgroundSync: ${ids.size} requests built after the view's call at ${h8(0x50000000 + at + len)}, want one`);
  return { request: [...ids][0], args: GROUND_ARGS, sync_at: GROUND_ARGS + img[at + 2], panels: [0, 1], words: [...words].sort((a, b) => a - b) };
}

// The QR code of Device Connection's page, as the shooting component makes it for a background draw whose arguments'
// word +16 is 1 (S-QRPAGE, src/lab/qrpage.mjs; D, E148's addresses, docs/hle-gaps/4.10.md 4.10.17). The painter's block
// (0x50926cdc..0x50926ecb) clears and fills four strings, each `clr d0; mov SIZE,d1; call MEMSET`, then a getter with
// the string in a0: the password (17 bytes, on E137 to E142 9; 0x502db2e9), the SSID (34, 0x502db1e8), both with the
// set's number in d0, the Bluetooth name (9, 0x502e081c) and the passcode (24, 0x502e0714). It copies them into one
// structure, the SSID at 0 and the others at `mov AT,dn|an` (34, 51 for the passcode, 75 for the name; E137 to E142 43
// and 67), ends the passcode after 9 characters and the name after 6, and where the structure has a byte for it puts
// the encryption at +84: 2 where a property (`mov 3035,d0; call GET; cmp 1,d0`) is 1, else 4. TEXT (0x502e05b6; a0 the
// text, a1 the structure) writes the code's text, and the renderer (0x502ed920, the one function with the trace
// 0x00030060 at its start) draws it by five words, {1, VERSION, 0 or 1, LEVEL, the pixels of a module}. The renderer's
// library makes the modules first: `mov dn,a0; mov d0,(92,sp); call MODULES; mov d0,(n,sp); mov (88,sp),d0`
// (0x513fe42a), whose structure is {the first word, the version, the level, the third word, the text's length, the
// text, the modules on a side (written), a work area of 16 KiB, a byte a module, 0 white}. E145 draws the bitmap at 1 /
// 1.5 of its size (`mov 0x3ff80000,a1`, the divide 0x500d2f7f).
// Returns {password, ssid, name, passcode, sizes, at, encryption: {at, prop, get} or null, text, words, modules, scale},
// one on each of E137 to E148 (X); undefined on a body without the renderer or without such strings before its call
// (E118 to E133: X); throws where they are there and another form is not (E134, whose library is called another way: X.
// It has no transaction of the setup's, bluetoothEnds)
const QR_TRACE = [0x60, 0x00, 0x03, 0x00], QR_BLOCK = 0x280, QR_LIBRARY = 0x100, QR_PASSWORDS = [17, 9], QR_STRINGS = [34, 9, 24];
const QR_ENCRYPTION = [0xa0, 0x01, 0xc9, 0x06, 0x80, 0x02, 0xca, 0x04, 0x80, 0x04], QR_MODULES = [0xf1, null, 0x42, 0x5c];
export function pairingCode(img) {
  const rule = 'pairingCode', D = (o) => h8(0x50000000 + o), fail = (what) => { throw new Error(`${rule}: ${what}`); };
  const isCall = (o) => (img[o] === 0xdd || img[o] === 0xcd ? callAt(img, o) : null);
  const heads = [[0xfc, 0xcc], [0xfc, 0xdc]].flatMap((op) => findBytes(img, [...op, ...QR_TRACE])).sort((a, b) => a - b);
  if (!heads.length) return undefined;
  // the renderer: from its entry (a `ret` before it) to the first trace
  let render = heads[0];
  while (heads[0] - render < 0x10 && !isRet(img, render - 3)) render--;
  const calls = callsTo(img, render);
  if (!isRet(img, render - 3) || calls.length !== 1) fail(`the renderer before ${D(heads[0])} has ${calls.length} callers, want one`);
  const [call] = calls;
  // every instruction of the block from the first string's clear on
  const blocks = [];
  for (const n of QR_PASSWORDS) for (const q of findBytes(img.subarray(call - QR_BLOCK, call), [0x00, 0x85, n])) {
    const from = q + call - QR_BLOCK, memset = isCall(from + 3)?.to, code = [], clears = [];
    if (memset === undefined) continue;
    for (let p = from; p < call; p += insnLength(img[p], img[p + 1])) code.push(p);
    code.forEach((p, k) => { if (img[p] === 0x85 && isCall(code[k + 1])?.to === memset) clears.push({ k: k + 2, size: img[p + 1] }); });
    if (clears.length === 6 && QR_STRINGS.every((size, k) => clears[k + 1].size === size)) blocks.push({ code, clears });
  }
  if (!blocks.length) return undefined;
  if (blocks.length > 1) fail(`${blocks.length} blocks of strings before ${D(call)}, want one`);
  const [{ code, clears }] = blocks;
  const nextCall = (k) => { const p = code.slice(k).find((q) => isCall(q)); return p === undefined ? fail(`no call after ${D(code[k])}`) : 0x50000000 + callAt(img, p).to; };
  // the constants an 8-bit `mov` loads into a register (80, 85, 8a, 8f a dn, 90, 95, 9a, 9f an an)
  const bytes = (from, to) => code.slice(from, to).filter((p) => (img[p] & 0xe0) === 0x80 && (img[p] & 3) === (img[p] >> 2 & 3)).map((p) => ({ p, v: img[p + 1] }));
  const [pass, ssid, name, code24] = clears.map((c) => nextCall(c.k)), made = clears[4], text = clears[5];
  const at = bytes(made.k, text.k).map((x) => x.v).slice(0, 3), words = bytes(text.k, code.length).slice(-3);
  if (at[0] !== QR_STRINGS[0] || at[1] !== at[0] + clears[0].size || !(at[2] > at[1] && at[2] < made.size)) fail(`the structure's fields at ${at.join(', ')} of ${made.size} bytes`);
  const enc = findBytes(img.subarray(code[made.k], code[text.k]), QR_ENCRYPTION).map((o) => o + code[made.k]);
  let encryption = null;
  if (enc.length) {
    const len = [7, 5].find((n) => isCall(enc[0] - n)?.len === n && img[enc[0] - n - 3] === 0x2c);
    if (enc.length > 1 || !len) fail(`the encryption's property before ${D(enc[0])}`);
    encryption = { at: made.size - 1, prop: img[enc[0] - len - 2] | img[enc[0] - len - 1] << 8, get: 0x50000000 + callAt(img, enc[0] - len).to };
  }
  if (words.length !== 3) fail(`the renderer's words before ${D(call)}`);
  // the third word is 0 where a `clr d0` stands between the version and the level, else the first's 1
  const third = code.some((p) => p > words[0].p && p < words[1].p && img[p] === 0x00) ? 0 : 1;
  const library = [];
  for (let o = render; o < render + 0x400 && library.length === 0; o++) {
    const c = isCall(o);
    if (!c || c.to < 0 || c.to + QR_LIBRARY > img.length) continue;
    for (const q of findBytes(img.subarray(c.to, c.to + QR_LIBRARY), QR_MODULES)) {
      const m = isCall(c.to + q + 4), e = m && c.to + q + 4 + m.len;
      if (m && bytesAt(img, e, [0x42, null, 0x58, 0x58])) library.push(0x50000000 + m.to);
    }
  }
  if (library.length !== 1) fail(`${library.length} calls that make the modules under the renderer ${D(render)}`);
  const scale = findBytes(img.subarray(call, call + 0x60), [0xfc, 0xdd, 0x00, 0x00, 0xf8, 0x3f]).length ? 1.5 : 1;
  return { password: pass, ssid, name, passcode: code24, sizes: { password: clears[0].size, made: made.size, text: text.size }, at: { password: at[0], passcode: at[1], name: at[2] }, encryption,
    text: nextCall(text.k), words: [1, words[0].v, third, words[1].v, words[2].v], modules: library[0], scale };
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
// Every other name S-RELSEQ posts has E143's code on all 18 expanded images (X, a scan of each). Returns {NAME: code}
// for the names (CBS_E143's, or those asked for), or undefined where the build holds no such table; throws for two
// tables or a name the table lacks.
const CBS_TABLE_MIN = 200, CBS_PREFIX = [0x43, 0x42, 0x53, 0x5f];                          // "CBS_"
export function cbsIds(img, names = Object.keys(CBS_E143)) {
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
  for (const name of names) {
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

// The property store's module init (fact 'prop_store', src/lab/menu.mjs H-STOREINIT): the sixth call of the settings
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

// The custom modes' banks (docs/om1-settings-spec.md 2.2, docs/hle-gaps/4.7.md 4.7.65): object 0x85d4, for each bank two
// rows of a u32 per setting id. The bank read (id d0, bank d1, row a0; E143 0x503ee82b) refuses an id past the row's last,
// takes the object's data pointer from the mode store's word and reads element bank * 2 * ids + row * ids + id through
// a wrapper of the element read; the bank write has the same head on E147 (0x503f8761), but calls the element write with
// a saved-register mask. It does not check the bank, and the object is larger than its banks (X: 38700 words on E143,
// 9 x 4258 and 378 more), so the number of them is the store's reset's: its loop `clr d0; clr d2; extbu d0; call fill;
// inc d2; mov d2,d0; exthu d2; cmp N,d2; blt` copies the rows into the banks 0..N-1 (E143 0x503d9ce2, N 9, the fill
// 0x503ee7ef: `mov d0,d3; clr d2; extbu d3; mul 2 * ids,d3; mov 0x8b64,d0`). One read and one such loop on each of the 19
// bodies, N 9, 11 on E147 (X, a byte scan); E118 has a second loop, to 2 (0x5028e555), so N is the largest. Returns
// {read (disassembly notation), ids, banks}; throws on no read or two, or without a loop.
const BANK_KIND = 0x85d4, ROWS_KIND = 0x8b64;
const BANK_READ = [0xf1, 0xd2, 0x1c, 0xa0, 0x00, 0xc0, 0x28, 0xfa, 0xc8, null, null, 0xc1, 0x22, 0xfc, 0xa0, null, null, null, null,
  0x15, 0xfb, 0x01, null, null, 0x16, 0xfb, 0x02, null, null, 0xe9, 0xe1, 0x1d, 0xfc, 0xcc, BANK_KIND & 0xff, BANK_KIND >>> 8, 0, 0,
  0xcd, null, null, 0x00, 0x04, 0xca, 0x03, 0x00, 0xdf];
const BANK_LOOP = [0x00, 0x08, 0x14], BANK_LOOP_TAIL = [0x48, 0x88, 0x1e, 0xaa, null, 0xc0];
const BANK_FILL = [0x83, 0x08, 0x17, 0xfb, 0x03, null, null, 0xfc, 0xcc, ROWS_KIND & 0xff, ROWS_KIND >>> 8, 0, 0];
export function settingBanks(img) {
  const at = [], u16 = (o) => img[o] | img[o + 1] << 8;
  for (let o = img.indexOf(0xf1); o >= 0; o = img.indexOf(0xf1, o + 1)) {
    if (bytesAt(img, o, BANK_READ) && u16(o + 9) + 1 === u16(o + 27) && u16(o + 22) === 2 * u16(o + 27)) at.push(o);
  }
  if (at.length !== 1) throw new Error(`settingBanks: ${at.length} reads of the banks' object ${h8(BANK_KIND)}${at.length ? ` (${at.map((o) => h8(0x50000000 + o)).join(', ')})` : ''}, want one`);
  const ids = u16(at[0] + 27);
  let banks = 0;
  for (let o = img.indexOf(0xaa); o >= 0; o = img.indexOf(0xaa, o + 1)) {
    if (!bytesAt(img, o - 3, BANK_LOOP_TAIL)) continue;
    for (const len of [5, 7]) {
      const c = o - 3 - len, call = bytesAt(img, c - 3, BANK_LOOP) ? callAt(img, c) : null;
      if (call?.len === len && bytesAt(img, call.to, BANK_FILL) && u16(call.to + 5) === 2 * ids) banks = Math.max(banks, img[o + 1]);
    }
  }
  if (!banks) throw new Error(`settingBanks: no loop fills the banks of 2 x ${ids} ids, so their number is not read`);
  return { read: 0x50000000 + at[0], ids, banks };
}

// The settings text, the camera's settings as text for a PC or a phone (docs/hle-gaps/4.7.md 4.7.67): the code that
// writes and reads it, for the harness in the host's place (src/debug/settext.mjs H-SETTEXT). Found by the host module's
// request function (E143 0x51896c8a, E146 0x518a54c4, E147 0x518ada56, D), which fills a block for request 0 (a backup)
// or 1 (a restore): `mov BUFFER,d0; mov d0,(a2); mov SIZE,d0; mov d0,(4,a2)`, then for a backup the words KIND and MODE
// at +8 and +12, for a restore 0 and the word ORDER, then 0, ERRORS and its size. Its two callers each load the setting
// names first: `call names; mov a2,a0; clr d0 | mov 1,d0; call request` (E143 0x503f8d7c, 0x503f8f80).
//   backup (E143 0x503f8cef): (a0) the text's length; d0 0, or 1 with no text. It hands the camera's model, version and
//     serial and the request to the writer 0x503c51b6 by `mov d2,(4,sp); mov (d8,sp),a1; mov a3,a0; call` (0x503f8e99)
//   restore (E143 0x503f8f15): (a0) the error text's length; d0 0, 2 with lines not taken, 1 failed
//   kinds: what the word KIND may hold, the first words of the writer's 8-byte rows {kind, sections} from its first
//     `add T,a0` up to its second one's table (0x603571f4..0x6035721c; its loop runs to 10, past the five, D): 1, 2, 4
//     and 8 are C1..C4 (Recall's bank and the dial's), 0x100 the current settings, and on E147 0x200 and 0x400..0x4000
//   sections: the names a section's head may have, from the reader's rows {bit, name} (`mov T,d1; mov N,d0; call` with
//     "Current" first: E143 0x519c894a, nine at 0x603574d4; E147 eleven, with no DialMyset): another ends its reading
// X, a run on the 19 bodies: E143, E146, E147, E134, E139, E144 and E148 answer; E118, E122 and E125 have the request
// function but no names' load before its calls, and the other nine no such function. The lab has the NAND the names are
// in for those seven. Returns {names, backup, restore (disassembly notation), kind, mode, order (the words), buffer:
// [address, size], errors: [address, size], kinds, sections, titles (whether its reader takes a custom mode's title,
// TEXT_LINE below)}; throws where the form is not there.
const TEXT_REQUEST = [0xfc, 0xcc, ...N4, 0x62, 0xfc, 0xcc, ...N4, 0xf8, 0x12, 0x04, 0xfc, 0xa5, ...N4, 0x00, 0xf8, 0x16, 0x08, 0xfc, 0xa5, ...N4,
  0xf8, 0x16, 0x0c, 0xca, null, 0xfc, 0xcc, ...N4, 0x62, 0xfc, 0xcc, ...N4, 0xf8, 0x12, 0x04, 0x00, 0xf8, 0x12, 0x08, 0xfc, 0xa5, ...N4,
  0xf8, 0x16, 0x0c, 0xf8, 0x12, 0x10, 0xfc, 0xcc, ...N4, 0xf8, 0x12, 0x14, 0xfc, 0xcc, ...N4, 0xf8, 0x12, 0x18];
const TEXT_REQUEST_SPAN = 0x80, TEXT_ENTRY_SPAN = 0x100, TEXT_WRITER_SPAN = 0x80, TEXT_CALL_SPAN = 0x200;
const TEXT_WRITER_CALL = [0x4a, 0x04, 0x5d, null, 0x9c];
// The reader's tests of a line's first two bytes, `cmp '4',d0; bne ..; movbu (a3),d0; cmp ',',d0; bne ..` (E143
// 0x519c8763), the last of its line kinds on every body that has the text, and the same of '5', a custom mode's title,
// on the bodies whose modes have one (E147 0x519dc7f4, E148 0x515e9006; D), before it in the same function
const TEXT_LINE = (c) => [0xa0, c, 0xc9, null, 0xf0, 0x43, 0xa0, 0x2c, 0xc9, null], TEXT_READER_SPAN = 0x180;
export function settingsText(img) {
  const no = (why) => new Error(`settingsText: ${why}`), D = (o) => h8(0x50000000 + o);
  const at = oneAt(img, TEXT_REQUEST, 'settingsText', 'request functions of the settings text');
  if (at === null) throw no("no request function of the settings text in E143's form");
  const w = (o) => u32(img, at + o), buffer = [w(2), w(9)], errors = [w(71), w(80)];
  if (w(39) !== buffer[0] || w(46) !== buffer[1]) throw no(`the request function at ${D(at)} gives a backup and a restore two buffers`);
  // its callers: the names' loader before each, the request's number in d0
  const callers = callsWhere(img, (t) => t < at && t >= at - TEXT_REQUEST_SPAN).map((c) => c.at);
  const caller = (load, what) => {
    const found = callers.filter((p) => bytesAt(img, p - load.length, load)).map((p) => {
      const q = p - load.length, call = [5, 7].map((n) => ({ n, c: callAt(img, q - n) })).find(({ n, c }) => c?.len === n)?.c;
      return { p, names: call?.to, entry: entryOf(img, p, TEXT_ENTRY_SPAN) };
    });
    if (found.length !== 1 || found[0].names === undefined || found[0].entry === undefined) throw no(`${found.length} callers of the request function at ${D(at)} for ${what} with the names' load before them, want one`);
    return found[0];
  };
  const b = caller([0x98, 0x00], 'a backup'), r = caller([0x98, 0x80, 0x01], 'a restore');
  if (b.names !== r.names) throw no(`the backup ${D(b.entry)} and the restore ${D(r.entry)} load the names by two functions`);
  const call = oneAt(img, TEXT_WRITER_CALL, 'settingsText', `calls of the text's writer in ${D(b.entry)}`, b.p, b.p + TEXT_CALL_SPAN);
  const writer = call === null ? null : callAt(img, call + TEXT_WRITER_CALL.length)?.to ?? null;
  if (writer === null) throw no(`no call of the text's writer in ${D(b.entry)}`);
  const tables = [];
  for (let p = writer; p < writer + TEXT_WRITER_SPAN; p++) if (bytesAt(img, p, [0xfc, 0xd0, ...N4, 0x70])) tables.push(u32(img, p + 2));
  const { base } = imageBase(img), kinds = [];
  if (tables.length !== 2 || tables[1] <= tables[0] || (tables[1] - tables[0]) % 8) throw no(`the writer ${D(writer)} looks a kind and a mode up in the tables ${tables.map(h8).join(', ') || 'none'}, want two, one after the other`);
  for (let a = tables[0]; a < tables[1]; a += 8) kinds.push(u32(img, a - base));
  if (kinds.some((k, i) => k === 0 || kinds.indexOf(k) !== i)) throw no(`the kinds at ${h8(tables[0])} are ${kinds.map(h8).join(', ')}, want each its own bit (an image whose data section is not expanded?)`);
  const str = (a) => { let s = '', o = a - base; while (o >= 0 && img[o] >= 0x20 && img[o] < 0x7f && s.length < 24) s += String.fromCharCode(img[o++]); return s; };
  const lists = [];
  for (const p of findBytes(img, [0xfc, 0xcd, ...N4, 0x80, null])) {
    const t = u32(img, p + 2) - base, n = img[p + 7];
    if (t >= 0 && t + 8 * n <= img.length && u32(img, t) === 0x100 && str(u32(img, t + 4)) === 'Current') lists.push(Array.from({ length: n }, (_, i) => str(u32(img, t + 8 * i + 4))));
  }
  if (lists.length !== 1) throw no(`${lists.length} readers of a section's name, want one`);
  const logs = findBytes(img, TEXT_LINE(0x34)), titles = findBytes(img, TEXT_LINE(0x35));
  if (logs.length !== 1 || titles.length > 1 || (titles.length && !(titles[0] < logs[0] && titles[0] >= logs[0] - TEXT_READER_SPAN))) throw no(`the reader's tests of an error-log line at ${logs.map(D).join(', ') || 'no place'} and of a title at ${titles.map(D).join(', ') || 'none'}, want one, and at most one right before it`);
  return { names: 0x50000000 + b.names, backup: 0x50000000 + b.entry, restore: 0x50000000 + r.entry, kind: w(18), mode: w(28), order: w(59), buffer, errors, kinds, sections: lists[0], titles: titles.length === 1 };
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
export function timerReloadLessOne(img) {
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
export function kernelCpus(img) {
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
export function levelFunc(img, ret, post) {
  const o = ret - 0x50000000, v = loadAt(img, o - 13), c = callAt(img, o - 7), { base } = imageBase(img);
  if (img[o - 12] !== 0xdc || v === null || c === null || c.len !== 7 || c.to !== post - 0x50000000) throw new Error(`levelFunc: no 'mov imm32,a0; call ${h8(post)}' before ${h8(ret)}`);
  if (v < base || v >= base + img.length) throw new Error(`levelFunc: the function ${h8(v)} posted before ${h8(ret)} is not in the image`);
  return 0x50000000 + v - base;
}

export function initTask(img, kcb) {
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
export function displayLoop(img, kcb, qerd) {
  return taskRunningTo(img, kcb, queueCalls(img, qerd).map((c) => c.at), LOOP_SPAN, 'displayLoop', 'a receive on the DISPLAY queue');
}
// The DISPLAY task's receive (fact 'dispq.receive', src/lab/disptask.mjs K-DISPTASK): the call of OlyQeRd its loop
// (displayLoop) makes for each message, and its return. The one queueCalls receive that the entry runs to: E143's
// 0x501c308b, returning to 0x501c3092 (D); on E118, E122 and E120, where no map placed E143's, 0x502cf5b8, 0x502f512f
// and 0x502c2bcb (D); one on each of the 18 expanded images (X). The call's a0 is a stack packet {buffer, 16}, so
// where the message lies in the task's frame (sp + 36 on E148 to sp + 72 on E134) is read there at run time. Returns
// [call, return] (disassembly notation); throws unless exactly one.
export function displayReceive(img, entry, qerd) {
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
export function displayStart(img, entry, qerd) {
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
export function displayReplies(img, loop, qewr) {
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
export function uiInTask(img, kcb, flag) {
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
export function powerTask(img, kcb) {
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
export function portExpander(img, kcb) {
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
export function powerOff(img, save) {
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
export function sleepFill(img) {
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
export function powerCut(img, library) {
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
//   and ends with the GIO driver's configuration, handler registration and enable of pin 8, E147's sends the check
//   only, D)
// - a, c: the bytes the setters write, each `movbu d0,(abs); retf` (A 0x50043c63 -> 0xa32bfb58, C 0x50043c6c ->
//   0xa32bfb59), which the task's tick reads (4.7.6)
// Read the same on E146 and E147 (test/test_facts.mjs POWER_LATER_FOUND). Throws where a part is missing or found
// twice.
const START_MSG = [0x2c, 0x00, 0x01, 0xf8, 0x93, 0x04, 0x80, 0x20, 0xf8, 0x92, 0x06, 0x98];
const SOURCE_CHECK_MSG = [0x80, 0x10, 0xf8, 0x93, 0x04, 0x80, 0x02, 0xf8, 0x92, 0x06];
export function powerLater(img, init) {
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
