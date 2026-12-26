// S-IMGPIPEOLD: the image library's pipeline block at 0x9f000000 and the JPEG codec at 0x99900000 on the E144 family's
// boards (board imgpipeold; docs/model-survey.md finding 193), as far as the play module's view decode drives them: the
// library's request kind 11 (E144: the issue 0x5036209b, the handler 0x50345852, the parameters 0x50349b97, the set-up
// 0x50355502, the go 0x503555f8 -> 0x50356008, the end's handler 0x5035f339 and clean-up 0x50355613). The counterpart
// of src/dev/imgpipe.mjs (the OM-1's block at 0x9c200000), with other registers, two unit masks and not three, a power
// domain (src/dev/pwrdom.mjs) and a resizer whose program lies in the block. A register file and one program computed:
// a whole 4:2:2 file decoded and scaled down into a display buffer. Every other word, mask and go is refused (a bus
// error).
// Evidence: X, the words E144's own driver writes, recorded with the block a recorder, for eight requests of these masks
// and for one request on all 13 bodies (E144, E148, E139, E134, E137, E142, E140, E125, E145, E133, E130, E129, E132),
// word for word the same but for PROGRAMS below; the meanings are I, from the values over those requests and E143's
// units, unless tagged. Addresses E144's. The second set of units at 0x9f800000 (a job with +196 not 0, 0x503562c5) is
// not mapped.
//
// One run, in the driver's order:
//   the domain off  +0x0dc = 1, +0x0ec = 0x1000; once it is off again +0x108, +0x110, +0x0f0 = 0x1000, +0x0e0 = 1.
//     Every other write needs domain 0
//   the gate (0x50360721)  +0x104 = the units' mask & 0x1ffff000, +0x10c = the mask, both 0x1c100000 for this program;
//     +0x11c = its value | 0x11, then read without a limit until it is 0x100 (D): the model reads 0x100 at once. The
//     way back (0x50360776): +0x108, +0x110
//   the masks  +0x004 A and +0x00c B, 0x3061 and 0x101704. The end writes A to +0x010 and +0x000, B's low 20 bits, its
//     bits 20 and 21 moved up by one and 0x1000 to +0x018, and B to +0x008. Their units (D, 0x503562e3..): +0x200 (A
//     bit 13, the input), +0x400 (bit 12), +0x1c60 (bit 5, the prefilter), +0x800 (bit 6, the map), +0x2800, +0x2900
//     and +0x2a00 (B, the codec's), +0x3000 (the output), +0x9c20 (B bit 20, the resizer)
//   the words of the units: FIXED, and the ones that go with the picture (W)
//   the program  +0x10000 on, one word after the other, copied from the image each time (0x50357237). Its words are not
//     read; PROGRAMS has the three lengths, and the three words that go with each
//   the codec's start (0x503c7d2f)  +0x0008 = 0, +0x1000 = 0x8004, +0x100c = 0x8002, +0x1028 = +0x102c = 0xffff,
//     +0x1000 read and written with bit 0
//   the go  GO's words in their order, last +0x058 = 0x6800
//   the end  +0x070 bit 13 and +0x9c24 bit 0. IRQ 148 is high while +0x068 & +0x078 or +0x070 & +0x07c; its handler
//     writes both statuses back (1 to clear) and 0 to both enables, and takes +0x9c24 & +0x9c20 bit 0 as the end (phase
//     10). With bit 1, an end the model does not raise, some bodies write +0x060 = 0x6000 (E144 0x5035f391): accepted.
//     The codec's own IRQ 146 stays low: the library's wait ends without it (X), and whether a camera's codec raises it
//     at a whole file's end is ?
//
// A-IMGPIPEOLD-1 (I): the run takes RUN_NS, src/dev/imgpipe.mjs A-IMGPIPE-1's 1 ms of lab time.
// A-IMGPIPEOLD-2 (I): the arithmetic is A-IMGPIPE-2's: the prefilter's five taps the driver writes (+0x1c64.., the same
//   form as E143's +0x2e64.., 128 in all, X), then linear interpolation at the map's positions, the chroma at a pair's
//   even pixel; the output, format 770, Y Cb Y Cr a pixel pair as 3074. The resizer's program is not read.
// A-IMGPIPEOLD-3: the decoded picture goes from the codec to the resizer inside the model, and the work buffer both are
//   given (+0x290c, +0x9ce0) is left as it was: on E144 it lies past the lab's DRAM (0xb5f40600, X). One on the lab's
//   DRAM is refused, since what the firmware reads there later would be stale.
// Refused by name, each seen from the driver (X, its words): a reduction by more than 3.249 (the gate 0x1c110000, B
// 0x109704, +0x5d0 its codes, as E143's reduction unit), an enlargement (A 0x3041), a view of the picture's own size (A
// 0x3001), a 4:2:0 file (+0x28c8 0x20000), a stream given in parts (+0x2a0c, +0x084 in +0x07c's place), a part of the
// picture.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { JpegStream } from '../lab/jpeg.mjs';
import { hex8 } from '../util/hex.mjs';
import { RUN_NS, prefilter, resample } from './imgpipe.mjs';

