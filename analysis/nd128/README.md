# OM-1 ND128: an offline experiment (2026-10-06)

This is an **experimental firmware candidate for the OM-1 v1.9**. It has not been tried on a camera, so the unlock is
unverified. The candidate maps the existing ND64 menu slot to step 7 in the exposure adapter and adds the matching
exposure conversion. The menu still shows ND64, and the original ND64 setting is replaced; no seventh menu entry is
added.

The firmware, `artifacts/nd128/OM1_v1.9_ND128_ND64-slot_EXPERIMENTAL.BIN` (240,779,264 bytes), is not committed;
`tools/om1_nd128.py` builds it (see [Reproduce](#reproduce)). [manifest.json](../../artifacts/nd128/manifest.json)
records the full patch, the input and output SHA-256 digests and the checksum results.

Related notes: [feature gap OM-1 vs OM-1 Mark II](../feature-gap/README.md),
[lens-gated features](../lens-gates/README.md), [the .BIN container](../../docs/firmware-container.md).

## Confirmed local evidence

All offsets are **file offsets in the descrambled main code block**, not offsets in the packed firmware.

| Item | OM-1 v1.9 | Finding |
|---|---|---|
| ND parameter read | `0x2d1650` | reads `0x1e51` and at `0x2d165d` writes offset 35 of the parameter struct |
| ND step exposure conversion | `0x2d00f1` | the original code accepts only 1-6; its output is the step times the exposure-index units per EV (1, 2 or 3) |
| ND composition info | `0x2d0302` | when enabled, the code from `0x2d0336` computes `1 << step` and writes the frame count as a halfword; 7 gives 128 |
| Tv table selection | `0x2cf4e3` | the 8 normal and special exposure tables and their lengths are byte-identical to the OM-1 Mark II's |
| Tv and frame-count tables | from `0x6cc078` | Tv and frame-count arrays of 37, 25 and 13 entries, 300 bytes in all, identical to the Mark II's |
| Bayer buffer names | both builds | both have the same six ND Bayer buffer names; their number is not the frame count and says nothing about memory safety |

An earlier conclusion, that all data is position-independent and absolute cross-references are useless, does not hold.
The read-only data used here maps as `body_offset + 0x60021020`: for example `digital_nd_info` is at `0x2d3e96` and the
immediate that refers to it is `0x602f4eb6`. The mapping was checked against the actual strings and the eight exposure
tables; other segments need their own check. The earlier notes read `f9 02 06` / `f9 02 07` directly as a multiply,
which was an inference from context: the disassembler decodes them as the custom `udf00`. The patch therefore uses
plain instructions (repeated addition) and does not depend on that assumption.

## The patch

1. Overwrite the 58-byte switch at `0x2d00f1..0x2d012a`: check 1-7, compute `step * exposure_index_unit` and jump to
   the original `0x2d012b`, which writes the result. 0 and 8-255 still take the original error path, which keeps its
   return through the 84-byte stack frame.
2. In the space the switch frees, put the parameter mapping at `0x2d0104`: 6 becomes 7, any other value is unchanged;
   then run the original parameter write and the return through the 28-byte stack frame.
3. Replace the three-byte parameter write at `0x2d165d` with a three-byte relative jump. The parameter read API, the
   initialisation and the persisted settings keep their original code.
4. Re-encode the main block and recompute only its tail sum32 checksum. The firmware's length, version, model, all
   resources and the other five blocks keep their original contents.

The new selector uses D0 and D1 for scratch. The two direct callers checked consume the output pointer, not the
selector's register return value; D2, D3, A2 and A3 are still restored by the original return instruction. The
replacement runs no custom UDF instruction and does not change MDR.

No relative CALL in the original file targets the overwritten range. The only four-byte match that looks like
`0x502d0108` is at `0x1240eb4`, spanning the two instructions `mov 264,d0` / `mov 1872,d1`: an immediate-byte
coincidence. This is not a full control-flow proof over every handler and every indirect jump.

## Verification and its limits

- All six blocks of the original firmware pass the checksum; descrambled and re-encoded, each is byte-identical to the
  original.
- The new machine code was run through a restricted instruction interpreter: 256 parameter-mapping inputs and
  256 x 3 selector inputs, 1,024 cases, all pass, covering the relative jumps, the results for valid values and the
  branch for invalid ones. That interpreter is local to the script, not camera hardware or a full MN10300 emulation.
- Against the OM-1 Mark II main block (pinned by SHA-256), the 8 Tv tables and the 300 bytes of frame-count arrays
  match.
- All six blocks of the new firmware pass the checksum, and the last five are byte-identical to the original. The
  packed main block changes in 58 bytes, plus the 4-byte tail checksum field.
- Later, emu ran the 1,024 parameter paths and checked the memory writes and the stack restore at RET, together with 184
  CPU, memory and debug checks and 18 comparisons against the original selector. Run directly, the frame-count code
  writes 64 in the original and 128 in the patched version. The parameter getter's return value is injected by the test
  and the function slices are called separately; neither the RTOS nor the image composition is emulated. The original
  step 6 multiplies with `udf00 6,d2`; the UDF semantics were settled from firmware evidence when the instruction set
  was completed ([UDF spec](../../docs/om1-udf-spec.md)), before which it trapped. The check is
  `node emu/checks/check_nd128.mjs`, which needs the candidate's main code block in `artifacts/nd128/`.
- E143's own update validation (`0x5103565f`, mode 2), run in the lab on the whole candidate, answers 0, and `0x3211` to
  the same main block under the stock checksum or with one bit changed (X 2026-12-23, `emu/test/test_fwcheck.mjs`,
  `analysis/oly-fw-analysis/README.md` 9).

**Not yet confirmed:** whether a camera installs and starts the modified firmware (its validation code accepts the file
in the lab; the flash write and the boot are not run), and how a playback screen shows the stop value. The image
composition does have its own ND64 limit: its frame list holds 64 frames on the OM-1 and 128 on the Mark II, so the
candidate's 128 frames do not fit (the section "The ND info consumer behind 0x553f48" below; Live View and EXIF are
there too). Other paths that read the original parameter directly, and the menus, may still see 6, which leaves a
consistency problem. A passing validation shows that the file is well formed for the updater; it does not show that the
install succeeds or that the camera starts or shoots normally. No camera write was done. The candidate carries a risk of
bricking the camera and must not be treated as a finished image to flash until these questions are answered.

## The ND info consumer behind 0x553f48 (2026-12-22)

**What was open.** Whether the code after the frame count accepts step 7: who reads the step, the number of frames and
the composition count, and with which bounds, on E143 against E146, which has step 7 natively. Tags: X run, D read from
the code or data at the address, I inferred, ? not known. Addresses are body offsets plus `0x50000000`; E146's are in
brackets.

**Answer: no.** The still composite's frame list, iseq_nd, holds 64 frames on E143 and 128 on E146. The 65th frame is
refused by a guard, not written past the end (X). The three patches of the candidate do not touch that list, and it
cannot grow by changing the compared constants alone: the list sits in a fixed block with other data behind it, and the
message to the DSP has 64 entries in its layout (D, below).

**The producer.** `0x502d0302` (called only at `0x50553f48`) writes three halfwords, {number = 1 << step, tv, step}, to
`0x62a4b1b0` (D). They are read through the still set-up's base, `0x62a4a358` + 3640 + 32, 34 and 36, so a search for
the absolute address finds no reader.

| Consumer | E143 | E146 | Step 7 on E143 |
|---|---|---|---|
| Copy to the exposure request (two halfwords) | `0x503aac2d` | `0x503aae14` | **accepts** 128 (X) |
| Exposure engine's frame counter | `0x5085fdb1`..`0x5085ff2c` | not read | **accepts**: a signed 16-bit count held to a minimum and compared with 0; no table by it in the part read (D) |
| Frame list, store and read by index | `0x5086754b`, `0x508675a3`: `cmp 64` | `0x508810e6`, `0x50881140`: `cmp 128` | **refuses** index 64 and up with `0x9c02`, nothing written (X) |
| Guard before a frame is added | `0x50865f4b`: count < 64 | `0x5087fbdb`: count < 128 | **refuses** with 64 held, `0x9c0a` (X) |
| Guard before the composite starts | `0x50865ff8`: 1 to 64 | `0x5087fc8c`: 1 to 128 | **refuses** 65 and up, `0x9c0a`; accepts 64 (X) |
| DSP message | `0x508661de`: 64 entries of 12 bytes, 804 bytes in all | 128 entries of 16 bytes, 2,088 in all | **no room** past 64 (D); the DSP side ? |
| Picture parameters {tv, number, step} | `0x503bc767` to +40752 | to +40206 | **accepts** (X on E143) |
| EXIF number and stop value (that +14612 is the stop value: I) | `0x50866d4d`: +6144 (32 bits), +14612 (8 bits) | `0x508808ea`: +6144, +14264 | **accepts** 128 and 7 (X) |
| Level adjustment by step | `0x50483e82`, `0x504841ab`: step held to 5 | `0x50475fc7`, `0x50476353`: step held to 7 | **clamps**: 6 and 7 give step 5's -960, where E146 gives -1152 and -1344 (X) |
| Live view's length (frame_max) | `0x502d0238`, tables by Tv | the same tables | **accepts**: step is not an input, 960 at most (D) |
| Live view's ring of past frames | `0x506e9e46`: `cmp 960` | `0x506ce491`: `cmp 960` | **accepts**: 960 entries on both (X) |

**The frame list.** E143's manager is at `0xa3390810`: the start bayer at +4, the count at +6, 64 entries of 10 bytes
from +8, then the white-balance clip at +648 and the DSP parameters at +656; the live-view ring follows the block, at
`0xa3390dc4` (D). E146's is at `0xa33c2cfc` with 128 entries. The dark-frame twin has the same limits (`0x50865fb3` and
`0x50866067`, 64; `0x5087fc45` and `0x5087fcfd`, 128; D). The number of frames itself never reaches the list: it grows
by one per handle, through `0x503ab1d7` -> `0x50863d48` -> `0x5086593e` -> `0x508660ac` (D). The code after the call at
`0x503ab1d7` does not look at the result (D), and the start guard passes 64. So a 128-frame take would most likely
expose 128 frames, composite the first 64 and record 128 in the EXIF (I: that each exposure queues one handle is read at
`0x503aafbc`, but the whole take was not run).

