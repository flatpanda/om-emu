// The SCPU without firmware: the interface's clock (src/dev/scpu.mjs) ticking with the lab clock, its ports and the
// sub-CPU's message line, the link's GIO pins (src/dev/linkpins.mjs) and S-SCPUDEV (src/lab/scpudev.mjs): the sub-CPU's
// memory and its side of the link, driven by a scripted MN that follows PER_SCPU's handshake.
//   scpuUnits  the clock counts whole seconds and the 1/1024 s phase from the lab clock, a seconds write keeps the
//              phase, a 0 to the phase word restarts it and another value is a bus error; ports: a port reads its
//              level in bit 31, the message port the sub-CPU's line (high at first), a level change either way sets
//              the port's event bit and raises IRQ 320, a write clears the bits it names, a doorbell store pulling the
//              message port low and an event bit past the ports are bus errors, a port write keeps its configuration
//              word without an effect (A-SCPU-4); the alarm channels: set, start, the count down in whole seconds, the
//              alarm on IRQ 321 and its acknowledge as the firmware's handler makes it, a second alarm, a stop before
//              one, the two channels apart, the refused values (4.7.56), a start without the interrupt; the watchdog:
//              its time, on bit, kicks and command, its end, the refused values (4.7.62); the link's pins: the
//              ready pin's level in bit 4, the outputs' stores reach the far end once per change, the status holds the
//              bit of the level the pin has (A-LINKPINS-1), a write clears only a bit whose level has gone, IRQ 119
//              follows status & enable, a store to the input, an output store other than 0 or 1 and a status bit
//              outside the two are bus errors; the memory: a blank one answers the default date with status 10501
//              and reads 0, a status-0 date sets the RTC and register 1 by its class, and the RTC advances, a nonzero
//              status clears register 1, a date before 2019 under register 1 = 1 falls back, a kept state comes back
//              (an old file's clock_status too); the sub-CPU: the reset pulse and the boot's ready level, 0x85 {2}'s
//              reply and the gate it opens at the release, a write and a read, the 10-byte cut of a longer frame, a
//              poll's empty reply, a long write in chunks and a long read in chunks padded to 4, and the refusals
//              (the gate before the power-on, a second power-on, an unmodelled command, an unlisted word, a wrong
//              size, clocking an unarmed SPI, an event the command manager has no transition for, a quiet command
//              that is not a write of its own); the power manager's 0x14: a write with no reply and no message, the
//              two slots' inserted and second bytes kept as the sub-CPU keeps them (byte 0 unread), 0xff again
//              after a reset, the refusals (a size but 5, the PBH's battery inserted on E143's image, a body with
//              another sub-CPU image, the sibling write 0x13), E147's image keeping the PBH's byte like any other
//              (docs/hle-gaps/4.7.md 4.7.53) and the bodies that take it (E143, E146, E147: the image's digest); the
//              battery information 0x11: slot 0's request {0, 0, kind, 0} for kinds 0..2 answered by the message
//              0x11 of 57 bytes {0, 0, kind, 1, 0x33, 1, 51 zeros} through the poll (no pack answering), byte 0
//              not 0 and a kind above 4 taken with no message, kinds 3 and 4 (the pack's count of shots) answered
//              by 8 bytes and kept in the pack's record, the refusals (their size, slot 1, a body with
//              another sub-CPU image, a quiet 0x11); E147's image (its digest, MODELS scpu_lle) answered alike
//              (docs/hle-gaps/4.7.md 4.7.45), with no digest or another refused;
//              the inbound direction: a message drops the message line while idle
//              and the poll's reply carries it, a second waits in the queue, one during a transaction drops the line
//              at once, one taken with the request line low waits for the release; 0x88 answers {result, busy} and
//              enables the report, PC13's changes then come as 0x08; 0x85's releases drop the queue and set the
//              power-off flag, the gate and the power state (bkground, pwr_save, standby, hibernation, steady), and
//              hibernation's wakes by PA0, PC13 and PC5; a reset loses the messages
//   scpuSession  (firmware; the model of OM_EMU_MODEL) a play session's start through the link: the stand-ins, the
//              frames of PER_SCPU's start and the store init with their replies, IRQ 119 attached, the pins in
//              PER_SCPU's order, PER_SCPU waiting with no errlog of its own; S-SCPUDEV taking the power manager's
//              0x14 (docs/hle-gaps/4.7.md 4.7.6) and the battery check's 0x11 as E143's image on E143 and E146, as
//              E147's on E147 (4.7.45, 4.7.53: on E147 its SCPU block read from the .BIN, its digest, its 0x11 and
//              0x14 handlers, battery task and queue, message 11's path); H-UIINSCAN's 0x88 where the body has it;
//              the inbound path natively: 0x08 {0} polled and dispatched to the producer, PC13 high reported as 0x08
//              {1} and decoded by UI_IN as the switch 0x0400; a body without the link's pins stops at its start; on
//              a body that runs its power manager and power-off (power.mjs: E143, E146, E147): the power manager's start frames
//              (0x82 {45}, 0x12 {5} and its answer); with the cable in under control camapp 3 (E143's default) the
//              lever's off kept on, no power-off (docs/hle-gaps/4.3.md 4.3.32); then, at the body's own start, the
//              lever's off to the window's last write: 0x85 {1, 0, 0} answered, the sub-CPU in standby (no cable,
//              the application's shutdown followed: E143's start, and E146's and E147's since docs/hle-gaps/4.7.md
//              4.7.23) or bkground (the cable in, S-SHUTDOWN) with pin 102 low, the IO expanders' power-off requests, the session closed, and the lever's on starting a new one
//   node emu/test/test_scpu.mjs [--session]      (OM_EMU_MODEL=E146 node emu/test/test_scpu.mjs --session: another body)
import { createMachine, SCPU_DOORBELL } from '../src/machine.mjs';
import { SET_INPUTS } from '../src/dev/scpu.mjs';
import { BUS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { ScpuMemory, ScpuDev, ScpuError, dateBytes, dateClass, RTC_INVALID, SCPU_IMAGES } from '../src/lab/scpudev.mjs';
import { MODELS } from '../src/fw/models.mjs';
import { bytesHex } from '../src/util/bytes.mjs';

const hexOf = (b) => bytesHex(b);
const date = (y, mo, d, h, mi, s, status = 0) => { const b = new Uint8Array(9), dv = new DataView(b.buffer); dv.setUint16(0, y, true); b.set([mo, d, h, mi, s], 2); dv.setUint16(7, status, true); return b; };
const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e === cls || e instanceof cls) return true; throw e; } };

function clockTests(ok) {
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { scpu, clock } = m.devices, [S, P] = BOARD.scpu.clock;
  const rd = (o) => scpu.read(o, 4, false), wr = (o, v) => scpu.write(o, v, 4, false);
  wr(S, 1000);
  ok(rd(S) === 1000 && rd(P) === 0, `a seconds write reads back at once: ${rd(S)} phase ${rd(P)}`);
  clock.advance(2.5e9);
  ok(rd(S) === 1002 && rd(P) === 512 << 5, `2.5 s on: ${rd(S)} phase 0x${rd(P).toString(16)}`);
  wr(P, 0);
  ok(rd(S) === 1002 && rd(P) === 0, `a 0 to the phase restarts it at the second: ${rd(S)} phase ${rd(P)}`);
  clock.advance(clock.t + 0.25e9);
  wr(S, 50);
  ok(rd(S) === 50 && rd(P) === 256 << 5, `a seconds write keeps the phase: ${rd(S)} phase 0x${rd(P).toString(16)}`);
  clock.advance(clock.t + 0.75e9);
  ok(rd(S) === 51 && rd(P) === 0, `the next second: ${rd(S)} phase ${rd(P)}`);
  ok(scpu.read(S, 4, true) === 51, 'a debugger read sees the clock as the CPU does');
  ok(throwsAs(() => wr(P, 1), BUS), 'a nonzero phase write is a bus error');
  ok(rd(S) === 51 && rd(P) === 0, 'the refused write changes nothing');
}

function portTests(ok) {
  const ev = BOARD.scpu.events;
  if (ev?.message === undefined) return;        // (a board without a message port: test_scpuold.mjs)
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { scpu, intc } = m.devices;
  const rd = (o) => scpu.read(o, 4, false), wr = (o, v) => scpu.write(o, v, 4, false), port = (k) => rd(ev.ports + 4 * k);
  const bell = (v) => scpu.doorbell(SCPU_DOORBELL, v, 4, false);
  const msg = 1 << ev.message, all = (1 << ev.count) - 1, L = 0x3c & all, F = 0x38 & all;     // (seven ports from the OM-1 on, five before)
  ok(rd(ev.pending) === 0 && port(2) === 0 && port(ev.message) === 0x80000000 && intc.line[ev.irq] === 0, 'the levels and the events start at 0, the message line high');
  bell((SET_INPUTS << 24 | L) >>> 0);
  ok(port(2) === 0x80000000 && port(1) === 0 && rd(ev.pending) === (L & ~msg) && intc.line[ev.irq] === 1, `levels 0x${L.toString(16)}: port 2 0x${port(2).toString(16)}, events 0x${rd(ev.pending).toString(16)}`);
  wr(ev.pending, 0x0c);
  ok(rd(ev.pending) === (L & 0x30 & ~msg) && intc.line[ev.irq] === 1, 'a write clears the bits it names');
  wr(ev.pending, all);
  ok(rd(ev.pending) === 0 && intc.line[ev.irq] === 0, 'the line drops with the last pending bit');
  bell((SET_INPUTS << 24 | F) >>> 0);
  ok(rd(ev.pending) === 0x04 && intc.line[ev.irq] === 1 && port(2) === 0, 'a falling level sets its event bit too');
  bell((SET_INPUTS << 24 | F) >>> 0);
  ok(rd(ev.pending) === 0x04, 'the same levels set no bit');
  scpu.setMessage(0);
  ok(port(ev.message) === 0 && rd(ev.pending) === (0x04 | msg), 'the sub-CPU drops its message line: the port reads 0 and its event bit is set');
  scpu.setMessage(1);
  wr(ev.pending, all);
  ok(throwsAs(() => bell((SET_INPUTS << 24 | (F & ~msg)) >>> 0), BUS), 'a doorbell store pulling the message port low is a bus error');
  wr(ev.ports, 0x8000ffee);
  ok(scpu.config[0] === 0x8000ffee && port(0) === 0 && rd(ev.pending) === 0 && intc.line[ev.irq] === 0, 'a port write keeps the configuration word and moves no level or event (A-SCPU-4)');
  ok(throwsAs(() => scpu.write(ev.ports, 0, 4, true), BUS), 'a debugger cannot write a port');
  ok(throwsAs(() => wr(ev.pending, 1 << ev.count), BUS), 'an event bit past the ports is a bus error');
  ok(throwsAs(() => bell(0x3c), BUS) && throwsAs(() => bell((SET_INPUTS << 24 | 1 << ev.count) >>> 0), BUS), 'a doorbell store other than the command is a bus error');
  ok(scpu.read(ev.pending, 4, true) === 0 && throwsAs(() => scpu.write(ev.pending, 4, 4, true), BUS), 'a debugger reads the events and cannot clear them');
}

