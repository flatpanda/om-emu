// S-IMGPIPEOLD: the image library's pipeline block at 0x9f000000 and the JPEG codec at 0x99900000 on the E144 family's
// boards (board imgpipeold; docs/model-survey.md findings 193 and 213), as far as playback drives them: the library's
// request kind 11, the decode of a file (E144: the issue 0x5036209b, the handler 0x50345852, the parameters 0x50349b97,
// the set-up 0x50355502, the go 0x503555f8 -> 0x50356008, the end's handler 0x5035f339 and clean-up 0x50355613), and
// its scale of one image to another, 0x503633ae. The counterpart of src/dev/imgpipe.mjs (the OM-1's block at
// 0x9c200000), with other registers, two unit masks and not three, a power domain (src/dev/pwrdom.mjs) and a resizer
// whose program lies in the block. A register file and the programs in KINDS computed; every other mask, word and go is
// refused (a bus error). Evidence: X, the words E144's own driver writes, recorded with the block a recorder: the view
// decode's for eight requests, and for one on all 13 bodies (E144, E148, E139, E134, E137, E142, E140, E125, E145,
// E133, E130, E129, E132), word for word the same but for PROGRAMS below; the other programs' in E144's playback
// (finding 213: the single view, INFO, the index view and the enlarged one). The meanings are I, from the values over
// those requests and E143's units, unless tagged. Addresses E144's. The second set of units at 0x9f800000 (a job with
// +196 not 0, 0x503562c5) is not mapped.
//
// One run, in the driver's order:
//   the domain off  +0x0dc = 1, +0x0ec = 0x1000; once it is off again +0x108, +0x110, +0x0f0 = 0x1000, +0x0e0 = 1.
//     Every other write needs domain 0
//   the gate (0x50360721)  +0x104 = the units' mask & 0x1ffff000, +0x10c = the mask: 0x100000, 0x10000 more with the
//     reduction and 0x1c000000 more with the codec;
//     +0x11c = its value | 0x11, then read without a limit until it is 0x100 (D): the model reads 0x100 at once. The
//     way back (0x50360776): +0x108, +0x110
//   the masks  +0x004 A and +0x00c B, KINDS. The end writes A to +0x010 and +0x000, B's low 20 bits, its
//     bits 20 and 21 moved up by one and 0x1000 to +0x018, and B to +0x008. Their units (D, 0x503562e3..; all of them
//     in src/dev/pipeform.mjs): +0x200 (A bit 0, the reader), +0x400 (bit 13, the main block), +0x9c00 with the program
//     (bit 12, the output's side), +0x1c60 (bit 5, the prefilter), +0x800 (bit 6, the map), +0x510 (B bits 15 to 18, the
//     reductions), +0x2800, +0x2900 and +0x2a00 (B 0x1700, the codec's), +0x3000 (B bit 2, the first output). B bit 20
//     comes with the map (X), and with stage 19 in a still (X)
//   the words of the units: FIXED, and the ones that go with the picture (W)
//   the program  +0x10000 on, one word after the other, copied from the image each time (0x50357237). Its words are not
//     read; PROGRAMS has the three lengths, and the words that go with each
//   the codec's start (0x503c7d2f)  +0x0008 = 0, +0x1000 = 0x8004, +0x100c = 0x8002, +0x1028 = +0x102c = 0xffff,
//     +0x1000 read and written with bit 0
//   the go  +0x0e0 = 8, the codec's start, then GO's words in their order, last +0x058 = 0x6800; without the codec
//     GO_MEMORY's and 0x800
//   the end  +0x070 bit 13 and +0x9c24 bit 0. IRQ 148 is high while +0x068 & +0x078 or +0x070 & +0x07c (or +0x084,
//     A-IMGPIPEOLD-8); its handler
//     writes both statuses back (1 to clear) and 0 to both enables, and takes +0x9c24 & +0x9c20 bit 0 as the end (phase
//     10). With bit 1, an end the model does not raise, some bodies write +0x060 = 0x6000 (E144 0x5035f391): accepted.
//     The codec's own IRQ 146 stays low: the library's wait ends without it (X), and whether a camera's codec raises it
//     at a whole file's end is ?
//
// A-IMGPIPEOLD-1 (I): the run takes RUN_NS, src/dev/imgpipe.mjs A-IMGPIPE-1's 1 ms of lab time.
// A-IMGPIPEOLD-2 (I): the arithmetic is A-IMGPIPE-2's: the prefilter's five taps the driver writes (+0x1c64.., the same
//   form as E143's +0x2e64.., 128 in all, X), then linear interpolation at the map's positions, the chroma at a pair's
//   even pixel; the output, format 770, Y Cb Y Cr a pixel pair as 3074. The resizer's program is not read.
// The programs, by the masks (X, E144; I for what they do):
//   0x3061 0x101704  a file decoded, prefiltered and scaled down: the single view
//   0x3041 0x101704  the same without the prefilter: a file scaled by less than about a third (X: E137's and E130's
//                    enlarged view of 1023 x 683, E145's view of 1602 x 802)
//   0x3061 0x109704  the same with the reduction unit before the prefilter: +0x5d0 the codes x | y << 8, each the
//                    block's size less one, as E143's +0xf00; the map's words those of the reduced picture (INFO's
//                    view)
//   0x3001 0x1704    a file decoded 1:1, without the prefilter and the map (the index view's thumbnails)
//   0x3061 0x100004  a 770 picture in memory prefiltered and scaled down: a thumbnail into its cell, the enlarged view
//   0x3061 0x108004  the same with the reduction (the enlarged view's navigator; a part of it, the map's words then in
//                    pixels of the reduced picture: the enlarged view of 5184 x 3888 and 4608 x 3456, X)
//   0x3041 0x100004  a part of a picture in memory enlarged, the map alone
//   0x3001 0x4       a part of a picture in memory copied 1:1
//   the memory programs with one to four outputs more (A-IMGPIPEOLD-11): the library's scale of one image to several
//   0 0x700          a file decoded into the work buffer and no more (MENU from playback, then enlarged by 0x3041
//                    0x100004; 0x50356202, D): no resizer and no program. +0x00c = 0x1000 again, +0x0ec = 0x80, +0x2880
//                    = 0, +0x01c = 0x1000 and +0x08c = 0x800000 before the codec's start, the go's last word 0x6000.
//                    Its end is +0x070 bit 23, on IRQ 149, high while +0x068 & +0x088 or +0x070 & +0x08c (its handler
//                    0x5035f4f6, D)
// A picture in memory: +0x9ce0 its address, +0x26c its pitch in bytes, +0x9cd8 its size, +0x9ce4 its pitch in pixels
// times its rows. A part is given by the map's centre, +0x89c and +0x8a0, or without the map by +0x9d34, whose halves
// are 2 x the part's first column (row) + its columns (rows) - 1 (X: 0x51b for 88 columns from 610).
// A-IMGPIPEOLD-3 (I; src/dev/imgpipe.mjs A-IMGPIPE-14): a decode leaves the codec's whole picture in the work buffer
//   (+0x290c), as 770 pairs in rows +0x2910 bytes apart: the resizer's own source address is that buffer, and the
//   enlarged view reads it there (X). One wholly off the bus's memory is left out: the picture goes on inside the
//   model, and a program that reads it later is refused.
// A-IMGPIPEOLD-4 (I): the reduction is A-IMGPIPE-8's: each block's mean, rounded to nearest, before the prefilter.
// A-IMGPIPEOLD-5 (I): without the map each luma sample passes as it is, and each destination pair takes the chroma of
//   the source pair that holds its first pixel: a part may start at an odd column (X: 57, the index view's cells).
// A-IMGPIPEOLD-6 (I): the words LUMA, which E148, E134, E137, E133 and E130 give the scale 0x3061 0x100004 before their
//   enlarged view (X: the library's format 772, 640 x 480 at a pitch of 640 bytes, one address), make an output of the
//   luma alone, a byte a pixel; the prefilter and the map are the same. The play module gives it to its face search
//   (E148 0x514b26c2, D). The other scales from memory take them too (X: 0x3061 0x108004 for 4000 x 3000 on E130).
// A-IMGPIPEOLD-7 (I; src/dev/imgpipe.mjs A-IMGPIPE-16): the output turned, for a shot held turned (Exif orientation 6,
//   8 and 3) and Rotate: +0x3064 / +0x30bc are 1 / 0 as it is, 4 / 1 a quarter clockwise, 3 / 2 a quarter
//   counterclockwise, 2 / 3 a half (X: the pairs of the three rolls; I: which quarter is which, from the picture then
//   standing upright), and of the luma alone +0x30bc stays 0 (X). The map, its centres and +0x9d28 are those of the
//   picture unturned; the address and +0x9d18 are the upper left corner of the turned one. A turned pair's chroma is
//   A-IMGPIPE-16's.
// A-IMGPIPEOLD-8 (I; A-IMGPIPE-10): a stream given in parts, a file of more than the play module's buffer of it (X:
//   from about 0.5 MB): +0x2a0c is the length there is so far, and the go writes +0x084 = 0x1002000 in +0x07c's place
//   (D, E144 0x5035619b). Where the decoder needs more, +0x070 bit 24 is set RUN_NS on, the codec's stop (D: the
//   handler's phase 9, 0x5035f440), and the block waits. The go on (D, 0x50355f1d) writes the new length and +0x084
//   again, or -1 and +0x07c, then +0x058 = 0x4000. A length that is no longer than the last, and any other word
//   meanwhile, is refused.
// A-IMGPIPEOLD-9 (I; A-IMGPIPE-20): a 4:2:0 file: +0x28c8 = 0x20000, +0x2890 = 1 and +0x2904 = 0 (X), the codec's rows
//   of MCUs 16 lines high. Each chroma row stands for two lines, in the work buffer and before the scale.
// A-IMGPIPEOLD-10 (I; A-IMGPIPE-21): a picture of an odd size: the words may name a column or a row less than the
//   stream has, and centre the map half a pixel off; the resizer takes the size named from the first pixel, a position
//   before the first sample that sample. The work buffer gets the whole picture in whole pairs.
// A-IMGPIPEOLD-11 (I): the outputs 2 to 5 of a program from memory (X: the library's scale 0x503633ae with two to five
//   destinations, its request kind 3, on E144, E139, E130 and E148; test_imgpipeold.mjs KIND3). Each is on by its bit of
//   B (3 to 6), its pages +0x8000, +0x8400, +0x8800 and +0x8c00 as the first's +0x3000, its address +0x9cf4.. and size
//   +0x9d40 + 12 k. It is taken from the first output's picture as it is, or by a resizer (stages 24 to 27: A bits 30 and
//   31, B bits 0 and 1), before which a reduction may be (stages 20 to 23, B bits 15 to 18). The route is read by
//   pipeform.mjs. A resizer's page (+0x2c78, +0x9478, +0x9678, +0x9878) has the steps at +4 and +8, 4.12 fixed, the axes
//   of its own prefilter at +12 (0 where the picture grows) and its five taps at +16 and +20, a byte each, 32 in all (X);
//   the same again for the chroma. The first position is the middle of the source less +0x9d38 + 12 k, in pixels of the
//   first output (with a reduction it is a part of a pixel off half the steps, X). The arithmetic is A-IMGPIPEOLD-2's and
//   -4's. What an output that is off left in the words of all of them stays there (X), and is not read. The driver writes
//   no place x for the outputs 4 and 5 (X)
// A-IMGPIPEOLD-12 (I): what a still that imgdevold.mjs computed left in AFTER_STILL's words does nothing in a program of
//   playback. The driver keeps its words in tables and sends them again with the next request (X: the words +0x56c on, the
//   levels; +0x2a08.. and +0x288c, the codec's encoder; +0x30c0; single bits of +0x2884, +0x2894 and +0x9c54), for units
//   that playback's masks have off, or the encoder's side of the codec. Only a value that a still wrote there is taken,
//   and none before the first such still
// The encode by the same block is src/dev/imgencold.mjs's (S-IMGENCOLD): this file has its unit masks and its scale.
// Refused by name: another stage on a memory program's route, a file in another sampling than 4:2:2 and 4:2:0, a part of a file, a stream in parts for the decode
// alone, the cancel of one that waits, and a file whose last MCU holds one column or one row (X: for 961 and 1601
// columns seven bodies give +0x28c / +0x2884 7 or 8 in place of the program's 10 or 11, and for 1200 + 1 rows an MCU
// row less).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { JpegStream } from '../lab/jpeg.mjs';
import { hex8 } from '../util/hex.mjs';
import { FORMS, routeOf } from './pipeform.mjs';
import { ENC_WORDS, HALVES, MEASURED, OldEncoder, SCALED, SET, SET_MEASURED, STREAMED, encoderState } from './imgencold.mjs';
import { COLOUR_FIXED, COLOUR_MASKS, COLOUR_NEED, colour, colourOf } from './imgcolold.mjs';
import { PRE_CODES, RUN_NS, firstOf, pairPlanes, pairRows, prefilter, reducePlanes, resample, turn, twoRows } from './imgpipe.mjs';

