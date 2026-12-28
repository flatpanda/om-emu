// Guest memory of the OM-Emu machine: the board's address map (machine.mjs) (RAM, ROM, ROM
// devices, MMIO, the lab stub below 0x80000000..0x9FFFFFFF, unassigned elsewhere), with the access rules of the CPU's
// load/store (alignment fault 3, flash-view store fault 2, bus error fault 2) and of the debugger's access
// (reads go to the device with the debugger requester id, writes store into RAM, ROM and ROM devices and skip
// everything else).
//
// One machine per realm: the state is module-level and initMemory() replaces all of it. The ArrayBuffer itself is
// allocated once per realm, at the size of the largest machine (BUF_SIZE), and reused: initMemory() zeroes every
// 64 KiB physical page the previous machine may have written and resets every map, so a new machine starts from the same
// bytes as on a never-used buffer. A page counts as written (DIRTY) when a ROM-device window is allocated on it, on a
// debugger or DMA write into it, on a slow-path CPU store, and when a RAM page's fast CPU store path is enabled: a whole
// RAM page starts with its store entry WP off (-1) and the first CPU store to it takes the slow path, which marks the
// page and enables WP (same result: ramWrite is the fast path's store). Zeroing only those pages keeps never-touched
// pages uncommitted (a fill of the whole buffer commits all 432 MiB).

import { assume, A_FLASHRAM, A_LVFETCH } from './cpufaults.mjs';

export class Fault {                 // a CPU fault, thrown inside an instruction
  constructor(code, addr) { this.code = code; this.addr = addr >>> 0; }
}
export const BUS = Object.freeze({ bus: true });   // thrown by a device handler: MEMTX_ERROR
export class Unported extends Error {              // a device path not ported (yet): host-side abort
  constructor(what) { super(`unported: ${what}`); this.name = 'Unported'; }
}

export const K_RAM = 1, K_ROM = 2, K_ROMD = 3, K_MMIO = 4;
export const LOW_OFF = 0, LOW_SIZE = 0x40000;
export const ROM_OFF = 0x40000, ROM_SIZE = 0x2000000;
export const DRAM_OFF = 0x2040000;

