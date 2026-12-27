// S-HIRESCOMP: DSP job 8, the composition of a High Res Shot's eight frames on a tripod, in the DSP's place
// (docs/hle-gaps/4.3.md 4.3.93, 4.3.97, 4.3.102; addresses E143's, D unless tagged). REC_IMAGE runs the image library's
// kind 6 natively (its stage 0x504a63cd), which asks the DSP driver for the job (0x504264ad) with a record and waits up
// to 10 s for its completion. The driver, the DSP service and the interrupt run as for Live ND's job 9 (dspeng.mjs
// job), and the image engine's run writes the composed frame; the service calls the completion with the record's +4 in
// a0 and one status halfword in d0, 0 for a job done (0x504269c4..0x504269d2), and nothing else of the job is read by
// the CPU (0x504a63b5, 0x504a6ed7). The record:
//   +0 the completion, +4 its argument; +8..+36 the eight frames, the first captured first; +40 the composed frame, +44
//   the work buffer; +48 and +50 the pitches in pixels, 5360 of the frames and 10480 of the composed one; +52 and +54
//   5208 x 3912, the frames' size; +56 the parameter block (140 bytes); +60, on E146 and E147 alone, 1 where the
//   composed frame has 14 bits (MODE_PIXSHIFT_SR_RAW_BITS 1, 4.3.103; read at 0x4239e1 of E146's block, 0x431cb6 of
//   E147's). The composed frame's own size is not in the record: 10384 x 7792, which REC gives the library for it
//   (0x50547695), rows of 10480 / 10 x 16 bytes (the driver's 0x50427b49..0x50427b56)
//   A-HIRESCOMP-1 (I) the composed frame is a Bayer frame of RGGB as the single ones are, packed as they are
//                 (A-RAWFRAME-1), on their black level and scale: the same development and the same RAW codec take it.
//                 Its content is the plain arithmetic of the eight places the body IS moves the sensor to
//                 (facts-system.mjs stageShifts; A-HIRESCOMP-3, hiresscene.mjs): a red site lies at a whole pixel and
//                 has the value of the one frame that saw it in red there, a blue site lies at half a pixel each way
//                 and has its one frame's. Both kinds of place are seen in green by two frames each, whose mean is
//                 taken; the green sites lie between them, where no frame saw anything, and take the mean of the two
//                 such places beside them or of the two above and below, along whichever way the green round the site
//                 changes less (of all four where it changes alike).
//                 What the camera's program does is not read (?): the parameter block's brightness factors, noise
//                 terms and clip levels are not used, nor is anything done where the scene moved between the frames
//   the place     the frame's pixel (x, y) lies at (2 x - 16, 2 y - 16): REC puts the crop's origin at 2 x setting + 8
//                 in the composed frame (0x50550073..0x5055009f: settings 12186 and 12202) where a single frame has it
//                 at setting + 12, so the pixel 12 goes to 24 - 16; the 32 columns and lines too many fall off evenly
//                 at the edges
//   A-HIRESCOMP-2 (I; E146 and E147 alone) the pass REC has the image library run over the composed frame before it
//                 develops it (kind 18, src/fw/facts-system.mjs composedPass; REC asks for it at every composition
//                 whose status is 0, E146's call at 0x520b76 of the block), into a second buffer of the same size and
//                 form, which the development reads: a copy. Its record has clip levels, gains and a curve of 64
//                 points, so on the camera it corrects the raw; what it computes was not read (?). Of what it reports,
//                 the black level of its output for the four sites (+258), the copy gives that of its input (+106).
//                 For RAW + JPEG (4.3.103) REC asks for it a second time, over the one frame of the .ORI (rec_raw_exec's
//                 stage, 0x52e31c..0x52e33a of E146's block, D). Neither file's strip is its output: the codec reads
//                 the composed frame (0x52e9d0..0x52ea16) and the shot's own buffer (0x52e8e3; D, X)
import { unpackRow, packRow } from '../dev/imgraw.mjs';

