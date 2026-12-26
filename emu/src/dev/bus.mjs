// OM-Emu's DMA bus "om1.bus" as the OSD engine sees it, and its backed ranges:
// 0xA0000000 + DRAM size = the lab DRAM, and the two live-view bank ranges, the play module's banks (the board's
// play_banks and edit_pool, where it gives them) and REC's work pools (work_pool, hires_pool), RAM
// allocated lazily (zero until written; the ranges may overlap and share pages).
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
// The same register page holds the command words of the four NACH units (n = 0..3 at 0x98100c00 + 4n; the name is the
// firmware's: "NACH(n) is already enabled!!", its driver 0x500027e2, D; I: a cache of the uncached DRAM view
// 0xa0000000..0xbfffffff), with each unit's range at 0x98100c10 + 4n and 0x98100c20 + 4n. Bit 4 is a flush, polled
// until it is clear: the cache maintenance 0x50aa4866 writes it to all four, enabled or not, and the AV middleware's
// 0x50528cf0 to unit 3 (D). The lab has no such cache, so a flush is over at once: a write of 16 is taken and the word
// reads 0 (A-NACH-1). Any other value and the range words are UNKNOWN: the firmware's enable (unit 0, the reset head
// 0x500000d5) is not run here.
import { Unported, BUS, K_MMIO, K_RAM, addRegion, remapPages, ioMark, U8, DRAM_OFF, DRAM_SIZE, invalidateRange, markDirty, ctx } from '../core/mem.mjs';
import { hex8Digits } from '../util/hex.mjs';
import { cpuFaults } from '../core/cpufaults.mjs';

const BUS_DRAM = 0xA0000000;
const LV = [[0x95F6C000, 0xA0000000], [0xEE087000, 0xF533A000]];
const PAGE4K = 0x1000;

