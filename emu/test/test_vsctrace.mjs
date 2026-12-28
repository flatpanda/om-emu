// The VSC register-write trace (src/debug/debugger.mjs traceVsc, the trace op's vsc, bin/debug.mjs --vsc-trace):
//   vscTraceUnits    (no firmware) on an image made here, which holds made-up register name tables where the body's
//                    firmware has its own: every store is one record with the word stored, the word before and after,
//                    the pc and the core; the filters and what they refuse; the trace changes nothing in the machine;
//                    as many cores as the body has banks for, each storing its own core number (0x8050); the JSON-lines requests; the command
//                    line. The controls: a trace that misses a store, repeats one or gives it to another core fails
//                    the same comparison. On a kind-3 body (OM_EMU_MODEL=E118) no register has a name
//   vscTraceSession  (firmware) MENU pressed in a session of the body: the records against the MMIO trace's writes of
//                    the VSC (a trace of its own), each record's core against the core's own number register, the names
//                    against the firmware's table, and the picture against a session without the trace. Each body in its
//                    default session, so with the CPUs it stands in; the E143 family, where CPU 1 runs by
//                    default, also with CPU 2 (and so CPU 1 and 3) stood in
//   [OM_EMU_MODEL=E146|E147|E137|E144|E148|E118] node emu/test/test_vsctrace.mjs [--units | --session]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { Debugger } from '../src/debug/debugger.mjs';
import { Protocol } from '../src/debug/protocol.mjs';
import { vscLine } from '../src/debug/trace.mjs';
import { TABLES, vscNames } from '../src/dev/vscregs.mjs';
import { IMAGE_BASE, MODEL } from '../src/fw/model.mjs';
import { BOARD } from '../src/fw/board.mjs';
import { BANKS } from '../src/dev/intc.mjs';
import { partNamed } from './testrun.mjs';

const V = BOARD.vsc, G = V.regs, J = JSON.stringify, h8 = (v) => (v >>> 0).toString(16).padStart(8, '0');
const at = (ch, off) => V.base + ch * V.stride + off;
const STORAGE = V.kind === 1 ? 0x4400 : V.kind === 2 ? 0x800 : V.store[0];     // a palette, table or storage word
// a register that only stores, and the cores the body's interrupt controller has a bank for
const PLAIN = V.kind === 3 ? V.registers.find((off) => !Object.values(G).includes(off)) : 0x028, IDS = [0, 1, 2, 3].slice(0, BANKS);
// an image with a name table where the body's firmware has one: register k is C000k (channels), O000k (output block)
function madeImage() {
  const tables = V.kind === 3 ? [] : [[...TABLES.chan, 'C'], ...(TABLES.out ? [[...TABLES.out, 'O']] : [])];
  const names = Math.max(0x1000, ...tables.map(([o, n]) => o + 8 * (n + 1))), image = new Uint8Array(names + 8 * 1024), w = new DataView(image.buffer);
  let p = names;
  for (const [off, n, letter] of tables) {
    for (let k = 0; k < n; k++) {
      w.setUint32(off + 8 * k, IMAGE_BASE + p, true); w.setUint32(off + 8 * k + 4, k, true);
      for (const c of `${letter}${String(k).padStart(4, '0')}:`) image[p++] = c.charCodeAt(0);
      p++;
    }
  }
  return image;
}
const madeName = (off, letter = 'C') => (V.kind === 3 ? null : letter + String(off / 4).padStart(4, '0'));
const show = (n) => n ?? '(no name)';

