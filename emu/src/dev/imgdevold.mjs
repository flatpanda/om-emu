// S-IMGDEV on the older boards (docs/model-survey.md finding 224; opt-in, OM_EMU_REC_WB=develop; E144, E139, E130): a
// still's picture computed from its Bayer frame by the stages the image library set up in the pipeline block at
// 0x9f000000, whose form `e144` pipeform.mjs has. imgdev.mjs does the same for E143, and its arithmetic is used here.
// While REC_IMAGE runs the library natively the block (imgpipeold.mjs) hands every access to this file: the units' words
// are kept as they are written, and the go is read. Evidence D unless tagged, E144's addresses.
//
// A still's goes (X: E144, E139 and E130 at a low sensitivity):
//   develop   kind 0: the output 1 to the codec (0xc800, in two halves), the output 2 in memory, the view of 1024 x 768,
//             through a reduction and a resizer. Two goes: the codec measures (its mode 0x8029), then writes (0x8009)
//   view      kind 3: that view from memory to the codec, 0x6800, the output 2 the thumbnail; measured, then written
//   thumbnail the codec alone, 0x6000 over the picture in memory
//   passes    on E144, before them: two of kind 0 and one of kind 4, without the codec, which make the noise filter's
//             smaller pictures and levels; the develop go then has the map on at 1:1 and the filter's level mode 3
// Its words stay in the driver's tables and come again with playback's requests: A-IMGPIPEOLD-12 (kept.left here).
// Computed: the levels (+0x568), the interpolation and the colour (+0x1040; the matrix +0x1090, the tone tables +0xa800,
// +0xac00, +0xb000 or one for all at +0xa400, the luminance +0xb400: 0x5035725c), 8 bits by the writer, then the codec.
//
// Assumed, with imgdev.mjs's A-DEMOSAIC-1 and A-IMGDEV-1, -2, -3 and -5:
// A-STAGE8-1 the stage 8 passes the picture, although its noise filter and its sharpness are on (+0x18c8 bits 2 and 0
//            clear): the registers give their parameters and not their rule
// A-NOISECHAIN-1 the passes before the develop go write nothing, and that go ignores what it would read of them
//            (+0x1880..+0x188c, which must be places that they were to write)
// A-JPEGJOIN-1 a picture coded in two halves (+0x28c8 0x10005, codec +0x1078 4) lies in memory as one stream, joined at
//            +0x2994, which is the primary's address (X)
// A-LENSDATA-1 lens data that is neutral passes the picture: the stage 5 with data of 0, and the map with a record whose
//            coefficients are 0 but for its scale, which enlarges the picture about its middle (+0x954, +0x958)
// A-OLDFRAME-1 the Bayer frame is the lab's own, handed to the block for the address that the reader's page names: on
//            E144 and E139 the lab's memory ends before it. It holds the part the picture is made of, which begins with
//            the first site (+0x9d34), and is mirrored at its edges
// A-OLDENDS-1 the codec's end comes first, then the pipeline's, with all its enabled bits but the codec's stop
// A-IMGDEV-4 covers the stage 18 (edge), which is on where the map enlarges.
// Anything else is refused by name: another stage, another format or geometry, side tables, a lens record that bends.
import { hex8 } from '../util/hex.mjs';
import { coefficients, jpegOf } from '../lab/jpegfull.mjs';
import { seg } from '../lab/jpeg.mjs';
import { FORMS, routeOf } from './pipeform.mjs';
import { curves, developed, levels, no, said } from './imgdev.mjs';
import { RUN_NS, pairPlanes, resample } from './imgpipe.mjs';
import { AFTER_STILL, MANY, scaled } from './imgpipeold.mjs';

