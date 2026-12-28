// The strict mode (src/lab/strict.mjs, src/core/mem.mjs setStrict, src/fw/strict-allow.mjs; --strict on, OM_STRICT=1):
//   strictUnits    (firmware-free) the machine with strict ranges on a synthetic block: a store into the image span
//                  reported (and a second store to the same page, the page's fast store path staying off), through the
//                  uncached view too, one outside not; a load from a read range reported, one outside not; a
//                  misaligned load and store reported and still faulted (fault 3); the controls: no strict option, the
//                  same steps report nothing (the misaligned ones still fault), and setStrict(null) after a run turns
//                  it off. The log: the classes (image-store, a store in a gap named so, init-read with the copy's
//                  address, unloaded-read with its range, misaligned), sites kept per pc with counts, an allowlist
//                  entry counted and not reported, by pc and by address, and its controls (an entry for another pc, of
//                  another kind, or an address range that misses: reported), a site on patched bytes reported despite
//                  its entry, the cap and its count; strictOn's option and OM_STRICT; strictLine; the allowlist's
//                  shape (kinds, ordered ranges, a reason). The data-cache model (--strict cache): a cached store
//                  then an uncached load (cache-uncached-stale), a cached load, an uncached store and a cached load
//                  (cache-stale-read, once), a cached and an uncached store over it written back by K-CFLUSH and by an
//                  eviction (cache-lost-write); a cached store, then a device's read of its bytes, by the bus and by the
//                  OSD engine's list (cache-dma-stale); controls: a flush between, a cached store in place of the
//                  uncached one, a store through the uncached view before the device's read, an eviction or a device's or
//                  the lab's write between (of the cached store's own bytes too), a cached store just past the end of a
//                  run-length bitmap or of a JPEG that the unit's model reads beyond, or under the pixels a bitmap
//                  writes over (one inside the stream, or under a key's pixels, reported), the lab's own reads, strict without the model; the log's cache range and doc;
//                  strictCache
//                  The rules (paletteSetter, stockRules, strictRanges' end): on a synthetic block with the palette
//                  setter and a table of two palettes, the setter read, none and two and a table without a palette
//                  handled; its store into a palette allowed, and reported past the palettes, for another instruction,
//                  and on patched bytes; the span ended at a preload row's destination inside it, a patch's bytes past
//                  it kept
//   strictRules    (the stock blocks unpacked) the rules on each body: PALETTES palettes, PAGE_ITEM's page and lists,
//                  the in-place `.data` pieces of IN_PLACE, the image's end of IMAGE_ENDS with nothing but 0xFF from
//                  the head's library copy on; the data-cache model's size against the loops of the kernel's flush, and
//                  MOVIE's token against the body's dial table
//   strictStock    (the stock blocks; each session in a child bin/session.mjs, four at once; part [i, n]: every n-th
//                  body from the i-th on, bin/test.mjs runs n blocks) stockRuns: STOCK_SESSIONS on
//                  E143, E146, E147, E142 and E139, the first of them on the 14 other bodies, and MORE_SESSIONS (movie
//                  mode and a recording; a walk over the menu's pages) on all 19, under --strict cache but for the
//                  E143 family's first three scripts (--strict on, which leaves CPUs 1 and 2 native): no new site, and
//                  accesses allowed (the allowlist is what keeps them quiet; none on the E118 family, which needs
//                  none)
//   strictSession  on E144, E118 and E134 a patched store into the image reported, on E118 also a cached store
//                  read back through the uncached view (cache-uncached-stale), and on E134 a patched store in the
//                  palette setter and a call of the stock setter past its palettes; a patch the
//                  test writes on E142 (routines in section 1's 0xFF tail called by the call op): issue #48's read of
//                  the init word 0x6025aa98 (init-read, copied to 0x61fc27d8), a byte store into section 3's range
//                  (image-store) and a misaligned word load (misaligned, the call faulting), each on patched bytes;
//                  the controls, the live copy's read and a .bss byte store, report nothing; on E143 a routine in
//                  section 6's tail loading a word past its loaded end (unloaded-read), its control a word inside;
//                  under --strict cache one there storing into a shown buffer through the cached view before the OSD
//                  engine copies from it (cache-dma-stale, the engine named), its controls the same with the kernel's
//                  flush or through the uncached view;
//                  --strict cache on E143 under --cpu2 auto (CPU 2 stood in and said, no new site), its control
//                  --cpu2 native (refused)
//                  bin/play.mjs under OM_STRICT=1: strict in the status and said, its control without
//   node emu/test/test_strict.mjs [--session | --cache]        (--session: strictStock and strictSession; --cache:
//                  strictSession's part on --strict cache alone)
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { notRun, partOf } from './testrun.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

// The stock sessions the allowlist was built from (src/fw/strict-allow.mjs), as bin/session.mjs tokens; the EVF's
// tokens are left out on a body without an eye sensor
export const STOCK_SESSIONS = [
  'wait:1500 s1 wait:1200 s2:down wait:300 s2:up wait:5000 play wait:1500 right wait:800 play wait:1000 menu wait:1500 down wait:500 right wait:500 menu wait:1500',
  'wait:1500 info wait:600 info wait:600 main_dial:+2 sub_dial:-1 wait:800 ok wait:800 right wait:500 ok wait:800 menu wait:1500 down down down right wait:800 down wait:500 right wait:500 left left menu wait:1000 menu wait:800 eye wait:1500 s1 wait:1000 s2:down wait:300 s2:up wait:5000 power:off restart wait:1500 play wait:1500 delete wait:800 play wait:1000',
];
// (E139's scripts left them out until 2026-12-24; its display switch had stopped with H-RESEND until finding 170 of
// docs/model-survey.md)
const NO_EVF = new Set(['E142']);
// The TGs start at their date and time setting (test/test_storage.mjs START_PROMPT): E132's has no Cancel, so UP and OK
// five times set the clock; E145's and E129's MENU leaves it; S1 then clears the clock warning. Left there, a script
// never leaves the page and draws no palette (X, E132)
const START_KEYS = { E132: `${Array(5).fill('up ok').join(' ')} wait:1500 s1`, E145: 'menu wait:1500 s1', E129: 'menu wait:1500 s1' };
// E139's eye comes to the finder before the menu of the second script opens, not in it: its application fixes the monitor
// for the menu (docs/hle-gaps/4.9.md 4.9.13), and on the tab the script leaves it at, the playback menu, the GUI takes the
// eye's message 0x9052 and stays (X, seven of the ten bodies that fix it). S1 then goes back to the finder
const EYE_FIRST = new Set(['E139']), IN_MENU = 'menu wait:800 eye wait:1500', BEFORE_MENU = 'eye wait:1500 menu wait:800';
// Two more scripts (2026-11-23): movie mode by the body's own control (the mode dial's position whose code the build
// names MOVIE, which strictRules reads from each image: 7 on E143 and E146, 2 on E139, where setting 44 MODE_MOVIE
// reads 1, X; E147, whose dial has none, the still / movie switch at 1), a recording of 3 s by the body's own way
// (MOVIE_REC), INFO, the menu's movie tab, playback, which shows the movie; and a walk over the menu's pages, three
// pages right then OK on the item there and MENU back, twelve times, which crosses every tab (X, the frames). Both
// check where they are (expect:gui), so that a script whose keys do nothing fails. MOVIE: the movie control's token per
// model
export const MOVIE = { E147: 'switch:still_movie=1', ...Object.fromEntries(Object.entries({ E143: 7, E146: 7, E139: 2, E144: 1, E148: 1, E134: 0, E137: 1, E142: 6, E140: 4, E125: 4,
  E145: 0, E133: 5, E130: 4, E129: 0, E132: 0, E118: 8, E122: 1, E120: 4 }).map(([m, k]) => [m, `switch:mode_dial=${k}`])) };
// The recording: REC starts and ends it (X, a movie file on the card). On six bodies the first REC opens the Movie choice,
// which OK leaves (test_moviestop.mjs); on three the page the dial's move opened takes the first key, here S1 (X)
const REC = 'rec wait:3000 rec', MOVIE_REC = { ...Object.fromEntries(['E133', 'E142', 'E140', 'E130', 'E129', 'E132'].map((m) => [m, `rec ok ${REC}`])),
  ...Object.fromEntries(['E118', 'E120', 'E145'].map((m) => [m, `s1 wait:1000 ${REC}`])) };
export const MORE_SESSIONS = [
  'wait:1500 MOVIE wait:1500 REC wait:1500 info wait:600 menu wait:1500 expect:gui~ID_ST_MENU right right right right wait:500 menu wait:1000 play wait:1500 expect:gui~ID_ST_DISP_SIMPLE_MOVIE play wait:1000',
  ['wait:1500 menu wait:1500 expect:gui~ID_ST_MENU', ...Array(12).fill('right wait:300 right wait:300 right wait:300 ok wait:600 menu wait:600'), 'menu wait:1500'].join(' '),
];
export const SESSION_MODELS = ['E143', 'E146', 'E147', 'E142', 'E139'];
export function scriptsOf(model) {
  const all = [...STOCK_SESSIONS, ...MORE_SESSIONS.map((x) => x.replace('MOVIE', MOVIE[model]).replace('REC', MOVIE_REC[model] ?? REC))];
  const eye = (x) => (EYE_FIRST.has(model) ? x.replace(IN_MENU, BEFORE_MENU) : x);
  return all.map(eye).map((x) => (START_KEYS[model] ? x.replace('wait:1500', `wait:1500 ${START_KEYS[model]} wait:1500`) : x).split(' ').filter((t) => !(NO_EVF.has(model) && t === 'eye')));
}

