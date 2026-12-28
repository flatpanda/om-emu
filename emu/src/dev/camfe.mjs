// S-CAMFE: the camera front end's control plane (docs/hle-gaps/4.2.md 4.2.5, 4.2.6 and 4.2.27; E143, the player's
// cam_fe opt-in, off by default). It began as the register file of cam.c's second init (0x50155357, USTART's call at
// 0x50024d80), which writes 256 registers in 15 blocks (the sync generators 0x9b000000 and 0x9b080000, the SLVS
// receiver 0x98280000, the PRO, AE / AWB, AF, PFP and DMA units, the camera clock and control block 0x9b500000,
// 0x9b180000, 0x9b200000, 0x9b280000, 0x9b680000 and the words 0x9a801c00..0x9a801c34) and reads 16 of them (X: its
// trace under a recording stub, every access 4 bytes; D: the code at the pcs named below). It now also takes what the
// sensor's power-on, its live requests and its power-off write, and models of it: SSG1's frame, line events and timers
// on IRQs 15 to 17 (camsync.mjs), the register DMA on IRQ 40 (camdma.mjs), SSG1's serial commands into the sensor's
// registers (IRQ 18) and the receiver's link (IRQ 247) here, the exposure units' ends on IRQs 32 and 33 (camae.mjs) and
// the mechanism unit's pulse channels on IRQ 13 (mecwave.mjs). Not modelled: the picture, so no PRO, AWB, AF or PFP
// unit runs (their registers beyond the init's are refused) and no sum or pixel is made; what a gate, a clock or a
// stored word does. Every register is one of these:
//   - PROGRAM below lists, by register, the values the init writes (X, recorded from the trace; the RMW registers'
//     values are those A-CAMFE-1 gives them). A write of one of them is kept; any other value is UNKNOWN, unless a list
//     below has the register too, so a write that would start a unit without a model stops loudly
//   - STORAGE lists the registers the power-on and the live requests write beyond it: any value is kept, and read back
//   - GATES, SSG, LINK and the modules above: the words with a meaning here (accept, live_read)
//   - A-CAMFE-1 (I): the registers the init reads before it writes them read 0 (their reset value is ?). They are the
//     read-modify-writes 0x9a801c00..0x9a801c30 (but +0x18; |= 1, |= 2, |= 4, each under the lock 0x500640d4 /
//     0x500640de, 0x501639bb..0x50163ca6), 0x9b000000 and 0x9b080000 (&= ~8, 0x501a0948, 0x501a2de0) and 0x9b000a08
//     (&= ~0x10000000, 0x5019d89f); the init branches on none of the values it reads there (D), so the reset value
//     reaches only the bits it does not touch, which nothing in the lab reads. Read again they give what was written
//   - A-CAMFE-2 (I): the clock block's +0xa08 bit 0, which the init writes 1 and then polls until it does not read 1
//     (0x5016381a..0x5016382c, D), has cleared at the next read (how long the hardware takes is ?)
//   - every other read (the clock gates 0x9b5008xx included: no code in cam.c's range reads them by address, D), a
//     width other than 4, any other address and a debugger write are UNKNOWN (a bus error, printed for a CPU access)
// IRQs 19 to 22, 24 to 31, 34 to 39, 41 to 43 and 243 to 246, which the init attaches too, are not driven.
// The power-on's clock enables (docs/hle-gaps/4.2.md 4.2.6; POWER_ON below). cam_seq_power.c's power-on (cam.c's request
// 6) turns the camera clocks on before it programs anything else in these blocks (its event 0x10800000,
// 0x5019caac -> 0x5019d213), through the clock block's gate functions: each keeps a count in RAM and writes its gate's
// bit to the gate's "on" word when the count leaves 0 and to its "off" word when it returns to 0 (D: 0x5015ff11 /
// 0x629a7f37 with 0x2000 to +0x800; 0x5015fbc3 / 0x5015ff58, 0x629a7f2a, 1 to +0x800 / +0x808; 0x501602fa /
// 0x50160601, 0x629a7f50, 1 to +0x810 / +0x818, around every access of SSG1's registers; 0x501609e6, 0x629a7f3a, 1 to
// +0x870). The init's program holds those of +0x800..+0x818; the power-on adds (X: its trace; D: the pcs)
//   +0x870 = 1          0x501609f6, the gate 0x501609e6 turns on at a count of 0 (which clock is ?)
//   +0x008 = 0x700      0x5015fb32 (0x5015fb17, count 0x629a7f28; its reverse 0x5015fb69 writes 0x700 to +0x004: a
//                       set / clear pair of three enable bits, I; the init writes 0x100 here)
//   +0x9a0, +0x9e0      cam_cpm.c's 0x5016591d(0x20000010): group 1 ors its low 29 bits into both
//                       (0x50165955..0x50165962), each read first: A-CAMFE-1 again (the code branches on neither
//                       value, D); then the update strobe +0xa08 = 1 and its poll (0x50165b31, A-CAMFE-2's word)
// They are enables with no reader in the lab, so the register file takes them; the power-off's words are POWER_OFF.
// SSG1's command unit (docs/hle-gaps/4.2.md 4.2.6 and its 2026-11-22 subsection; SSG below), the unit that sends the
// sensor its serial commands (that role I). Its driver 0x5019deed..0x5019e47c (D) and the SSG's requests 7 / 8
// (0x5019d91a, 0x5019dacb -> 0x5019dc8f) use, of SSG1 at 0x9b000000:
//   +0x000      bit 6 cleared before a start (0x5019e076) and set again when a queue empties (0x5019e2e7,
//               0x5019e418): the init's word (A-CAMFE-1), which now takes 0x40 beside 0
//   +0x004      status, write 1 to clear (IRQ 18's handler 0x5019e218 reads it, ands +0x014 and writes the result
//               back): bit 21 a mode-0 batch's end (0x5019e279), bit 20 a mode-1 entry's end (0x5019e34b), bit 22
//               a one-shot call (0x5019e47c; the model never sets it). IRQ 18 is high while status & +0x014 is not 0
//   +0x014      the interrupt mask the init writes (0x700000), read by the handler
//   +0x60c      read before and between the unit's accesses into 0x62a25ee4, which nothing reads (D: the word's ten
//               references are stores); reads 0 (A-CAMFE-4)
//   +0xa00      the start: count << 8 | 1 (count 1..120 entries of the command RAM, 0x5019e167..0x5019e171) starts
//               a run; 0 after an end (0x5019e287, 0x5019e38f). A run ends after RUN_NS + ENTRY_NS per entry of lab
//               time (A-CAMFE-3; with +0xa14 = 1 and +0xa18 bit 0 the count starts at the line in +0xa18's high half
//               of the running frame), with status bit 21 when +0xa04 bit 8 is set (a mode-0 batch) and bit 20 when it is
//               clear (a mode-1 entry, count 1). Mode 0 and mode 1 both write 0x101 for one entry; what tells them
//               apart in the unit is not in the code: the model takes +0xa04 bit 8, which mode 1 sets from its table
//               word 0x62a254e0 (0x5019e1f4) and which the driver sets again when the mode-1 queue empties
//               (0x5019e3ef..0x5019e3fa), while the power-on's +0xa04 = 0x2100 has it set (I, part of A-CAMFE-3)
//   +0xa04..+0xa64  the unit's configuration (+0xa04, +0xa08, +0xa0c, +0xa14, +0xa18, +0xa1c, +0xa20, +0xa24 and
//               the ten words +0xa40..+0xa64, 0x5019dc8f by the parameter table's flags; +0xa14 by 0x5019dc77, the
//               enqueue's read 0x5019e01e and the handler's restore 0x5019e31b / 0x5019e44c): storage, a read
//               before the first write UNKNOWN (+0xa08 keeps A-CAMFE-1). What their values mean (the run's timing,
//               +0xa1c, I) is not modelled
//   +0xa10      the sensor's reply to a mode-1 entry (0x5019e366): UNKNOWN, as nothing in the lab answers for the
//               sensor
//   +0x3000..+0x33bf  the command RAM, 120 entries of two words (0x5019e100..0x5019e10f, 0x5019e1b0..0x5019e1bd):
//               write-only storage; a run's entries are kept in runs (the newest RUNS_KEPT)
// A start while a run is in progress, or with a count of 0 or above 120, is UNKNOWN.
// S-IMGSENSOR (4.2.27): the image sensor behind that channel is a file of 64 KiB of registers (their addresses are the
// commands' own) that takes each byte at the run's end and does nothing with it, but for register 2, whose value 1 is
// its output on (I: the power-on's last single command, and what the receiver's link then follows).
// A-CAMFE-7 (I): the receiver tells of its link (0x982800a0 bit 16, IRQ 247, 0x5019f5da) once, LINK_NS after the output is
// on and bit 29 of 0x9b000b8c, 0x9b000ba0 and 0x9b000bb4 is set; again only after one of them was off.
// Built on demand by the probe (src/lab/take.mjs H-CAMINIT2), not by the machine.
import { BUS, K_MMIO, addRegion, findRegion, dbgWord, ctx } from '../core/mem.mjs';
import { CLOCK_NONE } from './timer.mjs';
import { SsgFrame, ACTIVE, HOLD } from './camsync.mjs';
import { RegDma, CHANNEL, CHANNELS, DESC, DESC_END, DMA_NS, STATUS, STATUS2, VALID, VALID_END } from './camdma.mjs';
import { WaveUnit, WAVE_IRQ } from './mecwave.mjs';
import { AeUnits, AE_UNITS } from './camae.mjs';
import { hex8 } from '../util/hex.mjs';

