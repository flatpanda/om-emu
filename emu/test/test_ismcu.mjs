// The body IS controller's link (docs/hle-gaps/4.7.md 4.7.61): the MN's six GIO pins (src/dev/ispins.mjs), the
// controller on PER_SIO's channel (S-ISMCU, src/lab/ismcu.mjs) and the BC driver's start on them (H-ISINIT, H-ISTASK):
//   isPinsUnits    (no firmware) the pins' reset levels (CS 1, RST 0: the GIO default table's), an output read back in
//                  bits 0 and 4, mosi's level only while its configuration makes it an output, the outputs told to the
//                  far end once a change; the group's interrupt: IRQ 131 with a type-0 and a type-1 enable of RDY and
//                  RQ, each alone and both at once, a status write that does not clear a held level; refused: a store
//                  to an input, a direction change of RDY and CS, a bit outside the group, mosi read as the SIO's
//   isMcuUnits     (no firmware) a scripted MN on the lines, as the driver makes a transaction: a command of one
//                  chunk, one of 37 bytes (15, then 22) with RDY's rises and falls, a 30-byte reply, a command answered
//                  through RQ and a0, byte by byte, the words written by 82 read back by 83, and the steps of 27 in the
//                  next reply and in 83's (A-ISMCU-2; its control reports none). Refused by name: an
//                  opcode the table does not have, a wrong length, CS high in the middle, a transfer in the reset, the
//                  reset released with mosi low, an a0 with no answer
//   isMcuOptics    (S-ISMCU and the native lens) the focal length and the magnification the body sends of the lens's
//                  reply c2 f3, by the lens's own place, and the same two in the picture's maker note (4.7.73); the
//                  control lens-noopt: a lens that answers zeros
//   isMcuShapes    (the firmware's bytes, the process's model) isMcuCode's places and the driver's own completion
//                  tables (rawDone); with one byte of a form changed refused
//   isMcuSession   (a play session with is_mcu native on the process's model) BC_MAIN in state 1 with the link ready,
//                  no error byte and no errlog, the link's six commands on the wire byte by byte, the pins' order.
//                  Control: a controller that never raises RDY (the mutant ismcu-ready-low): the handshake's 0x8284
//                  logged, the error byte and the disable word set, no transfer
//   isMcuShots     (the same session, OM_EMU_MODEL's E143, E146 or E147) BC_EXEC native: the start's command 0 takes
//                  BC_MAIN to state 3 (the detection on, the stage set-up answered through a0, SetMode {5, 0xfe}), S1's
//                  21 to state 6 (30, 40, StartCorr), the lever's off ends in state 0 with RST low. Three shots: BC's 7, 8, 10
//                  and 23 natively, the still correction (12, 24, 0a, 25 through a0, the words by 83) on the wire. The
//                  control: the mutant no-lensevent, without the lens event BC's command 7 waits for: no picture
//   node emu/test/test_ismcu.mjs [pins|units|shapes|session|shots]
import { fileURLToPath } from 'node:url';
import { openVolume } from '../refs/volume.mjs';
import { isRecord, readIsRecord } from '../refs/isnote.mjs';
import { BUS } from '../src/core/mem.mjs';
import { createMachine } from '../src/machine.mjs';
import { BOARD, boardKnows } from '../src/fw/board.mjs';
import { bytesHex } from '../src/util/bytes.mjs';
import { IsMcu, isMcuCode } from '../src/lab/ismcu.mjs';
import { rawDone } from '../src/lab/sio.mjs';
import { partNamed } from './testrun.mjs';

function checker() {
  const r = { checks: 0, bad: [] };
  const ok = (cond, what) => { r.checks++; if (!cond) r.bad.push(what); };
  return { r, ok };
}
const refused = (fn) => { try { fn(); } catch (e) { return e === BUS ? 'BUS' : e.message; } return null; };