const PIPE_SIZE = 0x20000, CODEC_SIZE = 0x2000, DOMAIN = 0;
const ALL = 0xffffffff;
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
// the words that were the same for every request of the view decode (X); the zeros of each unit's page first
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
// the resizer's program: its length, and the three words that go with it; +0x28c is 0 where there is no codec. 3369
// words on E144, E148, E139, E134, E137, E142, E140, E125 and E145, 3140 on E133, 3138 on E130, E129 and E132 (X)
const PROGRAM = 0x10000, VARIANT = [0x28c, 0x30d0, 0x2884];
export const PROGRAMS = new Map([[3369, [11, 0x20, 0xb0000]], [3140, [10, 0x20, 0xa0000]], [3138, [10, 0x40, 0xa0000]]]);
// the output's words of the luma alone (A-IMGPIPEOLD-6), beside +0x30d0, half of the program's own (X: 0x10 with the
// 3369 words and E133's 3140, 0x20 with E130's 3138): of a map from memory, with the prefilter or without it (X: the
// enlarged view of 4000 x 3000 on E130), turned or not (X: of a shot held turned, E148, E142 and E140)
const LUMA = [[0x30a0, 0], [0x30b0, 0x101], [0x30c8, 0], [0x9ce8, 0x40]];
// the prefilter along one axis alone: its two mode words, bit 0 x and bit 1 y as E143's +0x2e60 (I), and the resizer's
// word that goes with them, 4 for x and 0x40 for y (X: y alone in E145's index view, 160 x 120 to 214 x 80 on its
// display of 1440 x 480, x alone in its enlarged view of a turned shot). The other axis's taps are written too, 0 or
// its own
const FILTER_MODE = [0x1c60, 0x1c7c], FILTER_AXES = 0x9c4c, AXIS_WORDS = new Map([1, 2, 3].map((n) => [n, [...FILTER_MODE.map((o) => [o, 0x500 | n]), [FILTER_AXES, (n & 1 ? 4 : 0) | (n & 2 ? 0x40 : 0)]]]));
// +0x9c54, 7 << 24 or, with the reduction, 10 << 24: the driver keeps its word in a table and sets it for a program
// with the prefilter alone (E139 0x5034a28f, a byte of the job + 2; X, a watch on the word at 0x62133c88). A program
// without it sends what the last one left, 0 where there was none (X: MENU as a session's first use of the block)
const LEFT = [0x9c54, [0, 0x7000000, 0xa000000]];
const PROGRAM_MAX = Math.max(...PROGRAMS.keys());
// The programs by their masks A and B: what is not the view decode's word (X), and the pages a program leaves out,
// whose words it does not write
const A_PREFILTER = 0x20, A_MAP = 0x40, A_COLOUR = 8, B_CODEC = 0x1700, B_REDUCE = 0x8000;
const CODES = 0x5d0, CODES_OFF = 0x514;                                    // (the program after a reduction writes +0x514 0 too)
const page = (...at) => at.flatMap(([a, b]) => span(a, b).map(([o]) => o));
const PREFILTER_PAGE = page([0x1c60, 0x1c98]), MAP_PAGE = page([0x860, 0x964]), CODEC_PAGE = page([0x2880, 0x2a2c]);
const NO_MAP = [[0x4dc, 0], [0x4e0, 0], [0x504, 1], [0x9c28, 0x10001], [0x9c30, 1], [0x9c40, 1], [0x9c4c, 0], [0x9cd4, 0x3e800070]];
const MAP_ALONE = [[0x4dc, 0], [0x4e0, 1], [0x9c28, 0x10181], [0x9c30, 0x41], [0x9c40, 0x1001], [0x9c4c, 0]];
const REDUCED = [[CODES_OFF, 0], [0x510, 1], [0x4dc, 0x140000], [0x4f4, 1], [0x9c28, 0x100101c1], [0x9c40, 0xd001], [0x9c54, 0xa000000]];
const MASK_A = 0x004, MASK_B = 0x00c, GO_LAST = 0x058;
export const GO = [0x048, 0x040, 0x01c, 0x050, 0x01c, 0x014, 0x07c, 0x14000, 0x14004], GO_MEMORY = [0x01c, 0x014, 0x07c, 0x14000, 0x14004], GO_ONLY = [0x048, 0x01c, 0x050];
const kind = (a, b) => {
  const map = (a & A_MAP) !== 0, filter = (a & A_PREFILTER) !== 0, codec = (b & B_CODEC) !== 0, reduce = (b & B_REDUCE) !== 0, tones = (a & A_COLOUR) !== 0;
  const fixed = new Map([...FIXED, ...(map ? filter ? [] : MAP_ALONE : NO_MAP), ...(codec ? [] : [[0x9c2c, 0x10001]]), ...(reduce ? REDUCED : []), ...(tones ? COLOUR_FIXED : [])]);
  const out = new Set([...(filter ? [] : PREFILTER_PAGE), ...(map ? [] : MAP_PAGE), ...(codec ? [] : CODEC_PAGE)]);
  for (const o of out) fixed.delete(o);
  const need = [MASK_A, MASK_B, ...fixed.keys(), ...[...Object.values(W), ...VARIANT, ...(reduce ? [CODES] : []), ...(tones ? COLOUR_NEED : [])].filter((o) => !out.has(o))];
  return { a, b, map, filter, codec, reduce, tones, fixed, need, words: new Set([...need, CODES_OFF]), variant: VARIANT.map((o, i) => [o, i]).filter(([o]) => !out.has(o)),
    gate: (codec ? 0x1c100000 : 0x100000) | (reduce ? 0x10000 : 0), go: codec ? GO : GO_MEMORY, last: codec ? 0x6800 : 0x800 };
};
// (the decode alone: the codec's words without the resizer's; W's by name in only())
const ONLY_WORDS = [0x290c, 0x2910, 0x2918, 0x2a04, 0x28c0, 0x28cc, 0x2908];
const only = () => {
  const zero = [0x510, 0x5cc, 0x2880], out = [0x288c, 0x2890, 0x2898];
  const fixed = new Map([...zero.map((o) => [o, 0]), ...[...FIXED].filter(([o]) => CODEC_PAGE.includes(o) && !zero.includes(o) && !out.includes(o))]);
  const need = [MASK_A, MASK_B, ...fixed.keys(), ...ONLY_WORDS];
  return { a: 0, b: 0x700, only: true, map: false, filter: false, codec: true, reduce: false, fixed, need, words: new Set(need), variant: [], gate: 0x1c000000, go: GO_ONLY, last: 0x6000 };
};
export const KINDS = [[0x3061, 0x101704], [0x3041, 0x101704], [0x3061, 0x109704], [0x3001, 0x1704], [0x3061, 0x100004], [0x3061, 0x108004], [0x3041, 0x100004], [0x3001, 4], COLOUR_MASKS].map(([a, b]) => kind(a, b)).concat(only());
// ---- the outputs 2 to 5 of a memory program (A-IMGPIPEOLD-11)
const OUTS = 5;
export const MANY = { pages: [0x8000, 0x8400, 0x8800, 0x8c00], resizers: [0x2c78, 0x9478, 0x9678, 0x9878], clear: 0x538, clear_resizer: 0x524, clear_reduce: 0x514, dst: 0x9cf4, x: 0x9d1c, centre: 0x9d38 };
const A_RESIZERS = 0xc0000000, B_OUTS = 0x7c, B_REDUCES = 0x78000, B_SIDE = 0x100000, FIELDS = [0x4f4, 0x4f8, 0x4fc, 0x500, 0x504, 0x508, 0x50c], RUNS_ON = 0x510, FORMATS = 0x9ce8, SIDES = [0x9c58, 0x9c5c], SOURCES = [0x9c44, 0x9c48];
const ones = (n) => 2 ** n - 1, row_of = (v) => v !== 0 && (v & (v + 1)) === 0, count = (v) => Math.log2(v + 1);          // (bits 0 .. n - 1 and no other)
// the parts of the masks (A, B), or null: another program's. The writers and the resizers are used from the first on
const MASKS = [MASK_A, MASK_B], SCALING = ['reader', 'prefilter', 'map', 'reduce', 'resizer'];
const parts = (a, b) => {
  const base = (a & ~A_RESIZERS) >>> 0, outs = (b & B_OUTS) >>> 2, resizers = a >>> 30 | (b & 3) << 2, reduces = (b & B_REDUCES) >>> 15, map = (base & A_MAP) !== 0;
  if (![0x3061, 0x3041, 0x3001].includes(base) || !row_of(outs) || outs === 1 || (resizers && !row_of(resizers)) || (reduces && !row_of(reduces)) || resizers >= outs) return null;
  return (b & ~(B_OUTS | 3 | B_REDUCES)) >>> 0 !== (map ? B_SIDE : 0) ? null : { base, outs: count(outs), resizers, reduces, map };
};
const manyA = (a) => [0x3061, 0x3041, 0x3001].includes((a & ~A_RESIZERS) >>> 0) && a >>> 30 !== 2;
const manyGate = ({ outs, resizers, reduces }) => (0x100000 | ones(outs - 1) << 21 | resizers << 12 | reduces << 16) >>> 0;
const GATES = Array.from({ length: OUTS - 1 }, (_, n) => n + 2).flatMap((outs) => [0, 1, 3, 7, 15].filter((x) => x < 2 ** (outs - 1)).flatMap((resizers) => [0, 1, 3, 7, 15].map((reduces) => manyGate({ outs, resizers, reduces }))));
// what the outputs that are off may leave: [word, the bits that are the first output's]
const STALE = new Map([[FORMATS, 0xff], [0x9cec, 0], ...SIDES.map((o) => [o, 0]), [MANY.x, 0], ...span(MANY.dst, 0x9d00), ...span(MANY.centre, 0x9d64)]);
// what a still leaves for the programs after it (A-IMGPIPEOLD-12): word -> the bits that may be the still's
export const AFTER_STILL = new Map([...[0x56c, 0x574, 0x578, 0x57c, 0x580, 0x588, 0x58c, 0x288c, 0x2a08, ...span(0x2a14, 0x2a2c).map(([o]) => o), 0x30c0].map((o) => [o, ALL]), [0x2884, 0x2000002], [0x2894, 0xffff0000], [0x9c54, 0x40000]]);
const clears = [...span(0x514, 0x530), ...span(MANY.clear, 0x544)].map(([o]) => o);
const writerPage = (at, value) => [...span(0x30, 0x3c), ...span(0x54, 0x58), ...span(0x60, 0x60), ...span(0x68, 0x9c), ...span(0xa8, 0xc4), [0x64, 1], [0xa0, 0x100], [0xb0, 0x102], [0xc8, 0x10], [0xd0, value], [0xd4, 1]].map(([o, v]) => [at + o, v]);
const MANY_WORDS = [...MANY.pages.flatMap((p) => [p + 0xa4, ...writerPage(p, 0).map(([o]) => o)]), ...MANY.resizers.flatMap((p) => span(p, p + 0x30).map(([o]) => o)), ...clears, ...[0, 1, 2, 3].map((j) => CODES + 4 * j)];

