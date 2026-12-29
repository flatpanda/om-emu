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
| M10B EVF layout and Super Control Panel in play | live TFT <-> EVF switches from every play screen (LV, eye sensor), the Super Control Panel painted, navigated, changed and closed natively, the inter-CPU doorbell `+0x808` / `+0x80c` (A-IPI), CPU 2 stood in at one call site (S-CPU2) where it does not run natively | the play scenarios | menu spec §14, §15 |
| PLAYFIX | the GUI's 8 s inactivity timeouts return to the shooting screen; EVF starts run the store init before the OPEN, so the EVF burn-in dim timer is never armed | the play scenarios | menu spec §15, vsc spec §9 |
| Hosts and the debug API | the player on node (an HTTP server with the lab in a worker thread) and in the browser (a module Worker), the JSON-lines debug API | `emu/bin/test.mjs`, `golden.json` | `emu/README.md` |
| The static site | the browser player as a GitHub Pages project site with no server of its own (2026-10-29): a landing page and exactly the files the player loads (`emu/bin/site.mjs`), deployed by `.github/workflows/pages.yml` once the public repository's Pages source is GitHub Actions; the firmware from the visitor's own file, picked or dropped; the vendor's servers send no CORS headers, so the page shows a one-line curl command instead of downloading it | `test_site`, `emu/bin/sitegate.mjs` | `emu/README.md` "The browser player", `docs/firmware-container.md` "From a web page" |
| The camera application | every play session runs the firmware's camera application (CA_MAIN) natively (S-CAMAPP, 2026-10-15): power-on to the shooting screen, S1, S2 and the rec view, REC, playback, the Super Control Panel and the menu; the lab's own stand-ins for it are gone | `test_camapp`, `golden.json` | shutter spec §7 |
| Exposure | a 12-40mm F2.8 PRO on the mount and the scene's brightness fed to the camera's own exposure plan (S-EXPOSE); the screen shows the planned shutter, aperture and ISO; iAUTO's start scene; the AE result by the firmware's writer, and with `scene:meter=frame` its metering job on the scene, so ESP, centre-weighted and spot differ (S-METER, on every body), and the plan follows the light between inputs (S-AELOOP), and the picture goes to it by the firmware's filter, in a movie too (S-AESMOOTH; E143, E146, E147) | `golden.json`, `test_expose`, `test_iauto`, `test_aeloop`, `test_aesmooth`, `test_meterold` | shutter spec §7 item 60, hle-gaps/4.3.md 4.3.88, 4.3.95, 4.3.110, 4.3.116, survey findings 201, 222 |
| The lens natively (E143, E144, E146, E147, E148, E118; E139, E134, E125, E137, E140 and E142 with `OM_EMU_LENS=native`) | the lens tasks, the lens driver, LENS_SSC and IRQ 14 against a model of the lens serial controller, S-LENSMCU answering the driver's frames as the lens asked for; the deferred calls (IRQs 53..58); the zoom ring and the lens lock pin switch reach the driver; `OM_EMU_LENS=stand-in` takes S-LENS, the other bodies' lens | `test_lens`, `test_lensstandin`, `test_lenssnap`, `golden.json` | hle-gaps/4.4.md 4.4.2, 4.4.3, 4.4.14, 4.4.20, 4.4.21, 4.4.26, survey finding 220 |
| Continuous AF's lock-on (E148, on its own machine, not in a session) | the focus library's own hold-or-follow decision and its line fit on a pretend subject (`src/lab/caf.mjs`, `bin/caf.mjs`): how long each C-AF Sensitivity holds and the jumps that make it hold; addresses by rule (`cafLockOn`: E148, E144 and E139) | `test_caf` | hle-gaps/4.4.md §4.4.22 |
| The AF at a half press (E143, E146, E147) | the AF library gives S-AF's result and end, follows in C-AF, draws its own frame and takes a detected subject under the AF target as its area; FCS's answers are stood in (S-FCSREQ), so the picture has no part in the result; with `--af native`, an option, C-AF runs in the camera's own task and the lens follows the scene's distances; a picture's maker note has the AF point and the result | `test_afnative`, `test_afmodes`, `test_afinfo`, `test_afsubject`, `test_fcsnative` | hle-gaps/4.4.md 4.4.19, 4.4.24, 4.4.25, 4.3.md 4.3.94 |
| The AF beep and the audio driver (E143, E146, E147) | a half press in focus plays the firmware's own operation sound: the GUI's playAfSound, UI_OUT, the resource tables loaded from the NAND extract, AUD_MAIN and its driver against a model of the audio serial port, its PCM on the pages' WebAudio; the sound IC's gains and mute as the firmware sets them (S-WM8946); the sound itself is lab-made (S-SOUNDRES: the OM-1's own are factory data no update carries). A movie's sound and the sound memo take the port's receive side, and a memo is played back with its picture. With `--audio on` the driver, the beep and the memo's recording run on E134, E137, E139, E144 and E148 too (no beep on E137) | `test_audio`, `test_audiohw`, `test_resnand`, `test_soundmemo`, `test_soundic`, `test_audioold` | hle-gaps/4.5.md 4.5 to 4.5.11 |
| Native cores (E143, E146, E147, the default) | CPUs 1, 2 and 3 with their kernels and tasks: the histogram, the sound wake-up, WB_MOV and the movie recorder's tasks on CPU 2; DISP_FRAME, MDET and the face tasks on CPU 3; the boot-stage tasks and the AV middleware's on CPU 1 (Play Movie, and with `--mvr avm` a recording's file); the cores' marks and prints through the debug UART | `test_cpu1`, `test_cpu2`, `test_cpu3`, `test_face`, `golden.json` | hle-gaps/4.6.md 4.6.12 to 4.6.33, 4.6.37 |
| TAKE natively (E143, E146, E147, the default) | TAKE_MAIN's take-ready, still states and stop, TAKE_FOCUS, TAKE_EXPOSE, the strobe and mechanism sequences, the shot in TAKE's own table with TAKE's own fills; the capture itself stood in (S-TAKEPIC, S-RAWFRAME), then REC_PREPRO's white balance, REC_IMAGE and REC_FILE natively to a file with the firmware's Exif, maker notes and XMP, a phone's position in its GPS IFD (S-PHONEPOS), a RAW picture's .ORF with the scene in it (S-ORFSCENE), compressed by a model of the RAW codec (S-CIC); `--take stand-in` the opt-out | `test_take_native`, `test_storage`, `test_stillsetup`, `test_raw`, `test_orfscene`, `test_ciccodec`, `test_exiftie`, `test_position` | hle-gaps/4.1.md 4.1.28 to 4.1.42, 4.3a.md 4.3.13, 4.3.md 4.3.91, 4.3.98, 4.3.114 |
| The card | the firmware's own file system on an SD card model, SDHC or SDXC, formatted, mounted, taken out and put in at run time; REC_FILE natively on all 19 bodies; the second slot on the bodies that have one, its save settings, copy and erase; a card with its lock switch set (E143, E146, E147) | `test_storage`, `test_cardfs`, `test_erase`, `test_wpcard` | hle-gaps/4.8.md 4.8.2 to 4.8.38, 4.8.50 |
| Playback | the play module natively on E143, E146 and E147 with the pipeline block's decoder (S-IMGPIPE), and on the 13 bodies of the E144 family's boards under control camapp 3 (S-IMGPIPEOLD: the single, index and enlarged views, INFO and erase); S-PLAYSEQ and S-PLAYVIEW with the file's own picture elsewhere: the single, index, calendar and enlarged views, INFO, protect, share order, erase; Play Movie of the lab's own movies (S-VDEC on the three, with pause, search and sound; S-MOVPLAY with them elsewhere, 4.8.61); on the three also the edits, the RAW edit and Image Overlay among them (S-RAWDEV, 4.8.60), Movie Edit's still and trim (H-MOVESTART, 4.8.59) and a sound memo | `test_playinfo`, `test_playfile`, `test_playold`, `test_playsweep`, `test_erase`, `test_playmovie`, `test_playoldmovie`, `test_playmixed`, `test_imgpipeold`, `test_playcam3`, `test_h264` | hle-gaps/4.8.md 4.8.11 to 4.8.61, survey findings 193, 203, 206, 213 |
| Verifying modified firmware | third-party builds run as published and checked against the lab's assumptions: `--patch` (caduceus-om3's and caduceus-ep7's edits, the E-M1 III Mod Builder's mods) and `--main` (a patched block or a `.BIN`), on play, nav, debug, session and modelcheck; the patch audit; the loaded-ranges, section-order (`--sec-ready`) and strict modes; the scripted headless session with expects, traces, breakpoints, calls and dumps; a firmware file classified as stock, other version, modified or unknown; the still's stage builders and a film's values checked by calls. Every caduceus-om3 release runs against pinned digests | `test_patch`, `test_sections`, `test_session`, `test_trace`, `test_call`, `test_tools`, `test_identify`, `test_strict`, `test_secready`, `test_caduceus`, `test_mods`, `test_fieldfail` | `emu/README.md` "Patch overlays", "Scripted sessions"; `emu/FIDELITY-NOTES.md` 7.16 to 7.23; `analysis/caduceus-om3/README.md` |
| Multi-model | 18 bodies besides E143 have ports, and all 19 open their shooting screen, shoot, play back and navigate their own menu, on the TFT and, where they have one, the EVF, each with the screen's remaining-shots count | `emu/bin/modelcheck.mjs`, `test_facts` | `docs/model-survey.md` |
| Architecture and host | the interpreter's versioned decode cache and binary register path (F28, part of F02); no import cycles in `emu/src/` (F15); the pages' shared `web/ui.mjs`; portable timing in the checks (F40) and snapshots that skip read-only pages (F25); run-length bitmaps with no colour table (PR #10) | `test_pure`, `test_cycles`, `test_mem_snapshot`, `test_checks_time`, `test_tools` | `emu/ARCHITECTURE.md` |

Instruction counts: the ISA row's 1,684,013 reachable instructions come from a reachability scan that is no longer in
the repository. `node emu/bin/fwmap.mjs` finds 5,186,071 instructions in the main block, because it also follows code
pointers held in data (vtables, handler and command tables). The scan's method is not available, so the two counts are
not reconciled.

## Next, in recommended order

1. **The image pipeline of the E143 family.** Most of what a session still stops at, or gives without its real picture,
   waits on the arithmetic of the pipeline block, the image library and the DSP: a still's own development, whose run
   goes to its end as an option (hle-gaps/4.3.md 4.3.92) and, as a probe, computes the picture without the noise filters
   and the sharpness (4.3.122; on E146 and E147 and for a Multiple Exposure too, 4.3.126; on bodies before the OM-1,
   `docs/model-survey.md` finding 224); the noise reduction on a Bayer frame, which runs without filtering anything
   (S-RAWNR, 4.3.121); High Res Shot's development and merge (4.3.75, 4.3.85, 4.3.93; its files come with stand-ins for
   both, on a tripod 4.3.97, 4.3.102, 4.3.103, handheld 4.3.104, 4.3.123, at every quality 4.3.118; the DSP's own
   arithmetic for them is known and not used yet, 4.6.md 4.6.43); a RAW file's development in playback (the picture is
   the lab's own, with the white balance and the aspect alone of the edit's settings, 4.8.md 4.8.60); what is left of
   Focus Stacking's merge, which the library and the jobs 3 to 7 now make (4.3.123: the developments and the block
   search are the lab's); Live GND's two noise passes (4.3.106); and Shadow Adj's tone correction (4.8.md 4.8.55). LIVE
   COMP, Live ND and Live GND follow the DSP's own programs (4.3.119), which `--dsp model` runs themselves (4.6.md
   4.6.41). What the units are told is read natively; what they compute needs a camera's job or file (hle-gaps/8.md §8).