// The watchdog as the firmware's functions drive it (E143 0x5000275e, 0x51a70285; docs/hle-gaps/4.7.md 4.7.62)
function watchdogTests(ok) {
  const w = BOARD.scpu.watchdog;
  if (!w) return;
  const { scpu, clock } = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }).devices, SEC = 1e9, wd = scpu.watchdog;
  const wr = (o, v) => scpu.write(o, v, 4, false), commit = () => wr(BOARD.scpu.command, w.commit), [[K0, KEY0], [K1, KEY1]] = w.kicks;
  const time = (v) => { wr(w.time, v); commit(); }, kick = (o, v) => { wr(o, v); commit(); };
  kick(K0, KEY0);
  clock.advance(100 * SEC);
  ok(wd.kicks[0] === 1 && wd.last === 0 && wd.out === null, 'the watchdog off: a kick is taken, no end');
  time(0x2800);
  clock.advance(200 * SEC);
  ok(scpu.read(w.time, 4, false) === 0x2800 && wd.out === null, 'a time without the on bit does not run');
  time(0x12800);
  clock.advance(209 * SEC); kick(K1, KEY1);
  clock.advance(218 * SEC); wr(K0, KEY0);
  ok(wd.kicks.join() === '1,1' && wd.last === 209 * SEC, `10 s, kicked by another core's word at 9 s; a kick without the command does not count: ${wd.kicks}`);
  clock.advance(219 * SEC - 1);
  ok(wd.out === null, 'not out 1 ns before its time');
  clock.advance(219 * SEC);
  ok(wd.out?.at === 219 * SEC && wd.out.last === 209 * SEC, `out 10 s after the last kick: ${JSON.stringify(wd.out)}`);
  ok(throwsAs(() => wr(K0, KEY1), BUS) && throwsAs(() => wr(K1, KEY0), BUS) && throwsAs(() => scpu.read(K0, 4, false), BUS) && throwsAs(() => wr(w.time, 0x4000), BUS) && throwsAs(() => scpu.write(w.time, 0, 4, true), BUS),
    'another key, a kick word\'s read, an unknown bit of the time word and a debugger\'s write are bus errors');
}

// The alarm channels as the firmware's functions drive them (E143 0x5004e03e..0x5004e334; docs/hle-gaps/4.7.md 4.7.56)
function alarmTests(ok) {
  const tm = BOARD.scpu.timers;
  if (!tm || tm.rest) return;                   // (the boards before the OM-1, whose handler leaves control 1: test_scpuold.mjs)
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const { scpu, intc, clock } = m.devices, [, B] = tm.channels, SEC = 1e9;
  const rd = (o) => scpu.read(o, 4, false), wr = (o, v) => scpu.write(o, v, 4, false), line = () => intc.line[tm.irq];
  const set = (c, s) => { wr(c.compare, s); wr(c.ctl, rd(c.ctl) & ~4); };
  const start = (c, n) => { wr(c.done, 1); wr(tm.status, rd(tm.status) | 1 << n); wr(c.ctl, rd(c.ctl) | 3); };
  const ack = (c, n) => { wr(c.done, 1); wr(tm.status, rd(tm.status) | 1 << n); if (!(rd(c.ctl) & 4)) wr(c.ctl, rd(c.ctl) & ~3); };
  const stop = (c) => wr(c.ctl, rd(c.ctl) & ~3);
  const words = (c) => [rd(c.done), rd(tm.status), rd(c.ctl), rd(c.count), line()].join(' ');
  for (const [n, c] of tm.channels.entries()) {
    const bit = 1 << n, t0 = clock.t, name = 'AB'[n];
    ok(words(c) === '0 0 0 0 0', `alarm ${name}: at rest: ${words(c)}`);
    set(c, 3);
    clock.advance(t0 + 5 * SEC);
    ok(words(c) === '0 0 0 0 0', `alarm ${name}: set and not started, no alarm: ${words(c)}`);
    start(c, n);
    ok(words(c) === '0 0 3 3 0', `alarm ${name}: started, 3 s left: ${words(c)}`);
    clock.advance(t0 + 6.5 * SEC);
    ok(words(c) === '0 0 3 2 0', `alarm ${name}: 1.5 s on, 2 s left: ${words(c)}`);
    clock.advance(t0 + 8 * SEC - 1);
    ok(line() === 0, `alarm ${name}: 1 ns before its time, no interrupt`);
    clock.advance(t0 + 8 * SEC);
    ok(words(c) === `1 ${bit} 3 0 1`, `alarm ${name}: at 3 s the done word, the status bit and IRQ ${tm.irq}: ${words(c)}`);
    clock.advance(t0 + 20 * SEC);
    ok(words(c) === `1 ${bit} 3 0 1` && scpu.alarms[n].fired === 1, `alarm ${name}: not acknowledged it stands, and gives no second: ${words(c)}, fired ${scpu.alarms[n].fired}`);
    ok(throwsAs(() => wr(c.ctl, 3), BUS), `alarm ${name}: a restart before the handler is a bus error`);
    wr(c.done, 1);
    ok(line() === 1, `alarm ${name}: the status bit alone holds the line`);
    ack(c, n);
    ok(words(c) === '0 0 0 0 0', `alarm ${name}: acknowledged and stopped: ${words(c)}`);
    clock.advance(t0 + 30 * SEC);
    ok(scpu.alarms[n].fired === 1 && line() === 0, `alarm ${name}: one shot`);
    set(c, 1); start(c, n);
    clock.advance(t0 + 31 * SEC);
    ok(scpu.alarms[n].fired === 2 && line() === 1, `alarm ${name}: set again, a second one`);
    ack(c, n);
    set(c, 4); start(c, n);
    clock.advance(t0 + 32.25 * SEC);
    stop(c);
    clock.advance(t0 + 40 * SEC);
    ok(words(c) === '0 0 0 3 0' && scpu.alarms[n].fired === 2, `alarm ${name}: stopped, no alarm, its count stands: ${words(c)}`);
    set(c, 0);
    ok(throwsAs(() => wr(c.ctl, 3), BUS), `alarm ${name}: a start at compare 0 is a bus error`);
    ok([2, 4, 5, 7].every((v) => throwsAs(() => wr(c.ctl, v), BUS)) && throwsAs(() => wr(c.count, 1), BUS) && throwsAs(() => wr(c.done, 0), BUS), `alarm ${name}: the other control values, a count write and a 0 to the done word are bus errors`);
    set(c, 2); start(c, n);
    ok(throwsAs(() => wr(c.compare, 1), BUS), `alarm ${name}: a new compare while it runs is a bus error`);
    ok(scpu.read(c.count, 4, true) === 2 && throwsAs(() => scpu.write(c.compare, 1, 4, true), BUS), `alarm ${name}: a debugger reads the words and cannot write them`);
    stop(c); clock.advance(t0 + 60 * SEC);
    wr(c.done, 1);
    while (rd(c.count)) { set(c, 1); start(c, n); clock.advance(clock.t + SEC); ack(c, n); }
  }
  const [A] = tm.channels;
  // control 1, the start with argument 0 (docs/hle-gaps/4.7.md 4.7.62): it counts and ends without IRQ 321
  wr(A.compare, 2); wr(A.ctl, 1);
  ok(rd(A.count) === 2 && throwsAs(() => wr(A.ctl, 3), BUS), 'alarm A started with control 1 counts; its interrupt bit set while it runs is a bus error');
  clock.advance(clock.t + 2 * SEC);
  ok(words(A) === '1 1 1 0 0', `alarm A with control 1: done and its status bit, the line low: ${words(A)}`);
  ack(A, 0);
  ok(words(A) === '0 0 0 0 0', `alarm A with control 1: acknowledged: ${words(A)}`);
  set(A, 1); start(A, 0); set(B, 2); start(B, 1);
  clock.advance(clock.t + SEC);
  ok(rd(tm.status) === 1 && rd(A.done) === 1 && rd(B.done) === 0 && rd(B.count) === 1, 'the two channels run apart');
  ack(A, 0);
  ok(line() === 0, 'A acknowledged: the line drops while B counts');
  clock.advance(clock.t + SEC);
  ok(rd(tm.status) === 2 && line() === 1, 'then B gives its own');
  ok(throwsAs(() => wr(tm.status, 4), BUS), 'a status bit past the channels is a bus error');
}

function pinTests(ok) {
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const pins = m.devices.linkpins;
  if (!pins) return;
  const { intc } = m.devices, L = BOARD.scpu_link, [b0, b1] = L.ready.bits;
  const word = (name, off = 0) => pins.wordRead(name, off, 4, false);
  const outs = [];
  pins.connect({ output: (n, v) => outs.push([n, v]) });
  const st = () => pins.irqRead('status', 4, false), sw = (v) => pins.irqWrite('status', v, 4, false), en = (v) => pins.irqWrite('enable', v, 4, false);
  ok(word('ready') === 0 && st() === b1 && intc.line[L.ready.irq] === 0, `the ready pin low: level word ${word('ready')}, status ${st()}`);
  sw(b1);
  ok(st() === b1, 'a write does not clear the bit of the level the pin still has');
  en(b1);
  ok(intc.line[L.ready.irq] === 1, 'IRQ 119 follows status & enable');
  en(0);
  pins.setReady(1);
  ok(word('ready') === 0x10 && st() === (b0 | b1) && intc.line[L.ready.irq] === 0, `ready high: level 0x${word('ready').toString(16)}, status ${st()}`);
  sw(b1);
  ok(st() === b0, 'a write clears the bit whose level has gone');
  en(b0);
  ok(intc.line[L.ready.irq] === 1, 'the type-0 interrupt with the pin high');
  pins.wordWrite('request', 0, 1, 4, false);
  pins.wordWrite('reset', 0, 1, 4, false);
  pins.wordWrite('reset', 0, 1, 4, false);
  ok(JSON.stringify(outs) === JSON.stringify([['request', 1], ['reset', 1]]) && word('reset') === 0x11, `the outputs reach the far end once per change: ${JSON.stringify(outs)}`);
  if (L.wake) {
    pins.wordWrite('wake', 0, 1, 4, false);
    ok(JSON.stringify(outs.at(-1)) === JSON.stringify(['wake', 1]) && pins.level.wake === 1, `pin ${L.wake.pin}, the sub-CPU's wake: ${JSON.stringify(outs.at(-1))}`);
  }
  pins.wordWrite('reset', 4, 0x123, 4, false);
  ok(word('reset', 4) === 0x123, 'the configuration word is storage');
  ok(throwsAs(() => pins.wordWrite('ready', 0, 1, 4, false), BUS), 'a store to the input pin is a bus error');
  ok(throwsAs(() => pins.wordWrite('request', 0, 2, 4, false), BUS), 'an output store other than 0 or 1 is a bus error');
  if (L.ready.shared) {
    en(b0 | 4); sw(4);
    ok(pins.irqRead('enable', 4, false) === (b0 | 4), 'a shared group\'s other enable bits are storage');
  } else ok(throwsAs(() => sw(4), BUS), 'a status bit outside the two is a bus error');
}