// the block's own words: every value the driver gives each (X); null: any (the statuses, written 1 to clear). MIRRORS:
// those it makes from the request's masks, (A, B, the gate) -> its values
const uniq = (l) => [...new Set(l)];
const STATUS = [0x068, 0x070], ENABLES = [[0x068, 0x078], [0x070, 0x07c], [0x070, 0x084]], END = [0x070, 0x2000], GATE = 0x104, GATE_STATE = 0x11c, GATE_ASK = 0x11, GATE_OPEN = 0x100;
const GO_OPEN = [0x0e0, 8];
// a stream given in parts (A-IMGPIPEOLD-8): the length there is, the go's enable and its bits (the run's end and the
// codec's stop) in place of +0x07c, and the go on
const LIMIT = 0x2a0c, WHOLE = 0x07c, PARTS = 0x084, STOP = 0x1000000, PARTS_BITS = STOP | END[1], GO_ON = 0x4000;
// the three words of a 4:2:0 file (A-IMGPIPEOLD-9; X)
const SAMPLING = 0x28c8, S420 = [[SAMPLING, 0x20000], [0x2890, 1], [0x2904, 0]];
// the picture the one-go encode scales is a memory picture's, in the codec's program (imgencold.mjs): the encode's
// program -> the one that makes the same picture in memory: through the prefilter, without it, with the reduction first
const ONE_GO = new Map([[[0x3061, 0x101704], [0x3061, 0x100004]], [[0x3041, 0x101704], [0x3041, 0x100004]], [[0x3061, 0x109704], [0x3061, 0x108004]]].map((l) => l.map(([a, b]) => KINDS.find((k) => k.a === a && k.b === b))));
// (X: Resize, Trim and Aspect). +0x288c and the low half of +0x2894 go with a tile of the scale (X: 0x310018 and 48 for
// 1280 x 960 to 1024 x 768, the tile's rows +0x9d2c 8 x 0x31) and are not read; its upper half is the codec's rows of MCUs
const RING = (r, v) => [...ENC_WORDS, [0x2a10, r(0x2a10)], [0x28c, 0], [0x9c2c, 0x10001], [0x2880, 1], [0x2884, v | 2], [0x288c, r(0x288c)], [0x2898, 0x3be], [0x30c4, 1], [0x9d14, 2], [W.mcu_rows_b, (r(W.mcu_rows) << 16 | r(W.mcu_rows_b) & 0xffff) >>> 0]];
// the output's direction (A-IMGPIPEOLD-7): [+0x3064, +0x30bc] for each of imgpipe.mjs's turns: none, a quarter
// clockwise, a quarter counterclockwise, a half
const DIR = [0x3064, 0x30bc], TURNS = [[1, 0], [4, 1], [3, 2], [2, 3]], HALF = 3;
// the decode alone: its second mask B, what opens its go, its end's bit and the enables of its interrupt
const ONLY_MASK = 0x1000, ONLY_OPEN = [0x08c, 0x800000], END_ONLY = 0x800000, ENABLES_ONLY = [[0x068, 0x088], [0x070, 0x08c]];
const MANY_CLOCKS = [0x401, 0x403, 0x407, 0x40f];
const OWN = new Map([
  [MASK_A, uniq(KINDS.map((k) => k.a))], [MASK_B, uniq(KINDS.map((k) => k.b))], [GATE, uniq([...KINDS.map((k) => k.gate), ...GATES])],
  [0x014, [0x3000]], [0x040, [0x80000000]], [0x048, [0x4000]], [0x050, [0xc000]], [GO_LAST, [...uniq(KINDS.map((k) => k.last)), GO_ON]], [SET, [0x6000, SET_MEASURED]], [0x068, null], [0x070, null], [0x078, [0]], [0x088, [0]], [0x08c, [0x800000, MEASURED, STREAMED, 0]], [0x07c, [0x2000, MEASURED | SCALED, STREAMED | SCALED, 0]], [0x084, [0x1002000, 0]],
  [0x0c0, [1, 0]], [0x0dc, [1, 0x18e, 2, 0x3200]], [0x0e0, [8, 0x3a00, 2, 0xc, 0x180, 1]], [0x0ec, [0x1000, 0x4e0, 0x400, 0x60, 0x80, ...MANY_CLOCKS]], [0x0f0, [0x80, 0x4e0, 0x400, 0x60, 0x1000, ...MANY_CLOCKS]],
  [0x14000, [2]], [0x14004, [ALL]],
]);
const up = (b) => (b & 0x300000) << 1, low = (b) => b & 0xfffff, units = (a, b) => a === 0 ? 0 : (0x80000401 | (a & (0x60 | A_COLOUR)) | (a & A_MAP ? 0x8000 : 0) | (a >>> 30 | (b & 3) << 2) << 27) >>> 0;
const MIRRORS = new Map([
  [0x000, (a) => [a]], [0x010, (a) => [a]], [0x008, (a, b) => [0x1000, b]], [0x018, (a, b) => [low(b), up(b), 0x1000]], [0x01c, (a, b) => [up(b) | low(b & ~(B_REDUCES | 3)), ...(a === 0 ? [ONLY_MASK] : [])]],
  [0x0e4, (a, b) => [0x1000, units(a, b)]], [0x0e8, (a, b) => [0x1000, units(a, b)]], [0x108, (a, b, g) => [g]], [0x10c, (a, b, g) => [g]], [0x110, (a, b, g) => [g]],
]);
const OUTSIDE = new Set([0x0dc, 0x0ec, 0x108, 0x110, 0x0f0, 0x0e0]);       // written while the domain is off
const READS = new Set([0x068, 0x070, 0x078, 0x07c, 0x084, 0x088, 0x08c, LIMIT, GATE_STATE, RSZ_ENABLE, RSZ_STATUS]);
const MASK_OF = new Map([[MASK_A, 'A'], [MASK_B, 'B'], [GATE, 'of the gate'], [0x10c, 'of the gate']]);
// the stages whose bits a refused mask has and no program here, by name
const strangers = (off, v) => {
  const known = off === MASK_A ? 0xc0003061 : off === MASK_B ? 0x11f77f : ALL, m = off === MASK_A ? 'a' : 'b', found = [...FORMS.e144.stages.values()].filter((s) => s.on && s.on[0] === m && s.on[1] & v & ~known).map((s) => `the stage ${s.n} (${s.op})`);
  return found.length ? `: ${found.join(', ')}` : '';
};
const UNITS = new Set([...KINDS.flatMap((k) => [...k.words]), ...MANY_WORDS]);
// the codec's words
export const J = { encode: 0x0008, mode: 0x1000, mode2: 0x100c, lim0: 0x1028, lim1: 0x102c };
const J_WORDS = new Map([[J.encode, 0], [J.mode2, 0x8002], [J.lim0, 0xffff], [J.lim1, 0xffff]]), J_DECODE = 0x8004, J_START = 0x8005;
const CHUNK = 1 << 18, STREAM_MAX = 1 << 26, RUNS_KEPT = 512, TAPS = 128;
const s32 = (v) => v | 0, ceil = (v, n) => Math.ceil(v / n) * n, name = (o) => `+0x${o.toString(16)}`;

