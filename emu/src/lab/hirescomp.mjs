// S-HIRESCOMP: DSP job 8, the composition of a High Res Shot's eight frames on a tripod, in the DSP's place
// (docs/hle-gaps/4.3.md 4.3.93, 4.3.97; addresses E143's, D unless tagged). REC_IMAGE runs the image library's kind 6
// natively (its stage 0x504a63cd), which asks the DSP driver for the job (0x504264ad) with a record and waits up to 10
// s for its completion. The driver, the DSP service and the interrupt run as for Live ND's job 9 (dspeng.mjs job), and
// the image engine's run writes the composed frame; the service calls the completion with the record's +4 in a0 and one
// status halfword in d0, 0 for a job done (0x504269c4..0x504269d2), and nothing else of the job is read by the CPU
// (0x504a63b5, 0x504a6ed7). The record:
//   +0 the completion, +4 its argument; +8..+36 the eight frames, the first captured first; +40 the composed frame, +44
//   the work buffer; +48 and +50 the pitches in pixels, 5360 of the frames and 10480 of the composed one; +52 and +54
//   5208 x 3912, the frames' size; +56 the parameter block (140 bytes); +60, on E146 and E147 alone, 1 where the
//   composed frame has 14 bits (read at 0x4239e1 of E146's block, 0x431cb6 of E147's). The composed frame's own size is
//   not in the record: 10384 x 7792, which REC gives the library for it (0x50547695), rows of 10480 / 10 x 16 bytes
//   (the driver's 0x50427b49..0x50427b56)
//   A-HIRESCOMP-1 (I) the composed frame is a Bayer frame of RGGB as the single ones are, packed as they are
//                 (A-RAWFRAME-1), on their black level and scale: the same development and the same RAW codec take it.
//                 In the lab it is the first frame alone: each of its pixels fills the 2 x 2 sites of its colour in a
//                 group of 4 x 4. The camera's program adds the detail of the other seven, each shifted; which way each
//                 is shifted was not found in the firmware (?), and the lab's eight frames have no shift between them,
//                 so the lab's picture has the size of the camera's, not its detail. The parameter block's brightness
//                 factors, noise terms and clip levels are not used
//   the place     the frame's pixel (x, y) lies at (2 x - 16, 2 y - 16): REC puts the crop's origin at 2 x setting + 8
//                 in the composed frame (0x50550073..0x5055009f: settings 12186 and 12202) where a single frame has it
//                 at setting + 12, so the pixel 12 goes to 24 - 16; the 32 columns and lines too many fall off evenly
//                 at the edges
//   A-HIRESCOMP-2 (I; E146 and E147 alone) the pass REC has the image library run over the composed frame before it
//                 develops it (kind 18, src/fw/facts-system.mjs composedPass; REC asks for it at every composition
//                 whose status is 0, E146's call at 0x520b76 of the block), into a second buffer of the same size and
//                 form, which the development reads: a copy. Its record has clip levels, gains and a curve of 64
//                 points, so on the camera it corrects the raw; what it computes was not read (?). Of what it reports,
//                 the black level of its output for the four sites (+258), the copy gives that of its input (+106)
import { unpackRow, packRow } from '../dev/imgraw.mjs';

export const JOB8 = { frames: 8, done: 0, arg: 4, sources: 8, to: 40, work: 44, pitch: 48, to_pitch: 50, width: 52, height: 54, params: 56, bits14: 60 };
// the frames and the composed one: the pitch, the size, the developed part and the first pixel's distance
export const COMPOSED = { stride: 10480, width: 10384, height: 7792, crop: [10368, 7776], bits: 12 };
const FORMAT_12 = 1031;
const FRAME = { stride: 5360, width: 5208, height: 3912 }, SHIFT = 16;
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

// The record of the pass at a, {from, to, black} or {skip: why}: +0 the composed frame, +16 its format, pitch, width and
// height (1031: 12 bits), +88 the buffer the pass fills, +106 the input's black levels
export function passRecord(u32, a) {
  const half = (o) => u32((a + (o & ~3)) >>> 0) >>> (o & 2 ? 16 : 0) & 0xFFFF, form = [16, 18, 20, 22].map(half);
  const P = { from: u32(a) >>> 0, to: u32((a + 88) >>> 0) >>> 0, black: half(106) };
  const want = [FORMAT_12, COMPOSED.stride, COMPOSED.width, COMPOSED.height];
  return form.join() === want.join() ? P : { ...P, skip: `a frame of the format ${form.join(', ')}, not ${want.join(', ')}` };
}
export const PASS_BLACK_OUT = 258;

// A-HIRESCOMP-1: the composed frame from the first frame. read(address, bytes) gives bytes of the bus, write(address,
// bytes) puts them
export function compose({ sources: [from], to }, read, write) {
  const sb = rowBytes(FRAME.stride), db = rowBytes(COMPOSED.stride), src = new Uint16Array(FRAME.stride), dst = new Uint16Array(COMPOSED.stride), out = new Uint8Array(db);
  // a pixel of the composed row, from the frame's of the same colour: its quad's quad
  const at = Uint16Array.from({ length: COMPOSED.width }, (_, x) => source(x));
  for (let y = 0; y < COMPOSED.height; y++) {
    if (y & 2) continue;                                                           // (the same as two lines before)
    unpackRow(read((from + source(y) * sb) >>> 0, sb), src);
    for (let x = 0; x < COMPOSED.width; x++) dst[x] = src[at[x]];
    packRow(dst, out);
    for (const k of [y, y + 2]) if (k < COMPOSED.height) write((to + k * db) >>> 0, out);
  }
}
// the frame's column (or line) whose value the composed frame's x has
export const source = (x) => 2 * ((x + SHIFT) >> 2) + (x & 1);