// [64 KiB block base, [[offset, value...]...]]: the second init's writes (X, 2026-11-10)
export const PROGRAM = [
  [0x98280000, [[0x198, 0x1]]],
  [0x9A800000, [[0x1C00, 0x1, 0x3, 0x7], [0x1C04, 0x1, 0x3, 0x7], [0x1C08, 0x1, 0x3, 0x7], [0x1C0C, 0x1, 0x3, 0x7],
    [0x1C10, 0x1, 0x3, 0x7], [0x1C14, 0x1, 0x3, 0x7], [0x1C18, 0x1], [0x1C1C, 0x1, 0x3, 0x7],
    [0x1C20, 0x1, 0x3, 0x7], [0x1C24, 0x1, 0x3, 0x7], [0x1C28, 0x1, 0x3, 0x7], [0x1C2C, 0x1, 0x3, 0x7],
    [0x1C30, 0x1, 0x3, 0x7], [0x1C34, 0x1]]],
  [0x9B000000, [[0x0, 0x0], [0x14, 0x700000], [0xA08, 0x0]]],
  [0x9B080000, [[0x0, 0x0]]],
  [0x9B180000, [[0x0, 0x0], [0x8, 0x2], [0x10, 0x11], [0x20, 0xFFFF], [0x28, 0x8A0000], [0x2C, 0x8A0000],
    [0x50, 0x33], [0x54, 0x1211100F], [0x58, 0x1]]],
  [0x9B200000, [[0x0, 0x0]]],
  [0x9B280000, [[0x0, 0x0], [0x10, 0x0], [0x20, 0x0], [0x28, 0x0]]],
  [0x9B300000, [[0x0, 0x0], [0x2C, 0x11], [0x320, 0x33], [0x324, 0x3A393837], [0x328, 0x3E3D3C3B],
    [0x32C, 0x4241403F], [0x800, 0x0], [0x82C, 0x11], [0xB20, 0x33], [0xB24, 0x3A454443], [0xB28, 0x3E3D3C3B],
    [0xB2C, 0x4241403F], [0x1000, 0x0], [0x102C, 0x11], [0x1234, 0x460033], [0x1800, 0x0], [0x182C, 0x11],
    [0x1A34, 0x470033], [0x2000, 0x0], [0x202C, 0x11], [0x2800, 0x0], [0x282C, 0x11], [0x3000, 0x0], [0x302C, 0x11],
    [0x3800, 0x0], [0x382C, 0x11], [0x4000, 0x0], [0x402C, 0x11], [0x4800, 0x0], [0x482C, 0x11]]],
  [0x9B380000, [[0x0, 0x0], [0x14, 0x11], [0x24, 0x494833], [0x1000, 0x0], [0x1014, 0x11], [0x1024, 0x4B4A33],
    [0x2000, 0x0], [0x2014, 0x11], [0x2024, 0x4C33], [0x2800, 0x0], [0x2814, 0x11], [0x2824, 0x4E4D33],
    [0x3000, 0x0], [0x3014, 0x11], [0x3024, 0x504F33], [0x3800, 0x0], [0x3814, 0x11], [0x3824, 0x525133],
    [0x4000, 0x0], [0x4014, 0x0], [0x4024, 0x5333]]],
  [0x9B400000, [[0x0, 0x0], [0x80, 0x11]]],
  [0x9B480000, [[0x0, 0x0], [0x54, 0x33], [0x58, 0x65646362], [0x5C, 0x69686766], [0x60, 0x6D6C6B6A],
    [0x64, 0x71706F6E], [0x68, 0x747372], [0x88, 0x101]]],
  [0x9B500000, [[0x0, 0x0], [0x8, 0x100], [0xC, 0x3], [0x10, 0x3], [0x20, 0x703F], [0x24, 0x103F], [0x180, 0x0],
    [0x184, 0x0], [0x348, 0x0], [0x358, 0x0], [0x380, 0x10000], [0x384, 0x0], [0x498, 0x0], [0x49C, 0x0],
    [0x4A0, 0x0], [0x4A4, 0x0], [0x4A8, 0x0], [0x4D8, 0x0], [0x4DC, 0x0], [0x4E0, 0x0], [0x4E4, 0x0], [0x4E8, 0x0],
    [0x518, 0x0], [0x51C, 0x0], [0x520, 0x0], [0x524, 0x0], [0x528, 0x0], [0x558, 0x0], [0x55C, 0x0], [0x560, 0x0],
    [0x564, 0x0], [0x568, 0x0], [0x598, 0x0], [0x59C, 0x0], [0x5A0, 0x0], [0x5A4, 0x0], [0x5A8, 0x0], [0x5D8, 0x0],
    [0x5DC, 0x0], [0x5E0, 0x0], [0x5E4, 0x0], [0x5E8, 0x0], [0x604, 0x0], [0x608, 0x0], [0x60C, 0x0], [0x610, 0x0],
    [0x614, 0x0], [0x800, 0x2000, 0x1, 0x2, 0x8, 0x10, 0x20, 0x400, 0x800, 0x1000, 0x80, 0x100, 0x200, 0x40],
    [0x808, 0x2000, 0x1, 0x2, 0x8, 0x10, 0x20, 0x400, 0x800, 0x1000, 0x80, 0x100, 0x200, 0x40],
    [0x810, 0x1, 0x2, 0x8, 0x10, 0x20, 0x400, 0x800, 0x80, 0x100, 0x200, 0x40],
    [0x818, 0x1, 0x2, 0x8, 0x10, 0x20, 0x400, 0x800, 0x80, 0x100, 0x200, 0x40], [0x820, 0xFFF], [0x828, 0x0],
    [0x830, 0x0], [0x838, 0xFFF], [0x850, 0x8, 0x400, 0x800, 0x1000], [0x858, 0x400, 0x800], [0x880, 0x2],
    [0x888, 0x2], [0x890, 0x1, 0x2], [0x898, 0x1, 0x2], [0x8C0, 0x1FE0FE1F], [0x8C4, 0x7FF003F], [0x8C8, 0x0],
    [0x8CC, 0x0], [0x8D0, 0x1FFFFFF], [0x8D8, 0x0], [0x8E8, 0x0], [0x8EC, 0x0], [0x8F0, 0x1FE0FE1F],
    [0x8F4, 0x7FF003F], [0x8F8, 0x0], [0x900, 0x1FFFFFF], [0x918, 0x7FFFFF], [0x920, 0x0], [0x928, 0x7FC000],
    [0x930, 0x3FFF], [0x940, 0x3], [0x944, 0x0], [0x948, 0x0], [0x94C, 0x3], [0x950, 0x1], [0x954, 0x0],
    [0x958, 0x1], [0x95C, 0x0], [0x980, 0xFFFFFF], [0x984, 0x7FFFF], [0x988, 0xFFFFFFF], [0x98C, 0x7FFFFFF],
    [0x990, 0x1FFFFFFF], [0x994, 0x3FFF], [0x998, 0x3FFF], [0x9C0, 0xFFFFFF], [0x9C4, 0x7FFFF], [0x9C8, 0xFFFFFFF],
    [0x9CC, 0x7FFFFFF], [0x9D0, 0x1FFFFFFF], [0x9D4, 0x3FFF], [0x9D8, 0x3FFF], [0xA00, 0x23], [0xA04, 0x0],
    [0xA08, 0x1]]],
  [0x9B580000, [[0x4, 0x1F], [0xC, 0x1F], [0x14, 0x1F], [0x1C, 0x1F], [0x24, 0x1FF], [0x2C, 0x1FF], [0x34, 0x1],
    [0x3C, 0x1], [0x204, 0x1], [0x20C, 0x1], [0x404, 0x1], [0x40C, 0x1], [0x604, 0x1], [0x60C, 0x1], [0x804, 0x1],
    [0x80C, 0x1], [0xA04, 0x1], [0xA0C, 0x1], [0xC04, 0x1], [0xC0C, 0x1], [0xE04, 0x1], [0xE0C, 0x1], [0x1004, 0x1],
    [0x100C, 0x1], [0x1204, 0x1], [0x120C, 0x1], [0x1404, 0x1], [0x140C, 0x1], [0x1604, 0x1], [0x160C, 0x1],
    [0x1804, 0x1], [0x180C, 0x1], [0x1A04, 0x1], [0x1A0C, 0x1], [0x1C04, 0x1], [0x1C0C, 0x1]]],
  [0x9B600000, [[0x4, 0x3FFFF], [0xC, 0x3FFFF], [0x14, 0x1], [0x1C, 0x1], [0x204, 0x1], [0x20C, 0x1], [0x404, 0x1],
    [0x40C, 0x1], [0x604, 0x1], [0x60C, 0x1], [0x804, 0x1], [0x80C, 0x1], [0xA04, 0x1], [0xA0C, 0x1], [0xC04, 0x1],
    [0xC0C, 0x1], [0xE04, 0x1], [0xE0C, 0x1], [0x1004, 0x1], [0x100C, 0x1], [0x1204, 0x1], [0x120C, 0x1]]],
  [0x9B680000, [[0x0, 0x0], [0x8, 0x1]]],
];
// A-CAMFE-1's read-before-write registers, A-CAMFE-2's poll word
export const RMW = [0x9A801C00, 0x9A801C04, 0x9A801C08, 0x9A801C0C, 0x9A801C10, 0x9A801C14, 0x9A801C1C, 0x9A801C20, 0x9A801C24,
  0x9A801C28, 0x9A801C2C, 0x9A801C30, 0x9B000000, 0x9B080000, 0x9B000A08];
