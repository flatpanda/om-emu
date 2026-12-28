// OM-1 SCPU (sub-CPU) interface 0x98e00000..0x98e000ff. Storage 0x00, 0x04 (UI_IN's key code word, src/fw/board.mjs),
// 0x08..0x3c, 0x90 and 0x9c (E143's; the others' in their board's scpu.storage); the clock 0xe8 / 0xec, which ticks
// with the lab clock (below; on a board whose scpu.ticks is false, storage that stands still); command 0xf4 (a write
// is stored, counted and printed; a read returns 0, A-SCPU-1); the event word 0x98 and the seven port words 0xa0..0xb8
// (below; board scpu.events), which drive IRQ 320, and the lab's doorbell that sets the ports' input levels; the
// two alarm channels and their status word (below; board scpu.timers), which drive IRQ 321 (E143's offsets and IRQs;
// the boards before it have five ports, src/fw/board.mjs); on a board with scpu.watchdog, its three words (below);
// every other offset, width or alignment is UNKNOWN (bus error, printed for a CPU access). Debugger reads see
// the storage of any aligned offset, and the clock, the event word and the ports as the CPU reads them.
import { BUS, K_MMIO, addRegion, ctx } from '../core/mem.mjs';
import { BOARD } from '../fw/board.mjs';
import { hex8 } from '../util/hex.mjs';

export const SCPU_BASE = 0x98E00000;
// the model's offsets (src/fw/board.mjs: E143's above; a later SCPU compacts its map, e.g. E144 command 0xa4, clock 0x98/0x9c)
const { command: COMMAND, clock: [CLK0, CLK1], ticks: TICKS } = BOARD.scpu, RANGES = BOARD.scpu.storage;
const EV = BOARD.scpu.events ?? null;
const TM = BOARD.scpu.timers ?? null;
const WD = BOARD.scpu.watchdog ?? null;
const storage = (off) => (RANGES.some(([lo, hi]) => off >= lo && off <= hi) || (!TICKS && (off === CLK0 || off === CLK1)));
const NS = 1e9;
// the doorbell's command: bits 31..24 the command, bits 23..0 its argument
export const SET_INPUTS = 1;