// a picture of a byte a pixel turned (dir as imgpipe.mjs turn has it: 1 a quarter clockwise, 2 counterclockwise, 3 a
// half)
function turnBytes(src, w, h, dir) {
  const out = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) out[dir === HALF ? w * h - 1 - i : dir === 1 ? x * h + h - 1 - y : (w - 1 - x) * h + y] = src[i];
  return out;
}

// A-IMGPIPEOLD-11: one more output from the first's picture, w x h pixels in 770 pairs
export function scaled(pic, w, h, { map, codes, taps }) {
  if (!map) return pic.slice();
  const cw = w >> 1, planes = [new Uint8Array(w * h), new Uint8Array(cw * h), new Uint8Array(cw * h)];
  for (let i = 0, o = 0; o < pic.length; i++, o += 4) { planes[0][2 * i] = pic[o]; planes[0][2 * i + 1] = pic[o + 2]; planes[1][i] = pic[o + 1]; planes[2][i] = pic[o + 3]; }
  const c = planes.map((samples, i) => ({ samples, width: i ? cw : w, height: h }));
  if (codes) reducePlanes(c, codes[0] + 1, codes[1] + 1);
  for (const x of c) taps.forEach((t, i) => { if (t) x.samples = prefilter(x.samples, x.width, x.height, t, i === 0); });
  return resample(...c.map((x) => x.samples), c[0].width, c[1].width, map);
}

