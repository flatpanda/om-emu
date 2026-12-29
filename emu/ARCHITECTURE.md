# emu architecture

How emu is built, the rules it follows, what counts as ground truth, which design choices are worth keeping, and the
architectural findings that are still open. The user and developer guide is [README.md](README.md); known departures
from the hardware are in [FIDELITY-NOTES.md](FIDELITY-NOTES.md); what the tests compare with is in README.md "Tests".

## Overview

At the bottom, the CPU (`src/core/cpu.mjs`), the decode-cache interpreter (`src/core/interp.mjs`) and the paged memory
(`src/core/mem.mjs`) are ES-module singletons: a realm holds at most one machine. `createMachine()` (`src/machine.mjs`)
re-initialises the realm and returns a closure-based facade guarded by a generation counter. It builds the address map
of the model's board (`src/fw/board.mjs`) and constructs the lab devices: the interrupt controller, the timer and the
shared lab clock, the VSC display compositor, the OSD engine, the bus window, the lab stub, the SCPU interface and,
where the board gives them, the image units, the debug UART, the movie decoder, for the lab's own movies, and the NAND
flash controller, which is mapped only once the lab connects it (`OM_NAND_CTL=native`). The machine's options add the
HDMI port, the USB device controller, the audio port and the SCA page, the body IS controller's link pins, and the
serial NOR flash's read DMA (all in `src/dev/`). The devices' debug windows and doorbells sit in guest-addressable
memory.

`Simulator` (`src/lab/sim.mjs`) sits on top of the machine. It still speaks gdbstub-shaped text packets for registers
and run control, and its Stats and harness digests hash that traffic. The HLE labs form an eight-class inheritance chain
(`HLE < OsdLab < DisplayLab < GuiMixin(DisplayLab) < TextDisplayLab < MenuLab < NavLab < PlayLab`). They install
address-keyed hooks and named stand-ins, run the firmware's own uITRON kernel natively (K-native), and drive the devices
through CPU-store doorbells. Every E143 address the lab names goes through `A()` (`src/fw/model.mjs`), which translates
it to the running model's build (`src/fw/ports.mjs`, written by `bin/port.mjs`). It throws for an address the port has
not seen ("The port's address tables and their gate").

`Player` / `PlaySession` (`src/lab/player.mjs`, `src/lab/play.mjs`) turn inputs into lab operations. One router
(`PlayApi`, `src/lab/playapi.mjs`) serves a node host (an HTTP main thread plus a `worker_threads` lab running
`Player.run`, `host/`) and a browser host (a page plus a module Worker running an async driver, `web/`). A JSON-lines
debug protocol (`src/debug/`) serves `bin/debug.mjs`. A session emits sound for its host's page only where the host
plays it (`src/lab/audio.mjs`: PCM events the Player hands over after each tick, `GET /api/audio` on both hosts).

Verification has three parts: emu's own regression reference (`bin/golden.mjs`, `golden.json`: every scenario reduced
to screen, devices, stops and harness layers), the checks judged on their own exit status (`bin/checks.mjs`,
`checks/runs.json`), and the unit and regression suites with their fixtures (`test/`, the ISA vectors in
`test/fixtures/`, the checks' pinned data in `checks/fixtures/`). `bench`, `snapgate` and `webgate` compare a run
with itself (slicing, snapshot detours, the browser Worker against node).

Measurement sits beside verification: `bin/fwmap.mjs` (`fwmap/`) maps the main block statically into functions and
source modules, runs golden's workload with the machine's `coverage` option on (`OM_COVERAGE`,
`checks/lib/coverage.mjs`), and reports what ran per module and per subsystem block (the labels of
`fwmap/E143.labels.json`). The option is a hook in the core: `step()` and the interpreter's decode call the collector
with the pc, HLE's stub dispatch with the stand-in's name; null by default, so a run without it is unchanged.

```
hosts    web/  page.mjs <-> worker.mjs + Driver      host/  playcli (HTTP) <-> labworker (Player.run)      bin/debug (CLI, JSON-lines)
           |                                           |                                                    |
app      Player / PlaySession  ---- PlayApi (shared router) ----                                debug/Protocol -> Debugger
           |
labs     PlayLab < NavLab < MenuLab < TextDisplayLab < GuiMixin(DisplayLab) < DisplayLab < OsdLab < HLE
           |   hooks Map<rtaddr,[fn,name]>, stand-ins, Kernel/NativeKernel, rtos, irq, doorbell stubs; A() per model
harness  Simulator  (in-process gdbstub text: 'g'/'G'/'c'/'s'; Stats + HarnessDigest)
           |
machine  createMachine(): board address map, device wiring, cont/resume/step, snapshot/restore, generation guard
           |
core     cpu.mjs (R, S, step)   interp.mjs (decode cache, run, TB-look irq timing)   mem.mjs (page tables, buffer, DIRTY)
         wcore.mjs (run()'s inner loop in WebAssembly)   warm.mjs (every form run once before the first machine)
dev      intc  timer(+Clock)  vsc/vsccompose  engine  bus  stub  scpu   (debug windows + doorbell MMIO in guest space)
           by board: img*, pwrdom, cic (ciccodec), encoder, uart, vdec (h264), nand, c3d, dspeng, dml (dmlnet:
           its network, src/lab/mdetnet.mjs), pdt, ems1 (ems1match), lensssc, mec, stbunit, dpc, gio,
           linkpins, ca53, timer2, adc, suspend, pfc, rawnr, imgdev   by option: hdmi, dwc3 (usb), audio (audiosca),
           ispins, snor, venc (h264enc, cavlc), camfe (camdma, camsync, camae, mecwave), ndsp/ (the E143 family's DSP core,
           src/lab/dspmodel.mjs)   a boot's machine alone (bin/boot.mjs): bootreg, bootknown, persio, ca53lz4
scene    src/lab/scene.mjs (S-SCENE), its drawings scenepark, scenerace, scenesubjects (shapes: scenedraw), its light's colour scenelight, its noise scenenoise, a user's picture scenephoto, Bayer frames rawscene
sub-CPU  core/m4/ (Cortex-M4; reference and decode-cache tiers)  core/m4/periph/ (STM32L4 peripherals, board, Stm32l4 machine)   apart from the lab: bin/m4smoke, bin/scpu
support  fw/ (olyfw, labfw, models, ports, xmap, facts, board)   util/ (bytes, hex, show, equal, parse, tally, tracejson)   trace/   debug/
verify   test/ (bin/test.mjs, bin/test-pure.mjs, fixtures/)   checks/ (runs.json, fixtures/)   scenarios/   golden.json   bin/*gate
measure  bin/fwmap.mjs + fwmap/ (static map, coverage via createMachine's coverage option, report by module and block)
```

## The port's address tables and their gate

`bin/port.mjs` fills the table `A()` reads. The port sees text: the 8-digit hex literals of `src/` except `src/util`,
`src/core`, `src/fw` and `src/machine.mjs` (`src/fw/portlits.mjs` `isPortedFile`, `LIT`, one rule for the port, `A()`
and the gate). `src/fw/ports.mjs` says what the port did with every address it saw:

| Export | An address in it | `A()` |
|---|---|---|
| `PORTS[model]` | moved, or null | the body's address, or the `0xFE......` sentinel `refuseUnmapped` refuses |
| `SAME[model]` | seen, E143's own value on this body too | E143's address |
| `KEPT[model]` | of `SAME`, a DRAM address nothing places (`src/fw/place.mjs` `kept`) | E143's address |
| none | in E143's build (`inBuild`: the image, the flash library, the two DRAM views), never seen | throws, with the command |
| none | anything else: a register, a core's local RAM (`0x97000000`), a constant | the value |

`test/test_portgate.mjs` (in `bin/test-pure.mjs` and `bin/test.mjs`; about a second, no firmware) reads the code of
`src/` without its comments, strings and templates' text (`codeOnly`) and fails, with the literal, the file and line,
the bodies and the command, on

- an address in neither `PORTS` nor `SAME` of a ported body: `node emu/bin/port.mjs CODE...`, or `all`;
- an `A()` argument the port cannot see: computed, or a literal of other than eight digits;
- an address given to `A()` from a test, a check, a host, a page or `src/fw/facts-const.mjs` that `src/` does not name
  too, by literal or by constant, unless `OUTSIDE` lists it for that file (six tests, whose sessions run on E143 only);
- `A()` of a constant that is `A()`'s answer already, also through a short form such as `D(v)`: a second translation;
- a `KEPT` address of the code that `REVIEWED` does not list for that body with its reason;
- a row of `REVIEWED` for an address that has a place on the body, or that the code of `src/` no longer names.

A child process then takes `A()` through its cases on E147 and imports every module of `src/lab`, `src/dev` and
`src/debug` there. The controls plant each case in a copy of the sources or the tables. An offset from an address goes
outside `A()`: `src/lab/cpu1.mjs` `AVMDL` translates the address of the first of the 21 AVMDL id words and adds twice
the slot's index. The firmware loads that first word (`0x51669f7c`) and adds the index to the id (`0x51669f82`, D),
which gives the same: the 21 halfwords hold consecutive ids on all 19 bodies (X, their images).

**Kept variables.** `REVIEWED` lists 79 addresses. 38 are right as they are: patterns and register values, the A53's
windows, the lab's own IMG region, and on E146 and E147 the lab's scratch and HLS heap. The other 41 are E143 variables
without a place on some body, with the constant that names each and the bodies. Seven of them do not go through `A()`
(`resnand.mjs` `TABLES`); code that uses one of the rest there uses E143's address, for example `LENS_STATE`
`0xa32ca5f4` and the lens record's words (written, E129, E132, E145) or `EYE_WORD` `0xa32c1f44` (E129,
E132, E133, E142, E145).

