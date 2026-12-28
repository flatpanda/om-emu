> Status (2026-10): implemented by `emu/src/lab/menu.mjs` (store phase, `store='native'`), `emu/refs/settings.mjs`
> (offline decoder and reference), `emu/src/dev/scpu.mjs` (`om1.scpu`) and `emu/src/lab/scpudev.mjs` /
> `emu/src/lab/scpulink.mjs` (S-SCPUDEV, the sub-CPU at the far end of PER_SCPU's link, since 2026-10-23); checked by `emu/checks/check_nav.mjs`
> (groups 0-2b, 4) and `emu/checks/check_menu.mjs`. Consolidated from three analysis reports
> that are not part of this repository (settings store, event path, page 6 / EVF layout) and what the M6
> implementation read or executed (marked "M6"). Corrections to those reports are listed in section 9; the
> firmware's own names of the setting ids, and how the tools read them, in section 10.

# OM-1 settings store and the SCPU interface

Firmware = E143 v1.9 main block. Code addresses are disassembly notation (body offset + 0x50000000); data
addresses run-time (body offset + 0x60021020). Tags: **X** executed in the lab, **D** read from the code at the
cited address, **I** inference that a check tests, **?** unknown.

## 1. Result

The lab builds the camera's settings store the way a camera with blank backup memory and blank flash does: the
data-object registry bootstrap `0x50040aeb`, the property store's module init `0x503ee2d6` (since 2026-10-30; since
2026-11-23 as a step of the whole settings init chain `0x503dae30`, hle-gaps/4.6.md 4.6.9) and the settings-DB init
`0x503c5473` run natively on K-native, after DISPLAY OPEN and before the GUI task exists (X). The DB init takes its
blank-store path, which resets every id to the firmware's default table. A mode change recalls and commits the mode's
settings natively (section 2.2). Every settings read afterwards (the GUI's 0x50b7b618 included) is the firmware getter
on that store; the harness answers no settings read except S-PROP's property 4513 at its listed return sites (section
4), two of which are in the store itself. Menu writes go through the user-setting manager natively (section 5).

`check_nav` group 2b: the native getter equals the settings reference's (`emu/refs/settings.mjs`) prediction for all 27 ids the Setup pages read
(X, blank camera). Store init costs about 14 s per session (registry 0.4 s, DB init 13-14 s, with the GUI path's
property observer active; measured on the check runs).

## 2. Layers (D; STORE investigation, unchanged)

- Property store `0x503ee3bf(id)` / `0x503ee412(id, value)`: each id maps through a static table to an element of a
  data object: ids 0..2128 `{u16 kind, u16 index}` at `0x606217e4 + 4 * id`; 3000..3035 at `0x60623928 - 12000 +
  4 * id`; 4000..4022 kind at `0x606239e4 - 8000 + 2 * id` (`0x503ee5a9..0x503ee60c`, object cache `0xa31f426c -
  16000 + 4 * id`); 4500..4521 kind at `0x606239b8 - 9000 + 2 * id`; 10000..10111 at `0x60623a12 - 40000 + 4 * id`;
  15000..15287 at `0x60623bd2 - 60000 + 4 * id`. The index table `0x503ee740` covers only 0..2128, 3000..3035,
  10000..10111 and 15000..15287 and returns 0 otherwise, so 4000..4022 and 4500..4521 use index 0. Id 6000 has its
  own u16 cell `0xa31f2094`, checked before the slot map by the read `0x503ee3cd..df` (`movhu`) and the set
  `0x503ee430..44` (`movhu`). No default table or region row covers 4000..4022 or 6000.
- Element access `0x50041e7a`: width `kind & 3` (0 -> 4, `0x5003f78d`); `(kind & 7) == 4` u32, `== 2` u16, else u8;
  `btst 8,d3` at `0x50041e84` (mask 8, bit 3 of the kind) selects the sign-extending loads (`exth` `0x50041e9a`,
  `extb` `0x50041ea0`). Kind 0 = no slot, value 0.
- Data-object registry `0x5004092d(kind)`: 8-byte entries at `0xa32a990c + 8 * (kind >> 4)`; a missing object logs
  errlog `0x1c005002`. Objects are created by `0x50040990` from lists `{u16 kind, u16 count, data}`: the image list
  `0x600979e0`, then the stores F/B/E/M (layouts `0x600bcac4` / `0x60097964` / `0x600bef28` / `0x600e6034`, lists at
  layout + 8) and `0x628cc700` (`0x5004077c..0x500407da`).
- Descriptor DB `0x60615de4`, 1607 x 20 bytes, hashed by `0x503dad83` (lookup `0x503da999` -> `0x503dadda`):
  `{u16 id, u16 key, u32 *allowed, u32 *values or 0, u16 bytes, u16 element size, u8, u8 type}`. The hash appends each
  record at the tail of its bucket chain (id & 127, `0x503dadb9..ca`) in table order and the lookup compares the id
  only (`0x503dadef..f4`), so an id resolves to its first record in table order. 28 ids have two or three records;
  for 25 of them the u16 at +2 is 85, 128, 256 and the first record is the key-85 one (e.g. 3415: 61 allowed values,
  not the 41 of its key-128 record; 6, 1671, 1672 have no key-128 record). `0x503da999` does not read +2; a second
  lookup `0x503da9a2` -> `0x503dae04` walks the same chain and matches the id (`0x503dae1b..1d`) and +2 == d1
  (`0x503dae20..24`). It has 10 callers, among them the value mappings of custom objects with a key selector at +20:
  the getter (`0x503c5c91 calls (a3)`, key -> d1, `0x503c5c98` -> `0x503da8b8`) and the setter (`0x503c5cd7`,
  `0x503c5cde` -> `0x503da8e6`). The 18 ids with a key selector (2, 3, 4, 6, 17, 86, 140, 475, 490, 491, 1667..1672,
  2089, 2090) all have several records; the selector is `0x503c589b` (raw property 64, allowed 85/128/256, default 85)
  or `0x503c58b9` (raw property 141, 85/256, default 85) (D). That the keys are step sizes in 1/256 (85 = 1/3,
  128 = 1/2, 256 = 1; the key-85 list of id 3 is 0, 85, 170, 256, 341, 426, ..., that of id 2 the same steps from
  64256 = -1280 as s16) is I, not decoded. Who passes keys for the other 10
  multi-record ids (529, 612, 639, 894, 895, 1205, 1206, 3415, 3429, 3430) is ?. `check_nav` group 2b compares the lab
  lookup with `Settings.descriptor` (`emu/refs/settings.mjs`) for ids 0..16383 and the lab's key-selector ids (custom-object lookup
  `0x503c681f`, +20) with the settings reference; harness writes (SET, S-PERSIST, seeds) refuse key-selected ids. Those writes are raw
  (`0x503c49f7`, `0x503ee412`) and do not map through a key, but which raw values are allowed and what the getter
  returns for them depend on the keyed record. The type is
  the byte at +17 (`movbu (17,a0)` at `0x503da6a5`/`0x503da622`; 6 = group). The allowed list has bytes / element
  size entries, searched as u8 (size 1) or u16 (size 2) by `0x503da696`; other sizes are not searched.
- Getter `0x503c49ab` -> `0x503c5c26`: custom object (`0x605c4680`, 262 x 60, key selector at +20, see above) first;
  then by class
  (0 no descriptor: raw property; 1 group; 2 descriptor). For class 2 `0x503da5dc(id, raw)`: index of raw in the
  allowed list (`0x503da64c` -> `0x503da724`; not found or out of range -> 0, `0x503da736`), then the value table
  `[index]` if the descriptor has one (+8), else raw.
- Setter `0x503c6511(id, value)`: custom setter (+52), group, or `0x503c5c09` (`0x503ee8d7` copy, `0x503ee412`), then
  the notifications `0x503c693f`, the custom object's +24 callback and `0x503c71c0` (observers `(0x60357288)`,
  `(0x6035728c)`).
- User-setting manager (GUI side): singleton `0x50b7b5c3` (`(0x60361c10)`), get `0x50b7b618`, and two set paths (D):
  - raw: `0x50ac4afe(id, value)` -> `0x50ab51d5` (lock `0x50b7df71`, `0x503c49f7` -> `0x503c6511`, unlock
    `0x50b7df91`); the value goes to `0x503c6511` as given. The harness SET uses it (section 5).
  - value: `0x50ab51a1(id, value, flag)` (lock, `0x503c49b4` -> `0x503c5ca7`, `0x50b7dfd3` when flag != 0
    (`0x50ab51bd..c3`), unlock). `0x503c5ca7` maps the value to raw before `0x503c6511`: unchanged for an id
    without a descriptor (`0x503da932` == 0); through the keyed record `0x503da8e6` for an id with a key selector
    (`0x503c5cc2..de`); otherwise through the inverse map `0x503da603`, which returns the value unchanged when the
    descriptor has no value table (`0x503da60d..19`). The menu's vt+4 writes take this path (section 5).

