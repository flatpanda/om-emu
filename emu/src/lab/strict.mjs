// The strict mode (--strict on, OM_STRICT=1; off by default): classes of CPU access that the lab runs as the
// code asks but that failed on cameras running modified firmware (caduceus-ep7 docs/FIRMWARE_GUIDE.md section 10,
// their report), reported per site (the accessing instruction's pc) through the patch audit's channel (the status's
// and the session summary's `strict`, beside `patch_audit`; strictLine for the hosts' stderr lines):
//   misaligned      a 16- or 32-bit data access off its alignment. The MN103 manual leaves its operation "not
//                   guaranteed" (docs/mn10300-isa-spec.md 2.5); the CPU core faults it (fault 3) and the session stops
//                   whether strict or not (emu/FIDELITY-NOTES.md 3.1). Strict adds the site record, so the stop shows
//                   in the same list as the other classes. caduceus-ep7's camera crashed on one (0x601e356c, E142)
//   image-store     a store into the main code block's run-time span [IMAGE_BASE, IMAGE_END), either DRAM view: the
//                   loaded code image (a gap the boot does not load included, named so), less the padding at its end
//                   that the build uses as RAM (the E118 family, strictRanges). caduceus-ep7's camera crashed
//                   on a byte store into section 3's range (their test 7a); their sweep of E142's absolute stores
//                   found none into the image (their report)
//   cave-store      a store into a range the patch made the boot load: a section's range from its stock end to the
//                   end its end word holds in the patched image, where the patch raised that word (caduceus-om3's
//                   section 6 on E147, 0xf5800 bytes, their report). Known with the stock image at hand
//                   (env.stockRom) whenever the build's section end words are read: from bootLoads in the loaded-ranges
//                   mode, or directly from fact sections.ends when --loaded is off. There the patch keeps its own
//                   variables, so these stores are one finding per range (ownRanges, the sites counted) and never take
//                   a stock-range image-store's place under the cap
//   init-read       a load from the source of a boot copy of image data to another address (src/fw/board.mjs preload:
//                   the E144 family's reset head copies, E142 among them; the lab makes them at the load, src/fw/
//                   expand.mjs relocate, so every CPU load of a source comes after its copy). caduceus-ep7's issue #48:
//                   their code read E142's init word 0x6025aa98 (preload row 2's source) where the boot had put it at
//                   0x61fc27d8, read 0 on the camera and jumped to pc 0
//   unloaded-read   in the loaded-ranges mode (S-STALERAM, --loaded), a load from a range the boot does not load or is
//                   not shown to load (src/fw/sections.mjs bootLoads' gaps and unshown): it reads S-STALERAM's fill,
//                   which the mode alone does not report (src/lab/patchaudit.mjs unloadedRuns)
// and four of operations that are risky by when or how they are done, each from a restart or freeze of an OM-5 II running
// modified firmware (their project's camera logs; what the lab shows is the operation, the link to the restart is I):
//   irq-held        CPU 0 ran HOLD_LIMIT_NS or longer without a point where it could take an interrupt (src/core/
//                   irqhold.mjs, an estimate: A-SLOWLOAD). A loader that read its table through the uncached view under
//                   the kernel lock held it 13.9 ms, measured on the camera
//   torn-code       an instruction decoded from the image whose bytes the CPU changed on both sides of a 16-byte line:
//                   the cache writes the two lines back one at a time, so a reader in between gets half of each. Bytes
//                   changed in the block itself (a flashed patch) are not such stores
//   cache-range     the range-invalidate routine (fact rule cacheRange) entered past its service, which refuses an
//                   address or a size that is not a multiple of 128, with such a range: the lines at its ends hold
//                   other data, whose cached stores are dropped
//   kind-swap       a store that changes a window mode's row in the display module's kind tables (fact rule kindTables)
//                   after the mode's start function was read there and before its end function was: the end function
//                   that then runs is not the started kind's. A photo being saved while a table changes is not covered
// With --strict cache (OM_STRICT=cache) also four classes of a data-cache model (src/core/dcache.mjs, A-DCACHE): the
// accesses where CPU 0's data cache would show the camera other bytes than the lab, code mixing the cached and uncached
// DRAM views without the maintenance the camera needs (emu/FIDELITY-NOTES.md 4.1). Every CPU RAM access then takes the
// slow paths, so a run is slower:
//   cache-stale-read      a cached load of bytes a CPU uncached store changed behind the line the cache holds
//   cache-lost-write      a dirty line's write-back (an eviction, K-CFLUSH) over bytes a CPU uncached store changed
//   cache-uncached-stale  an uncached load of bytes a cached store changed that only the cache holds yet
//   cache-dma-stale       a device's read (its DMA: the OSD engine, the VSC, the audio port, the image units) of such
//                         bytes: code that draws or builds a list through the cached view and starts the device without
//                         a flush. The site is the cached store's (its pc and MDR then); device names the reader, at
//                         the CPU's pc when it read: the store that started a device which reads at once (the OSD
//                         engine), else where the CPU was (the VSC's composite, a slot of the audio port)
// Stock firmware's own sites of these classes are an allowlist (src/fw/strict-allow.mjs: stockRules, read from the
// stock image by rule, and STRICT_ALLOW, by hand from stock sessions): a site in it is counted as allowed, not
// reported, unless its instruction lies on bytes a patch overlay changed (src/lab/patchaudit.mjs PatchRanges.code).
// Everything else is CPU accesses (src/core/mem.mjs setStrict): the lab's own reads and writes (stand-ins, the
// debugger) and the devices' writes never report.
import { ctx, dbgRead, U8, DRAM_OFF } from '../core/mem.mjs';
import { SECTIONS_E143 } from '../fw/facts-const.mjs';
import { FACTS } from '../fw/ports.mjs';
import { DataCache } from '../core/dcache.mjs';
import { IrqHold } from '../core/irqhold.mjs';
import { INSN_NS_DEFAULT } from '../dev/sched.mjs';
import { kindTables, KIND_ROWS } from '../fw/facts-ui.mjs';
import { STRICT_ALLOW, stockRules } from '../fw/strict-allow.mjs';
import { PatchRanges } from './patchaudit.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { u32 } from '../util/bytes.mjs';