2. **Control camapp 3 before the OM-1.** As an option, every body takes single pictures, the self timers, the sequential
   drives of both shutters, the AE, WB and ISO brackets, an HDR bracketing, and where the body has them BULB, LIVE TIME,
   Pro Capture, HDR1 and HDR2, Multiple Exposure, the ART bracket and Focus BKT (with a native lens) by the native
   sequence under it (`docs/model-survey.md` findings 192, 198, 199, 207, 210, 214 to 216, 219, 220; 215 has the table
   by feature and body). Playback runs natively there on the 13 bodies of the E144 family's boards (finding 213). Left:
   the eye at the finder in playback, which stops the session on seven bodies (finding 213); LIVE COMP's merge, High Res
   Shot, Focus Stacking, the FL bracket and E120's HDR1, which stop by name; and the custom self timer of E118, E120 and
   E122 at its start setting (finding 216). Then it can be the default there, and S-RELSEQ and the brackets refused
   under camapp 1 can go ("Shooting modes" below).
3. **HLE of E143** (below). A session's application, TAKE, lens, cores, audio, playback and power sequence run natively
   on the three bodies. Next, each with its device: a USB host on the bus (hle-gaps/4.10.md 4.10.8, 4.10.11); the movie
   encoder's own pictures (4.3.md 4.3.115); and the AF's scan, with S-AF in the camera's own task (4.4.md 4.4.19,
   4.4.25).
4. **Debug API follow-ups** (below): the browser Worker's route and Safari.
5. **Emulator architecture** phases 2 to 5 (below): the typed seams, then what is left of time and the HLE boundary.
6. **Opt-ins that wait for a camera's capture:** the body IS controller's link (hle-gaps/4.7.md 4.7.61), the NAND flash
   controller (4.6.md 4.6.35) and the section loads from the serial NOR (`--loader native`, 4.6.34, 4.6.38) run the
   firmware's own drivers against models whose timing, and in part whose values, are assumed. For the IS controller the
   maker note of any picture would give most values (`emu/bin/isnote.mjs`, 4.7.73).
7. **The A53 and its A9 siblings** (`docs/a53-spec.md`, `tools/a53-oracle/`): in the QEMU oracle the A53's own Linux
   brings ISC up and answers an MN-side peer (spec 9). S-A53ISC (`emu/src/lab/a53isc.mjs`) answers those records as it
   does, as far as they run without a radio (spec 9.3; `test/test_a53isc.mjs`). With `--wifi native`, an option, it
   answers the manager on CPU 1, Start Pairing runs from the A53's start to its stop (hle-gaps/4.10.md 4.10.15), and
   Device Connection shows its QR code (4.10.18, S-A53AP), and a station of the lab's own joins, sends requests,
   controls the camera and gets the live view (4.10.20, S-WIFIPEER). Open there: CPU 1's memory window (`0x98100458`,
   get_resizeimg), the movie stream and PTP-IP. With `--ble` a remote or a phone of the lab's pairs with it (4.10.21).
   Next: the option as the default; until then S-WIFIMNGR answers the menu's wireless rows (4.10.7, 4.10.12, 4.10.17).
   An in-JS AArch64 core stays optional.
8. **Hardware validation**, as soon as an OM-1 is available for photos or HDMI captures.

Contributors have taken up some items, which are not in this list: a picture's settings without the shot, long names on
FAT32, mods loaded from the card and records of a camera's run (issue 36); the `.ORF` on E137, E144 and E148, and what
is left of RAW pictures in playback under control camapp 1 (issue 44).

## Multi-model

The model survey (`docs/model-survey.md`, 2026-10-19) ran every body the update API served then, 32 from E100 (E-PL5,
2012) to E147, through the unpacker, `bin/port.mjs` and a play session; `node emu/bin/fw-survey.mjs` reproduces its
first columns. E148 (OM-5 II), served since 2026-10-28 (finding 65), makes 33. All 33 decode with one container,
scramble and AM33 reset head. Every body outside the OM-1 line (E143, E146, E147) has E144's MMIO family (ISC
`0x8fe00000`, VSC `0x9c000000`), so E144's board is the starting point for 30 bodies; the bodies whose image runs at a
`0x60xxxxxx` base pair 0.76M-2.08M instructions with E143, the 14 others 0.25M-0.88M.

| Tier | Bodies | Where it stands |
|---|---|---|
| ported | E146 OM-1 II, E147 OM-3 | as E143: control camapp 3 with TAKE, the lens and CPUs 1 to 3 native |
| ported | E148 OM-5 II, E144 OM-5, E139 E-M1 III, E134 E-M1X, E137 E-M5 III, E140 E-M10 IV, E125 E-M1 II, E130 E-M10 III; E142 E-P7, E133 E-PL9, E145 TG-7, E129 / E132 TG-5 (no EVF) | control camapp 1, camapp 3 as an option (findings 192, 198, 199, 210, 213 to 215); `bin/modelcheck.mjs` passes on the TFT and the EVF, the card native |
| ported | E118 E-M5 II, E122 PEN-F, E120 E-M10 II | the E118 family's own board (VSC kind 3, another timer and interrupt controller layout); control camapp 1, camapp 3 as an option (finding 216); `bin/modelcheck.mjs` passes on the TFT and the EVF, the card native |
| D | E100, E101, E106-E113, E115, E117, E121, E126 | not tried; their ports place 60-80% of what the ported ones' do. No work planned |
| - | the new OM System PEN | not served as of the 2026-10-19 probe: re-probe (`fw-survey.mjs probe`); a new `.BIN` goes into `BLOBS.sha256` and the survey table |

The status of each body and the evidence are in `docs/model-survey.md` ("Per-body status"). A body counts as supported
once it passes `bin/modelcheck.mjs`.

Everything model-specific in the lab is E143 v1.9 data that a port translates: every code and data address in
`src/lab` (through `A()` and `src/fw/ports.mjs`), the specs' addresses, the VSC register names and the resource record
indices. Some of it is shape, not address, which no port translates (the UI_IN key matrix, the menu tables, the
resource form, the image base); each of these is read from the model's own firmware (`src/fw/facts.mjs`, `play.mjs`
`uiin_layout`, `resources.mjs` `layout`). A newer OM-1 release would move most of the addresses too, and the update API
serves only the latest version (`BLOBS.md`).

Choosing the body: `--model CODE|list` on `emu/play.sh`, `bin/play.mjs`, `bin/nav.mjs` and `bin/fetch-fw.mjs` (else
`OM_EMU_MODEL`, else E143), and the play page's model menu (`emu/README.md` "Quick start").

How a port works: `bin/port.mjs` translates every E143 address the lab names through the cross-build map
(`src/fw/xmap.mjs`, placement in `src/fw/place.mjs`), runs the firmware rules of `src/fw/facts.mjs` on the model's
image and writes both into `src/fw/ports.mjs`, with the addresses it left at E143's value (`SAME`) and those of them
nothing places (`KEPT`); `test/test_portgate.mjs` names a literal that has not been through it (`emu/ARCHITECTURE.md`);
hand overrides in `src/fw/models.mjs` and `src/fw/overrides-E144.mjs` carry their evidence. A body with `port_via` is
ported a second time from a reference body through a leg map, which carries the reference's overrides (`carryOverrides`)
and fills what the direct map leaves unplaced (`fillUnplaced`). A rule's answer wins over a carried one. The direct
map's cache key holds the lab's 8-digit hex literals in their order of first occurrence, so a change to `src/lab` that
adds or reorders them rebuilds every direct map, from the memo of its searches in a few seconds each.

### Next stops

- **Menu and nav.** Every body's own menu opens and navigates in play and in `bin/nav.mjs`. Open: the rows inside a
  Custom Menu's sub-tab (variable 56); nav's EVF bring-up on E134, E130, E122, E120, E145, E133, E129 and E132
  (`docs/model-survey.md` findings 160 to 167).
- **The card.** Open: the lock switch's pin on the other bodies, a copy to a locked card and Auto Switch
  away from one (hle-gaps/4.8.md 4.8.50); E134's slave card where the first slot is empty or the capacities differ
  (4.8.31), and the run-time change of the second slot on E139 and E125 (4.8.34); an ordinary RAW picture on two cards
  at once (4.8.36); the HLS media manager itself in place of S-MDACTRL's, S-MEDIA's and S-CARD's requests; the SD host
  at its registers.
- **RAW.** The .ORF on E143, E146 and E147 has the firmware's header and the scene as a Bayer frame (S-ORFSCENE,
  4.3.114; without a live view S-RAWFRAME's), compressed as the camera does it (S-CIC, 4.8.36, 4.8.39, 4.3.91).
  Playback's RAW edit and Image Overlay write their files, developed by the lab (S-RAWDEV, 4.8.60). Next: the image
  library's development, and a High Res Shot's file, whose edit is refused by name. The .ORF on the other bodies is open
  too (findings 178, 189: the image library's unit 7 and the shot's frame in the lab's DRAM come first); E137, E144 and
  E148 are offered in issue 44.
- **REC_IMAGE's task** runs on all 19 bodies (findings 177, 186, 196), so a WB or ISO bracket records every frame, and
  only the encoder of rec_jpeg_make_image is stood in (finding 197). Open: RAW + JPEG with a bracket on the 16, G-M and
  nine-frame brackets on the last ten.
- **Exif on the 16.** The shutter, f-number, ISO and focal length are the set's own conversions of the plan, with the
  orientation on six bodies. TAKE's own fills give the rest (findings 211 and 221), but for the flash and the white
  balance gains. INFO of a picture of another session shows defaults for its date, exposure and focal length (4.8.53).
  Open there too: a zoom other than the wide end on the TGs.
- **Playback without the native play module** (the 16, and E143 under camapp 1). Open: a camera's own stream (finding
  206; pause, search and sound: hle-gaps/4.8.md 4.8.61); Rotate, refused by name; Rating, which is not answered; the
  share mark (4.8.49); the view of a card with clip albums and the swipes in the index view (4.8.52); LEFT held for 600
  ms with two pictures (4.8.53). Under control camapp 3 the module runs natively on the 13 bodies of the E144 family's
  boards (finding 213).
- **The movie time of the E144 family** is the firmware's answer for the blank store's movie mode, UHD 4K at 60p, which
  those bodies cannot record: an orange `0:00:00` (4.8.5). Open: whether a body leaves the factory in that mode. While
  recording, the drawn time left stands; after the stop it falls by the file S-MOVFILE leaves (finding 203). Open there:
  a slow or quick movie's file, and what redraws the counter and time code of E137 and the E118 family (finding 205).
