// S-SMAPHF: the C3D vector core (DMP SMAPH-F; board c3d; docs/c3d-spec.md), the unit the firmware's OpenVG and EGL
// library draws the Color Creator's wheel on. The registers its render manager uses, the two command lists run by
// src/dev/c3dcore.mjs, the fill and the copy, and their three interrupts:
//
//   +0x10d4 / +0x10dc / +0x10d0   list 0 (geometry): address, count of 64-bit words, 1 starts it
//   +0x10e4 / +0x10ec / +0x10e0   list 1 (pixels): the same. The list that holds the end of the work (its register
//                                 0x008) completes RUN_NS later (A-C3D-TIME) with IRQ irqs.vg (A-C3D-DONE), which
//                                 +0x1020 = 0 acknowledges
//   +0x0010 / +0x0014 / +0x0018   the fill: first address, end address, value; +0x001c its control: 0x0f100201 starts
//                                 it, IRQ irqs.fill at its end, 0 acknowledges
//   +0x0c00 / +0x0c04             the copy: source, destination; +0x0c08 and +0x0c0c their sizes, +0x0c10 1 (the rows
//                                 turned over), +0x0c18 1 starts it, IRQ irqs.copy at its end, 0 acknowledges
//   +0x0058                       the status: bit 26 while a list's work runs
//   +0x0034, +0x0c1c, +0x1214, +0x1248, +0x1298: meaning unknown, accepted at the values the render manager writes
//
// The clock and reset page (board c3d.clock) is storage at the offsets the driver uses, any value kept and ignored:
// the model does not stop with its clock (A-C3D-CLOCK). Every other address, width, value, list register and drawing
// mode is refused by name on stderr and is a bus error: nothing is drawn that the evidence does not describe. The
// first refusal of the firmware's access stops the unit: what the list had drawn before it stays in memory, its
// outstanding work raises no interrupt, its lines go down, and every later access of the unit and of the clock page
// is refused with the first one's text (`refused`), until the machine is made again or restored to a state before it.
// Built by the machine on a board that gives c3d (src/machine.mjs); passive until the firmware writes it. S-C3D and
// S-C3DREQ (src/lab/c3d.mjs) are another thing: the lab's answers in place of the driver, on these bodies too.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';
import { Core, Refused, BOUNDS } from './c3dcore.mjs';

const SIZE = 0x2000, CLOCK_SIZE = 0x100, BUSY = 0x04000000, FILL_START = 0x0f100201;
// A-C3D-TIME: a list's work, a fill and a copy each take 1 ms of lab time (the chip's times are not known)
export const RUN_NS = 1e6;
// The registers with the values they take (null: any)
const REGS = new Map([
  [0x0010, null], [0x0014, null], [0x0018, [0]], [0x001c, [0, FILL_START]], [0x0034, [0]],
  [0x0c00, null], [0x0c04, null], [0x0c08, null], [0x0c0c, null], [0x0c10, [1]], [0x0c18, [0, 1]], [0x0c1c, [0x8000]],
  [0x1020, [0]], [0x10d0, [1]], [0x10d4, null], [0x10dc, null], [0x10e0, [1]], [0x10e4, null], [0x10ec, null],
  [0x1214, [0xffff, 0x100ffff]], [0x1248, [1]], [0x1298, [0]],
]);
const STATUS = 0x0058, LISTS = { 0x10d0: [0, 0x10d4, 0x10dc], 0x10e0: [1, 0x10e4, 0x10ec] };
const ACK = { 0x1020: 'vg', 0x001c: 'fill', 0x0c18: 'copy' };
const CLOCK = new Set([0x00, 0x04, 0x08, 0x0c, 0x20, 0x24, 0x28, 0x40, 0x50, 0x54, 0x58, 0x5c]);   // 0x08: the driver's own start-up writes it (its first module init)
// bounds, far above the library's: a list's words, and the bytes of a fill
const LIST_MAX = 0x10000, FILL_MAX = 4 * BOUNDS.image * BOUNDS.image;