export function isPinsUnits() {
  const { r, ok } = checker();
  if (!boardKnows('is_link')) { ok(/no is_link/.test(refused(() => createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, isPins: true })) ?? ''), 'a board without the pins refuses isPins'); return r; }
  const none = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  ok(none.devices.ispins === undefined, 'no pins without the option');
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0, isPins: true }), pins = m.devices.ispins, { intc } = m.devices, L = BOARD.is_link;
  const rd = (name, off = 0) => pins.wordRead(name, off, 4, false), wr = (name, v, off = 0) => pins.wordWrite(name, off, v, 4, false);
  const irq = () => intc.line[L.irq], en = (v) => pins.irqWrite('enable', v, 4, false), ack = (v) => pins.irqWrite('status', v, 4, false), st = () => pins.irqRead('status', 4, false);
  const outs = [];
  pins.connect({ output: (n, v) => outs.push(`${n}${v}`) });
  ok(rd('select') === 0x11 && rd('reset') === 0 && rd('ready') === 0 && rd('request') === 0 && rd('miso') === 0, `the levels at reset: CS ${rd('select')}, RST ${rd('reset')}, RDY ${rd('ready')}`);
  wr('select', 0); wr('reset', 1); wr('reset', 1);
  ok(outs.join(' ') === 'select0 reset1' && rd('select') === 0 && rd('reset') === 0x11, `the outputs once a change: ${outs}`);
  wr('mosi', 1);
  const sio = refused(() => rd('mosi'));
  wr('mosi', L.pins.mosi.config | 0x1000, 4);
  const asOut = rd('mosi');
  ok(sio === 'BUS' && asOut === 0x11 && outs.join(' ') === 'select0 reset1 mosi1', `mosi: the SIO's level unknown (${sio}), an output's 0x${asOut.toString(16)}: ${outs}`);
  // the group: each input's two types on the one IRQ
  const [rdy0, rdy1] = L.pins.ready.bits, [rq0, rq1] = L.pins.request.bits;
  ok(irq() === 0 && (st() & (rdy0 | rdy1)) === rdy1, `RDY low: status 0x${st().toString(16)}, the IRQ ${irq()}`);
  en(rdy1);
  ok(irq() === 1, 'type 1 of a low RDY raises IRQ 131');
  ack(rdy1);
  ok(irq() === 1 && (st() & rdy1), 'a write does not clear a level still held');
  pins.setInput('ready', 1);
  ack(rdy1);
  ok(irq() === 0, 'RDY high and acknowledged: the IRQ low');
  en(rdy1 | rq0);
  ok(irq() === 0, 'RQ low: its type 0 does not raise it');
  pins.setInput('request', 1);
  ok(irq() === 1 && rd('request') === 0x10, 'RQ high raises the same IRQ');
  pins.setInput('request', 0); ack(rq0);
  ok(irq() === 0, 'and drops it');
  en(rdy0 | rq1);
  pins.setInput('ready', 0); ack(rdy0);
  ok(irq() === 1, 'RQ\'s type 1 holds it with RDY\'s gone');
  en(0);
  ok(irq() === 0 && pins.log.map(([n, v]) => n + v).join(' ') === 'select0 reset1 mosi1 ready1 request1 request0 ready0', `the log ${pins.log.join(' ')}`);
  const out = L.pins.ready.config | 0x1000, bad = [() => wr('ready', 1), () => wr('ready', out, 4), () => wr('select', L.pins.select.config & ~0x1000, 4), () => wr('reset', 2), () => en(1), () => pins.wordRead('ready', 0, 2, false)].map(refused);
  ok(bad.every((x) => x === 'BUS'), `refused: ${bad}`);
  ok(/no input/.test(refused(() => pins.setInput('select', 1)) ?? ''), 'the far end sets inputs alone');
  return r;
}

// The six lines without the machine: what S-ISMCU needs of src/dev/ispins.mjs
function lines() {
  const p = { level: { miso: 0, mosi: 1, ready: 0, select: 1, request: 0, reset: 0 }, out: true, log: [], far: null,
    isOutput: () => p.out, connect: (far) => { p.far = far; },
    setInput: (n, v) => { if (p.level[n] !== v) { p.level[n] = v; p.log.push(n + v); } },
    set: (n, v) => { p.level[n] = v; p.far.output(n, v); } };
  return p;
}
const seq = (n, from = 1) => Uint8Array.from({ length: n }, (_, i) => (from + i) & 0xFF);