export async function vscTraceUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const thrown = (f) => { try { f(); return null; } catch (e) { return `${e.name}: ${e.message}`; } };
  const image = madeImage(), inten = madeName(G.INTEN1), plain = madeName(PLAIN);

  // ---- a filter's offset that takes no store is refused, by the rule the model's own store follows: every offset of every channel
  {
    const d = Debugger.create({ rom: image, createHash }), v = d.m.devices.vsc, trace = (o) => d.traceVsc(() => {}, o), nchan = V.channels + (V.kind === 1 ? 1 : 0), taken = Array.from({ length: nchan }, () => new Set()), differ = [];
    for (let c = 0; c < nchan; c++) {
      for (let off = 0; off < V.stride; off += 4) {
        const says = v.takesStore(c, off);
        try { v.write(c * V.stride + off, 0, 4, false); taken[c].add(off); } catch { /* refused */ }
        if (says !== taken[c].has(off)) differ.push(`ch ${c} +0x${off.toString(16)}`);
      }
    }
    ok(taken.every((t) => t.size > 0) && !differ.length, `takesStore says what a store does: ${differ.length} differ, ${differ.slice(0, 5)}`);
    const hole = Array.from({ length: V.stride / 4 }, (_, k) => 4 * k).filter((off) => !taken.some((t) => t.has(off))), first = (off) => thrown(() => trace({ regs: [off] }));
    const holes = [hole[0], hole.at(-1), G.MONI3, ...(V.kind === 1 ? [0x1000] : [])];
    ok(holes.every((off) => hole.includes(off) && /takes no store in channel 0, 1/.test(first(off) ?? '')), `offsets that take no store are refused: ${holes.map((off) => `0x${off?.toString(16)} ${first(off)}`)}`);
    ok([...taken[0]].slice(0, 3).concat([...taken[0]].at(-1)).every((off) => first(off) === null), 'offsets that take one are not, a storage word without a name among them');
    if (V.kind === 1) {
      const out = [...taken[3]].find((off) => !taken[0].has(off)), name = [...vscNames(image).out].find(([off]) => taken[3].has(off))[1];
      const r = [{ regs: [out], channels: [0, 1] }, { regs: [out], channels: [3] }, { regs: [name], channels: [0] }, { regs: [name], channels: [0, 3] }].map((f) => /takes no store in channel/.test(thrown(() => trace(f)) ?? ''));
      ok(r.join() === 'true,false,true,false', `a register of the output block alone (+0x${out?.toString(16)}, ${name}) is refused without channel 3: ${r}`);
    }
  }
  // ---- one CPU: the words, the filters
  const d = Debugger.create({ rom: image, createHash }), vsc = d.m.devices.vsc, got = [];
  const same = (what, want) => {
    const rows = got.map((r) => [r.channel, r.off, r.name, r.value, r.old, r.now]);
    ok(J(rows) === J(want) && got.every((r) => r.core === 0 && J(r.cores) === '[0]'), `${what}: ${J(rows)}, want ${J(want)}`);
    got.length = 0;
  };
  const trace = (o) => d.traceVsc((r) => got.push(r), o);
  trace();
  d.cpuStore(at(1, G.INTEN1), 5);
  ok(got.length === 1 && vscLine(got[0]) === `vsc core 0 of 0 ch 1 +0x000c ${show(inten)} = 00000005 was 00000000 pc ${h8(got[0].pc)} insns ${got[0].insns}`, `a line: ${got[0] && vscLine(got[0])}`);
  d.cpuStore(at(1, G.INTEN1), 5); d.cpuStore(at(1, G.INTEN1), 0);
  same('each store is a record, one that repeats the word too', [[1, G.INTEN1, inten, 5, 0, 5], [1, G.INTEN1, inten, 5, 5, 5], [1, G.INTEN1, inten, 0, 5, 0]]);
  vsc.ch[1].w[G.INTST1 / 4] = 3;
  d.cpuStore(at(1, G.INTST1), 1);
  ok(got.length === 1 && / = 00000001 was 00000003 holds 00000002 /.test(vscLine(got[0])), `a write-1-to-clear store's line: ${got[0] && vscLine(got[0])}`);
  same('a write-1-to-clear store', [[1, G.INTST1, madeName(G.INTST1), 1, 3, 2]]);
  d.cpuStore(at(0, STORAGE), 0x00123456);
  ok(got.length === 1 && vscLine(got[0]).includes(' (no name) = 00123456 '), `a storage word's line says it has no name: ${got[0] && vscLine(got[0])}`);
  same('a storage word', [[0, STORAGE, null, 0x123456, 0, 0x123456]]);
  if (V.kind === 1) { d.cpuStore(at(3, 8), 7); same('the output block is channel 3 with its own names', [[3, 8, madeName(8, 'O'), 7, 0, 7]]); }
  d.read(at(1, G.INTEN1), 4);
  vsc.write(V.stride + PLAIN, 9, 4, false);
  same('a read and a word the lab itself writes are no records', []);
  trace({ changed: true });
  for (const v of [1, 1, 0]) d.cpuStore(at(1, G.INTEN1), v);
  same('changed keeps the stores that changed the word', [[1, G.INTEN1, inten, 1, 0, 1], [1, G.INTEN1, inten, 0, 1, 0]]);
  trace({ channels: [0] });
  d.cpuStore(at(1, G.INTEN1), 1); d.cpuStore(at(0, G.INTEN1), 1);
  same('channels', [[0, G.INTEN1, inten, 1, 0, 1]]);
  trace({ regs: [inten ?? G.INTEN1, STORAGE] });
  d.cpuStore(at(0, G.INTEN1), 0); d.cpuStore(at(0, STORAGE + 4), 9); d.cpuStore(at(0, STORAGE), 9);
  same('regs, by name and by offset', [[0, G.INTEN1, inten, 0, 1, 0], [0, STORAGE, null, 9, 0x123456, 9]]);
  const refused = thrown(() => trace({ regs: ['NOPE'] }));
  ok(/names no VSC register "NOPE"/.test(refused ?? '') && (V.kind === 3) === /no name table: give offsets/.test(refused ?? ''), `a name the firmware does not have is refused: ${refused}`);
  d.traceVsc(null);
  d.cpuStore(at(1, G.INTEN1), 0);
  same('null stops it', []);
  // the hook over a snapshot and its restore, and gone with the debugger that set it
  const other = Debugger.attach(d.sim), snap = d.snapshot();
  other.traceVsc((r) => got.push(r));
  d.cpuStore(at(1, PLAIN), 3); d.restore(snap); d.cpuStore(at(1, PLAIN), 4);
  same('the trace goes on after a restore, whose word is the word before', [[1, PLAIN, plain, 3, 9, 3], [1, PLAIN, plain, 4, 9, 4]]);
  other.close();
  d.cpuStore(at(1, PLAIN), 5);
  same('close() ends it', []);
  // a byte and a halfword store (movbu and movhu d0,(a0)): the model refuses both, no record
  trace();
  for (const [size, op] of [['byte', 0x50], ['halfword', 0x70]]) {
    d.reset({ pc: 0xA3000000, d0: 1, a0: at(1, PLAIN) }); d.write(0xA3000000, Uint8Array.from([0xF0, op, 0xCB]));
    d.step(1);
    const f = d.regs().fault;
    ok(f > 0, `a ${size} store faults: ${f}`);
    same(`a ${size} store is no record`, []);
  }
  d.reset({});
  // a store the model refuses: the fault it is without the trace, and no record
  const fault = (on) => { d.reset({}); if (on) trace(); else d.traceVsc(null); const r = d.cpuStore(at(0, G.MONI3), 1).fault; d.traceVsc(null); d.reset({}); return r; };
  const f0 = fault(false), f1 = fault(true);
  ok(f0 > 0 && f1 === f0, `a refused store faults alike with the trace: ${f1}, without ${f0}`);
  same('a refused store is no record', []);
  d.close();

  // ---- several cores: each stores its own number twice, into two channels, on both execution modes
  const ID = [0x30, 0x50, 0x80], ST = (a) => [0xFC, 0x81, a & 0xff, (a >>> 8) & 0xff, (a >>> 16) & 0xff, a >>> 24], P = (n) => 0xA3000000 + 0x100 * n;
  const run = (tamper, oneInsn = false) => {
    const m = createMachine({ rom: image, insnLimit: 0, oneInsn, cores: { second: IDS.at(-1), more: IDS.slice(1, -1), quantum: 50 } }), out = [];
    for (const n of IDS) m.dbgWrite(P(n), Uint8Array.from([...ID, ...ST(at(0, PLAIN)), ...ST(at(1, PLAIN)), 0x44, 0xCA, 0xFF]));   // d0 = the number; two stores; a loop
    const r = m.getRegs(); r[9] = P(0); r[10] = 0; r[15] = 0; m.setRegs(r);
    for (const n of IDS.slice(1)) m.cores.start(P(n), 0, {}, n);
    m.cores.interleave = true;
    // the controls stand between the machine's hook and the trace
    const set = m.setVscTrace;
    if (tamper) m.setVscTrace = (f) => set(f && ((...a) => tamper(f, a, m)));
    const x = new Debugger({ m }, { attached: true });
    if (tamper !== false) x.traceVsc((rec) => out.push(rec));
    m.cont({ budget: 1000 }); m.halt();
    const state = J([[...m.getRegs()], IDS.slice(1).map((n) => m.cores.state(n)), [0, 1].map((c) => [...vscOf(m).ch[c].w]), m.devices.clock.t]);
    x.traceVsc(null);
    return { out, state };
  };
  const vscOf = (m) => m.devices.vsc;
  const rows = (out) => J(out.map((r) => [r.core, r.channel, r.name, r.value, r.pc]).sort((a, b) => a[0] - b[0] || a[1] - b[1]));
  const want_n = 2 * IDS.length, want = J(IDS.flatMap((n) => [[n, 0, plain, n, P(n) + 3], [n, 1, plain, n, P(n) + 9]]));
  for (const one of [false, true]) {
    const mode = one ? 'one-instruction mode' : 'the default mode', r = run(null, one), off = run(false, one);
    ok(rows(r.out) === want && r.out.every((x) => J(x.cores) === J(IDS)), `${mode}: ${IDS.length} cores' stores, each its own core's: ${rows(r.out)}, want ${want}`);
    ok(r.out.every((x, i) => x.old === (r.out.slice(0, i).findLast((y) => y.channel === x.channel)?.value ?? 0)), `${mode}: the word before is the store before's: ${J(r.out.map((x) => [x.channel, x.old, x.value]))}`);
    ok(r.state === off.state && off.out.length === 0, `${mode}: the machine ends as it does without the trace`);
  }
  let k = 0;
  for (const [what, tamper] of [
    ['misses a store', (f, a) => { if (++k !== 3) f(...a); }],
    ['repeats a store', (f, a) => { f(...a); if (++k === 3) f(...a); }],
    ['gives a store to another core', (f, a, m) => { const c = m.cores.cur; if (c === 1) m.cores.cur = 0; try { f(...a); } finally { m.cores.cur = c; } }],
  ]) {
    k = 0;
    const r = run(tamper);
    ok(r.out.length >= want_n - 1 && rows(r.out) !== want, `control: a trace that ${what} is told apart: ${rows(r.out)}`);
  }

  // ---- the JSON-lines requests
  const files = new Map();
  const proto = new Protocol({ env: { createHash }, defaultImage: 'made', loadImage: () => image, disasm: null,
    openSink: (p) => { const l = []; files.set(p, l); return { write: (x) => l.push(x), close() {}, commit() {}, discard() {} }; } });
  const ask = (q) => proto.handle(q), store = (v, ch = 1) => ask({ op: 'cpuStore', addr: at(ch, G.INTEN1), value: v });
  ok(ask({ op: 'load' }).ok, 'requests: load');
  const on = ask({ op: 'trace', vsc: 'v', filter: { vsc: { regs: [inten ?? '0xc'], changed: true, channels: [1] } } }), st = [store(5), store(5), store(1, 0)];
  ok(on.ok && st.every((r) => r.ok) && files.get('v')?.length === 1 && files.get('v')[0].startsWith(`vsc core 0 of 0 ch 1 +0x000c ${show(inten)} = 00000005 was 00000000 pc `), `requests: trace {vsc} with its filters: ${J([on, files.get('v')])}`);
  const jl = ask({ op: 'trace', vsc: 'j', format: 'jsonl' }).ok && store(6).ok && JSON.parse(files.get('j')?.[0] ?? '{}');
  ok(jl && J({ ...jl, pc: 0, insns: 0 }) === J({ kind: 'vsc', core: 0, cores: [0], channel: 1, off: '0x000c', name: inten, value: '0x00000006', old: '0x00000005', now: '0x00000006', pc: 0, insns: 0 }), `requests: jsonl: ${J(jl)}`);
  for (const [f, re] of [[{ changed: 1 }, /filter\.vsc\.changed/], [{ regs: 'x' }, /filter\.vsc\.regs/], [{ channels: [-1] }, /filter\.vsc\.channels/], [{ regs: ['NOPE'] }, /names no VSC register/],
    [{ channel: 0 }, /"channel" is not changed, channels or regs/], [{ change: true }, /"change" is not/], [{ reg: ['0xc'] }, /"reg" is not/],
    [{ channels: [V.kind === 1 ? 4 : V.channels] }, /channel \d: this body's VSC has 0 to/], [{ regs: [13] }, /offset 13:/], [{ regs: [] }, /regs is an empty list/], [{ channels: [] }, /channels is an empty list/], [{ regs: [V.stride] }, /register offset/], [{ regs: [2 ** 32 + G.INTEN1] }, /offset 4294967308:/]]) {
    const r = ask({ op: 'trace', vsc: 'x', filter: { vsc: f } });
    ok(!r.ok && re.test(r.error.message) && !files.has('x'), `requests: filter ${J(f)} is refused and opens no file: ${J(r)}`);
  }
  for (const q of [{ mmio: 'x' }, {}]) {
    const r = ask({ op: 'trace', ...q, filter: { vsc: { regs: ['NOPE'] } } });
    ok(!r.ok && /filter\.vsc without a vsc file/.test(r.error.message) && !files.has('x'), `requests: filter.vsc without a vsc file is refused (${J(q)}): ${J(r)}`);
  }
  ok(store(7).ok && files.get('j').length === 2, `requests: the trace before a refused one goes on: ${files.get('j').length} lines`);
  ok(ask({ op: 'trace', off: true }).ok && store(1).ok && files.get('j').length === 2, 'requests: off');
  ask({ op: 'quit' });

  // ---- the command line: two stores of d0 through a0
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-vsctrace-')), file = path.join(dir, 't.log'), img = path.join(dir, 'made.bin');
  try {
    fs.writeFileSync(img, image);
    const args = ['--image', img, '--entry', '0xa3000000', '--write', '0xa3000000=6060cb', '--reg', 'd0=5', '--reg', `a0=0x${h8(at(1, G.INTEN1))}`, '--stop', '0xa3000002', '--vsc-trace', file];
    const p = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/debug.mjs', import.meta.url)), ...args], { encoding: 'utf8' });
    const line = (was, pc) => `vsc core 0 of 0 ch 1 +0x000c ${show(inten)} = 00000005 was ${was} pc ${pc} insns`;
    const log = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trimEnd().split('\n').map((l) => l.replace(/ \d+$/, '')) : [];
    ok(p.status === 0 && J(log) === J([line('00000000', 'a3000000'), line('00000005', 'a3000001')]), `--vsc-trace: exit ${p.status}, ${J(log)} ${p.stderr.slice(0, 300)}`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { checks, bad };
}

export async function vscTraceSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const { openSession } = await import('../host/session.mjs'), { E143_FAMILY } = await import('../src/lab/play.mjs');
  const family = E143_FAMILY.includes(MODEL);
  for (const opt of family ? [{}, { cpu2: 'stand-in' }] : [{}]) {
    const tag = opt.cpu2 ? 'CPU 2 stood in' : 'default', ends = [];
    for (const on of [true, false]) {
      const s = await openSession({ model: MODEL, nvram: 'off', settle: 1500, ...opt }), sim = s.player.session.lab.sim, m = sim.m;
      ok(s.first.ok, `${tag}: the start: ${s.first.error}`);
      const recs = [], bus = [], d = Debugger.attach(sim, { lab: s.player.session.lab });
      if (on) {
        d.traceVsc((r) => { const b = m.dbgRead(0x8050, 2); recs.push({ ...r, id: b[0] | b[1] << 8 }); });
        d.traceMmio((r) => { if (!r.err && r.cpu === 0) bus.push(`${h8(r.addr)} ${h8(r.value)} ${h8(r.pc)}`); }, { from: V.base, to: V.base + V.size, dir: 'w' });
      }
      const r = s.step('menu');
      d.traceVsc(null); d.traceMmio(null);
      ok(r.ok, `${tag}: MENU: ${r.error}`);
      ends.push(J([r.frame, r.lab_ns, m.stats?.insns, r.gui]));
      if (on) {
        const mine = recs.map((x) => `${h8(at(x.channel, x.off))} ${h8(x.value)} ${h8(x.pc)}`), first = mine.findIndex((x, i) => x !== bus[i]);
        ok(recs.length > 20 && mine.length === bus.length && first < 0, `${tag}: the MMIO trace's writes, in order: ${mine.length} records, ${bus.length} writes, the first apart at ${first}: ${mine[first]} / ${bus[first]}`);
        const cores = m.cores ? [...m.cores.ids].sort((a, b) => a - b) : [0], by = {};
        for (const x of recs) by[x.core] = (by[x.core] ?? 0) + 1;
        ok(recs.every((x) => x.core === x.id && J(x.cores) === J(cores)), `${tag}: each record's core is the number the core itself reads at 0x8050: ${J(recs.find((x) => x.core !== x.id))}`);
        ok(family && !opt.cpu2 ? cores.includes(1) : !cores.includes(1) && !('1' in by), `${tag}: CPU 1 ${cores.includes(1) ? 'runs' : 'is stood in, and no record is its'}: cores ${cores}`);
        const names = vscNames(m.devices.vsc.image);
        ok(recs.some((x) => x.name) === (V.kind !== 3) && recs.every((x) => x.name === ((x.channel === 3 ? names.out : names.chan).get(x.off) ?? null)), `${tag}: the names are the firmware's table's (kind 3: none)`);
        notes.push(`${tag}: ${recs.length} stores (${recs.filter((x) => x.old !== x.now).length} changed the word), cores ${cores} -> ${J(by)}; ${vscLine(recs.find((x) => x.name && x.old !== x.now) ?? recs[0])}`);
      }
      s.close();
    }
    ok(ends[0] === ends[1], `${tag}: the picture, the lab time and the instructions are those without the trace: ${ends[0]} / ${ends[1]}`);
  }
  return { checks, bad, notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  partNamed(process.argv.slice(2), ['--units', '--session']);
  let n = 0;
  for (const [name, f] of [['units', vscTraceUnits], ['session', vscTraceSession]]) {
    if (process.argv.length > 2 && !process.argv.includes(`--${name}`)) continue;
    const r = await f();
    console.log(`VSC register-write trace, ${name} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}${r.notes ? `; ${r.notes.join('; ')}` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