- **Dials.** A detent is a turn of the dial's encoder channel on 17 of the 19 bodies (findings 182 and 194); H-DIALSTEP
  stays on E139 and E134, whose dials are the sub-CPU's, and for E118's grip 1 sub dial, on two port pins. Open: both.
- **Touch.** Open on the E144 family: the controller's own event codes and status bit (FIDELITY 7.11), the control area,
  the slide and double tap of the EVF's touch pad. On the E118 family: which version a controller without the
  downloaded program answers, the 117 bytes at `0x1400`, and E120's first tap on its EVF touch pad (findings 84 to 89,
  113 to 117).
- **AF frames of the older frame planes.** Under control camapp 3 S1's frame is drawn over the live view
  (hle-gaps/4.2.md 4.2.26). Under control camapp 1, those bodies' default, the draw's own gate stays shut (findings 165,
  166); what draws the TG-7's AF result is not read (finding 22).
- **Magnify under camapp 1** runs on 13 bodies (finding 187). Open: a shot with the Digital Tele-converter, a movie on
  E118, the TGs.
- **EVF Adjust and Monitor Adjust** switch the display by themselves (4.9.md 4.9.11, 4.9.13), EVF Adjust on every body
  with a finder. Open: whether a camera of the E118 family keeps the page above EVF Adjust in the viewfinder (4.9.13).
- **Wireless rows.** Start Pairing ends by itself on E143, E146 and E147 and, under camapp 1, on E144, E145 and E148
  (4.10.md 4.10.7, 4.10.12). Device Connection shows its page with the QR code until MENU on E137 to E148 (4.10.17). No
  phone connects; with `--wifi native` a station of the lab's own does (4.10.20).
- **The kind-2 VSC:** which register selects a channel's timing bank (the model follows the last vertical total written,
  I). **Kind 3:** what OSD1's and OSD2's pixels of 32 or more do (refused, PAL_FIELD), what the chip does with the level
  words E118's code does not write (drawn as full), and the highlight unit's window and blink period; each needs the
  panel's picture (findings 97, 98, 181). **Both:** how the viewfinder's scaler mixes pixels with an alpha, and the
  GPU's drawing (4.2.md 4.2.17).
- **The display sync of the ported bodies:** S-DISPSYNC stands in for the camera's release of the start's sync. On the
  E118 family it comes at the display's first image update (D, I; finding 100); E137's code is not checked. The
  background draw's answer clears the sync words too, as the shooting component does (4.9.md 4.9.13).
- **Serial devices.** The internal charger's transfers run through the driver's transfer starts (S-SIOIIC, S-CHARGER;
  4.7.md 4.7.5). The TG bodies' pressure sensor and compass measure too (finding 195), and E144's and E148's charger
  and IO expander are devices there (4.7.63). The TG bodies' accelerometer, level gauge and bearing are finding 202's.
  Open: the controller at its registers; the TG-5s' thermistor channel; Level Adjust on the TGs; the TG-5 frames' teal
  background and why E145's panel takes two samples a pixel (?); the boot key's second factor on E133.
- **The E143 family's USB connection.** The idle is without a cable by default, a plug with `--usb host` brings the USB
  select screen and a choice starts the USB tasks and the controller, which wait for a host (4.10.md 4.10.4 to 4.10.8).
  For tests a scripted PTP host above the controller runs RAW/Control's operations and, on E143 and E146, the PC's
  shooting control with the picture's transfer and the live view (S-PTPHOST, S-HOSTVIEW, 4.10.11, 4.10.13, 4.10.14),
  pictures that wait behind one another and RAW among them (4.10.16). A USB adapter gives the camera its power (`--usb
  charger`, 4.10.19). Open: a USB host on the bus; the camera after an unplug with the lever on (4.3.43).

Naming: the tools carry no model in their names (`bin/play.mjs`, `bin/nav.mjs`, `bin/debug.mjs`, `web/play.html`);
the specs of E143's firmware (`docs/om1-*-spec.md`) and the machine's memory-region names (`om1.dram`, ... in
`src/machine.mjs`) keep `om1`; the environment knobs are `OM_*`. Model-specific data lives in per-model tables
(`src/fw/models.mjs`, `src/fw/ports.mjs`).

## HLE of E143

What a complete HLE of E143 still lacks below the camera application, block by block (firmware footprint, seam,
dependencies, code size, effort, first step), is in [hle-gaps.md](hle-gaps.md), with the basis of the order below in
its section 6; this section owns the order and the status. The lab executed 287,101 of the main block's 5,186,071
instructions (5.54%, about 6.1% of normal-use code; `node emu/bin/fwmap.mjs`, hle-gaps/2.md §2.2) when it was measured,
on 2026-10-23, before the lens, CPUs 1 to 3, TAKE, REC and the play module ran natively. "The three" are E143, E146 and
E147.

| Step | What | Status |
|---|---|---|
| 1 | static decodes: the TRA layer, TAKE_FUNC's dispatcher, the HLS TRA event dispatchers, the PER_SCPU dispatch, the sdmem contract, the lens serial layer, the ISC port formats | done (hle-gaps/4.1.md 4.1.1 to 4.1.3; 4.4.1, 4.7.1, 4.8.1, 4.11.1), but for the per-port ISC payloads (4.11) |
| 2 | cheap CPU 0 wins: the sub-CPU with a ticking clock, kept settings, keys, the accelerometer, HDMI, power | done on the three: PER_SCPU natively against S-SCPUDEV or the sub-CPU's own firmware (4.7.1; the SCPU track below); kept settings by default in the players (S-NVRAM; `emu/README.md` "The camera's kept state"); keys and dials through their pins, the converter and the encoder, and on E143 and E146 the IO expanders' own tasks (4.7.2, 4.7.30, 4.7.41, 4.7.43, 4.7.60); the level gauge, Level Adjust and the picture's orientation (4.7.3); the power-off, the later power inits with the battery's level and watchdog, and the camera's own sleep, with its RAM kept, and its wake (4.7.4, 4.7.59, 4.7.62, 4.7.71); the HDMI plug to a drawn output (4.9), at the formats of other sinks too (4.9.12), and with a sink that refuses its EDID or loses a line (4.9.14, 4.9.15); the settings saved as text and loaded back by the firmware's own code (4.7.67, 4.7.69); a flash on the hot shoe, with its light in the picture (4.7.66, 4.7.68); as options a battery that runs down and the USB power (4.10.19); the eye sensor's own driver (4.7.70, 4.7.72). Open: the accelerometer's sampler and data-ready pin at the PER_SIO seam (4.7.3) |
| 3 | interrupt acceptance anywhere, then the machine-owned time model | done, both the default (architecture phases 3 and 4) |
| 4 | CPU 2, then CPU 3, then CPU 1, natively | done on the three, the default (4.6.12 to 4.6.33). On CPU 2, WB_MOV answers TAKE (4.6.32) and the movie recorder MVR runs natively with `--mvr native`, through one recording and the next (4.3.90, 4.3.112), with its frames from TAKE_MOV with `--lv-frames on` (4.2.23), and with `--mvr avm` the AV middleware behind it writes the file (4.3.115). With `--wifi native` the wireless manager and the A53's power manager run on CPU 1 (4.10.15, 4.10.18), and a station of the lab's own joins (4.10.20). On CPU 3 the face tasks find the scene's person (4.6.37). On E137, E144 and E148 CPU 1 runs as an option, without CPU 2 (`--cpu1 native`, 4.6.39). Open: the encoder's pictures behind MVR, the AF second stage |
| 5 | task-start and module-init infrastructure; the HLS component bring-up as the default | the components' transactions run natively under control camapp 3, the default on the three (4.1.5, 4.3.30); the start tasks are probed (4.6.3) and four of stage zero's calls run (4.6.22). `bin/boot.mjs` runs E143's inits as the boot does (4.6.40). Open: the same in a session |
| 6 | storage at the sdmem seam | done one layer lower, at the SD command layer, on all 19 bodies (4.8.2 to 4.8.38). Open: "Next stops", the card and RAW |
| 7 | TAKE native with the lens, BC, the sensor control plane and the shutter | done on the three up to the capture (4.1.28 to 4.1.42), with the lens native (4.4.2), the through start by TAKE's own frame sequencer while subject detection is on, or always with `--lv-frames on` (S-THRSRC, 4.2.18, 4.2.21, 4.4.24; 7 to 12 % more CPU time in a live view since 4.2.24) and the body IS controller's tasks as another (4.7.61). Stood in: EXP's and FCS's frame-bound answers (S-TAKEAE, S-FCSREQ), the camera driver and the sensor (S-TAKECAM, S-CAMFE; with the Player's `cam_fe` the sensor's power-on and power-off and the exposure at S1 run natively, 4.2.27), the capture (S-TAKEPIC). Open: those, and the lens's real replies |
| 8 | by gain: still capture, live-view statistics and EXP, AF, movie and audio, playback, USB, the power manager, wireless after CPU 1, GPU / C3D, the rest | started: the sound's play and record paths (4.5), a movie file from the lab's frames (S-MOVFRAMES, S-MOVFILE, 4.3.81), the movie player with the lab's own movies (4.8.46, 4.8.54, 4.8.56 to 4.8.59), the USB device side up to a host (4.10.8) and, for tests, the PTP operations from a scripted host above it (4.10.11), C3D's Live GND line and hue wheels drawn, in the viewfinder too (4.2.19, 4.2.28), on E137, E144 and E148 the Color Creator's wheel by the firmware on a model of the C3D core as an option (`--c3d model`, 4.12.2), peaking (4.2.16), EXP's metering job (4.3.88, 4.3.95) as the light changes (4.3.110, 4.3.116), C-AF in the camera's own task as an option (`--af native`, 4.4.25), REC's own sum of a multiple exposure (4.3.89), the shutter's release count (4.6.6). Not started: the AF's scan, the live view's own frames |
| 8a | the still's development at the stage level, a shorter road beside step 8's native path (E122, E143, E147): (1) stock stage builders called standalone on a job a test writes, the job a named assumption; (2) a camera's job as hardware evidence (hle-gaps/8.md §8), which turns those checks from an assumed job into a camera's; (3) the native parameter set up to the pipeline unit's request, after which the stages run on the lab's own job. The pixels are in none of the three: the firmware gives the parameters and the unit page each is copied to (hle-gaps/4.8.md 4.8.13), not the operation | (1) done for twelve stock builders (`test_stages`, A-STAGEJOB, 4.3.12) and for Caduceus for OM-3's look hooks, Grain route and halation pass (`test_lookhooks`, `test_lookcode`). (2) wanted. (3) started: TAKE's shot and its fills are native (4.3.13) and REC_PREPRO's white balance runs in every session (H-RECWB, 4.3.57); with `OM_EMU_REC_WB=run` the run returns 0 and its three requests are encoded (4.3.92); with `OM_EMU_REC_WB=develop` E143's picture is computed from the Bayer frame by the stages' own numbers, without the noise filters and the sharpness (4.3.122) |

## Debug API follow-ups

