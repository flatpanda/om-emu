#!/usr/bin/env node
// The serial NOR flash's read DMA (src/dev/snor.mjs S-SNOR, A-SNORRATE; docs/hle-gaps/4.6.md 4.6.34).
//   snorUnits   (firmware-free) the ten registers of the driver's read programmed in its order: the start's bit reads 1 for
//               the length's time at the rate and no byte is in RAM before it, then the bytes, the done bit and IRQ 238 are
//               there, and a 1 written to the done bit takes both away; the chip's layout (the head and the tail given, or
//               read as erased and counted, the body from 0x20); a snapshot taken in a read restores it. Controls: a start
//               without one of the words, with the write's set-up, in a read, with the unit off, past the chip's end or to
//               an address off 16 bytes is refused, as are the command unit's runs, an unknown offset, a halfword and a
//               debugger write; and without the machine's option the address is not the device's
//               A read the lab holds at its start stays busy with no byte until its release, and takes its length from there
//   stagedUnits (firmware-free) the fetch guard of the sections still to load: an instruction with a byte in one is
//               refused with the section named, in both DRAM views; the part that has come and the bytes beside it run
//   snorForm    (E143, E146 and E147, the images alone, those that are on disk) the driver's read function names the same
//               registers in the same order on the three, with the set-up words the device asks for; the rule
//               src/fw/facts.mjs snorPoll reads its wait once on each, with the device's three registers, and reads none
//               on an image with a byte of the wait changed (the control)
//   loaderSession  (the process's model, E143, E146 or E147) a play session with --loader native: the ten sections' ranges
//               hold 0xa5 before their load and the image's bytes at its end, the loads are bootLoads' in order, each
//               section's constructors run after its load, once, on CPU 0 (section 8's on CPU 1), the stages' ready word
//               and the copied mask are full (0x3ff), the stand-ins it replaces are not in use, and the menu draws the
//               frame the default session draws. The loads run beside CPU 0's start: its three waits are for the stages
//               1..4, 7 and 10, sections 5 to 7 load beside the display's start and the settings store, 8 to 10 from the
//               application's start on, and the play application starts after them; cores 1's and 3's accesses are still
//               recorded after the debug block's window, open over the loads, is shut. Controls: with the mutant loader-all the display's start
//               waits for the ten; with loader-soon the open of E143 ends in the application's power-on state, where
//               the display has no picture (E146's passes it by where its frame falls, and E147's since the eye sensor's
//               driver polls at the start, docs/hle-gaps/4.7.md 4.7.72); the default session has no such device and lists the
//               replaced stand-ins; without the device (the mutant loader-nosnor) core 2 stops at the read's first
//               register; --cpu1 stand-in is refused
//   node emu/test/test_snor.mjs [--units | --session]
import fs from 'node:fs';
import { createMachine, UnloadedCode } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { SNOR_SIZE, RATE } from '../src/dev/snor.mjs';
import { snorPoll } from '../src/fw/facts.mjs';
import { BootLoader, stagedSections } from '../src/lab/loader.mjs';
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

  // a read the lab holds at its start (H-LOADHOLD): busy, no end and no byte until release() finds it no longer held
  let hold = true, ended = null;
  u.held = () => hold; u.onEnd = (r) => { ended = [r.ram, ram(r.ram, 4).every((b) => b === 0)]; };
  setup(0x1020, RAM + 0x4000, 64); go();
  clock.advance(clock.t + 1e9, false);
  u.release();
  ok(rd(0x2f0) === 1 && rd(0x300) === 0 && u.due === Infinity && refused(go) && refused(() => wr(0x308, 16)) && ram(RAM + 0x4000, 64).every((b) => b === 0), 'a held read: busy for a second, no byte, a second start refused');
  hold = false; u.release();
  const from = clock.t;
  ok(u.due === from + 64 * 1e9 / RATE && ended === null, `released: due at its length's time from there (${u.due - from})`);
  u.release();
  ok(u.due === from + 64 * 1e9 / RATE, 'a second release leaves it');
  ends();
  ok(rd(0x2f0) === 0 && same(ram(RAM + 0x4000, 64), rom.subarray(0x1000, 0x1040)) && same(ended, [RAM + 0x4000, true]) && u.log.at(-1).t0_ns === from, 'its end: the bytes, and onEnd called before them');
  ok([21, 28, 2].every((v) => refused(() => wr(0x428, v))) && !refused(() => wr(0x428, 0)) && rd(0x428) === 0, 'the command unit\'s runs are refused');
  ok(refused(() => wr(0x400, 0x306)) && refused(() => rd(0x410)) && refused(() => wr(0x308, 64, 2)) && refused(() => u.write(0x308, 64, 4, true)), 'an unknown offset, a halfword and a debugger write are refused');
  return t;
}