export const POLL = 0x9B500A08;
// the values cam_seq_power.c's power-on writes to the clock block beyond the init's (the header's paragraph), and
// its two read-before-write registers (A-CAMFE-1)
export const POWER_ON = [[0x9B500000, [[0x8, 0x700], [0x870, 0x1], [0x9A0, 0x10], [0x9E0, 0x10]]]];
// what the power-off (request 5) writes beyond both (X): 0x501a2101, 0x50156916, 0x501615aa, 0x50165aab and 0x50165ab5
export const POWER_OFF = [[0x9B000000, [[0xBDC, 0x1]]], [0x9B280000, [[0x4, 0x2]]], [0x9B500000, [[0x994, 0x7FFF], [0x9D4, 0x7FFF]]], [0x9B680000, [[0x4, 0x1]]]];
// and reads back of the init's words (0x50165a23, 0x50165a2d, 0x50165aa8, 0x50165ab2)
export const OFF_RMW = [0x9B500980, 0x9B5009C0, 0x9B500994, 0x9B5009D4];
// (0x5016591d, 0x501965bd..0x5019667d, 0x50166878 and 0x50166a76..0x50166a8a; no branch depends on any of them, I)
export const POWER_RMW = [0x9B5009A0, 0x9B5009E0, 0x9B5009B4, 0x9B5009F4,
  ...[0x60, 0xB0, 0xE0, 0x110, 0x130, 0x190, 0x300, 0x328, 0x380, 0x3E0, 0x480, 0x4C0].map((o) => 0x9B180000 + o),
  ...[0x860, 0x8B0, 0x910, 0x930, 0x990, 0xB00, 0xB28, 0xB80, 0xBE0, 0xC80, 0xCC0].map((o) => 0x9B180000 + o),
  ...[0x640, 0x840, 0xA40, 0xC40, 0xE18, 0xE1C].map((o) => 0x9B600000 + o)];
