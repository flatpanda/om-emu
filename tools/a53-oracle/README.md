# A53 oracle

A development-only oracle for the OM-1 line's Cortex-A53 (`docs/a53-spec.md`): it
boots the camera's real A53 Linux on a patched QEMU inside the throwaway `om-emu`
VM, backs the custom ISC hardware windows with a small device, and brings the
Inter-System Communication (ISC) link **fully up live** -- `isc_start` succeeds,
and an external MN-side peer exchanges real messages both directions with the
A53's own daemons. **None of this ships in `emu/`** -- the emulator stays pure JS
and must not depend on QEMU. This is the cross-check that tells a future JS "A53
service" what its replies should be.

License: `om-isc.c` and `om-isc-qemu.patch` are built into QEMU and are licensed
under the GNU GPL, version 2 or later (`SPDX-License-Identifier:
GPL-2.0-or-later`, in each file's header); the rest of this directory and of the
repository is not under that license.

Live result (X, reproducible with `run-isc.sh`): the A53 sends its port-27
start-completion `{01 00 00 00}`; a port-26 kind-3 request is received by the
A53 over IRQ 14, which forks its survival child and replies on port 27 echoing
the requested size; `hhhr` answers a port-30 request with a 112-byte reply on
port 31 to node 0; and the A53's own `ISC_alloc_mem` now succeeds against the
peer's shared-memory pool (`dbgterm_server` takes the first free block). With the
`mn_sio_uart` console captured, the A53 boot log is visible through
`isc_start`/`sccore start!!`/`dbgterm server start!!`. See `docs/a53-spec.md`
9 / 9.1 / 10. Since 2026-11-08 the kind-1 wifi script starts `isc_socket`,
`lighttpd` + `isc_cgi` and the other wireless daemons, and both run end to end:
the peer drives a TCP server through `isc_socket` (socket .. accept, recv, send,
close; ports 3/4) and answers `isc_cgi`'s GET and POST (ports 11/12/13/16) for
an HTTP client inside the guest (the console shell's `wget`). Since 2026-12-13
the peer also serves `isc_file`'s file GETs as the MN's FILEISCAM (ports 5/6,
through `isc_file`'s `/dev/mem` window at `0x2_a3df4000`, which `om-isc` now
backs) and sends requests to `isc_olnet` (ports 20/19); `docs/a53-spec.md` 9.2.
Also since 2026-12-13 the peer drives `wifi_upnp` (24), `wifi_mdns` (25),
`wifi_remocon` (1/2; its frame window at `0x2_b69ec000`, which `om-isc` now backs,
the backend file grown to 2 MiB) and `blebridge` (28/29) side by side, with no
radio and no Bluetooth controller; `docs/a53-spec.md` 9.3.

Fixes over the first bring-up, the 2026-11-08 ones (3)..(6) found by getting the
socket and CGI daemons up: (3) the console UART has TX and RX interrupts (GIC SPIs
`0x15e` / `0x15d`) and reads a free TX FIFO; before, every userspace write to the
console stalled its writer, the wifi script included, so its daemons never
started; (4) the irqcon receive ack is the write-1-to-clear `+0x884`, not a write
back to `+0x880`; before, the level line stayed high and CPU 0 never left the ISC
handler (an RCU stall); (5) the control block's `+4` is the pool's metadata size
(`0x1000`), not its size; before, every `ISC_attach_mem` failed `-1` (the
`dbgterm_server` error flood); (6) each FIFO header's `+8` is the page frame of
that node's view of the pool, which an attach maps; before, it mapped page 0.
(7) (2026-12-13) an MN-allocated pool buffer keeps its run's length markers, as
`memblock_alloc` writes them (`0x362c`); before, the A53's attach of one
(`isc_olnet`'s port-20 request) failed `-1` in `memblock_check` and `isc_olnet`
sent no answer. The first two: (1) the MN view `0x63fe0000` and the A53 view
`0x2_a3fe0000` of the shared memory are now **one** backing region, so a buffer
written on one side is the bytes the other reads -- needed for the socket
`/dev/mem` buffer alias and the CGI pool buffers; (2) the peer writes a valid
memblock pool header at the pool base (decoded from `memblock_init`/`_alloc`/
`findrun` and the MN builder `0x50aa63c5`), without which every A53
`ISC_alloc_mem`/`attach` failed.

Firmware and extracted filesystems are untrusted data: run them only inside the
VM, never on the macOS host. Nothing extracted is committed; re-derive it by
path/offset as below.

## What is here

| File | What it does |
|---|---|
| `qrun.sh` | boot the A53 `Image` + `rootfs.sqfs` on `qemu-system-aarch64 -M virt`, dump RAM |
| `qdts.mjs` | turn the camera DT (`nep1.dts`) into a virt variant (GIC/RAM/SPI fixups); refuses a tree that does not hold each text it edits exactly once |
| `mon.py` | tiny QEMU monitor client (used by `qrun.sh`) |
| `dmesg.mjs` | read the Linux 4.14 printk ring out of a RAM dump |
| `dis-daemons.sh` | disassemble `iscdrv.ko` + the ISC daemons and print each port's ISC calls |
| `iscports.mjs` | helper: list `ISC_*` calls with their node/port immediates (`?` where the register's last write is no immediate) |
| `iscpeer.mjs` | **the MN half of ISC outside QEMU**: control block + FIFOs + doorbell + the `alloc_mem` pool + socket/CGI records, with a `selftest` and a `live` mode (`scenario=socket`: a TCP server; `scenario=cgi`: the CGI server; `scenario=udp`: select and recvfrom; `scenario=file`: FILEISCAM for `isc_file`; `scenario=olnet`: `isc_olnet` requests; `scenario=wifi`: `wifi_upnp`, `wifi_mdns`, `wifi_remocon` (its datagrams caught by a raw socket through `isc_socket`) and `blebridge`; `rec=PATH`: a JSON log of every message; a send waits while the node's FIFO is full, and one that never went is logged with `sent: false`) |
| `uartsh.mjs` | types timed commands into the A53's console shell (`SHCMDS=` for `run-isc.sh`) |
| `om-isc.c` | the QEMU sysbus device: backs the ISC windows (one backing for both pool views, and `isc_file`'s window) + irqcon banks, bridges doorbells, models the `mn_sio_uart` console (TX to stderr, RX from a chardev, both interrupts) |
| `om-isc-qemu.patch` | the board hook (`hw/arm/virt.c`) + `hw/misc/meson.build` line for the device |
| `build-qemu.sh` | fetch + patch + build the aarch64 QEMU with the device (in `$HOME/qemu-src/qemu-11.1.2/build`, not installed) |
| `run-isc.sh` | boot the A53 live and run the MN peer; capture the ISC traffic |

## Prerequisites (inside the VM only)

OrbStack Linux VM `om-emu` (Arch Linux ARM, aarch64). Already present:
`qemu-system-aarch64` 11.1.2 (for the static harness), `gdb`, `dtc`, `binutils`
(GNU `objdump`), `squashfs-tools`, `nodejs`, `python`, and the build deps
`base-devel`, `ninja`, `meson`, `glib2`, `pixman` (the patched build needs these;
install any missing with `sudo pacman -S --needed`). Host side: nothing is
installed or downloaded.

## Extract (outside git, into a fresh dir)

```
node emu/bin/fetch-fw.mjs                      # downloads the updater .BIN (untracked)
python3 -I tools/olyfw.py <E143.BIN> --dump    # the blk05a00000 0106 bundle
# walk the nested OE table, carve BL31 / nep1.dtb / Image / rootfs.sqfs:
#   BL31  block-file-offset 0x29807e0   DTB 0x2986fe0
#   Image 0x2989fe0                     squashfs 0x2f10fe0
# lengths from the parts' own headers: the DTB's totalsize (big-endian u32 at +4),
# the squashfs's bytes_used (u64 at +40); Image runs up to the squashfs.
# unsquashfs the rootfs; dtc -I dtb -O dts nep1.dtb > nep1.dts
```

Put `Image`, `rootfs.sqfs`, `nep1.dts` in one dir; `export IMG=<that dir>`.
`run-isc.sh` generates the virt DT from `nep1.dts` itself (via `qdts.mjs`).

## Reproduce

```
# build the patched QEMU with the om-isc device (in $HOME/qemu-src/qemu-11.1.2/build)
bash build-qemu.sh

# bring ISC up LIVE: boot the A53, run the MN peer, exchange messages.
# args are scripted MN->A53 sends, "afterMs:node:port:hex".
IMG=$IMG bash run-isc.sh 45 \
    16000:4:26:0300000040000000      # a port-26 kind-3 request, 0x40 bytes
#   -> [peer] RX node 1 port 27 [01 00 00 00]   the A53 start-complete
#   -> [peer] RX node 1 port 27 [40 00 00 00]   the kind-3 child's reply (size echo)

IMG=$IMG bash run-isc.sh 55 \
    14000:4:26:0100000000000000      \  # kind-1: the A53 runs /etc/init.d/wifi
    26000:4:30:000000...<48 hex 00>     # an hhhr job (count 0)
#   -> [peer] RX node 0 port 31 [...112 bytes...]   hhhr's reply to CPU 0

# the A53's console shell: SHCMDS names a file of "afterMs command" lines that
# uartsh.mjs types into the console (output on $OUT/qemu.out). The wifi daemons
# start from the kind-1 script, so send kind-1 first.
#
# a TCP server through isc_socket (ports 3/4): socket, bind :8099, listen, accept,
# recv (a byte at a time: isc_socket's recv waits for the whole length), send,
# close, getsockerr, setsockerr. The shell's wget is the client; the scenario
# starts when the console shows SOCK_42_UP (printed once isc_socket runs).
cat > sh.txt <<'X'
10000 while ! pidof isc_socket >/dev/null; do sleep 1; done; sleep 2; echo SOCK_$((40+2))_UP; sleep 6; for i in 1 2 3 4 5; do wget -T 10 -O - http://127.0.0.1:8099/hello && break; sleep 2; done
X
SHCMDS=$PWD/sh.txt IMG=$IMG bash run-isc.sh 75 7000:4:26:0100000000000000 \
    scenario=socket waitFile=/tmp/a53isc/qemu.out waitFor=SOCK_42_UP port=8099 rec=/tmp/rec-socket.json
#   -> [peer] accept -> 6, peer 2:52298 127.0.0.1 len 16
#   -> [peer] recv -> 82 bytes: "GET /hello HTTP/1.1\r\n..."      and wget prints the MN's body

# the CGI relay (ports 11/12/13/16): the peer answers isc_cgi as CPU 1's server
cat > sh.txt <<'X'
10000 while ! pidof isc_cgi >/dev/null; do sleep 1; done; sleep 3; wget -T 8 -O - "http://127.0.0.1/get_commandlist.cgi?a=1"; wget -T 8 -O - --post-data "k=v&x=yz" http://127.0.0.1/set_utctimediff.cgi
X
SHCMDS=$PWD/sh.txt IMG=$IMG bash run-isc.sh 50 7000:4:26:0100000000000000 scenario=cgi rec=/tmp/rec-cgi.json
#   -> [peer] CGI request: {"kind":1,...,"method":1,"uri":"/get_commandlist.cgi?a=1",...,"remote":"127.0.0.1"}
#   -> wget prints "MN peer answered /get_commandlist.cgi?a=1"
# select and recvfrom on a UDP socket (ports 3/4): socket, bind :8098, three
# selects (read, write only, except only; 1 s each), a second socket's sendto
# "hello" and "abc", a select for read, recvfrom 8, close both. No guest client:
# the shell only says when isc_socket runs.
cat > sh.txt <<'X'
10000 while ! pidof isc_socket >/dev/null; do sleep 1; done; sleep 2; echo UDP_$((40+2))_UP
X
SHCMDS=$PWD/sh.txt IMG=$IMG bash run-isc.sh 60 7000:4:26:0100000000000000 \
    scenario=udp waitFile=/tmp/a53isc/qemu.out waitFor=UDP_42_UP port=8098 rec=/tmp/rec-udp.json
#   -> [peer] select (write only, 1 s) -> 1 ... wr[0]=0     (the except result over the write set)
#   -> [peer] recvfrom -> +0x20 8 sockaddr [08 00 00 00 7f 00 00 01 ...] +0x30 16 ...; data "helloabc"

# isc_file (ports 5/6): the peer serves one file as FILEISCAM; a GET of a media
# extension goes from lighttpd to isc_file, whose calls come out on port 5
cat > sh.txt <<'X'
10000 while ! pidof isc_file >/dev/null; do sleep 1; done; sleep 3; wget -S -O - http://127.0.0.1/DCIM/100OLYMP/P1010001.JPG
X
SHCMDS=$PWD/sh.txt IMG=$IMG bash run-isc.sh 80 7000:4:26:0100000000000000 scenario=file rec=/tmp/rec-file.json
#   -> [peer] ... cmd 19 attributes("C:\DCIM\100OLYMP\P1010001.JPG"), cmd 1 size, cmd 2 open, cmd 3 read, cmd 0 close
#   -> wget: Content-type: image/jpeg, Content-Length: 26, the peer's bytes

# isc_olnet (ports 20/19): requests as the MN's helper sends them (cmd in hex[:data])
cat > sh.txt <<'X'
10000 while ! pidof isc_olnet >/dev/null; do sleep 1; done; sleep 4; echo OLNET_$((40+2))_UP
X
SHCMDS=$PWD/sh.txt IMG=$IMG bash run-isc.sh 80 7000:4:26:0100000000000000 scenario=olnet \
    waitFile=/tmp/a53isc/qemu.out waitFor=OLNET_42_UP olnet=3e6:03000000,131,65,66,1 rec=/tmp/rec-olnet.json
#   -> [peer] olnet answer cmd 0x3e6: +0 0x8000 result 0 len 0 ...

# wifi_upnp, wifi_mdns, wifi_remocon and blebridge side by side (keep console
# lines short: a long one loses bytes in the console's RX)
cat > sh.txt <<'X'
9000 while ! pidof wifi_mdns>/dev/null;do sleep 1;done
12000 sleep 4;ps;echo WIFI_$((40+2))_UP
45000 cat /tmp/upnp.dat;ps
X
SHCMDS=$PWD/sh.txt IMG=$IMG bash run-isc.sh 170 7000:4:26:0100000000000000 scenario=wifi \
    waitFile=/tmp/a53isc/qemu.out waitFor=WIFI_42_UP rec=/tmp/rec-wifi.json
#   -> [peer] upnp kind 0: node 1 +2 0x0 ...; upnp kind 1: ... +2 0xffff after 36191 ms
#   -> [peer] datagram 60: 50 c3 c3 50 00 28 .. | 90 60 00 00 ... | 45 58 54 2d 48 44 52 21 00 01 02 ...
#   -> [peer] ble cmd 1: port 29 node 1 +4 -102 after 5175 ms
# (SOCK, MON, UART and OUT may be set to run two oracles side by side)

# (run-isc.sh leaves the vCPUs' registers in $OUT/regs.txt; RAMDUMP=1 also saves
# the kernel's RAM, as qrun.sh does: read its log with node dmesg.mjs $OUT/ram.bin)

# the MN-side transport also self-checks with no QEMU at all:
node iscpeer.mjs selftest     # cb magic + FIFO + the alloc_mem pool round-trip

# static side: the static harness (stock VM qemu) and the daemon decode
IMG=$IMG bash qrun.sh 25 && node dmesg.mjs /tmp/a53run/ram.bin | tail
ROOT=<extracted rootfs> bash dis-daemons.sh
```

On **stock** (unpatched) virt the custom windows have no backing, so `qrun.sh`
stops at `isc: isc_start failed -6` -- the measurement that motivates the device.

## The custom hardware windows (decoded for the device model)

All register facts are **D** from the A53's own aarch64 code at the address
shown (`iscdrv.ko` offsets, or kernel VAs against `vmlinux.elf`); doorbell/IRQ
numbers cross-check the MN side in `docs/hle-gaps/4.11.md` 4.11.1.

- **`mn_sio_uart` console** `0x9a500600` (D, `mn_sio_uart_serial_out`
  `0xffffff80082934e8`, `console_putchar` `0xffffff8008293c00`): TX byte at
  `membase+0x18`; `console_putchar` writes it only when status `+0x44` bit 15 is
  clear **and** `+0x1c` is non-zero. The real block is `ntcj,mn-sio-1-uart`. The
  tty side (D, kernel `0xffffff8008293e00..0xffffff80082947bc`): `+0x1c` is the TX
  FIFO's free count (`tx_chars` `..4138` writes at most that many bytes, the drain
  wait `..3850` compares it with the DT's `fifo-size` `0x80`), `+0x28` bit 7 the TX
  interrupt enable, `+0x0c` the RX count and `+0x08` the RX byte (the one handler
  `..4448` on both lines), `+0x50` the line status. `om-isc` models it: `+0x1c`
  reads `0x80`, `+0x44` and `+0x50` read 0, TX `+0x18` goes to QEMU's stderr, the
  TX line (SPI `0x15e`) is high while `+0x28` bit 7 is set, RX bytes come from the
  `OM_ISC_UARTDEV` chardev with the RX line (SPI `0x15d`) high while any wait, and
  other offsets are storage. Before, `+0x1c` read 1 and no TX interrupt existed:
  every userspace write to the console stopped after its first bytes and blocked
  its writer (the wifi script with it). A dev aid, not ISC itself.
- **`irqcon`** four MN INTC banks `0x99200000 / 0x99300000 / 0x99b00000 /
  0x99b80000` (D, `nep1.dts` `irqcon@99200000`, and the same four in iscdrv's
  `.rodata+0x110`). GIC parents SPI `0x1c0/0x1c2/0x1c4/0x1c6`. A53-side use
  (D, `irqam32_notify` `0xffffff800826fd98`, `irqam32_entry`
  `0xffffff800826fe28`): a *notify* writes `(1<<bit)` at `bank+0x800+(k-1)*8`;
  the *entry* (`0xffffff800826fe48`) reads the pending word at
  `bank+0x880+j*8`, acks by writing the bits it saw to `bank+0x884+j*8`
  (write-1-to-clear, the store at `0xffffff800826fef8`), then demuxes to the
  handlers registered by `irqarm_entry_handler`. The
  ISC receive handler is registered on virtual IRQ **14** (D, `isc_system_init`
  `iscdrv.ko+0xa80`: `irqarm_entry_handler(14, isc_receive_interrupt)`).
- **ISC doorbells** (D, `isc_send` `iscdrv.ko+0x1c48`, tail `0x1ea4..0x1f40`):
  to send to node `n`, write `0x4000` to `isc_driver+[24+8*n]` i.e. the bank for
  that node, `+0x800` for nodes 0..3 and `+0x880` for node 4. The bank order is
  the `.rodata+0x110` array above. So the A53 rings the MN by `0x4000` ->
  `bank(node)+0x800`; the MN rings the A53 by `0x4000` -> `bank0+0x880`
  (`0x99200880`), which must raise the A53's IRQ 14.
- **ISC hardware lock** `0x97000000`, `0x200` bytes (D, `isc_lock_init`
  `0xffffff8008583460` ioremaps `0x97000000` len `0x200`). Per-id byte at
  `lockbase + 64*id` (`id`=7 for the drv lock); `isc_send` takes it with an
  LL/SC exclusive byte (`ldaxrb`/`stlxrb`, `iscdrv.ko+0x1d24`). Model as normal
  (not device) memory so the exclusive monitor works.
- **SCCORE control** `0x97f00b80`, `0x80` bytes (D, `scc_init`
  `0xffffff80085833e4` ioremaps it). Plain storage for phase c.
- **ISC control block** `0x97f00c00`, `0x400` bytes, and **shared memory**
  128 KiB at `0x63fe0000` (MN view) / `0x2_a3fe0000` (A53 view)
  (D, `iscdrv.ko` `.data`: `config_isc_cb_addr/size`, `config_isc_mem_addr[5]`,
  `config_isc_channel_nr=0x30`, `config_isc_drv_lock_id=7`). The two views are the
  **same** physical memory (the A53 reaches an MN buffer through `/dev/mem` at
  `(addr & 0x3fffffff) | 0x2_80000000`, D `isc_socket.dis 0x12b3c`), so `om-isc`
  backs both with one region. The shared memory is an `ISC_alloc_mem` memblock
  pool whose header + free-list the MN writes at the pool base (D,
  `memblock_init` `iscdrv.ko+0x34f8`, `memblock_alloc` `+0x3558`, `findrun`
  `+0x3250`, and the MN builder `0x50aa63c5`): `+0` u16 shift, `+2` u16 nblocks,
  `+4` u16 head, `+8` a run-length doubly-linked free list (`link[i]={lo,hi}`,
  sentinel `link[0]`; a run of length L at block i records L at `link[i+1].lo` /
  `link[i+L-1].lo`, or sets bitmap2 bit i when L==1), then three bitmaps
  (allocated, single-block runs, attached). The control block's `+4` is the size
  of this metadata (`0x1000`: the allocator maps that much and accepts blocks from
  `+4 >> shift` on), and each FIFO header's `+8` the page frame of that node's
  view of the pool (`isc_mem_paddr` `+0x2830` adds it for an attach). Layout, the
  FIFO format, and the pool are implemented in `iscpeer.mjs`; also `docs/a53-spec.md`
  9.1 and `docs/hle-gaps/4.11.md` 4.11.1.
- **`mn-mmc`** SDIO `0x9ac02000` (CYW43455): model as "no card / no SDIO
  device" so `isc_olnet`'s Wi-Fi bring-up fails cleanly (see `docs/a53-spec.md`
  6). Not needed for ISC itself.

Every window a device model does not implement should **log loudly** (an
unassigned-access abort, as virt already does -- see below), never silently
return 0.

## Why stock virt stops (X), and how the device fixes it

On **stock** virt with `-m 2G` the windows fall inside the machine RAM span, and
arm64 `__ioremap` refuses to map RAM, so `isc_lock_init` / `irqcon` / `isc_start`
all fail (`isc: isc_start failed -6`, `ENXIO`). The `om-isc` device + patch solve
every piece:

- **Backing at the true addresses.** `om-isc` aliases one shared
  `memory-backend-file` into system memory at `0x97000000` (lock, normal RAM so
  the LL/SC monitor works), `0x97f00b80` (scc), `0x97f00c00` (control block +
  FIFOs), and the bulk `alloc_mem` pool -- with **both** `0x63fe0000` and
  `0x2_a3fe0000` aliasing the one pool region so a buffer is coherent across the
  MN and A53 views -- all at *higher priority* than the machine RAM so they
  override it. `run-isc.sh` also passes `mem=0x5140000` so the kernel's own RAM
  stays the A53's real 81 MiB and these windows are not "RAM" to `__ioremap`
  (which then succeeds). The peer (`iscpeer.mjs live`) mmaps the same file,
  publishes the control block and the memblock pool header, and reads/writes the
  FIFOs directly; its address->offset map matches the device's `O_*` layout.
- **The receive interrupt.** The A53's `isc_receive_wait` sleeps on the IRQ-14
  waitqueue with no timeout, so MN->A53 needs a real interrupt. `om-isc` models
  the four `irqcon` banks as MMIO; a byte from the peer on the chardev sets
  `bank0 +0x880` bit 14 (`0x4000`) and raises the bank's GIC SPI (level, lowered
  once the guest's write-1-to-clear ack at `+0x884` clears it). The board hook wires the banks to GIC SPIs
  `0x1c0/0x1c2/0x1c4/0x1c6`, which the A53's `irqcon` driver *requires*
  (`irqcon_postcore_init` hardcodes `irq-0x1c0 <= 7`, D at kernel
  `0xffffff8008583268`); virt's GIC is widened to `NUM_IRQS 512` in the patch so
  it can represent SPI `0x1c6`. `irqcon` then demuxes SPI `0x1c0` bit 14 to the
  handler registered by `isc_system_init` (`irqarm_entry_handler(14, ...)`), i.e.
  `isc_receive_interrupt`.
- **A53->MN** needs no guest interrupt: the A53 rings `bank(n)+0x800`, an MMIO
  write `om-isc` catches and forwards to the peer as one byte, after which the
  peer drains that node's FIFO.

The `om-isc` device logs any offset it does not model via `LOG_UNIMP` and reads 0.

### Measured live (X, `run-isc.sh`)

- `isc_start` succeeds (no `-6`); the A53 posts port-27 `{01 00 00 00}`.
- A port-26 kind-3 request is delivered over IRQ 14; the A53's survival child
  replies on port 27 echoing the requested malloc size (send `0x40` -> reply
  `{40 00 00 00}`), a full MN->A53->MN round-trip.
- `hhhr` answers a 48-byte port-30 request with a 112-byte reply on port 31 to
  node 0 (CPU 0) -- matching the static decode.
- The A53's own `ISC_alloc_mem` succeeds against the peer's pool: `dbgterm_server`
  takes the first free block (bitmap bit set, free-list head advances). Before the
  pool-header fix every A53 `alloc`/`attach` returned an error.
- Console captured: the A53 boots through `Starting OLYMPUS APP...` / `sccore
  start!!` / `dbgterm server start!!`.
- The wifi script's daemons run (`ps` on the console shell; `lighttpd` on :80).
- `isc_socket` end to end: socket -> fd, bind/listen -> 0, accept -> a new fd and
  the client's address, recv/send through MN pool buffers (the `/dev/mem` alias),
  close -> 0, getsockerr -> 0; the guest's `wget` gets the MN's reply.
- `isc_cgi` end to end: a GET and a POST through `lighttpd` reach the peer as
  info blocks in an A53-allocated pool buffer, and the peer's reply chunk comes
  back out of `wget`. `dbgterm_server`'s attach errors are gone (fix 5).
- **Not yet live:** `connect`, `sendto`, `recvfrom`, `shutdown`, `select`,
  `get`/`setsockopt`; a CGI body over one chunk; a multi-chunk reply. See
  `docs/a53-spec.md` 9.1 and 10.
