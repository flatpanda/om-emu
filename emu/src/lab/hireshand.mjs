// The handheld High Res Shot's merge (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.104; addresses E143's, D unless
// tagged). One press takes twelve frames (4.3.85). TAKE_MAIN hands each to the ISEQ tasks, which are the firmware's own
// (H-ISEQ, take.mjs) and do all the control: what each step reads and writes, and in which order, is native. REC has no
// part in the merge. Four units of the camera compute for it, and the lab stands in for each:
//   S-HANDLUMA  the pipeline block's run that develops a frame into a small luma picture (kind 0 of the image library,
//               ISEQ_PROC 0x50867ddf): the Bayer frame, 5208 x 3912, to 1296 x 972 bytes. Its words are checked
//               (imgpipe.mjs lumaJob), and the luma is written as A-HANDLUMA-1 has it (lumaOf). The frame itself, which
//               the sensor's capture leaves at the run's source on the camera, is written there now: S-SCENE's picture
//               at the frame's capture as a Bayer frame (rawscene.mjs, A-RAWSCENE-1), with the gains of REC's step for
//               the first frame
//   A-HANDLUMA-1 (I) a pixel of the luma is the mean light of the 4 x 4 sites of the developed part it stands for, by
//               the frame's white balance and the weights of Y (0.299, 0.587, 0.114), through the display's curve to 8
//               bits (A-RAWSCENE-1's steps turned round). What the pipeline's units make of it was not read (?)
//   S-HANDVEC   EMS1's run by blocks, a frame against the first (from the frame 2 on; hr_ems 0x504a23a6, the engine's
//               driver 0x5081c499): 352 blocks on two channels. The blocks are searched for as Focus Stacking's
//               are (ems1match.mjs, A-EMS1-2 and A-EMS1-4), a place chosen and a block left out by A-EMS1-5, and the
//               records written, on both channels the same. hr_ems takes a frame with 16 blocks that count for a good
//               one (0x504a248d..0x504a24b0) and gives any other 40662, without asking the A53. The driver's init
//               0x501a6827, which attaches the engine's interrupt at the boot, is run before the first (H-EMS1INIT)
//   S-HHHR      the A53's answer to `hhhr` (0x50484f39, asked by hr_compose 0x504a2598): the frame's transform from the
//               luma and the blocks, up to three planes of nine words, by the function in src/dev/homography.mjs
//               (A-HHHR-1). No plane found: hr_compose gives the frame 40662 and leaves it out of the merge
//               (0x504a26fe). The words' one reader is the DSP's job 11, which the lab does not run: they do not move a
//               pixel here
//   S-HANDCOMP  the DSP's four jobs. Their functions in the driver, the service and the interrupt run as for the tripod
//               mode's job 8 (dspeng.mjs job); the records (record11 and on) are checked and the engine's runs give:
//                 11  a frame added to the sums, on three channels; one job a frame. Its target is four planes of sums
//                     and four of counts of 10384 x 7792, about 1 GB
//                 12  a colour's plane made from its sums and counts; four jobs
//                 13  the four planes to R, G and B
//                 14  those to the merged Bayer frame, 8172 x 6132 at the bus address 0x09ffec00, which REC then takes
//                     for the shot's own frame (rec_ImgProCtrl_Src_Bayer's literal, 0x5054918a)
//   A-HANDCOMP-1 (I) what the four compute together is read (src/dev/ndsp/ jobs.mjs and handhires.mjs,
//               docs/hle-gaps/4.6.md 4.6.43) and not used here: the lab's merged frame is the mean of the frames,
//               rounded to the nearest value, on their black level and scale; its 8160 x 6120 are the frames' developed
//               5184 x 3888 with the nearest group of four sites for each. The camera's frames are shifted by the hand
//               and by the sensor's own eleven steps (known, facts-system.mjs handShifts, and not drawn), and add
//               detail; the lab's have no shift, so its file has the size of the camera's, not its detail. The sums
//               are kept in the lab alone and the planes of the jobs 11 to 13 are not written: their readers are
//               the jobs 12 to 14
// E146 and E147 have REC run one more pass of the image library over the merged frame before it develops it, as over
// the tripod mode's composed one: the noise reduction (src/dev/rawnr.mjs S-RAWNR; rec.mjs composed_pass)
import { FirmwareError } from './errors.mjs';
import { packing, rowBytes } from '../dev/ciccodec.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { HEAD_BYTES, RECORD_BYTES, nearestBlocks, searchOf } from '../dev/ems1match.mjs';
import { ANSWER_BYTES, Homographies, REQUEST_BYTES, requestOf } from '../dev/homography.mjs';
import { shown } from './rawscene.mjs';

