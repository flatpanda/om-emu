# OM-Emu

OM-Emu is a lab, written in JavaScript, that runs Olympus / OM System camera firmware outside the camera. It emulates
the MN10300 (AM33) CPU these bodies use and the devices the firmware's user interface depends on (interrupt
controller, timers, the OSD engine, the VSC display compositor, the SCPU interface), then runs the firmware's own
uITRON kernel, GUI and camera application natively. Where a part of the camera is not modelled, a named stand-in
takes its place (S-SCENE for the image sensor, S-CARD for the memory card, and so on), and the player's status lists
the ones in use. Its reference body is the OM-1 with firmware v1.9 (code E143); other bodies run through ports
that translate the lab's E143 addresses into their own builds.

It is not a full-system emulator. In a session the firmware does not boot from reset: the lab runs the kernel's own
initialisation with a few boot steps stood in, then drives the start of the display, the GUI and the camera application
from a harness task of its own. (`emu/bin/boot.mjs`, a tool apart, does boot the OM-1's firmware from its first
instruction, up to a black shooting screen.) The image sensor, the autofocus's scan and the arithmetic of the image
pipeline are not modelled; on the OM-1, OM-1 Mark II and OM-3 the firmware's own shooting tasks run over stand-ins for
them, and on the other bodies a stand-in produces what those tasks would. No firmware is included in this repository:
you download it from the vendor yourself (see "Quick start").