function memoryTests(ok) {
  let now = 100;
  const saves = [];
  const blank = new ScpuMemory(() => now);
  ok(blank.seconds() === null && blank.reg(2) === 0, 'a blank memory has no date and reads 0 for a register');
  ok(hexOf(blank.date()) === hexOf(date(2019, 1, 1, 0, 0, 0, RTC_INVALID)), `a blank RTC answers the default date: ${hexOf(blank.date())}`);
  const mem = new ScpuMemory(() => now, null, (st) => saves.push(st));
  mem.setDate(date(2022, 1, 1, 0, 0, 0, 0));
  now += 3725;
  ok(hexOf(mem.date()) === hexOf(date(2022, 1, 1, 1, 2, 5, 0)) && mem.reg(1) === 1, `a status-0 date sets the RTC, which advances, and register 1: ${hexOf(mem.date())}`);
  const kept = saves.length;
  mem.setDate(date(2022, 2, 30, 0, 0, 0, 0));
  ok(mem.reg(1) === 1 && hexOf(mem.date()) === hexOf(date(2022, 1, 1, 1, 2, 5, 0)) && saves.length === kept, `a status-0 non-date changes nothing: register 1 = ${mem.reg(1)}, ${hexOf(mem.date())}`);
  mem.setDate(date(2023, 5, 5, 0, 0, 0, 5));
  ok(mem.reg(1) === 0 && hexOf(mem.date()) === hexOf(date(2019, 1, 1, 0, 0, 0, RTC_INVALID)), 'a nonzero status clears register 1: the default date');
  mem.setDate(date(2018, 6, 1, 0, 0, 0, 0));
  ok(mem.reg(1) === 2 && hexOf(mem.date()) === hexOf(date(2018, 6, 1, 0, 0, 0, 0)), 'a date before 2019: register 1 = 2, the RTC answers it');
  mem.setReg(1, 1);
  ok(hexOf(mem.date()) === hexOf(date(2019, 1, 1, 0, 0, 0, RTC_INVALID)) && mem.reg(1) === 0, 'a date before 2019 under register 1 = 1: register 1 cleared, the default date');
  mem.setDate(date(2022, 1, 1, 0, 0, 0, 0));
  mem.setReg(2, 0x8000021c);
  const last = saves.at(-1);
  ok(last.words[2] === 0x8000021c && last.words[1] === 1 && last.clock_status === 0, `each change reaches persist: ${JSON.stringify(last)}`);
  const back = new ScpuMemory(() => now + 10, last);
  ok(hexOf(back.date()) === hexOf(date(2022, 1, 1, 0, 0, 10, 0)) && back.reg(2) === 0x8000021c, 'a kept state comes back');
  const old = new ScpuMemory(() => now, { clock_offset: 1700000000 - now, clock_status: 0, words: { 2: 7 } });
  ok(old.reg(1) === 1 && old.reg(2) === 7, 'a file without register 1 takes it from clock_status 0');
  ok(dateClass(date(2099, 12, 31, 23, 59, 59)) === 1 && dateClass(date(2000, 1, 1, 0, 0, 0)) === 2 && dateClass(date(2100, 1, 1, 0, 0, 0)) === 0 && dateClass(date(2022, 13, 1, 0, 0, 0)) === 0, 'the date classes');
  ok(hexOf(dateBytes(Date.UTC(2099, 11, 31, 23, 59, 59) / 1000, 7)) === hexOf(date(2099, 12, 31, 23, 59, 59, 7)), 'the date bytes');
}

// A scripted MN on the link, as PER_SCPU drives it (docs/hle-gaps/4.7.md 4.7.1): request low, wait for the ready line to
// drop, clock the 10-byte frame, wait for it to rise; for a read, wait for it to drop, clock the length byte and the
// rest, wait for it to rise; release. Long writes and reads by their chunks.
function mnScript(dev) {
  const st = { ready: null, message: 1 }, log = [];
  dev.connect({ ready: (v) => { st.ready = v; log.push(['ready', v]); }, message: (v) => { st.message = v; log.push(['message', v]); } }, { request: 0, reset: 0 });
  st.ready = dev.out.ready;
  const until = (want) => { let n = 0; while (st.ready !== want) { if (!dev.step()) throw new Error(`the sub-CPU stalled waiting for ready ${want}`); if (++n > 100) throw new Error('no progress'); } };
  const drain = () => { while (dev.step()); };
  const frame = (cmd, data) => { const f = new Uint8Array(10); f[0] = data.length + 2; f[1] = cmd; f.set(data.slice(0, 8), 2); return f; };
  const read = () => { until(0); const l = dev.exchange(new Uint8Array(1)); const rest = dev.exchange(new Uint8Array(l[0] - 1)); until(1); return bytesHex(new Uint8Array([...l, ...rest])); };
  return {
    st, log, until, drain,
    boot() { dev.pin('request', 1); dev.pin('reset', 1); dev.pin('reset', 0); until(1); drain(); },
    send(cmd, data, isRead = (cmd & 0x80) !== 0) {
      until(1); dev.pin('request', 0); until(0);
      dev.exchange(frame(cmd, data)); until(1);
      const reply = isRead ? read() : null;
      dev.pin('request', 1); drain();
      return reply;
    },
    longWrite(cmd, data) {
      until(1); dev.pin('request', 0); until(0);
      const n = data.length;
      dev.exchange(new Uint8Array([7, 0x0f, n & 255, (n >> 8) & 255, 0, 0, cmd, 0, 0, 0])); until(1);
      for (let o = 0; o < n; o += 255) { until(0); dev.exchange(data.subarray(o, Math.min(n, o + 255))); until(1); }
      dev.pin('request', 1); drain();
    },
    longRead(cmd, n) {
      until(1); dev.pin('request', 0); until(0);
      dev.exchange(frame(cmd, [])); until(1);
      const parts = [];
      let left = n + 2;
      until(0); parts.push(dev.exchange(new Uint8Array(255))); left -= 255; until(1);
      while (left > 0) { const k = Math.min(255, left), c = Math.max(4, k); until(0); parts.push(dev.exchange(new Uint8Array(c))); left -= k; until(1); }
      dev.pin('request', 1); drain();
      return parts;
    },
  };
}
const booted = (now, quiet = [0x21], image = null) => {
  const dev = new ScpuDev(new ScpuMemory(() => now.t), { words: [[2, 0]], quiet, image }), mn = mnScript(dev);
  mn.boot();
  return [dev, mn];
};
function devTests(ok) {
  const now = { t: 1000 };
  const [d1, m1] = booted(now);
  ok(m1.st.ready === 1 && JSON.stringify(m1.log) === JSON.stringify([['ready', 0], ['ready', 1]]) && !d1.powered, `the reset pulse: ready low while held, high after the boot: ${JSON.stringify(m1.log)}`);
  ok(throwsAs(() => m1.send(0x86, [2, 0]), ScpuError), 'a read before the power-on stops the sub-CPU (the gate)');
  const [d2, m2] = booted(now);
  ok(throwsAs(() => m2.send(0x8f, [], true), ScpuError), 'a poll before the power-on stops the sub-CPU');
  const [d3, m3] = booted(now);
  ok(m3.send(0x85, [2, 0, 0]) === '0585028501' && d3.powered, `0x85 {2}: its reply ${d3.frames[0].reply}, the gate open at the release`);
  ok(throwsAs(() => m3.send(0x85, [2, 0, 0]), ScpuError), 'a second power-on stops the sub-CPU');
  const [dev, mn] = booted(now);
  mn.send(0x85, [2, 0, 0]);
  mn.send(0x06, [2, 0x1c, 0x02, 0x00, 0x80, 0]);
  ok(mn.send(0x86, [2, 0]) === '06861c020080', 'a backup word written and read back');
  mn.send(0x01, [0xe6, 0x07, 1, 1, 0, 0, 0, 0x05, 0x29]);
  ok(dev.frames.at(-1).data === 'e60701010000000500', `a 9-byte date is cut to 10 frame bytes, its status's high byte 0: ${dev.frames.at(-1).data}`);
  ok(mn.send(0x81, []) === '0b81e30701010000000529', 'status 5 (nonzero) clears register 1: get answers the default date');
  mn.send(0x01, [0xe6, 0x07, 1, 1, 0, 0, 0, 0, 0]);
  now.t += 61;
  ok(mn.send(0x81, []) === '0b81e60701010001010000', 'a status-0 date: get answers it, advanced');
  ok(mn.send(0x8f, [], true) === '04000000' && mn.st.message === 1, 'a poll: the empty reply, the message line released');
  mn.send(0x21, []);
  ok(dev.frames.at(-1).cmd === '0x21', 'the body\'s quiet write is taken');
  mn.longWrite(0x21, new Uint8Array(600).map((_, i) => i & 255));
  ok(dev.frames.at(-1).long === true && dev.frames.at(-1).data.length === 1200, 'a long write in three chunks reaches the handler whole');
  const orig = dev.read.bind(dev), big = new Uint8Array(400).map((_, i) => (i * 7) & 255);
  dev.read = (cmd, data) => (cmd === 0x84 ? big : orig(cmd, data));
  const parts = mn.longRead(0x84, 400), head = parts[0];
  ok(head[0] === 0xff && head[1] === 0x84 && bytesHex(head.subarray(2)) === bytesHex(big.subarray(0, 253)) && parts.length === 2 && bytesHex(parts[1]) === bytesHex(big.subarray(253)),
    `a long read: a header chunk and ${parts.length - 1} more`);
  const tiny = new Uint8Array(256).fill(1);
  dev.read = (cmd, data) => (cmd === 0x84 ? tiny : orig(cmd, data));
  const p2 = mn.longRead(0x84, 256);
  ok(p2.length === 2 && bytesHex(p2[1]) === '01010100', `a long read's last chunk padded to 4: ${p2.map((x) => bytesHex(x).slice(0, 12))}`);
  dev.read = orig;
  ok(throwsAs(() => mn.send(0x82, [18]), ScpuError), 'an unmodelled read (a GIO read) stops the session');
  const [, m4] = booted(now, []);
  m4.send(0x85, [2, 0, 0]);
  ok(throwsAs(() => m4.send(0x86, [3, 0]), ScpuError), 'an unlisted backup word is refused');
  const [d5, m5] = booted(now, []);
  m5.send(0x85, [2, 0, 0]);
  ok(throwsAs(() => m5.send(0x86, [2]), ScpuError), 'a size its senders do not use is refused');
  const [d6, m6] = booted(now, []);
  m6.send(0x85, [2, 0, 0]);
  ok(throwsAs(() => d6.exchange(new Uint8Array(10)), ScpuError), 'clocking the SPI while it is not armed stops the session');
  d6.pin('request', 0); d6.step(); d6.step();
  d6.pin('request', 1);
  d6.exchange(new Uint8Array([4, 0x86, 2, 0, 0, 0, 0, 0, 0, 0]));
  ok(throwsAs(() => { while (d6.step()); }, ScpuError), 'a release while the sub-CPU receives: no transition');
  ok(throwsAs(() => new ScpuDev(new ScpuMemory(() => 0), { words: [], quiet: [0x81] }), ScpuError), 'a quiet command must be a write of its own');
  void d2; void d5;
  sourceTests(ok, now);
  railTests(ok, now);
}