export class ImgPipeOld {
  // cfg: the board's imgpipeold {base, codec, irq, irq_work, irq_codec}; power: its PowerDomains; bus: the machine's
  // om1.bus
  constructor(machine, clock, intc, bus, power, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus; this.power = power;
    this.cfg = { base: cfg.base, codec: cfg.codec, irq: cfg.irq, irq_work: cfg.irq_work, irq_codec: cfg.irq_codec };
    this.regs = new Map();             // offset -> value, without the program's
    this.jregs = new Map();
    this.written = new Set();          // the units' words written of the request
    this.program = 0;                  // the program's words written of the request
    this.go = null;                    // the block's words written since +0x0e0 = 8, or null
    this.codec = false;                // the codec started since
    this.only = false;                 // the decode alone: its second mask B written
    this.work_runs = 0; this.reduced_runs = 0; this.memory_runs = 0; this.plain_runs = 0; this.luma_runs = 0; this.alone_runs = 0; this.many_runs = 0; this.turned_runs = 0; this.parts_runs = 0; this.v420_runs = 0; this.odd_runs = 0; this.colour_runs = 0; this.matrix_runs = 0;   // A-IMGPIPEOLD-3, -4, a picture in memory, without the map, -6, the decode alone, -11, -7, -8, -9, -10
    this.feed = null;                  // a stream given in parts: its run's words and the decoder, until the last part
    this.waiting = false;              // the codec stopped at the stream's length so far
    this.enc_state = encoderState();   // imgencold.mjs's: a plain field, which the machine's snapshot takes
    Object.defineProperty(this, 'enc', { value: new OldEncoder(this) });       // (not enumerable: code over enc_state)
    this.due = Infinity; this.pending = null;
    this.runs = 0; this.touched = false;
    this.still = null;                 // S-IMGDEV's reader of a still's goes while REC_IMAGE makes one (imgdevold.mjs), or null
    this.kept = null;                  // the words that stay from one still to the next (imgdevold.mjs)
    this.after_still = false;          // a run took words that a still left (A-IMGPIPEOLD-12)
    this.log = [];                     // the newest runs, as ImgPipe's: {n, t_ns, stream (memory: src), bytes, width, height, dst, pitch, dst_width, dst_height, ..}
    intc.drive(cfg.irq); intc.drive(cfg.irq_work); intc.drive(cfg.irq_codec);
    addRegion({ base: cfg.base, size: PIPE_SIZE, kind: K_MMIO, name: 'om1.imgpipeold',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v >>> 0, w, dbg) } });
    addRegion({ base: cfg.codec, size: CODEC_SIZE, kind: K_MMIO, name: 'om1.jpegcodecold',
      dev: { read: (a, w, dbg) => this.jread(a - cfg.codec, w, dbg), write: (a, v, w, dbg) => this.jwrite(a - cfg.codec, v >>> 0, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  r(off) { return this.regs.get(off) ?? 0; }
  busy() { return this.pending !== null || this.feed !== null || this.enc.job !== null || (this.still?.busy() ?? false); }
  // is the word other than v in the bits of mask, but for what a still wrote there (A-IMGPIPEOLD-12)
  differs(o, v, mask = ALL) {
    const now = this.r(o), off = ((now ^ v) & mask) >>> 0, bits = AFTER_STILL.get(o) ?? 0;
    if (!off) return false;
    if ((off & ~bits) !== 0 || ![...(this.kept?.left.get(o) ?? [])].some((x) => ((x ^ now) & bits) === 0)) return true;
    this.after_still = true; return false;
  }
  // nothing written yet of the next request
  fresh() { this.written.clear(); this.program = 0; this.go = null; this.codec = false; this.only = false; }
  unknown(kind, addr, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.imgpipeold UNKNOWN ${kind} ${hex8(addr)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  update() {
    const on = (l) => l.some(([s, e]) => (this.r(s) & this.r(e)) !== 0);
    this.intc.setLine(this.cfg.irq, on(ENABLES)); this.intc.setLine(this.cfg.irq_work, on(ENABLES_ONLY));
  }
  read(off, size, dbg) {
    if (this.still) return this.still.read(off, size, dbg);
    if (size !== 4 || !READS.has(off)) return this.unknown('read', this.cfg.base + off, size, 0, dbg);
    return this.r(off);
  }
  write(off, v, size, dbg) {
    const no = (why) => this.unknown('write', this.cfg.base + off, size, v, dbg, why);
    if (dbg || size !== 4 || (off & 3)) return no('');
    if (!this.power.on(DOMAIN) && !OUTSIDE.has(off)) return no('the block\'s domain is off');
    if (this.still) return this.still.write(off, v, size, dbg);
    this.touched = true;
    if (off >= PROGRAM && off < PROGRAM + 4 * PROGRAM_MAX) {
      if (off !== PROGRAM && off !== PROGRAM + 4 * this.program) return no(`the resizer's program after its word ${this.program}`);
      this.program = (off - PROGRAM) / 4 + 1; return;
    }
    if (off === GATE_STATE) {
      if (v !== (this.r(off) | GATE_ASK) >>> 0) return no('the gate\'s request other than its value | 0x11');
      this.regs.set(off, GATE_OPEN); return;
    }
    if (off === MASK_B && v === ONLY_MASK && this.r(MASK_A) === 0 && this.written.has(MASK_B)) { this.only = true; return; }
    if (OWN.has(off) || MIRRORS.has(off)) {
      const seen = OWN.has(off) ? OWN.get(off) : MIRRORS.get(off)(this.r(MASK_A), this.r(MASK_B), this.r(GATE));
      const many = off === MASK_A ? manyA(v) : off === MASK_B && parts(this.r(MASK_A), v) !== null;      // (A-IMGPIPEOLD-11)
      if (off === MASK_B && v & HALVES) return no('an encode in two halves, the library\'s form of a scaled one of 3,000,000 pixels and more: not modelled');
      if (seen !== null && !many && !seen.some((x) => x >>> 0 === v)) return no(MASK_OF.has(off) ? `the unit mask ${MASK_OF.get(off)}: only ${(off === GATE ? KINDS.map((k) => k.gate) : seen).map(hex8).join(', ')} modelled${strangers(off, v)}` : 'a value playback does not write there');
      if (off === GO_LAST) {
        const why = this.waiting ? this.goOn(v) : this.busy() ? 'a start while a run is in progress' : this.start(v);
        if (why === null) this.fresh();
        if (why) return no(why);
      } else if (off === MASK_A) {                                // a request's first unit word: what was written before is not its
        if (this.busy()) return no('a request\'s unit mask while a run is in progress');
        this.fresh();
      } else if ((off === GO_OPEN[0] && v === GO_OPEN[1]) || (off === ONLY_OPEN[0] && v !== 0)) this.go = [];
      else if (off === SET && v === SET_MEASURED && !this.enc.set()) return no('a measure\'s end without one');
      else if (this.go) this.go.push(off);
      this.regs.set(off, STATUS.includes(off) ? (this.r(off) & ~v) >>> 0 : v);
      if (off === MASK_A || off === MASK_B) this.written.add(off);
      this.update(); return;
    }
    if (off === RSZ_STATUS) {
      if (v !== 0) return no('the resizer\'s status written other than 0');
      this.regs.set(off, 0); return;
    }
    if (!UNITS.has(off)) return no('');
    if (this.busy() && !(this.waiting && off === LIMIT)) return no('a unit\'s word while a run is in progress');
    this.written.add(off); this.regs.set(off, v);
  }
  jread(off, size, dbg) {
    if (this.still) return this.still.jread(off, size, dbg);
    if (size === 4 && this.enc.reads(off)) return this.enc.j(off);
    if (size !== 4 || off !== J.mode) return this.unknown('read', this.cfg.codec + off, size, 0, dbg);
    return this.jregs.get(off) ?? 0;
  }
  jwrite(off, v, size, dbg) {
    if (this.still) return this.still.jwrite(off, v, size, dbg);
    const no = (why) => this.unknown('write', this.cfg.codec + off, size, v, dbg, why);
    if (dbg || size !== 4 || (off & 3)) return no('');
    if (!this.power.on(DOMAIN)) return no('the block\'s domain is off');
    const why = this.enc.write(off, v);
    if (why !== undefined) { if (why) no(why); this.touched = true; return; }
    if (off !== J.mode && !J_WORDS.has(off)) return no('');
    if (off === J.mode ? v !== J_DECODE && v !== J_START : v !== J_WORDS.get(off)) return no('only the decode of a whole file is modelled');
    this.touched = true;
    if (v === J_START && off === J.mode) {
      const lost = [J.mode, ...J_WORDS.keys()].filter((o) => !this.jregs.has(o));
      if (lost.length || this.busy() || this.codec || this.go?.length !== 0) return no(lost.length ? `the codec's start without ${lost.map(name).join(', ')}` : 'the codec\'s start out of its place');
      this.jregs.clear(); this.enc.forget(); this.codec = true;
    }
    this.jregs.set(off, v);
  }
  // The go's last word: the run the request's words describe, or the reason it is refused
  start(last) {
    const r = (o) => this.r(o), k = KINDS.find((x) => x.a === r(MASK_A) && x.b === r(MASK_B)) ?? this.many();
    if (typeof k === 'string') return k;
    if (r(GATE_STATE) !== GATE_OPEN) return 'the units\' gate is not open';
    if (!k || !this.written.has(MASK_A)) return `the unit masks A ${hex8(r(MASK_A))} and B ${hex8(r(MASK_B))}: not a program that was recorded`;
    if (r(GATE) !== k.gate || r(0x10c) !== k.gate) return `the unit mask of the gate ${hex8(r(GATE))} / ${hex8(r(0x10c))}, not this program's ${hex8(k.gate)}`;
    if ((k.only ?? false) !== this.only) return `the mask B ${k.only ? 'not ' : ''}written a second time`;
    if (k.codec !== (this.codec !== false)) return `the go ${this.codec ? 'after' : 'without'} the codec's start`;
    const encode = this.codec === 'encode', parts = k.codec && !k.only && r(LIMIT) !== ALL, go = parts ? k.go.map((o) => (o === WHOLE ? PARTS : o)) : k.go;
    if (this.go === null || this.go.join() !== go.join()) return `the go's words ${(this.go ?? []).map(name).join(', ')}: only ${go.map(name).join(', ')} are modelled`;
    if (last !== k.last) return `the go's last word ${hex8(last)}, not this program's ${hex8(k.last)}`;
    if (!k.codec && !k.outs) { const why = this.strange(k.tones); if (why) return why; }
    const lost = k.need.filter((o) => !this.written.has(o)), more = [...this.written].filter((o) => !k.words.has(o));
    if (lost.length) return `${lost.map(name).join(', ')} not written for this request`;
    if (more.length) return `${more.map(name).join(', ')} written: not this program's`;
    if (k.only) return encode ? this.enc.start() : this.alone(k);
    if (encode) return this.enc.start(() => this.scaled(k));
    const job = this.job(k, parts);
    if (typeof job === 'string') return job;
    if (parts) {
      this.feed = { ...job, addr: r(W.stream), jpeg: new JpegStream(), stops: 0 };
      return this.advance();
    }
    const src = k.codec ? this.file(job.g, this.decode(new JpegStream(), r(W.stream))) : this.memory(job.g);
    return typeof src === 'string' ? src : this.run(job, src);
  }
  // The program and the words that go with it, checked: {k, g, axes, luma, tones, outs}, or the reason they are refused. ring: the one-go
  // encode's words that are not the file's
  job(k, parts, ring = null) {
    const r = (o) => this.r(o);
    const variant = PROGRAMS.get(this.program);
    if (!variant) return `a resizer's program of ${this.program} words: the known ones have ${[...PROGRAMS.keys()].join(', ')}`;
    const luma = k.map && !k.codec && r(LUMA[0][0]) === LUMA[0][1];
    const axes = k.filter ? AXIS_WORDS.has(r(FILTER_MODE[0]) & 3) ? r(FILTER_MODE[0]) & 3 : 3 : 0;
    const v420 = k.codec && r(SAMPLING) === S420[0][1], turns = luma ? TURNS.map(([a]) => [a, 0]) : TURNS, dir = Math.max(0, turns.findIndex((t) => t.every((v, i) => v === r(DIR[i]))));
    const words = new Map([...k.fixed, ...k.variant.map(([o, i]) => [o, i === 0 && !k.codec ? 0 : variant[i]]), [CODES_OFF, 0], ...(AXIS_WORDS.get(axes) ?? []), ...(!k.filter ? LEFT[1].filter((v) => !this.differs(LEFT[0], v)).map((v) => [LEFT[0], v]) : []), ...(luma ? [...LUMA, [VARIANT[1], variant[1] >> 1]] : []), ...(v420 ? S420 : []), ...(parts ? [[LIMIT, r(LIMIT)]] : []), ...DIR.map((o, i) => [o, turns[dir][i]]), ...(ring ?? (k.codec ? this.stay(variant[2]) : []))]);
    if (k.outs && (luma || dir)) return 'a first output of the luma alone or turned, with others beside it: not recorded';
    for (const [o, v] of k.outs?.words(variant[1]) ?? []) words.set(o, v);
    const other = [...words].filter(([o, v]) => this.differs(o, v, k.outs?.stale.get(o) ?? STALE.get(o) ?? ALL));
    if (other.length) return `the words ${other.map(([o, v]) => `${name(o)} ${hex8(r(o))} (${hex8(v)})`).join(', ')}: not this program's`;
    const from = ring ? ONE_GO.get(k) : k, g = this.geometry(from, { luma, axes, v420, dir, ring: ring !== null });
    const tones = k.tones ? colourOf(r) : null;                          // imgcolold.mjs
    if (typeof g === 'string' || typeof tones === 'string') return typeof g === 'string' ? g : tones;
    const outs = k.outs ? this.others(k.outs.list, g) : [];
    return typeof outs === 'string' ? outs : { k: from, g, axes, luma, tones, outs };
  }
  // the codec's words a decode sends as the last encode left them (X; +0x2894's upper half too, geometry()): [word, value],
  // where they stand so
  stay(v) {
    const { left } = this.enc, tile = left.get(0x288c);
    return [[0x2a14, 0x253, left.has(0x2a14)], [0x2884, v | 2, tile !== undefined], [0x288c, tile, tile !== undefined]].filter(([o, x, was]) => was && this.r(o) === x);
  }
  // The picture a one-go encode scales for the codec (imgencold.mjs): {out, rec} or the reason it is refused
  scaled(k) {
    if (!ONE_GO.has(k)) return 'an encode with the resizer by other unit masks than the scale\'s';
    const job = this.job(k, false, RING((o) => this.r(o), PROGRAMS.get(this.program)?.[2]));
    if (typeof job === 'string') return job;
    const src = this.memory(job.g);
    return typeof src === 'string' ? src : { out: this.picture(job, src), rec: { ...src.rec, width: job.g.w, height: job.g.h, ...(job.k.reduce ? { reduction: job.g.codes, reduced: job.g.size } : {}) } };
  }
  // the first stage of a memory program's route that this model has none of, by its name, or null; tones: a program with
  // an edit's colours (imgcolold.mjs)
  strange(tones = false) {
    const outs = routeOf(FORMS.e144, (o) => this.r(o));
    if (typeof outs === 'string') return outs;
    for (const o of outs) { const i = o.ops.findIndex((x) => !SCALING.includes(x) && !(tones && x === 'colour')); if (i >= 0) return `the output ${o.output}'s route ${o.ops.join(' < ')}: the stage ${o.stages[i]} (${o.ops[i]}) is not modelled in a scale from memory`; }
    return null;
  }
  // A-IMGPIPEOLD-11: a memory program with several outputs as a program of its own, or why it is none: the first output's
  // words are those of the program with that one alone
  many() {
    const r = (o) => this.r(o), p = parts(r(MASK_A), r(MASK_B));
    if (!p || !this.written.has(MASK_A)) return undefined;
    const why = this.strange();
    if (why) return why;
    const [first, ...rest] = routeOf(FORMS.e144, r), main = first.stages[0], chain = first.stages.join(' < '), base = KINDS.find((k) => k.a === p.base && k.b === (4 | (p.map ? B_SIDE : 0) | (first.ops.includes('reduce') ? B_REDUCE : 0)));
    if (!base || first.full || first.select || first.ops[0] === 'resizer') return `the first output's route ${chain}: not a program that was recorded`;
    const list = [], fields = new Map(FIELDS.map((o) => [o, 0])), feed = (n, from) => { const [o, shift] = FORMS.e144.stages.get(n).field; if (fields.has(o)) fields.set(o, (fields.get(o) & ~(0x1f << shift) | from << shift) >>> 0); };
    first.stages.slice(0, -1).forEach((n, i) => feed(n, first.stages[i + 1]));
    fields.set(0x504, (fields.get(0x504) | main) >>> 0);
    for (const o of rest) {
      const at = [...o.stages], res = at[0] >= 24 ? at.shift() - 24 : null, red = at[0] >= 20 && at[0] <= 23 && at[0] !== main ? at.shift() - 20 : null;
      if (at.join(' < ') !== chain || (red !== null && res === null) || o.full || o.select) return `the output ${o.output}'s route ${o.stages.join(' < ')} beside the first's ${chain}: not one that was recorded`;
      const w = 0x504 + 4 * (o.output - 1 >> 1), n = o.output - 1;
      fields.set(w, (fields.get(w) | o.stages[0] << 16 * (n & 1)) >>> 0);
      if (res !== null) feed(24 + res, red === null ? main : 20 + red);
      if (red !== null) feed(20 + red, main);
      list.push({ k: o.output - 2, res, red });
    }
    // the words of the output's side that go with them: the resizers' axes, and each source and what makes it
    const axes = list.filter((o) => o.res !== null).map((o) => [o.res, r(MANY.resizers[o.res] + 0xc)]), n = p.outs, by = (o) => base.fixed.get(o);
    const sides = [by(FILTER_AXES), 0], from = [0, 0], reduced = [...new Set(list.filter((o) => o.red !== null).map((o) => o.red))];
    for (const [res, v] of axes) sides[res + 1 >> 2] |= ((v & 1 ? 2 : 0) | (v & 2 ? 0x20 : 0)) << 8 * (res + 1 & 3);
    for (const o of list) from[o.k >> 1] |= (o.k + 2 | (o.res === null ? 0 : o.res + 1 << 3) | (o.red === null ? 0 : o.red + 1 << 6)) << 16 * (o.k & 1);
    const values = [...fields, [RUNS_ON, p.reduces | p.resizers << 4], [0x9c28, by(0x9c28) & 0xfffffff | ones(n - 1) << 17 | p.resizers << 24 | p.reduces << 28], [0x9c2c, by(0x9c2c) | ones(n - 1) << 17],
      [0x9c30, by(0x9c30) | (p.resizers & 3) << 30], [0x9c34, 4 | ones(n - 1) << 3 | p.resizers >> 2], ...SOURCES.map((o, i) => [o, from[i]]), [FILTER_AXES, sides[0]], [0x9c50, sides[1]],
      ...(p.resizers ? [[0x9cd4, 0x2200070]] : []), [FORMATS, 0x20202020], ...(n > 4 ? [[0x9cec, 0x20]] : [])];
    const pages = (value) => list.flatMap((o) => writerPage(MANY.pages[o.k], value)), used = [...MASKS, ...list.flatMap((o) => [MANY.pages[o.k] + 0xa4, ...(o.res === null ? [] : span(MANY.resizers[o.res], MANY.resizers[o.res] + 0x30).map(([x]) => x))])].filter((o) => !MASKS.includes(o));
    const codes = reduced.map((j) => CODES + 4 * j), need = [...base.need, ...pages(0).map(([o]) => o), ...used, ...codes];
    return { ...base, a: r(MASK_A), b: r(MASK_B), gate: manyGate(p), need, words: new Set([...need, ...clears]),
      outs: { list, words: (value) => [...values, ...pages(value), ...clears.map((o) => [o, 0])], stale: new Map([[FORMATS, n > 3 ? ALL : ones(8 * n)], [0x9cec, n > 4 ? 0xff : 0]]) } };
  }
  // the outputs 2 to 5 (A-IMGPIPEOLD-11): each one's size, place and map over the first output's picture, or why not
  others(list, g) {
    const r = (o) => this.r(o), out = [];
    for (const { k, res, red } of list) {
      const what = `the output ${k + 2}`, at = MANY.centre + 12 * k, [w, h] = [r(at + 8) & 0xffff, r(at + 8) >>> 16], x = k < 2 ? r(MANY.x) >>> 16 * k & 0xffff : 0, to = r(MANY.pages[k] + 0xa4), dst = (r(MANY.dst + 4 * k) + 2 * x) >>> 0;
      if (w < 2 || h < 2 || w & 1) return `${what}: a destination of ${w} x ${h}`;
      if (x & 1 || 2 * (x + w) > to) return `${what}: the destination's x ${x}, ${w} pixels, at a pitch of ${to} bytes`;
      if (!this.bus.span(dst, (h - 1) * to + 2 * w)) return `${what}: ${h} rows of ${2 * w} bytes from ${hex8(dst)} (pitch ${to}) are not on the bus's memory`;
      const o = { dst, pitch: to, w, h, map: null, codes: null, taps: [null, null] };
      if (res === null) {
        const want = [[at, -(w - 1) * 2048], [at + 4, -(h - 1) * 2048]].filter(([p, v]) => r(p) !== v >>> 0);
        if (w !== g.dw || h !== g.dh || want.length) return `${what}, taken as it is: ${w} x ${h}, not the first's ${g.dw} x ${g.dh}`;
      } else {
        const p = MANY.resizers[res], q = (n) => r(p + n), axes = q(0xc);
        if (red !== null) {
          const v = r(CODES + 4 * red);
          o.codes = [v & 0xff, v >>> 8 & 0xff];
          if (v >>> 16 || o.codes.some((c) => !PRE_CODES.includes(c)) || !v) return `${what}: the reduction's codes ${hex8(v)}`;
        }
        const [fx, fy] = o.codes ? o.codes.map((c) => c + 1) : [1, 1], [mw, mh] = [Math.floor(g.dw / fx), Math.floor(g.dh / fy)], [ax, ay] = [q(4), q(8)];
        if (q(0) || q(0x18) || q(0x30) || axes > 3 || [4, 8, 0xc, 0x10, 0x14].some((n) => q(n) !== q(n + 0x18))) return `${what}: the resizer's page ${name(p)}: not one that was recorded`;
        for (const [i, n] of [0x10, 0x14].entries()) {
          if (!(axes >> i & 1)) continue;
          const v = q(n), t = [0, 1, 2].map((b) => v << 24 - 8 * b >> 24);
          if (v >>> 24 || t[0] + 2 * t[1] + 2 * t[2] !== TAPS / 4) return `${what}: the resizer's taps ${name(p + n)} ${hex8(v)} do not make ${TAPS / 4}`;
          o.taps[i] = t.map((c) => 4 * c);
        }
        // the first and the last place, in 1/4096 of a pixel of the picture that the resizer sees
        const from = (m, c, f) => Math.round(((m - 1) * 2048) + s32(c) / f), x0 = from(mw, r(at), fx), y0 = from(mh, r(at + 4), fy), x1 = x0 + ax * (w - 1), y1 = y0 + ay * (h - 1);
        if (!ax || !ay || x0 < 0 || y0 < 0 || x1 > (mw - 1) * 4096 || y1 > (mh - 1) * 4096) return `${what}: the places ${x0 / 4096}..${x1 / 4096} x ${y0 / 4096}..${y1 / 4096} leave the source's ${mw} x ${mh}`;
        o.map = { dw: w, dh: h, ax, ay, x0, y0, bytes: 2 * w };
      }
      out.push(o);
    }
    return out;
  }
  // A-IMGPIPEOLD-8: the next part of a stream, from the bytes the decoder has to the length +0x2a0c gives now: the run
  // where the stream is whole within it, the codec's stop where it is not, or the reason it is refused
  advance() {
    const f = this.feed, { addr, jpeg } = f, limit = this.r(LIMIT), at = jpeg.length;
    let pic;
    if (limit === ALL) pic = this.decode(jpeg, addr);
    else if (limit <= at || limit > STREAM_MAX) pic = `the stream's length ${hex8(limit)} after ${hex8(at)} bytes`;
    else if (!this.bus.span(addr + at, limit - at)) pic = `the stream's ${hex8(limit)} bytes from ${hex8(addr)} are not on the bus's memory`;
    else pic = this.piece(jpeg, addr, limit - at);
    if (pic === null) { f.stops += 1; this.due = this.clock.t + RUN_NS; return null; }
    this.feed = null;
    const src = this.file(f.g, pic);
    if (typeof src === 'string') return src;
    this.parts_runs += 1;
    return this.run(f, src, { stops: f.stops });
  }
  // The go's last word while the codec waits (E144 0x50355f1d: the enable, the new length or -1, 0x4000)
  goOn(v) {
    const r = (o) => this.r(o), whole = r(LIMIT) === ALL, want = whole ? [[WHOLE, END[1]], [PARTS, 0]] : [[WHOLE, 0], [PARTS, PARTS_BITS]];
    this.waiting = false;
    if (v === GO_ON && want.every(([o, x]) => r(o) === x)) return this.advance();
    this.feed = null;
    return `${hex8(v)} with the length ${hex8(r(LIMIT))} and the enables ${hex8(r(WHOLE))}, ${hex8(r(PARTS))} while the codec waits for the rest of its stream: not its go on`;
  }
  // what the resizer makes of a source's planes (A-IMGPIPEOLD-4, A-IMGPIPEOLD-2)
  picture({ k, g, axes, luma, tones }, src) {
    if (k.reduce) reducePlanes(src.components, g.codes[0] + 1, g.codes[1] + 1);
    const [cy, cb, cr] = src.components;
    if (k.filter) for (const x of [cy, cb, cr]) x.samples = axes & 2 ? prefilter(axes & 1 ? prefilter(x.samples, x.width, x.height, g.taps[0], true) : x.samples, x.width, x.height, g.taps[1], false) : prefilter(x.samples, x.width, x.height, g.taps[0], true);
    const at = { ...g, bytes: 2 * g.dw, x0: g.x0 - 4096 * src.c0, y0: g.y0 - 4096 * src.r0 };
    let out = k.map ? resample(cy.samples, cb.samples, cr.samples, cy.width, cb.width, at) : this.part(cy, cb, cr, at);
    if (tones) colour(tones, out);
    if (luma) out = out.filter((_, i) => i % 2 === 0);                 // A-IMGPIPEOLD-6
    if (g.dir) out = luma ? turnBytes(out, g.dw, g.dh, g.dir) : turn(out, g.dw, g.dh, g.dir).out;      // A-IMGPIPEOLD-7
    return out;
  }
  // One program computed from its source's planes (A-IMGPIPEOLD-4, A-IMGPIPEOLD-2), its end RUN_NS on; more: what else
  // the log says of it
  run(job, src, more = {}) {
    const { k, g, axes, luma, tones, outs } = job, out = this.picture(job, src);
    const extra = outs.map((o) => ({ dst: o.dst, pitch: o.pitch, row: 2 * o.w, rows: o.h, out: scaled(out, g.dw, g.dh, o) }));      // A-IMGPIPEOLD-11 (none with a turn or the luma alone)
    this.runs += 1;
    if (k.reduce) this.reduced_runs += 1;
    if (!k.codec) this.memory_runs += 1;
    if (!k.map) this.plain_runs += 1;
    if (tones) this.colour_runs += 1;
    if (tones?.m) this.matrix_runs += 1;
    if (luma) this.luma_runs += 1;
    if (outs.length) this.many_runs += 1;
    if (g.dir) this.turned_runs += 1;
    if (g.v420) this.v420_runs += 1;
    if (src.rec.stream_size) this.odd_runs += 1;
    if (src.codec) this.work_runs += 1;
    this.pending = { out, row: g.bytes, extra, codec: src.codec ?? null, rec: { n: this.runs, t_ns: this.clock.t, ...src.rec, width: g.w, height: g.h, work: k.codec ? g.work : null,
      dst: g.dst, pitch: g.pitch, dst_width: g.tw, dst_height: g.th, dst_x: g.x, step: [g.ax, g.ay], from: [g.x0, g.y0], taps: [axes & 1 ? g.taps[0] : null, axes & 2 ? g.taps[1] : null],
      ...(k.reduce ? { reduction: g.codes, reduced: g.size } : {}), ...(k.map ? {} : { full: true }), ...(g.whole ? {} : { part: true }), ...(luma ? { luma } : {}), ...(tones ? { tones } : {}), ...(g.dir ? { turn: g.dir } : {}), ...(outs.length ? { outs: outs.map((o) => ({ dst: o.dst, pitch: o.pitch, width: o.w, height: o.h, reduction: o.codes, step: o.map && [o.map.ax, o.map.ay], taps: o.taps })) } : {}), ...more } };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // The decode alone: the codec's whole picture in the work buffer (A-IMGPIPEOLD-3), which must be on the bus's memory
  alone(k) {
    const r = (o) => this.r(o), w = 16 * r(W.mcu_cols), h = 8 * r(W.mcu_rows), pitch = r(W.work_pitch);
    const want = [...new Map([...k.fixed, ...this.stay(0).filter(([o]) => k.fixed.has(o))]), [W.mcu_cols_b, r(W.mcu_cols)], [W.work_pitch, 2 * ceil(w, 32)], [W.work_rows, h * pitch]], other = want.filter(([o, v]) => this.differs(o, v));
    if (this.program || !w || !h || other.length) return `the words ${other.map(([o, v]) => `${name(o)} ${hex8(r(o))} (${hex8(v)})`).join(', ')} of ${w} x ${h}, a resizer's program of ${this.program} words: not the decode alone`;
    const src = this.file({ w, h, spitch: pitch, work: r(W.work) }, this.decode(new JpegStream(), r(W.stream)));
    if (typeof src === 'string') return src;
    if (!src.codec) return `the work buffer ${hex8(r(W.work))} is not on the bus's memory`;
    this.runs += 1; this.work_runs += 1; this.alone_runs += 1;
    this.pending = { out: null, row: 0, codec: src.codec, alone: true, rec: { n: this.runs, t_ns: this.clock.t, ...src.rec, width: w, height: h, work: r(W.work), dst: null, alone: true } };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // A program without the map (A-IMGPIPEOLD-5): dw x dh pixels from the source's column and row, as 770 rows
  part(cy, cb, cr, { dw, dh, x0, y0, bytes }) {
    const out = new Uint8Array(bytes * dh), c = x0 >> 12, l = y0 >> 12;
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x += 2) {
      const o = y * bytes + 2 * x, a = (l + y) * cy.width + c + x, b = (l + y) * cb.width + ((c + x) >> 1);
      out[o] = cy.samples[a]; out[o + 1] = cb.samples[b]; out[o + 2] = cy.samples[a + 1]; out[o + 3] = cr.samples[b];
    }
    return out;
  }
  // The source of a decode: the file's planes, and the codec's rows for the work buffer
  file(g, pic) {
    if (typeof pic === 'string') return pic;
    const { components: c, width, height } = pic, v = g.v420 ? 2 : 1;
    if (c.length !== 3 || c[0].h !== 2 || c[0].v !== v || c.slice(1).some((x) => x.h !== 1 || x.v !== 1)) return `the stream's sampling ${c.map((x) => `${x.h}x${x.v}`)} is not ${g.v420 ? '4:2:0' : '4:2:2'}, the mode of the codec's words`;
    // A-IMGPIPEOLD-10: the words may name an even size a column or a row short of the stream's
    if ([g.w, g.w | 1].every((x) => x !== width) || [g.h, g.h | 1].every((x) => x !== height) || this.r(W.mcu_cols) !== Math.ceil(width / 16) || this.r(W.mcu_rows) !== Math.ceil(height / (8 * v))) return `the stream's ${width} x ${height} against the words' ${g.w} x ${g.h}`;
    if (g.v420) for (const x of c.slice(1)) twoRows(x, height);        // A-IMGPIPEOLD-9
    // A-IMGPIPEOLD-3
    const row = 4 * ((width + 1) >> 1), at = this.bus.left(g.work), codec = at ? { dst: g.work, pitch: g.spitch, rows: height, row } : null;
    if (codec && !this.bus.span(g.work, (height - 1) * g.spitch + row)) return `the work buffer's ${height} rows of ${row} bytes from ${hex8(g.work)} (pitch ${g.spitch}) are on the bus's memory only in part`;
    if (codec) codec.out = pairRows(...c, width, height);
    if (width !== g.w || height !== g.h) c.forEach((x, i) => firstOf(x, i ? (g.w + 1) >> 1 : g.w, g.h));
    return { components: c, codec, c0: 0, r0: 0, rec: { stream: this.r(W.stream), bytes: pic.bytes, ...((width | height) & 1 ? { stream_size: [width, height] } : {}) } };
  }
  // The source of a memory program: the planes of what it reads, from the pixel pair and row c0, r0 on: the whole
  // picture for the reduction, else the part between the map's first and last positions with their right and lower
  // neighbours, and two more samples of each plane on every side for the prefilter's outer taps
  memory(g) {
    const src = this.r(W.src), m = g.filter ? 2 : 0, whole = g.codes !== null;
    if (!this.bus.span(src, (g.h - 1) * g.spitch + 2 * g.w)) return `the source's ${g.h} rows of ${2 * g.w} bytes from ${hex8(src)} (pitch ${g.spitch}) are not on the bus's memory`;
    const c0 = whole ? 0 : 2 * Math.max(0, (g.x0 >> 13) - m), r0 = whole ? 0 : Math.max(0, (g.y0 >> 12) - m);
    const w = whole ? g.w : Math.min(g.w, 2 * ((g.x1 >> 13) + 2 + m)) - c0, h = whole ? g.h : Math.min(g.h, (g.y1 >> 12) + 2 + m) - r0;
    const planes = pairPlanes(this.bus, src + r0 * g.spitch + 2 * c0, g.spitch, w, h);
    return { components: planes.map((samples, i) => ({ samples, width: i ? w >> 1 : w, height: h })), c0, r0, rec: { memory: true, src, src_pitch: g.spitch } };
  }
  // The words that go with the picture, each as the library makes it from the request (X), or why not: the source's
  // size w x h and pitch, the destination, and the map from the picture the resizer sees (reduced, with the reduction's
  // codes)
  geometry(k, { luma = false, axes = 3, v420 = false, dir = 0, ring = false } = {}) {
    const r = (o) => this.r(o), size = (v) => [v & 0xffff, v >>> 16], [w, h] = size(r(W.src_size)), [dw, dh] = size(r(W.dst_size));
    if (!w || !h) return `a source of ${w} x ${h}`;
    if (dw < 2 || dh < 2 || (dw & 1)) return `a destination of ${dw} x ${dh}`;
    const codes = k.reduce ? [r(CODES) & 0xff, (r(CODES) >>> 8) & 0xff] : null;
    if (codes && (r(CODES) >>> 16 || codes.some((c) => !PRE_CODES.includes(c)) || !(codes[0] | codes[1]))) return `the reduction's codes ${hex8(r(CODES))}: not two of ${PRE_CODES}`;
    let [mw, mh] = codes ? [Math.floor(w / (codes[0] + 1)), Math.floor(h / (codes[1] + 1))] : [w, h];
    // (a picture of an odd width in memory is a column wider than its own, whose the map is: A-IMGPIPEOLD-10)
    const own = codes && !k.codec ? Math.floor((w - 1) / (codes[0] + 1)) : mw;
    if (own !== mw && r(W.cx) === (own - 1) * 8) mw = own;
    const spitch = k.codec ? 2 * ceil(w, 32) : r(W.in_pitch), cols = Math.ceil(w / 16), lines = v420 ? 16 : 8, rows = Math.ceil(h / lines), odd = k.codec && !codes ? [w & 1, h & 1] : [0, 0];
    if (spitch < 2 * w || spitch & 1) return `a source of ${w} pixels at a pitch of ${spitch} bytes`;
    // the steps of a destination pixel in the source and the first pixel's place from its centre, 4.12 fixed; the
    // centres. A file is always taken whole
    const step = (n, m) => Math.floor(((n - 1) * 4096) / (m - 1)), ax = k.map ? r(W.ax) : 4096, ay = k.map ? r(W.ay) : 4096;
    const [lx, ly] = size(r(W.dst_last)), px = (lx - (dw - 1)) / 2, py = (ly - (dh - 1)) / 2;      // (without the map: the part's first pixel)
    const want = [[W.dcx, -(dw - 1) * 2048], [W.dcy, -(dh - 1) * 2048], [W.src_area, k.codec ? ceil(w, 16) * h : (spitch / 2) * h], [W.in_pitch, spitch], [W.tile_rows, k.codec ? r(W.tile) >>> 16 : ring ? 8 * (r(0x288c) >>> 16) : dh]];
    if (k.map) want.push([W.ccx, r(W.cx)], [W.ccy, r(W.cy)], [W.cax, ax], [W.cay, ay], [W.x0, Math.trunc((-ax * (dw - 1)) / 2)], [W.y0, Math.trunc((-ay * (dh - 1)) / 2)], [W.dst_last, (dh - 1) * 65536 + dw - 1]);
    // (a picture in memory may be read in part behind the reduction too: X, the enlarged view of 5184 x 3888)
    if (k.map && k.codec) want.push([W.cx, (mw - odd[0] - 1) * 8], [W.cy, (mh - odd[1] - 1) * 8], [W.ax, step(mw, dw)], [W.ay, step(mh, dh)]);
    if (k.filter) want.push([W.tap_x_b, r(W.tap_x)], [W.tap_x2_b, r(W.tap_x2)], [W.tap_y_b, r(W.tap_y)], [W.tap_y2_b, r(W.tap_y2)]);
    if (k.codec) want.push([W.work_pitch, spitch], [W.work_rows, lines * spitch], [W.mcu_cols, cols], [W.mcu_cols_b, cols], [W.mcu_rows, rows], [W.mcu_rows_b, ((this.enc.left.get(W.mcu_rows_b) ?? 0) + rows) >>> 0], [W.src, r(W.work)]);
    const off = want.filter(([o, v]) => this.differs(o, v));
    if (off.length) return `${off.map(([o, v]) => `${name(o)} ${hex8(r(o))} (${hex8(v)})`).join(', ')}: not the words of ${w} x ${h} to ${dw} x ${dh}${k.codec ? ' (a part of a file is not modelled)' : ''}`;
    // the first and last pixel's place in the source, 1/4096 of a pixel
    const x0 = k.map ? r(W.cx) * 256 + s32(r(W.x0)) : px * 4096, y0 = k.map ? r(W.cy) * 256 + s32(r(W.y0)) : py * 4096, x1 = x0 + ax * (dw - 1), y1 = y0 + ay * (dh - 1);
    if (!ax || !ay || (!k.map && !(Number.isInteger(px) && Number.isInteger(py))) || x0 < -2048 * odd[0] || y0 < -2048 * odd[1] || x1 > (mw - 1) * 4096 || y1 > (mh - 1) * 4096) return `the places ${x0 / 4096}..${x1 / 4096} x ${y0 / 4096}..${y1 / 4096} leave the source's ${mw} x ${mh}`;
    const whole = k.map ? ax === step(mw, dw) && ay === step(mh, dh) : mw === dw && mh === dh;
    if (k.codec && !whole) return `a part ${dw} x ${dh} of a file of ${w} x ${h}: not modelled`;
    const tap = (a, b) => [r(a) & 0xffff, r(a) >>> 16, (r(b) << 16) >> 16], taps = k.filter ? [tap(W.tap_x, W.tap_x2), tap(W.tap_y, W.tap_y2)] : [];
    // (an axis the prefilter leaves out has taps of 0 where the picture grows along it: X, E145's view of 960 x 720)
    for (const [i, t] of taps.entries()) if (((axes >> i) & 1 || t.some((x) => x)) && t[0] + 2 * t[1] + 2 * t[2] !== TAPS) return `the prefilter's taps ${t} do not make ${TAPS}`;
    const [tw, th] = dir === 0 || dir === HALF ? [dw, dh] : [dh, dw];             // (the picture as it lies in memory)
    const x = r(W.dst_x), to = r(W.dst_pitch), bytes = luma ? tw : 2 * tw, dst = (r(W.dst) + 2 * x) >>> 0;
    if (!luma && dir && tw & 1) return `a turned picture of ${tw} x ${th}: an odd width in pixel pairs is not modelled`;
    if (luma && x) return `a luma output at the destination's x ${x}: only 0 is modelled`;
    if ((x & 1) || 2 * x + bytes > to) return `the destination's x ${x}, ${tw} pixels, at a pitch of ${to} bytes`;
    if (!ring && !this.bus.span(dst, (th - 1) * to + bytes)) return `the destination's ${th} rows of ${bytes} bytes from ${hex8(dst)} (pitch ${to}) are not on the bus's memory`;
    return { w, h, spitch, size: [mw, mh], codes, filter: k.filter, dw, dh, tw, th, dir, v420, ax, ay, x0, y0, x1, y1, taps, whole, x, pitch: to, bytes, dst, work: r(W.work) };
  }
  // the stream at addr from the bytes the decoder has to its EOI, read in pieces, each as long as all before it: the
  // picture, or why it is refused
  decode(jpeg, addr) {
    for (;;) {
      const at = jpeg.length, n = Math.max(CHUNK, at), len = Math.min(n, this.bus.left(addr + at), STREAM_MAX - at);
      if (!len) return `the stream at ${hex8(addr)}: ${at ? jpeg.short : 'not on the bus\'s memory'}`;
      const pic = this.piece(jpeg, addr, len);
      if (pic !== null) return pic;
    }
  }
  // its next len bytes: the picture, null where they end before its last block, or why they are refused
  piece(jpeg, addr, len) {
    const at = jpeg.length, bytes = new Uint8Array(len);
    this.bus.ahead(addr + at, bytes);
    try {
      const pic = jpeg.push(bytes);
      this.bus.took(addr + at, (pic === null ? jpeg.length : pic.bytes) - at);
      return pic;
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      this.bus.took(addr + at, jpeg.at - at);
      return `the stream at ${hex8(addr)}: ${e.message}`;
    }
  }
  // the lab clock: the codec's rows and the destination's written, the end raised
  complete(at) {
    if (this.due > at) return;
    if (this.still) { this.still.complete(); return; }
    if (this.feed) {                                                   // A-IMGPIPEOLD-8: the codec at the stream's length so far
      this.due = Infinity; this.waiting = true;
      this.regs.set(END[0], (this.r(END[0]) | STOP) >>> 0);
      this.update(); return;
    }
    if (this.enc.job) {                                                // imgencold.mjs
      const end = this.enc.complete();
      if (end) this.end(end.rec, end.bits | (end.scaled ? END[1] : 0), end.scaled);
      return;
    }
    const { rec, out, row, codec, alone, extra = [] } = this.pending;
    this.due = Infinity; this.pending = null;
    if (codec) for (let y = 0; y < codec.rows; y++) this.bus.write(codec.dst + y * codec.pitch, codec.out, y * codec.row, codec.row);
    if (out) for (let y = 0; y < rec.dst_height; y++) this.bus.write(rec.dst + y * rec.pitch, out, y * row, row);
    for (const o of extra) for (let y = 0; y < o.rows; y++) this.bus.write(o.dst + y * o.pitch, o.out, y * o.row, o.row);
    this.end(rec, alone ? END_ONLY : END[1], !alone);
  }
  // a run logged and its end raised: +0x070's bits, and the resizer's where it ran
  end(rec, bits, resizer) {
    this.log.push(rec);
    if (this.log.length > RUNS_KEPT) this.log.shift();
    if (resizer) this.regs.set(RSZ_STATUS, this.r(RSZ_STATUS) | RSZ_END);
    this.regs.set(END[0], (this.r(END[0]) | bits) >>> 0);
    this.update();
  }
  // the newest run, or null before the first end
  last() { return this.log.at(-1) ?? null; }
}