export function isMcuUnits() {
  const { r, ok } = checker();
  const boot = () => { const p = lines(), c = new IsMcu(p); p.set('reset', 1); while (c.step()); p.log.length = 0; return { p, c }; };
  // a transaction as the driver makes it: RDY high, the first chunk, CS low, RDY low; each later chunk and RDY high,
  // low; the reply in one read; CS high
  const run = ({ p, c }, command, n = 0) => {
    const until = (v) => { while (p.level.ready !== v) if (!c.step()) throw new Error(`RDY stays ${p.level.ready}`); };
    const wire = [];
    until(1);
    const go = (tx) => { const rx = c.exchange(tx); wire.push(`${bytesHex(tx)}|${bytesHex(rx)}`); return rx; };
    p.set('select', 0);
    go(Uint8Array.of(command.length, ...command.subarray(0, 15)));
    until(0);
    for (let at = 15; at < command.length; at += 255) { go(command.subarray(at, at + 255)); until(1); until(0); }
    const rx = n ? go(new Uint8Array(n + 1)) : null;
    p.set('select', 1);
    while (c.step());
    return { rx, wire };
  };
  {
    const p = lines(), c = new IsMcu(p);
    ok(!c.step() && p.level.ready === 0, 'in the reset: nothing');
    p.set('reset', 1);
    ok(p.level.miso === 1 && p.level.ready === 0 && c.step() && p.level.ready === 1 && !c.step(), `the release: miso's strap high, then RDY: ${p.log}`);
    p.set('reset', 0);
    ok(p.level.ready === 0, 'the reset drops RDY');
  }
  {
    const t = boot(), a = run(t, Uint8Array.of(0x12, 5, 0xfe));
    ok(a.wire.join() === '031205fe|00000000' && t.p.log.join(' ') === 'ready0 ready1' && t.c.mode.join() === '5,254', `SetMode in one chunk: ${a.wire}; ${t.p.log.join(' ')}`);
  }
  {
    const t = boot(), words = Uint8Array.of(0x82, ...Array.from({ length: 12 }, (_, i) => [0x20 + i, i, 0x40 + i]).flat());
    const w = run(t, words);
    ok(words.length === 37 && w.wire.length === 2 && w.wire[0] === `25${bytesHex(words.subarray(0, 15))}|${'00'.repeat(16)}` && w.wire[1] === `${bytesHex(words.subarray(15))}|${'00'.repeat(22)}`
      && t.p.log.join(' ') === 'ready0 ready1 ready0 ready1', `37 bytes in two chunks: ${w.wire}; ${t.p.log.join(' ')}`);
    const back = run(t, Uint8Array.of(0x83, 0x2b, 0x20, 0x3a), 6);
    ok(bytesHex(back.rx) === '060b4b00400000', `83 reads two of them back, 0x3a 0: ${bytesHex(back.rx)}`);
    ok(bytesHex(run(t, Uint8Array.of(0x81, 0x20), 2).rx) === '020000', 'and 81 reads another set');
  }
  {
    // the handheld High Res Shot's moves (A-ISMCU-2): each reply to 27, and 83 after the last frame, holds the step
    // that led to the frame just taken; the control: a controller that reports none, and the order a frame early
    const START = Uint8Array.of(0x24, 3, 0x1f, 0, 0, 0, 0, 0x80, 0x80, 0, 0), s16 = (b, at) => (b[at] | b[at + 1] << 8) << 16 >> 16;
    const moves = (t) => {
      const step = (x, y) => { const { rx } = run(t, Uint8Array.of(0x27, x & 0xFF, y & 0xFF), 40); return [s16(rx, 37), s16(rx, 39), rx.subarray(1, 37).some(Boolean)].join(); };
      run(t, START);
      const r = [step(10, 0), step(-5, 10)], last = run(t, Uint8Array.of(0x83, 72, 73, 74, 81, 82), 10).rx;
      return [...r, `${s16(last, 7)},${s16(last, 9)},${last.subarray(1, 7).some(Boolean)}`].join(' ');
    };
    const t = boot(), got = moves(t), again = moves(t), want = '0,0,false 10,0,false -5,10,false';
    ok(got === want && again === want, `27 with (10, 0) and (-5, 10), then 83: ${got}; after another start: ${again}`);
    const p = lines(), c = new IsMcu(p, { noStep: true });
    p.set('reset', 1); while (c.step());
    ok(moves({ p, c }) === '0,0,false 0,0,false 0,0,false', `control: a controller that reports no step: ${moves({ p, c })}`);
    run(t, Uint8Array.of(0x82, 81, 7, 0));
    ok(bytesHex(run(t, Uint8Array.of(0x83, 81, 82), 4).rx) === '0407000a00', 'a word the MN wrote with 82 stays the MN\'s');
  }
  {
    const t = boot(), s = run(t, Uint8Array.of(0x25), 30), log = t.p.log.join(' '), a = run(t, Uint8Array.of(0xa0), 2);
    ok(s.wire.join() === `0125|0000,${'00'.repeat(31)}|1e${'00'.repeat(30)}` && log === 'ready0 ready1 request1', `StopCorr's 30 bytes, then RQ: ${s.wire}; ${log}`);
    ok(a.wire.join() === '01a0|0000,000000|022500' && t.p.level.request === 0, `a0 takes {25, 0} and RQ falls: ${a.wire}`);
    const again = refused(() => run(t, Uint8Array.of(0xa0), 2));
    ok(/a0 with no answer waiting/.test(again ?? ''), `a second a0: ${again}`);
  }
  {
    const t = boot(), p = lines(), c = new IsMcu(p, { statusRx: 9 });
    p.set('reset', 1); while (c.step());
    ok(run(t, Uint8Array.of(0x0a), 3).rx.length === 4 && run({ p, c }, Uint8Array.of(0x0a), 9).rx[0] === 9, '0a answers the body\'s 3 or 9 bytes');
  }
  {
    // pieces of a chunk, as the driver splits a transfer at the controller's FIFO
    const t = boot(), words = Uint8Array.of(0x80, ...seq(21)), first = Uint8Array.of(22, ...words.subarray(0, 15));
    t.p.set('select', 0);
    t.c.exchange(first.subarray(0, 8));
    const mid = t.c.step();
    t.c.exchange(first.subarray(8));
    ok(!mid && t.c.step() && t.p.level.ready === 0, 'RDY falls only when the whole first chunk has come');
  }
  const x = (what, re, fn) => { const e = refused(fn); ok(re.test(e ?? ''), `${what}: ${e}`); };
  x('an unknown opcode', /opcode 5a .*not modelled/, () => run(boot(), Uint8Array.of(0x5a, 1)));
  x('a wrong length', /opcode 12 SetMode with 2 bytes/, () => run(boot(), Uint8Array.of(0x12, 5)));
  x('CS high in a reply', /in the middle of the reply to 25/, () => run(boot(), Uint8Array.of(0x25)));
  x('CS high in a command', /in the middle of a command/, () => { const t = boot(); t.p.set('select', 0); t.c.exchange(Uint8Array.of(3, 0x12)); t.p.set('select', 1); });
  x('a transfer with CS high', /with CS high/, () => boot().c.exchange(Uint8Array.of(1, 0x10)));
  x('a transfer in the reset', /in reset/, () => new IsMcu(lines()).exchange(Uint8Array.of(1, 0x10)));
  x('the loader', /mosi low/, () => { const p = lines(); new IsMcu(p); p.level.mosi = 0; p.set('reset', 1); });
  return r;
}