// E134's peripheral rails (docs/model-survey.md finding 220; its image's handlers 0x802002c and 0x8011f70, D): 0x10 the
// power IC, a write (its start and stop post nothing, a register's write one message), 0x91 a channel on or off, whose reply
// is the channel, the byte and the result
function railTests(ok, now) {
  const E134 = [...SCPU_IMAGES].find(([, e]) => e.body === 'E134')[0];
  const on = (image = E134) => { const [d, m] = booted(now, [], image); m.send(0x85, [2, 0, 0]); return [d, m]; };
  const refused = (cmd, data, image) => throwsAs(() => on(image)[1].send(cmd, data), ScpuError);
  const [d] = on(), sw = (ch, v) => d.read(0x91, new Uint8Array([ch, v]))[2], ic = (...b) => { d.inbox.length = 0; d.write(0x10, new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0].slice(0, 8))); return d.inbox.length; };
  ok(ic(0) === 0 && d.railIc === 'start' && ic(1) === 0 && d.railIc === 'stop', `0x10 {0} and {1}: the IC's start and stop, no message: ${d.railIc}, ${d.inbox.length}`);
  ok(ic(2, 1, 0x33, 0, 5) === 1, `0x10 {2}: a register's write, one message: ${JSON.stringify(d.inbox)}`);
  const seven = [sw(7, 0), sw(7, 0xff), sw(7, 0xff), sw(7, 0), sw(7, 0), sw(7, 0)];
  ok(JSON.stringify(seven) === '[4,0,0,0,0,4]' && d.rails[7] === 0, `channel 7 off at none, on twice, off twice, off: ${seven}`);
  const eight = [sw(8, 0xff), d.rails[7], sw(8, 0xff), sw(8, 0xff), d.rails[7]];
  ok(JSON.stringify(eight) === '[0,1,0,3,2]', `channel 8 holds channel 7, twice at most: ${eight}`);
  ok(sw(10, 0xff) === 1 && sw(9, 7) === 2, `a channel past the tenth and another byte: results ${sw(10, 0xff)}, ${sw(9, 7)}`);
  ok(refused(0x91, [3, 0xff]), 'a channel without a count in the sub-CPU\'s table is refused');
  ok(refused(0x10, [4, 0, 0, 0, 0, 0, 0, 0]), 'a register\'s read by 0x10 is refused');
  ok(refused(0x10, [0, 0, 0, 0, 0, 0, 0, 0], null) && refused(0x91, [7, 0xff], null), 'control: a body without a read image has both refused');
}

// The power manager's 0x14 (docs/hle-gaps/4.7.md 4.7.6): {x, inserted 0, inserted 1, recommend 0, recommend 1}, slot 0 the
// body's battery and slot 1 the PBH's; the sub-CPU keeps per slot the inserted byte (0, 1, else 0xff) and a second
// one (0xff with the inserted byte 0, else 1 for recommend 1, 0 for 2, 0xff for any other), builds no reply and
// sends no message; `kept` below is the two slots' [inserted byte, second byte]
function sourceTests(ok, now) {
  const on = (image = MODELS.E143.scpu_lle.sha256) => { const [d, m] = booted(now, [], image); m.send(0x85, [2, 0, 0]); return [d, m]; };
  const kept = (d) => JSON.stringify(d.sources.map((s) => [s.inserted, s.second]));
  const [dev, mn] = on();
  ok(kept(dev) === '[[255,255],[255,255]]', `the two slots' bytes after the start: ${kept(dev)}`);
  const reply = mn.send(0x14, [0, 1, 0, 3, 0]);
  ok(reply === null && JSON.stringify(dev.frames.at(-1)) === JSON.stringify({ cmd: '0x14', data: '0001000300', reply: null }) && kept(dev) === '[[1,255],[0,255]]',
    `0x14 {0, 1, 0, 3, 0}, the session's frame: a write, the body inserted with recommend 3 kept as 0xff, the PBH not inserted: ${JSON.stringify(dev.frames.at(-1))}, ${kept(dev)}`);
  ok(mn.st.message === 1 && mn.st.ready === 1 && dev.state === 'idle' && !dev.inbox.length && !dev.queue.length && dev.slot === null && /^power sources: body inserted 0x01 second byte 0xff, PBH inserted 0x00 second byte 0xff$/.test(dev.log.at(-1)),
    `it posts the MN no message and leaves the manager idle: message line ${mn.st.message}, ${dev.state}, log ${dev.log.at(-1)}`);
  ok(mn.send(0x8f, [], true) === '04000000', 'a poll after it: the empty reply');
  const after = (data) => { mn.send(0x14, data); return kept(dev); };
  ok(after([9, 1, 0, 1, 2]) === '[[1,1],[0,255]]', `recommend 1 is kept as 1, byte 0 is not read, a slot not inserted keeps 0xff whatever its recommend byte: ${kept(dev)}`);
  ok(after([0, 1, 0, 2, 0]) === '[[1,0],[0,255]]', `recommend 2 is kept as 0: ${kept(dev)}`);
  ok(after([0, 2, 0, 1, 0]) === '[[255,1],[0,255]]', `an inserted byte other than 0 or 1 is kept as 0xff, its recommend byte still taken: ${kept(dev)}`);
  ok(after([0, 0, 0, 1, 1]) === '[[0,255],[0,255]]', `neither inserted: both second bytes 0xff: ${kept(dev)}`);
  mn.send(0x14, [0, 1, 0, 1, 0]);
  mn.boot();
  ok(kept(dev) === '[[255,255],[255,255]]', `a reset: the bytes of the start again: ${kept(dev)}`);
  const [, m2] = on();
  ok(throwsAs(() => m2.send(0x14, [0, 1, 0, 3]), ScpuError), 'a 0x14 of a size its sender does not send is refused');
  const [, m3] = on();
  ok(throwsAs(() => m3.send(0x14, [0, 1, 1, 3, 3]), ScpuError), 'a 0x14 with the PBH\'s battery inserted stops the session: the grip\'s bring-up is not modelled');
  const [, m4] = on();
  ok(throwsAs(() => m4.send(0x13, [0]), ScpuError), 'the power manager\'s 0x13 stays refused');
  const [d6, m6] = on(null);
  ok(throwsAs(() => m6.send(0x14, [0, 1, 0, 3, 0]), ScpuError) && kept(d6) === '[[255,255],[255,255]]', 'a body whose sub-CPU image is not the one read has its 0x14 refused');
  ok(throwsAs(() => new ScpuDev(new ScpuMemory(() => 0), { words: [], quiet: [0x14] }), ScpuError), '0x14 cannot be a body\'s quiet write');
  const taking = Object.keys(MODELS).map((m) => [m, SCPU_IMAGES.get(MODELS[m].scpu_lle?.sha256 ?? MODELS[m].scpu_sha256)]).map(([m, x]) => [m, x?.sources && x.body]).filter(([, b]) => b);
  ok(JSON.stringify(taking) === JSON.stringify([['E143', 'E143'], ['E146', 'E143'], ['E147', 'E147']]), `the bodies whose sub-CPU image is one 0x14 is read from (src/lab/menu.mjs takes it on those): ${JSON.stringify(taking)}`);
  // E147's image (docs/hle-gaps/4.7.md 4.7.53): the same bytes kept, and nothing done for the PBH's byte at 1
  const [d8, m8] = on(MODELS.E147.scpu_lle.sha256);
  m8.send(0x14, [0, 1, 0, 3, 0]);
  ok(kept(d8) === '[[1,255],[0,255]]' && d8.labels.length === 2, `E147's image: 0x14 {0, 1, 0, 3, 0} kept as E143's, no label but S-SCPUDEV's: ${kept(d8)}, ${d8.labels}`);
  m8.send(0x14, [0, 1, 1, 1, 2]);
  ok(kept(d8) === '[[1,1],[1,0]]' && m8.st.message === 1 && d8.state === 'idle', `E147's image: the PBH's battery inserted is kept like the body's (its 0x8025e50 is empty): ${kept(d8)}, ${d8.state}`);
  batteryTests(ok, on);
}