// (0, no address, for a section the loader expands: its end word bounds no load, src/fw/facts.mjs sectionLoader)
const sectionEndsFor = (model) => {
  const f = model === 'E143' ? SECTIONS_E143 : FACTS[model]?.sections;
  return f?.ends.map((e, i) => (f.packed?.includes(i + 1) ? 0 : e)) ?? null;
};

const CODE = 0x50000000;
// the classes a finding names (its `class`)
export const STRICT_CLASSES = ['misaligned', 'image-store', 'cave-store', 'init-read', 'unloaded-read', 'irq-held', 'torn-code', 'cache-range', 'kind-swap'];
export const STRICT_CACHE_CLASSES = ['cache-stale-read', 'cache-lost-write', 'cache-uncached-stale', 'cache-dma-stale'];
export const CACHE_RANGE_ALIGN = 128;          // the invalidate service's own test of its address and size
const CODE_LINE = 16;                         // a cache line (src/core/dcache.mjs DCACHE_LINE)
export const STRICT_SITES_MAX = 256;           // distinct new sites kept per class; more are counted (dropped)

// The mode from an option value ('on', 'cache', 'off', true, false, undefined) and the environment's OM_STRICT ('1',
// 'on' or 'cache'): the option wins when given. strictCache: the mode with the data-cache model
export function strictOn(opt, environ = {}) {
  if (opt === true || opt === 'on' || opt === 'cache') return true;
  if (opt === false || opt === 'off') return false;
  if (opt !== undefined && opt !== null && opt !== 'auto') throw new Error(`strict ${opt}: on, cache or off`);
  return environ.OM_STRICT === '1' || environ.OM_STRICT === 'on' || environ.OM_STRICT === 'cache';
}
export function strictCache(opt, environ = {}) {
  if (opt !== undefined && opt !== null && opt !== 'auto') return opt === 'cache';
  return environ.OM_STRICT === 'cache';
}

