// S-IMGPIPE: the image library's pipeline block at 0x9c200000 and the JPEG codec at 0x99900000 (board imgpipe;
// docs/hle-gaps/4.8.md 4.8.13), as far as the play module's view decode drives them: the library's request kind 10, which
// its generic handler 0x5046d994 runs (the parameters' packing 0x504809ec into a register image, the units' set-up
// 0x5048134d, the go 0x504814d2, the end 0x504814ef). A register file with the behaviour the driver relies on, and one
// program computed: the codec decodes a baseline JPEG from memory and the resizer scales the picture into a display
// buffer. Every other program is refused (a bus error at the start), so nothing the lab does not know is computed.
// Evidence D unless tagged; addresses E143's.
//
// The block's units: the set-up writes each unit's words from its part of the register image, by the bit of the
// image's three unit masks A, B and C at its +0, +4 and +8 (0x50481cd5..0x50482224). The decode's masks are A 0x80301,
// B 0x100001 and C 0x107 (X), which the model's start requires (or the full-size decode's, below, or A 0x80201, the
// decode without the prefilter: E146's EVF view, docs/hle-gaps/4.1.md 4.1.44). Their units: +0x400 (A bit 0; what
// it does is ?), +0x2e00 (A bit 8, the prefilter), +0x2400 (A bit 9, the resizer's map), +0x800 (B bit 0, the output), +0xb400 (B
// bit 20, the resizer, with its program of 0x13a2 words copied from the image's table 0x5063a040 to +0x20000,
// 0x50482e38), +0xb000 (C bit 0, the codec's output), +0xb080 and +0x3a00 (C bit 1, the codec's side), +0xae00 (C
// bit 2, the codec's stream), and +0xc00 (0x50481c53, 0x50482444, always written). A bit 19 and C bit 8 have no
// pages of their own on this path (X).
//   +0x000..+0x2fc  the block's own words, only those the decode writes (OWN, X); any other is UNKNOWN:
//     +0x000 / +0x004, +0x010 / +0x014, +0x018 / +0x01c  written with the masks A, B and C: +0x004, +0x014, +0x01c by
//           the set-up (0x50481393..a9), +0x000, +0x010, +0x018 by the end (0x50481715..25); storage (I: set and
//           clear pairs)
//     +0x020, +0x024, +0x030..+0x03c, +0x0c8, +0x130, +0x150, +0x154, +0x248..+0x254, +0x260..+0x26c, +0x2d8..+0x2e8,
//           +0x2f0, +0x2f4  the go's, the end's and the clock words' (0x5048d48a, 0x5048d53a) writes: storage
//     +0x0cc, +0x0e8, +0x0f4  the go's starts (0x5048198b: +0x0c8 = 0x102 and +0x0cc = 5 after the codec's own start,
//           then +0x0e8 = B & 0x700000 and last +0x0f4 = 5): the model starts a run at +0x0f4 written 5 after the
//           other three (I: which word starts which unit is not read)
//     +0x10c, +0x110, +0x11c, +0x120, +0x12c  statuses, write 1 to clear (the handler writes back what it read,
//           0x5048bbc6..cf; the end writes the unit masks, 0x504815dd..0x50481611). The model sets +0x120 bit 20, the
//           resizer's end
//     +0x134, +0x13c, +0x140  IRQ 288's enables of +0x110, +0x120 and +0x12c (the handler 0x5048bb88 ands each pair
//           and clears the three enables): the line is high while a pair has a common bit (I, from the handler)
//     +0x150, +0x154  the same handler's second enables, of +0x120 and +0x12c, which the go of a limited stream sets
//           (below; 0 for a whole one)
//     +0x228, +0x2b4  read, masked and written back by the set-up and the end (0x50481c62, 0x504813c8, 0x5048150d):
//           storage
//     +0x2f8  written 0x2611 after the clock words; the driver then waits until its low byte reads 0 (0x5048d523..
//           2f): the low byte reads 0 at once (I: the hardware's time)
//   +0xb470  written 0x47f after the resizer's words (0x50482bc6..ce): storage; +0xb478 its interrupt enable; +0xb47c
//           its status, which the handler reads with +0xb478: bit 0 the end (the callback's phase 12, 0x5048bcba; but
//           where the record's halfword +44 has bit 5 the handler writes +0x1b4 = 0x800000 and returns, 0x5048bc05..19,
//           not taken here, X), bit 1 another end (phase 12 with the record's halfword +46, I: an error). The set-up
//           writes it 0 from the image (X); the model sets bit 0 at a run's end
// The codec's words (its start 0x5050a2ba with mode 0, the decode): +0x000c written 4, then 0 after a short loop
// (0x5050a2d2..e4), and 5 by the end (0x50481657); +0x0008 = 0 (1 for an encode); +0x1000 = 0x8004, +0x100c = 0x8002,
// +0x1028 = +0x102c = 0xffff, then +0x1000 read and written back with bit 0 set (0x5050a4a5..a9): the codec's start.
// +0x0004 and +0x1004 are its init's (0x5050a282). The encode's words (+0x1014, +0x1058.., the tables at +0x1200..,
// +0x1c00..) are not in the map: a bus error. The driver reads no codec status on this path (X).
//
// The program's words, each written since the last run (the set-up writes all of them before every go):
//   +0xae00 = 2 and +0xae04 the stream's address, the request's source word 0 (0x50477451..54): the file from SOI (X);
//           +0xae0c = +0xae10 = 0xffffffff (no limit: the model reads to the stream's EOI), or +0xae0c the bytes of
//           the stream that are in memory so far (the limited stream, below)
//   +0xb004 = 1 and +0xb088 bits 2..0 = 1: the mode of 8-line MCUs (0x504772af..bf, 0x5047733b..43; X: the request's
//           source format 7170, a 4:2:2 picture), or both 0, 16-line MCUs (the format 7171, 4:2:0: below); another mode
//           is refused. +0xb08c the MCUs a row, ceil(width / 16), +0xb080 the MCU rows, ceil(height / 8) or / 16
//           (0x504772d5..fe); +0xb00c the codec's output address >> 4, the request's source +28 (0x504773c2..ca: a
//           work buffer of the play module's: X, bus 0xcfbd5400 and 0xe2f61400, MM's bank 0x22, and 0xc620f400, bank
//           0x5a, which om1.bus backs since 4.3.38, src/fw/board.mjs play_banks). A work buffer on the lab's DRAM is
//           refused but for a block of MM's bank 0 (mm_bank0, which src/lab/playmod.mjs gives): while the application
//           counts pictures not yet recorded, playback takes its buffer from there (X: bus 0xb8000000, MM's kind 0x5e,
//           D: 0x50534abe..0x50534ad5; docs/hle-gaps/4.8.md 4.8.51). +0xb010 its pitch in bytes >> 4: the source
//           record's halfword +10 in pixels, rounded up to 64, times 2 (0x504773cd..ee; X: 1664 pixels for a width of
//           1620). C bit 8 makes the packing take both from the
//           source record, where the direct program (below) takes the destination's (0x504773be..c0), and +0xb018 the
//           bytes / 16 of one MCU row, not of the picture (0x5047734a..73; X: 0x660); the other words are the direct
//           program's (+0xb000 0, +0xb020 bits 9..8 = 1, X). A-IMGPIPE-14 (docs/hle-gaps/4.8.md 4.8.40): a view
//           decode leaves the codec's picture there, before the reduction and the prefilter, as the direct program's
//           3074 pairs: playback's enlarged view is a memory program whose source is that address, pitch and size
//           (X), as the image format 3074 (its input code 4, D), and nothing else writes there first (X: zero without
//           this). A-IMGPIPE-5: the full-size decode leaves it in its own too (bank 0x5a in OK's; bank 0x22 on E143
//           with a 1600 x 1200 picture in the viewfinder, the same output words, where the enlarged view reads it, X)
//   +0xb550 the resizer's source address >> 4, the same buffer (0x5047991b..36; a crop offset added, 0x50479937..65:
//           refused when not 0), +0xb548 the source's width | height << 16 (0x504799a8..db)
//   +0x249c, +0x24a0 the source's centre, (width - 1) << 3 and (height - 1) << 3 (0x504785b1..); +0x24ac, +0x24b0 the
//           steps of a destination pixel in the source, 4.12 fixed (0x504784f4..0x5047853e: ((width - 1) * 100 << 12)
//           over a divisor of the caller's; X: 0x1cd0 and 0x1cd2 for 1620 x 1080 to 900 x 600, the divisors 89900 and
//           59900, the destination's size less 1, times 100); +0x24b4 the x position's term in y (0x5047a47a..97: an
//           affine map) and +0x24b8 (I: y's term in x): refused when not 0; +0x24a4, +0x24a8, +0x24bc, +0x24c0 the
//           same for the chroma (X; refused when they differ from the luma's)
//   +0xb514, +0xb518 the source position of the destination's pixel (0, 0) from the source's centre, .12 fixed: (the
//           x step * -(destination width - 1) + the cross term * -(height - 1)) / 2 (0x5047a460..97); +0xb598, +0xb59c
//           the destination's centre, -(width - 1) << 11 and -(height - 1) << 11 (0x5047a8ec..f9); +0xb5a0 the
//           destination's width | height << 16 (0x5047a98f..b2), +0xb5ac the same less 1
//   +0xb560 the destination's address >> 4 (0x5047ef36..3c, 0x5047f256); +0x8b8 its format: the low nibble 2 with
//           bit 8 clear for the image format 3074 (0x5047ecbf..0x5047ed04; 3330 sets bit 8 and is refused), bytes Y Cb
//           Y Cr a pixel pair (as the fill composes its word for 3074, 0x50490c89..a4); +0x8ac bits 16..3 the pitch
//           in units of 64 pixels (0x5047ef83..b0). The low nibble 7 for the image format 3079 (0x5047ed32..54;
//           docs/hle-gaps/4.3.md 4.3.42): a luma plane of a byte a pixel at +0xb560 and a chroma plane at +0xb574 with
//           half its rows at the same pitch, +0x8ac in units of 128 pixels (0x5047efb4..f7), A-IMGPIPE-7. The low nibble
//           1 for the image format 3076 (0x5047ed5a -> 0x5047ee70..7a; docs/hle-gaps/4.8.md 4.8.45): the luma plane alone,
//           A-IMGPIPE-22, +0x8ac in units of the page's +0x8c0's entry of the table 0x6065b000 (0x5047ef6d..0x5047ef9f),
//           0 for 128 pixels (X: 640 x 480 at 640, E143's picture for its face search, play_img_make_face_pic_format
//           0x518b31ce, whose bytes go to the FACE task, 0x518af95b). The packing gives it no second address: +0xb574 is
//           written 0 (X). I: that the unit writes the luma as for 3079 and no byte more. An x, a turn, another +0x8c0
//           and a second address (none seen) are refused
//   +0xb588 the destination's x in pixels of its row (the request's destination +16, 0x5047f26d..71; y goes into
//           +0xb560 as rows): A-IMGPIPE-9 (docs/hle-gaps/4.1.md 4.1.51; X: 24 for INFO's detail view, and 54, 212 and
//           370 for the index view's three thumbnails, which go to one +0xb560, the x of their cells in the plane,
//           4.8.37; 0 in every other run seen). D, from the library's other uses of the word: where one picture is written by two halves
//           (0x50473944..0x504739b5) the size is halved and w / 2 added to the word (for the format 3298 the address
//           moves instead); the packing at 0x504792d0..0x5047937a writes it beside a last pixel +0xb5ac of w + 2x - 1,
//           a margin of x on both sides; and the address of a picture written from its last pixel is taken at
//           ((x + w) / 16) * 2 16-byte units past the row (0x5047f1bb..0x5047f201). I: that the unit starts each row
//           there. The model writes each row 2x bytes on, in the image format 3079 the rows of both planes x bytes on
//           (docs/hle-gaps/4.8.md 4.8.62; X: 240, the time-lapse movie's 4:3 picture in the middle of 1920 columns;
//           D: the packing's one write of the word is for every format, and the picture's address has no x in it); an
//           odd x (the builders clear bit 0), one of more than 16 bits and one that leaves the pitch are refused
//   +0x8c4 the output's direction, bits 7..6 of the destination's image format, and +0x8b4 its bit 5 (0x5047ec62..7b;
//           the page writer 0x50482b9d copies both on every set-up): docs/hle-gaps/4.8.md 4.8.41. The source is turned
//           on its way out, its sizes +0xb5a0 and +0xb5ac staying the unturned ones, and the packing puts +0xb560 at
//           the corner the first pixel goes to (0x5047f15d..0x5047f225, for the low nibbles 1 and 2 of +0x8b8 alone):
//             0  the first row (with +0x8b4 1 the last: upside down)
//             1  the first row, height / 16 units of 32 bytes on (0x5047f18e): the right end, a quarter turn clockwise
//             2  row width - 1 (0x5047f1ae): the lower left corner, a quarter turn counterclockwise
//             3  row height - 1, (x + width) / 16 units on (0x5047f1bb; with +0x8b4 1 the first row): a half turn
//           X: the wizard's Rotate gives 2, 3, 1 and 0 at its four UPs, and the view of a file so marked 2. A start at
//           the right names the pixel past the row's last (D: height, not height - 1). A-IMGPIPE-16 (I): a turned pair
//           takes the chroma of the source pair its even pixel comes from. A-IMGPIPE-17 (I): where width or height is
//           not a multiple of 16 (X: the half turn's 900) the address is that end rounded down to 32 bytes, and the
//           unit still fills the rectangle the request names. +0x8b4 1 (none seen), another direction and a turn into
//           the format 3079 (whose address the packing leaves at the first row) are refused
// The 4:2:0 decode (docs/hle-gaps/4.8.md 4.8.43; X, E143, E146 and E147: PLAY of a 4:2:0 file; the source format 7171,
// which 0x504771b2..0x504771d1 turns into +0xb088 = 0x20000 where every other format gets 0x30001). Against a 4:2:2
// file of the same size six words differ and no other (X): +0xb088 and +0xb004 (0 for 1), the MCU rows of 16 lines
// +0xb080 and +0x3a14, +0x3a10 (1 for 0; what it asks is ?), and +0xb018, one MCU row of the output in 16-byte units:
// ((MCUs a row + 1) >> 1) << 6 for 16 lines, << 5 for 8 (D, 0x50477350..73). Either is two bytes a pixel; the output's
// pitch +0xb010 is the same, and so is all the resizer is told of the work buffer (its address, size and pitch, the
// input unit's 3074 code +0x47c = 4). So the codec's side hands on a 4:2:2 picture in both modes (D, from the words):
// it makes two chroma rows of each one the stream holds. A-IMGPIPE-20 (I): it writes each row twice (no word names a
// filter; an interpolation between the rows is not ruled out: a frame read back from a camera would settle it)
// A picture of an odd width or height (docs/hle-gaps/4.8.md 4.8.43; X: 2048 x 1365, 1023 x 683, 1600 x 1067, 1000 x
// 667): the play module's request may give one column or row less than the stream holds (1022 of 1023, 1066 of 1067),
// over the same MCUs, and the centre it asks for is a whole pixel, so the map's centre is that of the even size ((2 * c
// - 1) * 8, 0x50478434..5e, 0x504784e3..e5; X: 1363 * 8 for 1365 rows) while its steps are the whole size's: the first
// position is up to half a pixel before the source (X: -0.49). A-IMGPIPE-21 (I): the resizer takes the words' size from
// the first pixel of the codec's output, whose place and pitch they are, and a position before the first sample takes
// that sample; that output, which the enlarged view reads again, is the stream's whole picture, and of an odd width its
// last pair's second Y repeats the last column (the stream's own padding is as likely). The full-size decode of an odd
// height names the size with the last row and the last pixel without it (X: 667 and 665, +0xb5a0 and +0xb5ac): all the
// rows of the size are written. The reduced enlarged view of an odd width: startMemory's note
// The limited stream (docs/hle-gaps/4.1.md 4.1.51; X: PLAY of a file above 0x40000 bytes): the play module's loader reads
// a file in pieces of 0x40000 (0x518a4f55) and has the view decoded once the first is in memory. The request's +40 (the
// issue block's +20, 0x5048f3b1..ba) then holds the bytes there, -1 for the whole file; the codec's packing writes it to
// +0xae0c where it is not 0 and sets the job's +168 bit 16 (0x50477464..7d), for which the go enables +0x150 = 0x100000
// and +0x154 = 4 in place of +0x13c (0x50481af6..0x50481b24; -1: +0x13c, 0x50481b26..3f). IRQ 288's handler ands them
// with +0x120 and +0x12c (0x5048bc65..7a) and takes +0x12c bit 2 as phase 10. The next issue (d0 not 0, 0x5048f33e,
// 0x504938d8) then calls 0x504818db: with more bytes it adds them to +0xae0c and enables the pair again, with -1 it
// writes -1 and enables only the end; both write +0x0f4 = 4, the codec's go on (D). A-IMGPIPE-10 (I): the codec stops
// where it needs a byte at or past +0xae04 + +0xae0c, sets +0x12c bit 2 RUN_NS after the go, and goes on from there
// at +0x0f4 = 4. The model keeps the bytes it was given at each stop, so what memory holds past the limit is never
// decoded, and computes the picture when the stream is complete within the limit. The direct program's limited stream
// (+0x17c = 5, 0x50481c17) stays refused
//   +0x2e60 the prefilter's mode, 0x500 with bit 0 for x and bit 1 for y, and its taps: +0x2e64 the x filter's centre
//           tap | the next << 16, +0x2e68 its outer tap; +0x2e6c, +0x2e70 the y filter's; +0x2e7c..+0x2e8c the same
//           again (0x504e2425: for each axis whose ratio is above 1024, the row 0x504e23a5 finds by the ratio, .10
//           fixed, ((source - 1) * 100 << 10) / ((destination - 1) * 100), 0x50478284..ab, in the 40 thresholds at
//           0x5066fb58; the rows, 0x506a4a64's pointers: a pre-reduction code 0, 1, 3 or 7 and three taps). Every
//           row's taps make 128 as centre + 2 * next + 2 * outer (X: all 40), so a symmetric filter of 5 taps in 1/128
//           (I). X: 68, 34 and -4 for the view's 1844 (1.80). A row with a pre-reduction (a ratio above 3327, 3.249;
//           X: the detail view's 3504 and 3507) puts the reduction unit ahead of the prefilter (below)
// The reduction unit (docs/hle-gaps/4.1.md 4.1.45; X: INFO's detail view, 1620 x 1080 to 474 x 316, codes 1 and 1):
// the packing 0x50478282..0x504782c5 keeps the codes 0x504e2425 returns (x in the low byte, y in the next) and, with
// either not 0, 0x50478363 calls 0x50474c41, which for the job's first pipeline (its +4 0) sets mask B bit 12, the
// image's +16 bit 12 and +40 bit 18 (X: +0x260 and the clock words +0x2d8 / +0x2e8), puts the job's chain tail (its
// +48) in the unit's input field (the image's +188 bits 5..0: +0xce8), sets +0xd00 bit 0 and +0xd04 = 0, makes 26 the
// chain's tail, sets the resizer page's +0xb4dc bit 12 (the image's +11344) and writes the codes to the image's +696;
// the set-up's 0x5048222c then writes +0xd04 and +0xf00 for B bit 12 (+0xd08 / +0xf04, +0xd0c / +0xf08, +0xd10 /
// +0xf0c for bits 13, 14, 15, the unit's other instances, which the model refuses). The map's packing 0x504783df
// divides the source's size by code + 1 per axis (0x50478485..0x504784d4; X: the centres +0x249c / +0x24a0 and the
// steps are those of 810 x 540), while the resizer's source words (+0xb548, +0xb550) stay the codec's 1620 x 1080
// (X). A-IMGPIPE-8 (I): the unit averages each block of code + 1 samples per axis of every plane, the chroma at its
// own resolution, rounded to nearest (a size that is not a whole number of blocks: A-IMGPIPE-15, below).
// The codes 3 and 3 run too (4.1.48; X: INFO's 474 x 316 of a 3240 x 2160
// picture, 810 x 540 and the row 74, 33, -6). The packing's fixed-taps branch (0x504782f3..0x5047835b, for a job
// record of the kind 0 whose +14 has the low nibble 2 to 5; never a play module request, whose kind is 10 or 3)
// writes the row at 0x6065aece, 34, 29, 18, as the taps of each axis with a code and clears the codes, so the block
// sees the decode's masks without the unit and a prefilter of those taps: the decode above, nothing of its own
// So a destination pixel (x, y) reads the source at centre + (+0xb514 + x * step) / 4096: 0.049 .. 1618.95 for 0 ..
// 899 of the 900 x 600 view (X).
// A-IMGPIPE-2 (I): what the units between the codec and the output do to the samples is read only as far as the
// words above (the resizer's program, the words of the units at +0x400 and +0xc00 and the resizer's filter are not).
// The model filters each plane with the prefilter's 5 taps along x and then y (the edge samples repeated, the sum
// rounded to 1/128, the chroma planes at their own resolution) and samples the result at the position above by
// linear interpolation between the four neighbours, the chroma at the even pixel of each destination pair, at half
// its x. What would settle it: the resizer's program, or a frame read back from a camera.
// A-IMGPIPE-1 (I): the destination is written and the end raised RUN_NS of lab time after the start (the units' time
// is not known).
// S-PIPESTILL (docs/hle-gaps/4.3.md 4.3.23; opt-in: `still` set, which src/lab/rec.mjs does only for the picture's
// run under OM_EMU_REC_WB=run): the still's development program as the run's phase 5 sets it up, kept as storage. The
// still's set-up (X, E143, the default session's picture: masks A 0x80051, B 0x640002, C 0xb00) writes, besides the
// block's own words above, the pages STILL_RANGES: +0x1000 (A bit 6, the stages' block O at +0x80, the writer
// 0x50482623), +0x3400 and +0x14800 (the unit page copy 0x504825de: 0x504825ec and 0x5048261a), +0x3a00..+0x3c00,
// +0x8000 and +0x9800 (the resizer side's writer at 0x50482b62.., one page a pipeline), +0xb800..+0xbd00 (the
// resizers 1 and 2: +0xb870.., +0xbc70), +0xc800..+0x10800 (the table writer 0x50482e6f: the gamma tables at
// +0xd000, +0xd800, +0xe000, the luminance LUT at +0xf000, the ten tables of 128 at +0xf400..+0x10600; D, 4.8.13's
// "development's pages"), and the resizers' programs, which 0x50482e38(n) copies to 0x9c220000 + n << 16: n 1 the
// 5026 words of 0x6065b060 to +0x30000, n 2 the 32 words of 0x6065fee8 to +0x40000 (D). The block's map is
// therefore the library's whole operand range 0x9c200000..0x9c26ffff (D, 4.3's scan); outside still mode the pages
// past the decode's are refused as before. Its go (0x5048198b, C bit 2 clear: no codec start; X): +0x034 = B,
// +0x03c = 0xa00, +0x0cc = 0, +0x024 = A & 0x86800 (0x80000), +0x0e8 = B & 0x700000 (0x600000) and +0x0f4 = 0, with
// no interrupt enable written (the job's byte +183 is 1, 0x50481b47..51). S-PIPESTILL keeps that go as storage: it
// starts no run, computes nothing and raises no end (what the still program does to the pixels and what +0x024,
// +0x0e8 and +0x0f4 = 0 start are not read, I); only the decode's go (+0x0f4 = 5) runs. A go with other masks that no
// program below takes is refused.
// E146 and E147 (docs/hle-gaps/4.3.md 4.3.25; D, X): their copy 0x50482e38(n)'s first program is 5029 words, not
// 5026 (E146 0x50474dee, E147 0x50483671); src/lab/rec.mjs reads the counts from the body's copy (resizerCopy) and
// gives them with still_programs(). Their go (E146 0x504738f6) tests the job's byte +186 for 1 before +0x0e8 / +0x0f4
// and returns without either where it is not 1 and +187 is 1 (E146 0x50473b24..0x50473b4d), as the still's go does
// there (X). So their development's go is its write of +0x024, the last (STILL_DEV_SHORT), and S-PIPESTILL keeps it
// there (4.3.126; until then none was kept on those bodies); +0x0e8 is left to the encode's go (the measuring pass,
// below). A request without unit 11 has C and +0x03c without its bit 9 on E143 too (0x900, 0x800: a multiple
// exposure's, X), where +0x0e8 and +0x0f4 = 0 follow: the same go, and the two words are added to it.
// The second program (X, the request of unit 12, kind 19, in its phase 5: masks A 0x98080, B 0x1190101, C 0x507, the
// JPEG encode: C bits 1 and 2, the codec's side and stream) writes the pages +0x2000 (A bit 7, the second block at
// +0x80 and +0x378, the writer 0x504827f1), +0x2a00, +0x3200, +0x3800 (0x50482a82.., 0x50482aef..), +0x9c00 (the
// resizer side's third page), +0xa000 (0x504825a6), reads back +0x0cf0 and +0x0cfc (0x504824c2, 0x504824dc: the upper
// and the lower half kept) and in its go +0x1a4 (or 32); then the go starts the JPEG codec with the encode
// (0x5050a2ba, `+0x008` = 1 at 0x5050a2f2).
// S-STILLMEAS, the still's measuring pass (docs/hle-gaps/4.3.md 4.3.92; still mode only; X, E143, E146 and E147). The
// library issues the still's request with the destination's mode 2 first (its byte +51): the codec only measures how
// long the stream would be (4.3.62), and the issue corrects the quantisation scale from that and asks again with mode 1
// (0x5049475d..0x504947f6). The measuring go is 0x5048198b's with the codec for the job's byte +183 2 (D; X):
//   +0x1a4 |= 32, the codec's start in mode 2 (+0x1000 = 0x8028), +0x0c8 0x102, +0x12c 60, +0x034 0x1180001 (B &
//   0x3fc003f, 0x504819a0), +0x03c C, +0x0cc 5,
//   +0x024 0x80000, +0x224 1, +0x13c 0x500000, +0x140 4, +0x0e8 0x100000, +0x0f4 5
// E146's and E147's go (0x50473b44, 0x504823c7) writes +0x0e8 0x700000 there: B bits 21 and 22 are the development
// program's two resizers, whose own go left +0x0e8 unwritten (4.3.25), so one word starts the three (D; X).
// The set-up writes the masks A 0x98080, B 0x1190101 and C 0x507; for a repeat C 0x107, without bit 10 (X).
// It writes +0x224 where every go whose source is ready writes +0x220 (0x50481b55 against 0x50481b83), and +0x220 = 1
// comes from unit 12's interrupt handler instead (0x5048c1b0). A-STILLMEAS-2 (I): so the pipeline waits for unit 12's
// picture, and this run's time starts at that write. A repeat, whose go writes +0x220 itself, starts at once.
//   The ends: the codec's (IRQ 302) and the resizer's (+0x120 bit 20, IRQ 288) together, as the scaled encode's, and
//   for its reason: the codec's handler writes +0x108 = 4, and IRQ 288's handler clears both enables (0x5048bbd5..dd).
//   +0x13c bit 22 is enabled too: what raises it is not read, and the handler does nothing for it alone (D). Not raised.
//   A-STILLMEAS-1: THE LENGTH IS NOT A MEASURE. No unit computes the still's picture, so the codec reports the length of
//   the stream the lab has for this shot (still_stream, S-JPEGENC's), whatever tables the driver wrote; without one the
//   go is refused. Nothing is written to memory, the second picture (3074) of the request included.
// S-STILLENC, the passes that write (4.3.92; still mode only; X, E143, E146 and E147). The still's pass of mode 1 has the
// go above with +0x140 8 and the limits of the edit's encode (+32 and +32 + 64); a repeat after the measure. It writes
//   the stream at +0xae04: the lab's own (still_stream), and
//   the request's second destination, a picture of the image format 3074 for the request after it, from the second
//   resizer: +0xb564 its address >> 4 (0x5047f04e, where the first's goes to +0xb560, 0x5047f045), +0xb5b8 its width |
//   height << 16, and an output page of its own laid out as +0x880..'s, here +0x9c80 (+0x9cac the pitch, +0x9cb8 the
//   format). It lies in MM's pool still_pool (src/fw/board.mjs).
// A RAW file's request (4.3.121; X on E143) has the preview as its first destination, 3200 x 2400, smaller than the
// still: A 0x98380 (bits 8 and 9, the prefilter and the resizer's map) and B 0x1191101 (bit 12, the reduction unit), the go
// and the limits the same. The primary is then the preview the lab has for the .ORF (A-STILLENC-1).
// The requests after it (kind 3) are the scaled encode with that picture as source: PlayPic's, 1:1, masks A 0x80001, B
// 0x101103, C 0x107, the go's +0x034 0x100003, leaves the thumbnail's source (228 x 172) by the second resizer behind the
// reduction unit (+0xf00), its output page +0x8080; the thumbnail's is the scaled encode as it is. The codec's row
// buffer +0xb00c (E143 0xfacc8b80, 0x5054bdf4) is not on the bus, and in still mode needs not be: nothing is stored there.
//   A-STILLENC-1: THE PICTURES ARE THE LAB'S. The primary is the lab's stream, of the lab's size whatever size and tables
//   the go names, and a second output is its source reduced to the size asked by the nearest pixel: the still's source
//   that stream's picture, PlayPic's the picture in memory. How the second resizer filters is not modelled.
// The direct and the memory program (docs/hle-gaps/4.3.md 4.3.24; X: camapp 3's menu background, the black ROM picture
// 0x301 decoded 1:1 to a 3074 buffer at 0xb6d6cf00, then scaled from there into the through image's bank 0x98d4d800):
//   direct  masks A 0, B 0, C 7. The go 0x504814d2 calls 0x50481bd1 where B has none of bits 20, 21 and 23: for a
//           job mode below 2 with the record's +168 bit 16 clear it writes +0x168 = 1 (IRQ 289's enable of +0x12c bit 0;
//           the handler 0x5048bd68 ands +0x110 with +0x15c and +0x12c with +0x168, clears both enables and takes bits
//           0x6d as phase 12), starts the codec's decode, then +0x0c8 = 2, +0x03c = C, +0x0cc = 5, +0x0f4 = 5. The codec
//           writes the picture to +0xb00c << 4, rows +0xb010 << 4 bytes apart (the packing's branch for +0xb000 0 takes
//           the request's destination record: its address and its pitch in pixels times 2, 0x504773dc..ee); A-IMGPIPE-3
//           reads its output as 3074 pairs and its end as +0x12c bit 0. Other +0x168 values (the 4 / 8 of a mode of 2 or
//           more) and +0x17c (bit 16 set) are refused.
//   memory  masks A 0x80201 (the input unit +0x400, the map +0x2400, bit 19), B 0x100001, C 0. The go 0x5048198b
//           without the codec: +0x034 = B, +0x03c = 0, +0x0cc = 0, +0x024 = 0x80000, +0x220 = 1 (the job's byte +182 0,
//           0x50481b83), +0x13c = 0x100000, +0x140 = 0, +0x0e8 = 0x100000, +0x0f4 = 0. The input unit reads the 3074
//           source at +0xb550 << 4, its pitch in +0x46c bits 16..3 (units of 64 pixels, 0x504798f4..0x50479912), its
//           size +0xb548 and +0xb554 = pitch x height >> 4 (0x50479c20..31); the resizer's map and output are the
//           decode's, no prefilter (A bit 8 clear: a ratio of 1 or less). Its end is the decode's (A-IMGPIPE-4).
//           The centre +0x249c / +0x24a0 is the request's: (2 * c - 1) * 8 for the source record's centre c at its +24 /
//           +26 (0x50478420..34, 0x50478445..5d, 0x504784e3..e5, 0x504785b3..c8), which is (width - 1) * 8 for the whole
//           picture; a request for a part of it leaves +0xb548 and +0xb550 the whole picture's and moves the centre
//           (X: the index view's copy of 900 x 564 from row 2 of its 5568 x 2160 page, docs/hle-gaps/4.8.md 4.8.37).
//           The model takes a part whose positions all lie in the source. The part is the map's alone: no other word
//           names it (X: two steps of the enlarged view's pan differ in +0x249c / +0x24a4 alone, or +0x24a0 / +0x24a8,
//           and in the destination's address), so
//           the prefilter takes its neighbours from the source past the part's edge (docs/hle-gaps/4.8.md 4.8.40)
//           With A 0x80301 (bit 8, the prefilter; X: OK in playback's scale of the full-size picture, below) the
//           prefilter's words are written as the decode's and taken as the decode's (A-IMGPIPE-2).
//           With A 0x80001 (docs/hle-gaps/4.8.md 4.8.41; X: the view of a picture with an Orientation, decoded to 600 x
//           400 and then turned into the through image's bank) neither: the packing leaves the map off where the
//           source's part is the destination's size and there is no cross term (0x50478395..0x504783dc), so the picture
//           passes 1:1 from +0xb550's first pixel (A-IMGPIPE-6). +0xb548 is the source buffer's size (X: 608 x 416
//           around the 600 x 400), which may pass the destination's
//           A source of the image format 3079 (docs/hle-gaps/4.8.md 4.8.57; X, E143, E146 and E147: Play Movie's scale of
//           each decoded picture to the player's own buffer, 1280 x 720 to 900 x 506 with the prefilter): the packing's
//           case for the format's class 3 and its low five bits 7 (0x50479a5d..0x50479a75 -> 0x50479c83) writes
//           +0x470 = 0, +0x47c = 23, +0x480 = 2, +0x484 = 0x20001 (two planes) and +0xb554 the second address less the
//           first >> 4 (0x50479cb2..c4), and the pitch is in units of 128 pixels (+0x46c, the packing's division by the
//           record's byte +61, 0x504798fe..0x50479912; X: 11 for 1408). A-IMGPIPE-25 (I): the second plane has half the
//           rows at the same pitch, Cb Cr pairs as the output's (A-IMGPIPE-7), and each of its rows serves two of the
//           luma (as A-IMGPIPE-20). Bit 16 of +0x47c, which the format's bit 8 sets (0x50479cf3..0x50479d08), is
//           refused (none seen)
// The full-size decode and its scale (docs/hle-gaps/4.3.md 4.3.38; X, E143 under camapp 3: OK in single playback, before
// the playback wizard is drawn): the decode's go and words with masks A 0x80001, B 0x100001, C 0x107 (A bits 8 and 9
// clear: the set-up writes neither the prefilter's nor the map's page), the destination the source's size (+0xb5a0 =
// +0xb548, 1620 x 1080) at the source's centres, into bank 0x22's first element 0xcfbd5400 with a pitch of 1664 pixels,
// the codec's work in bank 0x5a (0xc620f400). A-IMGPIPE-6 (I): with the map off the resizer passes the codec's picture
// 1:1 (+0xb514 / +0xb518 hold the view's start again and are not used). The next go is the memory program with the
// prefilter, from 0xcfbd5400 to 900 x 600 in the live-view bank's second element 0x9a43e000, which IMG1 then shows.
// The reduction's remainder (docs/hle-gaps/4.8.md 4.8.40; X: the enlarged view's navigator, 1620 x 1080 by 4 and 4 to
// 232 x 154, whose chroma planes are 810 wide): the map's packing divides the source's size and twice its centre by
// code + 1 and drops the remainder (divu, 0x5047849f, 0x504784a9, 0x504784c9, 0x504784d0; D), so the map ends in the
// last whole luma block, and what is past it is not sampled. A-IMGPIPE-15 (I): where the reduced width is odd (405) the
// chroma planes have a sample for its last column too (203), whose block the source fills in part (808 and 809 of
// 808..811): the mean of the samples the source has there. A source smaller than one block is refused
// S-PIPETEX, the texture program (docs/hle-gaps/4.3.md 4.3.49; X, E147: the cached texture builder 0x504ac901's build
// 0x504ae099, a request of kind 3 with the stage 0xf002 issued through 0x50494b24, for Grainy Film's texture): masks
// A 0x80041 (the input unit +0x400, bit 6 the stages' block at +0x1000, which the set-up writes through 0x50482e53 at
// 0x50482e5c and on, bit 19), B 0x100001, C 0; the memory program's go (MEM_GO, +0x0f4 = 0); the input unit's words
// +0x470 = 0, +0x474 = 0x76543210, +0x47c = 0, +0x480 = 1, +0x484 = 0x10000 (not the memory program's 3074 code 4), a
// source of the resource 0x8001's 1536 x 1536 (+0xb548, the build's 0x504ae105..; the resource's size 2359296 bytes,
// a byte a pixel, I) at +0xb550 << 4, its pitch +0x46c bits 16..3 in units of 128 bytes, and a 3074 destination of the
// same size (+0xb5a0; A bits 8 and 9 clear, no prefilter and no map) at +0xb560 << 4. What the stages' unit makes of
// the source (the grain's texture) is not read: the model writes nothing to the destination and raises the memory
// program's end (+0x120 bit 20, the resizer's +0xb47c bit 0) A-IMGPIPE-1's time after the go, which the go enables
// (+0x13c = 0x100000) and whose wait otherwise gives up after 1 s of lab time (X). The page +0x1000..+0x1600 is
// storage only after the set-up wrote this program's mask A (+0x004, its first write, E147 0x50481b81; X).
// Two stills more ask for such a program before their own picture (X, E143 and E146; a random walk of the body met them):
//   Picture Mode ART's Vintage II (the picture mode 49; E143 0x504ad2ea and on): its texture is the resource's plane
//     copied beside itself, 1536 x 1536 at x 0, 1536 and 3072 and 576 x 1536 at 4608, by the memory program without the
//     map (A 0x80001) with the texture program's input unit words and the image format 3076 on both sides: computed, a
//     byte a pixel (A-IMGPIPE-22). Then the texture program of the whole, 5184 x 3904, with the prefilter's bit too
//     (A 0x80141, the stage 0xf003, 0x504ad3c7), accepted as Grainy Film's
//   Picture Mode i-Enhance (7; E143 0x505427b9 -> 0x50548012): SMALL_A below
// The colour program (docs/hle-gaps/4.8.md 4.8.42; X, E143: the preview and the save of playback's Black & White, Sepia
// and Saturation, a request of kind 3 with the stage 0xf001, its key 5, 5 and 0): the texture program's masks and the memory
// program's go and input unit (a 3074 source), 1:1 into a 3074 destination. The packer for a kind-3 request of an image
// source (0x504ef9f5 -> 0x504f6479 -> 0x504f5deb) runs one builder a stage into the block O (the page's +0x80 on). The
// builders with nothing to do for this stage and key call the same small functions that switch a stage off for the kinds
// 4 and 10 (0x504f6509, 0x504f655d), so all of O but two stages' words is those functions' constants (D; X, every word):
//   O+0 0x01113104   bits 2..0 the source's class (4 a 3074 picture, 0x504f6489), bits 13..12 the tables' stage
//                    (0x504f249f), 16 the luminance LUT (0x504f5328), 20 the gamma tables (0x504f327f), 24 the HSL records
//                    (0x504f4c63) off; bit 8 is ?
//   O+4 0x1000       the tone step off (0x504f55fd); O+128 4 (0x504f1237); O+132..+152 0 and O+156 0x404040 the six-axis
//                    colour (0x504f26bd); O+160 0x01000100 (0x504f435c); O+188 0x08000800 and O+192 0 (0x504f3296); O+1124
//                    0; O+1188 0x7f0000 (0x504f093c); O+108..+124 a second matrix, the identity in 1/8192 (0x504f121e)
//   O+72..+84        the chroma control (0x504f5bed): 1 and three times a pair of 10-bit values, or 0 (0x504f5b64, which
//                    writes O+72 alone: a Saturation after a Sepia still has the sepia pair there, X, taken as unused). The
//                    pairs are the rows of the monochrome tones (0x606a7402, by the request's +924): 0x200, 0x200 neutral,
//                    then 0x1d4, 0x234 sepia, blue, purple, green; so the low half is Cb and the high Cr (I, by the hues)
//   O+88..+104       a 3 x 3 matrix, nine signed halfwords in 1/128 (0x504f115e): the identity (0x606cbee0), or for a
//                    saturation level of -5..5 (the request's +922) the row 0x606cbfcc points at, each row made to add up
//                    to 128 (0x504f0d7d). At -5 the rows are 83, 38, 7 / 19, 102, 7 / 19, 38, 71: a mix toward 0.30 R +
//                    0.59 G + 0.11 B, so the matrix is on R, G, B and the unit converts on both sides of it (I). With
//                    BT.601's weights a level is a chroma gain of 1 + level / 10 and moves the luma by less than 2
//   A-IMGPIPE-18 (I): a stage its off function wrote passes the picture unchanged, and the chroma control replaces every
//   chroma sample by its two values / 4. The three pairs are the same in every row; other pairs are refused
//   A-IMGPIPE-19 (I): the matrix is applied to R, G, B of the full-range BT.601 the JPEG has, without a clip in between,
//   and the result is rounded once. As its rows add up to 128 a grey stays, and Cb, Cr map to Cb, Cr alone
// Any other word of the page, a scale, and a matrix together with the chroma control (none seen) are refused.
// The encode program (docs/hle-gaps/4.3.md 4.3.62; X, E143, E146 and E147: the save of a playback Resize; the addresses
// are E143's, the other two's codec start, interrupt handler and rate step the same but for the request's offsets, D).
// Masks A 0, B 0, C 0x107; the go 0x50481bd1. The codec alone reads the 3074 picture at +0xb00c << 4 (the request's
// source; rows +0xb010 << 4 bytes apart, 0x504773b7..0x504773ee) and writes a 4:2:2 JPEG at +0xae04 (0x50477429). The
// codec's start 0x5050a2ba gives it (D):
//   +0x008 = 1 the encode; +0x1000 = 0x8008, or 0x8028 for a request of mode 2 (its byte +51, 0x5050a359..0x5050a366);
//   +0x100c = 0x8200; +0x1028 / +0x102c the request's byte limit (+32) + 64, 24 in mode 2; +0x1014 and +0x1078 a flag
//   of the request's (its +42 bit 2: 0xe0 and 4 for the picture's stream, 0x60 and 0 for the thumbnail's, X; what it
//   asks is ?, and the model gives both the same stream); +0x1058 / +0x105c the MCUs less 1, +0x1060 and +0x1064 the
//   width and the height, +0x1068 = 2 the components less 1, +0x1070 = 0x10 Y's sampling less 1 (0x11 for 4:2:0),
//   +0x1074 = 0 the chroma's (the handler's case 2 reads the same words of a parsed header, 0x5048c2d0); +0x10a0 =
//   0x100, +0x10a4 = 1 each component's quantization table and +0x10b8 = 0x1100, +0x10bc = 0x11 its Huffman tables (I,
//   by their values 0, 1, 1 and 00, 11, 11); +0x1c00.. and +0x1c80.. the two quantization tables, zigzag, two entries a
//   word, the first in the low byte: T.81 Annex K's (0x606d4be8, 0x606d4c28) times the request's scale (+40) / 256,
//   rounded, at most 255 (0x5050a44f..9c); +0x1200.. the four tables' code lengths and +0x1300.., +0x1400.. (Y's AC),
//   +0x1800.. their values: Annex K's (0x5050a606).
// Its end is the codec's own interrupt, IRQ 302 (attached at level 4 with 0x5048c1f5, 0x5048c95d..0x5048c9c7): the
// handler takes +0x1008 (1 the end, 2 a parsed header, 21..27 errors: the table 0x606617a8), clears it, acknowledges
// with +0x000 = 1, takes the stream's length from +0x1024 << 16 | +0x1020 and gives it to the request's callback as
// phase 8. In mode 2 it then writes +0x108 = 4, which sets +0x12c's bit 2 (the error path writes 5 there and waits
// until +0x12c bits 0 and 2 read 1, 0x504818c3..d7), and that raises IRQ 289 (the go enables bit 2 alone, 0x50481bec).
// Else the block's own end is +0x12c bit 3 (0x50481bf6), and +0x1a4 bit 5 enables bit 5, IRQ 290's (0x5048be7b), an
// output past the limit or a buffer's end (I), which the model raises for a still's computed picture alone (S-IMGDEV,
// A-IMGDEV-5): elsewhere a stream longer than the limit is refused. The library's issue (0x5049475d..0x504947f6) runs mode 2 first, a measure: from the length and the limit it
// takes the next scale (0x5048ca0f: 0.95 x the limit / the length to a power, times the scale) and runs mode 1 with it,
// again with a further scale until the length is within the limit and not below 0.7 of it, the scale is below 3, or it
// ran 3 times (0x5048c9d1; 20 at most, else 0x9e60). The model computes neither: it reports the length its own encoder
// gives.
//   A-IMGPIPE-11 (I): the codec writes a whole JPEG, SOI to EOI, in the header maker's order, with no restart markers
//   A-IMGPIPE-12 (I): mode 2 writes no byte and reports the length mode 1 would write with the same tables; the codec's
//   end comes RUN_NS after the go and the block's bit 3 RUN_NS after that
//   A-IMGPIPE-13 (I): a table entry the driver writes as 0 (a scale below 128 / the entry) is coded as 1
// The scaled encode (docs/hle-gaps/4.8.md 4.8.42; X, E143: the save of an edited 1616 x 1080 picture, whose file holds a
// second picture of 1600 x 1064 beside the thumbnail): the memory program and the encode in one go. Masks the memory
// program's A and B with C 0x107 (the decode's too: the encode is told by +0xb000 = 1 and the 3074 input unit), the go
// 0x5048198b with the codec (+0x1a4 |= 32, the codec's encode start, +0x0c8 0x102, +0x12c 60, +0x03c 0x107, +0x0cc 5,
// +0x140 8, or 4 in mode 2, 0x504819b3..0x50481a0c, +0x0f4 5). The resizer's destination +0xb560 is the codec's source
// +0xb00c, in the edit's pool 0x08000000; +0xb018 is one MCU row's size.
//   The model encodes the scaled picture and leaves the buffer as it was (its rows are taken as they come, I). The two
//   ends come together RUN_NS after the go (I, from the driver: IRQ 302's handler gives the length, phase 8, and phase
//   12, the resizer's end on IRQ 288, ends the wait that reads it; in mode 2 the first handler's +0x108 = 4 raises IRQ
//   288 too, whose handler clears the resizer's enable, so that end must be there by then)
// JPEG Edit's Shadow Adj (docs/hle-gaps/4.8.md 4.8.45, 4.8.55). 0x5048f96d, called by the play module alone
// (0x518b3660), is a local tone correction of five requests (D; the words X, a probe of a 1616 x 1080 picture on E143,
// E146 and E147, 2026-12-24):
//   1  kind 3, stage 0xf019: the picture's means over blocks of 8, 16 or 32 pixels (a longer side up to 480, up to 1920,
//      above: 0x5048faa5..b3) as the image format 4101, four bytes a cell (masks A 0x80201, B 0x101001, C 0; +0x8b8
//      0x1000004; +0x8ac bits 16..3 the pitch in 128 bytes). The input unit reads the 3074 picture, the resizer passes a
//      rectangle of whole blocks 1:1 (+0xb5a0 its size, +0xb518 its start: 1072 of 1080 rows, from row 4, so the cut is
//      CENTRED: the request sets the source's used size and leaves its centre), and the reduction unit, here BEHIND the
//      resizer (+0xce8's input 15, the chain's tail after the resizer, D 0x50474e34; +0xcd8 0xe010000; the output's
//      input +0xcf0 26), makes the cells, +0xb5b8 of them, by the codes +0xf00 (each size / cells - 1, 0x50475a93..)
//   2  kind 3, stage 0xf001: those scaled to 40 x 30, in 4101 again (A 0x80301, B 0x100001; the input unit's code 2,
//      +0x470 0 and +0xb554 0, +0x46c's pitch in 32 cells; the prefilter and the map as the memory program's, the centre
//      of an odd size the even one's, A-IMGPIPE-21)
//   3  the first again with blocks of 4, 8, 16 or 32 (a longer side below 1024, 2048, 9601, above: 0x5048fc6d..87)
//   4  kind 5: from the two, two maps, by a unit of its own at 0x9c500000 (src/dev/imgsat.mjs, S-IMGSAT)
//   5  kind 3, stage 0xf001: the picture into the destination with the two maps (0x5048ff43..0x5048ffe8)
// Request 5 is S-SATMAP: THE TONE CORRECTION IS NOT APPLIED, the destination gets the source's pixels unchanged. Its
// masks are the colour program's with C 0x80000 (+0x03c the same), and the stages' page has the maps' stage on (O+0
// 0x1111104, whose bits 13..12 are 1 for mode 1's two maps, 0x50509978) and every other one off, with (D, 0x504f1c93
// and 0x5047f7e0..0x5047fb8b; X): +0x1258 map 1's step over the picture, ((w - 1) << 13) / (W - 1), x | y << 16;
// +0x1348 log2 of request 3's block; +0x134c, +0x1354, +0x1358 map 1's size, address >> 4 and pitch in 64 cells and
// +0x1350, +0x135c, +0x1360 map 2's; +0xb508, +0xb50c map 1's start, ((w - 1) << 12) less half of (W - 1) steps;
// +0xb71c, +0xb720 map 2's in 1/32 of a cell, ((w - 1) << 4) less half of (W - 1) << (5 - log2), so that its cells lie
// on request 3's blocks' centres; +0x136c, +0x1370 the unit's curve; +0x137c bits 7..0 the strength, +0x1380 and
// +0x1384 the local contrast; +0x13c0 the unit's result word; and three tables of the firmware's, 4096 words at
// +0x60000, 256 at +0x68000 and 32 at +0x68800. How the stage makes a pixel of these is not known, and S-IMGSAT has
// written no map; the model checks that the geometry is the one read and that the maps are the unit's last run's, so
// that nothing but Shadow Adj's own last request is let through, and copies.
// The means are A-IMGPIPE-23 (I): a cell is the mean, rounded to nearest, of its block's luma and of the chroma samples
// that lie in the block, each plane as the reduction unit's other runs take it (A-IMGPIPE-8). The order of a cell's
// bytes is A-IMGPIPE-24 (?): Y, Cb, Cr, 0; no code of the CPU's that reads a 4101 picture was found, so nothing in the
// firmware says it, and in the lab only request 2 and S-IMGSAT, which computes nothing, take such a picture.
// A development outside still mode (docs/hle-gaps/4.3.md 4.3.85; X, E143, E146 and E147: the first job of High Res Shot's
// merge, ISEQ_PROC's request of kind 0): masks A 0x803d1, B 0x1101001, C 0, the pages of the still's set-up besides the
// memory program's, its go, and as source (+0xb550, +0xb548) the captured Bayer frame, 5208 x 3912 at 0x08000000. The
// set-up's words are storage, as in still mode, so that the go can be refused with what was asked (development()): what
// its units compute (I: from Bayer to a luma picture) is not modelled. S-HANDLUMA (docs/hle-gaps/4.3.md 4.3.104): a go that
// the lab has let through (luma_go, src/lab/take.mjs) and whose words are those of that job (lumaJob()) runs and writes no
// pixel here: the lab writes the picture (src/lab/hireshand.mjs lumaOf)
// The raw programs (the library's request kinds 1, 11 and 2; docs/hle-gaps/4.3.md 4.3.89, 4.3.108) are imgraw.mjs's: a
// Bayer frame of the image format 1031 brought to a common black and white balance, the sum of two with their gains,
// and an exposure less its dark frame.
// A width other than 4, an unaligned access, an address outside the map, a read of a word the driver does not read,
// a write of a block word the decode does not write, a debugger write and a start while a run is in progress are
// UNKNOWN (a bus error, printed for a CPU access). Built by the machine on a board that gives imgpipe
// (src/machine.mjs); passive until the firmware writes it.
import { asked } from './imgreq.mjs';
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { JpegStream, encodeJpeg, seg } from '../lab/jpeg.mjs';
import { coefficients, jpegOf } from '../lab/jpegfull.mjs';
import { hex8 } from '../util/hex.mjs';
import { secondMap, secondBlocks } from './imgdev.mjs';
import { rawProgram, RAW_INPUT, RAW_CODE, SUM_A, SUM_PAGE, SUM_MODE, PAIR_B as RAW_PAIR_B, OUT2_PAGE } from './imgraw.mjs';

