// SSG1's frame: the sync generator of the camera front end at 0x9b000000 (S-CAMFE, docs/hle-gaps/4.2.md 4.2.27; E143,
// D unless tagged). src/dev/camfe.mjs owns the block's registers and hands this module the words below; the serial
// command unit in the same block is its own. The frame:
//   +0x100 = 1  starts the generator (0x501a0ab3, not written while +0x104 bit 0 is set); +0x000's bits 0x7fe, which the
//               start clears before it (0x501a0601) and the stop sets (0x501a0693), hold it off
//   +0x10c bits 14:0 VMAX, the frame's lines; +0x114 bits 14:0 HMAX, a line's clocks; with +0x144 on, +0x14c bits 14:0
//               lines take +0x148's high half of clocks instead. The clock is 288 MHz: each mode's timing record holds
//               its frame in us and its line in us / 256, and VMAX x HMAX / 288 and HMAX / 288 are those in all 104 modes
//   +0x180..+0x194  six line events: bits 14:0 the line, bit 16 the enable; status A bit n
//   +0x198 = 1, +0x19c = 1, +0x1a0  the second counter's start, stop and period: a line count that runs on over the frames
//   +0x1a4..+0x1b8  six timers on it (0x501a22e1): bit 16 arms, 0 disarms; status A bit 9 + n each time the count is the
//               word's (the handler 0x501a277b counts whole turns itself and then disarms)
//   +0x138 = 1  the one-shot (0x501a0c97), 0x10 calls it off; its end is status A bit 19
//   +0xe00, +0xe04  the line now (0x7fff: no frame; request 135 polls it, 0x501a07bc) and the second counter
//   +0x2000 + n     the active copy of +n: +0x210c, 2114, 2148, 214c and 2180 + 4n are read
// A-CAMFE-6 (I): the 288 MHz count from the write of +0x100; a frame's settings (the active copy) are taken at its VD,
// line 0; the longer lines are the frame's last; the one-shot ends at the next VD; the second counter steps with the
// frame's lines. A frame of VMAX 0x7fff, which has no end of its own (the stills' patterns 0x75 and 0x76), is refused:
// what ends it is not known.
import { CLOCK_NONE } from './timer.mjs';

export const SSG_CLOCK = 288e6;
export const EVENTS = 6, TIMERS = 6, NO_LINE = 0x7FFF, ENDLESS = 0x7FFF;
export const A_TIMER = 9, A_ONESHOT = 19;                 // status A's bits: the line events are 0..5
export const HOLD = 0x7BE;                                // +0x000's bits that hold the generator (bit 6 is the command unit's too)
export const ACTIVE = [0x10C, 0x114, 0x144, 0x148, 0x14C, 0x180, 0x184, 0x188, 0x18C, 0x190, 0x194];
const ARMED = 1 << 16, F15 = 0x7FFF;
// SSG1's clocks to lab ns (1000 / 288): the first ns at or after the clock's edge
export const clocksToNs = (c) => Math.ceil(c * 125 / 36);