// The physical memory and the CPU core's tables are one WebAssembly.Memory of fixed size (its pages are committed as they
// are touched), so that wcore.mjs's loop reaches both: [0, BUF_SIZE) is the guest's, the tables follow (table()).
const WIN_SPACE = 0x1000000;         // room for the ROM-device windows (VSC output 8 MiB, stub window 1 MiB, ...)
export const DRAM_MAX = 512 << 20;    // the largest machine's DRAM (src/fw/board.mjs dram_size)
export const BUF_SIZE = DRAM_OFF + DRAM_MAX + WIN_SPACE;
const TABLES = 32 << 20;
export const WMEM = new WebAssembly.Memory({ initial: (BUF_SIZE + TABLES) >>> 16, maximum: (BUF_SIZE + TABLES) >>> 16 });
export const PAGES64 = (BUF_SIZE + TABLES) >>> 16;
let tableNext = BUF_SIZE;
export function table(Type, n) {
  const v = new Type(WMEM.buffer, tableNext, n);
  tableNext += (v.byteLength + 63) & ~63;
  if (tableNext > BUF_SIZE + TABLES) throw new Error('mem.mjs: the table space is exhausted');
  return v;
}
export let buf = null, U8 = null, U16 = null, I32 = null;
export let TOTAL = 0, DRAM_SIZE = 0;
export const RP = table(Int32Array, 65536), WP = table(Int32Array, 65536);   // 64 KiB page -> physical offset or -1
// A RAM region smaller than a 64 KiB page has no page entry, so each access takes slowLd / slowSt. partRegion() names one
// (the on-chip SRAM, which the kernel's tables make the busiest of all) for wcore.mjs's loop: [0] its base, [1] the
// bytes a load may take there and [2] a store, 0 for none, [3] what its addresses add to be physical offsets.
export const PART = table(Int32Array, 4);
let PARTR = null;
// The hardware semaphores' bytes (machine.mjs isc: one byte register per group, stride apart, that holds what was stored),
// for the loop's bit operations on them, which the kernel takes and gives each of its locks with. LOCK: [0] whether the
// time an access commits first (ctx.io) can wait for the slice's end (src/dev/sched.mjs), [1] the registers' base, [2]
// the bytes they span, 0 where an access has to be seen (the MMIO trace, a watched page, the interrupt-hold watch),
// [3] the stride - 1 and [4] its shift. LOCKS: the bytes.
export const LOCK = table(Int32Array, 5), LOCKS = table(Uint8Array, 64);
let lockSpan = 0, CORE0 = true;                                         // CORE0: core 0 runs (runningCore)
export function runningCore(n) { CORE0 = n === 0; lockSeen(); }             // src/core/cores.mjs select
export function lockRegion(base, groups, stride) {
  if (groups > LOCKS.length || stride !== 1 << (31 - Math.clz32(stride)) || base >>> 16 !== (base + groups * stride - 1) >>> 16) throw new RangeError(`lockRegion: ${groups} groups ${stride} apart`);
  lockSpan = groups * stride;
  LOCK[0] = 1; LOCK[1] = base; LOCK[3] = stride - 1; LOCK[4] = 31 - Math.clz32(stride);
  lockSeen();
  return LOCKS.subarray(0, groups).fill(0);
}
function lockSeen() { LOCK[2] = (MT !== null && !(MTO && CORE0)) || SLOW !== null || WPG[LOCK[1] >>> 16] !== 0 ? 0 : lockSpan; }
const WPL = new Int32Array(65536);                                      // RAM page -> its WP offset, enabled lazily
let DIRTY = null;                                                        // 64 KiB physical page possibly written
let ROM_PG = null, WRIT_PG = null, ROM_MUT = null;                       // read-only K_ROM pages, writable pages, mutated K_ROM pages
const romOrig = new Map();                                               // physical page -> pre-mutation 64 KiB ROM image (lazy on dbgWrite)
export function markDirty(o, len) { if (len > 0) for (let p = o >>> 16; p <= (o + len - 1) >>> 16; p++) DIRTY[p] = 1; }
function markWritable(o, len) {
  if (len <= 0) return;
  for (let p = o >>> 16; p <= (o + len - 1) >>> 16; p++) {
    WRIT_PG[p] = 1;
    if (ROM_PG[p] !== 0) {
      if (DIRTY[p] !== 0 && !romOrig.has(p)) romOrig.set(p, U8.slice(p << 16, (p + 1) << 16));
      ROM_PG[p] = 0;
      ROM_MUT[p] = 1;
    }
  }
}
function touchRomMut(o, len) {
  if (len <= 0) return;
  for (let p = o >>> 16; p <= (o + len - 1) >>> 16; p++) {
    if (ROM_PG[p] !== 0 && ROM_MUT[p] === 0) {
      if (DIRTY[p] !== 0 && !romOrig.has(p)) romOrig.set(p, U8.slice(p << 16, (p + 1) << 16));
      ROM_MUT[p] = 1;
    }
  }
}
let PAGES = new Array(65536).fill(null);                                // 64 KiB page -> regions overlapping it
export const CODEPG = table(Uint8Array, (BUF_SIZE >>> 12) + 1);           // 4 KiB physical page holds decoded code
let winNext = 0;
let stub = null;                                                         // the lab stub (src/dev/stub.mjs)
let smcHook = (o) => {};
export function setSmcHook(f) { smcHook = f; }
export const ctx = { pc: () => 0, insns: () => 0, mdr: () => 0, sp: () => 0, io: null, core: null }; // current_cpu pc / insns / MDR / SP for device logs, strict;
// io: called at each CPU device access before the device sees it (the machine's time option, src/dev/sched.mjs sync);
// core: the running core's number for a watchpoint's record, null on a machine without the cores option
// ---- debug hooks (src/debug/, machine.mjs): off unless a debugger installs them, and tested only on slow paths.
// MT, the MMIO trace: MT(dir 0 read / 1 write, addr, value, size, region name, cpu 0 (the CPU) / -1 (the debugger), err).
// The memory_region_ops_read/write lines: a read after the device returned (a bus error with value
// 0), a write before the device takes it, only for regions accessed as I/O
// (devices, the lab stub, ROM-device writes; never RAM, ROM, ROM-device reads, unassigned memory or debugger writes).
// MTO: the trace ignores core 0's accesses (the lab's logs of the other cores), so the loop may do those it can itself.
let MT = null, MTO = false;
export function setMmioTrace(f, others = false) { MT = f; MTO = others; lockSeen(); }
// Watchpoints, per CPU virtual address as GDB's (0x6xxxxxxx and its uncached alias 0xAxxxxxxx are separate
// ranges): a 64 KiB page holding a watched byte loses its RP/WP fast entries (WPG), so only slowLd/slowSt see it and
// check it (WON). Only CPU data accesses hit; debugger accesses, device-side accesses and code fetches never do. A
// 'stop' entry records the first hit in WHIT and calls WHOOK.stop() (the machine sets S.kick inside a continue, and in
// another core's turn, which ends there: src/core/cores.mjs); a 'log' entry calls WHOOK.log(record) and touches nothing
// else. Record: {id, kind, addr (the access), hit (the reported address: the watchpoint's start), size, dir 'r'/'w',
// value, pc, insns, core (with the cores option: the core that made the access, whose pc and insns these are)}.
let WON = false, WL = [];
const WPG = new Uint8Array(65536);
export let WHIT = null;
let WHOOK = { stop() {}, log() {} };
export function clearWatchHit() { WHIT = null; }
// list: [{id, lo, hi (exclusive), kind: 1 read, 2 write, 3 access, stop: bool}]
export function setWatchpoints(list, hooks = WHOOK) {
  for (let p = 0; p < 65536; p++) if (WPG[p] !== 0) { WPG[p] = 0; restorePage(p); }
  WL = list.map((r) => ({ id: r.id, lo: r.lo, hi: r.hi, kind: r.kind, stop: !!r.stop }));
  WON = WL.length > 0; WHOOK = hooks; WHIT = null;
  for (const r of WL) for (let p = Math.floor(r.lo / 65536); p <= Math.floor((r.hi - 1) / 65536) && p < 65536; p++) WPG[p] = 1;
  maskWatchedPages();
}
function maskWatchedPages() {
  if (WON) for (let p = 0; p < 65536; p++) if (WPG[p] !== 0) { RP[p] = -1; WP[p] = -1; }
  if (SON) for (let p = 0; p < 65536; p++) { if (SPR[p] !== 0) RP[p] = -1; if (SPW[p] !== 0) WP[p] = -1; }
  partSizes(); lockSeen();
}
// The part region's fast accesses are off where slowLd / slowSt has more to do there: a watched page, a strict range on
// it, the data-cache model (it is shown every RAM access).
function partSizes() {
  if (PARTR === null) { PART.fill(0); return; }
  const p = PARTR.base >>> 16, off = WPG[p] !== 0 || SDC !== null;
  PART[0] = PARTR.base; PART[1] = off || SPR[p] !== 0 ? 0 : PARTR.size; PART[2] = off || SPW[p] !== 0 ? 0 : PARTR.size; PART[3] = PARTR.off - PARTR.base;
}
// r: a K_RAM region (addRegion) of whole 4 KiB pages inside one 64 KiB page, its physical pages marked DIRTY and
// writable already (allocWindow), as a store of the loop marks nothing
export function partRegion(r) {
  if (r.kind !== K_RAM || ((r.base | r.size | r.off) & 0xfff) !== 0 || r.base >>> 16 !== (r.end - 1) >>> 16) throw new RangeError(`partRegion: ${r.name}: not RAM of whole 4 KiB pages in one 64 KiB page`);
  if (DIRTY[r.off >>> 16] === 0 || WRIT_PG[r.off >>> 16] === 0) throw new RangeError(`partRegion: ${r.name}: its physical page is not a window's`);
  PARTR = r;
  partSizes();
}
function restorePage(p) {             // addRegion's fast entries for a page (its RAM store entry stays lazy)
  RP[p] = -1; WP[p] = -1;
  const list = PAGES[p];
  if (list !== null) for (const r of list) if (r.base <= p * 0x10000 && r.end >= (p + 1) * 0x10000 && r.kind !== K_MMIO) RP[p] = r.off + (p * 0x10000 - r.base);
}
// The entries are checked last first: of overlapping watchpoints set in list order the last one set reports the hit.
function watchCheck(a, w, dir, v) {
  a >>>= 0;
  for (let i = WL.length - 1; i >= 0; i--) {
    const r = WL[i];
    if ((r.kind & (dir + 1)) !== 0 && a < r.hi && a + w > r.lo) {
      const rec = { id: r.id, kind: r.kind, addr: a, hit: r.lo, size: w, dir: dir ? 'w' : 'r', value: v >>> 0, pc: ctx.pc() >>> 0, insns: ctx.insns(), ...(ctx.core !== null ? { core: ctx.core() } : {}) };
      if (!r.stop) WHOOK.log(rec);
      else if (WHIT === null) { WHIT = rec; WHOOK.stop(); }
    }
  }
}
// ---- strict mode (src/lab/strict.mjs, --strict): off unless setStrict installs it, and tested only on slow paths, as
// the watchpoints are. Two kinds of range, by CPU virtual address in the cached DRAM view (the uncached alias
// +0x40000000 is the same range): stores, whose 64 KiB pages keep their fast store entry off (SPW), so every CPU store
// there takes slowSt; reads, whose pages keep their fast read entry off (SPR), so every CPU load there takes slowLd
// (code fetches still read them, through codePhys). A CPU store into a store range or a load from a read range calls
// SREP(kind, addr, size, dir, value); so does a misaligned 16/32-bit access (kind 'misaligned'), just before its fault
// 3, which stays. Debugger, DMA and device accesses never report. Off (SON false): no page is masked and the only cost
// is the SON test on the slow paths and in the misalignment faults' branches. With a data-cache model (cfg.cache,
// --strict cache: src/core/dcache.mjs) every page of both DRAM views keeps both fast entries off and every CPU RAM
// load and store is shown to the model before it reads or writes memory.
// cfg.slowLoad (the interrupt-hold watch, src/core/irqhold.mjs): called at each CPU load the data cache cannot serve, from
// the uncached DRAM view (whose pages keep their fast read entry off), a device or the lab stub.
let SON = false, SSTORE = [], SREAD = [], SREP = null, SDC = null, SLOW = null;
const SPW = new Uint8Array(65536), SPR = new Uint8Array(65536);
// cfg: {stores: [[lo, hi)], reads: [[lo, hi)], report(kind, addr, size, dir, value), cache: {model, lo, hi} (the data
// cache's model and the cached view's DRAM [lo, hi); absent: none)} (cached-view addresses), or null
export function setStrict(cfg) {
  for (let p = 0; p < 65536; p++) if (SPW[p] !== 0 || SPR[p] !== 0) { SPW[p] = 0; SPR[p] = 0; if (WPG[p] === 0) restorePage(p); }
  SON = cfg !== null; SREP = cfg?.report ?? null;
  SSTORE = (cfg?.stores ?? []).map(([lo, hi]) => [lo >>> 0, hi >>> 0]);
  SREAD = (cfg?.reads ?? []).map(([lo, hi]) => [lo >>> 0, hi >>> 0]);
  const mark = (list, pg) => {
    for (const [lo, hi] of list) {
      if (lo >= hi) continue;
      for (const d of [0, 0x40000000]) for (let p = (lo + d) >>> 16; p <= (hi - 1 + d) >>> 16 && p < 65536; p++) pg[p] = 1;
    }
  };
  mark(SSTORE, SPW); mark(SREAD, SPR);
  SLOW = cfg?.slowLoad ?? null;
  if (SLOW !== null) for (let p = 0xA000; p < 0xC000; p++) SPR[p] = 1;
  SDC = cfg?.cache?.model ?? null;
  if (SDC !== null) {
    SDC.attach(U8, DRAM_OFF);
    mark([[cfg.cache.lo, cfg.cache.hi]], SPW); mark([[cfg.cache.lo, cfg.cache.hi]], SPR);
  }
  maskWatchedPages();
}
// K-CFLUSH's write-back and invalidate in the strict mode's data-cache model (src/lab/menu.mjs); without one, nothing
export function strictCacheFlush() { if (SDC !== null) SDC.flush(); }
// K-CRANGE's, of n bytes from the cached address a: op 'clean', 'cleanInvalidate' or 'invalidate'
export function strictCacheRange(op, a, n) { if (SDC !== null) SDC.range(op, a, n); }
const inList = (list, a) => {
  if (a >= 0xA0000000 && a < 0xC0000000) a -= 0x40000000;
  for (let i = 0; i < list.length; i++) if (a < list[i][1] && a >= list[i][0]) return true;
  return false;
};
function strictMisaligned(a, w, dir) { if (SON) SREP('misaligned', a >>> 0, w, dir, 0); }

