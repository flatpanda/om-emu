// E147's multi-selector (docs/hle-gaps/4.7.md 4.7.40, after 4.7.33): where E147's build compares the multi-selector's
// direction code 0x1234 (the dispatcher site 0x500261d4 among them) and whether anything of its own produces it, on the
// process's model: E143, E146 or E147 (OM_EMU_MODEL):
//   multiselUnits    (no session) the firmware's own facts, each body's addresses by the port (A, bin/xto.mjs):
//                    the key log (E143 0x500260f7, E147 0x50026175, whose `cmp 0x1234,d1` is E147's 0x500261d4) and the camera
//                    application's direction query (E143 0x504260a6, E147 0x5042fd44) compare 0x1234 and 0x1236 on
//                    all three bodies (the shared consumers; E143 compares 0x1236 there, which its UI_IN takes nowhere);
//                    UI_IN's state query (E143 0x5014c015, E147 0x501570c5), which both consumers ask, branches on
//                    0x1234 and 0x1235 on E143 and E146 and only on the dials' 0x1901, 0x1906, 0x1909 (and 0x100) on
//                    E147; the adjustment key check's table names "MltSlct" on E143 and E146 and nowhere on E147,
//                    whose same table ("Jig of" strings: the control that the table is there) is in the image;
//                    UI_IN's map of the multi-selector's events (E143 0x5014b6f2 `cmp 0x02021234,d0`) follows the dial
//                    events' map's `ret` on E143 and E146, and on E147 the function E143 has after it follows instead
//   multiselSession  a play session's start (wait:2000): UI_IN's state query with 0x02021234, as the key log and the
//                    direction query call it, answers 0xffff (no such input) on E147 and 8 (the centre, the key check's
//                    NUTRAL) on E143 and E146; the mode dial 0x02021901 (the control) answers on all three
//   node emu/test/test_multisel.mjs [units|session]
// UI_IN's state query: E143's, to each body by the port (A). The rest: each body's own (D: bin/xto.mjs's pairing of
// E143's 0x500260f7, 0x504260a6, 0x5014b6ef (the dial events' map's `ret`) and 0x5014b714 (the function after the
// multi-selector's map) through emu/out/port/<body>/rev.bin, 2026-12-14); the lab names none of them, so
// src/fw/ports.mjs does not carry them
import { partNamed } from './testrun.mjs';

const UIIN_STATE = 0x5014C015;
const BODY_ADDR = {
  E143: { log: 0x500260F7, dir: 0x504260A6, dial_ret: 0x5014B6EF, next: 0x5014B714 },
  E146: { log: 0x500261A9, dir: 0x50421A6F, dial_ret: 0x5014F465, next: 0x5014F48A },
  E147: { log: 0x50026175, dir: 0x5042FD44, dial_ret: 0x501567E0, next: 0x501567E3 },
};
const JS_DIR = 0x1234, JS_OK = 0x1235, JS_VERT = 0x1236, JS_EVENT = 0x02021234;
const BODIES = { E143: { js: true }, E146: { js: true }, E147: { js: false } };

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const hx = (l) => l.map((c) => c.toString(16)).join(', ');

// the imm16 compares `cmp imm16,d0|d1` (fa c8 / fa c9 lo hi) followed by a beq / bne (c8 / c9) in [at, at + len)
function cmp16s(v, at, len) {
  const codes = new Set();
  for (let i = 0; i < len; i++) {
    if (v.u8(at + i) === 0xFA && [0xC8, 0xC9].includes(v.u8(at + i + 1)) && [0xC8, 0xC9].includes(v.u8(at + i + 4))) codes.add(v.u16(at + i + 2));
  }
  return [...codes].sort((a, b) => a - b);
}
// the imm32 compares `cmp imm32,dn` (fc c8..cb, 4 bytes) of the 0x0202xxxx events in [at, at + len)
function cmp32s(v, at, len) {
  const codes = new Set();
  for (let i = 0; i < len; i++) if (v.u8(at + i) === 0xFC && (v.u8(at + i + 1) & 0xFC) === 0xC8 && v.u16(at + i + 4) === 0x0202) codes.add(v.u16(at + i + 2));
  return [...codes].sort((a, b) => a - b);
}
const count = (buf, s) => { let n = 0; for (let p = buf.indexOf(s); p >= 0; p = buf.indexOf(s, p + 1)) n++; return n; };