// the block's map: the library's operand range (D); the register file's array covers the decode's +0x000..+0x25000,
// the still's words past it (the resizers' programs at +0x30000 and +0x40000) are kept in a map
const PIPE_SIZE = 0x70000, REGS_SIZE = 0x25000, CODEC_SIZE = 0x2000;
// the block's words the model gives a behaviour
const COMMIT = 0x2f8, GO = [[0x0c8, 0x102], [0x0cc, 5], [0x0e8, 0x100000], [0x0f4, 5]];
export const STATUS = [0x10c, 0x110, 0x11c, 0x120, 0x12c];
const LIMIT_PAIRS = [[0x120, 0x150], [0x12c, 0x154]];
const IRQ_PAIRS = [[0x110, 0x134], [0x120, 0x13c], [0x12c, 0x140], ...LIMIT_PAIRS];
const END_STATUS = 0x120, END_BIT = 0x100000, RSZ_ENABLE = 0xb478, RSZ_STATUS = 0xb47c, RSZ_END = 1;
// S-IMGPIPE's direct program (the codec alone, docs/hle-gaps/4.3.md 4.3.24): the go 0x50481bd1's words, the unit
// masks, IRQ 289's enables (its handler 0x5048bd68 ands +0x110 with +0x15c and +0x12c with +0x168) and the end, +0x12c
// bit 0 (the one bit the set-up enables, +0x168 = 1 at 0x50481c23; the handler takes bits 0x6d as phase 12)
const DIRECT_GO = [[0x0c8, 2], [0x03c, 7], [0x0cc, 5]], DIRECT_MASKS = [[0x004, 0], [0x014, 0], [0x01c, 7]];
const IRQ2_PAIRS = [[0x110, 0x15c], [0x12c, 0x168]], DIRECT_ENABLE = 0x168, DIRECT_STATUS = 0x12c, DIRECT_END = 1;
// the limited stream (above): no limit, the enables its go and its go on write, the codec's stop (+0x12c bit 2) and the
// go's last word written to go on
const NO_LIMIT = 0xffffffff, LIMIT_ENABLES = [[0x150, END_BIT], [0x154, 4]], STREAM_STATUS = 0x12c, STREAM_STOP = 4, GO_ON = 4;
// the codec's output words of the direct program (0x504772af..0x504773ee, the packing; X: 0, 50, 104, 0, 60000, 0x100
// for the menu's background): +0xb000 0 (the branch that takes the request's destination record, 0x504773dc), +0xb008
// the MCUs a row again, +0xb010 the destination's pitch in bytes >> 4 (its halfword +10 times 2, 0x504773e7..ee),
// +0xb014 0, +0xb018 the output's size, ((MCUs a row + 1) >> 1) * MCU rows << 5 (0x50477376..9c; I: bytes / 16), and
// +0xb020 bits 9..8 = 1 (0x50477326..3a)
export const D = { out_mode: 0xb000, out_cols: 0xb008, out_pitch: 0xb010, out_b014: 0xb014, out_size: 0xb018, out_b020: 0xb020 };
// the decode's unit masks, in the words the set-up writes them to
const MASKS = [[0x004, 0x80301], [0x014, 0x100001], [0x01c, 0x107]];
// the decode without the prefilter (A bit 8 clear, as the memory program's 0x80201; docs/hle-gaps/4.1.md 4.1.44; X:
// E146's EVF view, 1620 x 1080 to 1600 x 1066, whose set-up writes these masks): the map and the resizer as the
// decode's, the samples reaching the map unfiltered (A-IMGPIPE-2, as the memory program without bit 8)
const NOPF_MASKS = [[0x004, 0x80201], [0x014, 0x100001], [0x01c, 0x107]];
// the full-size decode's (docs/hle-gaps/4.3.md 4.3.38): A without bits 8 and 9 (no prefilter, no map), the resizer
// passing the codec's picture 1:1
const FULL_MASKS = [[0x004, 0x80001], [0x014, 0x100001], [0x01c, 0x107]];
// the decode with the reduction unit (B bit 12, docs/hle-gaps/4.1.md 4.1.45; X: INFO's detail view): its words, the
// codes' word +0xf00 (x | y << 8, each 0, 1, 3 or 7: the rows' first halfwords), the unit's input field +0xce8 bits
// 5..0 (the codec's output's 1, X: the job's chain tail before the unit), +0xd00 bit 0, +0xd04 0, the next unit's
// input +0xcd8 bits 15..8 (26, the tail the unit leaves; 1 without the unit, X) and the resizer's +0xb4dc bit 12
const PRE_MASKS = [[0x004, 0x80301], [0x014, 0x101001], [0x01c, 0x107]];
export const PRE = { codes: 0xf00, input: 0xce8, on: 0xd00, flag: 0xd04, next: 0xcd8, rsz: 0xb4dc };
export const PRE_CODES = [0, 1, 3, 7], PRE_IN = 1, PRE_OUT = 26, PRE_RSZ = 0x1000;
// the block's own words the decode's set-up, go, handler and end write (X; the others are UNKNOWN: a start word the
// lab does not know, such as the handler's +0x1b4, must not pass for storage)
const OWN = new Set([0x000, 0x004, 0x010, 0x014, 0x018, 0x01c, 0x020, 0x024, 0x030, 0x034, 0x038, 0x03c, 0x0c8,
  0x0cc, 0x0e8, 0x0f4, ...STATUS, 0x130, 0x134, 0x13c, 0x140, 0x150, 0x154, 0x228, 0x248, 0x24c, 0x250, 0x254, 0x260,
  0x264, 0x268, 0x26c, 0x2b4, 0x2d8, 0x2dc, 0x2e0, 0x2e4, 0x2e8, 0x2f0, 0x2f4, 0x2f8,
  // the direct program's: IRQ 289's enables (the set-up's +0x168, the handler's clears of both)
  0x15c, DIRECT_ENABLE,
  // the memory program's go: +0x220 = 1 (0x50481b83)
  0x220]);