**Buffers.** The six 9-bit ND Bayer pools, `0x6700` to `0x6c00`, hold five times 192 and once 8 buffers of 2,833,152
bytes on both bodies (`0x505347ff`..`0x50534901`, `0x50511884`..`0x50511986`, D): 968, enough for the 960-frame ring.
The primary pool `0x0000` (33,549,312 bytes a buffer) holds 99 buffers on E143 and 216 on E146 (`0x50533b80`,
`0x50510d58`), and the EXIF pool `0x1500`, 115 and 232 (`0x50533ee4`, `0x50511009`), as do the still handles
(`0x503aa900`, `0x503aaae6`; D). Both differ by 117. Whether a composite needs more than E143's 99 at once is not known
(?).

**What a full patch needs.** Beyond the selector: a frame list, white-balance and DSP parameter block for 128 frames in
other memory, every `cmp 64` of the module (D: `0x50865f7d`, `0x50865fb3`, `0x5086602d`, `0x50866067`, `0x508663f8`,
`0x508664f5`, `0x50866aaf`, `0x50866bbe`, `0x5086752f`, `0x5086756d`, `0x508675c4`, `0x50867637`, `0x50867675`,
`0x508676da`), and a DSP program that takes 128 entries. E146's message is not E143's with a longer list (its entries
are 16 bytes), so its DSP program does not fit E143's code as it is (D for the layouts, I for the conclusion). The
candidate should not be tried on a camera.