export const STEP = 10;                          // the stage's amounts in a pixel (A-HIRESCOMP-3)
export const JOB8 = { frames: 8, done: 0, arg: 4, sources: 8, to: 40, work: 44, pitch: 48, to_pitch: 50, width: 52, height: 54, params: 56, bits14: 60 };
// the frames and the composed one: the pitch, the size, the developed part and the first pixel's distance
export const COMPOSED = { stride: 10480, width: 10384, height: 7792, crop: [10368, 7776], bits: 12 };
const FORMAT_12 = 1031;
export const FRAME = { stride: 5360, width: 5208, height: 3912 }, SHIFT = 16;
const rowBytes = (stride) => stride / 10 * 16;
export const COMPOSED_BYTES = rowBytes(COMPOSED.stride) * COMPOSED.height;

// The job's record at a (u32 the memory's word), or {skip: why} where it is not the one read. wide: whether the body's
// record has the 14-bit word
export function jobRecord(u32, a, wide) {
  const half = (o) => u32((a + (o & ~3)) >>> 0) >>> (o & 2 ? 16 : 0) & 0xFFFF, word = (o) => u32((a + o) >>> 0) >>> 0;
  const J = { done: word(JOB8.done), arg: word(JOB8.arg), sources: Array.from({ length: JOB8.frames }, (_, k) => word(JOB8.sources + 4 * k)), to: word(JOB8.to), work: word(JOB8.work),
    pitch: half(JOB8.pitch), to_pitch: half(JOB8.to_pitch), width: half(JOB8.width), height: half(JOB8.height), params: word(JOB8.params), bits14: wide ? word(JOB8.bits14) : 0 };
  if (J.bits14 !== 0) return { ...J, skip: `the composed frame of 14 bits (the record's +${JOB8.bits14} is ${J.bits14}), whose packing is not known` };
  if (J.pitch !== FRAME.stride || J.width !== FRAME.width || J.height !== FRAME.height || J.to_pitch !== COMPOSED.stride) return { ...J,
    skip: `frames of ${J.width} x ${J.height}, pitch ${J.pitch}, into the pitch ${J.to_pitch}: only ${FRAME.width} x ${FRAME.height}, ${FRAME.stride} and ${COMPOSED.stride} are read` };
  if (!J.done || !J.arg || !J.to || J.sources.some((s) => !s)) return { ...J, skip: 'a word of it is 0' };
  return J;
}

// The record of the pass at a, {from, to, black, single, bytes} or {skip: why}: +0 the frame, +16 its format, pitch,
// width and height (1031: 12 bits; the composed frame's, or a single one's: single), +88 the buffer the pass fills, +106
// the input's black levels. frames: the frames it may be given, by their pitch and size (a
// handheld shot's merged frame has its own, hireshand.mjs MERGED)
export function passRecord(u32, a, frames = [COMPOSED, FRAME]) {
  const half = (o) => u32((a + (o & ~3)) >>> 0) >>> (o & 2 ? 16 : 0) & 0xFFFF, form = [16, 18, 20, 22].map(half);
  const P = { from: u32(a) >>> 0, to: u32((a + 88) >>> 0) >>> 0, black: half(106) };
  const got = form.join(', '), name = (f) => [FORMAT_12, f.stride, f.width, f.height].join(', '), frame = frames.find((f) => name(f) === got);
  return frame ? { ...P, single: frame === FRAME, bytes: rowBytes(frame.stride) * frame.height } : { ...P, skip: `a frame of the format ${got}, not ${frames.map(name).join(' or ')}` };
}
export const PASS_BLACK_OUT = 258;

// Which frames see the places at whole pixels ([0]) and at half a pixel each way ([1]) in the composed frame's colour
// of them, red and blue, and in green, by the parity of the place (x + 2 y): {frame, x, y}, the frame's pixel lying x
// and y pixels before the place. null where one is not seen: the frames do not make a whole
export function placesOf(shifts) {
  const at = [0, 1].map(() => Array.from({ length: 4 }, () => ({ own: null, green: [] })));
  for (const [frame, xy] of shifts.entries()) {
    const [x, y] = xy.map((v) => Math.floor(v / STEP)), rest = xy.map((v, i) => v - STEP * [x, y][i]), half = rest[0] === 0 ? 0 : 1;
    if (rest[0] !== rest[1] || rest[0] !== half * STEP / 2) return null;
    for (let k = 0; k < 4; k++) {
      const px = (k ^ x) & 1, py = (k >> 1 ^ y) & 1, place = at[half][k];
      if (px !== py) place.green.push({ frame, x, y });
      else if (px === half) place.own ??= { frame, x, y };
    }
  }
  return at.flat().every((p) => p.own && p.green.length) ? at : null;
}

