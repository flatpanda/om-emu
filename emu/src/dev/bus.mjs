// OM-Emu's DMA bus "om1.bus" as the OSD engine sees it, and its backed ranges:
// 0xA0000000 + DRAM size = the lab DRAM, and the two live-view bank ranges, the play module's banks (the board's
// play_banks and edit_pool, where it gives them), REC's pools (work_pool, hires_pool, still_pool), the rec view's
// bank, the shots' Bayer blocks past the DRAM (raw_bank) and MDET's learning data, RAM allocated lazily (zero until
// written; ranges may overlap and share pages: busRanges).
// The CPU window 0xB8000000..0xBFFFFFFF and its register 0x98100058 (A17): the window aliases om1.bus at (byte 3 of the
// register) << 27, re-pointed by every valid CPU store to the register (a debugger store is refused). Its reads, bad
// offsets, widths and values are printed bus errors. A remap re-points the window's 64 KiB pages (mem.mjs remapPages):
// pages of bus DRAM become a RAM alias of the DRAM (loads, stores, debugger accesses and code fetch at RAM speed,
// stores into code invalidate through the physical offset); the rest stay on the window device, which serves CPU
// accesses of width 1, 2 and 4 onto a live-view range as RAM accesses (an alias of a RAM region: no I/O, no TB
// end), an unbacked range as a bus error (fault 2, an unassigned access), debugger reads and writes onto backed ranges
// in bulk (a read that meets an unbacked range fails, E14; a write skips it), and refuses a
// code fetch from a live-view range (Unported; read as RAM under --cpu-faults lenient, A-LVFETCH). At every remap the machine drops the decode-cache slots of window pcs
// (onRemap) and the next instruction boundary looks at a pending interrupt (S.kick, interp.mjs).
// The register's neighbour 0x9810004c: REC maps a bus address outside the DRAM into the window by another function than the
// display's (0x5004e839, and 0x5004ede1 back), which stores the segment into byte 3 of both and keeps the bytes 0..2 it
// read of each (0x5004e879..0x5004ed8a, D). What it moves is not known (?); the lab holds it, with the first one's value at
// reset, and nothing in the lab depends on it (A-BUSWIN-1). A store that changes its bytes 0..2 is UNKNOWN. The other
// cores' pairs (0x98100458, 0x98100858, 0x98101058) are not modelled.
// The bodies before the OM-1 have another form of the two registers (halves(); D, the function that maps an address and
// the one that maps it back, E144 0x500483a1 and 0x50048559, E139 0x50049864 and 0x50049b57, E137): the low halfword
// has the 128 MiB from 0x80000000 on that each of the four windows from 0xA0000000 on shows, four bits each, and both
// the third, 0xB0000000, and the fourth are moved: 0x76 is where they are at rest, 0x98 the third at 0xC0000000. The
// firmware keeps the low byte, whose value on the camera is not known: the lab keeps E143's 0x14 there and moves
// neither of its windows.
// The same register page holds the command words of the four NACH units (n = 0..3 at 0x98100c00 + 4n; the name is the
// firmware's: "NACH(n) is already enabled!!", its driver 0x500027e2, D; I: a cache of the uncached DRAM view
// 0xa0000000..0xbfffffff), with each unit's range at 0x98100c10 + 4n and 0x98100c20 + 4n. Bit 4 is a flush, polled
// until it is clear: the cache maintenance 0x50aa4866 writes it to all four, enabled or not, and the AV middleware's
// 0x50528cf0 to unit 3 (D). The lab has no such cache, so a flush is over at once: a write of 16 is taken and the word
// reads 0 (A-NACH-1). Any other value and the range words are UNKNOWN: the firmware's enable (unit 0, the reset head
// 0x500000d5) is not run here.
import { Unported, BUS, K_MMIO, K_RAM, addRegion, remapPages, pageState, setPageState, ioMark, U8, DRAM_OFF, DRAM_SIZE, invalidateRange, markDirty, ctx } from '../core/mem.mjs';
import { hex8Digits } from '../util/hex.mjs';
import { cpuFaults } from '../core/cpufaults.mjs';