// the units' pages the decode's set-up and end write (storage)
const RANGES = [[0x400, 0x500], [0x800, 0x900], [0xc00, 0xf04], [0x2400, 0x2600], [0x2e00, 0x2f00],
  [0x3a00, 0x3b00], [0xae00, 0xaf00], [0xb000, 0xb100], [0xb400, 0xb800], [0x20000, 0x25000]];
// S-PIPESTILL: the still's set-up pages (X, above), storage in still mode only
export const STILL_RANGES = [[0x1000, 0x1600], [0x2000, 0x2400], [0x2a00, 0x2b00], [0x3200, 0x3300], [0x3400, 0x3600],
  [0x3800, 0x3900], [0x3a00, 0x3c00], [0x8000, 0x8100], [0x9800, 0x9900], [0x9c00, 0x9d00], [0xa000, 0xa100],
  [0xb800, 0xbd00], [0xc800, 0x10800], [0x14800, 0x14d00], [0x30000, 0x30000 + 4 * 5026], [0x40000, 0x40000 + 4 * 32]];
// the resizers' programs' place: 0x9c220000 + n << 16 for the copy's n 1 and 2 (the last two of STILL_RANGES, E143's
// counts; still_programs() sets a body's)
export const RESIZER_PROGRAM = { 1: 0x30000, 2: 0x40000 };
// S-PIPESTILL: the block's own words only the encode program's go writes (+0x1a4, read, or'd with 32 and written back
// at 0x504819da..e4 before the codec's start)
// and +0x224 = 1, its go's in place of +0x220 where unit 12 runs first (0x50481b57)
const STILL_OWN = new Set([0x1a4, 0x224]);
// S-PIPESTILL: the still's development program's masks (X, E143: every picture mode whose run ends)
const STILL_DEV_MASKS = [[0x004, 0x80051], [0x014, 0x640002], [0x01c, 0xb00]];
// a request's without unit 11, which on E146 and E147 ends with +0x024 (above; X): C, and the go's words before it
const STILL_DEV_SHORT = [...STILL_DEV_MASKS.slice(0, 2), [0x01c, 0x900], [0x034, 0x640002], [0x03c, 0x800], [0x0cc, 0]], STILL_DEV_GO = [0x024, 0x80000];
// S-STILLMEAS: the still's encode program's masks (X) and its two goes' words: the first pass's, which waits for unit
// 12, and a repeat's. The enables +0x140 are the encode's own (4 a measure, 8 a stream). The masks A and B: at the still's
// size, and with the first output smaller than the still, a RAW file's preview (above)
const STILL_ENC_MASKS = [[0x98080, 0x1190101], [0x98380, 0x1191101]], STILL_ENC_C = { first: 0x507, again: 0x107 }, STILL_ENC_START = 0x220;
// S-STILLENC: the second resizer's output, words laid out as the first's (+0x8ac, +0x8b8, +0xb560, +0xb5a0)
const OUT2 = { pitch: 0x9cac, format: 0x9cb8, dst: 0xb564, size: 0xb5b8 };
// and in the scaled encode of a request with a second picture (still mode; X): its mask B, the go's +0x034 (B & 0x3fc003f)
// and the output's page there
const PAIR_B = 0x101103, PAIR_GO = 0x100003, OUT2_PAIR = { ...OUT2, pitch: 0x80ac, format: 0x80b8 };
const secondOf = (s) => (s ? { second: { dst: s.dst, width: s.w, height: s.h, pitch: s.pitch } } : {});
const STILL_ENC_GO = [[0x0c8, 0x102], [0x034, 0x1180001], [0x0cc, 5], [0x024, 0x80000]];
const STILL_ENC_FIRST = [[0x224, 1], [0x13c, 0x500000], [0x01c, STILL_ENC_C.first], [0x03c, STILL_ENC_C.first]];
const STILL_ENC_AGAIN = [[STILL_ENC_START, 1], [0x13c, 0x100000], [0x01c, STILL_ENC_C.again], [0x03c, STILL_ENC_C.again]];
// S-PIPESTILL: the words the still's set-up reads back, storage (X; read-modify-writes, below)
const STILL_READS = new Set([0xcf0, 0xcfc, 0x1a4, 0x038]);
// the words the driver reads on this path
const READS = new Set([0x110, 0x120, 0x12c, 0x134, 0x13c, 0x140, 0x150, 0x154, 0x15c, DIRECT_ENABLE, 0x228, 0x2b4, COMMIT, RSZ_ENABLE, RSZ_STATUS]);
// the program's words (above)
export const P = { stream_mode: 0xae00, stream: 0xae04, limit0: 0xae0c, limit1: 0xae10, mode: 0xb004, codec: 0xb088,
  mcu_cols: 0xb08c, mcu_rows: 0xb080, work: 0xb00c, src: 0xb550, src_size: 0xb548, cx: 0x249c, cy: 0x24a0, ccx: 0x24a4,
  ccy: 0x24a8, ax: 0x24ac, ay: 0x24b0, axy: 0x24b4, ayx: 0x24b8, cax: 0x24bc, cay: 0x24c0, x0: 0xb514, y0: 0xb518,
  dcx: 0xb598, dcy: 0xb59c, dst_size: 0xb5a0, dst_last: 0xb5ac, dst: 0xb560, dst_x: 0xb588, format: 0x8b8, pitch: 0x8ac,
  pf: 0x2e60, pfx: 0x2e64, pfx2: 0x2e68, pfy: 0x2e6c, pfy2: 0x2e70, pf_b: 0x2e7c, pfx_b: 0x2e80, pfx2_b: 0x2e84, pfy_b: 0x2e88, pfy2_b: 0x2e8c };
// the codec's words: the reset, the mode select, the init's, and the decode's
export const J = { reset: 0x000c, encode: 0x0008, on: 0x0004, init: 0x1004, mode: 0x1000, mode2: 0x100c, lim0: 0x1028, lim1: 0x102c };
const J_OFFS = new Set(Object.values(J));
// the encode program (above): its unit masks, its go's words, the codec's words with one value, the flag's two words,
// the tables' ranges, the interrupt's words and the block's: +0x108 sets +0x12c's bits, +0x1a4 enables bit 5 of it
const ENC_MASKS = [[0x004, 0], [0x014, 0], [0x01c, 0x107]], ENC_GO = [[0x0c8, 2], [0x03c, 0x107], [0x0cc, 5]];
const J_ENCODE = 0x8008, J_MEASURE = 0x20;
export const JE = { ack: 0x0000, status: 0x1008, len: 0x1020, len_hi: 0x1024, flag: 0x1014, mcus: 0x1058, mcus_hi: 0x105c, width: 0x1060, height: 0x1064, flag2: 0x1078 };
export const JE_FIXED = [[J.mode2, 0x8200], [0x1068, 2], [0x1070, 0x10], [0x1074, 0], [0x10a0, 0x100], [0x10a4, 1], [0x10b8, 0x1100], [0x10bc, 0x11]];
export const JE_FLAGS = [[0xe0, 4], [0x60, 0]];
const JE_WORDS = [...JE_FIXED.map(([o]) => o), JE.flag, JE.flag2, J.lim0, J.lim1, JE.mcus, JE.mcus_hi, JE.width, JE.height];
// the Huffman tables as the driver writes them: [class << 4 | id, the code lengths' place, the values', their number]
export const JE_HUFF = [[0x00, 0x1200, 0x1300, 12], [0x10, 0x1280, 0x1400, 162], [0x01, 0x1240, 0x1340, 12], [0x11, 0x12c0, 0x1800, 162]];
export const JE_QUANT = [0x1c00, 0x1c80];
const words = (at, n) => Array.from({ length: n }, (_, i) => at + 4 * i);
export const JE_NEED = [...JE_WORDS, ...JE_QUANT.flatMap((o) => words(o, 32)), ...JE_HUFF.flatMap(([, b, v, n]) => [...words(b, 16), ...words(v, n)])];
const JE_OFFS = new Set([...JE_NEED, JE.ack, JE.status]), JE_READS = new Set([J.mode, JE.status, JE.len, JE.len_hi]);
const ENC_SET = 0x108, ENC_FULL = 0x1a4, ENC_FULL_BIT = 32, ENC_DONE = 1, ENC_MEASURED = 4, ENC_END = 8, ENC_B088 = 3, ENC_LIMIT = 24, ENC_CAP = 8, OVER_SET = 0x44;
// the scaled encode's go (above): the memory program's with the codec's words
const SCALE_GO = [[0x0c8, 0x102], [0x034, 0x100001], [0x03c, 0x107], [0x0cc, 5], [0x024, 0x80000], [0x220, 1], [0x13c, END_BIT], [0x0e8, 0x100000]];
const SCALE_ENABLE = 0x140;
// the map's and the prefilter's words, which the full-size decode's set-up does not write (A bits 8 and 9 clear, X)
const MAP_PF = new Set([P.cx, P.cy, P.ccx, P.ccy, P.ax, P.ay, P.axy, P.ayx, P.cax, P.cay, P.pf, P.pfx, P.pfx2, P.pfy, P.pfy2, P.pf_b, P.pfx_b, P.pfx2_b, P.pfy_b, P.pfy2_b]);
// the direct program's words, each written since the last run: the stream's and the codec's of the decode, and D
const DIRECT_NEED = [P.stream_mode, P.stream, P.limit0, P.limit1, P.mode, P.codec, P.mcu_cols, P.mcu_rows, P.work, DIRECT_ENABLE, ...Object.values(D)];
const OUT_B020 = 0x100;
// S-IMGPIPE's memory program (docs/hle-gaps/4.3.md 4.3.24): the unit masks (A bits 0, 9 and 19: the input unit, the
// resizer's map; B the output and the resizer; C 0, no codec), the go's words (0x5048198b: +0x034 = B, +0x03c = C,
// +0x0cc = 0, +0x024 = A & 0x86800, +0x220 = 1 for the job's byte +182 0, 0x50481b83, +0x13c the resizer's end, +0x0e8
// = B & 0x700000, then +0x0f4 = 0), the input unit's words (its block's writer 0x504799f9 for a source of class 3 with
// no second address: 0x50479c0f with the code 4, 0x50479c59; X: 0x10000, 0x76543210, 4, 1, 0x10000), its pitch
// +0x46c (bits 16..3 the source record's halfword +10 over its byte +61, 64: 0x504798f4..0x50479912) and +0xb554, the
// source's pitch times its height >> 4 (0x50479c20..31)
// Its mask B: 0x100001, or 0x101001 with the reduction unit between the input unit and the map, as in the decode's
// PRE_MASKS (X, docs/hle-gaps/4.3.md 4.3.62: the thumbnail's scale in an edit's save, 1280 x 960 by 4 and 4 to
// 182 x 138)
const MEM_B = [0x100001, 0x101001];
// its mask A: without the prefilter (a ratio of 1 or less), or with it (A bit 8; X: the full-size picture scaled to
// the view after OK in playback, docs/hle-gaps/4.3.md 4.3.38)
const MEM_A = [0x80201, 0x80301], MEM_PF = 0x100;
// or with neither the prefilter nor the map (A bits 8 and 9 clear): the source 1:1 (docs/hle-gaps/4.8.md 4.8.41)
const MEM_A_FULL = 0x80001;
const MEM_PF_NEED = [P.pf, P.pfx, P.pfx2, P.pfy, P.pfy2, P.pf_b, P.pfx_b, P.pfx2_b, P.pfy_b, P.pfy2_b];
const MEM_GO = [[0x034, 0x100001], [0x03c, 0], [0x0cc, 0], [0x024, 0x80000], [0x220, 1], [0x13c, END_BIT], [0x0e8, 0x100000]];
const MEM_INPUT = [[0x470, 0x10000], [0x474, 0x76543210], [0x47c, 4], [0x480, 1], [0x484, 0x10000]];
// (the image format 3079 as a source: the input code 23 of two planes, 0x50479c83..0x50479cde; A-IMGPIPE-25)
const PLANAR_INPUT = [[0x470, 0], [0x474, 0x76543210], [0x47c, 23], [0x480, 2], [0x484, 0x20001]];
const MEM_PITCH = 0x46c, MEM_HALF = 0xb554;
// the development programs (docs/hle-gaps/4.3.md 4.3.85): the mask A's bit for the page +0x3400 (0x50481d6a ->
// 0x504825de), which only the programs of a Bayer source have (the still's 0x80051, High Res Shot's 0x803d1; X)
const DEVELOP_BIT = 0x10;
// S-HANDLUMA: High Res Shot's first job, its masks, its go (the memory program's but for +0x034) and its two pictures
const LUMA_MASKS = [[0x004, 0x803d1], [0x014, 0x1101001], [0x01c, 0]], LUMA_GO = MEM_GO.map(([o, v]) => [o, o === 0x034 ? 0x1100001 : v]);
const LUMA_JOB = { from: [5208, 3912, 5360 / 10 * 16], to: [1296, 972, 1408], format: 0x1000001 };
// S-PIPETEX: the texture program's mask A (the input unit, the stages' block, bit 19), its input unit's words, the
// stages' block's page (STILL_RANGES' first) and the words it needs written since the last run (X, E147's build)
// or with the prefilter too (X, E143: Vintage II's texture, the stage 0xf003, 0x504ad3c7)
const TEX_A = 0x80041, TEX_A_PF = TEX_A | MEM_PF, TEX_PAGE = [0x1000, 0x1600], TEX_PITCH_BYTES = 128;
const TEX_INPUT = [[0x470, 0], [0x474, 0x76543210], [0x47c, 0], [0x480, 1], [0x484, 0x10000]];
// A still with Picture Mode i-Enhance (E143 0x505427b9: the record's byte +38037, the picture mode, is 7) develops the raw
// frame's thumbnail before the picture itself, 86 x 62 to 80 x 60 pairs of the image format 3074, for its scene reading
// (0x50548012, whose analysis is 0x5048e47c), X: this mask A, B 0x100001, C 0, the input unit's words below, the stages'
// pages and the memory program's go. What its units compute is not modelled: accepted as the texture program is
const SMALL_A = 0x803c1, SMALL_INPUT = [[0x470, 0], [0x474, 0x76543210], [0x47c, 0x1000d00], [0x480, 4], [0x484, 0x40001]];
const TEX_NEED = [P.src, P.src_size, P.dst_size, P.dst_last, P.dst, P.format, P.pitch, MEM_PITCH, RSZ_ENABLE, ...TEX_INPUT.map(([o]) => o)];
// the colour program (above): the stages' page as the off functions leave it, every word the set-up writes there (O at
// +0x80: O+0..+192, O+452..+464, O+1124 and O+1188), 0 but for STAGE_OFF's; the chroma control's and the matrix's words;
// and the chain's words that put the stages' unit between the input and the resizer (X, I)
const O_AT = TEX_PAGE[0] + 0x80, CHROMA = words(O_AT + 72, 4), MATRIX = words(O_AT + 88, 5);
const STAGE_WORDS = [TEX_PAGE[0] + 0x14, TEX_PAGE[0] + 0x18, ...words(O_AT, 49), ...words(O_AT + 452, 4), O_AT + 1124, O_AT + 1188];
const STAGE_OFF = new Map([[0, 0x01113104], [4, 0x1000], [108, 0x2000], [116, 0x2000], [124, 0x2000], [128, 4], [156, 0x404040],
  [160, 0x01000100], [188, 0x08000800], [1188, 0x7f0000]].map(([o, v]) => [O_AT + o, v]));
const COLOUR_CHAIN = [[0xcd4, 0x1000000], [0xcf0, 0xb]];
const COLOUR_NEED = [P.src, P.src_size, P.dcx, P.dcy, P.dst_size, P.dst_last, P.dst, P.dst_x, P.format, P.pitch, MEM_PITCH, MEM_HALF, RSZ_ENABLE,
  ...MEM_INPUT.map(([o]) => o), ...COLOUR_CHAIN.map(([o]) => o), ...STAGE_WORDS];
const MATRIX_ONE = 128;
const MEM_NEED = [P.src, P.src_size, P.cx, P.cy, P.ccx, P.ccy, P.ax, P.ay, P.axy, P.ayx, P.cax, P.cay, P.x0, P.y0, P.dcx, P.dcy,
  P.dst_size, P.dst_last, P.dst, P.dst_x, P.format, P.pitch, MEM_PITCH, MEM_HALF, ...MEM_INPUT.map(([o]) => o)];
const J_DECODE = 0x8004, J_START = 1, J_MODE2 = 0x8002, J_LIMIT = 0xffff;
const FORMAT_3074 = 2, PITCH_UNIT = 64, STREAM_ONE = 2, MODE_422 = 1, MODE_420 = 0;
// the 4:2:0 decode's words beside the mode (A-IMGPIPE-20, above): the codec's side's +0x3a10 and its MCU rows
export const C420 = { side: 0x3a10, rows: 0x3a14 };
// the image format 3079 (docs/hle-gaps/4.3.md 4.3.42): +0x8b8's low nibble 7 (the set-up's class 3 subtype 7,
// 0x5047ed32..0x5047ed54), a luma plane of a byte a pixel from +0xb560 << 4 and a chroma plane of half its rows from
// +0xb574 << 4 at the same pitch, +0x8ac bits 16..3 in units of 128 pixels (0x5047efb4..0x5047eff7); A-IMGPIPE-7
const FORMAT_3079 = 7, DST2 = 0xb574, PITCH_BYTES = 128, PLANES_KEPT = 8;
// the image format 3076 (docs/hle-gaps/4.8.md 4.8.45): the low nibble 1 (class 3 subtype 4, 0x5047ed5a -> 0x5047ee70), the
// luma plane alone, its pitch unit by the page's subtype word +0x8c0 (0x5047ef6d, the table 0x6065b000), 0 for 128
const FORMAT_LUMA = 1, LUMA_KIND = 0x8c0;
// the image format 4101's low nibble (class 4 subtype 5, 0x5047ee58), which only Shadow Adj's programs ask for (above):
// four bytes a cell, the pitch in 128 bytes; the block means' chain (X), the cells' number and the blocks' codes; the
// input unit's words for a 4101 source (X; the code 2, 0x50479d0c)
const FORMAT_4101 = 4, CELL_BYTES = 4, CELLS = 0xb5b8, MEAN_CODES = [3, 7, 15, 31];
const MEANS_CHAIN = [[PRE.input, 0xf], [PRE.next, 0xe010000], [0xcf0, 0x1a], [PRE.on, 1], [PRE.flag, 0], [PRE.rsz, 0x207], [0xb4e0, 0x81], [0xb4b8, 0x1001], [0xb70c, 0x10], [0xb768, 1]];
// S-SATMAP (above): request 5's mask C and go, the stage's words with one value, those that say what it is asked for,
// the curve's constant, the starts of its maps, and the firmware's three tables
const SAT_C = 0x80000, SAT_GO = MEM_GO.map(([o, v]) => [o, o === 0x03c ? SAT_C : v]), SAT_FORM = 0x01111104;
const SAT_FIXED = [[0x1254, 0], [0x1310, 7], [0x1364, 0], [0x1374, 0xd1a], [0x1378, 0x0fff0100], ...words(0x1388, 14).map((o) => [o, 0]), ...words(0x152c, 12).map((o, i) => [o, i % 2 ? 0 : 0x400])];
const SAT = { step1: 0x1258, log2: 0x1348, size1: 0x134c, size2: 0x1350, at1: 0x1354, pitch1: 0x1358, at2: 0x135c, pitch2: 0x1360, sv: 0x1368, ab: 0x136c, c: 0x1370, strength: 0x137c, contrast: 0x1380, contrast2: 0x1384, word: 0x13c0,
  x1: 0xb508, y1: 0xb50c, x2: 0xb71c, y2: 0xb720 };