// The clock (docs/hle-gaps/4.7.md 4.7.1, D from its readers and its writer): CLK0 counts seconds since 1970 in local time,
// CLK1 bits 14..5 the 1/1024 s phase. Both tick with the lab clock (integer ns), so a run is deterministic: `clk` is
// the second CLK0 counts at lab time `at`, where a second began. A write of CLK0 sets the second and keeps the phase;
// a write of 0 to CLK1 restarts the phase at the current second (the firmware's setter writes it when told to, I: that
// it zeroes the phase). CLK1's bits 4..0 read 0 and a nonzero write to it is UNKNOWN (A-SCPU-3: no writer of another
// value is known).
//
// The event and port words (docs/hle-gaps/4.7.md 4.7.2; board scpu.events {pending, ports, count, irq}): port k (the word
// at ports + 4k, k < count) reads its input level in bit 31, which the firmware's port byte reader packs into bit k of
// a byte (D); its other bits read 0 (A-SCPU-4: the configuration word the firmware's port setter writes there, which
// UI_IN's power-off path writes, docs/hle-gaps/4.7.md 4.7.4, is kept but has no effect: its meaning is ?, and nothing
// reads it back but the level bit). The event word holds a pending bit per port: bit k is set when
// port k's level changes, either way (I: the firmware's callbacks pair event bit k with port bit k and act on both
// edges, D), and IRQ 320's line is high while a bit is pending. A write clears the bits it has set (I: the IRQ 320
// handler writes back the word it read, the SCPU init writes 127, D); a bit outside the ports is UNKNOWN. The levels
// are the lab's: a store of (SET_INPUTS << 24) | levels to the doorbell sets them (bit k port k's level), as the
// body's levers and buttons would; any other store, or a read, is a bus error. The levels and the events start at 0.
// But for port events.message (board scpu.events; E143's port 3): its level is the sub-CPU's message line, PC2, which
// the sub-CPU's model sets through setMessage() (src/lab/scpulink.mjs); it starts high, released (I: the line is low
// only while the sub-CPU has a message to post, D: docs/om1-scpu-spec.md 3.1), and a doorbell store with that port's
// bit 0 is a bus error (the lab drives no level onto the line).
//
// The alarm channels (docs/hle-gaps/4.7.md 4.7.56; board scpu.timers {irq, status, channels: [{compare, count, ctl,
// done}]}; E143's A at 0xbc..0xc8 and B at 0xcc..0xd8, status 0x94). D on E143, from the driver's functions:
//   - the set 0x5004e03e (A) / 0x5004e083 (B) keeps the callback, writes the compare word and bit 2 of the control
//     word from its argument (0 at every caller); the start 0x5004e0c8 / 0x5004e11e returns when the compare word is 0,
//     else writes 1 to the done word, sets the channel's status bit and ORs 1 | argument << 1 into the control word
//     (argument 1 from the interval API, so 3; 0 from the power-off with a delay, 0x50044d97, so 1); the stop 0x5004e174 /
//     0x5004e1a6 clears bits 1..0; 0x5004e1d8 / 0x5004e1e1 read the count word;
//   - the IRQ 321 handler 0x5004e243 takes a channel as fired when its done word is nonzero or its status bit is set,
//     then writes 1 to the done word, sets the status bit, clears the control bits 1..0 unless bit 2 is set, and calls
//     the channel's callback.
// So: the compare word is a time in whole seconds (D: 0x5041dc89 answers 0 once the alarm has fired and else the count,
// which 0x50af6c4a takes 10 from, bounds at 86400 and multiplies by 1000; the interval of setting 480, whose default of
// 1 s writes 1, X), the count word the seconds left, counting down (D: the same reader). The control bit 0 runs the
// channel (I), bit 1 lets it interrupt (I: set for every alarm with a callback, clear for the one the camera is to
// start on again), bit 2 keeps it running past an alarm (I: the handler's test). An alarm sets the done word and the
// status bit, IRQ 321's line is high while either is, for an alarm of a channel started with bit 1 (docs/hle-gaps/4.7.md
// 4.7.62), and a write of 1 clears a done word, a write of the bits the status word's (I: the handler and the start
// write them so, and would run for ever otherwise).
// The boards before the OM-1 have the same two channels at 0x6c..0x88 with their status word 0x4c (IRQ 118 on the E118
// family, 167 on the E144 family), and a handler that leaves the control word otherwise (board timers.rest 1; E122
// 0x5005c6f2; docs/model-survey.md finding 204, D): it clears control bit 1 only (`and -3`, 0x5005c736, 0x5005c79b;
// E143 `and -4`, 0x5004e2b2), and E122's takes a channel by its done word alone. Of those sixteen bodies E148 alone
// clears both bits, as E143 does (0x50048baa, 0x50048c08), and never has a channel at rest with one set. So elsewhere
// bit 0 stays set after an alarm, and the next start 0x5005c56f / 0x5005c5c5 writes 3 over 1. So there a channel whose
// alarm is over rests at control 1 (I: were it to run on, its done word would be set again and the handler of the other
// channel's alarm would call its callback once more), the write of 1 over 1 (the set's, 0x5005c515) changes nothing,
// and 3 over 1 starts it. The start with argument 0 of a resting channel would write 1 over 1 after its done word (its
// one caller, the power-off with a delay, 0x500558e3): whether that starts it is ?, so it is a bus error.
// A-SCPU-5: the first second is a whole one from the start (whether the camera's channel counts the clock's own second
// ticks, and so fires up to 1 s early, is ?), and a stopped channel's count stands. What no caller the lab has reached
// asks for is UNKNOWN: control bit 2, bit 1 without bit 0, bit 1 changed while the channel runs, a start at compare 0, a
// compare written while the channel runs, a write to the count word, a value other than 1 in a done word.
//
// The watchdog (docs/hle-gaps/4.7.md 4.7.62; board scpu.watchdog {time, on, mask, kicks, commit}; E143's +0xdc, +0xe0,
// +0xe4). D: the SCPU init writes 0x12800 to the time word (0x5004dd8f); the set 0x5000275e(n seconds) replaces bits
// 13..0 by n << 10, 0 to stop it; the kick 0x51a70285 writes 0x19191012 to +0xe0 on core 0 and 0x19450815 to +0xe4 on
// another core; each store is followed by the command 0x20041001, and each waits for the command word to read 0 first.
// So: bits 13..0 are a time in 1/1024 s (D: the set's trace names seconds), bit 16 lets it run (I: the init sets it,
// nothing clears it), a kick or a new time starts the time again (I), a store takes effect at the command (I), and at
// the time's end the camera is reset (D: every caller of set(1) waits for that in a branch to itself). A-SCPU-6: it
// starts off, its word 0 (what the reset leaves there is ?; the lab does not run the SCPU init), and once out it stays
// out: `watchdog.out` {at, last} says so to the lab (src/lab/syswdt.mjs), which ends the session. Any other bit of the
// time word, a kick word's other value and its read are UNKNOWN.
export class Scpu {
  constructor(machine, clock, intc = null, doorbell = null) {
    this.m = machine;
    this.clock = clock;
    this.intc = intc;
    this.reg = new Uint32Array(0x40);
    this.clk = { sec: 0, at: 0 };
    this.commands = 0;
    this.inputs = 0;
    this.message = 1;                    // the sub-CPU's message line (events.message), released
    this.pending = 0;
    this.config = new Uint32Array(EV ? EV.count : 0);   // the port setter's configuration words (A-SCPU-4)
    // the alarm channels: due the lab time a running one fires at (null: not counting), left the seconds a stopped
    // one's count holds, fired how many alarms it gave
    // ... and line whether its last alarm may interrupt (control bit 1 at its start)
    this.alarms = (TM ? TM.channels : []).map(() => ({ compare: 0, ctl: 0, due: null, left: 0, done: 0, fired: 0, line: true, again: false }));
    this.alarmStatus = 0;
    // the watchdog: the time word, the stores waiting for the command, the lab time its time counts from, the kicks by
    // their word, the last one's lab time, and its end {at, last}
    this.watchdog = { word: 0, staged: [], from: 0, kicks: [0, 0], last: null, out: null };
    addRegion({ base: SCPU_BASE, size: 0x100, kind: K_MMIO, name: 'om1.scpu',
      dev: { read: (a, w, dbg) => this.read(a - SCPU_BASE, w, dbg), write: (a, v, w, dbg) => this.write(a - SCPU_BASE, v, w, dbg) } });
    if (EV) {
      if (intc === null || doorbell === null) throw new Error('Scpu: a board with scpu.events needs the interrupt controller and a doorbell');
      intc.drive(EV.irq);
      addRegion({ base: doorbell, size: 4, kind: K_MMIO, name: 'om1.lab-scpu-doorbell',
        dev: { read: (a, w, dbg) => this.labUnknown('read', a, w, 0, dbg), write: (a, v, w, dbg) => this.doorbell(a, v, w, dbg) } });
    }
  }
  // The alarms' source on the lab clock, added by the machine after the other devices' (src/machine.mjs: the sources
  // keep their order, the RUN_TO_EVENT result's bits)
  connectAlarms() {
    if (!TM) return;
    this.intc.drive(TM.irq);
    this.clock.add({ next: () => this.alarmNext(), fire: (at) => this.alarmFire(at) });
  }
  alarmNext() {
    let at = Infinity;
    for (const c of this.alarms) if (c.due !== null && c.due < at) at = c.due;
    return Math.min(at, this.watchdogDue());
  }
  watchdogDue() {
    const w = this.watchdog, time = WD ? w.word & WD.mask : 0;
    return time && w.word & WD.on && !w.out ? w.from + Math.round(time * NS / 1024) : Infinity;
  }
  watchdogWrite(off, value, size, dbg) {
    if (dbg || (off === WD.time ? value & ~(WD.on | WD.mask) : value !== WD.kicks.find(([o]) => o === off)[1])) return this.unknown('write', off, size, value, dbg);
    this.watchdog.staged.push([off, value]);
  }
  watchdogCommit() {
    const w = this.watchdog;
    for (const [off, value] of w.staged) {
      if (off === WD.time) w.word = value;
      else { w.kicks[WD.kicks.findIndex(([o]) => o === off)]++; w.last = this.clock.t; }
      w.from = this.clock.t;
    }
    w.staged = [];
  }
  alarmFire(at) {
    if (this.watchdogDue() === at) this.watchdog.out = { at, last: this.watchdog.last };
    this.alarms.forEach((c, n) => {
      if (c.due !== at) return;
      c.due = null; c.left = 0; c.done = 1; c.fired++;
      this.alarmStatus |= 1 << n;
    });
    this.alarmLine();
  }
  alarmLine() { this.intc.setLine(TM.irq, this.alarms.some((c, n) => c.line && (c.done !== 0 || (this.alarmStatus >>> n & 1) !== 0))); }
  // [channel, word name] an offset names, or null
  alarmWord(off) {
    if (TM) for (let n = 0; n < TM.channels.length; n++) for (const k in TM.channels[n]) if (TM.channels[n][k] === off) return [n, k];
    return null;
  }
  alarmCount(c) { return c.due === null ? c.left : Math.ceil((c.due - this.clock.t) / NS); }
  alarmWrite(n, word, off, value, size, dbg) {
    const c = this.alarms[n], bad = (why) => this.unknown(`write (alarm ${'AB'[n]}: ${why})`, off, size, value, dbg);
    if (dbg) return bad('a debugger cannot write it');
    if (word === 'compare') {
      if (c.due !== null) return bad('a new compare while it runs');
      c.compare = value >>> 0;
    } else if (word === 'done') {
      if (value !== 1) return bad('done value');
      c.again = c.done === 0;            // (a start's write, not the handler's of an alarm)
      c.done = 0;
      this.alarmLine();
    } else if (word === 'ctl') {
      if (value !== 0 && value !== 1 && value !== 3) return bad('control value');
      const begins = c.again;
      c.again = false;
      // a channel at rest after its alarm (timers.rest): the handler's write, or the set's, of the word it rests at
      if (TM.rest === 1 && c.ctl !== 0 && c.due === null && c.done === 0) {
        if (value === 1 && c.ctl === 1 && begins) return bad('a start that sets no control bit');
        if (value === 1) { c.ctl = 1; return; }
        if (c.ctl === 1) c.ctl = 0;                                      // (3 or 0: a start, below, or a stop)
      }
      if (value !== 0 && c.ctl !== 0 && value !== c.ctl) return bad('its interrupt bit while it runs');
      if (value !== 0 && c.ctl !== 0 && c.due === null) return bad('a control write between its alarm and the handler');
      if (value !== 0 && c.ctl === 0) {
        if (c.compare === 0) return bad('a start at compare 0');
        c.due = this.clock.t + c.compare * NS;
        c.line = value === 3;
      } else if (value === 0 && c.due !== null) { c.left = this.alarmCount(c); c.due = null; }
      c.ctl = value;
    } else return bad('its count');
  }
  unknown(kind, off, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: scpu UNKNOWN ${kind} ${hex8(SCPU_BASE + off)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  labUnknown(kind, a, size, value, dbg) {
    if (!dbg) this.m.stderr(`om-emu: scpu doorbell UNKNOWN ${kind} ${hex8(a)} size ${size} value ${hex8(value)} pc ${hex8(ctx.pc())}`);
    throw BUS;
  }
  // [whole seconds, ns into the current second] since the clock's second began
  elapsed() {
    const ns = this.clock.t - this.clk.at, s = Math.floor(ns / NS);
    return [s, ns - s * NS];
  }
  seconds() { return (this.clk.sec + this.elapsed()[0]) >>> 0; }
  phase() { return (Math.floor(this.elapsed()[1] * 1024 / NS) << 5) >>> 0; }
  // the port k an offset names, or -1
  port(off) {
    if (!EV || off < EV.ports) return -1;
    const k = (off - EV.ports) >> 2;
    return k < EV.count ? k : -1;
  }
  // the ports' levels (bit k port k): the lab's, but for the message port, whose level is the sub-CPU's line
  levels() {
    if (EV.message === undefined) return this.inputs;
    const m = 1 << EV.message;
    return ((this.inputs & ~m) | (this.message ? m : 0)) >>> 0;
  }
  // a changed port's event bit is set and the line follows the event word
  changed(before) {
    this.pending = (this.pending | (before ^ this.levels())) >>> 0;
    this.intc.setLine(EV.irq, this.pending !== 0);
  }
  // the lab's levels (bit k port k)
  setInputs(levels) {
    const before = this.levels();
    this.inputs = levels >>> 0;
    this.changed(before);
  }
  // the sub-CPU's message line (src/lab/scpulink.mjs)
  setMessage(level) {
    if (EV?.message === undefined) throw new Error('Scpu: the board has no message port (scpu.events.message)');
    const before = this.levels();
    this.message = level ? 1 : 0;
    this.changed(before);
  }
  doorbell(a, value, size, dbg) {
    const held = EV.message === undefined ? 0 : 1 << EV.message;
    if (dbg || size !== 4 || (a & 3) || value >>> 24 !== SET_INPUTS || (value & 0xffffff) >>> EV.count || (value & held) !== held) return this.labUnknown('write', a, size, value, dbg);
    this.setInputs(value & 0xffffff);
  }
  read(off, size, dbg) {
    if (size !== 4 || (off & 3)) return this.unknown('read', off, size, 0, dbg);
    if (TICKS && off === CLK0) return this.seconds();
    if (TICKS && off === CLK1) return this.phase();
    if (EV && off === EV.pending) return this.pending;
    if (TM && off === TM.status) return this.alarmStatus;
    const al = this.alarmWord(off);
    if (al) { const c = this.alarms[al[0]]; return al[1] === 'count' ? this.alarmCount(c) : c[al[1]]; }
    if (WD && off === WD.time) return this.watchdog.staged.findLast(([o]) => o === off)?.[1] ?? this.watchdog.word;
    const k = this.port(off);
    if (k >= 0) return ((this.levels() >>> k) & 1) << 31 >>> 0;
    if (dbg || storage(off)) return this.reg[off >> 2];
    if (off === COMMAND) return 0;                    // A-SCPU-1
    return this.unknown('read', off, size, 0, dbg);
  }
  write(off, value, size, dbg) {
    if (size !== 4 || (off & 3)) return this.unknown('write', off, size, value, dbg);
    if (TICKS && off === CLK0) {
      const into = this.elapsed()[1];
      this.clk.sec = value >>> 0; this.clk.at = this.clock.t - into;
      return;
    }
    if (TICKS && off === CLK1) {
      if (value !== 0) return this.unknown('write', off, size, value, dbg);    // A-SCPU-3
      this.clk.sec = this.seconds(); this.clk.at = this.clock.t;
      return;
    }
    if (EV && off === EV.pending) {
      if (dbg || value >>> EV.count) return this.unknown('write', off, size, value, dbg);
      this.pending = (this.pending & ~value) >>> 0;
      this.intc.setLine(EV.irq, this.pending !== 0);
      return;
    }
    if (TM && off === TM.status) {
      if (dbg || value >>> TM.channels.length) return this.unknown('write', off, size, value, dbg);
      this.alarmStatus &= ~value;
      this.alarmLine();
      return;
    }
    const al = this.alarmWord(off);
    if (al) return this.alarmWrite(al[0], al[1], off, value, size, dbg);
    if (WD && (off === WD.time || WD.kicks.some(([o]) => o === off))) return this.watchdogWrite(off, value >>> 0, size, dbg);
    if (this.port(off) >= 0 && !dbg) { this.config[this.port(off)] = value >>> 0; return; }   // A-SCPU-4
    if (this.port(off) >= 0) return this.unknown('write', off, size, value, dbg);
    if (dbg || storage(off)) { this.reg[off >> 2] = value; return; }
    if (off === COMMAND) {
      this.reg[off >> 2] = value;
      this.commands = (this.commands + 1) >>> 0;
      if (WD && value >>> 0 === WD.commit) this.watchdogCommit();
      this.m.stderr(`om-emu: scpu command ${hex8(value)} pc ${hex8(ctx.pc())} #${this.commands} (reg0 ${hex8(this.reg[0])} ${CLK0.toString(16)} ${hex8(this.read(CLK0, 4, true))} ${CLK1.toString(16)} ${hex8(this.read(CLK1, 4, true))})`);
      return;
    }
    return this.unknown('write', off, size, value, dbg);
  }
}
