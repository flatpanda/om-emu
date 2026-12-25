# OM-Emu roadmap

What OM-Emu does today, and what is open and next. The firmware is the OM-1 (E143) v1.9 unless a row says otherwise.
Every firmware fact here is owned by another document and cited by section ([docs/README.md](README.md) lists them);
evidence tags as in the specs: **X** executed or measured, **D** read from code or data, **I** inference, **?**
unknown. Sizes are rough estimates of focused work, not commitments.

The ground rule throughout: behaviour without firmware evidence is reported as an error or a fault, never guessed
(`docs/om1-vsc-spec.md` section 7, `docs/mn10300-isa-spec.md` section 8, `emu/ARCHITECTURE.md` "Design rules").

## Done

Every milestone runs in emu and is covered by the check its row names; the `check_*` checks are
`emu/checks/check_*.mjs`, run by `emu/bin/checks.mjs`.

| Milestone | What runs natively | Check | Owner |
|---|---|---|---|
| ND128 fragments | the ND128 candidate's parameter writer, exposure selector and frame-count code (the getter's return value injected) | `check_nd128`; the consumers of the ND info at steps 6 and 7 on E143 and E146: `test_ndinfo.mjs` | `analysis/nd128/README.md` |
| M1 HLE rectangles | `gpiDrawOsdRectangle` from a RAM trampoline; the main block copied at its run-time base `0x60021020` | `check_osd` | vsc spec §7 |
| ISA + UDF | the full MN10300 base ISA (1,684,008 of 1,684,013 reachable instructions), the UDF multiply/HI and binary32 float unit | `check_isa`: 5,322 vectors, 125 firmware functions | ISA spec, UDF spec |
| M2 OSD | memory-manager constructors, `osddraw_init`, `gpiDraw*` down to the OSD engine model at `0x9BC00000`, the IRQ 310 handler | `check_osd` | vsc spec §7 |
| M3 VSC | display task init, DISPLAY OPEN, `GPISetPalette`, `gpiUpdateDisplay` programming the VSC model at `0x9BB80000`; TFT 900x600 and EVF 1600x1200 composites | `check_display` | vsc spec |
| M4 text | language load `0x51257bfb`, Genifa init, `DrawTextById` down to `osddraw_exec_font`, 18 languages | `check_text` | text spec |
| K-native | the firmware's uITRON kernel: CPU 0 init, the lab task, blocking waits, interrupt wake-ups, ticks, preemption | `check_kernel` | kernel spec |
| M5 Setup Menu | GUI task creation, WinMain, menu entry by `sendEvent(0x87)`, the viewer, panel 329, DrawText and gpiDraw*, palettes, all on K-native; Setup pages 1-5 in en / ja / zh-CN on the TFT | `check_menu` | menu spec §1-§12 |
| M6 navigation | event post to repaint (keys, dials, OPEN / CLOSE; the GUI's cursor, page, tab, sub-screen, popup and help logic), the settings store's init on the blank-store path, menu writes through API vt+4 `0x50b4f28b`, the dial-table init, the SCPU interface `0x98e00000` as a device model | `check_nav`, `check_menu` | menu spec §13, settings spec |
| M7 live view | the through permit `0x501c40d0`; the TH API `0x501c3f4d -> 0x501dac92` down to the VSC registers on TFT and EVF; DISPLAY cmd 5 and 32; the CMM register path; frames in the live-view banks through the firmware's bus window; the composite under the opt-in assumption A15 | `check_liveview` | vsc spec §10, §11 |
| M8 display gaps | the software-timer boot step in every lab (H-TIMER), EVF -> TFT; the palette re-request after a switch (H-RESEND); store-first switches; the Setup Menu in its EVF layout (S-TAKEOVER, H-CONNECT); OSD column rounding (A6), PLANC 0 = not drawn (A7) | `check_display`, `check_liveview`, `check_menu`, `check_nav` | vsc spec §7, §9; menu spec §14 |
| M9 interrupts, UDF unit, lab time | maskable interrupts end to end at the idle point: the CPU's acceptance and RTI, the interrupt controller model at `0x99200000`, the firmware's vector page, kernel entry / exit and level handlers; the UDF context unit; the 34-channel timer block on one lab clock shared with the VSC; in time mode the kernel tick and the 2 ms software tick natively | `check_irq`, `check_kernel`, `check_nav` | intc/timer spec, kernel spec §9, ISA spec §11 |
| M10 interactive play | the player (one command, a page on 127.0.0.1): keys through UI_IN (task 84) natively, dial detents, the multi-selector, the touch driver (task 83) and its gesture recogniser on lab time, the GUI's asynchronous DISPLAY requests, lab time paced to the wall clock | the play scenarios, `golden.json` | input spec |
| M10B EVF layout and Super Control Panel in play | live TFT <-> EVF switches from every play screen (LV, eye sensor), the Super Control Panel painted, navigated, changed and closed natively, the inter-CPU doorbell `+0x808` / `+0x80c` (A-IPI), CPU 2 stood in at one call site (S-CPU2) | the play scenarios | menu spec §14, §15 |
| PLAYFIX | the GUI's 8 s inactivity timeouts return to the shooting screen; EVF starts run the store init before the OPEN, so the EVF burn-in dim timer is never armed | the play scenarios | menu spec §15, vsc spec §9 |
| Hosts and the debug API | the player on node (an HTTP server with the lab in a worker thread) and in the browser (a module Worker), the JSON-lines debug API | `emu/bin/test.mjs`, `golden.json` | `emu/README.md` |
| The static site | the browser player as a GitHub Pages project site with no server of its own (2026-10-29): a landing page and exactly the files the player loads (`emu/bin/site.mjs`), deployed by `.github/workflows/pages.yml` once the public repository's Pages source is GitHub Actions; the firmware from the visitor's own file, picked or dropped; the vendor's servers send no CORS headers, so the page shows a one-line curl command instead of downloading it | `test_site`, `emu/bin/sitegate.mjs` | `emu/README.md` "The browser player", `docs/firmware-container.md` "From a web page" |
| The camera application | every play session runs the firmware's camera application (CA_MAIN) natively (S-CAMAPP, 2026-10-15): power-on to the shooting screen, S1, S2 and the rec view, REC, playback, the Super Control Panel and the menu; the lab's own stand-ins for it are gone | `test_camapp`, `golden.json` | shutter spec §7 |
| Exposure | a 12-40mm F2.8 PRO on the mount and the scene's brightness fed to the camera's own exposure plan (S-EXPOSE); the screen shows the planned shutter, aperture and ISO | `golden.json` | shutter spec §7 item 60 |
| The lens natively (E143, E146, E147; the default) | the lens tasks, the lens driver, LENS_SSC and IRQ 14 against a model of the lens serial controller, with S-LENSMCU answering the driver's frames as the 12-40mm F2.8 PRO (2026-10-28); the deferred calls (IRQs 53..58); the zoom ring and the lens lock pin switch reach the driver; the camera application forwards the touches itself (2026-10-29: the touch's stop was S-CAFWD swallowing the GUI's answer). The default since 2026-10-29, on E146 and E147 too, their driver's addresses read by a rule (`lensDriver`, fact `lens_driver`; 2026-10-29); `OM_EMU_LENS=stand-in` takes S-LENS, the other bodies' lens | `test_lens`, `test_lensstandin` (E143, E146, E147), `test_facts`, `golden.json` | hle-gaps/4.4.md §4.4.2, §4.4.3, §4.4.14 |
| The AF beep (E143, the default since 2026-11-02; E146 and E147 since 2026-12-24, `docs/hle-gaps/4.5.md` 4.5.6) | a half press in focus plays the firmware's own operation sound path: the GUI's changedFocus and playAfSound, playTarget, api_sound, UI_OUT (H-UIOUTSTART), the resource tables loaded from the NAND by USTART_L's loader (H-RESINIT, S-RESNAND; on E146 and E147 too since 2026-11-22), AUD_MAIN and its driver against a TX model of the audio serial port (H-AUDSTART, S-AUDCPU2, S-WM8946, A-AUDIO-1), its PCM on the pages' WebAudio; the AF lock fed at the release stand-in (S-AFLOCK) under `--camapp 1`, on the default path (control camapp 3) the components' own but for the AF module's indicator (S-AFRESULT's AF state, 2026-12-03, 4.3.34), and the sound a lab-made one (S-SOUNDRES: the OM-1's own sounds are factory data no update carries); not in focus the GUI's focus icon state without the confirmation and no beep, settled from the code (2026-12-14, 4.3.61; whether S2 then releases is open: the lab releases); S-SHUTTERSND silent at TAKE's electronic shutter mode, the drive group 3265's MODE_ELECTRIC_SHUTTER_ONOFF records (2026-12-14, shutter spec item 61) | `test_audio` afBeepSession, afBeepNativeSession, afNotInFocusSession, `test_audiohw`, `test_resnand` | `docs/hle-gaps/4.5.md` 4.5, 4.5.1; `docs/hle-gaps/4.3.md` 4.3.34 |
| Verifying modified firmware (E147 first, 2026-11-13) | third-party builds run as published and checked against the lab's assumptions: `--patch` reading caduceus-om3's digest-anchored `om3-patch-1` / `om3-patch-2` files and `--main` a patched block, on play, nav, debug, session and (one model) modelcheck, the browser's Patch option keeping each build's settings apart; the patch audit and hook rule (`src/lab/patchaudit.mjs`, `PatchHooked`, H-PATCHTASK); the section loader's copied mask (S-SECLOADED) and the loaded-ranges mode (`--loaded`, S-STALERAM) over what the boot does not load or is not shown to load; `bin/card.mjs` and `--card-put`; the debug `call` op; the kept state after a native power-off (S-NVRAM counting store B); the creative dial (`creative_dial`, `--creative-dial`) and the dials kept across a power cycle; the EXIF set natively at S2 (H-RECPRECON); the scripted headless session (`bin/session.mjs`, `host/session.mjs` `openSession`) with expects. Caduceus v0.29 runs end to end through `bin/card.mjs` and `bin/session.mjs` with no memory write (X) | `test_patch`, `test_sections`, `test_cardfs`, `test_call`, `test_nvram power`, `test_cdial`, `test_session`, `test_web`, `golden.json` | `emu/README.md` "Patch overlays", "The card's files", "Scripted sessions"; `analysis/caduceus-om3/README.md` section 4 |
| Verifying modified firmware, round 2 (2026-11-13) | format-0x0B OSD picture runs across a row end drawn (A-BMPWRAP) and the engine's refusals in each session record (`osd_errors`); the `call` op entered mid-function with stop pcs (`entry`, `stops`; `call:FN:entry=..,stop=..,frame=..`, `call:@FILE`); traces, breakpoints and watchpoints in scripted sessions (`trace:`, `break:`, `resume`; the route's `probe` and `hits`); every caduceus-om3 release, v0.16 to v0.29.1, run against pinned digests and observations with `OM_CADUCEUS` (all 19 as pinned, X); a Caduceus film's values checked below the pixels on E147; the still path's native coverage below S2 pinned on E143, E146 and E147; E147's sessions in stills mode (they had run in movie mode), and E146 and E147 under `control camapp 3` at E143's take-ready level (S-TAKERDY, S-MODPOST by the rule takeRequests) | `test_osdwrap`, `test_call`, `test_trace`, `test_caduceus`, `test_looks`, `test_storage`, `test_c3take`, `test_facts` | `emu/FIDELITY-NOTES.md` 5.7; `emu/README.md` "The debug API", "Scripted sessions"; `docs/hle-gaps/4.1.md` 4.1.13, `docs/hle-gaps/4.3.md` 4.3.12; `analysis/caduceus-om3/README.md` sections 4.1, 4.2, 4.6 |
| Verifying modified firmware, round 3 (2026-11-14) | the session tool gets their driver's other tools: stack captures at trace hits (`trace:PC:stack=N`), memory dumps (`dump:`), `--a15` and `--device`, breaks at a pc a lab hook holds, a call at a breakpoint's stop, and a step with an OSD refusal failing by default on every body (`--osd-errors`); the `lv` and `eye` tokens switching the display; a session's waits in the idle player's 50 ms slices toward each wait's end (FIDELITY 1.5); a card-less start recorded in the log so `--replay` starts card-less; E147's still / movie switch as a player input (`still_movie`); a power-on without a card (`--no-card`, `card:out`, `card:in`) with the media status word NOT_PRESENT as the firmware writes it (S-MEDIA, S-CARD); the stage bits of sections 1 to 7 (S-BOOTSTAGE, FIDELITY 7.19); the still's Command 16 and picture mode, so the create takes the camera's constructor (E147 at COLOR, MONO and ART their still set-up hook runs); TAKE's exposure in the shot's record by TAKE's own fill (S-EXIFPRM); a Caduceus film's hue and lightness, Blacks and Whites and split toning checked on their outputs by calls. Every release still as pinned, three of them re-pinned without a poke (X) | `test_tools`, `test_session`, `test_smswitch`, `test_nocard`, `test_bootstage`, `test_stillsetup`, `test_storage`, `test_facts`, `test_lookhooks`, `test_caduceus` | `emu/README.md` "Scripted sessions"; `emu/FIDELITY-NOTES.md` 1.5, 7.9, 7.19; `docs/hle-gaps/4.1.md` 4.1.13, `docs/hle-gaps/4.3.md` 4.3.12, `docs/hle-gaps/4.3.md` 4.3.13, `docs/hle-gaps/4.6.md` 4.6.4, `docs/hle-gaps/4.8.md` 4.8.3; `analysis/caduceus-om3/README.md` sections 4.1, 4.2, 4.6 |
| Verifying modified firmware, round 4 (2026-11-14) | `--main` taking a `.BIN` container (its main code block alone, the other blocks and the checksum not read) and a firmware file classified as stock, other version, modified or unknown with a reason, never by its length (`src/fw/identify.mjs`); a patch's own cache flush answered as the listed callers' (H-PATCHFLUSH); the memory map refusing misaligned, out-of-space and overlapping regions; the Stand-ins tab with a row for every label a session can report; what a picture is said at the picture (`src/lab/sources.mjs`); E146's and E147's touch task and display switch, their TFT start on the shooting screen (H-CHAINREST); the picture's shot allocated and freed in TAKE's shot table on E143, E146 and E147 (H-SHOTALLOC); the still's stage builders called standalone on stock E122, E143 and E147 on a job the test writes, outputs and read sets pinned (A-STAGEJOB); Caduceus' Grain route checked by calls down to combiner 1's texture gain and its halation pass on drawn frames, and its still set-up code traced at S2 | `test_identify`, `test_patch`, `test_mem`, `test_standins`, `test_sources`, `test_slice`, `test_dispswitch`, `test_touch`, `test_shotalloc`, `test_storage`, `test_stages`, `test_lookcode`, `test_stillsetup`, `test_facts` | `emu/README.md` "Patch overlays", "Scripted sessions"; `emu/FIDELITY-NOTES.md` 1.6, 7.9, 7.16, 8.2; `docs/hle-gaps/4.3.md` 4.3.12, 4.3.13, `docs/hle-gaps/4.4.md` 4.4.4; `analysis/caduceus-om3/README.md` sections 4.1, 4.6; `analysis/olyom-isp-bench/README.md` |
| Multi-model, steps 1-4 and part of 7 | 18 bodies besides E143 have ports; E146, E147, E148, E144, E139, E134, E137, E140, E125 and E130 shoot, play back and run the EVF through `bin/modelcheck.mjs`, E142, E133, E145, E129 and E132 (no EVF) on the TFT, each with the screen's remaining-shots count (the count probe); the E118 family's board is ported and E122, E118 and E120 run the path on the TFT and the EVF, their frames composed, the count probe with INFO's redraw (2026-11-01, E148's card native too; Multi-model below); and every one of them opens, navigates and closes the camera's own menu on the TFT (2026-11-02) | `emu/bin/modelcheck.mjs`, `test_facts` | `docs/model-survey.md` |
| Platform, fidelity and debug polish, round 6 (2026-11-26) | portable `/usr/bin/time` measurement in `bin/checks.mjs` across Linux and BSD/macOS (F40); `memSnapshot` / `memRestore` skipping unmutated read-only `K_ROM` pages (F25); `?selftest=1` Card panel coverage in `web/play.html` and `web/index.html`; second card slot HLS media status word maintained under `camapp 1`; `S-PANELDONE` gated on unsatisfied event-flag waits; `om1.adc` channels 8 (`+0x70`) and 9 (`+0x74`) with gap `0x5c..0x6c` refused; non-mutating `breakpoints` and `watchpoints` inspection ops in the debug API | `test_checks_time`, `test_mem_snapshot`, `test_adc`, `test_debug`, `golden.json` | `emu/ARCHITECTURE.md` F25, F40; `emu/README.md` |
| Performance, packaging and audit polish, round 7 (2026-11-26) | `src/core/interp.mjs` versioned 256-byte chunk SMC cache (F28), `HLE` incremental breakpoint caching and `Simulator` binary register fast path (F02, ~1.4x–2x speedup); `objectNameId` cached per firmware image for faster cold scans; `test:pure` CI workflow, fast pure default and Node 22 LTS support; `ScpuM4` decoupled from `menu.mjs` to drop `core/m4/` from the browser bundle; flash-copy family `cave-store` support via `sections.ends`; sharpened `--sec-ready` runtime verdicts and summary; `camapp 3` `SHOOT_POST` dedup skipping duplicate `S-RELSEQ` callbacks | `test_pure`, `test_strict_cave`, `test_secready`, `test_c3take` | `emu/ARCHITECTURE.md` F02, F28; `emu/src/lab/strict.mjs`; `emu/src/lab/secready.mjs` |
| Architecture hygiene and test coverage, round 8 (2026-11-26) | lightweight runtime constants split into `src/fw/facts-const.mjs`; `web/play.html` and `web/index.html` deduplicated into shared `web/ui.mjs` and `web/ui.css`; decode-cache miss telemetry in `interp.mjs` `cacheStats`; `process?.env` purity bypasses plugged; staged-load section availability helpers and boot-order verdicts; E147 AEL/AFL (`0x120b`) bodykey, E146 `H-ADINIT` and centralized play env reads; `camapp 3` `take_ready` queue guard across E143/E146/E147; all circular dependencies in `emu/src/` eliminated (`src/dev/vscdefs.mjs`, `src/lab/patchaudit.mjs`) with a static cycle gate (F15) | `test_cycles`, `test_pure`, `test_c3take`, `test_magnify`, `test_secready` | `emu/ARCHITECTURE.md` F15, F28; `emu/src/fw/facts-const.mjs`; `emu/src/dev/vscdefs.mjs` |
| TAKE native on E146 and E147 (2026-12-05) | `--take native` on E146 and E147 under control camapp 3 with `--cpu2 native --cpu3 native` (accepted on the E143 family now): take.mjs's and shoe.mjs's addresses through A(), the CPU 0 queue ids by name in the body's queue run (`src/fw/facts.mjs` queueIds), TAKE_FOCUS's relay offsets, CA53_POWER_MNG_REQ's id and the hot shoe's channel read from the code that uses them; E147's sub-CPU power-source notice (by its own image since 4.7.53); `--take auto` E143's rule but for CPU 1; since 4.1.35 TAKE_MAIN's still states there too (S2 to StlEnd2 natively, S-TAKEPIC at the capture), the bodies' defaults (camapp 1, CPUs stand-in) measured and kept; since 4.1.36 the GUI cases under camapp 3 (Level Adjust, the EVF switch, OK after a touch) and the late 782 closed; 4.1.37 to 4.1.40 the flip's blockers (H-AUDSTART before the lens's start, the lever's SW_1 and the answers' order, H-CHAINREST after a tick, the AF library's init without CPU 1); since 4.1.41 the bodies' default: control camapp 3 with CPUs 2 and 3 native, `--take auto` native, S-THRREADY at a movie power-on | `test_take_native` per body, `test_facts`, `test_dispswitch`, `test_lens`, `check_level`, `test_servmain`, `test_touch`, `test_smswitch` | `docs/hle-gaps/4.1.md` 4.1.34 to 4.1.42 |
| CPU 2 native default on E143 and camapp 3 auto-wiring, tier 1 (2026-11-26) | `--cpu2 auto` default (native on E143, stand-in elsewhere; opt-in `--cpu2 stand-in`), retiring `S-CPU2` and `S-AUDCPU2` on E143 (C02); queue-flag binding table init `0x5002bfb9` (`initQueueFlagTables`) preventing CPU 2's queue `0x200a` from clobbering CPU 0's `PWR_MAIN` queue `0x000a`; multi-core `snapshot()`/`restore()`, `cpuContext()` on core 0 and `call.mjs` interleave pause; `XCPU_RING_SLOTS` expanded 256 -> 2048 inside the 64 KiB INTC debug window; `--camapp 3` auto-wiring `--play-native auto` | `test_cpu2`, `test_audio`, `test_c3take`, `playperf.mjs`, `golden.json` | `docs/hle-gaps/4.6.md` 4.6.12; `emu/ARCHITECTURE.md` C02 |
| Run-length bitmaps with no colour table (PR #10, 2026-11-27) | OSD engine (`src/dev/engine.mjs`) draws run-length bitmaps (formats `0x01`, `0x02`, `0x09`, `0x0A`) sent with neither inline colour-table bit set by taking the colour index as the palette index (E137 Highlight & Shadow grid `0x1039`; E118 stock INFO no longer hits `BMP_LUT`), while single-bit commands stay refused | `test_tools` | `emu/src/dev/engine.mjs` |

Instruction counts: the ISA row's 1,684,013 reachable instructions come from a reachability scan that is no longer in
the repository. `node emu/bin/fwmap.mjs` finds 5,186,071 instructions in the main block, because it also follows code
pointers held in data (vtables, handler and command tables). The scan's method is not available, so the two counts are
not reconciled.

## Next, in recommended order

1. **Depth on the ported bodies** (Multi-model step 7): ten bodies pass `bin/modelcheck.mjs` since 2026-10-23, its
   count probe included (eleven with E133 since 2026-10-29), E139 and E134 with PER_SCPU native over the sub-CPU link as E143, E146 and E147 (SCPU track
   step 2), and nine of them with the card's file system native (2026-10-25, hle-gaps/4.8.md 4.8.4); E145 joined them on
   2026-10-29, its card native too (`docs/model-survey.md` finding 22), and so did E148 on 2026-11-01, its card native
   and its menus the ListMenu build E147's is (finding 65). Since 2026-11-02 MENU opens and navigates the camera's own
   menu on every body of the E144 and E118 families in a play session, and modelcheck takes it (findings 66 to 68;
   Next stops below); the same day the shooting screen came back after S2 on the E118 family and seven more bodies
   and E120's and E122's EVF ran playback (findings 69, 70), REC_FILE's DCF steps ran natively on five bodies
   (findings 71 to 73), a tap reached the GUI on ten bodies of the E144 family (findings 74, 75) and INFO's still
   information came from the picture's record on all 19 (findings 80, 81). The E144 family's orange movie time `0:00:00` is the firmware's answer for the
   blank store's movie mode, which those bodies cannot record (2026-10-27, hle-gaps/4.8.md 4.8.5).
   The round of 2026-11-11 (findings 131 to 154, merged 2026-11-12): REC_FILE's own task on E130, E133, E129 and the
   E118 family (131 to 136, 143 to 148), the card's HLS side (the menu's format, the card out and in) on E147, E148 and
   eight E144-family bodies (149 to 153), and Delete's eraseCurrent natively (137 to 142) on the bodies of
   `emu/test/test_erase.mjs` ERASE_NATIVE, which since the merge holds E130, E133, E129 and E122 too. Since
   2026-11-23 the E118 family's software and GUI timers run on its second timer unit (hle-gaps/4.7.md 4.7.14), so the
   erase dialog's Yes erases natively on E122, E118 and E120 (findings 155, 174). The eight bodies whose shooting phase
   is a word (E137, E142, E140, E130, E145, E133, E129, E132) take pictures after playback too since 2026-12-23 (finding
   171).
2. **The open stops of the remaining bodies** (Multi-model "Next stops"): the E118 family past its board port (E122,
   E118 and E120 pass modelcheck on the TFT and the EVF since 2026-10-30, their cards native and their frames
   composed, findings 38 to 56; their count probes since 2026-10-31, the screen redrawn by INFO, finding 61). E133,
   E145 and the TG-5s (E129, E132: their charger's transfers on serial channel 9, `docs/model-survey.md` finding
   24) pass modelcheck since 2026-10-29.