**Try it in your browser: [flatpanda.github.io/om-emu](https://flatpanda.github.io/om-emu/).** The player runs there
in a Web Worker, from static files. You give it the camera's `.BIN` (the page shows a one-line command that downloads
it from OM System's servers); the browser reads it locally and nothing is uploaded.

![The OM-3 firmware's Setup menu, page 1, on the emulated TFT](docs/img/om3-setup-menu.png)

*The OM-3 (E147, firmware v1.1) in the player (`node emu/bin/play.mjs --model E147`) after one press of MENU: the
Setup menu's first page, drawn by the firmware's own GUI on the emulated TFT.*

## What works today

On the OM-1 (E143), in the interactive player in your browser: the start to the shooting screen, the menus and the Super
Control Panel, the viewfinder and the monitor, S1, S2 and REC with a synthetic scene on the live view, playback of what
is on the card, and the AF beep at a half press, played by the firmware's own sound driver (the sound itself is a
lab-made one: the camera's own sounds are not in any update). You can put your own pictures on the card or in front of
the lens, choose one of 76 lenses, add a person, a bird or another subject to the scene for the camera to find, and put
a flash on the hot shoe. On the OM-1, OM-1 Mark II and OM-3 the camera also finds the birds, animals, people and
vehicles in your own pictures by its own network.

Pictures are written to the card as the camera names and tags them: a JPEG, or a RAW file (.ORF) that holds the lab's
scene. The sequential drives, the brackets, HDR, Multiple Exposure, Pro Capture, Focus BKT, Live ND, LIVE TIME and LIVE
COMP take their pictures, and long exposures their dark frame.

Some modes join several frames into one picture. The camera takes the frames; joining them is the lab's own arithmetic,
since that part of the camera is not modelled:

- High Res Shot on a tripod gives a JPEG, or RAW + JPEG, at the camera's full size, with detail finer than a pixel from
  its eight shifted frames. At RAW alone the camera saves one ordinary frame as .ORI. The OM-5 II, OM-5, E-M1 III,
  E-M1X, E-M5 III and E-M1 II give the JPEG.
- Handheld High Res Shot gives the same files at 50 megapixels, with no more detail than one frame has. On those six
  bodies it stops with a message, where they have it.
- Focus Stacking saves its frames and one merged picture, sharp where any of them is.
- Live GND, which only the OM-1 Mark II and the OM-3 have, gives its picture, darker on one side of the line you set.

REC records a movie of the lab's frames, and Play Movie plays it back, with pause, search and volume. Movie Edit trims
it or saves a picture from a 4K one. Playback's RAW Data Edit and Image Overlay save a JPEG, developed by the lab; of
the edit's settings only the white balance and the aspect show in it.

The firmware's own shooting tasks and AF library run for this, but no sensor and no image processing do: what a picture
shows is the lab's drawing or your own image, never the camera's development of a sensor image. The player says so
beside each picture, and its Stand-ins tab lists every part of the camera that is replaced.
[docs/ROADMAP.md](docs/ROADMAP.md) says what is still open.

The same camera can be driven without the page: by scripts (`emu/bin/session.mjs`, `emu/bin/nav.mjs`), through a debug
API with registers, memory, breakpoints and traces (`emu/bin/debug.mjs`), and by an AI coding tool
([docs/mcp.md](docs/mcp.md)). The page and the scripts can also save the camera's settings as text and load them back,
give the pictures a position, plug in USB and HDMI, and let the battery run down. [emu/README.md](emu/README.md)
describes them all.

**Checking modified firmware.** A patched build can be run here before it goes on a camera: `--patch` takes byte
patches, checked against the stock firmware and applied in memory only, and `--main` a patched main block or `.BIN`. The
lab stops where a patch meets one of its own assumptions, and gives code only the memory that the camera's boot loads
(except on the PEN-F, E-M5 II and E-M10 II, where the lab does not read which parts the boot loads).
The published releases of [Caduceus for OM-3](analysis/caduceus-om3/README.md) run this way and are part of the tests.
What this cannot show is how a picture will look. See "Patch overlays" in [emu/README.md](emu/README.md).

Other bodies, through ports (as of 2026-12-28; `emu/bin/modelcheck.mjs` passes on all 18):

| Body | Code | Status |
|---|---|---|
| OM-1 Mark II, OM-3 | E146, E147 | start, S1, S2, playback and the menu on the TFT and the EVF; the touch panel, the switch between the TFT and the EVF, the AF beep, the shooting tasks and the shooting modes as on the OM-1 |
| OM-5 II, OM-5, E-M1 III, E-M1X, E-M5 III, E-M10 IV, E-M1 II, E-M10 III | E148, E144, E139, E134, E137, E140, E125, E130 | start, S1, S2, playback and the menu on the TFT and the EVF |
| E-P7, E-PL9, TG-7, TG-5, TG-5 industrial | E142, E133, E145, E129, E132 | start, S1, S2, playback and the menu on the TFT, their only panel (the TG-7 and the TG-5s past the date and time setting they open on an unset clock) |
| PEN-F, E-M5 II, E-M10 II | E122, E118, E120 | start, S1, S2, playback and the menu on the TFT and the EVF, the frames in the GUI's own palette, touch native; the remaining-shots count follows the card once INFO redraws the shooting screen, as the application asks for it only then |
| 14 older bodies (E-PL5, E-M1, E-M10, TG-4, E-PL8 and others) | E100, E101, E106-E113, E115, E117, E121, E126 | surveyed, not tried |

On all 18 the firmware itself formats and reads the card, counts the remaining shots and writes S2's picture. REC leaves
a movie file with its sound; Play Movie plays it with its sound. On the other 16 bodies the sequential drives and the
AE, WB and ISO brackets take their pictures; so do LIVE TIME, LIVE COMP, HDR bracketing, HDR1 and HDR2, Multiple
Exposure, the ART bracket and Pro Capture on the bodies that have them, and Focus BKT on the OM-5 and the OM-5 II (on
six more with `OM_EMU_LENS=native`). The FL bracket, Focus Stacking and handheld High Res Shot stop with a message
there, on the PEN-F and the E-M5 II High Res Shot on a tripod too.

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
checks its digest, and unpacks the two blocks the lab reads (and, for the OM-1, OM-1 Mark II, OM-3, OM-5, OM-5 II, E-M1
III and E-M1X, an extract of their NAND blocks) into `unpacked/<code>/` with the JavaScript unpacker. The API serves
only each body's latest release, so a release newer than the one pinned in `BLOBS.sha256` is refused. With the files in
place, `sha256sum --ignore-missing -c BLOBS.sha256` checks independently every `.BIN` and the unpacked blocks of
the OM-1, OM-1 Mark II, OM-3, OM-5, OM-5 II and E-P7; for the other bodies' blocks and the NAND extracts use
`fetch-fw.mjs --model CODE --check`.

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
`--facts`, or run `npm --prefix emu run test:pure`, to also run the firmware rules on every body that is unpacked). The
full suite (`node emu/bin/test.mjs`, or the same blocks in parallel with `node emu/bin/test-all.mjs`, emu's regression
reference `node emu/bin/golden.mjs check`, the checks, `node emu/bin/modelcheck.mjs`) needs the firmware you fetched;
[emu/README.md](emu/README.md) "Tests" says what each command covers and what else it needs.

## Repository layout

| Path | What it holds |
|---|---|
| `emu/` | the emulator: `src/` (CPU, devices, machine, the lab, firmware tools), `bin/` (command-line tools), `host/` (node hosts), `web/` (the browser player), `checks/` (with its fixtures), `refs/`, `scenarios/`, `fwmap/` (the firmware map), `test/` (with the ISA vectors) and `golden.json` (the regression reference) |
| `docs/` | the firmware and hardware specs, the roadmap, the model survey and the firmware container format |
| `analysis/` | firmware-patch investigations: [the OM-1 to OM-1 Mark II feature gap](analysis/feature-gap/README.md), [lens-gated features](analysis/lens-gates/README.md), [ND128](analysis/nd128/README.md), [a study of fishcu/oly_fw_analysis](analysis/oly-fw-analysis/README.md), [a study of azqeurio/om-c-firmware](analysis/om-c-firmware/README.md), [a study of androidfanman/caduceus-om3](analysis/caduceus-om3/README.md), [a study of SmilingChaosCloud/olyom-isp-bench](analysis/olyom-isp-bench/README.md) |
| `artifacts/nd128/` | the ND128 candidate's manifest (patch sites and digests; the image itself is built locally) |
| `tools/` | `olyfw.py` (a Python container unpacker), `om1_nd128.py` (builds the ND128 candidate), `mn10300dis.sh` (spot disassembly with a locally built `mn10300-objdump`), `omfw_download.sh` (the updater request with curl), `a53-oracle/` (QEMU A53 ISC oracle harness), `m4-oracle/` (QEMU Cortex-M4 vector generator), `fenykl/` (makes the image engine emulator's tables and test fixture from a fenykl checkout, and compares the port with it) |
| `BLOBS.md`, `BLOBS.sha256` | the large files the lab uses, where they come from and how to make them, and the digests of most (`BLOBS.md` says which are kept elsewhere) |

## Documentation

- [AGENTS.md](AGENTS.md): how to change this repository: the rules, the firmware and checks each change needs, and the
  steps of a pull request.
- [emu/README.md](emu/README.md): the user and developer guide (running, the debug API, the browser player, tests,
  performance).
- [emu/ARCHITECTURE.md](emu/ARCHITECTURE.md): how emu is built and what counts as ground truth;
  [emu/FIDELITY-NOTES.md](emu/FIDELITY-NOTES.md): where it departs from the hardware.
- [docs/README.md](docs/README.md): the index of the specs (CPU and ISA, kernel, cores, interrupts and timers, VSC,
  input, menus, settings, text, shutter, UDF), with the evidence tags and address notation they use.
- [docs/owner-evidence.md](docs/owner-evidence.md): what a camera owner can settle with a camera and a phone, and what
  not to send.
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