// The CPU's I/O accesses (a device, the lab stub or a ROM device's write) call the machine's io hook.
function ioAccess() { if (ctx.io !== null) ctx.io(); }
// For a device on a region marked ram (the bus window, whose backed ranges are RAM): an access the device
// treats as I/O (an unbacked bus range) marks itself.
export function ioMark() { ioAccess(); }
// The CPU's stores into a 4 KiB page with decoded code: the decode cache's invalidation (smcHook, precise SMC).
function cpuStore(o) { smcHook(o); }

export function initMemory(dramBytes) {
  DRAM_SIZE = dramBytes;
  TOTAL = DRAM_OFF + dramBytes + WIN_SPACE;
  if (buf === null) {
    buf = WMEM.buffer;
    U8 = new Uint8Array(buf, 0, BUF_SIZE); U16 = new Uint16Array(buf, 0, BUF_SIZE >>> 1); I32 = new Int32Array(buf, 0, BUF_SIZE >>> 2);
    DIRTY = new Uint8Array(BUF_SIZE >>> 16);
    ROM_PG = new Uint8Array(BUF_SIZE >>> 16);
    WRIT_PG = new Uint8Array(BUF_SIZE >>> 16);
    ROM_MUT = new Uint8Array(BUF_SIZE >>> 16);
  } else {
    for (let p = 0; p < DIRTY.length; p++) if (DIRTY[p] !== 0) { U8.fill(0, p << 16, (p + 1) << 16); DIRTY[p] = 0; }
    ROM_PG.fill(0); WRIT_PG.fill(0); ROM_MUT.fill(0);
  }
  romOrig.clear();
  RP.fill(-1); WP.fill(-1); WPL.fill(-1);
  PAGES = new Array(65536).fill(null);
  MT = null; MTO = false; CORE0 = true; WON = false; WL = []; WPG.fill(0); WHIT = null; WHOOK = { stop() {}, log() {} };
  SON = false; SSTORE = []; SREAD = []; SREP = null; SPW.fill(0); SPR.fill(0); SDC = null; SLOW = null;
  PARTR = null; PART.fill(0); lockSpan = 0; LOCK.fill(0);
  CODEPG.fill(0);
  winNext = DRAM_OFF + dramBytes;
  stub = null;
  LV.pc = -1; LV.n = -1;
}
// Physical space for a ROM device's RAM (64 KiB aligned, so a window of whole pages maps for CPU reads).
export function allocWindow(size) {
  const off = winNext;
  winNext += (size + 0xffff) & ~0xffff;
  if (winNext > TOTAL) throw new Error('window space exhausted');
  markWritable(off, size);
  markDirty(off, size);                 // device views write here at any time
  return off;
}
export function setStub(s) { stub = s; }

