// The boot's section loader and what it leaves behind (src/fw/facts.mjs sectionLoader, headCopies; src/fw/sections.mjs
// bootLoads; src/machine.mjs's unloaded option; src/lab/menu.mjs S-SECLOADED; S-STALERAM, --loaded):
//   sectionsUnits    (firmware-free) on a synthetic block with E143's forms (a reset head with three copies, one end
//                    word it stores and never loads, load_section, its end switch with three cases, the table): the
//                    rule's fact, none without a loader and two refused, a case of another form refused; the flash-copy
//                    family's form (E142's), its switch also without clr d1 (E130, E133), E139's, E134's and E145's
//                    (E139's two expanded sections loaded up to the next one), and a block with both forms
//                    of loader or of head copies refused; that family's head (a copy in place, a .data piece copied
//                    out to RAM, the library in place) and its loaded ranges: the piece's own bytes in section 1's
//                    gap, an image grown past the block read to the block's end, a patch's bytes in the piece not
//                    called unloaded and those beside it called so; the E143 family's
//                    copies (add, sub a0 and imm16 lengths), an unknown length and a copy not in place refused; the
//                    reader's sections, head copies and gaps (a head copy splits a gap, the stored end closes one up
//                    to it) and the ranges not shown loaded (the head's past its copies below section 1, the piece up
//                    to the stored end) with their message, a raised end word read from the image in use (its gap gone, and with 0x1000 more a gap
//                    still), an end past the image, a changed count, a moved head copy and a row not in place
//                    refused; the machine with the gaps: the fill in both DRAM views, the flash view as it is, an
//                    instruction in a gap refused by the step and by the decode (UnloadedCode, the message's words),
//                    one ending in a gap refused, one outside run; an instruction in either range not shown loaded
//                    refused with its own words, one in the head's first copy below them run; and the control: no
//                    unloaded option, the gap's bytes run; loadedRanges' modes (off, auto without a patch, a mode it does not know)
//   sectionsSession  (E143's block; E147's in a child with OM_EMU_MODEL) the stock block's gaps hold only 0xFF and
//                    the reader's ranges as read; bin/debug.mjs with a patch the test writes: a call from section 6's
//                    tail to a routine past its end stops in loaded mode (the default with --patch) with the gap,
//                    the end and the end word named, exit 1; the controls: the same with --loaded off runs (d0 the
//                    routine's), with the end word raised runs (and the gap's rest reads 0xA5), the routine in the
//                    loaded tail runs; a routine in each range not shown loaded (E147: 0x60133000, where caduceus-om3's
//                    slider build put its code, and 0x603a3000 below the stored end) stops with its own words and is
//                    listed at the start as its own class, the control in the 0xFF tail of the head's first copy runs
//                    with a clean audit; on E143 also S-SECLOADED in a nav session: the copied mask 0x3ff, and 0 with the
//                    stand-in left out (lab.no_secloaded)
//   sectionsFlash    (the blocks unpacked of the 13 bodies of FLASH_FOUND) the rule's fact against
//                    src/fw/ports.mjs; the pinned head copies, .data pieces, section 1 and section count; every byte
//                    of a gap that is not 0xFF in one of the .data pieces; E139's, E144's and E148's expanded sections
//                    against the containers in the stored block; a patched byte before and at each loaded end
//   sectionsFlashSession (E142's or E139's block, OM_EMU_MODEL) stock firmware with --loaded on through S1, S2, playback and
//                    the menu, its menu frame the one --loaded off gives; a call from section 1's 0xFF tail to a
//                    routine past its end stops with the gap named, the default with --patch; the controls: with
//                    --loaded off it runs, and in the tail it runs; --sec-ready runs with it (test_secready.mjs)
//   node emu/test/test_sections.mjs               (the units and sectionsFlash)
//   node emu/test/test_sections.mjs --session     (the session alone; OM_EMU_MODEL=E147, E142 or E139 for those bodies)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { sectionLoader, headCopies, SECTIONS_E143 } from '../src/fw/facts.mjs';
import { unloadedRuns } from '../src/lab/patchaudit.mjs';
import { bootLoads, gapAt, gapMessage, unshownMessage, rangeMessage, POISON } from '../src/fw/sections.mjs';
import { ownRanges } from '../src/lab/strict.mjs';
import { u32 } from '../src/util/bytes.mjs';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A synthetic main block with E143's forms at made-up places (base: E143's run-time base, so the lab's IMAGE_BASE)
export const BASE = 0x60021020, SIZE = 0x40000;
const COPY = 0x300, LOAD = 0x400, SWITCH = 0x480, CASES = 0x4c0, JT = 0x520, TABLE = 0x600, MASK = 0xA3000010;
const W1 = 0x62960798, W2 = 0x6296079c, W3 = 0x629607a0;   // the head's end words: two loaded, one not
const SECS = [[0x10000, 0x14000], [0x20000, 0x22000], [0x30000, 0x38000]];     // [start, end) offsets
const HEAD = [[0x0fe0, 0x8000], [0x16000, 0x1000], [0x3a000, 0x1000]];         // [offset, length]
const CLOSED = 0x1c000;                                                          // W3's end: a range ends there
// The flash-copy family's head (flash: block byte 0's flash address there): HEAD's first copy and its third, the
// library's, in place, and its second out to RAM at OUT; section 1's gap then runs on to section 2
const FLASH = 0x406a0020, OUT = 0x61f98540;
export function synthFlashBlock() {
  const { b, ends } = synthBlock();
  let p = 0xa5;
  const put = (...x) => { b.set(x.flat(), p); p += x.flat().length; }, sites = [];
  b.fill(0xff, p, COPY);
  HEAD.forEach(([o, len], i) => {
    const end = BASE + o + len, dst = i === 1 ? OUT : BASE + o;
    put(0xfc, 0xcc, le(end), 0xfc, 0x81, le(W1 + 4 * i), 0xfc, 0xa4, le(W1 + 4 * i));                                   // mov END,d0; mov d0,(W); mov (W),d0
    put(0xfc, 0xdc, le(FLASH + o), 0xfc, 0xdd, le((dst + 0x40000000) >>> 0), 0xfc, 0xc0, le(-(BASE + o) >>> 0));       // mov FLASH,a0; mov DST,a1; add -START,d0
    sites.push(0x50000000 + p);
    put(0xcd, (COPY - p) & 0xff, (COPY - p) >> 8 & 0xff, 0x00, 0x00);
  });
  put(0xdf, 0x00, 0x00);
  b.set([0x42, 0x04, 0x83, 0x2b, 0xff], LOAD); b.set([0xf1, 0xe3, 0xfc, 0xd3], LOAD + 16);
  SECS.forEach(([s], n) => b.set(le(FLASH + s), TABLE + 12 * n + 4));
  return { b, sites, ends };
}
// synthFlashBlock with the loader in one of the three later forms (LOAD_FORMS: E139's, whose sections 1 and 2 are
// expanded, their rows' flag 1; E134's; E145's), the calls it makes but END's to COPY; dest: the rows hold their
// destination at +8, which E134's and E145's loaders read
const LOAD_FORMS = {
  E139: (call) => [0x42, 0x04, 0x83, 0x2b, 0xff, 0xa0, 1, 0xc8, 0x06, 0xa0, 2, 0xc9, 0x2f, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3, le(BASE + TABLE),
    0x73, 0xdd, le(0), 0x80, 0x04, 0xf1, 0xe2, 0xf8, 0x03, 0x04, 0xdd, le(0), 0x80, 0x04, 0xf1, 0xe1, 0x98, 0xdd, le(0), 0xf0, 0x24, 0xca, 0x3a,
    call(58), 0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3, le(BASE + TABLE), 0x73, 0x17, 0x80, 0x01, 0xf2, 0x9c, 0xfc, 0xa5, le(MASK), 0xf2, 0x14, 0xfc, 0x81, le(MASK)],
  E134: (call) => [0x42, 0x04, 0x82, 0x2a, 0xff, 0x88, 0x14, 0x8f, 0x01, 0xf2, 0x93, 0x4e, 0x08, 0xfc, 0xa4, le(MASK + 4), 0xf2, 0x0c, 0xc8, 0x05, 0xdf, 0xf0, 0x1c, 0x58, 0x04,
    call(28), 0x83, 0x16, 0xf9, 0x16, 0x0c, 0xf1, 0xeb, 0xfc, 0xd3, le(BASE + TABLE), 0xf8, 0x03, 0x08, 0xfc, 0xa4, le(MASK), 0x59, 0x08, 0xf2, 0x14, 0xfc, 0x81, le(MASK)],
  E145: (call) => [0x42, 0x04, 0x83, 0x2b, 0xff, 0x2c, 0x8d, 0x00, 0xdd, le(0), 0x80, 0x14, 0x58, 0x04,
    call(17), 0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe3, 0xfc, 0xd3, le(BASE + TABLE), 0xf8, 0x03, 0x08, 0x17, 0x80, 0x01, 0xf2, 0x9c, 0xfc, 0xa5, le(MASK), 0xf2, 0x14, 0xfc, 0x81, le(MASK)],
};
function synthLoaderBlock(form) {
  const { b, sites, ends } = synthFlashBlock();
  b.fill(0xcb, LOAD, SWITCH);
  b.set(LOAD_FORMS[form]((at) => [0xcd, (SWITCH - LOAD - at) & 0xff, (SWITCH - LOAD - at) >> 8, 0, 0]).flat(), LOAD);
  SECS.forEach(([s], n) => b.set(le(form === 'E139' ? (n < 2 ? 1 : 0) : BASE + s), TABLE + 12 * n + 8));
  return { b, sites, ends };
}
export function synthBlock() {
  const b = new Uint8Array(SIZE).fill(0xff);
  let p = 0;
  const put = (...x) => { b.set(x.flat(), p); p += x.flat().length; };
  p = 0x82; put(0xfc, 0xdc, le(BASE + 0xa5), 0xf0, 0xf4);                       // the reset jump (imageBase)
  p = 0xa5;
  const rt = (o) => BASE + o, unc = (o) => (BASE + o + 0x40000000) >>> 0, fl = (o) => 0x50000020 + o;
  put(0xfc, 0xcc, le(rt(HEAD[0][0] + HEAD[0][1])), 0xfc, 0x81, le(W1));        // mov END1,d0; mov d0,(W1)
  put(0xfc, 0xcc, le(unc(HEAD[1][0] + HEAD[1][1])), 0xfc, 0x81, le(W2));       // (the uncached view, for sub a0)
  put(0xfc, 0xcc, le(rt(CLOSED)), 0xfc, 0x81, le(W3));                          // stored, never loaded
  const call = (to) => { const at = p; put(0xcd, (to - at) & 0xff, (to - at) >> 8 & 0xff, 0x00, 0x00); return at; };
  const sites = [];
  put(0xfc, 0xa4, le(W1), 0xfc, 0xdc, le(unc(HEAD[0][0])), 0xfc, 0xdd, le(fl(HEAD[0][0])), 0xfc, 0xc0, le(-rt(HEAD[0][0]) >>> 0), 0xfc, 0xcd, le(0x10200));
  sites.push(call(COPY));
  put(0xfc, 0xa4, le(W2), 0xfc, 0xdc, le(unc(HEAD[1][0])), 0xfc, 0xdd, le(fl(HEAD[1][0])), 0xf1, 0x10, 0xfc, 0xcd, le(0x10200));
  sites.push(call(COPY));
  put(0xfc, 0xdc, le(unc(HEAD[2][0])), 0xfc, 0xdd, le(fl(HEAD[2][0])), 0x2c, HEAD[2][1] & 0xff, HEAD[2][1] >> 8, 0xfc, 0xcd, le(0x10200));
  sites.push(call(COPY));
  put(0xdf, 0x00, 0x00);                                                          // ret
  p = COPY; put(0xdf, 0x00, 0x00);
  p = LOAD; put(0xf1, 0xe3, 0x8f, 0xff, 0xe3); call(SWITCH); put(0x82, 0x8c, 0x14, 0xf9, 0x14, 0x0c, 0xf1, 0xe2, 0xfc, 0xd2, le(rt(TABLE)));
  put(0x72, 0xcb, 0xcb, 0x17, 0x80, 0x01, 0xf2, 0x9c, 0xfc, 0xa5, le(MASK), 0xf2, 0x14, 0xfc, 0x81, le(MASK), 0xdf, 0xf0, 0x14);
  p = SWITCH; put(0x04, 0xa0, 0x01, 0xc0, 0x20, 0xa0, SECS.length, 0xc1, 0x1c, 0x28, 0xff, 0x54, 0xfc, 0xdc, le(rt(JT)), 0xf3, 0x80, 0xf0, 0xf4);
  // the cases in another order than the sections', as the builds' are
  const order = [2, 0, 1];
  order.forEach((n, k) => { p = CASES + 8 * k; put(0xfc, 0xcc, le(rt(SECS[n][1])), 0xca, 0x00); p = JT + 4 * n; put(le(rt(CASES + 8 * k))); });
  SECS.forEach(([s], n) => { p = TABLE + 12 * n; put(le(rt(s)), le(fl(s)), le(0)); });
  const ends = SECS.map((_, n) => rt(CASES + 8 * order.indexOf(n) + 2));
  return { b, sites: sites.map((o) => 0x50000000 + o), ends };
}