Done, and described in `emu/README.md` "The debug API" and "Scripted sessions": the live route to a play session (`POST
/api/debug`, `bin/debug.mjs --attach`), stops and watchpoints at any core's access (hle-gaps/4.6.md 4.6.36), probes,
traces with filters, calls at a stop, stack captures and dumps, setting names, `core {core}`. Left, by the numbers other
documents cite:

4. **The live route's limits.** The browser player's Worker cannot hold a debug stop (its queue does not block, so
   `break` and stopping watchpoints are refused there, and it offers no trace files or disassembler); `--attach` sends
   one request at a time, so a `cont` without `maxMs` holds the client until the next stop. A step at a debug stop
   accepts no interrupt (FIDELITY 2.1).
7. **Other browsers.** Firefox and WebKitGTK run the published player (`bin/browsergate.mjs`, `docs/model-survey.md`
   findings 77 to 79). Left: Safari itself, whose OPFS and sync access handles WebKitGTK cannot stand in for (it needs
   `safaridriver` enabled by the user on a Mac); mobile browsers on a device (the page needs about 830 MiB at its peak
   in Chrome's renderer on a computer, `emu/README.md` "On a phone or a tablet"; what a phone allows a tab is unknown);
   the drop of a `.BIN` and the start options outside Chrome. The gate takes LV 1.5 lab s past the picture, from before
   a switch in S2's rec view was fixed (`docs/om1-menu-spec.md` section 14).
9. **Calls at a stop.** A call ends as `CallHooked` before a lab hook answers, but for the listed ones
   (`src/debug/call.mjs` AT_STOP_HOOKS), which grow only by stand-ins shown to change nothing but their own logs. Left:
   register writes at a stop clear the flags' undefined bits and the PSW hazard (`src/core/cpu.mjs` `setRegs`), the
   user's to judge; a callee whose frames go deeper than the given offset is not tracked.
10. **Setting names** (`src/fw/setnames.mjs`; `docs/om1-settings-spec.md` section 10) are read from the user's firmware
   at run time and never committed. Left: E130 and E133 hold no list, so most of their names from record 1444 on have no
   id (hle-gaps/4.6.md 4.6.28), and on E118, E122, E125 and E129 ids past about 1500, on E132 past 621 and on E137 past
   233 have no name taken, for want of a witness (4.6.23, 4.6.24).

## Emulator architecture

The findings are listed with their status in `emu/ARCHITECTURE.md` "Open findings". Each phase ends with every gate
green; a phase that changes behaviour on purpose records every changed baseline with its reason and evidence level
(`emu/README.md` "Tests", the change rule).

**Phase 2: typed seams in place of the scaffolding (M).** The baselines can verify these refactors. F07, F08, F15, F25
and F40 are done. Left:
- F02: a full typed machine port in place of the gdbstub text in `Simulator`, with optional Stats and harness-digest
  observers.
- F18: mutants move out of product code into test-only injection (or go with the checks that used them).
- F13: one explicit options object per lab, which also finishes F19 (the machine options are already their own
  `env.machine`, `OM_MACHINE` parsed at first use, but still ride in the env bag).
- F17, F12: the eight-class lab chain becomes composed features that register hooks through an owner-aware registry.
- F22, F04: each device module owns its window ABI and exposes command methods; the harness-side copy of that ABI goes.

**Phase 3: ground the CPU and interrupts in the manual: done.**
- Interrupt acceptance (F03, FIDELITY 2.1-2.3): at any instruction boundary PSW IE and the level mask admit, with
  A-ACCEPT, A-ENTRY and A-RTI-WINDOW settled in the ISA spec 11.6 (`test/test_irqany.mjs`).
- Strictness faults (C01, FIDELITY 3.1-3.2, 3.6): `--cpu-faults lenient`, the default, gives each case the ISA leaves
  open a named value and counts the hits in the session's `cpu_faults`; `strict` stops there and is what the ISA checks,
  `bin/debug.mjs` and the start probe use. Hits in stock sessions: E147's start stores 35 words into CPU 0's page
  (A-FLASHRAM, FIDELITY 3.2, held by modelcheck), and E144 with a 64 GiB exFAT card and E118's record time divide by
  zero (A-CPU-DIV0, whose quotient needs a hardware capture). E145's compass library branches on the flags of a `udf00`
  (A-CPU-UNDEF, survey finding 195).
- Not modelled: the delivery of an exception (FIDELITY 8.4; `--cpu-faults report` has the firmware print its report on
  request).

**Phase 4: time and the HLE boundary (L, months).**
- The machine-owned time model (F06, F26; `docs/om1-intc-timer-spec.md` section 6, `test/test_mtime.mjs`) is every lab's
  default: each core's instructions move the clock (A-INSNTIME at 2 ns, A-CORETIME), devices schedule their events
  (`src/dev/sched.mjs`), a request for an asleep core runs it at once (A-COREWAKE), and a replay meets every input at
  its logged lab time; `--time lab` keeps the old clock. Left: the rate measured (phase 5); the pull sources (VSC, DML,
  PDT, EMS1, imgpro, imgpipe, audio, A/D) on the scheduler, which would change no behaviour and waits for
  RUN_TO_EVENT's readers to name sources; why a held doorbell store left an IRQ unaccepted at the idle point (?).
- Native delivery (F27, `emu/FIDELITY-NOTES.md` 2.4): interrupts reach the firmware through its own vector only; the HLE
  delivery path and the OlyTaSS and vsync stand-ins go. Left: VSC 48 and 50 inside display runs, and the handler calls
  that stand in for unmodelled devices (PER_SIO, the slave ASIC's file side, the power task, the hot shoe).
- DISPLAY as a kernel task (C04), then the other stand-ins one by one, each removal moving work from the harness to the
  firmware. DISPLAY is a kernel task on every body (K-DISPTASK, hle-gaps/4.1.md 4.1.9, 4.1.52) and DISPLAY_CHANGE on
  E143, E146 and E147 (K-CHGTASK, 4.1.54); `OM_EMU_DISPLAY=lab` keeps the lab's runs. Next: the touch task's loop
  (S-TPSEND) as a task. This is the road to the full-boot LLE below.

**Phase 5: hardware evidence (S to start; needs a camera).**
- A hardware report (C03): capture fixed screens from an OM-1 on v1.9 (HDMI or photos, defaults reset) and compare
  them with the lab's composed frames by region. The first targets are the "Hardware validation" list below.
- Evidence tags (D / X / I / ?) become structured data on every stand-in and assumption, reported in session status.
- Timing measured on a camera (key-to-redraw latency, frame cadence) feeds phase 4's time model.

**Later, when a concrete need appears:** a GDB RSP endpoint if someone needs gdb (C05); checkpoints if start-up
dominates (F24; on 2026-12-26 repeated starts were about 5 % of the suite's CPU time, `emu/ARCHITECTURE.md` "Session
starts are not reused"); decode-cache work if interpretation dominates (F28); the host duplication (F14, F30, F39) when
the publication protocol next changes.

## Open follow-ups by milestone

Each item is what is left of a done milestone, with its blocker. The owner document has the evidence. "The three" are
E143, E146 and E147, whose defaults are control camapp 3, TAKE native and CPUs 1, 2 and 3 native; the other 16 bodies
run under control camapp 1.

**Menu (M5, M6).** Every row handler, the navigation rules, the row state and canExecute's restriction table are decoded
and predicted by `refs/menuref.mjs` and `refs/restrict.mjs` (menu spec sections 13.8, 17 to 19). Observed, not read from
code: the paint pass's FILL colours 127 / 255 / 31 and the rows' UP / DOWN wrap. S-SEND drops the menu entry's
synchronous send to queue 10 cmd 10 (`0x50045462`) in the menu and nav labs, where its receiver PWR_MAIN does not run;
S-PROP answers the GUI's reads of the output device. DrawText's step-7 alignment is checked against the firmware only
for right alignment. The long-press and repeat timing of the application's event task is not compared with a camera. Not
read or not modelled: the physical rotation of the dials (the board byte `0x97f00254` selects between two dial tables;
which board the OM-1 is, is not known); My Menu's page count and internal page; the 18 key-selected settings (settings
spec section 2); the SCPU commands beyond those S-SCPUDEV answers from the sub-CPU's code (any other stops the session,
`src/lab/camapp.mjs` S-SCPUDEV); the flash controller under the settings save (its model is opt-in, hle-gaps/4.6.md
4.6.35; settings persist only with S-NVRAM, whose saves run natively down to the NAND write `0x5003d9da`; S-SETSAVE
otherwise, 4.4.md 4.4.17); the settings module init chain `0x503dae30` on the bodies where the rule does not find it
(H-STOREINIT, 4.6.md 4.6.8 to 4.6.10; with it the application's event ring, `docs/model-survey.md` finding 223); the
reference's mode-dependent defaults (`0x605e9198`); the store-init order (menu spec §12-§13, settings spec §4).

**Live view (M7).** CTRL3 bit 6 (A15): the live-view setup ORs it in (`0x501e04b7`) and the only read found is a debug
register dump, so every TH composite rests on A15, the assumption that it does not change the picture, which play adopts
under its bracket guard (`--a15 auto`, the default; vsc spec A15); needs a photo or code that acts on the bit. The CMM
image (knot interpolation, colour domain, the matrix stage, its place relative to the mixer; vsc spec §11.4) and YPYC
are outside the model. A6 for exact upscale and the vertical escape case. What CTRL2 = 1, CTRL3 = 8, VLFRM and SYNC1 bit
28 mean (the EVF's two fields are drawn, hle-gaps/4.2.md 4.2.14; HDMI's are not). Branch not reached: the TH API's
callback `0x50035afd` (vsc spec §10.2). Open: the rest of the camera's request (the mvr builders `0x50453c2e` /
`0x50453d88`; read for magnify and the peaking, 4.2.22); the live view's frames, which are S-SCENE's, also Live ND's
mean of them (4.2.20; `--lv-frames on` runs TAKE's sequencer without a picture, 4.2.18); how the scaler mixes C3D's
plane in the viewfinder (A-IMGARGB-2, 4.2.28); the movie standby's picture; DISPLAY cmd 32 reads the frame-rate index
from an empty camera-state store in the lab (vsc spec §10).

**Display gaps (M8).** Under control camapp 3 a display switch is the application's own output change
(`src/lab/play.mjs` native_switch, hle-gaps/4.3a.md 4.3.10); the lab's SWITCH (DISPLAY cmd 2 OPEN, H-RESEND, H-CONNECT)
is camapp 1's and 2's, so the other bodies'.

| Item | Where it stands | Blocker | Owner |
|---|---|---|---|
| PLANC `0xca` after TFT -> EVF | on the lab's empty store property 587 reads 0 and the switch takes the level table's entry 7, `0xca`; on the firmware's store it reads 1, and under camapp 3 the application's switch sends DISPLAY cmd 7 with the same entry: `0xca` again (X), drawn under A-EVFLEVEL-1 as the planes' brightness 101 / 128 (I) | where cmd 7's index comes from (?); what `0xca` does to the pixels needs A7 (hardware) | vsc spec §9.3; hle-gaps/4.3.md 4.3.29, 4.3.41 |
| Frame plane after a switch | located (D, X): the face-layer request `0x503e89ba` is posted only when its stored layer changes, and the lab's switch (131, the re-entry at panel 10) does not change it, so the EVF's frame-state byte stays 1; PLANC `0x1100` (bit 12, level 128) drawn under A19; MENU in and out sets the plane up natively. Under camapp 3 closed: the GUI's background draw runs natively and the shooting component posts the face request (hle-gaps/4.2.md 4.2.11) | camapp 1's and 2's switch alone; under camapp 3 the rec view's own IMG2 is black (4.2.11) | vsc spec §9.11, §9.12 |
| EVF menu dim (PLANC `0xb2`) | decoded (D, X): OlyHfwOpeBGrCtl's DISPLAY cmd 30 mode 2 sets OSD1-3 to level 89 (70 %) on E143, E146 and E147; under camapp 3 drawn by A-EVFLEVEL-1 as brightness 89 / 128 (I), refused by the compositor otherwise | what a level between 1 and 127 does to the pixels needs A7 (hardware) | vsc spec §9.12; hle-gaps/4.3.md 4.3.29 |
| Palette re-upload after a switch | under camapp 3 openDevice `0x50d83338` makes the request `0x503e52c7` natively (X, 2026-12-13, E143 `bin/session.mjs` `switch:eye=1`, `switch:eye=0`: one call of each per switch, d0 `0x10` / 1 and kind 32 / 1, the request from `0x50d83520`, openDevice returning to `0x50be9c49`); H-RESEND stands in for it in camapp 1 and 2 and in nav | `0x50ab4756`, `0x503e4bf5` | vsc spec §9.2 |
| Display update after a switch | play runs no H-UPDATE (the GUI's own repaint programs the new channel; the camapp 3 switch above made no call of `0x510bd84b`, X); nav's SWITCH still calls the GUI's re-display wrapper `0x510bd84b` (H-UPDATE, `src/lab/nav.mjs`); the OSD right-edge pad `0x501db6d5` copies column 799 into column 800 when its width word is 800 (X) | the camera's GUI message after a switch where no application runs (nav) | menu spec §13-§14 |
| Palette indices >= 128 (U16) | no v1.9 path uploads them | bit 7 is taken as a blink (A-OSDBLINK-1, hle-gaps/4.10.md 4.10.19); a photo or film of a low battery's sign would settle it | text spec U16 |
| Plane order, blend, PLANC scale | order fixed in v1.9 (cmd 6 rejects GPISetOsdOrder); PLANC = 128 - trans, 0 = not drawn (A7) | which plane is on top, the blend curve: hardware | vsc spec §7 A5, A7 |
| HDMI channel 0 | with `--hdmi on` a plug sets `0x62a3c8ec` = `0xF0` natively; on E143 (2026-11-08), E146 and E147 (2026-11-23, with A-HDMICAL and S-HDMIAUD, hle-gaps/4.9.md 4.9.2) CapIod's openDevice, DISPLAY cmd 45, the transmitter's open (PHY / PLL words, the SCDC write on the DISPLAY task under A-HDMIDDCW, hle-gaps/4.1.md 4.1.22, infoframe and packet words, the update with IRQ 239) and VSC channel 0 at 1080p59.94 run natively; `compose('hdmi')` composes the 1920 x 1080 window under A13. Under camapp 3 the transaction completes natively, setOutputType lays the GUI out for HDMI 1920 x 1080 (HDMI and the TFT open), the GUI's three planes are drawn on channel 0 (under A15) and the unplug returns to the TFT (E143, hle-gaps/4.9.md 4.9.3; S-PROP follows CapIod for the session, 4.1.23); the menu, playback, a shot and the live view compose on channel 0 (E143, E146, E147, 4.9.9), at 720p60, 1080p50, 480p60 and over DVI too (`hdmi:plug:SINK`, 4.9.12); a sink that refuses its EDID and the loss of one of its lines run natively (4.9.14), and so does the power-off from "No Connection", with the hot-plug pin's interrupt as a level (4.9.15); under camapp 1 the application's TRA 588 is S-OUTDEV's and the unplug runs to the disconnect report (A-HDMI-1) | the GUI on channel 0 under camapp 1 (S-OUTDEV's open: the application's notification and S-PROP's value there); the camera's own through request for HDMI (4.9.9); two fields (1080i) on channel 0 (4.9.12);  the palette set's three warnings `0x3700140c` at the second open (whether the camera logs them, ?); the open's 100 ms waits for the guard word `0x62a3541c` inside a display run (4.9.3); what a camera's factory calibration word 2164 holds (A-HDMICAL takes the blank store's -2 as calibrated) and AUD_MAIN's own work for the HDMI sound where it does not run (S-HDMIAUD) | vsc spec §10.10, hle-gaps/4.9.md 4.9 |
| IMG FMT != 0, YPYC; OSDFMT1/2 variants, RSZ3/5/6; A12 | never produced by v1.9 or no independent path in the lab | hardware | vsc spec §3, §7 |
| OSD sampling (A6), burst count (A18) | columns rounded half up from the edge pad, rows floor; A18 holds except widths that are a multiple of 128 (DMABN_SHORT) | hardware | vsc spec §7 A6, A18 |
| EVF layout (B2) | done with S-TAKEOVER and H-CONNECT at the start; everything from ConnectChangePlay down is native; the composite rests on A15 | whether the branch `0x510c4239..0x510c4282` runs on the camera; the normal-boot route to connect state 5; a photo of the EVF menu | menu spec §14 |

**Interrupts, timers, lab time (M9).** Play runs the labs' time mode by default (`src/lab/play.mjs` setdefault('time',
true): H-BOOTTIME, ELAPSE), nav and the menu labs with `--time` only.
- Clock moves the firmware does not own: inside display runs the stand-ins still move the clock themselves (the vsync
  wait's RUN_TO_FRAME, OlyTaSS as A10 ADVANCE) without servicing the timers, so periodic channels count overruns there
  and those ticks are lost (intc/timer spec §4's known limit, §6 "Not done yet"; ARCHITECTURE F27). Open: GUI's and the
  camera application's waits on the vsync flags, the touch task's loop as a task, and the OPEN from the lab task
  (H-DISPSEND; hle-gaps/4.1.md 4.1.20, 4.1.54). The Super Control Panel's Genifa clock ran about 0.945 ms per lab ms
  under the lab clock (menu spec §15); not re-measured on machine time.
- The instruction rate: A-INSNTIME's 2 ns an instruction is not measured, and the us clock reads the committed time
  (A-USLAB; intc/timer spec 3.1, §6), so how long a busy wait takes rests on it (FIDELITY 1.1).
- Genifa (kernel spec §9.5): the second blink list's filler, the queues `(0x60043272)` and `(0x600432a6)`, and a lab
  input that reaches `0x5005361d`'s callers.
- A-VEC, A-IAGR, A-TMR-1..5, A-INTC-ORDER; the meaning of udf12/13/21 (A-UNIT); TRAP, NMI, level 0; K-IPI and the boot
  barrier, which the cores the lab runs skip (K-BOOTSYNC1..3; intc/timer spec §5, cores spec §3.3, udf spec).
- The I2C map (H-SIOMAP): which of each body's accesses changed controller index with it (4.7.md 4.7.12).
- Stage zero's calls (4.6.md 4.6.20, 4.6.22): the serial channels' init, which could replace H-SIOMAP, and 0_k wait on
  their devices; open too, the null-pointer store to low RAM `0x42` under camapp 3.
- Store init in boot order: the default for EVF starts (H-STOREFIRST); TFT starts keep the store init after the OPEN,
  because a store-first TFT OPEN sets CTRL3 bit 6 before play's A15 bracket recorder exists.

**Inputs and display switching (M10, M10B).**
- Raw-bit producers. On every body group 0 comes from the SCPU's port registers through their IRQ (320 on the three;
  `docs/model-survey.md` finding 204). On the three, group 1 comes from its GIO pins, the A/D groups from the converter
  through UI_IN's own polls, and on E143 and E146 group 3 and group 1's expander bits from the IO expanders' own tasks
  over PER_SIO (H-IOEXPTASK, H-IOEXPPBH; hle-gaps/4.7.md 4.7.2, 4.7.30, 4.7.31, 4.7.43, 4.7.51, 4.7.60). S-KEYBITS keeps
  E147's other type-2 groups and the other bodies' groups but group 0. Open: the expander's configuration values
  (A-IOEXP-2); a battery holder, without which the grip's keys `0x2004..0x2006` are not wired; the producers of EVFSW
  and the eye sensor `0x2301`, and the E-M1X's lock lever `0x0202123d/e`, which starts at rest but has no control
  (4.7.49).
- UI_IN's init: the board byte that selects the bit-table variant is open (4.7.17, 4.7.23).
- Switch idle state: HDMI `0x0501` and `0x0400` both at 1 make the menu close paint the black panel 6 (X); what `0x0400`
  is (no EV name, playui `fw_0400`). The headphone and microphone jacks start empty (4.5.md 4.5.8); what the query
  answers on a body with a jack's reader and no code for it was not looked at.
- The encoder on the three (4.7.34, 4.7.41, 4.7.42, 4.7.50): open are A-ENC-1's counts per detent and the configuration
  words; the GUI message E134's vertical dials become; grip 2's dials on E139, not run. The other bodies: "Next stops".
- Touch: LONGPRESS has no producer in the firmware (4.7.70); how long the controller holds its INT (A-TPINT, 4.4.6) and
  its report rate are unknown (H-TOUCHGAP's 20 ms between samples keeps the driver's 5-slot gesture queue, which has no
  bound check, from faulting, X); E122, E139 and E134 keep S-TPINT (4.4.7), and S-TPINTWAIT stays everywhere.
- Fn-type buttons: PREVIEW and AFL (AF-ON) act on the scene's live view (4.7.70); one-touch WB measures the scene and
  stores the slot on E143, E146 and E147 (4.3.117), for movies not yet; AEL/AFL `0x120b` exists only in UI_IN variant 1,
  BKT has no key in the matrix. The other bodies' keys are controls named by their EVs (4.7.29, 4.7.38, 4.7.39); which
  physical button each is stays open.
- The custom modes' banks are read by a token and pinned over the dial and, on E143, the menu and the lever's off
  (4.7.65). The settings' backup and restore text runs too, also on E134, E139, E144 and E148 (4.7.67, 4.7.69). Open:
  E147's movie custom modes and the button function "Custom mode C1..C4"; the text's way to a PC or a phone.
- The multi-selector: the OM-3 has none (4.7.40); on E134 and E139 it moves the AF target, and E134's second one is held
  by the application's vertical lock at one place of the lock lever, which starts at rest (4.7.49).
- The display switch's trigger: under camapp 3 the chain from the eye-state setter `0x50050efd` to the sender
  `0x5105053c` and TRA 588 runs natively (4.3.10); the application's own changes, EVF Adjust and Monitor Adjust, are
  followed, under camapp 1 through S-TRAACK (open_output, 4.9.11). The eye sensor's own driver starts the chain, on E143
  and E146 from its pin (H-EYEPIN, 4.7.70), on E147, E144 and seven more from the chip it polls (S-EYEPROX, 4.7.72).
  Open: the E118 family's driver (S-EYEWORD) and EVFSW's chain (EV_PRESS_EVFSW, no key bit found); under camapp 1
  H-CONNECT stands in for the sender, and S-OUTDISP still answers at an EVF start, but on E143, E146, E147 and the ten
  bodies that fix their output at MENU, and at the positions that refuse the EVF (4.7.32, 4.9.13, finding 180).
- The Super Control Panel's variants (`refs/settings.mjs` group): SCN is not walked (it needs setting 277 = 0, whose
  writer is the ART / SCN selection screen); when the application's TFT flag flips, and each cell's value -> image /
  string mapping, are open.
- CPU 2's part on the other bodies: S-CPU2 serves the one allow-listed post (the level data read 0) and refuses the swap
  path `0x50aaad0e`; S-MODACK draws the histogram with the task's own code, on the GUI's time (4.2.15).
- Level Adjust -> Adjust changes the store but not the gauge: the correction's gate needs factory calibration data
  (store F), which the lab does not have (4.7.3).
- H-LVSTATE stands for the blank store's first state: whether a reset camera at the monitor's normal position shows the
  Super Control Panel or the live view needs the camera (4.7.35, 4.7.46). The touch controller's reads are S-TPREG's
  model, and the start-screen logo is not modelled (input spec §9).

**The player's hosts (M10).**
- The page changes the start options (HDMI port, orientation, kept settings and card, a new card's size, a patch, camapp
  3 on the 13 bodies it is a choice on) with a restart, on node through `POST /api/start`; the scene's subjects and its
  metering, the flash, the card's lock switch, the HDMI sink, a position and the settings' text have controls at run
  time (`emu/README.md`). Since 2026-12-28 the battery, a charger, the scene's noise and hot pixels, the sinks 1080i60
  and noddc have one too, and so have `--loader native`, `--wifi native`, `--lv-frames on` and `--c3d model` (on node).
  Open: no control for `--af native` (4.4.25), `--mvr` (4.3.115), `--dsp model` (4.6.41), `--speaker-drc on` (4.5.10)
  and the light's colour (4.3.117); a list read while the firmware writes can show a file as it was before (the card out
  of the slot is the settled view).