// The battery information 0x11 (docs/hle-gaps/4.7.md 4.7.19): the MN's {0, slot, kind, 0}; the sub-CPU's battery task
// asks slot 0's pack, which on the lab board does not answer, and posts the message 0x11 of 57 bytes {0, slot, kind,
// 1, 0x33, result 1, the cleared record's 51 bytes} (X: the image's answer to the battery check's request)
const BAT_ANSWER = '3b11' + '000000013301' + '00'.repeat(51);
// S-BATTERY's pack, the record's bytes 17..34: its date 2022-01-01, its number 1 and its name BLX-1 (4.10.19)
const PACK = '21540100' + '00'.repeat(9) + '424c582d31';
function batteryTests(ok, on) {
  const [dev, mn] = on();
  ok(mn.send(0x11, [0, 0, 0, 0]) === null && dev.frames.at(-1).reply === null && mn.st.message === 0,
    `0x11 {0, 0, 0, 0} is a write and the answer drops the message line: ${JSON.stringify(dev.frames.at(-1))}, message line ${mn.st.message}`);
  ok(mn.send(0x8f, [], true) === BAT_ANSWER && mn.st.message === 1 && dev.log.at(-1) === `sent 0x11 ${BAT_ANSWER.slice(4)}`,
    `the poll carries the message 0x11 of 57 bytes {0, 0, 0, 1, 0x33, 1, 51 zeros}: ${dev.frames.at(-1).reply}`);
  ok(mn.send(0x8f, [], true) === '04000000', 'one answer per request: the next poll is empty');
  mn.send(0x11, [0, 0, 2, 0]);
  ok(mn.send(0x8f, [], true) === '3b11' + '000002013301' + '00'.repeat(51), 'kind 2 is answered alike, its kind byte echoed');
  mn.send(0x11, [1, 0, 0, 0]);
  ok(mn.st.message === 1 && /byte 0 not 0/.test(dev.log.at(-1)), `byte 0 not 0: taken with no message (0x80150a5): ${dev.log.at(-1)}`);
  mn.send(0x11, [0, 0, 5, 0]);
  ok(mn.st.message === 1 && /kind 5 logged/.test(dev.log.at(-1)), `a kind above 4: the battery task logs it and answers nothing: ${dev.log.at(-1)}`);
  // S-BATTERY's pack (docs/hle-gaps/4.7.md 4.7.62): result 0 and the percent at the record's byte 6
  const [pack, mp] = on();
  pack.battery = 37;
  mp.send(0x11, [0, 0, 0, 0]);
  ok(mp.send(0x8f, [], true) === '3b11' + '000000013300' + '00'.repeat(6) + '25' + '00'.repeat(10) + PACK + '00'.repeat(16), `a pack of 37 percent: result 0, the record's byte 6, its date, number and name: ${pack.frames.at(-1).reply}`);
  ok([-1, 101, 1.5].every((battery) => throwsAs(() => new ScpuDev(new ScpuMemory(() => 0), { words: [], quiet: [], battery }), ScpuError)), 'a pack outside 0 to 100 percent is refused');
  // the MN's count of shots to the pack (0x8019c44): 8 bytes with the same u16, the record's bytes 41 and 42 after it
  mp.send(0x11, [0, 0, 3, 0, 0x34, 0x12]);
  const count = mp.send(0x8f, [], true);
  mp.send(0x11, [0, 0, 0, 0]);
  const record = mp.send(0x8f, [], true);
  ok(count === '0a11' + '0000030102003412' && record === '3b11' + '000000013300' + '00'.repeat(6) + '25' + '00'.repeat(10) + PACK + '00'.repeat(6) + '3412' + '00'.repeat(8), `kind 3, 0x1234 shots: ${count}, then the record ${record}`);
  mp.send(0x11, [0, 0, 4, 0, 1, 0]);
  ok(mp.send(0x8f, [], true) === '0a11' + '0000040102000100', `kind 4 alike: ${pack.frames.at(-1).reply}`);
  const [none, m2] = on();
  m2.send(0x11, [0, 0, 3, 0, 1, 0]);
  ok(m2.send(0x8f, [], true) === '0a11' + '0000030102010100', `kind 3 with no pack: result 1: ${none.frames.at(-1).reply}`);
  ok(throwsAs(() => on()[1].send(0x11, [0, 0, 3, 0]), ScpuError), 'kind 3 without the count is refused');
  const [, m3] = on();
  ok(throwsAs(() => m3.send(0x11, [0, 1, 0, 0]), ScpuError), 'slot 1 (the PBH\'s pack, its own UART) is refused');
  const [, m4] = on(null);
  ok(throwsAs(() => m4.send(0x11, [0, 0, 0, 0]), ScpuError), 'a body whose sub-CPU image is not the one read has its 0x11 refused');
  ok(throwsAs(() => new ScpuDev(new ScpuMemory(() => 0), { words: [], quiet: [0x11] }), ScpuError), '0x11 cannot be a body\'s quiet write');
  // E147's image (docs/hle-gaps/4.7.md 4.7.45): its 0x11 path is E143's instruction for instruction, so the same
  // answer; the digest is the one MODELS gives E147
  const e147 = MODELS.E147.scpu_lle.sha256, e143 = MODELS.E143.scpu_lle.sha256;
  ok(SCPU_IMAGES.get(e147)?.body === 'E147' && SCPU_IMAGES.get(e147).battery.handler === 0x8014349 && SCPU_IMAGES.get(e143)?.battery.handler === 0x80150a5 && [...SCPU_IMAGES.values()].filter((x) => x.battery).length === 2,
    `the images the 0x11 is read from: ${JSON.stringify([...SCPU_IMAGES])}, E147's digest ${e147}`);
  const [d7, m7] = on(e147);
  ok(d7.image?.body === 'E147' && m7.send(0x11, [0, 0, 0, 0]) === null && m7.send(0x8f, [], true) === BAT_ANSWER && m7.send(0x8f, [], true) === '04000000',
    `E147's image: 0x11 {0, 0, 0, 0} answered by the poll's 57-byte message as E143's: ${d7.frames.at(-2)?.reply}`);
  const [, m8] = on('c0ffee'), [, m9] = on('c0ffee');
  ok(throwsAs(() => m8.send(0x11, [0, 0, 0, 0]), ScpuError) && throwsAs(() => m9.send(0x14, [0, 1, 0, 3, 0]), ScpuError), 'control: a digest that is not one of the images read has its 0x11 and its 0x14 refused');
  // the GIO write 0x02 (docs/hle-gaps/4.5.md 4.5.6): E147's audio driver drives port 50, PH1, low; nothing is answered
  const [d10, m10] = on(e147);
  ok(m10.send(0x02, [50, 0]) === null && d10.gio.PH1 === 0 && d10.frames.at(-1).reply === null && m10.st.message === 1 && d10.log.at(-1) === 'GIO write: port 50 PH1 0',
    `E147's 0x02 {50, 0}: a write, PH1 low, no answer and no message: ${JSON.stringify(d10.gio)}, ${d10.log.at(-1)}`);
  ok(m10.send(0x02, [50, 1]) === null && d10.gio.PH1 === 1, `0x02 {50, 1}: PH1 high: ${JSON.stringify(d10.gio)}`);
  // the firmware update's, behind the sub-CPU's step: port 44, PC12, high, on both images (docs/hle-gaps/4.7.md 4.7.75)
  for (const e of [e143, e147]) { const [d, m] = on(e); ok(m.send(0x02, [44, 1]) === null && d.gio.PC12 === 1, `0x02 {44, 1}: PC12 high: ${JSON.stringify(d.gio)}`); }
  const [, m11] = on(e147), [, m12] = on(e143);
  ok(throwsAs(() => m11.send(0x02, [49, 0]), ScpuError) && throwsAs(() => m12.send(0x02, [50, 0]), ScpuError), 'control: another port, and E143\'s image with this one, have the 0x02 refused');
}