export const FRAME = { stride: 5360, width: 5208, height: 3912, crop: [5184, 3888], bits: 12 };
export const MERGED = { stride: 8240, width: 8172, height: 6132, crop: [8160, 6120], bits: 12 };
export const MERGED14 = { ...MERGED, stride: 8280, bits: 14 };   // (E146 and E147, MODE_PIXSHIFT_SR_RAW_BITS 1; 4.3.118)
export const LUMA = { width: 1296, height: 972, pitch: 1408, sites: 4 };
// the fine planes of the jobs 11 to 14: the pitch of a sum's and a count's row in values, the size, the developed part
const FINE = { pitch: 10432, count_pitch: 10496, width: 10384, height: 7792 };
const COLOURS = 4, FILLS = COLOURS;
// EMS1's result of a channel: a head of 64 bytes, then a record of 64 a block (0x501a894f), at its area word +0x284
const VEC = { word: 0x284, page: 0x400, bytes: 64 + 352 * 64, luma: [0x260, 0x264], size: 0xc0 };
export const mergedBytes = (G) => rowBytes(G) * G.height, MERGED_BYTES = mergedBytes(MERGED);

// The jobs' records at a (u32 the memory's word), each {.., skip: why} where it is not the one read (X, D
// 0x504a2731..0x504a2844, 0x504a28bd, 0x504a296c, 0x504a2f21):
//   11  +0 the completion, +4 its argument, +8 the frame, +12 a work buffer, +16..+28 the sums of the four colours,
//       +32..+44 the counts, +48 1 for the first frame (2 with another of the request's bytes; the sums start), else 0,
//       +50 the frame's pitch, +52 and +54 its size, +56 and +58 the sums' and the counts' pitch, +60..+66 the sites'
//       saturation levels (0x504a27c5..0x504a284b; 0 in the lab), +68 the A53's answer; wide (E146, E147): twenty bytes
//       more before it, the answer at +88
export function record11(u32, a, wide = false) {
  const { word, half, list } = reader(u32, a);
  const J = { from: word(8), work: word(12), sums: list(16), counts: list(32), first: half(48),
    form: [50, 52, 54, 56, 58].map(half), levels: [60, 62, 64, 66].map(half), answer: word(wide ? 88 : 68) };
  return check(J, [FRAME.stride, FRAME.width, FRAME.height, FINE.pitch, FINE.count_pitch], [J.from, J.answer, ...J.sums, ...J.counts], J.first > 1 ? `the word ${J.first} at +48, 0 or 1 read` : null);
}
//   12  +8 a colour's sums, +16 its counts, +24 the plane made, +28 and +32 the pitches, +36 and +40 the size
export function record12(u32, a) {
  const { word } = reader(u32, a), J = { sum: word(8), count: word(16), to: word(24), form: [28, 32, 36, 40].map(word) };
  return check(J, [FINE.pitch, FINE.count_pitch, 10416, 7824], [J.sum, J.count, J.to]);
}
//   13  +8..+20 the four planes in the colours' order, +24..+32 R, G and B, +36 a work buffer, +40..+52 the planes'
//       pitch, their size and the pitch of R, G and B (10400; wide: 10432)
export function record13(u32, a, wide = false) {
  const { word, list } = reader(u32, a), J = { planes: list(8), to: [24, 28, 32].map(word), form: [40, 44, 48, 52].map(word) };
  return check(J, [FINE.pitch, 10412, 7820, wide ? 10432 : 10400], [...J.planes, ...J.to]);
}
//   14  +8..+16 R, G and B, +20 the merged frame, +24..+40 their pitch, size and developed part, +44..+60 the merged
//       frame's: 8240, 8172 x 6132, 8160 x 6120; wide, at 14 bits: 8280 for 8240. frame: its form
export function record14(u32, a, wide = false) {
  const { word } = reader(u32, a), J = { from: [8, 12, 16].map(word), to: word(20), form: Array.from({ length: 10 }, (_, k) => word(24 + 4 * k)) };
  const frame = J.frame = wide && word(44) === MERGED14.stride ? MERGED14 : MERGED;
  return check(J, [wide ? 10432 : 10400, FINE.width, FINE.height, 10368, 7776, frame.stride, MERGED.width, MERGED.height, ...MERGED.crop], [...J.from, J.to]);
}
const RECORDS = { 11: record11, 12: record12, 13: record13, 14: record14 };
function reader(u32, a) {
  const word = (o) => u32((a + o) >>> 0) >>> 0, half = (o) => word(o & ~3) >>> (o & 2 ? 16 : 0) & 0xFFFF;
  return { word, half, list: (o) => Array.from({ length: COLOURS }, (_, k) => word(o + 4 * k)) };
}
function check(J, want, words, why = null) {
  const skip = J.form.join() !== want.join() ? `the sizes ${J.form.join(', ')}, not ${want.join(', ')}` : words.some((v) => !v) ? 'a word of it is 0' : why;
  return skip === null ? J : { ...J, skip };
}