- Host memory probe (`OM_HOST_MEM`, `test/test_memprobe.mjs`): the two causes of the lab worker's heap growth are fixed;
  the 455 s session that showed it is not re-measured.
- Ungated timing paths: `test/test_pacing.mjs` and `test/test_latency.mjs` gate the queue wait, the re-anchor, the
  `--idle wall` cadence and the message latencies. Open: the firmware's slice in flight under `--idle wall`; the pacing
  logic is checked under a frozen clock (`pace-wall`), and the checks mask the remaining wall-clock figures.

**Exposure.** The plan runs at the application's start, after each input on the shooting screen and, where the light
changes between inputs, at most every 250 ms as on the camera (S-AELOOP, hle-gaps/4.3.md 4.3.110); EXP_MOVIE's own loop
does not run. The AE result comes by the firmware's writer, and `scene:meter=frame` gives the metering modes their own
numbers (S-METER, hle-gaps/4.3.md 4.3.88, `docs/model-survey.md` finding 201), at movie on the movie's grid and with the
spot at the AF target (4.3.95; the other 16 by finding 222, where S1's hold is an assumption, A-AELOCKOLD). On the three
the live view and a movie go to a new exposure by the firmware's own filter (S-AESMOOTH, 4.3.116), and the AEL key holds
it. Open: the filter and the AEL/AFL setting and key on the other 16; the Digital Tele-converter's window; the AE units
at `0x9b380000`. One lens at a time, the 12-40 or the lens asked for (`src/lab/lenses.mjs`, 4.4.md 4.4.12), at the zoom
step nearest the scene's focal length.

**Shooting modes (the three).** These write their files (hle-gaps/4.3.md 4.3.70 to 4.3.73, 4.3.76, 4.3.78 to 4.3.80,
4.3.87, 4.3.89, 4.3.97, 4.3.100 to 4.3.109, 4.3.118 to 4.3.121, 4.3.123; 4.4.md 4.4.15, 4.4.20; 4.6.md 4.6.29; 4.7.md
4.7.56; 4.8.md 4.8.51): single shots; the WB, ISO, AE and ART brackets; HDR bracketing, HDR1 and HDR2 (the merged pixels
the lab's), these two and the ART bracket at RAW + JPEG too; Multiple Exposure, its sum REC's own, with Overlay over a
RAW file too (4.8.60); the mechanical and silent sequentials, SH1 and SH2; Pro Capture (39, SH1, SH2); Focus BKT, each
frame at its own distance, and Focus Stacking's file of them, merged by the image library (4.3.123); Live ND, one file
of its frames' mean (S-NDSUM); Live GND on E146 and E147, one file of its frames behind the filter (S-GNDSUM); High Res
Shot on a tripod and handheld at every quality, on one card or two (4.3.118), the composition the lab's (S-HIRESCOMP,
S-HANDCOMP); B, LIVE TIME and LIVE COMP (S-LIVEEXP, S-LIVECOMP), with Noise Reduction's dark frames; and Interval
Shooting. A drive of Pro Capture is chosen with the Drive button or a menu opened and closed, since its setting written
alone leaves the application on its base sequence. Open, each but the last ending the session by name:
- High Res Shot at RAW alone on two cards at once (4.3.118).
- Live GND with dark frames, after a long exposure (4.3.106).
- What the dark subtraction does with its three levels (A-IMGRAW-2, 4.3.108); nothing stops for it.

**Shooting modes of the other 16 bodies.** S-RELSEQ's release follows the rec view's time, the self timer, BULB and the
touch shutter (4.3.83, 4.3.84). A sequential drive and an AE bracket take their pictures (`docs/model-survey.md` finding
185), and so does a WB or ISO bracket (findings 177, 186, 196). An HDR bracketing takes its files on the nine bodies
that have one, and Focus BKT on E144 and E148 (finding 207), and with `OM_EMU_LENS=native` on E139, E134, E125, E137,
E140 and E142 (finding 220). Pro Capture takes its pictures on the nine bodies that have it, the pre-shutter frames
among them (finding 209). LIVE TIME and LIVE COMP show their picture as it grows and give their file (findings 208,
217). HDR1 and HDR2 give one file of their four frames, Multiple Exposure one of its frames, and the ART bracket a file
a mode, on the bodies whose application takes the setting (finding 219; E129, E132 and E145 have the ART bracket alone).
High Res Shot on a tripod writes its JPEG on E125, E134, E137, E139, E144 and E148 (finding 218); its handheld form,
which needs a second processor's merge, and E118's and E122's end the session by name, and so do the FL bracket, Focus
Stacking and Focus BKT with S-LENS. Under control camapp 3, an option, all 16 take a single picture, the self timers
(the custom one of E118, E120 and E122 only with its setting 678 at 0), a sequential with either shutter, an AE (AP's
too), WB or ISO bracket and an HDR bracketing without S-RELSEQ, and where the body has them Pro Capture, BULB, LIVE
TIME, HDR1, HDR2, Multiple Exposure, the ART bracket and Focus BKT (findings 192, 198, 199, 207, 210, 214 to 216, 219,
220). There High Res Shot, Focus Stacking and the FL bracket stop by name, LIVE COMP does after its first frame (finding
214), E120's HDR1 does, and so does an AE bracket made by the settings alone in a sequential drive on E130, E133, E140,
E142, E145, E129 and E132. Next: LIVE COMP's merge and High Res Shot under control camapp 3.

**Movies.** REC writes a .MOV of the lab's frames (S-MOVFRAMES, S-MOVFILE; 4.3.81, 4.3.82; the 16 older bodies
`docs/model-survey.md` finding 203, their sound finding 205). On the three its counters and time left are the firmware's
(4.3.52, 4.3.65), E147's S&Q is at the recorded rate (4.3.64), and Play Movie plays the lab's own movies with pause,
steps, search and volume (S-VDEC, 4.8.md 4.8.57, 4.8.58); on the 16 too (S-MOVPLAY, finding 206, 4.8.61). On the three
Movie Edit takes a still and trims (H-MOVESTART, 4.8.59). With `--mvr native` the movie recorder of CPU 2 goes through
one recording and the next, with a stand-in for the AV middleware (4.3.90, 4.3.112); its frames come from TAKE_MOV
itself with `--lv-frames on` (4.2.md 4.2.23). With `--mvr avm` the AV middleware runs too and the firmware writes the
recording's file and its sound itself; only the encoder unit is the lab's (S-VENC), so its pictures are grey (4.3.115).
High speed, S&Q, OM-Log and HLG movies end too, H.265 is refused there, and Interval Shooting makes its time-lapse movie
in every session (4.8.md 4.8.62). Open: the encoder's own pictures; by default the recorder's own sound, for which
S-MOVFILE takes the port's receive side or, where that does not run, the sound input (4.5.8), as on the 16 older bodies
(finding 205); movies other than the lab's own, which stop by name in the decoder (4.8.57); the memo on the other 11
bodies and its playback on E134, E137, E139, E144 and E148 (4.5.7, 4.5.11), a comparison of the speaker's DRC with a
camera (4.5.10).