// The other bodies: not the second stock script, whose dials, eye sensor and Delete not all of them have
export const RULE_MODELS = ['E144', 'E148', 'E134', 'E137', 'E140', 'E125', 'E145', 'E133', 'E130', 'E129', 'E132', 'E118', 'E122', 'E120'];
// The stock runs, [{model, i (the script), strict, tokens}]: the bodies of SESSION_MODELS the four scripts, the others
// three. --strict cache reports all that --strict on does, so it takes the place of on where that loses nothing: in
// every run of the bodies whose CPU 2 is stood in anyway, and on the E143 family, whose CPUs 1 and 2 it stands in too,
// in the walk over the menu alone
const CPU2_NATIVE = new Set(['E143', 'E146', 'E147']);
export const stockRuns = () => [...SESSION_MODELS, ...RULE_MODELS].flatMap((model) => scriptsOf(model).map((tokens, i) => ({ model, i, tokens, strict: CPU2_NATIVE.has(model) && i !== 3 ? 'on' : 'cache' })))
  .filter(({ model, i }) => i !== 1 || SESSION_MODELS.includes(model));

// What the rules read per body (X): palettes named by the setter's table; the in-place .data; the image's end
const PALETTES = { E143: 130, E146: 130, E147: 130, E144: 61, E148: 136, E139: 60, E134: 59, E137: 59, E142: 59, E140: 59, E125: 59, E145: 59, E133: 59, E130: 59, E129: 59, E132: 59 };
const IN_PLACE = {
  E143: [[0x6034d000, 0x60379fc0], [0x60391800, 0x60398bd4], [0x6039a000, 0x603ad6d4]],
  E146: [[0x6034d000, 0x6037cde0], [0x60391800, 0x60398bd4], [0x6039a000, 0x603ad6d4]],
  E147: [[0x60357000, 0x60387094], [0x6039b800, 0x603a2bd4], [0x603a4000, 0x603b76d4]],
};
const PAGE_ITEM = { E144: [67, 3, true], E139: [67, 3, true], E134: [67, 3, true], E137: [61, 2, false], E142: [61, 2, false], E140: [61, 2, false], E125: [63, 2, false], E133: [61, 2, false], E130: [61, 2, false],
  E145: [65, 2, false], E129: [63, 2, false], E132: [63, 2, false] };
