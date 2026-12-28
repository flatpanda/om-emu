// The strict mode's four classes of risky operations (src/lab/strict.mjs irq-held, torn-code, cache-range, kind-swap;
// src/core/irqhold.mjs; the fact rules cacheRange, startHold and kindTables, src/fw/facts.mjs):
//   strictOpsUnits    (firmware-free) the machine on a synthetic block with a StrictLog armed:
//                       irq-held     a loop run with IE off, and one of few instructions but many uncached loads, each
//                                    reported once with its length; controls: a short one, the same loads through the
//                                    cached view, the loop with interrupts on, a context the harness made with PSW 0, no
//                                    strict option; IrqHold alone: an interrupt handler at IM 0 counted, a stand-in's
//                                    return (the same PSW) going on, a hold still open named so in the doc
//                       restore      what irq-held, torn-code, kind-swap and the cache's model follow goes back with a
//                                    snapshot, the hold also with a nested run's context (cpuContext)
//                       torn-code    an instruction over two lines whose bytes on both sides were stored; controls: one
//                                    within a line, a store on one side alone, a store of the bytes already there; the
//                                    same of a ret, which the core's WebAssembly loop held decoded before the stores
//                       cache-range  a range that is no multiple of 128 by address or by size; control: one that is
//                       kind-swap    a mode's word changed between the reads of its start and its end function;
//                                    controls: before, after, another mode's, the same word again
//                       the data-cache model's range operations, and the rules on a synthetic block
//   strictOpsRules    (the stock blocks unpacked) what the three rules read on each body of RULES
//   strictOpsSession  (E148, E144, E143 and E139, each in a child) routines a patch puts in the block's padding, called in
//                     a session: each class reported from its routine and from nothing else, its control silent. They
//                     repeat the operations of the OM-5 II's camera faults, not the builds that had them
//   node emu/test/test_strict_ops.mjs [--session]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname);
const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
const le = (v) => [v & 0xff, v >>> 8 & 0xff, v >>> 16 & 0xff, v >>> 24 & 0xff];
const throws = (fn, re) => { try { fn(); return false; } catch (e) { return re.test(e.message); } };

// MN103 code by hand (docs/mn10300-isa-spec.md)
const IE_OFF = [0xfa, 0xfc, 0xff, 0xf7], IE_ON = [0xfa, 0xfd, 0x00, 0x08], NOP = 0xcb, RET = [0xdf, 0x00, 0x00];   // and / or imm16,psw
const D0 = (v) => [0xfc, 0xcc, ...le(v)], D1 = (v) => [0xfc, 0xcd, ...le(v)], A0 = (v) => [0xfc, 0xdc, ...le(v)];   // mov imm32,Rn
const LDW = (a) => [0xfc, 0xa4, ...le(a)], STW = (a) => [0xfc, 0x81, ...le(a)], STB = (a) => [0xfc, 0x82, ...le(a)];   // mov (a),d0; mov d0,(a); movbu d0,(a)
const LOOP = (n, body = []) => [...D0(n), ...body, 0x28, 0xff, 0xc9, (-2 - body.length) & 0xff];                     // d0 = n; do body while (--d0)
const LD_A0_D1 = 0x74;                                                                                             // mov (a0),d1
const JMP = (at, to) => [0xdc, ...le(to - at)];
const CALL = (at, to) => [0xdd, ...le(to - at), 0xf0, 0x1c];                                                         // call to,[d2,d3,a2,a3],28
const held = (...body) => [...IE_OFF, NOP, NOP, ...body, ...IE_ON, NOP, NOP, ...RET];

// The services' code of cacheRange, three in a row from o, each calling its routine at to[k] (block offsets)
const SERVICE = [0x2e, 0x80, 0x00, 0x0c, 0xf2, 0xfe, 0x83, 0xf2, 0x7b, 0xf2, 0xe3, 0xaf, 0x00, 0xc9, 0x0e, 0x0c, 0xf2, 0xfe, 0x87, 0xf2, 0x7b, 0xf2, 0xe3, 0xaf, 0x00, 0xc8, 0x06, 0x80, 0xff, 0xca, 0x07];
const services = (o, to) => to.flatMap((t, k) => { const at = o + k * 39 + SERVICE.length; return [...SERVICE, ...CALL(at, t), NOP]; });