**Run** (X): `node emu/test/test_ndinfo.mjs`, `bin/session.mjs` with the call op on E143 and E146: the rows marked X,
with steps 6 and 7 on both bodies. The copies are run as slices with the test's inputs, the list functions whole. The
control holds each body's readings to the other's limits and must find the 12 that differ. Not run: a take, the exposure
engine, the composite, the DSP.

**Open.** The exposure engine is read only around its counter, and only on E143; the DSP side's limit; how playback
shows the stop value; what the 117 extra buffers of E146 are for.

## Reproduce

Run from the repository root. The output directory must not already hold a firmware of the same name; the script
refuses to overwrite.

```bash
python3 tools/om1_nd128.py fw/OLY_E_143_1900_0000_0000.BIN --out-dir /tmp/om1-nd128-rebuild
```

It also reads the OM-1 Mark II main block from `unpacked/E146/` (`--donor`; `node emu/bin/fetch-fw.mjs --model E146`
writes it). The script accepts only the pinned SHA-256 of the source firmware and of the Mark II reference block, and writes the
candidate, the descrambled main block and the verification manifest. It does no flashing.

The excerpts in this directory, each a short objdump slice with main block file offsets as addresses:

- `E143-selector-original.dis`, `E143-selector-patched.dis`: the ND step conversion at `0x2d00ee..0x2d014e` before and
  after patch steps 1 and 2.
- `E146-selector-original.dis`: the same function in the OM-1 Mark II, for comparison.
- `E143-provider-patched.dis`: `0x2d163b..0x2d1662`, around the ND parameter read at `0x2d1650`, with the jump of
  patch step 3 at `0x2d165d`.
- `E143-tv-table-select.dis`: the Tv table selection at `0x2cf4e3`.
- `nd-strings.txt`: the `digital_nd_info` format string and the six ND Bayer buffer names, in both builds.

The next step, if any, is the DSP side of the composite: whether E143's DSP program can take more than 64 frames.
Without that there is no basis for a test on a camera.