**Open**

- The kept variables above: a rule or an override each, or `null` for those that no path needs (making them null in
  `src/fw/place.mjs` changes the tables of every body).
- `src/lab/take.mjs` `thr_takeover` (`--take probe`, control camapp 3, where S-TAKEPIC's route has not set it) calls
  `THR_TAKEOVER.set` `0x50bcecb8` and reads its word without `A()`; `camapp.mjs`'s own `thr_takeover` translates both. A
  literal used without `A()` is outside what the gate can see. Not run.

## The facts rules' searches

The rules of `src/fw/facts.mjs` find their code by searching a body's whole image, 20 to 32 MB. `bin/port.mjs` runs them
all, and every session start asks some of them again (`stageZeroCalls`, `queueBindInit`, `exposureParams`,
`objectNameId`, the calls' scan), as do a model switch and each test that opens a session. Node keeps their answers for
the stock image under `emu/out/rules/` (below); the web player works them out each time.

- **What it cost.** An E143 start made 26 searches for a string, a load or an object's name, each a pass of its own, and
  spent 1.4 to 1.6 s of its 6.1 to 6.7 s in the rules (X, a profile with the sampler at 0.5 ms). `Uint8Array`'s
  `indexOf` takes 36 ms for 32 MB even where the byte is rare, and 145 ms for `0x00`, which stands 4,870,985 times in
  E143's image (X, node 26 on an M4 Max).
- **One search.** `findBytes(img, pattern)` looks for the pattern's rarest byte, four bytes at a time, and compares the
  rest where that byte stands: 7 ms, 27 ms for `0x00`. The rarest byte is chosen by a count of every 61st byte, made
  once per image. `findString`, `loadsOf`, `wordsOf`, `halfLoads` (of a given word), `exposureParams` and `objectNameId`
  use it. A new rule should too, instead of a loop over `indexOf` of its form's first byte.
- **Marks of one kind are searched together.** `stageZeroCalls` finds its ten marks and their loads with three searches
  (the strings beginning `0_` and `QI`, the loads into a0) instead of twenty: a start now makes 9.
- **No index.** An index of the loads would make each later search a lookup, but would answer for the bytes it was built
  from, and the tests' controls change an image in place and run a rule on it again. The count only chooses a byte, so a
  stale one costs time and not a result. `callScan`, the older index of the calls, does keep its answer: a control that
  changes a call needs a copy of the image.
- **Result (X).** The same profile, old and new helpers in turn on a loaded machine: E143 1,573 and 1,373 ms in the
  rules before, 363 and 358 ms after; the searches and the calls' scan went from about 19% of the start to 4%. E118:
  382 ms before, 182 after. An image under 1 MiB (a test's, a `subarray`) is searched for its pattern's first byte,
  without the count.
- **Checked (X).** On all 19 images `readFacts`, `readPlacedFacts` and the other rules that take only an image, 89
  results a body in all, are the same with the old helpers and the new, thrown messages included. `test/test_facts.mjs`
  compares every search `readFacts` and `readPlacedFacts` make through `findBytes`, on each body, with a plain loop over
  the image (`onSearch` hands them over). Its controls: an answer one offset short is refused, an image changed in place
  is read as it is, and without firmware, patterns at both ends of an image at each alignment and length.

**Open.** Many rules still have loops of their own over `indexOf`, and `readFacts` still takes 6 to 10 s a body on the
loaded machine. They could go to `findBytes` one by one; the port and `test_facts.mjs` pay for most of them, a session
start for few.

## Design rules

- **Unported paths throw.** A device or harness path that is not modelled throws `Unported`
  with its source name. Devices log, write stderr and raise BUS on unknown widths, offsets or values instead of
  returning 0. Behaviour without firmware evidence is reported as an error or a fault, never guessed.
- **References stay independent.** The checks' references (`refs/`: the menu reference, font, settings, the OSD
  bitmap encoder and raster, the MT19937 generator with CPython-compatible seeding, the reference compositor, the
  ISA-manual expectations) import only `refs/`, and `src/` and `scenarios/` import neither `refs/` nor `checks/`
  (`test/test_pure.mjs` enforces both). A reference takes the lab's data modules (`src/lab/menudata.mjs`,
  `src/lab/resources.mjs`) as arguments, so it does not share the lab's code path.
- **No firmware and no run output is committed.** Firmware images, unpacked blocks, traces, device vectors and frames
  live outside git or under `emu/out/` (gitignored), or as sha256 manifests. What is committed from the firmware is
  small and derived: the register and name table `checks/fixtures/om1-vsc-regs.h`, the digests and short observations
  of `checks/fixtures/` and `golden.json`. The replayed scenarios' inputs (`scenarios/calls/`) carry call arguments
  only; the osd scenario's, which carry memory copied out of the image, are generated at run time. The browser player
  takes the firmware only from the user's own file.
- **The tooling fails loudly.** It fails on a missing scenario or input file, a stale trace, a format mismatch and an
  empty comparison, and every gate has negative controls that show it would catch a planted error.

## Ground truth

In order of authority:

1. **The firmware's own code, executed natively.** Wherever emu runs firmware code instead of a stand-in, the firmware
   decides. Every stand-in removed moves the lab closer to it.
2. **Silicon documentation.** The MN103 ISA manual (`BLOBS.md` says where to get it), the UDF spec
   (`docs/om1-udf-spec.md`) and the 5,322 ISA vectors in `test/fixtures/isa_vectors.json` (3,392 from GDB 15.2's
   `sim/mn10300`, 468 from that simulator corrected per the manual, 712 from the manual, 750 from the UDF spec). Where
   emu's model chooses something the manual does not say (TB-layout interrupt looks, undefined-flag tracking, faults on
   undefined results), the manual wins and the choice is recorded as an assumption.