const F = FORMS.e144, reg = (o) => `+0x${o.toString(16)}`;
const A = 0x004, B = 0x00c, GO = 0x058, STATUS = [0x068, 0x070], LINE = [[0x068, 0x078], [0x070, 0x07c], [0x070, 0x084], [0x068, 0x088], [0x070, 0x08c]];
const ENDS = 0x070, ENABLED = [0x07c, 0x084], ENABLED_ALONE = 0x08c, STOP = 0x1000000, RSZ_STATUS = 0x9c24, GATE_STATE = 0x11c, GATE_ASK = 0x11, GATE_OPEN = 0x100;
const G_HALVES = 0xc800, G_CODEC = 0x6800, G_MEMORY = 0x800, G_ALONE = 0x6000;
const UNITS = 0x200, END = 0x10000, PROGRAM = [0x10000, 0x14000], CLOCKS = [0x14000, 0x14004];
// the block's own words that a still writes (X), and what it reads
const BLOCK = new Set([0x000, 0x004, 0x008, 0x00c, 0x010, 0x014, 0x018, 0x01c, 0x040, 0x048, 0x050, 0x058, 0x060, 0x068, 0x070, 0x078, 0x07c, 0x084, 0x088, 0x08c, 0x0c0, 0x0dc, 0x0e0, 0x0e4, 0x0e8, 0x0ec, 0x0f0, 0x104, 0x108, 0x10c, 0x110, 0x11c]);
const READ = new Set([0x018, 0x068, 0x070, 0x078, 0x07c, 0x084, 0x088, 0x08c, 0x11c, 0x2a0c, 0x2a10, 0x9c20, 0x9c24]);
const W = { pitch: 0x26c, format: 0x27c, size: 0x9cd8, src: 0x9ce0, dst: 0x9cf0, cx: 0x9d20, cy: 0x9d24, dsize: 0x9d28, last: 0x9d34, stream: 0x2a04, join: 0x2994, mode: 0x28c8, limit: 0x2a10,
  work: 0x290c, work_pitch: 0x2910, cols: 0x2908, rows: 0x28c0 };
const RAW = 0x700, YC = 4, HALVES = 0x10005, WHOLE = 0x10003;
// the map at 1:1 (X: E144's last pass)
const UNITY = [[0x8ac, 0x1000], [0x8b0, 0x1000], [0x8bc, 0x1000], [0x8c0, 0x1000], [0x8b4, 0], [0x8b8, 0], [0x8c4, 0], [0x8c8, 0], [0x8d8, 0x4000], [0x8dc, 0x4000], [0x8e0, 0x3fff], [0x8e4, 0x3fff], [0x8e8, 0x4000], [0x8ec, 0x4000], [0x8f0, 0x3fff], [0x8f4, 0x3fff], [0x964, 1]];
// what is under it: +0x8d0 (0x3300 the distortion), a record's six coefficients and its middle one of 1.0 (+0x908), its
// scale in 65536ths along x and y (X: records put into a still's request at the packer's entry, E144, E139 and E130)
const MAP_ON = 0x8d0, FLAT = 0x80000011, BENT = 0x80003311, RECORD = [[0x8fc, 0], [0x900, 0], [0x904, 0], [0x908, 0x100000], [0x90c, 0], [0x910, 0], [0x914, 0]], SCALE = [0x954, 0x958], ONE = 0x10000;
// the stage 5 with data of 0 (X, the same way; +0x1ebc and +0x1ec0 are the picture's)
const LENS = [[0xc3c, 2], [0xc40, 0x270027], [0x1e64, 3], [0x1e68, 0xc0013fff], [0x1eb0, 0x80800000], [0x1eb4, 0x1000], [0x1eb8, 0x1000], [0x1ec8, 0x7e8000], [0x1ecc, 0x100000], [0x1ed4, 0x7e8000], [0x1ed8, 0x100000], [0x1edc, 0x4000800], [0x1ee0, 0x2000100], [0x1ee8, 1]];
const PATH = /^(edge < (?=map))?(map < )?(noise < )?colour < (lens < )?levels < reader$/;
const TABLES = { stage: 7, matrix: 0x1090, three: [0xa800, 0xac00, 0xb000], all: F.tables.tone, luma: F.tables.luma };
const COLOUR = 0x1040, SIDE = 0x1003, FILTER = 0x18c8, SMALLER = [0x1880, 0x1884, 0x1888, 0x188c];
// the codec
const J = { ack: 0x0000, on: 0x0004, encode: 0x0008, reset: 0x000c, mode: 0x1000, init: 0x1004, status: 0x1008, mode2: 0x100c, flag: 0x1014, len: 0x1020, len_hi: 0x1024, lim0: 0x1028, lim1: 0x102c, mcus: 0x1058, mcus_hi: 0x105c, width: 0x1060, height: 0x1064, flag2: 0x1078 };
const MEASURE = 0x20, START = 1, ENCODE = 0x8008, QUANT = [0x1c00, 0x1c80], HUFF = [[0x00, 0x1200, 0x1300, 12], [0x10, 0x1280, 0x1400, 162], [0x01, 0x1240, 0x1340, 12], [0x11, 0x12c0, 0x1800, 162]];
const J_FIXED = [[J.mode2, 0x8200], [0x1068, 2], [0x1070, 0x10], [0x1074, 0], [0x10a0, 0x100], [0x10a4, 1], [0x10b8, 0x1100], [0x10bc, 0x11]];
const J_WORDS = (o) => (o <= 0xc || o >= 0x1000 && o < 0x1d00) && !(o & 3);