// {init, main, handshake, link_up, channel, state}: E143's by hand from the disassembly; E146's and E147's init,
// handshake and link_up as the port's map of the code gives them, their other places as the rule found them
const PLACES = {
  E143: { init: 0x5013E4BD, main: 0x5013E603, handshake: 0x50141BD5, link_up: 0x50140EE7, channel: 15, state: 0x62987A7A, damage: 0x62985FF9, pin_vars: [0x629873FC, 0x62987400], status_rx: 3, raw: [0xA32C9658, 0xA32C9684] },
  E146: { init: 0x5013EFB5, main: 0x5013F200, handshake: 0x50145480, link_up: 0x501421F2, channel: 15, state: 0x629B251A, damage: 0x629AF675, pin_vars: [0x629B1E9C, 0x629B1EA0], status_rx: 3 },
  E147: { init: 0x50148DD3, main: 0x5014901C, handshake: 0x5014C833, link_up: 0x5014BB30, channel: 14, state: 0x629B0F62, damage: 0x629AF249, pin_vars: [0x629B08E4, 0x629B08E8], status_rx: 9 },
};
export async function isMcuShapes() {
  const { r, ok } = checker();
  const { MODEL, fact } = await import('../src/fw/model.mjs');
  const { SIO_E143 } = await import('../src/fw/facts-const.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { IMAGE_BASE } = await import('../src/fw/model.mjs');
  const want = PLACES[MODEL];
  if (!want) return r;
  const image = loadImage(), pins = BOARD.is_link.pins, c = isMcuCode(image, pins), hex = (v) => JSON.stringify(v, (k, n) => (typeof n === 'number' ? n.toString(16) : n));
  const { raw, ...places } = want;
  ok(Object.entries(places).every(([k, v]) => hex(c[k]) === hex(v)) && c.ready === c.state - 6 && c.disable === c.state - 4 && c.off === c.damage - 1, `${MODEL}: ${hex(c)}, want ${hex(places)}`);
  const f = fact('sio', SIO_E143), t = rawDone(image, f.done);
  ok(t[1] - t[0] === f.done[1] - f.done[0] && f.done[0] - t[0] === 0x58 && (!raw || hex(t) === hex(raw)), `${MODEL}: the driver's own completion tables ${hex(t)}, the IIC layer's ${hex(f.done)}`);
  // the control: BC_MAIN's `mov 2,d0` a 3
  const broken = new Uint8Array(image);
  broken[runtime(want.main) - IMAGE_BASE + 6] ^= 1;
  ok(/0 of BC_MAIN/.test(refused(() => isMcuCode(broken, pins)) ?? ''), `${MODEL} control: ${refused(() => isMcuCode(broken, pins))}`);
  return r;
}

async function open(mutant = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, is_mcu: 'native' };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
  pl.open_session();
  return pl;
}

