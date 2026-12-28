// UI_IN's start stage's A/D call and its polls natively (src/lab/play.mjs H-UIINSTART, uiinStartCalls, ad_poll_group;
// src/fw/models.mjs uiin_init start; docs/hle-gaps/4.7.md 4.7.30), on the process's model: E143, E146 or E147
// (OM_EMU_MODEL):
//   uiinStartUnits    (firmware: the body's image, no session) the start stage's calls read from its bytes are the
//                     body's (E143's and E146's five, E147's four), the entry's A/D call among them, the SCPU port's
//                     group-0 init (E143, E146) the first; the A/D call opens with `movhu (flag),d0` (UI_IN's A/D flag
//                     its wait takes); the module init's caller calls the stage right after it (the boot's
//                     0x5014b729 path: `call stage` first). Control: an image with another byte in the stage is refused
//   uiinStartSession  a play session's start (the default, H-UIINSTART) against the mutant no-uiinstart (the groups
//                     pushed by S-KEYBITS): with it the A/D groups' old states are the lab's images after the call, the
//                     stage's other calls left out, H-UIINSTART listed, the converter goes on sampling (the polls);
//                     the mode dial's turn reaches UI_IN through a poll: its change code, UI_IN's push called from the
//                     body's poll code (not from the lab), the debounce's lab time until UI_IN's old state took it (at
//                     least two poll periods); the control pushes it from the lab, no poll waited for. Control that the converter carries it: with the
//                     converter's values frozen at the old position the turn is refused (the poll never posts) and
//                     UI_IN's old state stays. E147: a key of its A/D ladder (DOWN) down and up and the creative dial
//                     through their polls, two ladder keys at once refused
//   node emu/test/test_uiinstart.mjs [units|session]
import { partNamed } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');

// Per body (D): the start stage, its calls in order and its A/D call; the module init's caller (E143 0x5014b729:
// `call 0x5014bfc6` first); the A/D call's flag word; the range of the A/D polls' code (E143 the completion 0x5014d078
// and the timer handler 0x5014d173 up to the map 0x5014d1bc; E147 the four completions 0x50158658, 0x5015881a,
// 0x50158985, 0x50158af0 up to the last map 0x50158c29); the mode dial's group
const BODIES = {
  E143: { stage: 0x5014BFC6, calls: [0x5014E51E, 0x5014CF0A, 0x5014D534, 0x5014BFE2, 0x5014DB34], ad: 0x5014CF0A, caller: 0x5014B729,
    flag: 0x60043012, polls: [0x5014D078, 0x5014D1BC], dial: 2 },
  E146: { stage: 0x5014FD27, calls: [0x5015227F, 0x50150C6B, 0x50151295, 0x5014FD43, 0x50151895], ad: 0x50150C6B, caller: 0x5014F49F,
    flag: 0x60043042, polls: [0x50150DD9, 0x50150F1D], dial: 2 },
  E147: { stage: 0x5015707B, calls: [0x501595C6, 0x5015822F, 0x5015901A, 0x50157092], ad: 0x5015822F, caller: 0x501567F8,
    flag: 0x60042FBE, polls: [0x50158658, 0x50158C29], dial: 3 },
};
const MODE_CHANGE = 0x02021901, DOWN = [0x02000006, 0x02010006], CDIAL_CHANGE = 0x02021906;
let RUNTIME = null;
const POLL_NS = 12e6;   // the polls' period in lab time (X: 12.006 ms between the completions on E143)

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export async function uiinStartUnits() {
  const t = tester(), { ok } = t;
  const { MODEL_INFO, IMAGE_BASE, MODEL } = await import('../src/fw/model.mjs');
  const B = BODIES[MODEL];
  if (!B) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { uiinStartCalls } = await import('../src/lab/play.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const image = loadImage(), v = imageView(image, IMAGE_BASE, MODEL);
  const calls = uiinStartCalls(image, B.stage);
  ok(JSON.stringify(calls) === JSON.stringify(B.calls), `${MODEL}: the start stage ${h8(B.stage)} calls ${calls.map(h8)} (want ${B.calls.map(h8)})`);
  ok(JSON.stringify(MODEL_INFO.uiin_init.start) === JSON.stringify([B.stage, B.ad]) && calls.includes(B.ad), `${MODEL}: uiin_init start ${JSON.stringify(MODEL_INFO.uiin_init.start?.map(h8))}`);
  ok(!MODEL_INFO.scpu_port || MODEL_INFO.scpu_port.old_state === calls[0], `${MODEL}: the SCPU port's group-0 init ${h8(MODEL_INFO.scpu_port?.old_state ?? 0)} is the stage's first call`);
  const a = runtime(B.ad);
  ok(v.u8(a) === 0xFC && v.u8(a + 1) === 0xAC && v.u32(a + 2) === B.flag, `${MODEL}: the A/D call opens with movhu (${h8(B.flag)}),d0: ${[0, 1, 2, 3, 4, 5].map((k) => v.u8(a + k).toString(16)).join(' ')}`);
  const c = runtime(B.caller), rel = (v.u16(c + 1) << 16) >> 16;
  ok(v.u8(c) === 0xCD && ((c + rel) >>> 0) === runtime(B.stage), `${MODEL}: the module init's caller ${h8(B.caller)} calls the stage first`);
  // control: a byte of the stage that is no call
  const bad = new Uint8Array(image), at = runtime(B.stage) - IMAGE_BASE + 5;
  bad[at] = 0x00;
  let refused = null;
  try { uiinStartCalls(bad, B.stage); } catch (e) { refused = e.message; }
  ok(refused !== null && /not a call/.test(refused), `${MODEL}: control: a stage with 0x00 at its second call is refused: ${refused}`);
  return t;
}

async function session(mutant, act, extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant, ...extra }, env);
  pl.open_session();
  try { return await act(pl, pl.session, pl.session.lab); } finally { pl.close_session(); }
}