3. **Camera observations.** Photos or HDMI captures of the rear screen and EVF, settings read back from a camera,
   timings measured on one. Nothing in the repository uses one yet; `docs/ROADMAP.md` "Hardware validation" lists the
   items they would settle.
4. **emu's recorded outputs** (`golden.json`, `checks/fixtures/`): regression baselines. They say what the lab did
   when they were recorded, so an unintended change is caught; they are not a specification. A change grounded in 1-3
   updates them with its reason (README.md "Tests").

## Strengths to keep

- **Memory fast path.** 64 KiB page tables (`RP` / `WP`) cover 4 GiB with one lookup per access. RAM write entry is
  enabled lazily. MMIO trace, watchpoints and the stub live only on the slow path (a watch demotes its page), so a
  disabled feature costs nothing on the hot path (`src/core/mem.mjs`).
- **Proportional reset and snapshot cost.** `DIRTY` tracking makes reset and snapshot scale with what was written
  (`src/core/mem.mjs`).
- **Self-modifying code and the decode cache.** Self-modifying code is invalidated by physical offset in 256-byte
  chunks using per-chunk version numbers (the `0x6` / `0xA` DRAM aliases share backing offsets, making invalidation
  correct by construction without reverse-list bookkeeping). The decode cache is structure-of-arrays typed arrays
  (monomorphic, GC-free), and `CODEPG` keeps non-code writes fast (`src/core/interp.mjs`). The SCPU's Cortex-M4 does
  the same with a version per 256-byte page of each backing buffer (flash and its boot alias share theirs): a write
  makes a code page's version new, and a decoded instruction hits only at the version it was decoded at
  (`src/core/m4/dcache.mjs`, `bus.mjs`).
