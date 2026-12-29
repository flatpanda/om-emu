# OM-1 to OM-1 Mark II: the feature gap and what could be unlocked

An analysis of the **descrambled** main code blocks (`blk00000000`, load address `0x50000000`) of the OM-1 v1.9 (E143)
and the OM-1 Mark II v1.3 (E146). The CPU is MN10300 / AM33 (`docs/firmware-container.md`). A first pass compared
strings and symbols; a second took the open questions down to disassembly with a `mn10300-objdump` built for the
purpose. Verdicts marked *(disasm-confirmed)* are ones where the function's control flow was actually read.

Related notes: [lens-gated features](../lens-gates/README.md), [ND128 experiment](../nd128/README.md),
[the .BIN container](../../docs/firmware-container.md).

## Headline verdict

**No feature exclusive to the OM-1 Mark II can be unlocked by flipping a bit** *(disasm-confirmed)*. E143 and E146 are
two separate, complete builds. The run-time mode gate `ModeCheck` / `getReasonCanExecute` allows or denies purely from
camera state: its reason enum (55 codes in E143, 62 in E146) has **no** `*MODEL*` / `*PRODUCT*` / `*CAPABILITY*`
input. Model handling is a construction-time factory plus a hard-coded single-model identity (E143 contains only
"OM-1"; "OM-1MarkII" appears 0 times). The only flag-like tables (`PRM_*`) live in each unit's camera FLASH and hold
calibration, serial, region and factory-adjustment status; no feature-enable field, capability bitmap or licence field
exists in FLASH or in the image (the API_ERROR table is byte-identical, 90 codes each). Enabling an exclusive feature
means **porting MN10300 code**, not editing a byte.

The gap is narrower than the marketing suggests, though, and two items turned out to be **small, concrete edits**
rather than full ports (see the candidates below).

String-level leads that started the search: the Mark II has, and the OM-1 lacks, Live GND / graduated ND
(`current GND tag`, `Half ND`, `ag_gnd_coef_a/b/c`, `ag_gnd_gain_min`, `ag_gnd_width`) and the expanded AF
(`SUBJECT SELECT`, `CAF_1ST2ND`, `CAF_HANDSHAKE`); both builds have the gating hooks `API_ERROR_NO_SUPPORT`,
`API_ERROR_DISABLE_FUNCTION` and `CAM_ENABLE_ALWAYS`. The two OE code blocks have the same size and load address but
differ in about 66% of their raw bytes, mostly address-shift noise, so the builds are compared at the string and symbol
level.

## How this binary has to be read

Do not treat the whole code block as one address mapping, and do not infer position-independent code from missing
`0x50xxxxxx` string references. In the ND helpers, relative code disassembly uses the `0x50000000` base, but the
strings and exposure tables they refer to resolve as **data_address = body_offset + 0x60021020**. For example, the
immediate `0x602f4eb6` at body offset `0x2d0372` refers to `digital_nd_info` at `0x2d3e96`, and eight Tv-table pointers
resolve with the same mapping. This is confirmed for these data, not as a mapping for every segment. Absolute
references work once the right mapping is used. (The emulator finds this run-time base for every body:
`node emu/bin/fw-survey.mjs survey`, `docs/model-survey.md`.)

Linear disassembly can still lose alignment on this variable-length ISA. Use known call boundaries, compare the two
builds' instruction idioms, and check data references against the actual contents. `tools/mn10300dis.sh` stays useful
for spot disassembly.

## Feature matrix

Gating: **none** = already in the OM-1; **build-absent** = compiled out of the OM-1; **build-partial** = the base is in
the OM-1, the extension is compiled out; **switch-case** = the pipeline is there, one code path is bounded lower.

