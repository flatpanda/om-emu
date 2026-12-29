// S-IMGENCOLD: the encode of the older boards' pipeline block and codec (src/dev/imgpipeold.mjs), as the save of an edit
// in playback drives it (docs/model-survey.md finding 223): play_save (E144 0x514bd22a) writes a file of up to three
// JPEGs, the picture, a second picture and the thumbnail, and the library's rate loop (0x50365f4d) makes each one in two
// goes or more: a measure, then the stream with the scale it takes from the length (again where the stream is not near
// enough to the limit). The counterpart of src/dev/imgpipe.mjs's encode (A-IMGPIPE-11 to -13): the codec's words are the
// same at 0x99900000. Evidence: X, the words E144's driver writes for Resize, Trim and Aspect; D, addresses E144's.
//
//   the codec alone  masks A 0, B 0x700, the decode alone's; what tells it from a decode is +0x08c, 0x1000000 for a
//                    measure and 0x10000000 for a stream (a decode 0x800000), and the codec's +0x0008 = 1. The source is
//                    a 770 picture in memory, +0x290c at the pitch +0x2910; ALONE has the words that are not the decode's
//   scaled in one go masks A 0x3061, B 0x101704, a file's view, but the resizer's source is memory and its output, +0x9cf0,
//                    a ring of 8 lines the codec reads (+0x290c the same): RING. +0x07c has 0x1000000 or 0x10000000 besides
//                    the resizer's 0x2000. The model scales the whole picture and encodes it (A-IMGENCOLD-2)
//   its other forms  A 0x3041, without the prefilter, for a source little larger than 1024 x 768 (X, all thirteen: 1056 x
//                    792); B 0x109704, the reduction before the prefilter, for one far larger (X: 4000 x 3000 and more;
//                    3200 x 2400 goes without). The words are those of the memory program with the same units (ONE_GO of
//                    imgpipeold.mjs)
//   the codec        +0x1000 0x8028 a measure, 0x8008 a stream, then with bit 0: the start. The tables stay in it between
//                    encodes: the driver writes the quantization tables when the scale changes and all of them after a
//                    decode (0x503c7d68), so a decode's start drops them here
//   the ends         the codec's first, IRQ 146 (handler 0x5035f73f): +0x1008 = 1 and the length at +0x1020 and +0x1024.
//                    The handler writes +0x1008 = 0, the codec's +0x0000 = 1 (the line falls) and after a measure the
//                    block's +0x060 = 0x4000. Then the block's: +0x070 bit 24 after a measure, bit 28 after a stream, on
//                    IRQ 149, or with the resizer's bit 13 and +0x9c24 on IRQ 148. The block's end before the codec's
//                    makes the library start again for good (X)
//
// A-IMGENCOLD-1 (I): the codec writes a whole JPEG as A-IMGPIPE-11 has it, a measure writes nothing and reports the length
//   the same words would make (A-IMGPIPE-12), and a table entry of 0 is coded as 1 (A-IMGPIPE-13).
// A-IMGENCOLD-2 (I): in one go the picture that reaches the codec is the scaler's whole output, as the same words make it in
//   memory (A-IMGPIPEOLD-2, -4); the ring's memory is left as it was.
// A-IMGENCOLD-3 (I): the codec's end comes RUN_NS after the go, the block's RUN_NS after the driver has taken the codec's.
// Refused by name: an encode in two halves (B bit 11, the library's form where what it scales and encodes in one go makes
// 3,000,000 pixels and more: 0x5034da7e, D; an edit's second picture is at most 1024 x 768, and the codec alone has no
// such form: 2304 x 1728 goes as one, X), a
// stream above its limit (the driver has a way on, 0x5035f7c2; what the codec's length words hold then is ?), another
// sampling than 4:2:2, a size that is not whole MCUs.
import { encodeJpeg } from '../lab/jpeg.mjs';
import { hex8 } from '../util/hex.mjs';
import { J, JE, JE_FIXED, JE_FLAGS, JE_HUFF, JE_NEED, JE_QUANT, RUN_NS, codecTables } from './imgpipe.mjs';