// A-HANDLUMA-1: the luma of a packed Bayer frame, {black, white, wb} its levels, as `pitch` bytes a row
const WEIGHTS = [0.299, 0.587 / 2, 0.587 / 2, 0.114], CURVE = 4096;
export function lumaOf(frame, { black, white, wb }) {
  const { width, height, pitch, sites } = LUMA, bytes = rowBytes(FRAME), { unpack } = packing(FRAME.bits), row = new Uint16Array(FRAME.stride), out = new Uint8Array(pitch * height);
  const left = (FRAME.width - FRAME.crop[0]) / 2, top = (FRAME.height - FRAME.crop[1]) / 2, quads = sites * sites / 4;
  const of = WEIGHTS.map((w, s) => Float32Array.from({ length: 1 << FRAME.bits }, (_, v) => w * Math.max(0, v - black) / (white - black) * wb[s] / 128 / quads * CURVE));
  const byte = Uint8Array.from({ length: CURVE + 1 }, (_, v) => Math.round(shown(v / CURVE))), sum = new Float32Array(width);
  for (let y = 0; y < height; y++) {
    sum.fill(0);
    for (let j = 0; j < sites; j++) {
      const at = (top + y * sites + j) * bytes, [a, b] = j & 1 ? [of[2], of[3]] : [of[0], of[1]];
      unpack(frame.subarray(at, at + bytes), row);
      for (let x = 0, i = left; x < width; x++) for (let k = 0; k < sites; k += 2, i += 2) sum[x] += a[row[i]] + b[row[i + 1]];
    }
    for (let x = 0; x < width; x++) out[y * pitch + x] = byte[Math.min(CURVE, Math.round(sum[x]))];
  }
  return out;
}

// S-HANDCOMP's sums: the frames' values, 12 bits each, of at most 16 frames
export class FrameSum {
  constructor() { this.n = 0; this.sum = new Uint16Array(FRAME.width * FRAME.height); }
  // line(y): the packed row y of the frame
  add(line) {
    if (this.n === 16) throw new RangeError('S-HANDCOMP: more than 16 frames');
    const row = new Uint16Array(FRAME.stride), { unpack } = packing(FRAME.bits);
    for (let y = 0, at = 0; y < FRAME.height; y++) {
      unpack(line(y), row);
      for (let x = 0; x < FRAME.width; x++) this.sum[at++] += row[x];
    }
    this.n += 1;
  }
  // A-HANDCOMP-1: the merged frame's rows, packed, put(y, row) for each. frame: its form; at 14 bits the mean of four times
  // the frames' values, as the camera's files have it (hirescomp.mjs compose)
  merged(put, frame = MERGED) {
    const { n, sum } = this, half = n >> 1, up = 1 << frame.bits - FRAME.bits, dst = new Uint16Array(frame.stride), out = new Uint8Array(rowBytes(frame)), { pack } = packing(frame.bits);
    if (!n) throw new RangeError('S-HANDCOMP: no frame to merge');
    const at = Uint16Array.from({ length: MERGED.width }, (_, x) => source(x, 0));
    for (let y = 0; y < MERGED.height; y++) {
      const from = source(y, 1) * FRAME.width;
      for (let x = 0; x < MERGED.width; x++) dst[x] = Math.floor((up * sum[from + at[x]] + half) / n);
      pack(dst, out);
      put(y, out);
    }
  }
}
// the frames' column (axis 0) or line (1) that the merged frame's v takes: the same site of the group of four its
// group's middle lies in, the developed parts one over the other, the edge's groups beyond them
export function source(v, axis) {
  const [size, crop, to, part] = axis ? [FRAME.height, FRAME.crop[1], MERGED.height, MERGED.crop[1]] : [FRAME.width, FRAME.crop[0], MERGED.width, MERGED.crop[0]];
  const q = Math.floor(((v >> 1) - (to - part) / 4 + 0.5) * crop / part) + (size - crop) / 4;
  return 2 * Math.max(0, Math.min(size / 2 - 1, q)) + (v & 1);
}