export async function strictOpsUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { createMachine } = await import('../src/machine.mjs');
  const mem = await import('../src/core/mem.mjs');
  const { IMAGE_BASE: B } = await import('../src/fw/model.mjs');
  const { StrictLog, strictLine } = await import('../src/lab/strict.mjs');
  const { IrqHold, HOLD_LIMIT_NS, SLOW_LOAD_NS } = await import('../src/core/irqhold.mjs');
  const { DataCache } = await import('../src/core/dcache.mjs');
  const { cacheRange, startHold, kindTables, KIND_ROWS, KIND_MODES } = await import('../src/fw/facts.mjs');

  const SIZE = 0x40000, DATA = 0x6c000000, U = (a) => (a + 0x40000000) >>> 0, code = (o) => 0x50000000 + o;
  const rom = new Uint8Array(SIZE).fill(NOP);
  const put = (o, bytes) => { rom.set(bytes, o); return B + o; };
  // the display module's tables at +0x8000: five rows, modes 1 to 3 of one kind
  const TABLES = 0x8000, fnOf = (row, mode) => B + 0x9000 + row * 0x100 + 8 * (mode === 0 ? 0 : mode < 4 ? 1 : mode - 2);
  for (let r = 0; r < KIND_ROWS.length; r++) put(TABLES + 4 * KIND_MODES * r, Array.from({ length: KIND_MODES }, (_, m) => le(fnOf(r, m))).flat());
  const word = (row, mode) => B + TABLES + 4 * (KIND_MODES * row + mode);
  const LONG = HOLD_LIMIT_NS / 2 / 2 + 1000, MANY = Math.ceil(HOLD_LIMIT_NS / SLOW_LOAD_NS);
  const long = put(0x1000, held(...LOOP(LONG))), short = put(0x1080, held(...LOOP(LONG >> 1)));
  const slow = put(0x1100, held(...A0(U(DATA)), ...LOOP(MANY, [LD_A0_D1]))), cachedLoads = put(0x1180, held(...A0(DATA), ...LOOP(MANY, [LD_A0_D1])));
  const open = put(0x1200, [...LOOP(LONG), ...RET]);
  // the target of the stores: at +0x200c over the line's end at +0x2010, at +0x2110 within one
  const CROSS = 0x200c, WITHIN = 0x2110;
  for (const o of [CROSS, WITHIN]) put(o, [...D0(0x11223344), ...RET]);
  const torn = (at, o, bytes) => put(at, [...bytes.flatMap(([k, v]) => [...D0(v), ...STB(B + o + k)]), ...JMP(at + 12 * bytes.length, o)]);
  const both = torn(0x3000, CROSS, [[3, 0x55], [4, 0x66]]), one = torn(0x3080, CROSS, [[3, 0x55]]), same = torn(0x3100, CROSS, [[3, 0x33], [4, 0x22]]), within = torn(0x3180, WITHIN, [[3, 0x55], [4, 0x66]]);
  // a ret over the line's end at +0x2210, its register list before it and its frame size behind: stored as ret [d2],4
  const CROSS_RET = 0x220e, ret0 = put(CROSS_RET, RET);
  const retBoth = torn(0x3200, CROSS_RET, [[1, 0x80], [2, 0x04]]), retOne = torn(0x3280, CROSS_RET, [[1, 0x80]]);
  const read = (at, a) => put(at, [...LDW(a), ...RET]), write = (at, a, v) => put(at, [...D0(v), ...STW(a), ...RET]);
  const start = read(0x4000, word(1, 1)), end = read(0x4010, word(4, 1)), swap = write(0x4020, word(2, 1), 0x60001234), other = write(0x4040, word(2, 5), 0x60001234), again = write(0x4060, word(2, 1), fnOf(2, 1));

  const fill = read(0x4080, DATA + 0x200), behind = write(0x4090, U(DATA + 0x200), 0x12345678);

  const DONE = B + 0x100;                 // the return address: a nop the machine breaks at
  const machine = (strict = true, cache = null) => {
    const log = strict ? new StrictLog({ model: 'T', allow: { T: [] }, cache }) : null;
    const m = createMachine({ rom, insnLimit: 0, time: null, strict: log?.arm({ rom, base: B, end: B + SIZE, dram: 0x10000000 }) ?? null });
    m.setBreakpoints([DONE]);
    const run = (pc, psw = 0x0f00, budget = Infinity) => {   // as a function a task calls: IE on, IM 7; budget: halted after it
      const r = m.getRegs();
      r[9] = pc; r[10] = psw; r[8] = DATA + 0x1000; r[11] = DONE;
      m.dbgWrite(DATA + 0x1000, new Uint8Array([...le(DONE), ...le(DONE)]));   // (the second: ret's with a frame of 4)
      m.setRegs(r);
      if (m.cont({ budget }) === 'paused') { m.halt(); return; }
      if (m.getRegs()[9] >>> 0 !== DONE) bad.push(`the routine at ${h8(pc)} ended at ${h8(m.getRegs()[9])}`);
    };
    return { m, log, run };
  };
  const found = (l, cls = null) => l.doc().findings.filter((f) => cls === null || f.class === cls);

  // irq-held
  {
    const { log, run } = machine();
    run(short); run(cachedLoads); run(open);
    ok(found(log).length === 0 && log.doc().longest_hold?.us > 400, `irq-held controls: a hold of half the limit, ${MANY} cached loads, the loop with interrupts on: ${JSON.stringify(log.doc())}`);
    run(long); run(long);
    const f = found(log);
    ok(f.length === 1 && f[0].class === 'irq-held' && f[0].n === 2 && f[0].disasm === h8(code(0x1000)) && f[0].slow_loads === 0 && f[0].us >= 1000 && f[0].us < 1100, `a hold past the limit by its instructions, one finding for two: ${JSON.stringify(f)}`);
    run(slow);
    const s = found(log).find((x) => x.disasm === h8(code(0x1100)));
    ok(s?.slow_loads === MANY && s.insns_held < LONG / 10 && s.us >= 1000, `a hold past the limit by its uncached loads: ${JSON.stringify(s)}`);
    ok(/irq-held from 0x50001000 to 0x6[0-9a-f]+: about 10\d\d us, \d+ instructions and 0 uncached loads x2/.test(strictLine(log.doc())), `strictLine: ${strictLine(log.doc())}`);
    const c = machine();
    c.run(long, 0);
    ok(found(c.log).length === 0, `control: the same code called by the harness with PSW 0: ${JSON.stringify(found(c.log))}`);
    machine(false).run(long);
    ok(found(c.log).length === 0, 'control: no strict option');
  }
  {
    const got = [], w = new IrqHold({ nsPerInsn: 2, limitNs: 1000, slowNs: 100, report: (h) => got.push(h) });
    w.hook(0x0000, 1, 0, 0); w.hook(0x0f00, 2, 5000, 0);
    ok(got.length === 0, 'IrqHold: the reset\'s own closed state is no hold');
    w.hook(0x0800, 0x10, 5000, 0x99); w.load(); w.hook(0x0000, 0x14, 5100, 0); w.set(0x0000, 0x0000); w.hook(0x0f00, 0x20, 5450, 0);
    ok(got.length === 1 && got[0].pc === 0x10 && got[0].ret === 0x99 && got[0].end === 0x20 && got[0].insns === 450 && got[0].ns === 1000, `IrqHold: IM 0 with IE on closes too; a second mask and a stand-in's return go on: ${JSON.stringify(got)}`);
    w.hook(0x0700, 0x30, 6000, 0); w.set(0x0700, 0x0000); w.hook(0x0f00, 0x40, 9000, 0);
    ok(got.length === 1, `IrqHold: a PSW the harness set drops the hold: ${JSON.stringify(got)}`);
    w.hook(0x0700, 0x50, 9000, 0);
    ok(w.open(9600)?.ns === 1200 && w.open(9600).end === undefined, 'IrqHold: a hold not ended is read as open');
  }
  // what the watches follow goes back with the machine: a restore, and a nested run's context (src/debug/call.mjs)
  {
    const n = (l, cls) => found(l, cls).map((f) => f.n).join(), us = (l) => found(l, 'irq-held').every((f) => f.us >= 1000 && f.us < 1100);
    const psw = (m) => m.getRegs()[10];   // the PSW as it stands, flags included: another one written drops a hold (IrqHold.set)
    const a = machine();
    a.run(short);
    const s0 = a.m.snapshot();
    a.run(open); a.run(long, 0x0f00, LONG);
    a.m.restore(s0);
    ok(found(a.log).length === 0, `irq-held: nothing found before the restore: ${JSON.stringify(found(a.log))}`);
    a.run(long, psw(a.m));
    ok(n(a.log, 'irq-held') === '1' && us(a.log), `irq-held after a restore from inside a later hold: its own length: ${JSON.stringify(found(a.log))}`);
    const b = machine();
    b.run(short); b.run(long, 0x0f00, LONG);
    const s1 = b.m.snapshot();
    b.m.cont(); b.m.restore(s1); b.m.cont();
    ok(n(b.log, 'irq-held') === '2' && us(b.log), `irq-held: a hold open in the snapshot goes on after the restore: ${JSON.stringify(found(b.log))}`);
    const nested = (m) => { const c = m.cpuContext(), r = m.getRegs(); r[10] = 0; m.setRegs(r); m.setCpuContext(c); };
    const c = machine();
    c.run(short); nested(c.m); c.run(long, psw(c.m));
    ok(n(c.log, 'irq-held') === '1' && us(c.log), `irq-held: the first hold after a nested run with PSW 0: ${JSON.stringify(found(c.log))}`);
    c.run(long, 0x0f00, LONG); nested(c.m); c.m.cont();
    ok(n(c.log, 'irq-held') === '2' && us(c.log), `irq-held: a nested run inside a hold: ${JSON.stringify(found(c.log))}`);
    const d = machine(), s2 = d.m.snapshot();
    d.run(both);
    const s3 = d.m.snapshot(), first = n(d.log, 'torn-code');
    d.m.restore(s2); d.run(B + CROSS);
    ok(first === '1' && n(d.log, 'torn-code') === '1', `torn-code: the stores a restore took back are not counted: ${JSON.stringify(found(d.log))}`);
    d.m.restore(s3); d.run(B + CROSS);
    ok(n(d.log, 'torn-code') === '2', `torn-code: those in the snapshot are: ${JSON.stringify(found(d.log))}`);
    const e = machine(), s4 = e.m.snapshot();
    e.run(start); e.m.restore(s4); e.run(swap);
    ok(found(e.log, 'kind-swap').length === 0, `kind-swap: a start a restore took back: ${JSON.stringify(found(e.log))}`);
    const f = machine(true, true);
    f.run(fill); f.run(behind);
    const s5 = f.m.snapshot();
    f.run(fill); f.run(fill);
    const once = n(f.log, 'cache-stale-read');
    f.m.restore(s5); f.run(fill);
    ok(once === '1' && n(f.log, 'cache-stale-read') === '2', `cache-stale-read: the cache's lines go back with the memory: ${once} ${JSON.stringify(found(f.log))}`);
  }
  // torn-code
  {
    const by = (routine) => { const x = machine(); x.run(routine); return found(x.log, 'torn-code'); };
    const f = by(both);
    ok(f.length === 1 && f[0].disasm === h8(code(CROSS)) && f[0].addr === h8(B + 0x2010) && f[0].size === 6, `an instruction stored on both sides of a line: ${JSON.stringify(f)}`);
    for (const [routine, what] of [[one, 'one side alone'], [same, 'the bytes already there'], [within, 'an instruction within a line']]) ok(by(routine).length === 0, `torn-code control: ${what}: ${JSON.stringify(by(routine))}`);
    const after = (routine) => { const x = machine(); x.run(ret0); x.run(ret0); const n = found(x.log).length; x.run(routine); return [n, ...found(x.log, 'torn-code')]; };
    const g = after(retBoth);
    ok(g.length === 2 && g[0] === 0 && g[1].disasm === h8(code(CROSS_RET)) && g[1].addr === h8(B + 0x2210) && g[1].size === 3, `a ret run before and then stored on both sides of a line: ${JSON.stringify(g)}`);
    ok(after(retOne).length === 1, `torn-code control: the ret stored on one side alone: ${JSON.stringify(after(retOne))}`);
  }
  // kind-swap
  {
    const by = (...routines) => { const x = machine(); routines.forEach((r) => x.run(r)); return found(x.log, 'kind-swap'); };
    const f = by(start, swap, end);
    ok(f.length === 1 && f[0].addr === h8(word(2, 1)) && f[0].disasm === h8(code(0x4026)) && /mode 1's frame function changed while it draws/.test(f[0].where), `a kind changed while the mode draws: ${JSON.stringify(f)}`);
    for (const [list, what] of [[[swap, start, end], 'before the start'], [[start, end, swap], 'after the end'], [[start, other], 'another mode'], [[start, again], 'the same function again']]) ok(by(...list).length === 0, `kind-swap control: ${what}: ${JSON.stringify(by(...list))}`);
  }
  // cache-range, and the data-cache model's range operations
  {
    const { log } = machine();
    log.invalidate(DATA, 0x80, B + 0x10); log.invalidate(DATA + 0x100, 0x400, B + 0x10);
    ok(found(log).length === 0, `cache-range control: multiples of 128: ${JSON.stringify(found(log))}`);
    log.invalidate(DATA + 0x4c, 0x80, B + 0x20); log.invalidate(DATA, 0xdc, B + 0x30);
    ok(found(log).map((x) => `${x.class} ${x.disasm} ${x.size}`).join() === `cache-range ${h8(code(0x20))} 128,cache-range ${h8(code(0x30))} 220`, `an address and a size that are not: ${JSON.stringify(found(log))}`);
    const ram = new Uint8Array(0x1000).fill(0x11), out = [];
    const c = new DataCache({ report: (kind, a, w, dir, v, where) => out.push({ kind, a, where }) });
    c.attach(ram, 0);
    const store = (o, v) => { c.st(0x60000000 + o, o, 1, v); ram[o] = v; };
    store(0x104, 0x22); store(0x120, 0x33);
    c.range('invalidate', 0x60000108, 0x20);
    ok(out.length === 1 && out[0].kind === 'cache-lost-write' && out[0].a === 0x60000104 && /dropped by an invalidate/.test(out[0].where), `an invalidate drops a store beside its range, one inside is its caller's: ${JSON.stringify(out)}`);
    out.length = 0; store(0x204, 0x22); c.range('clean', 0x60000208, 4); c.range('invalidate', 0x60000208, 4);
    store(0x304, 0x22); c.range('cleanInvalidate', 0x60000308, 4); c.ld(0xa0000304, 0x304, 1); c.ld(0xa0000204, 0x204, 1);
    ok(out.length === 0, `cleaned first, nothing lost: ${JSON.stringify(out)}`);
  }
  // the rules on synthetic blocks
  {
    const b = rom.slice();
    b.set([0xfc, 0xdc, ...le(B + 0xa5), 0xf0, 0xf4], 0x82);
    ok(cacheRange(b) === null && startHold(b) === null, 'the rules on a block without the code: null');
    b.set(services(0x5000, [0x5800, 0x5900, 0x5a00]), 0x5000);
    const r = cacheRange(b);
    ok(r?.cleanInvalidate === B + 0x5800 && r.clean === B + 0x5900 && r.invalidate === B + 0x5a00 && r.services[2] === B + 0x5000 + 78, `cacheRange: ${JSON.stringify(r)}`);
    b.set(services(0x5400, [0x5800]), 0x5400);
    ok(throws(() => cacheRange(b), /4 range services/), 'cacheRange: another count refused');
    const pair = b.slice();
    pair.fill(NOP, 0x5000 + 78, 0x5500);
    ok(cacheRange(pair)?.clean === B + 0x5900 && cacheRange(pair).invalidate === null, 'cacheRange: two services, no invalidate');
    const call = CALL(0, 0x100);
    const hold = [0x00, 0x2d, 0x00, 0x20, ...call, ...call, 0x58, 0x10, ...call, 0x58, 0x14, ...call];
    b.set(hold, 0x6000);
    ok(startHold(b) === code(0x6000 + hold.length), `startHold: ${h8(startHold(b) ?? 0)}`);
    b.set(hold, 0x6100);
    ok(throws(() => startHold(b), /2 table clears/), 'startHold: two refused');
    const k = kindTables(rom, B);
    ok(k?.at === B + TABLES && k.end === B + TABLES + 4 * KIND_ROWS.length * KIND_MODES, `kindTables: ${JSON.stringify(k)}`);
    const two = rom.slice(), none = rom.slice();
    two.copyWithin(0xa000, TABLES, TABLES + 220); none.set(le(B), TABLES + 8);
    ok(throws(() => kindTables(two, B), /2 sets/) && kindTables(none, B) === null, 'kindTables: two refused, a changed row not read');
  }
  mem.setStrict(null);
  return { checks, bad };
}