const J_ENCODE = 0x8008, J_MEASURE = 0x20, J_START = 1, STREAM_OVER = 64, MEASURE = [8, 24];
export const SET = 0x060, SET_MEASURED = 0x4000, MEASURED = 0x1000000, STREAMED = 0x10000000, SCALED = 0x2000, HALVES = 0x800;
const TABLES = [...JE_QUANT.map((o) => [o, o + 0x80]), ...JE_HUFF.flatMap(([, b, v, n]) => [[b, b + 64], [v, v + 4 * n]])];
const CODEC = new Set([...JE_NEED, JE.ack, JE.status, J.encode, J.mode]), READS = new Set([J.mode, JE.status, JE.len, JE.len_hi]);
const DONE = 1, W = { rows: 0x28c0, cols: 0x2908, cols_b: 0x28cc, src: 0x290c, pitch: 0x2910, area: 0x2918, stream: 0x2a04, limit: 0x2a10 };
// the codec's side of the block in both forms, beside the picture's words; then what the decode alone has 0 or not at all
export const ENC_WORDS = [[0x28c8, 0x10003], [0x2900, 1], [0x2904, 1], [0x2914, 0], [0x2920, 0x100], [0x2a00, 0], [0x2a08, 0], [0x2a0c, 0xffffffff], [0x2a14, 0x253]];
const name = (o) => `+0x${o.toString(16)}`;

// what the encoder keeps from one word to the next: plain data, a field of the pipeline block's (enc_state)
export const encoderState = () => ({
  words: new Map(),                    // the codec's words of an encode, kept from one to the next
  on: false,                           // +0x0008 = 1: the codec's words are an encode's
  left: new Map(),                     // the block's words the newest encodes left, which later decodes send again
  job: null,                           // {rec, stream, state: 'runs' | 'told' | 'ends', acked, set}
  runs: 0, scaled: 0,                  // encodes, measures included; those scaled in the same go
});