// A region: { base, size, kind, off (RAM-like: physical offset), dev (MMIO: read/write; ROMD: romdWrite) }.
// Three rules, each a RangeError here before anything is mapped:
// - a RAM-like region's offset is the base's modulo 4: the halfword and word views index the buffer by offset >> 1 and
//   offset >> 2, so any other offset gives a word access other bytes than the four byte accesses at its address;
// - a RAM-like region lies inside this machine's physical space [0, TOTAL): the code-page marks and a snapshot's layout
//   are TOTAL's, and past the buffer a store is dropped and a load is not a number;
// - no address of it is another region's in the current page table: the fast path would take the last one added and
//   the slow path, the debugger and the code fetch the first. (Two regions on one physical range are fine: the DRAM's
//   two views. remapPages and a core's own pages clear their pages first.)
export function addRegion(r) {
  r.base >>>= 0;
  r.end = r.base + r.size;
  const what = () => `addRegion: ${r.name ?? 'a region'} at 0x${r.base.toString(16).padStart(8, '0')}+0x${r.size.toString(16)}`;
  if (r.kind !== K_MMIO) {
    if (!Number.isInteger(r.off) || ((r.off - r.base) & 3) !== 0) throw new RangeError(`${what()}: the physical offset ${r.off} is not the base's modulo 4 (the word views would not show the bytes' words)`);
    if (r.off < 0 || r.off + r.size > TOTAL) throw new RangeError(`${what()}: the physical range ${r.off}+${r.size} is outside the machine's ${TOTAL} bytes`);
  }
  for (let p = r.base >>> 16; p <= (r.end - 1) >>> 16; p++) {
    for (const x of PAGES[p] ?? []) if (x.base < r.end && r.base < x.end) throw new RangeError(`${what()}: overlaps ${x.name ?? 'a region'} at 0x${x.base.toString(16).padStart(8, '0')}+0x${x.size.toString(16)}`);
  }
  for (let p = r.base >>> 16; p <= (r.end - 1) >>> 16; p++) {
    (PAGES[p] ||= []).push(r);
    const whole = r.base <= p * 0x10000 && r.end >= (p + 1) * 0x10000;
    if (whole && r.kind !== K_MMIO) {
      RP[p] = r.off + (p * 0x10000 - r.base);
      if (r.kind === K_RAM) WPL[p] = RP[p];           // enabled by the first CPU store (slowSt)
      if (WPG[p] !== 0 || SPR[p] !== 0) RP[p] = -1;   // a watched or strict read page keeps its fast entries off (maskWatchedPages)
    }
  }
  if (r.kind !== K_MMIO && r.size > 0) {
    if (r.kind === K_ROM) {
      for (let p = r.off >>> 16; p <= (r.off + r.size - 1) >>> 16; p++) if (WRIT_PG[p] === 0) ROM_PG[p] = 1;
    } else {
      markWritable(r.off, r.size);
    }
  }
  return r;
}
// Re-point whole 64 KiB pages [base, base + size) (the bus window, A17): their regions and page-table
// entries go, then the given regions are added (a K_RAM alias of DRAM gets RP and, at its first CPU store, WP).
export function remapPages(base, size, regions) {
  for (let p = base >>> 16; p < (base + size) / 0x10000; p++) { PAGES[p] = null; RP[p] = -1; WP[p] = -1; WPL[p] = -1; }
  for (const r of regions) addRegion(r);
  maskWatchedPages();                                   // the remap's pages too: a watched page stays on the slow path
}
// The page-table state of one 64 KiB page (src/core/cores.mjs: a page each core maps to its own RAM), taken and put
// back at a core switch; a watched page keeps its fast entries off. A state taken while a watchpoint or the strict mode
// masked the page has no read entry: it is made again from the regions, as the mask may be gone by now (the store entry
// comes back by itself, slowSt).
export function pageState(p) { return { list: PAGES[p], rp: RP[p], wp: WP[p], wpl: WPL[p] }; }
export function setPageState(p, s) {
  PAGES[p] = s.list;
  if (s.rp < 0) restorePage(p); else RP[p] = s.rp;
  WP[p] = s.wp; WPL[p] = s.wpl;
  if (WPG[p] !== 0) { RP[p] = -1; WP[p] = -1; }
  if (SPR[p] !== 0) RP[p] = -1;
  if (SPW[p] !== 0) WP[p] = -1;
}
export function findRegion(a) {
  a >>>= 0;
  const list = PAGES[a >>> 16];
  if (list !== null) for (let i = 0; i < list.length; i++) { const r = list[i]; if (a >= r.base && a < r.end) return r; }
  return null;
}
// The device regions between two addresses (src/dev/bootreg.mjs)
export function deviceRegions(lo, hi) {
  const out = new Set();
  for (let p = lo >>> 16; p < hi / 0x10000; p++) for (const r of PAGES[p] ?? []) if (r.kind === K_MMIO && r.base < hi && r.end > lo) out.add(r);
  return [...out];
}
const inStub = (a) => (a >>> 0) >= 0x80000000 && (a >>> 0) < 0xA0000000;

