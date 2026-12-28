// S-BOOTREG: the register files behind a boot from the reset vector (bin/boot.mjs, the machine's boot option;
// docs/hle-gaps/4.6.md 4.6.40; addresses E143's, D unless tagged). They stand in the lab stub's place, 0x80000000..
// 0x9fffffff below every device, for the pages the boot sets up and the lab has no model of: each word keeps what the
// firmware last wrote and starts at 0 (?: the hardware's reset values), but for the words named here.
//   CLEARS    bits a write starts and the unit clears itself, polled with no limit: they read 0
//             0x98100000, 400, 800 and 0x98101000, +0..+0xc, bit 4: the cores' cache operations
//             0x9b500a08 bit 0: CPM's commit (0x50163822..0x5016382c; A-CAMFE-2's word)
//   RELEASE   the reset head's release of CPUs 1 to 3 (0x500002b8, 0x500002e9, 0x50000318): bit 0 of the word starts
//             the core at the entry its word in 0x98d00140.. holds. onRelease(core, entry) is the harness's
// A boot knows its pages (known): the offsets and widths the firmware uses in them, as KNOWN below lists them. Any
// other access is refused, a bus error with a line on stderr, as in the lab stub. With known null every word is taken
// and `sites` has what was used, which is how the list was made (bin/boot.mjs --record).
// The cache arrays at 0x28900000 (0x5004e68a writes them from CPU 3) are a region of their own, storage nothing reads.
import { BUS, K_MMIO, addRegion, ctx, setStub } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const CLEARS = new Map([[0x9B500A08, 1]]);
for (const base of [0x98100000, 0x98100400, 0x98100800, 0x98101000]) for (let o = 0; o < 16; o += 4) CLEARS.set(base + o, 0x10);
const RELEASE = new Map([[0x9880042C, [1, 0x98D00140]], [0x98800430, [2, 0x98D00144]], [0x98800434, [3, 0x98D00148]]]);
// 0x98800334, the retry's own word when the A53 is late (0x5003cb9f): its one site; what it does is ?
const REFUSED = new Set([0x98800334]);
export const CACHE_ARRAYS = [0x28900000, 0x200000];

export class BootRegs {
  // known: Map(page number, a: >>> 12 -> [[first offset, last offset, widths (1 | 2 | 4)]]) or null (take everything);
  // values: [[address, word]] the words that do not start at 0
  constructor(machine, { known = null, values = [] } = {}) {
    this.m = machine;
    this.known = known;
    this.pages = new Map();              // page number -> its 4096 bytes
    this.sites = new Map();              // page number -> {reads, writes, words: Map(offset, widths), refused}
    this.onRelease = null;
    for (const [a, v] of values) this.put(a >>> 0, v, 4);
    addRegion({ base: CACHE_ARRAYS[0], size: CACHE_ARRAYS[1], kind: K_MMIO, name: 'om1.cache-arrays',
      dev: { read: (a, w) => this.get(a >>> 0, w), write: (a, v, w, dbg) => { if (dbg) throw BUS; this.put(a >>> 0, v, w); } } });
    setStub(this);
  }
  // Put the files behind the machine's devices: a word a device refuses (its bus error) is a word of its page's file, on
  // the same terms as a page no device has. The device's lines are held back during the access and dropped only when the
  // file has taken the word: what a device says of an access it served (the engine's errors of a list, a command's line),
  // or of one the file refuses too, goes on to stderr
  behind(regions) {
    for (const r of regions) {
      if (r.base === CACHE_ARRAYS[0]) continue;
      const dev = r.dev, m = this.m;
      const first = (f, rest) => {
        const was = m.held, lines = m.held = [], pass = () => { for (const l of lines) m.stderr(l); };
        let refused = false;
        try { return f(); } catch (e) { if (e !== BUS) throw e; refused = true; } finally { m.held = was; if (!refused) pass(); }
        try { return rest(); } catch (e) { pass(); throw e; }
      };
      r.dev = Object.assign(Object.create(dev), {
        read: (a, w, dbg) => first(() => dev.read(a, w, dbg), () => this.read(a, w, dbg)),
        write: (a, v, w, dbg) => first(() => dev.write(a, v, w, dbg), () => this.write(a, v, w, dbg)),
      });
    }
  }
  get(a, w) {
    const p = this.pages.get(a >>> 12);
    let v = 0;
    if (p !== undefined) for (let i = 0; i < w; i++) v |= p[(a & 0xfff) + i] << (8 * i);
    return v >>> 0;
  }
  put(a, v, w) {
    let p = this.pages.get(a >>> 12);
    if (p === undefined) this.pages.set(a >>> 12, p = new Uint8Array(4096));
    for (let i = 0; i < w; i++) p[(a & 0xfff) + i] = v >>> (8 * i);
  }
  takes(a, w) {
    if (REFUSED.has(a)) return false;
    if (this.known === null) return true;
    const o = a & 0xfff;
    for (const [lo, hi, widths] of this.known.get(a >>> 12) ?? []) if (o >= lo && o <= hi && (widths & w) !== 0) return true;
    return false;
  }
  note(a, w, kind) {
    let s = this.sites.get(a >>> 12);
    if (s === undefined) this.sites.set(a >>> 12, s = { reads: 0, writes: 0, refused: 0, words: new Map() });
    s[kind] += 1;
    if (kind !== 'refused') s.words.set(a & 0xfff, (s.words.get(a & 0xfff) ?? 0) | w);
  }
  refuse(kind, a, w, v, dbg) {
    if (!dbg) {
      this.note(a, w, 'refused');
      this.m.stderr(`om-emu: S-BOOTREG UNKNOWN ${kind} ${hex8(a)} size ${w} value ${hex8(v)} pc ${hex8(ctx.pc())}`);
    }
    throw BUS;
  }
  read(a, w, dbg) {
    a >>>= 0;
    if (!this.takes(a, w)) return this.refuse('read', a, w, 0, dbg);
    if (!dbg) this.note(a, w, 'reads');
    return this.get(a, w);
  }
  write(a, v, w, dbg) {
    a >>>= 0;
    if (dbg) throw BUS;
    if (!this.takes(a, w)) return this.refuse('write', a, w, v, dbg);
    this.note(a, w, 'writes');
    const was = w === 4 ? this.get(a, 4) : 0, clear = CLEARS.get(a);
    this.put(a, clear === undefined ? v : v & ~clear, w);
    const go = RELEASE.get(a);
    if (go !== undefined && w === 4 && (v & 1) !== 0 && (was & 1) === 0 && this.onRelease !== null) this.onRelease(go[0], this.get(go[1], 4));
  }
  // {page: {reads, writes, refused, words}}, the report's rows
  report() {
    return [...this.sites].sort((x, y) => x[0] - y[0]).map(([p, s]) => ({ page: hex8(p * 4096), words: s.words.size, reads: s.reads, writes: s.writes, refused: s.refused }));
  }
}
