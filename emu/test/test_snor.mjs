#!/usr/bin/env node
// The serial NOR flash's read DMA (src/dev/snor.mjs S-SNOR, A-SNORRATE; docs/hle-gaps/4.6.md 4.6.34).
//   snorUnits   (firmware-free) the ten registers of the driver's read programmed in its order: the start's bit reads 1 for
//               the length's time at the rate and no byte is in RAM before it, then the bytes, the done bit and IRQ 238 are
//               there, and a 1 written to the done bit takes both away; the chip's layout (the head and the tail given, or
//               read as erased and counted, the body from 0x20); a snapshot taken in a read restores it. Controls: a start
//               without one of the words, with the write's set-up, in a read, with the unit off, past the chip's end or to
//               an address off 16 bytes is refused, as are the command unit's runs, an unknown offset, a halfword and a
//               debugger write; and without the machine's option the address is not the device's
//   snorForm    (E143, E146 and E147, the images alone, those that are on disk) the driver's read function names the same
//               registers in the same order on the three, with the set-up words the device asks for; the rule
//               src/fw/facts.mjs snorPoll reads its wait once on each, with the device's three registers, and reads none
//               on an image with a byte of the wait changed (the control)
//   loaderSession  (the process's model, E143, E146 or E147) a play session with --loader native: the ten sections' ranges
//               hold 0xa5 before their load and the image's bytes at its end, the loads are bootLoads' in order, each
//               section's constructors run after its load, once, on CPU 0 (section 8's on CPU 1), the stages' ready word
//               and the copied mask are full (0x3ff), the stand-ins it replaces are not in use, and the menu draws the
//               frame the default session draws. Controls: the default session has no such device and lists the
//               replaced stand-ins; without the device (the mutant loader-nosnor) core 2 stops at the read's first
//               register; --cpu1 stand-in is refused
//   node emu/test/test_snor.mjs [--units | --session]
import fs from 'node:fs';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { SNOR_SIZE, RATE } from '../src/dev/snor.mjs';
import { snorPoll } from '../src/fw/facts.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { notRun } from './testrun.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function snorUnits() {
  const t = tester(), { ok } = t;
  const rom = Uint8Array.from({ length: 0x4000 }, (_, i) => (i * 7 + (i >> 8)) & 0xff), RAM = 0xA1000000;
  const tail = Uint8Array.from({ length: 32 }, (_, i) => 0x40 + i);
  const plain = createMachine({ rom, insnLimit: 0 });
  const absent = () => { try { return plain.dbgRead(0x98D002F0, 4) === null; } catch (e) { return e.code === 'E14'; } };
  ok(plain.devices.snor === undefined && absent(), 'without the option the machine has no such device');
  const m = createMachine({ rom, insnLimit: 0, snor: { tail } }), { snor: u, intc, clock } = m.devices, irq = () => intc.line[238] === 1;
  m.stderr = () => {};
  const wr = (o, v, w = 4) => u.write(o, v, w, false), rd = (o) => u.read(o, 4, false);
  const refused = (f) => { try { f(); return false; } catch (e) { if (e !== BUS) throw e; return true; } };
  // the driver's order (0x50001c4a..0x50001c9d)
  const words = (offset, ram, len) => [[0x200, 1], [0x428, 20], [0x48c, 1], [0x310, 0x12010], [0x268, 0x3016c], [0x270, 0x108], [0x274, 0x3ff], [0x308, len], [0x314, offset], [0x320, 0], [0x324, ram]];
  const setup = (offset, ram, len, change = {}) => { for (const [o, v] of words(offset, ram, len)) if (change[o] !== null) wr(o, change[o] ?? v); };
  const go = () => wr(0x2f0, 1), ram = (a, n) => m.dbgRead(a, n), ends = () => { clock.advance(u.due, false); wr(0x300, 1); wr(0x200, 0); };
  ok(!irq() && rd(0x2f0) === 0 && rd(0x300) === 0, 'at rest');

  setup(0x1020, RAM, 0x1000);
  const t0 = clock.t, end = t0 + 0x1000 * 1e9 / RATE;
  go();
  ok(rd(0x2f0) === 1 && rd(0x300) === 0 && u.due === end, `the start: busy until ${end} (${u.due})`);
  ok(refused(go) && refused(() => wr(0x308, 16)) && refused(() => wr(0x200, 0)), 'a second start, a set-up word and the unit off are refused in a read');
  const snap = m.snapshot();
  clock.advance(end - 1, false);
  ok(rd(0x2f0) === 1 && !irq() && ram(RAM, 0x1000).every((b) => b === 0), 'one ns before the end: busy, no byte in RAM, no interrupt');
  clock.advance(end, false);
  ok(rd(0x2f0) === 0 && rd(0x300) === 1 && irq(), 'the end: not busy, done, IRQ 238');
  ok(same(ram(RAM, 0x1000), rom.subarray(0x1000, 0x2000)), 'the bytes: the chip\'s offset is the body\'s plus 0x20');
  ok(ram(RAM + 0x1000, 16).every((b) => b === 0) && same(ram(0x61000000, 16), rom.subarray(0x1000, 0x1010)), 'nothing past the length; the cached view shows them');
  wr(0x300, 0);
  ok(rd(0x300) === 1 && irq(), 'a 0 written to the done bit leaves it');
  wr(0x300, 1); wr(0x200, 0);
  ok(rd(0x300) === 0 && !irq() && u.runs === 1 && u.log[0].offset === 0x1020 && u.log[0].len === 0x1000 && u.log[0].ram === RAM, 'a 1 clears it and the interrupt');
  m.restore(snap);
  ok(rd(0x2f0) === 1 && u.due === end && ram(RAM, 16).every((b) => b === 0) && u.log.length === 0, 'the snapshot: in the read again');
  ends();
  ok(same(ram(RAM, 0x1000), rom.subarray(0x1000, 0x2000)), 'and it ends the same');

  setup(SNOR_SIZE - 32, RAM + 0x2000, 32); go(); ends();
  ok(same(ram(RAM + 0x2000, 32), tail) && u.blank === 0, 'the chip\'s last 32 bytes are the tail given');
  setup(0, RAM + 0x3000, 64); go(); ends();
  ok(ram(RAM + 0x3000, 32).every((b) => b === 0xff) && same(ram(RAM + 0x3020, 32), rom.subarray(0, 32)) && u.blank === 32, `the head not given reads erased and is counted (${u.blank})`);

  const no = (what, offset, to, len, change) => { setup(offset, to, len, change); ok(refused(go) && rd(0x2f0) === 0, `refused: ${what}`); };
  const n = u.runs;
  wr(0x200, 1); ok(refused(go), 'refused: nothing written since the last start');
  for (const o of [0x48c, 0x310, 0x268, 0x270, 0x274, 0x320, 0x308, 0x314, 0x324]) {
    u.written.clear();
    no(`+0x${o.toString(16)} not written`, 0x20, RAM, 64, { [o]: null });
  }
  no('the write\'s direction', 0x20, RAM, 64, { 0x310: 0x10010 });
  no('the write\'s opcode', 0x20, RAM, 64, { 0x268: 0x30534 });
  no('the unit off', 0x20, RAM, 64, { 0x200: 0 });
  no('past the chip\'s end', SNOR_SIZE - 32, RAM, 64);
  no('a RAM address off 16 bytes', 0x20, RAM + 8, 64);
  no('a RAM address that is not DRAM', 0x20, 0x97F00000, 64);
  no('no length', 0x20, RAM, 0);
  ok(u.runs === n, 'none of them ran');
  ok([21, 28, 2].every((v) => refused(() => wr(0x428, v))) && !refused(() => wr(0x428, 0)) && rd(0x428) === 0, 'the command unit\'s runs are refused');
  ok(refused(() => wr(0x400, 0x306)) && refused(() => rd(0x410)) && refused(() => wr(0x308, 64, 2)) && refused(() => u.write(0x308, 64, 4, true)), 'an unknown offset, a halfword and a debugger write are refused');
  return t;
}

