# Working on om-emu

For anyone changing this repository, people and coding agents alike. It lists what is easy to miss and links to the
documents that own each rule; where they differ, they win.

om-emu is plain JavaScript for node 22 or newer, with no packages to install. The OM-1 (E143) is the reference body;
the others run through ports of its addresses. Start with README.md, then emu/ARCHITECTURE.md.

## Rules

- **Never guess.** A path that is not modelled throws `Unported`; a device faults on an unknown register, width or
  value. (emu/ARCHITECTURE.md, "Design rules")
- **Name every assumption.** Stand-ins are `S-*`, harness choices `H-*`, assumptions `A-*`. A stand-in a session can
  report needs a row in `STAND_INS` (emu/src/lab/playui.mjs) and its section in the docs.
- **Commit no firmware and no run output.** This includes a firmware table copied as a list of numbers: read it from
  the user's firmware instead.
- **Keep references independent.** `emu/refs/` imports only `refs/`; `src/` and `scenarios/` import neither `refs/`
  nor `checks/`.
- **Read firmware facts by rule.** Prefer a rule in emu/src/fw/facts.mjs to a value set by hand for one body.
  The rules are in facts-*.mjs beside it, by subject; a new subject gets its own file, which facts.mjs re-exports. Code
  in emu/src imports from the subject's file, so that the web player loads only what it uses.

## Evidence

Tag claims about the firmware: X executed or measured, D read from code or data, I inferred, ? unknown (docs/README.md).
Give the exact address of the instruction: reviewers check it in the disassembly. A recorded output such as
emu/golden.json shows what the lab did, not what a camera does.

## Addresses

emu/bin/port.mjs translates every 32-bit hex literal in emu/src/lab, **comments included**. After adding or removing
one, or changing a rule in facts.mjs, run `node emu/bin/port.mjs all` and commit emu/src/fw/ports.mjs with the change.

- `A()` throws on a ported body for an address the port has not seen. `emu/test/test_portgate.mjs` (in `test-pure.mjs`)
  names the literal, its line and the bodies.
- Give `A()` an eight-digit literal: the port cannot see a computed address.
- An address the port finds no place for on a body keeps E143's value there. The gate refuses it until `REVIEWED` in
  test_portgate.mjs has a row for it with the reason.

## Firmware

`test-pure.mjs` needs none. The other checks read the vendor's firmware, which is never committed. From the
repository's root, this downloads each `.BIN` from OM System's update service, checks it against BLOBS.sha256 and
unpacks what the lab reads into `unpacked/<code>/`:

    node emu/bin/fetch-fw.mjs                     # the OM-1 (E143), about 240 MB: enough to start
    node emu/bin/fetch-fw.mjs --model list        # the 19 bodies, and which are on disk
    node emu/bin/fetch-fw.mjs --model E147        # another body
    node emu/bin/fetch-fw.mjs --model E147 --check   # verify only, change nothing

The full suite and `modelcheck.mjs` use all 19 bodies (2.3 GB of `.BIN` files and 1 GB unpacked):

    for m in E118 E120 E122 E125 E129 E130 E132 E133 E134 E137 E139 E140 E142 E143 E144 E145 E146 E147 E148; do
      node emu/bin/fetch-fw.mjs --model $m || break
    done
    export OM_FW_DIR="$PWD/fw"                    # the unpacker, browser and site checks read the .BIN files from here

`fetch-fw.mjs` writes only the two blocks the lab reads and, for E134, E139, E143, E144, E146, E147 and E148, an extract
of the NAND blocks (`.nand5.bin`), and keeps the main block's 32-byte tail (`.blk00000000.tail.bin`), which holds the
version the camera shows. The full suite also needs E143's SCPU block and block 2 of E143 and E146, and counts them as failures when they
are missing. This writes all the blocks of both:

    (cd unpacked/E143 && python3 ../../tools/olyfw.py ../../fw/OLY_E_143_1900_0000_0000.BIN --dump)
    (cd unpacked/E146 && python3 ../../tools/olyfw.py ../../fw/OLY_E_146_1300_0000_0000.BIN --dump)

Some tests also run builds published by other projects. Without them most are named as NOT RUN in the suite's last
lines (`--strict-skips` makes those failures), and the E-M1-Miii `mods.json` counts as a failure. Every file is pinned
by SHA-256:

    node emu/test/test_fieldfail.mjs --fetch      # into ~/.om-emu/thirdparty, mods.json included
    git clone --branch v0.40.3-beta4 https://github.com/androidfanman/caduceus-om3.git ../caduceus-om3
    export OM_CADUCEUS="$PWD/../caduceus-om3"

- Take the newest caduceus-om3 tag whose releases are all in emu/test/fixtures/caduceus-strict.json, not its `main`: a
  release without a pin there fails the suite.
- For caduceus-ep7, put `edits.json` and `build.json` from its tag's `releases/v0.34a/` in
  `~/.om-emu/thirdparty/caduceus-ep7/v0.34a/`. (emu/README.md, "Patch overlays")