const BUS_DRAM = 0xA0000000;
const dramEnd = () => BUS_DRAM + DRAM_SIZE;
const LV = [[0x95F6C000, 0xA0000000], [0xEE087000, 0xF533A000]];
const PAGE4K = 0x1000;

const WINREG = 0x98100000, WINREG_OFF = 0x58, WINREG_TWIN = 0x4C, WINREG_RESET = 0x17161514, WINDOW = 0xB8000000, WINDOW_SIZE = 0x08000000;
const SEGMENT = 2 ** 27, PAGE = 0x10000, THIRD = WINDOW - SEGMENT, HALVES_AT_REST = 0x76, HALVES_BUS = 0x80000000;
const NACH_OFF = 0xC00, NACH_UNITS = 4, NACH_FLUSH = 0x10;
const WIN_BUF = new Uint8Array(4);
let watches = 0;                              // (not the bus's: a machine restored from a snapshot gives no id twice)
// The backed ranges [[first, end, name]] for a DRAM of dram bytes and what the board gives, each in whole 4 KiB pages:
//   play_banks  [first, end): MM's banks 0x5a and 0x22, which the play module's image programs use (src/fw/board.mjs;
//               docs/hle-gaps/4.3.md 4.3.38)
//   edit_pool   [first, end): the work buffers of the play module's edits (4.3.62), whole pages as they are
//   lv_bank     {base, size, count}: MM's live-view bank 0x0a, backed where the ranges above do not hold it (the E144
//               family's at 0xdec39800 or 0xfaaf7400, src/fw/facts.mjs lvBank; the others' lies in E143's ranges or the
//               DRAM)
//   view_bank   {base, size, count}: MM's bank 0x0e of the rec view's images, backed alike (facts.mjs viewBank)
//   play_spans  [[first, end), ...]: MM's banks 0x22 and 0x5a on the bodies before the OM-1, backed alike
//               (facts-play.mjs playSpans); two may cross
//   play_edits  [[first, end), ...]: MM's bank of an edit's picture and Red-eye Fix's pool on the same bodies, backed
//               alike (facts-play.mjs playEdits). On E134, E139, E144 and E148 it lies over text_buffer and shares its pages
//   work_pool   [first, end): MM's pool of REC's work buffers (4.3.89)
//   hires_pool  [first, end): MM's pool for a High Res Shot on a tripod (4.3.93). It lies over edit_pool and work_pool,
//               as MM lays its pools over one another for one mode at a time, and shares their pages
//   still_pool  [first, end): MM's pool of the image library's pictures between a still's requests (4.3.92). It meets no
//               other range: what one request leaves there is the next one's source
//   raw_bank    [first, end): MM's bank 0, the shots' Bayer blocks, from the bus DRAM's end to the end of the eighth, which a
//               High Res Shot on a tripod takes (4.3.97). The CPU's view of the DRAM ends before it; the DSP's and the
//               image library's addresses do not (I). On E143 the play banks lie over most of its last block
//   gnd_pool    [first, end): MM's pool of Live GND's two composed frames after the noise reduction (E146, E147;
//               4.3.106). It lies over hires_pool, on E146 past its end
//   noise_pool  [first, end): REC's work buffer for the image library's noise reduction (E146, E147; 4.3.121), a fixed place
//               right behind gnd_pool, whose second half two passes put the first one's output in. On E147 it lies over
//               hires_pool, past its end. E143 takes the buffer from a pool of MM's (0x50544479, D)
//   text_buffer [first, end): the start of the buffer of the settings' text, where it lies past the bus DRAM (E134, E139,
//               E144, E148; docs/hle-gaps/4.7.md 4.7.69). The CPU takes it by its own address: a region of its own (Bus)
//   learning    [first, end): the learning data of MDET's kind, which CPU 3 loads from the NAND (src/lab/mdet.mjs;
//               docs/hle-gaps/4.3.md 4.3.99); it meets no other range
export function busRanges(dram, { play_banks = null, edit_pool = null, lv_bank = null, view_bank = null, play_spans = null, play_edits = null, work_pool = null, hires_pool = null, still_pool = null, raw_bank = null, gnd_pool = null, noise_pool = null, text_buffer = null, learning = null, dma_only = null } = {}) {
  const ranges = [[BUS_DRAM, BUS_DRAM + dram, 'bus DRAM'], [...LV[0], 'live-view banks'], [...LV[1], 'live-view banks']], top = BUS_DRAM + dram;
  const add = (first, end, name, holds, where) => {
    const lo = Math.floor(first / PAGE4K) * PAGE4K, hi = Math.ceil(end / PAGE4K) * PAGE4K;
    if (!(lo < hi && holds(lo, hi))) throw new Error(`om1.bus: the ${name} 0x${hex8Digits(first)}..0x${hex8Digits(end)} is not ${where}`);
    ranges.push([lo, hi, name]);
  };
  const above = (lo, hi) => lo >= top && hi <= 2 ** 32, below = (lo, hi) => hi <= LV[0][0];
  if (play_banks) add(...play_banks, 'play banks', above, 'above the bus DRAM');
  if (edit_pool) add(...edit_pool, 'edit pool', (lo, hi) => below(lo, hi) && lo === edit_pool[0] && hi === edit_pool[1], 'whole pages below the live-view banks');
  for (const [bank, name] of [[lv_bank, 'live-view bank'], [view_bank, 'rec view bank']]) {
    if (!bank) continue;
    const end = bank.base + bank.size * bank.count;
    if (!ranges.some(([lo, hi]) => bank.base >= lo && end <= hi)) add(bank.base, end, name, above, 'above the bus DRAM');
  }
  for (const [first, end] of play_spans ?? []) if (!ranges.some(([lo, hi]) => first >= lo && end <= hi)) add(first, end, 'playback bank', above, 'above the bus DRAM');
  for (const [first, end] of play_edits ?? []) if (!ranges.some(([lo, hi]) => first >= lo && end <= hi)) add(first, end, 'edit bank', above, 'above the bus DRAM');
  if (work_pool) add(...work_pool, 'work pool', (lo, hi) => below(lo, hi) && (!edit_pool || lo >= edit_pool[1]), 'between the edit pool and the live-view banks');
  if (hires_pool) add(...hires_pool, 'High Res pool', below, 'below the live-view banks');
  if (noise_pool) add(...noise_pool, 'noise reduction pool', below, 'below the live-view banks');
  const clear = (lo, hi) => below(lo, hi) && ranges.every(([a, b]) => hi <= a || lo >= b);
  if (still_pool) add(...still_pool, 'still pool', clear, 'below the live-view banks and clear of the other ranges');
  if (gnd_pool) add(...gnd_pool, 'Live GND pool', below, 'below the live-view banks');
  if (raw_bank) add(...raw_bank, 'Bayer bank', above, 'above the bus DRAM');
  if (text_buffer) add(...text_buffer, 'settings text buffer', (lo, hi) => above(lo, hi) && hi <= WINDOW && lo === text_buffer[0] && hi === text_buffer[1], 'whole pages between the bus DRAM and the bus window');
  if (learning) add(...learning, 'learning data', clear, 'below the live-view banks and clear of the other ranges');
  // a boot's (docs/hle-gaps/4.6.md 4.6.40): memory only DMA reaches, by bus addresses the CPU has no name for
  for (const [lo, hi, name] of dma_only ?? []) add(lo, hi, name, (a, b) => a === lo && b === hi && ranges.every(([c, d]) => b <= c || a >= d), 'whole pages clear of the other ranges');
  return ranges;
}
export class Bus {
  // board: what the board gives of busRanges' ranges, by name
  constructor(machine = null, board = {}) {
    this.m = machine;
    this.winreg = WINREG_RESET;
    this.wintwin = WINREG_RESET; this.twin_stores = 0;   // A-BUSWIN-1
    this.nach_flushes = 0;                    // A-NACH-1
    const ranges = busRanges(DRAM_SIZE, board);
    this.base = ranges.map(([lo]) => lo);
    this.size = ranges.map(([lo, hi]) => hi - lo);
    this.dmaOnly = (board.dma_only ?? []).map(([lo, hi]) => [lo, hi]);
    this.lvPages = new Map();                 // 4 KiB page number -> Uint8Array
    this.backed = new Map();                  // back()'s ranges by name
    this.third = null;                        // halves()': {word, at: the third window's place, rest: its pages at rest}
    this.watched = null;                      // {id, lo, hi, touched}: the range last given to watch()
    this.onRemap = null;                      // the machine's: (segment) after every remap
    addRegion({ base: WINREG, size: 0x1000, kind: K_MMIO, name: 'om1.buswin',
      dev: { read: (a, w, dbg) => this.winregRead(a - WINREG, w, dbg), write: (a, v, w, dbg) => this.winregWrite(a - WINREG, v, w, dbg) } });
    this.windowDev = {
      read: (a, w, dbg) => this.windowRead(a, w, dbg),
      write: (a, v, w, dbg) => this.windowWrite(a, v, w, dbg),
      dbgRead: (a, n) => this.windowDbgRead(a, n),
      dbgWrite: (a, bytes) => this.windowDbgWrite(a, bytes),
      fetch: (a) => this.windowFetch(a),
      fetchByte: (a) => this.windowFetchByte(a),
    };
    if (board.text_buffer) {
      const [base, end] = board.text_buffer;
      addRegion({ base, size: end - base, kind: K_MMIO, ram: true, name: 'om1.text-buffer', dev: {
        read: (a, w, dbg) => this.windowRead(a, w, dbg, a),
        write: (a, v, w, dbg) => this.windowWrite(a, v, w, dbg, a),
        dbgRead: (a, n) => this.windowDbgRead(a, n, a),
        dbgWrite: (a, bytes) => this.windowDbgWrite(a, bytes, a),
        fetch: (a) => this.windowFetch(a, a),
        fetchByte: (a) => this.windowFetchByte(a, a),
      } });
    }
    this.remap();
  }
  // Memory of the bus that the lab finds in use only while it runs: [first, end) in whole 4 KiB pages, once per name.
  // (MM's pool of a High Res Shot on a body before the OM-1: src/lab/rec.mjs hires_shot)
  back([first, end], name) {
    if (this.backed.has(name)) return;
    const lo = Math.floor(first / PAGE4K) * PAGE4K, hi = Math.ceil(end / PAGE4K) * PAGE4K;
    if (!(lo >= BUS_DRAM && lo < hi && hi <= 2 ** 32)) throw new Error(`om1.bus: the ${name} 0x${hex8Digits(first)}..0x${hex8Digits(end)} is not on the bus from its DRAM on`);
    this.backed.set(name, [lo, hi]);
    this.base.push(lo); this.size.push(hi - lo);
  }
  // whether addr lies in such memory
  backs(addr) { return [...this.backed.values()].some(([lo, hi]) => addr >= lo && addr < hi); }
  // the window register's read and write
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg && this.m) this.m.stderr(`om-emu: buswin UNKNOWN ${kind} 0x${hex8Digits(WINREG + off)} size ${size} value 0x${hex8Digits(value)} pc 0x${hex8Digits(ctx.pc())}${why}`);
    throw BUS;
  }
  // the command word of one of the four NACH units (the file's head)
  nach(off, size) { return size === 4 && off >= NACH_OFF && off < NACH_OFF + 4 * NACH_UNITS && off % 4 === 0; }
  winregRead(off, size, dbg) {
    if (this.nach(off, size)) return 0;
    if (size === 4 && off === WINREG_TWIN) return this.wintwin;
    if (this.third && size === 4 && off === WINREG_OFF) return this.third.word;
    if (size !== 4 || off !== WINREG_OFF) this.unknown('read', off, size, 0, dbg);
    return this.winreg;
  }
  winregWrite(off, value, size, dbg) {
    if (dbg) throw BUS;
    if (this.nach(off, size) && value === NACH_FLUSH) { this.nach_flushes += 1; return; }
    if (size !== 4 || (off !== WINREG_OFF && off !== WINREG_TWIN)) this.unknown('write', off, size, value, dbg);
    if (this.third) { this.halvesWrite(off, value, size, dbg); return; }
    if ((value & 0xFFFFFF) !== (WINREG_RESET & 0xFFFFFF)) this.unknown('write', off, size, value, dbg, ' (bytes 0..2 other than 14 15 16)');
    if (off === WINREG_TWIN) { this.wintwin = value >>> 0; this.twin_stores += 1; return; }
    const seg = this.winreg >>> 24;
    this.winreg = value >>> 0;
    // a store of the offset the window already has changes nothing: no remap, no kick
    if (value >>> 24 === seg) return;
    this.remap();
    if (this.onRemap) this.onRemap(value >>> 24);
  }
  // From now on the registers have the form of the bodies before the OM-1 (the file's head). At rest nothing is moved
  halves() { this.third ??= { word: WINREG_RESET, at: HALVES_AT_REST & 15, rest: null }; }
  halvesWrite(off, value, size, dbg) {
    if ((value & ~0xFF00) >>> 0 !== (WINREG_RESET & 0xFF)) this.unknown('write', off, size, value, dbg, ' (another byte 0 than 14, or more than a halfword)');
    if (off === WINREG_TWIN) { this.wintwin = value >>> 0; this.twin_stores += 1; return; }
    const third = value >>> 8 & 15, seg = (HALVES_BUS + (value >>> 12) * SEGMENT) / SEGMENT, moved = seg !== this.winreg >>> 24, T = this.third;
    T.word = value >>> 0;
    if (third !== T.at) {
      const pages = Array.from({ length: WINDOW_SIZE / PAGE }, (_, k) => (THIRD >>> 16) + k);
      if (T.rest === null) T.rest = pages.map(pageState);
      T.at = third;
      if (third === (HALVES_AT_REST & 15)) { pages.forEach((p, k) => setPageState(p, T.rest[k])); T.rest = null; }
      else {
        const by = HALVES_BUS + third * SEGMENT - THIRD, b = (a) => (a >>> 0) + by;
        this.remap(THIRD, THIRD + by, {
          read: (a, w, d) => this.windowRead(a, w, d, b(a)), write: (a, v, w, d) => this.windowWrite(a, v, w, d, b(a)),
          dbgRead: (a, n) => this.windowDbgRead(a, n, b(a)), dbgWrite: (a, bytes) => this.windowDbgWrite(a, bytes, b(a)),
          fetch: (a) => this.windowFetch(a, b(a)), fetchByte: (a) => this.windowFetchByte(a, b(a)),
        });
      }
    }
    if (moved) { this.winreg = (seg << 24 | WINREG_RESET & 0xFFFFFF) >>> 0; this.remap(); }
    if (moved && this.onRemap) this.onRemap(seg);
  }
  // memory_region_set_alias_offset(window, segment << 27): the window's pages re-pointed
  remap(window = WINDOW, segBase = this.segBase(), dev = this.windowDev) {
    const n = WINDOW_SIZE / PAGE, regions = [];
    const dramPage = (k) => { const b = segBase + k * PAGE; return b >= BUS_DRAM && b + PAGE <= BUS_DRAM + DRAM_SIZE; };
    for (let k = 0; k < n;) {
      const dram = dramPage(k);
      let j = k + 1;
      while (j < n && dramPage(j) === dram) j++;
      const base = window + k * PAGE, size = (j - k) * PAGE;
      if (dram) regions.push({ base, size, kind: K_RAM, off: DRAM_OFF + (segBase + k * PAGE - BUS_DRAM), name: 'om1.bus-window (bus DRAM)' });
      else regions.push({ base, size, kind: K_MMIO, ram: true, name: 'om1.bus-window', dev });
      k = j;
    }
    remapPages(window, WINDOW_SIZE, regions);
  }
  // the bus address of the window's first byte, and the one a CPU window address shows (beyond 4 GiB for segments
  // 0x20..0xff: unbacked)
  segBase() { return (this.winreg >>> 24) * SEGMENT; }
  busOf(a) { return this.segBase() + ((a >>> 0) - WINDOW); }
  // the accesses of a region that shows the bus: b, the bus address (the window's by default)
  windowRead(a, w, dbg, b = this.busOf(a)) {
    if (!(b < 2 ** 32 && this.span(b, w))) { if (!dbg) ioMark(); throw BUS; }      // unassigned: an I/O access, fault 2
    WIN_BUF.fill(0);
    this.read(b, WIN_BUF, 0, w);
    return (WIN_BUF[0] | WIN_BUF[1] << 8 | WIN_BUF[2] << 16 | WIN_BUF[3] << 24) >>> 0;
  }
  windowWrite(a, v, w, dbg, b = this.busOf(a)) {
    if (dbg || !(b < 2 ** 32 && this.span(b, w))) { if (!dbg) ioMark(); throw BUS; }
    WIN_BUF[0] = v & 0xff; WIN_BUF[1] = (v >>> 8) & 0xff; WIN_BUF[2] = (v >>> 16) & 0xff; WIN_BUF[3] = (v >>> 24) & 0xff;
    this.write(b, WIN_BUF, 0, w);
  }
  // cpu_memory_rw_debug, per 4 KiB page: a read fails (E14) when any byte lies on an unbacked bus range
  windowDbgRead(a, n, b = this.busOf(a)) {
    if (!(b + n <= 2 ** 32)) return null;
    for (let i = 0; i < n;) {
      const k = Math.min(n - i, 4096 - ((b + i) % 4096));
      if (!this.span(b + i, k)) return null;
      i += k;
    }
    const out = new Uint8Array(n);
    this.read(b, out, 0, n);
    return out;
  }
  // address_space_write_rom: the backed pieces are stored, the rest skipped
  windowDbgWrite(a, bytes, b = this.busOf(a)) {
    for (let i = 0; i < bytes.length;) {
      const k = Math.min(bytes.length - i, 4096 - ((b + i) % 4096));
      if (b + i + k <= 2 ** 32 && this.span(b + i, k)) this.write(b + i, bytes, i, k);
      i += k;
    }
  }
  // a code fetch through the window outside bus DRAM: a live-view range is not modelled in the strict mode (Unported);
  // under --cpu-faults lenient mem.mjs cbIo reads its bytes through windowFetchByte (A-LVFETCH, FIDELITY 3.6)
  windowFetch(a, b = this.busOf(a)) {
    if (b < 2 ** 32 && this.span(b, 1) && cpuFaults() !== 'lenient') throw new Unported(`bus window: code fetch onto a live-view range (CPU 0x${hex8Digits(a)}, bus 0x${hex8Digits(b)})`);
    return -1;
  }
  // the byte a live-view range holds at CPU address a, or -1 (unbacked: the fetch faults 2)
  windowFetchByte(a, b = this.busOf(a)) {
    if (!(b < 2 ** 32 && this.span(b, 1)) || cpuFaults() !== 'lenient') return -1;
    this.read(b, WIN_BUF, 0, 1);
    return WIN_BUF[0];
  }
  // addr .. addr + len - 1 inside one backed range, or from the bus DRAM on into the range that goes on at its end (the
  // raw bank's: MM's bank 0 has a shot's Bayer block across it)
  span(addr, len) {
    addr >>>= 0;
    for (let i = 0; i < this.base.length; i++) if (addr >= this.base[i] && (addr - this.base[i]) + len <= this.size[i]) return true;
    const n = this.past(addr, len);
    return n > 0 && this.span(dramEnd(), n);
  }
  // a bus address of a boot's memory that only DMA reaches (busRanges dma_only)
  direct(addr, len) { return this.dmaOnly.some(([lo, hi]) => addr >= lo && addr + len <= hi); }
  // how many of the len bytes from addr, in the bus DRAM, lie past its end
  past(addr, len) { return this.dram(addr) ? Math.max(0, addr + len - dramEnd()) : 0; }
  // addr in the bus DRAM (the CPU's uncached view of the lab DRAM)
  dram(addr) { addr >>>= 0; return addr >= BUS_DRAM && addr - BUS_DRAM < DRAM_SIZE; }
  left(addr) {
    addr >>>= 0;
    let n = 0;
    for (let i = 0; i < this.base.length; i++) if (addr >= this.base[i] && addr - this.base[i] < this.size[i]) n = Math.max(n, this.size[i] - (addr - this.base[i]));
    return n;
  }
  // The bus as one device sees it under the strict mode's data-cache model (src/core/dcache.mjs, --strict cache): its
  // reads of the bus DRAM are shown to seen(offset in the machine's memory, length) before they are done. A device
  // takes it in this bus's place (src/machine.mjs), so without the model a read is what it was. A device model that
  // reads more than its unit takes (a stream whose length only its decoding finds) reads ahead() of it, which is not
  // shown, and then names the bytes the unit took with took(); shown: whether a view is there to show them to
  get shown() { return false; }
  ahead(addr, out, at = 0, len = out.length - at) { Bus.prototype.read.call(this, addr, out, at, len); }
  took() {}
  seenBy(seen) {
    const bus = this, v = Object.create(this);
    Object.defineProperty(v, 'shown', { value: true });
    v.took = (addr, len) => { if (len > 0 && bus.dram(addr)) seen(DRAM_OFF + ((addr >>> 0) - BUS_DRAM), len - bus.past(addr >>> 0, len)); };
    v.read = (addr, out, at = 0, len = out.length - at) => {
      v.took(addr, len);
      bus.read(addr, out, at, len);
    };
    return v;
  }
  // address_space_read / write on om1.bus of a range the caller checked with span() (or left()).
  read(addr, out, at = 0, len = out.length - at) {
    addr >>>= 0;
    if (addr >= BUS_DRAM && addr - BUS_DRAM < DRAM_SIZE) {
      const o = DRAM_OFF + (addr - BUS_DRAM), n = this.past(addr, len);
      out.set(U8.subarray(o, o + len - n), at);
      if (n) Bus.prototype.read.call(this, dramEnd(), out, at + len - n, n);
      return;
    }
    for (let i = 0; i < len; ) {
      const a = addr + i, page = Math.floor(a / 4096), po = a % 4096, n = Math.min(len - i, 4096 - po);
      const p = this.lvPages.get(page);
      if (p) out.set(p.subarray(po, po + n), at + i); else out.fill(0, at + i, at + i + n);
      i += n;
    }
  }
  // From now on note whether a byte of addr .. addr + len - 1 is written: an id for untouched(), or null for a range in
  // the bus DRAM, which the CPU's stores reach past this object. One range at a time.
  watch(addr, len) {
    addr >>>= 0;
    if (addr < BUS_DRAM + DRAM_SIZE && addr + len > BUS_DRAM) return null;
    this.watched = { id: ++watches, lo: addr, hi: addr + len, touched: false };
    return watches;
  }
  untouched(id) { return id !== null && this.watched?.id === id && !this.watched.touched; }
  write(addr, data, at = 0, len = data.length - at) {
    addr >>>= 0;
    if (addr >= BUS_DRAM && addr - BUS_DRAM < DRAM_SIZE) {
      const o = DRAM_OFF + (addr - BUS_DRAM), n = this.past(addr, len);
      U8.set(data.subarray(at, at + len - n), o);
      markDirty(o, len - n);
      invalidateRange(o, len - n);
      if (n) this.write(dramEnd(), data, at + len - n, n);
      return;
    }
    if (this.watched !== null && addr < this.watched.hi && addr + len > this.watched.lo) this.watched.touched = true;
    for (let i = 0; i < len; ) {
      const a = addr + i, page = Math.floor(a / 4096), po = a % 4096, n = Math.min(len - i, 4096 - po);
      let p = this.lvPages.get(page);
      if (!p) this.lvPages.set(page, p = new Uint8Array(4096));
      p.set(data.subarray(at + i, at + i + n), po);
      i += n;
    }
  }
}
