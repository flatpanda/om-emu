// UI_IN's GIO key pins (src/dev/gio.mjs, board gio_keys; src/lab/play.mjs H-GIOKEYS and the touch driver's reads;
// docs/hle-gaps/4.7.md 4.7.21, 4.7.26, 4.7.52), on E143, E146 and E147 (BODIES; bin/test.mjs runs E146 and E147 in their
// own processes):
//   gioKeysUnits    (firmware: the body's image, no session) the key init's table read from its bytes names its pins
//                   for group 1's bits (E143 and E146: 18, 47, 20, 48, 49, 108, 25, 131 for bits 0..7 and eight IO
//                   expander pins for bits 8..15; E147: thirteen GIO pins, its key count 13); the board's pins agree
//                   with the GIO driver's tables (each pin's word, its interrupt record's dedicated flag, IRQ, status
//                   and enable words and bits), and the driver's class-0 map on core 0 gives the board's pins (131 ->
//                   164 on E143 and E146, 87 -> 21 on E147; the list read where the map's code loads it); the touch
//                   INT's pin 110 (board tp_int) agrees with the same tables. Controls: a key init whose list load
//                   differs is refused,
//                   and one whose loops disagree on the key count
//   gioKeysSession  a play session's start: H-GIOKEYS in use, the key init run, the pins at the idle image's levels
//                   in group 1's old state, every pin armed with none pending and its IRQ attached at level 5; with
//                   the mutant no-uiininit no pin armed. A tap on the TFT gives HFW its PRESS (S-GPIO-TP not used).
//                   Evidence of the native path: pin 18 (OK) taken low and back high decodes OK's
//                   press 0x02000004 and release 0x02010004 through the pins' interrupt and UI_IN's own callback
//   gioTouchPins    the touch driver's reads of pins 48, 49 and 108 at the pins' own levels (4.7.52), a tap at each
//                   position the lab's monitor inputs give, the levels read back after each of the driver's four calls:
//                   at the start (1, 1, 0) PRESS inside the down sample's step and CLICK, S-GPIO-TP neither listed nor
//                   hooked; the monitor closed (49 at 0) the reports read and no gesture; open again as at the start;
//                   rotated (1, 1, 1) the PRESS held in the driver's queue past the lift, then PRESS and CLICK.
//                   Control: the mutant gpio-tp-ones (S-GPIO-TP's answers): listed, the pin 108 at 0 and read as 1, the
//                   start's PRESS held as when rotated
//   gioPressSession a play session's key inputs of group 1 through the pins (H-GIOKEYS' inputs, play.mjs gio_push):
//                   AF-ON (0x000b) down sets its pin low, makes no S-KEYBITS push, and UI_IN decodes and forwards
//                   EV_PRESS 0x0200000b (an EV name the application's tables give) once its callback has pushed; up,
//                   the pin high again and 0x0201000b; S2 down (s1 then s2) the same through pin 47; no S-KEYBITS push
//                   of the group at the start. On E143 and E146 with ioexp_task off (the default's: test_ioexp.mjs) an
//                   IO expander bit of group 1 (0x2005, bit 15) is S-KEYBITS' push of UI_IN's working image with no pin
//                   moved, and OK through its pin after it decodes OK's press alone (the working image holds the
//                   expander bit, so the callback's push does not undo it). Control: the mutant no-giopress, AF-ON is
//                   an S-KEYBITS push of group 1 with no pin moved (the path before)
//   gioGroupUnits   (firmware-free) the device's GIO groups: two pins of one group share one status and one enable
//                   word and one IRQ, the IRQ high while either pin's status & enable bit is set, a status write
//                   clearing only the bits whose level no longer holds, each pin's armed and pending bits its own;
//                   pins that disagree on the group's enable word or IRQ, a dedicated slot shared, overlapping bits
//                   and two groups on one IRQ are refused. Control: every body's board gio_keys (E143's and E146's eight
//                   pins, E147's thirteen)
//                   builds one group per pin, its regions named per pin as before
//   gioTouchIntUnits (firmware-free) the touch INT (board tp_int, pin 110; src/lab/play.mjs A-TPINT) in the device as
//                   the machine builds it with touchInt on E143, E146 and E147: the key pins and pin 110, which shares
//                   pin 108's group (one status and enable word, IRQ 132) and is high at reset; armed for its low
//                   level (the touch init's type 1) nothing is pending, low it raises IRQ 132 (pin 108's bits
//                   untouched), the disable drops the line, high again and the enable's status write clear its bit;
//                   on the E144 and E118 families (board tp_int by src/fw/facts.mjs touchIntPin, docs/hle-gaps/4.4.md
//                   4.4.7) the device as the machine builds it with no key pins: E144's pin 120 alone on its dedicated
//                   slot (IRQ 69, bits 1 and 2) taken low and released as above, E120's pin 30 in its group (IRQ 35)
//                   with config0, where a store to +0 keeps its bits but bit 4, which reads the level. Controls: E145's
//                   board (no touch panel) gives no tp_int, a pin 110 not given a level starts low, its type-1 bit
//                   held, and a store to +0 of a pin not given config0 is refused
//   node emu/test/test_giokeys.mjs [units|groups|touchint|session|touchpins|press]
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// E143's (D): the GIO driver's pin table, its slot table and interrupt records (the port's places of them on the
// other bodies, A()); per body (D, src/fw/models.mjs uiin_init and board): UI_IN's key init, its group 1's old state,
// its variant-0 pin table and pins (as the table names them), its count of IO expander pins, the class-0 map list
// (the +4 of the class-0 entry the map's `add entries,a3` names: E143's at 0x500029cb, E147's at +0x20), and the
// session's expectations: the pins [bit, table pin, pin, level] and group 1's old state after the init (X); pin 48
// (UI_IN's 0x2403, a monitor switch) at 1 since the monitor's normal start (A-MONPINS-2, docs/hle-gaps/4.7.md 4.7.24);
// the old state's byte 1 on E143 and E146 the IO expanders' pins as their drivers' RAM has them (H-IOEXPTASK: fe,
// 4.7.51, the two jacks' pins at 1, empty, 4.5.8; 00 with ioexp_task off)
const PIN_WORDS = 0x60025FF8, SLOTS = 0x60026788, RECORDS = 0x600268F4;
const BODIES = {
  E143: { init: 0x5014D62E, old: 0xA32DADAC, table: 0x602241D0, pins: [18, 47, 20, 48, 49, 108, 25, 131], expanders: 8, maps: 0x6034DEF4,
    levels: [1, 1, 1, 1, 1, 0, 1, 0], state: '5ffe' },
  E146: { init: 0x5015138F, old: 0xA32DADAC, table: 0x60238F0C, pins: [18, 47, 20, 48, 49, 108, 25, 131], expanders: 8, maps: 0x6034E048,
    levels: [1, 1, 1, 1, 1, 0, 1, 0], state: '5ffe' },
  E147: { init: 0x50159114, old: 0xA32DA084, table: 0x60240938, pins: [18, 20, 87, 25, 27, 28, 29, 47, 48, 49, 108, 31, 30], expanders: 0, maps: 0x60357DD0,
    levels: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1], state: 'ff1b' },
};
const OK_PIN = 18, OK_PRESS = 0x02000004, OK_RELEASE = 0x02010004, TAP = [300, 200];

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function gioKeysUnits() {
  const t = tester(), { ok } = t;
  const { MODEL_INFO, IMAGE_BASE, MODEL, A } = await import('../src/fw/model.mjs');
  const body = BODIES[MODEL];
  if (!body) return t;
  const { init: KEY_INIT, pins: KEY_PINS } = body;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { uiinKeyPins, uiin_layout } = await import('../src/lab/play.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const image = loadImage(), v = imageView(image, IMAGE_BASE, MODEL), keys = MODEL_INFO.uiin_init?.keys, groups = uiin_layout(image).groups;
  ok(keys?.[0] === KEY_INIT && !MODEL_INFO.uiin_init.left.includes(KEY_INIT), `the entry runs the key init: keys ${JSON.stringify(keys)}, left ${MODEL_INFO.uiin_init?.left}`);
  const k = uiinKeyPins(image, keys, groups);
  const gio = k.keys.filter(({ pin }) => !(pin >>> 24)), exp = k.keys.filter(({ pin }) => pin >>> 24);
  ok(k.group === 1 && k.old === body.old && k.table === body.table && k.count === KEY_PINS.length + body.expanders, `the key init's group ${k.group}, old state ${h8(k.old)}, table ${h8(k.table)}, ${k.count} keys`);
  ok(JSON.stringify(gio.map(({ bit, pin }) => [bit, pin])) === JSON.stringify(KEY_PINS.map((p, i) => [i, p])), `the GIO pins ${JSON.stringify(gio)}`);
  ok(exp.length === body.expanders && exp.every(({ bit, pin }) => bit >= 8 && [2, 3].includes(pin >>> 24)), `the expander pins ${JSON.stringify(exp.map(({ bit, pin }) => [bit, h8(pin)]))}`);
  // the board's pins against the driver's tables
  // (and the touch INT's pin 110, board tp_int, against the same tables)
  const pins = [...BOARD.gio_keys.pins, BOARD.tp_int], [pw, sl, rc] = [PIN_WORDS, SLOTS, RECORDS].map(A);
  for (const p of pins) {
    const slot = v.u16(sl + 2 * p.pin), rec = rc + 32 * slot, w = (o) => v.u32(rec + o);
    ok(v.u32(pw + 4 * p.pin) === p.word && w(0) === p.word && w(4) === (p.shared ? 0 : 1) && w(8) === p.irq && w(16) === p.status && w(20) === p.enable
      && w(24) === p.bits[0] && w(28) === p.bits[1], `pin ${p.pin}: board ${JSON.stringify(p)}; tables word ${h8(v.u32(pw + 4 * p.pin))}, record ${h8(rec)} ${[0, 4, 8, 12, 16, 20, 24, 28].map((o) => h8(w(o))).join(' ')}`);
  }
  // the class-0 map on core 0: list (maps)[0] {pairs, count}, maps the map's class-0 entry's +4
  // (the map's first `add imm32,a3`, fc d3: E143's and E146's at +0x1e, E147's at +0x20 after its 7-byte call of the
  // flash library's core-id getter)
  const mapAt = runtime(keys[2]), addAt = [0x1E, 0x20].find((o) => v.u8(mapAt + o) === 0xFC && v.u8(mapAt + o + 1) === 0xD3), cls = addAt === undefined ? null : v.u32(mapAt + addAt + 2);
  ok(cls !== null && v.u32(cls + 4) === body.maps, `the map ${h8(keys[2])}'s class-0 entry ${cls === null ? 'not found' : `${h8(cls)}, its list of cores ${h8(v.u32(cls + 4))}`}`);
  const list = v.u32(body.maps), n = v.u8(body.maps + 4), map = new Map();
  for (let i = 0; i < n; i++) map.set(v.u32(list + 8 * i), v.u32(list + 8 * i + 4));
  const phys = KEY_PINS.map((p) => map.get(p) ?? p);
  ok(JSON.stringify(phys) === JSON.stringify(BOARD.gio_keys.pins.map((p) => p.pin)), `the table's pins on core 0 ${JSON.stringify(phys)}, the board's ${JSON.stringify(BOARD.gio_keys.pins.map((p) => p.pin))}`);
  // control: a key init whose list load names another list is refused
  const bad = new Uint8Array(image), at = runtime(KEY_INIT) + 0x21 - IMAGE_BASE;
  bad[at] ^= 0x04;
  let e = null;
  try { uiinKeyPins(bad, keys, groups); } catch (x) { e = x; }
  ok(e !== null && /does not load its variant, the list/.test(e.message), `control: another list is refused: ${e?.message ?? 'read'}`);
  // control: a key init whose second loop counts other keys is refused
  const bad2 = new Uint8Array(image);
  bad2[runtime(KEY_INIT) + 0x81 - IMAGE_BASE] ^= 0x01;
  e = null;
  try { uiinKeyPins(bad2, keys, groups); } catch (x) { e = x; }
  ok(e !== null && /has no one key count in its three loops/.test(e.message), `control: loops that disagree on the count are refused: ${e?.message ?? 'read'}`);
  return t;
}

// the device's GIO groups on made-up pins (no firmware): A and B in one group, C dedicated
export async function gioGroupUnits() {
  const t = tester(), { ok } = t;
  const mem = await import('../src/core/mem.mjs');
  const { GioKeyPins } = await import('../src/dev/gio.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const fakeIntc = () => ({ driven: [], line: new Map(), drive(irq) { this.driven.push(irq); }, setLine(irq, v) { this.line.set(irq, v ? 1 : 0); } });
  const machine = { stderr: () => {} };
  const S = 0x9B883000, E = 0x9B883140, IRQ = 95;
  const A = { pin: 49, word: 0x9B880E40, status: S, enable: E, bits: [0x1, 0x2], irq: IRQ, shared: true };
  const B = { pin: 50, word: 0x9B880E80, status: S, enable: E, bits: [0x10000, 0x20000], irq: IRQ, shared: true };
  const C = { pin: 18, word: 0x9B880680, status: 0x9B882F8C, enable: 0x9B8830CC, bits: [0x1, 0x2], irq: 66, shared: false };
  mem.initMemory(64 << 20);
  const intc = fakeIntc(), gio = new GioKeyPins(machine, intc, { pins: [A, B, C] });
  const word = (a) => mem.findRegion(a).dev.read(a, 4, false), put = (a, v) => mem.findRegion(a).dev.write(a, v, 4, false);
  const [a, b] = [0, 1], line = () => intc.line.get(IRQ);
  ok(gio.groups.length === 2 && JSON.stringify([...gio.groupOf]) === '[0,0,1]' && JSON.stringify(intc.driven) === JSON.stringify([IRQ, 66]),
    `two groups, IRQs driven once each: groups ${gio.groups.length}, groupOf ${[...gio.groupOf]}, driven ${intc.driven}`);
  ok(mem.findRegion(S).name === 'om1.gio-key-pins-49-50-status' && mem.findRegion(E).name === 'om1.gio-key-pins-49-50-enable' && mem.findRegion(C.status).name === 'om1.gio-key-pin-18-status',
    `one status and one enable region for the group: ${mem.findRegion(S).name}, ${mem.findRegion(E).name}, ${mem.findRegion(C.status).name}`);
  // both pins low: each one's type-1 bit held in the one status word
  ok(word(S) === 0x20002 && word(E) === 0 && line() === 0, `both low: status ${h8(word(S))}, enable ${h8(word(E))}, line ${line()}`);
  put(E, 0x10001);                                              // arm each pin for its high level
  ok(line() === 0 && gio.pinArmed(a) && gio.pinArmed(b) && !gio.pinPending(a) && !gio.pinPending(b), `armed for high: line ${line()}`);
  gio.setLevel(A.pin, 1);
  ok(line() === 1 && gio.pinPending(a) && !gio.pinPending(b) && word(S) === 0x20003, `A high: line ${line()}, status ${h8(word(S))}, pending ${gio.pinPending(a)}/${gio.pinPending(b)}`);
  put(S, 0x1);                                                  // A's level still holds: its bit stays
  ok(line() === 1 && word(S) === 0x20003, `a status write while A holds high: status ${h8(word(S))}, line ${line()}`);
  put(E, 0x10000);                                              // A disarmed, B still armed
  ok(line() === 0 && !gio.pinArmed(a) && gio.pinArmed(b), `A disarmed: line ${line()}`);
  gio.setLevel(B.pin, 1);
  ok(line() === 1 && gio.pinPending(b) && !gio.pinPending(a) && gio.pinStatus(b) === 0x30000, `B high: line ${line()}, B's status ${h8(gio.pinStatus(b))}`);
  gio.setLevel(B.pin, 0);
  put(S, 0x10000);                                              // B's high bit no longer holds: cleared
  ok(line() === 0 && gio.pinStatus(b) === 0x20000 && gio.pinStatus(a) === 0x3, `B low again, its high bit cleared: status ${h8(word(S))}, line ${line()}`);
  ok(gio.getLevel(A.pin) === 1 && gio.getLevel(B.pin) === 0 && JSON.stringify(gio.log) === '[[49,1],[50,1],[50,0]]', `levels and the log ${JSON.stringify(gio.log)}`);
  // the dedicated pin's words still refuse the bits outside its two
  let e = null;
  try { put(C.enable, 0x4); } catch (x) { e = x; }
  ok(e === mem.BUS, `a dedicated slot's enable bit outside its pin's: ${e === mem.BUS ? 'bus error' : 'accepted'}`);
  // refusals
  for (const [pins, re, what] of [
    [[A, { ...B, irq: 96 }], /pin 50 in the group of status 0x9b883000: enable 0x9b883140 IRQ 96, the group's 0x9b883140 IRQ 95/, 'another IRQ in one group'],
    [[A, { ...B, enable: 0x9B883144 }], /pin 50 in the group of status 0x9b883000: enable 0x9b883144/, 'another enable word in one group'],
    [[{ ...A, shared: false }, B], /pin 50 .*: a dedicated slot shared with pin 49/, 'a dedicated slot shared'],
    [[A, { ...B, bits: [0x2, 0x4] }], /pin 50 .*: its bits 0x00000006 overlap the group's 0x00000003/, 'overlapping bits'],
    [[A, { ...C, irq: IRQ }], /the groups of status 0x9b883000 and 0x9b882f8c share IRQ 95/, 'two groups on one IRQ'],
    [[A, { ...A }], /a pin is given twice/, 'a pin given twice'],
  ]) {
    mem.initMemory(64 << 20);
    let err = null;
    try { new GioKeyPins(machine, fakeIntc(), { pins }); } catch (x) { err = x; }
    ok(err instanceof Error && re.test(err.message) && mem.findRegion(A.word) === null, `refused, ${what}: ${err?.message ?? 'accepted'}`);
  }
  // control: every body's board pins, one group each, named per pin as before the groups
  for (const [model, info] of Object.entries(MODELS)) {
    const cfg = info.board?.gio_keys;
    if (!cfg) continue;
    mem.initMemory(64 << 20);
    const g = new GioKeyPins(machine, fakeIntc(), cfg);
    ok(g.groups.length === cfg.pins.length && cfg.pins.every((p, i) => g.groupOf[i] === i && mem.findRegion(p.status).name === `om1.gio-key-pin-${p.pin}-status` && mem.findRegion(p.enable).name === `om1.gio-key-pin-${p.pin}-enable`),
      `${model}: ${cfg.pins.length} pins in ${g.groups.length} groups (${g.groups.map((G) => G.name).join(', ')})`);
  }
  mem.initMemory(64 << 20);
  return t;
}

// the touch INT, pin 110, in the device as src/machine.mjs builds it (no firmware)
export async function gioTouchIntUnits() {
  const t = tester(), { ok } = t;
  const mem = await import('../src/core/mem.mjs');
  const { GioKeyPins } = await import('../src/dev/gio.mjs');
  const { boardOf } = await import('../src/fw/board.mjs');
  const fakeIntc = () => ({ driven: [], line: new Map(), drive(irq) { this.driven.push(irq); }, setLine(irq, v) { this.line.set(irq, v ? 1 : 0); } });
  const machine = { stderr: () => {} };
  for (const model of ['E143', 'E146', 'E147']) {
    const board = boardOf(model), tp = board.tp_int, k108 = board.gio_keys.pins.find((p) => p.pin === 108);
    ok(tp.pin === 110 && tp.irq === 132 && k108 && tp.status === k108.status && tp.enable === k108.enable && tp.irq === k108.irq && !((tp.bits[0] | tp.bits[1]) & (k108.bits[0] | k108.bits[1])),
      `${model}: tp_int ${JSON.stringify(tp)} in pin 108's group (${JSON.stringify(k108)})`);
    mem.initMemory(64 << 20);
    const intc = fakeIntc(), gio = new GioKeyPins(machine, intc, { pins: [...board.gio_keys.pins, { ...tp, level: 1 }] });
    const i = gio.byPin.get(110), j = gio.byPin.get(108), word = (a) => mem.findRegion(a).dev.read(a, 4, false), put = (a, v) => mem.findRegion(a).dev.write(a, v, 4, false);
    const line = () => intc.line.get(132);
    ok(gio.groupOf[i] === gio.groupOf[j] && mem.findRegion(tp.status).name === 'om1.gio-key-pins-108-110-status' && gio.getLevel(110) === 1 && intc.driven.filter((x) => x === 132).length === 1,
      `${model}: pin 110 in the group of 108 (${mem.findRegion(tp.status).name}), level ${gio.getLevel(110)} at reset`);
    // the touch init's enable: the type-1 bit written to the status, then to the enable word (with 108's armed bit)
    const e108 = gio.pinEnable(j);
    put(tp.status, tp.bits[1]);
    put(tp.enable, word(tp.enable) | tp.bits[1]);
    ok(gio.pinArmed(i) && !gio.pinPending(i) && !line(), `${model}: armed for low with the INT high: status ${h8(word(tp.status))}, enable ${h8(word(tp.enable))}, line ${line()}`);
    gio.setLevel(110, 0);
    ok(gio.pinPending(i) && line() === 1 && gio.pinEnable(j) === e108 && !gio.pinPending(j), `${model}: the INT low raises IRQ 132: status ${h8(word(tp.status))}, line ${line()}`);
    put(tp.enable, word(tp.enable) & ~tp.bits[1]);              // the callback's disable
    ok(line() === 0 && !gio.pinArmed(i), `${model}: disabled, the line drops: line ${line()}`);
    gio.setLevel(110, 1);                                       // released at the report read
    put(tp.status, tp.bits[1]);
    put(tp.enable, word(tp.enable) | tp.bits[1]);              // the task's enable
    ok(gio.pinArmed(i) && !gio.pinPending(i) && line() === 0 && gio.pinStatus(i) === tp.bits[0], `${model}: released and enabled again, nothing pending: pin 110's status ${h8(gio.pinStatus(i))}, line ${line()}`);
  }
  // the E144 and E118 families: the INT's pin alone (no key pins), as src/machine.mjs builds it
  for (const [model, pin, irq, shared] of [['E144', 120, 69, false], ['E120', 30, 35, true]]) {
    const tp = boardOf(model).tp_int;
    ok(tp.pin === pin && tp.irq === irq && tp.shared === shared, `${model}: tp_int ${JSON.stringify(tp)}, want pin ${pin} IRQ ${irq}${shared ? ' in a group' : ' dedicated'}`);
    mem.initMemory(64 << 20);
    const intc = fakeIntc(), gio = new GioKeyPins(machine, intc, { pins: [{ ...tp, level: 1, config0: true }] });
    const i = gio.byPin.get(pin), word = (a) => mem.findRegion(a).dev.read(a, 4, false), put = (a, v) => mem.findRegion(a).dev.write(a, v, 4, false);
    const line = () => intc.line.get(irq);
    put(tp.status, tp.bits[1]);
    put(tp.enable, word(tp.enable) | tp.bits[1]);
    ok(gio.pinArmed(i) && !gio.pinPending(i) && !line(), `${model}: pin ${pin} armed for low with the INT high: status ${h8(word(tp.status))}, line ${line()}`);
    gio.setLevel(pin, 0);
    ok(gio.pinPending(i) && line() === 1, `${model}: the INT low raises IRQ ${irq}: line ${line()}`);
    put(tp.enable, word(tp.enable) & ~tp.bits[1]);
    gio.setLevel(pin, 1);
    put(tp.status, tp.bits[1]);
    put(tp.enable, word(tp.enable) | tp.bits[1]);
    ok(gio.pinArmed(i) && !gio.pinPending(i) && line() === 0, `${model}: released and enabled again, nothing pending: line ${line()}`);
    put(tp.word, 0x9b800190);                                   // the pin set-up's store (E122's at the lab's board byte 4)
    ok(word(tp.word) === (0x9b800190 & ~0x10 | 0x10) >>> 0, `${model}: +0 after a store: ${h8(word(tp.word))}, the stored bits and the level in bit 4`);
    gio.setLevel(pin, 0);
    ok(word(tp.word) === (0x9b800190 & ~0x10) >>> 0, `${model}: +0 with the INT low: ${h8(word(tp.word))}`);
  }
  // controls: no tp_int on E145 (no touch panel); pin 110 without a level starts low, its type-1 bit held at once; a
  // store to +0 of a pin not given config0 refused
  let e = null;
  try { boardOf('E145').tp_int; } catch (x) { e = x; }
  ok(e instanceof Error && /tp_int unknown/.test(e.message), `control: E145's board tp_int: ${e?.message ?? 'given'}`);
  {
    mem.initMemory(64 << 20);
    const tp = boardOf('E144').tp_int;
    new GioKeyPins(machine, fakeIntc(), { pins: [{ ...tp, level: 1 }] });
    let w = null;
    try { mem.findRegion(tp.word).dev.write(tp.word, 1, 4, false); } catch (x) { w = x; }
    ok(w !== null, `control: a store to +0 of pin ${tp.pin} without config0: ${w === null ? 'taken' : 'refused'}`);
  }
  const b = boardOf('E143');
  mem.initMemory(64 << 20);
  const g = new GioKeyPins(machine, fakeIntc(), { pins: [...b.gio_keys.pins, b.tp_int] });
  ok(g.getLevel(110) === 0 && g.pinStatus(g.byPin.get(110)) === b.tp_int.bits[1], `control: pin 110 with no level given: level ${g.getLevel(110)}, status ${h8(g.pinStatus(g.byPin.get(110)))}`);
  mem.initMemory(64 << 20);
  return t;
}

async function session(mutant, act, ioexp_task) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ioexp_task };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
  pl.open_session();
  try { return await act(pl, pl.session, pl.session.lab); } finally { pl.close_session(); }
}

export async function gioKeysSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const body = BODIES[MODEL];
  if (!body) return t;
  const { init: KEY_INIT } = body;
  const IRQ = await import('../src/lab/irq.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  // UI_IN's pins: the device's but the touch INT (board tp_int, which the touch init arms) and the eye sensor's (eye_int,
  // which E143's and E146's driver arms and E147's does not)
  const keyPins = (gio) => gio.pins.map((p, i) => i).filter((i) => ![BOARD.tp_int.pin, BOARD.eye_int.pin].includes(gio.pins[i].pin));
  const armed = (gio) => keyPins(gio).map((i) => gio.pinArmed(i));
  await session(null, (pl, s, lab) => {
    const gio = lab.sim.m.devices.gio_keys, k = s.uiin_init?.keys;
    ok(pl.stand_ins_in_use().includes('H-GIOKEYS') && s.uiin_init?.calls.includes(h8(KEY_INIT)), `the key init run: ${JSON.stringify(s.uiin_init?.calls)}`);
    const want = body.pins.map((p, i) => [i, p, BOARD.gio_keys.pins[i].pin, body.levels?.[i]]);
    ok(JSON.stringify(k?.pins) === JSON.stringify(want) && k.old === body.state,
      `the pins [bit, table pin, pin, level] ${JSON.stringify(k?.pins)}, the old state ${k?.old}`);
    ok(armed(gio).every(Boolean) && gio.pins.every((p, i) => !gio.pinPending(i)), `every pin armed, none pending: ${gio.pins.map((p, i) => `${p.pin} ${h8(gio.pinStatus(i))}/${h8(gio.pinEnable(i))}`).join(', ')}`);
    ok(gio.pinArmed(gio.pins.findIndex((p) => p.pin === BOARD.eye_int.pin)) === (MODEL !== 'E147'), 'the eye sensor\'s pin: armed where its driver takes its interrupt');
    ok(gio.pins.length === BOARD.gio_keys.pins.length + 2 && gio.has(BOARD.tp_int.pin) && gio.has(BOARD.eye_int.pin), `the key pins, the touch INT and the eye sensor's pin modelled: ${gio.pins.map((p) => p.pin).join(' ')}`);
    ok(gio.pins.every((p) => lab.nk.intc.level(p.irq) === 1 << 5 && lab.sim.u32(IRQ.HANDLER_TABLE + 4 * p.irq) !== 0), `the pins' IRQs attached at level 5: ${gio.pins.map((p) => `${p.irq}:${lab.nk.intc.level(p.irq).toString(16)}`).join(' ')}`);
    // a tap: the touch driver accepts it at the pins' levels
    const g0 = lab.gestures.length;
    for (const action of ['down', 'up']) s.touch(action, ...TAP);
    s.idle_slice(lab.lab_time() + 500e6);
    while (s.pending_touch()) s.touch_gui_step();
    const gestures = lab.gestures.slice(g0).map((g) => [g.name, g.x, g.y]);
    ok(gestures.some(([n, x, y]) => n === 'PRESS' && x === TAP[0] && y === TAP[1]) && s.gpio_tp_native && s.gpio_tp_answered === undefined, `the tap's gestures ${JSON.stringify(gestures)}, the pins' own levels ${s.gpio_tp_native}, S-GPIO-TP answers ${s.gpio_tp_answered}`);
    // OK through its pin: low, then high again, with lab time between
    const codes = (level) => { const n0 = lab.uiin_decoded.length; gio.setLevel(OK_PIN, level); s.step('WAIT:100'); return lab.uiin_decoded.slice(n0).map(([, c]) => c); };
    const down = codes(0), up = codes(1);
    ok(down.includes(OK_PRESS) && !down.includes(OK_RELEASE) && up.includes(OK_RELEASE), `pin ${OK_PIN} low decodes ${down.map(h8).join(' ')}; high again ${up.map(h8).join(' ')}`);
  });
  await session('no-uiininit', (pl, s, lab) => {
    const gio = lab.sim.m.devices.gio_keys;
    ok(!pl.stand_ins_in_use().includes('H-GIOKEYS') && !armed(gio).some(Boolean), `control (no-uiininit): no key pin armed (${keyPins(gio).map((i) => h8(gio.pinEnable(i))).join(' ')})`);
  });
  return t;
}

// The touch driver's pins (play.mjs GPIO_TP_READS: 48, 49, 108 for the queue, 49 for the gate) at their own levels
const TP_PINS = [48, 49, 108];
export async function gioTouchPins() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { GPIO_TP_READS } = await import('../src/lab/play.mjs');
  // a tap: its gestures [name, x, y], whether the PRESS came inside the down sample's step, the reports read, and the
  // values [pin, d0] the driver's calls returned (at each call's return: the native read's or the stand-in's)
  const tap = (s, lab, reads) => {
    const g0 = lab.gestures.length, r0 = lab.tp_reads.length;
    reads.length = 0;
    s.touch('down', ...TAP);
    const soon = lab.gestures.slice(g0).some((g) => g.name === 'PRESS');
    s.touch('up', ...TAP);
    s.idle_slice(lab.lab_time() + 500e6);
    while (s.pending_touch()) s.touch_gui_step();
    return { gestures: lab.gestures.slice(g0).map((g) => [g.name, g.x, g.y]), soon, reports: lab.tp_reads.length - r0, reads: reads.slice() };
  };
  const watch = (lab) => { const reads = []; for (const [at, pin] of GPIO_TP_READS) lab.observe(at + 7, (l, r) => reads.push([pin, r.d0 >>> 0]), 'obs-tp-pin'); return reads; };
  const TAPPED = JSON.stringify([['PRESS', ...TAP], ['CLICK', ...TAP]]), show = (x) => JSON.stringify(x);
  const levels = (lab) => TP_PINS.map((p) => lab.sim.m.devices.gio_keys.getLevel(p));
  const own = (r, lv) => TP_PINS.filter((p, i) => r.reads.some(([q]) => q === p) && r.reads.every(([q, v]) => q !== p || v === lv[i]));
  await session(null, (pl, s, lab) => {
    const reads = watch(lab), set = (id, v) => { s.switch_input(id, v); s.idle_slice(lab.lab_time() + 500e6); };
    ok(s.gpio_tp_native === true && s.gpio_tp_answered === undefined && !pl.stand_ins_in_use().includes('S-GPIO-TP'), `S-GPIO-TP not used: native ${s.gpio_tp_native}, answers ${s.gpio_tp_answered}`);
    const at = (what, want, pins, check) => {
      const lv = levels(lab), r = tap(s, lab, reads);
      ok(show(lv) === show(want) && show(own(r, lv)) === show(pins) && r.reports >= 2 && check(r), `${what}: levels ${lv}, ${show(r)}`);
    };
    at('the start', [1, 1, 0], TP_PINS, (r) => show(r.gestures) === TAPPED && r.soon);
    set('monitor', 0);
    at('the monitor closed', [1, 0, 0], [49], (r) => !r.gestures.length);
    set('monitor', 1);
    at('open again', [1, 1, 0], TP_PINS, (r) => show(r.gestures) === TAPPED && r.soon);
    set('rotate', 1);
    at('rotated', [1, 1, 1], TP_PINS, (r) => show(r.gestures) === TAPPED && !r.soon);
  });
  await session('gpio-tp-ones', (pl, s, lab) => {
    s.idle_slice(lab.lab_time() + 500e6);            // (E146's session opens with the GUI still at work)
    // (what releases the held PRESS can come inside the down sample's step, by the tap's time: E146 at some of them, X;
    // so four taps, each 23 ms later against the ones before)
    const reads = watch(lab), lv = levels(lab), taps = [0, 1, 2, 3].map(() => { s.idle_slice(lab.lab_time() + 23e6); return tap(s, lab, reads); });
    ok(!s.gpio_tp_native && s.gpio_tp_answered > 0 && pl.stand_ins_in_use().includes('S-GPIO-TP') && lv[2] === 0 && taps.every((r) => r.reads.every(([, v]) => v === 1) && show(r.gestures) === TAPPED) && taps.some((r) => !r.soon),
      `control (gpio-tp-ones): S-GPIO-TP's answers ${s.gpio_tp_answered}, levels ${lv}, ${show(taps)}`);
    if (process.env.GIOKEYS_SHOW) console.log(taps.map((r) => r.soon).join());
  });
  return t;
}

// H-GIOKEYS' inputs: group 1's keys through their pins (gio_push)
const AFON_PRESS = 0x0200000B, AFON_RELEASE = 0x0201000B, S2_PRESS = 0x02000101, KEY2005 = 0x02002005;
export async function gioPressSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const body = BODIES[MODEL];
  if (!body) return t;
  const { BY_ID } = await import('../src/lab/play.mjs');
  const pinOf = (s, id) => { const [, b, bit] = BY_ID.get(id).uiin; return s.gio_route?.pins.find((p) => p.bit === 8 * b + bit)?.phys; };
  // a key step: [S-KEYBITS pushes, pin changes, codes decoded, codes forwarded]
  const step = (s, lab, id, action) => {
    const gio = lab.sim.m.devices.gio_keys, k0 = s.keybits_pushes.length, l0 = gio.log.length, d0 = lab.uiin_decoded.length, f0 = lab.uiin_codes.length;
    s.key(id, action);
    return [s.keybits_pushes.slice(k0), gio.log.slice(l0), lab.uiin_decoded.slice(d0).map(([, c]) => c), lab.uiin_codes.slice(f0).map(([, c]) => c)];
  };
  const show = (r) => JSON.stringify([r[0], r[1], r[2].map(h8), r[3].map(h8)]);
  await session(null, (pl, s, lab) => {
    const afon = pinOf(s, 'afon'), s2 = pinOf(s, 's2'), okp = pinOf(s, 'ok');
    ok(s.gio_route?.group === 1 && afon === 20 && s2 === 47 && okp === OK_PIN && s.uiin_init.keys.route === true, `the route: group ${s.gio_route?.group}, AF-ON's pin ${afon}, S2's ${s2}, OK's ${okp}`);
    ok(!s.keybits_pushes.some(([g]) => g === 1), `the start's S-KEYBITS pushes ${JSON.stringify(s.keybits_pushes)}: group 1 none`);
    s.idle_slice(lab.lab_time() + 500e6);
    const down = step(s, lab, 'afon', 'down');
    ok(!down[0].some(([g]) => g === 1) && JSON.stringify(down[1]) === JSON.stringify([[20, 0]]) && down[2].includes(AFON_PRESS) && down[3].includes(AFON_PRESS) && s.tables.ev_name(AFON_PRESS),
      `AF-ON down: ${show(down)} (EV ${s.tables.ev_name(AFON_PRESS)})`);
    const up = step(s, lab, 'afon', 'up');
    ok(!up[0].some(([g]) => g === 1) && JSON.stringify(up[1]) === JSON.stringify([[20, 1]]) && up[2].includes(AFON_RELEASE) && !up[2].includes(AFON_PRESS), `AF-ON up: ${show(up)}`);
    const sd = step(s, lab, 's2', 'down');
    ok(!sd[0].some(([g]) => g === 1) && JSON.stringify(sd[1]) === JSON.stringify([[47, 0]]) && sd[2].includes(S2_PRESS), `S2 down: ${show(sd)}`);
    step(s, lab, 's2', 'up');
    ok(s.gio_presses.length >= 4 && s.gio_presses.every(([g, , ns]) => g === 1 && ns > 0 && ns < 500e6), `the pin inputs' lab times ${JSON.stringify(s.gio_presses)}`);
  });
  if (body.expanders) {
    await session(null, (pl, s, lab) => {
      ok(s.keybits_pushes.filter(([g, img]) => g === 1 && img === bytesHexOf(s.images[1])).length === 1 && s.keybits_pushes.filter(([g]) => g === 1).length === 1,
        `ioexp_task off: the start's S-KEYBITS pushes ${JSON.stringify(s.keybits_pushes)}: group 1 once, its expander bits into the working image`);
      s.idle_slice(lab.lab_time() + 500e6);
      const x = step(s, lab, 'fw_2005', 'down'), work = s.uiin_init.keys.work;
      ok(x[0].length === 1 && x[0][0][0] === 1 && !x[1].length && x[2].includes(KEY2005) && bytesHexOf(lab.sim.read(Number(work), 2)) === x[0][0][1],
        `0x2005 down (an expander bit): ${show(x)}, the working image ${work} ${bytesHexOf(lab.sim.read(Number(work), 2))}`);
      const o = step(s, lab, 'ok', 'down');
      ok(!o[0].length && JSON.stringify(o[1]) === JSON.stringify([[OK_PIN, 0]]) && JSON.stringify(o[2]) === JSON.stringify([OK_PRESS]), `OK down after it: ${show(o)} (OK's press alone)`);
    }, 'off');
  }
  await session('no-giopress', (pl, s, lab) => {
    const down = step(s, lab, 'afon', 'down');
    ok(s.gio_route === null && down[0].some(([g]) => g === 1) && !down[1].length && down[2].includes(AFON_PRESS), `control (no-giopress): AF-ON down ${show(down)}: an S-KEYBITS push, no pin moved`);
  });
  return t;
}
const bytesHexOf = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'groups', 'touchint', 'session', 'touchpins', 'press']);
  let failed = 0;
  for (const [name, fn] of [['units', gioKeysUnits], ['groups', gioGroupUnits], ['touchint', gioTouchIntUnits], ['session', gioKeysSession], ['touchpins', gioTouchPins], ['press', gioPressSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`UI_IN's GIO key pins, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