// The inbound direction, as PER_SCPU drives it: a message drops the message line, the MN polls [2, 0x8f] while the
// line is low (its IRQ 320 callback when idle, its completion step after a transaction) and the reply carries it.
function inboundTests(ok) {
  const now = { t: 1000 };
  const on = () => { const [d, m] = booted(now, []); m.send(0x85, [2, 0, 0]); return [d, m]; };
  const poll = (m) => m.send(0x8f, [], true);
  const msgLog = (m) => m.log.filter(([n]) => n === 'message').map(([, v]) => v).join('');
  // one message while idle
  const [d1, m1] = on();
  const a = d1.post(0x08, [1]);
  m1.drain();
  ok(m1.st.message === 0 && d1.state === 'message waiting' && a.fate === null, `a message while idle drops the line: ${m1.st.message}, ${d1.state}`);
  ok(poll(m1) === '04080100' && a.fate === 'sent' && m1.st.message === 1 && d1.state === 'idle', `the poll's reply carries it, padded to 4, and its release delivers it: ${d1.frames.at(-1).reply}, ${a.fate}`);
  ok(poll(m1) === '04000000', 'a poll without a message: the empty reply');
  // two messages: the second waits in the queue and drops the line again at the first one's release
  const [d2, m2] = on();
  const b1 = d2.post(0x12, [5]), b2 = d2.post(0x13, [0, 1, 0x34, 0x12, 0x78, 0x56]);
  m2.drain();
  ok(poll(m2) === '04120500' && b1.fate === 'sent' && b2.fate === null && m2.st.message === 0, `the first message, the line low again for the queued one: ${d2.frames.at(-1).reply}`);
  ok(poll(m2) === '0813000134127856' && b2.fate === 'sent' && m2.st.message === 1, `then the second: ${d2.frames.at(-1).reply}`);
  // a message during a transaction: queued, the line drops at once; served after the release
  const [d3, m3] = on();
  d3.pin('request', 0); m3.until(0);
  const c = d3.post(0x40, [1, 2, 3]);
  d3.exchange(new Uint8Array([4, 0x86, 2, 0, 0, 0, 0, 0, 0, 0])); m3.until(1);
  ok(m3.st.message === 0 && c.fate === null, 'a message during a transaction drops the line at once');
  m3.until(0); const l = d3.exchange(new Uint8Array(1)); d3.exchange(new Uint8Array(l[0] - 1)); m3.until(1);
  d3.pin('request', 1); m3.drain();
  ok(d3.state === 'message waiting' && poll(m3) === '0540010203' && c.fate === 'sent', `served after the release: ${d3.frames.at(-1).reply}`);
  // a message taken while the MN's request line is already low: queued without the line, which drops at the release
  const [d4, m4] = on();
  d4.post(0x08, [0]);
  d4.pin('request', 0);
  m4.until(0);
  const early = msgLog(m4);
  d4.exchange(new Uint8Array([4, 0x86, 2, 0, 0, 0, 0, 0, 0, 0])); m4.until(1);
  m4.until(0); const l4 = d4.exchange(new Uint8Array(1)); d4.exchange(new Uint8Array(l4[0] - 1)); m4.until(1);
  d4.pin('request', 1); m4.drain();
  ok(early === '' && m4.st.message === 0 && poll(m4) === '04080000', `idle with the request line low: queued, the line low only after the release (${early || 'none'} before)`);
  // the port scan: 0x88 answers {result, busy} and enables the report; PC13's changes are then posted as 0x08
  const [d5, m5] = on();
  ok(d5.port('PC13', 1) === null && m5.st.message === 1, 'before a 0x88 read a level change posts nothing');
  ok(m5.send(0x88, []) === '04880100' && d5.scanReport, `0x88: {result, busy}: ${d5.frames.at(-1).reply}`);
  const r = d5.port('PC13', 0);
  m5.drain();
  ok(r?.cmd === 0x08 && m5.st.message === 0 && poll(m5) === '04080000', `then a change of PC13 is posted as 0x08 {level}: ${d5.frames.at(-1).reply}`);
  ok(d5.port('PC5', 1) === null && m5.send(0x88, []) === '04880200', `PC5 is result bit 1 and posts nothing: ${d5.frames.at(-1).reply}`);
  ok(throwsAs(() => d5.port('PA0', 1), ScpuError), 'a port the scan does not read is refused');
  // 0x85's releases: the queue dropped, the power-off flag, the gate and the power state
  const [d6, m6] = on();
  d6.port('PC13', 1);
  const k1 = d6.post(0x08, [1]), k2 = d6.post(0x08, [0]);
  m6.drain();
  m6.send(0x85, [1, 1, 0]);
  ok(k2.fate === 'dropped' && k1.fate === null && m6.st.message === 0 && d6.power === 'pwr_save' && !d6.powered && d6.dropping,
    `0x85 {1, 1}, PC13 high: the queued message dropped, the current one kept, pwr_save, the gate closed: ${k2.fate} ${k1.fate} ${d6.power} ${d6.powered}`);
  ok(m6.st.ready === 0 && /the link stopped/.test(d6.log.at(-1)), `leaving steady, the system-control task stops the link: PC3 low (${m6.st.ready}, ${d6.log.at(-1)})`);
  const k3 = d6.post(0x08, [1]); m6.drain();
  ok(k3.fate === 'dropped', 'a message after a power-off is dropped with its completion');
  ok(throwsAs(() => { d6.pin('request', 0); m6.drain(); }, ScpuError), 'a request after a power-off stops the session: the wake from there is not modelled');
  const offTo = (pc13, mode, x) => { const [d, m] = on(); d.port('PC13', pc13); m.send(0x85, [mode, x, 0]); return [d.power, d.powered, d.dropping, m.st.ready].join(' '); };
  ok(offTo(0, 1, 1) === 'bkground false true 0', `0x85 {1}, PC13 low: bkground, PC3 low: ${offTo(0, 1, 1)}`);
  ok(offTo(1, 1, 0) === 'standby false true 0', `0x85 {1, 0}, PC13 high: standby, PC3 low: ${offTo(1, 1, 0)}`);
  ok(offTo(1, 3, 0) === 'pwr_save false true 0', `0x85 {3}: pwr_save, the gate closed, PC3 low: ${offTo(1, 3, 0)}`);
  ok(offTo(1, 4, 0) === 'hibernation true true 0', `0x85 {4}: hibernation, the gate kept, PC3 low: ${offTo(1, 4, 0)}`);
  ok(offTo(1, 5, 0) === 'steady true false 1', `0x85 {5}: steady, the link kept: ${offTo(1, 5, 0)}`);
  // the sleep's wake (docs/hle-gaps/4.7.md 4.7.62; X against the sub-CPU's firmware, test_scpusleep.mjs)
  const E143 = MODELS.E143.scpu_lle.sha256, onImage = (sha) => { const [d, m] = booted(now, [], sha); m.send(0x85, [2, 0, 0]); return [d, m]; };
  const asleep = (pc5 = 0, sha = E143) => {
    const [d, m] = onImage(sha);
    d.port('PC13', 1); d.port('PC5', pc5); m.drain();
    m.send(0x88, []); m.send(0x85, [4, 0, 0]);
    m.log.length = 0;
    return [d, m];
  };
  const seen = ([d, m], act) => { act(d); m.drain(); return `${m.log.splice(0).map(([n, v]) => `${n} ${v}`).join(', ')}; ${d.power}`; };
  const x1 = asleep();
  ok(seen(x1, (d) => d.pin('wake', 1)) === 'ready 1; steady_wait' && x1[1].send(0x85, [5, 0, 0]) === '0585058501' && x1[0].power === 'steady', `PA0's rise wakes it, PC3 high alone, and 0x85 {5} is taken: ${x1[0].power}`);
  ok(seen(asleep(), (d) => { d.pin('wake', 1); d.pin('wake', 0); }) === 'ready 1; steady_wait' && seen(asleep(), (d) => d.pin('wake', 0)) === '; hibernation', 'PA0\'s fall does not wake it');
  for (const pc5 of [0, 1]) ok(seen(asleep(pc5), (d) => d.port('PC5', 1 - pc5)) === 'ready 1, message 0, message 1; steady_wait', `PC5 from ${pc5} to ${1 - pc5} wakes it with a pulse of PC2`);
  ok(seen(asleep(0, MODELS.E147.scpu_lle.sha256), (d) => d.port('PC5', 1)) === '; hibernation' && throwsAs(() => asleep(0, null)[0].pin('wake', 1), ScpuError), 'E147\'s image does not wake by PC5; a body whose image is not read stops');
  const x2 = asleep(), fall = seen(x2, (d) => d.port('PC13', 0));
  x2[1].send(0x85, [5, 0, 0]);
  ok(fall === 'ready 1, message 0, message 1; steady_wait' && x2[1].st.message === 0 && poll(x2[1]) === '04080000', `PC13's fall wakes it with a pulse of PC2, and its report waits for steady: ${fall}, message ${x2[1].st.message}`);
  const [x3, y3] = onImage(E143);
  x3.port('PC13', 1); y3.drain(); x3.pin('wake', 1);
  ok(x3.power === 'steady' && y3.send(0x85, [4, 0, 0]) && x3.power === 'steady_wait' && y3.st.ready === 1, `PA0 already high: it wakes by itself: ${x3.power}`);
  const [x4, y4] = on();
  x4.port('PC13', 1); y4.drain(); y4.send(0x85, [1, 0, 0]);
  ok(throwsAs(() => x4.pin('wake', 1), ScpuError), 'PA0\'s rise after a power-off stops the session');
  const [d7] = on();
  d7.power = 'pwr_save'; d7.sysctrl(5);
  ok(d7.power === 'pwr_save' && /illegal in state pwr_save/.test(d7.log.at(-1)), 'a message the state has no transition for is the task\'s illegal message: logged, the state kept');
  // a reset loses the messages and releases the line
  const [d8, m8] = on();
  const z = d8.post(0x08, [1]); m8.drain();
  m8.boot();
  ok(z.fate === 'lost' && m8.st.message === 1 && !d8.scanReport && d8.power === 'steady', `a reset: the message lost, the line high: ${z.fate} ${m8.st.message}`);
  ok(throwsAs(() => d8.post(0x88, []), ScpuError) && throwsAs(() => d8.post(0x08, new Uint8Array(254)), ScpuError), 'a post of a read command or of more than 253 bytes is refused');
}

export function scpuUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  clockTests(ok);
  portTests(ok);
  alarmTests(ok);
  watchdogTests(ok);
  pinTests(ok);
  memoryTests(ok);
  devTests(ok);
  inboundTests(ok);
  return { checks, bad };
}