### 2.1 The accelerometer's calibration objects (D; the use in docs/hle-gaps/4.7.md 4.7.3)

The accelerometer module and Level Adjust read these data objects through the camera-state read `0x500417da(kind,
index)` and write them through the setter `0x5004188b`; signed u16 elements (`kind & 7` = 2, bit 3 set), index =
pose 0..5 unless noted. The values are the image templates the lab's store holds (no flash data).

| Kinds | Store | What | Template |
|---|---|---|---|
| `0x4e7a`, `0x4e8a`, `0x4e9a` | F | factory pose table: x, y, z of the sensor at each pose, LSB (1 g = 16384) | the pose references: x (0, 16384, 0, -16384, 0, 0), y (-16384, 0, 16384, 0, 0, 0), z (0, 0, 0, 0, 16384, -16384) |
| `0x4eaa` | F | factory pose table: temperature, 0.1 degC | 250 each |
| `0x4eba`, `0x4eca`, `0x4eda`, `0x4eea` | E | user pose table (Level Adjust's Adjust writes it, Reset copies the factory table into it): x, y, z, temperature | x (0, 1000, 0, -1000, 0, 0), y (1000, 0, -1000, 0, 0, 0), z (0, 0, 0, 0, 1000, -1000), temperature 250 each |
| `0x4efa`, `0x4f0a`, `0x4f1a` (30 elements) | F | per axis x, y, z: element 24 the temperature calibration type (non-zero reads as 255: no compensation), 25..26 the coefficient (high, low halfword); `0x4efa[29]` = 5031 is one half of the correction's gate | 8192 each |
| `0x4f2a` (30 elements) | F | read by the temperature calibration (the adjust machine's ops 3 and 4, `0x5004abc3`, `0x5004b4e4`) and by `0x51814dab..`; not decoded | 250 each |
| `0x8bca` (5 elements) | F | element 0 / 10: the gauge's horizon offset in 0.1 degree, subtracted while Level Adjust has not adjusted | 0 each |

The correction's gate `0x5004b4a1` is open when `0x4e8a[0]` != 1000 and `0x4efa[29]` == 5031. On the templates it is
closed, so the gauge reads the raw sample, and Level Adjust's Adjust changes only the user table (X:
`emu/checks/check_level.mjs` L4 reads it back). Whether a camera's factory data open it is not known here (I: the
gate's name for "calibrated" is a guess from its use). The user table's templates (1000 for 1 g, signs opposite to the
factory table's for y) are what a blank store starts with; the code never compares them with the factory table but in
`0x5004aa9f`, which sets "adjusted" when they differ across gravity, and on the templates they do not.

### 2.2 The mode store and a mode change (D unless tagged; 2026-10-30)

Besides each id's property element, ids 0..2128 have a mode store of three data objects, whose data pointers the
store's module init keeps in three words:

| Object | Pointer word | Layout | Access |
|---|---|---|---|
| `0x85d4` | `(0x62a65e0c)` | the banks: 9 x 2 x 2129 u32, element `bank * 4258 + row * 2129 + id` | read `0x503ee82b(id, bank, row)`; `0x503ee7b3(bank)` copies bank `bank` into the rows, `0x503ee7ef(bank)` the rows into it |
| `0x8b64` | `(0x62a65e10)` | the rows: 2 x 2129 u32, element `row * 2129 + id` | `0x503ee85c(id, row)` reads, `0x503ee885(id, row, value)` writes |
| `0x8b54` | `(0x62a65e14)` | the working copy: 2129 u32, element `id` | `0x503ee8b1(id)` reads, `0x503ee8d7(id, value)` writes |

The setter's plain path writes the working copy with the property (`0x503c5c09`: `0x503ee8d7`, then `0x503ee412`;
section 2). The mode recall lists `0x605f9134` are rows of 12 bytes `{u16 a, u16 b, u32 *list, u16 n}` up to `a` = 0,
the list's entries `{u16 id, u8 row, u8}`: `0x503d9e3f(a, b)` copies each entry's row value into the working copy,
`0x503d9ea4(a, b)` the working copy into the rows. The mode-dependent defaults `0x605e9198` have the same row form with
8-byte entries `{u16 id, u32 value}`: `0x503da39f(a, b)` writes them into the working copy. The DB init's reset
`0x503d9cdd` resets every id (`0x503d9bf3`, which writes the default into the property, the working copy and both rows),
saves the rows into banks 0..8 (`0x503ee7ef`), and for n = 1..4 applies the defaults of 34, 59, 99 and 100 in turn
(`0x503da39f(34, 0)` for n = 1, ...), calls `0x503d3f6c(n)` and `0x503d3f6c(4 + n)`, which fill the custom banks n and
4 + n and set their state settings 2999 + n and 3003 + n to 2 (hle-gaps/4.7.md 4.7.35, 4.7.54), and resets again.

Two RAM arrays stage a change: A at `0x62a65e18` (4 bytes per id 0..2128, then the 3000s, 4000s, 4500s, 10000s and
15000s) and B at `0x62a686e0` (the same form). A mode change (the sequence `0x503d39bb..0x503d3b4a`, reached from the
user-setting manager's changeMode `0x50b7b01c`) recalls the new mode's list and its defaults (`0x503d9e3f`,
`0x503da39f`; X: `(5, 0)` at a change to S, `(3, 0)` back to P; for a custom bank `0x503d39bf..0x503d39d5` writes the
defaults first, then the bank by `0x503d9f70`, D), sets the staged-write flag (`0x503eee7d(1)`, byte `0x62a6afa8`; while
it is 1 the raw write `0x503ee412` leaves the property alone), stages B from the working copy (`0x503eeba1`: B cleared,
then `0x3ffe18ea(B, (0x62a65e14), 8516)`, the 3000s, 4000s, 4500s and 15000s from their properties), copies B into A
(`0x503eec88`), runs the setting rules, commits A (`0x503eecf7`: every property of ids 0..2128, 3000..3035 and
15000..15287 is written from A, and those that differ from it are listed), copies B back into the working copy
(`0x503eedcf`) and clears the flag. `0x3ffe18ea` is taken as `memcpy(a0 destination, a1 source, d0 bytes)` (I: the
directions of `0x503eeba1` and `0x503eedcf` are opposite, and the run below agrees).

**What the lab lacked (X).** The three pointer words are set by the store's own module init `0x503ee2d6`, the sixth call
of the settings init chain `0x503dae30`, which the boot calls at `0x501e9060`, before the DB init (`0x501eac35` at
`0x501e907b`); it reads the data pointers with the registry's `0x500417b0(kind)`, sets id 6000's cell from the word at
`0x60624052`, reads its cache switch (kind 3505, element 0: 0 in the lab, so the per-id object caches stay off) and
clears the staged-write flag. The lab ran none of the chain, so the words were 0: the element accessors, given the
pointer 0, still reached the objects (X: they read the values the reset wrote), and the reset filled the banks, rows and
working copy, but the stage copied 8516 bytes from address 0, all zeros, and the commit wrote 0 into every setting that
was not 0: 612 of the 632 settings the first change away from P changed (12 1 -> 0, 18 60 -> 0, 107 5400 -> 0, 820 1 ->
0, ...), with the working copy, the rows and the banks still holding the right values (X: a play session reading each
layer of 12, 18, 107, 820, 51, 24, 112 before and after the change). Run post hoc, the init made the next changes
behave. Since 2026-10-30 the lab runs it natively between the registry bootstrap and the DB init (H-STOREINIT,
`emu/src/lab/menu.mjs` store_init; its address and the three words on each body by `emu/src/fw/facts.mjs` propStore,
which finds it on all 18 unpacked bodies). Since 2026-11-23 the whole chain runs in its place on E143, E146, E147, E144,
E148 and E139 (hle-gaps/4.6.md 4.6.8, 4.6.9; `OM_EMU_SETTINGS_CHAIN=0` gives the one init again); the other bodies keep
H-STOREINIT.

**A change, measured (X; `emu/test/test_camapp.mjs` modeDialSession).** On the blank store each position's change sets
its mode: MODE_EXPOSE (setting 24; the names are the firmware's, section 10) 3 at P, 4 at
A, 5 at S, 6 at M and 76 at Movie, with MODE_CAMERA (26) alike; B sets MODE_DIAL_B_ONOFF (1444) to 1 and MODE_SHUTTER
(4) to 0x8000 (BULB), and the main dial there moves both 4 and 1445 to 0x7fff (LIVE TIME) and 0x8001 (LIVE COMP) (since
2026-12-23, docs/hle-gaps/4.3.md 4.3.76); C1..C4 recall the custom banks, which hold P with MODE_RAW (22) 1. A change
touches 0 to 14 settings, and MODE_HQ_Q (12) and MODE_HDMI_INFO (820) keep their values; the shooting screen shows the
mode (P, A, S, M, B, P with C1..C4 and LF+RAW, the movie screen), and OK and MENU work at every position tried (S, P).

## 3. The SCPU interface `0x98e00000` (`om1.scpu`)

`0x98e00000..0x98e000ff` is the firmware's register window to the sub-CPU that keeps the clock and the backup words:
debug strings `"[SCPU] Set time complete."` (body `0xf95a8`), `"ScpuBkupW"`/`"ScpuBkupR"` (`0xf9428`/`0xf9432`);
driver `0x5004dc55..0x5004e520`, a second copy `0x51a7029f..` in the standby code (D). The store investigation called
the same block "retained registers"; both views are one device. Every firmware access is a 32-bit `mov`.

| offset | model | firmware evidence (D) | lab evidence (X) |
|---|---|---|---|
| 0x00 | 32-bit storage, reset 0 | bits 7..2 a signature: `0x5004e384` reads `(v >> 2) & 63`, `0x5005a5a7` wants 42; written by `0x5004e36d` (42 at `0x5005a72c` after a set read back within 5 s, 0 at `0x5005a737`). Other bits stored as written, meaning ?: bit 10 (`0x5004e394`, `0x500027ce`), bit 9 (`0x5004e3e3`), bits 31..24 (`0x5004e3b1/ca`), bit 1 (`btst 2` = mask 2 at `0x5004ddc4`) | DB init reads it, writes 0xa8 (42 << 2); page 6 reads it |
| 0x08..0x3c | 14 x 32-bit storage, reset 0 | store B (layout `0x60097964`, 56 bytes): reader `0x5004e4de` (`mov (d0,a0),d0`, a0 = `0x98e00008`, index clamped to 13), writer `0x5004e4c9` | the registry bootstrap reads all 14 |
| 0xe8 | the clock's seconds, reset 0, ticking with lab time (since 2026-10-23; standing still on the E144 family's bodies but E139 and E134, `emu/src/fw/board.mjs` scpu.ticks); a write sets the second and keeps the phase | seconds since 1970: `0x5012bf86` (86400, 1461-day cycles, `add 1970`); written at `0x5004e347`, read back at `0x5005a71f` (within 5 s of the value written) | DB init writes 0 and reads it back; page 6 reads it |
| 0xec | the clock's phase, reset 0: bits 14..5 the 1/1024 s since the second began, bits 4..0 read 0; a write of 0 restarts the phase at the current second, any other value is UNKNOWN (A-SCPU-3) | bits 14..5 = 1/1024 s (`0x5005a5dd..f0`); written at `0x5004e355` (d1 == 1 only, with 0) | DB init writes 0; page 6 reads it |
| 0xf4 | command: a write is stored, counted and printed (`om-emu: scpu command 0x... pc ... #n`); a read returns 0 | 0x20041001 written, then polled until 0 (`0x5004e31d..27`, `0x5004e35f..69`, `0x5004de49..62`, `0x500027c0..ca`) | DB init: read, write 0x20041001 (pc `0x5004e35f`), read; one command per session |
| 0x90, 0x9c (E143 board) | 32-bit storage, reset 0 (since 2026-10-29) | the power-off (hle-gaps/4.7.md 4.7.4): `0x5004e50a` writes 0xffffffff to 0x90 (the wake / reset cause word, I) and commits; `0x5004dffc` writes 1 << n to 0x9c, `0x5004e02c` reads its bit n, `0x5004dfd0` writes 127 and commits, the power-off's last write | the power-off's two writes, at its end the session closes |
| 0x98 (E143 board) | event word: a pending bit per port, set when the port's level changes (either way, I); a write clears the bits it has set (I); IRQ 320 high while a bit is pending | the IRQ 320 handler `0x5004e1fd` reads and writes it back; the SCPU init writes 127 (hle-gaps/4.7.md 4.7.2) | H-SCPUIRQ's 127; every group-0 input (H-SCPUPORT) |
| 0xa0..0xb8 (E143 board) | port k at 0xa0 + 4k: bit 31 the level the lab sets through its doorbell, the other bits 0; a write keeps the configuration word, which changes nothing (A-SCPU-4; a bus error before 2026-10-29) | the port byte reader `0x5004df3f`; the port setter `0x5004e3fc` and the SCPU init write configuration words | UI_IN's callback and old-state init; UI_IN's power-off writes the ports (`0x5014c7fe`) |
| 0x94, 0xbc..0xd8 (E143 board) | the two alarm channels: compare, count, control, done, and their status bits; whole seconds of lab time, IRQ 321 (since 2026-12-23, hle-gaps/4.7.md 4.7.56; A-SCPU-5) | set, start, stop, count and handler `0x5004e03e..0x5004e334` | Interval Shooting |
| 0x50, 0x58..0x68, 0x4c, 0x6c..0x88 (the boards before the OM-1) | the same words, five ports; an alarm's handler leaves control 1 | docs/model-survey.md finding 204 | the same |
| 0x04 (E143 board) | 32-bit storage, reset 0 | a key code word of UI_IN's (`emu/src/fw/board.mjs` scpu.storage): read by `0x5004e501` from `0x5014e4d6`, cleared by `0x5004e4f3(0)` at `0x5014e4f4`, 0x01000006 written at `0x5014e864` (hle-gaps/4.7.md 4.7.17) | UI_IN's key step |
| 0xdc, 0xe0, 0xe4 (E143 board) | the watchdog's time and its two kick words, taken with their keys alone (A-SCPU-6, hle-gaps/4.7.md 4.7.62) | the SCPU init writes 0x12800 to 0xdc (`0x5004dd8f`); the kicks from `0x51a70285` | the watchdog's tasks, where the lab runs them |
| any other offset, width or alignment | UNKNOWN: bus error, `om-emu: scpu UNKNOWN ...` | on the E143 board 0x58, 0x80..0x8c, 0xf0, 0xf8: driver init, TX/RX `0x5004e000..0x5004e2ff`, boot `0x50002770..d8`, standby | never reached |

Lab assumptions: **A-SCPU-1** a command completes before the first poll (the poll loop's exit value, like the
panel-stub presets); **A-SCPU-2** reset 0 everywhere = a camera whose backup memory is blank, matching the zero flash
copy the registry reads (and, since S-SCPU and now S-SCPUDEV, a blank sub-CPU memory: its backup registers read 0); **A-SCPU-3** the
clock's phase word takes 0 only (its one writer, `0x5004e355`, writes 0; what another value does is ?); **A-SCPU-4** a
port word's bits other than bit 31 read 0 (the firmware's one reader in the lab takes bit 31 only; what the
configuration bits read back is ?), and a configuration word written there is kept without an effect on the level or
the events (its meaning is ?; UI_IN's power-off writes the ports, hle-gaps/4.7.md 4.7.4); **A-SCPU-5** an alarm's first
second is a whole one from its start, and a stopped channel's count stands (hle-gaps/4.7.md 4.7.56). What a window
command does in the sub-CPU is ?; the model only stores. The clock ticks with the lab clock, so a run stays
deterministic. Debugger reads return the storage of any aligned offset and the clock as the CPU reads it; the harness
writes MMIO with a CPU store from harness code (`DisplayLab.cpu_store`, `emu/src/lab/display.mjs`), because the
debugger's writes do not reach MMIO (X: a debugger write of 0xe8 left it 0).
The image addresses 35 distinct offsets with `0x98e000xx` immediates (`check_nav` group 0 lists them as modelled or UNKNOWN; the per-offset counts are pinned by the `SCPU-IMMEDIATES` line of `check_nav_notes.txt`, group 6); 0x00, 0x08,
0xe8, 0xec and 0xf4 are among them, 0x0c..0x3c are reached only through the indexed reader/writer.

The window is not the SCPU's command channel: the requests of `0x5005cd17` (date, backed-up words, port scan, system
control, ...) travel as frames on PER_SIO channel 2 between pins 103 and 102, driven by the task PER_SCPU, which runs
natively in the lab since 2026-10-23 against S-SCPUDEV, the sub-CPU's model at the far end; hle-gaps/4.7.md 4.7.1 owns
that protocol and its command set (D).

## 4. Init path and its stand-ins (M6, X)

Order of a session (`MenuLab.bring_up` in `emu/src/lab/menu.mjs` with `store='native'`): K-native boot and lab task, routing, CTORS, CHANGE task, DISPLAY OPEN; store init (the registry bootstrap, the store's module init, the DB init: the boot's order, section 2.2); S-PERSIST inputs; dial-table init; GUI creation. The store init runs before the GUI because the GUI's bring-up reads settings (3009 for the language load); on the camera the order between the init task's `0x501eac42` and GUI creation is ? (store-init order). Running it before DISPLAY OPEN would be closer to boot (the registry bootstrap follows the flash read at `0x500093ec`); M8 adds that order as an option (`MenuLab(store_first=True)`, `emu/bin/nav.mjs --store-first`): the store init runs after display task init and before the first OPEN. check_nav N8 and the player's EVF starts (H-STOREFIRST, PLAYFIX: the EVF OPEN's eye-callback registration then reads property 1947's default 1 and arms no burn-in timer, vsc spec section 9 item 10) use it. With it the TFT OPEN reads the store: the display message handler `0x501d8e24` (after the state read `0x500417da(0x7701)` at `0x501d7e0b`) gets mode 1/2 instead of 0 and ORs bit 6 into CTRL3 and CTRL2 through `0x501e04b7` (returns `0x501d8e6f`, `0x501d8e8a`, executed), so that first TFT composite rests on A15 (vsc spec section 7); in the default order it logs `0x37005208` instead. After a switch to the EVF and back the TFT is not at CTRL3 `0x41` (check_nav N8); why the second OPEN leaves no bit 6 is not traced.

The display path reads four kinds through the camera-state read `0x500417da`; the data-object table `0x606217e4` (`{u16 kind, u16 index}` per id, section 2) gives their ids (D): `0xe831` = 587, `0x4671` = 1947, `0xd7f9` = 449, `0x8279` = 31. On the native store they read 1, 1, 0, 0, the settings reference's defaults (check_nav N8); in the kernel-less labs the store is empty and they read 0 with `0x1c005002`. Kind `0xe831` decides the EVF switch's PLANC path (vsc spec section 9.3). Which menu rows write them is ?.

1. Registry bootstrap `0x50040aeb`: prints `FlD.` `BlD.` `ElD.` `MlD.` (every store built from its image template,
   "l D"), no errlog.
2. The property store's module init `0x503ee2d6` (since 2026-10-30 alone, H-STOREINIT; since 2026-11-23 as the sixth
   step of the whole chain `0x503dae30`, hle-gaps/4.6.md 4.6.9; section 2.2): returns 0, prints nothing, sets the mode
   store's three pointer words.