export class SsgFrame {
  // host: { reg(off): the block's word or 0, now(): lab ns, status(mask): set bits of status A, vd(), line(key): a waited
  // line has come, alarm(key): one counted over the frames, refuse(why): throws }
  constructor(host) {
    this.host = host;
    this.on = false;
    this.epoch = 0;                       // the lab ns of the start
    this.vd = 0;                          // the frame's VD, in clocks since the start
    this.frames = 0;
    this.f = { h: 0, v: 0, extra: 0 };    // the frame's settings
    this.active = new Map();
    this.q = [];                          // the frame's events to come: { clk since the start, kind, n }, sorted
    this.oneshot = false;
    this.count = { on: false, base: 0, period: 0 };   // base: the second counter at the frame's line 0
    this.waits = new Map();               // key -> line: the register DMA's channels, the command unit
    this.lines = 0;                       // the lines of all frames before this one
    this.alarms = new Map();              // key -> line counted over the frames (the mechanism unit's pulse channels)
  }
  get length() { return this.f.v * this.f.h + this.f.extra; }
  next() { return this.q.length ? this.epoch + clocksToNs(this.q[0].clk) : CLOCK_NONE; }
  clocks() { return Math.floor((this.host.now() - this.epoch) * 36 / 125); }
  line() { return this.on ? Math.min(this.f.v - 1, Math.floor((this.clocks() - this.vd) / this.f.h)) : NO_LINE; }
  counter() { return this.count.period ? (this.count.base + (this.on && this.count.on ? this.line() : 0)) % this.count.period : 0; }
  // the settings a frame would take now
  settings() {
    const r = (o) => this.host.reg(o), h = r(0x114) & F15, v = r(0x10C) & F15;
    if (h === 0 || v === 0) this.host.refuse(`a frame of ${v} lines of ${h} clocks`);
    if (v === ENDLESS) this.host.refuse('a frame without an end of its own (VMAX 0x7fff, the stills\' patterns 0x75 and 0x76)');
    return { h, v, extra: (r(0x144) & 1) !== 0 ? (r(0x14C) & F15) * (((r(0x148) >>> 16) & F15) - h) : 0 };
  }
  start() {
    if (this.on) this.host.refuse('a start of the generator while it runs');
    if ((this.host.reg(0) & HOLD) !== 0) this.host.refuse('a start of the generator while +0x000 holds it');
    this.settings();
    this.on = true; this.epoch = this.host.now(); this.vd = 0; this.frames = 0;
    this.f = { h: 0, v: 0, extra: 0 };
    this.begin();
  }
  stop() {
    if (this.on && this.count.on) this.count.base = this.counter();
    if (this.on) this.lines += this.line();
    this.on = false; this.q = []; this.oneshot = false;
  }
  // VD: the new frame's settings and its events
  begin() {
    if (this.count.on) this.count.base = (this.count.base + this.f.v) % this.count.period;
    this.lines += this.f.v;
    this.f = this.settings();
    for (const o of ACTIVE) this.active.set(o, this.host.reg(o));
    this.frames++;
    this.q = [];
    this.put(this.length, 'vd', 0);
    for (let n = 0; n < EVENTS; n++) {
      const w = this.active.get(0x180 + 4 * n), l = w & F15;
      if ((w & ARMED) !== 0 && l < this.f.v) this.put(l * this.f.h, 'event', n);
    }
    for (let n = 0; n < TIMERS; n++) this.plan(n, -1);
    for (const [key, l] of this.waits) if (l < this.f.v) this.put(l * this.f.h, 'wait', key);
    for (const key of this.alarms.keys()) this.ring(key);
    if (this.oneshot) { this.oneshot = false; this.host.status(1 << A_ONESHOT); }
    this.host.vd();
  }
  // an event at a clock of this frame, after those of the same clock; VD comes last of all
  put(clk, kind, n) {
    const at = this.vd + clk;
    let i = this.q.length;
    while (i > 0 && this.q[i - 1].clk > at) i--;
    this.q.splice(i, 0, { clk: at, kind, n });
  }
  drop(kind, n) { this.q = this.q.filter((e) => e.kind !== kind || e.n !== n); }
  // timer n's matches in the rest of this frame, after line `from`
  plan(n, from) {
    this.drop('timer', n);
    const w = this.host.reg(0x1A4 + 4 * n), p = this.count.period;
    if (!this.on || !this.count.on || (w & ARMED) === 0) return;
    for (let l = (((w & F15) - this.count.base) % p + p) % p; l < this.f.v; l += p) if (l > from) this.put(l * this.f.h, 'timer', n);
  }
  timer(n) { this.plan(n, this.on ? this.line() : -1); }
  count_start() {
    const p = this.host.reg(0x1A0) & F15;
    if (!this.on || p === 0) this.host.refuse(this.on ? 'the second counter started without a period' : 'the second counter started without a frame');
    this.count = { on: true, base: (p - this.line() % p) % p, period: p };
    for (let n = 0; n < TIMERS; n++) this.timer(n);
  }
  count_stop() {
    if (this.count.on) this.count.base = this.counter();
    this.count.on = false;
    for (let n = 0; n < TIMERS; n++) this.drop('timer', n);
  }
  // key's next pass of a line: in this frame if it is still to come, else in a later one
  wait(key, line) {
    this.unwait(key);
    this.waits.set(key, line);
    if (this.on && line < this.f.v && line > this.line()) this.put(line * this.f.h, 'wait', key);
  }
  unwait(key) { this.waits.delete(key); this.drop('wait', key); }
  // key's line counted over the frames: nextVd() is the next frame's first
  nextVd() { return this.lines + this.f.v; }
  alarm(key, line) { this.unalarm(key); this.alarms.set(key, line); if (this.on) this.ring(key); }
  unalarm(key) { this.alarms.delete(key); this.drop('alarm', key); }
  ring(key) { const l = Math.max(0, this.alarms.get(key) - this.lines); if (l < this.f.v) this.put(l * this.f.h, 'alarm', key); }
  fire(at) {
    while (this.q.length && this.next() <= at) {
      const e = this.q.shift();
      if (e.kind === 'vd') { this.vd = e.clk; this.begin(); }
      else if (e.kind === 'event') this.host.status(1 << e.n);
      else if (e.kind === 'timer') this.host.status(1 << (A_TIMER + e.n));
      else if (e.kind === 'alarm') { this.alarms.delete(e.n); this.host.alarm(e.n); }
      else { this.waits.delete(e.n); this.host.line(e.n); }
    }
  }
}
