// The SCPU interface of the boards before the OM-1 (src/fw/board.mjs FAMILIES.E118 and E144 scpu; docs/model-survey.md
// finding 204): the event word 0x50 with five port words 0x58..0x68 on IRQ 117 (E118 family) or 166 (E144 family), and
// the two alarm channels 0x6c..0x88 with the status word 0x4c on IRQ 118 or 167.
//   scpuOldUnits    without firmware, a child per board (E122, E144, E139 with the sub-CPU's message port 3): a port's
//                   level in bit 31, a change either way its event bit and the IRQ line, the init's 31 clears all five,
//                   a sixth port, an event bit past the fifth and a levels word with one are bus errors; the alarms as
//                   E122's functions write them: set, start (control 3), the count, the IRQ, the handler's `and -3` that
//                   leaves control 1, a channel at rest there giving no second alarm, the set's 1 over 1, a second alarm
//                   from it, E148's `and -4`, a stop, a stopped channel at rest; refused: the start with argument 0 of a
//                   channel at rest, 3 before the handler, compare 0, control bit 2, a write of the count
//   scpuOldImages   (firmware, all 19 bodies) facts-controls.mjs scpuPort and scpuAttachSites on each image: the IRQs of
//                   the body's board at level 5, the alarm handler's masks on the control words (-3; E148 -4), and
//                   E143's, E146's and E147's answer the one models.mjs has by hand. Controls: an image without the
//                   attach, without the reader and with a second reader is refused
//   scpuOldSession  (firmware, OM_EMU_MODEL: E122, E144) S1 pressed and released in a session: the event IRQ's handler
//                   entered once each, the event byte stored, UI_IN's callback run from the handler, the codes 0x0100
//                   posted; a 1 s alarm through the firmware's own set and start: nothing at 0.9 s, then the alarm IRQ's
//                   handler once, its callback once, control 1 left; the same again from there. Controls: a channel set
//                   and not started gives none; the mutant no-scpuport posts the same codes with no interrupt and
//                   leaves the event byte as it was
//   node emu/test/test_scpuold.mjs [--images | --session]      (--session: OM_EMU_MODEL=E122 or E144)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
const h8 = (x) => '0x' + (x >>> 0).toString(16).padStart(8, '0');
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };

const BOARDS = ['E122', 'E144', 'E139'];
export function scpuOldUnits() {
  const out = { checks: 0, bad: [] };
  for (const model of BOARDS) {
    const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: model }, encoding: 'utf8' });
    let res = null;
    try { res = JSON.parse(r.stdout.trim().split('\n').pop() ?? ''); } catch { /* reported below */ }
    if (r.status === 0 && Number.isInteger(res?.checks)) { out.checks += res.checks; out.bad.push(...res.bad.map((b) => `${model}: ${b}`)); } else {
      out.checks++; out.bad.push(`the ${model} child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`);
    }
  }
  return out;
}

