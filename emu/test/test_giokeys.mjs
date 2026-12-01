// UI_IN's GIO key pins (src/dev/gio.mjs, board gio_keys; src/lab/play.mjs H-GIOKEYS and S-GPIO-TP's call-site answers;
// docs/hle-gaps/4.7.md 4.7.21), E143:
//   gioKeysUnits    (firmware: E143's image, no session) the key init's table read from its bytes names pins 18, 47,
//                   20, 48, 49, 108, 25, 131 for group 1's bits 0..7 and eight IO expander pins for bits 8..15; the
//                   board's pins agree with the GIO driver's tables (each pin's word, its interrupt record's dedicated
//                   flag, IRQ, status and enable words and bits), and the driver's class-0 map on core 0 turns 131
//                   into 164. Control: a key init whose list load differs is refused
//   gioKeysSession  a play session's start: H-GIOKEYS in use, the key init run, the pins at the idle image's levels
//                   in group 1's old state, every pin armed with none pending and its IRQ attached at level 5; with
//                   the mutant no-uiininit no pin armed. A tap on the TFT gives HFW its PRESS (S-GPIO-TP answered at the
//                   driver's reads). Evidence of the native path: pin 18 (OK) taken low and back high decodes OK's
//                   press 0x02000004 and release 0x02010004 through the pins' interrupt and UI_IN's own callback
//   gioGroupUnits   (firmware-free) the device's GIO groups: two pins of one group share one status and one enable
//                   word and one IRQ, the IRQ high while either pin's status & enable bit is set, a status write
//                   clearing only the bits whose level no longer holds, each pin's armed and pending bits its own;
//                   pins that disagree on the group's enable word or IRQ, a dedicated slot shared, overlapping bits
//                   and two groups on one IRQ are refused. Control: every body's board gio_keys (E143's eight pins)
//                   builds one group per pin, its regions named per pin as before
//   node emu/test/test_giokeys.mjs [units|groups|session]
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// E143 (D): the GIO driver's pin table, its slot table and interrupt records, the class-0 map list; UI_IN's key init
const PIN_WORDS = 0x60025FF8, SLOTS = 0x60026788, RECORDS = 0x600268F4, MAP_LISTS = 0x6034DEF4;
const KEY_INIT = 0x5014D62E, KEY_PINS = [18, 47, 20, 48, 49, 108, 25, 131], OK_PIN = 18;
const OK_PRESS = 0x02000004, OK_RELEASE = 0x02010004, TAP = [300, 200];

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function gioKeysUnits() {
  const t = tester(), { ok } = t;
  const { ON_LAB_MODEL, MODEL_INFO, IMAGE_BASE, MODEL } = await import('../src/fw/model.mjs');
  if (!ON_LAB_MODEL) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { uiinKeyPins, uiin_layout } = await import('../src/lab/play.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const image = loadImage(), v = imageView(image, IMAGE_BASE, MODEL), keys = MODEL_INFO.uiin_init?.keys, groups = uiin_layout(image).groups;
  ok(keys?.[0] === KEY_INIT && !MODEL_INFO.uiin_init.left.includes(KEY_INIT), `the entry runs the key init: keys ${JSON.stringify(keys)}, left ${MODEL_INFO.uiin_init?.left}`);
  const k = uiinKeyPins(image, keys, groups);
  const gio = k.keys.filter(({ pin }) => !(pin >>> 24)), exp = k.keys.filter(({ pin }) => pin >>> 24);
  ok(k.group === 1 && k.old === 0xA32DADAC && k.table === 0x602241D0, `the key init's group ${k.group}, old state ${h8(k.old)}, table ${h8(k.table)}`);
  ok(JSON.stringify(gio.map(({ bit, pin }) => [bit, pin])) === JSON.stringify(KEY_PINS.map((p, i) => [i, p])), `the GIO pins ${JSON.stringify(gio)}`);
  ok(exp.length === 8 && exp.every(({ bit, pin }) => bit >= 8 && [2, 3].includes(pin >>> 24)), `the expander pins ${JSON.stringify(exp.map(({ bit, pin }) => [bit, h8(pin)]))}`);
  // the board's pins against the driver's tables
  const pins = BOARD.gio_keys.pins;
  for (const p of pins) {
    const slot = v.u16(SLOTS + 2 * p.pin), rec = RECORDS + 32 * slot, w = (o) => v.u32(rec + o);
    ok(v.u32(PIN_WORDS + 4 * p.pin) === p.word && w(0) === p.word && w(4) === (p.shared ? 0 : 1) && w(8) === p.irq && w(16) === p.status && w(20) === p.enable
      && w(24) === p.bits[0] && w(28) === p.bits[1], `pin ${p.pin}: board ${JSON.stringify(p)}; tables word ${h8(v.u32(PIN_WORDS + 4 * p.pin))}, record ${h8(rec)} ${[0, 4, 8, 12, 16, 20, 24, 28].map((o) => h8(w(o))).join(' ')}`);
  }
  // the class-0 map on core 0: list (MAP_LISTS)[0] {pairs, count}
  const list = v.u32(MAP_LISTS), n = v.u8(MAP_LISTS + 4), map = new Map();
  for (let i = 0; i < n; i++) map.set(v.u32(list + 8 * i), v.u32(list + 8 * i + 4));
  const phys = KEY_PINS.map((p) => map.get(p) ?? p);
  ok(JSON.stringify(phys) === JSON.stringify(pins.map((p) => p.pin)), `the table's pins on core 0 ${JSON.stringify(phys)}, the board's ${JSON.stringify(pins.map((p) => p.pin))}`);
  // control: a key init whose list load names another list is refused
  const bad = new Uint8Array(image), at = runtime(KEY_INIT) + 0x21 - IMAGE_BASE;
  bad[at] ^= 0x04;
  let e = null;
  try { uiinKeyPins(bad, keys, groups); } catch (x) { e = x; }
  ok(e !== null && /does not load its variant, the list/.test(e.message), `control: another list is refused: ${e?.message ?? 'read'}`);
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

async function session(mutant, act) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
  pl.open_session();
  try { return await act(pl, pl.session, pl.session.lab); } finally { pl.close_session(); }
}

export async function gioKeysSession() {
  const t = tester(), { ok } = t;
  const { ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  if (!ON_LAB_MODEL) return t;
  const IRQ = await import('../src/lab/irq.mjs');
  const armed = (gio) => gio.pins.map((p, i) => gio.pinArmed(i));
  await session(null, (pl, s, lab) => {
    const gio = lab.sim.m.devices.gio_keys, k = s.uiin_init?.keys;
    ok(pl.stand_ins_in_use().includes('H-GIOKEYS') && s.uiin_init?.calls.includes(h8(KEY_INIT)), `the key init run: ${JSON.stringify(s.uiin_init?.calls)}`);
    ok(JSON.stringify(k?.pins) === JSON.stringify([[0, 18, 18, 1], [1, 47, 47, 1], [2, 20, 20, 1], [3, 48, 48, 0], [4, 49, 49, 1], [5, 108, 108, 0], [6, 25, 25, 1], [7, 131, 164, 0]]) && k.old === '5700',
      `the pins [bit, table pin, pin, level] ${JSON.stringify(k?.pins)}, the old state ${k?.old}`);
    ok(armed(gio).every(Boolean) && gio.pins.every((p, i) => !gio.pinPending(i)), `every pin armed, none pending: ${gio.pins.map((p, i) => `${p.pin} ${h8(gio.pinStatus(i))}/${h8(gio.pinEnable(i))}`).join(', ')}`);
    ok(gio.pins.every((p) => lab.nk.intc.level(p.irq) === 1 << 5 && lab.sim.u32(IRQ.HANDLER_TABLE + 4 * p.irq) !== 0), `the pins' IRQs attached at level 5: ${gio.pins.map((p) => `${p.irq}:${lab.nk.intc.level(p.irq).toString(16)}`).join(' ')}`);
    // a tap: the touch driver accepts it (S-GPIO-TP at its reads)
    const g0 = lab.gestures.length;
    for (const action of ['down', 'up']) s.touch(action, ...TAP);
    s.idle_slice(lab.lab_time() + 500e6);
    while (s.pending_touch()) s.touch_gui_step();
    const gestures = lab.gestures.slice(g0).map((g) => [g.name, g.x, g.y]);
    ok(gestures.some(([n, x, y]) => n === 'PRESS' && x === TAP[0] && y === TAP[1]) && s.gpio_tp_answered > 0, `the tap's gestures ${JSON.stringify(gestures)}, S-GPIO-TP answers ${s.gpio_tp_answered}`);
    // OK through its pin: low, then high again, with lab time between
    const codes = (level) => { const n0 = lab.uiin_decoded.length; gio.setLevel(OK_PIN, level); s.step('WAIT:100'); return lab.uiin_decoded.slice(n0).map(([, c]) => c); };
    const down = codes(0), up = codes(1);
    ok(down.includes(OK_PRESS) && !down.includes(OK_RELEASE) && up.includes(OK_RELEASE), `pin ${OK_PIN} low decodes ${down.map(h8).join(' ')}; high again ${up.map(h8).join(' ')}`);
  });
  await session('no-uiininit', (pl, s, lab) => {
    const gio = lab.sim.m.devices.gio_keys;
    ok(!pl.stand_ins_in_use().includes('H-GIOKEYS') && !armed(gio).some(Boolean), `control (no-uiininit): no pin armed (${gio.pins.map((p, i) => h8(gio.pinEnable(i))).join(' ')})`);
  });
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  let failed = 0;
  for (const [name, fn] of [['units', gioKeysUnits], ['groups', gioGroupUnits], ['session', gioKeysSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`UI_IN's GIO key pins, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