// The fetch guard of the sections still to load (createMachine's staged, src/lab/loader.mjs stagedSections)
export function stagedUnits() {
  const t = tester(), { ok } = t, LO = 0x61000000, NOP = 0xcb;
  const rom = new Uint8Array(0x4000).fill(NOP);
  const machine = (staged) => { const m = createMachine({ rom, insnLimit: 0, snor: {}, staged }); m.stderr = () => {}; m.dbgWrite(LO - 16, new Uint8Array(0x40).fill(NOP)); return m; };
  // one instruction at pc; a refusal stops the machine for good, so each is a machine's last step
  const step = (m, pc) => { const r = m.getRegs(); r[9] = pc; m.setRegs(r); try { m.step(); return m.getRegs()[9] >>> 0; } catch (e) { return e; } };
  const listed = (lo = LO, bytes = null) => {
    const staged = stagedSections(), g = { n: 8, start: LO, end: LO + 0x20, lo, hi: LO + 0x20 }, m = machine(staged);
    staged.gaps.push(g);
    if (bytes) m.dbgWrite(...bytes);
    return { m, g, staged };
  };
  const a = listed(), e = step(a.m, LO + 4);
  ok(e instanceof UnloadedCode && e.gap === a.g && /^pc 0x61000004 runs code of section 8 \(0x61000000\.\.0x61000020\) before the boot has loaded it/.test(e.message), `in a listed section: ${e.message ?? e}`);
  ok(step(listed().m, LO + 4 + 0x40000000) instanceof UnloadedCode, 'and through the uncached view');
  ok(step(listed(LO, [LO - 1, Uint8Array.of(0xf0, 0xf4)]).m, LO - 1) instanceof UnloadedCode, 'an instruction of two bytes, the second in it, is refused');
  ok(step(listed(LO + 0x10).m, LO + 0x10) instanceof UnloadedCode, 'a part loaded: the rest is refused');
  const b = listed();
  ok(step(b.m, LO - 1) === LO && step(b.m, LO + 0x20) === LO + 0x21, 'control: the bytes on both sides of it run');
  b.g.lo = LO + 0x10;
  ok(step(b.m, LO + 4) === LO + 5, 'a part loaded: it runs');
  b.staged.gaps.length = 0;
  ok(step(b.m, LO + 0x10) === LO + 0x11, 'all loaded: it runs');
  // a read's end (BootLoader.arrived): the list shrinks by it, and a byte stored in its range since the fill is named
  const c = listed(LO, [LO, new Uint8Array(0x20).fill(0xa5)]), L = { s: { lab: { sim: { m: c.m } } }, staged: c.staged, early: [] };
  BootLoader.prototype.arrived.call(L, { ram: LO + 0x40000000, len: 0x10 });
  ok(c.g.lo === LO + 0x10 && c.staged.gaps.length === 1 && L.early.length === 0, 'a read\'s end: its part leaves the list, no early store');
  c.m.dbgWrite(LO + 0x13, Uint8Array.of(0));
  BootLoader.prototype.arrived.call(L, { ram: LO + 0x40000010, len: 0x10 });
  ok(c.staged.gaps.length === 0 && same(L.early.map((x) => x.at), [LO + 0x13]), `a store before the read's end: ${JSON.stringify(L.early)}`);
  ok(step(machine(null), LO + 4) === LO + 5, 'control: without the option nothing is refused');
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
  // where a session stands: the GUI's state, and whether the display composes
  const STATE_SCREEN = '108', at = (ps) => { let c = 'composed'; try { ps.frame('here', true); } catch (e) { c = e.message; } return `${ps.lab.state().toString(16)} ${c}`; };
  // MENU as the session's first input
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
    const W = L.waits, load = (n) => [sections[n - 1][0].t0_ns, sections[n - 1].at(-1).t1_ns], ms = (x) => (x / 1e6).toFixed(1);
    ok(W.map((w) => w.stages).join() === '4,7,10' && load(4)[1] < W[0].t1 && load(7)[1] > W[0].t1 && load(7)[1] < W[1].t1 && W[1].t1 < load(8)[0] && load(10)[1] > W[2].t0 && load(10)[1] < W[2].t1,
      `${MODEL}: CPU 0's waits ${W.map((w) => `for ${w.stages} at ${ms(w.t0)}..${ms(w.t1)}`)}; section 4 in at ${ms(load(4)[1])}, 7 at ${ms(load(7)[1])}, 8 at ${load(8).map(ms).join('..')}, 10 at ${ms(load(10)[1])}`);
    const traced = (c) => [...c.run_devices.values()].reduce((n, e) => n + e.n, 0), was = [ses.cpu1, ses.cpu3].map(traced), dbg = { ...ses.cpu1.dbgsup };
    ok(dbg.reads.some((n) => n) && L.early.length === 0, `${MODEL}: the debug block's accesses in the loads ${JSON.stringify(dbg)}, no early store ${JSON.stringify(L.early)}`);
    const used = s.player.stand_ins_in_use();
    ok(LOADER_STAND_INS.every((x) => used.includes(x)) && !REPLACED.some((x) => used.includes(x)), `${MODEL}: the stand-ins ${used.filter((x) => REPLACED.includes(x) || LOADER_STAND_INS.includes(x))}`);
    ok(at(ses) === `${STATE_SCREEN} composed`, `${MODEL}: the open ends at ${at(ses)}`);
    native = menu(s);
    const now = [ses.cpu1, ses.cpu3].map(traced);
    ok(now.every((n, i) => n > was[i]), `${MODEL}: cores 1's and 3's accesses are recorded after the loads: ${was} -> ${now}`);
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
  const all = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, loader: 'native', x_mutant: 'loader-all' }, env);
  try {
    all.open_session();
    const W = all.session.loader.waits, lg = all.session.lab.sim.m.devices.snor.log;
    ok(W.length === 1 && W[0].stages === 10 && lg.at(-1).t1_ns < W[0].t1, `${MODEL}: control: loader-all: the display's start waits for ${W.map((w) => w.stages)}`);
  } finally { all.close_session(); }
  if (MODEL === 'E143') {
    const soon = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, loader: 'native', x_mutant: 'loader-soon' }, env);
    try {
      soon.open_session();
      ok(/^102 composite .*UNWRITTEN/.test(at(soon.session)), `${MODEL}: control: loader-soon: the open ends at ${at(soon.session)}`);
    } finally { soon.close_session(); }
  }
  ok(/98d00200/i.test(none), `${MODEL}: control: without the device: ${none.slice(0, 300)}`);
  ok(/needs CPUs 2 and 1 native/.test(one), `${MODEL}: control: CPU 1 stood in: ${one.slice(0, 200)}`);
  return t;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let bad = 0;
  const session = process.argv.includes('--session');
  for (const [name, f] of session ? [['session', loaderSession]] : [['units', snorUnits], ['the guard', stagedUnits], ...(process.argv.includes('--units') ? [] : [['form', snorForm]])]) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}${r.bodies ? ` (${r.bodies.join(', ')})` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