// A-HIRESCOMP-1: the composed frame of the job J from its frames at the stage's places `shifts` ([x, y] each).
// read(address, bytes) gives bytes of the bus, write(address, bytes) puts them. Where the shifts make no whole (the
// test's control: all 0), the first frame enlarged
export function compose({ sources, to }, shifts, read, write) {
  const at = placesOf(shifts), sb = rowBytes(FRAME.stride), db = rowBytes(COMPOSED.stride);
  if (at === null) return enlarge(sources[0], to, read, write);
  const n = COMPOSED.width / 2, edge = 1, dst = new Uint16Array(COMPOSED.stride), out = new Uint8Array(db), src = shifts.map(() => new Uint16Array(FRAME.stride));
  // The places of the composed row Y: own, the row's red or blue, and green, with one more place at each side
  const line = () => ({ own: new Uint16Array(n + 2), green: new Uint16Array(n + 2) });
  const places = (Y, L) => {
    const half = Y & 1, j = (Y - half + SHIFT) / 2, rows = [0, 1].map((k) => at[half][k + 2 * (j & 1)]), seen = new Set(rows.flatMap((r) => [r.own, ...r.green]).map((f) => f.frame));
    for (const f of seen) unpackRow(read((sources[f] + (j - Math.floor(shifts[f][1] / STEP)) * sb) >>> 0, sb), src[f]);
    for (const [k, r] of rows.entries()) {
      const own = src[r.own.frame], greens = r.green.map((g) => [src[g.frame], g.x]), first = SHIFT / 2 - edge, [[a, ax], [b, bx] = [a, ax]] = greens;
      for (let i = (first ^ k) & 1; i < n + 2; i += 2) { const p = first + i; L.own[i] = own[p - r.own.x]; L.green[i] = (a[p - ax] + b[p - bx] + 1) >> 1; }
    }
    return L;
  };
  // five rows of places round the row Y: a green site has its own kind's in Y and the other's above and below
  const rows = Array.from({ length: 5 }, line), at5 = (Y) => rows[(Y + 5) % 5];
  for (let Y = -2; Y < 2; Y++) places(Y, at5(Y));
  for (let Y = 0; Y < COMPOSED.height; Y++) {
    places(Y + 2, at5(Y + 2));
    const half = Y & 1, own = at5(Y).own, [t, u, g, d, f] = [-2, -1, 0, 1, 2].map((v) => at5(Y + v).green);
    for (let i = 0; i < n; i++) {
      // the row's own place X = 2 i + half; the green site beside it X = 2 i + 1 - half, between two of them
      const k = i + edge, m = k - half, l = g[m], r = g[m + 1], a = u[k], b = d[k];
      const side = Math.abs(l - r) + Math.abs(a - u[k - 1]) + Math.abs(a - u[k + 1]) + Math.abs(b - d[k - 1]) + Math.abs(b - d[k + 1])
        - Math.abs(a - b) - Math.abs(l - t[m]) - Math.abs(l - f[m]) - Math.abs(r - t[m + 1]) - Math.abs(r - f[m + 1]);
      dst[2 * i + half] = own[k];
      dst[2 * i + 1 - half] = side < 0 ? (l + r + 1) >> 1 : side > 0 ? (a + b + 1) >> 1 : (l + r + a + b + 2) >> 2;
    }
    packRow(dst, out);
    write((to + Y * db) >>> 0, out);
  }
}
// the composed frame from one frame: each pixel over the 2 x 2 sites of its colour in a group of 4 x 4
function enlarge(from, to, read, write) {
  const sb = rowBytes(FRAME.stride), db = rowBytes(COMPOSED.stride), src = new Uint16Array(FRAME.stride), dst = new Uint16Array(COMPOSED.stride), out = new Uint8Array(db);
  const at = Uint16Array.from({ length: COMPOSED.width }, (_, x) => source(x));
  for (let y = 0; y < COMPOSED.height; y++) {
    if (y & 2) continue;                                                           // (the same as two lines before)
    unpackRow(read((from + source(y) * sb) >>> 0, sb), src);
    for (let x = 0; x < COMPOSED.width; x++) dst[x] = src[at[x]];
    packRow(dst, out);
    for (const k of [y, y + 2]) if (k < COMPOSED.height) write((to + k * db) >>> 0, out);
  }
}
const source = (x) => 2 * ((x + SHIFT) >> 2) + (x & 1);