- **One inner loop in WebAssembly, and nothing else.** `src/core/wcore.mjs` writes the bytes of a small module by hand:
  it runs decoded instructions that are register operations, fast-path RAM and ROM accesses, accesses to the on-chip
  SRAM or bit operations on a hardware semaphore, on the same registers and page tables (views of one
  `WebAssembly.Memory`, `src/core/mem.mjs`). It leaves before anything else (another device, a fault, a breakpoint, a
  due interrupt look, the budget's end) and `run()`'s JavaScript loop does that instruction, so no other part of the lab
  knows of it. In an E143 start 98.9 % of the instructions run in it (X, 2026-12-26). It is a second implementation of
  69 forms: `test/test_wcore.mjs` holds each to `step()`, and a change to `step()` or to a form must keep it passing. A
  machine with a mutant stays in the JavaScript loop, and so do calls, returns and PSW writes under a strict fetch
  guard, which has to see each of them run.
- **The loop's slots stand in the order the code first ran.** A slot (16 bytes) is given out when `decode()` first meets
  a pc, so the next instruction's is nearly always the next slot: the loop looks there first, and in an index by the pc
  (`HASH`) otherwise. The slots do not depend on the decode cache's places, so two pcs of one place no longer put each
  other out of the loop. Nothing in the loop tests whether a slot is current: whoever changes the code marks its slots
  (`killSlots`), by the 256 bytes written, by a core's own page at its switch, or by the bus window at its remap. The
  loop itself never writes a page that holds code. There are 2^18 slots (4 MB, with an index of 4 MB); when they run out
  they are all emptied. A live view takes about a fifth less CPU time for it (X, 2026-12-27; `docs/hle-gaps/4.2.md`
  4.2.24).
- **What stops the loop is kept rare.** With the loop in WebAssembly most of what was left was leaving it and
  coming back. Until 2026-12-27 E143 left it 2.18 million times in two lab seconds at rest, for 33.1 million
  instructions (X). The causes, and what was done:
  - 779,000 exits were pcs with no decoded slot, nearly all of them put out by another pc of the same slot. The decode
    cache has 2^18 places (8 MB) instead of 2^16 (the loop's slots were its places then); decodes at rest fall from
    799,000 to 257,000 on E143 and from 189,000 to 52,000 on E139 (X). Other hashes of the pc were no better.
  - About 650,000 were loads and stores of the on-chip SRAM, whose region is smaller than a page of the page tables.
    `mem.mjs` `PART` describes it and the loop reads it directly, except with a watchpoint, a strict range or the
    data-cache model on it.
  - 173,000 were the kernel's `bset` and `bclr` on a hardware semaphore. The loop does them on the semaphore's byte
    (`LOCK`, `LOCKS`). A device access first commits the time of the instructions so far, which can be seen only when an
    event falls due; a slice ends at the next event, so from the slice's start (`MachineTime.budget`) to its first
    commit (`sync`) the access need not commit. After that, under an MMIO trace, on a watched page and with the
    interrupt-hold watch the loop leaves. The lab's own trace of cores 1 to 3 passes over core 0, says so
    (`setMmioTrace(fn, true)`), and does not count. 127,000 exits stay: the other cores' and those after a commit.
- **The hooks' stops change by their difference.** An observed settings read hooks its return address and takes the hook
  out again, 2,600 times in two lab seconds at rest on E143. `HookMap` names the pcs that changed, `changedList()` changes
  the sorted list at their places, and `Simulator.run()` hands the machine the pcs that differ (`changeBreakpoints`), up
  to `HOOK_CHANGES` and `BP_CHANGE`; past those, everything is built anew. `test/test_stops.mjs` holds it to that.
  In all the main thread takes 20 to 22 % fewer cycles and 23 to 29 % fewer instructions than before, over a start, the
  live view, the menu, a picture, playback and a movie on E143 and E139; at rest 26 to 31 % fewer cycles, with a moving
  scene 10 to 14 %, at the start hardly any on E143 (X, 2026-12-27, medians of 4 runs a side by perf counters, Linux,
  performance cores). What is left at rest is the loop itself (26 to 31 % of the time), and with a moving scene the
  scene's drawing.
- **Warm-up.** V8 compiles `step()` and `run()` for the forms it has met and discards the code at the next new one.
  `src/core/warm.mjs` runs every form on a scratch memory before a realm's first machine (about 50 ms).
- **The image rules' answers are kept.** A start asks about 20 rules that scan the whole image. On node `ruleOf()`
  (`src/fw/rules.mjs`) keeps their answers in `emu/out/rules/` (`host/rulestore.mjs`), under the digest of the image, of
  V8's version and of all of `src/fw`, `src/lab`, `src/util` and `src/core`, for the stock image alone. A key must name
  every argument of its rule. `OM_RULES=off` runs every rule.
- **Precise faults.** Every instruction completes all its memory accesses before it writes registers, with a defined
  count rule, so the state after a fault is well defined and a retry is reliable (`src/core/cpu.mjs`). A 30,000-state
  `step()` against `run(1)` differential found no divergence and caught an injected mutant (`test/test_core.mjs`).
- **Sliced execution.** Budgeted `cont` / `resume` / `abort` give the same interrupt looks and stop points as one
  unsliced continue, the right base for a synchronous emulator inside event-loop hosts (`src/machine.mjs`).
- **Fail-loud lifecycle.** Generation, `live()`, a sticky HostStopped and `notPaused` guards still allow post-mortem
  reads (`src/machine.mjs`, `src/dev/intc.mjs`, `src/dev/vsc.mjs`).
- **Determinism.** `src/core`, `src/dev` and `src/machine.mjs` use no host time or randomness apart from the stats
  clock. Wall time enters only through injected clocks for stats and pacing. Checks draw from a seeded MT19937 with
  CPython-compatible seeding and draws (`refs/mt19937.mjs`). IRQs are a synchronous level model with an idempotent
  `setLine`. Session logs record `lab_ns` per input, and `--replay` turns idle off and replays by lab time
  (`src/lab/player.mjs`).
- **Clock model.** The lab clock is a pull-based discrete-event model (`next` / `fire` / `publish`) in integer ns with
  an "event in the past" assertion (`src/dev/timer.mjs`); with the `time` option, a device event scheduler is one of
  its sources and the instructions move it (`src/dev/sched.mjs`).
- **Reflective device snapshots.** New fields are covered automatically, unknown class instances are refused with a
  field path, and restore writes in place so external references stay valid (`src/debug/snapshot.mjs`).
- **Narrow device interface.** `{read, write, romdWrite, fetch, dbgRead, dbgWrite}` plus a BUS sentinel turned into a
  CPU fault. DMA goes through the bus's span checks with `markDirty` / `invalidateRange` (`src/dev/bus.mjs`).
- **HLE division of labour.** Firmware code runs natively (the uITRON kernel, the GUI tasks, the camera application,
  the OSD and VSC drivers, the settings store), and JS supplies named stand-ins and observers at the edges. Assumptions
  are checked against the image at install time (`is_call_to`, byte signatures, post-boot IVAR and KCB checks;
  `src/lab/play.mjs`, `src/lab/kernel.mjs`), and model facts are read from each firmware by rules (`src/fw/facts.mjs`).
- **Worker safety by injection.** `rom`, `createHash`, `clock` and `writeOutputs` arrive through `env`, and
  `test_pure` enforces purity on `src`, `scenarios`, `refs` and `web`. The container reader takes `read(offset, len)` and
  streams a 240 MB `.BIN`; the browser verifies the checksums and the model's digests and revalidates its OPFS cache
  (`src/fw/olyfw.mjs`, `src/fw/labfw.mjs`, `web/opfs.mjs`).
- **Transport-agnostic interfaces.** `PlayApi.handle(req)` serves both node HTTP and the browser Worker. The debug
  `Protocol` is transport-free JSON with typed errors that do not end the session, and trace-file switching is
  transactional (`src/debug/protocol.mjs`).
- **Host threading.** The node host keeps HTTP on the main thread and the lab in a worker, with SharedArrayBuffer flags
  and zero-copy frame transfer; the browser has one-frame-in-flight acknowledgement backpressure (`host/labworker.mjs`,
  `web/worker.mjs`).
- **Non-perturbing debugger.** `Debugger.attach` bypasses the Simulator's packet accounting, so attaching never
  perturbs Stats or the harness digests (`src/debug/debugger.mjs`).

## Session starts are not reused

Many tests start a body from the same state, so on 2026-12-26 it was measured what restoring a process's first start
could save in place of running it again. It is too little: an estimated 5.5 % of the suite's CPU time, 7.9 % if the
starts are compared loosely, where 15 % was the bar set beforehand. Nothing was built.

**How it was counted (X, the Linux host, faster core of the same day).** A loader hook wrapped the outermost
`Player.open_session` or `NavSession.enter` and recorded, for each start, its CPU time, helper threads included, and a
key: the model, the `Player`'s options, language, device and start tab, a digest of `env` (the image, the resource block
and the patch by SHA-1), and the process's `OM_*` variables. Labs a check makes without a session are not in the count.
63 of the 370 blocks `bin/test.mjs` then had ran, one at a time: the three longest (the caduceus-om3 releases, the
strict mode, the walks), 15 of the 88 others above 60 s in the `blocktimes.json` of that day, and 45 of the 279 up to 60
s, the last two groups drawn systematically from the list sorted by time and scaled up by it. The runs held 831 starts
and 9,573 s of CPU time.

| Estimated for the whole suite | CPU time | Share |
|---|---|---|
| all blocks | 29,700 s | 100 % |
| all starts, about 3,700 | 9,000 s | 30 % |
| starts whose key an earlier start of the same process had | 1,630 s | 5.5 % (95 % interval 2.9 to 8.0) |
| the same, counting only the options, the image and the patch as the key | 2,330 s | 7.9 % (4.9 to 11.0) |
| starts whose key only another process of the same block had | 570 s | 1.9 % |

The repeats' shares lean high: the restore was counted as free, and a key does not see what a test changes on the
session or a module by hand, nor whether the test is about the start itself. The looser key also calls equal what
differs in the card, the kept settings or the strict mode. The repeats are few because `bin/test.mjs` runs each body in
a process of its own and most further starts in a process have another option, often a control's (I, from the keys).
Adding the repeats across a block's processes, which a restore cannot reach without merging those tests into one
process, gives 7.4 % (10.7 % with the looser key).

**What a start costs (X, CPU seconds, medians of three runs; the third start is the second `restart` of one process).**

| Part | E143 first | E143 third | E147 first | E147 third | E122 first | E122 third |
|---|---|---|---|---|---|---|
| loading: node, the modules, the firmware files | 0.39 | - | 0.39 | - | 0.39 | - |
| the machine and the lab built | 0.22 | 0.02 | 0.23 | 0.02 | 0.12 | 0.02 |
| the kernel and display bring-up | 0.68 | 0.36 | 0.85 | 0.49 | 0.38 | 0.16 |
| the play bring-up (drivers, the other cores, card, lens) | 1.34 | 0.54 | 1.53 | 0.54 | 0.31 | 0.07 |
| the application to its screen | 0.21 | 0.12 | 0.19 | 0.14 | 0.16 | 0.09 |
| the first frame published | 0.33 | 0.26 | 0.42 | 0.29 | 0.03 | 0.01 |

A repeated start is by nature a later one of its process, and by the third a start costs less than half of the first
(X); V8 then has the code compiled and the image's rules are answered (I).

**What a restore would have to cover (X, E143 and E122 at the shooting screen).** The machine's own `snapshot()` takes
0.05 s and 80 MiB on E143 (0.02 s and 55 MiB on E122), its `restore()` 0.01 s, so the machine is not the obstacle. The
lab is: the player and the session reach 43,000 objects on E143 (10,400 on E122) without the devices, with 75 instances
of 63 classes (43 of 37) that the walker of `src/debug/snapshot.mjs` refuses, the first `session.img`; some 14,300
(12,800) more objects are reached only through closures. With the machine alone restored after MENU, MENU and S2, the
same keys fail: on E143 at the first MENU (`S-HEAP: double free`), on E122 at S2, after two steps equal to the first
run's (`REC_FILE (task 33) is not waiting on its input`). Of the 26,000 primitive variables in closures read through the
inspector none of the lab's changed over these keys (a counter planted as the control did, and on E122 the rule store's
`fresh` flag), so the lab seems to keep its state in objects (I). Whether a restore of all of them could be exact was
not tried (?).