// the picture's middle part at its own size, by the scale along x and y about its middle
function enlarged({ w, h, y, cb, cr }, [sx, sy]) {
  const rows = resample(y, cb, cr, w, w >> 1, { dw: w, dh: h, ax: 4096 * sx, ay: 4096 * sy, x0: (w - 1) * 2048 * (1 - sx), y0: (h - 1) * 2048 * (1 - sy), bytes: 2 * w });
  for (let i = 0, p = 0; p < rows.length; i++, p += 4) { y[2 * i] = rows[p]; cb[i] = rows[p + 1]; y[2 * i + 1] = rows[p + 2]; cr[i] = rows[p + 3]; }
  return { w, h, y, cb, cr };
}

export class ImgDevOld {
  // pipe: the ImgPipeOld; frame({stride, width, height}): the packed Bayer frame of that geometry (rawscene.mjs)
  constructor(pipe, frame) {
    this.pipe = pipe; this.bus = pipe.bus; this.frame = frame;
    // the codec's words, and when a table was written last: they stay from one still to the next, whose driver writes the
    // Huffman tables and a tone table that has not changed no second time (X)
    this.kept = pipe.kept ??= { j: new Map(), newest: new Map(), count: 0, left: new Map() };
    this.j = this.kept.j; this.newest = this.kept.newest;
    this.started = false; this.pending = null;
    this.picture = null;                          // the develop go's: {w, h, y, cb, cr, words, dct}
    this.made = new Map();                        // the places the passes would have written -> their filter mode
    this.computed = 0; this.repeats = 0; this.passes = 0; this.views = 0; this.alone = 0; this.measures = 0; this.overs = 0;
    this.refused = null; this.streams = [];       // {what, at, w, h, bytes, stream} of each stream written
    this.ran = new Set();
  }
  r(o) { return this.pipe.regs.get(o) ?? 0; }
  busy() { return this.pending !== null; }
  read(off, size, dbg) {
    if (size !== 4 || !READ.has(off)) return this.pipe.unknown('read', this.pipe.cfg.base + off, size, 0, dbg, 'a still\'s');
    return this.r(off);
  }
  write(off, v, size, dbg) {
    const P = this.pipe, bad = (why) => P.unknown('write', P.cfg.base + off, size, v, dbg, why);
    if (dbg || size !== 4 || off & 3) return bad('');
    if (off >= PROGRAM[0] && off < PROGRAM[1]) return undefined;
    if (!(off >= UNITS && off < END) && !BLOCK.has(off) && !CLOCKS.includes(off)) return bad('a still\'s');
    P.touched = true;
    if (off === GATE_STATE) { if (v !== (this.r(off) | GATE_ASK) >>> 0) return bad('the gate\'s request other than its value | 0x11'); P.regs.set(off, GATE_OPEN); return undefined; }
    if (off >= UNITS && off < END && off !== RSZ_STATUS && this.pending) return bad('a unit\'s word while a run is in progress');
    P.regs.set(off, STATUS.includes(off) ? (this.r(off) & ~v) >>> 0 : v);
    if (off >= 0xa400) this.newest.set(off, this.kept.count);
    if (AFTER_STILL.has(off)) this.kept.left.set(off, (this.kept.left.get(off) ?? new Set()).add(v));
    if (off === GO) {
      const why = this.pending ? 'a start while a run is in progress' : this.go(v);
      if (why !== null) { this.refused ??= why; return bad(`S-IMGDEV, OM_EMU_REC_WB=develop: ${why}; without it the lab's picture is recorded`); }
    }
    this.lines(); return undefined;
  }
  lines() {
    const P = this.pipe, on = (l) => l.some(([s, e]) => (this.r(s) & this.r(e)) !== 0);
    P.intc.setLine(P.cfg.irq, on(LINE.slice(0, 3))); P.intc.setLine(P.cfg.irq_work, on(LINE.slice(3)));
  }
  jread(off, size, dbg) {
    if (size !== 4 || ![J.mode, J.status, J.len, J.len_hi].includes(off)) return this.pipe.unknown('read', this.pipe.cfg.codec + off, size, 0, dbg, 'a still\'s');
    return this.j.get(off) ?? 0;
  }
  jwrite(off, v, size, dbg) {
    const P = this.pipe;
    if (dbg || size !== 4 || !J_WORDS(off)) return P.unknown('write', P.cfg.codec + off, size, v, dbg, 'a still\'s');
    if (off === J.ack) { P.intc.setLine(P.cfg.irq_codec, false); return undefined; }
    this.j.set(off, v);
    if (off === J.mode && (v & ~MEASURE) === (ENCODE | START)) this.started = true;
    return undefined;
  }
  // the go's last word: null, or why it is refused
  go(v) {
    const got = said(() => {
      if (v === G_ALONE) this.thumbnail();
      else if (v === G_MEMORY) this.pass();
      else if (v === G_HALVES || v === G_CODEC) this.codec_go(v);
      else no(`the go's last word ${hex8(v)}`);
      return null;
    });
    this.kept.count += 1;
    if (got !== null) return got;
    this.pipe.due = this.pipe.clock.t + RUN_NS;
    return null;
  }
  outs() { const o = routeOf(F, (x) => this.r(x)); if (typeof o === 'string') no(o); return o; }
  route() {
    const outs = this.outs();
    if (outs.some((o) => o.full || o.select)) no(`the outputs ${outs.map((o) => `${o.output}: ${o.ops.join(' < ')}${o.full ? ' full' : ''}${o.select ? ` level ${o.select}` : ''}`).join('; ')}`);
    return outs;
  }
  codec_go(v) {
    const outs = this.route(), [main] = outs, ops = main.ops.join(' < ');
    if (!this.started) no('the go without the codec\'s start');
    if (main.output !== 1) no(`the codec without the output 1`);
    if (outs.length > 2) no(`${outs.length} outputs with the codec`);
    const mode = this.r(W.mode), halves = mode === HALVES;
    if (mode !== HALVES && mode !== WHOLE || halves !== (v === G_HALVES)) no(`the codec's side ${reg(W.mode)} ${hex8(mode)} with the go ${hex8(v)}`);
    let pic;
    if (PATH.test(ops)) pic = this.develop(main);
    else if (ops === 'reader') pic = this.from_memory();
    else no(`the codec's picture from ${ops}: the stage ${this.stranger(main)} is not modelled in a still`);
    const { stream, over, measure } = this.encode(pic, this.r(halves ? W.join : W.stream), halves);
    if (halves) this.ran.add('A-JPEGJOIN-1');
    this.pending = { stream, over, measure, at: this.r(halves ? W.join : W.stream), extra: this.second(outs, pic), alone: false, step: 0 };
  }
  stranger(out) { const i = out.ops.findIndex((x) => !['reader', 'levels', 'lens', 'colour', 'noise', 'map', 'edge'].includes(x)); return i < 0 ? out.stages.join(' < ') : `${out.stages[i]} (${out.ops[i]})`; }
  need(list, what) {
    const off = list.filter(([o, v]) => this.r(o) !== v >>> 0);
    if (off.length) no(`${what}: ${off.map(([o, v]) => `${reg(o)} ${hex8(this.r(o))} (${hex8(v)})`).join(', ')}`);
  }
  // the output 1: w x h, taken 1:1 from the source's column x and row y on
  one() {
    const s = this.r(W.dsize), w = s & 0xffff, h = s >>> 16, x = ((this.r(W.last) & 0xffff) - (w - 1)) / 2, y = ((this.r(W.last) >>> 16) - (h - 1)) / 2, src = this.r(W.size);
    if (!w || !h || w & 1 || h & 1) no(`a picture of ${w} x ${h}`);
    this.need([[W.cx, -(w - 1) * 2048], [W.cy, -(h - 1) * 2048]], 'the picture\'s centre');
    if (x < 0 || y < 0 || x % 2 || y % 2 || x + w > (src & 0xffff) || y + h > src >>> 16) no(`${w} x ${h} from ${x}, ${y} of ${src & 0xffff} x ${src >>> 16}`);
    return { w, h, x, y };
  }
  // kind 0's last go: the picture from the frame, or the one kept where only the codec's side has changed
  develop(main) {
    const r = (o) => this.r(o), at = this.one(), mode = r(FILTER) >>> 4 & 3;
    this.need([[W.format, RAW], [COLOUR, SIDE]], 'the reader\'s format or the colour stage\'s side tables and first site');
    const scale = main.ops.includes('map') ? this.map(at) : [1, 1];
    if (main.ops.includes('edge') !== scale.some((v) => v < 1)) no(`the stage 18 (edge) ${main.ops.includes('edge') ? 'on' : 'off'} with the lens' record's scale of ${scale.join(', ')}`);
    if (main.ops.includes('edge')) this.ran.add('A-IMGDEV-4');
    if (main.ops.includes('lens')) {
      const off = [...LENS, [0x1ebc, (at.w - 1) * 8], [0x1ec0, (at.h - 1) * 8], ...Array.from({ length: 64 }, (_, i) => [0x1e00 + 4 * i, 0]).filter(([o]) => !LENS.some(([x]) => x === o) && o !== 0x1ebc && o !== 0x1ec0)].filter(([o, v]) => r(o) !== v >>> 0);
      if (off.length) no(`the stage 5 (lens) with data that is not neutral: ${off.map(([o, v]) => `${reg(o)} ${hex8(r(o))} (${hex8(v)})`).join(', ')}`);
      this.ran.add('A-LENSDATA-1');
    }
    if (main.ops.includes('noise')) {
      if (mode === 3) {
        const lost = SMALLER.filter((o) => !this.made.has(r(o)));
        if (lost.length || ![...this.made.values()].includes(2)) no(`the noise filter's level mode 3 reads ${(lost.length ? lost : SMALLER).map((o) => `${reg(o)} ${hex8(r(o))}`).join(', ')}, which no pass before it was to write${lost.length ? '' : ' (no kind 4)'}`);
        this.ran.add('A-NOISECHAIN-1');
      } else if (mode) no(`the noise filter's level mode ${mode} (${reg(FILTER)} ${hex8(r(FILTER))}) with the codec`);
      if (!(r(FILTER) & 4) || !(r(FILTER) & 1)) this.ran.add('A-STAGE8-1');
    }
    const words = this.words();
    if (this.picture && words === this.picture.words) { this.repeats += 1; return this.picture; }
    this.picture = null;
    const six = levels(r, F.levels), colour = curves(r, (o) => this.latest(o), TABLES), stride = r(W.pitch) / 16 * 10, G = { stride, width: at.w, height: at.h, crop: [at.w, at.h] };
    if (!Number.isInteger(stride) || stride < at.x + at.w) no(`a pitch of ${r(W.pitch)} bytes for ${at.w} sites`);
    if (at.x || at.y) no(`a picture from the site ${at.x}, ${at.y} on: only the frame's first was recorded`);
    const bytes = this.frame(G), row = r(W.pitch);
    this.ran.add('A-OLDFRAME-1');
    const made = developed({ window: { w: at.w, h: at.h, dw: at.w, dh: at.h, x: 0, y: 0 }, sites: six, colour }, (y, b) => b.set(bytes.subarray(y * row, y * row + b.length)));
    this.picture = { ...(scale.some((v) => v !== 1) ? enlarged(made, scale) : made), words, dct: null };
    this.computed += 1;
    return this.picture;
  }
  // the map of a still at its own size: the lens' record's scale along x and y, [1, 1] without a record or with a neutral
  // one. A coefficient is refused: how the map bends by them is not read
  map(at) {
    const r = (o) => this.r(o), mode = r(MAP_ON);
    this.need([...UNITY, [0x89c, (at.w - 1) * 8], [0x8a0, (at.h - 1) * 8], [0x8a4, (at.w - 1) * 8], [0x8a8, (at.h - 1) * 8], [0x9c70, -(at.w - 1) * 2048], [0x9c74, -(at.h - 1) * 2048]], 'the map of a still that is not 1:1');
    if (mode === FLAT) return [1, 1];
    if (mode !== BENT) no(`the map's mode ${reg(MAP_ON)} ${hex8(mode)}`);
    this.need(RECORD, 'the lens\' distortion record is not neutral');
    const scale = SCALE.map((o) => r(o) / ONE);
    if (scale.some((v) => !(v > 0.5 && v <= 1))) no(`the lens' record's scale of ${scale.join(', ')} (${SCALE.map((o) => `${reg(o)} ${hex8(r(o))}`).join(', ')}): the picture would reach past the frame`);
    this.ran.add('A-LENSDATA-1');
    return scale;
  }
  // of the one table for the three colours and the three tables, those written last (0x5035725c writes the one or the
  // three, and none where the job before had them: which the stage takes has no word that is known)
  latest(o) {
    const last = (l) => Math.max(...l.map((x) => this.newest.get(x) ?? -1)), one = last([TABLES.all]), three = last(TABLES.three);
    return o === TABLES.luma ? this.newest.has(o) : (o === TABLES.all) === (one >= three) && this.newest.has(o);
  }
  words() {
    let s = '';
    for (const [a, b] of [[0x26c, 0x270], [0x568, 0x590], [0x89c, 0x968], [0xc3c, 0xc44], [0x1040, 0x1460], [0x1880, 0x1a40], [0x1e00, 0x1f00], [0x9cd8, 0x9ce4], [0x9d20, 0x9d2c], [0xa400, 0xb800]]) for (let o = a; o < b; o += 4) s += `${this.r(o)},`;
    return s;
  }
  // kind 3's source, a 770 picture in memory taken 1:1
  from_memory() {
    const at = this.one(), pitch = this.r(W.pitch), src = this.r(W.src);
    this.need([[W.format, YC], [W.size, at.h << 16 | at.w]], 'the view\'s source');
    if (!this.bus.span(src, (at.h - 1) * pitch + 2 * at.w)) no(`the view's ${at.h} rows at ${hex8(src)} (pitch ${pitch}) are not on the bus's memory`);
    const [y, cb, cr] = pairPlanes(this.bus, src, pitch, at.w, at.h);
    this.views += 1;
    return { w: at.w, h: at.h, y, cb, cr, dct: null, what: 'view' };
  }
  // the codec alone, over the picture the go before left in memory
  thumbnail() {
    const r = (o) => this.r(o), w = 16 * r(W.cols), h = 8 * r(W.rows), pitch = r(W.work_pitch), src = r(W.work);
    if (!this.started) no('the go without the codec\'s start');
    if (r(A) !== 0 || r(W.mode) !== WHOLE) no(`the codec alone with ${reg(A)} ${hex8(r(A))}, ${reg(W.mode)} ${hex8(r(W.mode))}`);
    if (!w || !h || pitch < 2 * w || !this.bus.span(src, (h - 1) * pitch + 2 * w)) no(`the codec's picture of ${w} x ${h} at ${hex8(src)} (pitch ${pitch}) is not on the bus's memory`);
    const [y, cb, cr] = pairPlanes(this.bus, src, pitch, w, h), { stream, over, measure } = this.encode({ w, h, y, cb, cr, dct: null, what: 'thumbnail' }, r(W.stream), false);
    this.alone += 1;
    this.pending = { stream, over, measure, at: r(W.stream), extra: [], alone: true, step: 0 };
  }
  // A-NOISECHAIN-1: a go without the codec: what it would write is noted, and nothing computed
  pass() {
    const outs = this.outs(), known = ['reader', 'levels', 'lens', 'colour', 'noise', 'reduce', 'rawnoise', 'resizer', 'compand', 'ycc4'];
    for (const o of outs) { const i = o.ops.findIndex((x) => !known.includes(x)); if (i >= 0) no(`the output ${o.output}'s route ${o.ops.join(' < ')}: the stage ${o.stages[i]} (${o.ops[i]}) is not modelled in a still`); }
    const mode = this.r(FILTER) >>> 4 & 3;
    if (!mode || !outs.some((o) => o.ops.includes('noise') || o.ops.includes('rawnoise'))) no(`a go without the codec that is no pass of the noise filter (${outs.map((o) => `${o.output}: ${o.ops.join(' < ')}`).join('; ')}; ${reg(FILTER)} ${hex8(this.r(FILTER))})`);
    for (const o of outs) this.made.set(this.r(W.dst + 4 * (o.output - 1)), mode);
    this.passes += 1;
    this.ran.add('A-NOISECHAIN-1');
    this.pending = { stream: null, extra: [], alone: false, step: 1 };
  }
  // the output 2 (imgpipeold.mjs's reading of a resizer's page, A-IMGPIPEOLD-11) of the picture
  second(outs, pic) {
    if (outs.length < 2) return [];
    const [first, o] = outs, at = [...o.stages], res = at[0] >= 24 ? at.shift() - 24 : null, red = res !== null && at[0] >= 20 && at[0] <= 23 ? at.shift() - 20 : null;
    if (o.output !== 2 || at.join() !== first.stages.join()) no(`the output ${o.output}'s route ${o.stages.join(' < ')} beside the first's ${first.stages.join(' < ')}`);
    const got = this.pipe.others([{ k: 0, res, red }], { dw: pic.w, dh: pic.h });
    if (typeof got === 'string') no(got);
    this.pipe.many_runs += 1;
    const rows = new Uint8Array(2 * pic.w * pic.h);
    for (let i = 0, p = 0; p < rows.length; i++, p += 4) { rows[p] = pic.y[2 * i]; rows[p + 1] = pic.cb[i]; rows[p + 2] = pic.y[2 * i + 1]; rows[p + 3] = pic.cr[i]; }
    return got.map((x) => ({ dst: x.dst, pitch: x.pitch, row: 2 * x.w, rows: x.h, out: scaled(rows, pic.w, pic.h, x) }));
  }
  // the picture coded with the driver's tables: the stream, whether it passes the limit, whether it is only measured
  encode(pic, at, halves) {
    const j = (o) => this.j.get(o) ?? 0, w = j(J.width), h = j(J.height), measure = (j(J.mode) & MEASURE) !== 0, limit = this.r(W.limit), mcus = Math.ceil(w / 16) * Math.ceil(h / 8);
    this.started = false;
    const off = [...J_FIXED, [J.flag, halves ? 0xe0 : 0x60], [J.flag2, halves ? 4 : 0], [J.mcus, mcus - 1], [J.mcus_hi, (mcus - 1) >>> 16]].filter(([o, v]) => j(o) !== v);
    if (off.length) no(`the codec's words ${off.map(([o, v]) => `${reg(o)} ${hex8(j(o))} (${hex8(v)})`).join(', ')} for ${w} x ${h}`);
    if (w !== pic.w || h !== pic.h) no(`the codec's ${w} x ${h}, the picture's ${pic.w} x ${pic.h}`);
    const quant = QUANT.map((o) => Array.from({ length: 64 }, (_, k) => Math.max(1, j(o + 4 * (k >> 1)) >>> (k & 1 ? 8 : 0) & 0xff)));
    const huff = HUFF.map(([tc, b, v, n]) => [tc, Array.from({ length: 16 }, (_, i) => j(b + 4 * i)), Array.from({ length: n }, (_, i) => j(v + 4 * i))]);
    if (huff.some(([, bits, vals]) => bits.reduce((p, q) => p + q, 0) !== vals.length)) no('the codec\'s Huffman tables: their code lengths do not add up to their values');
    pic.dct ??= this.dct(pic);
    let stream;
    try { stream = jpegOf(pic.dct, quant, Uint8Array.from(seg(0xc4, huff.flatMap(([tc, bits, vals]) => [tc, ...bits, ...vals])))); } catch (e) { if (!(e instanceof RangeError)) throw e; no(e.message); }
    const over = !measure && stream.length > limit;
    if (!measure && !this.bus.span(at, Math.min(limit, stream.length))) no(`the stream's ${stream.length} bytes at ${hex8(at)} are not on the bus's memory`);
    if (measure) this.measures += 1;
    if (over) this.overs += 1;
    if (!measure) this.streams.push({ what: pic.what ?? 'primary', at, w, h, bytes: stream.length, over, stream });
    return { stream, over: over ? limit : 0, measure };
  }
  dct({ w, h, y, cb, cr }) {
    let l = 0;
    return coefficients([w, h], (Y, Cb, Cr) => {
      const c = w >> 1;
      Y.set(y.subarray(l * w, (l + 1) * w)); Cb.set(cb.subarray(l * c, (l + 1) * c)); Cr.set(cr.subarray(l * c, (l + 1) * c)); l += 1;
    });
  }
  // the lab clock: the codec's end with what the go writes, then the pipeline's (A-OLDENDS-1)
  complete() {
    const P = this.pipe, p = this.pending;
    P.due = Infinity;
    if (!p) return;
    if (p.step === 0) {
      if (!p.measure) this.bus.write(p.at, p.over ? p.stream.subarray(0, p.over) : p.stream);
      for (const o of p.extra) for (let y = 0; y < o.rows; y++) this.bus.write(o.dst + y * o.pitch, o.out, y * o.row, o.row);
      this.j.set(J.status, 1); this.j.set(J.len, p.stream.length & 0xffff); this.j.set(J.len_hi, p.stream.length >>> 16);
      P.intc.setLine(P.cfg.irq_codec, true);
      this.ran.add('A-OLDENDS-1');
      p.step = 1; P.due = P.clock.t + RUN_NS;
      return;
    }
    this.pending = null;
    const on = p.alone ? this.r(ENABLED_ALONE) : ENABLED.reduce((v, o) => v | this.r(o), 0) & ~STOP;
    if (!p.alone) P.regs.set(RSZ_STATUS, this.r(RSZ_STATUS) | 1);
    P.regs.set(ENDS, (this.r(ENDS) | on) >>> 0);
    this.lines();
  }
}