const errors = (s) => s.lab.kernel.errors.filter(([c]) => c >>> 24 === 0x2D);
export async function isMcuSession() {
  const { r, ok } = checker();
  const { MODEL } = await import('../src/fw/model.mjs');
  const { isErrors } = await import('../src/lab/ismcu.mjs');
  let pl = await open();
  try {
    const s = pl.session, m = s.is_mcu, w = m?.words(), used = pl.stand_ins_in_use(), pins = s.lab.sim.m.devices.ispins;
    ok(w && w.state >= 1 && w.ready === 1 && w.damage === 0 && w.disable === 0 && !isErrors(errors(s)).length, `${MODEL}: BC_MAIN's start: ${JSON.stringify(w)}, errlog ${isErrors(errors(s))}`);
    const start = m.mcu.log.slice(0, 4).map((x) => `${x.command}>${x.reply ?? ''}`), adjust = m.mcu.log[2]?.command ?? '';
    ok(start[0] === `0200>${'00'.repeat(8)}` && start[1] === 'f6>00' && (MODEL === 'E147' ? /^8092....93....$/ : /^8092....93....94....$/).test(adjust) && start[3] === '0807>', `${MODEL}: the link set-up on the wire: ${start}`);
    const wire = s.sio.transfers.filter((t) => t.channel === m.code.channel).slice(0, 7).map((t) => `${t.tx}|${t.rx}`);
    ok(wire[0] === '020200|000000' && wire[1] === `${'00'.repeat(9)}|08${'00'.repeat(8)}`, `${MODEL}: command 2's two transfers: ${wire.slice(0, 2)}`);
    const log = pins.log.map(([n, v]) => n + v), at = (x) => log.indexOf(x);
    ok(at('mosi1') >= 0 && at('mosi1') < at('reset1') && at('reset1') < at('ready1') && at('ready1') < at('select0') && at('select0') < at('ready0') && at('ready0') < at('select1'),
      `${MODEL}: the lines' order: ${log.slice(0, 10).join(' ')}`);
    ok(['S-ISMCU', 'H-ISINIT', 'H-ISTASK', 'A-ISMCU-1'].every((x) => used.includes(x)) && used.includes('S-SIOIIC') === (s.sio.devices.size > 1), `${MODEL}: in use ${used.filter((x) => /IS|SIO/.test(x))}`);
  } finally { pl.close_session(); }
  pl = await open('ismcu-ready-low');
  try {
    const s = pl.session, m = s.is_mcu, w = m.words(), first = errors(s)[0], sent = s.sio.transfers.filter((t) => t.channel === m.code.channel);
    ok(w.damage === 1 && w.disable === 1 && w.ready === 0 && !sent.length && first?.[0] === 0x2D000001 && first[1] === 1 && first[2][2] === 0x8284,
      `${MODEL} control, RDY held low: ${JSON.stringify(w)}, errlog ${errors(s).map(([c, k, a]) => `${c.toString(16)} ${k} ${a.map((x) => x.toString(16))}`)}, ${sent.length} transfers`);
    ok(m.mcu.resets >= 4 && s.lab.sim.m.devices.ispins.log.some(([n, v]) => n === 'mosi' && v === 0), `${MODEL} control: ${m.mcu.resets} resets, mosi's strap 0 tried`);
  } finally { pl.close_session(); }
  return r;
}

