# The C3D vector core (DMP SMAPH-F) at 0x9c200000

The unit the E-M5 III (E137, 1.7), the OM-5 (E144, 1.2) and the OM-5 II (E148, 1.1) draw the Color Creator's wheel on:
what the firmware's render manager writes, the command lists its OpenVG and EGL library builds, and what the lab's
model (`emu/src/dev/c3d.mjs` S-SMAPHF, `emu/src/dev/c3dcore.mjs`) does with them. Evidence tags: D (disassembly read),
X (executed or measured), I (inference), ? (unknown). Addresses are run-time addresses.

Three kinds of X are in here, and they are not the same:

- **X** alone: each body's own library and render manager run in the lab against a recorder in the unit's place, by a
  harness that is not in this repository. The harness starts the firmware's C3D tasks, gives them their sprite sheets, and
  answers one kernel call and one wake-up for them. This X shows what the firmware writes and accepts, not what the chip does.
- **X, camera**: an image of a draw buffer read from an E-M5 III that ran modified firmware. The picture was a profile
  editor's and not the Color Creator's. Only the picture laid over grey was kept, so it cannot show the buffer's bytes: not
  their order, not whether alpha was multiplied in, and not which step turned the rows over.
- What the model computes is not evidence and has no tag.

The recordings (X):

| Body | Frames | Lists | Its dials |
|---|---|---|---|
| E137 | 9, and 4 more in an earlier recording | 162 and 72 | turned; not in the earlier one |
| E144 | 4 | 72 | not turned |
| E148 | 8 | 144 | turned |

All three write the same registers with the same byte masks, 102 combinations, and the same values in all that section 6
lists. What differs between bodies or between states of the screen: addresses, positions, the query distances, the
stroke's paint (white, or grey `0xff808080` with the dials turned, which E144's recording therefore does not have), and E148's
image size with its matrix (5.3).

That the page `0x9c204000` is the core's clock and reset page, and the keys that open the Color Creator on E144 and E148
in the recording harness, are from the notes and a test of xulfr's fork (`xulfr/om-emu`, main at `45867e50`).

Which statement the model rests on where the chip was not seen is an assumption with a name (`A-C3D-*`, section 7).
What is written with no known meaning is in section 6, and is accepted at the recorded value only.

## 1. Where it sits

| | E137 | E144 | E148 |
|---|---|---|---|
| the render manager's init (stores the base) | `0x611c60fc` | `0x613e48fc` | `0x613e48fc` |
| the interrupt handlers (vector, copy, fill) | `0x611c64d2`, `0x611c64f2`, `0x611c6512` | `0x613e4cd2`, `0x613e4cf2`, `0x613e4d12` | the same as E144's |
| the interrupts' attach | `0x60c27898` | `0x60cd04e8` | `0x60cd01c5` |
| the clock and reset code | `0x60c2890b`..`0x60c28a0c` | `0x60cd1119`..`0x60cd1218` | `0x60cd0df6`..`0x60cd0ef5` |