// The ranges of a run (cached-view run-time addresses, [lo, hi)): stores, the block's span; reads, each preload row's
// source ({lo, hi, cls: 'init-read', dst}) and, with loads (src/lab/sim.mjs loadedRanges' result, or null), its gaps
// and unshown ranges ({lo, hi, cls: 'unloaded-read', range}).
// The span ends where the build's RAM starts: at the lowest address the reset head copies image data to (a preload
// row's), where that lies inside the block's file. So it does on the E118 family alone: the first row, the boot's own
// `.data`, goes to 0x61150fe0 on E118 and E120 and to 0x61170fe0 on E122 (the word loop at 0x50000126, 0x5000010b, D),
// inside the 0xFF padding that fills the file from its last loaded byte (0x6113f800, 0x6115f200) to 0x61480fe0 (X, a
// scan of the three blocks), and .bss follows it, written from the boot's first instructions on (E118 0x6120a540.., X).
// A patch's bytes past that point (changed, the overlay's [offset, length]) stay in the span, but for the copies of the
// preload rows: a patched .data byte is a variable there, which the firmware writes
export function strictRanges({ base, end, preload = [], loads = null, changed = null }) {
  const reads = preload.map(([file, len, dst]) => ({ lo: base + file, hi: base + file + len, cls: 'init-read', dst }));
  for (const g of [...(loads?.gaps ?? []), ...(loads?.unshown ?? [])]) {
    reads.push({ lo: g.lo, hi: g.hi, cls: 'unloaded-read', range: g.kind ? `not shown loaded (${g.kind})` : `past section ${g.n}'s loaded end ${h8(g.end)}` });
  }
  reads.sort((a, b) => (a.cls === b.cls ? a.lo - b.lo : a.cls === 'init-read' ? -1 : 1));   // a copy's source lies in a gap (E142's in section 1's): init-read names it
  const ram = Math.min(end, ...preload.map(([, , dst]) => dst).filter((dst) => dst > base));
  const stores = [{ lo: base >>> 0, hi: ram >>> 0 }];
  let past = (changed ?? []).map(([off, len]) => [Math.max(ram, base + off), Math.min(end, base + off + len)]);
  for (const [, len, dst] of preload) past = past.flatMap(([lo, hi]) => [[lo, Math.min(hi, dst)], [Math.max(lo, dst + len), hi]]);
  for (const [lo, hi] of past) if (lo < hi) stores.push({ lo, hi });
  return { stores, reads, gaps: loads ? [...loads.gaps, ...(loads.unshown ?? [])] : [] };
}

// The ranges a patch made the boot load (cave-store): loads, the patched image's (src/fw/sections.mjs bootLoads, or
// null), stock the stock run-time image (or null), base its run-time address; where loads is null (--loaded off), rom
// (the patched image) and ends (the section end words' run-time addresses, fact sections.ends, section 1 first) give
// the same check directly. Each section whose end word holds a higher end in the patched image than in the stock one
// gives [stock end, patched end) ({lo, hi, n, word, stock}); [] without stock or without either loads or (rom and
// ends).
export function ownRanges(loads, stock, base, rom = null, ends = null) {
  if (!stock) return [];
  const out = [];
  if (loads) {
    for (const s of loads.sections ?? []) {
      if (s.packed) continue;                          // expanded, not loaded up to an end word
      const o = s.word - base;
      if (o < 0 || o + 4 > stock.length) continue;
      const was = u32(stock, o);
      if (s.end > was) out.push({ lo: was, hi: s.end, n: s.n, word: s.word, stock: was });
    }
    return out;
  }
  if (!rom || !ends?.length) return out;
  const hi = base + rom.length;
  for (let i = 0; i < ends.length; i++) {
    const word = ends[i] >>> 0, o = word - base;
    if (o < 0 || o + 4 > stock.length || o + 4 > rom.length) continue;
    const was = u32(stock, o), now = u32(rom, o);
    if (now > was && was >= base && now <= hi) out.push({ lo: was, hi: now, n: i + 1, word, stock: was });
  }
  return out;
}