| Feature | In OM-1 | Gating | Feasibility | Evidence |
|---|---|---|---|---|
| **Live ND ceiling ND64 -> ND128** | ND64 (step <= 6) | switch-case, then the composite's frame list | **not a small patch** *(2026-12-22)* | step selector: E143 @0x502d00f1 handles cases 1-6; E146 @0x502e7ef3 adds case 7 (`f9 02 07` = x7, absent in E143). ND = 2^step. The downstream pipeline does not accept step 7: the still composite's frame list holds 64 frames on E143, 128 on E146 ([ND128](../nd128/README.md)) |
| **GPS location state + "Record GPS Location"** | state tracked, no API | build-partial | **easy, additive** *(dependencies disasm-confirmed)* | `getGpsLocationState` is a thin 5 -> 3 state remap; the `GPS_STATE_*` enum and the BLE receive path are already in the OM-1. Delta: 1 method, a 3-value enum, 1 menu / SDK entry. Low value (UX) |
| **Configurable burst fps (CFPS)** | fps settings yes, SP2 CFPS no | build-partial | **cam.c port, no one-site patch** *(disasm-confirmed, 2026-12-14)* | `continue_fps` and `continue_fps_general` exist on E143 too (only the debug dump lacks their names) and read the same speed settings; the drive handler's two-flag gate (E146 0x503b95a6 vs E143 0x503b8e73) is Live GND joining Live ND; the delta is cam.c's SP2 sensor set-up, which gains CFPS while SP3 is dropped. See step 2 below |
| **Live GND / digital graduated ND** (headline) | no | build-absent | hard port | the whole subsystem is absent: `g_stLiveGndInfo` 0 vs 1, `ag_gnd_coef_a` 0 vs 2, `isGndFilterAdjustment` 0 in E143; new reason code `CHECK_IS_NOT_DIGITAL_GND_FILTER`. Distinct from Live ND above |
| **Human subject detection (AI)** | no | build-absent, plus model data | hard port | `DL_CPU0_COMPLETE_HUMAN_DETECT_DATA_SET` only in E146; needs the neural model blob too |
| **Subject Select / Subject Lock** | no | build-absent | hard port | `selectSubject` / `changeLockSubject` / `BLK_SUBJECT_SELECT` 0 in E143 |
| **C-AF rework / CAF_SH2** (C-AF in SH2 burst) | core yes, rework no | build-partial | hard port | 5 new CAF debug channels (slots 14-18: CAF_SH2, RECURSION_INFO, CROSS_SEQ, CROSS_PARAM_ALL, CAF_1ST2ND); the AF measurement core is byte-identical, so these are **new code paths with embedded tuning, not a retune** (moderate confidence) |
| **USB UVC / UAC webcam** | no | build-absent (USB class) | hard port | `LINK_PROTOCOL_WEB_CAMERA` only in E146; the OM-1 enum lacks the member |
| **Blackmagic RAW over HDMI** | no | build-absent, plus external hardware | hard port | `ctrlHdmiBlackMagic` / `VSDB Info BlackMagic` only in E146 |
| **Wi-Fi Camera Control / Suspend / DeviceLink REMOTE** | no | build-absent | hard port | `startWifiCameraControlMode`, `LINK_PROTOCOL_REMOTE` only in E146; the base Wi-Fi / DeviceLink is in the OM-1 |
| **HDMI HDR output (EOTF HDR10 / HLG)** | partial | build-partial | medium port | `set_hdr_ctrl[EotfPrm]` only in E146; the base `set_hdr_ctrl` is in both |
| **Focus-stacking lens gate** | yes | numeric (lens gate) | **menu: 1-site patch; function: untested** *(disasm-confirmed)* | gate `0x508c2863` needs lens byte `+0x1D133` == 1, set by a 12-ID OM body whitelist (tables at file `0x1f3d94`) **or** a lens-reported capability bit (FuncFlag[2] & 0x800). The whitelist is byte-identical across E143 / E144 / E146 / E147 (the 2 IDs the Mark II adds to the lens *recognition* list, 2138 and 15292, are not in this gate). Forcing the gate un-greys the menu for all lenses and no second gate was found, but the MAG_CNG magnification correction re-reads the flag itself, so a non-listed lens stacks with zero correction (result untested). See [lens gates](../lens-gates/README.md) |
| **50 fps SH2 / Pro Capture SH2 lens gate** | yes (per lens) | numeric (lens gate) | **menu: 1-site patch; function: untested** *(disasm-confirmed)* | gate `0x506ea4b1` sets property 15282 (0/1/2) from a 5-ID body whitelist (table at file `0x6f3955`) or lens bits (FuncFlag[2] & 0x2 plus `L_PRIVATE_ID_DATA` & 0x100). Present in E143 / E146 / E147, absent from E142 / E144. Forcing the gate lifts the 25 fps cap in the menu and no second gate was found; the per-lens AF focus-drive tuning (`0x50919617`) falls back to generic values for a non-listed lens that reports no 50 fps data (AF result untested). See [lens gates](../lens-gates/README.md) |
| **Anti-flicker during continuous shooting** | no | build-partial | hard port | the `anti_flicker_continue_interval` field is absent from the E143 struct |
| AF 1053-point grid, base subject categories, High Res, Live ND (base), Live Composite / Bulb, Focus Stacking, HDR still, Multiple Exposure, Keystone, Fisheye, all video specs, ProCapture SH1 / SH2, blackout-free, interval, custom modes | yes | none | already present | identical symbol and string counts |