// One request's merge, from command 18 to its file. at: {bus, u32, wide: whether the records are E146's and E147's,
// write: (address, bytes) in the CPU's memory, frame: (k) the k-th capture's picture as a packed Bayer frame,
// ran: (a step's name: luma, blocks, ask, job) as it has run (rec.mjs hand_ran)}
export class HandMerge {
  constructor(id, at) {
    this.id = id; this.at = at;
    this.levels = null;                // {wb, black, white} of the frames (rec.mjs hand_levels)
    this.size = null;                  // the pictures' size (H-PICSIZE)
    this.zoom = null;                  // the Digital Tele-converter's ratio, in percent (rec.mjs zoom_ratio)
    this.releases = [];                // the captures, in their order
    this.frames = [];                  // the Bayer frames written: {frame, address, luma}
    this.vectors = 0;                  // S-HANDVEC's runs
    this.asks = [];                    // the A53's requests: the frame's number
    this.a53 = new Homographies();     // S-HHHR, its state from the first frame on
    this.answers = [];                 // its answers, 28 words each
    this.jobs = { 11: [], 12: [], 13: [], 14: [] };   // the records, with the channels that ended
    this.sum = null;
    this.merged = null;                // the merged frame's bus address, written
    this.made = null;                  // the same, for the pass (rec.mjs composed_pass)
    this.form = null;                  // its form, MERGED or MERGED14
    this.frame = null;                 // where the frame REC develops lies: there, or the pass's output (composed_pass)
    this.pass = null;                  // the pass's record (E146, E147)
    this.single = null;                // its record over the .ORI's frame (4.3.118)
    this.count = 0;                    // the frames in it
  }
  no(what) { return new FirmwareError(`S-HANDCOMP: the handheld High Res Shot of the shot ${this.id}: ${what} (docs/hle-gaps/4.3.md 4.3.104)`); }
  // S-HANDLUMA: the pipeline's run for the frame n (job: imgpipe.mjs lumaJob); its source gets the frame n's capture
  luma(n, job) {
    if (n !== this.frames.length + 1 || n > this.releases.length) throw this.no(`ISEQ_PROC develops the frame ${n} after ${this.frames.length}, of ${this.releases.length} captured`);
    const frame = this.at.frame(n - 1);
    this.at.bus.write(job.src, frame);
    this.at.bus.write(job.dst, lumaOf(frame, this.levels));
    this.frames.push({ frame: n, address: job.src, luma: job.dst });
    this.at.ran('luma');
  }
  // S-HANDVEC: the run's end on the channels ch, their parameters by offset
  blocks(ch, params) {
    const now = this.frames.at(-1), first = this.frames[0];
    let found = null;
    for (let k = 0; k < 5; k++) {
      if (!(ch & 1 << k)) continue;
      const word = (o) => (params[VEC.page * k + o] ?? 0) >>> 0, lumas = VEC.luma.map((o) => word(o) << 4 >>> 0), to = word(VEC.word) << 4 >>> 0;
      if (!now || now === first || lumas.join() !== `${first.luma},${now.luma}` || word(VEC.size) !== (LUMA.height << 16 | LUMA.width) || !this.at.bus.span(to, VEC.bytes)) {
        throw this.no(`EMS1's run by blocks on channel ${k} over ${lumas.map(h8).join(' and ')}, the size word ${h8(word(VEC.size))}, its records at ${h8(to)}: not the lumas of the frames 1 and ${now?.frame}`);
      }
      const J = searchOf(word), form = [J.pitch, J.cols * J.rows * RECORD_BYTES + HEAD_BYTES].join();
      if (J.skip || form !== `${LUMA.pitch},${VEC.bytes}`) throw this.no(`EMS1's run by blocks on channel ${k}: ${J.skip ?? `the pitch and the records' bytes ${form}`}`);
      const grid = [J.cols, J.rows, J.x, J.y, J.across, J.below].join();
      if (found?.form !== grid) {
        const [a, b] = lumas.map((at) => { const p = new Uint8Array(LUMA.pitch * LUMA.height); this.at.bus.read(at, p); return p; });
        found = { form: grid, records: nearestBlocks(a, b, J) };
      }
      this.at.bus.write(to, found.records);
    }
    this.vectors += 1;
    this.at.ran('blocks');
  }
  // S-HHHR: the A53's request at a: +0 the luma (0 for the first), +4 the blocks' records, +8 the frame's number
  // less 1, +44 where the answer goes. ok false (the mutant handcomp-lost): a frame it finds no transform for
  ask(a, ok) {
    const n = (this.at.u32(a + 8) & 0xFFFF) + 1, to = this.at.u32(a + 44) >>> 0;
    if (n <= (this.asks.at(-1) ?? 0) || n !== this.frames.length || !to) throw this.no(`the A53 is asked for the frame ${n} after ${this.asks.at(-1) ?? 0}, of ${this.frames.length}, the answer to ${h8(to)}`);
    this.asks.push(n);
    const q = new Uint8Array(REQUEST_BYTES), v = new DataView(q.buffer);
    for (let o = 0; o < REQUEST_BYTES; o += 4) v.setUint32(o, this.at.u32(a + o) >>> 0, true);
    const Q = requestOf(q);
    if (Q.skip) throw this.no(`the A53 is asked for the frame ${n}: ${Q.skip}`);
    const b = this.a53.answer(Q, (at, count) => { const p = new Uint8Array(count); this.at.bus.read(at, p); return p; });
    this.answers.push(new Int32Array(ok ? b.buffer : new ArrayBuffer(ANSWER_BYTES)));
    this.at.write(to, ok ? b : new Uint8Array(ANSWER_BYTES));
    this.at.ran('ask');
  }
  // S-HANDCOMP: job n asked for with the record at a
  asked(n, a) {
    const J = RECORDS[n](this.at.u32, a, this.at.wide), K = this.jobs, last = K[11].at(-1);
    const why = J.skip ?? (n === 11 ? (J.from !== this.frames[this.asks.at(-1) - 1]?.address ? `the frame at ${h8(J.from)}, not the frame ${this.asks.at(-1)}'s` : (J.first === 1) !== (K[11].length === 0) ? `the word ${J.first} at +48 of the job ${K[11].length + 1}` : null)
      : n === 12 ? (!last || !last.sums.includes(J.sum) || last.counts[last.sums.indexOf(J.sum)] !== J.count || K[12].length === FILLS ? `the sums at ${h8(J.sum)} are not job 11's, or a fifth` : null)
        : n === 13 ? (K[12].length !== FILLS || K[13].length ? `after ${K[12].length} jobs 12` : null)
          : K[13].length !== 1 || K[14].length || J.from.join() !== K[13][0].to.join() ? 'its planes are not job 13\'s' : this.at.bus.span(J.to, mergedBytes(J.frame)) ? null : `the merged frame at ${h8(J.to)} lies outside the lab's memory`);
    if (why !== null) throw this.no(`DSP job ${n} with the record ${h8(a)}: ${why}`);
    K[n].push({ ...J, channels: [] });
    this.at.ran('job');
  }
  // the end of job n's run on a channel: its output, made at the first one's
  output(n, channel) {
    const J = this.jobs[n].at(-1), { bus } = this.at;
    if (J.channels.push(channel) > 1) return null;
    if (n === 11) {
      const bytes = rowBytes(FRAME), b = new Uint8Array(bytes);
      this.sum ??= new FrameSum();
      this.sum.add((y) => { bus.read((J.from + y * bytes) >>> 0, b); return b; });
    } else if (n === 14) {
      this.sum.merged((y, row) => bus.write((J.to + y * row.length) >>> 0, row), J.frame);
      this.form = J.frame;
      this.count = this.sum.n;
      this.sum = null;
      this.merged = this.made = this.frame = J.to;
    }
    return null;
  }
}