const WINREG = 0x98100000, WINREG_OFF = 0x58, WINREG_RESET = 0x17161514, WINDOW = 0xB8000000, WINDOW_SIZE = 0x08000000;
const SEGMENT = 2 ** 27, PAGE = 0x10000;
const NACH_OFF = 0xC00, NACH_UNITS = 4, NACH_FLUSH = 0x10;
const WIN_BUF = new Uint8Array(4);
let watches = 0;                              // (not the bus's: a machine restored from a snapshot gives no id twice)
export class Bus {
  // play: the board's play_banks [first, end) (src/fw/board.mjs; MM's banks 0x5a and 0x22, which the play module's
  // image programs use: docs/hle-gaps/4.3.md 4.3.38), rounded out to 4 KiB, or null; pool: its
  // edit_pool [first, end), the work buffers of the play module's edits (4.3.62), whole pages below the live-view
  // banks, or null; live: its lv_bank {base, size, count}, MM's live-view bank 0x0a, backed where the ranges above do not
  // hold it (the E144 family's at 0xdec39800 or 0xfaaf7400, src/fw/facts.mjs lvBank; the others' lies in E143's ranges
  // or the DRAM), or null; work: its work_pool [first, end), MM's pool of REC's work buffers (docs/hle-gaps/4.3.md
  // 4.3.89), rounded out to 4 KiB, below the live-view banks, or null; still: its still_pool [first, end), MM's pool of
  // the image library's pictures between a still's requests (4.3.92), rounded out alike, or null; hires: its hires_pool [first, end),
  // MM's pool for a High Res Shot on a tripod (4.3.93), as work: it lies over edit_pool and work_pool, as MM lays its
  // pools over one another for one mode at a time, and shares their pages; view: the body's view_bank {base, size,
  // count}, MM's bank 0x0e of the rec view's images, backed as live is, or null
  constructor(machine = null, play = null, pool = null, live = null, work = null, still = null, hires = null, view = null) {
    this.m = machine;
    this.winreg = WINREG_RESET;
    this.nach_flushes = 0;                    // A-NACH-1
    this.base = [BUS_DRAM, LV[0][0], LV[1][0]];
    this.size = [DRAM_SIZE, LV[0][1] - LV[0][0], LV[1][1] - LV[1][0]];
    if (play) {
      const lo = Math.floor(play[0] / PAGE4K) * PAGE4K, hi = Math.ceil(play[1] / PAGE4K) * PAGE4K;
      if (!(lo >= BUS_DRAM + DRAM_SIZE && hi <= 2 ** 32 && lo < hi)) throw new Error(`om1.bus: the play banks ${play.map((x) => '0x' + hex8Digits(x)).join('..')} are not above the bus DRAM`);
      this.base.push(lo); this.size.push(hi - lo);
    }
    if (pool) {
      if (!(pool[0] < pool[1] && pool[1] <= LV[0][0] && pool[0] % PAGE4K === 0 && pool[1] % PAGE4K === 0)) throw new Error(`om1.bus: the edit pool ${pool.map((x) => '0x' + hex8Digits(x)).join('..')} is not whole pages below the live-view banks`);
      this.base.push(pool[0]); this.size.push(pool[1] - pool[0]);
    }
    for (const [bank, name] of [[live, 'live-view bank'], [view, 'rec view bank']]) if (bank && !this.span(bank.base, bank.size * bank.count)) {
      const lo = Math.floor(bank.base / PAGE4K) * PAGE4K, hi = Math.ceil((bank.base + bank.size * bank.count) / PAGE4K) * PAGE4K;
      if (!(lo >= BUS_DRAM + DRAM_SIZE && hi <= 2 ** 32)) throw new Error(`om1.bus: the ${name} 0x${hex8Digits(bank.base)} is not above the bus DRAM`);
      this.base.push(lo); this.size.push(hi - lo);
    }
    if (work) {
      const lo = Math.floor(work[0] / PAGE4K) * PAGE4K, hi = Math.ceil(work[1] / PAGE4K) * PAGE4K;
      if (!(lo < hi && hi <= LV[0][0] && (!pool || lo >= pool[1]))) throw new Error(`om1.bus: the work pool ${work.map((x) => '0x' + hex8Digits(x)).join('..')} is not between the edit pool and the live-view banks`);
      this.base.push(lo); this.size.push(hi - lo);
    }
    if (still) {
      const lo = Math.floor(still[0] / PAGE4K) * PAGE4K, hi = Math.ceil(still[1] / PAGE4K) * PAGE4K;
      if (!(lo < hi && hi <= LV[0][0] && (!work || lo >= work[1]))) throw new Error(`om1.bus: the still pool ${still.map((x) => '0x' + hex8Digits(x)).join('..')} is not between the work pool and the live-view banks`);
      this.base.push(lo); this.size.push(hi - lo);
    }
    if (hires) {
      const lo = Math.floor(hires[0] / PAGE4K) * PAGE4K, hi = Math.ceil(hires[1] / PAGE4K) * PAGE4K;
      if (!(lo < hi && hi <= LV[0][0])) throw new Error(`om1.bus: the High Res pool ${hires.map((x) => '0x' + hex8Digits(x)).join('..')} is not below the live-view banks`);
      this.base.push(lo); this.size.push(hi - lo);
    }
    this.lvPages = new Map();                 // 4 KiB page number -> Uint8Array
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
    this.remap();
  }
  // the window register's read and write
  unknown(kind, off, size, value, dbg, why = '') {
    if (!dbg && this.m) this.m.stderr(`om-emu: buswin UNKNOWN ${kind} 0x${hex8Digits(WINREG + off)} size ${size} value 0x${hex8Digits(value)} pc 0x${hex8Digits(ctx.pc())}${why}`);
    throw BUS;
  }
  // the command word of one of the four NACH units (the file's head)
  nach(off, size) { return size === 4 && off >= NACH_OFF && off < NACH_OFF + 4 * NACH_UNITS && off % 4 === 0; }
  winregRead(off, size, dbg) {
    if (this.nach(off, size)) return 0;
    if (size !== 4 || off !== WINREG_OFF) this.unknown('read', off, size, 0, dbg);
    return this.winreg;
  }
  winregWrite(off, value, size, dbg) {
    if (dbg) throw BUS;
    if (this.nach(off, size) && value === NACH_FLUSH) { this.nach_flushes += 1; return; }
    if (size !== 4 || off !== WINREG_OFF) this.unknown('write', off, size, value, dbg);
    if ((value & 0xFFFFFF) !== (WINREG_RESET & 0xFFFFFF)) this.unknown('write', off, size, value, dbg, ' (bytes 0..2 other than 14 15 16)');
    const seg = this.winreg >>> 24;
    this.winreg = value >>> 0;
    // a store of the offset the window already has changes nothing: no remap, no kick
    if (value >>> 24 === seg) return;
    this.remap();
    if (this.onRemap) this.onRemap(value >>> 24);
  }
  // memory_region_set_alias_offset(window, segment << 27): the window's pages re-pointed
  remap() {
    const segBase = this.segBase(), n = WINDOW_SIZE / PAGE, regions = [];
    const dramPage = (k) => { const b = segBase + k * PAGE; return b >= BUS_DRAM && b + PAGE <= BUS_DRAM + DRAM_SIZE; };
    for (let k = 0; k < n;) {
      const dram = dramPage(k);
      let j = k + 1;
      while (j < n && dramPage(j) === dram) j++;
      const base = WINDOW + k * PAGE, size = (j - k) * PAGE;
      if (dram) regions.push({ base, size, kind: K_RAM, off: DRAM_OFF + (segBase + k * PAGE - BUS_DRAM), name: 'om1.bus-window (bus DRAM)' });
      else regions.push({ base, size, kind: K_MMIO, ram: true, name: 'om1.bus-window', dev: this.windowDev });
      k = j;
    }
    remapPages(WINDOW, WINDOW_SIZE, regions);
  }
  // the bus address of the window's first byte, and the one a CPU window address shows (beyond 4 GiB for segments
  // 0x20..0xff: unbacked)
  segBase() { return (this.winreg >>> 24) * SEGMENT; }
  busOf(a) { return this.segBase() + ((a >>> 0) - WINDOW); }
  windowRead(a, w, dbg) {
    const b = this.busOf(a);
    if (!(b < 2 ** 32 && this.span(b, w))) { if (!dbg) ioMark(); throw BUS; }      // unassigned: an I/O access, fault 2
    WIN_BUF.fill(0);
    this.read(b, WIN_BUF, 0, w);
    return (WIN_BUF[0] | WIN_BUF[1] << 8 | WIN_BUF[2] << 16 | WIN_BUF[3] << 24) >>> 0;
  }
  windowWrite(a, v, w, dbg) {
    const b = this.busOf(a);
    if (dbg || !(b < 2 ** 32 && this.span(b, w))) { if (!dbg) ioMark(); throw BUS; }
    WIN_BUF[0] = v & 0xff; WIN_BUF[1] = (v >>> 8) & 0xff; WIN_BUF[2] = (v >>> 16) & 0xff; WIN_BUF[3] = (v >>> 24) & 0xff;
    this.write(b, WIN_BUF, 0, w);
  }
  // cpu_memory_rw_debug, per 4 KiB page: a read fails (E14) when any byte lies on an unbacked bus range
  windowDbgRead(a, n) {
    const b = this.busOf(a);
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
  windowDbgWrite(a, bytes) {
    const b = this.busOf(a);
    for (let i = 0; i < bytes.length;) {
      const k = Math.min(bytes.length - i, 4096 - ((b + i) % 4096));
      if (b + i + k <= 2 ** 32 && this.span(b + i, k)) this.write(b + i, bytes, i, k);
      i += k;
    }
  }
  // a code fetch through the window outside bus DRAM: a live-view range is not modelled in the strict mode (Unported);
  // under --cpu-faults lenient mem.mjs cbIo reads its bytes through windowFetchByte (A-LVFETCH, FIDELITY 3.6)
  windowFetch(a) {
    const b = this.busOf(a);
    if (b < 2 ** 32 && this.span(b, 1) && cpuFaults() !== 'lenient') throw new Unported(`bus window: code fetch onto a live-view range (CPU 0x${hex8Digits(a)}, bus 0x${hex8Digits(b)})`);
    return -1;
  }
  // the byte a live-view range holds at CPU address a, or -1 (unbacked: the fetch faults 2)
  windowFetchByte(a) {
    const b = this.busOf(a);
    if (!(b < 2 ** 32 && this.span(b, 1)) || cpuFaults() !== 'lenient') return -1;
    this.read(b, WIN_BUF, 0, 1);
    return WIN_BUF[0];
  }
  // addr .. addr + len - 1 inside one backed range
  span(addr, len) {
    addr >>>= 0;
    for (let i = 0; i < this.base.length; i++) if (addr >= this.base[i] && (addr - this.base[i]) + len <= this.size[i]) return true;
    return false;
  }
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
    v.took = (addr, len) => { if (len > 0 && bus.dram(addr)) seen(DRAM_OFF + ((addr >>> 0) - BUS_DRAM), len); };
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
      const o = DRAM_OFF + (addr - BUS_DRAM);
      out.set(U8.subarray(o, o + len), at);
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
      const o = DRAM_OFF + (addr - BUS_DRAM);
      U8.set(data.subarray(at, at + len), o);
      markDirty(o, len);
      invalidateRange(o, len);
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