3. **HLE of E143, step 2** (HLE of E143 below; step 1's static decodes are done): the cheap CPU 0 wins (a ticking
   clock, persistence by default, native group-0 keys and power lever, Level Adjust, the HDMI EDID). The ticking clock
   is in, and PER_SCPU runs natively against a transport-level model of the sub-CPU (S-SCPUDEV, 2026-10-23, in place of
   the request server S-SCPU; SCPU track step 2), so are the SCPU port registers and IRQ 320 (group 0
   natively, 2026-10-23), the HDMI plug down to the EDID (`--hdmi on`, 2026-10-23) and the accelerometer at its sample
   cache (2026-10-23, hle-gaps/4.7.md 4.7.3: ACC_MAIN, PER_SLOPE, the level gauge following a tilt input and Level Adjust
   completing natively on E143 and E146); persistence by default since 2026-11-08 (S-NVRAM, the players' default, on
   every ported body since 2026-12-23, survey finding 173; the first slot's card is kept too, hle-gaps/4.8.md 4.8.44;
   `emu/README.md` "The camera's kept state"). The power-off sequence is native on E143 since 2026-10-29 and on E146 and
   E147 since the same day, at addresses a rule reads from each body (hle-gaps/4.7.md 4.7.4: the power manager PWR_MAIN
   started natively, the lever's off run from the HFW's shutDown to the SCPU window's last write, with the sub-CPU's
   0x85 {1} through S-SCPUDEV or its own firmware, H-POWER ending the session there; the IO expanders stood in, S-IOEXP,
   on E143 and E146; E147 has none). S-TRAACK deletes the requests it answers as the exec would (2026-10-29,
   hle-gaps/4.4.md 4.4.2): the idle heap no longer grows. A workload of S1, S2, the menu and playback (2026-11-08,
   hle-gaps/4.4.md 4.4.2): S-DISPQ's replies now reach the application's queue, which frees the display manager's
   buffers (6 a pass); the firmware's own kept blocks are bounded; 22 events a pass wait for the OXF main thread, which
   runs only with the HLS components, and 5 S-RPC requests a pass stay, who frees them after a reply is open
   (test_camapp heapWorkloadSession). With the components' transactions native (`control camapp 3`, hle-gaps/4.1.md
   4.1.5) the OXF events no longer stay over S1 and S2; the menu and playback pass udf07 and the imgpro unit
   `0x9c600000` since 2026-11-09 (S-IMGPRO, H-IMGPROINIT, S-STAGE9), but camapp 1 stays the default (the next stops and
   the reasons in hle-gaps/4.3.md 4.3.1; their causes since 2026-11-10 in 4.3.2: TAKE's take-ready and the play module,
   with S-MODACK's full module queues fixed; since 2026-11-10 its TFT frames compose under the opt-in A-VSCHIST-3, and
   what still separates it from the default is in 4.2.4). Since 2026-12-03 control camapp 3 is E143's default session
   (`--camapp auto`; camapp 1 on every other body and with `--camapp 1`), with the play module native and S-TAKEPIC on,
   so S-RELSEQ is retired on E143's default path; golden's Player scenarios run to their end under it and their end
   states are read to cause (hle-gaps/4.3.md 4.3.30). Open on that path: the mode dial's Movie runs since 2026-12-03
   with the audio port's RX modelled (A-AUDIO-2, 4.1.26; before, it stopped at the RX open, 4.1.25); a movie recording
   on the route is not read (since 2026-12-13 the REC counter advances with lab time on E143 under S-MOVFRAMES, the take
   job's per-frame callback stood in, 4.3.47; on E146 and E147 too since 2026-12-14, the fact movie_frames by rule,
   their recordings' start and stop native, 4.3.53; E147's S&Q at the recorded rate since 2026-12-22, 4.3.64; the
   three's FHD 120/60p and time code, and the .MOV file on the card, since 2026-12-24, 4.3.81, 4.3.82). What
   S-MOVFRAMES stands for is read (4.3.51, 2026-12-14): the through request 7's event slots, which reach TAKE_MOV's
   frame callbacks, never run while recording, the frame record's +8 descriptor is 0 and MVR's recording byte is not
   set, so three producers stand behind it, not one. The movie standby's time left is getMovieCountdownTime's, DCF
   remain's words from the card's free space, natively (4.3.52); while recording it goes down by one a second on E143
   since 2026-12-22, by the movie module's own callback of the audio record, which S-MOVLEFT calls (4.3.65; on E146 and
   E147 4.3.77). REC at P is HIGHRES (function 123, High Res Shot on and off) by MODE_CUSTOM_SW_2's firmware default on
   E143 and E146, so no movie there is the camera's answer; a shot with it on ends the session by name at the
   pixel-shift merge, with no picture (4.3.75); E147's default is REC, which starts and stops the movie at P
   on the native route since 2026-12-22 (S-THRREADY at TAKE_FUNC 80, 4.3.63). The stop at a session's fifth full shot
   (SERV_MAIN's queue 253 full of the AF module's per-shot events, 4.3.30) is fixed since 2026-12-03 by starting
   SERV_MAIN natively (H-SERVSTART, 4.3.31). Since 2026-12-04 (hle-gaps/4.1.md 4.1.28; order item 7) `--take native`
   (E143, opt-in) runs TAKE natively on that path: full shots and REC at Movie with TAKE_MAIN's own take-ready and stop,
   S-MODACK off TAKE_FUNC's and TAKE_EXEC's queues and S-TAKERDY, S-AFRESULT and S-RELSEQ unused; S-TAKEAE answers
   TAKE_EXPOSE's frame-bound commands and S-TAKEPIC keeps the capture. Since the same day's second round (4.1.29) it
   runs at the default lever (SW_1, S-AF; S-FCSRESULT answers the AF's end, S-FCSREQ the AF library's requests to
   FCS_MOVIE and FCS_IP) and across the through start (the menu's close, the return from playback: S-TAKEAE's EXP side,
   S-TAKECAM's through end, H-TAKEMOV). The power-on's through start runs for TAKE since 4.1.30 / 4.1.31 (the boot
   take-over's kind 0, S-THRREADY), and since 4.1.32 the route's start screen and touch timing equal the stand-in
   route's (the start's S-EXPOSE at the shooting screen). Measured as the default (4.1.32) it failed at a power-off and
   the power-on after it, in subject detection and in three CPU tests, each fixed at its cause; since 2026-12-04 it is
   E143's default (`--take auto`: native under control camapp 3 with S-TAKEPIC and CPUs 1, 2 and 3 native; `--take
   stand-in` the opt-out), its subject frames mirrored at the lab's monitor position 4 as the firmware draws them there
   (A-MONPINS-1, hle-gaps/4.7.md 4.7.21) until 2026-12-13, when E143, E146 and E147 began to start at the monitor's
   normal position (A-MONPINS-2, H-LVSTATE; 4.7.24), the other bodies with a monitor switch on 2026-12-24 (model-survey
   finding 180): the subject frames and the AF target's left / right are no longer
   mirrored, and a blank store's MODE_RECVIEW 0 gives no rec view after a shot (the selfie start's rule had set it to
   30). The store's reset, which a blank store's first start runs and the factory reset calls, writes the same 0s
   (4.7.35, X on the three bodies), so H-LVSTATE stays: whether a reset camera at the normal position shows the SCP or
   the live view needs the camera. The menu's Reset (setup page 6, basic and full) runs the list resets (741 and 2109
   ids on E143), not that store reset (4.7.46, 4.7.54, X on E143, E146 and E147): the basic form keeps MODE_RECVIEW and
   MODE_LV_STATE, the full form restores them. H-LVSTATE wrote the property alone until 2026-12-14, so a mode dial
   change put MODE_LV_STATE back to 0: the TFT went to the SCP and LV to the EVF and back failed (flatpanda/om-emu issue
   14); it now writes through the firmware's setting write, as the |o| button does (4.7.47, X on the three bodies).
   The TFT's SCP (C1..C4's recalled 452 = 0, or |o|) through LV to the EVF and back failed on A-TPMASK-1's check,
   which wanted the live view's mask; it takes the mask of the GUI's screen that is up (4.7.48, 4.9.10).
   Since 2026-12-05 (4.1.33) the `take_still` opt-in lets S2's take-picture request reach TAKE_MAIN, whose still
   states run natively up to StlTake (STB_SEQ with the mechanism and strobe units, `src/dev/mec.mjs`; S-STLCAP,
   S-TAKEBC) and stop at the capture's request 7 (item 8); round 2 the same day: S-TAKEPIC stands in at that request
   and TAKE_MAIN walks StlTake to StlEnd2 natively to a full shot; round 3: TAKE_EXPOSE's state after the still read
   (TAKE_MAIN's still end steps it out of 5 while the 0x601's AE is open, which S-TAKEAE now holds), and `take_still`
   is the native route's default (the mutant `takepic-hold` the control).
   As of 2026-11-11 (hle-gaps.md, the round of 2026-11-10): S-DISPQ keeps a DISPLAY post made inside a DISPLAY run
   for the run's end (4.1.9); with TAKE native the first take-ready never ends, so a second shot is not taken (4.1.10;
   without the probe past phase 111 since 2026-11-11, 4.1.12);
   S-MODPOST takes the direct posts to module queues (4.1.11); cam.c's second init runs against S-CAMFE behind the
   probe's `cam_fe`, and no unit's handler passes EXP's `0x300` (4.2.5); the native encode's divide is the still's
   WB gains, which REC_PREPRO computes (4.3.4); REC_IMAGE runs on E146 and E147 (4.3.5); camapp 3's PowerError and
   EVF-switch stop (4.3.6) and its MF and card-slot row (4.3.7) are read to their causes, no stand-in added; and the
   play module runs under camapp 3 behind an opt-in, PLAY showing the picture's view with its decode stood in
   (H-PLAYSTART, S-PLAYDEC, A-JPEGDHT-1; 4.8.11).
   As of 2026-11-12 (hle-gaps.md, the round of 2026-11-11, merged 2026-11-12): without the probe camapp 3's shot gets
   past phase 111, S-TAKERDY posting TAKE's take-ready event, so half-press shots end in STANDBY and a full shot waits
   in phase 106 for TAKE's capture (4.1.12); S-SCPUDEV takes the power manager's `0x14` (4.7.6); cam.c's request 6 is
   the sensor's power-on, native under `cam_fe` as far as SSG1's command unit, no stand-in added (4.2.6); the
   histogram unit's bins are counted under A-VSCHIST-4 to A-VSCHIST-6 (4.2.7); camapp 1's AF mode follows the Fn lever
   (S-SEQSTANDBY, 4.3.8); the JPEG encode is a stage of the pipeline request, S-JPEGENC keeping the run (4.3.9);
   against golden's sessions camapp 3 ran 16 of 19 to their end on its branch, before the merge (4.3.10); the start
   tasks are probed natively and the broker's init runs before the HighLevel steps (4.6.3); E143 and E146 have two
   card slots, the second empty by default (4.8.12); and the play opt-in's view is decoded on the pipeline block's
   model (S-IMGPIPE, A-IMGPIPE-1, A-IMGPIPE-2; 4.8.13), S-PLAYDEC keeping a pre-reduced view (retired 2026-12-13:
   the pipeline block's reduction unit decodes INFO's detail view on E143, E146 and E147, A-IMGPIPE-8; 4.1.45).
   Since 2026-12-14 INFO's still information is checked under camapp 3 against the file on the three bodies, the
   native play module answering with neither S-PLAYSEQ nor S-PLAYCOMP (4.3.59); playback's other erases and edits
   are routed by their senders under camapp 3, Resize, Trim, Aspect, Black & White, Sepia and Saturation saving their
   files by the encode S-IMGPIPE has (4.3.62, 4.3.69, 4.8.42), Rotate and a picture with an Orientation drawn turned
   (4.8.41), the enlarged view run (4.8.40); open: Shadow Adj, whose preview needs the unit at `0x9c500000` (4.8.45),
   and Red-eye Fix, which stops the session on E143 (4.3.69); the view's offsets in the frame are the play module's own
   centring by rule (4.1.49; INFO's x of 24 drawn since 2026-12-22, and a file above 256 KB decoded in the parts the
   play module loads, 4.1.51); the pre-reduction's fixed-taps branch is the library's kind 0's, which no play reaches,
   and its codes 3 run in a play (4.1.48). As of 2026-11-13: E146 and E147 reach that point under camapp 3 too,
   S-TAKERDY and S-MODPOST reading TAKE's request protocol by a rule (4.1.13; E147's sessions had run its application in
   movie mode, its still / movie switch started at a movie position), and what of the still path below S2 runs natively
   is pinned on the three
   bodies (4.3.12: CreateParam, the create with the still constructor, ImageParam and the release; not the library's
   run, nor TAKE's shot-record fill and takepic).
   As of 2026-11-14: the still's request carries the requester's still Command 16 and the shot record the picture mode,
   so the create takes the constructor the camera takes (on E147 at COLOR, MONO and ART the one for bit 19, after
   CreateParam's extension allocates two buffers through MM natively; the hang of 2026-11-13 was the lab's Command 0,
   4.3.12); TAKE's exposure record reaches the shot's record by TAKE's own fill (S-EXIFPRM, 4.3.13, with the sized plan
   to a development hook); S-BOOTSTAGE sets the stage bits of sections 1 to 7 (4.6.4); and the media status follows a
   removal and a start with no card (4.8.3). Later that day the picture's shot became TAKE's own (H-SHOTALLOC, 4.3.13:
   ImageParam's sources find its buffers; the next stop is the parameter set's divide by the zero white-balance gains),
   and the still's stage builders were pinned standalone on E122, E143 and E147 (4.3.12, row 8a below).
   The SCPU survey (2026-10-23,
   `docs/om1-scpu-spec.md`) put the transport-level model before any LLE of the
   sub-CPU; it is built (SCPU track below).
4. **Debug API follow-ups** (Debug API follow-ups below): the route to a running play session (F31), the attached
   watch log's lab time, halt and trace filters are in (2026-10-23), and the gate gaps 1-3 and 6 are closed, the
   two code-fetch bugs they found fixed (2026-10-29); left are item 4's limits of the browser Worker's route and item
   7's Safari itself, its sync access handles untested (Firefox and WebKitGTK run the player, 2026-11-02).
5. **Emulator architecture** phases 2-5: finish phase 2's typed seams (machine port, options object, composed lab
   features), then ground the CPU and interrupts in the manual, then the time model. Phases 3 and 4 are also step 3 of
   the HLE plan: every device seam below the camera application waits on them.
6. **HLE of E143, steps 4-8**: CPUs 2, 3 and 1; task starts with the HLS bring-up; storage; TAKE native with its
   neighbours; then the blocks by user-visible gain.
7. **The A53 and its A9 siblings** (`docs/a53-spec.md`, `tools/a53-oracle/`): in the QEMU oracle (a patched build with
   the `om-isc` device for the ISC windows, the irqcon banks and the console UART) the A53's own Linux brings ISC up
   live: `isc_start` passes, the port-27 start completion arrives, sccore (26 / 27) and hhhr (30 / 31) answer an
   MN-side peer, and since 2026-11-08 isc_socket (3 / 4: a TCP server round trip) and isc_cgi (11 / 12 / 13 / 16: a
   GET and a POST) run end to end against a client inside the guest (spec 9.1). S-A53ISC (`emu/src/lab/a53isc.mjs`,
   not wired) answers those records as the A53 does, tested against the recorded exchanges; since 2026-11-26 it also
   handles multi-chunk CGI requests/replies and the five D-evidenced socket ops (`connect`, `sendto`, `shutdown`,
   `getsockopt`, `setsockopt`; `test/test_a53isc.mjs`). Since 2026-12-13 also `recvfrom` and `select`
   (spec 9, X in the oracle's UDP scenario) and isc_file's ports 5 / 6 / 8 (the GETs; port 8's call-back documented, not
   served) and isc_olnet's 19..21 (X). Since the same day wifi_upnp (24), wifi_mdns (25), wifi_remocon (1 / 2) and blebridge (28 / 29) too, as far as they
   run without a radio (spec 9.3; what needs wlan0 or a Bluetooth controller listed there). Next: wiring
   S-A53ISC to the native CPU 1, whose A53 power manager runs with the A53 off (hle-gaps/4.6.md 4.6.17); an in-JS
   AArch64 core stays optional.
8. **Hardware validation**, as soon as an OM-1 is available for photos or HDMI captures.

## Multi-model

The model survey (`docs/model-survey.md`, 2026-10-19) ran every body the update API serves, 32 from E100 (E-PL5,
2012) to E147, through the unpacker, `bin/port.mjs` and a play session; `node emu/bin/fw-survey.mjs` reproduces its
first columns. All 32 decode with one container, scramble and AM33 reset head. Every body outside the OM-1 line (E143,
E146, E147) has E144's MMIO family (ISC `0x8fe00000`, VSC `0x9c000000`), so E144's board is the starting point for 29
bodies; the bodies whose image runs at a `0x60xxxxxx` base pair 0.76M-2.08M instructions with E143, the 14 others
0.25M-0.88M.

| Tier | Bodies | Where it stands |
|---|---|---|
| ported | E146 OM-1 II, E147 OM-3, E148 OM-5 II | `bin/modelcheck.mjs` passes on the TFT and the EVF, the count probe included; E148 since 2026-11-01, its card native (`docs/model-survey.md` finding 65) |
| ported | E144 OM-5, E139 E-M1 III | `bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23), the count probe included |
| A | E134 E-M1X | `bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23), the count probe included |
| B | E137 E-M5 III, E142 E-P7, E140 E-M10 IV, E125 E-M1 II, E145 TG-7 | E137, E140 and E125: `bin/modelcheck.mjs`'s path passes on the TFT and the EVF, E142 and E145 (no EVF) on the TFT; the count probe passes on all five; E145 with MENU at its date and time setting (`0x1103`) after the start (2026-10-29) |
| C | E133 E-PL9, E130 E-M10 III, E129 / E132 TG-5, E118 E-M5 II, E122 PEN-F, E120 E-M10 II | E130: `bin/modelcheck.mjs` passes on the TFT and the EVF (2026-10-23), the count probe too; E133, E129 and E132 on the TFT (2026-10-29), their cards native; the E118 family's board is ported (2026-10-30): E122, E118 and E120 pass `bin/modelcheck.mjs` on the TFT and the EVF with their cards native and their frames composed (2026-10-30, findings 38 to 56), the count probe since 2026-10-31 with the screen redrawn by INFO before each window (finding 61: the applications ask for the count only when the shooting screen is redrawn) |
| D | E100, E101, E106-E113, E115, E117, E121, E126 | not tried |
| - | the new OM System PEN | not served as of the 2026-10-19 probe (E148-E199 answered nothing; E148 has since been served as the OM-5 II, finding 65): re-probe |

The status of each body, its first stop and the evidence are in `docs/model-survey.md` ("Per-body status").

Everything model-specific in the lab is E143 v1.9 data that a port translates: every code and data address in
`src/lab` (through `A()` and `src/fw/ports.mjs`), the specs' addresses, the VSC register names and the resource record
indices. Some of it is shape, not address, which no port translates (the UI_IN key matrix, the menu tables, the
resource form, the image base); each of these is now read from the model's own firmware (`src/fw/facts.mjs`,
`play.mjs` `uiin_layout`, `resources.mjs` `layout`), and a build without E143's ListMenu menus skips the menu tables.
A newer OM-1 release would move most of the addresses too, and the update API serves only the latest version
(`BLOBS.md`).

Choosing the body: `--model CODE|list` on `emu/play.sh`, `bin/play.mjs`, `bin/nav.mjs` and `bin/fetch-fw.mjs` (else
`OM_EMU_MODEL`, else E143), and the play page's model menu; a body the lab does not load on yet is refused with its
reason, and one whose session stops shows phase `error` (`emu/README.md` "Quick start").

How a port works: `bin/port.mjs` translates every E143 address the lab names through the cross-build map
(`src/fw/xmap.mjs`, placement in `src/fw/place.mjs`), runs the firmware rules of `src/fw/facts.mjs` on the model's
image and writes both into `src/fw/ports.mjs`, with the addresses it left at E143's value (`SAME`) and those of them
nothing places (`KEPT`); `test/test_portgate.mjs` names a literal that has not been through it (`emu/ARCHITECTURE.md`);
hand overrides in `src/fw/models.mjs` and `src/fw/overrides-E144.mjs` carry their evidence. A body with `port_via` is
ported a second time from a reference body through a leg map, which carries the reference's overrides (`carryOverrides`)
and fills what the direct map leaves unplaced (`fillUnplaced`). A rule's answer wins over a carried one. `node
emu/bin/port.mjs all` refreshes all 18 ported bodies in about a minute with every map from the cache; the direct map's
cache key holds the lab's 8-digit hex literals in their order of first occurrence, so a change to `src/lab` that adds or
reorders them rebuilds every direct map, from the memo of its searches in a few seconds each (about 5 min for `all`,
against about 37 min from scratch).

The plan:

1. Let the lab build a session for any body at a `0x60xxxxxx` base, before any new firmware work: the run-time base,
   the resource block's origin and forms, the mode dial, the language table, the board families and the menu framework
   are read from each firmware by rules. **Done** (2026-10-19) for the eleven E144-family bodies; the E118 family's
   board since 2026-10-30 (step 5).
2. E139 (E-M1 III) to E144's level, ported from E144 as well as from E143, keeping E144's overrides through the leg
   map. **Done** (2026-10-19): start and S1 on the TFT.
3. E134 (E-M1X) and E137 (E-M5 III) to their shooting screen, and the per-body cost recorded. **Done** (2026-10-19): 12
   stops on E134 and 10 on E137, most of which became rules that serve every body (`docs/model-survey.md` finding 8).
4. E142 (E-P7) and E140 (E-M10 IV) at `0x60020020`, then E125 and E145. **Done** (2026-10-20; E145 2026-10-29,
   `docs/model-survey.md` finding 22).
5. Tier C. E130 (E-M10 III), E133 (E-PL9), E129 and E132 (TG-5, 2026-10-29) are **done**. The E118 family's board
   port is **done** (2026-10-30, `docs/model-survey.md` finding 28): its controller has E144's registers one step
   lower (+0x200, +0x308..+0x314), its timer an IE and a status word for channels 1..8, its VSC a kind of its own
   (kind 3: no name table in the image, the register file the code names). E122 ports through E130 with its own
   overrides and its start runs natively to the camera application's shooting screen state (2026-10-30, findings 29
   to 31); E118 and E120 port through E122 and run to its earlier stop at UI_IN (findings 32 to 34: their GUI take,
   handler tables and GUI caller read by rules, E122's display task and the PWM block). A chained port takes nothing
   but its reference's overrides and carried knobs; E122's other fields are read by rules or given per body on E118
   and E120 (finding 43), and E118 reaches E122's shooting screen state on the TFT and the EVF (findings 44, 45).
   E122's card and file system run natively since 2026-10-30 (findings 41, 42: the family's forms of five storage
   seams read by the rule), which ended its movie time's divide by 0, and its TFT start runs modelcheck's path; its
   frames compose in the firmware's palette on both panels (findings 38 to 40), and E122 passes modelcheck on the TFT
   and the EVF (finding 47; the count probe since finding 61, the screen redrawn by INFO: the application asks for the
   count only when the shooting screen is redrawn).
   E118's and E120's display syncs are read (findings 48, 49), E120 passed POWER_ON (finding 53: the rec view word,
   read by form where the RecView trace is not held), the touch controller's INT wait (GIO pin 30) no longer makes
   E120's and E122's opens take 300 s and 500 s (finding 54, S-TPINTWAIT), and the family's cards are native
   (finding 50: E118's card line's request to the sub-CPU answered, S-SDSWITCH; finding 51: E118's movie record time's
   division by the frame rate stood in, S-MOVRATE); PLAY and INFO draw the picture's number (finding 52). With
   all of it together E118 and E120 pass modelcheck on the TFT and the EVF as E122 does, their frames composed, and
   are in its checked set (finding 56). The frame rate is the movie recorder's set-up's, which runs at a movie take
   or a movie's playback on CPU 2, not at the start: it is 0 on the camera too until then, and S-MOVRATE stands in
   for the MN103's DIVU by 0 alone, the record time native (finding 59, 2026-10-31). INFO shows the picture's date,
   size, exposure and focal length on the three (2026-10-31, finding 57: S-PLAYSEQ answers the play module's request
   3 from the picture's record; the Exif path does not run).
   The kind-3 VSC composes (kind 2's compositor with the family's palette groups and format words) and the EVF opens
   the built-in EVF, the family's device code 6, where the lab had opened the NTSC output (findings 35 and 36). Since
   2026-10-30 E122's TFT and EVF frames show its clock warning: the palettes by GUI layer (finding 38), S-DISPSYNC
   releasing its display sync module's synced updates (finding 39) and S-TPSEND serving its touch queue for the EVF
   (finding 40). Since 2026-11-10 the family's touch task runs natively, tapped on the TFT (finding 88) and with the
   EVF active as the code says (findings 113 to 116: E118's panel closed, the others' EVF touch pad gated by the AF
   Targeting Pad).
6. Tier D: no work planned. Their ports place 60-80% of what tier A places; the survey keeps them as a record.
7. **Depth on the bodies that reach their shooting screen** (proposed 2026-10-21). Take E144, E139, E134, E137, E142,
   E140, E125 and E130 through modelcheck's path: S2 writes a card image, playback shows it, the menu opens; then the
   EVF. Done when `bin/modelcheck.mjs` passes on each. **Done** for E144, E139, E137 and E125 (2026-10-23, `MODELS`
   `checked`): their starts had been USB starts (the idle image's power lever and USB connection, survey finding 9;
   S-NOPOWEROFF retired), and their EVF starts met the kind-2 channel's timing bank, the change task created at run
   time and the EVF's scaled OSD planes (finding 10). **Done** for E134, E142, E140 and E130 too (2026-10-23, round 2):
   the EVF open's synchronous command to the touch task (finding 11), the shooting callbacks' ids per build (finding
   12), the OSD bitmap format 9 and the lens record's layout and buffer (finding 13) and E130's AF upload (finding 14).
   Round 3 (2026-10-23): the shots query is placed where each build's getAvailableShootCount asks (finding 15), so
   E142 and E140 show 999 shots, and modelcheck's count probe checks that the screen draws S-CARD's count (finding 16):
   E142, E140 and E130 passed it at once, the E143 and E144 families (E143 too) once S-CARD's card is in the first
   slot's detect state (finding 18). This comes before more bodies: a body counts as supported once it passes
   modelcheck.

Throughout: re-probe the update API (`fw-survey.mjs probe`) for the new PEN; a new `.BIN` goes into `BLOBS.sha256` and
the survey table.

### Next stops

- **The menus of the other bodies:** done in a play session (2026-11-02, model-survey findings 66 to 68): MENU opens
  the camera's own menu on every body of the E144 and E118 families, RIGHT, DOWN and OK navigate it and MENU goes
  back and out, on the TFT and the EVF; `bin/modelcheck.mjs` takes MENU, DOWN, MENU on each.
  Three lab causes, each read: the kind-2 OSD planes' stacking, which E144 and E148 set the other way round (the word
  at `+0x1a4`), the event storm guard counting GESetEvent's coalesced sets, and the OSD engine's guards refusing E137's
  and E125's buffer sync across two records; E122's and E120's MENU on the EVF runs since the kind-3 VSC's line
  compare (finding 70). `bin/nav.mjs` runs on these bodies since 2026-11-16 (model-survey finding 160): its bring-up's
  checks read each body's shape by rules (`src/fw/facts.mjs` menuState, iconStores, apiObject, guiDevices; the tasks
  started), STATE_MENU is the state the firmware names SS_MENU/ID_ST_MENU, and its events go at the build's index of
  E143's message; OPEN, DOWN, MENU, MENU run in time mode on 13 bodies (`test/test_nav.mjs`; 18 since 2026-11-22,
  below). Left: E146's and E147's EVF menu composite (PLANC 0xb2, as their EVF playback). Nav's frames on E137,
  E142, E140, E125, E130, E133, E122, E145, E129, E132, E118 and E120, whose GUI's updates wait for the application's
  display sync, show the menu since 2026-11-23: nav releases the sync as play's S-DISPSYNC does (hle-gaps/4.7.md
  4.7.15; `test/test_nav.mjs` checks the frame per body).
  Since 2026-11-24 the TG-5s' (E129, E132) nav menu frames show the value column and the whole "Set" label: nav posts
  the application's TFT connect on every ported body, whose layout reset sets their GUI's layout 0 (hle-gaps/4.7.md
  4.7.22; `test/test_navlayout.mjs`).
  Since 2026-11-22 (model-survey finding 162, hle-gaps/4.7.md 4.7.9) nav runs on all 18 bodies: its bring-up runs play's
  power steps on the bodies with the power task and waits out POWER_ON's power-source read (E145, E129, E132, in time
  mode), and posts the connect message E118's and E120's GUI waits for before its loop (H-GUICONNECT).
- **The card on the other bodies:** done for nine (2026-10-25, hle-gaps/4.8.md 4.8.4) and E145 (2026-10-29): a rule reads the file system's
  seams in each image (`src/fw/facts.mjs` fileSystem), and E146, E147, E144, E139, E137, E142, E140, E125, E130 and E145
  format a blank card, mount it, count from it and write S2's file (`src/fw/models.mjs` card_fs, S-SDPOWER for the
  E144 family's card supply). E134 since 2026-10-29 (hle-gaps/4.8.md 4.8.7, model-survey finding 23): its first fopen
  blocked on UI_OUT's queue, the lamps' module its file layer asks for the card's access lamp, which H-UIOUTSTART now
  runs. The HLS side (Card Formatting from the menu, the card out and in) on E146 since 2026-10-29 (4.8.7), and on
  the E118 family (E118, E120, E122) since 2026-11-10 (model-survey findings 124 to 129): its application runs the
  media control itself, so Card Setup's Format formats the card natively and only the camera base's part of its end
  is stood in (S-MDAEND); the card out shows the firmware's own No Card screen and the card in brings the count
  back (S-MEDIA), at the seams a rule reads (`src/fw/facts.mjs` mediaHls). On E147 and E148 since 2026-11-11
  (model-survey findings 149 and 150): E143's seams, each function paired by the map and compared; E147's two stops
  were the test's keys (E143's path, past a card choice the one-slot OM-3 does not show) and the card input's
  lookup. On E144, E139, E134, E137, E142, E140, E125 and E130 since 2026-11-11 (findings 151 and 152): their
  application formats the card itself as the E118 family's, and the rule reads their forms (a static reception,
  four media kinds, another start, the card switch by the SD driver's asks). The tests walk the menu to Format by
  what the firmware draws (`src/lab/menuwalk.mjs`, finding 153), not by key counts. On E133, E145, E129 and E132
  since 2026-11-16 (finding 157): the rule's facts ran unchanged; the stops were the test's (the TG-7's and the
  TG-5s' date and time setting at the start, the TG-5s' canvas scaled to their wider TFT and their short menu tabs,
  which the walker now reads, and E133's format ending before the card input was tried). Left (findings 154 and
  157): the second slot (on E143 and E146 since 2026-11-11, hle-gaps/4.8.md 4.8.12), the media control's other
  commands (the playback menu's Erase All on E143, E146, E147 and E148 since 2026-11-16, hle-gaps/4.8.md 4.8.15), and the HLS side with an SDXC card on these bodies (on E146, E147, E148 and E139 since 2026-11-22, hle-gaps/4.8.md 4.8.19; E144 stops at its start's divide, 4.8.7); E133's, E129's and E132's cards are native since
  their starts run (2026-10-29).
- **The card, next on E143:** Card Formatting from the menu and the card's removal and insertion while the camera
  runs are done (2026-10-24, hle-gaps/4.8.md 4.8.3: S-MDACTRL and S-MEDIA stand in for the HLS function component and
  media manager, the application's media control runs natively). REC_FILE's own DCF steps since 2026-11-02
  (hle-gaps/4.8.md 4.8.9, `docs/model-survey.md` findings 71 to 73): S-RECFILE records S2's picture as REC's recorder
  (`0x519f9dd7`) does, the fnode of the next DCF number, the cluster reservation, the chain write, the directory entry
  and the registration each run natively, so the firmware's image count and next number follow the picture in the
  same session and S-CARD's image count and list retire (on E143, E146, E147, E144 and E148, whose recorder the rule
  reads). REC_FILE's task itself on E143 since 2026-11-08 (hle-gaps/4.8.md 4.8.10): REC_IMAGE's packet, REC_IMAGE's
  header maker natively (the file's Exif, maker notes and XMP the firmware's), S-RECFILE retired there; on E146 and
  E147 too, at the addresses and layouts a rule reads (`src/fw/facts.mjs` recFile: their 276-byte packet and REC_IMAGE's
  image record), with each body's Model in the file. REC_IMAGE's task itself on E143 since 2026-11-10 (hle-gaps/4.3.md
  4.3.3: H-RECIMAGE, S-RECREQ in S-RECIMAGE's place, the header clear's fill native, S-JPEGENC the encode only); on
  E146 and E147 too since the same day, at the addresses a rule reads (hle-gaps/4.3.md 4.3.5, `src/fw/facts.mjs`
  recImage), S-RECIMAGE retired there. The WB and ISO brackets record every frame there (4.3.70), and on E144, E148 and
  E139 since 2026-12-24, where REC_IMAGE's task runs too (survey finding 177); on the 13 others such a shot records one
  picture. On all 16 the file follows the aspect setting, a RAW picture is refused by name, RAW + JPEG records its .JPG
  alone (S-NOORF), and the Exif size and thumbnail are filled (finding 178). The E144 family's REC_FILE since 2026-11-10
  (another REC version, hle-gaps/4.8.md 4.8.10, findings 118 to 123): natively on E144, E148, E139, E134, E137, E142,
  E140 and E125 at the addresses `src/fw/facts.mjs` recFileQueue reads (REC_IMAGE's part there S-RECIMAGE's), each
  file's Exif with the body's Make and Model. E130's, E133's and E129's since 2026-11-11 (the REC version before the
  family's, `docs/model-survey.md` findings 131 to 136): natively at the addresses `src/fw/facts.mjs` recFileInline
  reads (a 284-byte packet, REC_FILE's loop inlining its start and finish, rec_make_file's file context on its stack,
  the 96-byte recorder's builders). The E118 family's REC_FILE since 2026-11-11 (an older REC version, findings 143 to
  148): natively on E122, E118 and E120 at the addresses `src/fw/facts.mjs` recFileFrame reads (the packet on REC_FILE's
  stack, the file context in rec_file_record's frame, the reservation REC's own call of the file system, the chain
  write's reply from a queue FILECLBK answers), REC_IMAGE's part S-RECIMAGE's with rec_jpeg_exec native; S-RECFILE and
  S-RECHDR retired there. E145's and E132's since 2026-11-16 (`docs/model-survey.md` finding 156): E145's, the family's
  version with an inlined loop, at the addresses recFileQueue reads, E132's, E130's version through
  rec_file_destination_record, at recFileInline's; S-RECFILE is now in use on no body.
  RAW and RAW + JPEG files on E143, E146 and E147 (hle-gaps/4.8.md 4.8.36, 4.8.39: the .ORF with the firmware's header
  and S-RAWFRAME's frame uncompressed, the RAW codec stood in, S-CIC). Next: the RAW codec's stream, the .ORF on the
  other bodies (finding 178), RAW with the second slot, the second slot's card kept between runs (4.8.44); the HLS media
  manager itself (camapp 2 does not create it) in place of S-CARD's and S-MEDIA's requests; the second slot (its switch
  `0x1518`, and S-CARD's start value of its mount state: done 2026-11-11 on E143 and E146, hle-gaps/4.8.md 4.8.12: two
  card slots, the second empty by default, each slot's card-detect pin a pin of the body IO expander, a second card
  mounted from its own port, S2 on the card the save settings name; since 2026-11-16, 4.8.14, the save settings set from
  the camera's own menu, whose six names the firmware draws, Dual Same's S2 on both cards through REC_FILE's own
  double-slot record (the same bytes under one DCF number, read back on each), and Auto Switch with the first card full
  (the application moves the save slot, S2 on the second card); Dual Independent since 2026-11-22 (hle-gaps/4.8.md
  4.8.20: with the two slots' settings alike S2 on both cards) and 2026-11-23 on E143 (4.8.24: with them different
  REC_IMAGE's second image, each card its own file and header), on E146 since 2026-11-24 (4.8.28: the offsets by the
  rule dualSlot; open: RAW or TIFF on a slot); E139, E134 and E125, the other two-slot bodies, since 2026-11-22,
  hle-gaps/4.8.md 4.8.17: their detect UI_IN's level alone, the second slot empty by default, a second card at the start
  mounted from its own port and S2 on the save slot's card on E139 and E125; E134's second card, the slave ASIC's, since
  2026-12-01 (4.8.31: its file requests over the slave's mailbox and CCI answered by S-SASICFILE, the card mounted and
  S2 on it; open: the slave's card records where the first slot is empty or the capacities differ); open there: the
  run-time change of the second slot, RecordMediaMode);
  the media control's other commands (erase all, copy, unlock; the erase all done 2026-11-16, hle-gaps/4.8.md 4.8.15:
  the playback menu's Erase All sends command 3, S-MDACTRL calls the picture file API's erase all natively and FILECLBK
  runs the DCF edit's ALL_DELETE, a locked picture kept, the card read back, on E143, E146, E147 and E148; since
  2026-11-22, hle-gaps/4.8.md 4.8.16, Reset Protect's unlock all 5 natively on the four, its Wi-Fi notification native,
  and Erase All's Save, the rating-exclusive erase all 6, natively on E143 and E148, a rated picture kept (on E146 and
  E147 too since 2026-12-01, their DRAM 512 MiB); since
  2026-11-23, hle-gaps/4.8.md 4.8.23, Copy All's copy all 2 natively on E143, card 2 read back; since 2026-11-24,
  hle-gaps/4.8.md 4.8.27, on E146 too; since 2026-12-01, hle-gaps/4.8.md 4.8.30, on E139 and E125 by the
  application's own switch-form media control, its end S-MDAEND's; since 2026-12-14, hle-gaps/4.8.md 4.8.35, on E134
  too, the copy to the slave ASIC's card through S-SASICFILE's writes; since 2026-12-22, hle-gaps/4.8.md 4.8.38, slot 2
  to slot 1 on the five, and a full target and one taken out with the firmware's own messages; E134's second slot goes
  out and in at run time through the firmware's own path since 2026-12-14, 4.8.34, and 0xf3 / 0xf2's sender is the
  continuous shoot's notifyContinueShoot, which does not run in the lab);
  an SDXC card (done
  2026-10-29, hle-gaps/4.8.md 4.8.6: S-SDCARD's card SDXC above 32 GiB by `OM_EMU_CARD_SIZE`, an independent exFAT
  reader `refs/exfat.mjs`; the firmware formats a blank 64 or 128 GiB card exFAT in an MBR partition and mounts it,
  X; the tooling, the HLS side and the other bodies with it on 2026-10-29, 4.8.6 round 5: the Card panel and
  modelcheck read exFAT, the browser player takes a card size, the menu's format gives the card exFAT again and the
  card out and in mounts it again, X; eight more bodies format a 64 GiB card exFAT and run on, and E144 stops at the
  application's start on its own divide by zero, read in 4.8.7: the blank store's 4K 60p mode has no rate on E144,
  its movie parameters do not test that query, and exFAT's second query passes without the table; the manual
  leaves the result undefined, so the stop stays, FIDELITY-NOTES 3.2); the SD
  host at its registers with its interrupts and card detect (seam A); playback of the card's files (a JPEG decoder at
  the codec seam; under camapp 3's play opt-in the play module's own decode on S-IMGPIPE since 2026-11-11, hle-gaps/4.8.md
  4.8.13); a movie take natively (TAKE_FUNC, TAKE_MOV), which runs the movie module's set-up: its frame rate,
  which the movie time query reads, is 0 before a take on the camera too, so the query's `0x39000903` is the camera's
  (2026-10-31, model-survey findings 59, 60).
- **The movie time of the E144 family:** read (2026-10-27, hle-gaps/4.8.md 4.8.5), nothing to model. With the card native
  (2026-10-25, hle-gaps/4.8.md 4.8.4) the E142 lineage shows the card's time (E142 and E140 `0:10:45`, E130 `0:37:22`, X:
  frames); E144, E139, E137 and E125 show an orange `0:00:00` beside the card's count because the blank store's movie
  mode (settings id 696, E144's `MODE_IMAGE_QUALITY_MOVIE`, = 1: UHD 4K at 60p) is one their codec rate tables have no
  rate for, so the bitrate check fails (`0x3a040001`, `0x39000105`) and the count is 0; with a mode the table has, the
  same native path draws the card's time (E144: `0:36:59` in FHD, X). Open there: whether a body leaves the factory in
  that mode. While recording, the recorded time counts on all sixteen (S-MOVLEFT, 4.3.77; E144, E148, E139, E134 and
  E125 draw it); the drawn time left stands, as they write no movie file (E143, E146 and E147 do: S-MOVFILE, 4.3.81).
  E143's movie item asks getMovieCountdownTime, whose time-left wrapper reaches S-CARD's movie query (`0x503f3dd3`);
  E142's getMovieTimeInMedia runs in its sessions (E142 `0x5076da59`, X); its time comes from the movie time in media
  (E142 `0x502ae8f3`, the place of E143's `0x503f1bcd`, module `0x5000e`), which asks the DCF remain movie time
  (`0x505fd798`).
- **The GUI state table's length:** done (2026-11-02, survey finding 82): the lab names as many parents as each build's
  name lookup searches (rule stateTableBound, fact `gui_states.parents`): 12 on E143, E146, E147 and E148, 18 on the
  other 15, whose SS_MENU (`0x11`) and five more parents printed unnamed before.
- **INFO's still information on E143 and the E144 family:** done (2026-11-02, survey findings 80 and 81):
  S-PLAYCOMP writes the picture's own record as S-PLAYSEQ does (the camera's clock at the capture, now read natively
  on every body by E143's `0x5005a59e` at its place, the JPEG's size, the exposure, the lens's focal length at the
  build's offsets, E134's and E132's included), where it wrote 5184 x 3888 and left the date and focal length to
  the struct (E143 `0mm`, E144 `0000.00.00 55:00:00`; now `25mm`, `1620x1080`, `2022.01.01 00:00:00`, X).
  `test_playinfo` covers the 19 bodies. Open: the picture's Exif and the play module's load of it (the native path;
  findings 90 to 92, 2026-11-10: the component method, play API, header read and parse it stands for run on no body;
  on E143 under camapp 3 the play module's load and parse run behind an opt-in, hle-gaps/4.8.md 4.8.11; on E146 and
  E147 too since 2026-11-22, by rule, as far as the view decode's go, and since 2026-11-23 the decode on S-IMGPIPE too,
  4.8.18, 4.8.22, 4.8.26). E143's INFO composite is drawn with its highlight and shadow warning (A-HILIGHT-1,
  A-HILIGHT-2, hle-gaps/4.2.md 4.2.10), the other bodies' too (A-HILIGHT-3, survey finding 181). The built-in lenses'
  focal length since 2026-11-16 (survey finding 158): the getter the EXIF set stores FocalLength from (rule
  builtinFocal, fact `lens.focal`) runs natively at a capture, 4.5 mm on E145, E129 and E132 (0 mm before), the TG-5's
  zoom number by S-ZOOMNO (its variable init's first store; the init is not run). The files' Exif FocalLength is the
  getter's (finding 175). Open there: a zoom other than the wide end.
- **Touch on the E144 family:** done (2026-11-02, survey findings 74, 75): the controller at slave `0x48`, which every
  body but the E143 family reads, is modelled from its driver's report parser (`src/lab/touchpanel.mjs`), the touch
  init runs before the display open where the open arms the driver (H-TPINIT), and S-TOUCHMAP posts the build's index
  of the touch message; a tap on the touch mode icon cycles it on E144, E148, E139, E134, E137, E142, E140, E125, E130
  and E133 (`test/test_touch.mjs`), and a tap in the super control panel selects its cell. Open: the controller's own
  event codes and status bit (I / ?, FIDELITY 7.11); the control area (the application's Set_Touch_Panel_Ctrl_Area is
  called on the EVF alone); what the application does with the AF target of a tap in touch AF, which it takes natively
  on every body and which changes nothing on screen (finding 176). Touch on the EVF since 2026-11-10 (survey findings
  113 to 116): the application's EVF touch pad (its control area x 290..719) and the GUI's mask by the AF Targeting Pad,
  a tap reaching HFW only with the pad on, X on the eight with an EVF; the pad's slide and double tap are not tried. The
  event map's shift on E137, E142, E140, E125, E130 and E133 (two entries fewer before E143's 109) also moves MENU_EVENT
  and CONNECT_EVENT there (finding 75).
- **Touch on the E118 family:** done (2026-11-10, survey findings 84 to 89): the open read by its form and the
  gesture mask's word by its set's store (on E130 and E133 too, whose map had placed another word), E118's inline INT
  waits by a third form for S-TPINTWAIT, the controller's version `0xc400` and S-TPREGLIST for E118's power-up list
  (a firmware download, a calibration and a register list over the touch transport, which E120 and E122 do not run);
  a tap on the touch mode icon cycles it and a tap in the super control panel selects its cell on E118, E120 and
  E122 (`test/test_touch.mjs`), the touch message at index 107 as on E137. Since 2026-11-10 (survey findings 113 to
  117): touch with the EVF active as the code says (E118's application closes the panel; E120's and E122's EVF touch
  pad, x 290..719 and the whole panel, passes taps only with the AF Targeting Pad on, X); H-TPSTART left out on the
  family and the E144 family, whose application's start opens the panel itself (as E143's does, X; E143 keeps it);
  `0xc400` is the version the downloaded program sets at `0x1c14`, the one the list's checks take (D, read as Thumb
  code). Open: which version a controller without that program answers before any download (?: a read on a camera
  would settle it; with 0 the download runs through the write's stand-in, touch still working, X; a controller whose
  version changes with the download is not modelled); the 117 bytes at `0x1400` (a record that is 0 in the lab);
  E120's first tap on its EVF touch pad, which ends as LIFTOFF (X, why not read).
- **The clamp-form bodies' AF upload:** since 2026-12-14 S-TAKEFRAME asks the 12 clamp-form bodies for mode 3, so S1's
  upload is stored (survey finding 165); since 2026-12-22 DISP_FRAME, a task of CPU 0 there, is started and wakes for it
  (H-DFTASK, finding 166); it shows nothing until the kind-2 compositor draws IMG3's format 2 at 1:2 and the draw's own
  gate is open; the eight face colours are not modelled there either.
- **RECORDING_MOVIE's function id:** read per body from the function name table since 2026-12-14 (rule funcMovie,
  hle-gaps/4.5.md 4.5.3: 26 on eleven bodies, 27 on seven, 28 on E147); since 2026-12-22 S-CPU2's ring descriptors are
  placed by a rule (ipiTables) and REC records on E118, E120, E122, E125, E130, E129, E132, E133 and E145 too
  (hle-gaps/4.5.md 4.5.4, X).
- **E145's AF upload:** read (2026-10-29, survey finding 22): the TG-7's frame plane has modes 1 and 2 only, its
  mode 2 the place of E143's UP_LOCKON, and nothing writes the mode-3 frames DISP_FRAME reads, so S-AFOSD gives it
  no upload (rule framePlane, which also places UP_AF on the other clamp-form bodies and retires E130's override;
  E144's redundant `0x500257ce` override was removed from `src/fw/overrides-E144.mjs` on 2026-11-26).
  Open: what draws the TG-7's AF result (S1's frame shows the GUI's target brackets only, X).
- **The touch task's power-up wait:** before the play bring-up sets the lab microsecond clock, the touch panel's 40 ms
  interrupt wait (and E137's 150 ms one) takes one lab sleep of 2 ms per microsecond-counter read, 40,001 sleeps (X,
  survey finding 11); why the counter advances one per read then is not read.
- **The kind-2 VSC:** which register selects a channel's timing bank (the model follows the last vertical total written,
  I). The live view is drawn on all 13 bodies since 2026-12-23 (finding 169), and the eye sensor and LV switch goes both
  ways on the seven with an EVF (finding 170), in playback, while recording and at the clock prompt too since 2026-12-24
  (hle-gaps/4.9.md 4.9.10).
- **The E143 family's USB connection:** E143, E146 and E147 keep `0x0400` at state 0, which on the E144 family is a
  cable (survey finding 9); their starts publish no USB connection from it (X). On them it is the SCPU port scan's
  PC13, reported through the group-4 producer: since 2026-10-25 the port scan runs natively at the bring-up
  (H-UIINSCAN) with PC13 low in the model, which keeps state 0, and a change of PC13 arrives as the sub-CPU's
  message `0x08` (hle-gaps/4.7.md 4.7.1). PC13 is active low and state 0 is the application's "connected", so the lab's
  sessions started with a cable in (D, hle-gaps/4.10.md 4.10.2) until the idle without one below; S-USBCABLE follows it
  (first step a plug). The code's two consumers end at S-TAKEOVER's module 9 state 2 (X). The idle at PC13 high is
  opt-in on E143 since 2026-11-24 (`OM_USB_IDLE=out`): the application calls shutDown itself at the lever's off, and
  H-POWER follows that call to the last write, with the sub-CPU in standby (4.10.3). Since 2026-11-24 S-USBHOST answers
  the USB driver's state query behind isCommunicateUsbDevice (PC_PD_CMD_EXEC command 8): under control camapp 3 from a
  start with the cable out a plug issues PC_START_PC_USB_SELECT, the GUI shows "One Moment" and the PC application's
  startPc runs (X, 4.10.4). `out` is E143's default since 2026-12-03 (hle-gaps/4.3.md 4.3.19, 4.3.28), as the lab's
  start is the power lever's with no cable: with the cable in, UI_IN's level getter answers the power switch with the
  USB switch's level while the settings item 8130 holds its default `0xA55A`, so the lever's off reaches the application
  as OLY_POWER_SW_OFF only with it out; S-SHUTDOWN stands in only with the cable in. Since 2026-12-03 not under control
  camapp 3 either: with the cable in the firmware makes no power-off at the lever's off (OLY_POWER_SW_ON), so the
  session is kept; an unplug from a cable-in start makes the application's own power-off, refused there for now
  (hle-gaps/4.3.md 4.3.32). `out` is E146's and E147's default too since 2026-12-05 (4.7.23). Open: the PC application's
  connection after a choice on the USB select screen (the screen itself is a user's with `--usb host` on the three,
  4.10.6).
- **E137's display sync:** S-DISPSYNC stands in for the camera's release of the start's display sync (stopRecView's
  sync-word clear, then an image sync of the kind the pending state takes). What the camera waits for before the
  release is not known (I: once its through image shows; finding 100 reads it on the E118 family, the display's first
  image update, I; E137's code is not checked). E143's GUI asks for the sync at a recording's start too
  (shutter spec item 44), so the recording frames of the camera-application tests should be looked at.
- **E145's start:** done (2026-10-29, survey finding 22): it ends in `0x1103`, its date and time setting on the
  unset clock, which modelcheck answers with MENU (`START_PROMPT`; a set clock was weighed and not taken: it is a
  user's state, and it would drop E143's start prompt from golden); S2's OSD format 1 bitmaps are decoded, and
  S-RELSEQ posts the callbacks due at one lab time together, which ends the application's self-deferral of the GUI's
  event 19. The 1440-wide TFT area is the display path's two samples per panel pixel (the GUI's 720-wide canvas
  doubled by the OSD resizer, the through-image size table E142's with the widths doubled, D / X); why the panel
  takes two samples per pixel is ?.
- **E133's start** (done 2026-10-29, `docs/model-survey.md` finding 20): the waits were the threads' message
  receives; the GUI creator was never called because the boot service judged from the wake-up issue was the battery
  insertion's, UI_IN's boot key being 0. S-BOOTKEY (the power switch's code) and the card native: `bin/modelcheck.mjs`
  passes on the TFT, count probe and card included. Open: the issue's second factor's source.
- **E129's settings store** (done 2026-10-29, finding 20): the flash read waits for stage 1's bit, which the stage step
  `0x50022f51(1)` of the init task's chain sets; the step's region set-up writes a block the lab does not model, so
  S-BOOTSTAGE sets the bit. The start then runs to E132's stop.
- **E132's camera application start** (moved 2026-10-29, findings 21 and the E132 status): the send is deferred to
  IRQ 29 on the posting core, raised by the write of 1 to `0x9b800030`, the first of the E144 family's six trigger
  words (IRQs 29..34); the other starts of the family post nothing (E144, E142, E130, E133 measured). With the triggers
  on the board, H-DPCINIT at the bring-up and the power task started (H-PWRTASK, its charger init sets the channel's
  configuration), the send runs and the request waits for the internal charger's transfer on PER_SIO channel 9.
- **The TG-5s through modelcheck** (done 2026-10-29, finding 24, hle-gaps/4.7.md 4.7.5): the serial controller driver's
  transfer starts are the seam (S-SIOIIC, a rule reads the driver's parts on 15 bodies), the charger at the far end
  (S-CHARGER: what the request's code shows, the read-back's register file I), PER_SIO's channel map set by its own
  setter (H-SIOMAP: it had never been set, every channel's index a byte of low memory, which also made the panel's
  open loop spin); E129 with its card native ends in the date setting MENU cancels; E132's "Busy" was the industrial
  category update's request to CATEGORY_MAIN, a module queue E143's target table lacks (S-MODACK answers it and
  LOGGER_MAIN by `modack_queues`), its date setting has no Cancel and the clock is set. Open: the controller at its
  registers; the channel map on the other bodies (E143's too); E144's charger (S-INTCHA) as an S-SIOIIC device; why
  LOGGER_MAIN's unanswered request fills queue 6 (?; 2026-11-10, hle-gaps/4.3.md 4.3.2: the guard then named the last
  send's queue, I, and the stop no longer reproduces, X); the TG-5 frames' teal background (?).
- **The E118 family** (findings 28 to 31): the board is ported. Since 2026-10-30 UI_IN's forward sites and the
  DISPLAY loop's replies are read by shape (the E118 family forwards inline), the constructor tables by the module
  loader's own counts on every body (finding 30), and E122's start reaches the shooting screen state `0x0108` with the
  GUI drawing the clock warning (finding 31). The movie time's divide by 0 at the first long timer and at S1 was the
  file system's volume object, which the file system's bring-up creates: since 2026-10-30 `src/fw/facts.mjs`
  fileSystem reads the family's forms (its SD command layer's fields, the file layer's flash records, the album
  manager's init, the drive status, the flush) and the lab reads dosfat's result from FILECLBK's reply where dosfat
  does not store it in its block (the family);
  E122's card is native and its TFT runs S1, S2 (its picture on the card), PLAY, INFO and PLAY (findings 41, 42).
  With findings 38 to 40 its frames compose and E122 passes modelcheck on the TFT and the EVF (finding 47). E118 and
  E120 stopped at the GUI message take's observer (E143 0x510c2a2e); since 2026-10-30 they run past UI_IN (findings
  32-34, 37), to `0x0108` with E122's other fields read or given, the family's serial transmitters idle and E118's
  overlapping image records loaded at their requests (findings 43 to 45), E120 past POWER_ON with the rec view word
  (finding 53), and with their display syncs read (findings 48, 49) and their cards native (findings 50, 51) both
  pass modelcheck on the TFT and the EVF (finding 56). The three ask for the remaining-shots count when the
  shooting screen is redrawn (the start, the shooting information's 3 s timer, PLAY back, INFO, a shot) and pass the
  count probe with INFO's redraw (finding 61). Since 2026-11-02 the shooting screen comes back after S2's rec view
  (finding 69: S-RELSEQ posts the through image's start after END_RECVIEW, on which alone the family's GUIs, and
  those of E142, E140, E130, E133, E145, E129 and E132, leave the rec view's display) and E120's and E122's EVF run
  PLAY, INFO and PLAY (finding 70: the kind-3 VSC raises its line compare, on which the EVF panel's command
  scheduler runs; modelcheck runs the family's EVF through playback). Open on the family: the picture's Exif and
  the play module's load of it, which INFO's still information stands in for (finding 57) as on every body (findings
  90 to 92, 2026-11-10: S-PLAYSEQ and S-PLAYCOMP stand for the same component method, play API, header read and
  parse, which run on no body but E143 under camapp 3's play opt-in, hle-gaps/4.8.md 4.8.11; finding 106). The Exif's
  exposure time, F number, ISO and focal length are the EXIF set's own conversions of the plan (finding 175); its other
  values stay the template's, as the set divides by zero in the lab (finding 103) and REC_IMAGE's task does not run on
  the family. Done on the family (2026-11-11, findings 143 to 146): REC_FILE's own task records S2's file on E122, E118
  and E120, read by a rule (`src/fw/facts.mjs` recFileFrame: the task by its loop, the packet's fields from the code
  that uses them, the DCF open, REC's own cluster allocation, the chain write with the reply queue FILECLBK answers, the
  entry and the registration), so the DCF number, the directory entry and the firmware's image count are its own in the
  same session (a second picture and one after playback too, read back by `refs/fat.mjs` and `refs/exif.mjs` in
  `test/test_storage.mjs` on each); the file's header is the family's own header maker's since 2026-11-10 (findings
  102 to 104: IFD0's Make and Model, the clock's dates, Exif version `0230`, the Olympus maker notes and IFD1's
  thumbnail slot), now inside rec_jpeg_exec run natively on REC's pool buffer; S-RECFILE and S-RECHDR retire there.
  Open there: REC_IMAGE's own task, the record's other paths (finding 148). PLAY from the playback wizard (OK), which
  faulted on the family and on E130 (finding 94: the GUI's current screen object 0) and returns to the shooting screen
  since finding 108 (the image type answered, on all 19 since 2026-11-22); erase: since 2026-11-11 Delete's eraseCurrent
  (21) runs natively on E143, E146, E147 and the eight E144-family bodies whose REC_FILE runs natively, by the
  firmware's own attribute and object delete (H-OBJDEL: the file's entry and clusters freed by FILECLBK's DCF edit, the
  database's count and numbering after it, No Picture after the last, a protected picture refused; findings 137 to 140),
  and with REC_FILE native on the other eight too (`test/test_erase.mjs` ERASE_NATIVE; E130, E133, E129 and E122 since
  2026-11-12, E145 and E132 finding 156, E118 and E120 finding 174), so on all 19; the other erase requests (23, 301,
  510, 395, 396, 497 and 265) are refused since finding 110, and the edits' saves, which S-PLAYSEQ finished with no file
  written, since finding 141. Without the native play module the index view and the calendar (4.8.47), the enlarged view
  (4.8.48), and the wizard's Protect and Share Order (H-PLAYEDIT, 4.8.49) run since 2026-12-24; its Rotate
  is refused by name there, its Rating is not answered, the share mark is not drawn, and My Clips opens a screen that
  takes no key. A second picture, RIGHT, LEFT and INFO's three views run
  on the family as on the other bodies, its EVFs too (finding 94; `test/test_playinfo.mjs` takes them on the 19 since
  2026-11-10): E118's never waited for the line compare (finding 95); the MN103's DIVU by 0 in E118's record time, which
  divides by a frame rate that is 0 before a movie take on the camera too (A-CPU-DIV0 since 2026-12-14, S-MOVRATE
  retired: every frame the same, the quotient reaching only the record time's unread +20, FIDELITY 3.2; a hardware
  capture would settle it, as for E144's); how long the touch controller takes to raise its INT, which
  S-TPINTWAIT gives at the wait's first poll (finding 54, ?; E118's inline waits since finding 86); without it the
  wait would now cost its 150 ms timeout, not 300 s, since the us clock runs on lab time from the reset (2026-10-31,
  findings 63, 64). Touch runs on the three since 2026-11-10 (findings 84 to 89, "Touch on the E118 family" above).
  E122's EVF start opens device code 6, BI_EVF (finding 35). Since 2026-11-10 (findings 96 to 101): the OSD planes
  are drawn in the order code `+0x1a4` holds, the GUI's (code 3, from the top OSD1, OSD3, OSD2: GUI layer 1 at the
  bottom; which end is the top is I from the layers' contents, finding 96); S-MODACK answers the module queues of each
  body's API target table, read by a rule (finding 99; PC_PD_CMD_EXEC by its object name, none on E137 and E125,
  finding 130); the camera releases a display sync at the display's next image
  update (D, finding 100), which the lab's release at the step's end stands in for; the family's through permit, image
  update and palette request take no device mask (E120's image update, another form, not read), so the lab's E143
  masks are refused there (finding 101). Open in the
  kind-3 compositor: what OSD1's and OSD2's pixels of 32 or more do (refused, PAL_FIELD; the firmware gives them no
  colour, finding 97), what an OSD level below `0x100` does (drawn as the planes' brightness under A-EVFLEVEL-2, I,
  finding 181), the highlight unit's window and blink period (?, finding 181) and what the chip does with the level
  words E118's code does not write (drawn as full, finding 48, ?); each needs
  the panel's picture (findings 97, 98 name what to take).
- **S-PANELDONE's gate:** done (2026-11-26): S-PANELDONE now gates on unsatisfied event-flag waits, answering only waits
  that would otherwise block instead of every display run's wait on the panel flag.
- **E134's dial-init override** (`0x5014b7c7`): done (2026-11-26): `dialStore` places `0x5014b7c7` via
  `placedRulePlaces`, retiring E134's hand override in `src/fw/models.mjs` (and covering E125 by the same rule).

Naming: the tools dropped the model from their names (`bin/play.mjs`, `bin/nav.mjs`, `bin/debug.mjs`, `web/play.html`);
the specs of E143's firmware (`docs/om1-*-spec.md`), the machine's memory-region names (`om1.dram`, ... in
`src/machine.mjs`) keep `om1`; the environment knobs are `OM_*`. Model-specific data lives in per-model tables
(`src/fw/models.mjs`, `src/fw/ports.mjs`).

## HLE of E143

What a complete HLE of E143 still lacks below the camera application, block by block (firmware footprint, seam,
dependencies, code size, effort, first step), is in [hle-gaps.md](hle-gaps.md), with the basis of the order below in
its section 6; this section owns the order and the status. The lab executes 287,101 of the main block's 5,186,071
instructions (5.54%, about 6.1% of normal-use code; `node emu/bin/fwmap.mjs`, hle-gaps/2.md §2.2).

| Step | What | Status |
|---|---|---|
| 1 | static decodes: the TRA layer (who handles TRA 991, what answers TRA 990), TAKE_FUNC's dispatcher, the HLS TRA event dispatchers, the PER_SCPU dispatch, the sdmem contract, the lens serial layer, the ISC port formats | done (2026-10-23): the TRA layer, TAKE_FUNC's commands and the HLS event dispatch (hle-gaps/4.1.md 4.1.1-4.1.3); the PER_SCPU request server and command set (4.7.1); the sdmem request / completion contract (4.8.1); the lens serial layer, its IRQ 14 bits, the command history and the init chain's command ids (4.4.1); the ISC transport from both ends (4.11.1). Two parts stayed ? and moved to later first steps: the table from a lens command id to its packet bytes (read 2026-10-28 with the native lens, 4.4.2) and the per-port ISC payloads (4.11) |
| 2 | cheap CPU 0 wins: the SCPU request server with a ticking clock and S-NVRAM by default; the SCPU port registers and IRQ 320; the accelerometer; HDMI EDID / HPD | started (2026-10-23): S-SCPU, the request server at the request API (`0x01`, `0x81`, `0x06`, `0x86`, hle-gaps/4.7.md 4.7.1) on E143, E146, E147, E139 and E134, with the SCPU window's clock ticking with lab time (on those bodies) and a blank sub-CPU memory per session; S-SCPU-MSG is retired. S-NVRAM is the players' default since 2026-11-08 (the user's choice, its consequences accepted): `bin/play.mjs` keeps one file per model, `~/.om-emu/nvram-<model>.json` (`--nvram off` / `OM_EMU_NVRAM=off` for a blank camera, `OM_EMU_NVRAM=FILE` elsewhere), the browser player its document in OPFS (`nvram=0` off), on E143, E146 and E147 (X; the other bodies' builds do not place the flash task's post `0x5003d95c`, and run blank); the host's clock enters a session once, at its start, after which the RTC advances with lab time, and session.json records each session's starting state and clock so that `--replay` repeats it from the log in memory (X: frame for frame, test_nvram.mjs nvramHost); the tools and tests run blank. The port and event words with IRQ 320 (2026-10-23, hle-gaps/4.7.md 4.7.2) on E143, E146 and E147: group 0 (power lever, Fn lever, S1) reaches UI_IN through IRQ 320, its handler and UI_IN's callback natively (H-SCPUIRQ, H-UIINPORT, H-SCPUPORT in place of S-KEYBITS for group 0); the power-off sequence after the lever's code needed the power manager and the HLS camera-common component: native since 2026-10-29 on E143, E146 and E147 (hle-gaps/4.7.md 4.7.4: H-PWRSTART, S-IOEXP, S-SHUTDOWN, H-POWER ending the session at the sequence's last write; the addresses read by src/fw/facts.mjs powerOff). The HDMI plug (2026-10-23, hle-gaps/4.9.md 4.9) with `--hdmi on` on E143, E146 and E147, off by default: the hot-plug pin's IRQ 109 (GIO pin 77, after H-GIOSLOTS frees the slots its registration needs), the HDMI init, two E-DDC reads with IRQ 239, the EDID's checks and parse of a lab sink (S-HDMISINK, 1080p60 with a CTA-861 block) and the connect report to UI_IN, all natively and with interrupts at the idle point (HDMI turned out to need no step 3); the camera application then leaves the date prompt; since 2026-11-08 on E143 its output switch (TRA 588, S-OUTDEV) opens the HDMI output natively with VSC channel 0 at 1080p59.94, nothing drawn on it yet, and the unplug runs to the disconnect report (A-HDMI-1). The accelerometer (2026-10-23, hle-gaps/4.7.md 4.7.3) on E143 and E146 at the sample cache: the ACC module init (device part stepped over), ACC_MAIN with its probe through a register file and PER_SLOPE run natively (H-ACCINIT, S-ACCREG, S-ACCSAMPLE, H-SLOPEINIT); the gauge follows the play input tilt, and Level Adjust's Adjust completes and writes the user table, which the correction ignores on the lab's blank factory data. PER_ROTATE natively with `--rotate on` (2026-11-08, hle-gaps/4.7.md 4.7.3) on E143 and E146: its init in the boot's place (H-ROTINIT), the orientation from the samples with the firmware's own hysteresis (portrait past 50 degrees of roll, back below 40), its event 0x4020310 and the GUI's portrait layouts of the level gauge; by default on E143, E146 and E147 since 2026-11-23 (hle-gaps/4.7.md 4.7.18: `--rotate auto`, `--rotate off` keeps the old records; its passes change every session's interrupt and stop records). E147's ACC code surveyed (2026-11-08): another WHO_AM_I (0x70) and rate write, ACC_MAIN every 30 ms behind an enable, the rest as E143's; built on E147 (2026-11-22, hle-gaps/4.7.md 4.7.7): the enable is the probe's success flag, S-ACCREG answers 0x70 and the rate write 3, S-ACCSAMPLE one sample per 30 ms cycle, and check_level's L1 to L4 and R1, R2 pass there. The picture's orientation tag (2026-11-22, hle-gaps/4.7.md 4.7.3) natively with takepic and the EXIF set: a portrait shot's Exif Orientation is 8 or 6 on E143, E146 and E147 with PER_ROTATE, now by default (test_orient.mjs). Open: the sampler and data-ready pin at the PER_SIO seam (tried 2026-11-08: the device part runs natively and attaches the pin's IRQ 127; the probe's IIC configuration then needs E143's serial controller block at 0x98500000 modelled first) |
| 3 | interrupt acceptance anywhere, then the machine-owned time model | not started: architecture phases 3 and 4 |
| 4 | CPU 2, then CPU 3, then CPU 1, natively | started (2026-11-09, hle-gaps/4.6.md 4.6.1, 4.6.2) with CPU 2 on a second core behind `--cpu2 native` (E143, off by default): its kernel, idle loop and AUD_LEVEL_MONITOR natively (S-CPU2 lifted), AUD_WAKEUP and its sound-IC power-on list natively (2026-11-22, 4.6.7: S-AUDCPU2 not in use there), CPU 0's CPUCONN (H-CPUCONN0), USTART_L2 stood in (H-CPU2LOADER), WB_MOV, MVR_MAIN, SDET and OSD_DRAW_CPU2 started (H-CPU2TASKS), the histogram drawn by OSD_DRAW_CPU2 under `control camapp 3`; CPU 3 on a third core (2026-12-01, 4.6.13), the default on E143 since 2026-12-02 (`--cpu3 auto`, 4.6.15): its kernel and idle loop, DISP_FRAME and MDET's six tasks on it in place of S-DISPFRAME, S-CPU3 and S-MDETDL, and since 2026-12-24 FACE_FD and FACE_MAIN waiting (4.6.30); CPU 1 on a further core (2026-12-02, 4.6.16), the default on E143 since 2026-12-02 (`--cpu1 auto`, 4.6.17) and on E146 and E147 since 2026-12-23 (4.6.27): its kernel and idle loop, segment 8's whole step (H-CPU1SEG8, A-DBGSUP), its doorbells with CPU 0, 12 boot-stage tasks waiting (DSP0..2, the AF second stage, FACE_BEAUTY, C3D, SYS_WDT, SYS_CA53_PWR_MNG with the A53 off, A-CA53OFF) and the AV middleware init with its 25 tasks waiting (H-CPU1AVM), the codec (the other 31 AV tasks are started on demand by a movie pipeline, 4.6.18), the ISC and wireless side not; with `--cpu3 stand-in` CPU 3's DISP_FRAME (S-DISPFRAME) and, with subject detection on E143, its MDET_DL tasks (2026-11-07, `docs/om1-subject-spec.md` 5.3: S-MDETDL with S-DML) run on the lab CPU at single call sites |
| 5 | task-start and module-init infrastructure; the HLS component bring-up as the coverage workload's default | the components' transactions (2026-11-08, hle-gaps/4.1.md 4.1.5): with `control camapp 3` on E143 the HLS transaction path runs natively (S-TRAACK and S-RPC out of it, the OXF main thread started before the HighLevel init): the firmware's own 415 and 420 boot the components (no S-BOOTDONE), which answer the start's transactions (990 among them), the idle's, S2's and the HDMI plug's 588 (no S-OUTDEV; the HDMI device opens through CmpCst, still nothing drawn); the OXF events no longer stay over S1 and S2. Not the default: the components start the VSC histogram (modelled since 2026-11-09, hle-gaps/4.2.md 4.2.1: its runs end natively, S-HISTEND moves the lab clock in DISPLAY cmd 15's wait; the TFT's composite is still refused without the opt-in A-VSCHIST-3, under which camapp 3's TFT frames compose since 2026-11-10, hle-gaps/4.2.md 4.2.4, with what still separates camapp 3 from the default), and past udf07 (in since 2026-11-09, om1-udf-spec row 14) and the imgpro unit `0x9c600000` (S-IMGPRO, H-IMGPROINIT, S-STAGE9, 2026-11-09) the menu and playback run but keys are lost after a menu pass and a shot (hle-gaps/4.3.md 4.3.1; since 2026-11-10, 4.3.2: the sequence waits for TAKE's take-ready, playback's No Picture is the play module's, right and left are taken). Since 2026-11-10 the play module runs behind an opt-in under camapp 3 and PLAY shows the picture's view, its decode stood in (H-PLAYSTART, S-PLAYDEC, A-JPEGDHT-1; 4.8.11, which stops at INFO's histogram read; since 2026-11-11 the bins are counted, 4.2.7, and the view is decoded on S-IMGPIPE but for a pre-reduced one, 4.8.13); the power-off's PowerError and the EVF switch's stop are where S-SHUTDOWN and the lab's SWITCH enter what the components did not expect (4.3.6); camapp 1's S-AF follows from its missing sequence parts and camapp 3's card-slot row from the lab's one card on both ports (4.3.7; since 2026-11-11 the AF mode follows the Fn lever in camapp 1, S-SEQSTANDBY, 4.3.8, and the second slot is empty by default, 4.8.12); S-TAKERDY takes the shot past phase 111 (4.1.12), and 16 of golden's 19 scenarios ran to their end on 4.3.10's branch, before the round's merge. Since 2026-12-01 (4.3.19) camapp 3 starts with no USB cable on E143, the application's own power-off runs natively (the PowerError was S-SHUTDOWN's call with the cable in, where the lever's off reads as on), and 17 of the 19 run to their end (tokens-3b stops at the EVF's plane level, b7-gate at camapp 1's own event storm). Since 2026-12-02 (4.3.21) b7-gate runs (the storm guard no longer counts the GUI's own wait for an awaited event; golden's camapp 1 b7-gate moves), the EVF's level is read to the ±0 brightness entry (101, A7's), and with the play module, which camapp 3 turns on, every menu entry stops at the pipeline block (at most 12 of 19). Since 2026-12-02 (4.3.22) that stop is read to its cause: the menu's background, a black ROM JPEG the play module decodes 1:1, which needs S-IMGPIPE's second program; the EVF's level 101 stays refused (no assumption: opacity and brightness readings both fit the firmware) and A-VSCHIST-3 no longer blocks (the unit runs only under the histogram display); camapp 1 stays the default. Since 2026-12-03 (4.3.24) S-IMGPIPE runs the background's two programs and 18 of 19 run to their end (tokens-3b stops at level 101); of the end states that differ from camapp 1's, tokens' and play-perf's menu entry (the menu set-up's unit runs, which the GUI's synchronous request waits for) and switch-scp's screen (the shooting-common module ends Live Control on a display change) are camapp 3's faithful ones, re-records (4.3.27). Since 2026-12-03 (4.3.26) queue's and keys' lost keys are read: keys' raw HDMI report is refused under camapp 3 without the HDMI port (the components open the HDMI device, after which no key reached the GUI), and queue's slide is the firmware's touch release, which waits for the exposure (TAKE's track). The start tasks are probed natively and the broker's init runs before the HighLevel steps (2026-11-11, 4.6.3). The module-init infrastructure is not started |
| 6 | storage at the sdmem seam | started (2026-10-23, hle-gaps/4.8.md 4.8.2) on E143, one layer lower, at the SD command layer: an 8 GiB SDHC card (S-SDCARD) the firmware formats (FAT32) and mounts itself, with the file system's bring-up, FILECLBK, FILEFGND, DCFPROC_SUB, sd_mount, sdmem, dosfat and the DCF modules native; the remaining shots and the movie time counted by the firmware from the card; the picture's file written at S2 through the file module (S-RECFILE, in place of REC_FILE) and found by the firmware's DCF scan at the next mount; Card Formatting from the menu and the card's removal and insertion at run time (2026-10-24, 4.8.3); an SDXC card the firmware formats exFAT, read back by an independent exFAT reader (2026-10-29, 4.8.6), formatted again from the menu and mounted again after the card out and in, and formatted exFAT by nine more bodies, which run on but E144 (its firmware's own divide by zero, whose result the manual leaves undefined, 4.8.7); the HLS side on E146 and E134's card native (2026-10-29, 4.8.7); REC_FILE's own DCF steps for S2's picture on E143, E146, E147, E144 and E148 (2026-11-02, 4.8.9); REC_FILE's task itself on E143, then E146 and E147 at the addresses a rule reads (2026-11-08, 4.8.10), and on E144, E148, E139, E134, E137, E142, E140 and E125 (2026-11-10, recFileQueue) and E130, E133 and E129 (2026-11-11, recFileInline, `docs/model-survey.md` findings 131 to 136): it records S2's picture natively from the packet REC_IMAGE posts it, whose header REC_IMAGE's own header maker builds (Exif with the firmware's Make, Model, dates and Olympus maker notes, XMP), the image pipeline's JPEG and the shot's TAKE values stood in (S-RECIMAGE, S-JPEGENC, S-EXIFPRM), S-RECFILE retired there; REC_IMAGE's task itself on E143 (2026-11-10, 4.3.3): the packet posted to it by S-RECREQ as REC_PREPRO would, the header clear's fill run natively on the imgpro unit, S-JPEGENC the encode only; on E146 and E147 the same day at the addresses a rule reads (4.3.5), S-RECIMAGE retired there (kept on the E144 family); what runs below S2 pinned on E143, E146 and E147, and the image library's constructor selector read (2026-11-13, 4.3.12: the lab's still request carried no picture mode, so the create took the still constructor where an E147 still at COLOR, MONO or ART takes another; since 2026-11-14 it carries the picture mode and Command 16, and the create takes the camera's constructor); the second slot surveyed and left out of the model (read: the double-slot record and the slot's addresses; not read: the slot setting and port 1's mount; modelled on E143 and E146 since 2026-11-11, 4.8.12: the second slot empty by default, a second card mounted from its own port, S2 on the card the save settings name; since 2026-11-16, 4.8.14, Dual Same's S2 on both cards by REC_FILE's double-slot record and Auto Switch off a full card, the settings set from the menu); on the E118 family (2026-11-10) S2's file with the header the family's own header maker builds (`docs/model-survey.md` findings 102 to 104; since 2026-11-11 recorded by REC_FILE's own task, findings 143 to 148) and Card Setup's Format and the card out and in (S-MDAEND, S-MEDIA, findings 124 to 129). Since 2026-11-14 the first slot's media status word follows a removal and an insertion, and a session can start with the slot empty (4.8.3). Open (E132's and E145's REC_FILE native since 2026-11-16, `docs/model-survey.md` finding 156): the thumbnail and the shooting values in Exif (TAKE, step 7), RAW files, the second slot, the HLS side on E147 and the E144 family, E129 and E132 (since 2026-11-11 the second slot on E143 and E146, 4.8.12, and the HLS side on E147, E148 and eight E144-family bodies, findings 149 to 152; Delete's eraseCurrent natively, findings 137 to 142; the HLS side on E133, E145, E129 and E132 since 2026-11-16, finding 157; Dual Same and Auto Switch since 2026-11-16, 4.8.14; Dual Independent on E143 since 2026-11-22 and 2026-11-23, 4.8.20 and 4.8.24) |
| 7 | TAKE native with the lens, BC, the sensor control plane and the shutter (the strobe beside it) | started (2026-10-28) with the lens on E143 at its serial controller (hle-gaps/4.4.md 4.4.2): the lens tasks, driver and LENS_SSC run natively, S-LENSMCU answers as the 12-40; the default since 2026-10-29, when the touch's stop was found (the application's event task waited for the GUI's answer, which S-CAFWD swallowed) and S-TOUCHMAP and S-CAFWD gave way to the application's own forward. On E146 and E147 too since 2026-10-29 (4.4.3): their lens drivers are E143's but for addresses, which a rule reads, and E147's LLPSW bit. Open: the lens's real replies (and with them the lens-ready byte, whose writer waits on the lens ID's first bytes and function words), the E144 family's lens driver (another lineage). TAKE's probe (2026-11-08, hle-gaps/4.1.md 4.1.4): with `--take probe` (E143, off by default) TAKE_FUNC and TAKE_FUNC_CP run natively under either camapp mode, their requests recorded and answered only where TAKE waits (H-TAKEINIT, S-TAKEREQ, S-TAKECAM, S-TAKEUSF); the start's sequence is the camera driver's requests 148 and 6, BC_EXEC, the native LENS_EXEC, STB_EXTERNAL twice and the dust filter, then TAKE_EXPOSE and TAKE_FOCUS for commands 13, 18 and 22; S1, S2, MENU and REC still reach no module and the through start (command 25) is not reached while S-TRAACK answers TRA 991, so S-RELSEQ, S-EXIFPRM and S-TAKEFRAME stay. Since 2026-11-09 the probe also runs TAKE_EXPOSE and TAKE_POWER_MANAGER (H-TAKENBINIT, 4.1.6), TAKE_MAIN with S1's take request under `control camapp 3` (H-TAKEMAIN, S-THRTAKEOVER, 4.1.7), TAKE_FOCUS (H-TAKEFOCUS, 4.1.8) and the strobe over an empty hot shoe (H-STBINIT, S-HOTSHOE, A-HOTSHOE-1, A-HOTSHOE-2, H-SIOMAP, 4.12.1): S1 goes through RdyFcsRdy1 and 2 and stops at TAKE_EXPOSE's request to EXP_MOVIE (4.1.8). Since 2026-11-10 cam.c's first init runs natively (H-CAMINIT) and, with `--cpu2 native`, EXP (H-EXPINIT): EXP_MOVIE takes the request and waits for the frame events, which the driver's front end fires (4.2.3). Behind the probe's `cam_fe` cam.c's second init runs too (H-CAMINIT2 against S-CAMFE, A-CAMFE-1, A-CAMFE-2; 4.2.5): the units' interrupts are read and none passes EXP's `0x300`, and the records are armed only through the front end's entry, which no lab path reaches, so EXP_MOVIE still waits. S2's DISPLAY posts are kept (4.1.9) and its idle stops at the sub-CPU's command 0x14, which S-SCPUDEV does not model (4.1.10; taken since 2026-11-11, 4.7.6); S1's release leaves the sequence in phase 111 and, with the sub-CPU's own firmware past that stop, a second S1 is not taken there, as the first take-ready never ends (4.1.10); without the probe S-TAKERDY takes the shot past phase 111 since 2026-11-11, and a full shot waits in phase 106 for TAKE's capture (4.1.12; on E146 and E147 too since 2026-11-13, 4.1.13). cam.c's request 6 is the sensor's power-on, native under `cam_fe` as far as SSG1's command unit, S-TAKECAM kept (4.2.6). Since 2026-11-22 S-CAMFE models SSG1's command unit (A-CAMFE-3, A-CAMFE-4): request 6 natively passes it, its 13 mode-0 batches ending on IRQ 18 through the firmware's handler, and stops in the units' set-up at the clock gate `0x9b5008a0` (4.2.8). S-MODPOST takes the application's direct posts to TAKE_EXEC, TAKE_FUNC and ZOOM_EXEC (4.1.11). Open: EXP_MOVIE's answer and S2's TAKE_EXPOSE `0x600` (EXP, 4.2.2; the `0x300` path, 4.2.5), the sub-CPU's `0x14` (4.1.10; closed, 4.7.6), the units' set-up behind SSG1's command unit (4.2.8; the unit itself done 2026-11-22), TAKE's capture (4.1.12), the AF (FCS, CPU 1), the remaining neighbours (the camera driver and the sensor, BC, the dust filter), the shutter not started. Since 2026-11-14 the shot's record gets TAKE's exposure by StlRdy1's own fill, run by S-EXIFPRM on the settings the exposure plan publishes (4.3.13, E143, E146, E147); 4.3.13 maps the single still in TAKE_MAIN and sizes the steps to a development hook. Done 2026-11-14: TAKE's shot allocated and freed natively through api_rec on E143, E146 and E147 (H-SHOTALLOC). Done 2026-11-16, (1b) up to takepic: TAKE's own fills natively on the allocated shot and TAKE's context in the still states' order on the three (H-TAKEFILLS: the mode bytes through RdyStart's builder, RdyFcsTake's copy and Standby's entry; StlRdy1's record on TAKE's ring; the shot-record fill; StlTake's capture fill with the clock read, the key, the frame count and the fill after the key; the record gains 40 halfwords, the key and three white-balance inputs among them, and DigitalZoomRatio is the fill's 100/100); StlRdy1's strobe request is (1c)'s. Done 2026-11-17, (1d) by a stand-in: takepic, the lens fill and the third fill with the EXIF set run natively on the three, takepic's AF maker-note fill stood in (S-AFMKNT: it reads TAKE_FOCUS's context and the AF library's state and calls through a word TAKE_FOCUS's release-take start sets to the AF library's debug copy, none of which the default session has; the crop areas the full frame, the AF fields the template's), so the file's FNumber is the plan's Av (f/5.6 on E143, f/6.3 on E146 and E147), FocalLength 12 mm and the lens fields S-LENSMCU's 12-40mm, and the WB mode is takepic's (4.3.13); the release-take start natively waits for S2's TAKE_MAIN states on the probe's path and the AF library's init. Done 2026-11-22, (1c): StlRdy1's request to the strobe sequence natively on the three after H-STBPROP, the strobe module's property table fill from its boot init (the mode word `0x62a34c2c` is the decision's own per request, not an init's); answered with status 0 and no log, so the record gets Sv (1536, setting 50522), +6720 and +38160 from the firmware (4.3.13); the file's ISO is read through storageSession in the integration pass. Next (4.3.13's revised plan): a declared S-RAWFRAME before REC_PREPRO's white balance (landed 2026-11-22 on E143, 4.3.14; on by default on E143, E146 and E147 since 2026-11-23, the E143 family's DRAM 512 MiB by a rule on MM's bank 0, 4.3.17); TAKE_EXPOSE's still request, TAKE's still states (1-2 weeks), the parameter set and run. Since 2026-12-04 TAKE runs natively on E143's default (`--take auto`, hle-gaps/4.1.md 4.1.28 to 4.1.32: TAKE_MAIN's own take-ready and stop, the AF's end and FCS's replies, EXP's frame-bound answers and the capture stood in; `--take stand-in` the opt-out); its frame mode mirrors the subject frames at the lab's monitor position 4 (A-MONPINS-1, hle-gaps/4.7.md 4.7.21); since 2026-12-05 the `take_still` opt-in walks TAKE_MAIN's still states natively to StlTake (STB_SEQ, the mechanism and strobe units, hle-gaps/4.1.md 4.1.33), where the capture (item 8) stopped it; round 2 (4.1.33): S-TAKEPIC at StlTake's capture request, TAKE_MAIN to StlEnd2 natively with its own fills, reply and take-complete event; round 3 (4.1.33): TAKE_EXPOSE's state after the still read (S-TAKEAE holds the 0x601's AE to TAKE_MAIN's still end, 0x600 natively), `take_still` the native route's default. Since 2026-12-05 the route runs on E146 and E147 under control camapp 3 with CPUs 2 and 3 native (opt-in there; hle-gaps/4.1.md 4.1.34: the addresses by the port's map, the queue ids, TAKE_FOCUS's relay offsets, CA53_POWER_MNG_REQ and the hot shoe's channel read from the code that uses them, E147's sub-CPU 0x14 (its own image's since 4.7.53)); `--take auto` there takes E143's rule but for CPU 1 (native there too since 2026-12-23, 4.6.27, and not needed), so it stayed stand-in with their defaults of then (camapp 1, CPUs stand-in); since 4.1.35 the still states (4.1.33) run there too (their addresses by the port's map), so S2 is TAKE_MAIN's own still on the bodies' route; the bodies' defaults stay (4.1.35, measured flipped: the start with the USB cable in, where camapp 3 makes no power-off, S-PLAYFACE on a native CPU 3, CPU 2 at the movie switch; the three GUI cases under camapp 3 were the lab's and the tests' timing, closed in hle-gaps/4.1.md 4.1.36) |
| 8 | by gain: still capture, live-view statistics and EXP, AF, movie and audio, playback, USB, the power manager, wireless after CPU 1, GPU / C3D, the rest | not started, but for the audio driver's play path and UI_OUT, which run natively on E143 for the AF beep (2026-11-02, hle-gaps/4.5.md 4.5) and on E146 and E147 (4.5.6), the movie player's parser and view of a .MOV in playback (E143, E146, E147, 4.8.46; open: its decoder), the camera's own sleep with `--sleep on` up to its low-power function (4.7.59), and the shutter mechanism driver's release count: its init read and step natively at each S-RELSEQ release, kind 0x8344 in store E kept over a power-off under S-NVRAM (H-MECCOUNT, 2026-11-22, hle-gaps/4.6.md 4.6.6; E143 and E146, E147 after the port) |
| 8a | the still's development at the stage level, a shorter road beside step 8's native path (E122, E143, E147): (1) stock stage baselines: the image library's stage functions called standalone through the debug `call` op on a job a test writes, the job a named assumption and the bytes a stage reads pinned; (2) a camera's job as hardware evidence (hle-gaps/8.md §8, the one row that needs code run on a camera), which turns those checks from an assumed job into a camera's; (3) the native parameter set: TAKE's shot, the white-balance gains and the image library's set and run up to the pipeline unit's request (hle-gaps/4.3.md 4.3.13's sized plan), after which the stages run on the lab's own job. The pixels are in none of the three: the firmware gives the parameters and the unit page each is copied to (hle-gaps/4.8.md 4.8.13), not the operation | (1) started (2026-11-14): three of Caduceus for OM-3's look hooks are checked this way on E147 (`test_lookhooks`, hle-gaps/4.3.md 4.3.12); twelve stock stage builders are pinned on E122, E143 and E147 on a job the test writes, with their read sets (`test_stages`, A-STAGEJOB, hle-gaps/4.3.md 4.3.12), and Caduceus' Grain route and halation pass are checked by calls on E147 (`test_lookcode`); the PEN-F's were first run through the `call` op against a third party's numbers (`analysis/olyom-isp-bench/README.md`). (2) wanted, not asked for. (3) started (2026-11-14): TAKE's shot is allocated in TAKE's own table (H-SHOTALLOC, hle-gaps/4.3.md 4.3.13); since 2026-11-16 TAKE's own fills write its record (H-TAKEFILLS: the key and six of the white-balance step's settings inputs), since 2026-11-17 through takepic, the lens fill and the third fill (the white-balance mode, FNumber and the lens fields; takepic's AF maker-note fill stood in, S-AFMKNT), since 2026-11-22 with StlRdy1's strobe request answered natively (Sv, +6720, +38160; H-STBPROP); the white-balance gains (the thumbnail's content) and the set and run are not started |

## Debug API follow-ups

1. **Halfword device accesses:** done (2026-10-29). No firmware session makes one (X: every sub-word CPU access of the
   golden workload, a native-lens session with an HDMI plug and an E144 session's start is the ISC lock bytes or the HDMI
   EDID bytes), so the gate is a JSON-lines session of its own (`test/test_debug.mjs` traceRuleUnits, firmware-free,
   in both suites): `movhu` and `movbu` stores and loads on the lab stub's registers, which take every width, in a
   continue (the inline forms) and in single steps (the helper), and debugger reads of 2 bytes, compared line by line
   in the qemu format (the stored halfword and byte of a register with high bits, the loads' values, the pcs, cpu -1).
2. **MMIO-trace rules no session reaches:** done (2026-10-29), in the same units: code run from the lab stub traces a
   size-1 read per code byte, the translator's reads of every byte in order, then the helper's of op, the prefix byte
   and the operands it decodes, with an exec line per instruction; CPU and debugger accesses through the bus window's
   pages off bus DRAM write no line (a live-view range is RAM, the store reaches the bus; an unbacked one is a bus
   fault). The gate found that at the insn limit an instruction on the lab stub stopped the machine with a host error
   (`limitFault()` fetched without the MMIO path, whose signal escaped): it is now fetched through the device, then
   fault 7 (fault 2 for a byte the stub denies).
3. **Edge cases:** done (2026-10-29). A code-fetch fault writes no exec line in either trace mode or a step, for the op
   byte, the prefix byte, byte 1 and later operand bytes; the gate found that byte 1 of a non-prefix form was not
   fetched up front (`step()`, `decode()`, `limitFault()`), so a 2-byte form's fault there was counted, with an exec
   line in the one-instruction mode only, and longer forms named pc+2 (`emu/FIDELITY-NOTES.md` 3.3, fixed); and the
   debug API reported a fetch fault at the insn limit as the limit (stop `limit`, fault 7, under a trap line of fault
   2): it is now the fault. A watch hit in an interrupt entry's stores stops the continue after the entry, before the
   handler's first instruction: kept as right and documented (`emu/README.md` "The debug API": the stop next to the
   access, no instruction between them whose own hits it would hide), gated with a continue from the stop equal to the
   run without the watchpoint. The snapshot gate cross-checks one long detour per machine besides the short one
   (99,205, 200,002 and 103,598 instructions on kernel-5c, osd and shoot-tft): the short ones are short in the
   session's own code (kind (b)'s junk page plays no part: the same detour without it ended at the same count).
4. **Feature requests:** done (2026-10-23). F31, the live route (`src/debug/live.mjs`, `emu/README.md` "The debug
   API"): debug inputs `{type: 'debug', op, ...}` on the play session's own input queue, through `POST /api/debug` or
   `bin/debug.mjs --attach URL` (JSON lines), `--debug-api` only, handled between ticks through
   `Debugger.attach(lab.sim, {lab})`: the protocol's reads and writes, `tasks`, `standins`, `halt` at a tick boundary,
   breakpoints and stopping watchpoints that hold the session inside its tick (the Simulator's debug hook), `step`,
   `cont`, `resume`, `detach`; nothing runs before the first debug input (golden identical). The attached watch log's
   entries carry `lab_ns` and `n`; `halt` ends a paused standalone continue; traces take a `filter` (exec pcs, an MMIO
   range and direction, an interrupt kind or IRQ list). Left: the browser player's Worker cannot hold a debug stop (its
   queue does not block, so break and stopping watchpoints are refused there, and it offers no trace files or
   disassembler); `--attach` sends one request at a time, so a `cont` without `maxMs` holds the client until the next
   stop. A step at a debug stop accepts no interrupt, and needs none (D, 2026-11-16): the debugger steps CPU 0, whose
   gate admits one only at the idle point `IDLE_DONE` (mode 1, `src/lab/kernel.mjs`; mode 0 none; GATE_ANY is set by
   nothing in `src/lab`, FIDELITY 2.1), and that pc is the idle hook's (`hook_rt(IDLE_DONE)`), a harness breakpoint,
   before which the step op ends (`harness: true`); the continue that `cont` or `resume` then makes accepts there as it
   would have without the stop. A step that looked at every boundary is a different question, interrupt acceptance at
   any boundary (FIDELITY 2.1-2.2, the phase 3 item "Interrupt acceptance" below), not the debug API's.
5. **Protocol rough edges:** fixed (2026-10-23). `cont {stops: "0x502d0341"}`, `setReg d0 0x1ffffffff` and `step {n:
   0}` / `{n: -1}` answer BadRequest, and so do their siblings: every list field (`pcs`, `list`, `filter.exec.pcs`,
   `irqs`) that is not a list, `regs` or a watch entry that is not an object, every address outside 32 bits (they were
   wrapped by `>>> 0`), every register or stored value outside 32 bits (`setRegs`, `reset`, `cpuStore`, also in the
   library as a ValueError and on `bin/debug.mjs`'s command line as a usage error), and negative counts (`size`,
   `words`, `since`, `limit`, `advance`), a zero `disasm` `n`, watch `len` or `budget`.
6. **`web/index.html`'s EVF layout class:** done (2026-10-29). `bin/webgate.mjs` B6b presses LV (V) on the page and
   back: the screen has the class `evf` with the first frame drawn from the EVF (1600 x 1200) and loses it with the
   first frame from the TFT (900 x 600).
7. **Other browsers:** Firefox and WebKit done (2026-11-02, `bin/browsergate.mjs`, `docs/model-survey.md` findings
   77-79). Over WebDriver in a Linux VM, Firefox 159 runs the published player as Chrome does (the `.BIN` to the
   shooting screen, keys, a touch, a picture in the Card panel, the OPFS cache, E144 by `?model=`) with no change to
   the page. WebKitGTK 2.54 ships the Storage API off, and master's page could not start there (`navigator.storage` is
   undefined); the Worker now runs from the `.BIN` alone where OPFS is missing or refuses, and the page says why, so
   WebKitGTK runs the same path uncached. Left: Safari itself (its OPFS and sync access handles, which WebKitGTK cannot
   stand in for: switched on, its `getDirectory` rejects in an automation session and `createSyncAccessHandle` is not
   supported outside one), which needs `safaridriver` enabled by the user on a Mac; mobile browsers on a device (the
   pages' layout is checked in Chrome with a phone's and a tablet's windows, `test/test_webscreens.mjs`; the memory a
   phone gives the lab is unknown); the drop of a `.BIN` and the start options (debug API, card size, HDMI, kept
   settings) outside Chrome. Found by the gate's runs and fixed (2026-11-16): LV in S2's rec view (the 0.5 lab s from
   START_RECVIEW to END_RECVIEW), where the GUI showed panel 0 and not yet the shooting screen's panel 10, stopped the
   session ("SWITCH:evf: the re-entry landed on GUI state 0x0108 panel 10, not the screen the switch left (0x0108 panel
   0)", `src/lab/play.mjs` live_switch), on E143, E146 and E147 alike (X). Panel 0 is the GUI's rec view screen with no
   panel: getRecViewState answers no rec view while the rec view component is in standby (S-RVSTANDBY), and the screen
   then calls ShowPanelEx(0) (D); the application's re-entry builds the shooting screen there, as from the shooting
   screen (X), and the switch now takes that as its screen (`docs/om1-menu-spec.md` section 14;
   `emu/test/test_dispswitch.mjs`, with the mutant `recview-unheld` as its control). The gate still takes LV 1.5 lab s
   past the picture (not re-run since).
8. **Stops, traces and mid-function calls headless:** done (2026-11-13, `emu/README.md` "The debug API", "Scripted
   sessions"). A host may hold a debug stop by a callback (`holdStop`, `src/debug/live.mjs`) instead of a blocking
   queue, so the scripted session takes `break:` and stopping watchpoints and runs its own tokens at the stop; logging
   probes (`probe`, `hits`) record pcs, a lab hook's arrivals and memory accesses with the registers, at no cost while
   none is armed (exec probes in the interpreter's breakpoint filter); the `call` op takes `entry` and `stops`. Since
   the round's final pass the live op takes a notation pc as notation, as `probe` and `call` do
   (`emu/test/test_live.mjs`).
9. **A call at a stop, hooked-pc breaks, stack captures and dumps:** done (2026-11-14, `emu/README.md` "The debug API",
   "Scripted sessions"; `emu/test/test_tools.mjs`). A break at a pc a lab hook holds stops where the harness's continue
   ends anyway, before the hook answers (`src/lab/hle.mjs` `_loop1`), in the live op and the session's `break:`. A call
   at a breakpoint's stop puts back the CPU's whole context (`cpuContext`) and the harness stack, and ends as
   `CallHooked` before any lab hook but memset, memcpy and `prop_get` answers (`src/debug/call.mjs` AT_STOP_HOOKS):
   that list grows only by read-only stand-ins with the evidence that they change nothing but their own logs. Probes
   take `stack` (words from `sp` at each hit), and the session's `dump:` reads up to 64 MiB. A call at a watchpoint's
   stop: done (2026-11-16), with the stopping watchpoint cleared first; where the harness's own single step met the
   watchpoint the call drops the pending stop it left and the CPU context puts it back (`src/debug/call.mjs`), the run
   after the call the run without it (E143, X: a continue's watch stop and the step of `obs-vt4`, every later step, the
   harness stack and 64 MiB of DRAM; `emu/test/test_tools.mjs`, `test_call.mjs`, `test_live.mjs`). Left: register
   writes at a stop clear the flags' undefined bits and the PSW hazard (`src/core/cpu.mjs` `setRegs`), the user's to
   judge. Seen on this machine under heavy load (load average 45 to 74 on 16 cores, from other jobs): some
   `bin/session.mjs` children of `test_tools` and `test_trace` went idle until their spawn timeouts, and the same
   commands passed alone (X, 5 of 5); the cause is not known (?). Since 2026-12-23 the session also has tokens for
   touch, the scene, the USB and HDMI cables and a second card of a given size, and `shot:hdmi:`
   (`emu/test/test_sesstokens.mjs`).
10. **Setting names:** done (2026-11-17, `emu/README.md` "The debug API", "Scripted sessions";
   `docs/om1-settings-spec.md` section 10). The firmware's own names of the setting ids, the 52-byte records of
   container block 2, are read from the user's firmware at run time by rule (`src/fw/setnames.mjs` finds the table by
   its form; on nine of the 19 bodies, the other ten refused, `test/test_facts.mjs` NAMES_FOUND) and never committed.
   The live route's `setting` op answers a setting by id or name with its value by the getter; the scripted session
   takes `setting:ID|NAME`, `expect:setting:...` and names in `GET:` and `SET:`, prints the name beside the id and
   refuses a name the body lacks (`test/test_setnames.mjs` on E143, E146 and E147). Since 2026-12-14 the browser
   player's Worker reads block 2 from the dropped `.BIN` by the same rule (`web/setnames.mjs`), so its `setting` op
   takes names and the page shows them; a boot from the OPFS cache has none. The 72-byte name records of E118, E122,
   E125 and E129 are read since the same day by their own ids where the descriptor DB agrees (`docs/hle-gaps/4.6.md`
   4.6.23; ids past about 1500 have no witness and no name); E132 and E137 have names to ids 621 and 233, a value has
   its own name in the `setting` op and the records, and a name past the first id range stands at the id the firmware's
   own list gives it (4.6.24). E130 and E133 hold no list: their names have an id only where the bodies' own tables
   confirm it (4.6.28); open: most of their names from record 1444 on.
11. **Non-mutating breakpoint and watchpoint inspection:** done (2026-11-26): `breakpoints` and `watchpoints` ops added
   to the debug API (`src/debug/protocol.mjs`, `src/debug/debugger.mjs`, `src/debug/live.mjs`) to inspect armed stops
   without mutating state.
12. **The native cores:** done (2026-12-22, hle-gaps/4.6.md 4.6.25): `core {core}` reads CPU 1, 2 or 3, a probe's pc may
   name a core, every hit says its core. Open: a debug stop on another core.

## Emulator architecture

The findings are listed with their status in `emu/ARCHITECTURE.md` "Open findings". Each phase ends with every gate
green; a phase that changes behaviour on purpose records every changed baseline with its reason and evidence level
(`emu/README.md` "Tests", the change rule).

**Phase 2: typed seams in place of the scaffolding (M).** The baselines can verify these refactors.
- F02: partly done (2026-11-26): `Simulator` adds a binary register fast path and `HLE` caches incremental breakpoint
  tables (~1.4x–2x speedup alongside `interp.mjs`'s 256-byte chunk versioned SMC cache, F28); a full typed machine port
  replacing the gdbstub text in `Simulator` with optional Stats and harness-digest observers stays phase 2.
- F07 is done: plain JS values, plain JSON on the HTTP API and in the session logs, node's own errors.
- F08 is done (2026-11-16): the checks' `pred()` seam is `eq(got, want)` (`emu/checks/lib/eq.mjs`); each run of
  `bin/checks.mjs` writes its per-site results (first failing `got` and `want`) and its RNG tape beside its outputs
  (`emu/README.md` "Run", the checks).
- F18: mutants move out of product code into test-only injection (or go with the checks that used them).
- F13: one explicit options object per lab, which also finishes F19 (the machine options are already their own
  `env.machine`, `OM_MACHINE` parsed at first use, but still ride in the env bag).
- F17, F12: the eight-class lab chain becomes composed features that register hooks through an owner-aware registry.
- F22, F04: each device module owns its window ABI and exposes command methods; the harness-side copy of that ABI goes.
- F40 is done (2026-11-26): `bin/checks.mjs` `--measure` detects GNU vs BSD/macOS `/usr/bin/time` portably
  (`test/test_checks_time.mjs`). F25 is done (2026-11-26): `memSnapshot` / `memRestore` skip unmutated read-only
  `K_ROM` pages (`test/test_mem_snapshot.mjs`).

**Phase 3: ground the CPU and interrupts in the manual (M-L).** The first deliberate behaviour changes, each a
baseline update with a recorded reason.
- Interrupt acceptance (F03, FIDELITY 2.1-2.3): accept at any instruction boundary where PSW IE and the level mask allow
  it, as the MN103 manual describes. The TB-layout look model, its refusals, `tbPosition`, the IO and code-store rings
  and `LOOKED_PC` go, which also makes the interpreter simpler and faster. A-ACCEPT, A-ENTRY and A-RTI-WINDOW ("Open
  unknowns" below) are settled from the manual where it speaks and kept as named assumptions where it does not.
  Opt-in done (2026-12-01): the machine option `acceptAny` (`bin/session.mjs --irq any`) with gate mode 2 and
  H-IRQSTUB, the three assumptions settled in the ISA spec 11.6, `emu/test/test_irqany.mjs`. Default done
  (2026-12-02): `acceptAny` is the machine's default and `--irq any|tb` is on `bin/play.mjs`, `bin/session.mjs` and the
  web player (`?irq=`), H-IRQGATE and the look model kept behind `--irq tb` / `OM_MACHINE=acceptAny=0`; check_irq I4
  checks gate mode 2 and no acceptance in stub code by default, the idle point under acceptAny 0; E147's one-frame
  step differences explained (FIDELITY 2.1: under H-IRQGATE the timer IRQs raised in a DISPLAY run's vsync wait
  wait for the idle point, and its OSD engine work slips one frame). Golden and the
  play workload digest are re-recorded centrally with evidence 'manual' (MN103 manual p.5). The look model
  (`tbPosition`, refusals a-e, the IO and code-store rings, `LOOKED_PC`), `--irq tb` and `test_irq.mjs` are removed
  since 2026-12-14 (FIDELITY 2.1-2.3) with H-IRQGATE: the boot always opens the gate with H-IRQSTUB, `--irq` keeps
  `any` only so recordings replay, and the README's debug step note is corrected.
- Strictness faults (C01, FIDELITY 3.1-3.2): every place where the CPU faults on something the ISA defines or leaves
  unspecified (undefined flags, reserved PSW bits, DIV results, UDF special values) becomes a named assumption with a
  manual-backed default. A strict mode keeps today's stops for reverse-engineering runs; the player and the gates run
  the hardware-like default and count assumption hits in status. The firmware's exception entry is read (FIDELITY 8.4),
  and `--cpu-faults report` has it print its report on request; the delivery of an exception is not modelled. Status
  (2026-12-01): the registry and the lenient values are in (`emu/src/core/cpufaults.mjs`, `--cpu-faults strict|lenient`,
  FIDELITY 3.2); lenient is the default since 2026-12-02 (below).
- The memory-model artefacts of FIDELITY 3.6: replaced by the documented behaviour, or by an explicit assumption where
  nothing is documented. Done behind `--cpu-faults lenient` (2026-12-02, FIDELITY 3.6): A-FLASHRAM (CPU 0's page
  0x5000 is writable local RAM; D, cores spec 3.4), the entry's pushes as ordinary stores, A-LVFETCH (a fetch onto a
  live-view range reads it; I). Kept as errors by the evidence rule: stores to the rest of the flash view (fault 2) and
  code fetches from device registers (Unported). The trap-line prefix is a host diagnostic, closed with no change.
  Per-step `cpu_faults` in `bin/session.mjs` records; E143 boot, S1/S2, menu and playback equal under both modes with
  no hit (`test/test_cpufaults.mjs` lenientSession), E146, E147, E144, E118 no hit on the same tokens (X).
- Lenient as the default (judged 2026-12-02, flipped the same day, below): the case is good for the player,
  `bin/session.mjs` and the golden play sessions. Every assumption sits on the branch that used to stop, so a path strict completes runs the
  same instructions under lenient (D by construction, X on the E143 session above); the one place lenient differs on
  a completed path is the entry's push into the flash view, which no stock session reaches (no A-FLASHRAM hit). What
  must happen first: (1) pin `strict` where faults are the point: check_isa's vectors (67 expect fault 6, 672 fault
  1), `test_core` lockstep's strict half, check_irq's mutants, `test_cpufaults`' default check, reverse-engineering
  runs (`bin/debug.mjs`); (2) move the tests that pin a strict stop: `test_cpu2.mjs`' core-0 store into
  `0x50002000` (fault 2, which becomes an A-FLASHRAM store) and `test_fieldfail.mjs` KNOWN_SUMMARY (the summary gains
  `cpu_faults`); (3) one central golden check under lenient, expected to change no screen or devices layer (tooling:
  only the play status and session.json gain `cpu_faults`); (4) the E144 exFAT divide (FIDELITY 3.2) then completes
  with A-CPU-DIV0's value instead of stopping, so its session becomes an unverified result rather than a stop, and
  S-MOVRATE (which skips E118's divide in both modes) can be re-judged against A-CPU-DIV0.
  Done (2026-12-02, FIDELITY 3.6): `cpuFaults` defaults to lenient in `createMachine`, the Simulator, `bin/play.mjs`,
  `bin/session.mjs` and the web player; `--cpu-faults strict` stays selectable. The hits (X, `bin/session.mjs`): none
  on E143, E146, E147, E144, E118 and E140 over the open, S1, S2, the menu and playback, nor on E143 under `--irq tb`,
  `--time machine`, `OM_EMU_DISPLAY=task` or `--camapp 3`; no A-FLASHRAM or A-LVFETCH hit anywhere; E144 with a 64 GiB
  exFAT card hits A-CPU-DIV0 45 times at `0x5032574f` and runs the path strict stops at the open; USRSTART3's start
  probe hits A-CPU-DIV0 780 times. (1) and (2) done: strict pinned in check_isa and `test/test_vectors.mjs`,
  check_irq (I1 and mutant 24 fail under lenient, X), check_perf's stepped runs and P10a, `test/test_core.mjs`'s
  bsch flags, `bin/debug.mjs` (default strict, new `--cpu-faults`), `bin/ustart.mjs`'s probe, `bin/modelcheck.mjs`'s
  SDXC_XFAIL run (4), `test/test_expcb.mjs`' probe and `test/test_take_ready.mjs`' control 2 (both record a divide by
  0); `test/test_cpu2.mjs`, `test/test_slice.mjs`, `test/test_cpufaults.mjs` and `test/test_fieldfail.mjs` follow the
  default. (3) expected: golden unchanged in every gating layer (no stock session hits a case, and the check runs
  that test the faults are pinned; tooling evidence for any summary or status difference). Re-judged 2026-12-14
  (FIDELITY 3.2): A-CPU-DIV0 replaces S-MOVRATE, and E144's SDXC run is a checked result instead of an xfail, its movie
  time A-CPU-DIV0's quotient (unverified).

**Phase 4: time and the HLE boundary (L, months).**
- A machine-owned time model (F06, F26): instructions advance time at a documented or measured rate, devices schedule
  their own events, and lab time no longer moves only through VSC doorbells.
  Groundwork done (2026-12-01), opt-in: `createMachine`'s `time` option and `bin/session.mjs --time machine`
  (A-INSNTIME at 2 ns per instruction of CPU 0, not measured; A-TIMESLICE; H-RUNTOPAST), the device event scheduler
  `src/dev/sched.mjs` with both timer units on it, E143 to the shooting screen with it (`test/test_mtime.mjs`;
  `docs/om1-intc-timer-spec.md` section 6). Across cores (2026-12-02), still opt-in: every core's instructions move
  the clock (A-CORETIME, the machine's time option `cores: 'all'`; `'core0'` keeps the first rule for comparison),
  another core's turn is sliced at the events, and a request rising for an asleep core (an IPI, a device line) is a
  scheduled event that ends CPU 0's slice and runs the woken core's turn at once (A-COREWAKE, `src/core/cores.mjs`
  runWoken, `src/core/interp.mjs` cutRun); E143 with CPU 2 native passes the open, S1 / S2, the menu and playback
  with it, also with `--irq any`, every step's GUI state and frame equal to the default's (X,
  `emu/test/test_mtime.mjs` coresTimeUnits and mtimeSession). The pull sources (VSC, DML, PDT, EMS1, imgpro,
  imgpipe, audio, A/D) already run on machine time through the clock's `next()` and the commits, so moving them onto
  the scheduler would change no behaviour, only the RUN_TO_EVENT result's source bits, which `src/lab/display.mjs`
  run_to_event, `checks/check_irq.mjs` and the debug API read by position; it waits for them to name sources. SD and DDC complete at once (S-SDHOST, the HDMI port's I), with no
  firmware timeout to schedule. The player and `--replay` (2026-12-02): `bin/play.mjs --time machine`, the web
  player's `?time=machine` and the scripted sessions pass it as a Player option, session.json's args record it and a
  `--replay` naming another time is refused; a machine-time replay keeps the inputs' order and GUI states, each up to
  a few us late (X: 3,620 ns), not bit-exact (`test/test_mtime.mjs` playerTimeUnits, mtimeReplay). With CPU 3 native
  (the default) and on E146, E147, E118 and E129, every kind tried gives the lab-time GUI states and frames: open,
  S1 / S2, menu, playback, the EVF, dials and the mode dial, power off and restart, a menu walk, `--camapp 3`,
  `OM_EMU_DISPLAY=task` (X, `emu/ARCHITECTURE.md` F06); the live player keeps pace 1, a session's wall time is within
  about 15% of lab time's. The default since 2026-12-03 (round 4), `--time lab` kept: `PlaySession` (`src/lab/play.mjs`),
  `bin/play.mjs` (`host/playcli.mjs`), `bin/session.mjs` (`host/session.mjs`) and the web player (`web/args.mjs`) run
  on machine time; `createMachine`'s own option stayed off in that round (round 5 below makes it the default).
  The three blockers: (2) replay is bit-exact: H-LABWAIT (the lab's own wait code, the records' GUI readings and the
  debug API's calls move no time), the lab's RUN_TO_EVENT rung one instruction short of its limit (its store takes
  it) and S-EXPOSE not planning after a wait token make a session's chain of waits and a replay's one wait meet the
  firmware at the same instruction (X: E143's S1 / S2 keys at exactly their logged lab times, `test/test_mtime.mjs`
  mtimeReplay; a live session's replay since 2026-12-22, `test/test_waitslice.mjs` waitSliceReplay, hle-gaps/4.9.md
  4.9.6); (3) the rate stays A-INSNTIME at 2 ns (I), the firmware's clock code read as far as
  `docs/om1-intc-timer-spec.md` section 6 says (PLL K 576 MHz, D; the CPU clock and the cycles per instruction ?); (1)
  the enumeration: the 96 test files `bin/test.mjs` imports that drive the player were run standalone (and with
  `--session` where they take it) on E143, plus `bin/test.mjs`'s 78 per-body children (E146, E147, E139, E134, E142,
  E144, E148, E137, E125, E130, E133,
  E129, E132, E145, E122, E118, E120). What moved, each fixed at its cause or re-stated (evidence tooling unless
  said): `test_mtime` (the defaults' control pins `--time lab`; replay exact), `test_web_args` (session text names
  `time lab`), `test_camfe` (the 20 ms delay measures 21.08 ms with the work in it), `test_audiohw` (IRQ 43's
  callbacks 0 to 130 ns from each slot's place, checked at 1 us), `test_cpu2` (AUD_WAKEUP's reply at 257.6 ms, not
  248; the cpu2-loader control pinned to lab time: on machine time the open stops earlier with every task blocked, X,
  not examined), `test_b7defer` (with the vsync stand-in's wait, the mutant no-dispvsync, timer 522's event comes
  after 476 deferral sets on machine time, under the guard's 810: those 4.3.21 runs pinned to lab time, X; the
  default runs, K-DISPVSYNC's 100 ms wait, pass on machine time), `test_irqany` (on machine time a task's
  instructions take time, so --irq any takes a request at once in the task and --irq tb at the idle point, 187 us
  later at the open's first, and the open ends 16.68 ms apart: the exact comparison pinned to lab time, a machine-time
  pair compared in tokens, results, GUI states and frames, X), `test_disptask` (its lab / task comparisons pinned to
  lab time: the two display paths run different instructions, and on machine time the start ends 6,626 ns earlier
  with the lab's runs and their start frame is the next screen, X), `test_nvram` (the date prompt witnessed by panel
  324 as well as the start's frame), `test_trace` (a RAM hit's lab time now its instruction's, the stop 2 ns later;
  `src/debug/debugger.mjs` commits the time first), `test_call` and `test_tools` (the debug API's call op held: a run
  after a call is the run without it), `test_mtime` (mtimeReplay also checks that the session's WAIT steps settled
  on with the DISPLAY task's vsync wait open, K-DISPVSYNC, and the replay still meets every key at its logged lab
  time). Re-run 2026-12-03 on master with K-DISPVSYNC (`docs/hle-gaps/4.1.md` 4.1.20): every function `bin/test.mjs`
  imports from a test file (but `test_cli` and `test_checks`) and its E143 / E146 / E147 children; K-DISPVSYNC's idle
  moves are RUN_TO_EVENT's runs to the next device event (`emu/ARCHITECTURE.md` F06), so they keep replay exact.
  Under K-DISPVSYNC `test_c3take`'s MENU after a full shot sets no GUI event on machine time either (E143, E146,
  E147, X), so its first-round allowance was dropped, and `test_take_ready` keeps K-DISPVSYNC's tighter check (no
  0x14 before the cyclic-check byte is set). Every other file passed unchanged. Found and fixed on the way:
  holding the doorbell stores (instead of the shortened RUN_TO_EVENT) stopped E142's open and E120's menu format
  with an IRQ presented and not accepted at the idle point (X; why is ?). Golden (re-record centrally, evidence
  tooling: A-INSNTIME moves every lab time after the first instruction): every Player scenario of
  `scenarios/calls` (a15-open, b7-gate, evf-idle, eye-burn, inputs, keys, menu-open, menu-open-any, menu-tft, nav-a,
  nav-evf, pace-wall, play-perf, playback, power, power-replay, queue, scp-edge, scp-replay, scp-timeout,
  shoot-evf, shoot-tft, switch-scp, switch-shoot, tokens, tokens-3b), `run/perf-usage-play`, and the play workload
  digest (`scenarios/session_replay.mjs` WORKLOAD_DIGEST, check_perf's play workload: lab time and the hook log are in
  it); the nav sessions and check runs unchanged. modelcheck's play sessions likewise (tooling). On `--time lab` the
  one change is S-EXPOSE's skipped plan after a wait token (tooling: no lab time, the plan's inputs unchanged).
  `createMachine`'s default (2026-12-03, round 5), lab time kept: an absent `time` option is `TIME_DEFAULT`
  (`src/machine.mjs`, every field at its default), `time: null` the lab clock alone; the Simulator passes its env's
  option through (absent: the default), `PlaySession`'s `--time lab` makes it null and its absent `--time` follows an
  env's null, and `OM_MACHINE` takes `time=machine|lab` (`checks/lib/env.mjs`), now read by `bin/run.mjs` and
  `bin/nav.mjs` as well as the checks and `bin/debug.mjs`. So the raw machine, the Simulator's nav labs, every check's
  labs and golden's nav sessions run on machine time. Fixed at its cause on the way: the kernel lab's stop on two
  interrupt levels presented together at the idle point (`src/lab/kernel.mjs` `strict_levels`) now holds only on lab
  time: the firmware's instructions move the clock between idle points, so two devices' events fall due in one
  stretch and the CPU's level priority takes the higher level first, as the time mode already allowed (X: check_nav's
  N8 open stopped with VSC 50 at level 4 and the OSD engine's 310 at level 5 presented together). Enumeration (run
  standalone on E143, X): every check's default run and its `--mutants` (nav, menu, level, text, irq), check_menu
  `--full` / `--store empty` / `--quick`, check_nav `--quick`, check_display `--seed 2` / `--kernel none` and its
  fault point, check_irq's xm28, I2 and fault runs, check_text / check_osd / check_liveview variants, check_level L3,
  check_perf; and the test files that make a machine or a lab outside the player (`test_mtime`, `test_live`,
  `test_debug`, `test_core`, `test_vectors`, `test_regress`, `test_mem`, `test_infra`, `test_dev`, `test_vsc3`,
  `test_vsc2img`, `test_k2lv`, `test_vsc_rebase`, `test_irqany`, `test_irq`, `test_timer2`, `test_lab`, `test_nav`,
  `test_navlayout`, `test_slice`, `test_osdwrap`, `test_mods`, `test_siomap`, `test_cpufaults`, `test_strict`,
  `test_sections`, `test_secready`, `test_patch`, `test_fwmap`, `test_pdt`, `test_ems1`, `test_imgpro`,
  `test_imgpro11`, `test_imgpipe`, `test_mdet`, `test_lens`, `test_cpu1`, `test_cpu3`, `test_scpu`,
  `test_checks_time`, `test_call`, `test_ustart`, `test_hdmi`, `test_camfe`, `test_audiohw`, `test_cpu2`, and
  `--session` of `test_live`, `test_mods`, `test_patch`, `test_sections`), plus `test-pure` and `bin/run.mjs
  kernel-6 --slice 3` against the unsliced run (test_cli's cli3: equal). Re-stated at their cause: check_irq I7 and
  I9 run on lab time (their references, `REF.timerSchedule` and `REF.uslab`, count lab time from the check's
  RUN_TO_EVENTs alone; on machine time the four channel starts fall 544 to 1,372 ns after t0 and the 1.5 ms read
  1 us later, X); check_display's first lab (the environment, the register level and the class partition) on lab
  time (the register level's frame starts at the store's lab instant and the instructions after it move the clock);
  check_perf P6's pinned count 124,055,917 becomes 124,056,213 (register digest 57566c3022117bdf; `time=lab` gives the
  old count and 5603caba973cab31, X; since H-TASKPSW (1faf68e9, 2026-12-03) it is 124,062,243, digest 28da68e2227d8211,
  and since the exposure module's parameter init, 2026-12-23, 124,074,028); check_nav's notes re-recorded
  (`checks/fixtures/check_nav_notes.txt`: N3T's B7 timing, the long WAIT's idle log with one H-RUNTOPAST
  move, the open's hook counts; every conclusion of groups 0-10 holds); `test_mtime` (the lab-time controls pin `time:
  null`, a new unit checks the default), `test_live` (a lab watch log's lab_ns is the hit instruction's, 2 ns per
  instruction apart), `test_debug` (the standalone lab advance's doorbell store takes 2 ns: 1,000,002). Every other file
  passed unchanged. Not run here: `test_cli` (its golden controls need `golden.json` re-recorded, and its mutant copies
  fail in a worktree with `emu/out` symlinked) and the player-driven files, which have run on machine time since round
  4. check_nd128's CPU checks stop on a store to the flash view (`60` with a0 0x50000000 completes as A-FLASHRAM under
  the lenient CPU faults) on lab time as well, so that is not this change's (X; not examined further). Golden (re-record
  centrally; traced here on machine and lab time and compared by golden's own layers, X): every non-Player session
  moves. Scenarios kernel-1, kernel-5b, kernel-5c, kernel-6, kernel-7, kernel-7b and osd: devices, stops and harness
  (osd also output: some replayed calls' outcome digests); screen unchanged. Every check/ lab (display, display-knone,
  liveview and its G3 seeds, text, text-knone, menu, menu-empty-quick, menu-mut-no-ctors, menu-mut-settle-no-irq, nav,
  nav-mut-pri60, nav-mut-switch-no-resend, nav-mut-b7-no-task16): devices, stops and harness, and the output layer where
  the check's results or stdout carry lab time or counts (display's and display-knone's labs, menu's, nav's,
  nav-mut-b7-no-task16 and nav-mut-switch-no-resend); the screen layer of 63 of them moves only in the compose
  headers' lab time and frame numbers (planes and pixels equal, X). Runs: run/display, display-seed2 and
  display-knone (the determinism line's lab time, vsync waits and frames), run/nav, nav-quick and nav-jobs4 (the
  measured settle maximum), run/perf (P6's count); the other checks' stdout is unchanged (X for irq, kernel, isa,
  osd, text, liveview, level, menu, menu-quick). Player scenarios, run/perf-usage-play and the play workload digest
  are expected not to move (I: their labs ran on machine time since round 4, and the two-level stop never fired in
  them, or they would have stopped). Under `OM_MACHINE=time=lab` check_nav's notes now differ (they are pinned to
  the default).
- Native delivery (F27): interrupts reach the firmware through its own vector only; the HLE delivery path and the
  OlyTaSS and vsync stand-ins go. Inventory (2026-12-02, `emu/FIDELITY-NOTES.md` 2.4, `emu/ARCHITECTURE.md` F27):
  the kernel stand-in's lab-delivered sources (VSC vsync 48 / 50, OSD engine 310, audio 43, DML 285) inside the
  OlyTaSS and vsync OlyEvWt stand-ins are the IRQs with two mechanisms, and they stay until DISPLAY is a kernel task
  (C04, next bullet); the handler calls standing in for unmodelled devices (PER_SIO, the slave ASIC's file side, the
  power task, the hot shoe, CPU 3's MDET service) stay until those devices are modelled. Re-measured (X, 2026-12-02,
  current defaults, E143's open to playback): only VSC 50 and 48 are lab-delivered (83: the vsync OlyEvWt stand-in 80,
  OlyTaSS 3), all in display runs, on lab time and with `--time machine` alike (80 with `OM_EMU_DISPLAY=task` too);
  310 and 43 come only through their vectors. Machine time closes none of them: next is the vsync wait running
  natively in a K-DISPTASK display run, the DISPLAY task's work.
- DISPLAY as a kernel task (C04), then the other stand-ins one by one, each removal moving work from the harness to the
  firmware. This is the road to the full-boot LLE below.
  Done: the DISPLAY task is a kernel task, every DISPLAY message through its kernel queue (`OM_EMU_DISPLAY=auto`;
  K-DISPTASK, H-DISPSEND, `src/lab/disptask.mjs`, `test/test_disptask.mjs`; `docs/hle-gaps/4.1.md` 4.1.9), on E143, E146
  and E147 since 2026-12-02 and on every body since 2026-12-23 (4.1.52: the receive by the fact `dispq.receive`, the
  message's buffer from its packet); `lab` keeps the lab's runs (S-DISPQ, S-DISPQ3). Next: the touch task's loop
  (S-TPSEND) and DISPLAY_CHANGE's stand-in as tasks.

**Phase 5: hardware evidence (S to start; needs a camera).**
- A hardware report (C03): capture fixed screens from an OM-1 on v1.9 (HDMI or photos, defaults reset) and compare
  them with the lab's composed frames by region. The first targets are the "Hardware validation" list below.
- Evidence tags (D / X / I / ?) become structured data on every stand-in and assumption, reported in session status.
- Timing measured on a camera (key-to-redraw latency, frame cadence) feeds phase 4's time model.

**Later, when a concrete need appears:** a GDB RSP endpoint if someone needs gdb (C05); checkpoints if start-up
dominates (F24); decode-cache work if interpretation dominates (F28); the host duplication (F14, F30, F39) when the
publication protocol next changes.

## Open follow-ups by milestone

Each item is what is left of a done milestone, with its blocker. The owner document has the evidence. Checked against
the code at `80d27063` on 2026-12-13: entries found done were removed, the others restated against the current defaults
(control camapp 3 and CPUs 1, 2 and 3 native on E143, E146 and E147; `--irq any`; machine time).

**Menu (M5, M6).** Every row handler is decoded and predicted by `refs/menuref.mjs`: Monitor Adjust, EVF Adjust,
Bluetooth and class 0x8013 since 2026-12-13, page 6's clock (`0x511bf7a2`) and Firmware Version (`0x511bf8d2`) since
2026-12-14 (menu spec section 18; the lab draws the version of the .BIN's block tail, S-FWVERSION, hle-gaps/4.7.md
4.7.58; Bluetooth's "Running" is the handler's reading, never drawn in the lab). Reference inputs not read from
code: the paint pass's FILL colours 127 / 255 / 31 (observed). canExecute's restriction table (`0x60e4bdcc`;
`0x50b7ae3f` is the query) is evaluated since 2026-12-22 (menu spec section 19, `refs/restrict.mjs`), with the camera
state it reads as named inputs; the row state s and the cursor-memory rule are decoded since 2026-12-13 (menu spec
section 17, `refs/menuref.mjs` row_items, cursor_row). S-SEND drops the menu entry's synchronous send to queue 10 cmd 10
(`0x50045462`) in the menu and nav labs, where its receiver PWR_MAIN does not run; in play on E143 it goes to PWR_MAIN
natively (H-PWRSEND, hle-gaps/4.7.md 4.7.13); S-PROP answers the GUI's reads of the output device. DrawText's step-7
alignment is checked against the firmware only for right
alignment. The navigation rules are decoded since 2026-12-13 (menu spec 13.8: the 0x9031 / 0x9032 handlers are the
main and sub dial handlers `0x511bd4ad` / `0x511bd526`, the page actuator `0x511bde6b`, the tab and page edges with
setting 2010; the Nav reference applies them); the rows' UP / DOWN wrap stays observed. Above sendEvent the reader of queue 6 is the camera application's event task,
native since 2026-10-15 (hle-gaps/4.1.md 4.1.10, X); its long-press and repeat timing are not compared with a camera.
Not read or not modelled: the physical rotation of the dials (the board byte `0x97f00254` selects between two dial
tables; which board the OM-1 is, is not known); sub-screens that list media (the Card Formatting actions reach the card
through S-MDACTRL and S-MEDIA, which stand in for the HLS components behind them, hle-gaps/4.8.md 4.8.3, 4.8.7); My
Menu's page count and internal page; the 18 key-selected settings (settings spec section 2); the SCPU commands beyond
those S-SCPUDEV answers from the sub-CPU's code (the power gate 0x85, the date, the backup words, the port scan and GIO
read, the power manager's 0x12, the battery notices 0x14 and 0x11; any other stops the session, `src/lab/camapp.mjs`
S-SCPUDEV); the flash controller `0x98d01800` (settings persist only with S-NVRAM, whose saves run natively down to the
NAND write `0x5003d9da`; S-SETSAVE otherwise, which also answers a store saved at once and says that it is lost,
hle-gaps/4.4.md 4.4.17); the settings module init chain `0x503dae30` (run whole natively by
default since 2026-11-23 on the six bodies whose image holds it, E143, E146, E147, E144, E148 and E139, hle-gaps/4.6.md
4.6.8 to 4.6.10; the property store's init alone, H-STOREINIT, on the others and with OM_EMU_SETTINGS_CHAIN=0); the
reference's mode-dependent defaults (`0x605e9198`); the store-init order (menu spec §12-§13, settings spec §4).

**Live view (M7).** CTRL3 bit 6 (A15): the live-view setup ORs it in (`0x501e04b7`) and the only read found is a debug
register dump, so every TH composite rests on A15, the assumption that it does not change the picture, which play adopts
under its bracket guard (`--a15 auto`, the default; vsc spec A15); needs a photo or code that acts on the bit. The CMM
image (knot interpolation, colour domain, the matrix stage, its place relative to the mixer; vsc spec §11.4) and YPYC
are outside the model. A6 for exact upscale and the vertical escape case. What CTRL2 = 1, CTRL3 = 8, VLFRM and SYNC1 bit
28 mean (the EVF's two fields are drawn, hle-gaps/4.2.md 4.2.14; HDMI's are not). Branches not reached: egpk, the TH
API's callback `0x50035afd` (vsc spec §10.2). H-REQ's rectangle is the application's own live-view area on every body
(hle-gaps/4.9.md 4.9.8, 4.2.md 4.2.13), and magnify and the Digital Tele-converter enlarge the scene in it (A-LVZOOM,
4.2.12; not on E118, E120, E122, E139, E144 and E148, the converter missing on the last three alone); open: what C3D's
GPU draws, and Live GND's composition with it (S-C3DREQ, 4.2.14); the camera's request itself (the mvr builders
`0x50453c2e` / `0x50453d88`), the movie standby's picture, the highlight warning over the EVF's live view
(hle-gaps/4.2.md 4.2.10); DISPLAY cmd 32 reads the frame-rate index from an empty camera-state store in the lab (vsc
spec §10).

**Display gaps (M8).** Under control camapp 3 (E143's default since 2026-12-03, E146's and E147's since 2026-12-05) a
display switch is the application's own output change (`src/lab/play.mjs` native_switch, hle-gaps/4.3.md 4.3.10); the
lab's SWITCH (DISPLAY cmd 2 OPEN, H-RESEND, H-CONNECT) stays camapp 1's and 2's, so the other bodies'.

| Item | Where it stands | Blocker | Owner |
|---|---|---|---|
| PLANC `0xca` after TFT -> EVF | on the lab's empty store property 587 reads 0 and the switch takes the level table's entry 7, `0xca`; on the firmware's store it reads 1, and under camapp 3 the application's switch sends DISPLAY cmd 7 with the same entry: `0xca` again (X), drawn under A-EVFLEVEL-1 as the planes' brightness 101 / 128 (I) | where cmd 7's index comes from (?); what `0xca` does to the pixels needs A7 (hardware) | vsc spec §9.3; hle-gaps/4.3.md 4.3.29, 4.3.41 |
| Frame plane after a switch | located (D, X): the face-layer request `0x503e89ba` is posted only when its stored layer changes, and the lab's switch (131, the re-entry at panel 10) does not change it, so the EVF's frame-state byte stays 1; PLANC `0x1100` (bit 12, level 128) drawn under A19; MENU in and out sets the plane up natively. Under camapp 3 closed: the GUI's background draw runs natively and the shooting component posts the face request (hle-gaps/4.2.md 4.2.11) | camapp 1's and 2's switch alone; under camapp 3 the rec view's own IMG2 is black (4.2.11) | vsc spec §9.11, §9.12 |
| EVF menu dim (PLANC `0xb2`) | decoded (D, X): OlyHfwOpeBGrCtl's DISPLAY cmd 30 mode 2 sets OSD1-3 to level 89 (70 %) on E143, E146 and E147; under camapp 3 drawn by A-EVFLEVEL-1 as brightness 89 / 128 (I), refused by the compositor otherwise | what a level between 1 and 127 does to the pixels needs A7 (hardware) | vsc spec §9.12; hle-gaps/4.3.md 4.3.29 |
| Palette re-upload after a switch | under camapp 3 openDevice `0x50d83338` makes the request `0x503e52c7` natively (X, 2026-12-13, E143 `bin/session.mjs` `switch:eye=1`, `switch:eye=0`: one call of each per switch, d0 `0x10` / 1 and kind 32 / 1, the request from `0x50d83520`, openDevice returning to `0x50be9c49`); H-RESEND stands in for it in camapp 1 and 2 and in nav | `0x50ab4756`, `0x503e4bf5` | vsc spec §9.2 |
| Display update after a switch | play runs no H-UPDATE (the GUI's own repaint programs the new channel; the camapp 3 switch above made no call of `0x510bd84b`, X); nav's SWITCH still calls the GUI's re-display wrapper `0x510bd84b` (H-UPDATE, `src/lab/nav.mjs`); the OSD right-edge pad `0x501db6d5` copies column 799 into column 800 when its width word is 800 (X) | the camera's GUI message after a switch where no application runs (nav) | menu spec §13-§14 |
| Palette indices >= 128 (U16) | no v1.9 path uploads them | what bit 7 shows: a photo | text spec U16 |
| Plane order, blend, PLANC scale | order fixed in v1.9 (cmd 6 rejects GPISetOsdOrder); PLANC = 128 - trans, 0 = not drawn (A7) | which plane is on top, the blend curve: hardware | vsc spec §7 A5, A7 |
| HDMI channel 0 | with `--hdmi on` a plug sets `0x62a3c8ec` = `0xF0` natively; on E143 (2026-11-08), E146 and E147 (2026-11-23, with A-HDMICAL and S-HDMIAUD, hle-gaps/4.9.md 4.9.2) CapIod's openDevice, DISPLAY cmd 45, the transmitter's open (PHY / PLL words, the SCDC write on the DISPLAY task under A-HDMIDDCW, hle-gaps/4.1.md 4.1.22, infoframe and packet words, the update with IRQ 239) and VSC channel 0 at 1080p59.94 run natively; `compose('hdmi')` composes the 1920 x 1080 window under A13. Under camapp 3 the transaction completes natively, setOutputType lays the GUI out for HDMI 1920 x 1080 (HDMI and the TFT open), the GUI's three planes are drawn on channel 0 (under A15) and the unplug returns to the TFT (E143, hle-gaps/4.9.md 4.9.3; S-PROP follows CapIod for the session, 4.1.23); the menu, playback, a shot and the live view compose on channel 0 (E143, E146, E147, 4.9.9); under camapp 1 the application's TRA 588 is S-OUTDEV's and the unplug runs to the disconnect report (A-HDMI-1) | the GUI on channel 0 under camapp 1 (S-OUTDEV's open: the application's notification and S-PROP's value there); the camera's own through request for HDMI (4.9.9); the palette set's three warnings `0x3700140c` at the second open (whether the camera logs them, ?); the open's 100 ms waits for the guard word `0x62a3541c` inside a display run (4.9.3); what a camera's factory calibration word 2164 holds (A-HDMICAL takes the blank store's -2 as calibrated) and AUD_MAIN's own work for the HDMI sound where it does not run (S-HDMIAUD) | vsc spec §10.10, hle-gaps/4.9.md 4.9 |
| IMG FMT != 0, YPYC; OSDFMT1/2 variants, RSZ3/5/6; A12 | never produced by v1.9 or no independent path in the lab | hardware | vsc spec §3, §7 |
| OSD sampling (A6), burst count (A18) | columns rounded half up from the edge pad, rows floor; A18 holds except widths that are a multiple of 128 (DMABN_SHORT) | hardware | vsc spec §7 A6, A18 |
| EVF layout (B2) | done with S-TAKEOVER and H-CONNECT at the start; everything from ConnectChangePlay down is native; the composite rests on A15 | whether the branch `0x510c4239..0x510c4282` runs on the camera; the normal-boot route to connect state 5; a photo of the EVF menu | menu spec §14 |

**Interrupts, timers, lab time (M9).** Interrupts are accepted at every instruction boundary PSW admits since 2026-12-02
(`--irq any`, H-IRQSTUB; `--irq tb` and H-IRQGATE removed 2026-12-14, FIDELITY 2), and time is machine-owned since 2026-12-03
(`--time machine`, A-INSNTIME; intc/timer spec §6); play runs the labs' time mode by default (`src/lab/play.mjs`
setdefault('time', true): H-BOOTTIME, ELAPSE), nav and the menu labs with `--time` only.
- Clock moves the firmware does not own: inside display runs the stand-ins still move the clock themselves (the vsync
  wait's RUN_TO_FRAME, OlyTaSS as A10 ADVANCE) without servicing the timers, so periodic channels count overruns there
  and those ticks are lost (intc/timer spec §4's known limit, §6 "Not done yet"; ARCHITECTURE F27: 83 lab deliveries of
  IRQ 48 / 50 measured 2026-12-02). On every body the DISPLAY task is a kernel task (K-DISPTASK, hle-gaps/4.1.md 4.1.9,
  4.1.52) and its vsync waits block in the kernel (K-DISPVSYNC, 4.1.20; FIDELITY 1.8); open there: the
  other tasks' waits on the vsync flags, DISPLAY_CHANGE and the touch task's loop as tasks, and the OPEN from the lab
  task (H-DISPSEND). The Super Control Panel's Genifa clock ran about 0.945 ms per lab ms under the lab clock (menu spec
  §15); not re-measured on machine time.
- The instruction rate: A-INSNTIME's 2 ns an instruction is not measured, and the us clock reads the committed time
  (A-USLAB; intc/timer spec 3.1, §6), so how long a busy wait takes rests on it (FIDELITY 1.1).
- Genifa timers 537 and 554 and task 16's bit-2 path `0x50053199` / `0x500532b2`: traced to their first fire since
  2026-12-13 (kernel spec §9.5, `test/test_genifa.mjs`); 0xffff is the GUI owner's 10 ms base tick and 533 the blink timer
  (kernel spec §9.5, 2026-12-13); open there: the second blink list's filler, the queues `(0x60043272)` and
  `(0x600432a6)`, and a lab input that reaches `0x5005361d`'s callers.
- A-VEC, A-IAGR, A-TMR-1..5, A-INTC-ORDER; the meaning of udf12/13/21 (A-UNIT); TRAP, NMI, level 0; K-IPI and the boot
  barrier, which the cores the lab runs skip (K-BOOTSYNC1..3; intc/timer spec §5, cores spec §3.3, udf spec).
- The I2C map init `0x5005f0b2` runs at the play bring-up on every body with the map since 2026-11-22 (H-SIOMAP,
  hle-gaps/4.7.md 4.7.12; E143's panel channel 2 is index 2). Open: which of each body's accesses changed controller
  index with it (4.7.12).
- The queue bind tables' init `0x5002bfb9` runs at the lab's start on every body whatever CPU 2 runs, in the boot's place
  between the tick init and task 16's (H-QUEUEBIND, since 2026-12-13, hle-gaps/4.6.md 4.6.20); the stage's other
  calls are read by a rule from the stage's marks since 2026-12-14 (4.6.22: stageZeroCalls), and the four safe ones run
  natively at the start on E143, E146 and E147 (the empty calls and the reply queue pool); open: the debug support
  block, the serial channels' init (it could replace H-SIOMAP) and 0_k, each waiting on its device, and the
  null-pointer store to low RAM `0x42` under camapp 3 (it no longer lands on a queue record).
- Store init in boot order: the default for EVF starts since PLAYFIX (H-STOREFIRST); TFT starts keep the store init
  after the OPEN, because a store-first TFT OPEN sets CTRL3 bit 6 before play's A15 bracket recorder exists
  (H-STOREFIRST's text).

**Inputs and display switching (M10, M10B).** The camera application runs natively since 2026-10-15, which retired the
lab's stand-ins for its key mapping, request sequences and display-switch re-entry; what stays open below it:
- Raw-bit producers (S-KEYBITS pushes whole group images): the SCPU receive path and the poller; the producers of
  EVFSW, the eye sensor `0x2301`, the multi-selector `0x1234` / `0x1235`, the lock lever `0x0202123d/e`. Group 0 (power
  lever, Fn lever, S1) comes from the SCPU's port registers through IRQ 320 natively on E143, E146 and E147 since
  2026-10-23 (hle-gaps/4.7.md §4.7.2); the E144 family's bodies still push it. Since 2026-12-13 the A/D groups come
  through UI_IN's own polls (H-UIINSTART: E143's and E146's mode dial, E147's groups 2..5, 4.7.30) and E143's and E146's
  group 3 through the body expander's FIFO and IRQ 320 callback (H-IOEXPIRQ, A-IOEXP-1, 4.7.31). Since 2026-12-14
  group 1's GIO keys come through their pins on E143, E146 and E147: a key input sets the pin, and the armed interrupt,
  UI_IN's callback, its debounce and its push run natively (4.7.43); the touch driver reads its pins 48, 49 and 108 at
  the same pins' levels (since 2026-12-22, S-GPIO-TP retired there, 4.7.52); S-KEYBITS keeps E143's and E146's group-1
  expander bits and E147's other type-2 groups. The body expander's own task runs natively over PER_SIO channel 10
  (IIC address 0x45) behind the opt-in H-IOEXPTASK (`ioexp_task native`, 4.7.44; its configuration values, A-IOEXP-2,
  are open), and there group 1's expander bits come through the chip's GPIO event and the PBH expander's task runs with
  no holder, so S-KEYBITS leaves group 1 (4.7.51); making it the default is open.
- UI_IN's module init: on E143 it runs natively since 2026-11-23 (H-UIININIT, S-WAKEFACTOR; hle-gaps/4.7.md 4.7.17)
  (`0x5014d97a`, the key read, natively since 2026-12-13 on E143 and E146, 4.7.27); its key init `0x5014d62e` reads and arms group 1's eight GIO key pins against the
  board's pin model since 2026-11-24 (H-GIOKEYS, 4.7.21; key inputs through the pins since 2026-12-14, 4.7.43); S-BOOTKEY and H-UIINRING are
  retired there. On E146 and E147 it runs natively since 2026-12-05 (4.7.23), their key inits with H-GIOKEYS since 2026-12-13
  (4.7.26), and E147's A/D open finds its four channels through H-ADINIT since 2026-12-13 (4.7.25); both start with no
  USB cable as E143 does. The board
  byte that selects the bit-table variant is open. The A/D driver's init runs before it on E143 since 2026-11-24
  (H-ADINIT, the converter at `0x98c00000`; hle-gaps/4.7.md 4.7.20; on E147 since 2026-12-13, 4.7.25, with its power
  manager's reads and channel 16 through it, 4.7.36: the reference channel at 2048, A-ADC-6, the power channels at
  A-ADC-4's 0, since the firmware gives only their classes), so its channel open reads the mode dial's channel
  through the converter (since 2026-11-26 `om1.adc` also supports channels 8 at `+0x70` and 9 at `+0x74` and refuses the
  unmapped gap `0x5c..0x6c`); UI_IN's start stage runs since 2026-12-13 (H-UIINSTART, 4.7.30), so the mode dial is the
  converter's, sampled by the firmware's poll.
- Switch idle state: HDMI `0x0501` and `0x0400` both at 1 make the menu close paint the black panel 6 (X); what
  `0x0400` is (no EV name, playui `fw_0400`).
- The encoder: since 2026-12-14 a detent is a turn of the dial's encoder channel and IRQ 318 on E143, E146 and E147:
  the encoder init runs natively after UI_IN's start stage (H-ENCINIT), and IRQ 318's handler and the encoder reader
  call the counter writer `0x5014bae6` (A-ENC-1, `src/dev/encoder.mjs`; 4.7.41); H-DIALSTEP, the writer called from the
  lab task, is the control (the Player's `dial_writer`) and the path on the other bodies. Since 2026-12-13 (4.7.34):
  the main dial is the rear dial and the sub dial the front (the factory dial test's table), the lab's "+" detent is
  CCW, the sign turns in UI_IN's getter and the application's row flag, and the dials change aperture, shutter and
  compensation at A, S and M. Open: A-ENC-1's counts per detent and the configuration words. In playback (4.7.42) the
  sub dial selects and the main dial magnifies, the GUI's single frame asking group 340 (MODE_DIAL_MAIN_PLAY, 341) for
  each dial's function; the enlarged view runs under camapp 3 (4.8.40) and without the native play module (4.8.48).
  Every body's dial slots are read from its image, 28 bytes each on the E118 family and E125 (4.7.57); E134's vertical
  dials are controls by its dial table, the GUI message they become not read. Since 2026-12-22 (4.7.50) the dials are
  run in the menu, at Movie and with the Fn lever's second set, and grip 2's dials are controls on E143, E146 and E139
  (not run on E139), taken after EV_GRIP2_DETECT.
- Touch: the E144 family's controller at slave `0x48` since 2026-11-02 (survey finding 75, FIDELITY 7.11). The camera
  application forwards the touches and takes the GUI's answers itself, with the native lens (hle-gaps/4.4.md 4.4.2,
  4.4.4) and with S-LENS, whose lens is locked on the mount (4.7.57; S-TOUCHMAP stands in only where it is not, the
  mutant slens-unlocked); LONGPRESS never comes; on E143, E146 and E147 a touch raises GIO pin 110 on IRQ 132 and the
  firmware's handler sets the flag (A-TPINT, 2026-12-13, hle-gaps/4.4.md 4.4.6; how long the controller holds its INT is
  ?); on the E144 family (pin 120, IRQ 69), E118 and E120 (pin 30, IRQ 35) the same since 2026-12-14 by the rule
  touchIntPin (4.4.7); E122 (its board byte past the pin map), E139 and E134 (pin 88 in the sub-CPU link's group) keep
  S-TPINT, and S-TPINTWAIT stays everywhere; H-TOUCHGAP's 20 ms between samples keeps the driver's 5-slot gesture queue,
  which has no bound check, from faulting (X); the controller's real report rate is unknown.
- Fn-type buttons (wired 2026-10-15): a dial turn changes the shown compensation on E143's default session (native lens;
  at P the sub dial is MODE_EXPREV, the main dial the program shift; 4.7.28, `test/test_dialcomp.mjs`); with S-LENS the
  dials work too (4.7.57); the dials at A, S and M since 2026-12-13 (4.7.34). AFL, one-touch WB and PREVIEW change
  nothing on screen (their camera-side work is not modelled). The |o| button, CHANGE_LV_STATE (function 41 of setting
  1256), toggles MODE_LV_STATE and the TFT between the live view and the SCP at the normal monitor position natively
  since 2026-12-14 (4.7.37: the release's 0x5104f765; so H-LVSTATE stands only for the blank store's first state; at the
  selfie position it changes nothing); AEL/AFL `0x120b` exists only in UI_IN variant 1, BKT has no key in the matrix.
- The multi-selector on E147: its UI_IN takes none (no `0x1234` / `0x1235` entry or decoder, X), so the lab offers no
  multi-selector rows where a body's UI_IN entry has no branch for them (2026-12-13, hle-gaps/4.7.md 4.7.33); the OM-3
  has none (2026-12-14, 4.7.40: its `0x500261d4` is the key log's compare, and the build's key-check table names no
  joystick). On E134 and E139 the rows move the AF target since 2026-12-22 (4.7.49: S-SCPUDEV answers the joystick
  init's `0xa1`, H-JSINIT runs it); E134's second multi-selector posts its codes and is held by the application's
  vertical lock.
- Type-2 keys idle released on every body since 2026-11-22 (FIDELITY 7.7, hle-gaps/4.7.md 4.7.8, test_keyidle.mjs), and
  E122's two picture-function inputs are controls `picfn_left` / `picfn_right`, and `0x1224` (the E-P7's Shortcut
  button, EV_PRESS_CUSTOM7_KEY) is control `shortcut` since 2026-11-23. The other bodies' unnamed keys
  (`0x1208`, E134's seven more, `0x120b` as CUSTOM6) are controls named by their EVs since 2026-12-13 (4.7.29); since
  2026-12-14 the codes of NO_ROW_YET have rows too (zoom_up, grip2_*, vjs_ok; 4.7.39), and each key's application
  button and its still / movie setting are read by `src/fw/buttons.mjs` buttonMap from the button and event tables
  (4.7.38; E134's BFn1 / BFn2 among them); which physical button each is stays open.
- The display switch's trigger: under camapp 3 the chain from the eye-state setter `0x50050efd` through the
  application's event task to the sender `0x5105053c` and TRA 588 runs natively (hle-gaps/4.3.md 4.3.10, X); open: the
  eye driver's path to the setter (H-EYESTATE stands in) and EVFSW's chain (EV_PRESS_EVFSW); under camapp 1 H-CONNECT
  stands in for the sender. Since 2026-12-13 at the
  normal monitor position getOutputDisplay answers the eye switch's EVF itself and S-OUTDISP passes through there
  (hle-gaps/4.7.md 4.7.32); it still answers at an EVF start, at the positions that refuse the EVF, and for the menu on
  ten bodies under camapp 1 (model-survey finding 180, which gave every body the normal position).
- The Super Control Panel's variants: the type-6 group descriptors and the SCP's variant picker are decoded since
  2026-12-13 (`refs/settings.mjs` group, settings spec), and Live Control, the live guide, ART and Movie's RC show on
  E143 in play (X); open: SCN (it needs setting 277 = 0, whose writer, the ART / SCN selection screen, is not walked),
  when the application's TFT flag flips, and each cell's value -> image / string mapping.
- CPU 2 runs natively on E143, E146 and E147 by default (`--cpu2 auto`, `src/lab/play.mjs`; hle-gaps/4.6.md 4.6.12,
  4.1.41): AUD_LEVEL_MONITOR answers the GUI's post itself, and under camapp 3 OSD_DRAW_CPU2 takes the GUI's histogram
  send (queue `0x2013`, `src/lab/cpu2.mjs` osd_route). On the other bodies, and with `--cpu2 stand-in`, S-CPU2 serves
  the one allow-listed post (the level data read 0) and refuses the swap path `0x50aaad0e`, and under camapp 3
  S-MODACK's blanket rule answers the histogram send E_OK, undrawn (shutter spec item 42). Under camapp 1 or 2, on every
  body whose GUI makes the send, S-MODACK draws it with the task's own code, on the GUI's time (hle-gaps/4.2.md 4.2.15).
- Level Adjust -> Adjust changes the store but not the gauge: the correction's gate needs factory calibration data
  (store F), which the lab does not have (hle-gaps/4.7.md 4.7.3).
- The mode-dependent values and the start-screen logo are not modelled (input spec §9); the touch controller's reads are
  S-TPREG's model, live view under the shooting screen S-SCENE's after a scene input.

**The player's hosts (M10).**
- The page's run-time inputs (2026-10-29; `emu/README.md` "The card, the HDMI port, the tilt and the session's
  options"): both players' panel for the card (Take out / Put in, the card's files read with `refs/fat.mjs` between
  ticks, JPEG thumbnails and a viewer decoded by `refs/jpeg.mjs`, a download), the HDMI plug and unplug (A-HDMI-1) with
  the output's picture, the tilt, the session's options (`GET /api/session`), subject detection's frames in the scene
  panel, and in the browser the start options HDMI port, native lens and S-NVRAM kept in OPFS. Checked by `test-pure`
  (cardTests), `test_web` (the Worker's card routes), `test_host` (case `card`) and webgate's B6b (the Card panel's
  read, Take out and Put in in headless Chrome); since 2026-11-26 `web/play.html` and `web/index.html` `?selftest=1`
  drive the Card panel too. Since 2026-10-29 the panel reads an exFAT card too (`refs/volume.mjs`) and the browser takes
  the card's size as a start option (`card_size`, hle-gaps/4.8.md 4.8.6). The panel puts the user's own pictures on the
  running camera's card and takes the whole card out as a zip or a file, with which the browser player starts
  (`emu/README.md`, "Your own pictures on the card", "The card as a file"). Open: node's options stay fixed by its
  command line and environment (the page shows them; a restart with others, as the model switch does, is not offered);
  the scene takes no subjects of its own at run time (its patterns' only; a picture of the user's own as the scene,
  `src/lab/scenephoto.mjs`, has none), so the panel offers none; a list read while
  the firmware writes can show a file as it was before (the card out of the slot is the settled view).
- Host memory probe (`OM_HOST_MEM`): since 2026-11-26 `host/memprobe.mjs` (`createMemSampler`) and `host/labworker.mjs`
  sample both `'main'` and `'worker'` isolates after forced GC (`test/test_memprobe.mjs`), covering the lab worker's
  heap and external memory alongside the HTTP main isolate; external memory is bounded on both since 2026-12-13, with an
  injected leak as the control (no unbounded external growth found over a 455 s session). The lab worker's heap growth
  (80 to 155 MB over 455 s) had two causes, both fixed 2026-12-14: seven harness lists outside `trim_lists`
  (DisplayTask.taken among them) and a copy of each result kept on the worker (`test/test_memprobe.mjs`, with an
  injected-growth control); the 455 s session is not re-measured.
- Ungated timing paths: since 2026-11-26 `test/test_pacing.mjs` adds deterministic gates for the Player's 20 ms queue
  wait, the `BEHIND_NS` (250 ms) re-anchor (`src/lab/player.mjs`) and the `--idle wall` cadence (with negative
  controls). HTTP and Worker message latencies are gated since 2026-12-13 (`test/test_latency.mjs`, with negative
  controls; the firmware's slice in flight under `--idle wall` is not gated). Open: the pacing logic is checked under a
  frozen clock (`pace-wall`), and the checks mask the remaining wall-clock figures.

**Exposure.** The plan runs at the application's start and after each input on the shooting screen, not continuously
(the camera's LV AE task with its 18 x 18 grids does not run; the live-view statistics seam, hle-gaps/4.2.md §4.2, would
run it); one lens at a time, the 12-40 or the lens asked for (`src/lab/lenses.mjs`, 76 Micro Four Thirds lenses, a
variable-aperture zoom's widest aperture following the zoom into the plan, hle-gaps/4.4.md 4.4.12), at the zoom step
nearest the scene's focal length (S-LENSMCU's replies on E143, E146 and E147 by default, S-LENS's record elsewhere and
with `OM_EMU_LENS=stand-in`) (the lens table `0x506ea4f3` names the lenses, their characteristics are not in the
firmware); a dial turn changes the exposure on the native lens's sessions (4.7.28) and with S-LENS on every body, its
lens locked on the mount (4.7.55, 4.7.57, 4.4.14).

**Shooting modes (E143, E146, E147, control camapp 3).** These write their files (hle-gaps/4.3.md 4.3.70 to 4.3.73,
4.3.76, 4.3.78 to 4.3.80; 4.4.md 4.4.15; 4.6.md 4.6.29; 4.7.md 4.7.56): single shots; the WB, ISO, AE and ART brackets;
HDR bracketing, HDR1 and HDR2 (the merged pixels the lab's); Multiple Exposure; the mechanical and silent sequentials,
SH1 and SH2; Pro Capture (39, SH1, SH2); Focus BKT; B and Interval Shooting. A drive of Pro Capture is chosen with the
Drive button or a menu opened and closed, since its setting written alone leaves the application on its base sequence.
Open, each but the last ending the session by name:
- The merges: High Res Shot's, handheld and tripod (ISEQ_MAIN's tasks, 4.3.75), Live GND's (ISEQ_MAIN, 4.2.14) and
  Focus Stacking's, whose frames are taken (REC's Mode 4108, 4.4.15).
- RAW with HDR1, HDR2 and the ART bracket, and Multiple Exposure's Overlay (setting 268; 4.3.79, 4.3.80).
- SH2's burst past 1.8 s, whose AE is not computed, and Live ND, at its first request (4.3.78).
- LIVE TIME's and LIVE COMP's captures, and the dark subtraction (S-DARKSUB gives its status alone, 4.3.76).
- After a self-timer release PLAY does not open and a touch release takes no picture (4.3.69).

**Shooting modes of the other 16 bodies (control camapp 1).** S-RELSEQ's release follows the rec view's time, the self
timer, BULB and the touch shutter (4.3.83, 4.3.84). A sequential drive, an AE, ART or HDR bracket, Multiple Exposure,
LIVE TIME and LIVE COMP end the session by name. A WB or ISO bracket gives a file a frame on E144, E148 and E139 and one
picture on the 13 others (`docs/model-survey.md` finding 177); a focus bracket is neither made nor refused.

**Verifying modified firmware (2026-11-13, updated 2026-11-14).** What the lab cannot check of a patched build, with its
owner (`analysis/caduceus-om3/README.md` section 4.4 lists them for the downstream user, section 7 ranks the
follow-ups):
- Looks on pixels and the capture path below the EXIF fill: development and encode are stand-ins (S-IMGPRO, S-JPEGENC;
  units 11 and 12 and the pipeline block's still programs are register-level storage under the probe OM_EMU_REC_WB=run,
  hle-gaps/4.3.md 4.3.20, 4.3.23), and the shot's RAW frame is S-RAWFRAME's (the default since 2026-11-23, 4.3.17). Of
  4.3.13's revised plan H-SHOTALLOC, TAKE's fills (1b, H-TAKEFILLS, 2026-11-16), TAKE_FOCUS's AF result before takepic
  (1d, by the stand-in S-AFMKNT, 2026-11-17) and the strobe sequence's init (1c, 2026-11-22) are done, and TAKE's still
  states with TAKE_EXPOSE's `0x600` run natively on the default route (hle-gaps/4.1.md 4.1.33). What runs natively below
  S2 is pinned (hle-gaps/4.3.md 4.3.12), with the camera's constructor for the picture mode and TAKE's shot; a film's
  values are checked where the camera takes them (`test_looks`), three look hooks on what they write (`test_lookhooks`),
  the Grain route and the halation pass by calls (`test_lookcode`), each beside the stock builders' answers to the
  test's job (`test_stages`, A-STAGEJOB, row 8a). Grainy Film finishes S2 on E143, E146 and E147 from the default
  NAND extract, which holds the grain resource 0x8001 (hle-gaps/4.8.md 4.8.43); a Caduceus film with Grain did with the
  whole NAND and has not been run on the extract; both with the texture program and band copy
  stood in (S-PIPETEX, S-PROCOPY; no pixel computed; hle-gaps/4.3.md 4.3.49). A Grainy Film shot after
  another shot completes when the mode is changed by the camera's own keys, whose settings callback runs REC's pool
  decision (hle-gaps/4.3.md 4.3.66, 2026-12-22); a raw settings write skips it, and the shot then ends in an error
  naming MM's request (4.3.54). TAKE's other fills of the shot record (E147's 63153 and 63281) are not
  written.
- Calls: the call op runs on the board's whole map, so a callee's store through a null pointer lands in the lab's low
  RAM and returns (pinned in `test_slice`); a strict slice in which every access outside a declared job faults would
  need a region list for `createMachine` or a second call loop on `core/` (`analysis/olyom-isp-bench/README.md` section
  4). A move of the bus window does not work inside a call: the mapper's own flush is an unlisted caller and its next
  read is the unmodelled `0x9810004c`; a buffer in the window's present segment works on the E143 family, whose DRAM
  backs the cached view (`docs/om1-vsc-spec.md`, the bus window's rows; `analysis/caduceus-om3/README.md` 4.6).
- The GPU wheel plane (hle-gaps/4.12.md 4.12), the boot's load order (`emu/FIDELITY-NOTES.md` 7.18, Full-boot LLE
  below), timing, cache and watchdog effects (FIDELITY 1, 4.1), and component 2's frames (not loaded).
- The EXIF FNumber and ISO are filled on E143, E146 and E147 (FNumber from the plan's Av since step 1d, 2026-11-17; ISO
  from the strobe decision's Sv since 2026-11-22: `test/test_storage.mjs` storageSession, ISO 200, FNumber 5.6 / 6.3);
  ExposureTime is the session's exposure plan. Where no EXIF set rule reads (the E144 family and the older versions)
  ExposureTime, FNumber, ISO and FocalLength are the set's own conversions of the plan (fact `exif_shot`, survey finding
  175), its other values the template's (S-EXIFPRM). Since 2026-12-13 the strobe decision's property is filled at the
  play bring-up (H-STBPROP, hle-gaps/4.3.md 4.3.48), so ISO and FNumber come from their sources on TAKE's native route
  too, pinned on the three bodies. Since 2026-12-14 REC_IMAGE's ISO converter is read by rule on each body (4.3.56),
  ExifImageWidth, ExifImageHeight and IFD1's ThumbnailLength come from Jpeg_Result's own writes (4.3.58; the preview
  stream and tag 0x331's block are open), H-RECWB is the default with OM_EMU_REC_WB=off the opt-out (4.3.57), and the
  stand-in list names the recorder's stand-ins only where they ran, and the picture's sentence says whose fills its Exif
  is (4.3.55, 4.3.67).
- The extent of the boot stage before the main block's (what loads the head below `0x60030000`) is not read, so the
  ranges not shown loaded are guarded as unloaded with a `?` (FIDELITY 4.8); a camera probe of E147's
  `0x60129000..0x60134000` would settle the class.
- Scripted sessions (`bin/session.mjs`): since 2026-12-13 a call sets its own `sp` (in the call's scratch, restored)
  and `mdr`, and a call at a stop passes through six more lab hooks whose behaviour is a pure function of their
  arguments (`emu/README.md`, `test/test_call.mjs`); other hooks still end as `CallHooked`; a callee whose frames go
  deeper than the given offset is not tracked (Debug API follow-ups 9).
- Waits: the camera application's stand-ins deliver at a Player input's end (FIDELITY 1.5). `bin/session.mjs` sends
  waits in 50 ms slices, and since 2026-12-13 so does play's own `WAIT:MS` token, with a tick between (X: after Level
  Adjust a WAIT:2000 had returned to the shooting screen only at its end, 2052 ms; sliced at 951 ms on E143 and E146);
  nav shows no such effect (no camera application). Since 2026-12-14 the tilt's, the card's and the USB cable's settles
  run in the same slices (FIDELITY 1.5; the mutant `input-one-slice` the control). Since 2026-12-22 the HDMI cable's
  settle runs in them too under control camapp 3 (one slice under camapp 1, whose S-OUTDEV opens the device after the
  exec), and a `--replay` runs the idle slices that delivered where the session did (`idle_slices`; hle-gaps/4.9.md
  4.9.6). Open: single inputs up to 33 us late in a wall-paced session's replay.
- The boot's stage word: bit 7 is CPU 1's segment 8 step, run natively on E143, E146 and E147 (H-CPU1SEG8;
  hle-gaps/4.6.md 4.6.17, 4.6.27); segments 9 and 10's steps run on CPU 0 there as USTART_L2 posts them (H-SEG910,
  4.6.21), so the word goes `0xff`, `0x1ff`, `0x3ff` in the camera's order, and a patch task that waits for it runs
  (caduceus-om3's power-on load, `0x2e9`, 4.6.27). Without a native CPU 1 the word stops at `0x7f` and S-STAGE9 sets bit
  8 at the application's start, ahead of the camera's order. Open: S-SECLOADED sets the sections' copied mask (the
  loader's item, H-CPU2LOADER), and segments 9 and 10's byte flags are not written.
- E147's still / movie switch: its three positions are S&Q, movie and stills (UI_IN's levels 3, 2, 1 passed unchanged
  as the application's API_ACTION_DIAL values SQ, MOVIE, STILL), and the start sets setting 44 from the live switch
  (hle-gaps/4.1.md 4.1.46, since 2026-12-13); the condition under which the start keeps the stored value is
  canChangeExposeModeDuringRecording, a card write still running (hle-gaps/4.1.md 4.1.47, 2026-12-14; no session
  reaches it yet), and the S&Q frame rates of setting 2237 are read there; a recording there counts at them (4.3.64).
  E146's and E147's live display switch passes since 2026-11-14 (H-CHAINREST, hle-gaps/4.4.md 4.4.4); the rest's end
  condition is the lab's (FIDELITY 1.6), other steps there still end inside a 1 ms sleep; `chain_sleeps` is read by a
  rule from each image since 2026-12-13 (`src/fw/facts.mjs` touchWake, hle-gaps/4.4.md 4.4.5), equal to the hand values
  on E146 and E147; it finds no wake on the other 16 bodies.
- `bin/nav.mjs` on the other bodies (model-survey findings 160 and 162): every body opens the menu and draws it since
  2026-11-23 (S-DISPSYNC's release in nav, hle-gaps/4.7.md 4.7.15, `test/test_nav.mjs` on all 19); since 2026-12-13 nav
  brings up and opens the menu on all 19 bodies with no flags (time mode by default but on E143, `--no-time`) and reads
  the menu fields by rule on the four ListMenu bodies, and since 2026-12-14 tab and row on the 15 Menu_Viewer bodies
  (rule menuViewerRecord, finding 164; their record holds no page); since 2026-12-22 the Custom Menu's sub-tabs too
  (`sub_tab`, the token SUBTAB:n) and the EVF's connect after S-TAKEOVER (finding 167); open: the rows inside a sub-tab
  (variable 56); nav's EVF bring-up on E134, E130, E122, E120, E145, E133, E129 and E132.

## Open unknowns and assumptions

Each listed once; the owner document has the evidence.

| Subsystem | Open items | Owner |
|---|---|---|
| CPU core and ISA | core variant unconfirmed (AM32-only `FE 80-82`, LIR byte order); DIV by zero or overflow results; reserved PSW bits; flags left undefined by a producer; the PSW write delay, whose scan cannot see indirect callers built at run time; misaligned values written to SP; TRAP, `F0 C0`, `F0 FF`, `break`, the `F7` page; interrupt acceptance: A-ACCEPT, A-ENTRY, A-RTI-WINDOW, A-VEC, A-IAGR, NMI and level 0 | ISA spec §2.4, §8, §11 |
| UDF unit | `udf07`'s search order (BSCH per the manual, udf spec row 14); `udf12` / `13` / `20` / `21` implemented as a round trip of unit state (A-UNIT), their meaning ?; whether `udf00` imm, `udf01`, `udfu01` write HI (A-HI: unobservable); the unit's flag behaviour | udf spec §1, §2, §2a |
| Interrupt controller | A-IPI: `+0x808` ORs and reads the inter-CPU pending bits, `+0x80c` clears (OR versus overwrite unobservable); CPUs 1..3 run natively on E143, E146 and E147 and take their banks' requests (H-CPU2GATE, `src/dev/intc.mjs`; hle-gaps/4.6.md 4.6.1, 4.6.14), while intc/timer spec §2's table still describes one CPU (banks 1..3 read 0) | intc/timer spec §2, §5 |
| Memory map | 256 KiB of low RAM is a lab assumption; the OE header at `0x60021000` is zero in the lab; the bus space and the `0xb8000000` window are modelled as A16 / A17 (the physical backing of the live-view bank ranges ?, `0x9810004c` unmodelled); the camera's use of the lab region `0x62021000..0x62321000`; bank `0x5f` read as a bus address (I); ROM past the image is zero-filled | cores spec §2, §3.4, §6; FIDELITY 4.1-4.3; vsc spec §9 |
| Panel-side stand-ins | lab-stub reads of never-written addresses return 0 (`STUB_UNWRITTEN`: 25 TFT and 16 EVF entries in `check_display_notes.txt`), including `0x99800004`, which drives the OSD2 / OSD3 HDLY; the five stub presets are only the firmware poll loops' exit values | vsc spec A13, §9; FIDELITY 4.2, 7.4 |
| RTOS and text stand-ins | kernel-less labs only on request (`--kernel none`); kcb+56's meaning; task 16's caller (H-DEFER); `get_tid` returns the DISPLAY task in the lab's display runs (S-DISPQ's, with `OM_EMU_DISPLAY=lab`; by default the DISPLAY task is a kernel task, K-DISPTASK); synchronous message delivery; OlyTaSS's unit is ms (A10); S-RES copies resources with no resource task or flash; H-SWITCH replaces the untraced camera sequence after a language change (U7) | kernel spec §8, §9; text spec §3, §7, U7, U11; FIDELITY 7.3 |
| Inputs | the raw-bit producers; the UI_IN board variant; what group-4 `0x0400` is; LONGPRESS; the eye driver's path to the eye-state setter and EVFSW's chain to the display-switch sender `0x5105053c` (the rest of the chain is native under camapp 3); A-USLAB (one count = 1 us of lab time from the reset, at least one per CPU read); A-TPMASK-1: the TFT gesture mask after a switch, the GUI's 0x11f1 or the touch start's 0x1f1 written after it (hle-gaps 4.4.4) | input spec; intc/timer spec §3.1, §5 |
| Menu | the row state s and the cursor-memory path; the paint pass's FILL colours; the dropped queue-10 send (S-SEND); classes 0x0105 and 0x8013; handlers `0x511bf596`, `0x511bf765`, `0x511bf8d2`; the camera's MENU event; dial direction; the observed navigation rules; B2's two inputs (S-TAKEOVER, H-CONNECT) and the normal-boot route behind them; the "Setup Menu" title list `0x6153a7ac` and its user | menu spec §10, §12, §13, §14 |
| Settings store and SCPU | SCPU command semantics, reg-0 bits other than the signature, the TX / RX block, the SCPU task's replies, the clock tick (A-SCPU-1/2), the alarm channels' phase (A-SCPU-5) and their use in standby and on the other bodies (hle-gaps/4.7.md 4.7.56); flash contents and controller; the module init chain `0x503dae30` on the bodies whose image does not hold it (H-STOREINIT; hle-gaps/4.6.md 4.6.9);  mode-dependent defaults in the reference; whether the camera's start reads the mode dial; the store-init order; which menu rows write the display kinds `0xe831` / `0x4671` / `0xd7f9` / `0x8279` | settings spec §3-§7 |
| OSD engine | LUT index-0 transparency (U1; the lab can run either hypothesis, menu pages differ by 0-20 pixels); status bit 1; COPY order on overlap; opcodes `0x41` / `0x60` (not executed, FIDELITY 5.3); bitmap formats `0x01`, `0x05..0x07` and header bits 2/3; clipping; scaling; hardware trigger `0x30`; buffer kind -> palette choice; LUT slots past 128; the bitmap header width (the firmware reads 10 bits, but 13 resources wider than 1024 match only a 12-bit read); the engine finishes inside the CPU store that starts it (FIDELITY 1.3) | vsc spec §7; text spec U1; FIDELITY 1.3, 5.3 |
| VSC | A1-A19 (A15: CTRL3 bit 6, adopted by play under the bracket guard; A18 the SPOS start); A-EVFLEVEL-1 (an EVF OSD level below 128 as brightness, camapp 3); A-IMGLEVEL-1 (IMG2 at a level below 128 blended over the planes below it, camapp 3); A-IMGARGB-1 (C3D's plane: byte order, blend); A-EVFFIELDS-1 (each field every other row); A-HILIGHT-1 and A-HILIGHT-2 (the highlight unit off leaves the picture; on, what it compares, replaces and how its blink starts); A-EVFLEVEL-2 and A-HILIGHT-3 (the same two on VSC kinds 2 and 3, survey finding 181); the meaning of `+0xD00..+0xD1C` (face path); the CMM image; register reset values; INTST1 bit 1's source; OSDFMT1/2 values and the field-to-plane map; BC registers; the physical meaning of the output selectors; channel 2 tables at `+0x5C00`; channel 0's IMGDMASPOS reset value | vsc spec §1-§5, §7, §10, §11 |
| Display flow | the M8 follow-ups above; the camera's live-view requests (the mvr builders); the stand-ins that move the clock inside display runs, where timer ticks are lost as overruns; nav and the menu labs run the timers only with `--time` (H-TIMER otherwise) | vsc spec §9, §10.10; intc/timer spec §4, §6 |
| Text and resources | U4-U6, U9, U10, U13, U14, U16, U17 for widgets other than the menu's; U2 / U8 answered for the Setup tab only; whether the camera can hit the DrawText skip-count issue behind H-STACK | text spec §9, §10 |
| ND128 | the DSP side of the still composite: E143's frame list holds 64 frames (E146's 128), so the candidate's 128 do not fit; the playback display of the stop value; a camera's install (E143's own validation accepts the file in the lab); other readers of the ND parameter still see 6 | `analysis/nd128/README.md` "The ND info consumer behind 0x553f48" |

## SCPU track: from S-SCPUDEV to the sub-CPU's own firmware

Survey done 2026-10-23 (`docs/om1-scpu-spec.md`): `blk0e560000` is a Cortex-M4F image for an STM32L4-class part,
loaded at `0x08000000` (E143 and E146 byte-identical, E147 its own build; E139 and E134 carry other SCPU lineages).
The MN link is SPI2 slave plus three pins, and the command table of hle-gaps/4.7.md 4.7.1 maps onto a two-level dispatch
table. The sub-CPU handles batteries, charging, USB PD, the RTC and backup words. Keys and the accelerometer are not
on it, so an LLE would retire S-SCPUDEV and run the inbound path natively, but would not touch the input or
accelerometer stand-ins. Step 2 is built (2026-10-23, hle-gaps/4.7.md 4.7.1, scpu spec 8): PER_SCPU, its start, its state
machine and its transactions run natively over S-SIO2 and the pins 102 / 103 / 107 against S-SCPUDEV on E143, E146
and E147, and on E139 and E134 (their own pins and channel; their sub-CPUs answered as E143's, I). Steps 3-5 are
built (2026-10-27, 2026-10-28): the sub-CPU's own firmware runs on a pure-JS Cortex-M4 with STM32L4 peripheral models
to its debug console, apart from the lab. Step 6 is built (2026-10-29): the machine behind S-SCPUDEV's seam, opt-in
with `OM_EMU_SCPU=native` on E143, E146 and (since 2026-12-22) E147, gives the store-init session S-SCPUDEV's frame log.

| Step | Content | Size (I) |
|---|---|---|
| 1 | settle the open link items statically: the PC2 / PC3 roles, the inbound message layouts, the `0x85` message-to-state map, the `0x88` reply | done (2026-10-23, 2026-10-25): PC3 is pin 102 and PC2 the message line, `0x85`'s reply, the date's and backup registers' semantics, the inbound path and the layouts of `0x08`, `0x11..0x13`, `0x40` from both ends, `0x85`'s power states, the port scan's bits (scpu spec 3.4); left: the fields' meanings of the battery, power-manager and USB PD messages |
| 2 | S-SCPUDEV: a transport-level SCPU device at PER_SIO channel 2 and pins 102 / 103 / 107 speaking the frame protocol with handlers from the D table; PER_SCPU's start, gate, watchdog and poll path native; S-SCPU retired and the store-init session compared | done (2026-10-23): the same three requests, now as frames, the waits E_OK; S-SCPU removed rather than kept behind a flag; the watchdog's path is native but not reached (the model always answers); since 2026-10-25 the poll and inbound dispatch run against the model's messages, `0x88` is answered (UI_IN's port scan native, H-UIINSCAN) and the port scan's report `0x08` is posted on a change of PC13 |
| 3 | a Thumb-2 instruction census of the image (`tools/`) | done (2026-10-27): `bin/m4census.mjs`, 43,049 instructions in 176 encodings by recursive descent, the decoder equal to objdump on all of them; six FP instructions, no FP arithmetic (scpu spec 8) |
| 4 | a pure-JS Cortex-M4 core (`emu/src/core/`), checked against a QEMU M4 board in the VM | done (2026-10-27): `src/core/m4/`, the ARMv7E-M integer set, the FPU's transfers, the exception model with the lazy FP context, NVIC / SCB / SysTick; against QEMU 11.1.2 `mps2-an386` on generated cases, 144,647 compared with no difference (`tools/m4-oracle/`, 2,191 recorded vectors in `test-pure`); the image runs from reset through its kernel start (one SVC, the first task on PSP) to its first STM32 access, FLASH ACR, after 58,852 instructions (scpu spec 8). Since 2026-10-29 a second execution tier, a decode cache invalidated by the bus's page versions (`src/core/m4/dcache.mjs`), the default, with the decode-every-time path kept as the reference tier and the two in lockstep in `test/test_m4.mjs`; the cached tier takes about 0.54 of the reference's wall time on the image (scpu spec 8, "The decode-cache tier") |
| 5 | the STM32L4 system block and the must-behave peripherals (RCC, FLASH, PWR, GPIO, EXTI, SPI2 + DMA, LPUART1, RTC); X target: the console prompt "SUB> " and the 13 tasks | done (2026-10-28): `src/core/m4/periph/`, register-level models of RCC, FLASH, PWR, GPIO, EXTI / SYSCFG, DMA1 / 2, USART1 / 2, LPUART1, I2C1 / 2 (no device answers), SPI2 (no master), TIM1 / 2 / 15 / 16, RTC, ADC and the USB device (no host), with standby and its wake-up pins; the image prints "SUB> " after 89,724 cycles (16.8 ms of SCPU time), its tasks run, and it answers `help`, `comm trace on`, `sysctrl get` and the other blocks (`bin/scpu.mjs`, `test/test_stm32l4.mjs`); with nothing attached it goes to standby 3 s after reset and PC13 low wakes it (scpu spec 8). Extended 2026-10-29: Stop 0 / 1 / 2 (the peripherals' clock domains, the wake-up clock by STOPWUCK) and Shutdown, flash erase and programming (reported with `bus.written` to the decode cache's page versions), I2C slave mode and the timers' slave modes, with the boot path unchanged (the prompt's cycle, the standby at 3.03 s; scpu spec 8, "Step 5, extended") |
| 6 | the SCPU core behind step 2's seam: `0x85 {2}` answered by the real firmware, `comm trace on` frames equal to S-SCPUDEV's | done (2026-10-29): `src/lab/scpum4.mjs` behind `OM_EMU_SCPU=native` on E143, E146 and E147 (MODELS `scpu_lle`; E147 since 2026-12-22, 4.7.53), the image's PB12 / PC3 / PC2 and NRST wired to the MN's pins, the transfers' bytes through SPI2 and its DMA at the link's clock, the sub-CPU's time in step with lab time but for answer windows (50 ms after each input of the MN's, 0.5 s after a reset) in which it runs on while the MN waits in zero lab time (A-SCPUM4-1..3), PC13 and PC5 held low (S-SCPUBOARD); the oracle is S-SCPUDEV's frame log rebuilt from the wire, compared in `test/test_scpum4.mjs`: the same log, transfers and pins from the first request on, on E143 and E146 (scpu spec 8, "Step 6, built") |
| 7 | battery, charger and PD device models only where the firmware's own errors demand them | started (2026-10-29, hle-gaps/4.7.md 4.7.4): the MN's power manager and power-off natively against both sub-CPUs (PWR_MAIN's start: `0x82 {45}`, `0x12 {5}` answered by the message `0x12 {5}`; the power-off's `0x85 {1, 0, 0}`, after which the sub-CPU stops its link, pin 102 low, as it leaves steady); S-SCPUDEV answers `0x82` and `0x12 {5}` from the sub-CPU's handlers, and the frames, pins and lab time equal its own firmware's. The sub-CPU's own errors so far, `[PBH IOEDRV] TX Error` and the charger's `Nack Detect` (nothing on its I2C buses), change nothing the MN sees, so no device model is demanded yet. 2026-11-11 (hle-gaps/4.7.md 4.7.6): the power manager's `0x14`, its notice of the two battery slots (body and PBH: inserted, `recommend`), is read on both ends and S-SCPUDEV takes the write on E143 and E146; a pack's answers to the MN's `0x11` requests are the next demand, once the power manager's later inits run. 2026-11-23 (hle-gaps/4.7.md 4.7.16): the later inits run opt-in (H-PWRLATER, after H-DPCINIT; fact `power.later`) to the shooting screen with the sub-CPU's own firmware, which answers the battery check's `0x11 {0, 0, 0, 0}` with no pack on its UARTs. 2026-11-24 (hle-gaps/4.7.md 4.7.19): S-SCPUDEV answers that `0x11` as the image does (its battery task's message `0x11` of 57 bytes, the pack's exchange failed), so H-PWRLATER runs to the shooting screen on E143 and E146 with either sub-CPU, the same frame and lab time as without it; E147 stops at its first init on S-SCPUDEV's refusal of the start's `0x14` (its sub-CPU image is another build, whose `0x14` handler is not read), so H-PWRLATER stays opt-in. 2026-12-14 (hle-gaps/4.7.md 4.7.45): E147's `0x11` is answered from its own SCPU image (block `0x0e520000`, the same handler and battery task as E143's by a masked diff), so H-PWRLATER reaches the shooting screen on E147 too; channel 1's reads (what sends id 1) are open |

Recommended: steps 1-2 as part of HLE step 2's power-off work; steps 3-7 only when an SCPU behaviour the MN side
shows cannot be written from the D table. Steps 3-5 were built ahead of that (2026-10-27, 2026-10-28) as a contained
piece; step 6 starts from S-SCPUDEV's seam with the board's PC13 held low as the lab's model keeps it (the machine's
default leaves it on its pull-up, and the sub-CPU then enters standby 3 s after reset). Risks:
the I2C devices' identities and the battery protocol are unknown, and silence from them may change what the power
manager reports to the MN (the charger at I2C1 `0x09` NACKs and the packs never answer on the step 5 machine).

## Subject-detection track

Survey done 2026-10-25 (`docs/om1-subject-spec.md`): the OM-1's subject networks run on a dedicated engine, DML at
`0x9c180000` (IRQ 285), programmed by CPU 3's MDET_DL code; the five per-kind models are resource `0x800f` of the
large-data block (unchanged on E146 / E147, which add HUMAN); PDT / TRC (`0x9be00000`) track, and E143's face engines
detect faces. The models carry no layer schedule, so a reproduced network (as e7-bird-network did for a Nikon) needs
the register builders decoded and the engine's numerics, which cannot be checked without an OM-1.

| Step | Content | Size (I) |
|---|---|---|
| A | S-SUBJECT at DISP_FRAME's inputs: scene-derived subject frames in MDET's frame table, UP_FACE posted, when the subject-detection setting (settings id 1682, `MODE_SUBJECT_DETECT` on E143) names a kind. Done 2026-10-27 (spec 5.1: U1 and U2 read, the frames drawn natively; UP_LOCKON is the AF module's request, so it moves to B) | about 1 week |
| B | S-SUBJECT at MDET's results to the AF module, which then asks for the tracking frame (UP_LOCKON) itself | 2-3 weeks after native FCS |
| C | MDET natively on CPU 3 with S-DML, a register-level engine model whose output heads decode to the scene's boxes. Part 1 done 2026-11-07 (spec 5.3): MDET_DL runs natively on the lab CPU at single call sites from TAKE's calls (S-TAKEMDET) through dml_start, IRQ 285 and dml_start_callback to MDET's subject records and LAF (S-MDETDL; the learning data's copy stubbed, S-LEARNDATA), S-DML a register file whose output is empty. Part 2 done the same day (spec 5.4): S-DML writes S-SCENE's subjects as the engine's records, MDET's stabilisation reports them from the seventh run and LAF fills the frame table's inputs natively. Part 3 done the same day (spec 5.5): DISP_FRAME draws MDET's own frame table (LAF's aspect pair from the offer, MDET's UP_FACE), S-SUBJECT writes nothing on E143 and the frame mode's subject bit is S-TAKEFRAME's. Several subjects and parts the same day (spec 5.6): S-SCENE's race preset (two motorcycles, each with its helmet), S-DML writes every body and part, MDET's own combination pairs each helmet with its body and DISP_FRAME draws a frame per body; the main and part records (U9) need LAF's frame trace and the AF library, located but not run. 2026-11-08 (spec 5.7): the status callback's trap fixed (TAKE's callback registered, S-TAKEMDET), LAF's AF area from the camera's AF target (H-FCSAF), a subject under it LAF's candidate natively, MDET_CALC_MAIN_CPU3 and MDET_E_SEND_CPU3 native on the firmware's posts; the end frame needs LAF's chase cycle on PDT / TRC. Later that day (spec 5.8): the chase cycle read (one request per live-view frame from take_mov after its EMS1 run, TRC's colour tracking the cycle's one engine), S-PDT a register model of the PDT / TRC unit, the boot chain's MDET / PDT / TRC init steps native (H-MDETINIT), LAF's start running PDT's and TRC's tasks natively and opening both drivers; the cycle is not reached: LAF's parameters and the chase requests come from TAKE_MOV's EMS1 state. Later still (spec 5.9): U11 read (take_mov's LAF mode bits are TAKE's tracking sources: the AF library's tracking, FACE's and LAF's own tracking status, handed over at TAKE's live-view start and after TAKE's message 81); served in a test, that message starts LAF's PDT / TRC side through TAKE_MOV's start and ends it natively (one level of nested CPU 3 turns for LAF's end); EMS1 at 0x9bd80000, the front end's five-area motion and statistics engine, decoded, its driver running on a register model (S-EMS1); the cycle stops at TAKE_MOV's frame events, which the image pipeline's live-view sequencer delivers (U12) | 4-6 weeks after HLE step 4's CPU 3 for the rest |
| D | a reproduced DML network | months; bit-exactness ? |

On E146 and E147 the same MDET runs on core 3 since 2026-12-24, with the kind HUMAN (hle-gaps/4.6.md 4.6.31).
Recommended: A is done; C's parts 1 to 3 and several subjects with parts are done at single call sites (the scene's
boxes through MDET's own stabilisation and combination to the frames DISP_FRAME draws from MDET's table; S-SUBJECT
retired on E143, E146 and E147), the rest (the face engines, whose tasks FACE_FD and FACE_MAIN wait on core 3, 4.6.30,
PDT / TRC, LAF's frame trace) with HLE step 4; D only with hardware to check against. Follow-ups: the main and part
records (spec U9, narrowed in 5.7 to 5.9: LAF's chase cycle, which now stops at TAKE_MOV's frame events from the image
pipeline's live-view sequencer (U12), then EMS1's outputs, which S-EMS1 does not compute, and the TRC passes' results
S-PDT would have to write), when TAKE clears the subject-frame bit (U10; TAKE's message at a change of tracking status
is a lead), and under control camapp 1 the EVF composite without the frame plane after a display switch (spec 5.6; vsc
spec section 9 items 11 and 12; closed under camapp 3, hle-gaps/4.2.md 4.2.11).

## Longer term: full-boot LLE

Booting the image from reset needs the real processor variant, the boot entry, the full memory map and the peripheral
protocols. What the repository shows about the cores: a core id read from `0x8050` (879 `mov` and 11 `movhu` sites,
never written), ISC hardware semaphores at `0x97000000`, CPU 0 alone running the reset head and CPUs 1..3 with their
own boot paths (`docs/om1-cores-spec.md` §2, §3, §6.1). What runs before the main block (a boot stage, which block
loads first) is unknown.

Approach: start at the main block's reset path, let each unmapped MMIO access fault (fault 2), and add a stub or model
for that device only with code evidence, as for the panel-side stub (`docs/om1-vsc-spec.md` §9). Two constant clusters
that look like device regions are not roles to model: `0x9a000000`'s constants are AVFW return codes (but the boot
also programs an address-decode error monitor there, hle-gaps/4.6.md 4.6.3), and
`0x9c700000` is touched only by LLF bus-arbiter and DRAM bus-measurement debug code (hle-gaps/9.md §9 items 5, 6). The
interrupts, the timer block and the lab clock exist (M9); a full boot also needs acceptance anywhere, the display tasks
as real tasks and time mode by default (the M9 follow-ups, architecture phase 4).

Verification: the firmware's own boot prints as progress markers; reaching GUI init without harness calls; display
output identical to the harness-driven M2-M6 runs. Size: months.

## Firmware-patch track

| Candidate | Status | Next step | Owner |
|---|---|---|---|
| Live ND -> ND128 | offline candidate (the ND64 slot remapped to step 7), all checksums pass, E143's own update validation accepts it in the lab (X, `test_fwcheck`), fragments verified in the emulator (`check_nd128`); not tested on a camera | traced 2026-12-22: the composite refuses the 65th frame (E143 64 entries, E146 128; `test_ndinfo.mjs`), live view and EXIF take step 7; not a small patch any more, next only the DSP program's own limit | `analysis/nd128/README.md`; `analysis/feature-gap/README.md` "Next reverse-engineering steps" 1 |
| Configurable burst fps | delta mapped (2026-12-14): the gate's new flag is Live GND (MODE_DIGITAL_GND); TAKE's continue_fps writer, choice and bound are in both builds, so E143 needs no patch for the fps setting; the Mark II's CFPS is new cam.c sensor code | none for the setting; who fills E143's mode-record byte +20 | `analysis/feature-gap/README.md` step 2 (`test_burstfps`) |
| GPS location state | a thin accessor on existing state, low value | trace `getGpsLocationState` from the menu / SDK side | `analysis/feature-gap/README.md` step 3 |
| Lens-gated features (focus stacking, 50 fps SH2) | each gate mapped; a one-site patch un-greys the menu for every lens; untested on a non-listed lens | the open questions of the note (which lenses set the capability bits) | `analysis/lens-gates/README.md` |
| HSL colour wheel (after fishcu/oly_fw_analysis's PEN-F patch) | studied 2026-10-29: E143 holds the PEN-F's COLOR table and builder call (`0x504f4cfa`), its Color Creator 2 settings are saturation only; no candidate | the E143 HSL map (the note's follow-up 5); E143's own update validation accepts a repack in the lab (the note's section 9) | `analysis/oly-fw-analysis/README.md` |
| Caduceus for OM-3 (androidfanman/caduceus-om3: films, a colour editor, Button Function and Creative Dial on E147) | third party, released v0.16..v0.40.2 and camera-tested by its author (their report); studied 2026-11-13: every stock byte and word its build expects matches our E147 block. Its release files run in the E147 lab as published, with no memory write: v0.29 through `bin/card.mjs` and `bin/session.mjs` to its film list, its card load at the half press and the film's name in the S2 picture's EXIF, the patch audit listing only GET_STRING and its raised section-6 end word (X; the recipe in the note's section 4.2). Every release runs against pinned digests and observations (`emu/test/test_caduceus.mjs` with `OM_CADUCEUS`: all 19 as pinned, X), their guide pictures draw (A-BMPWRAP), a film's values are checked below the pixels (`test_looks`), and since 2026-11-14 three of its look hooks on what they write (`test_lookhooks`), its still set-up hook runs at S2 (`test_stillsetup`) and v0.29.1's films with no card are told from v0.29's without a poke; its Grain route and halation pass are checked by calls (`test_lookcode`), and a built release's `.BIN` is taken as `--main` (its main code block alone). 2026-11-17: their eight releases since (v0.29.2..v0.30.3: custom modes, Delete remap, per-mode settings, Color Mix and RGB curves, films at switch-on) run as published and are pinned, all 27 as pinned with no poke; from v0.30 their films load before any half press and their `CURVES.BIN` is kept in store M (X). Read from them and checked here: the firmware's own setting names in container block 2 on E143, E146 and E147 (X), E147's mode codes and still / movie switch byte (X), the stage list's colour-matrix call and a shot's development job types (D); three of their statements about the lab no longer hold (the note's section 8). 2026-11-22: the eight after that (v0.30.4-alpha..v0.40.2: crop modes, borders, their own grain, screen-info rows) pinned from their release assets, all 35 as pinned with no poke; from v0.40-alpha the audit also names the settings store's save, which their patch enters (X, the note's section 9) | the note's section 8.4: the setting names in the debug API and docs, the mode change's order at a live dial turn, at the first look and at B (camera code 0, the lab's the mode's); then section 7: E147's remaining key differences, a camera's development job (hle-gaps/8.md §8); looks on pixels wait for TAKE's shot to be filled, the white-balance gains and the image library's run (the note's section 4.6) | `analysis/caduceus-om3/README.md` |
| Staged section availability for patched code (`--sec-ready`, recommendation 1a of the 2026-11-22 survey of six firmware-mod projects) | built 2026-11-22 on E143, E146 and E147, off by default: a static section-order pass from each hook (branches into a later load tier with no SEC_READY / copied-mask / stage-test gate on the path) and a run-time watch of patched instructions run while their section's stage bit is clear, both in the patch audit (`src/lab/secready.mjs`, `emu/test/test_secready.mjs`; FIDELITY 7.20). On caduceus-om3's releases it finds their gates (24 of 42 crossings in v0.40.2) and lists the rest; v0.40.3-beta2, which boot-looped, adds one section-6 hook's jump into section 8 that beta3 drops (X; the cause of the loop is not shown). Crop round 7's build is not public, so the case that motivated it is not reproduced. Since 2026-11-26 the runtime summary sharpens verdicts for sections not yet staged in the lab | the run-time watch reads the lab's own stage word, so it sees early runs only in the lab's start (before S-BOOTSTAGE) and in sections 8 to 10: a staged mode that follows the copy order would need the boot's timing (Full-boot LLE). On E125, E130, E133, E137, E140 and E142 the loaded-ranges mode runs, as on E139, E144, E148, E134, E145, E129 and E132 since 2026-12-24, and `--sec-ready` lacks only the order their start tasks wait in; on E118, E120 and E122 the section loader is not read either. Pin the static pass's output per caduceus-om3 release once their crop build or a public bad build exists (recommendation 3); 1b (unaligned, image writes, flash init words) is the strict mode, the next row | FIDELITY 7.18, 7.20; `docs/hle-gaps/4.6.md` 4.6.4 |
| Strict mode for patched firmware (recommendation 1(b) of the 2026-11-22 survey of firmware-mod projects) | done 2026-11-22: `--strict on` / `OM_STRICT=1` lists per site the misaligned 16/32-bit accesses (which the core faults in any case), the stores into the main block's span, the loads of a preload row's source after its boot copy (caduceus-ep7's issue #48 class) and, in the loaded-ranges mode, the loads of what the boot does not load, under `strict` beside `patch_audit`. Stock sites are allowed by `src/fw/strict-allow.mjs`, read by rule from the stock image on all 19 bodies: the OSD palette setter, one menu page's list and the E143 family's in-place `.data`. caduceus-ep7's three camera failures, repeated as patched routines on E142, each report, and their fixes do not (`emu/test/test_strict.mjs`; `emu/FIDELITY-NOTES.md` 7.21) | caduceus-ep7's releases now run under strict on E142 through `--patch edits.json` (v0.34a and v0.33a: no new site in a start, S1 and the menu, X 2026-11-23; test 7a / 7b and #48 in the field-failure corpus, both caught since 2026-11-23, FIDELITY 7.23). Since 2026-11-23 caduceus-om3's 14 release folders run on E147 under strict (`test_caduceus.mjs --session --strict`, pinned per release in `test/fixtures/caduceus-strict.json`), and v0.40.3-beta2's boot loop looks like beta3 (FIDELITY 7.21). Since 2026-11-24 a store into the patch's own loaded range (a section's range from its stock end to the end its raised end word holds) is its own class, `cave-store`, one finding per range with its sites counted, and the 256-site cap is per class: each caduceus-om3 release reports one `cave-store` finding (105 to 266 sites, section 6 from `0x60f49800` to `0x60fa3000` on v0.29 up to `0x6103f000` on v0.40.3-beta3/4, none dropped) and no `image-store`, while a store into a stock section's range stays `image-store` per site (test 7a still caught, X). The allowlist has movie and menu-walk scripts and E146 and E139 since 2026-11-23 (E143 and E147 meet no new site there; E147's REC records since its RECORDING_MOVIE id 28 was read, `docs/hle-gaps/4.5.md` 4.5.2). Since 2026-11-26 `cave-store` also covers the flash-copy family (E125, E130, E133, E137, E140, E142) via fact `sections.ends` when `bootLoads` is absent (`test/test_strict_cave.mjs`). `init-read` on the E143 family needs a boot copy of image data the lab reads (none known there) | `emu/src/lab/strict.mjs` |
| Caduceus E-P7 (cakelesscoder/caduceus-ep7: films, a look editor, XPan frames and more on E142; the project caduceus-om3 is ported from) | third party, Apache-2.0, v0.34a beta (2026-11-15); its stock is the E142 1.1 `.BIN` om-emu pins, every one of its 531 `expect` entries matches our blocks. 2026-11-22: its release `edits.json` is read by `--patch` as published (`src/fw/patch.mjs`, the main block and the OSD block `0x101`; a flipped expect byte refused with the address, `emu/test/test_ep7edits.mjs` with the release pinned by sha256 outside the repo), 155353 bytes changed as its `build.json` says, and a `bin/session.mjs` run reaches the shooting screen and opens the menu with no memory write (X). The one visible change on that run: their minimum-shutter AE-record edit `0x604279c9` moves P's program from 1/250 F5.6 to 1/500 F4.0, because the lab's blank camera holds 2048 in setting 1147 (X; FIDELITY-NOTES 7.22). The lab reads E142's section loader for S-SECLOADED, and `--loaded auto` is on for the build: no patched byte lies where the boot does not load (X), and #48's build stops at the camera's step (FIDELITY 7.23) | their card files on the card and the half press; the misaligned read at `0x601e356c` as a lab case; earlier releases pinned | `emu/FIDELITY-NOTES.md` 7.22; `emu/README.md` "Patch overlays" |
| E-M1 III Mod Builder (dfeldt91-blip/E-M1-Miii: about 21 mods for E139 1.6, the release the lab runs; no LICENSE, so format and facts only) | third party, camera-tested by its author only (their commit log; no emulator). Since 2026-11-22 its `builder/mods.json` runs as `--patch mods.json#id,...` (`src/fw/patch.mjs`): block 0 edits on the run-time image with both olycompress containers decoded (headers at block offsets `0x7e1fe0` and `0xc4afe0`, run-time `0x60803000` and `0x60c6c000`, raw `0x469000` and `0x685000` bytes, X), block 1 edits on the resource block, each mod anchored by its `stock_sha256`. All 15 mods of `mod-builder-1.19` with edits and no generator match E139 as the lab runs it (X); `stack_any_lens` (`0x606983f9`) and `scp_menu` (inside the second container) boot to live view with their bytes at run time (X). `--main` now takes a `.BIN`'s resource block prefix too, and a `.BIN` whose only main block change is the version field (their test builds' numbers) is `modified`; one with a changed main block under another version field is still refused (`emu/test/test_mods.mjs`) | the six generated mods (frames, looks, owner text, curves, XPAN icons: Python at build time) are refused; their camera-observed crashes (test 1.727, the Shade blank on restart) as lab cases; their restriction rule table `0x604920dc` (their FINDINGS.md) mapped to E143 | `emu/README.md` Patch overlays; `emu/FIDELITY-NOTES.md` 7.16 |
| Field-failure corpus (camera failures of patched firmware as lab regressions) | 2026-11-22: `emu/test/test_fieldfail.mjs` runs each case's bad build and fixed build on one scenario and requires the bad one caught and the fixed one passing (caduceus-om3's `--without BUILD` rule); a synthetic self-control on E143 is caught; three caduceus-om3 failures on E147 (crop round 7, v0.40.3-beta2, issue #97) and four on E142 and E139 (E-P7 #48, test 7a, grain s1, E-M1 III test 1.727; `emu/FIDELITY-NOTES.md` 7.23) were xfail (X). Since 2026-11-23 the loaders and the `--sec-ready` / `--strict` reports are its detectors: `--sec-ready` fires on the camera-tested fixed builds too (19 and 20 findings), and test 7a is caught by `--strict`'s `image-store` (fixed build clean) since the lab reads E142's section loader and S-SECLOADED sets its copied mask `0xa272e420`, which the patch's store is gated on (first missed with the mask left 0; X). Since 2026-11-23 E142 also has the Shortcut input (control `shortcut`, UI_IN key `0x1224`), and #48 is caught by `--strict`'s `init-read` of the flash init word `0x6025aa98` at `0x61242c94` (fixed build v0.33a clean): its read runs once the SD loader passes the same mask gate and loads the looks (first missed with the mask left 0; X). Since 2026-12-24 #97 is caught by the branch it marks as its failure's (`marked-code`) | the camera's staged section loading in the lab (`staged-load`, for crop round 7 and beta2; crop round 7's bad build still has to be built from source) | `emu/FIDELITY-NOTES.md` 8.3 |

Before any flashing: the offline unpack -> patch -> repack -> checksum loop is done (all six blocks round-trip byte for
byte; `docs/firmware-container.md`), and E143's own validation code, run in the lab, answers 0 to the no-op repack and
to the ND128 candidate and refuses broken files with its own errors (X, `emu/test/test_fwcheck.mjs`;
`analysis/oly-fw-analysis/README.md` 9). That checks the file's bytes only: the sub-CPU's update, the flash writes and
the boot are not run. For E147, Caduceus for OM-3's releases show the SD updater accepting a changed main block with
recomputed checksums (their report, since v0.16); for E143 whether a camera installs and starts a modified image is
still open. Nothing has been written to a camera from this repository. Flashing risks bricking it.

The menu work helps here directly. For ND128 the menu still shows ND64, so the useful lab check is that selecting that
entry reaches the patched parameter write at body `0x2d165d` and stores 7. That needs the settings store (M6), since
the parameter is read from setting `0x1e51`.

## Hardware validation

The lab's only ground truth is the firmware's own code. Some items cannot be settled from code: U1 (a photo of the
Thai menu settles it, text spec U1), how strings with icon codes show (U6), what indices >= 128 show (U16), plane order
and blend (A5, A7), the EVF menu in its EVF layout (a photo through the viewfinder next to `check_nav` N7's
composite, B2), the IMG edge rule (A6), what CTRL3 bit 6 of the live-view setup does (A15), the EVF image after the
post-mix stages (A14), which palette a buffer kind uses (vsc spec §7), `udf07`'s order (udf spec row 14), and whether a
camera installs and starts a modified image. Photos of the rear screen from an OM-1 on v1.9 need no flashing and would
also be the external reference for the menu: the Setup pages where U1 hypotheses A and B differ (`check_menu_notes.txt`)
would settle U1, given a camera reset to its defaults (the lab's store) or set to a seed. For the blocks below the
camera application, hle-gaps/8.md §8 lists the captures and files that would unblock each, a debug-UART console log
first.