// The registers the power-on writes beyond the init's program, by the CPU or by the register DMA (X, its trace,
// 2026-12-27): storage, whatever the value, but for the words the model reads itself (accept). [64 KiB block base,
// [[first offset, end]...]]
export const STORAGE = [
  [0x98280000, [[0x0, 0xA0], [0xA4, 0x19C]]],
  [0x98B00000, [[0x140, 0x154], [0x184, 0x18C]]],
  [0x99D00000, [[0x330, 0x334], [0x340, 0x344], [0x57C, 0x584], [0x5C4, 0x618], [0x630, 0x634], [0x87C, 0x884],
    [0x8C4, 0x918], [0x930, 0x934]]],
  // SSG1: the whole rows of its settings (the first live request writes them all, zeros too)
  [0x9B000000, [[0x8, 0x14], [0x1C, 0x28], [0x2C, 0x38], [0x4C, 0x58], [0x5C, 0x60], [0xC0, 0xEC], [0x104, 0x138],
    [0x13C, 0x154], [0x180, 0x198], [0x1A0, 0x1D8], [0x200, 0x250], [0x280, 0x30C], [0x380, 0x448], [0x4C0, 0x57C],
    [0x580, 0x5D4], [0x880, 0x900], [0x900, 0x9F0], [0xB80, 0xC10]]],
  [0x9B180000, [[0x4, 0x10], [0x14, 0x20], [0x24, 0x28], [0x30, 0x50], [0x5C, 0x500], [0x860, 0x864], [0x8B0, 0x8B4],
    [0x910, 0x914], [0x930, 0x934], [0x990, 0x994], [0xB00, 0xB04], [0xB28, 0xB2C], [0xB80, 0xB84], [0xBE0, 0xBE4],
    [0xC38, 0xC3C], [0xC80, 0xC84], [0xCC0, 0xCC4]]],
  [0x9B200000, [[0x4, 0xFC8], [0xC000, 0xD450], [0xE000, 0xF450]]],
  [0x9B280000, [[0x8, 0xC]]],
  [0x9B500000, [[0x8C, 0x90], [0xC0, 0xF0], [0x104, 0x16C], [0x340, 0x348], [0x34C, 0x35C], [0x600, 0x604],
    [0x618, 0x644], [0x648, 0x64C], [0x650, 0x670], [0x680, 0x770], [0x7C0, 0x7E0], [0x7E8, 0x7F0], [0x9A0, 0x9A8],
    [0x9B4, 0x9B8], [0x9E0, 0x9E8], [0x9F4, 0x9F8]]],
  // CWD, the units' writes to RAM: 14 channels of 0x200 bytes and the words all share
  [0x9B580000, [[0xC0, 0x1E00]]],
  [0x9B600000, [[0x210, 0x214], [0x240, 0x248], [0x280, 0x290], [0x2A0, 0x2A4], [0x2C0, 0x2F0], [0x300, 0x330],
    [0x340, 0x344], [0x410, 0x414], [0x440, 0x448], [0x480, 0x490], [0x4A0, 0x4A4], [0x4C0, 0x4F0], [0x500, 0x530],
    [0x540, 0x544], [0x6C0, 0x6F0], [0x700, 0x730], [0x8C0, 0x8F0], [0x900, 0x930], [0xAC0, 0xAF0], [0xB00, 0xB30],
    [0xCC0, 0xCF0], [0xD00, 0xD30], [0xE10, 0xE20], [0xE40, 0xE48], [0xE80, 0xE90], [0xEA0, 0xEA4], [0xEC0, 0xEF0],
    [0xF00, 0xF30], [0xF40, 0xF44], [0x1010, 0x1014], [0x1040, 0x1048], [0x1080, 0x1090], [0x10A0, 0x10A4],
    [0x10C0, 0x10F0], [0x1100, 0x1130], [0x1140, 0x1144], [0x1210, 0x1220], [0x1240, 0x1248], [0x1280, 0x128C],
    [0x12A0, 0x12A4], [0x12C0, 0x12F0], [0x1340, 0x1344]]],
  [0x9B680000, [[0x40, 0x54]]],
  [0x9C700000, [[0x440, 0x4F4], [0x580, 0x640], [0xC18, 0xC34], [0x1040, 0x1074], [0x1100, 0x1134], [0x1440, 0x1474],
    [0x1500, 0x1534], [0x1840, 0x1898], [0x1900, 0x1958], [0x1C40, 0x1C74], [0x2040, 0x2098], [0x2100, 0x2158],
    [0x2440, 0x24C8], [0x2500, 0x2564], [0x2598, 0x2750], [0x2840, 0x288C], [0x2900, 0x2940], [0x2998, 0x2ACC],
    [0x2C40, 0x2C74], [0x2D00, 0x2D34], [0x2D98, 0x2EA0]]],
];
// The clock block's gates: a pair's "on" word turns the bits written on, its "off" word off, and no code reads one back
// (docs/hle-gaps/4.2.md 4.2.27). Offset of the "on" word (the "off" word is 8 above) -> the units' bits
export const GATES = new Map([[0x800, 0x3FFF], [0x810, 0x3FFF], [0x840, 0x1], [0x850, 0x3FFF], [0x870, 0x3], [0x880, 0x3], [0x890, 0x3], [0x8A0, 0x1]]);
// SSG1's command unit (the header's paragraph)
export const SSG = {
  base: 0x9B000000, irq: 18, ctrl: 0x9B000000, status: 0x9B000004, mask: 0x9B000014, dummy: 0x9B00060C,
  start: 0x9B000A00, mode: 0x9B000A04, reply: 0x9B000A10, ram: 0x9B003000, entries: 120,
  // the configuration words the driver writes (storage)
  config: [0xA04, 0xA08, 0xA0C, 0xA14, 0xA18, 0xA1C, 0xA20, 0xA24, 0xA40, 0xA44, 0xA48, 0xA4C, 0xA50, 0xA54, 0xA58, 0xA5C, 0xA60, 0xA64].map((o) => 0x9B000000 + o),
  status_b: 0x9B000018, when: 0x9B000A14, line: 0x9B000A18,
  ctrl_bits: 0x7FE,           // +0x000: the driver's bit 6, the frame's stop (0x7fe)
  // a command entry: a register's byte {byte, value << 24 | the address's low byte << 16 | its high byte << 8 | chip},
  // or {other, a number}, whose meaning is ? (the firmware's commands 7, 8 and 9)
  byte: 0x60000000, chip: 0x81, other: 0xE0000000,
  batch_end: 1 << 21, entry_end: 1 << 20, batch_mode: 0x100,
};
// A-CAMFE-3 (I): a run of n entries ends RUN_NS + n * ENTRY_NS of lab time after its start (the unit's serial rate
// and +0xa18 / +0xa1c's meaning are not known; the driver waits for IRQ 18 with no timeout of its own, D 0x5019deed..
// 0x5019e47c, so only the lab's pace depends on it)
export const RUN_NS = 10e3, ENTRY_NS = 1e3;
// A-CAMFE-7 (the header)
export const LINK_NS = 10e3;
// the receiver's status (write 1 to clear) and its link bit, IRQ 247
export const LINK = { status: 0x982800A0, bit: 1 << 16, irq: 247, words: [0x9B000B8C, 0x9B000BA0, 0x9B000BB4], wait: 1 << 29, output: 0x0002 };
// SSG1's interrupts: status A's enable and status B's (0 of IRQ 18, the command unit's)
const SSG_IRQS = [[15, 0x9B000008, 0x9B00001C], [16, 0x9B00000C, 0x9B000020], [17, 0x9B000010, 0x9B000024], [18, 0x9B000014, 0]];
const CPM = 0x9B500000, DMA_IRQ = 40;
// the command runs whose entries are kept (the newest)
const RUNS_KEPT = 64;
// SSG1's command unit's words, named in a refusal
const SENSOR_SERIAL = (a) => (a >= 0x9B000A00 && a < 0x9B000A68) || a === 0x9B00060C || (a >= 0x9B003000 && a < 0x9B004000);
const REFUSED = {
  serial: 'SSG1\'s command unit, the sensor\'s serial channel',
  reply: 'SSG1\'s command unit\'s reply +0xa10: what the sensor answers is not modelled',
  outside: 'not one the second init or the power-on\'s clock enables touch',
  value: 'a value neither the second init nor the power-on\'s clock enables write',
  unwritten: 'a read before the first write',
  write_only: 'a register the firmware only writes here',
};