const PIPE_SIZE = 0x20000, CODEC_SIZE = 0x2000, DOMAIN = 0;
export const A = 0x3061, B = 0x101704, GATE = 0x1c100000;
const B_LOW = B & 0xfffff, B_UP = (B & 0x300000) << 1, ALL = 0xffffffff;
// the words that go with the picture (I, checked in geometry())
export const W = {
  in_pitch: 0x26c, tap_x: 0x1c64, tap_x2: 0x1c68, tap_y: 0x1c6c, tap_y2: 0x1c70, tap_x_b: 0x1c80, tap_x2_b: 0x1c84, tap_y_b: 0x1c88, tap_y2_b: 0x1c8c,
  cx: 0x89c, cy: 0x8a0, ccx: 0x8a4, ccy: 0x8a8, ax: 0x8ac, ay: 0x8b0, cax: 0x8bc, cay: 0x8c0, dst_pitch: 0x30a4,
  x0: 0x9c70, y0: 0x9c74, src_size: 0x9cd8, src: 0x9ce0, src_area: 0x9ce4, dst: 0x9cf0, dst_x: 0x9d18, dcx: 0x9d20, dcy: 0x9d24, dst_size: 0x9d28,
  // a tile of the destination the resizer goes by (I: fewer rows and columns the larger the ratio; unused here)
  tile_rows: 0x9d2c, tile: 0x9d30, dst_last: 0x9d34,
  mcu_cols: 0x2908, work: 0x290c, work_pitch: 0x2910, work_rows: 0x2918, stream: 0x2a04, mcu_rows: 0x28c0, mcu_cols_b: 0x28cc, mcu_rows_b: 0x2894,
};
const RSZ_ENABLE = 0x9c20, RSZ_STATUS = 0x9c24, RSZ_END = 1;
const span = (a, b, v = 0) => Array.from({ length: (b - a) / 4 + 1 }, (_, i) => [a + 4 * i, v]);
// the words that were the same for every request of these masks (X); the zeros of each unit's page first
export const FIXED = new Map([
  ...span(0x270, 0x288), ...span(0x290, 0x2c8), ...span(0x4cc, 0x510), [0x534, 0], ...span(0x54c, 0x5cc), [0x5e0, 0], [0x860, 0], [0x8b4, 0], [0x8b8, 0], [0x8c4, 0], [0x8c8, 0], [0x8f8, 0],
  [0x1c74, 0], [0x1c78, 0], ...span(0x1c90, 0x1c98), [0x288c, 0], [0x2890, 0], [0x28c4, 0], [0x2900, 0], [0x2914, 0], [0x2a08, 0], ...span(0x2a14, 0x2a2c),
  ...span(0x3030, 0x303c), [0x3054, 0], [0x3058, 0], ...span(0x3060, 0x30a0), [0x30a8, 0], [0x30ac, 0], ...span(0x30b4, 0x30c4),
  ...span(0x9c38, 0x9c6c), ...span(0x9c78, 0x9cd0), [0x9cec, 0], ...span(0x9cf4, 0x9d14), [0x9d1c, 0], ...span(0x9d38, 0x9d64), ...span(0x9ec0, 0x9ec8),
  [0x270, 0x10000], [0x274, 0x76543210], [0x27c, 4], [0x280, 1], [0x284, 0x10000],                 // the input: a 770 picture, as E143's +0x470..
  [0x4dc, 0x10000], [0x4e0, 9], [0x504, 10],
  [0x1c60, 0x503], [0x1c7c, 0x503],                                                                 // the prefilter along x and y
  [0x8d0, 0x80000011], [0x8d8, 0x4000], [0x8dc, 0x4000], [0x8e0, 0x3fff], [0x8e4, 0x3fff], [0x8e8, 0x4000], [0x8ec, 0x4000], [0x8f0, 0x3fff], [0x8f4, 0x3fff], [0x964, 1],
  [0x2880, 2], [0x2898, 0x37e], [0x28c8, 0x30001], [0x2904, 1], [0x2920, 0x100],                    // the codec's side: MCUs of 8 lines, 4:2:2
  [0x2a00, 2], [0x2a0c, ALL], [0x2a10, ALL],                                                        // the stream: no limit
  [0x3064, 1], [0x30a0, 0x100], [0x30b0, 0x102], [0x30c8, 0x10], [0x30d4, 1],                       // the output: the format 770
  [RSZ_ENABLE, 0x1a40003], [0x9c28, 0x101c1], [0x9c2c, 0x80010001], [0x9c30, 0x61], [0x9c34, 4], [0x9c40, 0x5001], [0x9c4c, 0x44], [0x9c54, 0x7000000], [0x9c84, 0x1020102],
  [0x9cd4, 0x2200070], [0x9cdc, 0x200000], [0x9ce8, 0x20], [0x9e7c, 0x47f],
]);
// the resizer's program: its length, and the three words that go with it. 3369 words on E144, E148, E139, E134, E137,
// E142, E140, E125 and E145, 3140 on E133, 3138 on E130, E129 and E132 (X)
const PROGRAM = 0x10000, VARIANT = [0x28c, 0x30d0, 0x2884];
export const PROGRAMS = new Map([[3369, [11, 0x20, 0xb0000]], [3140, [10, 0x20, 0xa0000]], [3138, [10, 0x40, 0xa0000]]]);
const PROGRAM_MAX = Math.max(...PROGRAMS.keys());
// the block's own words: every value the driver gives each (X); null: any (the statuses, written 1 to clear)
const STATUS = [0x068, 0x070], ENABLES = [[0x068, 0x078], [0x070, 0x07c]], END = [0x070, 0x2000], GO_LAST = 0x058, GATE_STATE = 0x11c, GATE_ASK = 0x11, GATE_OPEN = 0x100;
const OWN = new Map([
  [0x000, [A]], [0x004, [A]], [0x010, [A]], [0x008, [0x1000, B]], [0x00c, [B]], [0x018, [B_LOW, B_UP, 0x1000]], [0x01c, [B_UP | B_LOW]],
  [0x014, [0x3000]], [0x040, [0x80000000]], [0x048, [0x4000]], [0x050, [0xc000]], [GO_LAST, [0x6800]], [0x060, [0x6000]], [0x068, null], [0x070, null], [0x078, [0]], [0x07c, [0x2000, 0]],
  [0x0c0, [1, 0]], [0x0dc, [1, 0x18e, 2, 0x3200]], [0x0e0, [8, 0x3a00, 2, 0xc, 0x180, 1]], [0x0e4, [0x1000, 0x80008461]], [0x0e8, [0x80008461, 0x1000]], [0x0ec, [0x1000, 0x4e0]], [0x0f0, [0x80, 0x4e0, 0x1000]],
  [0x104, [GATE]], [0x108, [GATE]], [0x10c, [GATE]], [0x110, [GATE]], [0x14000, [2]], [0x14004, [ALL]],
]);
const OUTSIDE = new Set([0x0dc, 0x0ec, 0x108, 0x110, 0x0f0, 0x0e0]);       // written while the domain is off
export const GO = [0x048, 0x040, 0x01c, 0x050, 0x01c, 0x014, 0x07c, 0x14000, 0x14004];
const READS = new Set([0x068, 0x070, 0x078, 0x07c, GATE_STATE, RSZ_ENABLE, RSZ_STATUS]);
const MASK_A = 0x004, MASK_B = 0x00c;
const MASK_OF = new Map([[MASK_A, 'A'], [MASK_B, 'B'], [0x104, 'of the gate'], [0x10c, 'of the gate']]);
const UNITS = new Set([...FIXED.keys(), ...Object.values(W), ...VARIANT]), NEED = [MASK_A, MASK_B, ...UNITS];
// the codec's words
export const J = { encode: 0x0008, mode: 0x1000, mode2: 0x100c, lim0: 0x1028, lim1: 0x102c };
const J_WORDS = new Map([[J.encode, 0], [J.mode2, 0x8002], [J.lim0, 0xffff], [J.lim1, 0xffff]]), J_DECODE = 0x8004, J_START = 0x8005;
const CHUNK = 1 << 18, STREAM_MAX = 1 << 26, RUNS_KEPT = 512, TAPS = 128;
const s32 = (v) => v | 0, up = (v, n) => Math.ceil(v / n) * n;

