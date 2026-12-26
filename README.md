# OM-Emu

OM-Emu is a lab, written in JavaScript, that runs Olympus / OM System camera firmware outside the camera. It emulates
the MN10300 (AM33) CPU these bodies use and the devices the firmware's user interface depends on (interrupt
controller, timers, the OSD engine, the VSC display compositor, the SCPU interface), then runs the firmware's own
uITRON kernel, GUI and camera application natively. Where a part of the camera is not modelled, a named stand-in
takes its place (S-SCENE for the image sensor, S-CARD for the memory card, and so on), and the player's status lists
the ones in use. Its reference body is the OM-1 with firmware v1.9 (code E143); other bodies run through ports
that translate the lab's E143 addresses into their own builds.

It is not a full-system emulator. The firmware does not boot from reset: the lab runs the kernel's own initialisation
with a few boot steps stood in, then drives the start of the display, the GUI and the camera application from a harness
task of its own. The image sensor, the autofocus's scan and the arithmetic of the image pipeline are not modelled; on
the OM-1, OM-1 Mark II and OM-3 the firmware's own shooting tasks run over stand-ins for them, and on the other bodies a
stand-in produces what those tasks would. No firmware is included in this repository: you download it from the vendor
yourself (see "Quick start").

**Try it in your browser: [flatpanda.github.io/om-emu](https://flatpanda.github.io/om-emu/).** The player runs there
in a Web Worker, from static files. You give it the camera's `.BIN` (the page shows a one-line command that downloads
it from OM System's servers); the browser reads it locally and nothing is uploaded.

![The OM-3 firmware's Setup menu, page 1, on the emulated TFT](docs/img/om3-setup-menu.png)

*The OM-3 (E147, firmware v1.1) in the player (`node emu/bin/play.mjs --model E147`) after one press of MENU: the
Setup menu's first page, drawn by the firmware's own GUI on the emulated TFT.*

## What works today

On the OM-1 (E143), in the interactive player in your browser: the power-on start to the shooting screen, the menus and
the Super Control Panel, S1 / S2 and REC with a synthetic scene on the live view, playback of the pictures on the card,
the TFT and the EVF, and the AF beep at a half press, played by the firmware's own sound driver (the sound itself is a
lab-made one: the camera's own sounds are not in any update). REC leaves a .MOV on the card, with one held picture, and
a RAW picture a compressed .ORF of a synthetic frame. The player can also put your own pictures on the card or in front
of the lens. S1, S2 and REC run through the firmware's own shooting tasks (TAKE) and its AF library, with what the
picture would decide (the AF's scan, the exposure's per-frame work) and the capture itself still stood in. The
sequential drives, the brackets, HDR, Multiple Exposure, Pro Capture and Focus BKT take their pictures so; High Res Shot
and Focus Stacking stop at their merge and Live ND at its first request ([docs/ROADMAP.md](docs/ROADMAP.md), "Shooting
modes"). Scripted menu sessions (`emu/bin/nav.mjs`) and a debug API (`emu/bin/debug.mjs`: registers, memory,
breakpoints, traces, calls of firmware functions) drive the same machine without the page. The player and both tools can
run the firmware with a patch overlay (`--patch FILE`: byte patches checked against the stock blocks and applied in
memory, never written; the player's status then shows a patched line), as [emu/README.md](emu/README.md) "Patch
overlays" describes.

Modified firmware can be checked in the lab before it goes on a camera (2026-11-13, the OM-3 first). `--patch` also
takes the digest-anchored release files of [Caduceus for OM-3](analysis/caduceus-om3/README.md) as published, and
`--main` a patched main block. The lab then checks the patch against its own assumptions: a lab hook on patched bytes
stops the session, and the status lists the ported addresses the patch rewrites. Like the camera, it gives DRAM only
what the boot copies, so code a patch places where the boot does not load stops the session. `emu/bin/card.mjs`
puts files on a saved card and takes them off, and `emu/bin/session.mjs` runs a whole session headless from a token
script with expects, one JSON record per step and an exit status; a script can also trace pcs and memory, stop at
breakpoints and watchpoints, call into the middle of a firmware function or at a breakpoint, capture the stack at
each trace hit, dump memory, start without a card or take it out, and move the OM-3's still / movie switch (since
2026-11-14). Caduceus v0.29 runs through it to its films, its card load, its still set-up code at S2 and its film's
name in the picture's EXIF, with no write to memory. With a local checkout of theirs (`OM_CADUCEUS`) the tests run
every Caduceus release against pinned observations, check a film's values where the camera's development takes them
and check what its hue and lightness, Blacks and Whites and split-toning hooks write, below the pixels.

Since a second round on 2026-11-14, `--main` also takes a `.BIN` container (its main code block alone: the other blocks
are not read and the block's checksum is not checked), and a patch's own call of the cache flush is answered as the
stock callers' are (H-PATCHFLUSH). The player's Stand-ins tab has a row for every stand-in a session can report, and
both pages, the Card panel and a session's `shot:` record say in words what the picture is (the lab's composite, its
image plane S-SCENE's drawn scene or black, never a sensor image or the camera's development). On the OM-1, OM-1 Mark II
and OM-3 the picture's shot is allocated in the firmware's own shot table (H-SHOTALLOC), and the OM-1 Mark II and the
OM-3 run their touch panel and switch between the TFT and the EVF as the OM-1 does. Below the pixels, the image
library's stage builders (colour, tone, gamma, YC packing, grain and the writer that copies their block to the pipeline
unit's page) are called standalone on stock PEN-F, OM-1 and OM-3 firmware and pinned with every byte each reads
(`emu/test/test_stages.mjs`); the job they run on is the test's (A-STAGEJOB), so a pinned value is the builder's answer
to that job, not a camera's. Caduceus' Grain route is checked by calls down to the texture's gain and its halation pass
on frames the test draws (`emu/test/test_lookcode.mjs`); a Caduceus film with Grain finishes S2 with the whole NAND read
from the `.BIN`, its texture stood in (S-PIPETEX, no pixel computed).

Other bodies, through ports (as of 2026-12-25; `emu/bin/modelcheck.mjs` passes on all 18):

| Body | Code | Status |
|---|---|---|
| OM-1 Mark II, OM-3 | E146, E147 | start, S1, S2, playback and the menu on the TFT and the EVF; the touch panel, the switch between the TFT and the EVF, the AF beep, the shooting tasks and the shooting modes as on the OM-1 |
| OM-5 II, OM-5, E-M1 III, E-M1X, E-M5 III, E-M10 IV, E-M1 II, E-M10 III | E148, E144, E139, E134, E137, E140, E125, E130 | start, S1, S2, playback and the menu on the TFT and the EVF |
| E-P7, E-PL9, TG-7, TG-5, TG-5 industrial | E142, E133, E145, E129, E132 | start, S1, S2, playback and the menu on the TFT, their only panel (the TG-7 and the TG-5s past the date and time setting they open on an unset clock) |
| PEN-F, E-M5 II, E-M10 II | E122, E118, E120 | start, S1, S2, playback and the menu on the TFT and the EVF, the frames in the GUI's own palette, touch native; the remaining-shots count follows the card once INFO redraws the shooting screen, as the application asks for it only then |
| 14 older bodies (E-PL5, E-M1, E-M10, TG-4, E-PL8 and others) | E100, E101, E106-E113, E115, E117, E121, E126 | surveyed, not tried |

On all 18 the card's file system runs natively: the firmware formats and mounts the card, counts the remaining shots
from it, and its own REC_FILE task writes S2's picture to it (2026-11-16 on the last of them). Card Setup's Format and taking the card out and putting it back run the firmware's own media control
too. Scripted menu sessions (`emu/bin/nav.mjs`) run on all 18 of them (2026-11-22).

[docs/model-survey.md](docs/model-survey.md) has the evidence per body; [docs/ROADMAP.md](docs/ROADMAP.md) has the
plan.

## Quick start

You need node 22 or newer. There are no npm packages to install and no Python is needed.

```sh
node emu/bin/fetch-fw.mjs              # download the OM-1 firmware, verify it against BLOBS.sha256, unpack it
node emu/bin/fetch-fw.mjs --check      # verify what is on disk again, change nothing
emu/play.sh                            # the interactive player, opened in your default browser
emu/play.sh --model list               # the bodies, their firmware versions, whether each is on disk
emu/play.sh --model E146               # another body (its firmware is fetched on first use)
emu/play.sh --lens list                # the 76 lenses and their keys
emu/play.sh --lens 12-50               # a given lens (any part of a key that only one lens has)
emu/play.sh --no-browser               # print the player's localhost URL instead of opening it
```

`fetch-fw.mjs` asks the vendor's public updater API for the `.BIN` (about 240 MB for the OM-1), stores it under `fw/`,
checks its digest, and unpacks the two blocks the lab reads (and, for the OM-1, the OM-1 Mark II and the OM-3, an
extract of their NAND blocks) into `unpacked/<code>/` with the JavaScript unpacker. The API serves only each body's
latest release, so a release newer than the one pinned in `BLOBS.sha256` is refused. With the files in place,
`sha256sum --ignore-missing -c BLOBS.sha256` checks them independently.

`--lens list` prints the lenses the lab can mount, by brand, each with its key. They are defined in
[emu/src/lab/lenses.mjs](emu/src/lab/lenses.mjs) (`TABLE`), with their apertures and where those come from, and both
player pages list them in their lens menu.

The player serves its page and API on `127.0.0.1` only. It can also run entirely in the browser, with the lab in a
Web Worker and no server of its own, as on [the published site](https://flatpanda.github.io/om-emu/). To run that
locally, serve `emu/` from any static server on localhost (for example
`python3 -m http.server -d emu 8000 --bind 127.0.0.1`), open `http://127.0.0.1:8000/web/index.html` and choose the
camera's `.BIN`. The page reads the file locally and keeps the unpacked blocks in the browser's private storage;
nothing is uploaded. [emu/README.md](emu/README.md) covers the player's options, the debug API, the scripted sessions
and the other tools.

## Tests

```sh
node emu/bin/test-pure.mjs             # or: npm --prefix emu run test:fast
```

This runs on any checkout: the ISA vectors, the CPU's two execution tiers in lockstep, and the pure units (pass
`--facts`, or run `npm --prefix emu run test:pure`, to also run the firmware rules on every body that is unpacked). The full suite (`node emu/bin/test.mjs`, or the same blocks in parallel shards with `node emu/bin/test-all.mjs`, emu's regression reference
`node emu/bin/golden.mjs check`, the checks, `node emu/bin/modelcheck.mjs`) needs the firmware you fetched;
[emu/README.md](emu/README.md) "Tests" says what each command covers and what else it needs.

## Repository layout

| Path | What it holds |
|---|---|
| `emu/` | the emulator: `src/` (CPU, devices, machine, the lab, firmware tools), `bin/` (command-line tools), `host/` (node hosts), `web/` (the browser player), `checks/` (with its fixtures), `refs/`, `scenarios/`, `test/` (with the ISA vectors) and `golden.json` (the regression reference) |
| `docs/` | the firmware and hardware specs, the roadmap, the model survey and the firmware container format |
| `analysis/` | firmware-patch investigations: [the OM-1 to OM-1 Mark II feature gap](analysis/feature-gap/README.md), [lens-gated features](analysis/lens-gates/README.md), [ND128](analysis/nd128/README.md), [a study of fishcu/oly_fw_analysis](analysis/oly-fw-analysis/README.md), [a study of azqeurio/om-c-firmware](analysis/om-c-firmware/README.md), [a study of androidfanman/caduceus-om3](analysis/caduceus-om3/README.md), [a study of SmilingChaosCloud/olyom-isp-bench](analysis/olyom-isp-bench/README.md) |
| `artifacts/nd128/` | the ND128 candidate's manifest (patch sites and digests; the image itself is built locally) |
| `tools/` | `olyfw.py` (a Python container unpacker), `om1_nd128.py` (builds the ND128 candidate), `mn10300dis.sh` (spot disassembly with a locally built `mn10300-objdump`), `omfw_download.sh` (the updater request with curl), `a53-oracle/` (QEMU A53 ISC oracle harness), `m4-oracle/` (QEMU Cortex-M4 vector generator) |
| `BLOBS.md`, `BLOBS.sha256` | every large file the lab uses, where it comes from, how to make it, and its digest |

## Documentation

- [AGENTS.md](AGENTS.md): how to change this repository: the rules, the firmware and checks each change needs, and the
  steps of a pull request.
- [emu/README.md](emu/README.md): the user and developer guide (running, the debug API, the browser player, tests,
  performance).
- [emu/ARCHITECTURE.md](emu/ARCHITECTURE.md): how emu is built and what counts as ground truth;
  [emu/FIDELITY-NOTES.md](emu/FIDELITY-NOTES.md): where it departs from the hardware.
- [docs/README.md](docs/README.md): the index of the specs (CPU and ISA, kernel, cores, interrupts and timers, VSC,
  input, menus, settings, text, shutter, UDF), with the evidence tags and address notation they use.
- [docs/ROADMAP.md](docs/ROADMAP.md), [docs/hle-gaps.md](docs/hle-gaps.md),
  [docs/model-survey.md](docs/model-survey.md), [docs/firmware-container.md](docs/firmware-container.md).

## Status and disclaimer

This is a research project. Nothing in it is written to a camera, and it has not been tried on one. `analysis/` and
[docs/firmware-container.md](docs/firmware-container.md) describe patched firmware candidates and how firmware is
repacked and flashed; writing modified firmware to a camera can brick it, and these notes are research, not
instructions. The firmware belongs to its vendor: this repository holds no firmware image, no unpacked block and no
traces or frames from running it. It does hold what the reverse engineering derived: addresses, register and name
tables (`emu/checks/fixtures/om1-vsc-regs.h`), digests and short recorded observations that the tests compare
(`emu/checks/fixtures/`, `emu/golden.json`), and short disassembly and string excerpts (`analysis/`). Olympus and OM
System are trademarks of their owners; this project is not affiliated with them.

## Licence

om-emu's own code and documentation are under the MIT License ([LICENSE](LICENSE)). Some files carry their own notice
and keep it: `tools/a53-oracle/om-isc.c` and `tools/a53-oracle/om-isc-qemu.patch` (GPL-2.0-or-later, as they are built
into QEMU), `emu/refs/mt19937.mjs` (the MT19937 authors' notice and the Python Software Foundation License), and the
image engine emulator in `emu/src/dev/fenykl/` with its tools in `tools/fenykl/`, a port of atx's
[fenykl](https://github.com/atx/fenykl) (MIT, Copyright (c) 2026 Josef Gajdusek, `emu/src/dev/fenykl/LICENSE-fenykl`).
The licence covers this project's work only: it grants no right in the vendor's firmware, which is not part of this
repository.