// (firmware; the model of OM_EMU_MODEL) A play session's start through the link: on a board with the link's pins
// the stand-ins name it, PER_SCPU's start and the store init's requests go over it as frames (0x85 {2} with its reply,
// then the store init's requests: E143's 0x06, 0x01, 0x86 with the word read back), pin 102's IRQ 119 is attached at level 5 by
// PER_SCPU's registration (E143 exactly; elsewhere the frames are the API's requests in order), the pins move in
// PER_SCPU's order (the reset pulse, the ready line, then per transaction
// request low, ready low, ready high, ...), PER_SCPU waits for its next message with no errlog of its own and the
// transfers are full duplex on its channel; on a board without the pins the session's start stops naming them.
export async function scpuSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { boardKnows } = await import('../src/fw/board.mjs');
  const { HANDLER_TABLE } = await import('../src/lab/irq.mjs');
  const { EXPECTED_ERRLOG } = await import('../src/lab/display.mjs');
  const { G4_SET, G4_IMAGE } = await import('../src/lab/play.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  // the cable in at the start (usb_idle 'in', PC13 low), the level inboundSession's 0x08 {0} repeats and its PC13 high
  // changes; E143's default has no cable since docs/hle-gaps/4.3.md 4.3.28 (test_usbcable.mjs usbIdleSessions).
  // power_later off: the later inits' own frames, by default since 2026-12-24, are test_pwrlater.mjs's
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, usb_idle: 'in', power_later: 'off' };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  if (!boardKnows('scpu_link')) {
    let e = null;
    try { pl.open_session(); } catch (x) { e = x; }
    ok(e !== null && /gives no pins for the sub-CPU link/.test(e.message), `${MODEL}: the start stops at the link: ${e?.message.split('\n')[0] ?? 'it started'}`);
    try { pl.close_session(); } catch { /* the session never opened */ }
    return { checks, bad };
  }
  pl.open_session();
  const s = pl.session, lab = s.lab, link = lab.scpu_link, used = pl.stand_ins_in_use();
  ok(['H-SCPUSTART', 'S-SIO2', 'S-SCPUDEV', 'A-SCPUDEV-1', 'A-LINKPINS-1', 'H-GIOSLOTS'].every((x) => used.includes(x)) && !used.includes('S-SCPU'), `${MODEL}: the stand-ins name the link: ${used.filter((x) => /SCPU|SIO|LINK|GIO/.test(x))}`);
  const sl = lab.store_log, frames = sl.scpu_frames, cmds = frames.map((f) => f.cmd);
  // the frames before the power manager's start (H-PWRSTART, power.mjs: a body that gives power_native), and its own
  const pm = s.power_manager?.frames ?? [], before = cmds.slice(0, cmds.length - pm.length);
  const posted = sl.scpu_requests.map((r) => '0x' + r.request.slice(0, 2)), requests = posted.slice(0, posted.length - pm.filter((f) => f.cmd !== '0x8f').length);
  ok(frames[0]?.cmd === '0x85' && frames[0].data === '020000' && frames[0].reply === '0585028501', `${MODEL}: PER_SCPU's start sends 0x85 {2} first, answered [5, 0x85, 2, 0x85, 1]: ${JSON.stringify(frames[0])}`);
  ok(posted.length > 0 && JSON.stringify(cmds.slice(1).filter((c) => c !== '0x8f')) === JSON.stringify(posted), `${MODEL}: every request the API posted reaches the sub-CPU as a frame, in order (with PER_SCPU's polls between): ${JSON.stringify(cmds)} for ${JSON.stringify(posted)}`);
  // the store init's requests (H-UIINSCAN's or H-UIININIT's 0x88 waits at a site of its own, checked by the scan's bring-up,
  // and H-JSINIT's 0xa1 on E134 and E139 at its own, checked by test_joystick.mjs; the power manager's requests wait at
  // their own, checked by its start)
  const waited = sl.scpu_requests.slice(0, requests.length).filter((r) => !['88', 'a1'].includes(r.request.slice(0, 2)) && r.request.slice(40, 48) !== '00000000').length;   // a completion at +20
  ok(sl.scpu_waits.length === waited && sl.scpu_waits.every((w) => w.rc === 0), `${MODEL}: the requesters' waits return E_OK: ${JSON.stringify(sl.scpu_waits)}`);
  const scan = s.uiin_scan ?? s.uiin_init?.scan ?? null, scans = MODEL_INFO.scpu?.port_scan ?? MODEL === 'E143';   // (H-UIININIT's own scan where the module init runs)
  ok(scans ? scan?.reply === '04880000' && scan.report && before.at(-1) === '0x88' : scan === null && !cmds.includes('0x88'),
    `${MODEL}: ${s.uiin_init ? 'H-UIININIT' : 'H-UIINSCAN'} ${scans ? 'asks the port scan, answered {0, not busy}, the report enabled' : 'does not run (no port-scan request)'}: ${JSON.stringify(scan)}, ${JSON.stringify(cmds)}`);
  if (MODEL === 'E143') {
    ok(JSON.stringify(before) === JSON.stringify(['0x85', '0x06', '0x01', '0x86', '0x88']) && frames[3].reply === '06861c020080' && sl.scpu_replies[0]?.bytes === '1c020080', `E143: 0x06, 0x01, 0x86 with the word read back, then the port scan: ${JSON.stringify(frames)}`);
    ok(frames[2].data === 'e60701010000000500', `E143: the reset date's frame cut to 10 bytes, its status 10501 reaching the sub-CPU as 5: ${frames[2].data}`);
  }
  ok(!!MODEL_INFO.power_native === ['E143', 'E146', 'E147'].includes(MODEL), `${MODEL}: models.mjs gives power_native: ${!!MODEL_INFO.power_native}`);
  if (MODEL_INFO.power_native) {
    ok(JSON.stringify(pm) === JSON.stringify([{ cmd: '0x82', data: '2d', reply: '04820000' }, { cmd: '0x12', data: '05', reply: null }, { cmd: '0x8f', data: '', reply: '04120500' }]),
      `${MODEL}: the power manager's start reads PC13 (0x82 {45}: 0) and syncs (0x12 {5}, answered by the message 0x12 {5} the MN polls): ${JSON.stringify(pm)}`);
  }
  const irq = BOARD.scpu_link.ready.irq, intc = lab.nk.intc;
  ok(intc.level(irq) === 1 << 5 && lab.sim.u32(HANDLER_TABLE + 4 * irq) !== 0, `${MODEL}: PER_SCPU's registration attached pin 102's IRQ ${irq} at level 5: ${intc.level(irq)}`);
  const pins = lab.sim.m.devices.linkpins.log.map(([n, v]) => `${({ ready: 'r', reset: 's', request: 'q' })[n]}${v}`).join(' ');
  ok(pins.startsWith('r1 s1 r0 s0 q1 r1 q0 r0 r1 r0 r1 q1 '), `${MODEL}: the pins in PER_SCPU's order (r ready, s reset, q request): ${pins}`);
  ok(lab.nk.state(link.tid) === 4 && lab.scpu_dev.state === 'idle' && lab.scpu_dev.powered && !link.open, `${MODEL}: PER_SCPU waits, the sub-CPU idle with its gate open, the channel closed`);
  // the power manager's 0x14 and the battery check's 0x11: taken as the image they are read from does, E143's on E143
  // and E146, E147's own on E147, refused on E139 and E134, whose images are read for the 0xa1 alone (src/lab/menu.mjs;
  // docs/hle-gaps/4.7.md 4.7.6, 4.7.19, 4.7.45, 4.7.49, 4.7.53)
  const image = ['E143', 'E146'].includes(MODEL) ? 'E143' : MODEL === 'E147' ? 'E147' : null;
  const read = lab.scpu_dev.image, takes = read?.sources && read.battery ? read.body : null;
  ok(takes === image && (image !== null || (!read?.sources && !read?.battery)), `${MODEL}: S-SCPUDEV ${image ? `takes the 0x14 and answers the 0x11 as ${image}'s image` : 'refuses the 0x14 and the 0x11'} (${JSON.stringify(read)})`);
  if (MODEL === 'E147') await scpuBlockE147(ok);
  // (a log the body's entry expects is not PER_SCPU's: E147's card's file system asks the SCPU clock first, models.mjs)
  const own = lab.kernel.errors.filter(([c]) => (c >>> 16) === 0x1900 && !EXPECTED_ERRLOG.has(c >>> 0)).map(([c]) => '0x' + c.toString(16));
  ok(own.length === 0, `${MODEL}: no errlog of PER_SCPU's or PER_SIO's: ${own}`);
  ok(link.config.channel === link.channel && link.config.clock > 0 && link.transfers.every((t) => t.tx.length === t.rx.length), `${MODEL}: channel ${link.channel}, clock ${link.config.clock}, ${link.transfers.length} transfers`);
  if (MODEL === 'E143') ok(link.channel === 2 && link.config.clock === 6000000, `E143: channel 2 at 6 MHz: ${link.channel}, ${link.config.clock}`);
  if (scans) inboundSession(ok, s, MODEL, G4_SET, G4_IMAGE);
  pl.close_session();
  if (MODEL_INFO.power_native) {
    const { POWER_OFF } = await import('../src/lab/power.mjs');
    const player = (e) => new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, e);
    // the cable in (env's usb_idle 'in') under the bodies' default, control camapp 3: the lever's off makes no
    // power-off (docs/hle-gaps/4.3.md 4.3.32)
    keptOnSession(ok, player(env), MODEL);
    // the power-off at the body's own start: no cable on E143, E146 and E147 (the application's shutdown, followed;
    // docs/hle-gaps/4.7.md 4.7.23 for the bodies, which until then started with the cable in, S-SHUTDOWN's call)
    const { usb_idle: _, ...own } = env;
    powerSession(ok, player(own), MODEL, EXPECTED_ERRLOG, POWER_OFF);
  }
  return { checks, bad };
}

// (firmware) The power lever's off with the USB cable in under control camapp 3 (the default on E143, E146 and E147; play.mjs
// power_kept_on; docs/hle-gaps/4.3.md 4.3.32): UI_IN's level getter answers the power switch as on while the cable is
// in, so the application gets OLY_POWER_SW_ON, which neither it nor the components take (test_c3power.mjs
// leverSession); the lab makes no power-off either: S-SHUTDOWN not listed, the lever's step only, no frame to the
// sub-CPU, the session kept and its screen unchanged; the lever's on is a step of the same session
function keptOnSession(ok, pl, MODEL) {
  pl.open_session();
  const s = pl.session;
  ok(s.power_kept_on(), `${MODEL}: the cable in: power_kept_on ${s.power_kept_on()}, control camapp 3 ${!!s.camapp?.native_tra}, the lever's off taken for an on ${s.usb_holds_power()}`);
  if (!s.power_kept_on()) { pl.close_session(); return; }
  const dev = s.lab.scpu_dev, f0 = dev.frames.length, screen = s.screen(), used = pl.stand_ins_in_use();
  const rec = pl.power('off');
  ok(s.usb_cable_in() && !used.includes('S-SHUTDOWN') && rec?.power_off === null && /OLY_POWER_SW_ON/.test(rec?.kept_on) && pl.session === s && pl.phase !== 'off'
    && dev.frames.slice(f0).every((x) => x.cmd !== '0x85') && dev.power === 'steady' && s.screen() === screen,
    `${MODEL}: the cable in, control camapp 3: the lever's off keeps the camera on (S-SHUTDOWN ${used.includes('S-SHUTDOWN') ? 'listed' : 'not listed'}, ${rec?.kept_on}, phase ${pl.phase}, frames ${JSON.stringify(dev.frames.slice(f0).map((x) => x.cmd))}, sub-CPU ${dev.power}, screen ${screen} -> ${s.screen()})`);
  const on = pl.power('on');
  ok(on && on.power_off === undefined && pl.session === s && s.screen() === screen && pl.power('on') === null,
    `${MODEL}: the lever's on is a step of the same session (screen ${s.screen()}), a second on nothing`);
  pl.close_session();
}