// a session's inputs, as test_isfault.mjs makes them
function hands(pl) {
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, action, ms) => { s.key(k, action); ca.pump(); idle(ms); };
  return { idle, s1: () => key('s1', 'down', 600), shot: () => { key('s2', 'down', 700); key('s2', 'up', 0); key('s1', 'up', 3000); return ca.images.length; } };
}
export async function isMcuShots() {
  const { r, ok } = checker();
  const { MODEL } = await import('../src/fw/model.mjs');
  const { isErrors } = await import('../src/lab/ismcu.mjs');
  const say = JSON.stringify;
  let pl = await open();
  try {
    const s = pl.session, m = s.is_mcu, take = s.camapp.take, hand = hands(pl);
    let n = 0;
    const wire = () => { const w = m.mcu.log.slice(n).map((x) => x.command); n = m.mcu.log.length; return w.join(' '); };
    const start = wire(), asked = take.requests.filter((q) => q.name === 'BC_EXEC').map((q) => `${q.command}:${q.answer}`);
    ok(m.words().state === 3 && start.endsWith('10 20 a0 1205fe') && asked[0] === '0:native', `${MODEL}: the start's command 0: ${say(m.words())}, ${start}, ${asked}`);
    hand.idle(1500);
    hand.s1();
    const s1 = wire();
    ok(m.words().state === 6 && /^30 40[0-9a-f]{72} 24[0-9a-f]{20}$/.test(s1), `${MODEL}: S1: ${say(m.words())}, ${s1}`);
    const e0 = errors(s).length;
    for (let i = 1; i <= 3; i++) {
      if (i > 1) { hand.s1(); wire(); }
      const from = take.bc_native.length, pictures = hand.shot(), shot = wire(), api = take.bc_native.slice(from).map((c) => c.command).join(), w = m.words();
      ok(pictures === i && api === '7,8,10,23' && !take.bc_answers.length, `${MODEL}: shot ${i}: ${pictures} pictures, BC's own ${api}, S-TAKEBC's ${take.bc_answers.map((a) => a.command)}`);
      // the still correction's end (20, a0) and the exposure's own end, BC's command 23 (12 05 fe), before the next
      // correction (24 03), each once. Their order is a race with the AF maker-note fill's copy, whose time is
      // A-IMGPRO-1's assumption: with its 1 ms 23 goes out first, with 50 us 20 does (X, E143); a camera's is not known
      ok(/^1201fe 2401[0-9a-f]{18} 0a 25 83.* a0 .*(?:20 a0 1205fe|1205fe 20 a0) 2403/.test(shot) && shot.split('1205fe').length === 2, `${MODEL}: shot ${i} on the wire: ${shot}`);
      ok(w.state === 3 && w.damage === 0 && w.disable === 0 && !isErrors(errors(s).slice(e0)).length, `${MODEL}: after shot ${i} ${say(w)}, errlog ${isErrors(errors(s).slice(e0))}`);
    }
    pl.power('off');
    const off = wire(), end = m.words();
    ok(end.state === 0 && m.mcu.pins.level.reset === 0 && end.damage === 0 && off.endsWith('0800'), `${MODEL}: the lever's off: ${say(end)}, RST ${m.mcu.pins.level.reset}, ${off}`);
  } finally { if (pl.session) pl.close_session(); }
  if (MODEL !== 'E143') return r;
  pl = await open('no-lensevent');
  try {
    const hand = hands(pl);
    hand.idle(1500);
    hand.s1();
    const n = pl.session.is_mcu.mcu.log.length, pictures = hand.shot(), after = pl.session.is_mcu.mcu.log.slice(n).map((x) => x.command);
    ok(pictures === 0 && !after.length && pl.session.camapp.take.bc_native[0]?.command === 7, `${MODEL} control, no lens event for BC's command 7: ${pictures} pictures, ${after}`);
  } finally { if (pl.session) pl.close_session(); }
  return r;
}

