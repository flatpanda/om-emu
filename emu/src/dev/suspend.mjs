// What the low-power function of the boot library's window reads and writes while it suspends the camera with its
// DRAM kept, and on the way back (board suspend; docs/hle-gaps/4.7.md 4.7.71). D on E143 (disassembly notation, the
// window's copy in the image at 0x51a6ffe0; E146 and E147 have the same words in the same order):
//   +0x018 of 0x98000000  which cores are halted: the function waits for 14 after the other three took command
//             0x20001 and stopped (0x51a70173); bit n is core n's (I)
//   the DRAM controller 0x98b00000 and its four channels' words (0x99100000 + n x 0x8000): into self refresh
//     (0x51a70366)  +0xc04 = 0x1111; +0x940 read until each byte is 0x7f; +0x460 = 17; +0x9c0 read while its
//             low three bits are 5; each channel +0x320 = 0, +0x1b0 = 1, +0x320 = 1, then +0x324 read until 1; +0x544
//             = 16, read until 0
//     out of it (0x51a7044c)  +0x544 = 32, read until 0; +0x9c0 read while its low three bits are 3; each channel
//             +0x320 = 0, +0x1b0 = 2049, +0x320 = 1, then +0x324 read until 1; +0x460 = 0; +0xc04 = 0
//   pin 27's word 0x9b8808c0, read alone in E143's and E146's wake test (0x51a70ac3): low is a reason to wake. On
//             E147 the pin is a key's (board gio_keys), tested as the other keys' pins are (0x51a8cac2)
// The clock words of the same function (0x98800118 to 0x98800500) are storage in the lab's stub page.
// A-SUSPEND-1 (I): the controller and the channels answer at once, +0x9c0 reads 3 in self refresh and 1 out of it;
// the DRAM keeps what it holds, and a CPU's access to it in self refresh is not looked for. Another value, width or
// order is UNKNOWN (a bus error).
// A-SUSPEND-2 (?): what drives pin 27 on E143 and E146 is not known: it reads high, no reason to wake.
// Built by the machine on a board that gives suspend; in the address map from connect() on (src/lab/suspend.mjs).
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { hex8 } from '../util/hex.mjs';

const GUARD = 0xc04, CONTROL = 0x460, COMMAND = 0x544, IDLE = 0x940, MODE = 0x9c0;
const UPDATE = 0x320, SETUP = 0x1b0, UPDATED = 0x324;
const ENTER = 16, LEAVE = 32, PIN_HIGH = 0x10;
// the writes of each way, in order: [word, value], the channels' as [n, word, value]
const way = (head, setup, tail) => [...head, ...[0, 1, 2, 3].flatMap((n) => [[UPDATE, 0, n], [SETUP, setup, n], [UPDATE, 1, n]]), ...tail];
const INTO = way([[GUARD, 0x1111], [CONTROL, 17]], 1, [[COMMAND, ENTER]]);
const OUT = [[COMMAND, LEAVE], ...way([], 2049, [[CONTROL, 0], [GUARD, 0]])];

export class SuspendUnits {
  constructor(machine, cfg) {
    this.m = machine; this.cfg = { ...cfg };
    this.refresh = false;                            // the DRAM is in self refresh
    this.at = 0;                                     // the writes made of the way under way
    this.entered = 0; this.left = 0;                 // how often each way was gone to its end
    this.connected = false;
  }
  // halted: () => the bits of the cores that are halted
  connect(halted) {
    if (this.connected) throw new Error('om1.suspend: connected already');
    this.connected = true;
    const { status, dram, channels, stride, pin } = this.cfg;
    const add = (base, name, read, write = null) => addRegion({ base, size: 4, kind: K_MMIO, name: `om1.suspend-${name}`, dev: {
      read: (a, w, dbg) => (w === 4 ? read() >>> 0 : this.unknown('read', a, w, 0, dbg)),
      write: (a, v, w, dbg) => { if (dbg || w !== 4 || write === null || !write(v >>> 0)) this.unknown('write', a, w, v, dbg); } } });
    add(status, 'halted', halted);
    if (pin !== null) add(pin, 'pin', () => PIN_HIGH);
    const words = { [GUARD]: 0, [CONTROL]: 0 };
    for (const off of [GUARD, CONTROL]) add(dram + off, 'dram', () => words[off], (v) => this.step(off, v) && (words[off] = v, true));
    add(dram + COMMAND, 'dram', () => 0, (v) => this.step(COMMAND, v));
    add(dram + IDLE, 'dram', () => 0x7f * 0x1010101);
    add(dram + MODE, 'dram', () => (this.refresh && this.at === 0 ? 3 : 1));
    for (let n = 0; n < 4; n++) {
      const base = channels + n * stride;
      for (const off of [UPDATE, SETUP]) add(base + off, `channel-${n}`, () => 0, (v) => this.step(off, v, n));
      add(base + UPDATED, `channel-${n}`, () => 1);
    }
  }
  // one write of the way under way; false when it is not the next
  step(off, value, n) {
    const list = this.refresh ? OUT : INTO, [o, v, c] = list[this.at];
    if (o !== off || v !== value || c !== n) return false;
    // the self refresh begins and ends at its command, which is INTO's last write and OUT's first
    this.at += 1;
    if (this.at === INTO.length && !this.refresh) { this.refresh = true; this.at = 0; this.entered += 1; }
    else if (this.at === OUT.length && this.refresh) { this.refresh = false; this.at = 0; this.left += 1; }
    return true;
  }
  unknown(kind, a, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: om1.suspend UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())} (${this.refresh ? 'in' : 'out of'} self refresh, write ${this.at})`);
    throw BUS;
  }
}