// The first of a model's allowlist entries ({kind, at: [lo, hi) code notation, addr: [lo, hi) run-time or addrs:
// several such, sorted, why}; at or addr absent: any) matching a site (kind, its code-notation pc, its run-time address
// in the cached view), or null
const inSorted = (list, a) => {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid][1] <= a) lo = mid + 1; else hi = mid; }   // the first that ends past a
  return lo < list.length && list[lo][0] <= a;
};
export function allowed(list, kind, at, addr) {
  for (const e of list ?? []) {
    if (e.kind !== kind) continue;
    if (e.at && (at < e.at[0] || at >= e.at[1])) continue;
    if (e.addr && (addr < e.addr[0] || addr >= e.addr[1])) continue;
    if (e.addrs && !inSorted(e.addrs, addr)) continue;
    return e;
  }
  return null;
}

// One run's strict log, across its sessions (a host makes one and passes it as env.strict: host/session.mjs, and for
// OM_STRICT checks/lib/env.mjs strictEnv in the other node hosts). arm() for each machine gives src/core/mem.mjs
// setStrict's config.
export class StrictLog {
  // cache: the data-cache model's options ({kib, ways}, src/core/dcache.mjs; true: its defaults), or null: none
  // allow: another allowlist by model than STRICT_ALLOW with the image's rules (stockRules, added by arm)
  constructor({ model, allow = null, max = STRICT_SITES_MAX, cache = null } = {}) {
    this.model = model; this.rules = allow === null; this.hand = (allow ?? STRICT_ALLOW)[model] ?? []; this.allow = this.hand; this.max = max;
    this.cacheOpts = cache === true ? {} : cache; this.cache = null;
    this.sites = new Map();          // `${kind}:${pc}` -> site record
    this.allowedCounts = new Map();  // allowlist entry -> accesses
    this.caves = new Map();          // own range's lo -> its cave-store finding (its sites in a Map by pc)
    this.perClass = new Map();       // class -> sites kept
    this.dropped = 0;
    this.r = null;
    this.hold = null;                // the machine's IrqHold
    this.written = new Map();        // a line of the image (run-time address >> 4) -> mask of its bytes CPU stores changed
    this.kinds = null; this.drawing = new Map();   // kindTables' result; mode -> the pc that read its start function
  }
  // rom: the run-time image in use, base / end the block's span, preload the board's rows, loads the loaded-ranges
  // mode's ranges (or null), patchRanges the overlay's changed [offset, length] (or null), stock the stock run-time
  // image (or null: no cave-store range), ends optional section end-word addresses when loads is null (default:
  // fact sections.ends for this.model), dram the cached
  // DRAM view's size (the data-cache model's range from 0x60000000). Each machine gets a new cache model, empty
  arm({ rom, base, end, preload = [], loads = null, patchRanges = null, stock = null, ends = null, dram = 0, nsPerInsn = INSN_NS_DEFAULT }) {
    const r = strictRanges({ base, end, preload, loads, changed: patchRanges });
    if (this.rules) this.allow = [...this.hand, ...stockRules(stock ?? rom)];
    const b = base >>> 0;
    this.r = { ...r, base: b, end: end >>> 0, patch: patchRanges ? new PatchRanges(patchRanges, rom, base) : null,
      own: patchRanges ? ownRanges(loads, stock, b, rom, ends ?? sectionEndsFor(this.model)) : [] };
    if (this.cacheOpts && !(dram > 0)) throw new Error('strict cache: no DRAM size to model');
    this.dram = dram; this.written.clear(); this.drawing.clear();
    this.kinds = kindTables(stock ?? rom, b);
    if (this.kinds !== null) this.r.reads.push({ lo: this.kinds.at, hi: this.kinds.end, cls: 'kind-table' });
    this.hold = new IrqHold({ nsPerInsn, report: (h) => this.held(h) });
    this.cache = this.cacheOpts ? new DataCache({ ...this.cacheOpts, report: (...x) => this.report(...x) }) : null;
    return { hold: this.hold, save: () => this.save(), back: (state) => this.back(state), fetch: (pc, len) => this.fetched(pc, len), stores: r.stores.map((x) => [x.lo, x.hi]), reads: this.r.reads.map((x) => [x.lo, x.hi]), report: (kind, a, w, dir, v) => this.report(kind, a, w, dir, v),
      ...(this.cache ? { cache: { model: this.cache, lo: 0x60000000, hi: (0x60000000 + dram) >>> 0 } } : {}) };
  }
  // what the watches follow of the machine's run, for its snapshot, and back at its restore (src/machine.mjs): the hold,
  // the image's changed bytes, the modes that draw, the cache's lines. The findings are the log's and stay
  save() {
    return { hold: this.hold.save(), written: new Map(this.written), drawing: new Map(this.drawing), cache: this.cache?.save() ?? null };
  }
  back({ hold, written, drawing, cache }) {
    this.hold.back(hold); this.written = new Map(written); this.drawing = new Map(drawing);
    if (cache !== null) this.cache.back(cache);
  }
  // src/core/mem.mjs's report: kind 'misaligned', 'store' or 'read'; a the access's address (either view). The data-
  // cache model's: kind one of STRICT_CACHE_CLASSES, with its where, and for cache-dma-stale from: {device, pc, ret} of
  // the cached store, which is then the site
  report(kind, a, w, dir, v, cacheWhere = null, from = null) {
    const c = a >= 0xA0000000 && a < 0xC0000000 ? (a - 0x40000000) >>> 0 : a >>> 0;
    let cls = kind === 'misaligned' ? 'misaligned' : kind === 'store' ? 'image-store' : STRICT_CACHE_CLASSES.includes(kind) ? kind : null, where = cacheWhere;
    if (kind === 'read') {
      const x = this.r.reads.find((g) => c >= g.lo && c < g.hi);
      if (!x) return;
      if (x.cls === 'kind-table') { this.kindRead(c); return; }
      cls = x.cls;
      where = x.cls === 'init-read' ? `copied to ${h8(x.dst + (c - x.lo))} at the boot` : x.range;
    } else if (kind === 'store') {
      this.changed(c, w, v);
      if (this.kinds !== null) this.kindWrite(c, a, w, v);
      const g = this.r.gaps.find((x) => c >= x.lo && c < x.hi);
      if (g) where = g.kind ? `in a range not shown loaded (${g.kind})` : `in the gap past section ${g.n}'s loaded end ${h8(g.end)}`;
      const own = g ? null : this.r.own.find((x) => c >= x.lo && c < x.hi);
      if (own) { this.cave(own, a, w, v, c); return; }
    }
    const pc = (from ? from.pc : ctx.pc()) >>> 0, more = { size: w, dir, value: h8(v), ret: h8(from ? from.ret : ctx.mdr()) };
    if (from) this.add(cls, pc, a, c, { ...more, device: from.device, at: h8(this.where(ctx.pc() >>> 0).at) }, where, pc, `${cls}:${pc}:${from.device}`);
    else this.add(cls, pc, a, c, more, where);
  }
  // one finding at pc of class cls: a the address it is about, c that address in the cached view (the allowlist's);
  // more, the record's fields; by, the pc whose bytes say whether a patch did it (default pc); key, what
  // makes it the same finding again
  add(cls, pc, a, c, more, where = null, by = pc, key = `${cls}:${pc}`) {
    const { at } = this.where(pc), { patched } = this.where(by);
    if (!patched) {
      const e = allowed(this.allow, cls, at, c);
      if (e) { this.allowedCounts.set(e, (this.allowedCounts.get(e) ?? 0) + 1); return null; }
    }
    const s = this.sites.get(key);
    if (s) { s.n += 1; if (!s.addrs.includes(h8(a)) && s.addrs.length < 8) s.addrs.push(h8(a)); return s; }
    const kept = this.perClass.get(cls) ?? 0;
    if (kept >= this.max) { this.dropped += 1; return null; }
    this.perClass.set(cls, kept + 1);
    const f = { class: cls, site: h8(pc), disasm: h8(at), addr: h8(a), addrs: [h8(a)], ...more,
      insns: ctx.insns(), n: 1, ...(where ? { where } : {}), ...(patched ? { patched: true } : {}) };
    this.sites.set(key, f);
    return f;
  }
  // irq-held: a hold of the limit or more (src/core/irqhold.mjs). One finding per holder (its three innermost
  // callers), its longest hold kept
  holdFields(h) {
    return { us: Math.round(h.ns / 1000), insns_held: h.insns, slow_loads: h.loads, ret: h8(h.ret), ...(h.end === undefined ? { open: true } : { end: h8(h.end) }) };
  }
  held(h) {
    const callers = this.callers(), by = [h.pc, h.ret, h.end, ...callers].find((x) => this.where(x).patched) ?? h.pc;
    if (!this.where(by).patched) {
      const e = callers.map((x) => allowed(this.allow, 'irq-held', this.where(x).at, x)).find((x) => x !== null);
      if (e) { this.allowedCounts.set(e, (this.allowedCounts.get(e) ?? 0) + 1); return; }
    }
    const fields = { ...this.holdFields(h), callers: callers.map((x) => h8(this.where(x).at)) };
    const f = this.add('irq-held', h.pc, h.pc, h.pc, fields, null, by, `irq-held:${h.pc}:${callers.slice(0, 3)}`);
    if (f !== null && fields.us > f.us) Object.assign(f, fields);
  }
  // who holds: the lock and unlock functions are everybody's, so the first return addresses on the stack that follow a
  // call instruction (call d16 / d32, calls d16 / d32 / (An)); an old one a frame left there can be among them (I)
  callers(max = 6, words = 64) {
    const out = [];
    const stack = dbgRead(ctx.sp() & ~3, 4 * words);
    if (stack === null) return out;                       // no memory there: none to name
    for (let o = 0; o < stack.length && out.length < max; o += 4) {
      const a = u32(stack, o);
      if (a - 0x60000000 < 16 || a >= 0x60000000 + this.dram) continue;
      const m = DRAM_OFF + (a - 0x60000000);
      if (U8[m - 7] === 0xdd || U8[m - 5] === 0xcd || (U8[m - 6] === 0xfc && U8[m - 5] === 0xff) || (U8[m - 4] === 0xfa && U8[m - 3] === 0xff)
        || (U8[m - 2] === 0xf0 && (U8[m - 1] & 0xfc) === 0xf0)) out.push(a);
    }
    return out;
  }
  // torn-code: before a CPU store into the image, its bytes that change; at a decode, both sides of a line changed
  changed(c, w, v) {
    if (U8 === null) return;                              // no machine made yet: no memory to compare with
    for (let b = 0; b < w; b++) {
      const x = c + b;
      if (U8[DRAM_OFF + (x - 0x60000000)] !== ((v >>> (8 * b)) & 0xff)) this.written.set(x >>> 4, (this.written.get(x >>> 4) ?? 0) | 1 << (x & 15));
    }
  }
  fetched(pc, len) {
    if (this.written.size === 0) return;
    const c = pc >= 0xA0000000 && pc < 0xC0000000 ? (pc - 0x40000000) >>> 0 : pc >>> 0, cut = (c | (CODE_LINE - 1)) + 1;
    if (cut >= c + len) return;
    const any = (lo, hi) => { for (let x = lo; x < hi; x++) if ((this.written.get(x >>> 4) ?? 0) & 1 << (x & 15)) return true; return false; };
    if (any(c, cut) && any(cut, c + len)) this.add('torn-code', pc >>> 0, cut, cut, { size: len, ret: h8(ctx.mdr()) }, `its ${len} bytes were stored over two cache lines`);
  }
  // cache-range: the range-invalidate routine entered with address a and size n, to return to ret (src/lab/menu.mjs)
  invalidate(a, n, ret) {
    if (a % CACHE_RANGE_ALIGN === 0 && n % CACHE_RANGE_ALIGN === 0) return;
    this.add('cache-range', ret, a, a, { size: n, ret: h8(ret) }, `an invalidate of ${n} bytes; the service takes multiples of ${CACHE_RANGE_ALIGN} alone`);
  }
  // kind-swap: the row (0 plane, 1 start, 2 frame, 3 frame data, 4 end) and the mode a table address holds
  kindAt(c) {
    const { at, end, modes } = this.kinds;
    if (c < at || c >= end) return null;
    const k = (c - at) >> 2;
    return { row: Math.floor(k / modes), mode: k % modes };
  }
  kindRead(c) {
    const k = this.kindAt(c);
    if (k.row === 1) this.drawing.set(k.mode, ctx.pc() >>> 0); else if (k.row === 4) this.drawing.delete(k.mode);
  }
  kindWrite(c, a, w, v) {
    const k = this.kindAt(c);
    if (k === null || !this.drawing.has(k.mode)) return;
    let same = true;
    for (let b = 0; b < w; b++) if (U8[DRAM_OFF + (c + b - 0x60000000)] !== ((v >>> (8 * b)) & 0xff)) same = false;
    if (!same) this.add('kind-swap', ctx.pc() >>> 0, a, c, { size: w, dir: 'w', value: h8(v), ret: h8(ctx.mdr()) }, `mode ${k.mode}'s ${KIND_ROWS[k.row]} changed while it draws (started from ${h8(this.drawing.get(k.mode))})`);
  }
  // the pc in the code notation (pcc the cached view's) and whether its instruction is on patched bytes
  where(pc) {
    const { base, end } = this.r;
    const pcc = pc >= 0xA0000000 && pc < 0xC0000000 ? (pc - 0x40000000) >>> 0 : pc;
    return { at: pcc >= base && pcc < end ? (pcc - base + CODE) >>> 0 : pc, patched: this.r.patch !== null && this.r.patch.code(pcc) !== null };
  }
  // a store into an own range (cave-store): one finding per range, the first and the last site, the sites by pc
  cave(own, a, w, v, c) {
    const pc = ctx.pc() >>> 0;
    let f = this.caves.get(own.lo);
    if (!f) {
      const { at } = this.where(pc);
      f = { class: 'cave-store', site: h8(pc), disasm: h8(at), addr: h8(a), size: w, dir: 'w', value: h8(v), ret: h8(ctx.mdr()), insns: ctx.insns(), n: 0,
        range: `${h8(own.lo)}..${h8(own.hi)}`, where: `section ${own.n}'s range from its stock end ${h8(own.stock)} to the end the patch's end word at ${h8(own.word)} holds`,
        bySite: new Map(), lo: c, hi: c, last: null };
      this.caves.set(own.lo, f);
      this.sites.set(`cave-store:${own.lo}`, f);
    }
    f.n += 1;
    if (c < f.lo) f.lo = c;
    if (c > f.hi) f.hi = c;
    let s = f.bySite.get(pc);
    if (!s) { const { at, patched } = this.where(pc); f.bySite.set(pc, s = { site: h8(pc), disasm: h8(at), addr: h8(a), size: w, patched }); }
    f.last = s;
  }
  // a cave-store finding as the doc gives it: sites, the distinct pcs; patched, those on patched bytes; stock_sites,
  // the others (at most 8, {site, disasm, addr, size}); span, the cached-view addresses stored; last, the last site;
  // digest, FNV-1a of the sorted lines "disasm addr size" of its sites (blind to the counts)
  caveDoc(f) {
    const { bySite, lo, hi, last, ...rest } = f;
    const all = [...bySite.values()], other = all.filter((s) => !s.patched);
    let x = 0x811c9dc5;
    for (const ch of all.map((s) => `${s.disasm} ${s.addr} ${s.size}`).sort().join('\n')) x = Math.imul(x ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    return { ...rest, sites: all.length, patched: all.length - other.length, stock_sites: other.slice(0, 8).map(({ patched, ...s }) => s),
      span: [h8(lo), h8(hi)], last: { site: last.site, disasm: last.disasm, addr: last.addr }, digest: x.toString(16).padStart(8, '0') };
  }
  // {findings: [...] in first-seen order, allowed: [{kind, at, why, n}], dropped}. A finding is the report shape the
  // patch audit's sec_ready shares (src/lab/secready.mjs secReadyReport): {class, site (the instruction's run-time
  // pc), disasm (its code notation), addr (the address accessed), ...}
  doc() {
    const span = (r) => (r ? `${h8(r[0])}..${h8(r[1])}` : 'any');
    const allowedList = [...this.allowedCounts].map(([e, n]) => ({ kind: e.kind, at: span(e.at), addr: span(e.addrs ? [e.addrs[0][0], e.addrs[e.addrs.length - 1][1]] : e.addr), why: e.why, n }));
    // a hold still open at the end (a freeze with interrupts off) is in this doc alone: the run may go on
    const o = this.hold?.open(ctx.insns()) ?? null, open = [];
    if (o !== null && o.ns >= this.hold.limitNs) { const { at } = this.where(o.pc); open.push({ class: 'irq-held', site: h8(o.pc), disasm: h8(at), addr: h8(o.pc), ...this.holdFields(o), insns: ctx.insns(), n: 1 }); }
    const long = this.hold?.longest ?? null;
    return { model: this.model, findings: [...[...this.sites.values()].map((s) => (s.class === 'cave-store' ? this.caveDoc(s) : (({ addrs, ...x }) => (addrs.length > 1 ? { ...x, addrs } : x))(s))), ...open], allowed: allowedList, dropped: this.dropped,
      ...(long ? { longest_hold: { site: h8(long.pc), end: h8(long.end), us: Math.round(long.ns / 1000) } } : {}),
      ...(this.cache ? { cache: { kib: this.cache.kib, ways: this.cache.ways, line: 16, ...this.cache.counts } } : {}) };
  }
}

// The doc as one line (the hosts' stderr)
export function strictLine(d) {
  const allowedN = d.allowed.reduce((x, e) => x + e.n, 0);
  const tail = `${allowedN ? `; ${allowedN} access(es) at stock sites allowed (src/fw/strict-allow.mjs)` : ''}${d.dropped ? `; ${d.dropped} more site(s) not kept` : ''}`;
  const f = d.findings;
  if (!f.length) return `strict: no new site${tail}`;
  const some = f.slice(0, 8).map((s) => s.class === 'cave-store'
    ? `cave-store into ${s.range} (${s.where}): ${s.sites} site(s) x${s.n}, first at ${s.disasm} to ${s.addr}, last at ${s.last.disasm} to ${s.last.addr}`
    : s.class === 'irq-held' ? `irq-held from ${s.disasm}${s.patched ? ' (patched bytes)' : ''} ${s.open ? 'and not ended' : `to ${s.end}`}: about ${s.us} us, ${s.insns_held} instructions and ${s.slow_loads} uncached loads${s.n > 1 ? ` x${s.n}` : ''}, held by ${s.callers?.slice(0, 3).join(' < ') || s.ret}`
    : `${s.class} at ${s.disasm}${s.patched ? ' (patched bytes)' : ''} ${s.device ? `read by ${s.device} at` : s.dir === 'w' ? 'to' : s.dir === 'r' ? 'from' : 'on'} ${s.addr}${s.n > 1 ? ` x${s.n}` : ''}${s.where ? ` (${s.where})` : ''}, ret ${s.ret}`);
  return `strict: ${f.length} new site(s): ${some.join('; ')}${f.length > 8 ? `; and ${f.length - 8} more` : ''}${tail}`;
}