// What the rules read per body (X, 2026-12-24): the invalidate routine, the start's hold (code notation), the tables
export const RULES = {
  E143: [0x60ac5a53, 0x5004087a, 0x60624c20], E146: [0x60acfa53, 0x50041481, null], E147: [0x60ad9a53, 0x50041400, null], E144: [0x60844274, 0x5003d953, 0x60518068],
  E148: [0x608442e6, 0x5003d96f, 0x6051cccc], E139: [0x60800274, 0x5003d963, 0x604e7d34], E134: [0x613ff260, 0x5003f02e, null], E137: [0x61206a60, 0x5003ad33, null],
  E142: [0x6136ab5a, 0x5003d837, null], E140: [0x6136ab5a, 0x5003d835, null], E145: [0x612aa909, 0x5003ccd9, null], E125: [null, 0x5003c5b7, null],
  E133: [null, 0x5003d556, null], E130: [null, 0x5003d2f2, null], E129: [null, 0x5003d59d, null], E132: [null, 0x5003d57f, null],
  E118: [null, 0x50055048, null], E122: [null, 0x50053570, null], E120: [null, 0x50055006, null],
};
const imageOf = async (model) => {
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { boardOf } = await import('../src/fw/board.mjs');
  const file = path.join(EMU, '..', romPath(MODELS[model]));
  if (!fs.existsSync(file)) return null;
  const base = MODELS[model].image_base, raw = new Uint8Array(fs.readFileSync(file));
  return { base, raw, img: expandImage(raw, { base, preload: boardOf(model).preload }) };
};
export async function strictOpsRules() {
  const bad = [];
  let checks = 0, bodies = 0;
  const { cacheRange, startHold, kindTables } = await import('../src/fw/facts.mjs');
  for (const [model, want] of Object.entries(RULES)) {
    const b = await imageOf(model);
    if (b === null) { notRun(`the strict operations' rules on ${model}`, 'its main block is not unpacked'); continue; }
    bodies++; checks++;
    const got = [cacheRange(b.img)?.invalidate ?? null, startHold(b.img), kindTables(b.img, b.base)?.at ?? null], show = (l) => l.map((x) => (x === null ? 'none' : h8(x))).join(' ');
    if (show(got) !== show(want)) bad.push(`${model}: ${show(got)}, want ${show(want)}`);
  }
  return { checks, bad, bodies };
}