function ramRead(o, w) { return w === 4 ? I32[o >> 2] : w === 2 ? U16[o >> 1] : U8[o]; }
function ramWrite(o, v, w) {
  if (CODEPG[o >>> 12] !== 0) cpuStore(o);
  if (w === 4) I32[o >> 2] = v; else if (w === 2) U16[o >> 1] = v; else U8[o] = v;
}

// ---- CPU data access (load/store; bus fault) ----------------------------------------------------------------------
function slowLd(a, w) {
  const r = findRegion(a);
  if (SLOW !== null && (r === null || r.kind === K_MMIO || ((a >>> 0) >= 0xA0000000 && (a >>> 0) < 0xC0000000))) SLOW();
  if (r === null) {
    if (inStub(a) && stub !== null) {
      ioAccess();
      let v;
      try { v = stub.read(a >>> 0, w, false) | 0; } catch (e) { if (e === BUS) { if (MT !== null) MT(0, a >>> 0, 0, w, 'om1.lab-stub', 0, true); throw new Fault(2, a); } throw e; }
      if (MT !== null) MT(0, a >>> 0, v >>> 0, w, 'om1.lab-stub', 0, false);
      if (WON) watchCheck(a, w, 0, v);
      return v;
    }
    throw new Fault(2, a);
  }
  if (r.kind !== K_MMIO) {
    if (!WON && !SON) return ramRead(r.off + ((a >>> 0) - r.base), w);
    if (SDC !== null && r.kind === K_RAM) SDC.ld(a >>> 0, r.off + ((a >>> 0) - r.base), w);
    const v = ramRead(r.off + ((a >>> 0) - r.base), w);
    if (WON) watchCheck(a, w, 0, v);
    if (SON && inList(SREAD, a >>> 0)) SREP('read', a >>> 0, w, 'r', v >>> 0);
    return v;
  }
  // A region marked ram (the bus window's pages off bus DRAM) is RAM or unassigned memory: no I/O of its own
  // (the device marks an unassigned access itself) and no memory_region_ops trace line, read or bus error.
  const io = !r.ram;
  if (io) ioAccess();
  let v;
  try { v = r.dev.read(a >>> 0, w, false) | 0; } catch (e) { if (e === BUS) { if (MT !== null && io) MT(0, a >>> 0, 0, w, r.name, 0, true); throw new Fault(2, a); } throw e; }
  if (MT !== null && io) MT(0, a >>> 0, v >>> 0, w, r.name, 0, false);
  if (WON) watchCheck(a, w, 0, v);
  return v;
}
function slowSt(a, v, w) {
  // the flash view; a page of it a core's own RAM covers (src/core/cores.mjs: CPU 2's local RAM) stores as RAM, and
  // under --cpu-faults lenient CPU 0's page 0x5000 too (A-FLASHRAM, FIDELITY 3.6)
  if ((a >>> 0) >= 0x50000000 && (a >>> 0) < 0x52000000 && findRegion(a)?.kind !== K_RAM) {
    if ((a >>> 16) !== FLASH_RAM_PAGE || !assume(A_FLASHRAM, ctx.pc())) throw new Fault(2, a);
    return flashRamSt(findRegion(a), a, v, w);
  }
  const r = findRegion(a);
  try {
    if (r === null) {
      if (inStub(a) && stub !== null) {
        ioAccess();
        const sv = w === 4 ? v >>> 0 : v & (w === 2 ? 0xffff : 0xff);
        if (MT !== null) MT(1, a >>> 0, sv, w, 'om1.lab-stub', 0, false);
        if (WON) watchCheck(a, w, 1, sv);
        stub.write(a >>> 0, sv, w, false);
        return;
      }
      throw new Fault(2, a);
    }
    if (r.kind === K_RAM) {
      const o = r.off + ((a >>> 0) - r.base), p = a >>> 16;
      DIRTY[o >>> 16] = 1;
      if (WPL[p] >= 0 && WPG[p] === 0 && SPW[p] === 0) WP[p] = WPL[p];   // a whole RAM page, not watched or strict: its fast store path from now on
      if (WON) watchCheck(a, w, 1, w === 4 ? v : v & (w === 2 ? 0xffff : 0xff));
      if (SON && inList(SSTORE, a >>> 0)) SREP('store', a >>> 0, w, 'w', w === 4 ? v >>> 0 : v & (w === 2 ? 0xffff : 0xff));
      if (SDC !== null) SDC.st(a >>> 0, o, w, v);       // before the store: the model sees memory's old bytes
      ramWrite(o, v, w);
      return;
    }
    const uv = w === 4 ? v >>> 0 : v & (w === 2 ? 0xffff : 0xff);
    if (r.kind === K_ROMD || r.kind === K_MMIO) {
      const io = !r.ram;                        // a region marked ram: no I/O of its own and no trace line (slowLd)
      if (io) ioAccess();
      if (MT !== null && io) MT(1, a >>> 0, uv, w, r.name, 0, false);
      if (WON) watchCheck(a, w, 1, uv);
      if (r.kind === K_ROMD) r.dev.romdWrite(a >>> 0, uv, w); else r.dev.write(a >>> 0, uv, w, false);
      return;
    }
    throw new Fault(2, a);                      // ROM outside the flash view: none in this map
  } catch (e) { if (e === BUS) throw new Fault(2, a); throw e; }
}
// A-FLASHRAM's store: the flash view's bytes in that page are its RAM (the slow path each time: the page keeps no fast
// store entry, so every store is counted); a mutated ROM page is snapshotted and restored as a debugger write's is.
const FLASH_RAM_PAGE = 0x5000;
function flashRamSt(r, a, v, w) {
  if (r === null || r.kind !== K_ROM) throw new Fault(2, a);
  const o = r.off + ((a >>> 0) - r.base);
  touchRomMut(o, w);
  markDirty(o, w);
  if (WON) watchCheck(a, w, 1, w === 4 ? v : v & (w === 2 ? 0xffff : 0xff));
  ramWrite(o, v, w);
}
export function ld8(a) { const b = RP[a >>> 16]; return b >= 0 ? U8[b + (a & 0xffff)] : slowLd(a, 1) & 0xff; }
export function ld16(a) {
  if (a & 1) { strictMisaligned(a, 2, 'r'); throw new Fault(3, a); }
  const b = RP[a >>> 16]; return b >= 0 ? U16[(b + (a & 0xffff)) >> 1] : slowLd(a, 2) & 0xffff;
}
export function ld32(a) {
  if (a & 3) { strictMisaligned(a, 4, 'r'); throw new Fault(3, a); }
  const b = RP[a >>> 16]; return b >= 0 ? I32[(b + (a & 0xffff)) >> 2] : slowLd(a, 4);
}
export function st8(a, v) {
  const b = WP[a >>> 16];
  if (b < 0) return slowSt(a, v, 1);
  const o = b + (a & 0xffff); if (CODEPG[o >>> 12] !== 0) cpuStore(o); U8[o] = v;
}
export function st16(a, v) {
  if (a & 1) { strictMisaligned(a, 2, 'w'); throw new Fault(3, a); }
  const b = WP[a >>> 16];
  if (b < 0) return slowSt(a, v, 2);
  const o = b + (a & 0xffff); if (CODEPG[o >>> 12] !== 0) cpuStore(o); U16[o >> 1] = v;
}
export function st32(a, v) {
  if (a & 3) { strictMisaligned(a, 4, 'w'); throw new Fault(3, a); }
  const b = WP[a >>> 16];
  if (b < 0) return slowSt(a, v, 4);
  const o = b + (a & 0xffff); if (CODEPG[o >>> 12] !== 0) cpuStore(o); I32[o >> 2] = v;
}
// Code fetch: RAM, ROM or a ROM device's RAM; anything else is a bus fault (not counted). A device region
// with a fetch hook decides for itself (the bus window refuses a fetch from a live-view range: Unported).
export function codePhys(a) {
  const b = RP[a >>> 16];
  if (b >= 0) return b + (a & 0xffff);
  const r = findRegion(a);
  if (r !== null && r.kind !== K_MMIO) return r.off + ((a >>> 0) - r.base);
  if (r !== null && r.dev.fetch) return r.dev.fetch(a >>> 0);
  return -1;
}
export function cb(a) {
  const b = RP[a >>> 16];
  if (b >= 0) return U8[b + (a & 0xffff)];
  const o = codePhys(a);
  if (o < 0) return cbIo(a);
  return U8[o];
}
// A code byte that is not RAM-like. On the lab stub's range the CPU executes from MMIO: the TB is
// one-shot and one instruction (also when only its second page is MMIO), the
// translator reads every byte once, in order, through the device, and the helper reads op, the prefix byte and its
// operands again. Outside FETCH.io the fetch throws MmioFetch, so the interpreter runs that
// instruction as such (interp.mjs: no decode slot, step(true) with FETCH.io set); inside it each byte is a stub read
// (logged in the stub's ring; a denied one prints, then fault 2, not counted). A code fetch from another device's
// registers would execute their reads: not modelled (Unported). Anything else is fault 2.
export class MmioFetch { constructor(a) { this.addr = a >>> 0; } }
export const FETCH = { io: false };
const LV = { pc: -1, n: -1 };                // the last instruction A-LVFETCH counted
function cbIo(a) {
  const r = findRegion(a);
  if (r === null && inStub(a) && stub !== null) {
    if (!FETCH.io) throw new MmioFetch(a);
    ioAccess();
    // the translator's and the helper's reads go through the device (io_readx): memory_region_ops_read lines, cpu 0
    let v;
    try { v = stub.read(a >>> 0, 1, false) & 0xff; } catch (e) { if (e === BUS) { if (MT !== null) MT(0, a >>> 0, 0, 1, 'om1.lab-stub', 0, true); throw new Fault(2, a); } throw e; }
    if (MT !== null) MT(0, a >>> 0, v, 1, 'om1.lab-stub', 0, false);
    return v;
  }
  // A-LVFETCH (--cpu-faults lenient): the bus window's live-view ranges, which its fetch hook refuses in the strict
  // mode, are read as the window's loads read them, one instruction at a time as on the lab stub's range
  if (r !== null && r.dev.fetchByte) {
    const v = r.dev.fetchByte(a >>> 0);
    if (v >= 0) {
      if (!FETCH.io) throw new MmioFetch(a);
      const pc = ctx.pc(), n = ctx.insns();
      if (pc !== LV.pc || n !== LV.n) { LV.pc = pc; LV.n = n; assume(A_LVFETCH, pc); }   // once per instruction
      return v;
    }
  }
  if (r !== null && r.kind === K_MMIO && !r.dev.fetch) throw new Unported(`code fetch from the device registers of ${r.name} at 0x${(a >>> 0).toString(16).padStart(8, '0')} (executing their reads is not modelled)`);
  throw new Fault(2, a);
}

