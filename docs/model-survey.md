# Model survey

Every body firmware the vendor's updater API served on 2026-10-19, what the lab's port pipeline makes of each one, and
where each ported body stands. This is the baseline for the multi-model plan in `ROADMAP.md` "Multi-model". Tags as in
the specs: **X** executed or measured (the command is named), **D** read from the firmware, **I** inference.

Terms used below: a body's *port* is its address table and firmware facts in `emu/src/fw/ports.mjs`, written by
`emu/bin/port.mjs`; *paired* is the number of instructions the cross-build map pairs with E143's, *unmapped* the lab's
E143 addresses it cannot place; a *rule* reads a fact from each firmware (`emu/src/fw/facts.mjs`, each pinned on every
unpacked body in `emu/test/test_facts.mjs`); `port_via` names a reference body a port is chained through ("The chained
port" below); the *tft child* is `bin/modelcheck.mjs`'s session child on the TFT (`OM_EMU_MODEL=<code>`, start then
S1); *curl-drive* is the interactive player (`emu/play.sh --no-browser --model <code>`) driven over its HTTP API: its
status until it settles, a frame and S1. Stand-ins (S-...) and harness rules (H-...) are listed in the player's
status and in `emu/src/lab/playui.mjs`.

## How it was run

1. Probe: `node emu/bin/fw-survey.mjs probe 100 199` asks the API for `OLY<code>000000000` over E100..E199. 32 codes
   answer (table below); E148..E199 answered nothing on 2026-10-19, and E148 has since been served v1.1 on 2026-10-28 as
   the OM-5 Mark II (finding 65), so the new OM System PEN is still not served (X).
2. Fetch: `node emu/bin/fw-survey.mjs fetch <code> ...` puts each `.BIN` with its reply under `fw/` (E140 and later) or
   `fw/old/`; the digests are in `BLOBS.sha256`. The six `.BIN`s pinned before this survey (E118, E122, E125, E134,
   E139, E142) downloaded again with the same digests, so none of these releases changed since 2026-10-06 (X).
3. Survey: `node emu/bin/fw-survey.mjs survey` walks each `.BIN` (blocks, checksums), expands the main block's
   olycompress sections, and reports the run-time base, the MMIO family and the resource block's form (the columns are
   defined in the tool's header) (X).
4. Port trial: each body with an image base in the 0x60000000 range, and the older ones for comparison, got a minimal
   `MODELS` entry (identity, digests, E143's panels) in a scratch copy of `emu/`, and `bin/port.mjs` ran on it (X).
   `res_prefix_sha256` was skipped for a resource block without olycompress, on which `port.mjs` throws.
5. Session trials: each tier A-C body then got its committed `MODELS` entry (`src/fw/models.mjs`: digests,
   `image_base`, `board.family`) and its port, and opened a play session through the tft child and, once it built one,
   through curl-drive. The Lab column below is the state as of 2026-10-23 (`bin/modelcheck.mjs --no-port`).

## The bodies

Main: the main code block (flags 0x0100) in MiB, with its olycompress sections. Base: the run-time base of the image
with the share of its pointers that land on a string start (E143: 7.5%). Res: whether the resource block (flags 0x0101)
holds olycompress blobs. Paired / unmapped: the port trial against E143, before any body-specific work (the ports
through a reference place more; "Per-body status" has their figures).

| Code | Body | fw | Main | Base | Res | Paired | Unmapped | Lab |
|---|---|---|---|---|---|---|---|---|
| E143 | OM-1 | 1900 | 32.0 | 0x60021020 (7.5%) | olycompress | - | - | the lab's build; its card a real FAT32 card since finding 19 |
| E146 | OM-1 II | 1300 | 32.0 | 0x60021020 (7.6%) | olycompress | 5.55M | 3 | modelcheck passes (TFT and EVF; the count probe since finding 18) |
| E147 | OM-3 | 1100 | 32.0 | 0x60021020 (7.5%) | olycompress | 5.25M | 5 | modelcheck passes (since finding 18 with the count probe) |
| E148 | OM-5 II | 1100 | 23.7, 2 sections | 0x60021020 (7.5%) | olycompress | 2.47M | 49 | through E144: modelcheck passes (TFT and EVF; the count probe and its card native; the ListMenu memories 1909/1910 read at vtable slot 8, finding 65) |
| E144 | OM-5 | 1200 | 23.7, 2 sections | 0x60021020 (6.6%) | olycompress | 2.15M | 45 | modelcheck passes (TFT and EVF; the count probe since finding 18) |
| E139 | E-M1 III | 1600 | 26.0, 2 sections | 0x60021020 (6.6%) | olycompress | 2.08M | 44 | through E144: modelcheck passes (TFT and EVF; the count probe since finding 18) |
| E134 | E-M1X | 2400 | 26.0 | 0x60021020 (6.5%) | plain | 2.03M | 46 | through E139: modelcheck passes (TFT and EVF; the touch task's send, finding 11; the count probe since finding 18; the card native since finding 23) |
| E137 | E-M5 III | 1700 | 23.9 | 0x60021020 (6.7%) | plain | 1.71M | 68 | through E144: modelcheck passes (TFT and EVF; the count probe since finding 18) |
| E142 | E-P7 | 1100 | 25.0 | 0x60020020 (7.2%) | plain | 1.47M | 74 | through E144: modelcheck passes (no EVF; the callback ids, finding 12; the shots query and the count probe, findings 15 and 16) |
| E140 | E-M10 IV | 1100 | 25.0 | 0x60020020 (7.2%) | plain | 1.44M | 77 | through E142: modelcheck passes (TFT and EVF; format 9 and the lens record, finding 13; findings 15 and 16) |
| E125 | E-M1 II | 3700 | 22.0 | 0x60021020 (7.1%) | plain | 1.29M | 71 | through E134: modelcheck passes (TFT and EVF; the count probe since finding 18) |
| E145 | TG-7 | 1103 | 19.5 | 0x60021020 (7.5%) | plain | 1.10M | 81 | through E142: modelcheck passes (TFT, the card native, the count probe; MENU answers its date and time setting at the start, finding 22) |
| E133 | E-PL9 | 1101 | 25.0 | 0x60400020 (7.2%) | plain | 1.04M | 83 | through E142: modelcheck passes (TFT, no EVF; the count probe and its card native) since UI_IN's boot key is the power switch's (finding 20); before, its start went to the battery insertion's boot service, which creates no GUI |
| E130 | E-M10 III | 1200 | 25.0 | 0x60400020 (6.9%) | plain | 1.02M | 82 | through E142: modelcheck passes (TFT and EVF; findings 11, 14 and 16) |
| E129 | TG-5 | 1101 | 25.0 | 0x60400020 (7.1%) | plain | 0.94M | 93 | through E145: modelcheck passes (TFT, no EVF; the card native, the count probe; MENU answers its date and time setting at the start) since the charger's transfers on serial channel 9 are served (S-SIOIIC, S-CHARGER, finding 24); its settings store since S-BOOTSTAGE (finding 20) |
| E132 | TG-5 (KOUICHIRO) | 1300 | 25.0 | 0x60400020 (7.1%) | plain | 0.94M | 93 | through E145: modelcheck passes (TFT, no EVF; the card native, the count probe; its date and time setting has no Cancel, the clock is set) since the charger's transfers are served and S-MODACK answers its industrial category and logger modules (finding 24); its deferred send since finding 21 |
| E118 | E-M5 II | 4100 | 20.4 | 0x60021020 (7.2%) | plain | 0.80M | 123 | through E122: `bin/modelcheck.mjs` passes on the TFT and the EVF with its card native, the frames composed, the count probe with INFO's redraw (findings 28, 32-34, 37, 43-45, 48, 50-52, 56, 61) |
| E122 | PEN-F | 3101 | 20.4 | 0x60021020 (7.2%) | plain | 0.79M | 123 | through E130: `bin/modelcheck.mjs` passes on the TFT and the EVF with its card native, the frames composed, the count probe with INFO's redraw (findings 28, 31, 35-42, 47, 61) |
| E120 | E-M10 II | 1400 | 20.4 | 0x60021020 (7.4%) | plain | 0.76M | 122 | through E122: `bin/modelcheck.mjs` passes on the TFT and the EVF with its card native, the frames composed, the count probe with INFO's redraw (findings 28, 32-34, 37, 43, 46, 49, 50, 53-56, 61) |
| E113 | E-M10 | 1400 | 18.0 | 0x7d991020 (7.4%) | plain | 0.88M | 155 | not tried (base) |
| E109 | E-M1 | 4600 | 17.0 | 0x6daf1020 (7.2%) | plain | 0.76M | 139 | not tried (base) |
| E126 | E-PL8 | 1100 | 18.0 | 0x7d971020 (8.2%) | plain | 0.74M | 140 | not tried (base) |
| E117 | A01 | 1400 | 18.0 | 0x7d971020 (8.8%) | plain | 0.69M | 142 | not tried (base) |
| E115 | E-PL7 | 1400 | 18.0 | 0x7d971020 (8.0%) | plain | 0.66M | 141 | not tried (base) |
| E121 | TG-4 | 2000 | 18.0 | 0x7d991020 (10.9%) | plain | 0.50M | 179 | not tried (base) |
| E111 | STYLUS 1 | 2004 | 15.0 | 0x7e0e1020 (8.1%) | plain | 0.44M | 187 | not tried (base) |
| E108 | E-P5 | 1800 | 15.0 | 0x7e101020 (8.0%) | plain | 0.42M | 188 | not tried (base) |
| E100 | E-PL5 | 1600 | 13.5 | 0x7e421020 (8.3%) | plain | 0.30M | 215 | not tried (base) |
| E101 | E-PM2 | 1600 | 13.5 | 0x7e421020 (8.3%) | plain | 0.30M | 216 | not tried (base) |
| E112 | E-PL6 | 1400 | 13.5 | 0x7e421020 (8.5%) | plain | 0.30M | 215 | not tried (base) |
| E106 | TG-2 | 1100 | 14.0 | 0x6e465020 (9.6%) | plain | 0.25M | 230 | not tried (base) |
| E110 | TG-2 Limited | 1100 | 14.0 | 0x6e465020 (9.6%) | plain | 0.25M | 230 | not tried (base) |
| E107 | TG-630 | 1100 | 14.0 | 0x6e485020 (9.7%) | plain | 0.25M | 233 | not tried (base) |

A port considers the 936 32-bit hex literals of the lab's ported sources (`emu/src` but `util`, `core` and `fw`);
"unmapped" counts the ones the lab uses that the map cannot place.

## What the survey shows

The counts are those of the 32 bodies of 2026-10-19. E148, served since 2026-10-28 (finding 65), makes 33: it has the
same container and reset head, E144's MMIO bases (30 bodies with them), the base 0x60021020, two olycompress sections
in its main block and an olycompress resource block (X).

1. **One container and one CPU across 2012-2025.** All 32 `.BIN`s walk to their end and every block's checksum is 0;
   every main block starts with the same AM33 reset head (`fafcfff0 cbcb f8fefc fcff..`: `and 0xf0ff,psw; nop; nop;
   add -4,sp; calls ...`), the first 32 bytes equal up to the call displacements (X). `src/fw/olyfw.mjs` walked them
   all unchanged.
2. **Two MMIO families, split at TruePic X.** E143, E146 and E147 load the ISC at 0x97000000 and the VSC at 0x9bb80000
   (E143's board); every other body, back to the 2012 E-PL5, loads the ISC at 0x8fe00000 and the VSC at 0x9c000000
   (E144's board), and all but E100, E101, E106, E107, E108, E110, E111 and E112 also the OSD engine at 0x9c100000 (D:
   mov imm32 counts, fw-survey). The board E144 needed (kind-2 VSC, its interrupt controller, timers, SCPU offsets) is
   therefore the board of 29 bodies, not one; how far its register layouts carry is not checked (I).
3. **One run-time base per body, eleven in all.** 0x60021020 (E143's) for the E-M5 II, PEN-F, E-M10 II, E-M1 II,
   E-M1X, E-M5 III, E-M1 III, TG-7 and the OM bodies; 0x60020020 for the E-M10 IV and E-P7; 0x60400020 for the TG-5s,
   E-M10 III and E-PL9; one of 0x6daf1020, 0x6e465020, 0x6e485020, 0x7d971020, 0x7d991020, 0x7e0e1020, 0x7e101020,
   0x7e421020 for each of the other 14 (X). The lab once wrote 0x60021020 in about 13 places; it now reads each model's
   `image_base` (checked against the reset head's jump, `src/fw/facts.mjs` `imageBase`), and `src/fw/xmap.mjs` takes
   each build's base as an argument (`baseA`, `baseB`).
4. **Compressed sections only on E139 and E144.** Their main blocks hold two olycompress sections each (about 11.5 MB
   raw in all) that `src/fw/expand.mjs` expands; every other body's image is stored as it runs (X).
5. **Resources: one index, two forms.** Every resource block starts with the same index of {address, size} pairs whose
   first entry is the block's header load address + 0x800 (D, all 32). Only E139, E143, E144, E146 and E147 store
   olycompress blobs; the others' blocks are plain. The lab's resource origin is index entry 0 minus the 0x7e0-byte
   index area, which serves both forms (`resources.mjs` `origin`).
6. **Code similarity to E143.** The OM-1 line (E146, E147) pairs over 5M instructions. E139, E134 and E144 pair
   2.0M-2.2M; E139 and E134 leave 44 and 46 addresses unplaced without any override, as many as E144 does with its 85.
   Then E137 1.7M, E140 / E142 1.45M, E125 1.3M, E145 1.1M, the 0x60400020 bodies about 1M, the other 0x60021020
   bodies (E118, E120, E122) 0.8M, and the 14 bodies at other bases 0.25M-0.88M (X).
7. **The first trials' stops became rules.** Every stop the first session trials hit was fixed by reading the firmware
   rather than per model: the mode dial (the UI_IN group records point into RAM the reset head fills, now preloaded
   from the reset head, `resetHead`, with the group count from the firmware's own search, `play.mjs` `uiin_layout`),
   the resource origin (plain blocks, item 5), the language table (the lab had subtracted E143's base), E143's
   ListMenu tab tables (a fact read by `listMenu`: present on E143, E146, E147 and, since finding 65, E148), the RTOS
   hook OlyTaWu and
   CPU 0's init task (`taWu`, `initTask`), errlog (`errlogEntry`: the callee after `mov imm32,d0` that tests the id's
   module, `lsr 24,Dn; cmp imm8,Dn`), the interrupt vectors' page (`vectorPage`: `0x6041xxxx` on the `0x60400020`
   bodies, `0x6003xxxx` elsewhere), the CHANGE task (`displayChangeTask`, by its start trace "[CHG] CHG MAIN S"), the
   touch panel (`touchI2c`, `touchOpen`, `touchDriver`, `touchArgs`), the GUI canvas and OSD banks (`guiCanvas`), the
   remaining-shots query (`shotsQuery`) and the DRAM size (`dramSize`). A rule change re-ports every body
   (`node emu/bin/port.mjs all`), and the rules already served bodies not yet run: on their re-ports they placed the
   shooting service's start on E125, E129, E132 and the E118 family and the function-direct start on E125, and
   corrected E125's AE init (X: the `PORTS` diffs).
8. **The per-body cost** (step 3 of the plan, X: the stop sequences recorded with the E134 and E137 ports). E134 met 12
   stops (init task, the GUI message take, the touch panel's I2C, the display task init, the EVF period word and vtotal
   getter, the display open's frame wait, its software-timer sleep, the dial select, H-G4SET, the AE init, the shooting
   service, a function entry paired one instruction late) and E137 10 (H-VECINIT, init task, the GUI message take, the
   EVF period word, H-G4SET, the touch mask, the function-direct start, the play component's wrappers, K-CRT-134D, the
   USB-disconnect power-off). Each took one session step of reading the firmware; 7 of each became rules or mechanisms
   that serve every body. The TG-7 (E145) and the E-M1 II (E125) cost the most: almost every stop a new rule.
9. **The starts were USB starts** (2026-10-23, multi-model step 7). On every E144-family body but E134, S1 and S2
   released nothing ("down without the shooting service"), because the application had ended its shooting service 91 ms
   after starting it (X, E144: startShootingService's trace load `0x50860ead`, then endShootingService's `0x50857390`
   from the shooting state's end `0x50d12bd6`). The cause is the idle image of S-KEYBITS, which set the switches' bits
   to 0 (but the monitor's and the dials') whatever their polarity. On E144 the USB connection `0x0400` (group 1,
   polarity 0) was then in state 0, a cable: the shooting service start publishes module event `0x02000400` for it
   (`0x5083a349`, called at `0x508f962a`, the state read by `0x5083a00d` through `0x5030620a(0x02020400)`), the
   application's module-event broker makes it event 8 (`0x50837bd2`), which E144's name table calls OLY_USB_CONNECTED
   (`0x60fcca58`) and CA_MAIN's translation table turns into `0x01060000` (`0x60fc8d20`, entry 262), and the shooting
   state takes it with the command PC_START_PC_USB_SELECT, which leaves shooting for the PC state (D; X, the
   application's trace calls `0x50d19e11`). The next event took the PC state's USB-disconnect handler (`0x50cf0da1`),
   whose power-off post S-NOPOWEROFF stepped over. E134 alone reads `0x0400` at polarity 1, so its bit 0 was state 1, no
   cable, and only E134 took S2 (X). E144's and E137's power lever `0x000c` has polarity 1, so it was off too: with no
   cable and the lever off E144's start powers off (the loop `0x5004da5b`, X; its IO expander driver's failure reset,
   hle-gaps/4.7.md 4.7.63), with both in their other states it
   reaches shooting and S2 writes its card image (X). The idle image now sets these two switches by state on every
   ported body (`src/lab/play.mjs` IDLE_SWITCH_STATES: the lever on, no cable) but in the group of the HDMI report,
   which the firmware's group-4 producer pushes from its own image: on E146 and E147 `0x0400` is there, the SCPU port
   scan's, and the producer's next push undid the lab's level (X: their HDMI plug test), so the E143 family keeps
   state 0 as before. S-NOPOWEROFF is retired: no body's start reaches the post any more (X: E144, E139, E137, E142,
   E140, E125, E145, E130).
10. **The E144 family's EVF start** (2026-10-23). The EVF session stopped in the vsync wait at `0x501850f6` (E144):
   its first EVF open (DISPLAY cmd 2's first-open branch `0x501711da`) powers the TFT down first, which waits for a
   TFT frame (`0x501829f8(1)`), then powers the EVF up, writing the EVF's vertical total SYNC8 `0x380` (`0x500221e8(2)`,
   its timing writer `0x500231e5` picks SYNC2 or SYNC8 by the device, D), then creates the task DISPLAY_CHANGE
   (`0x501747fd`, X). The harness had moved channel 0 to the EVF's timing bank before the open, so the TFT's frame
   never came. The kind-2 channel now runs from the bank whose vertical total the firmware wrote last (I), at that
   bank's line time (`src/dev/vsc.mjs`); the change task's entry is read by a rule (`displayChangeEntry`, fact
   `display.change_entry`) and the kernel starts it natively; and the EVF's OSD planes are scaled (RSZ18/24/30 `0x11`
   with steps `0x9fc`), which the kind-2 compositor now samples as E143's OSD scaler (I, `src/dev/vsccompose2.mjs`).
   The EVF then shows its 1024 x 768 shooting screen on E144, E139, E137 and E125 (X: frames).
11. **The touch task's synchronous command** (2026-10-23, step 7 round 2). E134's and E130's first EVF open sends cmd 5
   synchronously to queue 151 (E134, from `0x50210cc4`; E130 queue 150 from `0x50201120`) after its change task. The
   receiver is the touch task (E134 `0x50217e3f`, the port's place of E143's `0x501e3eac`): its loop waits on its event
   flag (`0x60041710`, mask 9), receives from the queue when bit 8 is set (`0x60041972`, at `0x50217eb2`), runs the
   command through a jump table (`0x602424f4`; cmd 5 traces "TP_SETUP_SELFRUN_START" and runs the touch panel's
   power-up sequence, `0x5017c100`) and replies only where the message's word 0 names a reply queue (`0x50217fd8`, D).
   E143's touch task has the same loop (flag `0x6004306c`, queue `0x600432e8`, bit 8, D). E137 runs the same sequence
   inline in its display task (`0x501625d7..`, D), so it never met the send. The rule `touchQueue` (fact `touch_task`)
   reads the flag, the queue and the bit on the twelve bodies with a touch task (bit 8 on all, X) and places E143's
   touch flag word, which the maps had put beside the task's own flag on E125, E130 and E133 (X); S-TPSEND
   (`src/lab/play.mjs`) runs the touch task's loop for a synchronous send from a display run, as a DISPLAY send runs
   the DISPLAY loop, with word 0 at 0. The power-up's 40 ms wait for the touch panel's interrupt times out
   ("TP_DRV_INT_WAIT TIME_OUT"); before the play bring-up sets the lab microsecond clock it takes 40,001 lab sleeps of
   2 ms, as E137's inline copy of it does at its starts (150,001 on the TFT, X; why the counter advances one per read
   then is not read). (Since finding 64 the us clock runs on lab time from the reset, and since findings 74 and 75, in a
   session with touch, the touch init runs before the open and S-TPINTWAIT answers the wait.) The camera application's
   own synchronous requests to the touch task (E143's cmd 8 through its API
   sender `0x503ec110`) stay S-MODACK's: run through the touch task too, they changed 26 golden sessions (X).
12. **The shooting callbacks' ids are per build** (2026-10-23). E142's PLAY after S2 stayed in shooting because its
   still state stayed in `0x5101` after a release, where E143's returns to `0x5100` at END_SHOOTING_PICTURE, so the
   state's procReady found no key to take (X: the state word at the state machine's store, E142 `0x50cd3053`, E143
   `0x5107e614`). S-RELSEQ posted E143's CBS ids, and E142 numbers CBS_END_SHOOTING_PICTURE 369 in its CBS name table
   (`0x60a6c7f4`), where E143 has 211; E142's callback handler (`0x50cd6b5a`) looks the id up in a hashed table that
   holds no 211 and posted nothing (D). E140 and E133 number it 369 too; every other name S-RELSEQ posts has E143's id
   on all 18 expanded images (X). The rule `cbsIds` (fact `cbs`) reads each name's id. Next, E142's playback set
   variable 226 with 2 bytes, which the menu record observer refused: 226 is E143's menu viewer record (2428 bytes,
   one site, D) and another variable on every other body read (2 bytes on E142 and E140, 382 on E144, 152 on E146,
   D), so the observer runs on E143 alone.
13. **The OSD bitmap format 9 and the lens record** (2026-10-23). E140's S1 drew its AF frame with bitmaps of format 9,
   which the engine model refused. Read from the data: in E140's resource block 7419 places with format 9 decode as
   8-bit tokens of a 2-bit colour index over a 6-bit run to exactly width x lines, 7379 of them up to the next bitmap's
   header (X, a byte scan); the E144 family's blocks hold 4300-7700 each, the E143 family's none (X); E140's AF frame
   draws them with the inline table [0, 0x21, 0x20, 0x1f] (D). None is wider than 32 or has a run over 32, so that bit
   5 is the run's is I. With the format the next stop was a division by zero in the focal-length interpolation
   (`0x500d96d1`): S-LENS had written the 12-40's zoom steps at E143's offset in E143's buffer. The E144 family keeps
   the record's zoom table at +1156 (E143 +1164; E130 and E133 +644, D at each port's place of E143's focal-length read,
   rule `lensZoomTable`), and its lens driver's init points the record at a static buffer of its own (E140
   `0xa2682d00`, from `0x501d2284`, rule `lensStatic`; ten E144-family and three E118-family bodies, none of the E143
   family, X), which the lab does not run; at E143's buffer the bytes on E140 held a nonzero flag (+35366) that sent
   the interpolation down the dividing path (X). Fact `lens_record` gives both.
14. **E130's AF upload and E145's frame plane** (2026-10-23). E130's AF upload is `0x50022dd8` (a hand override): its
   one caller `0x50605bc1` passes `mov 3,d0`, the count and the frames as E142's caller `0x5063ef07` passes them to
   E142's `0x50025d21`, and its body is E142's without the first call (D). E145's frame plane has the mode set
   (`0x5002264b`, modes 0 to 3) and two uploads, mode 1's (`0x500226e9`) and mode 2's (`0x5002272c`, five halfwords,
   four callers), but no function of the AF upload's shape (mode 3, a frame count and frames, D); which of them carries
   the TG-7's AF frame is not read.
15. **The remaining-shots query is the one getAvailableShootCount makes** (2026-10-23, step 7 round 3). E142 and E140
   showed "Card Full" from the start on because S-CARD answered nothing in their sessions (X: a count of S-CARD's
   hook calls), so their count was the count function's own, 0, on a card with no file system (I). The application
   asks for the count in `OlyHfwOpeShoot::getAvailableShootCount` (E143 `0x50ad893e`, which the handler of the HLS API
   `0x20116`, `0x50b5025f`, calls), and the GUI's card-full test reads the API (E143 `0x51055c38`, E130 `0x50c26f65`:
   1 where the count is 0, D). The method's callee is the query proper on the E143 family, E144, E139, E134, E137 and
   E125 (E143 `0x50419164`, called at `0x50ad89d6` and `0x50ad8a51`) and module `0x2800c`'s three-argument wrapper of
   the count on E142, E140 and E145 (E142 `0x502c79db` from `0x5076b263`, E140 `0x502d63a0`, E145 `0x502ceb73`) and on
   E133, E130, E129 and E132 (D). The rule had placed the callee of a store under a lock in a component whose init
   message is sent amid the Wi-Fi manager's app-protocol sequence (E143 `0x517fdb32`, storing to `0xa320c08c`; the
   init's sender is called at `0x517ecc22`, D); no session runs it (X), and on E142, E140 and E145 it calls the query
   proper (E142 `0x502d2e89`), which their application does not. The rule `shotsQuery` now reads the method (between
   its start and end traces, the callee whose result it stores with `movhu d0,(An)`, but for its settings read): the
   same place on 15 of the 18 images, E142's, E140's and E145's moved (X). S-CARD then answers E142 27 times, E140 27
   and E145 10 in a session, and E142 and E140 show 999 shots (X: frames). Where the method's gate holds (setting 477
   is 1 and 484 is not 0 on E143) it takes a kept count from setting 1436 instead of the query (D); no session took
   that branch (X). "E134's session makes no shots query" (round 2) was read from the camera application's log, which
   each step drains: S-CARD's hook counts 4 calls in E134's TFT and EVF sessions (X).
16. **The count probe** (2026-10-23). `bin/modelcheck.mjs` now checks after S1 that the screen draws S-CARD's count:
   three windows of six frames 300 ms apart at 999, 777 and 999 again; pixels that hold one value through the first
   window and another through the second must exist and be back through the third (pixels that change within a window
   are left out: E146's ISO item blinks from about 2.4 s after S1 on, X). It fails E142 and E140 before finding 15 and
   passes them after it, and passes E130; the count is at 660,448-710,473 on the 720 x 480 TFT and 929,718-1010,759 on
   the EVF (X). Until finding 18 it failed E143, E146, E147, E144, E139, E134, E137 and E125 on the TFT and the EVF:
   their screens did not follow S-CARD's count (the EVF shows an orange 0, the TFT no count; identical frames at 999 and
   777, X), though their application's method is answered. Only the E142 lineage's GUI has a count item that asks the
   API (E142 `0x50e1af20`, through API slot 36, storing the count at +8 of the item; the store's byte form occurs once
   on each of E142, E140 and E130 and on none of E143, E144 and E134, X). Ruled out on E143 (X): the API's GUI clients
   in a session are the card-full test and a buffer-count builder (`0x511f82a0`, which gets 999); the slot-in-media
   count (API slot 752, `getRemainCountInMediaSlot`, handler `0x50b54505`, which calls the count function directly) is
   called from none of its 26 GUI sites; 555 forced from the buffer count `0x504169b2` and 777 written to the Wi-Fi
   component's word `0xa320c08c` leave the EVF's 0 as it was. The cause is the card's detect state (finding 18).
17. **E145's start ends in its date and time setting** (2026-10-23). The frame of `0x1103` is the TG-7's date and time
   entry (Y, M, D and Time all "--", "Cancel" at the foot, X); MENU, the screen's Cancel, takes it to `0x108`
   ID_ST_CA_REQ_DISP with the clock warning E143 shows at its start (X). `0x1103` is the third state of E145's SS_MENU
   (`0x11`), which its state table lists without it, where E143's SS_MENU (`0xb`) lists `0xb03` ID_ST_INITIAL_SETTINGS
   (D), so the TG-7 opens its initial settings at power-on with the clock unset, where E143 warns (I). The lab names
   only the state table's first 12 parents (E143's count, `menu.mjs` state_names); the firmware's lookup bounds it at
   12 on E143 (`cmp 12,d3` at `0x5124b478`) and at 18 on E145 (`0x50de87bf`), whose 18 include SS_MENU (D), so the
   SS_MENU states of E145 and E142 print unnamed (named since finding 82). After MENU, S1 stops at S-AFOSD as before
   (finding 14).
18. **The card is in the slot's detect state** (2026-10-23). E143's shooting-screen count updater (`0x511ff915`, one
   of the GUI's per-refresh items, run 9 times in a session, X) returns before it asks for the slot's count
   (getRemainCountInMediaSlot, API slot 752) where `0x5120054d` gives 0 (X): that gate takes the media control's
   getExistMedia (`0xa`, both slots, X) and, for each, getMediaStateInfo's field +4 (D), which the HLS media layer
   (`0x50ac95fa`) sets from the file layer's drive status bit `0x80` (D); the drive status was `0x600` for both drives
   (X). The drive status (`0x508a8327`) sets bit `0x80` where `0x5087bc22` finds the drive's halfword in the card
   driver's detect table (`0xa33af3d4` + 2 x drive) at 2 or 3 (D); the driver's init writes 1 to every drive
   (`0x5087bc5e`) and its insertion handler 2 where it finds 1 (`0x5087bd4c`, D); which event runs the handler is not
   read. S-CARD sets drive 0 to 2 before the application starts, read per build by the rule `cardDetect` (fact
   `card.detect`: the test has the same form on all 18 images, its drive bound 2 on E143, E146, E139, E134 and E125, the
   bodies with two slots, 1 on the other 13, X). With it E143's TFT top bar shows the first slot and `999` (`998` after
   S2) and its EVF the same at the bottom right, where an orange 0 stood, and the count probe passes on every body of
   the default set, the E143 and E144 families included (X: frames; modelcheck). E144's and E125's screens also show the
   slot icon and, newly drawn, an orange movie time `0:00:00` (the blank store's movie mode, which these bodies cannot
   record: `docs/hle-gaps/4.8.md` 4.8.5).
   Forcing the drive status to `0x680` had given the same screen (X). The golden sessions that show the shooting screen
   record the count; every compose that changed differs from the one before only in the count's box (X).
19. **E143's card is a real one** (2026-10-23, `docs/hle-gaps/4.8.md` 4.8.2). On the lab's build the file system runs
   natively on an SDHC card at the SD command layer, which the firmware formats (FAT32) and mounts itself; the card
   driver's detect state now comes from the DCF process's card-in (3 after its lists, X) and S-CARD's count and movie
   time answers are retired there: E143's TFT top bar shows `803` and `[05:25]` on the 8 GiB card (X: frames). The
   seam's addresses are E143's hand facts (`src/fw/models.mjs` storage), not rules: the other bodies keep S-CARD's card
   without a file system, so the E142 lineage's and the E144 family's orange `0:00:00` stays (ROADMAP Next stops).
   `bin/modelcheck.mjs` still excludes E143 from its default set; its count probe sets S-CARD's count, which E143 no
   longer asks.
20. **The boot's state the lab's start left unset** (2026-10-29). Two words the boot sets before the application,
   which the lab's start never set, read by a rule on each body (`src/fw/facts.mjs` bootState: one stage test and one
   boot key store on each of the 15 expanded images but the E118 family's, X). UI_IN's boot key, the code of the key
   that started the camera, which UI_IN's module init takes from the sub-CPU's wake factor and its key table (E143
   `0x5014e3ab`, word `0xa32dab30`; E133 `0x500f5d85` from `0x500f41fe`, word `0xa2ae718c`, D), and the stages' ready
   word, in which the boot's stage step marks each stage of the run-time image (E129 `0x50022f51(n)` sets bit n-1 of
   `0xa2b4d2cc` once the loader `0x50022ec0` has marked the stage read; E143's per-segment step `0x50024eda` sets bit
   n-1 of `0xa32df1f4`, `docs/om1-cores-spec.md` 3.6, D). E133's camera application judges its boot service from the
   wake-up issue (`0x50c5b440` <- `0x5071c204`): with the key and the second factor 0 the issue is 4,
   API_WUI_INSERT_BATTERY (`0x5071c46d`), whose service (8) creates no GUI; the key 0x000C, the power switch's code,
   gives 1, API_WUI_POWER_BUTTON (`0x5071c3b7..c7`, D). E130's issue maps 4 to 1 while module 9 is in state 2
   (`0x5072bd5e..7b`, D; its first issue 1, X), a step on E134, E137, E142, E140, E125, E129, E132 and E145, not on
   E143, E146, E147, E144, E139 and E133 (X, a byte scan): E133 was the one body it stopped. S-BOOTKEY sets the key
   before UI_IN starts, S-BOOTSTAGE stage 1's bit before the store's start; UI_IN's init itself stops at the SCPU
   window's offset 4, which the family's board does not model (X, a trial). With both: E133 passes modelcheck, E129's
   store starts, E143's frames of start, S1, S2 and PLAY are as before, and the ten other bodies' modelcheck output is
   the same line for line (X).
21. **The deferred calls on the E144 family** (2026-10-29, `docs/hle-gaps/4.4.md` 4.4.2). The family's deferred calls
   interrupt their core through IRQs 29..34, one trigger word each at `0x9b800030..0x9b800044` (E143's 53..58 at
   `0x9b880044..`): a post (E132 `0x5004a236`, E143 `0x500503d4`) puts the call on its core's ring, enables the IRQ
   for its core and writes 1 to the word; the init, which the boot head runs before the kernel (E132 `0x5004a115` from
   `0x500002ea`), clears the rings and words and attaches IRQs 29 and 30 on the three cores and 31..34 on its own (D;
   the init, words and IRQs on all 15 bodies but the E118 family's by `src/fw/facts.mjs` deferredCalls, X). The words
   lay in the lab-stub page `0x9b800000`, which kept a 1 and raised nothing. Of the starts, E144's, E142's, E130's and
   E133's post nothing (X: observers on every post's store over the play session), E132's posts its charger
   request's send. The board now has the triggers (src/dev/dpc.mjs) and H-DPCINIT runs the init at every play
   bring-up (E143's too); a post before the bring-up would be refused, and none of the eleven checked bodies' sessions
   makes one (X).
22. **E145 through modelcheck's path** (2026-10-29). Four stops, each read and fixed where it lies; E145 is in
   `bin/modelcheck.mjs`'s default set (`MODELS` `checked`) with its card native.
   - *The date prompt.* The start ends in `0x1103`, the TG-7's date and time setting on the unset clock (finding
     17); MENU (the screen's Cancel) and S1 both leave it, for `0x108` and the clock warning, which S1 clears to the
     shooting screen as on the other bodies (X: frames). modelcheck takes MENU after the start for E145 (its
     `START_PROMPT`, strict: a start that ends elsewhere fails). A set clock was the other way: it would drop the
     prompt by putting a state in the camera that only a user's clock setting gives (S-NVRAM does that), and on E143 it
     would drop the start's date prompt from every golden session; the prompt and its cancel are the firmware's own path
     on a camera whose clock was never set, so MENU it is.
   - *The AF upload.* On the clamp form of the frame plane (the E144 family) each upload after the mode set opens by
     reading the mode byte and comparing it with its mode: 1 (the place of E143's UP_FACE), 2 (five halfwords, the
     place of E143's UP_LOCKON `0x50025764`, whose four callers' places it shares) and 3 (the AF upload, a count and
     8-byte frames, E143's UP_AF `0x500257ce`) (D, `src/fw/facts.mjs` framePlane). E145 has modes 1 (`0x500226e9`) and
     2 (`0x5002272c`) and no mode 3 (D); its TAKE module does ask the set for mode 3 (`mov 3,d0` at `0x5026da0d`, D)
     and CPU 3's DISP_FRAME reads the mode-3 count and frames (`0xa213a860`, `0xa213a498`, at `0x50ae07ae` and
     `0x50ae07da`, D), but no code of the image stores to either address in either DRAM view (X, a byte scan); its AF
     is TAKE_FOCUS's (`take_focus_get_af_frame_rect`), with no FCS layer and no `osd:upload_af_info()` (X, a string
     scan). So S-AFOSD gives E145 no upload (fact `frame_plane`, its mode-3 upload null) and logs that; the TG-5s
     (E129, E132) have no mode 3 either. The rule's mode-3 upload is the port's place of UP_AF on all eleven clamp-form
     bodies (E144, E139, E134, E137, E142, E140, E125, E133, E130; E130's had been a hand override, now retired), and
     its mode 1 is the place of UP_FACE wherever that is placed (X: `test_facts` PLANE_FOUND, the port). The shooting
     screen shows the GUI's own AF target brackets (X: frames).
   - *The capture display's bitmaps.* S2's display draws two GUI bitmaps of OSD format 1 from DRAM (32 x 56, 32 x 32),
     which the engine model refused (BMP_FORMAT). Read as 4-bit tokens, low nibble first, a 2-bit colour over a
     2-bit run, both decode to exactly width x lines, ending at the descriptor that follows each, with no run across
     a row end (X; high nibble first, 12 runs cross one); `src/dev/engine.mjs` decodes format 1 so. The resource
     blocks hold 303 places on E145 and 344 on E142 that decode so (X, a noisy byte scan: a format no bitmap has finds
     27).
   - *The application's deferral.* S2 then stopped in END_EXPOSE's settle (more than 400,000 stub calls; with more,
     the instruction limit): the GUI posts event 19 to the application (PostEventToCA `0x50debc86` from
     `0x50d939ad`, param 1), whose code `0x4000013` the state in force during the release answers by posting it to
     itself again (state table rows `0x50eae6c0` and `0x50eb1c60`: `0x4000013`, stay, action `0x50c06881`, which
     sets the state's next event to `0x4000013`, posted by the main loop at `0x50bf862f`, D), about 5,000 times in
     the settle (X). The state ends with END_SHOOTING_PICTURE (X: posted with END_EXPOSE, the loop ends at once).
     S-RELSEQ posted each callback and settled before the next, though END_EXPOSE and END_SHOOTING_PICTURE fall at
     the same lab time; it now posts the callbacks due at one lab time together and settles once
     (`src/lab/camapp.mjs` post_all), so the deferred event waits behind END_SHOOTING_PICTURE as it would on the
     camera, where the modules' notifications arrive while the application spins. The same deferral in
     START_SHOOTING_PICTURE's settle (E145's first S2) is held by H-DEFERHOLD (finding 179; under camapp 3 finding 198).
     On E143 this moves golden's `keys` session only: its steps after S2 come 83.4 ms of lab time (5 TFT frames)
     earlier, the composes unchanged but for their frame number and time (X; re-recorded).
   With these: start `0x1103`, MENU `0x108`, S1, S2 (one image), PLAY `0x608` SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE, INFO
   `0x60b` ID_ST_DISP_DETAIL, PLAY back to `0x108`; the count probe finds the count at 1289,447-1420,473; the blank
   8 GiB card formatted `OM SYSTEM`, 1362 shots and `0:37:22` from it, S2's file read back (X: modelcheck, frames).
   **Why the TFT area is 1440 wide.** The TG-7's video area is 1440 x 480 at (44, 21), and its three OSD planes are
   720-wide GUI canvases (stride 896) that the OSD resizer doubles horizontally (step `0x800`, half a source pixel
   per sample; X: the TFT channel's registers in a session). Its through-image size table holds E142's TFT rows
   with every width doubled (E142 `0x501c5fb0`: 640 x 480, 720 x 480, 720 x 404, ...; E145 `0x501e2bc8`: 1280 x 480,
   1440 x 480, 1440 x 404, ...; the EVF rows the same, D). So the display path runs at two samples per panel pixel
   and the frames' 1440 samples per line carry 720 pixels: they look stretched twice horizontally, and halving them
   gives the panel's picture (I). Why the panel takes two samples per pixel is not read (?).
23. **E134's card waits for its lamps' module** (2026-10-29, `docs/hle-gaps/4.8.md` 4.8.7). On a native card E134's
   S-RECFILE fopen never completed: FILECLBK blocked in a send with no timeout (`0x50030432(queue, -1)` at
   `0x5010c35f`) to the queue of the halfword `0x6004192e` (117), after 53 sends that nothing read (X, round 3). The
   queue is not UI_IN's, as recorded then: the sender is the lamp request `0x5010c328` ({lamp id, u16, word}, a
   44-byte message), whose queue the init `0x5010cb57` sets up, and the boot calls that init after its checkpoint
   "2_9" (`0x50180afd`), then starts task 41 (the halfword `0x600413fa`; its static row's entry `0x5010cbda`) and names
   it "UI_OUT" (D). E134's file layer asks UI_OUT for the card's access lamp around its accesses (`0x5066dea4`: lamp 6
   with 500 or 0; six call sites in the file layer, D; that lamp 6 is the access lamp and 500 a blink in ms is I),
   which E143's and E144's file layers do not (X). Nothing on E134 runs UI_OUT in the lab (X: its init and its task
   entry never reached), so every lamp request stayed in the queue until it was full. H-UIOUTSTART (`src/lab/play.mjs`,
   MODELS `ui_out`, E134 only then) runs the init natively at the play bring-up, before the file system's, and starts
   the task, which then waits on the queue and takes each request natively (X: 72 lamp requests in a session to S2 and
   PLAY, all complete; the session made no stop in UI_OUT). E134's card is native since: the blank 8 GiB card formatted
   FAT32 `NO NAME` at 8192 with 32 KiB clusters, 826 shots, S2's file read back, on the TFT and the EVF; a blank 64 GiB
   card exFAT, no label, at 32768 with 128 KiB clusters, 6,618 shots (X: `bin/modelcheck.mjs`, with and without
   `--card-size 64`). Its movie time from the card is 0, as on the E144 family: the blank store's mode 1 at 60 fps (X:
   the getters) and the rate check's logs `0x3a040001` and `0x39000105` (X; `docs/hle-gaps/4.8.md` 4.8.5).
24. **The TG-5s through modelcheck's path** (2026-10-29, `docs/hle-gaps/4.7.md` 4.7.5). Three stops, each read where it
   lies; E129 and E132 are in `bin/modelcheck.mjs`'s default set (`MODELS` `checked`), their cards native.
   - *The charger's transfers.* The start's charger request writes register 1 = 0xa2 and reads it back over PER_SIO's
     channel 9, an IIC channel at 400 kHz (address 0x1b), and waited 3000 ms for a completion no controller gave
     (finding 21 and the E132 status). S-SIOIIC (`src/lab/sio.mjs`) serves the serial controller driver's transfer
     and receive starts for the channels a body's devices sit on, the layers above them native (PER_SIO's channel
     API, its IIC layer, the driver's completion dispatch, the charger request); S-CHARGER (`src/lab/charger.mjs`)
     answers only what the request's code shows (registers 0..2 keep what is written, I). A rule reads the driver's
     parts on each body (`src/fw/facts.mjs` sioDriver, the 15 expanded images but the E118 family's, X). PER_SIO's
     channel map had never been set (its setter ends PER_SIO's channel init, a boot step the lab does not run): every
     channel's controller index was a byte of low memory, and the charger's transfer went to index 0 (X). H-SIOMAP
     runs the firmware's setter at the bring-up; the TG-5's channels 9, 2 and 3 then reach controllers 7, 2 and 3,
     whose register blocks are lab-stub pages (`src/fw/models.mjs` board stub_pages, D from the driver's register
     table). The earlier trial's 300,000 stub calls in the panel driver were its open loop retrying every 1 ms on an
     index another channel held (the open flag is the index's, D; which channel held it is not read); with the map
     set they are not seen (X).
   - *E129's card.* With S-CARD's card the start divides by zero in the file system's free-cluster count (the
     cluster size of the absent volume, `0x50546d48`, X); with the card's file system native (as E133's and E145's)
     the start ends in the date and time setting `0x1103`, the TG-7's, with Cancel on MENU (X: frames), so modelcheck
     answers it with MENU (`START_PROMPT`). Start, MENU `0x108`, S1, S2 (one image), PLAY `0x608`, INFO `0x60b`, PLAY
     `0x108`; the count probe at 845,447-946,473; the blank card formatted (FAT32 on 8 GiB, exFAT on 64), 2629 shots,
     S2's file read back (X: modelcheck).
   - *E132's "Busy".* The start ended in `0x10c`, a progress screen with "Busy": the industrial TG-5 (its quality items
     include CALS) asks isCategoryUpdate first in its error-factor check (`0x50be0796`, setErrorFactor, then date, card,
     lens and battery cover), and its check (OlyHfwOpeIndustrial::checkUpdateCategoryInfo) is true when its synchronous
     DISPLAY cmd 43 returns 0; DISPLAY's reply word for cmd 43 is 0 (D), so the start shows "Update folder Allocation"'s
     progress (error factor 22, display request 267) and updateCategoryInfo posts its request to CATEGORY_MAIN (queue
     0xe6, target 38 of its API target table), a module task the lab does not run and E143's table has no counterpart
     of, so S-MODACK did not answer it and the screen stayed (X). E145 has the same check as a stub that returns 0 (D).
     `src/fw/facts.mjs` moreModuleQueues (until 2026-12-24 a hand list, `modack_queues`; finding 183) gives S-MODACK
     E132's CATEGORY_MAIN and LOGGER_MAIN (target 43, queue 0xdf; without its answer the session stops once the clock is
     set, the application's queue 6 full, X, why is ?; that stop no longer reproduces, `docs/hle-gaps/4.3a.md` 4.3.2, X:
     what changed is ?, and that the guard then named queue 6 for LOGGER_MAIN's full queue is I). The start then ends in
     the date and time setting with Set and no Cancel (X: frames): modelcheck's prompt answer is UP and OK on each of
     the five fields (2017.01.01 00:00), the fifth OK setting the clock, then the path: S1, S2, PLAY, INFO, PLAY, the
     count probe at 845,448-946,473, the card as E129's (9999 shots) (X: modelcheck).
   - *Not changed:* the twelve bodies modelcheck checked before pass as before, with a 64 GiB card too (E144's
     expected stop), and E143's golden sessions are identical (X); no body but the TG-5s runs H-SIOMAP or S-SIOIIC,
     and the rule's facts are only read there. The TG-5s' frames have a teal background where the
     other bodies' are black, and their text is pink (X); whether that is the panel's palette or the lab's
     composition is not read (?). S1 shows the GUI's AF target brackets; S-AFOSD gives the TG-5s no upload (they
     have no mode-3 frame plane, finding 22).
25. **The native lens on E146 and E147** (2026-10-29, `docs/hle-gaps/4.4.md` 4.4.3). Their lens drivers are E143's but
   for the addresses of their variables and entry points, the debug log's line numbers and the order of a few
   instructions in one send (X: LENS_SSC, the edge unit's handler, the init chain, the power-on and detect paths and
   type 6's frame switch walked instruction by instruction from the map's places). A rule reads the addresses the lab's
   lens needs (`src/fw/facts.mjs` lensDriver, fact `lens_driver`: the boot's starts of LENS_MAIN and LENS_ASKDATA by
   their names, LENS_COMMAND by its receive, USTART_L's calls, the flags' accessors, the lens-ready byte and the lens
   caches' table), equal to E143's hand values on E143 and to a reading of each body's code on E146 and E147 (D,
   `test_facts`). The one difference that mattered was outside the driver: E147's lens lock pin switch LLPSW is bit 6
   of UI_IN group 1 byte 0 (E143's and E146's bit 4 of byte 1), so with E143's bit its lens never powered on; the lab
   now takes the bit from the body's UI_IN tables. Both bodies' starts send E143's 15 frames, and the driver's record
   then holds what S-LENS writes (X). The rule finds no such driver on the other 15 bodies: the E144 family's boot
   starts LENS_ASKDATA but not LENS_MAIN in E143's shape, and E142, E140, E133, E130 and the E118 family miss another
   of its shapes (X), so they keep S-LENS. modelcheck is unchanged on E146 and E147.

26. **The power-off across the OM-1 line** (2026-10-29, `docs/hle-gaps/4.7.md` 4.7.4). The power manager's start and the
   power-off are read by one rule (`src/fw/facts.mjs` powerOff, fact `power.off`) from shapes the three OM-1-line builds
   share: the boot starter's start of the task named PWR_MAIN, the SCPU window's last write (`mov 127,d0; mov
   d0,(0x98e0009c)`) and the 0x85 sender called right before it, the shell's "sdk api shutdown" with its usage text,
   startShutDown's flash save and the RAM log's NAND write. It finds them on E143, E146 and E147 and on none of the
   other 15 ported bodies (X). On E139 and E134, whose sub-CPU link the lab runs too (another lineage of PER_SCPU,
   `src/fw/models.mjs` scpu port_scan false), it finds no start of PWR_MAIN. E147's sequence sends no IO expander a
   command (D: `0x50045807`, `mov 40977,d0` for the setting and then `0x5004fba2` straight to the 0x85 sender), and its
   image holds no expander code (X: PER_IOEXP's names only in a name list no code loads), where E143's and E146's send
   the body expander 6 or 5 and the PBH grip's 5 or 4: that the OM-3 lacks them because it takes no grip is I (the
   expanders' roles are read from their names). E146 and E147 then run E143's power-off frame for frame (X:
   `test_scpu.mjs --session`).

27. **The property store's own init on every body** (2026-10-30, `docs/om1-settings-spec.md` section 2.2). E143's
   mode changes committed 0 into most settings because the store's module init, the sixth call of the settings init
   chain, which the lab did not run then, had not set the mode store's three pointer words. One rule reads that init on
   every build (`src/fw/facts.mjs` propStore, fact `prop_store`): three back-to-back
   `mov imm32,d0; call; mov a0,(abs32)` stores to consecutive words, then `mov imm16,d0; mov 0,a0; clr d1` (the cache
   switch's read of kind 3505 on every build), its entry 0x92 bytes before the run on all 18 unpacked bodies (X, a byte
   scan; E143 `0x503ee2d6`, E122 `0x502cf141`). The lab ran it at every body's store init (H-STOREINIT; since 2026-11-23
   the whole chain runs in its place on E143, E146, E147, E144, E148 and E139, hle-gaps/4.6.md 4.6.9), and its three
   words are non-zero after it on each body `bin/modelcheck.mjs` starts. modelcheck is unchanged: 14 bodies ok, and at
   64 GiB all ok but E144's known SDXC xfail. On E146 a play session stepping its dial (E143's ten positions) changes
   mode exactly as E143 does (the same settings change at each position, P marked C1 at C1; X); the other bodies' mode
   changes are not measured.

28. **The E118 family's board** (2026-10-30). The family's board facts were read from E122's code and checked on E118
   and E120 by the census of `fc xx imm32` loads (X; `src/fw/board.mjs` FAMILIES.E118 has every address):
   - the interrupt controller is E144's one step lower: presented +0x200 + 4 level (the level handlers index the handler
     table by its (irq + 1) x 4), the inter-CPU doorbell +0x308 / +0x30c, the kernel kick +0x310, K-INTC's +0x314 (D;
     the doorbell and kick as fishcu/oly_fw_analysis had them, `analysis/oly-fw-analysis/README.md` 2.1). The scaffold
     had looked for E144's +0x408.. and found none. IRQs: the doorbell 120, the OSD engine 109, the VSC 21 and 23 (D:
     their attaches and handlers);
   - the timer keeps E143's {ctl, reload, counter} records in ten channels, with one IE word +0x78 and one
     write-1-to-clear status word +0x7c for channels 1..8 and one IRQ each, 57 + n (D); the software-timer init starts
     no channel of its own (X), so the board gives no software tick (`timer.soft_tick` null);
   - the OSD engine and the SCPU interface are E144's forms (D: the engine's registers 0x00..0x50 and its command
     encoding, the SCPU init's register order); the SCPU's word array starts at +0x04;
   - the VSC is a kind of its own (`src/dev/vsc.mjs` kind 3): two channels of 0x2000, no name table in the image (X: no
     register name string), so its register file is the offsets the family's code names (the census, and the OSD scaler
     words its writers index, D), the vertical total in SYNC2's low 11 bits (I), latched copies of four registers at
     +0x1c00 (D for the reads, I that they are the latched values), plain storage from +0x600 (I); its compositor was
     not written then (COMPOSE answered FEATURE_UNOBSERVED; finding 36).
   Three rules learned the family's forms: the hardware-timer table of 8-byte entries (`hwTimer`), a constant vtotal
   function with no period getter after it (`framePeriod` null: no frame period the lab can read, so A-PERIOD assumes
   E143's TFT period), and no boot state words (`bootState`). E122 ports through E130 (113 unmapped through E125, 114
   through E130 with 122 of its overrides carried, 116 direct; through E142, E137, E144 and E140 the port stopped at the
   hardware-timer rule on a carried place, X) with its own overrides (`src/fw/overrides-E122.mjs`). Its start then met,
   in order (X): the level-0 slot and the inline IVARs (as E144's), the GUI's output-device property (id 4014), the
   touch I2C write, the vsync flags, the hardware-timer init, the software-timer init's empty pool (H-DRVINIT: the reset
   path's early driver inits, which the lab's start skips, set it up; they also configure the GIO pins and read the
   board id from three strap pins, which the stub reads 0: board byte 4), a display task the display init starts
   (`extra_tasks`), no disp_sync module, the frame period, a scaler register the census missed, the stub pages of the
   serial channels, the clock block, the pin mux and the encoder, the SCPU word array, the boot state, the dial init
   (its table by the board byte) and then UI_IN's forward, which E122 inlines at three sites of its post (D): the next
   stop. On the EVF the start stops earlier: after two more stub pages (0x99100000, 0x98a00000, which its open writes),
   at a synchronous send to queue 8 from the display code (returning to 0x502f6bbd), whose receiver the lab does not run
   (X). E118 and E120 port through E122 (170 and 173 of its overrides carried, X); their dial inits take a fixed table,
   and the leg map put four of their level handlers wrong, which the kernel's own table corrects (X); they stop at the
   GUI message take, which `guiTake` finds on neither (X).
35. **The E118 family's EVF is device code 6** (2026-10-30, `docs/om1-vsc-spec.md` section 12). E122's EVF start
   stopped at a synchronous send to queue 8, cmd 1, from the display code (`0x502f6ba0..0x502f6bb6`). Queue 8 is
   AUD_EXEC (its object-name record `0x51114fac`, E143's id too; the task AUD_MAIN, 97 here, 82 on E143), the message
   its function 36 with the argument 2, which AUD_EXEC's dispatch (`0x50ac4905..`, the table `0x60d719dc`) passes on
   through `0x50ac53cd` (D; to CPU 2 as E143's AUD_MAIN does, I); function 37 follows when the device is left
   (`0x502f6cf2`). The send is the display's own for the device codes 2 and 3 (the switch `0x502f6b13`), and the
   lab had asked for code 2: E122's DISPLAY OPEN takes a byte of two device codes, the main VSC's in the low nibble
   and the sub VSC's in the high one (`0x502f6af7`), and its name switch `0x502fbf76` calls them 1 TFT, 2 NTSC, 3 PAL,
   4 HDMI, 5 VF-2, 6 BI_EVF, 13 VF-3, the rest HDMI modes (D). With E143's EVF mask 2 the lab had opened the NTSC
   video output: the channel at 262 lines of 858 (`0x50302567`), the TV encoder block `0x99100000` and the control
   word `0x98a00000` written (`0x502fe38a`, `0x5030b87a`, called for codes 2 and 3 only, `0x503037a8..b3`), AREA22
   `0xb50280` (640 wide) and the AUD request, the TV's sound (I) (D, X: the dump). The output-device property's writer
   gives 8, the value the lab answers for the EVF, for code 6 (`0x5018494d` `cmp 6`, then 4014 = 8; 5 gives 4, else
   1, D), E143's for code 2 (`0x501e8ad4`): the rule `evfCode` (fact `prop.evf_code`) reads that compare on every
   body, 2 on the 15 bodies of the E143 and E144 families, 6 on E118, E120 and E122 (X), and the lab's OPEN sends it
   (`src/lab/display.mjs` DEVICE code). E122's EVF start now opens the built-in EVF (1024 x 768 at `{48, 38}`, 825
   lines, the 640 x 480 canvas scaled by 0x11 / 0x9fc / 0x9fc, the OSD level `0xb2`) and runs to the TFT's stop,
   UI_IN's forward (X), without the two stub pages finding 28 had added for the TV's blocks (removed from the board;
   X: the start without them); no stand-in was added. E118 and E120 have the same send (`0x502d0b7e`, `0x502c4544`) and the
   same writer (`cmp 6`, X); their starts stop before the open (finding 28).
36. **The kind-3 VSC's compositor** (2026-10-30, `docs/om1-vsc-spec.md` section 12, `src/dev/vsccompose2.mjs`).
   E122's display code writes kind 2's register forms at kind 2's offsets below 0x314 (D at the writers; X: its TFT
   and EVF opens leave E144's values in the area, background, stride and scaler words), so kind 2's compositor serves
   kind 3 with three differences: the palettes are three groups by palette id (OSD1 128 entries at `+0x800` / `+0xa00`
   by bit 16 of `0x1b8`, OSD2 32 at `+0x680`, OSD3 32 at `+0x600`; that plane q takes id q rests on the display
   record's osd word k being GUI layer k, I), the format words `0x1b0` / `0x1b4` hold E143's OSDFMT1 / OSDFMT2 values
   `0x111` / `0x11` where kind 2's mix word holds `0x111111`, and OSD2's and OSD3's pixels index 32 entries (a larger
   one is refused, PAL_FIELD). The EVF's OSD level `0xb2` (70 %, the writer `0x502f9408`) was drawn as full, as kind 2
   drew E144's EVF `0xcc` (since 2026-12-24 as the planes' brightness, A-EVFLEVEL-2, finding 181). At E122's stop the
   composite is the firmware's state: the TFT 720 x 480 at `{30, 8}` and the EVF 1024 x 768 at `{48, 38}`, both the
   open's background `0x80800b` (RGB 11, 11, 11) with no plane enabled (DMA7 0, DMA12..DMA14 never written; the open
   uploaded the palette groups from RAM still zero) (X: the composite's words, 345,600 and 786,432 of `0x80800b`).
   `test/test_vsc3.mjs` drives the device on E122's board without firmware (18 checks).

29. **UI_IN's forward and the DISPLAY loop's replies, read by shape** (2026-10-30). The lab records the codes UI_IN
   passes on where its post tests the sink word (E143's forward `0x5014c3eb`, called at three places of the post with
   the code in d0). E122 has no such function: its post `0x50178f5e` tests the sink inline at three places, `mov
   (sink),Dn; cmp 0,Dn; beq`, then loads the code into d0 for the module event post, from d2 at `0x5017919f` and from a2
   at `0x50179230` and `0x501792ba` (D). One rule (`src/fw/facts.mjs` uiInForward, fact `ui_in.forward`) reads the
   sites from the post's place and the sink word's: a callee of the post with the test near its entry is one site with
   the code in d0, an inline test is a site with the register its `mov Rx,d0` names. It gives the map's forward on all
   15 bodies the maps place it on, and three inline sites on each of E118, E120 and E122 (X); the play bring-up observes
   every site (`obs-uiin-fwd`). On E122 S1 forwards `0x02000100` and its release `0x02010100` (X). The DISPLAY loop's
   two replies to a request's sender (S-DISPQ's `DISPQ_REPLY_RETURNS`, E143 `0x501c4913` / `0x501c4974` in a function
   of their own) are inline in E122's loop (`0x502f5ac7`, `0x502f5b26`, D); a second rule (displayReplies, fact
   `dispq.replies`) reads them as the pair of 12-byte reply sends within the loop or its callees, the maps' pair on
   the 15 bodies they place it on and one pair on each of the E118 family (X).

30. **The static constructor tables' counts** (2026-10-30). The module loader runs each module's constructors through
   one block per module, `mov N,d2; cmp 0,d2; beq; mov T,a2` and the loop `mov (a2),a0; add -32,sp; calls (a0)`, N / 4
   pointers from T (E143 `0x501e60ae..0x501e6124`, D). The lab ran E143's tables of modules 6 and 7 with E143's counts
   48 and 64 on every body, and the memory managers' table (module 2) at the map's place. A rule
   (`src/fw/facts.mjs` ctorTables, fact `ctors`) reads every block's [T, N / 4] (each table ends in 0xffffffff after
   its count, X on all 18): E143 15, 48, 64 and 6, E122 11, 39, 63 and 14, E146 14, 49, 69, 6, E144 13, 47, 69, 5,
   E142 12, 38, 75, 5; E120 has three tables (11, 101, 14). The lab runs the first (the memory managers') and those
   after it but the last (E143's module 8, which the lab's start does not load), with the loader's counts: the maps
   placed E143's three tables at the rule's first three on all 15 bodies they place (X), so before this the lab called
   past the end of the shorter tables (E144's 47, E142's 38: calls of 0xffffffff, which fault and were not checked on
   the play path) and left the ends of the longer ones unrun (E146's 49th and its five of 69, E142's eleven of 75).
   On E122 the map had put the memory managers' table on another table (`0x60427c30`; E122's is `0x6069b240`, D), so
   none of its eleven ran and the application's start called through a memory manager's empty vtable (X).
   With the loader's counts the 14 bodies `bin/modelcheck.mjs` checks pass as before (X).

31. **E122 (PEN-F) to its shooting screen state** (2026-10-30). Past UI_IN (finding 29) the start met, in order, each
   read where it lies (X: the stop, D: the code): the shared H-G4SET stand-in (`g4set` as the other ported bodies');
   the touch start, whose panel open and HFW callbacks the port does not place (`touch: false`); the VSC's CTRL3 OR
   (E143's `0x501e04b7`, the A15 brackets), which the kind-3 VSC's build lacks (no observer, no brackets); the inter-CPU
   doorbell init, which the map had put on a trace function (`0x50002de5`): E122's is `0x5004ae84`, which calls the
   place of E143's first callee and attaches IRQ 120 for cores 0..2 with the handler at E143's IPI_HANDLER0's place
   (override); no display sync request, no RecView trace, no play component getter (sync and recview null, no play
   wrappers: S-DISPSYNC, S-RVSTANDBY and S-PLAYCOMP stand for nothing there); no DISP_FRAME start of E143's form
   (S-DISPFRAME not run); the event broker's init, which opens with two calls on its queue's id (`0x501a8270`, the
   rule had taken the second); the memory managers' constructors (finding 30) and a module init of the boot chain's
   stage 3, `0x50483a1f` after the trace "3_8", which sets up two slot managers the application's property reads
   reach (H-MMINIT); the composite cable `0x0500` (EV_CONPOSITE_CONNECTED at state 0): at the idle image's state 0
   getCompositeState (`0x506d4e29`, the switch query `0x502f3f8f(0x02020500)`) reported a cable, the application's
   output choice answered VIDEO where the GUI had the TFT, and it asked for an output change after every panel refresh
   (CA events `0x09000018` -> EVT_REQ_CHG_OUTPUT_DISPLAY); the idle image now has no cable (`IDLE_SWITCH_STATES`); no
   frame plane of E143's form (`frame_plane: null`, S-TAKEFRAME and S-AFOSD give none). The start then reaches the GUI
   state `0x0108` SS_COMMON/ID_ST_CA_REQ_DISP in 1.5 s, as E143's, and the OSD engine draws the clock warning (a clock
   and Y/M/D, the date being unset) into OSD layer 2's records (X: the records read back as images; no frame, since
   the kind-3 VSC has no compositor). Next stop: at the first long timer (about 3 s) and at S1 the application's
   movie time, `api_movie_CalculateMediaTime_Record_Movie` (`0x502d1710` -> `0x50565f13`), divides by a word of the
   movie module's object, whose pointer (`0x618c0ff0`) is 0 (`0x5056f5c6`, Fault 6): E143 creates the object in its
   file system's init (`0x5088fc8d`, its call at `0x5088fcb6` -> `0x50888c4a` -> `0x50880db8`, X: run in its session),
   E122 in `0x5056900d` (its call of `0x5056ef9c` stores it, D), reached from `0x50577796` (called at `0x5057f1b6`;
   corrected by finding 41: that is a flag test off this path, the caller is the file system's bring-up `0x5057799c`,
   called at `0x501867d3`, and the object is the file system's volume object, not the movie module's),
   which the lab does not run; that this is E122's file system init is I (its card is not native: `fileSystem` reads
   no SD layer of its form). With that API answered by hand (exploration only, not in the lab) S1, S2, PLAY and INFO ran
   to SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE and ID_ST_DISP_DETAIL and the GUI drew the shooting screen (P, 1250, ISO-A 200,
   999 shots, X), and the second PLAY met the same division through another movie API: the card's file system (or a
   stand-in for the movie APIs) is the next step. The EVF start still stops at the send to queue 8 (finding 28).

32. **E120's own stop and the E118 family's GUI take** (2026-10-30). E120's own tft child stopped where E118's did, in
   the lab's set-up: `hook obs-dispatch: the E143 address 0x510c2a2e has no place in E120's build` (X; finding 28 had
   reported it as E118's). Their GUI task sets a3 = sp + 396 early, `mov sp,a3` before a vtable call and `add 396,a3`
   after it (E118 0x50b932e9, 0x50b932ec), then waits in a loop of its own for message 38401 (`cmp 38401,d0; bne`,
   E118 0x50b93344, E120 0x509140ad), passes that message by value to GESetEvent (E118 0x50b8c4d7, the port's place of
   E143's 0x510ba2c2) and only then runs the receive loop, from `mov 32768,d3` on, with no a3 set-up before it (D).
   E122's GUI task has one loop and no such wait (D, 0x50b982f6..). 0x9601 is the GUI's first event and first take in
   E143's and E144's starts (X: their sessions' events), so the wait drops nothing a start sends before it (I).
   `src/fw/facts.mjs` guiTake now matches the loop from its `mov 32768,dN`, with a3 set right before it or as the last
   `add 396,a3` within 0x100 bytes before it after a `mov sp,a3`: E118's take is 0x50b93379, E120's 0x509140e2 (the
   `cmp d3,d0` after the load, as E134's), and the other 16 builds keep theirs (X, the rule on the 18 images).

33. **The family's handler tables, display task and PWM block** (2026-10-30). Past the take, E118's start stopped in
   H-BOOTTIME's hardware-timer init: `attach(irq 29, level 6) from 0x50066cc3: returned 0, handler table 0x00000000,
   want 0x600880e6` (X; E120 the same). Their ports had kept E143's handler-table address 0xa32600c0: the direct map
   has no vote for it, and a chained port takes the reference's answer only for an unplaced address, not for a kept one
   (E122's own map voted 0xa1bf3984). Their attach writes the tables at 0xa1bb3994 + k x 0x1e8 (D: E118 0x5004c80f,
   E120 0x5004c7bf). A rule reads every build's tables at the attach's run of one `mov imm32,An; mov d0,(d3,An)` per
   CPU (`src/fw/facts.mjs` handlerTables, fact `kernel.handlers`; E143 0x5002e95b, E144 0x5003408b, E122 0x5004c82e,
   D), and places E143's table: the 16 other builds keep their places (X). Every chained port keeps some lab addresses
   at E143's where its reference places them (from 1 on E139 to 16 on E122, X: the ports' kept lists against their
   references' places); no other one has been met at a stop. Then:
   - E120 has no per-frame wait in its device open: `frameWait` finds none (X), and the VSC command handler that
     holds E122's and E118's (`mov 135,d0` beside it, E122 0x503027e9, E118 0x502db856) has no counterpart in its
     image (X, a byte scan); what its open waits on per frame is ?. Its `display.frame_wait` is null, and S-FRAMEWAIT
     leaves it out (`src/fw/model.mjs` fact() gives a read null as undefined; the use takes `?? null`);
   - the display task init starts E122's display task (`extra_tasks`) on both: the static task table's row 0x51,
     whose entry word sits at the same image offset 0x18f70 on all three (D), E118 0x502d2fcd and E120 0x502c6a7d,
     the same opening as E122's 0x502f90f5 in another order (D), which the map does not pair;
   - their TFT opens enable a channel of the PWM block 0x9bc00000, the E144 family's, through the same channel enable
     (E118 0x5006bf92, D), which the family's board now keeps as a stub page; E122's start does not reach it (X).

34. **E118 and E120 at E122's level** (2026-10-30). Their starts now run natively through the kernel, the timers
   (H-DRVINIT), the display init and open, the settings store (H-STOREINIT) and the dial init, and stop where E122's
   do (X, each body's own tft and evf children): on the TFT at the play bring-up's UI_IN forward observer (E143
   0x5014c3eb, which E122 inlines, finding 28), on the EVF at the synchronous send to queue 8 from the display code
   (E118 0x502d0b98, E120 0x502c4560; E122's 0x502f6bbd). Both are E122's stops, so E122's mechanisms serve them: the
   two bodies port through E122 and take its overrides, but its other `MODELS` fields (`g4set`, `return_stubs`,
   `call_skips`, ...) do not carry and are to be given per body. With the UI_IN observer and the S-DISPQ reply returns
   (E143 0x501c4913, 0x501c4974, unplaced on all three) passed by hand in a scratch run (not committed, X), E118's and
   E120's GUI state read faulted: the GUI caller's word (E143 0x60368b88) had no vote, and their maps placed it by a
   section delta at a word no code of theirs loads. A rule reads it after the take, where the GUI task hands each
   message to its caller object (`src/fw/facts.mjs` guiCaller, fact `menu.caller`: E118 0x615e9970, E120 0x615e81d4,
   D; the other 16 builds keep their places, X). The scratch run then met, on all three in the same order, the
   missing `g4set`, the touch panel's open (E143 0x501e40da, unplaced on all three) and the VSC control bracket's
   observer (E143 0x501e04b7, E118), all on E122's path. Specific to E118 and E120, read for later:
   - the board byte: their boot driver init reads the strap id with `and 3` (E118) or `and 7` (E120) and maps id 0 to
     board 3 (E118's pairs at 0x60026860 0:3, 1:2, 2:1, 3:0; E120's at 0x60026804 0:3, 4:2, 6:1, 7:0, any other id
     halting; E122's maps it to 4, D); the getter has four callers on each (X), and their dial inits take one table;
   - the module queue word of PWR_EXEC (E143 0x600432bc, id 0x7c), carried from E144's override: the family's name
     table entry PWR_EXEC holds 0x86 on all three (X, the entry's bytes; E143's holds 0x7c), E118's and E122's ports
     place the word at the queue table's entry of 0x80, and E120's leaves it unplaced (the direct map and the leg
     disagree, carry_failed); whether the entry is the queue's is I. S-MODACK reads these ids at the application's
     start (`src/lab/camapp.mjs` module_queues), where an unplaced word reads as id 0.
   E118's carry_failed list also holds three display functions E122 and E120 place (E143 0x501c6a93, 0x501c6aca and
   0x501db1b4, X); the lab names them only in its stand-ins' descriptions, through no A() (X, a grep), so nothing waits
   on them.

37. **The E118 family's starts with findings 29 to 36 together** (2026-10-30; X: a play session per body and device,
   2.5 s of lab time, its error or its composite). E122's TFT start reaches the GUI state `0x0108`
   SS_COMMON/ID_ST_CA_REQ_DISP as in finding 31; its composite (finding 36's compositor, 720x480) holds one value, so
   the clock warning the OSD engine draws into OSD layer 2's records does not reach the composed planes yet (which osd
   word carries which GUI layer is finding 36's open I). E122's EVF start, now opening device code 6 (finding 35), runs
   past the camera application's start (S-CAMAPP) and stops on `tsnd_dtq` with timeout -1 to a full queue 156 (from
   `0x500484bb`). E118's and E120's TFT starts and E120's EVF start run past UI_IN and stop at the lab's `g4set`
   (H-G4SET), which E122's `MODELS` entry gives and theirs not (finding 34: E122's non-override facts are to be given
   per body). E118's EVF start faults earlier, a trap 7 at `0x5006e002` (not read yet, ?).

38. **The kind-3 composite's palettes are by GUI layer** (2026-10-30, `docs/om1-vsc-spec.md` section 12,
   `src/dev/vsccompose2.mjs`; corrects finding 36). With E122's GUI updates committed (finding 39) the TFT composite
   refused two things (X): `0x1b8` held `0x10`, a stray bit to the bank bit 16 finding 36 had read (OSDCP2_FIELD), and
   OSD3 drew 335,536 pixels of 255 against a 32-entry palette (PAL_FIELD). Both readings were wrong (D): the palette
   writer's `btst 16,d2` (`0x50307af4`) and the commit's flip (`0x50309f14..0x50309f24`, `and -17` / `or 16`) take
   16 as a mask, so the bank bit is bit 4; and the GUI's update puts GUI layer 2 - k's buffer in the display record's
   osd word k (`0x506c0aa3..0x506c0b25`: word 0 is checked with layer 2's dirty flag, `0x506c1c63(2)` and
   `0x50a5ccb5`, word 2 with layer 0's), so with the commit's OSD1 = word 2 and OSD3 = word 0 OSD1 shows GUI layer 0
   (palette id 2, `+0x600`), OSD2 layer 1 (id 1, `+0x680`) and OSD3 layer 2 (id 0, the 128-entry banks), as on E143
   (OSD3 = GUI layer 2). The planes' contents agree (X, the three buffers' histograms at the clock warning): OSD3 holds
   layer 2's indices 13..33 on its fill 255 (entry 127 of id 0, transparent), OSD1 layer 0's fill 31 (entry 31 of id
   2, transparent), OSD2 layer 1's fill 5 (entry 5 of id 1, `0x19808000`, black at 25 / 31). The compositor takes
   plane q's palette by id 2 - q and the bit `0x10`; the TFT composite then shows the clock warning (an orange clock
   and Y/M/D on the dimmed background, 8 values, X) in the firmware's own palette, the geometry of the false-colour
   dump of layer 2's records. `test/test_vsc3.mjs` (21 checks) drives the three layers as the clock warning leaves
   them. Which of OSD1 and OSD2 the chip draws on top is not read (the compositor kept kind 2's order, OSD3 last; I;
   since finding 96 it draws them by the GUI's order code, for E122's 3 OSD1, OSD3, OSD2 from the top, I).
39. **E122's display sync** (2026-10-30, `src/fw/facts.mjs` displaySync, `src/lab/camapp.mjs` S-DISPSYNC). The
   one-value composite at E122's shooting screen state (finding 37) was no compositor question: after the open's two
   commits of empty planes (`0x50309dc5`, X) the commit was not called again, DMA12..DMA14 stayed unwritten, and the
   GUI's updates sat in a display sync module E143 does not have. Its request is `api_disp_Disp_Update_Osd`
   (`0x502c9c6c`, d0 the sync type, d1 the device code) -> `Disp_Sync_Update_Osd` (`0x50483b96` -> `0x50483cda`), which
   queues the OSD handles in the device's manager block (`0xa18a37f4 + 56 n`, the blocks MODELS mm_init sets up, D):
   type 3 is command 4, which from state 0 or 3 leaves the block in state 3 and commits nothing (`0x50484370..0x504843ae`,
   D); an image request (commands 1, 3, 5, the through image's) commits both. The GUI sends type 3 while the TFT's sync
   word (`0x61600a24`, getDispSync `0x50694c65`) is set (`0x506c0d01..0x506c0dd4`, D), and the application sets it with
   CameraCommon::setDispSync (API `0x1012d`, `0x506d5889`) at its start and again after about 2.5 s (X; E143's
   application calls it too, X). Natively the through image releases it (I); the lab runs no through image. The rule `displaySync` now reads this form: the
   request by the name its trace loads (`mov "api_disp_Disp_Update_Osd",a0`), taken where no entry loads the id
   `0x10035`, the image sync by the id `0x10037` as before (`0x502c9f95`), and, through the image sync's one caller, a
   wrapper (`0x502c07ea`), stopRecView's two calls of it, each after a clear of one panel's sync word through the
   setter `0x50695318` (d1 0 the TFT, 1 the EVF, D). Its kinds differ from the other bodies': kind 1 passes the block
   command 12, which the handler (`0x50484490`) does not take (X: the state stays 3), kind 2 command 16 (the image),
   kind 0 command 17, which commits the OSD in states 1 and 3 (`0x504844dd..0x504844f7`, D; X). The fact gains the
   release's kind and panels (1 and [2] on the 15 other bodies, 0 and [0, 1] on E122), and S-DISPSYNC sends those. E122's
   TFT and EVF starts then draw the clock warning (X, `0x0108`). E118 loads the request's name but has no image sync of
   the id, E120 neither (X): the rule reads none there, and their display syncs' forms are ?. With the movie time
   answered by hand (exploration only, track 2's stop) S1 composed the shooting screen on both panels (P, 1250, -.-,
   +2.7, ISO-A 200, 999, COLOR 1, S-IS AUTO, a touch icon on the TFT, X).
40. **E122's EVF and the touch task's queue** (2026-10-30, `src/lab/play.mjs` S-TPSEND). The full queue 156 after the
   application's start (finding 37) is the touch task's (`touch_task` queue word `0x600411d2`, flag `0x60040ff8`, bit 8,
   read by the rule since finding 11; the task `0x5030ba09`, "[TP]touchpanel_main", static id 98, which the boot chain's
   stage starts after its init `0x5030b96f` joins the queue to the flag, `0x50186200..0x5018620e`, D). The lab starts
   no touch task on E122 (MODELS touch false, the panel's open unplaced), and the queue holds one message: both opens
   put cmd 4 there (`0x50302973..0x50302984`; the EVF's under the DISPLAY OPEN of code 6, `0x502f6b7b`), which fills
   it, and on the EVF the application's Set_Touch_Panel_Ctrl_Area (API `0xd001f`, `0x502f4c28` -> `0x5030bda9`) then
   sends cmd 8, TP_SET_CTRL_AREA, whose tsnd_dtq waited for good (X; the TFT start sends no second message). Not a
   device the display waits on and no EVF mask. S-TPSEND now also stands in for an asynchronous send to the touch
   task's queue from a task (not a display run) while the touch task does not run in the lab (before H-TPINIT, or
   with the panel not modelled): it runs the touch task's loop for the message as the synchronous S-TPSEND does (its
   flag wait returns the bit, its receive gets the message), wrapping OlyQeWr's routing. A display run's message is
   queued natively as before: run through the loop, E118's open's cmd 4 boots its touch IC, which the lab does not
   model ("TP BOOTLOAD ERROR", then every task blocked, X), where queued it leaves E118 at its earlier stop. On E122's
   EVF it runs the application's three cmd 8 (X; the open's synchronous cmd 5, `0x50302ac2`, is the synchronous
   S-TPSEND's, as before). E122's EVF start then runs past the application's start to the clock warning, composed on
   the 1024 x 768 device from the 640 x 480 canvas (X). The lab's other EVF masks (the through permit, the IMG fit,
   H-RESEND's check) were not met (the family runs no through image).

41. **The E118 family's card and file system** (2026-10-30, `docs/hle-gaps/4.8.md` 4.8.8). The movie time's divide by 0
   (finding 31) was not the movie module's: the object `0x618c0ff0` is the file system's volume object, which the
   file layer's init creates (`0x5056fc92` -> `0x5056900d`, its store `0x5056ef9c`, D) and whose free count at +8164
   the FAT's cache flush sets to -1 (`0x5056f488..0x5056f490`, as E143's `0x50888202..`); the movie time divides by
   its word +8168 (`0x5056f5bb..0x5056f5c6`, D; what that word holds is ?). That init is the file system's bring-up's
   call, as on E143: the bring-up `0x5057799c` (the boot chain's call at `0x501867d3`; E143's `0x5088fc8d` from
   `0x500242ab`), which the lab ran only on the bodies whose card is native (H-FILEINIT). `0x50577796`, named in
   finding 31, is not on that path (a drive flag test called at `0x5057f1b6`, D). The family's file system is the
   other bodies' library, instruction for instruction in the parts read (the bring-up, FILECLBK's loop and class
   dispatch, the dosfat and dcfnum handlers, the 45 places of the unformatted error `0xe08`, X), with five seams of
   another form, which `src/fw/facts.mjs` fileSystem now reads (D at E122's, the same on E118 and E120 by the rule, X):
   - *The SD command layer* `0x50581242`: `mov a0,a2; cmp 0,a2` and one busy word (`0xa1c87d70`) where E143 has a
     table per port, the command's status at +62 and its response at +28 (E143 +74, +32), the code, argument,
     buffer, block count and size in the same order around the response (+20, +24, +44, +48, +52: the issue
     `0x50581563..` writes the code to SD_CMD and the argument's halves to SD_ARG, `0x505814dc..` the buffer, count
     and size to the DMA wrapper and SD_SIZE). The rule reads the layer by its opening, the busy completion and the
     command's clear, and gives the fields (`command_fields`), which S-SDCARD now takes from the fact: one SD host,
     port 0 at `0x99000000`, SD_INFO2 bit 13 polled at `0x5058108c` (the board's `sd`, D).
   - *The file layer's flash record* in place of E143's NAND area: the drive status reads a record of
     `0x50579b21`'s 47480 bytes, rounded to 512, from `0x402a0000` with the flash access `0x500510c1` op `0x103`
     (`0x5056482c`), the 1024 bytes after it (checked for "OLYM", `0x50564950`), and writes with op 0 (`0x50564d94`):
     S-FSNAND keeps the two records, `[0x402a0000, 0xbe00]` (E118 and E120 at `0x40280000`, X).
   - *The album manager's init* `0x505885df`, from the DCF numbering mount (`0x50563142`): it starts TSK_ALBM_MAIN
     (task 90, `0x5058d097`) and sends it command 1 synchronously on queue 201 (`0x5058d14d`), which the lab does not
     run; read by its trace "[ALBM]init exec" (only the E118 family holds it, X), and S-ALBM returns from it as on the
     other bodies.
   - *The drive status* `0x5057e8e3` (`mov d0,d3; exthu d3` and the compares in another order) and *the flush's
     return* `0x5056f480` (the object by `mov (abs32),a0` where E143 reads it from the stack).
   - *The dosfat error* is not stored in the request's block (E143 stores it at +48, `0x50881736`; E122's dosfat ends
     `0x5056958e` without it, D): FILECLBK replies it to the sender (`0x50577e41`, `{u16 status, ...}`). The rule
     reads where dosfat leaves it (`storage.fat_error`: +48 on the 15 other bodies, three stores each, null on the
     family, X), and where it is null the lab's mount and format requests read the reply's status through an
     observer at the reply (`storage.fileclbk.reply`), installed only while the request is out (on E143 an observer
     at the reply for the whole session changed golden's output layer with screens and devices identical, X).
   With these E122's card is native (`src/fw/models.mjs` card_fs): the bring-up starts FILEFGND, DCFPROC_SUB and the
   third task, the SD init needs no UHS-II fallback (CMD0, CMD8, ACMD41 .. CMD16, X: the card's log), the blank 8 GiB
   card mounts with `0xe08` after 275 ms, the firmware formats it FAT32 `NO NAME` at sector 8192 with 32 KiB clusters
   (165 ms) and mounts it, the drive status is `0x3780`, and the DCF numbering mount gives folder 100, file 1 (X). The
   movie time no longer divides by 0: the screen shows `00:37:19` (FHD F 60p) and 1470 shots, which the firmware
   counts from the card (X: OSD layer 2's records after S1, read back as an image in false colour).
   E118's and E120's cards stay S-CARD's (`card_fs` false): their starts stop before the play bring-up runs the file
   system (finding 37), so it is not tried on them.

42. **E122 through modelcheck's path** (2026-10-30). With its card native, E122's TFT start, S1, S2, PLAY, INFO and
   PLAY run without a stop: `0x0108` SS_COMMON/ID_ST_CA_REQ_DISP after the start, S1 and S2 (one picture,
   `P1010001.JPG` in `100OLYMP`, read back by `refs/volume.mjs`), PLAY `0x0608` SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE, INFO
   `0x060b` ID_ST_DISP_DETAIL, PLAY back to `0x0108` (X: `bin/modelcheck.mjs E122 --no-port`; with `--card-size 64`
   the same path on an exFAT card, 9999 shots). It fails the count
   probe only: the composite holds one value (the kind-3 compositor's open, finding 36), so no pixel follows the count.
   The probe would also fail on the screen's cadence: E122's count is the application's getAvailableShootCount
   (`0x506b3aff`, its trace "OlyHfwOpeShoot::getAvailableShootCount start"), which asks the query (`0x502e3440`)
   six times in the 4 s after the start, once in the 3 s after the first S1 and not in the 3 s after a second S1
   (X: an observer on the query), where the E142 lineage's GUI item asks at each refresh (finding 16): with the
   query answered 777 right after S1 the count drawn in OSD layer 2's records reads 777, and with the answer removed
   it stays 777 for 4 s (X: the records), so the probe's third window would find no pixel back at its first value
   (I). What makes the application ask again is ?. PLAY's screen draws the file number `000-0000` and `0` in its
   records, INFO's detail `0x0` and `0mm` (X), where the picture is `100-0001`: E122 has no play component wrappers
   (finding 31, S-PLAYCOMP stands for nothing there), and what fills the playback's file information on it is not
   read (?). The EVF stops where it did (finding 37, queue 156). E122 is not in modelcheck's checked set: the count
   probe and the EVF fail.

43. **What a chained port takes from its reference** (2026-10-30). A body with `port_via`
   carries its reference's effective overrides and the knobs its `carry` lists (`src/fw/place.mjs` carryOverrides,
   `src/fw/knobs.mjs`), nothing else: every other field of the reference's `MODELS` entry is the body's to decide,
   read by a rule where the shape repeats or given in its own entry with its evidence. `test/test_facts.mjs` now
   checks it: a chained body gives or reads each field its reference gives, but the firmware's identity, the port's
   own fields, the knobs not carried and the stand-ins a body owns by nature (`return_stubs`, `call_skips`,
   `vsync_alias_flags`, `ui_out`). E122's fields, decided on E118 and E120 (D at each place, X at the stops):
   - `state_log_regs` became a rule (`src/fw/facts.mjs` stateLog, fact `state_log.regs`): the state log's one caller
     stores the new state at W and loads W - 4 and W into the log's arguments (E143 `0x510c2af0..0x510c2b0a`: a0, a1;
     E118 `0x50b933ef..0x50b93405`, E120 `0x50914158..0x5091416e`, E122 `0x50b9838a..0x50b983a0`: d1, a0). It reads
     a0, a1 on E143, E146, E147, E144 and E145 and d1, a0 on the 13 others (X, the 18 images); E139's and E122's hand
     values go. E134, E137, E142, E140, E125, E133, E130, E129 and E132 had taken the lab's a0, a1, so their `state`
     events named the wrong registers' values (the GUI state the lab reads from the caller's object was right, D);
   - `mm_init` became a rule (mmInit, fact `mm_init`): the call right after the boot chain's `"3_8"` trace, E122
     `0x50483a1f` (its hand value), E118 `0x5046ae65`, E120 `0x50447041`, the same module's init in another form (two
     slots set up, then the slots' calls; all three near one place of E143's code, X: `bin/xwhere.mjs`); null where
     the chain starts a task there (E143 `0x501e96f1`, E144 `0x5018f813`) or holds no such trace (X, the 18);
   - `g4set` (the shared stand-in, as on every ported body), `touch: false` (the panel's open, E143 `0x501e40da`,
     unplaced on both) and `frame_plane: null` (framePlane reads none; the frame display mode set and the AF upload
     unplaced) are given per body (X: `port.json`); `IDLE_SWITCH_STATES`' composite cable `0x0500` applies by code
     (both tables hold it, X); E122 gives no `return_stubs` or `call_skips`.
   Past `g4set` the starts met three addresses their maps had wrong or not: E118's function direct start, which
   funcDirect had not found because its opening also keeps a1 at (28,sp) (`0x50b78a12`; the start `0x50b78a3a`, the
   id in d3, D: the rule now takes that store; the 17 others unchanged, X); the GUI task, which both maps had put on
   another task's opening of the same form (E118 `0x50c3d339`, E120 `0x509bd6e4`), read now by its start trace
   `"[GUI App]:Start Gui Task"` (guiTask, fact `menu.task`; E118 `0x50b93162`, the entry its application starts, X;
   E120 `0x50913ecb`; the 13 other bodies holding the trace keep their places, X); and E120's CA_MAIN, which neither map
   places (override `0x508eaf45`: its object of 68 bytes, constructor and run as E122's `0x50b738ce` in short call
   forms, D). The PWR_EXEC queue word (finding 34): S-MODACK reads E143's 20 module-queue id words through the port,
   and by the object-name table five read another queue's id on the family (XTC_APP_EXEC `0x80` by name, `0x7a` read;
   TFT_EXEC `0x6e`, `0x68`; LENS_COMMAND `0x34`, `0x31`; FCS_EXEC `0x1e`, none; PWR_EXEC `0x86`, `0x80` on E118 and
   E122, none on E120; X). Up to the stops below the applications post to one module queue, 104, which S-MODACK
   answers (X), and to none of these. The two readings differ on 13 of the 15 other bodies as well (E146's XTC_APP_EXEC
   `0x77` by name, `0x76` read, X); that the name table's id is the queue's holds on E143 (X) and is I elsewhere. Next
   (done, finding 99): the module queues read from each build's API target table by a rule.

44. **E118's EVF waits for its serial transmitter** (2026-10-30). The trap 7 at `0x5006e002` was the display run's
   budget running out in the serial driver's polled send (`0x5006dfc3`): after its byte loop (`0x5006e24b`, which
   writes `+0x18` while `+0x1c` is not 0) it waits until the channel's `+0x1c` equals the depth word the channel's init
   keeps (`0x611515c0 + 4 x ch`: 16, 16, 16, 16, 64 for channels 0..4, X at the stop; the channel records
   `0x6011c034 + 0x60 x ch` name `+0x18` and `+0x1c` at +24 and +28, D). E118's EVF panel takes its command list over
   channel 2 (`0x98500000`) at 4 MHz in that polled mode, a GPIO pin (139) around each command (`0x502d3b20..`, D); a
   lab-stub page read `+0x1c` as 0. The family's board now presets each enabled channel's `+0x1c` to its depth, a
   transmitter that is idle (that `+0x1c` counts free entries is I); E118's EVF open completes, E122's and E120's
   stops are unchanged (X).

45. **E118 (E-M5 II) to its shooting screen state** (2026-10-30). Past the open, E118's start faulted in its GUI task
   (`0x50b8f68d`, a bus error at `0xc000002c`): the search for font record 147 (`0x50b8f675`) in the font table of the
   icons record (the table at record offset `0x808848`, 78-byte records) ran off the table's end, whose records from
   the 26th were the bitmaps record's bytes (X). E118's loader puts the icons record at `0xa24e2c00` and the bitmaps
   record at `0xa2cebc00` (resLoader, D), and the icons record is `0x809400` bytes (its head, X): 0x400 bytes overlap.
   The lab wrote both records at its start, the bitmaps record last; the firmware asks for the icons record at the
   GUI's start and for the bitmaps record later (X: the lab's request log). On a body whose records overlap the lab
   now writes each record again at its request (`src/lab/resources.mjs` overlap; E118 alone of the 18, X). E118's TFT
   and EVF starts then reach the GUI state `0x0108` SS_COMMON/ID_ST_CA_REQ_DISP (X), at 0.2 s of lab time, with E122's
   events (POWER_ON `0x9601`, `0x9b01`, the application's `0xf001`), and the OSD engine draws the clock warning (a
   clock and Y/M/D) into OSD layer 2's records on both, the EVF's centred for its 640-wide canvas, and fills layer 1's
   640 x 480 area on the EVF (X: the records read back as images). The composite is one value (finding 36's open;
   since findings 38 and 39 the display sync's, finding 47). At the first long timer (about 2.2 s) the start stops on both devices where E122's does,
   in the movie time's division by the movie module's object word (`0x5055ee88`, E122's `0x5056f5c6` code; the object
   pointer `0x6189b858` is 0, X), the file system's volume object, which finding 41 brings up on E122. S1 was not tried past it.

46. **E120 (E-M10 II) at POWER_ON** (2026-10-30). With findings 43 to 45 E120's TFT start runs the application and the
   GUI natively and stays in `0x0102` POWER_ON (X: 4 s of lab time, the OSD records only filled, the frame one value).
   Its GUI takes E118's events up to `0x9b01` and no `0xf001`. The application takes the same events in the same order
   on both (X: the event its main loop has handled, E118 `0x50b6b3da` (200,sp), E120 `0x508ebc8e` (196,sp)):
   `0x05000000`, `0x04000000`, `0x04000016` (after which it asks the GUI for `0x9b01`), `0x0900001b` (E120 `0x0900001a`),
   `0x05000003`, `0x09000023` (E120 `0x09000022`), `0x09000009`. Handling `0x09000023` E118 asks for `0xf001` (its
   request list sent through the GUI's request table, `0x50b777d5`, D); handling `0x09000022` E120 does not. The two
   runs read the same settings in that handler up to setting 44 (0 on both, X), after which E118 reads 1508, 683 and
   402 and E120 the properties 26, 478, 24, 4 and 434 (X): the branch is ?. Compared and alike: the queue traffic (the
   DISPLAY cmd 33 reply and S-MODACK's answer to queue 104 on queue 6), the module-9 readers, the UI_IN layout (monitor
   bit, switch states); E118 also asks the touch panel for its swivel (`Set_Touch_Panel_Swivel`, a synchronous send to
   TOUCHPANEL 156, cmd 10, which S-MODACK's fallback returns), which E120's tilting monitor has no counterpart of.
   E120's EVF start stops on E122's EVF stop, `tsnd_dtq` with timeout -1 to the full queue 156 (from `0x500484bb`;
   queue 156 is TOUCHPANEL, the touch task's, which the lab does not start on the family; finding 40).
   Also measured: E120's device open waits in a loop of its own (`0x502d9b0c`: a 2 ms sleep until the word
   `0x61879784` is 1, with a timeout, 28 ms per call from the open's command list at `0x502d01c5`) for a callback
   (`0x502da12c`) that the pin driver's attach registers for GIO pin 30 (`0x502d99cf` -> `0x500647ed`, the attach
   taking pins below 224 and keeping a callback per pin, D; which line pin 30 is, ?; the callback also sets bit 1 of
   the touch task's flag word `0x60040f52`, D). The lab raises no pin interrupt: the callback never runs (X, 0 hits in
   2 s after the bring-up), every wait times out, and the TFT open takes 300 s of lab time, the EVF's 500 s (X; E122's
   TFT open takes 300 s as well, E118's well under one). With the wait answered at once (exploration, not landed) the
   TFT open takes 0.19 s and the start still stays at POWER_ON (X), so it is not the stop's cause.

47. **The E118 family with findings 38 to 46 together** (2026-10-30; X: a play session per body and device to 5 s of
   lab time after the start, the composite read back, and `bin/modelcheck.mjs`). E122 (PEN-F) runs without a stop on
   both panels and its composites show the shooting screen in the firmware's palette (P, 1250, -.-, +2.7 and the
   exposure scale, ISO-A 200, S-AF, the movie mode FHD 60p, 00:37:19 and 1470 from the card; 19 values on the
   720 x 480 TFT, 11 on the 1024 x 768 EVF); its device opens still take 300 s and 500 s of lab time (finding 46's pin
   wait). `bin/modelcheck.mjs E122` passes the path on the TFT (start, S1, S2, PLAY `0x0608`, INFO `0x060b`, PLAY back
   to `0x0108`) and the EVF (start, S1, S2), the card formatted FAT32 and counting 1470 shots on the 8 GiB card, exFAT
   and 9999 at 64 GiB, S2's picture read back by `refs/volume.mjs` on both. Only the count probe fails, for finding
   42's cause (the application asks for the count at its start and after the first S1 only): E122 is in modelcheck's
   checked set, the probe in its PROBE_XFAIL, strictly, so a probe that passes fails the run. E118 (E-M5 II) reaches
   `0x0108` on both panels and stops at about 5 s of lab time in the movie time's division (`0x5055ee88`, Fault 6,
   finding 45), its composite one value: its GUI's updates wait in its display sync, whose form the rule does not
   read (finding 39). With its card's file system native (exploration, not landed) its start ends in more than
   2,000,000 stand-in calls (which stand-in, ?), so its card stays out. E120 (E-M10 II) stays in POWER_ON `0x0102` on
   the TFT and, past queue 156 since finding 40, on the EVF (finding 46), its composite one value.
48. **E118's display sync and its planes without level words** (2026-10-30, `src/fw/facts.mjs` displaySync and
   vscLevels, `src/dev/vsccompose2.mjs`, `docs/om1-vsc-spec.md` section 12). E118's one-value composite was its display
   sync's, as E122's had been (finding 39): its GUI sends api_disp_Disp_Update_Osd (`0x502b147a`, through the API
   dispatcher's call at `0x502a91fa`) type 1 at 0.19 s, whose commit enabled no plane, then type 3 at 0.22 s and at 2.2
   s, and the VSC's commit (`0x502e2174`, the function of E122's `0x50309dc5`) ran after none of the type-3 requests (X:
   observers). E118 has E122's API (D): the request's checks, the image sync api_disp_dummy_Disp_Update_Force_Disp_Sync
   (`0x502b16ec`, E122's argument checks and codes 15, 16, 18), whose trace loads its name and no API id, so the rule
   had found none; the wrapper `0x502a9281`; stopRecView's two calls of it after the per-panel clears through the setter
   `0x506a6b0f` (`0x5082200b`, `0x5082202f`). Its display sync module is another one (D): the request maps type 3 to the
   module's asynchronous OSD update (exec 5; with bit 31 set exec 3, which waits; `0x502b1513..0x502b1521`), which from
   the idle state 8 leaves the device's state byte at 2 and commits nothing (`0x5046b691`, `0x5046b7c7..0x5046b7cb`);
   the force path's code 18 (kind 0 with a0 1: `0x5046b188` -> `0x5046b1a2`), admitted in states 0 to 3 (`0x5046bb6e`),
   commits the OSD in states 0 and 2 (`0x5046b28a`, the module's commit `0x5046c0c0` with 1) and leaves state 8. The
   rule now reads the image sync by that name where no entry loads its id, as it reads the request, and gives E118
   E122's release (kind 0, panels 0 and 1); with S-DISPSYNC sending it the commit follows each synced update (X: at
   0.235 s and 2.27 s, with the GUI's buffers). The composite then refused OSD7..OSD9 unwritten (UNWRITTEN at
   `+0x2e0..+0x2e8`): E118's open (`0x502e1b48`) stores no level where E122's stores `0x100` (`0x503097b7..0x503097c6`),
   and no word of E118's image holds the three addresses (X, a byte scan; E120's code sets them, `0x502d6c9c`, D). A
   rule (vscLevels, fact `board.vsc.levels`) reads whether a kind-3 build names them: true on E122 and E120, false on
   E118 (X). On a build that names none the compositor draws each plane at the full level, the plane's bit set in the
   header's ASSUMED word with a note (what the chip does with its unwritten level word is ?). E118's TFT and EVF
   composites show the clock warning, an orange clock and Y/M/D (8 values on 720 x 480 and on 1024 x 768, X), until the
   movie time's division stops the start at 4.3 s of lab time (finding 45). E122's facts and frames are unchanged (X: 19
   and 11 values at 5 s, golden), and the 15 other bodies' display sync facts too (X: the rule on the 18 images).
   `test/test_vsc3.mjs` drives a plane without level words on E118's board (25 checks).
49. **E120's display sync takes records** (2026-10-30, `src/fw/facts.mjs` displaySync, `src/lab/camapp.mjs` S-DISPSYNC).
   E120's one-value composite at POWER_ON is the firmware's state: its GUI's three layers hold only their fills, layers
   0 and 1 index 31 and layer 2 255 on the 800 x 600 canvas, each a transparent entry (palette ids 2 and 1 entry 31, id
   0 entry 127, transparency 0), and its one display update is a type-1 request with no OSD handle, so the VSC's commit
   (`0x502d72a7`, the same function) runs only for the open's two empty commits and DMA12..DMA14 stay unwritten (X: the
   records, palettes and observers at 5 s). E120 holds neither of E118's names: its display API takes records (the
   `_Multi_Ext` functions, D). api_disp_Disp_Sync_Update_Osd_Multi_Ext (`0x502a6042`) takes a0 a record of the OSD
   handles, the u16 type at +16 and the device code at +20 (1 the TFT; `0x502a6062..0x502a607b`) and passes the type to
   the module as its exec (3, 5, else 1; `0x502a608b..0x502a6097` -> `0x50447127`), whose force path is E118's
   (`0x5044737e`, E118's `0x5046b1a2`); api_disp_Disp_Sync_Force_Update_Multi_Ext (`0x502a663b`) takes a record of the
   u16 code (15, 16, 18; `0x502a6687..0x502a6693`) and the device code at +4, code 18 into the force path
   (`0x50447364`). stopRecView calls it itself (`0x507ccd72`, `0x507ccd98`), each call after a clear of one panel's sync
   word through the setter `0x50653b0f` (`0x507ccd61`, `0x507ccd85`). The GUI's synced update is type 5 (`0x5067b98e`),
   the asynchronous one. The rule reads this form by its two names (a name may be loaded up to 0x20 bytes into the
   function: E120's request clears its locals first) and gives the record's fields (`record`: type +16, device +20,
   synced type 5, code 18 at +0, device +4), and S-DISPSYNC reads the request's type and device from the record and
   releases with a record of code 18. Exploration only (not in the lab): with the GUI's `0xf001` posted after the start
   (E118's application asks for it, E120's does not, finding 46) and the movie time answered, E120's GUI reached
   `0x0108`, sent type 5 with its three layers' buffers and nothing was committed; S-DISPSYNC's release then composed
   its shooting screen on the TFT and the EVF (P, 1", -.-, 0.0 and the exposure scale, ISO-A LOW, S-IS AUTO, L N, FHD F
   60p, 00:00:00, 999: 22 values on the TFT, 14 on the EVF, X). In the lab E120 stays in POWER_ON.

50. **E118's card and the sub-CPU's card line** (2026-10-30, `docs/hle-gaps/4.8.md` 4.8.8). With E118's card native the
   file system's bring-up (H-FILEINIT, a lab call) ended in more than 2,000,000 stand-in calls: 1,999,982 of them
   OlyTaSS(1) from the sleep wrapper `0x505768bd` (X: the callers of the hle's stand-ins, the stack at the sleep). The
   sleep is the poll of the SD driver's switch of a card line (`0x5057e30c`, from the SD init's `0x5057e06c` with d0 1,
   `0x5057e083`), which the driver makes right after the card's supply on each body, in two forms (D): E122 sets GIO
   pin 74 (`0x50582b1b` -> `0x50582ace`), E120 pin 59 (`0x505566e4`), and E118 asks its body control for it, a
   24-byte request of code 42 with a callback (`0x5057e2fe`: the status to +18, 1 to +20) through the request entry
   `0x5015ee69` (codes 2..44 through the table `0x601b14dc`), and sleeps 1 ms at a time until the callback has run.
   Request 42 writes register `0xdd` of the sub-CPU's link with the switch byte (`0x5015f30a`) and goes out through a
   deferred call (`0x50160421` -> the post `0x50061df8`), the transaction's completion calling the request's callback
   (`0x5015f367` .. `0x5015f3ab`, D); the module's dumps name the link's lines (`--bc_scpu--` RST, CS, RDY, RQ, TRG and
   `--bc_ssc--`, D; that it is the sub-CPU's serial link is I by those names), which the lab does not model. Which card
   line it is, ?. `src/fw/facts.mjs` fileSystem reads the request form as `storage.card_switch` {send, ret, callback,
   code} (E118 `0x5015ee69`, `0x5057e34a`, `0x5057e2fe`, 42; null on E122 and E120; X), and S-SDSWITCH answers it at
   its send: the callback with status 0 (I: the sub-CPU's answer), then 0 from the send (`src/lab/storage.mjs`). Seven
   E144-family bodies hold the same request (E134, E137, E125, E133, E130, E129, E132, X), behind a test that is false
   in their build (E130 `0x505f3f03`: `0x505f39f8(2)`, 2 == 1, D), so their sessions never send it (X: E130's, no
   send). The deferred call's trigger was a stub word: the family's deferred-call init has four words where the other
   bodies' have six, `0x9b8000f4` and `+4` with IRQs 30 and 31 on every core, `+8` and `+12` with 32 and 33 on its own
   core (E118 `0x50061d01`, E122 `0x5005f419`, E120 `0x50060a1d`; the handlers disable 30 and 31 and write 0 to 32 and
   33, `0x50061f37..0x50061fcb`, as E143's, D). deferredCalls reads that form too (the 15 others unchanged, X), so the
   family's board has the triggers (`src/dev/dpc.mjs`) and H-DPCINIT runs its init; the family's sessions post nothing
   up to modelcheck's path's end (X: the init's four writes only). With S-SDSWITCH E118's bring-up mounts the blank 8
   GiB card as E122's does (`0xe08`, the firmware's FAT32 format `NO NAME` at sector 8192 with 32 KiB clusters, the
   mount, drive status `0x3780`, DCF folder 100, file 1, X), and E120's too (X, its TFT and EVF starts, which stay at
   POWER_ON `0x0102`): the card is native on all three. E118's start then runs past the movie time's division
   (finding 45's stop) to the next long timer's (finding 51).
51. **E118's movie record time and modelcheck's path** (2026-10-30). Past the volume object, E118's start stopped at
   about 5.6 s of lab time in a Fault 6 at `0x50535c40`, a `divu` by the byte `0xa1c2fad8` (X: S-LONGTIMER's settle;
   the stack: `0x5051876b`, `0x502b75ec`, `0x506c512e`). The function (`0x50535bf4`) fills the movie module's record
   time for api_movie_Get_Time_Record_Movie (`0x502b75d3` -> `0x5051875a`, the place of E143's movie time query
   `0x5042da58`, which getMovieTime calls), dividing a frame count by the frame rate byte without a test
   (`0x50535c34..0x50535c42`, D); E122's and E120's record time multiplies a word by 1000 there (E122 `0x5054664a`,
   D). The rate is the movie module's set-up's (`0x50535c83`, its +6, called from the record sequence's state
   handlers `0x50547042` and `0x50547f09`, D), which the lab does not run: E143's own query finds the same rate 0 and
   logs `0x39000903` from its rate conversion, which E118 holds too (`0x50534891`, D). `src/fw/facts.mjs` movieRate
   reads the unchecked division (fact `card.movie_rate`: E118 `{fn 0x50535bf4, rate 0xa1c2fad8, error 0x9d05}`, null
   on the other 17, X), and S-MOVRATE (`src/lab/camapp.mjs`; narrowed to the divide by finding 59 and retired on
   2026-12-14 for A-CPU-DIV0) returns the function's own error for no struct (`0x9d05`)
   while the rate is 0, without the division; the query then answers its error, as E143's does. E118 then runs
   `bin/modelcheck.mjs`'s path on both panels (X): on the TFT start, S1, S2, PLAY `0x0608` SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE,
   INFO `0x060b` ID_ST_DISP_DETAIL and PLAY back to `0x0108`, on the EVF start, S1 and S2 (and, in a play session,
   PLAY, INFO and PLAY as on the TFT, X), the card formatted FAT32, 2116 shots, S2's `P1010001.JPG` read back by
   `refs/volume.mjs`; with `--card-size 64` exFAT and 9999 shots (X). OSD layer 2's records (read back as images in
   false colour) show the shooting screen after S1: P, 8000, -.-, ISO-A 200, S-AF, S-IS AUTO, WB AUTO, 4:3, LN, FHD F
   60p, `00:37:19` and 2116 from the card (X). Only the count probe fails: the composite holds one value (its display
   sync's form is not read, findings 39 and 47), so no pixel follows the count. E118 is in modelcheck's checked set
   with its TFT and EVF, the probe in PROBE_XFAIL with that reason.
52. **The family's playback file number** (2026-10-30). PLAY and INFO drew `000-0000` and `0` on E122 (finding 42).
   OlyHfwOpePlyCom::getNumber has two branches on E143 (D): with its mode word (`0x60360c74`) not 3 it asks the play
   component through the wrapper `0x50acf1a8` (S-PLAYCOMP's getNumber), with 3 it sends the play module the
   synchronous request 5 (`0x50ace1db`) and reads the response block (`0x50ad46b4`) back: +4 the index, +8 the file
   number and +10 the folder as halfwords (`0x50ace206..0x50ace225`). The E118 family's getNumber is that second
   branch alone (E122 `0x506aacfa`, the reads `0x506aad25..0x506aad43`, D), which S-PLAYSEQ left unanswered. S-PLAYSEQ
   now answers request 5 from the image shown, its DCF name's numbers where the card is native (S-RECFILE's file;
   `src/lab/camapp.mjs`); the index counts from 1 as the component's does (I). E122's and E118's PLAY and INFO then
   draw `100-0001` and `1` (X: E122's composite, both bodies' OSD records). INFO's detail still draws `0x0`, `0mm` and
   the date `0001.00.00 00:00` on both: they come from api_play_Get_StillInfo_ExifData (API `0x30089`, E122
   `0x502e16b2`), which reads the play module's information for the picture, not read (?; finding 57).

53. **E120 (E-M10 II) past POWER_ON: the rec view word** (2026-10-30, `src/fw/facts.mjs` recViewStandby,
   `src/lab/camapp.mjs` S-RVSTANDBY). The camera application's own trace function (E118 `0x50b8af78`, E120
   `0x5090bce1`: `mov <name>,a1; call` at every step, its strings read at each call, X) shows where finding 46's two
   runs part: handling `0x09000023` E118 logs "isRecviewOnSubAppMdlRecview", "Recview OFF DISP", then
   ">>>setCameraAppData", the date setup's timer and "end sendEventToGui" (the request for `0xf001`); handling
   `0x09000022` E120 logs "Recview ON DISP" and asks the GUI for nothing (X). getRecViewState (API `0x20145` on both,
   the method E120 `0x506d2c1d` -> `0x50672f5e`, E118 `0x5072699a` -> `0x506c6453`) first calls a gate on the RecView
   component's state word W: E120's (`0x50654ba2`) reports a rec view unless W is 1, E118's (`0x506a7c75`) and E122's
   (`0x50696381`) unless W is 0 or 1 (D). W starts at 0 (E120 `0x615e07a0`, X). Past E120's gate the method reads the
   properties 26, 478, 24, 4, 434, 109 and 600 (`0x50672f96..0x50673070`): these were finding 46's reads after setting
   44, not the cause. S-RVSTANDBY stores the component's standby state 1 in W on the other bodies, but its rule reads W
   from the "[RecView] entryStandby " trace, which the family does not hold. The component is E143's code without its
   traces: the state helper `0x50791b40` (`mov a0,a2; mov d0,d2; call` the setter `0x50654c29`, `mov d0,(W); retf`)
   with the entries `0x507913b3..` in E143's order and states (2, 3, 1, 4, 5, 6, and 0 by `clr d0`; the standby entry
   third, `mov 1,d0` as E143's `0x50c65ff2`), and a second helper `0x507976dd` with 2, 3, 1, 4 as E143's `0x50c6ce93`
   (D). Where the trace is not held the rule now reads W by that form, the one word whose setter the helpers call, and
   the standby value from the gate `clr d2; call G; cmp n,d0; beq`, G `mov (W),d0; retf`. On the 15 bodies holding the
   trace the form gives the trace rule's word and the gate its n (X; E144 holds a second gate, of 2); E118 reads
   `0x615dec74`, E122 `0x61600a74`, E120 `0x615e07a0`, all 1. With W 1 E120's TFT and EVF starts take `0xf001` and
   reach `0x0108` SS_COMMON/ID_ST_CA_REQ_DISP, and the OSD engine draws the clock warning (a clock and
   Y/M/D) into OSD layer 2's records on both, the EVF's centred for its 640-wide canvas (X: the records read back as
   images); E118's and E122's stops and E122's modelcheck path are unchanged (their gates took 0 as none already, X).
54. **The E118 family's GIO pin 30 is the touch controller's INT** (2026-10-30, `src/fw/facts.mjs` touchIntWait,
   `src/lab/menu.mjs` S-TPINTWAIT). E120's open-time wait (finding 46, `0x502d9b0c`) belongs to the touch panel driver:
   its set-up `0x502d99a2`, which the device open's command list calls (`0x502d016b`), configures pin 30 and attaches
   the callback `0x502da12c` through the GIO driver's class-0 functions (`0x500647b6`, `0x500647ed`; the tables at
   `0x601151b4..`, E143's driver's form), and enables it (`0x50064823`). The callback stores 1 in `0x61879784` while
   the driver waits (`0x61879788` 0) and otherwise disables the pin and sets bit 1 of the touch task's flag word (a
   touch's data ready, I). The wait (2 ms sleeps until the word is 1, a timeout of d1 ms on the us clock) ends the
   command list with 150 ms, and its timeout logs "TP INT TIME OUT" (`0x502d0296..0x502d02a8`; E122 `0x50302930`, the
   wait `0x5030c426`, D): pin 30 is the touch panel controller's interrupt line. The lab models neither the controller
   nor a GIO interrupt on the family's board, so every wait timed out, and the us clock counts CPU reads until the play
   bring-up turns A-USLAB on (`0x50001ef1` reads channel 9's counter `0x98900074`; H-USCOUNT): the 150 ms took 300 s
   of lab time (X: the wait's elapsed count 150001 after 300 s). A rule reads the wait, its poll and the word from the
   call before that trace (fact `touch_int`: E120 `0x502d9b0c`, `0x502d9b4c`, `0x61879784`; E122 `0x5030c426`,
   `0x5030c466`, `0x6189f508`; null on the 16 others: the name is held by E118, E134, E137, E125, E133 and E130 too,
   E118 loading it after a wait inline in its touch driver's command list, `0x502e3fe3..`, which its open does not
   reach, and the others after no such call, X). S-TPINTWAIT stores 1 in the word at the poll, as the callback would
   on the INT, so each wait returns after its first sleep (how long the controller takes is ?). The opens' lab time
   (X, the DISPLAY OPEN step): E120 TFT 300.19 s -> 0.19 s, EVF 500.39 s -> 0.39 s; E122 TFT 300.18 s -> 0.18 s, EVF
   500.33 s -> 0.33 s; E118 0.19 s and 0.13 s, unchanged. E122 passes `bin/modelcheck.mjs` as before (X).
55. **E120 to E118's stop** (2026-10-30; X: a play session per device and `bin/modelcheck.mjs E120`). With findings
   53 and 54 E120's TFT and EVF starts run their opens in under 0.4 s, reach `0x0108` and draw the clock warning into
   the OSD records; the composite holds one value, the GUI's updates waiting in the display sync whose form the rule
   does not read on E120 (finding 39). At the first long timer, about 2.7 s after the start, and at S1 the start stops
   where E118's does (finding 45): in the movie time's division by the file system's volume object word +8168
   (`0x505372b0`, the instruction for instruction counterpart of E118's `0x5055ee88`, Fault 6; the object pointer
   `0x61899518`), which finding 41 brings up natively on E122 and the card's file system is the next step for. Up to
   that stop E120's application sends through its API sender to two queues only, 104 (TAKE_FUNC by the family's
   object-name table, which S-MODACK answers) and 146 (DISPLAY, S-DISPQ's), and to none of the five finding 43 found
   the port's words read as another queue's (X: OlyQeWr from the sender's return `0x502a9076`), so S-MODACK's ids from
   the API target table are not needed yet. E120 is not in modelcheck's checked set.

56. **The E118 family with findings 48 to 55 together** (2026-10-30; X: a play session per body and device to 5 s of
   lab time after the start, the composite read back, and `bin/modelcheck.mjs`). The three run without a stop on both
   panels and their composites show the shooting screen in the firmware's palette: E118 (E-M5 II) P, 8000, -.-, ISO-A
   200, the movie mode FHD 60p, 00:37:19 and 2116 shots from the card (21 values on the 720 x 480 TFT, 13 on the
   1024 x 768 EVF); E120 (E-M10 II) P, 4000, -.-, 0.0 and the exposure scale, ISO-A LOW, flash ±0.0, 00:37:19 and 2116
   (19 and 11); E122 as before (19 and 11). Their opens take under 0.4 s of lab time (finding 54). `bin/modelcheck.mjs`
   passes the path on E118 and E120 as on E122: the TFT's start, S1, S2, PLAY `0x0608`, INFO `0x060b` and PLAY back to
   `0x0108`, the EVF's start, S1 and S2, the card formatted FAT32 with 2116 shots on the 8 GiB card (exFAT and 9999
   at 64 GiB), S2's picture read back by `refs/volume.mjs`. The count probe fails on all three for finding 42's cause,
   now measured on each: with the query answered with the card's own count by a hook, the application asks six times
   in the 4 s after the start, once in the 3 s after the first S1 and not in the 3 s after a second (X, E118, E120 and
   E122 alike), so the probe's answer at its second window is never asked for. E118 and E120 join E122 in
   modelcheck's checked set, the three in PROBE_XFAIL with that one reason (E118's had been its one-value composite).

57. **The family's INFO still information** (2026-10-31, `src/lab/camapp.mjs` S-PLAYSEQ, `src/fw/facts.mjs`
   stillFields and realTimeGetter (the latter retired by finding 80), `test/test_playinfo.mjs`; addresses E122's).
   INFO's `0x0`, `0mm` and `0001.00.00 00:00` (finding 52) were no Exif read: api_play_Get_StillInfo_ExifData
   (`0x502e16b2`) is not called on the lab's path (X: an observer, 0 calls). The family's OlyHfwOpePlyCom::getStillInfo
   (`0x506aae51`) is E143's second branch alone, as its getNumber (finding 52): it sends the play module the synchronous
   request 3 (`mov 3,d0` `0x506aae93`; E143 with its mode word at 3, `0x50ace3d4`; the ids follow PlyCom's name table, 0
   startPlayService .. 3 getStillInfo .. 5 getNumber, D) and hands the response block to the converter E143's
   component branch uses (`0x506a9cc9`, E143's `0x50acc981`, paired by the port), which S-PLAYSEQ left unanswered:
   the converter read what getNumber's answer left in the shared block (+8 the file number 1, drawn as the year
   `0001`; D, finding 52's answer). On the
   camera the request is a transaction the HLS play component answers (the method `0x5078b672`, D) by
   api_play_Get_StillInfo_ExifData with the image's play-buffer handle (`0x5078b6c1`), which reads the image's Exif
   tags through `play_exif_search_tag` (`0x50ad1fb5`: DateTimeOriginal `0x9003`, PixelX/YDimension `0xa002`,
   `0xa003`, ExposureTime `0x829a` .., D) from the record the play module filled when it loaded the file (the play
   buffer's table at `0xa1c929dc`, `playbuff_get_img_info`; the current handle `0x6189a4f4`, set by
   api_play_Set_Current_ImageHandle `0x502dc680` and Set_Bank `0x502dcfaa` from the play module's code, D). Neither
   the components nor the play module's load runs in the lab, and S2's picture holds no Exif to read: it is
   S-RECFILE's JPEG of the lab's frame (`src/lab/jpeg.mjs`, JFIF only; since finding 104 after the firmware's Exif
   header, S-RECHDR). Not native, then: S-PLAYSEQ answers request
   3 from the picture's own record, kept at its END_SHOOTING_PICTURE: the date the camera's clock gives (its getter
   api_sctime_GET_REAL_TIME `0x502ee369` called natively, fact `clock.real_time` (retired by finding 80, which reads the
   clock on every body), read by the name its trace loads on the family alone: E118 `0x502cb0db`, E120 `0x502be4d7`, X),
   the size of the JPEG on the card, the release's exposure (S-PLAYCOMP's) and the focal length of the lens at the
   capture (S-LENS's zoom step, in tenths of a mm). The layout is the converter's (D, E143's and E122's side by side):
   the date at +8 (u16 year, then month, day, hour, minute, second bytes), the size at +16, the exposure time, f-number
   and bias rationals at +48, +56 and +72 on both, but the focal length E143's u32 +148, E122's u32 +136, the ISO E143's
   u32 +100, E122's u16 +90; the rule (fact `play.still`) reads the copies to the GUI record's +56 (focalLength, by the
   dump `0x50acd02d`) and +88 at the port's place of the converter, or the first call after the getStillInfo wrapper's
   one call (X, the 18: E143, E146, E147 148/100; the E118 family, E137, E142, E140, E145, E133, E130, E129 136/90;
   E144, E139, E125 144/98; E134 and E132 another form, null here, read since finding 81). An exploration with test
   values gave the units (X: the GUI drew 25 as `2.5mm`, ISO 200 at +90). The family's clock is not set in the lab: its
   getter answers its default with the status 10501, E122 2016-01-01 00:00:00, E118 and E120 2015-01-01 (X, at the
   start, S2 and INFO; which date the camera's recording writes with that status is ?). INFO on the TFT then shows (X,
   the composite): E122 `2016.01.01 00:00`, `125`, `25mm`, `1620x1080`, `100-0001`; E118 and E120 the same with
   `2015.01.01` (the size the lab's frame, 1620 x 1080; 25 mm S-EXPOSE's zoom step for the default scene); E118's EVF
   the same (X). E122's and E120's EVF PLAY stops at the key's UI_IN group 5 with more than 300,000 stand-in calls
   (memset, OlyTaSS), with these answers and without them (X), not read (finding 70 reads it). `test/test_playinfo.mjs`
   reads the GUI's record at the converter's return on E122, E118 and E120 against the card's JPEG (decoded by
   `refs/jpeg.mjs`), the clock and the lens (9 checks each), and on E143 that S-PLAYCOMP's answer is unchanged (5184 x
   3888, no date, no focal length; the picture's record since finding 80). The struct is cleared before each answer, so
   nothing of the answer before stays in it (hle-gaps/4.8.md 4.8.47).
58. **The playback histogram and S-PLAYCOMP's ISO** (2026-10-31). INFO's histogram drew a bar on the family (X, before
   finding 57): getHistogram sends request 7 (E122 `0x506aaaa0`, E143's always) and copies the response's flag byte
   at +4 and the bins from +8 (and three more pairs at +1032/+1036, +2060/+2064, +3088/+3092; E143
   `0x50acdeb0..0x50acdf8e`, E122 `0x506aab09..0x506aabe7`, D), which held getNumber's index and file number; with
   request 3 answered they held the still information. S-PLAYSEQ now answers request 7 with flags and bins 0, an
   empty histogram (the module counts the decoded picture's levels; the lab decodes none, I), and the cells stay empty
   (X). (Since 2026-12-24 the answer is the shown file's own bins: hle-gaps/4.2.md 4.2.15.) E143's INFO sends request 7
   too (X), its block 0 there but for canMoveCurrent's +8 with two pictures. S-PLAYCOMP wrote the ISO of an S-SCENE
   capture at E143's u32 +100 on every body with component wrappers, where ten of them (the E144 family but E134 and
   E132) read it at u16 +90 or +98 and E134's and E132's converters are of a form the rule does not read (finding 57;
   read since finding 81): it now writes it where the build's converter reads it, and none on E134 and E132 (logged;
   there too since finding 81). E143's, E146's and E147's are unchanged (+100).

59. **The E118 family's movie recorder set-up runs at a movie take** (2026-10-31, `src/fw/facts.mjs` movieRate,
   `src/lab/camapp.mjs` S-MOVRATE; corrects finding 51, which took the set-up for one the lab skips). E118's frame rate
   byte `0xa1c2fad8` has two writers: the set-up `0x50535c83` (its +6) and a setter `0x50535cbb` (X: a byte scan finds
   the address seven times, two stores and five loads); it lies past the image's end (`0x61481020`), a BSS byte, 0 at
   the start as in the lab. Both run on CPU 2, in MVR_MAIN (static task 8194, entry `0x505433eb`, D): its loop takes
   the bits of its flag (`0x60041384`) to the movie recorder's dispatcher `0x5053fcec` (which the other MVR tasks
   call too) with its queues (the words `0x600413ac`, `0x600413ae`, `0x600413b8`: `0x2001`, `0x2002`, `0x2007`, X), which
   gives them row 0 of the handler table `0x60652e60`, the record sequence's state machine `0x5054388e`: a message's
   command becomes an event (`0x505436a9`; queue `0x2001`'s commands 1..32 by the table `0x60653c84`) and the state's
   row of 31 events of 8 bytes at `0x6065305c` its handler (D). The set-up's one caller `0x50534fdf` (which clears the
   info first, `0x50535be0`) is called by the handlers of state 2 / event 2 (`0x50547042`) and of state 0 / event 8
   (`0x50547f09`, which calls the setter too, through `0x505246c5`), D. Event 2 is command 16 on queue `0x2001`, which
   TAKE_FUNC's command 30 sends (`0x502045c3`: it sets its movie bit `0x8000`, sends 2563, 2560 and 3072 to two other
   modules and 4 to the queue at `0x600413b4`, then 16, `0x502046c1`): a movie take's start. Event 8 is command 81 on
   queue `0x2007`, which PLAY_IMAGE (CPU 0's task 29) sends synchronously (`0x50b1b9a2`, from `0x50b1b9c0`): a movie's
   playback. TAKE_FUNC's other synchronous sends to the queue (through `0x50206369` and `0x50207728`) carry the
   commands 1 to 3 and 18 to 23 and 26 (D); what its four 16-byte posts there (`0x501b52f0`, from its commands 28, 31,
   34 and 35) carry is not read (?); the CPU-2 code only reads the queue word (X: the 22 places that load it). So on a camera the movie recorder is set up at a movie take or a movie's playback and never at
   the start: before the first one the rate is 0 there too, and the record time `0x50535bf4` divides by it, the
   MN103's DIVU by 0, which sets V and leaves the quotient undefined (`emu/FIDELITY-NOTES.md` 3.2), where the emulator
   faults. The lab runs neither sender as a task (the start sends TAKE_FUNC, queue 104, its commands 13 and 18 only,
   whose handlers send to the queues at `0x60041150` and `0x60041154`, X and D; S-MODACK answers them) and has no CPU 2.
   E122 and E120 have E118's state machine (the engine's `udfu01 248` row at E122 `0x505541a7`, E120 `0x5051c531`;
   their set-ups E122 `0x505466cf`, E120 `0x5050e919`, each called from the handlers of state 2 / event 2 and state 0
   / event 8, X), and their record times store a word times 1000 where E118's divides (finding 51), so their rate's 0
   divides nothing. What the division computes: at E118's shooting screen the words before the rate hold 134340 and
   104400 (X, 8.8 s), 2239 s and 1740 s at 60p, the screen's `00:37:19` and a 29-minute clip (I, by the values), and
   the quotient times 1000 goes to the record time's +20. Of the query's seven callers two read +20 (`0x502b7571` at
   `0x502b75a0`, `0x502b885f` at `0x502b891d` when its a2 is set); the others read +24, +28, +32 or +36 (D), and in the
   lab's start only `0x502b75d3` (+28) and `0x502b8999` (+32, +36) call it (X: three calls in 9 s). S-MOVRATE now
   stands in for the divide alone: while the rate is 0 the `divu` is not executed and its quotient is taken as 0 (fact
   `card.movie_rate` {div `0x50535c40`, rate `0xa1c2fad8`}), and the record time runs natively, filling its block and
   returning 0, where it returned its error for no struct (`0x9d05`) before (`0x502b7571` answers 0 either way). The
   camera's quotient is ?.
   E118's frames are unchanged (X: the TFT and the EVF at 5 s, the TFT at 9 s) and it passes modelcheck as before.
   What would retire the stand-in: the MN103's DIVU by 0 on hardware (as for E144's movie parameters, FIDELITY-NOTES
   3.2), not a set-up the lab skips.
   Follow-up (2026-12-14, `emu/FIDELITY-NOTES.md` 3.2): S-MOVRATE is retired for the lenient default's A-CPU-DIV0,
   which completes the `divu` with the dividend kept (d1 `0x197d0`, 104400, where S-MOVRATE gave 0; X) and counts it:
   modelcheck's path draws the same 13 frames either way (X: digests equal on the TFT), A-CPU-DIV0 85 times at
   `0x50535c40` alone; under strict E118 stops there at S1 (fault 6, X). Pinned by `bin/modelcheck.mjs` CPU_FAULTS
   (the hit at the fact's `divu` alone on the TFT and the EVF, the count probe passing) and `test/test_cpufaults.mjs`
   movieRateSession. **Open.** The quotient on the camera is still ?, as is whether either caller that reads +20 runs.
60. **E143's movie module set-up runs in TAKE_MOV's take job** (2026-10-31). E143's set-up `0x5045c3fd` copies its
   728-byte info into `0xa32ed128` (+720 the rate the movie time query's conversion `0x5044949b` reads), and the image
   loads that address only there and in one copy-out (`0x5045c4bb`; X, a byte scan). Its chain is on CPU 0 (D):
   TAKE_MOV (task 112, entry `0x506e4326`) runs the take jobs of its list (`0x62a484d4`, its flag's bit 1;
   `0x506e458b` -> `0x506e4618`), whose `0x506e46f0` calls the movie API `0x5042d4cb` -> `0x5042d4d4` -> `0x5045afb6`
   or `0x5045b010` -> `0x504361d4` / `0x5043b907` -> the set-up; the jobs are posted by `0x506e43fe`, a handler of
   TAKE_MOV's function table (built at `0x506da030`), from which request of the application is ?. So E143's rate, too,
   is 0 before a movie take on the camera, and the query's log `0x39000903` there (MOVIE_TIME_ERRLOG, also E146's and
   E147's) is the camera's state (I), not the lab's gap: the errlog's description says so now. The movie module's
   set-up is a movie take's on every body read; running it natively is a movie take's work (TAKE_FUNC, TAKE_MOV and,
   on the E118 family, CPU 2), not a start's.

61. **The E118 family asks for the count when its shooting screen is redrawn** (2026-10-31; X: an observer on the shots
   query with the return addresses on its stack, on the count item and on the screen's update, and the composite read
   back; read on E122, measured alike on E118 and E120). E122's getAvailableShootCount (`0x506b3aff`) has no direct
   caller: it is a slot of OlyHfwOpeShoot's vtable (the word at `0x509571d0`, D), reached through the HLS API (the
   return `0x50715b76`, X). Two GUI clients ask it (X): the card-full test (`0x50b7b26c`, E143's `0x51055c38` by the
   port's pairing) and the shooting screen's count item (`0x50ca1608`: it asks the API through its object and stores the
   count at +8 of its block, the form of the E142 lineage's item, finding 16, D). The item's update (`0x50c9ae11`) asks
   where its screen's update word +1952 is 0, or 1 with +1956 among the eight values of its table (D); it runs only from
   the screen object's update (`0x50c96925`, a vtable word at `0x50f52ee4`), which calls the updates of the 115 items of
   its table (`0x50c96dd4..0x50c96e19`, D). That update runs when the GUI task takes message 0xf000 (its state table's
   dispatch `0x50baaa32`, called at `0x50b98375`, X) after the GUI's camera-event handler (`0x50b97a00`, the event in
   d0) posts GUI event 0xf001 for an application event. Measured (X; the start's and the S1s' counts the same on the
   three): the start, one redraw on the events `0x03000058`, `0x03000057`, `0x03000055` and `0x09000022` (the item once,
   the card-full test five times: finding 42's six queries); the first S1, one redraw about 3 s after it, on
   `0x03000057`, the end of the shooting information's 3 s timer (I: E143's timer 3 posts that event,
   `docs/om1-shutter-spec.md` item 41), which no later S1 starts again (why is ?); a later S1, none: S1's own events
   (`0x01000002`, `0x01000003`, `0x03000032`, `0x03000033`) post no redraw, and no redraw ran in 6 s of idle after it;
   PLAY back to shooting, one at the screen's entry and one on `0x03000057` 3 s later; INFO, redraws on its key's events
   (`0x0100002a`, `0x0100002b`) and `0x09000022`, 26 queries in four presses. So the lab delivers the events the
   family's application asks on; where the E142 lineage's and the E143 family's GUIs ask at their refreshes (findings
   16, 18), the family's asks only when the screen is redrawn. INFO cycles the shooting screen's four views back to the
   first on both panels of the three: the frame after four presses is the one before the first, pixel for pixel, after
   one, two or three 12833 to 47207 pixels differ (X). PLAY and back also redraws with the count on the TFTs and E118's EVF,
   but on E120's and E122's EVF PLAY stops at the step's bound in a task that polls a word every 40 ms (E122
   `0x502f936b..0x502f938f`, the word `0xa1c5a80c`, D; read in finding 70: the VSC's line compare).
   `bin/modelcheck.mjs` now takes PROBE_REDRAW: for these three, INFO pressed until the screen is back (four presses,
   X), then four presses before each of the probe's windows (26 queries each time, X). The count follows the query to 777 and back on the three on both panels:
   the TFT's box at 643,443-710,469 (E118, E120) and 645,444-710,469 (E122), the EVF's at 902,710-1010,753 and
   905,712-1010,753 (X, `bin/modelcheck.mjs`); the three are out of PROBE_XFAIL, which is empty, and the other 14
   bodies' probes run as before.
62. **The family's screen after a shot** (2026-10-31; X: the composite after S2 on E118, E120 and E122's TFTs). At S2
   E122's item asks once, at the shot's start (with the events `0x01000004` and `0x0300000c`), and the card-full test
   four times after `0x03000001`. The screen then shows no OSD for at least 9 s and after an S1, until INFO, which
   brings back the shooting screen with the count before the shot (2116 on E118; whether the card's count after one of
   the lab's pictures is the same is not read, ?). On the camera the shooting screen comes back after the rec view; what
   ends it there, and whether the lab withholds that event, is ? (read in finding 69: the through image's start). Not
   exercised: a setting change (E122's MENU, and OK a second time in the super control panel `0x0407`, stop in an
   event storm, X; the panel's open asked the count twice) and the card's insertion.

63. **The us clock counted CPU reads until the play bring-up, on every body** (2026-10-31, `docs/om1-intc-timer-spec.md`
   section 3.1). Each board's us clock is one free-running counter of the one timer model (`src/dev/timer.mjs`):
   E143's family channel 33 (`0x98900284`, read by `0x50002bfa`), the E144 family's channel 27 (`+0x14c`, E144 reads
   it at `0x50002397`), the E118 family's channel 9 (`0x98900074`, read at `0x50001ec8` / `0x50001ecf` / `0x50001ef1`
   on E118 / E122 / E120; `src/fw/board.mjs` `us_channel`, D). H-USCOUNT, one count per CPU read and lab time
   ignored, is M2's stand-in for the hardware's counter at 1 MHz (A-TMR-2), from before the lab had a clock: it kept
   every timed poll moving, deterministically. M10 added A-USLAB (the lab us plus every CPU read) as the player's
   opt-in only and wrote it on after the touch bring-up inside the play bring-up, so that the other labs' outputs and
   the play session's bring-up, which M10's play checks compared with the nav lab's, stayed the same; no failure
   with it from the start is recorded, it was not tried (commit history: M2 `ab32095`, M10 `ebf28ea`). So on all 18
   bodies every wait on the clock before the play bring-up lasted as many CPU reads as its microseconds. A census
   of the clock's CPU reads with their callers up to the end of each start (X: an observer of the counter's reads,
   the caller from the stack; 18 bodies, TFT and EVF sessions) found three kinds of wait there:
   - *A wait with sleeps between its reads*, which the reads stretched: the E144 family's open-time wait, 2 ms
     sleeps (`0x50030a0b(2)`) until the word `0x620c662c` is 1 or the d1 ms have passed on the us clock (E144
     `0x5018a924..0x5018a987`, D), called with 150 ms by the open (`0x50181ef8`), whose timeout logs `0x37005206`
     through `0x50041d51` (`0x50181f05..0x50181f18`, D); E120's touch INT wait's form (finding 54), the touch
     controller's INT by that form and the 150 ms (I; its pin, 120, and its callback on E144 are read in finding 74).
     One read per sleep: 150,001 reads and 300 s of lab time on the TFT of E144, E139, E134, E137, E142, E140, E125,
     E133 and E130 (callers E144 `0x5018a969`, E139 `0x5018b521`, E142 `0x5016c71a`, E140 `0x5016c5e9`, E134
     `0x5021827a`, E137 `0x501771cb`, E125 `0x5022d50b`, E133 `0x501f8abc`, E130 `0x50207ce6`), and on the EVF a second
     wait of 40 ms after the first (E144: 190,002 reads, 380 s; E125 250,002 reads, 500 s). The E118 family's touch INT
     wait was this kind before S-TPINTWAIT (finding 54). The E144 family's starts thus reached the play bring-up at
     300.1 to 300.4 s of lab time on the TFT and 380.3 to 500.3 s on the EVF; modelcheck passed them so.
   - *A busy wait inside one lab instant*, which takes as many reads either way: 25 us at the start's timer steps on
     every body (26 reads; E143 `0x50003a7e`, E144 `0x50003198`, E118 `0x50002e4d`), 210 us on the TG-5s' TFT
     (E129 `0x50051cb2` / `0x50051cba`), and E118's EVF serial loop at 32 ms (`0x5006f318` / `0x5006f320`, 147
     reads).
   - *Loops that end on a condition and read the clock for a timeout or a log*, whose lab time the clock does not
     set: E120's and E122's EVF loop (`0x5006cadb`, `0x5006b280`: 111 rounds over 140 ms), E147's EVF loops at 28.7
     to 35.4 ms (`0x501d35c8`, `0x501d35e9`, `0x501d36a4`), E143's display power sequence's timestamps (one read
     per step, logged with the step: `0x501d8844` .. `0x501c6170`).
64. **The us clock on lab time from the reset** (2026-10-31, `src/dev/timer.mjs` usCount, `src/lab/play.mjs`). Every
   lab's us clock now counts the lab microseconds since its load from the reset (A-USLAB, the timer window's USMODE 1
   by default), and a CPU read gets at least one count more than the read before: a busy wait still ends in zero lab
   time (CPU execution takes no lab time), and the counts it ran ahead are not counted again once lab time passes
   them, where M10's A-USLAB added every read since the reset to the lab us. The player's `--us-clock reads` writes
   USMODE 0 (H-USCOUNT) at the lab's creation, before the bring-up; the switch inside the play bring-up is gone. The
   census again (X), the play bring-up's lab time before -> after: E144 TFT 300.44 -> 0.53 s, EVF 380.64 -> 0.75 s;
   E139 300.26 -> 0.34, 380.32 -> 0.43; E142 and E140 300.28 -> 0.43, 380.48 -> 0.67; E134 300.20 -> 0.35, 380.28 ->
   0.47; E137 300.26 -> 0.34, 380.44 -> 0.55; E125 300.20 -> 0.35, 500.29 -> 0.53; E133 TFT 300.11 -> 0.26 (its EVF
   session stops before, on more than 300,000 stand-in calls, as on master); E130 300.11 -> 0.26, 380.31 -> 0.50. The
   open-time wait now takes its 150 ms (76 reads) on the TFT and 190 ms with the EVF's second wait (97 reads over
   222 ms; E125 127 reads over 346 ms), still running to its timeout: the lab raises no INT. The other 18 x 2
   sessions' bring-up times are unchanged (E143 TFT 202.2 ms, EVF 446.7 ms; E146, E147, E145, E129, E132, E118,
   E120 and E122 alike), and so are the busy waits' read counts. S-TPINTWAIT's reason stays, its cost changes: without
   it E120's TFT open takes 0.34 s instead of 0.19 s and its EVF open 0.29 s longer (X), no longer 300 s and 500 s.
   E143's golden sessions keep their screens, devices and outputs, and their stops and hooks keep their names and lab
   times (X: shoot-tft's trace against master's, 59,724 events of the same kinds at the same lab times); the
   register and memory digests differ from 206.19 ms of lab time on, the first reads after the play bring-up, where
   A-USLAB had added the 69 reads made since the reset and every later one. playperf's digest is unchanged; check_irq
   I9 checks the new rule (mutant 30 still caught) and check_perf's P6 and P10b register digests change with the
   same instruction counts. Next (done, finding 74): the E144 family's wait could be read by its form for S-TPINTWAIT,
   as finding 54's rule reads E120's and E122's.
65. **The OM-5 II (E148) and modelcheck's path** (2026-11-01). The updater's reply for E148 is not the PEN the probe
   expected: `model_name` "OM-5 Mark II", `file_name` `OLY_E_148_1100_0000_0000.BIN`, `up_date` 2026/10/28, 90,832,896
   bytes (D: `fw/E148_reply.xml`). Its main block is 23.7 MiB with two olycompress sections at 0x60021020 (7.5%), its
   resource block 12,582,848 bytes, and its MMIO is the E144 family's (ISC 0x8fe00000, VSC 0x9c000000, the engine at
   0x9c100000; X, `bin/fw-survey.mjs`). The cross-build maps agree: 9,503,564 instructions pair with E144's build and
   2,471,331 with E143's (X, `bin/port.mjs`), so its hardware layer and most of its application are E144's, and its port
   is chained through E144 (`port_via`; `carry` `cflush_returns` and `block_save`; finding 43), which takes 98 of E144's
   117 overrides over (47 of them nulls) with 19 failing, 6 nulls gated by a fact and 2 addresses filled from E144's map
   (X: `emu/out/port/E148/port.json`). Its GUI is not E144's: the image holds `Menu_ListMenu_Tab_Menu_` and
   `Menu_Viewer` (D, a string read), and its ListMenu open reads the settings object's getter at vtable slot 8, not 12,
   for the tab and the page memories 1909 and 1910 (0x50e56abb, 0x50e56adb, D), E147's ids. `src/fw/facts.mjs`
   menuMemory now tries the slot at 12 and at 8, the tab and the page at the same one; E143, E146 and E147 find their
   pairs as before and no other body finds one (X). The port translates 900 addresses, leaves 49 unmapped and 7
   collisions (X). `bin/modelcheck.mjs E148` passes on the TFT and the EVF (start 0x0108, S1, S2, PLAY, INFO, PLAY; the
   count at 186,3,228,29 on the TFT and 282,5,350,48 on the EVF) and its card is native: an 8 GiB SDHC card, FAT32
   "OM SYSTEM" at sector 8192 in 32 KiB clusters, formatted, 826 shots counted and one file read back (X). The menu does
   not come up (in nav it does since finding 160): nav's bring-up reads an address the map cannot place (0x62b3e364, a
   text module's data, `src/lab/text.mjs` check_init) and 18 of the lab's menu addresses are unmapped, the bar the E144
   family's own menu trials stop at (X: `bin/nav.mjs --model E144` stops at its GUI buffer tables), so E148 is at the
   family's: the shooting path and playback, not the menu. Pinned in `BLOBS.sha256` with its five unpacked blocks.
   (Since 2026-11-02 its menu runs in a play session, findings 66 to 68.)
66. **The E144 family's menus in a play session, and the OSD planes' stacking** (2026-11-02; X: a play session per
   body on the TFT, MENU, RIGHT, DOWN, OK, MENU, MENU from the shooting screen, with frames). Before (the lab of
   2026-11-01): E139's and E134's MENU opened the camera's Shooting Menu 1 with its rows, its sub-screens and MENU back
   and out; E144's opened it with the rows hidden (the title, the footer and the current tab's icon only, the rest
   black), though RIGHT, DOWN and OK worked behind it (OK opened Picture Mode, drawn whole); E148's (the ListMenu,
   `0x0b02`) opened with its rows dim and the highlighted row empty; E137, E142, E140, E125, E130, E133 and the E118
   family stopped at MENU's press (finding 67); E145, E129 and E132 were not tried past their date prompts. E144's
   GUI drew the rows: its draw log at MENU is E139's, call for call (X). The difference is where the planes go. The
   kind-2 commit takes each OSD plane's address from a word of the display record: E139's OSD1 from word 2
   (`0x501889f9`), E144's from word 0 (`0x50187e33`), so E144's OSD1 shows GUI layer 2 and its OSD3 layer 0 (D; X: the
   registers at the shooting screen), and the lab drew OSD3 on top, where E144's menu background (layer 0, an opaque
   fill over rows 50..431) covered the rows (layer 1; corrected by finding 96: the fill is layer 1's, in OSD2, the rows'
   text layer 2's, in OSD1, and layer 0 is transparent). The OSD-plane open writes the word at `+0x1a4` (OSD1 in E144's
   name table) 2 on E144 (`0x50022fbf`) and 3 on E139 (`0x500230f2`), a setter (`0x501872ac`) replacing its low nibble
   from the device's record (D); on the 16 bodies of kinds 2 and 3 it is 3 with layer 0 in OSD1 but on E144 and E148,
   which write 2 and put layer 0 in OSD3 (X). The compositor now stacks the OSD planes by it: 3, OSD1 at the bottom;
   2, OSD3 at the bottom (I: on both GUI layer 0 is then at the bottom, which the menus need; the chip's definition
   of the word is not read; corrected by finding 96: the word is the GUI's order code, 0 to 5 on both kinds, and GUI
   layer 1, in OSD2, is at the bottom for 3 and for 2); another value was refused, and kind 3 took 3 only (since finding
   96 both take the codes 0 to 5; `emu/src/dev/vsccompose2.mjs`, `docs/om1-vsc-spec.md` section 12). E144's and E148's
   menus show their rows, and their shooting screens and modelcheck's path are unchanged (X).
67. **The menu open's event sets are coalesced, not a storm** (2026-11-02). On E137, E142, E140, E125, E130, E133,
   E122, E118 and E120 MENU stopped with "event storm: more than 810 GESetEvent calls" at the press (GUI state
   `0x1101`). Without the guard the press settles and the menu opens (X, E142: 1128 sets, 145 messages taken): the
   open calls one function about 980 times (E142 `0x50ce1a2e`, from `0x50ce3f4c`), each setting `0x1002` (the set
   returns to `0x50ce1c4f`, E143's `0x510a25a9`), which the GUI takes 3 times; E144's open makes 120 such sets. GESetEvent does not queue an event
   that is already pending (E143 `0x510ba2c2`: `0x1002` and `0x1100` by their pending bytes, the others by a scan of
   the pending list, D). The lab's guard (`emu/src/lab/nav.mjs` NavLab) now counts only the sets that queue, an event
   being pending from its set to its take (I: the dispatch takes it off the list); the step records still count every
   set. check_nav's storm (N3's MENU deferred into itself, taken before each set) still stops the session (X).
68. **E137's and E125's buffer sync, and MENU in modelcheck** (2026-11-02). On E137 the menu then drew over the
   shooting screen's last frame (X: its bottom bar under the menu's rows, no footer): its GUI syncs a layer's two
   buffers with copies of 800 x 1200 from record 2k to record 2k + 2 (its banks hold four 896 x 600 records; its
   screen descriptor says 800 x 1200, finding 7's `guiCanvas`), and the OSD engine's guard of one record refused each
   (GUARD, six at MENU on E137 and on E125, X). A GUI session's guards now run from each record to the end of its bank
   (`emu/src/lab/osd.mjs` GUI_GUARDS): a draw may cross into the next record of its kind, not out of its bank. With
   findings 66 to 68 the menu runs on every ported body of the E144 and E118 families on the TFT (X, frames): MENU
   opens Shooting Menu 1 (`0x1102` on the Menu_Viewer builds; `0x0b02` on E148's ListMenu, there at Setup's
   Card/Folder/File), RIGHT enters the page, DOWN moves the tab or the cursor, OK opens a setting (E144 Picture Mode's
   list, E145 Focus BKT's choices, E148 Lens Info Settings), MENU goes back and then out to `0x0108`; E145 and E129
   after their date prompt's MENU, E132 after its clock set. On the EVF it runs the same on the kind-2 and kind-3
   bodies but E122 and E120, whose press at MENU runs to the hook-stop limit with the lab clock at about 3000 s,
   sleeping in OlyTaSS (X; why is ?, their TFTs and E118's EVF open the menu); on E146 and E147 the menu's EVF
   composite has the dimmed plane at PLANC `0xb2`, which E143's compositor refuses, as in their EVF playback. (With
   the kind-3 VSC's line compare, finding 70, E122's and E120's EVF run MENU, DOWN and MENU too; modelcheck no longer
   expects them to fail, X. E146's and E147's EVF menu is drawn since their default is control camapp 3, on
   A-EVFLEVEL-1, `docs/hle-gaps/4.1.md` 4.1.43.) `bin/modelcheck.mjs` now takes MENU, DOWN and MENU after the path (on
   the EVF after S2), judged by what each changes: MENU leaves the shooting screen's state with the frame changed, DOWN
   keeps the menu's state with the frame changed, MENU brings the shooting state back (the menus' states are unnamed on
   most builds: the E144 family's SS_MENU parent lies past the 12 parents the lab names, finding 17); the four EVF
   failures above are expected strictly (MENU_EVF_XFAIL; empty now: E122 and E120 since finding 70, E146 and E147 since
   their default is control camapp 3, on the assumption A-EVFLEVEL-1, `docs/hle-gaps/4.1.md` 4.1.43). Open (closed by
   findings 160, 162 and 163: nav runs on all 19 bodies): `bin/nav.mjs --model E144` still stops at its own GUI
   bring-up's checks, which are E143's shape (`emu/src/lab/text.mjs` check_init: the GUI buffer tables hold E143's
   record pairs where E144's banks hold four records a kind, the icon table and its word 1 point elsewhere than the
   resource blob's words, and four tasks start, `0x500216a0`, `0x50d36d1c`, `0x50e15cb6` and `0x508396e7`, where the
   check names three); a play session, where the application creates the GUI (H-GUIBYAPP), does not run
   them. E144's port leaves 25 of the lab's menu-module addresses unmapped: 10 of E143's ListMenu decode tables
   (`emu/src/lab/menudata.mjs`, read where `menu.list_menu`) and 15 in `emu/src/lab/menu.mjs`, the store init's SCPU
   request, waits and replies (used where `scpu.backup`), the NAND post and a dropped send's site; the sessions above
   run with them unmapped (X).
69. **The screen after a shot comes back with the through image's start** (2026-11-02, `src/lab/camapp.mjs` S-RELSEQ;
   answers finding 62; X: the application's and the GUI's own traces, read on E122, and the composite after S2 on the
   bodies' TFTs). The application's trace function (E122 `0x50b971e5`, `mov <name>,a1; call` as finding 53's) shows S2
   run to its end: END_SHOOTING_PICTURE takes it back to its shooting ready state ("startMoveToShootingReady",
   "moveStateToShootingReady"), and its request for the shooting information (`0x09000022`) reaches the GUI before
   START_RECVIEW, which S-RELSEQ posts in the same batch. The GUI's own trace (its printf-form function `0x50cef73c`,
   the format at the caller's (4,sp)) then logs `guiEventFilter::DRAW_RECVIEW_SYNC` for EVT_REC_DISP_RECVIEW (`0xf005`):
   its rec view flag `0x6161bf88` is set (the setter `0x50cf4739`), the rec view's viewer chosen and the three layers
   cleared (X: the buffers' histograms). END_RECVIEW reaches the GUI as the application's relay `0x03000014`, and the
   GUI logs nothing (the relays are the CBK names' indices in the image's order from `0x50da52d2`: `0x0300000c`
   START_SHOOTING_PICTURE, `0x03000010` START_RECVIEW, `0x03000014` END_RECVIEW, `0x03000057` TIMER_RECINFO_3S, X:
   each relay with its callback). Neither the rec view component's state word at 4 (finding 53: the View entry's
   state) from START_RECVIEW to END_RECVIEW nor CBS_RECVIEW_TIMEOUT (295) or CBS_REQUEST_DISPLAY_RECVIEW (294) posted
   before END_RECVIEW changed that (X, tried): the application's END_RECVIEW handler sends the GUI no request either
   way. CBS_START_THROUGH_IMAGE_PROCESS (258, relayed as `0x0300000b`) does: the GUI's filter takes
   EVT_REQ_REC_DISP_INFO (`0xf001`), ends the rec view flag ("[GUI End]", the clear `0x50cf475f`), creates the shooting
   information and draws it (X). The HLS shooting reactive posts 258 for the notification 1366 (E143: its handler
   `0x50af4a63` in the table `0x60dfec00`, key 943; the notification's builder `0x50af2daf`, which CapThr_ThroughImage
   calls at `0x50bd2488` and CmpSqp_SequencePartsBase at `0x50c87ef1` and `0x50cacf6b`, the files their allocations
   name, D; a fourth call is at `0x50bd4fc5`, D): the through image's restart (I, by the names; when the camera's comes
   after the rec view is ?). The lab never posted it. S-RELSEQ now posts it with END_RECVIEW (fact `cbs` gains the name:
   258 on all 19 builds, X, the rule). The TFT 0.7 s after the rec view, before -> after (values in the frame, X): E118
   1 -> 18, E120 1 -> 19, E122 1 -> 16, E142 1 -> 20, E140 1 -> 20, E130 1 -> 21, E133 1 -> 20, E145 1 -> 17, E129 1 ->
   16, E132 1 -> 15; E143, E144, E139, E134, E137, E125 and E148, whose GUIs come back at END_RECVIEW already, keep
   their frames pixel for pixel (E143's application asks the count twice more). The family's EVFs show the shooting
   screen again too (10, 11 and 8 values on E118, E120 and E122, X). The count item asks the query at that redraw
   (twice, X), and the firmware's count after the picture is the one before it (E118 and E120 2116, E122 1470, X: the
   query called after S2): how it rounds the card's free space is not read. `bin/modelcheck.mjs` now requires a frame
   of more than one value after S2 on every body and panel.
70. **E120's and E122's EVF playback waits for the VSC's line compare** (2026-11-02, `src/dev/vsc.mjs`,
   `src/fw/board.mjs` vsc.line_irq, `docs/om1-vsc-spec.md` section 12; reads finding 61's 40 ms poll and finding 57's
   stand-in calls). PLAY on E122's EVF ran 3000 s of lab time in the display task (static row 0x51, `0x502f90f5`)
   until UI_IN group 5's bound, with 225,070 memset and 74,998 OlyTaSS calls (X): on its flag's bit 4 the task asks the
   EVF panel for a change (`0x502f9313..0x502f9369`) and polls, 40 ms at a time, the word `0xa1c5a80c`, re-arming the
   driver's line compare for its device each round (`0x503078b9(6)`; `0x502f936b..0x502f939a`, D). Only the EVF
   panel's command scheduler `0x502f946a` sets the word (its stores `0x502f9690`, `0x502f9822`, `0x502f99fe`, after
   GPIO pin 139 and the serial send, D), and both VSC ISRs call it on INTST1 bits 4 and 5 (`0x50305c23`,
   `0x50307238`); the arm `0x50307960` writes the line into `+0x260` and enables the mask word `0xa1c5ca4c`, which
   holds 16 or 0 only (X, a byte scan). The kind-3 model raised bit 0 at the frame alone: the ISR ran every frame
   (59,999 times in the stall) and the scheduler never (X). The board now gives the line compare (`line_irq` {+0x260,
   bit 4}, irq_mask 0x11), and the model raises the bit as the scan reaches the line, once a frame, while INTEN1 holds
   it (I: that the compare counts MONI3's lines). E122's EVF then runs PLAY `0x0608`, INFO `0x060b` and PLAY back to
   `0x0108` (X: the scheduler 40 ms after each arm), and so does E120's, whose ISR test (`0x502d337a`) and arm store
   (`0x502d4e72`) are E122's form; E118 holds stores to `+0x260` in its opens and no test of that form (X, a byte
   scan), and its EVF played back before. The scheduler now also runs at S1 and S2 (armed there before, never raised);
   the family's modelcheck results are unchanged, and `bin/modelcheck.mjs` runs the three's EVF through the whole
   path (EVF_PLAY). `test/test_vsc3.mjs` checks the compare on E122's and E118's boards.
71. **REC's whole-file recorder on five bodies** (2026-11-02, `src/fw/facts.mjs` recorder, `docs/hle-gaps/4.8.md` 4.8.9).
   E143's `0x519f9dd7` records a file from a buffer through REC_FILE's own steps: three blocks of 64, 100 and 116
   bytes, then the lock, the camera's clock read (`0x5012b7cd`), the DCF open (FILECLBK code `0x32`), the cluster
   reservation (`0xf1`), the chain write (`0x54`), the directory entry (`0x66`), the registration (`0x33`), the cancel
   on an error (`0x36`) and the unlock (D). The rule finds it by the three allocations and reads the calls after them:
   one on E143, E146, E147, E144 and E148, none on the other 14 images (X, a byte scan of this form alone: eleven of
   them hold the recorder with a block of 96 bytes where this has 100, the E118 family has neither; finding 122); its
   clock reads are E146 `0x5012bafe`, E147 `0x50135923`, E144 `0x500f024e`, E148 `0x500f0271`, and the open's, the
   entry's and the registration's builders each send their code once (E144's and E148's after an `exth d0`, E144
   `0x50400745`; X). E143's rec_file functions call the same builders (`0x5053f591`, `0x505408b5`, `0x50540950`,
   `0x5053f875`); the other 14 bodies' recording modules are not read here (finding 122), and S-RECFILE writes through
   fileif there.

72. **The DCF database's counts** (2026-11-02, `src/fw/facts.mjs` dcfCounts). The media API's image count
   (`0x503feea4`) reads a table of 52 bytes a slot through `0x502d1799` (+4 + 4 x type for types 1..8, +40 type 255,
   +44 type 9, +48 type 33), to which the registration's count update adds (`0x50874b48`); the getter is the same
   instructions on each of the 18 images, once (X, a byte scan): E143 `0xa33aa5b4`, E146 `0xa33dd268`, E147
   `0xa33c4f1c`, E144 `0xa26fcbe8`, E148 `0xa274bd98`, E122 `0xa1c874f0`. The lab reads the count there where the
   database holds the pictures, so a status read calls no firmware.

73. **The DCF names by the clock, and fileif beside a pending fnode** (2026-11-02, X on E143). The DCF open names the
   file `P`, the time stamp's month in hex, its day and the number (`0x5087a253`): `PB020001.JPG` for a stamp of
   2026-11-02. E143's clock read answers 2022-01-01 00:00:00 with status 10501 in the lab (its sub-CPU's clock not
   set), so S2's files keep the names `P1010001.JPG` and on. A fopen through fileif of the name an open fnode holds
   wrote a directory entry with a scrambled short name, and fileif's entries carry the file layer's date (2022-01-01)
   rather than the stamp: REC's directory entry (`0x66`) is what gives the file its name and date.
74. **The E144 family's touch INT wait, read by its form** (2026-11-02, `src/fw/facts.mjs` touchIntWait, `src/lab/menu.mjs`
   S-TPINTWAIT; the next stop of finding 64). The rule had found the wait from the "TP INT TIME OUT" trace, which only
   E120 and E122 load after it; it now finds the wait by its own form, one of two openings that clear the word W when
   called with d0 1, followed by the poll `mov (W),d1; cmp 1,d1; beq` (D): E120's `mov d1,d2; clr d1; mov d1,(4,sp);
   cmp 1,d0; bne; mov d1,(W)` (E120, E122, E125 `0x5022d4d4`, E130 `0x50207caf`, E133 `0x501f8a85`, and E129 and E132,
   whose drivers have no panel to open), and E144's `mov d1,a3; mov d0,d2; clr d0; mov d0,(4,sp); mov <pin>,d0; call
   <enable>; cmp 1,d2; bne; clr d0; mov d0,(W)`, which enables the pin's interrupt first (E144 `0x5018a924`, W
   `0x620c662c`, pin 120; E148, E137, E142, E140 pin 120, E139 and E134 pin 88). On E144 the pin's callback
   (`0x5018b191`, attached to pin 120 by the driver's init `0x5018a7e7` at `0x5018a814`) stores 1 in W while the word
   after it (`0x620c6630`) is 0 and otherwise disables the pin and sets bit 1 of the touch task's flag (D), as E120's
   does for pin 30. One wait on each of those 16 bodies, none on the E143 family, E145 and E118 (inline, finding 54)
   (X, a byte scan of each expanded image). The device open calls it with 150 ms (E144 `0x50181efb`, E125 `0x5022a568`,
   E130 `0x5020176c`, E133 `0x501f24be`, E134 `0x5021139c`; the timeout logs the numbered error `0x37005206` on E144
   through `0x50041d51`), the touch task's power-up commands with 40 or 100 ms (E144 `0x5018a0ca`, `0x5018a0fa`,
   `0x5018a158`, D). S-TPINTWAIT now answers it on the ten E144-family bodies with a touch panel: the play bring-up's
   lab time (X, a session per body and device), TFT before -> after: E144 and E148 525.10 -> 375.10 ms, E139 and E137
   340.10 -> 190.10, E134 and E125 346.41 -> 196.41, E142 and E140 425.00 -> 275.00, E130 and E133 264.00 -> 114.00;
   EVF, two answers (the open's 150 ms and its EVF wait of 40 ms): E144 and E148 748.24 -> 558.24, E139 429.78 ->
   239.78, E134 469.46 -> 279.46, E137 546.55 -> 356.55, E142 and E140 666.09 -> 476.09, E125 531.07 -> 280.93 (its
   EVF wait is 100 ms), E130 501.09 -> 311.09 (E133's EVF session stops before, on more than 300,000 stand-in calls,
   as on master). E120 and E122 are unchanged (TFT 194.00 and 175.41, EVF 392.97 and 332.92 ms).
75. **Touch on the E144 family** (2026-11-02, `src/lab/play.mjs` H-TPINIT, S-TPREG, S-TOUCHMAP, `src/lab/touchpanel.mjs`,
   `test/test_touch.mjs`; X: a play session per body on the TFT, taps through the player's router as webgate's B6
   sends them). Before, on the ten bodies whose touch the lab runs (E144, E148, E139, E134, E137, E142, E140, E125,
   E130, E133), a tap reached nothing: the touch task took the flag's bit 1 and ran its INT handler (E144
   `0x5018af22`), which returned at once, the driver's armed word `0x620c6630` being 0 (`0x5018af23..0x5018af2f`,
   D; no I2C read, no HFW callback, X). Three stops, in the order they were met:
   - *The touch init after the display open.* The open's command list powers the panel up, waits for its INT (finding
     74) and then arms the driver for the INT's data (`0x5018a9a4`: W 0, `0x620c6630` 1, called at `0x50181f1f`, D);
     the lab ran the boot's touch init (H-TPINIT, E144 `0x50189dc3`, called by the boot at `0x500251a8`, before the
     display opens) in the play bring-up, after the start's open, and the init's driver set-up `0x5018a7e7` clears
     both words (`0x5018a81b..0x5018a826`, D; X: armed at 525.1 ms, cleared at 525.1 ms by H-TPINIT). The lab now
     calls the touch init before the start's open on a build whose driver waits for the INT (fact touch_int), as the
     boot does. On E143, whose open runs no touch code, the same move changed 28 golden sessions' stops and replay
     outcomes (X), so E143 keeps the lab's order.
   - *The controller.* The E144 family's driver reads the controller at slave `0x48` with 16-bit register addresses
     (d1 the high byte, a1 the low; E144's read `0x5018adf3` sends them as the transfer's address bytes,
     `0x5018ae80..0x5018ae8f`; the same opening on E142 `0x5016cbe8`, E125 `0x50185997`, E120 `0x502d9bd2`, D), where
     S-TPREG served E143's controller only (slave `0x70`, register 2) and read 0 for the rest. Every body but the E143
     family reads slave `0x48`, the E143 family `0x70` (X, the immediates at each read call of each image). After the
     INT the driver reads 10 bytes at `0x0000` (`0x5018b4d7`): byte 0's low nibble the number of touches, byte 1's low
     nibble the event, byte 2 the points' touch ids, point 0's x and y in 12 bits from bytes 3..5, point 1's from 7..9
     (`0x5018b503..0x5018b557`); with event 0 one byte at `0x1c0a`, whose bit 1 must be set (`0x5018b56f..0x5018b57f`).
     Its control area is off (`0x620c6480` 0: nothing sets it in the lab's sessions, the application's
     Set_Touch_Panel_Ctrl_Area, API `0xd001f`, not being called, X), so the driver passes the controller's event on:
     0, 1 and 8 end a touch, 2 and 3 carry the point (`0x5018bca1..0x5018bcd5`); with the area on it derives the same
     codes from the ids itself, 2 at a new id, 3 while it stays, at its end 1 within 150 ms of the press, 8 for a
     second tap within 800 ms, else 0 (`0x5018b8d4..0x5018ba6b`, D). S-TPREG now answers each read from the controller
     at its slave: `0x48` a down as event 2 with id 1 at point 0, a move 3, an up event 1 within 150 ms of lab time of
     its down and else event 0 with `0x1c0a` bit 1 set (I: the driver's own codes; which codes the controller sends,
     and what bit 1 means, are ?), x and y the TFT panel's pixels (the driver bounds an area by 720 x 480,
     `0x5018a2b1`, and flips only for the swivelled monitor, `0x5018c2d9`, D). The register address's form is read by
     a rule (touch_args read_addr: `['d1']` on the E143 family, `['d1', 'a1']` on the 15 others with a touch read).
   - *The GUI's touch message's index.* S-TOUCHMAP posted sendEvent index 109, E143's touch message `0x9100`; the
     event maps of E137, E142, E140, E125, E130 and E133 lack E143's 107 and 108 (messages `0xf839`, `0xf83a`), so
     `0x9100` is their 107 and 109 is `0x9201` (X, each image's map): their HFW saw PRESS and CLICK and their screen did
     not change (X). The session posts at the build's index of `0x9100`. The same shift moves E143's MENU_EVENT `0x87`
     to `0x9628` (E143 `0x9624`) and CONNECT_EVENT `0x83` to `0x9622` (E143 `0x9601`) on those six (X), which the
     menu and display-switch paths use.
   After (X): a tap (down, up) on the shooting screen's touch mode icon gives HFW PRESS and CLICK at the pixel on all
   ten bodies and cycles the icon (touch shutter, off, touch AF) as on E143 (frames); a press of 150 ms or more ends
   in LIFTOFF. A tap in the super control panel selects the cell tapped (E144: Face Priority at 360,240 after OK). A
   tap on the live view in touch AF mode reaches HFW (PRESS, CLICK) and changes nothing on screen, on E144 as on
   E143 with S-LENS (S-CAFWD dropped the GUI's forward to the camera until 2026-12-23, finding 176). Since 2026-12-24 a
   tap in touch shutter mode takes a picture (`docs/hle-gaps/4.3.md` 4.3.84) and one in touch AF mode reaches the
   application as TOUCH_START_ZOOM_FRAME_AF; the screen after it was not looked at again. `test/test_touch.mjs` taps the
   icon on E143 and the ten (bin/test.mjs).
76. **The E118 family's touch** (2026-11-02, X). Their touch stays off (`src/fw/models.mjs` touch false): H-TPSTART
   needs the panel's open, which `src/fw/facts.mjs` touchOpen does not read on their builds and the maps do not place
   (corrected 2026-11-10: the HFW callbacks were placed, finding 84; touch runs since findings 84 to 89). Their drivers
   read the same controller at slave `0x48` with the same register addresses as
   the E144 family's (X: the read calls' immediates; E120's read `0x502d9bd2` opens as E144's, D), so S-TPREG's model
   would serve them once the open is placed. E120's and E122's INT waits are unchanged (finding 54).
77. **The browser player in Firefox** (2026-11-02, `bin/browsergate.mjs`). In the OrbStack VM (Arch Linux ARM,
   aarch64), Firefox 159.0 headless through geckodriver 0.37.1, on the published site (`bin/site.mjs`, 127 files,
   2.66 MiB) served under `/om-emu/`: the landing page's link, the E143 `.BIN` through the file input (unpacked in
   0.37-0.49 s, written to OPFS in 0.09-0.13 s), the shooting screen (0x0108) at 2.84 lab s, the canvas read back
   equal to the RGBA the Worker sent (frame 1, sha16 `42a5747dde3ac6d8`, the digest WebKit's canvas and node's
   conversion in `bin/webgate.mjs` give too), M, Down, M, the
   press on the monitor at (35, 465) and Enter each to its GUI state (0x0b02, row 0 -> 1, 0x0108, the touch answered,
   0x0403), S1 and S2 to one picture that the Card panel reads (FAT32 "OM SYSTEM" on the 8 GiB SDHC card, a 96 x 64
   thumbnail, the 1620 x 1080 view), LV to the EVF and back with both canvases equal to the Worker's (1600 x 1200 and
   900 x 600), a second page started from the OPFS cache (read in 0.17-0.24 s) and E144 by `?model=E144` to its
   shooting screen at 3.0-3.2 lab s, every request a GET under the prefix answered 200 (X, five runs). The page needed
   no change: module Workers, `File.slice`, the transferred RGBA buffers, `ImageData` on a 2D canvas,
   `performance.timeOrigin`, top-level `await` and OPFS's sync access handles in the Worker all behave as in Chrome.
   Neither browser has `SharedArrayBuffer` on the site (no COOP/COEP, `crossOriginIsolated` false; X), which the player
   does not use (its `Atomics` are the node host's shared flags only). The pace at `--idle wall` over 10 s of the wall
   clock: 0.93-0.99 x real time, 0.79 with the host's test suite running beside it (X; reported, not judged).
78. **The browser player in WebKit** (2026-11-02, `web/opfs.mjs`). WebKitGTK 2.54.2's MiniBrowser through
   WebKitWebDriver on Xvfb, the engine Safari is built on. Master's page could not start there: "could not start:
   undefined is not an object (evaluating 'navigator.storage.getDirectory')" (X), because WebKitGTK ships the Storage
   API off (MiniBrowser `--features=help` lists StorageAPI, FileSystem and AccessHandle as off; `navigator.storage` is
   undefined in the page and the Worker, X), and the Worker's cache write ran before the Player. `web/opfs.mjs` now
   checks for OPFS and its sync access handles (`unsupported()`), and the Worker runs from the `.BIN` alone when the
   cache cannot be written: the page says the firmware is not cached and why, offers no cache on the next visit and
   disables "Keep the settings". With that, WebKit runs everything finding 77 lists but the cache, with the same
   canvas digests, at 0.99 x real time (X). With the Storage API, OPFS and the access handles switched on (the
   gate's `webkit-storage`, as Safari ships them) the page and the Worker have `getDirectory`, but in an automation
   session it rejects with "UnknownError: The operation failed for an unknown transient reason" (X), so the same
   uncached path runs and names that error (master's page stopped there with the same message, X); outside
   automation, in a MiniBrowser with a profile directory, `getDirectory` and `getFileHandle` work and
   `createSyncAccessHandle` throws "NotSupportedError: Backend does not support this operation" (X). So WebKitGTK
   cannot stand in for Safari's cache path; Safari itself is not run (finding 79).
79. **Driving the browsers, and what is left** (2026-11-02, `host/webdriver.mjs`). Classic W3C WebDriver over HTTP
   with node's `fetch` serves both drivers; WebDriver BiDi and Playwright were not needed. What the gate had to learn
   (X): MiniBrowser takes the automation session only when started with `--automation` (without it the new-session
   request never answers), opens at 1024 x 768 whatever the X screen's size (the gate sets the window rect), and
   WebKitWebDriver sends a pointer target outside the viewport to its edge (an event on `<html>`) where geckodriver
   refuses it with "move target out of bounds" as the spec says, so the gate scrolls the canvas into view first; the
   WebDriver key U+E007 is the keypad's Enter (code `NumpadEnter`, which the page does not map), U+E006 the main one.
   Not covered outside Chrome: the drop of a `.BIN` (classic WebDriver has no file drop; `bin/sitegate.mjs` drops in
   Chrome), the start options (debug API, card size, HDMI, kept settings), mobile browsers and Safari. Safari on macOS
   is driven by its own `safaridriver`, which its user must enable once: `safaridriver --enable` (an administrator's
   password), and in Safari, Settings > Advanced > show the features for web developers, then Develop > Allow Remote
   Automation. Those are host settings this round did not change, so Safari's OPFS and sync access handles stay
   untested; the same WebDriver commands would apply, and the gate has no Safari entry.
80. **INFO's still information on E143 and the E144 family, and the camera's clock read on every body** (2026-11-02,
   `src/lab/camapp.mjs` still_record and clock(), `test/test_playinfo.mjs`). On E143, E146, E147 and the E144 family
   PlyCom's getStillInfo asks the play component, whose wrapper (E143 `0x50acf1fa`) S-PLAYCOMP answers in the
   component's struct, which goes to the same converter as the E118 family's answer to request 3 (finding 57, D). It
   wrote the size 5184 x 3888 and the exposure alone, leaving the date and focal length to whatever the struct held:
   INFO showed (X, the composite, before) on E143 `0mm`, `5184x3888` and no date line; on E144 `0mm`, `5184x3888` and
   `0000.00.00 55:00:00`; on E142 the GUI's record held the date 51120-191-97 (X, the converter's return). S-PLAYCOMP
   now writes the picture's own record as S-PLAYSEQ does, one function for both (the date, the JPEG's size, the
   exposure, f-number, bias and ISO, the focal length at the build's offsets, fact `play.still`). The date is the
   camera's clock read, E143's `0x5005a59e` (behind the wrapper `0x5012b7cd` its 61 callers call, D): where the SCPU
   window's clock signature (`0x5004e384`, bits 7..2 of word 0) is 42 it converts the window's seconds since 1970 and
   subsecond count (`0x5012bf86`) and checks the date (`0x5012b9ab`), else, or for no date, it answers the build's
   default with the status 10501 (`0x5012b91f`, E143 2022-01-01 00:00:00, D). The port places it on all 19 bodies; on
   E122 its place is the RTC driver's get `0x50068dbc` that api_sctime_GET_REAL_TIME (`0x502ee369`) calls through
   `0x5016892e` (D, finding 57), so the name rule realTimeGetter and its fact `clock.real_time`, which read the E118
   family's API alone, are retired. Called natively at a capture (X, a hermetic session, whose window clock counts
   from 1970 and whose signature the boot's store init leaves at 42), every body answers its build's default with the
   status 10501 and no side effect: 01-01 of E118 and E120 2015, E122 and E125 2016, E129, E130 and E132 2017, E133
   2018, E134 and E137 2019, E139 and E140 2020, E142 2021, E143 and E144 2022, E145 2023, E146 2024, E147 and E148
   2025, the E118 family's as their API gave. INFO then shows (X, the composite after S2 on the TFT): E143 `25mm`,
   `1620x1080`, `2022/01/01 00:00:00`, `1/125`, `100-0001`; E144 `25mm`, `1620x1080`, `2022.01.01 00:00:00`; E134
   the same with `2019.01.01`; E145 `2023.01.01` and 0 mm (the TG-7's built-in lens, whose focal length the lab does
   not read); E146 12 mm (its native lens). E143's INFO composite is FEATURE_UNOBSERVED as before (its highlight and
   shadow registers `0x48c..0x4cc` and `0x5d0..0x5dc`, never-written class), drawn since 2026-12-23
   (`docs/hle-gaps/4.2.md` 4.2.10); the frames were taken with their mirror flags cleared in the model's debug window (a
   probe's view, not the lab's). `test/test_playinfo.mjs` reads the GUI's record at the converter's return on all 19
   bodies (`bin/test.mjs`: E143 in process, 18 children, 8 at a time): the card's JPEG size, the clock's date, the
   lens's focal length (0 with a built-in lens), 1/125 s and one of the two stand-ins answering (8 checks; 9 with the
   histogram on the E118 family), each passing (X). E132's start waits at its date setting, which the test answers as
   modelcheck does (finding 24). golden's keys session takes the clock read as one more native call at its S2 (one stop;
   screen, devices and output identical), recorded tooling-only.
81. **E134's and E132's still converters** (2026-11-02, `src/fw/facts.mjs` stillFields). The rule read neither form
   (finding 57: null, so S-PLAYCOMP wrote no ISO there and S-PLAYSEQ refused). Both keep the GUI's record on the
   stack and form a field's address in d1, the load to d0 and `mov (12,sp),d1` in either order, then `add G,d1` (E134
   `0x5082c3b9..0x5082c3be` with the information in d3, `movhu (98,a0),d0` to the GUI's +88, `mov (144,a0),d0` to +56
   at `0x5082c42e`; E132 `0x5068b193..0x5068b19a` with it at (16,sp), `movhu (90,a0),d0`, `mov (136,a0),d0` at
   `0x5068b1fe`; D). The rule takes this second form from one stack slot and only for the GUI's +56 and +88 (taken for
   every G, it matched E146's converter elsewhere at two slots, X). E134 {focal 144/4, iso 98/2}, E132 {136/4, 90/2};
   the other 17 unchanged (X, the rule at each port's converter). The fact now carries the converter too (`convert`),
   which the test observes on every body (E144's, E139's and E125's are unplaced by the map: the call after the
   wrapper's one call, finding 57).
82. **The GUI state table's bound by a rule** (2026-11-02, `src/fw/facts.mjs` stateTableBound, fact
   `gui_states.parents`, `src/lab/menu.mjs` state_names). The lab named the state table's first 12 parents on every
   body (finding 17). The firmware's name lookup loads the table and ends its search at `cmp N,d3; lcs; cmp N,d3;
   bcc` (E143 `0x5124b459`, the load at `0x5124b467`, 12 at `0x5124b478`; E145 18 at `0x50de87bf`; D); the rule
   reads N after each load of the table's address at the port's place. 12 on E143, E146, E147 and E148, 18 on the
   other 15 (X). The six parents the 15 add are the same on each: `0xe` SS_DPS (26 states), `0xf` SS_BTSEND (35),
   `0x10` SS_BTRECEIVE (19), `0x11` SS_MENU (2), `0x12` SS_EDIT (8), `0x13` SS_SHORT_MOVIE (7), 97 names (X). E145's
   start state `0x1103` stays unnamed: its SS_MENU lists `0x01` ID_ST_MENU_ENTRY and `0x02` ID_ST_MENU only (X;
   finding 17). No E143 output
   changes (its bound is the lab's 12); on the 15 a state of those parents prints its name where it printed `?`.
83. **REC_FILE's task on E146 and E147, and the E144 family's REC** (2026-11-08, `src/fw/facts.mjs` recFile, fact
   `rec_file`, `docs/hle-gaps/4.8.md` 4.8.10). The rule reads every address and layout `src/lab/rec.mjs` uses by REC's
   own trace table (each function by the trace call it holds), REC_FILE's receive with the file name `rec_file.c`,
   the packet dump and the EXIF module's template copy, date set, tag table and crop-area pick (D): on E143 the values
   given by hand before it, on E146 and E147 their own, on none of the other 15 (X). E146 and E147 differ from E143
   in the packet (276 bytes, other offsets, the image's address and size in REC_IMAGE's 52-byte image record the
   packet points at) and the EXIF parameter block (91704 and 91960 bytes; the time record at +37452, the crop areas
   elsewhere), not in the steps (D). Both record S2's file natively with the firmware's header: Model `OM-1MarkII` on
   E146 and `OM-3` on E147, Exif version `0231` and `0300`, the clock's dates, image count 1 and next number 2 in the
   session (X, `test/test_storage.mjs`). E144 and E148 hold the trace table, the traced functions and the dump (with
   E143's packet form), but their REC_FILE (E144 task 31) blocks in a receive wrapper with no flag, their EXIF init
   has no cache flush and its template is 31700 bytes, and the date set has another form (D; E143's two picks are
   not found, not read further): they keep S-RECFILE's DCF steps (until findings 118 to 121, which run their REC_FILE
   natively).
84. **The touch panel's open by its form, and the gesture mask's word** (2026-11-10, `src/fw/facts.mjs` touchOpen,
   touchMask). The family's touch stayed off for its open alone: HFW's callback and its status sites were placed (X: the
   PORTS of master `8a826db`; D on E122, whose HFW touch init `0x5073a8a7` loads the callback `0x5073a9b7` and passes it
   through the API wrapper `0x502f4a80`, API `0xd001c`, to the open, and whose callback's status dispatch is E143's
   instruction for instruction), which corrects finding 76's "and the HFW callbacks". The family holds neither open
   trace name; its open is E144's form, which has none either: `movbu (F),d1; clr d0; cmp d0,d1; bne; cmp 0,a0; beq; mov
   a0,(C)`, three stores and `mov 1,d1; movbu d1,(F)` 0x29 bytes in (E122 `0x5030bb4c`, F `0x6189f36c`; E120
   `0x502d9242`; E118 `0x502e3efc`; E144 `0x5018a04b`, D). touchOpen reads it where neither name is held: one called
   function of the form on E148, E144, E139, E142 and E140, where the maps had placed E143's open at it, and on the
   three (X, a byte scan of the 19 expanded images; none on the traced bodies, E145 and the TG-5s). The gesture mask's
   word, which H-TPSTART's set and the session's status read (TP_MASK_WORD), is the word the mask set stores (`mov
   (Am),d0; mov d0,(W)`: E143 `0x501e41f1`, E122 `0x5030bd11`, D), the word after the open's byte on all 16 bodies with
   a touch panel (X). The maps had placed E143's elsewhere on E130 (`0x6264b0d6`, W `0x6264b22c`), E133 (`0x626136de`, W
   `0x62613834`), E122 (`0x6189f2e2`, W `0x6189f370`), E118 and E120 (X), so on E130 and E133 the status's mask and the
   display switch's mask check read another word (I: no test reads them there). touchMask reads W at the port's place of
   the mask set on a build with a touch-panel driver (the TG-5s' and E145's maps place the set at other code, I:
   `0x50b5bdcc` on E145).
85. **The family's touch power-up, and E118's command list** (2026-11-10, D unless tagged). E122's opens post the touch
   task's cmd 4 (finding 40), its power-up `0x5030bbb4`, which writes the controller's registers through the touch I2C
   write and returns (E122's and E120's sessions write 18 registers `0x1cxx`, the same but one value, X: the lab's I2C
   log); the open's own list then waits for the INT (finding 54). E118's cmd 4 (`0x502e3f5f`) runs a command list of 19
   6-byte entries copied from `0x603f1ca4` through a table of 14 ops (`0x603f1ea8`): an INT wait of 50 ms (op 5); a
   check of the controller's version (op 2: two bytes at `0x1c14` through `0x502e4b94`; `0xc400` goes on, any other
   value jumps to entry 10); `0x1c00` = 0, `0x1c03` = 10 and 117 bytes at `0x1400` (ops 12, 10 and 8 with 0; the bytes
   from the record the lookup `0x50055b7c` gives for id 36049, not read further, all 0 in the lab, X); op 9's register
   list (finding 87); `0x1c00` = 2 (op 11); and the list's end `0x502e477d`, which arms the driver for the INT's data
   (its INT word 0, the word after it 1). From entry 10: a download of the controller's firmware (op 7: 0x30, 0x10 and
   then 24496 bytes through the write's `0xff` paths, X: the lab's log; then an INT wait of up to 16 x 10 ms, "TP
   BOOTLOAD ERROR" on its timeout), the version again (op 2 with 16: `0xc400` goes on to `0x1c03` = 10 and a
   calibration, op 8 with 1: `0x1c00` = 3, an INT wait of up to 31 x 50 ms, "TP CALIB ERROR"; any other value jumps to
   entry 16), op 9 and op 11. The version read logs "[TP] Touch IC F/W Version A not available!!" for a value outside
   `0x3000`, `0x9e00`, `0xc400` and `0xd700` (`0x502e4bb8..0x502e4bdc`), and the report parser `0x502e4f80` takes the
   coordinates for every event from `0xd700` on (`0x502e4ff7`); its report is E144's 10 bytes at `0x0000`. The other
   drivers at `0x48` read the version too, without the check: E120's, E122's and E144's display opens' command lists
   call a getter that reads `0x1c14` while its kept value is 0 and keeps it as b1 << 8 | b0 where E118 keeps b0 << 8 |
   b1 (E120 `0x502da010` from `0x502d0175`, E122 `0x5030c914` from `0x503027bc`, E144 `0x5018a8ee` from `0x50181c96`, D;
   the read's immediates on every other body at `0x48`, X: a byte scan), and their report parsers compare it with
   `0xd700` as E118's does (E120 `0x502dad03`, E122 `0x5030d871`, E144 `0x5018bc54`, D). Of the 16 bodies with a touch
   panel only E118 holds "TP BOOTLOAD ERROR" and "TP CALIB ERROR" (X, a string scan): its panel arrangement is E120's
   and E122's controller at slave `0x48` (I: op 9's values `0c`, `12`, `06`, `73`, `17`, `19` are among E120's and
   E122's power-up writes, X; whether the version's two byte orders read one controller alike is ?) under a driver that
   downloads the controller's firmware when its version differs (I).
86. **E118's INT waits and the controller's version** (2026-11-10, `src/fw/facts.mjs` touchIntWait,
   `src/lab/touchpanel.mjs`). E118's three INT waits are inline in its list's ops 5, 7 and 8: sleeps of 2, 10 or 50 ms
   until the getter `0x502e4764`, `mov (0x6187b7e4),d0; retf`, returns 1, called from those three loops alone
   (`0x502e3ffd`, `0x502e4028`, `0x502e40b0`, X); the list's end clears that word and sets the one after it, and the INT
   handler `0x502e4b21` reads a report only with that one set (D); its pin callback `0x502e4d0a`, which the driver's
   set-up `0x502e4601` attaches to pin 30 (`0x502e462e`), stores 1 in the word while the one after it is 0, as E144's
   (D). touchIntWait reads it as a third form: a call of such a getter followed by `cmp 1,d0` within 0x60 bytes before a
   load of "TP INT TIME OUT\n" (E118: the wait `0x502e3ffd`, the poll `0x502e4764`); S-TPINTWAIT answers it at the
   getter's call as at the other forms' polls, and the rule reads the 18 other bodies as before (X). S-TPREG's
   controller at `0x48` answers `0x1c14` with `0xc400` (I: a controller that runs the firmware this build carries, so
   the list writes its registers without the download; which version an E-M5 II's controller reports at power-up is ?;
   finding 117 reads `0xc400` as the version the downloaded program itself sets, D).
   Before, with the touch task running the list: "TP INT TIME OUT", the version read 0 and "not available", the
   download, "TP BOOTLOAD ERROR", the version 0 again, then op 9 (X, the firmware's prints and the lab's I2C log). With
   S-TPINTWAIT's third form and S-TPREGLIST in place, 0 at `0x1c14` runs the download (`30`, `10` and the 24496 bytes,
   recorded by the write's stand-in), S-TPINTWAIT answers its wait, the version reads 0 again (a second "not
   available"), entry 12 jumps past the calibration, op 9 and op 11 run, and a tap on the touch mode icon reaches HFW as
   PRESS and CLICK (X): the answer picks the list's path, not whether touch runs.
87. **E118's register list over the touch transport (S-TPREGLIST)** (2026-11-10, `src/fw/facts.mjs` touchRegList,
   `src/lab/display.mjs`). Op 9 (`0x502e4eee`) writes ten registers, `0x1c<b0>` = b1 from the 2-byte entries of the
   table `0x615de290`, not through the touch I2C write, which the lab stands in for, but through the write's transport
   inline: its semaphore `0x60040e40`, the transport's open `0x502e4d50` (serial channel 4 through `0x5006f673`,
   then a flag wait), the descriptor `0x6187b7c4` with `0x50068418`, `0x50068506` and `0x5006851a`, and the
   completion flag `0x60040fe2` per write (D). The family's serial channels' completions in that mode are not modelled
   (finding 44 presets the transmitters' idle state only): run, the transport's open and its flag wait returned and the
   first entry's completion wait (`0x502e49e3` on that flag) did not, the touch task waiting there for good, no `0x1c00`
   = 2, no arm and a tap read nothing (X: observers on the list's steps). touchRegList finds such a list as the function
   besides the touch read and write that calls the transport's open after the write's semaphore load, with its table,
   count, slave and register byte (E118 only: on E120 and E122 the open's callers are the read and the write, X);
   S-TPREGLIST stands in for it as for the write, the ten entries recorded as writes to slave `0x48`, the transport not
   run, 0 returned. In the lab's sessions the table holds `1b 0c`, `23 00`, `3f 12`, `1f 06`, `1e 00`, `24 73`, `29 17`,
   `38 04`, `3d 01` and `0b 19` (X).
88. **Touch on the E118 family** (2026-11-10, X: a play session per body on the TFT, `test/test_touch.mjs`). With
   findings 84 to 87 the three run the touch path as the E144 family does: H-TPINIT before the start's display open
   (fact touch_int on all three; on E118 the order also matters because the open posts cmd 4 to the queue the init
   joins to the touch task's flag: with the init after the open the list never ran, no I2C, and a tap read nothing,
   X), the open and the mask by H-TPSTART, S-TPREG's controller at `0x48` (the report reads return to E122
   `0x5030cd66`, E120 `0x502da45e`, E118 `0x502e4fce`). A tap on the touch mode icon at 40, 333 gives HFW PRESS and
   CLICK at the pixel and cycles the icon on all three (frames); OK opens the super control panel (`0x0403`) and a tap
   at 360, 240 selects its AF Mode cell (frames). The touch message `0x9100` is sendEvent index 107 on the three, E137's
   shift (S-TOUCHMAP's lookup). `test/test_touch.mjs` taps the icon on the three and the panel on them and E144 (11
   checks each, all pass, among them that each frame holds for 500 ms without a tap before the tap changes it);
   `bin/modelcheck.mjs` passes the three on the TFT and the EVF with touch on.
89. **The application's own touch start, and the control area** (2026-11-10, X: observers on the opens, closes and
   mask sets of E122, E118 and E144 in a TFT session). At the camera application's start E122 closes the panel and
   opens it again with HFW's callback through its touch API (the close returning to `0x502f4b5d`, the open to
   `0x502f4ad9`, in the API `0xd001c` wrapper HFW's touch init calls, D), 615.4 ms of lab time, and sets the gesture
   mask for each screen (six sets in the start, one at a later redraw); E118 does the same (the close at 629.4 ms,
   the open at 651.6 ms) and E144 at 2830.1 ms. H-TPSTART's open and mask at the bring-up are thus superseded on those
   bodies (not looked at on the others; corrected 2026-11-10: E143's start runs the same, finding 114). The close
   clears the driver's control area (E122 `0x5030bccb` -> `0x5030bda9` with five words 0, D, X), and no TFT session
   sets one, so the driver passes the controller's events as on E144 (finding 75); on E122's EVF the application's
   Set_Touch_Panel_Ctrl_Area runs (finding 40), and touch on the EVF is not tried (since tried, findings 113 to 116).
90. **What S-PLAYSEQ stands in for on the E118 family** (2026-11-10, `src/lab/camapp.mjs` S-PLAYSEQ; addresses E122's, D
   unless tagged). PlyCom's requests go to the play module as transactions the HLS play component answers: the
   synchronous getStillInfo (3, `0x506aae51`: the request set by `0x506af68a`, run by `0x506af724`, its response read by
   `0x506afbaa` and converted by `0x506a9cc9`), getNumber (5), getHistogram (7), canMoveCurrent (344) and endPlayService
   (1), and the asynchronous startPlayService (0), startSingleFrame (8) and moveCurrent (9), with 238
   (OlyHfwOpePlySnd::start, D) at PLAY's start and 13 at INFO (X: S-PLAYSEQ's log; 13's name not read, ?). On the camera
   the component's getStillInfo method (`0x5078b672`, called from `0x507daabe` and `0x507f1372`) calls
   api_play_Get_StillInfo_ExifData (`0x502e16b2`, API `0x30089`) with the image's handle (`0x50747231`'s): the API sets
   the 73 words of its record to 1, returns 1 where it has no handle and the current one (`0x6189a4f4`) is 0, and else
   reads the image's tags through api_play_Get_ExifTag_ASCII (`0x502dc0c4`: DateTimeOriginal `0x9003`) and
   api_play_Get_ExifTag_Data (`0x502dc001`, API `0x30017`: `0xa002`, `0xa003`, `0x829a` ..). The Data getter's read is
   play_exif_search_tag (`0x50ad1fb5`, called at `0x502dc075`): playbuff_get_img_info (`0x50ae1593`: handles 1..16 in
   the table at `0xa1c929dc`, 24 bytes a handle, the image's record at the entry's +12) must give a record whose u16 +12
   is 1, the handle's Exif context (`0x50ad8fbe`: its work area + 66560 - 140) is searched by the EXIF module's library
   (`0x5052a7b9`, by the IFD in the key) and the value read (`0x50ad203f`). E118 and E120 (D, the same instructions and
   the same trace strings): the method `0x5079b2cf` and `0x5074720b`, the API `0x502c11cf` and `0x502b51cb` (an older
   wrapper without the API id's log; the current handle `0x61876bec` and `0x6187472c`), play_exif_search_tag
   `0x50b11a39` and `0x50e6bad8`, playbuff_get_img_info `0x50b20aeb` and `0x50e7ab08`. In the lab none of it runs (X, a
   session per body to INFO: an observer on the method, the API, the search, the info getter and the load functions of
   finding 92 counts 0 calls, the handle word reads 0, playbuff_get_img_info(1) returns 0, and the API called natively
   at INFO returns 1 with its record's words at 1), so S-PLAYSEQ stands in for the component and all of the play module
   below it, and answers from the picture's own record (finding 57).
91. **The other bodies: the same chain under S-PLAYCOMP** (2026-11-10, D unless tagged). On E143, E146, E147 and the
   E144 family PlyCom calls the component through its wrappers (S-PLAYCOMP, findings 52, 80), and the component's
   getStillInfo method is the family's code, calling the same API at the same place: E143 `0x50bdb01a` -> `0x5040a86e`
   (a record of 95 words; the current handle `0x62a6b6c0`), E130 `0x507ffae4` -> `0x502e5f11` (`0x62667348`), E144
   `0x5095b8aa` -> `0x502ec0a0` (`0x620eaac4`); play_exif_search_tag E143 `0x518aad34`, E130 `0x50bb2f9f`, E144
   `0x514ab553`; playbuff_get_img_info E143 `0x518bfc7e`, E130 `0x50bc5008`, E144 `0x514bee9c` (by the maps and the play
   module's trace strings, which these three hold where their API layer has no names). X on E130 and E144 as in finding
   90: 0 calls, the handle word 0, the API's answer 1. No body reads a picture's Exif in playback, then (but E143 under
   `control camapp 3` with the play module's opt-in, since `docs/hle-gaps/4.8.md` 4.8.11, X): S-PLAYCOMP and
   S-PLAYSEQ answer from one record (camapp.mjs still_record), E143's, E146's and E147's although their files hold the
   firmware's Exif (finding 83). The family differs only in PlyCom's route, its getStillInfo and getNumber being E143's
   mode-3 branch alone (a synchronous request through the transaction where the others call a wrapper), and is at
   E130's and the E144 family's level: PLAY and INFO on E122's and E130's TFTs draw the same items, the clock's date,
   `125`, `25mm`, `1620x1080`, `100-0002` and `2` (X: the composites; E130's date with seconds and its Wi-Fi icon,
   E122's an icon left of `25mm`).
92. **The play module's load and the header parse** (2026-11-10, D; E122's addresses, the others after them). Where the
   camera loads a picture, play_load_load_exif_header (E122 `0x50ad901c`) reads the file's first bytes, its size at the
   DCF fnode's +48 but at most 66560, into the handle's header area (play_img_get_header_address `0x50ad8aea`) through
   play_file_read (`0x50ad529d`, which sets up the fnode's read with `0x5056040b` in the file system's code), and
   play_img_analyze_exif_header (`0x50ad6bbd`, called from eight places of the play module, play_cube_set_jpeg
   `0x50aceae0` among them) runs the EXIF module's dispatcher (`0x5052a452`) on the handle's Exif context with the
   operations 1, 2 and 4 over that area; operation 1 is, for the context's kinds 0, 3 and 4, the JPEG parse
   `0x5052a7d7`, which requires SOI (`ff d8`) and walks the marker segments by their lengths to an APP1 (`ff e1`) whose
   data opens with `Exif\0` (`0x5052a82d..0x5052a853`; what follows the match not read): a byte other than `ff` where
   a marker is due, or fewer than 4 bytes left, ends it with 29505 (`0x5052a875..0x5052a889`). The decode is
   play_img_decode_jpeg (`0x50ad6cf6`). The dispatcher and the parse are the same instructions on the six bodies read
   but for two of the context's fields: the one the dispatcher tests first (+138 on the family, +142 on E130 and E144,
   +150 on E143) and the one the parse addresses at a match (+96 on the family, +100 on the other three; E143's
   dispatcher `0x504289eb` and parse `0x50428d91` beside its EXIF module's init `0x504298bd`). E118
   / E120 / E143 / E130 / E144: the load `0x50b186d0` / `0x50e72704` / `0x518b51e6` / `0x50bba284` / `0x514b4944`, the
   analysis `0x50b16255` / `0x50e7028d` / `0x518b1f44` / `0x50bb7723` / `0x514b1c9b`, the file read `0x50b1493d` /
   `0x50e6e975` / `0x518b017f` / `0x50bb5fcd` / `0x514b04f7`, the dispatcher `0x50513585` / `0x504ec781` / `0x504289eb`
   / `0x503027e3` / `0x5030a56e` and the parse `0x5051390a` / `0x504ecb06` / `0x50428d91` / `0x50302b6a` / `0x5030a8f5`
   (each by the trace string it loads, or by the maps and its first bytes). None runs in the lab (finding 90; E143's
   load, analysis, file read and dispatcher run under `control camapp 3` with the play module's opt-in since
   `docs/hle-gaps/4.8.md` 4.8.11, X); running
   them needs the play module's handle, its play buffer and image record, which the PLAY tasks and the component's start
   make, and the picture's Exif in the file (finding 93).
93. **The record's Exif writer on the family: S2's file has none** (2026-11-10, D unless tagged). S-RECFILE writes the
   lab's JPEG (JFIF, `src/lab/jpeg.mjs`) on the family as on E130 and the E144 family, so a native parse of its header
   would find no APP1 (I, finding 92's parse). The family's REC holds the trace table recFile reads (165 names on E122,
   169 on E118, 163 on E120) and the traced rec_jpeg_exec (E122 `0x50515ab1`, E118 `0x504fe72d`), rec_jpeg_make_image
   (E122 `0x50515c18`, E118 `0x504fe899`, E120 `0x504d7e89`), rec_jpeg_make_header (E122 `0x50515cbb`) and
   rec_file_record (E122 `0x50510091`, E118 `0x504f66bf`; no trace of it on E120); E118's make_header trace is in two
   places, one in a function whose entry the rule does not find, and E120's exec and make_header traces are in two
   functions each, which the rule refuses (X). Its next part is not found: no load of `rec_file.c` (E122 `0x6063cedc`)
   anywhere in the image (X, no 32-bit reference to it; none on E118 and E120 either), so REC_FILE's receive is of
   another form, as on E130 (no load either) and E144 (18 loads, none in that receive's form, finding 83) (X: the rule
   stops there on both); nor are the EXIF module's template copy after its init and its
   date set in E143's forms (X, on the family, E130 and E144). The EXIF tag table (the one with DateTime {`0x0132`, 2,
   20}) gives the family's own parameter block: body `0x620700` on E122 (`0x625104` E118, `0x5f80d8` E120), Make +1480,
   Model +1504 and DateTime +1364 as on E143, but DateTimeOriginal +2313, CreateDate +2333, ExposureTime +2356, FNumber
   +2396, ISO +2406, FocalLength +2388, PixelXDimension +2172 and DigitalZoomRatio +2428 (E143 4089, 4109, 4152, 4192,
   4202, 4184, 3948, 4228; E130 1785, 1805, 1848, 1888, 1898, 1880, 1644, 1920; E144 E143's but 4224). The family's
   rec_jpeg_exec is another REC version than E143's (Mode at +210, pExifParam at +28): it compares the packet's +68 with
   the modes 4100, 4107, 4103 and 4108, reads a block at +124 (E118 +188) at offsets past 18000 (+18572, +18578, +18580,
   +18595, +19304; what the block is, ?), keeps the buffer at +200 and calls the header maker where +14 is 0 (E122
   `0x50515b67`). The stop: a native Exif in the family's file needs its header maker run as E143's (H-EXIFINIT,
   S-EXIFPRM, S-RECIMAGE, `docs/hle-gaps/4.8.md` 4.8.10) with its own packet, parameter block and EXIF init read, and the
   play side then needs finding 92's load run or stood in; neither is done, and the same holds for E130 and the E144
   family. (Superseded for the stop: findings 102 to 104 run the family's header maker, S-RECHDR, and finding 106
   reads the play side; findings 118 to 121 give eight E144-family bodies the firmware's Exif.)
94. **Two pictures, RIGHT and LEFT, INFO's three views on the family** (2026-11-10, X: a play session per body and
   device, `test/test_playinfo.mjs`). S1 and S2 twice put `P1010001.JPG` and `P1010002.JPG` on the card; PLAY shows the
   newest (`100-0002`, `2`), RIGHT the other (S-PLAYSEQ's moveCurrent 4: `100-0001`, `1`, a changed frame), LEFT the
   newest again (the frame PLAY drew), on E122, E118 and E120 as on E130 and E144 (S-PLAYCOMP's) and E143. INFO cycles
   three views: ID_ST_DISP_DETAIL (`0x060b`; E143 `0x050b`), ID_ST_DISP_OFF (`0x0606`, the composite one value: the
   picture alone, which the lab does not draw) and ID_ST_DISP_SIMPLE again; PLAY then returns to the shooting screen.
   The family's EVFs run the same path. `test/test_playinfo.mjs` now takes it on the 19 bodies (frames compared before
   INFO only, E143's composite being refused after it, finding 80): 15 checks pass on the family (with the histogram),
   14 on the others. modelcheck's path is unchanged, the other bodies' taking no second picture there. Erase is covered
   on no body (no test; the media control's erase is not modelled): OlyHfwOpePlyCom::erase sends the asynchronous
   request 301 (`mov 301,d0` E122 `0x506aa8a3`, E130 `0x50702e1c`, E143 `0x50acdc69`, before the request's execute,
   E143's `0x50ad26fb`; D), which no session here sent, and S-PLAYSEQ would finish it as it finishes every request,
   with the result 0 and no file removed (D, camapp.mjs play_finish; what the firmware then shows, ?): a gap to close
   before erase is driven (closed by finding 110: S-PLAYSEQ now refuses the erase requests). In a session (X): E130's
   Delete opens SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY (`0x0302`,
   request 286, a changed frame), UP and OK return to playback with the picture kept (S-PLAYSEQ finishes request 21,
   then 8, with result 0; PLAY's frame), and PLAY from it returns to the shooting screen (`0x0108`, endPlayService);
   the family's Delete changes nothing (the player posts E143's UI_IN code for it; the family's is not read; finding
   111: it sends the family's own code, the dialog still shut) and its
   OK opens the same wizard state (request 286) without a change to the frame, as E130's OK opens it; E144's OK and
   Delete change nothing (its Delete asks S-PLAYCOMP's getSelectPicNumberSpecifyMedia twice, answered 0 unmodelled;
   whether that answer is why nothing opens, ?). PLAY from the wizard OK opens faults on E130 (a jump to `0x0000801f`)
   and on the three (`0x00008010`): the GUI's `0x50cbd271` (E122) calls slot +32 of its current screen object
   (`0x6161c024`), which is 0 there (X); that word's three writers store the result of the screen factory `0x50cf49e0`
   (D); which screen PLAY asks for there and why none is made is not read (?; answered in finding 108: the wizard's
   kind stayed at its reset value, S-PLAYCOMP and S-PLAYSEQ giving no image type, so no screen was asked for).
95. **E118's EVF playback was never missing** (2026-11-10; corrects this round's premise that finding 70 left it out).
   Finding 70 says E118's EVF played back before the line compare, and modelcheck's EVF_PLAY holds E118; its EVF runs
   PLAY, INFO's three views, RIGHT, LEFT and PLAY back (X: finding 94's session). Why it never waited (D): E118's
   display task (task 80, `0x502d2fcd`) on its flag's bit 4 (`0x502d3106`) runs its display update (`0x502d319d`) and
   returns to its loop, where E122's (task 80, `0x502f90f5`; bit 4 at `0x502f9315`) and E120's (`0x502c6a7d`; bit 4 at
   `0x502c6c9d`) first ask the EVF panel for a change (`mov 2,d0; call`, E122 `0x502f931d`, E120 `0x502c6ca5`) and,
   where `0x502fa2d2`'s word (`0xa1c5a814`) is 4, poll the panel scheduler's word every 40 ms (finding 70). E118's image
   holds no such poll (`mov 40,d0; call; mov (W),d0; cmp 1,d0; beq`): two each on E122 (`0x502f92cd`, `0x502f936b`) and
   E120 (`0x502c6c55`, `0x502c6cf3`), none on E118 (X, a byte scan). Nothing to close.
96. **The OSD planes' order is the GUI's order code** (2026-11-10, `src/dev/vsccompose2.mjs` ORDER_CODES,
   `docs/om1-vsc-spec.md` section 12; corrects findings 38 and 66's reading of `+0x1a4`). The word's low bits are the
   OSD order code the display's layer-custom path writes from its record's osd_mixorder (D): on E122 the setter
   `0x50308b76` (`and -8; or`, the low 3 bits), called at `0x5030459c` when the record's +40 is not 255, its API's
   converter mapping 0..5 and 255 and asserting on another value ("osdMixOrder", `0x502ca802..0x502ca849`); E118
   `0x502e0f3a` and E120 `0x502d6058` the same (called at `0x502dd1d2`, `0x502d1de8`); E144's `0x501872ac` replaces
   the low nibble, called at `0x50183bc3` for a value of 5 or less. The code is the GUI's: GPISetOsdOrder (E122
   `0x50bac52d`, its trace "[GUI gpi] GPISetOsdOrder [%d, %d, %d]"; E143 `0x510bd77e`) orders the three layers and its
   mapper (E122 `0x506c1680`, E143 `0x50ae9870`) takes the code from six {code, plane, plane, plane} records, 0 {2, 1,
   0}, 1 {1, 2, 0}, 2 {2, 0, 1}, 3 {0, 2, 1}, 4 {1, 0, 2}, 5 {0, 1, 2} (E122 `0x60978f77`, E143 `0x60df8352`; the same
   24 bytes once in each of the 19 bodies' images, X, `test/test_facts.mjs` ORDER_TABLE), and its update puts the code
   in the display's custom record when its
   flag is set (`0x506c0b7b..0x506c0bbe`, D). The screens choose it through a mode function (E122 `0x50bb5922`, E143
   `0x510c9903`): mode 2 code 2, 3 code 0, 4 code 5, otherwise code 3 (D); of its 154 call sites on E122 152 pass 1,
   one 4 (`0x50c19a67`) and one 2 (`0x50c37218`), and E118 and E120 have the same 151, 1, 1 of 153 (X: each site's
   `mov n,d0`), so 3, the code the opens write, is the GUI's own default. Which end of a record is the top is not in
   the code: reading a record as the planes in their order is I (E144 writes 2 with GUI layer 2 in OSD1, E139 and the
   family 3 with layer 0 there, and only that reading gives both the GUI layers 0, 2, 1 from one end, the order the
   GUI's shared table and drawing are made for), and the first plane being the top one is I from the layers' contents
   (X: the three buffers in a play session): at the menu GUI layer 1 holds an opaque black fill and the rows' grey
   bars (245,060 pixels of index 3 on E139 and E144) under the rows' text on layer 2, and at E122's clock warning
   layer 1 is the 25 / 31 black dimming under the clock and Y/M/D on layer 2; layer 0 is transparent in every frame
   looked at (E122's TFT and EVF at the start, S1, the menu, PLAY and INFO; E139's and E144's menus). Finding 66's
   reading of E144's menu was wrong on the layers: its OSD3 (GUI layer 0) is transparent at the menu, the opaque fill
   is in OSD2 (layer 1) and the rows' text in OSD1 (layer 2) (X, re-checked in review: index 31, entry 31
   transparent, in all 345,600 pixels of OSD3; 245,060 pixels of index 3, opaque black, in OSD2), so the lab before
   finding 66, OSD3 on top, hid the rows by drawing OSD2 over OSD1, not by layer 0. So the
   compositor draws code k's planes in its record's order from the top on both kinds (OSD1, OSD3, OSD2 for 3; OSD3,
   OSD1, OSD2 for E144's 2), GUI layer 1 at the bottom, and refuses a word that is no code 0..5. Before, it drew GUI
   layer 0 at the bottom and took 3 and 2 only (kind 3: 3); the two orders differ only where layer 0 has content, so
   no frame looked at changed (X: each composite drawn both ways in one session and compared pixel for pixel, all
   equal: E122's TFT at the start, S1, S2, PLAY, INFO, PLAY, MENU, DOWN and MENU and its EVF through PLAY, INFO and
   PLAY, E118's and E120's TFT on the same path, E139's and E144's menus; in review, the kind-2 order of E125, E130,
   E134, E137, E142, E145 and E148 too, their TFT at the start, MENU, DOWN and MENU). What would settle the direction
   directly: a
   screen of the camera with layer 0 drawn over layer 2, taken from its panel. `test/test_vsc3.mjs` drives every code
   on E122's board against the GUI's records (53 checks with the rest).
97. **OSD1's and OSD2's pixels of 32 or more** (2026-11-10, `docs/om1-vsc-spec.md` section 12). The firmware gives the
   two 32-entry planes no colour for such a pixel: the palette set uploads 32 entries for GUI layers 1 and 0
   (`0x50304cb5..0x50304d73`, `0x50304d87..0x50304e47`; 128 of layer 2's 256) and the GUI's palette setters refuse an
   index at or above the layer's bound, the halfwords {32, 32, 256} at `0x60d46130` (`0x50a5c9c4..0x50a5c9eb`, D). The
   writer of `+0x700..+0x7ff`, the one store area not read for the planes, fills 8 entries from colours of its own
   (`0x50307b33`; its callers' loops end at `cmp 8`, `0x50303a7d` and `0x50304458`, D), not a third group. Every OSD1
   and OSD2 pixel in E122's sessions was below 32 (X: 31, 5 and 4 at the start, S1, the menu and PLAY, TFT and EVF).
   The compositor keeps refusing a pixel of 32 or more (PAL_FIELD); what the chip does with one is ?, and only the
   panel's picture with such a pixel written into the plane would settle it.
98. **The OSD level words** (2026-11-10, `docs/om1-vsc-spec.md` section 12). E122's opens write `0x100` to OSD7..OSD9
   (`0x503097b7..0x503097c6`); the writer of a percentage, `0x502f93f9` (`2 floor(p 128 / 100)`; a second writer,
   `0x50309f62`, puts 100 % or the EVF's kept level: finding 181), has five calls: three in the EVF panel's command
   scheduler `0x502f946a`, with a byte of the command record (`0x502f968b`, `0x502f986e`, `0x502f99f9`), one with 70
   (`0x502f9b11`, in `0x502f9a27`, called from `0x502fa36b`) and one with a byte `0x502f9bae` reads (`0x502f9ba6`). Its
   second argument picks the words: 0, channel 0's OSD7..OSD9; another, `0x9c0022c4` and `0x9c0022c8` (channel 1's
   `+0x2c4` and `+0x2c8`, their meaning ?), which the scheduler passes as 1 where a byte of its frame is 2 and as 0
   where it is 1, another skipping the call (`0x502f9675..0x502f9689`, the same at the other two; what the byte names is
   not read); with the byte `0xa1c5a811` set it writes no register and keeps only the percentage, in `0xa1c5a810` (D;
   corrected in review, which read the flag as choosing channel 1). E120 has the writer (`0x502c6d81`, five callers, its
   flag `0xa1c1a039`) and stores `0x100` in channel 1's two words (`0x502d7787`); E118 loads none of the five addresses
   (X, a byte scan), as finding 48 found for channel 0. On E122's EVF the words hold `0xb2` after the open (finding 35),
   `0xcc` (80 %) at the shooting screen and after S1, and `0x100` at PLAY (X; `0xb2` is written at PLAY and at the menu
   too, finding 181); that the level is the OSD's opacity is I (its percentage, and API names with "OSD_Trans"), and how
   the chip blends with it is not in the code (the code computes the level and reads it back only at its own stores).
   The compositor drew any level but 0 as full until 2026-12-24 (A-EVFLEVEL-2, finding 181), and draws E118's unwritten
   words as full with the ASSUMED bit. What would settle them: E122's or E120's EVF panel input taken over a known OSD
   colour and live view at `0xcc` and at `0x100`; for E118, its words read back on the camera after its open (their
   reset value).
99. **S-MODACK's module queues from each body's API target table** (2026-11-10, `src/fw/facts.mjs` apiTargets, fact
   `api`, `src/lab/camapp.mjs` module_queues; answers finding 43's next step). The application's API sender posts a
   request to the queue id its target table holds at the target's index (docs/om1-shutter-spec.md 2.2): the last `add
   imm32,An` before its OlyQeWr call is the table and `mov (An),Dm` its entry, and a `mov imm32,a0; mov (Dn,a0),d0`
   before it loads the target's word of the table after it (E143 `0x503eb9b2` and `0x503eb984`, E122 `0x502cd985` and
   `0x502cd942`, D). A placed rule reads both from the sender's return (the port's place of E143's `0x503eba07`) and
   gives the table, its count and E143's module queues by name at E143's targets: 44 targets on E143, 43 on E118, E122
   and E125, 42 on E120 (no C3D target, 42), 44 on the 14 others (X). Each entry is the queue its name in the
   object-name table names on all 19 (X). On the family the five queues finding 43 found are named so: XTC_APP_EXEC
   `0x80`, TFT_EXEC `0x6e`, LENS_COMMAND `0x34`, FCS_EXEC `0x1e`, PWR_EXEC `0x86` (the port's words read `0x7a`,
   `0x68`, `0x31`, none and `0x80` or none); the words were wrong on ten other bodies too (E146 and E147 three, E145
   five, E134 and E125 four unplaced, E129 and E132 three, E137, E133 and E130 one, FCS_EXEC unplaced); E120's word for
   C3D named its queue `0xa2`, which S-MODACK no longer answers, no target of its table posting to it (X). S-MODACK now
   answers the table's queues and PC_PD_CMD_EXEC, which no target names, by its word where the port places it: the
   queue its name names on the seven bodies that hold the name (E143, E146, E147, E144, E148, E139, E134),
   REC_EXEC_PROGRESS and FMEMEXEC on E137 and E125, which hold none (not changed), and on the ten others, which hold
   none either and leave the word unplaced, no queue where the lab had read it as id 0 (X). E143's set is unchanged
   (checked against its words at the start). On E122's TFT path through the menu the API sender posted once to a
   module queue, 104 (TAKE_FUNC by the table and by the port's word alike), and to none of the five (X);
   `bin/modelcheck.mjs` gives every body and panel the lines it gave before (X: 31 runs, each step's state, card
   count, frame size and count box the same).
100. **Who releases the family's display syncs** (2026-11-10, `src/lab/camapp.mjs` S-DISPSYNC's text; D on E122, the
   same sites on E118 and E120, X). The application's CameraCommon::setDispSync (OlyHfwOpeCamCom.cpp, its call of the
   setter at `0x5069cc6b`) sets a panel's sync word, while which the GUI's updates wait (finding 39). 25 of the 26
   other calls of the setter `0x50695318` clear it, among them: DevDpc_DispCtrlBase's imageUpdate() and imageUpdate2()
   (`0x50917657`, `0x50917729`, `0x50917794`, `0x509177b9`) after the device's image update (`0x50917364`), once
   api_disp_Disp_Get_Wait_State (`0x502ca48a`) answers 0 for the device ("SyncUpdate!"); setThroughPermit()
   (`0x50917e32`, `0x50917e88`, `0x50917f27`); the still shooting component's rcvShtDrawThrough() ("AsyncThroughPermit
   ON", `0x507e3b7c`, which restores the word after its draw, `0x507e3bab`); the sequence parts' stopRecView beside
   startPeaking (`0x5081199e`, `0x508119c2`, the image sync after each, finding 39); the multi-exposure effect's start
   and stop and the level gauge's sequence, and the layer-custom paths (`0x5076a2af`, `0x5076a586`). So the camera
   releases the start's sync at the display's first image update, the through image's (I: that is what
   DevDpc_DispCtrlBase updates in shooting). The lab's hold is right in what it holds and commits (the GUI's pending
   buffers, committed by an image sync of the kind the pending state takes, as the image update's request commits
   them, finding 39) and differs in when: it releases at the end of the step in which the request came, where the
   camera's release waits for its first through-image frame, a time the lab, which runs no through image, cannot place
   (I). The panels: each of imageUpdate()'s clears names one panel's word (the setter's d1: 0 after the update of
   device 6, `0x50917657` and `0x50917794`; 1 after that of device 2, `0x50917729`; D; that each is the panel updated
   is I), S-DISPSYNC clears both, as stopRecView does.
101. **The family's through permit, image update and palette request take no device mask** (2026-11-10,
   `src/lab/display.mjs` DEVICE and deviceMask; answers finding 40's last sentence). E143's lab helpers pass E143's
   device mask (TFT 1, EVF 2) to the through permit `0x501c40d0`, the IMG fit `0x501df31a` and the palette request
   `0x503e52c7` (H-RESEND, whose DISPLAY cmd 4 carries it), all three unplaced on the family. The family's forms (D,
   E122): api_disp_Set_Through_Permit (`0x502c8f96`) takes a record {u8 permit, u32 device} and stores the permit in
   one byte, `0xa1c5a77d` (`0x502f6241`), for the device 2 alone, which api_info_Get_DisplayCurrent (`0x502d029b`)
   answers from the output-device property 4014 without its bit 16, or 0 with it (`0x502d02da..0x502d02f0`; the main
   display, TFT or EVF, and not HDMI, I); its callers pass 2 (`0x5076a236`, `0x507e3f33`); api_disp_Disp_Update_Image
   (its traces "device_type", "img_handle[0..2]", "through_permit" from `0x603f8384`) and
   api_disp_Disp_Update_Osd_Color_Pallet (`0x502ca1d6`, "aDeviceType", 0..2) take a device type, not a mask. E118
   holds the three names and traces (X); E120 holds api_disp_Set_Through_Permit, but neither
   api_disp_Disp_Update_Image nor the palette update's "aDeviceType": its image update is api_disp_Disp_UpdateScreen,
   whose traces name a record's device and its MAIN and SUB handles (`0x6039cdac..`, X, a string scan; corrected in
   review; its display API takes records, finding 49; what its device field holds is not read, so the refusal below
   stands there for want of a read value). So the family has no value for E143's EVF mask 2:
   DEVICE's masks are null on the kind-3 bodies and the three helpers (and play's TH live view) refuse there with that
   reason, where they had reached an unplaced function; none of them runs on the family's paths (X: modelcheck's E118,
   E120 and E122 runs unchanged).
102. **The E118 family's REC version and its header maker, by a rule** (2026-11-10, `src/fw/facts.mjs` recHeader, fact
   `rec_header`; D on E122 unless tagged; answers finding 93's stop). The family's REC is older than E143's: its packet
   has no dump (no "pExifParam " in the image), REC's post (the function of the trace "REC post_msg_main", id 4; E143's
   post traces "REC post_msg", id 5, which the family's table names but no code traces) sends it with `mov SIZE,d1; mov
   "rec.c",a1; call` (`0x5050bcaf`: 216 bytes on E122, 280 on E118 and E120), and no receive loads "rec_file.c" (finding
   93). rec_jpeg_exec (`0x50515ab1`) opens `mov a0,a3; mov (124,a3),d3; mov 68,a2; add a0,a2; movhu (a2),d0`: d3 is the
   shot's EXIF parameter block, which its header maker hands the EXIF module's serializer (below; so finding 93's "block
   at +124", ?, is pExifParam), +68 is Mode, which rec_make_image dispatches on (`0x50510ca8`, 4097 the first of
   4097..4111 through the table `0x6063e3f4` to rec_make_image_exec `0x50510d0e`, which calls rec_jpeg_exec at
   `0x50510da6` where the packet's +208 is not 3 and two checks answer 0). It keeps the buffer REC's pool gives
   (`0x50517600`, rec_misc.c's `0x50516b3f`; its size from a table by the image size and the setting 53140, read with
   the port's place of E143's settings read, plus 41984, `0x50519ec1`) at +200 (`mov d0,(8,sp); mov d0,(200,a3)`,
   `0x50515afa`), calls rec_jpeg_make_image (`0x50515c18`) for a Mode other than 4100, 4107 and 4103 where `0x505170c8`
   answers 0, then the header maker rec_jpeg_make_header (`0x50515cbb`) where the encode left +14 0 (`0x50515b67`). The
   header maker loads the block (`add 124,d0`) and the buffer (`mov (32,sp),a0; mov (200,a0),d0`), stores HeaderSize,
   `mov 41984,d0; mov d0,(196,a0)` (`0x5051618d`), and writes SOI, `ff e1`, the length 41982 and "Exif\0\0"
   (`0x5051623c..0x5051626d`) before the EXIF module's serializer (`0x5052b526`, the port's place of E143's
   `0x50429935`, X) writes the TIFF data at +12. E118 and E120 (D): the same code with pExifParam +188, Addr +264 and
   HeaderSize +260 (`0x504fe72e`, `0x504fe77b`, `0x504fed96`), the packet in (28,sp) in the header maker. Finding 93's
   two traces: the second function of E118's rec_jpeg_make_header trace and of E120's rec_jpeg_exec and
   rec_jpeg_make_header traces call another trace function, with a string in a0 (E120 `0x504c15d8` -> `0x504b9a22`, E118
   `0x504e732e`; what they are, ?); the rule takes the rec_jpeg_exec of the family's opening that calls the traced
   rec_jpeg_make_image and the traced header maker it calls, one on each of the three, and the packet's fields from
   those instructions (the names E143's for the same uses, I: no dump names them). It finds it on E122, E118 and E120
   and on none of the other 16 images (X); `test/test_facts.mjs` pins the three (REC_HEADER_FOUND). Added in review
   (D): the header maker's mode checks (`0x5051790e`: 4108, 4099, 4100; `0x50517407`: 4100, 4099, 4106, 8193) answer 0
   for 4097, the Mode the lab gives (that 4097 is the still, as E143's, I); rec.c holds a 216-byte receive
   (`0x5050bbec`, through `0x5051869e` to the queue read `0x5004830d`, which loads "OlyQeRdCpu"; eight callers), the
   size REC's post sends; which caller is REC_FILE's is not read (?).
103. **The family's EXIF module and the shot's parameters** (2026-11-10, D on E122 unless tagged). The EXIF module's
   init (`0x5052b4d9`, `call; clr d0; ret`; one caller, `0x50186c73`) calls the template's init (`0x5052b4e2`: `mov
   0x618bb6b8,a0; call 0x5052c570`, then three stores and `ret`), which has no cache flush where E143's calls one; the
   template's copy follows it, `mov 0x618bb6b8,a1; mov -5520,d1; setlb; ...; lne; retf` (`0x5052b50b`: 22080 bytes; E118
   `0x50514558` 20084, E120 `0x504ed754` 20004). The EXIF set (`0x5052b51e` -> `0x5052cda4`) formats the dates `mov
   (8,sp),a2; mov (8,sp),a3; add 2313,a2; add 18404,a3; mov a2,a0; mov a3,a1; mov 0x4200,d0; call 0x5016841d`
   (`0x5052dcff`, one function from the entry: no return between, X) and copies them to +2333 and +1364 (`0x50002cb7`):
   the capture's time record at +18404 (E118 +18340, E120 +18284), a 16-bit add where E143's is 32-bit; the tag table's
   DateTime, DateTimeOriginal and CreateDate are these offsets and Make and Model +1480 and +1504 on the three (X;
   finding 93's table). The camera's clock setting `0x50167f55` ends `mov 10499,d0; movhu d0,(8,a2); ret` as E143's
   does, the one such end in each image (X), and the clock read follows it (`0x50167f73`, the port's place of E143's
   `0x5012b7cd`, X; E118 `0x501569b3`, E120 `0x5015274e`). X, a play session per body: the init leaves Make and Model in
   the template, 'OLYMPUS CORPORATION' and 'PEN-F' on E122, 'OLYMPUS IMAGING CORP.' and 'E-M5MarkII' on E118, 'OLYMPUS
   CORPORATION' and 'E-M10MarkII' on E120 (from the settings store as on E143, I; E118's Make is not a string of its
   main block, X); the clock set through the clock setting, the clock read gives it to the time record and the format
   `2026:11:08 12:34:56`. The EXIF set called natively on the copied block divides by zero (`div` at `0x50212ef5`, by a
   halfword read through a pointer on the stack, in TAKE's state; X), as E143's does (hle-gaps/4.8.md 4.8.10), so the lab
   formats the dates as it does and the exposure fields stay the template's. (Since 2026-12-27, finding 211: the divisor
   is the row count of IMG_PRECON's white-balance preset table; with that task's init run (H-RECPRECON) the set and
   TAKE's own fills run natively on the three bodies.)
104. **S2's file carries the firmware's Exif on the family** (2026-11-10, X: `test/test_storage.mjs` per body, 29 of 29
   checks on each; `src/lab/recheader.mjs`, `src/fw/models.mjs` exif_native, both gone since finding 146, rec_native in
   the latter's place). At the first picture H-EXIFINIT runs the EXIF module's init natively; at each picture S-EXIFPRM
   gives the shot's block (the template copied, the clock read and the dates formatted natively; no crop area or zoom
   ratio set, the header maker dividing by none of the block's zeros, X) and S-RECHDR the packet rec_jpeg_exec would
   hand its header maker (Mode 4097, pExifParam, Addr a lab buffer holding the lab's stream without its APP0 at +41984,
   the rest 0, I) and runs rec_jpeg_make_header natively; S-RECFILE writes the buffer's 41984 bytes and the stream as
   the file, through fileif as before. The file (`C:\DCIM\100OLYMP\P1010001.JPG`, its size 41984 plus the stream's):
   SOI, APP1 Exif of 41982 bytes, then the stream's tables at 41986 (its SOI as APP1's last 2 bytes, which the header
   maker leaves, X, where E143's XMP overwrites it); refs/exif.mjs reads IFD0's Make and Model as in finding 103
   (exiftool 13.55 reads the same on E122, X in review, with 8 warnings: 4 undefined values, the dates' odd offsets,
   zero thumbnail and preview lengths), ImageDescription 'OLYMPUS DIGITAL CAMERA', Software 'Version 0.0' (the release
   since 2026-12-24, from the .BIN's block tail, docs/hle-gaps/4.7.md 4.7.58), DateTime, DateTimeOriginal and CreateDate
   the clock's, Exif version `0230`, FlashPix `0100`, the maker notes 'OLYMPUS' (14072 bytes on E122, 13924 on E118,
   13832 on E120), IFD1 with its thumbnail slot of length 0; ExposureTime 0/100, FNumber 0/10, ISO 0, FocalLength 0/10
   and PixelXDimension 0, the template's, as the EXIF set does not run. (Since 2026-12-23 the first four are the plan's
   and the lens's, finding 175.) The file decodes (refs/jpeg.mjs) to the capture's block means. The header maker's
   return value is not used (d0 0 on E122, 0x1c on E118 and E120: not a status, I).
105. **The family's DCF steps are not run** (2026-11-10, D on E122 unless tagged; "as on E144" does not carry).
   REC_FILE's rec_file_record (`0x50510091`) makes the five requests in its own builders, at the port's places of E143's
   but the registration's: the open (`0x505162f8`, its block +2 drive, +4 `xxxOLYMP`, +16 the stamp, the fnode back at
   +24, code 0x32 by the synchronous send `0x5004c303`, E143's `0x5002e39d`), the entry (`0x50516667`, 0x66) and the
   registration (`0x5051679a`, 0x33) as E143's; but the reservation calls the file system's cluster allocation itself in
   REC's task (`0x50516481` -> `0x50566a01` -> `0x5056f91d`; the port's place of E143's, `0x505164cf`, is its twin with
   `0x50566a51`, called from `0x5051c8e3`), not FILECLBK's 0xf1, and the chain write posts the message {reply queue
   `(0x60041144)`, code 0x54, the block} asynchronously to the queue the open's send names (`(0x600410de)`, I:
   FILECLBK's) through rec_media.c's send (`0x50516530` -> `0x505186eb`; for the drive word 0x8010 a message 258 to
   another queue, `(0x6004117c)`, ?), its block in E143's layout (+6 drive, +8 cluster, +12 sector, +16 sectors, +20
   buffer, +28 mode, +32 cluster, +36 bytes) with the sectors by the drive's own form (`0x50568f79`: 512-byte sectors
   rounded up to whole 2048-byte units where `0x50582b63` answers non-zero). X on E122: S-RECFILE's DCF steps
   (src/lab/storage.mjs record(), E143's requests to FILECLBK, as on E144 and E148) with the family's clock read get the
   open's and the reservation's status 0 and the chain write's 0xe13, the one load of it in the file system's code,
   `0x5056baaf`, in a cluster chain's walk (I: the chain ends while sectors remain; not read further). So the family
   keeps S-RECFILE's fileif path, and the DCF database learns of the file at the next mount, as before. Next: the chain
   write's cluster chain against the reservation the family makes itself (its mode word +72 2, D), then a rule of the
   family's builders. (Superseded: findings 143 to 146 read the task and the builders by a rule and run REC_FILE
   natively on the three; S-RECFILE and S-RECHDR retire there.)
106. **The family's playback header load, and what stands for it** (2026-11-10; D after finding 92, X where tagged).
   With finding 104 the file holds what the play module's header parse requires: play_load_load_exif_header (E122
   `0x50ad901c`) reads the file's first bytes, at most 66560, which hold the whole 41986-byte APP1, and the EXIF
   module's JPEG parse (operation 1, E122 `0x5052a7d7`) needs SOI and an APP1 whose data opens `Exif\0` (X: the file's
   bytes 0, 2 and 6; the parse itself not run). None of it runs in the lab (finding 90's observation, not repeated with
   the new file), and S-PLAYSEQ answers getStillInfo from the lab's record of the capture (camapp.mjs still_record). The
   two now differ: INFO shows the record's exposure, ISO and focal length (`125`, `25mm`, finding 91), where the file's
   Exif holds the template's zeros (finding 104), so a native load would show other values until TAKE's EXIF set fills
   the block (I). (Since 2026-12-23 the file holds the capture's exposure and focal length, finding 175.) Running the
   load needs the play module's handle, play buffer and image record (finding 92), which the PLAY tasks and the
   component's start make.
108. **PLAY in the playback wizard OK opens, and the image type** (2026-11-10, `src/lab/camapp.mjs` S-PLAYCOMP's
   get_img_type and S-PLAYSEQ's getImageType, IMAGE_TYPE_STILL; answers finding 94's last open question and extends it:
   E143 and nine more bodies stopped too). The symptom (X, a session per body: start, S1, S2, PLAY, OK, PLAY): OK opens
   SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY with the frame unchanged, and PLAY there stops the GUI task (E122's task 149) at
   a jump to a low address, through `calls (a1)` after `mov (W),a0; mov (a0),a1; mov (N,a1),a1` with the current screen
   word W 0: E122 `0x00008010` at PLAY down (message 0x9010; the state's handler `0x50cbd271`, called by the state
   dispatcher at `0x50baaab9`, its `calls` at `0x50cbd292`, W `0x6161c024`, N 32; fault 3, mdr `0x50cbd294`), E130
   `0x0000801f` at PLAY down (`0x50d9f6bf`, `0x623b6c54`, 32), E143 `0x00000334` at PLAY up (0x9011; `0x5121f3b2`,
   `0x60375ba8`, 36); E118 and E120 hold the same handler (`calls` at `0x50c9ad4f` and `0x50a1abf9`, W `0x615f7dd0` and
   `0x615f65a4`, D). The target is the vtable slot read from address 0, so it differs by body: before the fix the same
   stop on E146 (`0x0000034c`, fault 7), E137, E142, E140, E125 and E145 (`0x00008940`), E133, E129 and E132
   (`0x0000801f`), 14 bodies with the family's three; OK opened nothing on E147, E144, E139, E134 and E148 (X). The
   candidates: (a) S-PLAYSEQ's finish of OK's request 286 (PlaySelect's single mode with a sub-area, its trace "pSubArea
   [TL:%d,%d].." at E143 `0x50b6e60a`, finished by its callback `0x50b6ea5c` as CBC_PLAY_SELECT / CBS_READY_SINGLE_MODE,
   50 / 67, D; the names from the {value, name} tables at `0x60dce0cc` and `0x60dcfb68`, D) bringing too little: ruled
   out, the post reaches the GUI, which moves from ID_ST_DRAWING to the wizard state and runs the state's entry handler
   (E143 `0x5121745e`) to its end (X: a call trace of OK); (b) the lab's PLAY coming before a screen the camera would
   have made by then: ruled out, the same trace shows the handler asking for no screen at all; (c) an answer the
   wizard's kind needs, verified. The entry handler takes the wizard kind, the u16 +12 of the wizard context
   (`0x60375bf8`; getter `0x51257b36`; the handler logs it as "[GUI App]:StWizardMenu_Entry - Disp_Play_Wizard (%d)"),
   into a jump table of 14 screens (`cmp 13`), each through the screen change (E143 `0x512552ec`, E130 `0x50de51ab`,
   E122 `0x50cf6ccd`; its three stores of the screen factory's result are finding 94's three writers); the kind was
   65535 (X), the context's reset value (`0x51257aa4`), so no screen was asked for, the screen change never ran (X) and
   W stayed 0. OK sets the kind in `0x510dbb29` from OlyApiPlayCommon's getImageType (its log at `0x6133146f`) through
   the table `0x613328b4` of {type, handler}: 0xf00, 0x200, 0x100 and 0x400 to the kind 6 or 12, 0x10 to 11 or 13, 1 to
   8 or 13, 4 to 7 or 13, 5 to 9 or 13, 8 and 9 to 10 or 13, 0xff as 1; 0 sets none (D; the same table on E122
   `0x60ddb940`, E118, E120 and E130, X). S-PLAYCOMP answered the component's get_img_type 0 and S-PLAYSEQ left the
   family's synchronous request 2 unanswered (its response's u16 +0, read at E122 `0x506aac2f`, D), so the type was 0: a
   lab defect, a stand-in's answer missing while that screen comes up. The value: E143's
   Cmp_PlayComponentBase::get_img_type (`0x50c465c5`) maps the media API's file type of the picture (`0x5040184d`, from
   the DCF fnode's kind at +88) through its table (`0x60e94248`): file type 1 to 1, 2 to 2, 3 to 4, 4 to 0xf00, 5 to 5,
   8 to 9, 9 to 8, 10 to 0x400, 14 to 0x10, the rest to 0 (D; E130's the same instructions, `0x5086004c`, X); the lab's
   pictures are the DCF database's file type 1 (X: S-CARD's image count is the count of type 1), so their type is 1. The
   family's play module's own mapping is not read (?); its GUI's table being E143's, 1 is taken there too (I), and it
   opens the same "JPEG" wizard (X). S-PLAYCOMP's get_img_type and S-PLAYSEQ's getImageType now answer 1 for a picture
   shown, 0 for none. After it (X): on the 14 bodies OK draws the wizard (E143 "JPEG" with one item, Rating; the
   family's "JPEG" with one item and Back / Set; why the other items, Erase among them, are not offered is not read, ?)
   and PLAY returns to the shooting screen; E147, E144, E139, E134 and E148 still opened nothing at OK, until
   2026-11-22: each held type-2 UI_IN keys pressed from the start (`0x120b` on all five), which the idle image now
   releases (`src/lab/play.mjs` TYPE2_KEYS, hle-gaps/4.7.md 4.7.8; with the key held again OK opens nothing, X on E147
   and E144). E143's and E146's playback frames are unchanged (their PLAY does not ask the type, X).
109. **The family's requests that read the response's first word** (2026-11-10, `src/lab/camapp.mjs` SYNC_ZERO; D on
   E122, the same request ids at E118 `0x506b9dd7`, `0x506b9df9`, `0x506b9c68`, `0x506b9cb1` and E120 `0x506669c6`,
   `0x506669e8`, `0x50666857`, `0x506668a0`). The family's GUI asks PlyCom, at PLAY, request 303 (u32 +0; isProtect by
   the order of PlayCommon's name table, erase 301, isReservePrint, isProtect, isRecording 304: I), isRecording 304 (u32
   +0, its trace "OlyHfwOpePlyCom::isRecording result:%d isValue:%d" at `0x6096dfe5`) and getShortMovieAlbumNo 501 (u16
   +0, `0x6096df6d`), and at OK getSelectPicNumber 306 (u16 +0, `0x6096df0c`) (X, before and after the type was
   answered). S-PLAYSEQ answered none of them: each read the response's +0, which no answer had written before, 0, and
   which getImageType's answer now leaves at 1, so each read 1 (X): PLAY drew a protect key, a sound mark and an album
   mark with 1 (I: the three by their look), and OK's kind function took 306's 1 for a selection and opened nothing
   (E122 `0x50bc3b99..0x50bc3bb3`: with a selection, and the settings 2059 and 2040 not 1, no wizard, D). They are
   answered 0 now, as S-PLAYCOMP answers the component's (not protected, not recording, nothing selected, no album; I
   for a picture the lab took), and PLAY's frame is the one it drew before the type was answered (X: E122's composite,
   the same digest). Any other synchronous request S-PLAYSEQ does not answer is now logged as not answered (X: 285 at OK
   on E143, E146, E130 and the family, 241 and 334 at UP in playback) and still reads what the last answer left: open.
   (2026-12-24, hle-gaps/4.8.md 4.8.49: 285 and the wizard's 290, 298, 299, 385, 458 and 460 are answered, 383 is
   refused by name.) 285 is sent by OlyHfwOpePlySel::start (E143 `0x50b6e4ba`, after its trace) and 241 by
   OlyHfwOpePlySnd::setVolume (`0x50b7168f`, after its error traces), D; 334 by OlyHfwOpePlySfr::getFocusPosition (its
   trace, D). A session names every such request since `docs/hle-gaps/4.8.md` 4.8.47 (`play_unanswered`).
110. **Erase: the requests, and S-PLAYSEQ's refusal** (2026-11-10, `src/lab/camapp.mjs` ERASE_REQUESTS and SYNC_ERASE;
   corrects S-PLAYSEQ's text and finding 94's reading of E130's request 21, D unless tagged).
   PlaySingleFrame::eraseCurrent sends the asynchronous request 21 (E143 `0x50b6fa6d`, after its trace
   "OlyHfwPlaySingleFrameOperation::eraseCurrent#"; E122 `0x50733116`, E118 `0x50742bc3`, E120 `0x506ef09d`, E130
   `0x50793ad0`, E144 `0x508ef872`, E146 `0x50b7c852`); PlyCom::erase sends 301 (finding 94's sites, and E118
   `0x506b978a`, E120 `0x50666379`, E144 `0x5084d6f4`, E146 `0x50ad8284`), PlaySelect::eraseCurrent 510 (E143
   `0x50b6f254`). Their siblings (2026-11-10 review): OlyHfwOpePlyLightBox::eraseCurrent sends 395 and ::erase 396 (E143
   `0x50b6cc90`, `0x50b6cbfb`), OlyHfwOpePlyIxp::eraseAlbum 497 on E122, E118, E120, E142, E140, E130, E133, E137 and
   E125 (E122 `0x5072e778`; on the other ten it returns 0xf0000001 without a request), and OlyHfwOpePlyRec::erase the
   synchronous 265 (E143 `0x50b6e106`; PlayRecord::erase, the picture's sound record by the name, I); PlaySingleFrame's
   eraseAll and eraseEvent traces are not referenced. Each of these ids is the same on the 19 bodies (by each
   function's trace, D) and sent from that one site alone on E143 and E122 (D: every request id set there). The
   single-frame callback (`0x50b7118d`) takes 21 at kind 3 (a progress, I) and at kind 2 calls `0x50ad37d4` on its a1
   and posts CBC_PLAY_SINGLE_FRAME / CBS_ERASE_CURRENT (27 / 32); 23 it posts as CBS_ERASE_ALL
   (31; the sender of 23 not found, ?); PlaySelect's callback (`0x50b6ea5c`) finishes 510 as CBC_PLAY_SELECT /
   CBS_ERASE_CURRENT (50 / 32). On the camera the component erases in its state machine
   (Cmp_PlayComponentBase::state_erase_current, CmpPls_PlaySingleComponent::erase_current_start_enter,
   app_play_idle_erase, which calls app_select_execute `0x50c33967` with `0x02000089`; by their traces), and the file
   module's DCF edit names its object deletes DCFED_OBJ_DEL, DCFED_OBJ_DEL_OPT and DCFED_OBJ_DEL_PART (strings at
   `0x60a1447a..`); which request the component sends for it, with which block and to which queue, and how the
   database's count follows, is not read (?). The request 21 finding 94 saw E130's Delete, UP and OK send and S-PLAYSEQ
   finish with result 0, then request 8 and the picture kept, was eraseCurrent's (X: the execute called from
   `0x50793b05`): the silent success S-PLAYSEQ's text and finding 94 foresaw for 301 had already happened there.
   S-PLAYSEQ now refuses 21, 23, 301, 510, 395, 396 and 497 at their execute and 265 at its request, with a
   FirmwareError naming the request and its caller (X for 21 on E130, E142, E140 and E133: the session stops at OK with
   the refusal, both files on the card by refs/volume.mjs; golden's, modelcheck's and test_playinfo's sessions send
   none of the others, X). The play
   requests that write a file (the edits' saves, OlyHfwOpeEdtRaw::save 284 and OlyHfwOpeEdtRsz::save 120 among them by
   their traces, I) are still finished as every request is, with nothing written (camapp.mjs play_finish): not erase,
   open. The native erase this round asked for (two pictures, one erased in playback, the count, the remaining picture
   and the file gone from the card, the last erased to No Picture) is not done: it needs the DCF edit's object delete
   read and sent as the component sends it, then the play module's notification, on each body by a rule.
   (2026-11-11: findings 137 to 140 read that path and perform eraseCurrent natively on eleven bodies; finding 141
   refuses the edits' saves.)
111. **Who opens the erase dialog** (2026-11-10, X: Delete in playback with one picture on each of the 19 bodies; D on
   E143). Delete opens SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY with the erase dialog (the screen change with screen 143,
   E130's call from `0x50d9d53b`) on E142, E140, E130 and E133, and changes nothing on E143, E146, E147, E144, E139,
   E134, E137, E125, E148 and the E118 family; E145's, E129's and E132's UI_IN tables hold no Delete key (0x0084), which
   the player refuses as not wired. E143's Delete handler (`0x510d7773`) asks getSelectPicNumber twice (vt +144, through
   S-PLAYCOMP's getSelectPicNumberSpecifyMedia, 0), then canExecute(MODE_ERASE), the property 3238 (its log at
   `0x61330314`), and isProtect (vt +56, its log at `0x61330338`), and opens the dialog (`0x510d783e`) only where one of
   the two is 1; the lab reads the property as 0 (X). Who sets 3238 on the camera is not read (?). The family's Delete
   reaches its GUI (X: it asks 306 and 303 at the press), so finding 94's "the family's [code] is not read" does not
   hold: the player sends the code the family's own UI_IN tables give the key (`src/lab/play.mjs` apply_uiin_layout, X);
   what keeps the dialog shut there is not read (?; it opens since the family's REC_FILE runs natively, finding 138).
   (2026-11-11, corrected by finding 138: 3238 is the erase mode's row in the restriction table, and on E143 the
   lab's media status, NO_MOUNT, restricted it; with the status OK E146, E147, E144, E148, E139, E134, E137 and E125
   open the dialog too.)
112. **Coverage of the wizard and of the erase's refusal** (2026-11-10, `test/test_playinfo.mjs`). Between LEFT and
   INFO: OK (the wizard's state and a changed frame, or on OK_OPENS_NOTHING's bodies (five then, none since 2026-11-22,
   finding 108) the state and the frame kept, held strictly), PLAY (the shooting screen) and PLAY again (the newest
   picture with PLAY's frame); at the end, on ERASE_DIALOG's four bodies, Delete (the dialog's state), UP, OK (the
   refusal of request 21) and both files on the card. X: 17 checks pass on twelve bodies, 18 on the family, 20 on E142,
   E140, E130 and E133, 338 in all; with the camapp.mjs before these findings the new steps stop E122, E130 and E143 at
   PLAY in the wizard. (2026-11-11: finding 142 has the erase's coverage.)
113. **What the application does with touch on the EVF** (2026-11-10, D on E122 and E144 unless tagged; the camera
   application's touch module, SubAppMdlTouchPanel, by its traces). Its action (`actionTouchPanel`, E122 `0x50b80365`)
   and its display change (`DispalyChangeTouchPanel`, `0x50b80b53`, called at `0x50b75eb1`) read the display state
   (`0x50b7637d`). On 2 and 3 (the monitor's, I) its TFT judge (`0x50b807e0`: the module enabled, getSettingUser(426) 1,
   setting 285 0) starts the panel with every gesture flag but FLICK, 0x1f1 (`0x50b801f4`, `0x50b8025b`: the open
   through HFW's touch init) or ends it (`0x50b802d1`: the close). On 6, the built-in EVF (finding 36), its EVF judge
   (`0x50b8083b`: the module enabled, settings 284, 38 and 15130 and two state reads, not read further) passing, starts
   it again as the "EVF touch pad" (the display change ends it first) (`0x50b80a38`, "activated EVF Touch Pad"): the
   driver's control area on (its area set `0x5030bda9` with mode 1 over x 0..719, y 0..479 on E122, `0x50b80aa6`; over x
   290..719 on E120 and the E144 family, E144 `0x50cedd96`), the gesture flags by its argument (0x1f1 again, through
   HFW's mask builder `0x5073a6fb`, where the argument is 1; DCLICK alone, 0x40, where it is 0), then the start; where
   the judge or the pad's own check fails (E122: a check of id 867 through another settings object and getSetting(426)
   1; E144: of 1417; what that check reads is not read) it ends the pad (`0x50b80b00`: area mode 0, the module's state
   ended). The argument is a store value: E122's id 867 at the action (`0x50b803c3`), 1109 at other states
   (`0x50b7bc6e`); 0 on E144 in the lab's default session (X: the mask 0x40). E118's module has no EVF branch: its
   action (`0x50b75a42`) starts the panel on its judge (`0x50b75e24`, E122's TFT judge, display state 2 or 3) and ends
   it otherwise (`0x50b759ae`), and its image holds no "EVF Touch Pad" trace and no area set (X, a string scan and a
   scan for the area's clamp), so the E-M5 II's panel is closed while its EVF shows (X, finding 116).
114. **H-TPSTART is the application's start's** (2026-11-10, X: observers on the driver's open, close and mask set in a
   TFT session per body; corrects finding 89's sentence on E143). The camera application's start ends the panel (the
   driver's close), starts it through HFW's touch init, which opens it with HFW's callback, and the GUI sets the mask
   per screen on E143 too: the close `0x501e4139`, the init `0x50b76d47` and the open, which returns 0, at 2756.2 and
   again at 2771.3 ms of lab time (finding 89 had "E143's `camapp 1` runs no such start"). H-TPSTART's open and mask at
   the bring-up are overwritten before any input on every body that runs the start. The lab now leaves H-TPSTART out
   where H-TPINIT runs before the display open (`src/lab/play.mjs` touch_bring_up, fact touch_int: the E144 and E118
   families; the player's stand-in list drops it there): without it each of the 13 bodies' starts opens the panel once
   with HFW's callback (E122 at 615.4 ms, E118 and E120 651.6, E144 2830.1, E134 416.4) and the TFT shooting screen's
   mask is the GUI's (0x11f1; E118's 0x1f1, set by its GUI at 6757.6 ms), and `test/test_touch.mjs` passes the TFT taps
   on all 13 as before. With H-TPSTART put back at the bring-up's end (an experiment, not committed) the TFT sessions of
   E118, E122 and E144 give the same masks, frames and gestures at the same lab times through two taps on the touch
   mode icon. E143, E146 and E147 keep it: golden records E143's sessions with it, and its removal there is not tried.
115. **The GUI's gesture mask on the EVF, and the AF Targeting Pad** (2026-11-10, D unless tagged; `test/test_touch.mjs`
   EVF_PAD). The GUI's gesture set for a screen (E122 `0x50d0e9bb`, nine callers; E144 `0x50f32327`) returns unless a
   setting reads 1 (E122's 426), sets every flag and, where HFW's output state is 5 (the EVF, I; X: the EVF sessions
   take that branch), reads one store id: with 1 it traces "[GuiTouch] Set EVF Touch To ON" and passes every gesture but
   FLICK (0x1f1), otherwise "... OFF" and its build's mask: 0 on E122, SLIDE and DCLICK (0x140) on E120, E137 and E130,
   DCLICK (0x40) on E144, E148, E139, E134, E140 and E125 (the flags stored after each trace's load, X: a scan of the
   ten); on another output it copies the screen's own eight flags. The id is E143's 1415, the menu's row "AF Targeting
   Pad" (tab id 3, page 218, values 0 and 1, by its menu data); at the same place E120 867, E122 1109, E144 and E134
   1417, E148 1453, E139 1416, E137 1418, E140 1427, E125 1425, E130 1426 (I: each its build's AF Targeting Pad). The
   GUI's double tap on the EVF (E122 `0x50d011cd`, "[GuiTouch] ActivateEVFTouchPad"; E144 `0x50f22bb8`) acts only with
   that id at 1 and then toggles a second one (E122 867, E144 858). In the lab's store every pad id reads 0 (X,
   S-PERSIST's 'before' in finding 116), the setting's Off.
116. **Taps with the EVF active** (2026-11-10, X: play sessions started on the EVF, `test/test_touch.mjs` evfSession).
   E118: no report is read and HFW sees nothing (its panel closed, finding 113; the same with H-TPSTART's open put
   back at the bring-up, an experiment). The ten others, the pad off: the start
   leaves the GUI's OFF mask of finding 115 (on E122 at the GUI's set at 6907.5 ms, after the application's 0x1f1), a
   tap at 360, 240 is read (two reports) and HFW sees no gesture. With the pad's id set to 1 before the GUI exists
   (S-PERSIST's seed through the firmware's property set, 0 -> 1), the mask is 0x1f1 and the tap reaches HFW as PRESS at
   the pixel and CLICK, and on E120 and the E144 family a tap at 40, 333, left of the pad's area, reaches nothing.
   E120's first tap inside the pad ends as LIFTOFF at 0, 0, at any pixel and after a 5 s wait as well, and each later
   one as CLICK: its driver's area-on derivation (E120 `0x502da6bd`, the down `0x502da6eb`, the end `0x502da73e`)
   takes the first tap's down but finds no end for its point at the up (observers), where a later tap's up is an end
   with the press 2 us before; why the first is not seen is not read. No tap changes the frame or the GUI's state
   (the pad's AF target moves with a slide, I: "[GuiTouch] Evf_Touch_Pad_Slide" `0x50d012e2`; not tried). On E122 with
   the pad on a second tap within 800 ms is a DCLICK, and the GUI's double tap ran twice for its one post (id 867
   1 -> 0 -> 1): two passes of the GUI's touch action, each taking action 0x13 to its dispatch `0x50d01984` and 1 back
   from the handler, the other dispatch `0x50d0e84e` not running (observers); why two passes is not read. Checks with
   the TFT's: 16 on E118, 27 on E120 and E144, 26 on E122, 23 on E148, E139, E134, E137, E140, E125 and E130, all pass.
117. **E118's download and the controller's version** (2026-11-10, D unless tagged; answers finding 86's "?" in part).
   The download (op 7, `0x502e4bec`) clears the INT word, writes `30` and `10` to slave `0x48` and then 24496 bytes from
   the image itself (run-time `0x603f1f85`, beside the driver's "prm_calib_data", "read_calib_data" and
   "tp_drv_adjust_jd_a/b" traces). The version read (`0x502e4b94`) keeps b0 << 8 | b1 of `0x1c14` and logs "not
   available" outside 0x3000, 0x9e00, 0xc400 and 0xd700, and both of the list's checks take 0xc400 alone: before the
   download it skips the download (entry 1), after it it goes on to the calibration (entry 12), any other value taking
   the list past the calibration (entry 16). The program the download sends sets that value itself (D, the blob read as
   Thumb code, its addresses the program's with the blob's offset 9 at 0; unless tagged). The blob is a Cortex-M
   program by the vector table at its offset 9 (initial SP 0x10007da0, reset 0x00005ec1), after `48`, a length 0x5fa8
   and four more bytes. Its reset `0x5ec0` runs `0x33c8`, whose first call `0x2ee8` calls `0x38b4`, which gives the
   register file's banks their RAM (`0x45c0`: bank, base, size; bank 7 0xa4 bytes) and sets bank 7's bytes, among them
   `movs r2,#0xc4; strh r2,[r4,#0x14]` (`0x39d8`), c4 00 at offset 0x14, and 10 at offset 3. The slave's receive and
   send handlers (`0x4696`, `0x46ca`) take the first two bytes as the register address, the high first, and write or
   read the bytes after it through `0x45d8` and `0x45fe`, which take bank = address >> 10 and offset = address & 0x3ff
   (that they run on the controller's I2C interrupts is I): bank 7 is `0x1c00..0x1ca3`, so the program answers c4 00 at
   `0x1c14`, which E118's read keeps as 0xc400, and its `0x1c03` holds the 10 the list writes there. The host's writes
   leave `0x1c14` alone (op 9's ten registers `0x1c0b` .. `0x1c3f`, X: the lab's I2C log; `0x1c00`, `0x1c03` and
   `0x1400`, finding 85). So 0xc400 is the version of the controller firmware this build ships, the value both of the
   list's checks take, and S-TPREG's c4 00 is a controller that runs it; the blob holds no 0xc400 literal (its one
   `00 c4` pair lies in its code, X). What a controller without that program answers before any download is ?, which
   only a read of the register on a camera settles. The 117 bytes at `0x1400`
   (op 8 with 0, on the no-download path alone) are the record of id 36049 (`0x50055b7c`, a table indexed by id >> 4):
   in the lab the record is found (E118 `0x61b121fc`) and its 117 bytes are 0 (X); what fills it on a camera is not read
   (the panel's adjustment data, I).
118. **The E144 family's REC version: REC_FILE on its queue alone** (2026-11-10, `src/fw/facts.mjs` recFileQueue, fact
   `rec_file`, `docs/hle-gaps/4.8.md` 4.8.10; D on E144 unless tagged; finding 83's stop). REC_FILE (task 31,
   `0x503f5dc0`) receives REC's packet of 300 bytes from its queue (the word `0x60041864`, id 73) through REC's
   receive wrapper (`0x503f1206`: the kernel's receive with "rec.c", no timeout), with no event flag and no bind. For
   each packet its loop calls a trace, rec_file_start_process (`0x503f73c2`), where NoRecord (+282) is 1 the buffers'
   free (`0x503f5f3f`), else rec_file_destination_record (`0x503f6bb9`: RecordDevice bit 0 to rec_make_file
   `0x503f5e47`, rec_file_record `0x503f5fbb`), whose status it keeps (`mov d0,d2` at `0x503f5e05`, the lab's
   handled), rec_file_finish_process (`0x503f74a1`) and with Free (+286) the reply (`0x503f1192`); a status of 8064 to
   8191 ends the loop. The packet dump (`0x503f8314`) names every field in the packet, the image's address and size
   too (no image record, unlike E146's): pExifParam +28, HandleTarget +116, BuffAddr1 / BuffSize1 +136 / +140,
   HeaderSize +176, Addr / Size +180 / +184, Status +192, Mode +194, Media +198, Media2 +200, RecordDevice +202,
   ImgAspect +283, Free +286, FileType +298 (+296 on E134, E137 and E125). REC_IMAGE's rec_make_image_finish
   (`0x503f8c55`) posts a still's packet to REC_FILE's queue itself (`0x503f8da9`: Mode 4097 by its table
   `0x605791a4`, Status not 40662 and the shot's record's +28600 not 5) with "REC post_msg" (`0x503f1256`, 300 bytes),
   where E143's goes through REC's ring (`docs/hle-gaps/4.3a.md` 4.3.3): S-RECIMAGE's post is the camera's route here. The
   other seven run the same loop as task 30 or 31; E139, E134 and E125 (the double-slot bodies) first call
   `0x503f2402` (E139's) with a 92-byte record of the task's stack (sp + 304) and, where its +88 is 1,
   rec_make_file_DoubleSlot (`0x503f3e0c`) in the destination record's place (I: the second slot's record); E137, E142
   and E140 call rec_make_file there directly. REC's module init is the function that ends `mov 8191,d0; ret` right
   before REC_MAIN's task, which holds the "rec_main" trace (E144 `0x503f0fa9` before `0x503f1010`; E143's
   `0x50539665` before `0x505396d1`), and binds one queue, to REC_MAIN's flag (E144 `0x60041868` to `0x60041726`, as
   E143's binds `0x60043252` to `0x600430fe`); E143's bind of REC_FILE's queue (`0x5053f189`) has no counterpart.
119. **The family's header maker and EXIF module** (2026-11-10; D on E144 unless tagged). rec_jpeg_exec
   (`0x503ff3e3`) takes the file's buffer from REC's pool 3 (`0x50401673`) into Addr, runs rec_jpeg_make_image
   (`0x503ff598`), frees a work area (`0x50401965`) and, with Status 0, runs rec_jpeg_make_header (`0x503ff64c`); no
   header area is cleared through the image engine before the encode (E143's `0x5054c982` has no counterpart), so
   S-JPEGENC stands in for the encode alone. The header maker sets HeaderSize 41984 (`0x503fff59`) and writes SOI,
   APP1 `Exif` (its length 41982 less `0x5030c51b`'s, the serializer `0x5030b3d4`) and after it `0x5030c4d4`'s part;
   it divides by the shot's crop area at +31550 ({x, y, xden, yden}, `0x503ffa31`, `0x503ffa6e`; rec_raw_make_header
   by +31558, `0x50405d8c`), which S-EXIFPRM sets to {0, 0, 1, 1} as on E143 (X: with it 0 the header maker faulted
   at `0x503ffa82`, the divide). The EXIF module's init (`0x5030b384`, its inner `0x5030b38d` loading the template
   `0x620eb760`) flushes no cache; TAKE's copy (`0x5030b3b9`) copies 31700 bytes; the EXIF set's date formatting
   (`0x5030dc6a`) takes the time record at +28508 with the format `0x4200` into DateTimeOriginal +4089, copied to
   CreateDate +4109 and DateTime +1364, in a 16-bit form of E143's add; E137 and E125 add the time to a3, E142, E140
   and E130 to d0 kept at (12,sp) (E137 `0x502fcdfe`, E142 `0x502e26c3`; X, a scan of the three forms: one hit per
   image). By body (X, the rule): the template 31708 bytes on E148, 29068 on E139 and E134, 27928 on E137, 27620 on
   E125, 27332 on E142, 26956 on E140; the time record +28516, +25868, +25868, +24728, +23984, +23832, +23824;
   DateTimeOriginal +4089 on E148, +1785 on the six others (CreateDate +1805); DigitalZoomRatio +4224 on E144 and E148,
   +1920, and +1900 on E125; Make +1480 and Model +1504 on all; the crop areas E148 +31558 / +31566, E139 and E134
   +28910 / +28918, E137 +27778 / +27786, E125 +27462 / +27470, E142 +27180 and E140 +26804 (no RAW header's area: their
   rec_raw_make_header holds no such divide).
120. **The family's file contexts and the camera's clock, by form** (2026-11-10; D unless tagged). E144's
   rec_file_record fills one file context of E143's 92-byte layout (`0x62127124`, `0x503f6041..0x503f60b6`: +8 the
   DCF block, +12 and +32 the chain write's and the entry's blocks (I: E142's fill sizes them 116 and 96), +40
   pExifParam, +44 the time record, +48 HeaderSize, +52 the size, +76 Media, +78 the type, +80 FileType; X: the fnode
   at +36 and the stamp in the DCF block read through it give the card's file) and records through it with the
   whole-file recorder's own builders (the open `0x50400188`, the reservation `0x50400368`, the chain write
   `0x504003f8`, the entry `0x50400556`, the registration `0x504006d5`, finding 71). E139, E134 and E125 pick one of
   two by Media as E143 does (E139 `0x503f4a61`: `0x62165420`, `0x6216547c`); E142 and E140 load theirs into a2 for
   the context fill `0x503c4340` (E142's: `0x622930f4`, its entry block one of 96 bytes). Where there is one, the rule
   takes the one data address rec_file_record loads into an address register whose +52 and +78 it also stores to by
   address (E144 `0x503f6083` and `0x503f6093`, E142 `0x503c491f` and `0x503c4919`; the same on E148, E137 and E140,
   X: a scan). The camera's clock setting is the one function of each of the 19 images that ends `mov
   10499,d0; movhu d0,(8,a2); ret` (E144 `0x500f022e`), and its clock read the function right after it (E144
   `0x500f024e`), the port's place of E143's `0x5012b7cd` on all 19 (X, a scan): the rule reads both there, where
   recFile took the read from the recorder (fact `recorder`, read on E144 and E148 only). It is also the clock read
   the 96-byte recorder calls on the eleven images that hold one (finding 122; X, a scan of its third call).
121. **REC_FILE natively on eight E144-family bodies** (2026-11-10, X: `test/test_storage.mjs --session` per body,
   32 checks each; refs/exif.mjs and exiftool). With the clock set through each body's clock setting (2026-11-08
   12:34:56) S2 gives `C:\DCIM\100OMSYS\PB080001.JPG` on E144 and E148 and `C:\DCIM\100OLYMP\PB080001.JPG` on E139,
   E134, E137, E142, E140 and E125: 62,857 bytes, 41,984 of the firmware's header, then the lab's stream after its
   SOI, from cluster 5. Its Exif: on E144 and E148 Make `OM Digital Solutions`, Model `OM-5` and `OM-5MarkII`, Exif
   version 0231 and 0300, the maker notes `OM SYSTEM` (19,636 and 19,644 bytes, CameraType2 the Model) and an XMP
   segment after the Exif (`0a 00` past HeaderSize, as E143's); on the six others Make `OLYMPUS CORPORATION`, Model
   `E-M1MarkIII`, `E-M1X`, `E-M5MarkIII`, `E-P7`, `E-M10MarkIV` and `E-M1MarkII`, Exif version 0231 (0230 on E125),
   the maker notes `OLYMPUS` (CameraID `OLYMPUS DIGITAL CAMERA`, 16,996 to 19,164 bytes) and no XMP, the Exif segment
   then reaching 2 bytes past HeaderSize; on all eight the three dates the clock's and IFD1's thumbnail of length 0,
   read by exiftool without a warning. The firmware's image count is 1 and its fnode 1 the file in the same session
   (S-CARD's count and list retired there, `src/lab/camapp.mjs` dcf_db), and the next session's numbering mount gives
   file 2. Around S2 E144 and E139 log E143's REC warnings (`0x0d090002`, `0x1e01500e`, `0x1e001001`, `0x1e01500d`
   twice). `test/test_playinfo.mjs` (two pictures, RIGHT, LEFT, INFO's three views) passes on all eight, 14 checks
   each. The rule reads none on E130, E145, E133, E129 and E132 (finding 123) nor on the E118 family, whose loop has
   the form but whose table names no "REC post_msg" function (the post's `0x1002` trace's code names the name before
   it, X).
122. **A correction to finding 71, and REC's trace table** (2026-11-10). Finding 71's recorder is one form of two: the
   whole-file recorder with blocks of 64, 96 and 116 bytes (the second the directory entry's) is on E139, E134, E137,
   E125, E142, E140, E130, E145, E133, E129 and E132 (X, a scan; E139 `0x515be1ab`, its clock read `0x500f0d89` and
   builders `0x503fede6` ..), none on the E118 family, so finding 71's "none on the other 14 images" holds for the
   100-byte form only. E139's builders are E144's instruction for instruction (D, but for data addresses and the folder
   name's `LYMP`) except the entry's block, which lacks E144's word at +28: the stamps at +28 and +32, the first cluster
   +36, the attribute +42, the folder's entry place +80 (`0x503ff344` against `0x50400556`, the place's copy
   `0x5062a1bc` against `0x506682e2`); E134's, E137's and E125's are E139's but for their error traces' line numbers (X,
   a diff); those of E142, E140, E130, E145, E133, E129 and E132 differ (not read). The rule `recorder` keeps the
   100-byte form, so S-RECFILE's DCF steps are not extended to them. REC's trace table is on all 19 images (X);
   recFile's read of it, which wants a NUL before its head string, misses E134's, E137's and E125's, where a word
   precedes it (E134 `0x6055d190`), and recFileQueue reads it there.
123. **What is left of the family's REC** (2026-11-10; D unless tagged). E130, E145, E133, E129 and E132: REC_FILE's
   task inlines its start and finish processes (E130 `0x503d9350`, both traces in its loop, `0x503d9382` and
   `0x503d942f`), and E130 holds no "pExifParam " dump string (X); they keep S-RECFILE through fileif (no rec_native,
   which test_facts leaves to each body, E142 giving it), their 96-byte recorder's builders not read (finding 122). On
   the eight: REC_IMAGE's own task (the post of rec_make_image_finish read, finding 118), the shooting values in Exif
   (S-EXIFPRM leaves the template's; the thumbnail since 2026-12-24, finding 178), RAW files (refused by name,
   finding 178) and the second slot, the shot's DCF checkout (`0x1e001001`, the HLS media check-in). Since 2026-11-11
   E130, E133 and E129 run REC_FILE natively by a rule of their own, E130's builders read (findings 131 to 135); E132
   and E145 are finding 136.
124. **The E118 family's Format runs in its application** (2026-11-10, `src/fw/facts.mjs` mediaHls, `src/lab/media.mjs`;
   D at E122's addresses unless tagged). The menu path on the family (X, frames on E122, E118 and E120): MENU opens
   Shooting Menu 1, whose first row is Card Setup; RIGHT enters the page and OK opens it, which offers All Erase and
   Format while the card holds a picture and the Format confirm alone (Yes, No, the cursor on No) on an empty card. Yes
   runs OlyHfwOpeMdaCtrl's format sender (`0x506a6c5e`, of the opening and callback id 16 of E143's TRA 1511 sender
   `0x50ac937f`), which starts the media control itself (`0x506a819b`, X: d0 the command, 1, d1 the media, 0) where
   E143's sends the HLS function component a transaction: no transaction runs at Yes (X: S-TRAACK's log), so the
   family's CmpCst_Function has no part in it. The start sees the media status's bit 7 (`0x502d0c73`), calls the
   command's API through its dispatcher `0x506a836c` (commands 1 to 5; 1, api_media's format `0x502d0a63`, API
   `0xe0005`, which posts FILECLBK `{6, token, 0x34, block}` as E143's `0x503f0820` does) and registers a process of 44
   bytes (OlyHfwOpeMdaCtrlProcessEvFw, ctor `0x506a7c09`) with OlyHfwEventManager (`0x5069a761`). The process's handler
   (`0x506a7d08`) takes the file module's progress `0x04020011` (the callback (16, 3, percent) through getMediaProgress
   `0x502d0b04`) and the API's reply as an event whose code's upper half is the token's, d1 the status, in the
   application's event manager natively. X on E122: the card formatted (4,198 SD writes), FILECLBK's reply status 0 for
   token `0xf0040000`, the handler's event `0xf0040000`, the bar full. During the format FILECLBK slept 500 ms once
   where logsec's mount path finds UI_IN's last code `0x1506` (`0x50562b6b` -> `0x5057b8b1(500)`; E143's 740 ms at
   `0x508ac202`, hle-gaps/4.8.md 4.8.3).
125. **The end goes to the camera base, whose thread does not run (S-MDAEND)** (2026-11-10, D unless tagged). On the
   reply the handler sends the progress at 100, then two requests to the camera base through `0x5073c573`, which gens
   them (OMReactive's gen `0x5092fe44`) to the inner reactive of StateTransitionFactory's singleton (`0x61602c58`):
   12986 (+32 1; its closure has no function) and 12965 (+32 0, +36 1), whose closure (+28; ctor `0x506d164f`, 28 bytes:
   +12 the argument, +16 the function; vt[0] `0x506d1691` calls the function with the argument when it is not 0) holds
   `0x506a7c9e` and the result callback (16, 72, 0) (`0x5069825a`, X). `0x506a7c9e` posts the callback (`0x50697e5b`,
   `0x50697f12`) and calls `0x5073c0e3(15, 0)`, whose (15, 1) the start made (I: a lock of the media control). The
   reactive is the camera base (I: its vtable sits among Cab_CameraBase.cpp's strings, "standbyState",
   "shootModeState"); a handler that tests for 12965 (`0x5083a076`, whose class is not read) passes the closure on
   (`0x50910c21`) with a request of its own, a 40-byte event (`0x507713b0`) to its +236, not read (?). It runs on the
   OXF main thread (HIGHLEVEL_MAIN, task 64, `0x50693849`), dormant in the default session (X: state 0x10), so neither
   event was handled (X: the reactive's handleEvent `0x509116dc` never ran) and the application stayed at Busy with the
   bar full over the formatted card, on all three (X). In a default session one other event goes there, 11827 at PLAY's
   return (X), unhandled as well. S-MDAEND stands in for the camera base's part: at the handler's sends (the rule's
   sites) it records the event and, after the step, runs the DCF numbering mount (the next file number, I as
   S-MDACTRL's) and the closure through its own vt[0], natively; the events stay in the camera base's queue. X: the
   application leaves Busy for the shooting screen, 1470 shots and `00:37:19` on E122's fresh card. That the camera base
   calls the closure once its request is done is I; where the family returns after a Format on the camera is ? (E143
   returns to the menu). Any command but the format, or the handler's other path (another command's end or an error,
   `0x506a8101`), stops the session.
126. **The card out and in on the family (S-MEDIA)** (2026-11-10, D unless tagged). The family's application has E143's
   receiving side: OlyHfwReception (its singleton creator `0x506d0e75`, vtable slot 2 synchronous in E143's form), the
   media manager's mount notification (E143's 711, the family's id 13596, ctor `0x506a670d`, 40 bytes, sent by
   CapMed_MediaManager with the states 8, 4 and 2 at `0x5076f37d`, `0x5076f429` and `0x5076f491`), the HLS mount state's
   getter and setter by media kind (4 the SD card, 1, and 32 where E143 has 8), the card switch `0x1506`, which the file
   layer registers with UI_IN (`0x50562ce6`) and the SD driver asks UI_IN's level getter for (`0x50582a1d` ->
   `0x50177e44`, the port's place of E143's `0x5014c015`); one slot. S-MEDIA runs unchanged at these. X on E122: out,
   the firmware's own no-card state, "No Card" with the card icon struck through and the count 0 and `00:00:00` in
   orange (E143 draws no such screen, hle-gaps/4.8.md 4.8.3), the drive status 1, and the SD driver's supply request {32, 255,
   1} answered by S-SDPOWER; in, {32, 255, 1} and {32, 0, 1} (what 0 and 255 select is ?, hle-gaps/4.8.md 4.8.4), the mount
   after 275 ms of lab time, 1470 and `00:37:19` back (the frames; finding 128 has the checks). The player's card input
   had stopped before (a TypeError): its lookup of the switch's control row read the UI_IN code of each fwswitch row,
   and a row a body's tables do not wire has none (`src/lab/play.mjs` card_input; fixed). That this is E147's "control
   row without a UI_IN code" (hle-gaps/4.8.md 4.8.7) is I; E147 was not tried again.
127. **The rule and its reach** (2026-11-10, `src/fw/facts.mjs` mediaHls, fact `media`; `test/test_facts.mjs`
   MEDIA_FOUND). The rule starts at the process's handler and reads each part by its form (the comment at the rule has
   them): the handler's sends and start, the reception's creator and synchronous slot, operator new, the mount
   notification (of two constructors of its form after the media manager's allocations, the one sent the states 2, 4 and
   8; the other is id 5627, X), the mount state's getter and setter (of three getters of the form, the one whose words
   the setter writes, X) and the switch code with UI_IN's level getter. E122's values are the ones found by hand and run
   above (X); E118's and E120's the rule's, run in their sessions (finding 128). The class is held by 15 of the 19
   images, not by the E143 family and E148 (X): the E144 family's application holds the same media control process,
   which corrects the reading that it has a function component of its own (ROADMAP); the rule reads every part on E118,
   E120, E122 and E145 only, and gives no fact elsewhere (X: the E144 family's start and mount state, E142's and E140's
   reception creator, the TG-5s' and E125's level getter are of other forms). Whether the E144 family's Format runs as
   the family's is not tried (?). `src/fw/models.mjs` card_fs.hls 'rule' takes the fact on E118, E120 and E122 with the
   family's library numbers (`src/fw/facts.mjs` MEDIA_LIB) and the module event post at the port's place of E143's
   `0x50025095`.
128. **The family's HLS side in play** (2026-11-10, X: `test/test_storage.mjs --hls` per body, in `bin/test.mjs`; 21 of
   21 checks on each of E122, E118 and E120, the same numbers on the three). On a blank 8 GiB card after S2's picture:
   MENU, RIGHT, OK, DOWN (Format), OK, DOWN (Yes), OK; the application's start with command 1, media 0; the card input
   refused while the format runs (S-MDAEND's start to its end, as E143's during S-MDACTRL; it had pulled the card in
   mid-format before, X); 12986 logged without a closure, 12965's closure run (E122 `0x506a7c9e`, E118 `0x506b6bd5`,
   E120 `0x506637c4`, each through its closure class's vt[0]); the format within 839 ms of lab time after Yes. Read
   back independently (`refs/volume.mjs`): FAT32 `NO NAME` at 8192 with 32 KiB clusters as the insertion's format gave
   it, the root empty, the picture gone, 260,351 of 260,352 clusters free in the FAT and FSInfo; the firmware's image
   count 0, its next file 1, the remaining shots the fresh card's; the application back at the shooting screen; S2 then
   writes `P1010001.JPG` again. The card out: the drive unmounted (detect state 1, the HLS mount state 0), UI_IN's
   `0x02021506` with the level 1, the screen changed (the remaining-shots query itself still answers the count, so the
   screen's 0 is the application's, I); a second removal refused. The card in: sd_mount initialises the card again
   (CMD2 among more than 20 commands), the FAT mount after 275 ms, the drive status `0x3780`, the boot sector unchanged
   (no format), the count and the whole screen as before the removal; S2 then writes its picture. E143's and E146's HLS
   sessions are unchanged (18 of 18 each, X).
129. **Left open** (2026-11-10). The camera base's own work at the end (its request to its +236, and 12986's), and
   whether the camera issues the DCF numbering mount after a Format (S-MDAEND's, I); the media control's other commands
   (Card Setup's All Erase: finding 212); the second slot (the family has one); an SDXC card on the family's HLS side
   (not tried); the menu path to Format, read from the frames and checked by the start's command, not found by a rule in
   the menu's tables (the family's Menu_Viewer tables are not decoded in the lab); where the family returns after a
   Format on the camera (?).
130. **S-MODACK's PC_PD_CMD_EXEC on E137 and E125** (2026-11-10, `src/fw/facts.mjs` objectNameId, fact `api.pc_pd`,
   `src/lab/camapp.mjs` module_queues; corrects finding 99's rule). The target tables name no PC_PD_CMD_EXEC: E143's
   (`0x606214a0`, 44 targets), E137's (`0x604de358`, 44) and E125's (`0x604f7d68`, 43) hold XTC_APP_EXEC, PLAY_EXEC,
   TFT_EXEC, TAKE_EXEC, REC_EXEC_MAIN, FILECLBK_UEXEC, LENS_EXEC, ADJ_EXEC, TAKE_FUNC, ZOOM_EXEC, FCS_EXEC, PWR_EXEC,
   DPST_APP, ADJ_SLF_EXEC, BC_EXEC, DISPLAY, AUD_EXEC, UI_OUT_EXEC, LENS_COMMAND, MOVE_MAIN, C3D and API_DUMMY at the
   same targets (D: the words; the names X, from the object-name tables), so there is no entry to read: the queue is
   a kernel object with a name, and the body's form is whether its object-name table, the `{char name[24], u16 id}`
   records, holds that name. E137's (250 records from `0x6144108c`) and E125's (249 from `0x614385ac`) do not (X); the
   port's place of E143's id word `0x60043362` there (E137 `0x60040eda`, E125 `0x6004119c`) is REC_EXEC_PROGRESS's
   (0xd6) and FMEMEXEC's (0xdc) word. The rule now reads the queue by its name (objectNameId: the record whose name
   field is the name, in a run of at least 100 records; refused where two hold it): 0xcf on E143, E146 and E147, 0xd6
   on E144, E148 and E139, 0xdc on E134, each the queue the port's word read (X), and none on E137, E125 and the ten
   others, where S-MODACK so no longer counts REC_EXEC_PROGRESS or FMEMEXEC as a module queue. No session changes by
   it (I, from the paths): the API sender posts only to its table's queues, and the camera application's
   synchronous-send stand-in returns E_OK to a queue without a running receiver whether S-MODACK names it or not; on
   E143 the queue's 12 id-word reads are 9 synchronous sends, 2 posts and a receive at `0x5102b35f..0x5102ba1a`
   (D; beside the C3D module's code, I; docs/hle-gaps/4.1.md 4.1.11). `bin/modelcheck.mjs` after the re-port: its 31 runs
   pass (X).
131. **The REC version before the E144 family's: E130's REC_FILE** (2026-11-11, `src/fw/facts.mjs` recFileInline, fact
   `rec_file`; D on E130 unless tagged; finding 123's stop). REC_FILE is static task 30 (`0x503d9350`, a stack of 2048
   bytes), its packet on its frame at sp + 8, and waits on its queue alone (the word `0x60420eae`; no event flag)
   through REC's receive wrapper `0x503d50e5`: the kernel's receive (`0x503e1dbf`) of 284 bytes with "rec.c" and no
   timeout, then the abort test of the packet's shot (`0x503d5cd3` with the handle at +148, 1 to 27: an 8-byte entry of
   a table, `0xa2ab3fa4`; set, Status becomes 7937). For each packet the loop logs state 60 (`0x503d9864`), runs
   rec_file_start_process inline (its trace at `0x503d9382`, line 2192, where the family's loop calls a function), for
   NoRecord (+126) 1 the buffers' free (rec_file_free_addr's trace, `0x503e0ad7` for +216 and +224) with the packet's
   Status (+14), else the record step rec_make_file (`0x503d94e1`), whose status it keeps (`mov d0,d2` at `0x503d9429`,
   the lab's handled), runs rec_file_finish_process inline (`0x503d942f`, line 2223) and, where Free (+168) is not 0 or
   Dst (+84) is 0, logs state 62 and replies (`0x503d5071`, the function of the "REC post_msg_main" trace: {status, the
   packet's +16 and +20}, 12 bytes, to the queue at +8); a status of 8064 to 8191 ends the loop (`0x503d5032`). The
   packet has no dump (no "pExifParam " in the image, X); REC_MAIN's request has one (`0x503d53c8..0x503d5759`: com,
   usMode, usSubMode, fnSetPercent, ulHandle[], usMedia, usMedia2, usRecordMediaMode, usRecordDevice, ulDispDevice,
   usDst, usSrc, .., usNoRecord, usDst2, .., pDcfFnode), and REC_MAIN fills the packet from the request beside it
   (`0x503d5396..0x503d59f5`): usMode to +72, usSubMode +74, fnSetPercent +28, the nine handles +36, usMedia +76,
   usMedia2 +78, usRecordMediaMode +80, usRecordDevice +82, usDst +84 and +168, usSrc's bytes +86 and +172, usNoRecord
   +126 (for the Modes 4097, 4103, 4108 and 4113), usDst2 +128; then the shot's handle +148 and the shot's record +152
   from TAKE's getter (`0x5029940c`, `0x503d5a1b..0x503d5a4f`), Status 0, +164 1 and the buffers +216..+236 0. So the
   names the lab uses (pExifParam +152, HandleTarget +148, Mode, Media, Status, ImgAspect +164, FileType +272, BuffAddr1
   / BuffSize1 +216 / +220, HeaderSize +256, Addr / Size +260 / +264) are E143's for the same uses (I). Free is
   REC_IMAGE's, a halfword: its task (31, `0x503d9cf9`, the queue word `0x60420eb0`) stores rec_bracket_update's result
   at +168 over usDst's copy (`0x503d9d3c..0x503d9d44`), 1 when the bracket's frame count passes its last
   (`0x503d6b93..0x503d6ba7`), and after its image (rec_make_image_finish inline, by Mode through the table
   `0x60911c2c`) posts a still's packet to REC_FILE's queue itself with "REC post_msg" (`0x503d5134`, 284 bytes, from
   `0x503d9e33` for Mode 4097): S-RECIMAGE's post is the camera's route, as on the family (finding 118).
132. **E130's record step: rec_make_file, its context on the stack, and the recorder's builders** (2026-11-11; D on E130
   unless tagged; finding 122's "not read"). rec_make_file (`0x503d94e1`, a frame of 388 bytes) holds rec_file_record
   inline (its traces `0x503d95c5..0x503d973f`; no code holds rec_file_destination_record's trace, X) and keeps the file
   context on its own stack: 84 bytes at sp + 28 (`0x503d952d..0x503d957c`: +8 the DCF block, 64 bytes at sp + 112; +12
   the chain write's block, 116 at sp + 272; +16 the first cluster, +20 and +24 the write's cluster and sector, +28 the
   entry's block, 96 at sp + 176; +32 the fnode, +36 the shot's record, +40 its time record +22708, +44 HeaderSize, +48
   the size, +52 the bytes written, +56 and +60 this write's bytes and buffer, +64 the reservation's mode, +68 Media,
   +70 FileType, +72 the record's +22926, with 1 the name's first letter `_`, +74 the status), passed to each step in
   a0. The steps are the whole-file recorder's own (the 96-byte recorder, whose three blocks open the one function at
   `0x512dd4a3`, which fills the same context on its stack): the lock `0x503df6e9` (the semaphore word `0x60420b88`),
   the open `0x503df720` (the DCF block's +0 1, +2 Media, +4 `xxxOLYMP`, +16 and +20 the stamp of the time record by
   `0x500de4be`, +32 0 or 0x80; FILECLBK's code 0x32 by the synchronous send `0x50034a38`; the fnode back at +24, kept
   at the context's +32, its extension by the table `0x60911ee0`: ORF, JPG, TIF, ORF, RAW, WAV, TXT, MPO, ORI, ORF), the
   reservation `0x503df8ee` (`0x505c4c3e` with Media, the size, the shot's record and the mode), the chain write
   `0x503df963` (its block's +6 Media, +8 the cluster, +12 the sector, +16 the sectors, +20 the buffer, +28 the mode,
   +36 the bytes; the message {REC's reply queue `0x60420ebc`, 0x54, the block} sent to FILECLBK's queue and the 12-byte
   reply received, a status 0xbb01 sent again), the entry `0x503dfabf` (E139's 96-byte block, finding 122: +28 and +32
   the stamp, +36 the first cluster, +42 the attribute 0x20, the folder's entry place by `0x505ba8e6`; code 0x66), the
   buffer's free, for a second buffer (+224 / +228) the three again, the registration `0x503dfbf1` (the DCF block's +0
   2, the fnode's +88 the DCF kind by the table `0x60911f08`, 1 for FileType 1, +44 the first cluster, +48 the size;
   code 0x33) and the unlock `0x503df6f9`; after a failed step the cancel (`0x503dfd18`, code 0x36), else, unless the
   packet's +165 is set, the shot's DCF checkout (`0x503dfcd1` to `0x505c4b29`), whose miss is REC's warning
   `0x1e001001`, as on E143 (`docs/hle-gaps/4.8.md` 4.8.10). The recorder calls the camera's clock read before the open
   (`0x500de2e8`, the function after the clock setting `0x500de2c8`); rec_make_file takes the time from the shot's
   record.
133. **E130's rec_jpeg_exec, header maker and EXIF module** (2026-11-11; D on E130 unless tagged). rec_jpeg_exec
   (`0x503df01e`, from rec_make_image_exec `0x503d9f48` unless FileType is 3, the RAW's `0x503e3e0a`) sizes the file's
   buffer from the record's +22904 and +22908 (`0x503e3bf7`, `0x503e3c1d`), takes it from REC's pool (`0x503e0a4f`) into
   Addr, and by Mode runs rec_ImgPro_Ycc2Jpeg (`0x503dab8d`, Mode 4100), nothing (4103, 4107), or after the ePortrait
   test (`0x503e0527`) rec_ePortrait_make_image (`0x503d828f`) or rec_jpeg_make_image (`0x503df122`); it frees a work
   area (`0x503e0bfa`) and, with Status 0, runs rec_jpeg_make_header (`0x503df1d2`), then sets BuffSize1 and BuffAddr1
   from Size and the buffer (the second buffer's pair +224 / +228 where the byte +192 is set, `0x503df0cc`);
   fnSetPercent is called with 50 and 90 for the Modes 4100 and 4108. No header area is cleared through the image
   engine, as on the family (finding 119). The header maker makes the crop area itself, at the record's +5172, from
   ImgAspect and the image size's code +22904 (`0x503df290..0x503df39f`; with ImgAspect 1 and the record's own aspect 1
   it is {0, 0, width - 1, height - 1} with no divide), where the family's divides by an area TAKE fills; it stores
   HeaderSize 41984 (`0x503df699`), SOI, APP1 with the length 41982 and `Exif`, and has the serializer write the TIFF
   data at +12 (`0x50303646`). The EXIF module is the family's form: the init `0x503035f9`, the template's init
   `0x50303602` with no cache flush (the template `0x62667fe4`, 26320 bytes), the copy `0x5030362b`, the date set
   `0x50305c65` (the time record +22708, DateTimeOriginal +1785, CreateDate +1805, DateTime +1364; the form of E142's,
   finding 119), Make +1480, Model +1504, DigitalZoomRatio +1920. REC's module init is `0x503d4eaa`, right before
   REC_MAIN's task (32, `0x503d4f08`), and binds REC_MAIN's queue to its flag (`0x60420eb2` to `0x60420de6`).
134. **The rule recFileInline and the lab's part** (2026-11-11, `src/fw/facts.mjs` recFileInline, `src/lab/rec.mjs`;
   `test/test_facts.mjs` pins the three). The rule reads the version where recFile and recFileQueue read none: undefined
   with the family's dump string, without the trace table, without a static task whose own code holds the start's and
   the finish's traces, or where that task's record step is not rec_make_file; past that a part not found throws. It
   reads the task and its queue from the loop's opening, the record step and Status from the call before the finish's
   trace, Free, Dst, Mode and the reply from the loop's end, pExifParam from the loop's load of the shot's record (which
   rec_jpeg_exec must take from the packet), the size from the receive and the post, Addr, Size, BuffAddr1 and BuffSize1
   from rec_jpeg_exec, HeaderSize from the header maker, ImgAspect from rec_bracket_update (which the header maker must
   read), Media and FileType from rec_make_file's fill of its context, the builders from the 96-byte recorder's calls
   (the open, the entry and the registration each sending their code once), rec_make_file as the one other caller of the
   open, and the context's DCF block (+8) and fnode (+32) from the open; the EXIF module, REC's init and the clock as
   recFileQueue does, with the date set's order its own. The fact has recFile's shape with `contexts` null and `context`
   {at: the registration's entry, dcf, fnode}, `reply` {fn, from}, and Media2 and RecordDevice null: rec_make_file reads
   neither (D). The lab (the stand-ins the family's: H-EXIFINIT, H-RECINIT, H-RECFILE, S-EXIFPRM, S-RECIMAGE, S-JPEGENC)
   writes no field the fact gives null and no crop area; S-RECIMAGE sets Free 1, as REC_IMAGE's task does for the frame
   that ends a shot (I: the lab's one frame), and REC_FILE replies; it would with Free 0 too, since the lab leaves Dst
   0 (X: a session without the write, its reply status 0), so the sessions do not test Free. No requester owns the
   ObjResponse queue in the lab, and the reply is taken at REC_FILE's call and answered as sent, as S-RECREQ takes
   E143's. The file's record (its path, size, cluster and stamp) is read through the fnode and the DCF block the
   context held at the registration's entry, since the context is gone when rec_make_file returns (X: the stamp is
   the clock's, as the directory entry's date and time).
135. **REC_FILE natively on E130, E133 and E129** (2026-11-11, X: `test/test_storage.mjs --session` per body, 34 checks
   each, in `bin/test.mjs`; refs/exif.mjs and exiftool). With the clock set through each body's clock setting
   (2026-11-08 12:34:56) S2 gives `C:\DCIM\100OLYMP\PB080001.JPG` on the three: 62,857 bytes, 41,984 of the firmware's
   header, then the lab's stream after its SOI, from cluster 5. Its Exif: Make `OLYMPUS CORPORATION`, Model
   `E-M10 Mark III`, `E-PL9` and `TG-5` (the strings in each image, D: E130 body `0x60a74`), Exif version 0231, the
   maker notes `OLYMPUS` (15,844, 15,884 and 14,612 bytes; CameraID `OLYMPUS DIGITAL CAMERA`, CameraType2
   `E-M10MarkIII`, `E-PL9`, `TG-5`, AspectRatio 4:3), no XMP, the three dates the clock's, DigitalZoomRatio 1 and IFD1's
   thumbnail of length 0, read by exiftool without a warning (E130's with its validation: 8 minor ones and the
   thumbnail's length). The firmware's image count is 1 and its fnode 1 the file in the same session, the directory
   entry's first cluster the context's, and the next session's numbering mount gives file 2. Around S2 each logs one REC
   warning, `0x1e001001` (the checkout, E130 from `0x503dfd13`), and REC_FILE's reply carries status 0. E133 (task 30
   `0x503cd7c4`) and E129 (task 30 `0x503a900b`) read every part by the rule (X) with the packet's offsets E130's; they
   differ in what was met: E133's rec_jpeg_exec opens `mov 152,a0; add a2,a0` (`0x503d3777`) and its post loads the size
   as its line number (`0x503c9441`), E129's loop calls `0x503b0e95` before the start's trace and its date set has
   another order (`0x502d92ef`); their templates are 25,780 and 25,700 bytes, the time records +22736 and +22116.
   `test/test_playinfo.mjs` passes on the three (20, 20 and 17 checks), `test/test_facts.mjs` with the three pinned
   (1429 checks).
136. **The two that are left, and what is open** (2026-11-11; D unless tagged). Of the five bodies of finding 123, E132
   and E145 keep S-RECFILE through fileif (no `rec_native`); the rule returns undefined on both and on the 14 others
   (X). E132 (the other TG-5 build) has E130's loop (task 30 `0x503aca0e`, the same end and reply) but its record step
   is rec_file_destination_record (`0x503acf1e`: RecordDevice +82, bit 0 to rec_make_file `0x503acb85`, bit 1 to
   rec_file_wifi_record_start's part, `0x503acfb1`), its NoRecord branch calls rec_file_free_addr as a function
   (`0x503acebe`), and its rec_jpeg_exec (`0x503b3092`) keeps the packet in a3 and the buffer in d3 and has a third
   buffer pair (+248 / +252 where +206 is 2): another form, not read further. E145 (TG-7) holds the family's version,
   its 300-byte packet (the receive `0x503ca2b6`) and the dump string, with the loop inlining the start and the finish
   as E130's does (task 30 `0x503cf34b`, traces `0x503cf38c` and `0x503cf438`; the record step
   rec_file_destination_record `0x503cf915` with RecordDevice +202) and a date set in a fifth order (`0x502ed923`):
   recFileQueue wants the two in functions of their own, so neither rule reads it. A scratch copy of recFileQueue that
   takes the inlined loop (not committed) reads its other parts by the family's forms but for two (X): the date set's
   order (the time record's offset 8 bytes in, +24844) and the crop area, which E145's header maker makes itself as
   E130's does, from ImgAspect and an aspect code it sets at the record's +7314 (the record's +25148, or 1): with both 1
   it divides by nothing, else by 2 and by what `0x503dbcb8` and `0x503dbccc` return (not read), never by an area TAKE
   fills (`0x503d6c0e..0x503d6d12`, D), so no crop area is read; the packet's fields are E134's (FileType +296). Its
   record step's card path (RecordDevice's bit 0) is not read, and no session ran it. Both hold the 96-byte recorder
   (finding 122). Open on the three that run: REC_IMAGE's own task on E130 and E133 (E129's runs since 2026-12-24,
   finding 186; its post and Free are read, finding 131), the request's fields the lab leaves 0 (usDst and usSrc among
   them: which values TAKE's request gives a still is not read), the shooting values in Exif (S-EXIFPRM leaves the
   template's; the thumbnail since 2026-12-24, finding 178), RAW files (refused by name, finding 178), the shot's DCF
   checkout. The rule `recorder` still reads the 100-byte form alone; no body takes S-RECFILE's DCF-steps path. (E132
   and E145 run REC_FILE natively since 2026-11-16, finding 156.)
137. **The erase on E143, read from Delete to the DCF edit** (2026-11-11; D unless tagged; answers finding 110's "which
   request the component sends for it, with which block and to which queue, and how the database's count follows"). The
   GUI: Delete's handler (`0x510d7773`) opens the erase dialog through `0x510d783e` (finding 111; X since finding 138:
   the synchronous 285 and the request 286, then SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY), and the dialog's Yes (UP, OK)
   calls OlyHfwOpePlySfr::eraseCurrent, which sends request 21 (X: its execute returns to `0x50b6faa2`). The component:
   CmpPls_PlaySingleComponent's erase_current_start_enter (`0x50c2c35f`) stores the state 110, reads the picture's album
   number (`0x50bbdfa6`), skips the protection test for an album 100 to 165 (the short-movie albums, I), else tests it
   (`0x50c3a742`: the media API's attribute of the current index, `0x503fdcb1`, bit 0) and answers a protected picture
   `0xf000003a` (`0x50c2c3dc`) without erasing; else it clears the list's caches and calls app_play_idle_erase
   (`0x50c328a2`), which runs app_select_execute (`0x50c33967`) with `0x02000089`, whose delete step (`0x50c3492b`, a
   word of the step table) takes the drive (`0x62b0ab28`) and the current index (`0x50bc00ff`), reads the picture's file
   type (`0x5040184d`; for type 5 the setting 139 picks a part, 1 or 2, else 0), runs a gate (`0x50c392e4`: two virtual
   calls of the component's object at +1056; an answer other than 0 takes another path, `0x50c34a07`, not read), sets
   the access slot (`0x50c3ab42`) and starts the media access lamp (`0x50c37ec4`), asks Get_Album_Num (`0x503dd27f`) and
   calls the picture file API's object delete, `0x503fd974(d0 drive, d1 index, a0 part)` (api_picfile.c, API id
   `0x7000f`; a drive of 2 or more returns 0 with a trace, `0x503fd9c2`), keeping its token with the API function's
   address (`0x50c37554`). The API: a 56-byte block with +2 the drive, +4 the fnode of the index (the getter
   `0x50874bc9`, the DCF process's command 5) and +12 the option (0; for a part 1, 2 or 3 the option 4, 2 or 1), posted
   by the API's sender (`0x503eb960`, target 17: queue `0x1f`, FILECLBK's) as {the API's reply queue 6, the token, the
   code, the block}: code 33 (`0x21`, `0x503fda48`) for the whole object, 40 (`0x28`) for a part. FILECLBK
   (`0x5088fd8a`) maps the codes `0x21..0x2d` through its table `0x60a104ec` to the DCF edit's operations (dcfedit.c
   `0x508727c4`, its table `0x60a0e4c8`), named by the file trace's table (`0x5089c7c3`, `0x60a150f4`): `0x21` 0
   DCFED_OBJ_DEL, `0x27` 1 OBJ_DEL_OPT, `0x28` 2 OBJ_DEL_PART, `0x22` 3 OBJ_COPY, `0x23` 4 OBJ_LOCK, `0x24` 5
   OBJ_UNLOCK, `0x2b` 6 OBJ_RATING, `0x25` 7 ALL_DELETE, `0x26` 8 ALL_COPY, `0x2c` 9 ALL_RATING, `0x29` 10 MULTI_DELETE,
   `0x2a` 11 MULTI_COPY, `0x2d` 12 MULTI_RATING (`0x20`, with a null block, sets the edit's abort flag `0x62ad86c0`).
   The object delete (`0x50872887`): an fnode whose byte +89 has bit 0 (the lock: OBJ_LOCK sets it and OBJ_UNLOCK clears
   it, `0x50872e87`, `0x50872ea8`, each with dosfile's FILE_LOCK_FILE or FILE_UNLOCK_FILE on the entry) returns 0 with
   nothing erased (`0x508728bc`); else the DCF process's command 3, the file's delete (`0x508730f1(fnode, 2, 1)`:
   dosfile's operation 2, FILE_DELETE_FILE, `0x50888c9f`, by the fnode's 8.3 name in its folder's cluster; the object's
   other files are its extensions 2 WAV, 3 ORF, 4 JPG, 5 TPS, 6 ORI), the notification `0x5089c2d8(5, drive, folder x
   10000 + file)` (the registration's is 4, 4.8.9), a print-order update where the fnode's +90 is set (`0x5088d4df`,
   `0x5088d6f5`), the folder's delete where the option's bit 3 and the dnode's +24 bit 0 are clear (`0x5087321c`:
   dosfile's operation 3, FILE_DELETE_DIR, whose error 3597 for a folder not empty is passed over; an emptied folder's
   dnode is then taken out, `0x50873b9c`, `0x508720bb`, `0x50871fca`), the database's re-read (`0x5087366a`: the DCF
   process's command 8, `0x508778f9` with operation 2, which finds the folder's files again and sets each type's count,
   `0x50874b48`), the DCF process's command 4 and the delete mount (`0x50873626`: dcfnum's operation 4, DCFNUM_DELMOUNT,
   `0x5087860d`). FILECLBK replies {status, token} to queue 6, where the application's event task (`0x50abbf0c`) frees
   the request's slot (`0x503ebae0`). The component takes the completion in state 110 (`0x50c2c4b5`, event 363): it
   drops the list's caches (`0x50bc09c9`, `0x50bc1343`), reads the drive's count again and, where its current index is
   past it, takes the count (`0x50bc09e6`: the media API's count `0x503fdc1d`, the index `0x62b0ab5c`), and with no
   picture left calls `0x50bc188e`; the request's completion (kind 2) makes the single-frame callback (`0x50b712c4`)
   post CBC_PLAY_SINGLE_FRAME / CBS_ERASE_CURRENT with no parameter (finding 110). X (a call trace of H-OBJDEL's erase
   of the second of two pictures, finding 139, rerun 2026-11-11): from the lab's task the API's attribute and the fnode
   getter, then the object delete (d1 2) and the fnode getter; in FILECLBK's task dcfedit, the object delete, command 3,
   the file delete (dosfile 2 with dosfat's chain read, chain write and FAT update), the notification with 1000002, the
   folder delete (dosfile 3, two chain reads, not empty), the re-read (command 8, a find, the eleven counts), command 4,
   the delete mount (dosfile 1 and 10); then the reply (`0x503ebae0`, d0 `0xf0000000`) in the event task. Not read:
   app_select_execute's other steps and its progress notifications (kind 3), the component's path for an album picture
   and for a status not 0, what the notification `0x5089c2d8` does, and how the answer `0xf000003a` reaches the GUI (?).
138. **The media status word, and why E143's Delete opened nothing** (2026-11-11, `src/lab/camapp.mjs` S-CARD's
   CARD_STATUS; corrects finding 111's reading of 3238 as a property someone sets). 3238 is the erase mode's row in the
   restriction table: canExecute (`0x50b01314` -> `0x50b7ae3f` -> `0x50b7aeae` -> `0x50b7e4b8`) evaluates the row of the
   id (637 rows of 12 bytes from `0x60e4bdcc`: the id, a list of condition numbers, their count), each condition a
   function of the table `0x60e4ad9c`, and answers 1 where none restricts (D). X on E143, Delete with two pictures: the
   row's conditions 1, 2, 5 and 48 answer 0 and condition 122 (`0x50b7e96b`) answers 1, restricted, so canExecute
   answers 0; with the status OK, 122 and the row's 124 and 129 answer 0 too and canExecute 1 (X, rerun 2026-11-11 with
   the status written by hand). It looks the play medium's status (`0x50b80ba1`, from the HLS media words through
   `0x50aca556`) up in list 3 of `0x60e4eafc`: `0xf000`, `0x3000`, `0x3001` (D). The status is the HLS media layer's
   word per medium (SD `0x60360bec`, SD2 `0x60360be4`, IN `0x60360bdc`; an override at `0x60360bf0` while it is not
   `0xffff`), whose setter (`0x50aca703`) names the values in its trace: 0 NO_MOUNT, `0x1000` COVER_OPEN, `0x1001`
   NOT_PRESENT, `0x2000` UNFORMAT, `0x2001` ERROR, `0x3000` PROTECT, `0x3001` DATA_PROTECT, `0xf000` OK (D). The HLS
   media manager sets it (`0x50bb9b99` and, after a mount whose device reports no error and is mounted, OK at
   `0x50bb816e..0x50bb8183`, D; that a healthy card's device answers so is I), and a media device's function clears a
   slot's mount state with the status NO_MOUNT or NOT_PRESENT (`0x50c93a33..0x50c93a59`, SD2's at `0x50c93b5f`; which at
   a removal is not read, ?). The lab runs neither: S-CARD wrote the mount state 8 and left the status at the image's 0,
   NO_MOUNT, so the erase mode was restricted and Delete opened no dialog: a lab defect, a stand-in's value missing
   beside the one it gave. S-CARD now sets the first slot's status to OK with the mount state, on every body, at the
   word the setter's medium 4 stores (`src/fw/facts.mjs` mediaStatus, fact `media_status`, which places E143's word for
   the port: one setter on each of the 19 images, X; D on E144, E137, E130 and E122, `test/test_facts.mjs`
   MEDIA_STATUS_FOUND). (Corrected on review, 2026-11-11: the map had placed the word 8 bytes low, on the second slot's,
   on the eleven bodies whose setter has a fourth medium, 32, after E143's three, its words 8 bytes apart: E137, E142,
   E140, E130, E145, E133, E129, E132, E122, E118 and E120; D, E130 `0x506ff7fd`: 4 `0x62399b14`, 8 `0x62399b0c`, 1
   `0x62399b04`, 32 `0x62399afc`.) After it (X, `test/test_erase.mjs`): Delete opens the erase dialog on E143, E146,
   E147, E144, E148, E139, E134, E137 and E125 too (finding 111's list of bodies where it changed nothing loses them;
   E125's word was already the right one before the rule; nothing pressed Delete there until test_erase held
   ERASE_DIALOG both ways on review), and UP and OK send request 21; on the E118 family it still opens nothing (why,
   ?; it opens since the family's REC_FILE runs natively, X: test_erase's ERASE_DIALOG at the round's merge, I: the
   DCF database now holds the pictures, finding 146; finding 155).
   No default session's screen changes by it (X: golden's screen layer, 240 sessions), but the evaluations that
   read the status take other paths, so the instruction counts of 23 scenario sessions' interrupt rows and stops move
   (playback's first difference: an IRQ 310 row 117 instructions later) and check_perf's P6 instruction count with them;
   with the
   write removed again all of them are identical (X; a15-open too, rerun on review), so the write alone moves them
   (playback's trace with and without it differs in the irq rows' instruction counts, the stops, the final instruction
   count and the digests alone, X); which reads of the status they are, on screens without the erase mode, is not traced
   (?). Re-recorded with this reason (finding 142). Open: at a card out and in at run time (`src/lab/media.mjs` S-MEDIA,
   which sets the mount state through the firmware's setter) the status stayed OK (closed 2026-11-14: S-MEDIA writes
   NOT_PRESENT at a removal, NO_MOUNT at an insertion and OK after the mount, hle-gaps/4.8.md 4.8.3). Open too, older
   than this finding: the same layout moves S-CARD's second mount-state word (E143 `0x60360c08`, the mount setter's
   media 1 and 8, `0x50aca6b1`), which the port places on the medium 32's word, not medium 1's, on the ten bodies whose
   mount setter takes 4, 1 and 32: E142, E140, E130, E145, E133, E129, E132, E122, E118 and E120 (D, E130 `0x506ff7ab`:
   1 `0x62399b30`, 32 `0x62399b3c`, the port's `0x62399b3c`; X, a scan of the 19); not changed here.
139. **The erase performed natively (H-OBJDEL)** (2026-11-11, `src/lab/camapp.mjs` S-PLAYSEQ's play_erase, H-OBJDEL;
   `src/lab/storage.mjs` api_request). S-PLAYSEQ takes eraseCurrent (21) at its execute and, where it runs natively
   (finding 140), performs it after the step, before its finish: from the lab's task it makes the component's calls in
   the component's order (finding 137) for the picture shown (the DCF index is its place in the list, which is the
   database's fnode by index): the media API's attribute (`0x503fdcb1(0, index)`), whose bit 0 refuses the erase with a
   FirmwareError naming the answer `0xf000003a` the component would give (how the GUI takes that answer is not read, and
   E143's GUI does not send the request for a protected picture: its Delete tests isProtect first and blinks the protect
   mark, X); then the object delete for the whole object (`0x503fd974(0, index, 0)`: the lab's pictures are JPEG alone,
   so the component's part, by the setting 139 for a RAW + JPEG object, is 0). The API posts FILECLBK the DCF edit's
   object delete, which runs natively in FILECLBK's task; Storage.api_request lets lab time run until FILECLBK waits on
   its queue again and takes its one reply to the API's token (the call's d0, `0xf0000000 | slot << 16`, X), whose
   status must be 0 (any other stops the session: the component's path for it is not read). Then, as the component after
   the reply (`0x50bc09e6`): the list is the database's again, the image shown keeps its index or takes the last where
   it was past the count, none where none is left, and the count must have dropped by one; S-CARD's record of the
   picture is dropped. The request is then finished as every request (kind 2), the single-frame callback posts
   CBS_ERASE_CURRENT and the GUI asks for the single frame again (request 8, X), which S-PLAYSEQ answers with the
   picture now shown, or which shows No Picture (SS_PLAY_SINGLE/ID_ST_NO_PICTURE, X) where none is left. Not run: the
   component's state machine itself, app_select_execute's progress notifications, the album test (Get_Album_Num) and the
   deferred work of the component's list caches. S-PLAYCOMP's isProtect now answers the attribute of the picture shown,
   as the play start read it (it answered 0 before; a picture the lab takes is not locked, so no session changes by it,
   I). X, `test/test_erase.mjs` on E143 (31 checks): three pictures, the first locked by the firmware's own DCF edit
   (FILECLBK's OBJ_LOCK, code `0x23`, sent by the test: the entry's read-only bit on the card, the API's attribute 1);
   Delete, UP and OK erase P1010003 (two left, image 2 shown, number 2, the frame redrawn) and then P1010002 (one left,
   the protected 100-0001 shown); after each, read back by `refs/fat.mjs`, the file's entry is marked deleted (`0xe5`,
   its other ten name bytes, first cluster and size kept), every cluster of its chain is free in the FAT, the free count
   and FSInfo's rise by the chain, and the other files keep their bytes and first cluster. Delete on the protected
   picture opens no dialog (ID_ST_PROTECT_BLINK_SINGLE, back to the single frame within a second by itself), the lab's
   erase of it is refused, and the firmware's object delete asked for it directly returns status 0 with the file, the
   FAT and the count unchanged (the DCF edit's lock test, `0x508728bc`); after OBJ_UNLOCK (code `0x24`; the entry's
   read-only bit cleared) the dialog erases it: No Picture, a count of 0, the emptied folder `100OMSYS` removed from
   DCIM (its entry marked deleted, its cluster free, the free count up by the chain and the folder's cluster). PLAY
   returns to the shooting screen, and S1 and S2 take 100-0001 again, counted and on the card (X; that the delete
   mount's renumbering gives it is I).
140. **The erase on the other bodies, by a rule** (2026-11-11, `src/fw/facts.mjs` pictureErase, fact `erase`;
   `src/lab/camapp.mjs` erase_unnative). The picture file API's functions (api_picfile.c) each open by loading their own
   API id into d0 for the trace's enter call (`mov ID,d0; call`), the id the function's other trace calls carry in a0 (D
   on E143: the object delete's `0x7000f` at `0x503fd979`, the attribute's `0x70012` at `0x503fdcb3`). The rule finds
   the one load of each id (`fc cc` and the id), takes the greatest call target within `0x20` bytes before it as the
   function's entry (the entry a `call` reaches, after any `movm` prologue: E143's delete has one at `0x503fd96f`), and
   holds it to its code: `mov 33,d0` (the DCF edit's object delete) within `0x200` bytes of whole instructions of the
   delete, `movbu (89,aN),dM` (the fnode's attribute byte) within as many of the attribute. It throws for an id loaded
   twice, a load with no call target before it or a function without its code, and gives null where an id is not loaded.
   X, the port of the 18 bodies (src/fw/ports.mjs FACTS): one load of each id on 16 of them, none on E118 and E120
   (null; both hold api_picfile.c, X: its name, with 17 loads of it on E118 against E143's 32; where their object
   delete is, if anywhere, is not read, ?), each function holding its code (D for E144's `0x502dfaa5`
   and `0x502dfde3`, code 33 at `0x502dfb7a` and the +89 read at `0x502dfe5a`, and E130's `0x502d7450` and `0x502d7809`,
   at `0x502d7564` and `0x502d7899`; `test/test_facts.mjs` ERASE_FOUND holds them). The first slot's media status word
   of finding 138 is placed by a rule of its own (mediaStatus, finding 138). Where the fact is null eraseCurrent is
   refused with that reason; where it is
   read but the DCF database does not hold the lab's pictures in the session (no recorder or REC_FILE registering them,
   so the database learns of them only at the next mount and its index is not the picture's: E130, E145, E133, E129,
   E132 and E122) it is refused with that one. So eraseCurrent runs natively on eleven bodies: E143, E146, E147 and the
   E144 family's E144, E148, E139, E134, E137, E142, E140 and E125 (H-OBJDEL; `test/test_erase.mjs` ERASE_NATIVE, held
   both ways). X, `test/test_erase.mjs` per body: 31 checks pass on each of the eleven, all through the erase dialog
   (E137 and E125 since review: 27 before, when the test took their Delete to open nothing and called S-PLAYSEQ's erase
   itself), 3 on E130 and E133 (eraseCurrent refused at its execute, both files kept) and 4 on E145, E129, E132, E122,
   E118 and E120 (those, and Delete opening no dialog, or refused where the body has no Delete key), 371 in all
   (review, 2026-11-11). On E142, E140 and E137 S1 and S2 after PLAY back from playback release nothing, with or
   without an erase (X on E142 without one too; why, ?), so the next picture's number is taken on the eight others
   alone (test_erase SHOOTS_AFTER_PLAY). (Since 2026-12-23 every native body takes it: their endShootingService was
   refused at PLAY, finding 171; SHOOTS_AFTER_PLAY is gone.) Once REC_FILE registers the pictures on E130 or the E118
   family the rule's calls make E130 and E122 native too (I; ERASE_NATIVE would have to follow). (At the round's merge,
   2026-11-12, with REC_FILE native there, findings 135 and 146, ERASE_NATIVE holds E130, E133, E129 and E122 too, X:
   test_erase; E118 and E120 kept no erase fact until finding 174. Finding 155: E122's dialog's Yes sends nothing in the
   lab, so its session erases through S-PLAYSEQ's erase.)
141. **The edit-save requests** (2026-11-11, `src/lab/camapp.mjs` EDIT_SAVE; D: each id is the one its sender sets after
   its entry trace, as finding 110's). The play requests that save a file an edit made: OlyHfwOpeEdtRsz::save 120 (E143
   `0x50b5ec3e`), OlyHfwOpeEdtTrm::save 131 (`0x50b5f886`), OlyHfwOpeEdtCol::save 142 (`0x50b5b3ed`),
   OlyHfwEditRedEyeAdjustOperation::save 164 (`0x50b5e86a`), OlyHfwOpeEdtSdw::save 173 (`0x50b5f098`),
   OlyHfwOpeEdtBty::save 186 (`0x50b5aebd`), OlyHfwEditAspectOperation::save 281 (`0x50b5ab14`), OlyHfwOpeEdtRaw::save
   284 (`0x50b5de7a`), OlyHfwOpeEdtImgOve::save 331 (`0x50b5c248`), OlyHfwOpeEdtRaw's saveCurrentModeEdit 404
   (`0x50b5dfae`), saveCustomEdit 408 (`0x50b5e057`) and saveArtBktEdit 456 (`0x50b5df05`), and
   OlyHfwOpePlyMov::saveEditMovie 477 (`0x50ad5c6f`): thirteen, each id the same on the 19 bodies (X: a scan of each
   image for the entry traces, `::save#` and its siblings, and the id set after each). The same scan finds a fourteenth
   sender on E134, E125, E130, E145, E133, E129 and E132 alone: OlyHfwOpeEdtMov::save, which sends 533 for its argument
   1 and 535 for 2 (E125 `0x50823ab5`, `0x50823ac2`; neither id has a sender on E143, X: every `mov 533,d0` and `mov
   535,d0` there). S-PLAYSEQ finished each as every request, result 0 with no file written (finding 110's "open"); it
   now refuses the fifteen ids at their execute with a FirmwareError naming the request and its caller, as the erases it
   does not perform. No session of golden, modelcheck or the tests sends one (X: golden and modelcheck after the change,
   finding 142; the GUI reaches the edits from the playback wizard's items, of which the lab's wizard offers Rating
   alone, finding 108). OlyHfwOpePlyRec::record (115, `0x50b6e195`; the picture's sound record by its name, I) also
   writes a file and is still finished as every request: not an edit's save, not read, open. So is
   OlyHfwOpeEdtMov::startImageCapture (527, E143 `0x50b5cb72`, D; a still taken from a movie by its name, I): whether
   its request writes a file is not read (review, 2026-11-11), open.
142. **Coverage, and what is left of erase** (2026-11-11, `test/test_erase.mjs`, `test/test_playinfo.mjs`, both in
   `bin/test.mjs`). test_erase (finding 139's session on ERASE_NATIVE's eleven bodies, each body but E143 in a process
   of its own; on a native body whose Delete opened no dialog it would call S-PLAYSEQ's erase as the request would and
   leave playback and enter it again, since no request tells that GUI of the erase; since review none does): after the
   session, each refused request at its execute (the erases 23, 301, 510, 395, 396 and 497, the synchronous 265, the
   fifteen saves of finding 141), nothing taken; on the eight others two pictures, eraseCurrent refused at its execute
   and both files on the card; on every body outside ERASE_DIALOG Delete opening no dialog (held both ways since
   review). test_playinfo: Delete, UP and OK at its end now erase one of its two pictures on ERASE_NATIVE's bodies with
   a dialog (one file left on the card, one counted) and stop with the refusal on E130 and E133; its ERASE_DIALOG is
   test_erase's (finding 138). X: test_erase 371 checks (finding 140; 357 before review); test_playinfo 20 checks on
   E143, E146, E147, E144, E148, E139, E134, E137, E142, E140, E125, E130 and E133, 17 on E145, E129 and E132, 18 on
   the family, 365 in all (359 before review, 338 before these findings, finding 112). Mutations (X, review, E143's
   test_erase): the index off by one, the attribute's refusal dropped and S-PLAYCOMP's isProtect at 0 each fail it.
   Golden and modelcheck (X): before the re-record 25 sessions differed in a gating layer
   (23 scenario sessions' instruction counts, run/perf and run/perf-fault) and 3 in the harness layer alone, each by the
   media status write (finding 138), none by an erase or an edit's save, which no session sends; re-recorded with
   finding 138's reason (28 sessions), then all 240 identical; `bin/modelcheck.mjs --no-port` after `bin/port.mjs all`
   on the final sources: its 31 runs pass. (Review, 2026-11-11: that re-port predated two literals of EDIT_SAVE's
   comment, X; after mediaStatus the re-port places them and the status word alone anew, and modelcheck `--no-port`
   after it passes its 31 runs again, and golden's 240 sessions are identical, X: E143 is not touched by it.) Left
   open: the other erase requests' component paths (PlyCom::erase 301 by
   name, PlaySelect's 510, the light box's 395 and 396, the index playback's 497, the single frame's erase all 23,
   PlayRecord's 265; refused); the menu's All Erase (the media control's command, DCFED_ALL_DELETE `0x25`, not driven,
   finding 129; driven since: the playback menu's Erase All on E143, E146, E147 and E148, finding 159, and Card Setup's
   All Erase on the 15 others, finding 212); a RAW + JPEG object's part (OBJ_DEL_PART, by the setting 139) and an album
   picture (100 to 165), which the lab's pictures are not; how the component's `0xf000003a` reaches the GUI; the media
   status at a card out and in at run time (finding 138; done 2026-11-14, hle-gaps/4.8.md 4.8.3); S-CARD's second
   mount-state word on ten bodies (finding 138); why the E118 family's Delete opens no dialog (?; it opens since the
   merge, finding 138); OlyHfwOpePlyRec::record 115 and OlyHfwOpeEdtMov::startImageCapture 527 (finding 141);
   and the family's isProtect (303), which S-PLAYSEQ answers 0 whatever the attribute (finding 109): no body of the
   family erases natively yet.
   (2026-11-12, finding 155: 303 answers the attribute now; since the merge ERASE_NATIVE holds E122 (finding 140),
   which erases natively through S-PLAYSEQ's erase, its Yes waiting on a software timer the lab does not run.)
143. **The E118 family's REC_FILE task, by a rule** (2026-11-11, `src/fw/facts.mjs` recFileFrame, fact `rec_file`; D on
   E122 unless tagged; answers finding 102's "which caller is REC_FILE's" and finding 105's "Next"). The object-name
   table names task 33 REC_FILE, queue 78 REC_EXEC_FILE, queue 85 REC_POST_FILE, queue 34 FILECLBK_UEXEC and semaphore
   23 REC_MEDIA on the three (X: the `{char name[24], u16 id}` runs; E122's tasks from `0x61131330`, its queues from
   `0x61135e12`). CPU 0's static task table gives task 33 the entry `0x5050ff06`: `movm [d2,a2],(sp); add -220,sp;
   mov sp,a2; inc4 a2`, the 216-byte packet on its stack at sp + 4, then its loop `0x5050ff0e`: `movhu
   (0x60041136),d0; mov a2,a0; exth d0; call 0x5050bbec`, REC's receive (216 bytes with "rec.c", no timeout, through
   `0x5051869e`), the word `0x60041136` holding 78. The receive's eight callers are REC's eight tasks: REC_FILE's
   `0x5050ff16`, REC_IMAGE's `0x50510abe` (task 34, `0x50510a9f`, on the word `0x60041138`, 79 REC_EXEC_IMAGE) and
   `0x5050f49d`, `0x50518ecc`, `0x50518f44`, `0x50519050`, `0x5051c074`, `0x5051c488` (not read). REC_FILE has no
   command switch: each packet is one record. It notes the running task (`0x5051062a` with 60 and Mode +68), then
   `movhu (110,sp),d0; cmp 1,d0` (+106, NoRecord by E144's loop, I): 1 frees the three buffers (`0x50510040`: +172,
   +180, +188 to REC's pool `0x50517697`) and takes the packet's Status +14, else `call 0x5050ff88; mov d0,d2`,
   rec_make_file, whose status it keeps; rec_file_finish_process (`0x50510583`); then the reply: `movhu (144,sp),d1;
   cmp 0,d1; bne; movhu (80,sp),d1; cmp 0,d1; bne` past it, so REC replies unless +140 is 0 and +76 is not
   (`0x5050ff4b`). The reply `0x5050bb96` sends 12 bytes {the status, the packet's +16, +20} with "rec.c" to the
   queue in the packet's +8, E143's reply to ObjResponse in form (`0x5053984b`: {Status, Number, Packet}); +140 is
   what REC_IMAGE's task stores of rec_bracket_update's result (`0x50510ae8`: 1 once the bracket state's frame count
   passes its last frame, `0x5050d490..0x5050d4a4`), E143's Free in use, and +76 the word rec_bracket_update tests
   with Mode 4097 (`0x5050d14c`), where E143's tests Dst (`0x5053b42f`): the names by those uses (I: the family has no
   packet dump). The loop ends on a status of 8064 to 8191 (8124 where the receive fails) with `0x5050bb57`. Who
   posts: the word `0x60041136` is loaded at five places, REC_FILE's two, the object-name list's and REC_IMAGE's two
   (`0x50510be4`, `0x50510c2b`), each `movhu (Q),d0; mov a3,a0; exth d0; call 0x5050bc4a`, REC's post (216 bytes with
   "rec.c", `0x5050bcae`; it holds the family's `0x1002` trace, whose code names "REC post_msg_main", finding 121).
   REC_IMAGE's finish goes by Mode through the table `0x6063e3bc` (4097..4110, its words read): 4097, 4106, 4108 and
   a Mode outside it to `0x50510c02`, which posts to REC_FILE (`0x50510c2b`) unless the record's +18494 is 5; with 5
   `0x5051790e(packet)` decides (not 0: a FileType +208 of 3 posted as 9 and any other kept back; 0: a 3 kept back
   and any other posted as 0; `0x50510c02..0x50510c28`); 4100, 4103 and 4105 post at once (`0x50510bc4`), 4107
   unless `0x505178bf` is 1 (`0x50510bc6`, its post `0x50510be4`), and 4098, 4099, 4101, 4102, 4104, 4109 and 4110
   go to REC's reply at once (`0x50510bd9`). E118
   and E120 (X, the rule; D where an address is given): the packet is 280 bytes with the fields past +106 64 higher;
   E118's loop also calls rec_file_start_process (`0x504f70fd`) and its record step is rec_file_destination_record
   (`0x504f6bae`), which counts the bits of RecordDevice +74 (0 logs `0x1e015001`, more than one answers 8062) and
   calls rec_make_file for bit 0 (`0x504f6c22`) and rec_file_tpc_record for bit 2 (`0x504f6ce0`); E120's task
   (`0x504d082c`) keeps the packet at sp + 8, frees the buffers itself and has no finish process. The rule finds the
   task as the static task of that opening whose record step reaches the DCF open's builder within three calls, and
   reads Q, the fields the loop tests, the post and the reply from it; it reads none on the other 16 images and throws
   on E122's image with the NoRecord test, the chain write's code or the registration's code changed (X,
   `test/test_facts.mjs`).
144. **The family's record steps, and who answers the chain write** (2026-11-11, D on E122; the rule's `record` part).
   rec_make_file (`0x5050ff88`) calls rec_file_record (`0x50510091`), or rec_file_record_pixshift_sr (`0x505102c5`)
   where the packet's +188 is not 0, and then, for a Status of 0 or 7937, the shot's DCF checkout unless the byte +137
   is set (`0x50516875`: `0x505668e6(Media, pExifParam)`, a status not 0 logged as `0x1e001001`), 8032 for a status of
   `0x9exx`, else the fnode's cancel (`0x505168bc`, code `0x36`); a Status of 0 ends in `0x5051690b`. rec_file_record
   keeps its file context in its own frame (364 bytes; the context at sp + 20, `0x505100bb`): +8 the DCF block (64
   bytes), +12 the chain write's block (108), +28 the entry's block (96), +16 / +20 / +24 the first cluster, the
   current one and the sector in it, +32 the fnode, +36 pExifParam, +40 the time record (pExifParam + 18404), +44
   HeaderSize (+196), +48 the size (BuffSize1 +176), +52 the bytes written, +56 / +60 the write's bytes and buffer
   (BuffAddr1 +172), +64 Media (+72), +66 the type (+208), +68 the record's +18594, +72 the mode. Its steps, each with
   the context in a0 and the Status +14 kept between: the lock (`0x505162c1`: semaphore REC_MEDIA, the word
   `0x60040e14`); the open (`0x505162f8`: the DCF block +0 1, +2 Media, +4 `xxxOLYMP`, +16 / +20 the stamp packed from
   the time record by `0x50168143`, sent with code `0x32` through the synchronous send `0x5004c303` to the queue of
   the word `0x600410de`, which holds 34 and which FILECLBK's loop reads, `0x50577a1a`; the fnode back at +24, its
   first letter `_` where the context's +68 is 1, TAKE's setting 35825 at the record's +18594, `0x5023273b` (I: the
   colour space), its extension from the table `0x6063e664` by the type, 1 `JPG`); the reservation (`0x50516481`:
   mode 2, then `0x50566a01(Media, the size, the mode's address)`, which calls the file system's allocation
   `0x5056f91d` and, where mode 2 finds no cluster, again with mode 0, in REC_FILE's own task; `0x50516911` puts the
   cluster at +16 and +20, or answers `0x50566ad4`'s status for none); the chain write (`0x50516511`); the buffer
   freed (`0x50517697`); the entry (`0x50516667`: the 96-byte recorder's block, finding 122: +4 4, +6 Media, +8 the
   folder's cluster, +16 the name, +20 the mode, +24 the size, +28 / +32 the stamp, +36 the first cluster, +42 the
   attribute `0x20`, the folder's entry place by `0x5055e702`; code `0x66`); where the packet's +180 is not 0 a second
   file of type 1 from +180 / +184 the same way; the registration (`0x5051679a`: the DCF block's +0 2, the fnode's
   +88 the kind from the table `0x6063e68c` by the type, +44 the first cluster, +48 the size; code `0x33`); the unlock
   (`0x505162d1`). The chain write: its post (`0x50516530`) fills the block (+6 Media, +8 the cluster, +12 the sector
   in it, +16 the sectors by `0x50568f79`, +20 the buffer, +28 the mode, +32 the cluster, +36 the bytes) and sends the
   16 bytes {the id in the word `0x60041144`, , `0x54`, the block} to FILECLBK's queue with REC's send
   (`0x505186eb`), without waiting; its wait (`0x5051661b`) then receives 12 bytes from the queue of the word
   `0x60041144`, which holds 85, REC_POST_FILE, adds the bytes to the context's +52, takes the block's +52 and +56 + 1
   as the next cluster and sector, and returns the 12 bytes' first halfword; the write repeats while that is
   `0xbb01`. FILECLBK answers that queue: its loop calls its reply (`0x50577e41`) with each request's status, and the
   reply, where the message's +0 is not 0, sends {the status, the message's +4, the message's +12} there
   (`0x50577e46..0x50577e5e`). So finding 105's "I: FILECLBK's" is read (D), and its `0xe13`: the lab had sent
   FILECLBK's `0xf1` reservation, E143's, where the family allocates in REC's task (what `0xf1` leaves that the chain
   walk misses is not read, ?). The media word `0x8010` takes other paths in every step (messages to the queue of the
   word `0x6004117c`, 113 TPC_DATA_EXEC, X by the name; not read further). E118 and E120 hold the same steps (X, the
   rule: each step by its form and its code), E120's inside rec_make_file (`0x504d08f7`, which has no rec_file_record
   function: the open's calls `0x504d09b8` and `0x504d0c42`).
145. **What S-RECIMAGE hands REC_FILE on the family** (2026-11-11, `src/lab/rec.mjs`; D on E122 unless tagged). The
   packet has no dump, so each field the lab writes is one the code it runs reads: Mode +68 4097 (rec_make_image's
   table, finding 102); pExifParam +124; HandleTarget +120 1 (the receive and the post index the abort table
   `0x618b9be4` by the packet's +12 and HandleTarget - 1, `0x5050bc20`; rec_bracket_update takes it from the request's
   handle list and gets pExifParam by `0x50228c02(HandleTarget)`, `0x5050d2ba`; I: the lab's one shot is 1); Media +72
   0 (the open's drive); FileType +208 1 as a halfword (the context's type, the extension table's `JPG`;
   rec_make_image_exec wants it not 3, finding 102); ImgAspect +136 1 (rec_bracket_update stores the record's +18672
   there for Mode 4097 with Dst 0, `0x5050d138..0x5050d187`; TAKE's fill reads setting 12417 into +18672,
   `0x50232967`, and the lab's store holds 1 on the three by default, X; since 2026-12-24 the lab hands the setting's
   value, finding 178; rec_jpeg_exec gives the buffer's size table ImgAspect - 1, `0x50519ec5`); RecordDevice +74 1 on
   E118 (finding 143); every other field 0 (I), NoRecord, Free and Dst among them: REC_IMAGE would hand a shot's last
   frame with Free 1 (finding 143; the bracket state's last frame is rec_bracket_entry's, not read), and REC_FILE
   replies with Free 1 as with Free 0 and Dst 0. rec_jpeg_exec (`0x50515ab1`) then runs natively in the lab's call as on
   the E144 family: the buffer's size from the record's image size (+18578, +18580, 0 in the lab: the table
   `0x6063ea10`'s first entry) and setting 53140 (`0x50519ec1`; X on E122: its second branch, the packet's +138 1), the
   buffer from REC's pool (`0x50517600`: pool 3 of `0x50516b3f` for Mode 4097 unless the record's +19304 is 17 or 18,
   `0x505175df`) at Addr +200, S-JPEGENC in rec_jpeg_make_image's place (the stream at Addr + 41984, Size +204), the
   header maker (finding 102), then `mov (204,a3),d1` and BuffSize1 +176 / BuffAddr1 +172 set from Size and Addr
   (`0x50515b6c`, `0x50515ba0`; the byte +160 would make them the second pair, +184 / +180). REC's post (`0x5050bc4a`)
   then sends it to REC_FILE's queue as REC_IMAGE's finish does (finding 143), and REC_FILE's reply is taken at REC's
   reply and answered as sent (ObjResponse 0: no requester in the lab), as S-RECREQ takes E143's. H-RECINIT runs REC's
   module init (`0x5050b8d0`, the function that ends `mov 8191,d0; ret` before REC_MAIN's task `0x5050b912`: four words
   set by `0x5050e9d9`, rec_file.c's words and a table of 100 cleared by `0x505105e7`, the queues of the words
   `0x6004113e` and `0x6004113c` bound to the flag of the word `0x60040f4c` by `0x50518dcd`, and `0x50516a9b` under the
   semaphore of the word `0x60040eac`, I: the pools; its one caller `0x50186ad8`), which returns 0 (X).
146. **REC_FILE natively on E122, E118 and E120** (2026-11-11, X: `test/test_storage.mjs --session` per body, 70 of 70
   checks on each; `src/fw/models.mjs` rec_native in exif_native's place, `src/lab/recheader.mjs` and the fact
   `rec_header` retired, recHeader kept as recFileFrame's reader of the header maker). With the clock set through
   each body's clock setting (2026-11-08 12:34:56) S2 gives `C:\DCIM\100OLYMP\PB080001.JPG`, 62,857 bytes (41,984 of
   the firmware's header, then the lab's whole stream, its SOI as APP1's last 2 bytes), from cluster 5 of the 32 KiB
   clusters; REC_FILE's requests reach FILECLBK as `0x32`, `0x54`, `0x66`, `0x33`, each answered 0, with no `0xf1`,
   and it allocates once itself (drive 0, 62,857 bytes, mode 2); its reply carries the status 0. The directory entry
   (refs/fat.mjs) has the fnode's size and first cluster, the archive attribute and the clock's FAT date and time
   (`0x5d68`, `0x645c`, the DCF block's stamp `0x5d68645c`); the Exif (refs/exif.mjs) is finding 104's: Make, Model,
   the three dates, Exif version `0230`, the maker notes `OLYMPUS` (14,072, 13,924 and 13,832 bytes), IFD1's thumbnail
   slot of length 0. The firmware's own image count is 1 and its fnode 1 the file in the same session, so S-CARD's
   list and count retire on the family as on the others (`src/lab/camapp.mjs` dcf_db): playback shows the database's
   pictures. A second S2 gives `PB080002.JPG` from cluster 7, count 2; PLAY shows it and PLAY again returns to the
   shooting screen; a third S2 gives `PB080003.JPG`, count 3, each with its own directory entry, Exif and decoding
   JPEG, the FAT's free count 2 clusters less per file and FSInfo's the same; the next session's numbering mount gives
   file 4 and counts 3. With the clock unset the name is `P1010001.JPG`, as S-RECFILE's was. Each picture logs REC's
   `0x1e001001` once, the checkout's (E122 from `0x505168b7`; the HLS media check-in does not run, as on E143), and
   nothing else. The stand-ins in use are H-EXIFINIT, H-RECINIT, H-RECFILE, S-EXIFPRM, S-RECIMAGE and S-JPEGENC;
   S-RECFILE and S-RECHDR are not. Also (X): `test/test_playinfo.mjs` 18 of 18 on each (two pictures, RIGHT, LEFT,
   the wizard, INFO's three views), `test/test_storage.mjs --hls` 21 of 21 on each (Format from Card Setup resets the
   firmware's count and the next picture is file 1 again; the card out and in), `bin/modelcheck.mjs` on the three's
   TFT and EVF (S2's file read back, PLAY, INFO, the menu, the count probe).
147. **Where the family's Exif takes the date, the exposure time, the F number and the ISO from** (2026-11-11, D on
   E122 unless tagged; the offsets in the EXIF parameter block, the tags the same on the three, E118's and E120's Tv
   and Av 92 and 148 lower, X: a scan of the same forms, E118 `0x50516ed2`, `0x50516f6b` and `0x504f3a3e`, E120
   `0x504f00b5`, `0x504f014e` and `0x504cde4a`). The serializer writes the tag table's values (finding 93), so each tag
   is whatever was stored at its offset before the header maker ran:
   - *The date.* TAKE's fill (`0x502324ec`, from `0x50226494`) copies the template (`0x502324f5`), reads its
     settings and calls the camera's clock read into the time record, `add 18404,a0; call 0x50167f73` (`0x5023325f`:
     so S-EXIFPRM's "I: TAKE's" is read); the EXIF set formats DateTimeOriginal +2313 from it and copies it to +2333
     and +1364 (finding 103). The lab does both natively: the dates are the clock's (X).
   - *ExposureTime +2356.* The EXIF set (`0x5052cda4`, called through `0x5052b51e` from TAKE's `0x50233f9f` and
     `0x502341d4` and from `0x50ad2a4d` and `0x50ad35ea`, in the play module's range, I): where the record's +18576 is
     58 or its Tv +18712 is -32768 it stores +18756 / 10 over 100 (`0x5052debd`), else it calls `0x505a4ae0(the tag,
     Tv, the record's +18714, +18716, the step)`, which clamps Tv between the two and converts it by the step, 256,
     128 or thirds (`0x505b6216`, `0x505b61f8`, `0x505b61da`); the step is setting 35818 (`0x5052ce6b`; 85 in the
     lab's store, X).
     TAKE writes Tv from the +4 of a record of its own (`0x502264a5`; `0x502336c4`, the record its shot's +60 points
     at; or its state's +1734 where the byte +1726 is set, `0x50233669`), and the two limits by `0x505bd5b5`, which
     copies the words `0x618d2678` and `0x618d2676` (`0x502328af`; I: TAKE_EXPOSE's, the function lies by the plan's
     calculation; -1536 and 3328 in the lab after the plan, X).
   - *FNumber +2396.* The EXIF set calls `0x505a4b3b(the tag, Av +18722, the record's +18724, +18726, the step)`
     (`0x5052df61..0x5052df8c`). TAKE writes Av from that record's +8 (`0x502264b7`, `0x502336e0`) and the two
     limits from settings 49418 and 50026 (`0x50232883..0x502328ab`; both 0 in the family's store in the lab and 761,
     the 12-40mm's F2.8, in E143's, X: I, the lens's).
   - *ISO +2406.* Not the EXIF set's but REC_IMAGE's: rec_bracket_update (`0x5050d111`) calls rec_bracket_update_iso
     (`0x5050d8cb`, from `0x5050d48b`). With the record's bracket byte +18644 1 the Sv it gives rec_bracket_after_trig
     (`0x5050dbe5`, where the byte +5262 is 0) is the record's +18720 on both of its paths: `0x5050da3b`, where they
     meet, reads the halfword at the record's +18720 again. What the two paths differ in is the packet: where
     `0x50517407(packet, record)` is 1 (Modes 4099, 4100 and 4106 with the record's byte +22041 1, and 8193 with that
     byte and the packet's +144 bit 13) its +212 gets +18720 and its +210 a value of +18574 and +4758 (not read);
     else, a still's Mode 4097 among them, +212 gets +18720 plus a term of +4758 and +210 gets +4758
     (`0x5050d9d6..0x5050da37`; I: 256 log2(+4758 / 256), from the constants 256.0 and 0.30103; E143's SvAdj and
     GainAdj in form, +38174 and +6594 in `docs/hle-gaps/4.3a.md` 4.3.4, where after_trig too takes +38174 alone, 4.3.5;
     +4758 is the template's 256 in the lab, X). With that byte not 1 after_trig is given the packet's +212 as
     `0x5050da91` leaves it from rec_bracket_update's argument (`0x5050da41..0x5050da7a`, not read). For Mode 4097
     (`0x50517407` 0) after_trig stores `0x505b6264(Sv)` in the tag (`0x5050dc18..0x5050dc22`). `0x505b6264` takes the
     Sv in APEX units times 256 (X on E122: 1024 gives 50, 1280 100, 1536 200, 2048 800, 3072 12800, and 0 to 512 its
     floor 25, E143's 25 in `docs/hle-gaps/4.3a.md` 4.3.5). TAKE writes +18720 from its state's +1478 (`0x502336e9`).
   - *Whether the lab can deliver them.* Not as on E143, because E143 delivers none of the three from a capture
     stand-in either: there the clock gives the dates, ExposureTime and FNumber stay the template's 0 and S-EXPOSE's
     values reach none of the record's exposure fields honestly (`docs/hle-gaps/4.3a.md` 4.3.4), and the ISO's 25 is the
     template's Sv run through REC_IMAGE's own task (4.3.5). On the family the dates are delivered the same way;
     the other three stay the template's for three reasons.
     (1) The EXIF set does not run: it divides by zero in a white balance helper of TAKE's state (`0x50212ef5`, the
     ratio of two gains, finding 103), so only its parts can run, as its dates do. (2) Its two conversions need the
     record's Tv and Av, which TAKE copies from a record of its own (from what it fills that one is not read, ?); the
     lab's only exposure is S-EXPOSE's plan, and on the family that plan is read at E143's offsets (+6, +10, +14 of
     the port's place of E143's plan record), where the family's record holds 1536, 0 and 0 (E122, E118; 1280, 0, 0
     on E120) under a Bv of 1792 at +0 (X): not a Tv, Sv and Av, which E143's 2052, 1536 and 1276 are (2052 + 1276 =
     1792 + 1536, X). The first absolute load into the family's record is at +20 where E143's is at +26 (X, a scan):
     its layout is another (I) and no rule reads it. The family's play sessions have no S-SCENE capture either, so
     INFO shows the release's default 1/125 s and no F number or ISO (`src/lab/camapp.mjs` still_record, finding 91).
     (3) The ISO is REC_IMAGE's, whose task does not run on the family (finding 145; the lab's block has the bracket
     byte +18644 0 and +18720 0, X: S-EXIFPRM writes no TAKE field there), and the F number's limits, the lens's, are
     0 in the store. So ExposureTime, FNumber, ISO and FocalLength stay the template's 0/100, 0/10, 0 and
     0/10, which `test/test_storage.mjs` now holds strictly, and finding 106's difference between INFO and the file
     stays. (Superseded 2026-12-23 by finding 175: the plan is read at the body's own fields since 4.4.11, the
     conversions run without the rest of the set, and the aperture limits are the mounted lens's. The set itself runs
     since finding 211: its divisor is the row count of IMG_PRECON's white-balance preset table, not a ratio of two
     gains.)
148. **Left open** (2026-11-11). REC_IMAGE's own task on the family (task 34, `0x50510a9f`: rec_bracket_entry
   `0x5050cf18`, rec_bracket_update, rec_make_image `0x50510c85`, the finish's table, pAlive's word cleared at
   `0x50510c38`), which would give Free, ImgAspect and the ISO natively: its bracket state and TAKE's fill of it are not
   read by a rule, nor is who starts the two tasks (H-RECFILE's act_tsk, I). (On E144, E148, E139, E145, E129 and E132
   the task runs since 2026-12-24, findings 177 and 186, and on the family since 2026-12-26, finding 196.) (The AE
   plan's layout and the EXIF set's conversions: done, `docs/hle-gaps/4.4.md` 4.4.11 and finding 175.) The record's
   other paths: the pixel-shift record, the second file (RAW + JPEG; its lack is named since 2026-12-24, S-NOORF,
   finding 178), the media word `0x8010` (the tethered PC, I), E118's rec_file_tpc_record, the fnode's cancel on an
   error (the lab stops the session on a status not 0). The checkout's pending entry (the HLS media check-in, as on
   E143). (The image's size and the thumbnail in the Exif: done 2026-12-24, finding 178.) What the lab's packet leaves 0
   that REC_MAIN would set (ObjResponse, the reply's two words, the callback at +28, which rec_file_record calls with 90
   for the modes 4108, 4099 and 4100 only, `0x5051020e`).
149. **E147's two stops on the HLS side, and its seams** (2026-11-11, `src/fw/models.mjs` E147 card_fs.hls; hle-gaps/4.8.md
   4.8.7's two failures; D unless tagged). *Format Card's Yes.* The symptom (X): with E143's keys after MENU (OK, OK,
   UP, OK, UP, OK) the application made no media control request (no TRA 1509 in S-TRAACK's log, S-MDACTRL not
   started), and the frames show the keys at work elsewhere: the first OK opens Card Formatting itself, with no
   "Select Card to Set Up" screen before it; the second takes the row its cursor starts on, No, back to the menu; UP
   wraps to Edit Filename, and the last three keys open and walk that item. Three candidates: the keys are E143's
   path and not E147's; the request's id or S-TRAACK's exec does not match on E147; the application's sender refuses
   (its check `0x50add973` before the request, E143's `0x50ac9072`). The first is the cause. The row's handler
   (`0x51183dc6`, E143's `0x511666f4`) asks which slots hold a card through a getter's vt[0] (the object from
   `0x50b15f5f`; E143 `0x50b0049f`) and picks the page by the answer: 10, both, page 587, the card choice (E143's 578);
   2, the first alone, page 668, its Card Formatting (E143's 627); 8, page 669 (628); anything else no page. X: the
   getter asks a media API (`0x503fab11`, E143's `0x503f0b4d`) for the media 0 and 1 and answers 2 on E147 (page 668
   is opened, `0x51179157(8, 668)`) and 10 on E143 (578): the OM-3 has one slot (its file layer one drive, `cmp 1,a2`
   at `0x50896d7a`, E143's 2); that the lab's E143 counts its second slot, which holds no card, is S-CARD's mount
   state for it (hle-gaps/4.8.md 4.8.3, I; since hle-gaps/4.8.md 4.8.12 the second slot is empty by default and E143's OK opens
   the card's Format Card at once, X there). With the keys of E147's own path (OK, UP, OK, UP, OK) the request reaches
   S-MDACTRL (TRA 1509, command 1, media 0) and the format runs (X), which rules the other two out. The fix is not
   another list of keys: the path is found on the screen (finding 153).
   *The card input.* The symptom (X, with the lookup as it was): `TypeError: Cannot read properties of null (reading
   '3')` in the card input's search for the switch's control row (`src/lab/play.mjs` card_input, `x.uiin[3]` over the
   firmware switch rows). Three candidates: a row before the card switch's has no UI_IN code on this body; E147's
   tables lack `0x1506`, so there is no row to find; the block's switch code is not E147's. The first is the cause:
   once the body's key matrix replaces E143's (apply_uiin_layout), a code its tables lack leaves its row not wired,
   without a UI_IN place; of the switch rows the search walks E147's lack five, `0x2007`, `0x1518`, `0x2006`, `0x300a`
   and `0x2003` (X; they also lack 17 codes of key rows, which it does not walk), and the row of `0x2007`
   comes before the row of `0x1506`. `0x1506` is in its tables (group 0 byte 0 bit 4; E143's group 1 byte 1 bit 0)
   and its file layer registers it with UI_IN (`0x50896d7e`), which rules the other two out. So finding 126's
   inference holds, now X, and its fix (`x.uiin?.[3]`) is the fix; the other readers of a row's code refuse a row not
   wired first or test for the place (X, a search of `src/lab`), all but S-BOOTKEY's read of the power row
   (`src/lab/play.mjs` boot_key_bring_up), a row wired on all 19 bodies (X).
   *The seams.* E147's block is E143's by the rule E146's was made by: each function S-MDACTRL and S-MEDIA call, and
   the senders and the reactive whose ids and sizes they rely on, paired by the map and compared with E143's
   instruction for instruction, absolute addresses and source line numbers masked: identical but for E146's three ids
   (the request TRA 1509, the progress 1511, the result 1512), the API's reply queue halfword (`0x60043180`, read at
   `0x503fa89d`) and UI_IN's level getter (`0x501570c5`: 7 groups, the special codes `0x1901`, `0x1909` and
   `0x1906`). Its end sets the flags 15261 and 15262 for both media kinds as E143's (`0x50d08056..0x50d080a2`) and its
   file layer registers both switch codes (`0x50896d7e`, `0x50896d90`), though its UI_IN tables hold `0x1506` alone.
   X (`test/test_storage.mjs --hls` and `--session`, 21 of 21 HLS checks): the menu's format within 1,929 ms of lab
   time, the card input refused while it runs, FAT32 `OM SYSTEM` again, the counts reset, back to the menu, and after
   MENU S2's picture on the card as its first file; out and in, the mount 924.1 ms after the insertion, 803 shots
   before and after, then S2's picture on the card. The E143 line's checks (E143, E146, E147, E148) gained those
   three, the refusal and the two pictures, which the E118 family's had (21 of 21 on each).
150. **E148 is of E143's line here, not of its family's** (2026-11-11, `src/fw/models.mjs` E148 card_fs.hls; D unless
   tagged). Of the E144 family's thirteen images E148 alone holds no OlyHfwOpeMdaCtrlProcessEvFw (X, finding 127): its
   OlyHfwOpeMdaCtrl sends the media control's start as a transaction (`0x50847f19`, E143's `0x50ac937f`; its class
   ctor `0x5084029e`), and its CmpCst_Function takes it (rcvReqFncMediaCtrlStartComplete `0x50a6c61c`, E143's
   `0x50cec0ff`, 492 instructions the same but for one id and two line numbers). So its block is E143's, by the map
   from E143 and the same comparison: the reception's getter, creator, slot 2 and receive body, operator new, the
   three event constructors, getMediaCtrlCBC, getMediaProgress, executeMediaFormatStart, the flag setter and the
   mount state's getter and setter are E143's instruction for instruction but for ids and line numbers. Its ids are
   one higher: the request TRA 1512, the progress 1514, the result 1515, and 698 and 712 where E143 has 697 and 711.
   api_media's format takes one drive (`cmp 1,d0` at `0x502d6139`) and reads the reply queue's halfword `0x600417f8`
   (`0x502d61af`); the media status (`0x502d64ad`), UI_IN's level getter (`0x5010ff98`) and the module event post
   (`0x50025611`, behind another opening) are E143's shape, not its bytes. Its menu is ListMenu too
   (`src/fw/facts.mjs` listMenu) and its card one slot: MENU opens on Card Formatting, and OK opens it without a card
   choice, as E147's (X). X (21 of 21 HLS checks, `--hls` and `--session`): the format within 1,929 ms, the card
   input refused while it runs, FAT32 `OM SYSTEM`, the counts reset, back to the menu, S2's picture on the card after
   it; out and in, the mount 890.8 ms after the insertion, 826 shots before and after, S2's picture after. S-MEDIA's
   and S-MDACTRL's log now names each event by the id its constructor stored (`src/lab/media.mjs`), where it printed
   E143's 697 and 711.
151. **The E144 family's application formats the card itself: its forms, and the rule's reach** (2026-11-11,
   `src/fw/facts.mjs` mediaHls, `test/test_facts.mjs` MEDIA_FOUND; D at E144's addresses unless tagged; answers
   finding 127's "?"). The family's media control is the E118 family's design: Card Setup's Format calls the start
   (`0x5084a9bb`, d0 the command, d1 the media; X: 1 and 0 at Yes), which registers a process with the event manager,
   and the process's handler (`0x5084a3a1`) takes the file module's progress and the API's reply. E144's differ in
   forms the rule did not read, and in what the handler does:
   - the start takes a second media on the stack (`movhu (104,sp),d0`) and opens `mov a0,(28,sp); mov a1,(32,sp);
     movbu d0,(36,sp)` where E122's stores at 24, 28 and 32; the rule takes the three stores at any N, with the
     process's file loaded within 0x60 bytes: one such opening on each of the 15 images that hold the class (X);
   - the handler is a machine of two steps (the process's +40): for a media whose status (`0x502d2fa9`) has bit 7
     clear it first sends a media API (`0x502d3982(3, {media, 0xffff})`, not read) and waits for that reply; then, or
     at once, it calls the command's API through the dispatcher (`0x5084aba0`; X: at once in the lab, whose card is
     mounted: the dispatcher is called once at Yes and `0x502d3982` not at all). At the format's reply with status 0
     it sets the slots' format flags itself, 15261 and 15262 for the media kinds 4 and 8 whose status has bit 0 clear
     and whose mount state is 8 (`0x5084a5f2..0x5084a636`), which on E143 is the function component's end (hle-gaps/4.8.md
     4.8.3); posts the progress at 100 and the result (kind 72); and sends the camera base two requests: 611 (+32 1;
     its closure has no function) and 590 (+32 a code from `0x50849bc7`, +36 1), whose closure holds `0x5084a2b1`
     and the result callback. `0x5084a2b1` is E122's `0x506a7c9e` (the callback's post, then `0x508f84f7(15, 0)`,
     whose (15, 1) the start made), the closure's class (`0x50878f17`, vt[0] `0x50878f59`) E122's instruction for
     instruction, and the event's base stores the closure at +28 (`0x508372d6`), so MEDIA_LIB's numbers hold;
   - the handler posts to the camera base four times, three after the trace the rule's sites are told by: the
     format's two (returns `0x5084a76a` and `0x5084a99c`), and on the path of another command or an error one
     without the trace (`0x5084a86b`, the rule's `other`, which stops the session) and then two with it
     (`0x5084a8e0`, and `0x5084a99c` again). A format's sends are the first and the last, as S-MDAEND takes them;
   - OlyHfwReception is a static object (`0x6218ae04`) on E144, E139, E142 and E140: its creator `0x50878729` is
     `mov (F),d0; cmp 0,d0; bne; inc d0; mov d0,(F); mov OBJ,a0; call CTOR; mov OBJ,a0; ret` and loads no file. The
     rule finds it by that form and tells the class by its vtable: a constructor of E122's form (`0x5087868c`),
     slot 1 (`0x508787b5`) and slot 2 (`0x50878a66`) calling one body with `clr d0` and `mov 1,d0`, and a slot
     that loads the class's file (slot 5, `0x50878ada`, at `0x50878b37`). Two static creators of the form with a
     constructor of that shape on those four images, one on the eleven others (X), the vtable telling which;
   - the HLS mount state's getter and setter compare four media kinds on E144, E139, E134, E137 and E125 (`cmp
     4,d0; cmp 1,d0; cmp 32,d0; cmp 8,d0`, `0x508491e1` and `0x508493a5`), the getter reading kind 8 from kind 1's
     word (`0x61e4336c`); the rule reads the kinds as a list and pairs the getter with the setter's first word
     (`0x61e43360`);
   - the card switches: every body registers `0x1506` and `0x1518` with UI_IN from its file layer, and other
     switches the same way from elsewhere (`0x121c`, `0x101`, on some `0x2006`), and six of the family register
     `0x80` with another module and ask other getters for it. The rule had taken every code so registered and asked
     for, so it found no single level getter there, and on E144 it would have taken `0x101` for the first slot. It
     now takes the codes the SD driver asks for: the asks within 0x8000 bytes of the storage rule's SD command layer
     (X, the 19 images: the driver's asks lie 0x17db to 0x3214 bytes after it, every other ask of a registered code
     at least 0x57616 bytes away).
   The mount notification is read as it was (`0x5084a059`, id 712, sent the states 2, 4 and 8 at `0x509379c4`,
   `0x50937930` and `0x50937841`). The rule reads every part on all 15 images that hold the class (X: the E118
   family's values unchanged, `test/test_facts.mjs`; E144's against the values read by hand above), so E133, E145,
   E129 and E132 have the fact too; their sessions were not tried here (finding 157 runs them). hle-gaps/4.8.md 4.8.7's
   "no `CmpCst_Function.cpp`" on E144 is wrong: its block holds the file name at `0x60c543f5` with 109 loads (E143 160,
   E148 163; X), a function component without the media control.
152. **The family's HLS side in play** (2026-11-11, X: `test/test_storage.mjs --hls` per body, 21 of 21 checks on each
   of E144, E139, E134, E137, E142, E140, E125 and E130, the E118 family's checks; `src/fw/models.mjs` card_fs.hls
   'rule'). On a blank 8 GiB card after S2's picture, MENU and the walk (finding 153): Card Setup is the Setup Menu's
   first row, five tabs below Shooting Menu 1, on all eight; OK opens All Erase and Format, and on E139, E134 and E125
   first a "Select Card to Set Up" screen, passed with OK; Format, and Yes from the confirm's No. The application's
   start with command 1, media 0; the card input refused while the format runs; the first request to the camera base
   logged without a closure and the second's closure run through its class's vt[0], which takes the application from
   Busy to the shooting screen (the ids 611 and 590 on E144, E139, E137, E142 and E140, 12986 and 12965, E122's, on
   E134, E125 and E130; the closure functions E144 `0x5084a2b1`, E139 `0x50805924`, E134 `0x50829d48`, E137
   `0x507b818a`, E142 `0x5075e3be`, E140 `0x5075e0a5`, E125 `0x507a028c`, E130 `0x506fff1b`). The format within
   1,845 to 1,847 ms of lab time after Yes on the first five and 623 ms on E134, E125 and E130 (50 ms steps). Read
   back independently (`refs/volume.mjs`): the insertion's FAT32 volume again (`OM SYSTEM` on E144, `NO NAME` on the
   seven others) at 8192 with 32 KiB clusters, the root empty, the picture gone, 260,351 of 260,352 clusters free in
   the FAT and FSInfo; the firmware's image count 0, its next file 1, the remaining shots the fresh card's; S2 then
   writes the first file again. The card out: the drive unmounted (detect state 1, the HLS mount state 0), UI_IN's
   `0x02021506` with the level 1, the screen changed, a second removal refused. The card in: sd_mount initialises the
   card again, the FAT mount 795 to 824 ms after the insertion on E144, E139, E137, E142 and E140, 285 and 290 ms on
   E130 and E125 and 55 ms on E134 (why they differ is not read, ?), the boot sector unchanged, the count and the
   whole screen as before the removal; S2 then writes its picture. The sessions of `bin/test.mjs` that these bodies
   already had (E144, E142, E134, E137, E125: `--session`) now run the HLS checks at their end, and E139, E140 and
   E130 run `--hls` there. E143's and E146's checks (with the three finding 149 adds, 21 of 21 each) and the E118
   family's (21 of 21 each) pass with the walked path (X).
153. **The menu's path to Format, found on the screen** (2026-11-11, `src/lab/menuwalk.mjs`, `test/test_storage.mjs`
   walkToFormat and menuWalkUnits; answers finding 129's open point by another road than the menu's tables). The
   tests reached Format by key counts (E143's six keys, the E118 family's six), which is what stopped E147, and no
   count fits the bodies: the item is on the opening page (the ListMenu bodies, the E118 family) or five tabs down
   (the E144 family), a card choice comes or not, the confirm is direct or behind All Erase. The lab already records
   what the firmware draws on every body: the port places E143's DrawText (`0x510ab0f9`) and rectangle fill
   (`0x510bceba`) in all 18 other images (X, `src/fw/ports.mjs`), and `src/lab/menu.mjs`'s observers log each call's
   string, box and graphics context (draw_log). The walker reads the screen from that log (the texts since the text
   layer's last full clear, each at its box) and walks by the items' names in the session's language: the row Card
   Formatting or Card Setup, the screen Select Card to Set Up (left with OK), the row Format Card or Format, the row
   Yes. Where no goal is on the screen and the cursor is in no list it goes down the tabs, until the first screen's
   texts come back (refused); a goal's row with the cursor outside the list takes RIGHT, another row one UP or DOWN,
   and the screen is read again after every key. The cursor's row is read from the composed frame, as a user sees
   it: a row's band is the colour most pixels have in the strip left of its text; in a list of three rows or more
   the rows but at most one share a band and the other has the cursor; in a shorter one a row of the page's colour
   (the band one pitch above the list) is unselected, and where every row is off it the rows are bars, told by the
   bar colour a longer list showed before, or refused where none did. That every body marks the cursor's row by its
   band is I; X on the fifteen bodies the tests walk: the ListMenu bodies draw every row as a bar and the cursor's
   in another colour, the E144 family's others a yellow bar over the page with the row's text in another colour,
   E122 a frame around the row. The rule is kept honest by what follows the last key: the media control's start with
   the format's command for media 0, which the tests check; a walk to another row would start nothing or another
   command, which stops the session. X: the keys it finds are E143's and E146's old six (OK, OK at the card choice,
   UP, OK, UP, OK; with one card no card choice since hle-gaps/4.8.md 4.8.12),
   five on E147 and E148 (no card choice), RIGHT, OK, DOWN, OK, UP, OK on the E118 family after a
   picture, and on the E144 family five DOWNs, RIGHT, OK, (OK at the card choice,) DOWN, OK, UP, OK. It is not a
   decode of the menu's tables: the E144 and E118 families' Menu_Viewer tables stay undecoded, and the walker knows
   an item only by its name on the screen.
154. **Left open** (2026-11-11). The second slot on every body (E139, E134 and E125 show the card choice; their second
   slot is modelled since, finding 161; the walker takes the first card, and the rule reads the first switch alone; on
   E143 and E146 modelled, hle-gaps/4.8.md 4.8.12); the media control's other commands (Card Setup's All Erase: finding
   212) and the handlers' other ends, which stop the session; the E144 family's first step for a media whose status has
   bit 7 clear (`0x502d3982`, not read, not reached in the lab); the camera base's own work for 611 and 590, and where
   the family returns after a Format on the camera (the lab's is the shooting screen, as the E118 family's, ?); E133,
   E145, E129 and E132, whose facts the rule now reads but whose `card_fs.hls` is not set (set and run since, finding
   157); an SDXC card on any of these bodies' HLS sides (run on E148 and E139 since 2026-11-22, hle-gaps/4.8.md 4.8.19,
   not tried on the others; E144 stopped with one before its application started, hle-gaps/4.8.md 4.8.7; since
   2026-12-14 the default `--cpu-faults lenient` runs on past that divide under A-CPU-DIV0, `emu/FIDELITY-NOTES.md` 3.2,
   its HLS side not tried); why the card's mount after an insertion takes 55, about 290 or about 800 ms by body; the
   walker's limits (the items' English names, a cursor marked by the row's band, a draw log kept to its last 2,000
   entries: a screen whose full clear has left the log is refused); `bin/nav.mjs` and the browser player have no such
   walk.
155. **E122's erase after the round's merge: the mount state word, and a Yes that waits on a timer the lab does not
   run** (2026-11-12, `src/fw/facts.mjs` mountState, fact `mount_state`; `src/lab/camapp.mjs` S-PLAYSEQ's isProtect;
   `test/test_erase.mjs` ERASE_YES_UNTIMED; D on E122 unless tagged). *The symptom.* At master `4e08ef9` E122's
   test_erase passed 8 of 31 checks, not the 13 the merge saw: PLAY showed no picture (the DCF database counted three,
   the list none), and test_playinfo passed 1 of 9 and `test_storage --session` 53 of 61 (X). The re-port of
   `4e08ef9` had placed E143's SD mount state word `0x60360bfc` (S-CARD's first CARD_STATE word, which it sets to 8)
   on E122's `0x601f1e06` and E118's `0x601dd7ca`, bytes of the image copy (X: the map's votes for E122's
   `0x616022d8` and `0x616022e4` tied at 4 each, so `src/fw/place.mjs` took the walks' pairing of those data bytes as
   code; every earlier port had `0x616022d8` and `0x615e04a4`; that round 5's literals, which seed the maps, made the
   tie is I). The rule mountState places the word as the mount state's setter stores it for medium 4 (finding 138's
   setter, mediaHls's `mount.set`; one on each of the 19 images, X), the same as the map on the other 17. With it
   E122 is back at the merge's 13 of 31: Delete opens the erase dialog, UP puts the cursor on Yes, and OK draws Yes
   pressed and sends nothing (X: the frames; no request executed, no erase). *The cause.* E143's Yes handler calls
   PlaySingleFrame::eraseCurrent at once (X: its API wrapper `0x50b4b697` from the GUI, then `0x50b6fa0b`, request
   21); E122's reaches neither its wrapper (`0x50711813`, API `0x3020d`) nor eraseCurrent (`0x507330b4`), X. At OK
   it arms a GUI timer (X, the instructions only OK runs: `0x50cf2b9b` -> `0x50baa781`, which fills a slot of the
   ten-slot table `0x6160c2f0` with the callback, the period and the start from the tick count `0x6160cb98`), so the
   action waits for the timer. The GUI's timers are served by the task `0x50bb0afc`, woken through the semaphore its
   10 ms tick `0x50bb0aca` signals; the tick is a cyclic of the OS layer (id 10: created `0x507428f2` ->
   `0x506d9288`, which answers its id, and started `0x506d931c`, which answers 0, X at the start), and that layer's
   start gives a cyclic below 1000 ms to the software timer driver (`0x506a47a5`: `0x50065e8a` with kind 1 and the
   callback `0x506a48fa`; from 1000 ms on the long timer set `0x502efa48` that S-LONGTIMER observes,
   `0x506a478b`). The driver's own 2 ms service (`0x500662bb`, kind 128) runs on its
   hardware entry 0, which its init starts (X: `0x500660cc` -> `0x500640ba`, `0x50064118`): channel 0 of a second
   timer unit, ctl `0x9b800010` 1, reload `0x9b800014` `0x21`, IE `0x9b8000dc` bit 0, status `0x9b8000c4`. The lab
   models the timer block at `0x98900000` alone; at `0x9b800000` it has plain storage (X: the words read back as
   written), so the unit never counts, the service and the entry's
   callback (`0x50066025`) never run, and E122's tick count stays 0 where E143's (`0x603679d0`) counts the lab's ms
   (X). This is `src/fw/board.mjs`'s "source not read" of the family's software timers: read now, not modelled; every
   software timer of the family, the GUI's among them, is stopped in the lab (I for the others). The other
   candidates do not hold: the key order (UP puts the cursor on Yes, X), a request through a sender S-PLAYSEQ does not
   observe (none at all is executed at OK, and eraseCurrent's entry is not reached, X), the erase fact's form or a
   restriction (S-PLAYSEQ's erase with E122's fact erases each picture natively, X below). *What changed.* E122
   stays in ERASE_NATIVE: test_erase holds the inert Yes strictly once (Delete, UP, OK: the dialog still open, no
   request executed, nothing erased; PLAY twice back to the picture) and then erases through S-PLAYSEQ's erase after
   the dialog opens and MENU closes it (before OK the GUI takes MENU, after it neither MENU nor 2 s of lab time close
   the dialog, X). Each erase then runs natively with E122's fact: the file's entry deleted, its chain and the free
   counts, the emptied folder, No Picture, and S1 and S2 after PLAY take 100-0001 in a new folder (X; so E122 joins
   SHOOTS_AFTER_PLAY; the set is gone since finding 171: every native body does). E118 and E120 are in ERASE_YES_UNTIMED
   too: their OK sends no request either (X: `test/test_playinfo.mjs`, which since the merge expected the refusal of
   request 21 there and the erase on E122: 20 of 21 on E118 and E120, 19 of 21 on E122 with the mount state word placed;
   it now holds the open dialog and both files). S-PLAYSEQ's answer to the family's synchronous isProtect (303, finding
   109) is now the shown picture's attribute, bit 0, as S-PLAYCOMP's isProtect has answered since finding 139 (it
   answered 0 whatever the attribute, finding 142's open item): on E122 Delete on the picture the DCF edit locked then
   opens no dialog but ID_ST_PROTECT_BLINK_SINGLE (X; the first evidence for 303's name, finding 109's I), whose blink,
   which E143's GUI ends within a second, stays through MENU, PLAY, OK, LEFT and RIGHT (X; I: on a GUI timer as well),
   so test_erase does not press Delete there on E122. *E118 and E120.* Their Delete opens the dialog (finding 138's
   "why, ?" is the DCF database holding the pictures since finding 146, I), and their erase stays refused: their builds
   hold no `mov ID,d0` of the object delete's API id `0x7000f` nor of the attribute's `0x70012` (finding 140; X, a byte
   scan: no `0x70012` at all on E118), so pictureErase reads no fact, and neither change here gives them one (finding
   174 finds the functions by their trace names). X (each in the worktree, after `bin/port.mjs all`): test_erase E122 35
   of 35 checks, E143 31, E130 31, E118 and E120 3 each; test_playinfo E122, E118 and E120 21 each, E143 and E130 20;
   `test_storage --session` on E122 70 of 70; `bin/test-pure.mjs` all passed (firmware facts 1513 of 1513). Open: a
   model of the second timer unit (its IRQ and ISR are not read), after which the family's Yes would be expected to send
   request 21 and ERASE_YES_UNTIMED to go; the place.mjs fallback that took a tied vote's data bytes as code, which can
   misplace other words (E122's re-port at `4e08ef9` also changed six other places, `0x50416123`, `0x5019868e` and
   `0x50c9d778` among them, X; not checked here). The fallback is closed (2026-11-23, `docs/hle-gaps/4.8.md` 4.8.25): a
   split vote in the copy moves with its neighbours, which give `0x616022d8` and `0x615e04a4` without the rule; the six
   other places were not of it (round 5's literals). 2026-11-23: the second timer unit is modelled
   (`src/dev/timer2.mjs`, docs/hle-gaps/4.7.md 4.7.14: IRQ 24, ISR `0x50064440`, clock 19 at the lab's 16384 Hz); E122's
   tick count advances, its Yes erases through the dialog and its protect blink ends, E118's and E120's OK sends request
   21 (refused, no erase fact; native since finding 174), and ERASE_YES_UNTIMED is retired (X).
156. **REC_FILE natively on E145 and E132** (2026-11-16, `src/fw/facts.mjs` recFileQueue and recFileInline, fact
   `rec_file`; D unless tagged; finding 136's stop). *E145.* recFileQueue reads the family's version with the loop
   inlined where the image holds the packet dump's string and neither the start's nor the finish's one trace lies in a
   function of its own: the static task whose own code holds both (task 30 `0x503cf34b`, traces `0x503cf38c` and
   `0x503cf438`), its packet at sp + 8 in a3, its loop opening `movhu (0x60041682),d0; mov a3,a0; exth d0; call
   0x503ca2b6`, and the record step the last call before the finish's trace with its status kept (`0x503cf42d` to
   rec_file_destination_record `0x503cf915`, `mov d0,d2` at `0x503cf432`, the lab's handled); the loop ends as the
   family's (the reply `0x503ca242` where Free +286 is set, from `0x503cf500`; a status of 8064 to 8191 ends it).
   Finding 136's two parts the family's forms do not take: the date set, `add 4089,a2; mov (8,sp),d0; add 24844,d0;
   mov d0,(12,sp); mov a2,a0; mov d0,a1; mov 0x4200,d0; call` (`0x502ed925`), E142's form with the block reloaded
   first, now EXIF_DATES_Q's fourth (X, test_facts: still one hit of the four on each of the nine bodies the rule
   reads); and the crop area, which E145's header maker makes itself (`0x503d6c0e..0x503d6d12`): for the inlined loop
   the rule wants no divide by a crop area in either header maker and gives crop `[]`, as recFileInline does. The rest
   by the family's reads: the packet's fields E134's (300 bytes, FileType +296), the one file context `0x61d31528`
   (rec_file_record's), the template `0x61cf6b34` of 28,120 bytes, the time record +24844, DateTimeOriginal +4089,
   DigitalZoomRatio +4224, the post `0x503ca306`, the clock setting `0x500f742c`. *E132.* recFileInline takes a record
   step that is not rec_make_file where it is rec_file_destination_record, the function of that trace (kind 0x3101),
   which takes the packet in a3, keeps RecordDevice's address at (16,sp) (`mov 82,a0; add a3,a0; mov 0,a1`,
   `0x503acf26`; `mov a0,(16,sp)`, `0x503acf30`) and calls rec_make_file (`0x503acb85`) where its bit 0 is set (`mov
   (16,sp),a0; movhu (a0),d0; and 1,d0; cmp 1,d0; bne; mov a3,a0; call`, `0x503ad015..0x503ad021`; bit 1 leads to
   rec_file_wifi_record_start's part, `0x503acfb1`, not run with the lab's RecordDevice 1); RecordDevice +82 is
   therefore read, and the lab writes it (1, the card) where on E130, E133 and E129 the fact gives it null. Its
   rec_jpeg_exec (`0x503b3092`) is a second form: the packet in a3 and the shot's record in a2 (`mov a0,a3; mov
   (152,a3),a2`), the buffer kept in d3 (`mov d0,(260,a3); mov (8,sp),a0; mov d0,d3`, `0x503b30ea`) and after the
   header maker three pairs, +224 / +228 where the byte +192 is set and +206 is not 2, +248 / +252 where +206 is 2,
   else BuffAddr1 216 and BuffSize1 220 (`0x503b3186..0x503b31bc`); what sets +206 on the camera is not read, and the
   lab's packet, zeroed, leaves it 0. Its date set is E129's order (`0x502db5cc`), its template `0x6263a2a0` of 34,180
   bytes, the time record +30336; the other parts E130's (284 bytes, the registration `0x503b3cd0` where the context is
   read, the reply `0x503a7c2e` from `0x503acb5e`). Two refusals pin the forms (`test/test_facts.mjs`: E145's record
   step's status kept in d3, E132's destination record testing bit 1). *The sessions* (X: `test/test_storage.mjs
   --session` per body, 32 and 33 checks, in `bin/test.mjs`; refs/exif.mjs and exiftool). With the clock set
   (2026-11-08 12:34:56) S2 gives `C:\DCIM\100OMSYS\PB080001.JPG` on E145 and `C:\DCIM\100OLYMP\PB080001.JPG` on
   E132: 62,857 bytes, 41,984 of the firmware's header, then the lab's stream, from cluster 5. E145's Exif: Make `OM
   Digital Solutions`, Model `TG-7` (the string in the image, D: body `0x5f420`), Exif version 0231, the maker notes
   `OM SYSTEM` (15,196 bytes; CameraID `OM SYSTEM CAMERA`, CameraType2 `TG-7`) and an XMP segment after the Exif,
   as E144's. E132's: Make `OLYMPUS CORPORATION`, Model `TG-5K` (body `0x5cda8`; the maker notes'
   CameraType2 is `TG-5`), Exif version 0231, the maker notes `OLYMPUS` (23,252 bytes), no XMP; REC_FILE's reply taken
   with status 0 and the context's stamp the clock's. On both the three dates the clock's, AspectRatio 4:3,
   DigitalZoomRatio 1 and IFD1's thumbnail of length 0, read by exiftool without a warning (with its validation 9 minor
   ones on E145 and 8 on E132, and the thumbnail's length, as E130's). With E145's template bytes the header maker
   makes its area without a fault; which branch of its aspect code it takes is not read. S-RECFILE is not in use on
   either (H-RECFILE), so it is in use on no body now. `bin/modelcheck.mjs` passes on both (the TFT; E145 1362
   shots, E132 9999, one file read back each), `test/test_playinfo.mjs` (17 checks each) and `test/test_erase.mjs`,
   where eraseCurrent now runs natively on both (ERASE_NATIVE; 30 of 30 checks each, no Delete dialog, as E129's).
   Open on the two as on the others (finding 136): REC_IMAGE's own task, RAW (refused by name, finding 178), the shot's
   DCF checkout (the thumbnail since 2026-12-24, finding 178; four shooting values since 2026-12-23, finding 175); the
   HLS side on both is finding 157.
157. **The HLS side on E133, E145, E129 and E132** (2026-11-16, X: `test/test_storage.mjs --hls` per body, 21 of 21
   checks on each, the family's checks; `src/fw/models.mjs` card_fs.hls 'rule'; answers finding 154's "not tried").
   The rule's facts (finding 151) run unchanged on the four: no stop was the firmware's or the rule's. Four were the
   test's, each read to its cause:
   - *The start's date and time setting.* The TG-7 and both TG-5s start in it on an unset clock (GUI `0x1103`,
     findings 17 and 24), which the family's test did not answer: on E145 its S2 there (the GUI at `0x0108`, the
     clock warning's state) ran S-RELSEQ's START_SHOOTING_PICTURE past its 400,000 stub calls (no longer: finding 179);
     on E132, whose setting has Set and no Cancel, neither MENU nor S1 left it (the state stayed `0x1103`, X), so MENU
     did not leave the shooting screen and the card out did not change the screen; on E129 and E145 the card in did not
     bring back the screen of before the removal (the count the same; what differed is not read, and with the setting
     answered it does). The test now answers it as `bin/modelcheck.mjs` START_PROMPT does (MENU on E145 and E129, UP and
     OK on each of E132's five fields), then S1 for the clock warning (`familyStart`).
   - *The TG-5s' canvas.* Their GUI draws on a 640 x 480 canvas (the text layer's full clear `0,0 640x480`, X) which
     the VSC scales to the TFT's 960 x 480 area: the three OSD planes' scaler control 1 and horizontal step 2728, 4
     ceil(639 x 1024 / 960), the vertical one to one (X: the written words; the composite 960 x 480). So no clear
     covered the frame and the walker refused every screen. It now takes the OSD planes' scaler
     (`src/lab/display.mjs` VscDebug osd_steps, from the written bank: that the channel latches it unchanged is I) and
     reads the texts on the canvas and each row's band on the frame at the pixels that sample it
     (`src/lab/menuwalk.mjs` canvasOf, the compositors' sampling). One to one on the other bodies' TFTs (X: E143's
     channel 2, E144, E148, E122).
     The GUI's layout on that canvas is the TFT connect's (layout 0 by CCommon::resetCoordinate on the TG-5s, where
     WinMain's 1 is 80 canvas pixels wider): nav, which had not sent the connect, lost the value column and cut "Set"
     until 2026-11-24 (`docs/hle-gaps/4.7.md` 4.7.22).
   - *Short tabs.* The TG-5s' Shooting Menu 2 has two rows and their Custom Menu one (X, frames), where the walker
     read a tab with no goal only as a list of three rows or more; and their pages' title and footer, drawn alike at
     the same left edge 431 pixels apart, made a "list" of two. A screen with no goal is now read by its longest list
     of two rows or more at a pitch under twice the rows' height (of lists as long, the smallest pitch), and where
     there is none, by the text at the first row's place a longer tab showed, as a list of one (its cursor read
     against the page above it, as a short list's).
   - *E133's fast format.* The test tried the card input after the walk, when E133's format had ended (X: running
     about 190 ms into Yes's press, over by 400 ms), so the input was taken: the card went out, the shots query
     answered 0 and S2 after the format wrote nothing. The test now tries it at the first look after the start,
     150 ms into the key's press; the format is then running on all four (X).
   In play, on a blank 8 GiB card after S2's picture: Card Setup is the Setup Menu's first row, five tabs below the
   first on all four (E133: Shooting Menu 1, a second shooting tab, Movie, Playback, Custom; E145 and E129: Shooting Menu
   1 and 2, Movie, Playback, Custom; E132: a tab of its own first, Normal, Off, CALS, then Shooting Menu 1, Movie,
   Playback, Custom); All Erase and Format, no card choice (one slot); Yes from the confirm's No. The application's
   start with command 1, media 0, the card input refused while the format runs; the first request to the camera base
   logged without a closure, the second's closure run through its class's vt[0], which takes the application from
   Busy to the shooting screen: 611 and 590 on E145 (E144's ids), 12986 and 12965 (E122's) on E133, E129 and E132;
   the closure functions E133 `0x506f0071`, E145 `0x506b7c5d`, E129 `0x50688b46`, E132 `0x50688db7`. The format
   over within 783 ms of Yes's press on all four (the looks at 150 and 750 ms into it). Read back independently
   (`refs/volume.mjs`): the insertion's FAT32 volume again (`OM SYSTEM` on E145, `NO NAME` on the three others) at
   8192 with 32 KiB clusters, the root empty, the picture gone, 260,351 of 260,352 clusters free in the FAT and
   FSInfo; the firmware's image count 0, its next file 1, the remaining shots the fresh card's (E133 2018); S2 then
   writes the first file again. The card out: the drive unmounted (detect state 1, the HLS mount state 0), UI_IN's
   `0x02021506` with the level 1, the screen changed, a second removal refused. The card in: sd_mount initialises the
   card again, the FAT mount 265 ms after the insertion on E133, E129 and E132 and 35 ms on E145, the boot sector
   unchanged, the count and the whole screen as before the removal (E129 2629 shots, E145 1362); S2 then writes its
   picture. E133's and E129's sessions in `bin/test.mjs` (`--session`, 54 of 54 each) now run the HLS checks at
   their end, and so do E145's and E132's (finding 156). The bodies that ran it before pass with the changed walker and
   test (X: E122, E139 and E130 `--hls` 21 of 21; E143, E146, E147 `--session` 68 of 68, E144 53 of 53). Finding
   154's other points stay open, and an SDXC card on these four's HLS side is not tried.
158. **The built-in lenses' focal length in the picture's record** (2026-11-16, `src/fw/facts.mjs` builtinFocal, fact
   `lens.focal`; `src/lab/camapp.mjs` lens_focal, S-ZOOMNO; `test/test_playinfo.mjs`; D unless tagged). INFO showed 0 mm
   on E145, E129 and E132 (finding 80): S-CARD kept no focal length at a capture where no lens is on a mount. *Where the
   firmware takes it.* The EXIF set stores FocalLength (the tag table's `0x920a`, E145 +4184, the TG-5's +1880) from one
   call, `call G,[],4; mov (8,sp),a0; add F,a0; mov d0,(a0); mov 100,d0; mov d0,(4,a0)`: E145 G `0x500f4e9d` at
   `0x502edd6c`, E129 `0x500e476b` at `0x502d9732`, E132 `0x500e470e` at `0x502dba13`, the denominator 100
   (FocalLengthIn35mm +4232 / +1928 the same way from `0x500f4eb5`, E129 `0x500e4a40`, E132 `0x500e49e3`, divided by
   100). Where E143's takes the mounted lens's record (the lens step `0x5011fcf4`, the record's +4184,
   `docs/hle-gaps/4.3a.md` 4.3.3), E145's lens fill (`0x50286d72`, E143's `0x503bd137`) has no such branch. G answers
   hundredths of a mm from a zoom table. E145 (through `0x500f4943`): the zoom number of the position word `0x61c67b3e`
   (`0x500f1bea`: how many of the table `0x601b1f38`'s 21 positions 0, 3, 8, 13 .. 100 are at or below it; 1 at 0), the
   row of the table `0x601b278c`, 56 bytes a zoom number, its column by setting 17649 (`0x500f4ba1`); column 0 runs 450,
   470, 505 .. 1800 at the zoom numbers 1 to 21, the TG-7's 4.5 to 18 mm, the others 765, 333 and 135 at the wide end
   (I: the converter lenses, 1.7x and 0.74x, the third ?). The lens's setup writes the word 0 (`0x500e8bf8`,
   `0x500e8d23`), its zoom commands others (`0x500e91dd`, `0x500e92c2`). The TG-5's G reads the zoom number itself, the
   byte `0x625af788` (E129 `0x500e477d`, E132 `0x500e4720`), times 52 into the table `0x6058365c` (E132 `0x605836bc`;
   450, 480, 514 .. 1800 at 1 to 21), its column by setting 17649 as well (4 and 1 the other two). The lens module's
   variable init stores 1 there first (E129 `0x500e5a69`, E132 `0x500e5a0c`), called by the lens init (`0x500e41af`,
   `0x500e4152`) that the boot calls after its trace `1_p` (`0x50022c6c`, `0x50022d28`) and before it starts ZOOM_MAIN.
   The rule builtinFocal reads G by the store's form at the tag table's offset, and on the TG-5 the zoom byte (G's
   `movbu (Z),d0` before its return) and the init (`mov 1,d0; movbu d0,(Z)` at a call's target); on the 16 bodies with a
   mount it reads none (X, `test/test_facts.mjs` BUILTIN_FOCAL_FOUND). *What the lab gives it.* G runs natively at a
   capture (S-CARD's lens_focal) and its answer / 100 is the picture's record, which S-PLAYCOMP and S-PLAYSEQ write. On
   E145 the position word is 0 in the lab (X, from the start to after S2; the setup's own value) and setting 17649 is 0:
   G answers 450, 4.5 mm (X). On the TG-5 the lab does not run the boot's lens init, so the zoom byte is 0 and G reads
   row 0, the low half of a pointer in the table's head: 2203 on E129, 2110 on E132 (X). Running the variable init
   natively at the start stops it at a divide by zero (`0x500e833e`, E129: a rate another init sets, not read, X), so
   S-ZOOMNO stands in for its first store: the byte is 1 before the application starts, and G answers 450 on both (X).
   The lab moves no zoom (the zoom lever and ZOOM_MAIN are not run), so every picture is at the wide end. INFO's record
   then carries 45 (tenths of a mm) on the three, and `test/test_playinfo.mjs` holds 4.5 mm there (BUILTIN_FOCAL_MM)
    where it held 0. The picture's Exif FocalLength on the three is G's since 2026-12-23 (finding 175). A zoom other
    than the wide end: finding 168. Open: the column's setting 17649 (the converter lens).
159. **The picture file API's erase all, by the rule** (2026-11-16, `src/fw/facts.mjs` pictureErase, fact
   `erase.erase_all`; `src/lab/media.mjs` S-MDACTRL's erase all; hle-gaps/4.8.md 4.8.15). Answers findings 129's, 142's and
   154's "All Erase, not driven" for the bodies whose HLS function component runs the media control. E143's
   api_picfile.c erase all (`0x503fdaf6`, API id `0x70010`, D) opens as its siblings of finding 140 do and posts
   FILECLBK the DCF edit's ALL_DELETE (code 37, `0x25`). The rule finds the one load of the id on the 16 bodies whose
   object delete it reads and holds the function to its `mov 37,d0` (X, `bin/port.mjs all`): E146 `0x503f9c9d`, E147
   `0x50407b13`, E144 `0x502dfc28`, E130 `0x502d762c`, E148 `0x502e3760` among them (`test/test_facts.mjs`
   ERASE_FOUND; D for E146's, E147's and E148's: their executeEraseAllStart calls it). The playback menu's Erase All,
   Erase and Yes send the media control's command 3 on E143, E146, E147 and E148 (X), and the erase runs natively there
   (`test/test_eraseall.mjs` ERASE_ALL, 18 checks each). On the E144 and E118 families the application runs the media
   control itself (findings 124 to 129, 151): their erase all goes through S-MDAEND's path, which reads the start's
   command; Card Setup's All Erase (command 3) ends there since finding 212.
160. **`bin/nav.mjs` on the other bodies: the bring-up's shape and the menu's events by rules** (2026-11-16,
   `src/fw/facts.mjs` menuState, iconStores, apiObject and guiDevices; `src/lab/text.mjs` check_init, `src/lab/menu.mjs`
   bring_up, `src/lab/nav.mjs` index_of; `test/test_nav.mjs`). Answers finding 68's open item. nav's own GUI bring-up
   (the lab creates the GUI from its task, where a play session's application does, H-GUIBYAPP) checked E143's shape;
   each check now reads the body's from its firmware:
   - *The GUI buffer tables.* Layer L's table holds one word per record of kind (L + 1) % 3, as many as the kind's
     bank holds (E143 two, the E144 family's four-record banks four; X, the words after the GUI's creation on every
     body), where the check read two.
   - *The icon words* (iconStores, fact `icons`). From the resource API's call in the icon load (E143 `0x51257d3b`)
     the rule reads the next two stores and what each holds. E143, E146, E147 and E148 store the icons record's word 0
     and word 4 (E143 `0x51257d46..53`; E148 `0x50ef8e7e..88`); the other E144-family bodies and the E118 family store
     the record's own address and its word 16 (E144 `0x50f1eb09..14`, E122 `0x50cfbcf5..00`; D, the same API method,
     their vtable lacking E143's slot 0). E148's icon table was unplaced; the rule places it (`0x62353eec`).
   - *The API object* (apiObject, fact `api_object`). The getter the icon load calls first (E143 `0x50b4e3f0`) loads
     the object's word with its first instruction. The port had placed E143's `0x603613b0` 4 to 16 bytes off on 14
     bodies (E148 `0x61e44378` where its getter `0x508cddb3` loads `0x61e44380`, D; the word read 0, X); E144's
     override already gave the rule's word.
   - *The device records* (guiDevices, fact `gui_devices`). The GUI's set-up fills a callbacks struct on its stack and
     copies it into each of three device records (E143 `0x510bbcc7..0x510bbd1d`: 168 bytes a record, the text
     callback at +108); E137, E142 and E140 have records of 164 bytes, E125 164 with the callback at +108, the TG-5s,
     E133, E130 and the E118 family 160 bytes with the callback at +104 (D: E137 `0x50c730a6`, E122 `0x50baad72`).
   - *The tasks started.* Besides the lab's own tasks once each, a task the lab task lets start may start once (the
     model's extra_tasks, which the display task init starts on E146, E147 and the E118 family, and E125's battery
     manager thread; HLS_EYEFI, whose singleton E144's GUI creation reaches through API 0x10125's handler
     `0x5087d40e` -> `0x5083ca8c` -> the getter `0x508393b8` -> its constructor `0x50839288`, X); the empty task is the
     one bare-return entry the display init starts (E143's `0x50023a0c` is `retf [],0`, D; E134's port placed it at
     another bare return, the E118 family starts none, X).
   With those the bring-up passes on 17 bodies (not E145, E129 and E132, whose GUI state is 0 after the lab's creation
   of the GUI: why is not read). The menu: STATE_MENU is the state the firmware's table names SS_MENU/ID_ST_MENU
   (menuState, fact `gui_states.menu`): `0x0b02` on E143, E146, E147 and E148, `0x1102` on the 15 others (D). nav
   posts each key, INFO, dial, OPEN and CLOSE at the build's index of E143's message (S-TOUCHMAP's rule, finding 75):
   the keys', INFO's and the dials' indices are E143's on every body, OPEN's `0x9624` and CLOSE's `0x9625` are two
   lower on E137, E142, E140, E125, E130, E133 and the E118 family (X, each map), where E143's `0x87` posted `0x9628`
   and the GUI went to SS_MENU_MAIN/ID_ST_HIDE_MODE (X, E122 and E137). The register dump beside each PNG no longer
   reads E143's palette layout on VSC kinds 2 and 3 (it read the E144 family's VSC at `0x9c004400`, a fault, X).
   X (`test/test_nav.mjs`, time mode, TFT): OPEN reaches the menu's state, DOWN draws and keeps it, MENU, MENU close
   to `0x0104` on E143 and 13 bodies (E146, E147, E144, E148, E139, E134, E137, E142, E140, E125, E130, E133, E122;
   E146's and E147's open sleeps in lab time, ID_ST_MENU_ENTRY until a WAIT, and without `--time` it stops at that
   timed wait). On E137, E142, E140, E125, E130, E133 and E122 the frame stays blank: their GUI's updates are display
   requests of type 3 (E137's from `0x507d537c`, E122's from `0x502c076a`, X), which stay pending until an image sync
   that only the application sends (S-DISPSYNC in play, `src/lab/camapp.mjs`); nav runs no application. Open: that
   release in nav (done 2026-11-23, finding 162's note); E118 and E120, whose GUI takes `0x9624` in POWER_ON and stays there (why is not read); the bring-up
   of E145, E129 and E132; nav's menu fields (`var226`, E143's viewer record, observed on E143 only).

161. **The second card slot on E139, E134 and E125: the detect is UI_IN's level** (2026-11-22, `src/fw/facts.mjs`
   cardSlots, fact `card.slots`; `docs/hle-gaps/4.8.md` 4.8.17). E143's and E146's SD detect reads a pin of the body IO
   expander; the other two-slot bodies read the card switch's UI_IN level alone (D): E139 through E143's detect form
   with a helper that answers 0 (`0x5066466d`, `0x50664a3d`), E134 and E125 through a detect of their own
   (`0x50678449`, `0x50622561`), each asking for `0x1506` (port 0) and `0x1518` (port 1). None has E143's record
   controller form; the save mode and slot are the settings their remaining-shots query reads (E139 1129 / 1130, E134
   1130 / 1131, E125 1137 / 1138, D). X (scratch sessions): the second slot empty by default, a second card at the
   start mounted from port 1 and S2 on the save slot's card on E139 and E125; E134's second card stops at a
   synchronous send to queue 221 from the access lamp's callback (open). Since 2026-11-24 (4.8.29): queue 221 is the
   slave ASIC's (`SASIC_SLAVE`, task 145 `SYS_SASIC_SLAVE`, D), answered by S-SASIC; the second card's file requests
   go to the slave ASIC over CCI (`file_cci_com.c` command `0x81`, X), which the lab does not run (open). Since
   2026-12-01 (4.8.31): S-SASICFILE (`src/lab/sasicfile.mjs`) answers them, the second card mounted and S2 on it (X).

162. **`bin/nav.mjs` on E145, E129, E132, E118 and E120** (2026-11-22, `src/lab/menu.mjs` power_start and gui_sleep,
   `src/lab/nav.mjs` gui_connect, `src/lab/bodystart.mjs`; hle-gaps/4.7.md 4.7.9). Answers finding 160's open items for
   these five. X (`test/test_nav.mjs`, time mode, TFT): the bring-up ends at POWER_ON, OPEN reaches SS_MENU (`0x1102`),
   DOWN keeps it and draws, MENU, MENU close to `0x0104` on all five; their frame stays the start's, as on the seven
   SYNC_HELD bodies (the GUI's updates wait for the application's image sync).
   - *E145, E129, E132: state 0.* The GUI's set-up enters POWER_ON, whose entry reads the power source through a
     measurement that sleeps (E145 `0x50d9347a` -> `0x5003ffef`, D); the caller word holding the state is stored after
     the entry returns (E145 `0x50c380a2`, D), and nav's settle returned with the GUI task asleep (X). H-GUISLEEP runs
     lab time while it sleeps (E145 100 ms, E129 and E132 1600 ms, X). On the TG-5s the read goes on to set the
     internal charger up (PER_SIO's channel 9, E129 `0x500520f2`, and a 3000 ms completion wait, D), which needs play's
     H-DPCINIT, S-SIOIIC (S-CHARGER) and H-PWRTASK: each one's absence kept the GUI out of POWER_ON (X, E129). Nav now
     runs play's own steps (`src/lab/bodystart.mjs`, play's bring-up calls the same functions) before the GUI's
     creation on every body with the power task (E144, E148, E137, E142, E140 and the three), in time mode only (the
     power task sleeps after its start, X; outside time mode the five others open the menu as before, X). The two USB
     charger detection prints ("USBTOP_MAC_IF:", "BC:SDP", from the lab-stub USB block) are accepted after it, as a
     play session's start prints them (X, E129).
   - *E132's OPEN* asks CATEGORY_MAIN (queue `0xe6`, a synchronous send from `0x5029ca1c`, D), whose task does not run;
     nav answers E_OK as play's S-MODACK does for the body's further module queues (moreModuleQueues, finding 183).
   - *E118, E120: POWER_ON after OPEN.* Their GUI task drops every message until `0x9601` (E118 `0x50b93340`, E120
     `0x509140a9`, D; no other image has the compare before its take, X), which the application's start sends in play
     (`{0x9601, 0xfffe, 0, 2}`, X on E118). H-GUICONNECT posts it once after the bring-up (lOutput 2 on the TFT, 7 on
     the EVF). Controls (X): without H-GUISLEEP the three end at state 0, without the power module's start E129 and
     E132 do, and without H-GUICONNECT OPEN leaves E118 and E120 at POWER_ON.
   Open: nav's release of the display sync on these and the seven other bodies (since 2026-11-23 released,
   S-DISPSYNC in nav, `docs/hle-gaps/4.7.md` 4.7.15: the menu's frames follow OPEN and DOWN on the twelve, X); E145,
   E129 and E132 need `--time` (since 2026-12-13 the default there, finding 163).

163. **`bin/nav.mjs` on every body without hand flags: time mode by default, the open's sleep, the menu fields by rule**
   (2026-12-13, `src/lab/nav.mjs` NAV_TIME_DEFAULT, gui_rest, menuRecord and menu_layout, `src/fw/facts.mjs`
   menuRecords, `host/navcli.mjs`; `test/test_nav.mjs` navSession and navCli). Answers findings 160's and 162's open
   items on the flags and the menu fields.
   - *Time mode.* A play session runs in time mode on every body (`PlaySession` sets `time: true`; its clock is
     machine-owned since 2026-12-03); nav's default was off, and without it nine bodies stop (X, `--no-time`): the
     display start of E125, E122, E129, E132, E118 and E120 refuses H-TIMER's table pointer `0xa32ca47c`, which has no
     place in their builds; E145's bring-up meets the GUI's timed wait in its POWER_ON entry (finding 162); E146's and
     E147's OPEN the touch driver's sleep below. The other eight open the menu either way. `bin/nav.mjs` now runs time
     mode unless `--no-time` on every body but E143, the lab model, whose nav sessions keep the M8 path (H-TIMER), on
     which check_nav's references and the CLI's patch and sec-ready tests ride. Its clock is the machine's as in every
     lab (`OM_MACHINE time=lab` keeps the lab clock).
   - *E146's and E147's open: the touch driver's sleep.* After OPEN's settle the GUI task sat in the kernel's timeout
     queue at ID_ST_MENU_ENTRY (`0x0b01`), which WAIT:1000 ended (finding 160). Its stack (X, E146): the open's
     ctrlTouchPanelEvent (`0x50b839b0`, E143's `0x50b76b93`) -> the mask set (`0x50420c4d`, E143's `0x504252c6`) ->
     the touch driver's TP_MASK (`0x501ea80c`, E143's `0x501e41d1`) -> its power function (`0x501eb074`) -> the wake
     `0x501eaa94`, which writes the controller's power mode register and calls OlyTaSS(1) (`0x501eaacd`, D): the sleep
     play's H-CHAINREST runs lab time through (`src/fw/facts.mjs` touchWake, `docs/hle-gaps/4.4.md` 4.4.5). Nav now
     runs the same rest after each input's settle while the GUI task is in the timeout queue (1 ms slices, at most
     200 ms; a GUI still asleep there is an error), on its own creation of the GUI in time mode on a body whose wake
     sleeps; the condition is the firmware's own (the GUI task in the kernel's queue, the sleep read from the image),
     not a fixed WAIT. X: OPEN ends at SS_MENU/ID_ST_MENU (`0x0b02`) in its step on both (E146 two slices, 34 ms of
     lab time with the menu's drawing); the control, without it, leaves the GUI asleep at ID_ST_MENU_ENTRY. The
     other bodies run none.
   - *The menu fields.* Nav's step lines and records read the Setup menu viewer's record (tab, page, row, labels,
     values), E143's variable 226 of 2428 bytes, observed on E143 only: 226 is another variable on the
     other builds. The rule (menuRecords) reads the ListMenu viewers' writes at the place of E143's variable setter:
     three calls in a row for the record, its scroll state and its label record, each with its id, offset and size as
     immediates (E143 `0x511be1ab..0x511be1f2`: 226 at 4476, 2428 bytes; 181; 277 of 108, D). Two viewers of the form
     on each of E143, E146, E147 and E148, none on the 15 others (X, each expanded image; their menu is the
     Menu_Viewer, `gui_states.menu` `0x1102`): E143 184 (1708 bytes) and 226 (2428), E146 185 / 227, E148 192 / 234
     with the same sizes and 108-byte labels, E147 190 (1932) / 232 (2684) at offset 5084 with 124-byte labels (D). The
     Setup menu's open and DOWN set the second (X, a probe of the setter on each); nav keeps the one that holds every
     field it decodes (the other is shorter). E147's layout is E143's with records of 124 bytes and every field after
     the value records 15 * 16 = 240 bytes later (X, its OPEN and two DOWNs: page and pages at 144 and 145, the labels'
     and values' style bytes at 148 + 6 + 124r and 1016 + 6 + 124r following the cursor, the cursor's backgrounds at
     2529.. and the clock's digits at 2150.., E143's at 2289.. and 1910..; the help flag's offset 2661 is I, by the
     same shift). X (`test/test_nav.mjs`): tab 7, page 1 of 6, row 0 after OPEN, row 1 after DOWN, page 2 row 0 with
     other labels after RIGHT on all four (E147's page 2 values include "350dpi"). A play session reads them on E143
     only, as before (its GUI the application's).
   X (`test/test_nav.mjs` on E143 and the 18 bodies): `bin/nav.mjs 'DOWN MENU MENU'` with no flag runs on all 19,
   OPEN at the menu's state, MENU, MENU at `0x0104`; `--no-time` stops on the nine above (the control); the session's
   checks pass in nav's default mode with no WAIT.
   **Open.** (The Menu_Viewer bodies' menu fields (E144's open sets 7, 26, 27, 49 of 4484 bytes and 227 of 64;
   E122's 49 of 3742, X), null on 15 bodies here: the tab and the row are read since finding 164; the record has no
   page number.) E143's nav in
   time mode by default (12.5 s against 3.4 s for `DOWN MENU MENU`, X, and its checked references are the M8
   path's); play's status on the ListMenu bodies other than E143 could read the same record.

164. **Nav's menu fields on the 15 Menu_Viewer bodies: the viewer's info record by rule** (2026-12-14,
   `src/fw/facts.mjs` menuViewerRecord, `src/lab/nav.mjs` menuRecord and decode_viewer, `host/navcli.mjs`;
   `test/test_facts.mjs` MENU_VIEWER_FOUND, `test/test_nav.mjs` navSession and navCli). Answers finding 163's open item.
   - *The record.* The Menu_Viewer (its traces name it, E144 `0x61271ed2..` "Menu_Viewer::...", D) keeps an info
     struct inside the viewer object and hands it to the variable setter (E143's `0x51090ea1` at the port's place) as
     one variable after each update: E144 49 of 4484 bytes from viewer + 5752 (`0x50e69b65`), E122 49 of 3742 from
     viewer + 4992 (`0x50c81dba`), E142 and E140 47 of 4304 (D; the call the setter's probe in OPEN observed on each of
     the 15, X). The variables 7, 26, 27 and 227 the open sets too are other parts (7's bytes 6..7 change over the
     tab steps, 26, 27 and 227 not over OPEN, five DOWNs, RIGHT and seven DOWNs, X on E144). Every image but the
     ListMenu four holds one row part (the function that builds the record's rows), whose start clears two arrays of
     seven u16 and two of seven 74-byte records from `add <rec>,d0` (E144 `0x50e6a03c`: rec 5752, the arrays at 94
     and 108, the label and value records at 122 and 640; the 12 others 66, 80, 94 and 612, D); the rule anchors on
     it and takes the one setter call with the same offset within `0x1000` bytes before it (the 12 hold a second,
     another viewer's, E122 `0x50c6adb9` 56 of 3182, which the open does not make, X).
   - *Row.* The row part's loop over the seven rows writes the cursor's style (1 or 2, nonzero) at the row whose item
     is the second layer's cursor, into the first array on layer 1 and into the second on layer 2, and 0 elsewhere
     and on layer 0, the tab column's (E144 `0x50e6a2be..0x50e6a2f3`, E122 `0x50c82489..0x50c824b8`, D; layer the
     model's vtable +4, the cursor its second cursor object's +4). Nav's cursor_row is that row, null on layer 0.
   - *Tab, two forms.* On E144, E139 and E134 the tab part writes 1 at the current tab's place of a u16 array (4342),
     0 at the others', on every layer (E144 `0x50e69fb8..0x50e6a00c`, D). On the 12 others the tab part has a branch
     per tab count (four, five, six: flags at 6, 14, 24 and icons at 36, 44, 54, read from its clear loops) and a tab
     table (E122 `0x60f687d0`, 6 entries of 8 bytes: id and three icons; E137 `0x6109752e`, 10 bytes, four icons, D).
     On layer 0 E122's branches write the layer-0 icon for each tab and the flag 1 for the current one; on the other
     layers no flag, the table's current icon for the current tab and its other icon for the rest (E122
     `0x50c8204c..0x50c820a4`, D); E137's six-tab branch writes no flag on any layer and the current tab's icon from
     a column of its own on each (`0x50d70c06..0x50d70c53`, D). Nav's tab_index is the flag's place, else the one tab
     whose icon is of a table column no other tab's is (the table's icons are distinct, checked).
   - *Page.* None: the record has no page number (Shooting Menu 1 on E144 holds its seven rows and DOWN from the last
     wraps to the first, X), so page and pages stay null, and tab_id too (the tab table's ids are the viewer's own:
     E144's 0, 1, 2, 3, 4, 6, 7, X, not the menu tables' of `M.tabs`). The step line prints the tab as `tab #<index>`.
   X (`test/test_nav.mjs` on the 15): tab #0 row null after OPEN (Shooting Menu 1, cursor on the tab column), tab #1
   row null with other labels after DOWN, tab #1 row 0 after RIGHT on layer 1; `bin/nav.mjs 'DOWN RIGHT DOWN LEFT
   DOWN DOWN'` on E122 and E137 reads row 1 after the second DOWN, row null after LEFT, then tab #2 and #3 (E144's
   second DOWN goes to row 2, Shooting Menu 2's row 1 passed over, X). Controls
   (`test/test_facts.mjs`, E122): the setter call's size load made nops finds no call, and the six-tab branch's table
   moved by one entry reads two tables (each an error, not a guess); the ListMenu four hold no row part.
   **Open.** The Custom Menu's sub-tabs are decoded since 2026-12-22 (finding 167; its second layer's rows, variable 56,
   are not); the layer itself is read only through the row arrays (null row on layer 0); on E144's Setup Menu DOWN from
   row 6 goes to row 1 (X, not read why); the labels' and values' records are read in the ListMenu record's order (type,
   image, string; I).

165. **The E144 family's AF-frame upload: S-TAKEFRAME asks for mode 3** (2026-12-14, `src/lab/camapp.mjs` frameModeAf,
   S-TAKEFRAME; `test/test_camapp.mjs` framePlaneSession). Answers finding 22's and the E125 status's open item on
   S-TAKEFRAME's mode 4.
   - *The clamp's numbers.* The clamp form's set keeps one number, not a mask. It stores 1, 2 or 3 in the mode byte and
     0 for any other number (E144 `0x500257d4`: `cmp 1/2/3,d3`, else `movbu d2,(0xa25f4fe8)` with d2 = 0 at
     `0x5002582e`, D). Each upload acts only while the byte holds its own number (fact `frame_plane`, finding 22).
     DISP_FRAME's loop on these bodies switches on the same byte after its flag wait (E144 `0x50ca0879`: flag
     `(0x60041652)`, 103, pattern `0x1111`; E125 `0x50bd304f` on `0xa26d8e7c`, D): 0 erases, 1 draws on flag bit `0x10`
     (the mode-1 upload's post), 2 on `0x100` and 3 on `0x1000`, which is what the AF upload posts (E144 `0x5002593c`,
     D). Any other number is logged as errlog `0x17004001` and the byte is cleared (`0x50ca0954..0x50ca097d`, D). So 1
     is the subject (face) frames, 2 the five-halfword lock-on record and 3 the AF frames. E143's mask bits 1, 2 and 4
     map onto the same three uploads (its UP_FACE, UP_LOCKON and UP_AF test them, `0x50025755`, `0x50025773`,
     `0x500257f7`, D).
   - *What the firmware asks for.* E144's TAKE module requests 3 itself when `0x5057ec4a` answers 1, 2 when `0x5056d9c4`
     does, and 0 otherwise (`0x5028a976..0x5028a9b7`, then the clamp `0x5028dd7e`, D; what the two conditions test is
     ?). E145's TAKE asks for 3 (`0x5026da0d`, finding 22). E144's AF module uploads into mode 3 with `mov 3,d0`
     (`0x506bde2d`, `0x506be44f`, D). The clamp-form upload never reads d0 (it loads `mov 3,d0` for its trace call), so
     S-AFOSD's indicator does not reach the plane on these bodies (D).
   - *The change.* S-TAKEFRAME requests 3 on a body whose plane is of the clamp form (fact `frame_plane`, the twelve
     bodies E144, E139, E134, E137, E142, E140, E133, E125, E130, E145, E129, E132) and keeps E143's bit 4 on every
     other body. 3 is the number framePlane reads from the AF upload's own `cmp 3,Dn` (camapp.mjs `PLANE_AF_MODE`, which
     S-AFOSD's no-upload test also uses). The subject bit (S-SUBJECT, S-TAKEMDET), which runs on E143 only, is refused
     on the clamp form, where it would need its own mode in place of the AF frames. X (`test/test_camapp.mjs plane`,
     each body in a process of its own, the `bin/test.mjs` block "the frame plane's AF mode"): the start leaves the mode
     byte at 3 on all twelve. On the nine with an AF upload, S1's S-AFOSD upload gets past its mode test once (the
     fall-through of `bne` on E144, the `beq` target on E134, E133 and E137). The control on each of the nine: the set
     given E143's 4 stores 0, and the next S1's upload stops at its test. On E145, E129 and E132 the byte holds 3 and
     S-AFOSD gives none. E143, E146 and E118 keep 4 (or none). E144's upload now stores its count (1) and its frame;
     before the change the count stayed 0 (X).
   - *The frames.* S1's frame is the same as before the change on E144 and E125 (X, the composite's sha after S1 and 600
     ms). DISP_FRAME on these bodies is a task of CPU 0's own table (`0x31` on E144, entry `0x50ca0879`, and on E125,
     `0x50bd304f`; this finding first said CPU 1's task 31, which was wrong), and it stayed dormant in the lab until
     finding 166 (X, its state DMT after the start). S-DISPFRAME does not run it: its turn is E143's loop, and that
     loop's draw `0x5100d1b8` has no place on these builds. The AF upload set flag 103's bit `0x1000` and nobody took
     it; since finding 166 the task does. `bin/modelcheck.mjs E144 E125 --no-port` passes on the TFT and the EVF (X).
   **Open.** (Who starts DISP_FRAME, and that its draw takes S-AFOSD's 8-byte frame: answered, finding 166.) Where the
   clamp form's AF indicator comes from, since its upload carries none. What E144's `0x5057ec4a` and `0x5056d9c4` test.

166. **The E144 family's DISP_FRAME: a task of CPU 0, started, and what its draw waits for** (2026-12-22,
   `src/lab/camapp.mjs` dispframe_task, H-DFTASK; `test/test_camapp.mjs` framePlaneSession). Answers finding 165's open
   item on who starts DISP_FRAME. The AF frame is still not in the picture: the draw needs a live view, which the lab
   had not on the kind-2 VSC (it has since finding 169), and IMG3's format 2, which its compositor refused (drawn since
   `docs/hle-gaps/4.2.md` 4.2.26).
   - *The task.* Finding 165 had the CPU and the id wrong. DISP_FRAME is in CPU 0's own task table on these bodies: id
     `0x31` (49) on E144 (entry `0x50ca0879`) and E125 (`0x50bd304f`), `0x30` on E139, E142, E140, E133 and E130 (X).
     Task 31 is REC_FILE (`0x503f5dc0`). The lab's kernel has no task rows for CPUs 1 and 2 (X).
   - *Who starts it (D, E144).* A boot start stage: the call at `0x5019007b` runs the module's init `0x50ca082c` (mode
     byte, buffers), then `0x50190082` loads the id word `0x6004138e` and calls OlyTaSt `0x50030849`. E125: init site
     `0x5018a9eb`, start site `0x5018a9f2`, word `0x60040c52`. The port already placed all of these on the twelve
     bodies: they are the places of cpu3.mjs `DISP_FRAME_START` (E143 `0x501ea067`, `0x501ea06e`, `0x600436bc`).
   - *The loop (D, E144).* From `0x50ca08b9`: wait on flag 103 for `0x1111` (`0x50ca0986`), latch the mode byte, then
     by mode 1, 2 or 3 the draw `0x50ca0b66`, which waits for the buffer swap, copies the count and the frames and
     draws them into the back buffer of an 8-bit plane.
   - *H-DFTASK.* On the nine bodies whose plane has an AF upload the camera application's start now starts the task as
     the boot does, each place checked against the code. It waits in the kernel and each S-AFOSD upload wakes it
     natively (X): no turn, swap-wait or colour stand-in as S-DISPFRAME has on E143. E145, E129 and E132 are left as
     they were (no AF upload).
   - *What the draw asks first (D, E144 `0x50ca0d30`..`0x50ca0e78`).* (1) The through permit `0x50172776`: the
     display's bit in `0xa2691f88`, set by `0x50172698`, which the TAKE module calls (`0x5028dd65`). (2) `0x506060ef`:
     byte +1 of the display's state record (`0x621350c8` for the TFT), set by a display update with the flags `0x100`
     or `0x300` and cleared by `0x200` or `0x400`; read as "the through image is shown" (I). (3) Bit `0x20` of
     `0x501f64b0` clear: the lens state, 33 with no usable lens. If one fails it only erases. The lab leaves (1) and (2)
     closed on all nine bodies. (3) is closed too on E142, E140, E133 and E130 (state `0x21`, X): on E142 the mount
     word `0x621d04c6` is 0, which S-LENS does not write (under camapp 3 it does since finding 188).
   - *What the plane's enable asks (D).* `0x50187a8a` sets DMA7 bit 8 (IMG3) only while bit `0x20` (IMG1, the live
     view) is on, and returns otherwise. S-SCENE's live view did not attach on E144 then; it does since finding 169
     (`0xdec39800` is right, `0x98d4d800` was the lab's own constant from E143).
   - *Run (X).* `test/test_camapp.mjs plane`, the `bin/test.mjs` block "the frame plane's AF mode", 12/12 on each of the
     nine. Control: with the gates as the lab leaves them S1 sets no plane address. With (1) and (2) opened by hand,
     on E144, E139, E134, E137 and E125, S1 draws S-AFOSD's frame into the plane: a 30 x 30 outline, 116 pixels of
     colour 6, at x 205..234, y 135..164 of the 448-byte-wide plane (box read on E144, E125 and E139), format 2, scaled
     1:2. S1 up erases it. On E142, E140, E133 and E130 (3) keeps the plane unset. In a probe, not in the test, with
     (3) opened as well E142 and E140 draw the same frame; on E133 and E130 (3) was not opened. IMG1 and IMG3 are off
     in every one of these runs, so **no run shows the frame in a composite**.
     `bin/modelcheck.mjs E144 --no-port` passes on the TFT and the EVF, `E142` on the TFT.
   **Golden.** None re-recorded or run. `golden.json` names no scenario of these nine bodies (a text search), and E143,
   E146 and E147 do not take the new path, so no golden value is expected to move.
   **Open.** (The live view on the kind-2 VSC, the bank's place and IMG1 as scaled YC: finding 169.) (IMG3's format 2
   and its eight colours: `docs/hle-gaps/4.2.md` 4.2.26, under control camapp 3.) Gate (2) under control camapp 1 from
   the lab's own live-view state instead of by hand (gate (1) is set natively when the live view goes on). (The mount
   word on E142 and E140, and what gives `0x21` on E133 and E130: on all four it is the lens driver's lock halfword,
   `0x621d04c6`, `0x621d04ea`, `0x625a4d3e` and `0x625dc50e`; at 0 the state is 33 (E142 `0x500d8591..0x500d85a6`, E130
   `0x501e41e7..0x501e41fc`, D). S-LENS writes it under camapp 3 only, finding 188.)

167. **Nav: the Custom Menu's sub-tabs on the 15 Menu_Viewer bodies, and the EVF's connect on every ported body**
   (2026-12-22, `src/fw/facts.mjs` menuViewerRecord `sub`, `src/lab/nav.mjs` decode_viewer, sub_tab, gui_connect,
   gui_takeover and a15_guard; `test/test_nav.mjs`, `test/test_navevf.mjs`, `test/test_facts.mjs`). Answers finding
   164's open item on the sub-tabs and hle-gaps/4.7.md 4.7.22's on the EVF.
   - *The sub-tabs' array.* The viewer's sub-tab part starts by clearing one u16 array of the info record: `mov
     <2n>,d1; add <rec>,d0; ...; add <at>,d0; ...; call`, one place in each of the 15 images (E144 `0x50e6a3e0`, E137
     `0x50d71145`, E122 `0x50c8258a`, D). On E144, E139 and E134 it is eight places at 3230, on E137, E142, E140, E125,
     E130, E133, E145, E129 and E132 eight at 3202: the column A1, A2, ... beside the tabs. The part writes the
     current sub-tab's icon at its place on layer 1, and 0 at the others' and on layer 0 (E137
     `0x50d71518..0x50d7155f`, D). On E122, E118 and E120 it is seven at 3202: there the sub-tabs are the page's rows
     ("AF/MF", "Button/Dial", ...), the array holds each row's icon and the cursor is layer 1's row (E122
     `0x50c826d6..0x50c82760`, D). The u16 flag at 4466 that finding 164 saw is a second array of the E144, E139 and
     E134 records only (1 at the shown sub-tab, on layer 0 too, X); the rule does not need it.
   - *The place in the whole list.* The record does not hold it. The scroll bar's word at 4 is layer 1's cursor / 7, and
     the word at 2 the list's length / 7 rounded up, both 0 for a list of seven or fewer (E144 `0x50e69e2c..0x50e69e8d`,
     D). The column turns its page at eight, so the word is 1 already at the column's eighth place (D1 on E144, X). Nav
     takes the one place `n * page + slot` whose seventh is the word. `state.menu` gains `sub_tab` (from 0, null off the
     sub-tabs) and `sub_page`, `layer` is 1 on the column (it read 0), and the step line shows `tab #4 sub #9`.
   - *SUBTAB:n.* A nav token that goes to sub-tab n by the keys: RIGHT from the Custom Menu's tab, then DOWN or UP, one
     step record for all presses. Each press must move the record by one place; another tab, a place past the last or
     the cursor inside a sub-tab's rows is an error, and so is a ListMenu body.
   - *The EVF's connect.* Posted alone (`0x9601`, lOutput 7) it does nothing to the menu (X, E144 and E137): the camera
     API's vt+20 (ChangeOutline) takes its RPC path and returns `0xf0000001`, no connect state is set and the layout
     stays 1, the frames those of a session without it. A play session sets module 9 to 2 first (S-TAKEOVER). Nav now
     does the same on the EVF (gui_takeover, with S-TAKEOVER's reader guard and play's readers of a ported body, fact
     `app.module9_readers`; the connect's own path reads module 9 at E144 `0x5083cb8f`, E137 `0x507ab606`, X). vt+20
     then returns 0, SetConnectState(5) follows and the menu runs in layout 0; another connect state is an error. This
     also holds for E118, whose connect goes through its gate and had left layout 1. E143 posts none, as before.
   - *A15.* On E146 and E147 the connect leaves CTRL3 `0x41` on the EVF, which the composite refuses. Nav assumes A15
     there as play's `--a15 auto` does, only while every `0x501e04b7` bracket since the recorder's start is closed; the
     recorder (install_brackets, a15_verdict) moved from PlayLab to NavLab, its code unchanged.
   X: Shooting Menu 2 on the EVF against play's frame of it (`bin/session.mjs --device evf`): with the connect E144,
   E137 and E118 differ from play in one row only (Multiple Exposure, dimmed in nav), without it across the whole frame.
   E146's menu had its value column and last tab past the right edge; with the connect it has play's layout, but play's
   frame is darker and three card rows are not dimmed there. `test/test_nav.mjs` on all 19 bodies: on the 15, RIGHT and
   eight DOWNs read sub-tabs 0 to 8 (E145 has eight, A to H: 0 to 7), each with a name of its own (the drawn title "A1.
   AF/MF"; on the E118 family page and row), SUBTAB:1 comes back. Controls: the scroll word made 0, SUBTAB on another
   tab. `test/test_navevf.mjs` on E146, E147, E144, E148, E139, E137, E140, E125 and E118: connect state 5, layout 0,
   OPEN and DOWN composed. Controls: without S-TAKEOVER the connect is refused (state 255), without the connect layout 1
   and other frames. `test/test_facts.mjs`: the sub-tab part on the 15, E122's with another size finds none.
   **Golden.** None expected: E143's nav is unchanged and play's code only moved.
   **Open.** Inside a sub-tab's rows another viewer runs (panel 212 for 211) and sets variable 56 (E144 3284 bytes, E137
   3202, E122 3182), not 49: the menu fields then keep the sub-tab it was entered from, and its row is not decoded (X:
   the u16 at 6 + 2 * row is 2 at the cursor, on E144, E137 and E122; no rule reads it). Nav on the EVF does not come up
   on E134, E130, E122 and E120 (a synchronous send of command 5 to queue 151, 150, 156 and 156), E145 (errlog
   `0x37003100` in the EVF's OPEN), E133 (a trap at `0x50011a72`) and E129 and E132 (VSC channel 0 not running), with
   the connect and without it (X, not read why; E145, E133, E129 and E132 have no EVF, finding 170). On the TFT nav
   posts the connect without S-TAKEOVER: its vt+20 fails the same way and the connect state stays 255 (X, E144 and
   E137). `--evf-layout` posts E143's index 131, which on the shifted event maps is another message; the ported bodies
   no longer need the option.
168. **The TG-5's and TG-7's zoom: the lens, the two zoom keys, the step the firmware reads** (2026-12-23,
   `src/lab/lenses.mjs` BUILTIN_LENSES, `src/lab/zoomdrv.mjs` S-ZOOMDRV, `src/lab/camapp.mjs` builtin_zoom,
   `src/fw/facts.mjs` builtinFocal; `test/test_zoom.mjs`). Answers finding 158's open item on a zoom other than the wide
   end, on E145, E129 and E132.
   - *The keys (D for the codes and names; X for the presses).* UI_IN's group 1 byte 0 bit 4 is `0x000a`,
     EV_PRESS_ZOOMUP_KEY (T), and bit 5 `0x000b`, EV_PRESS_ZOOMDOWN_KEY (W), the code that is AF-ON on E143. The pages
     named the second "AF-ON" and had no button for the first; both are now W and T of the page's zoom control. A press
     goes through UI_IN as before.
   - *What moves the lens (A).* The zoom task ZOOM_MAIN is not run. While a key is held on a screen the camera shoots
     from, S-ZOOMDRV moves the scene's focal length through the 21 zoom steps, 2 s from end to end (assumed). At the
     date prompt, in the menu and in playback only the firmware has the key.
   - *Where the firmware reads the step.* builtin_zoom writes it where the focal length getter of finding 158 looks:
     the TG-5's zoom number byte, 1 to 21, or the TG-7's position word, with the step's position from the firmware's
     own table (the rule now gives both addresses, D: `0x61c67b3e` and `0x601b1f38`, along the getter's calls
     `0x500f4943`, `0x500e95f3`, `0x500f1bea`). The getter, run natively, answers each of the lens's 21
     focal lengths on the three (X), so a picture's record and INFO carry the zoom's: 18 mm at the tele end (X).
   - *Where the lab gets the zoom steps.* From the user's firmware, when a session starts (`src/lab/play.mjs`
     builtinSteps): the repository keeps only where the table is, which the rule now gives as well, `table` {first, row}
     (D: the last arm of the getter's lookup, E145 `0x500f4993`, E129 `0x500e47c1`, E132 `0x500e4764`).
   - *The lens on the page.* 4.5-18 mm, F2.0 and F4.9 at the ends (the maker's specification; the steps between are
     estimated), on a sensor of 6.17 x 4.55 mm. A scene starts at 4.5 mm, where it was a free 25 mm.
   - *With findings 169 and 175 (X).* The exposure plan follows the zoom: at EV 8 its Av is 530, 712, 877, 1036 and 1198
     at steps 1, 6, 11, 16 and 21 on E145, E129's within 1 of them. With the scene's live view on, the picture zooms with
     the keys, and the firmware's own screen shows x1.0 and F2.0 at the wide end, x1.9 and F3.1 with T held for 0.9 s,
     x4.0 and F4.9 at the tele end (E129; E145 the last two, its clock prompt was up at the first).
   **Open.** ZOOM_MAIN itself and its speed. The page's read-out names the plan's aperture by third stops: at the tele end
   f/5 where the camera shows F4.9.
169. **The live view on the kind-2 VSC: MM's bank by rule, the body's own TH API, and IMG1 as scaled YC** (2026-12-23,
   `src/fw/facts.mjs` lvBank and throughApi, `src/lab/display.mjs` lv_scaled and packThRequest,
   `src/dev/vsccompose2.mjs` "IMG plane p in format 0"; `test/test_k2lv.mjs`). Answers the first two steps of finding
   166's open list. Before, the scene input ended the session on all 13 kind-2 bodies (`0x50534dd1(0x0a01) =
   0xdec39800, table 0x6020b7d9 gives 0x98d4d800` on E144); now the scene is in the TFT frame on all 13.
   - *Which address was wrong: the lab's.* `LV_BANKS` and the element's 5568 x 2160 were E143's constants. MM's init
     constructs bank `0x0a` from its count, width, height, bytes, base and size in one call (D: E143 `0x50533dc1`,
     E144 `0x503ebfa1`), one such site in each of the 19 images (X), and the firmware's getter answers with that base:

     | bodies | base | element | size |
     |---|---|---|---|
     | E143, E146, E147 | `0x98d4d800` | 5568 x 2160 | `0x16f0800` |
     | E139, E134, E125 | `0xfaaf7400` | 4128 x 2160 | `0x1101c00` |
     | E144, E148, E137, E142, E140, E145 | `0xdec39800` | 1920 x 1080 | `0x3f4800` |
     | E133, E130 | `0xbe33d3c0` | 1920 x 1080 | `0x3f4800` |
     | E129 / E132 | `0xbe2ab3c0` / `0xbe2773c0` | 1920 x 1080 | `0x3f4800` |
     | E118, E120 / E122 | `0xbe47d3c0` / `0xae47d3c0` | 1920 x 1080 | `0x3f4800` |

     Five elements each. The board fact `lv_bank` carries it. The bus backs the bank where neither E143's ranges nor the
     DRAM hold it (`0xdec39800`, `0xfaaf7400`; A16's assumption, as for E143's banks). The scene goes to the element's
     middle, x to 64 pixels ([1984, 540], [1280, 540], [128, 0]), on E139, E140, E142, E144 and E148 up to 30 pixels
     further left, so that the crop's first pixel is on a 64-byte boundary at every aspect ratio (1:1 and 3:4 stopped
     with SPOS_UNMODELLED before, X).
   - *The TH API.* It opens `mov a0,a3; mov (a3),d3; cmp 0,d3; beq; btst -256,d3; beq` on the 13 kind-2 bodies and on no
     other (X). The map had it 29 bytes early on E145, E129 and E132, at a getter that returns (D: E145 `0x5016348c`
     where the API is `0x501634a9`), and the display state it fills unplaced on E134 (`0xa28babe8`) and E145
     (`0xa21c32ac`). The state has 3624 bytes a channel, 3648 on E125, E145, E133, E130, E129 and E132, not E143's 3112.
   - *The request's layout differs.* E144, E148, E139, E134, E137, E142, E140 and E145 read E143's: the coordinate, the
     element's size, the source, the target and its place at 40, 44, 48, 52, 56 (D, E144 `0x50184223`). E133, E130, E129
     and E132 read them 4 bytes earlier (D, E130 `0x502040ae`). E125 reads the coordinate at 36, the source at 40, the
     target at 44 and its place at 48, and no element size (D, `0x5017ee53`). With E143's layout those five took the
     size for the target. The word the API reads for the HDMI bit tells which (at 96, 92 or 88): fact `display.through`.
   - *What it writes (X, E144, TFT, 1620 x 1080 onto 720 x 480).* DMA7 7 -> `0x27` (IMG1), DMA9 `0xdec39900` (the
     start, in bytes), DMA21 `0x17` -> `0x33` (64-byte bursts), RSZ1 `0x11`, RSZ2 `0x2407`, RSZ4 `0x23f8`, over the
     open's DMA15 `0x3c`, DMA27 0 and IMGPLANE1 `0x100`. RSZ2 = `((sw << 12) - 4097) / (dw - 1)` (`0x50187fa3`) and
     RSZ4 = `4 ceil((sh - 1) 1024 / dh)` (`0x5018804e`), D: E143's forms. DMA27 has the start's place in its 64 bytes,
     five bits a plane (`0x50023a5c`..`0x50023ae3`, D).
   - *The composite.* Format 0 is Y0 Cb Y1 Cr (A8, I), sampled two-tap both ways as E143's IMG planes (A6, I). Refused
     by name: bursts that do not cover the row (DMABN_SHORT), a start off the 64-byte boundary (SPOS_UNMODELLED: whether
     the chip adds it is ?), other bits in the control word (FMT_UNMODELLED). Kind 3's S-K3IMG shares the path, so its
     picture is now mixed between rows too, where it took the row above.
   - *The picture's size (H-REQ).* On E139, E140, E142, E144 and E148 the rectangle of the application's own area
     functions (`docs/hle-gaps/4.9.md` 4.9.8), 640 x 480 at x 40 at the aspect ratio 4:3 and the whole 1024 x 768 on the
     EVF. On the others it was the largest 3:2 picture in the channel's view until `docs/hle-gaps/4.2.md` 4.2.13, which
     found their area functions. The shape of a panel pixel was read from the OSD planes' steps, as if the GUI's canvas
     had square pixels; the application's own view getter gives 3:2 for E129's and E132's 960 x 480 (X), so their
     canvas's pixels are not square.
   - *Run (X).* `test/test_k2lv.mjs` on each of the 13 bodies on the TFT: live view on changes the frame, the state's
     first word and DMA9 hold the request's start with IMG1 on through S1, S2, INFO, MENU and PLAY, opened and closed,
     and live view off takes the scene away. On and off also from a start on the EVF on eight: E144, E148, E137, E139,
     E134, E140, E125 and E130. Control: the mutant th-no-request (the bank filled, the API not asked) leaves the frame
     as with live view off, and each later frame of the shooting screen differs from the run with the scene.
     `test/test_vsc2img.mjs` draws format 0 at 1:1 and 2:1 against its own two-tap reference.
     `checks/check_liveview.mjs` (E143) passes with its notes unchanged; `test/test_k3lv.mjs` passes on E118.
   - *On the way.* PLAY after a capture failed on E145 and E129 ("required argument is not an integer"): S-EXPOSE's ISO
     is 3.125 x 2^Sv, rarely whole, and the still record packed it as it was. It is rounded now, on every body.
   **Golden.** Not run and not re-recorded. No value is expected to move: the kind-1 bank, crop, request and picture are
   the same numbers as before, and `golden.json` has no scenario of a kind-2 or kind-3 body (a text search).
   **Open.** (IMG3's format 2: `docs/hle-gaps/4.2.md` 4.2.26.) Finding 166's gate (2) under control camapp 1 from the
   lab's live view (gate (1), the through permit, is now set natively when it goes on). The switch between TFT and EVF
   with live view on goes both ways on E144 (X, with finding 170's readers); the other bodies' was not run. (The plan
   record of the TGs, read as 0: finding 175. The five bodies without an EVF: finding 170.)
170. **The eye sensor and LV switch on the E144 family: the palette request's return, module 9's readers, the connect
   index and the eye word** (2026-12-23, `src/fw/facts.mjs` resendReturn, switchReaders, twoReads; `src/lab/play.mjs`
   live_switch, connect, display_input; X unless tagged; closes hle-gaps/4.9.md 4.9.5 Open (3)). `switch:eye=1`, `eye`
   and `lv` ended the session on E144, E139, E134, E137, E125, E140 and E130; it now goes both ways there. The five
   bodies without an EVF refuse it by name and run on.
   *The palette request's return.* H-RESEND holds the request's DISPLAY send to the return address E143 `0x503ec117`,
   which the map left unplaced on ten bodies: the send was right and the comparison could only fail. The request (E143
   `0x503e52c7`) calls the display interface's synchronous send (`0x503ec094`) once, and that calls the kernel's
   (`0x5002e39d`) once before its first return (D; one and one on each of the 16 images that place the request).
   resendReturn follows the two calls (fact `dispq.resend`): E144 `0x502ce574`, E139 `0x502cbcdb`, E134 `0x502e6785`,
   E137 `0x502c3ac1`, E125 `0x502d85c4`, E140 `0x502b8d84`, E130 `0x502c8bdb`, E148 `0x502d198c`; E143's, E144's,
   E146's, E147's, E145's and E148's equal the map's. The E118 family places no request and has none.
   *Module 9's readers.* Two methods of the application ask a status and then module 9 for the states 2 and 4. On E143,
   E146, E147 and E148 they ask the status alone (E143 `0x50abdbb5`, `0x50abdf63`, D). switchReaders finds both by
   their form, the flag in d2 or, in the second method of E144, E139, E134 and E125, in d3 (fact
   `app.module9_switch`, now a list of two or none):

   | Body | the two reads | Body | the two reads |
   | --- | --- | --- | --- |
   | E144 | `0x5083cb8f`, `0x5083cf7c` | E130 | `0x506f39bd`, `0x506f3d63` |
   | E139 | `0x507f849c`, `0x507f8876` | E142 | `0x50751ad4`, `0x50751e86` |
   | E134 | `0x5081cc06`, `0x5081cfff` | E133 | `0x506e3939`, `0x506e3cc3` |
   | E125 | `0x5079509a`, `0x50795461` | E145 | `0x506ab579`, `0x506ab8a6` |
   | E137 | `0x507ab606`, `0x507ab9ac` | E129, E132 | `0x5067c635`, `0x5067c960`; `0x5067c82f`, `0x5067cb5a` |
   | E140 | `0x507516bd`, `0x50751a63` | E118 (E122, E120 alike) | `0x506ad8ed`, `0x506adc1b` |

   Two more readers were in E143's list and unplaced on one body each. Both read module 9 twice and are told apart by
   the second compare (twoReads). ChangeOutline's first (E143 `0x50abcfd7`, fact `app.module9_outline`) is
   `0x5079425e` on E125, whose two calls are `call d32` where the other bodies' are d16. E143's `0x50abb039` (fact
   `app.module9_pair`) is E148's `0x5083a98d`, which was a hand value in models.mjs (hle-gaps/4.9.md 4.9.7) and is gone.
   No hand list of readers is left.
   *The connect index.* The connect message `0x9601` is at sendEvent index 129 on E137, E125, E140 and E130, as on the
   E118 family, and at 131 on the others. connect() now takes the build's index on every body; with 131 E137, E125,
   E140 and E130 stop at "H-CONNECT 131:7 on evf: ConnectChangePlay did not run".
   *The eye word.* E140 and E130 place no eye-state setter (E143 `0x50050efd`). S-EYEWORD, until now the E118 family's,
   is used wherever the setter is unplaced. Their eye driver stores the state and publishes the module event
   `0x02022301` as E122's does (D: E140 `0x5004869b`, `0x500486c2`; E130 `0x50047983`, `0x500479aa`).
   The application reads the word back through its getter at PLAY on the EVF (E140 `0x5004847f` from `0x502ebc73`, E130
   `0x50047766` from `0x50300c16`, X; E122's getter `0x5006277e`, D).
   *The clock prompt.* The start's clock prompt is GUI state `0x0108` panel 206 on E144, E139, E134, E137, E125, E140,
   E130, E142 and E133, as on the E118 family, and 324 on E148, as on E143 (`date_prompt_panel`, by hand: no rule for
   it was found). E145, E129 and E132 start on their date and time setting (`0x1103` panel 232) and have none.
   *No EVF.* On E142, E133, E145, E129 and E132 the `eye` and `lv` rows are not-wired, and an input of them answers
   "Eye sensor: not wired (E142 has no EVF)" with the session running. Before, it ended the session: E142 with errlog
   `0x37003107` and E145 with `0x37003100` in the EVF's OPEN, E133, E129 and E132 at H-RESEND with no send.
   `--device evf` is refused there as well; the session command's own check for it never fired, as every body has the
   row.
   *Run.* `test/test_eyeswitch.mjs`: units 18/18; sessions E144, E139, E137, E125, E140 and E130 13/13, E134 12/12,
   the five without an EVF 4/4 each: from the shooting screen to the EVF, MENU and PLAY there and back, to the TFT, LV
   both ways, each display's frame kept. Controls: the mutant resend-return (another return expected) stops at
   H-RESEND and no-switch-readers at the module 9 check on all seven, k3-connect-131 at H-CONNECT on the four with index
   129. `wait:1000 s1 eye menu menu play play eye lv lv` on E143, E146, E147 and E148: every step's lab time, GUI state
        and frame hash equal to those before the change. test_facts 2211/2211 on 19 main blocks.
   **Golden.** Not run. No change expected on E143, E146, E147 and E148 (the comparison above).
   **Open.** (1) Closed 2026-12-24 (hle-gaps/4.9.md 4.9.10): on E137, E125, E140 and E130 the application's 200 ms timer
   builds the prompt again, and the switch waits for it (H-PROMPTREST). (2) A rule for the prompt's panel. (3) S-EYEWORD
   does not run the eye driver's callback (E140 `0x500486ec`): closed for E140 and E130, where the driver runs
   (`docs/hle-gaps/4.7.md` 4.7.72). (Starts on the EVF: finding 169's runs.)
171. **The shooting service after playback on the eight word-phase bodies** (2026-12-23, `src/fw/facts.mjs` shootingEnd,
   fact `shooting_end`; `src/lab/camapp.mjs` S-SEQSTANDBY, SHOOTING_END_GATE; `test/test_shotplay.mjs`). Answers finding
   140's "why, ?": on E137, E142, E140, E130, E145, E133, E129 and E132 S1 and S2 after PLAY and PLAY back took no
   picture. One cause on all eight.
   - *The start was not missing; the end was refused.* The application calls startShootingService at PLAY's return as on
     E144 (E142's own traces at `0x50747ec5` and `0x50cdbd7c`, X), but the function finds the service running (its word,
     E142 `0x61fa73a8`, read at `0x5074a94c`, is 1 through the whole session, X), traces "API_SUCCESS" (`0x50773b60`)
     and leaves before its start proper (`0x50773c4e`), the place S-RELSEQ takes as the service's start. The word was
     still 1 because PLAY's endShootingService had returned `0xf0000058` (X): after its opening trace (`0x5076a7d7`) it
     calls the shooting phase query `0x5074aab2` and goes on only for the answer 1 (`0x5076a800..0x5076a81a`, D).
     S-RELSEQ took the opening trace as the end, so its flag said the service was off while the firmware's said on.
   - *Two forms of the phase.* On these eight the query is a plain read of a word, `mov (W),d0; retf` (E142
     `0x61fa748c`; the port's place of E143's `0x50ab57e9`). One setter stores it and traces "SEQ=%d" (E142
     `0x5074b69a`); the shooting sequence's parts call it with 0 to 20 (E145, E129 and E132 to 23), and with 1 at two
     places on each body (E142 `0x508e63ff`, in CmpShc_ShootingSequenceBase's code, and `0x509124fd`; D). That 1 is the
     standby is read from the readers: the end's gate, and the gate at `0x5074b29c` (the place of E143's `0x50ab5f6f`,
     which wants 101), want 1 (D). On E143, E146, E147, E144, E148, E139, E134 and E125 the query asks a sequence
     controller and answers 100 with none; their end takes 101 and 100 both (E143 `0x50ad7ea6..0x50ad7eba`, E125
     `0x507acec0`, D), so it passed in the lab. The end of E118, E120 and E122 asks no phase (D). That is the split
     between the bodies that shot after playback and those that did not.
   - *The change.* Under control camapp 1 no part of the sequence runs and the word stays 0 (X). S-SEQSTANDBY, which
     answers E143's setFocusModeChange gate for the same reason, now answers the end gate's own call of the query with 1
     while the word is 0 and no release is under way: no shutter stage held, no END_SHOOTING_PICTURE pending, no
     recording. The rec view does not refuse, since the sequence posts END_SHOOTING_PICTURE, with which S-RELSEQ starts
     the rec view, at its standby (E143 under control camapp 3; that these bodies' parts do the same is I). Otherwise
     the firmware's refusal stands and S-RELSEQ's flag stays on, as the service's word does. No other caller of the
     query is answered.
   - *The rule.* From the end's opening trace to the load of the refusal `0xf0000058`, the one call of a word getter
     followed by `cmp n,d0; beq`: return address, query, word and n. One on each of the eight, n 1, the query the port's
     place of `0x50ab57e9`; none on the other 11 (X, `test/test_facts.mjs` SHOOTING_END_FOUND).

   X: `test/test_shotplay.mjs` 10 of 10 on each of the eight (S1, S2, PLAY, PLAY, S1, S2: the end answered once, the
   firmware's start entered a second time, P1010001.JPG and P1010002.JPG on the card; PLAY with S1 held: the end
   refused, the start not entered again, S2 after the return writes the third picture; control, the mutant no-seqend:
   the end refused and the start entered once in the session), its units 15 of 15. `test/test_erase.mjs` on the eight:
   31 of 31 on E137, E142, E140, E130 and E133, 30 of 30 on E145, E129 and E132; its SHOOTS_AFTER_PLAY is gone, since
   every native body takes 100-0001 after the erases. E142 also shoots after PLAY inside the rec view, after S1's return
   from playback, after a recorded movie, and in a session started after `power:off`. `test/test_facts.mjs` 2170 of
   2170, `test/test_storage.mjs --hls` 21 of 21 on E142 and E133, `test/test_playinfo.mjs` 20 of 20 on E142 and 17 of 17
   on E145, `bin/modelcheck.mjs E142` ok.
   **Golden.** None expected: golden's sessions are E143's, where the fact is absent and the query's hook takes its old
   path.
   **Open.** The gate `0x5074b29c` of setFocusModeChange reads the same word and stays refused on these bodies (0 is not
   1, D; S-SEQSTANDBY answers that gate on E143 alone). MOVIE_PHASE answers the query with E143's 113 to 117 during a
   movie on these bodies too, where the parts write 0 to 23: which of their numbers the movie phases are is not read
   (?); it is not what kept the REC mark away at the dial's Movie (finding 179). With S1 held PLAY's end is refused and
   playback opens with the service running: whether the camera does so is ?.
172. **The mode dial on E140, E130, E120, E145, E129 and E132: the strobe's charge task was never started** (2026-12-23,
   `src/fw/facts.mjs` strobeCharge, `src/lab/play.mjs` H-STBCHARGE; X unless tagged, addresses E140's unless named).
   *What was open:* a turn of the mode dial left the frame as it was and PLAY, MENU and OK dead, on E140, E130 and E120
   at the first turn, on E145 and E129 at some positions only (iAUTO, SCN, macro, underwater), while the session
   reported ok. E132 had not been measured.
   - *Where it stood.* After the turn CA_MAIN (task 147) waits in the receive of the charge task's request function
     (`0x50141279`, the receive at `0x501413bd`, queue `0x5d`, no timeout). The request comes from the application's
     strobe set at a mode change (`0x502a3dde`, `0x502d7e12`, the call at `0x502d7e9c`), and STB_CHARGE (task 38, entry
     `0x501414de`), which answers it, was dormant: USTART2's stage 2_g starts it (`0x50170d59..0x50170d67`, D) and the
     lab ends the init task before that.
   - *Why these bodies.* The strobe set asks 256 (charge off) or 257 (charge on). With the charge off already, 256 comes
     back without the queue (`0x501416ed`), so a body that only asks 256 never noticed: E142, E133, E137, E144, E139,
     E134, E125, E148, E122, E118 and the E143 family (which also asks 258 and 259) in every position swept. 257 is
     asked where the strobe's status (`0x50145505`) is 0. On the TGs it is the constant 0 (E145 `0x501577f5`, E129
     `0x50145d5a`, D), E118 and E137 have the constant `0x2c50` (D). On the bodies with a pop-up strobe it reads UI_IN
     input `0x1215`: state 0 gives 0, state 1 `0x2c50`. Five bodies have that input (D): E140, E130 and E120 at polarity
     0, E142 and E133 at polarity 1. So the lab's idle bit 0 was, until finding 180, a raised strobe on the first three
     and a closed one on the other two. `0x1215` is the strobe's switch: the build's switch table names its state 0
     EV_FLASH_POPUP and state 1 EV_FLASH_POPDOWN (D, finding 180).
   - *The rule.* strobe_charge = {init, id_word, props}, read by the task's name, which every image loads twice: the
     boot's `movhu (W),d0; exth d0; call OlyTaSt; mov "STB_CHARGE",a0` gives the id word (`0x600408f8`), and the charge
     module's init (`0x5014120b`) creates the task's queue under the same name. The init also binds bit 2 of the task's
     flag to the queue: with the task started but the init not run, the request still does not wake it. props is the
     strobe module's fill of its property table (`0x501536c6`, 117 rows at `0x61f9aedc`; H-STBPROP's on the E143
     family), null on E118 and E120, which hold no such function. It answers on all 19 images and refuses changed forms
     (`test/test_facts.mjs`). The port map places E143's init on another function on E130, E145, E129 and E132.
   - *H-STBCHARGE.* On every body outside the E143 family, whose strobe tasks are TAKE's (H-STBINIT; since 2026-12-26 on
     that family too, `docs/hle-gaps/4.7.md` 4.7.66), the bring-up runs the charge init and the property fill natively
     and starts STB_CHARGE with act_tsk; it must settle to its wait. The rest of the strobe module's boot init
     (`0x5015384e`) is not run: it writes the trigger unit at `0x9b900000` (from `0x50145fff`; E143's `0x9b800000`,
     `docs/hle-gaps/4.7.md` 4.7.74), which the lab stub refuses. No reply is made up; the charge's converter and pins
     are not modelled.
   - *What it closes.* Every position of the dial on the six bodies redraws, PLAY enters playback and leaves it, and
     MENU opens and comes back to the live view (`test/test_modedial.mjs sweep`, 31/31 on each; since finding 180 with
     the strobe raised first on E140, E130 and E120; the TGs' date and time setting answered first). At iAUTO on E145 OK
     opens the live controls and MENU the menu. The mutant no-stbcharge wedges each body at its first 257. With the
     strobe's switch closed the turn asks 256 and with it raised 257, on E140, E130, E120, E142 and E133, and without
     the task E142 and E133 wedge too once it is raised (`switch`, 12/12 on each since finding 180).
   - *The other bodies.* On E144, E142, E133, E137, E139, E134, E125, E148, E118 and E122 the frames and GUI states of a
     session of two turns, PLAY and (on four of them) MENU are the same with the task and without. The property reads
     that logged `0x24000615` in it on E144, E142, E122, E137, E125 and E148 no longer do. One such log stays in E140's
     start, before the fill.
   **Golden.** None expected: `golden.json` has E143's sessions only, and the E143 family did not run H-STBCHARGE then
   (it does since hle-gaps/4.7.md 4.7.66).
   **Open.** (1) (E133's Movie, whose OK on the choice screen ended in ID_ST_BLACK_SCREEN: another cause, closed by
   finding 176.) (2) (The strobe raised at the start of E140, E130 and E120: closed since finding 180, and an input,
   `switch:strobe`.) (3) After PLAY on E140's dial position 2 (code 61) the live view comes back without its shutter,
   aperture and ISO readouts until MENU is opened and closed, with the task and without; not read.
173. **The camera's kept state (S-NVRAM) on every ported body: the settings stores' form by rule, and the save at the
   lever's off** (2026-12-23, `src/fw/facts.mjs` nvramStores, `src/lab/menu.mjs`, `src/lab/nvramdoc.mjs`,
   `src/lab/play.mjs` power_save_arm and power_save_wait; `test/test_nvram.mjs body`, `test/test_facts.mjs`). S-NVRAM
   ran on E143, E146 and E147, and on E118 by a hand block. The other 15 bodies refused it: the flash task's post
   `0x5003d95c` had no place in their builds.
   - *Why the post had no place.* Most later builds have none. The store save (E143 `0x5003f5dd`) calls the NAND write
     and, in a second branch, posts it to the flash task. E144, E148, E139 and E134 have both branches (E144's post
     `0x5003b841`, E134's `0x5003ceed`); the nine others of the E144 family and the E118 family have the first alone
     (D: E137 `0x50039a8f`, E122 `0x500523b8`). The write's op is `0x10100` on the E143 family and 0 elsewhere (D).
   - *The rule.* nvramStores (fact `nvram`) reads, at the port's places of E143's registry bootstrap, store save, NAND
     write, cache flush and DB init, the form all 19 images share (X). It gives E143's former constants, E118's former
     hand block and B's hand format on E146 and E147 (`test_facts`; control: a bootstrap that gives store E no size is
     refused).

     | bodies | M, E in KiB | store B: format, first word, words | post | cache flush |
     |---|---|---|---|---|
     | E143, E146, E147 | 256, 192 | `0x0a`, `0x08`, 14 | yes | yes |
     | E144, E148, E139, E134 | 256, 64 | `0x0a`, `0x08`, 14 | yes | yes |
     | E137, E142, E140, E125, E133, E130 | 256, 64 | `0x0a`, `0x08`, 14 | none | yes |
     | E129, E132 | 256, 64 | `0x0c`, `0x0c`, 13 | none | yes |
     | E145 | 256, 64 | `0x0d`, `0x0c`, 13 | none | yes |
     | E118, E122, E120 | 128, 64 | `0x09`, `0x04`, 15 | none | none |

     The replace-info words exist on the E143 family, E144, E148 and E139. The DB init saves restored stores again on
     the E118 family only (its `beq` goes to the save's own call, E118 `0x50284826`, D). Its flash save prints
     "damage_info uninitialized!" on the ten bodies whose image holds the text (X).
   - *The clock at the start.* S-NVRAM sets the clock word. On eleven later bodies the DB init leaves word 0 of the SCPU
     window without the signature of a verified clock set (bits 7..2 = 42; X). The application's clock getter then sets
     the clock back to 0 (E137 `0x5004d3ce` to `0x5004d3ac`, D), and that set first counts operating time from a NAND
     page: E137, E142, E140, E133, E130 and E132 stopped there, on a read of `0x40680000`, `0x403e0000` or `0x40f00000`
     (op `0x102` or `0x103`, X). S-NVRAM now writes the signature with the clock, and where the lab does not run the
     power manager it runs the keeper of the start's clock (E143 `0x5005a6cb`, E137 `0x5004d521`), so the count finds
     no time gone and leaves the NAND alone. The page itself is not modelled.
   - *The save after a picture (2026-12-24, D, X).* The menu-close save (`0x500421cd`) writes nothing when `0x5003e85a`
     finds 27 replaced areas or more in the page at `(0xa32a9788)`. S-NVRAM set that pointer only for a camera with a
     kept state, so in a camera's first session the firmware read the count at address 0, where a picture leaves other
     bytes (`0x00fe0512` on E143): on E143, E146 and E147 the settings changed after it were lost unless the power
     lever was used. The boot's set-up is now written at every start (`test_nvram.mjs shot`; control: without it the
     first session's checks fail on the three bodies). E144, E148, E139 and E134 saved there before as well (X).
   - *When the camera saves (X).* E144, E148, E139 and E134 save M as the menu closes, as the E143 family does. The
     twelve others save nothing there: the return of E143's call, `0x503f01a4`, has no place on them, and a changed
     setting is not written when the menu closes. Their application saves at the power lever's off, where the lab
     closed the session at once. With S-NVRAM the session now closes when the application has called its flash save
     (E143 `0x503eee94`), at most 5 s of lab time on. The call comes in the lever's step on most bodies, 60 ms later on
     E137, and about 3.4 s later on E145, E129 and E132 when their warning screen comes first. With nothing changed the
     call writes nothing and still ends the wait: running on past it stopped ten bodies in parts the lab does not have
     (E130 `0x5004cabf`, E144 `0x5004da5b`; since 2026-12-24 E144 and E148 run on to the supply cut, hle-gaps/4.7.md
     4.7.63). A session without S-NVRAM closes as before. While a movie was being recorded the application made no save
     at the lever's off (X, five bodies watched); since 2026-12-26 it does (hle-gaps/4.3.md 4.3.96). Where the save does
     not come, the step record, `bin/session.mjs`'s stderr and the page say so.
   - *E142.* Its power-off also reaches the save of its 1 MiB state block (`0x50003994`, called at `0x502d8a63`, D),
     which is skipped as E144's is (`cflush_returns`, `block_save`).
   - *One body's settings on another.* A document names its model and another body refuses it, as before. One that names
     none is now taken on E143, E146 and E147 only, the bodies that wrote such files: E144's M image has E143's size, so
     nothing else would have told them apart. Files written by the build before this change load on E143, E146 and E147
     with the same stores, frame, lab time and setting as there, with and without the model's name, and stay byte for
     byte as they were (X).
   - *Run.* `test_nvram.mjs body` on all 16 bodies outside the E143 family, 12 of 12 or 13 of 13 each: setting 32
     (MODE_SLEEP) changed, the menu opened and closed, the lever's off where the body saves there, and a second session
     on the same file with 'MlR.', 'ElR.' and the setting. Controls: the file as it was before that save restores M and
     E without the setting; a document without a model is refused. The lever's off from the menu and from playback runs
     to its end with and without S-NVRAM on the 11 bodies tried.

   **Golden.** Nothing re-recorded, and none should move: the scenarios keep no state.

   **Open.** (E134's application made no flash-save call at the lever's off in the lab: closed since 2026-12-24, its
   power-off waited for its field sensors' logger, finding 183.) The operating-time page. The settings of the twelve
   bodies are lost when a session ends without the lever's off. The power-off's further course on the bodies without
   `power_native`.
174. **The E118 family's erase, compensation dial, mode dial and creative dial** (2026-12-23, `src/fw/facts.mjs`
   pictureErase and modeDial, `src/fw/models.mjs` E118, E120 and E122, `src/lab/play.mjs` comp_dial and KEPT_SWITCHES;
   `test/test_erase.mjs`, `test/test_compdial.mjs`, `test/test_dialnames.mjs`, `test/test_cdial.mjs`,
   `test/test_facts.mjs`). Closes the erase left open on E118 and E120 (findings 140 and 155) and hle-gaps/4.4.md
   4.4.11's Open 1.
   - *The erase on E118 and E120.* pictureErase looked for the picture file API's ids `0x7000f` and `0x70012`, which
     these two builds do not load. They trace with the function's name instead (`mov 1,d0; mov NAME,a0; call`, D: E118
     `0x502babe1`). Where neither id is loaded the rule now takes the function that loads each name:

     | name `api_picfile_` | E118 | E120 | what holds it (D) |
     |---|---|---|---|
     | `Erase_Object` | `0x502babdd` | `0x502af026` | code 33 at `0x502bac3a`, `0x502af083` |
     | `Get_AttrObject` | `0x502bad05` | `0x502af15c` | the fnode's +89 read at `0x502bad2b`, `0x502af182` |
     | `EraseAll_Object` | `0x502bac7c` | `0x502af0cc` | code 37 at `0x502bacc5`, `0x502af115` |
     | `LockAll_Object` | `0x502bb4f6` | `0x502af9f1` | codes 35 and 36 at `0x502bb55d`, `0x502afa58` |

     E122 loads both the ids and the names, in the same functions: with its ids changed the names give the same four
     addresses (`test_facts`), which checks the second form against the first. The 16 others hold only
     `api_picfile.c` (X, a byte scan). The rating's erase has no name on the two and stays null. A function's entry is
     now the nearest call target that starts a function: the call scan reads at every byte, and E122 has a target
     inside an instruction (`0x502d735c`, X). The other bodies' facts are unchanged (X).
   - *The erase, result (X).* `test_erase` 31 of 31 on E118 and on E120, every erase through the dialog: the file's
     entry, its chain and the free counts, the emptied folder, No Picture, and S1 and S2 after PLAY taking 100-0001 in a
     new folder. eraseCurrent is native on all 19 bodies.
   - *E122's compensation dial.* The PEN-F's top dial is UI_IN's position switch `0x1905`, bits 0..18 of group 9. The
     level getter `0x50177e44` answers it through `0x50177f87` from the board's value table (the pointers at
     `0x615fcbf0`, D). Position k sets setting 2 to 768 - 256 k / 3 in 1/256 EV: +3.0 EV at 0, 0 at 9, -3.0 at 18 (X,
     every position). The lab started it at its default idle position, the second, so every E122 session ran at +2.7 EV.
     It now starts at 9 (`switch_idle`), and the plan at EV 12 is E118's, Tv 2051 and Av 1276 (Tv 1710 and Av 935
     before, X). `comp_dial` is a control like `still_movie`: `switch:comp_dial=K`, a row on the page, the position in
     the status, kept over the power lever's off and on (X, `bin/session.mjs`: `carried` has comp_dial 3).
   - *The mode dial on E118 and E120.* modeDial knew one form of the reader. These two (`0x501675f2`, `0x5015e30d`) read
     the code table through a helper (`0x5016a090`, `0x50160c54`, D), so the positions had no names and a session
     started at the first: M on E118, iAUTO on E120. The rule reads the second form too. The positions are, from 0 (D):
     E118 (table `0x601b2bd0`) M, S, A, P, iAUTO, ART, SCN, PHOTO_SESSION, Movie; E120 (`0x601a8fd8`) iAUTO, ART, SCN,
     PHOTO_SESSION, Movie, M, S, A, P. A session starts at P: position 3 on E118, 8 on E120. Both draw a mode guide at
     each turn (E120 since its strobe's charge task runs, finding 172), and all nine texts are their position's (E118
     "Set the Shutter Speed Manually" at S, "Combines two or more template images into one image" at PHOTO_SESSION; X).
     The page calls PHOTO_SESSION "Photo Story" (I).
   - *E122's creative dial.* `0x1906`, five bits, was decoded without names. A turn sets setting 906, and 1083 with it,
     to 976, 910, 907, 908 and 909 for positions 0 to 4 (X), ids that the build names (D):
     `MODE_COLORTONE_DIAL_MONOCHROME_CREATOR`, `_COLOR_CREATOR_2`, `_NEUTRAL`, `_ART` and `_COLOR_CREATOR`. E147's
     family has the same five names in the same order (`0x1906`, setting 897; D). The dial is wired with the labels
     MONO, COLOR, NEUTRAL, ART and CRT. Each position but NEUTRAL opens its page (X). A turn while such a page is open
     is acted on when the page closes, by OK or by itself (X); what holds it was not read.
   - *Siblings.* E118's and E120's UI_IN tables hold no `0x1905`, `0x1906` or `0x1909` (X), and their entries say so
     (null). modeDial and pictureErase were run on all 19 images; no other body's answer changed (X).
   X: `test_facts` 2161 of 2161; `test_erase` 31 and `test_playinfo` 21 on each of E118, E120 and E122; `test_compdial`
   33 on E122 and 3 on E143; `test_dialnames` 14 on E118 and on E120; `test_cdial` 13 on E122, 22 on E147 and 6 on E143;
   `test_smswitch` 25 on E147; `test_lensaperture --session` 5 on E122; `test-pure` passed. Controls: E122 without the
   ids; E118 without the name (no fact) and with another code (refused); E118's dial helper with another return (no
   table); E122 started at position 1 (+2.7 EV); the dial names moved one position on.
   **Golden.** Not run. No move is expected: golden.json is E143's, whose facts and controls are the same.
   **Open.**
   1. What holds a creative dial turn while a page is open on E122 (?).
   2. Which way round these dials turn on the bodies is not in the firmware (?).
   3. E118's mode dial sweep counted one A-CPU-DIV0 at `0x60556c60` (lenient mode); not looked into.
   4. The erase-all and unlock-all facts of E118 and E120 have no user yet: the playback menu's Erase All is wired on
      E143, E146, E147 and E148 alone. (Card Setup's All Erase runs natively on E118 and E120 since finding 212.)
175. **The TGs' exposure plan, and the exposure and focal length in S2's file on the 16 bodies without a native EXIF
   set** (2026-12-23, `src/fw/facts.mjs` aePlanCommit and exifShot, facts `ae.plan` and `exif_shot`; `src/lab/rec.mjs`
   exif_values; D unless tagged). Closes hle-gaps/4.4.md 4.4.11 Open 2, finding 147's three reasons and finding 158's
   Open on the TGs' Exif FocalLength.
   *The plan.* On E145, E129 and E132 S-EXPOSE read Tv, Sv and Av as 0 at every brightness (1 s, F1.0, ISO 3), while the
   screen showed 1/500 F2.8 ISO 100. The calculation ran and published the right values; only the place the lab read was
   wrong. The maps' answers for E143's plan `0x62a919dc` (E145 `0x61d319fa`, E129 `0x62672284`, E132 `0x6267664c`) are
   named by no instruction (X, a byte scan). The calculation (E145 `0x504038a6`, E129 `0x503d9a6f`, E132 `0x503de07a`)
   makes the plan on its stack, publishes it from there (E145 `0x504043c9`, called at `0x50403949`) and ends with a copy
   of its 76 bytes to a static block: E145 `0x5040398a` to `0x61d3aa34`, E129 `0x503d9aed` to `0x6267a520`, E132
   `0x503de0f8` to `0x6267e920`. aePlanCommit reads that copy where aeInit reads the row form (these three), one in the
   image and behind a call of the plan's publish, and the port places the plan there (how `plan-commit`). On the 15
   others the port's place was right already: the first region the AE init clears (X, all bodies; `test_facts.mjs` holds
   it).
   *Result (X).* On the three alike, with Tv + Av - Sv equal to the BV each time:

   | EV | Tv, Sv, Av | The plan | The screen |
   |---|---|---|---|
   | 12 | 2322, 1280, 750 | 1/537 s, F2.76, ISO 100 | 500, F2.8, 100 |
   | 8 | 1536, 1298, 530 | 1/64 s, F2.05, ISO 105 | 60, F2.0, 100 |
   | 15 | 2322, 1280, 1518 | 1/537 s, F7.81, ISO 100 | 500, F8.0, 100 |

   The screen was read on E145 at all three, on E129 and E132 at EV 12 and 8. E132 plans too once its date and time
   setting is answered (UP and OK five times), which 4.4.11 had not done.

   *The file.* The EXIF set as a whole did not run on the 16 (on the E118 family it divided by zero in its white balance
   helper, finding 103, and runs since finding 211; on the others since finding 221), but its conversions do on their
   own, and exifShot reads each from the code that uses it (E144's addresses; E122's in brackets):
   - ExposureTime: the set's conversion of Tv, `0x5042357d` (`0x505a4ae0`), the last call before the place its bulb
     store jumps to; the bulb store is the one place that divides the measured time by 10 over 100. FNumber: of Av,
     `0x5042360a` (`0x505a4b3b`). Both take two limits and the exposure step.
   - The limits are what TAKE's shot-record fill writes to the halfwords the set loads: TAKE_EXPOSE's shutter range by
     its getter `0x50442d5e` (`0x505bd5b5`), and settings 49418 and 50026, the lens's open aperture and the one shown
     for it. On the TGs the set asks two functions for the apertures instead (E145 `0x500f4efb`, `0x500f4f3c`). The step
     is setting 35818. Finding 147 had the aperture limits as 0 in the store; with a lens mounted (S-LENS) they are 761,
     F2.8 (X), so TAKE's limits break no conversion.
   - ISO: rec_bracket_after_trig's converter `0x5043acb0` (`0x505b6264`).
   - FocalLength: the getter TAKE's lens step stores it from, `0x500ee2bd` (`0x501662ec`), in mm over 1; on the TGs
     builtinFocal's, in hundredths over 100.
   - Orientation: takepic stores the code of PER_ROTATE's getter in the record (E144 `0x50050843`, called at
     `0x502a871b`, the halfword +28848), and the set keeps 6, 3 and 8 of it, else 1, at the tag's offset +18
     (`0x5030df0e..0x5030df2e`; E143's own at `0x5042c428`). exifShot reads the field, the getter and the offset on 13
     of the 16 bodies; E118, E120 and E122 have no such code. S-EXIFPRM writes both where PER_ROTATE runs: E144, E148,
     E139, E137, E142 and E140 (X: roll 52 gives 8, roll -52 gives 6). Elsewhere the file keeps the template's 1. All 16
     images hold the forms of the four values as the rule wants them. S-EXIFPRM (exif_values) calls them natively on
     settings 41002 and 41018, which TAKE's exposure record takes and the plan's publish sets, and on the plan's Sv,
     setting 50522 (I: on the camera the record's Sv is TAKE's state's, `0x502a845a`).
   *Result (X).* The file equals the shooting screen's shutter, f-number and ISO on all 16 bodies at EV 12 and at EV 8,
   and the lens's focal length. At EV 12: E144, E148, E139, E134, E137, E142, E140, E125, E130, E133 and E122 (its
   compensation dial at 0 EV, finding 174) 1/250 F5.6 ISO 200 25 mm; E118 and E120 1/250 F5.0 (their conversion rounds
   Av 1276 down, and their screen shows F5.0 too); the TGs 1/500 F2.8 ISO 100 4.5 mm. (On E142, E140, E130 and E133 the
   screen's ISO was read at EV 12 only.) No body is left at the template. One the rule does not read would have the fact
   null and keep the zeros; `test_storage.mjs` holds that as its control.
   *Run.* `test-pure.mjs` passed; `test_facts.mjs` 2192/2192; `test_lensaperture.mjs` with its session on E145, E129 and
   E132 (17/17 each) and E118 (5/5); `test_storage.mjs --session` on E144 57/57, E145 57/57, E130 58/58, E122 75/75,
   E118 75/75 and E120 75/75; `test_playinfo.mjs` on E145 and E129 (17/17 each); a session of two pictures with the
   screens on each of the 16 bodies. Not run: the storage session on the ten other bodies.
   **Golden.** Not run. No move is expected: golden.json is E143's, whose plan address, facts and EXIF route are as
   before.
   **Open**
   - The Sv's own source on the family (TAKE's state) is not made; it equals the plan's only without a flash (I).
   - (A bulb shot's ExposureTime, which stayed 0/100: closed. The file has the time the shutter was held open,
     `docs/hle-gaps/4.3.md` 4.3.83 and findings 199 and 208.)
   - (The rest of the set, the lens's tags and the maker notes' exposure: closed by findings 211 and 221, but for the
     white balance gains and the flash.) (PixelXDimension and PixelYDimension: done 2026-12-24, finding 178.)
176. **Two stops on single bodies: E125's Super Control Panel at OK, E133's Movie choice** (2026-12-23). Open were a
   fault on E125 at the second OK of the panel, a black screen on E133 after a movie, and keys that seemed dead on E145
   after a movie.

   **E125: an object 8 bytes too small, which the firmware's heap hides.** OK on any cell stopped the GUI at
   `0x50e3672e` (fault 3, X). The panel's constructor `0x50e3656c` stores 13 words from +196 on (the loop
   `0x50e366ba..0x50e366f3`, its bound `cmp 13,d2` at `0x50e366f1`, D), to +248, in an object it was given 240 bytes for
   (`0x50e3676a`, `0x50e3679a`, D). The firmware's malloc hands out a whole block of a pool: requests up to 128, 2048
   and 16384 bytes get 192, 2112 and 16448 on E125 (malloc `0x500021de`, the gets `0x5000247b`, `0x5000260b`,
   `0x5000255c`, D), so the 8 bytes land in the block's slack. S-HEAP packed blocks at 16 bytes; the next one was the
   panel's child object, whose vtable word the loop overwrote with 1, and the panel's destructor `0x50e366fa` called
   through it (X). `src/fw/facts.mjs` heapBlocks reads the three pools at malloc, and S-HEAP hands out the pool's block,
   on every body from the pool's own memory (finding 184). `OM_HEAP_BLOCKS=pool` or `16` is for a control. OK, a value
   change and OK again now work on the panel's 28 cells (two of them, shown as "--" in P, do nothing at OK), X. The
   blocks cost 490 KB against 263 KB packed at the start, 555 KB after the 28 cells, of S-HEAP's 2.1 MB (X).

   With whole blocks the reply block of an asynchronous play request can take the place of the request's own. The
   transaction frees the request's RSB before S-PLAYSEQ finishes the request; on E125 the RSB (7088 bytes) and the play
   module's response block (6836) come from one pool, the response took the RSB's place, and playback stayed at
   ID_ST_PREPARE (X). The notify now gets a copy of the RSB's head made at the execute (`src/lab/camapp.mjs`
   play_execute, `rsb_head`), on a body with pool blocks alone.

   The pools' limits and blocks are 192 / 2112 / 16448 and 256 / 2176 / 16512 on E143, E146 and E147, E125's on the
   other bodies read; E134, E130 and E133 have a third form of malloc, with E125's sizes (D, finding 184). E133 (loop at
   `0x50d6edb8`) and E130 (`0x50d39891`) store 4 bytes past a 236-byte panel object, inside the rounding to 16 (D). A
   probe that checked the bytes behind every block on the 19 bodies, over the panel, the menu, S1, S2 and playback,
   found an overrun on E125 alone (X, that one flow). Another flow, the AF Target Mode Settings screen, has one on E143,
   E146 and E147 (`docs/hle-gaps/4.4.md` 4.4.16).

   **E133: event 35 is not a touch there.** REC with the mode dial at the movie position opens the Movie choice, and OK
   on it left the black screen (`SS_COMMON/ID_ST_BLACK_SCREEN`) for good (X). The GUI posts event 35 there to the camera
   application through the CA caller (E143 `0x51084994`, E133 `0x50c76d99`), and S-CAFWD answered it with 0 in the
   application's place, as the GUI's touch forward. That is E143's id. The caller looks the event up in a table of
   {event, code} rows (E133 `0x6138d7b0`, 40 rows) and sends one code apart, the touch forward (D):

   | Body | Touch event | What event 35 is |
   | --- | --- | --- |
   | E143, E146, E147, E148 | 35 | the touch |
   | E144 | 33 | `0x4000021` |
   | E139 | 32 | `0x4000021` |
   | E134 | 31 | `0x4000021` |
   | E137 | 30 | `0x4000021` |
   | E142, E140 | 32 | `0x4000023` |
   | E130, E133 | 30 | `0x4000006` |
   | E145 | 38 | `0x4000022` |
   | E129 | 36 | `0x4000022` |
   | E132 | 37 | `0x4000022` |
   | E125 | 30 | no row |
   | E118, E120, E122 | 28 | no row |

   E133's own PostEventToCA agrees: it tests `cmp 30,d3` at `0x50e1b310` where E143's tests 35 at `0x5124f5e7` (D).

   S-CAFWD is gone. It stood in for a call through an object that is null in a lab without the camera application
   (`docs/om1-input-spec.md` section 6); every play session runs the application, and the forward goes through natively
   on the 16 bodies with a touch panel, with S-LENS too (X, a tap on the shooting screen and one in the menu). The
   session still records the GUI's forwards, with the event `src/fw/facts.mjs` caTouchEvent reads from the body's table.
   Answering the right event with 0 would not have done: on E118, E120 and E122 MENU then no longer opened after a tap
   (X), and natively it does.

   **E145: no stop.** The report's first REC only closes the mode dial's guide (`docs/hle-gaps/4.5.md`), the second one
   starts the recording, and PLAY was pressed while it ran (X: recording for 2.3 s before PLAY and 3.0 s after it). One
   more REC ends the movie, and PLAY then enters playback and leaves it (X). S-SCPUDEV's STB_CHARGE has no part in it.

   **Run.** `test/test_scpok.mjs` (E125: 28 cells; control `OM_HEAP_BLOCKS=16`, which stops at `0x50e3672e`);
   `test/test_moviestop.mjs` (the touch event on 19 bodies; REC, REC, PLAY, PLAY and the menu after on E133 and E145;
   control the mutant cafwd-35, which leaves E133 on the black screen). Both have a block in `bin/test.mjs`.

   **Golden.** No scenario was run. `golden.json`'s sessions are E143's; `power`'s move in output alone, as the stand-in
   list no longer names S-CAFWD (X). E125 alone changes its heap, and with the native lens (the default on E143, E146
   and E147) the forward was native before. A session on those three with `OM_EMU_LENS=stand-in` and a touch now runs it
   natively, where frames after a tap were the same on E143 and E147 (X).

   **Open.**
   - (S-HEAP with the firmware's block sizes on every body, and the third form of malloc: closed by finding 184.)
   - (The four forwards of a tap on E118, E120 and E122, where the application forwarded the touch and S-TOUCHMAP posted
     it too: closed by `docs/hle-gaps/4.7.md` 4.7.57, two on E118 as on the others, X.)
   - What the GUI asks with event 35 on the ten other bodies where it is no touch. REC, OK, PLAY and MENU at dial
     position 5 gave the same screens with the old answer on E130, E137, E142 and E134 (X).

177. **REC_IMAGE's own task on E144, E148 and E139: brackets write a file a frame** (2026-12-24, `src/fw/facts.mjs`
   recImageQueue, fact `rec_image`; `src/lab/rec.mjs` image_queue; D on E144 unless tagged). Closes, for these
   three, hle-gaps/4.3.md 4.3.70's first Open (finding 148 is the E118 family's and stays open). recImage reads
   the REC version of E143, E146 and E147 and refused the family's, so S-RECIMAGE stood in for the task and a
   bracketed shot made one picture without a word.
   *The code.* The task has E143's shape on one CPU: static task 32 `0x503f89f8` (E148 32 `0x503fd2c0`, E139 31
   `0x503f74b1`) takes its packet from its queue alone (the id at `0x60041866`, REC_FILE's own receive `0x503f1206`, no
   test of `0x8050`), then for each frame rec_bracket_entry `0x503f2982`, rec_bracket_update `0x503f2b0c`,
   rec_make_image_pre `0x503f8b31`, rec_make_image `0x503f8bbf`, rec_make_image_finish `0x503f8c55`, which posts a still
   to REC_FILE's queue, pAlive's word cleared (`0x503f8ad5`) and rec_bracket_finish `0x503f2eb5`. With Free set (the
   last frame's) REC_FILE's task sends the reply itself (`0x503f5e0c`, the call `0x503f5e21` of `0x503f1192`).
   The shot record's fields, each with TAKE's one fill of it from the settings store (`0x502a753d..0x502a75c1`,
   `0x502a7810`):

   | Field | E144, E148, E139 | Setting |
   |---|---|---|
   | A-B, G-M bracket on (`0x503f2aa9`) | +28764 +28766, +28772 +28774, +26124 +26126 | 35217, 38737 |
   | A-B, G-M, ISO counts | +28768 +28770 +28776, +28776 +28778 +28784, +26128 +26130 +26136 | 38769, 38785, 40401 |
   | A-B, G-M step (`0x503f32e0`) | +28761 +28762, +28769 +28770, +26121 +26122 | 35841, 38753 |
   | ISO step (`0x503f35c3`) | +28778, +28786, +26138 | 40426 |
   | aspect (`0x503f2bc9`) | +28812, +28820, +26172 | 12417 |
   | exposed Sv (`0x503f3609`) | +28864, +28872, +26224 | 41034, by TAKE's exposure record (`0x502aab8c`) |
   | Sv (`0x503f35bf`) | +28866, +28874, +26226 | TAKE's own state |

   rec_bracket_set_sv `0x503f356f` takes the ISO step from the Sv for the second frame and adds it for the third, and
   rec_bracket_after_trig `0x503f36e0` writes the file's ISO from the result. So the task needs the record's Sv, or it
   writes another ISO over the right one.
   *The rule.* recImageQueue finds the functions by their traces and reads each part above in its form, one of each, and
   throws on none or two. The three bodies differ in small things it allows for: the record's register in the bracket
   test (a3; E139 a2, `0x503effa5`), and TAKE's fills calling the settings read `0x5003ea6d` through a wrapper for each
   type (E139 calls its own, `0x5003ea7c`, directly). The fact was null, and S-RECIMAGE stayed, on the 13 others; E145,
   E129 and E132 are read since finding 186, the last ten since finding 196. On E142, E140, E130, E133 and the E118
   family the task that calls rec_bracket_entry opens in another way (`0x503c5d37`, `0x503d2bb4`, `0x503d9cf9`,
   `0x503ce195`, E122 `0x50510a9f`). On E134, E137 and E125 recTraceScan did not find the trace table, which is there
   (finding 196).
   *The lab.* H-RECIMAGE starts the task and S-RECREQ posts it the packet, as on E143, without H-RECSHARED and
   H-RECIMGPRO: this version has no flag table, and its header clear asks no imgpro unit. S-JPEGENC still stood in for
   rec_jpeg_make_image as a whole (at its inner points since finding 197). takeShot, takeExposure and takeFills refuse
   these bodies (X), so the shot's record is the lab's block, as before, with HandleTarget 1. S-EXIFPRM now also gives
   it the fields above, the Sv from the exposure plan (setting 50522; I, as finding 175's ISO).
   *Result (X).* On the three alike a plain shot makes one file in REC_IMAGE's task. On E144 and E139 it is byte for
   byte S-RECIMAGE's file, and on E144 the shot's error logs are the same as with S-RECIMAGE. ISO 3F 0.3EV makes three
   files, ISO 200, 160 and 250; WB A-B 3F 4Step makes three, WhiteBalanceBracket 0 0, -4 0 and 4 0. The camera's count
   follows, and PLAY, LEFT, LEFT shows the three.
   *Run.* `test_recimage_old.mjs` 15/15 on each of the three (its controls: S-RECIMAGE in the task's place makes one
   file of the ISO bracket; the record without its Sv gives another ISO; the frame count forced to 1 stops the session);
   `test_storage.mjs --session` 59/59 on each of the three and 57/57 on E145; `test_playinfo.mjs` 20/20 on E144;
   `test_standins.mjs` units 38/38; `test_bracket.mjs` 17/17 on E143; `test-pure.mjs` and `test_facts.mjs` all passed; a
   plain shot on E142, E130 and E122, still S-RECIMAGE's, and on E146, REC_IMAGE's as before. (The brackets on E146 and
   E147 are `test_bracket.mjs`'s, 9/9 each.)
   **Golden.** No recorded session moves: golden.json is E143's.
   **Open**
   - (REC_IMAGE's task on the 13 other bodies, where a bracket made no pictures of its own: closed by finding 186 on
     E145, E129 and E132 and by finding 196 on the other ten.)
   - rec_jpeg_make_image as a whole. (Closed by finding 197: the points in it are read, and all but the encoder runs.)
   - TAKE's shot table and fills on the family: the second form of takeExposure and takeFills (takeShot's: findings 192
     and 198). Without them RAW is not recorded: RAW alone is refused by name, RAW + JPEG writes its .JPG (S-NOORF,
     finding 178).
   - Two cards on E139: a save mode other than 0 is refused as before (its packet has no RecordMediaMode, X at 1 and 3
     with one card).
   - Not driven: G-M with A-B (nine frames). (Driven on E145, E129 and E132: finding 186.)

178. **The recorded file on the 16 bodies: its aspect, a RAW selection, the Exif size and the thumbnail** (2026-12-24,
   `src/lab/rec.mjs` aspectFill, typeFill, jpegResultFields; D and X as tagged). On every body but E143, E146 and E147
   the shot's record is the lab's block and rec_jpeg_make_image is stood in as a whole, so three things of the file did
   not follow the camera: every picture was 4:3, a RAW selection wrote a .JPG and said nothing, and the Exif size was
   0 x 0 with a thumbnail of length 0. Each is now read from the body's own code at run time: one form, one place, and a
   refusal by name on none or two. The three readings hold on all 16 (X).

   **The aspect.** TAKE's shot-record fill copies the setting 12417 to the record's byte, from which
   rec_bracket_update makes the packet's ImgAspect (finding 145): `mov 12417,d0; mov 0,a0; clr d1; call; mov d2,a0 (or
   d3); movbu d0,(AT,a0); mov 37297,d0` (D; E144 `0x502a7810` +28812, E130 `0x502a4469` +23012, E118 `0x5021ee37`
   +18580). The setting follows MODE_ASPECT_RATIO at once (X; the id is 269 or 270 by body), so the picture's size, the
   record's byte and ImgAspect now take it. The descriptor's five values each have a row in the size list: 1 1600 x
   1200, 2 1584 x 1056, 3 1536 x 864, 4 1216 x 1216, 9 864 x 1152. On E144 and E148 the call is a read for one type of
   setting: it takes only an id whose low 4 bits are 1 (E144 `0x5029b30d`; the read exifShot found, `0x5029b3b2`, wants
   10) (D).

   **The file type.** The same fill makes it from the settings 33089 (the quality) and 33329 (MODE_RAW): quality 4 gives
   2 (RAW), 3 gives 1 (TIFF), else MODE_RAW 1 gives 5 (RAW + JPEG), else 0, to one halfword (D; E144
   `0x502a7369..0x502a73ac` +28596, E118 +18428). The lab makes no .ORF on these bodies: a RAW picture alone, and a
   TIFF, now stop the session with a message that names the type. RAW + JPEG records its .JPG; the .ORF it lacks is the
   new stand-in S-NOORF, which the session lists, the record log says and the picture's sentence says. The record's own
   halfword stays 0 for that JPEG: the header maker reads it and knows 0, 1 and 2 alone (E144
   `0x5030b3eb..0x5030b407`, D); with 5 there the lab's run faults at `0x5030b427` (E130 `0x50303678`,
   E118 `0x505145a0`, X).

   **The Exif size and the thumbnail.** The header maker writes Exif 0xa002, 0xa003 and IFD1's 0x202 from three words of
   the record that rec_ImgPro_Jpeg_Result leaves. That function is the last but one of rec_jpeg_make_image's calls on
   the 16 (D; where the build has a trace table its name agrees). It is E143's without the 51200-byte copy: after `add
   41984,Dn` it stores the packet's Size, three preview fields, the thumbnail's length, the width and the height, the
   last two from the primary record's +12 and +14.

   | Body | Jpeg_Result | length, width, height in the record | the thumbnail's place |
   |---|---|---|---|
   | E144 | `0x503f98bc` | +4376, +3948, +3952 | +28584 |
   | E148 | `0x503fe1bf` | +4376, +3948, +3952 | +28592 |
   | E139, E134 | `0x503f8427`, `0x5040e606` | +2072, +1644, +1648 | +25944 |
   | E137 | `0x503e1b25` | +2072, +1644, +1648 | +24804 |
   | E142, E140 | `0x503c68b5`, `0x503d3726` | +2040, +1644, +1648 | +23908, +23900 |
   | E125 | `0x503fd61d` | +2020, +1644, +1648 | +24060 |
   | E145 | `0x503d174b` | +4312, +3948, +3952 | +24920 |
   | E130, E133 | `0x503da6cc`, `0x503cec13` | +2040, +1644, +1648 | +22784, +22812 |
   | E129, E132 | `0x503aa442`, `0x503ae116` | +2008, +1644, +1648 | +22192, +30412 |
   | E122, E118, E120 | `0x505115a4`, `0x504f829c`, `0x504d1dcb` | +2548, +2172, +2176 | +18480, +18416, +18360 |

   E142, E140, E145, E130, E133, E129 and E132 open by loading a word of the packet (`mov (28,a0),d0`; the last four
   `mov (152,a0),d0`), not by storing it, which is why jpegResultTail refused them; the rest is the same. The place is
   the record's word the thumbnail's destination record takes its address from, Addr + that word, 160 x 120 (one form on
   the 16, E144 `0x503fd2c0`); it equals IFD1's 0x201. S-JPEGENC wrote the lab's thumbnail there and the three words
   (since finding 197 the place is the library's destination record's and Jpeg_Result itself writes the three words; the
   record's builder is no longer read), and the firmware's header maker does the rest: the file's Exif size is the
   picture's own and the thumbnail decodes, on all 16 (X). The maker note's size and thumbnail fields follow too (X on
   E144, E130, E118: the only other bytes that change). On E143, E146 and E147 the size stays the request's 5184 x 3888
   (4.3.58): there the lab leaves the primary's record as the request made it.
   These bodies do not clear the header area: at the second picture the pool's buffer still holds the first one's header
   (X on E144, E130, E118), so the bytes behind a thumbnail may be an older one's.

   *Result (X).* A default 4:3 file was unchanged byte for byte by the aspect and RAW parts on E144, E130 and E118
   (64,702 bytes); the third part changes its header alone.
   *Run.* `test_aspect_old.mjs` 4/4 and 15/15 and `test_raw_old.mjs` 4/4 and 6/6 on E144, E130 and E118,
   `test_exif_old.mjs` 3/3 and 6/6 on E144, E148 and E139, each with its mutant; their form parts on all 16; a probe of
   the five aspects on the 16; `test_raw_old.mjs --session` on 11 more bodies 6/6 (E132's quality setting offers no RAW,
   E145 not run); `test_storage.mjs --session` on E144 57/57, E130 58/58, E118 75/75, E143, E146 and E147 71/71;
   `test_playinfo.mjs` on E144, E148, E139, E130, E118, E122, E145 and E129; `test_shotplay.mjs --session` on E142 and
   E130; `test_raw.mjs` on E143 and its session on E147, `test_exifsrc.mjs --session` on E143 and E146,
   `test_bracket.mjs` on E143; `test_standins.mjs` units 38/38, `test_sources.mjs --units` 23/23; `test-pure.mjs`.
   The five-aspect probe, the 11 more bodies, `test_playinfo.mjs` and `test_shotplay.mjs` ran before the last commit,
   which regroups the code and changes no file.
   **Golden.** No recorded session moves: golden.json's sessions are E143's.
   **Open**
   - The .ORF on the 16: it needs REC_IMAGE's rec_raw_exec, the shot's Bayer frame and the image library's unit 7 (the
     RAW codec is on the boards since 2026-12-24, finding 189). TIFF's own route was not read.
   - The size is the picture's and not the request's, and no preview is made (finding 197: rec_jpeg_make_image runs but
     for the encoder).
   - The same fill also copies the settings 33089, 33121 and 33105 to the record (E144 +28688, +28704, +28708,
     `0x502a7309..0x502a734d`, D). The lab does not write them; what the file shows of them was not looked at.
   - E145's first S2 in a scratch run stopped in S-RELSEQ's START_SHOOTING_PICTURE ("more than 400000 stub calls", X);
     its aspect and thumbnail were read from a later shot. (Closed by finding 179.)

179. **Three stops of the application's own deferrals and orders: the TGs' first S2, the Recording Volume page, REC at
   the dial's Movie** (2026-12-24, `src/lab/camapp.mjs` H-DEFERHOLD, S-SNDLEVEL, MOVIE_START_DIAL; `src/fw/facts.mjs`
   soundLevel; X unless tagged). All three are of control camapp 1, where the HLS components do not run and the lab
   posts what they would.
   *What was open:* on E145 the first S2 of a session ended it ("START_SHOOTING_PICTURE: more than 400000 stub calls")
   for `s2`, `s1:down s2` and `ok s2`; OK on the menu's Recording Volume ended it in an event storm on E142, E140, E130
   and E133; and REC with the mode dial at Movie recorded without a REC mark on the display (hle-gaps/4.3.md 4.3.77).

   **The first S2: finding 22's deferral in another settle.** Where the date prompt closes in the shot's own step, the
   GUI's event 19 reaches the application 1.7 ms after START_SHOOTING_PICTURE, inside that callback's settle. The
   release's state ShootingStill answers it by making it the pass's next event (`0x50c06881`, D), and the main loop
   posts it to itself again after each pass (`0x50bf862f` calls `0x50c37875`, E143 `0x5108b904`: d0 the event, 0 for
   none, d1 its parameter, D). The state ends with END_SHOOTING_PICTURE, which S-RELSEQ posts only after that settle, so
   it ran 5240 passes of about 54 us to its limit. On the camera the modules' notifications arrive while the application
   spins (I).
   H-DEFERHOLD: an event that comes to `0x5108b904` a hundred times in a row from one caller, with nothing between, is
   held at the next post, and given back after the next pass that has no event of its own, behind the message that pass
   took, where the spin would have it. So the application rests, the settle ends and lab time goes on. A deferral that
   ends by itself is left alone. Several events deferred one after another are each held; two that alternate would not
   be (X, a unit: no session is known to do it). The function is paired exactly on all 18 ported bodies. Since finding
   198 the hold is on under camapp 3 as well, but on E143. E145's first shot uses it twice; E129, E132, E133 and E142
   not at all.
   `s2`, `s1:down s2 s1:up`, `ok s2` and `s2` after 1500 ms each put one file on E145's card, and PLAY shows it.

   **Recording Volume: the sound component's readout.** The page asks the sound API for the microphone's level (user 22
   of category 96), which registers the GUI's callback and sends the sound component a request (E142's TRA 671,
   `0x50753f01`, D). Until the callback's event EVT_REFRESH_MIC_LEVEL_BAR (`0x9c01`) comes, the menu viewer puts every
   other message back (its own awaited-event word, E142 `0x6246dbd4`, read at `0x50dcd2c3`, D), so the release of OK
   (`0x900d`) went round 809 times from `0x50e5e3d1` to the storm guard. No component runs under control camapp 1 and
   S-TRAACK answers the request alone. On E143 with the components native the sound component notifies the readout's end
   (`0x50b8398e`: category 96, CBS_END_SOUND_LEVEL, 302) 73 and 104 ms after the request, and sends itself the request
   again (`0x50ce60ea`).
   S-SNDLEVEL calls that notification natively, after the step, once for each request the application sent. The rule
   soundLevel reads both from the image: the one function that notifies 302, and the request that the step around the
   readout builds after it (669 on E137, 671 on E143, E146, E147, E144, E148, E139, E140 and E142, 673 on E145, 13530 on
   E118, E120, E122, E125, E129, E130, E132, E133 and E134; one of each on all 19 images).
   The page opens, UP moves the value and the setting (652 on E142, E140, E130 and E133, 653 on E145, 650 on E139:
   MODE_MIC_LEVEL by name on E130, E133 and E139), OK keeps it, MENU leaves. Seen in pictures on eleven bodies: those
   four, E145 and E129, and under Movie mic / Recording Volume / Built-In on E137, E125, E134, E139 and E144. The level
   bars stay empty: no sound is measured.

   **REC at the dial's Movie: the order of S-RELSEQ's callbacks.** Under control camapp 3 E143's native sequence posts
   START_RECORDING_MOVIE (216) first there, then 205, 206, 233 (ENABLE_AFL) and START_SHOOTING_MOVIE (92). S-RELSEQ
   posted 216 last, an order that was a guess from the names (om1-shutter-spec.md item 46). With the dial at Movie the
   application stands in ShootingMovie, where START_SHOOTING_MOVIE before START_RECORDING_MOVIE did nothing, and
   START_RECORDING_MOVIE ran startRecordingMovie with no START_SHOOTING_MOVIE after it (E139's trace strings). From the
   other positions it comes from ShootingStill, where START_SHOOTING_MOVIE runs startRecordingShootingMovie, so there
   the old order stays. S-RELSEQ now posts 216, 205, 206, 92 with the dial at the position the build names MOVIE. This
   was not E139's and E145's alone. With the old order none of the 16 ported bodies of control camapp 1 drew the mark at
   Movie; with the new one all 16 do, and the second REC removes it; so does E143 with `--camapp 1`. On E144, E148,
   E139, E134 and E125 the counter goes on too; E143, E144 and E148 also draw a red frame round the picture. (E144, E148
   and E134 had been taken for bodies that draw it at Movie: their frames were of the dial's position 2, which is ART on
   E144 and E148 and A on E134.) MOVIE_PHASE's numbers, the suspects of the reports, are not the cause.

   **Run.** `test_firstshot.mjs`: units 11 of 11 (also in `bin/test-pure.mjs`), E145 13 of 13, E129 7 of 7, with the
   mutant no-deferhold as the control. `test_recvolume.mjs`: 10 of 10 on E142, E140, E130, E133, E145 and E139, with
   no-sndlevel. `test_movieid.mjs mark`: E139 3 of 3, E145 and E129 2 of 2, and 2 of 2 on each with no-moviestart.
   **Golden.** No recorded session moves: golden's sessions are E143's under control camapp 3, where none of the three
   is installed.
   **Open.**
   - The holds' limit of 100 passes is the lab's; how long the camera spins is not measured.
   - S-SNDLEVEL answers after the step, not after the component's 73 to 104 ms, so that a key released sooner is not
     deferred. The level is never measured.
   - The page was not opened on E132 (its clock must be set first), E148 (another menu), E118 (no Video tab
     among its first three), E120 and E122 (not looked at); the rule reads both values there (D).
   - ENABLE_AFL (233), which the native sequence posts between the ready pair and START_SHOOTING_MOVIE, is not posted by
     S-RELSEQ. The order of the stop's callbacks at Movie was not compared with the native one.
   - (E143's REC at the dial's P under control camapp 3 posts ENABLE_AFL alone and records nothing: not a gap. By the
     firmware's default REC switches High Res Shot on and off in the still modes, `docs/hle-gaps/4.3.md` 4.3.50.)

180. **The monitor's switches and the pop-up strobe: the start's positions on every body, and both as inputs**
   (2026-12-24, `src/fw/facts.mjs` evfRefused, lvStateSetting, fixedOutput, outputDeviceRequest; `src/lab/play.mjs`
   MONITOR_NORMAL, takeover_end, STROBE_CODE; `src/lab/camapp.mjs` S-OUTDISP, S-TRAACK; X unless tagged). Open were:
   the monitor's normal position on E143, E146 and E147 alone (hle-gaps/4.7.md 4.7.24, 4.7.32); Monitor rotate, which
   ended in "event storm: more than 810 GESetEvent calls" under control camapp 1; and finding 172's Open (2), the
   strobe raised at the start of E140, E130 and E120, with no input that moves it.
   - *The switches (D, each body's UI_IN tables).* 16 bodies have at least one of `0x2403` (joint), `0x2402` (lift) and
     `0x2401` (rotate); E129, E132 and E145 none. Their polarity differs from body to body (`0x2402` is 0 on E125 and 1
     elsewhere, `0x2401` 0 on E133, E140 and E142), so E143's levels 1, 1, 0 mean something else there. The start is
     now set by state (0: the bit at the entry's polarity). Before, all bits but `0x2402`'s were 0: E122, E134, E137,
     E139, E144 and E148 started at the selfie position (the AF target mirrored on E134, E139, E144 and E148, `|o|`
     without effect), E133, E140 and E142 rotated, E118 at the normal one.
   - *Which states are normal.* getOutputDisplay calls one check of the monitor's position before its eye sensor
     branches (E143 `0x510517a1`; rule evfRefused; D). It refuses 4 and 6, and 3 by a setting, on E143; 3 and 4 on E118
     (`0x50b6e311`); 3, 4, 5 on E137 (`0x50c31719`); 3, 4, 6 on E125; 2, 3, 4 on E122 (`0x50b776c0`); 2 and 3 on E140
     (`0x50ca9f49`), E120 (`0x508eeaec`), E130 (`0x50c255c5`), E133 (`0x50c51297`) and E142 (`0x50cad6db`). Position 2
     is the lift at state 0: where the finder is refused there the monitor tilts and 2 is the monitor lifted (I). So the
     start is 1, 0, 1 (`0x2403`, `0x2402`, `0x2401`) where it turns and 1, 1, 1 where it tilts. With 1, 0, 1 on E120,
     E122, E130 and E140 the eye sensor ended in a fault or an event storm; with 1, 1, 1 the function answers 6 itself.
   - *The position the firmware computes at the start.* E140 `0x50ca9e53`, E120 `0x508eea42` and E130 `0x50c254cf`: 1 (3
     selfie, 2 lifted, else 1); E142 `0x50cad5e3` and E133 `0x50c511a1`, which have no lift switch: 1; the turning
     bodies: 2. The Shooting module's word reads 0 on all 16 (E143 `0x50abe5ce`; E140 `0x507520cd`, E142 `0x507524f0`,
     E130 `0x506f4342`, E133 `0x506e42a9`, E120 `0x5065af7c`).
   - *MODE_LV_STATE.* The id getOutputDisplay asks for before LEGACY_SCP (rule lvStateSetting, D) is 452 on the E143
     and E144 families, 453 on E118, E120, E122 and E125, and none on E130, E133, E140 and E142, where H-LVSTATE is not
     used. The setting write H-LVSTATE uses was misplaced by the port map on E144 (`0x502aedfe` for `0x502aee19`), E139
     (`0x502a9673` for `0x502a968e`) and E134 (`0x502c440d` for `0x502c4428`): it is the wrapper right after the getter,
     getter + 9, on all 19 (D).
   - *S-OUTDISP.* It passes through on every body at a position that takes the EVF, with the eye at the finder. At MENU
     the application of E118, E120, E122, E125, E130, E134, E137, E139, E140 and E144 fixes its output to the TFT (E144
     `0x50d06896` writes 2 to `0x621b93c4`, D), and getOutputDisplay returns that word before it looks at the eye sensor
     (rule fixedOutput, D on 19). S-OUTDISP kept the EVF over it until 2026-12-26; it now leaves a fixed output to the
     firmware, so MENU on the EVF takes the display to the TFT and the menu's close brings the EVF back (X, all ten
     bodies; `docs/hle-gaps/4.9.md` 4.9.13). E143, E146, E147 and E148 fix nothing at MENU.
   - *The rotate storm, first cause.* S-TAKEOVER writes module 9's state 2, the boot take-over's, and nothing ended it.
     At 2 ChangeOutline (E143 `0x50abcf49`) returns at once for the output it has (`0x50abcff2..0x50abd032`) and skips
     the Shooting module's read of the switches (`0x50abe5ce`, called at `0x50abd10a`). The application compares the
     switches with that module's word (`0x5105105c`) in its output check (`0x5104f262`) and sends 131 until they agree.
     Under control camapp 3 the firmware writes state 0 itself 3.4 s into the start (`0x50ca4ada`). S-TAKEOVEREND does
     so before the first input of a monitor switch; mutant no-takeoverend.
   - *The second cause.* Turned to the body the output is device 0 (DISPLAY_OFF; `0x51050046`), asked for by the request
     588, on E118, E120, E122, E125, E129, E130, E132, E133 and E134 12963 (rule outputDeviceRequest: E143
     `0x50abf14d`, E122 `0x5069d053`, D). S-TRAACK answered it and S-PROP stayed 1. The property now follows the device
     asked for, 0 (no output, a black display) and 16, the EVF (property 8), too; mutants no-outputoff and
     output-unfollowed.
   - *What the input does.* `switch:rotate`, `switch:monitor` and both together run in the shooting screen, the menu and
     playback on E118, E122, E125, E134, E137, E139, E140, E144, E148 and on E143 under control camapp 1; on E133 and
     E142 rotate alone. With no output the application leaves the menu and playback for the shooting screen, as under
     control camapp 3 on E143.
   - *The monitor turned to the body.* The display follows the application's own output (`src/lab/play.mjs`
     follow_output). There MENU and PLAY show their screen on the EVF, which S-TRAACK opens within the request under
     control camapp 1 and the firmware itself under camapp 3, and go back to no output; the eye away from the finder
     leaves no output, a black display. On E134 and E139 PLAY first wakes the finder and a second PLAY opens playback
     (X). On E148 the menu's EVF Adjust shows on the EVF, and OK returns to the TFT.
   - *The strobe.* The build's switch table names `0x1215`'s state 0 EV_FLASH_POPUP and state 1 EV_FLASH_POPDOWN on
     every image (D; finding 172 had it as I). It is in the tables of E140, E130 and E120 (polarity 0) and E142 and E133
     (polarity 1). The control `strobe` is wired there: 1 raises it, 0 closes it, on each. IDLE_SWITCH_STATES closes it
     at the start; a power-on after the lever's off keeps it. Raised, the shooting screen's strobe icon goes white
     (E140), on E120 the Flash Mode cell of OK's panel lights; closed, both go back. A turn of the mode dial asks the
     charge task for 256 closed and 257 raised. E120's main dial shifts the program after a turn of the mode dial with
     it closed and not with it raised.
   - *A picture with it raised.* S1 and S2 record one on the five bodies. Its Exif Flash (`0x9209`) reads 0, as with the
     strobe closed.
   - *What was run.* `test/test_monitorbodies.mjs` (units and in play on the 13 bodies), `test/test_monitorrotate.mjs`
     (12 bodies in play), `test/test_modedial.mjs` (switch on five; sweep and control on E140, E130 and E120),
     `test/test_dials.mjs` on the five, `test/test_keyidle.mjs` (19 bodies), `test/test_eyeswitch.mjs` on eight,
     `test/test_joystick.mjs` on E134 and E139.
   **Golden.** No recorded session moves: golden's sessions are E143's.
   **Open.** (1) That a camera held normally reports these states, and that a camera at rest reports the strobe closed,
   is I: no capture of the pins. (2) (S-OUTDISP at MENU on the ten bodies: it no longer answers there, hle-gaps/4.9.md
   4.9.13.) (3) Exif Flash with the strobe raised: its source in the record's header is not read. The latch that lifts
   the strobe, its lamp and the charge's converter are not modelled.

181. **The highlight warning and the EVF's OSD level on VSC kinds 2 and 3: A-HILIGHT-3 and A-EVFLEVEL-2** (2026-12-24,
   `src/dev/vsccompose2.mjs`; D unless tagged, E144's addresses where no body is named). Open were hle-gaps 4.2.10's
   last sentence (the E144 family's compositor has the highlight unit and neither draws nor reports it) and finding 98
   (any OSD level but 0 is drawn as full).

   **The unit on kind 2.** The firmware's own register names place it. HILIGHT1 (`+0x250`) holds the highlight's mode
   [9:8] and the shadow's [5:4] (DISPLAY cmd 8, `0x50187504`, store `0x5018752d`: 0 off, 1 steady, 2 blinking) and the
   layer in bit 0 (`0x5018746c`); HILIGHT2 (`+0x254`) the low-pass filter [23:16] and the two levels [15:8] and [7:0]
   (`0x5018748e`), as they are where E143's are the low byte of four times the level; HILIGHT3 and HILIGHT4 (`+0x258`,
   `+0x25c`) the colours, Cr, Cb, Y (`0x501874aa`, `0x501874c6`). The window is AREA28-30 (`+0x320..+0x328`,
   `0x50187408..0x5018744b`) in the video area's form, the blink's half period in frames BC3 [7:0] (`+0x350`,
   `0x50187350`). The application's two starts are E143's, instruction for instruction (`0x5084419d` playback,
   `0x50952eb3` live view), with the same limits, 192 to 255 and 0 to 63 (`0x508442f9`, `0x50844373`). All 13 kind-2
   bodies load the registers from the same set-up; E129, E130, E132 and E133 lay it out a little differently (E132
   `0x5016031a..0x50160412`) with the same words.

   **On kind 3** (E118, E120, E122) the four HILIGHT words are at the same offsets in the same form (E122 set-up
   `0x50308b9d`, modes `0x50308c04`; E118 `0x502e0f65`, E120 `0x502d6083`). The set-up takes no window and no period,
   and no register for either was found: what the unit's window is, and how it times a blink, is ?.

   **X, in sessions before the change.** The live view's warning writes 0x110, INFO's detail view in playback 0x220,
   with the colours `0xd33289` and `0x6bff1d` (E148's playback shadow `0x6ee54a`), the video area as the window and BC3
   `0x1f`, and the end sets the modes to 0 alone. The frames composed without the marks and no stand-in said so.

   **A-HILIGHT-3** (opt-in, A-HILIGHT-2's bit 7; the camera application sets it on kinds 2 and 3) reads the unit as
   A-HILIGHT-2 reads E143's: IMG1's scaled pixels at or above the highlight's level show HILIGHT3, those at or below the
   shadow's HILIGHT4, under the planes above, a blinking mode for BC3 frames of the channel's count and not for the
   next. Its I points are A-HILIGHT-2's. On kind 3 the window is taken as the video area (I) and a blinking mode is held
   in its shown half, so that every frame drawn is one the camera shows (I), but the lab's does not blink. A composite
   with a mode on and no opt-in, or with a register outside its writers' form, is refused (FEATURE_UNOBSERVED). With the
   modes 0 nothing is looked at, so the off state needs no A-HILIGHT-1 here. The player publishes the blink's turns
   (`hilightBlink`). Setting MODE_RECINFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW, which puts the warning in the live view, is
   806 on E143 and E139, 807 on E144, E148 and E134, 810 on E130 and E133, 817 on E129 (by the bodies' name tables), 811
   on E140 and E142 and 815 on E122 (X, by the register; those three have no table that names it).

   **The OSD level.** OSD7..OSD9 hold `2 floor(p 128 / 100)` on kind 2 too. E144's writer `0x501892e3` has six callers:
   three in `0x501733fe`, always for the EVF, and three in `0x50186221`, which sets 100 % or puts the EVF's kept
   percentage back. E122 has a second writer finding 98 did not list, `0x50309f62` (store `0x50309f8f`), called three
   times in `0x5030635d` with 128 or the EVF's kept level. The percentage comes from the EVF's brightness table: E144's
   `0x601fac14` gives 88, 83, 80, 74, 70 % beside rising panel values 120, 170, 200, 260, 300, the trade E143's table
   makes (`docs/om1-vsc-spec.md` section 7, A-EVFLEVEL-1). X: on the EVF 0xcc and 0xb2 on E122, E120 and E130, 0xb2 on
   E125, E134 and E139, 0xcc on E144, E148, E137 and E140; 0x100 at every step of every TFT session. PLAY on E122 does
   not only write 0x100, as finding 98 has it: 0xb2 and 0x100 follow each other there. E139's open writes 0x146, 128 %:
   its brightness routine passes a stack byte (`0x50174b6f`) that the branch `0x50174b30`, taken where the temperature
   is off its table, does not write (D); that the lab's session takes that branch is I.

   **A-EVFLEVEL-2** (opt-in, A-EVFLEVEL-1's bit 5) draws a plane at a level below `0x100` with its palette colours
   scaled toward black by level / 256, each pixel blended by its own tra: the level as the OSD's own brightness, not
   its opacity (I). A level above `0x100` stays drawn as full (I). Every plane at another level than full has its bit in
   the header's ASSUMED word and a note, with the opt-in or without; without it (a session with no camera application)
   it is drawn as full, as before. A word outside `0x1fe` is refused (PLANC_UNOBSERVED). E118 names no level word and is
   unchanged.

   **Run.** `test/test_hilight2.mjs`: 63 unit checks on E144's and E122's boards; the session on E144, E148, E139, E140,
   E142, E122, E134 and E130 (TFT) and on E144's and E122's EVF, 9/9 each: the live view of a clipped chart marked pixel
   by pixel as by hand, plain after the next INFO, the detail view in both halves of the blink, two frames published by
   an idle player, both views refused without the opt-in. `test/test_evflevel2.mjs`: 32 unit checks; with the mutant
   `menu-keeps-evf`, since the application of both shows the menu on the monitor (`hle-gaps/4.9.md` 4.9.13), E122's EVF
   menu at 0xb2, its covered pixels those of the same planes at 0x100 times 0.695, E144's at 0xcc; without it MENU from
   the EVF on the monitor at 0x100, and the EVF at the level it opened with after it; A-EVFLEVEL-2 in both sessions'
   stand-ins, both TFTs the same with and without the opt-in. `modelcheck --no-port` passes on the 16 bodies of kinds 2
   and 3, on the TFT and, on the 11 that have one, the EVF, INFO's detail view among its steps.

   **Golden.** No recorded session moves: its scenarios are E143's.

   **Open.** A photo or film of a panel settles the I points of both. Kind 3's window and blink period (?). What the lab
   itself puts on the plane is marked like a picture: a picture taken without the live view is black there, so INFO's
   detail view turns all of it to the shadow's colour. The warning on HDMI (channel 1, where the opt-in is set too) was
   not tried. E139's 0x146.

182. **The dials through the encoder block on ten bodies of the E144 family** (2026-12-24, `src/fw/facts.mjs`
   encoderInit, `src/lab/encoder.mjs`). Open was `docs/hle-gaps/4.7.md` 4.7.41's path on the other bodies: only E143,
   E146 and E147 turned a dial through the encoder block and its interrupt, and everywhere else the lab task called the
   counter writer (H-DIALSTEP).

   **The same driver on another block (D, X).** The encoder driver's init clears its in-use byte and four callback
   words and attaches one IRQ at level 5. A scan of the 19 images for its bytes finds it once on every body but E134,
   and never there (X). On E143, E146 and E147 the block is `0x9ba80000` with IRQ 318; on E144, E148, E137, E142, E140,
   E145, E133, E130, E129 and E132 it is `0x9bd00000` with IRQ 165, the registers at the same offsets and the reader the
   same instructions (E144 `0x5010f64c`, D).

   **Two forms of the init.** Its one caller is the encoder init, which sets up one 16-byte slot for each dial. On
   E144, E148, E137, E142, E140 and E145 it is E143's (`0x5014b7fd`), with 5-byte calls where E143's driver is far. On
   E133, E130, E129 and E132 the init also stores the dial table's pointer: there it is the dial-table select, which the
   lab's start already ran as the dial init (`src/lab/menu.mjs` dial_init), against a stub page until now (D).

   | Body | Driver init | Encoder init | Slots | The init selects the table |
   | --- | --- | --- | --- | --- |
   | E144 | `0x501126ca` | `0x5010f10d` | 3 | no |
   | E148 | `0x50112f57` | `0x5010f849` | 2 | no |
   | E137 | `0x5010205c` | `0x500fea7f` | 3 | no |
   | E142 | `0x500f96b4` | `0x500f614b` | 2 | no |
   | E140 | `0x500f96e8` | `0x500f618b` | 2 | no |
   | E145 | `0x5010bcdd` | `0x50108627` | 1 | no |
   | E133 | `0x500f6fc1` | `0x500f3b11` | 1 | yes |
   | E130 | `0x500fdf17` | `0x500faa9e` | 2 | yes |
   | E129 | `0x500f894c` | `0x500f52bd` | 1 | yes |
   | E132 | `0x500f8908` | `0x500f5260` | 1 | yes |

   **Changed.** encoderInit finds the driver init by its form, then the init through its call, the position read (whose
   two counter addresses give the block's base) and the boot's step; it no longer starts from UI_IN's start stage, which
   the lab does not run on these bodies. It gives the fact `encoder` and the board's `encoder` {base, irq}. H-ENCINIT
   runs the init after UI_IN's ring init and before its task starts; on the four bodies whose start already ran it, it
   checks the result and does not call it again. H-DIALSTEP is off the ten bodies' stand-in lists, and stays as the
   control (the Player's `dial_writer`).

   **Refused by name (D).** These six kept H-DIALSTEP (E125, E118, E122 and E120 until finding 194); the session's
   `encoder_refused` gives the reason:
   - E134: no encoder driver in the image. Its dials come another way, by the sub-CPU (I).
   - E139: its init `0x5010f9a1` attaches row 0 alone and then sends the sub-CPU command `0x21`; the callback
     `0x5010fa75` takes one byte per dial from the 4-byte reply. The main and sub dials are the sub-CPU's.
   - E125, E118, E122, E120: 28-byte slots with a kind byte in each row, a configuration composed from a record of its
     own, a disable that writes words A-ENC-1 refuses, and the position set by a second init (E125 `0x500fee2d`). The
     block is `0x9bd00000` too, with IRQ 165 on E125 and 116 on the other three.

   **Run.** `emu/test/test_dialfam.mjs MODEL` (bin/test.mjs "the dials' encoder path on the other bodies"). On the ten
   bodies, each dial "+" and "-" on the shooting screen at P, in the menu and in playback: the handler and the reader
   run once a detent, the writer never, UI_IN posts the dial's code once and the GUI reads the count (X). The control,
   the same inputs with `dial_writer`, runs the writer once and neither of the others, and gives the same codes, GUI
   indexes, GUI state and frame at every step, and on the shooting screen the same settings 2 and 86 (X). A turn
   of a channel the init did not enable is refused. On the six others: the reason, and the writer once a
   detent. `test_facts.mjs` ENCODER_FOUND: all 19 bodies, and on E143 and E133 an init with a byte changed, a step
   without its `ret` and a second driver init, each refused.

   **Golden.** Not run. golden.json has E143's sessions only, whose init and its place in the start are as before, so no
   change is expected (I). The E143 play workload gives its pinned digest (X).

   **Open.**
   - E125, E118, E122 and E120: the 28-byte form, with the second init and the disable's words in the model. (Closed,
     finding 194.)
   - The third row of E144 and E137, grip 1's sub dial (`0x02032103`): set up and enabled in the block, no detent run.
   - E139 and E134: the sub-CPU's side of the dials.
   - A-ENC-1's own questions (4.7.41 Open 1) hold for this block too. What the clock gate 3 the driver opens here
     (E143: 4) does is not modelled.
   - E144's index view: the main dial's "-" in playback leaves the GUI in ID_ST_INDEX_PREPARE (`0x0801`) for the 9 s
     watched (X). The writer's path enters the same state (X). (Closed, `docs/hle-gaps/4.8.md` 4.8.47.)

183. **E134 saves its settings at the power lever's off: its field sensors' logger answers** (2026-12-24,
   `src/fw/facts.mjs` moreModuleQueues and loggerFlag, `src/lab/menu.mjs`, `src/lab/camapp.mjs` S-MODACK,
   `src/lab/play.mjs` H-LOGGERINIT; `test/test_nvram.mjs body`, `test/test_facts.mjs`). Finding 173 left E134 without a
   save at the lever's off: a setting changed with a dial was gone after the off and on.
   - *What it was not.* TRA 12974 (`0x50843b6d`), the last transaction before the stop, needs no event to follow it:
     with the two waits below answered it is sent as before and the power-off goes on (X).
   - *The first wait.* The power-off's OlyHfwOpeLogOperation (`0x508d3f48`) calls API `0x190032` (`0x502e8ed3`), which
     posts command 5, logger_main_prepare_pwoff, to API target 43 and waits for the answer without a timeout
     (`0x508d3f5d` to `0x508cf87b`; D, and X: task 165 blocked on event flag `0x135` with the return `0x508d3f62` on
     its stack). Target 43 is API_DUMMY on E143. On E134 it is queue `0xd5`, LOGGER_MAIN, the log of the field sensors
     (GPS, temperature, pressure). Its task answers a command below 29 with {status, token, word 3} (`0x514eefc8`,
     `0x514efef5`, D), the layout S-MODACK gives. The lab does not run the task, and S-MODACK did not know the queue.
   - *The second wait.* With that answered, startShutDown (`0x50854d15`) calls API `0x19002a` (`0x502e87ce`; the
     module's `0x514edc83`, the synchronous command 21, logger_main_power_off). The module's interface first tests its
     started flag, the byte `0xa293e3ec`, and gives 1, "yet init", where it is 0. startShutDown takes the result as an
     event's number and waits for it without a timeout (`0x508551bb`, the return `0x508551c2`, X), right before the
     settings' flash save `0x508551d8`. The boot sets the flag: `0x50182109` calls `0x514ed70f`, which starts the task
     (`0x514ed749`) and stores 1 (`0x514ed75f`, D). The lab did neither.
   - *The queues, by rule.* moreModuleQueues reads, at the two targets where some bodies have a queue and E143 has
     API_DUMMY, the body's own table: CATEGORY_MAIN (38) on E132 (`0xe6`) and E145 (`0xe3`), LOGGER_MAIN (43) on E129
     and E132 (`0xdf`), E145 (`0xdd`) and E134 (`0xd5`), none on the 14 other bodies outside E143 (X, each name checked
     in the image's object-name table). S-MODACK answers them, posts and synchronous sends. This replaces E132's hand
     list `modack_queues`.
   - *The flag, by rule (H-LOGGERINIT).* loggerFlag takes the byte that every function naming `logger_if.c` tests, and
     requires one place that stores 1 there: E134 `0xa293e3ec`, E145 `0xa2226004`, E129 `0xa2b7b1f4`, E132
     `0xa2b7b770`, none on the 15 others (X). The play bring-up sets it to 1 on the four. Status 0 from S-MODACK stands
     for a camera whose log is off (I).
   - *Why the task does not run.* Started natively (its init called in a probe), LOGGER_MAIN (task 136, `0x514edf4c`)
     asks the sub-CPU for the log's state from its init `0x514eefd0`, through `0x514ea75a`: command `0xb1`, which
     S-SCPUDEV does not model (X).
   - *Now (X).* `wait:3000 s1 sub_dial:+1 setting:2 power:off restart wait:3000 s1 setting:2` with a new `--nvram` file
     gives -85 before and after the restart on E134. The save is the application's own, in the lever's step
     (`power_save {called 0x508551df, saved true}`), and the next session loads M, E and B from it.
   - *The lever's off while a movie is recorded: no save until 2026-12-26.* With a recording and without one CA_MAIN
     takes the lever's event `0x010000ba` and then `0x08000005` (the lookup `0x50cc84bf`). Without a recording the
     application calls shutDown (`0x5085b6ad`, from `0x50cfb28d`) 17 ms after the lever. During one it did not in 5 s:
     no transaction and no module request was sent, CA_MAIN waited at its message queue, and startShutDown was never
     entered (X). So this stop was before the logger's two waits, and E139 had it too (X: no startShutDown and no save
     there either). What was missing is the recording's end, which the shooting sequence makes at the lever and S-RELSEQ
     did not: hle-gaps/4.3.md 4.3.96, since which the save comes.
   - *Run.* `test_nvram.mjs body`: E134 16 of 16, E139, E144 and E148 14 of 14 each, E129, E132 and E145 13 of 13 each.
     E134's exception is gone from the test. On the four bodies that save as the menu closes, it now also changes a
     setting without the menu and finds it kept after the lever's off. Control: E134 with the mutant `no-loggerinit`
     saves nothing and keeps the older value. A 20-step session (S1, S2, the menu, PLAY, INFO, OK, the lever's off and
     on) gives the same screen states and frames before and after the change on E134, E145, E129 and E132 (X; E132
     stays at its date and time setting through it, so its shooting screen was not compared).

   **Golden.** Nothing re-recorded. E143's table has neither queue, so nothing changes there.

   **Open.** LOGGER_MAIN itself (the sub-CPU's command `0xb1` first). The logger's queries get no data back: a caller
   that reads more than the status sees its own buffer as it was; none was met in the sessions above.

184. **S-HEAP's blocks on the 16 ported bodies: the firmware heap's own sizes, from each pool's own memory**
   (2026-12-24, `src/fw/facts.mjs` heapBlocks and heapMemory, `src/lab/play.mjs` heapPools; D unless tagged). Open
   were finding 176's first item (S-HEAP packed blocks at 16 bytes on every body but E125, and hle-gaps/4.4.md 4.4.16's
   E143, E146 and E147) and the third form of malloc, on E134, E130 and E133.

   **The third form.** malloc names the pool by an id word, `mov 0x10001,d0`, 0x10002 or 0x10004 (E134 `0x500021ae`,
   E130 `0x500022d9`, E133 `0x50002353`; a high half of 2 names an uncached pool). Its callee takes the heap's lock and
   hands the word to the get (E134 `0x500023de` -> `0x50002463`, E130 `0x500024fb` -> `0x50002580`, E133 `0x50002575` ->
   `0x500025fa`). The get loads the size of the id's low half (128, 2048, 16384) and scales the block's index by that
   and 64: `add 64,Dn; udf00 Dm,Dn` (E134 `0x500025cf`, E130 `0x500026c9`, E133 `0x50002743`). So the blocks are 192,
   2112 and 16448 bytes, as on the other bodies but E143, E146 and E147. heapBlocks answers on the 19 images (X).

   **The pools' memory.** free finds a block's pool by its address, a pair of compares for each pool (E143 `0x5000300e`,
   E130 `0x50002318`; the upper one `bhi` on E118 and E120, `bcc` on the others). heapMemory reads the three ranges
   there; each is a whole number of its pool's blocks on the 19 (X). Pool 2's is `HEAP..HEAP_END`, the range S-HEAP
   always used (X):

   | Bodies | Pool 0 | Pool 1 | Pool 2 (S-HEAP's) |
   | --- | --- | --- | --- |
   | E143, E146, E147 | `0x62321000`, 3973 x 256 | `0x6273a900`, 526 x 2176 | `0x62424700`, 153 x 16512 |
   | E144, E148 | `0x619e2fc0`, 3653 x 192 | `0x61d29200`, 494 x 2112 | `0x61a96900`, 121 x 16448 |
   | E139 | `0x61a22fc0`, 3653 | `0x61d69200`, 494 | `0x61ad6900`, 121 |
   | E142, E140 | `0x61b21fc0`, 3680 | `0x61e85800`, 512 | `0x61bd6d40`, 128 |
   | E134 | `0x61c22fc0`, 3712 | `0x61f88000`, 544 | `0x61cd9540`, 128 |
   | E137 | `0x61a02fc0`, 3712 | `0x61d68000`, 544 | `0x61ab9540`, 128 |
   | E125 | `0x61b02fc0`, 3712 | `0x61e68000`, 544 | `0x61bb9540`, 128 |
   | E145 | `0x615a2fc0`, 3712 | `0x61908000`, 544 | `0x61659540`, 128 |
   | E130, E133, E129, E132 | `0x61f01fc0`, 3712 | `0x62267000`, 544 | `0x61fb8540`, 128 |
   | E118, E120 | `0x61153fc0`, 3712 | `0x614b9000`, 544 | `0x6120a540`, 128 |
   | E122 | `0x61173fc0`, 3712 | `0x614d9000`, 544 | `0x6122a540`, 128 |

   The counts are the whole pools'. The firmware shares them among its cores: core 0 has 3013, 430 and 57 blocks on E143
   (`0x500031f3`, `0x50003205`, `0x50003217`), 3072, 480 and 64 on E125 (`0x50002495`, `0x50002629`, `0x5000257a`).
   heapMemory reads core 0's share too: E143's numbers on E146, E147, E144, E148 and E139, 3040, 448 and 64 on E142 and
   E140, E125's on the others (X). S-HEAP keeps to it and stops by name at its end; past it lie the blocks of CPUs 1 to
   3, whose malloc runs natively.

   **The pools' own get and release.** Code that wants a block of one pool calls that pool's pair and not malloc and
   free (E143 pool 2 `0x5000314c` / `0x50003156`, E125 `0x5000239e` / `0x500023ac`, E130 `0x50002499` / `0x500024a7`).
   Pool 2's get has 9 to 17 callers on each body (X, a byte scan). S-HEAP answered it on E143, E146 and E147 alone, by
   addresses in the model entries (`heap_pool`). On the 16 it ran natively and handed out blocks of S-HEAP's memory that
   S-HEAP did not know of: on E130 `0x62060fc0` (X; its search starts after the last block found, `0x500028c6`). No
   session of this finding called one of the gets (X), so no stop is known from it. heapMemory reads the six
   functions on the 19 bodies, and `heap_pool` is gone; the rule gives the same addresses on the three.

   **The change.** `OM_HEAP_BLOCKS` has a third value, `own`: a block of the pool's size from the pool's own memory,
   with the three pairs answered too. A request over 16384 bytes, which the firmware refuses, goes to the firmware's
   malloc; none was made (X). `own` is the default on all 19 bodies. `pool` (every block from pool 2's memory) and `16`
   (the lab's old packing) are for a control. With `pool` the blocks of the other cores and S-HEAP's met: in a session
   of E143 with subject detection CPU 2 got a block that lay on seven live ones of S-HEAP's (X). With `own` theirs lie
   past CPU 0's share (X, `test_scpok.mjs` heapShareSession, control `pool`). S-TAKEMDET's YC buffer of 614,400 bytes,
   which nothing reads, is not on the heap. Three rounds of subject detection, shots, playback, menu and display
   switches use 26.4 of the 57 blocks of pool 2 on E143 and E147 (X). S-RELSEQ's search for the shooting reactive
   (`src/lab/camapp.mjs` find_reactive) reads the other pools' blocks as well: on E125 the object is not in pool 2 (X).

   **What S-HEAP uses (X).** One session per body: the start, S1, S2, Card Formatting from the menu, two pictures,
   playback with INFO, the menu, the live control or panel. Bytes ever handed out of pools 0 / 1 / 2, and the most
   blocks live at once:

   | Body | 1 s after the start | At the end | Peak blocks |
   | --- | --- | --- | --- |
   | E144 | 71,808 / 124,608 / 245,136 | 86,400 / 149,952 / 327,376 | 450 / 71 / 18 |
   | E148 | 71,424 / 120,384 / 261,600 | 95,616 / 152,064 / 327,392 | 498 / 72 / 18 |
   | E139 | 70,848 / 116,160 / 249,712 | 85,440 / 141,504 / 331,952 | 445 / 67 / 17 |
   | E134 | 82,176 / 162,624 / 320,448 | 98,112 / 194,304 / 402,688 | 511 / 92 / 21 |
   | E137 | 75,264 / 166,848 / 233,152 | 90,048 / 198,528 / 315,392 | 469 / 94 / 16 |
   | E142 | 68,160 / 128,832 / 162,128 | 81,408 / 156,288 / 244,368 | 424 / 74 / 12 |
   | E140 | 67,968 / 128,832 / 162,112 | 82,176 / 162,624 / 244,352 | 428 / 77 / 12 |
   | E125 | 81,408 / 162,624 / 256,000 | 95,424 / 194,304 / 338,240 | 497 / 92 / 17 |
   | E145 | 89,856 / 171,072 / 234,592 | 105,024 / 247,104 / 300,384 | 547 / 117 / 16 |
   | E130 | 72,768 / 154,176 / 234,480 | 88,128 / 192,192 / 316,720 | 459 / 91 / 16 |
   | E133 | 72,768 / 154,176 / 234,480 | 88,512 / 194,304 / 316,720 | 461 / 92 / 16 |
   | E129 | 88,896 / 162,624 / 250,960 | 105,600 / 194,304 / 316,752 | 550 / 92 / 16 |
   | E132 | 91,200 / 168,960 / 250,960 | 108,096 / 244,992 / 316,752 | 563 / 116 / 16 |
   | E118 | 71,616 / 154,176 / 232,832 | 84,864 / 185,856 / 315,072 | 442 / 88 / 17 |
   | E120 | 71,424 / 154,176 / 232,736 | 84,480 / 185,856 / 314,976 | 440 / 88 / 17 |
   | E122 | 70,848 / 145,728 / 234,016 | 86,400 / 177,408 / 316,256 | 450 / 84 / 16 |
   | E143 | 327,424 / 237,184 / 386,816 | 357,888 / 267,648 / 436,352 | 1398 / 123 / 24 |
   | E146 | 330,752 / 235,008 / 403,424 | 361,216 / 267,648 / 452,960 | 1411 / 123 / 25 |
   | E147 | 331,776 / 239,360 / 386,832 | 362,240 / 272,000 / 436,368 | 1415 / 125 / 24 |

   Pool 2's figure has the bring-up's packed blocks in it (31 to 59 KB). With `pool` the last three use 1,061,888
   (E143), 1,081,824 (E146) and 1,070,608 (E147) bytes of pool 2 alone at the end of the same session.

   **The frames (X).** The same session with `16` on the 16 bodies: every step's GUI state and lab time is the same,
   and every frame but one, playback's INFO screen, on E140, E142, E130, E133 and E132. On E140 the difference is one
   icon, the metering mode's (711 pixels at 449,121..485,147), drawn with `own` and not with `16`; on the other four
   the pixels were not compared. The firmware reads heap memory there that nothing set: with `own` the icon is there
   when S-HEAP fills its blocks with 0 and gone when it fills them with 0xffffffff (`OM_HEAP_FILL`, X, E140). S2's
   file on the 16 leaves MeteringMode at the template's Unknown (finding 175's Open), which would leave the field unset
   (I; E140's parser stores the tag 0x9207 at `0x502d9c93`; the reader was not found). So neither frame is a camera's.
   A canary behind every request (0xa5 to the end of the block) showed one overrun on the 19 bodies in this session:
   E125's 8 bytes past 240 (finding 176).

   **Run (X).** `test/test_scpok.mjs`: units 133/133 (the rules on 19 images, with the id form cut four ways as
   controls); the new heapOwnSession on E130 7/7 (every block in its pool, no overlap, the pairs, the frames of `16`;
   controls: `pool`, and the get natively), a block of its own in `bin/test.mjs`; E125's panel 138/138 on `own`; E143's
   session part 8/8 (the AF target screen 5, heapShareSession 3). `test-pure.mjs`, `test_facts.mjs` 2461/2461,
   `test_standins.mjs`, `test_heapfill.mjs`: passed.

   **Golden.** `own` is E143's default, and golden.json is recorded with it. What it moves there was measured on nine
   scenarios traced with `bin/run.mjs` and reduced to golden's layers: against `pool`, the stops, harness and output
   layers of the seven Player and shooting scenarios (`shoot-tft`, `play-perf`, `playback`, `inputs`, `keys`,
   `switch-scp`, `scp-replay`); not their screen or devices layers, and nothing of `nav-a` and `nav-evf`, which have no
   S-HEAP. The first difference is a memset's address (stop 2815). Against the `golden.json` of before, `pool` itself
   (4.4.16) already moved the same three layers of the seven, and the devices layer of `scp-replay`: from item 14,582 of
   33,346 on, 5,281 interrupt rows differ, the first by 3 in its count (6773 -> 6770). With `16` `shoot-tft` and
   `scp-replay`, the two run, equalled it in all layers.

   **Open.**
   - S-HEAP reuses the block freed last. The firmware searches its bitmap, on E130 from the last block found on
     (`0x500028c6`), so the block a request gets is still not the camera's. Running malloc and free natively was not
     tried.
   - Why 4.4.16's block sizes shift `scp-replay`'s interrupts by a few counts was not read (?).
   - The code that reads the unset metering mode on E140, and whether it is the same field on the other four (I).

185. **The sequential drive's and the AE bracket's frames on the 16 bodies of control camapp 1** (2026-12-24,
   `src/lab/camapp.mjs` S-RELSEQ and S-AEBKT, `src/lab/drive.mjs`; X unless tagged). Under camapp 1 a sequential drive
   and an AE bracket stopped the session by name (hle-gaps/4.3.md 4.3.83), and a white-balance, ISO or other bracket
   gave one ordinary picture without a word. S2 now takes a sequential drive's and an AE bracket's pictures, one file
   each with its own exposure. The other brackets stop by name (an HDR bracketing and, on E144 and E148, Focus BKT until
   finding 207; HDR1, HDR2 and the ART bracket until finding 219).
   - *E143's own order.* Measured with control camapp 3, whose sequence runs natively. S1: START_SHOOTING_PICTURE,
     START_FOCUS. S2: START_EXPOSE, once for the whole series. The first frame's end posts RECORD_DONE_FIRSTIMAGE and
     END_RECORD, each later one END_RECORD alone. S2 up: START_THROUGH_IMAGE_PROCESS 24 to 44 ms later and END_EXPOSE
     85 to 134 ms later. END_SHOOTING_PICTURE waits for S1 to go up. With S1 kept, a second S2 posts START_EXPOSE again
     and no START_SHOOTING_PICTURE. The rec view comes after END_SHOOTING_PICTURE, and at MODE_RECVIEW 0 nothing does.
   - *The rate.* TAKE waits 10000 / speed ms from frame to frame, less the time gone (E144 `0x502a52dd` to
     `0x502a52ed`, D). The speed is MODE_CONTINUE_TAKE_SPEED_LOW or _HIGH, or their electronic-shutter twins, chosen by
     the drive's MODE_CONTINUE_TAKE and silent members (E144 `0x502a5448`, E143 `0x503b96ff`, D). On E143 a speed of 100
     gives a frame each 100 ms and 20 one each 500 ms. In the lab's store the low speed reads 40 on E120, 48 on E130
     and E133, 50 on E118, E140 and E142, 60 on E137, E144 and E148, and 100 on E125, E134 and E139. The frame limiter
     has settings on E143, E146, E147 and E148 only; at 3, E143 takes three files with S2 held 1.5 s.
   - *The change, sequential drive.* `src/lab/drive.mjs` driveIds reads the drive's records with these members, the
     speeds and the limiter. It finds each setting id by its property in the image's own table (E143 `0x606217e4`, E144
     `0x60514fec`) and the member order in the group's row (E143 `0x605c3518`, E144 `0x6046c30c`). One place each on all
     19 images (D). S-RELSEQ then posts E143's order, with a frame each interval as long as S2, or the finger of a touch
     release (hle-gaps/4.3.md 4.3.84), is down or until the limiter's count. Any other MODE_CONTINUE_TAKE stops by name;
     Pro Capture did until finding 209, and High Res Shot on a tripod until finding 218.
   - *What it leaves out.* S-RELSEQ posts no END_RECORD and no RECORD_DONE_FIRSTIMAGE, as for a single picture. The
     delays of the native order are not made: START_EXPOSE's frame starts at S2, and the callbacks at S2 up come as soon
     as the frame under way ends. The time to write a file does not hold back the next frame, so the count for a long
     hold is the setting's rate, not a camera's buffer.
   - *Two applications need S1 up.* E145's and E132's answer a GUI event between END_EXPOSE and END_SHOOTING_PICTURE by
     posting it to itself again (finding 22, "The application's deferral"). With S1 kept after S2 that never ends in the
     lab ("more than 400000 stub calls"), so there END_EXPOSE waits for S1 as well (`DEFERS_TO_END`). The other 14 took
     S2 up with S1 still down without it.
   - *The bracket, E143's own.* The exposure plan reads a frame count, a step and the next frame's place, and gives each
     frame its Tv and Av (`0x5059801f`, the EV `0x50590e73`, D). The count and step are MODE_BRACKET_AE's own members
     there; the place is the property 25841. After each frame it is written 1, 2, 0. S2 held stops when it is back at 0,
     and three short presses take the three frames, one each.
   - *The bracket, the other bodies.* The 15 with MODE_AUTOBKT read its group: MODE_AUTOBKT the count, MODE_AUTOBKT_REV
     the step, MODE_AUTO_BRACKET the kind; the place is the property 33425 (E144's builders from `0x50440b33`, D).
     E144's next-frame function `0x504415d5` counts the place up modulo the count (D). The application of E144 and E118
     sets that group from the menu's switch and MODE_BRACKET_AE; E130's and E129's did not when the two were set by the
     firmware's setters. By the camera's own keys (the mode dial at AP, AE Bracketing, OK) E130's, E133's, E140's and
     E142's leave the bracket in MODE_AUTOBKT with the switch on and MODE_BRACKET_AE at 0, and with the dial off AP the
     switch and MODE_AUTOBKT at 0. The values of MODE_AUTOBKT below HDR's are the records of MODE_BRACKET_AE (D). E148
     has E143's form. The plan gives frame 0 its own exposure, then the under frames from the farthest, then the over
     ones: 0, -, + with three, 0, -2, -1, +1, +2 with five.
   - *The change, bracket (S-AEBKT).* At a release with the bracket on, the lab writes that group and the place with the
     firmware's setter `0x5004188b`, runs the plan, and after each picture counts the place up and plans again. In a
     sequential drive S2 held takes the frames left and stops; in a single drive each S2 takes one. MODE_BRACKET_AE's
     setter puts the drive at 11 on E148, as on E143, and leaves it on E144, E118 and E130. A bracket set but switched
     off in the menu takes ordinary pictures. With MODE_BRACKET_AE at 0 and the switch on, the bracket is the one in
     MODE_AUTOBKT, unless the lab wrote it there itself. An AE value left there with the switch off (the lab's own write
     of an earlier session, kept by S-NVRAM) is put back to 0 at S2.
   - *What stops by name.* MODE_BRACKET_WB, _WB_G, _ISO, _FL, _PICT_ONOFF, _HDR, _MF_ONOFF and focus stacking, each with
     its setting id and value, before any callback: on in their own setting, or with the menu's switch on and their row
     in the menu not 0 (I: what moves a row into the setting is not read). Since finding 207 MODE_BRACKET_HDR at a
     bracketing and, on E144 and E148, MODE_BRACKET_MF_ONOFF do not stop. MODE_AUTOBKT at HDR1's or HDR2's value and
     MODE_BRACKET_PICT_ONOFF stopped until finding 219. BULB stops in a sequential drive or a bracket. WB, WB_G and ISO
     do not stop where REC_IMAGE makes them (`storage.rec.image`, hle-gaps/4.3.md 4.3.70): on E144, E148, E139, E145,
     E129 and E132 (findings 177 and 186), and since finding 196 on the ten others too, so on all 16.
   - *Run.* `emu/test/test_seq_old.mjs`: units 25/25. The bracket by the dial and keys, 20/20 each on E130, E133, E140
     and E142: three files at 0, -1 and +1 EV. Sessions: 17/17 on E144, E130, E118, E145, E129, E132 and E139, 16/16 on
     E148; `bin/test.mjs` runs E144, E130, E118, E148 and E145. Each has a short press (one file), S2 held 1 s (as many
     consecutive files as the speed says, one exposure, the GUI back in SS_COMMON), S2 twice with S1 kept, the rec view,
     a bracket set but switched off, a bracket of 3 frames and 1 EV held and in three presses (0, -1 and +1 EV by each
     file's Exif and by the scene's capture), a single picture after it, PLAY, and the WB and ISO refusals where
     REC_IMAGE's task does not run. A shorter probe on E120, E125, E133, E134, E137, E139, E140 and E142 held S2 1 s and
     then a bracket: 5 to 11 files by the body's speed, then 3 files at three exposures. E122 passed an earlier form of
     the session (a bracket of 1/3 EV, no live view). So all 16 bodies ran. Controls: the mutant no-aebkt takes more
     than 3 files at one exposure, series-single one file.
   - **Golden.** Not run. Eight to ten more settings are read at each S2 under camapp 1 (about 2.7 us of lab time each),
     so a camapp-1 session with an S2 may shift by some tens of microseconds. No single picture's callbacks change.
   - **Open.** (1) The rate a camera reaches: the frame's own time, the buffer and the card. (2) E129: what moves the
     bracket menu's rows into MODE_AUTOBKT (on E130 the application does, at the dial's AP). (3) What puts the place
     back when a bracket is changed; the lab starts it at 0 (I). (4) High Res Shot (what it asks for: finding 209; a
     tripod's since finding 218) and the brackets that finding 219 leaves. (5) DEFERS_TO_END is a list of two bodies
     from their sessions, not a rule read from the state tables.

186. **REC_IMAGE's own task on E145, E129 and E132** (2026-12-24, `src/fw/facts.mjs` recImageQueue, fact `rec_image`;
   `src/lab/rec.mjs` image_queue; D unless tagged). Finding 177 left the three with S-RECIMAGE, and so with one picture
   for a bracketed shot: their REC_IMAGE task opens as E144's, but recImageQueue refused REC_FILE's loop, which inlines
   its start and finish.
   *The code.* REC_IMAGE is task 31 on the three, and has E144's steps in E144's order. E145's packet is the family's
   (300 bytes), E129's and E132's the version's before it (284 bytes, finding 131).

   | Part | E145 | E129 | E132 |
   |---|---|---|---|
   | REC_IMAGE's task, its queue's id | `0x503d0a8e`, `0x60041684` | `0x503a99c4`, `0x60421364` | `0x503ad5e8`, `0x60421414` |
   | rec_bracket_entry, _update | `0x503cbbf7`, `0x503cbd5e` | `0x503a649a`, `0x503a65fa` | `0x503a94ec`, `0x503a964c` |
   | rec_bracket_set_sv, _update_wb | `0x503cc54c`, `0x503cc294` | `0x503a6d82`, `0x503a6acc` | `0x503a9dd6`, `0x503a9b20` |
   | rec_make_image_finish | `0x503d0d90` | `0x503a9c0d` | `0x503ad89f` |
   | REC_FILE's reply, the call | `0x503cf4fb` | `0x503a9180` | `0x503acb59` |
   | TAKE's fills of the bracket fields | `0x50285909..0x502859a3` | `0x50274792..0x5027482c` | `0x502748c3..0x5027495d` |
   | TAKE's fill of the aspect | `0x50285bf9` | `0x50274a6c` | `0x50274bb3` |
   | the settings read | `0x5003ddd3` | `0x5003e656` | `0x5003e623` |
   | record: A-B on (B) | +25100 | +22372 | +30592 |

   The other fields lie from B as on E144 (finding 177's table: G-M on B + 2, the counts B + 4, B + 6 and B + 12, the
   steps B - 3, B - 2 and B + 14, the aspect B + 48), but the exposed Sv at B + 96 and the Sv at B + 98, E144's being
   B + 100 and B + 102. The settings are the same.
   *When REC_FILE answers.* E145 tests Free before the reply (`0x503cf4e6`), as E144 does. Before that it tests Free
   once more, with the packet's halfword +204 (`0x503cf4af..0x503cf4bc`), and makes two calls where both are set
   (`0x503cdd71`, a trace, and `0x500223db` with the code `0x040800f0`, a module's event: finding 198's takeFree; D).
   E129 and E132 answer where Free is set or Dst (+84) is 0 (`0x503a9165..0x503a9185`, `0x503acb3e..0x503acb5e`). The
   lab's Dst is 0, so REC_FILE answers every frame of a bracketed shot there: nine replies for nine frames, one on E145
   (X).
   *The least Sv.* rec_bracket_set_sv holds the second ISO frame's Sv at 1280 or more on E145 (`0x503cc58b`: ISO 100)
   and at 1109 or more on E129 (`0x503a6dc5`) and E132 (`0x503a9e19`), as on E144. An ISO 3F 0.3EV bracket from ISO 100
   gives 100, 100 and 125 on E145, and 100, 80 and 125 on E129 and E132 (X).
   *The rule.* recImageQueue also takes REC_FILE's inlined loop (the packet in a3 at sp + 8) and the reply that
   recFileInline reads, with its Dst. The bracket code differs in the order of the ISO step's `sub`, in where the
   exposed Sv is kept, in the register of the ISO count and in the aspect's store. Each is one more form, and the forms
   together must give one place. The fact stayed null, and S-RECIMAGE in place, on the 10 others: E142, E140, E130, E133
   and the E118 family, whose task opens in another way, and E134, E137 and E125, whose trace table was not found.
   Finding 196 reads all ten; the trace table was there, and the scan missed it.
   *The lab.* As on E144 (finding 177): H-RECIMAGE starts the task, S-RECREQ posts it the packet, S-JPEGENC stands in
   for rec_jpeg_make_image (at its inner points since finding 197). On E129 and E132 S-RECREQ takes a reply for each
   frame, and the picture's file is read from its registration, since rec_make_file keeps its context on its stack.
   *A fault of finding 177's route, fixed here.* The lab writes the packet's Command where REC_IMAGE runs natively.
   No rule reads that field on E144, E148 and E139, so the write went to address 0. It is now made only where the
   offset is read.
   *Result (X).* On the three a plain shot's file is byte for byte S-RECIMAGE's (64,702 bytes). An ISO bracket makes
   three files, WB A-B 3F 4Step three (WhiteBalanceBracket 0 0, -4 0, 4 0), and WB A-B with G-M nine. The camera's count
   follows, and PLAY, LEFT, LEFT shows the three.
   *Run.* `test_recimage_old.mjs` 16/16 on E145, E129 and E132 and 15/15 on E144, E148 and E139; `test_storage.mjs
   --session` 59/59 on E145 and E144, 60/60 on E129 and E132, 58/58 on E130 (still S-RECIMAGE), 71/71 on E143;
   `test_facts.mjs` 2464/2464; `test_standins.mjs` units; `test-pure.mjs`.
   **Golden.** Not run. No move is expected: golden.json is E143's, whose fact and route are as before (I).
   **Open**
   - (REC_IMAGE's task on the 10 other bodies, where a WB or ISO bracket stopped by name: closed by finding 196.)
   - (rec_jpeg_make_image as a whole on the family: closed by finding 197.)
   - What Dst the camera's own request for a still holds is not read. rec_bracket_update sets the aspect only with
     Dst 0, which suggests 0 (I).

187. **Magnify on the bodies whose shooting component does not run** (2026-12-24; D unless tagged, addresses E118's,
   E143's in brackets). After 4.2.12 E143, E146 and E147 showed magnify's area enlarged. The rule of 4.2.12 read ten
   more bodies on which no session had reached magnify, and E118, E120 and E122 mark the enlarged picture another way.
   On E118, E120, E122 and E144 the button did reach the GUI's magnify screen (panel 13, "10x", the arrows), over the
   whole scene (X).

   **Why nothing was enlarged.** The button, the main dial, the arrows and OK reach OlyHfwOpeShoot, which sends the
   shooting component a request (a TRA) for each: startZoomFrame, setThroughType, zoomThrough, scrollZoomThrough and
   endZoomFrame (ids 16433, 16457, 16435, 16436 and 16434 [966, 989, 968, 969, 967]). Under control camapp 1, the
   default on every body but E143, E146 and E147, the component does not run and S-TRAACK answers each request with 0
   (X). So the application's CtrLVZoomController was never made, and neither magnify's words nor its settings changed.
   Control camapp 3 did not start on E118 nor on E144 when this was read (X); it opens on E144 since finding 188 and on
   E118 since finding 216.

   **What the component does with them.** It calls one method of the controller for each: start `0x507e2985`
   [`0x50c64076`] dispFrame, type 1 the same, type 0 dispZoom(6) `0x507e2a52` [`0x50c64143`] (6: the rate last kept,
   setting 526), through n changeZoomRate `0x507e28e4` [`0x50c63fd5`] where the picture is enlarged and dispZoom(n)
   where it is not, through 0 and end dispNormal `0x507e29eb` [`0x50c640dc`], scroll `0x507e2c1f` [`0x50c64310`]. The
   controller comes from its getter `0x507e2acd` [`0x50c641be`]; createLiveViewParts() `0x507e294f` [`0x50c64040`] then
   joins it to the through image's capability. Without that call its methods work on a null capability and fault (X:
   E118 at the second press, E144 at the first). setMagnifyAfFrame `0x50792383` [`0x50bcecec`] does nothing while the
   capability's state word `0x615e1d70` [`0x60362b38`] is 0x02010202. On E143 under camapp 3 that word is 0x01010202 in
   the live view, 0x01010102 in magnify and 0x02010202 in playback (X); under camapp 1 it stays 0x02010202 (X, E118,
   E144).

   **The change.** S-LVMAGNIFY (`src/lab/lvmagnify.mjs`), a stand-in, answers the five requests with S-SCENE's live view
   on, and with it switched off as long as magnify's state is lent, so that OK still ends magnify: it runs that method
   natively in the requesting task, makes the controller at the first request, and lets the request be deleted as
   S-TRAACK does. While magnify is on the state word holds 0x01010202 and what the firmware makes of it; after
   dispNormal it is 0x02010202 again. Left out (I): the component's refusals (a movie's tele-converter, a capture in
   progress) and the events it answers with. `src/fw/facts.mjs` liveMagnify reads the ids, the functions with their CALL
   masks and the state word by form: one answer on each of the 19 bodies. No address was added to `src/lab`.

   **Where the area is.** Ten of the bodies without the component keep it as E143 does (4.2.12). E118, E120 and E122 do
   not tell the capture driver when the area moves or the rate changes: its words stay those of the first press (X,
   E118). They keep all three in settings, which liveZoom now gives as `settings`: the enlarged picture 979, 961 and
   1207 (E118 `0x508001c1`), the middle 336, x in the high half and y in the low (`0x507966c8`), the rate 156
   (`0x5079241f` and five more). `play.mjs` tele_read follows them as it does the converter's two. E139, E144 and E148
   do have the forms of 4.2.12: they lie in a container of the block and show in the expanded image.

   **The keys (X).** The button's setting, Magnify's value in it, and the key: E118, E120 571 = 2268 `shortcut`; E122
   571 = 2268 `exp`, its default; E125 571 = 2274 `ael`; E130, E133 47 = 2274 `custom_key`; E134, E137, E139, E144 570 =
   3352 `ael`; E140, E142 47 = 3474 `custom_key`; E148 1964 = 3352 `ael`. The first press draws the area's frame, the
   second enlarges.

   **Run (X).** `test/test_lvloupe.mjs --stand-in`, 21/21 on each of these 13 bodies since the converter's key is in it,
   on the chart, whose squares are 30.7 pixels wide on the 640 of the 4:3 view (`bin/test.mjs` runs E118, E120, E122,
   E139, E144 and E148):
   - 10x: edges 306.5 pixels apart; one click of the dial gives 14x (429.1), on E133 7x (214.5);
   - right moves the area by 3 / 200 of the frame's width, down by 6 / 200 of its height (E143: 4 and 8);
   - OK and PLAY give the whole picture back, and magnified again the area is where it was;
   - the control, the mutant `no-lvmagnify`: the screen says 10x and no edge moves. E143 under control camapp 1, with
   the stand-in, has at every step of the test the area its own component gives under camapp 3 (part 0.1 and 1/14, the
   same moves). By hand on E118 and E144: a shot from the magnified screen, the menu and a movie after it run through;
   E118's rec view shows the whole picture.

   **The Digital Tele-converter (X).** By the same key with value 34 (E148: 2136) it goes on and off on all 13, the live
   view at twice the size: one press on, the next off (`test_lvloupe.mjs --stand-in`, `docs/hle-gaps/4.9.md` 4.9.13).

   **Golden.** No scenario has a scene input, and the stand-in needs S-SCENE's live view, so none should move;
   `golden.mjs` was not run.

   **Open.**
   - Shots with the converter were not taken on these 13 bodies.
   - The TGs E129, E132 and E145: the rules read them; no key was tried.
   - On E118 a movie, and a word of the capability's object (+312), have the area's middle kept elsewhere (`0x5079666f`,
     `0x5079669d`): not read.
   - (y at an Image Aspect other than 4:3: the enlarged picture is cut from the whole 4:3 frame since
     `docs/hle-gaps/4.2.md` 4.2.22, so y counts in it.)

188. **Control camapp 3 opens on the E144 family's boards, and S1 passes its two gates** (2026-12-24,
   `src/dev/imgpro.mjs` LAYOUTS, board `imgpro.layout`; `src/fw/facts.mjs` lensLock and reactive, facts `lens_lock` and
   `reactives`; `src/lab/camapp.mjs`; D on E144 unless tagged). Until now `--camapp 3` stopped at H-IMGPROINIT there:
   the board had no imgpro unit. With one, two conditions of the shooting sequence's S1 guard stayed shut, so S1 never
   reached TAKE. camapp 1 stays these bodies' default, and it writes neither word below.
   *The imgpro unit.* The image library's unit 7 is E143's in another place and with other parameter words:

   | | E143, E146, E147 (layout 1) | the E144 family (layout 2) |
   |---|---|---|
   | base, IRQ | `0x9c600000`, 300 | `0x9cb00000`, 152 (the go `0x50355ce9`) |
   | addresses and pitches | shifted right by 4 | in bytes |
   | mode, count or area | +0x380, +0x384 | +0x368, +0x36c |
   | column, size, value, phase | +0x390, +0x394, +0x398, +0x39c (0) | +0x378, +0x37c, +0x380, +0x384 |
   | written by the start | +0x0fc | +0x0f8: 6628 for a fill (`0x50355c24`), 228 for a copy (`0x50355bd3`) |
   | its handler's second start | the chained tail | none (`0x5035f673`) |

   The linear fill and the rectangle fill are set up at `0x50350091`, the linear copy at `0x5034ff82`; the area is the
   pitch times the rows. The rectangle copy's set-up (`0x5034ffa7`) writes only the destination's column, so the model
   refused mode 1 by that reason (computed since finding 213). The unit has no init of its own: the library's init
   clears its words in line (`0x503554d6..0x503554e2`), so H-IMGPROINIT runs the attach `0x5035f908` and the clear
   `0x5035f201` only. The base, the 40 offsets and the go's IRQ are the same on the thirteen bodies, and the E118 family
   names no address at that base (X, `test_imgpro.mjs --images`). On the older bodies `0x9c600000` is another unit.
   *The reactives.* S-BOOTDONE searched the HLS heap for two objects, and the port has no place for that heap on the
   ported bodies but E144, E146 and E147. The code names them: each is a member of a singleton, at a fixed offset of a
   static container (E144 the still-shooting one `0x621b174c` + 508, its getter `0x50b19f27`) or of one a word points
   to (E130 `0x6239d87c`). The fact is read on all 19.
   *The gates.* The guard `0x50a0e41b` asks two things.
   - Whether the through image runs, `0x5094efa3`: the top byte of the word `0x61e452dc` must be 1. Its static value is
     `0x02010202`. The boot's take-over writes `0x01010202` through the setter `0x5094fd6d` (`0x5085fccb`), as E143's
     does (`0x50ae004f`). S-THRTAKEOVER now writes it here too, under camapp 3.
   - The lens state, `0x500ec822` through the slot +4564 (`0x50a2cd3e`): it must be 0, and it is 1 while the driver's
     lock halfword `0x62061366` is 0. The power-on path writes that halfword 1 (`0x5020aa14`). S-LENS now writes it
     under camapp 3, as it does on E143, E146 and E147 (hle-gaps/4.4.md 4.4.14).

   lensLock reads the halfword on the 16 bodies with a lens mount: E144 `0x62061366`, E148 `0x62063766`, E139
   `0x620a1366`; none on E129, E132 and E145, the three TGs. Its getter is the state's first call on the E118 family,
   E130 and E133 and the second on the others.
   *Result (X).* On E144, E148 and E139 alike, with no poke: the lens state answers 0; S1 takes the sequence's phase
   from 101 to 102 and calls the take API (E144 `0x502f96c1`, E148 `0x502fd8ac`, E139 `0x502f6864`) with `0x20`; S2
   calls it with `0x40`; a JPEG is on the card. The file was S-RELSEQ's until finding 192; since then S1 goes on to 103,
   S2 there asks for the picture by the native request, not with `0x40`, and the file is S-TAKEPIC's. With either gate
   left shut the phase stays 101, and the take API is not called.
   *What it cost.* Until finding 192 the sequence stayed in 102 after the shot (X), since nothing answered the
   take-ready (I: E143 stood there before S-TAKERDY, hle-gaps/4.1.md 4.1.12). On E144 MENU and PLAY worked before the
   first shot; after it a second shot still wrote its file, but PLAY did nothing, nor did MENU after one shot (X). On
   E144, E148, E139 and E134 the keys come back now, though PLAY showed No Picture until finding 213; since finding 198
   so do they on the others, and since finding 216 on the E118 family.
   *Siblings (X).* E142 and E130 behave alike: the lens state answers 0, the take API (`0x502d1a02`, `0x502f4f07`) is
   called with `0x20` and `0x40`, and the JPEG is on the card. Their phase query answered 1 before S1, and 3 from S1
   until after the shot (since finding 198: 1, 4 at S1, 10 with S2 held and 1 again).
   *Run.* `test_oldgates.mjs` 9/9 on each of E144, E148 and E139; `test_imgpro.mjs`, with `--images` on the 19 images;
   `test_lensstandin.mjs` 8/8 on E143; `session.mjs --camapp 3` with a full press on E144, E148, E139, E142, E130 and
   E143, each exit 0 with a JPEG on the card (E143 then opens the menu).
   **Golden.** Not run. No move is expected: golden.json is E143's, whose layout, gates and facts are as before (I).
   **Open**
   - Kinds 6 and 16 of the unit in this layout. No session here asked for them. (The rectangle copy: finding 213.)
   - The E118 family's image library unit (`0x9e000000`, I). (Camapp 3 opens there since finding 216, whose S-IMGLIB
     does the unit's fills.)
   - (E125, E129, E132, E133, E137, E140 and E145, which have the unit and the reactives (D): sessions under camapp 3
     run on them since finding 198.)

189. **The RAW codec on the 16 boards before the OM-1** (2026-12-24, `src/dev/cic.mjs` layout OLD, board `cic`; E142's
   addresses unless named; D and X as tagged). Finding 178 left the .ORF of these bodies open, and the boards said
   nothing of the codec. It is E143's unit (`docs/hle-gaps/4.8.md` 4.8.36) at another base, with fewer registers.

   | | E143, E146, E147 | the E144 family (13 bodies) | E118, E120, E122 |
   |---|---|---|---|
   | base | `0x9be80000` | `0x9b700000` | `0x9b700000` |
   | registers the driver names | 39 | 28, all among the 39 | the same 28 |
   | IRQ, level 5 | 280 | 145 | 96 |
   | source and destination, +0x084 and +0x08c | address >> 4 | the address | the address |
   | end, +0x000 | 2, then 3 | 14, then 15 | 14, then 15 |
   | go, +0x048 | 16, then 1 | 1 | 1 |

   The missing eleven are +0x00c, +0x010, +0x340..+0x348, +0x380..+0x388 and +0x3c0..+0x3c8. The offsets, the attach
   and its IRQ were read in each of the 16 images, E144's, E148's and E139's unpacked (D). The init `0x50b93384` (called
   at `0x50171ceb`, which the lab does not run) attaches the interrupt and writes no register. The start is
   `0x50b93526`, the end `0x50b93694`, the handler `0x50b936ac`; E118's are `0x50a92d6a`, `0x50a92efb`, `0x50a92f13`.
   The handler takes the bits as E143's does: bit 3 the status `0x8a10`, bit 2 the length +0x140 (status 0, or `0x8a10`
   above the caller's limit), 16 to 256 the errors.

   *The caller's block differs on the E118 family (D).* On the 13: source, destination, limit, width +12, height +14,
   depth +16, encoder or decoder +17, 14 parameters from +18, the status at +48. On the E118 family a pointer to a table
   of lengths is at +12, then width +16, height +18, the rows of a slice +20, depth +22, the parameters from +24, the
   status at +54. Its handler adds up a length a slice from +0x140 on (`0x50a92ff2..0x50a9301e`). A still is one slice
   (`0x50503df5`: 3472 of 3472 rows), so only +0x140 is read, and the words behind it stay unknown to the device.

   *A register of E143's read wrong before.* +0x088 is not columns and rows. It is the buffer's columns and the coded
   columns, in blocks of 20 at 12 bits: 5360 and 5220 (the 5208 asked for, rounded up to whole units; E143
   `0x510172c1..0x51017334`; the caller's block at `0x50550258..0x50550267`). The older drivers write the buffer's
   columns twice. The device's comment is corrected; no behaviour hung on it.

   *A switch before the codec.* On the E144 family the codec's start first asks the block at `0x99f00000` for unit 0
   (`0x50b93426` -> `0x50039e8c`): bit to +0x14, wait while +0x18 has it, mask to +0x0c, bit to +0x2c, wait until +0x20
   has it, with no limit (`0x50039eca..0x50039ee2`), bit back to +0x20, mask to +0x08. The wait's end gives it back
   (`0x50b934f8` -> `0x50039f20`). There are four units with a count of users each; that it is their power is I. X: the
   lab stopped there at `0x50039eca`, a denied write. The page is a device since finding 193 (`src/dev/pwrdom.mjs`,
   A-PWRDOM-1), which took the place of a page of the lab stub's (H-STUB) with a preset for +0x20. The code is the same
   byte for byte on the 13 but for the count's address (D); the E118 family does not name the block.

   **The change.** `src/dev/cic.mjs` has a layout per board: the known offsets, the values of +0x000 and the shift of
   the two addresses. The 16 boards have `cic`. S-CIC's behaviour is unchanged: the encoder codes nothing and ends each
   run at the output limit. The stream's format is not in the driver, so none is made (E143's unit codes since
   2026-12-25, `docs/hle-gaps/4.3.md` 4.3.91; this layout still does not). A value of +0x000 that no driver writes is
   now refused, on E143's layout too (E146 and E147 write E143's values there, D).

   **How far REC gets with it (X, E142).** TAKE's own allocation (api_rec `0x502c9279`) gives a shot with its record and
   Bayer buffer, and REC's own rec_raw_make_image (`0x503d0d62`) was called on it after a RAW + JPEG picture:

   | Step | |
   |---|---|
   | the codec's start `0x503d0e17` | runs: 5200 x 3904, 12 bits, the limit 32,481,280 bytes, from the shot's Bayer buffer |
   | the image library's encode `0x503d0e40..0x503d0ea1` | stopped at `0x50324460`, a write to `0x9f0000dc`, unless skipped as S-JPEGENC does (since finding 193 that word is taken; the encode is not modelled and was not run again) |
   | the copy of the shot's thumbnail, 49152 bytes, `0x503d0f0d` | runs on unit 7 of the image library, `0x9cb00000` (finding 188): the copy starts, and the test's call, which moves no lab clock, ends in the wait for its interrupt |
   | the codec's wait `0x503d0f66` | with the copy answered by the test: the interrupt through the kernel, the status `0x8a10` |
   | the uncompressed way `0x503d0fe9..0x503d0ffb` | the record's kind 2 (+4200) and length 32,481,280 (+664), and the frame's copy asked of unit 7, whole, to where the codec was to write |

   No session runs this path: the library's unit 7 is started under control camapp 3 alone (H-IMGPROINIT, finding 188),
   and the shot has no frame. So no .ORF is written, S-NOORF stays, and a RAW + JPEG picture in a session is as before:
   its .JPG and the sentence. There is no rec_raw_cic_error here: rec_raw_make_image does it itself and fills no border
   first.

   **Run.** `test_cic_old.mjs` units 8/8; form 4/4 and driver 8/8 on each of the 16 bodies, where the body's own start,
   handler and end run on the unit; its path on E142 7/7, where the test calls the codec's init (the lab's boot leaves
   it out), skips the library's encode and moves the lab clock to the run's end at the wait. Control: the status made 0
   gives kind 3 and no frame's copy. `test_raw.mjs` on E143, `test_raw_old.mjs` on E142, E118 and E129. No session was
   run on the other older bodies.
   **Golden.** Not run. No move is expected: E143's unit answers as before.
   **Open**
   - Unit 7 (`0x9cb00000`, IRQ 152) is on the E144 family's boards since finding 188, but control camapp 1, these
     bodies' default, does not start it. On the E118 family the copy is another unit's (`0x504869a8`, `0x9e000000`, not
     read).
   - The shot's frame. On E142 the Bayer buffer is at `0xb0000000` (X), past the end of the lab's 256 MiB of DRAM, so
     S-RAWFRAME has no memory to fill. E143 had the same until its DRAM's size was read from MM's bank 0 (4.3.17). By
     4.3.17's rule bank 0 is at `0xb0000000`, where the lab's DRAM ends, on E122, E125, E134, E137, E139, E140, E144,
     E145 and E148 too (D). On E118, E120, E129, E130, E132 and E133 it is lower (`0xa33e8c00` to `0xa43a3ec0`), inside
     their 512 MiB (D). No frame was filled on any of them.
   - Behind them: S-RAWFRAME's form on these bodies, the header maker `0x503d1087` (not run), REC_FILE's second file.
   - The runs of this layout: the coder is there (4.3.91) and is not joined to it. The time of a run (A-CIC-1), as on
     E143. What `0x99f00000` switches is I.

190. **Seven E143 addresses the map placed on the wrong function or word, now placed by rule** (2026-12-24,
   `src/fw/facts.mjs`, `test/test_ruleplaces.mjs`). An audit of `src/fw/ports.mjs` found 16 wrong rows on 13 bodies.
   Each address now has a rule that reads the body's own image and gives one answer on each of the 19 bodies (X:
   `test_ruleplaces.mjs`, against places read without the rules, by a byte scan and in the disassembly).

   - **E148, the kernel's mutex services** (`kernelMutex`). E143's loc_mtx `0x500112f2` was at `0x50011228`, in another
     function, and unl_mtx `0x500168fb` at `0x5001648e`, which is wai_flg (E143's `0x500169d6`). They are `0x50016ec3`
     and `0x500174af`, as on E144 (D). The rule: the opening's test of the service's own context byte, kcb +16 for the
     lock and +28 for the unlock. Only `scenarios/kernel.mjs` uses the two, on E143 by default.
   - **E148, the font attribute table's word** (`fontAttrs`). E143's `0x62b3e3bc` was at `0x62353f40`, the word before
     it. It is `0x62353f44`, where `0x50d3577e` stores its allocation of 24 bytes a font (D). `attr_gc()` read the wrong
     table, so the attr_gc field of E148's text records was wrong; no picture depends on it.
   - **E148, the menu's setting write** (`apiMethods`). E143's `0x50b4f28b` was at `0x508cf4b8`, the method of the class
     that sends id `0x10235`. The write sends `0x10202` and is `0x508cec33`. Before, a session's records held no write;
     now MENU, right, OK, down, OK, OK records them, with the hook obs-vt4 on the function that is called (X).
   - **E145, the GUI's paint question** (`apiMethods`). E143's `0x50b3dcca` was at `0x5071fd75` (id `0x1030c`). It sends
     `0x10301` and is `0x5071f836`. S-BGDRAW was listed as used and never answered; its hook now sits on the function
     the GUI calls (X). The frames of the clock screen, the shooting screen and the menu are those of before (X, the
     same hashes).
   - **E144, E139 and E134, the setting write** (`settingSet`). E143's `0x503c49b4` was 18 bytes before the getter, on
     the wrapper that steps a setting to its next value: on E144 `0x502aedfe(32, 60)` makes setting 32 180, then 300,
     and on E139 `0x502a9673(32, 60)` makes it 180 (X, the audit's sessions). The write is the wrapper after the
     getter's, on every body: `0x502aee19`, `0x502a968e`, `0x502c4428` (E134 D only).
   - **Eight bodies, UI_IN's code entry** (`uiInject`). E143's `0x5014c12e` was on the reader of the dials' value table
     before it on E125, E129, E130, E132, E133 and E122, and unplaced on E118 and E120. The entry is the first function
     after the mode dial's loop that makes a call: `0x500ff829`, `0x500f5b67`, `0x500fb340`, `0x500f5b23`, `0x500f43ad`,
     `0x50178019`, `0x50167640`, `0x5015e35b` (D). None of the eight compares a multi-selector code there, so
     H-JSINJECT's controls stay not wired.
   - **`bin/xto.mjs`** answered from the direct map alone, so it repeated errors that a rule or an override of the port
     corrects. For an address the lab names it now gives the table's place, with the map's in parentheses.

   **Golden.** Not run. No row of E143, E146 or E147 changes, so no move is expected.

   **Open:** E145 has no method that sends `0x10202`; its write is taken as the one that sends `0x10201`, by the slot of
   the class's table (place.mjs, D). No session has compared what it writes with E143's.

191. **Two readings of the VSC by the player: kind 2's EVF frame boundary, kind 3's plane bits as A15** (2026-12-24,
   `src/lab/display.mjs`, `src/lab/play.mjs`; found by an audit).
   - *The boundary.* Kind 2's channel 0 has a bank of timing registers per display, SYNC2 the TFT's and SYNC8 the
     EVF's, each at its own line time (`src/dev/vsc.mjs` lineNs). `VscDebug.channel()` published the SYNC2 bank's
     whichever bank ran, so with the EVF shown `PlaySession.next_boundary()` multiplied the EVF's lines by the TFT's
     line time: on E144 825 x 33,703 ns = 27.8 ms for a frame of 16.7 ms (E139's EVF: 819 lines, its own line time
     20,369 ns). Every frame of the default `boundary` composite was taken 11.1 ms past the boundary, at line 550 of 825
     (E139 536 of 819; X), and `--replay`'s publish limit compared the same late time (D). `channel()` now gives the
     running bank's line time. X, on the EVF of E144 and E139: the boundary is the VSC's own and the composite is taken
     at line 0; the still screen's picture is the one it was. E144's TFT is unchanged. By the code the same holds for
     the six other kind-2 bodies with an EVF (E125, E130, E134, E137, E140, E148; not run). Kinds 1 and 3 have one bank.
   - *A15.* Bit 0 of a composite's ASSUMED word is A15 on kind 1. On kind 3 the word has a bit per plane drawn at an
     assumed level (finding 48), bit 0 IMG1's, and the session read it as A15 on every kind: E118 with the live view on
     (word 57: IMG1 and the three OSD planes, X) counted each frame, showed "A15 assumed: CTRL3 0x41" on the page beside
     its own reason "latched CTRL3 is null", and listed A15 in `session.json`. `restsOnA15` (`display.mjs`) reads the
     bit on kind 1 alone, for both its readers. X, E118 with the live view on: the word is still 57, `a15_frames` 0, no
     line, no A15 in the document. A report only: no picture changes.
   - *Tests.* `test/test_shownframe.mjs`, firmware-free, a child per board (E144, E143, E118): each bank's published
     line time and next boundary against RUN_TO_FRAME, with the SYNC2 bank's line time as the control, and the ASSUMED
     words 57, 1, 56 and none (37 checks; without the first fix 4 of the then 25 fail on E144, without the second 4 of
     37 on E144 and E118).
   - *Golden.* Not run: E143's VSC has one bank a display and is kind 1, so nothing of its sessions changes (I).
   - *Open.* (1) The assumption E118 really makes, a plane at the full level where the code writes no level word, has a
     bit and a note per plane but no `A-*` name, so `session.json` and the stand-in list do not say it (AGENTS.md: name
     every assumption). It needs a name, its text and a counter. The bits also mark a level other than full
     (A-EVFLEVEL-2, finding 181). (2) What the chip does with the unwritten level word stays ? (finding 48).

192. **TAKE's request protocol on E144, E148, E139 and E134: under camapp 3 a shot ends in the sequence's standby**
   (2026-12-25, `src/fw/facts.mjs` takeRequests, takeShot, takeFree, takeProtocol, viewBank, servMain;
   `src/lab/camapp.mjs`, `rec.mjs`, `play.mjs`; D on E144 unless tagged). It answers the first Open of finding 188.
   Camapp 1 stays these bodies' default, and its sessions are as before (X, below).

   *The rules.* The protocol is E143's (hle-gaps/4.1.md 4.1.12 to 4.1.21): the event `0x04080032` answers the
   take-ready, `0x04080033` ends the picture, `0x04040024` and `0x04040025` are the AF's results, `0x040800f0` frees the
   shot. Three rules needed a second form.

   | rule | E143's form | the older form | E144 | E148 | E139 |
   |---|---|---|---|---|---|
   | takeRequests, TAKE_FUNC 29's sender | stores 63 beside its flag, an imm8 | stores 255, an imm16, so what follows is one byte on | `0x5028ecb5` | `0x5028e7fc` | `0x50289a65` |
   | takeShot, the record's lookup | `asl 5`, the record at +20 | `udfu01` by 20 bytes, the record at +12 | `0x5029b9cb` | `0x5029b573` | `0x50296571` |
   | takeFree, REC_IMAGE's publish | the request from d2 | the request from d3, the packet from d2 | `0x503f8ed0` | `0x503fd798` | `0x503f7a49`, E143's form |

   takeFree's copy of the parameter block (`0x503f1553`, E148 `0x503f5e24`, E139 `0x503ee9ae`) takes the packet's
   address from the stack, E139's the block's too. The block's offsets are E143's. takeComplete and afResult read these
   bodies as they were. The five are taken together or not at all (takeProtocol).

   Which bodies each rule reads (X, `test_takeold.mjs --forms`):

   | bodies | Requests | Shot | Complete | afResult | Free | halfAf |
   |---|---|---|---|---|---|---|
   | E143, E146, E147, E148 | yes | yes | yes | yes | yes | yes |
   | E144, E139, E134 | yes | yes | yes | yes | yes | no |
   | E137 | yes | yes | yes | yes | no | no |
   | E142, E140 | yes | yes | no | yes | no | no |
   | E125 | no | no | yes | yes | no | no |
   | E118, E120, E122, E129, E130, E132, E133, E145 | no | no | no | no | no | no |

   The table is this finding's. Since findings 198 and 200 every rule reads on every body but the E118 family, whose
   forms are read by rules of their own (finding 216).

   halfAf's test names two settings, the half press's AF for S-AF and for C-AF. The bodies before E148 ask by the AF
   lock mode instead; since finding 200 the rule reads both forms and the fact is given on every body. The native route
   does not need it: S-AFRESULT answers the sequence's own START_FOCUS.

   *What more than one shot needed.*
   - The AF module posts to SERV_MAIN's queue (256 long) at each shot. With nobody reading it the fifth S1 stopped the
     session (X), as on E143 (hle-gaps/4.3.md 4.3.31). H-SERVSTART now starts SERV_MAIN on these bodies too, under
     camapp 3 only: init and task E144 `0x50779b3f`, `0x50779b5d`; E148 `0x50775aeb`, `0x50775b09`; E139 `0x50740f8c`,
     `0x50740faa`; E134 `0x5074aa04`, `0x5074aa22`.
   - The rec view's image is drawn into MM's bank 0x0e, which was not on the lab's bus: two of `0x3f4800` bytes from
     `0xde450800` on E144 (built at `0x503ec045`) and E148, two of `0x1101c00` from `0xf88f3c00` on E139 and E134. The
     rec view's callback has id 294 in the four CBS name tables.
   - E148's shooting screen starts the VSC's histogram, whose unit the model of these boards lacks. DISPLAY's command 15
     then waits for its end (`0x5018288e`, the wait `0x501828c0`), and MENU and S2 stopped by name (X, without the
     protocol too). S-HISTWAIT lets the wait run to its timeout of 50 ms. The firmware overwrites the result
     (`0x501828c7`). S-HISTEND read the interrupt registers at E143's offsets on every body; it takes the board's now.
     (Since finding 213 these boards' model has the unit, and the run ends by S-HISTEND; S-HISTWAIT stays for the E118
     family.)

   *What stops by name.* S-TAKEPIC answers one request with one picture. A sequential drive, the custom self timer
   (drive 24), an AE bracket, an ART bracket, a multiple exposure and a BULB are refused at S2 under camapp 3 on the
   four (X on E144; the sequential drive and the custom self timer on all four). Before the refusal a sequential drive
   asked without end (X). A single picture and the self timers of 2 s (drive 4) and 12 s (drive 5) work: one file each,
   2.1 to 2.3 s and 12.1 to 12.3 s after S2 (X on the four). Since finding 199 the mechanical sequential drives, the AE
   bracket and BULB take their pictures, since finding 210 the custom self timer and the electronic drives, since
   finding 219 the ART bracket and a multiple exposure.

   *Result (X).* `--camapp 3`, six full presses in one session on each of E144, E148, E139 and E134: the phase goes 101,
   103 at S1, 109 with S2 held, 101 after the releases, with one more JPEG each time. S-RELSEQ, S-TRAACK and H-SHOTALLOC
   are not in use. MENU opens and closes afterwards. In S-AF, S1 brings the sequence's START_FOCUS and END_FOCUS, but
   not on E134 (its MODE_LOCK_SAF is 2 on a blank store, and its test asks for no AF there: finding 200). A shot with
   MODE_RECVIEW 30 has its image. PLAY opens and closes on the four, and the shot after it is taken, but it shows No
   Picture with files on the card (X; E144 after two shots: `SS_PLAY_SINGLE/ID_ST_NO_PICTURE`, its first frame refused,
   `composite NONE: IMG_EDGE_UNKNOWN`). The lab before these rules did the same; under camapp 1 PLAY shows the picture,
   and under camapp 3 since finding 213. E148's error log got the firmware's `0x37001303`, as its histogram never ended.
   Under camapp 1 the four bodies' camapp log and stand-ins over shots, MENU, PLAY and S1 in S-AF equal those of the lab
   without it (X). *Controls.* Without TAKE_MAIN's reply the sequence stays in 106. Without SERV_MAIN (`no-servstart`)
   the session stops at the full queue. Without S-HISTWAIT (`no-histwait`) E148 stops at MENU. Three changed images of
   E144 are refused.

   *Run.* `test_takeold.mjs` on the four, with the 2 s, the 12 s and the custom self timer and S-HISTWAIT on E148 alone,
   and `--forms`; `test_oldgates.mjs` 9/9 on E144, E148 and E139; `test_facts.mjs`. E142 and E130 under `--camapp 3`
   still ended two shots with S-RELSEQ (until finding 198).
   **Golden.** No session moves by it (X): golden.json is E143's, which none of the new facts reaches.
   **Open**
   - TAKE_MAIN itself on these bodies. (The sequential drives, the AE bracket and BULB: finding 199; an HDR bracketing:
     finding 207; the custom self timer and the electronic shutter's series: finding 210; the ART bracket, HDR1, HDR2
     and Multiple Exposure: finding 219.)
   - (Playback under camapp 3 on the four: closed by finding 213.)
   - (The histogram unit of the older VSC models: closed by finding 213, but for the E118 family's, S-HISTWAIT.)
   - (E137's, E142's, E140's and E125's remaining forms: closed by finding 198.)
   - (S-AF's S1 on E134: closed by finding 200.)

193. **The play module's facts on all 19 bodies, and the pipeline block of the boards before the OM-1** (2026-12-25,
   `src/fw/facts.mjs`, `src/dev/imgpipeold.mjs`, `src/dev/pwrdom.mjs`; E144's addresses unless named). The play module
   runs natively on E143, E146 and E147 alone. What was open for the others: whether its start and its view decode are
   the same code, and what the decode asks of the hardware.

   *The start (D).* USTART5's sequence is E143's on all 16 older bodies. The 13 of the E144 family start the six tasks.
   E118, E122 and E120 start four (`0x50176e8c`, `0x5018704d`, `0x5016c88b`): they have no PLAY_DECODE and no
   PLAY_LOADDRAW. `playTasks` takes these two sets and refuses any other.

   *The view decode (D).* The 13 have E143's request builder with the image library's older format numbers, 1794 for
   7170 and 770 for 3074, the same fields at the same offsets, and other registers for the work buffer. `playDecode`
   reads both. On the E118 family the port puts E143's issue `0x5048f331` at the library's synchronous resize (E118
   `0x50486e7a`, 19 callers), so the rule is not asked there.

   *The Huffman tables (X).* `playDht` finds the header maker's one whole DHT segment by its form, once in each of the
   19 images (E143 `0x60626338`, E144 `0x60519888`, E118 `0x60645b38`).

   *The block (D the code; X the words, from E144's own issue `0x5036209b` and wait `0x503623e8` called in a session
   with the block a recorder).*

   | | E143 | the E144 family |
   |---|---|---|
   | block, codec | `0x9c200000`, `0x99900000` | `0x9f000000`, `0x99900000` |
   | end of a view decode | IRQ 288 | IRQ 148 (the codec's own is 146) |
   | unit masks of a view decode | A `0x80301`, B `0x100001`, C `0x107` | A `0x3061`, B `0x101704` |
   | go | +0x0f4 = 5 | +0x058 = `0x6800` |
   | stream, destination, pitch | +0xae04, +0xb560, +0x8ac | +0x2a04, +0x9cf0, +0x30a4 (bytes) |
   | resizer's status, block's status | +0xb47c bit 0, +0x120 bit 20 | +0x9c24 bit 0, +0x070 bit 13 |
   | resizer's program | not checked | +0x10000 on, 3369, 3140 (E133) or 3138 (E130, E129, E132) words |

   For one request all 13 bodies' drivers write the same words. With the two shorter programs +0x28c is 10 for 11 and
   +0x2884 `0xa0000` for `0xb0000`; with the 3138 words +0x30d0 is `0x40` for `0x20`. For eight requests of other sizes
   E144's words with these masks differ only where the picture's size, the scale or an address goes in.

   *The switch of domains (D).* The library asks `0x99f00000` for domain 0 before the block and gives it back after
   (on `0x50038f77`, off `0x5003900b`), as the RAW codec's start does (finding 189). Four words are written with the
   domain off: +0x0dc and +0x0ec before, +0x108, +0x110, +0x0f0 and +0x0e0 after.

   **The change.**
   - S-IMGPIPEOLD: one program is computed, a whole 4:2:2 file decoded and scaled down. Every word of the units must
     have the driver's value, and the words of the size must agree with the stream and with one another. Every other
     word, mask, go or program length is a bus error with its reason. Assumed: the run's 1 ms (A-IMGPIPEOLD-1), the
     scaling as A-IMGPIPE-2 (A-IMGPIPEOLD-2), the work buffer left as it was (A-IMGPIPEOLD-3; since finding 213 the
     decoded picture is written there).
   - The switch is a device that takes the driver's words in the driver's order (A-PWRDOM-1: at once), in place of the
     stub page and its preset of finding 189.
   - The native play module stays on E143, E146 and E147: it needs the board's `imgpipe`. No session of an older body
     asks for this decode yet. (Until finding 213, which runs the module on the 13 under camapp 3.)

   **Run.** `test_imgpipeold.mjs`: units 43/43, the recorded decode of 1600 x 1200 to 640 x 480 with a made-up program,
   against a picture computed apart from the model, and 20 refused requests, one changed bit of each mask among them.
   Session 6/6 on each of the 13 bodies: the body's own issue, handler and wait decode two files, and a view of the
   picture's own size stops by name. In these sessions the test moves the lab clock to the run's end; on the ten bodies
   without camapp 3 it also calls the library's attach. `test_facts.mjs` has the tables of all 19 bodies.
   **Golden.** No session moves by it (X).
   **Open**
   - Seen from the driver and refused: a part of a file, the encode and REC's other jobs. (A reduction above about 3.25,
     an enlargement, the picture's own size, 4:2:0, a stream in parts and odd sizes: finding 213.)
   - The E118 family's decode (`0x50486ba3`) and resize (`0x50486e7a`) and their block at `0x9e000000`.
   - Unknown: whether the codec raises IRQ 146 at a whole file's end, what +0x9d2c and +0x9d30 set (I: the resizer's
     tile), and the second set of units at `0x9f800000`, which is not mapped.

194. **The dials through the encoder block on E118, E120, E122 and E125** (2026-12-25, `src/fw/facts.mjs`
   encoderInit28, `src/dev/encoder.mjs`, `src/lab/encoder.mjs`). Open was finding 182's form with 28-byte slots: the
   rule refused these four by name, and a detent was the lab task's call of the counter writer (H-DIALSTEP).

   **The same block (D, X).** `0x9bd00000`, as on the E144 family, with IRQ 165 on E125 and 116 on the three others, at
   level 5. The attach, the enable, the position read and the handler use the registers as E143's driver does.

   **An init in two parts (D).** The init calls the driver's init, then sets up one 28-byte slot for each row of the
   dial table: 1 in the position word +0x12 and, where the row's byte +5 is 0, the reader attached to the channel of
   the row's byte +4, the channel configured and enabled. The function after it configures each such channel again and
   stores its counter at +0x12. The boot calls the first after UI_IN's module init and the second after UI_IN's start
   stage (E122 `0x50176d7f`, `0x50176d8c`), where finding 182's bodies have one step. Without the second part the
   slots keep the 1 while the counters are 0.

   | Body | Driver init | Init | Positions | Disable | Rows | Row size | Table |
   | --- | --- | --- | --- | --- | --- | --- | --- |
   | E118 | `0x5016b9f7` | `0x5016558b` | `0x5016584a` | `0x5016bc1a` | 5 | 36 | fixed, `0x601b1e58` |
   | E120 | `0x50161f9d` | `0x5015d3a6` | `0x5015d518` | `0x501621c0` | 2 | 36 | fixed, `0x601a8810` |
   | E122 | `0x5017c1c5` | `0x50176f46` | `0x5017710b` | `0x5017c3e8` | 2 | 36 | pointer `0xa1c57f34` |
   | E125 | `0x5010326d` | `0x500fec8d` | `0x500fee2d` | `0x5010348a` | 4 | 8 | pointer `0xa2764308` |

   E118's fifth row, grip 1's sub dial (`0x02032103`), has 4 in its byte +5: it hangs on two port pins (`0x85`, `0x84`)
   and no channel.

   **The disable (D).** It clears the channel's pending and enable bits, writes 0 to its start word, reads both start
   words of the bank back and, when bit 0 of both is clear, writes 0 to the run word (E122 `0x5017c40e..0x5017c422`).
   The channel's own word is tested too: `mov (a0),d0` at
   `0x5017c410` reads +0x18, the bank's first.

   **What the configuration words are (D, the names I).** These drivers compose them from a record {fields, 10000, 300}
   (E125 `0x5010330e`, E122 `0x5017c265`): +0x14 is the first time and +0x20's low 10 bits the second, as ticks, on E125
   of 1/16384 s. So +0x14 is a period and +0x20 holds a filter's time (I). The init uses 1500 for the first until the
   second part. The other fields are ?.

   **Changed.** encoderInit reads this form by its call sequences, in the two spellings the compiler gave it, and checks
   that both loops end at one count. The fact `encoder` has positions, fixed_table, stride, position, row and kind
   besides, and the four boards get `encoder`. The lab's dial init runs the first part, as before, now on the device in
   the stub page's place; H-ENCINIT runs the second before UI_IN's task starts. The model takes 0 in the start and run
   words and reads the start words back. H-DIALSTEP stays on E139 and E134, for E118's grip 1 sub dial, and as the
   control (the Player's `dial_writer`).

   **Run (X).** `test_dialfam.mjs` on the four bodies: every main and sub detent on the shooting screen, in the menu and
   in playback runs the handler and the reader once and the writer never, and gives the writer's control's codes, GUI
   indexes, state, frame and, at P, settings 2 and 86. The driver's own disable stops every channel and both banks, and
   its enable starts them again. The control, a start without the second part (mutant `no-encpositions`), is refused.
   `test_dials.mjs` passes on the four. `test_encoder.mjs` runs the disable's sequence on the bare block;
   `test_facts.mjs` has the four bodies' answers and, on E122 and E118, four changed bytes that each refuse the rule.

   **Golden.** No session moves by it (X): golden.json's sessions are E143's, whose path is as before.

   **Open.**
   - E118's grip 1 sub dial through its two port pins and their interrupts.
   - (What is said here of the grips' dials is from sessions whose keys read as a grip attached. A session starts
     without one since 2026-12-28; it was not run again.) The grip 2 dials of E118 and E125 (rows 0 and 1): the reader
     counts a detent, but UI_IN posts nothing and the GUI does not read it (dial_unread), as with the writer. On E125
     the switch `0x2003` at 0 or 1 makes no difference, on E118 1 was tried (X). What turns their slots on is ?.
   - E118 with the switch `0x2003` at 0: an idle slice stopped, `elapse: twai_sem = -25`, at lab time 9.576 s, the same
     with the writer (X). Not looked into.
   - E139's and E134's dials, the sub-CPU's.
   - UI_IN's stop of the dials (E122 `0x5017727c`) and its restart (`0x501772b3`): no call reaches them in the image (X,
     a scan of the calls), so who runs them is ?. The driver's disable was called by the test alone.

195. **The TG bodies' pressure sensor and compass measure** (2026-12-25, `src/lab/tgsensors.mjs`,
   `test/test_tgsensors.mjs`). On E129, E132 and E145 the pressure record stayed 0, under water by its first halfword,
   and the compass answered nothing: S-IICWAIT let the waits for its transfers pass and the firmware printed "Failed
   WHOAMI" (X). The lab ends the init task before the boot's calls that start the two modules.

   - **The pressure module** (`pressureSensor`, fact `pressure`). PER_IN's init (E145 `0x5004b8ba`, called at
     `0x500215cf`; E129 `0x5004bbcc`, E132 `0x5004bba8`) runs the module's init and starts PER_IN's task (`0x5004b9e5`,
     `0x5004bcdf`, `0x5004bcbb`); the start (`0x5004eabe`, `0x5004dc73`, `0x5004dc4f`) sends to PER_PRESSURE, which
     that task answers (D). H-PRESSINIT runs them natively, in this order. The other 16 bodies have no such start.
   - **The bus.** All the sensors' channels are on controller 3 on the three bodies (D), so `S-SIOIIC` now chooses the
     device by the IIC address, and S-IICWAIT passes a wait whose transfer a device took. E145 has the compass and a
     pressure chip at `0x76` with calibration words; the TG-5s a five-byte chip at `0x28`, the compass and an
     accelerometer at `0x18`. If the accelerometer's identification is wrong the TG-5 closes channel 3, not its own,
     and the bus stays held: no pressure measurement runs (X, the control `acc-id`). S-ACCCHIP answers it.
   - **The pressure.** The record says above water, interval 250, 1013 hPa (X, by the getter and by the camera
     application's service `0xf003f`). Measurements are 272 ms apart on E145 and 264 on the TG-5s: the 250 ms
     and the measurement's own time. The air is A-PRESS-1, 1013.25 hPa at 20 degrees C. After a change E145's record
     moves by halves (956 after one measurement from 1013 to 900).
   - **The compass's pin** (`compassPin`, fact `compass`, board `compass_int`). The module's init (E145 `0x500477e3`,
     E129 `0x5004720e`, E132 `0x500471ea`) is called by the boot alone (`0x501851b1`, `0x50176fb9`, D) and registers pin
     103, in a group on IRQ 44; H-COMPASSINIT runs it after the GIO slot reset (H-GIOSLOTS), without which the pin finds
     no free slot (X). Ready is the low level on E145 and the high one on the TG-5s: the level that the task's check
     counts as an error once the data has been read (E145 `0x500479f1`, E129 `0x500473dd`, D). The interrupt disables
     the pin and starts COMPASS_MAIN, which reads the data, enters it into the firmware's library and enables the pin
     again (E145 `0x5004796a`, E129 `0x500473a9`, D).
   - **The compass chip** (S-COMPASSCHIP). In the mode 6, "CONTINUS3 (50Hz)" by the firmware's own strings, it has a
     measurement every 20 ms (I for the exact period). E145 reads 10 bytes, each axis high byte first, the TG-5s 9, low
     byte first (D). E145's library computes a three-bit check of the data and compares it with the bits 4 to 6 of the
     status 2 (`0x5018628c`, computed at `0x50186b6f`, D); it leaves out a measurement whose check differs by 1, 2, 4
     or 7. With those bits 0, 15 fields were taken or left out exactly as the formula says (X); the chip now sends the
     check.
   - **The bearing.** COMPASS_MAIN runs once per edge of an armed pin. On E145 that is every measurement (100 in 2 s).
     A TG-5 read 13 of 100 until finding 202: in each run it waited up to ten times 16 ms for an accelerometer sample
     that never came (E129 `0x500419b7..0x500419e0`, D). With a constant field the getter (E145 `0x50047951`, E129
     `0x50047390`, E132 `0x5004736c`) gives a bearing with its valid halfword 0. Once the field has turned over the
     sphere for 10 s, the library's calibration sets it to 1 (X, all three).
   - **The accelerometer's module** (H-ACCINIT; compassPin's `acc_init`). On the TG-5s the boot runs its init (E129
     `0x5004176f`, called at `0x50176d9a`; E132 `0x5004174b`) before the compass's (D). It sets the three divisors,
     1000, and the pointer to the offsets that COMPASS_MAIN scales a sample with, and registers pin 105's interrupt.
     Without it (the mutant `no-accinit`) each run of COMPASS_MAIN divides by 0 (A-CPU-DIV0) three times (X). With it
     E129 and E132 pass a short session under `--cpu-faults strict` (X).
   - **A flag of the UDF unit on E145.** Its library branches on Z after a `udf00` (`0x50186d97`, `docs/om1-udf-spec.md`
     section 2), which the lab leaves as it was (A-CPU-UNDEF, in modelcheck's CPU_FAULTS). The numbers multiplied were
     the axis rows 0, 1 and 2 in every run, for which the kept Z is right (X, 321 of 321 runs). Under `--cpu-faults
     strict` E145 stops there at the open.
   - **The tilt.** The bearing needs the accelerometer, whose samples came with finding 202: until then E145 stored no
     bearing (0, not valid) and the TG-5s one that meant nothing.

   **Run.** `test_tgsensors.mjs`: the units 39 of 39; `--session` 55 of 55 on E145 and 59 of 59 on E129 and E132, with
   the controls no-pressinit, compass-still and, on the TG-5s, acc-id and no-accinit.

   **Golden.** No session moves by it (X): only sessions on E129, E132 and E145 can.

   **Open** (the accelerometer and the heading: finding 202): E145's pressure formula for a board byte of 2 or more
   (`0x500510fe`); E134's PER_PRESSURE queue, whose module has another form if it has one (?); the LED light on E145 and
   the GPS.

196. **REC_IMAGE's own task on the ten older bodies** (2026-12-26, `src/fw/facts.mjs` recImageQueue, fact `rec_image`;
   `src/lab/rec.mjs` image_queue; D unless tagged). E134, E137, E142, E140, E125, E130, E133, E118, E120 and E122 kept
   S-RECIMAGE after finding 186, and a white-balance or ISO bracket ended the session by name. The task now runs
   natively there too, so S-RECIMAGE is in use on no body.
   *Where.* The task's id and entry, its queue's id word, the end of REC_FILE's reply call, the settings read, and three
   fields of the shot's record: A-B on (B), the exposed Sv and the Sv. A dash in Dst: REC_FILE does not test it.

   | Body | REC_IMAGE | Its queue | Reply's return | Dst | Settings read | B | Exposed Sv, Sv |
   |---|---|---|---|---|---|---|---|
   | E134 | 31, `0x5040d686` | `0x600418da` | `0x50409f8e` | - | `0x5004025e` | +26124 | +26224, +26226 |
   | E137 | 31, `0x503e0d91` | `0x60040fae` | `0x503df2ea` | - | `0x5003be4b` | +24984 | +25084, +25086 |
   | E142 | 31, `0x503c5d37` | `0x60040d70` | `0x503c427c` | - | `0x5003e951` | +24090 | +24184, +24186 |
   | E140 | 31, `0x503d2bb4` | `0x60040d42` | `0x503d1188` | - | `0x5003e94f` | +24082 | +24176, +24178 |
   | E125 | 32, `0x503fc717` | `0x6004107e` | `0x503f92bf` | - | `0x5003d6af` | +24240 | +24340, +24342 |
   | E130 | 31, `0x503d9cf9` | `0x60420eb0` | `0x503d94ba` | +84 | `0x5003e388` | +22964 | +23060, +23062 |
   | E133 | 31, `0x503ce195` | `0x60420ffa` | `0x503cd956` | +84 | `0x5003e60b` | +22992 | +23088, +23090 |
   | E118 | 34, `0x504f76fa` | `0x60041124` | `0x504f6588` | +76 | `0x50055ba6` | +18540 | +18626, +18628 |
   | E120 | 34, `0x504d1319` | `0x6004108a` | `0x504d08d0` | +76 | `0x50055b64` | +18484 | +18570, +18572 |
   | E122 | 34, `0x50510a9f` | `0x60041138` | `0x5050ff6b` | +76 | `0x500540ce` | +18632 | +18718, +18720 |

   The other fields lie from B as in finding 177's table, except the aspect on E118, E120 and E122: B + 40, not B + 48.
   *The task's three openings.* The steps and their order are E144's. What differs is where the packet lies and whether
   the start and the finish are functions:

   | Bodies | Packet | rec_make_image_finish |
   |---|---|---|
   | E134 (as E144) | a2, sp + 4 | a function |
   | E142, E140, E137, E130, E133, E118, E120, E122 | a3, sp + 16 (E142 `0x503c5d41`) | inlined (its trace E142 `0x503c5ee7`) |
   | E125 | a2, sp + 12 (`0x503fc721`) | inlined (`0x503fc8ef`) |

   The word the task clears after the finish is the packet's own first word on all ten (E142 `0x503c5f51`, E125
   `0x503fca8d`).
   *Why three trace tables were "not found".* On E134, E137 and E125 a table of pointers stands right before the table's
   name (body offsets `0x53c170`, `0x51e354`, `0x533288`), and the scan asked for a zero byte there. That was the scan's
   fault, not the firmware's.
   *Two sets of codes on the E118 family.* iseq numbers its trace codes from 1 as REC does, but calls a trace function
   of its own (E118 `0x504df25f`; REC's is `0x504f478d`). The rule takes only calls of REC's.
   *The bracket.* E130, E133 and the E118 family compare the ISO count with d3, which holds 1 (E130 `0x503d68f6`, the
   test `0x503d699c`). The seven bodies outside the E118 family copy the exposed Sv with the exposure record's address
   reloaded into a0 (E142 `0x50289270`). The E118 family's exposure record holds it at +6, not +8 (E118 `0x50222c4d`,
   the copy `0x50213aaf`), and its fills of the shot's record keep that record in d2 (`0x5021eb85`).
   *When REC_FILE answers.* E134, E137, E142, E140 and E125 answer where Free is set: one reply a shot. E130, E133 and
   the E118 family answer where Free is set or Dst is 0. The lab's Dst is 0, so they answer each frame (X).
   *The lab.* As in finding 186. On the E118 family REC_FILE's steps are still watched, now one run for each frame's
   packet: four requests to the file module in order, one allocation, one reply.
   *Result (X).* On E134, E137, E142, E140, E125, E130 and E133 a plain shot's file is byte for byte S-RECIMAGE's
   (64,702 bytes). On the E118 family five bytes differ, and the native file is the better one: Exif GainControl
   (`0xa407`) is 1 on E118 and E120 and 2 on E122, where S-RECIMAGE left 0. rec_bracket_after_trig writes that field
   with the ISO, 0 at the base ISO, 1 up to twice the base and 2 above (E118 `0x504f3a43..0x504f3a67`, E122
   `0x5050dc26..0x5050dc4a`; the base is Sv 1280, on E122 1194). Another of the five holds the same value, and three lie
   in the PrintIM block (`0xc4a5`); what writes these was not read. ISO 3F 0.3EV gives ISO 200, 160 and 250 on the ten,
   and WB A-B 3F 4Step WhiteBalanceBracket 0 0, -4 0 and 4 0. The camera's count follows, and PLAY, LEFT, LEFT shows the
   three. *S-RECIMAGE* stays in the code for a build whose task no rule reads, and as the control of
   `test_recimage_old.mjs`. *Run.* `test_recimage_old.mjs` on the 16; `test_storage.mjs --session` on the ten and on
   E144, E145, E129 and E143; `--hls` on E122, E118, E120, E140 and E130; `test_facts.mjs`; `test_bracket.mjs` on E143;
   `test_raw_old.mjs` on the ten; `test_aspect_old.mjs` and `test_exif_old.mjs` on E134, E125, E130, E133, E118 and
   E122; `test-pure.mjs`.
   **Golden.** Not run. No move is expected: golden.json has no session on these bodies (I).
   **Open**
   - RAW + JPEG with a bracket, and G-M or nine-frame brackets, were not run on the ten. For file type 5 the firmware
     multiplies the number of pictures by 2, and by 3 with a two-JPEG option on five bodies; the lab's `frames()` has no
     such factor.
   - What Dst the camera's own request for a still holds is not read (as in finding 186).
   - S-JPEGENC's inner points: finding 197.

197. **S-JPEGENC at the encoder's inner points on the 16 bodies before the OM-1** (2026-12-26, `src/lab/rec.mjs`
   jpegPoints and encode_points, `test/test_exif_old.mjs`; D unless tagged, addresses E142's unless a body is named).
   *What was open.* On these bodies the lab stood in for rec_jpeg_make_image as a whole (findings 177, 178 and 186): it
   wrote the stream, the thumbnail, Size and the three words of the shot's record itself, and none of the function's own
   calls ran.
   *The points.* rec_jpeg_make_image's sequence is E143's on the 16: CreateParam, the image library's create, whose
   handle goes to the packet's +id (`0x503cbc93`), rec_ImgPro_ImageParam, the run's wrapper (`0x503cbcd2`),
   recview_resize on some bodies, rec_ImgPro_Jpeg_Result and the release (`0x503cbcf5`). ImageParam's last step is the
   library's parameter set. The set is the function right behind the library's 7-byte getter `mov d0,a0; add 36,a0;
   retf` (`0x50333cdb`), which Jpeg_Result calls too, so one reading gives both:

   | Body | ImageParam's call of the set | The set | The run | The release | id | Packet at |
   |---|---|---|---|---|---|---|
   | E142 | `0x503c687e` | `0x50333ce2` | `0x503c6198` | `0x503c6c6d` | 36 | 24 |
   | E140 | `0x503d36ef` | `0x50341a6b` | `0x503d3015` | `0x503d3ade` | 36 | 24 |
   | E134 | `0x5040e5cf` | `0x5037ace7` | `0x5040ddef` | `0x5040ea9a` | 36 | 24 |
   | E137 | `0x503e1aee` | `0x50352476` | `0x503e1356` | `0x503e2008` | 36 | 24 |
   | E125 | `0x503fd5e6` | `0x5036e5d2` | `0x503fce35` | `0x503fdb6d` | 36 | 24 |
   | E144 | `0x503f9885` | `0x50363f74` | `0x503f90a5` | `0x503f9d4b` | 36 | 24 |
   | E148 | `0x503fe188` | `0x503689ea` | `0x503fd96d` | `0x503fe64e` | 36 | 24 |
   | E139 | `0x503f83f0` | `0x5035fc33` | `0x503f7c10` | `0x503f88c2` | 36 | 24 |
   | E145 | `0x503d1714` | `0x50346d0b` | `0x503d107f` | `0x503d1b0b` | 36 | 24 |
   | E130 | `0x503da696` | `0x5035befb` | `0x503da040` | `0x503daa84` | 156 | 28 |
   | E133 | `0x503cebdd` | `0x5034e328` | `0x503ce58e` | `0x503cefcb` | 156 | 28 |
   | E129 | `0x503aa40c` | `0x5032f1e1` | `0x503a9de0` | `0x503aa7fd` | 156 | 28 |
   | E132 | `0x503ae0e0` | `0x50331fbe` | `0x503adab2` | `0x503ae4d7` | 156 | 28 |
   | E118 | `0x504f8266` | `0x5048924d` | `0x504f7bc9` | `0x504f87f0` | 192 | 28 |
   | E120 | `0x504d1d95` | `0x504650c4` | `0x504d1743` | `0x504d220c` | 192 | 28 |
   | E122 | `0x5051156e` | `0x504a10ae` | `0x50510eb1` | `0x505119f1` | 128 | 28 |

   "Packet at" is the packet's place on ImageParam's stack at that call.
   *The library's records.* Behind the context (handle + 36) lies a table of destination records of 56 bytes: at +4720,
   on E134 +4780, on E130, E133, E129 and E132 +3948, on the E118 family +5196. A record has its address at +0, the
   width and height at +12 and +14 and the length at +36 (+28 on the E118 family). The packet names three by index: the
   primary, the view and the thumbnail (bytes +287, +288, +289; +188 on E130's version, +220 on E118 and E120, +156 on
   E122). jpegPoints reads all of it from the code of the body, one form each, or refuses by name.
   *The lab.* The set is skipped with the status 0. In the run's place the lab writes the stream and the thumbnail where
   the primary's and the thumbnail's records point, and their lengths, and the picture's own width and height, into the
   records. Everything else runs natively: CreateParam, the create, ImageParam up to the set (it divides by a crop area,
   below), recview_resize, Jpeg_Result, which now makes Size and the shot record's fields, and the release. The release
   compares what Jpeg_Result left with what the lab supplied, and stops by name where they differ. The points serve
   REC_IMAGE's own task (on every body: finding 196) and S-RECIMAGE's call alike. The thumbnail's place comes from the
   library's record now, so the search for the record's builder (finding 178) is gone from jpegResultFields.
   *The crop area.* ImageParam divides by the width and height of a crop area in the shot's record on ten of the 16.
   E140's and E142's header makers read the same area, so S-EXIFPRM fills it there. On E118, E120, E122, E129, E130,
   E132, E133 and E145 nothing else in the lab does, and ImageParam then divides by 0 twice a picture (A-CPU-DIV0, X).
   jpegPoints reads the area's place and encode_points writes S-EXIFPRM's full frame there; on the camera TAKE's AF fill
   does (E129 `0x502758f3`, D).
   *The view.* The packet asks for one: its PlayPic is 1, which the firmware sets (`0x503cbb54` to `0x503d0aa3`; X on
   the 16), and the view's record is 1024 x 768 at 4:3 and 1008 x 672 at 3:2, with the address 0 (X, E142 and E144).
   Jpeg_Result would add its length to Size. The lab makes no view, as on E143, so at the PlayPic test (`0x503c6930`) it
   takes the arm without one (`0x503c6984`).
   *The size.* The primary's record comes with the request's size: 5184 x 3888 on E142, E140, E134, E137, E125, E122,
   E144, E148 and E139, 4608 x 3456 on E130, E133, E118 and E120, 4000 x 3000 on E145, E129 and E132 (X). The lab
   overwrites it with the size of the picture it encodes (H-PICSIZE), so the Exif size stays the picture's own.
   *Error logs.* Where the shot is the lab's block, its HandleTarget 1 is not in TAKE's shot table: two of ImageParam's
   sources find no buffer and log `0x25000402` and MM's `0x08010004` each, four logs a picture that were not there
   before (X, all 16). Under camapp 3 the shot is TAKE's (findings 192 and 198), and none of the four is logged on any
   of the 13 bodies that take one there (X).
   *Result (X).* Two pictures on each of the 16, at 4:3 and at 3:2 (on E142, E140, E137, E145 and E120 the second since
   2026-12-28, when the test reads the setting's number from the image): each file is the same byte for byte as before
   the change (64,702 and 61,804 bytes), and Jpeg_Result's three fields and the thumbnail's place equal those the lab
   wrote. The same on E144, E148, E139 and E134 under camapp 3, and on E143, whose route is not touched.
   *Run.* `test_exif_old.mjs` on all 16: 6/6 or 7/7 by the body (the points), and its session 9/9 on 15 of them. On E120
   it fails 2 of 9: the library asks for no view of the picture (PlayPic 0) where the test wants 1 (X; it did so before
   the changes of 2026-12-28 too, and was not looked into). Its controls: ImageParam's call aimed one byte further, and
   the thumbnail's length read elsewhere, are refused by name; the lengths written to the next word leave Size at the
   header's 41984, and the session stops. `test_recimage_old.mjs`; `test_storage.mjs --session` on E142, E130, E118 and
   E144; `test_takeold.mjs`; `test_oldgates.mjs` on E139; `test_aspect_old.mjs` on E130; `test_raw_old.mjs` on E118;
   `test_cic_old.mjs --path` and `test_shotplay.mjs --session` on E142; `test_playinfo.mjs` on E144;
   `test_standins.mjs`, `test_sources.mjs --units`, `test-pure.mjs`.
   **Golden.** Not run. No move is expected: golden.json is E143's, whose route is not touched (I).
   **Open**
   - The encoder: the library's parameter set and its run, for which the lab has neither the image pipeline nor the
     sources.
   - The view. No body before the OM-1 gets one in its file; with one, the PlayPic arm can run as the packet asks.
   - The four logs a picture under camapp 1, these bodies' default: they end with a shot in TAKE's table (finding 177's
     Open).
   - The run's wrapper is skipped whole. On E142 that leaves out a copy it makes only where the word `0xa27409e0` is 1
     (`0x503c544e`) and a trace dump (`0x513c5bb8`), besides the library's run.

198. **TAKE's request protocol on nine more bodies: under camapp 3 a shot ends in the sequence's standby** (2026-12-26,
   `src/fw/facts-rec.mjs` takeRequests, takeShot, takeComplete, afResult, takeFree; `src/lab/camapp.mjs`, `play.mjs`; D
   unless tagged). Finding 192 read the five facts on E144, E148, E139 and E134. They read now on E137, E142, E140,
   E125, E145, E133, E130, E129 and E132 too, so on every body but E118, E120 and E122 (theirs: finding 216). Camapp 1
   stays the default of all these bodies.

   *E137.* Its one missing fact was takeFree, whose publish has no place by the port. It is the image's one event
   `0x040800f0` through the module event post with HandleTarget (`add HT,a3`, `0x503e124d`) and the packet's flag
   (`0x503e1243`) before it: `0x503e127f`. The packet is in a3, on E144 and E148 in d2.

   *The other eight.* What each rule had to read more:

   | rule | what differs | where |
   |---|---|---|
   | takeFree | no still handler: the receive's own case of command 16 sets HandleTarget from the first handle | E142 `0x503c03b7`, E140 `0x503cd2e8`, E130 `0x503d5a1b`, E133 `0x503c9d23` |
   | takeFree | the copy of the parameter block keeps both addresses on the stack, as on E139, with a byte counter on some | E133 `0x503c9a65`, E130 `0x503d5760` |
   | takeFree | 9 handles for 15 and an imm8 flag at +84 of the packet | E130 `0x503d9f6f`; E133, E129, E132 |
   | takeComplete | Standby holds the packet in a1 | E142 `0x5028470c`, E140 `0x50293753`, E130 `0x502a0a46`, E133 `0x5028fe48`, E129 `0x50271468`, E132 `0x50271597`, E145 `0x502825b0` |
   | takeComplete | StlEnd2's post has no place: of the twenty posts through the kept queue word, the one in a function that StlEnd2's entry registers | E142 `0x50280387`, E140 `0x5028f3ca`, E129 `0x5026e58d`, E145 `0x5027f6ed` |
   | takeRequests | TAKE_FUNC 29's sender traces its call first | E130 `0x5028f404`, E129 `0x5026082d`, E132 `0x502608c9`, E145 `0x5027165b`, E133 `0x5027d24c` |
   | takeRequests | the state table has 33 rows on E130, E129, E132 and E145, 34 to 37 elsewhere: it ends at the first row whose first word is not its number | |
   | afResult | both branches end in one publish: the codes follow from the callback's traces `iafok:N:` and `iafng:N:` | E130 `0x5066cda7`, E133 `0x5065f32d` |
   | afResult | another callback, known by its trace `result_post:` | E129 `0x5059895c`, E132 `0x5059c9e7`, E145 `0x505c831a` |
   | takeShot | each branch of the kind's choice traces its call first | E125 `0x502fbca9`, E129 `0x502bd3f9`; E130, E133, E132, E145 |

   The events, the commands and the offsets of the request's packet are E143's on all of them. A form is taken where
   exactly one place has it; none or two refuse the body.

   *The shorter parameter block.* REC_EXEC_MAIN's block has 15 handles from +8 on E143. On E130, E133, E129 and E132 it
   has 9, and every later field stands 24 bytes lower: the flag at +62 for +86 (the receive's own trace calls it usDst),
   and in the requests of a session the Mode at +48, the rec view's handle at +62 and its view's size at +70 (X). The
   lab reads the merge's, the combination's and the rec view's fields through one helper (`blockAt`), which takes the
   shift from takeFree's flag. The E118 family had no takeFree until finding 216, so it got E143's offsets there; its
   own Mode lies at +40 (E118 `0x504f19af`, E122 `0x50add00f`, D). A RAW edit's Mode is read by its own rule,
   rawEditMode, in the play module's builder on all 19 bodies: +40 on E118 (`0x50b1c555`), E120 and E122, +48 on E129,
   E130, E132 and E133, +72 on the others.

   *What a session needed besides.*
   - *The rec view's shape.* E129 and E132 ask for 852 x 480 in 960 x 480. That is 4:3 in panel pixels, which are not
     square on the three TGs. The check on the picture's shape takes the panel's pixel where the square one fails.
   - *The application's deferral.* E145's first S1, and E132's S1 after a shot with the rec view on, had the application
     post `0x04000013` to itself until the settle's limit of 400000 stub calls (X). It is finding 22's loop: the state
     in force makes the event its own next one, and the modules' messages that would end it wait for a settle that waits
     for the loop. H-DEFERHOLD (finding 179) was on under camapp 1 only. It is on under camapp 3 now, except on E143,
     whose sessions have not needed it. E145 uses it in the first S1, E132 where said. With the rec view off E145's
     application defers the event twice in one release; each of the two is held and given back, and such a session goes
     on (X). E147, E137, E144, E142, E133 and E129 use it not at all in the same keys (X).
   - *The custom self timer of E125.* It starts another AF at its end and asks for no picture, so S-TAKEPIC's refusal at
     the request never came and the sequence stayed in the timer (X). The refusal is made as the timer starts. Since
     finding 210 it was E125's alone, with its setting 678 at 1; since finding 215 that takes its pictures. The E118
     family's timer at that value was refused so (finding 216) and takes its pictures since hle-gaps/4.3.md 4.3.124.
   - REQUEST_DISPLAY_RECVIEW has id 294 in the eight CBS name tables as well (X: the callback arrives with it).

   *Result (X).* `--camapp 3`, six full presses in one session on each of the thirteen bodies: one JPEG a shot, the
   phase back at rest each time, one take-ready, reply, take-complete and take-free a shot; S-RELSEQ, S-TRAACK and
   H-SHOTALLOC are not in use. On E125, E144, E148, E139 and E134 the phase goes 101, 103, 109, 101 and waits in 106.
   The other eight have no sequence controller (the fact shooting_end). There the phase is a word the sequence's parts
   write: 1 at rest, 4 at S1, 7 while TAKE's reply is out, 10 with S2 held (E137's setter `0x507a4914`). Then MENU opens
   and closes, S1 in S-AF has its result (none where MODE_LOCK_SAF is 2, as on E134: finding 200), a shot with
   MODE_RECVIEW 30 has its view and image, and the 2 s and the 12 s self timers take one picture each. The custom self
   timer and a sequential drive with the electronic shutter are finding 210's; the other series, the AE bracket and BULB
   are finding 199's.
   *Controls.* Without TAKE_MAIN's reply S2 stays waiting; without SERV_MAIN the session stops at the full queue;
   without H-DEFERHOLD E145's first S1 runs to the limit; changed images of E137, E142, E125, E129, E133, E130, E132 and
   E145, one for each new form, are refused. `test_takeold.mjs` compares the events H-DEFERHOLD held and gave back at
   rest.
   *Camapp 1.* With the facts and without them, two shots, MENU, PLAY and S1 in S-AF give the same log, the same lab
   time and files of the same size on the nine (X). One thing differs, on all but E132: TAKE_FUNC 29's one post, which
   used to stay in the kernel's queue, is taken by S-MODPOST, so that stand-in is listed there now.

   Which bodies each rule reads now (X, `test_takeold.mjs --forms`): all five, and halfAf (finding 200), on the sixteen
   bodies E143, E146, E147, E148, E144, E139, E134, E137, E142, E140, E125, E130, E133, E129, E132 and E145; afResult
   and halfAf on E118, takeShot and halfAf on E122, halfAf alone on E120. (The three have rules of their own since
   finding 216.)

   *Run.* `test_takeold.mjs` on each of the thirteen, and `--forms`; `test-pure.mjs --facts` with `test_facts.mjs`;
   `test_recview.mjs` on E143 and E147; `test_takepic.mjs`, `test_multiexp.mjs`, `test_hdrshot.mjs`;
   `test_firstshot.mjs` on E145 and E142; `test_oldgates.mjs` on E144; `test_standins.mjs`.
   **Golden.** Not run. No session should move: golden.json is E143's, where the facts are constants, `blockAt` adds 0
   and H-DEFERHOLD keeps its old gate (I).
   **Open**
   - (PLAY under camapp 3, which showed No Picture here too: closed by finding 213.)
   - What finding 215 leaves of the drives and brackets, and TAKE_MAIN itself on these bodies.
   - (The place of the block's other fields on the E118 family by a rule: finding 216. The Mode had one before, so a RAW
     edit and an Image Overlay stop by name there too: X, the request made by hand on E118, E122 and E130.)
   - (The E118 family, whose TAKE has none of these forms: closed by finding 216.)

199. **The sequential drives, the AE bracket and BULB under camapp 3 on the 13 bodies before the OM-1 but the E118
   family** (2026-12-26, `src/lab/camapp.mjs` takepic_list, takepic_stop, takepic_open_run, takepic_run_tick,
   takepic_run_end, modpost_stops; `src/lab/drive.mjs` bulb_limit; D on E144 unless tagged). It answers the first Open
   of finding 192 but for the custom self timer. S-TAKEPIC answered one request with one picture there, and these three
   stopped by name at S2. TAKE_MAIN was read on E144, E148, E139 and E134; the nine bodies of finding 198 (E137, E142,
   E140, E125, E145, E133, E130, E129 and E132) take the same route, with the limits below.

   *What the application asks (X, the four bodies read).* At S2 of a series it sends TAKE_EXEC command 11 for the first
   picture and then a command 12 for each further one, three or four of them ahead of the picture under way (8 to 12 on
   E129 and E132, 31 or 32 on E145). In an AE bracket it asks for no more than the bracket's frames left (E148: than the
   frame limiter's as well). When S2 goes up it ends the series with command 17, and a BULB's exposure with command 15.
   These two do not come through the API sender: API `0x20014` (E144 `0x502f066b`, E148 `0x502f4a59`, E139 `0x502ed951`,
   E134 `0x50309e48`) posts its kinds 1, 2, 3 and 4 as the commands 17, 15, 14 and 16 through the API's direct post,
   with no reply queue; the nine others' API has the same four (D). The lab left them in the queue, so its first series
   never ended (X). S-MODPOST takes them now where S-TAKEPIC keeps the requests.

   *What TAKE_MAIN does with them.*
   - A command 12 goes to the end of a list (`0x620d0fb8`; ContAf and ContWait `0x502a2577`, the other still states
     `0x502a25ba`). The next frame's start takes the first off it (`0x502a06d4`), and each frame has its own reply.
   - 14, 17 and 7 set the stop word `0x620d12d0` (`0x502a25dc`): 14 the bit value 2, 17 and 7 the bit value 1. ContAf,
     ContAfStop and ContWait then go to ContEnd (`0x502a03af`, `0x502a0524`, `0x502a060c`). In StlTake the frame under
     way goes on, and 14 ends an open exposure. 15 and 16 end it as well, once (`0x5029dece`).
   - A frame whose event finds the abort's bit is answered 6784, `0x1a80` (`0x502a2e26`). StlEnd2 answers 6784 to each
     request left (`0x502a0108`), then posts `0x04080033` once (`0x502a018b`, `0x502a0283`) to the queue that command
     11's packet named.
   - Whether further frames follow is the drive's alone: the drive byte `0x620d0bbe` is the property 17601, MODE_TAKE of
     the drive's record (`0x502a7996`, `0x502a79a5`, `0x502a90ee`, `0x5029c68a`; the test `0x502a498e`). So an AE
     bracket in the single drive is one frame a press. The application of E144, E139 and E134 sends no command 12 then
     (X); E148's puts the drive at the sequential itself while its bracket is on (X).
   - The next frame waits 10000 / the speed setting, in ms. BULB's exposure ends at the latest after
     MODE_BULB_LIMITTER's minutes (property 39586).

   | what | E144 | E148 | E139 | E134 |
   |---|---|---|---|---|
   | MODE_TAKE read | `0x502a7996` | `0x502a77ee` | `0x502a21e7` | `0x502bbe07` |
   | the wait's 10000 | `0x502a52dd` | `0x502a5023` | `0x5029fbc9` | `0x502b9788` |
   | a frame's 6784 | `0x502a2e2b` | `0x502a2a59` | `0x5029d8c8` | `0x502b73e2` |
   | BULB's limit | `0x502a4856` | `0x502a459c` | `0x5029f145` | `0x502b8c12` |

   E144's handlers were read. On the other three only the states' command tables (the same pattern of entries for 7, 12,
   14 to 17) and the constants above were, and the sessions behave alike (X).

   *The change.* On these bodies S-TAKEPIC keeps the release's requests as TAKE_MAIN would: the list, a capture at each
   interval for the first of it, the frame's picture and its reply, and at the stop the replies 6784 and one
   take-complete. The bracket's exposures are S-AEBKT's, as under camapp 1. BULB's exposure is open from S2 to command
   15 (or 16), or to its limit, and the file has that time. The settings are read by driveIds. No stand-in is new, none
   goes.

   *What still stops by name:* the FL bracket; until finding 214 LIVE TIME and LIVE COMP (whose series still does);
   until finding 215 Focus BKT; until finding 219 HDR1 and HDR2, the ART bracket and Multiple Exposure (an HDR
   bracketing: finding 207); until finding 210 also the custom self timer and a sequential drive with the electronic
   shutter (drives 31 and 32; drive 1 on E129, E132 and E145), which asks with command 18 (X); and on seven bodies an AE
   bracket in a sequential drive, below.

   *Result (X).* `--camapp 3`, the live view on, one session a body; the four bodies read.

   | | E144, E148 | E139, E134 |
   |---|---|---|
   | drive 11, S2 held 1 s | 7 files (6 a second) | 11 files (10 a second) |
   | drive 1, S2 held 0.5 s | 6 files (10 a second); E148 has no drive 1 | 8 files (15 a second) |
   | drive 11, S2 for 30 ms | 1 file | 1 file |
   | AE bracket 3F 1 EV, S2 held 1.5 s | 3 files, 0, -1 and +1 EV | the same |
   | BULB held 2 s | 1 file, 2.00 s | the same |

   The numbers are consecutive, each release has one take-complete and 6784 for the three or four requests not taken,
   every file's shot is freed, and the phase goes 103, 107 under S2 (106 in BULB), 110, 101. A single picture follows
   each. E148's frame limiter at 3 gives 3 files. BULB with the limit at 1 minute and S2 held on ends at 60.0 s (E144).

   *The nine other bodies (X).* A series, the high-speed drive where it is not silent, and a single picture after each
   work on all nine, and PLAY opens and closes. BULB works where the dial has a B: E137 and E142, besides the first
   four. On the bodies without a sequence controller the phase is finding 198's word: 1 at rest, 4 at S1, 7 while S2
   waits, 8 in a series, 10 with S2 held or done, 11 as it is let go.

   E142's BULB ends through 7, 10 and 1, without the 11. That is the firmware's. When S2 goes up in phase 7 E137's
   handler records the pending release (`0x50981806`), and the end of phase 10 goes on to 11 by it (`0x509703c3`, D).
   E142's handler `0x5093ae39` first tests the phase, 7 or 12, with the mode test `0x100101e0`
   (`0x5093ae69..0x5093ae8e`; X: 7, and 32 in BULB) and returns at `0x5093aee9` without the record.

   *An AE bracket in a sequential drive.* It works on E144, E148, E139, E134, E125 and E137. On E130, E133, E140, E142,
   E145, E129 and E132 the bracket's settings alone leave the property MODE_AUTOBKT at 0. S-AEBKT then writes it, but
   the application runs a plain series and asks for more frames than the bracket has (X). S-TAKEPIC refuses that by name
   at the request. Where MODE_AUTOBKT already holds the bracket (after a frame of it in the single drive, or kept from
   before), E130, E133, E140 and E142 send no request: S2 enters TAKE_PICTURE_AUTO (E142 `0x50934f90`, from the branch
   `0x50912065..0x50912073`), and takePicAuto `0x5094297e` asks for a picture only with the sequence's attributes 0x40,
   0x10000 (AP's bracket) or 4, else returns at `0x50942a8e` (D). takepic_auto_wait refuses that by name as the phase
   becomes 9 (X, the four). The frames were right on E129, E132 and E145 all the same (X); the refusal hides no function
   found there, since their shooting menu has no AE bracket and their dial no AP (X, screenshots; the Custom menus were
   not looked through). On E130, E133, E140 and E142 AE Bracketing at the dial's AP sets MODE_AUTOBKT itself and asks
   with command 18; it was refused by name until finding 210 (X). The bracket in the single drive, a frame a press,
   works on all 13 (X).

   *Controls.* Without the stop (`takeseries-no-stop`) the series goes on after S2 is up and the phase stays 107.
   Without the replies to the requests not taken (`takeseries-no-untaken`) shots are never given back. With `no-aebkt`
   the bracket's three files have one exposure.

   *Run.* `test_takeseries.mjs`, its units and a session on each of the 13 bodies; `test_takeold.mjs`;
   `test_seq_old.mjs` on E144 and E148; `test_oldgates.mjs` on E144, E148 and E139; on E143 `test_takepic.mjs`,
   `test_c3take.mjs`, `test_recview.mjs`, `test_seqframes.mjs` (sequential, bracket), `test_bulb.mjs`,
   `test_silentseq.mjs`, `test_take_native.mjs still`.
   **Golden.** No session is expected to move (D: takepic_lists holds on bodies of `old_shot` under camapp 3 alone, and
   golden.json is E143's). Golden was not run.
   **Open**
   - (The custom self timer: closed by finding 210, E125's at its start setting by finding 215.)
   - (HDR1 and HDR2, the ART bracket and Multiple Exposure: closed by finding 219. Focus BKT: finding 215. The
     electronic shutter's series: finding 210; an HDR bracketing: finding 207.)
   - TAKE_MAIN's own abort (14) and command 16: modelled from the code, tested by lab time alone; no session sent them.
   - BULB's dark frame is not made on these bodies. (Its running time is on the display since finding 214.)
   - (PLAY, which showed No Picture here: closed by finding 213.)
   - E134's string table has no name for its mode dial's B (code 62, "position 5" in the player; X: MODE_SHUTTER is
     -32768 there).

200. **Whether S1 runs an AF, read on all 19 bodies: the AF lock mode before E148** (2026-12-26, `src/fw/facts-rec.mjs`
   halfAf, halfAfLock; `src/lab/camapp.mjs` HALF_AF; D unless tagged). It answers finding 192's Open "S-AF's S1 on
   E134". Until now 16 bodies had no fact `half_af`, and under camapp 1 S-RELSEQ took every S1 there as an AF, MF
   included.

   *E148.* It holds E143's form, with E147's ids: the property 25, the settings 1961, 1962 and 2120.

   *The 15 bodies before it.* READY's test for the AF (E139 `0x509e12f6`, E134 `0x509fa8ea`) asks the sequence parts for
   the AF lock mode, a virtual method, and decides on the answer. The method reads the property 25 (MODE_FOCUS):

   | property 25 | read next | mode |
   |---|---|---|
   | 0, S-AF | the setting 66, MODE_LOCK_SAF: 0, 1, 2 | 1, 2, 3 |
   | 2, C-AF | the setting 67, MODE_LOCK_CAF: 0, 1, 2, 3 | 1, 2, 3, 4 |
   | 1, MF | nothing | 5 |
   | S-AF with the setting 25 at 11 or 12 (E144, E139 only) | the setting 1842 (E144) or 1841 (E139): 0, 1, 2 | 1, 3, 3 |
   | anything else | nothing | 0 |

   Mode 5 runs no AF. Modes 3 and 4 run none on 13 bodies; E144 and E139 run one there if the property
   MODE_HALF_RELEASE_AF (1613, 1612) is 1. Every other mode runs one. That 3 and 4 leave the AF to another button is I.

   | body | method | test | vtable word |
   |---|---|---|---|
   | E144 | `0x50a2a821` | `0x50a2a9ed` | 4512 |
   | E139 | `0x509e1195` | `0x509e1361` | 4512 |
   | E134 | `0x509fa7b6` | `0x509fa94b` | 4516 |
   | E137 | `0x50970b86` | `0x50970ce6` | 4452 |
   | E125 | `0x5096f1c5` | `0x5096f35a` | 4512 |
   | E142 | `0x5092b024` | `0x5092b183` | 4484 |
   | E140 | `0x50924265` | `0x509243c4` | 4484 |
   | E130 | `0x508b529e` | `0x508b53fd` | 4456 |
   | E133 | `0x508b74e4` | `0x508b7643` | 4480 |
   | E129 | `0x50846006` | `0x50846165` | 4468 |
   | E132 | `0x5084bdea` | `0x5084bf49` | 4472 |
   | E145 | `0x508830e7` | `0x50883246` | 4472 |
   | E118 | `0x5081b3c7` | `0x5081b526` | 4360 |
   | E120 | `0x507c649e` | `0x507c65fd` | 4360 |
   | E122 | `0x5080ab49` | `0x5080aca8` | 4368 |

   (The method's address is its first instruction after the entry, the test's the one after the virtual call.)

   *The rule.* halfAfLock finds the test and the method by their instructions, one of each on the 15 images and none on
   E143, E146, E147 and E148 (X). It holds the two together: every table with the method at the test's vtable word is
   one the code loads (8 to 12 an image). It checks the target of each property and setting read. An image with the test
   but without another part is refused by name.

   *What S1 in S-AF does now under camapp 1, on a blank store (X, a session on each body).*

   | bodies | the settings | S1 in S-AF | before |
   |---|---|---|---|
   | E134 | 66 = 2, 67 = 3 | no START_FOCUS, no END_FOCUS | both |
   | E144, E139 | 66 = 2, 67 = 3, half release 1 | START_FOCUS, END_FOCUS | the same |
   | E148 | 1961 = 1, 1962 = 1 | START_FOCUS, END_FOCUS | the same |
   | E137, E125, E142, E140, E130, E133, E129, E132, E145, E118, E120, E122 | 66 = 0, 67 = 1 | START_FOCUS, END_FOCUS | the same |

   So E134 alone changes there: S1 leaves S-SCENE's lens where it is. With 66 at 0 it posts both. In MF none of the 16
   posts either now; before, all did. In C-AF E134 posts none (67 = 3), the others both; E129, E132 and E145 have no
   C-AF of the value 1. A setting that turns the answer turns it on each body: 66 to 2 on the twelve, the half release
   to 0 on E144 and E139, 1961 to 0 on E148.

   *E134 under camapp 3 (X; finding 192's Open).* Its own sequence says the same: no START_FOCUS at 66 = 2, one
   START_FOCUS, one END_FOCUS and one S-AFRESULT result at 66 = 0, and none again at 2.

   *Tests.* `test_halfaf.mjs` is new: the tables above on the body named, the deciding setting turned and back, C-AF and
   MF. Its control takes the fact away, and S1 posts both where the test asks for none. `test_takeold.mjs` runs E134's
   S1 at 2, 0 and 2. `test_fnlever.mjs` has the lock mode's cases with E134's and E139's ids. `test_facts.mjs` has the
   ids of the 16 bodies and refuses four changed images (E134's test, method and vtable word, E139's half release read).
   The frame plane session of `test_camapp.mjs` sets E134's 66 to 0, as it needs an AF at S1.

   *Run.* `test_halfaf.mjs` on the 16 bodies: 7/7, and 6/6 on E129, E132 and E145. `test_takeold.mjs`, `--forms` too.
   `test_facts.mjs`. `test_camapp.mjs plane` 12/12 on E134, E137 and E144. `modelcheck.mjs E134 E137 --no-port` ok on
   both displays. `test_relseq.mjs` on E144.
   **Golden.** No session should move: golden.json is E143's, whose ids and evaluation are unchanged (I; not run).
   **Open**
   - Whether an E-M1X starts its AF at S1 by another way with these defaults. E134 has a setting 1613 of the half
     release's kind too (values 1 and 0, 1 on a blank store). Its READY test does not ask it, but the AF indicator
     (`0x5083cf74`), the phase 103 code (`0x5091a570`) and the GUI do (`0x50ccf19c`, `0x50ce7101`, there with 66 = 2 and
     67 = 2 or 3).
   - READY's guards before the test (the disable word's bit 0x80, the service, the event) are taken as passing under
     camapp 1 (I), as on E143.

201. **The metering job of the other 16 bodies** (2026-12-26, `src/fw/facts.mjs` aeMeterOld, fact `ae_meter_old`;
   `src/lab/camapp.mjs` S-METER; D unless tagged). E143, E146 and E147 have one form of EXP's metering job
   (hle-gaps/4.3.md 4.3.88). The other 16 have an older one, in five forms, and until this finding refused a scene with
   `meter=frame`. The lab runs it now on all of them, so ESP, centre-weighted and spot plan their own exposures there.
   - *How it is reached.* A task waits on an event flag and calls the job directly, with a register frame and no
     argument (E144: the loop from `0x504232b1`, the job `0x5042f114`; E118 `0x5059f738`, `0x505ad07f`). A static word,
     the kind, says which of two requests is filled. The first is four static pointers to the grid, the settings, the
     areas and the exposure; the record is a static as well. All of them are 0 after the start (X, E144, E142, E137,
     E130, E145, E129 and E118).
   - *The forms.* What differs in the request, by body:

   | Form | Bodies | std, lower-limit std | capture mode | zoom | areas | target | a cell's lower limit |
   | --- | --- | --- | --- | --- | --- | --- | --- |
   | B | E139, E140, E142 | +12, +14 | +8 | frame block +50 | +688 | 644 | std - 921 |
   | B | E144, E148 | +22, +24 | +8 | frame block +50, E148 +48 | +688 | 644 | std - 921 |
   | C | E125, E134, E137 | +14, +16 | +8 | +16 | +704 | 644 | std - 921 |
   | D | E130, E133 | +10, +12 | +4 | +16 | +700 | 644 | std - 921 |
   | E | E129, E132 | +10, none | +4 | +14 | +692 | 560 | std - 1049 |
   | E | E145 | +10, none | +4 | +14 | +692 | 560 | std - 1280 |
   | F | E118, E120 (E122) | +10, +12 | +4 | +26 (+16) | +688 | 161 of 1023 | std - 921 |

     Form B has the frame's fields (zoom, correction, cell reference, areas in use) in a block of its own, which the
     exposure's first word points to. The zoom of the others lies behind that same pointer (E137 `0x50416a68`, E118
     `0x505adb85`, E145 `0x503f9bca`). The upper limit is std + 691 on every body (E144 `0x5040ae75`, E118 `0x5058e9a5`,
     E137 `0x503f1ff2`); the lower ones are at E144 `0x5040ae94`, E145 `0x503dfd8d`, E129 `0x503b787a` and E132
     `0x503bbd00`. The record's three grid pointers are at +112, on E144 and E148 at +116.
   - *The cells.* The grid is read as five planes of 32-bit words, a row padded to a multiple of 16 words with one more
     at least; the fifth is the brightness (E144 `0x5042f7e7`). A word there is 256 x log2 of the light, and BV = word -
     reference + std + correction (E144 `0x5040b32f`, E145 `0x503dfe63`, E129 `0x503b7950`). On E118, E120 and E122 it
     is the light itself: the job divides it by the reference and takes the logarithm (E118 `0x5058eb27`).
   - *Spot.* With no area in use the spot is the grid's middle 4 x 4 cells (E144 `0x5040bcb0` on, the first cell 133 at
     `0x5040bcf7`; there the four corners have the weight 0 and are left out, and from a zoom of 160 % on only the
     middle 2 x 2 count, `0x5040bce1..0x5040bd5e`, D), about 21 % of the frame's width in the lab, where E143's is 720
     of 5208 pixels. Where it is linked to the AF target: finding 222.
   - *Results (X, the 16 bodies).* A grey card at EV 5, 7 and 9 gives BV 0, 512 and 1024 in the spot, ESP, the
     centre-weighted average and the average; the test allows 8. On the linear form a later frame reads up to 3 less, so
     the lab may meter up to its limit of eight frames without the BV coming to rest. At EV 16 ESP gives 2688 and the
     others 2816, as on E143. The preset `window` at EV 12 gives ESP 1724, centre-weighted 1693 and spot 2304 on E144,
     E142, E137 and E130, the same as E143; E118 gives 1721, 1690 and 2304; E145 and E129 give 1446 in ESP and 2214 in
     spot, and 1759 with the metering at 0 (below).
   - *The TGs' metering 0 (X).* With `0x80a1` at 0 E145's plan takes the inner zone's BV (`0xc2da`) and not the
     centre-weighted one: with one value of the record changed at a time only that one moved the plan (E144: only
     `0xc0ca` did). E129 and E132 plan the window the same way. Where the firmware makes the choice is not found: the
     chooser of E143's form (`0x503f8059` on E145) gives +4, the centre-weighted BV, for 0. Whether their menu offers
     the mode is ?.
   - *The plan's BV.* It is +2 of the plan on 13 bodies and +0 on E118, E120, E122, E129, E132 and E145, by the publish
     of `0xa07a` (E143 `0x5059898a`, E118 `0x505bb7f3`, E145 `0x50404402`). The fact `ae_plan` has it as `bv`. Read at
     +2, which is Tv on E118, the loop there settled on a wrong exposure (BV 1560 for 0, X).
   - *Assumptions (S-METER's text names them; I).* The capture mode is 0, one frame of 18 rows on each body (at movie
     finding 222's). No area, no face, no correction, no smoothing, zoom 100 %. The grid lies over the frame as E143's
     does: these bodies' own tables of it are not read. The light at the target level is the scene's mid-grey. For the
     linear form the reference is 16384, the largest power of two whose cell at 1023 keeps its shifted bits in a word.
   - *Difference left.* The record's limit (`0xc4ba`) is -768 from the older job (X, the seven bodies above) and 0 from
     E143's; what writes it is not read. The grey card's plan is within 4 of the plan of `meter=ev`, whose limit is 0.
   - *Tests (X).* `test_expose.mjs --meter-old`, 23 checks: the above, a cell's two limits, the statics put back, and as
     controls twice the light (256 more) and `meter=ev`. `test.mjs` runs it on E144, E142, E137, E130, E145, E129 and
     E118; by hand it passes on the other nine too. The lab cuts the light at the sensor's full scale, 683 above a
     target of 644 and below 691, so std + 691 is reached on the TGs alone and is D elsewhere. The metering mode is set
     by the property there, not in the menu. `test_facts.mjs` has each body's values and eight refusals of a changed
     job.
   - *Open.* (At movie, and with the spot at the AF target: closed by finding 222.) The second request (kind 1); the
     areas; who fills the request on the camera; each body's own grid place; the mode chosen in the older bodies' menus.

202. **The TG bodies' accelerometer, level gauge and orientation, and a compass that shows the heading** (2026-12-26,
   `src/lab/acc.mjs`, `src/lab/tgsensors.mjs`, `test/test_tgsensors.mjs`). Finding 195 left the accelerometer of E129,
   E132 and E145 without samples: a TG-5's compass waited 160 ms for one in each run and read 13 of 100 measurements,
   E145's stored no bearing, no body had a level gauge or an orientation, and the field at the compass was a constant.

   - **The TG-5s' module** (addresses E129's, E132's are `0x24` lower here; D). The init `0x5004176f` registers pin 105
     (`0x50041ef8`) in a group on IRQ 45. The pin's interrupt (`0x50042031`) disables it and starts ACC_MAIN
     (`0x50041be9`), which reads one sample over IIC (`0x5004204e`: 6 bytes from `0xa8`, each half divided by 16, z
     negated), enables the pin again and ends. The readers register (`0x5004180a`) and take the last sample
     (`0x50041930`). Nothing sets the chip up before the first reader registers (`0x50041fce`), and the boot's
     PER_ROTATE is one for good.
   - **E145's module** (D). It is the other bodies' (4.7.3) but for the copy: `0x500418aa` asks the chip's module, which
     answers from its words at `0xa21c2410` (`0x500fafaa`), and the request's callback `0x50041a32` counts at
     `0x615a25a4` only where the status is 0. The module's reset `0x500faf50` leaves the status `0x8203`, no data.
   - **The rules.** `accelerometer` (`src/fw/facts-scan.mjs`) finds E145's form ('request') and `accelerometerPin`
     (`src/fw/facts-controls.mjs`) the TG-5s' ('pin'); the pin's record is the board fact `acc_int`. The nine bodies
     with the old form keep their facts (X). E118, E120, E122, E130 and E133 hold the TG-5s' divisor form in their init
     too (X), but register their pin in another form, which was not read; the rule gives nothing there.
   - **The samples.** E145's go into the chip module's words before each copy (S-ACCSAMPLE). On the TG-5s the chip has
     one every 10 ms and moves pin 105 (S-ACCCHIP); everything above the bus is the firmware's. PER_SLOPE and PER_ROTATE
     run on all three, before the compass as in the boot (E145 `0x50184f93`, `0x50184fa2`, `0x50184fb6`; E129
     `0x50176d9a`, `0x50176daa`, `0x50176dbe`, D).
   - **What it gives (X).** In 2 s of lab time: 200 samples read and 100 of 100 compass measurements on a TG-5, 25
     samples counted and 100 of 100 on E145. The level sample is 0, 1000, 0 by a client's own read on a TG-5 and 0,
     -16384, 0 in E145's corrected cache (`0x61abe5f6`). The gauge's getter (E129 `0x5005292b`, E132 `0x50052907`, E145
     `0x500554b3`) follows the tilt, and pictures taken at the poses 0 to 3 carry the Orientation 1, 6, 3 and 8. A
     TG-5's gauge is the mean of its last 30 samples (`0x50052c2e`, D), so a tilt there always waits 500 ms.
   - **The thermistor.** Every tenth sample ACC_MAIN asks the A/D driver for channel 9 (`0x50045368`). The driver's
     channel table is empty, since H-ADINIT runs only on E143, E146 and E147, so it logs `0x19001406` (`0x5004538d`),
     ten a second (X). It is in EXPECTED_ERRLOG for the two bodies.
   - **The heading.** The tilt input takes a heading, `tilt:roll=R[,pitch=P][,heading=H]`: the way the lens points,
     degrees from north through east. `fieldReading` makes the field at the chip of the three angles, 200 counts level
     to the north and 230 down (A-COMPASS-1). By the signs the firmware's library gets the two chips with, a positive
     roll is the left side down and a positive pitch the lens up (D).
   - **The camera's own iron.** With that field alone the bearing after the same movement was off by up to 75 degrees on
     E129 (344.5 for 270) and 6 on E145 (X). The library first multiplies each measurement by a 3 x 3 matrix, a packed
     record of 27 bytes with three check bytes (E129 `0x604a3c4f`, loaded at `0x50047747`, unpacked at `0x50178500`;
     E132 `0x604a7b1f`; E145 `0x600cfaac` at `0x50047e3e`, `0x5018639d`; D). Its diagonal on the TG-5s is 0.85, 1.22,
     1.04 (D): it undoes what the camera's iron does to the field at the chip (I). E145's task first negates X and Z by
     a table (`0x615a2764`, at `0x50047d04`, D). The compass chip now gives the field bent by the inverse of that
     matrix, read from the running firmware. That a camera's iron is exactly that inverse is part of A-COMPASS-1.
   - **The bearing (X).** After 30 s of turning about, with the firmware's own calibration, the getter gives, valid:

     | heading, roll, pitch | wanted | E145 | E129, E132 |
     |---|---|---|---|
     | 0, 0, 0 | 0 | 0.2 | 0.3 |
     | 90, 0, 0 | 90 | 90.1 | 89.8 |
     | 180, 0, 0 | 180 | 179.7 | 179.6 |
     | 270, 0, 0 | 270 | 269.6 | 270.0 |
     | 40, -15, 20 | 55 | 54.6 | 54.8 |
     | 250, 60, -35 | 190 | 190.2 | 190.0 |
     | 40, 0, 20 | 40 | 39.8 | 39.9 |
     | 40, 0, -35 | 40 | 40.1 | 40.2 |
     | 40, -90, 0 | 130 | 129.7 | 129.6 |
     | 40, 90, 0 | 310 | 309.9 | 309.8 |
     | 40, 180, 0 | 220 | 220.0 | 219.5 |

     So the bearing is the heading plus the clockwise roll: in portrait the camera shows the bearing 90 degrees away
     from the lens's. That is the firmware's arithmetic and is not corrected here. Before the camera has been turned the
     bearing is marked not valid.
   - **One measurement read twice.** The compass's start arms pin 103 a second time (E132, X). Where the first
     measurement ends in between, COMPASS_MAIN runs twice for it. The chip used to stop the session at the second read;
     it now gives the same data with the ready bit clear (I), which neither the task nor the library's unpacking tests
     (D: that looks at bit 1 of the status 1, `0x501780c5`).

   **Run.** `test_tgsensors.mjs`: units 66 of 66; `--session` 85 of 85 on E145, 90 of 90 on E129 and E132. Its controls:
   without the iron some bearing is more than 3 degrees off; no-pressinit, compass-still, acc-still, no-accinit; and
   acc-id, with which the start now blocks at the compass's init, since the first reader registers earlier and leaves
   the bus held. `test_acc.mjs --session` 12 of 12 and `test_orient.mjs --session` 5 of 5 on the three, each with a
   `--rotate off` control. `test_facts.mjs`. `modelcheck.mjs --no-port` passes on the three.

   **Golden.** No session of golden.json is one of these bodies'.

   **Open:** the thermistor's channel on the TG-5s (H-ADINIT there); Level Adjust on the three, whose menu path is not
   the other bodies' (the three known key sequences did not reach it, X); the accelerometer of E118, E120, E122, E130
   and E133; the magnet's offset, 0 here; the lens NAND and other rows of finding 195's Open.

203. **A movie on the 16 older bodies: the recording byte, the time code, the .MOV file** (2026-12-26). Until now a
   recording there (S-RELSEQ's, S-MOVLEFT; `docs/hle-gaps/4.3.md` 4.3.77) counted its seconds with the recording byte at
   1, a value taken from the order of the handlers. The time code stood, and nothing was left on the card: the next
   still took the movie's number and the time left did not fall. The 16 are the bodies of the fact movie_second: E144,
   E148, E139, E134, E137, E142, E140, E125, E145, E133, E130, E129, E132, E118, E120 and E122. Addresses are E144's and
   tagged D unless said.

   - **The recording byte** (movie_second's new field `run`). The recorder calls the setter `0x503281b5` with a constant
     when the encoder's start (its note 2) comes with status 0: 3 (`0x503387d5`). It is 3 on E144, E148, E139, E134,
     E137, E142, E140, E130 and E133, and 2 on E125, E145, E129, E132 and the E118 family (E118 `0x50547e14`). 1 is the
     recorder's error (`0x5033d12b`), 0 the end. The setter writes the next request's byte, one above the context's, and
     each frame copies it (`0x50328a8c`); the E118 family's writes the byte itself (E118 `0x50535bbf`).
   - **The time code** (facts movie_second_timecode and movie_second_rate). The movie module has the three functions
     4.3.82 describes on E143, here found by their trace strings' one user: begin (`0x50327b3f`, `*RS`) puts the setting
     884's time code, or the clock's, into the raw count at the movie context's +32; update (`0x50327a4b`, `*CT`) turns
     the count into seconds (+24) and a frame (+28); end (`0x50327bda`, `*RE`) keeps the last picture's count plus one
     in 884. A picture counts one, at the rate codes 50 and 60 every second one does. Eleven bodies have them. On E129,
     E130, E132, E133 and E145 these three strings have no user and the picture function's two (`*E0`, `*EI`) are not in
     the image, so they run no time code.
   - **Drop frame.** The setting 61953 is 1 for drop frame and 2 for every number, as E143's: `0x5032d754` gives the
     library its mode 2 for the value 1, and that mode counts 17982 pictures in ten minutes (`0x503ea82a`). It is 1 on a
     blank store on all 16 (X).
   - **The rate.** The movie mode is the setting 61473; by the mode, 61537 is its rate code and 61489 its picture size.
     The code 24 is 24.00 a second at 4096 x 2160 alone on twelve bodies, always on E148 (code 23 is 23.976) and never
     on the E118 family (`0x5032655d`). A slow or quick movie has a speed other than 100 in 61554, on E148 a recorded
     rate in 27682.
   - **The recorder's file** (fact movie_second_file). The steps are 4.3.81's with other code. The opening `0x503e747f`
     takes the path (d0), the file's index (d1) and the name's buffer (a0), has the file module open the next DCF
     number's fnode (code 58) and gives the name. The completion fills the fnode from the file (`0x5066c315`), sets its
     kind to 4 and registers it (code 51 at `0x503e6ae1`). A cancelled recording's file is removed (`0x5068a8e6`) and
     its fnode cancelled (code 56). The opening has three forms, by the index's bound and the bytes per path: 200 and
     12800 (E144, E148), 13 and 832, 5 and 320 (the E118 family, which has no byte for the drive).
   - **No least length.** E143 drops a recording below a table's count of frames. These bodies take a stop from the
     first picture on, and the completion drops only a file with nothing but its header (`0x503e88da`).
   - **AVM_FILE is not started in the lab (X).** The task that makes these steps on the camera is DORMANT 1.5 s after
     the start: E144's task 75 (`0x503e64f8`), E142's 74 (`0x503b5597`), E130's 74 (`0x503cb12d`), E118's 78
     (`0x50466181`). A command posted to its queue would wait for nobody, so the steps are called directly.

   **The lab.** S-MOVLEFT writes the body's own `run`. While recording it calls begin, update and end natively, with the
   pictures counted by lab time at the mode's rate. S-MOVFILE now runs on the 16: after S-RELSEQ's stop it makes the
   file with the body's own opening, fill, kind and registration (`src/lab/camapp.mjs` movfile_start, _stop and _run,
   `src/lab/storage.mjs` write_movie). The content is 4.3.81's: S-SCENE's frame at the start (A-MOVPIC) at the mode's
   size, as many pictures as were counted, the time code from the movie module's raw count, and a silence for the sound,
   since these bodies run no audio driver in the lab (since finding 205 the sound input's source). Assumed (I): the file
   of the five bodies without a time code starts at 0. A slow or quick movie gets no time code and no file, and the log
   says so.

   **What the screens show (X).** E144, E148, E139, E134 and E125 redraw `TC` with the counter; E144's high speed mode
   (movie mode 0) shows none. E137 and the E118 family draw `TC 00:00:00` and leave it there, as they draw no counter.
   At P their GUI does not ask the movie time query at all. At the dial's Movie E118's asks 22 times in 2 s and gets the
   right seconds (read at `0x502b89c5`: 0, 1, 2, 3), but repaints nothing. E142 and E140 draw no time code.

   **PLAY after a movie (X).** Until finding 206 the stand-in for the play module had no view of a movie. The
   application adds up the image counts of nine kinds: 1, 2, 3, 5, 9, 8 and 14 for pictures, 4 and 10 for movies (D, the
   same calls on all 19 bodies). The count is the firmware's, and since finding 206 PLAY lists the pictures and the
   movies by the kind in their database entry: 1 a .JPG, also with its .ORF, 3 an .ORF alone (X; 4 is a .MOV, and 6 an
   .AVI on E118). The database's index runs over all its entries, movies too (the DCF process's command 5 takes 1 to the
   total, E143 `0x5087c0e0..0x5087c0ec`, D), and the erase, Protect, Share Order and Rotate use the picture's own. A
   .JPG and a .MOV of one number are not in the database at all (X).

   **Power off while recording (X).** On E144 the movie is on the card after the restart and the next still has the next
   number. On E118 there is no file and the next still takes 0001: the lab follows no supply cut there.

   **Run (X).** `test_facts.mjs` pins the four facts on every body, with refusals of changed code. `test_movieid.mjs
   counter` on the 16: the byte is 3 or 2 while recording and 0 after. `test_movieid.mjs timecode` on the eleven: the
   count goes with the pictures, the seconds and the frame are drop frame's, the stop keeps the next one, the next REC
   goes on from it, and at the minute the frames 0 and 1 are left out; on the five that redraw it the line changes with
   the counter, and under `no-movtimecode` it stands while the counter goes on. `test_movfile.mjs old` on the 16: REC, 3
   s, REC leaves `P1010001.MOV`, read back by the independent reader; the body's own movie parser (E144 `0x503e8b36`,
   E142 `0x503b7bc1`, E130 `0x503cd7de`, E118 `0x504688d7`) answers 0 and reads its rate, pictures, sound rate and the
   model name; the time left falls below the standby's within a few movies; a write that falls short leaves no file; the
   next still has the next number. Under `no-movfile` (E144, E142, E130, E118) there is no file, the time left stays and
   the still is `P1010001.JPG`. The time left is tested on a 4 GiB card: on the default 8 GiB one six bodies answer 1740
   s, 29 minutes, whatever the movies take (X; that this is the firmware's longest movie is I). `test_playmixed.mjs` on
   the 16: a movie before and between stills, PLAY and the erase of both (since finding 206 the movies are listed);
   cards with an .ORF alone, a RAW and JPEG pair and a foreign .MOV on E144, E118, E142 and E143 (control camapp 1); the
   control `play-counts-movies` on E144. `test_movfile.mjs film` on E144, E148 and E118: the rate code 24 in the file at
   1920 x 1080 and 4096 x 2160. `test_movieid.mjs timecode` also checks that the last update and the end run with the
   recording byte set.

   **Golden.** Not run. No move is expected: `golden.json`'s sessions run on E143, which keeps its own facts and path,
   as E146 and E147 do. A session that records on one of the 16 changes: a file on the card, the next still's number,
   the time code, S-MOVFILE and A-MOVPIC in the stand-ins list, and S-MOVLEFT there from the start of the recording.

   **Open:** the counter and the time code that E137 and the E118 family do not repaint (narrowed on E118, finding 205);
   a slow or quick movie's rates, so its file; the recorder's sound (the sound input's since finding 205); AVM_FILE by
   its own messages and the recorder on CPU 2, which need the movie recorder's start.

204. **The SCPU's events and alarms, and the one-slot image engine, before the OM-1** (2026-12-26, `src/dev/scpu.mjs`,
   `src/fw/facts-controls.mjs` `scpuPort`, `src/dev/fenykl/device.mjs`; D unless tagged, addresses E122's). The sixteen
   bodies before the OM-1 kept the SCPU interface's event and alarm words as storage: the lab pushed UI_IN's group 0
   itself (S-KEYBITS), and an alarm never came. E122's image engine had no device.

   - **The words.** E143's, five ports in place of seven, at other offsets:

     | | E143, E146, E147 | the sixteen |
     |---|---|---|
     | event word | `+0x98`, 7 bits | `+0x50`, 5 bits |
     | port words, level in bit 31 | `+0xa0`..`+0xb8` | `+0x58`..`+0x68` |
     | alarm A, B: compare, count, control, done | `+0xbc`.., `+0xcc`.. | `+0x6c`.., `+0x7c`.. |
     | alarm status | `+0x94` | `+0x4c` |
     | IRQ of the events, of the alarms | 320, 321 | 117, 118 (E118, E120, E122); 166, 167 (the E144 family) |

     The SCPU init attaches both at level 5 (`0x5005c319`, `0x5005c32a`; X on the sixteen, the rule).
   - **The events.** IRQ 117's handler `0x5005c6b0` reads the event word, keeps the byte at `0xa1c38acc`, writes it back
     and calls the registered callbacks. UI_IN's (`0x5017afd6`) pushes the port byte (`0x5005c41c`) as group 0. The
     table of callbacks holds three; E130 and E133 have one word in its place.
   - **The rule `scpuPort`** reads the four addresses the lab needs (handler, registration, callback, the old state's
     init) from the port reader's form. X on the 19 images: one answer each, and on E143, E146 and E147 the values
     models.mjs has by hand. It refuses an image without the attach or the reader, or with two readers.
   - **The alarms.** The set `0x5005c4e5`, the start `0x5005c56f` and the stop `0x5005c61b` are E143's. The handler
     `0x5005c6f2` differs: it takes a channel by its done word alone and clears control bit 1 only (`and -3`,
     `0x5005c736`, `0x5005c79b`), where E143's clears bits 1 and 0. So a channel whose alarm is over rests at control 1,
     and the next start writes 3 over 1. E148's clears both (`0x50048baa`); the other fifteen have E122's mask (X, the
     rule's test). That a channel at control 1 with its alarm over does not run on is I: its done word would be set
     again. The start with argument 0 (one caller, the power-off with a delay, `0x500558e3`) of such a channel is
     refused: ?.
   - **The body expander's callback (E144, E148).** Its driver (`0x5004d848`, E148 `0x5004e5a0`) registers a callback of
     its own (`0x5004d87b`, `0x5004e5ad`) for port 2, its chip's interrupt line, which it takes while the line is low.
     The lab's chip raises no interrupt, so the port stands high, and the registration is accepted there alone.
   - **In play (X).** All sixteen bodies start. S1 pressed and released posts `0x0100` and `0x10100` on each; on E129,
     E132 and E145 S1 is no key of group 0 and stays S-KEYBITS'. On E122 and E144 each is one interrupt, the event byte
     2, UI_IN's callback from the handler and one code. A 1 s alarm through the firmware's own set and start gives
     nothing at 0.9 s and one interrupt at 1.1 s, with control 1 left, and a second one starts from there. H-SCPUIRQ,
     H-UIINPORT and H-SCPUPORT hold on every body.
   - **The image engine of E122, E118 and E120** is E137's kind (`docs/image-engine.md`) with one slot and IRQ 106,
     attached at level 4 (`0x504786e4`). The copy, program 16, is E137's job 8 and here job 15: a job's number is its
     program's less 1. `host/dspjob.mjs` runs it through the firmware's wrapper `0x50478823`, setter `0x50479112`, start
     `0x504791ff` and handler `0x50478a08`: 64 KiB copied on all three bodies (X), once with the CPU taking the
     interrupt and once with the handler called.
   - **What the device assumes there (I).** The end, bit 5 of `0x9d200000`, is cleared by writing it as 1: the finisher
     (`0x5047919d`) and the start write back the word they read, and were it kept, the second start would interrupt
     before its run (X). The interrupt needs bit 10, which the start sets and the finisher clears first. The stop is
     answered in `0x9d800008` bit 1 at once.

   **Run (X).** `test/test_scpuold.mjs`: units 123 of 123 on E122's, E144's and E139's boards, `--images` 38 of 38,
   `--session` 16 of 16 on E122 and on E144; controls: a channel set and not started, the mutant `no-scpuport` (the same
   codes, no interrupt, the event byte untouched), three damaged images. `test/test_fenykl.mjs`: the device 8 of 8,
   `--copy` 14 of 14 on E122 and E120, 19 of 19 on E118; controls: length 0 writes nothing, a job without its program is
   refused with no interrupt; E137's `--jobs` 6 of 6. `test_scpu.mjs --session` on E143, E139 and E134,
   `test_standby.mjs` on E144 and E148, `test_verdicts.mjs restart` on both, `reset` on E118, `nmi` on E144 and
   `blocked` on E140 pass.

   **Golden.** Not run. No move expected on E143, E146 and E147: the device's new branch is behind `timers.rest`, which
   their board does not set (I). On the older bodies group 0 decodes nothing at the bring-up now and takes its
   interrupt, so a digest of a session there can move.

   **Open:**
   - The latch word `+0x54` (E143's `+0x9c`), a bit per port that the firmware reads (`0x5005c4d3`, `0x50187921`) and
     clears with 31: which edge sets a bit is ?, so it stays storage.
   - Interval Shooting on the sixteen, which can now get its alarms, was not tried. Nor was the power-off with a delay.
   - The callbacks other drivers register on E125, E137 and E145 (`0x5004ed6d`, `0x5004a034`, `0x5004c8a0`) belong to
     drivers the lab does not start: one that did would stop the session by name.
   - No session reaches the engine by itself: the submit hands the job to CPU 1, which the lab does not run on this
     family. The handler's word to CPU 1 stays in its queue. Programs 7, 13, 15 and 17 were not run.
   - An unaligned destination of the copy ends in a word the port does not know; the test holds it so.
   - Of the other thirteen older bodies E137 has an entry; the twelve left have the copy's setter too (X, a byte search;
     E144 `0x50308435`) and no entry yet.

205. **The sound of a movie on the 16 older bodies** (2026-12-27). Finding 203 gave them a .MOV with a silent track: the
   bodies before the OM-1 do not run their audio driver in the lab. The track is the sound input's source now. Addresses
   are E142's and tagged D unless said.

   - **The sound's record.** The movie module fills the recorder's request for the sound (AUD_EXEC's command 130) in its
     own context: the rate at +24, two channels at +28, the bits at +30 and a mute flag at +32 (`0x502e6411` to
     `0x502e645a`). All 16 ask for 48 kHz and 16 bits. E144, E148, E139, E134, E137, E142 and E140 also have 96 kHz and
     24 bits.
   - **Its switch.** The property 35729 (MODE_MOVIE_RECORD_SOUND) is read as the recording starts (`0x502e67fb`). At 1
     the mute flag is 0, else 1 (`0x502e6447`). A blank store has it at 1 on all 16 (X).
   - **The port.** The driver is E143's in structure (its commands 130 to 135, its trace strings). The audio port has
     E143's registers at another base: `0x9bf00000` on all 16, where E143 has `0x9b700000`. Its receive start is
     `0x5073e475`. `0x9b700000` and `0x9bb00000` are other devices there.
   - **The codec.** E144, E148, E139, E134 and E137 have the WM8962 map's reset table, as E143 has (`soundIcReset`). The
     other eleven have no such table. E142 writes the input volume to registers 40 and 41 (`0x50744b15` to
     `0x50744b2b`), where E143 writes 0 and 1, so its part is another one (I: the WM8946 the firmware's strings name).
   - **The level.** The driver takes the built-in microphone's gain from two tables, the settings 14353 (left) and 14369
     (right) at the recording level + 10 (`0x5074495c`), one code of the input PGA for each level. A code is 0.75 dB
     (the driver's divisor, `0x50744f45`). From level 0 the codes of -10 and +10 are -30 and +7.5 dB on E144, E148,
     E139, E134, E137 and E125, and -15 and +7.5 dB on the other ten (X). The level is the property 60665, row 0. The
     menu's Recording Volume writes it (X on E142, E145 and E139, by the menu's keys and by the setting). With a plug in
     the microphone jack the driver takes the jack's tables instead (`0x50744a21`).

   **The lab.** The rule `movieSound` (`src/fw/facts-audio.mjs`) finds these four places in the image as it runs, and
   answers nothing where one is missing. On a body with an answer the sound input (S-SOUNDIN: the page's Sound input,
   the token `sound:`) is taken for a movie's file alone. At the stop the track is the input's source over the whole
   recording, in the body's format. 96 kHz needs MODE_AUDIO_QUALITY (7521) at 1, which is read on E144, E148, E139, E134
   and E137; on E142 and E140 the choice comes with the request and is not read, so their file stays at 48 kHz. The
   recording level's gain is applied from the body's own tables (A-SOUNDIN-3), and not with a plug in the microphone
   jack (A-SOUNDIN-1). The track is a silence without an input or with MODE_MOVIE_RECORD_SOUND off. A body without the
   path refuses the input by name and keeps the silence; none of the 16 is such a body. No audio driver runs, so no
   meter on the camera's screen moves. With `--audio on` (E134, E137, E139, E144, E148) the driver runs, but its port
   records nothing in a movie (X), and the track is made the same way (`docs/hle-gaps/4.5.md` 4.5.11).

   **The time code that stands (finding 203's open point), narrowed.** On E118 the screen's time code is one of 114
   items filled in a row (`0x50c7f481` to `0x50c7f4c6`, D). Its fill is `0x50c82235`, which asks the movie time query
   and takes the hours, minutes and seconds (`0x50c822aa`, D). With REC at the dial's Movie that fill ran once in the
   first 2.6 s (X). Of the 32 other queries 30 came from two items that run again and again (`0x50c85873`, `0x50c83974`,
   X). The first uses only the query's first word, the recording state; the second branches on that word too, and no
   read of the time was seen in it (D). So E118 asks for the time but draws it only when the whole screen is filled.
   What fills it again on a camera is ?. At the dial's Movie E137's screen did not change in a second of recording
   either (X; its queries were not watched).

   **Run (X).** `test_movfile.mjs oldsound` on each of the 16: every sample of the track is the tone's own at its lab
   time within the rounding (0.6 of a step at 16 bits, 40 at 24), at level 0, at -10 and +10, clipped past full scale,
   with a plug in the microphone jack where the body's tables have one, and at 96 kHz on the five. The controls are
   silent: before the input, with MODE_MOVIE_RECORD_SOUND off, and after `sound:off`. With the path taken out of the
   image the input is refused by name. `test_movfile.mjs old` also checks the rule's places on the body and that a
   missing part gives no answer and a doubled one is refused.

   **Golden.** Not run. No move is expected: its sessions run on E143, whose path is unchanged, and a session on the 16
   makes the same calls as before until a sound input comes.

   **Open:** the level tables' effect on another gain of the IC (only the PGA's is read); the format's choice on E142
   and E140; the microphone jack's gain; the audio driver itself on the 16 (their meters and sound memos), which needs
   the port at `0x9bf00000` (the operation sounds of five bodies: `docs/hle-gaps/4.5.md` 4.5.11); what redraws the time
   code of E137 and the E118 family.

206. **Play Movie on the 16 older bodies** (2026-12-27, S-MOVPLAY: `src/lab/playmovie.mjs`, `src/lab/camapp.mjs`
   `movie_info`, `movie_start`, `movie_run`; `src/fw/facts-play.mjs` `movieInfoLayout`; D unless tagged). Since finding
   203 these bodies record a .MOV file. PLAY did not show it: S-PLAYSEQ passed movies over, and a card with movies alone
   gave No Picture.

   **Why not natively.** The 16 have the movie player and the decoder's driver, but the lab cannot run them there.
   - The decoder is at the same place. The 16 images hold absolute addresses in the block at `0x99400000` with the
     offsets of E143's rule `vdec`: `0x994000e4`, `0x99404004`, `0x99408004`, `0x99408010`, `0x9940801c` (X, a byte
     count in the images). E143, E146 and E147 address it by base and offset instead. The 13 bodies outside the E118
     family name the driver's sources in their images (`CAvpiVdeH264Driver.cpp`, `CAvpiVdeH264BacdDecode.cpp`). Whether
     S-VDEC's answers fit them was not tried; the interrupt numbers were not read.
   - The player's tasks are split between the cores as on E143. On E144 MOVP_MAIN, MOVP_VIDEO and MOVP_AUDIO
     (`0x5019028c..0x501902dc`, ids 0x4f to 0x51) and AVM_FILE (`0x501903dd`, 0x4b) are CPU 0's. AVM_COM, AVM_P1V,
     AVM_P1A, AVM_P2V, AVM_P2A, AVM_FM, AVM_SCA, AVM_AVB and AVM_MP4 (`0x501903f8..0x5019051c`, ids 0x1009 to 0x100e,
     0x1043, 0x1045, 0x1048) are CPU 1's. E145 (`0x5018559b..`), E139 (`0x50190e29..`) and E118 (`0x5017722b..`) have
     the same split. No older body has a native CPU 1 in the lab, and the play module that asks the player ran natively
     on none of them (since finding 213 it does on 13 under camapp 3; movies were not tried there).

   **What the GUI asks.** The player's callers are the same code on the 19 bodies, so the lab answers where the play
   module would. The requests, X on E143's native module with a movie of the lab's own, 75 pictures at 25 a second:
   - PLAY sends getMovieInfo (sync 4). OK opens the wizard. OK on Play Movie sends PlyMov::play (async 101, E143
     `0x50ad5df8`, E144 `0x50854f21`).
   - The module calls the request's notify with a CBS id as the stack argument and the player's state as the data. First
     kind 3 with 86, CBS_START_PLAY_MOVIE. Then kind 3 with 1 at each second, at each time code of the file and at the
     picture behind it, and at the end (`docs/hle-gaps/4.8.md` 4.8.61). Last kind 2 with 23, CBS_END_PLAY_MOVIE. The
     state: +8 the whole seconds of the length, +12 the seconds played, +16 the length and +20 the position in 1/600 s,
     +28 the time code where the file has one at that picture, +36 its kind.
   - On the end the GUI sends sync 260 and startSingleFrame (8), and is back at the movie's view. MENU in a movie sends
     260 at once (X, E144).
   - The callback (E143 `0x50ad604e`) compares the same ids on the 19 bodies, 86, 81, 91, 85, 23, 54, 57, 56 (X, the
     compares after its converter's call: E144 `0x508551b0`, E145 `0x506c1dde`, E118 `0x506c035b`). The state's
     converter reads the same offsets (E143 `0x50ad4cd3`, E144 `0x50853e64`, E118 `0x506bf144`). Before the OM-3 the
     time code's kind is a byte, which it turns round: 1 to 2, 2 to 1 (E144 `0x50853ecf..0x50853eea`). The GUI's 1 is
     drop frame, 2 not (X, "DF" and "NDF" on E144).
   - getMovieInfo's record has one converter on each body, behind the one sender of request 4 (E143 `0x50ace0cf` ->
     `0x50acc102`, E144 `0x5084dae3` -> `0x5084c104`, E118 `0x506b9b6b` -> `0x506b856b`). It traces each field by its
     name. Up to +80 the records are alike. Later fields moved, which the rule reads:

     | | time code | image type | size, length |
     |---|---|---|---|
     | E143, E146, E147, E148 | 760, its kind a u32 | 732 | 788, 800 |
     | E144 | 760, its kind a byte | 732 | 780, 796 |
     | E139 | 760, byte | 732 | none |
     | E134, E125, E145, E129, E132 | 764, byte | 732 | none |
     | E137, E142, E140, E133, E130, E118, E120, E122 | 752, byte | 720 | none |

   - The image type of a movie is 3840: the component's table gives it for the media API's file type 4 (E144
     `0x509c5f92`, E145 `0x5082424e`; the same table on the 16 bodies whose getImageType asks the component). The E118
     family asks its play module; that it gives the same is I.

   **The lab.** With S-PLAYSEQ a .MOV is now one of the card's files, with its index in the DCF database, in the single
   view, the index view (X, E144: by hand) and the erase. S-PLAYVIEW shows the small picture of the file's vendor data,
   as E143's module does (4.8.46), and the record is the file's: date, size, rate, time code, and on E144 and E148 bytes
   and length, which their view draws. Play Movie reads the file from the card by the format's public definition and
   decodes its pictures with `src/dev/h264.mjs`, the form of the lab's own files (I_PCM, Intra_16x16 and skipped
   macroblocks). They go onto the live view's plane at the file's rate by lab time, and the notify gives the states
   above. MENU ends it. That the other bodies' modules send the same states at the same times is I, from the callback
   that takes them. canReserveWiFiTransfer (460) answers 0 for a movie: its component asks for the file types 1, 3 and
   5.

   Limits. The exposure fields of the record stay 0 (E143's module gave 2 for the metering and for the quality, X). The
   date is the file's own (`mvhd`), where E143's module gave 0 (X). A file of another form, as a camera's own, shows its
   view where it has the vendor data's picture, else grey with the reason in the status; Play Movie on it stops the
   session as `S-MOVPLAY: <file>: picture 1: <reason>`. A play from another position than the start is refused by name
   too. Pause, steps, searches, volume and sound: `docs/hle-gaps/4.8.md` 4.8.61.

   **Run (X).** `test_playoldmovie.mjs session` on the 16, 14 of 14 on each: REC, 2 s, REC, PLAY shows the view with the
   file's small picture; OK, OK plays it. The plane gets each new picture of the file, one at each of its sync samples
   (`docs/hle-gaps/4.8.md` 4.8.58), once and sample for sample (`refs/mov.mjs`), the end comes after the pictures' own
   time, the GUI goes through ID_ST_PLAY_MOVIE back to ID_ST_DISP_SIMPLE_MOVIE; a second time the same; MENU in a movie
   ends it with nothing drawn over the view. The same on E143 with control camapp 1 and a file put on the card.
   `refusal` on E144: a High profile movie shows its view, and Play Movie stops by name. `units`: the reader against the
   independent one, the states against E143's byte for byte, the layout on the 19 bodies, each with its controls.
   `test_playmixed.mjs mixed` on the 16, `foreign` on E144, E118, E142 and E143, `control` on E144; `test_moviestop.mjs`
   on E133 and E145.

   **Golden.** Not run. No move is expected: its sessions are E143's with the native play module. A session on one of
   the 16 that goes to playback with a movie on the card changes: the movie is listed, the view and the stand-ins list
   (S-MOVPLAY) with it, and `movies_hidden` is gone from the status (`movie_play` is new).

   **Open:** a camera's own stream (High profile, CABAC); the native player, which needs CPU 1 there; Rotate and the
   edits of a movie.

207. **HDR bracketing and Focus BKT before the OM-1, and which body has which bracket** (2026-12-27,
   `src/lab/camapp.mjs` S-AEBKT and S-RELSEQ, `src/lab/drive.mjs`, `src/lab/focusbkt.mjs`, `src/fw/facts-focus.mjs`; X
   unless tagged). Every bracket but the AE, WB and ISO ones stopped by name on the 16 older bodies (findings 185 and
   199). An HDR bracketing takes its 3, 5 or 7 files now on the nine bodies that have one, and Focus BKT its files on
   E144 and E148. The others still stopped by name (HDR1, HDR2, the ART bracket and Multiple Exposure until finding
   219).
   *Which body has which.* The descriptor DB does not tell: all 16 have the settings of every bracket and of Multiple
   Exposure with the same values (D). The table is from the menu's rows, the titles at the dial's AP, and what the
   application does when the setting is written.

   | Bodies | HDR | Focus BKT | Multiple Exposure | ART and FL brackets |
   |---|---|---|---|---|
   | E118, E120, E122, E125, E134, E137, E139, E144 | menu row HDR: HDR1, HDR2 and the bracketings | in Bracketing (I) | menu row | in Bracketing (I) |
   | E148 | the same by the setting; its menu was not walked | by the setting | by the setting's sign (4.3.83) | ? |
   | E130, E133, E140, E142 | AP, "HDR": HDR1 alone | AP, "Focus Bracketing" | AP (E140 and E142: a menu row too) | none seen |
   | E129, E145 | no row seen | menu row Focus BKT | no row seen | no row seen |
   | E132 | no row seen | ? (the menu's walk did not reach it) | no row seen | no row seen |

   (I): the bracket menu's own list of rows (MODE_BRACKET_MENU_DIRECT_CURSOR: AE, WB A-B, WB G-M, FL, ISO, ART, Focus)
   is on all 16 (D); its page was not opened row by row.
   *HDR bracketing, the settings.* MODE_BRACKET_HDR's records are {frames, step, kind}: 25, 26 and 27 are 3, 5 and 7
   frames of 2 EV, 28 and 29 are 3 and 5 of 3 EV, all of kind 3; 30 and 31 are HDR1 and HDR2, four frames of kind 1 and
   2. MODE_AUTOBKT holds each under the same value as {frames, step, 4, kind} (D, the 15 bodies with it).
   - On E118, E120, E122, E125, E134, E137, E139 and E144 the application puts the value in MODE_AUTOBKT and the drive
     at 1, whatever the bracket menu's switch. E148 has no MODE_AUTOBKT and puts the drive at 32.
   - On E130, E133, E140 and E142 writing MODE_BRACKET_HDR changes nothing. AP's HDR sets MODE_AUTOBKT to 30, HDR1, with
     MODE_BRACKET_HDR left at 0. No bracketing was found there.
   - On E129, E132 and E145 writing it changes nothing, and under camapp 3 the application asks for one picture.
   *HDR bracketing, the frames.* The plan and TAKE's next-frame function take the kind 4 with the AE bracket's count,
   step and place (E144 `0x50440b29..0x50440b31`, `0x504415ec..0x504415f2`), and the kind 3 with the AE bracket's EV
   function `0x5043ae7d` (`0x50441db5`, `0x50442cfe`); HDR1 and HDR2 have another (D). E148 keeps the place in a
   property of its own, 37489 (`0x5044888c`; E143 `0x505997a6`, D). So S-AEBKT carries it: it counts the place up after
   each picture. The order is the AE bracket's: 0, -2, +2 EV; 0, -4, -2, +2, +4; 0, -6, -4, -2, +2, +4, +6. One press
   takes all the frames, as E143's own sequence does with S2 held 120 ms. S2 held on takes no more. Under camapp 3 the
   application asks for the further frames itself, and S-TAKEPIC's series takes them (E125, E134, E137, E139, E144 and
   E148), with S2 down 60 ms or 1.5 s.
   *HDR1 and HDR2* merge their frames into one file and stop by those names, also where AP set HDR1. (Until finding
   219.)
   *Focus BKT, the settings.* With the bracket menu's switch and MODE_BRACKET_MF_ONOFF on, E144's application copies the
   number of shots (property 36274, 99 at first) to MODE_BRACKET_MF (38626), puts the drive at 31 and the AE bracket
   out. E148's puts the drive at 32. The AF library's plan reads MODE_BRACKET_MF on E144 (`0x506b4ed4`) and the switch
   on E148 (`0x506b3fdf`; D).
   *Focus BKT, the lens.* The library's functions are E143's (hle-gaps/4.4.md 4.4.15), in the same order:

   | | E143 | E144 | E148 |
   |---|---|---|---|
   | begin (keeps the zoom step) | `0x508c23be` | `0x506b4e4e` | `0x506b3fa0` |
   | reset | `0x508c23dd` | `0x506b4e6d` | `0x506b3fbf` |
   | plan | `0x508c23f9` | `0x506b4e89` | `0x506b3fdb` |
   | target of the next frame | `0x508c20b9` | `0x506b4b49` | `0x506b3c9b` |
   | end test | `0x508c21d7` | `0x506b4c67` | `0x506b3db9` |
   | the lens back | `0x508c233b` | `0x506b4dcb` | `0x506b3f1d` |
   | the lens driver's aperture module | `0x506ee09e` | `0x5058210c` | `0x50589d3c` |

   The rule `focusSeries` finds the six by their state words. It finds them once on E125, E134, E137, E139, E140, E142,
   E143, E144, E146, E147 and E148 as well, and not on E118, E120, E122, E129, E130, E132, E133 and E145.
   *The change.* S-RELSEQ makes these calls where TAKE_MAIN, TAKE_FOCUS and cam.c's still sequence make them on a
   camera: begin, reset, the lens stopped down and the plan at the first frame; target, stop-down and end test at each
   further one; the lens back after the last. The plan comes after the first stop-down, since it reads the lens's
   present f-number: before it the first series had a step of 5 in place of 40. S-LENSMCU answers the frames, and the
   scene's focus moves with the lens.
   *Result.* A chart at 3 m, 25 mm, F5.6, focus differential 5, four shots: the lens stands at 210, 170, 130 and 90 and
   goes back to 210, on E144 and E148, so the files are focused at 3.00, 3.70, 4.83 and 6.97 m. E143 gives the same
   first three (4.4.15). A second press does the same. In the static scene the series reaches the far end and stops with
   fewer files than asked, as on E143. One press of 60 ms takes the series, as on E143.
   *Beside it.* With the bracket menu's switch on and no AE bracket, S-AEBKT took value 0's record, which has no frames,
   for a bracket. It wrote the kind 1 with 0 frames, MODE_AUTOBKT then read 29, and the release stopped by name (E144).
   Focus BKT leaves the settings so when it goes off. It is no bracket now.
   *What stops by name.* Focus BKT with a charge time (property 62274: TAKE's wait before each frame), and with S-LENS,
   which has no focus group; Focus Stacking; the FL bracket. (HDR1, HDR2, the ART bracket and Multiple Exposure: until
   finding 219. Focus BKT under camapp 3: until finding 215.) Of the 16 only E144 and E148 run the lens natively by
   default; six more do with `OM_EMU_LENS=native` (finding 220). E130, E133, E140 and E142 say so themselves: AP's Focus
   Bracketing answers "This lens is not supported" or "This function requires a compatible lens". With the native lens
   E140 and E142 take it (finding 220).
   *Run.* `emu/test/test_hdrbkt_old.mjs`: units 7/7; sessions 21/21 on E144, E148, E125, E134, E137 and E139, 18/18 on
   E118, E120 and E122, 2/2 on E130, E133, E140 and E142 (both stops), 1/1 on E129, E132 and E145. Control: the mutant
   no-aebkt takes the frames at one exposure. `emu/test/test_focusbkt_old.mjs`: units 8/8; sessions 16/16 on E144 and
   E148, 2/2 on E125 (the stop). Control: a lens that does not move stops the series at its second picture.
   `bin/test.mjs` runs the first on E144, E148, E118 and E130 and the second on E144, E148 and E125.
   **Golden.** No session is expected to move: golden.json is E143's, whose default session does not use S-RELSEQ. Not
   run. Five settings more are looked up at each S2 under camapp 1, so such a session may shift by some microseconds.
   **Open.**
   - (HDR1, HDR2, the ART bracket and Multiple Exposure: closed by finding 219.)
   - (Focus BKT on E125, E134, E137, E139, E140 and E142: closed by finding 220, with `OM_EMU_LENS=native`.)
   - Focus BKT's charge time. (Under camapp 3: finding 215.)
   - What the settings of HDR do on the TG bodies, and E148's and E132's menus.

208. **LIVE TIME and LIVE COMP on the 16 bodies of control camapp 1** (2026-12-27, `src/lab/liveshot.mjs`,
   `src/fw/facts-live.mjs`, `src/lab/drive.mjs` `openExposure`; X unless tagged, addresses E143's unless a body is
   named). BULB worked there since 4.3.83; a release at LIVE TIME or LIVE COMP ended the session by name. LIVE TIME now
   gives its picture. LIVE COMP is prepared, takes its first frame and stops by name after it (until finding 217, which
   writes its file).

   - **Which settings make one (D).** Not MODE_SHUTTER (setting 4) alone. The application's tests ask MODE_EXPOSE
     (setting 24 on the 19 bodies, X) too:

     | | E143 | E130 | E145 |
     |---|---|---|---|
     | test for BULB | `0x50ab5d47` | `0x506ec7a6`, table `0x5070d30e` | `0x506a3c3b` |
     | test for LIVE TIME, then LIVE COMP | `0x50ab5da4`, `0x50ab5dfd` | `0x506ec7fa` | `0x506a3c8f` |
     | LIVE TIME | 6 with 32767 | the same, or 210 | 6 with 32767 |
     | LIVE COMP | 6 with -32767 | the same, or 204 or 209 | 200 |

     6 is M and the dial's B, 209 and 210 are the dial's AP, 200 is a scene mode; 58 is BULB. At 200, 209 and 210 the
     lab had not refused the release: it took an ordinary picture. `openExposure` holds the values of all three bodies
     together; the tests of the other bodies were not read, their sessions agree.
   - **And what else they ask (D).** BULB and LIVE TIME want the setting 433 not 0 (`0x50ab5d76`, `0x50ab5dd1`; 434 on
     E130 and E145) and no other use of the exposure (function state 3, `0x50ab5801`). LIVE COMP asks MODE_NR (setting
     35, `0x50ab5e0a`; E130 `0x506ec869`, E145 `0x506a3ce4`): at 0, noise reduction off, it is held open at once, and
     otherwise only in the prepared state. That form stands once on each of the 19 bodies. So with noise reduction off
     the first press starts the series, as E143's own sequence does (X, camapp 3).
   - **Where the bodies have them.** LIVE TIME and LIVE COMP on 13: at the dial's B on E144, E148 and E139, at its
     position without a name on E134, E137 and E142, and in M past 60 s and BULB on E140, E125, E133, E130, E118, E120
     and E122 (on E118 and E125 the dials change the shutter with the Fn lever at 1). E142, E140, E133 and E130 have
     both at AP as well. The three Tough bodies E145, E129 and E132 have LIVE COMP alone, in the scene menu (MODE_EXPOSE
     200); no way to LIVE TIME was found on them, and they have no M.
   - **The reference** is E143's own sequence under camapp 3 (4.3.86), looked at again for its order. LIVE TIME opens at
     the first S2 and closes at the second; CBS_UPDATE_LIVEBULB (253) comes each 500 ms, at which the GUI asks
     TAKE for the running time (`0x50414868`) and the count of readouts (`0x504148a2`) if isLiveBulbShooting
     (`0x50ade46c`) says so, from the application's attribute words: 1, 0, 0, `0x18` at rest and `0x10004f`, 6, 0,
     `0x1c` open. A half press is a readout, with no focus; MENU, PLAY, INFO, OK and the dials do nothing. LIVE COMP's
     first press makes no file and sets a function state, with which the screen says "Ready for composite shooting".
   - **The rule `liveBulb`** reads the two tables of words, the state's number (18 on E143, E146, E147 and E148, 19 on
     the other 15) and the two getters from three code forms, one answer on each of the 19 images. The four callback
     ids it needs come from the CBS name table (`cbsIds`) and are E143's on all 19. It is asked at the first such
     release (`ruleOf`), so `ports.mjs` has no row for it.
   - **The change.** S-RELSEQ keeps the exposure open between the two presses, or to MODE_BULB_LIMITTER's minutes,
     answers the two getters, sets the words while it is open and posts the updates. The file's ExposureTime is the time
     it was open. LIVE COMP's first press takes one of its frame times (MODE_COMPOSITE_TIME), a dark frame, as E143's
     request has it (`docs/hle-gaps/4.3.md` 4.3.119; I on these bodies; two frame times until then), and sets the ready
     state; INFO and S1 keep it (MENU too until finding 217), PLAY and another shutter mode clear it. The next press
     starts the series, with MODE_NR off the first one: the running time is drawn, and at the end of the second frame,
     or at a press before it, the session ends: `S-RELSEQ: LIVE COMP: the merge of the series' frames is not modelled:
     asked after frame 2 of 1000 ms`. No sum is made for it. (Since finding 217 the series goes on to its file.) Neither
     works after the self timer or without S2, as BULB: by name. Under camapp 3 the older bodies refused both by name as
     before, at MODE_EXPOSE's values too, until finding 214.

   *Result (X).* One session a row, S1 and S2 as keys, 3.06 s between the presses, a half press in between:

   | | LIVE TIME | LIVE COMP |
   |---|---|---|
   | E144, E148, E139, E134, E137, E142, E140, E125, E133, E130 | one file, 306/100 s, count 1/24 | ready, no file, stop after frame 2 |
   | E118, E120, E122 | one file, 308/100 s, count 1/24 | the same |
   | E142, E140, E133, E130 at AP (210; 209) | one file, 306/100 s | the same |
   | E145, E129, E132 (200) | not on the body | the same |

   *Run.* `test_liveshot.mjs`: units 11/11; LIVE TIME 8/8 and LIVE COMP 10/10 on E144, E130 and E118, LIVE COMP
   10/10 on E145, the rule 4/4 on each. Controls: the mutants `no-livetime` (the stop by name before this),
   `no-liveupdate` (no time on the screen) and `comp-prepare` (a preparation with MODE_NR off), and a changed byte in
   each form of the rule, which refuses it.

   **Golden.** Nothing should move: no recorded session releases at these settings. `golden.mjs` was not run.

   **Open.**
   - (LIVE COMP's merge, its end and its file, and LIVE TIME's picture as it grows: closed by finding 217.)
   - LIVE TIME has no dark frame here, as BULB has none; E143's has one of the same length.
   - The black screen during LIVE COMP's preparation: E143 draws "Preparing for composite shooting. Please stand by.",
     E144 under camapp 1 does not, though its resources have the text (finding 217 lists what was tried).
   - (MENU gives the prepared state up here too since finding 217.)
   - (At AP, where the screen counts frames of "1/2sec" while MODE_COMPOSITE_TIME reads 1 s, the frame time is the
     exposure plan's: finding 217.) A frame time is computed; the camera takes a nominal one from a table (`0x503bb3d9`,
     D: 60 s for 64).
   - LIVE TIME's readouts at the interval of MODE_LIVE_MENU_TIME are not made, as on E143 (4.3.86).

209. **Pro Capture on the older bodies, and what their High Res Shot asks for** (2026-12-27, `src/lab/drive.mjs`,
   `src/lab/camapp.mjs` S-RELSEQ procap_start; X unless tagged). Under control camapp 1, their default, S2 at a drive of
   Pro Capture or High Res Shot stopped the session by name (finding 185). Under camapp 3 Pro Capture took no picture
   and said nothing. Pro Capture now writes its frames under camapp 1, those from before S2 first. High Res Shot stopped
   by name under both; under camapp 1 a tripod's takes its picture since finding 218. (Pro Capture under camapp 3:
   finding 214.)
   - *Which bodies.* By the drive's records on all 19 images: Pro Capture is the drives 38 (high speed) and 39 (low) on
     E125, E134, E137, E139, E144 and E148, and 38 alone on E129, E132 and E145, always with the electronic shutter.
     High Res Shot is the drive 36 on E118, E122, E125, E134, E137, E139 and E144. On E148, as on E143, it is no drive
     but MODE_PIXSHIFT_SR_MENU (771 on E148: 1 on a tripod, 2 handheld, the names I). E120, E130, E133, E140 and E142
     have neither.
   - *By the keys.* The drive's list of the super control panel reaches 38 on E139, E144, E125, E137 and E134, and the
     TG-7's (DOWN, then RIGHT) on E145. 39 is in the list on E144 only: on the other four
     MODE_ZERO_TIME_LAG_ENABLED_LENS is 0 with S-LENS's lens, and on E139 under camapp 3 the application puts a 39
     written there back to 0.
   - *The settings.* Pro Capture has its own speed, limiter and pre-shutter frames, MODE_ZERO_TIME_LAG_SPEED_, _LIMIT_
     and _BUFFER_LOW / _HIGH (properties 21506 / 21522, 21554 / 21586 with the switches 21537 / 21569, 21602 / 21618).
     TAKE's speed choice asks for Pro Capture before the electronic shutter (E144 `0x502a5454`, `0x502a5470`; D). In the
     lab's store, high and low: 60 and 18 a second, limit 25, 14 and 8 pre-shutter frames on E125, E134 and E139; 30 and
     10, limit 25, 12 and 8 on E144 and E148, 8 and 8 on E137; 10 a second, no limit, 4 on E129 and E145.
   - *What TAKE_PROXY keeps (D).* E144's `0x50297d87` and E145's `0x50278e2a` have one rule: while as many shots are
     kept as the least of the shots free with those kept, the pre-shutter frames and one more, and the limit (the
     packet's +18), the oldest goes; then the new one is added. At S2 the kept ones are posted, the oldest first, each
     as the event `0x0408003B` (E144 `0x50297ea6`, E145 `0x50278f39`), then each frame that ends after it up to the
     limit (E144 `0x50297782`, E145 `0x5027e966`). S1 up without S2 frees them (E144 `0x50297e66`, E145 `0x50278ef6`).
   - *The change.* S-RELSEQ exposes a frame each 10000 / speed ms from S1 on and keeps the last ones by that rule. S2
     records them, each with the scene of its own exposure, then the frame under way and the later ones while S2 is
     down, to the limit, the kept ones counted. The callbacks are the sequential drive's: E143's own Pro Capture posts
     them in the same order (camapp 3). After S2 is up with S1 kept frames start again for the next S2, as E143's do
     (8 captures in the 0.7 s between two presses). S1 up without S2 writes nothing. No click and no count of the
     mechanism, since the shutter is electronic. An AE bracket with it stops by name.
   - *Under camapp 3.* S1's take-ready has the kind `0x4000` (E144 reads it at `0x502a3a50`, E145 at `0x5027e6f8`; D),
     which S-TAKERDY does not answer, and the application then asks for nothing at S2. With it answered in a probe,
     E144, E145 and E148 send TAKE_EXEC command 18 right after S1. So the session stopped by name at S1 on the nine
     bodies, until finding 214.
   - *High Res Shot, asked.* On a tripod (MODE_PIXSHIFT_SR_HANDHELD 0) under camapp 3, S2 sends command 11 and seven
     12s, eight frames, on E125, E134, E137, E139, E144 and E148, as on E143 (hle-gaps/4.3.md 4.3.93). In a probe that
     answered all eight on E139, S1's rise asked REC for one file of the eight shots, Mode 4108 (REC_EXEC_MAIN 16).
     Handheld (1, the store's value on E139 and E144) S1 sends the ordinary take-ready and S2 sends nothing.
   - *High Res Shot, where it stops.* (Under camapp 1 a tripod's takes its picture since finding 218, on the six bodies
     with a `*`.)

     | Body | camapp 1 | camapp 3, tripod | camapp 3, handheld |
     |---|---|---|---|
     | E118, E122 | S2, by name | S2, at command 11 (finding 216) | not run |
     | E125, E137 | S2, by name * | S2, at command 11 | no such setting |
     | E134 | S2, by name * | S2, at command 11 | not run |
     | E139, E144, E148 | S2, by name * | S2, at command 11 | S2, nothing was asked, by name |

     (E144's handheld run was made before the stop had its name: S2 asked for nothing.) E148 under camapp 1 would have
     taken one ordinary picture, since its drive is a single. The file needs REC_IMAGE's request with the eight Bayer
     frames and the DSP's composition (S-HIRESCOMP, 4.3.97). Under camapp 1 it is written since finding 218, with the
     lab's composition.
   - *Run.* `emu/test/test_procapold.mjs`: units 12/12; sessions 13/13 on E139 and E148, 10/10 on E125, E129, E132,
     E134, E137, E144 and E145. `bin/test.mjs` runs E139, E145 and E148. Each: S1 alone (no file); S1 2 s and S2 0.2 s
     (as many kept as the rule says, consecutive files, the callbacks); S2 held 1.5 s (E139: 25 files, the limit); a
     single picture after it; PLAY; the stop under camapp 3. On E139 and E145 the drive is chosen by the keys; on E139
     and E148 High Res Shot stops by name three ways (since finding 218 the one under camapp 1 is the handheld form).
     Control: the mutant procap-no-pre has no file from before S2.
   - **Golden.** Not run. One more setting is read at each S1 under camapp 1 and one at each S2, so such a session may
     shift by some microseconds of lab time.
   - **Open.** (1) The shots free and the time to write a file bound the kept frames on a camera and are not modelled.
     (2) That the frames start with S1's END_FOCUS, also when the focus fails, is I. (3) (Pro Capture under camapp 3:
     closed by finding 214.) (4) Why S2 asks for nothing handheld is not read (finding 218 has what is known of the
     handheld form). (5) The electronic drives other than Pro Capture still click under camapp 1, since Standby does not
     run there and the shutter's mode is not read.

210. **The custom self timer, the electronic shutter's series and AP's AE bracket under camapp 3 before the OM-1**
   (2026-12-27, `src/lab/camapp.mjs` takepic_event, takepic_burst, takepic_burst_shot, takepic_burst_end,
   takepic_open_run, takepic_run_tick, takepic_run_end; `src/lab/drive.mjs` highres; D on E144 unless tagged). It
   answers the first Open of finding 199, and the electronic series of its second, on the same 13 bodies. The custom
   timer took picture after picture without end, or was refused by name; a request with command 18 was refused by name.

   *TAKE's events of an exposure.* Besides take-ready (`0x04080032`) and take-complete (`0x04080033`), TAKE posts
   module events for each exposure to the queue that the release's request names:

   | event | when | E144 |
   |---|---|---|
   | `0x04080036` | a frame's exposure starts | `0x5029dd9d` |
   | `0x04080034` | a frame's exposure is done | a single frame `0x5029fa1e`, a series `0x5029e1d3`, `0x502a32e4` |
   | `0x04080035` | the release's exposures are over | a single frame `0x5029fa8b`, a series' end `0x502a30b6` |
   | `0x04080037` | in place of 35 where a dark frame follows | `0x5029fa65` |
   | `0x04080050` | after a series' first frame in a sequential drive (finding 215) | `0x5029e21d` |

   E143 posts them in this order natively (X): a single picture 36, 35, 34, the reply, 33; a mechanical series 36, 34
   and the reply for each frame (50 after the first), then at the stop 35, the replies 6784 and 33. E144's code has a
   single frame's 34 before its 35, and the lab follows that.

   *The custom self timer.* The application counts its frames on `0x04080034` (X, E144, three frames): with that event
   alone it asks for three pictures and ends; with 36 alone or 35 alone it goes on without end. On `0x04080035` it posts
   START_THROUGH_IMAGE_PROCESS (X). The frames, the interval and the timer are the application's own: a command 11 for
   each frame.

   *Command 18* is one request for a whole series (the handler E142 `0x5027ca32`). TAKE's task TAKE_PROXY (`0x502973cb`)
   allocates each frame's shot itself (`0x5029b466`; 255 where none is free, `0x50297b7f`), and after the frame
   (`0x5029771c`) names it to the application in the event `0x0408003b` (`0x502977b8`). The u16 at +18 of the packet is
   the number of frames (`0x502977fa`); at that number it posts `0x0408003d` (`0x50297bcc`). TAKE_MAIN answers the
   request once, after the series. It is used by
   - the sequential drives with the electronic shutter, 31 and 32, and drive 1 on E129, E132 and E145 (X; the count is
     826 or 824 on E142, 2629 on E144, 1362 or 9999 on the others read);
   - AE Bracketing at the dial's AP on E130, E133, E140 and E142 (X; the count is 3). The drive's record is not an
     electronic one there, as finding 199 took it to be. The application ends the series itself as the third picture
     arrives, so a press of 30 ms takes the whole bracket. TAKE takes the electronic speed only by the packet's bit
     0x2000 or by its own flags and the property 61697 (E142 `0x5028621d`, `0x502847a8`), so AP's bracket runs at the
     mechanical one.

   *The change.* S-TAKEPIC posts 36, 34 and 35 on these bodies. It takes a command 18 as so many frames, each with a
   shot of TAKE's own allocator (it waits while none is free) and the events above, up to the count or to the stop, then
   answers it once (6784 after an abort). An aborted frame's shot goes back. No stand-in is new, none goes. 37 and 50
   were not posted (37 is since finding 214, 50 since finding 215).

   *E125's custom self timer.* While its setting 678 is 1, the value at the start (`0x50977243`), the sequence focuses
   once more as the timer runs out (`0x50989f44`, TAKE_FUNC 42) and asks for the first picture only once three marks are
   set (`0x50987892`): the AF's result, and the component events 17886 and 17887. The module events that lead to these
   two are not known (?). That case is still refused by name as the timer starts. With 678 at 0 the timer works as on
   the other bodies (X). Finding 215 has the events, and the timer takes its pictures. What the setting is called is not
   read. E118, E120 and E122 have the same one (finding 216), answered since hle-gaps/4.3.md 4.3.124.

   *Result (X).* `--camapp 3`, the 13 bodies.

   | what | bodies | files |
   |---|---|---|
   | custom self timer, 3 frames, 0.5 s, timer 1 s | 12, and E125 with 678 at 0 | 3, and no fourth |
   | electronic sequential, S2 held 0.5 s | 13 | at the electronic speed setting's rate, at most some 30 a second |
   | the same with the frame limiter at 3 | where the drive has one | 3 |
   | AP's AE Bracketing, S2 for 1 s or 30 ms | E130, E133, E140, E142 | 3, at 0, -1 and +1 EV |
   | AE bracket in an electronic drive | E144, E148, E139, E134, E137, E125 | 3, the same |

   Each release has one take-complete, every shot is freed, and the phase is back at rest. The custom timer's frames
   come some 0.6 s apart, E148's 0.8 s: its application starts the next timer about 150 ms after the picture (X; the lab
   had no histogram unit there, finding 215). On E129 and E132 the electronic drive exposes 1/1000 s F2 where the single
   picture has 1/500 s F2.8 (X; what chooses it is not read).

   *Control.* With the mutant `takepic-no-exposure`, which posts none of TAKE's exposure events, the custom timer takes
   more than four pictures in 5 s (E144, E142), and AP's bracket frees no shot and stays in its phase (the four).

   *What still speaks against camapp 3 as the default (X unless tagged).*
   - (As of finding 219.) The eye at the finder in playback stopped the session on seven bodies (E144, E139, E134, E137,
     E140, E125, E130; finding 213). This comes first. LIVE COMP stops by name after its series' first frame (finding
     214; before that it did not stop but waited in the sequence's phase 3, X), and so does the FL bracket at the
     request. BULB has no dark frame. Movies were not tried under it.

   | body | besides |
   |---|---|
   | E144, E139 | High Res Shot stops by name (finding 209) |
   | E148 | the same |
   | E134, E137 | the same |
   | E125 | the same |
   | E145, E129, E132 | An AE bracket made by the settings alone, in a sequential drive, stops by name; no menu there was found to make one (finding 199) |
   | E130, E133, E140, E142 | an AE bracket by the settings alone, outside AP, in a sequential drive stops by name: the application itself asks for no picture (finding 199) |
   | E118, E120, E122 | the custom self timer with the setting 678 at 1, its start value; High Res Shot on E118 and E122; HDR1 on E120; on E118 and E120 LIVE COMP already at the second S2 (finding 216) |

   Pro Capture stopped at S1 until finding 214, since its take-ready has a kind that S-TAKERDY does not answer; without
   that stop S2 took no picture and the phase was not back at rest 2.5 s after the release (X, eight bodies). Finding
   209 has what TAKE does.

   *Run.* `test_takeseries.mjs` and `test_takeold.mjs` on each of the 13 bodies; `test_seq_old.mjs` and
   `test_oldgates.mjs` on E144; `test_takepic.mjs` and `test_silentseq.mjs` on E143; `test_standins.mjs --units`;
   `test-pure.mjs`.
   **Golden.** No session is expected to move (D: the change is for bodies of `old_shot` under camapp 3 alone, and
   golden.json is E143's). Golden was not run.
   **Open**
   - Playback under camapp 3: what finding 213 leaves.
   - High Res Shot and LIVE COMP's merge. (Pro Capture and LIVE TIME: finding 214. Focus BKT: finding 215. HDR1 and
     HDR2, the ART bracket and Multiple Exposure: finding 219.)
   - (E125's custom self timer with the setting 678 at 1: closed by finding 215.)
   - The lab records a picture before the next frame starts, some 33 ms of lab time, so a drive set to 60 frames a
     second (E139, E134) gives about half.
   - (The events `0x04080037` and `0x04080050`: findings 214 and 215.)

211. **What the older bodies' files say: TAKE's own fills on E118, E120 and E122** (2026-12-27;
   `src/fw/facts-takeold.mjs`, `src/lab/rec.mjs` `take_fills_old`; D unless tagged, addresses E122's).
   `docs/hle-gaps/4.3.md` 4.3.98 compared every tag of a file with the shot's record on E143, E146 and E147, and left
   TAKE's fills on E118, E120 and E122 open. One JPEG of each of the 19 bodies was read the same way, before and after
   this change (X).

   *The file is the record.* The serializer's tag lists have two more forms on the older bodies, which
   `test_exiftie.mjs` now reads. On 16 bodies every value in the file is the record's. On E118, E120 and E122 one tag
   is not, and is not the lab's doing: PrintIM, whose entries the module makes in the file's block after the copy
   (`0x5052ea44`..`0x5052eb8d`, X).

   *What a camera would not write.* The record itself was short. S-EXIFPRM gave the 16 the four exposure values, the
   dates and the orientation, and left the rest as the template has it: no lens, a resolution of 0/0, metering 0, a
   digital zoom of 0/0 on the E118 family, and an empty maker note. The fields now (X; the clock not set, S-LENS's lens,
   default settings; "." is the template's value):

   | | E143 | E146, E147 | E118, E120, E122 | ten others with a lens mount | E129, E132, E145 |
   |---|---|---|---|---|---|
   | ExposureTime | 1/250 | 1/200 | 1/250 | 1/250 | 1/500, E132 10/10 |
   | FNumber | 5.6 | 6.3 | 5.0, 5.0, 5.6 | 5.6 | 2.8, E132 2.0 |
   | ISO | 200 | 200 | 200 | 200 | 100, E132 25 |
   | FocalLength | 25/1 | 25/1 | 25/1 | 25/1 | 450/100 |
   | XResolution | 350/1 | 350/1 | 350/1 (was 0/0) | . 0/0 | . 0/0 |
   | MaxApertureValue | 761/256 | 761/256 | 761/256 (was 300/100) | . 300/100 | . 300/100, E145 200/100 |
   | MeteringMode | 5 | 5 | 5 (was 0) | . 0 | . 0 |
   | Flash; maker note's flash mode | 8; 2 | 8; 2 | . 0; . 0 | . 0; . 0 | . 0; . 0 |
   | DigitalZoomRatio | 100/100 | 100/100 | 100/100 (was 0/0) | 1/1 (S-EXIFPRM) | 1/1 (S-EXIFPRM) |
   | LensSpecification | 12 40 2.8 2.8 | 12 40 2.8 2.8 | 12 40 2.8 2.8 (was 0/0) | . 0/0 | no such tag |
   | LensModel, also in the maker note | 12-40mm F2.8 PRO | the same | the same (was empty) | . empty | no such tag |
   | lens serial number | . 0 | . 0 | . 0 | . 0 | no such tag |
   | dates, no clock set | 0000:00:00 | 0000:00:00 | 0000:00:00 | 0000:00:00 | 0000:00:00 |
   | maker note's date 0908 | 2021:12:31 | 2023:, 2024:12:31 | the clock's (was empty) | . empty | . empty |
   | OffsetTime | +09:00 | +09:00 | no such tag | . blank; E125 no such tag | . blank |
   | picture mode 0520 | 2 2 | 2 2, 9 2 | 2 2, 2 2, 9 2 (was 0 0) | . 0 0 | . 0 0 |
   | ART filter 0529 | . 0 0 0 0 | . 0 0 0 0 | . 0 0 0 0 | . 0 0 0 0 | . 0 0 0 0 |
   | white balance gains 0100 | 528 450 | 528 468 | . 256 256 | . 256 256 | . 256 256 |
   | thumbnail, bytes | 903 | 903 | 443 | 443 | 443 |
   | preview, bytes | 0 | 0 | 0 | 0 | 0 |
   | PixelXDimension, Y | 5184 3888 | 5184 3888 | 1600 1200 | 1600 1200 | 1600 1200 |

   (The columns of the 13 others are as of 2026-12-27; since finding 221 their fills run too.)

   The model name, the body code and the internal serial number are each body's own, from the template:

   | E143 | E146 | E147 | E144 | E148 | E139 | E134 | E137 | E142 | E140 |
   |---|---|---|---|---|---|---|---|---|---|
   | S0095 4225 | S0121 4236 | S0123 4239 | S0101 4233 | S0130 4233 | S0092 4203 | S0080 4194 | S0089 4199 | S0093 4216 | S0088 4211 |

   | E125 | E130 | E133 | E129 | E132 | E145 | E118 | E120 | E122 |
   |---|---|---|---|---|---|---|---|---|
   | S0067 4183 | S0068 4189 | S0076 4192 | D4593 0272 | D4593 0272 | D4605 1003 | S0052 4166 | S0059 4173 | S0061 4177 |

   The body's serial number is the template's on all 19, `00000001` or `000000001`. ART filter 0 is right: none was
   chosen. E132's exposure is from a session that stops at its clock setting (finding 175). No preview is made by the
   lab on any body (4.3.58), and the size is the lab's picture's (finding 178).

   *The fills.* TAKE's states do not run on these bodies, so the lab calls their functions in the states' order, on a
   record lent to TAKE's own shot table (`0x618689b8`): Standby's builder `0x5022f24b`; StlRdy2's exposure slot
   (`0x5023200b`, `0x50237625`), its request to the strobe sequence `0x5022fb68` and its shot-record fill `0x502324ec`;
   StlTake's `0x5023322c`, `0x50231d76` and `0x50232db3`; the last three, `0x50233645`, `0x50233aae` and `0x50233f96`,
   which ends in the EXIF set `0x5052b51e`; the free of the slot. `takeFillsOld` finds them by form, once on each of the
   three images and on no other of the 19.
   - *S-EXIFPRM still runs first*, and three of its values stay: the ISO, which the fills leave 0 (X) and REC_IMAGE
     makes again from the record's Sv; a bulb shot's time; and the file type.
   - *The file type and its copy.* TAKE's fill stores the type at +18492 and again at +18494 (`0x502325c3`), 5 for
     RAW + JPEG. REC_IMAGE reads the copy and makes two frames of a 5 (`0x5050cfa8`). The lab makes the JPEG alone
     (S-NOORF), so both stay 0; with the copy left at 5 a RAW + JPEG picture stopped the session (X).
   - *IMG_PRECON's init.* The set divides by the rows of the white-balance preset table (`0x50212ef5`, finding 103).
     The table is IMG_PRECON's, as on E143 (4.3.11): `preconInit` finds its init on the three (E118 `0x501b4572`, E120
     `0x501a6872`, E122 `0x501a8328`) and, as a control, E143's known one. H-RECPRECON now runs it there. Without it a
     picture divided by zero 30 times (X); with it none.
   - *The lens.* The lens fill reads the driver's widest apertures, which the driver derives in a row of five calls; the
     lab runs the three it did not (`lensWidest`: `0x50139b66`, `0x50139b94`, `0x50139b1b`).
   - *The flash.* The first of the last three asks the strobe module whether the flash fired, and on E118 and E120 the
     module logs `0x2400013e` unless its exposure ran (E118 `0x50295d5b`). The lab holds that flag at 1 for the three
     calls; the answer is the same without it (D).
   - *The focus point.* The first of the last three looks the selected point (setting 34994, 0 to 80, 40 the middle) up
     in the AF module's table of the 81 points, two bytes each {its number in the other order, 1 for valid}, and logs
     `0x0f814001` for one that is not valid (E120 `0x504390ad`, `0x504390e2`). The start function makes the table with
     the AF module's init (E120 `0x50428065`, called at `0x5016bf42`; E118 `0x5044b5a7`, E122 `0x504654b7`), which the
     lab did not run: a picture after the point had been moved ended the session (X, the three). `pointsInit` finds the
     init by its form, once on each, and the lab runs it once before the first fills. Then the fill gives the point's
     place, x and y of 320 x 240, for each point as the arrows go (X: 40 is 159, 119; 44 is 273, 119; 24 is 216, 82).
     The lab wrote its own area over that place before the encoder's parameters (S-EXIFPRM's `AF_AREA`); it stays TAKE's
     now. The fills were run at every value of every setting the session can set, some 4000 to 5300 on each body: none
     logs.
   - *The image library's create* makes another constructor's request once the record has a picture mode, and fails with
     `0x9ecf` for memory the lab does not bring up (X). So it is shown the record without the fills' bytes, and the
     record is put back before the file is written (S-JPEGENC).

   *A preview less on E118.* rec_jpeg_exec asks for a view behind the picture only where its table expects an image of
   4990464 bytes or more (E118 `0x50502d73`). With the record's own size and quality E118 asks for none at its
   default (PlayPic 0, X), where the template's zeros gave 1. E122 asks for one as before. The file is the same either
   way: the lab makes no preview.

   *A position.* The three have no `set_locate` and no `BLE_HDLR`, and their GPS calls are `api_gps_dummy_*` (X, the
   images' strings). There is nothing to write but GPSVersionID, which the file has.

   *Run (X).* `test_exifold.mjs`: units 54/54, `--points` 4/4 on each of the three, sessions of E118, E120 and E122 5/5
   each (the last check a bulb shot's record, made with the Tv and the measured time given: no BULB picture was taken on
   these bodies), E139 and E140 2/2. `test_storage.mjs --session` reads the file of the 14 others the same way: E122 and
   E118 82/82, E120 81/81 before the bulb check, E130, E133, E129 and E132 62/62, E142, E134, E148, E137, E125 and E145
   61/61, E144 61/61 before the last edits, which do not touch it. `test_exiftie.mjs` reads those of E143 (4/4), E146
   and E147, so a test reads a file of each body. Also passed: `test-pure.mjs`; `test_recimage_old.mjs` on the three
   (20/20); `test_raw_old.mjs` on E118, E122 and E130; `test_exif_old.mjs`, `test_iauto.mjs` and `test_relseq.mjs
   --series` on E118. Not run: `test-all.mjs`, `golden.mjs`, `modelcheck.mjs`, and `test_exiftie.mjs` on E146 and E147
   after the change. **Golden.** Not run. No move is expected: E143's route is as before. **Open**
   - (The 13 others, whose fills have another form: closed by finding 221.)
   - Flash 0 and flash mode 0 on the E118 family, where E143 has 8 and 2: a camera writes Flash 8, 16 or 24 there
     without a flash (D, finding 221). The lab runs that fill since `docs/hle-gaps/4.7.md` 4.7.74.
   - The white balance gains (0100) are REC_PREPRO's step (H-RECWB), which runs on E143, E146 and E147 alone.

212. **The walks on the 16 older bodies: longer, from movie and playback too, and what they met** (2026-12-27; X unless
   tagged). `bin/walk.mjs` had pressed what nobody thought of on E143, E146, E147 and E148 in length and on the other
   bodies for a few steps, always from the shooting screen. On E142, E133 and some more the menu walk stopped after the
   tabs, since their first page had no row in its tables: it took 15 to 277 steps on 15 bodies.

   - **The walk.** `--start still|movie|play` puts the walk behind a picture taken and the mode dial at movie, or in
     playback with pictures on the card. The menu walk knows E142's five-row page and opens a tab's list on every body:
     783 (E145) to 2,801 steps (E148) in one whole menu, 10 minutes for the 16 on seven processes.
   - **Counts.** Keys: 16 bodies, 4 legs of 40 steps from each of the three starts, per seed. The stops are those of the
     lab before the repairs below and with them; "named" are the rows of the table at the end:

     | Walk | Before | After |
     |---|---|---|
     | keys, seed 11: still / movie / play | 2 / 0 / 2 | 0 / 0 / 0 |
     | keys, seed 12 (before: with two of the repairs in) | 10 in the three | 0 / 0 / 0 |
     | keys, seed 13 (before: with nine of them in) | 5 / 2 / 3 | 0 / 0 / 0, 4 / 0 / 3 named |
     | keys, seed 14 | - | 0 / 0 / 0, 4 / 3 / 2 named |
     | functions of a button: still / movie / play | 2 / 0 / 7 | 0 / 0 / 0 |
     | the whole menu, from still | 3 | 0, 3 named |

     A seed that nobody has run may still find something. Device Connection, which stopped the menu walk on seven
     bodies, opens its page since `docs/hle-gaps/4.10.md` 4.10.17. The functions and the menu were walked before All
     Erase's repair, the keys after it.
   - **Playback without the play module (S-PLAYSEQ).** Two requests were refused by name. *scrollImage 5*, the face key
     in an enlarged picture (E118, E120): the module looks for a face, and with none returns `0xf0000001` (E143
     `0x50c286b4`, the direction at +18, `0x50c288c9`, end `0x50c288fd`; E118 the same at `0x50878b54..0x50878b99`,
     direction at +16; D; X on E143's own module with the direction forced to 5: the sender returns it at `0x50b70623`).
     The GUI then goes back to the zoom screen. The pictures of the lab have no face record, so that is the answer.
     Directions 20 to 23 are the diagonals, each axis to its own limit (X, E143's module). *The zoom frame*, a button's
     function 3352 or 2274 (seven bodies): getZoomFrame (342) asks for the magnification of the last enlargement, 10
     before any; the arrows send moveZoomFrame (343, `0x50c29d3x`); the key again enlarges at the frame. The records are
     the native module's on E143 in every step compared.
   - **The display changed in the enlarged view.** The eye at the finder, or LV, with a picture enlarged ended the
     session on seven bodies (E130, E134, E139, E140, E144, E148 and E143 with `--camapp 1`). The GUI asks more within
     its message 131 than from the single picture: getEnlargeInfo (S-PLAYCOMP; E143 `0x50b6fce4`), 19 (three times on
     E140) and 452, then the asynchronous 13. connect() now leaves out every one of these that S-PLAYSEQ or S-PLAYCOMP
     answered; one refused is still an error. Back on the first display the frame differs in 0 to 2.07% of its pixels,
     the GUI's arrows and label at the edges (0.68% on E143's native module too).
   - **The power zoom's requests (S-MODPOST).** API 0x20030 posts commands 2, 9, 1, 8, 7 and 6 to ZOOM_EXEC with word 0
     at 0, so nothing answers them (E120 `0x501ef050` and `0x501ef0d2`, E130 `0x50281862` and `0x502818f8`, D). They
     filled the queue on E120 and E130 after the zoom function was pressed ten times. The rule zoomPosts reads the send
     on 13 of the older bodies; the TGs choose by a table (E145 `0x502d1346`) and have none.
   - **OK on the movie's mute screen (E118, E120).** With a movie running, OK, OK, RIGHT and OK ended the session with
     `more than 160450 stub calls`. OK there leaves the GUI in state `0x0413` waiting for the event `0x9ac6`, and until
     it comes the GUI puts every other message back on its own queue and takes it again (`docs/hle-gaps/4.3.md` 4.3.21):
     330 ms of lab time and some 290,000 of the lab's hook stops, more than one wait may take. 4.3.21 bounds the GUI's
     sets in such a wait by lab time, and the stops are now bounded in the same way (`src/lab/nav.mjs` `deferring`). The
     recording goes on and ends with its file (`test_b7defer.mjs --mute`, with a control).
   - **The viewfinder on E120 and E122.** The display module arms a timer for its next step as kind 0 below 100 ms and
     as kind 2 above, and always cancels it as kind 1 (E122 `0x502f5d3d..0x502f5d57` and `0x502f5bcd..0x502f5be5`, E120
     `0x502c374d`, D). The cancel looks in the other table, logs `0x19001806` and returns (E122 `0x50066413`,
     `0x50066483`). So the firmware logs this when the display changes within 100 ms of such a step, here the eye at the
     finder after a picture and a half press. The lab ended the session at the log; it now expects it on these two
     bodies (rule stepTimer; none of the other 17 has the form, X).
   - **E122's colour lever in the viewfinder** stopped at `0x5030846c`. Its screen puts an image plane up in format 3
     scaled to the finder, and the register list of the E118 family's display controller had plane 1's scaler words
     only. The writers index the words 70, 71 and 73 for plane 2 and 76, 77 and 79 for plane 3 (E122 `0x50308412`,
     `0x50308516`; E118 `0x502e08bf`, `0x502e09c3`; E120 `0x502d5901`, `0x502d5a05`, D).
   - **A touch with the eye at E118's finder** stopped at A-TPINT. The touch controller's register `0x1c00` gets 0
     before a driver sets it up and 2 after, before it waits for the INT (E118 `0x502e474c`, `0x502e4733`,
     `0x502e477d`, D). With the finder on, the drivers of E120, E122, E125, E130 and E134 end on 2 and read taps;
     E118's display code writes 0 as the monitor goes off (`0x502db9b9`) and the driver is left with a callback that
     does not disable the pin (`0x502e4d17`, D). A controller that held its INT low there would interrupt without end.
     So 0 stops the controller in the lab: no sample, no INT (I). The monitor's next open writes 2 again.
   - **The display changed right after the mode dial.** A turn of the dial shows the mode's name (`0x0109`,
     `SS_COMMON/ID_ST_CA_REQ_DISP_RES`) for two to three seconds on E118, E120, E130 and E140. LV or the eye in that
     time ended the session, since the lab wanted the screen the switch had left and the GUI goes on to the shooting
     screen. The ART, SCN, ADV and movie selections of E130 and E140 go there on the connect message `0x9601` itself,
     by the GUI's own state log. Both are now taken as the re-entry, with the mode's panel shown (10, 11 for a movie,
     165). Every position of the dial was tried on the four bodies, with LV and the eye.
   - **PLAY after an arrow in the finder** ended in "all tasks blocked" on E120 and E122. The image sync that S-DISPSYNC
     sends from the lab task (command 17) waits in the DISPLAY task for the display's second task (E122 `0x502f90f5`),
     which sleeps 40 ms at a time (`0x502f936b`). Nothing ran the time while the lab task waited for the reply. The
     DISPLAY task's idle point now does, for a second at most (the harness's bound).
   - **ART in the finder straight from playback** gave no picture for some frames on E125, E130, E137, E140, E144 and
     E148 (`RSZ_UNMODELLED` at `0x118`). The older compositor checks that a plane's other scaler words are 0, and read a
     sixth word for the first image plane. That block has five: the writers index the words 65, 70 and 76 for the three
     planes (E140 `0x50024318`, `0x5002431e`, `0x50024324`, D), so the sixth is the second plane's control. Playback's
     picture and the ART selection's drawing, both scaled to the finder, are on together for a moment there.
   - **Card Setup's All Erase** ended the session at S-MDAEND on the 15 bodies whose application runs the media control
     itself (findings 124 to 129, 151): the stand-in took the end of a format, and on three bodies of a Copy All. The
     walk met it on E118, E120 and E122, whose first menu page has it. The erase runs natively, and its end is the Copy
     All's, a call event whose function posts the result (`docs/hle-gaps/4.8.md` 4.8.30). On nine bodies (E118, E120,
     E122, E125, E130, E133, E137, E140, E142) the process does one thing more after the erase: it calls api_album's
     Reconst_Album and waits in its state 3 for the event `0x041e0002`, whose status 0, 5 or 6 ends it and any other is
     an error (E122 `0x506a7e6d..0x506a7f21`, the request `0x506a7ea6` to `0x502bd7c9`; E125 `0x507a064d..0x507a0702`,
     `0x507a0687` to `0x502c9002`, D). The album manager does not run in the lab (S-ALBM). It answers 6 where its file
     counts no album (E122 `0x5058ab12..0x5058ab1b`, D; on E125's form not read, but the process takes 0, 5 and 6
     alike). S-MDAEND now publishes that; with an album on the card it refuses by name. By the independent readers a
     locked picture stays with its bytes, the others' clusters are free, and the next picture is counted (15 bodies).
     This answers finding 159's "its process's erase-all side is not read (open)" for Card Setup. The playback menu's
     Erase All was not tried on these bodies. Its Reset Protect (command 5) works since hle-gaps/4.3.md 4.3.124; the
     rating-exclusive erase (6) is still refused by name.
   - **Named, not mended** (`host/walkstops.mjs`, one row a body):
     1. The display changed on the ART or SCN selection (E118, E120, E125, E137, E144, E148) or in Live Guide (E118,
        E120, E122, E125; E122's row is this one): the GUI logs `0x9601` in these states and does nothing, so H-CONNECT
        finds no ConnectChangePlay. What the application does there on the camera was not read. (Mended: hle-gaps/4.3.md
        4.3.124.)
     2. E137: LV in the step after a turn of the mode dial. ConnectChangePlay runs and no connect state is set; 300 ms
        later it works. (Mended: hle-gaps/4.3.md 4.3.124.)
     3. E120: LV on the screen of the |o| button (panel 27) after two turns of the mode dial and OK ends on panel 10.
        (Mended: hle-gaps/4.3.md 4.3.124.)
     4. E134, E144 and E148: High Res Shot (S-RELSEQ; the drive's setting 3265 at 36, on E148 the setting 755; finding
        209). A tripod's takes its picture since finding 218, so E134's script passes; E144's and E148's are the
        handheld form, which stops. 5. E137: MENU, after a touch on the screen of the shortcut button with the finder
        on, S1, DOWN and OK: the GUI jumps to `0x00008940`, which is no code (X). The cause is not found (?). It stopped
        so before 2026-12-27 as well.
   - **Level Adjust on E118, E120 and E122** waits for its samples for good: these bodies have no accelerometer in the
     lab (no fact `acc`). It is named in the table (`host/walkstops.mjs`, three `frozen` rows). On E148 the walk opens
     it. On the other twelve bodies the whole menu walk from the shooting screen met no row of that name, so the menu
     path of the TGs (finding 202's Open) stays open.

      **Run (X).** `test_walk.mjs` (units, menu), `test_playzoom1.mjs` on the 19 bodies, `test_modpost.mjs`,
   `test_eyeplay.mjs --session` on the 12 bodies with an EVF, `test_evfselect.mjs --colour`, `--timer` and
   `--timer-units`, `test_modeeye.mjs` (new) on E118, E120, E122, E130 and E140, `test_vsc2img.mjs`,
   `test_carderase.mjs` (new) on the 15 bodies, `test_storage.mjs --hls` on six, `test_copyall.mjs` on E125, E134 and
   E139, `test_eraseall.mjs` on E143 and E148, `test_touch.mjs` on E118, E120, E122, E125, E130, E137, E144 and E148.
   Each repair has a control that brings its stop back.

   **Golden.** No recorded session is expected to move (I): none enlarges a picture without the native play module,
   uses a power zoom function, erases a card on an older body or is one of the E118 family's. `golden.mjs` was not run.

   **Open:** the accelerometer of E118, E120 and E122 (finding 202's Open); E143's touch controller at a stop of its
   own (slave 0x70, not read, ?); what the touch controller does with a finger that is down while it is stopped (?);
   the stops 1 to 3 and 5 named above; the menu walk from movie and playback, and a second press of DOWN in its lists;
   on E130 the Wi-Fi touch button is not drawn again after the zoom frame is left with OK (?).

213. **Playback under control camapp 3 before the OM-1** (2026-12-28, `src/dev/imgpipeold.mjs`, `src/dev/imgpro.mjs`,
   `src/lab/playmod.mjs`, `src/fw/facts-play.mjs`; E144's addresses unless named). Under `--camapp 3` PLAY showed No
   Picture on the 13 bodies that take pictures under it (findings 192, 198, 210). The play module's six tasks were not
   started there (H-PLAYSTART), since finding 193 had one program of their pipeline block and playback asks for more.
   They run now on all 13: PLAY shows the picture, upright also where the camera was held turned, INFO its histograms,
   the index view opens, and Erase takes the file off the card.

   *What playback asks of the block (X, the words the driver writes).* Two unit masks name the program:

   | A, B | program | asked by |
   |---|---|---|
   | `0x3061`, `0x101704` | a file decoded, prefiltered and scaled down | the single view |
   | `0x3061`, `0x109704` | the same with the reduction unit first, +0x5d0 its codes | INFO's view |
   | `0x3001`, `0x1704` | a file decoded at its own size | the index view's thumbnails |
   | `0x3061`, `0x100004` | a picture in memory scaled down | a thumbnail into its cell; the enlarged view |
   | `0x3061`, `0x108004` | the same with the reduction unit | the enlarged view's navigator |
   | `0x3041`, `0x101704` | a file decoded and scaled without the prefilter | the enlarged view of 1023 x 683 (E137, E130); the view of 1602 x 802 (E145) |
   | `0x3041`, `0x100004` | a part of a picture in memory enlarged | the enlarged view; MENU |
   | `0x3001`, `0x4` | a part of a picture in memory copied | a cell of the index view |
   | 0, `0x700` | a file decoded into the work buffer alone, its end on IRQ 149 | MENU, on four bodies |

   A decode leaves its whole picture in the work buffer (A-IMGPIPEOLD-3, I), which the enlarged view reads (X).
   A-IMGPIPEOLD-3 therefore changed: finding 193 left the buffer as it was. Some bodies add a form. E145's index view
   filters along y alone (+0x1c60 `0x502`). E148, E134, E137, E133 and E130 also ask for the luma alone before the
   enlarged view (A-IMGPIPEOLD-6, I), for the play module's face search. A program without the prefilter sends the word
   +0x9c54 as the last one with it left it, 0 where there was none: the driver sets its own copy only for the prefilter
   (E139 `0x5034a28f`, D; X by a watch on that copy). So MENU as a session's first use of the block sends 0.

   *What the files on a card ask beside that.* Each of these stopped the session at first, and is modelled as E143's
   block has it (A-IMGPIPE-10, -16, -20 and -21).
   - A picture shot with the camera held turned (A-IMGPIPEOLD-7). It is decoded as it lies in the file, then copied into
     the frame with a turn: +0x3064 / +0x30bc are 4 / 1 clockwise, 3 / 2 counterclockwise, 2 / 3 a half (X the words; I
     what they do, from the pictures then upright by the file's Exif Orientation). The luma-alone program turns by
     +0x3064 with +0x30bc 0. E145 filters a turned one along x alone (+0x1c60 `0x501`).
   - A stream in parts, for a file above the play module's buffer (A-IMGPIPEOLD-8): the go enables +0x084 in place of
     +0x07c, the codec stops at the length +0x2a0c with +0x070 bit 24, and +0x058 = `0x4000` goes on.
   - A 4:2:0 file (A-IMGPIPEOLD-9): +0x28c8 `0x20000`, +0x2890 1, +0x2904 0, and rows of 16 lines.
   - A file of an odd width or height (A-IMGPIPEOLD-10): 1023 x 683 is named whole, 1000 x 667 as 1000 x 666.

   *INFO's histograms.* The detail view starts four runs of the VSC's histogram unit, for Y, R, G and B, and waits for
   each run's end without a timeout. The kind-2 model had no such unit. It has now, by the same assumptions as kind 1's
   (A-VSCHIST-1, -4 and -6): HIST1 +0x244, HIST2 +0x248, HIST3 +0x24c, the area +0xec..+0xf4, the bins at +0x2c00
   (E144's start `0x50181465` -> `0x501871c2`, the end acknowledged at `0x50187228`, the bins read at `0x50187241`, D).
   In the movie mode the firmware measures 720 x 404 of the TFT where the lab's plane is 640 x 480 (X: E144, E139, E137,
   E134, E125): the pixels of the plane inside the area are counted and the rest adds nothing (A-VSCHIST-7, I). E148's
   shooting screen starts a run too, so its stop no longer needs S-HISTWAIT (finding 192), which stays for kind 3.

   *A picture two columns narrower than its frame.* 1023 x 683 makes a view of 718 of E144's 720 columns, and the
   firmware puts it at the frame's first column. IMG1 shows the frame, not the decode, and `decoded_fit` refused it
   (IMG_EDGE_UNKNOWN, X). On E143 1024 x 684 (898 of 900) was refused in the same way; both compose now.

   *The page into the plane.* The imgpro unit's rectangle copy (`0x5034ffa7`) has one column word, and the library sends
   a copy there only where both columns are equal (`0x50362526..34`, D). The model takes it for both (I). This answers
   finding 188's first Open.

   *Three facts by rule (D).* `play_spans`: MM's bank 0x22 of decoded pictures, in two pieces on E144, E148 and E137
   (`0x503ec188`), and the codec's own bank, 0x5a or 0x56. `edit_pool`: the pool of kind 0x25 at `0x84000000` on E139
   and E134 (E139 `0x503eb582`), and of kind 0x1b on E125 (`0x503f0c08`, table `0x50532494`), where INFO on a file of
   4000 x 3000 reads into it (X). `play_rows`: the display driver's setter of IMG1's vertical scaler (E139
   `0x50188c1f`).

   *The scaler left on (H-REQEND).* The lab's own request for the scene's frame (H-REQ) may have IMG1 scaled vertically.
   On E144 and E148 the attach of a still picture clears that (`0x50183661`). On the other eleven it does not (E139
   `0x501840f5`, D), and the picture was refused (IMG_EDGE_UNKNOWN, X). Before DISPLAY's command 6, with which the
   application opens playback, the harness now calls the firmware's own setter with equal heights, where the command's
   packet places IMG1 (its word at +8 not 0: the AF frame's plane is opened by the same command, X on E130 and E139).
   That a camera's through image is not scaled so, or ends so, is I.

   *Result (X).* `--camapp 3`, three pictures, on each of the 13 bodies: PLAY, the index view and back, MENU and back,
   Erase, a shot and PLAY again. The keys differ:

   | body | index view, and back | Erase |
   |---|---|---|
   | E144, E148, E139, E134, E137, E142, E140, E125, E130 | the main dial | Delete, UP, OK |
   | E133 | its keys `exp` and `custom_key` | Delete, UP, OK |
   | E145, E129, E132 | the zoom lever, `afon` and `zoom_up` | OK, UP, OK, UP, OK: they have no Delete key |

   *What each body still lacks under camapp 3 in playback.*
   - E134, E137, E125, E145, E133, E130, E129: a file whose width or height is one more than whole MCUs (961 or 1601
     wide, 1201 high) stops by name. Their driver names an MCU row or column less there, in a form not modelled. E144,
     E148, E139, E142 and E140 show 1601 x 1201. On E143 a file of 1601 x 1200 stops too. The web page converts such
     files first; a file put on the card from the command line does not pass through that.
   - All 13: a 4:4:4 or a grey file, and a part of a file, stop by name. Movies, protect, share order, the calendar,
     Rotate and the edits were not tried under camapp 3.
   - E118, E120 and E122 take pictures under camapp 3 since finding 216, but not to this module: their USTART5 starts
     four play tasks, without PLAY_DECODE, and their library decodes on another block (finding 193). Their playback is
     S-PLAYSEQ's (finding 216).

   *The eye at the finder in playback (X, `test_playcam3.mjs --eye`).* Until the release of this round it stopped the
   session on seven bodies. On E144, E139, E134, E137, E140, E125 and E130 the application ends playback itself at the
   eye (message 0x9052) and shows the shooting screen in the finder; as the eye leaves, it takes playback up again on
   the monitor, with the same frame. On E148 playback goes on in the finder. What stopped was the lab's:
   - The switch's check knew only the readers of module 9 that a switch has. The application's end of playback has more,
     the same as when PLAY ends it (X: E144, E139, E137, E140). They are allowed there now.
   - The log 0x37000718 (E144 `0x50184990`) is DISPLAY's note, at level 3, of a palette set twice (D: the same function
     as E143's 0x3700140c, `0x501dc785`). It is taken where the application changes its screen in the switch.
   - The log 0x0410800c on E137, E130 and E125: they ask the album manager for a still's album too (E137 `0x502b57fd`),
     and it does not run (S-ALBM).
   - The lab attached its live view while playback was opening on the monitor, over the picture, and the frame was refused
     (IMG_EDGE_UNKNOWN; on E148 at the next INFO). The live view now waits for the picture or the shooting screen.

   **Run.** `test_playcam3.mjs` on the 13 bodies, 25/25 each: the shown plane and the composite's pixels against the
   file decoded and scaled apart from the model, each thumbnail in its cell, the card read back after Erase. Then
   (`--photos` alone) 38/38, or 29/29 on the four without an accelerometer: shots at roll 90, -90 and 180, and files of
   4:2:0, 4:2:2 in parts, 1023 x 683, 1000 x 667 and 4000 x 3000, each view against the test's own decode, scale and
   turn; the enlarged view; INFO's bins against counts of the composite. Its control, a 4:4:4 file, stops. Controls:
   without the play module PLAY finds no picture (13 bodies); without H-REQEND the frame is refused (the eleven).
   `test_imgpipeold.mjs` (units 65/65 and 127/127; its sessions on the 13), `test_vsc2img.mjs` (the histogram unit),
   `test_imgpipe.mjs`, `test_imgpro.mjs`, `test_facts.mjs` through `test-pure.mjs --facts`, `test_takeold.mjs` on the
   13. On E143 `test_playmod`, `test_playindex`, `test_playzoom`; on E146 `test_playcopy`.
   **Golden.** Not run. No move is expected: its sessions are E143's, whose block, banks and facts are as before (I).
   **Open**
   - The rest of playback listed above, and the play module on E118, E120 and E122.
   - What +0x9c54 sets in the resizer, and the resizer's program, are not read.

214. **Pro Capture, LIVE TIME and LIVE COMP under control camapp 3 before the OM-1** (2026-12-28, `src/lab/camapp.mjs`
   takepic_keep, takepic_deliver, takepic_prepared, `src/lab/liveshot.mjs` TakeLive; X unless tagged, addresses E144's
   unless a body is named). Pro Capture and both live exposures stopped by name there (findings 209, 210), or took no
   picture. Pro Capture now writes its files, those from before S2 first, on the nine bodies that have it, and LIVE TIME
   writes its file on the ten that have it, and on E118, E120 and E122 (finding 216). LIVE COMP is prepared, takes its
   first frame and stops by name at the merge of the second. (Under camapp 1 the lab merges its own frames since finding
   217.)

   - **Pro Capture: what the application asks.** S1 posts the take-ready (TAKE_EXEC 0) with the kind `0x4000`. Only on
     its event 32 does the application go on, and then at once, still at S1, with command 18 (at most 25 frames on E144
     and E139, 1362 on E145). The lab had answered that kind with the status alone, so nothing came at S2. S2 is command
     20, posted directly with no reply queue; S2 up is 17, and S1 up without S2 is 14.
   - **What TAKE does with them (D).** The word at +8 of command 18's own packet (the handler lets only 11 and 18 there:
     `0x502a3880..0x502a3889`) sets the byte `0x620d0fac` to 1 for its bit `0x4000` and else to 2 for `0x8000`
     (`0x502a3a50..0x502a3a67`); command 20 sets it to 2 (`0x5029c8ca`, `0x5029cf39`, `0x5029f319`). TAKE_PROXY takes
     the series' frames from S1 on in shots of its own allocator. Before S2 it keeps the last ones, by the pre-shutter
     setting and the shots free, and frees the oldest (`0x50297d87`); each frame has its start and done events all the
     same. Command 20 names the kept ones, the oldest first (`0x5029759d`, `0x50297ea6`, event `0x0408003b`), and then
     each frame at its end, to the request's number, which counts the kept ones too (`0x50297bba`); a frame past it is
     freed (`0x5029778e..0x50297799`). An abort frees the kept ones (`0x50297e66`). E143's own TAKE, which runs in the
     lab, posts its events in this order (X).
   - **S2 given already.** Where S2 is down as command 18 is sent, its word is `0x9020` in place of `0x5020` and no
     command 20 comes: a touch release's (X, E144, E148, E139, E137, E134, E125), and the series asked for again as the
     card is taken out with S2 held (X, E144, E137, E145). Every frame is named then, and none is from before the tap.
   - **The card taken out with S1 held.** The application aborts (14) and on six bodies (E144, E148, E139, E145, E129,
     E132) sends the next take-ready, and on its event command 18. On E139, E145, E129 and E132 that comes in one step.
     TAKE_MAIN takes its queue in order, so a take-ready behind a stop is answered once the stopped release has ended,
     an aborted exposure with it (`0x502a2665`, D). Back at rest with S1 up; the next series writes its files (X, the
     nine).
   - **With S1 kept after S2** the application asks for the next series by itself, and frames are kept anew, as on E143.
   - **LIVE TIME.** One command 11, whose kind has the bit `0x20`. While it is open TAKE posts `0x04080039` each 500 ms
     (`0x5029e3ac`, `0x5029f900`; D), on which the GUI draws the running time. A half press is command 19, a readout,
     answered by `0x0408003a` with the count one up (`0x5029fbb5`, D). The second S2 is command 15.
   - **Its dark frame.** E144 takes one at the shutter word `0x8000`, which is BULB's and LIVE TIME's, unless the noise
     reduction is off (`0x502a647d..0x502a6585`, `0x502a39a8..0x502a39d3`; D). E143 has one as long as the exposure at
     MODE_NR (setting 35) 16, its start value, and none at 0: 34, 37, then 3c, 35 and 33. The lab does the same, and the
     file comes at the dark frame's end. If S2 is still down as the picture is finished, E130's and E142's applications
     open another exposure, which stays open with no key down until the next press: with MODE_NR off at any press (20 ms
     too), and with a dark frame shorter than the press (X). As the release ends E142's `0x5093af19`, called from
     `0x50928a04`, reads both shutter keys down and marks the next release (X). E140 has the same function and does not
     come there; E133, E134, E137, E139, E144 and E148 go to rest too (X). Whether a camera's TAKE is done that soon,
     and why E140 differs, is ?.
   - **LIVE COMP.** The take-ready and the request of the first press have the kind `0x2000` (`0x502a38b8`, D); E143's
     events are 36, 37, 3c, 35, 34, 33, with no picture. On them the application sets its state "ready". The next
     request has the kind `0x20`: its running time and first readout come, then the session ends: `S-TAKEPIC: LIVE COMP:
     the merge of the series' frames is not modelled: asked after frame 2 of 1000 ms`. A press before that ends it by
     name too. The frame time is the exposure plan's where the mode sets the exposure (finding 217), by the same
     function as under camapp 1.

   *Result.* Session on each body, the live view on, S1 and S2 as keys:

   | body | Pro Capture (drive 38) | LIVE TIME | LIVE COMP |
   |---|---|---|---|
   | E144, E148 | files (also at 39) | one file | prepared, stop after frame 2 |
   | E139, E134, E137, E125 | files at 38; at 39 not run | one file | the same |
   | E142, E140, E133, E130 | not on the body | one file | the same |
   | E145 | files | not on the body | the same, but the application asks for the series by itself after the preparation |
   | E129 | files | not on the body | prepared; at the next S2 the application waits in its phase 5 and asks for nothing |
   | E132 | files | not on the body | not run |
   | E118, E120, E122 | not on the body | one file (finding 216) | prepared; E122 the same stop; on E118 and E120 the application asks for no series, and the second S2 stops by name |

   On E144, S1 for 1.5 s and S2 for 0.2 s gave 20 files, 13 of them from before S2; S2 held for 2.5 s gave 25, the
   request's number. After each release every shot was free again and the phase at rest.

   BULB has its running time on the display there now, by the same events. S-TAKEPIC's text says all this; no stand-in
   is new.

   *Run.* `test_takelive.mjs` (new): Pro Capture 9/9 on E144, E148 and E137, 10/10 on E139 and E145; by touch 3/3 on
   E144 and E137; LIVE TIME 8/8 on E144, E139, E137 and E130; LIVE COMP 4/4 on E144 and E130, 3/3 on E145; both parts
   pass on E118, E120 and E122 too since their TAKE answers (finding 216). Controls: the mutants `procap-no-pre` (no
   file from before S2), `procap-no-touch` (no file at a tap), `takepic-ready-first` (stops at the card's removal),
   `no-liveupdate` (no time on the screen) and `take-other-ready` (S2 asks for no picture). The units are in
   `test_takeseries.mjs`, 31/31, with `live-no-dark` as one more control. `test_takeseries.mjs` passed on its 13 bodies,
   `test_procapold.mjs` on E139, E145 and E148, `test_liveshot.mjs` on E144, E145 and E130, `test_takeold.mjs` on E144
   and E130, `test_takepic.mjs`, `test_bulb.mjs`, `test_silentseq.mjs` and `test_selftimer.mjs` on E143. The 13 bodies
   of the table that are not in the new test had a session by hand.

   **Golden.** Not run. Nothing should move: no recorded session is known to use camapp 3 on these bodies.

   **Open.**
   - LIVE COMP's merge and end, and with them its file. Why E118 and E120 ask for no series after the preparation (?).
     On E129, what its application waits for in phase 5; E132's Live Composite was not reached in the scene menu.
   - BULB's dark frame under camapp 3: E143 has one, and E144's test asks for one as at LIVE TIME (`0x502a64ea`, D). It
     is not taken, and S-TAKEPIC's text says so.
   - The second LIVE TIME exposure on E130 and E142 with S2 still down at the end (above); not looked at on E125.
   - The card taken out with S2 held: the frame under way has no picture and its request stays held until a card is in
     again, as in a sequential drive before this finding (X, E144, E137, E145).
   - Pro Capture at drive 39 on E125, E134, E137 and E139: set from outside, the application put the drive back to 0.
   - LIVE TIME's picture is S-SCENE's at the metered time, however long it was open. (Under camapp 1 it is the light of
     its readouts: finding 217.)
   - That LIVE COMP's preparation is two frame times, the second its dark frame, is I. E143's request asks for one dark
     frame (`docs/hle-gaps/4.3.md` 4.3.119). Under camapp 1 the lab does that now; under camapp 3 it was not changed.
   - High Res Shot and the FL bracket still stop by name under camapp 3, and Pro Capture in an AE bracket. (The other
     brackets: finding 215. HDR1, HDR2, the ART bracket and Multiple Exposure: finding 219.)

215. **What was left between the older bodies and `--camapp 3`: E125's custom self timer, the brackets, TAKE's last two
   events** (2026-12-28, `src/lab/camapp.mjs` take_once, takepic_open_run, takepic_run_tick, takepic_capture, focus_set;
   `src/lab/play.mjs` H-UIOUTSTART; X unless tagged, addresses E144's unless a body is named). It answers most of the
   Open of finding 210. E125's custom self timer takes its pictures at its start setting, Focus BKT its files where the
   lens runs natively, and the WB and ISO brackets theirs on all 13 bodies. ART, HDR1, HDR2 and Multiple Exposure are
   finding 219's; the FL bracket still stops by name.

   *E125's custom self timer.* With setting 678 at 1, the start's value, the sequence focuses before each picture. It
   asks for the picture once the marks 2, 4 and 8 are set (E125 `0x50987892`). Its request is TAKE_FUNC 42 of kind
   `0x10`, and TAKE makes the three marks (D, E125):

   | mark | event | from |
   |---|---|---|
   | 4 | the AF's result, `0x04040024` or `0x04040025` | TAKE_FOCUS `0xb00`, sent at `0x50299c20`; in MF the mark is set at once (`0x50989f6a`) |
   | 2 | `0x04030021`, the exposure's OK | TAKE_EXPOSE `0x903`, sent from `0x5029a412`, posts it at `0x50441e10`; with the exposure locked the mark is set at once (`0x50989f80`) |
   | 8 | `0x04080040`, the end | `0x5029a47f` |

   S-TAKEPIC publishes the three behind the request's reply. That the AF's result comes in the timer's own step is I, as
   S-AFRESULT's. Three frames at 0.5 s with a timer of 1 s give three files, in focus or not, and a second series three
   more. The second series first stopped at UI_OUT's full queue: each timer asks for its lamp, and nothing took the
   requests. UI_OUT runs under camapp 3 on E144, E148, E139, E137, E142, E140, E125, E133 and E130 now, as it does on
   E134 (H-UIOUTSTART), and on E118, E120 and E122, which finding 216 brought. On E129, E132 and E145 it does not:
   E129's asks AUD_EXEC for the timer's sound, which nothing takes there. They take ten 2 s timer pictures in one
   session without it.

   *No AF beep there.* UI_OUT also plays the AF beep, whose commands go to AUD_EXEC, and AUD_MAIN, which takes them,
   runs in the lab on E143, E146 and E147 alone. S-AFRESULT's AF state is what makes the application play it, and its
   condition was "UI_OUT runs", so E144 and E148, whose state getter has E143's form, got it with UI_OUT: the fifth
   focused half press in S-AF stopped the session at AUD_EXEC's full queue (X, both; a review found it). The AF state is
   now for the bodies of MODELS `ui_out` alone. The older bodies have no AF beep, as before. Fourteen half presses, ten
   2 s timer pictures and twelve rounds of the menu each leave no more in AUD_EXEC than the start's one or two commands
   on E139, E137, E142, E140, E125, E133, E130 and E134 (X); so do the mode dial and playback on E144, E137, E125 and
   E133.

   *The WB and ISO brackets* do not stop under camapp 3, as findings 199 and 210 had it for "the other brackets"; they
   had no test. The application asks for one picture (command 11) and for one still, and REC_IMAGE makes the three files
   of it (finding 186), with the maker note's WhiteBalanceBracket or the Exif ISO of each. WB A-B, WB G-M and ISO, two
   presses each, on the 13 bodies.

   *Focus BKT.* To the application its series is a sequential's: command 11, a command 12 for each further frame, and
   the stop at its number of shots. S-TAKEPIC now makes the lens's drives of finding 207 in it, the first before the
   first exposure and one before each further frame. The range's end ends the series, and the requests left are answered
   as not taken. On E144 a chart at 1 m gives four files at 1.000, 1.065, 1.139 and 1.225 m, and the lens goes back. It
   works so on E144 and E148 and, with `OM_EMU_LENS=native`, on E139, E134, E125, E137, E140 and E142 (X). A series that
   starts at an end of the lens's range is finding 220's. A charge time stops by name, and so does S-LENS.

   *What the application asks for the others* (E144, the refusal taken out in a probe): the requests E143's makes.
   - The ART bracket: one picture, then a still request of Mode 4106. The first release after the setting asked 4097.
   - HDR1: one command 11, three commands 12, then a request of Mode 4108 that names the four shots.
   - Multiple Exposure of two: the first shot with 8193 and 4097, the second with 8194 and the first shot's number, no
     file yet.
   - The FL bracket: one picture a press and one still of Mode 4097. Its frames differ in the flash, which the lab does
     not have.

   So TAKE's side is there. What was missing was the shot record's fields for them and REC_IMAGE's merge of these modes:
   finding 219 has both. The FL bracket stays refused, at the request.

   *An AE bracket from the settings alone, in a sequential drive,* stays refused on seven bodies, and nothing a camera
   does is lost by it. E130, E133, E140 and E142 have the AE bracket at the dial's AP alone, and that one works (finding
   210); outside AP the application's sequence has no attribute that asks for a picture (finding 199). On E145, E129 and
   E132 no menu makes one; the lab would have to write MODE_AUTOBKT itself, and the application would ask for more
   frames than the bracket has.

   *The event `0x04080050`* follows the done event of a series' first frame. The two conditions (D,
   `0x5029e1f7..0x5029e21d`) are the drive byte `0x620d0bbe` at 1 or 2, a sequential drive, and the frame count
   `0x620d0b9c` at 1; the count goes up at each frame's start (`0x5029de83`). S-TAKEPIC posts it now. On E125 a table
   gives it the number 362 beside `0x0408003d` with 368 (`0x50aebb34`, D; the same pair on E134, `0x50b67148`); what
   takes that is not read (?). Nothing in the tests changed with it. The code has a second place that posts it, once a
   release (`0x502ac2e1`, D), not read further. *`0x04080037`* comes in the place of 35 when a dark frame follows
   (`0x5029fa42..0x5029fa65`, D); finding 214 posts it with LIVE TIME's.

   *E148's slow custom timer* is the lab's, not the application's. After each picture E148's application sends DISPLAY
   the commands 13 and 14, which start the histogram. DISPLAY's answer to its command 18, sent about them, reaches it
   only after these two, and the next timer starts then (I, from the order in time). The histogram of the picture before
   never ended, because these bodies' VSC model had no histogram unit. The driver looks at its busy word `0x620c86d8`
   every 10 ms (E148 `0x501824f5..0x50182526`), gives up after some 120 ms and logs `0x37001303` (`0x5018250d`).
   S-HISTWAIT's 50 ms for command 15 came before each picture. E144 does not start the histogram there, and has neither.
   Finding 213 gave these bodies the unit, so the run ends (S-HISTEND). The timer's pace was not measured again.

   *Body by feature* (yes: its files, with a test or a finding; name: stops by name; -: not on the body or no menu
   found; the findings give what is not from here):

   | feature | body | camapp 1 | camapp 3 |
   |---|---|---|---|
   | single picture, 2 s and 12 s timers | the 13 | yes | yes |
   | custom self timer | the 13 | yes | yes, E125 at both values of 678 |
   | sequential, both shutters | the 13 | yes | yes |
   | AE bracket | E144, E148, E139, E134, E137, E125 | yes | yes, also in a sequential drive |
   | AE bracket at AP | E130, E133, E140, E142 | yes | yes (210) |
   | AE bracket by the settings alone, sequential | E130, E133, E140, E142, E145, E129, E132 | yes | name; no camera screen makes it |
   | WB A-B, WB G-M, ISO bracket | the 13 | yes | yes |
   | HDR bracketing | E144, E148, E139, E134, E137, E125 | yes (207) | yes (207) |
   | HDR1, HDR2 | the same six; HDR1 at AP on E130, E133, E140, E142 | yes (219) | yes (219) |
   | ART bracket | the 13 (by the setting) | yes (219) | yes (219) |
   | Multiple Exposure | the six; AP on E130, E133, E140, E142 | yes (219) | yes (219) |
   | FL bracket | the 13 (by the setting) | name | name, no flash |
   | Focus BKT | E144, E148 | yes (207) | yes |
   | Focus BKT, the native lens chosen | E139, E134, E125, E137; AP on E140, E142 | yes (220) | yes (220) |
   | Focus BKT with S-LENS | those six by default, E130, E133 | name | name |
   | BULB | those with a B | yes | yes |
   | Pro Capture | E144, E148, E139, E134, E137, E125, E145, E129, E132 | yes (209) | yes (214) |
   | LIVE TIME | the ten with it | yes (208) | yes (214) |
   | LIVE COMP | the 13 | yes (217) | name after its first frame (214) |
   | High Res Shot, tripod | E144, E148, E139, E134, E137, E125 | yes (218) | name |
   | PLAY | the 13 | yes | yes (213) |
   | any shot | E118, E120, E122 | yes | yes (216, with its own list of stops) |

   *Run.* `test_takebkt.mjs` (new) 19/19 on each of the 13 bodies; control: without REC_IMAGE's task the ISO bracket
   stops by name. `test_takeold.mjs` on the 13 (E125 21/21; controls: the mutants `takepic-no-once`, no picture, and
   `no-uiout`, the full queue; ten half presses in S-AF on each body, the mutant `afstate-any` on E144 and E148).
   `test_takeseries.mjs`, units 17/17, on the 13. `test_focusbkt_old.mjs`, units 10/10, 32/32 on E144 and E148, 4/4 on
   E125. `test_recimage_old.mjs` on E144 and E142; `test_hdrbkt_old.mjs` on E144, E130 and E134; `test_procapold.mjs` on
   E144, E145 and E148; on E143 `test_takepic.mjs`, `test_take_ready.mjs`, `test_silentseq.mjs`, `test_selftimer.mjs`
   and `test_bulb.mjs`; `test_standins.mjs --units`; `test-pure.mjs`.
   **Golden.** Not run. No session is expected to move (D: the changes are for bodies of `old_shot` under camapp 3
   alone, and golden.json is E143's).
   **Open**
   - What takes `0x04080050` on E125 and E134, and when the second place posts it.
   - Focus BKT's charge time.
   - With `--audio off` E143, E146 and E147 stop as E144 did: AUD_EXEC is full at the fifth focused half press (the
     sixth under camapp 1), with the TAKE route native or stood in (X). It is older than this finding. It wants what
     AUD_MAIN does with UI_OUT's command 2 and its end, or no beep, where the lab does not run it.

216. **TAKE's request protocol on E118, E120 and E122: pictures under camapp 3 on the last three bodies** (2026-12-28,
   `src/fw/facts-takeask.mjs` takeProtocolOld, `src/fw/facts-imglib.mjs`, `src/fw/facts-bootpart.mjs`,
   `src/lab/imglib.mjs`, `src/lab/camapp.mjs`; D on E122 unless tagged). Findings 192 and 198 gave the 13 other bodies
   before the OM-1 their pictures under `--camapp 3` and left the E118 family out, because no rule read its TAKE. Camapp
   1 stays the default on the three.

   *The protocol is the same, the code about it is not.* TAKE_MAIN's state table has the states of the other bodies by
   name, with the same commands (Idle takes 0, RdyTrig2Wait 11, 12 and 18, Standby 11), and TAKE posts the same module
   events. The five parts of the protocol have these places:

   | part | E118 | E120 | E122 |
   |---|---|---|---|
   | TAKE_MAIN's loop, which names the state table | `0x50201055` | `0x501f904f` | `0x50213826` |
   | the API's direct post: OlyQeWr's return | `0x502b4a70` | `0x502a93e9` | `0x502cdd23` |
   | take-ready `0x04080032`, RdyFcsRdy2's token 13 | `0x502250c2` | `0x5021c685` | `0x502397b0` |
   | take-complete `0x04080033`, a function StlEnd2 registers | `0x50218d4f` | `0x502105e6` | `0x5022c771` |
   | take-free `0x040800f0`, REC_IMAGE's publish | `0x504f7af5` | `0x504d166f` | `0x50510de4` |
   | api_rec's allocation of a shot, and its free | `0x502c36eb`, `0x502c3738` | `0x502b8399`, `0x502b83e6` | `0x502e4977`, `0x502e4a13` |

   What differs from the other bodies:
   - *The request's packet.* The take API builds it on its stack: the reply queue at +4, the kind at +8 (the default
     branch `0x502ed569` and `0x502ed661`; E120 has it twice).
   - *TAKE_FUNC 29.* API 0x200ca sets a byte (`0x5021937d`) and posts nothing; E118 and E120 have no such API. So
     S-MODPOST has the take API's control 0x40 and the stops there, not this one.
   - *REC_MAIN's parameter block.* Nine handles start at +4, and the fields after them stand closer together. The rule
     reads each one's place from the trace that names it (`usDst` +50, `usSrc` +48, `usDstViewJpeg` +54, `usWholeHw`
     +56, `usAreaHc` +60, `usAreaHw` +64, `usMultiNum` +74, a halfword; the Mode at +40).
   - *afResult.* On E120 and E122 the callback's span holds a second function with the same two codes; the first is
     TAKE_FOCUS's.

   Each form is found once on each of the three images (X). The five facts come together or not at all, and
   `takeProtocol` still refuses the three, so nothing changes on another body.

   *What more a picture needed.*
   - **S-IMGLIB** (new, the three bodies). Before it asks REC for the rec view's image the application makes the view's
     element black, by the image library. On the other bodies before the OM-1 its unit is the imgpro unit; here it is
     another block, at `0x9e000000`, which the lab does not model, and the session stopped at its first register
     (`0x50492266` writes `0x9e00011c`; X). A copy and a fill are requests of kind 12 and 13 to one function that
     returns when the work is done (`0x504a1d69`; E118's builder of a fill `0x504869e0`, E120's `0x50462895`, E122's
     `0x5049e794`). The lab stores the fill's 32-bit value there, over a range or over the rows of a rectangle, and
     answers 0. Every other kind goes on to the library and stops at the block as before.
   - **S-USTART5** (new, E120 alone). The application reports how far its start has come to the boot. On E120 the first
     report, `0xffffff`, also has the boot wait for the part of the image under way, load part 7 and start the task
     USTART5 (`0x5016bdfe`..`0x5016be5e`). The lab has the whole image in memory from the start, so the wait never ended
     (X: all tasks blocked). The report's bits are now set in the word that keeps them (`0x61843f4c`) before the
     application's main thread runs. E118 and E122 only keep the bits.
   - H-SERVSTART starts SERV_MAIN on the three (init and task E118 `0x504f042f`, `0x504f044d`; E120 `0x50df8bed`,
     `0x50df8c0b`; E122 `0x50591050`, `0x5059106e`), and the rec view's bank is on the bus, as in finding 192.
   - The rec view's callback has id 294 here too (X). There is no stage word, so S-STAGE9 is not used.

   *Result (X).* `--camapp 3` on the three. The phases are those of the bodies without a sequence controller: 1 at rest,
   4 at S1, 10 with S2 held, 1 after the releases.

   | what | E118 | E120 | E122 |
   |---|---|---|---|
   | six full presses in one session | 6 files | 6 | 6 |
   | self timers of 2 s and 12 s | 1 each | 1 each | 1 each |
   | custom self timer, 3 frames, setting 678 at 0 | 3 | 3 | 3 |
   | sequential, mechanical and electronic (31, 32) | at the speed setting's rate | the same | the same |
   | AE bracket of 3 frames, held or three presses | 0, -1, +1 EV | the same | the same |
   | BULB, at M past the slowest time | one file with the time held | the same | the same |
   | a shot with MODE_RECVIEW 30 | has its image | the same | the same |
   | HDR bracket of 3 frames (finding 207), short press or held | 0, -2, +2 EV | the same | the same |
   | LIVE TIME (finding 214) | one file with the time held | the same | the same |
   | HDR1 (finding 219) | one file of four frames | stops by name | one file of four |
   | Multiple Exposure of two, the ART bracket (finding 219) | one file; 16 files | one; 15 | one; 16 |

   Each release has one take-complete, every shot is freed, and MENU and S1 in S-AF work after the pictures. The
   electronic drives ask for their frames one by one (command 12) where the other bodies ask once (command 18). On E118
   and E120 they expose 1/160 s F7.1 where the single picture has 1/250 s F5, both at ISO 200 (X; what chooses it is not
   read). On E118 the dials change the shutter with the Fn lever at 1 (finding 208).

   *What stops by name.*
   - The custom self timer while the setting 678 is 1, its start value: the sequence focuses once more as the timer runs
     out (E118 `0x50820753`, E120 `0x507cb4ae`, E122 `0x5080ffc6`) and waits for three marks (E122 `0x5081c819`), as
     E125's does (finding 210).
   - High Res Shot on E118 and E122 (drive 36), at S2's command 11. E120 has none.
   - HDR1 on E120 (MODE_BRACKET_HDR, setting 472, at 30), as the first frame is asked for. After the four frames the
     application reports the merge's progress through an object it has not made there, and would call a method at
     address 0 (`0x507cda1b`, X; why it is not made is not read). HDR2 stops there by the same test.
   - LIVE COMP. Its take-ready has the kind 0x2000 (X on the three and E144); unanswered, the sequence waited in phase 3
     for good, without a message: no picture, MENU dead, and no picture at P afterwards (X, E122). Finding 214 answers
     it. Then E122 stops at the merge of the second frame, as the other bodies do. On E118 and E120 the application asks
     for no series after the preparation, and the second S2 stops by name (X; why is not read).

   *PLAY after a picture* goes to `SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE`, as under camapp 1 (X). The other 13 run the play
   module itself since finding 213. Here it is still S-PLAYSEQ's, but under camapp 3 each request goes on to the
   firmware's own play component, so a request had two answers. Now each has one (X, the three):
   - *Questions about the picture* (its number, type and record, the histogram, the enlarged view, the index) end with
     the lab's answer. The component has no module to ask: its reply replaced the lab's (the date, exposure and size
     were 0), and for the histogram none came, so INFO's Detail held the application's main thread for good (E122
     `0x5073fa2d`, the wait `0x5092f46d`; D, X).
   - *An erase* is the component's: it deletes the picture (E122 `0x508c094b`, D) and finishes the request. The lab also
     deleted by the same index, which took the next picture, or stopped with the status 0x5702 where there was none, and
     its second finish left the GUI at No Picture with pictures on the card. The lab now checks that the picture shown
     is the one gone, and stops by name otherwise. The same held on the 13 other bodies while S-PLAYSEQ was theirs (X,
     E144, E130 and E137).
   - *A fill by S-IMGLIB over the lab's test frame* (the wizard's dialogs make their page black, E122 `0xae47d3c0`) is
     known to the display's check of that frame, which stopped the session at the wizard's Protect.

   With the same keys INFO's three displays, the enlarged view, the index and the screens after a deletion are camapp
   1's to the pixel. Three screens are not: the first one after PLAY has no date (the component finishes the start
   before the lab has the card's list, I; it comes with the next draw), and the wizard's Erase and Protect, whose empty
   picture has the firmware's fill (Y 11) in a corner where camapp 1 has 0. Protect sets the picture's attribute as
   under camapp 1.

   *A shot after INFO's Detail* stops by name at the rec view (S-RECVIEW, the display form 1): the rec view follows
   playback's INFO display and is then a small picture with its highlights and shadows marked. REC compares the form
   with 2 and 3 alone on the 19 images (D), but the display's highlight unit is on for the image plane 2 (X, E122),
   which no composite has. E143 stops there too with MODE_RECVIEW 30, and E130 and E137 (X), so it is not the family's
   own; two more presses of INFO avoid it.

   *Controls.* With the component's answers in place of the lab's (`play-component`) INFO stays at Detail; with the
   erase made by both (`erase-twice`) one Delete takes two pictures. Without S-IMGLIB (`no-imglib`) the first shot stops
   at `0x9e00011c`; without S-USTART5 (`no-ustart5`) E120 does not start; without TAKE_MAIN's reply S2 stays in its
   phase; without SERV_MAIN the AF module's queue fills. Images with one byte of a form changed are refused by the
   form's own rule: four on E118 and E120, three on E122.

   *Run* (all passed; LIVE TIME, HDR1, Multiple Exposure and the ART bracket are in `test_takelive.mjs` and
   `test_several_old.mjs`). `test_takeold.mjs --forms` (the 19 images, 97 checks); `test_takeold.mjs` on E118 (19), E120
   (20), E122 (19), and on E144 and E125 (18 each); `test_takeseries.mjs` on E118 (31), E120 (30), E122 (31), E144 (30),
   E148 (32), E139 (30), E134 (31), E137 (31) and E142 (34), and on E125 (25) before LIVE COMP's stop;
   `test_hdrbkt_old.mjs` (21) and `test_exifold.mjs --session` (5) on the three; `test_standins.mjs`; `test-pure.mjs`.
   After the review's fixes: `test-pure.mjs --facts`; `test_takeold.mjs` with the playback part on E118 (71), E120 (72)
   and E122 (71), on E144 (18), and `--forms`; `test_takeseries.mjs`, `test_hdrbkt_old.mjs` and `test_exifold.mjs
   --session` on the three; `test_facts.mjs`, `test_webopts.mjs`, `test_recview.mjs`, `test_standins.mjs`; under camapp
   1 on E122 `test_erase.mjs`, `test_playedit.mjs` and `test_playzoom1.mjs`.

   **Golden.** No session is expected to move (D: the new facts are the three bodies' alone, and golden.json is E143's).
   Golden was not run.
   **Open**
   - Playback under camapp 3 on the three: the first screen's date, the corner of the wizard's empty picture, movies
     (not tried), and the wizard's Rotate, which the lab refuses under camapp 1 and which is not refused here (what it
     then leaves on the card is not checked).
   - The rec view's form 1: the highlight unit on the image plane 2 (every body, X on E143, E118, E120, E122, E130,
     E137).
   - The block at `0x9e000000`: the library's copies and its other requests stop at it.
   - The custom self timer with 678 at 1. Finding 215 has the three events for E125; TAKE's senders of them were not
     looked for on the three.
   - LIVE COMP's series on E118 and E120, HDR1 on E120, High Res Shot. The focus bracket was not run on the three, which
     have S-LENS (finding 220).
   - Why the electronic shutter's exposure is a third of a step lower on E118 and E120.

217. **LIVE COMP's picture on the 16 bodies of control camapp 1, and LIVE TIME's as it grows** (2026-12-28,
   `src/lab/liveshot.mjs`, `src/lab/rawscene.mjs` `addedRaw`; X unless tagged, addresses E143's unless a body is named).
   Finding 208 left LIVE COMP prepared and stopping by name after its first frame, and LIVE TIME with the metered
   picture. Both now show their picture on the live view while they are open and write it to the card.

   - **How the bodies before the OM-1 merge (D).** As E143 does (`docs/hle-gaps/4.3.md` 4.3.107). TAKE's merge job
     builds a record with the frame before, the new one, the picture so far and a target; the image library's record
     function hands it to the DSP driver, which submits one job. The library function has one form on all 19 images:

     | | merge job in TAKE | library function | driver's submit |
     |---|---|---|---|
     | E143 | `0x503a146a` | `0x504902e8` | `0x504262fc`, job 2 |
     | E144 | `0x5028f9ec` | `0x50362b87` | `0x50307574`, job 2 |
     | E148 | `0x5028f5a6` | `0x503675fd` | `0x5030b8a9`, job 2 |
     | E139 | `0x5028a79a` | `0x5035e846` | `0x50304a63`, job 2 |
     | E137 | `0x50286725` | `0x50351089` | `0x502f72fc`, job 2 |
     | E134 | `0x502a3516` | `0x503798fa` | `0x50320339`, job 2 |
     | E130 | `0x5028fdce` | `0x5035ab3e` | `0x50301217`, job 2 |
     | E142, E140, E133 | not looked up | `0x50332688`, `0x503404e4`, `0x5034cec6` | `0x502dd9f0`, `0x502ec00b`, `0x502f2fc5`, job 2 |
     | E125 | not looked up | `0x5036d1e9` | `0x50313378`, job 2 |
     | E145, E129, E132 | not looked up | `0x5034592d`, `0x5032de24`, `0x50330c01` | `0x502e81c1`, `0x502d4328`, `0x502d617c`, job 2 |
     | E118, E120, E122 | not looked up | `0x50487e75`, `0x50463d2a`, `0x5049fc29` | `0x5045f7ac`, `0x5043bca8`, `0x5047878c`, number 6 of another list |

     So there is no second way to model. On E143 the job's program is read since (`docs/hle-gaps/4.3.md` 4.3.119): each
     frame has half the composite time, the light of two is added, and the sum replaces the picture so far where it is
     brighter there and round it. These bodies' programs were not read. The lab's merge under camapp 1 keeps the
     brightest value of each pixel (A-LIVECOMP-1, I). The frame's record has its flag bit 1 at every second frame (E130
     `0x5028fd08`): every second merge is counted and shown, as E143's screen does.
   - **The frame time at AP (D, X).** TAKE's function for it (`0x503bb3b0`; E144 `0x502a6ded`, E130 `0x5029062c`, E134
     `0x502ba2d8`) takes property 41002, the exposure plan's Tv, in a mode that sets the exposure itself, and
     MODE_COMPOSITE_TIME otherwise. The Tough bodies' reads 41002 alone (E145 `0x502874fc`), the E118 family's and
     E125's the setting. The screen reads the plan too, which was the "1/2sec" beside a setting of 1 s. The lab now
     takes the plan's at MODE_EXPOSE 200, 204 and 209 and the setting in M.
   - **The reference** is E143's own sequence under camapp 3. A series of 1/2 s frames, stopped in its fifth: the count
     goes to 1 at the second frame and to 2 at the fourth, each with an UPDATE_LIVEBULB of its own; at S2 the open frame
     is dropped, then NR_EXPOSE, 0.5 s later NR_UPDATE and END_NR_EXPOSE, END_EXPOSE, START_THROUGH_IMAGE_PROCESS,
     END_SHOOTING_PICTURE and the file. With MODE_NR off there is no NR_UPDATE and no dark frame. Stopped before the
     second frame: NR_UPDATE, END_EXPOSE and no file. The prepared state is gone after each, and at MENU.
   - **The change.** Under camapp 1 TAKE allocates no shot, so there is no buffer of the camera's to fill. The lab makes
     each frame as a Bayer frame of its own, at the picture's size, of the scene over that frame's part of the exposure
     (`scene_span`, S-LIVEEXP, A-LIVEEXP-1, A-RAWSCENE-1). The preparation is one dark frame, as E143's request has it
     (4.3.119; I on the other bodies). LIVE COMP merges its frames (`brightestRaw`, S-LIVECOMP), LIVE TIME adds them
     (`addedRaw`): one readout at each half press and one at the end. The picture so far goes to the live view's plane,
     and the last one is the file's, the playback's and the rec view's. MODE_COMPOSITE_LIMITER's minutes (property
     36306) end a series as a press does. MENU gives the preparation up.
   - **A bug found with it.** On E118 LIVE COMP's first file had an ExposureTime of 0/0: the record fills that run after
     S-EXIFPRM kept the measured time only where Tv was BULB's. It is now kept for every shot held open
     (`src/lab/rec.mjs` `exif_shot.measured`); E120 and E122 give 100/100 too.

   - **PLAY in a series.** The application's shooting service ends at PLAY only where the phase query (`0x50ab57e9`)
     answers 101 or 100 (`0x50ad7ea6`, `0x50ad7eb1`, D). Without a sequence controller it answers 100, and the
     application carried a PLAY pressed in LIVE COMP out at END_SHOOTING_PICTURE, before the picture was recorded: "no
     picture" with a file on the card, or the picture before (X, E144, E130, E143). E143's own sequence is at 106
     through an open LIVE COMP, LIVE TIME and BULB and at the start of the dark frame (X). S-RELSEQ now answers 106
     while LIVE TIME or LIVE COMP is open. PLAY in the series and in the dark frame then changes nothing on E143
     (`--camapp 1`) and the 13 bodies with M that were run, as on E143 under camapp 3; MENU neither (E144, E130, E143).
   - **ExposureTime on E143, E146 and E147 with `--camapp 1` (X).** Their EXIF set runs natively, and the record's
     measured time (+38212) is 0 there: a shot held open had 0/100, LIVE COMP 0/0. The lab now writes the time it was
     open, or one frame's, after the set, in the set's own form (n/10 over 100, `0x5042c3a6`) at the offset the bulb
     store names (`src/fw/facts-controls.mjs` `exifTimeAt`: +4152 on the three).

   *Result (X).* A dark room with a lit window that moves past the lens. LIVE COMP was stopped in its fifth frame, LIVE
   TIME had one half press:

   | | LIVE COMP | LIVE TIME |
   |---|---|---|
   | E144, E130, E118 (the test) | one file with the trail, 100/100 s | one file, the light of all its readouts |
   | E139, E137, E134, E142, E140, E133, E125, E120, E122 | one file with the trail, 100/100 s, count 2 | one file, 213/100 or 216/100 s |
   | E148 | the same, 50/100 s | one file, 213/100 s |
   | E145 (the test, by its scene menu) | one file with the trail, 400/100 s | not on the body |
   | E129 (MODE_EXPOSE 200 written by the lab) | one file with the trail, 400/100 s, count 2 | not on the body |
   | E132 (the same) | one file, 3/100 s | not on the body |

   On E132 the plan was still P's 1/32 s after the write, so that row says nothing about its frame time.

   *Run.* `test_liveshot.mjs`: units 14/14; LIVE COMP 21/21 on E144, E130, E118 and E145; LIVE TIME 12/12 on E144, E130
   and E118; the rule 4/4 on each; the time of a shot held open (`--held`) 8/8 on E143, E146 and E147. Controls: the
   mutants `livecomp-last` (the new frame alone: no trail), `comp-menu` (MENU keeps the preparation), `comp-prepare`,
   `comp-setting` (the setting's frame time on E145), `no-livetime`, `no-liveupdate`, `live-phase` (PLAY opens the
   playback at the series' end; not on E145, whose application keeps no PLAY there, X, why is not read) and
   `no-heldtime` (0/0 or 0/100); and the file's light without one of LIVE TIME's readouts.

   **Golden.** Nothing should move: no recorded session releases at these settings. `golden.mjs` was not run.

   **Open.**
   - The messages "Preparing for composite shooting. Please stand by." and "Noise reduction in progress." are not drawn
     under camapp 1, E143's included; the screen stays black for the dark frame. getDarkFrameState (`0x50ad99e1`) asks
     the settings and the prepared state alone (D). None of these brings the text (X, E143): the attribute words as
     camapp 3 has them, attribute word 4 at 1, the phase query at 106, 107, 108 or 110, a running time of 0.5 or 1 s,
     NR_EXPOSE 50 to 200 ms later, the function states 8, 13 and 16 at 1. State 9 at 0 with them stops the session
     (S-TAKEOVER's scope). What the GUI asks is not known (?).
   - The merge by the program's arithmetic, with frames of half the composite time, as E143, E146 and E147 have it under
     camapp 3 (4.3.119), and whether the older bodies' programs are the same.
   - The camera takes a nominal frame time from a table (625 ms for 631, 60 s for 64), the lab the computed one.
   - LIVE TIME has no dark frame, as BULB has none, and its picture grows at half presses alone: the readouts at the
     interval of MODE_LIVE_MENU_TIME are not made (finding 208).
   - PLAY pressed in a long exposure of a set time (4 s in M) under camapp 1 opens the playback when it ends, on E144
     and on E143 with `--camapp 1`; E143's own sequence is at 106 there too and ignores it (X). S-RELSEQ still answers
     100 in such an exposure: older than this change, and every release under camapp 1 goes that way.
   - In BULB the query answers 100 as well, where E143's own answers 106 (X); PLAY is ignored there all the same.
   - Without the live view (`scene` off) neither has a picture of its own, as before.
   - LIVE COMP's merge under camapp 3 (finding 214).

218. **High Res Shot on a tripod before the OM-1, under control camapp 1** (2026-12-28, `src/fw/facts-hires.mjs`,
   `src/lab/rec.mjs` hires_shot, `src/lab/camapp.mjs` release_highres, `src/dev/bus.mjs` halves; X on E144 and E139
   unless tagged). Open since finding 209: S2 at the drive of High Res Shot stopped the session by name on E125, E134,
   E137, E139, E144 and E148. Now one press takes eight frames and writes one JPEG of the body's own High Res size. The
   handheld form still stops by name, at S2, with what is missing.
   - *What comes out.* At the quality the mode sets (MODE_QUALITY 10), the settings give 10368 x 7776 on E139 and 8160 x
     6120 on E125, E134, E137, E144 and E148. The file has that size, with the lab's scene in it, and an ordinary
     picture and PLAY work after it.
   - *What REC asks.* The packet has Mode 4108, eight shots from +56 and their count at +236 (E144 `0x503fea72`, D). REC
     takes it for a tripod's when the shot's record has 20 in the byte of the kind (E144 `0x50401aa3`, D; 22 is the
     handheld form, `0x502a7ee0`, D). TAKE's fill of the record reads quality, size and compression from the settings
     33089, 33121 and 33105 (E144 `0x502a7309`, D). `hiresRecord` reads all these places from the image; it finds them
     on E118, E125, E134, E137, E139, E144 and E148.
   - *Two requests to the image library.* The first names the eight Bayer frames (pitch 5240, 5240-pixel lines as 5184 x
     3888 are used) and one composed frame (pitch 10400, 10384 x 7792). The second develops the composed frame into the
     file. The composed frame and the file lie in MM's pool of the type 20, past the lab's DRAM: `hiresPool` reads its
     base and size, and gives the boards' `hires_pool` on E143, E146 and E147. The lab backs it on the bus from the
     first such picture on.
   - *The composition is the lab's* (S-HIRESCOMP, A-HIRESCOMP-1), the same arithmetic as the OM-1's (hle-gaps/4.3.md
     4.3.97, 4.3.102), in these pitches. The scene is drawn anew for each place of the sensor (A-HIRESCOMP-3). On E139
     stripes of a pixel and a half of the sensor are in the file; the mutant hires-noshift loses them.
   - *The bus window.* REC writes the file's header, and REC_FILE reads the file, through the window at 0xb0000000 and
     0xb8000000. These bodies keep its registers `0x98100058` and `0x9810004c` as a halfword of four 4-bit places, one
     for each 128 MiB from 0xa0000000 on, and move the upper two windows (E144 `0x500483a1`, back `0x50048559`; E139
     `0x50049864`, `0x50049b57`, D). At rest the high byte is 0x76. The lab takes this form from the first High Res Shot
     on (A-BUSWIN-1); the low byte stays 0x14, whose value on a camera is not known (?).
   - *The frames.* S-RELSEQ takes eight with the electronic shutter, however short the press. Each starts where the one
     before ends (I): the time the sensor needs to move is not read. The callbacks are those of one picture.
   - *Handheld: the blocker.* With 22 in the record's kind, REC composes nothing. Its only library request is already
     the development to 8160 x 6120 (probed on E144 and E139). So the merged frame has to exist before REC: ISEQ makes
     it in tasks of its own (ISEQ_PMAI, ISEQ_PPRO, ISEQ_PC1, ISEQ_PC2, ISEQ_PIF; D, by name). One of them hands work to
     a second processor (I, from the names `iseq_pixshift_sr_asic_if_*` and `sys_sasic_cmd_snd`). The lab has no model
     of it. The number of frames, the protocol and the form of the merged frame are not read (?).
     MODE_PIXSHIFT_SR_HANDHELD (property 7729; setting 1679 on E139, 1680 on E134 and E144, 1708 on E148) starts at 1 on
     E139 and E144, so there the drive as first chosen is handheld: set it to 0 for the tripod's. It starts at 0 on E134
     and E148; on E148 the button with High Res Shot as its function sets it to 1 (X). E125 and E137 have no such
     setting. The walks' table of known stops keeps E144's and E148's scripts for this form; E134's passes now.
   - *The second card.* On E134 its data go over the slave ASIC (S-SASICFILE), whose transfer now reads MM's pool on the
     bus as the first slot's DMA does; a High Res Shot saved there writes 8160 x 6120 (X). E139's second slot has a port
     of its own.
   - *Still refused by name.* E118 and E122 (no rule finds the functions that move the bus window there); an AE bracket
     or Focus BKT with it, and the white-balance, G-M and ISO brackets, whose pictures REC_IMAGE makes in Mode 4108 in a
     way that is not read; a self timer with it, and on E148, where High Res Shot is a setting beside the drive and
     stays at 1, a sequential drive (X at the drives 4, 5, 34 and 11; what the camera takes then is not read, ?); a save
     mode other than Standard, as for any picture of these bodies; a session without a card; every body under camapp 3
     (finding 209).
   - *The aspect.* At any MODE_ASPECT_RATIO the file has the 4:3 size (X, E139 and E144 at all five values), with the
     whole scene in it (X, E144 at 1, 3 and 9): in Mode 4108 REC leaves the packet's ImgAspect at 1 while the shot's
     record has the setting's value (X, E144), although its size table has rows for the others (E144 8160 x 4592 at
     16:9, X). Whether the camera's own request changes that is not read (?).
   - *Assumed.* TAKE's shot is one for all eight, named eight times (H-SHOTALLOC): MM has five Bayer blocks in the mode
     the lab leaves it in, and the mode the camera uses is not read. The levels are the lab's: black 256, white 4095,
     gains of 1. With RAW + JPEG chosen the JPEG alone is written (S-NOORF).
   - *Run.* `emu/test/test_hiresold.mjs`: units 5/5, and 16/16 with OM_EMU_MODEL one of the six; rules 21/21 on the 19
     images; sessions 12/12 on E139, 10/10 on E134, E144 and E148, 9/9 on E125 and E137; what is on beside it (cases)
     12/12 on E148, 6/6 on E134, 4/4 on the other four. Controls: the mutant hires-noshift, and `hiresRecord` on E144
     images with the kind's test changed and doubled. `bin/test.mjs` runs units and rules, the sessions of E139 and
     E144, and the units and cases of E148 and E134.
   - **Golden.** Not run. No session is expected to move: the new paths start at a High Res Shot before the OM-1.
   - **Open.** (1) The handheld form, above. (2) Which unit composes the eight frames, and its arithmetic. (3) The time
     between two frames. (4) MM's mode for eight Bayer blocks. (5) High Res Shot under camapp 3. (6) E118 and E122. (7)
     A sequential drive under camapp 1: with S2 held 0.4 s at drive 11 on E144, the first of three pictures is recorded
     before the lab keeps its scene, the other two after (one probe). What that first file shows was not looked at. High
     Res Shot had the same order, and its first frame was black until it was put right. (8) What the camera does with a
     self timer, a sequential drive on E148, or a bracket of REC_IMAGE's beside High Res Shot. (9) The aspects other
     than 4:3, above.

219. **HDR1, HDR2, Multiple Exposure and the ART bracket before the OM-1** (2026-12-28, `src/fw/facts-bracket.mjs`,
   `src/lab/camapp.mjs` `release_picture`, `src/lab/rec.mjs` `old_several`, `src/lab/multiexp.mjs` `sumPictures`; X
   unless tagged, addresses E144's unless a body is named). Finding 207 left them stopping by name on the 16 older
   bodies. They write their files now, on every body whose application takes the setting.

   *Who asks for them.* Under control camapp 3 the application itself, with the requests E143's makes: command 16 to
   REC_EXEC_MAIN's queue with Mode 4108 and the four shots (HDR1, HDR2), Mode 4098 and then 4097 (Multiple Exposure: the
   two shots into a third, then that one's file), Mode 4106 (the ART bracket). S-TAKEPIC had the answers for E143
   (`docs/hle-gaps/4.3.md` 4.3.79, 4.3.80) and refused before it came to them. Under camapp 1 no part of the lab makes
   such a request, so S-RELSEQ has the picture recorded with the last frame.

   *What REC_IMAGE needs (D).* Its task takes the same packet as on E143, once two blocks say that the picture is of
   several frames: the shot's record, which TAKE's fill writes, and REC's packet. `severalFields` finds the places by
   the instructions that write or read them, once on each of the 16 images:

   | | E144 | what |
   |---|---|---|
   | HDR kind, merge kind | +28808, +29456 (`0x502a7e96..0x502a7eaa`) | property 59665 (1 HDR1, 2 HDR2, 3 a bracketing); 11 where that is 1 or 2 |
   | frames, Auto Gain | +28814 (`0x502a77ea`), +28815 (`0x502a77d7`) | properties 6209 and 6225 |
   | MultipleExposureMode | +7462 (`0x502a8578..0x502a859c`) | bit 1 where property 10401 is 1 |
   | ART switch and list | +29488, +29490 (`0x502a8f84`) | property 53649; entries of 44 bytes, the first the camera's own mode |
   | packet: count, shots | +236 (`0x503f2af9`), +56 (`0x503f928f..0x503f92c1`) | the merge's number of frames and their shots |

   An entry of the ART list is 22 bytes on E118 and E120, 54 on E122, E125, E129, E130 and E132, 46 on E140 and E142 and
   44 on the others. E118 and E120 count the ART bracket's files in the packet and not in the record: a list of modes at
   +108 (E118 `0x504f2d25`). The fill of the ART list is TAKE's own function, run natively.

   *The frames of HDR1 and HDR2.* TAKE's plan adds a step to the single picture's Tv, from a table by the frame's place
   and the HDR kind (`0x50413641..0x50413657`, D), and then holds the result to the shutter's times. It does so only
   between the start and the end of a bracket that TAKE_MAIN calls (the byte `0x62134e04`: set at `0x504415c6`, cleared
   at `0x50441657`, tested at `0x50441dbf`) and in the exposing phase (the low four bits of `0x62134a96` 5 or 6,
   `0x50443eb8`; D). The lab does not run TAKE_MAIN there, so it writes the two bytes for the frame's plan, runs the
   plan's own calculation and puts them back (`merge_plan`, S-AEBKT). `mergeBracket` reads both places, once on each of
   the 16 images; the E118 family has the phase alone, behind a pointer (E118 `0x505bb452..0x505bb461`). At EV 19, where
   E144 and E148 plan their shortest time (Tv 3328), HDR1's frames are 3328, 3328, 3200 and 2944. Before the press,
   after the last frame and with S1 down the plan is a single picture's. The tables, read in a session of each body, in
   EV:

   | | HDR1 | HDR2 |
   |---|---|---|
   | 13 bodies | -1.5, -0.5, 0.5, 1.5 | -2, -0.5, 0.5, 2 |
   | E118, E120, E122 | -1, 0, 1, 2 | -2, 0, 2, 4 |

   The file has the exposure from before the steps: TAKE's fill copies the plan as the bracket began into the merge's
   record (`0x50443608..0x50443624`, D), and REC_IMAGE takes the file's from there (`0x503ffedb..0x503fff46`, D;
   `mergedExposure`). The E118 family has no such code. On E148 the application puts the drive at 30, a single picture,
   and still asks for four frames. A self timer's drive with HDR1 or HDR2, which only a setter makes (E144's and E148's
   applications put the drive back under camapp 3), stops by name.

   *Per body.*

   | bodies | HDR1, HDR2 | Multiple Exposure | ART bracket | tried under |
   |---|---|---|---|---|
   | E144, E139, E137, E134, E125, E148 | one file of four | one file of two | 17 files | camapp 1 and 3 |
   | E130, E133, E140, E142 | HDR1 at the dial's AP; no HDR2 | at AP (set in the test there) | 17 files, E130 16 | camapp 1 and 3 |
   | E118, E122; E120 | one file of four; HDR1 on E120 stops by name under camapp 3 (finding 216) | one file of two | 16 files; 15 | camapp 1 and 3 |
   | E145; E129, E132 | the application does not take it: stops by name | the same | 17 files; 15 | camapp 1 and 3 |

   HDR2 was run on E144 alone; its table was read on all. On E130 and E133 Multiple Exposure's setting counts at AP
   alone: outside it the application asks for a still of each shot (X on E130; E133 taken as the same, I). Property
   10401, the application's own switch, stays 0 on E129, E132 and E145 with the frames set at 2.

   *The pictures.* A merge's pixels are the lab's, as on E143 (A-HDRMERGE-1). For a multiple exposure REC would add the
   frames' RAW data, which the lab does not have on these bodies: **A-OLDSUM-1** (I) adds the frames' drawn pictures in
   linear light, each times its gain (Auto Gain: 1 / the number of frames), and holds the sum to white. Two frames are
   the only number the setting takes (its descriptor holds 0 and 2 on the 13 bodies that have it, X). The ART files are
   all the same picture: each names its filter in ArtFilter, and no filter is drawn.

   *A multiple exposure left before its last frame.* Under camapp 3 the application asks for a file of the one frame it
   has (Mode 4097) at MENU, at PLAY and at a turn of the mode dial to ART (X, E144 and E148; a first MENU ends it and
   does not open the menu, a PLAY in the rec view only ends the view). E144 then has the setting at 0, E148 keeps it but
   at the dial. The setting written to 0 and back by its setter alone changes nothing there: the frame stays, and MENU
   then asks for its file. Under camapp 1 S-RELSEQ has that file recorded, with the exposure the frame was taken with
   (`multi_end`), and the next press is a first frame again. Differences left there: MENU opens the menu at the first
   press, E144 keeps the setting at 2 after MENU, and a setting written to 0 ends the exposure at once.

   *Beside it.* Under camapp 3 the application shows a finished multiple exposure for 3 s, with MODE_RECVIEW at 0 too
   (its timer `0x03010028`; X on E137 and E139). E137 takes no S1 in that time: a press 2.8 s after the second frame is
   lost, one 3.2 s after it is taken. E144, E139 and E125 take S1 at once. Why E137 does not is not read (?).

   *What stops by name.* One of the three with another of them, with an AE, WB, ISO, FL or HDR bracket, with BULB, LIVE
   TIME or LIVE COMP; a multiple exposure or the ART bracket in a sequential drive; HDR1 or HDR2 in a self timer's
   drive.

   *Run.* `emu/test/test_several_old.mjs`: units 14/14; sessions 61/61 on E144, 53/53 on E148, 51/51 on E139, E137, E134
   and E125, 34/34 on E130, E142, E140 and E133, 28/28 on E118, E120 and E122 (under camapp 1; since finding 216 they
   pass under both), 12/12 on E129, E132 and E145. Each file's number, exposure, StackedImage, MultipleExposureMode and
   ArtFilter are read back from the card. Controls: the mutant `series-single` takes one picture; the rule refuses an
   image without the kind's fill, or with two. `bin/test.mjs` runs E144, E148, E118, E130, E145 and E120.

   **Golden.** Nothing should move: golden.json is E143's, and the new paths need a body whose REC_IMAGE takes the whole
   packet before the OM-1. `golden.mjs` was not run.

   **Open.**
   - The camera's merge and sum (A-HDRMERGE-1, A-OLDSUM-1), and the ART filters' look.
   - RAW and RAW + JPEG with any of the three: not tried.
   - What a multiple exposure of one frame becomes when the power goes off: the lab writes no file (not read, ?).
   - A merge's series that ends before its fourth frame starts again at the first (I).
   - The FL bracket and Focus Stacking still stop by name.
   - Why E137 takes no S1 while it shows a finished multiple exposure.
   - Why the application of E120 has no object for the merge's progress under camapp 3.

220. **The native lens on E139, E134, E125, E137, E140 and E142, as an option, and Focus BKT with it** (2026-12-28,
   `src/fw/facts-lens.mjs`, `src/fw/facts-controls.mjs`, `src/lab/lens.mjs`, `src/lab/rails.mjs`, `src/lab/scpudev.mjs`,
   `src/lab/focusbkt.mjs`; X unless tagged). Focus BKT ran on E144 and E148 alone (finding 207), since S-LENS has no
   focus group. With `OM_EMU_LENS=native` (the page's `?lens=native`) the six run their own lens driver against
   S-LENSMCU, as E144 and E148 do by default (hle-gaps/4.4.md 4.4.21), and take the series. Without the option they have
   S-LENS as before.

   *Which body has what.*

   | Bodies | The lens | Focus BKT, under camapp 1 and 3 |
   |---|---|---|
   | E143, E146, E147 | native by default (4.4.2, 4.4.3) | the application's own sequence (4.4.15) |
   | E144, E148 | native by default (4.4.21) | yes (findings 207, 215) |
   | E139, E134, E125, E137 | native with the option | yes, with the option |
   | E140, E142 | native with the option | AP's Focus Bracketing, with the option |
   | E118, E120, E122 | S-LENS; the serial controller's open is there, its DMA word is not (`lensPort`) | no |
   | E130, E133 | S-LENS; no read of a detect pin in the form the rule knows | no |
   | E129, E132, E145 | built in, no mount | no |

   *The mount's hardware.* The rule `lensPort` reads the serial controller, its IRQ, the DMA word's form and the detect
   pin from the image (board fact `lens`), in place of the table E144 and E148 had. The controller `0x9bb00000`, IRQ 3
   and the DMA address taken as it is are the same on the eight bodies. The detect pin is not:

   | Pin | Its word | Bodies |
   |---|---|---|
   | 77 | `0x9b800bac` | E144, E148, E137 |
   | 80 | `0x9b800c0c` | E139, E134 |
   | 182 | `0x9b801a8c` | E142, E140 |
   | 64 | `0x9b800a0c` | E125 |

   That settles 4.4.21's remark that E139 uses pin 77 for its sub-CPU: its lens has pin 80. The mechanism's unit
   `0x9ba00000` is powered by the same words in the same code on all eight (a scan).

   *The driver.* The rule `lensDriver` takes three more forms (D).
   - No caller compares the lock halfword as E143's do on E134 and E125. It is the one the lens state asks there
     (`lensLock`), which is the same halfword on every body where both are read.
   - No predicate follows the ready pair on E142 and E140. The ready byte is the one a completion sets right before a
     call with 16 (E142 `0x501e3f7a`, its pair `0x501e3fb4`).
   - E125 loads the size between the two steps of its cache table's address (`0x50157aaa`): 7 areas of 0x40000 from
     `0x46f20000`.

   E125's NAND access takes the operations `0x101` and `0x103` for the same read (`0x500acf9c`, `0x500acfa2`, one call
   `0x50038edd` for both, D); its lens cache asks for `0x101`.

   *The power.* The lens asks PER_PCNT for its rail on all of them. The power IC PER_PCNT writes at its start is on
   PER_SIO's channel 11, but 10 on E142 and 6 on E125; the rule `railControl` reads it from the IC driver's
   configuration (E144 `0x50050166`, E142 `0x5004ca5a`, E125 `0x500517ee`, D). E134's configuration has 119 there, no
   channel of PER_SIO (`0x500519d0`, D). Its task asks the sub-CPU:
   - command `0x10` {0} and {1} start and stop the IC (`0x802002c`); {2, 1, value, 0, register} writes one register, and
     the sub-CPU answers with a message `0x10` {3, 1, value} (`0x801ff5a`);
   - command `0x91` {channel, on} switches a rail (`0x8011f70`): channels 7, 8 and 9 count their users, the first drives
     the GIO port high (82, 9 and 115) and the last low, and 8 holds 7 too (D).

   S-SCPUDEV answers both from E134's sub-CPU image and refuses the rest. What the IC's registers do is ?. Byte 3 of the
   message is not stored by the sub-CPU, and bytes 4 to 7 are the word at +8 of its IC driver's request record
   (`0x801ff76`, `0x801ff78`, D), whose content is ?. The model has 0 for both (I), and the MN's handler ignores them
   (`0x50050d06`, D).

   *What a session with the option shows.* The start is E143's 15 frames in the same order; the driver's record holds
   the lens's ID, name, zoom steps and apertures, 8 bytes before E143's places from the ID on; the 35 mm focal lengths
   are 24, 80 and 50 mm and the zoom ring at 40 mm gives 80. The same session with S-LENS logs the same error codes. A
   touch, OK, S1 and S2 do what they do with S-LENS.

   *Focus BKT on E139, E134, E125 and E137.* Four shots of a chart at 3 m, 25 mm: the lens stands at 210, 170, 130 and
   90 and goes back to 210, so the files are focused at 3.00, 3.70, 4.83 and 6.97 m, as on E144 and E148 (finding 207).
   E134 starts with MODE_LOCK_SAF at 2, the AF on another button; S1 has to run it, so the test sets 0.

   *AP's Focus Bracketing on E140 and E142.* It is the ninth title at the dial's AP, with eight shots. With S-LENS the
   body says "This lens is not supported" (finding 207); with the native lens it takes it. The plan makes no step but a
   list of targets there, as for E143's Focus Stacking: from 210 the lens goes to 560, 480, 400, 320, 240, 160 and 80
   and back to 210. The first file is focused at 3 m and the others from 1.14 m to 7.84 m. The list has up to 15 entries
   at `0x622beb10` with a flag at `0x622beb00`, and `target` takes the entry of the frame's count (`0x5063fbfa`, D,
   E142's). Each run of the plan counts the frame up (`0x506402a2`), so S-RELSEQ now runs it once a frame, as the
   capture request's fill does (E142 `0x5068493f`, E143 `0x508c9d04`, D). Before, it ran once a series, and the second
   drive went to the target the lens was at already.

   *From an end of the range.* The first target may be where the lens stands, and the firmware sends the drive all the
   same. Focus BKT from infinity (position 0) is held there, and its end test then ends the series: two files of one
   focus (E144 `0x506b4bb3`..`0x506b4c1c`, D; X on E139 and E144, and in E143's own sequence). The list's first target
   is the near end where the lens is at it (E142 `0x50640116`..`0x50640120`, D): eight files, the first two of one focus
   (E142 with a 12-100 mm lens at 100 mm: 25000, 25000, 24930 to 24580). Both had stopped by name as "the lens did not
   move", under camapp 3 too, and so had Focus Stacking from the near end on E143 and E146 in their default sessions
   (4.3.105), which now writes its eight files and the merged one. The stop is for a lens that is not at its target, or
   a target mid-range that is where the lens was (`src/lab/lensmcu.mjs` `took`).

   *The sharp plane in the files.* A scene with fine checks at 3 m and at 60 m, focus differential 10, the files' own
   contrast in each zone:

   | | files | at 3 m | at 60 m |
   |---|---|---|---|
   | E139, E134, E125, E137 | 3.00, 3.70, 4.83, 6.97 m | 14.2, 14.3, 14.2, 4.2 | 7.3, 8.1, 9.4, 27.4 |
   | E140, E142 | 3 m, then 1.14 to 7.84 m | 14.3, 14.2, 14.3, 14.2, 14.2, 4.2, 3.7, 3.2 | 7.3, 2.6, 4.5, 8.1, 9.4, 27.4, 27.4, 27.4 |

   *Focus Stacking* stops by name on them, as before, with the native lens too: "MODE_FOCUS_STACKING_ONOFF (setting
   1321) at 1: its pictures are not modelled" on E139, 1322 on E134 and E144, at S2, under camapp 1 and 3. The lens is
   not what is missing. One file of all the frames is a request of its own to REC (4.3.105), which nothing makes under
   camapp 1 on these bodies, as for HDR1.

   *A saved session* names the lens option where it is not the body's default: `lens: "native"` on these six,
   `"stand-in"` on the five others. `--replay` refuses the other option, as before.

   *Run.* `emu/test/test_lens.mjs --session`: units 35/35; 22/22 on E139, E134, E137, E140 and E142, 23/23 on E125, E144
   and E148; E143 37/37 and 23/23. `emu/test/test_focusbkt_old.mjs`: units 8/8; with `OM_EMU_LENS=native` 26/26 on E139,
   E134, E125 and E137, 18/18 on E140 and E142; 26/26 on E144 and E148; 3/3 on E125 and E142 with S-LENS (the stop).
   Since then the test runs each body under camapp 3 as well, and passes. Control: a lens that takes the drive and does
   not move stops the series at its second picture. `test_focusbkt.mjs` on E143, E146 and E147: 20/20, 36/36 and 66/66.
   `test_facts.mjs` 3423/3423 on the 19 bodies. `modelcheck.mjs` on E139, E134 and E125: ok on both displays.

   **Golden.** Not run, and no move expected. It is E143's: its board and default lens are as they were, and no recorded
   session turns Focus BKT or Focus Stacking on. The plan runs once more a frame in S-RELSEQ alone.

   **Open.**
   - Focus Stacking's merge on E125, E134, E137, E139, E144 and E148 (above).
   - Native as the default on the six: the start's clock prompt and the focal length's overlay differ from S-LENS's
     (4.4.21), so recorded sessions of these bodies would move.
   - The lens drivers of the E118 family, E130 and E133.
   - Focus BKT's charge time.
   - Nothing here is compared with a camera; the lens's scale is A-LENSMCU-4.

221. **What the other 13 older bodies' files say: TAKE's own fills there too, and a phone's position on three**
   (2026-12-28; `src/fw/facts-takemid.mjs`, `src/lab/rec.mjs` `take_fills_old`; D unless tagged, addresses E144's).
   Finding 211 ran TAKE's fills on E118, E120 and E122. On E144, E148, E139, E134, E137, E142, E140, E125, E130, E133,
   E129, E132 and E145 the lens, the metering, the resolution and the maker note were still the template's.

   *The file now* (X; read by `test_exifold.mjs`'s own reader; the clock not set, default settings, S-LENS's lens; "."
   is still the template's value). ExposureTime, FNumber, ISO and FocalLength are as in finding 175:

   | | E144, E148, E139, E134, E137, E142, E140, E125, E130, E133 | E129, E132, E145 |
   |---|---|---|
   | XResolution (was 0/0) | 350/1 | 314/1, E132 160/1 |
   | MaxApertureValue | 761/256 (was 300/100) | 300/100, E145 200/100 (as before) |
   | MeteringMode, maker note 0202 (were 0) | 5, 5 | 5, 5 |
   | exposure mode 0200 (was 0) | 2 | 2 |
   | DigitalZoomRatio (was 1/1); 0203 | 100/100; 0/100 | the same |
   | LensSpecification (was 0/0) | 12/1 40/1 28/10 28/10 | no such tag |
   | LensModel, Equipment 0203 (were empty) | 12-40mm F2.8 PRO | no such tag |
   | Equipment 0201; 0205, 0206, 020a; 0207, 0208 | 0 0 19 10 0 0; 761; 12, 40 | no such tags |
   | FocalLengthIn35mmFilm | not looked at | 25 (was 0) |
   | picture mode 0520 (was 0 0) | 2 2, E142 12 2 | 2 2 |
   | OffsetTime (was blank) | +09:00 on E144, E148, E139, E134; blank on E137, E142, E140, E130, E133; no tag on E125 | +09:00 |
   | maker note's date 0908 (was empty) | E144 2021, E148 2024, E139 2019, E134 2018 (12:31 15:00:00); else 0000:00:00 | 2016, 2016, 2022 |
   | roll and pitch 0903, 0904 | {0, 1}, E125 {0, 0} | {0, 1} |
   | temperature, pressure, 9404 | E134 0/10, 0/1; others: not looked at | 199/10, 1013/1, 980665/1; E145 200/10, 1013/1, 979684/1 |
   | Flash; 0529; gains 0100 | . 0; . 0 0 0 0; . 256 256 256 256 (Flash and 0529 since 4.7.74: the body's own) | the same |

   The values follow the session: 0x9207 and 0202 are 2, 3 and 5 for centre-weighted, spot and ESP on all 16 older
   bodies, and ExposureProgram and 0500 follow the mode dial (X: E144 at 2 and 3 gives 5; E145 at 3 gives 3, with 1/1000
   and F2.0; E130 at 5 gives 1, at 1 and 3 gives 5).

   *The fills.* `takeFillsMid` finds TAKE's functions by form, once on each of the 13, and skips the E118 family and the
   OM-1s. The lab calls them in the states' order: Standby's entry `0x5029c5fb` and builder `0x502a3872`; the exposure
   slot (`0x502a6a41`, `0x502aaad1`), the strobe request `0x502a424a` and the shot-record fill `0x502a72c1`; StlTake's
   `0x502a81d8`, `0x502a6632`, the frame count and `0x502a7c7c`; the last three, `0x502a8412`, `0x502a875c` and
   `0x502a8814`, which calls the EXIF set `0x5030b3cc`. What differs from finding 211:
   - *Standby has two forms.* On eight bodies (E144 to E125) it copies the mode bytes from a record that RdyStart makes
     from the packet; on E130, E133, E129, E132 and E145 it reads the settings itself.
   - *The file type's copy is at +4.* On the E118 family it is the half word after the type (finding 211), on the 13 the
     one after that; the one between is the second card's type. With the wrong one kept, a RAW + JPEG picture stopped
     the session on E144 and E130 (X). `typeFill` now reads the place from the store.
   - *The AE module's calculation.* On E144, E148, E139, E142 and E140 takepic's AF maker-note fill copies the row of
     the AE module marked for the release (`0x50410f16`), and logs where none is. The lab marks the row the module's
     index names, for the calls.
   - *IMG_PRECON.* The ten with a mount have the init H-RECPRECON runs. On E129, E132 and E145 that init binds two
     queues alone, and the white-balance preset table has a builder of its own (E129 and E132 `0x50259b4c`, E145
     `0x5026a814`), which is run instead. What calls it is not in the main block (?).
   - *The camera driver's block pools.* On E129, E132 and E145 Standby's builder plans a series' rate at Pro Capture
     (E145 `0x5028456b`, `0x50139ff1`) and takes two blocks for it. The pools are made by the driver's first init (E129
     `0x500fb2d9`, E132 `0x500fb295`, E145 `0x5010e2aa`, called at `0x501e4617`), which the lab did not run: a Pro
     Capture picture ended with the log `0x0a163000` (X, the three). They are made once before the first fills now.
   - *A setting that another task changes* while the fills run is read again, not taken for a fill's error (X, E144's
     setting 534).

   *Flash.* The Open item of finding 211 is answered (D): a camera does not write 0. The strobe sequence makes the tag
   and the maker note's flash fields in a fill of its own, which the lab did not run on the 16 then and runs since
   `docs/hle-gaps/4.7.md` 4.7.74 (its list of the fills has all 16; E120's begins at `0x50289fe2`). E144 `0x50162b2a`,
   called in `0x5016babc` at `0x5016bae3`: the value (`0x50162a1c`) is fired | mode << 3 | red-eye << 6, the mode 2
   where the strobe property is 0, else 1 with setting 16 at 1, 3 with it at 0, and 0 for the rest. E122 `0x502abfe6`,
   called at `0x502b67f7`: mode 1 with setting 16 at 1, else 2. E118 and E120 (`0x50294fef`..`0x50295023`,
   `0x5028a243`..`0x5028a277`): 8 with setting 16 at 1, else 24. The other 12 have the pair of stores of Flash and the
   flash mode close together too (D, by the stores' form alone). So Flash is 8, 16 or 24 without a flash, as E143 has 8
   (4.7.66). Called in a session, E144's own functions give Flash 8 and flash mode 2 with the default settings (X). The
   flash mode, tag 0400, is made from settings alone (E144 `0x50162a74`), so 0 can be right there with others. The same
   fill makes tags of the focus information, which are 0 in the file as well: 020f to 0213, 1200, 1201, 1208 and 1209
   (D: the fill's stores on E144 and E122 against the bodies' tag lists; the 0 X on E144, E122, E130 and E145).
   H-TAKEFILLS's text names all of these and the white balance gains, and `test_exifold.mjs` and `test_standins.mjs` pin
   the values and the text.

   *A position (4.3.98).* E144, E148 and E145 have the conversion and `set_locate` (E144 `0x514fac75`, `0x514fc15d`;
   E148 `0x514fd6f1`, `0x514fecfa`; E145 `0x50bf0a77`, `0x5017cf29`), so S-PHONEPOS works there: the GPS IFD is as on
   E143 (X), with GPSVersionID 2.4.0.0 and GPSAltitudeRef 2 on E148, and GPSAltitude 0/10 on E145. E145 shows a map pin
   from switch-on, the same with and without a position (X). The other 13 older bodies have none of these functions, and
   the input is refused by name.

   *Run (X).* On all 16 older bodies `test_exifold.mjs --session` 6/6 and `--points` (the fills at every value of every
   setting; E144, E148, E139, E142 and E140 4/4, the E118 family 6/6, the rest 3/3) and `test_raw_old.mjs --form` 5/5;
   its `--session` 6/6 on 15. On E132, for which it is not registered, it is 2/3: the body has no RAW quality.
   `test_position.mjs --session` 16/16 on E143 to E148. `test_procapold.mjs` on E139, E148 13/13, E134, E137, E129,
   E132, E145 10/10. `test_exif_old.mjs` on the 13 and E118; `test_storage.mjs --session` on 14; and on some bodies each
   `test_recimage_old`, `test_takeold`, `test_relseq --series`, `test_focusbkt_old`, `test_hdrbkt_old`, `test_livepic`
   and `test_playinfo`. `test-pure.mjs`. Not run: `test-all.mjs`, `golden.mjs`, `modelcheck.mjs`.
   **Golden.** Not run. No move is expected: E143's route is as before. **Open**
   - (The flash's tags: closed by `docs/hle-gaps/4.7.md` 4.7.74, Flash and the flash mode are the body's own.)
   - The white balance gains (0100) are REC_PREPRO's step (H-RECWB), which runs on E143, E146 and E147 alone.
   - Who calls the preset table's builder on E129, E132 and E145 (?).
   - The fills were also run once at every value of the drive on each of the 16, with no stop of theirs; no test keeps
     that.

222. **The older bodies' metering modes, spot, S1 hold and movie** (2026-12-28, `src/fw/facts-controls.mjs` aeMeterOld,
   `src/lab/camapp.mjs` S-METER, S-AELOOP, A-AELOCKOLD; the 16 bodies before E143; D unless tagged). Finding 201 ran
   their metering job with the spot in the middle and a movie on the still's grid; under S1 the plan followed the light.
   - *What the modes weigh (X, cell by cell on E144, E118 and E145, one frame).* The centre-weighted plan uses the
     grid's middle 14 x 14 cells in rings of about 1 : 1.6 : 3.1 : 3.4. The middle 4 x 4 have 17 % of its weight, in a
     plain average 5 %. ESP has the same weights, not flatter ones, and adds a rise that grows with the contrast. The
     plans with the middle 4 x 4 cells brighter or darker than the rest, at EV 12:

   | Middle | Spot | Metering 0 | ESP |
   | --- | --- | --- | --- |
   | 3 EV brighter | 2304 | 1669 (E145 1950) | 1685 |
   | 3 EV darker | 1536 | 2171 (E145 1890) | 2191 |
   | 1 EV brighter | 1920 | 1708 (E145 1802) | 1708 |

     The other bodies agree within the test's limits. ESP lies above the centre-weighted plan with both charts, by 16
     and 20 of 256; an even metering would lie on the far side of it from the spot each time. Where in the job the rise
     is made was not read. On E129, E132 and E145 metering 0 takes the inner zone (finding 201), of which the middle 4 x
     4 are 54 %, so it lies between the spot and ESP.
   - *The spot's place.* TAKE's readers of the metering mode and of the spot's kind (E144 `0x5044374b`, `0x5044378c`)
     ask whether the camera is at its movie position (`0x50579cec`). The placer gives 8 bytes: a kind, x and y in
     percent of half the frame. The job starts its 4 x 4 cells two before ((x + 100) x 18) / 200 (E144 `0x5040bcf5`,
     E130 `0x503e875b`, E118 `0x5058f1ae`, E145 `0x503e052d`). On E118, E122, E130 and E133 the placer itself is asked
     (E130 `0x50416dff`), on E125, E134, E137, E139, E140, E142, E144 and E148 the filler of the exposure block around
     it (E144 `0x5044216e`). E120, E129, E132 and E145 have no placer (X, a byte scan): there the spot stays in the
     middle.
   - *The AF target.* The placer asks the AF task, whose state is not up in the lab. The lab answers from the two
     settings the task reads: the AF area `0x84d1` (0, a single target) and the point `0x88b2`, whose place is in the
     firmware's table (121 points, 81 on E118 and E122). It hands the place over as one of the user interface, for the
     call alone. A place the interface has set goes first.
   - *A movie.* EXP has a function for each read-out, with constants. Those with 18 x 14 cells are of 2296 x 1326, 4088
     x 2348 and 5192 x 2800 pixels on E125, E134, E137, E139, E140, E142, E144 and E148; 2312 x 1330 and 4088 x 2348 on
     E130 and E133; 1894 x 1080 and 3788 x 2156 on E129, E132 and E145; 1952 x 1104 on E118 and E120; 1926 x 1126 on
     E122. The first is taken for Full HD, the second for 4K (resolution 8), the third for C4K (9) (E144 `0x5041ba0d`).
     The capture mode tells the job to spread the 14 rows over its 18.
   - *S1 (A-AELOCKOLD, I).* TAKE_EXPOSE, whose lock word holds the AE on E143, E146 and E147, does not run on these
     bodies. S1 down is now the lock there, but not while a movie records. **This holds with every scene, not only with
     `meter=frame`.** A session names A-AELOCKOLD once S1 has kept an exposure though the light had changed.
   - *Assumptions (S-METER's text names them; I).* The cells cover all of a movie's read-out (E144 `0x5041de6e` works
     out their size and was not followed). For 4K, E129, E130, E132, E133 and E145 take the second read-out: on E130 and
     E133 a flag that is not read chooses (E133's is taken as E130's, `0x503f46bc`), on the TGs the choice was not
     found. A high-speed movie has a grid of its own, which is not modelled; it is metered on the first read-out's.
   - *Tests (X).* `test_meterold.mjs` passes on each of the 16 bodies (23 checks; 18 on E129, E132 and E145, 19 on
     E120), five of them in `bin/test.mjs`: the table above, each mode following the light within 300 ms, S1's hold in
     each, the spot at the target, in a dark quarter, with all targets on, with the link off and at the interface's
     place, and a movie before and while it records. Controls: no-aelock, meter-centrespot, meter-stillgrid. The target
     is moved by keys on E144, E139 and E118, by the two settings elsewhere. `test_aeloop.mjs` has the lock on E144 and
     E118 too. `test_facts.mjs` has each body's values, checked in its disassembly, and five more refusals.
   - *Golden.* Not run, and the scenarios were not gone through for this. A session on one of the 16 bodies that changes
     the light while S1 is down plans another exposure than before.
   - *Open.*
     - The AEL/AFL setting, which can leave the AE to the release, and the AEL key.
     - A-AELOCKOLD holds under camapp 3 too, where the application's own sequence runs. The lock was not checked against
       that sequence.
     - The lab plans nothing while the mode's name is shown, 3 s after a turn of the dial on E118, E130 and E145
       (`SS_COMMON/ID_ST_CA_REQ_DISP_RES`, X). A light that changes then is metered after it.
     - A REC pressed 200 ms after the dial went to MOVIE started on E144 only with the next key, at 1.5 s at once (X;
       E139 did the same in the test). Whether the camera does so is ?. It is not of the metering.
     - The job with the Hi and Sh spot; the second request (kind 1); the exposure of a movie that follows the light with
       no input while it records (4.3.116 has it for E143, E146 and E147).
223. **Playback under camapp 3 before the OM-1: the slideshow, Reset Protect and JPEG Edit's saves** (2026-12-28;
   `src/lab/playmod.mjs`, `src/dev/imgencold.mjs`, `src/dev/imgcolold.mjs`, `src/fw/facts-play.mjs`; D unless tagged,
   addresses E144's unless named). Finding 213 gave the thirteen bodies of the E144 family's boards a decoded picture.
   What the menus do with it was not followed: the slideshow stood in its first fade, Reset Protect stopped the
   session by name, and an edit stopped at its first save or, on most bodies, at its first scale.

   - **The slideshow** (E142, E145, E130 and E125 have one, X). Set_Effect and Start_Effect are synchronous requests to
     the task EFFECT; EFFECT_EXE has the display ramp the picture's level and posts the event the application waits for
     without a timeout. USTART5 calls the inits of both and starts them, and the lab did neither. It does now, after
     H-PLAYSTART (**H-EFFECTSTART**, the rule `effectTasks` by the log names of the two starts, on all thirteen), and
     the show goes from picture to picture (X, the four). Its music is a sound resource in the NAND's factory data,
     which no update has: the reader's one request, 1024 bytes at flash address 0, is answered as erased flash
     (**S-PLAYBGM**). E130 and E125 stop at the NAND driver's register `0x98d011c0` without it (X).
   - **Reset Protect** runs too, on 15 of the 16 bodies (hle-gaps/4.3.md 4.3.124: the media control's command 5,
     S-MDAEND).
   - **Where an edit's pictures go.** A bank of its own: number `0x54` where that holds a picture (E145 `0xbe74f900`,
     E142 and E140 `0xbd284400`, E130, E129, E132 and E133 in the DRAM), else `0x51` at `0xb0000000`; a second pool,
     kind `0x24`, on E139 and E134 for the Red-eye Fix. On the bus there was nothing, or the 4 MiB of the settings' text
     buffer alone (E144, E148, E139, E134). The rule `playEdits` reads the banks and the bus backs them. Black & White
     of 2304 x 1728 reaches its last row, above those 4 MiB (X, the thirteen).
   - **The encode** (**S-IMGENCOLD**). `play_save` (`0x514bd22a`) writes up to three JPEGs: the picture, a second
     picture of at most 1024 x 768 where the source has one, and the thumbnail. Each is a measure of its length and then
     a stream, or more, with the scale the library takes from the length (`0x50365f4d`). The codec's words are the
     OM-1's at another base (A-IMGPIPE-11 to -13); the block's own +0x08c, 0x1000000 or 0x10000000, tells a measure and
     a stream from a decode. The picture and the thumbnail are encoded by the codec alone, the second picture is scaled
     and encoded in one go through a ring of 8 lines. That one has three programs, each with the units of the memory
     program that makes the same picture: masks A 0x3061, B 0x101704 through the prefilter; A 0x3041 without it, for a
     source little larger than 1024 x 768 (X: 1056 x 792, the thirteen); B 0x109704 with the reduction by 2 x 2 before
     it, for one far larger (X: 4000 x 3000, 4608 x 3456 and 5184 x 3888, each body's own full size, and 4096 x 3072 on
     E144; 3200 x 2400 goes without). The codec's end, IRQ 146, has to come before the block's, IRQ 149 or 148: the
     other way round the library starts again for good (X). Between two encodes the tables stay in the codec; a decode
     drops them. A-IMGENCOLD-1 to -3 are what the model assumes. The lengths are those of the lab's encoder, so the
     scale the loop ends at is not a camera's (?).
   - **The colours.** Black & White, Sepia and Saturation run the memory program with the page +0x1000.. (masks A
     0x3009, B 4): a chroma pair at +0x108c, 128 and 128 or 117 and 141, or a 3 x 3 matrix in 1/128 at +0x1090... E144's
     eleven matrices are its table at `0x6056d024` with the rounding of `0x503bf2d8` (X). A-IMGCOLOLD-1 and -2 are
     A-IMGPIPE-18 and -19 for this block (I).
   - **The save that never ended: the application's event ring** (X, E145 and E142). The new file was right, but the
     camera stayed in SS_MENU_MAIN/ID_ST_BUSY_MENU_ENTRY. The application's receive (E145 `0x502a7ca1`) first drains
     queue 6 into a ring (`0x502a84b5`, the push `0x502a8fa8`) and then takes the oldest. The push stores only while the
     count is below the size, and the size, at `0x61ceb750`, was 0. PLAY_MAIN's answer to the save, `0xf0170000`, came
     while the application was at the save's last progress, was drained and dropped, so NotifySelectDisplayExecuteEnd
     never came. On E130 the answer happened to come while the application waited, which takes it past the ring. The
     size, 300, is written by step 10 of the settings init chain (hle-gaps/4.6.md 4.6.10, where the same loss moved the
     date prompt's end). The rule `settingsChain` reads that chain on six bodies, E143, E146, E147, E144, E148 and E139.
     On the others the lab runs H-STOREINIT, one step of it, and **the ring's size is 0 all session long: every message
     that comes while the application is busy is dropped** (X: read as 0 on E130, E145, E142 and E140). The init itself
     is on all 19 bodies in one form (X, a byte scan; the rule `eventRing`), and E145's chain is at `0x50298144`, its
     call of step 10 at `0x502981c1`. The lab now runs that init when PLAY_EXEC is first asked for an edit (command 2)
     and the size is 0 (**H-EVENTRING**). That is later than the boot does it, on purpose: a session without an edit is
     as it was.

   *What runs* (X; `test/test_playedit3.mjs`, from the keys to the file, read back by `refs/volume.mjs` and
   `refs/jpeg.mjs`):

   | | bodies |
   |---|---|
   | Resize to 1280 x 960, a shot after it, Resize to 640 x 480 | all thirteen |
   | Trim, Aspect 16:9 | all thirteen (E148 chooses the aspect with up and down) |
   | Black & White, Sepia, Saturation +1; Black & White of 2304 x 1728 | all thirteen |
   | Black & White of 1056 x 792, and of the body's full size (`--jpeg full`) | all thirteen |

   Each file has its JPEGs at their sizes, and they decode. The picture is the source at the place and scale the driver
   asked for, within the encoder's step, where the source 40 rows off is not; the chroma is what the edit asks; the
   files before it are unchanged. Without H-EVENTRING (the mutant `no-eventring`) E142 and E145 write the file and stay
   busy.

   **Tests.** `test_playfuncs.mjs` (the wizard's functions, INFO, the enlarged, index and calendar views, Reset Protect
   and the slideshow with the mutants `no-effectstart` and `no-playbgm`), `test_imgencold.mjs` and `test_imgcolold.mjs`
   (no firmware; the first also takes a machine snapshot between a measure's codec end and the block's end, restores it
   and goes on: the encoder's state is a plain field of the block, `enc_state`), `test_playedit3.mjs`; `test_facts.mjs`
   has `play_effects`, `play_edits` and `event_ring` of the thirteen.

   **Golden.** No scenario edits a picture or runs these functions. H-EFFECTSTART starts two more tasks in every session
   with the native play module on the thirteen, so a scenario that counts tasks, instructions or stand-ins there may
   move. Not run here.

   **Open.**
   - *The settings init chain on the ten bodies without it* (E134, E137, E142, E140, E125, E145, E133, E130, E129,
     E132). The mend belongs in `settingsChain` (or the ring's init beside H-STOREINIT), so that the ring has its size
     from the start. That changes the order of events in most sessions of these bodies, and it may be behind other "the
     application stays where it is" reports there (?). H-EVENTRING can go then. The E118 family has the same init (E118
     `0x502b4120`, E120 `0x502a8a99`, E122 `0x502cd3d3`) and no chain either; its ring was not looked at.
   - *Red-eye Fix, Shadow Adj and e-Portrait's effect* were not followed. E144 opens the second buffer of the Red-eye
     Fix, bank 36, with size 0 (`0x514bb312`): that wall is still there.
   - *An encode in two halves* (`0x5034da7e`: scaled and encoded in one go to 3,000,000 pixels and more) is refused by
     name. No edit asks for it: the second picture is at most 1024 x 768, and the codec alone has no such form (X, to
     5184 x 3888; 8160 x 6120 on E144).
   - *A machine snapshot while the codec waits for the next part of a file's stream* (A-IMGPIPEOLD-8) is refused by
     name: the decoder in the block's `feed` is no plain data. It was so before this finding, and the OM-1's block has
     the same (`imgpipe.mjs`, its `feed`).
   - *A stream above its limit* is refused by name, and **an edit of a file of the full size can meet it** (X, `--jpeg
     full`, the lab's scenes `chart` and `static`): the library takes the stream's scale from the measure, and the lab's
     encoder then makes more than the limit, 10,077,696 bytes for 5184 x 3888. Saturation +1 stops there on E144 and
     E148, and on E148 the first entry of Aspect and, in `static`, 3:4. Black & White, Sepia and Aspect 16:9 save on
     both, and in `chart` Saturation +1 and Aspect 16:9 do on E145 and E130. The handler has a way on (D): at the
     codec's end it takes +0x070 bit 30 (`0x5035f7c2`), writes +0x060 = 0xc000, takes the length as it is where it is
     not below +0x2a10, else as -1, and enables the block's end by +0x08c = 0x1000000. What the codec's length words
     hold then is not known (?), and the next scale comes from them. A mend needs an assumption for that, as A-IMGDEV-5
     is for the OM-1.

224. **The older pipeline block's forms, its scale to several outputs, and a still computed from its frame**
   (2026-12-28; `src/dev/pipeform.mjs`, `src/dev/imgpipeold.mjs`, `src/dev/imgdevold.mjs`; D unless tagged).

   **What was open.** The block at `0x9f000000` (S-IMGPIPEOLD) decoded a file and scaled one picture to one place. The
   library's other uses, a picture to several places (its kind 3) and a still's development (its kind 0), were refused,
   and the still on the bodies before the OM-1 was the lab's picture whatever `OM_EMU_REC_WB` said.

   **The forms.** The pipeline has three register forms: `om1`, `e144` and `e118`. `src/dev/pipeform.mjs` has each as a
   table (the masks A and B, each stage's bit, its input field, the writers, the levels' words), and reads an output's
   route from the words. Checked against the packers E144 `0x50349b97`, E139 `0x5034584c`, E130 `0x503421b9`, E118
   `0x504717bd` (X). A7 belongs to the map; A8 comes with the map or with the lens' stage 5 alone (X, E144's second
   noise run, A `0xb105`).

   **The scale to several places** (A-IMGPIPEOLD-11). The library's scale of one image takes one to five destinations
   (E144 `0x503633ae`, E139 `0x5035f06d`, E130 `0x5035b38c`, E148 `0x50367e24`; D, words X). Each output after the first
   has a page of its own: its resizer's steps, the axes of its prefilter, five taps, and the reduction's codes before
   it.

   **A still's goes (X, camapp 3, the lab's exposure).** The library's whole still runs natively on all of them.

   - E139 and E130: one kind 0 (A `0x40003019`, B `0x9e0c`, go `0xc800`), twice: the codec measures, then writes. The
     output 2 is the view of 1024 x 768. Then a kind 3 from that view (A `0x40003001`, B `0x970c`, go `0x6800`), twice,
     with the thumbnail as its output 2. Then the codec alone (A 0, go `0x6000`), twice.
   - E144 and E148 have three goes before these: two of kind 0 (A `0xb019` and `0xb105`) and a kind 4 (A `0x3019`),
     which make smaller pictures for the noise filter. The last kind 0 (A `0x40003059`, B `0x109e0c`) reads the same
     frame at `0xb0000000`, has the map on at 1:1 and the filter's level mode 3 (`+0x18c8` = `0x121132`), and names the
     earlier outputs at `+0x1880..+0x188c`.
   - The tone tables: one for the three colours at `+0xa400`, or three at `+0xa800`, `+0xac00`, `+0xb000`; the
     luminance's at `+0xb400` (X, all three bodies). A table that has not changed is not written again, nor are the
     codec's Huffman tables in a later still (X).
   - The levels come from the shot's record: four blacks, the clip level and the gains (E144 +28612, +6708, +28518; the
     fill `0x503feb12`, the white level x 4 at `0x503fed16`; D, X). The lab's shot leaves them 0 on these bodies, and
     every level would then be 0. The library reads them at its create, before the parameter set (X).

   **The change.** `OM_EMU_REC_WB=develop` now also works on the bodies before the OM-1 under control camapp 3 (opt-in;
   the default is as before). `src/dev/imgdevold.mjs` reads the goes above and computes the picture with imgdev.mjs's
   arithmetic; the `.JPG`, its screen picture and its thumbnail are then the block's. `stillLevels`
   (`src/fw/facts-jpeg.mjs`) reads the levels' places by rule. Assumed, each with a row: A-STAGE8-1 (noise filter and
   sharpness pass), A-NOISECHAIN-1 (E144's and E148's three runs are noted, not computed), A-LENSDATA-1, A-JPEGJOIN-1,
   A-OLDFRAME-1, A-OLDENDS-1, A-OLDLEVELS-1 (black 1024, clip 4095, gains 264, 128, 128, 225), with A-DEMOSAIC-1 and
   A-IMGDEV-1 to -5.

   **Playback after such a still** (A-IMGPIPEOLD-12). The library's driver keeps its words in tables and sends the
   still's again with playback's requests: the levels `+0x56c..+0x58c`, the codec's encoder `+0x288c`, `+0x2a08`,
   `+0x2a14..+0x2a2c`, `+0x30c0`, and bits of `+0x2884` (`0x02000002`), `+0x2894` (the upper half) and `+0x9c54`
   (`0x00040000`) (X, ten bodies). Their units are off in playback's programs, or are the encoder's (I), so the block
   takes them, but only with a value that a still wrote there and only after one. A session without a computed still
   refuses each of them as before. The enlarged view of so large a file (5184 x 3888, 4608 x 3456) also enlarges a part
   of the picture behind the reduction, the map's words in pixels of the reduced picture (X); that stopped before, with
   `--jpeg full` too (X, E144).

   **Aspect.** Only the 4:3 picture is computed. At another aspect ratio the lab's picture is recorded and the log says
   why.

   **Memory.** The computed picture (about 130 MB) is let go at the shot's end.

   **Lens data.** The lab's lens gives a still no distortion record and no data for stage 5 (X). With a neutral record
   put into the request (job +112) or with stage 5 on by data of 0 (R+1492), the map and the stage are on and the
   picture is the same (A-LENSDATA-1). A record's scale below 1 turns on stage 18 and enlarges the picture. Refused by
   name: a scale above 1, and a record with coefficients (`+0x8fc`, `+0x900`, `+0x904`), whose curve is not read.

   **Bodies.** Tested: E144, E139, E130, E148. By hand, no test: E142, E140, E137, E134, E133, E125 (a still, PLAY, the
   index view, the enlarged view, INFO, a second still, MENU, PLAY, a third still, PLAY). E129 and E145 are refused by
   name: `+0x1040` is `0x1002` there (`0x1003` elsewhere), read as another first site (I). E132 has no camapp 3 shot in
   the probe, with or without the option. The E118 family has another block and keeps the lab's picture.

   **What was run.** `test_imgdevold.mjs`: units 23/23; sessions E144, E139, E130 14/14, E148 10/10, E129 and E145 1/1;
   its part `after` (playback after a still, with its control) 20/20 on E144, E139, E130 and E148. 48 patches of the
   `.JPG` are within 1.5 of the test's own reading of the frame and the firmware's tables; against the row below
   (control) they are not. `test_pipeform.mjs` units 34/34, packers E144 31/31, E118 29/29; `test_imgpipeold.mjs
   --units` 97/97, 129/129, its `--kind3` block 50/50 (five runs), `--session` E144 and E130 6/6; `test_imgdev.mjs`
   units, chain, E143's session 11/11; `test_playcam3.mjs` E144 and E139 (without the option); `bin/test-pure.mjs
   --facts`.

   **Golden.** Not run. None should move: the still's path is behind the option, and the scale to several places and the
   part behind the reduction were stops.

   **Open.** The aspect ratios other than 4:3 (E139: the picture begins at another site, 0, 216 for 3:2; E144: the map's
   centre is not the picture's, `+0x8a0`); the noise filter's and the sharpness's rules; a lens record that bends;
   E129's and E145's first site; a still above ISO 1600; the stages 11 to 15 and 17 in a still; control camapp 1 (the
   log says "no live view at its capture" and the lab's picture is recorded); the levels as the camera's own
   white-balance step would give them on these bodies.

## Per-body status

The state as of 2026-10-23, of E148 since 2026-11-01 (finding 65), and of the menus since 2026-11-02 (findings 66 to 68:
MENU runs in a play session on every body of the E144 and E118 families, and modelcheck takes it); the last lines of the
bodies below are the round of 2026-11-11 (findings 131 to 154, merged 2026-11-12). Each body's `MODELS` entry
(`src/fw/models.mjs`) carries the numbers its `port_via` choice rests on and the evidence of every hand value. On that
date `bin/modelcheck.mjs --no-port` passes E146, E147, E144, E139, E134, E137, E140, E125 and E130 on the TFT and the
EVF and E142 (no EVF) on the TFT (their `MODELS` entries are `checked`; E134, E142, E140 and E130 since the second round
of step 7, findings 11 to 14, X), and since 2026-10-29 E133 on the TFT (finding 20, X). Since the third round modelcheck
also checks the screen's remaining-shots count after S1 (the count probe, finding 16): E142, E140 and E130 pass it, E142
and E140 since their shots query is placed where their application asks (finding 15; they had shown "Card Full"); E146,
E147, E144, E139, E134, E137 and E125 pass it since S-CARD's card is in the first slot's detect state (finding 18), as
E143 does: before, their screens did not follow S-CARD's count (the EVF an orange 0, the TFT no count, X). The
S-PANELDONE stand-in answers three to five panel-flag waits in the starts of E139, E134, E125 and E130, which ran
natively before with the same results (X), so on those bodies it replaced a native path that worked, without a visible
effect; since 2026-11-26 it answers only waits that would block. Since 2026-10-31 the us clock runs on lab time from the
reset (findings 63, 64): the nine E144-family bodies reach the play bring-up at 0.26 to 0.75 s of lab time, where their
open-time wait of 150 ms, counted in CPU reads, had made it 300 s on the TFT and 380 to 500 s on the EVF.

**E146 (OM-1 II), E147 (OM-3).** `bin/modelcheck.mjs` passes on the TFT and the EVF: start, S1, S2 (a picture on the
card), PLAY, INFO, PLAY. Their TFT start keeps the composite's UNWRITTEN error. E147 shoots and plays back. Since
2026-10-29 both run the lens natively by default, as E143 does (finding 25). Since 2026-11-08 REC_FILE's own task
records S2's file on both, with the firmware's Exif header (finding 83).
Since 2026-11-11 Delete's eraseCurrent runs natively on both (H-OBJDEL, findings 137 to 140), E147's Card Formatting
and card input natively at E143's seams (finding 149), E146 has its second card slot (hle-gaps/4.8.md 4.8.12), and
S-JPEGENC keeps the parameter set's call, the run and Jpeg_Result on both, as on E143 (hle-gaps/4.3a.md 4.3.9).

**E144 (OM-5).** Boots natively to its shooting screen (kernel, display open, settings store, camera application, GUI;
the kind-2 VSC compositor draws the OSD planes), takes S1, and the player settles running with the shooting screen in
its frame (X). Its start had taken the power-off branch of POWER_ON (event `0x0b000001`, `shutDown(1, 1)` from
`0x50d10693`): module 9 = 2 is its USB charge start, in which the GUI's POWER_ON handler calls the charge services
(`getChargeSource`, `getChargeState`, `startCharging`, `shutDown`) and shuts down without a charge source; with
module 9 = 1 the application's start gates `0x5083cb7d` and `0x5083cf66` need the UI_IN switch `0x0400` in state 1,
and even then it creates no GUI and powers off later (D/X). Those starts were USB starts: the idle image left the
power lever off and the USB connection `0x0400` at "cable in" (finding 9). With the lever on and no cable the start
reaches shooting without stepping over anything, and S-NOPOWEROFF (the call at `0x50cf0e21` stepped over) is retired
(X). Its hand override of the inter-CPU init `0x5002ce4d` is gone (the full re-port wrote `src/fw/ports.mjs` byte for
byte without it, and every running body's tft child was unchanged, X). `bin/modelcheck.mjs` passes on the TFT (S2's
card image, playback `0x608` SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE, INFO `0x60b`, back to `0x108`) and on the EVF, whose
start powers the TFT down, the EVF up and runs the DISPLAY_CHANGE task natively, and whose frame is the 1024 x 768
EVF shooting screen (finding 10, X). Since 2026-11-02 its menu shows its rows: its OSD1 and OSD3 hold the GUI layers
the other way round from E139's (findings 66 and 96). The live view is on the TFT and the EVF since finding 169. Open:
which register selects a kind-2 channel's timing bank is ?. Since 2026-11-11 its application's own Format and the card
out and in run (S-MDAEND, S-MEDIA; findings 151 and 152), and Delete's eraseCurrent runs natively (finding 140).

**E148 (OM-5 II).** Ported through E144 (the map pairs 9.5M instructions with E144's build against 2.47M with E143's;
finding 65) and boots natively to its shooting screen; `bin/modelcheck.mjs` passes on the TFT and the EVF with the count
probe and its card native, an 8 GiB SDHC card the firmware formats and counts 826 shots from (X). Its GUI is the ListMenu
generation: the tab and page memories are 1909 and 1910, E147's ids, read at the settings object's vtable slot 8 where
E143, E146 and E147 read slot 12 (`src/fw/facts.mjs` menuMemory; finding 65). Its menu runs in a play session since
2026-11-02, as the family's (findings 66 to 68). nav's own GUI bring-up, which stopped at unplaced data
(0x62b3e364), passes since finding 160. Open: 19 of E144's carried overrides fail
and 49 addresses stay unmapped (`port.json`; finding 65).
Since 2026-11-11 Card Formatting and the card input run at E143's seams (finding 150), and Delete's eraseCurrent
natively (finding 140).

**E139 (E-M1 III).** Ported through E144 and boots natively to its shooting screen as E144 does; the TFT session stays
in `0x108` ID_ST_CA_REQ_DISP and takes S1 (UI_IN codes `0x2000100` down, `0x2010100` up), with the same events as E144's
(X). Its own `MODELS` values: one override (the joystick publish return, which E144, with no joystick, cannot carry) and
the state log's argument registers (one argument fewer than E143's, D; finding 43); E144's S-NOPOWEROFF went with
the idle image's switch states (finding 9). Its application reads a source state (the charge source, I) through a
measurement in 50 ms steps before it creates the GUI (D), which the lab runs in lab time (`MenuLab.gui_await`). E144
keeps the function-direct id in d3, not at (28,sp) as E143 does; `funcDirect` reads the id's place per body (d3 on E146,
E144, E137 and E125, (28,sp) on E147, E139 and E134, D). Open: the VSC name table (the direct map's vote kept) is
unchecked and the three carried vsync channel words are not checked against E139's ISR; still unplaced are the eye
callback, the colour-conversion end, `upload_af_info`, the GUI creation site and the HLS heap bounds (`port.json`
`carry_failed`); errlog `0x28001412` (the UI_IN forward finds no sink for startup key codes) is not checked on E144.
`bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23, X): S2's card image, playback and INFO as E144's; the
EVF start creates its change task (`display.change_entry` `0x50174f55`) and shows the scaled EVF screen.
Since 2026-11-11 its application's Format (after its card choice) and the card out and in run (findings 151 and 152),
and Delete's eraseCurrent natively (finding 140).

**E134 (E-M1X).** Ported through E139 (the map from E139 pairs 8.12M instructions, the one from E144 5.88M, and through
E139 fewer overrides fail, X) and boots natively to its shooting screen; the TFT session stays in `0x108` and takes S1,
and its frame shows the shooting screen since the GUI canvas is read by a rule (X). Its own `MODELS` values: three
overrides (the display task init, which neither map places as a function; the EVF vtotal getter; the dial init), the
task its display task init starts (`extra_tasks`, a bare `retf`) and the shared g4set stand-in. Its AE init has no step
table (`aeInit` reads `table: false`, D), so H-AEINIT checks only its return value. Its start does not reach the
USB-disconnect power-off (X): its USB connection `0x0400` has polarity 1, so the old idle bit 0 already read as no cable
(finding 9), and it took S2 before the other bodies did. `bin/modelcheck.mjs` passes on the TFT (2026-10-23, X). Its EVF
start runs the first open's power-up and the change task (`display.change_entry` `0x5021007a`), then sends cmd 5
synchronously to the touch task's queue 151 (the id word `0x60041972`, from `0x50210cc4`), which S-TPSEND serves by
running the touch task's loop for it (finding 11); `bin/modelcheck.mjs` passes on the EVF too (X), its frame the 1024 x
768 EVF shooting screen with an orange 0 shots left, as E143's EVF, though S-CARD answered its application's query 4
times (findings 15 and 16, X); since finding 18 it shows the first slot and 999 shots (X). Open: what S1 runs beyond the
GUI state is not checked. The lab reads the lengths of the touch I2C hooks, and the read's register address, at each
body's own places (fact `touch_args`; E134's write length at (0x98,sp), D).
Since 2026-11-11 its application's Format (after its card choice) and the card out and in run (findings 151 and 152),
and Delete's eraseCurrent natively (finding 140).

**E137 (E-M5 III).** Ported through E144 (E144's board traits, no SCPU backup, font limit `0x9fc00` and E144's EVF
code, D) and boots natively to its shooting screen; the TFT session stays in `0x108` and takes S1 (X). It has no hand
override; besides `port_via` its only `MODELS` value is the shared stand-in g4set (S-NOPOWEROFF, at the post
`usbPowerOff` finds at `0x50c3ef76` with event 7 where E144 posts 8, D, went with finding 9; its power lever has E144's
polarity 1). K-CRT-134D, which its operating-time count calls
(`0x5004d531`), returns the board's SCPU clock word (`0x98` on the E144 family, D). Two causes kept its TFT frame one
colour: the GUI canvas (896 x 600, four records per kind, D), and the display sync. Its GUI asks for the sync at the
start (`guiUtility::setDispSync`, API `0x1012d`, X), and while the sync word is set its updates are requests of type 3,
which the display manager holds pending until an image sync for the device (D); the image sync's one caller is the
shooting sequence's stopRecView, which does not run in an idle session. `displaySync` reads the request, the image
sync and the sync-word setter (one of each on the 15 bodies outside the E118 family), and S-DISPSYNC releases a pending
device after the step (X: the shooting screen). The image sync it sends is of kind 1, not stopRecView's kind 2: the
display manager takes an event only in the block states its transition table admits (kind 1 in states 1 and 3, kind 2
in 2 and 4, kind 0 in 1 to 4; the table is the same on every body but E118 and E120, X), and the synced request leaves
state 3 (D). Its cmd-19 DISPLAY sends from `0x5016000b` (every 200 ms from about 5 s of idle) are S-DISPQ's, read by a
rule (`displaySends`). Open: when the camera releases the sync at the start (I: once its through image shows;
finding 100 reads the release on the E118 family, at the display's first image update, I; E137's code is not
checked); the
touch write is still the direct map's wrong `0x50177137`; the operating-time count would write NAND natively once the
SCPU counter advances; the movie function id is 26 (hle-gaps/4.5.md 4.5.3).
`bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23, X; its change task `0x5016187e`).
Since 2026-11-11 its application's Format and the card out and in run (findings 151 and 152), and Delete opens the
erase dialog, its eraseCurrent native (findings 138 and 140).

**E142 (E-P7).** Ported through E144 (the map from E139 pairs more, 4.63M instructions against 3.47M, but E142 has
E144's board traits, D) and boots natively to its shooting screen: the TFT session takes S1 and draws the full E-P7
shooting screen (P, 1" F1.0, the exposure scale, S-IS ON, MONO 1, L F, 4K 30p), and the player settles running with that
picture (X). Its own `MODELS` value is the shared stand-in g4set (S-NOPOWEROFF, at `0x50cba3a5`, went with finding 9).
Its other stops became rules or mechanisms: the touch panel's I2C through E144's port, the settings-DB init's and the
application's flash saves (`dbSave`, `appSaves`), the function-direct start by its shape (`funcDirect`), the PWM block
`0x9bc00000` (a stub page of the E144 family's board), S-IRQFIRST (an interrupt presented at a wait in a display run is
delivered before the wait, X; that the camera takes it so is I), the rec view component's standby (S-RVSTANDBY: with
RecView's state word at 0 the GUI drew only the rec view's items, X; that the component is in standby at power-on is I)
and the touch functions' length arguments (`touchArgs`: S-TPREG had written 6 bytes for a 1-byte read on the stack, X).
Since finding 9, S2 takes its card image (X). PLAY after S2 stayed in shooting: its still state waited in `0x5101` for
END_SHOOTING_PICTURE, which E142 numbers 369 (finding 12); with the ids read from its CBS table and the menu record
observer on E143 alone, `bin/modelcheck.mjs` passes (2026-10-23, X; it has no EVF, so only the TFT is checked). Its
screen showed "Card Full" from the start on; with its shots query placed at its application's (finding 15) it shows 999
shots and passes the count probe (X). S-TPREG serves its touch controller (slave `0x48`) since finding 75. Open: its
facts carry an EVF frame period word (`0x6222cd88`) from E144's, though the E-P7
has no EVF (not checked).
Since 2026-11-11 its application's Format and the card out and in run (findings 151 and 152), and Delete's
eraseCurrent natively (finding 140).

**E140 (E-M10 IV).** Ported through E142 (the map from E142 pairs 6.56M instructions with 81 conflicts, the one from
E144 3.49M with 111; through E142 none of the 134 carried overrides fails, through E144 8 of 126, X) and boots natively
to its shooting screen: the TFT session takes S1 and draws the full E-M10 IV shooting screen, and the player settles
running with that picture (X). Its own `MODELS` values are the shared stand-ins. Its settings-DB init logs the
device-state code `0x24000615`: the device-state table is filled by its module's init in the boot (`0x5015384e`, D),
which the lab runs on no body, so a first read fills the slot and logs the code (D; the log is expected, `display.mjs`
EXPECTED_ERRLOG). Through E142, which has no EVF, three E143 addresses stay unplaced: the eye-state compare
`0x501e806c`, the eye-state setter `0x50050efd` and the YCbCr conversion `0x501db1c8`. Since finding 9 its S1 releases
(S-RELSEQ's START_FOCUS, END_FOCUS), and the AF frame's draw met bitmaps of format 9 (header word `0x0900d027`), which
the engine model now decodes from the resources' data, and then the focal-length interpolation's division by zero, which
the lens record's zoom table and buffer read per build removed (finding 13); with E142's callback ids (finding 12)
`bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23, X; its EVF change task `0x5015713e`). Its screen showed
"Card Full" as E142's; since finding 15 it shows 999 shots on the TFT and the EVF and passes the count probe (X). Open:
E140's eye state (its word `0xa2717360`, stored in another shape than E144's, D).
Since 2026-11-11 its application's Format and the card out and in run (findings 151 and 152), and Delete's
eraseCurrent natively (finding 140).

**E125 (E-M1 II).** Ported through E134 (of E139, E144 and E134, through E134 the most overrides carry, 108, the fewest
fail, 7, and only there is the EVF vtotal function placed at its entry, D) and boots natively to its shooting screen;
the TFT session takes S1 and the player settles running with the shooting screen (P, 1", F1.0, S-IS AUTO, WB AUTO, LN)
in its frame (X). Its own `MODELS` values: the battery manager's thread (`extra_tasks`: OlyHfwBatteryManager's
thread_entry `0x5078d50b`, D; E143 has no battery manager), the DCF remain count's mount test (`dcf_mount_test` at
`0x505f49d0`: of 16 bodies scanned only E125's count lacks the mount-bit test, and S-CARD's card has no file system, X)
and the shared g4set (S-NOPOWEROFF went with finding 9). Every other stop became a rule: the CHANGE task by its start
trace, the EVF period setter's form (`framePeriod`), the hardware-timer table it indexes in place (`hwTimer`), the
display init's second part at the first DISPLAY OPEN (`displayInit2nd`, H-DISPINIT2), the C-runtime clock read
(`crtClockRead`), the searched dial table (`dialStore`), the encoder block `0x9bd00000`, UI_IN (`uiInTask`), the touch
task's start (`touchStart`), the frame display mode set (`frameModeSet`), the output-device property 4013 (`propDevice`,
S-PROP), the DISPLAY task's start-up calls (`displayStart`, S-DISPSTART) and the HighLevel init (`callContested`). Its
frame was one colour until S-DISPSYNC sent the kind-1 image sync (E137's status above): E125's GUI sends no further
ordinary update after the sync-word clear, where E137's, E142's and E140's do. Open: UI_IN's key dispatch `0x500ffa76`
logs errlog `0x28001412` for each pushed key, its callback word `(0xa2764448)` being 0 (D), with no effect checked.
`bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23, X); its change task is the static one, run as on E143
(`display.change_task`).
Since 2026-11-11 its application's Format (after its card choice) and the card out and in run (findings 151 and
152), and Delete opens the erase dialog, its eraseCurrent native (findings 138 and 140).
The re-port of 2026-11-13 rebuilt its direct map under a new seed set (`src/lab`'s literals changed) and moved nine
PORTS entries, all of the IMG_PRECON init's call row that `take.mjs` names (D: E125's row after `0x501fb8ce` against
E143's after `0x502a49e9`). H-CAMINIT `0x502a49ec` (now `0x501fb8d1`) and the seeds `0x501504c0`, `0x501529dc`,
`0x5015368b` and `0x50154a12` became right. `0x50154704`, `0x50152f4c` and `0x50152495` became wrong and are pinned
back in its `overrides` (to `0x50109de9`, `0x50107d07` and `0x50106e75`, checked by `test/test_facts.mjs`).
`0x50150f69` matches neither candidate. No E125 code reads any of them: `take.mjs`'s `--take` probe is E143's.

**E145 (TG-7).** Ported through E142 (of E142, E140 and E144, only through E142 are the DB init and its flash-save
return placed). It runs the kernel, display start, settings store, camera application and GUI natively, but its start
ends in `0x0102` POWER_ON with a one-colour frame at 1440 x 480, and S1 stops at S-AFOSD: `call: the E143 address
0x500257ce has no place in E145's build` (X). The TG-7 differs in kind from the earlier bodies, and its stops became
rules or generic mechanisms: no touch-panel driver (`touchDriver`: no `tp_drv_` string, X), the display task init's
entry before a trace call (`displayTaskInit`), the DISPLAY task loop (`displayLoop`), the backup store's save mark
"BS." where the SCPU keeps no backup, its 9 calls of tsnd_dtq (`tsndSites`), a third form of the AE interpolation
(`aeRows`), a built-in lens (`lensMount`), OlyTaSS sleeps on the lab task in a harness call (S-LABSLEEP) and the
compass's IIC transfer, which waits without timeout for a completion the lab does not give (S-IICWAIT: the start printed
"COMPASS: I2C Error, Failed WHOAMI" and went on, X; since finding 195 the chip answers). Before the output-device rule
(`propDevice`), its start reached `0x108` with a blank frame: its GUI dropped every redraw because the draw-through API
`0x10301` failed (`0xf0000058`), the output device it read through property 4013 being 0 while S-PROP answered only
E143's 4513 (X). With 4013 answered as 1, as S-PROP does now, the GUI stays in `0x0102`. Why the start stays in POWER_ON
(X, the events the camera application takes at its main loop's receive, E145 `0x50bf81f1`, E142 `0x50ca76f3`): E142
takes GUI_END_CHANGE_OUTPUT, SUB_EVENT_END_CHANGE_DISPLAY and SUB_EVENT_END_CTRL_THROUGH (request `0xae`, GUI `0xf001`
EVT_REQ_REC_DISP_INFO, which enters `0x108`), and only then OLY_USB_CONNECTED (twice) and SUB_EVENT_START_SHOOTING_BOOT.
E145 takes GUI_END_CHANGE_OUTPUT, then OLY_USB_CONNECTED twice and START_SHOOTING_BOOT, then END_CHANGE_DISPLAY and
END_CTRL_THROUGH, which gives no request there, and CAM_SUBAPP_SERVICE_STOP gives request `0x86`, GUI `0x9625`. Both
store END_CHANGE_DISPLAY as the next event while they handle GUI_END_CHANGE_OUTPUT; E142's handler then sets the word at
+184 of the object it stores the event in (`0x50cabb09..0x50cabb1e`), E145's does not (`0x50bfa53b..0x50bfa559`, D);
that this word makes the main loop take the stored event ahead of the queue is I. With each OLY_USB_CONNECTED replaced
by event 0, END_CTRL_THROUGH gives request `0xf9` (GUI `0xe75a`) and the GUI enters `0x1103`, a state the lab does not
name (X). Who posts OLY_USB_CONNECTED is not known. Why the TFT area is 1440 wide (AREA10 `0x2c05a0`, X) is in
finding 22. Also open: the IIC controller's registers and its interrupt are not modelled (since finding 195 S-SIOIIC
serves the sensors' transfers at the driver's transfer starts); the state block save (E144's `block_save` code, D) is
not covered by a rule. With finding 9 (no USB cable; its power key is a button, type 2, so the lever's state does not
apply) its start ends in `0x1103`, the state the event-0 trial above reached, and S1 still stops at S-AFOSD's unplaced
AF upload (X; that it no longer takes OLY_USB_CONNECTED is I, its events were not traced again); S-NOPOWEROFF is retired
(its post is not reached, X). Its frame plane has no function of the AF upload's shape (finding 14), so S-AFOSD has
nothing to call on it; what the TG-7 uploads its AF frame through is not read. `0x1103` is its date and time setting,
which MENU cancels to `0x108` (finding 17, X); S1 then stopped at S-AFOSD. Since 2026-10-29 (finding 22) S-AFOSD gives
it no upload (its frame plane has no mode 3, and nothing writes the mode-3 frames, D / X), S2's OSD format 1 is decoded
and S-RELSEQ posts same-time callbacks together, and `bin/modelcheck.mjs` passes on the TFT (MENU after the start), the
card's file system native and the count probe included (X). Its REC_FILE's form is read (2026-11-11, finding 136): the
family's version with an inlined loop. Since 2026-11-16 REC_FILE's own task records S2's file natively by recFileQueue,
which reads that loop, with the firmware's Exif header (Make `OM Digital Solutions`, Model `TG-7`, maker notes
`OM SYSTEM`, XMP; finding 156). Since 2026-11-16 its application's Format and the card out and in run (finding 157).

**E130 (E-M10 III).** Ported through E142 (the map from E142 pairs 2.11M instructions against 1.02M from E143; through
E142 118 overrides carry and 14 fail; through E145 the start stops earlier, at the settings store's unplaced init, X)
and boots natively to its shooting screen: the TFT session takes S1 and draws the E-M10 III shooting screen (P, 1", the
exposure scale, S-IS ON, the flash mark, Wi-Fi, L N, FHD 60p, the movie time 0:00:00 and 999 shots, S-CARD's answers),
and the player settles running with that picture (X). Its own `MODELS` values are the reference and the shared stand-in
g4set (S-NOPOWEROFF, at `0x50c2f598`, `mov 7,d0`, D, went with finding 9), and the place of the AF upload,
`0x50022dd8` (finding 14). Since finding 9 its S1 releases; S-AFOSD's AF upload had no place (E142's bytes are not in
E130's image, a byte scan, X), and its EVF start sent cmd 5 to the touch task's queue 150 from `0x50201120` (finding
11). With both `bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23, X; the TFT frame the shooting screen with
999 shots). Its board's DRAM is 512
MiB (with E143's 384 MiB its application start faulted in a copy to `0xbfc59440`, X); that the GUI's first OSD bank ends
at the DRAM's top is I. S-PANELDONE answers three panel-flag waits in its start (X); which waits these are is not read.
Its touch controller is the E144 family's (slave `0x48`, finding 75). Open: its zoom table (+644) and lens buffer are
the rules', not checked against a lens attach.
Since 2026-11-11 REC_FILE's own task records S2's file natively, with the firmware's Exif header (Model
`E-M10 Mark III`; findings 131 to 135), its application's Format and the card out and in run (findings 151 and
152), and since the round's merge (2026-11-12) Delete's eraseCurrent runs natively (X, `test/test_erase.mjs`
ERASE_NATIVE).

**E133 (E-PL9).** Ported through E142 (2.24M instructions paired, against 1.04M directly). Since 2026-10-29
`bin/modelcheck.mjs` passes on the TFT (no EVF), the count probe and the card included (its card's file system native:
card 'NO NAME' formatted, 2018 shots, S2's file read back; playback `0x608`, INFO `0x60b`, X), and its `MODELS`
entry is `checked`; the shooting screen is the E-PL9's (P, S-IS ON, ISO-A 200, L N, FHD 60p, `0:37:23` and 2018 from
the card, X: frame). Before, its start ran the kernel, the display start, the touch start and the camera
application's start and stopped in H-GUIBYAPP with no GUI task. Root cause (finding 20, D/X): the application's
helper thread (task 149, entry `0x50c7ad48`, E143 `0x5108ba1b`) calls the GUI creator (`0x50c7af0c` from
`0x50c5acaf`) only when the boot service it judges (`0x50c5b440`) is not 8, 9 or 16, and it judged 8, the battery
insertion's service: the wake-up issue (`0x5071c204`) was 4, API_WUI_INSERT_BATTERY (`0x5071c46d`), because UI_IN's
boot key (`0xa2ae718c`) and the second factor (`0x62399284`) were 0. E130 gets 4 from the same inputs and maps it to
1, API_WUI_POWER_BUTTON, while module 9 is in state 2 (`0x5072bd5e..7b`; its first issue 1 and the creator called from
`0x50c2e971`, X); E133's issue has no such step (D). The waits the survey had read as a synchronous call's reply
(tasks 62 and 150 in `0x506eb4a7`, E143 `0x50ac5ddb`) are the threads' message receives, where E130's threads 62, 148
and 149 wait too once their start is done (X). S-BOOTKEY gives the boot key the power switch's code 0x000C, which
the issue maps to 1 (`0x5071c3b7..c7`, D). Open: the second factor's source; the E-PL9's power key code is taken from
the issue's own test, not from its key matrix.
Since 2026-11-11 REC_FILE's own task records S2's file natively, with the firmware's Exif header (Model `E-PL9`;
findings 131 to 135); since the round's merge (2026-11-12) Delete's eraseCurrent runs natively (X, `test/test_erase.mjs`
ERASE_NATIVE).
Since 2026-11-16 its application's Format and the card out and in run (finding 157).

**E129 (TG-5).** Ported through E145 (2.61M instructions paired, against 0.94M directly). The TG-5's panel driver (E129
`0x5015b466`) sends its command list over serial channel 2 with GPIO 117 around each send and waits on a completion
flag with no timeout (D); S-PANELDONE answers that wait in every display run on the E144 family's board (the port
places E143's EVF panel completion flag at the TG-5 panel's, X: 86 waits answered in the TFT open), so the TFT open
passes. A serial-channel model was not taken: the driver feeds a TX register byte by byte from its interrupt (E129
`0x5005094d`, the register block `0x9a200000`, D), whose IRQ and status bits are not read. It stopped in the
settings store's registry bootstrap (`menu.mjs` store_init, `0x50040aeb`): its flash read (E129 `0x5003ddcd`) polls
bit 0 of the stage word `0xa2b4d2cc` with 2 ms sleeps (`0x50022e49(1)`), which the stage step of the boot sets
(`0x50022f51(1)`, called at `0x5002282d`, D); the lab ends the init task before the boot runs it, so the bit was never
set (X). Since 2026-10-29 S-BOOTSTAGE sets it before the store's start (finding 20): the store, the play bring-up
(H-DPCINIT, H-PWRTASK, its task 11 at `0x500400df`) and the HighLevel create run, and the start stops where E132's
does, in the charger's transfer (the wait at `0x5003fc39`, every task blocked, X). The step's flash read (stage 1's
part read in `0xa2b4d2d0` by the loader `0x50022ec0`), its region set-up of the block `0x99700000` (not modelled) and
its hook list (empty for stage 1, `0x50173c78`) are not run (D). Since 2026-10-29 (finding 24) the charger's
transfers are served (S-SIOIIC, S-CHARGER, H-SIOMAP) and the card is native: the start ends in the date and time
setting, which MENU cancels, and `bin/modelcheck.mjs` passes.
Since 2026-11-11 REC_FILE's own task records S2's file natively, with the firmware's Exif header (Model `TG-5`;
findings 131 to 135); since the round's merge (2026-11-12) eraseCurrent runs natively (X, `test/test_erase.mjs`
ERASE_NATIVE; the TG-5 has no Delete key, finding 111).
Since 2026-11-16 its application's Format and the card out and in run (finding 157).

**E132 (TG-5).** Ported through E145 (2.68M instructions paired, against 0.94M). Its registry bootstrap has no such wait
(D). It stopped in CamApp.start (`camapp.mjs`), every task blocked: the lab task requests serial channel 9 (E132
`0x5003fbaf`), whose grant callback `0x5003fd9a` ran and posted the send `0x5003fdb1` as a deferred call, and waits 3000
ms for the flag `0x60421358` (the wait at `0x5003fbf6`); the deferred send never ran (X). The deferred call (finding 21,
D): the post `0x5004a236` puts the call on its core's ring (`0x5004a34c`), enables IRQ 29 for that core (`0x5004be41` ->
`0x50035066`) and writes 1 to `0x9b800030`, a word of the lab-stub page `0x9b800000`, which kept it and raised nothing
(X); the deferred calls' init `0x5004a115` (boot head `0x500002ea`) attaches IRQ 29 and 30 on the three cores and 31..34
on its own. Since 2026-10-29 the E144 family's board has the six triggers (`0x9b800030..44`, IRQs 29..34) and H-DPCINIT
runs the init at the bring-up: the send then runs in IRQ 29's handler at the next idle point (X). The request is the
internal charger's (`0x5003fa92`, reached from the HighLevel create through the power module's `0x5003f8e2`, D): open
channel 9, a write, a 3000 ms wait, a write with a read back, a 3000 ms wait, close, and the byte read compared with the
one written (`0x5003fc70..7e`, a mismatch to `0x5003fe6e(2)`, D); the send's transfer layer (`0x5004b96e`, E143
`0x5005373f`; the write `0x5004ba70`, E143 `0x50053863`) divided by zero in the channel's clock divisor (`0x50051c53`:
24 MHz over a rate of 0, X), because the channel's configuration (channel 9, 400 kHz and the completion callbacks
`0x5003fe46` / `0x5003fe5a` at `0xa2b1610c..`) is set by the charger init `0x5003fa04`, which the power module's init
`0x5003f48d` calls at the entry of the power task (11, `0x500400b7`) that the boot starts (D). With H-PWRTASK starting
that task (X: it then waits on its queue), the transfer starts on PER_SIO channel 9 at its registers (the stub page
`0x9a200000`), whose completion interrupt is not modelled, and the request's 3000 ms wait is a harness call's, where no
lab time passes: every task blocked (X). Next: the channel's transfers and their completion, at the controller's
registers or at the layer's transfer starts (E132 `0x500506cb`, `0x500509be`, E143 `0x5005dc03`, `0x5005def6`; the
completions `0x5004bb3a`, `0x5004bb6f` registered through `0x50051145`), with the charger at the far end (its registers'
behaviour is not known; a register file that keeps what is written would pass the read-back, I). A trial, not landed
(X): with the charger command answered 0 at its call from `0x5003f931`, the start creates the GUI and ends in `0x10c`
SS_COMMON/ID_ST_FOLDER_OMT_PROGRESS_BAR, a 960 x 480 frame with "Busy" and a bar; 8 s of idle there reach 300,000 stub
calls in the panel driver (`0x5015b55f`); S1 stops at S-AFOSD (`0x500257ce` has no place in E132's build, as on E145,
finding 14). Since 2026-10-29 (finding 24): the transfers are served (S-SIOIIC, S-CHARGER, H-SIOMAP); the "Busy" screen
was the industrial category update's, whose request to CATEGORY_MAIN S-MODACK now answers (moreModuleQueues), as
LOGGER_MAIN's; the card is native; the start ends in the date and time setting without Cancel, the clock set by
modelcheck's prompt answer, and `bin/modelcheck.mjs` passes; S1 does not stop at S-AFOSD since the framePlane rule gates
it (finding 22). Its REC_FILE's form is read (2026-11-11, finding 136): another record step,
rec_file_destination_record. Since 2026-11-16 REC_FILE's own task records S2's file natively by recFileInline, which
reads that step, with the firmware's Exif header (Model `TG-5K`; finding 156). Since 2026-11-16 its application's Format
and the card out and in run (finding 157).

**E118 (E-M5 II), E122 (PEN-F), E120 (E-M10 II).** Until 2026-10-30 they stopped at import on 18 board facts their
family scaffold left unread (`intc.irq_osd_engine` first, X). The board is read since (finding 28): E122's start runs
natively through the kernel, the timers, the display init and open, the settings store and the dial init and stops at
the play bring-up's UI_IN observer on the TFT, and on the EVF since it opens the built-in EVF (finding 35; it had
opened the NTSC output and stopped at its send to queue 8). E118 and E120, ported through E122, stopped earlier, at the
GUI message take's observer while the lab was set up; since findings 32 to 34 (2026-10-30) they run to E122's stop at
UI_IN. With UI_IN's forward read by shape (finding 29) the three run past it; finding 37 has where each stopped then.
Since findings 43 to 45 (2026-10-30) E118's TFT and EVF starts reach the shooting screen state `0x0108` with the clock
warning in the OSD records and stop at about 2.2 s in E122's movie-time division; E120's TFT start stays in POWER_ON
(finding 46, ?) and its EVF start stops on E122's EVF stop, the full TOUCHPANEL queue 156.
Since findings 41 and 42 (2026-10-30) E122's card is native and its TFT runs modelcheck's path but for the count
probe; with findings 38 to 46 together E122 passes modelcheck on the TFT and the EVF, the count probe an expected
failure, and is in its checked set, E118 stops in the movie time and E120 stays in POWER_ON on both panels (finding 47).
Since findings 48 and 49 (2026-10-30) E118's TFT and EVF frames show its clock warning up to that stop (its display sync
released by S-DISPSYNC, its planes drawn without level words), and E120's display sync is read in its record form; at
POWER_ON E120's GUI draws only transparent fills, so its frame is the background.
Since findings 53 to 55 (2026-10-30) E120's TFT and EVF starts reach `0x0108` with the clock warning in the OSD
records and stop where E118's do, in the movie time's division, and E120's and E122's opens take under 0.4 s of lab
time where they took 300 s and 500 s.
Since findings 50 and 51 (2026-10-30) E118's card is native (its card line's request to the sub-CPU answered by
S-SDSWITCH, its record time's division by S-MOVRATE, since finding 59 the DIVU by 0 alone, and since 2026-12-14 by
A-CPU-DIV0) and E118 passes modelcheck on the TFT and the EVF; E120's card is
native too. Both bodies' PLAY and INFO draw the picture's `100-0001` since finding 52. With findings 48 to 55 together
E118 and E120 compose their shooting screens on both panels and pass modelcheck on the TFT and the EVF, the count
probes expected failures, and are in its checked set with E122 (finding 56).
Since finding 61 (2026-10-31) the three pass the count probe on both panels, their screens redrawn by INFO before each
window (PROBE_REDRAW): their application asks for the count only when the shooting screen is redrawn.
Since findings 84 to 89 (2026-11-10) touch runs on the three's TFT: a tap on the touch mode icon and in the super
control panel reaches the GUI (X, `test/test_touch.mjs`).
Since findings 102 to 104 (2026-11-10) S2's file carries the firmware's Exif, the family's header maker run natively
(S-RECHDR; since findings 143 to 146, 2026-11-11, inside rec_jpeg_exec, with REC_FILE's own task recording the file:
the DCF number, the directory entry and the image count the firmware's own in the same session, S-RECFILE and S-RECHDR
retired); since finding 108 PLAY from the playback wizard returns to the shooting screen; since findings 113 to 117
taps with the EVF active run as the code says; since findings 124 to 129 Card Setup's Format runs natively but for the
camera base's part of its end (S-MDAEND), and the card out and in run through S-MEDIA (X, `test/test_storage.mjs`,
`test/test_playinfo.mjs`, `test/test_touch.mjs`).
At the round's merge (2026-11-12) Delete opens the erase dialog on the three (X, `test/test_erase.mjs` ERASE_DIALOG)
and E122 is in ERASE_NATIVE; E118 and E120 are since 2026-12-23 (finding 174).

## The chained port

A body with `port_via` is ported twice: from E143 as every body is, and from its reference through a second map seeded
with the reference's effective override targets and knob addresses, not the lab's literals. Each of the reference's
effective overrides (its own and those it carried, so a chain of two carries E144's to E134) is carried through that
map to the body (`src/fw/place.mjs` `carryOverrides`): an address the leg places by code (or the snapped entry,
`code-entry`), calls, votes or an alignment is taken, a table slot or a section delta only where the direct map
agrees, and a null unless a fact (`kernel.cpus`, `scpu.backup`, ...) differs between the two builds, where the direct
map answers. The knobs the body lists in `carry` (`cflush_returns`, `block_save`) are carried and checked call by call
(`src/fw/knobs.mjs`). Nothing else carries: a reference's other `MODELS` fields are each body's to read by a rule
or give with its evidence, which `test/test_facts.mjs` checks (finding 43). Then a lab literal the direct map leaves
unplaced and nothing carried answers takes the
reference's own direct-map answer through the leg (`fillUnplaced`), so an address the reference places only through its
own map needs no hand copy per body. A rule's answer (`rulePlaces`, `placedRulePlaces`) wins over a carried one, and
`port.json` lists the overrides a rule places as it lists those the map places, what was carried, what failed
(`carry_failed`), the nulls a fact gated and what was filled. Through their references, of the overrides the lab uses,
103 carried on E139 (9 failed, 13 nulls gated), 100 on E134 (10 failed) and 114 on E137 (12 failed) (X, 2026-10-20).
The choice of reference is a hand field with its numbers as evidence (each candidate's leg map costs about a minute
to build). A change to the reference's effective overrides or knobs rebuilds the leg map; a lab change does not, but
the direct map's cache key holds the lab literals in their order of first occurrence, so a change to `src/lab` that
adds or reorders them rebuilds every direct map (`bin/port.mjs` `cachedMap`), from the memo of its searches in a few
seconds each (the map itself depends on the seeds' order, the searches do not: `src/fw/xmap.mjs` buildMap).

`node emu/bin/port.mjs all` refreshes every body in one process: 52 s for the 17 bodies with every map from the cache,
119 s as one run per body (X, 2026-10-20). The placement had dominated, not the rules: the content search's
byte-by-byte scan of the whole image (`src/fw/place.mjs` `contentPlace`, 18 of E125's 33 s, X, a CPU profile); the rules
take about 1.1 s per body. Under heavy load the full re-port after E144's inter-CPU override was dropped took 4 min
34 s, eleven leg maps rebuilt.

## Not covered

The new OM System PEN was expected as E148, which the updater now serves as the OM-5 Mark II (finding 65); the PEN is
still not on the update server. Lens and accessory firmware are out of scope.
Besides E143, E146 and E147, nine bodies pass the player with a picture (the shooting screen in their frame, S1 taken,
the player settled running): E144, E139, E134, E137, E142, E140, E125, E130 and, after MENU at its date and time
setting, E145 (finding 22). E133 passes modelcheck since 2026-10-29, E129 and E132 too (finding 24: E129 after MENU,
E132 after its clock is set at its date and time setting); E122, E118 and E120 pass it too, on the TFT and the EVF
(findings 47, 51 and 56). The next steps are in `ROADMAP.md` "Multi-model".