**Verifying modified firmware.** What the lab cannot check of a patched build, with its owner
(`analysis/caduceus-om3/README.md` section 4.4 lists them for the downstream user, section 7 ranks the follow-ups):
- Looks on pixels and the capture path below the EXIF fill: development and encode are stand-ins (S-IMGPRO, S-JPEGENC,
  whose file has all the scene's detail since 4.3.113; the still programs are register-level storage, hle-gaps/4.3.md
  4.3.20, 4.3.23, 4.3.92), and the shot's RAW frame is the lab's (S-RAWFRAME, 4.3.17; in a RAW file the scene,
  S-ORFSCENE, 4.3.114). What runs natively below S2 is pinned (4.3.12), and a film's values are checked where the camera
  takes them (`test_looks`, `test_lookhooks`, `test_lookcode`, `test_stages`). Grainy Film finishes S2 on the three from
  the default NAND extract (4.8.md 4.8.43); a Caduceus film with Grain did with the whole NAND and has not been run on
  the extract; both with the texture program stood in (S-PIPETEX; no pixel computed; 4.3.49). A Grainy Film shot after
  another shot completes when the mode is changed by the camera's own keys (4.3.66); a raw settings write skips REC's
  pool decision, and the shot then ends in an error naming MM's request (4.3.54).
- The shot record's fills are TAKE's own but for two of E147's (63153 and 63281), which are not written; the file's
  preview stream and tag 0x331's block are open (4.3.58).
- Calls: the call op runs on the board's whole map, so a callee's store through a null pointer lands in the lab's low
  RAM and returns (pinned in `test_slice`); a strict slice in which every access outside a declared job faults would
  need a region list for `createMachine` or a second call loop on `core/` (`analysis/olyom-isp-bench/README.md` section
  4). A move of the bus window does not work inside a call: the mapper's own flush is an unlisted caller outside a High
  Res Shot's file; `0x9810004c`, its next read, is held (A-BUSWIN-1, hle-gaps/4.3.md 4.3.97); a buffer in the window's
  present segment works on the E143 family, whose DRAM backs the cached view (`docs/om1-vsc-spec.md`, the bus window's
  rows; `analysis/caduceus-om3/README.md` 4.6).