export class OldEncoder {
  constructor(pipe) { this.p = pipe; }
  get words() { return this.p.enc_state.words; }
  get left() { return this.p.enc_state.left; }
  get on() { return this.p.enc_state.on; } set on(v) { this.p.enc_state.on = v; }
  get job() { return this.p.enc_state.job; } set job(v) { this.p.enc_state.job = v; }
  get runs() { return this.p.enc_state.runs; } set runs(v) { this.p.enc_state.runs = v; }
  get scaled() { return this.p.enc_state.scaled; } set scaled(v) { this.p.enc_state.scaled = v; }
  j(o) { return this.words.get(o) ?? 0; }
  // the codec's write, or the reason it is refused; undefined: a decode's
  write(off, v) {
    if (off === J.encode) this.on = v === 1;
    if (off === JE.ack || off === JE.status) {
      if (!this.job || this.job.state !== 'told' || v !== (off === JE.ack ? 1 : 0)) return 'no encode\'s end to take';
      if (off === JE.status) this.words.set(off, 0); else { this.job.acked = true; this.p.intc.setLine(this.p.cfg.irq_codec, false); this.next(); }
      return null;
    }
    if (!this.on) return undefined;
    if (!CODEC.has(off)) return 'not an encode\'s word';
    if (this.p.busy() || this.p.codec) return 'a word of the codec while it runs';
    if (off === J.mode) {
      if ((v & ~(J_MEASURE | J_START)) !== J_ENCODE) return 'only the encode of a whole picture is modelled';
      if (v & J_START) {
        const lost = [...JE_NEED, J.mode].filter((o) => !this.words.has(o));
        if (lost.length || this.p.go?.length !== 0) return lost.length ? `the codec's start without ${lost.slice(0, 6).map(name).join(', ')}` : 'the codec\'s start out of its place';
        this.p.codec = 'encode';
      }
    }
    this.words.set(off, v);
    return null;
  }
  reads(off) { return READS.has(off) && (this.on || this.job !== null); }
  // a decode's start takes the tables' place
  forget() { for (const [a, b] of TABLES) for (let o = a; o < b; o += 4) this.words.delete(o); this.words.delete(J.mode); }
  // The go of the codec alone, or with the resizer (scaled: what makes the picture that comes out of it: () => {out, rec} or
  // why not): null, or the reason it is refused
  start(scaled = null) {
    const { p } = this, r = (o) => p.r(o), j = (o) => this.j(o), measure = (j(J.mode) & J_MEASURE) !== 0;
    const enable = scaled ? 0x07c : 0x08c, want = ((measure ? MEASURED : STREAMED) | (scaled ? SCALED : 0)) >>> 0;
    if (r(enable) !== want) return `the enable ${name(enable)} ${hex8(r(enable))} for ${measure ? 'a measure' : 'a stream'}`;
    const w = j(JE.width), h = j(JE.height), cols = w / 16, rows = h / 8, pitch = r(W.pitch), limit = r(W.limit), src = r(W.src), to = r(W.stream);
    if (!w || !h || w % 16 || h % 8) return `the encode of ${w} x ${h}: not whole 16 x 8 MCUs, the codec's padding is not modelled`;
    const bad = [...ENC_WORDS, [W.rows, rows], [W.cols, cols], [W.cols_b, cols], [W.area, (scaled ? 8 : h) * pitch]].filter(([o, v]) => r(o) !== v).map(([o, v]) => `${name(o)} ${hex8(r(o))} (${hex8(v)})`);
    const lim = measure ? MEASURE[1] : limit + STREAM_OVER;
    const jbad = [...JE_FIXED, [JE.mcus, (cols * rows - 1) & 0xffff], [JE.mcus_hi, (cols * rows - 1) >>> 16], [J.lim0, lim & 0xffff], [J.lim1, lim >>> 16]].filter(([o, v]) => (j(o) & 0xffff) !== v).map(([o, v]) => `codec ${name(o)} ${hex8(j(o))} (${hex8(v)})`);
    if (!JE_FLAGS.some(([a, b]) => j(JE.flag) === a && j(JE.flag2) === b)) jbad.push(`codec ${name(JE.flag)} ${hex8(j(JE.flag))}, ${name(JE.flag2)} ${hex8(j(JE.flag2))}`);
    if (measure && limit !== MEASURE[0]) bad.push(`${name(W.limit)} ${hex8(limit)} (${hex8(MEASURE[0])})`);
    if (bad.length || jbad.length) return `the words ${[...bad, ...jbad].join(', ')}: not the 4:2:2 encode of ${w} x ${h}`;
    if (pitch < 2 * w) return `rows of ${2 * w} bytes at a pitch of ${pitch}`;
    let row = (y, to) => p.bus.read(src + y * pitch, to), made = null;
    if (scaled) {
      made = scaled(w, h);
      if (typeof made === 'string') return made;
      row = (y, to) => to.set(made.out.subarray(y * 2 * w, (y + 1) * 2 * w));
    } else if (!p.bus.span(src, (h - 1) * pitch + 2 * w)) return `the source's ${h} rows of ${2 * w} bytes from ${hex8(src)} (pitch ${pitch}) are not on the bus's memory`;
    const planes = [new Uint8Array(w * h), new Uint8Array(w * h / 2), new Uint8Array(w * h / 2)], line = new Uint8Array(2 * w);
    for (let y = 0, i = 0, c = 0; y < h; y++) {
      row(y, line);
      for (let x = 0; x < 2 * w; x += 4, c++) { planes[0][i++] = line[x]; planes[1][c] = line[x + 1]; planes[0][i++] = line[x + 2]; planes[2][c] = line[x + 3]; }
    }
    const t = codecTables(j);
    if (typeof t === 'string') return t;
    let stream;
    try { stream = encodeJpeg(w, h, planes, t); } catch (e) { if (!(e instanceof RangeError)) throw e; return e.message; }
    if (!measure && stream.length > limit) return `the stream's ${stream.length} bytes pass the limit ${name(W.limit)} ${limit}: the driver's way on (E144 0x5035f7c2) is not modelled`;
    if (!measure && !p.bus.span(to, stream.length)) return `the stream's ${stream.length} bytes at ${hex8(to)} are not on the bus's memory`;
    this.left.set(0x2a14, r(0x2a14));
    if (scaled) { this.left.set(0x288c, r(0x288c)); this.left.set(0x2894, (rows << 16) >>> 0); }
    this.runs += 1; p.runs += 1;
    if (scaled) this.scaled += 1;
    if (made?.rec.reduction) p.reduced_runs += 1;
    this.job = { state: 'runs', acked: false, set: false, stream, rec: { n: p.runs, t_ns: p.clock.t, encode: true, measure, src: made?.rec.src ?? src, src_pitch: made?.rec.src_pitch ?? pitch, stream: to, bytes: stream.length, limit, width: w, height: h,
      quant: t.table, ...(made ? { scaled: [made.rec.width, made.rec.height] } : {}), ...(made?.rec.reduction ? { reduction: made.rec.reduction, reduced: made.rec.reduced } : {}) } };
    p.due = p.clock.t + RUN_NS;
    return null;
  }
  // the block's +0x060 = 0x4000: the handler's answer to a measure's end
  set() { if (this.job?.state !== 'told' || !this.job.rec.measure) return false; this.job.set = true; this.next(); return true; }
  next() { const k = this.job; if (k.acked && (k.set || !k.rec.measure)) { k.state = 'ends'; this.p.due = this.p.clock.t + RUN_NS; } }
  // the lab clock: the codec's end, then the block's; true where that was the run's last
  complete() {
    const { p, job } = this, { rec, stream } = job;
    p.due = Infinity;
    if (job.state === 'runs') {
      if (!rec.measure) p.bus.write(rec.stream, stream);
      this.words.set(JE.status, DONE); this.words.set(JE.len, stream.length & 0xffff); this.words.set(JE.len_hi, stream.length >>> 16);
      job.state = 'told';
      p.intc.setLine(p.cfg.irq_codec, true);
      return null;
    }
    this.job = null;
    return { rec, bits: rec.measure ? MEASURED : STREAMED, scaled: rec.scaled !== undefined };
  }
}