// ---- debugger access ('m' / 'M') ----------------------------------------------------------------------------------
// The access size for a device: at most 4 bytes, bounded by the address alignment, a power of two.
function accessSize(len, addr) {
  let max = 4;
  const align = addr & -addr;
  if (align !== 0 && align < max) max = align;
  if (len > max) len = max;
  return len >= 4 ? 4 : len >= 2 ? 2 : 1;
}
const SMALL = 64;                // so few bytes are copied one by one: a view of them costs more than the copy
// Returns the bytes, or null where the debug stub answers E14 (a device or stub read error, unassigned memory).
export function dbgRead(a, n) {
  const out = new Uint8Array(n);
  let pos = a >>> 0, i = 0;
  while (i < n) {
    const r = findRegion(pos);
    if (r !== null && r.kind !== K_MMIO) {
      const len = Math.min(n - i, r.end - pos), o = r.off + (pos - r.base);
      if (len <= SMALL) for (let k = 0; k < len; k++) out[i + k] = U8[o + k]; else out.set(U8.subarray(o, o + len), i);
      i += len; pos = (pos + len) >>> 0; continue;
    }
    let end = r !== null ? r.end : nextRegionStart(pos);
    const len0 = Math.min(n - i, end - pos);
    if (r !== null && r.dev.dbgRead) {           // a device with RAM behind it (the bus window): one bulk read
      const d = r.dev.dbgRead(pos, len0);
      if (d === null) return null;
      out.set(d, i);
      i += len0; pos = (pos + len0) >>> 0; continue;
    }
    let done = 0;
    while (done < len0) {
      const addr = (pos + done) >>> 0, l = accessSize(len0 - done, addr);
      let v;
      try {
        if (r !== null) v = r.dev.read(addr, l, true);
        else if (inStub(addr) && stub !== null) v = stub.read(addr, l, true);
        else return null;
      } catch (e) {
        if (e === BUS) { if (MT !== null) MT(0, addr, 0, l, r !== null ? r.name : 'om1.lab-stub', -1, true); return null; }
        throw e;
      }
      if (MT !== null) MT(0, addr, v >>> 0, l, r !== null ? r.name : 'om1.lab-stub', -1, false);
      for (let k = 0; k < l; k++) out[i + done + k] = (v >>> (8 * k)) & 0xff;
      done += l;
    }
    i += len0; pos = (pos + len0) >>> 0;
  }
  return out;
}
function nextRegionStart(a) {      // the first region base above a within its 64 KiB page (or the page end)
  let end = ((a >>> 16) + 1) * 0x10000;
  const list = PAGES[a >>> 16];
  if (list !== null) for (const r of list) if (r.base > a && r.base < end) end = r.base;
  return end;
}
// The little-endian word at a as dbgRead gives it where a RAM or ROM region holds all of it, else -1 (ask dbgRead)
export function dbgWord(a) {
  a >>>= 0;
  let o = RP[a >>> 16];
  if (o >= 0 && (a & 0xffff) <= 0xfffc) o += a & 0xffff;               // (a page of RAM or ROM throughout)
  else {
    const r = findRegion(a);
    if (r === null || r.kind === K_MMIO || a + 4 > r.end) return -1;
    o = r.off + (a - r.base);
  }
  return (U8[o] | U8[o + 1] << 8 | U8[o + 2] << 16 | U8[o + 3] << 24) >>> 0;
}
// The byte at a the same way
export function dbgByte(a) {
  a >>>= 0;
  const b = RP[a >>> 16];
  if (b >= 0) return U8[b + (a & 0xffff)];
  const r = findRegion(a);
  return r === null || r.kind === K_MMIO ? -1 : U8[r.off + (a - r.base)];
}
// address_space_write_rom: RAM, ROM and ROM-device RAM are stored (code invalidated), anything else is skipped.
export function dbgWrite(a, bytes) {
  let pos = a >>> 0, i = 0;
  const n = bytes.length;
  while (i < n) {
    const r = findRegion(pos);
    if (r !== null && r.kind !== K_MMIO) {
      const len = Math.min(n - i, r.end - pos), o = r.off + (pos - r.base);
      touchRomMut(o, len);
      // the bytes that are there already leave the code there as it was decoded (the lab writes its stub at each answer)
      let same = len <= SMALL;
      if (same) for (let k = 0; k < len; k++) { if (U8[o + k] !== bytes[i + k]) { same = false; U8[o + k] = bytes[i + k]; } } else U8.set(bytes.subarray(i, i + len), o);
      markDirty(o, len);
      if (!same) invalidateRange(o, len); else if (SDC !== null) SDC.wrote(o, len);
      if (r.kind === K_ROMD && r.dev.dbgWritten) r.dev.dbgWritten();      // a window its device writes only at a change
      i += len; pos = (pos + len) >>> 0; continue;
    }
    const end = r !== null ? r.end : nextRegionStart(pos);
    const len = Math.min(n - i, end - pos);
    if (r !== null && r.dev.dbgWrite) r.dev.dbgWrite(pos, bytes.subarray(i, i + len));   // the bus window's RAM
    i += len; pos = (pos + len) >>> 0;
  }
}
// after a write of memory that is no CPU store (the debugger's and the lab's, a device's): the code there read again, and
// the strict mode's data-cache model told that memory holds these bytes now
export function invalidateRange(o, len) {
  if (len <= 0) return;
  if (SDC !== null) SDC.wrote(o, len);
  for (let p = o >>> 12; p <= (o + len - 1) >>> 12; p++) {
    if (CODEPG[p] !== 0) {
      const lo = Math.max(o, p << 12), hi = Math.min(o + len, (p + 1) << 12);
      for (let c = lo & ~0xff; c < hi; c += 0x100) smcHook(c);
    }
  }
}
// Physical offset of a RAM-like address (debugger convenience for devices and the bus), or -1.
export function phys(a) { return codePhys(a); }