async function child() {
  const t = tester(), { ok } = t;
  const { createMachine, SCPU_DOORBELL } = await import('../src/machine.mjs');
  const { SET_INPUTS } = await import('../src/dev/scpu.mjs');
  const { BUS } = await import('../src/core/mem.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { events: ev, timers: tm } = BOARD.scpu, SEC = 1e9;
  const refused = (fn) => { try { fn(); return false; } catch (e) { if (e === BUS) return true; throw e; } };
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { scpu, intc, clock } = m.devices;
  const rd = (o) => scpu.read(o, 4, false), wr = (o, v) => scpu.write(o, v, 4, false);
  // the ports. The bell's levels hold the message port's bit (E139), whose level is the sub-CPU's, high from the start
  const held = ev.message === undefined ? 0 : 1 << ev.message, bell = (v) => scpu.doorbell(SCPU_DOORBELL, ((SET_INPUTS << 24) | v | held) >>> 0, 4, false);
  const levels = () => Array.from({ length: 5 }, (_, k) => (rd(0x58 + 4 * k) >>> 31) << k).reduce((a, b) => a | b), irq = () => intc.line[ev.irq];
  ok(levels() === held && rd(0x50) === 0 && irq() === 0, `at rest: levels ${levels()}, events ${rd(0x50)}, line ${irq()}`);
  bell(0b10010);
  ok(levels() === (0b10010 | held) && rd(0x50) === 0b10010 && irq() === 1, `ports 1 and 4 high: levels ${levels()}, events ${rd(0x50)}, line ${irq()}`);
  wr(0x50, 0b10000);
  ok(rd(0x50) === 0b00010 && irq() === 1, 'a write clears the bit it names, the line stays');
  wr(0x50, 0b00010);
  ok(rd(0x50) === 0 && irq() === 0, 'the line falls with the last event');
  bell(0b10000);
  ok(rd(0x50) === 0b00010 && irq() === 1 && levels() === (0b10000 | held), 'port 1 low: a falling level sets its event too');
  wr(0x50, 31);
  ok(rd(0x50) === 0 && irq() === 0, "the init's 31 clears them");
  ok(refused(() => wr(0x50, 0x20)) && refused(() => bell(0x20)) && refused(() => rd(0x50 + 0x1c - 0x80)), 'a sixth event bit, a sixth level and an offset outside the window are bus errors');
  ok(rd(0x54) === 0 && (wr(0x54, 31), rd(0x54) === 31), 'the latch word 0x54 is storage');
  // the alarms, as the set, the start, the stop and the IRQ handler write them
  const line = () => intc.line[tm.irq], words = (c) => [rd(c.done), rd(0x4c), rd(c.ctl), rd(c.count), line()].join(' ');
  const set = (c, s) => { wr(c.compare, s); wr(c.ctl, rd(c.ctl) & ~4); };
  const start = (c, n, arg = 1) => { wr(c.done, 1); wr(0x4c, rd(0x4c) | 1 << n); wr(c.ctl, rd(c.ctl) | 1 | arg << 1); };
  const handler = (c, n, mask) => { wr(c.done, 1); wr(0x4c, rd(0x4c) | 1 << n); if (!(rd(c.ctl) & 4)) wr(c.ctl, rd(c.ctl) & mask); };
  const after = (ns) => clock.advance(clock.t + ns);
  ok(JSON.stringify(tm.channels) === JSON.stringify([0x6c, 0x7c].map((b) => ({ compare: b, count: b + 4, ctl: b + 8, done: b + 12 }))), 'the channels at 0x6c and 0x7c');
  for (const [n, c] of tm.channels.entries()) {
    const name = `alarm ${'AB'[n]}`, bit = 1 << n, fired = () => scpu.alarms[n].fired;
    set(c, 1); start(c, n);
    ok(words(c) === '0 0 3 1 0', `${name}: started, 1 s left: ${words(c)}`);
    after(SEC - 1);
    ok(line() === 0 && fired() === 0, `${name}: 1 ns before its time, no interrupt`);
    after(1);
    ok(words(c) === `1 ${bit} 3 0 1`, `${name}: at 1 s: ${words(c)}`);
    ok(refused(() => wr(c.ctl, 3)), `${name}: a start before the handler is a bus error`);
    handler(c, n, -3);
    ok(words(c) === '0 0 1 0 0', `${name}: the handler leaves control 1: ${words(c)}`);
    after(10 * SEC);
    ok(words(c) === '0 0 1 0 0' && fired() === 1, `${name}: at rest there it gives no second alarm: ${words(c)}, fired ${fired()}`);
    ok(refused(() => start(c, n, 0)), `${name}: at rest, the start with argument 0 is a bus error`);
    set(c, 2);
    ok(words(c) === '0 0 1 0 0', `${name}: set again it does not run: ${words(c)}`);
    start(c, n);
    ok(words(c) === '0 0 3 2 0', `${name}: started from control 1: ${words(c)}`);
    after(2 * SEC);
    ok(words(c) === `1 ${bit} 3 0 1` && fired() === 2, `${name}: a second alarm: ${words(c)}`);
    handler(c, n, -4);
    ok(words(c) === '0 0 0 0 0', `${name}: E148's handler leaves control 0: ${words(c)}`);
    set(c, 5); start(c, n); after(1.5 * SEC); wr(c.ctl, rd(c.ctl) & -4); after(10 * SEC);
    ok(words(c) === '0 0 0 4 0' && fired() === 2, `${name}: stopped at 1.5 s of 5: ${words(c)}`);
    set(c, 0);
    ok(refused(() => wr(c.ctl, 3)) && refused(() => wr(c.ctl, 4)) && refused(() => wr(c.count, 1)), `${name}: compare 0, control bit 2 and a write of the count are bus errors`);
    set(c, 1); start(c, n); after(SEC); handler(c, n, -3); wr(c.ctl, rd(c.ctl) & -4);
    ok(rd(c.ctl) === 0, `${name}: a stop of a channel at rest clears it`);
    // the power-off's start with argument 0, of a channel not at rest: it ends with no interrupt
    set(c, 1); start(c, n, 0);
    ok(words(c) === '0 0 1 1 0', `${name}: started with argument 0: ${words(c)}`);
    after(SEC);
    ok(rd(c.done) === 1 && line() === 0, `${name}: it ends with no interrupt: ${words(c)}`);
    wr(c.done, 1); wr(0x4c, bit); wr(c.ctl, 0);
  }
  console.log(JSON.stringify({ checks: t.checks, bad: t.bad }));
}

const HAND = ['E143', 'E146', 'E147'], OLD = ['E118', 'E120', 'E122', 'E125', 'E129', 'E130', 'E132', 'E133', 'E134', 'E137', 'E139', 'E140', 'E142', 'E144', 'E145', 'E148'];
export async function scpuOldImages() {
  const t = tester(), { ok } = t;
  const fs = await import('node:fs');
  const { REPO } = await import('../checks/lib/env.mjs');
  const { expandBlobs } = await import('../src/fw/expand.mjs');
  const { scpuPort, scpuAttachSites } = await import('../src/fw/facts-controls.mjs');
  const { findBytes, imageBase, le32 } = await import('../src/fw/facts-scan.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { boardOf } = await import('../src/fw/board.mjs');
  const refusal = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
  for (const model of [...OLD, ...HAND]) {
    const x = expandBlobs(new Uint8Array(fs.readFileSync(`${REPO}/${romPath(MODELS[model])}`))), img = x.image ?? x, { events: ev, timers: tm } = boardOf(model).scpu;
    const at = { ports: 0x98E00000 + ev.ports, irq: ev.irq, alarm: tm.irq };
    let p, s;
    try { p = scpuPort(img, at); s = scpuAttachSites(img, ev.irq, tm.irq); } catch (e) { ok(false, `${model}: ${e.message}`); continue; }
    if (HAND.includes(model)) { ok(JSON.stringify(p) === JSON.stringify(MODELS[model].scpu_port), `${model}: ${JSON.stringify(p)}, models.mjs ${JSON.stringify(MODELS[model].scpu_port)}`); continue; }
    ok(p.irq[1] === 5 && s.alarms.level === 5, `${model}: levels ${p.irq[1]} and ${s.alarms.level}, want 5`);
    // the alarm handler's masks: `mov CTL,a0; mov (a0),d0; and imm32,d0` within it
    const h = s.alarms.handler - imageBase(img).base, code = img.subarray(h, h + 0x100), dv = new DataView(code.buffer, code.byteOffset, code.length);
    const masks = tm.channels.map(({ ctl }) => findBytes(code, [0xfc, 0xdc, ...le32(0x98E00000 + ctl), 0x70, 0xfc, 0xe0]).map((o) => dv.getInt32(o + 9, true)));
    ok(JSON.stringify(masks) === JSON.stringify(model === 'E148' ? [[-4], [-4]] : [[-3], [-3]]), `${model}: the alarm handler's masks on the control words: ${JSON.stringify(masks)}`);
    if (model !== 'E122') continue;
    const head = [0xfc, 0xa4, ...le32(at.ports), 0xf8, 0xc4, 0x1f], reader = findBytes(img, head)[0];
    const cut = (o, b) => { const c = img.slice(); c.set(b, o); return refusal(() => scpuPort(c, at)); };
    ok(/0 places attach/.test(cut(s.at, [0xcb])), `control: the attach gone: ${cut(s.at, [0xcb])}`);
    ok(/0 readers/.test(cut(reader, [0xcb])), `control: the port reader gone: ${cut(reader, [0xcb])}`);
    ok(/2 readers/.test(cut(reader + 0x1000, head)), `control: a second port reader: ${cut(reader + 0x1000, head)}`);
  }
  return t;
}

// disassembly notation. byte: the event byte the handler stores (a data address)
const BODIES = {
  E122: { irqs: [117, 118], handler: 0x5005c6b0, callback: 0x5017afd6, byte: 0xa1c38acc, alarm: 0x5005c6f2, set: 0x5005c4e5, start: 0x5005c56f, count: 0x5005c67f },
  E144: { irqs: [166, 167], handler: 0x50047d95, callback: 0x50111561, byte: 0xa267a368, alarm: 0x50047ddb, set: 0x50047bd6, start: 0x50047c60, count: 0x50047d70 },
};
export async function scpuOldSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs'), B = BODIES[MODEL];
  if (!B) throw new Error(`${MODEL}: test_scpuold.mjs has its addresses for ${Object.keys(BODIES).join(' and ')}`);
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { disasm, runtime } = await import('../src/lab/hle.mjs');
  const ctl = 0x74, base = 0x98E00000;
  const run = (mutant, act) => {
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    try { return act(pl, pl.session, pl.session.lab); } finally { pl.close_session(); }
  };
  const keys = (s, lab, seen) => ['down', 'up'].map((to) => {
    const c0 = lab.uiin_codes.length, k0 = seen.length;
    s.key('s1', to);
    s.idle_slice(lab.lab_time() + 50e6);
    return { codes: lab.uiin_codes.slice(c0).map(([, c]) => c & 0x1ffffff), seen: seen.slice(k0), byte: lab.sim.read(B.byte, 1)[0] };
  });
  const watch = (lab) => {
    const seen = [];
    for (const [name, a] of [['handler', B.handler], ['callback', B.callback], ['alarm', B.alarm]]) lab.observe(a, (l, r) => seen.push(name === 'callback' ? `callback from ${h8(disasm(r.mdr >>> 0) & ~0xff)}` : name), `obs-test-${name}`);
    return seen;
  };
  run(null, (pl, s, lab) => {
    const { scpu } = lab.sim.m.devices, rd = (o) => scpu.read(o, 4, true), used = pl.stand_ins_in_use();
    ok([BOARD.scpu.events.irq, BOARD.scpu.timers.irq].join() === B.irqs.join(), `${MODEL}: IRQs ${BOARD.scpu.events.irq} and ${BOARD.scpu.timers.irq}`);
    ok(['H-SCPUIRQ', 'H-UIINPORT', 'H-SCPUPORT'].every((x) => used.includes(x)), `${MODEL}: the stand-ins of the port path are reported`);
    lab.sim.write(B.byte, new Uint8Array(1));
    const seen = watch(lab), [down, up] = keys(s, lab, seen), page = h8(B.handler & ~0xff);
    for (const [r, code, what] of [[down, 0x100, 'pressed'], [up, 0x10100, 'released']]) {
      ok(r.seen.length === 2 && r.seen[0] === 'handler' && r.seen[1].startsWith('callback from ') && [page, h8((B.handler & ~0xff) + 0x100)].includes(r.seen[1].slice(14)), `${MODEL}: S1 ${what}: IRQ ${B.irqs[0]}'s handler, then UI_IN's callback from it: ${r.seen.join(', ')}`);
      ok(r.codes.length === 1 && r.codes[0] === code, `${MODEL}: S1 ${what} posts ${code.toString(16)}: ${r.codes.map((c) => c.toString(16))}`);
    }
    ok(down.byte === 2, `${MODEL}: the handler stored the event byte: ${down.byte}`);
    // the alarm: channel A, its callback the driver's own reader of A's count (a leaf)
    let called = 0;
    lab.observe(B.count, () => { called++; }, 'obs-test-count');
    const set = (sec) => lab.call(B.set, { d0: sec, d1: 0, a0: runtime(B.count) }, null, null, 20000), wait = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6);
    const n = () => `${seen.filter((x) => x === 'alarm').length}/${called}/${rd(ctl)}`;
    seen.length = 0;
    set(1); wait(1300);
    ok(n() === '0/0/0', `${MODEL}: control: a channel set and not started: [handler / callback / control] ${n()}`);
    for (const k of [1, 2]) {
      set(1); lab.call(B.start, { d0: 1 }, null, null, 20000);
      wait(900);
      ok(n() === `${k - 1}/${k - 1}/3`, `${MODEL}: alarm ${k} at 0.9 s: ${n()}`);
      wait(200);
      ok(n() === `${k}/${k}/1` && rd(0x78) === 0 && rd(0x4c) === 0, `${MODEL}: alarm ${k} at 1.1 s: IRQ ${B.irqs[1]}'s handler and the callback once, control 1 left: ${n()}, done ${rd(0x78)}, status ${rd(0x4c)}`);
    }
    wait(3000);
    ok(n() === '2/2/1', `${MODEL}: no alarm from the channel at rest: ${n()}`);
    ok(lab.sim.read(base + ctl, 4)[0] === 1, `${MODEL}: the word reads 1 in the window too`);
  });
  run('no-scpuport', (pl, s, lab) => {
    lab.sim.write(B.byte, new Uint8Array(1));
    const seen = watch(lab), r = keys(s, lab, seen), used = pl.stand_ins_in_use();
    ok(!used.includes('H-SCPUPORT') && r.flatMap((x) => x.codes).join() === `${0x100},${0x10100}`, `${MODEL}: control no-scpuport: the codes come by S-KEYBITS: ${r.flatMap((x) => x.codes).map((c) => c.toString(16))}`);
    ok(r.every((x) => x.seen.length === 0 && x.byte === 0), `${MODEL}: control no-scpuport: no interrupt, the event byte untouched: ${JSON.stringify(r)}`);
  });
  return t;
}

if (process.argv[1] === SELF) {
  const a = process.argv[2];
  if (a === '--child') await child();
  else {
    const r = a === '--images' ? await scpuOldImages() : a === '--session' ? await scpuOldSession() : scpuOldUnits();
    r.bad.forEach((x) => console.log('  ', x));
    console.log(`the SCPU's events and alarms before the OM-1 (${a ?? 'units'}): ${r.checks - r.bad.length}/${r.checks}`);
    process.exit(r.bad.length ? 1 : 0);
  }
}