## Unlock candidates, ranked by effort and value

1. **Live ND -> ND128**, no longer the most actionable finding (2026-12-22). The selector's difference is one extra
   `switch` case (step 7 = x7) in the digital-ND step processor (E143 @0x502d00f1). A patch adds the case-7 path and
   points it at an ND128 Tv entry. **Checked 2026-12-22:** the downstream pipeline does not accept step 7 (the
   composite's frame list is 64 entries, the Mark II's 128). The eight Tv tables and the six Tv / frame-count arrays are
   byte-identical in the two builds; they are indexed by exposure, not one entry per ND strength. An offline candidate
   that maps the ND64 slot to ND128 exists, and its 128 frames do not fit that list: see the [ND128
   experiment](../nd128/README.md).
2. **Configurable burst fps**: the fps settings are already on E143; the Mark II's SP2 CFPS is new cam.c code, not a
   small edit (step 2 below, 2026-12-14). Not blocked by hardware (same sensor and TruePic X). Medium value.
3. **GPS location state**: the easiest by dependencies (a thin accessor on existing state) but low value (UX only).

Everything else (Live GND, human detection, Subject Select, the C-AF rework, webcam, Blackmagic RAW, Wi-Fi control,
HDMI HDR) is a real port of an absent subsystem: hard, and human detection also needs a neural model blob. The
focus-stacking and 50 fps SH2 lens gates are fully mapped: each is one decision function plus a small body whitelist
and a lens-reported capability bit. A one-site patch un-greys either menu for every lens; a non-listed lens then runs on
generic per-lens tuning (zero MAG_CNG correction, default 50 fps focus-drive values), and whether that works is
untested; see [lens gates](../lens-gates/README.md).

## Next reverse-engineering steps

Tools: `tools/mn10300-objdump` and `tools/mn10300dis.sh` for spot disassembly, and the MN10300 ISA manual and the IDA
mn103 module (`BLOBS.md` says where to get them). For call-graph work, load each `blk00000000` into IDA (mn103 module)
as a flat little-endian image at base `0x50000000`.

1. **The ND128 patch:** the version-locked offline candidate and a no-op repack check are done, and the exposure tables
   match the Mark II's. The ND info consumer behind body offset `0x553f48` is traced (2026-12-22): the composite holds
   64 frames, so the candidate must not go on a camera; what is left is whether E143's DSP program can take more. The
   candidate remaps the ND64 slot instead of adding a seventh menu entry.
2. **Scoping the burst-fps port:** the drive-handler delta is mapped (the section below, 2026-12-14); what is left is
   cam.c's SP2 CFPS block and its inputs.
3. **GPS proof of concept:** trace `getGpsLocationState` from the menu / SDK actuator through the call graph to
   recover its exact body before writing the additive accessor.
4. **Before any flashing:** prove the whole unpack, patch, repack and checksum loop on a no-op change (patch a byte,
   rescramble, check the tail sum32 is 0, E143's own validation accepts it in the lab since 2026-12-23,
   `analysis/oly-fw-analysis/README.md` 9; confirm a camera installs it) before a real feature patch. Flashing can brick
   the camera.

## Reproduce

```
node emu/bin/fetch-fw.mjs --model E143    # downloads, verifies and unpacks the main code block into unpacked/E143
# for every block instead: mkdir -p unpacked/E143 && cd unpacked/E143 && python3 ../../tools/olyfw.py ../../fw/OLY_E_143_1900_0000_0000.BIN --dump
tools/mn10300dis.sh unpacked/E143/OLY_E_143_1900_0000_0000.BIN.blk00000000.OE.0100.bin 0x2d00f1 0x60   # for example the ND step switch
```

## Step 2: the drive-handler delta behind configurable burst fps (2026-12-14)

Tags: D read from the code or data, X executed, I inference, ? unknown. Addresses are disassembly notation
(`0x50000000` + body offset) unless given as run-time data addresses (`0x60021020` + offset, `0x62xxxxxx` RAM).