- **The block (D, each body's own code).** The registers are at `0x9c200000`, a clock and reset page at `0x9c204000`,
  and the interrupts are 159 (the vector core), 160 (the copy) and 161 (the fill), all at level 5. The library's
  strings call the core SMAPH-F 1.1. The three render managers differ only in absolute addresses and call distances (D).
- **Other bodies.** On E143 `0x9c200000` is another unit. `board.c3d` is given for the three bodies above and no other.

## 2. The unit's registers

| Offset | Meaning | Evidence |
|---|---|---|
| `+0x10d4`, `+0x10dc`, `+0x10d0` | list 0 (geometry): address, count of 64-bit words, 1 starts it | D, X |
| `+0x10e4`, `+0x10ec`, `+0x10e0` | list 1 (pixels): the same; started after list 0 | D, X |
| `+0x1020` | 0 acknowledges IRQ 159 | D, X |
| `+0x0058` | status, bit 26 set while the core is busy; the only register the driver reads | D |
| `+0x0010`, `+0x0014`, `+0x0018` | the fill: first address, end address (not filled), value | D, X (value 0) |
| `+0x001c` | the fill's control: `0x0f100201` starts it, 0 acknowledges IRQ 161 | D, X |
| `+0x0c00`, `+0x0c04` | the copy: source, destination | D, X |
| `+0x0c08`, `+0x0c0c` | the two sizes, equal here (`0x01000100` for 256 x 256) | X |
| `+0x0c10` | the copy's flags: 1 turns the rows over | X the value; the turn I |
| `+0x0c18` | 1 starts the copy, 0 acknowledges IRQ 160 | D, X |

- **A frame (X).** `vgClear` is a fill of 0x40000 bytes with 0. Two lists draw the wheel and the marks. The buffer swap
  copies the surface to one of two draw buffers in turn, from where the display takes it.
- **The rows (I).** OpenVG's first row is the bottom one, and the lists place the marks so (X). The display takes the draw
  buffer from the top. Something turns the rows over in between, and the copy's flag is the only place for it that was found.
- **The end of a list (X the write; I its effect).** Every list or pair of lists ends with its register `0x008` = 1.
  The firmware accepts IRQ 159 after that write. That the write itself raises the interrupt on the chip is inferred:
  the core falling idle would look the same (A-C3D-DONE).
- **The clock page (D).** The driver writes offsets `0x00`, `0x04`, `0x08`, `0x0c`, `0x20`, `0x24`, `0x28`, `0x40`, `0x50`,
  `0x54`, `0x58` and `0x5c`, and waits for `+0x40` to read back the 1 it wrote. The model keeps any value written there and
  ignores it: it does not stop drawing when they stop the clock (A-C3D-CLOCK). Offset `0x08` is written only by
  the driver's own start-up, the first of its module inits, with 0 (X): a session that starts the driver needs it.

## 3. The lists' format (D, X)

A list is 32-bit words, padded with a 0 to an even count. A write starts with a header:

| Bits | Field |
|---|---|
| 16..31 | the register |
| 12..15 | the byte mask: bit n writes byte n of the register |
| 3..11 | the count of values, less 1 |
| 2 | 1 |
| 1 | 1: the values go to consecutive registers; 0: all to the same |

After a start (`0x006`) a word with bit 2 clear may follow: a packet that holds the path itself, its first word the
count of words with that word.

### 3.1 The order of the lists (X)

Each of the recorded frames is 14 query lists and two pairs of a geometry and a pixel list. The model takes these three
kinds of list and refuses any other shape:

- **A query:** list 0, one start (`0x006`) and its run (`0x06a`) with nothing between, and the end (`0x008`).
- **Geometry:** list 0, its first write `0x085` = `0xffff`, then draws, each followed by its tag, counted from `0x10001`; no end. Only the
  pixel list may come next.
- **Pixels:** list 1, one draw for each tag of the geometry list in the tags' order, and the end. The tags are gone after it.

## 4. List 0: paths and coverage

### 4.1 The path

| Register | Meaning | Evidence |
|---|---|---|
| `0x003` | the count of segments; bit 28: the path is in memory | X |
| `0x005` | the count of coordinates; `0x8000` above it: 32-bit integers in the list, `0xd000`: floats in memory | X |
| `0x002`, `0x004` | the segments' and the coordinates' addresses | X |
| `0x05e`, `0x05f` | the coordinates' scale and bias, 1 and 0 here | D |
| `0x041`..`0x049` | the matrix, OpenVG's nine floats in its order. The last one written before the start is used | X |
| `0x006` | 1 starts the path | X |
| `0x063` | 5, 4 or 2: each the count of the path's segments | X; the meaning I |

Segments are OpenVG's bytes. In the list the rectangle's packet is five of them (move, horizontal, vertical, horizontal,
close), one word that is always `0x22` (section 6) and five coordinates (X). The model takes MOVE_TO, LINE_TO, HLINE_TO,
VLINE_TO, CUBIC_TO and CLOSE_PATH, absolute and relative, and refuses the others.

### 4.2 What is made of it

`0x065` bytes 0 and 1: `0x2100` fills with antialiasing, `0x2000` strokes with antialiasing, 1 and 2 are queries (4.5).
Byte 2 is the cap and join, 0 for the strokes here (D, X).

`0x05a`..`0x05d` are the stroke: 0, 0, half the width, and the width's half times the square root of the miter limit's
square less 1 (D, X). The library hands over a width of 1 as a half width
of 0.5005, and its miter limit is always 4 (X); the model refuses another.

The lists carry no fill rule that has been found (?), so the model fills only one closed convex outline of straight
lines, where the rule does not matter: an edge that goes straight back over the one before it is refused, points along an
edge are not. A stroke takes one open line without corners: the directions of neighbouring
segments, read from their own control points, differ by no more than 0.001 rad, and those of a curve's neighbouring chords
(A-C3D-CURVE), and of its ends and the chords there, by no more than 0.1 rad; the recorded circles have 0.017. So a curve that turns
back is refused where its chords or its ends show it. One that turns back between two points of the chords, away from its ends, is
drawn without that.

### 4.3 The samples (I, from one circle; X, camera)

`0x040` is the surface's size times four along both axes (X). The camera's image fits that: along the edge of a
white circle the coverage falls on sixteenths, and a grid of 4 x 4 sample centres, with the list's half width and the
library's three cubic curves, is within 0.6 of a sample for 88% of the 1312 edge pixels (RMS 0.43 of a sample). **This
is one fitted circle**, of radius 76, from a camera running modified firmware, on a profile editor and not on the Color
Creator. It was fitted, not predicted, from the picture over grey. The curves matter: their
middles lie 1.2% inside the circle, and a true circle fits the same pixels no better than an RMS of 3.8 samples at any of
five radii tried. That the 12% beyond 0.6 of a sample come from the curve's steps or the rounding is not known (?).
The image is not in this repository, so these figures are reported here and cannot be computed again from it.

### 4.4 The coverage buffer

`0x080`..`0x084` name the buffer the coverage goes to, with bit 15 of the first word turning over at each draw, and the
size of `0x040` in the fourth. In every recorded geometry list the bit turns over from draw to draw, and lists start with
either value (X); the model refuses the same value twice in a row. `0x085` is `0xffff` at the list's start and then, after each draw, that draw's tag:
`0x10001`, `0x10002`, .... Word 1 is 0 for fills and an address for strokes, whose use by the chip is not known (?): the model asks that it is memory, and how much of it the chip needs is not known. List 1 gives the same five words and waits for the tag (X). The model keeps a coverage per
tag and compares the words. It does not write the buffer: its format is not known (?).

### 4.5 Path queries (D, X)

`vgPointAlongPath` runs two lists of its own, with `0x06a` = 1 after the start. `0x04a` holds a distance, and the result
goes to the address in `0x080`. Each float is spread over four halfwords, a byte in the low half of each, lowest first.

- `0x065` = 1: `0x04a` less the path's length. The library puts 10000 there and subtracts (D).
- `0x065` = 2: the point that far along, x and y, and the direction there, x and y.

The positions of the wheel's marks come from these answers, so the firmware reads them back before it draws (X). The
model answers for a path of straight lines and refuses one with curves, and a point at a corner, where the direction
could be either line's; the start and the end of a closed path are one. Its odd bytes are 0 (I).

## 5. List 1: pixels

Per draw the list sets the source, the coverage buffer and its tag, and `0x1a6` = 1 draws.

### 5.1 The surface

`0x1a3` is its size and `0x1a4` its address (X). `0x11c` follows the size: `0x01000000` for 256, `0x01e00000` for 480 (X,
the second on modified firmware). Which half of a size is the width is not known, since all of them are square; the model
refuses others. The pixels are four bytes A, B, G, R, with the colours not multiplied by alpha (I: the images are stored in
that order, and the lab's display shows the draw buffer in the right colours when read so).

### 5.2 The source

| `0x184` byte 0 | Source | With |
|---|---|---|
| 2 | an image | `0x140` byte 0 = 2, `0x115` byte 3 = 1 |
| 8 | the paint colour `0x185`, bytes R, G, B, A from the lowest | `0x140` byte 0 = 0, `0x115` byte 3 = 0 |

(X; the bytes' order from lists of modified firmware that drew in known colours.)

### 5.3 The image

- `0x155` is its address, `0x152` and `0x158` its size, the width in the high half: `0x02000200` on E137 and E144,
  `0x01000300` on E148, whose matrix divides x by 256 and y by 768 and whose next object in memory lies past
  256 x 768 x 4 bytes (X).
- It is stored in tiles of 8 x 8 texels, the tiles in rows, the texels of a tile in Morton order with x in the lower
  bit, the first row at the bottom (X: read so, the firmware's sheet is its picture).
- `0x10c`..`0x114` are a matrix by rows that takes the surface's coordinates to the image's, 0 to 1 (X: the eight marks,
  the wheel and the handle land on the rectangles that the firmware's table gives, D). Its numbers have 1 sign
  bit, 7 exponent bits with a bias of 63 and 16 fraction bits.
- `0x153` = 6: the library sets it for the better image quality (D). The model interpolates between four texels
  (A-C3D-FILTER).
- `0x143` = 6 is the same for a pattern (D). Only an image's draw writes it here, though no pattern is drawn (X).

### 5.4 The blend

`0x1a5` = 1 blends, `0x1a0` byte 2 is the mode: 1 is OpenVG's SRC_OVER (D, X). The coverage scales the source's alpha, and
the mix is linear in the stored bytes (I: white over a dark ground, in the camera's image).

Off, and refused when on: the scissor (`0x100`), the alpha mask (`0x1a0` byte 1), the mask layers (`0x184` byte 1, `0x1a7`
byte 2), and the colour space conversion (`0x186` bit 0, D). The conversion's table is written all the same, 256 words to `0x188` in one write (X); the
model takes any words there and ignores them.

## 6. Written, and not explained

Each is accepted at these values, and at any other refused. Nothing is claimed about them.

| Where | Register: value |
|---|---|
| the unit | `+0x0034`: 0 · `+0x0c1c`: `0x8000` · `+0x1214`: `0xffff`, `0x100ffff` · `+0x1248`: 1 · `+0x1298`: 0 |
| list 0 | `0x066`: `0x6004` · `0x06c`: `0xffffffff` · `0x086`: `0x05000000` · `0x087`: 0 · the word `0x22` in the rectangle's packet |
| list 0, coverage buffer | word 0: `0xe0000000` (and bit 15) · word 2: `0x10` (fills), `0x00f00010` (strokes) · word 4: 0 |
| list 0, a query | `0x04b`: 10000 for the length, 1000000 for a point · `0x05a`: 1 · `0x05b`: `0x04a` again · `0x05c`: `0x3d4ccccd` · `0x05d`: `0x3efeb77f` · `0x040`: `0x01000100` |
| list 0, a query | `0x081`: 0 · `0x082`: `0x100` · `0x083`: `0x80100` · `0x084`: 0 · `0x065` byte 2: `0x20` |
| list 1 | `0x0a5`: `0x01000002` (fills), `0x01040102` (strokes) · `0x11c` byte 3: 0, after its whole write · `0x140` byte 1: 0, byte 2: `0x21`, byte 3: 0 |
| list 1 | `0x147`, `0x157`: 1 · `0x14d`: 0 · `0x184` bytes 2 and 3: 0 · `0x186`: `0x07000000`, then its low half `0x100` · `0x187`: 0 · `0x190`: 0 |
| list 1 | `0x1a0` byte 3: 0 · `0x1a1`: 0 · `0x1aa`: 0 · `0x1b0`: 11 · `0x1b3`: 0 · `0x1c0`: 0 · `0x1d2`: 15 |

The formats `0x14e` and `0x156` (`0x1b0000`) and the surface's `0x1a2` (0) and `0x1a7` (`0x101`) are known as "the format of
these images and this surface" and not by their bits.

**The whole set-up (X).** Each recorded list writes every register it uses, so the model takes nothing from an earlier list. What
the lists have always written by then, the model needs in the same list, and refuses the work without it:

| For | Needed |
|---|---|
| every draw | the constants of list 1 above and in section 5, but those of the next row and byte 3 of `0x11c`. `0x186` must be `0x07000100`, which its two writes give only in the order above. Also `0x115` bytes 0, 2 and 3, with bytes 0 and 2 zero and byte 3 as in the table of 5.2; of `0x14e` only bytes 1 to 3; and the 256-word table at `0x188`, although its contents are ignored |
| an image's draw, also | `0x140` byte 2, `0x143`, `0x153`, and byte 0 of `0x156` |
| a stroke | `0x066` |
| a query | `0x066`, `0x06c`, `0x086`, `0x087` |

A list that draws a colour before any image leaves out the image's row. The library built such lists in a run
without the drawing's pictures, the same on the three bodies; with the pictures an image comes first.

## 7. The model

`emu/src/dev/c3d.mjs` is the unit, `emu/src/dev/c3dcore.mjs` the lists. The machine builds it on a board with `board.c3d`; it
does nothing until the firmware writes it. An access, register, byte mask, value or mode outside sections 2 to 6 is
printed with its name and is a bus error. Two places take any value and ignore it: the clock and reset page's registers
(section 2, A-C3D-CLOCK), and the colour conversion's table (5.4).

**The first refusal stops the unit.** A list is run as it is read, so what it did before the refused word stays in memory.
From then on every access of the firmware to the unit and to its clock page is refused with the first refusal's text. The unit's
outstanding work is dropped, so no interrupt comes from it, and an interrupt line that was already up goes down: the
firmware could no longer acknowledge it. This stop is the model's choice; what the chip does with a bad list is not
known (?). Only a new machine or a restore to a snapshot from before it starts the unit again. The state is part of the
machine's snapshots, at any point between two register writes.

**Bounds.** Surfaces and coverage up to 512 x 512 pixels, images up to 1024 x 1024 texels, 8 segments in a path, 64 draws
in a list, 65536 words in a list, 4 MiB in a fill, and coordinates up to 65536. They are the model's, above everything recorded.
The work of one list is bounded too, and counted before it is done: 67108864 steps (2 to the 26th). In list 0 a step is one sample
against one edge or chord that its row of pixels may hold, in list 1 one pixel of a coverage's box or one texel of an image. The largest
recorded lists take 8314816 steps (list 0, E137 and E148 with the dials turned) and 2360832 (list 1, E137 and E144), so the bound is 8
and 28 times what the library asks for.
Sizes, places in memory and numbers are checked before anything is allocated or drawn with them.

**Memory used twice.** What the chip reads and writes first is not known, so the model refuses work where a part it writes
(the surface, a query's result, a stroke's work memory) shares a byte with another part it reads or writes: the lists
themselves, a path's segments and coordinates, an image. Of the work memory only the first byte is known to be used. In
the recorded lists none of these overlap (X). The copy refuses an overlap of its two buffers.

**Wider than the recordings.** Within the bounds the model also takes what the recorded lists do not show, on the meaning
sections 3 to 5 give: other square sizes of the surface, other image sizes in whole tiles, any colour and alpha of the
paint, any affine matrix for a fill, a turned or moved one for a stroke, any affine matrix for an image, other convex
outlines and lines, also of LINE_TO and relative segments, other widths of a stroke, more draws in a list, and queries of a
line of several parts. These rest on tests with made-up lists only.

| Assumption | What is assumed (I) | What it can change |
|---|---|---|
| A-C3D-FILTER | the image's filter is bilinear between texel centres, on colours multiplied by alpha, the edge's texel repeated past the edge | colours inside and at the edge of images |
| A-C3D-ROUND | products are kept exact and rounded to the nearest byte once, per draw | the last bit or two of a byte |
| A-C3D-SAMPLE | coverage is the count of 4 x 4 sample centres inside the shape; a centre on an edge belongs to the shape on its right or above it | coverage along edges |
| A-C3D-CURVE | a cubic is 128 chords; a stroke is the points within half the width of a chord at right angles to it, or of the point where two chords meet in the wedge between them, so its ends are butt ends however short the last chord is | a sixteenth of coverage along curves |
| A-C3D-SURFACE | the core's own surface is rows of 32-bit pixels, the first at the bottom | nothing that software sees after the copy, unless it reads the surface |
| A-C3D-TIME | a list's work, a fill and a copy each take 1 ms, and memory is read at the start | when the interrupts come, and so how long the GUI waits for a drawing (`docs/hle-gaps/4.12.md` 4.12.2) |
| A-C3D-CLOCK | the clock and reset page is storage without effect | work the chip would not do with its clock stopped |
| A-C3D-DONE | the write of `0x008` ends the work and so raises IRQ 159 | when the interrupt comes |

A session lists only the assumptions its work so far rests on. `emu/test/test_c3dcore.mjs` tests the model with lists made in the
test, without firmware, and the machine's own device on the three bodies.

**The lab's stand-ins for C3D are something else.** They answer the GUI's requests in the driver's place, and this model
changes none of them:

- On E137, E144 and E148, `emu/src/lab/c3d.mjs` still answers. S-C3D is asked for Color Creator, and draws nothing
  there (X). S-C3DREQ takes the start of another drawing, clears the two buffers it names and leaves them empty. A
  default session does not start the firmware's C3D tasks, so the model is idle beside them; `test_c3dcore.mjs
  --default` checks that the menu, a picture, playback and the mode dial write nothing to it. A power-off and the
  camera's sleep are not in that test. Idle too, the model owns both register regions and drives IRQs 159 to 161, so a
  test line on one of them is refused.
- On E143, E146 and E147, H-C3DSTART (`emu/src/lab/c3dtask.mjs`) runs the firmware's C3D task and S-C3DDRAW
  (`emu/src/lab/c3ddraw.mjs`) paints its pictures from the sprite sheets. Those bodies do not have this model.

With `--c3d model` (`emu/src/lab/c3dnative.mjs`, `docs/hle-gaps/4.12.md` 4.12.2) the firmware's own C3D tasks and library
run on this model on E137, E144 and E148. S-C3D and S-C3DREQ are off in such a session, or both would write the same
buffers.

## 8. Not modelled

- Gradients, patterns, masks, the scissor, dashes, caps, joins, other blend modes, colour space conversion, compressed
  images, surfaces that are not square, fills that are not one convex outline.
- The fill's other values and controls, the copy's other flags and formats. The driver has code for both (D).
- The coverage buffer's contents, the chip's time, its clock, its reset, and its error states.