export async function multiselUnits() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE, A } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { imageView } = await import('../src/fw/image.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const image = loadImage(), v = imageView(image, IMAGE_BASE, MODEL), at = (a) => runtime(A(a));
  // the shared consumers: the key log's group-2 codes and the direction query's events
  const B = BODY_ADDR[MODEL], log = cmp16s(v, runtime(B.log), 0x80), dir = cmp32s(v, runtime(B.dir), 0x20);
  ok([JS_DIR, JS_VERT].every((c) => log.includes(c)) && [JS_DIR, JS_VERT].every((c) => dir.includes(c)),
    `${MODEL}: the key log ${B.log.toString(16)} compares ${hx(log)}, the direction query ${B.dir.toString(16)} ${hx(dir)}`);
  // E147's site 0x500261d4 is the key log's `cmp 0x1234,d1` (fa c9 34 12)
  if (MODEL === 'E147') ok([0xFA, 0xC9, 0x34, 0x12].every((b, i) => v.u8(runtime(0x500261D4) + i) === b), 'E147: 0x500261d4 is the key log\'s cmp 0x1234,d1');
  // UI_IN's map of the multi-selector's events: after the dial events' map's `ret [],4` (df 00 04), E143's and E146's
  // `cmp 0x02021234,d0` (fc c8 34 12 02 02); E147's next function at once
  const after = B.dial_ret + 3, jsMap = [0xFC, 0xC8, 0x34, 0x12, 0x02, 0x02].every((b, i) => v.u8(runtime(after) + i) === b);
  const ret = [0xDF, 0x00, 0x04].every((b, i) => v.u8(runtime(B.dial_ret) + i) === b);
  ok(ret && (BODIES[MODEL].js ? jsMap && B.next > after : !jsMap && B.next === after),
    `${MODEL}: after the dial events' map (${ret ? 'ret' : 'no ret'} at ${B.dial_ret.toString(16)}): ${jsMap ? 'the multi-selector\'s map' : 'no multi-selector map'}, the next function at ${B.next.toString(16)}`);
  // UI_IN's state query, which both consumers ask
  const state = cmp16s(v, at(UIIN_STATE), 0xA0);
  if (BODIES[MODEL].js) {
    ok(state.includes(JS_DIR) && state.includes(JS_OK) && !state.includes(JS_VERT),
      `${MODEL}: UI_IN's state query ${A(UIIN_STATE).toString(16)} branches on ${hx(state)}`);
  } else {
    ok(JSON.stringify(state) === JSON.stringify([0x100, 0x1901, 0x1906, 0x1909]), `${MODEL}: UI_IN's state query ${A(UIIN_STATE).toString(16)} branches on ${hx(state)}`);
  }
  // the adjustment key check's table: its "MltSlct" entries, with its "Jig of" prompts as the control
  const buf = Buffer.from(image.buffer, image.byteOffset, image.length);
  const mlt = count(buf, Buffer.from('MltSlct\0', 'latin1')), jig = count(buf, Buffer.from('Jig of', 'latin1'));
  ok(jig > 0 && (BODIES[MODEL].js ? mlt > 0 : mlt === 0), `${MODEL}: the key check's table: ${mlt} MltSlct, ${jig} "Jig of"`);
  return t;
}

export async function multiselSession() {
  const t = tester(), { ok } = t;
  const { MODEL, A } = await import('../src/fw/model.mjs');
  if (!BODIES[MODEL]) return t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true }, env);
  pl.open_session();
  try {
    const seq = pl.submit({ type: 'token', token: 'WAIT:2000' }); pl.tick();
    const res = pl.pop_result(seq);
    ok(res && !res.error, `${MODEL}: wait:2000: ${res?.error ?? 'no result after its tick'}`);
    const lab = pl.session.lab, ask = (code) => lab.call(A(UIIN_STATE), { d0: code }, null, null, 200000).d0 & 0xFFFF;
    const js = ask(JS_EVENT), dial = ask(0x02021901);
    if (BODIES[MODEL].js) ok(js === 8, `${MODEL}: UI_IN's state query answers 0x${js.toString(16)} to 0x02021234`);
    else ok(js === 0xFFFF, `${MODEL}: UI_IN's state query answers 0x${js.toString(16)} to 0x02021234`);
    ok(dial !== 0xFFFF, `${MODEL}: control: the mode dial 0x02021901 answers 0x${dial.toString(16)}`);
  } finally { pl.close_session(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv[2] ?? 'all';
  partNamed(which, ['all', 'units', 'session']);
  let failed = 0;
  for (const [name, fn] of [['units', multiselUnits], ['session', multiselSession]]) {
    if (which !== 'all' && which !== name) continue;
    const r = await fn();
    console.log(`E147's multi-selector, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