// one input's record: its codes, the return addresses (disassembly notation) of UI_IN's pushes during it, its lab time
// (one observer of the push per session, installed at the first input; the lab hooks nothing there itself, checked)
function input(s, lab, fn, UI_IN_PUSH, disasm) {
  const t0 = lab.lab_time();
  if (!s.test_pushes) {
    if (lab.hooks.has(RUNTIME(UI_IN_PUSH))) throw new Error(`UI_IN's push ${h8(UI_IN_PUSH)} is hooked already`);
    s.test_pushes = [];
    lab.observe(UI_IN_PUSH, (l, r) => s.test_pushes.push(disasm(r.mdr >>> 0)), 'obs-test-push');
  }
  const p0 = s.test_pushes.length, r = fn();
  return { codes: (r?.uiin ?? []).map((x) => parseInt(x.code, 16) >>> 0), pushes: s.test_pushes.slice(p0), ns: lab.lab_time() - t0, index: r?.mode_dial_index ?? null };
}

export async function uiinStartSession() {
  const t = tester(), { ok } = t;
  const { MODEL_INFO, MODEL } = await import('../src/fw/model.mjs');
  const B = BODIES[MODEL];
  if (!B) return t;
  const { uiin_layout, UI_IN_PUSH, MODE_DIAL } = await import('../src/lab/play.mjs');
  const { disasm, runtime } = await import('../src/lab/hle.mjs');
  RUNTIME = runtime;
  const groups = MODEL_INFO.uiin_init.ad.map(([, , g]) => g), inPoll = (a) => a >= B.polls[0] && a < B.polls[1];
  // (MODE_DIAL is the body's once a session has applied its tables; the turn goes two positions past P)
  const target = () => (MODE_DIAL.names.findIndex((x) => x.name === 'P') + 2) % MODE_DIAL.positions.length;
  let to = null;
  const n = await session(null, (pl, s, lab) => {
    to = target();
    const layout = uiin_layout(lab.image).groups, old = () => groups.map((g) => [...lab.sim.read(layout[g].old, layout[g].bytes)].map((x) => x.toString(16).padStart(2, '0')).join(''));
    const adc = lab.sim.m.devices.adc, s0 = adc.samples.reduce((a, b) => a + b, 0);
    s.idle_slice(lab.lab_time() + 100e6);
    const sampled = adc.samples.reduce((a, b) => a + b, 0) - s0;
    const r = { start: s.uiin_start ?? null, used: pl.stand_ins_in_use(), images: groups.map((g) => [...s.images[g]].map((x) => x.toString(16).padStart(2, '0')).join('')), old: old(), sampled };
    r.turn = input(s, lab, () => s.switch_input('mode_dial', to), UI_IN_PUSH, disasm);
    r.poll = s.ad_polls.slice();
    r.old_after = old();
    r.dial_image = [...s.images[MODE_DIAL.group]].map((x) => x.toString(16).padStart(2, '0')).join('');
    // control: the converter's values frozen at the turned position: the next turn's change never reaches UI_IN
    const values = adc.values, frozen = new Map(Array.from({ length: 10 }, (_, k) => [k, values(k)]));
    adc.values = (k) => frozen.get(k) ?? null;
    try { s.switch_input('mode_dial', (to + 1) % MODE_DIAL.positions.length); r.frozen = 'accepted'; } catch (e) { r.frozen = e.message.slice(0, 200); }
    r.old_frozen = old();
    return r;
  });
  const o = await session('no-uiinstart', (pl, s, lab) => ({ start: s.uiin_start ?? null, used: pl.stand_ins_in_use(), turn: input(s, lab, () => s.switch_input('mode_dial', to), UI_IN_PUSH, disasm), poll: s.ad_polls.slice() }));
  ok(MODE_DIAL.group === B.dial, `${MODEL}: the mode dial is group ${MODE_DIAL.group} (want ${B.dial})`);
  ok(n.start && JSON.stringify(n.start.groups) === JSON.stringify(groups) && n.start.call === h8(B.ad) && JSON.stringify(n.start.left) === JSON.stringify(B.calls.filter((c) => c !== B.ad).map(h8)),
    `${MODEL}: H-UIINSTART: ${JSON.stringify(n.start)}`);
  ok(JSON.stringify(n.start?.old) === JSON.stringify(n.images) && JSON.stringify(n.old) === JSON.stringify(n.images) && n.start.before.every((x) => /^0+$/.test(x)),
    `${MODEL}: the A/D groups' old states ${JSON.stringify(n.old)} (at the call ${JSON.stringify(n.start?.old)}, before ${JSON.stringify(n.start?.before)}) are the lab's images ${JSON.stringify(n.images)}`);
  ok(n.used.includes('H-UIINSTART') && !o.used.includes('H-UIINSTART') && o.start === null, `${MODEL}: the stand-ins: ${n.used.includes('H-UIINSTART')} with, ${o.used.includes('H-UIINSTART')} without`);
  ok(n.sampled >= 2 * groups.length * 6, `${MODEL}: the polls sample on: ${n.sampled} samples in 100 ms`);
  ok(n.turn.codes.includes(MODE_CHANGE) && n.turn.pushes.length >= 1 && n.turn.pushes.every(inPoll) && n.poll.length === 1 && n.poll[0][0] === B.dial && n.poll[0][1] >= 2 * POLL_NS,
    `${MODEL}: the mode dial's turn to ${to} through its poll: codes ${n.turn.codes.map(h8)}, pushes from ${n.turn.pushes.map(h8)} (the polls ${B.polls.map(h8).join('..')}), [group, ns] to UI_IN's old state ${JSON.stringify(n.poll)}`);
  ok(o.turn.codes.includes(MODE_CHANGE) && o.turn.pushes.length === 1 && !o.turn.pushes.some(inPoll) && o.poll.length === 0,
    `${MODEL}: control (no-uiinstart): codes ${o.turn.codes.map(h8)}, pushes from ${o.turn.pushes.map(h8)} (the lab's), polls ${JSON.stringify(o.poll)}`);
  ok(n.turn.index === to && o.turn.index === to, `${MODEL}: the mode dial's index ${n.turn.index} / ${o.turn.index} (want ${to})`);
  const dg = groups.indexOf(MODE_DIAL.group);
  ok(n.old_after[dg] === n.dial_image && n.old_after[dg] !== n.images[dg], `${MODEL}: the mode dial's old state after the turn ${n.old_after[dg]} (image ${n.dial_image}, at the start ${n.images[dg]})`);
  ok(/did not post/.test(n.frozen) && n.old_frozen[dg] === n.old_after[dg], `${MODEL}: control: the converter frozen: ${n.frozen}; old state ${n.old_frozen[dg]}`);
  if (MODEL === 'E147') {
    const e = await session(null, (pl, s, lab) => {
      const r = { down: input(s, lab, () => s.key('down', 'down'), UI_IN_PUSH, disasm), up: input(s, lab, () => s.key('down', 'up'), UI_IN_PUSH, disasm),
        polls: s.ad_polls.slice(), cdial: input(s, lab, () => s.switch_input('creative_dial', 3), UI_IN_PUSH, disasm) };
      s.key('down', 'down');
      // through the Player's loop: a refusal, after which the session goes on
      const give = (id, action) => { const q = pl.submit({ type: 'key', id, action }); pl.tick(); return pl.pop_result(q); }, image = [...s.images[2]].join();
      r.two = give('up', 'down').error; r.after = [pl.phase, [...s.images[2]].join() === image, [...s.pressed].join(), pl.down.has('up')];
      r.let = [give('up', 'up').error, give('down', 'up').error, give('up', 'down').error, give('up', 'up').error, pl.phase, s.pressed.size];
      return r;
    });
    ok(e.down.codes.includes(DOWN[0]) && e.up.codes.includes(DOWN[1]) && [...e.down.pushes, ...e.up.pushes].every(inPoll) && e.down.pushes.length && e.up.pushes.length && e.polls.length === 2 && e.polls.every(([g, ns]) => g === 2 && ns >= 2 * POLL_NS),
      `E147: DOWN through the ladder's poll: ${e.down.codes.map(h8)} / ${e.up.codes.map(h8)}, pushes ${[...e.down.pushes, ...e.up.pushes].map(h8)}, polls ${JSON.stringify(e.polls)}`);
    ok(e.cdial.codes.includes(CDIAL_CHANGE) && e.cdial.pushes.length && e.cdial.pushes.every(inPoll), `E147: the creative dial through its poll: ${e.cdial.codes.map(h8)}, pushes ${e.cdial.pushes.map(h8)}`);
    ok(/ValueError: key up: down is held, and both are on one A\/D channel/.test(e.two) && JSON.stringify(e.after) === '["running",true,"down",false]' && JSON.stringify(e.let) === '[null,null,null,null,"running",0]',
      `E147: two ladder keys at once: the second refused and nothing changed: ${e.two} ${JSON.stringify(e.after)}, the session goes on: ${JSON.stringify(e.let)}`);
  }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session']);
  let failed = 0;
  for (const [name, fn] of [['units', uiinStartUnits], ['session', uiinStartSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`UI_IN's start stage, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