function session(model, args, tokens) {
  return new Promise((done) => {
    const c = spawn(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', model, ...args, ...tokens], { env: process.env });
    let o = '', e = '';
    c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; });
    c.on('close', (rc) => {
      let sum = null;
      try { sum = JSON.parse(o.trim().split('\n').pop()); } catch { /* reported by the caller */ }
      done({ rc, sum, err: e });
    });
  });
}

export const SESSION_BODIES = ['E148', 'E144', 'E143', 'E139'];
export async function strictOpsSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { cacheRange, kindTables } = await import('../src/fw/facts.mjs');
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-strict-ops-' + process.pid);
  fs.mkdirSync(tmp, { recursive: true });
  const one = async (model) => {
    const b = await imageOf(model);
    if (b === null) { notRun(`the strict operations' session on ${model}`, 'its main block is not unpacked'); return; }
    const { base, raw, img } = b, range = cacheRange(img), t = kindTables(img, base).at, row = (r) => t + 44 * r + 4;
    // the first 0x400 bytes of padding, from a line's start
    let at = -1;
    for (let o = 0x1000 - base % 16, run = 0; at < 0 && o < raw.length; o += 16) { run = raw.subarray(o, o + 16).every((x) => x === 0xff) ? run + 16 : 0; if (run === 0x400) at = o + 16 - run; }
    const R = base + at, list = [], add = (o, bytes, cls) => { list.push([o, bytes, cls]); };
    const store = (o, to, k) => [[k, 0x55], [k + 1, 0x66]].flatMap(([n, v]) => [...D0(v), ...STB(R + to + n)]).concat(JMP(o + 24, to));
    add(0x00, held(...LOOP(300000)), 'irq-held'); add(0x40, held(...LOOP(3000)), null);
    for (const o of [0x8c, 0xa0]) list.push([o, [...D0(0x11223344), ...RET], 'target']);
    add(0xc0, store(0xc0, 0x8c, 3), 'torn-code'); add(0x100, store(0x100, 0xa0, 3), null);
    // the display module's table words, dropped from the cache past the service (the OM-5 II's first Studio builds did
    // this for every full-screen drawing), then by the service with the range it takes
    // (each keeps a word for the return address its own call would overwrite: frame 0/4)
    const drop = (o, to, a, n) => [...D0(a), ...D1(n), ...CALL(R + o + 12, to), 0xdf, 0x00, 0x04];
    add(0x140, drop(0x140, range.invalidate, t, 220), 'cache-range'); add(0x180, drop(0x180, range.invalidate, (t & ~127) >>> 0, 384), null);
    const keep = raw.slice(row(2) - base, row(2) - base + 4), was = keep[0] | keep[1] << 8 | keep[2] << 16 | keep[3] << 24;
    add(0x1c0, [...LDW(row(1)), ...D0(was + 2), ...STW(row(2)), ...LDW(row(4)), ...RET], 'kind-swap');
    add(0x200, [...LDW(row(1)), ...LDW(row(4)), ...D0(was), ...STW(row(2)), ...RET], null);
    const file = path.join(tmp, `${model}.json`), b64 = (x) => Buffer.from(x).toString('base64');
    fs.writeFileSync(file, JSON.stringify(list.map(([o, bytes], k) => ({ block: 0, offset: at + o, old: b64(raw.subarray(at + o, at + o + bytes.length)), new: b64(bytes), label: `r${k}` }))));
    const s = await session(model, ['--strict', 'on', '--patch', file, ...(model === 'E143' ? ['--camapp', '1'] : [])], ['wait:500', ...list.filter(([, , c]) => c !== 'target').map(([o]) => `call:${h8(R + o)}:frame=0/${o === 0x140 || o === 0x180 ? 4 : 0},limit=5000000`)]);
    const f = (s.sum?.strict?.findings ?? []).filter((x) => x.class !== 'image-store'), show = JSON.stringify(f).slice(0, 1500);
    ok(s.rc === 0, `${model}: rc ${s.rc} ${s.err.slice(-400)}`);
    ok(f.map((x) => x.class).join() === 'irq-held,torn-code,cache-range,kind-swap' && f.every((x) => x.n === 1 && x.patched === true), `${model}: each class once, on patched bytes, its control silent: ${show}`);
    const [i, w, c, k] = f;
    ok(i?.site === h8(R) && i.us >= 1200 && i.us < 1300, `${model} irq-held: ${JSON.stringify(i)}`);
    ok(w?.site === h8(R + 0x8c) && w.addr === h8(R + 0x90), `${model} torn-code: ${JSON.stringify(w)}`);
    ok(c?.site === h8(R + 0x140 + 19) && c.addr === h8(t) && c.size === 220, `${model} cache-range: ${JSON.stringify(c)}`);
    ok(k?.addr === h8(row(2)) && /mode 1's frame function/.test(k.where), `${model} kind-swap: ${JSON.stringify(k)}`);
  };
  try {
    const queue = [...SESSION_BODIES], jobs = Math.max(1, Number(process.env.OM_STRICT_JOBS) || 4);
    await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await one(queue.shift()); }));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = [['units', await strictOpsUnits()], ['rules', await strictOpsRules()], ...(process.argv.includes('--session') ? [['sessions', await strictOpsSession()]] : [])];
  for (const [name, r] of parts) {
    console.log(`strict operations ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
  }
  process.exitCode = parts.some(([, r]) => r.bad.length) ? 1 : 0;
}