- Timing, cache and watchdog effects (FIDELITY 1, 4.1, 7.21), and component 2's frames (not loaded).
- The boot's load order (FIDELITY 7.18). S-SECLOADED sets the sections' copied mask by default; `--loader native` (the
  three; hle-gaps/4.6.md 4.6.34) has USTART_L2 load the ten sections through the serial NOR flash's DMA, post the steps
  and write the words itself. CPU 0's start runs beside them, and a patch that runs in a section before its load is
  refused (4.6.38). Open: the storage's bring-up beside sections 5 to 7, and the flash's rate. The stage word goes to
  `0x3ff` in the camera's order with a native CPU 1 (4.6.17, 4.6.21, 4.6.27); without one S-STAGE9 sets bit 8 early.
- The extent of the boot stage before the main block's (what loads the head below `0x60030000`) is not read, so the
  ranges not shown loaded are guarded as unloaded with a `?` (FIDELITY 4.8); a camera probe of E147's
  `0x60129000..0x60134000` would settle the class.
- Waits: the camera application's stand-ins deliver at a Player input's end (FIDELITY 1.5), so waits and settles run in
  50 ms slices, which a replay repeats (hle-gaps/4.9.md 4.9.6). Open: single inputs up to 33 us late in a wall-paced
  session's replay.
- E147's still / movie switch (4.1.md 4.1.46, 4.1.47): no session reaches the start's one condition for keeping the
  stored value, a card write still running. The rest's end condition after a touch is the lab's (H-CHAINREST, FIDELITY
  1.6).

## Open unknowns and assumptions

Each listed once; the owner document has the evidence.