const SAT_CURVE = 0x2c77, SAT_TABLES = [[0x60000, 0x64000], [0x68000, 0x68400], [0x68800, 0x68880]], MAP_PITCH = 128;
const CELL_INPUT = [[0x470, 0], [0x474, 0x76543210], [0x47c, 2], [0x480, 1], [0x484, 0x10000]];
// the output's direction and its mirror bit (above; 4.8.41): the source's quarter turn clockwise, counterclockwise and
// its half turn. Not in P: the set-up writes the whole page, and a bare 0 is the straight output
export const TURN = { dir: 0x8c4, mirror: 0x8b4 };
const CW = 1, CCW = 2, HALF = 3;
export const TURN_CW = CW;
// the prefilter's mode: 0x500 with bit 0 (x) and bit 1 (y), or 0x100 with neither (0x504e23fd); its taps make 128
const PF_ON = 0x500, PF_OFF = 0x100, PF_SUM = 128;
// the stream is read from memory in pieces of this size until its EOI, up to the limit
const CHUNK = 1 << 18, STREAM_MAX = 1 << 26;
// A-IMGPIPE-1: 1 ms of lab time a run
export const RUN_NS = 1e6;
// the newest runs kept in the log: the IMG edge guard finds the run that wrote IMG1's frame there (src/lab/display.mjs
// decoded_fit), and after the index view's copy of its page each of the page's pictures runs three more (4.8.37)
const RUNS_KEPT = 512, GOS_KEPT = 16;

const s32 = (v) => v | 0;
const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
// A-IMGPIPE-2: a plane of w x h filtered along x (step 1) or y (step w) with the taps [outer, next, centre, next,
// outer] / 128, the edge samples repeated
// a plane of rows of w samples as the means of its whole blocks of kx x ky, rounded to nearest: {w, out}
function blockMeans(s, w, kx, ky) {
  const bw = Math.floor(w / kx), bh = Math.floor(s.length / w / ky), out = new Uint8Array(bw * bh), n = kx * ky;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    let sum = n >> 1;
    for (let j = 0; j < ky; j++) for (let i = 0, o = (y * ky + j) * w + x * kx; i < kx; i++) sum += s[o + i];
    out[y * bw + x] = Math.floor(sum / n);
  }
  return { w: bw, out };
}
export function prefilter(s, w, h, [c0, c1, c2], along_x) {
  const out = new Uint8Array(s.length), n = along_x ? w : h, lines = along_x ? h : w, step = along_x ? 1 : w, line = along_x ? w : 1;
  for (let l = 0; l < lines; l++) {
    const o = l * line;
    for (let i = 0; i < n; i++) {
      const m2 = i < 2 ? 0 : i - 2, m1 = i < 1 ? 0 : i - 1, p1 = i + 1 >= n ? n - 1 : i + 1, p2 = i + 2 >= n ? n - 1 : i + 2;
      out[o + i * step] = clamp8((c2 * (s[o + m2 * step] + s[o + p2 * step]) + c1 * (s[o + m1 * step] + s[o + p1 * step]) + c0 * s[o + i * step] + 64) >> 7);
    }
  }
  return out;
}

// A-IMGPIPE-20: a 4:2:0 chroma plane as the 4:2:2 one of a picture of h rows, each of its rows twice, in place
export function twoRows(c, h) {
  const w = c.width, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(c.samples.subarray((y >> 1) * w, ((y >> 1) + 1) * w), y * w);
  Object.assign(c, { samples: out, height: h });
}
// A-IMGPIPE-21: a plane's first w x h samples, in place
export function firstOf(c, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(c.samples.subarray(y * c.width, y * c.width + w), y * w);
  Object.assign(c, { samples: out, width: w, height: h });
}

// A-IMGPIPE-2: the planes (Y of w a row, Cb and Cr of cw) sampled at the map's positions by linear interpolation between
// the four neighbours, the chroma at the even pixel of each destination pair at half its x; the 3074 rows out. A start
// before the first sample (A-IMGPIPE-21) takes that sample
const lerp = (s, x, fx, row0, row1, fy) => {
  const xb = fx ? x + 1 : x;
  const top = s[row0 + x] * (4096 - fx) + s[row0 + xb] * fx, bottom = s[row1 + x] * (4096 - fx) + s[row1 + xb] * fx;
  return (top * (4096 - fy) + bottom * fy + (1 << 23)) / (1 << 24) | 0;
};
export function resample(ys, cbs, crs, w, cw, { dw, dh, ax, ay, x0, y0, bytes }) {
  const out = new Uint8Array(bytes * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.max(0, y0 + y * ay), yi = sy >>> 12, fy = sy & 4095, yb = fy ? yi + 1 : yi;
    for (let x = 0; x < dw; x++) {
      const sx = Math.max(0, x0 + x * ax), o = y * bytes + 2 * x;
      out[o] = lerp(ys, sx >>> 12, sx & 4095, yi * w, yb * w, fy);
      if (x & 1) continue;
      const sc = sx >>> 1, ci = sc >>> 12, fc = ci + 1 < cw ? sc & 4095 : 0;
      out[o + 1] = lerp(cbs, ci, fc, yi * cw, yb * cw, fy);
      out[o + 3] = lerp(crs, ci, fc, yi * cw, yb * cw, fy);
    }
  }
  return out;
}

// The planes of w x h pixels of 3074 pairs Y Cb Y Cr, which lie at `at` on the bus in rows `pitch` bytes apart
export function pairPlanes(bus, at, pitch, w, h) {
  const cw = w >> 1, row = new Uint8Array(w * 2), sy = new Uint8Array(w * h), sb = new Uint8Array(cw * h), sr = new Uint8Array(cw * h);
  for (let y = 0; y < h; y++) {
    bus.read(at + y * pitch, row);
    for (let x = 0; x < w; x += 2) {
      const o = 2 * x, c = y * cw + (x >> 1);
      sy[y * w + x] = row[o]; sb[c] = row[o + 1]; sy[y * w + x + 1] = row[o + 2]; sr[c] = row[o + 3];
    }
  }
  return [sy, sb, sr];
}
// and back: the decoded components' first sw x h samples as such rows, of an odd width a pair more than half
export function pairRows(cy, cb, cr, sw, h) {
  const w = sw + (sw & 1), row = 2 * w, out = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * row, l = y * cy.width, c = y * cb.width; x < w; x++, o += 2) {
    out[o] = cy.samples[l + Math.min(x, sw - 1)]; out[o + 1] = (x & 1 ? cr : cb).samples[c + (x >> 1)];
  }
  return out;
}
// A-IMGPIPE-8, A-IMGPIPE-15: the planes [Y, Cb, Cr] reduced in place by the means of fx x fy blocks
export function reducePlanes(components, fx, fy) {
  const lw = Math.floor(components[0].width / fx), h = Math.floor(components[0].height / fy);
  components.forEach((c, k) => {
    const w = k === 0 ? lw : (lw + 1) >> 1, out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const cols = Math.min(fx, c.width - x * fx), n = cols * fy;
      let sum = 0;
      for (let j = 0; j < fy; j++) for (let i = 0; i < cols; i++) sum += c.samples[(y * fy + j) * c.width + x * fx + i];
      out[y * w + x] = Math.floor((sum + (n >> 1)) / n);
    }
    Object.assign(c, { samples: out, width: w, height: h });
  });
}

// the same for a 4101 picture's three planes of w cells a row, each at its own full resolution; the 4101 rows out
function resampleCells(planes, w, { dw, dh, ax, ay, x0, y0 }) {
  const out = new Uint8Array(CELL_BYTES * dw * dh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.max(0, y0 + y * ay), yi = sy >>> 12, fy = sy & 4095, yb = fy ? yi + 1 : yi;
    for (let x = 0; x < dw; x++) {
      const sx = Math.max(0, x0 + x * ax), o = CELL_BYTES * (y * dw + x);
      for (let k = 0; k < 3; k++) out[o + k] = lerp(planes[k], sx >>> 12, sx & 4095, yi * w, yb * w, fy);
    }
  }
  return out;
}

// A-IMGPIPE-16: the 3074 rows `out` of dw x dh turned (dir CW, CCW or HALF), {out, w, h}: each pixel's luma from where
// the turn puts it, a pair's chroma from the source pair its even pixel comes from
export function turn(out, dw, dh, dir) {
  const [w, h] = dir === HALF ? [dw, dh] : [dh, dw], to = new Uint8Array(2 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = dir === CW ? y : dw - 1 - (dir === CCW ? y : x), sy = dir === CW ? dh - 1 - x : dir === CCW ? x : dh - 1 - y;
    const o = 2 * (y * w + x), at = 2 * (sy * dw + sx), pair = 2 * (sy * dw + (sx & ~1));
    to[o] = out[at];
    if (x & 1) continue;
    to[o + 1] = out[pair + 1]; to[o + 3] = out[pair + 3];
  }
  return { out: to, w, h };
}

// (a half rounds up; the 1e-9 keeps the float arithmetic's last bits from deciding it: the level +5's gain is 1.5)
export const nearest = (v) => clamp8(Math.floor(v + 0.5 + 1e-9));
// A-IMGPIPE-19: the matrix m (nine numbers in 1/128, each row adding up to 128) on R, G, B as what it does to the
// centred Cb and Cr: Y' = Y + yb Cb + yr Cr, Cb' = bb Cb + br Cr, Cr' = rb Cb + rr Cr (full-range BT.601)
const KR = 0.299, KB = 0.114, KG = 1 - KR - KB;
export function chromaMatrix(m) {
  const of = (cb, cr) => {
    const b = 2 * (1 - KB) * cb, r = 2 * (1 - KR) * cr, g = -(KR * r + KB * b) / KG;
    const [r2, g2, b2] = [0, 3, 6].map((i) => (m[i] * r + m[i + 1] * g + m[i + 2] * b) / MATRIX_ONE);
    const y = KR * r2 + KG * g2 + KB * b2;
    return [y, (b2 - y) / (2 * (1 - KB)), (r2 - y) / (2 * (1 - KR))];
  };
  const [yb, bb, rb] = of(1, 0), [yr, br, rr] = of(0, 1);
  return { yb, yr, bb, br, rb, rr };
}