**Open.** If the suite's processes are ever merged by body, the share to gain changes: all starts together are 30 %.

## Open findings

An architecture review listed the findings below, numbered F01-F40 and C01-C05 (`docs/ROADMAP.md` cites them by number);
three findings about verification code that has since been removed (F33-F35) are left out. The work on the open ones is
planned in `docs/ROADMAP.md` "Emulator architecture".

| Finding | Status |
|---|---|
| F01 CPU, interpreter and memory are realm singletons | open, conditional: one machine per realm suffices today |
| F02 the lab drives the machine through gdbstub text, and the harness digests hash that traffic | partly fixed (2026-11-26): `Simulator` adds a binary register fast path and `HLE` caches incremental breakpoint tables (~1.4x–2x speedup alongside F28's versioned decode cache); a full typed machine port is roadmap phase 2 |
| F03 interrupt delivery follows a TB-layout look model, not instruction boundaries | fixed (2026-12-14: the look model removed, below); an undecidable case first stopped killing the machine; phase 3 opt-in (2026-12-01): the machine option `acceptAny` (`bin/session.mjs --irq any`, `OM_MACHINE=acceptAny=1`) looks at every instruction boundary with no TB-layout refusal, and the labs' kernels open the gate wherever PSW IE and IM allow, CPU 0's stand-in stubs excepted (H-IRQSTUB); A-ACCEPT, A-ENTRY and A-RTI-WINDOW settled in the ISA spec 11.6. On E143 (start, S1, S2) every record equals the default's and 181 of 10,580 CPU 0 acceptances move into the tasks (X, `test/test_irqany.mjs`). Default since 2026-12-02: `createMachine`, the Simulator, `bin/session.mjs`, `bin/play.mjs` and the browser player (`--irq any`, `?irq=any`) accept at every boundary, H-IRQSTUB in the stand-ins; the TB-layout model and H-IRQGATE stayed selectable (`--irq tb`, `OM_MACHINE=acceptAny=0`) for `test/test_irq.mjs` and check_irq's harness mutant. Sessions on E143, E146, E139, E118, E120, E122 and E144 (start, S1, S2, PLAY, MENU) give equal records under both; on E147 four steps end one TFT frame (16.68 ms) apart, because H-IRQGATE held the timer interrupts raised during a DISPLAY run's vsync wait until the idle point, which put that run's OSD engine work one frame later (FIDELITY 2.1, X). Removed (2026-12-14): nothing but the model's own tests relied on `--irq tb` (D: every use in `emu/` and `docs/` read; no recording, golden session or check runs under it; the scenario recordings hold inputs only and replay on the default, and check_perf's fixed count is the default's), so the look model went from `src/core/interp.mjs` (`tbPosition`, `TB_MIN`, the TB-start record, refusals a-e and `TbUndecidable`, the `undecidable` stop kind), `src/core/mem.mjs` (the I/O and code-store rings), `src/core/cores.mjs` (their per-core copies), `src/machine.mjs` (the `acceptAny` option, the PERF2 builtin pcs that only refusal d read) and the labs (`setBuiltins`, H-IRQGATE, gate mode 1 at the kernel boot), with `test/test_irq.mjs`; `--irq` keeps `any` as its only choice so recordings that name it replay, and `tb` or `OM_MACHINE=acceptAny=0` is refused. `test/test_irqany.mjs` keeps the refusals' cases against the one-instruction mode, and check_irq's harness mutant is gate mode 1 at the idle point, which the I4 menu session's gate-mode-2 assertion catches (X). Interpreter code 168 lines out, 47 in (`git diff --numstat`); the speed-up is not measured (?). FIDELITY 2.2. Open: a debugger step accepts no interrupt, so under acceptance at every boundary a step can pass one where a continue would accept (`emu/README.md`, the debug API's `step`) |
| F04 harness device commands travel through a single-stepped guest store | open, phase 2 |
| F05 device configuration lives in debug-window bytes without write notification | fixed (2026-11-26): `src/dev/vsc.mjs` tracks `curLineNs` per channel and rebases `frameStart` in `chanSync` when `LINE_NS` or `LINE_NS_EVF` changes on a running channel (`test/test_vsc_rebase.mjs`) |
| F06 the machine owns no simulated time; the lab clock moves only through VSC doorbells | partly fixed (2026-12-01); the default of the player, the web player, `bin/session.mjs` and `host/session.mjs` since 2026-12-03, and of `createMachine` itself since the same day's next round (below; `--time lab` and `OM_MACHINE=time=lab` keep the lab clock alone): with `createMachine`'s `time` option (`bin/session.mjs --time machine`) CPU 0's instructions move the lab clock at a stated rate (A-INSNTIME), the device event scheduler (`src/dev/sched.mjs`) holds the devices' own events and the timer units (`src/dev/timer.mjs`, `src/dev/timer2.mjs`) run on it; E143 reaches the shooting screen with it (`test/test_mtime.mjs`, `docs/om1-intc-timer-spec.md` section 6). Across cores (2026-12-02): every core's instructions move the clock (A-CORETIME: one timeline, the cores' turns in sequence), another core's turn is sliced where events fall due, and an interrupt request rising for an asleep core is a scheduled event that wakes it before CPU 0's next instruction (A-COREWAKE: IPIs and device lines alike); E143 with CPU 2 native runs the open, S1 / S2, the menu and playback with it, also with `--irq any`, every step's GUI state and frame equal to the default's (X). The pull sources of the lab clock (VSC, DML, PDT, EMS1, imgpro, imgpipe, audio, A/D) already run on machine time through the clock's `next()` and the commits; SD and DDC complete at once, with no firmware timeout to schedule (spec section 6). The player and `--replay` (2026-12-02): `bin/play.mjs --time machine [--insn-ns NS]`, the web player's `?time=machine`, `bin/session.mjs` and `host/session.mjs` all pass it as a Player option (`Player.opts()` names it only when not `lab`; `PlaySession` makes the machine's time option of it), session.json's args record it, and a `--replay` of a session.json naming another time is refused (`replayTimeRefusal`); a replay under machine time puts the inputs in the same order and GUI states, each up to a few us after its logged lab time (X: 3,620 ns, an idle slice ending at an instruction boundary past its target), so it is not bit-exact (`test/test_mtime.mjs` mtimeReplay). Re-measured on the current defaults (X, 2026-12-02, CPU 2 and CPU 3 native, `--irq any`): E143's open, S1 / S2, the menu and playback took 295.6 M instructions (CPU 0 264.6 M, CPU 2 16.3 M, CPU 3 14.8 M), 591 ms of the 13.38 s (13.08 s on lab time), 86,036 events of which 25,819 core wakes; the same GUI states and frames as on lab time for that path, the EVF with the eye switch, the dials and the mode dial, power off and a restart, a menu walk, `--camapp 3` with S1 / S2 and playback, `OM_EMU_DISPLAY=task`, and on E146, E147, E118 and E129 (open, S1 / S2, menu, playback); the live player keeps pace 1. The default (2026-12-03): `PlaySession`'s `time` defaults to `machine` (`src/lab/play.mjs`), as do `bin/play.mjs` / `host/playcli.mjs`, `bin/session.mjs` / `host/session.mjs` and the web player (`web/args.mjs`); `Player.opts()` names `time` only when it is `lab`; `createMachine`'s own `time` option then stayed null by default; since the next round it defaults to `TIME_DEFAULT` (`src/machine.mjs`; `time: null` is lab time, `OM_MACHINE=time=lab` for the checks, `bin/run.mjs`, `bin/nav.mjs` and `bin/debug.mjs`), so the raw machine, the Simulator's nav labs, the checks' labs and golden's nav sessions run on machine time too; the kernel lab's stop on two interrupt levels presented together at the idle point (`strict_levels`) holds only on lab time, the CPU's level priority deciding on machine time as in the time mode, and the check units whose references count lab time from the lab's doorbells alone run on lab time (check_irq I7 and I9, check_display's register level). H-LABWAIT (`src/dev/sched.mjs` MachineTime.hold, `src/lab/kernel.mjs`): the lab's own code in its waits moves no time (the idle point's signal and the lab task's return, its next wait call to the idle point when nothing ran since, the step records' GUI-state readings and the debug API's call op; the other cores take no turn in it), the lab's RUN_TO_EVENT is rung one instruction's time short of its limit (its own store takes that time), and S-EXPOSE plans after an input but not after a wait token; with both a `--replay` is bit-exact under machine time (X: E143's S1 / S2 session's four key inputs at exactly their logged lab times, before 3,620 ns late; `test/test_mtime.mjs` mtimeReplay). With K-DISPVSYNC (the DISPLAY task's vsync waits in the kernel, `src/lab/disptask.mjs`, the default) the idle point's moves of lab time while such a wait is open (`idle_time`, in a settle and a step's `vsync_rest`) are the same RUN_TO_EVENT: under machine time they run to the lab clock's next device event (the scheduler's or a pull source's), ending one instruction past it as every ELAPSE run an event stops does, never a jump of the lab clock of their own, so a session whose WAIT steps settle on with the wait open and a `--replay` whose one wait runs through it meet the firmware at the same instruction (X, 2026-12-03: mtimeReplay's session, 74 blocked waits, 785 idle moves, the keys at their logged lab times). Holding the lab's doorbell stores instead stopped E142's open and E120's menu format with an IRQ presented and not accepted at the idle point (X; why is ?), so none is held. The rate stays A-INSNTIME, 2 ns per instruction (I): the firmware's clock code names a 576 MHz PLL K (`[Caution]PLLK != 576MHz!!!`, printed from `0x50063fb1` for clock 25, D) and has a `per_sysclk_change_cpu_clk`, but the CPU clock it selects and the cores' cycles per instruction are not read (?); `docs/om1-intc-timer-spec.md` section 6. The tests the default moves are listed in `docs/ROADMAP.md` phase 4. Open: the rate measured (phase 5), why a held doorbell store leaves an IRQ unaccepted at the idle point |
| F07 the product runtime reproduces CPython, glibc and http.server behaviour | fixed: plain JS values throughout (`src/util/py*` is gone, `test/test_pure.mjs` keeps it so), plain JSON on the HTTP API and in the session logs, node's own errors and stacks |
| F08 the checks report bare boolean predicates (`checks/lib/pred.mjs`) | fixed: every comparison is `eq(got, want)` (`checks/lib/eq.mjs`); per site results with the first failing pairs, beside the RNG tape, in each run's output directory (`bin/checks.mjs`) |
| F09 no firmware-free test tier | fixed: `bin/test-pure.mjs` |
| F10 hosts classify errors as "lab error or crash" | fixed: the browser Worker fails the session on `Unported` / `HostStopped` and a restart recovers |
| F11 firmware facts are literals spread across modules; node entry points did not validate the image | fixed: node loads refuse an image that is not the model's; facts are read by rules (`src/fw/facts.mjs`) |
| F12 hooks are a flat address-keyed Map any layer rewrites | partly fixed (`hook()` refuses the wrong address notation; `wrap()`); an owner-aware registry is phase 2 |
| F13 every entry point hand-builds an untyped env bag | open, phase 2 |
| F14 one Player, two loop shapes, with hosts reaching into Player internals | open, conditional |
| F15 dependency direction is unconstrained and inverted in places | partly fixed (2026-11-26): all circular dependencies in `emu/src/` are eliminated (`src/dev/vscdefs.mjs`, `src/lab/patchaudit.mjs`) and enforced at 0 cycles by `test/test_cycles.mjs`; broader layer-direction rules stay open, conditional |
| F16 instruction semantics are implemented twice, with hand-maintained derived lists | partly fixed: `test/test_core.mjs` runs the two in lockstep and checks the length and transfer tables |
| F17 lab features form an eight-class inheritance chain | signature drift fixed; composition instead of the chain is phase 2 |
| F18 negative-control mutants are compiled into product code | open, phase 2 |
| F19 machine options travel through a realm-global array and import side effects | partly fixed: the Simulator passes `env.machine` (`mutant`, `oneInsn`, `coverage`) to `createMachine` and `OM_MACHINE` (and `OM_COVERAGE`) is parsed at first use; the options still travel in the untyped env bag (F13) |
| F20 board and SoC constants are hard-coded across core, memory and interpreter | largely addressed by the multi-model work: per-model boards (`src/fw/board.mjs`) and address tables (`src/fw/ports.mjs`) |
| F21 devices self-register into the global address table; the lab stub is special-cased | open, conditional |
| F22 the debug-window and doorbell ABI is defined on both the device and the harness side | open, phase 2 (`src/dev/vscdefs.mjs` deduplicated device-side VSC constants; remaining device/harness debug-window ABIs are phase 2) |
| F23 no single owner of machine state | open, conditional |
| F24 snapshots are live object graphs; lab sessions have no checkpoints | open, conditional: measured 2026-12-26, a restored start would save about 5 % of the suite's CPU time ("Session starts are not reused") |
| F25 every snapshot copies the ROM view and all eagerly dirtied windows | fixed (2026-11-26): `memSnapshot` / `memRestore` skip unmutated read-only `K_ROM` pages (`test/test_mem_snapshot.mjs`) |
| F26 the only instruction clock is a register the harness rewrites | partly fixed (2026-12-01), opt-in: with the `time` option the machine counts the instructions itself (`timeState().retired`, every core's since 2026-12-02, `timeState().per` by core) from the counters' value at each run's or step's start, so a harness write of register 15 moves no time (`test/test_mtime.mjs`); register 15 itself is unchanged. Since 2026-12-02 the player's and the web player's `--time machine` count the same way (the summary's and the status's stand-ins name A-INSNTIME), and since 2026-12-03 that is their default and `createMachine`'s (F06); the lab's own wait code and the debug API's calls are not counted as time (H-LABWAIT, `timeState().held`) |
| F27 one device interrupt can be delivered by two different mechanisms | open, phase 4 (native delivery). Inventory (2026-12-02, `emu/FIDELITY-NOTES.md` 2.4): the lab-delivered sources of the kernel stand-in's `deliver` are the VSC channels' vsync IRQs 48 / 50, the OSD engine's 310, the audio port's 43 under H-AUDTIME and the DML's 285. Re-measured (X, 2026-12-02, on the current defaults; E143's open, S1 / S2, menu and playback; a wrapper counting `_deliver`'s own handler calls apart from its native syncs, and the controller's presentation trace): the lab delivered only IRQ 50 (80) and 48 (3) with `--time machine`, all inside display runs: 80 at the vsync OlyEvWt stand-in (its flags 0x104 and 0xb7) and 3 at OlyTaSS's ADVANCE; on lab time 79 and 4, with `--time machine` plus `OM_EMU_DISPLAY=task` 77 and 3 (IRQ 50 77, 48 3); IRQ 50 came 699 to 705 times through its vector, 310 (165 to 168) and 43 (4) only through their vectors, among about 19,200 CPU 0 acceptances. The earlier count of 43 as lab-delivered is not reproduced (a count that takes in `_deliver`'s syncs of the native log shows such stray IRQs, X). Machine time removes none of the 83: the stand-ins that take them move the clock themselves inside a display run that cannot dispatch away (C04), with the DISPLAY task too; retiring them is the vsync wait running natively in a display run on a firmware task (K-DISPTASK's), the DISPLAY task's work. Since 2026-12-03 the DISPLAY task's own vsync waits block in the kernel (K-DISPVSYNC, `docs/hle-gaps/4.1.md` 4.1.20), and since 2026-12-24 the CHANGE task's on E143, E146 and E147 (4.1.54); the stand-in's wait stays in display runs, in the lab's own OPEN (H-DISPSEND) and for the other tasks. The lab's deliveries were not counted again after that (?). The handler calls of unmodelled devices (PER_SIO, the slave ASIC's file side, the power task's completions, the hot shoe, CPU 3's MDET service) stay until those devices exist |
| F28 the decode cache helps only inlined forms | partly fixed (2026-11-26): `src/core/interp.mjs` replaces SMC reverse lists with 256-byte chunk version numbers, paired with `HLE` incremental breakpoint caching and `Simulator`'s binary register fast path (~1.4x–2x speedup); expanding cached forms stays open |
| F29 error classification uses several overlapping mechanisms | fixed (`FirmwareError` is a `RuntimeError`; the class tree is tested) |
| F30 status, frame and log synchronisation is implemented twice | open, conditional |
| F31 the debug API cannot attach to a running session | fixed: the live route (`src/debug/live.mjs`: debug inputs on the play session's queue, `POST /api/debug`, `bin/debug.mjs --attach`); its limits in `docs/ROADMAP.md` "Debug API follow-ups" |
| F32 a tick or continue cannot be cancelled from inside | open, conditional |
| F36 harness-owned guest memory is scattered constants with no guards | depth guard added; the scratch layout is unchanged |
| F37 VSC register tables load lazily from fixed image offsets | comment fixed; open, conditional |
| F38 IRQ line updates are mixed into view publication | open, conditional |
| F39 scenario runner and play workload exist in both `bin/` and `web/` | open, conditional |
| F40 the checks and gates hard-code Linux facilities | fixed (2026-11-26): `bin/checks.mjs` `--measure` detects GNU vs BSD/macOS `/usr/bin/time` portably (`test/test_checks_time.mjs`) |
| C01 the CPU stops on every exceptional event and has no architectural exception path | partly fixed (2026-12-01): the strictness faults (undefined flags, the PSW write window, reserved PSW bits, DIV/DIVU by 0 and overflow, the UDF float specials) are named assumptions in `src/core/cpufaults.mjs` behind `--cpu-faults strict\|lenient\|report` (strict stops as before; lenient, the default since 2026-12-02, completes them and counts the hits in the play status and session.json's `cpu_faults`; `emu/FIDELITY-NOTES.md` 3.2, `test/test_cpufaults.mjs`); since 2026-12-02 the memory-model artefacts of `emu/FIDELITY-NOTES.md` 3.6 too: lenient makes CPU 0's page 0x5000 its local RAM (A-FLASHRAM, D: the firmware stores there on every core), stores the interrupt entry's pushes as `step()`'s stores (strict keeps QEMU's silent drop) and fetches through the bus window from a live-view range (A-LVFETCH, I); a session's step records carry the hits it met (`cpu_faults`), and E143 from boot through S1, S2, the menu and playback gives the same records under both modes with no hit (X, `test/test_cpufaults.mjs` lenientSession). Lenient is the default since 2026-12-02 (`createMachine`, the Simulator, `bin/play.mjs`, `bin/session.mjs`, the web player; no stock session hit an assumption at the change, but E144 with an exFAT card hits A-CPU-DIV0, X; since then E147's start takes A-FLASHRAM 35 times, E118's movie record time A-CPU-DIV0 and E145's compass task A-CPU-UNDEF, X, `emu/FIDELITY-NOTES.md` 3.2, 3.6), strict pinned where the faults are the point (check_isa's vectors, check_irq, check_perf's stepped runs, `bin/debug.mjs`, the start probe; `emu/FIDELITY-NOTES.md` 3.6, `docs/ROADMAP.md` phase 3). Exception entry for the faults that remain (undefined encodings, misalignment, bus faults, TRAP) is not modelled (`docs/ROADMAP.md` phase 3, otherwise done); since 2026-12-23 `--cpu-faults report` runs the firmware's own NMI handler for the text of a trap (`src/lab/nmi.mjs`, `emu/FIDELITY-NOTES.md` 8.4), and no exception is delivered |
| C02 the SoC has four CPUs; emu structurally has one | partly fixed (2026-11-26): CPU 2 runs natively by default on E143 (`--cpu2 auto`, `src/core/cores.mjs`, `src/lab/cpu2.mjs`) with multi-core `snapshot()`/`restore()`, retiring `S-CPU2` and `S-AUDCPU2` (opt-in via `--cpu2 stand-in`); CPUs 3 and 1 followed on E143 (2026-12-02), and all three run by default on E146 and E147 (CPUs 2 and 3 2026-12-05, CPU 1 2026-12-23, `docs/hle-gaps/4.6.md` 4.6.27); since 2026-12-24 CPU 1 runs natively without a native CPU 2 on E137, E144 and E148 where asked for (`--cpu1 native`, H-CPU1ALONE, 4.6.39), to its command loop and the calls posted to it, not its boot-stage tasks, except the C3D driver's C3D_EXE and C3D_UPDATE with `--c3d model` (H-C3DBOOT, `docs/hle-gaps/4.12.md` 4.12.2); CPU 2 there and the other bodies' secondary cores remain open; the other cores' reset entries (CPU 0's stores to the start-address registers `0x98d00140..148`) are read by rule on all 19 bodies and the head's release word on 18 (not E125, whose head has another form; `src/fw/facts-cores.mjs` coreStarts, coreRelease; X: `test/test_corestart.mjs`, against values known without the rules on E143, E146, E147, E137, E144 and E148, by the CPU count alone on the others; the word releases CPU 2 of E118, E120 and E122 by its 0, the cores found waiting on the other bodies by a value that is not 0), the first step of bringing them up on bodies without E143's addresses; Cpu1Alone starts from them |
| C03 no hardware anchor below the ISA level | open, phase 5 (camera evidence) |
| C04 K-native runs firmware task bodies on harness stacks, outside kernel scheduling | partly fixed (2026-12-02), the default on every body since 2026-12-23 (`docs/hle-gaps/4.1.md` 4.1.52; `OM_EMU_DISPLAY=auto`; `lab` keeps the runs): the DISPLAY task runs as a kernel task scheduled by the firmware's kernel, its queue posted and drained natively (K-DISPTASK, `src/lab/disptask.mjs`); the lab's one remaining command, the start's OPEN, is the firmware's synchronous send on the lab task (H-DISPSEND), and S-DISPQ keeps only the replies to queue 6; the start, S1, S2, playback and the menu (E143, E146, E147), 4.1.9's race, `--cpu3 native` (no S-DISPQ3) and the `--hdmi on` plug (the line time at cmd 45's end on the task) give the lab runs' frames (X, `test/test_disptask.mjs`; `docs/hle-gaps/4.1.md` 4.1.9). Control camapp 3 with `--hdmi on` runs on the task since 2026-12-03 (A-HDMIDDCW, `docs/hle-gaps/4.1.md` 4.1.22). DISPLAY_CHANGE runs as a kernel task on E143, E146 and E147 since 2026-12-24 (K-CHGTASK, 4.1.54). Open: the touch task's loop in a display run (S-TPSEND), then the other stand-ins (phase 4) |
| C05 no standard reverse-engineering endpoint | open: an RSP endpoint only if someone needs gdb |
| N1 `PlaySession.trim` cut the interrupt controller's log while the kernel still indexed it | fixed |