export function sectionsUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { b, sites, ends } = synthBlock();
  const f = sectionLoader(b);
  const want = { loader: 0x50000000 + LOAD, switch: 0x50000000 + SWITCH, table: BASE + TABLE, copied: MASK, ends, head: sites };
  ok(same(f, want), `sectionLoader: ${JSON.stringify(f)}, want ${JSON.stringify(want)}`);
  // none without a loader; two refused; a case of another form refused
  const none = b.slice(); none.fill(0xff, LOAD, LOAD + 0x80);
  ok(sectionLoader(none) === null, 'sectionLoader: a block without load_section reads none');
  const two = b.slice(); two.copyWithin(0x800, LOAD, LOAD + 0x80);
  ok(throws(() => sectionLoader(two), /2 section loads/), 'sectionLoader: two loaders refused');
  const badCase = b.slice(); badCase[CASES + 8 + 1] = 0xcd;
  ok(throws(() => sectionLoader(badCase), /case \d at .* is not 'mov imm32,d0'/), "sectionLoader: a case that is not 'mov imm32,d0' refused");
  // the flash-copy family's form (E142's register allocation: the argument kept at (4,sp), the row in a3) with its
  // head: the same fact, head its two copies into the block; its switch also without the leading clr d1 (E130, E133);
  // a block holding both forms of loader refused, and one with both forms of head copy
  const { b: fc, sites: fsites } = synthFlashBlock();
  const ffc = sectionLoader(fc);
  ok(same(ffc, { ...want, head: [fsites[0], fsites[2]] }), `sectionLoader, the flash-copy form: ${JSON.stringify(ffc)}`);
  const fl = bootLoads(fc, BASE, ffc), wantFl = [[0x14000, 0x20000, 1], [0x22000, 0x30000, 2], [0x38000, 0x3a000, 3], [0x3b000, SIZE, 3]];
  const gapsOf = (l) => l.gaps.map((g) => [g.lo - BASE, g.hi - BASE, g.n]);
  ok(same(gapsOf(fl), wantFl) && same(fl.out, [{ at: fsites[1], lo: BASE + 0x16000, hi: BASE + 0x17000, dst: OUT }]) && same(fl.unshown.map((u) => [u.lo - BASE, u.hi - BASE, u.kind]), [[0x8fe0, 0x10000, 'head']]),
    `bootLoads, the flash-copy form: gaps ${JSON.stringify(gapsOf(fl))} out ${JSON.stringify(fl.out)} unshown ${JSON.stringify(fl.unshown.map((u) => [h8(u.lo), h8(u.hi)]))}`);
  const grown = new Uint8Array(SIZE + 0x2000).fill(0xee); grown.set(fc);
  ok(same(gapsOf(bootLoads(grown, BASE, ffc, BASE + SIZE)), wantFl) && gapsOf(bootLoads(grown, BASE, ffc))[3][1] === SIZE + 0x2000,
    "bootLoads: an image grown past the block read to the block's end given; the control, without it, to the image's");
  const runs = unloadedRuns([[0x15000, 4], [0x15ffe, 4], [0x16010, 8], [0x16ffc, 8]], fl, BASE).map((x) => [x.at, x.len]);
  ok(same(runs, [[h8(BASE + 0x15000), 4], [h8(BASE + 0x15ffe), 2], [h8(BASE + 0x17000), 4]]), `unloadedRuns: a patch's bytes in a .data piece are loaded, those beside it not: ${JSON.stringify(runs)}`);
  const mixed = b.slice(); mixed.set(fc.subarray(0xa5, fsites[0] - 0x50000000 + 5), 0xa5);   // the first copy in the other form, the rest E143's
  mixed.fill(0xcb, fsites[0] - 0x50000000 + 5, sites[1] - 0x50000000 - 26);
  ok(throws(() => headCopies(mixed), /copies of both forms/), 'headCopies: copies of both forms refused');
  const bare = fc.slice(); bare.copyWithin(SWITCH, SWITCH + 1, SWITCH + 22);     // the call still lands on SWITCH
  ok(same(sectionLoader(bare)?.ends, ends), `sectionLoader: the switch without clr d1 read (${JSON.stringify(sectionLoader(bare)?.ends)})`);
  const both = b.slice(); both.set(fc.subarray(LOAD, LOAD + 0x80), 0x900);
  ok(throws(() => sectionLoader(both), /section loads of 2 forms/), 'sectionLoader: loaders of two forms refused');
  // the three later forms: the same fact, with E139's two expanded sections in packed; what they load: an expanded
  // section up to the next one's start, whatever its end word holds; a flag or a destination at +8 that does not fit
  // refused, and two tables in E139's branches; without packed (the control) those sections end at their end words
  for (const form of Object.keys(LOAD_FORMS)) {
    const { b: x, sites: xs } = synthLoaderBlock(form), fx = sectionLoader(x), packed = form === 'E139';
    ok(same(fx, { ...want, head: [xs[0], xs[2]], ...(packed ? { packed: [1, 2] } : {}) }), `sectionLoader, ${form}'s form: ${JSON.stringify(fx)}`);
    const X = bootLoads(x, BASE, fx);
    ok(same(gapsOf(X), packed ? wantFl.slice(2) : wantFl) && same(X.sections.map((s) => s.word), packed ? [null, null, ends[2]] : ends), `bootLoads, ${form}'s form: gaps ${JSON.stringify(gapsOf(X))} ${JSON.stringify(X.sections)}`);
    const flag = x.slice(); flag.set(le(packed ? 0 : BASE + 0x123), TABLE + 8);
    ok(throws(() => bootLoads(flag, BASE, fx), /section 1 .* at \+8/), `bootLoads, ${form}'s form: a third word that does not fit refused`);
    if (!packed) continue;
    const { packed: _, ...bare } = fx, y = x.slice(); y.set(le(0), TABLE + 8); y.set(le(0), TABLE + 20);
    ok(same(gapsOf(bootLoads(y, BASE, bare)), wantFl), `bootLoads without packed: ${JSON.stringify(gapsOf(bootLoads(y, BASE, bare)))}`);
    ok(same(ownRanges(X, x, BASE), []) && same(ownRanges({ sections: X.sections.map((s, i) => ({ ...s, word: ends[i], packed: false })) }, x, BASE).map((r) => r.n), [1, 2]),
      'ownRanges: an expanded section is no range a patch made the boot load; the control, read by its end word, is one');
    const other = x.slice(); other.set(le(BASE + TABLE + 12), LOAD + 22);
    ok(throws(() => sectionLoader(other), /the expanding branch/), "sectionLoader: two tables in E139's form refused");
  }
  // the head's copies: the three length forms, the end stored and not loaded
  const hc = headCopies(b);
  ok(same(hc.copies.map((c) => [c.dst - BASE, c.len]), HEAD) && same(hc.ends.map((e) => [e.word, e.end]), [[W3, BASE + CLOSED]]),
    `headCopies: ${JSON.stringify(hc)}`);
  const unknown = b.slice(); unknown.set(le(0x629607b0), sites[0] - 0x50000000 - 28);   // mov (W),d0 of a word never stored
  ok(throws(() => headCopies(unknown), /length unknown/), 'headCopies: a copy of unknown length refused');
  const moved = b.slice(); moved.set(le(BASE + HEAD[1][0] + 0x40000000 + 0x100), sites[1] - 0x50000000 - 18);   // its a0
  ok(throws(() => headCopies(moved), /not in place/), 'headCopies: a copy not in place refused');

  // the reader: sections, head copies, gaps
  const L = bootLoads(b, BASE, f);
  ok(L.count === 3 && L.copied === MASK && same(L.sections.map((s) => [s.n, s.start - BASE, s.end - BASE, s.word]), SECS.map(([s, e], i) => [i + 1, s, e, ends[i]])),
    `bootLoads' sections: ${JSON.stringify(L.sections)}`);
  const wantGaps = [[0x14000, 0x16000, 1], [CLOSED, 0x20000, 1], [0x22000, 0x30000, 2], [0x38000, 0x3a000, 3], [0x3b000, SIZE, 3]];
  ok(same(L.gaps.map((g) => [g.lo - BASE, g.hi - BASE, g.n]), wantGaps) && L.gaps.every((g) => g.end === BASE + SECS[g.n - 1][1] && g.word === ends[g.n - 1]),
    `bootLoads' gaps: ${JSON.stringify(L.gaps.map((g) => [h8(g.lo), h8(g.hi), g.n]))}`);
  // what no copy is shown to load: the head's range past its copies below section 1 (from the first copy's start; the
  // head below it loaded), and the piece of section 1's gap up to the stored end W3
  ok(same(L.unshown.map((u) => [u.lo - BASE, u.hi - BASE, u.kind, u.copy?.at]), [[HEAD[0][0] + HEAD[0][1], SECS[0][0], 'head', sites[0]], [HEAD[1][0] + HEAD[1][1], CLOSED, 'stored', sites[1]]]) &&
    L.unshown[1].n === 1 && L.unshown[1].stored === BASE + CLOSED && L.unshown[1].word === W3 && L.unshown[0].next === BASE + SECS[0][0],
  `bootLoads' unshown: ${JSON.stringify(L.unshown.map((u) => [h8(u.lo), h8(u.hi), u.kind, u.copy && h8(u.copy.at)]))}`);
  const um = unshownMessage(L.unshown[0], BASE + 0x9000), us = unshownMessage(L.unshown[1], BASE + 0x18000);
  ok(um.startsWith(`pc ${h8(BASE + 0x9000)} runs code the boot is not shown to load (?): ${h8(BASE + 0x8fe0)}..${h8(BASE + 0x10000)} lies between the end of the reset head's copy at ${h8(sites[0])}`) &&
    um.includes(`section 1's start ${h8(BASE + 0x10000)}`) && um.includes('the extent of the boot stage before the main block\'s') && um.includes(`below ${h8(BASE + HEAD[0][0])}`) &&
    us.includes(`the end ${h8(BASE + CLOSED)} that the reset head stores to ${h8(W3)}`) && us.includes('never loads') && rangeMessage(L.unshown[1], BASE + 0x18000, BASE, f) === us &&
    rangeMessage(L.gaps[0], BASE + 0x14000, BASE, f) === gapMessage(L.gaps[0], BASE + 0x14000, BASE, f), `unshownMessage: ${um} / ${us}`);
  ok(gapAt(L.gaps, BASE + 0x25000)?.n === 2 && gapAt(L.gaps, BASE + 0x25000 + 0x40000000)?.n === 2 && gapAt(L.gaps, BASE + 0x21fff) === null && gapAt(L.gaps, BASE + 0x16800) === null,
    'gapAt: a gap in both views, none in a section or a head copy');
  // a raised end word (as caduceus-om3 raises section 6's), read from the image in use
  const raised = b.slice(); raised.set(le(BASE + 0x30000), ends[1] - BASE);
  const R = bootLoads(raised, BASE, f);
  ok(R.sections[1].end === BASE + 0x30000 && !R.gaps.some((g) => g.n === 2), `a raised end word: section 2 ends ${h8(R.sections[1].end)}, gaps ${JSON.stringify(R.gaps.map((g) => g.n))}`);
  const part = b.slice(); part.set(le(BASE + 0x23000), ends[1] - BASE);
  ok(bootLoads(part, BASE, f).gaps.find((g) => g.n === 2)?.lo === BASE + 0x23000, 'an end raised by 0x1000: the gap starts there');
  const past = b.slice(); past.set(le(BASE + SIZE + 4), ends[2] - BASE);
  ok(throws(() => bootLoads(past, BASE, f), /section 3's end word .* outside/), 'an end past the image refused');
  const count = b.slice(); count[SWITCH + 6] = 2;
  ok(throws(() => bootLoads(count, BASE, f), /gives the end words .*, the build's are/), "a changed count refused (the switch's end words against the fact's)");
  ok(throws(() => bootLoads(b, BASE, { ...f, head: sites.slice(1) }), /the reset head copies at/), "head copies at other sites than the fact's refused");
  const row = b.slice(); row.set(le(0x50000020 + 0x20100), TABLE + 12 + 4);
  ok(throws(() => bootLoads(row, BASE, f), /section 2 .* not in place/), 'a table row not in place refused');
  const msg = gapMessage(L.gaps[2], BASE + 0x25000, BASE, f);
  ok(msg.includes(`section 2's loaded end ${h8(BASE + 0x22000)}`) && msg.includes(`end word at ${h8(ends[1])}`) && msg.includes(`end switch ${h8(0x50000000 + SWITCH)}`) &&
    msg.includes(`load_section ${h8(0x50000000 + LOAD)}`), `gapMessage: ${msg}`);
  return machineUnits(b, L, f, { get checks() { return checks; }, bad, ok });
}

// The machine with the gaps (createMachine's unloaded option) and its control, on the synthetic block; loadedRanges
async function machineUnits(b, L, f, r) {
  const { createMachine, UnloadedCode } = await import('../src/machine.mjs');
  const { loadedRanges } = await import('../src/lab/sim.mjs');
  const { ok } = r;
  const rom = b.slice();
  const g2 = L.gaps.find((g) => g.n === 2), s1end = L.sections[0].end;
  rom.set([0xcb, 0xcb], g2.lo - BASE);                    // nops in the gap: the file's bytes, not the camera's
  rom.set([0xcb, 0xcb], s1end - BASE - 2);                 // nops up to section 1's end, then its gap's poison
  rom.set([0xfc, 0xcc, 0, 0, 0, 0], s1end - BASE - 0x10);  // an instruction ending at s1end - 0xa
  rom.set([0xfc, 0xcc, 0, 0, 0, 0], s1end - BASE - 3);     // one that runs into the gap (6 bytes from end - 3)
  const message = (g, pc) => gapMessage(g, pc, BASE, f);
  const run = (unloaded, pc, how) => {
    const m = createMachine({ rom, insnLimit: 0, unloaded });
    const regs = m.getRegs(); regs[9] = pc; m.setRegs(regs);
    try { if (how === 'step') m.step(); else { m.setBreakpoints([pc + 2]); m.cont({ budget: 4 }); } return { m, err: null, pc: m.getRegs()[9] >>> 0 }; } catch (e) { return { m, err: e }; }
  };
  const un = { gaps: L.gaps, fill: 0xA5, message };
  const a = run(un, g2.lo, 'step');
  ok(a.err instanceof UnloadedCode && a.err.pc === g2.lo && a.err.gap === g2 && /pc 0x[0-9a-f]+ runs code the boot does not load: .* past section 2's loaded end/.test(a.err.message),
    `a step in a gap: ${a.err?.name}: ${a.err?.message?.slice(0, 160)}`);
  const fill = a.m.dbgRead(g2.lo, 4), unc = a.m.dbgRead((g2.lo + 0x40000000) >>> 0, 4), flash = a.m.dbgRead(0x50000000 + (g2.lo - BASE), 4);
  ok(fill.every((x) => x === POISON) && unc.every((x) => x === POISON) && flash[0] === 0xcb, `the gap's DRAM ${[...fill]} (uncached ${[...unc]}), the flash view ${[...flash]}`);
  const kept = a.m.dbgRead(L.sections[1].start, 4);
  ok(same([...kept], [...rom.subarray(L.sections[1].start - BASE, L.sections[1].start - BASE + 4)]), 'a section\'s DRAM holds the image\'s bytes');
  const d = run(un, (g2.lo + 0x40000000) >>> 0, 'cont');
  ok(d.err instanceof UnloadedCode, `a continue into a gap through the uncached view (the decode): ${d.err?.name ?? 'ran'}`);
  const cross = run(un, s1end - 3, 'step');
  ok(cross.err instanceof UnloadedCode && cross.err.gap.n === 1, `an instruction that runs into a gap: ${cross.err?.name ?? 'ran'}`);
  const fine = run(un, s1end - 0x10, 'step');
  ok(fine.err === null && fine.pc === s1end - 0x10 + 6, `an instruction in a section runs: ${fine.err?.message ?? h8(fine.pc)}`);
  // the control: without the option the gap's bytes are the file's and run
  // with the ranges not shown loaded (src/lab/sim.mjs passes both lists): refused with their own words; the control, an
  // instruction in the head copy's tail below them, runs
  const NOT = [BASE + 0x9000, BASE + 0x18000], IN = BASE + 0x8f00;
  for (const a of [...NOT, IN]) rom.set([0xcb, 0xcb], a - BASE);
  const both = { gaps: [...L.gaps, ...L.unshown], fill: 0xA5, message: (g, pc) => rangeMessage(g, pc, BASE, f) };
  for (const [a, kind] of [[NOT[0], 'head'], [NOT[1], 'stored']]) {
    const x = run(both, a, 'step');
    ok(x.err instanceof UnloadedCode && x.err.gap.kind === kind && x.err.message.startsWith(`pc ${h8(a)} runs code the boot is not shown to load (?)`) && x.m.dbgRead(a, 1)[0] === POISON,
      `an instruction not shown loaded (${kind}): ${x.err?.name ?? 'ran'}: ${x.err?.message?.slice(0, 120)}`);
  }
  const inHead = run(both, IN, 'step');
  ok(inHead.err === null && inHead.pc === IN + 1, `the control, an instruction inside the head's first copy: ${inHead.err?.message ?? h8(inHead.pc)}`);
  const c = run(null, g2.lo, 'step');
  ok(c.err === null && c.pc === g2.lo + 1 && c.m.dbgRead(g2.lo, 1)[0] === 0xcb, `no unloaded option: the gap's nop runs (${c.err?.message ?? h8(c.pc)})`);
  const c2 = run(null, (g2.lo + 0x40000000) >>> 0, 'cont');
  ok(c2.err === null, `no unloaded option: a continue there runs (${c2.err?.message ?? 'ok'})`);
  // loadedRanges' modes (the lab's E143 fact is not this block's: modes that read nothing only)
  ok(loadedRanges({ rom, loaded: 'off', patch: {} }) === null && loadedRanges({ rom }) === null && loadedRanges({ rom, loaded: 'auto' }) === null,
    'loadedRanges: off, and auto without a patch, read nothing');
  ok(throws(() => loadedRanges({ rom, loaded: 'yes' }), /loaded yes: on, off or auto/), 'loadedRanges: an unknown mode refused');
  return { checks: r.checks, bad: r.bad };
}

// bin/debug.mjs with a patch the test writes, on the model the process runs (OM_EMU_MODEL): a call at SITE (section 6's
// tail, 0xFF in the stock block) to a routine `mov 0x12345678,d0; ret` at ROUTINE
const SIX = { E143: { site: 0x60F28F00, tail: 0x60F28F40 }, E147: { site: 0x60F49700, tail: 0x60F49740 } };
function patchFile(main, base, file, site, routine, endWord = null, newEnd = 0) {
  const p = (at, bytes, label) => ({ block: 0, offset: at - base, old: Buffer.from(main.subarray(at - base, at - base + bytes.length)).toString('base64'), new: Buffer.from(bytes).toString('base64'), label });
  const list = [p(site, [0xdd, ...le((routine - site) >>> 0), 0x00, 0x00], 'call'), p(routine, [0xfc, 0xcc, ...le(0x12345678), 0xdf, 0x00, 0x00], 'routine')];
  if (endWord !== null) list.push(p(endWord, le(newEnd), 'end word'));
  fs.writeFileSync(file, JSON.stringify(list));
}

export async function sectionsSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { sectionsFact } = await import('../src/lab/sim.mjs');
  const { loadImage, loadBlock } = await import('../checks/lib/env.mjs');
  const main = loadImage(), base = MODEL_INFO.image_base, f = sectionsFact();
  // the stock block: its gaps hold only the file's 0xFF padding (what the loaders leave out is padding)
  const L = bootLoads(main, base, f);
  const nonFF = L.gaps.reduce((n, g) => n + main.subarray(g.lo - base, g.hi - base).reduce((k, x) => k + (x !== 0xff), 0), 0);
  ok(L.count === 10 && L.gaps.length && nonFF === 0, `${MODEL}: ${L.count} sections, ${L.gaps.length} gaps, ${nonFF} bytes in them not 0xFF`);
  if (MODEL === 'E143') ok(same(f, SECTIONS_E143), 'E143: the fact is SECTIONS_E143');
  const six = L.sections[5], gap6 = L.gaps.find((g) => g.n === 6), at = SIX[MODEL];
  ok(gap6 && gap6.lo === six.end && at && main.subarray(at.site - base, six.end - base).every((x) => x === 0xff), `${MODEL}: section 6 ends ${h8(six.end)}, its tail from ${h8(at?.site)} 0xFF`);
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-sections-' + process.pid);
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const routine = six.end + 0x10, stop = at.site + 7;
    const gapFile = path.join(tmp, 'gap.json'), raisedFile = path.join(tmp, 'raised.json'), tailFile = path.join(tmp, 'tail.json');
    patchFile(main, base, gapFile, at.site, routine);
    patchFile(main, base, raisedFile, at.site, routine, six.word, six.end + 0x1000);
    patchFile(main, base, tailFile, at.site, at.tail);
    const dbg = (file, ...extra) => spawnSync(process.execPath, [path.join(EMU, 'bin/debug.mjs'), '--entry', h8(at.site), '--stop', h8(stop), '--patch', file, ...extra], { encoding: 'utf8', env: process.env });
    const d0 = (r) => { try { return JSON.parse(r.stdout).registers.d0; } catch { return null; } };
    const g = dbg(gapFile);
    ok(g.status === 1 && g.stderr.includes(`FirmwareError: pc ${h8(routine)} runs code the boot does not load: ${h8(gap6.lo)}..${h8(gap6.hi)} lies past section 6's loaded end ${h8(six.end)}, which the end word at ${h8(six.word)} holds`),
      `${MODEL}: a routine past section 6's end in loaded mode: rc ${g.status} ${g.stderr.split('\n').find((l) => /Error/.test(l))?.slice(0, 300)}`);
    const off = dbg(gapFile, '--loaded', 'off');
    ok(off.status === 0 && d0(off) === '0x12345678', `${MODEL}: --loaded off runs it: rc ${off.status} d0 ${d0(off)} ${off.stderr.slice(-200)}`);
    const raised = dbg(raisedFile, '--read', `${h8(six.end + 0x1000)}:4`);
    let mem = null;
    try { mem = JSON.parse(raised.stdout).memory; } catch { /* reported below */ }
    ok(raised.status === 0 && d0(raised) === '0x12345678' && mem?.[h8(six.end + 0x1000)] === 'a5a5a5a5', `${MODEL}: with the end word raised it runs, the gap's rest 0xA5: rc ${raised.status} d0 ${d0(raised)} ${JSON.stringify(mem)} ${raised.stderr.slice(-200)}`);
    const tail = dbg(tailFile, '--loaded', 'on');
    ok(tail.status === 0 && d0(tail) === '0x12345678', `${MODEL}: in section 6's loaded tail it runs: rc ${tail.status} d0 ${d0(tail)} ${tail.stderr.slice(-200)}`);
    // the ranges no copy is shown to load: a routine in the head's tail below section 1 (on E147 where caduceus-om3's
    // slider build put its code, their report) and one below the end the head stores and never loads, each refused
    // and listed at the start as its own class; the control, a routine in the 0xFF tail of the head's first copy
    // (copied), runs with a clean audit
    const [uh, us] = ['head', 'stored'].map((k) => L.unshown.find((u) => u.kind === k));
    const NOT = [[uh, uh.hi - 0x1000], [us, us.hi - 0x804]], IN = L.head[0].end - 0x100;
    ok(uh && us && [...NOT.map(([, a]) => a), IN].every((a) => main.subarray(a - base, a - base + 9).every((x) => x === 0xff)),
      `${MODEL}: the unshown ranges ${JSON.stringify(L.unshown.map((u) => [u.kind, h8(u.lo), h8(u.hi)]))}, their routines' bytes and the control's 0xFF`);
    for (const [u, a] of NOT) {
      const file = path.join(tmp, `unshown-${u.kind}.json`);
      patchFile(main, base, file, at.site, a);
      const r = dbg(file);
      ok(r.status === 1 && r.stderr.includes(`FirmwareError: pc ${h8(a)} runs code the boot is not shown to load (?): ${h8(u.lo)}..${h8(u.hi)}`) &&
        r.stderr.includes(`patch audit: 1 patched range(s) where the boot is not shown to load (?)`) && r.stderr.includes(`${h8(a)}+9 (in ${h8(u.lo)}..${h8(u.hi)}`) && !r.stderr.includes('no patched byte'),
      `${MODEL}: a routine at ${h8(a)} (${u.kind}, not shown loaded): rc ${r.status} ${r.stderr.split('\n').filter((l) => /Error|patch audit/.test(l)).join(' / ').slice(0, 600)}`);
    }
    const inFile = path.join(tmp, 'inhead.json');
    patchFile(main, base, inFile, at.site, IN);
    const ih = dbg(inFile);
    ok(ih.status === 0 && d0(ih) === '0x12345678' && ih.stderr.includes('patch audit: no patched byte where the boot does not load or is not shown to load'),
      `${MODEL}: the control, a routine at ${h8(IN)} in the head's first copy: rc ${ih.status} d0 ${d0(ih)} ${ih.stderr.slice(-300)}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // S-SECLOADED in a nav session on E143, and its negative control
  if (MODEL === 'E143') {
    const { labEnv } = await import('../checks/lib/env.mjs');
    const { NavSession } = await import('../src/lab/nav.mjs');
    class Without extends NavSession { lab_created(lab) { lab.no_secloaded = true; } }
    for (const [Cls, want, what] of [[NavSession, 0x3ff, 'S-SECLOADED'], [Without, 0, 'without S-SECLOADED']]) {
      const s = new Cls(labEnv({ resBlock: loadBlock() }), { tag: 'sections', open_menu: false, png: 'none' }).enter();
      try {
        const v = s.lab.sim.u32(f.copied);
        ok(v === want && (s.lab.sections_copied ?? 0) === (want ? 10 : 0), `E143 ${what}: the copied mask ${h8(f.copied)} reads ${h8(v)}, want ${h8(want)}`);
      } finally { s.close(); }
    }
  }
  return { checks, bad };
}

// The flash-copy family: [sections, section 1's end, the head's copies into the block, the .data pieces copied out, the
// sections expanded from a container (its head at the section's start in the block as stored) with their loaded ends]
const FLASH_FOUND = {
  E125: [9, 0x60257000, [[0x60030000, 0x600d8800], [0x61470000, 0x61471800]], [[0x60266000, 0x3569c], [0x6029e000, 0x4b50], [0x602a6000, 4], [0x602aa000, 0x2d2c]]],
  E130: [9, 0x60610800, [[0x60410000, 0x604b0800], [0x6173ca00, 0x6173e200]], [[0x60631800, 0x2d754], [0x60671800, 0x4b50], [0x60679800, 4], [0x6067d800, 4]]],
  E133: [9, 0x60601000, [[0x60410000, 0x604b0800], [0x617bca00, 0x617be200]], [[0x6061f800, 0x2ef18], [0x6065f800, 0x4b50], [0x60667800, 4], [0x6066b800, 4]]],
  E137: [10, 0x6022d800, [[0x60030000, 0x600d0800], [0x61483000, 0x61484800]], [[0x60250000, 0x32d10], [0x60288000, 0x48c4], [0x60290000, 4], [0x60294000, 0x2d2c]]],
  E140: [9, 0x60210800, [[0x60030000, 0x600d0800], [0x6143ca00, 0x6143e200]], [[0x6023f800, 0x2d60c], [0x6027f800, 0x48c4], [0x60287800, 4], [0x6028b800, 4]]],
  E142: [9, 0x60211000, [[0x60030000, 0x600d0800], [0x6143ca00, 0x6143e200]], [[0x60230800, 0x2e350], [0x60270800, 0x48c4], [0x60278800, 4], [0x6027c800, 4]]],
  E139: [10, 0x6023f800, [[0x60030000, 0x600e0800], [0x61649000, 0x6164a800]], [[0x60252800, 0x331a0], [0x6028a800, 0x48c4], [0x60292800, 4], [0x60296800, 0x2d2c]], [[6, 0x60c6c000], [7, 0x612f1000]]],
  E144: [10, 0x6023e800, [[0x60030000, 0x600e0800], [0x616a3000, 0x616a4800]], [[0x60257800, 0x30bf4], [0x6028f800, 0x48c4], [0x60297800, 4], [0x6029b800, 0x2d2c]], [[6, 0x60cbe800], [7, 0x61343800]]],
  E148: [10, 0x60241000, [[0x60030000, 0x600e8800], [0x616a3000, 0x616a4800]], [[0x60257800, 0x2ab18], [0x6028f800, 0x48c4], [0x60297800, 4], [0x6029b800, 0x2d2c]], [[6, 0x60cbe800], [7, 0x61343800]]],
  E134: [10, 0x60243000, [[0x60030000, 0x600e0800], [0x616a0800, 0x616a2000]], [[0x6026b800, 0x324b8], [0x602a3800, 0x48c4], [0x602ab800, 4], [0x602af800, 0x2d2c]]],
  E145: [9, 0x60218000, [[0x60030000, 0x600e0800], [0x6138ca00, 0x6138e200]], [[0x60244800, 0x287e4], [0x60274800, 0x48c4], [0x6027c800, 4], [0x60280800, 4]]],
  E129: [9, 0x605f4000, [[0x60410000, 0x604b8800], [0x6173ca00, 0x6173e200]], [[0x60614800, 0x286ac], [0x60644800, 0x4b50], [0x6064c800, 4], [0x60650800, 4]]],
  E132: [9, 0x605f4800, [[0x60410000, 0x604b8800], [0x6173ca00, 0x6173e200]], [[0x60614800, 0x29fdc], [0x60644800, 0x4b50], [0x6064c800, 4], [0x60650800, 4]]],
};
const MAGIC = Buffer.from('olycompress     ');
export async function sectionsFlash() {
  const bad = [];
  let checks = 0, bodies = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { expandBlobs } = await import('../src/fw/expand.mjs');
  for (const [model, [count, end1, head, out, packed = []]] of Object.entries(FLASH_FOUND)) {
    const m = MODELS[model], file = path.join(EMU, '..', romPath(m));
    if (!fs.existsSync(file)) { notRun(`the reset head's copies on ${model}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const raw = new Uint8Array(fs.readFileSync(file)), img = expandBlobs(raw), base = m.image_base, f = sectionLoader(img);
    ok(same(f, FACTS[model].sections), `${model}: the fact is src/fw/ports.mjs's: ${JSON.stringify(f)}`);
    const L = bootLoads(img, base, f);
    ok(L.count === count && L.sections[0].end === end1 && same(L.head.map((c) => [c.start, c.end]), head) && same(L.out.map((c) => [c.lo, c.hi - c.lo]), out),
      `${model}: ${L.count} sections, section 1 to ${h8(L.sections[0].end)}, head ${JSON.stringify(L.head.map((c) => [h8(c.start), h8(c.end)]))}, out ${JSON.stringify(L.out.map((c) => [h8(c.lo), h8(c.hi)]))}`);
    let other = 0;
    for (const g of [...L.gaps, ...L.unshown]) for (let a = g.lo; a < g.hi; a++) if (img[a - base] !== 0xff && !L.out.some((c) => a >= c.lo && a < c.hi)) other++;
    ok(other === 0, `${model}: ${other} bytes in the gaps neither 0xFF nor a .data piece the head copies out`);
    // the expanded sections: a container at each one's start in the block as stored, its raw size up to the loaded end;
    // and no other container in the block
    const heads = [];
    for (let p = Buffer.from(raw.buffer, raw.byteOffset, raw.length).indexOf(MAGIC); p >= 0; p = Buffer.from(raw.buffer, raw.byteOffset, raw.length).indexOf(MAGIC, p + 1)) heads.push([base + p, base + p + u32(raw, p + 20)]);
    ok(same(L.sections.filter((s) => s.packed).map((s) => [s.n, s.end]), packed) && same(L.sections.filter((s) => s.packed).map((s) => [s.start, s.end]), heads),
      `${model}: the expanded sections ${JSON.stringify(L.sections.filter((s) => s.packed).map((s) => [s.n, h8(s.start), h8(s.end)]))}, the block's containers ${JSON.stringify(heads.map((x) => x.map(h8)))}`);
    // a patched byte: the last one a section loads is not reported, the first after it is (where a gap follows)
    const at = (a) => unloadedRuns([[a - base, 1]], L, base).map((u) => u.n);
    const wrong = L.sections.filter((s, i) => s.end > s.start && (at(s.end - 1).length || (s.end < (L.sections[i + 1]?.start ?? base + img.length) && !same(at(s.end), [s.n]))));
    ok(wrong.length === 0 && same(ownRanges(L, img, base), []), `${model}: a patched byte at a section's loaded end and the one before it: ${JSON.stringify(wrong)}; ranges of its own on the stock block: ${JSON.stringify(ownRanges(L, img, base))}`);
  }
  return { checks, bad, bodies };
}

// On E142 and E139 (OM_EMU_MODEL): the loaded-ranges mode on stock firmware and with a patch in section 1's 0xFF tail
const FLASH_SITES = {      // the call, a routine in the tail, one past section 1's end; the gap's words
  E142: [0x60210900, 0x60210940, 0x60211010, '0x60211000..0x60280800'], E139: [0x6023f700, 0x6023f740, 0x6023f810, '0x6023f800..0x6029a800'],
};
export async function sectionsFlashSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  if (!(MODEL in FLASH_SITES)) { ok(false, `runs on ${Object.keys(FLASH_SITES).join(' and ')} (OM_EMU_MODEL), not ${MODEL}`); return { checks, bad }; }
  const main = loadImage(), base = MODEL_INFO.image_base, [SITE, TAIL, PAST, GAP] = FLASH_SITES[MODEL];
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-sections-' + process.pid);
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const gapFile = path.join(tmp, 'gap.json'), tailFile = path.join(tmp, 'tail.json');
    patchFile(main, base, gapFile, SITE, PAST);
    patchFile(main, base, tailFile, SITE, TAIL);
    const dbg = (file, ...extra) => spawnSync(process.execPath, [path.join(EMU, 'bin/debug.mjs'), '--entry', h8(SITE), '--stop', h8(SITE + 7), '--patch', file, ...extra], { encoding: 'utf8', env: process.env });
    const d0 = (r) => { try { return JSON.parse(r.stdout).registers.d0; } catch { return null; } };
    const g = dbg(gapFile), off = dbg(gapFile, '--loaded', 'off'), tail = dbg(tailFile);
    ok(g.status === 1 && g.stderr.includes(`FirmwareError: pc ${h8(PAST)} runs code the boot does not load: ${GAP} lies past section 1's loaded end ${GAP.slice(0, 10)}`),
      `${MODEL}: a routine past section 1's end: rc ${g.status} ${g.stderr.split('\n').filter((l) => /Error|patch audit/.test(l)).join(' / ').slice(0, 400)}`);
    ok(off.status === 0 && d0(off) === '0x12345678', `${MODEL}: --loaded off runs it: rc ${off.status} d0 ${d0(off)} ${off.stderr.slice(-200)}`);
    ok(tail.status === 0 && d0(tail) === '0x12345678', `${MODEL}: in section 1's loaded tail it runs: rc ${tail.status} d0 ${d0(tail)} ${tail.stderr.slice(-200)}`);
    const run = (loaded, ...extra) => {
      const png = path.join(tmp, `${loaded}.png`);
      const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', MODEL, '--loaded', loaded, ...extra, 'wait:500', 's1', 's2', 'wait:500', 'play', 'wait:500', 'play', 'wait:500', 'menu', 'wait:300', `shot:${png}`], { encoding: 'utf8', env: process.env, maxBuffer: 64 << 20 });
      let sum = null;
      try { sum = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* reported below */ }
      return { rc: r.status, sum, err: r.stderr, png: fs.existsSync(png) ? fs.readFileSync(png) : null };
    };
    const a = run('on'), z = run('off');
    ok(a.rc === 0 && a.sum?.stand_ins?.includes('S-STALERAM') && a.sum.stand_ins.includes('S-SECLOADED') && z.rc === 0 && !z.sum?.stand_ins?.includes('S-STALERAM') && a.png && z.png && a.png.equals(z.png),
      `${MODEL}: stock firmware with --loaded on, its menu the one --loaded off draws: rc ${a.rc} ${z.rc} ${a.err.slice(-300)}`);
    const sec = run('auto', '--patch', tailFile, '--sec-ready');
    ok(sec.rc === 0 && sec.err.includes('sec-ready: no ungated branch of patched code into a later section (0 crossing(s), all gated)'), `${MODEL}: --sec-ready with a patch inside section 1: rc ${sec.rc} ${sec.err.slice(-300)}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const flash = process.env.OM_EMU_MODEL in FLASH_FOUND;            // the units' machine is at E143's run-time base
  let fail = 0;
  if (!process.argv.includes('--session')) {
    const u = flash ? { checks: 0, bad: [] } : await sectionsUnits();
    console.log(`section loader units: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    const fl = await sectionsFlash();
    console.log(`section loader, the flash-copy family's ${fl.bodies} bodies: ${fl.checks - fl.bad.length}/${fl.checks}`);
    fl.bad.forEach((x) => console.log('  ', x));
    fail += u.bad.length + fl.bad.length;
  } else {
    const s = await (flash ? sectionsFlashSession() : sectionsSession());
    console.log(`section loader on ${(await import('../src/fw/model.mjs')).MODEL}: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  process.exitCode = fail ? 1 : 0;
}