// the driver's read function: from its unit-on store back to its head's `mov a0,d3; cmp 4,d3`
const READ_HEAD = [0xf1, 0xd3, 0xaf, 0x04];
const SETUP_WORDS = [0x12010, 0x3016c, 0x108, 0x3ff];
export function snorForm() {
  const t = tester(), { ok } = t, u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  const found = {};
  for (const code of ['E143', 'E146', 'E147']) {
    const file = new URL(`../../${romPath(MODELS[code])}`, import.meta.url);
    if (!fs.existsSync(file)) { notRun(`the read driver's form on ${code}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), p = snorPoll(img);
    ok(p !== null && p.start === 0x98D002F0 && p.done === 0x98D00300 && p.unit === 0x98D00200, `${code}: snorPoll ${JSON.stringify(p)}`);
    if (p === null) continue;
    const at = p.loop - 0x50000000, regs = [], from = at - 0x267, to = at;       // (the read's head lies 0x267 before the wait: E143 0x50001c23)
    ok(READ_HEAD.every((b, i) => img[from + i] === b), `${code}: the read's head at 0x${(0x50000000 + from).toString(16)}: ${[...img.subarray(from, from + 4)].map((b) => b.toString(16))}`);
    for (let o = from; o < to; o++) if ((u32(img, o) & 0xFFFFF000) >>> 0 === 0x98D00000) regs.push(u32(img, o) & 0xfff);
    const imm = SETUP_WORDS.map((w) => { for (let o = from; o < from + 0x80; o++) if ((w > 0xffff ? u32(img, o) : img[o] | img[o + 1] << 8) === w) return true; return false; });
    ok(imm.every(Boolean), `${code}: the set-up words ${imm}`);
    found[code] = regs;
    const other = img.slice(0, 0x10000); other[at] ^= 1;
    ok(snorPoll(other) === null, `${code}: control: the wait changed is not read`);
  }
  const want = [0x200, 0x428, 0x48c, 0x310, 0x268, 0x270, 0x274, 0x308, 0x314, 0x320, 0x324, 0x2f0, 0x2f0];
  for (const [code, regs] of Object.entries(found)) ok(same(regs.slice(0, want.length), want) && same(regs, Object.values(found)[0]), `${code}: the read's registers ${regs.map((x) => x.toString(16))}`);
  t.bodies = Object.keys(found);
  return t;
}

const REPLACED = ['H-CPU2LOADER', 'H-CPU1SEG8', 'H-SEG910', 'S-BOOTSTAGE', 'S-SECLOADED', 'S-STAGE9'];
export async function loaderSession() {
  const t = tester(), { ok } = t;
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { Snor } = await import('../src/dev/snor.mjs');
  const { bootLoads, POISON } = await import('../src/fw/sections.mjs');
  const { sectionsFact } = await import('../src/lab/sim.mjs');
  const { bootFacts } = await import('../src/lab/menu.mjs');
  const { LOADER_STAND_INS } = await import('../src/lab/loader.mjs');
  const rom = loadImage(), f = sectionsFact(), plan = bootLoads(rom, IMAGE_BASE, f).sections, h = (v) => '0x' + (v >>> 0).toString(16);
  const quiet = { say: () => {} };
  const menu = (s) => { const r = s.step('menu'); return r.ok ? `${r.gui} ${r.frame}` : `failed: ${r.error}`; };

  // the RAM around each read, as the device ends it
  const reads = [], complete = Snor.prototype.complete;
  Snor.prototype.complete = function (at) {
    const p = this.due > at ? null : this.pending, before = p && this.m.dbgRead(p.ram, p.len);
    complete.call(this, at);
    if (p) reads.push({ ...p, clean: before.every((b) => b === POISON), bytes: this.m.dbgRead(p.ram, p.len) });
  };
  let native = null;
  const s = await openSession({ ...quiet, loader: 'native' });
  try {
    const ses = s.player.session;
    if (!ses) { ok(false, `${MODEL}: no session after the open: ${s.first?.error ?? 'none'}`); return t; }
    const lab = ses.lab, L = ses.loader, loads = reads.filter((r) => r.len !== 32), phys = (a) => a % 2 ** 29;
    // each section's reads (the driver ends one at a multiple of 8 MiB in the chip and starts the next there)
    const sections = plan.map(({ start, end }) => loads.filter((r) => phys(r.ram) >= phys(start) && phys(r.ram) < phys(end)));
    ok(reads.length === loads.length + 1 && reads.findIndex((r) => r.len === 32) === 2, `${MODEL}: ${reads.length} reads, the 32 bytes at the chip's end after section 2`);
    ok(loads.every((r) => Math.floor(r.offset / 0x800000) === Math.floor((r.offset + r.len - 1) / 0x800000)), `${MODEL}: no read goes across a multiple of 8 MiB`);
    plan.forEach(({ n, start, end }, i) => {
      let at = start;
      const good = sections[i].length > 0 && sections[i].every((r) => {
        const o = at - IMAGE_BASE, is = phys(r.ram) === phys(at) && r.clean && same(r.bytes, rom.subarray(o, o + r.len));
        at += r.len;
        return is;
      });
      ok(good && at === end, `${MODEL}: section ${n}: ${h(start)}..${h(end)}, read ${sections[i].map((r) => `${h(r.ram)}+${h(r.len)}, 0xa5 before ${r.clean}`)}`);
    });
    ok(JSON.stringify(L.loads().map((x) => [x.n, x.start, x.end])) === JSON.stringify(plan.map((x) => [x.n, x.start, x.end])), `${MODEL}: the loads are bootLoads'`);
    const stage = lab.sim.u32(bootFacts().stage), mask = lab.sim.u32(f.copied);
    ok(stage === 0x3ff && mask === 0x3ff, `${MODEL}: the stage word ${h(stage)}, the copied mask ${h(mask)}`);
    // the constructors: each once, in its tables' order, after its own section's load
    const tables = L.tables(), ran = L.ctors.map(([fn]) => Number(fn)), first = [2, 6, 7].map((n) => sections[n - 1].at(-1).t1_ns);
    let k = 0;
    const after = tables.slice(0, 3).every((fns, i) => fns.every(() => L.ctors[k++][1] > first[i]));
    ok(ran.join() === tables.slice(0, 3).flat().join() && after && new Set(ran).size === ran.length, `${MODEL}: CPU 0 ran ${ran.length} constructors of ${tables.slice(0, 3).flat().length}, each after its section's load ${after}`);
    ok(ses.cpu1.seg8.map(Number).join() === tables[3].join(), `${MODEL}: CPU 1 ran ${ses.cpu1.seg8}`);
    ok(L.tail !== null && L.tail > loads.at(-1).t1_ns && L.t[0] < loads[0].t0_ns, `${MODEL}: the task's end at ${L.tail}`);
    // after it the task prints on the debug UART itself: core 2's mark at its entry, then its one line
    const said = lab.sim.m.devices.uart.lines.filter(([core]) => core === 2).map(([, text]) => text);
    ok(said.length === 2 && said[0] === '2' && /^\w+\n$/.test(said[1]), `${MODEL}: core 2's prints ${JSON.stringify(said)}`);
    const used = s.player.stand_ins_in_use();
    ok(LOADER_STAND_INS.every((x) => used.includes(x)) && !REPLACED.some((x) => used.includes(x)), `${MODEL}: the stand-ins ${used.filter((x) => REPLACED.includes(x) || LOADER_STAND_INS.includes(x))}`);
    native = menu(s);
    console.log(`${MODEL}: the ten sections in ${loads.length} reads and ${((loads.at(-1).t1_ns - loads[0].t0_ns) / 1e6).toFixed(1)} ms of lab time, the phase ${((L.t[1] - L.t[0]) / 1e6).toFixed(1)} ms, ${ran.length} + ${ses.cpu1.seg8.length} constructors; core 2 ${ses.cpu2.cores.state().insns} instructions`);
  } finally { s.close?.(); Snor.prototype.complete = complete; }

  const d = await openSession(quiet);
  try {
    const used = d.player.stand_ins_in_use(), shown = menu(d);
    ok(d.player.session.lab.sim.m.devices.snor === undefined && d.player.session.loader === null, `${MODEL}: control: the default session has no such device`);
    ok(REPLACED.slice(0, 5).every((x) => used.includes(x)) && !LOADER_STAND_INS.some((x) => used.includes(x)), `${MODEL}: control: the default session's stand-ins`);
    ok(native === shown && /MENU/.test(shown), `${MODEL}: the menu: ${native}, the default session's ${shown}`);
  } finally { d.close?.(); }

  const env = { rom, resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const fails = (opts) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, loader: 'native', ...opts }, env);
    try { pl.open_session(); pl.close_session(); return 'opened'; } catch (e) { return e.message; }
  };
  const none = fails({ x_mutant: 'loader-nosnor' }), one = fails({ cpu1: 'stand-in' });
  ok(/98d00200/i.test(none), `${MODEL}: control: without the device: ${none.slice(0, 300)}`);
  ok(/needs CPUs 2 and 1 native/.test(one), `${MODEL}: control: CPU 1 stood in: ${one.slice(0, 200)}`);
  return t;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let bad = 0;
  const session = process.argv.includes('--session');
  for (const [name, f] of session ? [['session', loaderSession]] : [['units', snorUnits], ...(process.argv.includes('--units') ? [] : [['form', snorForm]])]) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}${r.bodies ? ` (${r.bodies.join(', ')})` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
