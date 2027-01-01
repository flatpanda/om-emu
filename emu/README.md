# emu: the OM-Emu emulator and lab

emu runs Olympus / OM System camera firmware in JavaScript: an MN10300 (AM33) CPU, the camera's interrupt controller,
timers, OSD engine, VSC display compositor and SCPU interface, and a harness that runs the firmware's own kernel, GUI
and camera application with named stand-ins where a part of the camera is not modelled. It runs the OM-1 v1.9 (E143)
natively and other bodies through ports (`docs/model-survey.md`). This file is the user and developer guide; the design
is in [ARCHITECTURE.md](ARCHITECTURE.md) and the known departures from the hardware in
[FIDELITY-NOTES.md](FIDELITY-NOTES.md).

## Requirements

- node 22 or newer (tested with v22 and v26); no npm packages, no Python.
- The model's firmware, which is never stored in this repository: `node emu/bin/fetch-fw.mjs [--model CODE]` downloads
  the `.BIN` from the vendor's updater API, checks it against `BLOBS.sha256`, unpacks the main code block and the
  resource block into `unpacked/<code>/` and checks both against `src/fw/models.mjs` (for the OM-1, about 240 MB
  downloaded, 90 MB kept). On E143, E146, E147, E134, E139, E144 and E148 it also writes there the extract of the NAND
  blocks the play bring-up loads the resource tables from (`<bin>.nand5.bin`, 9.0 MB on E143, checked against its MODELS
  digest; `checks/lib/env.mjs` loadNand, `src/lab/resnand.mjs`). The player does this itself on first use; a checkout
  with no extract, or an older one, makes it at the next start where the `.BIN` is in `fw/` (or `$OM_FW_DIR`,
  `$OM_BIN`); without the `.BIN`, `fetch-fw.mjs` downloads it again, and until then the tools that never download refuse
  the body. The tests do not make it: run `fetch-fw.mjs --model CODE` first.
- For the debug API's `--disasm` only: `tools/mn10300-objdump` (or `$OM_OBJDUMP`; the build recipe is in `BLOBS.md`).
- For `bin/webgate.mjs`: the `.BIN` (`$OM_BIN`, or `$OM_FW_DIR` holding it) and Chrome: `--chrome PATH`, else
  `$OM_CHROME`, else the first found of `/usr/bin/google-chrome-stable`, `/usr/bin/google-chrome`, `/usr/bin/chromium`,
  `/usr/bin/chromium-browser` and the macOS Chrome and Chromium apps in `/Applications` (tested with Chrome
  155.0.8059.39 on Linux and 155.0.8059.85 on macOS). The browser player itself needs a browser with module Workers;
  with OPFS it also keeps the firmware, the settings and the card (without it, it runs from the `.BIN` at each start).
- For `bin/browsergate.mjs`: the `.BIN`s as for webgate, and on Linux Firefox with geckodriver and WebKitGTK's
  MiniBrowser with `WebKitWebDriver` and Xvfb (tested 2026-11-02 in an Arch Linux ARM VM: Firefox 159.0, geckodriver
  0.37.1, WebKitGTK 2.54.2; on Arch, `pacman -S firefox geckodriver webkitgtk-6.0 xorg-server-xvfb`).

## Quick start

```sh
emu/play.sh                    # the interactive player in the default browser (the play page and its API)
emu/play.sh --device evf --start menu --idle off     # any play option
emu/play.sh --model E144       # another camera model (OM-5); --model list shows them all
emu/play.sh --lens list        # the 76 lenses and their keys
emu/play.sh --lens 12-50       # a given lens (the 12-50mm F3.5-6.3 EZ)
```

The model is E143 (OM-1 v1.9) unless `--model CODE` names another body of `src/fw/models.mjs` (`OM_EMU_MODEL` in the
environment does the same; the option wins); `bin/play.mjs`, `bin/nav.mjs` and `bin/fetch-fw.mjs` take the same option.
`--model list` prints each one's code, name, firmware version and whether its firmware is on disk. A body whose port is
not finished stops during its start or soon after: the status's phase is `error` with the reason, and the page shows
it (the E118 family's did until 2026-10-30, when E122, E118 and E120 reached their shooting screens, framed on both
panels, and modelcheck's path with their cards native, `docs/model-survey.md` findings 31 and 38 to 56); a body the lab does not load on (one whose board family
leaves a fact the import needs unread, src/fw/board.mjs) is refused at start with the reason, exit 1. The
page's model menu switches a running server to another body (`POST /api/model`): the session stops as Quit stops it,
the server restarts on that model at the same URL, and the page reloads. It refuses, with the reason under the menu and
the session running on, a body whose firmware is not unpacked yet (run `fetch-fw.mjs --model CODE` first), a body the
lab does not load on, one that does not take the options the server was started with (`--device evf` on a body without a
viewfinder, `--hdmi on`, `OM_EMU_CARD2`), a session started with `--out` or `--replay`, and one whose state is kept in a
named file (`--nvram FILE`, `OM_EMU_NVRAM=FILE`: that file is the old model's).

On first use the player provisions the model's firmware (`host/firmware.mjs`): it takes the `.BIN` from `fw/` or
`fw/old/` (or `$OM_FW_DIR`, or `$OM_BIN` when that file is the model's `.BIN`), else downloads it (the API serves only
each body's latest release), and verifies and unpacks it as `fetch-fw.mjs` does (`--check` only reports whether the
blocks are the model's). `npm run play` in `emu/` does the same as `play.sh`. Ctrl+C stops it; the session log is in
`emu/out/play/<model>/<time>/session.json`; the page's Save session writes one while the session runs (A session as a
file, below). A browser-only variant, with the lab in a Worker and no server, is under "The browser player".

**The camera's kept state (S-NVRAM).** The player keeps the camera's non-volatile state between sessions, as the camera
does across a power-off: the settings stores M and E as the firmware saves them (the menu's close, the power-off), the
SCPU window's backed-up words (among them the store B, which the power lever's off saves there and the next start
restores) and the sub-CPU's memory (its RTC and backup registers). A camera whose clock was set starts on its shooting
screen with the last session's settings, not at the date prompt. The physical controls keep their positions across the
power-off too: a power-on after the power lever's off (the page's power lever, `{"type": "control", "op": "power"}`,
`bin/session.mjs`'s `restart` after `power:off`) starts the mode dial, the creative dial (E147, E122), the still / movie
switch (E147), the compensation dial (E122), the pop-up strobe (E140, E130, E120, E142, E133), the Profile Control
switch (E142) and the Fn lever (E143, E146, E147) where the closing session left them, before the start reads them, and
the status names them (`carried`, e.g. `{"mode_dial": 8, "lever": 1}`; X, `test/test_cdial.mjs`); a restart, a `camapp`
control and every first start are fresh, at the idle positions. `bin/session.mjs` opens a new session log per `restart`,
so a log whose first session started from carried positions records them (`session.json`'s `carried`, and
`session.carried.json` beside `session.jsonl`), and its `--replay` starts the controls there again (X,
`test/test_cdial.mjs` on E147, with the record dropped as the control). A session that starts with the first card slot
empty (`--no-card`, or a `card:out` before `power:off`) records it the same way (`session.json`'s `card_out`,
`session.card.json`), and its `--replay` starts with the slot empty (X, `test/test_nocard.mjs` on E143 and E147, the
record dropped as the control). A card that was locked at the start is recorded beside it (`card_locked`,
`docs/hle-gaps/4.8.md` 4.8.50). Other switches (the monitor, `rotate`) start at their idle levels after any power-on.
With the USB cable in under control camapp 3 the lever's off ends no session (`docs/hle-gaps/4.3.md` 4.3.32): the status
then has `power_lever: 'off'`, and `value` 1 is the lever's step. `bin/play.mjs` keeps one JSON file per model,
`~/.om-emu/nvram-<model>.json` (`nvram-E143.json`, `nvram-E146.json`, ...), and its startup line names the file in use.
`--nvram off` (or `OM_EMU_NVRAM=off`) runs a blank camera at each start and leaves the file alone; `--nvram FILE` (or
`OM_EMU_NVRAM=FILE`) keeps the state in FILE instead; `--nvram` wins over `OM_EMU_NVRAM`. Delete the file to start from
a blank camera again. On E143, E146 and E147 the file also holds the two flash copies of each settings store (`areas`).
A save that was cut off falls back to the copy before it. A file whose settings are damaged is refused. Where only the
two copies are damaged the camera starts at its defaults, and the player says so. With `OM_EMU_START_FACTOR=1` the next
start names a session that ended without the power-off (`last_end`; a replay of it needs the same variable).
`docs/hle-gaps/4.7.md` 4.7.76 has the details. A file names its model and another model's is refused at start (exit 1),
and so is a file that does not parse. A file in use by another player (its process id is in `FILE.lock`) is not shared,
since each would save its own settings over the other's: by default the second player then runs a blank camera that
keeps nothing, and its startup line says so; a file named by `--nvram` or `OM_EMU_NVRAM` is refused, by
`bin/session.mjs` and the MCP server too. A save the file does not take (no space left, a directory that cannot be
written) is reported and the camera runs on; its next save, or a last try as the player ends, writes everything since
(X, `test/test_nvram.mjs`). If that try fails too, the last line says that the changes since the last save are lost; the
exit code stays 0. The state is kept on every ported body (X: `test_nvram.mjs power` on E143, E146, E147 and E118,
`body` on the 16 outside the E143 family; `shot`, a setting saved after a picture, on E143, E146 and E147). A changed
setting is saved as the menu closes on E143, E146, E147, E144, E148, E139 and E134, and at the power lever's off on
E137, E142, E140, E125, E145, E133, E130, E129, E132, E118, E122 and E120, as their firmware does: on those, end a
session with the lever, or its changes are lost. E144, E148, E139 and E134 save at the lever's off too, for a change
made without the menu (X, `test_nvram.mjs body`). With a movie being recorded the lever's off ends it and saves as well
(X). If a save does not come, the step record, `bin/session.mjs`'s stderr and the page say so. A file that names no
model (written before 2026-11-08) is taken on E143, E146 and E147 only. `OM_EMU_SCPU=native` runs blank by default as
well (the sub-CPU's own backup domain is not kept), and refuses a kept state asked for. The browser player keeps the
same document in OPFS by default (`nvram=0` for a blank camera; "Forget the kept settings" removes it; "The browser
player").

The camera's clock in a session with the kept state is the host's local time, read once as the session starts, plus the
offset the camera's own clock setting left, and then advances with lab time (src/lab/menu.mjs store_init), so a session
is a function of its starting state, that one clock read and its inputs. `session.json` records both for every session
of the run (its `nvram`: `{start, sessions: [{clock, doc?}]}`, the state when the run began and each session's clock,
with a session's document only where the file was not what this run's own saves left, another writer or a deletion
between sessions; `src/lab/nvramdoc.mjs`), and writes the same record to `session.nvram.json` beside `session.jsonl` as
each session starts. Network names, passwords and the camera's own passphrase are masked in the record where the lab
knows their place (`src/lab/nvmask.mjs`): the networks the camera joined on E134, E139, E143, E144, E146, E147 and E148,
the camera's own passphrase on E139 and E142 to E148. On the other bodies the place is not known, so do not attach a
record of one of them after its Wi-Fi was set up. The kept file itself is not masked. `--replay` of such a log starts
every session from the recorded state and clock, held in memory: it repeats the session's inputs at their lab times and
ends on its last frame (what it does not repeat: A session as a file, below), and never reads or writes the kept file; a
`session.jsonl` takes the record from the `session.nvram.json` beside it. A log without the record (a session without
the kept state, or a log from before it was recorded) replays as a blank camera, whatever the kept file holds, and
`--nvram` with `--replay` is refused. The tools and tests run blank: `checks/lib/playhttp.mjs` and `test/test_host.mjs`
start `bin/play.mjs` with `--nvram off` unless a test names `--nvram` (or replays a log), `bin/nav.mjs`,
`bin/debug.mjs`, golden and modelcheck give the lab no kept state, webgate's pages and sitegate's dropped page ask for
`nvram=0`, and the pages sitegate and browsergate open through the landing page's link run the default in the fresh
browser profile each run makes.

**The kept card.** The card in the first slot is kept the same way, one per model: `~/.om-emu/card-<model>.omsd` on node
(a patched build's own beside it), OPFS in the browser. It is saved while the session runs, about a second of lab time
after the last write (of real time while lab time is paused), so a lens change, a stopped or killed server and a page
reload keep the pictures. Pictures the user adds are saved at the card's next rest; after a save of the camera's own
writes the next one waits 20 times as long as that save took (`src/lab/cardkeep.mjs` REST). `--card off` (or
`OM_EMU_CARD=off`, `?card=0`) starts with a blank card, `--card FILE` (or `OM_EMU_CARD=FILE`) keeps it elsewhere. A
damaged file or a card of another size is refused, never replaced; a second player on the same card starts with a blank
one and says so. A save that a card's file does not take (no space left, a directory that cannot be written) is reported
and the camera runs on, with either slot's card; it is tried again later and once more as the player ends, and what is
lost then is said (X, `test/test_cardkeep.mjs`). A model switch that the new model's kept card or settings would stop is
refused with the reason. `--replay` always starts blank. `bin/session.mjs`, `bin/nav.mjs` and the MCP server keep no
card unless given a file (`docs/hle-gaps/4.8.md` 4.8.44).

**Your own pictures on the card.** "Add pictures…" in the Card panel of either player's page puts the user's picture
files on the card while the camera runs, and so does dropping them anywhere on the page (in the browser player once the
camera has started: before that a dropped file is the firmware). They get the next free DCF names, after the highest
number of the highest directory in DCIM, and never take the place of a file. The panel has a line for each. A JPEG that
the camera's playback shows goes as it is, behind the header of `web/photo.mjs` where it has none
(`docs/hle-gaps/4.8.md` 4.8.43). Any other picture the browser reads (a PNG, a progressive or 4:4:4 JPEG, one with a
restart interval, with Huffman tables of its own, of an odd size or with a header longer than the camera reads) is
converted in the page (`web/addphotos.mjs`): drawn on white at its own size, or with 4096 pixels as its larger side,
rounded to whole blocks of 16 x 8, and encoded 4:2:2 with `src/lab/jpeg.mjs` encodeJpeg and the four Huffman tables of
T.81 Annex K. The line then says so and why. The picture's date is its Exif date, else the file's. Of a very small JPEG
(64 x 64, 640 x 32) PLAY shows the thumbnail alone (`docs/hle-gaps/4.8.md` 4.8.43, Open).

It is the Player input `{"type": "cardput", "files": [{path, base64, date}]}` (`src/lab/player.mjs` card_put; `POST
/api/card/file` with `{files}` queues it and answers `{files: [{path, size, sha256, replaced}], inserted, playback}`).
The lab does what a user with a card reader does: once the card is at rest (at most 3 s of lab time) it comes out by the
card switch, `src/lab/cardfs.mjs` writes the files, and it goes in again (S-MEDIA, the inputs of Take out and Put in),
so the firmware unmounts the volume, mounts it and finds the files itself (X). A card already out of the slot gets the
files and stays out. The files are written to a copy first, all or none: a blank or full card, a name that is taken or
that the volume does not take, or a card the camera goes on writing to is refused with the reason, and neither the
camera nor the card has changed. So is a file while a movie is recorded, whose own file is written after the stop (X,
`test/test_movfile.mjs`). One input takes at most 100 files, 16 MiB each and 64 MiB together; the page sends more in
parts, each of which takes the card out and in once. These bounds and the 4096 pixels are choices, not measured limits
(H). The first slot alone takes files. The kept card is saved at its next rest. The session's log and a saved session
hold each file's name on the card, size and SHA-256, never its bytes, and the page says so; a replay takes the card out
and in without the files, and `play.mjs --replay` says how many it lacks. PLAY draws the picture where the play module
runs natively (E143, E146, E147). The 16 other bodies mount the card and give the picture's number and count, on a black
screen, as with a picture they took themselves (X on E139): `playback` is false there and the panel says so.

In a scripted session (and through the MCP server's `om_step`) `card-put:DOS/PATH=LOCAL` puts a file as it is, over one
of that name, and `card-photo:LOCAL` a JPEG behind the playback header under the next DCF name; the record's `put` has
the names. A session converts nothing: a JPEG the camera would not show fails the step with the reason, but one of an
odd size is put as it is, whose playback has stops left (`docs/hle-gaps/4.8.md` 4.8.43).

**The card as a file.** "Download all" writes every file of the card into one zip, stored and not compressed
(`web/zip.mjs`); a file above the 16 MiB that Download reads is left out and named. "Save the card" writes the whole
card as `card-<model>-<time>.omsd`, the file `bin/card.mjs`, `--card FILE` and the browser player take. `GET
/api/card/save` makes a copy of the card at rest (409 with `busy` while the camera writes to it: the page asks again for
30 s) and `?id=I&at=N` reads it in parts of 8 MiB, so that no message holds a large card. In the browser player the
start option "Card file" starts with such a file, of at most 1 GiB. It is checked as a kept card is (`web/cardfiles.mjs`
keptCardOf) and only then becomes this browser's kept card; a damaged file, or one of another size than `card_size`,
fails the start and changes nothing. Where the browser keeps a card already the page asks: save that one to a file and
replace it, replace it, or keep it. "Forget the kept card" offers the same save. The page cannot see whether a download
arrived, so either way of saving first asks a second time, naming the file, and keeps the card on any answer but yes.
With `?card=0` the card file is used in memory only.

Checked (`test/test_photoput.mjs`, X): without firmware the next DCF name on FAT32 and exFAT, the input's checks, the
Huffman tables, the conversion, the Exif date, the zip and the copy's parts; on E143, E146 and E147 a JPEG put in the
shooting screen and one put during playback, PLAY's view of each the independent decoder's byte for byte (control: the
other picture's view differs), S2's own picture numbered after them, a blank card and a taken name refused; on E143 in
headless Chrome a PNG, a JPEG with a restart interval and a plain one dragged onto both pages, each shown by PLAY and
kept after a restart, the zip read by the test's own reader, and a saved card listed by `card.mjs ls`, played by
`session.mjs --card` and started from, a damaged one refused.

**A session as a file.** "Save session" on either player's page writes the session so far to the downloads as
`session-<model>-<time>.json`, while it runs on, and `node emu/bin/play.mjs --model CODE --replay FILE` plays it back
(the file's `replay` field and the line under the monitor give the command with its options). "Save screen" writes the
canvas as a PNG at its own size.

The file is `session.json`'s document (`src/lab/player.mjs` session_doc) reduced to what `src/lab/sessionfile.mjs`
lists: the camera model and firmware release, the start options (`SAVED_ARGS`), the lens asked for, the stand-ins in
use, each input with its lab time and record, the camera's kept state as the run began and each session's clock
(S-NVRAM: the kept settings, with anything entered in the camera's menus, and this computer's local time), carried dial
positions, a patch's file names and digests, each card's capacity and whether it was blank, and of files put on the
running camera's card their names there, sizes and digests. It holds no path, page id, page clock, error text or
environment value, and the page says so beside the buttons. A new field of `session.json` or a new option stays out of
the file until it is listed there; the unit test fails on an option that is neither listed nor named as the host's own.
The lab's switches that come from the environment alone or are not among the session's args (`OM_EMU_SCPU`,
`OM_EMU_DISPLAY`, `OM_USB_IDLE`, `OM_HEAP_FILL`, `--cpu-faults`, `--strict`) are not in the file, and a replay does not
check them.

`GET /api/session-log` (`?timeout=S`, 60) gives the same document on both hosts: 409 after the session stopped for good,
504 with no answer in time (a session halted by the debug route). It is a `{"type": "sessionlog"}` input run between
ticks outside the log, as a card's files are, and takes nothing from the session. The document's last entry, `{"type":
"internal", "what": "saved"}`, stands at the lab time at which the frame then shown was asked for, so a replay runs on
past the last input and ends on that frame. Restart, the power lever and `camapp` stand in it at the lab time the
session had reached, so what it did until then (a self-timer's picture) is in the replay; a log from before 2026-12-24
has no lab time there, and its replay runs them right after the input before.

`--replay` refuses, exit 1 before the server starts, a log of another model or firmware release (both named, with the
`--model` to give), a log whose first inputs were trimmed from memory (the Player keeps the last 20,000), and a saved
session under other options than its own (each named; `--idle` is the replay's own), its battery among them: the
document's `battery` is the text `--battery` had, and a file without it that ran with a percent is refused until the
field is added. Under `--jpeg`, `--dml` and `--lv-frames` the replay runs as the log did: a log that names no `--jpeg` had
`blocks`, which it then takes by itself, as it takes the log's `--dml`, and a log of the OM-1, OM-1 Mark II or OM-3 from before 2026-12-28 needs
`--lv-frames off`. A `session.json` from before these fields and a `session.jsonl` are not checked. The replay's cards
are blank ones of the log's capacities. A card's contents are not in the log: where the card was not blank, the
document's `card.note` says so and play prints it. A log the page recorded before 2026-12-24 on a body with a 720 x 480
monitor can have touches past the panel's edge: the replay holds them to the edge, as the lab did then, and says so
once. Any other logged input that is refused is said as well (X, `test/test_replaydoc.mjs`, E144).

What a replay does not repeat (X, 2026-12-23, E143):

- The noise of a moving scene's live view. `play.mjs` scene_render seeds it with the number of frames rendered so far,
  and a replay may render fewer, so a last frame on a scene that moves there can differ. A still scene (seeded by its
  own frame key) and every picture's file (by its release's or capture's number) replay exactly (X,
  `test/test_replaydoc.mjs`, E118 and E143). (Seeding by the 1/15 s step would move every recorded frame of a moving
  scene.) With Live ND's LV Simulation the number of frames in the picture counts from the first picture rendered after
  a change, so it can differ there until the count is full.
- The frame logged with an input, on a screen still on its way in: the replay may publish a later one there. The inputs'
  lab times and the last frame are equal.
- An input the session stopped at with an error: it throws before it is logged. The page's line after such a save asks
  for it to be described in the report.

**What is not the camera (the Stand-ins tab).** The page's Stand-ins tab has a row for every label a session can
report in use, and marks the ones the running session reports (`stand_ins` in the status). Its rows are `GET
/api/screens`' `stand_ins` (`src/lab/playapi.mjs standInRows`): the player's table (`src/lab/playui.mjs STAND_INS`),
the camera application's (`src/lab/camapp.mjs CAMAPP_STAND_INS`) and the model's own stand-ins by name
(`src/fw/models.mjs` `return_stubs` and `call_skips`, each with the entry's reason); the first table's rows come
first, in the places they had. Until 2026-11-14 the tab showed the
first table alone, and 76 of the 219 labels a session can report had no row, S-SCENE, S-CARD and S-CAMAPP among them
(X); `test/test_standins.mjs` now fails when a label a session can report, or one a session of E143 or E147 does
report, has no row.

**The page's keyboard.** Every shortcut is a key of the page itself: Enter is OK, Space the shutter, the arrows the pad,
the letters the buttons (the Keys tab lists them, and each button shows its own). A control of the page that has the
focus keeps only the keys it uses (`web/ui.mjs` `keyOwner`): a slider the arrows, Home, End, PageUp and PageDown, a menu
the same (every key while it is open), a text field all of them. The rest go to the camera, so M opens the menu with a
scene slider just moved. A press on the monitor or on a camera button takes the focus off the control and gives its keys
back; Esc does the same from the keyboard (with a button held down by "Hold button", the first Esc releases that).

Without a mouse, Tab goes through the page's controls. On a button, a panel's heading or a tab reached that way Enter
and Space press it, and Shift+Space holds a camera button down as Shift+click does; a menu then also takes its letters.
After a mouse click on a page button they stay OK and the shutter. The page tracks where the focus came from itself
(`createFocusOrigin`): Chrome's `:focus-visible` turns true for a clicked button at the next key, whatever the key (X,
headless Chrome 159), so Space after a click on Pause time and an M would have resumed the time in place of taking a
picture. A click no pointer made (a screen reader, voice control, `element.click()`) presses a camera button for 150 ms,
and every button has an accessible name: the control's name, after the word on the button where the name lacks it
("Hinge: Monitor open / closed"). The monitor takes the left button or a finger; a right click, or Ctrl+click on macOS,
is the browser's. A touch at a place that is no pixel of the body's monitor is refused.

**The live view.** The page's "Scene and image sensor" panel turns on S-SCENE, a stand-in for the image sensor
(`src/lab/scene.mjs`, `docs/om1-shutter-spec.md`). It renders a synthetic scene (static, moving, a test chart or a race;
layers at their own distances and speeds) or a picture of the user's own (below) through a thin lens on a Four Thirds
sensor (focal length, aperture, focus distance: depth of field from the circle of confusion) at an exposure (EV,
shutter, ISO, compensation; auto or manual; in auto the Shutter control is off and shows the time the auto exposure
chose, in manual it follows the set time, at the nearest of its options), and the firmware's own through-image API shows
it on the live-view plane under the GUI. Magnify and the Digital Tele-converter enlarge it, the converter in the picture
too (A-LVZOOM, `docs/hle-gaps/4.2.md` 4.2.12). S1 focuses on the face or the subject the camera's detection has chosen,
else on the layer under the AF point, S2 records a capture with the exposure in use and REC starts and ends a clip; all
three are the stand-in's, because the camera modules that would run AF, the release and the movie recording do not run
in the lab. Its inputs are session-log inputs, so `--replay` repeats them.

**The park.** The scenes `static` and `moving` are drawn by rule in `src/lab/scenepark.mjs`: no picture file and no
table of pixels, and no firmware evidence (S-SCENE). 200 m away lie the sky with its clouds, two ridges in haze, a lake
with a boathouse and trees on its far shore, and the meadow with a path; 8 m away stand a birch, an oak, a spruce,
limes, bushes and a bench, with their shadows on the grass, or a cyclist passes; 1.5 m away stands a signpost ("LAKE 400
m", "OLD MILL"), or a beach ball passes. The signpost's lower board lies across the middle of the frame: the start AF
point focuses at 1.5 m, and a long lens as it stands (300 mm too) shows lettering and wood grain. The birch and the
boathouse are beside it on the left, an oak and the bench on the right, for a point at the other two distances. A
subject added in the middle, farther away than 1.5 m, would be behind the signpost, so the panel's sliders and a token
without a place put it to the left and below (0.25 across, 0.7 down). With the camera's detection at its kind S1 focuses
on it there (X, a dog on E143 and E147), without it on the signpost. With a lens longer than about 80 mm the signpost
fills most of the picture: take another scene (`grey`, `chart`) there. In `moving` the ball and the cyclist's shoulders
cross the middle. The sun is on the left. The detail is there to be looked at: lettering, wood grain and leaves show the
focus, boards and roof tiles of the boathouse a High Res Shot. Detail finer than a pixel fades to its mean and an edge
is one pixel wide. `test/test_park.mjs` holds the frame's mean light at 14 to 40 mm. The background is one layer: meadow
and lake are blurred as things 200 m away, whatever their place in the picture suggests.

**The race.** The scene `race` has the park's sky, lake and trees behind a race track (`src/lab/scenerace.mjs`): a red
motorcycle passes 8 m away and a blue one 14 m away. With a long lens too each passes as a whole. They and the subjects
to be added are drawn by rule too (`src/lab/scenedraw.mjs`).

**The noise.** A frame of the scene has the noise of a sensor (A-SCENENOISE-1, `src/lab/scenenoise.mjs`, since
2026-12-27). The model is the lab's own, with round numbers: no firmware evidence, and not measured on a camera. A
photosite at full scale holds 5000000 / ISO electrons (25000 at ISO 200) and has their shot noise, so the noise grows
with the light and with the ISO; 2.5 electrons of read noise show in the shadows. Red and blue have more than green, as
the white balance multiplies them (by 2 and 1.75). Each colour of each pixel has its own value, and over that lie slow
blotches of colour, some 8 rendered pixels across and half as strong, which stand for what demosaicing and chroma
filtering leave. On a mid-grey the deviation of Y, Cb and Cr is 0.7, 0.7 and 0.8 codes at ISO 200, 1.7, 2.0 and 2.2 at
1600, 3.4, 4.0 and 4.6 at 6400, and 7.5, 8.9 and 10.3 at 25600 (X, the lab's frames). The mean light stays as it was,
and the same frame number gives the same noise, so a still scene does not flicker and a replay repeats it. Where the lab
makes Bayer frames of the scene (Multiple Exposure, High Res Shot, Live ND, Live GND, LIVE TIME and LIVE COMP:
A-RAWSCENE-1) each photosite of each frame has its own noise, before the white balance, and there are no blotches:
nothing has filtered the frame. A picture merged from drawn frames (HDR1, HDR2, Focus Stacking) has the noise of one.
The camera's Noise Filter setting changes nothing in it. `scene:noise=off` in a script leaves the noise out,
`scene:noise=on` brings it back; on the pages it is the scene panel's Sensor noise.

**Hot pixels.** `scene:hot_pixels=on` gives long exposures the lab's hot pixels, which Noise Reduction's dark frame
takes off again (E143, E146, E147; A-HOTPIX-1, `docs/hle-gaps/4.3.md` 4.3.108). Their number and growth are the lab's,
not a sensor's. On the pages: the scene panel's Hot pixels.

**The light's colour.** `scene:light=2850K` gives the scene's light a colour temperature, 2000 to 14000 K (E143, E146,
E147, and E137, E144 and E148 by the live view's gains; S-SCENEWB, S-WBFRAME, S-WBMOVOLD, `docs/hle-gaps/4.3.md`
4.3.117, 4.3.125). The camera's own white balance then finds its gains, and what it leaves of the cast is in the
picture. The live view and movies follow the light in one to three seconds. On E137, E144 and E148 a picture's file has
the live view's colour. `scene:light=neutral` takes it away. The pages have no control for it.

**Your own picture as the scene.** The scene panel takes a picture file: "Choose a file" or a drop on the panel, any
image the browser decodes, its Exif orientation applied, scaled to at most 1600 pixels a side. It replaces the scene's
layers by one opaque layer 3 m away, on a mid-grey wall, as wide as fills the 4:3 frame at the focal length the lens has
at that moment (its aspect kept, the rest cut), and turns the live view on. From there it is a scene like the others:
zoom, focus, aperture, exposure, noise, S1 and S2 act on it. The picture's codes are taken to linear light by the
inverse of the lab's own transfer curve, so at the metered exposure it comes out as it went in (X,
`test/test_scenephoto.mjs`: twelve flat patches within 1 code on the display on E143 and E118; the test allows 8 there
and in S2's file, whose 8 x 8 blocks are their means under `--jpeg blocks`). Subject detection finds what is in it by the camera's own network on E143, E146 and E147 (`docs/hle-gaps/4.6.md`
4.6.42): choose the kind of subject in the camera's menu. The browser player does so by itself, `bin/play.mjs` with
`--dml auto`. A box drawn on the panel's small copy takes its place (`docs/om1-subject-spec.md` 8). On the other
bodies a box is the only way. The menu's "your picture" goes
back to it after another preset.

The pixels stay in the lab's memory (`src/lab/scenephoto.mjs`, the last 8 pictures, those of `--scene-photo` too): the
Player takes them out of the input before anything is logged. `session.jsonl`, the status and a saved session hold the
picture's size and its two digests (the pixels' and the file's), no pixels and no file name, and a saved session's
`pictures` says that a replay needs the file. A lens change or other start options load the page again for a new player:
the page leaves the picture it sent in the browser's Cache for that load, which takes it out, deletes it and gives it to
the new session. A replay without the file, and a new player whose page does not have it (another tab's picture), show a
grey card with a dark border and a cross in its place and say so. `play.mjs --replay LOG --scene-photo FILE` (repeatable)
gives the file; one that is not in the log is refused. A log from a page replays with the lab's own decoder, whose
pixels can differ a little from the browser's; the startup line says so then.

In a scripted session the token is `scene:photo=FILE.jpg` (a baseline JPEG, read by the lab's decoder before the boot; a
bad file is a usage error), and `photo_mm=N` fits the picture to another focal length than the lens's.

**Subjects in your own picture, in the browser.** The network's weights are 47 MB of the `.BIN` on the OM-1 and 56 MB
on the OM-1 Mark II and the OM-3. The page keeps them in the browser beside the firmware when it reads the `.BIN`.
The start option "Find subjects in your picture" is on then (`dml=scene` in the query turns it off, `dml=net` uses the
network for the drawn scenes too). A firmware kept before 2026-12-28 has no weights beside it: the camera starts as
before and the option is off. Turn it on, or press "Find subjects in your picture" in the scene panel, and the page
asks for the `.BIN` once. Each new view of the picture takes the network a second or two on a computer. The page
says so over the picture and the camera stands still meanwhile. "Forget the cached firmware" removes the weights too.
Without room for them the session reads them from the `.BIN`, and the next visit starts without. A browser that
keeps nothing has them at each visit, from the `.BIN`.

**What a picture is.** Each picture the lab shows says what it is where it is shown (`src/lab/sources.mjs`, one table
for the pages and the scripted session). Under the status bar: "What this picture is: the lab's TFT frame: the VSC
model's composite of the planes the firmware programmed, not a capture of a panel", then whether S-SCENE's live view has
been on in the session; once it has, what the image plane holds (the live view, and the frame held for the rec view and
playback) is S-SCENE's, its drawn scene or black (the live view turned off again or stopped, a played picture taken
without it), not a sensor image and not the camera's development. Once a picture was taken, the Card panel's note says
what it is: the firmware's own file header (its Exif by the route that ran: TAKE_MAIN's own fills, TAKE's fills run by
the lab, H-TAKEFILLS, or S-EXIFPRM's inputs) followed by the lab's JPEG (S-JPEGENC), or S-RECFILE's whole file with no
EXIF, and for a RAW picture its .ORF; either way the pixels are S-SCENE's frame at the capture, black without the live
view: with all its detail at the size and quality the camera is set to (`--jpeg full`, the players' default,
`docs/hle-gaps/4.3.md` 4.3.113), or with `--jpeg blocks`, `bin/session.mjs`'s default, at H-PICSIZE's size (1600 x 1200
at 4:3) with each 8 x 8 block its mean. On E143, E146 and E147 the .ORF holds the scene as a Bayer frame (S-ORFSCENE,
4.3.114). A scripted session's `shot:` record carries the frame's sentence as `source`. These restate the stand-ins'
rows at the picture; nothing drawn changes, and `GET /api/screens` and the status are as before.

**The card, the HDMI port, the USB cable, the tilt and the session's options.** The page's panel of that name (both
players) reaches the run-time inputs below from the page. The session line says what the session was started with (`GET
/api/session`): the HDMI port, the lens (natively with S-LENSMCU, the default on E143, E146, E147, E144, E148 and E118,
or S-LENS) and the lens asked for, if any, the settings (S-NVRAM or S-SETSAVE) and where the card is kept, with the size
asked for a new one. These are fixed for a session: on node by the page's start options (below), or by `--hdmi on`,
`--usb host`, `--sleep on`, `--nvram`, `--card` and `OM_EMU_LENS`, `OM_EMU_LENS_MODEL`, `OM_EMU_NVRAM`, `OM_EMU_CARD`
and `OM_EMU_CARD_SIZE` in the server's environment, in the browser by the start options above the camera (`?hdmi=on`,
`?usb=host` or `?usb=charger`, `?battery=PERCENT`, `?sleep=on`, `?lens=stand-in`, the Lens menu's `?lens_model=KEY`,
`?nvram=0`, `?card=0`, and the Card menu's `?card_size=GiB`: 64 or 128 GiB, an SDXC card). HDMI: Plug in sends `{"type":
"hdmi", "action": "plug"}`, with the `sink` chosen beside it when it is not the default one, in a session with the port
(the cable, the DDC reads, the driver's EDID state and, once the firmware opened it, the HDMI output's format and timing
from the status), and is disabled with the reason without one; Unplug sends the unplug (A-HDMI-1). USB: Plug in and
Unplug send `{"type": "usb"}` (S-USBCABLE). With `--usb host` (E143, E146, E147; S-USBHOST, A-SHIPDPS,
`docs/hle-gaps/4.10.md` 4.10.6) a plug brings up the camera's USB select screen, and the row names the chosen row and
where the connection stops; without it the screen does not change. After a row the camera starts its USB controller and
waits for a host, which the lab does not have: after 15 s of lab time the firmware asks for a reboot and the session
stops there (4.10.8). Move the power lever off before the unplug: the application then powers the camera off, and with
the lever on the lab stops there. Card: Take out and Put in are the card inputs (S-MEDIA, the HLS media side of E143,
E146, E147, the E118 family and the E144 family), and the list is the card's files read with the independent FAT and
exFAT readers (`refs/volume.mjs` picks `refs/fat.mjs` or `refs/exfat.mjs` by the boot sector; `web/cardfiles.mjs`)
between the lab's steps, not through the firmware, in or out of the slot and while the camera is off, with the card's
kind and capacity (`GET /api/card`; a volume the readers do not read, a blank card, shows its reason): per file its size
and date, a thumbnail and a viewer for a JPEG decoded by `refs/jpeg.mjs` (`GET /api/card/image?path=P&max=N`: PNG from
the node server, RGBA from the Worker), and a download (`GET /api/card/file?path=P`). Add pictures…, Download all and
Save the card are described above. Each read is a `{"type": "cardfiles"}` input on the session's queue, run between
ticks outside the session log, as the debug route's inputs are (`src/lab/player.mjs` card_files). Card 2: Take out and
Put in send the card input for the second slot; the first Put in makes a blank card of the size chosen, later ones put
the same card back. The USB and Card 2 rows, the lock switches and the Advanced part read `GET /api/ports` (`{session,
usb: {cable} | {cable, host, choice, end} | {refused}, card2: {present, kind, sectors, file} | {refused}, lock: [why
slot 1's card has no lock switch or null, slot 2's], settings: why they are no text or null, battery: {percent, rate}
(`percent` null: no level to move), position: {state, lat, lon}
| {refused}}`): a `{"type": "ports"}` input that runs no lab time and is not logged. A body without the port, or whose
second slot is only known at the start, shows the lab's reason. The HDMI picture is shown under its row ("The player's
HDMI output", below). Tilt: roll and pitch sliders send the tilt input (S-ACCSAMPLE, the bodies with the accelerometer)
and show the status's `tilt` ([roll, pitch], absent while the camera is level). The scene panel shows subject
detection's frames (from MDET's table on E143, E146 and E147) from the status; the panel's Add a subject puts a racing
car, an airliner, a locomotive, a bird, a dog, a cat or a person into the scene, at a distance, a place and a speed, and
in a picture of the user's own a box drawn on the small copy marks one (`docs/om1-subject-spec.md` 8). The camera's
setting MODE_SUBJECT_DETECT (1682 on E143 and E146, 1712 on E147) chooses the kind.

**The start options on the node player's page.** The Card panel's row "Start options" changes, without the terminal,
what is otherwise fixed when the play server starts: the HDMI port (`--hdmi`), what the USB cable leads to (`--usb`),
the battery (`--battery`), the orientation (`--rotate auto|off`), sleep (`--sleep`), the camera's own shooting steps
(`--camapp 3`, below), the settings kept or a blank camera (`--nvram`), the card kept or a blank one (`--card`), the
size of a new card (`OM_EMU_CARD_SIZE`: 64 or 128 GiB) and a JSON patch file (`--patch`, Patch overlays below).
**Restart with these** ends the session and restarts the play server on the same model at the same address, as a change
of lens does; the page then reloads and sends its scene again, the focal length included. Turned off, the kept settings
and card stay in their files as they are; turned on again, they are the ones the command line or the environment names,
else the model's own.

`GET /api/start` answers `{started, options, refused}`: when this start of the server began (another value after a
restart), each option with its value and why it cannot be changed, if so, and why none can. `POST /api/start` takes
`{KEY: value}` for the ones to change (`hdmi`, `rotate`, `sleep`, `camapp`, `nvram`, `card`, `lv_frames`, `wifi`,
`loader`, `c3d`: true or false; `usb`, `battery`: one of the option's choices; `card_size`: a number of GiB or null;
`patch`: the file's text or null). It is checked before the session stops, as a start checks it: 400 for a value no
option takes, 409 with the reason, and the session goes on (a card size that is not the kept card's, a patch whose old
bytes are not the firmware's, a body without the HDMI port). No text of a request reaches the command line: a switch
stands for the two values of its row and a choice is one of its row's (`host/startopts.mjs` START_OPTIONS), and a patch
is written to `patch-<8 hex of its sha256>.json` in the session's directory. The restarted server gets the user's own
command line and each changed option once, however often it restarts. A session with `--out` or `--replay` keeps its
options, as it keeps its lens, and so does a node without `process.execve` (Windows): the form is off with the reason. A
session with a patch from the page cannot switch model until the patch is taken out; one started with `--patch` or
`--main` cannot change its patch, nor one with `--card-put` its card. The browser player keeps its own start options and
answers 501 to `/api/start`.

**The pages' newer controls (2026-12-27).** These inputs and options have a control on both pages (`web/play.html`,
`web/index.html`, `web/ui.mjs`). The rows read what the body can do from `GET /api/ports`, and where the lab has none of
it say "not on this camera in OM-Emu", with the lab's reason as the tooltip.

- *Write-protected* (Card and Card 2 rows; `docs/hle-gaps/4.8.md` 4.8.50): the switch on the side of the card. It moves
  while the card is out of the slot, as on a card; the row then says "write-protected". Hidden on a body whose
  write-protect pin the lab does not read (all but E143, E146 and E147; E147 has one slot).
- *The display on the HDMI port* (`docs/hle-gaps/4.9.md` 4.9.12): Plug in connects the one chosen beside it: Full HD at
  60 or 50 Hz, 720p, 480p, or a DVI monitor (two more since 2026-12-28, below).
- *Advanced: Settings* (H-SETTEXT, `docs/hle-gaps/4.7.md` 4.7.67, 4.7.69; E143, E146, E147, E134, E139, E144 and E148):
  Save to a file writes every section of the camera's settings, the custom modes' too, as the firmware's own text; Load
  a file gives one back. The row says how many settings were loaded, that the camera keeps them once it is switched off
  with its lever, whether the file is another model's, and the first lines the camera did not take. A file its reader
  would leave half way is refused and nothing changes. `GET /api/settings-text` answers `{text, sections}`, `POST
  /api/settings-text` `{text}` answers `{result, not_taken, other_camera, sections}`. No `--debug-api` is needed. A load
  is an input of the session: its text is in the session log, so that `--replay` repeats it, with the serial number of
  each head line as zeros, as a text from a real camera names that camera. The camera gets the same zeros. The status
  has the text's size alone. A save is not logged.
- *Advanced: Position* (S-PHONEPOS, `docs/hle-gaps/4.3.md` 4.3.98; E143, E146, E147, E144, E148, E145): a latitude and a
  longitude, as the phone's app gives them; the next pictures carry it. Turn off takes it away.
- *Metering* (the scene panel's Exposure group; S-METER, `docs/hle-gaps/4.3.md` 4.3.88): by the brightness set, the
  default, or by the picture, which is the scene's `meter: 'frame'`. A lens change keeps it, as it keeps the noise, the
  hot pixels and the subjects of the scene.
- *Flash* (the scene panel; S-SHOEFLASH, A-FLASHLIGHT, `docs/hle-gaps/4.7.md` 4.7.66, 4.7.68; E143, E146, E147): an
  invented flash on the hot shoe, in the mode of its own switch. Its light is in the pictures, not in the live view.
- *Add a subject* (the scene panel; `docs/om1-subject-spec.md` 8): something for the subject detection, described above.
- *Camera's own shooting steps* (a start option; `--camapp 3`, `?camapp=3`): on the 16 bodies before the OM-1, which do
  not start with it (`src/fw/modeldoc.mjs` ownSteps; `docs/model-survey.md` findings 192, 198, 199, 207, 210, 213 to 216
  and 219). It costs Live Composite and High Res Shot, which then stop the session; the row's tooltip says so. On
  E118, E120 and E122 LV and the eye sensor are refused under it, and the session goes on. The other bodies do not show
  the option, and a switch to one of them drops it.

**More controls on the pages (2026-12-28).** What only tokens or command-line options did before has a control on both
pages. What a body does not have is hidden.

- *Battery* (a start option, `--battery`, `?battery=PERCENT`; S-BATTERY, `docs/hle-gaps/4.10.md` 4.10.19; E143, E146,
  E147): not set, the default (a full one, checked at the start only, or as the camera runs with a charger: E143 then
  shows no sign, E147 a full one without a percent), or 100, 60, 20 or 5 percent, or 30 percent running down by 10 a
  minute of lab time. A value the session was started with that is not among them is offered too. In a session with a
  level, or with a charger behind the cable, the Card panel's Battery row moves it at run time (`{"type": "battery",
  "percent": N}`); at 0 the camera warns and switches itself off. Without a level the row says which pack there is: a
  full one, an empty one (`empty`) or one that does not answer (`silent`). The panel reads a level that runs down again
  every 5 s while it is open. Looking at it does not change what the camera finds (`src/lab/battery.mjs` peek).
  `play.mjs --battery none` starts without a battery, whatever `OM_BATTERY` says: the page's restart uses it. A saved
  session names its battery in its `replay` line, and `--replay` refuses the file with another battery or none. One
  saved with none is taken with any.
- *USB cable to* (a start option, `--usb cable|host|charger`, `?usb=`; E143, E146, E147): nothing, a computer or a
  charger. It takes the place of the switch "USB host". The USB row says whether the charger powers the camera.
- *Sensor noise* and *Hot pixels* (the scene panel's Exposure group): `scene:noise=off`, `scene:hot_pixels=on`. The hot
  pixels are shown on E143, E146 and E147 alone. A change of lens or of the start options keeps both.
- *Scene*: the presets `grey` ("grey card") and `window` ("bright window") are in the menu. The person of Add a subject
  is called "person (face)": it has the face Face & Eye Priority finds on E143, and it is a Human for the subject
  detection of E146 and E147.
- *The display on the HDMI port*: also an interlaced TV (`1080i60`; its picture is refused, two fields) and a display
  the camera cannot read (`noddc`). The interlaced TV and the scene's live view end the session together (X, E143 and
  E147, in either order; 4.9.12), so the page does not send the second of the two and says what to turn off. The session
  refuses it too, by name, under `--camapp 3` (the default on these bodies), where it knows the order: two inputs sent
  at once, a token, another page. The menu's tooltip says what the display with no EDID leads to: on E147 the camera
  shows No Connection, where MENU switches it off (4.9.15).
- *More of the camera's own code* (start options in a part that is closed until one of them is on; E143, E146, E147):
  *Live view frame by frame* (`--lv-frames on`), *Wireless code* (`--wifi native`), *Loading from flash* (`--loader
  native`); in the browser `?lv_frames=on`, `?wifi=native`, `?loader=native`. On E137, E144 and E148 the node player's
  page has *Color Creator's wheel* there (`--c3d model`). The browser player does not: it does not keep the whole NAND.

Before a restart with one of the USB, battery or own-code options the play server tries the start in a process of its
own, as for a switch of model, `--c3d model`'s `.BIN` included. It is tried with what the restart will have: the card's
size asked for, and a patched build's own kept files. What the lab refuses there is the page's answer, and the session
goes on. In `POST /api/start` `usb` and `battery` are texts, one of the option's `choices` in `GET /api/start`
(`battery`: `none` for no battery); `lv_frames`, `wifi`, `loader` and `c3d` are true or false.

What still has no control on the pages: `--af native`, `--dml` (the browser player has its own option), `--heat`, `--pack-temp`, `--ble`, `--speaker-drc on`,
`--jpeg`, `--mvr`, `--dsp model`, the older bodies' `--audio on` and the scene's `light`. `--mvr`, `--dsp` and `--c3d`
are options of `bin/play.mjs` alone.

**When the browser asks for the `.BIN` again.** A firmware cache made before the lab read what it reads now cannot be
used (`web/opfs.mjs` current): it holds no other block to make the missing part from. The page says that OM-Emu was
updated and uses a part of the firmware that was not kept, which file to choose, and that the card and the settings
stay. They do: each has a directory of its own in the browser's storage (X: the directories before and after). A start
from such a cache (`?cache=1`, a lens change's reload) ends with the same words. It also asks when you turn on "Find subjects in your
picture" with a firmware kept before the weights were.

**The player's HDMI output.** With the port (`--hdmi on`, in the browser `?hdmi=on`; E143, E146, E147) and the cable in,
both pages show the output's picture (1920 x 1080 with the default sink) under the panel's HDMI row, whole in an element
of its own (`#hdmi-view`, the rules `.hdmiview` in `web/ui.css`): fitted to at most 960 pixels, or pixel for pixel in a
box that scrolls (Full size), with Save HDMI picture (a PNG of the canvas), its lab time, and the sentence of what it is
(`src/lab/sources.mjs`). It is VSC channel 0 composed by `hdmi_frame` (`src/lab/play.mjs`), what the session token
`shot:hdmi:` writes: under the default control the GUI and S-SCENE's live view (`docs/hle-gaps/4.9.md` 4.9.3, 4.9.9),
under camapp 1 the window's background alone. It is what the channel holds when the page asks, a few times a second, not
each of its frames.

- *The route.* `GET /api/hdmi-frame?after=SHA` is a `{"type": "hdmiframe"}` input on the session's queue, run between
  ticks as a card read is (`src/lab/player.mjs` hdmi_picture): no lab time passes for it, and it is neither in the
  session log nor in a `--replay`. It answers PNG on node and raw RGBA in the browser, with `X-Lab-Ns` and
  `X-Frame-Sha`; 204 when the picture is still the one of the sha given; 409 with the reason when there is none (no
  port, the cable out, the output not open, a composite the VSC model refuses, no session). The 8 MB of pixels go to the
  host beside the input's result, not in it, so no kept result holds a picture. `?timeout=S` is as for `/api/card`. The
  picture is not counted among the frames shown under A15 (the status's `a15_frames`), from `shot:hdmi:` neither.
- *When the page asks* (`web/ui.mjs` hdmiDue, hdmiPoll). One request at a time, only while the row or the picture is on
  the screen of a page that is shown: at most every 300 ms after a new frame of the monitor; every second while only lab
  time passes, because the output also changes by itself (X, the three bodies, playback's detail view: channel 0's
  highlight unit blinks, by its state, while the monitor's has nothing to blink); never while time is paused and nothing
  ran. After an answer that took long the page waits twice that time. Unplug, the session's end and a refusal take the
  picture away, a refusal with its reason in the row; the page asks again and shows the picture once there is one.
- *What it costs* (X, E143, CPU time on a busy computer, the moving scene): a look takes the lab's thread 50 to 70 ms,
  the PNG 50 ms on the server's main thread, the RGBA 15 ms in the Worker. A look every 300 ms of lab time took a lab
  second from about 1.55 s of CPU time to about 1.98 s, of which the looks account for 0.18 to 0.24 s; the rest is not
  explained (?). Close the panel, or scroll it away, and it costs nothing.

Checked (`test/test_hdmipage.mjs`): the route and `hdmiDue` without firmware; on E143, E146 and E147 on both pages in
headless Chrome, with time paused, the picture after Plug in, MENU, DOWN, MENU, and MENU with the panel closed against a
run of the same inputs in node that nobody looked at: the same lab time, the same frame of the monitor and the same
count of A15 frames, and a second run's `hdmi_frame` has the canvas's pixels; in wall time the saved session replays to
the frame it was saved at. Controls: the picture before MENU is not the one after it, the canvas is not the monitor's
frame, the replay without the plug ends on another frame, and a failure of the lab's own code (a TypeError) is not
answered as a refusal. A session of 20 steps with a look after each 50 ms slice left the lab time, the monitor's frame,
the status, the instructions, the events and the guest memory as without one on the three bodies, but for the 64 KiB
block at `0xa2100000` that holds the lab's own call stub (X, 2026-12-24; not part of the tests).

**The lens on the mount.** With no lens asked for the lab mounts the M.Zuiko 12-40mm F2.8 PRO, as it always has, and the
scene's focal length and aperture are free. The lens model option asks for a lens of `src/lab/lenses.mjs`, the main
Micro Four Thirds lenses with contacts (76: Olympus / OM System, Panasonic / Leica, Sigma, Tamron), by its key, as
`olympus-12-50-3.5-6.3`; an unknown key stops the start with the list of keys. A lens updated without a change to its
focal lengths and apertures is one entry (its versions in the name, "I, II").

The list of the lenses: `emu/play.sh --lens list` prints it, by brand, each lens with its key; the lens menu of both
player pages shows it; `TABLE` in [src/lab/lenses.mjs](src/lab/lenses.mjs) defines it, each lens with its LensType ID,
its apertures and their source, and the comment at the top of that file describes the fields.

To choose one:

- In the node player: `--lens KEY` (or a part of a key that only one has, as `--lens 12-50`; `none` for no lens asked
  for; `list` prints them), `OM_EMU_LENS_MODEL`, or the lens menu beside the camera model (`POST /api/lens`), which
  restarts the play server with the lens as a change of model does. The page then sends its scene again (live view,
  brightness, layers, the aperture asked for), the zoom at the new lens's shortest focal length.
- In the browser player: the Lens menu of the start options, or `?lens_model=` in the address. Another lens picked
  while a session runs restarts the camera with it, as in the node player: the session stops once its settings and card
  are saved, the page loads again and starts from the cached firmware, with the scene and the patch file it had.
  Without the firmware in the browser's cache the change is refused and the page says so. The zoom control has the lens's
  range from the pick on, before the start too, and a focal length set there is the session's once it runs. On a body
  with a built-in lens the menu names that lens and is off.

`session.json` names the lens asked for (`lens_model`), and `--replay` of it needs the same lens: with another, or with
one where the session had none, `play.mjs` refuses the replay and names the `--lens` to give. A `session.jsonl` names no
lens and is not checked.

The lens's ID (exiftool's LensType), name, zoom steps and widest aperture at each step reach the lens driver, through
S-LENS or S-LENSMCU (`docs/hle-gaps/4.4.md` 4.4.12). The scene panel's focal length is then the zoom: it keeps to the
lens's range, the firmware sees the zoom step nearest it, and the panel shows that step and the lens's widest aperture
there. A variable-aperture zoom's widest apertures are measured where a source gives them (Imaging Resource's and Camera
Labs' reviews, a user's own Lumix 12-60 F3.5-5.6 and M.Zuiko 150-600), else the maker's at the two ends, and
interpolated between, which the panel marks "(estimated)". The camera's exposure plan follows them: on E118 at EV 7 the
12-50 opens to F3.5 at 12 mm, F5.1 at 25 mm and F6.3 at 50 mm, the ISO making up the difference.

The zoom control above the camera, at its right end, is the lens's own and not a control of the body: a slider between
the lens's shortest and longest focal lengths, with its widest aperture under each. It is a second view of the scene
panel's focal length, so a move of either shows on both, and the first move starts the scene as the panel's does. A
prime has one focal length and its control is off. With no lens asked for the slider runs over the scene's free range,
8 to 150 mm, with no apertures. A power zoom (the 12-50 EZ, the 14-42 EZ, the Lumix PZ 14-42 and PZ 45-175) also has its
lever, W and T at the slider's ends: the lens zooms while one is held, 2 s from end to end (S-ZOOMDRV; the speed is
assumed). On the TG-5 and TG-7 W and T are the camera's own zoom keys: the firmware gets each press, and the built-in
lens zooms from the shooting screens only, not at the date prompt a session may start with, in the menu or in playback.
In playback they enlarge the picture and go back (`docs/hle-gaps/4.8.md` 4.8.48).

With a lens asked for, the aperture control works as the camera's:

- In the scene's auto the exposure is the camera's plan, whatever the camera's mode, so the control is off on 'auto' and
  shows the f-number the camera's screen shows. Choose the aperture on the camera: at A and M, turn its dials (at A the
  main dial, by the camera's default settings on E148), as the note above the control says.
- In manual it keeps the value chosen and where ("f/4.7 at 28 mm"), no wider than the lens allows there. The aperture in
  use, in the read-out, is that value held to the lens's widest at each focal length: F3.5 chosen at 12 mm follows the
  widest, F5.6 chosen at 60 mm stays F5.6 back at 12 mm.

A body with a built-in lens (the TG-5, TG-7) has no mount: the option does nothing there, and the page has that lens,
4.5-18 mm at the firmware's own 21 zoom steps, starting at the wide end. Its widest apertures are the maker's, F2.0 and
F4.9, estimated between. The zoom shows in the scene's live view, on the camera's screen (x1.0 to x4.0), in its exposure
and in a picture's focal length (`docs/model-survey.md` finding 168). In auto, with a lens asked for or not, the panel writes the shutter time and the ISO as the camera's screen does (1/250, not 1/259).

**Small windows.** Both pages (`web/play.html`, `web/index.html`) fit the camera to the window (`web/ui.css`): the
camera's screen, the arrows with OK, MENU and the shutter are in view without a scroll on a laptop, a tablet and a
phone. The screen's height follows the window's, and the rest of the layout has three forms:

| Window | Layout | The monitor's screen |
|---|---|---|
| over 1000 px wide, over 860 px high (1440 x 900) | the camera's whole body; only the screen's height is held to the window's | 762 x 508 |
| over 1000 px wide, 561 to 860 px high (1280 x 720, 1024 x 768) | the mode dial's steps beside it, the sub dial beside the multi-selector, INFO, the LV key and Lock in one row | 660 x 440 at 1280 x 720 |
| at most 1000 px wide, or at most 560 px high, upright (390 x 844, 768 x 1024) | the screen first, under it the pad beside the shutter and the two dials, then MENU, playback and Del, then the other controls; the screen stays at the top while they scroll | 358 x 239, 736 x 491 |
| the same limits, at least 600 px wide, and at most 560 px high or at least 5:4 (844 x 390) | the same parts in a column at the right, which scrolls beside the screen | 435 x 290 |

(X, headless Chrome, 2026-12-24, E143; the viewfinder's 4:3 screen is 358 x 269, 387 x 290, 736 x 552, 587 x 440 and 677
x 508 at 390 x 844, 844 x 390, 768 x 1024, 1280 x 720 and 1440 x 900.) At 844 x 390 these need a scroll: INFO, the LV
key, Lock, the EVF's row, the mode dial, the multi-selector, AF-ON, the lever, ISO, +/-, power, REC, the top and the
front buttons. A window needs 360 px of width: at 320 px the page scrolls sideways. On the TG-7 (E145) the ring of the
mode dial has the firmware's long names (UNDERWATER_SHOOTING, SUPER_MACRO) over their neighbours, and position 1's
centre is under one of them, at every size (X).

With a finger as the pointer (`pointer: coarse`) the buttons do not show their keys, and the note under the camera names
the Hold button in place of Shift+click. It also says that a finger drawn over a dial turns it. `web/index.html` keeps
the firmware file's line, the "Where to get" panel and the start options above the camera until the session runs, then
moves them below it, above the scene panel: they are fixed for the session by then. A touch's coordinates are taken from
the canvas's box, so they are the same at any size.

`test/test_webscreens.mjs` checks both pages at the five sizes, on the monitor and on the viewfinder: no sideways
scroll, those controls whole in the window and reached by a pointer at their centre, every visible control of the camera
and the page's head reached at its centre once scrolled to, and three touches sent as the same 900 x 600 coordinates.
Its controls take the size rules away (then something is outside every window but 768 x 1024), cover MENU and add an
element too wide. It was not run on a real phone or tablet, or in Firefox or Safari. What the page needs in memory is
under "On a phone or a tablet".

**On a phone or a tablet.** The browser player (`web/index.html`) with a finger as the pointer (`pointer: coarse`):

- *Keys and dials.* A key is down as long as the finger is: hold ½ and press the shutter with a second finger. A finger
  drawn over a dial turns it, one detent each 14 px, + to the right or up (`web/ui.mjs` createDialDrag); a tap on its -
  or + is one detent. A held key selects no text, two quick taps do not zoom, and a pull at the page's top does not
  reload it. The multi-selector's keys are 38 px. The monitor takes one finger: a second one is not sent.
- *In the background.* A phone stops or drops a hidden page without notice, so lab time stops when the page is hidden
  and goes on when it is shown, unless the user had paused it (`web/away.mjs`). A kept card written to is saved first,
  for which lab time runs on for 10 s at most (H, AWAY_MS). A key held then is let go.
- *Messages.* When the browser has no memory for the lab the page says so and what to do, with the error behind it. When
  the browser ended the page while the camera ran, the page loaded again in that tab says that, and whether it was in
  view or in the background (`sessionStorage`, `web/ui.mjs` runMark). Without OPFS it asks for the `.BIN` at each visit,
  as before.
- *The picture.* The canvas has the camera's own 900 x 600 pixels, scaled by the browser: on a phone of 390 x 844 at 3
  device pixels to one it is drawn 1074 device pixels wide.

A page used with a mouse has none of this (the control of the test).

**Memory.** `bin/webmem.mjs` measures the page's renderer in headless Chrome through one session: the `.BIN`, the menu,
20 pictures, playback, a movie of 5 s; with `--cache` a second session from the firmware kept in the browser, with
`--keep` on the same card. E143, 390 x 844 at 3x, the card and the settings kept, MiB of anonymous memory, what is
swapped out included (X, Edge 160 on Linux, 2026-12-28; one run each, on a busy computer):

| | before | now |
|---|---|---|
| the `.BIN` unpacked, peak | 621 | 324 |
| the camera runs | 486 | 472 |
| 20 pictures taken | 846 | 624 |
| the whole session, peak | 1077 | 831 |
| second session, 42 files on the card at its end, peak | 1448 | 890 |
| held at the end of the first session, after a full collection | 560 | 501 |
| held at the end of the second | 658 | 568 |

Of what is held about 160 MiB is the guest's memory (the lab's WebAssembly.Memory), 70 the Worker's objects and 170 its
buffers, among them the main code block, the resources and the card's sectors. The rest of a peak is garbage the
collector has not taken yet. What was given back:

- the `.BIN`'s blocks: one stored block at a time is in memory, and the resource block goes when its prefix is cut
  (`src/util/bytes.mjs` giveBack detaches a buffer, so that its memory goes at once);
- the card: its sectors are in pages of 64 KiB (`src/lab/sdcard.mjs` SectorStore; an array for each sector took about
  700 bytes), and the kept card goes to OPFS and comes back in parts of 8 MiB with a sha256 each, from a snapshot that
  shares its pages with the running card, where each save made a whole copy;
- the frames: the page gives a frame's RGBA back to the Worker for the next one (`__player.api('/api/frame?after=N')`
  still answers a frame the page has drawn with its headers, and `frame` is null then);
- the packed RAW frame (S-RAWFRAME, 32 MB on E143) is made for each shot and not kept; its bytes are the same.

What a phone's browser allows a tab is not known (?): it was not run on a device.

`test/test_mobileweb.mjs` drives E143 in Chrome at 390 x 844, 844 x 390 and 768 x 1024 by the browser's own touches.

The subject network in the user's own picture (`--photo FILE`; MiB, E143, one run each,
one picture and no movie, nothing kept): at its first run the peak is 751, and 663 at the same step without it; S1 on
the bird 777 and 682. One picture taken has a peak of 1043 and 984, playback 1173 and 1268: the network does not make
the session's peak.

**The camera application.** Every play session runs the firmware's camera application (CA_MAIN) natively (S-CAMAPP,
`src/lab/camapp.mjs`, `docs/om1-shutter-spec.md` section 7). It takes the GUI from power-on to its own screen (on the
lab's unset clock, the date prompt), and S1 and S2 are the application's: S1 cancels the prompt and shows the shooting
information, S2 the capture display and the rec view. What runs below it is stood in:

- the firmware's PER_SCPU runs natively against a model of the sub-CPU at the far end of its link (S-SCPUDEV,
  `src/lab/scpudev.mjs`, over PER_SIO's channel S-SIO2 and the GIO pins 102 / 103 / 107, `src/lab/scpulink.mjs`,
  `src/dev/linkpins.mjs`; E143, E146, E147, E139 and E134): the start's reset pulse and `0x85 {2}` handshake and the
  store init's requests are frames on the link, the sub-CPU's RTC and backup words are kept for the session, and the
  SCPU clock ticks with lab time. The keys of UI_IN's group 0 (on E143, E146 and E147 the power lever, the Fn lever and
  S1) are the SCPU interface's port levels on every body (H-SCPUPORT; before the OM-1 `docs/model-survey.md` finding
  204): the event word's IRQ, its handler and UI_IN's callback run natively; the lab attaches the IRQ and registers the
  callback in place of the inits that would (H-SCPUIRQ, H-UIINPORT). On E143, E146 and E147 the power manager (PWR_MAIN)
  starts natively at the bring-up (H-PWRSTART; on E143 and E146 its IO expanders' tasks run natively against a model of
  the body expander's chip, with no battery grip, H-IOEXPTASK and H-IOEXPPBH, and `OM_IOEXP_TASK=off` keeps S-IOEXP, the
  answers at the tasks' seam; E147 has none), and the lever's off runs the firmware's own power-off from the HFW's
  shutDown, which the application calls itself (with the USB cable in under camapp 1 or 2 the lab does, S-SHUTDOWN)
  through the sub-CPU's `0x85 {1}` to the SCPU window's last write, where the session ends (H-POWER;
  `src/lab/power.mjs`, at the addresses `src/fw/facts.mjs` powerOff reads; `docs/hle-gaps/4.7.md` 4.7.4); with the USB
  cable in under control camapp 3 the firmware makes no power-off and the session is kept (`docs/hle-gaps/4.3.md`
  4.3.32); on E144 and E148 the application's own power-off runs to the supply cut (`docs/hle-gaps/4.7.md` 4.7.63);
  elsewhere the off closes the session at once, or, with S-NVRAM, when the application has called its settings save (at
  most 5 s of lab time on).
- With `--hdmi on` (E143, E146, E147; off by default) the HDMI port is modelled: the transmitter's registers, its DDC
  and IRQ 239, and the hot-plug GIO pin with its IRQ 109 (`src/dev/hdmi.mjs`). The input `{"type": "hdmi", "action":
  "plug"}` puts a lab sink on it (S-HDMISINK: a 1080p60 EDID with a CTA-861 block composed for the lab, or with `"sink"`
  one that takes `720p60`, `1080p50`, `1080i60` or `480p60` alone, or `dvi`, or `noddc`, whose EDID cannot be read,
  `src/lab/edid.mjs`), and the firmware takes the pin's interrupt, starts the transmitter, reads and parses the EDID
  over the DDC and reports the connection to UI_IN natively; the lab only frees the GIO interrupt slots the pin's
  registration needs, as the GIO init that does not run would (H-GIOSLOTS). The camera application then asks for the
  HDMI output (TRA 588), which under control camapp 3 its own component takes and under camapp 1 or 2 the lab in its
  place (S-OUTDEV; E143, E146 and E147): the IO-device capability opens the HDMI device natively, the transmitter's open
  (its PHY, SCDC write and update) and VSC channel 0 at the format the sink leads to (1080p59.94 by default;
  `docs/hle-gaps/4.9.md` 4.9.12) run natively, and `DisplayLab.compose('hdmi')` composes channel 0: under control camapp
  3 the GUI, and S-SCENE's live view under it (`src/lab/hdmilv.mjs`, `docs/hle-gaps/4.9.md` 4.9.9). The unplug
  (A-HDMI-1) runs natively and returns to the TFT there; under camapp 1 the GUI draws nothing on channel 0 and nothing
  switches back. The `fw_0501` switch is refused: the firmware drives it (`docs/hle-gaps/4.9.md` 4.9).
- On E143, E146, E147, E148, E144, E139, E137, E142 and E140 the accelerometer is stood in at its sample cache
  (`src/lab/acc.mjs`): the ACC module init and PER_SLOPE's init run natively at the bring-up (H-ACCINIT, H-SLOPEINIT),
  the sensor's register file answers the probe (S-ACCREG), and before each of ACC_MAIN's copies (every 80 ms; 30 ms on
  E147 and E148) the lab stores one sample where the sampler's completion would (S-ACCSAMPLE): a level camera by
  default, tilted by the input `{"type": "tilt", "roll": 5, "pitch": 0}` (degrees, within 45; A-ACC-1..3). ACC_MAIN,
  PER_SLOPE, the shooting screen's level gauge and Setup's Level Adjust run natively; with the lab's blank factory data
  Adjust writes the user table but leaves the gauge as it was (`docs/hle-gaps/4.7.md` 4.7.3). PER_ROTATE runs natively
  too (H-ROTINIT) by default, on E143, E146 and E147 since 2026-11-23 and on the other six since 2026-12-24 (`--rotate
  auto`; `--rotate off`, the browser's start option Orientation unchecked or `?rotate=off`, keeps the orientation at 0
  and the tilt within 45 degrees): the tilt then takes any attitude (roll within 180, pitch within 90 degrees), its step
  waits 500 ms and records the orientation, and the camera turned past 50 degrees of roll has the GUI lay the level
  gauge out for portrait. On E145 the sample goes into the chip module's words (S-ACCSAMPLE), and on E129 and E132 the
  chip itself is on the sensors' bus (S-ACCCHIP). These three have a compass too: the tilt input's `heading` (0 to below
  360, north at the start) is the way the lens points (`docs/model-survey.md` finding 202).
- module requests are answered (S-MODACK; on E143 the application's posts to those queues that bypass the API sender
  are taken as the module's task would take them, S-MODPOST, `docs/hle-gaps/4.1.md` 4.1.11, and on every other body the
  two the lab reaches, on the E118 family the first alone; under `control camapp 3` TAKE's take-ready event follows the
  answer, S-TAKERDY, 4.1.12, 4.1.13: `src/fw/facts.mjs` takeRequests reads TAKE's protocol on all but E143, on the E118
  family `src/fw/facts-takeask.mjs`, the wireless manager's Bluetooth requests are answered as without a radio,
  S-WIFIMNGR, `docs/hle-gaps/4.10.md` 4.10.7: the pairing's page ends by itself, under `control camapp 1` on E144, E145
  and E148 too, 4.10.12; Device Connection's shows its QR code until MENU on E137 to E148, its Wi-Fi taken to come up,
  A-WIFIAP, and under `control camapp 1` the page drawn by the lab, S-QRPAGE, 4.10.17; with `--wifi native` the manager
  itself runs, 4.10.15, 4.10.18), the HLS transaction layer's exec succeeds and deletes its request as the exec would
  (S-TRAACK; `docs/hle-gaps/4.4.md` 4.4.2, the heap's growth), and the modules' notifications of a release (focus,
  exposure, rec view) are posted as the callbacks the HLS would make of them (S-RELSEQ); no image is captured. The focus
  result and the exposure time come from S-SCENE when its live view is on. The release follows the rec view's time, the
  self timer, BULB, LIVE TIME and LIVE COMP (`docs/model-survey.md` findings 208 and 217); a sequential drive and an AE
  bracket take one file a frame (finding 185), an HDR bracketing takes its files too, Focus BKT on E144 and E148
  (finding 207; on six more bodies with `OM_EMU_LENS=native`, finding 220), Pro Capture on the nine bodies that have it
  (finding 209), High Res Shot on a tripod its JPEG on six (finding 218). HDR1 and HDR2 give one file, a multiple
  exposure one of its frames and the ART bracket a file a mode (finding 219). The FL bracket, Focus Stacking and
  handheld High Res Shot stop the session by name (`docs/hle-gaps/4.3.md` 4.3.83). On E143 the AF mode follows the Fn
  lever (`docs/hle-gaps/4.3a.md` 4.3.8): the session starts with the lever at its first position (S-AF with the factory
  lever function), the lever's change is taken at the HLS's standby gate (S-SEQSTANDBY, in the sequence parts' place)
  and shows MF at the other position, and S1 then posts no focus callback, as the sequence parts' own test of the focus
  mode decides.
- Each release sounds as the mechanical shutter does (S-SHUTTERSND, `src/lab/shuttersnd.mjs`): an open click at
  S-RELSEQ's START_EXPOSE and a close click with the charge at END_EXPOSE, the shutter time in use later (S-SCENE's,
  else 1/125 s). On the camera that sound is the mechanism's, not the firmware's (the stock firmware plays nothing at a
  release and the electronic shutter is silent), so the lab synthesizes it, from seeded noise and a few resonators: no
  audio asset. A release at a silent drive makes no click (TAKE's shutter mode 2). The clicks go out on the lab's audio
  output (`src/lab/audio.mjs`): a session emits PCM events (lab time, rate, channels, 16-bit samples, source) only where
  its host plays sound (`env.onAudio`: the node server's lab thread and the browser player's Worker), the Player hands
  them over after each tick, and both pages play them with WebAudio through `GET /api/audio?after=N` (a long poll; the
  browser's page answers it from the Worker's messages). A page plays sound (and polls for it) once a key press or a
  click on it has started its audio context; its Sound button mutes it. A `--replay`'s sound is dropped, and the gates,
  golden, the checks and `nav.mjs` emit none.
- On E143, E146, E147, E134, E139, E144 and E148 the resource API's tables are the firmware's own
  (`src/lab/resnand.mjs`, `docs/hle-gaps/4.5.md` 4.5): the play bring-up runs USTART_L's resource loader natively
  (H-RESINIT), and S-RESNAND serves its NAND reads from the update's blocks at their load addresses (from the extract
  the hosts keep: node in `unpacked/<code>/`, `checks/lib/env.mjs` loadNand; the browser in its cache), so the lens data
  lookup finds its lens's record. `OM_NAND_CTL=native` (E143, E146, E147; off by default) runs the firmware's own flash
  driver on a model of its controller instead (S-NANDCTL, `docs/hle-gaps/4.6.md` 4.6.35). The camera's own sound
  resources at `0x4e420000` are factory data that no update carries: a host may give an image (`env.soundArea`;
  `src/fw/nand.mjs` soundArea() builds one in the TG-7's format from WAVE files), else the lab serves its own where the
  audio hardware runs (S-SOUNDRES, below), else they read erased: then USTART_L's load of sound 0 takes its error path
  at the bring-up and logs `0x1f000003`, as a camera with an erased area would.
- On E143, E146 and E147 a half press in focus beeps (`docs/hle-gaps/4.5.md` 4.5, `FIDELITY-NOTES.md` 7.14, 7.15). The
  audio hardware runs by default there (`--audio auto`; `--audio off` leaves it out; `--audio on` also turns it on on
  E134, E137, E139, E144 and E148, 4.5.11, and refuses the other bodies): the audio serial port's TX side with IRQ 43
  (its RX since 2026-12-03, A-AUDIO-2) and the SCA with its copies and mixes (`src/dev/audio.mjs`, A-AUDIO-1, A-AUDIO-3,
  A-SCA-1), the sound IC on PER_SIO's channel 14 (S-WM8946, `src/lab/wm8946.mjs`), whose volumes, mute and speaker
  equaliser act on the sound (`src/lab/codecgain.mjs`, `src/lab/codecfx.mjs`), AUD_MAIN started at the bring-up
  (H-AUDSTART), its two CPU 2 tasks on core 2 (S-AUDCPU2 answers their starts with `--cpu2 stand-in`), and the lab's
  time jumps taken event by event while the port plays (H-AUDTIME; `src/lab/audiohw.mjs`). The lamps' and sounds' module
  UI_OUT runs (H-UIOUTSTART), S-AFLOCK writes the AF lock as the sequence, the take capability and the AF module would
  at S-RELSEQ's focus callbacks (and posts its CBS_AF_LOCK, which re-arms the beep for the next half press) under
  `--camapp 1`; on the default path (control camapp 3) the components write all of it natively, the AF module's
  indicator from the AF library's result (S-FCSREQ, `docs/hle-gaps/4.4.md` 4.4.19; with `--take stand-in` S-AFRESULT
  answers it from its in-focus result to S1 up, `docs/hle-gaps/4.3.md` 4.3.34); and the GUI's own beep code asks UI_OUT
  for sound 0, which the firmware's driver plays from the sound area through the port to the page (events of source
  `native` on the lab's audio output). What you hear is not the camera's sound: the OM-1's own sounds are not in any
  update, so the lab serves a lab-made area in their place (S-SOUNDRES, `src/lab/soundres.mjs`), whose sound 0 is a beep
  the lab synthesizes, two 52 ms bursts of 2.7 kHz, played at the level the firmware sets in the sound IC
  (`docs/hle-gaps/4.5.md` 4.5.9). The Setup menu's beep item (Off) silences it, as on the camera.

- A sound memo records from playback on E143, E146 and E147, and with `--audio on` on E134, E137, E139, E144 and E148,
  where it is not played back (OK, the microphone, Start; OK stops): REC_MAIN and REC_SOUND run natively from the first
  one (H-RECSOUND, `docs/hle-gaps/4.5.md` 4.5.7) and the .WAV is on the card beside the picture. It holds silence, or
  the sound input's tone (`sound:tone=`). Shown in playback again, the picture plays its memo by itself, and MENU stops
  it (`docs/hle-gaps/4.5.md` 4.5.8).
- The headphone and the microphone jack start empty. On E143, E146 and E147 the switches `fw_1711` and `fw_1712` put a
  plug in (state 0) and take it out (`docs/hle-gaps/4.5.md` 4.5.8).
- A card is in the SD slot. On E143 it is an 8 GiB SDHC card behind the firmware's SD command layer (S-SDCARD,
  `src/lab/sdcard.mjs`), and the firmware's own storage stack runs on it (`src/lab/storage.mjs`, `docs/hle-gaps/4.8.md`
  4.8.2): the file system's bring-up and the file tasks natively before the application starts (H-FILEINIT, H-FILECLBK;
  the SD host's registers S-SDHOST, its NAND area S-FSNAND, the album manager S-ALBM), the card's insertion as the file
  module's requests (S-CARD): the firmware formats a blank card itself (FAT32, `OM SYSTEM`) and mounts it, and counts
  the remaining shots and the movie time from it. Each picture taken is also written to the card as
  `C:\DCIM\100OMSYS\P1010001.JPG` and on (S-RECFILE: a JPEG of S-SCENE's frame at the capture; its size and detail by
  `--jpeg`, What a picture is, above), recorded as REC_FILE's recorder records a file: its requests to the file module,
  each run natively, so the firmware's DCF database counts the picture at once and playback shows the database's
  pictures (`docs/hle-gaps/4.8.md` 4.8.9; on E146, E147, E144 and E148 too, the other bodies with a native card through
  the file module's own file requests). On E143, E146, E147 and the E144 family REC_FILE's own task records it
  (`src/lab/rec.mjs`, `docs/hle-gaps/4.8.md` 4.8.10): the packet REC_IMAGE posts it, with the file's header (Exif with
  the Make, Model, dates and maker notes, XMP) built by REC_IMAGE's header maker natively from the shot's EXIF
  parameters (S-EXIFPRM) and the lab's JPEG after it (S-JPEGENC). On E143, E146 and E147 the EXIF set, TAKE's per-shot
  fill of those parameters, runs natively too (on E118, E120 and E122 that family's fills: `docs/model-survey.md`
  finding 211), after IMG_PRECON's init (H-RECPRECON; `docs/hle-gaps/4.3a.md` 4.3.11), so a patch that hooks it runs at
  S2. Before it S-EXIFPRM gives the shot's record TAKE's exposure as TAKE's still states make it (its exposure record
  filled natively from the settings the exposure plan publishes, TAKE_EXPOSE's shutter range, takepic's copy;
  `src/fw/facts.mjs` takeExposure, `docs/hle-gaps/4.3a.md` 4.3.13): ExposureTime is the plan's shutter for the default
  scene, 1/250 s on E143 and 1/200 s on E146 and E147 (theirs from the start since their start reaches the shooting
  screen, below); ISO is the plan's too since 2026-11-22 (200 in the default session, `docs/hle-gaps/4.3.md` 4.3.48). On
  the 16 other bodies ExposureTime, FNumber, ISO and FocalLength are the plan's and the lens's by the EXIF set's own
  conversions (`src/fw/facts.mjs` exifShot, `docs/model-survey.md` finding 175). On the same three bodies the picture's
  shot is first allocated in TAKE's shot table as the application's take buffer is (H-SHOTALLOC: api_rec's allocation
  natively, and its free once the file is recorded; `src/fw/facts.mjs` takeShot, `docs/hle-gaps/4.3a.md` 4.3.13): the
  EXIF parameters are that shot's record, and REC's image parameters find the shot's Bayer and thumbnail buffers, which
  hold no sensor image. Since 2026-11-16 TAKE's own fills write that record before S-EXIFPRM's remainder (H-TAKEFILLS:
  the Rdy states' mode bytes, StlRdy1's record on TAKE's ring, the shot-record fill, StlTake's capture fill with the
  clock read, the key and the fill after it; `src/fw/facts.mjs` takeFills, `docs/hle-gaps/4.3a.md` 4.3.13; the file's
  DigitalZoomRatio is the fill's 100/100), and since 2026-11-17 takepic, the lens fill and TAKE's third fill with the
  EXIF set too, takepic's AF maker-note fill stood in by S-AFMKNT where TAKE_FOCUS and the AF library do not run (on
  TAKE's native route it runs, `docs/hle-gaps/4.3.md` 4.3.94): the file's FNumber is the plan's Av (f/5.6 on E143, f/6.3
  on E146 and E147), its FocalLength the lens's at the capture (25 mm in the default scene) and its lens fields
  S-LENSMCU's 12-40mm F2.8 PRO. REC_IMAGE's own task takes the packet (H-RECIMAGE, `docs/hle-gaps/4.3a.md` 4.3.3; on
  E146 and E147 since 2026-11-10 at the addresses a rule reads, 4.3.5), which S-RECREQ posts to it as REC_PREPRO would
  (on E146 and E147 REC_RAWNR), the header clear's fill runs natively on the imgpro unit and S-JPEGENC stands in for the
  encode only (since 2026-11-11 for the parameter set's call, the run and Jpeg_Result, the rest of the encode native,
  `docs/hle-gaps/4.3a.md` 4.3.9); since 2026-11-14 the packet carries the still's Command 16 and the shot record the
  picture mode, so the image library's create takes the constructor the camera takes (on E147 at COLOR, MONO and ART the
  one whose set-up Caduceus' `.hook_su` hooks, `docs/hle-gaps/4.3a.md` 4.3.12); on the 16 bodies before the OM-1
  REC_IMAGE's task runs natively too (`docs/model-survey.md` findings 177, 186 and 196), with S-JPEGENC for the
  library's parameter set and run alone since 2026-12-26 (finding 197); rec_jpeg_exec asks no fill there. On the E118
  family, whose REC is an older version, REC_FILE's own task records the file too since 2026-11-11 (`src/fw/facts.mjs`
  recFileFrame, `docs/model-survey.md` findings 143 to 148): REC_IMAGE's task runs rec_jpeg_exec with the family's own
  header maker, and S-RECREQ takes REC_FILE's reply for each frame. Card Formatting from the menu formats it: the menu's
  Yes reaches the file module through api_media's own format call (S-MDACTRL, `src/lab/media.mjs`,
  `docs/hle-gaps/4.8.md` 4.8.3, in place of the HLS function component), its progress bar runs and the application
  returns to the menu. The input `{"type": "card", "action": "remove"}` takes the card out of the slot while the camera
  runs and `"insert"` puts it back: the card switch changes as a body's does and UI_IN decodes it natively, S-MEDIA (in
  place of the HLS media manager) has the firmware unmount and mount it again, and the shooting screen drops the card's
  counts and shows them again; the first slot's media status word follows (NOT_PRESENT out, OK in). The slot stays as
  the last session left it, so a power-on after a removal starts with the slot empty: the boot mounts nothing and the
  shooting screen shows "No Card" (`bin/session.mjs --no-card` starts so; `docs/hle-gaps/4.8.md` 4.8.3). While the card
  is out, the actions `lock` and `unlock` move its lock switch on E143, E146 and E147; a locked card is the firmware's
  Write Protect (`docs/hle-gaps/4.8.md` 4.8.50). On E143 and E146 the lab has the body's two card slots
  (`docs/hle-gaps/4.8.md` 4.8.12): the second is empty unless `OM_EMU_CARD2=FILE` (or `OM_EMU_CARD2_SIZE=GiB`) gives it
  a card of its own or the input `{"type": "card", "action": "insert", "slot": 2}` puts a blank one in; each slot's
  card-detect pin and card switch follow its card, the firmware mounts each card from its own port, and S2's picture
  goes to the card the firmware's save settings name (the save slot; in Dual Same both cards, through REC_FILE's own
  double-slot record; Auto Switch moves the save slot off a full card; Dual Independent gives each card a JPEG by its
  own slot's settings; any file type but JPEG for two cards stops the session: 4.8.14, 4.8.20, 4.8.24, 4.8.28). E139,
  E134 and E125 have the two slots too, the second card given at the start only on E139 and E125 (4.8.17), on E134 while
  the camera runs too (4.8.34); E134's second slot is its slave ASIC's, whose file side S-SASICFILE answers
  (`src/lab/sasicfile.mjs`, 4.8.31), and there the second card must have the first slot's card's capacity. The card
  stays in the slot across a player's power cycles, and the players keep it between runs (The kept card, above;
  `host/card.mjs`), and the host puts files on that card and takes them off between sessions with `bin/card.mjs`, or
  before the first session's mount with `--card-put` (The card's files, below). `OM_EMU_CARD_SIZE=GiB` (the browser
  player's Card start option) gives a new card another capacity, above 32 GiB an SDXC card, which the firmware formats
  exFAT (`docs/hle-gaps/4.8.md` 4.8.6; `refs/exfat.mjs` reads it back), and formats exFAT again from the menu; the card
  out and in mounts it again. E146, E147, E144, E139, E137, E142, E140, E125, E130, E133, E145, E129, E132, E134 and the
  E118 family's E122, E118 and E120 run the same file system on the same card (their seams read from their firmware by
  `src/fw/facts.mjs` fileSystem; on the E144 family the SD driver's request for the card's supply is answered,
  S-SDPOWER; on E134 its lamps' module UI_OUT runs, H-UIOUTSTART, since its file layer asks it for the card's access
  lamp; on E118 the SD driver's request to the sub-CPU for a card line is answered, S-SDSWITCH, and its movie record
  time's division by the frame rate, 0 before a movie take on the camera too, is the MN103's DIVU by 0, which the
  lenient default completes with A-CPU-DIV0, `docs/model-survey.md` findings 50, 51, 59): a blank card formatted and
  mounted, the counts from it, each picture's file written (the movie time left on E144, E139, E137 and E125 is an
  orange `0:00:00`: the blank settings store's movie mode, UHD 4K at 60p, is one they cannot record,
  `docs/hle-gaps/4.8.md` 4.8.5; E134's query answers 0 for the same reason); the menu's Card Formatting and the card
  input run on E143, E146, E147 and E148 (`docs/hle-gaps/4.8.md` 4.8.7, `docs/model-survey.md` findings 149 and 150) and
  on the E118 family and E144, E139, E134, E137, E142, E140, E125, E130, E133, E145, E129 and E132, whose application
  runs the media control itself: Card Setup's Format with the camera base's part of its end stood in (S-MDAEND,
  `src/lab/media.mjs`) and the card out and in through S-MEDIA (`docs/model-survey.md` findings 124 to 129, 151, 152 and
  157). With a 64 GiB SDXC card (`modelcheck.mjs --card-size 64`) each of them formats it exFAT; all but E144 run on
  with nothing assumed, and E144 runs on past its own divide by zero at the camera application's start (its movie
  parameters, with that movie mode and an exFAT card, divide by a size the rate table did not give; the hardware's
  result is undefined, so the default completes it with A-CPU-DIV0, the movie time left it gives being unverified, and
  only `--cpu-faults strict` stops there: `docs/hle-gaps/4.8.md` 4.8.7). A body without the native file system (none of
  the 19 today, `src/fw/models.mjs` card_fs) would keep a card with no file system (S-CARD: the HLS mount state, every
  picture taken kept as an image of folder 100, a remaining-shots answer of 999 less the images to the application's
  getAvailableShootCount, the first slot's card detect state at inserted and a movie time left of an hour less what has
  been recorded). The system timer module's long timers run out (S-LONGTIMER; with `--sleep on` the module's own task,
  H-TTIMER), but the camera's own sleep is withheld without that option (H-AWAKE), and a lens is on the mount. On E143,
  E146 and E147 (since 2026-10-29) and on E144 and E148 (since 2026-12-24, `docs/hle-gaps/4.4.md` 4.4.21) and E118
  (4.4.26) it is there natively by default: the lens tasks, the lens driver and its serial driver LENS_SSC run against a
  model of the lens serial controller (`src/dev/lensssc.mjs`), S-LENSMCU (`src/lab/lensmcu.mjs`) answers its frames as
  the 12-40mm F2.8 PRO, the zoom ring and the lens lock pin switch fw_121c reach the driver, and on E143 the camera
  application, which learns of the lens from the lens module, forwards the touches to the GUI itself
  (`docs/hle-gaps/4.4.md` 4.4.2; E146's and E147's driver addresses are read by `src/fw/facts.mjs` lensDriver, 4.4.3,
  and since 2026-11-14 their touch panel runs and their application forwards the touches too, 4.4.4).
  `OM_EMU_LENS=stand-in` (the page's `?lens=stand-in`) takes S-LENS instead. E139, E134, E125, E137, E140 and E142 have
  S-LENS unless `OM_EMU_LENS=native` (`?lens=native`) asks for their own lens driver (`docs/model-survey.md` finding
  220), and the 7 other bodies always have it: an attach flag, a lens-ready byte and a 12-40mm F2.8 PRO record, so the
  screen shows S-AF and the AF target; that lens is locked on the mount (its lens lock switch reads released), so the
  application takes the dials and forwards the touches itself, as with the native lens (`docs/hle-gaps/4.7.md` 4.7.57,
  `docs/hle-gaps/4.4.md` 4.4.14). With the switch left pressed (the mutant `slens-unlocked`) it refuses the dials and
  counts no lens attached for its touch path, which S-TOUCHMAP then stands in for. A touch reaches the driver through
  S-TPREG, which answers the controller the driver reads: E143's at slave `0x70`, and since 2026-11-02 the E144 family's
  at `0x48` (`src/lab/touchpanel.mjs`; `docs/model-survey.md` finding 75), since 2026-11-10 the E118 family's too
  (findings 84 to 89), where a tap on the touch mode icon or in the super control panel reaches the GUI as on E143. E146
  and E147 have E143's controller and run their touch task since 2026-11-14 (`docs/hle-gaps/4.4.md` 4.4.4): their
  driver's close waits for the touch task before its release, so with `--touch off` their display switch stops at its
  re-entry check, and the error says to run with the touch on.
- On E146 and E147 the application's start and a display switch end with lab time run on while the GUI task or one of
  the application's event tasks sleeps (H-CHAINREST, at most 200 ms in 1 ms slices): their touch driver sleeps 1 ms each
  time it wakes the controller, and a step that ended at its settle ended before the screen was built. So their start on
  the TFT ends on the shooting screen with a published frame, as E143's, and the eye sensor and the LV button switch the
  display both ways (`FIDELITY-NOTES.md` 1.6; X, `test/test_dispswitch.mjs`). The same rest follows a tick that
  delivered a stand-in's reply (an idle slice's or a step's end), so a chain of replies, as TAKE's power-on through
  start under control camapp 3, ends in the tick that started it (`docs/hle-gaps/4.1.md` 4.1.39). On every body under
  control camapp 3 the application's own display switch also runs lab time on, by the same slices and bound, while it
  has made no output change and one of its transactions has no answer, as during a movie recording on E143
  (`docs/hle-gaps/4.4.md` 4.4.5). An HDMI plug's step there runs on until the application's second output change is
  done, at most 2 s (`docs/hle-gaps/4.9.md` 4.9.3).
- A half press in focus shows the green AF frame and focus mark. They are CPU 3's (its task DISP_FRAME draws them into
  the TFT's face-frame plane), so S-DISPFRAME runs DISP_FRAME on the lab CPU for each post to it, S-TAKEFRAME sets the
  frame display mode the TAKE module would, S-AFOSD uploads the indicator and the AF frame the AF module would (not on
  the native TAKE route, where the AF library uploads its own), and the VSC model shows the plane under the opt-in A19
  (`docs/om1-shutter-spec.md` section 7 item 50). A full press clears the GUI's information for the capture and the rec
  view; during the rec view S-RECVIEW holds S-SCENE's frame of the capture on the live-view plane, and on E143, E146 and
  E147 draws the picture into the rec view's own plane, IMG2 (the lab develops no image; `docs/hle-gaps/4.1.md` 4.1.53).
- With the camera's subject detection on (MODE_SUBJECT_DETECT, settings id 1682 on E143 and E146 and 1712 on E147: 1
  motorsports .. 5 animals, and 6 humans on E146 and E147; a subject of any of them can be added to the scene,
  `docs/om1-subject-spec.md` section 8; the debug API's token `SET:1682=1` sets it) and S-SCENE's live view showing
  a subject of that kind (the moving preset's rider and the race preset's two motorcycles stand for motorsports, the
  motorcycles' helmets for their parts),
  DISP_FRAME draws subject frames on it natively from MDET's own frame table: CPU 3's MDET_DL code runs natively, on its
  own core by default and on the lab CPU with `--cpu3 stand-in` (S-MDETDL; `src/lab/mdet.mjs`; the network's weights are
  loaded onto the bus from the user's firmware, `docs/hle-gaps/4.3.md` 4.3.99): TAKE's start and change of kind (its own
  on TAKE's native route, the default; S-TAKEMDET's with `--take stand-in`), S-TAKEMDET's YC frame offer per tick and
  scene step, the DML engine's register images and IRQ 285 (S-DML, `src/dev/dml.mjs`; the debug API's `dml` op shows the
  last run's image), MDET's own post-processing and LAF, which writes the frame table and its aspect pair and posts
  UP_FACE; TAKE itself sets the frame mode's subject bit while MDET runs, on the stand-in route S-TAKEFRAME
  (`docs/hle-gaps/4.1.md` 4.1.32). The engine runs no network: S-DML writes S-SCENE's subjects of the kind as its
  records, and MDET's own stabilisation reports them from the seventh offer, so the first frame comes with it (seven
  WAITs of a frame step in an `--idle off` session); the frames follow the subject as it moves and go when the setting
  is off (`docs/om1-subject-spec.md` 5.3 to 5.5). With several subjects each is a frame; MDET's own combination pairs
  each helmet with its motorcycle (5.6). The subject under the camera's AF target (the centre by default; H-FCSAF runs
  the AF library's init steps that give LAF that area) becomes LAF's main-subject candidate natively. LAF's chase cycle,
  which sets the main and part frames, starts from take_mov's LAF requests, built from TAKE_MOV's EMS1 state (5.7, 5.8).
  On TAKE's native route it runs on the through image's frames while detection is on (`--lv-frames auto`, the default):
  the camera draws its main-subject frame, and that of its part, and S1 focuses there (`docs/hle-gaps/4.2.md` 4.2.21,
  `docs/hle-gaps/4.4.md` 4.4.24). With `--lv-frames off` neither frame is drawn. The PDT / TRC unit has a register model
  (S-PDT, `src/dev/pdt.mjs`; the debug API's `pdt` op), the boot chain's MDET, PDT and TRC init steps run (H-MDETINIT)
  and LAF's start runs PDT's and TRC's tasks natively, opening both drivers. TAKE's message 81, which LAF's tracking
  status posts, is taken by TAKE_FUNC on the native route (`docs/hle-gaps/4.1.md` 4.1.32); the lab clears the tracking
  bits it hands take_mov where the through image's frames do not run. With `--take stand-in` it stays in TAKE's queue;
  served in a test it gives take_mov its LAF mode and starts and ends LAF's PDT / TRC side natively (5.9). EMS1,
  take_mov's per-frame engine, has a register model too (S-EMS1, `src/dev/ems1.mjs`; the debug API's `ems1` op); a
  session makes EMS1 jobs with subject detection on, one a frame (`docs/hle-gaps/4.2.md` 4.2.21), in C-AF + TR with
  `--lv-frames on` (`docs/hle-gaps/4.4.md` 4.4.23) and at a handheld High Res Shot (`docs/hle-gaps/4.3.md` 4.3.104). On
  a body without MDET_DL, S-SUBJECT (`src/lab/subject.mjs`) would write the table itself (none today; spec 5.1).
- With the control op camapp at 2 a new session runs the HLS components too (off otherwise: the GUI then shows its
  shooting panel over a black image area): S-CAMAPP starts the OXF main thread (task 57 HIGHLEVEL_MAIN), S-BOOTDONE
  sends the camera base and the still-shooting category the events the modules' start would bring, so the shoot mode and
  Cmp_ShootingComponent are created natively, and S-CPU3 takes their remote calls to CPU 3 off the ring. With the
  control op camapp at 3 (E143) the components run with their transaction path native as well: the OXF main thread
  starts before the HighLevel init, S-TRAACK and S-RPC let every transaction reach the components, which answer them
  (the application's own TRA 415 and the mode change's 420 boot them, so no S-BOOTDONE; the HDMI plug's TRA 588 is
  theirs, so no S-OUTDEV), and the VSC's histogram unit, which they start, ends each run natively (A-VSCHIST-1 and
  A-VSCHIST-2; S-HISTEND runs the lab clock to the end in DISPLAY cmd 15's wait, `docs/hle-gaps/4.2.md` 4.2.1), its bins
  counted from the plane it measures (A-VSCHIST-4 to A-VSCHIST-6, 4.2.7): with S-SCENE's live view the shooting screen's
  histogram follows the scene (drawn by OSD_DRAW_CPU2 with `--cpu2 native`). The menu and playback (No Picture) run past
  udf07 and the imgpro unit `0x9c600000`: its model computes the fills (S-IMGPRO, A-IMGPRO-1; `src/dev/imgpro.mjs`) and
  kind 13's rectangle copy (A-IMGPRO-2, the index view's, `docs/hle-gaps/4.8.md` 4.8.37), H-IMGPROINIT attaches its IRQ
  and S-STAGE9 sets the image stage the play buffer waits for (`docs/hle-gaps/4.3a.md` 4.3.1). The TFT composes with the
  histogram's registers under the opt-in A-VSCHIST-3 (`docs/hle-gaps/4.2.md` 4.2.4). Since 2026-12-03 it is E143's
  default (`--camapp auto`, the players' and `bin/session.mjs`'s default, and the browser player's: control camapp 3 on
  E143, and on E146 and E147 since 2026-12-05 (`docs/hle-gaps/4.1.md` 4.1.41), 1 on every other body;
  `src/lab/camapp.mjs` CAMAPP_DEFAULT), with the play module native and S-TAKEPIC on, so a release is the native
  sequence's from S1 to its standby (S-TAKERDY, the AF's result (S-FCSREQ, or S-AFRESULT with `--take stand-in`),
  S-TAKEPIC, S-TAKECMPL, S-TAKEFREE; with `--take stand-in` also S-THRTAKEOVER for the first S1 after the start) and
  S-RELSEQ, S-TRAACK, S-MOVAREA, S-AFLOCK and S-SEQSTANDBY are not in use there; `--camapp 1` (or control camapp 1)
  keeps camapp 1's session for comparison, and a `--replay` of a session.json that names another camapp is refused (a
  log of play before that day names 1). On every body before the OM-1 `--camapp 3` takes single pictures by the native
  sequence (since 2026-12-25 on E144, E148, E139 and E134, since 2026-12-26 on the others, since 2026-12-28 on E118,
  E120 and E122), with the self timers (the custom one of E125, E118, E120 and E122 at both values of its setting 678),
  the rec view and MENU, the sequential drives of both shutters, Pro Capture, the AE bracket (AP's too), the WB and ISO
  brackets, HDR bracketing, HDR1 and HDR2, the ART bracket, a multiple exposure, BULB and LIVE TIME, and Focus BKT where
  the lens is native, on the bodies whose application has them (`docs/model-survey.md` findings 192, 198, 199, 207, 209,
  210, 214 to 216, 219 and 220). LIVE COMP stops by name after its first frame, and High Res Shot, Focus Stacking, the
  FL bracket and E120's HDR1 stop by name too. PLAY shows the pictures by the native play module on the 13 bodies
  outside the E118 family (finding 213), and through S-PLAYSEQ on E118, E120 and E122 (finding 216). Golden's Player
  scenarios run to their end under it; the end states that differ from camapp 1's are read to their causes in
  `docs/hle-gaps/4.3.md` 4.3.24 to 4.3.30. Its LV and eye-sensor switch is the firmware's own output change (the
  application stops the histogram and sends the GUI 131, the GUI's output change sends TRA 588, CapIod opens the device;
  no OPEN, H-RESEND or H-CONNECT of the lab's), after which the EVF's OSD planes are at level 101 (PLANC `0xca`), drawn
  under camapp 3's A-EVFLEVEL-1 (the level as the OSD's own brightness, I; `docs/hle-gaps/4.3.md` 4.3.29). The AF
  module's event service SERV_MAIN runs from the bring-up (H-SERVSTART, 4.3.31; on E146 and E147 too, 4.3.42), so a
  session takes more than four full shots (eight checked; before it, the fifth stopped on its full queue). The mode
  dial's Movie runs on it with the audio port's RX recording silence (A-AUDIO-2, `docs/hle-gaps/4.1.md` 4.1.26, or the
  tone a `sound:` token asks for, S-SOUNDIN, `docs/hle-gaps/4.5.md` 4.5.6; before, it stopped at the RX open, 4.1.25); a
  movie recording there leaves a file (`docs/hle-gaps/4.3.md` 4.3.81). With the Player's `camapp_play_native` (auto: on
  with camapp 3 where the body's rules read the play module) the play module runs natively too (H-PLAYSTART,
  `src/lab/playmod.mjs`; S-PLAYSEQ, S-PLAYCOMP and S-PLAYVIEW not installed): PLAY loads and parses the picture and
  shows its view, decoded by the firmware's own request on the model of the image library's pipeline block and JPEG
  codec (S-IMGPIPE, `src/dev/imgpipe.mjs`: the lab's baseline decoder, the scaling under A-IMGPIPE-2, the time
  A-IMGPIPE-1), the lab's stream carrying the firmware's own Huffman tables (A-JPEGDHT-1); a request with a
  pre-reduction (INFO's detail view) runs on the block's reduction unit, its samples averaged per block under
  A-IMGPIPE-8 (`docs/hle-gaps/4.1.md` 4.1.45), at the request's x (A-IMGPIPE-9), and a file above 256 KB is decoded in
  the parts the play module loads (A-IMGPIPE-10, 4.1.51), and that view draws its four histograms (Y, R, G, B) from the
  VSC unit's bins over the decoded view (`docs/hle-gaps/4.8.md` 4.8.11, 4.8.13, `docs/hle-gaps/4.2.md` 4.2.7); its
  clipped areas blink orange and blue (A-HILIGHT-2, `docs/hle-gaps/4.2.md` 4.2.10; on the other bodies A-HILIGHT-3,
  steady on E118, E120 and E122, `docs/model-survey.md` finding 181). The main dial's enlarged view, its navigator and
  the arrows run on the same block from the view decode's work buffer (A-IMGPIPE-14, A-IMGPIPE-15,
  `docs/hle-gaps/4.8.md` 4.8.40). JPEG Edit's Resize saves a new file, encoded on the same block (A-IMGPIPE-11 to -13,
  `docs/hle-gaps/4.3.md` 4.3.62), and so do Trim and Aspect (4.3.69) and Black & White, Sepia and Saturation where the
  picture's width is a multiple of 16 and its height of 8, as the lab's 4:3 picture's are (A-IMGPIPE-18, A-IMGPIPE-19,
  `docs/hle-gaps/4.8.md` 4.8.42). The wizard's Rotate and a picture with an Orientation are drawn turned by the block's
  output direction (A-IMGPIPE-16, -17, 4.8.41). On the 13 bodies of the E144 family's boards the module runs the same
  way on S-IMGPIPEOLD (`src/dev/imgpipeold.mjs`, `docs/model-survey.md` finding 213). JPEG Edit saves its new files
  there too (S-IMGENCOLD, finding 223). With full-size files (`--jpeg full`) Saturation can still stop the session on
  E144 and E148, as can some of Aspect's choices on E148. The slideshow runs on E142, E145, E130 and E125.
- The mode dial shows each position by the firmware's name for it: UI_IN's dial table gives the position's mode code and
  the build names the codes (fact `mode_dial`, `src/fw/facts.mjs` modeDial), so E143's positions 0..9 are S, M, B,
  C1..C4 (MY_MODE1..4), Movie, P and A (`docs/om1-input-spec.md` section 2). A session starts with the dial at P, the
  mode its start takes from the store. The application takes each change and the settings store changes mode natively,
  so the shooting screen shows the position's mode: P, A, S, M and B with their exposure readouts, P marked C1..C4 (the
  custom banks, on the blank store P with RAW), the movie screen at Movie; OK and the menus work away from P too. On the
  bodies outside the E143 family a change may ask the strobe's charge task to charge and waits for it, so the lab starts
  that task (H-STBCHARGE, `docs/model-survey.md` finding 172; on E143, E146 and E147 for a flash on the shoe,
  `docs/hle-gaps/4.7.md` 4.7.66). The mode changes also need the store's own module init (without it a change committed
  0 into most settings, `docs/om1-settings-spec.md` section 2.2). The lab runs it between the registry bootstrap and the
  DB init: on E143, E146, E147, E144, E148 and E139 within the boot's whole settings init chain (`docs/hle-gaps/4.6.md`
  4.6.9), on the other bodies alone (H-STOREINIT). The page's arrows and PageUp / PageDown step the dial, wrapping (the
  body's ends are not known); a click on its ring picks a position.
- The OM-3's creative dial (E147; control `creative_dial`, the page's key Y) is UI_IN's position switch `0x1906`, one
  bit per position. `{"type": "switch", "id": "creative_dial", "value": K}` turns it to position K (0..4), `"step": N`
  turns it N positions on, wrapping, and a key press one on. Each turn sets the picture-mode family, setting 897
  (`MODE_COLORTONE_DIAL`; the families by name in `analysis/caduceus-om3/README.md` 8.3), natively, and the application
  opens that family's Picture Mode page: positions 0..4 give 988 (MONO), 901 (COLOR), 898 (no page; the screen stays as
  it was), 899 (ART) and 900 (the Color Creator, CRT) (X, `test/test_cdial.mjs`). The labels follow those pages;
  Caduceus for OM-3's camera report names the body's four positions CRT, ART, COLOR and MONO with the same families, and
  898 none of them. A session starts at position 1 (COLOR); `--creative-dial K` (the browser's `?creative_dial=K`, K in
  decimal digits: an empty or other value is refused, not taken as 0) starts it at K, which the start reads (position 3
  starts with 899). A power-on after the power lever's off starts it where it was turned (3 stays 3, family 899; the
  status's `carried`), as the kept state's paragraph above says; a restart starts it at 1 or K again. The status gives
  the position (`creative_dial`) and the labels (`creative_dial_positions`). The PEN-F (E122) has the dial too: its
  positions are MONO, COLOR, NEUTRAL, ART and CRT and set setting 906 to 976, 910, 907, 908 and 909 (X,
  `test/test_cdial.mjs`; `docs/model-survey.md` finding 174); a turn while one of their pages is open is acted on when
  the page closes. On E142 the code is a switch of two positions, Profile Control (below). On the other bodies the
  tables lack it, and the input is refused with that reason.
- The PEN-F's exposure compensation dial (E122; control `comp_dial`) is UI_IN's position switch `0x1905` with 19
  positions, +3.0 EV at 0 to -3.0 EV at 18 in thirds: `{"type": "switch", "id": "comp_dial", "value": K}`, `"step": N`,
  or `switch:comp_dial=K` in `bin/session.mjs`. A session starts at 9, 0 EV; the status gives `comp_dial` and
  `comp_dial_positions`, and a power-on after the power lever's off starts it where it was (X,
  `test/test_compdial.mjs`).
- The pop-up strobe (E140, E130, E120, E142 and E133; control `strobe`, a button on the page there): `switch:strobe=1`
  raises it, 0 closes it, a key press moves it. A session starts with it closed. It is the switch only: nothing lifts,
  charges or fires (`docs/model-survey.md` finding 180).
- The OM-3's still / movie switch (E147) is UI_IN's position switch `0x1909` on three bits. At its positions 0 and 1 the
  application reads its movie mode (setting 44, `MODE_MOVIE`, which E143 sets at the mode dial's Movie) and gives the
  shooting sequence no release keys; at 2 it reads stills. E147's sessions start it at 2 (`src/fw/models.mjs`
  switch_idle, `docs/hle-gaps/4.1.md` 4.1.13); before 2026-11-13 they started at 1, in movie mode. Since 2026-11-14 it is an
  input (control `still_movie`, the page's key U): `{"type": "switch", "id": "still_movie", "value": K}` (K 0..2),
  `"step": N`, a key press one on, `bin/session.mjs`'s `switch:still_movie=K`. UI_IN gives its positions the levels 3, 2
  and 1 and the firmware names its event EV_CHANGE_ACTION_DIAL; the mode reader takes the levels 2 and 3 as the shooting
  mode 10, the mode dial's MOVIE code on E143 and E146 (D), and setting 44 reads 1 at positions 0 and 1 and 0 at 2 (X,
  `test/test_smswitch.mjs`). The application takes the level as its API_ACTION_DIAL value, which the firmware names 1
  STILL, 2 MOVIE and 3 SQ, and keeps the value less one in setting 2188 (`MODE_ACTION_DIAL`), which picks the S&Q movie
  quality where it is 2: the positions are S&Q, movie and stills (`docs/hle-gaps/4.1.md` 4.1.46). REC at S&Q needs the
  creative dial at its centre (position 2); a session starts at COLOR (1), where the camera asks for it
  (`docs/hle-gaps/4.3.md` 4.3.64). The camera's start sets 44 and 2188 from the switch, on a blank store and on the kept
  state alike (X). A power-on after the power lever's off starts it where it was (the status's `still_movie`,
  `carried`); a restart starts it at 2.
- The E-P7's Shortcut button (E142, top plate beside REC; control `shortcut`, the page's key 6) is UI_IN key `0x1224`,
  whose events the build names EV_PRESS_ / EV_RELEASE_CUSTOM7_KEY. A press from the shooting screen opens the Colour
  Profile page (GUI state SS_MENU_LV/ID_ST_PROFILE_SELECT_MENU), on MONO on a blank camera (Left goes to COLOR); with
  the Profile Control switch (`0x1906`, one bit on E142; control `profile_control`, `switch:profile_control=V`) at its
  other position, at which a blank session does not start, the same press opens a Super Control Panel detail page
  instead (X, `test/test_shortcut.mjs`). It is wired wherever a body's tables hold `0x1224` as a key: E142 and E144,
  E130, E140, E137, E148, E134, E125, E118 and E120, where which button it is was not read, except on E118 (Fn3, by the
  viewfinder: `src/lab/playui.mjs` BODY_CONTROLS); E143's tables lack it, and the input is refused with that reason.
- The battery grip's detect switch (E118, E137 and E144; control `grip`, UI_IN switch `0x2001`): `switch:grip=1` puts a
  grip there, 0 none, the start. The application takes the grip's sub dial (`grip1_sub_dial`) only with it.
- The other bodies' unnamed keys are controls named by the EV names their builds give the codes (since 2026-12-13,
  `docs/hle-gaps/4.7.md` 4.7.29): `custom_key` (`0x1208`, EV_PRESS_CUSTOM_KEY) on E142, E130, E140 and E133, and
  E134's seven, `custom11` and `custom12` (`0x1232` / `0x1233`, EV_PRESS_CUSTOM11_KEY / _CUSTOM12_KEY) and `vcustom1`
  to `vcustom5` (`0x1238`..`0x123c`, EV_PRESS_VERTICAL_CUSTOM1_KEY.._5_KEY); `ael` (`0x120b`) is EV_PRESS_CUSTOM6_KEY
  on each body that holds it. They have no page key (the controls table's buttons); which physical button each is,
  is not read. From the shooting screen E134's `custom12` takes the GUI to SS_REC/ID_ST_SETVAL; the others left the GUI
  state and the frame as they were (X). Since 2026-12-14 (`docs/hle-gaps/4.7.md` 4.7.39) also `zoom_up` (`0x000a`,
  EV_PRESS_ZOOMUP_KEY on E129, E145 and E132; held without an EV name on E125, E118, E120 and E122) and `grip2_ok`,
  `grip2_up`, `grip2_down`, `grip2_left`, `grip2_right` (`0x2008`..`0x200c`, named GRIP2_OK..RIGHT on E129, held on
  E139 and E125 only), each wired where the body's tables hold the code; every type-2 key with a code on the 19 bodies
  now has a row. Pressed after the start, UI_IN posts each row's press and release codes. On E139 `grip2_ok` takes
  the GUI to SS_MENU_LV/ID_ST_MENU_DTL_SCP, `grip2_down` and `grip2_right` to SS_REC/ID_ST_SETVAL and `grip2_left` to
  SS_MENU_LV/ID_ST_MENU_DIRECT, `grip2_up` changes nothing; on E125 `grip2_ok` goes to MENU_DTL_SCP; `zoom_up` changes
  the frame but not the GUI state on E129 and E145 and nothing on E122 and E125 (X). The inject row `vjs_ok`
  (`0x1237`, EV_PRESS_VERTICAL_JOYSTICK_OK_KEY, H-JSINJECT) and the directions `vjs_up` .. `vjs_dr` (`0x1236`, no EV
  name) are wired on E134, whose joystick decoder has two multi-selectors, and refused with the reason elsewhere (E139's
  has one). They post their codes; at the start the application's vertical lock drops them (setting 15266 = 1, 4.7.49).
  On E134 and E139 `js_press` and `js_left` post theirs and move the AF target (H-JSINIT).
- REC records with the mode dial at Movie (position 7) once the LLPSW firmware key is released (with the native lens it
  reads released from the start: the lens is locked on the mount, and pressing it detaches the lens); while it records,
  the GUI shows its movie recording screen (the card, a red REC mark with the recording's time, the time left (going
  down on E143, E146 and E147, S-MOVLEFT), the time code (counting there, S-MOVFRAMES), the movie mode, shutter,
  aperture and a blinking ISO). The stop leaves a .MOV on the card (S-MOVFILE, `docs/hle-gaps/4.3.md` 4.3.81: the
  recording's length, rate, size and sound; its picture is one frame of the scene, held until the light or the exposure
  changes, A-MOVPIC; the older bodies `docs/model-survey.md` findings 203 and 205), whose view PLAY shows
  (`docs/hle-gaps/4.8.md` 4.8.46; Play Movie plays it, with its pause, steps, search and volume, 4.8.57, 4.8.58; a step
  or a search stops the session in a movie recorded with v2026.12.27 or earlier and kept on a card; Movie Edit takes a
  still out of a 4K movie and trims one (but for a very long one of a very detailed scene, A-MOVPIC), 4.8.59; on the
  older bodies S-MOVPLAY plays it, with the same keys and its sound, 4.8.61); on E143, E146 and E147 a recording shorter
  than the camera keeps (about a second) leaves none.
- OK opens the Super Control Panel, MENU the menu (the live view stops behind it, S-THROUGH; closing it skips the
  settings' flash save where no state is kept, S-SETSAVE; with S-NVRAM, the player's default, the firmware saves them,
  on some bodies only at the power lever's off (The camera's kept state, above); on every other ported body too since
  2026-11-02, its pages navigated natively, `docs/model-survey.md` findings 66 to 68), PLAY playback (the pictures on
  the card, newest first, whoever put them there, through S-PLAYSEQ, S-PLAYCOMP and S-PLAYVIEW, which shows each file as
  decoded by the lab, `docs/hle-gaps/4.8.md` 4.8.53; left and right move between them, up and down ten at a time on
  E130, E133, E140 and E142; the main dial one way (T on the TGs, Fn on E133) enlarges the picture, and the other way (W
  on the TGs, Exposure on E133) opens the index view and the calendar behind it (`docs/hle-gaps/4.8.md` 4.8.47 to
  4.8.49, 4.8.52); INFO shows the detail view, PLAY or S1 returns; "No Picture" before any; since 2026-11-11 Delete
  erases the picture shown by the firmware's own attribute and object delete, H-OBJDEL, on the bodies of
  `test/test_erase.mjs` ERASE_NATIVE, S-CARD setting the first slot's media status OK and S-PLAYCOMP's isProtect
  answering the picture's lock, S-PLAYVIEW released after the last, `docs/model-survey.md` findings 137 to 140; S1 and
  S2 after playback take the next picture on all of them, S-SEQSTANDBY at endShootingService's gate,
  `test/test_shotplay.mjs`, finding 171; since 2026-11-16 on E143, E146, E147 and E148 the playback menu's Erase All
  erases every picture but the locked ones through the media control's command 3, the picture file API's erase all and
  the DCF edit's ALL_DELETE, S-MDACTRL's erase all, `test/test_eraseall.mjs`, `docs/hle-gaps/4.8.md` 4.8.15), and LV or
  the eye sensor switches to the EVF with the application re-entering the screen (S-OUTDISP). EVF Adjust shows itself in
  the viewfinder and Monitor Adjust on the monitor, whichever is in use (under camapp 1 through S-TRAACK,
  `docs/hle-gaps/4.9.md` 4.9.11). On ten older bodies the menu opens on the monitor whatever the eye sensor says, and
  the eye at the finder closes it (4.9.13). The application creates the GUI itself (H-GUIBYAPP), so the EVF shows its
  information and bottom bar in every frame.

## Run

```sh
sh emu/play.sh                                   # the interactive player (bin/play.mjs) in the browser
node emu/bin/play.mjs --no-browser --idle off    # its server alone (HTTP API; --debug-api for the debug tokens and
                                                 # the live debug route, below)
node emu/bin/play.mjs --hdmi on                  # with the HDMI port; the input {"type": "hdmi", "action": "plug"}
node emu/bin/play.mjs --audio off                # without the audio hardware (on by default on E143, E146
                                                 # and E147: --audio auto)
node emu/bin/play.mjs --model E144 --audio on    # the audio hardware on E134, E137, E139, E144 or E148 (off by default;
                                                 # docs/hle-gaps/4.5.md 4.5.11)
node emu/bin/play.mjs --speaker-drc on           # the sound IC's level control on the speaker, which the camera has on
                                                 # (E143, E146, E147; off by default; bin/session.mjs too;
                                                 # docs/hle-gaps/4.5.md 4.5.10)
node emu/bin/play.mjs --rotate off               # without PER_ROTATE (on by default on a body with the accelerometer)
node emu/bin/play.mjs --model E147 --creative-dial 3
                                                 # the creative dial's start position (E147: 0 MONO, 1 COLOR,
                                                 # the default, 2, 3 ART, 4 CRT)
node emu/bin/play.mjs --held menu                # MENU held through the power-on, released once the start is done:
                                                 # Monitor Adjust's OK, INFO, OK then opens the hidden service
                                                 # screens (H-STARTKEY; docs/hle-gaps/4.6.md 4.6.5)
node emu/bin/play.mjs --take probe               # TAKE_FUNC and TAKE_FUNC_CP natively with recording stand-ins (E143,
                                                 # off by default; docs/hle-gaps/4.1.md 4.1.4)
                                                 # and TAKE_MAIN / TAKE_MAIN_CP (4.1.7): with control camapp 3 S1's
                                                 # take request reaches TAKE_MAIN natively; STB_EXTERNAL answers
                                                 # over the empty hot shoe (S-HOTSHOE, 4.12.1); TAKE_FOCUS runs
                                                 # natively (H-TAKEFOCUS) and S1 stops at EXP_MOVIE (4.1.8);
                                                 # cam.c's first init (H-CAMINIT) and, with --cpu2 native, EXP
                                                 # (H-EXPINIT): EXP_MOVIE waits for the frame events (4.2.3);
                                                 # with the Player's cam_fe (no option) cam.c's second init
                                                 # and the camera front end as devices
                                                 # (H-CAMINIT2, S-CAMFE; 4.2.5, 4.2.27)
node emu/bin/play.mjs --take native              # the probe's tasks and TAKE_MOV (H-TAKEMOV) with S-TAKEAE
                                                 # (TAKE_EXPOSE's frame-bound work), S-FCSREQ (FCS_MOVIE's and
                                                 # FCS_IP's replies, the AF's result and end at S1) and
                                                 # S-TAKEPIC's capture before TAKE_MAIN (E143; docs/hle-gaps/
                                                 # 4.1.md 4.1.28, 4.1.29): full shots at the default lever
                                                 # (SW_1, S-AF) with TAKE_MAIN's own take-ready and stop, the
                                                 # menu's close and the return from playback, REC at Movie;
                                                 # the power-on's through start (S-THRREADY, 4.1.31) and the
                                                 # start's S-EXPOSE at the shooting screen (4.1.32). E143's
                                                 # default since 2026-12-04 through --take auto (native under
                                                 # control camapp 3 with S-TAKEPIC and CPUs 1, 2, 3 native,
                                                 # else stand-in; 4.1.32); its frame mode mirrors the subject
                                                 # frames only at the monitor's selfie position 4 (A-MONPINS-1;
                                                 # the start is at the normal one, A-MONPINS-2, 4.7.24);
                                                 # with the Player's take_still (no option) S2's take-picture
                                                 # request goes to TAKE_MAIN's still states, natively to
                                                 # StlEnd2 with S-TAKEPIC at StlTake's capture (H-STBSEQ,
                                                 # S-STLCAP, S-TAKEBC; 4.1.33); with --lv-frames
                                                 # on the through image's frames run, without data
                                                 # (S-THRSRC, docs/hle-gaps/4.2.md 4.2.18, 4.2.21)
node emu/bin/play.mjs --model E146 --take native --camapp 3 --cpu2 native --cpu3 native
                                                 # the same route on E146 or E147 (4.1.34): CPUs 2 and 3 native,
                                                 # at the lever's SW_1 as on E143 (4.1.38); their default since
                                                 # 2026-12-05 (4.1.41: camapp 3, CPUs 2 and 3 native, so auto
                                                 # gives it), with take_still's still states (4.1.35)
node emu/bin/play.mjs --take stand-in            # S-TAKERDY's route: TAKE's tasks not run, S-MODACK answering
                                                 # TAKE_FUNC's and TAKE_EXEC's queues (E143's default before
                                                 # 2026-12-04, E146's and E147's before 2026-12-05)
node emu/bin/play.mjs --cpu2 native              # CPU 2 on the machine's second core from its entry (default on
                                                 # E143 via --cpu2 auto, and on E146 and E147 since 2026-12-05
                                                 # with CPU 3, 4.1.41; --cpu2 stand-in restores S-CPU2;
                                                 # docs/hle-gaps/4.6.md 4.6.1)
                                                 # with CPU 0's CPUCONN (H-CPUCONN0), USTART_L2 stood in
                                                 # (H-CPU2LOADER) and CPU 2's queue tasks (H-CPU2TASKS), among them
                                                 # OSD_DRAW_CPU2, which draws the histogram under control camapp 3
                                                 # (4.6.2)
node emu/bin/play.mjs --loader native            # CPU 2 reads the boot's ten sections from the serial NOR
                                                 # flash itself and their constructors run on CPUs 0 and 1
                                                 # beside CPU 0's start; a patch whose code runs before
                                                 # its section is loaded stops there with the section
                                                 # named (E143, E146, E147; off by default;
                                                 # bin/session.mjs too; docs/hle-gaps/4.6.md 4.6.34,
                                                 # 4.6.38)
node emu/bin/play.mjs --lv-frames on             # the live view's frames through TAKE's frame sequencer, and with
                                                 # subject detection or C-AF + TR the camera's own tracking and its
                                                 # frame; with --mvr native a recording's frames too (E143, E146, E147;
                                                 # slower; bin/session.mjs too). The default, auto, does so while
                                                 # subject detection is on with the scene's live view, and S1 then
                                                 # focuses on the subject the camera chose; off never does
                                                 # (docs/hle-gaps/4.2.md 4.2.21, 4.2.23, 4.4.md 4.4.23, 4.4.24)
node emu/bin/play.mjs --af native                # C-AF by the camera's own phase AF task: with S1 held the lens follows
                                                 # the scene's distances (E143, E146, E147; slower; off by default;
                                                 # bin/session.mjs too; docs/hle-gaps/4.4.md 4.4.25)
node emu/bin/play.mjs --dml net                  # subject detection finds what the subject network in your
                                                 # firmware finds in the picture, not the scene's own subjects
                                                 # (E143, E146, E147; scene by default; bin/session.mjs
                                                 # too). auto does so only for a
                                                 # picture of your own with no subject marked. Each new picture
                                                 # takes one to two seconds, so a moving scene runs far slower than
                                                 # a camera. A weak subject can take 11 pictures to appear, and a
                                                 # frame may blink (docs/hle-gaps/4.6.md 4.6.42)
node emu/bin/play.mjs --jpeg blocks              # small, coarse picture files (1600 x 1200), for speed; default full:
                                                 # all the detail at the camera's size and quality. bin/session.mjs has
                                                 # blocks by default (docs/hle-gaps/4.3.md 4.3.113)
node emu/bin/play.mjs --wifi native              # the wireless manager and the A53's power manager on CPU 1, the lab
                                                 # answering for the A53: no Bluetooth (but see --ble), and a Wi-Fi
                                                 # only a script's own station can join (bin/session.mjs wifi:join;
                                                 # E143, E146, E147 under control camapp 3; off by default;
                                                 # docs/hle-gaps/4.10.md 4.10.15, 4.10.18, 4.10.20)
node emu/bin/session.mjs --wifi native --ble shutter ...  # a wireless shutter release of the lab's, or a phone with
                                                 # --ble phone, for the ble: tokens. It has no radio and connects to
                                                 # no real device (E143, E146, E147; docs/hle-gaps/4.10.md 4.10.21)
node emu/bin/play.mjs --irq any                  # interrupts at every instruction boundary PSW allows (H-IRQSTUB;
                                                 # ARCHITECTURE.md F03), the default and the only choice: the
                                                 # TB-layout look model (--irq tb, H-IRQGATE) was removed on
                                                 # 2026-12-14, so a log that names --irq tb is refused
node emu/bin/play.mjs --cpu3 native              # CPU 3 on a third core beside CPU 2 (default on E143,
                                                 # E146 and E147 via --cpu3 auto when CPU 2 is native;
                                                 # --cpu3 stand-in restores S-CPU3, S-DISPFRAME and
                                                 # S-MDETDL): its kernel and idle loop, DISP_FRAME and
                                                 # MDET's tasks on it (docs/hle-gaps/4.6.md 4.6.13, 4.6.15)
node emu/bin/play.mjs --cpu1 native              # CPU 1 on a further core beside CPU 2 and CPU 3 (default on E143,
                                                 # E146 and E147 via --cpu1 auto when CPU 2 is native; --cpu1
                                                 # stand-in leaves it out): its kernel and idle loop, segment 8's
                                                 # step, its boot-stage tasks, the A53's power manager (A53 off)
                                                 # and the AV middleware init with its tasks waiting
                                                 # (docs/hle-gaps/4.6.md 4.6.16, 4.6.17, 4.6.27). On E137,
                                                 # E144 and E148 only with --cpu1 native, and without CPU 2:
                                                 # its kernel, command loop and the calls CPU 0 posts to it, no
                                                 # boot-stage tasks (4.6.39) but the C3D driver's with
                                                 # --c3d model (docs/hle-gaps/4.12.md 4.12.2)
node emu/bin/play.mjs --mvr native               # TAKE's MOV_COMMAND, whole recordings included, at the
                                                 # movie recorder's MVR_MAIN on CPU 2, with stand-ins for
                                                 # the through's frames (unless --lv-frames on), its
                                                 # image stages and the AV middleware
                                                 # (H-MVRFRAME, S-MVRIMG, S-MVRAVM, S-MVRTHUMB);
                                                 # off by default; E143, E146 and E147
                                                 # (docs/hle-gaps/4.3.md 4.3.90, 4.3.112)
node emu/bin/play.mjs --mvr avm                  # the same, and the AV middleware's own tasks encode and write the
                                                 # recording's .MOV, with a stand-in for the encoder unit (S-VENC: its
                                                 # pictures are grey); off by default; E143, E146 and E147, CPU 1 native
                                                 # (docs/hle-gaps/4.3.md 4.3.115). High speed, OM-Log and HLG movies
                                                 # and E147's S&Q too; H.265 is refused (4.8.md 4.8.62). Interval
                                                 # Shooting's time-lapse movie needs no option: the camera writes it
                                                 # in every session, with one real picture in 15 frames
OM_EMU_REC_WB=develop node emu/bin/play.mjs      # a still is computed from its Bayer frame by the steps the
                                                 # camera's image library sets up, without its noise filter
                                                 # and sharpness (E143, E146, E147; slower;
                                                 # docs/hle-gaps/4.3.md 4.3.122, 4.3.126). On
                                                 # most bodies before the OM-1 with --camapp 3, for 4:3 pictures
                                                 # alone (docs/model-survey.md finding 224): E129 and E145 stop with
                                                 # the reason, E118, E120 and E122 keep the lab's picture
node emu/bin/play.mjs --c3d model                # E137, E144 and E148: the C3D driver's own tasks and OpenVG library
                                                 # on the C3D core's model (docs/c3d-spec.md), which draw Color
                                                 # Creator's wheel. CPU 1 is then native by itself; the model's
                                                 # .BIN is read from fw/ or $OM_FW_DIR. bin/play.mjs only:
                                                 # host/session.mjs and the browser player do not take it.
                                                 # Only that screen is checked: another of the driver's screens
                                                 # can ask for what the model refuses (Art Filter does), which
                                                 # ends the session with the reason
                                                 # (docs/hle-gaps/4.12.md 4.12.2)
node emu/bin/play.mjs --dsp model                # E143, E146 and E147: Live ND's, Live GND's and LIVE COMP's DSP jobs
                                                 # by their own programs, half a minute and more a picture; off by
                                                 # default; bin/play.mjs only (docs/hle-gaps/4.6.md 4.6.41)
node emu/bin/play.mjs --time lab                 # the lab clock alone; machine-owned time is the default since
                                                 # 2026-12-03 (src/dev/sched.mjs): every core's instructions move
                                                 # the lab clock, --insn-ns NS each (2 by default, A-INSNTIME); the
                                                 # web player's ?time=lab; session.json's args record it and a
                                                 # --replay naming the other time is refused
OM_EMU_LENS=native sh emu/play.sh --model E139   # the body's own lens driver on E139, E134, E125, E137, E140 or E142
                                                 # (docs/model-survey.md finding 220)
OM_EMU_LENS=stand-in sh emu/play.sh              # S-LENS in place of the native lens (S-LENSMCU, the default on
                                                 # E143, E146, E147, E144, E148 and E118)
sh emu/play.sh --lens olympus-12-50-3.5-6.3      # a lens of src/lab/lenses.mjs on the mount, the scene held to it
                                                 # (OM_EMU_LENS_MODEL; the browser player's ?lens_model=); none asked
                                                 # for: the 12-40mm; --lens list shows all the lenses
OM_EMU_SCPU=native sh emu/play.sh                # E143's, E146's and E147's sub-CPU as its own firmware on the
                                                 # STM32L4 machine in place of S-SCPUDEV (the SCPU block
                                                 # from unpacked/, else from the .BIN in fw/ or $OM_FW_DIR)
sh emu/play.sh --nvram off                       # a blank camera at each start (S-SETSAVE): the settings and the
                                                 # clock kept in ~/.om-emu/nvram-<model>.json are left alone
OM_EMU_NVRAM=/tmp/cam.json sh emu/play.sh        # keep the settings and the clock in another file (S-NVRAM; the
                                                 # default is ~/.om-emu/nvram-<model>.json)
OM_EMU_CARD=emu/out/card/E143.omsd sh emu/play.sh   # keep the card in another file (the default is
                                                 # ~/.om-emu/card-<model>.omsd; --card off for a blank one)
OM_EMU_CARD_SIZE=64 sh emu/play.sh --card off    # a blank 64 GiB SDXC card in place of the 8 GiB SDHC one, formatted
                                                 # exFAT by the firmware (docs/hle-gaps/4.8.md 4.8.6)
OM_EMU_CARD2=emu/out/card/E143-2.omsd sh emu/play.sh   # a card in the second slot too (E143, E146), kept in a file
                                                 # of its own; without it the second slot is empty (4.8.12)
node emu/bin/card.mjs new emu/out/card/E147.omsd --model E147   # a blank card E147's firmware formats (below)
node emu/bin/card.mjs put emu/out/card/E147.omsd mine.bin OM3MOD/LOOKS.BIN   # a file onto it; ls, get, mkdir, rm too
OM_EMU_CARD=emu/out/card/E147.omsd node emu/bin/play.mjs --model E147 --card-put OM3MOD/DEBUG.TXT=debug.txt
                                                 # files put on the kept card before the first session mounts it
node emu/bin/nav.mjs --png each 'DOWN OK MENU'     # a scripted menu session: a line and a PNG per step;
                                                 # SUBTAB:n is the Custom Menu's sub-tab n (0 the first) by
                                                 # RIGHT, DOWN and UP, on the Menu_Viewer bodies
                                                 # (time mode on but on E143: --time, --no-time)
node emu/bin/session.mjs --model E147 --script flow.txt  # a scripted play session, headless: a JSON line per step,
                                                 # expects, exit 1 on a failure (Scripted sessions; host/session.mjs
                                                 # is the supported scripting API)
node emu/bin/play.mjs --patch FILE                # the player on the stock blocks with FILE's patches (Patch overlays)
node emu/bin/play.mjs --main main.bin             # the player on a whole patched main code block (Patch overlays)
node emu/bin/play.mjs --patch FILE --loaded off   # the same with the whole block in DRAM (S-STALERAM off)
node emu/bin/play.mjs --patch FILE --sec-ready    # and audit it against the boot's staged section loading (Patch overlays)
node emu/bin/caf.mjs --model E148 still:1000 block:1000:200 still:1000   # continuous AF's hold or follow on a pretend subject (4.4.22)
node emu/bin/run.mjs all --trace emu/out/js      # the replayed scenarios, traced (37 labs, about 3 min)
node emu/bin/run.mjs stage2 --slice 1000000      # the same in budgeted continues of 1 M instructions
node emu/bin/golden.mjs check [--jobs N]         # emu against its own recorded outputs (golden.json), about 20 min
node emu/bin/modelcheck.mjs [MODEL ...]          # the ported models' smoke test: start, S1, S2, PLAY, INFO on TFT and EVF
node emu/bin/modelcheck.mjs --card-size 64       # the same with a blank 64 GiB SDXC card on each native card
node emu/bin/modelcheck.mjs --patch FILE E147     # the same path on one model's patched firmware (implies --no-port)
node emu/bin/port.mjs all                        # re-port every model after a change to the rules, src/lab or overrides
node emu/test/test_portgate.mjs                  # which E143 addresses a port run is missing for, on which bodies (1 s)
node emu/bin/port.mjs prune                      # the map cache (emu/out/port-cache, OM_PORT_CACHE) down to the newest
                                                 # OM_PORT_CACHE_KEEP (2) maps and memos of each name; port runs do the
                                                 # same for the names they write
node emu/bin/xto.mjs E144 0x501e04b7             # where an E143 code address is in a ported model (an address
                                                 # the lab names: its place in src/fw/ports.mjs first;
                                                 # xwhere.mjs: back)
node emu/bin/ustart.mjs [TASK ...]               # the start probe (E143): each of the firmware's start tasks run
                                                 # natively in a bare lab, as far as it goes, with the conditions it
                                                 # waits for and the stop that ends it (docs/hle-gaps/4.6.md 4.6.3)
node emu/bin/boot.mjs [MS]                       # E143 booted from the reset vector, up to the shooting screen without
                                                 # a picture (docs/hle-gaps/4.6.md 4.6.40)
node emu/bin/ndsp.mjs [ITEM [FROM [TO]]]         # the image engine's DSP programs listed, or one printed
                                                 # (OM_EMU_MODEL=E146, E147; docs/hle-gaps/4.6.md 4.6.41)
node emu/bin/evidence.mjs FILE...                # the numbers of a camera owner's files that settle the lab's
                                                 # assumptions (docs/owner-evidence.md)
node emu/bin/isnote.mjs FILE...                  # what the body IS controller's driver wrote into a picture's maker
                                                 # note (docs/hle-gaps/4.7.md 4.7.73)
node emu/bin/fw-survey.mjs survey                # the multi-model survey's columns for every .BIN in fw/ and fw/old/
node emu/bin/fwmap.mjs                           # the firmware map: static map, coverage run, report (about 5 min)
node emu/bin/m4census.mjs                        # the SCPU image's Thumb-2 instruction census (the Cortex-M4 core's scope)
node emu/bin/m4smoke.mjs                         # the Cortex-M4 core on the SCPU image from reset to its first
                                                 # unmodelled access
node emu/bin/scpu.mjs --line help                # the SCPU image on the STM32L4 machine to its console prompt, then
                                                 # console lines (--line ...; --drive PC13=0 sets a pin's level)
node emu/bin/scpu.mjs --tier reference           # the same on the core's reference tier (no decode cache): its last
                                                 # line's wall time against the default cached tier's
```

`--battery` (`play.mjs`, `session.mjs`) or `OM_BATTERY` sets the camera's battery: a percent 0 to 100, `60:5` (60
percent, 5 less each minute of lab time), `silent` (a voltage, and a pack that does not answer) or `empty`; `play.mjs`
also takes `none`, as if it was not given. With a percent the camera checks its battery as it runs: it shows the sign,
blinks a low one, warns at 0 and switches itself off (`docs/hle-gaps/4.10.md` 4.10.19). It needs a body whose power
manager runs (E143, E146, E147), and a percent control camapp 3; elsewhere it is refused. Without the option it is full
and checked at the start only.

`--heat` (`play.mjs`, `session.mjs`; E143, E146 and E147) runs the camera's own check of its temperature. Give the
degrees at its sensor (`40`), a rise with them (`40:5`, 5 degrees more each minute of lab time) or the sensor's reading
(`raw=693`). A lower reading is hotter: about 693 shows the heat mark, and at 685 a movie ends, the message comes up and
the camera switches itself off. `--pack-temp` takes the same forms for the battery pack, 25 degrees without it. It needs
`--battery`, `--usb charger` or `--heat`, since nothing measures the pack otherwise. In a session the tokens `heat:` and
`pack-temp:` change both (`docs/hle-gaps/4.7.md` 4.7.77).

`OM_POWER_LATER=off` leaves the power manager's battery and power source checks out. `OM_WATCHDOG=on` runs the system's
watchdog tasks and stops a session where the camera would be reset. E143, E146 and E147; `docs/hle-gaps/4.7.md` 4.7.62.
`OM_IS_MCU=native` (the same bodies, off by default) runs the body IS controller's driver natively against a model of
the controller at rest (S-ISMCU; `docs/hle-gaps/4.7.md` 4.7.61). `node emu/bin/isnote.mjs FILE...` prints what the same
driver wrote into a picture's maker note (4.7.73).

**The SCPU's core.** `src/core/m4/` is a Cortex-M4 (ARMv7E-M) core for the sub-CPU's firmware (`docs/om1-scpu-spec.md`
section 8 steps 3-4), apart from the MN10300 core and not yet part of the lab: the decoder (`decode.mjs`, also the
census's), the executor and exception model (`cpu.mjs`), the system control space (`sys.mjs`), a memory bus peripherals
attach to (`bus.mjs`) and the SCPU's flash and SRAM (`boot.mjs`). Like the MN core it has two execution tiers:
`reference` decodes every instruction each time it runs, `cached` (the default) keeps decoded instructions in a decode
cache that writes to their code pages invalidate (`dcache.mjs`, the bus's page versions; `--tier` on `bin/scpu.mjs` and
`bin/m4smoke.mjs`; the cached tier about 1.8 times as fast on the SCPU image). Its oracle, QEMU's Cortex-M4 in the VM on
generated code, is `tools/m4-oracle/`; the vectors it recorded replay in `test-pure`. `src/core/m4/periph/` is the
SCPU's STM32L4 around it (section 8 step 5): register-level models of the peripherals the image uses (RCC, FLASH, PWR,
GPIO, EXTI / SYSCFG, DMA, the U(S)ARTs, I2C, SPI2, the timers, the RTC, the ADC and the USB device), the board's answers
(`board.mjs`: nothing attached), the event scheduler and the machine (`stm32l4.mjs`) with its run loop and standby, and
since 2026-10-29 the other low-power modes (Stop 0, 1 and 2 with the peripherals' clock domains, Shutdown), flash erase
and programming (the flash's bytes change only through the flash interface, which reports each change with `bus.written`
for the core's decode cache), I2C slave mode and the timers' slave modes. Like the core, it is outside `bin/port.mjs`'s
literal scan: its constants are the STM32's address map and registers, not MN addresses. `bin/scpu.mjs` boots the image
to its debug console's prompt "SUB> " and types lines into it. S-SCPUDEV stays the lab's sub-CPU by default; with
`OM_EMU_SCPU=native` (env.scpu 'native') on E143, E146 and E147 the lab puts this machine with the body's SCPU image at
the far end of the MN's link in its place (`src/lab/scpum4.mjs`, `docs/om1-scpu-spec.md` section 8 step 6: PB12, PC3 and
PC2 wired to the MN's pins, its reset line to NRST, the transfers' bytes through SPI2 at the link's clock, its time in
step with lab time but for the answer windows it gets while the MN waits, S-SCPUBOARD and A-SCPUM4-1..3). Its frame log,
transfers and pins from the first request on equal S-SCPUDEV's in the store-init session on E143, E146 and E147.

`bin/play.mjs` is the play server and `bin/nav.mjs` the scripted menu tool (`host/playcli.mjs`, `host/navcli.mjs`). The
server answers every request with the router the browser uses (`src/lab/playapi.mjs`) on node's main thread and runs
`Player.run` synchronously in a `worker_threads` Worker (`host/labworker.mjs`), whose input queue blocks
(`host/portqueue.mjs`: `receiveMessageOnPort` and `Atomics.wait`). SIGINT, SIGTERM and SIGHUP stop the loop after its
current tick; a second signal exits 130. The default `--out` is `emu/out/play/<model>/<time>`
(`emu/out/nav/<model>/<tag>` for nav). Two request bodies throw Unported rather than guess: a JSON body nested deeper
than 10,000 levels and a body whose `surrogatepass` decode puts two surrogates in a row.

**Scenarios.** `bin/run.mjs` replays sessions from their inputs: `scenarios/calls/<scenario>.calls.json` holds recorded
calls into the lab objects (recorded on 2026-10-13; inputs only, no outcomes), and the osd scenario's calls are
generated from `check_osd` at run time (`checks/lib/osdcalls.mjs`: its arguments carry memory copied out of the
firmware, so they are not committed). Each replayed call's outcome digest goes into the trace, where `bin/golden.mjs`
records it. Groups: `stage0` (the six kernel sessions `kernel-1`, `kernel-5b`, `kernel-5c`, `kernel-6`, `kernel-7`,
`kernel-7b`, and `osd`), `stage1` (`shoot-tft`, `shoot-evf`, `menu-tft`, `nav-a`, `nav-evf`: the play session's bring-up
to the shooting screen, a menu open and close, two scripted menu sessions), `stage2` (the Player driven without HTTP or
threads: `play-perf`, `scp-timeout`, `scp-edge`, `evf-idle`, `eye-burn`, `switch-shoot`, `switch-scp`, `inputs`,
`a15-open`, `queue`, `power`, `scp-replay`, `power-replay`, `keys`, `b7-gate`, `tokens`, `playback`, `tokens-3b`,
`pace-wall`), `stage3` (`menu-open`, `menu-open-any`: a menu session in interrupt gate modes 1 and 2) and `all` (37
labs). `pace-wall` drives the Player with `--idle wall` under a frozen clock, so its pacing is kept in its outcomes
rather than removed. A session that opens more than one lab is traced as `NAME`, `NAME#2`, `NAME#3`. A scenario that
throws (a FirmwareError, Unported, a calls file the replayer cannot drive, or a bug) is reported and the others still
run; with `--trace` its partial trace goes to `<scenario>.partial.json` and the throw to `<scenario>.divergence.json`,
and the exit status is 1. `run.mjs --trace DIR` first removes the earlier trace, partial and divergence files of the
scenarios it runs, so a failed run never leaves an old trace behind.

**The checks** (`checks/check_*.mjs`), like `bin/debug.mjs`, `bin/play.mjs` and `bin/nav.mjs`, parse their command lines
with `checks/lib/args.mjs`: options are spelled in full, and an unknown option, a missing or malformed value or a usage
rule of the check's own prints `PROG: message` and the usage line on stderr and exits 2. check_perf's `--play`, which it
does not implement, is refused that way with the reason. An uncaught error prints its stack and exits 1.
`checks/runs.json` lists every run with the exit status it must give, its own environment variables, the output files it
must write and the lines its output must hold (`stdout_re`, `stderr_re`: a pattern, or a list with a line for each);
`bin/checks.mjs` runs them and judges each on all of these. A run that must exit 1 has to name a line, or the file is
refused: a crash exits 1 too, so a mutant's and a fault point's (`OM_FAULT`) run name the comparison that catches it, a
refusal its message. `OM_MACHINE` sets the machine options of every lab a check makes, as white-space separated
`mutant=N` (a negative control), `oneInsn=0|1` (the one-instruction mode) and `time=machine|lab` (machine-owned time,
`createMachine`'s default since 2026-12-03, or the lab clock alone; also honoured by `bin/run.mjs`, `bin/nav.mjs` and
`bin/debug.mjs`, whose labs take the same options); run `irq-xm28` sets `mutant=28`. `--write-notes` writes into
`OM_NOTES_DIR` and is refused without it; output files go under `OM_CHECK_OUT` (default `emu/out/checks/js/manual/`). A
check that declares a notes file compares its observations with `checks/fixtures/check_*_notes.txt`, pinned from emu's
own run. PNGs are compared by their pixels, never by their bytes. check_menu's and check_nav's `--jobs N` run the
sessions in N `worker_threads`; `--mutants` runs the check as a node child under each mutant; check_menu's and
check_nav's first check that a child spinning on `bra .` and killed on timeout leaves no child process and no temporary
directory. Every pass/fail comparison of a check goes through `eq(got, want)` (`checks/lib/eq.mjs`, structural equality;
a comparison with no natural pair of values is `eq(cond, true)`). With `OM_CHECK_RESULTS=FILE` a check writes, when it
exits, each comparison site's passes and fails and its first failing `got` and `want`; `OM_RNG_TAPE=FILE` writes the
draws of its seeded generators (`checks/lib/rngtape.mjs`). `bin/checks.mjs` sets both for every run, into the run's
output directory (`check-results.json`, `rng-tape.json`, kept with a failing run's outputs), and a FAIL line names the
failing sites; golden records neither file. `OM_EQ_MUT=check_x.mjs:LINE` makes the comparison at that line always hold
(a tautology mutant), which the fault-point controls of `test/test_checks.mjs` use.

## The firmware map

`bin/fwmap.mjs` measures how much of the E143 main block emu runs, per source module and per subsystem block, so that a
modelling step can be measured against the one before. Its subcommands (default `all`, the three in order):

```sh
node emu/bin/fwmap.mjs static          # the static map: functions, their modules and features (a few seconds)
node emu/bin/fwmap.mjs cover           # golden's workload under OM_COVERAGE, and the union of what it ran (about 4 min)
node emu/bin/fwmap.mjs report          # the map joined with the coverage and the labels: emu/out/fwmap/E143/report/
node emu/bin/fwmap.mjs cover --scenarios shoot-tft,menu-tft --checks none     # a smaller workload
node emu/bin/fwmap.mjs report --without-mutants --top 20
```

**static** (`fwmap/discover.mjs`, `fwmap/static.mjs`) finds the code by recursive descent from the reset and CPU 1..3
entries, the static task tables and the interrupt vectors, then from validated code pointers (`mov imm32` in code,
aligned words in data, jump tables), each kind of evidence drained before the next, and splits it into functions. A
function's module is the source file whose `__FILE__` string it loads, or a `Class::method` string's class; the
functions between two of one module take it (contiguity, call affinity at the edges), and what is left forms gap
pieces named `gap@<first entry>`. The instruction lengths are emu's (`src/core/cpu.mjs insnLength`); the validity of an
encoding is the ISA spec's (`fwmap/isa.mjs` says why not `step()`'s). The map is a function of the image and
`fwmap/E143.seeds.json`, executed instruction starts the static phases miss, pinned; `static --update-seeds` re-derives
them from the last cover run. On E143: 102,803 functions, 5,186,071 instructions, 2,629 modules (1,217 named).

**cover** runs `node emu/bin/run.mjs all` and `node emu/bin/checks.mjs --jobs 4` (every run of `checks/runs.json`, the
mutant and fault-injection runs included) with `OM_COVERAGE` set, and takes the union of the per-thread files
(`checks/lib/coverage.mjs`). The machine option behind it, `coverage` (`src/machine.mjs`), marks every pc the CPU runs
(at its decode into the cache and at every helper step) and every stand-in that fires; without it nothing changes,
`golden.mjs check` included. `OM_COVERAGE=DIR` works on its own for any lab made through `labEnv`, `bin/run.mjs` or
`bin/playperf.mjs`; children and worker threads inherit it. It shares `emu/out/checks/js/` with `checks.mjs`, so do not
run it beside `checks.mjs` or `golden.mjs`.

**report** writes, under `emu/out/fwmap/E143/report/`, `functions.jsonl` and `modules.json` (each function and module
with what ran of it, the direct call sites that ran, the stand-ins at it), `regions.json` (each MMIO region the code
names, with emu's model status), `lists.json` (the largest modules never entered, the ones a running caller did not
call, the ones that touch unmodelled MMIO, the functions stood in for), `blocks.json` and `report.md`, and prints the
table by block. The blocks come from `fwmap/E143.labels.json`: per module a subsystem block, whether its code is
gap-relevant (code a native path would still have to reach), the evidence and a description, written by agents from
the map. The labels are keyed by the static pass's module names, so a change to discovery or attribution (or to the
seeds) that renames modules needs them re-keyed: report lists the modules without a label and the labels without a
module, and `test/test_fwmap.mjs` fails until both are empty. Only E143 is supported (`--model` refuses others).

## The debug API

`bin/debug.mjs` is the command-line debugger (`--entry`, `--stop`, `--reg`, `--write`, `--read`, `--step`, `--stack`,
`--trace`, `--insn-limit`; `--image` defaults to the ND128 candidate's main code, built in memory from the E143 main
block and the patches in `artifacts/nd128/manifest.json` as a patch overlay, below; `--patch FILE` runs the stock main
block with a patch file's patches instead). It also has
`--watch ADDR:LEN[:r|w|rw]`, `--exec-trace PATH` with `--trace-mode native|one-insn`, `--mmio-trace PATH`,
`--irq-trace PATH`, `--vsc-trace PATH`, `--disasm ADDR:LEN` (through `tools/mn10300-objdump` or `$OM_OBJDUMP`), `--max-ms N` and
`--cpu-faults strict|lenient` (strict, this tool's default unlike the lab's: a run stops where the firmware relies on
an unspecified result; CPU strictness faults below).
`node emu/bin/debug.mjs --serve` reads one JSON request per line and answers one per line, for scripts, for
example:

```
{"id": 1, "op": "load", "image": "unpacked/E143/OLY_E_143_1900_0000_0000.BIN.blk00000000.OE.0100.bin"}
{"id": 2, "op": "reset", "regs": {"pc": "0x502d0336", "d3": "0xa2022000"}}
{"id": 3, "op": "watch", "list": [{"addr": "0xa2022000", "len": 2, "kind": "w"}]}
{"id": 4, "op": "cont", "stops": ["0x502d0341"], "maxMs": 5000}
```

The ops are in `src/debug/protocol.mjs`. The library behind both, `src/debug/debugger.mjs`, is Worker-safe: a standalone
machine or a running lab session's Simulator, registers and memory, continues with a budget or a wall-time limit, single
steps, watchpoints per virtual address (stop or log), exec, MMIO, interrupt and VSC register-write traces, lab
time, and in-memory snapshots. The exec trace has two modes: `one-insn` runs every instruction as its own one-instruction block (the
machine option `oneInsn`), `native` (the default) keeps the untraced run's interrupt timing; both write the line format
of QEMU's `-d exec` log (the protocol's trace format `qemu`; `jsonl` is its other). The QEMU line has pc, op, sp, d0-d2
and psw; a `jsonl` record has d3, a0-a3, mdr and the instruction count besides (the record the library hands its sink:
`Debugger.traceExec`).

A client has to plan for three behaviours. A `cont` whose pc is on a breakpoint (after a break stop, or a watch stop
that ended on a breakpoint pc) returns `break` at once without executing anything, so `step` first. After `abort` the
machine is gone: every op, `reset` included, fails with `Aborted` until the next `load`; `halt` instead ends a paused
continue where it paused (stop `halt`) and leaves the machine runnable, as after a breakpoint stop. While a budgeted
or `maxMs` continue is paused, every op that would change the machine or its run is refused until `resume`, `halt`
or `abort`: `break`,
`step`, `cont`, `watch`, `snapshot`, `restore`, `reset`, `setRegs`, `setReg`, `write`, `cpuStore`, `lab` other than
`time`, an `exec` trace and `trace {off}` (which turns the exec trace off too); the reads (`regs`, `reg`, `read`,
`stack`, `stderr`, `watchLog`, `stats`, `disasm`, `lab {time}`) and `mmio`, `irq` and `vsc` traces are allowed.

Requests are handled one at a time: a `cont` or `resume` without `budget` or `maxMs` runs until a stop, a fault or the
insn limit, and no later request, `abort` included, is read meanwhile, so give `maxMs` to keep control. `stack` dumps
upward from the current SP, or from `at` (a task's saved SP); `initialSp` only tags the line at that address. A `jsonl`
trace writes addresses and values as `"0x..."` strings, as the responses do; a `trace` request that fails changes no
file and no running trace; a trace restarted on its own file starts empty, two keys of one request may name one file
(their lines interleave), and a file another running trace writes is refused. The watch log keeps the newest hits (at
200,000 it drops the oldest half): `watchLog {limit?}` takes at most `limit` entries (default 100,000) off it and says
how many are `more` and how many were `dropped` since the last call. A standalone machine keeps its last 1,000 to 2,000
stderr lines: `stderr {since?}` answers from the oldest line still kept, with `first` and `dropped`, and a run's own
`stderr` field is its last 1,000 lines, with `stderrDropped` when it wrote more; the command line prints how many a run
dropped and then the lines kept. `disasm`'s `n` is a byte count, not an instruction count, and each returned line is one
whole instruction. A watch stop's `watch` record and the `watchLog` entries give `kind` as a number (1 read, 2 write, 3
both), where the `watch` request takes `r`, `w` or `rw`. On a machine with several cores a watch stop's record and a log
entry have `core`, the core that made the access: `pc` and `insns` are that core's, `regs` are CPU 0's. A field of the
wrong shape is a `BadRequest`, never a JS error or a silent truncation: an address outside 0..2^32-1, a register or
stored value outside 32 bits (signed or unsigned), a count that is not a non-negative integer (`step`'s `n`, `disasm`'s
`n`, a watch's `len` and a `budget` positive), a list field (`stops`, `pcs`, `list`) that is not a list, `regs` or a
watch entry that is not an object. A trace's `filter` keeps fewer lines: `{exec: {from, to, pcs}, mmio: {from, to, dir},
irq: {kind, irqs}, vsc: {changed, channels, regs}}` (a pc range or list; accesses overlapping an address range, one direction; one kind of interrupt
event, or the presentations of some IRQ numbers; the VSC stores that changed the register, of some channels, of some
registers by name or offset); the top-level `from` and `to` are the exec filter's. On a lab
session's Simulator (`Debugger.attach(sim, {lab})`) breakpoints are refused, because the harness owns the breakpoint
list and takes any stop as its own, and so are stopping watchpoints unless a host routes the stops (the live route
below); the watch log's entries there also carry `lab_ns` (the lab clock at the hit) and `n` (the hit's number since
attach, dropped hits counted).

The VSC trace (`--vsc-trace PATH`, the `trace` op's `vsc`, `Debugger.traceVsc`) writes a line per CPU store the display
controller's model took, with the firmware's own name of the register, the word stored, the word before it, and the word
the register holds after it where that differs (a write-1-to-clear store):
`vsc core 0 of 0,2,3 ch 1 +0x000c NAME = 00000005 was 00000000 pc PC insns N`.
The pc is as run: for the main code block, less the model's image base plus `0x50000000` is the disassembly's address
(`src/fw/model.mjs` IMAGE_BASE). `insns` is that core's own count, so lines of different cores are in order in the file,
not by `insns`. It works on the three VSC kinds; kind 1's output block is channel 3. A register or table word the firmware gives no name says `(no name)`, and so does every register of
a kind-3 VSC, whose firmware has no name table. `core 0 of 0,2,3` is the core that ran the store, of the cores the session
runs: work of a CPU that is not listed (one the lab stands in for) shows on the core that ran it, and the trace cannot
tell it from that core's own; a store the lab makes through a code stub of its own has the stub's pc. No line for a store
the model refuses (it faults, and is in the VSC's error ring), for what the controller changes by itself (a status bit it
raises) or for a register the lab sets without a CPU (S-K3IMG): the next line's `was` has the word they left. The filter's `changed` compares the word before the store with
the word after it, so it leaves out a store whose bits clear themselves at once, as kind 2's serial start (+0x3214). A register or
offset that takes no store in any channel asked for (a hole, a read-only word) is refused, and so are
an empty list and a `filter.vsc` without a `vsc` file.

What the traces and stops show at the edges (`test/test_debug.mjs` traceRuleUnits, firmware-free, 2026-10-29): an
instruction whose code fetch faults writes no exec line in either mode (the fault is 2 at its pc, with the first byte
the fetch cannot read as the address, and does not count); the MMIO trace has a line per access to a device or the lab
stub and per write to a ROM device, at the access's own size and value (a `movhu` store traces the register's low
halfword), and for code run from the lab stub a size-1 line per code byte read (the translator's reads of every byte,
then the helper's), but none for CPU or debugger accesses through the bus window's pages off bus DRAM (a live-view
range there is RAM, an unbacked one a bus fault); a stopping watchpoint hit by an interrupt entry's stores (the PSW and
pc it pushes below SP) ends the continue after the entry, before the handler's first instruction: the registers are
the handler's entry state, the hit's `pc` and `insns` those of the interrupted instruction, as the entry is not an
instruction of its own, and a continue from there runs as it would have without the watchpoint. Stopping there, rather
than after the handler's first instruction, keeps the stop next to the access, as a watch stop after an instruction
is, and leaves no instruction run between them whose own hits a stop would hide.

**A running play session (the live route).** With `--debug-api`, `POST /api/debug` (the `X-Token` header, as every API
request) takes one request of the JSON-lines protocol and answers its response object once it ran; `node
emu/bin/debug.mjs --attach 'http://127.0.0.1:PORT/?t=TOKEN'` (the URL `bin/play.mjs` prints) sends its stdin's lines
there in order and prints the answers, as `--serve` does. Without `--debug-api` the route answers 403 and a `{type:
'debug'}` input on `/api/input` is refused. The requests are inputs on the session's own queue (`src/debug/live.mjs`):
the Player runs them between ticks, outside the session log and the GUI's event gate, through `Debugger.attach(lab.sim,
{lab})` on the current session (a restart starts with a fresh debugger), and nothing of the route runs before the first
one, so an unused route changes nothing (the golden runs are identical). The reads and memory writes of the protocol
work (`regs`, `reg`, `setReg`, `setRegs`, `read`, `write`, `stack`, `stderr`, `stats`, `disasm`, `watchLog`, `trace`,
`lab {time}`), plus `tasks` (the kernel's tasks: id, entry in the disassembly notation, state, priority, saved SP, the
running one), `standins {limit?}` (the last harness stub calls by name, the camera application's stand-in actions, the
stand-ins in use), `dml` (the DML engine's model on the E143 board: its run count, status and the newest run's register
image, S-DML), `pdt` (the PDT / TRC unit's model on the E143 board: per engine its run count, status and the newest
run's parameter image, S-PDT), `ems1` (the EMS1 engine's model on the E143 board: its run count, status and the newest
run's start word, channels and parameter image, S-EMS1), `cpu2` (native CPU 2: `{active: false}`, or its state,
registers, status and non-dormant tasks) and `core {core}` (the same for native CPU 1, 2 or 3, with `core` and `run`:
`idle` when the core is halted or asleep at its idle poll, `running`, or `parked` when the lab or a fault stopped it;
CPU 0's own are `regs` and `tasks`); `load`, `reset`, `cpuStore`, the snapshots, `abort`,
`quit` and `lab` time moves are refused. Run control: `halt` pauses the session at the current tick boundary (phase
`debug`; only debug inputs and controls run, the other inputs wait in the queue in their order); `break {pcs}` (a pc in
the image's notation range is taken as notation and stops at its run-time address, as `probe`'s and `call`'s, and the
answer lists run-time pcs; at a pc where a lab hook answers, the stop is held where the harness's continue ends anyway,
before the hook answers, so it adds no visit of the run loop: its record names the hook (`hook`), registers set there
are the hook's, and the hook answers after the stop unless the pc was moved; `src/lab/hle.mjs` `_loop1`) and a stopping
watchpoint make a debug stop inside a tick, where the session is held (the harness's continue or step waits in the
Simulator's debug hook) while debug inputs run: `step {n?}` single-steps there (no interrupt accepted; it stops before
an instruction at one of the harness's own breakpoints, `harness: true`, which a `cont` then lets the harness take;
since 2026-12-02 the lab's gate admits an interrupt at every boundary PSW allows, mode 2, `src/lab/kernel.mjs`, so a
step can run past a boundary where the continue would have accepted a pending one, which the next `cont` then accepts
at its start, one or more instructions later: until then the gate admitted only the idle point `IDLE_DONE`, a harness
breakpoint, and a step never passed such a boundary, `docs/ROADMAP.md` "Debug API follow-ups" 4);
`cont {stops?, maxMs?}` runs on and answers at the next debug stop or halt (stop `break`, `watch` or `halt`, the
registers, the watch hit, `lab_ns`, `at: run` or `tick`, the stderr lines since), `maxMs` halting at the first tick
boundary after that much wall time; `resume` runs on and answers at once; `detach` turns breakpoints, watchpoints and
traces off and runs on; `state` says where the session is. A control (restart, power, quit) during a debug stop lets the
stop go (its breakpoints and stopping watchpoints cleared) and runs after the tick; during a halt it runs at once. A
debug stop waits for the next input inside the tick, which needs a blocking input queue: the node server's has one, the
browser player's Worker does not, so there (`/api/debug` on its router) `break`, `cont`'s `stops` and stopping
watchpoints are refused while `halt`, the reads and log watchpoints work, and trace files and `disasm` are not offered.
Stepping and setting registers inside a tick can leave the harness in a state it did not expect; that is the user's to
judge.

**Logging probes (`probe`, `hits`).** `probe {pcs?, mem?}` sets the route's logging probes, the whole set replaced
(empty lists: off): `pcs`, code addresses whose instructions are recorded as they are about to run (an address in the
image's notation range is taken as notation, as `call`'s `fn` is, and probed at run time; any other as the CPU runs it),
and `mem: [{addr, len, kind: r|w|rw}]`, ranges whose CPU accesses are recorded. Nothing of the run changes: an exec
probe joins the filter the interpreter already tests before every instruction (`src/core/interp.mjs` `setProbes`), with
no stop, no block end, no interrupt look and no decode kind of its own, so it costs nothing while none is set; a memory
range is a log watchpoint (its 64 KiB pages take the watched path, slower, the run the same). An exec hit is taken at
the arrival, before the fetch: an arrival at a breakpoint, or at a continue's budget, records nothing (the instruction
does not run there; its single step does), and one whose fetch then faults or is refused (S-STALERAM's guard: the
session then stops as it would untraced) is recorded all the same. At a pc where a lab hook answers in place of the
firmware (not a pass-through observer) no firmware instruction runs: each arrival there is recorded as kind `hook` with
the hook's name; the answer lists the armed pcs a hook holds now (`hooked`). On a session with further native cores
(E143, E146 and E147: 1, 2 and 3) a plain pc records its arrivals on any core, and `{pc, core}` in `pcs` those
on that core alone (`{"op": "probe", "pcs": [{"pc": "0x5100d153", "core": 3}]}`); a core the session does not run
natively is refused. Every hit there has `core`, the core it happened on, and its registers are that core's; `counts`
names a `{pc, core}` entry's hits `PC@CORE`. A pc where the lab stops that core (`hooked`: `{pc, core, hook}`) is
recorded as kind `pc` when the lab lets the instruction run and as kind `hook` when it answers in its place. A `mem`
range names no core. `break` and `cont`'s `stops` hold CPU 0 alone and refuse another core. A stopping watchpoint stops
at any core's access (`docs/hle-gaps/4.6.md` 4.6.36): `watch.core` names the core, `watch.pc` is its pc, the stop's
`regs` are CPU 0's, and the op `core` reads that core right after the access. `during` is `turn` where the lab ran the
core at CPU 0's idle point; `step` runs nothing there (`harness: true`). `hits {limit?}` takes the hits since the last
take: `hits` (the first `limit`, default 10,000: `kind` pc, hook or mem, `pc` in the disassembly notation, `hook`,
`range`, `addr`, `size`, `dir`, `value`, the 16 registers before the instruction or as the access happens, `lab_ns`, the
lab clock at the hit, which hits close together can share, and `stack` for a pc the probe's `stack: [[pc, n], ...]`
names: the n words, at most 256, read from `sp` up at the hit by the debugger, which the run does not see; a word that
cannot be read ends them, and a hit the log drops reads none), `dropped` (the rest, counted: the log keeps the first
10,000 since the last take) and `counts` (each pc and range, every hit counted). The log outlives a session's close, so
a power-off's hits are taken after it. `detach` turns the probes off with the rest. A host may hold a debug stop by a
callback instead of a blocking queue (`holdStop`, `src/debug/live.mjs`): the scripted session does (Scripted sessions),
so `break` and stopping watchpoints are accepted there; it runs its own tokens at the stop and lets it go at `resume`
(it does not script `cont`, whose answer is deferred).

**Calling a firmware function (`call`).** On the live route, `call` runs one firmware function natively between ticks
(the session running or halted) or at a breakpoint's or a watchpoint's debug stop (below; refused while a stopping
watchpoint is armed) through the lab's own call (`src/lab/hle.mjs` `HLE.call`), so the session's hooks and
stand-ins answer as they do for the lab's own calls: a function whose path reaches the lab's memcpy, memset or a
stand-in works there, where a debugger single-stepping a stub of its own runs past them (on E147, X 2026-11-13: the
settings getter 0x603f0111 for id 901 returns 54 through the call, memset answered by its hook, and single-stepped from
a stub it does not return within 50,000 steps, its last stop a fault 3 at pc 0x8008). The request:

```
{"op": "call", "fn": "0x603f0111", "regs": {"d0": 928}, "limit": 50000}
{"op": "call", "fn": "0x3ffe18ea", "space": "notation", "scratch": 64,
 "mem": [["scratch", "0102030405060708"], ["0x63000000", "=scratch+32"]], "restore": true,
 "regs": {"a0": "scratch+32", "a1": "scratch", "d0": 8}, "read": [["scratch+32", 8]]}
```

- `fn`: the entry, in the image's notation range (`0x50000000` + body offset) or its run-time range (the image base +
  body offset), taken as such; for an address in neither (the lab's memcpy, `0x3ffe18ea` on E143) `space`
  (`notation` or `runtime`) says which. The answer's `fn` gives `given` and both forms. `entry` and `stops` are read
  the same way.
- `entry`: a pc to start at instead of `fn`'s first instruction (a call into the middle of a function). The harness's
  CALL still makes `fn`'s frame (`frame`'s) and lands at `entry`, so the code there runs with `sp` at the stack top
  less the frame size and the return address and saved registers above it, as after `fn`'s own CALL; code that moved
  `sp` further before `entry` needs a `frame` whose size counts that move. The return is `fn`'s, checked as below.
  On E143 `{"fn": "0x503c49ab", "entry": "0x503c49b1", "regs": {"d0": 24}}` enters the getter at its `ret [],4` and
  returns 24 in two instructions, where the whole getter returns 3.
- `stops`: up to 64 pcs; the call also ends right before the first of them it reaches runs (the trampoline's CALL
  runs first, so a stop at the entry ends after that one instruction). The answer's `end` is `stop` and `stop` names
  it (`index`, both forms), with the registers there; the return state is not checked at a stop. A stop on a pc the
  lab hooks ends before the hook answers: the stand-in does not run, and so neither does a patched build's hook rule
  there (`PatchHooked`); a hooked pc reached without a stop answers as in any call. A stop counts at the call's own
  level, as `limit` does: a stand-in's own native calls do not stop at it. Caduceus' `ncall` and `tonecall` drivers
  map onto `entry`, `stops`, `mem`, `read` and `scratch` (X 2026-11-13 on v0.29: their tone hook's 6 cases and their
  stage test's 8 runs give their drivers' values, through `bin/session.mjs`'s `call:@FILE`).
- `regs`: `d0`-`d3`, `a0`-`a3` at the entry. The others are the harness's: `sp` the harness stack top (`0xa2200000`
  on E143) unless `sp` is given, `pc` the trampoline, `psw` 0 at a debug stop (no interrupt is taken) and the lab task's
  0x0f00 between ticks (H-TASKPSW: a pending interrupt can be taken inside the call), `mdr` the CALL's unless `mdr` is
  given; `d2`, `d3`, `a2`, `a3` not given are the lab's markers (`0x22222222`, `0x33333333`, `0xaaaa2222`,
  `0xaaaa3333`).
- `sp` (since 2026-12-13): `"scratch+OFF"`, the CALL's `sp` in the call's own scratch, a frame the call allocates in
  the lab's data ring and puts back after it: word-aligned, `OFF` at least the frame's size (the CALL's stores below
  it) and room above it for the return address and the `stack` words, which go there in place of the harness stack;
  the return is checked against it (`regs.sp` at the return is it). A free address is refused, since the frame's
  bytes there would stay written; the callee's own frames below `OFF` are the caller's to size (deeper ones write the
  ring below the scratch, which is not put back).
- `mdr` (since 2026-12-13): a word, or a scratch reference, put in `mdr` after the trampoline's CALL wrote the return
  address there: what code at the entry that reads `mdr` sees (the lab's own hooks find their caller that way). The
  CALL runs as a single step first, so a stop or a hook at the entry ends or answers as without it; a `retf` returns
  to the given `mdr`, not to the trampoline, so such a call ends at a stop, on its budget or in a fault.
- `frame`: `[mask, size]` of the CALL; by default the one every `call` (d16 and d32) to `fn` in the image uses, and
  refused when its call sites use several or none (a patch's own function nobody calls with CALL needs it given).
- `stack`: words stored from the harness stack's `(4,sp)` up before the CALL (at most 256).
- `mem`: `[[addr, hex | "=value"], ...]` written in order before the call (the debugger's writes: no watchpoint, no
  MMIO write); `"=value"` stores a 32-bit little-endian word. `read`: `[[addr, len], ...]` read after the call, failed
  or not. `restore: true` puts `mem`'s bytes back after the reads (default false: they stay, as `write`'s do).
- `scratch`: N bytes (at most 256 KiB) of the lab's data ring (the block the lab's own messages come from), zeroed;
  `"scratch"` or `"scratch+OFF"` in `regs`, `stack`, `mem` (both sides) and `read` is its address, which the answer
  gives. Its bytes and the ring's next address are put back after the call (the address only if no stand-in took a
  block from the ring meanwhile, which may still be in use), so nothing is written below a task's SP.
- `limit`: the instruction budget (default 1,000,000; at most the machine's insn limit, 200,000,000 in a play
  session). It counts the instructions run at the call's own level, the CALL and the return included; a stand-in's own
  native calls run under the machine's limit and are not counted.

The calling convention is the lab's (`HLE.call`): the harness writes `call fn,[mask],size` at its trampoline and starts
it with `sp` at the harness stack top. The CALL stores the return address at `(0,sp)` of that sp and in `mdr`, saves the
masked registers below it and moves `sp` down by `size`, so a stack word `i` is at `(size+4+4i,sp)` at the entry. The
function returns with its `ret` or `retf` to the trampoline's next byte, where the call ends: `sp` must be back at the
stack top and `d2`, `d3`, `a2`, `a3` as they started, else the call fails with the lab's `bad return state`. The answer:
`regs` (the 16 at the return; `pc` and `sp` the harness's), `steps`, `stubs` (`[[name, calls], ...]`: the harness stubs
that answered, stand-ins among them, in the order first called), `prints` and `errlog` (the kernel's print lines and
error-log entries the call made), `reads` (`[{addr, hex}]`), `scratch`, `restored`, `frame`, `end` (`return` or `stop`),
`stop` and `entry` (when given) and `stderr` (the machine's lines the call wrote); `steps` counts the trampoline's CALL.
A call that ends on its budget answers `CallLimit`, a CPU fault `CallFault`, each with `error.detail` (`pc`, `steps`,
`stubs`, `reads`, `stderr`, `fault`; `CallLimit`'s `end: "budget"` and the registers where it ran out); a lab error (a
hook's refusal, a bad return state) answers under its own type with the same detail. Either way the machine is as before
the call: the 20 registers (the instruction count among them), the trampoline's bytes, the stack words, the scratch,
`mem`'s bytes under `restore`, the breakpoints and the live debugger's hook; the session's Stats and capture tracer see
none of it. What the function did stays: the memory it wrote, a stand-in's state it moved (S-HEAP's next block, a
device's record of an access), its frames on the harness stack below the top (dead memory the lab's next call
overwrites), and the stand-ins it reached stay in the stand-in log (`standins`). A host error (`Unported`, a device path
the lab has not ported; or, in the loaded-ranges mode, code the boot does not load or is not shown to load, S-STALERAM)
stops the machine mid-instruction as it does in a tick, and the session cannot go on: nothing above is put back. A `fn`,
an `entry` or a stop in such a range is refused before the call (`BadRequest`, the range named), so the session goes on;
a callee that reaches one answers `UnloadedCode`, its message saying the session cannot go on and its detail `restored:
false`, and every later run or write answers `HostStopped`. A standalone machine (`--serve`) refuses `call`: it has no
harness; write a stub, `reset {regs}` and `cont {stops}` there.

**A call at a debug stop.** A debug stop (a breakpoint's or a watchpoint's) is inside a tick: the lab is inside a call
of its own (its `call_depth` is 1 or more), whose frames are live on the harness stack below the top where a call's CALL
writes, the CPU may hold state the 16 registers do not show (the flags' undefined bits and the PSW hazard a `mov` to
`psw` leaves, which a register write clears: `src/core/cpu.mjs` `setRegs`), and the stand-ins are in the middle of their
work. So a call there also puts back the CPU's whole context (the machine's `cpuContext`: every CPU word, the run loop's
flags but the interrupt request, the interpreter's TB-start record, a pending debug stop) and the harness stack (512 KiB
under its top), and it ends before any lab hook but the builtins memset and memcpy, `prop_get` (the property read, which
answers from the property map or runs the read natively and changes only its own logs), the kernel's prints (`printf_x`,
`printf_d`, `puts`, `puts2`), `errlog` and `clk_ctrl` answers: `CallHooked`, its detail naming the hook, with everything
put back. The prints, `errlog` and `clk_ctrl` (since 2026-12-13, `src/debug/call.mjs` AT_STOP_HOOKS, D) read their
arguments and memory, append to the kernel's event and error logs and answer 0 or nothing; the run reads those logs back
(a step fails on an unexpected error-log entry), so at a stop the call takes their new entries into its `prints` and
`errlog` and cuts the logs back to where they were. The others stay refused: the RTOS calls and S-HEAP move queues,
flags and the heap, the observers record the state the session reads, and the device and application stand-ins hold
state in the middle of the tick (X, `test/test_call.mjs`, 2026-12-13: on E143 at a watchpoint's stop `puts`, `errlog`
and `clk_ctrl` answer with their entries in the call's answer and the kernel's logs as before, `S-HEAP malloc` and
`S-HEAP free` end as `CallHooked`, and the session's memory after equals a session's without the calls; a `puts` between
ticks leaves its print in the log, the control). Measured (X, `test/test_tools.mjs`, 2026-11-14): on E143 the settings
getter for id 24 called at a breakpoint on it gives 3, as between ticks, and every later step's lab time and frame, the
harness stack at the stop and 64 MiB of DRAM at the end equal the run without the call; with the harness stack not put
back the resumed step faults (fault 3), and on E147 a call of the getter at the EXIF fill site's stop in S2 leaves the
rest of the shot and its Exif unchanged. At a watchpoint's stop (since 2026-11-16) the call runs the same way once the
stopping watchpoint is cleared (the session's `break:off`, the live op's `watch` without it); where the harness's own
single step met the watchpoint (a pass-through observer's instruction, `src/lab/sim.mjs` `s`), the step left a debug
stop pending that the call's own continue would take at once, so the call drops it and the context puts it back.
Measured (X, `test/test_tools.mjs`): on E143 the getter called at a continue's watch stop on the stack and at the watch
stop in the step of `obs-vt4` (its `movm` pushing, in the MENU press) gives 3, and every later step, the harness stack
and 64 MiB of DRAM at the end equal the run without the call; with the pending stop left the call ends at the trampoline
at once (`FirmwareError` "stopped at 0xa2100000"). The live op answers the same (`test/test_call.mjs`,
`test/test_live.mjs` over `--attach`).

**Settings by the firmware's own names (`setting`).** The firmware names every setting id in a table of 52-byte
records in container block 2, which the lab does not load (`docs/om1-settings-spec.md` section 10); E118, E122, E125
E129, E132 and E137 in a table of 72-byte records with their ids, a name taken only where the body's descriptor DB
confirms its id (none past about id 1500, 621 on E132, 233 on E137; `docs/hle-gaps/4.6.md` 4.6.23, 4.6.24). The node
hosts read it from the user's own firmware when first asked (`host/setnames.mjs`: block 2 from `unpacked/` where it is
there and pinned in `BLOBS.sha256`, else from the body's `.BIN`, its checksum and the `.BIN`'s main code block checked;
kept in memory for the process, nothing written), found by its form (`src/fw/setnames.mjs`); the repository holds no
name table. On the live route `setting` takes a setting by id or by name and answers its id, the body's name for it and
its value by the settings getter, run as `call` runs it (so also at a debug stop); with `bank` (and `row`, 0 or 1) the
word
a custom mode's bank keeps instead (`docs/hle-gaps/4.7.md` 4.7.65). `settext` with `save: [section, ...]` or `load:
text` is the settings text of the tokens `settings-save:` and `settings-load:`, between ticks only
(`src/debug/settext.mjs`, `docs/hle-gaps/4.7.md` 4.7.67). A `setting` by name:

```
{"op": "setting", "setting": "MODE_EXPOSE"}
  -> {"setting": {"id": 24, "name": "MODE_EXPOSE", "value": 3, "hex": "0x00000003", "value_name": "MODE_EXPOSE_PROGRAM"}, "steps": 337}
{"op": "setting", "setting": 897, "read": false}
  -> {"setting": {"id": 897, "name": "MODE_COLORTONE_DIAL"}}                             (E147)
{"op": "setting", "setting": 269, "bank": 5}
  -> {"setting": {"id": 269, "name": "MODE_ASPECT_RATIO", "bank": 5, "row": 0, "value": 1, "hex": "0x00000001"}, "steps": N}
```

The ids are per body (E143's 897 is `MODE_COLORTONE_DIAL_NEUTRAL`): a name is resolved in the run's body's table only,
and one it lacks answers `BadRequest`; an id no name is known for answers with `name` null, and a name whose id the
firmware's own list does not fix (`MODE_LANGUAGE`) is refused with that reason (4.6.24); E130 and E133 hold no list, and
their names have an id only where their own tables confirm it (4.6.28). The bodies whose block 2 holds no such table
(E120, E140, E142, E145) take ids only, and so does the browser player booted from its cache (below). Checked (X,
`test/test_setnames.mjs`, on E143, E146 and E147): `MODE_MOVIE` is 44 and reads as `GET:44` does, on E147 the still /
movie switch moves it with `MODE_ACTION_DIAL`, an unknown name and a malformed request are refused.

**Setting names in the browser player (2026-12-14).** The Worker reads block 2 from the `.BIN` the page was given, at
the boot, after `src/fw/labfw.mjs` has checked the same file's main code block against the model's digest
(`web/setnames.mjs`): the block's body descrambled into one buffer 8 MiB at a time (E143's block 2 is 143,785,920
bytes, so the stored bytes are never held whole beside it), its checksum total checked to be 0 as `decodeBlock` checks
it, and the table found in it by `src/fw/setnames.mjs`' own `nameTable` and `readNames`, the rule node's
`host/setnames.mjs` applies (D). The names are held for the session only: the body is dropped once they are read, and
nothing of block 2 goes into the OPFS cache. The Worker hands them to the live route as its host's `settingNames()`
(`env.debugHost`), so `/api/debug` takes `{"op": "setting", "setting": "MODE_MOVIE"}` there as on node, and refuses a
name the body lacks with the table's own message (`E143 has no setting named ...`); where there are none it says why
(the body's block 2 holds no table, the boot came from the cache) and still takes ids. It posts them to the page as a
`setting-names` progress message (`count`, `source`, `names`, `error`): `web/index.html` shows the count and the file
under the session's options, resolves an id or a name in its Setting row by `SettingNames` (refusing a name the body
lacks; with `debug_api=1` also reading the value through the route's `setting` op), and the subject line prints the
name beside setting 1682. On node the read took about 0.2 s for E143's block 2 (52 ms to descramble, 136 ms for the
rule's scan; X, 2026-12-14). Checked (X, `test/test_web.mjs`): on synthetic containers a table across the reader's
chunk boundary reads the names `nameTable` reads on `decodeBlock`'s body, and a container without block 2, a byte of
block 2 changed and a block 2 without a table are refused (`setnamesBinTests`); on E143 in the Worker (a node worker
thread, `OM_FW_DIR=fw`) the progress names `MODE_DRIVE` to `MODE_LABEL_PLAT_END` with 44 `MODE_MOVIE`, the route's
`setting` by `MODE_MOVIE` answers id 44 and its value by the getter, by 44 with `read: false` the name, and
`MODE_NOPE` is refused by E143's table, not as a host without names (`workerTests`).

**Open.** A boot from the browser's cache has no names (the cache holds the main code and resource blocks and the NAND
extract only; keeping the names beside them would need a manifest entry and the cache's version raised). The bodies
whose block 2 holds the 72-byte records have names in the browser as on node since 2026-12-22 (I: not run in a Worker;
`docs/hle-gaps/4.6.md` 4.6.24). The page's Setting row was not exercised in a browser here (no Chrome run): only the
Worker's side is tested.

The open items are in `docs/ROADMAP.md` "Debug API follow-ups".

## Patch overlays

`--patch FILE` on `bin/play.mjs`, `bin/nav.mjs` and `bin/debug.mjs` runs the firmware with a patch file's byte patches,
applied in memory to the stock blocks after their `MODELS` digests are checked; nothing is written to disk and the
blocks in `unpacked/` stay as they are. The option repeats: the patches of every file given are checked together.
`--main FILE` on the same three tools takes a whole patched main code block instead (a decoded block of the stock
block's length, as caduceus-om3's `firmware/build.py` writes `main.bin`): the overlay is its runs of bytes that differ
from the stock block, one patch per run, checked and reported as `--patch`'s (`checks/lib/env.mjs readMainFile`).
`--main` and `--patch` exclude each other (a usage error, exit 2): the block is the whole change to the main code block.
The browser player's start option Patch takes one patch file the same way, in the Worker (the file is read in the
browser and neither uploaded nor cached); it has no `--main`. `bin/modelcheck.mjs` takes `--patch FILE...` or `--main
FILE` with exactly one model named (another number is refused, exit 2: a patch file is for one build) and runs its path
on that model's patched firmware; it implies `--no-port`, and its line and audit (below) come with the path's.

`--main FILE` also takes the `.BIN` container that holds a patched main code block, the file a modder flashes
(`bin/session.mjs`, `bin/play.mjs`, `bin/nav.mjs`, `bin/debug.mjs` and `bin/modelcheck.mjs`, all through
`src/fw/patch.mjs mainFilePatches`). The container's head must name the run's model at the version of the release the
lab runs, with the main code block at the release's place and length; that block is descrambled and compared with the
stock block as a bare one is, and the same overlay, audit and loaded-ranges path follows (X, `test/test_identify.mjs`
on E143 and E147: a `.BIN` with 16 changed padding bytes gives the bare block's steps, lab times, frames and audit).
**Only the main code block and the resource block are taken.** The resource block (flags `0x0101`, where the release has
it) is descrambled too, and the runs of its prefix (the part the lab reads) that differ from the stock block are
patches of it, beside the main block's. Bytes changed past the prefix are counted and listed as not applied. The
container's other blocks are not read. A main block whose checksum total is not 0, as after a change without
recomputing it, is read all the same. The summary's `not_applied` and the patched line say all of this (`not applied:
container (...), checksum (...), resource (...)`), so a run on a `.BIN` checks the changes to the two blocks the lab
loads, not the file an updater would accept. `bin/debug.mjs` loads the main code block alone, so it does not read the
resource block. A `.BIN` with nothing to patch in either block is refused, and the refusal says that a change in
another block is not seen by `--main`. Another body's `.BIN` or stock block (bodies share main block lengths: E143,
E146 and E147 do), another release's, and a `.BIN` cut short, with bytes after its last block, without one of the
release's blocks or with another load address in a block's head (`src/fw/binblocks.mjs`) are refused by name. A `.BIN`
that holds the release's stock main code block under another version field is the release rebuilt with that field
rewritten, which is how E-M1-Miii's builder numbers its test builds (`1.6xx`..`1.7xx`, head and tail). It is `modified`
and taken, so its resource block changes apply (X, `test/test_mods.mjs` on E139). A changed main block under another
version field stays `other-version` and is refused, because the head cannot tell a modified build from another release.
To run a builder build whose mods change block 0, give its mods as `--patch mods.json#...` (above), or build it with the
release's version (`1.600`).

What a file is comes from `src/fw/identify.mjs` (`identifyBytes` for a file held whole, `identifyFirmware` for a
reader; Worker-safe, and it answers instead of throwing): `stock` (the main block's sha256 is a `MODELS` body's; of a
container, its head also names that body and its release's version, its blocks are the release's by kind and load
address, the main and the resource block lie where the release's do, none is cut and the last ends the file; the bodies
of its other blocks are not read, and the reason says so), `other-version` (a head naming a `MODELS` body with another
version field, around a main block that is no body's), `modified` (the release's head, place and length around another
main block; the release's place, length and stock main block under another version field; or a bare block of the length
of one or more bodies' main block with an unknown sha256, every such body a candidate) or `unknown`, each with a reason
in words. A container's body is its head's model field and its block's digest, never a length. The rule that the head's
model field is the body code's digits and a 0 and its version field the four digits of the `.BIN`'s name holds on the 19
bodies' `.BIN`s (X, `test_identify.mjs --files`). The gates that refuse a file say what it is with it: the browser
player's and `bin/fetch-fw.mjs --bin`'s (below), and `--main`'s.

```sh
node emu/bin/play.mjs --patch mine.json                         # the player on the patched firmware
node emu/bin/nav.mjs --patch a.json --patch b.json 'MENU DOWN'   # two files, checked together
node emu/bin/debug.mjs --entry 0x502d0336 --stop 0x502d0336 --patch mine.json --read 0x51ffff00:16
node emu/bin/play.mjs --model E147 --patch caduceus/releases/v0.29/patch.json --nvram off   # a release file as it is
node emu/bin/play.mjs --model E147 --main build/main.bin        # the block a build wrote
node emu/bin/session.mjs --model E147 --main build/OLY_E_147_1100_0000_0000.BIN wait:1500 s1   # or the .BIN it wrote
node emu/bin/modelcheck.mjs --patch caduceus/releases/v0.29/patch.json E147
node emu/bin/session.mjs --model E142 --patch ~/.om-emu/thirdparty/caduceus-ep7/v0.34a/edits.json wait:3000 menu   # an E-P7 release
```

A patch file is JSON: a list of patches, or an object whose `patches` is one. A patch is `{block, offset, old, new,
label?}`, `old` and `new` base64 of one length, as the templates of azqeurio/om-c-firmware give them, or the ND128
manifest's `{decoded_body_offset, before, after}` (hex, the main code block). `block` is the index in the `.BIN`'s
container (0 the main code block, 1 the resource block where it follows the main block, as on every body of
`src/fw/models.mjs`) or a name: `main`, `resource`, or a block file's name holding its `blk<offset>`. `offset` (an
integer or `"0x..."`) is into the block's body as unpacked, before `src/fw/expand.mjs`, so on E143 the run-time address
is the offset plus `0x60021020` and the disassembly notation's the offset plus `0x50000000`. The lab loads two blocks,
so a patch may target the whole main code block and the part of the resource block the lab reads (its prefix,
`src/fw/resprefix.mjs`: 9.6 MiB on E143); another block is refused.

A file may also be one object of digest-anchored runs, the release `patch.json` of caduceus-om3 (third-party film-look
patches for the OM-3, E147), format `om3-patch-1` (their v0.16..v0.19) or `om3-patch-2` (v0.20 on): `{format,
main_base, main_sha256_before, main_sha256_after, runs: [[address, hex], ...], ...}`, each run the new bytes at a
run-time address of the main code block, so its offset is the address less `main_base`, which must be the model's
image base. The runs carry no old bytes; the digests are the anchor instead: the file is refused unless
`main_sha256_before` is the stock main block's sha256 (only then are the stock block's bytes taken as the old ones, for
the overlap rule and the count) and unless the patched block's sha256 is `main_sha256_after`. So such a file is the
whole change to the main block: another file's patch to it is refused, one to the resource block is taken. The
release's own description (`name`, `version`, `description`, `stock_file`, `stock_sha256`, `stock_size`,
`result_sha256`, `changed_bytes`) is not read; `om3-patch-2`'s `frames` (white Frame Art layers in container component
2, a block the lab does not load) and `card_files` (files the release puts on the card, which are not in this file) are
not applied and are said so, never dropped silently: the summary's `not_applied`, a `; not applied: ...` tail on the
patched line, the page's red line; a field of neither kind is refused, so a later format's new content is never left
out unnoticed. Every caduceus-om3 release from v0.16 to v0.40.2 is taken as published (X, 2026-11-13: 19 files,
2026-11-17: 8 more and 2026-11-22: 8 more, each patched block's sha256 its `main_sha256_after`), and `test/test_caduceus.mjs` runs each against its pins when
`OM_CADUCEUS` names a checkout of theirs (Tests).

A file may also be the release `edits.json` of caduceus-ep7 (cakelesscoder/caduceus-ep7, Apache-2.0: film-look patches
for the PEN E-P7, E142 1.1, whose stock `.BIN` is the one om-emu pins): `{components: ["0x100", "0x101"], edits: [{kind,
addr, expect, new, why?, source?}, ...], ...}`. `kind` is the container component an edit targets, by its block head's
type (the `.OE.<type>.` of an unpacked block's name: `0x100` the main code block, `0x101` E142's resource block, its OSD
data); `addr` is a run-time address of the main code block (its offset the address less the model's image base) or
`"off:0x..."`, an offset into the component's body; `expect` and `new` are hex of one length. The `expect` bytes are the
patches' old bytes, so every one is checked against the stock block and a mismatch is refused naming the edit and its
address (`edits.json edit 0 (0x603537f0): old bytes differ ...`); an edit whose kind is not in `components`, a run-time
address on another component than `0x100`, a component the lab does not load and an edit field besides the six are
refused too. The file's other top-level fields (their builder's record: sources, labels, symbols, per-feature tables)
are not read. Edits to the resource block patch the bytes the lab draws from, and the summary gives each patched block's
count of changed runs (`ranges`) next to its patches; the audits keep reading the main block's runs. v0.34a is taken as
published on E142: 531 edits (498 main, 33 OSD), 155353 bytes changed, the count its `build.json` gives (X, 2026-11-22).
`test/test_ep7edits.mjs` checks it when the release's files are at `~/.om-emu/thirdparty/caduceus-ep7/v0.34a/`
(`OM_THIRDPARTY` for another root; they publish no release asset, so the files come from the tag's `releases/v0.34a/`
and are pinned by sha256 in the test; without them that part is NOT RUN).

A file may also be an E-M1 III Mod Builder pack, the `builder/mods.json` of dfeldt91-blip/E-M1-Miii (third-party mods
for the E-M1 Mark III on 1.6, which is the release the lab runs as E139; that repository has no licence, so only the
format is read here and none of its bytes are kept): `{format: 1, firmware: {name, sha256, size}, mods: [{id, title,
..., requires, stock_sha256, edits: [[block, "0x<address>", hex], ...], generator?, options?}]}`. A pack holds many mods,
and a run takes the ones you name after a `#`: `--patch mods.json#stack_any_lens,scp_menu` (without a list it is
refused, and the refusal lists the pack's ids; a name with `#` in it that is itself a file is read as it is). A block 0
edit's address is a run-time address in the image with the main block's olycompress containers decoded in place
(`src/fw/expand.mjs expandBlobs`), so the edits apply to that image, not to the block as stored. That matters on E139:
some edits lie inside the containers (`scp_menu` at `0x60e7c208`), where the stored block holds packed bytes. Block 1
edits are offsets into the resource block and must lie in the part the lab reads. The edits carry no old bytes. The
anchor is the mod's `stock_sha256`, the sha256 of the stock bytes under its edits in their order, and that check comes
before the stock bytes are taken as the old ones. `firmware.name` must be the model's `.BIN`; its `sha256` is of the
whole `.BIN`, which the lab does not hold, so it is not read. The pack is refused if a named mod is missing, a mod
`requires` one that is not named, a mod is generated (its `generator` makes bytes at build time, so they are not in
the file), two mods share a byte, or its edits are given with a patch to the main block as stored. The summary's
patched block is then `image` (its sha256 is the patched image's, which is also what keys the build's own S-NVRAM file),
the line lists the mods taken, and the audit's changed ranges are the image's offsets (decoding in place keeps
them). `bin/debug.mjs` refuses such a file, because it runs the block as unpacked. All 15 mods of `mod-builder-1.19` that
have edits and no generator match E139 as the lab runs it (each `stock_sha256`; X, `test/test_mods.mjs`, with the pack
under `~/.om-emu/thirdparty/E-M1-Miii/mod-builder-1.19/` pinned by its sha256). `stack_any_lens` and `scp_menu` boot to
the shooting screen with live view and have their new bytes at their run-time addresses (X):

```sh
curl -sSfL --create-dirs -o ~/.om-emu/thirdparty/E-M1-Miii/mod-builder-1.19/mods.json \
  https://raw.githubusercontent.com/dfeldt91-blip/E-M1-Miii/mod-builder-1.19/builder/mods.json
node emu/bin/session.mjs --model E139 --patch ~/.om-emu/thirdparty/E-M1-Miii/mod-builder-1.19/mods.json#stack_any_lens \
  wait:1500 expect:mem:0x606983f9=cbcb
```

A file may also be an OMKit platform patch (`release/platforms/<platform>/<firmware>/patch.json`), the edits that put
OMKit's card loader into the firmware. It is anchored by its component's `payload_sha256_before` and
`payload_sha256_after`, as a digest-anchored file is; only the main code block (`0x0100`) is taken, and a file that edits
another component is refused. The code the loader then reads comes from the card: see "A mod that loads its code from the
card" under Scripted sessions.

The overlay is refused, with the reason and exit 1 before any lab starts, unless every file can be read, every patch
is well formed, every patch's `old` bytes are the stock block's at its offset, no two patches overlap (across files
too) and each lies inside what the tool loads (`src/fw/patch.mjs`; debug.mjs loads the main code block alone, so it
refuses a patch to the resource block). The browser player refuses its start likewise, also when it could not read the
chosen file. A patched run says so everywhere it reports: a `play: patched firmware: ...` line on stdout (nav's
`patched: ...`; debug.mjs's `debug.mjs: patched: ...` on stderr) with the count, the bytes changed and each patched
block's sha256 next to the stock one; the player's status and `GET /api/session` carry the summary as `patch` and the
page shows it as a red line under the status bar; session.json has it as `patch` (it is not among the session's
`args`, so a `--replay` of a patched session needs `--patch` again: without it play.mjs refuses the replay, exit 1
before the server starts, rather than run its inputs on the stock blocks; a session.jsonl records no patch);
debug.mjs's JSON has `patch`, and `--serve`'s `load` without an image loads the patched block (its response's `image`
is `patched: FILE...`). A play server with `--patch` or `--card-put` refuses a model switch, and debug.mjs takes
`--patch` neither with `--image` nor with `--attach`. The player keeps a patched build's camera state apart from the
stock one's: its default S-NVRAM file is `~/.om-emu/nvram-<model>-<the first 8 hex digits of the patched main block's
sha256>.json`, and the start line says it is the patched build's own; `--nvram FILE` (or `OM_EMU_NVRAM`) is used as
given. The browser player's Patch option does the same in OPFS: the patched build keeps its document under
`nvram-<model>-<8 hex>`, not the stock `nvram-<model>` (`web/opfs.mjs nvramDir`; `GET /api/session`'s `nvram` names the
directory and that it is the patched build's own), and "Forget the kept settings" removes the stock build's and every
patched build's.

The lab's ports, facts and hooks were written against the stock block, so a session on patched firmware checks where
they meet the bytes the overlay changed (`src/lab/patchaudit.mjs`; for a code address "on patched bytes" means its
first instruction overlaps a changed byte, for a run-time data address its byte, or its 4 bytes for a fact known to
name a 32-bit word: the section loader's end words, `sections.ends`):

- The hook rule: a lab hook reached at a pc on patched bytes stops the session with a `PatchHooked` error naming the
  hook, its pc and the changed bytes. The lab's stand-in would run in place of the patched code there, so the session
  would report on firmware it is not running; a refusal is the only honest outcome (the ground rule), and it falls at
  the hook's first use, not at its install, so a hook the patched code never reaches stops nothing. The lab's
  pass-through observers are exempt: hooks that only read registers and memory, record, and then single-step the
  instruction at the pc, so the patched bytes there run (the `obs-` observers, such as `obs-setting-value` at a
  settings read's return, the return observers of H-TIMER, the CHANGE poll and IRQ attach, camapp 3's TRA result,
  and the RTOS calls the lab only logs; `src/lab/hle.mjs` `hook`'s `pass`). A hook layered over one (`wrap`) is no
  longer exempt, and an observer that writes the firmware's state first (S-ACCSAMPLE, S-TPINTWAIT) never was.
- The audit, after the bring-up (the lab's hooks installed): the status and session.json carry `patch_audit` (nav
  prints a `patch audit: ...` line, modelcheck one per device): `hooks`, the installed lab hooks on patched bytes (each
  stops the session when reached; pass-through observers are left out), and `ported`, the addresses the lab names (moved
  by the port or left in place) and the model's facts on patched bytes, which the lab calls or reads as patched:
  reported, not refused. On E143 these are the lab's own addresses and the constants of `src/fw/facts-const.mjs`.
  caduceus-om3 v0.24.1 to v0.30.3 have two such entries on E147: `0x510d4686` (E143 GET_STRING `0x510bb079`, which the
  lab calls and does not hook: their string hook runs, as on the camera), and `0x60045e9c` (fact `sections.ends[5]`,
  section 6's end word, which they raise on purpose and the lab reads from the patched image, below); v0.40-alpha to
  v0.40.2 add `0x50040163` (E143 `0x5003f5dd`, the settings store's save, whose first bytes their patch turns into a
  jump to their code; X, 2026-11-22); v0.16 to v0.22 have none (X, 2026-11-13: the audit's ported and facts rules on
  every release's overlay, and modelcheck `--patch` on v0.29 and v0.22). The v0.27 and v0.29 sessions found no hook on
  patched bytes (X: play.mjs, modelcheck on v0.29). The changed bytes are those of the run-time image
  (`src/fw/expand.mjs` overlayImage: its difference to the stock one). A patch of a stored byte inside an olycompress
  container (E139, E144, E148) counts where it decodes to, and one of initial data the reset head copies out of the
  block counts at the source and at the copy.
- H-PATCHTASK: a task start whose entry is on patched bytes is taken (the kernel's guard refuses any other entry the
  lab does not model): no stock task's code is there, so it is a task the patch made. The task runs natively, the
  status's stand-ins list H-PATCHTASK and `patch_audit.tasks` its entries (X: caduceus-om3 v0.27's film loader at E147
  `0x50a6e603`, started at power-on).
- H-MODCODE (`bin/session.mjs --mod-code 0xLO-0xHI`, `openSession`'s `modCode`): a task start whose entry lies in that
  RAM range, and a call of the kernel's cache flush that returns there, are taken as the patch's own are. It is for code
  a mod loads from the card, which no patched byte marks. Without the option both are refused. The summary's
  `mod_tasks` lists the tasks' entries.
- H-PATCHFLUSH: a call of the kernel's cache flush whose calling instruction and return address are on patched bytes
  (a stock call followed by a patched instruction does not count) is answered as the stock
  callers the lab lists are (K-CFLUSH returns at once: the lab has no caches, `emu/FIDELITY-NOTES.md` 4.1), where any
  other caller the lab does not list is refused: no stock caller's code is there, so the flush is the patch's own. The
  status's stand-ins list H-PATCHFLUSH. A stock routine the patched code calls that flushes on its own stays refused
  until its caller is listed (X: caduceus-om3 v0.29's halation pass called on an image in main DRAM returns; on a
  buffer outside main DRAM it stops at the window mapper's own flush, `test/test_lookcode.mjs`).
- The loaded ranges: in the loaded-ranges mode (below) the changed bytes that lie where the boot does not load are
  listed at the start, before the lab runs (`play: patch audit: ...`; nav.mjs and debug.mjs print the same line), and
  in the audit's `unloaded` (each piece's run-time address and length, its section, that section's loaded end and its
  end word; `null` with the mode off). On the camera those bytes are stale RAM: code there stops the session when it
  runs, but data there reads S-STALERAM's fill, which nothing else reports. The changed bytes where the boot is not
  shown to load (below) are a class of their own: the line counts them apart (`... where the boot is not shown to load
  (?) ...`) and `unloaded` gives each piece `unshown` (`head` or `stored`), the range and the head copy that bounds
  it. The line says `no patched byte where the boot does not load or is not shown to load` only when neither class has
  a byte.

The patch files are the user's: none is committed here, and the tests write their own (`test/test_patch.mjs`).

A patched run also runs in the loaded-ranges mode by default (`--loaded auto|on|off` on the three tools; `auto` is on
with `--patch` or `--main` on a body whose section loader `src/fw/facts.mjs` reads, every body but E118, E120 and E122,
and off otherwise, `on` being refused by name there; the browser's Patch option takes `auto`). The boot copies the main
block to DRAM section by section, each only up to the value of its end word, plus the reset head's own copies; the lab
maps the whole block. In this mode what the boot does not load holds `0xA5` (S-STALERAM, `emu/FIDELITY-NOTES.md` 4.8),
and code run there stops the session with the section, its loaded end and its end word named (`FirmwareError: pc ...
runs code the boot does not load: ...`), as on the camera such code runs on stale RAM. The ranges no copy the lab reads
is shown to load are filled and guarded the same way, with their own words (`... runs code the boot is not shown to load
(?): ...`, naming the head copy that bounds the range): the head's range from the end of its first copy to section 1's
start (E147 `0x60129000..0x60134000`, where caduceus-om3's slider build once put its code) and the piece of section 1's
gap up to an end the head stores and never loads (E147 `0x603a2bd4..0x603a3804`). The boot stage before the main
block's, which puts the head below its first copy in place, is not read; stock firmware runs nothing and reads nothing
there (`emu/FIDELITY-NOTES.md` 4.8). Raise the section's end word (it is the immediate of the end switch's case; E147's
section 6: `0x60045e9c`) in the same patch to load more; the lab reads the ends from the patched image. The flash view
(`0x50000000 +` offset) keeps every patched byte. Each session also sets the section loader's copied mask, one bit per
section (S-SECLOADED, `emu/FIDELITY-NOTES.md` 7.17), as the loader would after its copies: patched code that tests it
(caduceus-om3's half-press gate; caduceus-ep7's SD loader on E142) needs no poke. That mask is set on all sixteen bodies
of the loaded-ranges mode. Neither models the boot's order: every section is in place from the reset (7.18).

`--sec-ready` (on `play.mjs`, `nav.mjs` and `session.mjs`, with `--patch` or `--main`, on every body but E118, E120 and
E122; off by default, and without it nothing changes) audits a patch against that order instead (`src/lab/secready.mjs`,
`emu/FIDELITY-NOTES.md` 7.20). On the camera CPU 2 copies section n and only then posts its per-section step, which
sets bit n - 1 of the stages' ready word (E143 `0xa32df1f4`, E146 `0xa32df2cc`, E147 `0xa32de58c`;
`docs/hle-gaps/4.6.md` 4.6.4; on the other bodies the start tasks call that step themselves, FIDELITY 7.20), so a hook
in an early section that reaches a later one before it is loaded runs on stale RAM; caduceus-om3's crop round 7 looped
at every start that way, and passed the lab. Two checks, both in the patch audit as `sec_ready` (the status,
session.json and the hosts' `patch audit: sec-ready: ...` lines), whose `findings` list each finding as `{class, site,
disasm, ...}` (the strict mode's shape below; `site` the run-time address, `disasm` its code notation), with the static
pass's counts in `static` and `watched` true while the watch runs:

- `static`, at the start against the stock image: from each hook (a changed run over stock code; a run over the
  `0xff` / `0x00` fill is a cave) the pass follows the patched code it reaches and lists, as class `ungated-branch`, each direct
  branch or call (or `jmp (An)` / `calls (An)` after a `mov imm32,An`) into a later load tier than the hook's section
  (sections 1 to 5 and the reset head's copies, 6 and 7, 8 to 10: the start tasks wait for stages 2 to 4, then 6 and 7
  in USTART4, then 8 to 10 in USTART5; on E142 1 to 4, 5 and 6, 7 to 9; every body's in `emu/FIDELITY-NOTES.md` 7.20)
  with no gate before it on the path: an instruction naming the stage word or the copied mask, a call of the firmware's
  stage test or wait (E143 `0x50024dcf` / `0x50024de8`, E146 `0x50024e9a` / `0x50024eb3`, E147 `0x50024e19` /
  `0x50024e32`), or a call of patched code that does. Each entry gives the branch (`site`, `disasm`), its kind
  (`branch`), its target (`addr`), the sections (`from`, `to`) and the `hook` it was reached from; `static.crossings`
  and `static.gated` count the rest. `static.unread` lists the ungated branches into a section no start task waits for
  (5 on E143, E146, E147, E139, E144 and E148), whose order is not read. A list to review, not a verdict: the pass does
  not know when a hook's stock code runs, and camera-tested releases have entries (below).
- class `unready-run`, during the session: a patched instruction run in section n while bit n - 1 of the lab's stage
  word is clear, one record per `section` and `phase` (`before-bootstage`: before S-BOOTSTAGE sets the word at the settings store's
  start; `cleared`: a bit S-BOOTSTAGE set is clear again; `never-readied`: a bit S-BOOTSTAGE does not set, of sections 8
  to 10 (with CPU 1 native, the default on E143, E146 and E147, their steps set them at the play bring-up, so a record
  there is of code run before that; `emu/FIDELITY-NOTES.md` 7.19) and on the bodies but E143, E146 and E147 every
  section past 1), with the first pc (`site`), the `caller` (MDR), the `word`, the `copied` mask, the bits S-BOOTSTAGE
  set (`staged`), and the counts of instructions and changed pieces. The lab's start does not follow the camera's order:
  it readies stages 8 to 10 only at the play bring-up and with CPU 1 native, and on the bodies but E143, E146 and E147
  stage 1 alone, so a record says where to look, not that the camera fails.

What the pass finds on caduceus-om3's and caduceus-ep7's releases (their gates found, the rest listed) is in
`emu/FIDELITY-NOTES.md` 7.20.

### Strict mode

```sh
node emu/bin/session.mjs --model E142 --strict on --patch mine.json 'wait:1500 s1'   # report the strict classes
OM_STRICT=1 node emu/bin/play.mjs --patch mine.json                                  # the same through the environment
node emu/bin/session.mjs --model E143 --strict cache --patch mine.json 'wait:1500 s1' # and the data-cache model's classes
```

`--strict on|off` on `bin/session.mjs` (`openSession`'s `strict`), or `OM_STRICT=1` in the environment of any tool
that makes a lab (the option wins where given), reports CPU accesses and operations of classes that failed on cameras running
modified firmware and that the lab otherwise runs as asked (caduceus-ep7's safety lessons, their report;
`src/lab/strict.mjs`):

- `misaligned`: a 16- or 32-bit data access off its alignment. The MN103 manual leaves its operation "not guaranteed"
  (`docs/mn10300-isa-spec.md` 2.5) and the CPU core faults it (fault 3), so the session stops strict or not; strict
  adds its site to the list.
- `image-store`: a store into the main code block's run-time span, either DRAM view (a store into a range the boot
  does not load is named so).
- `cave-store`: a store into a range the patch made the boot load (a section's range from its stock end up to the
  end its raised end word holds, as caduceus-om3 raises section 6's), where the patch keeps its own variables: one
  finding per range, its sites counted (first and last, the ones not on patched bytes listed). It needs the
  patch as an overlay (`--patch`, `--main`) on a body whose section end words are read (all but E118, E120 and E122),
  with `--loaded off` too; elsewhere such a store is an `image-store`.
- `init-read`: a load from the source of a boot copy of image data to another address (the E144 family's preload rows,
  E142 among them): caduceus-ep7's issue #48, a read of E142's init word `0x6025aa98` where the boot had put it at
  `0x61fc27d8`, which read 0 on the camera. `unloaded-read`: in the loaded-ranges mode, a load from a range the boot
  does not load or is not shown to load, which reads S-STALERAM's fill unreported otherwise.
- `irq-held`: CPU 0 ran for about 1 ms or longer without a point where it could take an interrupt (PSW IE 0 or IM 0),
  usually the kernel's lock held too long. The record gives the length (`us`), its instructions and uncached loads, and the
  `callers`. The length is an estimate (A-SLOWLOAD): the instructions at the machine's rate, plus 360 ns for each load
  through the uncached view or from a device, which the lab's own clock does not charge. `longest_hold` in the `strict`
  record is the longest one that ended, reported or not; a hold still open at the end is listed with `open`.
- `torn-code`: an instruction in the image whose bytes were stored at run time on both sides of a 16-byte line, so that
  a reader between the two write-backs gets half of it. A flashed patch's own bytes do not count. The finding's `n` can
  count the instruction's decodes, not its runs.
- `cache-range`: the kernel's range-invalidate routine called past its service with an address or a size that is not a
  multiple of 128, which the service refuses: other data in the range's end lines can be lost.
- `kind-swap`: a window mode's word in the display module's kind tables (E148, E144, E139, E143) changed between the
  reads of its start and its end function, so that another kind's end function runs. It needs code that reads the tables:
  the scripted sessions run on those bodies do not reach the display module's own.
- With `--strict cache` (`OM_STRICT=cache`) also a model of CPU 0's data cache (`src/core/dcache.mjs`, A-DCACHE:
  write-back, write-allocate, and 8 KiB in 2 ways of 16-byte lines, as the kernel's flush walks them) beside the lab's
  memory, which has none, for code that mixes the cached `0x6…` and uncached `0xA…` DRAM views without the maintenance
  the camera needs: `cache-stale-read` (a cached load of bytes a CPU uncached store changed behind the line the cache
  holds), `cache-lost-write` (a dirty line written back, by an eviction or K-CFLUSH, over bytes a CPU uncached store
  changed, or dropped by a range invalidate beside it), `cache-uncached-stale` (an uncached load of bytes a cached store changed that only the cache holds) and
  `cache-dma-stale` (a device, the OSD engine, the VSC, the audio port or an image unit, reads bytes that only the cache
  holds; the site is the cached store, `device` the reader and `at` CPU 0's pc then). A device's read is judged over the
  bytes its unit takes: of a run-length bitmap or a JPEG stream, those the decoding used. Only CPU uncached stores count
  as changes behind the cache: the lab's own writes stand for hardware whose maintenance it does not run. Every CPU RAM
  access takes the slow paths, so a run is slower. The model is CPU 0's, so under it `--cpu2 auto` (the default) stands
  CPU 2 in on E143, E146 and E147 too, and CPUs 1 and 3 with it, and the session says so; `--cpu2 native` is refused.

Each site is a finding `{class, site, disasm, addr, ...}` (the class above, the accessing instruction's run-time pc and
its code notation, the address, then the size, the value, MDR as `ret` and a count; `sec_ready`'s shape), listed in
`findings` under `strict` in the session summary and the play status, beside `patch_audit`, and as one `strict:` line on
stderr at the end of a scripted run. At most 256 sites are kept per class; more are counted as `dropped`. The run goes
on after a report (but not after a misaligned access's fault). Stock firmware's own sites are counted as `allowed`, not
listed: the allowlist is read from the stock image by rule on every body (`src/fw/strict-allow.mjs`: the OSD palette
setter, one menu page's list, the E143 family's in-place `.data`, one table filled under the lock at the start;
`emu/FIDELITY-NOTES.md` 7.21). A site on bytes the
patch changed is listed even when a rule names it. A stock site that no rule names and no measured session reaches would
be listed too. Off, the default, it costs nothing: no page leaves the memory's fast paths.

### CPU strictness faults

```sh
node emu/bin/session.mjs --model E143 'wait:1500 s1'                       # lenient, the default: the summary's cpu_faults and a cpu-faults: line
node emu/bin/play.mjs --cpu-faults strict                                   # stop at each, as before 2026-12-02
node emu/bin/debug.mjs --entry ADDR --cpu-faults lenient                    # debug.mjs stays strict unless told
node emu/bin/session.mjs --model E143 --cpu-faults report ...               # lenient, and a trap's error ends with the firmware's own NMI report
```

Where the firmware reads an undefined flag, touches PSW inside its write window, sets a reserved PSW bit, divides by 0
or overflows a divide, or gives the float unit a NaN, an infinity or a subnormal, the ISA leaves the result open.
`--cpu-faults lenient`, the default since 2026-12-02 (`bin/play.mjs`, `bin/session.mjs`, the web player;
`createMachine`'s `cpuFaults`, the Simulator's `env.cpuFaults`), completes each with a named assumption's value (A-CPU-UNDEF,
A-CPU-PSWDELAY, A-CPU-PSWRSV, A-CPU-DIV0, A-CPU-DIVOVF, A-UDF-IEEE, A-UDF-FCMP, A-UDF-F2I; `emu/FIDELITY-NOTES.md`
3.2 lists the values and their evidence) and counts the hits, with the first and last pc, in the status's and
session.json's `cpu_faults`. It is not among session.json's args: give it again with `--replay`. Lenient also lifts
two stops of the lab's memory map (`emu/FIDELITY-NOTES.md` 3.6): a store into CPU 0's page `0x50000000..0x5000ffff`
writes it as local RAM (A-FLASHRAM; the interrupt entry's pushes there too, which strict drops), and a code fetch
through the bus window onto a live-view range reads it (A-LVFETCH). In `bin/session.mjs` a step's record carries
`cpu_faults`, `{id: count}`, when the step hit an assumption. A run with a hit rests on that assumption's value, not
on evidence. `--cpu-faults strict` keeps the stops (fault 6, or 1 in the UDF float unit; fault 2 and `Unported` for
the two memory-map cases): `bin/debug.mjs` and `bin/ustart.mjs`'s start probe default to it, and the checks and tests
that test the faults pin it (check_isa's vectors, check_irq, check_perf's stepped runs and P10a, test_vectors,
test_core's lockstep and bsch flags, and a few probes and controls whose record is a firmware stop).

`--cpu-faults report` (`bin/session.mjs`, `bin/play.mjs`) is lenient, and where the CPU still stops at an unmapped or
misaligned access or an unknown opcode the error ends with what the firmware's own NMI handler prints: the pc, the
registers, the task and the error's class (S-NMIREPORT, `emu/FIDELITY-NOTES.md` 8.4).

## The card's files

A modified firmware that reads files from the card (its settings, its tables) needs them there before it starts, and
what it writes is read back after. `bin/card.mjs` does both on a saved card (`.omsd`: the player's kept card, or the
file `--card` or `OM_EMU_CARD` names):

```sh
node emu/bin/card.mjs new CARD.omsd [--model CODE] [--size GiB] [--force]   # a blank card the firmware formats
node emu/bin/card.mjs ls CARD.omsd [PATH] [--recursive]
node emu/bin/card.mjs get CARD.omsd OM3MOD/CADLOG.TXT log.txt              # LOCAL '-' for stdout
node emu/bin/card.mjs put CARD.omsd looks.bin OM3MOD/LOOKS.BIN [--stamp now|YYYY-MM-DDTHH:MM:SS]
node emu/bin/card.mjs put CARD.omsd photo.jpg DCIM/100OMSYS/P1010002.JPG --photo --stamp now   # a JPEG for playback
node emu/bin/card.mjs mkdir CARD.omsd A/B
node emu/bin/card.mjs rm CARD.omsd OM3MOD/DEBUG.TXT
```

`new` puts a blank card (8 GiB SDHC, or `--size` GiB: above 32 an SDXC card) in a headless play session of the model
(`--model`, else `OM_EMU_MODEL`, else E143; its firmware provisioned on first use as `bin/play.mjs`'s), whose insertion
formats and mounts it by the firmware's own path, and saves it: the layout is the firmware's (FAT32 in an MBR partition
on an SDHC card; on an SDXC card exFAT on E143 and E147), not a lab-made one, and the card holds no file yet. An
existing file is refused without `--force`. `ls` and `get` read the volume with the independent readers
(`refs/volume.mjs`), as the tests and the Card panel do. `put` (making the parent directories), `mkdir` and `rm` (a
file) write it with `src/lab/cardfs.mjs`, from Microsoft's FAT and exFAT specifications and sharing no code with the
readers: on FAT32 an 8.3 name stored upper-case, any other printable ASCII name as a long name with a short alias
(`E100NIGHT.ISP` as `E100NI~1.ISP`; both are compared without the case of a-z), and a name with another character, such as
`straße.txt` or one with the `ﬁ` ligature, refused, not folded into `STRASSE.TXT`; on exFAT any name the specification allows; every entry it writes is dated 1980-01-01 00:00:00 (the FAT
epoch, not a time anything happened) unless `--stamp` gives one; the FAT's copies, FSInfo's free count and next-free
hint (FAT32) and the allocation bitmap (exFAT) are kept, and an operation that fails (a full card, a name refused, a
broken chain) changes nothing. A blank card is refused with the way to format one. Exit 0; 1 refused or failed (the
reason on one stderr line after `card.mjs: `: a LOCAL that `get` cannot write and a card that cannot be saved too, the
card then as it was and no temporary file left, and a card that something else changed while the command ran); 2 a usage
error. The readers compare a name one character for one (ECMAScript's case-insensitive rule: no character folds into
two, nor a non-ASCII one into ASCII), so `get` and `ls` of `straße.txt` do not find `STRASSE.TXT` either.

`--photo` writes the Exif header the camera's playback asks for before a plain JPEG (4:2:2 or 4:2:0, baseline, the
standard Huffman tables; `jpegtran in.jpg > out.jpg` makes one of most others); a JPEG the camera would not show in full
is refused (`web/photo.mjs`, `docs/hle-gaps/4.8.md` 4.8.43). So is one whose own header puts its scan past the 66560
bytes the camera reads as the header: it would show the thumbnail alone.

`--card-put DOS/PATH=LOCAL` (repeatable) on `bin/play.mjs` puts LOCAL's bytes on the kept card (`--card`, `OM_EMU_CARD`,
or the model's own) at the first session's start, before the firmware's insertion mounts it (once: a lens change from
the page does not put them again). A firmware update file goes to `OL_SALES`. On E143, E146 and E147 the Firmware
Version page then offers it, and the camera's own update runs up to its OK or NG. Nothing is written: the lab records
each write and does not do it (`docs/hle-gaps/4.7.md` 4.7.75). The files are checked on a copy before the server starts
(exit 1 with the reason: no kept card, a blank or missing card, a name refused), and the card is saved with them once at
rest. Other node tools get the same from `src/lab/cardfs.mjs`: `withCardFiles(env.card, [{path, bytes}])` wraps a
session's card so the files are put at its first open, and `cardPut(card, files)` puts them on a card object
(`src/lab/sdcard.mjs`) directly.

Checked (`test/test_cardfs.mjs`): the writer's volumes read back by `refs/` with their bytes and consistent by the
readers' checks (`FatVolume.check`: the chains, no cluster taken twice or lost, the FAT's copies alike, FSInfo's free
count the FAT's; `ExfatVolume.check`), each of a cleared FAT entry, a cross-link, a lost cluster, a wrong free count, a
changed FAT copy, a cleared bitmap bit and a changed set checksum reported; and the firmware on E143 and E147 (8 GiB
FAT32, 64 GiB exFAT) mounting a card the writer changed: a picture put back under a later DCF number and a file of the
host's own, the next DCF number after the writer's and the firmware's own image count, S2's next picture leaving the
writer's files intact, while a card whose put-back picture's clusters were left free is reported by the reader and stops
the firmware's S2. macOS's `fsck_msdos` and `fsck_exfat` also found the volumes the writer made after 1,500 puts and 500
deletes clean (X, 2026-11-13; not part of the tests). No path of the stock firmware the tests run reads a host-written
file's bytes (the count and the numbering read its directory entry); a modified firmware reading its own files from a
card made with `card.mjs new` and `put` was checked by hand (X, 2026-11-13).

## Scripted sessions

`bin/session.mjs` runs a whole play session from a script, headless and in one process: no HTTP server, no browser, no
import of the lab. It is for verifying modified firmware from a shell script or CI, and its module,
`host/session.mjs` (`openSession`), is **the supported scripting API** of om-emu: a project that drives om-emu
from its own code imports that module and nothing else. Both run the play runtime's Player (`src/lab/player.mjs`) as
`bin/play.mjs` does, with `--idle off` (lab time moves only by the script's tokens), and every token becomes the JSON
inputs `POST /api/input` takes; there is no second runtime and no input the player does not have.

```sh
node emu/bin/session.mjs --model E147 'wait:1500 s1 wait:1200' read:0xa32de590:4 'expect:gui~CA_REQ' shot:live.png
node emu/bin/session.mjs --model E147 --patch patch.json --card card.omsd --card-put OM3MOD/LOOKS.BIN=LOOKS.BIN \
    --nvram nv.json --out run --script flow.txt                # tokens from a file; JSON lines on stdout
node emu/bin/session.mjs --main main.bin --loaded off ...      # --main, --loaded as play's (Patch overlays)
```

Options: `--model`, `--patch FILE...` or `--main FILE`, `--loaded auto|on|off`, `--sec-ready`, `--creative-dial K`,
`--held KEY`, `--a15 auto|off|on` (A15's guard: `auto`, the default, assumes A15 under play's bracket guard, `on`
always, `off` never, so a composite that needs it is not published) and `--device tft|evf` (the display shown at the
start; the `eye` and `lv` tokens and `switch:eye=1|0` switch it later; a body without an EVF, E142, E133, E145, E129 and
E132, refuses all of them by name) as on `bin/play.mjs`, and `--rotate auto|off|on` (PER_ROTATE natively, H-ROTINIT,
auto by default: on where the body has it; the `tilt:roll=R[,pitch=P][,heading=H]` token tilts the body in degrees,
play's tilt input; the heading is for the TG bodies' compass). `--sleep off|on` (`off` by default: the lab keeps the
camera awake, H-AWAKE; `on`, for E143, E146 and E147 under control camapp 3, lets it sleep as its firmware does, inside
the session: a half press, a key or the power lever wakes it, and after 300 s asleep it powers itself off (a `restart`
starts it again, a key does not); `docs/hle-gaps/4.7.md` 4.7.71; on E144 and E148 any input wakes it; 4.7.63). `--usb
cable|host|storage|charger` (`cable` by default): `charger` puts a USB power adapter behind the cable, which supplies
the camera (E143, E146, E147; S-USBCHARGER, `docs/hle-gaps/4.10.md` 4.10.19); `storage` puts a computer behind the cable
that takes the card as a drive (E143, E144, E146, E147, E148; `docs/hle-gaps/4.10.md` 4.10.10); `host` puts a USB host
behind the cable of `usb:plug` on E143, E146 and E147: the camera shows its USB select screen, and each record has the
status's `usb` (`{cable, host, choice, end}`); on another body, or with `--camapp 1` or `2`, `host` is a usage error.
`--hdmi off|on` (`off` by default, as on `bin/play.mjs`) gives the session the HDMI port of E143, E146 and E147, which
the `hdmi:` and `shot:hdmi:` tokens need; on another body `--hdmi on` is a usage error. `--lens KEY|none|list` as on
`bin/play.mjs` (it wins over `OM_EMU_LENS_MODEL`; a usage error on a body with a built-in lens). `--nand extract|bin`:
`bin` reads the whole NAND from the model's `.BIN`, for a resource the extract leaves out. `--loader native`,
`--lv-frames auto|off|on`, `--wifi native`, `--ble shutter|phone`, `--af native`, `--dml scene|net|auto`, `--heat`,
`--pack-temp`, `--speaker-drc on` and `--battery` as on `bin/play.mjs`. `--jpeg full`: a picture's file with all its
detail (`blocks` by default, unlike play's). `--irq any` as on `bin/play.mjs` (the default and the only choice:
interrupts at every instruction boundary PSW allows). `--time machine|lab` (`machine` by default since 2026-12-03; `lab`
the lab clock alone): `machine` makes the machine own simulated time (`src/dev/sched.mjs`, `docs/om1-intc-timer-spec.md`
section 6): every instruction of every core moves the lab clock by `--insn-ns NS` (2 by default, A-INSNTIME, not
measured; A-CORETIME), the timer units and the other cores' wakes run on the device event scheduler (A-COREWAKE), and
the summary's `time` gives the instructions counted (`per` core), their lab time, the events fired and the wakes;
session.json's args record it, and play's `--replay` of such a log needs the same `--time` again (refused otherwise),
and replays its inputs at exactly their logged lab times (H-LABWAIT). `--strict on|off` (absent: `OM_STRICT`) reports
the strict classes (Patch overlays, Strict mode) under the summary's `strict`. `--osd-errors fail|report`: a step in
which the OSD engine refused a picture fails (`fail`, the default) or only lists the refusals (`report`, below).
`--frame-errors report|fail`: a step in which the display's composite was refused, and a shot of the older frame, are
only marked and counted (`report`, the default) or fail (Refused composites, below). `--on-reset fail|restart`: a step
in which the firmware asks for the camera's reset (the sub-CPU's watchdog set to 1 s, or a wait for it) fails (`fail`,
the default: a crash ends that way too), or the camera starts again within the step (`restart`; also after a power-off
that set the start alarm to 1 s): the card, `--nvram`'s settings and the dials stay, the rest of the step is dropped,
and the step's `reset` and the summary's `resets` say who asked (A-RESET-1, 4.7.64). A reset asked for before the start
is done fails under both. `--mask-report`: the longest stretches with interrupts masked, per step (Interrupts masked,
below). `--image-requests` (refused on E118, E120 and E122): the requests the firmware gave its image library in the
step (kind, name, unit, stage, mode, first source; the newest 256), and a refusing device names the newest
(`docs/hle-gaps/4.3.md` 4.3.121). `--card FILE` is the card in the first slot, kept in FILE as play's `OM_EMU_CARD`
keeps it: **the file is written back in place** at each session's end if the firmware wrote to it (copy it first to keep
the original). A session that ends in the middle of a write (at a debug stop, by an error) leaves the file as it was; a
file that a running player or another session holds is refused, one that is not empty and whose card the firmware
refuses stops the session and is left alone (4.8.44), and one that something else changed meanwhile is left, the card
then kept beside it as `FILE-2.omsd`; stderr and the summary's `card_notes` say so. Without `--card` the slot holds a
blank card in memory that the firmware formats at the first start and that stays in the slot for the whole run.
`--no-card` starts with the first slot empty (the card, `--card`'s or the blank one, out of the slot until `card:in`), a
power-on without a card. `--card-locked` starts with that card's lock switch set (E143, E146 and E147; a card the
firmware formatted, so with `--card FILE` or `--no-card`; `docs/hle-gaps/4.8.md` 4.8.50). `--card-put DOS/PATH=LOCAL`
(repeatable, needs `--card`) puts files on that card before the first session mounts it, checked on a copy first as
play's; `--card-get DOS/PATH=LOCAL` (repeatable) copies files off at the end. `--nvram off|FILE` is **off by default**,
unlike play's: a scripted verification starts from a blank camera (S-SETSAVE) unless it names a file, where the camera's
settings and clock are then kept between sessions and runs (S-NVRAM; a file of another model, or one another player
uses, is refused, and a run whose file did not take the settings at its end exits 1). Without a file, a step in which
the camera saves its settings at once says so on stderr and in its record (`settings_dropped`, the stores). `--settle
MS` (default 600) is the lab time after a press, a dial step or a switch. `--out DIR` gets each session's log
(`session-N.json`, `.jsonl`, `.nvram.json`, `.card.json` when the first slot is empty at its start, `.carried.json`
after `power:off`, the forms `--replay` reads; an earlier run's log of the same session number is replaced), and the
relative paths of the tokens resolve against it. `--script FILE` (repeatable) gives tokens before those of the command
line. Each script line and each argument is split at white space; a double-quoted part keeps its spaces
(`expect:exif:DCIM/100OMSYS/*.JPG:ImageDescription~"FILM 1"`), and `#` at a token's start comments out the rest of the
line.

| Token | What it does |
| --- | --- |
| `KEY` (a control id: `s1`, `ok`, `menu`, `right`, `play`, ...) | a press: down, 150 ms, up, then the settle (a display control, `lv` or `eye`, switches the display at its down and has no up: its token is the down and the settle, and `KEY:down`, `KEY:up` and `hold:` of it are refused; until 2026-11-14 its token failed, the player dropping the up) (every wait of a step, these and `wait:MS`, goes to the player as `WAIT` inputs of at most 50 ms, the idle player's slice, below) |
| `KEY:down`, `KEY:up`, `hold:KEY[:MS]` | one edge; or down, MS (2000) ms, up and the settle |
| `DIAL:+N`, `DIAL:-N` (`main_dial`, `sub_dial`; where the body has them `grip2_main_dial`, `grip2_sub_dial` after `switch:fw_2003=0`, `grip1_sub_dial`, `vmain_dial`, `vsub_dial`) | N detents (1 to 8, the player's cap), then the settle; the step sends the player's dial id (the id without `_dial`) |
| `switch:ID=V`, `switch:ID+N`, `switch:ID-N` | a switch or position switch set to V, or stepped N positions either way (`creative_dial`, `still_movie`, `comp_dial`, `mode_dial`, `lever`, ...) |
| `touch:X,Y[:MS]` | a tap at the pixel of the display shown: down, MS (150) ms, up, then the settle; a long MS is a long press. The record's `gestures` are the ones HFW made of it (E143: `PRESS`, `CLICK`; after 1200 ms `PRESS`, `LIFTOFF`) |
| `touch:X,Y-X2,Y2[:MS]` | a drag: down, a move every 50 ms along the line for MS (300) ms, up, then the settle |
| `touch:down:X,Y`, `touch:move:X,Y`, `touch:up:X,Y` | one edge or move, with no lab time of its own |
| `scene:on`, `scene:off`, `scene:KEY=VALUE[,KEY=VALUE]` | the scene before the lens (S-SCENE), the page's scene panel: its live view on or off, and its fields (`preset=moving`, `ev=3`, `meter=frame` (the camera meters the frame, S-METER), `shutter_s=1/125`, `noise=off` (frames without the sensor's noise, A-SCENENOISE-1), `hot_pixels=on` (long exposures have the lab's hot pixels, A-HOTPIX-1), `light=2850K` (the light's colour temperature, A-SCENELIGHT-1; `neutral`: none), `af_point=X/Y`, `layer.0.speed=2`, `liveview=1`, `photo=FILE.jpg`, a picture of the user's own); `subject=dog` with `subject.depth_m=4`, `subject.speed=1`, `subject.at=0.4/0.5` (or `subject.x_m`, `subject.y_m`) adds a subject (car, airplane, train, bird, dog, cat, person; Face & Eye Priority finds the person too; without a place at 0.25/0.7, on the meadow beside the start scene's signpost), `subject.box=X0/Y0/X1/Y1` marks one in the user's picture, `subject=none` takes them all away; `zoom_drive=1`, `-1` and `0` press a power zoom's lever toward T or W and let it go. A `shot:` after `scene:on` is the live view |
| `sound:tone=HZ[/HZ][,level=DB[/DB]]`, `sound:off` | a tone at the camera's sound input (S-SOUNDIN; needs the audio hardware, or one of the 16 older bodies with a card, where a movie's file alone takes it: `docs/model-survey.md` finding 205), as the page's scene panel sets it: 20 to 20000 Hz, the level in dB of full scale as recorded with the camera's sound recording level at 0 (-96 to 0, -20 when left out), `L/R` for the two channels, `level=off` for a silent one |
| `flash:on`, `flash:off`, `flash:KEY=VALUE[,KEY=VALUE]` | an invented flash on the hot shoe of E143, E146 and E147, on or off (S-SHOEFLASH): `mode=ttl`, `auto`, `manual`, `fp-ttl` or `fp-manual`, `multi`, `charge=camera` (the camera switches its charge), `ready=0` (never charged), `code=N`, `caps=ttl+manual` (the modes it has), `form=new` or `relative` (how it takes its light), `manual_light=0`, `warning=1`, `closed=1`. The camera finds it at a poll within half a second or so and identifies it. It keeps its switch's mode while the camera allows it, else it takes the camera's. With the scene on it lights the near layers of the picture, and with `ttl` the camera meters it (`docs/hle-gaps/4.7.md` 4.7.68) |
| `position:lat=DEG,lon=DEG`, `position:search`, `position:off` | the position a phone sends over Bluetooth (S-PHONEPOS; E143, E146, E147, E144, E148, E145), in degrees, a minus for south and west; `search` is switched on without a position yet. Pictures then have it in their GPS IFD, and the live view shows the satellite sign. With `--ble phone` it goes to the camera as the phone's own packets |
| `ble:pair`, `ble:connect`, `ble:half`, `ble:full`, `ble:up`, `ble:movie`, `ble:sleep`, `ble:awake`, `ble:wake`, `ble:drop`; `ble:key`, `ble:key:wrong`, `ble:go`, `ble:wifi`, `ble:remote` | with `--wifi native`: what a remote (`--ble shutter`) or a phone (`--ble phone`) does over Bluetooth (S-BLEPEER, `docs/hle-gaps/4.10.md` 4.10.21; E143, E146, E147). `ble:pair` needs the camera at Start Pairing, `ble:wake` a sleeping camera (`--sleep on`). While that page is up the lab refuses the eye sensor and LV by name |
| `battery:PERCENT` | with `--battery`: the battery's level from now on, which the camera's next check finds |
| `heat:C[:RATE]`, `heat:raw=N`, `pack-temp:C[:RATE]`, `pack-temp:raw=N` | the temperature from now on: the camera's with `--heat`, its battery pack's with `--battery`, `--usb charger` or `--heat`. Degrees, with a rise a minute after them, or the sensor's reading |
| `usb:plug`, `usb:unplug` | the USB cable (S-USBCABLE; E143, E146, E147). A session starts with it out; with `--usb host` the plug brings up the USB select screen |
| `usb:eject` | with `--usb storage`: the computer ejects the card |
| `usb:put:DOS/PATH=LOCAL`, `usb:mkdir:DOS/PATH`, `usb:rm:DOS/PATH`, `usb:rmtree:DOS/PATH` | with `--usb storage`, while the card is lent (after `usb:plug`, before the eject or unplug): the computer copies a file or a folder (LOCAL is read when the step runs, a relative path under `--out`), makes a folder, deletes a file, or a folder with all it holds |
| `hdmi:plug`, `hdmi:unplug` | the HDMI cable (`--hdmi on`) |
| `hdmi:plug:SINK` | the cable with another sink on it: `720p60`, `1080p50`, `1080i60` (its picture is refused, two fields), `480p60`, `dvi`, `noddc` (it refuses its EDID: on E143 and E146 the driver then asks once a second without end, `docs/hle-gaps/4.9.md` 4.9.14; on E147 the camera shows "No Connection", where MENU switches it off, 4.9.15) |
| `wifi:join[:IP]`, `wifi:leave`, `wifi:get:/NAME.cgi?QUERY`, `wifi:post:/NAME.cgi?QUERY=FILE`, `wifi:frame:FILE.jpg` | with `--wifi native`, once Device Connection shows its QR code: a station of the lab's own on the camera's access point (S-WIFIPEER, `docs/hle-gaps/4.10.md` 4.10.20; E143, E146, E147). It joins, asks for a CGI, sends FILE as a body, and saves the live view's next picture. The record's `wifi` has the status, the errorcode, the head and the text; `--out` gets the body. Nothing of the computer's network is used. |
| `wait:MS`, and play's own tokens `WAIT:MS`, `WAIT_UNTIL:NS`, `EV:...`, `SET:id=v`, `GET:id`, `CLOCK:...`, `XCALL:...`, `WINDOWS[:...]`, `OPEN`, `CLOSE`, `INTC`, `VSC`, `B2`, `EYE`, `STORE` | lab time; play's tokens as play takes them (EV, SET, CLOCK, XCALL, OPEN and CLOSE are harness inputs a camera cannot get: the summary lists them) |
| `power:off` | the power lever off: the firmware's own power-off, which saves the kept state (on E144 and E148 down to the supply cut, the record's `supply_cut`); `switch:power=0`, `power` and `hold:power` end the camera's session the same way (`phase` `off`; a `restart` after them carries the controls, a key after them fails) |
| `card:out`, `card:in` (`card:out:2`, `card:in:2`; `:1` names the first slot), `card:in:2:size=GIB` | the card taken out of the first slot (the second) while the camera runs, or put back: the player's card input (S-MEDIA); a later `restart` keeps the slot as it is, so after `card:out` it is a power-on without a card (its log records the empty slot, `card_out`, which `--replay` restores). `card:in:2:size=GIB` puts a new blank card of that size in the second slot when the slot has held none (`card:in:2` alone: 8 GiB) |
| `card:lock`, `card:unlock` (`:2` the second slot's) | the lock switch on the side of a card that is out, moved as on a camera: `card:out card:lock card:in` puts the card in write-protected. E143, E146 and E147; refused by name on the others and for a card in the slot |
| `restart[:card=FILE]` | a new session in this process on the same `--nvram` file and card (or the card FILE from now on, in the slot); after `power:off` the camera's power-on, the mode dial, creative dial, still / movie switch, compensation dial (E122), pop-up strobe (E140, E130, E120, E142, E133) and Fn lever (E143) where they were (the record's `carried`); without `power:off` before it a battery pull, a fresh start at the idle positions |
| `shot:FILE.png` | the last published frame of the display shown (`--device`, the eye sensor) as an RGB PNG, the pixels `GET /api/frame` gives; the record's `device` and `size` say which, and its `source` says in words what the picture is (the lab's composite; S-SCENE's drawn scene or black once its live view has been on, no live-view image before, never a sensor image) |
| `shot:hdmi:FILE.png` | the HDMI output's picture, 1920 x 1080 with the default sink, composed from VSC channel 0 when asked for. It takes no lab time and changes nothing in the session. Fails with the cable out, before the firmware opened the output, or where A15's guard does not let the picture be composed (`--a15`) |
| `setting:ID`, `setting:NAME` | a setting's value by the getter, with its id and the firmware's name for it (the debug route's `setting` op, The debug API): `setting:44`, `setting:MODE_MOVIE`; the record's `setting` is `{id, name, value, hex, value_name}`. A name is the body's own, read from its firmware; one the body lacks is a usage error before the boot. Play's `GET:` and `SET:` take a name too (`SET:MODE_SLEEP=60`), and their records carry `setting` `{id, name, value, value_name}` |
| `setting:ID:bank=N[,row=0\|1]` | the word a custom mode's bank keeps for the setting (by id or name), whatever the mode dial's position: on E143, E146 and E139 banks 5 to 8 are what the dial's C1 to C4 recall, 1 to 4 what the menu's Recall reads, 0 the other positions' while a custom mode is up; on E147 1 to 5 are C1 to C5. The record's `setting` is `{id, name, bank, row, value, hex}`, the stored word |
| `settings-save:FILE`, `settings-save:SECTION[,SECTION...]=FILE` | the camera's settings as the text its software on a PC or a phone keeps, written by the firmware's own code (H-SETTEXT, `docs/hle-gaps/4.7.md` 4.7.67, 4.7.69; E143, E146, E147, E134, E139, E144, E148): the current settings, or the sections named: `current`, `c1` to `c4` for the custom modes, on E147 also `c5` and `m1` to `m5` for its movie modes, or `all`. The record's `settings_text` is `{file, bytes, sections: [{name, settings}]}` |
| `settings-load:FILE` | such a text given back to the camera; `settings_text` also has `result` and `not_taken`, the camera's own lines on what it did not take (at most 50), and `other_camera` where the text names another model or version, which is also printed; it is loaded all the same. A text it would not read to its end is refused, with the line |
| `photo`, `photo:steps` | the settings a photo taken now would be made with, without taking it, read by the firmware's own code (`docs/photo-settings.md`): the record's `photo` is `{settings: {name: value}, unwritten, later, request: {mode, format, flags}, why}`; `photo:steps` adds `steps`, the picture steps the image library plans. A body whose code the rules do not find fails the step with the reason |
| `read:ADDR:LEN`, `call:FN[:d0=..,a0=..,limit=N,space=..]` | the debug route's `read` and `call` ops (The debug API); the call's registers are `d0`..`d3` and `a0`..`a3`, `space=notation\|runtime` says how to read an address outside the image's two ranges; `entry=PC`, `stop=PC` (repeatable) and `frame=MASK/SIZE` make a call into the middle of a function or one that ends at a stop pc; `mdr=V` is `mdr` at the entry (a free `sp` needs the scratch: `call:@FILE`'s `sp`) |
| `dump:ADDR:LEN:FILE` | LEN bytes (at most 64 MiB) from ADDR into FILE through the route's `read`, 64 KiB at a time; the record has `file`, `addr`, `len`, `sha256`, and for the ranges the boot does not load or is not shown to load under the loaded-ranges mode `unloaded` (`[{lo, hi, kind}]`) and `fill`: their bytes are S-STALERAM's fill, not anything a camera holds. A read that fails fails the step and writes no file |
| `call:@FILE` | the `call` op's whole request read from FILE as JSON (`fn`, `space`, `entry`, `stops`, `regs`, `sp`, `mdr`, `stack`, `frame`, `mem`, `read`, `restore`, `limit`, `scratch`; another field or a refused value is a usage error before the boot); one with `mem` is a poke |
| `write:ADDR=HEX` | the debug route's `write`: allowed but **a poke**, listed in the summary and named on the last line |
| `card-ls`, `card-get:DOS/PATH=LOCAL`, `exif:DOS/PATH` | the card as it stands, read by `refs/volume.mjs`; a JPEG's Exif fields by `refs/exif.mjs` |
| `card-put:DOS/PATH=LOCAL`, `card-photo:LOCAL` | a file put on the first slot's card while the camera runs (the card out, written, in again), as it is, or as a JPEG for playback under the next DCF name; the record's `put`: `[{path, size, sha256, replaced}]` |
| `expect:gui=NAME`, `expect:gui~TEXT` | the GUI state's name is NAME, or contains TEXT |
| `expect:mem:ADDR=HEX`, `expect:mem:ADDR!=HEX` | the bytes at ADDR are (or are not) HEX |
| `expect:setting:ID=V`, `expect:setting:NAME!=V` | the setting (by id or name, as `setting:`) reads (or does not read) V, a signed integer; the record's `setting` is `{id, name, value, value_name}` |
| `expect:photo:SETTING=V`, `!=V` | the setting of `photo` (`color_tone`, `color_creator_2_vivid[0]`, `request.mode`, `request.flags`, ...) is (or is not) V |
| `expect:card:DOS/PATH`, `expect:standin:NAME` | the file is on the card; the stand-in is in use |
| `expect:exif:DOS/PATH:FIELD=TEXT`, `~TEXT` | the Exif field (`Make`, `Model`, `ImageDescription`, `UserComment`, `DateTimeOriginal`, `ExposureTime`, ...) is, or contains, TEXT |
| `trace:PC[,PC...][:stack=N]`, `trace:mem:ADDR:LEN[:r\|w\|rw]`, `trace:off` | log each arrival at the pcs and each access to the range (`w` by default) while the later steps run (the debug route's `probe`); `stack=N` (1 to 256) gives each hit at these pcs the N words from `sp` up as they are at the hit (a pc's last `trace:` token sets it); `PC@N` records core N's arrivals alone (0 to 3), a plain PC every core's, and a hit's `core` says which; `off` disarms every trace |
| `break:PC[,PC...]`, `break:mem:ADDR:LEN[:r\|w\|rw]`, `break:off` | stop the firmware where it reaches a pc, or after an access to the range (the route's `break` and stopping `watch`); at a pc a lab hook holds, before the hook answers; a pc is CPU 0's only (`PC@1` to `PC@3` is a usage error), a range any core's: `stopped.watch.core` says whose access it was, `regs` stay CPU 0's, and `core:N` gives that core's right after the access; `off` disarms every stop |
| `resume` | at a debug stop: let the firmware go on; its record carries the rest of the step that stopped |
| `core:N` | native CPU 1, 2 or 3 as it stands (the debug route's `core`): the record's `core` is `{core, active, run, state, regs, status, tasks}`, `active: false` alone where the session stands that CPU in; changes nothing, and runs at a debug stop too |

What the body does not have is a usage error before the boot (exit 2): a pixel off the panel, a body without touch, the
port or the second slot, a size no card has, a scene field or value the scene refuses, the zoom lever on a lens without
a motor. The `scene:` tokens of a script are checked in order on a scene of their own, with the body's built-in lens or
the lens asked for, by the functions the player uses (`applySceneChange`, `zoomDriveRefusal`), so
`scene:layer.2.speed=1` is judged after the `scene:preset=` before it. What depends on the session's state fails the
step instead (exit 1): a plug with the cable in already, a card into a slot that holds one. The records carry what the
input left: `gestures`; `scene` `{liveview, preset}`, with `photo` `{sha256, w, h, file_sha256}` for a picture of the
user's own and `subjects` `[{name, depth_m, speed, x_m, y_m}]` for the added ones; `usb` `{cable}` (with `--usb host` in
every record, with `host`, `choice` and `end`); `hdmi` (the status document's `hdmi`); `slot` `{slot, present}`.

A step also fails where the firmware asks for the camera's reset, and where one of the camera application's tasks has
waited 5 s of lab time for an answer that does not come (the record's `app_blocked`: task, name, on, own, since_ns,
for_ns, return_addresses). A run that ends in such a wait goes on for up to 5 s of lab time to tell
(`emu/FIDELITY-NOTES.md` 8.4).

**Waits.** The camera application's stand-ins deliver at the end of each Player input (`FIDELITY-NOTES.md` 1.5): the
DISPLAY and module replies (S-DISPQ, S-MODACK), S-BOOTDONE and the timed callbacks run in `src/lab/play.mjs`
PlaySession's end (`camapp.tick`), as the idle player runs them after each 50 ms slice. So a step's waits go as `WAIT`
inputs of at most 50 ms (`host/session.mjs` WAIT_SLICE_MS), each the rest of the wait or 50 ms, from where the last one
ended, as the idle player slices toward its target: an input can end past its lab time (the frame it publishes at the
shown device's boundary), so a wait ends within that overrun of its lab time (X, 2026-11-14: E143's `wait:1500` 1534.8
ms, E147's after S1 1500.8 ms; with slices of a fixed 50 ms, the first form of 2026-11-14, the overruns added up, 1634.8
ms and 1585.0 ms). `wait:2000` and `wait:1500 wait:500` end on the same screen. Until 2026-11-14 each wait was one
input, and what the firmware did after a reply waited for the wait's end: on stock E147 with a blank camera `wait:2000`
ended on the power-on screen (4.755 s) and `wait:1500 wait:500` on the shooting screen (4.757 s), and a Caduceus v0.29.1
film picked before a power-off came back as `COLOR 1*` or as its film depending on how the script split the wait before
S1 (X). A play token `WAIT:MS` is still sent as written, one input; since 2026-12-13 that input runs its lab time the
same way inside (`src/lab/play.mjs` PlaySession `wait`: slices of at most 50 ms, the application's tick after each but
the last), in a script, the interactive player and golden's Player scenarios alike: after Level Adjust's Adjust one
`WAIT:2000` had the GUI back on the shooting screen only at its end (2052 ms), now at 951 ms on E143 and E146 and 400.5
ms on E147, as 40 `wait`s of 50 ms do (X, `FIDELITY-NOTES.md` 1.5, `test/test_waitslice.mjs`). A `WAIT` of at most 50
ms, and so `wait:` itself, runs as before; `bin/nav.mjs`, which runs no camera application, keeps its one slice.

A card path takes `/` or `\`, compared without case one character for one (`straße.txt` does not name `STRASSE.TXT`,
as in `bin/card.mjs`); its last part may be a pattern with `*` and `?`, which names the
last match by name (`DCIM/100OMSYS/*.JPG`: the newest picture). Exif text is as the camera wrote it (`Model` is
`OM-3` padded with spaces; `UserComment` is the text after its 8-byte character code). A control the model does not
have, like any malformed token or option, is a usage error before the boot.

Output: one JSON line per step on stdout, the boot first (`token` `open`): `step`, `token`, `ok`, `phase` (the Player's:
`running`, `off`, `error`), `lab_ns`, `gui` (the GUI state's name), `frame` (the first 16 hex digits of the published
composite's sha256, as the status and the session log give it), then the step's result: `hex` (read), `fn`, `d0`,
`steps`, `stubs`, `regs`, `end`, and `entry`, `stop`, `reads`, `scratch` when there are any (call), `setting` (setting,
`expect:setting`, `GET:`, `SET:`: the id with its name), `card` (card-ls: `[{path, size} | {path, dir}]`), `path`,
`size`, `file` (card-get, shot), `exif` (exif), `expect` (its kind), `session`, `nvram` and `carried` (restart: the
stores the new session restored, the controls' positions carried from `power:off` or null), `osd_errors` (the OSD
engine's refusals in the step, `{NAME: count}`, such as `BMP_TOKEN`: the firmware goes on and that picture is not drawn;
the step fails, unless `--osd-errors report`: a verification should not pass a build whose picture the lab could not
draw. Stock sessions meet none: 8,859 steps over the 19 bodies, X, 2026-12-23, playback's magnified and index views not
among them; the summary's `osd_errors_policy` names the policy in use), `play_unanswered` (`{id or name: count}`, the
playback requests the step met that S-PLAYSEQ and S-PLAYCOMP have no answer for: what the screen shows then rests on
none; also in the summary and the status, absent with none), `device` (shot), the dump's fields (dump), `frames_refused`
(the display's composites refused in the step) and `frame_error` (the error that stands, when it changes, or the first
one of a step whose last composite was drawn), `stale` (shot: the picture is an older frame, and why), `masked` (with
`--mask-report`), `image_requests` and `image_requests_dropped` (with `--image-requests`), `armed`, `hooked`,
`hooked_breaks`, `hits`, `hits_dropped`, `hit_counts`, `stopped` and `resumed` (traces and stops: Traces, breakpoints
and watchpoints, below), and on a failure `error`. The last line is the summary: `summary: true`, `ok`, `model`, `patch`
(the patched line), `patch_audit` (`hooks`, `ported`, `unloaded`, `tasks`, as play's status; when no session finished
its bring-up, the start's `unloaded` with `hooks` and `ported` null, not audited), `stand_ins` (every one any session of
the run used), `pokes`, `harness_inputs`, `calls`, `card` (the listing at the end), `card_file` (where the card is
kept), `card_notes` (only when a session's card was not saved in its file), `nvram`, `errors`, `steps`, `frame_errors`,
`masked_longest` (with `--mask-report`), `failed` (`{step, token, message}` or null), `traces` and `ended_at_stop`
(below). The human lines go to stderr: the patched firmware and the patch audit at the start, the kept state, the card,
and last `session.mjs: passed; ...` or `session.mjs: FAILED at step N (TOKEN): MESSAGE; ...`, which also says `POKED: n
write(s) (...)` or `no poke`. Exit 0 when every step passed; 1 for a firmware or lab error (a session that stops, an
Unported path, a call that faults or runs out of budget; with the loaded-ranges mode on, a `call` into code the boot
does not load or is not shown to load, refused before it runs, and a callee that reaches such code, which stops the
session: `UnloadedCode`), an input the player refused or dropped, a failed expect, a local file a step cannot write (a
`shot`, a `card-get`, a `--card-get`: `FILE: cannot write it (CODE)`), or an option refused (a patch, the nvram file, a
`--card-put`, an `--out` it cannot make); 2 a usage error. A failure ends the run: no step after it runs, and nothing is
retried or swallowed.

**A mod that loads its code from the card.** Put the mod's folder on a formatted card, start its loader from a script,
and take its log off at the end. OMKit on the OM-5 II (E148), with `CARD` a folder that holds the release's `OMKIT` folder
and nothing else:

```sh
node emu/bin/card.mjs new card.omsd --model E148
node emu/bin/session.mjs --model E148 --patch patch.json --card card.omsd --card-dir CARD \
    --mod-code 0x6345a000-0x6375a000 --script start.txt 's1 ok ok wait:1500' power:off \
    --card-get OMKIT/LOG/CORE.LOG=CORE.LOG
```

`start.txt`, what this body's start does and the lab does not run:

```
wait:1500
write:0x61e43b88=00f00000            # the card mounted
write:0xa26e2694=ff030000            # the boot's sections and stages ready
write:0xa26e2698=ff030000
write:0x6084417a=ca77                # skips the wait on the bus buffer's drain, a register the lab does not model
call:0x605af510:space=runtime        # the loader's hook, which the camera calls from FastEndCb
wait:3000
```

- `--card-dir DIR` (repeatable, needs `--card`) puts every file under DIR on the card at the same path, as `--card-put`
  puts one: names as in "The card's files", a link refused, and a path given twice refused.
- `--mod-code 0xLO-0xHI` (repeatable, hi exclusive, either DRAM view) names RAM outside the main code block (H-MODCODE,
  Patch overlays). It is needed when the loaded code starts a task of its own or calls the kernel's cache flush.

A debug core, or one with `[optics] effects = on`, also reads a program of the image engine from the update's blocks at
its start: job 13's, 1536 bytes at flash `0x44464400`, through the firmware's flash read `0x60179b28` (E148, run-time
addresses). The unpacked NAND extract has it (S-RESNAND; element 13 of the program table at `0x44300020`; X,
`test/test_modcode.mjs`).

X (2026-12-24, caduceus-om5 v0.3.0-alpha1, its OMKit core 1.47): the core starts from the card, loads its extension and
five modules with the effects on, opens Studio from the control panel and logs a clean power-off. Studio's own drawing
does not show: the lab stands in for the unit it draws with. It starts no task of its own there, so `mod_tasks` is
empty. The pokes are in the summary's `pokes`. The lab has no caches by default, so a mod whose cache handling is wrong
still runs here (`--strict cache` has a model of the data cache).

**The scripting contract.** Stable, for projects that script om-emu: the module `host/session.mjs` with
`openSession(options)` (options `model`, `patch`, `main`, `card`, `noCard`, `cardLocked`, `cardPut`, `cardDir`,
`cardGet`, `modCode`, `nvram`, `loaded`, `creativeDial`, `lens`, `a15`, `device`, `hdmi` (`'off'` or `'on'`), `usb`, `sleep`, `osdErrors`,
`frameErrors`, `maskReport`, `imageRequests`, `nand`, `settle`, `out`, `tokens`, `say`, `goOn`) and the session's
`step(token)`, `run(tokens)`, `input(json)`, `status()`, `stopped()` (true when the camera cannot run on: a lab error,
or a host error inside a call), `summary()` and `close()`; its errors `TokenError` (a usage error) and `SessionRefused`;
the token grammar above; the fields of the step records and of the summary named above; `bin/session.mjs`'s options,
output and exit status. `input(json)` takes what `POST /api/input` takes, and the summary lists what goes through it as
it lists the tokens: a debug `write`, `setReg`, `setRegs` or a `call` with `mem` is a poke, a harness token (`EV:`,
`SET:`, `CLOCK:`, `XCALL:`, `OPEN`, `CLOSE`) is in `harness_inputs` and a call that ran is in `calls`, the last two with
`via: "input"`. A field may be added; one named here is not removed or changed in meaning without a note here. Notes:
from 2026-11-14 a step with `osd_errors` fails on E143, E146 and E147 unless `osdErrors: 'report'` (before, it only
reported them), and from 2026-12-23 on every body; a `break:` at a pc a lab hook holds stops there (before, it was
refused); `call:` runs at a breakpoint's stop (before, refused); a step's waits go in 50 ms slices (Waits, above;
before, one input each); from 2026-11-17 the tokens `setting:` and `expect:setting:`, a setting's name in `GET:` and
`SET:`, and the records' `setting` field (a token that names a setting the body lacks is a usage error); from 2026-12-23
the tokens `touch:`, `scene:`, `usb:`, `hdmi:`, `shot:hdmi:` (so a file named `hdmi:...` can no longer be a `shot:`
target) and `card:in:2:size=`, `card:out:2` or `card:in:2` on a body without the slot a usage error (before, a failed
step), and a step fails at the firmware's reset request and at a blocked camera application (`app_blocked`); from
2026-12-24 `frame_error` is also given for a refusal that a later composite of the same step made good, and
`switch:power=0`, `power` and `hold:power` pass (before, the step failed with `no session (off)` after the camera was
off). Not part of the contract: the lab's internals (`src/`, `scenarios/`, the Player's other fields), the play status
document beyond what the records copy from it, and the stand-in lists' contents, which follow the lab.

Checked (`test/test_session.mjs`): the grammar, every token's Player inputs, every expect against fakes with its
negative control, the usage errors, and `bin/session.mjs`'s usage header against the grammar (every form the header
names with an example the grammar takes as that kind, every kind the grammar makes named, every token-shaped word of the
header a form with an example) (firmware-free); through `bin/session.mjs` end to end on E143 (a card file put and
read back, the loaded mask, the settings getter called, S2's Exif, a shot, `power:off` and `restart` with the stores
restored, the card kept, the mode dial and the Fn lever carried by a restart after `power:off` and not by one
without it, a write reported as a poke; the lever's own tokens ending the session, a refused composite under both
policies; a failed expect exiting 1 with nothing after it, a restart with `--nvram off` restoring nothing, a call over
its budget, with `--loaded on` a call into a gap refused and a callee that reaches one ending the run, an `--out` it
cannot make and a shot it cannot write, an unknown control, and `input()`'s harness token and call listed in the
summary, a read and a failed call not) and on E147 with a synthetic `om3-patch-2` file (S-SECLOADED and S-STALERAM, the
patched bytes at run time, the creative dial's setting by the getter, S2's Exif, the restart with the dial still where
it was; and a run past section 10's loaded end reported by the audit and read as the fill). `test/test_osdwrap.mjs`
checks `osd_errors` and A-BMPWRAP with Caduceus for OM-3's v0.29 guide pictures on E147 when `OM_CADUCEUS` names their
checkout (`emu/FIDELITY-NOTES.md` 5.7).

**Refused composites.** When the display's composite (`src/dev/vsccompose.mjs`) refuses what the firmware programmed,
the player keeps the last frame it drew (`src/lab/player.mjs` `publish_frame`). A record has `frames_refused` (how many
since the last record) with `frame_error` (the error that stands, or the step's first one when the last composite was
drawn), a `shot:` of an older frame has `stale` (the error), and the summary has `frame_errors`: `{policy, refused,
first: {step, token, error}, stale_shots: [{step, file}]}`; the last line names the first one, the count and the older
shots. `--frame-errors fail` (`openSession`'s `frameErrors: 'fail'`) fails both steps, the step with the refusal and the
shot. `report` is the default, not `fail` as for `--osd-errors`, since stock screens have refused composites: a walk of
90 tokens on each of the 19 bodies (INFO, the panel, the menu, playback, the mode dial round on the monitor and in the
viewfinder, a picture, the live scene, a power cycle) met them on three, E125, E130 and E140, at ART's and SCN's
selections in the viewfinder (X, 2026-12-24); those compose since (`docs/hle-gaps/4.2.md` 4.2.17), and the walk was not
run again. The MCP server's `om_screenshot` shows the older frame and passes `stale` on. `test/test_session.mjs` refuses
the composite itself, in the session's `frame()`, so the check does not depend on a screen the lab cannot draw today:
both policies, a refusal the same step makes good, and the same steps without one.

**Interrupts masked.** `--mask-report` (`openSession`'s `maskReport: true`) gives each record `masked`, the longest
stretches the firmware ran with interrupts masked in that step (the boot's in `open`'s), the summary `masked_longest`,
and stderr one line for it. It never fails a step. Masked is the PSW's IE clear or its level IM 0, which admits none. A
stretch is counted in CPU 0's instructions, from the one after the instruction that masked up to and with the one that
unmasked: instructions, not time, so a stretch that waits on a device is as long as the lab's device answers. `masked`
is `{stretches, longest: [up to three], open}`, `open` a stretch the step ended in; a row is `insns`, `from` and `to`
(`pc`, and `fn`, the start of its function: the nearest CALL target at or below it, I), `caller` (mdr at the mask: the
caller, where the masking function is a leaf as the firmware's three are), `irq_level` instead for a stretch an
interrupt's entry opened, `times` (how often this from, to and caller came; `insns` is the longest), and
`return_addresses` (on the stack where the longest one ended). Left out: the lab's own work, that is a call the lab
starts with interrupts masked, a lock taken from its stub code (its dispatch at the idle point), its wait code
(H-LABWAIT; not told apart with `--time lab`) and a `call:` between ticks. A lab call inside a stretch is not counted
into it. The core reports each PSW write to `src/core/maskwin.mjs` (`src/core/cpu.mjs` `setPswTrace`: rti, `mov Dm,PSW`,
`and` / `or imm16,PSW`, an interrupt's entry), and the interpreter runs those through `step()` anyway, so nothing is
added per instruction. Records, frames and lab times are the same with the option on and off (X, E143 and E147).

Stock, `wait:1000 s1 s2 wait:1500 play play menu down menu power:off` (X, 2026-12-24):

| | E143 | E147 |
|---|---|---|
| the bring-up (`open`) | 181,547 | 185,856 |
| the longest of a later step | 2,915 (`s2`, the kernel's lock from `0x50016605`) | 2,595 (`s2`, the same) |
| a quiet step (`wait:`, `down`) | 865 (the kernel's lock from `0x50017f14`) | 865 |

The bring-up's is one function's own (D, E143): `0x500406f5` takes the firmware's mask lock `0x50053ebe` with d0 = 0 at
`0x50040728` (it sets the level through `0x5002e61f`, whose `mov d1,psw` is at `0x5002e637`), clears and fills tables of
16-bit ids at `0xa32a990c`, and gives the lock back at `0x50040873` (`0x50053f07`, the PSW written at `0x5002e640`). On
E147 the lock is `0x50054f53`, the one Caduceus's author counted 212,851 instructions under in a save, and the holder's
function `0x5004127b`. So a stock camera does run that long masked, but at the start; no later step here came near it.
How long is too long on a camera is not known (?).

`test/test_maskwin.mjs`: on a blank machine a routine that masks, spins and unmasks, by each kind of PSW write, is
reported at the count worked out from its code; the same one without the mask, entered masked, in the lab's stub or wait
code, or with a level that still admits, is not. On E143 a patch sends a call of an INFO press (`0x5014cb88`) through
such a routine: 120,006 instructions, with its place and the caller; the same patch without the mask reports nothing of
it.

**Traces, breakpoints and watchpoints.** The `trace:` and `break:` tokens arm the debug route's logging probes and stops
(The debug API) for the rest of the run: the armed sets are the script's, sent whole at each such token and again after
each `restart`, and a PC in the image's notation range is taken as notation (`0x50436558`, run at `0x60457578` on E147).
The arming step's record has `armed` (both sets) and `hooked` (the traced pcs a lab hook holds, whose arrivals come as
kind `hook`, and `stack` when a `stack=` is set); a `break:` at a pc a lab hook holds stops there before the hook
answers (the arming record's `hooked_breaks` and the stop's `stopped.hook` name it), where the harness's continue ends
anyway, so the run after `resume` is the unstopped run's (X, `test/test_tools.mjs`). While traces are armed every record
has `hits` (the first 100: `kind`, `pc`, the registers, ... as the route's `hits`), `hits_dropped` (the rest, counted)
and `hit_counts` (per pc and per range, every hit counted); the summary's `traces` lists the arming steps (`armed`),
what is armed at the end (`now`), the `counts` over the run, `hits_dropped` and `stops`. A step whose firmware meets a
stop ends there: its record has `stopped` (`kind` break or watch, `pc` where the firmware is held, in the notation,
`lab_ns`, `regs`, and for a watchpoint `watch`: `range`, `addr`, `size`, `dir`, `value`, the accessing `pc` and, with
further native cores, the `core` that made the access) and `phase` `debug`. The next tokens then run at the stop:
`read:`, `write:`, `dump:`, `setting:`, `expect:...`, `card-ls`, `card-get:`, `exif:`, `shot:` (not `shot:hdmi:`),
`trace:`, `core:`, `break:` (`break:off` before `resume` at a pc the firmware keeps reaching) and `call:` (refused, as
`setting:` is, while a `break:mem:` is armed: at a watchpoint's stop after `break:off`; A call at a debug stop, The
debug API: the CPU's whole context and the harness stack put back, a lab hook outside memset, memcpy and AT_STOP_HOOKS
ending it as `CallHooked`); any other token (one that runs lab time, `card:`, `power:off`, `restart`) is refused there.
A `call:` between ticks runs with the traces armed: its own arrivals and accesses are recorded in its record, at the lab
time it ran (a call takes none), while the debug breakpoints do not stop it (the call op takes the live debugger's hook
off while it runs; its `stop=` pcs are its stops, and an arrival at one records nothing, as at a breakpoint); with a
`break:mem:` armed it is refused, as the route refuses a call while a stopping watchpoint is armed. `resume` lets the
firmware go on: its record (`resumed: {step, pc}`) carries the rest of the step that stopped, and may itself end at the
next stop. A run whose tokens end at a stop, or whose step at a stop fails, ends there with the firmware held: nothing
runs after the stop, the session closes, the summary's `ended_at_stop` names it (`{step, token, kind, pc, lab_ns}`) and
the last line says so; with every step passed it exits 0. Arming nothing changes nothing, and a logging trace does not
change what the firmware does (X, `test/test_trace.mjs`: every step's lab time and frame equal with and without traces
on E143 and E147, and a patched build's audit the same; a flow of S1, S2 and the menu on E143 took 8.2 s untraced, 8.2 s
with a pc traced 8,774 times, 8.7 s with a 4-byte range traced too, on an Apple M4 Max, 2026-11-13). A stop is a
main-loop visit the untraced run need not make, so the interrupt taken after it may differ (as on the live route).
Through the module API (contract additions): `onRecord(record)` gets each record as it ends, in step order (a stop's
record before those of the tokens run at it); `run(tokens)` takes a stop's tokens from its list; a lone `step()` takes
them from `atStop(record)`, which returns the next token's text, `resume`, or null to end the run at the stop (without
`atStop` a lone `step()` refuses `break:`); a `step()` that met a stop returns the record that ran last (`resume`'s).

Checked (`test/test_trace.mjs`): the tokens, the machine's probes on a blank image (each instruction at a probed pc
counted once, at a budget pause, a breakpoint and the step off it; the registers and memory those of an unprobed run)
and the route's hit log (firmware-free); on E143 a flow traced and untraced equal step for step (control: one 100 ms
shorter told apart), the hits bounded with the rest counted, a hook's arrivals, a breakpoint with reads at the stop and
`resume`, a stopping write watchpoint at the trace's first hit, a run ending at a stop, a failed expect, a press and a
call there, a break at a hooked pc, a trace at a pc in an S-STALERAM gap recording the arrival before the session
stops, the traces re-armed after a restart, and `atStop` and `onRecord`; on E147 S1 and S2 traced and untraced equal,
the per-shot EXIF fill site reached once, in the S2 press, a patched build's audit the same with a trace armed, and a
breakpoint at the fill site with the picture written after `resume`.

Checked (`test/test_tools.mjs`): the `stack=` and `dump:` tokens and their refusals, the route's stack words at a hit
(from `sp` up, a word that cannot be read ending them, none read for a dropped hit) and the machine's CPU context
keeping the PSW hazard `setRegs` clears (firmware-free); on E143 a flow with a 16-word stack capture equal step for step
to the untraced one (control: 100 ms shorter told apart), its first hit's words those a `read:` gives at a breakpoint on
the same arrival; a dump across 64 KiB reads, a slice equal to a `read:`, and under `--loaded on` one across a gap with
its `unloaded` range and the fill; a break at the S-HEAP malloc hook with a dump there and the run after `resume` the
unstopped run's; a call at a breakpoint's stop (above) against the run without it, one reaching another hook
(`CallHooked`), and calls at a continue's and a single step's watch stop against the runs without them; `--a15 off`
publishing no frame and `on` one; `--device evf` and the eye sensor's switches with `shot:` taking each display's frame
(EVF 1600 x 1200, TFT 900 x 600); `--osd-errors` failing a step with an engine refusal by default and only reporting it
with `report`, on E143 and on E118; on E147 a 32-word capture at the EXIF fill site through S2, a call of the settings
getter at a breakpoint there with the rest of the shot unchanged, and `--device evf`'s first shot from the EVF (1024 x
768). Until 2026-11-14 a live display switch failed its re-entry check on E146 and E147 in either direction (`the
re-entry landed on GUI state 0x0108 panel 0, not the screen the switch left (0x0108 panel 10)`) and their start on the
TFT published no frame before the first sliced wait; both were the lab's, the touch task not run and a settle that ended
inside the touch driver's 1 ms sleeps (`docs/hle-gaps/4.4.md` 4.4.4). A script now switches with `eye`, `lv` or
`switch:eye=V` on these bodies as on E143 and may take a `shot:` right after the open (X, `test/test_dispswitch.mjs`).
Until 2026-11-16 a switch in S2's rec view (then 0.5 s of lab time from START_RECVIEW to END_RECVIEW, where the GUI
showed no panel) stopped the session on every body (`the re-entry landed on GUI state 0x0108 panel 10, not the screen
the switch left (0x0108 panel 0)`); the application's re-entry builds the shooting screen there, which the switch now
takes as its screen (`docs/om1-menu-spec.md` section 14; X, `test/test_dispswitch.mjs`).

**The still's stage builders.** `test/test_stages.mjs` calls the image library's stage list and its builders (the RGB
gamma stage, the six-axis colour builder, the COLOR stage and its HSL builder, the luminance-LUT builder, the tone
selector's wrapper, the tone step, the chroma control, the YC packing builder, the grain builder and the register
writer that copies the output block to the pipeline unit's page) standalone on stock E122, E143 and E147: each through
`input()`'s debug `call` on a job in the call's scratch, with `trace:mem` armed on the scratch and on the memory
around it and the hits taken by the debug route's `hits` op after each call (10,000 a take; a step's record keeps
100), and compares the outputs, the instruction counts and the read sets with `test/fixtures/stages.json`. The job is
the test's, the named assumption A-STAGEJOB (`FIDELITY-NOTES.md` 8.2): a pinned value is the builder's answer to that
job on stock firmware, not a camera's value; `docs/hle-gaps/4.3a.md` 4.3.12 has the builders' entries, the job's fields and
the values. `OM_EMU_MODEL=E147 node emu/test/test_stages.mjs --json` (E122, E143 or E147) prints the same rows as one
JSON document on stdout, for a project that wants om-emu's values without carrying a harness of its own: `model`,
`assumption`, `tags`, `blocks` (what C, R, G, O, M and P are), `builders` (`fn`, `frame` and `call_sites` of each, in
the disassembly notation), `max_hits_per_call` and `rows`, a row a line: `builder`, `case`, `fn`, `frame`, `end`,
`steps` (instructions), `in` (the job fields written: `at` as block + offset, `bytes`, `value`, `what`), `out`
(`name`, `at`, `bytes`, `value`: a number, a list, a block + offset or an address for a pointer, or the first 16 hex
digits of the bytes' sha256), `read` and `read_zero` (the job bytes the call read before writing them, and those of
them the job leaves zero, as `R 12-15 1038-1039; O 4-7`), `wrote`, `outside` (accesses outside the job, the stack and
the image), `tag` (`X`) and `assumption`. The summary line goes to stderr; exit 1 when a row differs from its pin.
`--pin` rewrites the body's section of the fixture from the run: a pin changes only with its reason in the commit
message.

### The MCP server

`bin/mcp.mjs` serves the same tokens to an MCP client, such as an AI coding tool, one call at a time: the camera stays up
between the calls, so the client can look at the display before it decides on the next key, or at the registers with the
firmware held at a breakpoint. It speaks JSON-RPC on stdin and stdout and needs no packages; the camera is one
`openSession()` in a worker (`host/mcpworker.mjs`).
[docs/mcp.md](../docs/mcp.md) has the setup and the tools. It opens the session with `goOn: true`, which such a caller
needs: a failed step (a failed expect, a refused input) does not end the session while the camera still runs, and after
a lab error a `restart` token starts a new one. The records and the summary are the same (`ok` false, `failed` the first
failure, every failure in `errors`), and without `goOn` a run ends at its first failure as before.

## The browser player

`web/index.html` is the player's page (`web/play.html`) running the lab in a module Worker (`web/worker.mjs`). Serve
`emu/` from any static server on localhost (for example `python3 -m http.server -d emu 8000 --bind 127.0.0.1`), open
`http://127.0.0.1:8000/` (the landing page, `emu/index.html`) or `http://127.0.0.1:8000/web/index.html`, and choose the
camera's firmware file or drop it anywhere on the page (the page names it: E143's is `OLY_E_143_1900_0000_0000.BIN`).
The Worker reads it block by block (`src/fw/olyfw.mjs`: the container walk, descramble and checksum), keeps the main
code block and the part of the resource block the lab can read (`src/fw/resprefix.mjs`, 9.6 of 58 MiB) and, on E143,
E146, E147, E134, E139, E144 and E148, an extract of the NAND blocks the play bring-up loads the resource tables from
(`src/fw/labfw.mjs` labNand: the heads, the indexes, the images, the other records of at most 64 KiB, Grainy Film's
grain, C3D's sprite atlases (on the first three) and the setting names, 8.6 MiB on E143, checked against its digest in
`src/fw/models.mjs` res_nand), and caches all three in the browser's Origin Private File System, so a later visit starts
with "Start from the cached firmware" (a cache without the extract, or with an older one, is not used: the page says why
and asks for the `.BIN` again). Nothing is uploaded.

The query string takes the player's options (`?idle=off`, `device=evf`, `a15=on`, `touch=driver`, `start=menu`,
`tab=7,5,1`, `debug_api=1`, `hdmi=on`, `audio=off`, `dml=scene`, ...); the default is `--idle wall`, and `nvram`, `card`, `debug_api`
and `no_bgdraw` take only 0 or 1. The start options, above the camera until the session runs and below it from then on,
set these of them before the start and keep them in the query: what the USB cable leads to (`usb=host`, `usb=charger`),
the battery (`battery=PERCENT`), the camera's own sleep (`sleep=on`), the HDMI port (`hdmi=on`), the lab's lens record
in place of the native lens (`lens=stand-in`, S-LENS, the Worker's `env.lens`; the native lens is the default on E143,
E146, E147, E144, E148 and E118), the settings kept in this browser (on by default, as `bin/play.mjs` keeps them; `nvram=0`
when "Keep the settings" is unchecked, for a blank camera: S-NVRAM's document, as the node player's file holds it, in
OPFS under `nvram-<model>` (a patched start under the build's own `nvram-<model>-<8 hex>`, "Patch overlays"), apart from
the firmware; a save goes to a file of the next number (`nvram-<n>.json`) before the older one is removed, so one that
fails leaves the settings before it; "Forget the kept settings" removes the stock build's and every patched build's;
every ported body keeps its settings; a second tab on the same settings runs a blank camera and says so;
`web/nvram.mjs`) and the card's size (`card_size=GiB`, as `OM_EMU_CARD_SIZE`: the Card menu's 64 or 128 GiB SDXC card; a
size the card does not take, or another than the kept card's, fails the start with its reason). The card is kept in OPFS
under `card-<model>` unless `card=0`, in parts of 8 MiB with a sha256 each in its manifest (version 2; a card kept by an
earlier version, with one sha256, is read and becomes version 2 at its next save); "Forget the kept card" removes the
stock build's and every patched build's, saved to files first when asked to; "Card file" starts with a saved card. The
page runs one model, E143 unless `?model=CODE` names another of `src/fw/models.mjs` (the page's model menu reloads it
with that parameter): the Worker compares the main code block and the resource prefix with that model's sha256
(`src/fw/labfw.mjs`) before it caches anything (one OPFS directory per model), so any other `.BIN` (a newer release, or
another body's) is refused with a message that names the file the model needs, and the file input is offered again. The
message also says what the refused file is (`src/fw/identify.mjs`, Patch overlays): another body's or another release's
`.BIN`, a bare block, no container, or a `.BIN` with a changed main code block, for which it points to the Patch option
(the page takes a patch file, not a modified `.BIN`); a file dropped on the Patch input is the patch, one dropped
elsewhere on the page the firmware, and choosing a file again reads it again; a file the browser cannot read keeps the
reader's own error. With `debug_api=1`, the `WINDOWS` token is refused before it runs anything (its layers carry zlib's
level-6 deflate, which the Worker does not have); `STORE` and the other tokens run as in `bin/play.mjs`. Quit ends the
session; the page then stops polling and says so.

The Worker runs the Player as the server's lab thread does (`web/driver.mjs`: tick, then wait for a message, the pacing
target or 20 ms) and answers the page's API calls with `src/lab/playapi.mjs`. The page swaps play.html's `fetch` for
`web/page.mjs`, which answers the status and frame long polls from what the Worker pushes (every status, the newest
frame as RGBA, the session log's lines) and sends every other request to the Worker. The message protocol is in
`web/worker.mjs`'s header. `web/gate.html` and `web/runner.mjs` are `bin/webgate.mjs`'s Worker-side runner.

**Latency gates.** `test/test_pacing.mjs` gates the Player's own waits (the 20 ms queue wait, the `BEHIND_NS` re-anchor,
the `--idle wall` cadence); `test/test_latency.mjs` gates the hops around it, each median against 100 ms. The node
host's HTTP path runs without firmware (also in `bin/test-pure.mjs`): the real server, router, proxy and `PortQueue`,
and the real Player in a worker thread over a stand-in session (`test/latencylab.mjs`), with `--idle off` so an input
wakes the Player out of its blocking `q.get(0.02)`; it times `POST /api/input` to the `/api/status` long poll that names
the input, the status's `latency_ms` (the lab's side alone) and a `?sync=1` round trip. The Worker path runs
`web/worker.mjs` in `test/workershim.mjs` on E143 (with `$OM_FW_DIR` or `$OM_BIN`), `--idle off`, and times a pause
control's `req` to its status and to its `res` message. Negative controls inject 250 ms at one hop (HTTP: the lab
thread, the main thread's proxy, the router's answer; Worker: messages into it, out of it) and require the gates of that
hop to fail and the lab's `latency_ms` to hold where the delay is not in the lab. Under `--idle wall` with firmware an
input also waits for the slice in flight; that wait is not gated.

**Where the firmware comes from.** The page's "Where to get" panel names the model's `.BIN`. OM System's support site
offers no `.BIN`: its update tools (OM Workspace, OM Image Share) fetch it from the vendor's updater API. Neither that
API nor the signed CDN URL its reply names sends CORS headers, so a page on another origin cannot fetch the file, and
the player goes through no relay (the headers seen on 2026-10-29 are in `docs/firmware-container.md` "From a web
page"). The panel instead shows `src/fw/updater.mjs` `fetchCommand()`, a one-line curl command for macOS and Linux
that asks the same API and saves the `.BIN` under its own name in the current directory. It also names `fetch-fw.mjs`
for a clone. The API serves each body's latest release only, so a release newer than the model's is refused with
the name of the file the model needs.

**The published site.** `node emu/bin/site.mjs DIR` writes the static site. It holds `emu/index.html` (the landing
page, which links to the player and says that the firmware stays in the visitor's browser) and exactly the files the
player loads, found by following every relative reference from the landing page (`--list` prints them: 195 files, 7.8
MiB on 2026-12-24, all under `web/`, `src/`, `scenarios/` and `refs/`). It holds no firmware, nothing of
`emu/out/`, no test or node-only module and not `web/gate.html`. A reference that is absolute (it would leave the
site's sub-path), bare, outside `emu/`, into `out/` or of another file type stops the build. The site needs no server
code and no custom headers (no COOP/COEP: the Worker uses no SharedArrayBuffer, and OPFS's sync access handles need
none), only a JavaScript content type for `.mjs`. `.github/workflows/pages.yml` runs on a push to `main`, the public
repository's branch, or by hand: it runs `test/test_site.mjs`, builds the site and deploys it with
`actions/upload-pages-artifact` and `actions/deploy-pages` to the repository's project site,
`https://<owner>.github.io/<repo>/`. For the public repository that is `https://flatpanda.github.io/om-emu/`. The
repository's Pages source must be set to "GitHub Actions".
Both pages end with the site's version: the newest release's tag (`v2026.12.26`, a second one of a day
`v2026.12.26.2`), how many commits follow it, and the commit, with links to the release's notes and the commit. The site
follows `main`, not the releases. A release made after its commit was published shows on the pages at the next push, or
when `pages.yml` is run by hand.
`OM_FW_DIR=fw node emu/bin/sitegate.mjs` builds the site and serves it under `/om-emu/` from a plain static server
(GitHub Pages' content types, nothing else). In headless Chrome it then opens the landing page, follows its link,
checks the firmware panel, chooses the `.BIN` through the file input and waits for the shooting screen (GUI `0x0108`).
A second page started by dropping the `.BIN` must reach it too. Every request must be a body-less GET under the
prefix, every answer a 200, and no page or Worker may throw. Screenshots go to `emu/out/web/site/`. Both sitegate and
webgate drive Chrome over the DevTools protocol through `host/chrome.mjs` (node's built-in WebSocket, no npm packages).

**Other browsers.** `OM_FW_DIR=fw node emu/bin/browsergate.mjs` runs the same site in headless Firefox and in WebKit
(WebKitGTK's MiniBrowser, the engine Safari is built on), driven over W3C WebDriver (`host/webdriver.mjs`, node's
`fetch`, no npm packages): the landing page and its link, the `.BIN` by the file input to the shooting screen, the
canvas read back equal to the RGBA the Worker sent, webgate's keys and touch (M, Down, M, a press on the monitor, Enter)
each with its GUI state, a picture taken (S1, S2) and read in the Card panel (thumbnail and view), LV to the EVF and
back (its 1600 x 1200 canvas read back as the TFT's), the pace at `--idle wall`, a second page from the OPFS cache, and
E144 by `?model=E144` with its own `.BIN`. Firefox 159 runs all of it with no change to the page. WebKitGTK ships the
Storage API off, so it has no `navigator.storage` and no OPFS: the page then runs from the `.BIN` alone (`web/opfs.mjs`
`unsupported()`), says at the start that the firmware is not cached and why, offers no cache, says that it keeps no
settings and no card, and disables "Keep the settings"; a browser whose OPFS is there but does not open (`refused()`; a
private window of Firefox, SecurityError) runs the same way with the error named. `--browser webkit-storage` switches
WebKitGTK's Storage API, OPFS and access handles on, as Safari ships them: in WebKitGTK 2.54 its `getDirectory` rejects
in an automation session (UnknownError) and its `createSyncAccessHandle` is not supported outside one, so Safari's own
cache path is untested (`docs/model-survey.md` findings 77-79). Safari itself on macOS is driven by `safaridriver`,
which its user must enable once (`safaridriver --enable`, an administrator's password, and Safari's Develop menu > Allow
Remote Automation, with the Develop menu shown from Settings > Advanced); the gate has no Safari entry. Screenshots go
to `emu/out/web/<browser>/`.

## Layout

- `src/`: the machine and the harness, with no node APIs, so that it runs in a Web Worker. `core/` the CPU, the
  interpreter and the one machine buffer, and `core/m4/` the SCPU's Cortex-M4 core with its STM32L4 peripherals and
  machine in `core/m4/periph/`; `dev/` the devices; `machine.mjs` the board and its gdbstub-equivalent API (with
  budgeted continues: `cont({budget})`, `resume`, `abort`); `lab/` the harness (the HLE layers, the native kernel,
  display, text, menu, navigation, the play session, the Player, the camera application's stand-ins, the scene and its
  subject frames (`subject.mjs`), the accelerometer's stand-in, and the card with the file system: `sdcard.mjs`,
  `storage.mjs`, `media.mjs`, `jpeg.mjs`, and the host's writer of the card's files `cardfs.mjs`); `fw/` the `.BIN`
  unpacker, the model table (`models.mjs`), the per-model address tables (`ports.mjs`, written by `bin/port.mjs`;
  `portlits.mjs`, which literals the port sees), the cross-build map (`xmap.mjs`, `place.mjs`, and `portcache.mjs` for
  its cache), the firmware rules (`facts.mjs`) and the boards (`board.mjs`); `debug/` the debug API; `trace/` the trace
  writer; `util/` sha256 for the Worker, bytes and hex text (`bytes`, `hex`), counts (`tally`), value text and equality
  for messages and checks (`show`, `equal`), the numbers of the lab's text inputs (`parse`) and the trace and digest
  JSON (`tracejson`). Values are plain JS values throughout; the Player's HTTP API and session logs are plain JSON
  (`JSON.stringify` / `JSON.parse`).
- `refs/`: the checks' independent references (the menu reference with its raster and navigation rules, canExecute's
  restriction table `restrict.mjs`, the font, the settings tables, the OSD bitmap format, the MT19937 generator with
  CPython-compatible seeding (`mt19937`), the reference compositor and register formulas, the live-view formulas, the
  ISA and interrupt expectations, a FAT reader `fat.mjs`, an exFAT reader `exfat.mjs` with the same surface and
  `volume.mjs` to pick one by the card's boot sector, and a baseline JPEG decoder `jpeg.mjs` for the card's files),
  Worker-safe and importing only `refs/`.
- `checks/`: one node command per check, `checks/lib/` their helpers, `checks/runs.json` the run table.
- `scenarios/`: the scenario replayers (`kernel.mjs`, `osd_replay.mjs`, `session_replay.mjs`, `bind.mjs`) and the
  replayed scenarios' inputs (`scenarios/calls/`).
- `bin/`: the command-line tools. `host/`: the node hosts of the player, the scripted menu tool and the scripted
  session (`host/session.mjs`, the supported scripting API), and the MCP server's camera (`host/mcpworker.mjs`). `web/`: the browser
  player (page, Worker, driver, frame conversion, OPFS cache, S-NVRAM's browser host) and the players' card reader
  (`cardfiles.mjs`, which the node host's lab thread uses too), importing only `src/`, `scenarios/`, `web/` and `refs/`
  (the card's FAT reader and JPEG decoder, which `src/` may not import).
- `fwmap/`: the firmware map's library (`bin/fwmap.mjs`: the ISA view, discovery, the static map, the coverage run, the
  report, the block aggregation) and its E143 data: the module labels (`E143.labels.json`) and the pinned discovery
  seeds (`E143.seeds.json`).
- `test/`: the test suites (`bin/test.mjs` runs them) and their fixtures (`test/fixtures/isa_vectors.json`);
  `checks/fixtures/`: the checks' pinned data; `golden.json`: the regression reference.

`src/` and `scenarios/` import neither `refs/` nor `checks/`; `test/test_pure.mjs` checks the import rules and that the
Worker-side modules use no node API. Paths that are not modelled throw `Unported` with their source name.

**Interrupt acceptance** is checked at every instruction boundary since 2026-12-02 (`src/core/interp.mjs`; ISA spec
11.6): a request an instruction raises is looked at right after it, before a breakpoint too, RTI, the PSW writes and
every instruction run on its own (the PSW write window, irq_wait, the last 64 before the insn limit, every instruction
with the `oneInsn` machine option) look after themselves, and an arrival at a gate-1 pc looks. A budgeted continue
pauses only where no look is pending, so a chain of slices takes exactly the looks of one continue. The instructions
before a look count against the budget, so a loop that looks at every pass pauses too. The labs' kernels open the gate
wherever PSW IE and IM allow (H-IRQSTUB keeps the harness's own stub code atomic). The TB-layout look model it replaced
(looks only where a translation-block executor would return to its main loop, its undecidable cases refused with
`TbUndecidable`; `--irq tb`, H-IRQGATE, `OM_MACHINE=acceptAny=0`, `test/test_irq.mjs`) was removed on 2026-12-14.
`test/test_irqany.mjs` checks acceptance against the one-instruction mode and on an E143 play session
(`docs/mn10300-isa-spec.md` 11.6). CPU faults write trap lines prefixed `om-emu:` to stderr, and a FirmwareError message
ends with them (golden pins the check runs that print them). FIDELITY-NOTES 2.1-2.3 say where this departs from the
hardware.

## Data

Firmware images and unpacked blocks stay outside git (`fw/`, `unpacked/`; see `BLOBS.md`), and what a run produces
(traces with register and memory images, device vectors, frames) is written to `emu/out/`, which is gitignored. None of
that is committed or published with this code; composites appear in traces only as sha256. The repository does hold
small derived data: the VSC register and name table `checks/fixtures/om1-vsc-regs.h`, the digests and short recorded
observations of `checks/fixtures/` and `golden.json`, the replayed scenarios' inputs in `scenarios/calls/` (call
arguments: keys, options, lab-time targets, addresses; no firmware bytes), the firmware map's module labels and seeds in
`fwmap/` (module names, addresses, descriptions with short strings), and the addresses, tables and short excerpts in
`docs/` and `analysis/`. The browser player takes the firmware only from the user's own file and keeps the unpacked
blocks only in that browser's Origin Private File System; the page embeds no firmware, and `bin/webgate.mjs` checks that
it sends nothing but GETs for its own files.

### Publication audit

`bin/pubaudit.mjs` checks what a push would publish: every blob in a ref's history (each blob once, with every path
it was committed at) and every commit's identity and message. It fails (exit 1, with blob, path and commit per
finding) on forbidden paths (`fw/`, `unpacked/`, `emu/out/`, `*.bin`, `.claude/`, scratch, key and ignored files),
blobs over 1 MiB, content that is not text, home and temporary directories, email addresses, tokens and keys, long
hex or base64 runs, commits by an identity that is not noreply, and firmware: any 47 bytes or more of a local `.BIN`
(descrambled) found in a binary blob or decoded from text (hex runs and base64, whole or in lines or quoted pieces; hex
and decimal lists of bytes, halfwords or words, in rows, with comments or in comments; address-prefixed listings), or a
run of quoted firmware text over 128 bytes. A number list counts only with 32 or more bytes that are not zero. Short
listings (up to 512 matching bytes per file) and quoted strings pass. The rules and the reviewed exceptions (`ALLOW`,
each with its reason) are in the tool's header. Names that must never appear can be added locally with `git config --add
pubaudit.marker TEXT`; they stay in `.git/config`.

Before each push to the public repository, audit only what is not public yet:

```sh
git fetch https://github.com/flatpanda/om-emu.git main    # FETCH_HEAD: what is already published
node emu/bin/pubaudit.mjs release --since FETCH_HEAD       # the commits about to go out; push only when clean
node emu/bin/pubaudit.mjs release                          # the whole history: after a rule change
```

The firmware rule reads `fw/` (about 4 s for the 2.9 GB of `.BIN` files; `--fw PATH` for other places); without firmware
the run warns and skips that rule, and a damaged container is named in a warning. `--explain N` prints what each
firmware finding matched.

## Tests

| Command | What it covers | Needs |
|---|---|---|
| `node emu/bin/test-pure.mjs` (`npm run test:fast`; `npm run test:pure` passes `--facts`, as CI does) | the ISA vectors on both engines, the core's two tiers in lockstep and its length tables, the pure sha256 and JSON parser, the debug API's argument checks, halt, trace filters and live-route units, the setting-name table's rule and lookups on synthetic blocks (`test/test_setnames.mjs`), the `call` op's argument checks and the exec trace's registers (`test/test_call.mjs`, with `bin/session.mjs`'s `call` token forms: `entry=`, `stop=`, `frame=`, `call:@FILE`) and its trace rules and edge cases (halfword device accesses, code on the lab stub, the bus window, code-fetch faults, a watch hit in an interrupt entry), the browser driver's pure parts, the scene model, the lens models and the page's lens part (`test/test_lensmodel.mjs`, `test/test_lenspage.mjs`), who gets a key on the page (`test/test_webkeys.mjs`), a session saved as a file (`test/test_sessionlog.mjs`), the kept card's policy (`test/test_cardkeep.mjs`), the Exif header put before a plain JPEG for playback (`test/test_playphoto.mjs`), the index view's and the calendar's pages against the native module's (`test/test_playold.mjs`), the judge of the sweep of playback's keys (`test/test_playsweep.mjs`), the gate on the port's address tables (`test/test_portgate.mjs`), the lab's audio output (its events, queue and rings, `/api/audio` on the router and the browser page) and S-SHUTTERSND's clicks, the audio port's model, the sound IC's register file and the PCM sink (`test/test_audiohw.mjs`), the purity rule, the firmware rules when `--facts` is passed (each unpacked main block checked against its `MODELS` entry when present), the firmware map's units, the SCPU clock, port words, the link's pins and the sub-CPU's model (S-SCPUDEV), the HDMI port's device and sink, the accelerometer stand-in's sample, the SD card model (SDHC and SDXC), PER_SIO's served IIC transfers' segments and the TG-5's charger (S-SIOIIC, S-CHARGER), the FAT reader, the exFAT reader on a volume the test builds and the JPEG pair, the host's card writer on the FAT32 and exFAT volumes the tests build read back by those readers, their consistency checks and negative controls, and `bin/card.mjs` on a card the test makes (`test/test_cardfs.mjs`), the players' Card panel and session options (the card reader of `web/cardfiles.mjs` on a FAT16 volume and an exFAT volume the tests build, the card routes and `/api/session` on a headless Player, the node server's PNG of a picture, `web/nvram.mjs`, its OPFS directory per build on an OPFS in memory, `web/opfs.mjs`, and the page's `creative_dial`, `web/args.mjs`), the subject boxes and transform of `subject.mjs`, S-DML's register file, S-PDT's register file (`test/test_pdt.mjs`), S-EMS1's (`test/test_ems1.mjs`), the publication audit's rules on a throwaway repository, the patch overlays' rules on synthetic blocks (both patch shapes, digest-anchored runs and their refusals, `--main`'s runs), the lab's patch rules on a made-up image (the hook rule and a pass-through observer, the audit with a word fact's 4 bytes, the changed bytes in the gaps the boot does not load), a format that names an `Object.prototype` member refused, H-PATCHTASK in the kernel's task guard, H-PATCHFLUSH in the cache flush's caller guard, a patched build's default S-NVRAM file and the `--replay` check of a patched session (`test/test_patch.mjs`), the boot's section loader on a synthetic block: its rules, what the boot loads, the unloaded ranges in the machine (`test/test_sections.mjs`), the resource tables' NAND (the container's blocks at their load addresses, the browser's extract, the sound area's builder, S-RESNAND's layer; `test/test_resnand.mjs`), the scripted session's token grammar, each token's Player inputs, the expects against fakes with their negative controls and `bin/session.mjs`'s usage errors (`test/test_session.mjs`), the Cortex-M4 core's hand-written vectors and the differential vectors QEMU recorded for it, on both its tiers, and the two tiers in lockstep after every instruction with the decode cache's self-modifying-code cases and two mutants the lockstep must catch (`test/test_m4.mjs`, `test/fixtures/m4_vectors.json`), the SCPU's STM32L4 peripheral models one by one (`test/test_stm32l4.mjs`), and their flash programming, I2C slave and timer slave modes and the machine's low-power modes and flash programming on a synthetic image, and machine-owned time's units (`test/test_mtime.mjs`: the device event scheduler, the timer units on it, the instruction clock on a blank image) | node and git; runs on any checkout in a few seconds |
| `node emu/bin/test.mjs` (`npm test`) | all of the above, plus the lens models in E118's exposure plan, the page's lens menu and its keyboard in Chrome, the pages in five windows (`test/test_webscreens.mjs`) and the camera's screens on E118 and E143 with a lens asked for against none (`test/test_lensmodel.mjs`, `test/test_lenspage.mjs`, `test/test_webkeys.mjs`, `test/test_lensgui.mjs`), the dials with S-LENS on the 13 bodies that have it (`test/test_dials.mjs`), the OM-5 II's choice screens and viewfinder (`test/test_e148.mjs`), the updater's own validation of a `.BIN` on E143, E146 and E147 (`test/test_fwcheck.mjs`), playback's colour edits and Shadow Adj, saved with its source's pixels and said so (`test/test_coloredit.mjs`), the shooting service after playback on eight bodies (`test/test_shotplay.mjs`), the touch shutter under camapp 1 on E144, E134 and E118 (`test/test_touchshot.mjs`), the playback wizard's Protect, Share Order and Rotate and the ten-frame jump (`test/test_playedit.mjs`), the AF Target Mode Settings on E143, E146 and E147 beside E125's panel, and a session on E130 with the heap's pools in their own memory (`test/test_scpok.mjs`), the decode-cache regressions, the VSC register, class and blend tables, the replayer's argument binding, the check runner and the checks' controls, the debug API's units, its `call` op in an E143 play session (the settings getter by both its addresses, memcpy answered by the lab's hook with scratch and a restored write, the budget, a fault, the refusals, the registers as before, and the same inputs afterwards against a session that made no call: equal records, frame and memory pages, a write left in place told apart; with `--loaded on` a call into a gap or a range not shown loaded refused before it runs and a callee that reaches a gap stopping the session; calls into the middle of the getter and to stop pcs: at its callee, on a hooked pc before the hook answers and before the hook rule refuses it, at memcpy's hook, the entry at its inner CALL and at its `ret`, the budget with a stop, an entry or stop in a gap refused and a callee reached from an entry stopping the session; through `bin/session.mjs` on E143 and E147 the same with a `call:@FILE` request; and over `bin/debug.mjs --attach`), the firmware's setting names with the debug route's `setting` op and the session's setting tokens on E143, E146 and E147 (`test/test_setnames.mjs`), the browser player's parts and hosts (the Worker's card and session routes too, and a patched start's kept settings read from the build's own OPFS directory), the node host (the Card panel's routes over HTTP: a picture's file and PNG, the card out and back), the command-line tools, the scene, one open and one close click per S2 in play spaced by the shutter time (S-SHUTTERSND, `test/test_audio.mjs`), the audio hardware on E143: AUD_MAIN natively and AUD_EXEC's play of a lab-made WAV through the audio port's model, IRQ 43 every 4 ms, the samples out unchanged, repeated plays and their release (`test/test_audiohw.mjs`), H-RESINIT's tables natively from the NAND, the erased and a host's sound area, the firmware's type-2 write read back (`test/test_resnand.mjs`), the AF beep end to end on E143 (two half presses, each one beep on the host's audio output, sample for sample S-SOUNDRES's; none with the beep Off or without S-AFLOCK; S2's clicks beside it; on the default path the same through the AF library's own AF state), the camera application (and S-HEAP's live blocks bounded over an idle with either lens), the power manager and the power-off on E143, E146 and E147, `--patch` on E143 through `debug.mjs`, `play.mjs` and `nav.mjs` with a patch file the test writes (the patched tail past section 10's end reading `0xA5` at run time, S-STALERAM; and the refusals: by all three of a file whose old bytes differ, an overlap and an unreadable file, by `debug.mjs` of a resource-block patch, by `play.mjs` of a patched session's `--replay` without `--patch`, and by the Worker of a patch whose old bytes differ or that the page could not read), `--main` with the patched block (and its refusals: with `--patch`, a block of another length), the audit on E143 and the hook rule (a byte of malloc's hooked instruction changed stops nav, the next byte does not; a settings read's return instruction moved behind a jmp under the pass-through observer there runs the stock steps, a byte of the read's hooked entry stops nav), an `om3-patch-2` file and its block as `--main` on E147 in a process of its own (debug.mjs, play.mjs with the build's own state file and the audit, modelcheck's refusals; `test/test_patch.mjs`), the boot's loaded ranges on E143 and E147 (`test/test_sections.mjs`: a call to a routine past section 6's end that stops the session in the loaded-ranges mode and runs with `--loaded off`, its end word raised or in the section's tail; a routine in each range not shown loaded stopped with its own words and listed apart at the start, one inside the head's first copy run; S-SECLOADED's copied mask on E143 and 0 without it; the loaded ranges read on thirteen more bodies, and a session with them on E142 and E139), the hidden service screens with MENU held at power-on (`test/test_hidemode.mjs`), the boot's stage bits (`test/test_bootstage.mjs`: USTART_L2's copies, stage waits and posts and the per-section step's constructor blocks read from the E143, E146 and E147 blocks, with two altered copies as controls; the stage word after a play session's open on each, `0x3ff` with CPU 1 native, the default, S-BOOTSTAGE's own `0x7f` in it, E146 and E147 in processes of their own, and `stage_bits` `0x3f` or `0x1f` with a constructor reported failed or none run), `--sec-ready`'s static pass and run-time watch on E143, E146 and E147 with their controls and `nav.mjs --sec-ready` on E143 (`test/test_secready.mjs`), an HDMI plug in play on E143, E146 and E147, check_level on E146, the card and the file system in play on E143 (a blank card formatted and mounted by the firmware, read back independently; the counts from the card; a picture's file written and found again; Card Formatting from the menu, read back; the playback menu's Erase All with a locked picture kept, read back, `test/test_eraseall.mjs`; the card taken out and put back; the same on E146, and but for the menu and the card input on E147, E144, E142 and E134, each in a process of its own; blank 64 and 128 GiB SDXC cards on E143 formatted and mounted by the firmware, read back by `refs/volume.mjs`, S2's file found, Card Formatting from the menu and the card out and in on the 64 GiB card, what the firmware chose, the lab times and the counts printed as notes; on E143, E146 and E147 the still path's coverage below S2, each landmark's runs in the shot pinned with the EXIF fill as the observers' control, `STILL_PATH`, `docs/hle-gaps/4.3a.md` 4.3.12), the host's card writer in play on E143 and E147 (an 8 GiB FAT32 and a 64 GiB exFAT card: the firmware mounts a card the writer changed, numbers and counts the writer's picture, S2 leaves the writer's files intact, a card with a picture's clusters left free is reported and stops S2; `bin/card.mjs new`; `test/test_cardfs.mjs`), subject frames DISP_FRAME draws from MDET's own frame table on the scene's rider while subject detection is on (after MDET's seven offers; at 4:3, 16:9 and 3:4, moving, on the EVF, `--replay`) and S-SUBJECT's with the mdet facts taken away (`test/test_subject.mjs`), CPU 3's MDET_DL natively from mdet_dl_start to dml_start_callback at each kind with S-DML's register images against the firmware's tables, and MDET's own subject record for the scene's rider from S-DML's records, TAKE's message 81 taking take_mov's LAF mode up and down, LAF's start and end through PDT's and TRC's tasks, the firmware's PDT / TRC drivers on S-PDT and its EMS1 driver on S-EMS1 (`test/test_mdet.mjs`), the Cortex-M4 core on the SCPU image from reset to its first unmodelled access (on both tiers and in lockstep, and the console prompt and `help` at the same cycle on both), the SCPU image on the STM32L4 machine to its console prompt, console commands, its standby and the wake-up (and its path to the standby at 3.03 s without a Stop, Shutdown or flash operation), the firmware map and the regression net's controls, the creative dial and the positions a power cycle carries (`test/test_cdial.mjs`), E147's still / movie switch moved through its positions with the movie mode (setting 44) each gives, a power cycle on the kept state carrying it and a restart not, refused on E143 (`test/test_smswitch.mjs`), a still under `control camapp 3` on E143, E146 and E147 to TAKE's capture (S1 to phase 103 on S-TAKERDY's event, a full shot to 106, MENU taken or not; `test/test_c3take.mjs`, `docs/hle-gaps/4.1.md` 4.1.13), the scripted session through `bin/session.mjs` end to end on E143 and, with a synthetic `om3-patch-2` file, on E147 in a process of its own (a card file put and read back, the loaded mask, a call, S2's Exif, a shot, `power:off` and `restart` on the kept state, a write reported as a poke; a failed expect, an unloaded-gap patch in the audit; `wait:2000` and `wait:1500 wait:500` ending on the same screen, each wait within one slice of its lab time; `test/test_session.mjs`) and the power lever's off with the next start on the same kept state (`test/test_nvram.mjs power`), and a setting kept between sessions on ten later bodies (`test/test_nvram.mjs body`) | the E143 firmware blocks (the SCPU block too; E146's and E147's for the HDMI plug, the card, the kept state's restart and the still under camapp 3, E147's for the card writer, the creative dial, the still / movie switch, the still set-up, the card-less start, the session's tools and the scripted session, E146's and E147's for the stage bits, the touch and the display switch, E118's for the session's OSD policy, E146's for check_level, E144's, E142's and E134's for the card) and `golden.json`; with `OM_FW_DIR=fw` also the unpacker against `unpacked/E143` and the Worker in a node worker thread (without it those count as failures); with `OM_CADUCEUS` naming a caduceus-om3 checkout also the E147 sessions of `test_osdwrap`, `test_looks`, `test_lookhooks`, `test_lookcode`, `test_stillsetup --caduceus` and `test_caduceus` (without it each is NOT RUN and named in the last lines); `snapgate kernel-5c osd`, and with Chrome `webgate --quick` and `sitegate` (`test/test_gates.mjs`). `--strict-skips`: a part not run is a failure; `--only TEXT`: the blocks whose name holds TEXT |
| `node emu/bin/test-all.mjs [--jobs N] [--pool K] [--strict-skips] [--changed [BASE] [--dry]] [--record] [--progress S]` (`npm run test:all`) | the same blocks and checks as `bin/test.mjs`, each block run exactly once, N at once, each in a process of its own (`node emu/bin/test.mjs --block K`, default N half the cores, at most 8; the longest first by the block times in `test/blocktimes.json`, 30 s for a block not in it, and the next one as soon as one ends; `--write-times` rewrites the table from a passing run). Their output prints in `bin/test.mjs`'s block order and ends as it does: the parts not run in any block, then `all passed`, `all passed; j not run`, or `FAILED (k)` with k the sum of the blocks' failures, with `--strict-skips` the parts not run too (a block that ends without its summary counts as one), exit status 1 on a failure. A block's children run K at once (`OM_TEST_JOBS`, default 4 here and 8 under plain `bin/test.mjs`; also those of the tests with a variable of their own, `OM_STRICT_JOBS` and the like, unless it is set), each block with an `OM_CHECK_OUT` of its own. On stderr a line every S seconds says how far the run is (default 30, 0: none); a block in `bin/test.mjs` is `if (take("name")) {` with a name unique in the file (`test/testrun.mjs`). `--changed` runs only the blocks a change needs, `--record` makes the record it chooses by (The blocks a change needs, below) | as `bin/test.mjs` |
| `node emu/test/test_gates.mjs [--units] [--snap] [--web] [--site]` | also in `bin/test.mjs`, as two blocks: `snapgate.mjs kernel-5c osd`, with a machine whose restore leaves the devices alone as the control (snapgate must fail on it); and `webgate.mjs --quick` and `sitegate.mjs` in headless Chrome. Without the E143 `.BIN` or without Chrome the two Chrome gates are NOT RUN, never passed; a Chrome that does not start is a failure, and so is a gate still running after 420 s, reported with the last line it printed. About 14 s for the first block and 36 s for the second on an idle machine (X, 2026-12-23) | the E143 firmware; for the Chrome gates its `.BIN` and Chrome |
| `node emu/test/test_ledger.mjs` | also in `bin/test.mjs`: the last lines of a run (What did not run, below) on made-up blocks, under `test.mjs`'s own gate and under `test-all.mjs --tests FILE`, two blocks at once; controls: a run with nothing missing names nothing, and a failure still ends in `FAILED (n)`; the progress lines, `--pool` as the bound of every test's children, blocks in parts with one missing, twice or out of order (they fail); and no test in `test/` passes over a body whose block is not here without naming it (`skipLines`, also in `bin/test-pure.mjs`) | nothing |
| `node emu/test/test_changed.mjs` | also in both suites above: the blocks a change needs (below): every module of the repository read item by item; the committed record's form and size, and that writing it again gives the same text (NOT RUN without a record); a made-up repository recorded by `test-all.mjs --record` and changed one edit at a time; controls: a comment and a function no block ran choose nothing more, a killed process, a part NOT RUN, a new block and a stale record choose more, and a fault fails under `--changed` | git |
| `node emu/test/test_gatetools.mjs` | also in both suites above: what `checks.mjs`, `golden.mjs`, `modelcheck.mjs` and `test_mods.mjs --session` count as a pass (a crash for a mutant, a mistyped name, a session on one side only, a body without firmware, a skip: none), and that every exported test is called by the suite | nothing |
| `node emu/test/test_photosettings.mjs [--units\|--session]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the settings of a photo without taking it (`docs/photo-settings.md`): the rules, the report and each refusal on a synthetic image, the tokens' grammar; with `--session` (`OM_EMU_MODEL=E148` or `E147`) the picture modes picked on the camera reported, the session left as it was, and on E147 the report against a shot's own record | nothing for the units; the body's firmware for `--session` |
| `node emu/test/test_pathspace.mjs` | also in both suites above: the tools copied to a directory with a space, `%` and `#` in its name find their files and run; no source of `bin/`, `host/`, `checks/` or `tools/` makes a path from a file URL by hand | nothing |
| `node emu/bin/golden.mjs check` | every scenario, every lab of the traced check runs and every check run's output against `golden.json`: what the panels show, what the devices see and what the checks conclude must not change; a session on one side only (not recorded, not run) is a difference, and a name that is no session's is refused before anything runs | the firmware |
| `node emu/bin/checks.mjs [CHECK \| RUN ...]` | every run of `checks/runs.json`, judged on its exit status, the lines it must print and the files it must write | the firmware |
| `node emu/bin/checktrace.mjs RUN [--slice N]` | the labs one check run creates, traced (golden records them) | as checks.mjs |
| `node emu/bin/bench.mjs SCENARIO --passes 5` | MIPS and cost per stop; exit 1 if a pass does not repeat pass 0 | the firmware |
| `node emu/bin/playperf.mjs` | the play workload on the Player; also in `bin/test.mjs`: exit 1 unless its digest is the pinned one (`scenarios/session_replay.mjs` WORKLOAD_DIGEST) | the firmware |
| `node emu/bin/snapgate.mjs kernel-5c osd shoot-tft` | snapshot detours leave the sessions and the end state unchanged; detours run three times from one snapshot trace identically, a short one and one of at least 10,000 instructions per session (99,205, 200,002 and 103,598 on these three, 2026-10-29); `kernel-5c osd` also in both suites above | the firmware |
| `OM_FW_DIR=fw node emu/bin/sitegate.mjs` | the published site (`bin/site.mjs`) from a plain static server under `/om-emu/` in headless Chrome: the landing page and its link, the firmware panel, the `.BIN` by the file input and by a drop to the shooting screen, only GETs under the prefix, all answered; under a minute; also in both suites above where there is Chrome | the `.BIN`, Chrome |
| `OM_FW_DIR=fw node emu/bin/browsergate.mjs [--browser firefox\|webkit\|webkit-storage]` | the published site under `/om-emu/` in headless Firefox and in WebKitGTK over WebDriver (all three by default): the landing page, the `.BIN` by the file input to the shooting screen, the canvas against the Worker's RGBA, keys and a touch, a picture in the Card panel, the EVF's canvas, the OPFS cache on a second page (or, where the browser keeps none, the page saying why), E144 by `?model=`, only GETs under the prefix; about 2 min | the E143 and E144 `.BIN`s; geckodriver and Firefox, WebKitWebDriver, MiniBrowser and Xvfb (Linux) |
| `OM_FW_DIR=fw node emu/bin/webgate.mjs --rounds 4` | headless Chrome: the Worker against node and `bin/run.mjs`, the page (keys, touch, canvas, session log; the Card panel's read, Take out and Put in with a 64 GiB card picked by the Card start option, and the HDMI control without the port; the EVF layout's class and canvas size after LV to the EVF and back), no uploads; about 5 min; `--quick` also in both suites above where there is Chrome | the `.BIN`, Chrome |
| `node emu/bin/modelcheck.mjs` | the ported models marked `checked` in `src/fw/models.mjs` (E146, E147, E148, E144, E139, E134, E137, E142, E140, E125, E130, E133, E145, E129, E132, E122, E118, E120), or those named (E143, the reference, only named: no port step; `docs/hle-gaps/4.2.md` 4.2.9, 4.2.10); a named body without its unpacked firmware refuses the run, and the default set's last line names the bodies it left out: start (E145 and E129: then MENU at the date and time setting, E132: the clock set there by UP and OK on each field, `START_PROMPT`), S1, S2, PLAY, INFO, PLAY on the TFT, and start, S1, S2 on the EVF of a body with one (the whole path on the bodies of `EVF_PLAY`: the E118, E144 and E143 families'), then MENU, DOWN, MENU on both (the menu opened with the frame changed, DOWN moving in it, MENU back to the shooting state; a body expected to fail this or a frame goes in MENU_EVF_XFAIL or FRAME_XFAIL, strictly: none today); GUI states by name; after S2 a frame of more than one value, the shooting screen back after the rec view; after S1 the count probe: the screen must change with the remaining-shots query's answer (S-CARD's count, or on a body whose card is native the firmware's, replaced for one window by the probe's own answer of the query) and only there, on a body whose application asks for the count only when its shooting screen is redrawn (E118, E120, E122: `PROBE_REDRAW`) with the screen redrawn by INFO through its views before each window; on a body whose card is native the card check: mounted, the shots counted from it, each picture's file found again by `refs/volume.mjs` (FAT or exFAT) with its size (all pass; a body expected to fail it goes in PROBE_XFAIL with its reason, strictly: a pass of an expected failure fails the run); `--card-size GiB` puts a blank card of that size in the slot (with an SDXC card E144 divides by 0 at `0x5032574f` and goes on with A-CPU-DIV0's value; CPU_FAULTS holds that hit strictly: a run without it, or with another, fails) | the models' firmware |
| `node emu/test/test_scpum4.mjs [--session]` | also in both suites above: the bridge that puts the SCPU's own firmware behind the link, its clock (A-SCPUM4-1), the frame log rebuilt from the wire against S-SCPUDEV's own, the byte mover through SPI2 and DMA1 (pure); with `--session` a play session's start with S-SCPUDEV and with the SCPU's firmware (`OM_EMU_SCPU=native`), whose frame log, transfers and pin levels must equal S-SCPUDEV's (`OM_EMU_MODEL=E146` or `E147` for the others), and the bytes the image keeps for each `0x14` against S-SCPUDEV's | the body's firmware blocks and its SCPU block (or its .BIN) for `--session` |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_syswdt.mjs [--minute]` | also in `bin/test.mjs`: the system's watchdog (H-SYSWDT, `docs/hle-gaps/4.7.md` 4.7.62): a kick every 3 s, the reset 10 s after the last one when a core stops | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_scpusleep.mjs [wire\|session]` | also in `bin/test.mjs`: the sub-CPU's sleep and wake, its own firmware against S-SCPUDEV (4.7.62) | the body's firmware blocks and its SCPU block |
| `node emu/test/test_osdwrap.mjs [--units] [--session]` | also in both suites above: the OSD engine's format-0x0B runs across a row end (A-BMPWRAP, `FIDELITY-NOTES.md` 5.7) on a bare machine: drawn as one stream at the stride and counted, and refused (BMP_TOKEN, nothing drawn) past the last row, in format 0x02 and with set bits past a word's last token; with `OM_EMU_MODEL=E147 OM_CADUCEUS=DIR` their v0.29 release through `host/session.mjs` (the patch file, LOOKS.BIN put by `bin/card.mjs`): the HSL wheel's four guide pictures drawn with no step's `osd_errors` and A-BMPWRAP in the summary, not before the first INFO; control: the pages' 175 x 50 pictures poked with bits past a word's last token, refused and reported in `osd_errors` (NOT RUN without `OM_CADUCEUS`) | the E147 firmware and a Caduceus for OM-3 checkout for `--session` |
| `node emu/test/test_hidemode.mjs [--session]` | also in `bin/test.mjs`: the hidden service screens on E143 (`docs/hle-gaps/4.6.md` 4.6.5): USTART5's MENU state step read by its instructions (`src/lab/play.mjs` startKeySite), a changed byte refused; with `--session` a session with `--held menu` (property 4519 at 0, Monitor Adjust's OK, INFO, OK to `SS_MENU_MAIN/ID_ST_HIDE_MODE`, the code's keys and RIGHT staying there, no poke) and the control without the hold (4519 at 1, OK back to the menu) | the E143 firmware |
| `node emu/test/test_bootstage.mjs [--session]` (`OM_EMU_MODEL=E146` or `E147` for those bodies) | also in `bin/test.mjs`: the boot job S-BOOTSTAGE's bits follow, read from the body's block (USTART_L2's copies, stage waits and posts to CPU 0 and CPU 1, the per-section step's constructor blocks, each table in its section), with two altered copies as controls; with `--session` the stage word after a play session's open (`0x3ff` with CPU 1 native, the default) and `stage_bits`' controls (`docs/hle-gaps/4.6.md` 4.6.4) | the body's main block |
| `node emu/test/test_snor.mjs [--units] [--session]` (`OM_EMU_MODEL=E146` or `E147` for those bodies) | also in `bin/test.mjs` and, the device and the fetch guard, `bin/test-pure.mjs`: the serial NOR flash's read DMA (S-SNOR), the driver's form on the three images, a session with `--loader native` with its controls (`docs/hle-gaps/4.6.md` 4.6.34, 4.6.38) | nothing for the units; the firmware |
| `node emu/test/test_nandctl.mjs [--session]` (`OM_EMU_MODEL=E146` or `E147` for the session) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the NAND flash controller under the firmware's own driver (S-NANDCTL, `docs/hle-gaps/4.6.md` 4.6.35): the driver's register sequences and the refusals; a session's resource tables, buffers and reads equal to S-RESNAND's, a write, an erase and a replaced block; two controls | nothing for the units; the body's firmware |
| `node emu/test/test_uart.mjs [--units]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the debug UART (`docs/hle-gaps/4.6.md` 4.6.33): the device's registers and refusals (also in `bin/test-pure.mjs`), the character write on the blocks, the cores' marks, a CPU 1 print out of DBG_OUT and the error report on cores 1 to 3; the control, no room, blocks the print | nothing for the units; the body's firmware |
| `node emu/test/test_secready.mjs [--order] [--cli]` (`OM_EMU_MODEL=E146`, `E147`, `E142`, ... for those bodies) | also in `bin/test.mjs`: `--sec-ready`'s static pass on a made-up image (a hook's cave calling into a later tier reported; behind a stage word read, a stage test call or a patched gate routine not; the read moved by 8 bytes as the control; same tier, unreached cave, a rewritten displacement, `calls (a0)`) and the run-time watch's records; on the body's block (all 16 bodies with a section loader) the stage word, copied mask and stage test and wait read, a call to section 6 written over section 2 reported and one to section 4 not, a cave's jump to section 6 reported and not behind a stage word read, a lab's call of a patched `ret` in section 6 recorded and not with bit 5 set; with `--order` the start tasks' sections, the tiers and the copy order on the 16 bodies with a section loader; with `--cli` (E143) `nav.mjs --sec-ready` refused without an overlay, its lines and session.json with one, and no `sec_ready` without the flag | the body's main block |
| `node emu/test/test_setnames.mjs [--units] [--session] [--checked]` (`OM_EMU_MODEL=E146`, `E147` or `E122` for those bodies) | also in `bin/test.mjs` (E146, E147 and E122 in processes of their own; the units in both suites): the firmware's setting-name table (`docs/om1-settings-spec.md` section 10) found by its form on synthetic blocks and refused without one, with two, with a run ending elsewhere, the older bodies' 72-byte form read by its ids, a name taken only where the descriptor DB's evidence around its id is for it, refused where a run is a step off or its form is broken, the 52-byte form's names past the first id range placed at the ids the firmware's own list gives (`docs/hle-gaps/4.6.md` 4.6.24), a value's own name, the lookups by id and name (an id past the table, an unknown name, a name cut to its record and given twice); in a session: `setting:MODE_MOVIE` and `setting:44` the same setting as `GET:44`, 897's name the body's (E122: `MODE_EXPOSE` 24, an id between its records with no name, `MODE_ACCESSORIES` refused by name at its unconfirmed 15130), `expect:setting:` and `SET:` by name, on E147 `MODE_MOVIE` and `MODE_ACTION_DIAL` moved by the still / movie switch, the live `setting` op's refusals, an unknown name a usage error before the boot. `--checked`: the ids E130's and E133's own tables confirm, `MODE_LANGUAGE` at the loader's 1709, the same rule against the list on the seven bodies that have one (4.6.28). `test/test_facts.mjs` pins the table's offset and count on every body | the body's firmware (its `.BIN`, or block 2 unpacked) |
| `node emu/test/test_trace.mjs [--units] [--session]` | also in both suites above: the scripted session's traces, breakpoints and watchpoints: the tokens, the machine's exec probes on a blank image and the live route's hit log; through `bin/session.mjs` on E143, and on E147 with `OM_EMU_MODEL=E147` (Scripted sessions) | the firmware for `--session` |
| `node emu/test/test_tools.mjs [--units] [--session]` | also in both suites above: the scripted session's stack captures, dumps, breaks at hooked pcs, calls at a breakpoint's stop, `--a15`, `--device` and `--osd-errors`: the tokens, the route's stack words and the machine's CPU context firmware-free; through `bin/session.mjs` on E143 (and E118 for `--osd-errors`), and on E147 with `OM_EMU_MODEL=E147` (Scripted sessions) | the firmware for `--session` (E143's and E118's; E147's) |
| `node emu/test/test_orient.mjs [--session]` (`OM_EMU_MODEL=E146`, `E145`, `E129` or `E132`) | in `bin/test.mjs` (the others in a process of their own): the session's `tilt:` token; takepic's store of PER_ROTATE's getter and the EXIF set's read of it by their bytes on E143, E146 and E147; S2 at roll 52 and -52 by default (PER_ROTATE: Orientation 8 and 6) and with `--rotate off` (1); on E145, E129 and E132 one picture a pose, Orientation 1, 6, 3 and 8 | the firmware (E143's; E146's) |
| `node emu/test/test_tiltstatus.mjs` | in `bin/test.mjs`: the status's `tilt` on E143 after a tilt, a refused one, a restart and a power off and on | the firmware |
| `node emu/test/test_nocard.mjs [--units] [--session]` | also in both suites above (E147 in a process of its own): the session's `card:out` / `card:in` tokens; a start with the first slot empty (no insertion request, the media status word NOT_PRESENT, "No Card" on the shooting screen), the card put in (OK) and taken out (NOT_PRESENT, the screen the card-less start's), a power cycle with the slot still empty, and `--no-card` through `host/session.mjs` with no poke, its logs' `card_out` record and `--replay` of a session that started card-less (control: the record dropped, the card in); `OM_EMU_MODEL` picks the body | the firmware for `--session` |
| `node emu/test/test_wpcard.mjs [--units] [--session] [--script] [--refused]` | also in both suites above (E143, E146 and E147, and E144's refusal, each in a process of its own): a card with its lock switch set, at the insertion and at the start (`docs/hle-gaps/4.8.md` 4.8.50): PROTECT, Write Protect on the screen, the card's sectors unchanged by S2, Delete and Card Formatting; unlocked it records (the control); the second slot's; H-IOEXPTASK's pins; `--card-locked`, its log and replay; and a locked card with `ioexp_task` off | the firmware for all but `--units` |
| `node emu/test/test_zoom.mjs [--units] [--session] [--manual] [--builtin] [--native] [--away]` | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: the zoom motor S-ZOOMDRV: the four power zooms, the motor's run, the built-in lens on made-up steps; on E118 the 12-50's lever held, let go, run to either end, stopped by a focal length set by hand, and refused with the 12-40; on E145, E129 and E132 the camera's zoom keys, the firmware's focal length getter at each of the 21 steps, a picture's focal length, the exposure plan, and the live view at either end by the test chart's squares; on E143 the plan after a zoom of the native lens, also of one made in playback or in the menu, and the start's plan; each session's log replayed | nothing for the units; the firmware for the sessions |
| `node emu/test/test_lenssnap.mjs [--units]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs` (E143, E146, E147, a process each), its units in `bin/test-pure.mjs`: a picture's FocalLength is the lens's at the capture, with the native lens and S-LENS; the control `no-lenssnap` | nothing for the units; the firmware for the sessions |
| `node emu/test/test_weblens.mjs [--group NAME]... [--png DIR]` | also in `test.mjs`: the browser player's Lens menu and zoom control in Chrome, with the mouse and keys: every lens picked before a start, a refused .BIN, another lens while the camera runs (its patch, card, settings and scene after the restart), the change refused without a cached firmware, the bodies with a built-in lens (E143, E145 and E146's .BINs in `$OM_FW_DIR`) |
| `node emu/test/test_webkeys.mjs [--units] [--browser]` | the units also in both suites above: who gets a key (`web/ui.mjs` `keyOwner`, every kind of control, the focus from the mouse and from the keyboard), where the focus came from, every button's name on both pages (control: the glyph buttons, nameless in the markup). `--browser`, also in `bin/test.mjs`: the node player on E143 in headless Chrome with real key and mouse events, what the page posts: a slider's keys and a click on the monitor and on INFO giving them back, a menu, Tab to MENU and Enter, Tab to Pause and Space, Pause clicked and then Space (the shutter), Esc, a held Enter, `element.click()`, the names Chrome computes, the monitor's right, Ctrl and left click, and the page's `?selftest=1` | the units: nothing; `--browser`: the E143 firmware and Chrome |
| `node emu/test/test_pagectl.mjs [--units] [--browser]` | the units also in both suites above: the wheel as a dial (`web/ui.mjs createWheel`). `--browser`, also in `bin/test.mjs`: the real `web/index.html` in headless Chrome on a Worker that stands in for the lab (`test/mockworker.mjs`; no firmware): the patch file edited and chosen again, a drop on the Patch input, the wheel, the layers' and the tilt's sliders, the eye button while the monitor stays shown, a press, a drag and a release on the monitor of E144's page, sent in its 720 x 480 pixels (control: E143's) | Chrome for `--browser` |
| `node emu/test/test_webopts.mjs [--units] [--mock] [--browser play\|web] [--more play\|web] [--png DIR]` (`OM_EMU_MODEL=E144`, `E146` or `E147`) | also in `bin/test.mjs` (E143 and E144), its units in `bin/test-pure.mjs`: the pages' newer controls. The units: what each may do in each state, the settings route on a headless Player, the load's text in the log and not in the status, the bodies camapp 3 is offered on. `--mock`: the browser player's page on the Worker that stands in for the lab: an old cache's words, the camapp option by body. `--browser`: a page worked by its own controls: a DVI monitor plugged in, a locked card that gets no picture (control: one that is free again), a settings file that gives a changed value back and a damaged one refused, a place in the next picture's GPS IFD (control: none in the one before), the saved session without the serial number, and on `play` replayed; on `web` a cache made old, the reason read, and the start from the `.BIN`. E144: a picture under camapp 3 chosen on the page. `--more`: the controls of 2026-12-28 on one page: the charger, a battery of 60 percent and the camera's own code chosen in the start options and in the session then, the level moved and at 0 the camera off, the grey card even without the noise (control: not with it), hot pixels, a person, the interlaced display not sent beside the live view, the display with no EDID, and on play back to no battery and a switch to E144 with one; on E144 none of these but, on play, Color Creator's wheel | nothing for the units; Chrome; the body's firmware, its `.BIN` for `web` |
| `node emu/test/test_touchpixel.mjs [--units]` | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: the page's pointer to the monitor's pixel on every body, a touch off the panel refused | nothing for the units; the firmware for the session |
| `node emu/test/test_webscreens.mjs [--png DIR] [--page play\|index] [--windows 1024x768,667x375t]` | also in `bin/test.mjs`: the node player's page and the browser player's in headless Chrome at 390 x 844, 844 x 390, 768 x 1024, 1280 x 720 and 1440 x 900, on the monitor and on the viewfinder: no sideways scroll, the screen, the arrows, OK, MENU and the shutter in the first screenful, every visible control reached at its centre, a touch's coordinates on the resized canvas; controls: the size rules taken away, a covered button, an element too wide | the E143 firmware and Chrome; its `.BIN` for the browser player's page |
| `node emu/test/test_mobileweb.mjs [--units] [--png DIR]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the browser player on a phone: ½ held and the shutter by a second finger, a finger's dial, no text selected, no zoom, the first screenful's controls at three windows, lab time while the page is hidden, the messages without OPFS, without memory and after the browser stopped the page; a desktop's page as the control. The units also check the card's pages, its snapshot, the kept card's two manifest versions with one byte changed, and the RAW frame against its definition | E143's `.BIN`, Chrome; nothing for `--units` |
| `node emu/bin/webmem.mjs [--model E143] [--pictures 20] [--movie 5] [--cache] [--keep] [--gc] [--desktop]` | not a test: the page's memory at each step of a session (Linux) | the `.BIN`, Chrome |
| `node emu/test/test_hdmipage.mjs [--units] [--browser play\|web]` (`OM_EMU_MODEL=E146` or `E147`) | the units also in both suites above: `GET /api/hdmi-frame` on a headless Player and through the node host's messages, its refusals, when the page asks (`hdmiDue`). `--browser`, also in `bin/test.mjs` for E143, E146 and E147 on both pages: Plug in, MENU and Unplug in headless Chrome, the canvas against `hdmi_frame` of a run nobody looked at, no request while paused or closed, the saved session's replay | the units: nothing; `--browser`: the body's firmware and Chrome, `web` its `.BIN` |
| `node emu/test/test_hdmi.mjs --sinks` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the HDMI port's other sinks one after the other in one session (`docs/hle-gaps/4.9.md` 4.9.12): each one's format, timing, window and infoframes, the live view on 480p and 720p, the unplugs; its controls | the body's firmware |
| `node emu/test/test_sessionlog.mjs [--units] [--browser play\|web]` | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: a session saved as a file (`src/lab/sessionfile.mjs`): the options in it, what it discloses, the refusals, `/api/session-log`, both pages' buttons; on E143 in headless Chrome, from play.html and from index.html, a session with the menu, the ISO, the live view and S2 saved with the button while it runs, and `play.mjs --replay` of it ending on the page's frame, refused on E146 | nothing for `--units`; Chrome and the firmware (index.html: the `.BIN` from `$OM_BIN`, `$OM_FW_DIR` or `fw/`) |
| `node emu/test/test_cardkeep.mjs [--session] [--host] [--browser]` (`OM_EMU_MODEL`, E143 by default) | the units, which run when no part is named, also in both suites above: the kept card's policy, with a save cut after each of its OPFS calls; in `bin/test.mjs` too, `--session`: a scripted session on E143 that ends in the middle of a write leaves its card file, and one whose card cannot be written at a step, kept at the close; `--host`: a picture, the server killed, a second picture and a lens change at once, a restart that finds both, a second slot's card that cannot be written at a session's end; `--browser`: a picture and a reload of the page in Chrome; controls: `--card off`, `OM_EMU_CARD=off`, `card=0` and a replay are blank and leave the file (`docs/hle-gaps/4.8.md` 4.8.44) | nothing for the units; the body's firmware; Chrome for `--browser` |
| `node emu/test/test_playapi_start.mjs [--units] [--browser]` | the units also in both suites above: the start options the node page changes (`host/startopts.mjs`): each switch's values taken by play's parser, what is refused, no text of a request on a command line, one of each argument after 50 restarts (control: arguments put one after another pile up), `/api/start`'s answers. `--browser`, also in `bin/test.mjs`: the node player on E143 in headless Chrome, on a home directory of its own: a card size the kept card has not, refused with the session going on; the HDMI port turned on and Plug in working; a blank camera at the date prompt, the kept files' digests unchanged (control: a session that keeps the card changes its file); a patch refused, taken and taken out; the form off with `--out` and without `process.execve` | nothing for the units; the E143 firmware and Chrome for `--browser` |
| `node emu/test/test_switchopts.mjs` | also in `bin/test.mjs`: a switch of model or a lens change that the restarted server would refuse is refused while the session runs (E145's refusals; a play server on E143, `--device evf` and `--patch`), with the switches that are taken as controls | the firmware of E143, E145 and E147 |
| `[OM_EMU_MODEL=...] node emu/test/test_usbstore.mjs [--session]` | also in both suites above (`--session` in the full one, on five bodies in processes of their own): a USB Storage visit, with an eject and without one, each followed by a photo (docs/hle-gaps/4.10.md 4.10.10) |
| `node emu/test/test_sesstokens.mjs [--units] [--session]` | also in both suites above (E147 in a process of its own): the session's `touch:`, `scene:`, `usb:`, `hdmi:`, `shot:hdmi:` and second-slot tokens, their refusals before the boot, `--replay` of the log, and the pages' USB and Card 2 rows | nothing for the units; the firmware for `--session` |
| `node emu/test/test_scenetokens.mjs` | also in both suites above: the session's `scene:` tokens judged before the boot by the body's own lens (E145, E129, E132, E143 with no lens and two lenses) | nothing |
| `node emu/test/test_maskwin.mjs [--units] [--session]` | also in both suites above (the units alone in `bin/test-pure.mjs`, an interrupt the machine takes among them): the longest stretches with interrupts masked (Interrupts masked, above) | the units nothing, the sessions the E143 firmware |
| `node emu/test/test_mcp.mjs [--units] [--session]` | also in both suites above: the MCP server (`bin/mcp.mjs`): the handshake, the tool list against [docs/mcp.md](../docs/mcp.md), refused calls and arguments, the end of stdin, a client that no longer reads; on E143 a camera through it: the boot's picture, keys, texts drawn, a step after a failed expect and after a refused control, `goOn` absent (the control: the next step refused), a lab error and the `restart` after it, a second start; a client that ends during a step, its card written; settings and memory; a breakpoint held over several calls, with the same picture after it as in a run without | the units nothing, the rest E143 |
| `node emu/bin/walk.mjs MODEL...\|all [--walk keys\|menu\|functions\|known] [--start still\|movie\|play] [--seed N] [--legs N] [--steps N] [--pages K,...] [--values V,...] [--parts N] [--jobs N] [--json]` | sessions of a stock body that press what nobody thought of (`host/walk.mjs`), each on a blank camera, from the shooting screen, movie mode or playback with pictures (`--start`). `keys`: a seeded random walk of the body's own controls, the same seed the same tokens; `menu`: OK on every row of every menu page and of what it opens, a change below that, each row reported as opened, changed, refused with its reason or stopped; `functions`: every value the setting of a function button allows, set and pressed; `known`: the scripts of the table replayed. A finding is a stop, a refusal by name, a blocked application, a picture the OSD engine or the compositor refused, or a menu that answers neither MENU nor a half press; it is cut to the shortest `bin/session.mjs` command found that still ends in it. `host/walkstops.mjs` is the one table of the stops known, each with its owner. Exit 1: a finding with no row, or (`known`) a row whose script no longer ends in its stop | the bodies' firmware |
| `node emu/test/test_walk.mjs [--units \| --gate \| --controls \| --functions \| --menu]` | the units also in both suites above, the rest in `bin/test.mjs`: how a record and a message are sorted, the seeded choice, the shrinking, the table's rows; every row of the table replayed, a row whose stop is gone failing by its name; a short walk at a fixed seed on E143, E148, E142, E129 and E122, twice the same on E122; controls: a stop planted in the lab is met, cut and refused, and its row fails once the plant is out; every function of a button on E143, E146 and E147; one menu page on these and E148 | the units nothing; the bodies' firmware |
| `node emu/test/test_walkfound.mjs [units\|session\|touch\|stills\|zoom\|afon\|display]` (`OM_EMU_MODEL=E143`, `E146` or `E147`; controls: `zoomcontrol`, `afoncontrol` and `soon` with E146, `control` with E147) | also in `bin/test.mjs`, each part in a process of its own, the units in `test-pure.mjs` too: the stops the walks of 2026-12-27 found, by the shortest way to each | the body's firmware |
| `node emu/test/test_smswitch.mjs` (`OM_EMU_MODEL=E147` for the OM-3) | also in `bin/test.mjs` (E147 in a process of its own): E147's still / movie switch as a player input (`still_movie`): its three positions and labels, the movie mode (setting 44) each gives after a move, a step and a key press, a position past the last refused, a power cycle on the kept state carrying it and a restart not, the carried record taken by `--replay`'s reader, `switch:still_movie=1` through `bin/session.mjs`; on E143 the input refused with its reason | the E147 firmware (E143's for the refusal) |
| `node emu/test/test_compdial.mjs` (`OM_EMU_MODEL=E122` for the PEN-F) | also in `bin/test.mjs` (E122 in a process of its own): the compensation dial's 19 positions, setting 2 and the exposure plan at each, the start at 0 EV, a power cycle and a restart; started at position 1 it is +2.7 EV; on E143 the input refused | the E122 firmware (E143's for the refusal) |
| `node emu/test/test_monitorbodies.mjs [units\|session]` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs`: the monitor's normal position on the bodies beside the E143 family (`docs/model-survey.md` finding 180), the eye sensor, PLAY on the EVF, MENU on the monitor where the application fixes it, `\|o\|`, the AF target; controls monpins-selfie, menu-keeps-evf | the body's firmware |
| `node emu/test/test_monitorrotate.mjs [units\|session\|closed]` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs`: Monitor rotate and closed as inputs in shooting, menu and playback, and the monitor turned to the body with MENU, PLAY and the eye on the EVF, and in the menu with PLAY after it (`closed`, under the body's own control camapp; finding 180); controls no-takeoverend, no-outputoff, output-unfollowed | the body's firmware |
| `node emu/test/test_dialnames.mjs` (`OM_EMU_MODEL=E118` or `E120`) | also in `bin/test.mjs`, a process each: the mode dial's nine names and the start at P, each name against the mode guide the firmware draws at its position (control: the names moved one position on fit none) | the E118 and E120 firmware |
| `node emu/test/test_shortcut.mjs` (`OM_EMU_MODEL=E142` for the E-P7) | also in `bin/test.mjs` (E142 in a process of its own): the E-P7's Shortcut button (`shortcut`, UI_IN key `0x1224`) wired at UI_IN's own entry, and a press after the start and a half press taking the GUI to the Colour Profile page (SS_MENU_LV/ID_ST_PROFILE_SELECT_MENU; control: not there before the press); on E143 the control not wired and a press refused with its reason | the E142 firmware (and E143's) |
| `node emu/test/test_bodykeys.mjs` (`OM_EMU_MODEL=E134` for the E-M1X) | also in `bin/test.mjs` (E143 in its process, E134, E142, E130, E140, E133, E147, E144, E139, E125, E137, E148, E129, E145, E132, E118, E120 and E122 each in a process of its own): the rows `ael`, `BODY_KEYS` (`custom_key`, `custom11`, `custom12`, `vcustom1`..`vcustom5`, `zoom_up`, `grip2_ok`..`grip2_right`) and the `vjs_` rows refused on E143 with their reasons; on each body every pinned row's down and up post exactly its press and release codes through UI_IN's own forward, under the EV names `test_keyidle.mjs`' `BODY_KEY_EV` pins; on E134 and E139 `js_press` and `js_left`, on E134 `vjs_ok` and `vjs_left`, post their codes (`docs/hle-gaps/4.7.md` 4.7.29, 4.7.39, 4.7.49) | the body's firmware |
| `node emu/test/test_joystick.mjs` (`OM_EMU_MODEL=E134` or `E139`) | also in `bin/test.mjs`: the joystick init's rule and controls, the sub-CPU's image, the AF target moved by the multi-selector as by the arrows, E134's second one locked and unlocked, the control `no-jsinit` (`docs/hle-gaps/4.7.md` 4.7.49) | the body's firmware |
| `node emu/test/test_dialfam.mjs MODEL` | the dials' encoder path beside the E143 family (`docs/model-survey.md` findings 182 and 194), also in `bin/test.mjs` on 16 bodies: a detent on the shooting screen, in the menu and in playback against the counter writer's control; on four bodies the driver's disable and a start without the init's second part too; two bodies refused by name | the body's firmware |
| `node emu/test/test_cpufaults.mjs [--session\|--page]` | the CPU's strictness faults as named assumptions (`src/core/cpufaults.mjs`; `emu/FIDELITY-NOTES.md` 3.2, 3.6). Without `--session` (firmware-free, also in both suites above): every assumption's case on `step()` and the interpreter in both modes (the fault in strict, the value and exactly that hit in lenient), a store into CPU 0's page `0x5000` and beyond it, a fetch through the bus window onto a live-view range, the interrupt entry's pushes with SP in the flash view, the lenient lockstep of the two tiers, the registry documented and its default lenient. With `--session` (also in `bin/test.mjs`): E143 from boot through S1, S2, the menu and playback under strict and lenient, every record equal and no hit; control: a call to muldiv with a divisor of 0 fails under strict and reports A-CPU-DIV0 in its step's record and the summary under lenient. With `--page` (also in `bin/test.mjs`): E147's stores into CPU 0's page by place and count, and no read of one of those variables before its store. About 40 s | the E143 firmware for `--session`, E147's for `--page` |
| `node emu/test/test_verdicts.mjs [units\|wait\|reset\|restart\|nmi\|core\|blocked]` | also in `bin/test.mjs`, units and wait in `bin/test-pure.mjs`: the firmware's reset request, its NMI report and a blocked camera application, and the first two on native cores 1 to 3 (`core`: E143, E146, E147) (`emu/FIDELITY-NOTES.md` 8.4), and `--on-reset restart` (`restart`: E143, E144, E148; `docs/hle-gaps/4.7.md` 4.7.64); units and wait are firmware-free, the others take `OM_EMU_MODEL` | nothing for the units and wait; the body's firmware |
| `node emu/test/test_mtime.mjs [--session]` | machine-owned time (`src/dev/sched.mjs`; `docs/om1-intc-timer-spec.md` section 6). Without `--session` (firmware-free, also in both suites above): the device event scheduler's order, replacement, cancel, same-instant and past-event rules; both timer units on it against their own pull sources (the same states, debug window included); on a blank image the clock unmoved without the option and moved by every instruction with it (pauses as one continue, register 15 rewritten between runs moving no time, a CPU store starting a channel at its own instruction's time, the expiry at the first instruction at or past it, snapshot and restore), H-RUNTOPAST and its control; a bus error in a device's event as a host error that names its time, also when a store or load to another device commits it; with a second core every core's instructions counted ('all' against 'core0'), a timer expiry taken inside core 2's sliced turn (control: the turn not sliced), an IPI waking a halted core 2 at once (control: no wake events), snapshot and restore of the wake device. With them, the player's option (`Player.opts()` names `time` only when not `lab`, `insn_ns` only when given) and `replayTimeRefusal` (a session.json naming the other time refused, one naming none not checked). `--session` (also in `bin/test.mjs`): a scripted `--time machine` session's session.json replayed by `Player.run` with `--time machine` (the key inputs in order with the same GUI states, each at most 100 us after its logged lab time; the session's frames among the replay's; A-INSNTIME in use) and refused with `--time lab`; E143's open, S1 / S2, the menu and playback with `--time machine` (under `--irq any`), every step's GUI state and frame equal to the control's (without the option, no `time`), the summary's `time` (CPU 2's and CPU 3's instructions, wakes), its labels and H-IRQSTUB / H-IRQGATE | the E143 firmware for `--session` |
| `node emu/test/test_genifa.mjs` | Genifa timers 537 and 554 and task 16's bit-1 path as they first fire in E143's default session (`--time machine`, `--irq any`; `docs/om1-kernel-spec.md` section 9.5), also in `bin/test.mjs`: one scripted session's traces (GenifaStart, the expiry check, the expiry switch's cases, GuiCallerImp, the clock row's handler, the Genifa ms clock's writes): 554 (200) started only on the menu's page 6 by the clock row's handler, its first expiry 200 Genifa ms after the start with EVT_REC_REFRESH restarting it, and lapsing after the page is left; 537 (500) under a held DOWN, its first expiry 500 Genifa ms after the start with EVT_GUI_ACTUATOR_KEY_REPEAT re-dispatching EVT_KEY_DOWN_ON and restarting it with 100, none under RIGHT held 400 ms or after the release; task 16's bit-1 path not run and its ring write indices 0 | the E143 firmware |
| `[OM_EMU_MODEL=...] node emu/test/test_disptask.mjs [--units \| --model]` | K-DISPTASK, the DISPLAY task as a kernel task (`OM_EMU_DISPLAY=auto`, the default since 2026-12-02: the task, on every body since 2026-12-23, 4.1.52; `lab` keeps S-DISPQ's runs, `task` asks for the task; `src/lab/disptask.mjs`, `docs/hle-gaps/4.1.md` 4.1.9). `--units` (firmware-free, also in both suites above): the option's default, values, auto's choice and refusal. Without it (also in `bin/test.mjs`), each scenario with the lab's runs and with the task, the frames compared: the start, S1, S2, PLAY, PLAY back, MENU, a row down, MENU back (the task took every DISPLAY message, the OPEN through H-DISPSEND, none on a harness stack, its vsync waits blocked in the kernel (K-DISPVSYNC, 4.1.20), it waits in its receive at the end; control: with the lab's runs it stays dormant); 4.1.9's race under control camapp 3 (cmd 15 and task 168's cmd 4 through its queue, each word 1 its sender's id); `--cpu3 native` with the live scene and S1 (core 3's cmd 6 taken from the queue, no S-DISPQ3); `--hdmi on` and the plug (the HDMI device open and channel 0's line time as with the lab's runs, set once at cmd 45's end on the task); control camapp 3 with `--hdmi on`, the plug and the unplug (channel 0's GUI composite, the TFT's frame after the unplug, the opened word, the line time, the GUI state and the errlog as with the lab's runs; the HDMI open on the task, A-HDMIDDCW, `docs/hle-gaps/4.1.md` 4.1.22). `--model` runs the default session on `OM_EMU_MODEL`'s body, an EVF start where it has one and the control with the message's buffer moved by 8; on E146 and E147 the HDMI plug and, with the task only, control camapp 3's HDMI plug and unplug (channel 0's planes and pixels, the TFT's GUI after, the errlog) (E146, E147, E144, E125, E145 and E122 in `bin/test.mjs`) | the body's firmware |
| `[OM_EMU_MODEL=...] node emu/test/test_chgtask.mjs` | K-CHGTASK, DISPLAY_CHANGE as a kernel task (`docs/hle-gaps/4.1.md` 4.1.54), also in `bin/test.mjs` on E143, E146 and E147: the switches and the HDMI plug against the stand-in (the mutant `change-standin`), every message taken and finished, the panel left in standby; three controls | the body's firmware |
| `node emu/test/test_mem.mjs` | also in both suites above: the memory map's rules at `addRegion` (`src/core/mem.mjs`): a RAM-like region whose physical offset is not its base's modulo 4 (its word view would not show its bytes' words), one outside the machine's physical space (stores were dropped, loads read nothing) and one that overlaps a mapped region (the fast path and the slow path took different regions) are each a `RangeError` and map nothing; the regions the rules allow (an offset inside a page, two views of one physical range, device registers side by side, a remapped page) and the machine's own map with the `cores` option and, where the body's board has them, the `hdmi` and `audio` options as controls (`OM_EMU_MODEL` picks the body: the map builds under the rules on all 19) | nothing |
| `node emu/test/test_portgate.mjs` | also in `bin/test-pure.mjs` and `bin/test.mjs`: every E143 address in the code of `src/` is in the tables of all 18 ported bodies, what tests and hosts give `A()` too, `A()` refuses any other, and each kept address is reviewed, with no review left over ([ARCHITECTURE.md](ARCHITECTURE.md), "The port's address tables and their gate") | nothing |
| `node emu/test/test_ruleplaces.mjs` | also in `bin/test.mjs`: the functions and words a rule of `src/fw/facts.mjs` places where the cross-build map has another place, on every body on disk and in the committed table; `bin/xto.mjs`'s answer | the firmware of the bodies on disk |
| `node emu/test/test_identify.mjs [--units] [--files] [--session]` (`OM_EMU_MODEL=E147` for the OM-3) | what a firmware file is and `--main` on a `.BIN` (Patch overlays). The units (pure, also in both suites above): made-up bodies and containers the test builds, every status with its reason, two bodies with main blocks of one length told apart by the head and the digest where a length-only gate takes either for the other, a failing reader answered, `--main`'s patches from a modified container with what is not applied and its refusals, a release's head and stock block cut or without the resource block answered `unknown`, the lab's gate naming a refused file and passing a reader's own error through unchanged. `--files` (in `bin/test.mjs`): every `MODELS` body's `.BIN` and unpacked block at hand is `stock` (a body without one is a counted skip). `--session` (in `bin/test.mjs` on E143, E147 in a process of its own): `--main` with the stock `.BIN` refused, with a `.BIN` the test makes from it (16 padding bytes changed, written under `~/.cache/om-emu-tmp` and removed) the bare block's records and the stock session's frames, the checksum note present or not, the gate's refusal of both, another body's `.BIN` refused by name | nothing for the units; the `.BIN`s in `fw/`, `fw/old/` or `$OM_FW_DIR` for the rest |
| `node emu/test/test_fwcheck.mjs [--units] [--session] [--quick] [--bin FILE]` (`OM_EMU_MODEL=E146` or `E147` for those bodies) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the camera's own validation of an update file, its updater's function run natively (`analysis/oly-fw-analysis/README.md` 9): one made-up file per check with the error it answers, the files it takes although a field is wrong, the vendor's `.BIN`, and on E143 the no-op repack, the ND128 candidate and mode 0 up to its first write; `--quick` without the whole files (22 s of CPU each), `--bin FILE` only the answer to that file: exit 0 only where the checks pass and the updater takes a block; an error code, an empty file, a file without a block it knows and one its code stops on exit 1 with the reason. Of a file it takes, a `WARNING` line names each thing the updater does not check that differs from the release: a load address (where it writes the block), the blocks there, bytes after the last, the version. It says nothing about the flash write or the boot | the body's firmware; its `.BIN` for the whole files (else NOT RUN) |
| `node emu/test/test_modcode.mjs` | also in `bin/test.mjs`: code a mod keeps in RAM past the main block (H-MODCODE) on E147 and E148: a made-up task started by the firmware's kernel, with the range, without it and with a range too short, `--card-dir`'s file on the card; on E148 the program OMKit's core reads from the update's blocks | the bodies' firmware; E148's `.BIN` for the last |
| `node emu/test/test_fwtools.mjs` | also in both suites above: `tools/olyfw.py` on a cut container, `tools/omfw_download.sh` with a stand-in curl on an HTTP error, a short file and a reply without `file_size`; the scripts of `tools/a53-oracle` on a made-up listing, tree and guest, `run-isc.sh` with a stand-in QEMU | python3 for the first and for `run-isc.sh` (else NOT RUN) |
| `node emu/test/test_camrecord.mjs` | also in both suites above: camera records (`docs/camera-records.md`): the format and its refusals, the log reader, the comparison with its controls, `bin/camrecord.mjs`'s exit codes, and every record in `refs/camera/` well formed | nothing |
| `node emu/test/test_patch.mjs [--session] [--overlay]` (`OM_EMU_MODEL=E139` or `E142` for `--overlay`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the patch files' reader and its refusals (Patch overlays), patched sessions; with `--overlay` the run-time bytes a change of a stored byte makes | nothing for the reader; the body's firmware |
| `node emu/test/test_strict_cave.mjs` | the strict mode's `cave-store` class on a synthetic block (firmware-free): the ranges a raised end word gives (a lowered or unchanged one, no loads, no stock image: none), the stores into it aggregated as one finding (sites, first and last, the stock sites, the span, a digest blind to the counts), a stock section's store and a gap's store kept per site as `image-store`, the cap per class, and the controls without an overlay or a stock image (also in `npm test`) | none |
| `node emu/test/test_strict_ops.mjs [--session]` | the strict mode's `irq-held`, `torn-code`, `cache-range` and `kind-swap` classes: the units on a synthetic block (firmware-free, also in both suites above), each class with its controls (torn-code also on a `ret`, which the WebAssembly loop runs in a helper form), the hold watch and the range operations of the data-cache model alone, and the fact rules; the rules on every unpacked body; with `--session` (in `bin/test.mjs`) patched routines on E148, E144, E143 and E139, one that reports and one control per class | the main blocks for the rules and sessions |
| `node emu/test/test_strict.mjs [--session \| --cache]` | the strict mode (Patch overlays, Strict mode): the machine's strict ranges on a synthetic block (a store into the image span, a second one to the same page, through the uncached view, a load from a read range, misaligned loads and stores reported and still faulted; controls: outside the ranges, no strict option, `setStrict(null)`), the log's classes, sites, counts and cap, the allowlist by pc and by address and its controls (another pc, kind or address: reported), the rules that read it from an image (the palette setter, the menu page's list, the in-place `.data`) on synthetic blocks and on all 19 bodies' stock blocks, a site on patched bytes reported despite its entry, `strictOn` and the allowlist's shape; with `--session`, in `bin/session.mjs` children: the stock sessions (S1, S2, playback and the menu, movie mode and the walk of the menu on all 19 bodies, INFO, the dials, a restart and a delete on E143, E146, E147, E142 and E139; under `--strict cache` but for the E143 family's first three) with no new site (the rules' accesses allowed; the E118 family needs none), a patched store into the image reported on E144, E118 and E134, on E134 also a patched store in the palette setter and a call of the stock setter past its palettes, then patched routines on E142 (issue #48's load of `0x6025aa98`: init-read; a byte store into section 3's range: image-store; a misaligned word load: misaligned, the call faulting) with their controls (the live copy's load, a .bss store) and on E143 a load past section 6's loaded end (unloaded-read) with one inside as control; with `--cache` the data-cache model's own: E118's cached store read back through the uncached view (cache-uncached-stale), and on E143 a row stored through the cache that the OSD engine copies (cache-dma-stale), with a flush before the start and with the uncached view as controls (both also in `npm test`) | the bodies' firmware for `--session` |
| `node emu/test/test_mods.mjs [--units] [--files] [--session]` (`OM_EMU_MODEL=E139` for `--session`) | E-M1-Miii `mods.json` packs, `--main`'s resource block and version-only containers (Patch overlays). The units (pure, also in both suites above): a made-up pack on made-up blocks whose expand turns a span into other bytes, its edits on the image and the resource block, `stock_sha256` read over the image (control: a digest over the block as stored is refused) and every refusal; `--main` on made-up containers taking the resource prefix's changes (control: without the stock resource block, as `debug.mjs`, refused), a change past the prefix counted, the release's stock main block under another version field `modified` and a changed one under it `other-version` (the control). `--files` (in `bin/test.mjs`): the pinned `mod-builder-1.19` pack against E139's blocks, each of its 15 mods with edits and no generator alone and all but the one that requires a generated mod at once (control: `scp_menu`'s digest over the block as stored differs). `--session` (in `bin/test.mjs` on E139 in a process of its own): `stack_any_lens` and `scp_menu` to the shooting screen with live view and their bytes at run time, the stock run's bytes there as the control; a `.BIN` with the version field rewritten to `0x1745`: alone refused with nothing to patch, with `mono_slots`' resource edits run to live view, with a main block change refused as another version (the control) | nothing for the units; E139's unpacked blocks, its `.BIN` and the pack in `~/.om-emu/thirdparty` (a counted skip without it) for the rest |
| `node emu/test/test_irqany.mjs [--units]` | interrupt acceptance at any instruction boundary (the only model since 2026-12-14): the removed TB-layout model's refusal cases and a few more accepted where the one-instruction mode accepts, unsliced and in slices of 1 and 3, with A-ACCEPT's wait for undefined flags and H-IRQSTUB's wait in stub code (and its control without the range), `OM_MACHINE=acceptAny=0` and `--irq tb` refused; then an E143 session to the shooting screen, S1 and S2 (a picture on the card) on lab time and machine time: equal tokens, results, GUI states and frames, the gate open anywhere, CPU 0 acceptances inside the tasks, H-IRQSTUB reported and H-IRQGATE gone; control: the session without H-IRQSTUB takes interrupts in stub code (also in `bin/test.mjs`) | the E143 main block; the firmware for the session |
| `node emu/test/test_standins.mjs [--units] [--session]` (`OM_EMU_MODEL=E147` for the OM-3) | the Stand-ins tab's rows (`GET /api/screens`): every label `stand_ins_in_use()` can return has a row with a text, read from its source's label literals and from each table it takes labels from (CPU 2's, the play module's, the sub-CPU's, PER_SIO's devices', the recorder's, every body's own), with the function's sources pinned so that a label pushed in another form fails the test; controls: a removed row, an empty text, the table the page had before; the rows the page had come first, in their order (pure, also in both suites above). `--session` (in `bin/test.mjs` on E143, E147 in a process of its own): the labels a session's summary reports each have a row | nothing for the units; the firmware for `--session` |
| `node emu/test/test_sources.mjs [--units] [--session] [--routes]` (`OM_EMU_MODEL=E147` for the OM-3) | what a picture is, said at the picture (`src/lab/sources.mjs`): the frame's and a taken picture's sentences by the device, S-SCENE and the recorder's stand-ins, each stand-in they name with a row, both pages taking them from the module through `web/ui.mjs` showSources (run on made-up statuses), the play server serving the module, the sentence that named S-RECFILE for every body gone (pure, also in both suites above). `--session` (in `bin/test.mjs` on E143, E147 in a process of its own): a `shot:` record's `source` before and after a scene input turns S-SCENE's live view on, and with the live view off again (the sentence stays, the picture is no longer the live view's); `--routes` (in `bin/test.mjs` on E143 and E147): a picture on TAKE's native route and under `--take stand-in`, the recorder's stand-ins listed before and after it and its sentence (`docs/hle-gaps/4.3.md` 4.3.67) | nothing for the units; the firmware for `--session` |
| `node emu/test/test_scene.mjs [--pure \| --bench]` | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: S-SCENE's model; renderFrame's bytes against eight digests, of the chart and of the tests' own scenes (`test/testscene.mjs`), and against its plain form (`test/scene_ref.mjs`), also for frames rendered into one buffer; the live view in play with a `--replay`. `--bench` prints the CPU time of a frame both ways | nothing for `--pure` and `--bench`; the firmware |
| `node emu/test/test_park.mjs` | also in `bin/test.mjs` and `bin/test-pure.mjs`: the park's patterns (`src/lab/scenepark.mjs`): transparent outside their extents at 7 to 300 mm, no crown with a straight upright edge, a lettered board in the frame's middle, the mean light, a row of points against single points | nothing |
| `node emu/test/test_drawings.mjs` | also in `bin/test.mjs` and `bin/test-pure.mjs`: the race's motorcycles and track and the added subjects as patterns: transparent outside their extents at 7 to 300 mm, a row of points against single points, the parts' boxes, the order of the race's layers, motorcycles whole at 150 mm | nothing |
| `node emu/test/test_scenenoise.mjs` | also in `bin/test.mjs` and `bin/test-pure.mjs`: the noise in the scene's frames and in the Bayer frames made of them (A-SCENENOISE-1), on a grey card: the mean, the variance by light and ISO, the colours' correlation, the seed, `noise=off` | nothing |
| `node emu/test/test_parkfree.mjs` | also in `bin/test.mjs` and `bin/test-pure.mjs`: no test depends on what the park (the start scene, the preset `static`) looks like: the scene's and the subjects' units with another drawing in its place, and no test that names it. A test that needs a known picture takes the presets `chart`, `grey` or `window`, or a scene of `test/testscene.mjs`. To try a session with another park: `NODE_OPTIONS="--import $PWD/emu/test/otherpark.mjs" node emu/test/test_X.mjs` | nothing |
| `[OM_EMU_MODEL=M] node emu/test/test_scenephoto.mjs [--units] [--session] [--browser play\|web]` | also in `bin/test.mjs` (sessions on E143 and E118, the pages on E143, a process each), its units in `bin/test-pure.mjs`: a picture of the user's own as the scene: its patches' places and codes in the frame, on the display, in S2's file and on the page's canvas; zoom, focus and exposure; the Exif orientations; refusals; no pixels in the logs, the saved session or the event log; E143's log played back with and without `--scene-photo` | nothing for `--units`; the firmware for `--session`; the firmware and Chrome for `--browser` |
| `node emu/test/test_scenesubjects.mjs [--pure \| --replay]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs` (E143, E146 and E147, a process each), its units in `bin/test-pure.mjs`: the scene's added subjects (`docs/om1-subject-spec.md` 8): the drawings and their boxes, each kind's frame, S1's focus on the one detected, the setting at another kind as the control, a replay | nothing for `--pure`; the firmware |
| `node emu/test/test_lvloupe.mjs [--units] [--rules] [--session \| --magnify \| --edge \| --aspect \| --tele] [--stand-in]` (`OM_EMU_MODEL=E143`, `E146` or `E147`; `--stand-in` on the bodies of control camapp 1) | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: the chart's edges in the composed picture under magnify, its area at the frame's corner, at the four aspect ratios (`--aspect`, 4.2.22), and with the Digital Tele-converter in the live view, the rec view's frame, the file and playback (`docs/hle-gaps/4.2.md` 4.2.12); `--stand-in`: magnify through S-LVMAGNIFY, ended by OK with the live view off too (`docs/model-survey.md` finding 187), and the converter's key, once and again (`docs/hle-gaps/4.9.md` 4.9.13); controls: the mutants `lv-unzoomed` and `tele-unzoomed` | nothing for `--units`; the firmware |
| `[OM_EMU_MODEL=M] node emu/test/test_composefast.mjs [--pure \| --bench]` | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: the live view's plane in a composite against its old form, also on equal source rows; the frames a moving scene publishes, none in the menu and in playback while nothing draws, with a `--replay`. `--bench` prints the CPU time of a plane both ways | nothing for `--pure` and `--bench`; the firmware |
| `node emu/test/test_osdplane.mjs` | also in both suites above: the OSD planes in a composite against their form before 2026-12-24, on random planes and palettes on the boards of E143, E137, E122 and E118: pixels, error records, notes; the debugger's word read and the bus's watch over a range | nothing |
| `node emu/test/test_slice.mjs` | also in both suites above: the lab's call (`src/lab/hle.mjs` `HLE.call`, under the debug API's `call` op and the checks' session-less calls) on a synthetic block of hand-written functions, no firmware: the frame derived from the call sites (and refused where they differ or there is none), register arguments, a word written and one read back, three levels of calls back at the harness, the saved-register check, a store into the flash view (fault 2) and a loop (fault 7), with a wrong frame and another argument as controls. It also pins what this call is not: the map is the board's, so a store through a null pointer lands in the lab's low RAM and returns. There is no supported call without a session (the contract is `host/session.mjs`); a strict function slice, in which every access outside a declared job faults, would need a memory map of its own | nothing |
| `node emu/test/test_dispswitch.mjs` (`OM_EMU_MODEL=E147` or `E146`) | also in `bin/test.mjs` (E146 and E147 each in a process of its own): the display switch and the TFT's frame at idle on the bodies whose touch driver's close waits for the touch task and sleeps in its wake (`docs/hle-gaps/4.4.md` 4.4.4): the session's touch wake as read from the image (`play.mjs` `chain_sleeps`: 1 ms on E146 and E147, none on E143; 4.4.5); through `bin/session.mjs`, a start on the TFT whose open ends on the shooting screen with a published frame (no key, no wait), one long play token `WAIT:4000` that keeps it, the eye sensor to the EVF and back with a shot (S1, S2) on each display, the LV button both ways, each `shot:` with its device and panel size, one picture per display on the card, H-CHAINREST listed and nothing poked; the same from a start on the EVF. Controls: with the touch task not run (`touch: 'off'`) the switch to the EVF fails its re-entry check and names the touch; without H-CHAINREST (the mutant `no-chain-rest`) the open ends on the power-on screen with no frame and the switch back to the TFT fails its re-entry check. On E143: the switch both ways with a shot on each, no lab time of H-CHAINREST's and the label not listed. On all three: LV 100 ms after S2, in its rec view (the GUI's panel 0), lands on the shooting screen (panel 10, `from_recview` in the switch record) and LV back after END_RECVIEW keeps it; control: the mutant `recview-unheld` fails that switch's re-entry check | the E146 or E147 firmware (E143's for its part) |
| `node emu/test/test_evfadjust.mjs` (`OM_EMU_MODEL=` any body with an EVF) | also in `bin/test.mjs` (each body in a process of its own): EVF Adjust and Monitor Adjust each on its own display and the way back, with the eye sensor on the screen and the controls; on the ten older bodies (in `bin/test.mjs` on E118, E120, E122, E137 and E144) EVF Adjust with the eye away and at the finder, controls no-bgsync and menu-keeps-evf (`docs/hle-gaps/4.9.md` 4.9.11, 4.9.13) | the body's firmware |
| `node emu/test/test_eyeswitch.mjs [--units] [--session]` (`OM_EMU_MODEL=E144`, `E139`, `E134`, `E137`, `E125`, `E140`, `E130`, or `E142`, `E133`, `E145`, `E129`, `E132`) | also in `bin/test.mjs` (each body in a process of its own): the eye sensor and LV switch on the E144 family's bodies both ways, from the shooting screen, from the clock prompt, with the eye sensor's driver and without (no-eyedriver), and through MENU and PLAY on the EVF, with the mutants resend-return, no-switch-readers and k3-connect-131 as controls; on the bodies without an EVF the refusal, the session running on (`docs/model-survey.md` finding 170) | the body's firmware |
| `node emu/test/test_eyeplay.mjs [--units] [--session] [--start]` (`OM_EMU_MODEL=` any body with an EVF) | also in `bin/test.mjs` (each body in a process of its own): the eye sensor and LV in playback, with an enlarged picture too (`docs/model-survey.md` finding 212), while a movie is recorded and with the touch panel off (`docs/hle-gaps/4.9.md` 4.9.10), on E143, E146 and E147 also in a series and a bulb exposure (4.7.70), with controls, no-return-rest (4.7.72) among them; `--start`: PLAY and MENU on the ten bodies that fix the output, started on the EVF (4.9.13); `--units`: the rule guiTouch on synthetic images and the fact on the bodies | the body's firmware |
| `node emu/test/test_eyedrv.mjs [--units]` (`OM_EMU_MODEL=E146`, or a body whose driver polls: E147, E144, E148, E137, E140, E139, E134, E130, E125) | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: the eye sensor's driver from its pin (H-EYESTART, H-EYEPIN, S-EYECHIP), against the mutant no-eyedriver; on the nine bodies whose driver polls, from its chip's count (S-EYEPROX, `docs/hle-gaps/4.7.md` 4.7.72), against the pin held high too | nothing for the units; the body's firmware |
| `node emu/test/test_preview.mjs [--units]` (`OM_EMU_MODEL=E146`, `E147`) | also in `bin/test.mjs` (the three bodies), its units in `bin/test-pure.mjs`: PREVIEW stops the native lens down and the live view's blur follows; AF-ON's AF focuses the scene; against the mutants preview-ignored and no-aflfocus | nothing for the units; the body's firmware |
| `node emu/test/test_k2lv.mjs [--units] [--session]` (`OM_EMU_MODEL=` a kind-2 body) | also in `bin/test.mjs` (eight of the bodies, each in a process of its own): S-SCENE's live view through the body's own TH API on the kind-2 VSC, its area at each Image Aspect; `OM_EMU_K2LV_EVF=1` adds a start on the EVF; controls: the mutants th-no-request and lv-scaled (`docs/model-survey.md` finding 169, `docs/hle-gaps/4.2.md` 4.2.13) | nothing for the units; the body's firmware |
| `node emu/test/test_livehist.mjs [--units] [--session] [--native]` (`OM_EMU_MODEL=` a body) | also in `bin/test.mjs` on nine bodies, the units in `bin/test-pure.mjs`: the live view's histogram where S-TRAACK answers for the application (`docs/hle-gaps/4.2.md` 4.2.15): the columns against the bins of the composite; `--native`: against the VSC unit's on E143; control: the mutant hist-unfilled | nothing for the units; the body's firmware |
| `node emu/test/test_waitslice.mjs [--session]` (`OM_EMU_MODEL=E146` or `E147`) | the units also in `bin/test-pure.mjs`, all of it in `bin/test.mjs` (E146 and E147 each in a process of its own): play's `WAIT:MS` in slices (`FIDELITY-NOTES.md` 1.5): the slice is the idle player's and `bin/session.mjs`'s 50 ms; on a fake lab a `WAIT:2000` runs 40 slices with the application's tick after each but the last, a `WAIT` of at most 50 ms one slice and no tick, slices measured from where the last ended, no tick before the application has started. With `--session`, Level Adjust's Adjust under control camapp 3 and then one `WAIT:2000`: the GUI back on the shooting screen at a tick inside the wait (before 1.5 s) and the wait ending within 10 ms of its target; on E143 a scripted session with the play tokens `WAIT:1500` and `WAIT:1000` replayed with its key inputs at their logged lab times, GUI states and frames. Controls: the mutant `wait-one-slice` runs the wait as one slice (back only at its end, 2052 ms; the two frames, compared 500 ms after the wait's end, are the same; the replay's first S1 late); NavSession's own `WAIT:2000` is one slice with no tick. Also with `--session`, an input's settle in the same slices (PlaySession `input_wait`), one case per kind: the tilt's DISPLAY reply and the USB plug's and the card insert's long timers delivered at a tick inside the settle, the HDMI plug's output change at a tick inside the settle under camapp 3; the control, the mutant `input-one-slice`, delivers them at the settle's end. A replay of a session with idle slices (waitSliceReplay, `docs/hle-gaps/4.9.md` 4.9.6): every input at its logged lab time through the log's `idle_slices`; the control `replay-one-wait` | the body's firmware for `--session` |
| `node emu/test/test_replaydoc.mjs [control] [lever] [pictures] [touch]` (`OM_EMU_MODEL`) | also in `bin/test.mjs` (control and lever on E143, pictures on E118, touch on E144): a wall-paced session, its saved document and the `--replay` of it: Restart and the power lever after a self-timer's picture, the lever with the USB cable in, the pictures' files and the last frame, a log of the old page whose touches lie past a 720 x 480 panel | the firmware |
| `node emu/test/test_nav.mjs` (`OM_EMU_MODEL=E144` etc.) | also in `bin/test.mjs` (E143 there, the 18 bodies of `NAV_BODIES` each in a process of its own, four at a time): `bin/nav.mjs`'s session in time mode on the TFT (`docs/model-survey.md` finding 160): the GUI bring-up passes its checks, read per body by rules (`src/fw/facts.mjs` menuState, iconStores, apiObject, guiDevices); OPEN posts message `0x9624` at the build's index and reaches the state named SS_MENU/ID_ST_MENU (after a `WAIT:1000` where the open sleeps, E146, E147); its texts drawn; the frame changes at OPEN and DOWN, or strictly does not on `SYNC_HELD`'s bodies, whose GUI waits for the application's display sync; MENU, MENU close to `0x0104`. Control on a shifted event map: E143's index `0x87` posted as such does not open the menu; the Custom Menu's sub-tabs and `SUBTAB:n` (finding 167); every event the lab notes as set or taken is a message id | the body's firmware |
| `node emu/test/test_menustops.mjs` (`OM_EMU_MODEL=E146`, `E147` or `E148`) | also in `bin/test.mjs` ("menu stops of the lab"; E143 there, the three others each in a process of its own): two popups confirmed in one session (E148), the Lens Info button's screens with a lens registered and kept (E143, E146, E147), a store saved at once with `--nvram off` (all four); a control for each (`docs/hle-gaps/4.4.md` 4.4.17) | the body's firmware |
| `node emu/test/test_custommode.mjs [units\|dial\|tokens\|positions\|menu\|power]` (`OM_EMU_MODEL=E146`, `E139` or `E147`: dial and tokens) | also in `bin/test.mjs` ("the custom modes", each body in a process of its own): the custom modes' banks over the mode dial, the menu's Assign, Recall, Reset and Save Settings, the lever's off, and a bank read by a token (`docs/hle-gaps/4.7.md` 4.7.65) | the body's firmware |
| `node emu/test/test_setbackup.mjs [units\|rule\|session]` (`OM_EMU_MODEL=E146`, `E147`, `E134`, `E139`, `E144` or `E148`) | also in `bin/test.mjs` ("the settings text", each body in a process of its own), its units in `bin/test-pure.mjs`: the settings saved as text and loaded in another blank camera (`docs/hle-gaps/4.7.md` 4.7.67, 4.7.69), the same setting lines again, a wrong line named by the camera, another camera's text loaded with a line that says so, the refusals | nothing for the units; the body's firmware |
| `node emu/test/test_menupages.mjs [--cert] [--pixmap]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: Setup's Certification page, drawn from the NAND extract as from the whole `.BIN`, and Pixel Mapping on a sensor without defects (S-PIXCLEAN), with a picture after it (`docs/hle-gaps/4.4.md` 4.4.18, `4.7.md` 4.7.76); a control for each | the body's firmware and, for `--cert`, its `.BIN` |
| `node emu/test/test_nvstate.mjs [stores\|banks\|end\|summary\|counters\|mask\|images]` (`OM_EMU_MODEL`) | also in `bin/test.mjs`: what a body keeps beside its settings: the factory stores and error records, the stores' two banks, how the last session ended, a run's summary, the counters, the record without passwords, the rules on every image (`docs/hle-gaps/4.7.md` 4.7.76) | the body's firmware |
| `node emu/test/test_acc.mjs [--session]` (`OM_EMU_MODEL=` a body with the accelerometer) | also in `bin/test.mjs`, its units in both suites: the sample of a tilt; `--session`: the gauge, the orientation and Level Adjust (4.4.18), on the TG bodies the gauge and the orientation alone; control: no sample delivered | nothing for the units; the body's firmware |
| `node emu/test/test_recvolume.mjs` (`OM_EMU_MODEL=E142`, `E140`, `E130`, `E133`, `E145` or `E139`) | also in `bin/test.mjs`: the menu's Recording Volume page under control camapp 1 opens, changes the value and closes (S-SNDLEVEL, `docs/model-survey.md` finding 179); control: the mutant no-sndlevel | the body's firmware |
| `node emu/test/test_navevf.mjs` (`OM_EMU_MODEL=E144` etc.) | also in `bin/test.mjs` ("nav evf"; E143 there, the nine bodies of `EVF_BODIES` each in a process of its own): nav's EVF connect after S-TAKEOVER, the menu in layout 0; controls without S-TAKEOVER and without the connect | the body's firmware |
| `node emu/test/test_canexec.mjs [--units]` | also in `bin/test.mjs`: canExecute's restriction table (`refs/restrict.mjs`, `docs/om1-menu-spec.md` section 19) against the firmware's own answers for every row of tabs 1 to 7, before and after setting and camera state changes | the E143 firmware |
| `node emu/test/test_wcore.mjs` | also in both suites: every form of the WebAssembly loop (`src/core/wcore.mjs`) against `step()`, 60,000 random instructions and 6,000 runs with PSW writes; every handler must have run; also the on-chip SRAM's ends and the hardware semaphores, each with what must make the loop leave (a watchpoint, strict ranges, the data-cache model, an MMIO trace, a commit in the slice); also the slots' table: more instructions than it holds, code written between two runs, a core's own page |
| `node emu/test/test_stops.mjs` | also in both suites: the hooks' stops and the breakpoints changed by their differences against the whole way, 4,000 rounds of random hooks with other cores' turns between |
| `node emu/test/test_rulestore.mjs` | also in both suites: the image rules' kept answers (`host/rulestore.mjs`; `OM_RULES=off` keeps none) |
| `node emu/test/test_coreinspect.mjs [--units]` | also in `bin/test.mjs` (the units in both suites): the native cores in the debug API (`core:N`, `trace:PC@N`, `docs/hle-gaps/4.6.md` 4.6.25): units on a blank image, then E143 with and without probes on cores 1, 2 and 3 | the E143 firmware for the session |
| `node emu/test/test_runcontrol.mjs [--units]` | also in `bin/test.mjs` (the units in both suites): the machine's run control: budgeted continues over loops that visit at every pass, slices as one continue; stopping watchpoints that another core hits, on blank images and in an E143 session stopped at each store of cores 2 and 3 to a word, the run after the stops the run without them | the E143 firmware for the session |
| `node emu/test/test_wbmov.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: TAKE's requests to CPU 2's WB_MOV answered by the task itself (`docs/hle-gaps/4.6.md` 4.6.32), with S-TAKEREQ's answers as the control | the body's firmware |
| `node emu/test/test_ismcu.mjs [pins\|units\|shapes\|session\|shots\|optics]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the body IS controller's link and the BC driver on it with `is_mcu` native (S-ISMCU, `docs/hle-gaps/4.7.md` 4.7.61): the pins, a scripted transaction, BC_MAIN's start, S1 and three shots; two controls; `optics`: what it is told of the lens (4.7.73), with the control lens-noopt | nothing for the units; the body's firmware |
| `node emu/test/test_isnote.mjs` | also in `bin/test.mjs` and `bin/test-pure.mjs`: the body IS controller's record in a picture's maker note, as `bin/isnote.mjs` reads it (`docs/hle-gaps/4.7.md` 4.7.73) | nothing |
| `node emu/test/test_boot.mjs` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: E143 booted from the reset vector (`bin/boot.mjs`, `docs/hle-gaps/4.6.md` 4.6.40): what a boot's machine has beside a session's, the boot, and its controls | nothing for the units; E143's firmware |
| `node emu/test/test_ndinfo.mjs` | also in `bin/test.mjs`: the consumers of the live ND info at step 7 on E143 and E146, run by calls (`analysis/nd128/README.md`) | the E143 and E146 firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_playindex.mjs` | also in `bin/test.mjs`: playback's index view under control camapp 3 (`docs/hle-gaps/4.8.md` 4.8.37): each cell the file's own thumbnail, the return to the single frame, the control with the synchronous send undone | the body's firmware |
| `node emu/test/test_playcopy.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the index view on the EVF, the enlarged view moved (`docs/hle-gaps/4.2.md` 4.2.17) | the body's firmware |
| `[OM_EMU_MODEL=E144] node emu/test/test_playold.mjs [--units]` | also in `bin/test.mjs` (E143, E144, E139, E118, E120, E122, E130, E133 and E145), its units in `bin/test-pure.mjs`: the index view and the calendar with S-PLAYSEQ in the native module's place (`docs/hle-gaps/4.8.md` 4.8.47): the cursor, the way back, MENU; on E143 every state and footer against control camapp 3's; on E118, E120 and E122 INFO and OK's wizard after the index view, with the mutant `still-leftover` as the control; the controls end request 26, and on the bodies with My Clips 483, by kind 2 | the body's firmware |
| `[OM_EMU_MODEL=E144] node emu/test/test_playsweep.mjs [--units \| --control \| --verbose]` | also in `bin/test.mjs` on the 19 bodies, its units in `bin/test-pure.mjs`: playback's keys, no screen that takes no key, the requests with no answer exactly those listed (4.8.47) | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_playzoom.mjs` | also in `bin/test.mjs` on E143: playback's enlarged view under control camapp 3 (`docs/hle-gaps/4.8.md` 4.8.40): two and three times, the arrows, the navigator and the way back against the test's own scale of the card's file; the control without the work buffer; a swipe, then two taps at the zoom bar's place, with E143's face-search plane (4.8.45) | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_playswipe.mjs [--case NAME]` | also in `bin/test.mjs`: playback's touch swipe and PLAY after a Pro Capture series (`docs/hle-gaps/4.8.md` 4.8.51): the frame during a swipe is the scroll plane's, each slot and each view the test's own scale of its file; three controls on E143 | the body's firmware |
| `[OM_EMU_MODEL=E144] node emu/test/test_playzoom1.mjs` | also in `bin/test.mjs` on E143, E144, E129 and E122, its arithmetic in `bin/test-pure.mjs`: playback's enlarged view without the play module (`docs/hle-gaps/4.8.md` 4.8.48): two and three times, the arrows, the touch bar, the face key, the zoom frame and the way back against the card's file, from INFO's detail view and on E143's EVF too; the controls without the part and without the answer | the body's firmware |
| `node emu/test/test_carderase.mjs [--units \| --protect] [--controls]` (`OM_EMU_MODEL=` any body but E143, E146, E147 and E148) | also in `bin/test.mjs` (each body in a process of its own): Card Setup's All Erase with a locked picture on the card, read back by the independent readers; `--controls`: no answer of the album manager, and a card with an album; `--protect`: the Playback Menu's Reset Protect (`docs/hle-gaps/4.3.md` 4.3.124); `--units`: the rule eraseAlbum on the images (`docs/model-survey.md` finding 212) | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_playrotate.mjs` | also in `bin/test.mjs` (E146 and E147 each in a process of its own): turned pictures in playback (`docs/hle-gaps/4.8.md` 4.8.41): the wizard's Rotate at five UPs, the view after OK, a second Rotate and a shot taken at roll 52, each frame against the file's samples turned by the test, the Orientation read by `refs/exif.mjs` | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_sleep.mjs [--minute]` | also in `bin/test.mjs` (E146 and E147 each in a process of its own): the camera's own sleep where it ends the session (H-SLEEP, the mutant no-suspend; `docs/hle-gaps/4.7.md` 4.7.59): the timer set again by a key, both ends, the wake, Sleep off, the default awake; `--minute` leaves the timer at MODE_SLEEP's 60 s | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_suspend.mjs [--units]` | also in `bin/test.mjs` (E146 and E147 each in a process of its own), its units also in `bin/test-pure.mjs`: the camera's sleep with its RAM kept (`docs/hle-gaps/4.7.md` 4.7.71): asleep in the session, woken by a half press, MENU and the power lever, a picture after the wake, ten sleeps in one session, 300 s asleep, a replay | the body's firmware; `--units` none |
| `OM_EMU_MODEL=E144\|E148 node emu/test/test_standby.mjs` | also in `bin/test.mjs`, each body in a process of its own: the power-off to the supply cut and the sleep of the OM-5 and OM-5 II (`docs/hle-gaps/4.7.md` 4.7.63): with `--sleep on` asleep, woken by a key, and powered off at the time limit; awake by default; the lever's off with and without S-NVRAM | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_playphoto.mjs [--session]` | the units also in `bin/test-pure.mjs`, all of it in `bin/test.mjs` on E143: the user's own photos in playback (`docs/hle-gaps/4.8.md` 4.8.43): the Exif header `bin/card.mjs put --photo` writes, read by the independent readers, and pictures the test generates shown by the firmware's play module | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_photoput.mjs [--session] [--browser] [--move]` | the units, which run when no part is named, also in `bin/test-pure.mjs`, all of it in `bin/test.mjs` (`--session` on E143, E146 and E147): pictures put on the running camera's card by a session script and by both pages in Chrome, and the card out to a zip and to a file and in from one | nothing for the units; the body's firmware; Chrome for `--browser` and `--move` |
| `node emu/test/test_movfile.mjs [units\|session\|sound\|old\|oldsound\|film]` (`OM_EMU_MODEL=E146` or `E147`; for `old` and `oldsound` one of the 16 older bodies) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a movie recording's file (`docs/hle-gaps/4.3.md` 4.3.81): `src/lab/movfile.mjs` against the independent reader `refs/mov.mjs`, and a session: REC, 3 s, REC at Movie leaves P1010001.MOV as long as the recording, its sound the port's slots byte for byte, too short a recording none, the next still the next number; a second movie with a tone, a file for the card refused while it is recorded, its view in PLAY and Play Movie to its end; the control no-movfile; `sound` a REC at P without and with a headphone and with one plugged in or pulled out during it, the sound input's tone in every 0.1 s, and the setting for the movie's sound, set to 0 before REC, back at 1; `old` a recording's file on the older bodies (`docs/model-survey.md` finding 203), a write that falls short leaving none; `oldsound` a tone at the sound input in the older bodies' files, each sample the tone's own, by the recording level, the microphone jack and the movie sound's setting (finding 205; in `bin/test.mjs` on six); `film` the rate code 24 as 23.976 or 24.00 pictures a second in the file, on E144, E148 and E118 | nothing for the units; the body's firmware |
| `node emu/test/test_playoldmovie.mjs [units\|session\|controls\|refusal]` (`OM_EMU_MODEL=` one of the 16 older bodies, or E143) | also in `bin/test.mjs`, three of the units in `bin/test-pure.mjs`: a movie in playback without the play module (S-MOVPLAY, `docs/model-survey.md` finding 206): the file's reader and the player's states, the record's layout on the 19 bodies, a recorded movie played to its end twice and left by MENU, the same paused, stepped, searched and heard, its samples against the file's (`docs/hle-gaps/4.8.md` 4.8.61), a stream of another form refused by name on E144 | nothing for `units` (the layout: the unpacked main blocks); the body's firmware |
| `node emu/test/test_playmixed.mjs [mixed\|foreign\|control]` (`OM_EMU_MODEL=` one of the 16 older bodies; `foreign` E144, E118, E142 or E143) | also in `bin/test.mjs`: playback's pictures beside movies without the play module (`docs/model-survey.md` findings 203, 206): the view of a movie alone, movies and stills by their own indexes, Protect, Share Order and the erase of both; `foreign` a card with an .ORF alone, a RAW and JPEG pair and .MOV files that are no movies; the control play-counts-movies on E144 | the body's firmware |
| `node emu/test/test_playmovie.mjs [--session\|--controls\|--edit\|--long]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a movie file the test builds in playback (H-MOVPSTART, `docs/hle-gaps/4.8.md` 4.8.46): its view with its thumbnail and length, a file that is not the camera's refused, a file of another form, Play Movie up to the decoder's first operation, the decoder's register file (4.8.54), the decoder's header job and its main half's pictures on the lab's own stream, and Play Movie of two movies of the lab's own to their end, without and with sound, again in the same session and after a stop by MENU (S-VDEC, 4.8.56, 4.8.57); the control no-movpstart; with `--controls` the pause, the steps, the search, the volume and the stop by the keys, a quick turn of a dial, a 12 s movie at 4K, and the sound against the pictures (4.8.58); with `--edit` Movie Edit's still and trims, with the control no-movestart; with `--long` three minutes at 4K (4.8.59) | nothing for the units; the body's firmware |
| `node emu/test/test_h264.mjs` | also in `bin/test.mjs` and `bin/test-pure.mjs`: the coded intra picture of the lab's movie file, by the coder, S-VDEC, the independent reader and ffmpeg's recorded hashes (`docs/hle-gaps/4.8.md` 4.8.59) | nothing |
| `node emu/test/test_movrec.mjs [--tasks] [--native]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: MVR_ENC and MVR_MOVIE started and waiting, K-CFLUSH2, and TAKE's MOV_COMMAND at MVR_MAIN under `--mvr native` through two recordings with a file each (`docs/hle-gaps/4.3.md` 4.3.90, 4.3.112) | the body's firmware |
| `node emu/test/test_mvravm.mjs [--units]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the movie encoder's stand-in, and with `--mvr avm` two recordings whose files the firmware writes, read back by `refs/`, Play Movie of one and of a file of another size, and the power lever during a recording (`docs/hle-gaps/4.3.md` 4.3.115) | nothing for the units; the body's firmware |
| `node emu/test/test_moviemodes.mjs [--units\|--native\|--avm\|--lapse]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: high speed movies, S&Q, OM-Log, HLG and the view assist with `--mvr native` and `--mvr avm`, and Interval Shooting's time-lapse movie with `--mvr avm` and in a default session (`docs/hle-gaps/4.8.md` 4.8.62) | nothing for the units; the body's firmware |
| `node emu/test/test_soundmemo.mjs [memo\|play]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: a sound memo from playback to its .WAV on the card, one from the microphone jack, and one with `--speaker-drc on` (`docs/hle-gaps/4.5.md` 4.5.10), with H-RECSOUND and the SCA's copy (`docs/hle-gaps/4.5.md` 4.5.7); `play` the memo played back to its end and stopped, with the control without A-AUDIO-3 (4.5.8) | the body's firmware |
| `node emu/test/test_audioold.mjs [--units]` (`OM_EMU_MODEL=E134`, `E137`, `E139`, `E144` or `E148`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the older bodies' audio port and SCA, the AF beep and a sound memo with `--audio on`, and the default session without them (`docs/hle-gaps/4.5.md` 4.5.11) | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_soundic.mjs [--units]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the sound IC (S-WM8946, `docs/hle-gaps/4.5.md` 4.5.9): its reset table by rule, its resets, mute and volumes, the gains on the sound both ways, the equaliser's and the DRC's units (4.5.10); in a session the driver's own register read, the chip against the driver's shadow, and the power-on list's ends on core 2 | nothing for the units; the body's firmware |
| `node emu/test/test_shoeflash.mjs [units\|charge\|flash\|camera\|light\|follow\|sync\|forms]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a flash on the hot shoe (S-SHOEFLASH, `docs/hle-gaps/4.7.md` 4.7.66): its replies, the charge request over the empty shoe, a flash found, set, lit and lost, Exif Flash and the maker note's flash; the flash's light by distance and power, TTL at three distances, the shutter at the sync speed (4.7.68); the modes the camera sets, slow sync and second curtain, the two other light forms (4.7.74); controls | nothing for the units; the body's firmware |
| `node emu/test/test_stbunit.mjs [units\|session]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the strobe's trigger unit (S-STBUNIT, `docs/hle-gaps/4.7.md` 4.7.74) by itself and under the firmware's own driver; the control without IRQ 10 | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_battery.mjs [--units]` | the units also in `bin/test-pure.mjs`, all of it in `bin/test.mjs` (each body in a process of its own): the battery's sign, blink, warning and own power-off, and the USB power (`docs/hle-gaps/4.10.md` 4.10.19) | nothing for the units; the body's firmware |
| `node emu/test/test_heat.mjs [units,facts,levels,lock,sleep,comp,replay,ask,refusals]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the temperatures of the camera and its pack (`--heat`, `--pack-temp`, `docs/hle-gaps/4.7.md` 4.7.77): the mark, the message and the power-off, a movie that ends, the sleep, Live Composite, a replay | nothing for the units; the body's firmware |
| `node emu/test/test_powersave.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the timers of the sleep, the power-off and the dimming, on a pack and on a charger (4.7.77) | the body's firmware |
| `node emu/test/test_charge.mjs [facts,session,refusals]` (`OM_EMU_MODEL=E144` or `E148` for `session`) | also in `bin/test.mjs`: the charge that the main CPU does itself (4.7.77) | the body's firmware |
| `node emu/test/test_scpuold.mjs [--images \| --session]` (`OM_EMU_MODEL=E122` or `E144` for the session) | also in `bin/test.mjs`: the SCPU interface's events and alarms before the OM-1 (`docs/model-survey.md` finding 204): without firmware on each board's registers, the rules on the 19 images, S1 by the port and a 1 s alarm by its interrupt in a session; controls | nothing without an option; the firmware |
| `node emu/test/test_expose.mjs [--session] [--settings] [--result] [--meter] [--movie] [--spot] [--meter-old]` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs`: the exposure plan and the metering of a scene (S-EXPOSE, S-METER, `docs/hle-gaps/4.3.md` 4.3.88): `--movie` the grid of a movie and `--spot` the spot at the AF target on E143, E146 and E147 (4.3.95), `--meter-old` the older job on the 16 bodies before the OM-1 (`docs/model-survey.md` finding 201) | the body's firmware |
| `node emu/test/test_aeloop.mjs` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs`: the exposure as the light changes between inputs (S-AELOOP): the plan and the screen's figures, a still scene's cost, the AE lock under S1, the replay | the body's firmware |
| `node emu/test/test_aesmooth.mjs [live\|movie]` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs` on E143, E146 and E147: the exposure on its way to a new one by the firmware's filter (S-AESMOOTH, `docs/hle-gaps/4.3.md` 4.3.116), in the live view, a recording and its file; the AEL function; the replay | the body's firmware |
| `node emu/test/test_meterold.mjs` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs` on E144, E139, E130, E118 and E145: the metering modes on a chart, the spot at the AF target, S1's hold and a movie on the bodies before the OM-1 (S-METER, A-AELOCKOLD, `docs/model-survey.md` finding 222) | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_livepic.mjs` | also in `bin/test.mjs`: the picture of a release is its own scene (three presets, a touch release, the self-timer), its size by the image aspect, Trim and Aspect by keys, camapp 1's view of it (`docs/hle-gaps/4.3.md` 4.3.69); on another body the last alone | the body's firmware |
| `[OM_EMU_MODEL=E118\|...] node emu/test/test_playfile.mjs [--units] [--out DIR]` | also in `bin/test.mjs`: playback's picture without the native play module is its file: one of an earlier session and six copied onto the card, in INFO before PLAY's walk (its size) and in PLAY, against an independent decode, and shots with the camera rolled on the bodies with PER_ROTATE; `--out DIR` writes the frames (`docs/hle-gaps/4.8.md` 4.8.53) | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147\|E137\|E144\|E148\|E118] node emu/test/test_vsctrace.mjs [--units \| --session]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the VSC register-write trace: records, cores, filters, requests and `--vsc-trace` on a made-up image, with controls for a missed, a repeated and a wrongly credited store; in a session, against the MMIO trace and each core's own number | none for the units, the body's firmware for the session |
| `node emu/test/test_hilight.mjs [--units] [--session] [--evf] [--evf-live]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs` (the sessions on E143, E146 and E147, each in a process of its own): the highlight and shadow warning (`docs/hle-gaps/4.2.md` 4.2.10): the VSC unit's pixels against ones computed by hand, its blink and each register out of form (`--units`); the live view of a clipped chart, the playback detail view and a new frame at each step after it (`--session`); the detail view on the EVF (`--evf`); the live view's warning on the EVF (`--evf-live`, 4.2.22) | the body's firmware blocks |
| `node emu/test/test_hilight2.mjs [--units] [--session] [--evf]` (`OM_EMU_MODEL=E148`, `E139`, `E140`, `E142` or `E122`; E144 by default) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the same warning on VSC kinds 2 and 3 (A-HILIGHT-3, `docs/model-survey.md` finding 181): the unit's pixels by hand, the live view of a clipped chart and playback's detail view, steady on kind 3 | nothing for the units; the body's firmware |
| `node emu/test/test_evflevel2.mjs [--units] [--session]` (`OM_EMU_MODEL=E144`; E122 by default) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: an OSD plane's level below `0x100` on kinds 2 and 3 as its brightness (A-EVFLEVEL-2, finding 181), the menu on the EVF (mutant `menu-keeps-evf`) against the same planes at the full level, and MENU from the EVF to the monitor and back | nothing for the units; the body's firmware |
| `node emu/test/test_lvgnd.mjs [--units] [--session] [--evf] [--shot] [--scaled]` (`OM_EMU_MODEL=E146` or `E147` for the sessions) | also in `bin/test.mjs`: the plane C3D draws into against refs/, Live GND's screen on both panels, also after a picture, its line in the shown buffer, and that plane scaled (`docs/hle-gaps/4.2.md` 4.2.14, 4.2.19, 4.2.28) | nothing for the units; the body's firmware |
| `node emu/test/test_c3d.mjs [--draw] [--rules] [--session] [--wheel] [--profile-units] [--wheel-evf] [--profile] [--profile-evf] [--core-evf]` (`OM_EMU_MODEL=E146`, `E147`; `--wheel` on E143 and E147, `--profile` on E147, `--core-evf` on E137, E144 and E148) | also in `bin/test.mjs`, `--draw` and `--profile-units` in `bin/test-pure.mjs`: the pictures C3D asks the GPU for (`docs/hle-gaps/4.2.md` 4.2.19), its words and sprite tables by rule, its requests as the GUI sends them, Color Creator's marker at the dials' steps, Profile Select's places and markers, both also in the viewfinder (4.2.28) | nothing for `--draw` and `--profile-units`; the body's firmware |
| `node emu/test/test_evffields.mjs [--units] [--session]` (`OM_EMU_MODEL=E143`, `E146` or `E147`) | also in `bin/test.mjs`: the two-field scan against refs/, EVF Frame Rate High against Normal, and the setting changed while the EVF is on (4.2.14) | nothing for the units; the body's firmware |
| `node emu/test/test_evfselect.mjs [--units] [--session] [--colour] [--timer] [--timer-units] [--creator]` (`OM_EMU_MODEL=E125`, `E130`, `E140`, `E144`, ... for the session, E122 for `--colour`, E120 or E122 for `--timer`, E118 or E125 for `--creator`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the mode dial's selections in the EVF of the E144 family (`docs/hle-gaps/4.2.md` 4.2.17), C3D's commands; E122's colour lever in the EVF and the display's step timer on E120 and E122 (`docs/model-survey.md` finding 212); Color Creator's wheel (S-C3D) scaled in the viewfinder of E118 and E125 (4.2.28) | nothing for the units; the body's firmware |
| `node emu/test/test_modeeye.mjs` (`OM_EMU_MODEL=E118`, `E120`, `E122`, `E130` or `E140`) | also in `bin/test.mjs` (each body in a process of its own): LV and the eye right after a turn of the mode dial and on the ART selection, PLAY after an arrow in the finder, with controls (`docs/model-survey.md` finding 212) | the body's firmware |
| `node emu/test/test_peaking.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: peaking from the application's key to the outline in the composite, on both panels and an HDMI monitor (A-PEAK-1, `docs/hle-gaps/4.2.md` 4.2.16, 4.2.22); without the opt-in the composite is refused | the body's firmware |
| `node emu/test/test_peaking2.mjs [--units] [--rule] [--session] [--evf] [--control]` (`OM_EMU_MODEL=` another kind-2 body with the button, `E133` or `E125` say; E144 by default) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: peaking on VSC kind 2 (A-PEAK-2, S-LVPEAKING, `docs/hle-gaps/4.2.md` 4.2.22): the unit's pixels by hand, the requests' rule on every body, the key in the live view; controls: without the opt-in, and the mutant `no-lvpeaking` | nothing for the units; the body's firmware |
| `node emu/test/test_peaking3.mjs [--program] [--session] [--evf] [--control]` (`OM_EMU_MODEL=E118` or `E120`; E122 by default) | also in `bin/test.mjs`: peaking on VSC kind 3 (S-ENGPEAK, S-LVPEAKING, `docs/hle-gaps/4.2.md` 4.2.26): the lab's outline against the body's own program in the emulated image engine, and the key in the live view; controls: a threshold one lower, the mutant `no-lvpeaking` | the body's firmware and its `.BIN` |
| `node emu/test/test_afplane2.mjs [--units] [--session] [--evf] [--peaking]` (`OM_EMU_MODEL=E139`, `E134`, `E130`; E144 by default) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the AF frame's plane over the live view on VSC kind 2 under control camapp 3 (A-AFPLANE-2, 4.2.26); control: without the opt-in | nothing for the units; the body's firmware |
| `node emu/test/test_recview.mjs` (`OM_EMU_MODEL=E146` or `E147`; `--units`, `--session`, `--detail`) | also in `bin/test.mjs` (E146 and E147 each in a process of its own): with Rec View on, the picture shown is PLAY's view of the same file, stands still and gives way to the moving live view, on the TFT and the EVF; mirrored at the selfie position; with `--detail` playback's INFO at Detail (`docs/hle-gaps/4.3.md` 4.3.124); control: black without the fill (`docs/hle-gaps/4.1.md` 4.1.53) | nothing for the units, also in `bin/test-pure.mjs`; the body's firmware |
| `node emu/test/test_refusals.mjs [--units] [--session [CASE...]]` (`OM_EMU_MODEL`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: keys and settings where a session stopped or froze before (`docs/hle-gaps/4.3.md` 4.3.124): pictures without a card, the save modes with one card, the USB cable pulled out, LV on the ART and SCN screens; a control for each | nothing for the units; the body's firmware |
| `node emu/test/test_lensstandin.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: S-LENS on the native TAKE route (`OM_EMU_LENS=stand-in`) opens, shoots, plays back and opens the menu, its focus distance in the lens record, with the controls no-lensexec and no-lenslock (`docs/hle-gaps/4.4.md` 4.4.14) | the body's firmware |
| `node emu/test/test_caf.mjs [--session]` (`OM_EMU_MODEL=E148`, `E144` or `E139` for the session) | the units also in `bin/test-pure.mjs`, all of it in `bin/test.mjs`: continuous AF's hold-or-follow decision by the body's own code on a pretend subject (`docs/hle-gaps/4.4.md` 4.4.22): the five C-AF Sensitivity levels' times and thresholds, something crossing in front, another subject for good, a subject that walks; the control with a changed time in the image | nothing for the units; the main blocks of E148, E144 and E139 for the session |
| `node emu/test/test_fwmap.mjs` | the coverage option off and on, the static map's determinism and headline, the labels' keys, `run.mjs` under `OM_COVERAGE` (also in both suites above) | the E143 main block for the second half |
| `OM_EMU_MODEL=E147 OM_CADUCEUS=CHECKOUT node emu/test/test_looks.mjs [--units] [--session]` | a Caduceus film checked below the pixels (`analysis/caduceus-om3/README.md` 4.6): the LOOKS.BIN reader and its refusals and a film's expected values (pure, also in both suites above); with `--session` a caduceus-om3 release (`releases/$OM_CADUCEUS_RELEASE`, `v0.29` by default) as `--patch` on E147 through `host/session.mjs`, FILM 1, 2 and 3 picked in the Picture Mode list: COLOR 1's 18 settings by the settings getter and the hooked WB fine-tune and Sharpness reads (targets read from the patched image; both of the EXIF set's WB pairs, and a trace over S2 showing it reads keys 7401 and 7417, not 34041 and 38521) against the film's LOOKS.BIN record, the film's name in S2's ImageDescription, no poke; controls: the values before each pick, a film with its WB shift off. `bin/test.mjs` runs the session only when `OM_CADUCEUS` is set (about 20 s) | the E147 firmware and a caduceus-om3 checkout for `--session` |
| `OM_EMU_MODEL=E147 [OM_CADUCEUS=CHECKOUT] node emu/test/test_stillsetup.mjs [--session] [--grain] [--grain-detent] [--grain-after] [--caduceus]` | E147's still set-up (`docs/hle-gaps/4.3a.md` 4.3.12): `--session` shoots once at each creative-dial position and checks the request's format word and flags at the create's stage-table fill, the constructor taken (MONO, COLOR and ART the one for bit 19 or byte +8 1 with the second step's stub and CreateParam's extension; position 2 and CRT the still constructor), MM's retry never entered and each file written; `--grain` (with the whole NAND from the `.BIN` in `fw/` or `$OM_FW_DIR`, `nand: 'bin'`; the extract's build is in `--grain-detent` and `--grain-after`) sets the picture mode to Grainy Film through the firmware's settings write (E147 at ART; also on E143 and E146) and checks that S2 runs the stock texture build to its end (4 column requests on the pipeline block's texture program, S-PIPETEX, 2 band copies on the imgpro unit, which move their bytes, the object made ready and freed) and writes the picture, with the start's picture mode written back (no builder call) as the control (`docs/hle-gaps/4.3.md` 4.3.49); `--grain-detent`: Grainy Film by the camera's controls on the extract (`docs/hle-gaps/4.8.md` 4.8.43); `--caduceus` (needs `OM_CADUCEUS`) puts `releases/$OM_CADUCEUS_RELEASE` (`v0.29` by default) on as `--patch`, selects FILM 3 and checks that S2 at COLOR runs the release's `.hook_su` site and the stock set-up once each, their work-list hook's site and their set-up entry once each and the stock texture builder never (the shipped film has no Grain), with a decodable JPEG whose ImageDescription is the film's; then, in a second session whose `LOOKS.BIN` has FILM 3's Grain set to Med by the test, that the press stops at a breakpoint on the texture builder `0x504ac901`, reached from their code block after the work-list site and before the set-up with the still's resource manager and Grainy Film's key block, and that, let go (the whole NAND from the `.BIN`), the build succeeds, the stock set-up runs and S2's picture is FILM 3's (`docs/hle-gaps/4.3.md` 4.3.49; before, the build stopped the session at the pipeline unit's page `0x9c201000`); all four also in `npm test` | the body's firmware; its `.BIN` for `--grain` and `--caduceus`, and for the latter a caduceus-om3 checkout |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_takefills.mjs` | H-TAKEFILLS (`docs/hle-gaps/4.3a.md` 4.3.13) on E143, E146 or E147: one session, a picture without TAKE's fills and one with them, the shot's record read at S-EXIFPRM's end and compared byte for byte (110 halfwords differ on each body, the clock and dates the same); takepic, the lens fill and the third fill once each with S-AFMKNT once and the crop areas the full frame; on E143 the key is the shot counter under TAKE's context's timer word, +38190 the AE setting, the frame count 0 then 1, the lens flag's bit 12 and the focal length from the lens fill, the white-balance mode from the settings; and S-AFMKNT's control: takepic run natively without it reaches its AF maker-note fill's `calls (a1)` with the word TAKE_FOCUS sets still 0; also in `npm test` on the three bodies | the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_shotalloc.mjs` | H-SHOTALLOC over 20 consecutive pictures (`docs/hle-gaps/4.3a.md` 4.3.13) on E143, E146 or E147: before the first no entry of TAKE's shot table is in use; each picture's shot has its record and the buffers REC's sources look up, its entry is byte for byte the first picture's (the free gave the id and MM's handles back), the sources log no error and no entry stays in use; the 20 files are read back from the card with the firmware's header, the first and the last decoded; controls (X): without the free the entries pile up, without the allocation the sources log their refusals; by default (since 2026-12-14, 4.3.57) S-RAWTHUMB's thumbnail, REC_PREPRO's white-balance step natively with non-zero gains and the image library's parameter set natively with the status 0 (H-RECWB, 4.3.18), and with `--no-wb` (`OM_EMU_REC_WB=off`, the opt-out) none of them; also in `npm test` on the three bodies, by default and with `--no-wb` | the body's firmware |
| `node emu/test/test_raw.mjs [--units] [--form] [--session] [--play] [--edit] [--overlay] [--second]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: RAW and RAW + JPEG on the card of E143, E146 and E147 (`OM_EMU_MODEL`; `docs/hle-gaps/4.8.md` 4.8.36, 4.8.39): S-CIC's register file; a session's RAW, RAW + JPEG and JPEG pictures read back from the card: the .ORF's header, its strip decoded to S-RAWFRAME's frame (no live view; with it, `test_orfscene.mjs`), and the uncompressed file at the limit, its preview decoded; rec_ImgPro_Orf_Result's records as the code reads them; PLAY of a RAW picture from its preview, its RAW edit and an Image Overlay of two, to the JPEG on the card (4.8.60); with `--second` RAW + JPEG and RAW on the second slot alone (E143, E146) | nothing for the units; the body's firmware for the rest |
| `node emu/test/test_orfscene.mjs [units\|session]...` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the scene in a still's RAW file on E143, E146 and E147 (`OM_EMU_MODEL`; S-ORFSCENE, `docs/hle-gaps/4.3.md` 4.3.114): the .ORF read by `refs/orf.mjs` and developed 2 x 2 against the .JPG of the same shot, its black levels, gains and noise, half the exposure at 16:9 with the Digital Tele-converter, hot pixels; controls | nothing for the units; the body's firmware |
| `node emu/test/test_jpegfull.mjs [units\|rules\|session\|series\|kinds]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a picture's file with all its detail (`--jpeg full`, `docs/hle-gaps/4.3.md` 4.3.113) | nothing for the units; the bodies' blocks for `rules`; the body's firmware |
| `node emu/test/test_ciccodec.mjs [--file PATH...]` | also in `bin/test-pure.mjs` and `bin/test.mjs`: the RAW codec's stream (`docs/hle-gaps/4.3.md` 4.3.91): strips by hand, round trips, refusals; with `--file` a camera's own .ORF is decoded and encoded again to the same bytes | nothing; `--file` your own .ORF files |
| `node emu/test/test_recimage_old.mjs` (`OM_EMU_MODEL=E144` or another of the 16 before the OM-1) | also in `bin/test.mjs`: REC_IMAGE's own task on these bodies (`docs/model-survey.md` findings 177, 186 and 196), a plain shot and the ISO and WB brackets from the card | the body's firmware |
| `node emu/test/test_aspect_old.mjs [--form] [--session]` | also in `bin/test.mjs`, on E144, E130 and E118 (`OM_EMU_MODEL`; `docs/model-survey.md` finding 178): the recorded picture's size at each value of the aspect-ratio setting, read back from the card, and TAKE's copy of the setting as the code has it | the body's firmware |
| `node emu/test/test_raw_old.mjs [--form] [--session]` | also in `bin/test.mjs`, on E144, E130 and E118 (`OM_EMU_MODEL`; finding 178): RAW + JPEG records its .JPG and names the missing .ORF (S-NOORF), RAW alone is refused by name | the body's firmware |
| `node emu/test/test_cic_old.mjs [--units] [--form] [--run] [--path]` | also in `bin/test.mjs`, on the 16 bodies before the OM-1 (`OM_EMU_MODEL`; `docs/model-survey.md` finding 189), the units in `bin/test-pure.mjs`: the RAW codec's registers, its driver in the image, the driver's own start, handler and end on the unit; `--path` (E142) REC's RAW picture up to the image library's copy | nothing for `--units`; the body's firmware |
| `node emu/test/test_exif_old.mjs [--form] [--session]` | also in `bin/test.mjs`, on E144, E148, E139, E142, E130 and E118, the form on the other ten of the thirteen (`OM_EMU_MODEL`; findings 178 and 197): S-JPEGENC's points in rec_jpeg_make_image, and the Exif size and IFD1's thumbnail of two pictures against their own bytes | the body's firmware |
| `node emu/test/test_fwversion.mjs [--units] [--images] [--session]` | also in `bin/test.mjs`, the units in both suites: the firmware version (S-FWVERSION, `docs/hle-gaps/4.7.md` 4.7.58): the boot step's rule and the tail's check, every unpacked body against its `.BIN`, then a session's Exif Software and menu page | `unpacked/` and the `.BIN` files; a missing one is named as not run |
| `node emu/test/test_fwupdate.mjs [--units] [--images] [--session [CASE...]]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the camera's own firmware update from the card up to OK or NG (`docs/hle-gaps/4.7.md` 4.7.75): the names it offers; a cut, a blank, a damaged, an untouched and another body's file; a sub-CPU that refuses the connection. Every write is recorded and none is done | nothing for the units; the bodies' `.BIN` files |
| `node emu/test/test_isfault.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: no body IS fault after a shot (S-TAKEBC's command 23, 4.7.58); control bc23-native | the body's firmware |
| `node emu/test/test_bracket.mjs` | also in `bin/test.mjs`, on E143, E146 and E147: the WB and ISO brackets (`docs/hle-gaps/4.3.md` 4.3.70): a file a frame, each one's Exif ISO and WhiteBalanceBracket, playback, the remaining count; on E143 also RAW + JPEG and two cards | the body's firmware |
| `node emu/test/test_multiexp.mjs [units\|pair\|view\|alone\|burst\|overlay\|menu\|control]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: Multiple Exposure (`docs/hle-gaps/4.3.md` 4.3.80): no file after the first frame, one after the last, its picture from REC's sum of the two Bayer buffers (4.3.89), the rec view of both, the same in SH1 and silent Sequential, the overlay on the live view, the menu's ART BKT (4.3.109), and Overlay with a RAW file to its picture (4.8.60); the mode off as the control | nothing for the units; the body's firmware |
| `node emu/test/test_highres.mjs [units\|rules\|session\|tripod\|drive\|raw\|file]...` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: High Res Shot: handheld at the camera's own quality, RAW + JPEG, to one picture (`docs/hle-gaps/4.3.md` 4.3.75, 4.3.85, 4.3.104), and on a tripod its eight frames, RAW alone's one .ORI (4.3.118), the sensor's shifts from the firmware itself with the IS controller's model (`drive`), at a JPEG quality one file with the lab's composition (4.3.97) and detail finer than a pixel (4.3.102), and at RAW + JPEG (`raw`) the .JPG, .ORF and .ORI, both strips decoded (4.3.103); controls | nothing for the units; the body's firmware |
| `node emu/test/test_hireshand.mjs [units\|rules\|file\|moves\|align\|stack]...` (`OM_EMU_MODEL=E146` or `E147` for all but `units` and `rules`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the handheld High Res Shot's merge and its JPEG (S-HANDCOMP, `docs/hle-gaps/4.3.md` 4.3.104), and with `moves` what the body IS controller is told between its frames (`docs/hle-gaps/4.7.md` 4.7.73); with `align` the frames' alignment, with `stack` one beside a focus stack in one session (4.3.123); controls | nothing for the units; the 19 bodies' blocks for the rules; the body's firmware |
| `node emu/test/test_homography.mjs` | also in both suites: the alignment of a handheld High Res Shot's frames as a function (S-HHHR), the block search and the luma in front of it (`docs/hle-gaps/4.3.md` 4.3.123) | nothing |
| `node emu/test/test_hiresraw.mjs [units\|files [CASE...]]` (`OM_EMU_MODEL=E146` or `E147` for `files`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: High Res Shot's other RAW files (`docs/hle-gaps/4.3.md` 4.3.118): handheld at RAW + JPEG, RAW alone, 14 bits (A-RAWFRAME-2), the second slot and both slots, each card read back; controls | nothing for the units; the body's firmware |
| `node emu/test/test_imgraw.mjs` | also in both suites above: the pipeline block's raw programs (`docs/hle-gaps/4.3.md` 4.3.89, 4.3.108): a Bayer frame levelled, two added into one place or two, one less its dark frame, by hand on a small image; a gain of 4096 for 1.0 as the control | nothing |
| `node emu/test/test_artbkt.mjs [units\|bracket\|silent\|raw\|control]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the ART bracket (4.3.80): one request of Mode 4106, a file a mode, in silent Sequential for each frame, one .ORF beside the first at RAW + JPEG (4.3.109); the bracket off as the control | nothing for the units; the body's firmware |
| `node emu/test/test_dspeng.mjs [--units] [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the image engine's AF job at S2 of a sequential and an AE bracket on E143, E146 and E147 (`docs/hle-gaps/4.6.md` 4.6.26): S-DSPENG's register file; the request, its end through the firmware's handler and callbacks, a picture a frame; controls | nothing for the units; the body's firmware |
| `node emu/test/test_livend.mjs [units\|rules\|session\|steps\|controls]...` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: Live ND's still on E143, E146 and E147, one file of its frames' mean (S-NDSUM, `docs/hle-gaps/4.3.md` 4.3.100), its frames the driver's period apart (4.3.101) | nothing for the units; the body's firmware |
| `node emu/test/test_ndlive.mjs [units\|rules\|session\|control]...` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: Live ND's LV Simulation on E143, E146 and E147, a moving live view blurred by the number of frames EXP asks for (A-NDLV-1, `docs/hle-gaps/4.2.md` 4.2.20) | nothing for the units; the body's firmware |
| `node emu/test/test_livegnd.mjs [units\|rules\|session\|controls]...` (`OM_EMU_MODEL=E146` or `E147` for the last two) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: Live GND's still, the filter measured in its files (S-GNDSUM, `docs/hle-gaps/4.3.md` 4.3.106) | nothing for the units; the body's firmware |
| `node emu/test/test_livecomp.mjs [units\|rules\|comp\|still\|steps\|time]...` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: LIVE COMP's trail in one file and its count on the screen, a still scene as bright as one exposure, its frame times off the half seconds, LIVE TIME read out by half presses and the light of all its readouts, on E143, E146 and E147 (S-LIVECOMP, S-LIVEEXP, `docs/hle-gaps/4.3.md` 4.3.107, 4.3.119) | nothing for the units; the body's firmware |
| `node emu/test/test_darkframe.mjs [units\|rule\|still\|nd\|modes\|tripod\|gain\|routes\|control]...` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: Noise Reduction's dark frame on E143, E146 and E147, a still's of 8 s, Live ND's and a High Res Shot's on a tripod, the shots after an ART bracket's and a multiple exposure's, the hot pixels it takes off (A-HOTPIX-1, A-IMGRAW-2, `docs/hle-gaps/4.3.md` 4.3.108), and the gain below ISO 200 and what decides on it (4.3.120) | nothing for the units; the body's firmware |
| `node emu/test/test_scenelight.mjs [units\|rule\|auto\|touch\|control\|routes\|stale]...` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: auto and one-touch white balance under a light with a colour (S-SCENEWB, H-IMGPRECON, `docs/hle-gaps/4.3.md` 4.3.117), and the cast of merges, series and High Res Shots | nothing for the units; the body's firmware |
| `node emu/test/test_livewb.mjs [rule\|live\|sleep\|modes\|movie\|controls\|old\|oldsleep]...` (`OM_EMU_MODEL=E146`, `E147`, `E137`, `E144` or `E148`) | also in `bin/test.mjs`: the live view's and a movie's white balance under a light with a colour (S-WBFRAME, S-WBMOVOLD, `docs/hle-gaps/4.3.md` 4.3.125) | the body's firmware |
| `node emu/test/test_evidence.mjs [units\|settings\|session] [--file PATH...]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the numbers of an owner's files (`docs/owner-evidence.md`): what `bin/evidence.mjs` reads, against pictures whose settings are known; `--file` prints those of a file | nothing for the units; the body's firmware |
| `node emu/test/test_ownerfiles.mjs [--pair ...\|--edit ...\|--levels\|--turned DIR]` | the units also in `bin/test.mjs` and `bin/test-pure.mjs`: the comparisons for the pictures a camera owner sends (`docs/owner-evidence.md`) | nothing |
| `node emu/test/test_lvbank.mjs` (`OM_EMU_MODEL=E146`, `E147`, `E134`, `E144` or `E148`) | also in `bin/test.mjs`: the live view's element of the memory manager's bank through a picture and the menu (`docs/hle-gaps/4.3.md` 4.3.96), with its control | the body's firmware |
| `node emu/test/test_seqframes.mjs [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: a held mechanical sequential, the AE bracket, a short press, S2 up while the first or the third frame is taken, and a single shot, each with one record request a file and every shot freed (`docs/hle-gaps/4.6.md` 4.6.29); controls (E143), one for each part of S-THRFRAME, one for the event's order and `posts-overtake` | the body's firmware |
| `node emu/test/test_thrframes.mjs [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the through image's frames (`--lv-frames on`, S-THRSRC, `docs/hle-gaps/4.2.md` 4.2.18, 4.2.21) through TAKE's frame sequencer: the live view and PLAY, the change to Movie and a recording, a power-on in movie mode, dropped frames, with every entry and context free after a stop, and LAF's chase cycle on the rider; the EMS1 init's rule and five controls on E143 | the body's firmware |
| `node emu/test/test_takemov.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: with `--lv-frames on` and `--mvr native` a recording's frames come from TAKE_MOV (`docs/hle-gaps/4.2.md` 4.2.23): recordings at three sizes and rates, as many frames as each is long, the movie module's own count and time code, the files, and the way back to P; E147's REC at P; the size code 3 refused; controls: `--lv-frames off`, no stop inside a slice | the body's firmware |
| `node emu/test/test_trackframe.mjs [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the tracking frame of C-AF + TR (`--lv-frames on`, S-TRCRESULT, S-EMSMOTION, S-LVLOCKON, `docs/hle-gaps/4.4.md` 4.4.23): LAF follows the riding subject and DISP_FRAME draws its frame on it, three controls on E143 | nothing for the units; the body's firmware |
| `node emu/test/test_afsubject.mjs [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: S1 on a detected subject off the centre (`docs/hle-gaps/4.4.md` 4.4.24): the AF library's area, the green frame and the lens on it, with the target beside it, detection off, the mutant subject-noaim and `--lv-frames off` as controls | the body's firmware |
| `node emu/test/test_fcsnative.mjs [--units]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: C-AF in the camera's own task (`--af native`, `docs/hle-gaps/4.4.md` 4.4.25): S1, a subject that moves with S1 held, a picture, a grey card, five controls | nothing for the units; the body's firmware |
| `node emu/test/test_silentseq.mjs [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: silent Sequential, also in the Player's own 50 ms turns, and Pro Capture (39) chosen by the Drive button or the menu, each picture its own shot's, and refused by name when only written (4.6.29); control: no through frame shown | the body's firmware |
| `node emu/test/test_relseq.mjs [--units] [--recview] [--selftimer] [--bulb] [--touch]` (`OM_EMU_MODEL=E144`, `E130` or `E118`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: S-RELSEQ's release by the camera's settings under control camapp 1 (`docs/hle-gaps/4.3.md` 4.3.83), a multiple exposure with an ART bracket it refuses by name, and, with `--touch`, a release by a tap | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=CODE] node emu/test/test_selftimer.mjs` | also in `bin/test.mjs` on E143, E146 and E147: after each self timer PLAY opens and the next shot and a touch release have their files (`docs/hle-gaps/4.3.md` 4.3.111) | the body's firmware |
| `node emu/test/test_liveshot.mjs [--units] [--time] [--comp] [--rule]` (`OM_EMU_MODEL=E144`, `E130`, `E118` or `E145`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: LIVE TIME and LIVE COMP under control camapp 1 (`docs/model-survey.md` findings 208 and 217): the running time and the growing picture on the screen, one file with the time it was open and the light of its readouts, the bulb limit, LIVE COMP's preparation, its trail in one file and no file with one frame, PLAY ignored in it, the ExposureTime on E143 with `--camapp 1`; controls: the mutants `no-livetime`, `no-liveupdate`, `livecomp-last`, `comp-menu`, `comp-prepare`, `comp-setting`, `live-phase` and `no-heldtime`, a changed byte in the rules' forms | nothing for the units; the body's firmware |
| `node emu/test/test_seq_old.mjs [--units]` (`OM_EMU_MODEL=E144`, or another body of control camapp 1) | also in `bin/test.mjs`: the sequential drive's and the AE bracket's pictures under camapp 1, on E130, E133, E140 and E142 AE Bracketing at the dial's AP by the camera's keys, and the speed settings against the body's own names (`docs/model-survey.md` finding 185) | nothing for the units; the body's firmware |
| `node emu/test/test_procapold.mjs [--units]` (`OM_EMU_MODEL=E139`, or another older body with Pro Capture) | also in `bin/test.mjs`: Pro Capture under camapp 1, the frames kept from before S2 and those after it, and High Res Shot's stops, handheld and under camapp 3, on E139 and E148 (`docs/model-survey.md` finding 209) | nothing for the units; the body's firmware |
| `node emu/test/test_hdrbkt_old.mjs [--units]` (`OM_EMU_MODEL=E144`, `E148`, `E118` or `E130`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: HDR bracketing before the OM-1 (`docs/model-survey.md` finding 207): 3, 5 and 7 files for one press, each at its own exposure | nothing for the units; the body's firmware |
| `node emu/test/test_several_old.mjs [--units]` (`OM_EMU_MODEL=E144`, `E148`, `E118`, `E130` or `E145`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: HDR1, HDR2, a multiple exposure and the ART bracket before the OM-1 (`docs/model-survey.md` finding 219), under control camapp 1 and 3: one file of four frames, one of two, a file a picture mode | nothing for the units; the body's firmware |
| `node emu/test/test_hiresold.mjs [units\|rules\|session\|cases]...` (`OM_EMU_MODEL=E139`, `E144`, `E148` or `E134`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: High Res Shot on a tripod before the OM-1 (`docs/model-survey.md` finding 218): eight frames, one .JPG of the body's own High Res size, a picture and PLAY after it, brackets beside it, the handheld form refused by name; control: the mutant `hires-noshift` | nothing for the units; the bodies' blocks for the rules; the body's firmware |
| `node emu/test/test_focusbkt_old.mjs [--units]` (`OM_EMU_MODEL=E144` or `E148`; `E139`, `E134`, `E125`, `E137`, `E140` or `E142` with `OM_EMU_LENS=native`) | the same for Focus BKT: a file a shot, each focused one step farther; with S-LENS it stops by name (`docs/model-survey.md` finding 220) | nothing for the units; the body's firmware |
| `node emu/test/test_oldgates.mjs` (`OM_EMU_MODEL=E144`, `E148` or `E139`) | also in `bin/test.mjs`: control camapp 3 on the older bodies (`docs/model-survey.md` finding 188): S1 to phase 103, the take API's `0x20`, S-TAKEPIC's picture; controls: each gate shut, camapp 1 | the body's firmware |
| `node emu/test/test_takeold.mjs [--forms]` (`OM_EMU_MODEL=` a body before the OM-1) | also in `bin/test.mjs`: TAKE's protocol before the OM-1 under control camapp 3 (`docs/model-survey.md` findings 192, 198, 210, 215 and 216): six shots in one session, each back in the standby and without S-RELSEQ, then MENU, S1 in S-AF (E134's with MODE_LOCK_SAF at 2 and at 0, finding 200), the rec view, the 2 s and the 12 s self timer's one picture each, the custom one's three (E118's, E120's and E122's refused by name at its start setting), S-HISTWAIT in use on E148 alone; on the E118 family also PLAY with the same keys under camapp 1 and 3 (INFO, the enlarged view, three deletions, Protect), with the controls play-component and erase-twice; its controls, there also without S-IMGLIB and, on E120, without S-USTART5; `--forms` the rules on the 19 images | the body's firmware; `--forms` that of the bodies on disk |
| `node emu/test/test_takeseries.mjs [--units]` (`OM_EMU_MODEL=` a body before the OM-1) | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: S-TAKEPIC's series, AE bracket and BULB before the OM-1 under control camapp 3 (`docs/model-survey.md` findings 199, 210, 214 and 216): a file a frame at the speed setting's rate, with either shutter, `0x1a80` for each request not taken, one take-complete a release and the standby after it, the bracket's three exposures (set by the settings alone, in a sequential drive refused by name on E130, E133, E140, E142, E145, E129 and E132; on E130, E133, E140 and E142 also one MODE_AUTOBKT keeps from before; AP's in one press, held or short), BULB's time held, a single picture after each, LIVE COMP's stop by name; the units also Pro Capture's kept frames, LIVE TIME and LIVE COMP; controls: the application's stop not taken, no reply to the requests not taken, the bracket's properties not written, TAKE's exposure events not posted | the body's firmware; `--units` none |
| `node emu/test/test_takelive.mjs` (`OM_EMU_MODEL=E144`, `E148`, `E139`, `E137`, `E130` or `E145`) | also in `bin/test.mjs`: Pro Capture, LIVE TIME and LIVE COMP under control camapp 3 before the OM-1 (`docs/model-survey.md` finding 214): the files from before S2, every shot given back, a series by the touch shutter, the card taken out with S1 held, the running time on the screen, the dark frame, one file with the time it was open, the state after it, LIVE COMP's preparation and its stop after the first frame; controls: no frame from before S2, no file at a tap, the stop at the card's removal, no running time, no event for these take-readies | the body's firmware |
| `node emu/test/test_takebkt.mjs` (`OM_EMU_MODEL=` one of the 13 bodies outside the E118 family; E144 by default) | also in `bin/test.mjs`: the WB and ISO brackets under control camapp 3 before the OM-1 (`docs/model-survey.md` finding 215): one release, three files with their own white balance or ISO, a single picture and PLAY after them; control: without REC_IMAGE's task the ISO bracket stops by name | the body's firmware |
| `node emu/test/test_halfaf.mjs` (`OM_EMU_MODEL=E134`, or any body but E143, E146 and E147) | also in `bin/test.mjs` for E134, E139, E145 and E148: whether S1 runs an AF under control camapp 1 (`docs/model-survey.md` finding 200): the blank store's settings that decide, S-RELSEQ's START_FOCUS and END_FOCUS at S1 in S-AF, with the deciding setting turned and back, in C-AF and in MF; the control takes the fact `half_af` away | the body's firmware |
| `node emu/test/test_touchshot.mjs [--units] [--session] [--scene]` (`OM_EMU_MODEL=E144`, `E134` or `E118`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the touch shutter under control camapp 1 (`docs/hle-gaps/4.3.md` 4.3.84): a tap inside the area the firmware gives takes one picture, one in the corner, with touch off or in playback none; with `--scene` its picture is the scene's, as S2's is; controls no-movarea and touch-no-view | nothing for the units; the body's firmware |
| `node emu/test/test_firstshot.mjs [--units] [--session]` (`OM_EMU_MODEL=E129`; E145 by default) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the first shot of a session on the TGs in each order of keys (H-DEFERHOLD, `docs/model-survey.md` finding 179); control: the mutant no-deferhold | nothing for the units; the body's firmware |
| `node emu/test/test_movieid.mjs [counter\|mark [no-moviestart]\|timecode [no-movtimecode]]` (`OM_EMU_MODEL=...`) | also in `bin/test.mjs`: the function id REC starts on the body's build, the recording's seconds, the start's mark on E139, E145 and E129 (finding 179), and the time code on the older bodies that have one (finding 203) | the body's firmware |
| `node emu/test/test_mdetmk2.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: subject detection on the two bodies, MDET on core 3 (`docs/hle-gaps/4.6.md` 4.6.31, 4.6.37) | the body's firmware |
| `node emu/test/test_dmlnet.mjs [--units\|--net\|--photo]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the subject network (`--dml`) on drawings and on a picture of the user's own (`docs/hle-gaps/4.6.md` 4.6.42) | nothing for the units; the body's NAND blocks |
| `node emu/test/test_subjweb.mjs [--units \| --worker \| --browser] [--png DIR]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: subject detection by the network in the browser player: the learning data kept beside the firmware, a store cut at each file, no room, another tab, bytes of another body; the Worker's refusal on E118; in Chrome on E143 a bird in the user's own picture found from the `.BIN`, from a cache from before after the page asked for the `.BIN`, and the control without the data |
| `node emu/test/test_mdetmovie.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: subject detection at Movie (`docs/hle-gaps/4.6.md` 4.6.42) | the body's firmware |
| `node emu/test/test_learndata.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, its units in `bin/test-pure.mjs`: MDET's learning data on the bus at each kind by its sha256 (`docs/hle-gaps/4.3.md` 4.3.99) | the body's `.BIN` or its unpacked `blk05a00000` |
| `node emu/test/test_face.mjs [--units] [--case NAME]` (`OM_EMU_MODEL=E146` or `E147`: faceBody) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: CPU 3's face detector tasks natively on E143, their engines at their registers, someone in the scene found, framed and focused on, with its controls (H-CPU3FACE, S-FACEDICT, S-TAKEFACE, S-FACEENG, `docs/hle-gaps/4.6.md` 4.6.30, 4.6.37) | nothing for the units; the firmware |
| `node emu/test/test_afnative.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the AF's result and end at a half press through the AF library, in focus and not (`docs/hle-gaps/4.4.md` 4.4.19), the library's own uploads of the AF frame, and the distance the lens reports; its controls | the body's firmware |
| `node emu/test/test_afinfo.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: the AF maker-note fill natively (`docs/hle-gaps/4.3.md` 4.3.94): the AF point, the result and the AF mode in the shot's record and in the file, in S-AF, C-AF and MF; its control, the fill answered as before | the body's firmware |
| `node emu/test/test_exiftie.mjs [--units] [--session] [--list]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`: every tag of a picture's file against the shot's record by the body's own tag lists (`docs/hle-gaps/4.3.md` 4.3.98), and how many tags each list has from the template, stored and changed; its control, one offset moved in six lists | the body's firmware |
| `node emu/test/test_exifold.mjs [--units] [--session] [--points]` (`OM_EMU_MODEL=` any older body) | also in `bin/test.mjs`: the tag lists of the 16 bodies before the OM-1 and TAKE's fills by rule; a picture's file against the shot's record, and the fields those fills give; a picture at each metering mode and one after the focus point was moved, and the fills at every value of every setting (`docs/model-survey.md` findings 211 and 221); Flash and the flash mode at every value of its setting (`docs/hle-gaps/4.7.md` 4.7.74). `test_storage.mjs --session` reads its own file the same way | the body's firmware; `--units` all of them |
| `node emu/test/test_position.mjs [--units] [--session]` (`OM_EMU_MODEL=E146`, `E147`, `E144`, `E148` or `E145`) | also in `bin/test.mjs`, the packet's units in `bin/test-pure.mjs`: a phone's position in a picture's GPS IFD, the satellite sign, and the roll and pitch of the tilt input in the maker note (`docs/hle-gaps/4.3.md` 4.3.98) | nothing for the packet; the body's firmware |
| `node emu/test/test_afmodes.mjs [units\|session]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the starry sky AF and C-AF chosen in the Super Control Panel, a half press and pictures at both (`docs/hle-gaps/4.4.md` 4.4.19); controls: the starry sky AF's area not served, the mutant caf-noend | nothing for the units; the body's firmware |
| `OM_EMU_MODEL=E118 node emu/test/test_iauto.mjs [units\|session]` (E118, E120 or E122) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: iAUTO's exposure plan is P's, with the start scene's program, and S2 a picture with its exposure (`docs/hle-gaps/4.3.md` 4.3.88); the control no-scenestart | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_usbselect.mjs [control\|host\|dps\|exit\|units\|screen\|evf\|playoff]...` | the units also in `bin/test-pure.mjs`, all of it in `bin/test.mjs` (E146 and E147 each in a process of its own, `screen playoff`): the USB select screen with a USB host behind the cable, a plug with the eye at the finder among it and a plug with the play module off on a card without a picture (`docs/hle-gaps/4.10.md` 4.10.5, 4.10.6) | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_usbdev.mjs [units\|start\|nohost\|cable]` | the units also in `bin/test-pure.mjs`, all of it in `bin/test.mjs` (E146 and E147 each in a process of its own, `start nohost`): the USB device side behind `--usb host`, up to the wait for a host and its end (`docs/hle-gaps/4.10.md` 4.10.8) | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_ptphost.mjs [units\|session\|nocamc]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a scripted PTP host behind `--usb host` in RAW/Control (S-PTPHOST, `docs/hle-gaps/4.10.md` 4.10.11): DeviceInfo, OpenSession, unknown operations, the unplug; the shooting control and the release (E143, E146) and the live view's buffer (E143), with the control without TPC_CAMC | nothing for the units; the body's firmware |
| `[OM_EMU_MODEL=E146] node emu/test/test_tether.mjs [units\|rules\|session\|control\|press]...` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: pictures taken by a computer (`docs/hle-gaps/4.10.md` 4.10.13): ObjectAdded and the file, the JPEG of C101 and 9485; controls without TPC_CAMC_FADD and without the JPEG (E143); 9481's press states (E146) | nothing for the units; the bodies' firmware |
| `[OM_EMU_MODEL=E146] node emu/test/test_tetherqueue.mjs [units\|card\|queue\|burst\|bracket\|slot2\|raw\|full\|gone]...` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: more than one picture for the PC (`docs/hle-gaps/4.10.md` 4.10.16): three in turn with Rec View on, three presses, a sequential, an AE bracket and RAW + JPEG that wait in REC_FILE's queue; the card taken out and a new connection; with `slot2` the save slot 2 (`docs/hle-gaps/4.3.md` 4.3.124); the control `full`, a sequential that runs out of image buffers (E143) | nothing for the units; the bodies' firmware |
| `[OM_EMU_MODEL=E146\|E147] node emu/test/test_ptppicture.mjs [units\|rules\|pc\|cancel\|none\|both\|multi\|card]...` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a picture and the live view for the PC under its shooting control (S-RECREQ, S-HOSTVIEW, `docs/hle-gaps/4.10.md` 4.10.14): 9484's sizes, D0DC = 1 with 9493, with 9494 and no card, and with no answer for 60 s, D0DC = 3 with C102 and its moment, a Multiple Exposure with D0DC = 1; the control `pcrec-card`; `rules` alone on E147 | nothing for the units; the body's firmware |
| `node emu/test/test_wifistuck.mjs` (`OM_EMU_MODEL=E146`, `E147`, `E148`, `E144`, `E145`, `E142`, `E140`, `E139` or `E137`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the menu's wireless rows without a radio (S-WIFIMNGR, `docs/hle-gaps/4.10.md` 4.10.7): Start Pairing ends by itself, Device Connection's setup shows its QR code until MENU (4.10.17), and the lever's off one second into a pairing; the control `no-wifimngr` stays in the black screen; the eye sensor during the pairing is not taken, by name (E143, E146, E147, E144 and E148; control `pairing-unchecked`); under S-TRAACK (4.10.12) the pairing's end, the application's Bluetooth state, a second pairing and the control on E148, E144 and E145, and on all of them the setup's page, its code read back | the body's firmware |
| `node emu/test/test_wifimgr.mjs` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the wireless manager natively (`--wifi native`, `docs/hle-gaps/4.10.md` 4.10.15): Start Pairing from the A53's start to its stop, twice, the lever's off in it, Device Connection's page with its QR code read from the picture (4.10.18), twice; the controls withhold the A53's start-complete (the 10 s restart), the permit and wlan0 | the body's firmware |
| `node emu/test/test_wifipeer.mjs [NAME ...]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a station on the camera's Wi-Fi (`docs/hle-gaps/4.10.md` 4.10.20): the join, requests in playback and in rec, each take mode, a movie, the live view's stream, the image list and a thumbnail against the card, the power's end; the controls swallow the tasks' sends, hold back port 2, and send an unknown name | nothing for the units; the body's firmware |
| `node emu/test/test_blepeer.mjs [NAME ...]` (`OM_EMU_MODEL=E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a wireless shutter release and a phone of the lab's on the camera's Bluetooth (`--ble`, `docs/hle-gaps/4.10.md` 4.10.21): the pairing, the button's pictures and movie, the bond over a restart, the phone's positions and its wish for the access point, the sleeping camera woken by the remote; the controls withhold the permit, the link's record, the order of the bond and E147's version | nothing for the units; the body's firmware |
| `node emu/test/test_imgpro11.mjs [--session]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the image library's unit 11 at `0x9c400000` (S-IMGPRO11, H-WINDOW; `docs/hle-gaps/4.3.md` 4.3.20) and unit 12 at `0x9c480000` with the pipeline block's still mode (S-IMGPRO12, S-PIPESTILL; 4.3.23): unit 11's register file on a bare machine in the driver's order (the start pair, the end after A-IMGPRO11-1's 1 ms with no memory written, IRQ 296, the refusals), unit 12's likewise (949 words, IRQ 297), the computed stream past its limit (A-IMGDEV-5, 4.3.122) and the still mode's pages, read-backs, kept go and refusals; with `--session` the go's window code found on E143, E146 and E147 (with two controls), the firmware's own driver natively on the model after a picture (start, go through H-WINDOW, IRQ 296's handler, end), and the run's probe under `OM_EMU_REC_WB=run`, which runs the still's three requests to their ends (unit 11, the still program, unit 12, the measure and the encodes; S-STILLMEAS, S-STILLENC, 4.3.92) and compares the card's file with that of `OM_EMU_REC_WB=on`; the resizers' program copy read on E143, E146 and E147; with `OM_EMU_MODEL=E146` / `E147` `--session` runs the run's probe on that body instead (4.3.25, 4.3.126: unit 11 once, in REC_RAWNR, the still program with one kept go, unit 12, the same end); also in `npm test` | E143's firmware (`--session`); E146's and E147's main blocks; E146's or E147's firmware (`--session` on that body) |
| `node emu/test/test_imgdev.mjs [units\|chain\|session\|direct\|shots\|scenes]...` (`OM_EMU_MODEL=E146` or `E147` with `session` and `direct`) | also in `bin/test.mjs`, the units and `chain` in `bin/test-pure.mjs`: a still computed from its Bayer frame (`OM_EMU_REC_WB=develop`, S-IMGDEV, `docs/hle-gaps/4.3.md` 4.3.122), and with `direct` the form without unit 11 (4.3.126); `OM_KEEP=FOLDER` keeps the pictures | nothing for the units and `chain`; the body's firmware |
| `node emu/test/test_imgdevold.mjs [units\|session\|after]` (`OM_EMU_MODEL=E144`, `E139`, `E130`, `E148`, `E129` or `E145`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: a still computed from its Bayer frame on the older pipeline block (S-IMGDEV, `docs/model-survey.md` finding 224), and playback, MENU and shots after it | nothing for the units; the body's firmware |
| `node emu/test/test_imgkinds.mjs` | also in `bin/test.mjs`: the image library's requests by kind (`--image-requests`, `docs/hle-gaps/4.3.md` 4.3.121): the table of kinds on each body, made-up requests read, RAW noise reduction on a small frame, a session's requests in its records | the bodies' main blocks; the body's firmware for `session` |
| `node emu/test/test_ndsp.mjs [units\|programs\|jobs\|session]...` (`OM_EMU_MODEL=E143`, `E146` or `E147`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the image engine's DSP core on made-up bundles, its programs on made-up frames, and `--dsp model` in sessions (`docs/hle-gaps/4.6.md` 4.6.41) | nothing for the units; the body's firmware |
| `node emu/test/test_dspjobs.mjs [small\|hires\|hand\|place]...` (`OM_EMU_MODEL=E143`, `E146` or `E147`) | also in `bin/test.mjs`: the DSP's jobs 8 and 10 to 16 as functions, byte for byte against the user's own programs on the interpreter (`docs/hle-gaps/4.6.md` 4.6.43) | the body's firmware |
| `node emu/test/test_focusdsp.mjs [unit\|programs]` (`OM_EMU_MODEL=E143`, `E146` or `E147`) | also in `bin/test.mjs`, the unit in `bin/test-pure.mjs`: Focus Stacking's arithmetic, the DSP's jobs 3 to 7 as functions, the block search and the scale; with `programs` against the user's own programs (`docs/hle-gaps/4.3.md` 4.3.123) | nothing for the unit; the body's firmware |
| `node emu/test/test_imgpro.mjs [--images]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the imgpro unit's two layouts on a bare machine; with `--images` the unit's base, offsets and IRQ in the unpacked firmware | nothing for the units; the firmware of the bodies on disk |
| `node emu/test/test_imgpipeold.mjs [--units] [--session]` | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the older boards' pipeline block (S-IMGPIPEOLD, `docs/model-survey.md` findings 193 and 213), its nine programs, its turns, parts, 4:2:0 and odd sizes, and its refusals, and the 13 bodies' own library decoding on it (`OM_EMU_MODEL`) | nothing for the units; the body's firmware |
| `node emu/test/test_pipeform.mjs [units\|packers\|print]` (`OM_EMU_MODEL=E144`, `E139`, `E130` or `E118`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the pipeline's three register forms and the route their words describe (`docs/model-survey.md` finding 224) | nothing for the units; the body's firmware |
| `node emu/test/test_imgencold.mjs`, `node emu/test/test_imgcolold.mjs` | also in both suites: the older block's encode (S-IMGENCOLD) and its colour program, in the words E144's driver writes (`docs/model-survey.md` finding 223) | nothing |
| `node emu/test/test_playcam3.mjs [--main\|--photos\|--eye]` (`OM_EMU_MODEL=` one of the 13 bodies of the E144 family's boards) | also in `bin/test.mjs` (E144, E139 and E145): playback under control camapp 3 before the OM-1 (`docs/model-survey.md` finding 213): the picture on the display against the file decoded apart, the index view, MENU, Erase and a shot after them; shots held turned, files of other kinds, INFO's histograms; the eye at the finder and away in playback (`--eye`, the eight bodies with an EVF whose display switch runs there); controls without the play module, without H-REQEND, with a 4:4:4 file and without the rule for the application's own end of playback | the body's firmware |
| `node emu/test/test_playfuncs.mjs [--funcs\|--reset\|--slide]` (`OM_EMU_MODEL=` one of the same 13 bodies) | also in `bin/test.mjs` (five bodies): what playback does with a picture before the OM-1: the wizard's functions, Reset Protect, the slideshow, each request to the play module and the card afterwards (`docs/model-survey.md` finding 223) | the body's firmware |
| `node emu/test/test_playedit3.mjs [--resize\|--ring\|--cut\|--colour\|--large\|--second]` (the same) | also in `bin/test.mjs` (four bodies): JPEG Edit's saves there, from the keys to the new file (finding 223) | the body's firmware |
| `node emu/test/test_tgsensors.mjs [--session]` (`OM_EMU_MODEL=E145`, `E129` or `E132`) | also in `bin/test.mjs`, the units in `bin/test-pure.mjs`: the TG bodies' pressure, compass and accelerometer chips (`docs/model-survey.md` finding 195); with `--session` the pressure measured, the accelerometer sampled and the compass's bearing against the heading in a play session (finding 202), and on the TG-5s no division by 0 in the compass's task (H-ACCINIT), with the controls, `no-accinit` among them | nothing for the units; the body's firmware |
| `node emu/test/test_imgsat.mjs` | also in both suites above: the register model of the unit at `0x9c500000` (S-IMGSAT, `docs/hle-gaps/4.8.md` 4.8.55): two runs in a row, no map written, the refusals | nothing |
| `node emu/test/test_c3dcore.mjs [--default \| --session \| --again \| --repeat]` | also in both suites above: the C3D vector core (S-SMAPHF, `docs/c3d-spec.md`) on a bare machine with command lists made in the test: fills, strokes, images, partly covered pixels, the path queries, the fill, the copy, the three interrupts, and the refusals by name (register, byte mask, value, blend mode, copy flag, a set-up with a part missing, the order of the lists, sizes and places, memory used twice, outlines and curves that turn back); then the machine's own device of the process's model (`OM_EMU_MODEL=E137`, `E144`, `E148`, and E143's other unit at the address): its registers, interrupts, snapshots at each stage, the stop after a refusal; then the rules that place the driver's start and the resource loader on a block made in the test, and the refusals of `--c3d model`. `--session`, `--again` and `--repeat` (firmware and `.BIN`; also in the full suite): Color Creator opened by keys and drawn by the firmware's own tasks, with controls that lose the wheel; left and opened again, a power cycle, the session's log replayed, and a screen the model refuses; `--repeat`: 22 openings, the library's memory the same at each; with `--default` (E137, E144 or E148) a default session with the menu, playback, a picture and the mode dial, which writes nothing to it | nothing; `--session`, `--again`, `--repeat`: the model's blocks and `.BIN` |
| `OM_EMU_MODEL=E147 OM_CADUCEUS=CHECKOUT node emu/test/test_lookhooks.mjs [--units] [--session]` | a Caduceus film's development hooks checked on their outputs, without pixels (`analysis/caduceus-om3/README.md` 4.6): the reader of their source's `hl_lut` and `st_k` tables and the three expectations (hue and lightness records, the Blacks / Whites LUT remap, the split toning tables) on made-up inputs (pure, also in both suites above); with `--session` a caduceus-om3 release (`releases/$OM_CADUCEUS_RELEASE`, `v0.29` by default; the tables from `firmware/src/editor.s` at the release's tag, else the working tree's) as `--patch` on E147 through `host/session.mjs`'s `input()`, on the blank camera and after FILM 20, 1, 2 and 3 are picked in the Picture Mode list: the COLOR stage `0x504f7553` from its entry to where `hl_pp` jumps back (`0x504f75fa`) against the HSL builder `0x504f7361` called alone, the RGB gamma stage `0x504f5ab9` alone, and the stage list `0x504f8694` entered at the LUT builder's call `0x504f87b0` and stopped before the tone call `0x504f87b7` and at the stock tone step `0x504f7f84`, each on a job written into the call's scratch; the 12 HSL records, the LUT at O+3832 and the R, G and B tables against the film's LOOKS.BIN record by their source's definitions; controls: the blank camera gives every stock output, the expectation with hue / lightness, Blacks / Whites or the shadow / highlight colours swapped must not match, every film moves the records and the LUT and one film moves the tables and one does not; pokes only the calls' writes into their own scratch. `bin/test.mjs` runs the session only when `OM_CADUCEUS` is set (about 30 s) | the E147 firmware and a caduceus-om3 checkout for `--session` |
| `OM_EMU_MODEL=E147 OM_CADUCEUS=CHECKOUT node emu/test/test_lookcode.mjs [--units] [--session]` | Caduceus' look code below the pixels, run by calls (`analysis/caduceus-om3/README.md` 4.6): a LOOKS.BIN with record bytes changed and its CRC recomputed, the readers of their source (the code block's entries, the texture gains by Grain, the halation call's frame, their heap block's layout, the halation numbers) and the halation pass's definition on frames the test draws (pure, also in both suites above); with `--session` a caduceus-om3 release (`releases/$OM_CADUCEUS_RELEASE`, `v0.29` by default; their numbers from `firmware/src/xblock.s`, `editor.ld` and `firmware/halation.py` at the release's tag, else the working tree's) as `--patch` on E147 through `host/session.mjs`'s `input()`, its LOOKS.BIN with FILM 1, 2 and 3's Grain set to Low, Med and High by the test (no shipped film sets Grain or Halation). Grain's camera route on the blank camera and after FILM 20, 1, 2, 3 and 4 are picked: the work-list builder `0x50497cd7` entered at their hook `0x50497d71` (a film without Grain keeps the job's key; one with Grain reaches the stock texture builder `0x504ac901` with the job's resource manager and Grainy Film's key block, and on a job that already holds a texture object picks the list by Grainy Film II's key), their set-up entry on a job holding a texture object, the request configuration's selector call `0x504745d1` at their hook (combiner 1, the stock attach's stage `0x0100` and the object's 19 words in the request) and the combiner set-up `0x504e3b0b` whole: combiner 1's register image with COLOR's chroma gains and the texture's gain and Y offset their table gives for the film's Grain; controls: without Grain the blank camera's default image, three rising gains, the default again after them, and the stock combiner 1 under Grainy Film II's key (gain 1024), which no level's image equals. Halation: their `hl_run`, found as the one call of its frame in their code block, on YCbYCr frames in the call's scratch at their buffer-record layout against their definition at the same level, byte for byte (a glowing frame at levels 1 and 5, a pitch wider than the row, a frame of four cell rows, a frame too bright, a dark one, levels 0 and 6); its cache flush is answered as the patch's own (H-PATCHFLUSH); the lab's limit as a control: a record whose bus address lies outside main DRAM is refused at the window mapper's own flush, a stock caller the lab does not list, and the session goes on; one in the bus window's present segment is read through the window's cached view and the call returns; pokes only the calls' writes into their own scratch (their code's own state bytes stay as the calls set them). `bin/test.mjs` runs the session only when `OM_CADUCEUS` is set (about 30 s) | the E147 firmware and a caduceus-om3 checkout for `--session` |
| `OM_EMU_MODEL=E122\|E143\|E147 node emu/test/test_stages.mjs [--units] [--session] [--json] [--pin]` | the still's stage builders on stock firmware (Scripted sessions, The still's stage builders; `docs/hle-gaps/4.3a.md` 4.3.12): the read-set bookkeeping, the pin comparison, the three bodies' tables and the pins that must agree between bodies (pure, also in both suites above); with `--session` each builder of the family called standalone through `host/session.mjs` on a job the test writes (A-STAGEJOB), its outputs and instruction count against `test/fixtures/stages.json`, every job byte it read either written by the test or on the pinned read-while-zero list, nothing touched outside the job, its stack and the image but the grain builder's pinned accesses, no hit dropped; controls: sharpness -2 moves the gain and +1 does not, the picture-mode keys give other six-axis sets and chroma words, one saturation step moves one record's word, a pinned byte the job leaves zero changes the YC block when set, a job field left out is a read the list does not have, the grain builder's counter survives the call's restore; `--json` prints the rows; `bin/test.mjs` runs the three bodies | the E122, E143 and E147 firmware for the sessions |
| `OM_CADUCEUS=DIR OM_EMU_MODEL=E147 node emu/test/test_caduceus.mjs [--units] [--session [--strict] [--part I/N]]` | every caduceus-om3 release folder of the checkout DIR (`DIR/releases`, read, never fetched) against its pins (`test/fixtures/caduceus-releases.json`: each file's sha256, the reader's `main_sha256` before and after, and what its flow observed): a file that differs from its pin fails (upstream changed a published release), a folder with no pin is reported as unpinned and the others still run (with `--strict`, as `bin/test.mjs` runs it, that folder runs too, on the default flow, and fails without its pin in `test/fixtures/caduceus-strict.json`), and a checkout with none of the pinned folders fails (a wrong checkout or a changed layout); then each release's flow on E147 through `host/session.mjs` and `bin/card.mjs` (`OM_CADUCEUS_JOBS` at once, default 3, in `bin/test.mjs` in eight blocks): the session under the loaded-ranges mode with the pinned patch audit, their state word set by the half press, the Picture Mode page, the films' names and the selected film's title through the string getter, S2's photo code in the Exif (v0.27 on), the card's `OM3MOD` files, the selection after `power:off` and a restart (on a blank card from v0.29), and v0.29.1's films with no card (against v0.29); controls: v0.29 with section 6's end word put back to stock stops at the open naming section 6, and a pin with one digest character changed fails (a run without v0.29 names the section-6 control as NOT RUN, as it does each pinned release the checkout has not). All 19 releases from v0.16 to v0.29.1 took about 3.5 min with 3 at once (24 to 35 s each, X 2026-11-13); all 27 to v0.30.3 take 35 to 54 s each (X 2026-11-17) and the 8 to v0.40.2 53 to 65 s each (X 2026-11-22; five pre-release folders upstream hold no `CURVES.BIN`, so their pins put v0.30.3's, the same bytes as their release assets; `DIR` may also be a folder of their release assets laid out as `DIR/releases/<tag>/`, as `analysis/caduceus-om3/README.md` section 9 ran it), and from v0.29.2 the pins also read their state word before the restart's half press (`early`, v0.30's films loaded at switch-on) and the copy of `CURVES.BIN` kept in store M (`curves`). The session part refuses another model than E147. Without `OM_CADUCEUS` one NOT RUN line (also in both suites above: the pin units in `test-pure.mjs`, the releases in `test.mjs`). To pin a new release: `OM_CADUCEUS=DIR OM_EMU_MODEL=E147 node emu/test/test_caduceus.mjs --pin v0.30 [--flow JSON]` prints its row (flow defaults: every `.BIN` of the folder on the card under `OM3MOD`, films when it has `LOOKS.BIN`); read it against the release's NOTES before adding it | the E147 firmware blocks; a caduceus-om3 checkout |
| `node emu/test/test_ep7edits.mjs [--release]` | caduceus-ep7's `edits.json` (Patch overlays): the reader's rules on a made-up document and synthetic blocks (a run-time address and `off:` edits on the main block, an `off:` edit on the resource block, both blocks' changed ranges; refused: an expect byte that differs, the control, naming the address, and each malformed or unloadable edit), then in a process of its own on E142 each pinned release found under `~/.om-emu/thirdparty/caduceus-ep7/` (`OM_THIRDPARTY`): its files against their sha256 pins, `build.json`'s stock the E142 `.BIN` of `BLOBS.sha256`, its edit count and changed bytes the reader's, the patched blocks' sha256; controls: one main edit's and one OSD edit's first expect byte flipped, each refused naming the edit's address; then `bin/session.mjs --patch` to the shooting screen and MENU's menu, and the flipped file refused (exit 1) before any lab. About 7 s; a release whose files are absent is NOT RUN (also in `test.mjs`) | the E142 firmware blocks; the release's `edits.json` and `build.json` |
| `node emu/test/test_memprobe.mjs` | also in both suites above: the host memory probe `OM_HOST_MEM=FILE` (`host/memprobe.mjs`: a JSON line per forced-GC sample of the main isolate, once a second, and of the lab worker's, at most once a second from its loop; heap and external memory, the ArrayBuffers and Buffers) and its bound: the node host as `host/playcli.mjs` wires it (`PlayerProxy`, `PlayApi` with the PNG cache, the HTTP server) over a lab thread with the real `Player`, `PortQueue` and `host/labposts.mjs` (the messages `host/labworker.mjs` posts) and a stand-in session (`test/memlab.mjs`, no firmware); 200 cycles of a dial that draws a new 320x240 composite and a sound event, then the frame's PNG, `/api/audio` and a new 96 KiB `/api/card/file`; from the 80th cycle (the audio ring and the PNG cache full) each isolate's external memory (`extGrowth`) must grow less than 6 MiB over the 120 cycles after it (main 0, worker within 1 MiB, five runs, X 2026-12-13; the main isolate is sampled once its external memory settles, as a forced GC still counts for a turn of the loop the buffers of the requests just answered, 5 to 16 MiB); controls: a leak injected in the lab thread (every composite kept) and one on the main thread (every frame buffer kept) each pass 6 MiB on their own isolate (35 MiB, the 120 composites of 300 KiB) and only there. A real session's file is read with the same `extGrowth`. E143 under `bin/play.mjs --idle wall` (X 2026-12-13): over 455 s with 80 S2 shots, 159 Card panel reads (file and picture), 400 frames and 240 sound events the main isolate's external memory stayed between 41 and 94 MB with no trend (its timer samples do not wait for that settling, so the swing is likely those transient buffers, I), the worker's (the machine's memories) rose from 741 to about 750 MB, about the 6 MB of pictures written to the in-memory card (I); idle for 300 s both stayed flat (693 to 702 MB, 43 to 75 MB). No unbounded external memory was found, so nothing was changed for it. The worker's heap (2026-12-14): 80 to 155 MB over that session, and in `host/session.mjs` 115 to 130 MB between 400 and 800 one-second waits, where heap snapshots showed `DisplayTask.taken` and the native lens MCU's `frames`, CPU 2's `started`, `posts` and OSD `taken` / `replies` double (X, 2026-12-13). A walk of the session's objects (session.mjs, 150 and 300 one-second waits on E143, X) found those and the hot shoe's `transfers` growing without end (3,796 to 7,547 messages taken), outside `PlaySession.trim_lists` (D); the idle player also grows S-CAMAPP's `log` between inputs (about 10 entries a second at the shooting screen, X), which the next step's record takes. All seven are now in `trim_lists` (cut after the step records, as the other harness logs; their totals, `taken_n`, `frames_n`, `posts_n`, `transfers_n`, kept whole for the summaries, and the shoe's pending ends hold their transfers, not indices into the cut list). The trim check (`test/test_lab.mjs` trimTests) now walks the lab's models four levels below the session (E143, E146, E147 pass; its control: `lab.display_task.taken` seen growing and listed). On the firmware lab thread (the real Player's idle loop, a test wall clock, `--x-trim-keep` 100, 120 s of lab time after a 30 s warm-up, E143, X) the heap grew 1.05 MB with the trims and 2.47 MB with these seven left out, so the lists' share was about 12 KB a lab second. Most of the measured rise was elsewhere: the lab thread's `Player` kept its own copy of the last 500 `?sync=1` results although the node host's main thread keeps them (`env.onResult`, `host/proxy.mjs`), each Card panel read's file in base64 among them (about 128 KiB for a 96 KiB file; 159 reads in the session above, I). With `env.onResult` the Player now keeps none and answers its lab-error check from the last seq it answered; in this test's bound the worker's heap grew 15.2 MiB over the 120 cycles before and 0.1 MiB after (X), and the bound is pinned there (`HEAP_BOUND` 4 MiB; control: the session keeps 2,048 small objects a dial, 11.4 MiB, worker heap only). **Open**: no firmware session re-measured the 455 s run's heap after the change; the session log (20,000 entries, `src/lab/player.mjs` `log_input`) and the 2,000-entry harness logs stay as bounded as before, and their fill is part of any long session's first minutes of growth | none |

What the tests compare with is emu's own data, and it is regression data, not a specification
([ARCHITECTURE.md](ARCHITECTURE.md), "Ground truth"): `golden.json` is recorded from emu by `bin/golden.mjs record`, the
checks' notes files and pinned results under `checks/fixtures/` come from emu's own runs, and the 5,322 ISA vectors
(`test/fixtures/isa_vectors.json`) are recorded vectors, fixed data that no tool in this tree regenerates. The replayed
scenarios' inputs (`scenarios/calls/`) are the other recorded data, replayed as inputs only. A checkout with the fetched
firmware runs every command above but those that need Chrome (`webgate`, `sitegate` and the tests of the pages in a
browser) or another project's release or checkout, as their rows say, and `browsergate`, which needs Firefox and
WebKitGTK with their drivers. The suites run without Chrome too and name what that left out.

**What did not run.** A part this machine cannot run (no `OM_CADUCEUS`, no Chrome, a `.BIN` or a release that is not
here) prints `NOT RUN <part> -- <why>` in its block, and `bin/test-pure.mjs`, `bin/test.mjs` and `bin/test-all.mjs` list
every such part again at the end, before the last line: `all passed`, `all passed; k not run` or `FAILED (n)`, and under
`test-all.mjs --changed` how many blocks it left out. `--strict-skips` counts each as a failure (exit 1). A part nobody
can supply, such as a build that was never published, prints `NEVER RUN`: it is listed and never counted, as no machine
could pass otherwise. `--only TEXT` runs the blocks whose name holds TEXT and says in the last line how many it left
out, which `--strict-skips` does not count. Two parts need a file under `emu/out/` that a tool makes: `node
emu/bin/port.mjs E144` writes `port/E144/rev.bin` (about 3 minutes without its cached maps) for `test_ruleplaces.mjs`,
and `node emu/bin/fwmap.mjs static` writes `fwmap/E143/static/functions.json` (seconds) for `test_irqroute.mjs`. A
missing input that already was a failure (the unpacker's `.BIN` under `OM_FW_DIR`) still is one.

**The blocks a change needs.** `node emu/bin/test-all.mjs --changed` runs only the blocks whose recorded code the change
touches, of some 450, and says on its last line how many it left out: `all passed; N of M blocks left out by --changed`.
It is for the time between two edits. The whole suite stays the gate before a push.

- `--changed` compares the working tree with the tree the record was made of; `--changed BASE` with a commit whose whole
  suite passed. `--dry` names the blocks with the reason of each and runs none.
- The record is `test/blockcode.json` (about 0.7 MB): for each function of each module the blocks that ran it, for
  each other file the blocks that read it, and git's id of each file. It holds no text and nothing of the firmware.
- `node emu/bin/test-all.mjs --record` makes it: the whole suite under V8's coverage. `--changed --record` renews it for
  the blocks that ran and keeps the rest. A block that failed leaves the record, so it runs at the next `--changed`.
- A module is compared function by function and constant by constant, without comments and spacing. A changed function
  asks for the blocks that ran it; a changed constant for those that ran a function that names it, through other modules
  too; a statement of the top level for all that loaded the module; one body's entry in a table for the blocks of that
  body; a row of `ports.mjs` for what names that address on that body; a page, fixture or document read as data for the
  blocks that read it.
- Always run: a block the record does not have, a block that asks git about the repository, and the blocks below 3 s by
  `test/blocktimes.json` (a few dozen, under a minute in all). With any change of code outside `test/`, also the few
  blocks that kill a process with SIGKILL, since what such a process ran is not seen whole (some of them take minutes),
  and every block with a part that did not run (NOT RUN) when the record was made; a change of a test such a block loads
  takes it too. So make the record where as little as possible is missing.

What it saves depends on the change more than on anything else (X, 2026-12-26; every third of the 806 commits up to
94bfd154 whose subject is not of `docs:`, `golden:`, `port:` or `pubaudit:`, 266 of them with a file the choice looks
at; block time by `test/blocktimes.json`):

| The commit touches | Commits | Median share of the suite | Mean | Below a quarter | Above three quarters |
|---|---|---|---|---|---|
| `src/` | 179 | 97 % | 69 % | 48 | 115 |
| `host/`, `web/` or a tool in `bin/`, not `src/` | 21 | 7 % | 13 % | 18 | 0 |
| tests and checks alone | 66 | 4 % | 4 % | 66 | 0 |
| all | 266 | 30 % | 49 % | 132 | 115 |

So it is worth it for a test, a page, a host or a function few sessions reach, and worth nothing for a change in what
every session runs (`CamApp`'s or `PlaySession`'s constructor, `machine.mjs`, the interpreter). These figures use the
record of 2026-12-26 for older commits, by the functions' names, so they are near, not exact.

What it can miss: a block that takes another way than on the day of the record; a name put together at run time (`o[a +
b]`); a module that fails while it loads on some body only; an order of module loads; a change of the firmware, of
`OM_CADUCEUS`, of node or of Chrome, which it does not look at. The first was measured: two records of the whole suite
of the same day, under different load, agree in all but one of some 698,000 pairs of a block and a function, the blocks
with a killed process apart (X). Faults put into the code of three commits were each found by the blocks chosen (about
fifty of the 371 there were then).

**The long blocks.** The longest blocks run in parts along their bodies or releases, each part a block of its own, so
that no single block holds up the end of a run.

- A block in parts is named `<what>, i of n`; `partOf(list, [i, n])` (`test/testrun.mjs`) gives part i every n-th item
  of the list, so each item is in one part. A part that has no block, is there twice or stands out of order fails the
  run (`partsMissing`). Checks of the whole (the pins against the checkout, a table's size) are in part 1.
- `--pool` bounds the children of every test, also of those with a variable of their own (`OM_CADUCEUS_JOBS`,
  `OM_STRICT_JOBS`, `OM_FIELDFAIL_JOBS`), unless the variable is set. A run keeps about jobs x (pool + 1) processes
  busy at the most: 40 with `--jobs 8` and the default pool of 4. On a computer that others use, give both (`--jobs 4
  --pool 2`).
- While the blocks run, stderr has a line every 30 s (`--progress S`; 0 for none): the time, the blocks done, running
  and failed, and the one that has run longest. A block that fails is named as it ends.
- `--strict` leaves the WebAssembly loop's helper forms on. The torn-code guard asks at each decode of an instruction,
  and its answer hangs on the pc and its bytes alone; a store that changes the bytes makes the pc decode again. So the
  findings are the same as without them, but for one count: a torn-code finding's `n` on an instruction in a helper form
  counts its decodes, not its runs. `--sec-ready`'s guard keeps the slow way.
- Open: `--pool` is the size per block, so a block with one process leaves its share unused. The strict stock sessions
  (62, 2,300 s of CPU, X, 2026-12-27) are the largest group: under `--strict cache` every load and store leaves the fast
  path.

**The walks.** The table of `host/walkstops.mjs` holds what is known and not mended: sixteen stops of the older bodies
(`docs/model-survey.md` finding 212). It has a row per place, not per message: a finding of `bin/walk.mjs` counts as
known when any row of its body has its kind and a part of its text, so a new place that ends in a known message is not
reported as new until the row is out. An event storm's message names no place: a row with that text holds only for a
finding whose tokens end in the row's script. A switch of two levels (the lever, the monitor, rotate) is pressed as
`ID:down`, since its release is refused. All menu pages are too long for the suite: about 1,400 s of CPU for E148 and
2,200 to 2,700 s for each of E143, E146 and E147 (X, 2026-12-24, on a loaded machine). `node emu/bin/walk.mjs E143
--walk menu --parts 12 --jobs 2` runs them in parts of 2 to 4 minutes. The menu walk presses one DOWN and OK in a list
below its depth, so it does not try every choice of every list; it was run whole on the 19 bodies, from the shooting
screen (15 of them on 2026-12-27, about ten minutes together on seven processes).

**What the walks of E143, E146 and E147 found** (2026-12-27; X unless tagged). Asked: walk the three bodies longer than
the suite does, with new seeds, in still, movie and playback, with pictures and a movie on the card (`--steps 60`).

- **Counts**, with the repairs below in, steps for E143 / E146 / E147:

  | Walk | Steps | New stops |
  |---|---|---|
  | keys, seeds 12301 to 12303 | 1,038 / 991 / 1,003 | 0 (AF-ON: 0 / 1 / 1) |
  | the whole menu, from still | 2,992 / 3,074 / 3,045 | 0 |
  | the menu to depth 1, from playback | 2,816 / 2,887 / 2,731 | 0 |
  | the menu to depth 1, from movie | 2,155 / 2,207 / 2,182 | 0 |
  | every function of a button | 339 / 340 / 361 | 0 |
  | the Super Control Panel's cells, from still and movie (a script, not kept) | 5,847 / 5,847 / 4,944 | 0 |

  The menus, functions and panel were walked before the last two repairs, the keys after them. A seed nobody has run
  may still find something.
- **Mended, by how likely a user meets them.**
  1. *A still with Picture Mode i-Enhance* (E143, E146; not tried on E147 before the repair). The pipeline block got a
     program with mask A `0x803c1` that the lab refused. S-PIPETEX takes it now.
  2. *A still with ART's Vintage II* (setting 49). It asks for the texture program over another part of the texture and
     with the prefilter's bit (mask A `0x80141`). S-PIPETEX computes the columns from the request. As with Grainy Film,
     the effect's texture itself is not computed (4.3.49).
  3. *LV or the eye at the finder just after a recording began*, with S1 pressed or the menu opened and
     closed between (E146). The change was on its way: the GUI's task stood in a wait for the DISPLAY task (queue
     `0x109`, below E146 `0x508000cc`), that task in its wait for the device (flag `0x103`, at most 1 s). H-CHAINREST
     now runs lab time for such a wait too.
  4. *The live view enlarged in the movie mode*, by a tap and the magnifier or by a button (E143, E146; E147 has the
     same code). TAKE_FUNC sets a byte and looks at it each millisecond without a limit (E143 `0x503a7c3c`, byte
     `0x62a484a4`; E146 `0x503a7159`, `0x62a742a0`; E147 `0x503b12d1`, `0x62a71fbc`, D); after TAKE_MOV's init at boot
     (`0x506e41fe`, D) only the end of its take job clears it (`0x506e4835`, D), and the lab runs none. **S-MOVZOOM**
     clears it a sixtieth of a second later (I). The rule is `movieZoom`.
  5. *The front dial from a picture to a movie in playback* (three bodies). The machine's time was held for the lab's
     own code while CPU 0 waited for a core it had kicked, so the loop had no end (fault 7). A kick ends the hold.
  6. *A touch with Touchscreen Settings Off* (three bodies), and *a touch right after the camera is turned* (E146, E147)
     or with the monitor closed (E147). The lab drove the touch INT while the driver had put its controller to sleep
     (register `0xa5`: 3 at E143 `0x501e4413`, 0 at `0x501e4459`, D) or its panel was closed (`0x62a3ebbc` not 1). Now
     it raises none there (I for the closed panel).
  7. *LV to the finder on a movie in playback* (three bodies): the album manager's log line `0x0410800c`, expected now.
  8. *LV with the monitor turned to the body and the menu open* (three bodies): the firmware notes the EVF's palettes as
     set twice (`0x3700140c`, level 3, `0x501dc785..0x501dc7a7`, D) and goes on. The same lines come where MENU opens
     the finder there.
- **Mended after the walks.** *AF-ON while a movie is recorded* on E146 and E147: TAKE_FOCUS waits without a limit for
  bit `0x100` of its flag (E146 `0x5084ab8d`, called at `0x509b69d3`; the firmware's name for it is
  LAF_OBJECT_CPU0_EXEC_WAIT, D), TAKE_FUNC for TAKE_FOCUS. The next LV stopped the session, and REC no longer ended the
  recording, which made no file (X). The bit is set at the end of each run of the subject's AF on a frame
  (`0x5084ac64`, `0x5084adbc`, D), which the lab does not run. **S-MOVAFRUN** sets it a sixtieth of a second later (I);
  AF-ON then runs as on E143, which has no such wait. The rule is `objectAfWait`. The table's two rows are out.
- **Picture modes.** A still was taken in each: E143 and E146 40 of 40, E147 8 at the creative dial's second position
  and its 31 ART filters.
- **Open.** (1) What the subject's AF finds in a movie: the lab does not run it. (2) Once, late in one long hand-made
  order on E147, LV failed with "TFT shooting screen rebuilt with gesture mask 0x0, not the 0x11f1"; not seen again. (3)
  The kernel's kick IRQ 325 is never attached in the lab (the boot's init `0x50003ff1` attaches `0x50003faf`, D), so a
  halted core takes a kicked entry at its next tick.

**The order wait.** `test_host.mjs` takes the best of 20 waits for the host, each beside a bare `Atomics.wait` of 2 ms
in the same run, and allows 5 ms more than the bare one; the best on an `ArrayQueue` must be under 1 ms. The control
`ordercontrol` makes the queue wait 50 ms, and then 8 ms, and must be found both times. Under load a single wait says
nothing: of 3,000 at load 176 the bare one's p99 was 5.51 ms and its maximum 15.67 ms, the host's 4.99 and 30.27 ms (X,
2026-12-23).

**OSD engine refusals.** `--osd-errors fail` is the default on every body. A sweep with `--osd-errors report` met no
refusal in 8,859 steps over the 19 bodies (275 to 570 each: INFO, the Super Control Panel, the menu's tabs and pages,
playback with INFO's views, its menu and the erase, the dials and a random walk of the keys; the TFT on all, the EVF on
17; X, 2026-12-23); the BMP_LUT refusals eleven bodies met on 2026-11-14 were for run-length bitmaps sent with no table,
which are drawn since 2026-11-22. Playback's magnified view was not seen on any body in it, and the index view did not
open on the 16 bodies without the native play module (both open there since 2026-12-24, `docs/hle-gaps/4.8.md` 4.8.47
and 4.8.48), so neither is covered. `bin/walk.mjs` repeats such a walk; it counts an OSD refusal as a finding.
`test_tools.mjs` injects a BMP_TOKEN refusal on E143 and on E118: the step fails by default and is only listed with
`report`; stock INFO passes.

An intended behaviour change updates a fixture only with a recorded reason and its evidence level (firmware code,
manual, camera). `bin/golden.mjs record` asks for both (`--reason`, `--evidence`) and writes them into `golden.json`'s
log. A change to the tooling alone is recorded with `record --tooling-only --reason TEXT`: it refuses (exit 2, nothing
written) when any session's screen or devices layer differs, and logs which layers of which sessions changed. The
reference is E143's: another `OM_EMU_MODEL` is refused. A record is refused too when a session `golden.json` holds did
not run; `--drop` takes such sessions out of it. A pinned fixture under `checks/fixtures/` or `test/fixtures/`, or a
pinned constant in a check, changes in the commit that changes the behaviour, with its reason in the commit message.

Do not run `bin/checks.mjs`, `bin/checktrace.mjs` and `bin/golden.mjs` against the same output directories at the same
time: they share `emu/out/checks/js/` and `emu/out/js/check/`. Give a second checktrace its own `--trace DIR`.

## Performance

Measured on an Intel i7-1265U laptop (2 P-cores with 4 threads and 8 E-cores, 15 GB of RAM) under Linux with node
v26.11.1. Medians of alternating runs unless noted; MIPS are instructions per second of guest time.

| Date | What | Figure |
|---|---|---|
| 2026-10-10 | interpreter on the kernel and OSD sessions (`bench.mjs`, steady passes) | 34-36 MIPS unpinned; 31-34 on the P-cores, 20-22 on the E-cores; 53-56 in long continues only; the cold first pass 13-16 (V8 warm-up) |
| 2026-10-10 | cost per stop (harness, HLE stubs, machine API) | 29-34 us on the kernel and OSD sessions; 18-25 us on the play sessions |
| 2026-10-10 | the play bring-up sessions (`shoot-tft`, `menu-tft`, `nav-a`, ...) | 50-62 MIPS steady |
| 2026-10-10 | the play workload (`bench.mjs play-perf`) | 44 MIPS steady (bring-up 56-61, Player phases 28), 18 us per stop |
| 2026-10-10 | the play workload's phases (`playperf.mjs`) | 3.78 s; a whole process 7.16 s |
| 2026-10-10 | lab seconds per wall second, unpaced | shooting screen 3.75, menu 5.30, Super Control Panel 2.30 |
| 2026-10-10 | peak RSS of `run.mjs all` | 2.2 GB |
| 2026-10-13 | the debug API's hooks, off | no cost: `shoot-tft` 56.7 MIPS against 56.7 before the debug API, `play-perf` 43.5 against 44.2 |
| 2026-10-13 | headless Chrome 155 against node | `shoot-tft` 1.5x node's time, the workload's phases 1.08x; a paced page ran 10.12 lab s in 10.00 wall s; Chrome's memory 1.6-2.1 GB |
| 2026-10-13 | firmware loading in Chrome | unpacking the `.BIN` with the E143 check 0.85-0.88 s, the first OPFS write about 50 ms, a start from the OPFS cache 0.71-0.75 s |
| 2026-10-13 | `bin/test.mjs`, the whole suite | 742 s |
| 2026-12-05 | `bin/test.mjs`, the whole suite, 16 cores | 4966 s serial (before its per-body children ran in a pool); `bin/test-all.mjs` (8 shards, pool 4) 760 s and 745 s wall, load average up to 38-50 |
| 2026-10-20 | `bin/port.mjs all`, 17 bodies with every map from the cache | 52 s and 3.4 GB in one process; 119 s as one run per body |
| 2026-12-05 | `bin/port.mjs all` after a new lab literal (every direct map's seeds changed) | 288 s, the 18 direct maps built again from their searches' memos (3-9 s each) and the legs from the cache; 2233 s with every map built from scratch (load about 9) |
| 2026-12-23 | one 1620 x 1080 frame of S-SCENE, CPU, the renderer until then and now in turn in one process (`test/test_scene.mjs --bench`; Apple arm64, 16 cores, load 100-400) | static 135 to 14 ms, moving 130 to 20 ms, race 70 to 16 ms, chart 97 to 14 ms (medians of several runs) |
| 2026-12-23 | the live view's plane in a composite, CPU, the same way (`test/test_composefast.mjs --bench`) | TFT 900 x 600 13.2 to 6.1 ms, EVF 1600 x 1066 38.8 to 12.5 ms |
| 2026-12-23 | CPU per lab second with the moving scene, E143, a headless Player in 50 ms slices, before and after | shooting screen on the TFT 4386 and 4570 to 1743 and 1725 ms, on the EVF 5393 and 5266 to 1981 and 1947 ms, menu open 948 and 920 to 428 and 436 ms |
| 2026-12-24 | CPU per lab second with the moving scene, E143, TFT, a headless session (steps of 2 s of lab time), before and after in turn (Apple arm64, 16 cores; load average falling from 100 to 47 over the runs) | 1333, 1338, 1346, 1214, 1267, 1266 to 950, 920, 889, 975, 988, 1064 ms; with the page's own SHA-256 (`src/util/sha256.mjs`; load 115-150) 1860-2154 to 1201-1291 ms; live view off 788, 769, 831 to 599, 652, 588 ms |
| 2026-12-24 | the same on E118 and E140 (load 120-190) | E118 842, 888, 801 to 568, 673, 536 ms; E140 869, 978, 889 to 644, 702, 640 ms |
| 2026-12-24 | what a session allocates in V8's heap per lab second, E143, moving scene (the inspector's sampling heap profiler) | 610 to 300 MB |
| 2026-12-26 | the inner loop in WebAssembly, the core's warm-up and the kept rules (ARCHITECTURE.md), before and after in turn, wall time of a whole process alone on the machine (i9-14900KF, node 26) | E143 `menu menu s2 play` 7.88, 7.76, 7.66 to 4.33, 3.65, 3.66 s (the first run also fills the kept rules) |
| 2026-12-26 | the same, sessions of seven bodies run 10 and 20 at once (20 arm64 cores, 10 of them slow) | throughput 1.87 and 1.98 times as high |
| 2026-12-27 | what stops the WebAssembly loop kept rare (ARCHITECTURE.md), the main thread's cycles, before and after in turn, medians of 4 (i9-14900KF) | E143 20 % fewer over a start, live view, menu, picture, playback and movie (at rest 31 %, moving scene 14 %), E139 22 % (26 %, 10 %) |
| 2026-12-27 | one 1620 x 1080 frame of S-SCENE into a kept buffer, CPU, before and after A-SCENENOISE-1, in turn in one process (medians of 45, a Linux host under load) | static 8.4 to 7.3 ms, chart 8.4 to 6.8 ms, static at ISO 25600 7.7 to 7.1 ms |
| 2026-12-27 | one 1620 x 1080 frame of S-SCENE with every layer drawn again (a zoom step), CPU, the flat park and the new one in turn in one process (i9-14900KF, other jobs running; medians of 20) | static 25 mm F2.8 36 to 59 ms, F1.2 55 to 75 ms, focused at 200 m F8 34 to 58 ms, 60 mm F4 53 to 81 ms, 150 mm F4 42 to 99 ms (68 to 95 ms with the flat park's signpost in the middle too); moving 25 mm 22 to 34 ms, over its kept background 13 to 13 ms, at 150 mm 17 to 47 ms (49 to 47 ms with the flat park's ball at the same height) |
| 2026-12-27 | the same after the noise's rows are blended only where a strip reads them, blurY takes four rows at a time and the bottom layer's opacity is no longer blurred: no byte of a frame changed (medians of 30; the flat park, the new one before and after, in turn in one process; 25 mm at F2.8, the others at F4) | static, every layer drawn again: 25 mm 39, 61, 51 ms; 60 mm 47, 73, 58 ms; 150 mm 42, 86, 69 ms; 300 mm 39, 82, 65 ms; moving, the same: 23, 27, 25 ms; 40, 52, 43 ms; 40, 79, 66 ms; 42, 84, 70 ms; moving over its kept background: 11, 9, 9 ms; 15, 19, 18 ms; 15, 35, 31 ms; 16, 40, 37 ms. What is left at 150 and 300 mm is mostly the blur of the ball or the signpost, which fill the picture there since they stand in its middle |
| 2026-12-27 | `bin/test-all.mjs --jobs 6 --pool 2`, the suite with 416 blocks, 20 arm64 cores shared with other jobs | 3613 s wall, 43,023 s of CPU, 389 T instructions |

A real-time player needs at least 1.0 lab second per wall second; the slowest phase measured without a live view, the
Super Control Panel, clears it about 2.3 times over unpaced on this host. Under load the figures drop: at a load of 3-6
the OSD session fell to 16-17 MIPS unpinned (2026-10-10).

The table's figures before 2026-12-23 leave the live view out. A moving scene is rendered and composed 15 times a lab
second, and until that day this alone took more CPU than a lab second lasts. What it cost then was mostly the
compositor's OSD planes and the interpreter; `renderFrame` was about a tenth. The figures of 2026-12-23 are CPU time on
a machine under heavy load from other work (load average 100 to 400 on 16 cores), so the ratios carry over to another
host and the milliseconds are high; the page's own frame rate was not measured in that load. The bytes were the same as
before (until the noise of 2026-12-27):

- `src/lab/scene.mjs` renderFrame: a layer that stands still keeps its blurred planes until something it is drawn from
  changes (its pattern, distance, the lens, the aperture in use, the size). A moving one is drawn and blurred only in
  the box where its pattern can be opaque (`EXTENTS`) plus the blur's reach. Right of and below the box a running sum
  keeps its rounding error as a constant, so there the planes go on as the box's last column and row; left of and above
  it they are 0. The vertical blur keeps a sum per column and goes row by row. The transfer curve comes from a table
  over the light's square root in steps of 1/4096, a tenth of a code at most; the noise is added on that root
  (A-SCENENOISE-1), the step is part of the definition, and the plain form takes the same step, so that nothing is
  interpolated.
- `src/dev/vsccompose.mjs` imgRow, imgRows: one expression per pixel, shifts for the divisions (the vertical unit is
  4096 or 8192), and a source row that the next output row needs again is not scaled twice.
- `src/lab/player.mjs` scene_moved: a moving scene makes a frame every 1/15 s only where the live-view plane shows it.
  `PlaySession.scene_covered` says what the plane shows in its place: a held capture or card image (S-RECVIEW,
  S-PLAYVIEW), black (S-THROUGH), or on kind 1 IMG1 off or at another buffer (X, E143 at play's defaults: the rec view
  clears DMAEN bit 0x20, 0x2f to 0x0f; playback points IMG1 at its page `0x98d4d800`, the scene's frame being at
  `0x9930a980`). A frame is published when that begins, when it changes and when it ends.

Since 2026-12-24 a moving scene on E143 takes about one lab second's worth of CPU or less on that machine (mean 964 ms,
one of six samples over 1000), where the code before took 1294 ms beside it. The bytes, the lab times and the error
records are the same as before:

- `src/dev/vsccompose.mjs` drawOsdPlane, one for the three compositor kinds: the plane's palette is sorted once into
  bytes that leave the pixel (tra 0: `(31 b + 15) / 31` is b), replace it (tra 31), blend, or are refused and counted.
  Where a source row begins with a byte that leaves the pixel, only the output pixels from the first other byte to the
  last are looked at; most of each 900 x 600 plane is one such byte.
- imgRows there: S-SCENE's rows come in equal pairs (it renders at half size), so of two source rows with the same bytes
  one is scaled, and their mix is the row itself. Kinds 2 and 3 draw their YC plane through it too.
- `src/lab/display.mjs`: the record of a frame loaded into the bank keeps the rows, its sha256 is made when asked for,
  and `check_img_unchanged` compares bytes, only where the bus had a write in the frame's range since the load
  (`Bus.watch`; a bank in the bus DRAM, which the CPU's stores reach directly, is always compared). The firmware's
  window calls around it stay: they take lab time. In the page the hashes at the load and at every composite were the
  largest item: its SHA-256 is JavaScript, about 14 ms for a 1440 x 1080 frame.
- `src/lab/scene.mjs`: the live view's frames share one buffer, and the two output rows of a rendered row are one array.
  A published composite is an array of its own, which the hosts keep or transfer without a copy.
- `src/lab/sim.mjs` u32 reads a word of RAM without an array (some 200,000 a lab second). `src/core/cpu.mjs` makes the
  register list of a MOVM, CALL or RET mask once per mask, and `src/core/interp.mjs` keeps each core's breakpoint Set
  over a core switch. These two were half of all allocation, with or without a live view.

What is left with the moving scene (a profile at 1161 ms per lab second, load about 100): firmware and lab 717 ms, the
scene 234 (its layers 118, develop 116), the garbage collector 62, the composite's planes about 87, the profiler 32, the
composite's SHA-256 16, the histogram's count 10. The page's own pace and frame rate were not measured.

The controls: `test_scene.mjs` renderUnits holds eight digests and compares some 320 frames with its plain form
(`test/scene_ref.mjs`); with a pattern's extent cut the comparison fails. `test_composefast.mjs` compares the plane with
its old form at the live view's scaler steps and at random ones; a rounding constant of 2047 fails, there and in
`check_display`'s own reference. `test_osdplane.mjs` draws 60 random composites per board (E143, E137, E122, E118: kinds
1, 2, 3 and 3 without level words) and compares every pixel, the error records, the notes and the header's counts with a
plain form; a class table that takes tra 1 for transparent fails.