// the tables a driver wrote into the codec, j its words (A-IMGPIPE-13: an entry of 0 as 1), or the reason they are refused
export function codecTables(j) {
  const table = JE_QUANT.map((o) => Array.from({ length: 64 }, (_, k) => (j(o + 4 * (k >> 1)) >>> (k & 1 ? 8 : 0)) & 0xff));
  const huff = new Map(JE_HUFF.map(([tc, b, v, n]) => [tc, [words(b, 16).map(j), words(v, n).map(j)]]));
  if (JE_HUFF.some(([tc, , , n]) => huff.get(tc)[0].reduce((a, b) => a + b, 0) !== n)) return 'the codec\'s Huffman tables: their code lengths do not add up to their values';
  return { table, zero: table.some((q) => q.includes(0)), quant: table.map((q) => q.map((v) => Math.max(v, 1))), huff };
}
export class ImgPipe {
  // cfg: the board's imgpipe {base, codec, irq}; bus: the machine's om1.bus (src/dev/bus.mjs)
  constructor(machine, clock, intc, bus, cfg) {
    this.m = machine; this.clock = clock; this.intc = intc; this.bus = bus;
    this.cfg = { base: cfg.base, codec: cfg.codec, irq: cfg.irq, irq2: cfg.irq2 ?? null, irq_codec: cfg.irq_codec ?? null, irq_limit: cfg.irq_limit ?? null };
    this.regs = new Uint32Array(REGS_SIZE / 4);
    this.far = new Map();              // S-PIPESTILL's words at +0x25000 and past: offset -> value
    this.jregs = new Uint32Array(CODEC_SIZE / 4);
    this.written = new Set();          // the block's words written since the last start
    this.jwritten = new Set();         // the codec's
    this.started = false;              // the codec's start written since the last run
    this.due = Infinity; this.pending = null;
    this.feed = null;                  // a limited stream in progress: {addr, jpeg (the decoder, with the bytes given so far), kind, stops}
    this.waiting = false;              // the codec stopped at the stream's limit
    this.mm_bank0 = null;              // () => {base, block, count} of MM's bank 0, or null (src/lab/playmod.mjs)
    this.runs = 0; this.touched = false;
    this.planar_sources = 0;           // the memory program's runs from a source of the image format 3079 (A-IMGPIPE-25)
    this.direct_runs = 0; this.memory_runs = 0; this.full_runs = 0;   // the direct and the memory program's runs (A-IMGPIPE-3, A-IMGPIPE-4), the full-size decodes (A-IMGPIPE-5, A-IMGPIPE-6)
    this.copy_runs = 0;                // the memory program's runs without the map (A-IMGPIPE-6)
    this.planar_runs = 0;              // the runs into the image format 3079's two planes (A-IMGPIPE-7)
    this.luma_runs = 0;                // the runs into the image format 3076's one plane (A-IMGPIPE-22)
    this.pictures_made = new Map();    // the pictures of 3079 its runs left: the luma's address -> {c, pitch} (venc.mjs)
    this.reduced_runs = 0;             // the decodes through the reduction unit (A-IMGPIPE-8)
    this.partial_runs = 0;             // the runs through it whose source is not a whole number of its blocks (A-IMGPIPE-15)
    this.work_runs = 0;                // the view decodes whose picture went to the work buffer too (A-IMGPIPE-14)
    this.offset_runs = 0;              // the runs into a destination with an x (A-IMGPIPE-9)
    this.turned_runs = 0;              // the runs whose output is turned (A-IMGPIPE-16)
    this.rounded_runs = 0;             // those whose start at the right end is rounded to 32 bytes (A-IMGPIPE-17)
    this.limited_runs = 0;             // the decodes started on a part of the stream (A-IMGPIPE-10)
    this.part_runs = 0;                // the memory program's runs from a part of their source (the index view's copies)
    this.texture_runs = 0;             // S-PIPETEX: the texture program's runs (no pixel written)
    this.luma_go = false;              // S-HANDLUMA: the next go of a development may run, set by the lab for one
    this.hand_luma_runs = 0;           // and those that ran (no pixel written)
    this.colour_runs = 0;              // the colour program's runs (A-IMGPIPE-18)
    this.matrix_runs = 0;              // those with a matrix that is not the identity (A-IMGPIPE-19)
    this.raw_runs = 0;                 // the raw programs' runs, kinds 1 and 11 (A-IMGRAW-1, imgraw.mjs)
    this.dark_runs = 0;                // and kind 2's (A-IMGRAW-2)
    this.v420_runs = 0;                // the decodes of a 4:2:0 stream (A-IMGPIPE-20)
    this.odd_runs = 0;                 // the decodes of a picture of an odd width or height, and the scales of such block means (A-IMGPIPE-21)
    this.means_runs = 0;               // Shadow Adj's block means into the image format 4101 (A-IMGPIPE-23, A-IMGPIPE-24)
    this.cells_runs = 0;               // and the runs that scale such a picture
    this.sat_runs = 0;                 // S-SATMAP: the runs that should apply the unit's two maps, and copy
    this.sat = null;                   // the unit that makes them (src/dev/imgsat.mjs), set by the machine
    this.encodes = 0;                  // the encode program's runs, measures included (A-IMGPIPE-11 to -13)
    this.scaled_encodes = 0;           // those whose picture the memory program scales in the same go
    this.zero_quants = 0;              // those with a quantization table entry of 0 (A-IMGPIPE-13)
    this.encoding = false;             // the codec's encode select, as last written
    this.jirq = false;                 // the codec's interrupt, raised at an encode's end, until its acknowledge
    this.still = false;                // S-PIPESTILL: the still's program accepted as storage (src/lab/rec.mjs)
    this.still_gos = [];               // its newest goes: {n, t_ns, masks: [A, B, C], starts: {0x024, 0x0e8, 0x0f4}, words}
    this.still_n = 0;
    this.still_open = true;            // the body's development go does not write +0x0e8: the encode's first does (4.3.92)
    this.still_short = null;           // the newest of them while it is one kept at +0x024 alone
    this.still_stream = null;          // the lab's stream of the shot, whose length a measure reports (A-STILLMEAS-1; src/lab/rec.mjs)
    this.still_picture = null;         // (w, h) -> that stream's picture reduced to w x h, in 3074's rows (A-STILLENC-1; src/lab/rec.mjs)
    this.develop = null;               // S-IMGDEV (imgdev.mjs): the still's picture computed, in place of the two above (src/lab/rec.mjs)
    this.over = false;                 // a still's stream ended past its limit, and the driver has not set the pass's end yet
    this.still_overs = 0;              // such passes (A-IMGDEV-5)
    this.still_encodes = 0;            // S-STILLENC: the still's encode passes that wrote their stream
    this.still_measures = 0;           // S-STILLMEAS: the still's measuring passes
    this.still_ranges = STILL_RANGES;  // S-PIPESTILL's pages, with the body's resizer programs (still_programs)
    this.log = [];                     // the newest runs: {n, t_ns, stream, bytes, width, height, dst, pitch, dst_width, dst_height}
    this.dropped = 0;
    intc.drive(this.cfg.irq);
    if (this.cfg.irq2 !== null) intc.drive(this.cfg.irq2);
    if (this.cfg.irq_codec !== null) intc.drive(this.cfg.irq_codec);
    if (this.cfg.irq_limit !== null) intc.drive(this.cfg.irq_limit);
    addRegion({ base: cfg.base, size: PIPE_SIZE, kind: K_MMIO, name: 'om1.imgpipe',
      dev: { read: (a, w, dbg) => this.read(a - cfg.base, w, dbg), write: (a, v, w, dbg) => this.write(a - cfg.base, v, w, dbg) } });
    addRegion({ base: cfg.codec, size: CODEC_SIZE, kind: K_MMIO, name: 'om1.jpegcodec',
      dev: { read: (a, w, dbg) => this.jread(a - cfg.codec, w, dbg), write: (a, v, w, dbg) => this.jwrite(a - cfg.codec, v, w, dbg) } });
    clock.add({ next: () => this.due, fire: (at) => this.complete(at) });
  }
  unknown(kind, addr, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.imgpipe UNKNOWN ${kind} ${hex8(addr)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}${asked(this.m)}`);
    if (!dbg && this.develop) this.develop.wall ??= `the pipeline's ${kind} at ${hex8(addr)}, value ${hex8(value)}${why ? `: ${why}` : ' (a register the model does not know)'}`;
    throw BUS;
  }
  known(off) {
    if (off < 0x300) return OWN.has(off) || (this.still && STILL_OWN.has(off)) || (off === ENC_FULL && (this.encodeMasks() || this.scaledMasks()));
    return RANGES.some(([lo, hi]) => off >= lo && off < hi) || (this.still && this.still_ranges.some(([lo, hi]) => off >= lo && off < hi))
      || (this.texture() && off >= TEX_PAGE[0] && off < TEX_PAGE[1])
      || ((this.develops() || this.small()) && this.still_ranges.some(([lo, hi]) => off >= lo && off < hi))
      || (off >= SUM_PAGE[0] && off < SUM_PAGE[1] && this.written.has(0x004) && this.r(0x004) === SUM_A)
      || (off >= OUT2_PAGE[0] && off < OUT2_PAGE[1] && this.rawPair())
      || (this.satMasks() && SAT_TABLES.some(([lo, hi]) => off >= lo && off < hi));
  }
  // the set-up of a development in progress, outside still mode (its mask A written since the last go)
  develops() { return !this.still && this.written.has(0x004) && (this.r(0x004) & DEVELOP_BIT) !== 0; }
  // that development as its words name it, for a refusal, or null
  development() {
    if (!this.develops()) return null;
    const r = (o) => this.r(o), at = (o) => hex8((r(o) << 4) >>> 0), size = (o) => `${r(o) & 0xffff} x ${r(o) >>> 16}`;
    return `a development on the pipeline block (masks A ${hex8(r(0x004))}, B ${hex8(r(0x014))}, C ${hex8(r(0x01c))}; from ${at(P.src)}, ${size(P.src_size)}, to ${at(P.dst)}, ${size(P.dst_size)}, format word ${hex8(r(P.format))})`;
  }
  // S-HANDLUMA: the development in progress as High Res Shot's first job, {src, dst: bus addresses}, or {skip: why it is not}
  lumaJob() {
    const r = (o) => this.r(o), { from, to, format } = LUMA_JOB, src = (r(P.src) << 4) >>> 0, dst = (r(P.dst) << 4) >>> 0;
    const bad = [...LUMA_MASKS, [P.src_size, from[1] << 16 | from[0]], [P.dst_size, to[1] << 16 | to[0]], [P.format, format]].filter(([o, v]) => !this.written.has(o) || r(o) !== v >>> 0).map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`);
    const pitch = [MEM_PITCH, P.pitch].map((o) => ((r(o) >>> 3) & 0x3fff) * PITCH_BYTES);
    if (bad.length) return { skip: `its words ${bad.join(', ')} are not the read job's` };
    if (pitch[0] !== from[2] || pitch[1] !== to[2]) return { skip: `its rows of ${pitch.join(' and ')} bytes are not ${from[2]} and ${to[2]}` };
    if (!this.bus.span(src, from[1] * from[2])) return { skip: `its source ${hex8(src)} is not on the bus's memory` };
    return { src, dst };
  }
  // S-SATMAP: the set-up of Shadow Adj's last request in progress (its masks written since the last go)
  satMasks() { return this.texture() && this.written.has(0x01c) && this.r(0x01c) === SAT_C; }
  // S-PIPETEX: the set-up of the texture program in progress (its mask A written since the last go)
  texture() { return this.written.has(0x004) && (this.r(0x004) === TEX_A || this.r(0x004) === TEX_A_PF); }
  // i-Enhance's development of the thumbnail in progress (its mask A written since the last go)
  small() { return this.written.has(0x004) && this.r(0x004) === SMALL_A; }
  // the raw program whose go is due (imgraw.mjs): its request kind, 11 by the mask A's bit 1, or 2 with the sum unit's
  // first word 0, 1 by the raw input alone
  rawKind() {
    const is = (o, v) => this.written.has(o) && this.r(o) === v;
    if (!is(0x01c, 0)) return 0;
    if (this.rawPair()) return 11;
    if (!is(0x014, MEM_B[0])) return 0;
    return is(0x004, SUM_A) ? is(SUM_MODE, 0) ? 2 : 11 : is(0x004, MEM_A_FULL) && is(RAW_INPUT, RAW_CODE) ? 1 : 0;
  }
  // that of kind 11 with two outputs (imgraw.mjs): the masks A and B
  rawPair() { return this.written.has(0x004) && this.r(0x004) === SUM_A && this.written.has(0x014) && this.r(0x014) === RAW_PAIR_B; }
  // the set-up of the encode program in progress (its masks written since the last go)
  encodeMasks() { return ENC_MASKS.every(([o, v]) => this.written.has(o) && this.r(o) === v); }
  // the set-up of the scaled encode in progress: the memory program's masks with C 0x107, the codec's picture words the
  // encode's (+0xb000 = 1) and the input unit's a 3074 source's
  scaledMasks() {
    const is = (o, v) => this.written.has(o) && this.r(o) === v;
    return this.written.has(0x004) && (MEM_A.includes(this.r(0x004)) || this.pairMasks()) && this.written.has(0x014) && (MEM_B.includes(this.r(0x014)) || this.pairMasks()) && is(0x01c, ENC_MASKS[2][1])
      && is(D.out_mode, 1) && is(MEM_INPUT[0][0], MEM_INPUT[0][1]) && is(MEM_INPUT[2][0], MEM_INPUT[2][1]);
  }
  // S-STILLENC: the two masks of an encode of a picture in memory, 1:1, that leaves a second, smaller one (still mode)
  pairMasks() { return this.still && this.r(0x004) === MEM_A_FULL && this.r(0x014) === PAIR_B; }
  // the set-up of the still's encode program in progress (still mode, its masks written since the last go)
  stillEncodeMasks() { return this.still && [0x004, 0x014].every((o) => this.written.has(o)) && STILL_ENC_MASKS.some(([a, b]) => this.r(0x004) === a && this.r(0x014) === b) && this.written.has(0x01c) && Object.values(STILL_ENC_C).includes(this.r(0x01c)); }
  // which of JPEG Edit's Shadow Adj's programs the words written since the last go set up, by the masks and the image
  // format 4101 on the output's side: the block means, a 4101 picture scaled, the picture with
  // the two maps, or null for none
  shadow() {
    const is = (o, v) => this.written.has(o) && this.r(o) === v, a = this.r(0x004);
    if (this.satMasks() && is(0x014, MEM_B[0])) return 'sat';
    if (!this.written.has(0x004) || !is(0x01c, 0) || !this.written.has(P.format) || (this.r(P.format) & 0x10f) !== FORMAT_4101) return null;
    if (a === MEM_A[0] && is(0x014, MEM_B[1])) return 'means';
    return (MEM_A.includes(a) || a === MEM_A_FULL) && is(0x014, MEM_B[0]) && is(...CELL_INPUT[2]) ? 'cells' : null;
  }
  // S-PIPESTILL: the resizers' programs' sizes in words as the body's copy writes them ({1: n1, 2: n2}; E143 5026 and
  // 32, E146 and E147 5029 and 32: src/lab/rec.mjs resizerCopy)
  still_programs(words) {
    for (const n of [1, 2]) if (!Number.isInteger(words?.[n]) || words[n] <= 0 || 4 * words[n] > 0x10000) throw new Error(`S-PIPESTILL: resizer program ${n} of ${words?.[n]} words`);
    this.still_ranges = [...STILL_RANGES.slice(0, -2), ...[1, 2].map((n) => [RESIZER_PROGRAM[n], RESIZER_PROGRAM[n] + 4 * words[n]])];
  }
  busy() { return this.due !== Infinity || this.pending !== null || this.waiting; }
  r(off) { return off < REGS_SIZE ? this.regs[off >> 2] : (this.far.get(off) ?? 0); }
  update() {
    this.intc.setLine(this.cfg.irq, IRQ_PAIRS.some(([s, e]) => (this.r(s) & this.r(e)) !== 0));
    if (this.cfg.irq2 !== null) this.intc.setLine(this.cfg.irq2, IRQ2_PAIRS.some(([s, e]) => (this.r(s) & this.r(e)) !== 0));
    if (this.cfg.irq_codec !== null) this.intc.setLine(this.cfg.irq_codec, this.jirq);
    if (this.cfg.irq_limit !== null) this.intc.setLine(this.cfg.irq_limit, (this.r(DIRECT_STATUS) & this.r(ENC_FULL)) !== 0);
  }
  read(off, size, dbg) {
    if (size !== 4 || (off & 3) || !(READS.has(off) || (this.still && STILL_READS.has(off)) || (off === ENC_FULL && (this.encodeMasks() || this.scaledMasks())) || (this.waiting && off === P.limit0))) return this.unknown('read', this.cfg.base + off, size, 0, dbg);
    return this.regs[off >> 2];
  }
  write(off, value, size, dbg) {
    value >>>= 0;
    const no = (why) => this.unknown('write', this.cfg.base + off, size, value, dbg, why);
    if (off === ENC_SET && !dbg && size === 4 && this.pending?.rec.measure && this.pending.reported) {
      // the codec's handler ending a measure: +0x12c's bit 2 set (0x5048c26c)
      if (value !== ENC_MEASURED) return no('the encode\'s status set other than 4');
      this.pending = null;
      this.regs[DIRECT_STATUS >> 2] = (this.regs[DIRECT_STATUS >> 2] | value) >>> 0; this.update(); return;
    }
    if (off === ENC_SET && !dbg && size === 4 && this.over) {
      // the driver ending a pass past its limit, whose +0x12c bit 3 does not come: bits 2 and 6 set (0x5048c2ad, 0x5048bf01)
      if (value !== OVER_SET) return no('the encode\'s status set other than 0x44');
      this.over = false;
      this.regs[DIRECT_STATUS >> 2] = (this.regs[DIRECT_STATUS >> 2] | value) >>> 0; this.update(); return;
    }
    if (dbg || size !== 4 || (off & 3) || !this.known(off)) return no('');
    this.touched = true;
    if (off === ENC_FULL && !this.still && value !== ENC_FULL_BIT) return no('+0x1a4 other than its bit 5');
    if (STATUS.includes(off)) { this.regs[off >> 2] = (this.regs[off >> 2] & ~value) >>> 0; this.update(); return; }
    if (off === RSZ_STATUS) {
      if (value !== 0) return no('the resizer\'s status written other than 0');
      this.regs[off >> 2] = 0; return;
    }
    if (off === COMMIT) { this.regs[off >> 2] = (value & ~0xff) >>> 0; return; }
    if (this.waiting) {
      // between the codec's stop and its go on the driver writes the new limit, the enables and the go on
      if (off === GO.at(-1)[0]) {
        const why = this.goOn(value);
        if (!this.feed) { this.written.clear(); this.jwritten.clear(); this.started = false; }
        if (why) return no(why);
        this.regs[off >> 2] = value;
        return;
      }
      if (off >= 0x300 && off !== P.limit0) return no('a unit\'s word written while the codec waits for the rest of its stream');
    }
    if (off === GO.at(-1)[0] && this.develops()) {
      const why = this.luma_go ? this.startLuma(value) : 'not modelled', job = this.development();
      this.written.clear(); this.jwritten.clear(); this.started = false; this.luma_go = false;
      if (why !== null) return no(`${job}: ${why}`);
      this.regs[off >> 2] = value;
      return;
    }
    if (off === GO.at(-1)[0] && this.small()) {
      if (this.busy()) return no('a start while a run is in progress');
      const why = value !== 0 ? 'its last word is not 0' : this.startSmall(), job = `i-Enhance's picture of the thumbnail (mask A ${hex8(SMALL_A)})`;
      this.written.clear(); this.jwritten.clear(); this.started = false;
      if (why) return no(`${job}: ${why}`);
      this.regs[off >> 2] = value;
      return;
    }
    if (off === GO.at(-1)[0] && value === 0 && this.rawKind()) {
      if (this.busy()) return no('a start while a run is in progress');
      const why = this.startRaw(this.rawKind());
      this.written.clear(); this.jwritten.clear(); this.started = false;
      if (why) return no(why);
      this.regs[off >> 2] = value;
      return;
    }
    if (off === GO.at(-1)[0] && value === 0 && this.shadow() !== null) {
      // a go of JPEG Edit's Shadow Adj
      if (this.busy()) return no('a start while a run is in progress');
      const why = { means: () => this.startMeans(), cells: () => this.startCells(), sat: () => this.startSat() }[this.shadow()]();
      this.written.clear(); this.jwritten.clear(); this.started = false;
      if (why) return no(why);
      this.regs[off >> 2] = value;
      return;
    }
    if (off === GO.at(-1)[0] && value === 0 && this.written.has(0x004) && (MEM_A.includes(this.r(0x004)) || this.r(0x004) === MEM_A_FULL || this.texture()) && this.written.has(0x014) && this.written.has(0x01c)
      && this.r(0x01c) === 0 && (this.r(0x014) === MEM_B[0] || (this.r(0x014) === MEM_B[1] && this.r(0x004) === MEM_A[1]))) {
      // the memory program's go, or with the stages' mask the colour program's (a 3074 source) or the texture program's
      // (S-PIPETEX)
      if (this.busy()) return no('a start while a run is in progress');
      const why = !this.texture() ? this.startMemory() : this.r(MEM_INPUT[0][0]) === MEM_INPUT[0][1] ? this.startColour() : this.startTexture();
      this.written.clear(); this.jwritten.clear(); this.started = false;
      if (why) return no(why);
      this.regs[off >> 2] = value;
      return;
    }
    if (off === GO.at(-1)[0] && this.still && value === 0) {
      // S-PIPESTILL: the still's go, kept (no run, no end); of the development program alone
      if (this.busy()) return no('a start while a run is in progress');
      const r = (o) => this.r(o);
      // (E143's without unit 11: the go kept at its +0x024 goes on to these two words)
      if (this.still_short && this.written.size === 1 && this.written.has(0x0e8)) {
        Object.assign(this.still_short.starts, { 0x0e8: r(0x0e8), 0x0f4: value });
        this.still_open = false; this.still_short = null;
        this.written.clear(); this.jwritten.clear(); this.started = false;
        this.regs[off >> 2] = value;
        return;
      }
      if (!STILL_DEV_MASKS.every(([o, v]) => this.written.has(o) && r(o) === v)) {
        const masks = STILL_DEV_MASKS.map(([o], i) => `${'ABC'[i]} ${this.written.has(o) ? hex8(r(o)) : 'not written'}`);
        this.written.clear(); this.jwritten.clear(); this.started = false;
        return no(`a go in still mode with the masks ${masks.join(', ')}: only the still's development program is kept (S-PIPESTILL)`);
      }
      this.still_open = false;
      this.stillGo({ 0x024: r(0x024), 0x0e8: r(0x0e8), 0x0f4: value });
      this.regs[off >> 2] = value;
      return;
    }
    if (off === GO.at(-1)[0]) {
      if (this.busy()) return no('a start while a run is in progress');
      const why = this.start(value);
      // a refused start (a bus error, which stops a session) ends the program too; a limited stream's words stay the
      // run's until its last part
      if (!this.feed) { this.written.clear(); this.jwritten.clear(); this.started = false; }
      if (why && this.develop) this.develop.refused = why;
      if (why) return no(why);
      this.regs[off >> 2] = value;
      return;
    }
    // A-STILLMEAS-2: unit 12's end lets the still's encode program start
    if (off === STILL_ENC_START && value === 1 && this.pending?.held) { this.pending.held = false; this.due = this.clock.t + RUN_NS; }
    this.written.add(off);
    if (off >= REGS_SIZE) { this.far.set(off, value); return; }
    this.regs[off >> 2] = value;
    if (this.still && off === STILL_DEV_GO[0] && value === STILL_DEV_GO[1] && STILL_DEV_SHORT.every(([o, v]) => this.written.has(o) && this.r(o) === v)) { this.stillGo({ 0x024: value }); this.still_short = this.still_gos.at(-1); return; }
    if (IRQ_PAIRS.some(([, e]) => e === off) || IRQ2_PAIRS.some(([, e]) => e === off)) this.update();
  }
  // S-PIPESTILL: the still's development go, kept with its start words
  stillGo(starts) {
    this.still_n += 1; this.still_short = null;
    this.still_gos.push({ n: this.still_n, t_ns: this.clock.t, masks: [0x004, 0x014, 0x01c].map((o) => this.r(o)), starts, words: this.written.size });
    if (this.still_gos.length > GOS_KEPT) this.still_gos.shift();
    this.develop?.development(this.regs, this.written);
    this.written.clear(); this.jwritten.clear(); this.started = false;
  }
  jread(off, size, dbg) {
    if (size !== 4 || !(off === J.mode || (this.encoding && JE_READS.has(off)))) return this.unknown('read', this.cfg.codec + off, size, 0, dbg);
    return this.jregs[off >> 2];
  }
  jwrite(off, value, size, dbg) {
    value >>>= 0;
    const no = (why) => this.unknown('write', this.cfg.codec + off, size, value, dbg, why);
    if (dbg || size !== 4 || !(J_OFFS.has(off) || (this.encoding && JE_OFFS.has(off)))) return no('');
    this.touched = true;
    if (off === J.encode) {
      if (value !== 0 && (value !== 1 || !(this.encodeMasks() || this.scaledMasks() || this.stillEncodeMasks()) || this.cfg.irq_codec === null)) return no('the codec\'s encode: modelled for the unit masks 0, 0, 0x107, for the memory program\'s with 0x107 and in still mode for the still\'s 0x98080, 0x1190101 or 0x98380, 0x1191101 and 0x507 or 0x107');
      this.encoding = value === 1;
    }
    if (this.encoding && off === JE.ack) {
      if (value !== 1) return no('the codec\'s acknowledge other than 1');
      this.jirq = false; this.update(); return;
    }
    if (this.encoding && off === JE.status) {
      if (value !== 0) return no('the codec\'s status written other than 0');
      this.jregs[off >> 2] = 0; return;
    }
    if (this.encoding && off === J.mode) {
      const m = value & ~(J_MEASURE | J_START);
      if (m !== J_ENCODE) return no('the codec\'s mode: only the encode\'s 0x8008 and 0x8028 are modelled');
      if (value & J_START) {
        if (this.busy() || this.started) return no('the codec\'s start while it runs');
        this.started = true;
      } else this.started = false;
      this.jwritten.add(off); this.jregs[off >> 2] = value;
      return;
    }
    if (off === J.mode) {
      if (value === (J_DECODE | J_START)) {
        if (this.busy() || this.started) return no('the codec\'s start while it runs');
        this.started = true;
      } else if (value !== J_DECODE) return no('the codec\'s mode: only the decode\'s 0x8004 is modelled');
      else this.started = false;
    }
    this.jwritten.add(off);
    this.jregs[off >> 2] = value;
  }
  // the stream at addr from the bytes the decoder has to its EOI: read in pieces, each as long as all before it, until
  // the decoder has its last block. The picture, or the reason it is refused
  decode(jpeg, addr) {
    for (let first = true; ; first = false) {
      const n = Math.max(CHUNK, jpeg.length), len = Math.min(n, this.bus.left(addr + jpeg.length), STREAM_MAX - jpeg.length);
      if (first && !len) return 'the stream\'s address is not on the bus\'s memory';
      const pic = this.part(jpeg, addr, len);
      if (pic !== null) return pic;
      if (len < n) return `the stream at ${hex8(addr)}: ${jpeg.short}`;
    }
  }
  // the stream's next len bytes given to the decoder: the picture, null where they end before its last block, or the
  // reason they are refused. The pieces are longer than the stream: the codec took the bytes up to its EOI (took()); of
  // a refused one, whose run the lab stops at, the segments before the refusal
  part(jpeg, addr, len) {
    const bytes = new Uint8Array(len), from = jpeg.length;
    this.bus.ahead(addr + from, bytes);
    try {
      const pic = jpeg.push(bytes);
      this.bus.took(addr + from, (pic === null ? jpeg.length : pic.bytes) - from);
      return pic;
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      this.bus.took(addr + from, jpeg.at - from);
      return `the stream at ${hex8(addr)}: ${e.message}`;
    }
  }
  // A-IMGPIPE-10: the limited stream's next part, from the bytes given so far to the limit, and the picture if the
  // stream is complete within it: pic, null where the codec stops at the limit, or the reason it is refused
  feedStream() {
    const { addr, jpeg } = this.feed, limit = this.r(P.limit0), at = jpeg.length;
    if (limit === NO_LIMIT) return this.decode(jpeg, addr);
    if (limit <= at || limit > STREAM_MAX) return `the stream's limit ${hex8(limit)} after ${hex8(at)} bytes`;
    if (!this.bus.span(addr + at, limit - at)) return `the stream's ${hex8(limit)} bytes from ${hex8(addr)} are not on the bus's memory`;
    return this.part(jpeg, addr, limit - at);
  }
  // the limited stream's part decoded: the run, or the codec's stop at the limit
  advanceStream() {
    const pic = this.feedStream(), { kind, stops } = this.feed;
    if (pic === null) { this.feed.stops += 1; this.due = this.clock.t + RUN_NS; return null; }
    this.feed = null;
    if (typeof pic === 'string') return pic;
    const why = this.run(pic, kind);
    if (why === null) { this.limited_runs += 1; this.pending.rec.stops = stops; }
    return why;
  }
  // +0x0f4 while the codec waits at the stream's limit (0x504818db: 4, after the new limit and the enables)
  goOn(value) {
    const r = (o) => this.r(o), limit = r(P.limit0), f = this.feed;
    this.waiting = false;
    let why = null;
    if (value !== GO_ON) why = `${hex8(value)} while the codec waits for the rest of its stream: only its go on, 4, is modelled`;
    else if (limit === NO_LIMIT ? LIMIT_ENABLES.some(([o]) => r(o) !== 0) || r(0x13c) !== END_BIT : LIMIT_ENABLES.some(([o, v]) => r(o) !== v)) {
      why = `the go on's limit ${hex8(limit)} with the enables +0x13c ${hex8(r(0x13c))}, +0x150 ${hex8(r(0x150))}, +0x154 ${hex8(r(0x154))}`;
    }
    if (why === null) return this.advanceStream();
    this.feed = null;
    return why;
  }
  // The go's last word: the run the words written since the last one describe, or the reason it is refused
  start(value) {
    if (DIRECT_MASKS.every(([o, v]) => this.written.has(o) && this.r(o) === v)) return this.startDirect(value);
    if (this.encoding && this.encodeMasks()) return this.startEncode(value);
    if (this.encoding && this.scaledMasks()) return this.startEncode(value, true);
    if (this.encoding && this.stillEncodeMasks()) return this.startStillEncode(value);
    const r = (o) => this.r(o), bad = [];
    for (const [off, want] of GO.slice(0, -1)) if (!this.written.has(off) || r(off) !== want) bad.push(`+0x${off.toString(16)} ${hex8(r(off))}`);
    if (value !== GO.at(-1)[1] || bad.length) return `the go's words ${bad.join(', ')} and ${hex8(value)}: only the decode's go is modelled`;
    if (!this.started) return 'a go without the codec\'s start: only the decode is modelled';
    const jbad = [[J.mode2, J_MODE2], [J.lim0, J_LIMIT], [J.lim1, J_LIMIT]].filter(([o, v]) => !this.jwritten.has(o) || this.jregs[o >> 2] !== v);
    if (jbad.length) return `the codec's ${jbad.map(([o]) => `+0x${o.toString(16)} ${hex8(this.jregs[o >> 2])}`).join(', ')}: not the decode's words`;
    const is = (ms) => ms.every(([o, v]) => this.written.has(o) && r(o) === v);
    const full = is(FULL_MASKS), nopf = is(NOPF_MASKS), pre = is(PRE_MASKS);
    if (!is(MASKS) && !full && !nopf && !pre) return `the unit masks ${MASKS.map(([o]) => hex8(r(o))).join(', ')} are not the decode's ${MASKS.map(([, v]) => hex8(v)).join(', ')}, the decode's without the prefilter ${NOPF_MASKS.map(([, v]) => hex8(v)).join(', ')}, with the reduction unit ${PRE_MASKS.map(([, v]) => hex8(v)).join(', ')} nor the full-size decode's ${FULL_MASKS.map(([, v]) => hex8(v)).join(', ')}`;
    const need = [...Object.values(P), D.out_mode, D.out_pitch, D.out_b020, ...(pre ? Object.values(PRE) : [])].filter((o) => !this.written.has(o) && !(full && MAP_PF.has(o)) && !(nopf && MEM_PF_NEED.includes(o)));
    if (need.length) return `the ${full ? 'full-size ' : ''}decode's ${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const limit = r(P.limit0);
    if (r(P.stream_mode) !== STREAM_ONE || r(P.limit1) !== NO_LIMIT) return `the stream's mode ${r(P.stream_mode)} and limits ${hex8(limit)}, ${hex8(r(P.limit1))}`;
    if (limit !== NO_LIMIT && LIMIT_ENABLES.some(([o, v]) => !this.written.has(o) || r(o) !== v)) return `the stream's limit ${hex8(limit)} without its go's enables (+0x150 ${hex8(r(0x150))}, +0x154 ${hex8(r(0x154))})`;
    if (![MODE_422, MODE_420].includes(r(P.mode)) || (r(P.codec) & 7) !== r(P.mode)) return `the codec's sampling mode ${r(P.mode)} / ${r(P.codec) & 7}: only the 4:2:2 mode, 1 / 1, and the 4:2:0 mode, 0 / 0, are modelled`;
    if (r(P.mode) === MODE_420) {
      const cols = r(P.mcu_cols), rows = r(P.mcu_rows), size = ((cols + 1) >> 1) << 6;
      if ([C420.side, C420.rows, D.out_size].some((o) => !this.written.has(o)) || r(C420.side) !== 1 || r(C420.rows) !== rows || r(D.out_size) !== size) {
        return `the 4:2:0 decode's words +0x3a10 ${hex8(r(C420.side))}, +0x3a14 ${hex8(r(C420.rows))}, +0xb018 ${hex8(r(D.out_size))} for ${cols} x ${rows} MCUs: not the driver's`;
      }
    }
    const work = (r(P.work) << 4) >>> 0;
    if (r(P.src) !== r(P.work)) return `the resizer's source ${hex8(r(P.src))} is not the codec's output ${hex8(r(P.work))} (a crop is not modelled)`;
    // a work buffer on the lab's own data (the bus DRAM outside MM's bank 0) is refused; another gets the
    // codec's picture (codecRows: A-IMGPIPE-14, the full-size decode's A-IMGPIPE-5)
    if (this.bus.dram(work)) {
      const b = this.mm_bank0?.() ?? null;
      if (!b || work < b.base || work >= b.base + b.block * b.count) return `the work buffer ${hex8(work)} is on the lab's DRAM: not modelled`;
    }
    if (r(D.out_mode) !== 0 || (r(D.out_b020) & 0x300) !== OUT_B020) return `the codec's output words +0xb000 ${hex8(r(D.out_mode))}, +0xb020 ${hex8(r(D.out_b020))}: only the direct program's 0 and 0x100 are modelled`;
    const kind = { full, nopf, pre };
    if (limit !== NO_LIMIT) {
      this.feed = { addr: r(P.stream), jpeg: new JpegStream(), kind, stops: 0 };
      return this.advanceStream();
    }
    const pic = this.decode(new JpegStream(), r(P.stream));
    return typeof pic === 'string' ? pic : this.run(pic, kind);
  }
  // The decode's run on its picture (kind: which of the decode's unit masks, start()), or the reason it is refused
  run(pic, { full, nopf, pre }) {
    const r = (o) => this.r(o), work = (r(P.work) << 4) >>> 0;
    const { width: w, height: h, components: [cy, cb, cr] } = pic, v = r(P.mode) === MODE_420 ? 2 : 1;
    const sw = r(P.src_size) & 0xffff, sh = r(P.src_size) >>> 16, odd = ((w | h) & 1) !== 0;
    if (pic.components.length !== 3 || cy.h !== 2 || cy.v !== v || [cb, cr].some((c) => c.h !== 1 || c.v !== 1)) return `the stream's sampling ${pic.components.map((c) => `${c.h}x${c.v}`)} is not ${v === 2 ? '4:2:0' : '4:2:2'}, the mode of the codec's words`;
    if (![w, w & ~1].includes(sw) || ![h, h & ~1].includes(sh) || r(P.mcu_cols) !== Math.ceil(w / 16) || r(P.mcu_rows) !== Math.ceil(h / (8 * v))) return `the stream's ${w} x ${h} against the words' size ${hex8(r(P.src_size))} and MCUs ${r(P.mcu_cols)} x ${r(P.mcu_rows)}`;
    if (v === 2) { for (const c of [cb, cr]) twoRows(c, h); }
    // the codec's rows are the stream's own, whatever part of them the resizer is told of
    const codec = this.codecRows(pic, work);
    if (typeof codec === 'string') return codec;
    if (sw !== w || sh !== h) {
      firstOf(cy, sw, sh);
      for (const c of [cb, cr]) firstOf(c, (sw + 1) >> 1, sh);
      Object.assign(pic, { width: sw, height: sh });
    }
    const why = full ? this.startFull(pic, work, codec) : this.scaled(pic, work, codec, { nopf, pre });
    if (why === null && v === 2) { this.v420_runs += 1; this.pending.rec.sampling = '4:2:0'; }
    if (why === null && odd) { this.odd_runs += 1; this.pending.rec.stream_size = [w, h]; }
    return why;
  }
  // The decode's picture (4:2:2 planes) through the reduction unit, the prefilter and the map
  scaled(pic, work, codec, { nopf, pre }) {
    const r = (o) => this.r(o);
    const { width: w, height: h, components: [cy, cb, cr] } = pic;
    // the reduction unit (A-IMGPIPE-8): the planes reduced by code + 1 per axis, the map's source the reduced picture
    const red = pre ? this.reduce(pic) : null;
    if (typeof red === 'string') return red;
    const [sw, sh] = red ? red.size : [w, h];
    const map = this.map(sw, sh, false, red ? [0, 0] : [w & 1, h & 1]);
    if (typeof map === 'string') return map;
    // A bit 8 clear: no prefilter (its words, written or not, are not the program's)
    const f = nopf ? [null, null] : this.filters();
    if (typeof f === 'string') return f;
    const [fx, fy] = f;
    // A-IMGPIPE-2: the prefilter, then linear interpolation at the mapped position
    for (const c of [cy, cb, cr]) {
      if (fx) c.samples = prefilter(c.samples, c.width, c.height, fx, true);
      if (fy) c.samples = prefilter(c.samples, c.width, c.height, fy, false);
    }
    this.runs += 1;
    if (red) this.reduced_runs += 1;
    if (red?.partial) this.partial_runs += 1;
    this.pend({ n: this.runs, t_ns: this.clock.t, stream: r(P.stream) >>> 0, bytes: pic.bytes, width: w, height: h, work, dst: map.dst, pitch: map.pitch, dst_width: map.dw, dst_height: map.dh,
      step: [map.ax, map.ay], from: [map.x0, map.y0], taps: [fx, fy], ...(red ? { reduction: red.codes, reduced: red.size } : {}) }, resample(cy.samples, cb.samples, cr.samples, sw, cb.width, map), map);
    this.pending.codec = codec;
    this.work_runs += 1;
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // A-IMGPIPE-14, A-IMGPIPE-5: the codec's picture as the view or full-size decode leaves it in its work buffer, the
  // 3074 pairs Y Cb Y Cr of the direct program (A-IMGPIPE-3) in rows +0xb010 << 4 bytes apart: {dst, pitch, rows, row,
  // out}, or why it is refused. The whole picture of the stream; of an odd width the last pair's second Y is the last
  // column's (A-IMGPIPE-21)
  codecRows(pic, work) {
    const { width: sw, height: h, components: [cy, cb, cr] } = pic, w = sw + (sw & 1), row = 2 * w, pitch = (this.r(D.out_pitch) << 4) >>> 0;
    if (pitch < row) return `the work buffer's rows of ${row} bytes at a pitch of ${pitch}`;
    if (!this.bus.span(work, (h - 1) * pitch + row)) return `the work buffer's ${h} rows of ${row} bytes from ${hex8(work)} (pitch ${pitch}) are not on the bus's memory`;
    return { dst: work, pitch, rows: h, row, out: pairRows(cy, cb, cr, sw, h) };
  }
  // The reduction unit's words and its run on the decoded planes (pic's components, reduced in place): {codes: [x, y],
  // size: [width, height] reduced, partial: a plane is no whole number of blocks}, or the reason it is refused.
  // A-IMGPIPE-8 (I): each plane's blocks of code + 1 samples per axis averaged, rounded to nearest; the size is the
  // library's own, the remainder dropped (D), and a chroma block the source fills in part the mean of what it has
  // (A-IMGPIPE-15)
  reduce(pic) {
    const r = (o) => this.r(o), v = r(PRE.codes), kx = v & 0xff, ky = (v >>> 8) & 0xff;
    if (v >>> 16 || !PRE_CODES.includes(kx) || !PRE_CODES.includes(ky) || !(kx | ky)) return `the reduction unit's codes ${hex8(v)}: not two of ${PRE_CODES}`;
    if ((r(PRE.input) & 63) !== PRE_IN || ((r(PRE.next) >>> 8) & 0xff) !== PRE_OUT || !(r(PRE.on) & 1) || r(PRE.flag) !== 0 || !(r(PRE.rsz) & PRE_RSZ)) {
      return `the reduction unit's words +0xce8 ${hex8(r(PRE.input))}, +0xcd8 ${hex8(r(PRE.next))}, +0xd00 ${hex8(r(PRE.on))}, +0xd04 ${hex8(r(PRE.flag))}, +0xb4dc ${hex8(r(PRE.rsz))}: only the first instance between the codec and the next unit is modelled`;
    }
    const fx = kx + 1, fy = ky + 1;
    const [cy] = pic.components, lw = Math.floor(cy.width / fx), h = Math.floor(cy.height / fy);
    if (!lw || !h) return `a picture of ${cy.width} x ${cy.height} is smaller than one of the reduction's ${fx} x ${fy} blocks`;
    const partial = pic.components.some((c) => c.width % fx || c.height % fy);
    reducePlanes(pic.components, fx, fy);
    return { codes: [kx, ky], size: [lw, h], partial };
  }
  // The prefilter's mode and taps, both sets alike: [x taps or null, y taps or null], or the reason they are refused
  filters() {
    const r = (o) => this.r(o);
    const pf = r(P.pf), taps = (lo, hi) => [r(lo) & 0xffff, r(lo) >>> 16, (r(hi) << 16) >> 16];
    if ([[P.pf, P.pf_b], [P.pfx, P.pfx_b], [P.pfx2, P.pfx2_b], [P.pfy, P.pfy_b], [P.pfy2, P.pfy2_b]].some(([a, b]) => r(a) !== r(b))) return 'the prefilter\'s two sets of words differ: not modelled';
    if (pf !== PF_OFF && (pf & ~3) !== PF_ON) return `the prefilter's mode ${hex8(pf)}`;
    const fx = pf & 1 ? taps(P.pfx, P.pfx2) : null, fy = pf & 2 ? taps(P.pfy, P.pfy2) : null;
    for (const f of [fx, fy]) if (f && f[0] + 2 * f[1] + 2 * f[2] !== PF_SUM) return `the prefilter's taps ${f} do not make ${PF_SUM}`;
    return [fx, fy];
  }
  // The resizer's map and the output unit's words for a source of w x h (the decode's and the memory program's): the
  // map's steps and start, the destination's address, size, format and pitch, or the reason they are refused
  // (part: the memory program's, whose request may name a part of the source: its centre anywhere, the map inside;
  // odd: 1 for an axis whose centre is the even size's, its map from half a pixel before the source: A-IMGPIPE-21;
  // output: the output unit's reader, cells() for a 4101 picture)
  map(w, h, part = false, odd = [0, 0], output = (dw, dh) => this.output(dw, dh)) {
    const r = (o) => this.r(o);
    const dw = r(P.dst_size) & 0xffff, dh = r(P.dst_size) >>> 16, ax = r(P.ax), ay = r(P.ay);
    if (!dw || !dh || (dw & 1) || r(P.dst_last) !== (((dh - 1) << 16) | (dw - 1)) >>> 0) return `the destination's size ${hex8(r(P.dst_size))} and last pixel ${hex8(r(P.dst_last))}`;
    if (r(P.axy) || r(P.ayx)) return `the map's cross terms ${hex8(r(P.axy))}, ${hex8(r(P.ayx))}: a rotation is not modelled`;
    if (r(P.ccx) !== r(P.cx) || r(P.ccy) !== r(P.cy) || r(P.cax) !== ax || r(P.cay) !== ay) return 'the chroma\'s centre or steps differ from the luma\'s: not modelled';
    const whole = r(P.cx) === (w - odd[0] - 1) << 3 && r(P.cy) === (h - odd[1] - 1) << 3;
    if ((!whole && !part) || s32(r(P.dcx)) !== -((dw - 1) << 11) || s32(r(P.dcy)) !== -((dh - 1) << 11)) {
      return `the centres ${hex8(r(P.cx))}, ${hex8(r(P.cy))}, ${hex8(r(P.dcx))}, ${hex8(r(P.dcy))} are not the source's and the destination's`;
    }
    // the first and last pixel's source positions, 1/4096 of a pixel
    const x0 = (r(P.cx) << 8) + s32(r(P.x0)), y0 = (r(P.cy) << 8) + s32(r(P.y0));
    const x1 = x0 + (dw - 1) * ax, y1 = y0 + (dh - 1) * ay;
    if (!ax || !ay || ax > 0xfffff || ay > 0xfffff || x0 < -2048 * odd[0] || y0 < -2048 * odd[1] || x1 > (w - 1) << 12 || y1 > (h - 1) << 12) return `the map ${x0 / 4096}..${x1 / 4096} x ${y0 / 4096}..${y1 / 4096} leaves the source's ${w} x ${h}`;
    const out = output(dw, dh);
    return typeof out === 'string' ? out : { ...out, ax, ay, x0, y0, x1, y1, whole };
  }
  // The output unit's words for a destination of dw x dh: its address, pitch and row bytes, or the reason they are refused
  // (and for the image format 3079 its chroma plane: c {dst, rows}); `bytes` is a row of the resampled 3074 pairs. With
  // stored false (a scaled encode in still mode, whose buffer the model writes nothing to) it need not be on the bus; a
  // direction (dir; `rounded`: A-IMGPIPE-17) dst is the turned rectangle's first row, found back from the corner
  output(dw, dh, stored = true) {
    const r = (o) => this.r(o), fmt = r(P.format) & 0x10f;
    if (fmt !== FORMAT_3074 && fmt !== FORMAT_3079 && fmt !== FORMAT_LUMA) return `the output's format word ${hex8(r(P.format))}: only the image formats 3074, 3076 and 3079 are modelled`;
    const luma = fmt === FORMAT_LUMA, named = fmt === FORMAT_3074 ? '' : ` in the image format ${luma ? 3076 : 3079}`;
    if (luma && (!this.written.has(LUMA_KIND) || r(LUMA_KIND) !== 0 || !this.written.has(DST2) || r(DST2) !== 0)) return `the luma plane's words +0x8c0 ${hex8(r(LUMA_KIND))}, +0xb574 ${hex8(r(DST2))}: only the image format 3076's 0 and 0 are modelled`;
    // A-IMGPIPE-9: the row starts x pixels on, in the image format 3076 as many bytes (I: Vintage II's texture is put down in
    // columns of 1536 at x 0, 1536 and on, X, in rows of 5248 bytes, which two bytes a pixel would leave), and in 3079 in
    // both planes
    const x = r(P.dst_x), xb = fmt === FORMAT_3074 ? 2 * x : x;
    if (x >>> 16 || (x & 1)) return `the destination's x ${hex8(x)}${named}: only an even pixel of the row is modelled`;
    const dir = r(TURN.dir), pitch = ((r(P.pitch) >>> 3) & 0x3fff) * PITCH_BYTES, bytes = dw * 2;
    if (dir > HALF || r(TURN.mirror) !== 0 || (dir && fmt !== FORMAT_3074)) return `the output's direction ${hex8(dir)} and mirror ${hex8(r(TURN.mirror))}${named}: only the turns 0 to 3 of the image format 3074 are modelled`;
    if (dir) {
      const [tw, th] = dir === HALF ? [dw, dh] : [dh, dw], end = dir === CW ? tw : dir === HALF ? x + tw : 0;
      const dst = (r(P.dst) << 4) - (dir === CW ? 0 : (th - 1) * pitch) - (end >> 4) * 32 + 2 * x >>> 0, used = 2 * tw;
      if (tw & 1) return `the turned picture's ${tw} x ${th}: an odd width in pixel pairs is not modelled`;
      if (pitch < used + 2 * x) return `turned rows of ${used} bytes${x ? ` from pixel ${x}` : ''} at a pitch of ${pitch}`;
      if (!this.bus.span(dst, (th - 1) * pitch + used)) return `the turned destination's ${th} rows of ${used} bytes from ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
      return { dw, dh, dst, pitch, bytes, x, dir, rounded: (end & 15) !== 0 || (dir === HALF && x !== 0) };
    }
    const dst = ((r(P.dst) << 4) + xb) >>> 0;
    // the bytes a row of a plane takes: 3074's pairs, 3076's and 3079's luma (and 3079's chroma's Cb Cr pairs) a byte a pixel
    const used = fmt === FORMAT_3074 ? bytes : dw;
    const fits = (a, rows) => { const last = a + (rows - 1) * pitch; return this.bus.span(a, used) && this.bus.span(last, used) && this.bus.span(a, last + used - a); };
    if (pitch < used + xb) return `rows of ${used} bytes${x ? ` from pixel ${x}` : ''} at a pitch of ${pitch}`;
    if (stored && !fits(dst, dh)) return `the destination's ${dh} rows of ${used} bytes from ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
    if (fmt === FORMAT_3074) return { dw, dh, dst, pitch, bytes, x };
    if (luma) return { dw, dh, dst, pitch, bytes, luma };
    if (!this.written.has(DST2)) return 'the image format 3079\'s chroma plane +0xb574 not written since the last run';
    const c = { dst: ((r(DST2) << 4) + xb) >>> 0, rows: (dh + 1) >> 1 };
    if (!fits(c.dst, c.rows)) return `the chroma plane's ${c.rows} rows of ${used} bytes from ${hex8(c.dst)} (pitch ${pitch}) are not on the bus's memory`;
    if (c.dst < dst + dh * pitch && dst < c.dst + c.rows * pitch) return `the chroma plane ${hex8(c.dst)} overlaps the luma plane ${hex8(dst)}`;
    return { dw, dh, dst, pitch, bytes, c, x };
  }
  // The run's writes for the resampled 3074 rows `out` (bytes a row): as they are for 3074, or turned (the record's
  // dst_width and dst_height are then the picture's as it lies in memory); for 3079 the luma plane
  // and the chroma plane, A-IMGPIPE-7 (I): each chroma row the Cb Cr pairs of the destination's even row (Cb first, as
  // in 3074's pairs); for 3076 the luma plane alone (A-IMGPIPE-22)
  pend(rec, out, map) {
    if (map.x) { rec.dst_x = map.x; this.offset_runs += 1; }
    if (map.dir) {
      const t = turn(out, map.dw, map.dh, map.dir);
      Object.assign(rec, { turn: map.dir, dst_width: t.w, dst_height: t.h });
      this.turned_runs += 1;
      if (map.rounded) this.rounded_runs += 1;
      this.pending = { rec, out: t.out, row: 2 * t.w };
      return;
    }
    if (!map.c && !map.luma) { this.pending = { rec, out, row: map.bytes }; return; }
    const { dw, dh, bytes, c } = map, y = new Uint8Array(dw * dh);
    for (let j = 0; j < dh; j++) for (let x = 0; x < dw; x++) y[j * dw + x] = out[j * bytes + 2 * x];
    if (map.luma) {
      rec.format = 3076;
      this.luma_runs += 1;
      this.pending = { rec, out: y, row: dw };
      return;
    }
    const uv = new Uint8Array(dw * c.rows);
    for (let j = 0; j < c.rows; j++) for (let x = 0; x < dw; x += 2) {
      const o = 2 * j * bytes + 2 * x;
      uv[j * dw + x] = out[o + 1]; uv[j * dw + x + 1] = out[o + 3];
    }
    Object.assign(rec, { format: 3079, dst2: c.dst });
    this.planar_runs += 1;
    this.pending = { rec, out: y, row: dw, c: { dst: c.dst, rows: c.rows, out: uv } };
  }
  // The map of a program without the map unit (A-IMGPIPE-6: the source 1:1 from its first pixel) and the output unit's
  // words for a destination of dw x dh, or the reason they are refused
  unmapped(dw, dh, what, output = (w, h) => this.output(w, h)) {
    const r = (o) => this.r(o);
    if (s32(r(P.dcx)) !== -((dw - 1) << 11) || s32(r(P.dcy)) !== -((dh - 1) << 11)) return `the ${what}'s centres ${hex8(r(P.dcx))}, ${hex8(r(P.dcy))} are not the destination's`;
    const out = output(dw, dh);
    return typeof out === 'string' ? out : { ...out, ax: 4096, ay: 4096, x0: 0, y0: 0, x1: (dw - 1) << 12, y1: (dh - 1) << 12 };
  }
  // the memory program's without the map, from a source buffer of w x h
  copyMap(w, h, output) {
    const r = (o) => this.r(o), dw = r(P.dst_size) & 0xffff, dh = r(P.dst_size) >>> 16;
    if (!dw || !dh || (dw & 1) || dw > w || dh > h || r(P.dst_last) !== (((dh - 1) << 16) | (dw - 1)) >>> 0) return `the copy's destination ${hex8(r(P.dst_size))} / ${hex8(r(P.dst_last))} against the source's ${w} x ${h}`;
    const map = this.unmapped(dw, dh, 'copy', output);
    return typeof map === 'string' ? map : { ...map, whole: dw === w && dh === h };
  }
  // The full-size decode (docs/hle-gaps/4.3.md 4.3.38; the unit masks A 0x80001, B 0x100001, C 0x107: neither the
  // prefilter nor the map): the resizer's destination is the source's size and its centres the destination's, and the
  // codec's picture reaches it pixel for pixel (A-IMGPIPE-6: with the map unit off the resizer passes its source 1:1;
  // +0xb514 / +0xb518 hold the view's start, which the set-up writes again from the image, X, and are not used)
  startFull(pic, work, codec) {
    const r = (o) => this.r(o);
    const { width: w, height: h, components: [cy, cb, cr] } = pic;
    const dw = r(P.dst_size) & 0xffff, dh = r(P.dst_size) >>> 16;
    // (of an odd size the last pixel's word may be the even size's, X: 1000 x 667 with 665; A-IMGPIPE-21)
    const last = r(P.dst_last), ends = (v, n) => v === n - 1 || v === (n & ~1) - 1;
    if (dw !== w || dh !== h || !ends(last & 0xffff, w) || !ends(last >>> 16, h)) return `the full-size decode's destination ${hex8(r(P.dst_size))} / ${hex8(r(P.dst_last))} is not the source's ${w} x ${h}`;
    const map = this.unmapped(w, h, 'full-size decode');
    if (typeof map === 'string') return map;
    this.runs += 1;
    this.full_runs += 1;
    this.pend({ n: this.runs, t_ns: this.clock.t, full: true, stream: r(P.stream) >>> 0, bytes: pic.bytes, width: w, height: h, work, dst: map.dst, pitch: map.pitch, dst_width: w, dst_height: h,
      step: [4096, 4096], from: [0, 0], taps: [null, null] }, resample(cy.samples, cb.samples, cr.samples, w, cb.width, map), map);
    this.pending.codec = codec;
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // The memory program's go (0x5048198b with the mask C 0: no codec; the job's byte +182 0, so +0x220 = 1 at
  // 0x50481b83, and +0x0f4 = 0, a3 set only with the codec's start): the input unit reads a picture of the image format
  // 3074 (or 3079, A-IMGPIPE-25) from memory and the resizer scales it into the destination (A-IMGPIPE-4). coded: the
  // scaled encode's half (startEncode checked its go)
  startMemory(coded = false) {
    const r = (o) => this.r(o);
    const bad = coded ? [] : MEM_GO.filter(([o, v]) => !this.written.has(o) || r(o) !== v);
    if (bad.length || (!coded && this.written.has(0x0c8))) return `the memory program's go ${bad.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}${this.written.has(0x0c8) ? ', +0xc8 written' : ''}: only 0x5048198b's go without the codec is modelled`;
    if (this.started && !coded) return 'the codec\'s start in a program without the codec';
    const pfon = (r(0x004) & MEM_PF) !== 0, pre = r(0x014) === MEM_B[1], copy = r(0x004) === MEM_A_FULL;
    const need = [...MEM_NEED.filter((o) => !(copy && MAP_PF.has(o))), ...(pfon ? MEM_PF_NEED : []), ...(pre ? Object.values(PRE) : [])].filter((o) => !this.written.has(o));
    if (need.length) return `the memory program's ${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const planar = !coded && PLANAR_INPUT.every(([o, v]) => r(o) === v);
    // one plane of a byte a pixel copied to one (the texture program's input unit without the stages; X: Vintage II's
    // texture, 1536 x 1536 from the flash, on E143), A-IMGPIPE-22
    const plane = !coded && copy && (r(P.format) & 0x10f) === FORMAT_LUMA && TEX_INPUT.every(([o, v]) => r(o) === v);
    const ibad = planar || plane ? [] : MEM_INPUT.filter(([o, v]) => r(o) !== v);
    if (ibad.length) return `the input unit's ${ibad.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}: only a picture of the image format 3074 or 3079 from memory, or 3076's one plane copied to one, is modelled`;
    const w = r(P.src_size) & 0xffff, h = r(P.src_size) >>> 16, ppx = ((r(MEM_PITCH) >>> 3) & 0x3fff) * (planar || plane ? PITCH_BYTES : PITCH_UNIT), src = (r(P.src) << 4) >>> 0;
    if (!w || !h || (w & 1) || ppx < w || (planar && (h & 1))) return `the source's ${w} x ${h} at a pitch of ${ppx} pixels`;
    if (planar ? r(MEM_HALF) < (ppx * h) >>> 4 : r(MEM_HALF) !== (plane ? 0 : (ppx * h) >>> 4)) return `the source's +0xb554 ${hex8(r(MEM_HALF))} is not its pitch times its height / 16 (${hex8((ppx * h) >>> 4)})${planar ? ' or more' : ''}`;
    const spitch = planar || plane ? ppx : ppx * 2, sbytes = planar || plane ? w : w * 2, src2 = planar ? (src + (r(MEM_HALF) << 4)) >>> 0 : null;
    if (planar && !this.bus.span(src2, (h / 2 - 1) * spitch + w)) return `the source's ${h / 2} chroma rows of ${w} bytes from ${hex8(src2)} (pitch ${spitch}) are not on the bus's memory`;
    if (!this.bus.span(src, (h - 1) * spitch + sbytes)) return `the source's ${h} rows of ${sbytes} bytes from ${hex8(src)} (pitch ${spitch}) are not on the bus's memory`;
    // (a still's codec buffer, E143 0xfacc8b80, 0x5054bdf4, is not on the bus: the codec's picture stays inside the model)
    const output = (dw, dh) => this.output(dw, dh, !(coded && this.still));
    // the map; with the reduction unit its source is the reduced picture, so it is read below, and a part of a source
    // that is reduced is refused there (none seen)
    let map = pre ? null : copy ? this.copyMap(w, h, output) : this.map(w, h, true, [0, 0], output);
    if (typeof map === 'string') return map;
    // A bit 8: the prefilter, as in the decode (A-IMGPIPE-2)
    const f = pfon ? this.filters() : [null, null];
    if (typeof f === 'string') return f;
    const [fx, fy] = f, whole = pre || map.whole;
    // the samples the run reads: the whole source for the reduction unit, else the pixel pairs and rows from the first
    // position's to the last one's right and lower neighbours, with the prefilter two more samples of each plane on
    // every side (its outer taps' reach), as far as the source goes: the prefilter runs over the source, not the part
    const m = fx || fy ? 2 : 0;
    const c0 = pre ? 0 : 2 * Math.max(0, (map.x0 >>> 13) - m), r0 = pre ? 0 : Math.max(0, (map.y0 >>> 12) - m);
    const pw = pre ? w : Math.min(w, 2 * ((map.x1 >>> 13) + 2 + m)) - c0, ph = pre ? h : Math.min(h, (map.y1 >>> 12) + 2 + m) - r0;
    // the 3074 pairs Y Cb Y Cr, or the 3079 planes, into planes at their own resolution
    let cw = pw >> 1, [sy, sb, sr] = plane ? this.plane(src, spitch, w, h) : planar ? this.planes(src, src2, spitch, c0, r0, pw, ph) : this.pairs(src + r0 * spitch + 2 * c0, spitch, pw, ph);
    // the reduction unit (A-IMGPIPE-8), the map's source the reduced picture, as in the decode
    const pic = { components: [[pw, sy], [cw, sb], [cw, sr]].map(([width, samples]) => ({ width, height: ph, samples })) };
    const red = pre ? this.reduce(pic) : null;
    if (typeof red === 'string') return red;
    const [rw, rh] = red ? red.size : [pw, ph];
    if (red) {
      [sy, sb, sr] = pic.components.map((c) => c.samples); cw = pic.components[1].width;
      // a picture of an odd width lies in pairs, a column more than it has, and the map is the picture's own: a
      // reduced column less where that column completes a block (X: 1023 x 683 by 4, 255 of 256; A-IMGPIPE-21)
      const own = Math.floor((w - 1) / (red.codes[0] + 1));
      map = this.map(own > 0 && r(P.cx) === (own - 1) << 3 ? own : rw, rh, false, [0, 0], output);
      if (typeof map === 'string') return map;
    }
    const at = { ...map, x0: map.x0 - c0 * 4096, y0: map.y0 - r0 * 4096 };
    if (fx) { sy = prefilter(sy, rw, rh, fx, true); sb = prefilter(sb, cw, rh, fx, true); sr = prefilter(sr, cw, rh, fx, true); }
    if (fy) { sy = prefilter(sy, rw, rh, fy, false); sb = prefilter(sb, cw, rh, fy, false); sr = prefilter(sr, cw, rh, fy, false); }
    if (!whole) this.part_runs += 1;
    this.runs += 1;
    this.memory_runs += 1;
    if (copy) this.copy_runs += 1;
    if (planar) this.planar_sources += 1;
    if (red) this.reduced_runs += 1;
    if (red?.partial) this.partial_runs += 1;
    this.pend({ n: this.runs, t_ns: this.clock.t, memory: true, ...(copy ? { full: true } : {}), ...(planar ? { src_format: 3079, src2 } : plane ? { src_format: 3076 } : {}), src, src_pitch: spitch, width: w, height: h, work: null, dst: map.dst, pitch: map.pitch, dst_width: map.dw, dst_height: map.dh,
      step: [map.ax, map.ay], from: [map.x0, map.y0], taps: [fx, fy], ...(red ? { reduction: red.codes, reduced: red.size } : {}), ...(whole ? {} : { part: true }) }, resample(sy, sb, sr, rw, cw, at), map);
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // A raw program's go (imgraw.mjs, the request kinds 1, 2 and 11; docs/hle-gaps/4.3.md 4.3.89, 4.3.108): the memory
  // program's go words
  startRaw(kind) {
    const r = (o) => this.r(o), pair = this.rawPair(), bad = MEM_GO.filter(([o, v]) => !this.written.has(o) || r(o) !== (pair && o === 0x034 ? RAW_PAIR_B : v));
    if (bad.length || this.written.has(0x0c8)) return `the raw program's go ${bad.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}${this.written.has(0x0c8) ? ', +0xc8 written' : ''}: only 0x5048198b's go without the codec is modelled`;
    if (this.started) return 'the codec\'s start in a program without the codec';
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const run = rawProgram(this, kind, pair);
    if (typeof run === 'string') return run;
    this.runs += 1;
    if (kind === 2) this.dark_runs += 1; else this.raw_runs += 1;
    this.pending = { ...run, rec: { n: this.runs, t_ns: this.clock.t, ...run.rec } };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // a 3074 picture's pairs Y Cb Y Cr in memory as its planes [Y, Cb, Cr], the chroma's of half the width
  pairs(at, pitch, w, h) { return pairPlanes(this.bus, at, pitch, w, h); }
  // the part of w x h from (x0, y0) of a 3079 picture in memory (luma at y, the Cb Cr pairs at c, one pitch) as the planes
  // of a 4:2:2 picture, each chroma row for its two luma rows (A-IMGPIPE-25)
  planes(y, c, pitch, x0, y0, w, h) {
    const cw = w >> 1, row = new Uint8Array(w), sy = new Uint8Array(w * h), sb = new Uint8Array(cw * h), sr = new Uint8Array(cw * h);
    for (let j = 0; j < h; j++) {
      this.bus.read(y + (y0 + j) * pitch + x0, row);
      sy.set(row, j * w);
      this.bus.read(c + ((y0 + j) >> 1) * pitch + x0, row);
      for (let i = 0; i < cw; i++) { sb[j * cw + i] = row[2 * i]; sr[j * cw + i] = row[2 * i + 1]; }
    }
    return [sy, sb, sr];
  }
  // one plane of a byte a pixel in memory, with no chroma
  plane(src, pitch, w, h) {
    const sy = new Uint8Array(w * h), row = new Uint8Array(w);
    for (let y = 0; y < h; y++) { this.bus.read(src + y * pitch, row); sy.set(row, y * w); }
    return [sy, new Uint8Array((w >> 1) * h).fill(128), new Uint8Array((w >> 1) * h).fill(128)];
  }
  // what every program of Shadow Adj needs of its go and its set-up: the go's words (go), the words `need` written, the
  // resizer's end enabled and the words `fixed` with the values the driver gives them; the reason it is refused, or null
  shadowWords(what, go, need, fixed) {
    const r = (o) => this.r(o), at = (o) => `+0x${o.toString(16)} ${hex8(r(o))}`, named = `Shadow Adj's ${what}`;
    const bad = go.filter(([o, v]) => !this.written.has(o) || r(o) !== v);
    if (bad.length || this.written.has(0x0c8)) return `${named}: the go's ${bad.map(([o]) => at(o)).join(', ')}${this.written.has(0x0c8) ? ', +0xc8 written' : ''}: only 0x5048198b's go without the codec is modelled`;
    if (this.started) return `${named}: the codec's start in a program without the codec`;
    const miss = [...need, RSZ_ENABLE, ...fixed.map(([o]) => o)].filter((o) => !this.written.has(o));
    if (miss.length) return `${named}: ${miss.slice(0, 8).map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return `${named}: the resizer's end is not enabled (+0xb478 bit 0)`;
    const other = fixed.filter(([o, v]) => r(o) !== v);
    return other.length ? `${named}: ${other.slice(0, 8).map(([o]) => at(o)).join(', ')}: not the words the driver writes for it` : null;
  }
  // the 3074 source of Shadow Adj's requests 1, 3 and 5: {src, pitch, w, h}, or the reason it is refused
  shadowSource(what) {
    const r = (o) => this.r(o), w = r(P.src_size) & 0xffff, h = r(P.src_size) >>> 16, ppx = ((r(MEM_PITCH) >>> 3) & 0x3fff) * PITCH_UNIT, src = (r(P.src) << 4) >>> 0, pitch = 2 * ppx;
    if (!w || !h || (w & 1) || ppx < w || r(MEM_HALF) !== (ppx * h) >>> 4) return `Shadow Adj's ${what}: the source ${w} x ${h} at a pitch of ${ppx} pixels, +0xb554 ${hex8(r(MEM_HALF))}`;
    if (!this.bus.span(src, (h - 1) * pitch + 2 * w)) return `Shadow Adj's ${what}: the source's ${h} rows of ${2 * w} bytes from ${hex8(src)} (pitch ${pitch}) are not on the bus's memory`;
    return { src, pitch, w, h };
  }
  // the output unit's words for a 4101 picture of cw x ch cells: its address and pitch, or the reason they are refused
  cells(cw, ch) {
    const r = (o) => this.r(o), dst = (r(P.dst) << 4) >>> 0, pitch = ((r(P.pitch) >>> 3) & 0x3fff) * PITCH_BYTES, row = CELL_BYTES * cw;
    if (r(P.dst_x) || r(TURN.dir) || r(TURN.mirror)) return `the destination's x ${hex8(r(P.dst_x))}, direction ${hex8(r(TURN.dir))} and mirror ${hex8(r(TURN.mirror))} in the image format 4101: not modelled`;
    if (!cw || !ch || pitch < row) return `${ch} rows of ${cw} cells at a pitch of ${pitch} bytes in the image format 4101`;
    if (!this.bus.span(dst, (ch - 1) * pitch + row)) return `the 4101 destination's ${ch} rows of ${row} bytes from ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
    return { dw: cw, dh: ch, dst, pitch, bytes: row };
  }
  // Shadow Adj's requests 1 and 3 (above): the means over square blocks of a centred rectangle of whole blocks, one
  // 4101 cell a block (A-IMGPIPE-23, A-IMGPIPE-24)
  startMeans() {
    const r = (o) => this.r(o), what = 'block means';
    const why = this.shadowWords(what, MEM_GO, [...MEM_NEED, PRE.codes, CELLS], [...MEM_INPUT, ...MEANS_CHAIN]);
    if (why) return why;
    const s = this.shadowSource(what), code = r(PRE.codes) & 0xff, n = code + 1, cw = r(CELLS) & 0xffff, ch = r(CELLS) >>> 16;
    if (typeof s === 'string') return s;
    if (!MEAN_CODES.includes(code) || r(PRE.codes) !== (code << 8 | code)) return `Shadow Adj's block means: the codes ${hex8(r(PRE.codes))}: only the square blocks of 4, 8, 16 and 32 the driver picks are modelled`;
    if (r(P.dst_size) !== ((ch * n) << 16 | (cw * n)) >>> 0) return `Shadow Adj's block means: ${cw} x ${ch} cells of ${n} x ${n} against the resizer's ${hex8(r(P.dst_size))}`;
    const map = this.map(s.w, s.h, true, [0, 0], () => this.cells(cw, ch));
    if (typeof map === 'string') return map;
    // (the driver's rectangle lies centred in the source, so its start is half the even remainder: whole; an odd x would
    // put a block's edge between the two pixels of a pair)
    if (map.ax !== 4096 || map.ay !== 4096 || (map.x0 & 0x1fff) || (map.y0 & 0xfff)) return `Shadow Adj's block means: the steps ${hex8(map.ax)}, ${hex8(map.ay)} from ${map.x0 / 4096}, ${map.y0 / 4096}: only whole rows from an even pixel, 1:1, are modelled`;
    const x0 = map.x0 >>> 12, y0 = map.y0 >>> 12, w = cw * n, planes = this.pairs(s.src + y0 * s.pitch + 2 * x0, s.pitch, w, ch * n), out = new Uint8Array(map.bytes * ch);
    for (const [k, plane] of planes.entries()) {
      const pw = k ? w >> 1 : w, bw = k ? n >> 1 : n, all = bw * n;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        let sum = 0;
        for (let j = 0; j < n; j++) for (let i = 0, o = (y * n + j) * pw + x * bw; i < bw; i++) sum += plane[o + i];
        out[y * map.bytes + CELL_BYTES * x + k] = Math.floor((sum + (all >> 1)) / all);
      }
    }
    this.means_runs += 1;
    return this.shadowRun({ means: n, src: s.src, src_pitch: s.pitch, width: s.w, height: s.h, from: [map.x0, map.y0] }, map, out);
  }
  // Shadow Adj's request 2 (above): a 4101 picture scaled into another, each of its planes as the memory program does a
  // luma plane (A-IMGPIPE-2)
  startCells() {
    const r = (o) => this.r(o), what = 'scaled block means', a = r(0x004), copy = a === MEM_A_FULL, pf = (a & MEM_PF) !== 0;
    const why = this.shadowWords(what, MEM_GO, [...MEM_NEED.filter((o) => !(copy && MAP_PF.has(o))), ...(pf ? MEM_PF_NEED : [])], [...CELL_INPUT, [MEM_HALF, 0]]);
    if (why) return why;
    const w = r(P.src_size) & 0xffff, h = r(P.src_size) >>> 16, pitch = ((r(MEM_PITCH) >>> 3) & 0x3fff) * PITCH_BYTES, src = (r(P.src) << 4) >>> 0, row = CELL_BYTES * w;
    if (!w || !h || pitch < row) return `Shadow Adj's scaled block means: the source ${w} x ${h} at a pitch of ${pitch} bytes`;
    if (!this.bus.span(src, (h - 1) * pitch + row)) return `Shadow Adj's scaled block means: the source's ${h} rows of ${row} bytes from ${hex8(src)} (pitch ${pitch}) are not on the bus's memory`;
    const cells = (dw, dh) => this.cells(dw, dh), map = copy ? this.copyMap(w, h, cells) : this.map(w, h, false, [w & 1, h & 1], cells);
    if (typeof map === 'string') return map;
    const f = pf ? this.filters() : [null, null];
    if (typeof f === 'string') return f;
    const bytes = new Uint8Array(row), planes = [0, 1, 2].map(() => new Uint8Array(w * h));
    for (let y = 0; y < h; y++) {
      this.bus.read(src + y * pitch, bytes);
      for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) planes[k][y * w + x] = bytes[CELL_BYTES * x + k];
    }
    const filtered = planes.map((p) => [[f[0], true], [f[1], false]].reduce((q, [taps, along]) => (taps ? prefilter(q, w, h, taps, along) : q), p));
    this.cells_runs += 1;
    if ((w | h) & 1) this.odd_runs += 1;
    return this.shadowRun({ cells: true, src, src_pitch: pitch, width: w, height: h, step: [map.ax, map.ay], from: [map.x0, map.y0], taps: f }, map, resampleCells(filtered, w, map));
  }
  // S-SATMAP, Shadow Adj's request 5 (above): its words checked against what was read of them and against the unit's
  // last run, then the source copied unchanged: the tone correction is not applied, and it is said
  startSat() {
    const r = (o) => this.r(o), at = (o) => `+0x${o.toString(16)} ${hex8(r(o))}`, what = 'last request (S-SATMAP)', name = `Shadow Adj's ${what}`;
    const page = [...this.written].filter((o) => o >= TEX_PAGE[0] && o < TEX_PAGE[1]), own = new Set([...STAGE_WORDS, ...SAT_FIXED.map(([o]) => o), ...Object.values(SAT)]);
    // (the chroma control off keeps an earlier Sepia's pair in its other words, X: they are written, and any)
    const stages = STAGE_WORDS.filter((o) => !CHROMA.slice(1).includes(o)).map((o) => [o, o === O_AT ? SAT_FORM : MATRIX.includes(o) ? (o === MATRIX[1] || o === MATRIX[3] ? 0 : MATRIX_ONE) : STAGE_OFF.get(o) ?? 0]);
    const need = [P.src, P.src_size, P.dcx, P.dcy, P.dst_size, P.dst_last, P.dst, P.dst_x, P.format, P.pitch, MEM_PITCH, MEM_HALF, ...CHROMA.slice(1), ...Object.values(SAT), ...SAT_TABLES.flatMap(([lo, hi]) => words(lo, (hi - lo) / 4))];
    const why = this.shadowWords(what, SAT_GO, need, [...MEM_INPUT, ...COLOUR_CHAIN, ...stages, ...SAT_FIXED]);
    if (why) return why;
    const more = page.filter((o) => !own.has(o));
    if (more.length) return `${name}: the stage words ${more.slice(0, 8).map(at).join(', ')}: not among those the driver writes for it`;
    const s = this.shadowSource(what);
    if (typeof s === 'string') return s;
    const { w, h } = s;
    if (r(P.dst_size) !== r(P.src_size) || r(P.dst_last) !== (((h - 1) << 16) | (w - 1)) >>> 0 || s32(r(P.dcx)) !== -((w - 1) << 11) || s32(r(P.dcy)) !== -((h - 1) << 11)) {
      return `${name}: the destination ${hex8(r(P.dst_size))} / ${hex8(r(P.dst_last))}, ${hex8(r(P.dcx))}, ${hex8(r(P.dcy))} is not its source's ${w} x ${h}`;
    }
    // the maps: the unit's last run's, in place, size, pitch, curve and result word
    const run = this.sat?.last() ?? null;
    if (run === null || this.sat.busy()) return `${name}: no finished run of the unit at 0x9c500000 made its maps`;
    const size = (m) => (m.height << 16 | m.width) >>> 0, { map1, map2 } = run;
    const given = [[SAT.at1, map1.at >>> 4], [SAT.pitch1, map1.pitch / MAP_PITCH], [SAT.size1, size(map1)], [SAT.at2, map2.at >>> 4], [SAT.pitch2, map2.pitch / MAP_PITCH], [SAT.size2, size(map2)],
      [SAT.ab, run.curve[0]], [SAT.c, (SAT_CURVE << 16 | run.curve[1]) >>> 0], [SAT.word, run.result]].filter(([o, v]) => r(o) !== v);
    if (given.length) return `${name}: ${given.map(([o, v]) => `${at(o)} against ${hex8(v)}`).join(', ')} of the unit's last run`;
    // their geometry over the picture
    const lg = r(SAT.log2);
    if (lg < 2 || lg > 5) return `${name}: ${at(SAT.log2)}: blocks of 4 to 32 are the driver's`;
    const step = (mw, n) => Math.trunc(((mw - 1) << 13) / (n - 1)), sx = step(map1.width, w), sy = step(map1.height, h);
    const first1 = (mw, n, st) => (((mw - 1) << 12) - ((n - 1) * st >>> 1)) >>> 0, first2 = (mw, n) => (((mw - 1) << 4) - (((n - 1) << (5 - lg)) >> 1)) >>> 0;
    const placed = [[SAT.size2, ((h >> lg) << 16 | w >> lg) >>> 0], [SAT.step1, (sy << 16 | sx) >>> 0], [SAT.x1, first1(map1.width, w, sx)], [SAT.y1, first1(map1.height, h, sy)], [SAT.x2, first2(map2.width, w)], [SAT.y2, first2(map2.height, h)]].filter(([o, v]) => r(o) !== v);
    if (placed.length) return `${name}: ${placed.map(([o, v]) => `${at(o)} against ${hex8(v)}`).join(', ')} for maps of ${map1.width} x ${map1.height} and ${map2.width} x ${map2.height} over ${w} x ${h}`;
    const map = this.output(w, h);
    if (typeof map === 'string') return map;
    if (map.c || map.luma || map.dir) return `${name}: only a straight 3074 destination is modelled`;
    const out = new Uint8Array(map.bytes * h), row = new Uint8Array(map.bytes);
    for (let y = 0; y < h; y++) { this.bus.read(s.src + y * s.pitch, row); out.set(row, y * map.bytes); }
    this.sat_runs += 1;
    this.m.stderr(`om-emu: om1.imgpipe S-SATMAP: Shadow Adj's ${w} x ${h} picture at ${hex8(map.dst)} is its source unchanged: the tone correction (strength ${r(SAT.strength) & 0xff}) is not applied`);
    return this.shadowRun({ sat: true, src: s.src, src_pitch: s.pitch, width: w, height: h, unit_run: run.n, strength: r(SAT.strength) & 0xff }, map, out);
  }
  // a run of Shadow Adj's: its rows (map.bytes each) written and the resizer's end raised RUN_NS on (A-IMGPIPE-1)
  shadowRun(rec, map, out) {
    this.runs += 1;
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, shadow: true, work: null, dst: map.dst, pitch: map.pitch, dst_width: map.dw, dst_height: map.dh, ...rec }, out, row: map.bytes };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // S-HANDLUMA: that job's go, its last word's value given: the words checked, nothing computed, the end raised after
  // A-IMGPIPE-1's time. null, or why it does not run
  startLuma(value) {
    const J = this.lumaJob(), bad = LUMA_GO.filter(([o, v]) => !this.written.has(o) || this.r(o) !== v).map(([o]) => `+0x${o.toString(16)} ${hex8(this.r(o))}`);
    if (J.skip) return J.skip;
    if (bad.length || value !== 0) return `its go ${bad.join(', ')}, the last word ${hex8(value)}: not the read job's`;
    if (this.busy()) return 'a start while a run is in progress';
    this.runs += 1;
    this.hand_luma_runs += 1;
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, luma: true, ...J }, out: null, row: 0 };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // S-PIPETEX: the texture program's go (the memory program's, with the mask A 0x80041): its words checked, nothing
  // computed (what the stages' unit makes of the source is not read), the end raised after A-IMGPIPE-1's time
  startTexture() {
    const r = (o) => this.r(o);
    const bad = MEM_GO.filter(([o, v]) => !this.written.has(o) || r(o) !== v);
    if (bad.length || this.written.has(0x0c8)) return `the texture program's go ${bad.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}${this.written.has(0x0c8) ? ', +0xc8 written' : ''}: only 0x5048198b's go without the codec is modelled`;
    if (this.started) return 'the codec\'s start in a program without the codec';
    const need = TEX_NEED.filter((o) => !this.written.has(o));
    if (need.length) return `the texture program's ${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const ibad = TEX_INPUT.filter(([o, v]) => r(o) !== v);
    if (ibad.length) return `the texture program's input unit ${ibad.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}: only the texture build's words are modelled`;
    const w = r(P.src_size) & 0xffff, h = r(P.src_size) >>> 16, spitch = ((r(MEM_PITCH) >>> 3) & 0x3fff) * TEX_PITCH_BYTES, src = (r(P.src) << 4) >>> 0;
    if (!w || !h || spitch < w) return `the texture's source ${w} x ${h} at a pitch of ${spitch} bytes`;
    if (r(P.dst_size) !== r(P.src_size)) return `the texture's destination ${hex8(r(P.dst_size))} is not its source's size ${hex8(r(P.src_size))} (no map: a scale is not modelled)`;
    if (!this.bus.span(src, (h - 1) * spitch + w)) return `the texture's source's ${h} rows of ${w} bytes from ${hex8(src)} (pitch ${spitch}) are not on the bus's memory`;
    const fmt = r(P.format) & 0x10f;
    if (fmt !== FORMAT_3074) return `the texture's output format word ${hex8(r(P.format))}: only the image format 3074 is modelled`;
    if (r(P.dst_last) !== (((h - 1) << 16) | (w - 1)) >>> 0) return `the texture's last pixel ${hex8(r(P.dst_last))}`;
    // the destination is not written, so it need not be on the bus's backed ranges (X: it is, in REC's work pool; E147's
    // is 0x4dfd4400)
    const dst = (r(P.dst) << 4) >>> 0, pitch = ((r(P.pitch) >>> 3) & 0x3fff) * PITCH_BYTES;
    if (pitch < 2 * w) return `the texture's rows of ${2 * w} bytes at a pitch of ${pitch}`;
    this.runs += 1;
    this.texture_runs += 1;
    // no rows: the destination keeps its bytes
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, texture: true, src, src_pitch: spitch, width: w, height: h, work: null, dst, pitch, dst_width: w, dst_height: h, o80: r(TEX_PAGE[0] + 0x80) >>> 0 }, out: null, row: 0 };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // S-PIPETEX: i-Enhance's picture of the raw thumbnail (SMALL_A): its words checked, nothing computed, the end raised as
  // the texture's. The destination keeps its bytes, so what the camera reads of the scene there is not the scene
  startSmall() {
    const r = (o) => this.r(o), at = (o) => `+0x${o.toString(16)} ${hex8(r(o))}`;
    const bad = [[0x014, MEM_B[0]], [0x01c, 0], ...MEM_GO, ...SMALL_INPUT].filter(([o, v]) => !this.written.has(o) || r(o) !== v).map(([o]) => at(o));
    if (bad.length || this.written.has(0x0c8) || this.started) return `${bad.join(', ')}${this.written.has(0x0c8) || this.started ? ' the codec\'s start' : ''}: only the words of the picture mode's own request are modelled`;
    const need = TEX_NEED.filter((o) => !this.written.has(o));
    if (need.length) return `${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const [w, h, dw, dh] = [P.src_size, P.dst_size].flatMap((o) => [r(o) & 0xffff, r(o) >>> 16]), dst = (r(P.dst) << 4) >>> 0, src = (r(P.src) << 4) >>> 0;
    const pitch = ((r(P.pitch) >>> 3) & 0x3fff) * PITCH_BYTES;
    if (!w || !h || !dw || !dh || (r(P.format) & 0x10f) !== FORMAT_3074 || pitch < 2 * dw) return `${w} x ${h} to ${dw} x ${dh} at a pitch of ${pitch}, ${at(P.format)}`;
    if (!this.bus.span(dst, (dh - 1) * pitch + 2 * dw)) return `the destination's ${dh} rows from ${hex8(dst)} are not on the bus's memory`;
    this.runs += 1;
    this.texture_runs += 1;
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, small: true, src, width: w, height: h, work: null, dst, pitch, dst_width: dw, dst_height: dh }, out: null, row: 0 };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // The colour program's go (above; the memory program's, with the mask A 0x80041 and the memory program's input unit):
  // the 3074 source 1:1 into the destination, its chroma replaced (A-IMGPIPE-18) or put through the matrix (A-IMGPIPE-19)
  startColour() {
    const r = (o) => this.r(o), at = (o) => `+0x${o.toString(16)} ${hex8(r(o))}`;
    const bad = MEM_GO.filter(([o, v]) => !this.written.has(o) || r(o) !== v);
    if (bad.length || this.written.has(0x0c8)) return `the colour program's go ${bad.map(([o]) => at(o)).join(', ')}${this.written.has(0x0c8) ? ', +0xc8 written' : ''}: only 0x5048198b's go without the codec is modelled`;
    if (this.started) return 'the codec\'s start in a program without the codec';
    const need = COLOUR_NEED.filter((o) => !this.written.has(o));
    if (need.length) return `the colour program's ${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const ibad = [...MEM_INPUT, ...COLOUR_CHAIN].filter(([o, v]) => r(o) !== v);
    if (ibad.length) return `the colour program's input unit and chain ${ibad.map(([o]) => at(o)).join(', ')}: only a 3074 picture from memory through the stages is modelled`;
    // every stage but the chroma control and the matrix off (A-IMGPIPE-18)
    const own = [...CHROMA, ...MATRIX], page = [...this.written].filter((o) => o >= TEX_PAGE[0] && o < TEX_PAGE[1] && !own.includes(o));
    const on = page.filter((o) => !STAGE_WORDS.includes(o) || r(o) !== (STAGE_OFF.get(o) ?? 0)).sort((a, b) => a - b);
    if (on.length) return `the colour program's stage words ${on.slice(0, 8).map(at).join(', ')}: only the chroma control (+0x10c8) and the matrix (+0x10d8) are modelled`;
    const tint = r(CHROMA[0]), pair = r(CHROMA[1]), cb = pair & 0xffff, cr = pair >>> 16;
    if (tint > 1 || (tint && (CHROMA.slice(2).some((o) => r(o) !== pair) || (cb | cr) & ~0x3fc))) return `the chroma control ${CHROMA.map(at).join(', ')}: only one pair of whole 8-bit values is modelled`;
    const m = MATRIX.flatMap((o) => [(r(o) << 16) >> 16, r(o) >> 16]), pad = m.pop(), plain = m.every((v, i) => v === (i % 4 ? 0 : MATRIX_ONE));
    if (pad || [0, 3, 6].some((i) => m[i] + m[i + 1] + m[i + 2] !== MATRIX_ONE)) return `the colour matrix ${m.join(', ')}${pad ? ` and ${pad}` : ''}: its rows do not add up to ${MATRIX_ONE}`;
    if (tint && !plain) return `the colour matrix ${m.join(', ')} together with the chroma control: which comes first is not read`;
    const w = r(P.src_size) & 0xffff, h = r(P.src_size) >>> 16, ppx = ((r(MEM_PITCH) >>> 3) & 0x3fff) * PITCH_UNIT, src = (r(P.src) << 4) >>> 0;
    if (!w || !h || (w & 1) || ppx < w || r(MEM_HALF) !== (ppx * h) >>> 4) return `the colour program's source ${w} x ${h} at a pitch of ${ppx} pixels, ${at(MEM_HALF)}`;
    const spitch = ppx * 2, bytes = w * 2;
    if (!this.bus.span(src, (h - 1) * spitch + bytes)) return `the source's ${h} rows of ${bytes} bytes from ${hex8(src)} (pitch ${spitch}) are not on the bus's memory`;
    if (r(P.dst_size) !== r(P.src_size) || r(P.dst_last) !== (((h - 1) << 16) | (w - 1)) >>> 0) return `the colour program's destination ${hex8(r(P.dst_size))} / ${hex8(r(P.dst_last))} is not its source's ${w} x ${h} (no map: a scale is not modelled)`;
    if (s32(r(P.dcx)) !== -((w - 1) << 11) || s32(r(P.dcy)) !== -((h - 1) << 11)) return `the colour program's centres ${hex8(r(P.dcx))}, ${hex8(r(P.dcy))} are not the destination's`;
    const map = this.output(w, h);
    if (typeof map === 'string') return map;
    const out = new Uint8Array(bytes * h), row = new Uint8Array(bytes), k = plain ? null : chromaMatrix(m);
    for (let y = 0; y < h; y++) {
      this.bus.read(src + y * spitch, row);
      if (tint) for (let o = 0; o < bytes; o += 4) { row[o + 1] = cb >> 2; row[o + 3] = cr >> 2; }
      else if (k) for (let o = 0; o < bytes; o += 4) {
        const b = row[o + 1] - 128, c = row[o + 3] - 128, dy = k.yb * b + k.yr * c;
        row[o] = nearest(row[o] + dy); row[o + 2] = nearest(row[o + 2] + dy);
        row[o + 1] = nearest(128 + k.bb * b + k.br * c); row[o + 3] = nearest(128 + k.rb * b + k.rr * c);
      }
      out.set(row, y * bytes);
    }
    this.runs += 1;
    this.colour_runs += 1;
    if (!plain) this.matrix_runs += 1;
    this.pend({ n: this.runs, t_ns: this.clock.t, colour: true, src, src_pitch: spitch, width: w, height: h, work: null, dst: map.dst, pitch: map.pitch, dst_width: w, dst_height: h,
      tint: tint ? [cb >> 2, cr >> 2] : null, matrix: plain ? null : m }, out, map);
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // The direct program's go (0x50481bd1, the go 0x504814d2 takes where the mask B has none of bits 20, 21 and 23): the
  // codec decodes the stream into the request's destination, no unit after it. A-IMGPIPE-3: its output is the 4:2:2
  // picture as the image format 3074's pairs Y Cb Y Cr, rows +0xb010 << 4 bytes apart from +0xb00c << 4, and its end
  // is +0x12c bit 0 (IRQ 289 while +0x168 enables it)
  startDirect(value) {
    const r = (o) => this.r(o);
    if (this.cfg.irq2 === null) return 'the direct program\'s end, IRQ 289, is not on this board';
    const bad = DIRECT_GO.filter(([o, v]) => !this.written.has(o) || r(o) !== v);
    if (value !== GO.at(-1)[1] || bad.length || this.written.has(0x0e8)) return `the codec-only go's words ${DIRECT_GO.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}${this.written.has(0x0e8) ? ', +0xe8 written' : ''} and ${hex8(value)}: only 0x50481bd1's go is modelled`;
    if (!this.started) return 'a go without the codec\'s start: only the decode is modelled';
    const jbad = [[J.mode2, J_MODE2], [J.lim0, J_LIMIT], [J.lim1, J_LIMIT]].filter(([o, v]) => !this.jwritten.has(o) || this.jregs[o >> 2] !== v);
    if (jbad.length) return `the codec's ${jbad.map(([o]) => `+0x${o.toString(16)} ${hex8(this.jregs[o >> 2])}`).join(', ')}: not the decode's words`;
    const need = DIRECT_NEED.filter((o) => !this.written.has(o));
    if (need.length) return `the direct program's ${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (r(DIRECT_ENABLE) !== DIRECT_END) return `IRQ 289's enable +0x168 ${hex8(r(DIRECT_ENABLE))}: only the 4:2:2 decode's 1 is modelled`;
    if (r(P.stream_mode) !== STREAM_ONE || r(P.limit0) !== 0xffffffff || r(P.limit1) !== 0xffffffff) return `the stream's mode ${r(P.stream_mode)} and limits ${hex8(r(P.limit0))}, ${hex8(r(P.limit1))}`;
    if (r(P.mode) !== MODE_422 || (r(P.codec) & 7) !== MODE_422) return `the codec's sampling mode ${r(P.mode)} / ${r(P.codec) & 7}: only the 4:2:2 mode is modelled`;
    if (r(D.out_mode) !== 0 || r(D.out_b014) !== 0 || r(D.out_b020) !== OUT_B020) return `the codec's output words +0xb000 ${hex8(r(D.out_mode))}, +0xb014 ${hex8(r(D.out_b014))}, +0xb020 ${hex8(r(D.out_b020))}: not the direct decode's`;
    const pic = this.decode(new JpegStream(), r(P.stream));
    if (typeof pic === 'string') return pic;
    const { width: w, height: h, components: [cy, cb, cr] } = pic;
    if (pic.components.length !== 3 || cy.h !== 2 || cy.v !== 1 || [cb, cr].some((c) => c.h !== 1 || c.v !== 1)) return `the stream's sampling ${pic.components.map((c) => `${c.h}x${c.v}`)} is not 4:2:2`;
    // the codec writes whole MCUs: a picture whose size is not a whole number of them would write the padding (not read)
    if (w % 16 || h % 8) return `the stream's ${w} x ${h} is not a whole number of 16 x 8 MCUs: the codec's padding is not modelled`;
    const cols = w / 16, rows = h / 8;
    if (r(P.mcu_cols) !== cols || r(D.out_cols) !== cols || r(P.mcu_rows) !== rows || r(D.out_size) !== (((cols + 1) >> 1) * rows << 5) >>> 0) {
      return `the stream's ${w} x ${h} against the words' MCUs ${r(P.mcu_cols)} / ${r(D.out_cols)} x ${r(P.mcu_rows)} and size ${hex8(r(D.out_size))}`;
    }
    const dst = (r(P.work) << 4) >>> 0, pitch = (r(D.out_pitch) << 4) >>> 0, bytes = w * 2;
    if (pitch < bytes) return `rows of ${bytes} bytes at a pitch of ${pitch}`;
    const last = dst + (h - 1) * pitch;
    if (!this.bus.span(dst, last + bytes - dst)) return `the destination's ${h} rows of ${bytes} bytes from ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
    const out = new Uint8Array(bytes * h), cw = cb.width;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x += 2) {
        const o = y * bytes + 2 * x, c = y * cw + (x >> 1);
        out[o] = cy.samples[y * w + x]; out[o + 1] = cb.samples[c]; out[o + 2] = cy.samples[y * w + x + 1]; out[o + 3] = cr.samples[c];
      }
    }
    this.runs += 1;
    this.direct_runs += 1;
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, direct: true, stream: r(P.stream) >>> 0, bytes: pic.bytes, width: w, height: h, work: null, dst, pitch, dst_width: w, dst_height: h }, out, row: bytes };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // The encode program's go (above): the 3074 picture encoded with the tables the driver wrote; the codec's end after
  // RUN_NS, and where it is no measure the stream written with it and the block's end RUN_NS later
  // (A-IMGPIPE-11 to -13). scaled: the picture is the memory program's in the same go (the scaled encode, above)
  startEncode(value, scaled = false) {
    const r = (o) => this.r(o), j = (o) => this.jregs[o >> 2];
    if (this.cfg.irq2 === null) return 'the encode program\'s end, IRQ 289, is not on this board';
    const pair = scaled && this.pairMasks();
    const bad = (scaled ? SCALE_GO : ENC_GO).filter(([o, v]) => !this.written.has(o) || r(o) !== (pair && o === 0x034 ? PAIR_GO : v));
    if (scaled && (value !== GO.at(-1)[1] || bad.length)) return `the scaled encode's go ${bad.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')} and ${hex8(value)}: only 0x5048198b's go with the codec is modelled`;
    if (value !== GO.at(-1)[1] || bad.length || (!scaled && this.written.has(0x0e8))) return `the encode go's words ${ENC_GO.map(([o]) => `+0x${o.toString(16)} ${hex8(r(o))}`).join(', ')}${this.written.has(0x0e8) ? ', +0xe8 written' : ''} and ${hex8(value)}: only 0x50481bd1's go is modelled`;
    if (!this.started) return 'an encode go without the codec\'s start';
    const measure = (j(J.mode) & J_MEASURE) !== 0;
    const need = DIRECT_NEED.map((o) => (scaled && o === DIRECT_ENABLE ? SCALE_ENABLE : o)).filter((o) => !this.written.has(o)), jneed = JE_NEED.filter((o) => !this.jwritten.has(o));
    if (need.length || jneed.length) return `the encode's ${[...need.map((o) => '+0x' + o.toString(16)), ...jneed.map((o) => 'codec +0x' + o.toString(16))].join(', ')} not written since the last run`;
    const jbad = JE_FIXED.filter(([o, v]) => j(o) !== v);
    if (jbad.length) return `the codec's ${jbad.map(([o]) => `+0x${o.toString(16)} ${hex8(j(o))}`).join(', ')}: only the 4:2:2 encode's words are modelled`;
    if (!JE_FLAGS.some(([a, b]) => j(JE.flag) === a && j(JE.flag2) === b)) return `the codec's flag words +0x1014 ${hex8(j(JE.flag))} and +0x1078 ${hex8(j(JE.flag2))}: neither of the driver's pairs`;
    const enable = scaled ? SCALE_ENABLE : DIRECT_ENABLE;
    if (r(enable) !== (measure ? ENC_MEASURED : ENC_END) || ((scaled || !measure) && !(this.written.has(ENC_FULL) && r(ENC_FULL) & ENC_FULL_BIT))) return `the encode's enables +0x${enable.toString(16)} ${hex8(r(enable))}, +0x1a4 ${hex8(r(ENC_FULL))} for the mode ${hex8(j(J.mode))}`;
    const cap = r(P.limit1), limit = j(J.lim0) + j(J.lim1) * 0x10000;
    // (+0x1028 takes the whole word and +0x102c its upper half again, 0x5050a38d..0x5050a398)
    if (measure ? cap !== ENC_CAP || j(J.lim0) !== ENC_LIMIT || j(J.lim1) !== 0 : j(J.lim0) !== cap + 64 || j(J.lim1) !== (cap + 64) >>> 16) return `the encode's limits +0xae10 ${hex8(cap)} and the codec's ${hex8(j(J.lim0))}, ${hex8(j(J.lim1))} (${limit})`;
    if (r(P.stream_mode) !== 0 || r(P.limit0) !== 0xffffffff) return `the encode's stream mode ${r(P.stream_mode)} and limit ${hex8(r(P.limit0))}`;
    if (r(P.mode) !== MODE_422 || (r(P.codec) & 7) !== ENC_B088) return `the codec's sampling mode ${r(P.mode)} / ${r(P.codec) & 7}: only the 4:2:2 encode is modelled`;
    if (r(D.out_mode) !== 1 || r(D.out_b014) !== 0 || r(D.out_b020) !== OUT_B020) return `the codec's picture words +0xb000 ${hex8(r(D.out_mode))}, +0xb014 ${hex8(r(D.out_b014))}, +0xb020 ${hex8(r(D.out_b020))}: not the encode's`;
    const w = j(JE.width), h = j(JE.height), cols = w / 16, rows = h / 8;
    if (!w || !h || w % 16 || h % 8) return `the picture's ${w} x ${h} is not a whole number of 16 x 8 MCUs: the codec's padding is not modelled`;
    if (r(P.mcu_cols) !== cols || r(D.out_cols) !== cols || r(P.mcu_rows) !== rows || r(D.out_size) !== (((cols + 1) >> 1) * (scaled ? 1 : rows) << 5) >>> 0 || j(JE.mcus) !== cols * rows - 1 || j(JE.mcus_hi) !== (cols * rows - 1) >> 16) {
      return `the picture's ${w} x ${h} against the words' MCUs ${r(P.mcu_cols)} / ${r(D.out_cols)} x ${r(P.mcu_rows)}, size ${hex8(r(D.out_size))} and last MCU ${hex8(j(JE.mcus))}`;
    }
    const src = (r(P.work) << 4) >>> 0, pitch = (r(D.out_pitch) << 4) >>> 0, bytes = w * 2, dst = r(P.stream) >>> 0;
    if (pitch < bytes) return `rows of ${bytes} bytes at a pitch of ${pitch}`;
    if (!(scaled && this.still) && !this.bus.span(src, (h - 1) * pitch + bytes)) return `the source's ${h} rows of ${bytes} bytes from ${hex8(src)} (pitch ${pitch}) are not on the bus's memory`;
    let picture = null, second = null;
    if (scaled) {
      if (r(P.dst) !== r(P.work) || r(P.dst_x) || r(P.dst_size) !== ((h << 16) | w) >>> 0 || ((r(P.pitch) >>> 3) & 0x3fff) * PITCH_BYTES !== pitch || (r(P.format) & 0x10f) !== FORMAT_3074) {
        return `the resizer's destination ${hex8(r(P.dst))}, ${hex8(r(P.dst_size))}, +0x8ac ${hex8(r(P.pitch))}, +0x8b8 ${hex8(r(P.format))} is not the codec's ${w} x ${h} source ${hex8(r(P.work))} at a pitch of ${pitch}`;
      }
      const why = this.startMemory(true);
      if (why) return why;
      picture = this.pending; this.pending = null; this.due = Infinity;
      if (pair && !measure) {
        second = this.stillSecond(OUT2_PAIR, this.develop ? null : (sw, sh) => this.nearest(picture.rec, sw, sh), () => ({ w: picture.rec.width, planes: this.pairs(picture.rec.src, picture.rec.src_pitch, picture.rec.width, picture.rec.height) }));
        if (typeof second === 'string') return second;
      }
    }
    const ys = new Uint8Array(w * h), cbs = new Uint8Array(w * h / 2), crs = new Uint8Array(w * h / 2), row = new Uint8Array(bytes);
    for (let y = 0; y < h; y++) {
      if (picture) row.set(picture.out.subarray(y * bytes, (y + 1) * bytes)); else this.bus.read(src + y * pitch, row);
      for (let x = 0; x < w; x += 2) {
        const c = (y * w + x) >> 1;
        ys[y * w + x] = row[2 * x]; cbs[c] = row[2 * x + 1]; ys[y * w + x + 1] = row[2 * x + 2]; crs[c] = row[2 * x + 3];
      }
    }
    const tables = this.codecTables();
    if (typeof tables === 'string') return tables;
    const { table, zero, quant, huff } = tables;
    let stream;
    try { stream = encodeJpeg(w, h, [ys, cbs, crs], { quant, huff }); } catch (e) { if (!(e instanceof RangeError)) throw e; return e.message; }
    const over = !measure && scaled && this.develop !== null && stream.length > cap;   // (A-IMGDEV-5)
    if (!measure && stream.length > cap && !over) return `the stream's ${stream.length} bytes pass the limit +0xae10 ${cap}: what the codec does there is not modelled`;
    if (!measure && !this.bus.span(dst, Math.min(cap, stream.length))) return `the stream's ${stream.length} bytes at ${hex8(dst)} are not on the bus's memory`;
    if (!scaled) this.runs += 1;
    else this.scaled_encodes += 1;
    this.encodes += 1;
    if (zero) this.zero_quants += 1;
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, encode: true, measure, src, src_pitch: pitch, stream: dst, bytes: stream.length, limit: cap, ...(over && { over: cap }), width: w, height: h, quant: table, ...(picture ? { scaled: { src: picture.rec.src, width: picture.rec.width, height: picture.rec.height } } : {}), ...secondOf(second) }, stream, second, reported: false };
    this.due = this.clock.t + RUN_NS;
    return null;
  }
  // the tables the driver wrote into the codec (A-IMGPIPE-13: an entry of 0 as 1), or the reason they are refused
  codecTables() { return codecTables((o) => this.jregs[o >> 2]); }
  // S-IMGDEV: the picture this go encodes (imgdev.mjs), coded with the driver's tables at the codec's size: {stream, of: the
  // picture}, or the reason it is refused. Its DCT is kept for the next pass, which has other tables alone
  developStill(first, w, h) {
    const d = this.develop, of = d.encode((o) => this.r(o), first), tables = this.codecTables();
    if (typeof of === 'string') return of;
    if (typeof tables === 'string') return tables;
    if (w > of.w - of.x0 || h > of.h - of.y0) return `the still's encode of ${w} x ${h}, the picture ${of.w} x ${of.h} from ${of.x0}, ${of.y0}`;
    let y = of.y0;
    const row = (s, n, x, to) => { to.set(s.subarray(y * n + x, y * n + x + to.length)); };
    if (first || !d.dct) {
      d.dct = coefficients([w, h], (Y, Cb, Cr) => {
        row(of.y, of.w, of.x0, Y.subarray(0, w)); row(of.cb, of.w / 2, of.x0 / 2, Cb.subarray(0, w / 2)); row(of.cr, of.w / 2, of.x0 / 2, Cr.subarray(0, w / 2));
        y += 1;
      });
    } else if (d.dct.w !== w || d.dct.h !== h) return `the still's encode of ${w} x ${h}, its pass before of ${d.dct.w} x ${d.dct.h}`;
    if (tables.zero) this.zero_quants += 1;
    const dht = Uint8Array.from(seg(0xc4, [...tables.huff].flatMap(([tc, [bits, vals]]) => [tc, ...bits, ...vals])));
    try { return { stream: jpegOf(d.dct, tables.quant, dht), of }; } catch (e) { if (!(e instanceof RangeError)) throw e; return e.message; }
  }
  // S-STILLMEAS and S-STILLENC: the still's encode program's go (above). A measure reports the length of the lab's
  // stream and writes nothing; the pass of mode 1 writes that stream and the second output
  startStillEncode(value) {
    const r = (o) => this.r(o), j = (o) => this.jregs[o >> 2], at = (o) => `+0x${o.toString(16)} ${hex8(r(o))}`;
    if (!this.started) return 'the still\'s encode go without the codec\'s start';
    if (this.develop && (r(0x004) !== STILL_ENC_MASKS[0][0] || r(0x014) !== STILL_ENC_MASKS[0][1])) return `the still's encode with the masks ${at(0x004)}, ${at(0x014)}: a first picture smaller than the still, whose reduction S-IMGDEV does not compute`;
    const first = r(0x13c) === STILL_ENC_FIRST[1][1], measure = (j(J.mode) & J_MEASURE) !== 0;
    const go = [...STILL_ENC_GO, ...(first ? STILL_ENC_FIRST : STILL_ENC_AGAIN), [SCALE_ENABLE, measure ? ENC_MEASURED : ENC_END],
      [0x0e8, first && this.still_open ? 0x700000 : 0x100000]];
    const bad = go.filter(([o, v]) => !this.written.has(o) || r(o) !== v);
    if (value !== GO.at(-1)[1] || bad.length) return `the still's encode go ${bad.map(([o]) => at(o)).join(', ')} and ${hex8(value)}: only 0x5048198b's go with the codec is modelled`;
    const w = j(JE.width), h = j(JE.height), need = JE_NEED.filter((o) => !this.jwritten.has(o));
    if (need.length) return `the still's encode's ${need.map((o) => 'codec +0x' + o.toString(16)).join(', ')} not written since the last run`;
    if (!w || !h || r(P.dst_size) !== ((h << 16) | w) >>> 0 || r(P.dst) !== r(P.work)) return `the still's encode of ${w} x ${h} against the resizer's ${at(P.dst_size)}, ${at(P.dst)} and the codec's picture ${at(P.work)}`;
    if (!(r(RSZ_ENABLE) & RSZ_END)) return 'the resizer\'s end is not enabled (+0xb478 bit 0)';
    const cap = r(P.limit1);
    let second = null, stream = this.still_stream, made = null, over = false;
    if (measure) {
      if (cap !== ENC_CAP || j(J.lim0) !== ENC_LIMIT || j(J.lim1) !== 0) return `the still's measure's limits ${at(P.limit1)} and the codec's ${hex8(j(J.lim0))}, ${hex8(j(J.lim1))}`;
    } else if (j(J.lim0) !== cap + 64 || j(J.lim1) !== (cap + 64) >>> 16) return `the still's encode's limits ${at(P.limit1)} and the codec's ${hex8(j(J.lim0))}, ${hex8(j(J.lim1))}`;
    if (this.develop) {
      made = this.developStill(first, w, h);
      if (typeof made === 'string') return made;
      ({ stream } = made);
    }
    if (!stream?.length) return 'the still\'s encode without a stream of the lab\'s (A-STILLMEAS-1)';
    const dst = r(P.stream) >>> 0;
    if (!measure) {
      over = made !== null && stream.length > cap;
      if ((stream.length > cap && !over) || !this.bus.span(dst, Math.min(cap, stream.length))) return `the still's stream of ${stream.length} bytes at ${hex8(dst)}, the limit ${cap}: past the limit or not on the bus's memory`;
      second = this.stillSecond(OUT2, made ? null : this.still_picture, () => ({ w: made.of.w, planes: [made.of.y, made.of.cb, made.of.cr] }));
      if (typeof second === 'string') return second;
      if (made) this.develop.stream = over ? null : stream;
    }
    this.runs += 1;
    if (measure) this.still_measures += 1; else this.still_encodes += 1;
    this.pending = { rec: { n: this.runs, t_ns: this.clock.t, encode: true, still: true, measure, ...(over && { over: cap }), stream: dst, bytes: stream.length, width: w, height: h, ...secondOf(second) }, stream, second, reported: false, held: first };
    this.due = first ? Infinity : this.clock.t + RUN_NS;
    return null;
  }
  // S-STILLENC: the second output's picture of a still's encode (the words O above; picture(w, h) its rows): {dst, pitch,
  // w, h, out}, or the reason it is refused. Without picture (S-IMGDEV) the rows are from()'s, {w, planes}: the go's own
  // source, on lines between its pixels by the words' map (A-IMGPIPE-2; no filter before it: none is written)
  stillSecond(O, picture, from) {
    const r = (o) => this.r(o), need = Object.values(O).filter((o) => !this.written.has(o));
    if (need.length) return `the still's second output's ${need.map((o) => '+0x' + o.toString(16)).join(', ')} not written since the last run`;
    const dst = (r(O.dst) << 4) >>> 0, w = r(O.size) & 0xffff, h = r(O.size) >>> 16, pitch = ((r(O.pitch) >>> 3) & 0x3fff) * PITCH_BYTES;
    if ((r(O.format) & 0x10f) !== FORMAT_3074 || !w || !h || w & 1 || pitch < 2 * w) return `the still's second output of ${w} x ${h} at a pitch of ${pitch}, its format word ${hex8(r(O.format))}`;
    if (!this.bus.span(dst, (h - 1) * pitch + 2 * w)) return `the still's second output's ${h} rows from ${hex8(dst)} (pitch ${pitch}) are not on the bus's memory`;
    if (!picture && this.develop) {
      const map = secondMap(r, [w, h]), blocks = secondBlocks(r);
      for (const v of [map, blocks]) if (typeof v === 'string') return v;
      const { w: sw, planes } = from(), [kx, ky] = blocks;
      if (kx * ky === 1) return { dst, w, h, pitch, out: resample(...planes, sw, sw >> 1, map) };
      // (A-IMGPIPE-8: the means of blocks, whose middles are the reduced pixels' places)
      const red = planes.map((p, i) => blockMeans(p, i ? sw >> 1 : sw, kx, ky)), at = (v, k) => Math.round((v - (k - 1) * 2048) / k);
      return { dst, w, h, pitch, out: resample(...red.map((p) => p.out), red[0].w, red[1].w, { ...map, ax: at(map.ax + (kx - 1) * 2048, kx), ay: at(map.ay + (ky - 1) * 2048, ky), x0: at(map.x0, kx), y0: at(map.y0, ky) }) };
    }
    if (!picture) return 'the still\'s second output without a picture of the lab\'s (A-STILLENC-1)';
    return { dst, w, h, pitch, out: picture(w, h) };
  }
  // the 3074 picture of a run's source reduced to w x h, nearest pixels (A-STILLENC-1)
  nearest(src, w, h) {
    const out = new Uint8Array(2 * w * h), row = new Uint8Array(2 * src.width);
    for (let y = 0; y < h; y++) {
      this.bus.read(src.src + Math.floor(((y + 0.5) * src.height) / h) * src.src_pitch, row);
      for (let x = 0; x < w; x++) {
        const sx = Math.floor(((x + 0.5) * src.width) / w), o = 2 * (y * w + x);
        out[o] = row[2 * sx]; out[o + 1] = row[4 * (sx >> 1) + (x & 1 ? 3 : 1)];
      }
    }
    return out;
  }
  // an encode's ends: the codec's (the stream in memory unless it was a measure, the status 1, the length, IRQ 302),
  // then the block's bit 3; a measure's is the handler's own write of +0x108
  completeEncode() {
    const p = this.pending, { rec, stream } = p;
    if (p.reported) {
      this.due = Infinity; this.pending = null;
      this.regs[DIRECT_STATUS >> 2] = (this.regs[DIRECT_STATUS >> 2] | ENC_END) >>> 0;
      this.update();
      return;
    }
    if (!rec.measure) this.bus.write(rec.stream, rec.over ? stream.subarray(0, rec.over) : stream);
    if (p.second) for (let y = 0, s = p.second; y < s.h; y++) this.bus.write(s.dst + y * s.pitch, s.out, y * 2 * s.w, 2 * s.w);
    p.reported = true;
    const both = rec.scaled || rec.still;
    this.due = rec.measure || both ? Infinity : this.due + RUN_NS;
    this.keep(rec);
    if (both) {
      // the scaled encode's and the still's measure's ends together: the resizer's (IRQ 288) with the codec's
      this.regs[RSZ_STATUS >> 2] |= RSZ_END;
      this.regs[END_STATUS >> 2] = (this.regs[END_STATUS >> 2] | END_BIT) >>> 0;
      // A-IMGDEV-5: past its limit the codec writes no more and counts on to its end. The limit is +0x12c bit 5, IRQ 290's by
      // +0x1a4, whose handler 0x5048be7b notes it; with the codec's end (0x5048c274) the driver sets the pass's end itself,
      // and the library takes the length and the next scale from it (0x50494786..0x504947f6)
      if (!rec.measure) { this.regs[DIRECT_STATUS >> 2] = (this.regs[DIRECT_STATUS >> 2] | (rec.over ? ENC_FULL_BIT : ENC_END)) >>> 0; this.pending = null; }
      if (rec.over) { this.over = true; this.still_overs += 1; }
    }
    this.jregs[JE.status >> 2] = ENC_DONE;
    this.jregs[JE.len >> 2] = stream.length & 0xffff; this.jregs[JE.len_hi >> 2] = stream.length >>> 16;
    this.jirq = true;
    this.update();
  }
  keep(rec) {
    this.log.push(rec);
    if (this.log.length > RUNS_KEPT) { this.log.shift(); this.dropped += 1; }
  }
  // the lab clock: the destination's rows written, the resizer's end raised
  complete(at) {
    if (this.due > at) return;
    if (this.feed) {
      // A-IMGPIPE-10: the codec at the stream's limit
      this.due = Infinity; this.waiting = true;
      this.regs[STREAM_STATUS >> 2] = (this.regs[STREAM_STATUS >> 2] | STREAM_STOP) >>> 0;
      this.update();
      return;
    }
    if (this.pending.rec.encode) { this.completeEncode(); return; }
    const { rec, out, row, c, codec, second } = this.pending;
    this.due = Infinity; this.pending = null;
    if (codec) for (let y = 0; y < codec.rows; y++) this.bus.write(codec.dst + y * codec.pitch, codec.out, y * codec.row, codec.row);
    if (out) for (let y = 0; y < rec.dst_height; y++) this.bus.write(rec.dst + y * rec.pitch, out, y * row, row);
    if (second) for (let y = 0; y < rec.dst_height; y++) this.bus.write(second.dst + y * second.pitch, out, y * row, row);
    if (c) for (let y = 0; y < c.rows; y++) this.bus.write(c.dst + y * rec.pitch, c.out, y * row, row);
    // (the place without the destination's x: where the whole picture's rows start; the latest PLANES_KEPT of them)
    if (c) {
      const x = rec.dst_x ?? 0, y = rec.dst - x >>> 0;
      this.pictures_made.delete(y); this.pictures_made.set(y, { c: c.dst - x >>> 0, pitch: rec.pitch });
      if (this.pictures_made.size > PLANES_KEPT) this.pictures_made.delete(this.pictures_made.keys().next().value);
    }
    this.keep(rec);
    if (rec.direct) this.regs[DIRECT_STATUS >> 2] = (this.regs[DIRECT_STATUS >> 2] | DIRECT_END) >>> 0;
    else {
      this.regs[RSZ_STATUS >> 2] |= RSZ_END;
      this.regs[END_STATUS >> 2] = (this.regs[END_STATUS >> 2] | END_BIT) >>> 0;
    }
    this.update();
  }
  // the newest run, or null before the first end
  last() { return this.log.at(-1) ?? null; }
}
