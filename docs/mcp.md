# The MCP server

`emu/bin/mcp.mjs` lets an MCP (Model Context Protocol) client, such as an AI coding tool, use a camera the way a person
at the player does: boot it, press a key, look at the display, decide on the next key. The camera stays up between the
calls. It needs node 22 or newer, no packages, and the model's firmware (`node emu/bin/fetch-fw.mjs --model CODE`; the
server itself downloads nothing). For a fixed script, `emu/bin/session.mjs` is the simpler tool.

## Setup

The client starts the server and talks to it on stdin and stdout. For Claude Code:

```sh
claude mcp add om-emu -- node /path/to/om-emu/emu/bin/mcp.mjs
```

Other clients take the same command in their configuration:

```json
{ "mcpServers": { "om-emu": { "command": "node", "args": ["/path/to/om-emu/emu/bin/mcp.mjs"], "env": { "OM_EMU_MODEL": "E143" } } } }
```

`OM_EMU_MODEL` is the model a start without one uses (E143 when it is not set). The client can read and write files with
the server's rights: the card, settings and picture files a call names, and the files of the `dump:`, `shot:`,
`card-get:`, `card-put:`, `card-photo:`, `settings-save:` and `settings-load:` tokens.

## Tools

| Tool | What it does |
|---|---|
| `om_start` | boots a camera: `model`, `patch` or `main` for modified firmware, `card`, `no_card`, `card_locked`, `nvram`, `lens`, `hdmi`, `usb`, `battery`, `rotate`, `sleep`, `device`, `held`, `creative_dial`, `lang`, `strict`, `loader`, `cpu_faults`, `nand`, `jpeg`, `image_requests` and others, which mean what `bin/session.mjs`'s options of the same names do (`nvram` also takes `default`, the player's own file, a patched build's own with `patch` or `main`). One camera at a time: a running one is closed first. An unknown `lens` is answered with the list, and the running camera stays. `closed` in the answer, or in the error of a start that failed: the camera before it had a failed step, could not save its files or kept its card elsewhere |
| `om_step` | runs `tokens` in order and returns each one's record and the camera's status; with `screenshot` also the picture after the last, or `screenshot_error`: why there is none |
| `om_screenshot` | the display as a PNG picture, kept in `file` if given. `output` `hdmi`: the HDMI output's, after the token `hdmi:plug` in a camera started with `hdmi` `on`. `card`: a JPEG on the card by its path, as `DCIM/100OMSYS/*.JPG` (the last match), at most 1600 pixels a side. `stale` in the answer: the display's composite was refused and the picture is an older frame |
| `om_status` | the model, the GUI state, the panels, the texts drawn, the errors so far, the stand-ins in use; `card_notes`: what is to say of a card kept elsewhere |
| `om_keys` | the keys, dials and switches of the running model, with the body's own names for them |
| `om_setting` | reads a setting by id or name, writes it with `value`, or lists those whose name holds `query`; with `bank` (and `row`) it reads what a custom mode's bank keeps, whatever the mode dial's position |
| `om_mem` | reads `length` bytes at `address`, or writes `hex` there |
| `om_debug` | registers, single steps, stack, tasks and the live debug route's other ops |
| `om_port` | the running model's address for each E143 address the lab uses, those that did not move included |
| `om_stop` | closes the camera and writes its card and settings files |

## Using it

1. `om_start` with the model, then `om_screenshot`, or `screenshot` on the start.
2. `om_step` with a few tokens at a time, looking at the picture in between. A key acts on the screen that is up, so
   look before pressing the arrows.
3. `om_stop` at the end. The card and settings files are written when the camera closes; the end of the client's
   connection closes it too, during a step as well.

The tokens are those of `bin/session.mjs` (`emu/README.md`, "Scripted sessions"). The common ones:

| Token | What it does |
|---|---|
| `menu`, `ok`, `up`, `s1`, `s2`, ... | a press, then 600 ms of lab time (`settle_ms`) |
| `info:down`, `info:up`, `hold:ok:1500` | a key held |
| `main_dial:+1`, `sub_dial:-2`, `switch:mode_dial=1` | a dial turned, a switch moved |
| `wait:1000` | lab time, in ms |
| `power:off`, `restart` | a power cycle |
| `expect:gui~MENU`, `setting:MODE_MOVIE`, `read:0xa32de590:4` | a check, a setting, memory |
| `photo`, `expect:photo:color_tone=3` | the settings a photo taken now would be made with, without taking it ([photo-settings.md](photo-settings.md)) |
| `settings-save:all=mine.txt`, `settings-load:mine.txt` | the camera's settings to a text file and back (E143, E146, E147, E134, E139, E144, E148) |

What to know when reading the answers:

- **A failed token stops its call, not the camera.** The answer has the reason in `error` and the tokens after it in
  `not_run`; the next call goes on from the screen that is up. A mistyped token is refused before any token of its call
  runs. After an error of the firmware or the lab (`stopped` is true) the camera cannot run on: send `restart`, or
  `om_start` again. The failures stay listed in `errors`.
- **`drawn_text` is what the firmware drew, not what is on the display.** It is every string drawn since the GUI state
  last changed, in the order last drawn; one drawn over since is still in it. The picture shows what is up.
- **Lab time moves only by the tokens.** Nothing happens between the calls; give an animation or a recording a `wait:`.
- **A write is yours, not the firmware's.** `om_setting` with a `value` skips the checks of the camera's menus, and
  `om_mem` with `hex` changes memory under the running firmware: what the camera does afterwards may be something it
  never does. The names of settings are read from the model's `.BIN`; without it, use the ids. An empty text for an
  argument of `om_start` or `om_screenshot` counts as not given.

## The debugger

A breakpoint is a token, and the call that meets it returns with the firmware held there (`status.paused`). It stays
held between the calls, for as long as you like, until a `resume`:

1. `om_step` with `["break:0x510a568c", "menu"]`: arms it and presses MENU. The answer's last step has `stopped` with the
   registers; tokens after it are in `not_run`.
2. Look: `om_debug` for the registers (`regs`), single steps (`step`, with `{"n": 4}`), the `stack` and the `tasks`;
   `om_mem`, `om_setting` and `om_screenshot`. `om_step` takes the tokens that need no time to pass (`read:`, `call:`,
   `expect:`, `trace:`, `break:`), and refuses a key.
3. `om_step` with `["resume"]` runs to the next stop or to the end of the step that was held; `["break:off", "resume"]`
   runs on without stops.

`break:mem:ADDR:LEN:w` stops at a write to memory by any core (`watch.core`), and `trace:PC` or `trace:mem:ADDR:LEN`
records the hits in the later steps without stopping. What is armed stays armed over a `restart`. While a breakpoint is
armed and nothing is held, `om_setting` refuses a write, since only `om_step` can be held at one: give its token
`SET:ID=VALUE`, or `break:off` first. The ops of `om_debug` are the live debug route's (`emu/README.md`, "The debug
API"), and their fields go in `args`: `trace` with `{"vsc": "vsc.log"}` writes the stores to the display controller's
registers to a file, whose path is taken from the directory the server was started in, not from `om_start`'s `out`. The
file is buffered, so read it once the trace is off (`trace` with `{"off": true}`). Unlike a breakpoint, a `trace` file
ends with the session too (a `restart`, a power cycle, an error that stops the camera, `om_stop`); arm it again after,
which empties a file of the same name. `disasm` needs `tools/mn10300-objdump`.

A code address is taken in the disassembly's notation (`0x5.......`) or as run, and comes back in the notation as `pc`; in
`regs` it is as run. A single step does not run at an address that a hook of the lab holds (`harness` is true, `hook`
names it): `resume` from there.