**Verdict.** The handler pair is TAKE's readout request, cam.c request 7 with packet type 6 (`emu/src/lab/take.mjs`
S-TAKEPIC), E143 `0x503b8e73` and E146 `0x503b95a6` (D: the port, `PORTS.E146[0x503b8e73]`, and `bin/xto.mjs`). Its
two-flag gate is **not** burst fps: the second flag is Live GND joining Live ND (D). Burst fps is already configurable
on E143: TAKE's fps writer, its choice function and its default bound are in both builds, the choice function the same
bytes but for a call displacement, reading the same three speed settings (D). There is no fps table to port and no
E143 patch site for this row. What the Mark II adds near fps is in cam.c's continuous-shot sensor set-up (SP2 with a
computed CFPS, SP3 gone), which is not a one-site edit. The `--patch` session was not run: no patch has evidence.

**The handler delta (D).** The request gets TAKE's context in a0 (`0x62a4a358`, E146 `0x62a77988` by the port; the
same context `docs/hle-gaps/4.3a.md` 4.3.13 reads). E143 offsets, then E146's:

| What | E143 `0x503b8e73` | E146 `0x503b95a6` |
|---|---|---|
| request block | context +2896 | +3100 |
| slot mask 0x400 at block +128 (`0x503b8eaf` / `0x503b95e2`) | +3640 == 0 | +3768 == 0 and +3808 == 0 |
| packet kind 1024 (kind function `0x503b9326` / `0x503b9a5e`) | +3640 == 1 | +3768 == 1 or +3808 == 1 |
| packet +4 bits 0x2000 / 0x1000 (`0x503b8ed7`) | +3684 == 2: 0x2000 with +3688 == 1, else 0x1000 | absent |
| mask bit 0x20 | kind & 0x80, or kind 0x400 with +3641 == 0 | kind & 0x80, or kind 0x400 with +3768 == 1, +3769 == 0 |

Gate bytes: E143 `fa 42 38 0e a0 00 c9 06 2c 00 04 61` (`movbu (3640,a2),d0; cmp 0,d0; bne; mov 1024,d0; mov
d0,(a1)`); E146 `fa 42 b8 0e a0 00 c9 0e fa 42 e0 0e a0 00 c9 06 2c 00 04 61`. Beyond the table the two functions
differ only in the context fields' offsets and the call displacements.