// What the body gives the controller of the lens (A-LENSMCU-5; docs/hle-gaps/4.7.md 4.7.73): StartCorr's opt_param and
// image_mag, computed natively from the lens's reply c2 f3, are 32 f (1 + b) and 2048 b of the focus group's own place,
// at two focal lengths, near and at infinity, and `40` has them too; the control, the mutant lens-noopt: a lens that
// answers zeros has the focal length 0
export async function isMcuOptics() {
  const { r, ok } = checker();
  const { MODEL } = await import('../src/fw/model.mjs');
  // E146 and E147 take a figure of a table of their own off the focal length for the 12-40 (E146 0x5013ce57): here the
  // formula's own result, where they give it to that function
  const RAW = { E146: 0x5013DC63, E147: 0x50147AE6 }[MODEL];
  const u16 = (hex, at) => parseInt(hex.substr(2 * at + 2, 2) + hex.substr(2 * at, 2), 16);
  for (const mutant of [null, 'lens-noopt']) {
    const pl = await open(mutant);
    try {
      const s = pl.session, log = s.is_mcu.mcu.log, hand = hands(pl), lens = s.lens.mcu;
      let raw = null;
      if (RAW) s.lab.observe(RAW, (l, x) => { raw = x.d0 & 0xFFFF; }, 'test: the formula\'s opt_param');
      const scene = (change) => { pl.run_input({ type: 'scene', change }); s.camapp.expose(); hand.idle(1000); };
      const half = () => { const n = log.length; hand.s1(); s.key('s1', 'up'); s.camapp.pump(); hand.idle(2500); return log.slice(n).map((x) => x.command); };
      hand.idle(1500);
      scene({ liveview: true, preset: 'chart' });
      for (const [f, far] of mutant ? [[25, false]] : [[25, false], [40, false], [40, true], [25, true]]) {
        scene({ focal_mm: f });
        if (far) lens.focusTo({ p1: 0, p2: 0 });                       // (a manual focus at infinity: the next poll has it)
        else half();                                                   // (the AF puts the lens on the chart)
        hand.idle(600);
        const at = lens.position, b = at * lens.um / 1000 / f, sent = half(), corr = sent.find((x) => x.startsWith('24')) ?? '', par = sent.find((x) => x.startsWith('40')) ?? '';
        const got = [u16(corr, 3), u16(corr, 5)], want = mutant ? [0, 0] : [32 * f * (1 + b), 2048 * b];
        const formula = [raw ?? got[0], got[1]];
        ok(far === (at === 0) && formula.every((v, k) => Math.abs(v - want[k]) <= 1) && (raw ? got[0] < raw && got[0] > 0.97 * raw : formula[0] === got[0]) && u16(par, 3) === got[0] && u16(par, 5) === got[1], `${MODEL}${mutant ? ` control, ${mutant}` : ''}: ${f} mm, the lens at ${at}: opt_param and image_mag ${got}, the formula's ${formula}, want ${want}; ${sent}`);
      }
      // a picture's own record of it, which the driver writes into the maker note (tag 0x1600; refs/isnote.mjs)
      hand.s1();
      const n = hand.shot(), still = log.findLast((x) => x.command.startsWith('2401')).command, file = s.camapp.images.at(-1)?.file?.path, vol = openVolume((lba, k) => s.storage.card.read(lba, k));
      const rec = isRecord(vol.data(vol.find(file.split('\\').slice(1).join('/')))), note = readIsRecord(rec.bytes, rec.model), of = (name) => note.fields.find(([k]) => k === name)[1];
      ok(n === 1 && note.kind === 'ordinary' && of('OPT_PARAM') === u16(still, 3) && of('OBJ_MAG') === u16(still, 5) && (of('OPT_PARAM') === 0) === (mutant !== null), `${MODEL}${mutant ? ` control, ${mutant}` : ''}: the file's record, version ${note.version}: OPT_PARAM ${of('OPT_PARAM')}, OBJ_MAG ${of('OBJ_MAG')}, the wire ${still}`);
    } finally { if (pl.session) pl.close_session(); }
  }
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const what = process.argv[2] ?? 'all', runs = { pins: isPinsUnits, units: isMcuUnits, shapes: isMcuShapes, session: isMcuSession, shots: isMcuShots, optics: isMcuOptics };
  partNamed(what, ['all', ...Object.keys(runs)]);
  let bad = 0;
  for (const [name, fn] of Object.entries(runs)) {
    if (what !== 'all' && what !== name) continue;
    const r = await fn();
    for (const b of r.bad) console.log(`  FAIL ${b}`);
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