export class C3d {
  // cfg: the board's c3d {base, clock, irqs: {vg, copy, fill}}
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.cfg = cfg;
    this.regs = new Map(); this.clockRegs = new Map();
    this.due = { vg: Infinity, copy: Infinity, fill: Infinity };   // the lab ns each unit's work ends at
    this.line = { vg: false, copy: false, fill: false };
    this.counts = { lists: 0, ends: 0, copies: 0, fills: 0 };  // done, none refused
    this.refused = null;                             // the first refusal's text: the unit has stopped
    this.core = new Core({ span: (a, n) => this.bus.span(a, n), read: (a, n) => this.load(a, n), write: (a, b) => this.store(a, b) });
    addRegion({ base: cfg.base, size: SIZE, kind: K_MMIO, name: 'om1.c3d',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    addRegion({ base: cfg.clock, size: CLOCK_SIZE, kind: K_MMIO, name: 'om1.c3dclk',
      dev: { read: (a, w, dbg) => this.clockAccess('read', a - cfg.clock, w, 0, dbg), write: (a, v, w, dbg) => { this.clockAccess('write', a - cfg.clock, w, v, dbg); } } });
    for (const q of Object.values(cfg.irqs)) intc.drive(q);
    clock.add({ next: () => Math.min(this.due.vg, this.due.copy, this.due.fill), fire: (at) => this.complete(at) });
  }
  unknown(kind, addr, size, value, dbg, why = '') {
    const text = `om1.c3d UNKNOWN ${kind} ${hex8(addr)} size ${size} value ${hex8(value)}${why ? ` (${why})` : ''}`;
    if (!dbg) { if (this.refused === null) this.stop(text); this.m.stderr(`om-emu: ${text} pc ${hex8(ctx.pc())}`); }
    throw BUS;
  }
  load(a, n) {
    if (!this.bus.span(a, n)) throw new Refused(`${n} bytes at ${hex8(a)}, not memory`);
    const b = new Uint8Array(n);
    this.bus.read(a, b);
    return b;
  }
  store(a, b) {
    if (!this.bus.span(a, b.length)) throw new Refused(`${b.length} bytes at ${hex8(a)}, not memory`);
    this.bus.write(a, b);
  }
  busy() { return Object.values(this.due).some((t) => t !== Infinity); }
  reg(off) {
    if (!this.regs.has(off)) throw new Refused(`+${off.toString(16)} was never written`);
    return this.regs.get(off);
  }
  // The first refusal: no work of the unit is outstanding any more, and its lines go down, because the firmware's
  // acknowledge would be refused and a line left up would never fall. The model's choice, not the chip's (spec 7)
  stop(text) {
    this.refused = text;
    for (const unit of Object.keys(this.due)) { this.due[unit] = Infinity; this.set(unit, false); }
  }
  // the reason to refuse every access of the firmware once one was refused
  stopped() { return `the unit stopped at its first refusal: ${this.refused}`; }
  read(off, size, dbg) {
    if (this.refused && !dbg) return this.unknown('read', this.cfg.base + off, size, 0, dbg, this.stopped());
    if (size !== 4 || off !== STATUS) return this.unknown('read', this.cfg.base + off, size, 0, dbg);
    return this.due.vg !== Infinity ? BUSY : 0;
  }
  clockAccess(kind, off, size, value, dbg) {
    if (this.refused && !dbg) return this.unknown(kind, this.cfg.clock + off, size, value, dbg, this.stopped());
    if (size !== 4 || !CLOCK.has(off) || (dbg && kind === 'write')) return this.unknown(kind, this.cfg.clock + off, size, value, dbg);
    if (kind === 'read') return this.clockRegs.get(off) ?? 0;
    this.clockRegs.set(off, value >>> 0);
    return 0;
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    const no = (why) => this.unknown('write', this.cfg.base + off, size, value, dbg, why);
    if (this.refused && !dbg) return no(this.stopped());
    if (dbg || size !== 4 || !REGS.has(off)) return no();
    const values = REGS.get(off);
    if (values && !values.includes(value)) return no(`known at ${values.map(hex8).join(', ')} only`);
    try {
      const unit = ACK[off];
      if (unit && value === 0) {
        if (this.due[unit] !== Infinity) throw new Refused(`an acknowledge while the ${unit} work runs`);
        this.set(unit, false);
      } else if (off in LISTS) this.list(...LISTS[off]);
      else if (unit) this[unit]();
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      return no(e.message);
    }
    this.regs.set(off, value);
  }
  set(unit, on) { this.line[unit] = on; this.intc.setLine(this.cfg.irqs[unit], on); }
  start(unit) {
    if (this.due[unit] !== Infinity) throw new Refused(`a start while the ${unit} work runs`);
    if (this.line[unit]) throw new Refused(`a start before the last ${unit} work was acknowledged`);
  }
  list(n, addr, count) {
    this.start('vg');
    const words = 2 * this.reg(count), at = this.reg(addr);
    if (!words || words > LIST_MAX) throw new Refused(`a list of ${words} words`);
    if (at & 7) throw new Refused(`a list at ${hex8(at)}, not on a 64-bit word`);
    const b = this.load(at, 4 * words), dv = new DataView(b.buffer);
    if (this.core.run(n, Array.from({ length: words }, (_, i) => dv.getUint32(4 * i, true)), at)) { this.due.vg = this.clock.t + RUN_NS; this.counts.ends += 1; }
    this.counts.lists += 1;
  }
  fill() {
    this.start('fill');
    const from = this.reg(0x10), to = this.reg(0x14);
    if (to <= from || (from | to) & 3) throw new Refused(`a fill of ${hex8(from)}..${hex8(to)}`);
    if (to - from > FILL_MAX) throw new Refused(`a fill of ${to - from} bytes, above ${FILL_MAX}`);
    if (!this.bus.span(from, to - from)) throw new Refused(`a fill of ${hex8(from)}..${hex8(to)}, not memory`);
    this.reg(0x18);
    this.store(from, new Uint8Array(to - from));     // the value 0 only
    this.counts.fills += 1;
    this.due.fill = this.clock.t + RUN_NS;
  }
  // The surface has its first row at the bottom, the destination at the top (flag 1)
  copy() {
    this.start('copy');
    const size = this.reg(0xc08), w = size & 0xffff, h = size >>> 16;
    this.reg(0xc10);
    if (!w || w !== h || this.reg(0xc0c) !== size) throw new Refused(`a copy of sizes ${hex8(size)} and ${hex8(this.reg(0xc0c))} (only equal square ones are known)`);
    if (w > BOUNDS.surface) throw new Refused(`a copy of ${w} x ${h}, above ${BOUNDS.surface}`);
    const n = 4 * w * h, a = this.reg(0xc00), b = this.reg(0xc04);
    for (const at of [a, b]) if (at & 3 || !this.bus.span(at, n)) throw new Refused(`a copy of ${n} bytes at ${hex8(at)}: not whole words of memory`);
    if (Math.abs(a - b) < n) throw new Refused(`a copy of ${hex8(a)} onto itself at ${hex8(b)}`);
    const src = this.load(a, n), out = new Uint8Array(src.length);
    for (let y = 0; y < h; y++) out.set(src.subarray(4 * w * (h - 1 - y), 4 * w * (h - y)), 4 * w * y);
    this.store(b, out);
    this.counts.copies += 1;
    this.due.copy = this.clock.t + RUN_NS;
  }
  complete(at) {
    for (const unit of Object.keys(this.due)) if (this.due[unit] <= at) { this.due[unit] = Infinity; this.set(unit, true); }
  }
}