const IMAGE_ENDS = { E118: 0x61150fe0, E120: 0x61150fe0, E122: 0x61170fe0 };
export async function strictRules() {
  const bad = [];
  let checks = 0, bodies = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { paletteSetter, pageItem, inPlaceData, resetHead, modeDial, dcacheFlush } = await import('../src/fw/facts.mjs');
  const { DCACHE_DEFAULT, DCACHE_LINE } = await import('../src/core/dcache.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { boardOf } = await import('../src/fw/board.mjs');
  const { strictRanges } = await import('../src/lab/strict.mjs');
  const { u32 } = await import('../src/util/bytes.mjs');
  for (const [model, m] of Object.entries(MODELS)) {
    const file = path.join(EMU, '..', romPath(m));
    if (!fs.existsSync(file)) { notRun(`the allowlist's rules on ${model}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const base = m.image_base, end = base + m.rom_len, preload = boardOf(model).preload;
    const raw = expandImage(new Uint8Array(fs.readFileSync(file)), { base, preload: [] }), img = expandImage(raw, { base, preload, expanded: true });
    const p = paletteSetter(img);
    ok((p?.palettes.length ?? 0) === (PALETTES[model] ?? 0) && (p?.palettes ?? []).every(([lo, hi], i, a) => lo >= base && hi <= end && hi - lo === 1024 && (i === 0 || lo >= a[i - 1][1])),
      `${model}: ${p?.palettes.length ?? 'no'} palettes, want ${PALETTES[model] ?? 'none'}, apart and inside the block`);
    const q = pageItem(img), wantQ = PAGE_ITEM[model] ?? null;
    ok(JSON.stringify(q && [q.id, q.items.ranges.length, q.rows !== null]) === JSON.stringify(wantQ), `${model}: the page item edit (id, lists, the row's edit): ${JSON.stringify(q)}, want ${JSON.stringify(wantQ)}`);
    const d = inPlaceData(raw).map((c) => [c.start, c.end]);
    ok(JSON.stringify(d) === JSON.stringify(IN_PLACE[model] ?? []), `${model}: in-place .data ${d.map((x) => x.map(h8).join('..')).join(' ')}`);
    // the data-cache model's size against the loops of the kernel's flush (the E118 family's has no tag loop)
    const c = dcacheFlush(img);
    ok(c?.ways === DCACHE_DEFAULT.ways && c.kib === DCACHE_DEFAULT.kib && c.line === (model in IMAGE_ENDS ? null : DCACHE_LINE), `${model}: the flush's loops ${JSON.stringify(c)}, want the model's ${JSON.stringify(DCACHE_DEFAULT)} in lines of ${DCACHE_LINE}`);
    // the movie script's control: the dial's position whose mode code the build names MOVIE (E147's dial has none)
    const dial = modeDial(img), movie = dial.names.find(([, n]) => n === 'MOVIE')?.[0];
    let pos = -1;
    for (let k = 0; movie !== undefined && k < 16 && pos < 0; k++) if (u32(img, dial.table - base + 4 * k) === movie) pos = k;
    ok(MOVIE[model] === (pos < 0 ? 'switch:still_movie=1' : `switch:mode_dial=${pos}`) && (pos < 0) === (model === 'E147'), `${model}: the movie control ${MOVIE[model]}, the dial's MOVIE at position ${pos}`);
    const { stores } = strictRanges({ base, end, preload }), want = IMAGE_ENDS[model] ?? end;
    ok(stores.length === 1 && stores[0].lo === base && stores[0].hi === want, `${model}: the image's span ends ${h8(stores[0].hi)}, want ${h8(want)}`);
    if (want !== end) {
      const lib = resetHead(raw).library.image, from = lib[0] + lib[1];
      const at = raw.findIndex((x, i) => i >= from && x !== 0xff);
      ok(base + from < want && at === -1, `${model}: 0xFF from the library copy's end ${h8(base + from)} to the file's end (${at === -1 ? 'yes' : `not at ${h8(base + at)}`})`);
    }
  }
  return { checks, bad, bodies };
}

export async function strictUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const mem = await import('../src/core/mem.mjs');
  const { IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { StrictLog, strictRanges, strictOn, strictCache, strictLine, allowed, STRICT_CLASSES, STRICT_CACHE_CLASSES } = await import('../src/lab/strict.mjs');
  const { STRICT_ALLOW, stockRules } = await import('../src/fw/strict-allow.mjs');
  const { JpegStream, jpegOfFrame } = await import('../src/lab/jpeg.mjs');
  const { paletteSetter, pageItem, dcacheFlush } = await import('../src/fw/facts.mjs');

  // the machine: a synthetic block at the lab's image base; `mov d0,(a0)` at +0x100, `mov (a0),d0` at +0x110,
  // `movhu (a0),d0`'s word cousin is not needed: a misaligned word load is `mov (a0),d0` with an odd a0
  const SIZE = 0x40000, B = IMAGE_BASE;
  const rom = new Uint8Array(SIZE).fill(0xcb);
  rom[0x100] = 0x60; rom[0x110] = 0x70;
  const ST = B + 0x100, LD = B + 0x110, IN = B + 0x2000, READS = [B + 0x8000, B + 0x9000], OUT = 0x6c000000;
  const reports = [];
  const cfg = () => ({ stores: [[B, B + SIZE]], reads: [READS], report: (kind, a, w, dir, v) => reports.push({ kind, a, w, dir, v, pc: mem.ctx.pc() }) });
  const run = (m, pc, a0, d0 = 0x11223344) => {
    const r = m.getRegs(); r[9] = pc; r[4] = a0; r[0] = d0; m.setRegs(r);
    m.step();
    return m.lastStop?.() ?? null;
  };
  const fresh = (strict) => { reports.length = 0; return createMachine({ rom, insnLimit: 0, strict }); };
  let m = fresh(cfg());
  run(m, ST, IN);
  run(m, ST, IN + 4);
  ok(reports.length === 2 && reports.every((x) => x.kind === 'store' && x.w === 4 && x.dir === 'w' && x.pc === ST) && reports[1].a === IN + 4 && reports[0].v === 0x11223344,
    `two stores into the image span reported (the page's fast path stays off): ${JSON.stringify(reports)}`);
  ok(m.dbgRead(IN, 4).join() === '68,51,34,17', 'the store itself happened');
  reports.length = 0; run(m, ST, (IN + 0x40000000) >>> 0);
  ok(reports.length === 1 && reports[0].a === (IN + 0x40000000) >>> 0, `a store through the uncached view reported: ${JSON.stringify(reports)}`);
  reports.length = 0; run(m, ST, OUT);
  ok(reports.length === 0, `a store outside the image not reported: ${JSON.stringify(reports)}`);
  run(m, LD, READS[0] + 8);
  ok(reports.length === 1 && reports[0].kind === 'read' && reports[0].a === READS[0] + 8 && reports[0].v === 0xcbcbcbcb && reports[0].pc === LD, `a load from a read range reported: ${JSON.stringify(reports)}`);
  reports.length = 0; run(m, LD, READS[1]); run(m, LD, IN);
  ok(reports.length === 0, `loads outside the read ranges (its end, the image) not reported: ${JSON.stringify(reports)}`);
  const mis = (mm, pc, a0) => { const r = mm.getRegs(); r[9] = pc; r[4] = a0; mm.setRegs(r); mm.step(); return mm.getRegs()[14]; };
  reports.length = 0;
  const f1 = mis(m, LD, OUT + 2), f2 = mis(m, ST, OUT + 1);
  ok(reports.length === 2 && reports[0].kind === 'misaligned' && reports[0].w === 4 && reports[0].dir === 'r' && reports[0].a === OUT + 2 && reports[1].dir === 'w' && f1 === 3 && f2 === 3,
    `misaligned load and store reported and faulted 3: faults ${f1} ${f2} ${JSON.stringify(reports)}`);
  // the controls: no strict option; and setStrict(null) on a machine that had it
  m = fresh(null);
  run(m, ST, IN); run(m, LD, READS[0]);
  const f3 = mis(m, LD, OUT + 2);
  ok(reports.length === 0 && f3 === 3, `control: no strict option, nothing reported (the misaligned load still faults ${f3}): ${JSON.stringify(reports)}`);
  m = fresh(cfg());
  mem.setStrict(null);
  run(m, ST, IN); run(m, LD, READS[0]);
  ok(reports.length === 0, `control: setStrict(null), nothing reported: ${JSON.stringify(reports)}`);

  // the data-cache model (--strict cache, src/core/dcache.mjs; 8 KiB, 2 ways, 16-byte lines: lines 4 KiB apart share a
  // set) on the same machine, its reports beside the ranges' ones
  const { DataCache } = await import('../src/core/dcache.mjs');
  const U = (a) => (a + 0x40000000) >>> 0;
  const cfgc = () => ({ ...cfg(), cache: { model: new DataCache({ report: (kind, a, w, dir, v, where, from) => reports.push({ kind, a, w, dir, v, where, ...(from ? { from } : {}), pc: mem.ctx.pc() }) }), lo: 0x60000000, hi: 0x70000000 } });
  const kinds = () => reports.map((x) => x.kind).join();
  m = fresh(cfgc());
  run(m, ST, OUT); run(m, LD, U(OUT));
  ok(kinds() === 'cache-uncached-stale' && reports[0].a === U(OUT) && reports[0].pc === LD && /not written back/.test(reports[0].where), `a cached store, then an uncached load of its bytes: cache-uncached-stale: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, ST, OUT); mem.strictCacheFlush(); run(m, LD, U(OUT));
  ok(reports.length === 0, `control: K-CFLUSH between them, nothing reported: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, LD, OUT + 0x100); run(m, ST, U(OUT + 0x100), 0x55667788); run(m, LD, OUT + 0x100);
  ok(kinds() === 'cache-stale-read' && reports[0].a === OUT + 0x100 && reports[0].v === 0x88 && m.getRegs()[0] === 0x55667788, `a cached load, an uncached store, a cached load: cache-stale-read, the lab still reading memory: ${JSON.stringify(reports)}`);
  reports.length = 0; run(m, LD, OUT + 0x100);
  ok(reports.length === 0, `the same load again: taken up once, not reported again: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, LD, OUT + 0x100); run(m, ST, OUT + 0x100); run(m, LD, OUT + 0x100);
  ok(reports.length === 0, `control: a cached store in place of the uncached one, nothing reported: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, ST, OUT + 0x200); run(m, ST, U(OUT + 0x200), 0x99aabbcc); mem.strictCacheFlush();
  ok(kinds() === 'cache-lost-write' && reports[0].a === OUT + 0x200 && /at the flush/.test(reports[0].where), `a cached store, an uncached store over it, the flush: cache-lost-write: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, ST, OUT + 0x300); run(m, ST, U(OUT + 0x300), 0x99aabbcc); run(m, LD, OUT + 0x300 + 0x1000); run(m, LD, OUT + 0x300 + 0x2000);
  ok(kinds() === 'cache-lost-write' && reports[0].a === OUT + 0x300 && /at an eviction/.test(reports[0].where), `the same written back by an eviction (two more lines of its set): ${JSON.stringify(reports)}`);
  // memory's newest byte is another writer's than the cached store's: an uncached store's, a device's or the lab's
  m = fresh(cfgc());
  run(m, ST, OUT); run(m, ST, U(OUT), 0x55667788); run(m, LD, U(OUT));
  ok(reports.length === 0, `control: a cached store, an uncached store over it, an uncached load: the load reads the uncached store's bytes on the camera too, nothing reported: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, LD, OUT); run(m, ST, U(OUT), 0x55667788); run(m, ST, OUT, 0x55667788); run(m, LD, U(OUT));
  ok(reports.length === 0, `control: a cached store of the bytes an uncached store left in memory, nothing reported: ${JSON.stringify(reports)}`);

  // cache-dma-stale: a device's read of the bus (src/dev/bus.mjs seenBy), through the devices' own bus and by the OSD
  // engine running a list
  const devRead = (mm, dev, a, n) => { const out = new Uint8Array(n); mm.devices[dev].bus.read(a, out); return out; };
  m = fresh(cfgc());
  run(m, ST, OUT + 0x104);
  const got = devRead(m, 'vsc', U(OUT + 0x100), 64);
  ok(kinds() === 'cache-dma-stale' && reports[0].a === U(OUT + 0x104) && reports[0].v === 0x44 && reports[0].from.device === 'vsc' && reports[0].from.pc === ST && /not written back \(memory still 0x00\)/.test(reports[0].where) && got[4] === 0x44,
    `a cached store, then a device's read over its bytes: cache-dma-stale by the store's pc, the lab still reading memory: ${JSON.stringify(reports)}`);
  reports.length = 0; devRead(m, 'vsc', U(OUT + 0x108), 64); devRead(m, 'vsc', U(OUT + 0xc0), 0x44);
  ok(reports.length === 0, `control: a device's reads beside the stored bytes (after them, up to them), nothing reported: ${JSON.stringify(reports)}`);
  m.devices.bus.read(U(OUT + 0x100), new Uint8Array(64)); m.dbgRead(U(OUT + 0x100), 64);
  ok(reports.length === 0, `control: the lab's own read of the bus and the debugger's, nothing reported: ${JSON.stringify(reports)}`);
  mem.strictCacheFlush(); devRead(m, 'vsc', U(OUT + 0x100), 64);
  ok(reports.length === 0, `control: K-CFLUSH before the device's read, nothing reported: ${JSON.stringify(reports)}`);
  run(m, ST, U(OUT + 0x104), 0x99aabbcc); devRead(m, 'vsc', U(OUT + 0x100), 64);
  ok(reports.length === 0, `control: the store through the uncached view, nothing reported: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, ST, OUT + 0x104); run(m, LD, OUT + 0x1104); run(m, LD, OUT + 0x2104); devRead(m, 'vsc', U(OUT + 0x100), 64);
  ok(reports.length === 0, `control: the line evicted before the device's read, nothing reported: ${JSON.stringify(reports)}`);
  m = fresh(cfgc());
  run(m, ST, OUT + 0x104); m.devices.bus.write(U(OUT + 0x104), Uint8Array.of(1, 2, 3, 4)); devRead(m, 'vsc', U(OUT + 0x100), 64);
  ok(reports.length === 0, `control: a device wrote the bytes after the cached store, nothing reported: ${JSON.stringify(reports)}`);
  // the same where the other writer's bytes are the cached store's own: both memories hold them all the same
  for (const [who, write] of [['a device', () => m.devices.engine.bus.write(U(OUT + 0x100), new Uint8Array(64))], ['a device, more than the cache holds', () => m.devices.engine.bus.write(U(OUT), new Uint8Array(0x4000))],
    ['the lab', () => m.dbgWrite(OUT + 0x104, new Uint8Array(4))]]) {
    m = fresh(cfgc());
    m.dbgWrite(U(OUT + 0x104), Uint8Array.of(9, 9, 9, 9));
    run(m, ST, OUT + 0x104, 0); write(); devRead(m, 'vsc', U(OUT + 0x100), 64); run(m, LD, U(OUT + 0x104));
    ok(reports.length === 0, `control: ${who} wrote the bytes the cached store had put there, nothing reported: ${JSON.stringify(reports)}`);
  }
  m = fresh(cfgc());
  m.dbgWrite(U(OUT + 0x104), Uint8Array.of(9, 9, 9, 9));
  run(m, ST, OUT + 0x104, 0); m.devices.engine.bus.write(U(OUT + 0x105), new Uint8Array(64)); devRead(m, 'vsc', U(OUT + 0x100), 64); run(m, LD, U(OUT + 0x104));
  ok(kinds() === 'cache-dma-stale,cache-uncached-stale' && reports[0].a === U(OUT + 0x104), `a device wrote all but the store's first byte: that byte reported: ${JSON.stringify(reports)}`);
  // what a unit takes of a stream it finds the end of, not what its model reads: a run-length bitmap of 64 x 64 in 256
  // tokens (the model reads up to 4096), and the codec's JPEG (it reads 256 KiB). at: a cached store there first
  const SRC = OUT + 0x10000, DST = OUT + 0x20000, bitmap = (at, token = 0x1f, keys = 2) => {
    m = fresh(cfgc());
    const words = (a, l) => m.dbgWrite(a, new Uint8Array(Uint32Array.from(l).buffer)), e = m.devices.engine;
    m.dbgWrite(U(SRC), Uint8Array.of(63, 0xf0, 3, 0x0a, ...new Array(256).fill(token)));
    m.dbgWrite(U(DST), new Uint8Array(64).fill(7));
    words(0x8E000040, [U(DST), 128, 64, 1]); words(0x8E000030, [keys]);
    run(m, ST, at);
    e.write(0x2c, 1, 4, false);
    for (const v of [(0x30 | 3 << 8 | 0x1800 | 5 << 28 | 1 << 26) >>> 0, U(SRC), (U(DST) << 3) >>> 0, 1 << 1, 0x01010101, 0, 0, 0, 0xff]) e.write(0x28, v, 4, false);
    e.write(0x24, 2, 4, false);
    return { failures: JSON.stringify(e.failures), px: [...m.dbgRead(U(DST), 4)].join() };
  };
  let b = bitmap(SRC + 4 + 256);
  ok(b.failures === '{}' && b.px === '1,1,1,1' && reports.length === 0, `control: a cached store just past a run-length bitmap's stream, nothing reported: ${JSON.stringify(b)} ${JSON.stringify(reports)}`);
  b = bitmap(SRC + 256);
  ok(kinds() === 'cache-dma-stale' && reports[0].a === U(SRC + 256) && reports[0].from.device === 'engine', `a cached store into its last word: cache-dma-stale: ${JSON.stringify(b)} ${JSON.stringify(reports)}`);
  b = bitmap(DST);
  ok(b.px === '1,1,1,1' && reports.length === 0 && (devRead(m, 'vsc', U(DST), 4), reports.length === 0), `control: a cached store under pixels the bitmap writes over, nothing reported: ${JSON.stringify(b)} ${JSON.stringify(reports)}`);
  b = bitmap(DST, 0x1f, 1);
  ok(b.px === '1,1,1,1' && reports.length === 0 && (devRead(m, 'vsc', U(DST), 4), reports.length === 0), `control: the same with the keys left out: ${JSON.stringify(b)} ${JSON.stringify(reports)}`);
  b = bitmap(DST, 0x0f, 1);
  ok(b.px === '68,51,34,17' && kinds() === 'cache-dma-stale' && reports[0].a === U(DST) && (devRead(m, 'vsc', U(DST), 4), kinds() === 'cache-dma-stale,cache-dma-stale'), `a cached store under a key's pixels, which stay: cache-dma-stale, and at the display's read again: ${JSON.stringify(b)} ${JSON.stringify(reports)}`);
  const jpg = jpegOfFrame([32, 16, Array.from({ length: 16 }, () => new Uint8Array(64).fill(128))]), codec = (at) => {
    m = fresh(cfgc());
    const whole = new Uint8Array(jpg.length + 8), k = at - SRC;
    whole.set(jpg); m.dbgWrite(U(SRC), whole); m.dbgWrite(U(at), new Uint8Array(4));
    run(m, ST, at, k < jpg.length ? new DataView(whole.buffer).getUint32(k, true) : 0x11223344);
    return m.devices.imgpipe.decode(new JpegStream(), U(SRC));
  };
  let pic = codec((SRC + jpg.length + 3) & ~3);
  ok(pic.width === 32 && pic.bytes === jpg.length && reports.length === 0, `control: a cached store just past a JPEG's EOI, nothing reported: ${pic.width ?? pic} ${JSON.stringify(reports)}`);
  pic = codec((SRC + jpg.length - 1) & ~3);
  ok(pic.width === 32 && kinds() === 'cache-dma-stale' && reports[0].from.device === 'imgpipe' && reports[0].a >= U((SRC + jpg.length - 1) & ~3) && reports[0].a < U(SRC + jpg.length), `the word with its EOI stored through the cache: cache-dma-stale: ${pic.width ?? pic} ${JSON.stringify(reports)}`);
  // a list {0x40 (the colour table from an address), end} built through a view and run by the engine
  const LUT = OUT + 0x4000, LIST = OUT + 0x8000, listRun = (view, flush, make = () => fresh(cfgc())) => {
    m = make();
    [0x40, (U(LUT) >>> 6), 0xff].forEach((v, k) => run(m, ST, view(LIST + 4 * k), v));
    if (flush) mem.strictCacheFlush();
    const e = m.devices.engine;
    e.write(0x18, U(LIST) >>> BOARD.engine.list_shift, 4, false); e.write(0x24, 1, 4, false);
    return e.lutValid && Object.keys(e.failures).length === 0;
  };
  const ran = listRun((a) => a, false);
  ok(ran && reports.length > 0 && reports.every((x) => x.kind === 'cache-dma-stale' && x.from.device === 'engine' && x.from.pc === ST) && reports[0].a === U(LIST), `a list built through the cached view and run by the OSD engine: cache-dma-stale: ${ran} ${JSON.stringify(reports)}`);
  const ranU = listRun(U, false), nU = reports.length, ranF = listRun((a) => a, true);
  ok(ranU && ranF && nU === 0 && reports.length === 0, `control: the list built through the uncached view, or flushed before the start, nothing reported: ${ranU} ${nU} ${ranF} ${JSON.stringify(reports)}`);
  const views = (x) => Object.entries(x.devices).filter(([, d]) => d.bus?.shown), had = [];
  const ranS = listRun((a) => a, false, () => { const x = fresh(cfgc()); had.push(...views(x).map(([n, d]) => [n, d.bus])); x.restore(x.snapshot()); return x; });
  ok(had.length > 0 && had.every(([n, v]) => m.devices[n].bus === v) && ranS && reports.length > 0 && reports.every((x) => x.kind === 'cache-dma-stale' && x.from.device === 'engine'), 'the devices keep their views of the bus over a snapshot and a restore');
  m = fresh(cfg());
  ok(Object.values(m.devices).every((d) => (d.bus ?? null) === null || d.bus === m.devices.bus), 'control: strict without the cache model leaves the devices on the bus itself');
  m = fresh(cfg());
  run(m, ST, OUT); run(m, LD, U(OUT)); run(m, ST, U(OUT + 0x200)); mem.strictCacheFlush();
  ok(reports.length === 0, `control: strict without the cache model, nothing reported: ${JSON.stringify(reports)}`);
  ok(throws(() => new DataCache({ kib: 8, ways: 3 }), /not a whole number of sets/), 'DataCache: a geometry with no whole number of sets refused');
  mem.setStrict(null);

  // the log, with ctx's pc set by hand (base B, a block of SIZE; a preload row's source at +0x8000..+0x9000 copied to
  // 0x61000000; a gap +0x20000..+0x30000 past section 1's end)
  const loads = { gaps: [{ lo: B + 0x20000, hi: B + 0x30000, n: 1, end: B + 0x20000, word: B + 0x100 }], unshown: [] };
  const r = strictRanges({ base: B, end: B + SIZE, preload: [[0x8000, 0x1000, 0x61000000]], loads });
  ok(r.stores.length === 1 && r.stores[0].lo === B && r.reads.length === 2 && r.reads[0].cls === 'init-read' && r.reads[1].cls === 'unloaded-read', `strictRanges: ${JSON.stringify(r)}`);
  const pc0 = mem.ctx.pc, ins0 = mem.ctx.insns, mdr0 = mem.ctx.mdr;
  let pc = 0;
  mem.ctx.pc = () => pc; mem.ctx.insns = () => 7; mem.ctx.mdr = () => 0x6000abcd;
  const code = (o) => 0x50000000 + o;
  try {
    const log = (allow, patchRanges = null, max) => {
      const l = new StrictLog({ model: 'T', allow: { T: allow }, ...(max ? { max } : {}) });
      l.arm({ rom, base: B, end: B + SIZE, preload: [[0x8000, 0x1000, 0x61000000]], loads, patchRanges });
      return l;
    };
    const L = log([]);
    pc = B + 0x100; L.report('store', B + 0x4000, 4, 'w', 1); L.report('store', B + 0x4004, 4, 'w', 2);
    pc = B + 0x104; L.report('store', (B + 0x20010 + 0x40000000) >>> 0, 1, 'w', 3);
    pc = B + 0x108; L.report('read', B + 0x8010, 4, 'r', 4);
    pc = B + 0x10c; L.report('read', B + 0x20020, 4, 'r', 5);
    pc = B + 0x110; L.report('misaligned', 0x6c000002, 4, 'r', 0);
    pc = B + 0x114; L.report('read', B + 0x9000, 4, 'r', 6);         // past the read ranges: not a site
    const d = L.doc(), by = Object.fromEntries(d.findings.map((s) => [s.disasm, s]));
    ok(d.findings.length === 5 && d.findings.every((s) => s.site === h8(B + Number(s.disasm) - code(0))), `five sites, each with its run-time site: ${JSON.stringify(d.findings)}`);
    ok(by[h8(code(0x100))]?.class === 'image-store' && by[h8(code(0x100))].n === 2 && by[h8(code(0x100))].addrs?.length === 2 && by[h8(code(0x100))].ret === '0x6000abcd' && by[h8(code(0x100))].insns === 7 && !by[h8(code(0x100))].where,
      `a site per pc, counted, in the code notation: ${JSON.stringify(by[h8(code(0x100))])}`);
    ok(by[h8(code(0x104))]?.class === 'image-store' && /in the gap past section 1's loaded end/.test(by[h8(code(0x104))].where), `a store in a gap (uncached view) named so: ${JSON.stringify(by[h8(code(0x104))])}`);
    ok(by[h8(code(0x108))]?.class === 'init-read' && by[h8(code(0x108))].where === 'copied to 0x61000010 at the boot', `init-read with its copy: ${JSON.stringify(by[h8(code(0x108))])}`);
    ok(by[h8(code(0x10c))]?.class === 'unloaded-read' && /past section 1's loaded end/.test(by[h8(code(0x10c))].where), `unloaded-read with its range: ${JSON.stringify(by[h8(code(0x10c))])}`);
    ok(by[h8(code(0x110))]?.class === 'misaligned', `misaligned: ${JSON.stringify(by[h8(code(0x110))])}`);
    const LC = new StrictLog({ model: 'T', allow: { T: [] }, cache: true });
    const armed = LC.arm({ rom, base: B, end: B + SIZE, dram: 0x4000000 });
    pc = B + 0x120; LC.report('cache-lost-write', 0x6c000000, 1, 'w', 0x44, 'written back at the flush over an uncached store\'s byte (memory 0x11)');
    const lc = LC.doc();
    ok(armed.cache?.model === LC.cache && armed.cache.lo === 0x60000000 && armed.cache.hi === 0x64000000 && lc.findings[0]?.class === 'cache-lost-write' && /at the flush/.test(lc.findings[0].where) && lc.cache?.kib === 8 && lc.cache.ways === 2,
      `the log with the cache model: its range, a cache class with its where, the model in the doc: ${JSON.stringify(lc)}`);
    pc = B + 0x124; LC.report('cache-dma-stale', 0xac000010, 1, 'r', 0x55, 'w', { device: 'engine', pc: B + 0x128, ret: B + 0x130 });
    LC.report('cache-dma-stale', 0xac000010, 1, 'r', 0x55, 'w', { device: 'vsc', pc: B + 0x128, ret: B + 0x130 });
    pc = B + 0x200; LC.report('cache-dma-stale', 0xac000020, 1, 'r', 0x55, 'w', { device: 'engine', pc: B + 0x128, ret: B + 0x130 });
    const ld = LC.doc().findings.slice(1);
    ok(ld.length === 2 && ld[0].disasm === h8(code(0x128)) && ld[0].device === 'engine' && ld[0].at === h8(code(0x124)) && ld[0].ret === h8(B + 0x130) && ld[0].n === 2 && ld[1].device === 'vsc' && / read by engine at 0xac000010 x2/.test(strictLine(LC.doc())),
      `cache-dma-stale in the log: the cached store's site, one per device, with the pc at the device's read: ${JSON.stringify(ld)} ${strictLine(LC.doc())}`);
    ok(throws(() => new StrictLog({ model: 'T', cache: true }).arm({ rom, base: B, end: B + SIZE }), /no DRAM size/) && !('cache' in log([]).doc()), 'the cache model needs the DRAM size; without it no cache in the doc');
    // each lab hook that answers CPU 0's cache flush itself writes the model's lines back: without that a device's next
    // read (S-NANDCTL's program) would be reported although the firmware flushed
    const lab = path.join(EMU, 'src/lab'), quiet = fs.readdirSync(lab).filter((x) => x.endsWith('.mjs')).flatMap((x) => fs.readFileSync(path.join(lab, x), 'utf8').split('lab.wrap(K_CFLUSH').slice(1)
      .map((s) => [x, s.slice(0, s.indexOf("'K-CFLUSH')"))])), dumb = quiet.filter(([, s]) => s.includes('h.finish(') && !s.includes('strictCacheFlush()')).map(([x]) => x);
    ok(quiet.length >= 4 && dumb.length === 0, `a K-CFLUSH answer that leaves the cache model as it is: ${dumb} (of ${quiet.map(([x]) => x)})`);
    const line = strictLine(d);
    ok(line.startsWith('strict: 5 new site(s): image-store at 0x50000100 to ') && line.includes('x2') && line.includes('init-read at 0x50000108 from'), `strictLine: ${line}`);
    // the allowlist: by pc, by address; its controls; patched bytes
    const E = { kind: 'image-store', at: [code(0x100), code(0x102)], why: 'test' }, A = { kind: 'image-store', addr: [B + 0x4000, B + 0x4008], why: 'test' };
    for (const [list, what] of [[[E], 'by pc'], [[A], 'by address']]) {
      const l = log(list);
      pc = B + 0x100; l.report('store', B + 0x4000, 4, 'w', 1); l.report('store', B + 0x4004, 4, 'w', 1);
      const x = l.doc();
      ok(x.findings.length === 0 && x.allowed.length === 1 && x.allowed[0].n === 2 && strictLine(x) === 'strict: no new site; 2 access(es) at stock sites allowed (src/fw/strict-allow.mjs)', `allowed ${what}: ${JSON.stringify(x)}`);
    }
    for (const [list, what] of [[[{ ...E, at: [code(0x102), code(0x104)] }], 'another pc'], [[{ ...E, kind: 'init-read' }], 'another kind'], [[{ ...A, addr: [B + 0x4004, B + 0x4008] }], 'an address range that misses']]) {
      const l = log(list);
      pc = B + 0x100; l.report('store', B + 0x4000, 4, 'w', 1);
      ok(l.doc().findings.length === 1, `control: an entry for ${what} does not allow the site: ${JSON.stringify(l.doc())}`);
    }
    const P = log([E], [[0x101, 1]]);
    pc = B + 0x100; P.report('store', B + 0x4000, 4, 'w', 1);           // the instruction at +0x100 (0xcb... with rom[0x100] = 0x60, 1 byte) misses +0x101
    pc = B + 0x101; P.report('store', B + 0x4000, 4, 'w', 1);
    const pd = P.doc();
    ok(pd.allowed[0]?.n === 1 && pd.findings.length === 1 && pd.findings[0].disasm === h8(code(0x101)) && pd.findings[0].patched === true, `a site on patched bytes reported despite an entry for it (${JSON.stringify(pd)})`);
    ok(allowed([E], 'image-store', code(0x100), B) === E && allowed([E], 'image-store', code(0x102), B) === null, 'allowed: the pc range is [lo, hi)');
    const C = log([], null, 2);
    for (let k = 0; k < 4; k++) { pc = B + 0x200 + k; C.report('store', B + 0x4000, 4, 'w', 0); }
    ok(C.doc().findings.length === 2 && C.doc().dropped === 2 && strictLine(C.doc()).endsWith('2 more site(s) not kept'), `the cap: ${JSON.stringify(C.doc())}`);
    // the rules on a synthetic stock block: the reset jump (imageBase), the palette setter at +0x1000, its table at
    // +0x2000 of a null row, two palettes at +0x3000 and +0x4000 (each its words, then its object) and a null row
    const pal = new Uint8Array(SIZE).fill(0xff), SET = 0x1000, TAB = 0x2000, W0 = 0x3000, W1 = 0x4000;
    pal.set([0xfc, 0xdc, ...le(B + 0xa5), 0xf0, 0xf4], 0x82);
    pal.set([0x1c, 0x54, 0xfc, 0xdd, ...le(B + TAB), 0xf3, 0x91, 0x1d, 0xf8, 0x25, 0x04, 0x55, 0xf3, 0xc5, 0xde, 0x00, 0x00], SET);
    pal.set([0, B + W0 + 0x400, B + W1 + 0x400, 0].flatMap(le), TAB);
    for (const w of [W0, W1]) pal.set([256, B + w].flatMap(le), w + 0x400);
    const ps = paletteSetter(pal);
    ok(ps.at === code(SET) && ps.store === code(SET + 15) && ps.table === B + TAB && JSON.stringify(ps.palettes) === JSON.stringify([[B + W0, B + W0 + 0x400], [B + W1, B + W1 + 0x400]]), `paletteSetter: ${JSON.stringify(ps)}`);
    const none = pal.slice(), two = pal.slice(), empty = pal.slice();
    none[SET + 16] = 0xc4; two.copyWithin(0x1800, SET, SET + 20); empty.set(le(0), TAB + 4);
    ok(paletteSetter(none) === null && stockRules(none).length === 0 && throws(() => paletteSetter(two), /2 palette setters/) && throws(() => paletteSetter(empty), /names no palette/), 'paletteSetter: none read as null, two refused, a table without a palette refused');
    const ruled = (ranges = null) => {
      const l = new StrictLog({ model: 'T' });
      l.arm({ rom: ranges ? pal.slice() : pal, base: B, end: B + SIZE, patchRanges: ranges, stock: ranges ? pal : null });
      return l;
    };
    const at = (l, o, to) => { pc = B + o; l.report('store', B + to, 4, 'w', 1); };
    const Q = ruled();
    at(Q, SET + 15, W0); at(Q, SET + 15, W1 + 0x3fc);
    ok(Q.doc().findings.length === 0 && Q.doc().allowed[0]?.n === 2, `the setter's store into its palettes allowed: ${JSON.stringify(Q.doc())}`);
    at(Q, SET + 15, W0 + 0x400); at(Q, SET + 11, W0); at(Q, 0x1100, W0);
    ok(Q.doc().findings.map((x) => `${x.disasm} ${x.addr}`).join() === [[SET + 15, W0 + 0x400], [SET + 11, W0], [0x1100, W0]].map(([o, a]) => `${h8(code(o))} ${h8(B + a)}`).join(),
      `control: past a palette's words, another instruction of the setter, and another function: each reported: ${JSON.stringify(Q.doc().findings)}`);
    const QP = ruled([[SET + 14, 3]]);
    at(QP, SET + 15, W0);
    ok(QP.doc().findings.length === 1 && QP.doc().findings[0].patched === true && QP.doc().allowed.length === 0, `control: the setter's store on patched bytes reported, into a palette too: ${JSON.stringify(QP.doc())}`);
    // the page item's edit at +0x5000 with its page's row at +0x6000 and the list at +0x6100: allowed into item 4 alone
    const pg = pal.slice(), PI = 0x5000, ROW = 0x6000, LIST = 0x6100;
    pg.set([0xa5, 67, 0xc9, 0x2e, 0x58, 0x04, 0xfa, 0xc8, 0x13, 0x27, 0xc9, 0x14, 0xf1, 0xec, 0xf0, 0x00, 0x2c, 0xc4, 0x00, 0xf8, 0x70, 0x22, 0xf1, 0xec, 0xf0, 0x00, 0x80, 0x04, 0xca, 0x0e,
      0xf1, 0xec, 0xf0, 0x00, 0x00, 0xf8, 0x70, 0x22, 0xf1, 0xec, 0xf0, 0x00, 0xf8, 0x70, 0x20], PI - 6);
    ok(throws(() => pageItem(pg), /no page row/), 'pageItem: the code without its page row refused');
    pg.set([67, B, 4, 0, B, B + LIST].flatMap(le), ROW); pg.set([0x00c00004, B, 0x00c40004, B, 0x00c50004].flatMap(le), LIST + 24);
    // the flush's loops: absent, both ways, one way alone, and a tag loop shorter than the purge loop
    const loops = (n, end) => [0xfc, 0xdc, 0, 0, 0xa0, 0x28, 0x04, 0x2e, n & 0xff, n >> 8, 0xdb, 0x7c, 0xfc, 0xdc, 0, 0, 0xa8, 0x28, 0x04, 0xfc, 0xdc, 0, 0, 0x90, 0x28, 0xfc, 0xcd, 0, 0, 0, 0x20, 0xdb, 0x64, 0x20, 0x10,
      0xfc, 0xd8, 0, end, 0x90, 0x28, 0xd4, 0xfc, 0xdc, 0, 0, 0x98, 0x28, 0xdb, 0x64, 0x20, 0x10, 0xfc, 0xd8, 0, end, 0x98, 0x28, 0xd4];
    const flushAt = (bytes) => { const x = pal.slice(); x.set(bytes, 0x7000); return dcacheFlush(x); };
    ok(dcacheFlush(pal) === null && JSON.stringify(flushAt(loops(1024, 0x10))) === JSON.stringify({ at: code(0x7000), ways: 2, kib: 8, line: 16 }) && flushAt(loops(2048, 0x20)).kib === 16
      && throws(() => flushAt(loops(1024, 0x10).slice(0, 12)), /one way alone/) && throws(() => flushAt(loops(2048, 0x10)), /do not cover/), 'dcacheFlush: none, 8 KiB, 16 KiB, one way alone and loops that differ refused');
    const G = new StrictLog({ model: 'T' });
    G.arm({ rom: pg, base: B, end: B + SIZE });
    at(G, PI + 13, LIST + 34); at(G, PI + 36, LIST + 32); at(G, PI + 13, LIST + 36); at(G, PI + 10, LIST + 34);
    ok(pageItem(pal) === null && G.doc().findings.map((x) => `${x.disasm} ${x.addr}`).join() === [[13, 36], [10, 34]].map(([o, a]) => `${h8(code(PI + o))} ${h8(B + LIST + a)}`).join(),
      `pageItem: its stores into item 4 allowed; past the item, and by another instruction, reported: ${JSON.stringify(G.doc())}`);
    // the opening's other form, which only clears (E145, E129, E132), over a list whose item 4 is 0; both forms: refused
    const pc0 = pal.slice(), CLEAR = [0xa5, 65, 0xc9, 0x1b, 0x58, 0x04, 0xfa, 0xc8, 0x12, 0x27, 0xc8, 0x02, 0xf1, 0xec, 0xf0, 0x00, 0x00, 0xf8, 0x70, 0x22, 0xf1, 0xec, 0xf0, 0x00, 0xf8, 0x70, 0x20, 0xca, 0x7d];
    pc0.set(CLEAR, PI - 6); pc0.set([65, B, 3, 0, B, B + LIST].flatMap(le), ROW); pc0.set([0x00c00004, B, 0, B, 0x00c50004].flatMap(le), LIST + 24);
    const G0 = new StrictLog({ model: 'T' });
    G0.arm({ rom: pc0, base: B, end: B + SIZE });
    at(G0, PI + 11, LIST + 34); at(G0, PI + 18, LIST + 32); at(G0, PI + 18, LIST + 28); at(G0, PI + 14, LIST + 34);
    const twice = pg.slice(); twice.set(CLEAR, PI + 0x100);
    ok(G0.doc().findings.map((x) => `${x.disasm} ${x.addr}`).join() === [[18, 28], [14, 34]].map(([o, a]) => `${h8(code(PI + o))} ${h8(B + LIST + a)}`).join() && throws(() => pageItem(twice), /both forms/),
      `pageItem: the form that only clears: its two stores into item 4 allowed, another item and another instruction reported: ${JSON.stringify(G0.doc())}`);
    // the span's end: a preload row's destination inside the file, and a patch's bytes past it
    const cut = (changed) => strictRanges({ base: B, end: B + SIZE, preload: [[0x8000, 0x100, B + 0x30000], [0x9000, 0x100, 0x61000000]], changed }).stores.map((x) => [x.lo - B, x.hi - B]);
    ok(JSON.stringify(cut(null)) === JSON.stringify([[0, 0x30000]]) && JSON.stringify(cut([[0x100, 4], [0x2fffe, 4], [0x38000, 8]])) === JSON.stringify([[0, 0x30000], [0x38000, 0x38008]]) &&
      JSON.stringify(cut([[0x300f0, 0x20]])) === JSON.stringify([[0, 0x30000], [0x30100, 0x30110]]),
      `strictRanges: the image ends at a preload row's destination inside it, a patch's bytes past it kept but for the row's copy (its .data: the firmware writes it): ${JSON.stringify(cut([[0x100, 4], [0x2fffe, 4], [0x38000, 8]]))}`);
  } finally { mem.ctx.pc = pc0; mem.ctx.insns = ins0; mem.ctx.mdr = mdr0; }
  // strictOn
  ok(strictOn('on', {}) && !strictOn('off', { OM_STRICT: '1' }) && strictOn(undefined, { OM_STRICT: '1' }) && strictOn(undefined, { OM_STRICT: 'on' }) && !strictOn(undefined, {}) && !strictOn(undefined, { OM_STRICT: '0' }),
    'strictOn: the option wins, else OM_STRICT 1 / on');
  ok(throws(() => strictOn('yes', {}), /strict yes: on, cache or off/), 'strictOn: an unknown value refused');
  ok(strictOn('cache', {}) && strictOn(undefined, { OM_STRICT: 'cache' }) && strictCache('cache', {}) && !strictCache('on', { OM_STRICT: 'cache' }) && strictCache(undefined, { OM_STRICT: 'cache' }) && !strictCache(undefined, { OM_STRICT: 'on' }),
    'strictCache: cache turns the mode on with the data-cache model; the option wins, else OM_STRICT=cache');
  // OM_STRICT in a host's env (checks/lib/env.mjs strictEnv, labEnv): the Simulator takes env.strict alone, so a host
  // that leaves it out runs without the mode. Controls: no OM_STRICT, none; a given strict wins. (The first log has the
  // process say it at its exit, after the suite's last line, which bin/test-all.mjs reads: taken off again)
  {
    const { strictEnv, labEnv } = await import('../checks/lib/env.mjs'), was = process.env.OM_STRICT, rom = new Uint8Array(4), got = {}, atExit = process.listeners('exit');
    try {
      for (const v of ['1', 'cache', '0']) { process.env.OM_STRICT = v; got[v] = [strictEnv().strict, labEnv({ rom }).strict]; }
      process.env.OM_STRICT = '1';
      got.given = labEnv({ rom, strict: 'off' }).strict;
      delete process.env.OM_STRICT;
      got.none = [strictEnv(), labEnv({ rom })].filter((e) => 'strict' in e).length;
    } finally {
      if (was === undefined) delete process.env.OM_STRICT; else process.env.OM_STRICT = was;
      for (const f of process.listeners('exit')) if (!atExit.includes(f)) process.removeListener('exit', f);
    }
    ok(got['1'].every((l) => l instanceof StrictLog && !l.cacheOpts) && got.cache.every((l) => l instanceof StrictLog && l.cacheOpts) && got['0'].every((l) => l === undefined) && got.given === 'off' && got.none === 0,
      `strictEnv, labEnv: a log under OM_STRICT 1 and cache alone, a given strict kept: ${got.none}`);
  }
  // the allowlist's shape
  const KINDS = new Set([...STRICT_CLASSES, ...STRICT_CACHE_CLASSES]);
  const shape = Object.entries(STRICT_ALLOW).flatMap(([model, list]) => list.filter((e) => !KINDS.has(e.kind) || (!e.at && !e.addr) || (e.at && !(e.at[0] < e.at[1])) || (e.addr && !(e.addr[0] < e.addr[1])) || !(e.why?.length > 8)).map((e) => `${model} ${JSON.stringify(e)}`));
  ok(shape.length === 0, `the allowlist's entries: ${shape.join('; ')}`);
  const plan = stockRuns();
  ok([...SESSION_MODELS, ...RULE_MODELS].every((m) => [0, 2, 3].every((i) => plan.some((r) => r.model === m && r.i === i)) && plan.some((r) => r.model === m && r.i === 3 && r.strict === 'cache')) && plan.length === 62,
    `the stock runs: every body the first script, movie mode and the menu walk, the walk under --strict cache (${plan.length} runs)`);
  ok(STOCK_SESSIONS[1].includes(IN_MENU) && scriptsOf('E139')[1].join(' ').includes(BEFORE_MENU) && scriptsOf('E143')[1].join(' ').includes(IN_MENU), 'the eye before the menu on E139, in it on E143');
  ok([...SESSION_MODELS, ...RULE_MODELS].every((m) => scriptsOf(m).length === 4 && scriptsOf(m).every((t) => !t.includes('MOVIE') && !t.includes('REC') && !(NO_EVF.has(m) && t.includes('eye'))))
    && scriptsOf('E147')[2].includes('switch:still_movie=1') && scriptsOf('E139')[2].includes('switch:mode_dial=2'), 'the stock scripts per model');
  return { checks, bad };
}

// bin/session.mjs in a child, asynchronously: {rc, sum, err}
function sessionAsync(model, args, tokens) {
  return new Promise((done) => {
    const c = spawn(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', model, ...args, ...tokens], { env: process.env });
    let o = '', e = '';
    c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; });
    c.on('close', (rc) => {
      let sum = null;
      try { sum = JSON.parse(o.trim().split('\n').pop()); } catch { /* reported by the caller */ }
      done({ rc, sum, err: e });
    });
  });
}

// bin/session.mjs in a child: the summary (the last stdout line) and stderr
function session(model, args, tokens) {
  const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', model, ...args, ...tokens], { encoding: 'utf8', env: process.env, maxBuffer: 64 << 20 });
  let sum = null;
  try { sum = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { /* reported by the caller */ }
  return { rc: r.status, sum, err: r.stderr };
}

// the stock main block (checks/lib/env.mjs ORIGINAL's), and an overlay of routines [[run-time address, bytes, label]]
// written over its 0xFF bytes
async function patcher() {
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const block = (model) => new Uint8Array(fs.readFileSync(path.join(EMU, '..', romPath(MODELS[model]))));   // the stock main block (checks/lib/env.mjs ORIGINAL's)
  const patchOf = (model, file, routines) => {
    const main = block(model), base = MODELS[model].image_base;
    const list = routines.map(([at, bytes, label]) => {
      const old = main.subarray(at - base, at - base + bytes.length);
      if (!old.every((x) => x === 0xff)) throw new Error(`${model} ${h8(at)}: not 0xFF in the stock block`);
      return { block: 0, offset: at - base, old: Buffer.from(old).toString('base64'), new: Buffer.from(bytes).toString('base64'), label };
    });
    fs.writeFileSync(file, JSON.stringify(list));
  };
  return { MODELS, block, patchOf };
}

// --strict cache on E143 (strictSession's part of the data-cache model; alone: --cache)
export async function strictCacheSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  // --strict cache under the default --cpu2 auto on E143: CPU 2 stood in, said so, the cache model in the doc, no new
  // site; its control, --cpu2 native asked for, is refused (src/lab/sim.mjs; bin/session.mjs has no --cpu2, so openSession)
  {
    const c = session('E143', ['--strict', 'cache', '--camapp', '1'], ['wait:1500', 's1']), st = c.sum?.strict;
    ok(c.rc === 0 && st?.cache && st.findings.length === 0 && /cpu2: stand-in \(--cpu2 auto under --strict cache/.test(c.err) && c.sum.stand_ins?.includes('S-CPU2'),
      `E143 --strict cache under --cpu2 auto: CPU 2 stood in and said, no new site: rc ${c.rc} ${st ? JSON.stringify({ cache: st.cache, findings: st.findings.length }) : 'no strict'} ${c.err.slice(-300)}`);
    const { openSession } = await import('../host/session.mjs');
    const was = process.env.OM_EMU_MODEL;
    process.env.OM_EMU_MODEL = 'E143';
    let n = null;
    try { n = (await openSession({ strict: 'cache', cpu2: 'native' })).failed; } catch (e) { n = { message: e.message }; } finally { if (was === undefined) delete process.env.OM_EMU_MODEL; else process.env.OM_EMU_MODEL = was; }
    ok(/strict cache: the data-cache model is CPU 0's/.test(n?.message ?? ''), `E143 --strict cache with --cpu2 native asked for: refused (${JSON.stringify(n)?.slice(0, 200)})`);
  }
  const { MODELS, patchOf } = await patcher();
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-strict-cache-' + process.pid), T = 0x60f28f00;   // section 6's 0xFF tail
  fs.mkdirSync(tmp, { recursive: true });
  try {
    // E143 --strict cache: a patched routine in the same tail stores 56 words, one a line, into a shown GUI buffer (row
    // 100 of 0xb7493000, pitch 1664, which the TFT's composite reads after S1, X) and has the OSD engine copy that row
    // to row 200, by a list built through the uncached view: through the cached view (reported, once, by its store),
    // with a call of the kernel's flush before the start (H-PATCHFLUSH), and through the uncached view (neither is)
    const row = (r) => 0x77493000 + 1664 * r, UN = 0x40000000, SRC = row(100), LISTAT = SRC + 1024 + UN, DE = MODELS.E143.image_base - 0x50000000;
    const fill = (a, v) => [0xfc, 0xcd, ...le(56), 0xfc, 0xdc, ...le(a), 0xfc, 0xcc, ...le(v), 0x60, 0x20, 0x10, 0x29, 0xff, 0xc9, 0xfb];   // mov 56,d1; mov a,a0; mov v,d0; mov d0,(a0); add 16,a0; add -1,d1; bne
    const word = (a, v) => [0xfc, 0xcc, ...le(v), 0xfc, 0x81, ...le(a)];                                                                // mov v,d0; mov d0,(a)
    const copy = [0x55000320, SRC << 3, 13 << 23 | 895 << 11, row(200) << 3, 13 << 23, 0xff].flatMap((v, k) => word(LISTAT + 4 * k, v));
    const start = [...copy, ...word(0x9bc00018, LISTAT >>> 4), ...word(0x9bc00024, 1), ...word(0x9bc00004, 1), 0xdf, 0x00, 0x04];       // the list, the start, its status cleared; ret [],4
    const D0 = T + 0x100 - start.length, routines = [[D0, start, 'copy']], dma = {};
    let p = T;
    for (const [name, view, flushed, v] of [['cached', 0, false, 0x5a5a5a5a], ['flushed', 0, true, 0x5b5b5b5b], ['uncached', UN, false, 0x5c5c5c5c]]) {
      const x = fill(SRC + view, v);
      if (flushed) x.push(0xdd, ...le(0x5004e68a + DE - (p + x.length)), 0xc0, 16);                                                   // call 0x5004e68a,[d2,d3],16 as its stock callers
      x.push(0xdc, ...le(D0 - (p + x.length)));
      routines.push([p, x, name]); dma[name] = p; p += x.length;
    }
    if (p > D0) throw new Error('the routines do not fit section 6\'s tail');
    const e143c = path.join(tmp, 'e143c.json');
    patchOf('E143', e143c, routines);
    const c = session('E143', ['--strict', 'cache', '--camapp', '1', '--patch', e143c], ['wait:1500', 's1', ...['uncached', 'flushed', 'cached'].flatMap((n) => [`call:${h8(dma[n])}:frame=0/4`, 'wait:17'])]);
    const cs = c.sum?.strict?.findings ?? [];
    ok(c.rc === 0 && cs.length === 1 && cs[0].class === 'cache-dma-stale' && cs[0].device === 'engine' && cs[0].addr === h8(SRC + UN) && cs[0].site === h8(dma.cached + 18) && cs[0].patched === true && c.sum.strict.cache.device_reads > 1000,
      `E143 a cached store into a shown buffer, not flushed before the OSD engine reads it (cache-dma-stale), and its controls, flushed and through the uncached view, reporting nothing: rc ${c.rc} ${JSON.stringify(cs)} ${c.rc ? c.err.slice(-300) : ''}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { checks, bad };
}

// the stock sessions: no new site, some accesses allowed (OM_STRICT_JOBS at once, default 4)
// (E143's under control camapp 1 but for the movie script: a recording there puts no file on the card, X)
export async function strictStock(part = null) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const models = partOf([...SESSION_MODELS, ...RULE_MODELS], part), runs = stockRuns().filter((r) => models.includes(r.model));
  const queue = [...runs], jobs = Math.max(1, Number(process.env.OM_STRICT_JOBS) || 4);
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) { const r = queue.shift(); r.s = await sessionAsync(r.model, ['--strict', r.strict, ...(r.model === 'E143' && r.i !== 2 ? ['--camapp', '1'] : [])], r.tokens); } }));
  for (const model of models) {
    let allowedN = 0;
    for (const { i, strict, s } of runs.filter((r) => r.model === model)) {
      const st = s.sum?.strict;
      allowedN += st?.allowed?.reduce((x, e) => x + (e.kind === 'image-store' ? e.n : 0), 0) ?? 0;
      ok(s.rc === 0 && st && st.findings.length === 0 && (strict === 'on' || st.cache?.device_reads > 0), `${model} stock session ${i + 1} with --strict ${strict}: rc ${s.rc}, ${st ? `${st.findings.length} new site(s) ${JSON.stringify(st.findings.slice(0, 4))}` : 'no strict in the summary'} ${s.rc ? s.err.slice(-300) : ''}`);
    }
    ok(allowedN > 0 === model in PALETTES, `${model}: the stock sessions' stores at allowed sites: ${allowedN} (the allowlist keeps them quiet)`);
  }
  return { checks, bad };
}
// bin/play.mjs with OM_STRICT=1: the status has the log, the start and the end say it; the control, without: no key
async function strictPlay(ok) {
  const { Play } = await import('../checks/lib/playhttp.mjs');
  for (const v of ['1', undefined]) {
    const env = { ...process.env, OM_STRICT: v };
    if (v === undefined) delete env.OM_STRICT;
    const pl = await Play.open(`strict-env-${v ?? 'off'}`, ['--idle', 'off', '--a15', 'on'], { env });
    let st = null;
    try { st = await pl.status(); } finally { await pl.close(); }
    const said = pl.lines.filter((l) => /^play: strict/.test(l));
    if (v) ok(Array.isArray(st?.strict?.findings) && said.length === 2 && /^play: strict: no new site/.test(said[1]), `play.mjs under OM_STRICT=1: ${JSON.stringify(st?.strict)?.slice(0, 200)}; ${said.join(' | ')}`);
    else ok(st && !('strict' in st) && said.length === 0, `play.mjs without OM_STRICT (control): no strict: ${said.join(' | ')}`);
  }
}
export async function strictSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  await strictPlay(ok);
  const { MODELS, block, patchOf } = await patcher();
  const cache = await strictCacheSession();
  checks += cache.checks; bad.push(...cache.bad);
  // a patch on E142: routines in section 1's 0xFF tail (0x602108ec..0x60211000, caduceus-ep7's section table; X here)
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-strict-' + process.pid);
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const LD = (a) => [0xfc, 0xa4, ...le(a), 0xdf, 0x00, 0x00];           // mov (abs32),d0; ret
    const SB = (a) => [0xfc, 0x82, ...le(a), 0xdf, 0x00, 0x00];           // movbu d0,(abs32); ret
    const R = 0x60210900;
    const e142 = path.join(tmp, 'e142.json');
    patchOf('E142', e142, [[R, LD(0x6025aa98), 'init word'], [R + 0x10, LD(0x61fc27d8), 'live copy'], [R + 0x20, SB(0x605b7400), 'section 3'], [R + 0x30, SB(0x6203c8ba), 'bss'], [R + 0x40, LD(0x601e356e), 'misaligned']]);
    // E144, E118 and E134: a patched routine in 0xFF bytes of the image storing into the image, with E118's control, a
    // store into the .bss in its file's padding, and, under --strict cache as its stock runs, a cached store there read
    // back through the uncached view (cache-uncached-stale); on E134 (its code is not compressed in the file, as
    // E144's is) also the palette setter patched to store through its table pointer (`mov d0,(a1)` in place of its
    // store, at the same address), and in a run of its own the stock setter called with entry 0x4000, past every palette
    const INTO = 0x60a00000, BSS = 0x61210000, SETTER = 0x50d17f60;
    for (const [model, at0] of [['E144', 0x6002fa00], ['E118', 0x60028100], ['E134', 0x60028100]]) {
      const main = block(model), base = MODELS[model].image_base, file = path.join(tmp, `${model}.json`), setter = SETTER + 15 - 0x50000000 + base;
      const routines = [[at0, SB(INTO)], ...(model === 'E118' ? [[at0 + 0x10, SB(BSS)], [at0 + 0x20, [0x2c, 0x5a, 0x5a, ...SB(BSS + 0x40).slice(0, 6), ...LD(BSS + 0x40 + 0x40000000)]]] : []), ...(model === 'E134' ? [[setter, [0x61, 0xcb]]] : [])];
      const old = (a, n) => main.subarray(a - base, a - base + n);
      ok(routines.every(([a, b]) => a === setter ? h8(old(a, 2)[0] << 8 | old(a, 2)[1]) === '0x0000f3c5' : old(a, b.length).every((x) => x === 0xff)), `${model}: the control's bytes in the stock block are padding, or the setter's store`);
      fs.writeFileSync(file, JSON.stringify(routines.map(([a, b], k) => ({ block: 0, offset: a - base, old: Buffer.from(old(a, b.length)).toString('base64'), new: Buffer.from(b).toString('base64'), label: `r${k}` }))));
      const calls = [`call:${h8(at0)}:frame=0/0`, ...(model === 'E118' ? [0x10, 0x20].map((o) => `call:${h8(at0 + o)}:frame=0/0`) : []), ...(model === 'E134' ? [`call:${h8(SETTER)}:d0=1,d1=0,a0=0`] : [])];
      const s = session(model, ['--strict', model === 'E118' ? 'cache' : 'on', '--patch', file], ['wait:500', ...calls]), f = s.sum?.strict?.findings ?? [];
      const one = f.find((x) => x.site === h8(at0));
      ok(s.rc === 0 && one?.class === 'image-store' && one.addr === h8(INTO) && one.patched === true, `${model}: a patched store into the image reported: rc ${s.rc} ${JSON.stringify(f).slice(0, 600)} ${s.rc ? s.err.slice(-300) : ''}`);
      const set = f.find((x) => x.disasm === h8(SETTER + 15));
      if (model === 'E134') ok(set?.patched === true && f.length === 2, `E134: a patched store in the palette setter reported: ${JSON.stringify(set)} of ${f.length}`);
      else if (model === 'E118') ok(f.length === 2 && f[1].class === 'cache-uncached-stale' && f[1].site === h8(at0 + 0x29) && f[1].addr === h8(BSS + 0x40 + 0x40000000) && f[1].patched === true, `E118: a cached store read back through the uncached view reported: ${JSON.stringify(f[1])}`);
      if (model !== 'E134') ok(f.length === (model === 'E118' ? 2 : 1), `${model}: nothing else reported${model === 'E118' ? `, its store into the .bss at ${h8(BSS)} in the file's padding among it` : ''} (${f.length} findings)`);
    }
    {
      const s = session('E134', ['--strict', 'on'], ['wait:500', `call:${h8(SETTER)}:d0=1,d1=0x4000,a0=0`]), f = s.sum?.strict?.findings ?? [];
      ok(s.rc === 0 && f.length === 1 && f[0].disasm === h8(SETTER + 15) && !f[0].patched, `E134: the stock setter called past its palettes reported: rc ${s.rc} ${JSON.stringify(f)} ${s.rc ? s.err.slice(-300) : ''}`);
    }
    const calls = [0, 0x10, 0x20, 0x30, 0x40].map((o) => `call:${h8(R + o)}:frame=0/0`);
    const s = session('E142', ['--strict', 'on', '--patch', e142], ['wait:1000', ...calls]);
    const sites = s.sum?.strict?.findings ?? [];
    const at = (o) => sites.find((x) => x.site === h8(R + o));
    ok(at(0)?.class === 'init-read' && at(0).addr === '0x6025aa98' && at(0).where === 'copied to 0x61fc27d8 at the boot' && at(0).patched === true, `E142 issue #48's read of the init word: ${JSON.stringify(at(0))}`);
    ok(at(0x20)?.class === 'image-store' && at(0x20).addr === '0x605b7400' && at(0x20).size === 1, `E142 a byte store into section 3's range: ${JSON.stringify(at(0x20))}`);
    ok(at(0x40)?.class === 'misaligned' && at(0x40).addr === '0x601e356e' && s.sum?.failed?.step === 6 && /fault 3/.test(s.sum.failed.message), `E142 a misaligned word load, reported and faulted: ${JSON.stringify(at(0x40))} ${JSON.stringify(s.sum?.failed)}`);
    ok(!at(0x10) && !at(0x30) && sites.length === 3, `E142 controls: the live copy's read and a .bss store report nothing (${sites.length} sites: ${sites.map((x) => x.site).join(' ')})`);
    ok(/strict: 3 new site\(s\): init-read at 0x501f08e0 \(patched bytes\)/.test(s.err), `E142 the stderr line: ${s.err.split('\n').find((l) => l.includes('strict:') && l.includes('site')) ?? s.err.slice(-300)}`);
    // E143: section 6's 0xFF tail (emu/test/test_sections.mjs SIX), a load past its loaded end 0x60f29000
    const e143 = path.join(tmp, 'e143.json'), T = 0x60f28f00;
    patchOf('E143', e143, [[T, LD(0x60f29100), 'gap'], [T + 0x10, LD(0x60f28f80), 'loaded']]);
    const g = session('E143', ['--strict', 'on', '--camapp', '1', '--patch', e143], ['wait:500', `call:${h8(T)}:frame=0/0`, `call:${h8(T + 0x10)}:frame=0/0`]);
    const gs = g.sum?.strict?.findings ?? [];
    ok(g.rc === 0 && gs.length === 1 && gs[0].class === 'unloaded-read' && gs[0].site === h8(T) && /past section 6's loaded end 0x60f29000/.test(gs[0].where),
      `E143 a load past section 6's loaded end (unloaded-read), and its control inside reporting nothing: rc ${g.rc} ${JSON.stringify(gs)} ${g.rc ? g.err.slice(-300) : ''}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await strictUnits();
  console.log(`strict mode units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  let fail = u.bad.length;
  const rules = await strictRules();
  console.log(`strict mode rules on ${rules.bodies} bodies: ${rules.checks - rules.bad.length}/${rules.checks}`);
  rules.bad.forEach((x) => console.log('  ', x));
  fail += rules.bad.length;
  for (const [what, part] of process.argv.includes('--session') ? [['stock sessions', strictStock], ['sessions', strictSession]] : process.argv.includes('--cache') ? [['sessions', strictCacheSession]] : []) {
    const s = await part();
    console.log(`strict mode ${what}: ${s.checks - s.bad.length}/${s.checks}`);
    s.bad.forEach((x) => console.log('  ', x));
    fail += s.bad.length;
  }
  process.exitCode = fail ? 1 : 0;
}