3. Settings-DB init `0x503c5473` returns (blank path, `0x503eefdf` != 0): steps 1-3 as in the STORE report (reset
   `0x503d9cdd` -> `0x503d9bf3`, region overrides); step 4 `0x504205d2` -> `0x5012b78c` fills a date struct
   (status 10501, `0x5012b91f`), sends it to the SCPU task (`0x5012c7d9` -> request `0x5005cd17`, wait flag 0xf7;
   PER_SCPU carries it to S-SCPUDEV, whose RTC takes it: its status 10501, cut to 5 by the 10-byte frame, clears the
   RTC's valid flag)
   and calls `0x5005a57c` = `0x5005a6fa(0, 1)`, which sets the clock to 0: register sequence R f4, W e8 = 0,
   W ec = 0, W f4 = 0x20041001, R f4, R e8, R 0x00, W 0x00 = 0xa8; the last call `0x503eee94` is skipped
   (S-FLASHSAVE: it would save the freshly reset stores E and M to flash, see the table).

| stand-in | what | evidence |
|---|---|---|
| K-CFLUSH | `0x5004e68a` returns at once; only from the call at `0x50040863` (return `0x5004086a`) and the store save's (return `0x5003f67e`; without S-NVRAM too since 2026-12-24, hle-gaps/4.4.md 4.4.17), also the returns a body's model entry lists (knob `cflush_returns`), those a stand-in answers for code it starts (H-WIFISTART's, the card's and the EXIF init's) and a patch's own flush (H-PATCHFLUSH); others raise; 4 calls per session from the first (check_nav group 2) | cache maintenance with a cross-core handshake: clears bit 1 (mask 2) of low-RAM `(0x8070)` (`0x5004e693..9a`), then loops while bit 3 (`btst 8` = mask 8) of it is set (`0x5004e69d..ac`); reads 1024 words each at `0x28a00000`/`0x28a80000`; sets bit 4 (mask 16) of a per-core register picked by `(0x8050)`: `0x98100000` for 0, `+ 0x400` for 1, `+ 0x800` for 2, `+ 0x1000` for any other value (`0x5004e6ce..0x5004e70e`, unmapped), and polls until that bit is clear again (`0x5004e716..27` for 0). Who clears bit 3 of `(0x8070)` and the register bit is not shown by this code (?) |
| K-CRT-134D | `0x3ffe134d` returns the board's SCPU counter (`menu.mjs` `SCPU_CLOCK`: `0x98e000e8`; `0x98e00098` on the E144 family, whose window reads it: E144 `0x516824a1`, E137 `0x51462486`, D), as the window code does; from any caller | `call 0x3ffe134d; mov d0,(0x62965138)`; no other abs32 reference to `0x62965138`; per-core C-runtime window (lands mid-instruction at `0x5000236d`); the window code at `0x51a7034d` is `mov (0x98e000e8),d0; retf`, so the real call returns SCPU register `0xe8` (D, cores spec 8). E137 also reads it in an operating-time count that E143 and E144 stub out with a `retf` (E143 `0x5005a6db`, E144 `0x50050dc9`): `0x5004d531` adds the time since the start (`0x61f275f4`, kept by `0x5004d521`) to a NAND record at `0x40680000` through `0x50039157` when the counter has advanced, logs `0x19001003` when it went back and does nothing when it is equal; on the E144 family's board the lab's counter stands still (`emu/src/fw/board.mjs` scpu.ticks), so the start's count writes nothing (D; X, a probe of `0x50039157`); with a ticking counter E137's and E130's starts reach the NAND controller and stop there (X, 2026-10-23), so a NAND model comes first. S-NVRAM does not reach it: it sets the clock with its signature and runs the keeper `0x5004d521`, so the count finds no time gone (model-survey finding 173) |
| S-SCPUDEV | the sub-CPU at the far end of PER_SCPU's link (`emu/src/lab/scpudev.mjs`, since 2026-10-23 in place of S-SCPU, which answered at the request API `0x5005cd17`, itself in place of S-SCPU-MSG): PER_SCPU runs natively (H-SCPUSTART) and carries each request as a frame over PER_SIO channel 2 (S-SIO2) and pins 102 / 103; the model answers per its firmware's handlers: `0x06` writes backup register 2, `0x86` reads it, `0x01` with status 0 sets the RTC and its valid flag (register 1) and with another status clears the flag, `0x81` answers the RTC or, without the flag, 2019-01-01 with status 10501. The requests' waits on the four SCPU flags `(0x6004315a/5c/5e/60)` run natively and return E_OK (observed at `0x5005a7f9`, `0x5005a85f`, `0x5012c87d`, `0x5012c8d3`). Any other command or word stops the session. Per session: `0x85 {2}` (PER_SCPU's start), `0x06 {2, 0x8000021c, 0}`, `0x01` with the reset date, `0x86 {2, 0}`, whose reply `1c020080` the reader `0x5005a86c` takes (X, `check_nav` STORE notes) | the transport and the handlers are D on both ends (hle-gaps/4.7.md 4.7.1, scpu spec 3); the sub-CPU acting at the MN's idle points (A-SCPUDEV-1), the zeros it shifts out while receiving, and its state across a reset are I |
| S-FLASHSAVE | `0x503eee94` returns 0, as its own end does (`clr d0`, D; until 2026-12-26 d0 unchanged); only from the call at `0x503c5530` (return `0x503c5537`) and, where the lab follows them, the power-off's save (`power.mjs`) and the sleep's (`sleep.mjs`, `play.mjs`); others raise | a save of stores E and M to flash: it builds the request {mode 1, B 0, F 0, E 1, M 1, 0} (`0x503eeec3..d5`) for `0x50041f56`, whose mode 1 (`0x50041f7a..0x500420b6`) is the save path (success prints `FS.` `F1S.` `BS.` `ES.` `MS.`, strings `0x601151a4..b9`; loads print `lD`/`lR`). Per flagged store `0x5003f5dd` returns 0 if the RAM object equals the current flash slot (`0x50003881`), else picks the next slot (`0x5003f4ba`), copies, calls K-CFLUSH and programs the flash controller `0x98d01800` (unmapped; `0x5003d9da`/`0x5003d95c`). The DB init's last call on the blank path, its d0 discarded (`0x503c5537 mov a2,d0; ret`); skipping it loses nothing while persistence is not modelled |
| S-PROP (extended) | property 4513 answered with the display device at return sites `0x503d72c5` and `0x503d2551` too, reached once the descriptor hash exists; the native value after init is 0 (pinned in `check_nav_notes.txt`) | `0x503d72c5` is a bit-4 test (`and 16,d0; cmp 16` at `0x503d72c5..cd`). `0x503d2551` is the raw property read in the setting-rule evaluator `0x503d23e7..0x503d25a6`: it compares exth(value) with the rule entry's s16 at (2,a2) (`0x503d2568..72`) and ANDs the entries of a group. All 11 rule entries for 4513 (`0x605c9e84`, `0x605c9eac`, `0x605c9ed4`, `0x605c9fdc`, `0x605c9ffc`, `0x605ca01c`, `0x605cce70..0x605ccee8`) require 4513 == 8, next to terms on 44, 1417, 453 (finder style) and 451. TFT (1) gives the same outcome as the native 0; EVF (8) makes the term true: in a 13-step EVF navigation run 2 of the 10 groups that read 4513 there evaluated true (TFT: 0 of 10; X, rule result a2 at `0x503d2585`). Which rules those are and what they change is ? |
| S-PERSIST | experiment inputs written raw with `0x503ee412(id, value)` after the DB init and before GUI creation; each read back through the getter | stands in for a persisted store M (the store S-FLASHSAVE would save) that the lab cannot load: every listed id and every seed id checked has its data object in the M list (layout `0x600e6034`): 3009 kind 0x85e1, 1881 0x3e91, 1882 0x3ef1, 1883..1924 0x3f01..0x44a1, seeds 32 0x81d2, 21 0x8211, 115 0x9502 (`Settings.slot`); ids 3009 (one of the 18 language setting values), 1881, 1882, the cursor memories (the union of the tab table's +8 lists, 1883..1924, My Menu's 1920..1924 included; `persist_ids` in `menu.mjs`) and validated seeds; scalar descriptor ids only (the firmware's own lookup `0x503da999`, type != 6, value in the allowed list, no key selector at custom object +20, section 2); a raw set sends no notifications |
| S-DIAL | `NavSession`: before a dial event the u16 counter at `0xa32daab4 + 16 * slot + 8` (+) or `+ 10` (-) is set to 1 | the reader `0x5014ba55..78` returns `(+10) - (+8)` and clears both; on a camera the counter writer `0x5014bae6(dial id, signed delta)` increments them (D), called by the encoder reader `0x5014bd60` on IRQ 318; the player runs that path natively (H-ENCINIT, hle-gaps/4.7.md 4.7.41; input spec section 2) |
| S-SCPU-CLOCK | the nav token `CLOCK:epoch`: one CPU store of 0xe8, from which the counter ticks on with lab time | a date on the page without the menu's date entry, which the firmware's own clock setting (`0x5012b7a7`) needs |

The dial-table init `0x5014b7c7` runs natively (`(0xa32daab0) = 0x60223e3c[8 * movbu (0x97f00254)]`). Its input,
the board byte `0x97f00254`, is S-BOARD: at boot the board-ID routine sets it (`0x50002b93..dc` reads bit 4 of GPIO
`0x9b881200`/`0x9b8811c0`/`0x9b881180` into a 3-bit value, `0x50002f97` maps it through the pairs at `0x600297a8`
(0,0)(1,1)(2,2)(3,4)(4,3)(5,5)(6,6)(7,7), terminator 0xff: it stores 0xff first (`0x50002fa0`), on a match stores the
pair's second byte (`0x50002fbe`) and loops at `0x50002fc7` only if that byte is 0xff; without a match it returns with
0xff (`0x50002fcf`); no pair maps to 0xff and the input is masked to 3 bits (`0x50002fb2`), so neither happens). The lab does not run that
routine, so the byte is the lab's zeroed SRAM: board 0, which board the OM-1 is is ?. The 8 entries of `0x60223e3c`
{id table, channel-config table} hold two distinct pairs: board 0 -> (`0x60223dbc`, `0x60223e0c`), boards 1..7 ->
(`0x60223d9c`, `0x60223ddc`). Both id tables list the same ids in the same slots, and the GUI read `0x5014bb88`
compares ids only, so the slot a dial reads does not depend on the board. The second word of each entry does: main
dial 0x102 (board 0) vs 0x2, sub dial 0x3 vs 0x103 (the byte at +5 swaps between the dials), and the encoder init
`0x5014b7fd..0x5014b86b` (`0x50059f57`) gets channel configs 0x00133004/0x300 vs 0x00033004/0x310. Both are leads for
the dial direction. The flash controller is not connected by default (hle-gaps/4.6.md 4.6.35): any other path
to it (the flush `0x500421cd`, the language post-set path) stops the run.

Not needed in this order (X): the store investigation saw DB-init step `0x503c7469` write `0x9b880cc0` at
`0x5005221d`; with the store init before the GUI and `om1.scpu` that write is not reached, so no lab-stub page is
opened for it (it would be DENIED).

Lab cost (X, PERF): most of the lab's guest instructions run in one loop of the store init's call tree, the 13-instruction search loop `0x503da0e1..0x503da10c` (`setlb` at `0x503da0e0`, `llt` at `0x503da10c`) inside the per-id loop `0x503da0ca..0x503da131` of the function `0x503da052` (frame `[d2,d3,a2,a3],44`). A profiling run in the PERF investigation counted 139,417,088 `llt` in check_menu and 67,042,280 in check_nav; at 13 instructions per iteration that is 75.7% of check_menu's 2,394,927,214 instructions and 70.2% of check_nav's 1,241,465,591. `0x503da052` is called from `0x503d4042`, `0x503d40cd` and `0x519c900b` (CALL sites, D); which of them the store init reaches is ?. `emu/checks/check_perf.mjs --bench` runs this loop copied from the image.

## 5. Writes

- Harness (the nav token `SET:id=v`): the manager's raw path `0x50ac4afe(id, v)` (section 2), scalar ids without a key
  selector and listed values only (X: 32 = 180 reads back 180, page 5 then paints "3min"; 32 is MODE_SLEEP).
- Menu: API vt+4 `0x50b4f28b` writes through the manager's value path, not the raw path SET uses (D): its default
  dispatch `0x50b4f3f4` calls `0x50b7be74`, which reads the current value (`0x503c4ba8`), computes the value to write
  with `0x50ab68e9` (`0x50b7bed0`), writes it with `0x50ab51a1(id, v, 1)` (`0x50b7bf0d`) and then calls `0x50b7d3c6`,
  `0x50b693b0` and `0x50b698ad`. What `0x50ab68e9` and those calls do is ?. For the ids SET accepts (no value table, no
  key selector) the value-to-raw step of `0x503c5ca7` returns the value unchanged; SET still skips `0x50ab68e9`,
  `0x50b7dfd3` and the calls after the write. X: every vt+4 write of a blank `RIGHT MENU OPEN` run logs `0x50b7be74`,
  `0x50ab68e9`, `0x50ab51a1`, `0x503c49b4`; `SET:32=180` logs `0x50ab51d5`, `0x503c49f7`. `0x50ab95a4` only writes a
  trace record (a slot from `0x50ab9884`, tag | 0xe2000000, four u16 arguments, a timer read `0x50002bf2`, `get_tid`);
  `0x50ab4bf2` is a general "may this setting change now" check: it compares the id with 15258, 284, 42, 29, 15273, 4,
  1445 (`0x50ab4bf6..0x50ab4c27`, setting 1444 MODE_DIAL_B_ONOFF at `0x50ab4c3b`) and 892, 894, 266, 15267
  (`0x50ab4c7d..b2`, `0x50ab4cd9..0x50ab4d07`). Id 15258 is refused with reason 6 when `0x50ab3e20()` != 0
  (`0x50ab4bfc..0c`); ids 4 and 1445 with reason 6 when setting 1444 == 1 and `0x50ab3e20()` == 1 (`0x50ab4c3b..59`).
  Ids 284, 42, 29 and 15273 branch to `0x50ab4c2f`, which clears the caller's (a0) = (40,sp) (vt+4 then skips
  `0x50ab42cb(1)`, `0x50b4f39a..a2`) and jumps to the id-32 test `0x50ab4d41`, so none of the following tests run for
  them. Every other id (15258, 4 and 1445 when not refused) tests bits of setting 477 (MODE_INTERVAL_SHOOTING_ONOFF)
  through `0x50ab5716` (reasons 1, 2), calls `0x50ab4d66` and `0x50ab4daf` (reason 3) and `0x50ab5780(5)` (reason 4).
  For id 32 (Sleep) it calls `0x50ab5092(32, 2, 3200, 0)` and refuses with reason 7 when that returns nonzero
  (`0x50ab4d41..5d`). The reason goes to (a3) = (44,sp) and on to `0x50ab2572` (`0x50b4f30f..11`); a refusal makes vt+4
  return 0xf0000058 (`0x50b4f30b..38`). What each test means is ?; every observed write passed it (X). The write
  `0x50b4f3b3..0x50b4f3f4` dispatches on the caller's d1: 1/2/3 -> manager methods
  `0x50b7c012`/`0x50b7bfc2`/`0x50b7bf72`, any other -> `0x50b7be74(id, a1, kind)` (D). Every menu write seen has d1 = 0
  and returns 0 (X): the memories on MENU (1881, 1882, the page's cursor memory: MODE_RECENTLY_OPEN_TAB_MENU and
  MODE_RECENTLY_OPEN_PAGE), 1446..1449 = 3200 on each OPEN (MODE_CUSTOM_SW_ASSIGN_MYSET1..4), and the value popups (32,
  21, 115 with their list values: MODE_SLEEP, MODE_FILE, MODE_DEEP_POWER_OFF). a1 is a value for all of them.
- After a value-popup OK the GUI starts Genifa timer 522 (`0x5124f980(522, 100)`, e.g. `0x51162e33`) and sets its awaited event `(0x603710f8)` = 0x9ac6 EVT_10MS_WIZARD_MENU (`0x5115c64e`); until that event arrives GuiCallerImp re-posts every other event (`0x5115c4fd..0x5115c5f6`). The Genifa timer task `0x510c1d01` waits in OSAL `0x50b81c5c(-1)`; 1500 K-TICK ticks did not wake it (X), so its time source is not the kernel tick (blocker B7). The value is in the store (getter reads it back). With lab time (M9, `emu/bin/nav.mjs --time`) the 2 ms software tick drives the Genifa timers and the event arrives: the popup closes with the written value shown (menu spec 13.7, check_nav N3T).

## 6. Defaults (`emu/refs/settings.mjs`)

Value after the blank-store init = getter(raw), raw = element(default table entry), the element stored with the
slot's width and read with its sign rule (section 2):

- default tables `0x605f9200` (ids 0..2128), `0x605fb344` (10000..10111), `0x605fb504` (15000..15287) (`0x503da453`),
  written by `0x503d9bf3` (D);
- region overrides `0x605fe664`: rows `{u16 region, u16 n, u16 *ids, u32 *values}`, regions 1, 2, 3, 10, 8, 9 and the
  terminator 0; the walk `0x503d9c69..86` stops at the matching row or at the terminator, whose entries are applied
  too. Every row, the terminator included, sets 3010 = 0 and 3009 = 1, so 3009 = 1 (English) whatever property 4508
  holds (D; the lab's 4508 comes from the F layout list, value 0);
- not modelled, each raises in the settings reference: ids with a key selector (`0x605c4680` +20, section 2), group
  descriptors as scalars (their own decode, group_get, since 2026-12-13: section 11), the mode-dependent defaults
  `0x605e9198` and the per-mode steps of `0x503d9cdd`, ids whose data object is in no image list. None of them is read
  by a Setup row that `check_nav` compares.

The reference's self-test (`self_test`, run by check_nav group 0): the 2529-id default table is pinned by a digest that equals the store investigation's
independent dump, plus the investigation's executed spot values.

## 7. Persistence

None without S-NVRAM: the store is RAM. Values survive leaving and reopening the menu within a session; a new session
starts from the blank-store defaults plus its S-PERSIST inputs, and from a blank sub-CPU memory (S-SCPUDEV). S-NVRAM
(the players' default; `--nvram FILE` in `bin/session.mjs`) keeps the stores' flash images, the window's backed-up words
and the sub-CPU's memory in a file. Blockers: the flash controller `0x98d01800/04` (`0x500014e6`)
and the per-unit flash contents (store F at flash `0x400a0000`, 128 KiB). The blank path saves stores E and M to flash
at once (S-FLASHSAVE); the camera also saves as the menu closes (E143's family, E144, E148, E139, E134) and at the power
lever's off (X, model-survey finding 173). Some menu actions save store E at once (Reset Wi-Fi Settings, E148's Pixel
Mapping); without S-NVRAM the save is answered and said to be lost (hle-gaps/4.4.md 4.4.17).

## 8. Page 6 clock

The clock row's handler `0x511bf7a2` asks the API (`(0x60361294)` vt+0 `0x50b402c3` -> `0x50b57259` -> property
1468 == 0 -> `0x50b57337` -> `0x5041fb85` -> `0x5012b7cd` -> `0x5005a59e`) for the date; `0x5005a59e` converts
(0xe8, 0xec) and `0x5012b9ab` accepts only 2000..2099 with valid month, day and time, else the date becomes
2022-01-01 with status 10501 and the row shows dashes (D, X). The handler writes the strings into variable 226 at
+1644 + 20 r (date) and +1784 + 18 r (time); they are not drawn through DrawText `0x510ab0f9`. With the firmware's own
e8 = 0 (1970) the row reads `'--.--.-- --:--:--`; with S-SCPU-CLOCK 1791369000 it reads `'26.10.07 10:30:00`
(X, `check_nav` N4: the string equals the epoch formatted as UTC in this format, and a second epoch changes only
the clock cell; the counter ticks on from the epoch, and N4's page is drawn before it reaches the next second).

## 9. Corrections to the investigation reports

| id | report claim | what the code says |
|---|---|---|
| C1 | API vt+4 is a request to a camera-side server (EVENTS 4.2) | a write through the user-setting manager's value path `0x50ab51a1` (section 2); `0x50ab95a4` is a trace record (section 5) |
| C2 | DB-init step 4 reads the retained block back (STORE 2) | it fills a date struct, sends it to the SCPU task and resets the clock to 0 (section 4) |
| C3 | step 5 reloads store F, the run's stop (STORE 2) | it saves stores E and M to flash (mode 1 of `0x50041f56`, the "S" prints); it is the blank path's last call and its result is unused: skipped (S-FLASHSAVE, named S-FLASHRELOAD in the design), the init returns |
| C4 | the dial table is a harness assumption (EVENTS 4.3) | `0x5014b7c7` is self-contained and runs natively |
| C5 | the SCPU model needs presets (B1B2) | the firmware writes reg0 = 0xa8 and e8 = 0 itself; a preset is only the clock input |
| C6 | +4 is a retained flags register (STORE 3) | UI_IN's key code word: read at `0x5004e501` (only for a boot key `0x01000003`), written at `0x5004e4f3` (0 by the key step, `0x01000006` by the key list copy); storage on the E143 board since UI_IN's module init runs natively (hle-gaps/4.7.md 4.7.17) |
| C7 | element sign extension by kind bit 8 (STORE 1.3) | `btst 8,d3` tests mask 8 = kind bit 3 (`0x50041e84`); with bit 8, 161 (default 255, kind 0x9991) would read -1 |
| C8 | S-FLASHRELOAD (now S-FLASHSAVE) return address `0x503c5534` (design) | the call at `0x503c5530` is 7 bytes: return `0x503c5537` |
| C9 | descriptor type at +19 (design) | +17 (`0x503da6a5`) |
| C10 | K-CFLUSH 4 + 1 calls (design) | 4, all from `0x5004086a` (X) |
| C11 | INFO has no effect in the menu (EVENTS) | with the native store INFO shows the row's help (variable 226 +2421 = 1) |
| C12 | the "File Name" write passes a pointer (EVENTS s5) | natively OK opens a value popup and the popup's OK writes 21 = 1 ("Auto"), a value; why the EVENTS run (empty store, S-STORE/S-WRITE) saw a greyed row and a pointer is not established; its MENU loop has the B7 deferral's shape |

## 10. The firmware's setting names (X unless tagged; 2026-11-17)

The firmware names every setting id 0.. of the store (section 2's ids 0..2128 and on) in a table the lab does not load:
container block 2, the OE block with flags `0x0106` (the large-data block; load `0x458c0000` on E143, E146 and E147),
holds 52-byte records, each a name NUL-padded, whose index is the id through the first id range; past it, and for the
groups after `MODE_LABEL_PLAT_END` (`EXPOSE_TV` 4000, ...), the id is the one the firmware's own list in the main block
gives (`docs/hle-gaps/4.6.md` 4.6.24). Caduceus for OM-3 found it on E147
(`analysis/caduceus-om3/README.md` 8.3); this section is the lab's reading of it.

**Where, by rule.** `emu/src/fw/setnames.mjs` nameTable finds it by its form, never by an offset: the one place in
the block where a record `MODE_DRIVE` is followed by records starting `MODE_`, the run ending at the first record that
is not one, its last `MODE_LABEL_PLAT_END`; no such run, two of them or a run ending elsewhere is refused. On the 19
MODELS bodies (pinned in `emu/test/test_facts.mjs` NAMES_FOUND). The older bodies hold another form, 72-byte records
`{u16 id, u16 kind, name, value list}` in id order with gaps, a record's name taken only where the body's own
descriptor DB's evidence around its id is for it, or, below the DB's last taken id, its default (none past about id
1500; `docs/hle-gaps/4.6.md` 4.6.23, 4.6.24):

| Body | Offset in block 2 | Records in the table; names placed, highest id, names with no known id |
|---|---|---|
| E148 | `0x18403f0` | 2,352; 2,477, 15325, 71 |
| E147 | `0x28803f0` | 2,343; 2,468, 15325, 71 |
| E146 | `0x28803f0` | 2,226; 2,359, 15285, 63 |
| E143 | `0x28c03f0` | 2,205; 2,338, 15285, 63 |
| E144 | `0x1c403f0` | 1,966; 2,106, 15130, 55 |
| E139 | `0x20403f0` | 1,948; 2,088, 15130, 55 |
| E134 | `0x20403f0` | 1,912; 2,055, 15130, 54 |
| E130, E133 | `0x1a003e0` | 1,676; 1,446, 2000, 230 by the bodies' own tables (4.6.28) |
| E125 | `0x1e80400`, 72-byte records (`docs/hle-gaps/4.6.md` 4.6.23) | 921 taken of 1,331 records, ids 0..1451 |
| E122 | `0x13c0400`, 72-byte records | 770 taken of 1,116, ids 0..1109 |
| E118 | `0x1214400`, 72-byte records | 625 taken of 886, ids 0..892 |
| E129 | `0x1940400`, 72-byte records | 301 taken of 501, ids 0..1482 |
| E132 | `0x1940400`, 72-byte records (4.6.24) | 206 taken of 501, ids 0..621 |
| E137 | `0x1ec0400`, 72-byte records (4.6.24) | 185 taken of 1,298, ids 0..233 |
| E120, E140, E142, E145 | refused: no `MODE_DRIVE` record in block 2 | |

Only E143's and E146's block 2 are unpacked (`unpacked/`, pinned in `BLOBS.sha256`); the others are read from the
body's `.BIN` (`fw/`, `fw/old/`).

**The ids are per body.** E143's 897 is `MODE_COLORTONE_DIAL_NEUTRAL`, E147's `MODE_COLORTONE_DIAL`; E143's 1682 is
`MODE_SUBJECT_DETECT`, E147's 1712; E143's 1669 is `MODE_SHUTTER_STILL`, E147's 1699. Ids 0..251 name the same
setting on all nine bodies (24 `MODE_EXPOSE`, 44 `MODE_MOVIE`, 111 `MODE_COLORTONE`); from 252 the tables part (E133's
and E130's 252 is `MODE_RECINFO_PATTERN_10`, the others' `MODE_PLAYINFO_PATTERN_01`), and E143 and E147 agree on 696
of E143's 2,205 ids, so a name is only ever resolved in the body's own table. A name longer than 51 characters is cut
to 51 in its record: six ids of each table read `MODE_CURSOR_SELECT_CONTROLES_COLOR_CREATOR_2_VIVID_` (E143's 1084 and
1089..1093, E147's 1120 and 1125..1129), which the tools refuse by name and print for each id.

**That the index is the id.** This holds through the first id range only (to 2126 on E143, 1838 on E134;
`docs/hle-gaps/4.6.md` 4.6.24); past it the tools take the id from the firmware's own list and refuse a name whose id
the list does not fix, such as `MODE_LANGUAGE` (the store's 3009 on E143). E130 and E133 have no such list, and a name
has an id there only where their own tables confirm it (4.6.28). X: a session reads through the settings
getter, by name, the setting the role says (`emu/test/test_setnames.mjs` on E143, E146 and E147): `MODE_MOVIE` (44) is 0
at P; on E147 the still / movie switch at its position 0 (S&Q) sets `MODE_MOVIE` 1 and `MODE_ACTION_DIAL` (2188) 2, and
at 2 `MODE_MOVIE` back to 0 (`docs/hle-gaps/4.1.md` 4.1.13, 4.1.46); `MODE_EXPOSE` (24) is 3 at P (section 2.2);
`SET:MODE_SLEEP=60` reads back 60 at 32. D: the menu memories `emu/src/fw/facts.mjs` menuMemory reads from the code by
rule are each body's
`MODE_RECENTLY_OPEN_TAB_MENU` and `MODE_RECENTLY_OPEN_PAGE` (E143 and E146 1881 and 1882, E147 and E148 1909 and 1910).
The ids the docs cite with a role now carry the name where it settles or checks the role; what the names contradict is
under Contradictions below.

**The tools.** Nothing of the table is in the repository: the names are firmware bytes, read from the user's own
firmware at run time and held in memory for the process (`emu/host/setnames.mjs`: block 2 from `unpacked/` where it is
there and pinned, else from the `.BIN` through the container reader, its checksum checked and the same `.BIN`'s main
code block checked against the body's MODELS digest). The debug API's `setting` op (`emu/README.md` "The debug API")
answers a setting by id or name with its name and its value by the getter and the value's own name (`value_name`;
`docs/hle-gaps/4.6.md` 4.6.24); the scripted session takes `setting:ID`, `setting:NAME`, `setting:ID:bank=N[,row=0|1]`
(a custom mode's bank, `docs/hle-gaps/4.7.md` 4.7.65), `expect:setting:NAME=V` and play's `GET:NAME` and `SET:NAME=V`,
and prints the name next to the id in its records (`emu/README.md` "Scripted sessions"). A name the body lacks is
refused (a usage error before the boot in a script); an id no name is known for answers with no name. The browser player
reads block 2 from the dropped `.BIN` in its Worker by the same rule (`emu/web/setnames.mjs`, since 2026-12-14); booted
from its cache it has no names.

**Contradictions.** Caduceus for OM-3's "1880..1884 Save Settings of C1..C5 (`MODE_AUTO_SET_MYSET1` ...)" holds for
1880..1883 (`MODE_AUTO_SET_MYSET1..4`) on E147; 1884 is `MODE_LOCK_SHOULDER_BUTTON`, and C5's is 2176,
`MODE_AUTO_SET_MYSET5` (the movie mode's five 2177..2181). On E147 the reads `docs/hle-gaps/4.1.md` 4.1.13 takes as
settings 49 and 821 (key_1st, key_2nd) name `MODE_CUSTOM_SW_3` and `MODE_HDMI_INFO` if they are the store's ids;
neither fits a release key's role, and whether `0x51082715` and `0x51064d9b` read the store by id is not read (?).


## 11. Group descriptors and the Super Control Panel's variants (2026-12-13; D unless tagged, E143's addresses)

Section 2 left the group descriptors (type 6) and the Super Control Panel's Live Control, live-guide and ART / SCN
variants open; the menu spec (section 15) reached only the DTL and RC panels. Both are decoded here; the reference
decodes the groups (`emu/refs/settings.mjs` members, group, group_get, group_set, group_default) and
`emu/test/test_scpvariant.mjs` pins the decode and the variants in play.

- **A group (D).** A descriptor with +17 = 6 has records of +14 = 64 bytes, +12 / 64 of them, read as 16 u32 words, and
  a value table at +8 with a u32 per record. 131 ids have one (143 records: 475, 140, 2089 and 2090, the key-selected
  groups, and 529 and 612 have three each). Their members are in the rows `0x605c3518`, 131 of 34 bytes `{u16 group id,
  u16 member[16]}`, a list ending at the first 3200: `0x503c66c5` walks them (`movhu (a0),d2`, `add 34,a0`, 131 rows, 0
  where none has the id). The getter's class 1 (`0x503c5c52` -> `0x503c5e79`) clears a 64-byte buffer, reads each
  member's raw property (`0x503ee3bf`) into word i, copies it into one of 20 rotating 64-byte slots at `0x62a56ad4`
  (`0x503c5e19`, index byte `0x62a56fd4` modulo 20) and hands the slot's address to `0x503da5dc` as the raw value; there
  `0x503da696`, for type 6, compares it with records 0..n-2 (`0x50003881`, +14 bytes) and stops at the first equal one,
  so the last record answers when none is equal, and `0x503da724` -> the value table's entry. The value path
  (`0x503c5ca7` -> `0x503da603`) takes the value's index in the value table (`0x503da73e`, 0 where it is not there) to
  that record's address, and the setter's class 1 (`0x503c6511` -> `0x503c5e42`) sets member i to word i (`0x503c5c09`):
  what 4.8.24 executed for 1096. No record of E143 holds a word past its members (the reference). X: in a play session
  the native getter equals the reference's for all 127 groups without a key selector, given the members' raw properties
  read natively; 1096 reads 13 for (0, 0) and 11 for (1, 0), as in 4.8.24.
- **Group 3398, the shooting mode (D, X).** Past the name table's 2,205 names, it has the members `MODE_MY` (41),
  `MODE_CAMERA` (26), `MODE_SCENE_NAVIGATION` (109) and `MODE_GUIDE_EXPOSE_ONOFF` (666), 74 records: (0, 3..6, 0, 0) ->
  0..3, P, A, S, M by `MODE_CAMERA`'s values (section 2.2); `MODE_MY` 5..8 with 3..6 -> 4..19; (0, 36) and (0, 37) ->
  20, 21; (0, 7, 2, 0) -> 22 and (0, 7, 2, 1) -> 84, iAuto without and with the live guide; 40 records with
  `MODE_SCENE_NAVIGATION` 1 and `MODE_CAMERA` 3..198 -> 28..63 and 80, 85..87; `MODE_CAMERA` 76 (Movie) and others with
  0 -> 64..67, 77..79, 81, 82; the last record (0, 0, 0, 0) -> 68. 109 and 44 have no descriptor of their own (SET
  refuses them); 109 is a member here. X: 3398 reads 0 at P and 64 at the dial's Movie; written with the group set to 22
  its members read 0, 7, 2, 0, to 28 0, 69, 1, 0. Which of the 40 are art filters and which scenes is not in the group:
  `MODE_RECENTLY_SELECT_TYPE` (277; no descriptor, blank-store 1) picks between them below. No dial position of E143 has
  an iAuto, ART or SCN code (input spec, the mode dial's positions), and the firmware's writer of 3398 with 109 = 1 or 2
  is not found (?).
- **The picker (D).** `0x5120faba` (the `0x0401` handler table's entry at `0x61571974`, run-time `0x61230ada`; a1 the
  request's data, 0 at OK, X) returns the state `set << 8 | id`: with data 1 a direct branch on `(0x603750ac)` (not
  reached); while the caller data's `record_movie` (`0x62c98c9c`) is 1 or with data 2 the movie branch (695, 743 and 819
  read: ID_ST_MUTE_CONTROL_TOP `0x0413`, ID_ST_MUTE_CONTROL_2ND `0x0414`, or (21, 3) and `0x0104`; not reached); else
  `MODE_PHOTO_SESSION` (562) not 0 -> `0x0402`; else `MODE_GUIDE_EXPOSE_ONOFF` (666) not 0 -> the live guide,
  ID_ST_ANIMATION `0x0406` for data 0 (`0x512084fc(26, 0)` when `(0x60375070)` is 0, else event 38685) and
  ID_ST_LV_GUIDE_TOP_CAMERA_CTRL `0x040b` for other data; else the cursor type: `0x51287c84(280)`
  (`MODE_SUPER_CONTROL_PANEL_CURSOR_TYPE`) finds 280 in the redirect table `0x615c70f0` (11 rows `{u16 id, u32
  function}`: 280, 332, 331, 333, 330, 336, 456, 455, 457, 454, 1202, all `0x51287d18`), reads the id that names, and
  switches on its value: 5 -> ID_ST_MENU_LV_CNTL `0x0402` (Live Control), 2 -> `0x0403` DTL, 3 -> `0x0404` RC (each
  after `0x51253cf4(12)`), 6 -> the live guide as for 666, 7 -> ID_ST_ART_SELECT_MODE_CHANGE `0x0410` where 277 is 1,
  else ID_ST_SCN_SELECT_MODE_CHANGE `0x0412`; any other value (0) posts (21, 3) and returns `0x0104`. The ids' allowed
  lists are those codes: 280 [2, 3, 0, 6, 7, 5], 330 [2, 3], 331 and 332 [2, 3, 0, 7, 5], 333 [2, 3, 0, 6, 5], 1202 [2,
  3, 0, 5], 454 [2, 3], 455 and 456 [2, 3, 7], 457 [2, 3]; on the blank store 330 2, 331 7, 332 7, 333 6, 1202 2, 454 2,
  455 7, 456 7, 457 2.
- **The redirect (D).** `0x51287d18` reads 109, 277, 44 and 562: 562 not 0 gives 3200 (no id: the picker's word stays
  0); with the flag `(0x603769b4)` 1, 109 = 0 gives `MODE_SUPER_CONTROL_PANEL_MOVIE` (1202) where 44 is 1, else `_PASM`
  (330); 109 = 1 `_SCN` (332) where 277 is 0, else `_ART` (331); 109 = 2 `_I_AUTO` (333); with the flag 0 the same
  choice in `MODE_FUNC_CURSOL_TYPE_PASM`, `_SCN`, `_ART`, `_I_AUTO` (454, 456, 455, 457), and Movie has none there
  (454). The flag is the caller data's `tft_display` == 0 (`0x5120ff26..33` -> `0x51287c7b`), which the panel's event
  handler `0x5120fd36` copies with the rest of `sAppCallerData` (`0x62c98c90`, its fields logged as "[GUI App
  FuncMenu]:sAppCallerData->tft_display = %d" and so on) from the application's getCameraAppData (vtable +44
  `0x51085db9`: 204 bytes of the object `(0x603666f8)` from +4 under a semaphore); there it is `(0x62b2e264)` != 0
  (`0x51085502..0a`, reader `0x5106d9e2`). Its setter `0x5106d9eb` is called with 0 at `0x5104f0d5`, `0x5105050a` (after
  the display sender `0x5105053c`), `0x51081497` and `0x5106d9da`, and with the word negated at `0x5106d9cc`, in
  `0x5106d9a7` when `0x51050026()` is 6 and `0x51050dc4()` is not 3.
- **In play (X; E143, test_scpvariant.mjs).** OK at each setting (the picker's record from observers at its entry, the
  redirect's result and its return):

| Setting | Redirect | Picker -> GUI | Panel |
|---|---|---|---|
| P, the start | 330 = 2 | `0x0403` | 467 |
| 3398 = 22 (iAuto) | 333 = 6 | `0x0406`, then `0x040b` (the live guide, a frame of its own) | 119 |
| 3398 = 28 (109 1, 277 1) | 331 = 7 (455 with the flag 0) | `0x0410` (its frame composes since hle-gaps 4.2.14; the list asks C3D for nothing) | 82 |
| 3398 = 84 (iAuto, 666 1) | no picker call | `0x0108` | |
| Movie (44 1, 3398 64) | 1202 = 2 | `0x0403` | 467 |
| Movie, `SET:1202=5` | 1202 = 5 | `0x0402` (Live Control, a frame of its own) | 186 |
| Movie, `SET:1202=3` | 1202 = 3 | `0x0404` | 467 |
| Movie, `SET:1202=0` | no picker call | `0x0108` | |
| P after the dial's Movie | 330 = 2 | `0x0403` | 467 |
| P, then \|o\| (MODE_LV_STATE 0) | 454 = 2; iAuto 457 = 2 | `0x0403` | 467 |

  `tft_display` follows MODE_LV_STATE (452) at the normal monitor position: with 452 at 1 (the live view on the TFT)
  the flag is 1 and the redirect reads the SCP's ids, with 452 at 0 (the |o| button's other state, the SCP on the TFT)
  the flag is 0 and it reads the FUNC_CURSOL family (X, E143, `session.mjs` after the dial from C4 to P, without and
  with `lvkey`: the flag 1 and 0; how the application derives it from 452 is not read, I). Until 2026-12-14 the dial's
  turn and the group's write put 452 back to the store reset's 0 (H-LVSTATE wrote the property alone,
  `docs/hle-gaps/4.7.md` 4.7.47), which this table recorded as the dial's turn from Movie to P giving 1 and the presses
  after the live guide changing; one eye-sensor switch to the EVF set it to 0. S1
  closes every one of these screens to `0x0108`. The page offers Movie's variants through `SET:1202` (the debug token, a
  setting with a descriptor); iAuto and ART only a session's set_group of 3398 reaches (`emu/src/lab/playui.mjs`
  NOT_OFFERED).
- **Open.** SCN (`0x0412`): 277 = 0 has no descriptor and its writer (the ART / SCN selection, I by the name) is not
  walked. Which application step runs `0x5106d9a7`, so how `tft_display` follows MODE_LV_STATE (X above, the path I),
  and what the name means on the body (I: the FUNC_CURSOL family, whose lists hold no Live Control or live guide, is
  the one OK opens over the SCP shown on the TFT). Why OK sends no request with
  666 = 1 or 1202 = 0 (the application's check, task 58, not traced). The data-1 and movie-recording branches, and
  `0x0413` / `0x0414` from the picker. C3D's drawing in the ART selection's frame (hle-gaps 4.2.14). The
  firmware's own writer of 3398 for iAuto, ART and SCN on any body. Each cell's value -> image / string mapping: the
  group value tables give the codes a group cell shows (WB 9's 0, 6, 8, 7, 1, 3, 18, 17, 13..16, 9), but the panel's
  code -> icon / string tables are not decoded.