export class CamFe {
  constructor(machine) {
    this.m = machine;
    this.allowed = new Map();     // address -> Set of the values the program writes
    for (const [base, regs] of PROGRAM) for (const [off, ...vs] of regs) this.allowed.set((base + off) >>> 0, new Set(vs.map((v) => v >>> 0)));
    // the power-on's clock enables: address -> Set of values, beside the init's (kept apart: the init's check counts
    // the registers of its own program)
    this.power = new Map();
    for (const [base, regs] of [...POWER_ON, ...POWER_OFF]) {
      for (const [off, ...vs] of regs) this.power.set((base + off) >>> 0, new Set(vs.map((v) => v >>> 0)));
    }
    this.regs = new Map();        // address -> the value last written
    this.rmw = new Set([...RMW, ...POWER_RMW, ...OFF_RMW]);
    this.stored = new Set(STORAGE.flatMap(([base, list]) => list.flatMap(([lo, hi]) => Array.from({ length: (hi - lo) / 4 }, (_, k) => base + lo + 4 * k))));
    this.writes = 0; this.reads = 0;
    this.access = null;           // the CPU write in progress [address, value] (refuse)
    this.clock = machine.devices.clock; this.intc = machine.devices.intc;
    // SSG1's command unit: status A, the run in progress (due at that lab ns; Infinity while it waits for its line) and
    // the command RAM
    this.ssg = { status: 0, due: CLOCK_NONE, run: null, ram: new Uint32Array(SSG.entries * 2), runs: [], starts: 0, ends: 0, dropped: 0 };
    this.ssg_config = new Set(SSG.config);
    // S-IMGSENSOR: the sensor's registers as the commands leave them, and the entries that are not register writes
    this.sensor = new Uint8Array(0x10000); this.sensor_writes = 0; this.sensor_other = 0;
    const refuse = (why) => this.refuse(why);
    this.frame = new SsgFrame({ reg: (o) => this.regs.get(SSG.base + o) ?? 0, now: () => this.clock.t, refuse,
      status: (bits) => { this.ssg.status = (this.ssg.status | bits) >>> 0; this.ssg_update(); },
      vd: () => this.ae.vd(), alarm: (key) => (AE_UNITS.some((u) => u.name === key) ? this.ae : this.waves).alarm(key),
      line: (key) => { if (key === 'sio') this.ssg_run(); else this.dma.run(key); } });
    // the mechanism unit's pulse channels, which count this generator's lines (mecwave.mjs)
    this.waves = new WaveUnit({ irq: (on) => this.intc.setLine(WAVE_IRQ, on), alarm: (k, l) => this.frame.alarm(k, l), drop: (k) => this.frame.unalarm(k),
      vd: () => this.frame.nextVd(), refuse: (why) => this.unknown('write', 0x9B900000, 4, 0, false, why) });
    if (machine.devices.mec) { machine.devices.mec.attachWaves(this.waves); this.intc.drive(WAVE_IRQ); }
    this.ae = new AeUnits({ irq: (n, on) => this.intc.setLine(n, on), latched: (n) => ((this.regs.get(SSG.base + 0x380 + 4 * n) ?? 0) >>> 16 & 1) !== 0,
      alarm: (key, l) => this.frame.alarm(key, this.frame.lines + l) });
    for (const u of AE_UNITS) this.intc.drive(u.irq);
    this.dma = new RegDma({ reg: (o) => this.regs.get(CPM + o) ?? 0, refuse,
      word: (a) => { const w = dbgWord(a); return w < 0 ? null : w; },
      store: (a, v) => { const why = this.accept(a, v); if (why !== null) this.refuse(`the register DMA's word ${hex8(v)} to ${hex8(a)}: ${why}`); },
      wait: (c, line) => this.frame.wait(c, line), unwait: (c) => this.frame.unwait(c), end: (c) => { this.dma_due[c] = this.clock.t + DMA_NS; } });
    this.dma_due = Array(CHANNELS).fill(CLOCK_NONE);
    // the receiver: its status, whether link_rule held at the last look, when it tells of it, and how often it has
    this.link = { status: 0, held: false, due: CLOCK_NONE, count: 0 };
    // one region per run of pages the blocks' registers lie on; one that overlaps a region the machine already has is
    // refused
    const pages = new Set([SSG.ram, SSG.base + 0x2000]);
    for (const [base, regs] of PROGRAM) {
      const offs = regs.map(([off]) => off);
      for (let o = Math.min(...offs) & ~0xFFF; o <= Math.max(...offs); o += 0x1000) pages.add(base + o);
    }
    for (const [base, list] of STORAGE) for (const [lo, hi] of list) for (let o = lo & ~0xFFF; o < hi; o += 0x1000) pages.add(base + o);
    for (let o = DESC & ~0xFFF; o < DESC_END; o += 0x1000) pages.add(CPM + o);
    const sorted = [...pages].sort((a, b) => a - b);
    for (const a of sorted) if (findRegion(a) !== null) throw new Error(`S-CAMFE: ${hex8(a)} already has the region ${findRegion(a).name}`);
    for (let i = 0, j; i < sorted.length; i = j) {
      for (j = i + 1; j < sorted.length && sorted[j] === sorted[j - 1] + 0x1000 && (sorted[j] & 0xFFFFF) !== 0;) j++;
      addRegion({ base: sorted[i], size: 0x1000 * (j - i), kind: K_MMIO, name: 'om1.camfe',
        dev: { read: (a, w, dbg) => this.read(a >>> 0, w, dbg), write: (a, v, w, dbg) => this.write(a >>> 0, v, w, dbg) } });
    }
    for (const [irq] of SSG_IRQS) this.intc.drive(irq);
    this.intc.drive(DMA_IRQ); this.intc.drive(LINK.irq);
    this.clock.add({ next: () => Math.min(this.ssg.due, this.frame.next(), this.link.due, ...this.dma_due), fire: (at) => this.fire(at) });
  }
  fire(at) {
    if (this.ssg.due <= at) this.ssg_end(at);
    for (let c = 0; c < CHANNELS; c++) if (this.dma_due[c] <= at) { this.dma_due[c] = CLOCK_NONE; this.dma.ended(c); this.dma_update(); }
    if (this.link.due <= at) { this.link.due = CLOCK_NONE; this.link.count++; this.link.status |= LINK.bit; this.link_update(); }
    this.frame.fire(at);
  }
  // SSG1's IRQs 15 to 18: each high while status A (B never sets) and its own enable share a bit
  ssg_update() { for (const [irq, a] of SSG_IRQS) this.intc.setLine(irq, (this.ssg.status & (this.regs.get(a) ?? 0)) !== 0); }
  dma_update() { this.intc.setLine(DMA_IRQ, this.dma.irq); }
  link_update() { this.intc.setLine(LINK.irq, (this.link.status & LINK.bit) !== 0); }
  // A-CAMFE-7: the receiver tells of its link while bit 29 of its three words is set and the sensor's output is on
  link_rule() {
    const now = LINK.words.every((a) => ((this.regs.get(a) ?? 0) & LINK.wait) !== 0) && this.sensor[LINK.output] === 1;
    if (now && !this.link.held) this.link.due = this.clock.t + LINK_NS;
    if (!now) this.link.due = CLOCK_NONE;
    this.link.held = now;
  }
  // a write of +0xa00: 0 after an end, count << 8 | 1 a start; it goes at once (A-CAMFE-3), or with +0xa14 = 1 and the
  // enable of +0xa18 at that word's line of the running frame. Returns why it is refused, or null
  ssg_start(a, value) {
    const g = this.ssg;
    if (value === 0) {
      if (g.run !== null) return 'a stop while a run is in progress';
      this.regs.set(a, 0); return null;
    }
    const count = value >>> 8;
    if ((value & 0xFF) !== 1 || count < 1 || count > SSG.entries) return `a start of count << 8 | 1 with 1..${SSG.entries} entries`;
    if (g.run !== null) return 'a start while a run is in progress';
    const mode = this.regs.get(SSG.mode);
    if (mode === undefined) return 'a start before +0xa04 is written';
    const batch = (mode & SSG.batch_mode) !== 0;
    if (!batch && count !== 1) return `a mode-1 start (+0xa04 bit 8 clear) of ${count} entries`;
    const entries = Array.from(g.ram.subarray(0, 2 * count));
    for (let k = 0; k < entries.length; k += 2) {
      if (entries[k] !== SSG.other && (entries[k] !== SSG.byte || (entries[k + 1] & 0xFF) !== SSG.chip)) return `an entry ${hex8(entries[k])} ${hex8(entries[k + 1])}`;
    }
    this.regs.set(a, value);
    g.starts++;
    const at = this.regs.get(SSG.when) ?? 0, line = this.regs.get(SSG.line) ?? 0, waits = at === 1 && (line & 1) !== 0 && this.frame.on;
    g.run = { n: g.starts, t_ns: this.clock.t, count, mode: batch ? 0 : 1, pc: ctx.pc(), entries, line: waits ? line >>> 16 : null };
    g.runs.push(g.run);
    if (g.runs.length > RUNS_KEPT) { g.runs.shift(); g.dropped++; }
    if (waits) this.frame.wait('sio', line >>> 16); else this.ssg_run();
    return null;
  }
  ssg_run() { this.ssg.due = this.clock.t + RUN_NS + this.ssg.run.count * ENTRY_NS; }
  // the lab clock: the run in progress ends (A-CAMFE-3), its bytes are in the sensor
  ssg_end(at) {
    const g = this.ssg, e = g.run.entries;
    g.due = CLOCK_NONE; g.ends++;
    g.run.end_ns = at;
    for (let k = 0; k < e.length; k += 2) {
      if (e[k] === SSG.byte) { this.sensor[(e[k + 1] & 0xFF00) | (e[k + 1] >>> 16 & 0xFF)] = e[k + 1] >>> 24; this.sensor_writes++; } else this.sensor_other++;
    }
    g.status = (g.status | (g.run.mode === 0 ? SSG.batch_end : SSG.entry_end)) >>> 0;
    g.run = null;
    this.link_rule();
    this.ssg_update();
  }
  // SSG1's command unit's words, or undefined for an address that is not one of them
  ssg_read(a, size, dbg) {
    if (a === SSG.status) { if (!dbg) this.reads++; return this.ssg.status; }
    if (a === SSG.mask && this.regs.has(a)) { if (!dbg) this.reads++; return this.regs.get(a); }
    if (a === SSG.dummy) { if (!dbg) this.reads++; return 0; }                                   // A-CAMFE-4
    if (a === SSG.reply) return this.unknown('read', a, size, 0, dbg, REFUSED.reply);
    if (this.ssg_config.has(a) && !this.rmw.has(a)) {
      if (!this.regs.has(a)) return this.unknown('read', a, size, 0, dbg, `${REFUSED.serial}: a read before the first write`);
      if (!dbg) this.reads++;
      return this.regs.get(a);
    }
    if (a >= SSG.ram && a < SSG.ram + 0x1000) return this.unknown('read', a, size, 0, dbg, `${REFUSED.serial}: the command RAM is written only`);
    return undefined;
  }
  // the words whose reads are the model's own: the frame's, the DMA's status and the receiver's, or undefined
  live_read(a) {
    const o = a - SSG.base;
    if (o === 0xE00) return this.frame.line();
    if (o === 0xE04) return this.frame.counter();
    if (o >= 0x2000 && ACTIVE.includes(o - 0x2000) && this.frame.active.has(o - 0x2000)) return this.frame.active.get(o - 0x2000);
    if (a === SSG.status_b) return 0;                       // status B: no bit of it ever sets (its callbacks are never set, D)
    if (a === CPM + STATUS) return this.dma.status;
    if (a === CPM + STATUS2) return 0;
    if (a === LINK.status) return this.link.status;
    const ae = this.ae.read(a);
    if (ae !== undefined) return ae;
    if (a >= CPM + VALID && a < CPM + VALID_END) return this.regs.get(a) ?? 0;
    return undefined;
  }
  unknown(kind, a, size, value, dbg, why = '') {
    if (!dbg) this.m.stderr(`om-emu: om1.camfe UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}${why ? ` (${why})` : ''}`);
    throw BUS;
  }
  // what the model has no answer for: the CPU write's bus error, or the session's end where no instruction is to blame
  refuse(why) {
    if (this.access === null) throw new Error(`S-CAMFE at ${this.clock.t} ns: ${why}`);
    const [a, v] = this.access;
    return this.unknown('write', a, 4, v, false, why);
  }
  read(a, size, dbg) {
    if (size !== 4 || (a & 3)) return this.unknown('read', a, size, 0, dbg);
    const sv = this.ssg_read(a, size, dbg);
    if (sv !== undefined) return sv;
    const lv = this.live_read(a);
    if (lv !== undefined) { if (!dbg) this.reads++; return lv; }
    // A-CAMFE-2: the start bit has cleared
    if (a === POLL) { if (!dbg) this.reads++; return (this.regs.get(a) ?? 0) & ~1; }
    if (!this.rmw.has(a) && !(this.stored.has(a) && this.regs.has(a))) {
      const known = this.allowed.has(a) || this.power.has(a) || this.gate(a) !== undefined;
      return this.unknown('read', a, size, 0, dbg, this.stored.has(a) ? REFUSED.unwritten : known && !SENSOR_SERIAL(a) ? REFUSED.write_only : this.outside(a));
    }
    if (!dbg) this.reads++;
    // A-CAMFE-1: 0 before the first write, then what was written
    return this.regs.get(a) ?? 0;
  }
  write(a, value, size, dbg) {
    value >>>= 0;
    if (dbg || size !== 4 || (a & 3)) return this.unknown('write', a, size, value, dbg);
    this.access = [a, value];
    try {
      const why = this.accept(a, value);
      if (why !== null) return this.unknown('write', a, size, value, dbg, why);
      this.writes++;
    } finally { this.access = null; }
  }
  // the bits of the gate word at a, or undefined
  gate(a) { const o = a - CPM; return GATES.get(o) ?? GATES.get(o - 8); }
  // a register write, the CPU's or the register DMA's: null, or why it is refused
  accept(a, v) {
    const o = a - SSG.base, d = a - CPM;
    // SSG1
    if (a === SSG.status) { this.ssg.status = (this.ssg.status & ~v) >>> 0; this.ssg_update(); return null; }
    if (a === SSG.status_b) return null;
    if (a === SSG.start) { const why = this.ssg_start(a, v); return why === null ? null : `${REFUSED.serial}: ${why}`; }
    if (a === SSG.ctrl) {
      if ((v & ~SSG.ctrl_bits) !== 0) return REFUSED.value;
      this.regs.set(a, v);
      if ((v & HOLD) === HOLD && this.frame.on) this.frame.stop();
      return null;
    }
    if (this.ssg_config.has(a)) { this.regs.set(a, v); return null; }
    if (a >= SSG.ram && a < SSG.ram + 0x1000) {
      if (a >= SSG.ram + 8 * SSG.entries) return `${REFUSED.serial}: past the command RAM's ${SSG.entries} entries`;
      this.ssg.ram[(a - SSG.ram) >> 2] = v; return null;
    }
    if (o === 0x100 || o === 0x198 || o === 0x19C) {
      if (v === 0 && o !== 0x100) { this.regs.set(a, v); return null; }   // the settings' own words, by the DMA
      if (v !== 1) return REFUSED.value;
      this.regs.set(a, v);
      if (o === 0x100) this.frame.start(); else if (o === 0x198) this.frame.count_start(); else this.frame.count_stop();
      return null;
    }
    if (o === 0x138) {
      if (v === 0) { this.regs.set(a, v); return null; }                  // the settings' own word, by the DMA
      if (v !== 1 && v !== 0x10) return REFUSED.value;
      if (v === 1 && !this.frame.on) return 'the one-shot without a frame';
      this.regs.set(a, v); this.frame.oneshot = v === 1; return null;
    }
    if (o >= 0x1BC && o < 0x1D0 && v >>> 16 & 1) return 'SSG1\'s matches are not modelled';
    if (o === 0x600 && v & 1) return 'SSG1\'s own write through the write arbiter is not modelled';
    // the clock block
    if (d >= DESC && d < DESC_END || d >= VALID && d < VALID_END) { this.regs.set(a, v); return null; }
    if (d === STATUS || d === STATUS2) { if (d === STATUS) this.dma.status &= ~v; this.dma_update(); return null; }
    if (d === 0x100 || d === 0x8 && v & 0x40) return 'the register DMA\'s cancel path is not modelled';
    if (d === 0x104 && v !== 0) return 'several exposures in one frame are not modelled';
    if ((d === 0x8 || d === 0x4) && (v & ~0x7FF) === 0) {
      this.dma.enable = d === 0x8 ? this.dma.enable | v : this.dma.enable & ~v; this.regs.set(a, v); this.dma_update(); return null;
    }
    if (d >= CHANNEL && d < CHANNEL + 0x40 * CHANNELS && [0x0, 0x4, 0x8, 0xC, 0x10, 0x14].includes(d - CHANNEL & 0x3F)) {
      this.regs.set(a, v); this.dma.channel(d, v); return null;
    }
    const bits = this.gate(a);
    if (bits !== undefined) { if (v === 0 || (v & ~bits) !== 0 || (v & (v - 1)) !== 0) return REFUSED.value; this.regs.set(a, v); return null; }
    // the receiver
    if (a === LINK.status) { this.link.status &= ~v; this.link_update(); return null; }
    if (this.ae.write(a, v)) return null;
    if (this.stored.has(a)) {
      this.regs.set(a, v);
      if (LINK.words.includes(a)) this.link_rule();
      if (o >= 0x1A4 && o < 0x1BC) this.frame.timer((o - 0x1A4) >> 2);
      if (a === SSG.mask || SSG_IRQS.some(([, e]) => e === a)) this.ssg_update();
      return null;
    }
    const vs = this.allowed.get(a), pv = this.power.get(a);
    if (!vs && !pv) return this.outside(a);
    if (!vs?.has(v) && !pv?.has(v)) return SENSOR_SERIAL(a) ? `${REFUSED.serial}: ${REFUSED.value}` : REFUSED.value;
    this.regs.set(a, v);
    if (a === SSG.mask) this.ssg_update();
    return null;
  }
  // why an address outside the two programs is refused
  outside(a) { return SENSOR_SERIAL(a) ? `${REFUSED.serial}: a word its driver does not use` : REFUSED.outside; }
}