| Subsystem | Open items | Owner |
|---|---|---|
| CPU core and ISA | core variant unconfirmed (AM32-only `FE 80-82`, LIR byte order); DIV by zero or overflow results; reserved PSW bits; flags left undefined by a producer; the PSW write delay, whose scan cannot see indirect callers built at run time; misaligned values written to SP; TRAP, `F0 C0`, `F0 FF`, `break`, the `F7` page; interrupt acceptance: A-ACCEPT, A-ENTRY, A-RTI-WINDOW, A-VEC, A-IAGR, NMI and level 0 | ISA spec §2.4, §8, §11 |
| UDF unit | `udf07`'s search order (BSCH per the manual, udf spec row 14); `udf12` / `13` / `20` / `21` implemented as a round trip of unit state (A-UNIT), their meaning ?; whether `udf00` imm, `udf01`, `udfu01` write HI (A-HI: unobservable); the unit's flag behaviour (E145's compass library reads Z after a `udf00` as the product's) | udf spec §1, §2, §2a |
| Interrupt controller | A-IPI: `+0x808` ORs and reads the inter-CPU pending bits, `+0x80c` clears (OR versus overwrite unobservable); the native CPUs 1..3 take their own banks' requests (H-CPU2GATE, `src/dev/intc.mjs`; hle-gaps/4.6.md 4.6.1, 4.6.14) | intc/timer spec §2, §5 |
| Memory map | 256 KiB of low RAM is a lab assumption; the OE header at `0x60021000` is zero in the lab; the bus space and the `0xb8000000` window are modelled as A16 / A17 (the physical backing of the live-view bank ranges ?, `0x9810004c` held, its effect ? (A-BUSWIN-1)); the camera's use of the lab region `0x62021000..0x62321000`; bank `0x5f` read as a bus address (I); ROM past the image is zero-filled | cores spec §2, §3.4, §6; FIDELITY 4.1-4.3; vsc spec §9 |
| Panel-side stand-ins | lab-stub reads of never-written addresses return 0 (`STUB_UNWRITTEN`: 25 TFT and 16 EVF entries in `check_display_notes.txt`), including `0x99800004`, which drives the OSD2 / OSD3 HDLY; the five stub presets are only the firmware poll loops' exit values | vsc spec A13, §9; FIDELITY 4.2, 7.4 |
| RTOS and text stand-ins | kernel-less labs only on request (`--kernel none`); kcb+56's meaning; task 16's caller (H-DEFER); `get_tid` returns the DISPLAY task in the lab's display runs (S-DISPQ's, with `OM_EMU_DISPLAY=lab`; by default the DISPLAY task is a kernel task, K-DISPTASK); synchronous message delivery; OlyTaSS's unit is ms (A10); S-RES copies resources with no resource task or flash; H-SWITCH replaces the untraced camera sequence after a language change (U7) | kernel spec §8, §9; text spec §3, §7, U7, U11; FIDELITY 7.3 |
| Inputs | the raw-bit producers; the UI_IN board variant; what group-4 `0x0400` is; the E118 family's eye driver, the real counts of the chip the polling drivers read (S-EYEPROX), and EVFSW's chain to the display-switch sender `0x5105053c` (the rest of the chain is native under camapp 3); A-USLAB (one count = 1 us of lab time from the reset, at least one per CPU read); A-TPMASK-1: the TFT gesture mask after a switch, the GUI's 0x11f1 or the touch start's 0x1f1 written after it (hle-gaps 4.4.4) | input spec; intc/timer spec §3.1, §5 |
| Menu | the paint pass's FILL colours; the queue-10 send dropped in the menu and nav labs (S-SEND; in play PWR_MAIN takes it, H-PWRSEND) and its effect; the rows' UP / DOWN wrap; B2's two inputs (S-TAKEOVER, H-CONNECT) and the normal-boot route behind them; the "Setup Menu" title list `0x6153a7ac` and its user | menu spec §10, §12, §13, §14 |
| Settings store and SCPU | SCPU command semantics, reg-0 bits other than the signature, the TX / RX block, the SCPU task's replies, the clock tick (A-SCPU-1/2), the alarm channels' phase (A-SCPU-5) and their use in standby and on the other bodies (hle-gaps/4.7.md 4.7.56); flash contents and controller; the module init chain `0x503dae30` on the bodies where the rule does not find it (H-STOREINIT; hle-gaps/4.6.md 4.6.9), and with it the application's event ring, which drops what comes while the application is busy (`docs/model-survey.md` finding 223; E145 holds the chain at `0x50298144` in another form); mode-dependent defaults in the reference; whether the camera's start reads the mode dial; the store-init order; which menu rows write the display kinds `0xe831` / `0x4671` / `0xd7f9` / `0x8279` | settings spec §3-§7 |
| OSD engine | LUT index-0 transparency (U1; the lab can run either hypothesis, menu pages differ by 0-20 pixels); status bit 1; COPY order on overlap; opcodes `0x41` / `0x60` (not executed, FIDELITY 5.3); bitmap formats `0x01`, `0x05..0x07` and header bits 2/3; clipping; scaling; hardware trigger `0x30`; buffer kind -> palette choice; LUT slots past 128; the bitmap header width (the firmware reads 10 bits, but 13 resources wider than 1024 match only a 12-bit read); the engine finishes inside the CPU store that starts it (FIDELITY 1.3) | vsc spec §7; text spec U1; FIDELITY 1.3, 5.3 |
| VSC | A1-A19 (A15: CTRL3 bit 6, adopted by play under the bracket guard; A18 the SPOS start); A-EVFLEVEL-1 (an EVF OSD level below 128 as brightness, camapp 3); A-IMGLEVEL-1 (IMG2 at a level below 128 blended over the planes below it, camapp 3); A-IMGARGB-1 (C3D's plane: byte order, blend); A-IMGARGB-2 (that plane scaled: two taps on each stored byte); A-EVFFIELDS-1 (each field every other row); A-HILIGHT-1 and A-HILIGHT-2 (the highlight unit off leaves the picture; on, what it compares, replaces and how its blink starts); A-EVFLEVEL-2 and A-HILIGHT-3 (the same two on VSC kinds 2 and 3, survey finding 181); A-AFPLANE-2 (the AF frame's plane on kind 2, camapp 3); the meaning of `+0xD00..+0xD1C` (face path); the CMM image; register reset values; INTST1 bit 1's source; OSDFMT1/2 values and the field-to-plane map; BC registers; the physical meaning of the output selectors; channel 2 tables at `+0x5C00`; channel 0's IMGDMASPOS reset value | vsc spec §1-§5, §7, §10, §11 |
| Display flow | the M8 follow-ups above; the camera's live-view requests (the mvr builders); the stand-ins that move the clock inside display runs, where timer ticks are lost as overruns; nav and the menu labs run the timers only with `--time` (H-TIMER otherwise) | vsc spec §9, §10.10; intc/timer spec §4, §6 |
| Text and resources | U4-U6, U9, U10, U13, U14, U16, U17 for widgets other than the menu's; U2 / U8 answered for the Setup tab only; whether the camera can hit the DrawText skip-count issue behind H-STACK | text spec §9, §10 |
| ND128 | the DSP side of the still composite: E143's frame list holds 64 frames (E146's 128), so the candidate's 128 do not fit; the playback display of the stop value; a camera's install (E143's own validation accepts the file in the lab); other readers of the ND parameter still see 6 | `analysis/nd128/README.md` "The ND info consumer behind 0x553f48" |

## SCPU track: from S-SCPUDEV to the sub-CPU's own firmware

`blk0e560000` is a Cortex-M4F image for an STM32L4-class part, loaded at `0x08000000` (E143 and E146 byte-identical,
E147 its own build; E139 and E134 carry other SCPU lineages; `docs/om1-scpu-spec.md`). The MN link is SPI2 slave plus
three pins. The sub-CPU handles batteries, charging, USB PD, the RTC and backup words; keys and the accelerometer are
not on it.

| Step | Content | Status |
|---|---|---|
| 1 | the open link items statically | done (scpu spec 3.4); left: the fields' meanings of the battery, power-manager and USB PD messages |
| 2 | S-SCPUDEV: a transport-level SCPU device at PER_SIO channel 2 and pins 102 / 103 / 107, with PER_SCPU native | done on E143, E146, E147, E139 and E134 (the last two answered as E143's, I; hle-gaps/4.7.md 4.7.1, scpu spec 8) |
| 3 | a Thumb-2 instruction census of the image | done: `bin/m4census.mjs`, 43,049 instructions in 176 encodings, the decoder equal to objdump on all of them (scpu spec 8) |
| 4 | a pure-JS Cortex-M4 core | done: `src/core/m4/`, against QEMU 11.1.2 `mps2-an386` on 144,647 generated cases with no difference (`tools/m4-oracle/`, 2,191 recorded vectors in `test-pure`), with a decode-cache tier checked in lockstep (`test/test_m4.mjs`) |
| 5 | the STM32L4 system block and the must-behave peripherals | done: `src/core/m4/periph/`; the image prints "SUB> " and its tasks run, sleep and wake (`bin/scpu.mjs`, `test/test_stm32l4.mjs`; scpu spec 8) |
| 6 | the SCPU core behind step 2's seam | done, opt-in with `OM_EMU_SCPU=native` on E143, E146 and E147 (`src/lab/scpum4.mjs`, A-SCPUM4-1..3, S-SCPUBOARD): the start's frame log, transfers and pins equal S-SCPUDEV's (`test/test_scpum4.mjs`) |
| 7 | battery, charger and PD device models only where the firmware's own errors demand them | the power manager's start, later inits and power-off run against both sub-CPUs (hle-gaps/4.7.md 4.7.4, 4.7.6, 4.7.16, 4.7.19, 4.7.45); S-BATTERY gives a pack's level (4.7.62). As options the pack runs down (`--battery`) and a USB PD adapter gives the camera its power (4.10.19). Open: the pack's date and serial number (0), the PD controller itself (4.10.19), who sends the battery message's channel id 1 (4.7.45), and the devices on the sub-CPU's I2C buses (the charger at I2C1 `0x09` NACKs) |

Next: the wake from the other sleep states (4.7.62 Open), and a device model only when an SCPU behaviour the MN side
shows cannot be written from its code.

## Subject-detection track

The OM-1's subject networks run on a dedicated engine, DML at `0x9c180000` (IRQ 285), programmed by CPU 3's MDET_DL
code; the five per-kind models are resource `0x800f` of the large-data block (unchanged on E146 / E147, which add
HUMAN); PDT / TRC (`0x9be00000`) track, and E143's face engines detect faces (`docs/om1-subject-spec.md`). The network's
form is in the engine's registers and `--dml net` runs it (4.6.md 4.6.42); its rounding cannot be checked without an
OM-1.

| Step | Content | Status |
|---|---|---|
| A | scene-derived subject frames in MDET's frame table when the setting (id 1682, `MODE_SUBJECT_DETECT`) names a kind | done (spec 5.1), replaced by C |
| B | MDET's results at the AF module, which then asks for the tracking frame (UP_LOCKON) itself | the tracking frame is done in C-AF + TR with `--lv-frames on`, from mvr's own post (hle-gaps/4.4.md 4.4.23), and MDET's result at the AF module for S1 (4.4.24); the AF at the tracked place is left (4.4.19) |
| C | MDET natively on CPU 3 with S-DML, a register-level engine model whose output heads decode to the scene's boxes | done on E143, E146 and E147 for detection: MDET's stabilisation and combination, LAF's candidate under the AF target, and DISP_FRAME's frames for several subjects and their parts (spec 5.3 to 5.8; 4.6.md 4.6.13, 4.6.31, with HUMAN on E146 and E147). While detection is on LAF's chase cycle runs on PDT / TRC and the camera draws its main-subject frame (4.2.md 4.2.21). TRC's and EMS1's results for LAF come from the scene (4.4.md 4.4.23). Left: the part record (U9) |
| D | a reproduced DML network | done as the option `--dml net` and, for the user's own picture, `auto` (4.6.md 4.6.42); left: the pages, and a camera's records to check against |

Open beside them: the detection inside the face engines, whose results are the scene's person (4.6.md 4.6.37); when TAKE
clears the subject-frame bit (U10; TAKE's message at a change of tracking status is a lead); under control camapp 1 the
EVF composite without the frame plane after a display switch (spec 5.6; vsc spec section 9 items 11 and 12).

## Longer term: full-boot LLE

Booting the image from reset needs the real processor variant, the boot entry, the full memory map and the peripheral
protocols. What the repository shows about the cores: a core id read from `0x8050` (879 `mov` and 11 `movhu` sites,
never written), ISC hardware semaphores at `0x97000000`, CPU 0 alone running the reset head and CPUs 1..3 with their
own boot paths (`docs/om1-cores-spec.md` §2, §3, §6.1). What runs before the main block (a boot stage, which block
loads first) is unknown.

Approach: start at the main block's reset path, let each unmapped MMIO access fault (fault 2), and add a stub or model
for that device only with code evidence, as for the panel-side stub (`docs/om1-vsc-spec.md` §9). Two clusters of
constants need care (hle-gaps/9.md §9 items 5, 6): most of `0x9a000000`'s are AVFW return codes, but the boot also
programs an address-decode error monitor there (hle-gaps/4.6.md 4.6.3); `0x9c700000`, the LLF bus arbiter's and the DRAM
bus measurement's block, is not only debug code's: the boot's stage 0_k writes it (`0x50031f1d`, D) and the sensor's
power-on 626 of its registers (X), so a native power-on needs a register file there. The interrupts, the timer block,
the lab clock, acceptance anywhere, the other cores' boot paths and the section loads from the serial NOR flash
(`--loader native`, hle-gaps/4.6.md 4.6.34) exist; `bin/boot.mjs` (hle-gaps/4.6.md 4.6.40, E143) boots from the reset
vector to TAKE's through request with all of these native. What is missing is the front end's frames (the picture is
black), the lever's fast start, the other bodies, and sessions that start from a boot.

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
| Caduceus for OM-3 (androidfanman/caduceus-om3: films, a colour editor, Button Function and Creative Dial on E147) | third party, camera-tested by its author (their report). Every release from v0.16 on runs in the E147 lab as published, with no memory write, against pinned digests and observations (`emu/test/test_caduceus.mjs` with `OM_CADUCEUS`, X), under `--strict` too (`test/fixtures/caduceus-strict.json`); its guide pictures draw, a film's values are checked below the pixels (`test_looks`, `test_lookhooks`), its still set-up hook runs at S2 (`test_stillsetup`), its Grain route and halation pass are checked by calls (`test_lookcode`), and a built `.BIN` is taken as `--main` | looks on pixels wait for the image library's run (the note's section 4.6); then section 7: E147's remaining key differences, a camera's development job (hle-gaps/8.md §8) | `analysis/caduceus-om3/README.md` |
| Staged section availability for patched code (`--sec-ready`, recommendation 1a of the 2026-11-22 survey of six firmware-mod projects) | on every body but E118, E120 and E122, off by default: a static section-order pass from each hook (branches into a later load tier with no SEC_READY / copied-mask / stage-test gate on the path) and a run-time watch of patched instructions run while their section's stage bit is clear, both in the patch audit (`src/lab/secready.mjs`, `emu/test/test_secready.mjs`; FIDELITY 7.20). On caduceus-om3's releases it finds their gates (25 of 42 crossings in v0.40.2) and lists the rest; v0.40.3-beta2, which boot-looped, adds one section-6 hook's jump into section 8 that beta3 drops (X; the cause of the loop is not shown) | the run-time watch reads the lab's own stage word, so it sees early runs only in the lab's start (before S-BOOTSTAGE) and in sections 8 to 10: with `--loader native` CPU 0's start runs beside the loads, and code in a section not loaded yet is refused (hle-gaps/4.6.md 4.6.38). Pin the static pass's output per caduceus-om3 release once their crop build or a public bad build exists (recommendation 3) | FIDELITY 7.18, 7.20; `docs/hle-gaps/4.6.md` 4.6.4 |
| Strict mode for patched firmware (recommendation 1(b) of the 2026-11-22 survey of firmware-mod projects) | done on all 19 bodies: `--strict on` lists per site the misaligned accesses, the stores into the main block's span, the loads of a preload row's source after its boot copy, the stores into the patch's own loaded range and, in the loaded-ranges mode, the loads of what the boot does not load; `--strict cache` adds the data cache's coherence errors. Since 2026-12-24 also interrupts held off for 1 ms or more, an instruction stored over a cache line's end, a range invalidate the kernel's service would refuse and a kind table changed while its mode draws, from an OM-5 II's restarts (`emu/test/test_strict_ops.mjs`). Stock sites are allowed by rules (`src/fw/strict-allow.mjs`). caduceus-ep7's camera failures report and their fixes do not (`emu/test/test_strict.mjs`; `emu/FIDELITY-NOTES.md` 7.21) | `init-read` on the E143 family needs a boot copy of image data the lab reads (none known there) | `emu/src/lab/strict.mjs` |
| Caduceus E-P7 (cakelesscoder/caduceus-ep7: films, a look editor, XPan frames and more on E142; the project caduceus-om3 is ported from) | third party, Apache-2.0; its stock is the E142 1.1 `.BIN` om-emu pins, and its release `edits.json` is read by `--patch` as published (`emu/test/test_ep7edits.mjs`, the release pinned by sha256 outside the repo). v0.34a reaches the shooting screen, S1 and the menu with no memory write and no new strict site (X). Its minimum-shutter AE-record edit `0x604279c9` moves P's program from 1/250 F5.6 to 1/500 F4.0, because the lab's blank camera holds 2048 in setting 1147 (X; FIDELITY-NOTES 7.22) | their card files on the card and the half press; the misaligned read at `0x601e356c` as a lab case; earlier releases pinned | `emu/FIDELITY-NOTES.md` 7.22, 7.23; `emu/README.md` "Patch overlays" |
| E-M1 III Mod Builder (dfeldt91-blip/E-M1-Miii: about 21 mods for E139 1.6, the release the lab runs; no LICENSE, so format and facts only) | third party, camera-tested by its author only. Its `builder/mods.json` runs as `--patch mods.json#id,...` (`src/fw/patch.mjs`), each mod anchored by its `stock_sha256`: all 15 mods of `mod-builder-1.19` with edits and no generator match E139 as the lab runs it, and `stack_any_lens` and `scp_menu` boot to live view with their bytes at run time (X, `emu/test/test_mods.mjs`) | the six generated mods (frames, looks, owner text, curves, XPAN icons: Python at build time) are refused; their camera-observed crashes (test 1.727, the Shade blank on restart) as lab cases; their restriction rule table `0x604920dc` (their FINDINGS.md) mapped to E143 | `emu/README.md` Patch overlays; `emu/FIDELITY-NOTES.md` 7.16 |
| Field-failure corpus (camera failures of patched firmware as lab regressions) | `emu/test/test_fieldfail.mjs` runs each case's bad and fixed build on one scenario and requires the bad one caught and the fixed one passing, or names the case as an expected failure. Caught: caduceus-ep7's test 7a and #48 by `--strict`, caduceus-om3's #97 by the branch it marks as its failure's (`marked-code`) and its v0.40.3-beta2 by `--loader native` (FIDELITY 7.23, 8.3) | the card's mount beside the loads (`staged-storage`, for crop round 7, whose bad build still has to be built from source). E-P7's grain s1 and E-M1 III test 1.727 were flashed but never published, so those two cases stay blocked | `emu/FIDELITY-NOTES.md` 8.3 |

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
Thai menu settles it, text spec U1), how strings with icon codes show (U6), whether indices >= 128 blink (U16), plane
order and blend (A5, A7), the EVF menu in its EVF layout (a photo through the viewfinder next to `check_nav` N7's
composite, B2), the IMG edge rule (A6), what CTRL3 bit 6 of the live-view setup does (A15), the EVF image after the
post-mix stages (A14), which palette a buffer kind uses (vsc spec §7), `udf07`'s order (udf spec row 14), and whether a
camera installs and starts a modified image. Photos of the rear screen from an OM-1 on v1.9 need no flashing and would
also be the external reference for the menu: the Setup pages where U1 hypotheses A and B differ (`check_menu_notes.txt`)
would settle U1, given a camera reset to its defaults (which leaves the language and the date, hle-gaps/4.7.md 4.7.46,
so it is not the lab's store) or set to a seed. [owner-evidence.md](owner-evidence.md) says to a camera's owner which
pictures and numbers help, and what not to send. For the blocks below the camera application, hle-gaps/8.md §8 lists the
captures and files that would unblock each, a debug-UART console log first.