- Files go to `fw/` (E140 and later) and `fw/old/` (earlier bodies). Keep that layout: tests look for it.
- With a body's blocks already unpacked, `fetch-fw.mjs` does not download its `.BIN` again. To get the `.BIN` alone, run
  `node emu/bin/fw-survey.mjs fetch E147`.
- The service offers only each body's latest release. If it is newer than the pinned one, the download is refused: use
  a copy of the pinned release with `--bin FILE`. Do not change the pin to make it pass. (BLOBS.md)
- Never commit, attach or upload a `.BIN`, an unpacked block or an update service reply.

## Checks

Commands run from the repository's root. emu/README.md, "Tests", says what each one covers and needs.

| Change | Run |
|---|---|
| any | `node emu/bin/test-pure.mjs --facts`, as CI does |
| `emu/src/` | `node emu/bin/test-all.mjs` (while you work, `--changed` runs the blocks a change needs), `node emu/bin/golden.mjs check`, `node emu/bin/modelcheck.mjs` |
| `emu/web/` | the page's own tests, then `node emu/bin/webgate.mjs` (Chrome); `test-all.mjs` runs only its `--quick` part, and `sitegate.mjs` |
| an address in `emu/src/lab`, a rule in `facts.mjs` | `node emu/bin/port.mjs all`, then `node emu/bin/modelcheck.mjs` |
| a stand-in | `node emu/test/test_standins.mjs` |

- Pin each new behaviour with a test and register it in emu/bin/test.mjs. Units that need no firmware go in
  emu/bin/test-pure.mjs **and** test.mjs.
- Do not run `checks.mjs`, `checktrace.mjs` and `golden.mjs` at the same time: they share output directories.
- Change `golden.json` or a pinned value only for an intended change, with its reason and evidence.
- The players keep each body's card and settings in `~/.om-emu` between sessions. For a run by hand give `play.mjs`
  `--card off --nvram off`; a test must never read or write them.
- Wait for a state, not for a fixed time: the lab runs slower on a busy computer.
- In an agent's sandbox, tests that open a local port or Chrome may fail with EPERM: that is the sandbox, not the code.
  Behind a proxy, put `NODE_USE_ENV_PROXY=1` before the firmware commands, or node's `fetch` ignores the proxy.

### Running them

- One session keeps a core busy and takes about 1 GB. Count every job of every command running at once: `--jobs`
  (`test-all.mjs`, by default half the cores and at most 8, `golden.mjs`, `checks.mjs`). `test-all.mjs` keeps up to
  jobs x (`--pool` + 1) processes busy, `--pool` being 4 by default. A test run alone takes its jobs from
  `OM_CADUCEUS_JOBS`, `OM_STRICT_JOBS` or `OM_FIELDFAIL_JOBS`. Past the number of cores everything slows down, and tests that wait may fail.
- `port.mjs all` takes minutes with its maps cached and over half an hour without. A new worktree starts with an empty
  cache: set `OM_PORT_CACHE` to another checkout's `emu/out/port-cache`. `modelcheck.mjs` runs it too. Never run two in
  one checkout: both rewrite ports.mjs.
- Judge a run by its own exit code. A pipe (`| tail`) or a background shell can report 0 for a run that failed.
- When a test fails, run it on `main` too before looking for the cause in your change.

## Trying a change on a camera

`emu/bin/mcp.mjs` is an MCP server: a coding agent boots a body, presses keys and looks at the display, one call at a
time. It also reads and writes settings and memory, and translates the E143 addresses the lab uses to the running body.
docs/mcp.md has the setup, the tools and how to read their answers.

- It runs the checkout it was registered from: with several worktrees, check the path.
- Each `om_start` loads the lab's code again, so call it after an edit. A change to `mcp.mjs` itself needs the server
  restarted.
- To see what the firmware does at an address, hold it there: a `break:` token in `om_step`, then `om_debug` for the
  registers, single steps and stack, and the token `resume` to go on. (docs/mcp.md, "The debugger")
- After a write with `om_setting`, `om_mem` or `om_debug` (`setReg`, `setRegs`), what the camera does may be something
  it never does by itself: do not give it as evidence of the firmware's behaviour without saying so.
- For a run others can repeat, use a script for `emu/bin/session.mjs`. Neither replaces a test.

## Before a push

    git fetch https://github.com/flatpanda/om-emu.git main
    node emu/bin/pubaudit.mjs HEAD --since FETCH_HEAD

Push only when it exits 0. Commit with a noreply address. (emu/README.md, "Publication audit")

It reads every commit since main, not only the last: data removed by a later commit is still found. Before the first
push, rewrite the commit that added it. After, say so in the pull request, so that it is squashed.

## Pull requests

- For a large addition or a new body, ask in an issue first and agree on how to split it.
- Each pull request passes `test-all` and `golden check` on its own, with the other bodies unchanged.
- A new body's model entry and its table in ports.mjs land together.
- Say what changes for existing sessions, what is assumed, and which checks you did not run.
- If main has moved, check that your docs section numbers are still free.