// (firmware) The power lever's off on a body that runs its power-off (power.mjs; docs/hle-gaps/4.7.md 4.7.4; E143, E146,
// E147): the firmware from the HFW's shutDown to the window's last write, the session closed after it; with no cable
// (the bodies' start) the application's own shutDown(1, 1), which H-POWER follows, the sub-CPU in standby (PC13 high);
// with the cable in (usb_idle in) S-SHUTDOWN's call, the sub-CPU in bkground (PC13 low); the sub-CPU's
// 0x85 {1, 0, 0} answered, its link stopped (pin 102 low, polled by the MN);
// the IO expanders' power-off commands on a body with them (E143's and E146's, taken by their own tasks, H-IOEXPTASK:
// the body's 6 the chip's last writes; none on E147; S-IOEXP's requests: test_ioexp.mjs default-session's control);
// then the lever's on brings up a new session at the first one's screen. The error log may hold only the codes the lab
// expects (src/lab/display.mjs EXPECTED_ERRLOG): with the native lens the power-off makes two movie time queries, which
// log the card's 0x39000903 (models.mjs card_fs errlog; X, what asks for them is not read)
function powerSession(ok, pl, MODEL, EXPECTED_ERRLOG, POWER_OFF) {
  pl.open_session();
  const s = pl.session, lab = s.lab, dev = lab.scpu_dev, used = pl.stand_ins_in_use(), screen = s.screen();
  const cable = s.usb_cable_in(), power = cable ? 'bkground' : 'standby';
  const stand = ['H-PWRSTART', 'S-PWRLOG', 'H-SCPUPOLL', ...(cable ? ['S-SHUTDOWN'] : []), ...(POWER_OFF.ioexp ? ['H-IOEXPTASK', 'H-IOEXPPBH'] : [])], chip = s.ioexp_task?.chip ?? null;
  ok(s.power_manager && lab.nk.state(s.power_manager.tid) === 4 && stand.every((x) => used.includes(x)) && !used.includes('S-IOEXP') && (chip !== null) === !!POWER_OFF.ioexp && used.includes('S-SHUTDOWN') === cable,
    `${MODEL}: the power manager waits for its messages, the power-off's stand-ins listed (the cable ${cable ? 'in' : 'out'}): ${used.filter((x) => /PWR|IOEXP|SHUTDOWN|POLL/.test(x))}`);
  const rec = pl.power('off'), off = rec.power_off, step = s.steps.at(-1).power_off;
  ok(off && JSON.stringify(off.frames) === JSON.stringify([{ cmd: '0x85', data: '010000', reply: '0585010001' }]) && off.ready === 0 && off.request_word === 127 && off.scpu.power === power
    && !off.follow === cable && (cable || off.follow.filter((c) => c.fn === 'shutDown').length === 1),
    `${MODEL}: the power-off (${cable ? "S-SHUTDOWN's" : "the application's, followed"}) sends 0x85 {1, 0, 0}, answered; the sub-CPU in ${power} with pin 102 low; the window's request word 127: ${JSON.stringify(off)}`);
  const unexpected = step.errlog.filter((c) => !EXPECTED_ERRLOG.has(Number(c)));
  ok(JSON.stringify(off.pins.slice(-1)) === '["ready 0"]' && step.polls >= 1 && unexpected.length === 0 && pl.session === null && pl.phase === 'off',
    `${MODEL}: the MN polled pin 102 low (${step.polls}), no unexpected errlog (${step.errlog}), the session closed (phase ${pl.phase}): pins ${off.pins.join(' ')}`);
  // (the body's 6: PER_IOEXP's writes at the log's end, 4.7.44; the PBH's own requests end in its task with no
  // transfer)
  const writes = chip ? chip.log.filter(([o]) => o === 'write').map(([, g, v]) => `${g.toString(16)}=${v.toString(16)}`).join(' ') : null, want = '9=f d2=0 d3=80 d4=1 8=3 f2=1 dc=ff dd=ff de=ff 84=1';
  ok(step.ioexp.length === 0 && (chip === null || writes.endsWith(want)) && step.log.some(([k]) => k === 'pwrlog') && step.log.some(([k]) => k === 'end'),
    `${MODEL}: the IO expanders' power-off (${chip ? `PER_IOEXP's writes ${writes.slice(-120)}` : 'none: no IO expanders'}; requests a stand-in took ${step.ioexp.length}), the RAM log's save, the end: ${JSON.stringify(step.log)}`);
  pl.control({ op: 'power', value: 1 });
  ok(pl.session !== null && pl.phase !== 'error' && pl.session.screen() === screen, `${MODEL}: the lever's on brings up a new session at the first one's screen ${screen} (${pl.phase}, ${pl.session?.screen()})`);
  pl.close_session();
}

// (firmware) The inbound direction in play: the sub-CPU's message drops port 3, IRQ 320's PER_SCPU callback starts
// the poll, the reply is dispatched natively to the 0x08 handler, which gives bit 0 to the group-4 producer as the
// switch 0x0400. First the message 0x08 {0} (the idle state: the producer called, nothing decoded), then PC13 high,
// which the sub-CPU reports as 0x08 {1}: UI_IN takes the switch to its other state and passes the code on; the
// application then filters it by module 9's state (0x50abb01d), where S-TAKEOVER's scope ends the session (X)
function inboundSession(ok, s, MODEL, G4_SET, G4_IMAGE) {
  const lab = s.lab, dev = lab.scpu_dev, calls = [];
  lab.observe(G4_SET, (l, r) => calls.push([r.d0 & 0xFFFF, r.d1 & 0xFFFF]), 'test-g4set');
  const g4 = () => bytesHex(lab.sim.read(G4_IMAGE, 2)), img0 = g4(), d0 = lab.uiin_decoded.length, e0 = lab.kernel.errors.length;
  const m0 = dev.post(0x08, [0]);
  s.settle('the sub-CPU\'s 0x08 {0}');
  const own = () => lab.kernel.errors.slice(e0).filter(([c]) => (c >>> 16) === 0x1900).map(([c]) => '0x' + c.toString(16));
  ok(m0.fate === 'sent' && dev.frames.at(-1).cmd === '0x8f' && dev.frames.at(-1).reply === '04080000' && JSON.stringify(calls) === '[[1024,0]]'
    && g4() === img0 && lab.uiin_decoded.length === d0 && !own().length && dev.out.message === 1,
  `${MODEL}: 0x08 {0} polled natively (${dev.frames.at(-1).reply}), its handler called the producer with ${JSON.stringify(calls)}, group 4 ${g4()} kept, nothing decoded, no errlog`);
  let stop = null;
  try { dev.port('PC13', 1); s.settle('PC13 high'); } catch (e) { stop = e; }
  const decoded = lab.uiin_decoded.slice(d0).map(([, c]) => c & 0xFFFF);
  ok(dev.frames.at(-1).reply === '04080100' && JSON.stringify(calls.at(-1)) === '[1024,1]' && g4() !== img0 && decoded.includes(0x0400),
    `${MODEL}: PC13 high: the report 0x08 {1} (${dev.frames.at(-1).reply}), the producer called with ${JSON.stringify(calls.at(-1))}, group 4 ${img0} -> ${g4()}, UI_IN decoded ${JSON.stringify(decoded.map((c) => c.toString(16)))}`);
  // the first module-9 reader the switch's code reaches: the application's code filter 0x50abb01d under camapp 1, the
  // components' 0x50d78459 under control camapp 3 (E143's default), which only S-USBCABLE's steps let through
  // (play.mjs USB_CMP_MODULE9_READERS; this raw PC13 change is not one of them)
  const reader = s.camapp?.native_tra ? '0x50d78459' : '0x50abb01d';
  ok(stop === null || new RegExp(`S-TAKEOVER scope: module 9 state read from .*${reader}`).test(stop.message.split('\n')[0]),
    `${MODEL}: the application's reaction ends at S-TAKEOVER's scope (at ${reader}) or runs: ${stop?.message.split('\n')[0] ?? 'ran'}`);
}

// E147's SCPU block read from its .BIN (fw/, else $OM_FW_DIR): the block at 0x0e520000 loads at
// 0x08000000, its sha256 is MODELS' scpu_lle's (SCPU_IMAGES' E147 entry), its command table gives 0x11 the
// handler 0x8014349 (E143's 0x80150a5 at the same index, 0x80049c0) and the task table the battery task 0x80185b1
// (0x8005698, its stack 0x200052c0; E143's 0x8019a2d), and the battery task's queue is 59 (`movs r0, #0x3b` at
// 0x80185e2; E143's 60); the 0x14's path (docs/hle-gaps/4.7.md 4.7.53): its handler in the command table, message 11's
// row of the power manager's dispatch (the tbb table 0x80254c8, its branch 0x80254f4), the manager's object in message
// 11's literal, and the function a changed inserted byte calls, `bx lr`
async function scpuBlockE147(ok) {
  const fs = await import('node:fs'), path = await import('node:path');
  const { binPin } = await import('../host/blobs.mjs');
  const { walkBytes, decodeBlock } = await import('../src/fw/olyfw.mjs');
  const { createHash } = await import('node:crypto');
  const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
  const repo = path.resolve(new URL('../../', import.meta.url).pathname), m = MODELS.E147, pin = binPin(m);
  const file = [pin && path.join(repo, pin.rel), process.env.OM_FW_DIR && path.resolve(repo, process.env.OM_FW_DIR, m.bin)].find((f) => f && fs.existsSync(f));
  ok(file, `E147: its .BIN (${m.bin}) in fw/ or $OM_FW_DIR, which its SCPU block is read from`);
  if (!file) return;
  const all = new Uint8Array(fs.readFileSync(file)), b = walkBytes(all).blocks.find((x) => x.off === 0x0e520000);
  const data = b && decodeBlock(all.subarray(b.off, b.off + 64 + b.len), b).data;
  const w = (a) => new DataView(data.buffer, data.byteOffset).getUint32(a - 0x08000000, true);
  const sha = data && createHash('sha256').update(data).digest('hex');
  ok(b?.load === 0x08000000 && sha === m.scpu_lle.sha256 && SCPU_IMAGES.get(sha)?.body === 'E147', `E147: the SCPU block at 0x0e520000 (load ${b && h8(b.load)}), sha256 ${sha}`);
  if (!data) return;
  const { battery: e, sources: p } = SCPU_IMAGES.get(m.scpu_lle.sha256);
  ok(w(0x800499c) === e.handler && w(0x8005698) === e.task && w(0x80056a0) === 0x200052c0 && data[0x185e2] === 0x3b && data[0x185e3] === 0x20,
    `E147: 0x11's handler ${h8(w(0x800499c))}, the battery task ${h8(w(0x8005698))} (stack ${h8(w(0x80056a0))}), its queue ${data[0x185e2]}`);
  const h = (a) => data[a - 0x08000000] | data[a - 0x08000000 + 1] << 8;
  // a 16-bit `b` at a: its target; message 11's case of the tbb: its branch
  const b16 = (a) => ((h(a) & 0xf800) === 0xe000 ? a + 4 + ((h(a) & 0x7ff) << 21 >> 20) : null);
  const row = 0x80254c8 + 2 * data[0x254c8 + 11 - 1];
  ok(w(0x80049a8) === p.handler && row === 0x80254f4 && b16(row) === p.message && w(0x8025e48) === p.slots && p.pbh === null && h(0x8025e50) === 0x4770,
    `E147: 0x14's handler ${h8(w(0x80049a8))}, message 11's branch ${h8(row)} to ${h8(b16(row) ?? 0)}, the manager's object ${h8(w(0x8025e48))}, 0x8025e50 ${h(0x8025e50).toString(16)} (bx lr)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = scpuUnits();
  console.log(`SCPU clock, ports, link pins and S-SCPUDEV: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  let n = r.bad.length;
  if (process.argv.includes('--session')) {
    const t = await scpuSession();
    console.log(`the sub-CPU link in play: ${t.checks - t.bad.length}/${t.checks}`);
    t.bad.forEach((x) => console.log('  ', x));
    n += t.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