export class ImgPipeOld {
  // cfg: the board's imgpipeold {base, codec, irq, irq_codec}; power: its PowerDomains; bus: the machine's om1.bus
  constructor(machine, clock, intc, bus, power, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.power = power;
    this.cfg = { base: cfg.base, codec: cfg.codec, irq: cfg.irq, irq_codec: cfg.irq_codec };
    this.regs = new Map();             // offset -> value, without the program's
    this.jregs = new Map();
    this.written = new Set();          // the units' words written of the request
    this.program = 0;                  // the program's words written of the request
    this.go = null;                    // the block's words written since the codec's start, or null
    this.due = Infinity; this.pending = null;
    this.runs = 0; this.touched = false;
    this.log = [];                     // the newest runs, as ImgPipe's: {n, t_ns, stream, bytes, width, height, dst, pitch, dst_width, dst_height, ..}
    intc.drive(cfg.irq); intc.drive(cfg.irq_codec);
    addRegion({ base: cfg.base, size: PIPE_SIZE, kind: K_MMIO, name: 'om1.imgpipeold',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v >>> 0, w, dbg) } });
    addRegion({ base: cfg.codec, size: CODEC_SIZE, kind: K_MMIO, name: 'om1.jpegcodecold',
      dev: { read: (a, w, dbg) => this.jread(a - cfg.codec, w, dbg), write: (a, v, w, dbg) => this.jwrite(a - cfg.codec, v >>> 0, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  r(off) { return this.regs.get(off) ?? 0; }
  busy() { return this.pending !== null; }
  unknown(kind, addr, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.imgpipeold UNKNOWN ${kind} ${hex8(addr)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  update() { this.intc.setLine(this.cfg.irq, ENABLES.some(([s, e]) => (this.r(s) & this.r(e)) !== 0)); }
  read(off, size, dbg) {
    if (size !== 4 || !READS.has(off)) return this.unknown('read', this.cfg.base + off, size, 0, dbg);
    return this.r(off);
  }
  write(off, v, size, dbg) {
    const no = (why) => this.unknown('write', this.cfg.base + off, size, v, dbg, why);
    if (dbg || size !== 4 || (off & 3)) return no('');
    if (!this.power.on(DOMAIN) && !OUTSIDE.has(off)) return no('the block\'s domain is off');
    this.touched = true;
    if (off >= PROGRAM && off < PROGRAM + 4 * PROGRAM_MAX) {
      if (off !== PROGRAM && off !== PROGRAM + 4 * this.program) return no(`the resizer's program after its word ${this.program}`);
      this.program = (off - PROGRAM) / 4 + 1; return;
    }
    if (off === GATE_STATE) {
      if (v !== (this.r(off) | GATE_ASK) >>> 0) return no('the gate\'s request other than its value | 0x11');
      this.regs.set(off, GATE_OPEN); return;
    }
    if (OWN.has(off)) {
      const seen = OWN.get(off);
      if (seen !== null && !seen.some((x) => x >>> 0 === v)) return no(MASK_OF.has(off) ? `the unit mask ${MASK_OF.get(off)}: only the view decode's ${hex8(seen[0])} is modelled` : 'a value the view decode does not write');
      if (off === GO_LAST) {
        const why = this.busy() ? 'a start while a run is in progress' : this.start();
        if (why === null) { this.written.clear(); this.program = 0; this.go = null; }
        if (why) return no(why);
      } else if (off === MASK_A) {                                // a request's first unit word: what was written before is not its
        if (this.busy()) return no('a request\'s unit mask while a run is in progress');
        this.written.clear(); this.program = 0; this.go = null;
      } else if (this.go) this.go.push(off);
      this.regs.set(off, STATUS.includes(off) ? (this.r(off) & ~v) >>> 0 : v);
      if (off === MASK_A || off === MASK_B) this.written.add(off);
      this.update(); return;
    }
    if (off === RSZ_STATUS) {
      if (v !== 0) return no('the resizer\'s status written other than 0');
      this.regs.set(off, 0); return;
    }
    if (!UNITS.has(off)) return no('');
    this.written.add(off); this.regs.set(off, v);
  }
  jread(off, size, dbg) {
    if (size !== 4 || off !== J.mode) return this.unknown('read', this.cfg.codec + off, size, 0, dbg);
    return this.jregs.get(off) ?? 0;
  }
  jwrite(off, v, size, dbg) {
    const no = (why) => this.unknown('write', this.cfg.codec + off, size, v, dbg, why);
    if (dbg || size !== 4 || (off !== J.mode && !J_WORDS.has(off))) return no('');
    if (!this.power.on(DOMAIN)) return no('the block\'s domain is off');
    if (off === J.mode ? v !== J_DECODE && v !== J_START : v !== J_WORDS.get(off)) return no('only the decode of a whole file is modelled');
    this.touched = true;
    if (v === J_START && off === J.mode) {
      const lost = [J.mode, ...J_WORDS.keys()].filter((o) => !this.jregs.has(o));
      if (lost.length || this.busy() || this.go) return no(lost.length ? `the codec's start without ${lost.map((o) => `+0x${o.toString(16)}`).join(', ')}` : 'the codec\'s start while it runs');
      this.jregs.clear(); this.go = [];
    }
    this.jregs.set(off, v);
  }
  // The go's last word: the run the request's words describe, or the reason it is refused
  start() {
    const r = (o) => this.r(o), name = (o) => `+0x${o.toString(16)}`;
    if (r(GATE_STATE) !== GATE_OPEN) return 'the units\' gate is not open';
    if (this.go === null || this.go.join() !== GO.join()) return `the go's words ${this.go === null ? 'without the codec\'s start' : this.go.map(name).join(', ')}: only the view decode's ${GO.map(name).join(', ')} are modelled`;
    const lost = NEED.filter((o) => !this.written.has(o));
    if (lost.length) return `${lost.map(name).join(', ')} not written for this request`;
    const variant = PROGRAMS.get(this.program);
    if (!variant) return `a resizer's program of ${this.program} words: the known ones have ${[...PROGRAMS.keys()].join(', ')}`;
    const other = [...FIXED, ...VARIANT.map((o, i) => [o, variant[i]])].filter(([o, v]) => r(o) !== v >>> 0);
    if (other.length) return `the words ${other.map(([o, v]) => `${name(o)} ${hex8(r(o))} (${hex8(v)})`).join(', ')}: not the view decode's of a whole 4:2:2 file`;
    const g = this.geometry();
    if (typeof g === 'string') return g;
    const pic = this.decode(r(W.stream));
    if (typeof pic === 'string') return pic;
    const { components: c, width, height } = pic;
    if (c.length !== 3 || c[0].h !== 2 || c[0].v !== 1 || c.slice(1).some((x) => x.h !== 1 || x.v !== 1)) return `the stream's sampling ${c.map((x) => `${x.h}x${x.v}`)} is not 4:2:2, the mode of the codec's words`;
    if (width !== g.w || height !== g.h) return `the stream's ${width} x ${height} against the words' ${g.w} x ${g.h}`;
    // A-IMGPIPEOLD-2
    for (const x of c) x.samples = prefilter(prefilter(x.samples, x.width, x.height, g.taps[0], true), x.width, x.height, g.taps[1], false);
    this.runs += 1;
    this.pending = { out: resample(c[0].samples, c[1].samples, c[2].samples, g.w, c[1].width, g), row: g.bytes,
      rec: { n: this.runs, t_ns: this.clock.t, stream: r(W.stream), bytes: pic.bytes, width, height, work: g.work, dst: g.dst, pitch: g.pitch, dst_width: g.dw, dst_height: g.dh, dst_x: g.x, step: [g.ax, g.ay], from: [g.x0, g.y0], taps: g.taps } };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // The words that go with the picture, each as the library makes it from the request (X, eight requests), or why not
  geometry() {
    const r = (o) => this.r(o), size = (v) => [v & 0xffff, v >>> 16], [w, h] = size(r(W.src_size)), [dw, dh] = size(r(W.dst_size));
    if (!w || !h || (w | h) & 1) return `a source of ${w} x ${h}: only even sizes are modelled`;
    if (dw < 2 || dh < 2 || (dw & 1)) return `a destination of ${dw} x ${dh}`;
    // the steps of a destination pixel in the source and the first pixel's place from its centre, 4.12 fixed; the
    // centres
    const step = (n, m) => Math.floor(((n - 1) * 4096) / (m - 1)), ax = step(w, dw), ay = step(h, dh), cols = Math.ceil(w / 16), rows = Math.ceil(h / 8), pitch = 2 * up(w, 32);
    const want = [[W.cx, (w - 1) * 8], [W.cy, (h - 1) * 8], [W.ccx, (w - 1) * 8], [W.ccy, (h - 1) * 8], [W.ax, ax], [W.ay, ay], [W.cax, ax], [W.cay, ay],
      [W.x0, Math.trunc((-ax * (dw - 1)) / 2)], [W.y0, Math.trunc((-ay * (dh - 1)) / 2)], [W.dcx, -(dw - 1) * 2048], [W.dcy, -(dh - 1) * 2048], [W.dst_last, (dh - 1) * 65536 + dw - 1],
      [W.src_area, w * h], [W.in_pitch, pitch], [W.work_pitch, pitch], [W.work_rows, 8 * pitch], [W.mcu_cols, cols], [W.mcu_cols_b, cols], [W.mcu_rows, rows], [W.mcu_rows_b, rows],
      [W.src, r(W.work)], [W.tile_rows, r(W.tile) >>> 16], [W.tap_x_b, r(W.tap_x)], [W.tap_x2_b, r(W.tap_x2)], [W.tap_y_b, r(W.tap_y)], [W.tap_y2_b, r(W.tap_y2)]];
    const off = want.filter(([o, v]) => r(o) !== v >>> 0);
    if (off.length) return `${off.map(([o, v]) => `+0x${o.toString(16)} ${hex8(r(o))} (${hex8(v)})`).join(', ')}: not the words of ${w} x ${h} to ${dw} x ${dh} (a part of a picture is not modelled)`;
    const tap = (a, b) => [r(a) & 0xffff, r(a) >>> 16, (r(b) << 16) >> 16], taps = [tap(W.tap_x, W.tap_x2), tap(W.tap_y, W.tap_y2)];
    for (const t of taps) if (t[0] + 2 * t[1] + 2 * t[2] !== TAPS) return `the prefilter's taps ${t} do not make ${TAPS}`;
    const x = r(W.dst_x), to = r(W.dst_pitch), bytes = 2 * dw, dst = (r(W.dst) + 2 * x) >>> 0, work = r(W.work);
    if ((x & 1) || 2 * x + bytes > to) return `the destination's x ${x}, ${dw} pixels, at a pitch of ${to} bytes`;
    if (!this.bus.span(dst, (dh - 1) * to + bytes)) return `the destination's ${dh} rows of ${bytes} bytes from ${hex8(dst)} (pitch ${to}) are not on the bus's memory`;
    if (this.bus.dram(work)) return `the work buffer ${hex8(work)} is on the lab's DRAM: not modelled (A-IMGPIPEOLD-3)`;
    return { w, h, dw, dh, ax, ay, x0: (w - 1) * 2048 + s32(r(W.x0)), y0: (h - 1) * 2048 + s32(r(W.y0)), taps, x, pitch: to, bytes, dst, work };
  }
  // the file at addr, read in pieces to its EOI: the picture, or why it is refused
  decode(addr) {
    const jpeg = new JpegStream();
    for (;;) {
      const at = jpeg.length, n = Math.max(CHUNK, at), len = Math.min(n, this.bus.left(addr + at), STREAM_MAX - at);
      if (!len) return `the stream at ${hex8(addr)}: ${at ? jpeg.short : 'not on the bus\'s memory'}`;
      const bytes = new Uint8Array(len);
      this.bus.ahead(addr + at, bytes);
      let pic;
      try { pic = jpeg.push(bytes); } catch (e) {
        if (!(e instanceof RangeError)) throw e;
        this.bus.took(addr + at, jpeg.at - at);
        return `the stream at ${hex8(addr)}: ${e.message}`;
      }
      this.bus.took(addr + at, (pic === null ? jpeg.length : pic.bytes) - at);
      if (pic !== null) return pic;
    }
  }
  // the lab clock: the destination's rows written, the end raised
  complete(at) {
    if (this.due > at) return;
    const { rec, out, row } = this.pending;
    this.due = Infinity; this.pending = null;
    for (let y = 0; y < rec.dst_height; y++) this.bus.write(rec.dst + y * rec.pitch, out, y * row, row);
    this.log.push(rec);
    if (this.log.length > RUNS_KEPT) this.log.shift();
    this.regs.set(RSZ_STATUS, this.r(RSZ_STATUS) | RSZ_END);
    this.regs.set(END[0], (this.r(END[0]) | END[1]) >>> 0);
    this.update();
  }
  // the newest run, or null before the first end
  last() { return this.log.at(-1) ?? null; }
}