**What the flags are (D unless tagged).** Standby's entry copies the take's mode record into the context
(`docs/hle-gaps/4.3a.md` 4.3.13): record +19 is +3640 on E143 (`0x503b0acf`, `0x62a4b190`) and +3768 on E146; E146's
record has a new byte +20, copied to +3808 (`0x503b0f0f`, `0x62a78868`), and its later fields sit 2 bytes on (E143 +22
-> `0x62a4b1bc`, E146 +24 -> `0x62a78894`). RdyStart's mode builder (E143 `0x503c28c7`, E146 `0x503c30d7`) fills the
first: its byte +17 is `0x503c464c`, setting kind 7745 not 0 (0 where +0 is 2, the request's bit 9 is set or the Rdy
word's bit 0 is). E146's builder keeps it and adds +18 from a new function `0x503c4e5a`, the same form on kind 43329
(`fc cc 41 a9 00 00` at `0x503c4e71`; E143 never loads 43329). Through the store's id table (`0x606217e4`, `{u16 kind,
u16 index}` per id, `docs/om1-settings-spec.md` 2) and block 2's names (section 10): kind 7745 is id 1679
`MODE_DIGITAL_ND` on both, 43329 is id 2138 `MODE_DIGITAL_GND` on E146 (E146's table at `0x6060a0b8`, the one place
with E143's first 64 bytes; that it runs past E143's 2128 ids is I, the name read there is the expected kind of name).
E146's TAKE reads +3808 at 17 sites (`0x503b143f` .. `0x503b722a`, absolute loads of `0x62a78868`). So the readout's
second flag is Live GND sharing Live ND's readout kind: it belongs to the Live GND port (the matrix's hard port), not to
burst fps.

**Burst fps in TAKE, both builds (D).** The fields the matrix counted as new exist on E143: `continue_fps` at context
+3124 (`0x62a4af8c`, E146 +3326 `0x62a78686`) and `continue_fps_general` at +3126; E143's debug dump (`0x503bb1c5`)
prints `continue_mode` and then `uhs_cont_speed`, E146's (`0x503bba1c`) names the two between them. The writer (E143
`0x503b7b5e..0x503b7c61`, store `24 34 0c f1 7c f0 78` at `0x503b7c5c`; E146 `24 fe 0c f1 7c f0 78` at `0x503b834f`)
takes the choice function E143 `0x503b96ff` / E146 `0x503b9e26` (0x43 bytes, equal but for the call at +0x38): with
continue mode 3 or 4, 600 when byte `0x62a4b384` or context +3434 == 2, else 150; otherwise the property read
`0x500417da` of kind 21506 `MODE_ZERO_TIME_LAG_SPEED_LOW` (when `0x62a4b384`), 61762 `MODE_ELECTRIC_SHUTTER_SPEED_LOW`
(when +3434 == 2), else 30658 `MODE_CONTINUE_TAKE_SPEED_LOW`. It is bounded by the default function E143 `0x503b9742` /
E146 `0x503b9e69` (equal bytes: 600 / 150 / 200 / 100), capped at 100 under context +3136 at 1. `continue_fps_general`
(E143 `0x503b108e`, E146 `0x503b155c`) is `continue_fps` when the continue mode is 0 or `continue_fps` is not 0; in mode
4 one of kinds 23714 / 23730 / 23746 / 23762 (`MODE_ELECTRIC_SHUTTER_SPEED_SH1` / `_SH2`, `MODE_ZERO_TIME_LAG_SPEED_SH1`
/ `_SH2`) by record byte +22 (E146 +24) at 1 or 2 and `0x62a4b384`, else 600; otherwise the default bound. The values
are tenths of fps (I: 600 / 150 / 100 against the bodies' published rates). The two deltas on this path are High Res's,
not a setting: E143 `0x503b7baa` gives 240 where +3604 (`MODE_PIXSHIFT_SR`, builder +6) and +3605
(`MODE_PIXSHIFT_SR_HANDHELD`, +7) are 1, 0 with +3604 alone; E146 `0x503b82ad` gives 0 for High Res; E146 `0x503b15d4`
makes `continue_fps_general` follow `continue_fps` outside mode 4 when both High Res bytes are 1, a gate E143 lacks
(`0x503b1103`).

**cam.c's sensor side (D, body offsets; the code's run-time base ?).** E143's continuous-shot set-up (body
`0x19dc90a..0x19dcbaa`) tests bits 0x200000 / 0x400000 / 0x800000 of d3 for SP1 / SP2 / SP3, writes the mode words
0x80 / 0x2080 / 0x1080 into two records (+4; +16 8 / 16 / 16) and logs `RS-ULTRA(CAM_STILL_TYPE_CONTINE_SHOT_SPn) [%d]
FPS`. E146's (body `0x19e6be0..0x19e6dfa`) has SP1 and SP2 only; SP2 writes 0x80 and +16 16 and a halfword at +36 of
both records, computed by two calls (body `0x19e6da7`, `0x19e6db0`) from a pointer at +16 of the structure its frame
holds at (20,sp), and logs it as `[%d] CFPS`. So the Mark II runs SP2 at a computed frame rate on the standard mode
word instead of E143's two fixed SP2 / SP3 sensor modes. That the mode words 0x2080 / 0x1080 are what the readout's
0x2000 / 0x1000 bits select is I (d3's source is not traced).

**Patch site.** None for this row: E143 already reads the user's three speed settings, and the Mark II's CFPS is new
code in cam.c (two calls, a record field, and whatever reads +36), not an edit of E143's. The only fixed fps constants
on TAKE's side are the choice function's `2c 58 02` (600) at E143 `0x503b9710` and `2c 96 00` (150) at `0x503b9715`,
shared with E146; what the sensor does with a changed value is untested. `emu/test/test_burstfps.mjs` (bin/test.mjs
"the burst-fps delta (E143, E146)") pins every address and byte above on the two unpacked blocks, with controls that
E146's gate and kind 43329 are nowhere in E143.

**Open.** Who fills record byte +20 on E143 (+3684, the SH1 / SH2 byte by the settings it picks: I) and what the word
at +16 of cam.c's SP2 structure is on E146; whether d3's bits are the readout packet's; the run-time base of the cam.c
code at body `0x19dc000`. E146's `anti_flicker_continue_interval` (+3850) is written at `0x503ba6b3` from a call to
`0x503ba7c3` with no paired E143 code: it belongs to the anti-flicker row. The matrix row for this feature (and
ROADMAP's) should be re-scoped from "small, localised" to the cam.c SP2 port.