// ---- snapshot and restore (machine.mjs snapshot(); taken at a stop) -------------------------------------------------
// Memory: every 64 KiB physical page marked DIRTY is copied, except unmutated read-only K_ROM pages (ROM_PG && !ROM_MUT),
// which are tracked by index in romClean and skipped on both snapshot and restore unless mutated after the snapshot (in
// which case their pre-mutation bytes are restored from romOrig). Restore copies the snapshot's pages back, restores any
// ROM page mutated since, zeroes every page dirtied since (dirty now, absent from the snapshot) and sets DIRTY to the
// snapshot's set. The page tables (RP, WP, WPL, PAGES, a shallow copy: the region objects are shared), the code-page
// marks (CODEPG) and the window allocator go with it. Watched pages keep their fast entries off after a restore; a page
// watched only at the snapshot gets its own back. The part region (PART) is the machine's and stays.
export function memSnapshot() {
  const pages = [], romClean = [];
  for (let p = 0; p < DIRTY.length; p++) {
    if (DIRTY[p] === 0) continue;
    if (ROM_PG[p] !== 0 && ROM_MUT[p] === 0) romClean.push(p);
    else pages.push(p);
  }
  const data = new Uint8Array(pages.length << 16);
  pages.forEach((p, i) => data.set(U8.subarray(p << 16, (p + 1) << 16), i << 16));
  return { pages: Int32Array.from(pages), romClean: Int32Array.from(romClean), data,
    ROM_PG: ROM_PG.slice(), WRIT_PG: WRIT_PG.slice(),
    RP: RP.slice(), WP: WP.slice(), WPL: WPL.slice(), PAGES: PAGES.map((l) => l === null ? null : l.slice()),
    CODEPG: CODEPG.slice(), winNext, stub, TOTAL, DRAM_SIZE };
}
export function memRestore(s) {
  if (s.TOTAL !== TOTAL || s.DRAM_SIZE !== DRAM_SIZE) throw new Error('memRestore: a snapshot of another memory layout');
  const keep = new Uint8Array(DIRTY.length);
  s.pages.forEach((p, i) => {
    keep[p] = 1;
    U8.set(s.data.subarray(i << 16, (i + 1) << 16), p << 16);
    ROM_MUT[p] = s.ROM_PG[p];
  });
  for (let i = 0; i < s.romClean.length; i++) {
    const p = s.romClean[i];
    keep[p] = 1;
    if (ROM_MUT[p] !== 0 || DIRTY[p] === 0) {
      U8.set(romOrig.get(p), p << 16);
      ROM_MUT[p] = 0;
    }
  }
  for (let p = 0; p < DIRTY.length; p++) {
    if (DIRTY[p] !== 0 && keep[p] === 0) {
      if (ROM_PG[p] !== 0 && !romOrig.has(p)) romOrig.set(p, U8.slice(p << 16, (p + 1) << 16));
      U8.fill(0, p << 16, (p + 1) << 16);
      ROM_MUT[p] = 0;
    }
    DIRTY[p] = keep[p];
  }
  ROM_PG.set(s.ROM_PG); WRIT_PG.set(s.WRIT_PG);
  RP.set(s.RP); WP.set(s.WP); WPL.set(s.WPL);
  PAGES = s.PAGES.map((l) => l === null ? null : l.slice());
  CODEPG.set(s.CODEPG);
  winNext = s.winNext; stub = s.stub;
  // a page masked at the snapshot (setPageState)
  for (let p = 0; p < 65536; p++) if (RP[p] < 0 && PAGES[p] !== null) restorePage(p);
  maskWatchedPages();
}
export function memSnapshotBytes(s) { return s.data.length; }
