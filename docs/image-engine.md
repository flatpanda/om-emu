# The image engine and its jobs

The image engine is the camera's programmable DSP. The main CPU hands it jobs: a program of 320-bit microcode words
and a parameter window. The engine emulator in `emu/src/dev/fenykl/` runs those programs. It is a port of the
emulator in atx's [fenykl](https://github.com/atx/fenykl) (MIT), which decoded the microcode and
measured its timing on cameras. The rules, the datapath, the stream engine and the timing are his work. The port
follows his Python line for line and gives the same result and state on every call his own test suite makes
(`tools/fenykl/README.md`).

Wired are the E-M5 III (E137), whose jobs 0 to 10 run through the firmware's own code (`emu/host/dspjob.mjs`), and the
copy of the PEN-F, E-M5 II and E-M10 II (E122, E118, E120), whose engine has one slot and an interrupt
(`docs/model-survey.md` finding 204). No lab session runs a job's program by itself yet: where the OM-1 family's paths
submit jobs (focus stacking, Live Composite, High Res Shot, Live ND, Live GND) the lab stands in for the job's work, and
the hardware copy is stood in or not run.

## How a job runs

| Step | E137 (notation) | What it does |
|---|---|---|
| wrapper | one per job, `0x502f72e1`..`0x502f75a3` | reloads the program if the reload mask asks, then calls the submit with the job's record |
| submit | `0x502f75cb` | copies 17 words of the record into a packet and posts it to CPU 1 (caught here as S-DSPJOB) |
| start | `0x502f8539` | calls the job's setter from the table at `0x61e92ff0` |
| setter | one per job | writes the program address to E+`0x200010`, the parameters into the window E+`0x0000`..`0x1fff`, and E+`0x800004` = 1 to go |
| status, finisher, stop | `0x502f8484`, `0x502f8468`, `0x502f8429` | read the slot, complete the job and clear the slot |

E is `0x9d000000` for slot 0 and `0x9e000000` for slot 1. The window is the engine's local memory. The programs
live in the `.BIN`'s block `0x106`, in a table of 16-byte entries {flash address, size, 0, 0} at `0x45b20020`
(`emu/src/fw/dspbank.mjs`). The boot loader copies them to DRAM, which the lab does not run, so `DspJobs.open` puts
each one at the address its setter writes.

```js
const s = await openSession({ model: 'E137', tokens: ['wait:100'] }); s.run();
const d = await DspJobs.open(s, { bin: fs.readFileSync('fw/old/OLY_E_137_1700_0000_0000.BIN') });
d.put(0xae000000, src);
const r = d.run(8, record);         // record: +8 source, +12 destination, +16 length
r.jobs[0];                          // stop, steps, us, wrote, unknownBytes, trace, refused
```

With `trace: true` each job's record names the first values the model could not work out, the word that wrote each
one and why.

## The E-M5 III's jobs on the emulator

| Job | Used by (caller) | Record | On the emulator |
|---|---|---|---|
| 0 | AF image processing | setter writes E+`0x400000`.. | its setter traps in the lab |
| 1 | two callers, frame and rectangle | | halts at once on its setter's window, timed |
| 2 | Live Composite, full-sensor combine | +8..+20 and +48..+60 buffer pairs, +28 mode, +64 aux | a full-size frame did not finish in 2 hours (E143's job 2, stood in: `docs/hle-gaps/4.3.md` 4.3.107) |
| 3 | focus stacking | 7 buffers, sizes at +36.. | stops: s0 head `0x4a` has no lane rule, and it stores through address registers set by an earlier job |
| 4 | focus stacking, motion-compensated warp | source, Y/Cb/Cr planes, vector field, sizes 4736 x 3616 to 4480 x 3360 | refused: the stream engine model loses its grammar on its transfers |
| 5 | focus stacking | 4 buffers, sizes at +24.. | runs, but its stores go to addresses an earlier job sets |
| 6 | focus stacking, merge | +8 a (and the output), +12 b, +16 weight c, +20 width, +22 height, +24 mode | **runs.** Mode 1 writes a + (b - a) · c / 128 per pixel, rounded, within 1, for c up to 128 |
| 7 | focus stacking, merge and final pass | 3 buffers, sizes and 2 parameters | reads local memory an earlier job leaves |
| 8 | the hardware copy (`CAvpiPcomMemToMemHwcpy`) | +8 source, +12 destination, +16 length | **runs.** Copies exactly, 128 KB per run |
| 9 | High Res Shot, 8-frame compose | | its setter stops on a command to CPU 2 |
| 10 | a still-path filter or resampler | +8 input, +12 output | halts, but s0 head `0x49` has no lane rule, so the output is unknown |

`emu/test/test_fenykl.mjs --jobs` checks jobs 8, 6 and 1, and holds the gaps of jobs 10 and 4 as they are, so a
model update shows up there. Jobs 3, 5 and 7 expect state from the job before them in the focus-stack order 4, 5,
3, 6, 7, so they can only run as a chain once job 4 does. `--copy` checks the one-slot engine's copy on E122, E118 and
E120.
